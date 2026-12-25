import { EditableMesh, edgeKey } from './EditableMesh.js';
import { MAX_SUBSURF_FACES, catmullClark } from './subsurf/catmullClark.js';
import { bevelSelectionImpl } from './editable/bevelBridgeOps.js';
import { decimateMeshQEM } from './union/qemDecimate.js';

export const MAX_MODIFIER_TRIS = 60000;
export const MAX_MODIFIER_VERTS = 45000;

export const MODIFIER_CATEGORIES = Object.freeze([
  { id: 'generate', label: 'Generar' },
  { id: 'deform', label: 'Deformar' },
]);

export const MODIFIER_DEFS = Object.freeze({
  subsurf: {
    type: 'subsurf',
    category: 'generate',
    label: 'Subdividir superficie',
    shortLabel: 'Subsurf',
    description: 'Suaviza la malla con Catmull-Clark sin destruir la geometría base.',
    defaults: {
      level: 1,
      smoothness: 1,
      smoothShading: true,
    },
  },
  mirror: {
    type: 'mirror',
    category: 'generate',
    label: 'Simetría',
    shortLabel: 'Mirror',
    description: 'Refleja la malla respecto al origen local en los ejes X, Y o Z.',
    defaults: {
      axisX: true,
      axisY: false,
      axisZ: false,
      bisectX: true,
      bisectY: false,
      bisectZ: false,
      merge: true,
      mergeDistance: 0.01,
    },
  },
  solidify: {
    type: 'solidify',
    category: 'generate',
    label: 'Solidificar',
    shortLabel: 'Solidify',
    description: 'Da grosor real a la superficie generando cara interna y bordes.',
    defaults: {
      thickness: 0.08,
      offset: -1,
      fillRim: true,
      onlyRim: false,
    },
  },
  array: {
    type: 'array',
    category: 'generate',
    label: 'Matriz',
    shortLabel: 'Array',
    description: 'Repite la malla en copias desplazadas de forma relativa o constante.',
    defaults: {
      count: 3,
      useRelative: true,
      relativeX: 1.15,
      relativeY: 0,
      relativeZ: 0,
      useConstant: false,
      constantX: 0,
      constantY: 0,
      constantZ: 0,
    },
  },
  bevel: {
    type: 'bevel',
    category: 'generate',
    label: 'Biselar',
    shortLabel: 'Bevel',
    description: 'Redondea o achaflana las aristas marcadas según el ángulo.',
    defaults: {
      amount: 0.05,
      segments: 1,
      angleLimit: 30,
    },
  },
  decimate: {
    type: 'decimate',
    category: 'generate',
    label: 'Diezmar',
    shortLabel: 'Decimate',
    description: 'Reduce la cantidad de polígonos conservando la silueta (QEM).',
    defaults: {
      ratio: 0.5,
    },
  },
  screw: {
    type: 'screw',
    category: 'generate',
    label: 'Revolución',
    shortLabel: 'Screw',
    description: 'Gira o extruye helicoidalmente un perfil alrededor de un eje.',
    defaults: {
      axis: 'y',
      angle: 360,
      steps: 16,
      screwOffset: 0,
      iterations: 1,
    },
  },
  edgeSplit: {
    type: 'edgeSplit',
    category: 'generate',
    label: 'Dividir aristas',
    shortLabel: 'Edge Split',
    description: 'Mantiene filos nítidos por encima del ángulo indicado y suaviza el resto.',
    defaults: {
      splitAngle: 30,
    },
  },
  wireframe: {
    type: 'wireframe',
    category: 'generate',
    label: 'Alambre',
    shortLabel: 'Wireframe',
    description: 'Convierte las aristas de la malla en barras con grosor 3D.',
    defaults: {
      thickness: 0.035,
      replaceOriginal: true,
    },
  },
  triangulate: {
    type: 'triangulate',
    category: 'generate',
    label: 'Triangular',
    shortLabel: 'Triangulate',
    description: 'Convierte quads y N-gons en triángulos.',
    defaults: {
      method: 'short',
    },
  },
  simpleDeform: {
    type: 'simpleDeform',
    category: 'deform',
    label: 'Deformar simple',
    shortLabel: 'Deform',
    description: 'Tuerce, dobla, afila o estira la malla a lo largo de un eje.',
    defaults: {
      mode: 'twist',
      axis: 'y',
      angle: 90,
      factor: 0.5,
      limitMin: 0,
      limitMax: 1,
    },
  },
  displace: {
    type: 'displace',
    category: 'deform',
    label: 'Desplazar',
    shortLabel: 'Displace',
    description: 'Desplaza vértices a lo largo de su normal usando ruido o patrones.',
    defaults: {
      pattern: 'noise',
      strength: 0.14,
      scale: 2.2,
      midlevel: 0.5,
      seed: 1,
    },
  },
  smooth: {
    type: 'smooth',
    category: 'deform',
    label: 'Suavizar',
    shortLabel: 'Smooth',
    description: 'Relaja los vértices promediando sus vecinos (suavizado laplaciano).',
    defaults: {
      factor: 0.5,
      repeat: 2,
      axisX: true,
      axisY: true,
      axisZ: true,
    },
  },
  wave: {
    type: 'wave',
    category: 'deform',
    label: 'Onda',
    shortLabel: 'Wave',
    description: 'Aplica una deformación ondulada radial o lineal.',
    defaults: {
      direction: 'radial',
      height: 0.15,
      width: 0.85,
      narrowness: 1.5,
      phase: 0,
    },
  },
  cast: {
    type: 'cast',
    category: 'deform',
    label: 'Proyectar',
    shortLabel: 'Cast',
    description: 'Empuja los vértices hacia la forma de una esfera, cilindro o cubo.',
    defaults: {
      shape: 'sphere',
      factor: 0.75,
      radius: 0,
      axis: 'y',
    },
  },
});

let _modIdCounter = 1;

function nextModifierId(type) {
  return `mod_${type}_${Date.now().toString(36)}_${(_modIdCounter++).toString(36)}`;
}

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function estimateMeshTris(em) {
  let tris = 0;
  for (let i = 0; i < em.faces.length; i++) {
    const n = em.faces[i].length;
    if (n >= 3) tris += n - 2;
  }
  return tris;
}

function getBounds(em) {
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  const verts = em.verts;
  if (!verts.length) {
    return {
      min: { x: 0, y: 0, z: 0 },
      max: { x: 0, y: 0, z: 0 },
      size: { x: 0, y: 0, z: 0 },
      center: { x: 0, y: 0, z: 0 },
      radius: 0,
    };
  }
  for (let i = 0; i < verts.length; i++) {
    const v = verts[i];
    if (v.x < minX) minX = v.x;
    if (v.y < minY) minY = v.y;
    if (v.z < minZ) minZ = v.z;
    if (v.x > maxX) maxX = v.x;
    if (v.y > maxY) maxY = v.y;
    if (v.z > maxZ) maxZ = v.z;
  }
  const cx = (minX + maxX) * 0.5;
  const cy = (minY + maxY) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  let maxR2 = 0;
  for (let i = 0; i < verts.length; i++) {
    const v = verts[i];
    const d2 = (v.x - cx) ** 2 + (v.y - cy) ** 2 + (v.z - cz) ** 2;
    if (d2 > maxR2) maxR2 = d2;
  }
  return {
    min: { x: minX, y: minY, z: minZ },
    max: { x: maxX, y: maxY, z: maxZ },
    size: { x: maxX - minX, y: maxY - minY, z: maxZ - minZ },
    center: { x: cx, y: cy, z: cz },
    radius: Math.sqrt(maxR2),
  };
}

function computeSmoothVertexNormals(em) {
  const vn = Array.from({ length: em.verts.length }, () => [0, 0, 0]);
  const verts = em.verts;
  const faces = em.faces;
  for (let fi = 0; fi < faces.length; fi++) {
    const f = faces[fi];
    if (f.length < 3) continue;
    let nx = 0, ny = 0, nz = 0;
    const p0 = verts[f[0]];
    for (let i = 1; i + 1 < f.length; i++) {
      const p1 = verts[f[i]];
      const p2 = verts[f[i + 1]];
      const ax = p1.x - p0.x, ay = p1.y - p0.y, az = p1.z - p0.z;
      const bx = p2.x - p0.x, by = p2.y - p0.y, bz = p2.z - p0.z;
      nx += ay * bz - az * by;
      ny += az * bx - ax * bz;
      nz += ax * by - ay * bx;
    }
    for (let i = 0; i < f.length; i++) {
      const out = vn[f[i]];
      out[0] += nx;
      out[1] += ny;
      out[2] += nz;
    }
  }
  for (let i = 0; i < vn.length; i++) {
    const n = vn[i];
    const len = Math.hypot(n[0], n[1], n[2]);
    if (len > 1e-8) {
      n[0] /= len;
      n[1] /= len;
      n[2] /= len;
    } else {
      n[0] = 0;
      n[1] = 1;
      n[2] = 0;
    }
  }
  return vn;
}

function computeFaceUnitNormals(em) {
  const verts = em.verts;
  const faces = em.faces;
  const out = new Array(faces.length);
  for (let fi = 0; fi < faces.length; fi++) {
    const f = faces[fi];
    if (f.length < 3) {
      out[fi] = [0, 1, 0];
      continue;
    }
    let nx = 0, ny = 0, nz = 0;
    const p0 = verts[f[0]];
    for (let i = 1; i + 1 < f.length; i++) {
      const p1 = verts[f[i]];
      const p2 = verts[f[i + 1]];
      const ax = p1.x - p0.x, ay = p1.y - p0.y, az = p1.z - p0.z;
      const bx = p2.x - p0.x, by = p2.y - p0.y, bz = p2.z - p0.z;
      nx += ay * bz - az * by;
      ny += az * bx - ax * bz;
      nz += ax * by - ay * bx;
    }
    const len = Math.hypot(nx, ny, nz);
    out[fi] = len > 1e-8 ? [nx / len, ny / len, nz / len] : [0, 1, 0];
  }
  return out;
}

function hash3(ix, iy, iz, seed) {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(iz, 2147483647) + Math.imul(seed | 0, 1442695041);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  n = n ^ (n >>> 16);
  return ((n >>> 0) / 4294967295);
}

function valueNoise3D(x, y, z, seed) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = x - ix, fy = y - iy, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const uz = fz * fz * (3 - 2 * fz);
  const lerp = (a, b, t) => a + (b - a) * t;
  const c000 = hash3(ix, iy, iz, seed);
  const c100 = hash3(ix + 1, iy, iz, seed);
  const c010 = hash3(ix, iy + 1, iz, seed);
  const c110 = hash3(ix + 1, iy + 1, iz, seed);
  const c001 = hash3(ix, iy, iz + 1, seed);
  const c101 = hash3(ix + 1, iy, iz + 1, seed);
  const c011 = hash3(ix, iy + 1, iz + 1, seed);
  const c111 = hash3(ix + 1, iy + 1, iz + 1, seed);
  const x00 = lerp(c000, c100, ux);
  const x10 = lerp(c010, c110, ux);
  const x01 = lerp(c001, c101, ux);
  const x11 = lerp(c011, c111, ux);
  const y0 = lerp(x00, x10, uy);
  const y1 = lerp(x01, x11, uy);
  return lerp(y0, y1, uz);
}

function fbmNoise3D(x, y, z, seed) {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < 3; i++) {
    sum += valueNoise3D(x * freq, y * freq, z * freq, seed + i * 17) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return sum / norm;
}

function getCoord(v, axis) {
  return axis === 'x' ? v.x : axis === 'z' ? v.z : v.y;
}

function setCoord(v, axis, val) {
  if (axis === 'x') v.x = val;
  else if (axis === 'z') v.z = val;
  else v.y = val;
}

function clipPolygonPositiveAxis(em, face, uvs, axis, eps = 1e-6) {
  const n = face.length;
  if (n < 3) return null;
  const outF = [];
  const outUv = [];
  const verts = em.verts;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const iA = face[i];
    const iB = face[j];
    const vA = verts[iA];
    const vB = verts[iB];
    const dA = getCoord(vA, axis);
    const dB = getCoord(vB, axis);
    const inA = dA >= -eps;
    const inB = dB >= -eps;
    const uvA = uvs[i] || [0, 0];
    const uvB = uvs[j] || [0, 0];
    if (inA) {
      outF.push(iA);
      outUv.push([uvA[0], uvA[1]]);
    }
    if (inA !== inB) {
      const denom = dB - dA;
      const t = Math.abs(denom) > 1e-12 ? clamp(-dA / denom, 0, 1) : 0.5;
      const nv = {
        x: vA.x + (vB.x - vA.x) * t,
        y: vA.y + (vB.y - vA.y) * t,
        z: vA.z + (vB.z - vA.z) * t,
      };
      setCoord(nv, axis, 0);
      const nIdx = verts.length;
      verts.push(nv);
      outF.push(nIdx);
      outUv.push([uvA[0] + (uvB[0] - uvA[0]) * t, uvA[1] + (uvB[1] - uvA[1]) * t]);
    }
  }
  if (outF.length < 3) return null;
  return { face: outF, uv: outUv };
}

function applyMirrorAxis(em, axis, { bisect = true, merge = true, mergeDistance = 0.01 }, warnings) {
  if (estimateMeshTris(em) * 2 > MAX_MODIFIER_TRIS) {
    warnings.push('Límite seguro de triángulos alcanzado en Simetría.');
    return em;
  }
  const thresh = Math.max(0, Number(mergeDistance) || 0.01);

  if (bisect) {
    const nextFaces = [];
    const nextUvs = [];
    for (let fi = 0; fi < em.faces.length; fi++) {
      const f = em.faces[fi];
      const u = em.faceUvs[fi] || f.map(() => [0, 0]);
      const clipped = clipPolygonPositiveAxis(em, f, u, axis, Math.max(1e-5, thresh * 0.1));
      if (clipped) {
        nextFaces.push(clipped.face);
        nextUvs.push(clipped.uv);
      }
    }
    em.faces = nextFaces;
    em.faceUvs = nextUvs;
  }

  const origCount = em.verts.length;
  const mirrorMap = new Int32Array(origCount);
  mirrorMap.fill(-1);

  const used = new Uint8Array(origCount);
  for (let fi = 0; fi < em.faces.length; fi++) {
    const f = em.faces[fi];
    for (let i = 0; i < f.length; i++) used[f[i]] = 1;
  }

  const nextVerts = em.verts.map((v) => ({ x: v.x, y: v.y, z: v.z }));
  for (let i = 0; i < origCount; i++) {
    if (!used[i]) continue;
    const v = nextVerts[i];
    const d = getCoord(v, axis);
    if (merge && Math.abs(d) <= thresh) {
      setCoord(v, axis, 0);
      mirrorMap[i] = i;
    } else {
      const mv = { x: v.x, y: v.y, z: v.z };
      setCoord(mv, axis, -d);
      mirrorMap[i] = nextVerts.length;
      nextVerts.push(mv);
    }
  }

  const nextFaces = [];
  const nextUvs = [];
  for (let fi = 0; fi < em.faces.length; fi++) {
    const f = em.faces[fi];
    const u = em.faceUvs[fi] || f.map(() => [0, 0]);
    nextFaces.push(f.slice());
    nextUvs.push(u.map((p) => [p[0], p[1]]));

    const mf = new Array(f.length);
    const mu = new Array(f.length);
    for (let i = 0; i < f.length; i++) {
      const srcIdx = f[f.length - 1 - i];
      mf[i] = mirrorMap[srcIdx];
      const suv = u[f.length - 1 - i] || [0, 0];
      mu[i] = [suv[0], suv[1]];
    }
    nextFaces.push(mf);
    nextUvs.push(mu);
  }

  // Compact unreferenced vertices
  const remap = new Int32Array(nextVerts.length);
  remap.fill(-1);
  const compactVerts = [];
  for (let fi = 0; fi < nextFaces.length; fi++) {
    const f = nextFaces[fi];
    for (let i = 0; i < f.length; i++) {
      const idx = f[i];
      if (remap[idx] < 0) {
        remap[idx] = compactVerts.length;
        compactVerts.push(nextVerts[idx]);
      }
      f[i] = remap[idx];
    }
  }

  const out = new EditableMesh(compactVerts, nextFaces, nextUvs, [], null);
  out.autoSmoothCos = em.autoSmoothCos;
  return out;
}

function applyMirror(em, params, warnings) {
  let cur = em;
  const merge = params.merge !== false;
  const mergeDistance = Number(params.mergeDistance ?? 0.01);
  if (params.axisX) cur = applyMirrorAxis(cur, 'x', { bisect: params.bisectX !== false, merge, mergeDistance }, warnings);
  if (params.axisY) cur = applyMirrorAxis(cur, 'y', { bisect: params.bisectY !== false, merge, mergeDistance }, warnings);
  if (params.axisZ) cur = applyMirrorAxis(cur, 'z', { bisect: params.bisectZ !== false, merge, mergeDistance }, warnings);
  return cur;
}

function applySolidify(em, params, warnings) {
  const thickness = Number(params.thickness ?? 0.08);
  if (Math.abs(thickness) < 1e-6 || !em.faces.length) return em;
  const curTris = estimateMeshTris(em);
  if (curTris * 2 > MAX_MODIFIER_TRIS) {
    warnings.push('Límite seguro de triángulos alcanzado en Solidificar.');
    return em;
  }

  const offset = clamp(Number(params.offset ?? -1), -1, 1);
  const fillRim = params.fillRim !== false;
  const onlyRim = Boolean(params.onlyRim);
  const outerDist = thickness * (offset + 1) * 0.5;
  const innerDist = thickness * (offset - 1) * 0.5;
  const vn = computeSmoothVertexNormals(em);
  const vCount = em.verts.length;

  const verts = new Array(vCount * 2);
  for (let i = 0; i < vCount; i++) {
    const v = em.verts[i];
    const n = vn[i];
    verts[i] = {
      x: v.x + n[0] * outerDist,
      y: v.y + n[1] * outerDist,
      z: v.z + n[2] * outerDist,
    };
    verts[vCount + i] = {
      x: v.x + n[0] * innerDist,
      y: v.y + n[1] * innerDist,
      z: v.z + n[2] * innerDist,
    };
  }

  const faces = [];
  const faceUvs = [];

  if (!onlyRim) {
    for (let fi = 0; fi < em.faces.length; fi++) {
      const f = em.faces[fi];
      const u = em.faceUvs[fi] || f.map(() => [0, 0]);
      if (thickness >= 0) {
        faces.push(f.slice());
        faceUvs.push(u.map((p) => [p[0], p[1]]));
        const rev = new Array(f.length);
        const revU = new Array(f.length);
        for (let i = 0; i < f.length; i++) {
          const idx = f.length - 1 - i;
          rev[i] = vCount + f[idx];
          revU[i] = [u[idx][0], u[idx][1]];
        }
        faces.push(rev);
        faceUvs.push(revU);
      } else {
        const rev = new Array(f.length);
        const revU = new Array(f.length);
        for (let i = 0; i < f.length; i++) {
          const idx = f.length - 1 - i;
          rev[i] = f[idx];
          revU[i] = [u[idx][0], u[idx][1]];
        }
        faces.push(rev);
        faceUvs.push(revU);
        faces.push(f.map((vi) => vCount + vi));
        faceUvs.push(u.map((p) => [p[0], p[1]]));
      }
    }
  }

  if (fillRim) {
    // Collect directed edge counts to find open boundary edges
    const edgeUse = new Map();
    for (let fi = 0; fi < em.faces.length; fi++) {
      const f = em.faces[fi];
      const u = em.faceUvs[fi] || f.map(() => [0, 0]);
      for (let i = 0; i < f.length; i++) {
        const j = (i + 1) % f.length;
        const a = f[i];
        const b = f[j];
        const k = edgeKey(a, b);
        let rec = edgeUse.get(k);
        if (!rec) {
          rec = { count: 0, a, b, uvA: u[i] || [0, 0], uvB: u[j] || [0, 0] };
          edgeUse.set(k, rec);
        }
        rec.count++;
      }
    }
    for (const rec of edgeUse.values()) {
      if (rec.count !== 1) continue;
      const { a, b, uvA, uvB } = rec;
      if (thickness >= 0) {
        faces.push([a, vCount + a, vCount + b, b]);
        faceUvs.push([uvA.slice(), uvA.slice(), uvB.slice(), uvB.slice()]);
      } else {
        faces.push([a, b, vCount + b, vCount + a]);
        faceUvs.push([uvA.slice(), uvB.slice(), uvB.slice(), uvA.slice()]);
      }
    }
  }

  const out = new EditableMesh(verts, faces, faceUvs, [], null);
  out.autoSmoothCos = em.autoSmoothCos;
  return out;
}

function applyArray(em, params, warnings) {
  const requested = clamp(Math.round(Number(params.count) || 1), 1, 24);
  if (requested <= 1 || !em.faces.length) return em;

  const baseTris = Math.max(1, estimateMeshTris(em));
  const maxByBudget = Math.max(1, Math.floor(MAX_MODIFIER_TRIS / baseTris));
  const count = Math.min(requested, maxByBudget);
  if (count < requested) {
    warnings.push(`Matriz limitada a ${count} copias por seguridad móvil.`);
  }
  if (count <= 1) return em;

  const bb = getBounds(em);
  const dx =
    (params.useRelative !== false ? (Number(params.relativeX) || 0) * bb.size.x : 0) +
    (params.useConstant ? (Number(params.constantX) || 0) : 0);
  const dy =
    (params.useRelative !== false ? (Number(params.relativeY) || 0) * bb.size.y : 0) +
    (params.useConstant ? (Number(params.constantY) || 0) : 0);
  const dz =
    (params.useRelative !== false ? (Number(params.relativeZ) || 0) * bb.size.z : 0) +
    (params.useConstant ? (Number(params.constantZ) || 0) : 0);

  const vCount = em.verts.length;
  const verts = [];
  const faces = [];
  const faceUvs = [];

  for (let c = 0; c < count; c++) {
    const ox = dx * c;
    const oy = dy * c;
    const oz = dz * c;
    const vOff = c * vCount;
    for (let i = 0; i < vCount; i++) {
      const v = em.verts[i];
      verts.push({ x: v.x + ox, y: v.y + oy, z: v.z + oz });
    }
    for (let fi = 0; fi < em.faces.length; fi++) {
      const f = em.faces[fi];
      const u = em.faceUvs[fi] || f.map(() => [0, 0]);
      faces.push(f.map((vi) => vi + vOff));
      faceUvs.push(u.map((p) => [p[0], p[1]]));
    }
  }

  const out = new EditableMesh(verts, faces, faceUvs, [], null);
  out.autoSmoothCos = em.autoSmoothCos;
  return out;
}

function applyBevel(em, params, warnings) {
  const amount = clamp(Number(params.amount) || 0.05, 0.001, 2.0);
  const segments = clamp(Math.round(Number(params.segments) || 1), 1, 3);
  const angleDeg = clamp(Number(params.angleLimit ?? 30), 0, 180);
  const cosLimit = Math.cos((angleDeg * Math.PI) / 180);

  const topo = em.getTopology();
  if (!topo?.edges?.length) return em;
  const fNormals = computeFaceUnitNormals(em);

  const sharpEdges = new Set();
  for (let ei = 0; ei < topo.edges.length; ei++) {
    const e = topo.edges[ei];
    if (e.faces.length === 2) {
      const n0 = fNormals[e.faces[0]];
      const n1 = fNormals[e.faces[1]];
      const dot = n0[0] * n1[0] + n0[1] * n1[1] + n0[2] * n1[2];
      if (dot < cosLimit) sharpEdges.add(ei);
    }
  }
  if (!sharpEdges.size) {
    // Fallback: bevel all manifold edges if user set angle limit very high
    return em;
  }

  if (estimateMeshTris(em) * (segments + 2) > MAX_MODIFIER_TRIS) {
    warnings.push('Límite seguro de triángulos alcanzado en Biselar.');
    return em;
  }

  const clone = em.clone();
  const res = bevelSelectionImpl(clone, 'edge', sharpEdges, amount, segments);
  if (res && res.changed) {
    clone.autoSmoothCos = em.autoSmoothCos;
    return clone;
  }
  return em;
}

function applyDecimate(em, params) {
  const ratio = clamp(Number(params.ratio ?? 0.5), 0.05, 1);
  if (ratio >= 0.999 || em.verts.length <= 6) return em;
  const targetVerts = Math.max(4, Math.round(em.verts.length * ratio));
  if (targetVerts >= em.verts.length) return em;
  const clone = em.clone();
  const res = decimateMeshQEM(clone, targetVerts, {
    preserveUvs: true,
    preserveCreases: true,
    protectBoundaries: true,
  });
  if (res && res.changed) {
    clone.autoSmoothCos = em.autoSmoothCos;
    return clone;
  }
  return em;
}

function rotatePointAroundAxis(v, axis, cosA, sinA, shift) {
  const x = v.x, y = v.y, z = v.z;
  if (axis === 'x') {
    return {
      x: x + shift,
      y: y * cosA - z * sinA,
      z: y * sinA + z * cosA,
    };
  }
  if (axis === 'z') {
    return {
      x: x * cosA - y * sinA,
      y: x * sinA + y * cosA,
      z: z + shift,
    };
  }
  // axis === 'y'
  return {
    x: x * cosA + z * sinA,
    y: y + shift,
    z: -x * sinA + z * cosA,
  };
}

function applyScrew(em, params, warnings) {
  const axis = params.axis === 'x' || params.axis === 'z' ? params.axis : 'y';
  const angleDeg = clamp(Number(params.angle ?? 360), 1, 360);
  const iterations = clamp(Math.round(Number(params.iterations) || 1), 1, 6);
  const rawSteps = clamp(Math.round(Number(params.steps) || 16), 3, 48);
  const screwOffset = Number(params.screwOffset) || 0;

  // Pick profile edges (boundary edges first, otherwise unique edges)
  const topo = em.getTopology();
  let profileEdges = [];
  if (em.looseEdges?.length) {
    profileEdges = em.looseEdges.map(([a, b]) => ({ a, b }));
  } else if (topo?.edges?.length) {
    const boundary = topo.edges.filter((e) => e.faces.length === 1);
    profileEdges = boundary.length ? boundary : topo.edges;
  }
  if (!profileEdges.length) return em;

  const totalSteps = rawSteps * iterations;
  const maxSteps = Math.max(3, Math.floor(MAX_MODIFIER_TRIS / Math.max(2, profileEdges.length * 2)));
  const effSteps = Math.min(totalSteps, maxSteps);
  if (effSteps < totalSteps) {
    warnings.push(`Pasos de Revolución limitados a ${effSteps} por seguridad móvil.`);
  }

  const closedLoop = Math.abs(angleDeg * iterations - 360) < 0.01 && Math.abs(screwOffset) < 1e-5;
  const ringCount = closedLoop ? effSteps : effSteps + 1;
  const totalRad = ((angleDeg * Math.PI) / 180) * iterations;
  const totalShift = screwOffset * iterations;

  const origV = em.verts.length;
  const verts = new Array(origV * ringCount);
  for (let s = 0; s < ringCount; s++) {
    const t = effSteps > 0 ? s / effSteps : 0;
    const rad = t * totalRad;
    const cosA = Math.cos(rad);
    const sinA = Math.sin(rad);
    const shift = t * totalShift;
    const base = s * origV;
    for (let i = 0; i < origV; i++) {
      verts[base + i] = rotatePointAroundAxis(em.verts[i], axis, cosA, sinA, shift);
    }
  }

  const faces = [];
  const faceUvs = [];
  for (let s = 0; s < effSteps; s++) {
    const sNext = closedLoop ? (s + 1) % effSteps : s + 1;
    const b0 = s * origV;
    const b1 = sNext * origV;
    const u0 = s / effSteps;
    const u1 = (s + 1) / effSteps;
    for (let ei = 0; ei < profileEdges.length; ei++) {
      const e = profileEdges[ei];
      const v0 = ei / profileEdges.length;
      const v1 = (ei + 1) / profileEdges.length;
      faces.push([b0 + e.a, b0 + e.b, b1 + e.b, b1 + e.a]);
      faceUvs.push([[u0, v0], [u0, v1], [u1, v1], [u1, v0]]);
    }
  }

  // Compact unreferenced vertices
  const remap = new Int32Array(verts.length);
  remap.fill(-1);
  const compactVerts = [];
  for (let fi = 0; fi < faces.length; fi++) {
    const f = faces[fi];
    for (let i = 0; i < f.length; i++) {
      const idx = f[i];
      if (remap[idx] < 0) {
        remap[idx] = compactVerts.length;
        compactVerts.push(verts[idx]);
      }
      f[i] = remap[idx];
    }
  }

  const out = new EditableMesh(compactVerts, faces, faceUvs, [], null);
  out.autoSmoothCos = em.autoSmoothCos;
  return out;
}

function applyEdgeSplit(em, params) {
  const angleDeg = clamp(Number(params.splitAngle ?? 30), 0, 180);
  em.autoSmoothCos = Math.cos((angleDeg * Math.PI) / 180);
  return em;
}

function applyWireframe(em, params, warnings) {
  const thickness = clamp(Number(params.thickness ?? 0.035), 0.002, 1.0);
  const half = thickness * 0.5;
  const replaceOriginal = params.replaceOriginal !== false;
  const topo = em.getTopology();
  const edges = topo?.edges || [];
  if (!edges.length) return em;

  const baseTris = replaceOriginal ? 0 : estimateMeshTris(em);
  const strutTris = 8; // 4-sided prism = 4 quads = 8 tris
  const maxEdges = Math.max(1, Math.floor((MAX_MODIFIER_TRIS - baseTris) / strutTris));
  const effEdges = Math.min(edges.length, maxEdges);
  if (effEdges < edges.length) {
    warnings.push(`Alambre limitado a ${effEdges}/${edges.length} aristas por seguridad móvil.`);
  }

  const verts = replaceOriginal ? [] : em.verts.map((v) => ({ x: v.x, y: v.y, z: v.z }));
  const faces = replaceOriginal ? [] : em.faces.map((f) => f.slice());
  const faceUvs = replaceOriginal ? [] : em.faceUvs.map((u) => u.map((p) => [p[0], p[1]]));

  for (let ei = 0; ei < effEdges; ei++) {
    const e = edges[ei];
    const pA = em.verts[e.a];
    const pB = em.verts[e.b];
    const tx = pB.x - pA.x, ty = pB.y - pA.y, tz = pB.z - pA.z;
    const len = Math.hypot(tx, ty, tz);
    if (len < 1e-6) continue;
    const ux = tx / len, uy = ty / len, uz = tz / len;
    // Reference vector orthogonal to edge
    let rx = 0, ry = 1, rz = 0;
    if (Math.abs(uy) > 0.9) { rx = 1; ry = 0; rz = 0; }
    // b1 = normalize(u x r)
    let bx = uy * rz - uz * ry;
    let by = uz * rx - ux * rz;
    let bz = ux * ry - uy * rx;
    const bl = Math.hypot(bx, by, bz) || 1;
    bx /= bl; by /= bl; bz /= bl;
    // b2 = u x b1
    const cx = uy * bz - uz * by;
    const cy = uz * bx - ux * bz;
    const cz = ux * by - uy * bx;

    const baseIdx = verts.length;
    const offsets = [
      [half, half],
      [-half, half],
      [-half, -half],
      [half, -half],
    ];
    for (let k = 0; k < 4; k++) {
      const [s1, s2] = offsets[k];
      verts.push({
        x: pA.x + bx * s1 + cx * s2,
        y: pA.y + by * s1 + cy * s2,
        z: pA.z + bz * s1 + cz * s2,
      });
    }
    for (let k = 0; k < 4; k++) {
      const [s1, s2] = offsets[k];
      verts.push({
        x: pB.x + bx * s1 + cx * s2,
        y: pB.y + by * s1 + cy * s2,
        z: pB.z + bz * s1 + cz * s2,
      });
    }
    for (let k = 0; k < 4; k++) {
      const kn = (k + 1) % 4;
      faces.push([baseIdx + k, baseIdx + kn, baseIdx + 4 + kn, baseIdx + 4 + k]);
      faceUvs.push([[0, 0], [1, 0], [1, 1], [0, 1]]);
    }
  }

  const out = new EditableMesh(verts, faces, faceUvs, [], null);
  out.autoSmoothCos = em.autoSmoothCos;
  return out;
}

function applyTriangulate(em, params) {
  const useShort = params.method !== 'fixed';
  const faces = [];
  const faceUvs = [];
  for (let fi = 0; fi < em.faces.length; fi++) {
    const f = em.faces[fi];
    const u = em.faceUvs[fi] || f.map(() => [0, 0]);
    if (f.length <= 3) {
      faces.push(f.slice());
      faceUvs.push(u.map((p) => [p[0], p[1]]));
      continue;
    }
    if (f.length === 4 && useShort) {
      const p0 = em.verts[f[0]], p1 = em.verts[f[1]], p2 = em.verts[f[2]], p3 = em.verts[f[3]];
      const d02 = (p0.x - p2.x) ** 2 + (p0.y - p2.y) ** 2 + (p0.z - p2.z) ** 2;
      const d13 = (p1.x - p3.x) ** 2 + (p1.y - p3.y) ** 2 + (p1.z - p3.z) ** 2;
      if (d02 <= d13) {
        faces.push([f[0], f[1], f[2]], [f[0], f[2], f[3]]);
        faceUvs.push([u[0].slice(), u[1].slice(), u[2].slice()], [u[0].slice(), u[2].slice(), u[3].slice()]);
      } else {
        faces.push([f[1], f[2], f[3]], [f[1], f[3], f[0]]);
        faceUvs.push([u[1].slice(), u[2].slice(), u[3].slice()], [u[1].slice(), u[3].slice(), u[0].slice()]);
      }
      continue;
    }
    for (let i = 1; i + 1 < f.length; i++) {
      faces.push([f[0], f[i], f[i + 1]]);
      faceUvs.push([u[0].slice(), u[i].slice(), u[i + 1].slice()]);
    }
  }
  em.faces = faces;
  em.faceUvs = faceUvs;
  em.invalidateTopology();
  return em;
}

function applySimpleDeform(em, params) {
  const mode = params.mode || 'twist';
  const axis = params.axis === 'x' || params.axis === 'z' ? params.axis : 'y';
  const bb = getBounds(em);
  const minC = getCoord(bb.min, axis);
  const maxC = getCoord(bb.max, axis);
  const span = Math.max(1e-5, maxC - minC);
  const limMin = clamp(Number(params.limitMin ?? 0), 0, 1);
  const limMax = clamp(Number(params.limitMax ?? 1), limMin, 1);
  const lo = minC + span * Math.min(limMin, limMax);
  const hi = minC + span * Math.max(limMin, limMax);
  const mid = (lo + hi) * 0.5;
  const activeSpan = Math.max(1e-5, hi - lo);
  const angleRad = ((Number(params.angle ?? 90)) * Math.PI) / 180;
  const factor = Number(params.factor ?? 0.5);

  const verts = em.verts;
  for (let i = 0; i < verts.length; i++) {
    const v = verts[i];
    // Map to local frame (u, w, h) where h is deform axis
    let u, w, h;
    if (axis === 'x') { h = v.x; u = v.y; w = v.z; }
    else if (axis === 'z') { h = v.z; u = v.x; w = v.y; }
    else { h = v.y; u = v.x; w = v.z; }

    const hClamped = clamp(h, lo, hi);
    const t = (hClamped - mid) / (activeSpan * 0.5); // [-1, 1]

    if (mode === 'twist') {
      const ang = t * (angleRad * 0.5);
      const c = Math.cos(ang);
      const s = Math.sin(ang);
      const nu = u * c - w * s;
      const nw = u * s + w * c;
      u = nu;
      w = nw;
    } else if (mode === 'bend') {
      if (Math.abs(angleRad) > 1e-4) {
        const k = angleRad / activeSpan;
        const theta = (hClamped - mid) * k;
        const rad = 1 / k - u;
        const extra = h - hClamped;
        const s = Math.sin(theta);
        const c = Math.cos(theta);
        u = 1 / k - rad * c + extra * s;
        h = mid + rad * s + extra * c;
      }
    } else if (mode === 'taper') {
      const sc = Math.max(0.01, 1 + t * factor);
      u *= sc;
      w *= sc;
    } else if (mode === 'stretch') {
      const sAxis = Math.max(0.05, 1 + factor);
      const inv = 1 / Math.sqrt(sAxis);
      const extra = h - hClamped;
      const dh = (hClamped - mid) * sAxis;
      h = mid + dh + extra;
      const weight = 1 - Math.abs(t) * 0.25;
      const perp = 1 + (inv - 1) * weight;
      u *= perp;
      w *= perp;
    }

    if (axis === 'x') { v.x = h; v.y = u; v.z = w; }
    else if (axis === 'z') { v.z = h; v.x = u; v.y = w; }
    else { v.y = h; v.x = u; v.z = w; }
  }
  em.invalidateTopology();
  return em;
}

function applyDisplace(em, params) {
  const strength = Number(params.strength ?? 0.14);
  if (Math.abs(strength) < 1e-6 || !em.verts.length) return em;
  const pattern = params.pattern || 'noise';
  const scale = clamp(Number(params.scale ?? 2.2), 0.1, 20);
  const midlevel = Number(params.midlevel ?? 0.5);
  const seed = Math.round(Number(params.seed ?? 1));
  const vn = computeSmoothVertexNormals(em);

  for (let i = 0; i < em.verts.length; i++) {
    const v = em.verts[i];
    const n = vn[i];
    const sx = v.x * scale;
    const sy = v.y * scale;
    const sz = v.z * scale;
    let sample = 0.5;
    if (pattern === 'clouds') {
      sample = fbmNoise3D(sx, sy, sz, seed);
    } else if (pattern === 'wave') {
      sample = 0.5 + 0.5 * Math.sin(sx + sy * 0.7 + seed);
    } else if (pattern === 'radial') {
      const r = Math.hypot(sx, sy, sz);
      sample = 0.5 + 0.5 * Math.cos(r * 2.5 + seed);
    } else {
      sample = valueNoise3D(sx, sy, sz, seed);
    }
    const disp = (sample - midlevel) * strength;
    v.x += n[0] * disp;
    v.y += n[1] * disp;
    v.z += n[2] * disp;
  }
  em.invalidateTopology();
  return em;
}

function applySmooth(em, params) {
  const factor = clamp(Number(params.factor ?? 0.5), 0, 1);
  const repeat = clamp(Math.round(Number(params.repeat ?? 2)), 1, 15);
  const useX = params.axisX !== false;
  const useY = params.axisY !== false;
  const useZ = params.axisZ !== false;
  if (factor <= 1e-5 || (!useX && !useY && !useZ) || !em.verts.length) return em;

  const topo = em.getTopology();
  const nbrs = Array.from({ length: em.verts.length }, () => []);
  for (let ei = 0; ei < topo.edges.length; ei++) {
    const e = topo.edges[ei];
    nbrs[e.a].push(e.b);
    nbrs[e.b].push(e.a);
  }

  const next = new Array(em.verts.length);
  for (let it = 0; it < repeat; it++) {
    for (let i = 0; i < em.verts.length; i++) {
      const v = em.verts[i];
      const list = nbrs[i];
      if (!list.length) {
        next[i] = { x: v.x, y: v.y, z: v.z };
        continue;
      }
      let ax = 0, ay = 0, az = 0;
      for (let j = 0; j < list.length; j++) {
        const nb = em.verts[list[j]];
        ax += nb.x;
        ay += nb.y;
        az += nb.z;
      }
      const inv = 1 / list.length;
      ax *= inv; ay *= inv; az *= inv;
      next[i] = {
        x: useX ? v.x + (ax - v.x) * factor : v.x,
        y: useY ? v.y + (ay - v.y) * factor : v.y,
        z: useZ ? v.z + (az - v.z) * factor : v.z,
      };
    }
    for (let i = 0; i < em.verts.length; i++) {
      em.verts[i].x = next[i].x;
      em.verts[i].y = next[i].y;
      em.verts[i].z = next[i].z;
    }
  }
  em.invalidateTopology();
  return em;
}

function applyWave(em, params) {
  const height = Number(params.height ?? 0.15);
  if (Math.abs(height) < 1e-6 || !em.verts.length) return em;
  const width = Math.max(0.05, Number(params.width ?? 0.85));
  const narrowness = Math.max(0.1, Number(params.narrowness ?? 1.5));
  const phase = Number(params.phase ?? 0);
  const direction = params.direction || 'radial';

  for (let i = 0; i < em.verts.length; i++) {
    const v = em.verts[i];
    const dist =
      direction === 'x'
        ? Math.abs(v.x)
        : direction === 'z'
        ? Math.abs(v.z)
        : Math.hypot(v.x, v.z);
    const wavePos = (dist / width) * Math.PI * 2 - phase;
    const envelope = Math.exp(-Math.pow(dist / (width * narrowness * 2.5), 2));
    v.y += Math.cos(wavePos) * height * envelope;
  }
  em.invalidateTopology();
  return em;
}

function applyCast(em, params) {
  const factor = Number(params.factor ?? 0.75);
  if (Math.abs(factor) < 1e-6 || !em.verts.length) return em;
  const shape = params.shape || 'sphere';
  const axis = params.axis === 'x' || params.axis === 'z' ? params.axis : 'y';
  const bb = getBounds(em);
  const reqR = Number(params.radius) || 0;
  const radius = reqR > 1e-4 ? reqR : Math.max(0.1, bb.radius * 0.85);
  const { center } = bb;

  for (let i = 0; i < em.verts.length; i++) {
    const v = em.verts[i];
    const dx = v.x - center.x;
    const dy = v.y - center.y;
    const dz = v.z - center.z;
    let tx = dx, ty = dy, tz = dz;

    if (shape === 'sphere') {
      const len = Math.hypot(dx, dy, dz);
      if (len > 1e-6) {
        const s = radius / len;
        tx = dx * s;
        ty = dy * s;
        tz = dz * s;
      }
    } else if (shape === 'cylinder') {
      if (axis === 'x') {
        const len = Math.hypot(dy, dz);
        if (len > 1e-6) {
          const s = radius / len;
          ty = dy * s;
          tz = dz * s;
        }
      } else if (axis === 'z') {
        const len = Math.hypot(dx, dy);
        if (len > 1e-6) {
          const s = radius / len;
          tx = dx * s;
          ty = dy * s;
        }
      } else {
        const len = Math.hypot(dx, dz);
        if (len > 1e-6) {
          const s = radius / len;
          tx = dx * s;
          tz = dz * s;
        }
      }
    } else if (shape === 'cuboid') {
      const m = Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz));
      if (m > 1e-6) {
        const s = radius / m;
        tx = dx * s;
        ty = dy * s;
        tz = dz * s;
      }
    }

    v.x = center.x + dx + (tx - dx) * factor;
    v.y = center.y + dy + (ty - dy) * factor;
    v.z = center.z + dz + (tz - dz) * factor;
  }
  em.invalidateTopology();
  return em;
}

export function createModifier(type, overrides = {}) {
  const def = MODIFIER_DEFS[type];
  if (!def) throw new Error(`Modificador desconocido: ${type}`);
  const { id, name, enabled, collapsed, ...paramOverrides } = overrides || {};
  return {
    id: typeof id === 'string' && id ? id : nextModifierId(type),
    type: def.type,
    name: typeof name === 'string' && name.trim() ? name.trim() : def.label,
    enabled: enabled !== false,
    collapsed: Boolean(collapsed),
    params: { ...def.defaults, ...paramOverrides },
  };
}

export function cloneModifiersArray(list) {
  if (!Array.isArray(list) || !list.length) return [];
  return list.map((m) => ({
    id: m.id || nextModifierId(m.type),
    type: m.type,
    name: m.name || MODIFIER_DEFS[m.type]?.label || m.type,
    enabled: m.enabled !== false,
    collapsed: Boolean(m.collapsed),
    params: { ...(MODIFIER_DEFS[m.type]?.defaults || {}), ...(m.params || {}) },
  }));
}

export function serializeModifiersArray(list) {
  if (!Array.isArray(list) || !list.length) return null;
  return list.map((m) => ({
    id: m.id,
    type: m.type,
    name: m.name,
    enabled: m.enabled !== false,
    collapsed: Boolean(m.collapsed),
    params: { ...(m.params || {}) },
  }));
}

export function deserializeModifiersArray(raw) {
  if (!Array.isArray(raw) || !raw.length) return [];
  const out = [];
  for (const item of raw) {
    if (!item || !MODIFIER_DEFS[item.type]) continue;
    out.push(
      createModifier(item.type, {
        id: item.id,
        name: item.name,
        enabled: item.enabled !== false,
        collapsed: Boolean(item.collapsed),
        ...(item.params || {}),
      })
    );
  }
  return out;
}

export function getModifiersSignature(list) {
  if (!Array.isArray(list) || !list.length) return '';
  return JSON.stringify(
    list.map((m) => [m.id, m.type, m.enabled !== false, m.params || {}])
  );
}

/**
 * Evalúa una pila completa de modificadores de forma pura sobre una copia del EditableMesh base.
 */
export function evaluateModifierStack(baseMesh, modifiers = [], { upToIndex = -1, flatShadingDefault = false } = {}) {
  const warnings = [];
  let current = baseMesh.clone();
  let flatShading = Boolean(flatShadingDefault);
  const limit = upToIndex >= 0 ? Math.min(modifiers.length - 1, upToIndex) : modifiers.length - 1;

  for (let i = 0; i <= limit; i++) {
    const mod = modifiers[i];
    if (!mod || mod.enabled === false) continue;
    const p = mod.params || {};
    mod._warning = '';

    const warnBefore = warnings.length;
    switch (mod.type) {
      case 'subsurf': {
        const level = clamp(Math.round(Number(p.level ?? 1)), 0, 3);
        const smoothness = clamp(Number(p.smoothness ?? 1), 0, 1);
        if (level > 0) {
          current = catmullClark(current, level, MAX_SUBSURF_FACES, smoothness);
        }
        flatShading = p.smoothShading === false;
        break;
      }
      case 'mirror':
        current = applyMirror(current, p, warnings);
        break;
      case 'solidify':
        current = applySolidify(current, p, warnings);
        break;
      case 'array':
        current = applyArray(current, p, warnings);
        break;
      case 'bevel':
        current = applyBevel(current, p, warnings);
        break;
      case 'decimate':
        current = applyDecimate(current, p);
        break;
      case 'screw':
        current = applyScrew(current, p, warnings);
        break;
      case 'edgeSplit':
        current = applyEdgeSplit(current, p);
        break;
      case 'wireframe':
        current = applyWireframe(current, p, warnings);
        break;
      case 'triangulate':
        current = applyTriangulate(current, p);
        break;
      case 'simpleDeform':
        current = applySimpleDeform(current, p);
        break;
      case 'displace':
        current = applyDisplace(current, p);
        break;
      case 'smooth':
        current = applySmooth(current, p);
        break;
      case 'wave':
        current = applyWave(current, p);
        break;
      case 'cast':
        current = applyCast(current, p);
        break;
      default:
        break;
    }

    if (warnings.length > warnBefore) {
      mod._warning = warnings[warnings.length - 1];
    }
  }

  return {
    mesh: current,
    flatShading,
    warnings,
    triangleCount: estimateMeshTris(current),
    vertexCount: current.verts.length,
  };
}
