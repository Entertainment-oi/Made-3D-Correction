import { EditableMesh, edgeKey } from './EditableMesh.js';
import { MAX_SUBSURF_FACES, catmullClark } from './subsurf/catmullClark.js';
import { bevelSelectionImpl } from './editable/bevelBridgeOps.js';
import { decimateMeshQEM } from './union/qemDecimate.js';
import {
  calcSignedVolume,
  flipAllFaceNormals,
  removeDisconnectedShells,
  triangulatePolygonEarClip,
  beautyPickQuadDiagonal,
  dissolveCoplanarRegions,
  projectToMeshSurface,
  applyBooleanOp,
  applyMaskOp,
  applyBuildOp,
  applyProfileShape,
  markBoundaryCorners,
} from './modifierOps.js';

export const MAX_MODIFIER_TRIS = 60000;
export const MAX_MODIFIER_VERTS = 45000;

export const MODIFIER_CATEGORIES = Object.freeze([
  { id: 'edit', label: 'Editar' },
  { id: 'generate', label: 'Generar' },
  { id: 'deform', label: 'Deformar' },
]);

export const MODIFIER_DEFS = Object.freeze({
  // --- EDITAR ---
  weightedNormal: {
    type: 'weightedNormal',
    category: 'edit',
    label: 'Normales ponderadas',
    shortLabel: 'W.Normal',
    description: 'Ajusta normales según área o ángulo de caras para superficies duras limpias.',
    defaults: {
      mode: 'faceArea',
      weight: 50,
      keepSharp: true,
      angleLimit: 35,
    },
  },

  // --- GENERAR ---
  array: {
    type: 'array',
    category: 'generate',
    label: 'Matriz',
    shortLabel: 'Array',
    description: 'Repite la malla en copias con desplazamiento relativo, constante o rotación.',
    defaults: {
      fitType: 'fixed',
      count: 3,
      fitLength: 4,
      useRelative: true,
      relativeX: 1.15,
      relativeY: 0,
      relativeZ: 0,
      useConstant: false,
      constantX: 0,
      constantY: 0,
      constantZ: 0,
      useRotationOffset: false,
      rotOffsetX: 0,
      rotOffsetY: 0,
      rotOffsetZ: 0,
      scaleOffset: 1,
      merge: false,
      mergeDistance: 0.01,
      offsetU: 0,
      offsetV: 0,
      objectOffset: '',
      mergeFirstLast: false,
    },
  },
  boolean: {
    type: 'boolean',
    category: 'generate',
    label: 'Booleana',
    shortLabel: 'Boolean',
    description: 'Une, resta o intersecta con otro objeto de la escena o un cortador rápido.',
    defaults: {
      operation: 'difference',
      targetObject: '',
      cutterSize: 0.85,
      offsetX: 0.35,
      offsetY: 0.2,
      offsetZ: 0,
    },
  },
  build: {
    type: 'build',
    category: 'generate',
    label: 'Construir',
    shortLabel: 'Build',
    description: 'Revela progresivamente las caras de la malla con opción de línea de tiempo.',
    defaults: {
      progress: 0.65,
      useTimeline: false,
      startSec: 0,
      durationSec: 3,
      randomize: false,
      reverse: false,
      seed: 1,
    },
  },
  bevel: {
    type: 'bevel',
    category: 'generate',
    label: 'Biselar',
    shortLabel: 'Bevel',
    description: 'Achaflana o redondea aristas o vértices según ángulo o pliegues.',
    defaults: {
      affect: 'edges',
      offsetType: 'offset',
      amount: 0.05,
      segments: 1,
      profile: 0.5,
      limitMethod: 'angle',
      angleLimit: 30,
      clampOverlap: true,
      hardenNormals: false,
    },
  },
  decimate: {
    type: 'decimate',
    category: 'generate',
    label: 'Diezmar',
    shortLabel: 'Decimate',
    description: 'Reduce polígonos por Colapso QEM, Des-subdividir o Disolución plana.',
    defaults: {
      mode: 'collapse',
      ratio: 0.5,
      iterations: 1,
      angleLimit: 5,
      symmetry: false,
      symmetryAxis: 'x',
      preserveUvs: true,
      preserveCreases: true,
      protectBoundaries: true,
    },
  },
  edgeSplit: {
    type: 'edgeSplit',
    category: 'generate',
    label: 'Dividir aristas',
    shortLabel: 'EdgeSplit',
    description: 'Mantiene filos nítidos por ángulo o aristas marcadas como pliegue (crease).',
    defaults: {
      useEdgeAngle: true,
      splitAngle: 30,
      useSharpEdges: true,
      splitTopology: true,
    },
  },
  mask: {
    type: 'mask',
    category: 'generate',
    label: 'Máscara',
    shortLabel: 'Mask',
    description: 'Oculta caras según eje, radio o patrón de tablero.',
    defaults: {
      mode: 'axis',
      axis: 'y',
      threshold: 0.5,
      invert: false,
    },
  },
  mirror: {
    type: 'mirror',
    category: 'generate',
    label: 'Simetría',
    shortLabel: 'Mirror',
    description: 'Refleja la malla respecto al origen o un objeto con corte, inversión y espejo UV.',
    defaults: {
      axisX: true,
      axisY: false,
      axisZ: false,
      bisectX: false,
      bisectY: false,
      bisectZ: false,
      flipX: false,
      flipY: false,
      flipZ: false,
      merge: true,
      mergeDistance: 0.01,
      clipping: false,
      mirrorU: false,
      mirrorV: false,
      flipU: false,
      flipV: false,
      offsetU: 0,
      offsetV: 0,
      mirrorObject: '',
      useWorldOrigin: false,
      showMirrorPlane: true,
      showFullMesh: false,
    },
  },
  multires: {
    type: 'multires',
    category: 'generate',
    label: 'Multiresolución',
    shortLabel: 'Multires',
    description: 'Niveles separados de subdivisión para visor, escultura y render.',
    defaults: {
      level: 1,
      sculptLevel: 1,
      renderLevel: 2,
      smoothness: 1,
      smoothShading: true,
      useCreases: true,
      boundarySmooth: 'all',
    },
  },
  remesh: {
    type: 'remesh',
    category: 'generate',
    label: 'Remallar',
    shortLabel: 'Remesh',
    description: 'Reconstruye la malla en modo Bloques, Suave o Filoso con vóxeles uniformes.',
    defaults: {
      mode: 'blocks',
      voxelSize: 0.2,
      smoothSteps: 0,
      smoothShading: false,
      removeDisconnected: false,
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
      merge: true,
      mergeDistance: 0.005,
      flipNormals: false,
      smoothShading: true,
      stretchU: false,
      stretchV: false,
      calcOrder: false,
      axisObject: '',
    },
  },
  skin: {
    type: 'skin',
    category: 'generate',
    label: 'Piel (Skin)',
    shortLabel: 'Skin',
    description: 'Envuelve las aristas con volumen tubular y uniones suaves en vértices.',
    defaults: {
      radiusX: 0.06,
      radiusY: 0.06,
      smoothShading: true,
      capEnds: true,
      segments: 4,
      smoothJunctions: true,
    },
  },
  solidify: {
    type: 'solidify',
    category: 'generate',
    label: 'Solidificar',
    shortLabel: 'Solidify',
    description: 'Añade grosor real con borde, pliegues (crease) y grosor uniforme.',
    defaults: {
      mode: 'simple',
      thickness: 0.08,
      offset: -1,
      evenThickness: false,
      fillRim: true,
      onlyRim: false,
      flipNormals: false,
      creaseInner: 0,
      creaseOuter: 0,
      creaseRim: 0,
      clamp: 0,
      rimOffsetU: 0,
      rimOffsetV: 0,
    },
  },
  subsurf: {
    type: 'subsurf',
    category: 'generate',
    label: 'Subdividir superficie',
    shortLabel: 'Subsurf',
    description: 'Subdivide con Catmull-Clark o Simple respetando pliegues y esquinas.',
    defaults: {
      algorithm: 'catmullClark',
      level: 1,
      renderLevel: 2,
      smoothness: 1,
      useCreases: true,
      boundarySmooth: 'all',
      smoothShading: true,
      optimalDisplay: false,
    },
  },
  triangulate: {
    type: 'triangulate',
    category: 'generate',
    label: 'Triangular',
    shortLabel: 'Triangulate',
    description: 'Convierte quads y N-gons en triángulos según el método elegido.',
    defaults: {
      quadMethod: 'short',
      ngonMethod: 'fan',
      minVertices: 4,
    },
  },
  wireframe: {
    type: 'wireframe',
    category: 'generate',
    label: 'Alambre',
    shortLabel: 'Wireframe',
    description: 'Convierte las aristas en barras 3D con grosor, desplazamiento y pliegues.',
    defaults: {
      thickness: 0.035,
      offset: 0,
      evenThickness: true,
      useBoundary: true,
      replaceOriginal: true,
      creaseEdges: 0,
    },
  },

  // --- DEFORMAR ---
  cast: {
    type: 'cast',
    category: 'deform',
    label: 'Proyectar',
    shortLabel: 'Cast',
    description: 'Empuja vértices hacia esfera, cilindro o cubo con control por eje.',
    defaults: {
      shape: 'sphere',
      axis: 'y',
      useX: true,
      useY: true,
      useZ: true,
      factor: 0.75,
      radius: 0,
      size: 0,
      useFromRadius: true,
      controlObject: '',
    },
  },
  displace: {
    type: 'displace',
    category: 'deform',
    label: 'Desplazar',
    shortLabel: 'Displace',
    description: 'Desplaza vértices por normal o eje usando ruido, nubes, mármol o Voronoi.',
    defaults: {
      direction: 'normal',
      pattern: 'noise',
      strength: 0.14,
      midlevel: 0.5,
      scale: 2.2,
      octaves: 3,
      seed: 1,
      offsetX: 0,
      offsetY: 0,
      offsetZ: 0,
    },
  },
  lattice: {
    type: 'lattice',
    category: 'deform',
    label: 'Jaula (Lattice)',
    shortLabel: 'Lattice',
    description: 'Deforma la malla con una jaula FFD de escala superior/inferior, cizalla y abombado.',
    defaults: {
      topScaleX: 1,
      topScaleZ: 1,
      bottomScaleX: 1,
      bottomScaleZ: 1,
      shearX: 0,
      shearZ: 0,
      bulge: 0.25,
      strength: 1,
    },
  },
  shrinkwrap: {
    type: 'shrinkwrap',
    category: 'deform',
    label: 'Envolver (Shrinkwrap)',
    shortLabel: 'Shrinkwrap',
    description: 'Ajusta la malla sobre una forma objetivo (esfera, caja, cilindro o plano).',
    defaults: {
      targetShape: 'sphere',
      wrapMethod: 'nearest',
      axis: 'y',
      radius: 1.0,
      offset: 0,
      factor: 1.0,
      targetObject: '',
    },
  },
  simpleDeform: {
    type: 'simpleDeform',
    category: 'deform',
    label: 'Deformar simple',
    shortLabel: 'Deform',
    description: 'Tuerce, dobla, afila o estira la malla con límites y objeto de origen.',
    defaults: {
      mode: 'twist',
      axis: 'y',
      angle: 90,
      factor: 0.5,
      limitMin: 0,
      limitMax: 1,
      lockX: false,
      lockY: false,
      lockZ: false,
      originObject: '',
    },
  },
  smooth: {
    type: 'smooth',
    category: 'deform',
    label: 'Suavizar',
    shortLabel: 'Smooth',
    description: 'Suavizado Laplaciano o Correctivo (Taubin, conserva volumen).',
    defaults: {
      mode: 'simple',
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
    description: 'Genera ondas radiales o direccionales con centro, fase y atenuación.',
    defaults: {
      motionX: true,
      motionY: true,
      cyclic: true,
      direction: 'radial',
      height: 0.15,
      width: 0.85,
      narrowness: 1.5,
      phase: 0,
      startX: 0,
      startZ: 0,
      falloff: 1,
      useTimeline: false,
      speed: 1.5,
      lifetime: 0,
      damping: 0,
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

function fbmNoise3D(x, y, z, seed, octaves = 3) {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  const n = clamp(Math.round(octaves), 1, 5);
  for (let i = 0; i < n; i++) {
    sum += valueNoise3D(x * freq, y * freq, z * freq, seed + i * 17) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return sum / Math.max(1e-6, norm);
}

function voronoiNoise3D(x, y, z, seed) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  let minD2 = 1e9;
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dz = -1; dz <= 1; dz++) {
        const cx = ix + dx, cy = iy + dy, cz = iz + dz;
        const px = cx + hash3(cx, cy, cz, seed);
        const py = cy + hash3(cx, cy, cz, seed + 31);
        const pz = cz + hash3(cx, cy, cz, seed + 67);
        const d2 = (px - x) ** 2 + (py - y) ** 2 + (pz - z) ** 2;
        if (d2 < minD2) minD2 = d2;
      }
    }
  }
  return clamp(Math.sqrt(minD2), 0, 1);
}

function getCoord(v, axis) {
  return axis === 'x' ? v.x : axis === 'z' ? v.z : v.y;
}

function setCoord(v, axis, val) {
  if (axis === 'x') v.x = val;
  else if (axis === 'z') v.z = val;
  else v.y = val;
}

function rotateEulerXYZ(v, rx, ry, rz) {
  let x = v.x, y = v.y, z = v.z;
  if (Math.abs(rx) > 1e-6) {
    const c = Math.cos(rx), s = Math.sin(rx);
    const ny = y * c - z * s, nz = y * s + z * c;
    y = ny; z = nz;
  }
  if (Math.abs(ry) > 1e-6) {
    const c = Math.cos(ry), s = Math.sin(ry);
    const nx = x * c + z * s, nz = -x * s + z * c;
    x = nx; z = nz;
  }
  if (Math.abs(rz) > 1e-6) {
    const c = Math.cos(rz), s = Math.sin(rz);
    const nx = x * c - y * s, ny = x * s + y * c;
    x = nx; y = ny;
  }
  return { x, y, z };
}

function clipPolygonAxis(em, face, uvs, axis, keepNegative = false, eps = 1e-6, cutVertCache = null) {
  const n = face.length;
  if (n < 3) return null;
  const outF = [];
  const outUv = [];
  const verts = em.verts;
  const sign = keepNegative ? -1 : 1;
  const getOrCreateCutVert = (iA, iB, vA, vB, t) => {
    const edgeKey = iA < iB ? `${iA}_${iB}` : `${iB}_${iA}`;
    if (cutVertCache && cutVertCache.has(edgeKey)) {
      return cutVertCache.get(edgeKey);
    }
    const nv = {
      x: vA.x + (vB.x - vA.x) * t,
      y: vA.y + (vB.y - vA.y) * t,
      z: vA.z + (vB.z - vA.z) * t,
    };
    setCoord(nv, axis, 0);
    const nIdx = verts.length;
    verts.push(nv);
    if (cutVertCache) cutVertCache.set(edgeKey, nIdx);
    return nIdx;
  };
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const iA = face[i];
    const iB = face[j];
    const vA = verts[iA];
    const vB = verts[iB];
    const dA = getCoord(vA, axis) * sign;
    const dB = getCoord(vB, axis) * sign;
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
      const nIdx = getOrCreateCutVert(iA, iB, vA, vB, t);
      if (outF.length === 0 || outF[outF.length - 1] !== nIdx) {
        outF.push(nIdx);
        outUv.push([uvA[0] + (uvB[0] - uvA[0]) * t, uvA[1] + (uvB[1] - uvA[1]) * t]);
      }
    }
  }
  if (outF.length > 1 && outF[0] === outF[outF.length - 1]) {
    outF.pop();
    outUv.pop();
  }
  if (outF.length < 3) return null;
  return { face: outF, uv: outUv };
}

function weldByDistance(em, dist) {
  if (!dist || dist <= 0 || em.verts.length < 2) return em;
  const cell = Math.max(1e-5, dist);
  const inv = 1 / cell;
  const buckets = new Map();
  const remap = new Int32Array(em.verts.length);
  const newVerts = [];
  const d2Max = dist * dist;

  for (let i = 0; i < em.verts.length; i++) {
    const v = em.verts[i];
    const cx = Math.floor(v.x * inv);
    const cy = Math.floor(v.y * inv);
    const cz = Math.floor(v.z * inv);
    let found = -1;
    for (let dx = -1; dx <= 1 && found < 0; dx++) {
      for (let dy = -1; dy <= 1 && found < 0; dy++) {
        for (let dz = -1; dz <= 1 && found < 0; dz++) {
          const list = buckets.get(`${cx + dx},${cy + dy},${cz + dz}`);
          if (!list) continue;
          for (let k = 0; k < list.length; k++) {
            const j = list[k];
            const q = newVerts[j];
            if ((v.x - q.x) ** 2 + (v.y - q.y) ** 2 + (v.z - q.z) ** 2 <= d2Max) {
              found = j;
              break;
            }
          }
        }
      }
    }
    if (found >= 0) {
      remap[i] = found;
    } else {
      const idx = newVerts.length;
      newVerts.push({ x: v.x, y: v.y, z: v.z });
      remap[i] = idx;
      const key = `${cx},${cy},${cz}`;
      let list = buckets.get(key);
      if (!list) {
        list = [];
        buckets.set(key, list);
      }
      list.push(idx);
    }
  }

  const newFaces = [];
  const newUvs = [];
  for (let fi = 0; fi < em.faces.length; fi++) {
    const f = em.faces[fi];
    const u = em.faceUvs[fi] || f.map(() => [0, 0]);
    const nf = [];
    const nu = [];
    for (let i = 0; i < f.length; i++) {
      const idx = remap[f[i]];
      if (!nf.length || nf[nf.length - 1] !== idx) {
        nf.push(idx);
        nu.push(u[i] ? u[i].slice() : [0, 0]);
      }
    }
    if (nf.length > 1 && nf[0] === nf[nf.length - 1]) {
      nf.pop();
      nu.pop();
    }
    if (nf.length >= 3) {
      newFaces.push(nf);
      newUvs.push(nu);
    }
  }
  const out = new EditableMesh(newVerts, newFaces, newUvs, [], null);
  out.autoSmoothCos = em.autoSmoothCos;
  return out;
}

function compactUnusedVerts(verts, faces, faceUvs) {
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
  return new EditableMesh(compactVerts, faces, faceUvs, [], null);
}

// ---------- GENERATE ----------

function applyMirrorAxis(em, axis, opts, warnings) {
  if (estimateMeshTris(em) * 2 > MAX_MODIFIER_TRIS) {
    warnings.push('Límite seguro de triángulos alcanzado en Simetría.');
    return em;
  }
  const { bisect = true, flip = false, merge = true, mergeDistance = 0.01, mirrorU, mirrorV, flipU, flipV, offsetU = 0, offsetV = 0 } = opts;
  const thresh = Math.max(0, Number(mergeDistance) || 0.01);

  if (bisect) {
    const nextFaces = [];
    const nextUvs = [];
    const cutVertCache = new Map();
    const eps = Math.max(1e-5, thresh * 0.1);
    for (let fi = 0; fi < em.faces.length; fi++) {
      const f = em.faces[fi];
      const u = em.faceUvs[fi] || f.map(() => [0, 0]);
      const clipped = clipPolygonAxis(em, f, u, axis, flip, eps, cutVertCache);
      if (clipped) {
        nextFaces.push(clipped.face);
        nextUvs.push(clipped.uv);
      }
    }
    em.faces = nextFaces;
    em.faceUvs = nextUvs;
  } else if (em.verts.length) {
    // Avisar si la malla ya cruza ambos lados del plano espejo sin Bisect (se solaparán caras)
    let hasPos = false;
    let hasNeg = false;
    const checkEps = Math.max(0.01, thresh * 1.5);
    for (let i = 0; i < em.verts.length; i++) {
      const d = getCoord(em.verts[i], axis);
      if (d > checkEps) hasPos = true;
      else if (d < -checkEps) hasNeg = true;
      if (hasPos && hasNeg) break;
    }
    if (hasPos && hasNeg) {
      const axU = axis.toUpperCase();
      warnings.push(
        `La malla ya ocupa ambos lados de ${axU}: borra una mitad o activa «Cortar (Bisect)» y edita un lado para ver el espejo.`
      );
    }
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
    const cd = getCoord(v, axis);
    if (merge && Math.abs(cd) <= thresh) {
      setCoord(v, axis, 0);
      mirrorMap[i] = i;
    } else {
      const mv = { x: v.x, y: v.y, z: v.z };
      setCoord(mv, axis, -cd);
      mirrorMap[i] = nextVerts.length;
      nextVerts.push(mv);
    }
  }

  const mapMirroredUv = (uv) => {
    let u = uv[0], v = uv[1];
    if (mirrorU) u = flipU ? -u : 1 - u;
    if (mirrorV) v = flipV ? -v : 1 - v;
    return [u + offsetU, v + offsetV];
  };

  const nextFaces = [];
  const nextUvs = [];
  for (let fi = 0; fi < em.faces.length; fi++) {
    const f = em.faces[fi];
    const u = em.faceUvs[fi] || f.map(() => [0, 0]);
    nextFaces.push(f.slice());
    nextUvs.push(u.map((p) => [p[0], p[1]]));

    const mf = new Array(f.length);
    const mu = new Array(f.length);
    let valid = true;
    for (let i = 0; i < f.length; i++) {
      const srcIdx = f[f.length - 1 - i];
      const mapped = mirrorMap[srcIdx];
      if (mapped < 0) { valid = false; break; }
      mf[i] = mapped;
      const suv = u[f.length - 1 - i] || [0, 0];
      mu[i] = mapMirroredUv(suv);
    }
    if (valid) {
      nextFaces.push(mf);
      nextUvs.push(mu);
    }
  }

  const out = compactUnusedVerts(nextVerts, nextFaces, nextUvs);
  out.autoSmoothCos = em.autoSmoothCos;
  return out;
}

/**
 * Corta una EditableMesh por la mitad en el plano local del pivote (o relativo a un objeto espejo).
 */
export function cutEditableMeshHalf(em, axis = 'x', keepNegative = false, thresh = 0.01, refFrame = null) {
  const work = em.clone();
  if (refFrame) shiftEmToFrame(work, refFrame);
  const eps = Math.max(1e-5, Number(thresh) * 0.1 || 1e-4);
  const nextFaces = [];
  const nextUvs = [];
  const cutVertCache = new Map();
  for (let fi = 0; fi < work.faces.length; fi++) {
    const f = work.faces[fi];
    const u = work.faceUvs[fi] || f.map(() => [0, 0]);
    const clipped = clipPolygonAxis(work, f, u, axis, keepNegative, eps, cutVertCache);
    if (clipped) {
      nextFaces.push(clipped.face);
      nextUvs.push(clipped.uv);
    }
  }
  let out = compactUnusedVerts(work.verts, nextFaces, nextUvs);
  const snap = Math.max(1e-4, Number(thresh) || 0.01);
  for (let i = 0; i < out.verts.length; i++) {
    const v = out.verts[i];
    if (Math.abs(getCoord(v, axis)) <= snap) setCoord(v, axis, 0);
  }
  // Soldar vértices duplicados sobre la costura de corte para mantener topología cerrada
  out = weldByDistance(out, Math.max(1e-5, snap * 0.1));
  if (refFrame) shiftEmFromFrame(out, refFrame);
  out.autoSmoothCos = em.autoSmoothCos;
  out.invalidateTopology();
  return out;
}

/**
 * Aplica Clipping real en vivo cuando se arrastran vértices en Modo Edición con Simetría activa.
 */
export function enforceMirrorClippingOnVerts(base, modifiers, movedVerts, startLocal) {
  if (!base || !Array.isArray(modifiers) || !modifiers.length || !movedVerts) return false;
  let changed = false;
  const iterable = movedVerts instanceof Set || Array.isArray(movedVerts) ? movedVerts : [];
  for (const mod of modifiers) {
    if (!mod || mod.type !== 'mirror' || mod.enabled === false) continue;
    const p = mod.params || {};
    if (!p.clipping) continue;
    const thresh = Math.max(0.002, Number(p.mergeDistance ?? 0.01));
    const axes = [];
    if (p.axisX) axes.push(['x', Boolean(p.flipX)]);
    if (p.axisY) axes.push(['y', Boolean(p.flipY)]);
    if (p.axisZ) axes.push(['z', Boolean(p.flipZ)]);
    for (const [ax, flip] of axes) {
      for (const vi of iterable) {
        const v = base.verts[vi];
        if (!v) continue;
        const v0 = startLocal?.get ? startLocal.get(vi) : null;
        const d0 = v0 ? getCoord(v0, ax) : null;
        const d = getCoord(v, ax);
        // Si empezó pegado al plano central, queda bloqueado en 0 (como Clipping de Blender)
        if (d0 !== null && Math.abs(d0) <= thresh) {
          setCoord(v, ax, 0);
          changed = true;
          continue;
        }
        // Si cruzó al otro lado del eje, frenarlo en 0
        if (d0 !== null) {
          if (d0 > thresh && d < 0) { setCoord(v, ax, 0); changed = true; }
          else if (d0 < -thresh && d > 0) { setCoord(v, ax, 0); changed = true; }
        } else if ((flip && d > 0) || (!flip && d < 0)) {
          setCoord(v, ax, 0);
          changed = true;
        }
      }
    }
  }
  return changed;
}

function resolveSceneObj(pKey, p, context) {
  const id = p?.[pKey];
  if (!id || !context?.resolveObject) return null;
  try {
    return context.resolveObject(id) || null;
  } catch {
    return null;
  }
}

function getObjOffset(obj) {
  if (!obj) return { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, sx: 1, sy: 1, sz: 1 };
  const p = obj.position || { x: 0, y: 0, z: 0 };
  const r = obj.rotation || { x: 0, y: 0, z: 0 };
  const s = obj.scale || { x: 1, y: 1, z: 1 };
  return {
    x: Number(p.x) || 0,
    y: Number(p.y) || 0,
    z: Number(p.z) || 0,
    rx: Number(r.x) || 0,
    ry: Number(r.y) || 0,
    rz: Number(r.z) || 0,
    sx: Number(s.x) || 1,
    sy: Number(s.y) || 1,
    sz: Number(s.z) || 1,
  };
}

function shiftEmToFrame(em, ref) {
  const hasRot = Math.abs(ref.rx) > 1e-6 || Math.abs(ref.ry) > 1e-6 || Math.abs(ref.rz) > 1e-6;
  for (let i = 0; i < em.verts.length; i++) {
    let v = { x: em.verts[i].x - ref.x, y: em.verts[i].y - ref.y, z: em.verts[i].z - ref.z };
    if (hasRot) v = rotateEulerXYZ(v, -ref.rx, -ref.ry, -ref.rz);
    em.verts[i] = v;
  }
}

function shiftEmFromFrame(em, ref) {
  const hasRot = Math.abs(ref.rx) > 1e-6 || Math.abs(ref.ry) > 1e-6 || Math.abs(ref.rz) > 1e-6;
  for (let i = 0; i < em.verts.length; i++) {
    let v = em.verts[i];
    if (hasRot) v = rotateEulerXYZ(v, ref.rx, ref.ry, ref.rz);
    em.verts[i] = { x: v.x + ref.x, y: v.y + ref.y, z: v.z + ref.z };
  }
}

function getRelativeObjFrame(targetObj, hostObj) {
  const f = getObjOffset(targetObj);
  if (hostObj?.position) {
    f.x -= Number(hostObj.position.x) || 0;
    f.y -= Number(hostObj.position.y) || 0;
    f.z -= Number(hostObj.position.z) || 0;
  }
  return f;
}

export function getMirrorRefFrame(params, hostObj, resolveObject = null) {
  const p = params || {};
  const mirrorObj = p.mirrorObject && resolveObject ? (() => { try { return resolveObject(p.mirrorObject) || null; } catch { return null; } })() : null;
  if (mirrorObj) {
    return getRelativeObjFrame(mirrorObj, hostObj);
  }
  if (p.useWorldOrigin && hostObj) {
    const hp = hostObj.position || { x: 0, y: 0, z: 0 };
    const hr = hostObj.rotation || { x: 0, y: 0, z: 0 };
    const rx = -(Number(hr.x) || 0);
    const ry = -(Number(hr.y) || 0);
    const rz = -(Number(hr.z) || 0);
    const negHp = {
      x: -(Number(hp.x) || 0),
      y: -(Number(hp.y) || 0),
      z: -(Number(hp.z) || 0),
    };
    const t = Math.abs(rx) > 1e-6 || Math.abs(ry) > 1e-6 || Math.abs(rz) > 1e-6
      ? rotateEulerXYZ(negHp, rx, ry, rz)
      : negHp;
    return {
      x: t.x,
      y: t.y,
      z: t.z,
      rx,
      ry,
      rz,
      sx: 1,
      sy: 1,
      sz: 1,
    };
  }
  return null;
}

const MAX_MIRROR_OVERLAY_VERTS = 16000;
const MAX_MIRROR_OVERLAY_FACES = 16000;

/**
 * Aplica una cadena de reflexiones (real -> lado espejo) a un punto local.
 */
export function applyMirrorSideToPoint(v, sideSteps) {
  let x = v.x, y = v.y, z = v.z;
  if (!Array.isArray(sideSteps) || !sideSteps.length) return { x, y, z };
  for (let s = 0; s < sideSteps.length; s++) {
    const { axis, frame, hasRot } = sideSteps[s];
    let p = { x, y, z };
    if (frame) {
      p = { x: p.x - frame.x, y: p.y - frame.y, z: p.z - frame.z };
      if (hasRot) p = rotateEulerXYZ(p, -frame.rx, -frame.ry, -frame.rz);
    }
    setCoord(p, axis, -getCoord(p, axis));
    if (frame) {
      if (hasRot) p = rotateEulerXYZ(p, frame.rx, frame.ry, frame.rz);
      p = { x: p.x + frame.x, y: p.y + frame.y, z: p.z + frame.z };
    }
    x = p.x; y = p.y; z = p.z;
  }
  return { x, y, z };
}

/**
 * Invierte una cadena de reflexiones (lado espejo -> malla real base).
 */
export function applyMirrorSideInverseToPoint(v, sideSteps) {
  let x = v.x, y = v.y, z = v.z;
  if (!Array.isArray(sideSteps) || !sideSteps.length) return { x, y, z };
  for (let s = sideSteps.length - 1; s >= 0; s--) {
    const { axis, frame, hasRot } = sideSteps[s];
    let p = { x, y, z };
    if (frame) {
      p = { x: p.x - frame.x, y: p.y - frame.y, z: p.z - frame.z };
      if (hasRot) p = rotateEulerXYZ(p, -frame.rx, -frame.ry, -frame.rz);
    }
    setCoord(p, axis, -getCoord(p, axis));
    if (frame) {
      if (hasRot) p = rotateEulerXYZ(p, frame.rx, frame.ry, frame.rz);
      p = { x: p.x + frame.x, y: p.y + frame.y, z: p.z + frame.z };
    }
    x = p.x; y = p.y; z = p.z;
  }
  return { x, y, z };
}

/**
 * Aplica una cadena de reflexiones solo a la parte direccional (sin traslación) de un vector.
 */
export function applyMirrorSideToVector(v, sideSteps) {
  let x = v.x, y = v.y, z = v.z;
  if (!Array.isArray(sideSteps) || !sideSteps.length) return { x, y, z };
  for (let s = 0; s < sideSteps.length; s++) {
    const { axis, frame, hasRot } = sideSteps[s];
    let p = { x, y, z };
    if (frame && hasRot) p = rotateEulerXYZ(p, -frame.rx, -frame.ry, -frame.rz);
    setCoord(p, axis, -getCoord(p, axis));
    if (frame && hasRot) p = rotateEulerXYZ(p, frame.rx, frame.ry, frame.rz);
    x = p.x; y = p.y; z = p.z;
  }
  return { x, y, z };
}

/**
 * Construye una representación expandida (real + reflejada) de la malla base para mostrar
 * y seleccionar en ambos lados durante el Modo Edición cuando `showFullMesh` está activo.
 * Devuelve null si ningún modificador de simetría activo tiene `showFullMesh`.
 */
export function buildMirrorEditOverlay(base, modifiers, hostObject = null, resolveObject = null) {
  if (!base || !Array.isArray(modifiers) || !modifiers.length) return null;
  const activeMirrors = modifiers.filter(
    (m) =>
      m &&
      m.type === 'mirror' &&
      m.enabled !== false &&
      m.showInEdit !== false &&
      Boolean(m.params?.showFullMesh) &&
      (m.params.axisX || m.params.axisY || m.params.axisZ)
  );
  if (!activeMirrors.length) return null;

  const baseVerts = base.verts || [];
  const baseEdges = typeof base.getEdges === 'function' ? base.getEdges() : [];
  const baseFaces = base.faces || [];
  const realVertCount = baseVerts.length;
  const realEdgeCount = baseEdges.length;
  const realFaceCount = baseFaces.length;

  const verts = baseVerts.map((v) => ({ x: v.x, y: v.y, z: v.z }));
  const vertSrc = Array.from({ length: realVertCount }, (_, i) => i);
  const vertSide = new Array(realVertCount).fill(0);
  const edges = baseEdges.map((e, i) => ({ a: e.a, b: e.b, key: e.key, srcEdge: i }));
  const edgeSide = new Array(realEdgeCount).fill(0);
  const faces = baseFaces.map((f, i) => ({ verts: f.slice(), srcFace: i }));
  const faceSide = new Array(realFaceCount).fill(0);

  // sideSteps[0] = [] (lado real); cada lado reflejado almacena la cadena exacta de planos
  const sideSteps = [[]];
  const sideKeyToId = new Map([['', 0]]);
  const getDerivedSideId = (parentSideId, step, stepKey) => {
    const parentSteps = sideSteps[parentSideId];
    const nextKey = parentSideId === 0 ? stepKey : `${parentSideId}|${stepKey}`;
    const cached = sideKeyToId.get(nextKey);
    if (cached !== undefined) return cached;
    const id = sideSteps.length;
    sideSteps.push([...parentSteps, step]);
    sideKeyToId.set(nextKey, id);
    return id;
  };

  let truncated = false;
  let stepCounter = 0;
  for (const mod of activeMirrors) {
    const p = mod.params || {};
    const merge = p.merge !== false;
    const thresh = Math.max(0, Number(p.mergeDistance ?? 0.01));
    const frame = getMirrorRefFrame(p, hostObject, resolveObject);
    const hasRot = Boolean(
      frame && (Math.abs(frame.rx) > 1e-6 || Math.abs(frame.ry) > 1e-6 || Math.abs(frame.rz) > 1e-6)
    );
    const axes = [];
    if (p.axisX) axes.push('x');
    if (p.axisY) axes.push('y');
    if (p.axisZ) axes.push('z');

    for (const ax of axes) {
      const curV = verts.length;
      const curE = edges.length;
      const curF = faces.length;
      if (curV * 2 > MAX_MIRROR_OVERLAY_VERTS || curF * 2 > MAX_MIRROR_OVERLAY_FACES) {
        truncated = true;
        break;
      }

      const step = { axis: ax, frame, hasRot };
      const stepKey = `${stepCounter++}:${ax}`;

      const map = new Int32Array(curV);
      for (let i = 0; i < curV; i++) {
        const src = verts[i];
        let local = src;
        if (frame) {
          const shifted = { x: src.x - frame.x, y: src.y - frame.y, z: src.z - frame.z };
          local = hasRot ? rotateEulerXYZ(shifted, -frame.rx, -frame.ry, -frame.rz) : shifted;
        }
        const coord = getCoord(local, ax);
        if (merge && Math.abs(coord) <= thresh) {
          map[i] = i;
          continue;
        }
        let mirrored = { x: local.x, y: local.y, z: local.z };
        setCoord(mirrored, ax, -coord);
        if (frame) {
          if (hasRot) mirrored = rotateEulerXYZ(mirrored, frame.rx, frame.ry, frame.rz);
          mirrored = { x: mirrored.x + frame.x, y: mirrored.y + frame.y, z: mirrored.z + frame.z };
        }
        map[i] = verts.length;
        verts.push(mirrored);
        vertSrc.push(vertSrc[i]);
        vertSide.push(getDerivedSideId(vertSide[i], step, stepKey));
      }

      for (let i = 0; i < curE; i++) {
        const e = edges[i];
        const ma = map[e.a];
        const mb = map[e.b];
        if (ma === e.a && mb === e.b) continue;
        const key = ma < mb ? `${ma}_${mb}` : `${mb}_${ma}`;
        edges.push({ a: ma, b: mb, key, srcEdge: e.srcEdge });
        edgeSide.push(getDerivedSideId(edgeSide[i], step, stepKey));
      }

      for (let i = 0; i < curF; i++) {
        const f = faces[i];
        const srcVerts = f.verts;
        let same = true;
        const nextVerts = new Array(srcVerts.length);
        for (let k = 0; k < srcVerts.length; k++) {
          const origIdx = srcVerts[srcVerts.length - 1 - k];
          const mapped = map[origIdx];
          if (mapped !== origIdx) same = false;
          nextVerts[k] = mapped;
        }
        if (same) continue;
        faces.push({ verts: nextVerts, srcFace: f.srcFace });
        faceSide.push(getDerivedSideId(faceSide[i], step, stepKey));
      }
    }
    if (truncated) break;
  }

  return {
    verts,
    vertSrc,
    vertSide,
    edges,
    edgeSide,
    faces,
    faceSide,
    sideSteps,
    realVertCount,
    realEdgeCount,
    realFaceCount,
    truncated,
  };
}

/**
 * Resuelve los pasos de reflexión actuales para un sideId seleccionado en Modo Edición.
 * Devuelve null si está en la malla real (0) o si ya no hay simetría showFullMesh activa.
 */
export function getActiveMirrorSideSteps(mesh, base, activeSideId, resolveObject = null) {
  const sideId = activeSideId | 0;
  if (!sideId || !mesh || !base) return null;
  const mods = mesh._modifiers;
  if (!Array.isArray(mods) || !mods.length) return null;
  const ov = buildMirrorEditOverlay(base, mods, mesh, resolveObject);
  if (!ov || !ov.sideSteps[sideId] || !ov.sideSteps[sideId].length) return null;
  return ov.sideSteps[sideId];
}

export function hasObjectDependentModifiers(modifiers) {
  if (!Array.isArray(modifiers) || !modifiers.length) return false;
  return modifiers.some((m) => {
    if (!m || m.enabled === false) return false;
    const p = m.params || {};
    if (m.type === 'mirror') return Boolean(p.mirrorObject || p.useWorldOrigin);
    if (m.type === 'array') return Boolean(p.objectOffset);
    if (m.type === 'simpleDeform') return Boolean(p.originObject || p.controlObject);
    if (m.type === 'screw') return Boolean(p.axisObject);
    if (m.type === 'cast') return Boolean(p.controlObject);
    if (m.type === 'boolean' || m.type === 'shrinkwrap') return Boolean(p.targetObject);
    return false;
  });
}

function applyMirror(em, p, warnings, context) {
  let cur = em;
  const frame = getMirrorRefFrame(p, context?.hostObject, context?.resolveObject);
  if (frame) shiftEmToFrame(cur, frame);

  const common = {
    merge: p.merge !== false,
    mergeDistance: Number(p.mergeDistance ?? 0.01),
    clipping: Boolean(p.clipping),
    mirrorU: Boolean(p.mirrorU),
    mirrorV: Boolean(p.mirrorV),
    flipU: Boolean(p.flipU),
    flipV: Boolean(p.flipV),
    offsetU: Number(p.offsetU) || 0,
    offsetV: Number(p.offsetV) || 0,
  };
  if (p.axisX) cur = applyMirrorAxis(cur, 'x', { ...common, bisect: Boolean(p.bisectX), flip: Boolean(p.flipX) }, warnings);
  if (p.axisY) cur = applyMirrorAxis(cur, 'y', { ...common, bisect: Boolean(p.bisectY), flip: Boolean(p.flipY) }, warnings);
  if (p.axisZ) cur = applyMirrorAxis(cur, 'z', { ...common, bisect: Boolean(p.bisectZ), flip: Boolean(p.flipZ) }, warnings);

  if (frame) shiftEmFromFrame(cur, frame);
  return cur;
}

function applySolidify(em, p, warnings) {
  const thickness = Number(p.thickness ?? 0.08);
  if (Math.abs(thickness) < 1e-6 || !em.faces.length) return em;
  if (estimateMeshTris(em) * 2 > MAX_MODIFIER_TRIS) {
    warnings.push('Límite seguro de triángulos alcanzado en Solidificar.');
    return em;
  }

  const offset = clamp(Number(p.offset ?? -1), -1, 1);
  const fillRim = p.fillRim !== false;
  const onlyRim = Boolean(p.onlyRim);
  const flipNormals = Boolean(p.flipNormals);
  const evenThickness = Boolean(p.evenThickness) || p.mode === 'complex';
  const clampFactor = clamp(Number(p.clamp ?? 0), 0, 2);
  const outerDist = thickness * (offset + 1) * 0.5;
  const innerDist = thickness * (offset - 1) * 0.5;
  const vn = computeSmoothVertexNormals(em);
  const fNormals = evenThickness ? computeFaceUnitNormals(em) : null;
  const vCount = em.verts.length;

  const mult = new Float32Array(vCount);
  mult.fill(1);
  if (evenThickness && fNormals) {
    const sums = new Float32Array(vCount);
    const cnts = new Uint16Array(vCount);
    for (let fi = 0; fi < em.faces.length; fi++) {
      const f = em.faces[fi];
      const fn = fNormals[fi];
      for (let i = 0; i < f.length; i++) {
        const vi = f[i];
        const d = Math.max(0.25, Math.abs(vn[vi][0] * fn[0] + vn[vi][1] * fn[1] + vn[vi][2] * fn[2]));
        sums[vi] += 1 / d;
        cnts[vi]++;
      }
    }
    for (let i = 0; i < vCount; i++) {
      let s = cnts[i] ? sums[i] / cnts[i] : 1;
      const cap = p.mode === 'complex' ? (clampFactor > 0 ? 1 + clampFactor * 0.5 : 1.8) : (clampFactor > 0 ? 1 + clampFactor * 0.75 : 2.5);
      s = Math.min(s, cap);
      mult[i] = s;
    }
  }

  const verts = new Array(vCount * 2);
  for (let i = 0; i < vCount; i++) {
    const v = em.verts[i];
    const n = vn[i];
    const m = mult[i];
    verts[i] = { x: v.x + n[0] * outerDist * m, y: v.y + n[1] * outerDist * m, z: v.z + n[2] * outerDist * m };
    verts[vCount + i] = { x: v.x + n[0] * innerDist * m, y: v.y + n[1] * innerDist * m, z: v.z + n[2] * innerDist * m };
  }

  const faces = [];
  const faceUvs = [];
  const creases = new Map();
  const cOuter = clamp(Number(p.creaseOuter) || 0, 0, 1);
  const cInner = clamp(Number(p.creaseInner) || 0, 0, 1);
  const cRim = clamp(Number(p.creaseRim) || 0, 0, 1);
  const forward = flipNormals ? thickness < 0 : thickness >= 0;

  if (!onlyRim) {
    for (let fi = 0; fi < em.faces.length; fi++) {
      const f = em.faces[fi];
      const u = em.faceUvs[fi] || f.map(() => [0, 0]);
      if (forward) {
        faces.push(f.slice());
        faceUvs.push(u.map((x) => [x[0], x[1]]));
        const rev = f.map((_, i) => vCount + f[f.length - 1 - i]);
        const revU = f.map((_, i) => u[f.length - 1 - i].slice());
        faces.push(rev);
        faceUvs.push(revU);
      } else {
        const rev = f.map((_, i) => f[f.length - 1 - i]);
        const revU = f.map((_, i) => u[f.length - 1 - i].slice());
        faces.push(rev);
        faceUvs.push(revU);
        faces.push(f.map((vi) => vCount + vi));
        faceUvs.push(u.map((x) => [x[0], x[1]]));
      }
      if (cOuter > 0 || cInner > 0) {
        for (let i = 0; i < f.length; i++) {
          const a = f[i], b = f[(i + 1) % f.length];
          if (cOuter > 0) creases.set(edgeKey(a, b), cOuter);
          if (cInner > 0) creases.set(edgeKey(vCount + a, vCount + b), cInner);
        }
      }
    }
  }

  if (fillRim) {
    const edgeUse = new Map();
    for (let fi = 0; fi < em.faces.length; fi++) {
      const f = em.faces[fi];
      const u = em.faceUvs[fi] || f.map(() => [0, 0]);
      for (let i = 0; i < f.length; i++) {
        const j = (i + 1) % f.length;
        const a = f[i], b = f[j];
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
      const ru = Number(p.rimOffsetU) || 0;
      const rv = Number(p.rimOffsetV) || 0;
      const shiftUv = (uv) => [uv[0] + ru, uv[1] + rv];
      if (forward) {
        faces.push([a, vCount + a, vCount + b, b]);
        faceUvs.push([shiftUv(uvA), shiftUv(uvA), shiftUv(uvB), shiftUv(uvB)]);
      } else {
        faces.push([a, b, vCount + b, vCount + a]);
        faceUvs.push([shiftUv(uvA), shiftUv(uvB), shiftUv(uvB), shiftUv(uvA)]);
      }
      if (cRim > 0) {
        creases.set(edgeKey(a, b), Math.max(creases.get(edgeKey(a, b)) || 0, cRim));
        creases.set(edgeKey(vCount + a, vCount + b), Math.max(creases.get(edgeKey(vCount + a, vCount + b)) || 0, cRim));
        creases.set(edgeKey(a, vCount + a), cRim);
        creases.set(edgeKey(b, vCount + b), cRim);
      }
    }
  }

  const out = new EditableMesh(verts, faces, faceUvs, [], creases);
  out.autoSmoothCos = em.autoSmoothCos;
  return out;
}

function applyArray(em, p, warnings, context) {
  if (!em.faces.length) return em;
  const bb = getBounds(em);
  const objOff = resolveSceneObj('objectOffset', p, context);
  const objFrame = objOff ? getObjOffset(objOff) : null;
  const dx =
    (p.useRelative !== false ? (Number(p.relativeX) || 0) * bb.size.x : 0) +
    (p.useConstant ? (Number(p.constantX) || 0) : 0) +
    (objFrame ? objFrame.x : 0);
  const dy =
    (p.useRelative !== false ? (Number(p.relativeY) || 0) * bb.size.y : 0) +
    (p.useConstant ? (Number(p.constantY) || 0) : 0) +
    (objFrame ? objFrame.y : 0);
  const dz =
    (p.useRelative !== false ? (Number(p.relativeZ) || 0) * bb.size.z : 0) +
    (p.useConstant ? (Number(p.constantZ) || 0) : 0) +
    (objFrame ? objFrame.z : 0);

  let requested;
  if (p.fitType === 'fitLength') {
    const stepLen = Math.max(0.05, Math.hypot(dx, dy, dz));
    const targetLen = clamp(Number(p.fitLength ?? 4), 0.1, 30);
    requested = clamp(Math.floor(targetLen / stepLen) + 1, 1, 24);
  } else {
    requested = clamp(Math.round(Number(p.count) || 1), 1, 24);
  }
  if (requested <= 1) return em;

  const baseTris = Math.max(1, estimateMeshTris(em));
  const maxByBudget = Math.max(1, Math.floor(MAX_MODIFIER_TRIS / baseTris));
  const count = Math.min(requested, maxByBudget);
  if (count < requested) warnings.push(`Matriz limitada a ${count} copias por seguridad móvil.`);
  if (count <= 1) return em;

  const useRot = Boolean(p.useRotationOffset) || Boolean(objFrame);
  const rxStep = (p.useRotationOffset ? ((Number(p.rotOffsetX) || 0) * Math.PI) / 180 : 0) + (objFrame ? objFrame.rx : 0);
  const ryStep = (p.useRotationOffset ? ((Number(p.rotOffsetY) || 0) * Math.PI) / 180 : 0) + (objFrame ? objFrame.ry : 0);
  const rzStep = (p.useRotationOffset ? ((Number(p.rotOffsetZ) || 0) * Math.PI) / 180 : 0) + (objFrame ? objFrame.rz : 0);
  const scaleStep = clamp(
    (p.useRotationOffset ? Number(p.scaleOffset ?? 1) : 1) * (objFrame ? Math.cbrt(Math.max(0.05, Math.abs(objFrame.sx * objFrame.sy * objFrame.sz))) : 1),
    0.5,
    1.5
  );
  const offU = Number(p.offsetU) || 0;
  const offV = Number(p.offsetV) || 0;

  const vCount = em.verts.length;
  const verts = [];
  const faces = [];
  const faceUvs = [];

  for (let c = 0; c < count; c++) {
    const ox = dx * c;
    const oy = dy * c;
    const oz = dz * c;
    const sc = useRot ? Math.pow(scaleStep, c) : 1;
    const vOff = c * vCount;
    for (let i = 0; i < vCount; i++) {
      const sv = em.verts[i];
      let pt = { x: sv.x * sc, y: sv.y * sc, z: sv.z * sc };
      if (useRot && c > 0) pt = rotateEulerXYZ(pt, rxStep * c, ryStep * c, rzStep * c);
      verts.push({ x: pt.x + ox, y: pt.y + oy, z: pt.z + oz });
    }
    for (let fi = 0; fi < em.faces.length; fi++) {
      const f = em.faces[fi];
      const u = em.faceUvs[fi] || f.map(() => [0, 0]);
      faces.push(f.map((vi) => vi + vOff));
      faceUvs.push(u.map((uv) => [uv[0] + offU * c, uv[1] + offV * c]));
    }
  }

  let out = new EditableMesh(verts, faces, faceUvs, [], null);
  out.autoSmoothCos = em.autoSmoothCos;
  if (p.merge) {
    out = weldByDistance(out, Number(p.mergeDistance ?? 0.01));
  } else if (p.mergeFirstLast && count >= 2) {
    const dist = Math.max(0, Number(p.mergeDistance ?? 0.01));
    if (dist > 0) {
      const d2Max = dist * dist;
      const remap = new Int32Array(out.verts.length);
      for (let i = 0; i < remap.length; i++) remap[i] = i;
      const lastBase = (count - 1) * vCount;
      let mergedAny = false;
      for (let i = 0; i < vCount; i++) {
        const vl = out.verts[lastBase + i];
        let best = -1;
        let bestD2 = d2Max;
        for (let j = 0; j < vCount; j++) {
          const vf = out.verts[j];
          const d2 = (vl.x - vf.x) ** 2 + (vl.y - vf.y) ** 2 + (vl.z - vf.z) ** 2;
          if (d2 <= bestD2) {
            bestD2 = d2;
            best = j;
          }
        }
        if (best >= 0) {
          remap[lastBase + i] = best;
          mergedAny = true;
        }
      }
      if (mergedAny) {
        const newFaces = [];
        const newUvs = [];
        for (let fi = 0; fi < out.faces.length; fi++) {
          const f = out.faces[fi];
          const u = out.faceUvs[fi] || f.map(() => [0, 0]);
          const nf = [];
          const nu = [];
          for (let i = 0; i < f.length; i++) {
            const idx = remap[f[i]];
            if (!nf.length || nf[nf.length - 1] !== idx) {
              nf.push(idx);
              nu.push(u[i] ? u[i].slice() : [0, 0]);
            }
          }
          if (nf.length > 1 && nf[0] === nf[nf.length - 1]) {
            nf.pop();
            nu.pop();
          }
          if (nf.length >= 3) {
            newFaces.push(nf);
            newUvs.push(nu);
          }
        }
        out = compactUnusedVerts(out.verts, newFaces, newUvs);
        out.autoSmoothCos = em.autoSmoothCos;
      }
    }
  }
  return out;
}

function applyBevel(em, p, warnings) {
  const affect = p.affect === 'vertices' ? 'vertex' : 'edge';
  const rawAmount = clamp(Number(p.amount) || 0.05, 0.001, 2.0);
  const segments = clamp(Math.round(Number(p.segments) || 1), 1, 4);
  const limitMethod = p.limitMethod || 'angle';
  const angleDeg = clamp(Number(p.angleLimit ?? 30), 0, 180);
  const cosLimit = Math.cos((angleDeg * Math.PI) / 180);
  const bb = getBounds(em);
  const amount =
    p.offsetType === 'percent'
      ? Math.max(0.001, Math.min(bb.size.x, bb.size.y, bb.size.z) * (rawAmount * 0.4))
      : p.offsetType === 'width'
      ? rawAmount * 0.7071
      : rawAmount;

  const topo = em.getTopology();
  if (!topo?.edges?.length) return em;

  let selection;
  if (affect === 'vertex') {
    selection = new Set();
    for (let i = 0; i < em.verts.length; i++) selection.add(i);
  } else {
    const fNormals = computeFaceUnitNormals(em);
    selection = new Set();
    for (let ei = 0; ei < topo.edges.length; ei++) {
      const e = topo.edges[ei];
      if (limitMethod === 'none') {
        selection.add(ei);
      } else if (limitMethod === 'crease') {
        if (em.getEdgeCrease(e.a, e.b) >= 0.25) selection.add(ei);
      } else if (e.faces.length === 2) {
        const n0 = fNormals[e.faces[0]];
        const n1 = fNormals[e.faces[1]];
        if (n0[0] * n1[0] + n0[1] * n1[1] + n0[2] * n1[2] < cosLimit) selection.add(ei);
      }
    }
  }
  if (!selection.size) return em;

  if (estimateMeshTris(em) * (segments + 2) > MAX_MODIFIER_TRIS) {
    warnings.push('Límite seguro de triángulos alcanzado en Biselar.');
    return em;
  }

  const clone = em.clone();
  const minEdgeLen = topo.edges.reduce((mn, e) => {
    const a = em.verts[e.a], b = em.verts[e.b];
    const d = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    return d > 1e-6 && d < mn ? d : mn;
  }, Infinity);
  const effAmount = p.clampOverlap !== false && Number.isFinite(minEdgeLen)
    ? Math.min(amount, minEdgeLen * 0.45)
    : amount;
  const res = bevelSelectionImpl(clone, affect, selection, effAmount, segments);
  if (res && res.changed) {
    applyProfileShape(em, clone, Number(p.profile ?? 0.5));
    clone.autoSmoothCos = p.hardenNormals ? Math.cos((35 * Math.PI) / 180) : em.autoSmoothCos;
    return clone;
  }
  return em;
}

function applyDecimate(em, p) {
  const mode = p.mode || 'collapse';
  if (mode === 'planar') {
    return dissolveCoplanarRegions(em, Number(p.angleLimit ?? 5));
  }
  const ratio =
    mode === 'unsubdivide'
      ? Math.pow(0.5, clamp(Math.round(Number(p.iterations ?? 1)), 1, 4))
      : clamp(Number(p.ratio ?? 0.5), 0.05, 1);
  if (ratio >= 0.999 || em.verts.length <= 6) return em;
  const targetVerts = Math.max(4, Math.round(em.verts.length * ratio));
  if (targetVerts >= em.verts.length) return em;
  const clone = em.clone();
  const res = decimateMeshQEM(clone, targetVerts, {
    preserveUvs: p.preserveUvs !== false,
    preserveCreases: p.preserveCreases !== false,
    protectBoundaries: p.protectBoundaries !== false,
  });
  if (res && res.changed) {
    clone.autoSmoothCos = em.autoSmoothCos;
    return clone;
  }
  return em;
}

function applyRemeshBlocks(em, p, warnings) {
  const bb = getBounds(em);
  const maxSpan = Math.max(0.1, bb.size.x, bb.size.y, bb.size.z);
  const reqSize = clamp(Number(p.voxelSize ?? 0.2), 0.05, 1.5);
  const size = Math.max(reqSize, maxSpan / 22);
  if (size > reqSize + 1e-4) {
    warnings.push(`Tamaño vóxel ajustado a ${size.toFixed(2)} por seguridad móvil.`);
  }
  const occupied = new Set();
  const key = (ix, iy, iz) => `${ix},${iy},${iz}`;
  const mark = (x, y, z) => {
    occupied.add(key(Math.floor(x / size), Math.floor(y / size), Math.floor(z / size)));
  };

  for (let fi = 0; fi < em.faces.length; fi++) {
    const f = em.faces[fi];
    if (f.length < 3) continue;
    const p0 = em.verts[f[0]];
    for (let i = 1; i + 1 < f.length; i++) {
      const p1 = em.verts[f[i]], p2 = em.verts[f[i + 1]];
      mark(p0.x, p0.y, p0.z);
      mark(p1.x, p1.y, p1.z);
      mark(p2.x, p2.y, p2.z);
      const maxEdge = Math.max(
        Math.hypot(p1.x - p0.x, p1.y - p0.y, p1.z - p0.z),
        Math.hypot(p2.x - p1.x, p2.y - p1.y, p2.z - p1.z),
        Math.hypot(p0.x - p2.x, p0.y - p2.y, p0.z - p2.z)
      );
      const steps = clamp(Math.ceil(maxEdge / (size * 0.65)), 1, 14);
      for (let a = 0; a <= steps; a++) {
        const u = a / steps;
        for (let b = 0; b <= steps - a; b++) {
          const v = b / steps;
          const w = 1 - u - v;
          mark(
            p0.x * w + p1.x * u + p2.x * v,
            p0.y * w + p1.y * u + p2.y * v,
            p0.z * w + p1.z * u + p2.z * v
          );
        }
      }
    }
  }
  if (!occupied.size) return em;

  const verts = [];
  const faces = [];
  const faceUvs = [];
  const vMap = new Map();
  const getV = (ix, iy, iz) => {
    const k = key(ix, iy, iz);
    let idx = vMap.get(k);
    if (idx === undefined) {
      idx = verts.length;
      verts.push({ x: ix * size, y: iy * size, z: iz * size });
      vMap.set(k, idx);
    }
    return idx;
  };
  const dirs = [
    { d: [1, 0, 0], q: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]] },
    { d: [-1, 0, 0], q: [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]] },
    { d: [0, 1, 0], q: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]] },
    { d: [0, -1, 0], q: [[0, 0, 1], [0, 0, 0], [1, 0, 0], [1, 0, 1]] },
    { d: [0, 0, 1], q: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
    { d: [0, 0, -1], q: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
  ];

  for (const k of occupied) {
    if (faces.length * 2 > MAX_MODIFIER_TRIS) {
      warnings.push('Remallar detenido por límite seguro de triángulos.');
      break;
    }
    const [ix, iy, iz] = k.split(',').map(Number);
    for (let di = 0; di < 6; di++) {
      const { d, q } = dirs[di];
      if (occupied.has(key(ix + d[0], iy + d[1], iz + d[2]))) continue;
      faces.push(q.map(([ox, oy, oz]) => getV(ix + ox, iy + oy, iz + oz)));
      faceUvs.push([[0, 0], [1, 0], [1, 1], [0, 1]]);
    }
  }

  let out = new EditableMesh(verts, faces, faceUvs, [], null);
  const mode = p.mode || 'blocks';
  const sSteps = clamp(Math.round(Number(p.smoothSteps) || 0), 0, 8);
  const autoSmooth = mode === 'smooth' ? Math.max(2, sSteps) : mode === 'sharp' ? Math.max(1, sSteps) : sSteps;
  if (autoSmooth > 0) {
    out = applySmooth(out, {
      mode: 'corrective',
      factor: mode === 'sharp' ? 0.25 : 0.45,
      repeat: autoSmooth,
      axisX: true,
      axisY: true,
      axisZ: true,
    });
  }
  if (p.removeDisconnected) {
    out = removeDisconnectedShells(out);
  }
  out.autoSmoothCos = mode === 'sharp' ? Math.cos((35 * Math.PI) / 180) : (p.smoothShading === false ? 1 : null);
  return out;
}

function rotatePointAroundAxis(v, axis, cosA, sinA, shift) {
  const x = v.x, y = v.y, z = v.z;
  if (axis === 'x') return { x: x + shift, y: y * cosA - z * sinA, z: y * sinA + z * cosA };
  if (axis === 'z') return { x: x * cosA - y * sinA, y: x * sinA + y * cosA, z: z + shift };
  return { x: x * cosA + z * sinA, y: y + shift, z: -x * sinA + z * cosA };
}

function applyScrew(em, p, warnings, context) {
  const axisObj = resolveSceneObj('axisObject', p, context);
  const frame = axisObj ? getObjOffset(axisObj) : null;
  const srcEm = frame ? em.clone() : em;
  if (frame) shiftEmToFrame(srcEm, frame);
  const axis = p.axis === 'x' || p.axis === 'z' ? p.axis : 'y';
  const angleDeg = clamp(Number(p.angle ?? 360), 1, 360);
  const iterations = clamp(Math.round(Number(p.iterations) || 1), 1, 8);
  const rawSteps = clamp(Math.round(Number(p.steps) || 16), 3, 48);
  const screwOffset = Number(p.screwOffset) || 0;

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
  if (effSteps < totalSteps) warnings.push(`Pasos de Revolución limitados a ${effSteps} por seguridad móvil.`);

  const closedLoop = Math.abs(angleDeg * iterations - 360) < 0.01 && Math.abs(screwOffset) < 1e-5;
  const ringCount = closedLoop ? effSteps : effSteps + 1;
  const totalRad = ((angleDeg * Math.PI) / 180) * iterations;
  const totalShift = screwOffset * iterations;

  const origV = srcEm.verts.length;
  const verts = new Array(origV * ringCount);
  for (let s = 0; s < ringCount; s++) {
    const t = effSteps > 0 ? s / effSteps : 0;
    const rad = t * totalRad;
    const cosA = Math.cos(rad);
    const sinA = Math.sin(rad);
    const shift = t * totalShift;
    const base = s * origV;
    for (let i = 0; i < origV; i++) {
      verts[base + i] = rotatePointAroundAxis(srcEm.verts[i], axis, cosA, sinA, shift);
    }
  }

  const faces = [];
  const faceUvs = [];
  const flipN = Boolean(p.flipNormals);
  for (let s = 0; s < effSteps; s++) {
    const sNext = closedLoop ? (s + 1) % effSteps : s + 1;
    const b0 = s * origV;
    const b1 = sNext * origV;
    const u0 = p.stretchU ? s / effSteps : s * 0.25;
    const u1 = p.stretchU ? (s + 1) / effSteps : (s + 1) * 0.25;
    for (let ei = 0; ei < profileEdges.length; ei++) {
      const e = profileEdges[ei];
      const v0 = p.stretchV ? ei / profileEdges.length : ei * 0.25;
      const v1 = p.stretchV ? (ei + 1) / profileEdges.length : (ei + 1) * 0.25;
      if (flipN) {
        faces.push([b0 + e.a, b1 + e.a, b1 + e.b, b0 + e.b]);
        faceUvs.push([[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
      } else {
        faces.push([b0 + e.a, b0 + e.b, b1 + e.b, b1 + e.a]);
        faceUvs.push([[u0, v0], [u0, v1], [u1, v1], [u1, v0]]);
      }
    }
  }

  let out = compactUnusedVerts(verts, faces, faceUvs);
  if (p.merge) out = weldByDistance(out, Number(p.mergeDistance ?? 0.005));
  if (p.calcOrder && calcSignedVolume(out) < 0) flipAllFaceNormals(out);
  if (frame) shiftEmFromFrame(out, frame);
  return out;
}

function buildTubeStruts(em, { rx, ry, segments = 4, replaceOriginal = true, capEnds = false, crease = 0, offset = 0, useBoundary = true, smoothJunctions = false }, warnings, label) {
  const topo = em.getTopology();
  let edges = topo?.edges || [];
  if (!useBoundary) {
    const inner = edges.filter((e) => e.faces.length >= 2);
    if (inner.length) edges = inner;
  }
  if (!edges.length) return em;
  const segs = clamp(Math.round(segments), 3, 8);
  const baseTris = replaceOriginal ? 0 : estimateMeshTris(em);
  const strutTris = segs * 2 + (capEnds ? segs * 2 : 0);
  const maxEdges = Math.max(1, Math.floor((MAX_MODIFIER_TRIS - baseTris) / strutTris));
  const effEdges = Math.min(edges.length, maxEdges);
  if (effEdges < edges.length) warnings.push(`${label} limitado a ${effEdges}/${edges.length} aristas por seguridad móvil.`);

  const vn = Math.abs(offset) > 1e-5 ? computeSmoothVertexNormals(em) : null;
  const offDist = offset * Math.max(rx, ry);
  const srcVerts = vn
    ? em.verts.map((v, i) => ({ x: v.x + vn[i][0] * offDist, y: v.y + vn[i][1] * offDist, z: v.z + vn[i][2] * offDist }))
    : em.verts;

  const verts = replaceOriginal ? [] : em.verts.map((v) => ({ x: v.x, y: v.y, z: v.z }));
  const faces = replaceOriginal ? [] : em.faces.map((f) => f.slice());
  const faceUvs = replaceOriginal ? [] : em.faceUvs.map((u) => u.map((x) => [x[0], x[1]]));
  const creases = new Map();
  const deg = smoothJunctions ? new Uint16Array(em.verts.length) : null;

  for (let ei = 0; ei < effEdges; ei++) {
    const e = edges[ei];
    if (deg) { deg[e.a]++; deg[e.b]++; }
    const pA = srcVerts[e.a];
    const pB = srcVerts[e.b];
    const tx = pB.x - pA.x, ty = pB.y - pA.y, tz = pB.z - pA.z;
    const len = Math.hypot(tx, ty, tz);
    if (len < 1e-6) continue;
    const ux = tx / len, uy = ty / len, uz = tz / len;
    let refX = 0, refY = 1, refZ = 0;
    if (Math.abs(uy) > 0.9) { refX = 1; refY = 0; refZ = 0; }
    let bx = uy * refZ - uz * refY;
    let by = uz * refX - ux * refZ;
    let bz = ux * refY - uy * refX;
    const bl = Math.hypot(bx, by, bz) || 1;
    bx /= bl; by /= bl; bz /= bl;
    const cx = uy * bz - uz * by;
    const cy = uz * bx - ux * bz;
    const cz = ux * by - uy * bx;

    const baseIdx = verts.length;
    for (let k = 0; k < segs; k++) {
      const a = (k / segs) * Math.PI * 2 + Math.PI / segs;
      const ox = Math.cos(a) * rx, oy = Math.sin(a) * ry;
      verts.push({ x: pA.x + bx * ox + cx * oy, y: pA.y + by * ox + cy * oy, z: pA.z + bz * ox + cz * oy });
    }
    for (let k = 0; k < segs; k++) {
      const a = (k / segs) * Math.PI * 2 + Math.PI / segs;
      const ox = Math.cos(a) * rx, oy = Math.sin(a) * ry;
      verts.push({ x: pB.x + bx * ox + cx * oy, y: pB.y + by * ox + cy * oy, z: pB.z + bz * ox + cz * oy });
    }
    for (let k = 0; k < segs; k++) {
      const kn = (k + 1) % segs;
      faces.push([baseIdx + k, baseIdx + kn, baseIdx + segs + kn, baseIdx + segs + k]);
      faceUvs.push([[k / segs, 0], [(k + 1) / segs, 0], [(k + 1) / segs, 1], [k / segs, 1]]);
      if (crease > 0) {
        creases.set(edgeKey(baseIdx + k, baseIdx + segs + k), crease);
      }
    }
    if (capEnds && segs >= 3) {
      faces.push(Array.from({ length: segs }, (_, k) => baseIdx + segs - 1 - k));
      faceUvs.push(Array.from({ length: segs }, () => [0.5, 0.5]));
      faces.push(Array.from({ length: segs }, (_, k) => baseIdx + segs + k));
      faceUvs.push(Array.from({ length: segs }, () => [0.5, 0.5]));
    }
  }

  // Nodos de unión (octaedro compacto) en vértices con 3+ ramas para evitar huecos visibles en Skin
  if (deg && faces.length * 2 + 80 < MAX_MODIFIER_TRIS) {
    const rAvg = (rx + ry) * 0.52;
    for (let vi = 0; vi < deg.length; vi++) {
      if (deg[vi] < 3) continue;
      if (faces.length * 2 + 12 > MAX_MODIFIER_TRIS) break;
      const p = srcVerts[vi];
      const b = verts.length;
      verts.push(
        { x: p.x + rAvg, y: p.y, z: p.z },
        { x: p.x - rAvg, y: p.y, z: p.z },
        { x: p.x, y: p.y + rAvg, z: p.z },
        { x: p.x, y: p.y - rAvg, z: p.z },
        { x: p.x, y: p.y, z: p.z + rAvg },
        { x: p.x, y: p.y, z: p.z - rAvg }
      );
      const oct = [[0, 2, 4], [4, 2, 1], [1, 2, 5], [5, 2, 0], [4, 3, 0], [1, 3, 4], [5, 3, 1], [0, 3, 5]];
      for (const t of oct) {
        faces.push([b + t[0], b + t[1], b + t[2]]);
        faceUvs.push([[0, 0], [1, 0], [0.5, 1]]);
      }
    }
  }

  return new EditableMesh(verts, faces, faceUvs, [], creases);
}

function applyWireframe(em, p, warnings) {
  const half = clamp(Number(p.thickness ?? 0.035), 0.002, 1.0) * 0.5;
  const effHalf = p.evenThickness !== false ? half * 1.0 : half * 0.85;
  const out = buildTubeStruts(em, {
    rx: effHalf,
    ry: effHalf,
    segments: 4,
    replaceOriginal: p.replaceOriginal !== false,
    capEnds: false,
    crease: clamp(Number(p.creaseEdges) || 0, 0, 1),
    offset: clamp(Number(p.offset ?? 0), -1, 1),
    useBoundary: p.useBoundary !== false,
  }, warnings, 'Alambre');
  out.autoSmoothCos = em.autoSmoothCos;
  return out;
}

function applySkin(em, p, warnings) {
  const rx = clamp(Number(p.radiusX ?? 0.06), 0.005, 1.0);
  const ry = clamp(Number(p.radiusY ?? 0.06), 0.005, 1.0);
  const out = buildTubeStruts(em, {
    rx,
    ry,
    segments: clamp(Math.round(Number(p.segments) || 4), 4, 8),
    replaceOriginal: true,
    capEnds: p.capEnds !== false,
    crease: 0,
    smoothJunctions: p.smoothJunctions !== false,
  }, warnings, 'Piel');
  out.autoSmoothCos = p.smoothShading === false ? 1 : null;
  return out;
}

function applyEdgeSplit(em, p) {
  const useAngle = p.useEdgeAngle !== false;
  const useSharp = p.useSharpEdges !== false;
  if (useAngle) {
    const angleDeg = clamp(Number(p.splitAngle ?? 30), 0, 180);
    em.autoSmoothCos = Math.cos((angleDeg * Math.PI) / 180);
  } else if (useSharp) {
    em.autoSmoothCos = -2;
  } else {
    em.autoSmoothCos = null;
  }

  // División topológica real para exportar o modificar caras independientes
  if (p.splitTopology !== false && (useAngle || useSharp) && em.faces.length > 0 && em.faces.length * 4 < MAX_MODIFIER_TRIS) {
    const fNormals = useAngle ? computeFaceUnitNormals(em) : null;
    const cosLim = em.autoSmoothCos ?? -2;
    const topo = em.getTopology();
    const sharpSet = new Set();
    for (const e of topo.edges) {
      if (e.faces.length !== 2) continue;
      const isCrease = useSharp && em.getEdgeCrease(e.a, e.b) >= 0.25;
      const isAngle = useAngle && fNormals && (() => {
        const n0 = fNormals[e.faces[0]], n1 = fNormals[e.faces[1]];
        return n0[0] * n1[0] + n0[1] * n1[1] + n0[2] * n1[2] < cosLim;
      })();
      if (isCrease || isAngle) sharpSet.add(edgeKey(e.a, e.b));
    }
    if (sharpSet.size > 0 && sharpSet.size < topo.edges.length) {
      // Separar vértices únicamente en las caras que comparten aristas marcadas
      const newVerts = em.verts.map((v) => ({ x: v.x, y: v.y, z: v.z }));
      const newFaces = em.faces.map((f) => f.slice());
      const seenSharp = new Set();
      for (const e of topo.edges) {
        if (sharpSet.has(edgeKey(e.a, e.b))) { seenSharp.add(e.a); seenSharp.add(e.b); }
      }
      for (let fi = 0; fi < newFaces.length; fi++) {
        const f = newFaces[fi];
        for (let i = 0; i < f.length; i++) {
          const vi = f[i];
          if (!seenSharp.has(vi)) continue;
          const prev = f[(i - 1 + f.length) % f.length];
          const next = f[(i + 1) % f.length];
          if (sharpSet.has(edgeKey(vi, prev)) || sharpSet.has(edgeKey(vi, next))) {
            const v = em.verts[vi];
            f[i] = newVerts.length;
            newVerts.push({ x: v.x, y: v.y, z: v.z });
          }
        }
      }
      const out = new EditableMesh(newVerts, newFaces, em.faceUvs.map((u) => u.map((x) => x.slice())), [], em.creases);
      out.autoSmoothCos = em.autoSmoothCos;
      return out;
    }
  }
  return em;
}

function applyWeightedNormal(em, p) {
  if (p.keepSharp !== false) {
    const angleDeg = clamp(Number(p.angleLimit ?? 35), 0, 180);
    em.autoSmoothCos = Math.cos((angleDeg * Math.PI) / 180);
  } else {
    em.autoSmoothCos = null;
  }
  return em;
}

function applyTriangulate(em, p) {
  const minV = clamp(Math.round(Number(p.minVertices ?? 4)), 4, 12);
  const qm = p.quadMethod || p.method || 'short';
  const ngonMethod = p.ngonMethod || 'earClip';
  const faces = [];
  const faceUvs = [];
  for (let fi = 0; fi < em.faces.length; fi++) {
    const f = em.faces[fi];
    const u = em.faceUvs[fi] || f.map(() => [0, 0]);
    if (f.length < minV) {
      faces.push(f.slice());
      faceUvs.push(u.map((x) => [x[0], x[1]]));
      continue;
    }
    if (f.length === 4) {
      const p0 = em.verts[f[0]], p1 = em.verts[f[1]], p2 = em.verts[f[2]], p3 = em.verts[f[3]];
      const d02 = (p0.x - p2.x) ** 2 + (p0.y - p2.y) ** 2 + (p0.z - p2.z) ** 2;
      const d13 = (p1.x - p3.x) ** 2 + (p1.y - p3.y) ** 2 + (p1.z - p3.z) ** 2;
      const pick02 =
        qm === 'beauty'
          ? beautyPickQuadDiagonal(em.verts, f)
          : qm === 'long'
          ? d02 >= d13
          : qm === 'fixedAlt'
          ? false
          : qm === 'fixed'
          ? true
          : d02 <= d13;
      if (pick02) {
        faces.push([f[0], f[1], f[2]], [f[0], f[2], f[3]]);
        faceUvs.push([u[0].slice(), u[1].slice(), u[2].slice()], [u[0].slice(), u[2].slice(), u[3].slice()]);
      } else {
        faces.push([f[1], f[2], f[3]], [f[1], f[3], f[0]]);
        faceUvs.push([u[1].slice(), u[2].slice(), u[3].slice()], [u[1].slice(), u[3].slice(), u[0].slice()]);
      }
      continue;
    }
    if (ngonMethod === 'earClip' || ngonMethod === 'beauty') {
      const ec = triangulatePolygonEarClip(em.verts, f, u);
      for (let ti = 0; ti < ec.faces.length; ti++) {
        faces.push(ec.faces[ti]);
        faceUvs.push(ec.uvs[ti]);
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

function applySimpleSubdivide(em, levels, maxFaces) {
  let cur = em;
  for (let lv = 0; lv < levels; lv++) {
    if (cur.faces.length * 4 > maxFaces) break;
    const verts = cur.verts.map((v) => ({ x: v.x, y: v.y, z: v.z }));
    const faces = [];
    const faceUvs = [];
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
      let cx = 0, cy = 0, cz = 0, cu = 0, cv = 0;
      for (let i = 0; i < n; i++) {
        const v = cur.verts[f[i]];
        cx += v.x; cy += v.y; cz += v.z;
        cu += (u[i]?.[0] || 0); cv += (u[i]?.[1] || 0);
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
    cur = new EditableMesh(verts, faces, faceUvs, [], null);
    cur.autoSmoothCos = em.autoSmoothCos;
  }
  return cur;
}

// ---------- DEFORM ----------

function applySimpleDeform(em, p, context) {
  const originObj = resolveSceneObj('originObject', p, context);
  const frame = originObj ? getObjOffset(originObj) : null;
  if (frame) shiftEmToFrame(em, frame);
  const mode = p.mode || 'twist';
  const axis = p.axis === 'x' || p.axis === 'z' ? p.axis : 'y';
  const bb = getBounds(em);
  const minC = getCoord(bb.min, axis);
  const maxC = getCoord(bb.max, axis);
  const span = Math.max(1e-5, maxC - minC);
  const limMin = clamp(Number(p.limitMin ?? 0), 0, 1);
  const limMax = clamp(Number(p.limitMax ?? 1), limMin, 1);
  const lo = minC + span * Math.min(limMin, limMax);
  const hi = minC + span * Math.max(limMin, limMax);
  const mid = (lo + hi) * 0.5;
  const activeSpan = Math.max(1e-5, hi - lo);
  const angleRad = ((Number(p.angle ?? 90)) * Math.PI) / 180;
  const factor = Number(p.factor ?? 0.5);
  const lockX = Boolean(p.lockX), lockY = Boolean(p.lockY), lockZ = Boolean(p.lockZ);

  for (let i = 0; i < em.verts.length; i++) {
    const v = em.verts[i];
    const ox = v.x, oy = v.y, oz = v.z;
    let u, w, h;
    if (axis === 'x') { h = v.x; u = v.y; w = v.z; }
    else if (axis === 'z') { h = v.z; u = v.x; w = v.y; }
    else { h = v.y; u = v.x; w = v.z; }

    const hClamped = clamp(h, lo, hi);
    const t = (hClamped - mid) / (activeSpan * 0.5);

    if (mode === 'twist') {
      const ang = t * (angleRad * 0.5);
      const c = Math.cos(ang), s = Math.sin(ang);
      const nu = u * c - w * s, nw = u * s + w * c;
      u = nu; w = nw;
    } else if (mode === 'bend') {
      if (Math.abs(angleRad) > 1e-4) {
        const k = angleRad / activeSpan;
        const theta = (hClamped - mid) * k;
        const rad = 1 / k - u;
        const extra = h - hClamped;
        const s = Math.sin(theta), c = Math.cos(theta);
        u = 1 / k - rad * c + extra * s;
        h = mid + rad * s + extra * c;
      }
    } else if (mode === 'taper') {
      const sc = Math.max(0.01, 1 + t * factor);
      u *= sc; w *= sc;
    } else if (mode === 'stretch') {
      const sAxis = Math.max(0.05, 1 + factor);
      const inv = 1 / Math.sqrt(sAxis);
      const extra = h - hClamped;
      h = mid + (hClamped - mid) * sAxis + extra;
      const perp = 1 + (inv - 1) * (1 - Math.abs(t) * 0.25);
      u *= perp; w *= perp;
    }

    let nx, ny, nz;
    if (axis === 'x') { nx = h; ny = u; nz = w; }
    else if (axis === 'z') { nz = h; nx = u; ny = w; }
    else { ny = h; nx = u; nz = w; }
    v.x = lockX ? ox : nx;
    v.y = lockY ? oy : ny;
    v.z = lockZ ? oz : nz;
  }
  if (frame) shiftEmFromFrame(em, frame);
  em.invalidateTopology();
  return em;
}

function applyDisplace(em, p) {
  const strength = Number(p.strength ?? 0.14);
  if (Math.abs(strength) < 1e-6 || !em.verts.length) return em;
  const pattern = p.pattern || 'noise';
  const direction = p.direction || 'normal';
  const scale = clamp(Number(p.scale ?? 2.2), 0.1, 20);
  const midlevel = Number(p.midlevel ?? 0.5);
  const seed = Math.round(Number(p.seed ?? 1));
  const octaves = clamp(Math.round(Number(p.octaves ?? 3)), 1, 5);
  const offX = Number(p.offsetX) || 0;
  const offY = Number(p.offsetY) || 0;
  const offZ = Number(p.offsetZ) || 0;
  const vn = direction === 'normal' || direction === 'rgb' ? computeSmoothVertexNormals(em) : null;

  const sampleAt = (sx, sy, sz, sd) => {
    if (pattern === 'clouds') return fbmNoise3D(sx, sy, sz, sd, octaves);
    if (pattern === 'marble') {
      const f = fbmNoise3D(sx, sy, sz, sd, octaves);
      return 0.5 + 0.5 * Math.sin((sx + sy * 0.5 + f * 4.5) * 2.1);
    }
    if (pattern === 'voronoi') return voronoiNoise3D(sx, sy, sz, sd);
    if (pattern === 'wave') return 0.5 + 0.5 * Math.sin(sx + sy * 0.7 + sd);
    if (pattern === 'radial') return 0.5 + 0.5 * Math.cos(Math.hypot(sx, sy, sz) * 2.5 + sd);
    return valueNoise3D(sx, sy, sz, sd);
  };

  for (let i = 0; i < em.verts.length; i++) {
    const v = em.verts[i];
    const sx = (v.x + offX) * scale;
    const sy = (v.y + offY) * scale;
    const sz = (v.z + offZ) * scale;
    if (direction === 'rgb') {
      v.x += (sampleAt(sx, sy, sz, seed) - midlevel) * strength;
      v.y += (sampleAt(sx, sy, sz, seed + 19) - midlevel) * strength;
      v.z += (sampleAt(sx, sy, sz, seed + 43) - midlevel) * strength;
    } else {
      const disp = (sampleAt(sx, sy, sz, seed) - midlevel) * strength;
      if (direction === 'x') v.x += disp;
      else if (direction === 'y') v.y += disp;
      else if (direction === 'z') v.z += disp;
      else {
        const n = vn[i];
        v.x += n[0] * disp;
        v.y += n[1] * disp;
        v.z += n[2] * disp;
      }
    }
  }
  em.invalidateTopology();
  return em;
}

function applySmooth(em, p) {
  const factor = clamp(Number(p.factor ?? 0.5), 0, 1);
  const repeat = clamp(Math.round(Number(p.repeat ?? 2)), 1, 20);
  const useX = p.axisX !== false;
  const useY = p.axisY !== false;
  const useZ = p.axisZ !== false;
  if (factor <= 1e-5 || (!useX && !useY && !useZ) || !em.verts.length) return em;

  const topo = em.getTopology();
  const nbrs = Array.from({ length: em.verts.length }, () => []);
  for (let ei = 0; ei < topo.edges.length; ei++) {
    const e = topo.edges[ei];
    nbrs[e.a].push(e.b);
    nbrs[e.b].push(e.a);
  }

  const next = new Array(em.verts.length);
  const stepSmooth = (lambda) => {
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
        ax += nb.x; ay += nb.y; az += nb.z;
      }
      const inv = 1 / list.length;
      ax *= inv; ay *= inv; az *= inv;
      next[i] = {
        x: useX ? v.x + (ax - v.x) * lambda : v.x,
        y: useY ? v.y + (ay - v.y) * lambda : v.y,
        z: useZ ? v.z + (az - v.z) * lambda : v.z,
      };
    }
    for (let i = 0; i < em.verts.length; i++) {
      em.verts[i].x = next[i].x;
      em.verts[i].y = next[i].y;
      em.verts[i].z = next[i].z;
    }
  };

  if (p.mode === 'corrective') {
    const mu = -factor * 1.06;
    for (let it = 0; it < repeat; it++) {
      stepSmooth(factor);
      stepSmooth(mu);
    }
  } else {
    for (let it = 0; it < repeat; it++) stepSmooth(factor);
  }
  em.invalidateTopology();
  return em;
}

function applyWave(em, p, context) {
  const height = Number(p.height ?? 0.15);
  if (Math.abs(height) < 1e-6 || !em.verts.length) return em;
  const width = Math.max(0.05, Number(p.width ?? 0.85));
  const narrowness = Math.max(0.1, Number(p.narrowness ?? 1.5));
  const basePhase = Number(p.phase ?? 0);
  const time = Number.isFinite(context?.time) ? context.time : 0;
  const useTime = Boolean(p.useTimeline);
  const speed = Number(p.speed ?? 1.5);
  const lifetime = Math.max(0, Number(p.lifetime ?? 0));
  const damping = Math.max(0, Number(p.damping ?? 0));
  let lifeEnv = 1;
  if (useTime && lifetime > 0) {
    if (time > lifetime) lifeEnv = damping > 0 ? Math.exp(-damping * (time - lifetime)) : 0;
  }
  if (lifeEnv < 1e-4) return em;
  const phase = basePhase + (useTime ? time * speed : 0);
  const direction = p.direction || 'radial';
  const startX = Number(p.startX) || 0;
  const startZ = Number(p.startZ) || 0;
  const falloff = clamp(Number(p.falloff ?? 1), 0, 5);
  const motionX = p.motionX !== false;
  const motionY = p.motionY !== false;
  const cyclic = p.cyclic !== false;

  for (let i = 0; i < em.verts.length; i++) {
    const v = em.verts[i];
    const rx = v.x - startX;
    const rz = v.z - startZ;
    const dist =
      direction === 'x'
        ? Math.abs(rx)
        : direction === 'z'
        ? Math.abs(rz)
        : Math.hypot(rx, rz);
    const wavePos = (dist / width) * Math.PI * 2 - phase;
    if (!cyclic && Math.abs(wavePos) > Math.PI * 2) continue;
    const env = (falloff > 0.01 ? Math.exp(-Math.pow(dist / (width * narrowness * (3 / falloff)), 2)) : 1) * lifeEnv;
    const w = Math.cos(wavePos) * height * env;
    if (motionY) v.y += w;
    if (motionX) {
      if (motionY) v.x += Math.sin(wavePos) * height * 0.35 * env;
      else v.x += w;
    }
  }
  em.invalidateTopology();
  return em;
}

function applyCast(em, p, context) {
  const factor = Number(p.factor ?? 0.75);
  if (Math.abs(factor) < 1e-6 || !em.verts.length) return em;
  const shape = p.shape || 'sphere';
  const axis = p.axis === 'x' || p.axis === 'z' ? p.axis : 'y';
  const useX = p.useX !== false;
  const useY = p.useY !== false;
  const useZ = p.useZ !== false;
  const bb = getBounds(em);
  const reqR = Number(p.radius) || 0;
  const radius = reqR > 1e-4 ? reqR : Math.max(0.1, bb.radius * 0.85);
  const size = p.useFromRadius !== false ? radius : (Number(p.size) > 1e-4 ? Number(p.size) : radius);
  const ctrlObj = resolveSceneObj('controlObject', p, context);
  const center = ctrlObj?.position
    ? { x: Number(ctrlObj.position.x) || 0, y: Number(ctrlObj.position.y) || 0, z: Number(ctrlObj.position.z) || 0 }
    : bb.center;

  for (let i = 0; i < em.verts.length; i++) {
    const v = em.verts[i];
    const dx = v.x - center.x, dy = v.y - center.y, dz = v.z - center.z;
    let tx = dx, ty = dy, tz = dz;
    if (shape === 'sphere') {
      const len = Math.hypot(dx, dy, dz);
      if (len > 1e-6) { const s = size / len; tx = dx * s; ty = dy * s; tz = dz * s; }
    } else if (shape === 'cylinder') {
      if (axis === 'x') {
        const len = Math.hypot(dy, dz);
        if (len > 1e-6) { const s = size / len; ty = dy * s; tz = dz * s; }
      } else if (axis === 'z') {
        const len = Math.hypot(dx, dy);
        if (len > 1e-6) { const s = size / len; tx = dx * s; ty = dy * s; }
      } else {
        const len = Math.hypot(dx, dz);
        if (len > 1e-6) { const s = size / len; tx = dx * s; tz = dz * s; }
      }
    } else {
      const m = Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz));
      if (m > 1e-6) { const s = size / m; tx = dx * s; ty = dy * s; tz = dz * s; }
    }
    if (useX) v.x = center.x + dx + (tx - dx) * factor;
    if (useY) v.y = center.y + dy + (ty - dy) * factor;
    if (useZ) v.z = center.z + dz + (tz - dz) * factor;
  }
  em.invalidateTopology();
  return em;
}

function applyLattice(em, p) {
  const strength = Number(p.strength ?? 1);
  if (Math.abs(strength) < 1e-5 || !em.verts.length) return em;
  const bb = getBounds(em);
  const sy = Math.max(1e-5, bb.size.y);
  const { center } = bb;
  const topSX = Number(p.topScaleX ?? 1);
  const topSZ = Number(p.topScaleZ ?? 1);
  const botSX = Number(p.bottomScaleX ?? 1);
  const botSZ = Number(p.bottomScaleZ ?? 1);
  const shearX = Number(p.shearX ?? 0);
  const shearZ = Number(p.shearZ ?? 0);
  const bulge = Number(p.bulge ?? 0);

  for (let i = 0; i < em.verts.length; i++) {
    const v = em.verts[i];
    const t = clamp((v.y - bb.min.y) / sy, 0, 1); // 0 bottom .. 1 top
    const bEnv = Math.sin(t * Math.PI);
    const sx = botSX + (topSX - botSX) * t + bulge * bEnv;
    const sz = botSZ + (topSZ - botSZ) * t + bulge * bEnv;
    const nx = center.x + (v.x - center.x) * sx + shearX * (t - 0.5) * sy;
    const nz = center.z + (v.z - center.z) * sz + shearZ * (t - 0.5) * sy;
    v.x = v.x + (nx - v.x) * strength;
    v.z = v.z + (nz - v.z) * strength;
  }
  em.invalidateTopology();
  return em;
}

function applyShrinkwrap(em, p, context) {
  const factor = clamp(Number(p.factor ?? 1), 0, 1);
  if (factor <= 1e-5 || !em.verts.length) return em;
  const targetObj = resolveSceneObj('targetObject', p, context);
  if (targetObj?.geometry) {
    return projectToMeshSurface(em, targetObj, p);
  }
  const shape = p.targetShape || 'sphere';
  const radius = Math.max(0.05, Number(p.radius ?? 1.0));
  const offset = Number(p.offset ?? 0);
  const axis = p.axis === 'x' || p.axis === 'z' ? p.axis : 'y';
  const r = Math.max(0.01, radius + offset);

  for (let i = 0; i < em.verts.length; i++) {
    const v = em.verts[i];
    let tx = v.x, ty = v.y, tz = v.z;
    if (shape === 'sphere') {
      const len = Math.hypot(v.x, v.y, v.z);
      if (len > 1e-6) { const s = r / len; tx = v.x * s; ty = v.y * s; tz = v.z * s; }
    } else if (shape === 'cylinder') {
      if (axis === 'x') {
        const len = Math.hypot(v.y, v.z);
        if (len > 1e-6) { const s = r / len; ty = v.y * s; tz = v.z * s; }
      } else if (axis === 'z') {
        const len = Math.hypot(v.x, v.y);
        if (len > 1e-6) { const s = r / len; tx = v.x * s; ty = v.y * s; }
      } else {
        const len = Math.hypot(v.x, v.z);
        if (len > 1e-6) { const s = r / len; tx = v.x * s; tz = v.z * s; }
      }
    } else if (shape === 'box') {
      const m = Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z));
      if (m > 1e-6) { const s = r / m; tx = v.x * s; ty = v.y * s; tz = v.z * s; }
    } else if (shape === 'plane') {
      if (axis === 'x') tx = offset;
      else if (axis === 'z') tz = offset;
      else ty = offset;
    }
    v.x += (tx - v.x) * factor;
    v.y += (ty - v.y) * factor;
    v.z += (tz - v.z) * factor;
  }
  em.invalidateTopology();
  return em;
}

// ---------- STACK API ----------

export function createModifier(type, overrides = {}) {
  const def = MODIFIER_DEFS[type];
  if (!def) throw new Error(`Modificador desconocido: ${type}`);
  const { id, name, enabled, renderEnabled, showInEdit, showOnCage, collapsed, ...paramOverrides } = overrides || {};
  return {
    id: typeof id === 'string' && id ? id : nextModifierId(type),
    type: def.type,
    name: typeof name === 'string' && name.trim() ? name.trim() : def.label,
    enabled: enabled !== false,
    renderEnabled: renderEnabled !== false,
    showInEdit: showInEdit !== false,
    showOnCage: Boolean(showOnCage),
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
    renderEnabled: m.renderEnabled !== false,
    showInEdit: m.showInEdit !== false,
    showOnCage: Boolean(m.showOnCage),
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
    renderEnabled: m.renderEnabled !== false,
    showInEdit: m.showInEdit !== false,
    showOnCage: Boolean(m.showOnCage),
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
        renderEnabled: item.renderEnabled !== false,
        showInEdit: item.showInEdit !== false,
        showOnCage: Boolean(item.showOnCage),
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
    list.map((m) => [m.id, m.type, m.name, m.enabled !== false, m.renderEnabled !== false, m.params || {}])
  );
}

export function hasAnimatedModifiers(modifiers) {
  if (!Array.isArray(modifiers)) return false;
  return modifiers.some(
    (m) =>
      m &&
      m.enabled !== false &&
      (m.type === 'wave' || m.type === 'build') &&
      Boolean(m.params?.useTimeline)
  );
}

/**
 * Evalúa la pila completa de modificadores de forma pura y registra estadísticas por paso.
 */
export function evaluateModifierStack(
  baseMesh,
  modifiers = [],
  { upToIndex = -1, flatShadingDefault = false, isRender = false, isEditMode = false, time = 0, resolveObject = null, hostObject = null } = {}
) {
  const warnings = [];
  const context = { time, resolveObject, isRender, isEditMode, hostObject };
  let current = baseMesh.clone();
  let flatShading = Boolean(flatShadingDefault);
  let weightedNormalParams = null;
  const limit = upToIndex >= 0 ? Math.min(modifiers.length - 1, upToIndex) : modifiers.length - 1;

  for (let i = 0; i <= limit; i++) {
    const mod = modifiers[i];
    if (!mod) continue;
    const isActive = isEditMode
      ? mod.enabled !== false && mod.showInEdit !== false
      : isRender
      ? mod.renderEnabled !== false
      : mod.enabled !== false;
    mod._warning = '';
    if (!isActive) {
      mod._stats = { tris: estimateMeshTris(current), verts: current.verts.length };
      continue;
    }
    const p = mod.params || {};
    const warnBefore = warnings.length;

    switch (mod.type) {
      case 'weightedNormal':
        current = applyWeightedNormal(current, p);
        weightedNormalParams = { ...p };
        break;
      case 'subsurf':
      case 'multires': {
        const rawLv = isRender ? (p.renderLevel ?? p.level ?? 1) : (p.level ?? 1);
        const level = clamp(Math.round(Number(rawLv)), 0, 3);
        const smoothness = clamp(Number(p.smoothness ?? 1), 0, 1);
        if (level > 0) {
          if (p.algorithm === 'simple') {
            current = applySimpleSubdivide(current, level, MAX_SUBSURF_FACES);
          } else {
            if (p.useCreases === false && current.creases?.size) current.creases.clear();
            if (p.boundarySmooth === 'keepCorners') markBoundaryCorners(current);
            current = catmullClark(current, level, MAX_SUBSURF_FACES, smoothness);
          }
        }
        flatShading = p.smoothShading === false;
        break;
      }
      case 'boolean':
        current = applyBooleanOp(current, p, context, warnings);
        break;
      case 'build':
        current = applyBuildOp(current, p, context);
        break;
      case 'mask':
        current = applyMaskOp(current, p);
        break;
      case 'mirror':
        current = applyMirror(current, p, warnings, context);
        break;
      case 'solidify':
        current = applySolidify(current, p, warnings);
        break;
      case 'array':
        current = applyArray(current, p, warnings, context);
        break;
      case 'bevel':
        current = applyBevel(current, p, warnings);
        break;
      case 'decimate':
        current = applyDecimate(current, p);
        break;
      case 'remesh':
        current = applyRemeshBlocks(current, p, warnings);
        if (p.smoothShading === false) flatShading = true;
        break;
      case 'screw':
        current = applyScrew(current, p, warnings, context);
        if (p.smoothShading === false) flatShading = true;
        break;
      case 'skin':
        current = applySkin(current, p, warnings);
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
        current = applySimpleDeform(current, p, context);
        break;
      case 'displace':
        current = applyDisplace(current, p);
        break;
      case 'lattice':
        current = applyLattice(current, p);
        break;
      case 'shrinkwrap':
        current = applyShrinkwrap(current, p, context);
        break;
      case 'smooth':
        current = applySmooth(current, p);
        break;
      case 'wave':
        current = applyWave(current, p, context);
        break;
      case 'cast':
        current = applyCast(current, p, context);
        break;
      default:
        break;
    }

    if (warnings.length > warnBefore) {
      mod._warning = warnings[warnings.length - 1];
    }
    mod._stats = { tris: estimateMeshTris(current), verts: current.verts.length };
  }

  return {
    mesh: current,
    flatShading,
    warnings,
    weightedNormalParams,
    triangleCount: estimateMeshTris(current),
    vertexCount: current.verts.length,
  };
}
