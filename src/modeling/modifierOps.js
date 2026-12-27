import { EditableMesh, edgeKey } from './EditableMesh.js';
import { performOrganicSdfUnion } from './union/organicSdfUnion.js';

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

/**
 * Calcula el volumen firmado de una malla cerrada (positivo = normales hacia afuera).
 */
export function calcSignedVolume(em) {
  let vol = 0;
  const verts = em.verts;
  const faces = em.faces;
  for (let fi = 0; fi < faces.length; fi++) {
    const f = faces[fi];
    if (f.length < 3) continue;
    const p0 = verts[f[0]];
    for (let i = 1; i + 1 < f.length; i++) {
      const p1 = verts[f[i]];
      const p2 = verts[f[i + 1]];
      vol +=
        (p0.x * (p1.y * p2.z - p1.z * p2.y) +
          p0.y * (p1.z * p2.x - p1.x * p2.z) +
          p0.z * (p1.x * p2.y - p1.y * p2.x)) /
        6;
    }
  }
  return vol;
}

export function flipAllFaceNormals(em) {
  for (let fi = 0; fi < em.faces.length; fi++) {
    em.faces[fi].reverse();
    if (Array.isArray(em.faceUvs[fi])) em.faceUvs[fi].reverse();
  }
  em.invalidateTopology();
  return em;
}

/**
 * Conserva únicamente la isla/componente conexa con mayor cantidad de caras.
 */
export function removeDisconnectedShells(em) {
  if (em.faces.length <= 1) return em;
  const topo = em.getTopology();
  const fAdj = Array.from({ length: em.faces.length }, () => []);
  for (let ei = 0; ei < topo.edges.length; ei++) {
    const fs = topo.edges[ei].faces;
    for (let i = 0; i < fs.length; i++) {
      for (let j = i + 1; j < fs.length; j++) {
        fAdj[fs[i]].push(fs[j]);
        fAdj[fs[j]].push(fs[i]);
      }
    }
  }

  const visited = new Uint8Array(em.faces.length);
  let best = [];
  for (let fi = 0; fi < em.faces.length; fi++) {
    if (visited[fi]) continue;
    const comp = [];
    const stack = [fi];
    visited[fi] = 1;
    while (stack.length) {
      const cur = stack.pop();
      comp.push(cur);
      const nbs = fAdj[cur];
      for (let k = 0; k < nbs.length; k++) {
        const nb = nbs[k];
        if (!visited[nb]) {
          visited[nb] = 1;
          stack.push(nb);
        }
      }
    }
    if (comp.length > best.length) best = comp;
  }

  if (best.length === em.faces.length) return em;
  const faces = [];
  const faceUvs = [];
  const remap = new Int32Array(em.verts.length);
  remap.fill(-1);
  const verts = [];
  for (let i = 0; i < best.length; i++) {
    const fi = best[i];
    const f = em.faces[fi];
    const u = em.faceUvs[fi] || f.map(() => [0, 0]);
    const nf = new Array(f.length);
    for (let j = 0; j < f.length; j++) {
      const vi = f[j];
      if (remap[vi] < 0) {
        remap[vi] = verts.length;
        verts.push({ x: em.verts[vi].x, y: em.verts[vi].y, z: em.verts[vi].z });
      }
      nf[j] = remap[vi];
    }
    faces.push(nf);
    faceUvs.push(u.map((x) => [x[0], x[1]]));
  }
  const out = new EditableMesh(verts, faces, faceUvs, [], null);
  out.autoSmoothCos = em.autoSmoothCos;
  return out;
}

/**
 * Recorte de orejas (Ear Clipping) real en el mejor plano 2D del polígono (soporta N-gons cóncavos).
 */
export function triangulatePolygonEarClip(verts, face, uvs) {
  const n = face.length;
  if (n <= 3) return { faces: [face.slice()], uvs: [uvs.map((x) => x.slice())] };

  // Calcular normal de Newell
  let nx = 0, ny = 0, nz = 0;
  for (let i = 0; i < n; i++) {
    const a = verts[face[i]];
    const b = verts[face[(i + 1) % n]];
    nx += (a.y - b.y) * (a.z + b.z);
    ny += (a.z - b.z) * (a.x + b.x);
    nz += (a.x - b.x) * (a.y + b.y);
  }
  const nLen = Math.hypot(nx, ny, nz);
  if (nLen < 1e-9) {
    // Polígono degenerado -> abanico
    const rf = [], ru = [];
    for (let i = 1; i + 1 < n; i++) {
      rf.push([face[0], face[i], face[i + 1]]);
      ru.push([uvs[0].slice(), uvs[i].slice(), uvs[i + 1].slice()]);
    }
    return { faces: rf, uvs: ru };
  }
  nx /= nLen; ny /= nLen; nz /= nLen;

  // Base ortonormal (tU, tV) en el plano
  let rx = 1, ry = 0, rz = 0;
  if (Math.abs(nx) > 0.85) { rx = 0; ry = 1; rz = 0; }
  let ux = ry * nz - rz * ny;
  let uy = rz * nx - rx * nz;
  let uz = rx * ny - ry * nx;
  const ul = Math.hypot(ux, uy, uz) || 1;
  ux /= ul; uy /= ul; uz /= ul;
  const vx = ny * uz - nz * uy;
  const vy = nz * ux - nx * uz;
  const vz = nx * uy - ny * ux;

  const proj = face.map((vi) => {
    const p = verts[vi];
    return [p.x * ux + p.y * uy + p.z * uz, p.x * vx + p.y * vy + p.z * vz];
  });

  // Asegurar orientación CCW en 2D
  let area2 = 0;
  for (let i = 0; i < n; i++) {
    const a = proj[i], b = proj[(i + 1) % n];
    area2 += a[0] * b[1] - b[0] * a[1];
  }
  const order = Array.from({ length: n }, (_, i) => i);
  if (area2 < 0) order.reverse();

  const cross2 = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const ptInTri = (p, a, b, c) => {
    const c1 = cross2(a, b, p);
    const c2 = cross2(b, c, p);
    const c3 = cross2(c, a, p);
    return c1 >= -1e-7 && c2 >= -1e-7 && c3 >= -1e-7;
  };

  const outF = [];
  const outU = [];
  let guard = order.length * order.length + 8;
  while (order.length > 3 && guard-- > 0) {
    let clipped = false;
    for (let i = 0; i < order.length; i++) {
      const iPrev = order[(i - 1 + order.length) % order.length];
      const iCurr = order[i];
      const iNext = order[(i + 1) % order.length];
      const a = proj[iPrev], b = proj[iCurr], c = proj[iNext];
      if (cross2(a, b, c) <= 1e-8) continue; // reflexo o colineal
      let inside = false;
      for (let j = 0; j < order.length; j++) {
        const idx = order[j];
        if (idx === iPrev || idx === iCurr || idx === iNext) continue;
        if (ptInTri(proj[idx], a, b, c)) { inside = true; break; }
      }
      if (inside) continue;
      if (area2 >= 0) {
        outF.push([face[iPrev], face[iCurr], face[iNext]]);
        outU.push([uvs[iPrev].slice(), uvs[iCurr].slice(), uvs[iNext].slice()]);
      } else {
        outF.push([face[iNext], face[iCurr], face[iPrev]]);
        outU.push([uvs[iNext].slice(), uvs[iCurr].slice(), uvs[iPrev].slice()]);
      }
      order.splice(i, 1);
      clipped = true;
      break;
    }
    if (!clipped) break;
  }
  if (order.length >= 3) {
    for (let i = 1; i + 1 < order.length; i++) {
      const ia = order[0], ib = order[i], ic = order[i + 1];
      if (area2 >= 0) {
        outF.push([face[ia], face[ib], face[ic]]);
        outU.push([uvs[ia].slice(), uvs[ib].slice(), uvs[ic].slice()]);
      } else {
        outF.push([face[ic], face[ib], face[ia]]);
        outU.push([uvs[ic].slice(), uvs[ib].slice(), uvs[ia].slice()]);
      }
    }
  }
  return { faces: outF, uvs: outU };
}

/**
 * Calcula el ángulo mínimo interior de un par de triángulos en un quad para el método "Beauty".
 */
export function beautyPickQuadDiagonal(verts, f) {
  const minAngle = (a, b, c) => {
    const tri = [a, b, c];
    let mn = Math.PI;
    for (let i = 0; i < 3; i++) {
      const p0 = verts[tri[i]], p1 = verts[tri[(i + 1) % 3]], p2 = verts[tri[(i + 2) % 3]];
      const ax = p1.x - p0.x, ay = p1.y - p0.y, az = p1.z - p0.z;
      const bx = p2.x - p0.x, by = p2.y - p0.y, bz = p2.z - p0.z;
      const d = (Math.hypot(ax, ay, az) * Math.hypot(bx, by, bz)) || 1;
      const ang = Math.acos(clamp((ax * bx + ay * by + az * bz) / d, -1, 1));
      if (ang < mn) mn = ang;
    }
    return mn;
  };
  const q02 = Math.min(minAngle(f[0], f[1], f[2]), minAngle(f[0], f[2], f[3]));
  const q13 = Math.min(minAngle(f[1], f[2], f[3]), minAngle(f[1], f[3], f[0]));
  return q02 >= q13;
}

/**
 * Disolución plana real: agrupa regiones coplanares conectadas y reconstruye su contorno N-gon.
 */
export function dissolveCoplanarRegions(em, angleDeg = 5) {
  const cosLimit = Math.cos((clamp(angleDeg, 0.5, 90) * Math.PI) / 180);
  const fCount = em.faces.length;
  if (fCount <= 1) return em;

  const fNormals = new Array(fCount);
  for (let fi = 0; fi < fCount; fi++) {
    const f = em.faces[fi];
    if (f.length < 3) { fNormals[fi] = [0, 1, 0]; continue; }
    let nx = 0, ny = 0, nz = 0;
    const p0 = em.verts[f[0]];
    for (let i = 1; i + 1 < f.length; i++) {
      const p1 = em.verts[f[i]], p2 = em.verts[f[i + 1]];
      nx += (p1.y - p0.y) * (p2.z - p0.z) - (p1.z - p0.z) * (p2.y - p0.y);
      ny += (p1.z - p0.z) * (p2.x - p0.x) - (p1.x - p0.x) * (p2.z - p0.z);
      nz += (p1.x - p0.x) * (p2.y - p0.y) - (p1.y - p0.y) * (p2.x - p0.x);
    }
    const len = Math.hypot(nx, ny, nz) || 1;
    fNormals[fi] = [nx / len, ny / len, nz / len];
  }

  const topo = em.getTopology();
  const adj = Array.from({ length: fCount }, () => []);
  for (let ei = 0; ei < topo.edges.length; ei++) {
    const e = topo.edges[ei];
    if (e.faces.length !== 2) continue;
    const [f0, f1] = e.faces;
    const n0 = fNormals[f0], n1 = fNormals[f1];
    if (n0[0] * n1[0] + n0[1] * n1[1] + n0[2] * n1[2] >= cosLimit) {
      adj[f0].push(f1);
      adj[f1].push(f0);
    }
  }

  const visited = new Uint8Array(fCount);
  const outFaces = [];
  const outUvs = [];

  for (let start = 0; start < fCount; start++) {
    if (visited[start]) continue;
    const baseN = fNormals[start];
    const group = [];
    const stack = [start];
    visited[start] = 1;
    while (stack.length) {
      const cur = stack.pop();
      group.push(cur);
      for (const nb of adj[cur]) {
        if (visited[nb]) continue;
        const nn = fNormals[nb];
        if (baseN[0] * nn[0] + baseN[1] * nn[1] + baseN[2] * nn[2] >= cosLimit) {
          visited[nb] = 1;
          stack.push(nb);
        }
      }
    }

    if (group.length === 1) {
      const fi = group[0];
      outFaces.push(em.faces[fi].slice());
      outUvs.push((em.faceUvs[fi] || em.faces[fi].map(() => [0, 0])).map((x) => x.slice()));
      continue;
    }

    // Recopilar aristas dirigidas cuyo opuesto no esté en la región
    const dirSet = new Map();
    const uvMap = new Map();
    for (const fi of group) {
      const f = em.faces[fi];
      const u = em.faceUvs[fi] || f.map(() => [0, 0]);
      for (let i = 0; i < f.length; i++) {
        const j = (i + 1) % f.length;
        const a = f[i], b = f[j];
        const revKey = `${b}>${a}`;
        if (dirSet.has(revKey)) {
          dirSet.delete(revKey);
        } else {
          dirSet.set(`${a}>${b}`, [a, b]);
          if (!uvMap.has(a)) uvMap.set(a, u[i] || [0, 0]);
        }
      }
    }

    const nextMap = new Map();
    for (const [a, b] of dirSet.values()) {
      if (!nextMap.has(a)) nextMap.set(a, b);
    }

    // Seguir el ciclo principal de contorno
    const loops = [];
    const usedStart = new Set();
    for (const a0 of nextMap.keys()) {
      if (usedStart.has(a0)) continue;
      const loop = [];
      let cur = a0;
      let guard = dirSet.size + 4;
      while (cur !== undefined && !usedStart.has(cur) && guard-- > 0) {
        usedStart.add(cur);
        loop.push(cur);
        cur = nextMap.get(cur);
      }
      if (cur === a0 && loop.length >= 3) loops.push(loop);
    }

    // Si hay un solo bucle limpio (sin agujeros), emitimos el N-gon disuelto; si no, conservamos caras originales
    if (loops.length === 1 && loops[0].length <= 64) {
      const loop = loops[0];
      outFaces.push(loop);
      outUvs.push(loop.map((vi) => (uvMap.get(vi) || [0, 0]).slice()));
    } else {
      for (const fi of group) {
        outFaces.push(em.faces[fi].slice());
        outUvs.push((em.faceUvs[fi] || em.faces[fi].map(() => [0, 0])).map((x) => x.slice()));
      }
    }
  }

  const out = new EditableMesh(em.verts.map((v) => ({ x: v.x, y: v.y, z: v.z })), outFaces, outUvs, [], null);
  out.autoSmoothCos = em.autoSmoothCos;
  return out;
}

/**
 * Re-pondera las normales de una Geometry final usando área de cara, ángulo de esquina o combinado.
 */
export function applyWeightedNormalsToGeometry(geo, params = {}) {
  const posAttr = geo?.attributes?.position;
  const norAttr = geo?.attributes?.normal;
  if (!posAttr?.array || !norAttr?.array) return;

  const pos = posAttr.array;
  const nor = norAttr.array;
  const idx = geo.index ? geo.index.array : null;
  const vCount = posAttr.count;
  const tris = idx ? (idx.length / 3) | 0 : (vCount / 3) | 0;
  if (!tris) return;

  const mode = params.mode || 'faceArea';
  const weightExp = clamp(Number(params.weight ?? 50) / 25, 0.25, 4);
  const keepSharp = params.keepSharp !== false;
  const sharpCos = keepSharp ? Math.cos((clamp(Number(params.angleLimit ?? 35), 0, 180) * Math.PI) / 180) : -2;

  const triN = new Float32Array(tris * 3);
  const triArea = new Float32Array(tris);
  for (let t = 0; t < tris; t++) {
    const a = idx ? idx[t * 3] : t * 3;
    const b = idx ? idx[t * 3 + 1] : t * 3 + 1;
    const c = idx ? idx[t * 3 + 2] : t * 3 + 2;
    const e1x = pos[b * 3] - pos[a * 3], e1y = pos[b * 3 + 1] - pos[a * 3 + 1], e1z = pos[b * 3 + 2] - pos[a * 3 + 2];
    const e2x = pos[c * 3] - pos[a * 3], e2y = pos[c * 3 + 1] - pos[a * 3 + 1], e2z = pos[c * 3 + 2] - pos[a * 3 + 2];
    const nx = e1y * e2z - e1z * e2y;
    const ny = e1z * e2x - e1x * e2z;
    const nz = e1x * e2y - e1y * e2x;
    const len = Math.hypot(nx, ny, nz) || 1e-8;
    triN[t * 3] = nx / len;
    triN[t * 3 + 1] = ny / len;
    triN[t * 3 + 2] = nz / len;
    triArea[t] = len * 0.5;
  }

  // Agrupar vértices por posición cuantizada para compartir normales en mallas split/indexed
  const posKey = (vi) => `${Math.round(pos[vi * 3] * 1e4)},${Math.round(pos[vi * 3 + 1] * 1e4)},${Math.round(pos[vi * 3 + 2] * 1e4)}`;
  const vertTris = new Map();
  for (let t = 0; t < tris; t++) {
    for (let k = 0; k < 3; k++) {
      const vi = idx ? idx[t * 3 + k] : t * 3 + k;
      const key = posKey(vi);
      let list = vertTris.get(key);
      if (!list) { list = []; vertTris.set(key, list); }
      list.push(t);
    }
  }

  for (let t = 0; t < tris; t++) {
    const fnx = triN[t * 3], fny = triN[t * 3 + 1], fnz = triN[t * 3 + 2];
    const i0 = idx ? idx[t * 3] : t * 3;
    const i1 = idx ? idx[t * 3 + 1] : t * 3 + 1;
    const i2 = idx ? idx[t * 3 + 2] : t * 3 + 2;
    const corners = [i0, i1, i2];
    for (let k = 0; k < 3; k++) {
      const vi = corners[k];
      const list = vertTris.get(posKey(vi));
      if (!list) continue;
      let sx = 0, sy = 0, sz = 0;
      for (let j = 0; j < list.length; j++) {
        const ot = list[j];
        const onx = triN[ot * 3], ony = triN[ot * 3 + 1], onz = triN[ot * 3 + 2];
        const dot = fnx * onx + fny * ony + fnz * onz;
        if (keepSharp && ot !== t && dot < sharpCos) continue;
        let w = 1;
        if (mode === 'faceArea') w = Math.pow(Math.max(1e-6, triArea[ot]), weightExp);
        else if (mode === 'cornerAngle') w = Math.pow(Math.max(0.01, 1 - Math.abs(Math.min(1, dot)) * 0.5), weightExp);
        else w = Math.pow(Math.max(1e-6, triArea[ot]), weightExp * 0.75);
        sx += onx * w;
        sy += ony * w;
        sz += onz * w;
      }
      const sl = Math.hypot(sx, sy, sz);
      if (sl > 1e-8) {
        nor[vi * 3] = sx / sl;
        nor[vi * 3 + 1] = sy / sl;
        nor[vi * 3 + 2] = sz / sl;
      }
    }
  }
  norAttr.needsUpdate = true;
}

/**
 * Closest point on triangle ABC to point P.
 */
function closestPointOnTriangle(px, py, pz, a, b, c) {
  const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z;
  const acx = c.x - a.x, acy = c.y - a.y, acz = c.z - a.z;
  const apx = px - a.x, apy = py - a.y, apz = pz - a.z;
  const d1 = abx * apx + aby * apy + abz * apz;
  const d2 = acx * apx + acy * apy + acz * apz;
  if (d1 <= 0 && d2 <= 0) return [a.x, a.y, a.z];

  const bpx = px - b.x, bpy = py - b.y, bpz = pz - b.z;
  const d3 = abx * bpx + aby * bpy + abz * bpz;
  const d4 = acx * bpx + acy * bpy + acz * bpz;
  if (d3 >= 0 && d4 <= d3) return [b.x, b.y, b.z];

  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const v = d1 / (d1 - d3);
    return [a.x + v * abx, a.y + v * aby, a.z + v * abz];
  }

  const cpx = px - c.x, cpy = py - c.y, cpz = pz - c.z;
  const d5 = abx * cpx + aby * cpy + abz * cpz;
  const d6 = acx * cpx + acy * cpy + acz * cpz;
  if (d6 >= 0 && d5 <= d6) return [c.x, c.y, c.z];

  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const w = d2 / (d2 - d6);
    return [a.x + w * acx, a.y + w * acy, a.z + w * acz];
  }

  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / (d4 - d3 + (d5 - d6));
    return [b.x + w * (c.x - b.x), b.y + w * (c.y - b.y), b.z + w * (c.z - b.z)];
  }

  const denom = 1 / (va + vb + vc);
  const v = vb * denom;
  const w = vc * denom;
  return [a.x + abx * v + acx * w, a.y + aby * v + acy * w, a.z + abz * v + acz * w];
}

function getWorldVertsAndTris(meshObj) {
  const geo = meshObj?.geometry;
  const pos = geo?.attributes?.position?.array;
  if (!pos) return null;
  const m = meshObj.matrixWorld?.elements;
  const vCount = (pos.length / 3) | 0;
  const verts = new Array(vCount);
  for (let i = 0; i < vCount; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    if (m) {
      verts[i] = {
        x: m[0] * x + m[4] * y + m[8] * z + m[12],
        y: m[1] * x + m[5] * y + m[9] * z + m[13],
        z: m[2] * x + m[6] * y + m[10] * z + m[14],
      };
    } else {
      verts[i] = { x, y, z };
    }
  }
  const idx = geo.index ? geo.index.array : null;
  const triCount = idx ? (idx.length / 3) | 0 : (vCount / 3) | 0;
  const tris = [];
  for (let t = 0; t < triCount; t++) {
    const a = idx ? idx[t * 3] : t * 3;
    const b = idx ? idx[t * 3 + 1] : t * 3 + 1;
    const c = idx ? idx[t * 3 + 2] : t * 3 + 2;
    tris.push([a, b, c]);
  }
  return { verts, tris };
}

/**
 * Proyecta vértices de `em` sobre la superficie de un Mesh real de la escena (`targetObj`).
 */
export function projectToMeshSurface(em, targetObj, params = {}) {
  const data = getWorldVertsAndTris(targetObj);
  if (!data || !data.tris.length) return em;
  const factor = clamp(Number(params.factor ?? 1), 0, 1);
  const offset = Number(params.offset ?? 0);
  const { verts: tVerts, tris } = data;
  // Limitar búsqueda en mallas ultra densas para mantener fluidez móvil
  const step = tris.length > 2400 ? Math.ceil(tris.length / 2400) : 1;

  for (let i = 0; i < em.verts.length; i++) {
    const v = em.verts[i];
    let bestD2 = Infinity;
    let bestP = null;
    let bestN = [0, 1, 0];
    for (let t = 0; t < tris.length; t += step) {
      const [ia, ib, ic] = tris[t];
      const a = tVerts[ia], b = tVerts[ib], c = tVerts[ic];
      const cp = closestPointOnTriangle(v.x, v.y, v.z, a, b, c);
      const dx = cp[0] - v.x, dy = cp[1] - v.y, dz = cp[2] - v.z;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestP = cp;
        const nx = (b.y - a.y) * (c.z - a.z) - (b.z - a.z) * (c.y - a.y);
        const ny = (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z);
        const nz = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
        const nl = Math.hypot(nx, ny, nz) || 1;
        bestN = [nx / nl, ny / nl, nz / nl];
      }
    }
    if (bestP) {
      const tx = bestP[0] + bestN[0] * offset;
      const ty = bestP[1] + bestN[1] * offset;
      const tz = bestP[2] + bestN[2] * offset;
      v.x += (tx - v.x) * factor;
      v.y += (ty - v.y) * factor;
      v.z += (tz - v.z) * factor;
    }
  }
  em.invalidateTopology();
  return em;
}

/**
 * Crea un cubo/esfera EditableMesh rápido para Boolean sin objeto externo o como respaldo.
 */
function makePrimitiveBoxEm(size, ox, oy, oz) {
  const h = size * 0.5;
  const verts = [
    { x: -h + ox, y: -h + oy, z: -h + oz },
    { x: h + ox, y: -h + oy, z: -h + oz },
    { x: h + ox, y: h + oy, z: -h + oz },
    { x: -h + ox, y: h + oy, z: -h + oz },
    { x: -h + ox, y: -h + oy, z: h + oz },
    { x: h + ox, y: -h + oy, z: h + oz },
    { x: h + ox, y: h + oy, z: h + oz },
    { x: -h + ox, y: h + oy, z: h + oz },
  ];
  const faces = [
    [0, 3, 2, 1],
    [4, 5, 6, 7],
    [0, 1, 5, 4],
    [2, 3, 7, 6],
    [0, 4, 7, 3],
    [1, 2, 6, 5],
  ];
  return new EditableMesh(verts, faces, faces.map(() => [[0, 0], [1, 0], [1, 1], [0, 1]]), [], null);
}

function transformPointByMat4(m, x, y, z) {
  return {
    x: m[0] * x + m[4] * y + m[8] * z + m[12],
    y: m[1] * x + m[5] * y + m[9] * z + m[13],
    z: m[2] * x + m[6] * y + m[10] * z + m[14],
  };
}

function getMeshTrisArray(em) {
  const tris = [];
  for (let fi = 0; fi < em.faces.length; fi++) {
    const f = em.faces[fi];
    if (f.length < 3) continue;
    const p0 = em.verts[f[0]];
    for (let i = 1; i + 1 < f.length; i++) {
      tris.push([p0, em.verts[f[i]], em.verts[f[i + 1]]]);
    }
  }
  return tris;
}

function getEmBounds(em) {
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < em.verts.length; i++) {
    const v = em.verts[i];
    if (v.x < minX) minX = v.x; if (v.x > maxX) maxX = v.x;
    if (v.y < minY) minY = v.y; if (v.y > maxY) maxY = v.y;
    if (v.z < minZ) minZ = v.z; if (v.z > maxZ) maxZ = v.z;
  }
  return { minX, minY, minZ, maxX, maxY, maxZ };
}

function rayIntersectsTriangle(ox, oy, oz, dx, dy, dz, a, b, c) {
  const e1x = b.x - a.x, e1y = b.y - a.y, e1z = b.z - a.z;
  const e2x = c.x - a.x, e2y = c.y - a.y, e2z = c.z - a.z;
  const hx = dy * e2z - dz * e2y;
  const hy = dz * e2x - dx * e2z;
  const hz = dx * e2y - dy * e2x;
  const det = e1x * hx + e1y * hy + e1z * hz;
  if (det > -1e-9 && det < 1e-9) return -1;
  const invDet = 1 / det;
  const sx = ox - a.x, sy = oy - a.y, sz = oz - a.z;
  const u = invDet * (sx * hx + sy * hy + sz * hz);
  if (u < -1e-6 || u > 1 + 1e-6) return -1;
  const qx = sy * e1z - sz * e1y;
  const qy = sz * e1x - sx * e1z;
  const qz = sx * e1y - sy * e1x;
  const v = invDet * (dx * qx + dy * qy + dz * qz);
  if (v < -1e-6 || u + v > 1 + 1e-6) return -1;
  const t = invDet * (e2x * qx + e2y * qy + e2z * qz);
  return t > 1e-6 ? t : -1;
}

/**
 * Prueba exacta punto-dentro-de-malla cerrada por ray-casting impar-par (3 direcciones no axiales para evitar aristas).
 */
function isPointInsideClosedMesh(px, py, pz, tris, bounds) {
  if (px < bounds.minX - 1e-5 || px > bounds.maxX + 1e-5 ||
      py < bounds.minY - 1e-5 || py > bounds.maxY + 1e-5 ||
      pz < bounds.minZ - 1e-5 || pz > bounds.maxZ + 1e-5) {
    return false;
  }
  const dirs = [
    [0.9851, 0.1317, 0.1104],
    [0.1043, 0.9869, 0.1231],
    [0.1219, 0.1058, 0.9869],
  ];
  let votes = 0;
  for (let d = 0; d < 3; d++) {
    const [dx, dy, dz] = dirs[d];
    let hits = 0;
    for (let i = 0; i < tris.length; i++) {
      const [a, b, c] = tris[i];
      if (rayIntersectsTriangle(px, py, pz, dx, dy, dz, a, b, c) > 0) hits++;
    }
    if ((hits & 1) === 1) votes++;
  }
  return votes >= 2;
}

function getFaceCentroid(em, f) {
  let cx = 0, cy = 0, cz = 0;
  for (let i = 0; i < f.length; i++) {
    const v = em.verts[f[i]];
    cx += v.x; cy += v.y; cz += v.z;
  }
  const inv = 1 / Math.max(1, f.length);
  return { x: cx * inv, y: cy * inv, z: cz * inv };
}

function subdivideMeshOnceForBool(em, maxFaces = 4800) {
  if (em.faces.length * 4 > maxFaces) return em;
  const verts = em.verts.map((v) => ({ x: v.x, y: v.y, z: v.z }));
  const faces = [];
  const faceUvs = [];
  const edgeMid = new Map();
  const getMid = (a, b) => {
    const k = edgeKey(a, b);
    let idx = edgeMid.get(k);
    if (idx === undefined) {
      const va = em.verts[a], vb = em.verts[b];
      idx = verts.length;
      verts.push({ x: (va.x + vb.x) * 0.5, y: (va.y + vb.y) * 0.5, z: (va.z + vb.z) * 0.5 });
      edgeMid.set(k, idx);
    }
    return idx;
  };
  for (let fi = 0; fi < em.faces.length; fi++) {
    const f = em.faces[fi];
    const u = em.faceUvs[fi] || f.map(() => [0, 0]);
    const n = f.length;
    if (n < 3) continue;
    let cx = 0, cy = 0, cz = 0, cu = 0, cv = 0;
    for (let i = 0; i < n; i++) {
      const v = em.verts[f[i]];
      cx += v.x; cy += v.y; cz += v.z;
      cu += u[i]?.[0] || 0; cv += u[i]?.[1] || 0;
    }
    const cIdx = verts.length;
    verts.push({ x: cx / n, y: cy / n, z: cz / n });
    const cUv = [cu / n, cv / n];
    const mids = [];
    const midUvs = [];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      mids.push(getMid(f[i], f[j]));
      midUvs.push([((u[i]?.[0] || 0) + (u[j]?.[0] || 0)) * 0.5, ((u[i]?.[1] || 0) + (u[j]?.[1] || 0)) * 0.5]);
    }
    for (let i = 0; i < n; i++) {
      const prev = (i - 1 + n) % n;
      faces.push([f[i], mids[i], cIdx, mids[prev]]);
      faceUvs.push([u[i] ? u[i].slice() : [0, 0], midUvs[i].slice(), cUv.slice(), midUvs[prev].slice()]);
    }
  }
  const out = new EditableMesh(verts, faces, faceUvs, [], null);
  out.autoSmoothCos = em.autoSmoothCos;
  return out;
}

function splitStraddlingFaces(em, cutterTris, cutterBounds, passes = 2) {
  let cur = em;
  for (let pass = 0; pass < passes; pass++) {
    if (cur.faces.length > 3600) break;
    let changed = false;
    const verts = cur.verts.map((v) => ({ x: v.x, y: v.y, z: v.z }));
    const faces = [];
    const faceUvs = [];
    const vertIn = new Int8Array(cur.verts.length);
    vertIn.fill(-1);
    const isVertIn = (vi) => {
      if (vertIn[vi] === -1) {
        const v = cur.verts[vi];
        vertIn[vi] = isPointInsideClosedMesh(v.x, v.y, v.z, cutterTris, cutterBounds) ? 1 : 0;
      }
      return vertIn[vi] === 1;
    };
    const edgeMid = new Map();
    const getMid = (a, b) => {
      const k = edgeKey(a, b);
      let idx = edgeMid.get(k);
      if (idx === undefined) {
        const va = cur.verts[a], vb = cur.verts[b];
        idx = verts.length;
        verts.push({ x: (va.x + vb.x) * 0.5, y: (va.y + vb.y) * 0.5, z: (va.z + vb.z) * 0.5 });
        edgeMid.set(k, idx);
      }
      return idx;
    };

    for (let fi = 0; fi < cur.faces.length; fi++) {
      const f = cur.faces[fi];
      const u = cur.faceUvs[fi] || f.map(() => [0, 0]);
      const n = f.length;
      if (n < 3) continue;
      let anyIn = false, anyOut = false;
      for (let i = 0; i < n; i++) {
        if (isVertIn(f[i])) anyIn = true;
        else anyOut = true;
      }
      if (!(anyIn && anyOut)) {
        faces.push(f.slice());
        faceUvs.push(u.map((x) => x.slice()));
        continue;
      }
      changed = true;
      let cx = 0, cy = 0, cz = 0, cu = 0, cv = 0;
      for (let i = 0; i < n; i++) {
        const v = cur.verts[f[i]];
        cx += v.x; cy += v.y; cz += v.z;
        cu += u[i]?.[0] || 0; cv += u[i]?.[1] || 0;
      }
      const cIdx = verts.length;
      verts.push({ x: cx / n, y: cy / n, z: cz / n });
      const cUv = [cu / n, cv / n];
      const mids = [];
      const midUvs = [];
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        mids.push(getMid(f[i], f[j]));
        midUvs.push([((u[i]?.[0] || 0) + (u[j]?.[0] || 0)) * 0.5, ((u[i]?.[1] || 0) + (u[j]?.[1] || 0)) * 0.5]);
      }
      for (let i = 0; i < n; i++) {
        const prev = (i - 1 + n) % n;
        faces.push([f[i], mids[i], cIdx, mids[prev]]);
        faceUvs.push([u[i] ? u[i].slice() : [0, 0], midUvs[i].slice(), cUv.slice(), midUvs[prev].slice()]);
      }
    }
    if (!changed) break;
    cur = new EditableMesh(verts, faces, faceUvs, [], null);
    cur.autoSmoothCos = em.autoSmoothCos;
  }
  return cur;
}

/**
 * Modificador Booleana (Union / Difference / Intersection) con prueba exacta de volumen y cáscaras cerradas.
 */
export function applyBooleanOp(em, p, context, warnings) {
  const op = p.operation || 'union';
  const targetObj = p.targetObject && context?.resolveObject ? context.resolveObject(p.targetObject) : null;
  const hostObj = context?.hostObject || null;
  let otherEm = null;
  if (targetObj?.geometry) {
    otherEm = EditableMesh.fromGeometry(targetObj.geometry, { reconstructQuads: true });
    targetObj.updateWorldMatrix?.(true, false);
    const tMat = targetObj.matrixWorld?.elements;
    const hMat = hostObj?.matrixWorld?.elements;
    if (tMat && hMat) {
      hostObj.updateWorldMatrix?.(true, false);
      const hInv = hostObj.matrixWorld.clone().invert().elements;
      for (let i = 0; i < otherEm.verts.length; i++) {
        const v = otherEm.verts[i];
        const w = transformPointByMat4(tMat, v.x, v.y, v.z);
        otherEm.verts[i] = transformPointByMat4(hInv, w.x, w.y, w.z);
      }
    } else if (tMat) {
      for (let i = 0; i < otherEm.verts.length; i++) {
        const v = otherEm.verts[i];
        otherEm.verts[i] = transformPointByMat4(tMat, v.x, v.y, v.z);
      }
    } else if (targetObj.position) {
      const ox = targetObj.position.x || 0, oy = targetObj.position.y || 0, oz = targetObj.position.z || 0;
      const hx = hostObj?.position?.x || 0, hy = hostObj?.position?.y || 0, hz = hostObj?.position?.z || 0;
      for (const v of otherEm.verts) { v.x += ox - hx; v.y += oy - hy; v.z += oz - hz; }
    }
  } else {
    otherEm = makePrimitiveBoxEm(
      Math.max(0.1, Number(p.cutterSize ?? 0.85)),
      Number(p.offsetX ?? 0.35),
      Number(p.offsetY ?? 0.2),
      Number(p.offsetZ ?? 0)
    );
  }

  // Unión orgánica SDF existente si es unión
  if (op === 'union') {
    try {
      const merged = performOrganicSdfUnion(em, otherEm, { maxDim: 22 });
      if (merged && merged.faces?.length) {
        merged.autoSmoothCos = em.autoSmoothCos;
        return merged;
      }
    } catch {
      // Fall through to exact shell-CSG
    }
  }

  const boundsA = getEmBounds(em);
  const boundsB = getEmBounds(otherEm);
  const trisA = getMeshTrisArray(em);
  const trisB = getMeshTrisArray(otherEm);
  const useExactShell = trisA.length <= 2400 && trisB.length <= 2400 && trisA.length > 0 && trisB.length > 0;

  if (useExactShell) {
    // Subdividir levemente mallas de baja densidad (como un cubo de 6 caras) solo en zonas de cruce
    let workA = em.faces.length < 24 ? subdivideMeshOnceForBool(em, 1200) : em;
    let workB = otherEm.faces.length < 24 ? subdivideMeshOnceForBool(otherEm, 1200) : otherEm;
    workA = splitStraddlingFaces(workA, trisB, boundsB, 2);
    workB = splitStraddlingFaces(workB, trisA, boundsA, 2);

    const outVerts = workA.verts.map((v) => ({ x: v.x, y: v.y, z: v.z }));
    const bOff = outVerts.length;
    for (let i = 0; i < workB.verts.length; i++) {
      const v = workB.verts[i];
      outVerts.push({ x: v.x, y: v.y, z: v.z });
    }
    const faces = [];
    const faceUvs = [];

    for (let fi = 0; fi < workA.faces.length; fi++) {
      const f = workA.faces[fi];
      const u = workA.faceUvs[fi] || f.map(() => [0, 0]);
      const c = getFaceCentroid(workA, f);
      const isInB = isPointInsideClosedMesh(c.x, c.y, c.z, trisB, boundsB);
      const keep = op === 'difference' ? !isInB : op === 'intersect' ? isInB : !isInB;
      if (keep) {
        faces.push(f.slice());
        faceUvs.push(u.map((x) => x.slice()));
      }
    }

    for (let fi = 0; fi < workB.faces.length; fi++) {
      const f = workB.faces[fi];
      const u = workB.faceUvs[fi] || f.map(() => [0, 0]);
      const c = getFaceCentroid(workB, f);
      const isInA = isPointInsideClosedMesh(c.x, c.y, c.z, trisA, boundsA);
      if (op === 'difference' && isInA) {
        faces.push(f.slice().reverse().map((vi) => vi + bOff));
        faceUvs.push(u.slice().reverse().map((x) => x.slice()));
      } else if (op === 'intersect' && isInA) {
        faces.push(f.map((vi) => vi + bOff));
        faceUvs.push(u.map((x) => x.slice()));
      } else if (op === 'union' && !isInA) {
        faces.push(f.map((vi) => vi + bOff));
        faceUvs.push(u.map((x) => x.slice()));
      }
    }

    if (faces.length > 0) {
      const remap = new Int32Array(outVerts.length);
      remap.fill(-1);
      const compactVerts = [];
      for (let fi = 0; fi < faces.length; fi++) {
        const f = faces[fi];
        for (let i = 0; i < f.length; i++) {
          const vi = f[i];
          if (remap[vi] < 0) {
            remap[vi] = compactVerts.length;
            compactVerts.push(outVerts[vi]);
          }
          f[i] = remap[vi];
        }
      }
      const out = new EditableMesh(compactVerts, faces, faceUvs, [], null);
      out.autoSmoothCos = em.autoSmoothCos;
      return out;
    }
  }

  warnings.push('Booleana dejó la malla vacía o superó el límite exacto; se conservó la geometría previa.');
  return em;
}

/**
 * Modificador Máscara (oculta caras por eje, radio o patrón).
 */
export function applyMaskOp(em, p) {
  const mode = p.mode || 'axis';
  const axis = p.axis === 'x' || p.axis === 'z' ? p.axis : 'y';
  const threshold = clamp(Number(p.threshold ?? 0.5), 0, 1);
  const invert = Boolean(p.invert);

  let minC = Infinity, maxC = -Infinity;
  let maxR = 1e-5;
  for (const v of em.verts) {
    const c = axis === 'x' ? v.x : axis === 'z' ? v.z : v.y;
    if (c < minC) minC = c; if (c > maxC) maxC = c;
    const r = Math.hypot(v.x, v.y, v.z);
    if (r > maxR) maxR = r;
  }
  const span = Math.max(1e-5, maxC - minC);

  const faces = [];
  const faceUvs = [];
  for (let fi = 0; fi < em.faces.length; fi++) {
    const f = em.faces[fi];
    const u = em.faceUvs[fi] || f.map(() => [0, 0]);
    let cx = 0, cy = 0, cz = 0;
    for (let i = 0; i < f.length; i++) {
      const v = em.verts[f[i]];
      cx += v.x; cy += v.y; cz += v.z;
    }
    cx /= f.length; cy /= f.length; cz /= f.length;
    let val = 0;
    if (mode === 'radius') val = Math.hypot(cx, cy, cz) / maxR;
    else if (mode === 'checker') val = ((fi % 2) === 0 ? 0.2 : 0.8);
    else val = ((axis === 'x' ? cx : axis === 'z' ? cz : cy) - minC) / span;

    const pass = invert ? val > threshold : val <= threshold;
    if (pass) {
      faces.push(f.slice());
      faceUvs.push(u.map((x) => x.slice()));
    }
  }
  if (!faces.length) return new EditableMesh([{ x: 0, y: 0, z: 0 }], [], [], [], null);
  const out = new EditableMesh(em.verts.map((v) => ({ x: v.x, y: v.y, z: v.z })), faces, faceUvs, [], null);
  out.autoSmoothCos = em.autoSmoothCos;
  return out;
}

/**
 * Modificador Construir (revela caras progresivamente según progreso o tiempo de línea de tiempo).
 */
export function applyBuildOp(em, p, context) {
  const total = em.faces.length;
  if (!total) return em;
  let frac = clamp(Number(p.progress ?? 1), 0, 1);
  if (p.useTimeline && context && Number.isFinite(context.time)) {
    const startSec = Number(p.startSec ?? 0);
    const durSec = Math.max(0.05, Number(p.durationSec ?? 3));
    frac = clamp((context.time - startSec) / durSec, 0, 1);
  }
  const count = Math.round(frac * total);
  if (count >= total) return em;
  if (count <= 0) return new EditableMesh([{ x: 0, y: 0, z: 0 }], [], [], [], null);

  let order = Array.from({ length: total }, (_, i) => i);
  if (p.randomize) {
    let s = (Math.round(Number(p.seed ?? 1)) + 1) * 1664525;
    for (let i = order.length - 1; i > 0; i--) {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      const j = s % (i + 1);
      [order[i], order[j]] = [order[j], order[i]];
    }
  }
  if (p.reverse) order.reverse();
  const chosen = order.slice(0, count);
  const faces = chosen.map((fi) => em.faces[fi].slice());
  const faceUvs = chosen.map((fi) => (em.faceUvs[fi] || em.faces[fi].map(() => [0, 0])).map((x) => x.slice()));
  const out = new EditableMesh(em.verts.map((v) => ({ x: v.x, y: v.y, z: v.z })), faces, faceUvs, [], null);
  out.autoSmoothCos = em.autoSmoothCos;
  return out;
}

/**
 * Aplica una curva superelíptica (`profile`) local sobre los vértices de un bisel multi-segmento:
 * 0.5 = chaflán plano/circular estándar, > 0.5 = convexo hacia afuera, < 0.5 = cóncavo hacia adentro.
 */
export function applyProfileShape(baseEm, beveledEm, profile = 0.5) {
  if (Math.abs(profile - 0.5) < 0.02 || !baseEm.verts.length) return beveledEm;
  const origCount = baseEm.verts.length;
  const baseNormals = Array.from({ length: origCount }, () => [0, 0, 0]);
  for (let fi = 0; fi < baseEm.faces.length; fi++) {
    const f = baseEm.faces[fi];
    if (f.length < 3) continue;
    const p0 = baseEm.verts[f[0]];
    let nx = 0, ny = 0, nz = 0;
    for (let i = 1; i + 1 < f.length; i++) {
      const p1 = baseEm.verts[f[i]], p2 = baseEm.verts[f[i + 1]];
      nx += (p1.y - p0.y) * (p2.z - p0.z) - (p1.z - p0.z) * (p2.y - p0.y);
      ny += (p1.z - p0.z) * (p2.x - p0.x) - (p1.x - p0.x) * (p2.z - p0.z);
      nz += (p1.x - p0.x) * (p2.y - p0.y) - (p1.y - p0.y) * (p2.x - p0.x);
    }
    for (let i = 0; i < f.length; i++) {
      const n = baseNormals[f[i]];
      n[0] += nx; n[1] += ny; n[2] += nz;
    }
  }
  for (let i = 0; i < origCount; i++) {
    const n = baseNormals[i];
    const l = Math.hypot(n[0], n[1], n[2]);
    if (l > 1e-8) { n[0] /= l; n[1] /= l; n[2] /= l; }
  }

  const k = clamp((profile - 0.5) * 2.0, -1, 1);
  // Precalcular radio medio del bisel para escalar la curvatura de forma local
  const totalV = beveledEm.verts.length;
  for (let i = origCount; i < totalV; i++) {
    const v = beveledEm.verts[i];
    let bestIdx = 0;
    let bestD2 = Infinity;
    for (let j = 0; j < origCount; j++) {
      const bv = baseEm.verts[j];
      const d2 = (v.x - bv.x) ** 2 + (v.y - bv.y) ** 2 + (v.z - bv.z) ** 2;
      if (d2 < bestD2) { bestD2 = d2; bestIdx = j; }
    }
    const bv = baseEm.verts[bestIdx];
    const n = baseNormals[bestIdx];
    const localDist = Math.sqrt(bestD2);
    // Empujar localmente a lo largo de la normal de la esquina/arista original
    const shift = localDist * k * 0.42;
    const dx = v.x - bv.x, dy = v.y - bv.y, dz = v.z - bv.z;
    const dLen = Math.hypot(dx, dy, dz);
    if (dLen > 1e-6 && (Math.abs(n[0]) + Math.abs(n[1]) + Math.abs(n[2]) > 0.1)) {
      v.x += n[0] * shift;
      v.y += n[1] * shift;
      v.z += n[2] * shift;
    }
  }
  beveledEm.invalidateTopology();
  return beveledEm;
}

/**
 * Aplica `keepCorners` en vértices de borde abierto de grado 2 fijándolos como esquinas duras.
 */
export function markBoundaryCorners(em) {
  const topo = em.getTopology();
  const boundaryCount = new Uint16Array(em.verts.length);
  for (let ei = 0; ei < topo.edges.length; ei++) {
    const e = topo.edges[ei];
    if (e.faces.length === 1) {
      boundaryCount[e.a]++;
      boundaryCount[e.b]++;
    }
  }
  if (!em.creases) em.creases = new Map();
  for (let ei = 0; ei < topo.edges.length; ei++) {
    const e = topo.edges[ei];
    if (e.faces.length === 1 && (boundaryCount[e.a] === 2 || boundaryCount[e.b] === 2)) {
      const k = edgeKey(e.a, e.b);
      em.creases.set(k, Math.max(em.creases.get(k) || 0, 1));
    }
  }
}
