import { Vec3 } from '../../math/Vec3.js';
import { Mat4 } from '../../math/Mat4.js';
import { clamp } from '../../gizmo/GizmoRenderer2D.js';
import { screenRay } from '../../gizmo/GizmoTransform.js';
import { buildMirrorEditOverlay } from '../modifiers.js';
import { resolveModifierObjectRef } from '../subsurf/subsurfState.js';

const _tmpVec = new Vec3();
const _tmpPos = new Vec3();
const _invMat = new Mat4();
const _vpMat = new Mat4();
const _mvpMat = new Mat4();

function rayTriangleHit(ox, oy, oz, dx, dy, dz, a, b, c) {
  const e1x = b.x - a.x, e1y = b.y - a.y, e1z = b.z - a.z;
  const e2x = c.x - a.x, e2y = c.y - a.y, e2z = c.z - a.z;
  const px = dy * e2z - dz * e2y;
  const py = dz * e2x - dx * e2z;
  const pz = dx * e2y - dy * e2x;
  const det = e1x * px + e1y * py + e1z * pz;
  if (det > -1e-7 && det < 1e-7) return null;
  const invDet = 1 / det;
  const tx = ox - a.x, ty = oy - a.y, tz = oz - a.z;
  const u = (tx * px + ty * py + tz * pz) * invDet;
  if (u < 0 || u > 1) return null;
  const qx = ty * e1z - tz * e1y;
  const qy = tz * e1x - tx * e1z;
  const qz = tx * e1y - ty * e1x;
  const v = (dx * qx + dy * qy + dz * qz) * invDet;
  if (v < 0 || u + v > 1) return null;
  const t = (e2x * qx + e2y * qy + e2z * qz) * invDet;
  return t > 1e-6 ? t : null;
}

function raycastMirrorOverlayFace(overlay, ray, invMat) {
  if (!overlay?.faces?.length) return null;
  const orig = _tmpPos.copy(ray.origin).applyMatrix4(invMat);
  const ie = invMat.elements;
  const dx = ie[0] * ray.direction.x + ie[4] * ray.direction.y + ie[8] * ray.direction.z;
  const dy = ie[1] * ray.direction.x + ie[5] * ray.direction.y + ie[9] * ray.direction.z;
  const dz = ie[2] * ray.direction.x + ie[6] * ray.direction.y + ie[10] * ray.direction.z;
  const verts = overlay.verts;
  let bestT = Infinity;
  let bestIdx = -1;
  for (let fi = 0; fi < overlay.faces.length; fi++) {
    const f = overlay.faces[fi].verts;
    if (!f || f.length < 3) continue;
    const a = verts[f[0]];
    for (let i = 1; i + 1 < f.length; i++) {
      const t = rayTriangleHit(orig.x, orig.y, orig.z, dx, dy, dz, a, verts[f[i]], verts[f[i + 1]]);
      if (t !== null && t < bestT) {
        bestT = t;
        bestIdx = fi;
      }
    }
  }
  if (bestIdx < 0) return null;
  return { overlayFaceIndex: bestIdx, faceIndex: overlay.faces[bestIdx].srcFace, t: bestT };
}

export function distToSegment2D(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return Math.hypot(px - ax, py - ay);
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / lenSq, 0, 1);
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/**
 * Busca el punto más cercano sobre una arista frontal visible y aplica imán
 * automático al vértice cercano para el corte punto a punto ("Trazo").
 */
export function snapPointOnMeshImpl(editor, camera, x, y, touch = false) {
  const mesh = editor.mesh;
  const base = editor.baseMesh;
  if (!mesh || !base || !camera) return null;

  mesh.updateWorldMatrix(true, false);
  _invMat.copyInverse(mesh.matrixWorld);
  const ray = screenRay(camera, editor._ray, x, y, editor._W, editor._H);
  const faceHit = base.raycastFace(ray, _invMat);

  const hitFaceVerts = faceHit ? new Set() : null;
  const hitFaceEdgeKeys = faceHit ? new Set() : null;
  if (faceHit) {
    const f = base.faces[faceHit.faceIndex];
    if (f) {
      for (let i = 0; i < f.length; i++) {
        const a = f[i], b = f[(i + 1) % f.length];
        hitFaceVerts.add(a);
        hitFaceEdgeKeys.add(a < b ? `${a}_${b}` : `${b}_${a}`);
      }
    }
  }

  _vpMat.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  _mvpMat.multiplyMatrices(_vpMat, mesh.matrixWorld);
  const m = _mvpMat.elements;
  const m0 = m[0], m4 = m[4], m8 = m[8], m12 = m[12];
  const m1 = m[1], m5 = m[5], m9 = m[9], m13 = m[13];
  const m3 = m[3], m7 = m[7], m11 = m[11], m15 = m[15];
  const halfW = editor._W * 0.5;
  const halfH = editor._H * 0.5;
  const verts = base.verts;
  const edges = base.getEdges();

  const vTol = touch ? 24 : 16;
  const eTol = touch ? 48 : 32;

  // 1) Imán directo a vértice cercano
  let bestV = null;
  let bestVScore = Infinity;
  for (let vi = 0; vi < verts.length; vi++) {
    const v = verts[vi];
    const cw = m3 * v.x + m7 * v.y + m11 * v.z + m15;
    if (cw <= 0.01) continue;
    const invW = 1 / cw;
    const sx = ((m0 * v.x + m4 * v.y + m8 * v.z + m12) * invW + 1) * halfW;
    const dx = x - sx;
    if (dx > vTol || dx < -vTol) continue;
    const sy = (1 - (m1 * v.x + m5 * v.y + m9 * v.z + m13) * invW) * halfH;
    const dy = y - sy;
    if (dy > vTol || dy < -vTol) continue;
    const d = Math.hypot(dx, dy);
    if (d > vTol) continue;
    const onHit = hitFaceVerts && hitFaceVerts.has(vi) ? 0 : 22;
    const score = d + onHit + cw * 0.04;
    if (score < bestVScore) {
      bestVScore = score;
      bestV = {
        type: 'vertex',
        vertIndex: vi,
        snappedToVertex: true,
        local: { x: v.x, y: v.y, z: v.z },
        screenX: sx,
        screenY: sy,
        faceIndex: faceHit ? faceHit.faceIndex : -1,
      };
    }
  }
  if (bestV) return bestV;

  // 2) Deslizamiento suave por arista visible (con imán automático hacia extremos)
  const minX = x - eTol, maxX = x + eTol, minY = y - eTol, maxY = y + eTol;
  let bestE = null;
  let bestEScore = Infinity;
  for (let ei = 0; ei < edges.length; ei++) {
    const e = edges[ei];
    const va = verts[e.a];
    const vb = verts[e.b];
    const wa = m3 * va.x + m7 * va.y + m11 * va.z + m15;
    if (wa <= 0.01) continue;
    const wb = m3 * vb.x + m7 * vb.y + m11 * vb.z + m15;
    if (wb <= 0.01) continue;
    const invWa = 1 / wa;
    const invWb = 1 / wb;
    const ax = ((m0 * va.x + m4 * va.y + m8 * va.z + m12) * invWa + 1) * halfW;
    const bx = ((m0 * vb.x + m4 * vb.y + m8 * vb.z + m12) * invWb + 1) * halfW;
    if ((ax < minX && bx < minX) || (ax > maxX && bx > maxX)) continue;
    const ay = (1 - (m1 * va.x + m5 * va.y + m9 * va.z + m13) * invWa) * halfH;
    const by = (1 - (m1 * vb.x + m5 * vb.y + m9 * vb.z + m13) * invWb) * halfH;
    if ((ay < minY && by < minY) || (ay > maxY && by > maxY)) continue;

    const ex = bx - ax;
    const ey = by - ay;
    const lenSq = ex * ex + ey * ey;
    if (lenSq < 1e-4) continue;
    const t2d = clamp(((x - ax) * ex + (y - ay) * ey) / lenSq, 0, 1);
    const sx = ax + t2d * ex;
    const sy = ay + t2d * ey;
    const d = Math.hypot(x - sx, y - sy);
    if (d > eTol) continue;

    const onHit = hitFaceEdgeKeys && hitFaceEdgeKeys.has(e.key) ? 0 : 28;
    const midW = (wa + wb) * 0.5;
    const score = d + onHit + midW * 0.04;
    if (score < bestEScore) {
      bestEScore = score;
      // Corrección perspectiva exacta para obtener el parámetro u real en 3D
      const qa = (1 - t2d) * invWa;
      const qb = t2d * invWb;
      const u = qa + qb > 1e-9 ? qb / (qa + qb) : t2d;
      const daPx = Math.hypot(sx - ax, sy - ay);
      const dbPx = Math.hypot(sx - bx, sy - by);
      if (u <= 0.10 || daPx <= vTol * 0.72) {
        bestE = {
          type: 'vertex',
          vertIndex: e.a,
          snappedToVertex: true,
          local: { x: va.x, y: va.y, z: va.z },
          screenX: ax,
          screenY: ay,
          faceIndex: faceHit ? faceHit.faceIndex : -1,
        };
      } else if (u >= 0.90 || dbPx <= vTol * 0.72) {
        bestE = {
          type: 'vertex',
          vertIndex: e.b,
          snappedToVertex: true,
          local: { x: vb.x, y: vb.y, z: vb.z },
          screenX: bx,
          screenY: by,
          faceIndex: faceHit ? faceHit.faceIndex : -1,
        };
      } else {
        bestE = {
          type: 'edge',
          edgeIndex: ei,
          edgeKey: e.key,
          a: e.a,
          b: e.b,
          u,
          snappedToVertex: false,
          local: {
            x: va.x + (vb.x - va.x) * u,
            y: va.y + (vb.y - va.y) * u,
            z: va.z + (vb.z - va.z) * u,
          },
          screenX: sx,
          screenY: sy,
          faceIndex: faceHit ? faceHit.faceIndex : -1,
        };
      }
    }
  }
  return bestE;
}

export function pickGizmoImpl(editor, camera, x, y, touch) {
  if (editor.transformMode === 'select') return null;
  const state = editor._buildProxyGizmoState(camera, editor._W, editor._H);
  if (!state || !state.frame.vis) return null;
  const ray = screenRay(camera, editor._ray, x, y, editor._W, editor._H);
  const shapes = editor._renderer2d.buildShapes(state.proxy, state.frame);
  const best = editor._renderer2d.pickFromShapes(shapes, x, y, touch, ray.direction);
  return best ? { shape: best, frame: state.frame, ray } : null;
}

export function pickElementImpl(editor, camera, x, y, touch) {
  const mesh = editor.mesh;
  const base = editor.baseMesh;
  if (!mesh || !base || !camera) return null;

  mesh.updateWorldMatrix(true, false);
  _invMat.copyInverse(mesh.matrixWorld);
  const ray = screenRay(camera, editor._ray, x, y, editor._W, editor._H);
  const mirrorOverlay = buildMirrorEditOverlay(base, mesh._modifiers, mesh, resolveModifierObjectRef);
  const hasMir = Boolean(mirrorOverlay);
  const faceHit = hasMir
    ? raycastMirrorOverlayFace(mirrorOverlay, ray, _invMat)
    : base.raycastFace(ray, _invMat);

  if (editor.selectionMode === 'face') {
    return faceHit
      ? {
          type: 'face',
          index: faceHit.faceIndex,
          mirrorSideId: hasMir ? mirrorOverlay.faceSide[faceHit.overlayFaceIndex] || 0 : 0,
        }
      : null;
  }

  const hitFaceVerts = faceHit ? new Set() : null;
  const hitFaceEdgeKeys = faceHit && editor.selectionMode === 'edge' ? new Set() : null;
  if (faceHit) {
    const f = hasMir ? mirrorOverlay.faces[faceHit.overlayFaceIndex]?.verts : base.faces[faceHit.faceIndex];
    if (f) {
      for (let i = 0; i < f.length; i++) {
        const a = f[i], b = f[(i + 1) % f.length];
        hitFaceVerts.add(a);
        if (hitFaceEdgeKeys) hitFaceEdgeKeys.add(a < b ? `${a}_${b}` : `${b}_${a}`);
      }
    }
  }

  _vpMat.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  _mvpMat.multiplyMatrices(_vpMat, mesh.matrixWorld);
  const m = _mvpMat.elements;
  const m0 = m[0], m4 = m[4], m8 = m[8], m12 = m[12];
  const m1 = m[1], m5 = m[5], m9 = m[9], m13 = m[13];
  const m3 = m[3], m7 = m[7], m11 = m[11], m15 = m[15];
  const halfW = editor._W * 0.5;
  const halfH = editor._H * 0.5;
  const verts = hasMir ? mirrorOverlay.verts : base.verts;

  if (editor.selectionMode === 'vertex') {
    const tol = touch ? 20 : 13;
    let best = null;
    let bestScore = Infinity;
    for (let vi = 0; vi < verts.length; vi++) {
      const v = verts[vi];
      const cw = m3 * v.x + m7 * v.y + m11 * v.z + m15;
      if (cw <= 0.01) continue;
      const invW = 1 / cw;
      const sx = ((m0 * v.x + m4 * v.y + m8 * v.z + m12) * invW + 1) * halfW;
      const dx = x - sx;
      if (dx > tol || dx < -tol) continue;
      const sy = (1 - (m1 * v.x + m5 * v.y + m9 * v.z + m13) * invW) * halfH;
      const dy = y - sy;
      if (dy > tol || dy < -tol) continue;
      const dist2D = Math.hypot(dx, dy);
      if (dist2D > tol) continue;
      const onHitFace = hitFaceVerts && hitFaceVerts.has(vi) ? 0 : 18;
      const score = dist2D + onHitFace + cw * 0.05;
      if (score < bestScore) {
        bestScore = score;
        best = {
          type: 'vertex',
          index: hasMir ? mirrorOverlay.vertSrc[vi] : vi,
          mirrorSideId: hasMir ? mirrorOverlay.vertSide[vi] || 0 : 0,
        };
      }
    }
    return best;
  }

  const tol = touch ? 17 : 11;
  const minX = x - tol, maxX = x + tol, minY = y - tol, maxY = y + tol;
  const edges = hasMir ? mirrorOverlay.edges : base.getEdges();
  let best = null;
  let bestScore = Infinity;
  for (let ei = 0; ei < edges.length; ei++) {
    const e = edges[ei];
    const va = verts[e.a];
    const vb = verts[e.b];
    const wa = m3 * va.x + m7 * va.y + m11 * va.z + m15;
    if (wa <= 0.01) continue;
    const wb = m3 * vb.x + m7 * vb.y + m11 * vb.z + m15;
    if (wb <= 0.01) continue;
    const invWa = 1 / wa;
    const invWb = 1 / wb;
    const ax = ((m0 * va.x + m4 * va.y + m8 * va.z + m12) * invWa + 1) * halfW;
    const bx = ((m0 * vb.x + m4 * vb.y + m8 * vb.z + m12) * invWb + 1) * halfW;
    if ((ax < minX && bx < minX) || (ax > maxX && bx > maxX)) continue;
    const ay = (1 - (m1 * va.x + m5 * va.y + m9 * va.z + m13) * invWa) * halfH;
    const by = (1 - (m1 * vb.x + m5 * vb.y + m9 * vb.z + m13) * invWb) * halfH;
    if ((ay < minY && by < minY) || (ay > maxY && by > maxY)) continue;
    const dist2D = distToSegment2D(x, y, ax, ay, bx, by);
    if (dist2D > tol) continue;
    const onHitFace = hitFaceEdgeKeys && hitFaceEdgeKeys.has(e.key) ? 0 : 16;
    const midW = (wa + wb) * 0.5;
    const score = dist2D + onHitFace + midW * 0.05;
    if (score < bestScore) {
      bestScore = score;
      best = {
        type: 'edge',
        index: hasMir ? e.srcEdge : ei,
        mirrorSideId: hasMir ? mirrorOverlay.edgeSide[ei] || 0 : 0,
      };
    }
  }
  return best;
}

function clipSegFraction2D(ax, ay, bx, by, minX, minY, maxX, maxY) {
  const dx = bx - ax;
  const dy = by - ay;
  if (dx * dx + dy * dy < 1e-4) {
    const mx = (ax + bx) * 0.5;
    const my = (ay + by) * 0.5;
    return mx >= minX && mx <= maxX && my >= minY && my <= maxY ? 1 : 0;
  }
  let t0 = 0;
  let t1 = 1;
  const clip = (p, q) => {
    if (Math.abs(p) < 1e-9) return q >= 0;
    const r = q / p;
    if (p < 0) {
      if (r > t1) return false;
      if (r > t0) t0 = r;
    } else {
      if (r < t0) return false;
      if (r < t1) t1 = r;
    }
    return true;
  };
  if (
    !clip(-dx, ax - minX) ||
    !clip(dx, maxX - ax) ||
    !clip(-dy, ay - minY) ||
    !clip(dy, maxY - ay)
  ) {
    return 0;
  }
  return Math.max(0, t1 - t0);
}

function polygonArea2D(poly) {
  if (!poly || poly.length < 3) return 0;
  let sum = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    sum += poly[j].x * poly[i].y - poly[i].x * poly[j].y;
  }
  return Math.abs(sum) * 0.5;
}

function clipPolyToRect2D(poly, minX, minY, maxX, maxY) {
  const clipEdge = (pts, inside, intersect) => {
    if (!pts.length) return [];
    const out = [];
    let s = pts[pts.length - 1];
    let sIn = inside(s);
    for (let i = 0; i < pts.length; i++) {
      const e = pts[i];
      const eIn = inside(e);
      if (eIn) {
        if (!sIn) out.push(intersect(s, e));
        out.push(e);
      } else if (sIn) {
        out.push(intersect(s, e));
      }
      s = e;
      sIn = eIn;
    }
    return out;
  };

  let res = poly;
  res = clipEdge(
    res,
    (p) => p.x >= minX,
    (a, b) => {
      const dx = b.x - a.x;
      const t = Math.abs(dx) < 1e-9 ? 0 : (minX - a.x) / dx;
      return { x: minX, y: a.y + (b.y - a.y) * t };
    }
  );
  res = clipEdge(
    res,
    (p) => p.x <= maxX,
    (a, b) => {
      const dx = b.x - a.x;
      const t = Math.abs(dx) < 1e-9 ? 0 : (maxX - a.x) / dx;
      return { x: maxX, y: a.y + (b.y - a.y) * t };
    }
  );
  res = clipEdge(
    res,
    (p) => p.y >= minY,
    (a, b) => {
      const dy = b.y - a.y;
      const t = Math.abs(dy) < 1e-9 ? 0 : (minY - a.y) / dy;
      return { x: a.x + (b.x - a.x) * t, y: minY };
    }
  );
  res = clipEdge(
    res,
    (p) => p.y <= maxY,
    (a, b) => {
      const dy = b.y - a.y;
      const t = Math.abs(dy) < 1e-9 ? 0 : (maxY - a.y) / dy;
      return { x: a.x + (b.x - a.x) * t, y: maxY };
    }
  );
  return res;
}

export function selectElementsInBoxImpl(editor, camera, x0, y0, x1, y1, additive = false) {
  const mesh = editor.mesh;
  const base = editor.baseMesh;
  if (!mesh || !base || !camera) return 0;
  const minX = Math.min(x0, x1);
  const maxX = Math.max(x0, x1);
  const minY = Math.min(y0, y1);
  const maxY = Math.max(y0, y1);

  const mirrorOverlay = buildMirrorEditOverlay(base, mesh._modifiers, mesh, resolveModifierObjectRef);
  const hasMir = Boolean(mirrorOverlay);
  let pts;
  if (hasMir) {
    mesh.updateWorldMatrix(true, false);
    pts = new Array(mirrorOverlay.verts.length);
    for (let i = 0; i < mirrorOverlay.verts.length; i++) {
      const v = mirrorOverlay.verts[i];
      _tmpVec.set(v.x, v.y, v.z).applyMatrix4(mesh.matrixWorld);
      pts[i] = editor._renderer2d.project(camera, _tmpVec, editor._W, editor._H);
    }
  } else {
    pts = editor._projectBaseVerts(camera, mesh, base, editor._W, editor._H);
  }
  const set = editor.getActiveSelectionSet();
  if (!additive) set.clear();

  const inBox = (p) => p && p.w > 0.01 && p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY;
  const COVERAGE_THRESHOLD = 0.5 - 1e-6;

  let added = 0;
  const hitSides = new Set();
  if (editor.selectionMode === 'vertex') {
    for (let vi = 0; vi < pts.length; vi++) {
      if (inBox(pts[vi])) {
        const idx = hasMir ? mirrorOverlay.vertSrc[vi] : vi;
        if (!set.has(idx)) added++;
        set.add(idx);
        if (hasMir) hitSides.add(mirrorOverlay.vertSide[vi] || 0);
      }
    }
  } else if (editor.selectionMode === 'edge') {
    const edges = hasMir ? mirrorOverlay.edges : base.getEdges();
    for (let ei = 0; ei < edges.length; ei++) {
      const pa = pts[edges[ei].a];
      const pb = pts[edges[ei].b];
      if (!pa || !pb || pa.w <= 0.01 || pb.w <= 0.01) continue;
      if (clipSegFraction2D(pa.x, pa.y, pb.x, pb.y, minX, minY, maxX, maxY) >= COVERAGE_THRESHOLD) {
        const idx = hasMir ? edges[ei].srcEdge : ei;
        if (!set.has(idx)) added++;
        set.add(idx);
        if (hasMir) hitSides.add(mirrorOverlay.edgeSide[ei] || 0);
      }
    }
  } else {
    const faceCount = hasMir ? mirrorOverlay.faces.length : base.faces.length;
    for (let fi = 0; fi < faceCount; fi++) {
      const f = hasMir ? mirrorOverlay.faces[fi].verts : base.faces[fi];
      if (!f || f.length < 3) continue;
      const poly = new Array(f.length);
      let cx = 0;
      let cy = 0;
      let ok = true;
      for (let i = 0; i < f.length; i++) {
        const p = pts[f[i]];
        if (!p || p.w <= 0.01) { ok = false; break; }
        poly[i] = { x: p.x, y: p.y };
        cx += p.x;
        cy += p.y;
      }
      if (!ok) continue;

      const faceArea = polygonArea2D(poly);
      let selected = false;
      if (faceArea > 1.0) {
        const clipped = clipPolyToRect2D(poly, minX, minY, maxX, maxY);
        const overlapArea = polygonArea2D(clipped);
        selected = overlapArea / faceArea >= COVERAGE_THRESHOLD;
      } else {
        // Cara casi de canto respecto a la cámara: evaluar fracción de aristas dentro del recuadro
        let totalLen = 0;
        let insideLen = 0;
        for (let i = 0; i < poly.length; i++) {
          const a = poly[i];
          const b = poly[(i + 1) % poly.length];
          const len = Math.hypot(b.x - a.x, b.y - a.y);
          if (len > 1e-4) {
            totalLen += len;
            insideLen += len * clipSegFraction2D(a.x, a.y, b.x, b.y, minX, minY, maxX, maxY);
          }
        }
        if (totalLen > 1.0) {
          selected = insideLen / totalLen >= COVERAGE_THRESHOLD;
        } else {
          cx /= f.length;
          cy /= f.length;
          selected = cx >= minX && cx <= maxX && cy >= minY && cy <= maxY;
        }
      }

      if (selected) {
        const idx = hasMir ? mirrorOverlay.faces[fi].srcFace : fi;
        if (!set.has(idx)) added++;
        set.add(idx);
        if (hasMir) hitSides.add(mirrorOverlay.faceSide[fi] || 0);
      }
    }
  }

  if (!hasMir || (!additive && hitSides.size === 0) || hitSides.has(0)) {
    editor._activeMirrorSideId = 0;
  } else if (hitSides.size === 1) {
    editor._activeMirrorSideId = hitSides.values().next().value || 0;
  } else if (hitSides.size > 1) {
    // Varios lados reflejados dentro de la caja: conservar el primero reflejado distinto de 0
    for (const sid of hitSides) {
      if (sid > 0) {
        editor._activeMirrorSideId = sid;
        break;
      }
    }
  }

  editor.resetNumericSession?.();
  editor._attached?.onSelectionChange?.(editor.getStats());
  return added;
}
