import { Vec3 } from '../../math/Vec3.js';
import { Mat4 } from '../../math/Mat4.js';
import { clamp } from '../../gizmo/GizmoRenderer2D.js';
import { screenRay } from '../../gizmo/GizmoTransform.js';

const _tmpVec = new Vec3();
const _tmpPos = new Vec3();
const _invMat = new Mat4();
const _vpMat = new Mat4();
const _mvpMat = new Mat4();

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
  const faceHit = base.raycastFace(ray, _invMat);

  if (editor.selectionMode === 'face') {
    return faceHit ? { type: 'face', index: faceHit.faceIndex } : null;
  }

  const hitFaceVerts = faceHit ? new Set() : null;
  const hitFaceEdgeKeys = faceHit && editor.selectionMode === 'edge' ? new Set() : null;
  if (faceHit) {
    const f = base.faces[faceHit.faceIndex];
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
  const verts = base.verts;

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
        best = { type: 'vertex', index: vi };
      }
    }
    return best;
  }

  const tol = touch ? 17 : 11;
  const minX = x - tol, maxX = x + tol, minY = y - tol, maxY = y + tol;
  const edges = base.getEdges();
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
      best = { type: 'edge', index: ei };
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

  const pts = editor._projectBaseVerts(camera, mesh, base, editor._W, editor._H);
  const set = editor.getActiveSelectionSet();
  if (!additive) set.clear();

  const inBox = (p) => p && p.w > 0.01 && p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY;
  const COVERAGE_THRESHOLD = 0.5 - 1e-6;

  let added = 0;
  if (editor.selectionMode === 'vertex') {
    for (let vi = 0; vi < pts.length; vi++) {
      if (inBox(pts[vi])) {
        if (!set.has(vi)) added++;
        set.add(vi);
      }
    }
  } else if (editor.selectionMode === 'edge') {
    const edges = base.getEdges();
    for (let ei = 0; ei < edges.length; ei++) {
      const pa = pts[edges[ei].a];
      const pb = pts[edges[ei].b];
      if (!pa || !pb || pa.w <= 0.01 || pb.w <= 0.01) continue;
      if (clipSegFraction2D(pa.x, pa.y, pb.x, pb.y, minX, minY, maxX, maxY) >= COVERAGE_THRESHOLD) {
        if (!set.has(ei)) added++;
        set.add(ei);
      }
    }
  } else {
    for (let fi = 0; fi < base.faces.length; fi++) {
      const f = base.faces[fi];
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
        if (!set.has(fi)) added++;
        set.add(fi);
      }
    }
  }

  editor.resetNumericSession?.();
  editor._attached?.onSelectionChange?.(editor.getStats());
  return added;
}
