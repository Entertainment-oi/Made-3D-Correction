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
  createChunkedMeshGroup,
} from '../../../made3d.module.js';
import { TextGeometry } from '../../../src/modules/text.js';
import { MirrorMaterial } from '../../../src/modules/stylized.js';
import { buildCinematicHiddenDetails } from './cinematicDetails.js';
import { createCinematicPbrTextures } from './cinematicTextures.js';
import {
  PRELUDE_DURATION,
  buildCinematicPrelude,
  buildCinematicPreludeShotSpecs,
  buildCinematicPreludeTexts,
} from './cinematicPrelude.js';
import { buildVolumetricAlpineLake } from './cinematicWater.js';
import { buildCinematicMadeAction } from './cinematicMadeAction.js';
import {
  AnimationClip,
  VectorKeyframeTrack,
  QuaternionKeyframeTrack,
  NumberKeyframeTrack,
  BooleanKeyframeTrack,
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

export function minDistToCorridor(x, z) {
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

  // Organic multi-octave alpine ridge noise with softly rounded summits (no sharp knife-edge peaks)
  const n1 = Math.sin(x * 0.028 + z * 0.021) * Math.cos(x * 0.019 - z * 0.026);
  const s2 = Math.sin(x * 0.052 - z * 0.041 + 0.9);
  const s3 = Math.sin(x * 0.11 + z * 0.092 - 0.4);
  const n2 = 1 - (Math.sqrt(s2 * s2 + 0.22) - Math.sqrt(0.22)) / (Math.sqrt(1.22) - Math.sqrt(0.22));
  const n3 = 0.5 + 0.5 * Math.cos(s3 * 1.9);
  const rawRidge = n2 * 0.72 + n3 * 0.28;
  // Soft shoulder roll-off keeps peak crests smooth and natural
  const ridge = Math.pow(clamp01(rawRidge), 1.05) * (1 - 0.16 * smoothstep(0.65, 1.0, rawRidge));

  // Outer perimeter mountain ranges closing off the entire 640×700 world
  const edgeX = smoothstep(105, 275, Math.abs(x));
  const edgeZBack = smoothstep(-255, -355, z);
  const edgeZFront = smoothstep(195, 285, z);
  const perimeter = Math.max(edgeX, edgeZBack, edgeZFront);

  // Carve the sky gap between the twin finale peaks behind Made3dStudio so the moon shines cleanly
  const moonGap = 1 - Math.exp(-Math.pow(x / 46, 2)) * 0.85 * smoothstep(-215, -280, z);

  // Iconic twin snowy peaks framing the grand sanctuary (softly rounded tops)
  const gTwinL = Math.exp(-(Math.pow((x + 68) / 31, 2) + Math.pow((z + 240) / 33, 2)));
  const gTwinR = Math.exp(-(Math.pow((x - 68) / 31, 2) + Math.pow((z + 242) / 33, 2)));
  const twinL = (gTwinL - 0.14 * gTwinL * gTwinL * gTwinL) * 76;
  const twinR = (gTwinR - 0.14 * gTwinR * gTwinR * gTwinR) * 78;

  // The 3 deliberate blocking monolith mountains inside the S-curve bends (smooth rounded crowns!)
  let monolithH = 0;
  for (let i = 0; i < _ANCHORS_CACHE.monoliths.length; i++) {
    const m = _ANCHORS_CACHE.monoliths[i];
    const g = Math.exp(-(Math.pow((x - m.x) / m.rx, 2) + Math.pow((z - m.z) / m.rz, 2)));
    const summitSmooth = 1 - smoothstep(0.45, 0.92, g);
    const roundedG = g - 0.12 * g * g * g;
    const crag = roundedG * m.h * (0.9 + ridge * 0.18 * summitSmooth);
    if (crag > monolithH) monolithH = crag;
  }

  // Softly mask monoliths near the carved camera corridor so the camera smoothly skirts their cliffs
  const monolithSafe = smoothstep(19, 34, dCorr);
  const rawMountain = openMask * (12 + ridge * 26 + n1 * 4.2 + perimeter * (36 + ridge * 30)) * moonGap;
  const totalAdd = rawMountain + monolithSafe * (monolithH + (twinL + twinR) * openMask);
  // Gentle asymptotic rounding at the highest alpine summits
  const softened = totalAdd > 52 ? 52 + 28 * Math.tanh((totalAdd - 52) / 28) : totalAdd;
  const baseHeight = -2.8 + softened;

  // Carve a natural rocky outlet gorge connecting Lago Alpino (z = 165) right up to the waterfall crest (z = 290)
  const outletZ = smoothstep(165, 198, z);
  const outletHalfW = 9.5 + 3.0 * smoothstep(245, 290, z);
  const outletX = 1 - smoothstep(outletHalfW * 0.58, outletHalfW * 1.48, Math.abs(x));
  const outletMask = outletZ * outletX;
  const riverBed = -2.75 + Math.sin(z * 0.08 + x * 0.14) * 0.16;

  return lerp(baseHeight, riverBed, outletMask);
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

export function buildCinematicTerrainGeometry({ isLowMem = false, isMobile = false } = {}) {
  const segX = isLowMem ? 72 : (isMobile ? 96 : 148);
  const segZ = isLowMem ? 80 : (isMobile ? 108 : 164);
  const width = 640;
  const depth = 700;
  const minX = -width * 0.5;
  const minZ = -410;

  const vertCount = (segX + 1) * (segZ + 1);
  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const colors = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices = new Uint32Array(segX * segZ * 6);

  const eps = 1.9;
  let vi = 0;
  for (let iz = 0; iz <= segZ; iz++) {
    const vz = iz / segZ;
    const z = minZ + vz * depth;
    for (let ix = 0; ix <= segX; ix++) {
      const ux = ix / segX;
      const x = minX + ux * width;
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
      const uvO = vi * 2;
      positions[o] = x;
      positions[o + 1] = y;
      positions[o + 2] = z;
      normals[o] = nx;
      normals[o + 1] = ny;
      normals[o + 2] = nz;
      uvs[uvO] = ux;
      uvs[uvO + 1] = vz;

      const slope = 1 - Math.max(0, Math.min(1, ny));
      const strata = 0.88 + Math.sin(y * 0.52 + x * 0.045 + z * 0.038) * 0.12;
      const micro = 0.92 + Math.sin(x * 0.19 - z * 0.17) * 0.08;
      let r = 0.04;
      let g = 0.068;
      let b = 0.11;

      if (y < 0.08) {
        // Submerged glacial silt & dark slate lakebed
        r = 0.015;
        g = 0.034;
        b = 0.062;
      } else if (y < 3.6) {
        // Wet dark shoreline pebbles transitioning to damp alpine bank
        const t = smoothstep(0.08, 3.6, y);
        r = lerp(0.052, 0.088, t) * micro;
        g = lerp(0.068, 0.112, t) * micro;
        b = lerp(0.088, 0.132, t) * micro;
      } else if (y < 19.0) {
        // Sub-alpine mossy pine floor vs exposed fractured granite cliff
        const rockMix = smoothstep(0.24, 0.52, slope);
        const mossR = 0.048 * micro;
        const mossG = 0.098 * micro;
        const mossB = 0.088 * micro;
        const rockR = 0.165 * strata;
        const rockG = 0.185 * strata;
        const rockB = 0.228 * strata;
        r = lerp(mossR, rockR, rockMix);
        g = lerp(mossG, rockG, rockMix);
        b = lerp(mossB, rockB, rockMix);
      } else if (y < 34.0) {
        // Towering striated alpine granite with light snow collecting on flat ledges
        const t = smoothstep(19.0, 34.0, y);
        const ledgeSnow = smoothstep(23.0, 34.0, y) * (1 - smoothstep(0.22, 0.44, slope)) * 0.55;
        const baseR = lerp(0.16, 0.27, t) * strata;
        const baseG = lerp(0.185, 0.30, t) * strata;
        const baseB = lerp(0.23, 0.37, t) * strata;
        r = lerp(baseR, 0.68, ledgeSnow);
        g = lerp(baseG, 0.74, ledgeSnow);
        b = lerp(baseB, 0.85, ledgeSnow);
      } else {
        // High peaks: deep cliff granite swept clean vs crisp moonlit glacier snow
        const snowMix = smoothstep(29.0, 42.0, y) * (1 - smoothstep(0.38, 0.68, slope));
        r = lerp(0.21 * strata, 0.78 * micro, snowMix);
        g = lerp(0.24 * strata, 0.83 * micro, snowMix);
        b = lerp(0.31 * strata, 0.94 * micro, snowMix);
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
  geo.setAttribute('uv', uvs, 2);
  geo.setIndex(indices);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

export function buildCinematicWaterGeometry() {
  const segX = 60;
  const segZ = 72;
  const width = 460;
  const depth = 580;
  const minX = -width * 0.5;
  const minZ = -340;

  const vertCount = (segX + 1) * (segZ + 1);
  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices = new Uint32Array(segX * segZ * 6);

  let vi = 0;
  for (let iz = 0; iz <= segZ; iz++) {
    const vz = iz / segZ;
    const z = minZ + vz * depth;
    for (let ix = 0; ix <= segX; ix++) {
      const ux = ix / segX;
      const x = minX + ux * width;
      const p1 = x * 0.085 + z * 0.072;
      const p2 = x * 0.052 - z * 0.115 + 1.3;
      const p3 = x * 0.13 + z * 0.04 + 2.7;
      const h = Math.sin(p1) * 0.16 + Math.sin(p2) * 0.11 + Math.sin(p3) * 0.05;
      const dhdx =
        Math.cos(p1) * (0.16 * 0.085) +
        Math.cos(p2) * (0.11 * 0.052) +
        Math.cos(p3) * (0.05 * 0.13);
      const dhdz =
        Math.cos(p1) * (0.16 * 0.072) +
        Math.cos(p2) * (0.11 * -0.115) +
        Math.cos(p3) * (0.05 * 0.04);
      // Slightly accentuate analytic wave slope so moonlight catches crisp shimmering ripples
      let nx = -dhdx * 2.4;
      let ny = 1.0;
      let nz = -dhdz * 2.4;
      const nLen = Math.hypot(nx, ny, nz) || 1;
      nx /= nLen;
      ny /= nLen;
      nz /= nLen;

      const o = vi * 3;
      const uvO = vi * 2;
      positions[o] = x;
      positions[o + 1] = h;
      positions[o + 2] = z;
      normals[o] = nx;
      normals[o + 1] = ny;
      normals[o + 2] = nz;
      uvs[uvO] = ux;
      uvs[uvO + 1] = vz;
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
  geo.setAttribute('uv', uvs, 2);
  geo.setIndex(indices);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

function pushFlatTri(
  posOut,
  normOut,
  colOut,
  ax, ay, az,
  bx, by, bz,
  cx, cy, cz,
  ar, ag, ab,
  br, bg, bb,
  cr, cg, cb
) {
  const abx = bx - ax;
  const aby = by - ay;
  const abz = bz - az;
  const acx = cx - ax;
  const acy = cy - ay;
  const acz = cz - az;
  let nx = aby * acz - abz * acy;
  let ny = abz * acx - abx * acz;
  let nz = abx * acy - aby * acx;
  const len = Math.hypot(nx, ny, nz) || 1;
  nx /= len;
  ny /= len;
  nz /= len;

  posOut.push(ax, ay, az, bx, by, bz, cx, cy, cz);
  normOut.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
  colOut.push(ar, ag, ab, br, bg, bb, cr, cg, cb);
}

function pushTaperedTrunk(
  posOut,
  normOut,
  colOut,
  bx, baseY, bz,
  tx, topY, tz,
  baseR, topR,
  sides, yaw
) {
  for (let s = 0; s < sides; s++) {
    const a0 = yaw + (s / sides) * Math.PI * 2;
    const a1 = yaw + ((s + 1) / sides) * Math.PI * 2;
    const c0 = Math.cos(a0);
    const s0 = Math.sin(a0);
    const c1 = Math.cos(a1);
    const s1 = Math.sin(a1);

    const b0x = bx + c0 * baseR;
    const b0z = bz + s0 * baseR;
    const b1x = bx + c1 * baseR;
    const b1z = bz + s1 * baseR;
    const t0x = tx + c0 * topR;
    const t0z = tz + s0 * topR;
    const t1x = tx + c1 * topR;
    const t1z = tz + s1 * topR;

    const shade = 0.84 + 0.22 * (s % 2);
    const br = 0.068 * shade;
    const bg = 0.046 * shade;
    const bb = 0.036 * shade;
    const tr = 0.125 * shade;
    const tg = 0.088 * shade;
    const tb = 0.068 * shade;

    // Outward CCW winding matching (top, p1, p0)
    pushFlatTri(
      posOut, normOut, colOut,
      t0x, topY, t0z,
      b1x, baseY, b1z,
      b0x, baseY, b0z,
      tr, tg, tb, br, bg, bb, br, bg, bb
    );
    pushFlatTri(
      posOut, normOut, colOut,
      t0x, topY, t0z,
      t1x, topY, t1z,
      b1x, baseY, b1z,
      tr, tg, tb, tr, tg, tb, br, bg, bb
    );
  }
}

function pushBoughWhorl(posOut, normOut, colOut, opts) {
  const {
    cx, baseY, cz,
    apexX, apexY, apexZ,
    radius,
    boughs,
    notchRatio,
    droop,
    yaw,
    rng,
    cr, cg, cb,
    snowMix,
    addUnderside,
  } = opts;

  const segs = boughs * 2;
  const rx = new Float32Array(segs);
  const ry = new Float32Array(segs);
  const rz = new Float32Array(segs);
  const isTip = new Uint8Array(segs);

  for (let i = 0; i < segs; i++) {
    const tip = i % 2 === 0;
    isTip[i] = tip ? 1 : 0;
    const angleJitter = (rng() - 0.5) * (Math.PI / segs) * 0.32;
    const ang = yaw + (i / segs) * Math.PI * 2 + angleJitter;
    const radialScale = tip
      ? 0.9 + rng() * 0.22
      : notchRatio * (0.86 + rng() * 0.24);
    const rad = radius * radialScale;
    const yOffset = tip
      ? -droop * (0.82 + rng() * 0.38)
      : droop * 0.42 + (rng() - 0.5) * droop * 0.22;
    rx[i] = cx + Math.cos(ang) * rad;
    ry[i] = baseY + yOffset;
    rz[i] = cz + Math.sin(ang) * rad;
  }

  // Snow dusting concentrates on upper tips & crown apex
  const snowR = 0.72;
  const snowG = 0.78;
  const snowB = 0.89;
  const apexSnow = clamp01(snowMix * 1.15);
  const ar = lerp(Math.min(1, cr * 1.48), snowR, apexSnow);
  const ag = lerp(Math.min(1, cg * 1.45), snowG, apexSnow);
  const ab = lerp(Math.min(1, cb * 1.56), snowB, apexSnow);

  const underY = baseY + droop * 0.52;
  const ur = cr * 0.34;
  const ug = cg * 0.38;
  const ub = cb * 0.46;

  for (let i = 0; i < segs; i++) {
    const j = (i + 1) % segs;
    const t0 = isTip[i] ? 1 : 0;
    const t1 = isTip[j] ? 1 : 0;
    const s0 = clamp01(snowMix * (t0 ? 0.92 : 0.28));
    const s1 = clamp01(snowMix * (t1 ? 0.92 : 0.28));

    const r0 = lerp(cr * (t0 ? 1.05 : 0.58), snowR, s0);
    const g0 = lerp(cg * (t0 ? 1.08 : 0.62), snowG, s0);
    const b0 = lerp(cb * (t0 ? 1.14 : 0.7), snowB, s0);
    const r1 = lerp(cr * (t1 ? 1.05 : 0.58), snowR, s1);
    const g1 = lerp(cg * (t1 ? 1.08 : 0.62), snowG, s1);
    const b1 = lerp(cb * (t1 ? 1.14 : 0.7), snowB, s1);

    pushFlatTri(
      posOut, normOut, colOut,
      apexX, apexY, apexZ,
      rx[j], ry[j], rz[j],
      rx[i], ry[i], rz[i],
      ar, ag, ab,
      r1, g1, b1,
      r0, g0, b0
    );

    if (addUnderside) {
      pushFlatTri(
        posOut, normOut, colOut,
        cx, underY, cz,
        rx[i], ry[i], rz[i],
        rx[j], ry[j], rz[j],
        ur, ug, ub,
        r0 * 0.48, g0 * 0.52, b0 * 0.6,
        r1 * 0.48, g1 * 0.52, b1 * 0.6
      );
    }
  }
}

export function buildCinematicForestMeshes(anchors, { isLowMem = false, isMobile = false } = {}) {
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

  const targetTrees = isLowMem ? 160 : (isMobile ? 280 : 540);
  const maxAttempts = isLowMem ? 2200 : (isMobile ? 3400 : 5600);
  let placed = 0;
  let attempts = 0;
  while (placed < targetTrees && attempts < maxAttempts) {
    attempts++;
    const x = -180 + rng() * 360;
    const z = -270 + rng() * 470;
    const y = sampleCinematicTerrainHeight(x, z);

    if (y < 1.25 || y > 24.5) continue;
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

    const scale = 0.85 + rng() * 1.25;
    const widthScale = scale * (0.82 + rng() * 0.34);
    const heightScale = scale * (0.9 + rng() * 0.36);
    const yaw = rng() * Math.PI * 2;
    const leanX = (rng() - 0.5) * 0.46 * scale;
    const leanZ = (rng() - 0.5) * 0.46 * scale;

    // Varied alpine evergreen palette (deep spruce blue-green to cooler silver pine)
    const tint = 0.72 + rng() * 0.46;
    const coolShift = rng() * 0.024;
    const snowBase = smoothstep(9.5, 22.5, y) * (0.34 + rng() * 0.42);
    const cr = 0.032 * tint;
    const cg = (0.106 + coolShift * 0.5) * tint;
    const cb = (0.102 + coolShift) * tint;

    const baseY = y - 0.85 * scale;
    const trunkH = 5.4 * heightScale;
    pushTaperedTrunk(
      tPos, tNorm, tCol,
      x, baseY, z,
      x + leanX * 0.62, y + trunkH, z + leanZ * 0.62,
      0.42 * widthScale, 0.11 * widthScale,
      5, yaw
    );

    const tiers = [
      { y: 1.55, apexY: 4.55, r: 2.75, boughs: 5, notch: 0.56, droop: 0.58, lean: 0.16, shade: 0.88, snow: 0.25, under: true },
      { y: 3.15, apexY: 5.95, r: 2.28, boughs: 5, notch: 0.58, droop: 0.5,  lean: 0.36, shade: 0.98, snow: 0.45, under: true },
      { y: 4.65, apexY: 7.25, r: 1.8,  boughs: 4, notch: 0.6,  droop: 0.4,  lean: 0.58, shade: 1.08, snow: 0.65, under: true },
      { y: 6.05, apexY: 8.45, r: 1.28, boughs: 4, notch: 0.62, droop: 0.28, lean: 0.78, shade: 1.18, snow: 0.85, under: true },
      { y: 7.25, apexY: 9.85, r: 0.78, boughs: 3, notch: 0.64, droop: 0.14, lean: 0.96, shade: 1.28, snow: 1.0,  under: false },
    ];

    for (let ti = 0; ti < tiers.length; ti++) {
      const tr = tiers[ti];
      const nextLean = ti + 1 < tiers.length ? tiers[ti + 1].lean : 1.08;
      pushBoughWhorl(fPos, fNorm, fCol, {
        cx: x + leanX * tr.lean,
        baseY: y + tr.y * heightScale,
        cz: z + leanZ * tr.lean,
        apexX: x + leanX * nextLean,
        apexY: y + tr.apexY * heightScale,
        apexZ: z + leanZ * nextLean,
        radius: tr.r * widthScale,
        boughs: tr.boughs,
        notchRatio: tr.notch,
        droop: tr.droop * heightScale,
        yaw: yaw + ti * 0.71,
        rng,
        cr: cr * tr.shade,
        cg: cg * tr.shade,
        cb: cb * tr.shade,
        snowMix: clamp01(snowBase * tr.snow),
        addUnderside: tr.under,
      });
    }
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
    new StandardMaterial({ vertexColors: true, roughness: 0.84, metalness: 0.04, shininess: 16 })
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
    const ny = clamp01((pos[o + 1] / rad + 0.08) / 1.08);
    const nx = pos[o] / rad;
    const nz = pos[o + 2] / rad;
    // Brillo suave rosa-lavanda en el horizonte -> índigo violeta -> cénit aterciopelado
    const horizBand = Math.exp(-Math.pow(ny * 4.4, 2));
    const backGlow = clamp01(-nz * 0.5 + 0.5) * (0.65 + 0.35 * (1 - Math.abs(nx)));
    const r = lerp(0.16, 0.018, Math.pow(ny, 0.52)) + horizBand * (0.19 + 0.08 * backGlow);
    const g = lerp(0.11, 0.020, Math.pow(ny, 0.58)) + horizBand * (0.085 + 0.03 * backGlow);
    const b = lerp(0.28, 0.072, Math.pow(ny, 0.56)) + horizBand * (0.15 + 0.05 * backGlow);
    colors[o] = r;
    colors[o + 1] = g;
    colors[o + 2] = b;
  }
  geo.setAttribute('color', colors, 3);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

export function buildCinematicStarfieldGeometry() {
  const rng = mulberry32(920262);
  const starCount = 620;
  const positions = new Float32Array(starCount * 9);
  const colors = new Float32Array(starCount * 9);

  for (let i = 0; i < starCount; i++) {
    const theta = rng() * Math.PI * 2;
    const phi = 0.06 + rng() * 1.2;
    const rad = 490;
    const sx = Math.cos(theta) * Math.cos(phi) * rad;
    const sy = Math.sin(phi) * rad + 12;
    const sz = Math.sin(theta) * Math.cos(phi) * rad - 45;
    const size = 0.52 + Math.pow(rng(), 2.2) * 1.25;
    const bright = 0.42 + Math.pow(rng(), 1.4) * 0.58;
    // Realistic subtle stellar color temperatures (blue-white, crisp white, rare warm amber)
    const temp = rng();
    const tr = temp > 0.84 ? 1.0 : temp < 0.3 ? 0.78 : 0.92;
    const tg = temp > 0.84 ? 0.9 : temp < 0.3 ? 0.88 : 0.95;
    const tb = temp > 0.84 ? 0.76 : 1.0;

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
      colors[base + v * 3] = bright * tr;
      colors[base + v * 3 + 1] = bright * tg;
      colors[base + v * 3 + 2] = bright * tb;
    }
  }

  const geo = new Geometry();
  geo.setAttribute('position', positions, 3);
  geo.setAttribute('color', colors, 3);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

export function buildCinematicMistRibbons(mistTex = null) {
  const mistGeo = new PlaneGeometry(108, 22);
  const mistMat = new BasicMaterial({
    color: mistTex ? 0xffffff : 0x3b5c8c,
    map: mistTex || null,
    transparent: true,
    opacity: mistTex ? 0.22 : 0.0,
    side: 'double',
    depthWrite: false,
    fog: true,
  });
  const mistCoords = [
    { x: 24, z: 112, y: 4.5, speed: 0.14, phase: 0.2, sx: 1.25 },
    { x: 16, z: 66, y: 4.2, speed: 0.12, phase: 0.9, sx: 1.35 },
    { x: 10, z: 34, y: 4.8, speed: 0.13, phase: 1.4, sx: 1.45 },
    { x: -34, z: -4, y: 4.6, speed: 0.16, phase: 2.1, sx: 1.4 },
    { x: -36, z: -34, y: 4.2, speed: 0.15, phase: 2.8, sx: 1.35 },
    { x: -12, z: -68, y: 5.0, speed: 0.13, phase: 3.6, sx: 1.5 },
    { x: 34, z: -112, y: 5.2, speed: 0.11, phase: 4.4, sx: 1.55 },
    { x: 22, z: -148, y: 4.6, speed: 0.12, phase: 5.0, sx: 1.5 },
    { x: -8, z: -194, y: 5.4, speed: 0.09, phase: 5.7, sx: 1.85 },
    { x: 6, z: -222, y: 6.2, speed: 0.08, phase: 6.2, sx: 2.05 },
  ];
  const meshes = mistCoords.map((m, idx) => {
    const mesh = new Mesh(mistGeo, mistMat);
    mesh.name = `Neblina ${idx + 1}`;
    mesh.position.set(m.x, m.y, m.z);
    mesh.rotation.x = -0.06;
    mesh.scale.set(m.sx, 1, 1);
    mesh.pickable = false;
    mesh.visible = Boolean(mistTex);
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

function buildCinematicTextRevealTracks(
  mesh,
  { basePos, start, peakIn, fadeOutStart, end, rise = 2.0, minScale = 0.9, duration = 30.0 }
) {
  const clampedEnd = Math.min(duration, end);
  const hasTail = clampedEnd < duration;
  const times = hasTail
    ? [0, start, peakIn, fadeOutStart, clampedEnd, duration]
    : [0, start, peakIn, fadeOutStart, clampedEnd];
  const alphas = hasTail ? [0, 0, 1, 1, 0, 0] : [0, 0, 1, 1, 0];

  const posValues = [];
  const scaleValues = [];
  for (const a of alphas) {
    posValues.push(basePos.x, basePos.y - (1 - a) * rise, basePos.z);
    const s = minScale + (1 - minScale) * a;
    scaleValues.push(s, s, s);
  }

  mesh.visible = false;
  mesh.position.set(basePos.x, basePos.y - rise, basePos.z);
  mesh.scale.set(minScale, minScale, minScale);

  const visibleTrack = new BooleanKeyframeTrack(
    `${mesh.name}.visible`,
    [0, start, clampedEnd],
    [0, 1, 0],
    'step'
  );
  visibleTrack.target = mesh;
  visibleTrack.property = 'visible';

  const opacityTrack = new NumberKeyframeTrack(
    `${mesh.name}.material.opacity`,
    times,
    alphas,
    'smooth'
  );
  opacityTrack.target = mesh;
  opacityTrack.property = 'material.opacity';

  const posTrack = new VectorKeyframeTrack(`${mesh.name}.position`, times, posValues, 'smooth');
  posTrack.target = mesh;
  posTrack.property = 'position';

  const scaleTrack = new VectorKeyframeTrack(`${mesh.name}.scale`, times, scaleValues, 'smooth');
  scaleTrack.target = mesh;
  scaleTrack.property = 'scale';

  return [visibleTrack, opacityTrack, posTrack, scaleTrack];
}

/**
 * Builds the completely redesigned "Cinematográfica 0.2.6" alpine labyrinth template.
 * Towering monolith mountains deliberately block the path between turns so the
 * camera weaves smoothly around each peak and reveals each 3D text in an open basin.
 */
export function buildCinematic026Template({ scene, base, userObjects }) {
  const anchors = buildCinematicAnchors();
  const act2Specs = buildCinematicShotSpecs(anchors).map((s) => ({ ...s, t: s.t + PRELUDE_DURATION }));
  const shotSpecs = [...buildCinematicPreludeShotSpecs(), ...act2Specs];
  const totalDuration = PRELUDE_DURATION + 30.0;
  const pbr = createCinematicPbrTextures();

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

  // 1) Editable PerspectiveCamera spanning the river prelude, waterfall climb & alpine monoliths
  const cineCam = new PerspectiveCamera(shotSpecs[0].fov, 16 / 9, 0.5, 1300);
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

  const clip = new AnimationClip('Cinematográfica 0.2.6', totalDuration, [posTrack, quatTrack, fovTrack]);

  // 2) Crisp 3D extruded texts for Act I (river & waterfall) and Act II (alpine sanctuary)
  const textsFolder = makeFolder('Textos 3D');
  const preludeTextDefs = buildCinematicPreludeTexts();
  const preludeTextMeshes = [];
  const textTracks = [];
  for (const def of preludeTextDefs) {
    const mesh = createCinematicTextMesh(def.text, {
      size: def.size,
      depth: def.depth,
      color: def.color,
      emissive: def.emissive,
      metalness: 0.36,
      roughness: 0.25,
      pos: def.pos,
      lookFrom: def.lookFrom,
      transparent: true,
      opacity: 0,
    });
    preludeTextMeshes.push(mesh);
    textTracks.push(
      ...buildCinematicTextRevealTracks(mesh, {
        basePos: def.pos,
        start: def.start,
        peakIn: def.peakIn,
        fadeOutStart: def.fadeOutStart,
        end: def.end,
        rise: def.rise,
        minScale: def.minScale,
        duration: totalDuration,
      })
    );
  }

  const txtAudacity = createCinematicTextMesh('Audacity presenta', {
    size: 2.95,
    depth: 0.78,
    color: 0xe6f2ff,
    emissive: 0x264b84,
    metalness: 0.42,
    roughness: 0.24,
    pos: anchors.audacityBase,
    lookFrom: new Vec3(act2Specs[3].pos[0], act2Specs[3].pos[1], act2Specs[3].pos[2]),
    transparent: true,
    opacity: 0,
  });
  const txtPride = createCinematicTextMesh('Con total orgullo', {
    size: 2.95,
    depth: 0.78,
    color: 0xebf5ff,
    emissive: 0x264b84,
    metalness: 0.42,
    roughness: 0.24,
    pos: anchors.prideBase,
    lookFrom: new Vec3(act2Specs[6].pos[0], act2Specs[6].pos[1], act2Specs[6].pos[2]),
    transparent: true,
    opacity: 0,
  });
  const txtBrand = createCinematicTextMesh('Made3dStudio', {
    size: 4.15,
    depth: 1.05,
    color: 0xf4faff,
    emissive: 0x2d5898,
    metalness: 0.5,
    roughness: 0.22,
    pos: anchors.brand,
    lookFrom: new Vec3(0, 19.0, -162),
    transparent: true,
    opacity: 0,
  });
  const txtVersion = createCinematicTextMesh('BETA 0.2.6', {
    size: 1.85,
    depth: 0.6,
    color: 0xa2d4ff,
    emissive: 0x1d4d8f,
    metalness: 0.36,
    roughness: 0.26,
    pos: anchors.version,
    lookFrom: new Vec3(0, 19.0, -162),
    transparent: true,
    opacity: 0,
  });
  textTracks.push(
    ...buildCinematicTextRevealTracks(txtAudacity, {
      basePos: anchors.audacityBase,
      start: PRELUDE_DURATION + 5.0,
      peakIn: PRELUDE_DURATION + 6.2,
      fadeOutStart: PRELUDE_DURATION + 8.2,
      end: PRELUDE_DURATION + 9.5,
      rise: 2.0,
      minScale: 0.9,
      duration: totalDuration,
    }),
    ...buildCinematicTextRevealTracks(txtPride, {
      basePos: anchors.prideBase,
      start: PRELUDE_DURATION + 12.0,
      peakIn: PRELUDE_DURATION + 13.2,
      fadeOutStart: PRELUDE_DURATION + 14.9,
      end: PRELUDE_DURATION + 16.2,
      rise: 2.0,
      minScale: 0.9,
      duration: totalDuration,
    }),
    ...buildCinematicTextRevealTracks(txtBrand, {
      basePos: anchors.brand,
      start: PRELUDE_DURATION + 19.6,
      peakIn: PRELUDE_DURATION + 21.4,
      fadeOutStart: PRELUDE_DURATION + 29.8,
      end: totalDuration,
      rise: 2.2,
      minScale: 0.92,
      duration: totalDuration,
    }),
    ...buildCinematicTextRevealTracks(txtVersion, {
      basePos: anchors.version,
      start: PRELUDE_DURATION + 19.6,
      peakIn: PRELUDE_DURATION + 21.4,
      fadeOutStart: PRELUDE_DURATION + 29.8,
      end: totalDuration,
      rise: 2.2 * 1.12,
      minScale: 0.92,
      duration: totalDuration,
    })
  );
  for (const track of textTracks) clip.addTrack(track);

  textsFolder.add(...preludeTextMeshes, txtAudacity, txtPride, txtBrand, txtVersion);
  scene.add(textsFolder);
  userObjects.push(textsFolder);

  // 3) Carved labyrinth terrain (spatially chunked for frustum culling), mirror lake & valley mist
  const terrainFolder = makeFolder('Terreno y Lago');
  const rawTerrainGeo = buildCinematicTerrainGeometry();
  const terrainChunked = createChunkedMeshGroup(
    rawTerrainGeo,
    new StandardMaterial({
      vertexColors: true,
      map: pbr?.terrainDetailTex || null,
      normalMap: pbr?.terrainNormalTex || null,
      normalScale: 1.3,
      roughnessMap: pbr?.terrainRoughnessTex || null,
      roughness: 0.92,
      metalness: 0.06,
      shininess: 28,
      specular: 0.35,
    }),
    {
      name: 'Montañas (Terreno)',
      chunkSize: 100,
      isFolder: true,
      castShadow: false,
      receiveShadow: true,
    }
  );
  rawTerrainGeo.dispose?.();

  // Real 3D volumetric alpine lake & flowing outlet gorge stitched seamlessly to the waterfall crest at z = 290
  const waterMesh = buildVolumetricAlpineLake({
    waterY: 0,
    sampleTerrainHeight: sampleCinematicTerrainHeight,
  });
  const mist = buildCinematicMistRibbons(pbr?.mistTex || null);
  terrainFolder.add(terrainChunked.group, waterMesh, ...mist.meshes);
  scene.add(terrainFolder);
  userObjects.push(terrainFolder);

  // 4) Dense alpine pine forest split into spatial frustum-culled chunks
  const forestFolder = makeFolder('Bosque de pinos');
  const { foliageMesh, trunkMesh, foliageGeo, trunkGeo } = buildCinematicForestMeshes(anchors);
  const foliageChunked = createChunkedMeshGroup(foliageGeo, foliageMesh.material, {
    name: 'Follaje Pinos',
    chunkSize: 90,
    isFolder: true,
    castShadow: true,
    receiveShadow: true,
  });
  const trunkChunked = createChunkedMeshGroup(trunkGeo, trunkMesh.material, {
    name: 'Troncos Pinos',
    chunkSize: 90,
    isFolder: true,
    castShadow: true,
    receiveShadow: true,
  });
  foliageGeo?.dispose?.();
  trunkGeo?.dispose?.();
  forestFolder.add(foliageChunked.group, trunkChunked.group);
  scene.add(forestFolder);
  userObjects.push(forestFolder);

  // 5) Sky dome, stars, moon & soft halo
  const skyFolder = makeFolder('Cielo y Luna');
  const skyMesh = new Mesh(
    buildCinematicSkyDomeGeometry(),
    new BasicMaterial({ vertexColors: true, side: 'back', fog: false, depthWrite: false })
  );
  skyMesh.name = 'Cielo Nocturno';
  skyMesh.position.set(0, 0, 80);
  skyMesh.scale.set(1.6, 1.6, 1.6);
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
  starsMesh.position.set(0, 0, 80);
  starsMesh.scale.set(1.6, 1.6, 1.6);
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

  // 7) Hidden alpine landmarks & shoreline details tucked outside the cinematic path
  const hiddenDetailsFolder = buildCinematicHiddenDetails({
    sampleHeight: sampleCinematicTerrainHeight,
    minDistToCorridor,
    clearZones: [anchors.audacityBase, anchors.prideBase, anchors.brand],
  });
  scene.add(hiddenDetailsFolder);
  userObjects.push(hiddenDetailsFolder);

  // 8) Act I forest river canyon & waterfall prelude stitched onto z = 290
  const preludeFolder = buildCinematicPrelude({ sampleCoreHeight: sampleCinematicTerrainHeight, pbr });
  scene.add(preludeFolder);
  userObjects.push(preludeFolder);

  // 9) Made + rigged Kawasaki Ninja ZX-10R action sequences (bridge wheelie, cliff ramp jump, riverbank finale)
  const madeAction = buildCinematicMadeAction({
    clip,
    sampleCoreHeight: sampleCinematicTerrainHeight,
    totalDuration,
  });
  scene.add(madeAction.folder);
  userObjects.push(madeAction.folder);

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
      objectCounter: 28,
      folderCounter: 8,
      cameraCounter: 1,
      lightCounter: 12,
    },
  };
}
