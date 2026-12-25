import { Vec3 } from '../../math/Vec3.js';
import { Quat } from '../../math/Quat.js';
import { Mat4 } from '../../math/Mat4.js';
import { PAIRS } from '../../gizmo/GizmoRenderer2D.js';
import { closestT, planeHit, initRotateDrag, stepRotateDrag } from '../../gizmo/GizmoTransform.js';
import { syncMeshSubsurf, snapshotMeshModelingState } from '../SubdivisionSurface.js';
import {
  enforceMirrorClippingOnVerts,
  getActiveMirrorSideSteps,
  applyMirrorSideToPoint,
  applyMirrorSideInverseToPoint,
  applyMirrorSideToVector,
} from '../modifiers.js';
import { resolveModifierObjectRef } from '../subsurf/subsurfState.js';

const _tmpVec = new Vec3();
const _tmpPos = new Vec3();
const _tmpQuat2 = new Quat();
const _tmpScale = new Vec3();

const fmt = (v) => (v < 0 ? '−' : '+') + Math.abs(v).toFixed(2);
const f2 = (v) => v.toFixed(2);

export const PROPORTIONAL_FALLOFFS = [
  'smooth',
  'sphere',
  'root',
  'inverse_square',
  'sharp',
  'linear',
  'constant',
  'random',
];

function deterministicVertexRand(seed) {
  let x = ((seed | 0) + 1) * 374761393;
  x = (x ^ (x >>> 13)) * 1274126177;
  x = x ^ (x >>> 16);
  return ((x >>> 0) % 10000) / 10000;
}

export function evalProportionalWeight(dist, radius, falloff = 'smooth', seed = 0) {
  if (dist >= radius || radius <= 1e-6) return 0;
  const t = Math.max(0, Math.min(1, dist / radius));
  const u = 1 - t;
  switch (falloff) {
    case 'constant':
      return 1;
    case 'linear':
      return u;
    case 'sharp':
      return u * u * u;
    case 'inverse_square':
      return u * u;
    case 'root':
      return Math.sqrt(u);
    case 'sphere':
      return Math.sqrt(Math.max(0, 1 - t * t));
    case 'random': {
      const s = u * u * (3 - 2 * u);
      return s * (0.25 + 0.75 * deterministicVertexRand(seed));
    }
    case 'smooth':
    default:
      return u * u * (3 - 2 * u);
  }
}

export function computeProportionalVerts(base, matWorld, selVerts, propCfg) {
  const out = [];
  if (!base || !propCfg || !propCfg.enabled || !(propCfg.radius > 1e-4) || !selVerts?.size) {
    return out;
  }
  const r = propCfg.radius;
  const rSq = r * r;
  const V = base.verts.length;
  const worldPos = new Array(V);
  for (let vi = 0; vi < V; vi++) {
    const v = base.verts[vi];
    worldPos[vi] = new Vec3(v.x, v.y, v.z).applyMatrix4(matWorld);
  }

  if (propCfg.connectedOnly) {
    const adj = new Array(V);
    const edges = base.getEdges();
    for (let i = 0; i < edges.length; i++) {
      const e = edges[i];
      if (e.a < 0 || e.a >= V || e.b < 0 || e.b >= V) continue;
      const len = worldPos[e.a].distanceTo(worldPos[e.b]);
      if (!adj[e.a]) adj[e.a] = [];
      if (!adj[e.b]) adj[e.b] = [];
      adj[e.a].push(e.b, len);
      adj[e.b].push(e.a, len);
    }
    const dist = new Float64Array(V);
    dist.fill(Infinity);
    const visited = new Uint8Array(V);
    // Compact min-heap of [d, vi]
    const heapD = [];
    const heapV = [];
    const pushHeap = (d, vi) => {
      let i = heapD.length;
      heapD.push(d);
      heapV.push(vi);
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (heapD[p] <= heapD[i]) break;
        const td = heapD[p]; heapD[p] = heapD[i]; heapD[i] = td;
        const tv = heapV[p]; heapV[p] = heapV[i]; heapV[i] = tv;
        i = p;
      }
    };
    const popHeap = () => {
      const topV = heapV[0];
      const topD = heapD[0];
      const lastD = heapD.pop();
      const lastV = heapV.pop();
      if (heapD.length > 0) {
        heapD[0] = lastD;
        heapV[0] = lastV;
        let i = 0;
        const n = heapD.length;
        while (true) {
          let s = i;
          const l = (i << 1) + 1;
          const rg = l + 1;
          if (l < n && heapD[l] < heapD[s]) s = l;
          if (rg < n && heapD[rg] < heapD[s]) s = rg;
          if (s === i) break;
          const td = heapD[s]; heapD[s] = heapD[i]; heapD[i] = td;
          const tv = heapV[s]; heapV[s] = heapV[i]; heapV[i] = tv;
          i = s;
        }
      }
      return [topD, topV];
    };

    for (const vi of selVerts) {
      if (vi >= 0 && vi < V) {
        dist[vi] = 0;
        pushHeap(0, vi);
      }
    }
    while (heapD.length > 0) {
      const [dCur, u] = popHeap();
      if (visited[u] || dCur >= r) continue;
      visited[u] = 1;
      const nb = adj[u];
      if (!nb) continue;
      for (let k = 0; k < nb.length; k += 2) {
        const nxt = nb[k];
        const nd = dCur + nb[k + 1];
        if (nd < r && nd < dist[nxt]) {
          dist[nxt] = nd;
          pushHeap(nd, nxt);
        }
      }
    }
    for (let vi = 0; vi < V; vi++) {
      if (selVerts.has(vi) || dist[vi] >= r) continue;
      const weight = evalProportionalWeight(dist[vi], r, propCfg.falloff, vi);
      if (weight > 1e-4) {
        out.push({ vi, w0: worldPos[vi], weight });
      }
    }
    return out;
  }

  const selList = [];
  for (const vi of selVerts) {
    if (vi >= 0 && vi < V) selList.push(worldPos[vi]);
  }
  for (let vi = 0; vi < V; vi++) {
    if (selVerts.has(vi)) continue;
    const wv = worldPos[vi];
    let minD2 = rSq;
    for (let k = 0; k < selList.length; k++) {
      const d2 = wv.distanceToSquared(selList[k]);
      if (d2 < minD2) minD2 = d2;
    }
    if (minD2 < rSq) {
      const weight = evalProportionalWeight(Math.sqrt(minD2), r, propCfg.falloff, vi);
      if (weight > 1e-4) {
        out.push({ vi, w0: wv, weight });
      }
    }
  }
  return out;
}

function closestPointOnSegment(px, py, pz, ax, ay, az, bx, by, bz, out) {
  const abx = bx - ax, aby = by - ay, abz = bz - az;
  const lenSq = abx * abx + aby * aby + abz * abz;
  if (lenSq < 1e-10) return out.set(ax, ay, az);
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby + (pz - az) * abz) / lenSq));
  return out.set(ax + abx * t, ay + aby * t, az + abz * t);
}

function findMagneticSnapDelta(editor, base, matWorld, selVerts, refWorld, target, maxDist, outDelta) {
  const V = base.verts.length;
  if (!V || !maxDist || maxDist <= 0) return null;
  let bestD2 = maxDist * maxDist;
  let bestPt = null;
  const tmpA = new Vec3();
  const tmpB = new Vec3();
  const tmpC = new Vec3();

  if (target === 'vertex') {
    for (let vi = 0; vi < V; vi++) {
      if (selVerts.has(vi)) continue;
      const v = base.verts[vi];
      tmpA.set(v.x, v.y, v.z).applyMatrix4(matWorld);
      const d2 = tmpA.distanceToSquared(refWorld);
      if (d2 < bestD2) {
        bestD2 = d2;
        bestPt = tmpA.clone();
      }
    }
  } else if (target === 'edge' || target === 'midpoint') {
    const edges = base.getEdges();
    for (let ei = 0; ei < edges.length; ei++) {
      const e = edges[ei];
      if (selVerts.has(e.a) || selVerts.has(e.b)) continue;
      const va = base.verts[e.a];
      const vb = base.verts[e.b];
      tmpA.set(va.x, va.y, va.z).applyMatrix4(matWorld);
      tmpB.set(vb.x, vb.y, vb.z).applyMatrix4(matWorld);
      if (target === 'midpoint') {
        tmpC.set((tmpA.x + tmpB.x) * 0.5, (tmpA.y + tmpB.y) * 0.5, (tmpA.z + tmpB.z) * 0.5);
      } else {
        closestPointOnSegment(refWorld.x, refWorld.y, refWorld.z, tmpA.x, tmpA.y, tmpA.z, tmpB.x, tmpB.y, tmpB.z, tmpC);
      }
      const d2 = tmpC.distanceToSquared(refWorld);
      if (d2 < bestD2) {
        bestD2 = d2;
        bestPt = tmpC.clone();
      }
    }
    if (target === 'midpoint') {
      for (let fi = 0; fi < base.faces.length; fi++) {
        const f = base.faces[fi];
        if (f.some((vi) => selVerts.has(vi))) continue;
        base.computeFaceCenter(fi, tmpA);
        tmpA.applyMatrix4(matWorld);
        const d2 = tmpA.distanceToSquared(refWorld);
        if (d2 < bestD2) {
          bestD2 = d2;
          bestPt = tmpA.clone();
        }
      }
    }
  } else if (target === 'face') {
    for (let fi = 0; fi < base.faces.length; fi++) {
      const f = base.faces[fi];
      if (f.length < 3 || f.some((vi) => selVerts.has(vi))) continue;
      base.computeFaceCenter(fi, tmpA);
      tmpA.applyMatrix4(matWorld);
      const d2 = tmpA.distanceToSquared(refWorld);
      if (d2 < bestD2) {
        bestD2 = d2;
        bestPt = tmpA.clone();
      }
    }
  }

  if (!bestPt) return null;
  outDelta.copy(bestPt).sub(refWorld);
  return bestPt;
}

export function getGizmoAxesImpl(editor) {
  if (!editor.mesh) {
    return {
      x: new Vec3(1, 0, 0),
      y: new Vec3(0, 1, 0),
      z: new Vec3(0, 0, 1),
    };
  }

  editor.mesh.updateWorldMatrix(true, false);
  const bq = new Quat();
  editor.mesh.matrixWorld.decompose(_tmpPos, bq, _tmpScale);
  const objX = new Vec3(1, 0, 0).applyQuaternion(bq).normalize();
  const objY = new Vec3(0, 1, 0).applyQuaternion(bq).normalize();
  const objZ = new Vec3(0, 0, 1).applyQuaternion(bq).normalize();

  if (editor.space !== 'local') {
    return {
      x: new Vec3(1, 0, 0),
      y: new Vec3(0, 1, 0),
      z: new Vec3(0, 0, 1),
    };
  }

  const base = editor.baseMesh;
  if (!base) {
    return { x: objX, y: objY, z: objZ };
  }

  editor.mesh.matrixWorld.normalMatrix(editor._normalMat3);

  const orthoFrameFromNZ = (zAxis, tangentHint) => {
    const z = zAxis.clone().normalize();
    const x = new Vec3();
    const candidates = [];
    if (tangentHint) candidates.push(tangentHint);
    candidates.push(objX, objZ, new Vec3(1, 0, 0), new Vec3(0, 0, 1), new Vec3(0, 1, 0));
    let found = false;
    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      if (!c) continue;
      x.copy(c).addScaledVector(z, -c.dot(z));
      if (x.lengthSq() > 1e-8) {
        x.normalize();
        found = true;
        break;
      }
    }
    if (!found) x.set(1, 0, 0);
    const y = new Vec3().crossVectors(z, x).normalize();
    return { x, y, z };
  };

  const sideSteps = getActiveMirrorSideSteps(editor.mesh, base, editor._activeMirrorSideId, resolveModifierObjectRef);
  const toMirDir = (x, y, z) => (sideSteps ? applyMirrorSideToVector({ x, y, z }, sideSteps) : { x, y, z });

  if (editor.selectionMode === 'face' && editor.selectedFaces.size > 0) {
    const sumN = new Vec3();
    let lastFi = -1;
    for (const fi of editor.selectedFaces) {
      if (fi < 0 || fi >= base.faces.length) continue;
      base.computeFaceAreaNormal(fi, _tmpVec);
      sumN.add(_tmpVec);
      lastFi = fi;
    }
    const rN = toMirDir(sumN.x, sumN.y, sumN.z);
    const zAxis = sumN.lengthSq() > 1e-10
      ? editor._localNormalToWorld(rN.x, rN.y, rN.z, new Vec3())
      : null;
    if (zAxis) {
      let tanW = null;
      if (lastFi >= 0) {
        const f = base.faces[lastFi];
        if (f && f.length >= 2) {
          const va = base.verts[f[0]];
          const vb = base.verts[f[1]];
          const rT = toMirDir(vb.x - va.x, vb.y - va.y, vb.z - va.z);
          tanW = editor._localDirToWorld(rT.x, rT.y, rT.z, new Vec3());
        }
      }
      return orthoFrameFromNZ(zAxis, tanW);
    }
  } else if (editor.selectionMode === 'edge' && editor.selectedEdges.size > 0) {
    const edges = base.getEdges();
    const sumN = new Vec3();
    const faceSeen = new Set();
    let lastEdge = null;
    let edgeCount = 0;
    for (const ei of editor.selectedEdges) {
      const edge = edges[ei];
      if (!edge) continue;
      lastEdge = edge;
      edgeCount++;
      if (edge.faces && edge.faces.length) {
        for (let i = 0; i < edge.faces.length; i++) {
          const fi = edge.faces[i];
          if (faceSeen.has(fi)) continue;
          faceSeen.add(fi);
          base.computeFaceAreaNormal(fi, _tmpVec);
          sumN.add(_tmpVec);
        }
      } else {
        base.computeVertexNormal(edge.a, _tmpVec);
        sumN.add(_tmpVec);
        base.computeVertexNormal(edge.b, _tmpVec);
        sumN.add(_tmpVec);
      }
    }

    const rN = toMirDir(sumN.x, sumN.y, sumN.z);
    const nWorld = sumN.lengthSq() > 1e-10
      ? editor._localNormalToWorld(rN.x, rN.y, rN.z, new Vec3())
      : null;
    const edgeDir = lastEdge
      ? (() => {
          const rD = toMirDir(
            base.verts[lastEdge.b].x - base.verts[lastEdge.a].x,
            base.verts[lastEdge.b].y - base.verts[lastEdge.a].y,
            base.verts[lastEdge.b].z - base.verts[lastEdge.a].z
          );
          return editor._localDirToWorld(rD.x, rD.y, rD.z, new Vec3());
        })()
      : null;

    if (edgeCount === 1 && edgeDir) {
      const x = edgeDir;
      const z = new Vec3();
      const refList = [nWorld, objZ, objY, new Vec3(0, 1, 0), new Vec3(0, 0, 1)];
      for (let i = 0; i < refList.length; i++) {
        const ref = refList[i];
        if (!ref) continue;
        z.copy(ref).addScaledVector(x, -ref.dot(x));
        if (z.lengthSq() > 1e-8) {
          z.normalize();
          const y = new Vec3().crossVectors(z, x).normalize();
          return { x, y, z };
        }
      }
    }
    if (nWorld) {
      return orthoFrameFromNZ(nWorld, edgeDir);
    }
  } else if (editor.selectionMode === 'vertex' && editor.selectedVertices.size > 0) {
    const sumN = new Vec3();
    for (const vi of editor.selectedVertices) {
      if (vi < 0 || vi >= base.verts.length) continue;
      base.computeVertexNormal(vi, _tmpVec);
      sumN.add(_tmpVec);
    }
    const rN = toMirDir(sumN.x, sumN.y, sumN.z);
    const zAxis = sumN.lengthSq() > 1e-10
      ? editor._localNormalToWorld(rN.x, rN.y, rN.z, new Vec3())
      : null;
    if (zAxis) {
      return orthoFrameFromNZ(zAxis, null);
    }
  }

  return { x: objX, y: objY, z: objZ };
}

export function buildProxyGizmoStateImpl(editor, camera, W, H) {
  const P = editor._getSelectionCentroidWorld(new Vec3());
  if (!P || !camera) return null;

  const ax = editor.getGizmoAxes();

  camera.updateWorldMatrix(true, false);
  if (camera.updateViewMatrix) camera.updateViewMatrix();
  const e = camera.matrixWorld.elements;
  const cp = new Vec3(e[12], e[13], e[14]);
  const dist = Math.max(1e-3, cp.distanceTo(P));
  const px = editor.size <= 1 ? editor.size * H : editor.size;
  const worldH = camera.fov
    ? 2 * dist * Math.tan((camera.fov * Math.PI) / 360)
    : Math.abs((camera.top ?? 1) - (camera.bottom ?? -1));

  const pr = editor._renderer2d.project(camera, P, W, H);
  const frame = {
    P,
    ax,
    L: (px * worldH) / Math.max(1, H),
    view: new Vec3().copy(P).sub(cp).normalize(),
    vis: pr.w > 0.01,
    back: new Vec3(e[8], e[9], e[10]).normalize(),
    right: new Vec3(e[0], e[1], e[2]).normalize(),
    up: new Vec3(e[4], e[5], e[6]).normalize(),
    isPivotEdit: false,
  };

  const proxy = {
    _mode: editor.transformMode,
    objects: editor.mesh ? [editor.mesh] : [],
    editPivot: false,
    _space: editor.space,
    camera,
    W,
    H,
    size: editor.size,
    look: editor.look,
    show: editor.show,
    hover: editor.hoverGizmo,
    drag: editor.drag,
  };

  return { proxy, frame };
}

export function beginDragImpl(editor, pickRes, x, y, e) {
  const base = editor.baseMesh;
  const mesh = editor.mesh;
  if (!base || !mesh) return null;
  editor.resetNumericSession?.();

  const selVerts = base.getSelectedVertexIndices(editor.selectionMode, editor.getActiveSelectionSet());
  if (!selVerts.size) return null;

  mesh.updateWorldMatrix(true, false);
  const matWorld = mesh.matrixWorld.clone();
  const invWorld = new Mat4().copyInverse(matWorld);
  const beforeState = snapshotMeshModelingState(mesh);

  const mirrorSideSteps = getActiveMirrorSideSteps(mesh, base, editor._activeMirrorSideId, resolveModifierObjectRef);
  const startLocal = new Map();
  const startWorld = new Map();
  for (const vi of selVerts) {
    const v = base.verts[vi];
    const lv = new Vec3(v.x, v.y, v.z);
    const rv = mirrorSideSteps ? applyMirrorSideToPoint(lv, mirrorSideSteps) : lv;
    const wv = new Vec3(rv.x, rv.y, rv.z).applyMatrix4(matWorld);
    startLocal.set(vi, lv);
    startWorld.set(vi, wv);
  }

  // Calcular pesos de edición proporcional (con soporte de distancia geodésica "solo conectados")
  const propVerts = computeProportionalVerts(base, matWorld, selVerts, editor.proportional);
  if (mirrorSideSteps && propVerts.length) {
    for (let i = 0; i < propVerts.length; i++) {
      const pv = propVerts[i];
      const bv = base.verts[pv.vi];
      if (!bv) continue;
      const rv = applyMirrorSideToPoint(bv, mirrorSideSteps);
      pv.w0 = new Vec3(rv.x, rv.y, rv.z).applyMatrix4(matWorld);
    }
  }

  // Cuando la malla tiene Shape Keys (morphAttributes) y subsurf nivel 0, actualizar posiciones in-place
  // para conservar el orden exacto de vértices, los morph targets y la sesión activa de edición de forma.
  let geoVertMap = null;
  const geo = mesh.geometry;
  const hasMorphs = Boolean(geo?.morphAttributes?.position?.length);
  const hasMods = Array.isArray(mesh._modifiers) && mesh._modifiers.length > 0;
  if (hasMorphs && (mesh._subsurf?.level | 0) === 0 && !hasMods && geo.attributes?.position?.array) {
    const pArr = geo.attributes.position.array;
    const vCount = Math.floor(pArr.length / 3);
    const bb = typeof geo.getBoundingBox === 'function' ? geo.getBoundingBox() : null;
    const diag = bb ? Math.hypot(bb.max.x - bb.min.x, bb.max.y - bb.min.y, bb.max.z - bb.min.z) || 1 : 1;
    const eps = Math.max(1e-5, diag * 5e-4);
    const invEps = 1 / eps;
    const selGrid = new Map();
    for (const [vi, lv] of startLocal.entries()) {
      const key = `${Math.round(lv.x * invEps)},${Math.round(lv.y * invEps)},${Math.round(lv.z * invEps)}`;
      let bucket = selGrid.get(key);
      if (!bucket) {
        bucket = [];
        selGrid.set(key, bucket);
      }
      bucket.push(vi);
    }
    const maxD2 = eps * eps * 4;
    const mapPairs = [];
    for (let k = 0; k < vCount; k++) {
      const k3 = k * 3;
      const x = pArr[k3], y = pArr[k3 + 1], z = pArr[k3 + 2];
      const cx = Math.round(x * invEps);
      const cy = Math.round(y * invEps);
      const cz = Math.round(z * invEps);
      let bestVi = -1;
      let bestD2 = maxD2;
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          for (let dz = -1; dz <= 1; dz++) {
            const bucket = selGrid.get(`${cx + dx},${cy + dy},${cz + dz}`);
            if (!bucket) continue;
            for (let b = 0; b < bucket.length; b++) {
              const vi = bucket[b];
              const lv = startLocal.get(vi);
              const ex = lv.x - x, ey = lv.y - y, ez = lv.z - z;
              const d2 = ex * ex + ey * ey + ez * ez;
              if (d2 < bestD2) {
                bestD2 = d2;
                bestVi = vi;
              }
            }
          }
        }
      }
      if (bestVi >= 0) mapPairs.push([k, bestVi]);
    }
    if (mapPairs.length > 0) geoVertMap = mapPairs;
  }

  const { shape, frame: F, ray } = pickRes;
  const key = shape.key;
  const m = editor.transformMode;
  const axn = /^[xyz][+-]?$/.test(key) ? key[0] : null;
  const sg = key[1] === '-' ? -1 : 1;
  const A = axn ? new Vec3().copy(F.ax[axn]).multiplyScalar(sg) : null;

  const d = {
    key,
    axis: axn,
    sg,
    type: m,
    P0: F.P.clone(),
    L: F.L,
    ax: F.ax,
    x0: x,
    y0: y,
    clientX0: e.clientX,
    clientY0: e.clientY,
    id: e.pointerId,
    moved: false,
    text: '',
    raw: 0,
    acc: 0,
    accShown: 0,
    beforeState,
    selVerts,
    startLocal,
    startWorld,
    propVerts,
    geoVertMap,
    mirrorSideSteps,
    matWorld,
    invWorld,
    ctrl: editor._attached?.getControls?.()?.enabled ?? true,
  };

  if (m === 'rotate') {
    const ringR = (key === 'view' ? editor.look?.viewR : editor.look?.ringR) ?? 0.85;
    if (!initRotateDrag(d, key === 'view' ? F.back : A, F, ray, ringR * F.L)) return null;
  } else if (A) {
    d.A = A;
    d.t0 = closestT(F.P, A, ray);
    if (d.t0 === null) return null;
  } else if (PAIRS[key]) {
    const [u, v, n] = PAIRS[key];
    d.n = F.ax[n];
    d.u = F.ax[u];
    d.w = F.ax[v];
    d.un = u;
    d.wn = v;
    d.axes = [u, v];
    d.h0 = planeHit(F.P, d.n, ray);
    if (!d.h0) return null;
    if (m === 'scale') {
      d.len0 = _tmpVec.subVectors(d.h0, F.P).length();
      if (d.len0 < 1e-6) return null;
    }
  } else if (key === 'free') {
    d.n = F.back;
    d.h0 = planeHit(F.P, d.n, ray);
    if (!d.h0) return null;
  }

  return d;
}

export function updateDragImpl(editor, d, ray, x, y) {
  const base = editor.baseMesh;
  const mesh = editor.mesh;
  if (!base || !mesh) return false;

  let text = '';
  let snapped = false;

  let snapLabel = '';
  editor._activeSnapPointWorld = null;

  const writeVertFromLocal = (vi, lv) => {
    if (d.mirrorSideSteps) {
      const r = applyMirrorSideInverseToPoint(lv, d.mirrorSideSteps);
      base.verts[vi].x = r.x;
      base.verts[vi].y = r.y;
      base.verts[vi].z = r.z;
    } else {
      base.verts[vi].x = lv.x;
      base.verts[vi].y = lv.y;
      base.verts[vi].z = lv.z;
    }
  };

  if (d.type === 'translate') {
    const snCfg = editor.snapSettings;
    const snapActive = (Boolean(editor.snap) || Boolean(snCfg?.enabled)) !== Boolean(editor.shift);
    const snapTarget = snCfg?.target || 'grid';
    const gridStep = Math.max(0.01, Number(snCfg?.gridStep) || Number(editor._snapVal('translation')) || 0.25);
    const sn = snapActive && snapTarget === 'grid' ? gridStep : null;
    snapped = Boolean(sn);
    const del = new Vec3();
    if (d.A) {
      const t = closestT(d.P0, d.A, ray);
      if (t === null) return false;
      let k = t - d.t0;
      if (sn) k = Math.round(k / sn) * sn;
      del.addScaledVector(d.A, k);
      text = `${d.axis.toUpperCase()}  ${fmt(k * d.sg)}`;
    } else {
      const h = planeHit(d.P0, d.n, ray);
      if (!h) return false;
      h.sub(d.h0);
      const q = (v) => (sn ? Math.round(v / sn) * sn : v);
      if (d.u) {
        const a = q(h.dot(d.u));
        const b = q(h.dot(d.w));
        del.addScaledVector(d.u, a).addScaledVector(d.w, b);
        text = `Δ${d.un.toUpperCase()} ${fmt(a)}   Δ${d.wn.toUpperCase()} ${fmt(b)}`;
      } else {
        del.set(q(h.x), q(h.y), q(h.z));
        text = `Δ ${del.length().toFixed(2)}`;
      }
    }

    // Imán magnético (vértice / arista / punto medio / cara)
    if (snapActive && snapTarget !== 'grid' && d.selVerts) {
      const refPt = _tmpPos.copy(d.P0).add(del);
      const snapDelta = new Vec3();
      const hitPt = findMagneticSnapDelta(
        editor,
        base,
        d.matWorld,
        d.selVerts,
        refPt,
        snapTarget,
        Math.max(0.05, Number(snCfg?.distance) || 0.35),
        snapDelta
      );
      if (hitPt) {
        del.add(snapDelta);
        snapped = true;
        editor._activeSnapPointWorld = hitPt;
        const targetNames = {
          vertex: 'vértice',
          edge: 'arista',
          midpoint: 'centro',
          face: 'cara',
        };
        snapLabel = ` · imán:${targetNames[snapTarget] || snapTarget}`;
      }
    } else if (snapped) {
      snapLabel = '  · snap';
    }

    for (const [vi, w0] of d.startWorld.entries()) {
      _tmpVec.copy(w0).add(del).applyMatrix4(d.invWorld);
      writeVertFromLocal(vi, _tmpVec);
    }
    if (d.propVerts && d.propVerts.length) {
      for (let i = 0; i < d.propVerts.length; i++) {
        const pv = d.propVerts[i];
        _tmpVec.copy(pv.w0).addScaledVector(del, pv.weight).applyMatrix4(d.invWorld);
        writeVertFromLocal(pv.vi, _tmpVec);
      }
    }
  } else if (d.type === 'rotate') {
    const snCfg = editor.snapSettings;
    const snapActive = (Boolean(editor.snap) || Boolean(snCfg?.enabled)) !== Boolean(editor.shift);
    const sn = snapActive ? ((Number(snCfg?.rotStepDeg) || 15) * Math.PI) / 180 : null;
    const step = stepRotateDrag(d, ray, sn);
    if (!step) return false;
    const a = step.angle;
    snapped = step.snapped;
    if (snapped) snapLabel = '  · snap';
    const dq = _tmpQuat2.setFromAxisAngle(d.A, a);

    for (const [vi, w0] of d.startWorld.entries()) {
      _tmpVec.copy(w0).sub(d.P0).applyQuaternion(dq).add(d.P0).applyMatrix4(d.invWorld);
      writeVertFromLocal(vi, _tmpVec);
    }
    if (d.propVerts && d.propVerts.length) {
      const pq = new Quat();
      for (let i = 0; i < d.propVerts.length; i++) {
        const pv = d.propVerts[i];
        pq.setFromAxisAngle(d.A, a * pv.weight);
        _tmpVec.copy(pv.w0).sub(d.P0).applyQuaternion(pq).add(d.P0).applyMatrix4(d.invWorld);
        writeVertFromLocal(pv.vi, _tmpVec);
      }
    }
    text = `${((a * 180) / Math.PI).toFixed(1)}°`;
  } else if (d.type === 'scale') {
    let f;
    if (d.A) {
      const t = closestT(d.P0, d.A, ray);
      if (t === null) return false;
      f = 1 + (t - d.t0) / d.L;
    } else if (d.axes) {
      const h = planeHit(d.P0, d.n, ray);
      if (!h) return false;
      f = _tmpVec.subVectors(h, d.P0).length() / d.len0;
    } else {
      f = Math.exp(((x - d.x0) - (y - d.y0)) / 150);
    }
    const snCfg = editor.snapSettings;
    const snapActive = (Boolean(editor.snap) || Boolean(snCfg?.enabled)) !== Boolean(editor.shift);
    const sn = snapActive ? Math.max(0.01, Number(snCfg?.scaleStep) || 0.1) : null;
    snapped = !!sn;
    if (sn) {
      f = Math.round(f / sn) * sn;
      snapLabel = '  · snap';
    }
    f = Math.max(0.01, f);

    const scaleX = !d.axis && !d.axes ? f : (d.axis === 'x' || d.axes?.includes('x') ? f : 1);
    const scaleY = !d.axis && !d.axes ? f : (d.axis === 'y' || d.axes?.includes('y') ? f : 1);
    const scaleZ = !d.axis && !d.axes ? f : (d.axis === 'z' || d.axes?.includes('z') ? f : 1);

    for (const [vi, w0] of d.startWorld.entries()) {
      const rel = _tmpPos.copy(w0).sub(d.P0);
      const cx = rel.dot(d.ax.x) * scaleX;
      const cy = rel.dot(d.ax.y) * scaleY;
      const cz = rel.dot(d.ax.z) * scaleZ;
      _tmpVec
        .copy(d.P0)
        .addScaledVector(d.ax.x, cx)
        .addScaledVector(d.ax.y, cy)
        .addScaledVector(d.ax.z, cz)
        .applyMatrix4(d.invWorld);
      writeVertFromLocal(vi, _tmpVec);
    }
    if (d.propVerts && d.propVerts.length) {
      for (let i = 0; i < d.propVerts.length; i++) {
        const pv = d.propVerts[i];
        const w = pv.weight;
        const psx = 1 + (scaleX - 1) * w;
        const psy = 1 + (scaleY - 1) * w;
        const psz = 1 + (scaleZ - 1) * w;
        const rel = _tmpPos.copy(pv.w0).sub(d.P0);
        const cx = rel.dot(d.ax.x) * psx;
        const cy = rel.dot(d.ax.y) * psy;
        const cz = rel.dot(d.ax.z) * psz;
        _tmpVec
          .copy(d.P0)
          .addScaledVector(d.ax.x, cx)
          .addScaledVector(d.ax.y, cy)
          .addScaledVector(d.ax.z, cz)
          .applyMatrix4(d.invWorld);
        writeVertFromLocal(pv.vi, _tmpVec);
      }
    }
    text = `×${f2(f)}`;
  }

  if (Array.isArray(mesh._modifiers) && mesh._modifiers.length > 0) {
    enforceMirrorClippingOnVerts(base, mesh._modifiers, d.selVerts, d.startLocal);
  }
  base.invalidateTopology();
  if (d.geoVertMap && mesh.geometry?.attributes?.position?.array) {
    const geo = mesh.geometry;
    const pArr = geo.attributes.position.array;
    for (let i = 0; i < d.geoVertMap.length; i++) {
      const [k, vi] = d.geoVertMap[i];
      const v = base.verts[vi];
      if (!v) continue;
      const k3 = k * 3;
      pArr[k3] = v.x;
      pArr[k3 + 1] = v.y;
      pArr[k3 + 2] = v.z;
    }
    geo.attributes.position.version++;
    if (typeof geo.computeVertexNormals === 'function') geo.computeVertexNormals();
    if (geo.attributes.normal) geo.attributes.normal.version++;
    if (typeof geo.computeBoundingBox === 'function') geo.computeBoundingBox();
    if (typeof geo.computeBoundingSphere === 'function') geo.computeBoundingSphere();
  } else {
    syncMeshSubsurf(mesh);
  }

  d.text = text + snapLabel;
  editor.info = { mode: d.type, key: d.key, text: d.text };
  editor._attached?.onReadoutChange?.(editor.info.text);
  return true;
}
