import {
  Mesh,
  Object3D,
  Geometry,
  PerspectiveCamera,
  StandardMaterial,
  BasicMaterial,
  DirectionalLight,
  PointLight,
  SphereGeometry,
  PlaneGeometry,
  Vec3,
} from '../../../made3d.module.js';
import { TextGeometry } from '../../../src/modules/text.js';
import {
  AnimationClip,
  VectorKeyframeTrack,
  QuaternionKeyframeTrack,
  NumberKeyframeTrack,
} from '../../../src/modules/animation.js';

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp01((x - edge0) / Math.max(1e-6, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function mulberry32(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

function evalVec3Track(specs, key, tSec) {
  const n = specs.length;
  if (n === 0) return [0, 0, 0];
  if (n === 1 || tSec <= specs[0].t) return specs[0][key].slice();
  if (tSec >= specs[n - 1].t) return specs[n - 1][key].slice();
  let seg = 0;
  for (let i = 0; i < n - 1; i++) {
    if (tSec >= specs[i].t && tSec <= specs[i + 1].t) {
      seg = i;
      break;
    }
  }
  const s1 = specs[seg];
  const s2 = specs[seg + 1];
  const dt = Math.max(1e-5, s2.t - s1.t);
  const u = clamp01((tSec - s1.t) / dt);
  const p1 = s1[key];
  const p2 = s2[key];

  // If this segment explicitly holds the camera steady, interpolate linearly with zero overshoot
  const distSq =
    (p2[0] - p1[0]) * (p2[0] - p1[0]) +
    (p2[1] - p1[1]) * (p2[1] - p1[1]) +
    (p2[2] - p1[2]) * (p2[2] - p1[2]);
  if (s1.hold && s2.hold) {
    return [
      lerp(p1[0], p2[0], u),
      lerp(p1[1], p2[1], u),
      lerp(p1[2], p2[2], u),
    ];
  }

  // Non-uniform C1 cubic Hermite tangents scaled by segment duration eliminate speed surges
  const s0 = seg > 0 ? specs[seg - 1] : null;
  const s3 = seg + 2 < n ? specs[seg + 2] : null;
  const h00 = 2 * u * u * u - 3 * u * u + 1;
  const h10 = u * u * u - 2 * u * u + u;
  const h01 = -2 * u * u * u + 3 * u * u;
  const h11 = u * u * u - u * u;

  const computeTangent = (prev, curr, next, idx) => {
    if (curr.hold && ((prev && prev.hold) || (next && next.hold))) return 0;
    if (!prev && !next) return 0;
    if (!prev) return ((next[key][idx] - curr[key][idx]) / Math.max(1e-5, next.t - curr.t)) * 0.5;
    if (!next) return ((curr[key][idx] - prev[key][idx]) / Math.max(1e-5, curr.t - prev.t)) * 0.5;
    return (next[key][idx] - prev[key][idx]) / Math.max(1e-5, next.t - prev.t);
  };

  const out = [0, 0, 0];
  for (let c = 0; c < 3; c++) {
    const m1 = computeTangent(s0, s1, s2, c) * dt;
    const m2 = computeTangent(s1, s2, s3, c) * dt;
    out[c] = h00 * p1[c] + h10 * m1 + h01 * p2[c] + h11 * m2;
  }
  if (distSq < 1e-6) return p1.slice();
  return out;
}

function evalScalarTrack(specs, key, tSec) {
  const n = specs.length;
  if (tSec <= specs[0].t) return specs[0][key];
  if (tSec >= specs[n - 1].t) return specs[n - 1][key];
  let seg = 0;
  for (let i = 0; i < n - 1; i++) {
    if (tSec >= specs[i].t && tSec <= specs[i + 1].t) {
      seg = i;
      break;
    }
  }
  const s1 = specs[seg];
  const s2 = specs[seg + 1];
  const u = smoothstep(s1.t, s2.t, tSec);
  return lerp(s1[key], s2[key], u);
}

// ============================================================
// BRAND-NEW S-CURVE ALPINE LABYRINTH (640 × 700)
// 3 towering blocking monoliths force dramatic curved detours;
// each turn opens into a wide carved basin revealing one 3D title.
// ============================================================

export function buildCinematicAnchors() {
  return {
    // Open Basin 1 (end of Turn 1 around Monolith A)
    audacityBase: new Vec3(14, 17.5, 42),
    // Open Basin 2 (end of Turn 2 around Monolith B)
    prideBase: new Vec3(-16, 18.5, -62),
    // Grand Sanctuary Basin (end of Turn 3 around Monolith C — hidden until the final turn!)
    brand: new Vec3(0, 20.5, -206),
    version: new Vec3(0, 14.8, -206),
    moonPos: new Vec3(0, 56, -330),
    passX: 0,
    // Blocking monolith coordinates placed on the chords between turns
    monoliths: [
      { name: 'Pico del Umbral', x: -16, z: 98, rx: 24, rz: 24, h: 60 },
      { name: 'Muralla Central', x: 18, z: -8, rx: 28, rz: 25, h: 68 },
      { name: 'Aguja del Santuario', x: -14, z: -120, rx: 26, rz: 24, h: 66 },
    ],
  };
}

export function buildCinematicShotSpecs(anchors = buildCinematicAnchors()) {
  // Smooth continuous flight path strictly curving around all 3 blocking mountains
  // (No hard floor clamping needed — the terrain is mathematically carved below!)
  return [
    // Approach toward Monolith A (sweeping from center-left around its RIGHT flank)
    { t: 0.0,  pos: [-6, 15.5, 168],    target: [-8, 17.5, 108],    fov: 52 },
    { t: 3.0,  pos: [38, 17.5, 128],    target: [34, 17.0, 74],     fov: 52 },
    { t: 5.8,  pos: [46, 18.2, 82],     target: [18, 17.4, 42],     fov: 53 },
    // Exit Turn 1 -> Clear open view of Basin 1 & "Audacity presenta"
    { t: 8.2,  pos: [22, 17.8, 72],     target: [14, 17.5, 42],     fov: 52 },
    { t: 10.6, pos: [-8, 18.5, 58],     target: [-40, 18.0, 4],     fov: 53 },
    // Curve LEFT around Monolith B ("Muralla Central" blocks the direct view!)
    { t: 13.0, pos: [-60, 20.0, 8],     target: [-34, 18.8, -50],   fov: 53 },
    // Exit Turn 2 -> Clear open view of Basin 2 & "Con total orgullo"
    { t: 15.4, pos: [-38, 19.2, -30],   target: [-16, 18.5, -62],   fov: 52 },
    { t: 17.8, pos: [6, 19.8, -68],     target: [50, 19.0, -118],   fov: 53 },
    // Curve RIGHT around Monolith C ("Aguja del Santuario" hides Made3dStudio until now!)
    { t: 20.2, pos: [54, 21.0, -118],   target: [18, 19.6, -182],   fov: 52 },
    // Final reveal -> Grand Sanctuary straight ahead: moon, twin peaks & Made3dStudio BETA 0.2.6
    { t: 22.8, pos: [6, 19.3, -158],    target: [0, 18.5, -206],    fov: 50 },
    { t: 25.0, pos: [0, 19.0, -162],    target: [0, 18.5, -206],    fov: 48.5, hold: true },
    // Dramatic hold -> smooth push-in zoom -> blackout
    { t: 27.4, pos: [0, 19.0, -162],    target: [0, 18.5, -206],    fov: 48.0, hold: true },
    { t: 30.0, pos: [0, 19.2, -188],    target: [0, 18.5, -206],    fov: 23 },
  ];
}

// Pre-sampled dense corridor polyline used to carve the guaranteed water/air canyon
let _cachedCorridor = null;
function getCorridorSamples() {
  if (_cachedCorridor) return _cachedCorridor;
  const specs = buildCinematicShotSpecs();
  const pts = [];
  const count = 140;
  for (let i = 0; i <= count; i++) {
    const t = (i / count) * 30.0;
    const p = evalVec3Track(specs, 'pos', t);
    pts.push([p[0], p[2]]);
  }
  _cachedCorridor = pts;
  return pts;
}

// Open circular basins carved around each 3D text so letters never touch a single vertex
const _BASINS = [
  { x: 14, z: 42, r: 34 },   // Basin 1: "Audacity presenta"
  { x: -16, z: -62, r: 36 }, // Basin 2: "Con total orgullo"
  { x: 0, z: -206, r: 58 },  // Grand Sanctuary: "Made3dStudio BETA 0.2.6"
  { x: 0, z: -242, r: 46 },  // Behind finale so moonlit pass stays wide open
  { x: -6, z: 168, r: 36 },  // Opening lake bay
];

const _ANCHORS_CACHE = buildCinematicAnchors();

function minDistToCorridor(x, z) {
  const pts = getCorridorSamples();
  let bestSq = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const dx = x - pts[i][0];
    const dz = z - pts[i][1];
    const d2 = dx * dx + dz * dz;
    if (d2 < bestSq) bestSq = d2;
  }
  return Math.sqrt(bestSq);
}

export function sampleCinematicRiverCenterX(z) {
  // Approximate valley spine for compatibility helpers
  return Math.sin((z + 100) * 0.022) * 34;
}

export function sampleCinematicLakeHalfWidth() {
  return 24.0;
}

export function sampleCinematicTerrainHeight(x, z) {
  const dCorr = minDistToCorridor(x, z);

  // Compute clear mask (0 = deep open lake basin, 1 = full rising mountain terrain)
  let openMask = smoothstep(18, 44, dCorr);
  for (let i = 0; i < _BASINS.length; i++) {
    const b = _BASINS[i];
    const d = Math.hypot(x - b.x, z - b.z);
    const bm = smoothstep(b.r * 0.62, b.r * 1.18, d);
    if (bm < openMask) openMask = bm;
  }

  // Organic multi-octave alpine ridge noise
  const n1 = Math.sin(x * 0.028 + z * 0.021) * Math.cos(x * 0.019 - z * 0.026);
  const n2 = 1 - Math.abs(Math.sin(x * 0.052 - z * 0.041 + 0.9));
  const n3 = 1 - Math.abs(Math.sin(x * 0.11 + z * 0.092 - 0.4));
  const ridge = Math.pow(Math.max(0, n2 * 0.66 + n3 * 0.34), 1.32);

  // Outer perimeter mountain ranges closing off the entire 640×700 world
  const edgeX = smoothstep(105, 275, Math.abs(x));
  const edgeZBack = smoothstep(-255, -355, z);
  const edgeZFront = smoothstep(195, 285, z);
  const perimeter = Math.max(edgeX, edgeZBack, edgeZFront);

  // Carve the sky gap between the twin finale peaks behind Made3dStudio so the moon shines cleanly
  const moonGap = 1 - Math.exp(-Math.pow(x / 46, 2)) * 0.85 * smoothstep(-215, -280, z);

  // Iconic twin snowy peaks framing the grand sanctuary
  const twinL = Math.exp(-(Math.pow((x + 68) / 30, 2) + Math.pow((z + 240) / 32, 2))) * 74;
  const twinR = Math.exp(-(Math.pow((x - 68) / 30, 2) + Math.pow((z + 242) / 32, 2))) * 76;

  // The 3 deliberate blocking monolith mountains inside the S-curve bends!
  let monolithH = 0;
  for (let i = 0; i < _ANCHORS_CACHE.monoliths.length; i++) {
    const m = _ANCHORS_CACHE.monoliths[i];
    const g = Math.exp(-(Math.pow((x - m.x) / m.rx, 2) + Math.pow((z - m.z) / m.rz, 2)));
    const crag = g * m.h * (0.86 + ridge * 0.28);
    if (crag > monolithH) monolithH = crag;
  }

  // Softly mask monoliths near the carved camera corridor so the camera smoothly skirts their cliffs
  const monolithSafe = smoothstep(19, 34, dCorr);
  const baseMountain =
    openMask * (12 + ridge * 28 + n1 * 4.5 + perimeter * (38 + ridge * 34)) * moonGap;

  return -2.8 + baseMountain + monolithSafe * (monolithH + (twinL + twinR) * openMask);
}

export function sampleMaxTerrainInRadius(x, z, radius = 6.0) {
  let maxY = sampleCinematicTerrainHeight(x, z);
  const dirs = 8;
  for (let i = 0; i < dirs; i++) {
    const a = (i / dirs) * Math.PI * 2;
    const h = sampleCinematicTerrainHeight(x + Math.cos(a) * radius, z + Math.sin(a) * radius);
    if (h > maxY) maxY = h;
  }
  return maxY;
}

export function orientTextToward(mesh, eyePos) {
  // TextGeometry front faces point toward +Z, while lookAt aligns -Z toward the target.
  const p = mesh.position;
  mesh.lookAt(p.x * 2 - eyePos.x, p.y * 2 - eyePos.y, p.z * 2 - eyePos.z);
  mesh.updateMatrixWorld?.(true);
}

/**
 * Pure, kink-free spline evaluation (zero hard runtime clamping = zero jumps!).
 */
export function evaluateCinematicCameraPose(specs, tSec) {
  const pos = evalVec3Track(specs, 'pos', tSec);
  const target = evalVec3Track(specs, 'target', tSec);
  const fov = evalScalarTrack(specs, 'fov', tSec);
  return { pos, target, fov };
}

// ============================================================
// MESH BUILDERS (terrain, lake, forest, sky, stars, mist)
// ============================================================

export function buildCinematicTerrainGeometry() {
  const segX = 116;
  const segZ = 128;
  const width = 640;
  const depth = 700;
  const minX = -width * 0.5;
  const minZ = -410;

  const vertCount = (segX + 1) * (segZ + 1);
  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const colors = new Float32Array(vertCount * 3);
  const indices = new Uint32Array(segX * segZ * 6);

  const eps = 2.2;
  let vi = 0;
  for (let iz = 0; iz <= segZ; iz++) {
    const z = minZ + (iz / segZ) * depth;
    for (let ix = 0; ix <= segX; ix++) {
      const x = minX + (ix / segX) * width;
      const y = sampleCinematicTerrainHeight(x, z);

      const hL = sampleCinematicTerrainHeight(x - eps, z);
      const hR = sampleCinematicTerrainHeight(x + eps, z);
      const hD = sampleCinematicTerrainHeight(x, z - eps);
      const hU = sampleCinematicTerrainHeight(x, z + eps);

      let nx = hL - hR;
      let ny = 2 * eps;
      let nz = hD - hU;
      const nLen = Math.hypot(nx, ny, nz) || 1;
      nx /= nLen;
      ny /= nLen;
      nz /= nLen;

      const o = vi * 3;
      positions[o] = x;
      positions[o + 1] = y;
      positions[o + 2] = z;
      normals[o] = nx;
      normals[o + 1] = ny;
      normals[o + 2] = nz;

      const slope = 1 - Math.max(0, Math.min(1, ny));
      let r = 0.04;
      let g = 0.07;
      let b = 0.12;

      if (y < 0.12) {
        r = 0.02;
        g = 0.044;
        b = 0.085;
      } else if (y < 3.2) {
        const t = smoothstep(0.12, 3.2, y);
        r = lerp(0.055, 0.088, t);
        g = lerp(0.082, 0.12, t);
        b = lerp(0.115, 0.165, t);
      } else if (y < 18.0) {
        const rockMix = smoothstep(0.28, 0.56, slope);
        r = lerp(0.055, 0.145, rockMix);
        g = lerp(0.112, 0.175, rockMix);
        b = lerp(0.122, 0.238, rockMix);
      } else if (y < 32.0) {
        const t = smoothstep(18.0, 32.0, y);
        const rockVar = 0.9 + Math.sin(x * 0.14 + z * 0.13) * 0.1;
        r = lerp(0.14, 0.3, t) * rockVar;
        g = lerp(0.175, 0.34, t) * rockVar;
        b = lerp(0.24, 0.44, t) * rockVar;
      } else {
        const snowMix = smoothstep(30.0, 44.0, y) * (1 - smoothstep(0.42, 0.72, slope));
        r = lerp(0.22, 0.68, snowMix);
        g = lerp(0.26, 0.76, snowMix);
        b = lerp(0.36, 0.9, snowMix);
      }

      colors[o] = r;
      colors[o + 1] = g;
      colors[o + 2] = b;
      vi++;
    }
  }

  let ii = 0;
  const row = segX + 1;
  for (let iz = 0; iz < segZ; iz++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iz * row + ix;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      indices[ii++] = a;
      indices[ii++] = c;
      indices[ii++] = b;
      indices[ii++] = b;
      indices[ii++] = c;
      indices[ii++] = d;
    }
  }

  const geo = new Geometry();
  geo.setAttribute('position', positions, 3);
  geo.setAttribute('normal', normals, 3);
  geo.setAttribute('color', colors, 3);
  geo.setIndex(indices);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

export function buildCinematicWaterGeometry() {
  const segX = 48;
  const segZ = 56;
  const width = 460;
  const depth = 580;
  const minX = -width * 0.5;
  const minZ = -340;

  const vertCount = (segX + 1) * (segZ + 1);
  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const indices = new Uint32Array(segX * segZ * 6);

  let vi = 0;
  for (let iz = 0; iz <= segZ; iz++) {
    const z = minZ + (iz / segZ) * depth;
    for (let ix = 0; ix <= segX; ix++) {
      const x = minX + (ix / segX) * width;
      const o = vi * 3;
      positions[o] = x;
      positions[o + 1] = Math.sin(x * 0.14 + z * 0.11) * 0.1;
      positions[o + 2] = z;
      normals[o] = 0;
      normals[o + 1] = 1;
      normals[o + 2] = 0;
      vi++;
    }
  }

  let ii = 0;
  const row = segX + 1;
  for (let iz = 0; iz < segZ; iz++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iz * row + ix;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      indices[ii++] = a;
      indices[ii++] = c;
      indices[ii++] = b;
      indices[ii++] = b;
      indices[ii++] = c;
      indices[ii++] = d;
    }
  }

  const geo = new Geometry();
  geo.setAttribute('position', positions, 3);
  geo.setAttribute('normal', normals, 3);
  geo.setIndex(indices);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

function pushConeTier(posOut, normOut, colOut, cx, baseY, cz, radius, height, sides, yaw, cr, cg, cb) {
  for (let s = 0; s < sides; s++) {
    const a0 = yaw + (s / sides) * Math.PI * 2;
    const a1 = yaw + ((s + 1) / sides) * Math.PI * 2;
    const x0 = cx + Math.cos(a0) * radius;
    const z0 = cz + Math.sin(a0) * radius;
    const x1 = cx + Math.cos(a1) * radius;
    const z1 = cz + Math.sin(a1) * radius;

    const mx = (x0 + x1) * 0.5 - cx;
    const mz = (z0 + z1) * 0.5 - cz;
    const mLen = Math.hypot(mx, mz) || 1;
    const nx = (mx / mLen) * 0.85;
    const ny = 0.52;
    const nz = (mz / mLen) * 0.85;

    posOut.push(cx, baseY + height, cz, x1, baseY, z1, x0, baseY, z0);
    normOut.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    colOut.push(
      Math.min(1, cr * 1.46), Math.min(1, cg * 1.44), Math.min(1, cb * 1.56),
      cr * 0.82, cg * 0.84, cb * 0.88,
      cr * 0.78, cg * 0.8, cb * 0.84
    );
  }
}

export function buildCinematicForestMeshes(anchors) {
  const rng = mulberry32(20260999);
  const fPos = [];
  const fNorm = [];
  const fCol = [];
  const tPos = [];
  const tNorm = [];
  const tCol = [];

  const clearZones = [
    anchors.audacityBase,
    anchors.prideBase,
    anchors.brand,
  ];

  let placed = 0;
  let attempts = 0;
  while (placed < 460 && attempts < 4500) {
    attempts++;
    const x = -175 + rng() * 350;
    const z = -265 + rng() * 465;
    const y = sampleCinematicTerrainHeight(x, z);

    if (y < 1.3 || y > 23.0) continue;
    if (minDistToCorridor(x, z) < 22) continue;

    let tooCloseToText = false;
    for (let i = 0; i < clearZones.length; i++) {
      const tz = clearZones[i];
      if (tz && Math.hypot(x - tz.x, z - tz.z) < 32) {
        tooCloseToText = true;
        break;
      }
    }
    if (tooCloseToText) continue;

    const scale = 0.88 + rng() * 1.15;
    const yaw = rng() * Math.PI * 2;
    const tint = 0.78 + rng() * 0.42;
    const cr = 0.045 * tint;
    const cg = 0.125 * tint;
    const cb = 0.138 * tint;

    pushConeTier(tPos, tNorm, tCol, x, y - 0.3, z, 0.32 * scale, 2.8 * scale, 4, yaw, 0.09, 0.065, 0.055);
    pushConeTier(fPos, fNorm, fCol, x, y + 1.1 * scale, z, 2.4 * scale, 3.9 * scale, 6, yaw, cr, cg, cb);
    pushConeTier(fPos, fNorm, fCol, x, y + 3.0 * scale, z, 1.88 * scale, 3.4 * scale, 6, yaw + 0.5, cr * 1.08, cg * 1.12, cb * 1.18);
    pushConeTier(fPos, fNorm, fCol, x, y + 4.8 * scale, z, 1.32 * scale, 2.8 * scale, 5, yaw + 1.1, cr * 1.26, cg * 1.3, cb * 1.38);
    placed++;
  }

  const foliageGeo = new Geometry();
  foliageGeo.setAttribute('position', new Float32Array(fPos), 3);
  foliageGeo.setAttribute('normal', new Float32Array(fNorm), 3);
  foliageGeo.setAttribute('color', new Float32Array(fCol), 3);
  foliageGeo.computeBoundingBox();
  foliageGeo.computeBoundingSphere();

  const trunkGeo = new Geometry();
  trunkGeo.setAttribute('position', new Float32Array(tPos), 3);
  trunkGeo.setAttribute('normal', new Float32Array(tNorm), 3);
  trunkGeo.setAttribute('color', new Float32Array(tCol), 3);
  trunkGeo.computeBoundingBox();
  trunkGeo.computeBoundingSphere();

  const foliageMesh = new Mesh(
    foliageGeo,
    new StandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.04, shininess: 14 })
  );
  foliageMesh.name = 'Follaje Pinos';
  foliageMesh.castShadow = true;
  foliageMesh.receiveShadow = true;

  const trunkMesh = new Mesh(
    trunkGeo,
    new StandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0.02, shininess: 6 })
  );
  trunkMesh.name = 'Troncos Pinos';
  trunkMesh.castShadow = true;
  trunkMesh.receiveShadow = true;

  return { foliageMesh, trunkMesh, foliageGeo, trunkGeo };
}

export function buildCinematicSkyDomeGeometry() {
  const rad = 560;
  const geo = new SphereGeometry(rad, 28, 18);
  const pos = geo.attributes.position.array;
  const count = geo.attributes.position.count;
  const colors = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    const o = i * 3;
    const ny = clamp01((pos[o + 1] / rad + 0.1) / 1.1);
    colors[o] = lerp(0.15, 0.02, Math.pow(ny, 0.6));
    colors[o + 1] = lerp(0.22, 0.038, Math.pow(ny, 0.6));
    colors[o + 2] = lerp(0.36, 0.092, Math.pow(ny, 0.55));
  }
  geo.setAttribute('color', colors, 3);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

export function buildCinematicStarfieldGeometry() {
  const rng = mulberry32(920262);
  const starCount = 380;
  const positions = new Float32Array(starCount * 9);
  const colors = new Float32Array(starCount * 9);

  for (let i = 0; i < starCount; i++) {
    const theta = rng() * Math.PI * 2;
    const phi = 0.08 + rng() * 1.16;
    const rad = 490;
    const sx = Math.cos(theta) * Math.cos(phi) * rad;
    const sy = Math.sin(phi) * rad + 12;
    const sz = Math.sin(theta) * Math.cos(phi) * rad - 45;
    const size = 0.72 + rng() * 1.05;
    const bright = 0.45 + rng() * 0.55;
    const tintB = 0.88 + rng() * 0.12;

    const base = i * 9;
    positions[base] = sx;
    positions[base + 1] = sy + size;
    positions[base + 2] = sz;
    positions[base + 3] = sx - size * 0.85;
    positions[base + 4] = sy - size * 0.6;
    positions[base + 5] = sz + size * 0.35;
    positions[base + 6] = sx + size * 0.85;
    positions[base + 7] = sy - size * 0.6;
    positions[base + 8] = sz - size * 0.35;

    for (let v = 0; v < 3; v++) {
      colors[base + v * 3] = bright * 0.86;
      colors[base + v * 3 + 1] = bright * 0.92;
      colors[base + v * 3 + 2] = bright * tintB;
    }
  }

  const geo = new Geometry();
  geo.setAttribute('position', positions, 3);
  geo.setAttribute('color', colors, 3);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

export function buildCinematicMistRibbons() {
  const mistGeo = new PlaneGeometry(92, 13);
  const mistMat = new BasicMaterial({
    color: 0x3b5c8c,
    transparent: true,
    opacity: 0.085,
    side: 'double',
    depthWrite: false,
    fog: true,
  });
  const mistCoords = [
    { x: 26, z: 92, y: 3.4, speed: 0.15, phase: 0.2, sx: 1.25 },
    { x: 10, z: 36, y: 3.8, speed: 0.13, phase: 1.4, sx: 1.4 },
    { x: -38, z: -20, y: 3.8, speed: 0.17, phase: 2.5, sx: 1.35 },
    { x: -12, z: -68, y: 4.1, speed: 0.14, phase: 3.6, sx: 1.45 },
    { x: 30, z: -130, y: 4.4, speed: 0.12, phase: 4.8, sx: 1.5 },
    { x: 0, z: -208, y: 5.0, speed: 0.1, phase: 5.9, sx: 1.9 },
  ];
  const meshes = mistCoords.map((m, idx) => {
    const mesh = new Mesh(mistGeo, mistMat);
    mesh.name = `Neblina ${idx + 1}`;
    mesh.position.set(m.x, m.y, m.z);
    mesh.rotation.x = -0.05;
    mesh.scale.set(m.sx, 1, 1);
    mesh.pickable = false;
    mesh.userData = { baseX: m.x, speed: m.speed, phase: m.phase };
    return mesh;
  });
  return { mistGeo, mistMat, meshes };
}

function makeFolder(name) {
  const folder = new Object3D();
  folder.name = name;
  folder.isFolder = true;
  folder.selectChildrenAsGroup = false;
  return folder;
}

export function createCinematicTextMesh(
  text,
  { size, depth, color, emissive, metalness, roughness, pos, lookFrom, transparent = false, opacity = 1 }
) {
  const geo = new TextGeometry({
    text,
    size,
    depth,
    fontFamily: 'Plus Jakarta Sans, system-ui, -apple-system, sans-serif',
    fontWeight: '700',
    fontStyle: 'normal',
    align: 'center',
    letterSpacing: 0.08,
    curveResolution: 34,
    simplifyTolerance: 0.62,
  });
  const mat = new StandardMaterial({
    color,
    emissive,
    metalness,
    roughness,
    shininess: 96,
    specular: 0.96,
    side: 'double',
    fog: false,
    transparent,
    opacity,
  });
  const mesh = new Mesh(geo, mat);
  mesh.name = `Texto: ${text}`;
  mesh.position.set(pos.x, pos.y, pos.z);
  mesh.castShadow = true;
  mesh.receiveShadow = false;
  if (lookFrom) orientTextToward(mesh, lookFrom);
  return mesh;
}

/**
 * Builds the completely redesigned "Cinematográfica 0.2.6" alpine labyrinth template.
 * Towering monolith mountains deliberately block the path between turns so the
 * camera weaves smoothly around each peak and reveals each 3D text in an open basin.
 */
export function buildCinematic026Template({ scene, base, userObjects }) {
  const anchors = buildCinematicAnchors();
  const shotSpecs = buildCinematicShotSpecs(anchors);

  base.stage.bgMode = 'solid';
  base.stage.bgColor = '#060c18';
  base.stage.fogEnabled = true;
  base.stage.fogFar = 460;
  base.stage.gridVisible = false;
  base.stage.floorVisible = false;
  base.stage.neutralMode = false;
  base.stage.shadowsEnabled = false;
  base.stage.ambientIntensity = 0.62;
  base.stage.dirLight = { ...base.stage.dirLight, visible: false, intensity: 0 };
  base.stage.pointLight = { ...base.stage.pointLight, visible: false, intensity: 0 };
  base.environment = { preset: 'none', intensity: 0.45, customDataUrl: null };

  // 1) Editable PerspectiveCamera with kink-free spline around the 3 monoliths
  const cineCam = new PerspectiveCamera(shotSpecs[0].fov, 16 / 9, 0.5, 760);
  cineCam.name = 'Cámara Cinematográfica';
  cineCam.position.set(shotSpecs[0].pos[0], shotSpecs[0].pos[1], shotSpecs[0].pos[2]);
  cineCam.lookAt(shotSpecs[0].target[0], shotSpecs[0].target[1], shotSpecs[0].target[2]);
  cineCam.updateMatrixWorld?.(true);
  scene.add(cineCam);
  userObjects.push(cineCam);

  const times = [];
  const posValues = [];
  const quatValues = [];
  const fovValues = [];
  const prevQ = [0, 0, 0, 1];

  for (let i = 0; i < shotSpecs.length; i++) {
    const s = shotSpecs[i];
    cineCam.position.set(s.pos[0], s.pos[1], s.pos[2]);
    cineCam.lookAt(s.target[0], s.target[1], s.target[2]);
    cineCam.fov = s.fov;

    let qx = cineCam.quaternion.x;
    let qy = cineCam.quaternion.y;
    let qz = cineCam.quaternion.z;
    let qw = cineCam.quaternion.w;
    if (i > 0) {
      const dot = prevQ[0] * qx + prevQ[1] * qy + prevQ[2] * qz + prevQ[3] * qw;
      if (dot < 0) {
        qx = -qx;
        qy = -qy;
        qz = -qz;
        qw = -qw;
      }
    }
    prevQ[0] = qx;
    prevQ[1] = qy;
    prevQ[2] = qz;
    prevQ[3] = qw;

    times.push(s.t);
    posValues.push(s.pos[0], s.pos[1], s.pos[2]);
    quatValues.push(qx, qy, qz, qw);
    fovValues.push(s.fov);
  }

  cineCam.position.set(posValues[0], posValues[1], posValues[2]);
  cineCam.quaternion.set(quatValues[0], quatValues[1], quatValues[2], quatValues[3]);
  cineCam.fov = fovValues[0];
  cineCam.updateProjection?.();
  cineCam.updateMatrixWorld?.(true);

  const posTrack = new VectorKeyframeTrack(`${cineCam.name}.position`, times, posValues, 'smooth');
  posTrack.target = cineCam;
  posTrack.property = 'position';

  const quatTrack = new QuaternionKeyframeTrack(`${cineCam.name}.quaternion`, times, quatValues, 'smooth');
  quatTrack.target = cineCam;
  quatTrack.property = 'quaternion';

  const fovTrack = new NumberKeyframeTrack(`${cineCam.name}.fov`, times, fovValues, 'smooth');
  fovTrack.target = cineCam;
  fovTrack.property = 'fov';

  const clip = new AnimationClip('Cinematográfica 0.2.6', 30.0, [posTrack, quatTrack, fovTrack]);

  // 2) Crisp 3D extruded texts centered strictly inside their carved open basins (zero clipping!)
  const textsFolder = makeFolder('Textos 3D');
  const txtAudacity = createCinematicTextMesh('Audacity presenta', {
    size: 2.95,
    depth: 0.78,
    color: 0xe6f2ff,
    emissive: 0x3f6cb0,
    metalness: 0.38,
    roughness: 0.25,
    pos: anchors.audacityBase,
    lookFrom: new Vec3(shotSpecs[3].pos[0], shotSpecs[3].pos[1], shotSpecs[3].pos[2]),
  });
  const txtPride = createCinematicTextMesh('Con total orgullo', {
    size: 2.95,
    depth: 0.78,
    color: 0xebf5ff,
    emissive: 0x3f6cb0,
    metalness: 0.38,
    roughness: 0.25,
    pos: anchors.prideBase,
    lookFrom: new Vec3(shotSpecs[6].pos[0], shotSpecs[6].pos[1], shotSpecs[6].pos[2]),
  });
  const txtBrand = createCinematicTextMesh('Made3dStudio', {
    size: 4.15,
    depth: 1.05,
    color: 0xf4faff,
    emissive: 0x527ec4,
    metalness: 0.48,
    roughness: 0.22,
    pos: anchors.brand,
    lookFrom: new Vec3(0, 19.0, -162),
  });
  const txtVersion = createCinematicTextMesh('BETA 0.2.6', {
    size: 1.85,
    depth: 0.6,
    color: 0xa2d4ff,
    emissive: 0x2e72c4,
    metalness: 0.34,
    roughness: 0.28,
    pos: anchors.version,
    lookFrom: new Vec3(0, 19.0, -162),
  });
  textsFolder.add(txtAudacity, txtPride, txtBrand, txtVersion);
  scene.add(textsFolder);
  userObjects.push(textsFolder);

  // 3) Carved labyrinth terrain, mirror lake & valley mist
  const terrainFolder = makeFolder('Terreno y Lago');
  const terrainMesh = new Mesh(
    buildCinematicTerrainGeometry(),
    new StandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.08, shininess: 18 })
  );
  terrainMesh.name = 'Montañas (Terreno)';
  terrainMesh.receiveShadow = true;
  terrainMesh.castShadow = false;

  const waterMesh = new Mesh(
    buildCinematicWaterGeometry(),
    new StandardMaterial({
      color: 0x0c1e36,
      emissive: 0x061022,
      roughness: 0.14,
      metalness: 0.68,
      shininess: 150,
      specular: 0.96,
    })
  );
  waterMesh.name = 'Lago Alpino';
  waterMesh.receiveShadow = true;
  waterMesh.castShadow = false;

  const mist = buildCinematicMistRibbons();
  terrainFolder.add(terrainMesh, waterMesh, ...mist.meshes);
  scene.add(terrainFolder);
  userObjects.push(terrainFolder);

  // 4) Dense alpine pine forest kept strictly off the carved corridor & open basins
  const forestFolder = makeFolder('Bosque de pinos');
  const { foliageMesh, trunkMesh } = buildCinematicForestMeshes(anchors);
  forestFolder.add(foliageMesh, trunkMesh);
  scene.add(forestFolder);
  userObjects.push(forestFolder);

  // 5) Sky dome, stars, moon & soft halo
  const skyFolder = makeFolder('Cielo y Luna');
  const skyMesh = new Mesh(
    buildCinematicSkyDomeGeometry(),
    new BasicMaterial({ vertexColors: true, side: 'back', fog: false, depthWrite: false })
  );
  skyMesh.name = 'Cielo Nocturno';
  skyMesh.pickable = false;
  skyMesh.frustumCulled = false;

  const starsMesh = new Mesh(
    buildCinematicStarfieldGeometry(),
    new BasicMaterial({
      vertexColors: true,
      side: 'double',
      fog: false,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    })
  );
  starsMesh.name = 'Estrellas';
  starsMesh.pickable = false;
  starsMesh.frustumCulled = false;

  const moon = new Mesh(
    new SphereGeometry(24, 24, 18),
    new BasicMaterial({ color: 0xe8f3ff, fog: false })
  );
  moon.name = 'Luna';
  moon.position.copy(anchors.moonPos);
  moon.frustumCulled = false;

  const moonHalo = new Mesh(
    new SphereGeometry(48, 22, 16),
    new BasicMaterial({
      color: 0x6ea6f8,
      transparent: true,
      opacity: 0.24,
      blending: 'additive',
      depthWrite: false,
      fog: false,
    })
  );
  moonHalo.name = 'Halo Lunar';
  moonHalo.position.copy(anchors.moonPos);
  moonHalo.pickable = false;
  moonHalo.frustumCulled = false;

  skyFolder.add(skyMesh, starsMesh, moon, moonHalo);
  scene.add(skyFolder);
  userObjects.push(skyFolder);

  // 6) Moonlight & sanctuary illumination
  const lightsFolder = makeFolder('Iluminación');
  const moonLight = new DirectionalLight(0xc2daff, 1.55);
  moonLight.name = 'Luz Luna';
  moonLight.position.set(0, 82, -255);
  moonLight.target.set(0, 0, -40);

  const rimLight = new DirectionalLight(0x4b7ec2, 0.82);
  rimLight.name = 'Luz Borde';
  rimLight.position.set(-90, 38, 70);
  rimLight.target.set(0, 10, -60);

  const passGlow = new PointLight(0x82b2ff, 72, 195, 1.25);
  passGlow.name = 'Brillo Paso';
  passGlow.position.set(0, 28, -220);

  lightsFolder.add(moonLight, rimLight, passGlow);
  scene.add(lightsFolder);
  userObjects.push(lightsFolder);

  base.viewportCamera.fov = shotSpecs[0].fov;
  base.viewportCamera.position = [posValues[0], posValues[1], posValues[2]];
  base.viewportCamera.target = [...shotSpecs[0].target];

  return {
    clip,
    owner: cineCam,
    camera: cineCam,
    lighting: {
      fogColorHex: base.stage.bgColor,
      fogEnabled: true,
      fogFar: base.stage.fogFar,
      neutralMode: false,
      orbitLight: false,
      ambientLight: { intensity: base.stage.ambientIntensity },
      dirLight: null,
      pointLight: null,
    },
    counts: {
      objectCounter: 14,
      folderCounter: 5,
      cameraCounter: 1,
      lightCounter: 3,
    },
  };
}
