import {
  VERSION,
  Scene,
  PerspectiveCamera,
  OrthographicCamera,
  Renderer,
  FogExp2,
  AmbientLight,
  DirectionalLight,
  PointLight,
  StandardMaterial,
  BasicMaterial,
  Object3D,
  Mesh,
  Geometry,
  SphereGeometry,
  PlaneGeometry,
  Color,
  Vec3,
  Mat4,
  Texture,
  createChunkedMeshGroup,
} from '../../made3d.module.js';
import { TextGeometry } from '../../src/modules/text.js';
import { MirrorMaterial } from '../../src/materials/StylizedMaterials.js';
import { readMotionPreference } from './motionPreferences.js';
import { createCinematicAudioEngine } from './cinematicAudio.js';
import { createCinematicPbrTextures } from '../project/serializer/cinematicTextures.js';
import {
  buildCinematicAnchors,
  buildCinematicShotSpecs,
  evaluateCinematicCameraPose,
  buildCinematicTerrainGeometry,
  buildCinematicForestMeshes,
  buildCinematicSkyDomeGeometry,
  buildCinematicStarfieldGeometry,
  buildCinematicMistRibbons,
  sampleCinematicTerrainHeight,
  minDistToCorridor,
} from '../project/serializer/cinematicTemplate.js';
import { buildCinematicHiddenDetails } from '../project/serializer/cinematicDetails.js';
import { buildCinematicMadeAction } from '../project/serializer/cinematicMadeAction.js';
import {
  PRELUDE_DURATION,
  buildCinematicPrelude,
  buildCinematicPreludeShotSpecs,
  buildCinematicPreludeTexts,
} from '../project/serializer/cinematicPrelude.js';
import {
  animateWaterMicroDetail,
  applyUpperWaterMaterial,
  attachBakedFluidFlowUvs,
  buildVolumetricAlpineLake,
  recolorBakedFluidToUpperWater,
  updateVolumetricWater,
  updateWaterfallChurn,
} from '../project/serializer/cinematicWater.js';
import { PhysicsSystem } from '../../src/physics/PhysicsSystem.js';
import { bakeFluidSimulation, loadPrebakedFluid } from '../../src/physics/FluidBaker.js';
import { getVisibleViewportSize } from '../../src/core/viewportCoords.js';

export const VERSION_SPLASH_SEEN_KEY = 'made3d_seen_version_v1';
export const CINEMATIC_PROJECT_URL = './public/assets/aistudio/Proyecto_2.made3d_05aeed93.json';
export const PREBAKED_WATERFALL_URL = './public/assets/waterfall_bake.m3dfluid.gz';
export const PREBAKED_WATERFALL_LOOP_URL = './public/assets/waterfall_loop.m3dfluid.gz';
const SPLASH_OVERLAY_ID = 'm3d-version-splash';
const SPLASH_STYLE_ID = 'm3d-version-splash-styles';

/**
 * Adapts vertical FOV for portrait aspect ratios (Hor+ blend anchored near square)
 * so riverbanks, waterfall, monoliths, peaks, and the moon stay framed without fisheye distortion.
 * Landscape and square viewports (aspect >= 1) keep the authored FOV untouched.
 */
export function computeCinematicFov(baseFov, aspect, { refAspect = 1.12, maxPortraitFov = 86 } = {}) {
  const fov = Math.max(10, Math.min(120, Number(baseFov) || 52));
  const a = Number(aspect);
  if (!Number.isFinite(a) || a <= 0 || a >= 1) return fov;
  const halfVRad = (fov * Math.PI) / 360;
  const targetHalfV = Math.atan(Math.tan(halfVRad) * (refAspect / Math.max(0.4, a)));
  const adapted = (targetHalfV * 360) / Math.PI;
  return Math.min(maxPortraitFov, Math.max(fov, adapted));
}

/**
 * Computes the rendered cinematic stage dimensions and centered letterbox offsets.
 * On landscape/square screens the stage fills the entire viewport unchanged.
 * On tall portrait screens the stage clamps to a balanced theatrical ratio (default 0.62)
 * so the scene stays dramatic, crisp, and fast while bars absorb notches/gesture areas.
 */
export function computeCinematicViewportLayout(rawWidth, rawHeight, { minPortraitAspect = 0.62 } = {}) {
  const w = Math.max(320, Math.round(Number(rawWidth) || 1280));
  const h = Math.max(200, Math.round(Number(rawHeight) || 720));
  const isPortrait = h > w;
  if (!isPortrait) {
    return {
      rawW: w,
      rawH: h,
      stageW: w,
      stageH: h,
      offsetX: 0,
      offsetY: 0,
      barH: 0,
      aspect: w / Math.max(1, h),
      isPortrait: false,
    };
  }
  const stageH = Math.min(h, Math.max(200, Math.round(w / minPortraitAspect)));
  const offsetY = Math.max(0, Math.round((h - stageH) * 0.5));
  return {
    rawW: w,
    rawH: h,
    stageW: w,
    stageH,
    offsetX: 0,
    offsetY,
    barH: offsetY,
    aspect: w / Math.max(1, stageH),
    isPortrait: true,
  };
}

function resolveCinematicViewportSize(win, doc) {
  try {
    const vp = getVisibleViewportSize(win, doc);
    if (vp && vp.width >= 100 && vp.height >= 100) {
      return { width: vp.width, height: vp.height };
    }
  } catch (_) {}
  return {
    width: Math.max(320, Math.round(Number(win?.innerWidth) || 1280)),
    height: Math.max(200, Math.round(Number(win?.innerHeight) || 720)),
  };
}

function getDefaultStorage() {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch (_) {
    return null;
  }
}

export function hasSeenVersionSplash(version = VERSION, storage = getDefaultStorage()) {
  if (!storage || typeof storage.getItem !== 'function') return true;
  try {
    return String(storage.getItem(VERSION_SPLASH_SEEN_KEY) || '') === String(version || VERSION);
  } catch (_) {
    return true;
  }
}

export function markVersionSplashSeen(version = VERSION, storage = getDefaultStorage()) {
  if (!storage || typeof storage.setItem !== 'function') return false;
  try {
    storage.setItem(VERSION_SPLASH_SEEN_KEY, String(version || VERSION));
    return true;
  } catch (_) {
    return false;
  }
}

export function shouldShowVersionSplash(version = VERSION, storage = getDefaultStorage()) {
  return !hasSeenVersionSplash(version, storage);
}

/**
 * Theatrical timeline (~31.5s) for the Beta 0.2.6 S-curve alpine labyrinth cinematic.
 *  - Turn I   (0.0s – 9.5s):  Skirts "Pico del Umbral" -> opens Basin 1 -> 3D "Audacity presenta".
 *  - Turn II  (9.5s – 16.2s): Skirts "Muralla Central" -> opens Basin 2 -> 3D "Con total orgullo".
 *  - Turn III (16.2s – 25.0s): Skirts "Aguja del Santuario" -> reveals "Made3dStudio BETA 0.2.6".
 *  - Finale   (25.0s – 31.5s): Rock-solid hold (2.4s) -> zoom-in (FOV 48 -> 23) -> blackout -> finish.
 */
export function buildSplashTimeline(version = VERSION, { reducedMotion = false } = {}) {
  const text = String(version || VERSION || '0.2.6').replace(/^v/i, '').trim() || '0.2.6';
  const offsetMs = Math.round(PRELUDE_DURATION * 1000);
  const titles = [
    {
      id: 'audacity',
      text: 'Audacity presenta',
      startMs: offsetMs + 5000,
      peakInMs: offsetMs + 6200,
      fadeOutStartMs: offsetMs + 8200,
      endMs: offsetMs + 9500,
    },
    {
      id: 'pride',
      text: 'Con total orgullo',
      startMs: offsetMs + 12000,
      peakInMs: offsetMs + 13200,
      fadeOutStartMs: offsetMs + 14900,
      endMs: offsetMs + 16200,
    },
    {
      id: 'brand',
      text: `Made3dStudio BETA ${text}`,
      brandLine: 'Made3dStudio',
      versionLine: `BETA ${text}`,
      startMs: offsetMs + 19600,
      peakInMs: offsetMs + 21400,
      fadeOutStartMs: offsetMs + 29800,
      endMs: offsetMs + 30200,
    },
  ];

  if (reducedMotion) {
    return {
      version: text,
      reducedMotion: true,
      preludeDurationMs: 0,
      preludeTitles: [],
      titles: [
        { ...titles[0], startMs: 0, peakInMs: 350, fadeOutStartMs: 1700, endMs: 2050 },
        { ...titles[1], startMs: 2050, peakInMs: 2400, fadeOutStartMs: 3750, endMs: 4100 },
        { ...titles[2], startMs: 4100, peakInMs: 4500, fadeOutStartMs: 6600, endMs: 6950 },
      ],
      fadeInEndMs: 400,
      holdStartMs: 5600,
      zoomStartMs: 6350,
      blackoutStartMs: 6900,
      closeStartMs: 7300,
      totalMs: 7900,
    };
  }

  const preludeTitles = buildCinematicPreludeTexts().map((def, idx) => ({
    id: `prelude_${idx + 1}`,
    text: def.text,
    startMs: Math.round(def.start * 1000),
    peakInMs: Math.round(def.peakIn * 1000),
    fadeOutStartMs: Math.round(def.fadeOutStart * 1000),
    endMs: Math.round(def.end * 1000),
  }));

  return {
    version: text,
    reducedMotion: false,
    preludeDurationMs: offsetMs,
    preludeTitles,
    titles,
    fadeInEndMs: 1400,
    holdStartMs: offsetMs + 25000,
    zoomStartMs: offsetMs + 27400,
    blackoutStartMs: offsetMs + 30000,
    closeStartMs: offsetMs + 30800,
    totalMs: offsetMs + 31500,
  };
}

function detectReducedMotion(doc, win) {
  try {
    const pref = doc?.documentElement?.dataset?.motionLevel || readMotionPreference();
    if (pref === 'none') return true;
  } catch (_) {}
  try {
    if (win?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return true;
  } catch (_) {}
  return false;
}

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

function easeInExpo(t) {
  return t <= 0 ? 0 : t >= 1 ? 1 : Math.pow(2, 10 * t - 10);
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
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

// ============================================================
// DETERMINISTIC ALPINE VALLEY TERRAIN & SAFE CAMERA SPLINE
// ============================================================

function riverCenterX(z) {
  return Math.sin(z * 0.024 + 0.35) * 19 - Math.cos(z * 0.012) * 7.5;
}

function sampleLakeHalfWidth(z) {
  const midLake = Math.exp(-Math.pow((z + 52) / 56, 2)) * 12.5;
  const endBasin = Math.exp(-Math.pow((z + 122) / 38, 2)) * 12;
  return 13.0 + midLake + endBasin;
}

function sampleTerrainHeight(x, z) {
  const cx = riverCenterX(z);
  const dx = x - cx;
  const dist = Math.abs(dx);
  const halfW = sampleLakeHalfWidth(z);

  const n1 = Math.sin(x * 0.052 + z * 0.038) * Math.cos(x * 0.031 - z * 0.044);
  const n2 = 1 - Math.abs(Math.sin(x * 0.088 - z * 0.064 + 1.1));
  const n3 = 1 - Math.abs(Math.sin(x * 0.165 + z * 0.135 - 0.6));
  const n4 = Math.sin(x * 0.27 - z * 0.23) * 0.5 + 0.5;
  const ridge = Math.pow(Math.max(0, n2 * 0.66 + n3 * 0.34), 1.35);

  const wallT = smoothstep(halfW * 0.78, halfW + 30, dist);
  const farPeakBoost = smoothstep(halfW + 20, halfW + 78, dist) * 16;

  // Dramatic mountain ring behind the final vista (behind z = -140)
  const backRange = smoothstep(-116, -172, z);
  const passGap = 1 - Math.exp(-Math.pow((x - riverCenterX(-152)) / 26, 2)) * 0.8;
  const backMountains = backRange * (26 + ridge * 24) * passGap;

  // Flanking twin peaks framing the moon & 3D Made3dStudio monument
  const passCenter = riverCenterX(-150);
  const peakL = Math.exp(-(Math.pow((x - (passCenter - 40)) / 22, 2) + Math.pow((z + 150) / 22, 2))) * 41;
  const peakR = Math.exp(-(Math.pow((x - (passCenter + 42)) / 24, 2) + Math.pow((z + 154) / 23, 2))) * 44;

  // Side crags placed outside the camera corridor so they frame turns without blocking
  const sideCrag1 = Math.exp(-(Math.pow((x - (riverCenterX(24) - 42)) / 18, 2) + Math.pow((z - 24) / 20, 2))) * 26;
  const sideCrag2 = Math.exp(-(Math.pow((x - (riverCenterX(-18) + 42)) / 17, 2) + Math.pow((z + 18) / 22, 2))) * 29;
  const sideCrag3 = Math.exp(-(Math.pow((x - (riverCenterX(-76) - 40)) / 16, 2) + Math.pow((z + 76) / 18, 2))) * 27;

  // Rocky headland on outer bank for Turn 2 parallax
  const headland = Math.exp(-(Math.pow((x - (riverCenterX(-64) + 23)) / 10, 2) + Math.pow((z + 64) / 11, 2))) * 11.5;

  const baseValley = -2.4 + wallT * (14.5 + ridge * 23 + n1 * 4.5 + n4 * 1.4) + farPeakBoost;
  return baseValley + backMountains + peakL + peakR + sideCrag1 + sideCrag2 + sideCrag3 + headland;
}

// 9-point footprint check so neither the camera center nor near-plane corners pierce terrain
function sampleMaxTerrainFootprint(x, z, radius = 3.6) {
  let maxY = Math.max(0, sampleTerrainHeight(x, z));
  const diag = radius * 0.7071;
  const offsets = [
    [radius, 0], [-radius, 0], [0, radius], [0, -radius],
    [diag, diag], [-diag, diag], [diag, -diag], [-diag, -diag],
  ];
  for (let i = 0; i < offsets.length; i++) {
    const h = sampleTerrainHeight(x + offsets[i][0], z + offsets[i][1]);
    if (h > maxY) maxY = h;
  }
  return maxY;
}

function catmullRom3(p0, p1, p2, p3, t, out) {
  const t2 = t * t;
  const t3 = t2 * t;
  const c0 = -0.5 * t3 + t2 - 0.5 * t;
  const c1 = 1.5 * t3 - 2.5 * t2 + 1.0;
  const c2 = -1.5 * t3 + 2.0 * t2 + 0.5 * t;
  const c3 = 0.5 * t3 - 0.5 * t2;
  out.x = p0.x * c0 + p1.x * c1 + p2.x * c2 + p3.x * c3;
  out.y = p0.y * c0 + p1.y * c1 + p2.y * c2 + p3.y * c3;
  out.z = p0.z * c0 + p1.z * c1 + p2.z * c2 + p3.z * c3;
  return out;
}

function sampleSpline(points, u, out) {
  const n = points.length;
  const clamped = clamp01(u);
  const segCount = n - 1;
  const scaled = clamped * segCount;
  const i = Math.min(segCount - 1, Math.floor(scaled));
  const localT = scaled - i;
  const p0 = points[Math.max(0, i - 1)];
  const p1 = points[i];
  const p2 = points[Math.min(n - 1, i + 1)];
  const p3 = points[Math.min(n - 1, i + 2)];
  return catmullRom3(p0, p1, p2, p3, localT, out);
}

function buildCameraKeyframes() {
  // All waypoints stay strictly centered over the open lake/valley channel
  const pts = [
    { z: 88, dx: -1.0, y: 22.5 },  // Act I: High distant approach to the mountain silhouettes
    { z: 54, dx: 1.5, y: 16.5 },   // Slow descend into the canyon
    { z: 22, dx: -5.5, y: 10.6 },  // Entering Turn 1 (left bank)
    { z: -12, dx: -6.5, y: 8.6 },  // Gliding over lake beside 3D "Audacity presenta"
    { z: -46, dx: 4.5, y: 8.0 },   // Sweeping right bank across mirror water
    { z: -78, dx: 3.5, y: 8.8 },   // Gliding beside 3D "Con total orgullo"
    { z: -98, dx: 0.0, y: 11.4 },  // Rising symmetrically toward twin peaks
    { z: -102, dx: 0.0, y: 12.6 }, // Final rest position facing 3D "Made3dStudio BETA 0.2.6" at z=-130
  ];
  return pts.map((p) => {
    const x = riverCenterX(p.z) + p.dx;
    const minSafeY = sampleMaxTerrainFootprint(x, p.z, 3.6) + 5.6;
    return new Vec3(x, Math.max(p.y, minSafeY), p.z);
  });
}

/**
 * Pure helper computing world positions of all three 3D extruded text monuments.
 * Exported implicitly via scene construction and reused for tree exclusion.
 */
function buildTitleAnchors() {
  const passX = riverCenterX(-152);
  return {
    audacity: {
      pos: new Vec3(riverCenterX(-12) - 2.2, 9.6, -34),
      lookFrom: new Vec3(riverCenterX(-12) - 6.5, 8.6, -12),
    },
    pride: {
      pos: new Vec3(riverCenterX(-78) + 1.8, 9.8, -100),
      lookFrom: new Vec3(riverCenterX(-78) + 3.5, 8.8, -78),
    },
    brand: {
      pos: new Vec3(passX, 13.0, -130),
      lookFrom: new Vec3(passX, 12.6, -102),
    },
  };
}

function enforceCameraCollision(pos, target, treeColliders) {
  // 1) Keep strictly above terrain & lake footprint
  const terrainFloor = sampleMaxTerrainFootprint(pos.x, pos.z, 3.6) + 5.2;
  if (pos.y < terrainFloor) pos.y = terrainFloor;

  // Also lift gently if near forward ray hits rising rock
  const fx = target.x - pos.x;
  const fz = target.z - pos.z;
  const fLen = Math.hypot(fx, fz) || 1;
  const aheadY = sampleTerrainHeight(pos.x + (fx / fLen) * 4.5, pos.z + (fz / fLen) * 4.5) + 4.4;
  if (pos.y < aheadY) pos.y = lerp(pos.y, aheadY, 0.55);

  // 2) Keep clear of every placed pine tree crown/trunk
  if (treeColliders && treeColliders.length) {
    const safeR = 4.8;
    const safeR2 = safeR * safeR;
    for (let i = 0; i < treeColliders.length; i++) {
      const tr = treeColliders[i];
      const dx = pos.x - tr.x;
      const dz = pos.z - tr.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < safeR2 && pos.y < tr.topY + 3.0) {
        pos.y = tr.topY + 3.0;
      }
    }
  }
}

function evaluateCameraState(elapsedMs, timeline, keyframes, anchors, treeColliders, outPos, outTarget) {
  const flightProgress = clamp01(elapsedMs / Math.max(1, timeline.holdStartMs));
  const u = smoothstep(0, 0.14, flightProgress) * 0.08 + easeInOutCubic(flightProgress) * 0.92;
  const clampedU = Math.min(1, u);

  sampleSpline(keyframes, clampedU, outPos);

  const lookAheadU = Math.min(1, clampedU + 0.07);
  sampleSpline(keyframes, lookAheadU, outTarget);

  const passX = anchors.brand.pos.x;

  // Gently aim camera toward each 3D text monument as it comes into view
  const audW = smoothstep(5600, 7400, elapsedMs) * (1 - smoothstep(11500, 13200, elapsedMs));
  const priW = smoothstep(12600, 14400, elapsedMs) * (1 - smoothstep(18200, 20000, elapsedMs));
  const brdW = smoothstep(19200, 22400, elapsedMs);
  const startGaze = 1 - smoothstep(0, 0.24, flightProgress);

  outTarget.x = lerp(outTarget.x, passX, startGaze * 0.5);
  outTarget.y = lerp(outTarget.y - 0.6, 13.0, startGaze * 0.5);
  outTarget.z = lerp(outTarget.z - 6, -148, startGaze * 0.5);

  if (audW > 0.001) {
    outTarget.x = lerp(outTarget.x, anchors.audacity.pos.x, audW * 0.85);
    outTarget.y = lerp(outTarget.y, anchors.audacity.pos.y, audW * 0.85);
    outTarget.z = lerp(outTarget.z, anchors.audacity.pos.z, audW * 0.85);
  }
  if (priW > 0.001) {
    outTarget.x = lerp(outTarget.x, anchors.pride.pos.x, priW * 0.85);
    outTarget.y = lerp(outTarget.y, anchors.pride.pos.y, priW * 0.85);
    outTarget.z = lerp(outTarget.z, anchors.pride.pos.z, priW * 0.85);
  }
  if (brdW > 0.001) {
    outTarget.x = lerp(outTarget.x, anchors.brand.pos.x, brdW);
    outTarget.y = lerp(outTarget.y, anchors.brand.pos.y, brdW);
    outTarget.z = lerp(outTarget.z, anchors.brand.pos.z, brdW);
  }

  // Natural banking roll into turns, completely level when stopped on final 3D title
  const prevPos = new Vec3();
  const nextPos = new Vec3();
  sampleSpline(keyframes, Math.max(0, clampedU - 0.02), prevPos);
  sampleSpline(keyframes, Math.min(1, clampedU + 0.02), nextPos);
  const lateralDelta = nextPos.x - prevPos.x;
  const roll = -Math.max(-0.19, Math.min(0.19, lateralDelta * 0.055)) * (1 - brdW);

  // Final stop -> sudden exponential zoom-in stopping safely BEFORE piercing the 3D text!
  let fov = lerp(50, 56, smoothstep(0.18, 0.65, flightProgress));
  fov = lerp(fov, 48, smoothstep(0.76, 1.0, flightProgress));
  let zoomT = 0;
  if (elapsedMs >= timeline.zoomStartMs) {
    zoomT = clamp01(
      (elapsedMs - timeline.zoomStartMs) / Math.max(1, timeline.blackoutStartMs - timeline.zoomStartMs)
    );
    const zEase = easeInExpo(zoomT);
    const dirX = anchors.brand.pos.x - outPos.x;
    const dirY = anchors.brand.pos.y - outPos.y;
    const dirZ = anchors.brand.pos.z - outPos.z;
    const dist = Math.hypot(dirX, dirY, dirZ) || 1;
    // Stop strictly 9.5 units in front of the 3D extruded letters so nothing ever clips!
    const maxAdvance = Math.max(0, dist - 9.5);
    const step = Math.min(maxAdvance, zEase * 17.5);
    outPos.x += (dirX / dist) * step;
    outPos.y += (dirY / dist) * step;
    outPos.z += (dirZ / dist) * step;
    fov = lerp(fov, 14, zEase);
  }

  enforceCameraCollision(outPos, outTarget, treeColliders);
  return { flightProgress, roll, fov, zoomT };
}

// ============================================================
// PROCEDURAL MADE3D 3D GEOMETRY BUILDERS
// ============================================================

function buildTerrainGeometry() {
  const segX = 112;
  const segZ = 128;
  const width = 260;
  const depth = 290;
  const minX = -width * 0.5;
  const minZ = -182;

  const vertCount = (segX + 1) * (segZ + 1);
  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const colors = new Float32Array(vertCount * 3);
  const indices = new Uint32Array(segX * segZ * 6);

  const eps = 1.4;
  let vi = 0;
  for (let iz = 0; iz <= segZ; iz++) {
    const z = minZ + (iz / segZ) * depth;
    for (let ix = 0; ix <= segX; ix++) {
      const x = minX + (ix / segX) * width;
      const y = sampleTerrainHeight(x, z);

      const hL = sampleTerrainHeight(x - eps, z);
      const hR = sampleTerrainHeight(x + eps, z);
      const hD = sampleTerrainHeight(x, z - eps);
      const hU = sampleTerrainHeight(x, z + eps);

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
      let r = 0.04; let g = 0.07; let b = 0.11;

      if (y < 0.05) {
        r = 0.025; g = 0.05; b = 0.085;
      } else if (y < 2.2) {
        const t = smoothstep(0.05, 2.2, y);
        r = lerp(0.06, 0.09, t);
        g = lerp(0.08, 0.12, t);
        b = lerp(0.11, 0.15, t);
      } else if (y < 14.5) {
        const rockMix = smoothstep(0.28, 0.56, slope);
        r = lerp(0.065, 0.13, rockMix);
        g = lerp(0.115, 0.16, rockMix);
        b = lerp(0.11, 0.21, rockMix);
      } else if (y < 22.5) {
        const t = smoothstep(14.5, 22.5, y);
        const rockVar = 0.92 + Math.sin(x * 0.21 + z * 0.19) * 0.08;
        r = lerp(0.14, 0.26, t) * rockVar;
        g = lerp(0.17, 0.30, t) * rockVar;
        b = lerp(0.23, 0.39, t) * rockVar;
      } else {
        const snowMix = smoothstep(22.0, 29.0, y) * (1 - smoothstep(0.45, 0.72, slope));
        r = lerp(0.21, 0.56, snowMix);
        g = lerp(0.25, 0.64, snowMix);
        b = lerp(0.34, 0.78, snowMix);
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
  return geo;
}

function buildWaterGeometry() {
  const segX = 44;
  const segZ = 56;
  const width = 128;
  const depth = 270;
  const minX = -width * 0.5;
  const minZ = -170;

  const vertCount = (segX + 1) * (segZ + 1);
  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const indices = new Uint16Array(segX * segZ * 6);

  let vi = 0;
  for (let iz = 0; iz <= segZ; iz++) {
    const z = minZ + (iz / segZ) * depth;
    for (let ix = 0; ix <= segX; ix++) {
      const x = minX + (ix / segX) * width;
      const o = vi * 3;
      positions[o] = x;
      positions[o + 1] = 0;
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
  return { geo, positions, normals, segX, segZ };
}

function updateWaterWaves(water, tSec) {
  const { geo, positions, normals, segX, segZ } = water;
  const count = (segX + 1) * (segZ + 1);
  for (let i = 0; i < count; i++) {
    const o = i * 3;
    const x = positions[o];
    const z = positions[o + 2];
    const w1 = Math.sin(x * 0.24 + z * 0.17 + tSec * 1.25) * 0.12;
    const w2 = Math.cos(x * 0.19 - z * 0.29 - tSec * 0.95) * 0.09;
    positions[o + 1] = w1 + w2;

    const dx = Math.cos(x * 0.24 + z * 0.17 + tSec * 1.25) * 0.06 - Math.sin(x * 0.19 - z * 0.29 - tSec * 0.95) * 0.05;
    const dz = Math.cos(x * 0.24 + z * 0.17 + tSec * 1.25) * 0.045 + Math.sin(x * 0.19 - z * 0.29 - tSec * 0.95) * 0.06;
    const nLen = Math.hypot(-dx, 1, -dz) || 1;
    normals[o] = -dx / nLen;
    normals[o + 1] = 1 / nLen;
    normals[o + 2] = -dz / nLen;
  }
  geo.attributes.position.needsUpdate = true;
  geo.attributes.normal.needsUpdate = true;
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
      Math.min(1, cr * 1.38), Math.min(1, cg * 1.36), Math.min(1, cb * 1.48),
      cr * 0.82, cg * 0.84, cb * 0.88,
      cr * 0.78, cg * 0.8, cb * 0.84
    );
  }
}

function buildPineForestGeometries(keyframes, anchors) {
  const rng = mulberry32(2026026);
  const fPos = [];
  const fNorm = [];
  const fCol = [];
  const tPos = [];
  const tNorm = [];
  const tCol = [];
  const colliders = [];

  // Dense 140-point spline sampling guarantees wide zero-clipping corridor
  const camSamples = [];
  const tmp = new Vec3();
  for (let i = 0; i <= 140; i++) {
    sampleSpline(keyframes, i / 140, tmp);
    camSamples.push([tmp.x, tmp.z]);
  }
  const anchorPts = [anchors.audacity.pos, anchors.pride.pos, anchors.brand.pos];

  const targetCount = 340;
  let placed = 0;
  let attempts = 0;
  const eps = 1.2;

  while (placed < targetCount && attempts < 6500) {
    attempts++;
    const z = -142 + rng() * 234;
    const cx = riverCenterX(z);
    const side = rng() < 0.5 ? -1 : 1;
    const halfW = sampleLakeHalfWidth(z);
    const x = cx + side * (halfW - 0.5 + rng() * 44);
    if (x < -118 || x > 118) continue;

    const y = sampleTerrainHeight(x, z);
    if (y < 0.9 || y > 15.2) continue;

    const gx = sampleTerrainHeight(x + eps, z) - sampleTerrainHeight(x - eps, z);
    const gz = sampleTerrainHeight(x, z + eps) - sampleTerrainHeight(x, z - eps);
    if (Math.hypot(gx, gz) / (2 * eps) > 0.54) continue;

    // Keep wide clear corridor around camera flight spline (radius 11.5)
    let tooClose = false;
    for (let k = 0; k < camSamples.length; k++) {
      const dx = x - camSamples[k][0];
      const dz = z - camSamples[k][1];
      if (dx * dx + dz * dz < 132) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    // Also keep trees clear of the three 3D text monuments
    for (let k = 0; k < anchorPts.length; k++) {
      const dx = x - anchorPts[k].x;
      const dz = z - anchorPts[k].z;
      if (dx * dx + dz * dz < 121) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    const scale = 0.78 + rng() * 0.95;
    const yaw = rng() * Math.PI * 2;
    const tint = 0.8 + rng() * 0.45;
    const cr = 0.055 * tint;
    const cg = 0.115 * tint;
    const cb = 0.125 * tint;

    const trunkH = 2.0 * scale;
    const trunkR = 0.28 * scale;
    pushConeTier(tPos, tNorm, tCol, x, y - 0.3, z, trunkR, trunkH + 0.6, 4, yaw, 0.09, 0.065, 0.055);
    pushConeTier(fPos, fNorm, fCol, x, y + 1.0 * scale, z, 2.2 * scale, 3.6 * scale, 6, yaw, cr, cg, cb);
    pushConeTier(fPos, fNorm, fCol, x, y + 2.8 * scale, z, 1.72 * scale, 3.1 * scale, 6, yaw + 0.5, cr * 1.08, cg * 1.12, cb * 1.16);
    pushConeTier(fPos, fNorm, fCol, x, y + 4.4 * scale, z, 1.2 * scale, 2.6 * scale, 5, yaw + 1.1, cr * 1.22, cg * 1.26, cb * 1.32);

    colliders.push({ x, z, topY: y + 7.0 * scale });
    placed++;
  }

  const foliageGeo = new Geometry();
  foliageGeo.setAttribute('position', new Float32Array(fPos), 3);
  foliageGeo.setAttribute('normal', new Float32Array(fNorm), 3);
  foliageGeo.setAttribute('color', new Float32Array(fCol), 3);

  const trunkGeo = new Geometry();
  trunkGeo.setAttribute('position', new Float32Array(tPos), 3);
  trunkGeo.setAttribute('normal', new Float32Array(tNorm), 3);
  trunkGeo.setAttribute('color', new Float32Array(tCol), 3);

  return { foliageGeo, trunkGeo, colliders, count: placed };
}

function buildSkyDomeGeometry() {
  const geo = new SphereGeometry(280, 28, 18);
  const pos = geo.attributes.position.array;
  const count = geo.attributes.position.count;
  const colors = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    const o = i * 3;
    const ny = clamp01((pos[o + 1] / 280 + 0.12) / 1.12);
    const r = lerp(0.14, 0.025, Math.pow(ny, 0.65));
    const g = lerp(0.20, 0.04, Math.pow(ny, 0.65));
    const b = lerp(0.32, 0.085, Math.pow(ny, 0.58));
    colors[o] = r;
    colors[o + 1] = g;
    colors[o + 2] = b;
  }
  geo.setAttribute('color', colors, 3);
  return geo;
}

function buildStarfieldGeometry() {
  const rng = mulberry32(92026);
  const starCount = 240;
  const positions = new Float32Array(starCount * 9);
  const colors = new Float32Array(starCount * 9);

  for (let i = 0; i < starCount; i++) {
    const theta = rng() * Math.PI * 2;
    const phi = 0.08 + rng() * 1.12;
    const rad = 252;
    const sx = Math.cos(theta) * Math.cos(phi) * rad;
    const sy = Math.sin(phi) * rad + 6;
    const sz = Math.sin(theta) * Math.cos(phi) * rad - 30;

    const size = 0.42 + rng() * 0.72;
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
  return geo;
}

function createExtrudedTextMesh(text, { size, depth, fontFamily, color, emissive, metalness, roughness }) {
  const geo = new TextGeometry(text, {
    size,
    depth,
    fontFamily,
    fontWeight: '700',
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
    shininess: 92,
    specular: 0.95,
    transparent: true,
    opacity: 0,
    fog: false,
    side: 'double',
  });
  const mesh = new Mesh(geo, mat);
  mesh.visible = false;
  return { mesh, geo, mat };
}

// ============================================================
// MADE3D WEBGL2 SCENE RENDERER (WITH TRUE 3D EXTRUDED TEXT)
// ============================================================

function createMade3DCinematicRenderer(canvas, win, keyframes, anchors, versionText) {
  let renderer = null;
  let gl = null;
  try {
    if (!canvas || typeof canvas.getContext !== 'function') return null;
    renderer = new Renderer({
      canvas,
      backend: 'webgl2',
      antialias: true,
      alpha: false,
      pixelRatio: Math.min(2, Math.max(1, Number(win?.devicePixelRatio) || 1)),
    });
    gl = renderer?.backend?.gl || null;
  } catch (_) {
    try { renderer?.dispose?.(); } catch (__) {}
    return null;
  }

  const scene = new Scene();
  scene.background = new Color('#080d17');
  scene.fog = new FogExp2('#1d2c44', 0.0085);

  const camera = new PerspectiveCamera(52, 16 / 9, 0.5, 420);

  const ambient = new AmbientLight('#4a628a', 0.6);
  const moonLight = new DirectionalLight('#bfd6ff', 1.4);
  moonLight.position.set(anchors.brand.pos.x + 8, 56, -150);
  moonLight.target.set(riverCenterX(-40), 0, -25);

  const rimLight = new DirectionalLight('#4a79b8', 0.68);
  rimLight.position.set(-48, 22, 40);
  rimLight.target.set(0, 6, -40);

  const passGlow = new PointLight('#7da8f0', 48, 120, 1.3);
  passGlow.position.set(anchors.brand.pos.x, 22, -138);

  // Dedicated traveling light illuminating the extruded 3D text bevels
  const textLight = new PointLight('#dbeafe', 0, 48, 1.1);
  scene.add(ambient, moonLight, rimLight, passGlow, textLight);

  // Sky dome, stars & moon
  const skyGeo = buildSkyDomeGeometry();
  const skyMat = new BasicMaterial({ vertexColors: true, side: 'back', fog: false, depthWrite: false });
  const skyMesh = new Mesh(skyGeo, skyMat);
  skyMesh.frustumCulled = false;
  scene.add(skyMesh);

  const starsGeo = buildStarfieldGeometry();
  const starsMat = new BasicMaterial({
    vertexColors: true,
    side: 'double',
    fog: false,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const starsMesh = new Mesh(starsGeo, starsMat);
  starsMesh.frustumCulled = false;
  scene.add(starsMesh);

  const passX = anchors.brand.pos.x;
  const moonGeo = new SphereGeometry(8.5, 22, 16);
  const moonMat = new BasicMaterial({ color: '#e8f1ff', fog: false });
  const moonMesh = new Mesh(moonGeo, moonMat);
  moonMesh.position.set(passX + 2, 44, -205);
  scene.add(moonMesh);

  const haloGeo = new SphereGeometry(26, 18, 12);
  const haloMat = new BasicMaterial({
    color: '#6b94d9',
    transparent: true,
    opacity: 0.16,
    blending: 'additive',
    fog: false,
    depthWrite: false,
  });
  const haloMesh = new Mesh(haloGeo, haloMat);
  haloMesh.position.copy(moonMesh.position);
  scene.add(haloMesh);

  // Sculpted alpine terrain
  const terrainGeo = buildTerrainGeometry();
  const terrainMat = new StandardMaterial({
    color: '#d4dfee',
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.04,
    shininess: 8,
    specular: 0.14,
  });
  scene.add(new Mesh(terrainGeo, terrainMat));

  // Animated alpine lake
  const water = buildWaterGeometry();
  const waterMat = new StandardMaterial({
    color: '#0b1e33',
    roughness: 0.15,
    metalness: 0.62,
    shininess: 112,
    specular: 0.95,
  });
  scene.add(new Mesh(water.geo, waterMat));

  // Pine forest with wide collision corridor
  const forest = buildPineForestGeometries(keyframes, anchors);
  const foliageMat = new StandardMaterial({
    color: '#d6e5e0',
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.0,
    shininess: 0,
    side: 'double',
  });
  const trunkMat = new StandardMaterial({
    color: '#c8bfb8',
    vertexColors: true,
    roughness: 0.96,
    metalness: 0.0,
    shininess: 0,
  });
  scene.add(new Mesh(forest.foliageGeo, foliageMat), new Mesh(forest.trunkGeo, trunkMat));

  // Soft low drifting mist ribbons
  const mistGeo = new PlaneGeometry(58, 28, 1, 1);
  const mistMat = new BasicMaterial({
    color: '#6b86b0',
    transparent: true,
    opacity: 0.075,
    depthWrite: false,
    side: 'double',
    fog: true,
  });
  const mistMeshes = [];
  const rng = mulberry32(42026);
  for (let i = 0; i < 12; i++) {
    const mz = 48 - i * 16.5;
    const mx = riverCenterX(mz) + (rng() - 0.5) * 14;
    const mesh = new Mesh(mistGeo, mistMat);
    mesh.position.set(mx, 1.4 + rng() * 3.8, mz);
    mesh.rotation.x = -Math.PI * 0.5;
    mesh.rotation.z = (rng() - 0.5) * 0.6;
    const s = 0.75 + rng() * 0.75;
    mesh.scale.set(s, s * 0.85, 1);
    mesh.userData = { baseX: mx, speed: 0.32 + rng() * 0.4, phase: rng() * Math.PI * 2 };
    scene.add(mesh);
    mistMeshes.push(mesh);
  }

  // Helper: Made3D's lookAt points -Z at target, while TextGeometry front faces point +Z.
  // Pointing -Z directly away from eyePos guarantees readable, non-mirrored 3D lettering.
  const orientTextToward = (mesh, eyePos) => {
    const p = mesh.position;
    mesh.lookAt(p.x * 2 - eyePos.x, p.y * 2 - eyePos.y, p.z * 2 - eyePos.z);
  };

  // Real extruded 3D text monuments built with Made3D TextGeometry
  const text3DAudacity = createExtrudedTextMesh('Audacity presenta', {
    size: 1.75,
    depth: 0.42,
    fontFamily: 'Plus Jakarta Sans, -apple-system, BlinkMacSystemFont, sans-serif',
    color: '#eef4ff',
    emissive: '#3e629c',
    metalness: 0.62,
    roughness: 0.28,
  });
  text3DAudacity.mesh.position.copy(anchors.audacity.pos);
  orientTextToward(text3DAudacity.mesh, anchors.audacity.lookFrom);
  scene.add(text3DAudacity.mesh);

  const text3DPride = createExtrudedTextMesh('Con total orgullo', {
    size: 1.75,
    depth: 0.42,
    fontFamily: 'Plus Jakarta Sans, -apple-system, BlinkMacSystemFont, sans-serif',
    color: '#eef4ff',
    emissive: '#3e629c',
    metalness: 0.62,
    roughness: 0.28,
  });
  text3DPride.mesh.position.copy(anchors.pride.pos);
  orientTextToward(text3DPride.mesh, anchors.pride.lookFrom);
  scene.add(text3DPride.mesh);

  const text3DBrand = createExtrudedTextMesh('Made3dStudio', {
    size: 2.95,
    depth: 0.66,
    fontFamily: 'Chakra Petch, Plus Jakarta Sans, sans-serif',
    color: '#f5f8ff',
    emissive: '#4772b3',
    metalness: 0.72,
    roughness: 0.22,
  });
  text3DBrand.mesh.position.set(anchors.brand.pos.x, anchors.brand.pos.y + 1.55, anchors.brand.pos.z);
  orientTextToward(text3DBrand.mesh, anchors.brand.lookFrom);
  scene.add(text3DBrand.mesh);

  const text3DVersion = createExtrudedTextMesh(`BETA ${versionText}`, {
    size: 1.38,
    depth: 0.44,
    fontFamily: 'JetBrains Mono, Plus Jakarta Sans, monospace',
    color: '#dce9ff',
    emissive: '#4772b3',
    metalness: 0.68,
    roughness: 0.26,
  });
  text3DVersion.mesh.position.set(anchors.brand.pos.x, anchors.brand.pos.y - 1.45, anchors.brand.pos.z);
  orientTextToward(text3DVersion.mesh, anchors.brand.lookFrom);
  scene.add(text3DVersion.mesh);

  const camPos = new Vec3();
  const camTarget = new Vec3();
  const upVec = new Vec3(0, 1, 0);
  const lookMat = new Mat4();
  const fogStartCol = new Color('#1f2f4a');
  const fogDarkCol = new Color('#050912');
  const bgStartCol = new Color('#10192b');
  const bgDarkCol = new Color('#020408');

  let lastW = 0;
  let lastH = 0;
  let lastRawW = 0;
  let lastRawH = 0;
  const syncSize = () => {
    const vp = resolveCinematicViewportSize(win, null);
    const layout = computeCinematicViewportLayout(vp.width, vp.height);
    if (layout.stageW === lastW && layout.stageH === lastH && layout.rawW === lastRawW && layout.rawH === lastRawH) return;
    lastW = layout.stageW;
    lastH = layout.stageH;
    lastRawW = layout.rawW;
    lastRawH = layout.rawH;
    renderer.setSize(layout.stageW, layout.stageH, false);
    camera.aspect = layout.aspect;
    camera.updateProjection();
  };

  const computeTitleAlpha = (elapsedMs, spec) => {
    if (elapsedMs < spec.startMs || elapsedMs > spec.endMs) return 0;
    if (elapsedMs < spec.peakInMs) return smoothstep(spec.startMs, spec.peakInMs, elapsedMs);
    if (elapsedMs > spec.fadeOutStartMs) return 1 - smoothstep(spec.fadeOutStartMs, spec.endMs, elapsedMs);
    return 1;
  };

  return {
    mode: 'webgl2',
    render(elapsedMs, timeline) {
      syncSize();
      const tSec = elapsedMs * 0.001;
      const state = evaluateCameraState(elapsedMs, timeline, keyframes, anchors, forest.colliders, camPos, camTarget);

      camera.position.copy(camPos);
      upVec.set(Math.sin(state.roll), Math.cos(state.roll), 0);
      lookMat.lookAt(camPos, camTarget, upVec);
      camera.quaternion.setFromRotationMatrix(lookMat);
      camera.fov = computeCinematicFov(state.fov, camera.aspect);
      camera.updateProjection();

      skyMesh.position.set(camPos.x, 0, camPos.z);
      starsMesh.position.set(camPos.x, 0, camPos.z);

      // Progressive atmospheric darkening
      const darken = smoothstep(0.08, 0.88, state.flightProgress);
      const deepDark = smoothstep(0.75, 1.0, state.flightProgress);
      scene.fog.color.set(
        lerp(fogStartCol.r, fogDarkCol.r, darken),
        lerp(fogStartCol.g, fogDarkCol.g, darken),
        lerp(fogStartCol.b, fogDarkCol.b, darken)
      );
      scene.fog.density = lerp(0.0078, 0.0138, darken) + state.zoomT * 0.012;

      scene.background.set(
        lerp(bgStartCol.r, bgDarkCol.r, darken),
        lerp(bgStartCol.g, bgDarkCol.g, darken),
        lerp(bgStartCol.b, bgDarkCol.b, darken)
      );

      ambient.intensity = lerp(0.62, 0.16, darken);
      moonLight.intensity = lerp(1.42, 0.74, darken);
      rimLight.intensity = lerp(0.72, 0.36, darken);
      passGlow.intensity = lerp(52, 28, deepDark);
      starsMat.opacity = lerp(0.28, 0.88, darken);
      haloMat.opacity = lerp(0.2, 0.12, deepDark);
      mistMat.opacity = lerp(0.09, 0.055, darken);

      // Animate 3D extruded text visibility, subtle hover & metallic rim light
      const aAud = computeTitleAlpha(elapsedMs, timeline.titles[0]);
      text3DAudacity.mesh.visible = aAud > 0.01;
      text3DAudacity.mat.setOpacity(aAud);
      text3DAudacity.mesh.position.y = anchors.audacity.pos.y + Math.sin(tSec * 1.1) * 0.14;
      orientTextToward(text3DAudacity.mesh, camPos);

      const aPri = computeTitleAlpha(elapsedMs, timeline.titles[1]);
      text3DPride.mesh.visible = aPri > 0.01;
      text3DPride.mat.setOpacity(aPri);
      text3DPride.mesh.position.y = anchors.pride.pos.y + Math.sin(tSec * 1.1 + 1.4) * 0.14;
      orientTextToward(text3DPride.mesh, camPos);

      const aBrd = computeTitleAlpha(elapsedMs, timeline.titles[2]);
      text3DBrand.mesh.visible = aBrd > 0.01;
      text3DVersion.mesh.visible = aBrd > 0.01;
      text3DBrand.mat.setOpacity(aBrd);
      text3DVersion.mat.setOpacity(aBrd);
      // Slight gentle drift until camera halts, then rock solid for dramatic zoom-in
      const floatAmt = 1 - smoothstep(timeline.holdStartMs - 1400, timeline.holdStartMs, elapsedMs);
      const bob = Math.sin(tSec * 1.0) * 0.16 * floatAmt;
      text3DBrand.mesh.position.y = anchors.brand.pos.y + 1.55 + bob;
      text3DVersion.mesh.position.y = anchors.brand.pos.y - 1.45 + bob;

      // Place traveling key light softly in front of whichever 3D text is active
      if (aBrd >= aAud && aBrd >= aPri && aBrd > 0.01) {
        textLight.intensity = 38 * aBrd;
        textLight.position.set(
          anchors.brand.pos.x + Math.sin(tSec * 0.85) * 4.5,
          anchors.brand.pos.y + 2.5,
          anchors.brand.pos.z + 9.0
        );
      } else if (aPri >= aAud && aPri > 0.01) {
        textLight.intensity = 30 * aPri;
        textLight.position.set(
          anchors.pride.pos.x + Math.sin(tSec * 0.9) * 3.5,
          anchors.pride.pos.y + 2.2,
          anchors.pride.pos.z + 7.5
        );
      } else if (aAud > 0.01) {
        textLight.intensity = 30 * aAud;
        textLight.position.set(
          anchors.audacity.pos.x + Math.sin(tSec * 0.9) * 3.5,
          anchors.audacity.pos.y + 2.2,
          anchors.audacity.pos.z + 7.5
        );
      } else {
        textLight.intensity = 0;
      }

      for (let i = 0; i < mistMeshes.length; i++) {
        const m = mistMeshes[i];
        m.position.x = m.userData.baseX + Math.sin(tSec * m.userData.speed + m.userData.phase) * 5.2;
      }
      updateWaterWaves(water, tSec);

      renderer.render(scene, camera);
      return state;
    },
    dispose() {
      try {
        renderer?.disposeObject?.(scene);
        skyGeo?.dispose?.();
        starsGeo?.dispose?.();
        moonGeo?.dispose?.();
        haloGeo?.dispose?.();
        terrainGeo?.dispose?.();
        water.geo?.dispose?.();
        forest.foliageGeo?.dispose?.();
        forest.trunkGeo?.dispose?.();
        mistGeo?.dispose?.();
        text3DAudacity.geo?.dispose?.();
        text3DPride.geo?.dispose?.();
        text3DBrand.geo?.dispose?.();
        text3DVersion.geo?.dispose?.();
        renderer?.dispose?.();
        gl?.getExtension?.('WEBGL_lose_context')?.loseContext?.();
      } catch (_) {}
    },
  };
}

// ============================================================
// EXPANDED REAL-TIME 3D ALPINE CINEMATIC (560×640, ZERO CLIPPING)
// ============================================================

function createCinematicAuroraVeil(doc, anchors) {
  if (!doc || typeof doc.createElement !== 'function') return null;
  const cv = doc.createElement('canvas');
  cv.width = 512;
  cv.height = 192;
  const ctx = cv.getContext?.('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, cv.width, cv.height);
  // Cortina sedosa pre-renderizada (cero costo por fotograma): menta-aguamarina -> lavanda -> rosa suave
  const drawRibbon = (yBase, amp, freq, phase, height, alphaScale, palette) => {
    for (let x = 0; x < cv.width; x += 2) {
      const u = x / cv.width;
      const envX = Math.sin(u * Math.PI);
      const envFade = envX * envX;
      if (envFade < 0.01) continue;
      const waveY = yBase + Math.sin(u * Math.PI * freq + phase) * amp + Math.cos(u * Math.PI * (freq * 1.9) - phase) * (amp * 0.35);
      const rays = 0.55 + 0.45 * Math.sin(u * 46 + phase) * Math.sin(u * 23 - phase * 0.7);
      const a = envFade * rays * alphaScale;
      if (a < 0.01) continue;
      const g = ctx.createLinearGradient(0, waveY, 0, waveY - height);
      g.addColorStop(0.0, `rgba(${palette[0]}, 0)`);
      g.addColorStop(0.10, `rgba(${palette[0]}, ${(a * 0.72).toFixed(3)})`);
      g.addColorStop(0.36, `rgba(${palette[1]}, ${(a * 0.52).toFixed(3)})`);
      g.addColorStop(0.76, `rgba(${palette[2]}, ${(a * 0.24).toFixed(3)})`);
      g.addColorStop(1.0, `rgba(${palette[2]}, 0)`);
      ctx.fillStyle = g;
      ctx.fillRect(x, Math.max(0, waveY - height), 2.5, height);
    }
  };
  drawRibbon(156, 18, 2.2, 0.5, 118, 0.62, ['110,231,196', '139,124,246', '232,121,192']);
  drawRibbon(142, 14, 3.0, 2.1, 96, 0.42, ['125,211,252', '167,139,250', '244,114,182']);

  const tex = new Texture(cv, {
    colorSpace: 'srgb',
    flipY: true,
    wrapS: 'clamp',
    wrapT: 'clamp',
    minFilter: 'linear',
    magFilter: 'linear',
  });
  const geo = new PlaneGeometry(760, 210, 24, 1);
  const posAttr = geo.attributes.position.array;
  for (let i = 0; i < geo.attributes.position.count; i++) {
    const o = i * 3;
    const x = posAttr[o];
    const t = x / 380;
    posAttr[o + 2] = t * t * 92;
  }
  geo.computeNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();

  const mat = new BasicMaterial({
    map: tex,
    color: 0xffffff,
    transparent: true,
    opacity: 0.44,
    blending: 'additive',
    side: 'double',
    depthWrite: false,
    fog: false,
  });
  const mesh = new Mesh(geo, mat);
  mesh.position.set(anchors.passX - 6, 128, -360);
  mesh.frustumCulled = false;
  return { mesh, geo, mat, tex };
}

function createCinematicShootingStar3D() {
  const group = new Object3D();
  group.visible = false;

  // Bright pearl-white meteor core
  const headGeo = new SphereGeometry(1.15, 10, 8);
  const headMat = new BasicMaterial({
    color: 0xfff8ff,
    transparent: true,
    opacity: 0,
    blending: 'additive',
    depthWrite: false,
    fog: false,
  });
  const headMesh = new Mesh(headGeo, headMat);
  headMesh.frustumCulled = false;
  group.add(headMesh);

  // Soft lavender coma halo around the head
  const haloGeo = new SphereGeometry(2.9, 10, 8);
  const haloMat = new BasicMaterial({
    color: 0xc4b5fd,
    transparent: true,
    opacity: 0,
    blending: 'additive',
    depthWrite: false,
    fog: false,
  });
  const haloMesh = new Mesh(haloGeo, haloMat);
  haloMesh.frustumCulled = false;
  group.add(haloMesh);

  // Crossed tapered 3D ribbon trail extending along +Z (behind head when using lookAt toward velocity)
  const buildTailGeo = (len, headHalfW, segments) => {
    const vertsPerPlane = (segments + 1) * 2;
    const positions = new Float32Array(vertsPerPlane * 2 * 3);
    const colors = new Float32Array(vertsPerPlane * 2 * 3);
    const indices = [];

    const writePlane = (planeIdx, vertical) => {
      const baseV = planeIdx * vertsPerPlane;
      for (let i = 0; i <= segments; i++) {
        const u = i / segments; // 0 = head, 1 = tail tip
        const z = u * len;
        const hw = headHalfW * Math.pow(1 - u, 1.35);
        // Pearl white -> lavender -> faint twilight teal -> 0 (vanishes cleanly in additive blend)
        const fade = Math.pow(1 - u, 1.85);
        const r = lerp(1.0, 0.56, Math.min(1, u * 1.4)) * fade;
        const g = lerp(0.97, 0.78, u) * fade;
        const b = lerp(1.0, 0.96, u) * fade;

        for (let s = 0; s < 2; s++) {
          const sign = s === 0 ? -1 : 1;
          const vIdx = baseV + i * 2 + s;
          const o = vIdx * 3;
          positions[o] = vertical ? 0 : sign * hw;
          positions[o + 1] = vertical ? sign * hw : 0;
          positions[o + 2] = z;
          colors[o] = r;
          colors[o + 1] = g;
          colors[o + 2] = b;
        }
        if (i < segments) {
          const a = baseV + i * 2;
          const b0 = a + 1;
          const c = a + 2;
          const d = a + 3;
          indices.push(a, c, b0, b0, c, d);
        }
      }
    };

    writePlane(0, false);
    writePlane(1, true);

    const geo = new Geometry();
    geo.setAttribute('position', positions, 3);
    geo.setAttribute('color', colors, 3);
    geo.setIndex(new Uint16Array(indices));
    geo.computeNormals();
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    return geo;
  };

  const tailCoreGeo = buildTailGeo(78, 0.95, 10);
  const tailCoreMat = new BasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0,
    blending: 'additive',
    side: 'double',
    depthWrite: false,
    fog: false,
  });
  const tailCoreMesh = new Mesh(tailCoreGeo, tailCoreMat);
  tailCoreMesh.frustumCulled = false;
  group.add(tailCoreMesh);

  const tailGlowGeo = buildTailGeo(96, 2.55, 10);
  const tailGlowMat = new BasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0,
    blending: 'additive',
    side: 'double',
    depthWrite: false,
    fog: false,
  });
  const tailGlowMesh = new Mesh(tailGlowGeo, tailGlowMat);
  tailGlowMesh.frustumCulled = false;
  group.add(tailGlowMesh);

  const arcs = [
    // Cycle 0: high across the distant northern ridge during the opening approach
    { start: [-135, 146, -292], end: [95, 92, -304] },
    // Cycle 1: sweeping across the left aurora curtain while rounding Monolith B
    { start: [-225, 120, -238], end: [-24, 78, -308] },
    // Cycle 2+: soaring cleanly above the moon & twin peaks in the Grand Sanctuary
    { start: [-98, 92, -312], end: [82, 62, -316] },
  ];

  const update = (elapsedMs, fadeScale = 1) => {
    const cycleMs = 9500;
    const localMs = elapsedMs % cycleMs;
    if (localMs <= 1800 || localMs >= 3100 || fadeScale <= 0.01) {
      group.visible = false;
      return;
    }
    const cycleIdx = Math.floor(elapsedMs / cycleMs);
    const arc = arcs[Math.min(cycleIdx, arcs.length - 1)];
    const st = (localMs - 1800) / 1300;
    const fade = Math.sin(st * Math.PI) * fadeScale;

    const px = lerp(arc.start[0], arc.end[0], st);
    const py = lerp(arc.start[1], arc.end[1], st) - Math.sin(st * Math.PI) * 3.5;
    const pz = lerp(arc.start[2], arc.end[2], st);

    const dx = arc.end[0] - arc.start[0];
    const dy = arc.end[1] - arc.start[1];
    const dz = arc.end[2] - arc.start[2];

    group.position.set(px, py, pz);
    group.lookAt(px + dx, py + dy, pz + dz);
    group.visible = true;

    headMat.opacity = Math.min(1, fade * 0.96);
    haloMat.opacity = Math.min(1, fade * 0.42);
    tailCoreMat.opacity = Math.min(1, fade * 0.88);
    tailGlowMat.opacity = Math.min(1, fade * 0.36);
  };

  const dispose = () => {
    headGeo.dispose?.();
    haloGeo.dispose?.();
    tailCoreGeo.dispose?.();
    tailGlowGeo.dispose?.();
  };

  return { group, update, dispose };
}

function createExpandedCinematicRenderer(canvas, win, version, { doc = null, onLayout = null } = {}) {
  if (!canvas || typeof canvas.getContext !== 'function') return null;

  let renderer = null;
  let gl = null;
  const nav = win?.navigator || (typeof navigator !== 'undefined' ? navigator : null);
  const ua = String(nav?.userAgent || '');
  const isCoarseMobile =
    /Android|iPhone|iPad|iPod|Mobile/i.test(ua) ||
    (typeof win?.matchMedia === 'function' && win.matchMedia('(pointer: coarse)').matches);
  const deviceMemGb = Number(nav?.deviceMemory) || 0;
  const cpuCores = Number(nav?.hardwareConcurrency) || 0;
  const saveData = Boolean(nav?.connection?.saveData);
  const rawDpr = Number(win?.devicePixelRatio) || 1;
  const initPixelRatio = isCoarseMobile
    ? Math.min(rawDpr, deviceMemGb > 0 && deviceMemGb <= 4 ? 0.9 : 1.15)
    : Math.min(1.75, rawDpr);
  try {
    renderer = new Renderer({
      canvas,
      backend: 'webgl2',
      quality: 'auto',
      antialias: !isCoarseMobile,
      alpha: false,
      colorSpace: 'srgb',
      targetFps: 60,
      pixelRatio: initPixelRatio,
    });
    gl = renderer.gl;
    if (!gl || renderer.isContextLost()) {
      renderer.dispose?.();
      return null;
    }
  } catch (_) {
    return null;
  }

  const isMobileDevice = Boolean(isCoarseMobile || renderer.isMobile || renderer.deviceTier === 'low' || renderer.deviceTier === 'ultra-low');
  const isUltraLowDevice = Boolean(
    renderer.deviceTier === 'ultra-low' ||
    saveData ||
    (deviceMemGb > 0 && deviceMemGb <= 2) ||
    (cpuCores > 0 && cpuCores <= 2)
  );
  const isLowMemDevice = Boolean(
    isUltraLowDevice ||
    (deviceMemGb > 0 && deviceMemGb <= 4) ||
    (isCoarseMobile && (renderer.deviceTier === 'low' || (cpuCores > 0 && cpuCores <= 4)))
  );
  if (isLowMemDevice) {
    renderer.lowEndTextureCap = 512;
  }
  renderer.alwaysScreenCull = isLowMemDevice;
  renderer.sharpUpscale = !isUltraLowDevice;
  renderer.superResolution = !isUltraLowDevice;
  // Adaptive target FPS and internal resolution so every device runs smooth & sharp
  renderer.targetFps = isLowMemDevice ? 30 : (isMobileDevice ? 45 : 60);
  renderer._target = 1000 / renderer.targetFps;
  const baseMinInternalHeight = isUltraLowDevice ? 260 : (isLowMemDevice ? 300 : 380);
  renderer.minInternalHeight = baseMinInternalHeight;
  const cineMinRatio = isUltraLowDevice ? 0.55 : (isLowMemDevice ? 0.68 : 0.85);
  const cineMaxRatio = isUltraLowDevice ? 0.9 : (isLowMemDevice ? 1.15 : Math.min(1.75, rawDpr));
  renderer.maxPixelRatio = Math.min(rawDpr, cineMaxRatio);
  renderer.minPixelRatio = Math.min(renderer.maxPixelRatio, cineMinRatio);
  renderer.pixelRatio = Math.min(renderer.maxPixelRatio, Math.max(renderer.minPixelRatio, isLowMemDevice ? 0.95 : 1.15));

  renderer.neutralLighting = false;
  renderer.shadowsEnabled = !isLowMemDevice;

  let pbr = null;
  let skyGeo = null;
  let starsGeo = null;
  let moonGeo = null;
  let haloGeo = null;
  let coronaGeo = null;
  let auroraVeil = null;
  let shootingStar3D = null;
  let terrainChunked = null;
  let waterGeo = null;
  let foliageChunked = null;
  let trunkChunked = null;
  let mist = null;
  let splashPhysics = null;
  const splashBakeAbort = new AbortController();
  let scene = null;
  let disposed = false;

  const disposePartial = () => {
    disposed = true;
    try {
      splashBakeAbort.abort();
      splashPhysics?.clearAllBakedFluids?.(scene);
      splashPhysics?.reset?.(scene);
      if (scene) renderer?.disposeObject?.(scene);
      pbr?.dispose?.();
      skyGeo?.dispose?.();
      starsGeo?.dispose?.();
      moonGeo?.dispose?.();
      haloGeo?.dispose?.();
      coronaGeo?.dispose?.();
      auroraVeil?.geo?.dispose?.();
      auroraVeil?.tex?.dispose?.();
      shootingStar3D?.dispose?.();
      terrainChunked?.dispose?.();
      waterGeo?.dispose?.();
      foliageChunked?.dispose?.();
      trunkChunked?.dispose?.();
      mist?.mistGeo?.dispose?.();
      renderer?.dispose?.();
    } catch (_) {}
  };

  try {
  // Procedural seamless PBR textures (halved on mobile/low-mem for 4x faster build & 4x less VRAM)
  pbr = createCinematicPbrTextures({ sizeScale: isLowMemDevice ? 0.5 : 1 });

  const anchors = buildCinematicAnchors();
  const act2Specs = buildCinematicShotSpecs(anchors).map((s) => ({ ...s, t: s.t + PRELUDE_DURATION }));
  const shotSpecs = [...buildCinematicPreludeShotSpecs(), ...act2Specs];
  const totalSec = PRELUDE_DURATION + 32.0;
  scene = new Scene();
  scene.background = new Color('#0c0b1d');
  scene.fog = new FogExp2('#15112c', 0.0021);

  const camera = new PerspectiveCamera(shotSpecs[0].fov, 16 / 9, 0.5, 1300);

  // Sky, multi-temperature stars, cratered moon & layered atmospheric glow halo
  skyGeo = buildCinematicSkyDomeGeometry();
  const skyMesh = new Mesh(skyGeo, new BasicMaterial({ vertexColors: true, side: 'back', fog: false, depthWrite: false }));
  skyMesh.position.set(0, 0, 80);
  skyMesh.scale.set(1.6, 1.6, 1.6);
  skyMesh.frustumCulled = false;
  scene.add(skyMesh);

  starsGeo = buildCinematicStarfieldGeometry();
  const starsMat = new BasicMaterial({
    vertexColors: true,
    side: 'double',
    fog: false,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  const starsMesh = new Mesh(starsGeo, starsMat);
  starsMesh.position.set(0, 0, 80);
  starsMesh.scale.set(1.6, 1.6, 1.6);
  starsMesh.frustumCulled = false;
  scene.add(starsMesh);

  moonGeo = new SphereGeometry(24, isLowMemDevice ? 20 : 28, isLowMemDevice ? 14 : 20);
  const moonMesh = new Mesh(
    moonGeo,
    new BasicMaterial({
      color: pbr?.moonTex ? 0xf5f9ff : 0xeaf4ff,
      map: pbr?.moonTex || null,
      fog: false,
    })
  );
  moonMesh.position.copy(anchors.moonPos);
  moonMesh.rotation.y = 0.65;
  moonMesh.frustumCulled = false;
  scene.add(moonMesh);

  haloGeo = new SphereGeometry(50, isLowMemDevice ? 16 : 22, isLowMemDevice ? 12 : 16);
  const haloMat = new BasicMaterial({
    color: 0xb7a8ff,
    transparent: true,
    opacity: 0.18,
    blending: 'additive',
    depthWrite: false,
    fog: false,
  });
  const haloMesh = new Mesh(haloGeo, haloMat);
  haloMesh.position.copy(anchors.moonPos);
  haloMesh.frustumCulled = false;
  scene.add(haloMesh);

  // Outer soft lunar corona for natural atmospheric scattering with compositor bloom
  coronaGeo = new SphereGeometry(92, isLowMemDevice ? 14 : 20, isLowMemDevice ? 10 : 14);
  const coronaMat = new BasicMaterial({
    color: 0x5952b8,
    transparent: true,
    opacity: 0.10,
    blending: 'additive',
    depthWrite: false,
    fog: false,
  });
  const coronaMesh = new Mesh(coronaGeo, coronaMat);
  coronaMesh.position.copy(anchors.moonPos);
  coronaMesh.frustumCulled = false;
  scene.add(coronaMesh);

  // Dreamy translucent 3D aurora veil tucked naturally behind the alpine peaks
  auroraVeil = createCinematicAuroraVeil(doc, anchors);
  if (auroraVeil?.mesh) scene.add(auroraVeil.mesh);

  // Real 3D shooting star soaring through the twilight sky with genuine depth & parallax
  shootingStar3D = createCinematicShootingStar3D();
  scene.add(shootingStar3D.group);

  // Detailed 640×700 alpine labyrinth terrain split into spatial frustum-culled chunks (adaptive density)
  const rawTerrainGeo = buildCinematicTerrainGeometry({ isLowMem: isLowMemDevice, isMobile: isMobileDevice });
  const terrainMat = new StandardMaterial({
    vertexColors: true,
    map: pbr?.terrainDetailTex || null,
    normalMap: pbr?.terrainNormalTex || null,
    normalScale: 1.3,
    roughnessMap: pbr?.terrainRoughnessTex || null,
    roughness: 0.92,
    metalness: 0.06,
    shininess: 28,
    specular: 0.35,
  });
  terrainChunked = createChunkedMeshGroup(rawTerrainGeo, terrainMat, {
    name: 'Montañas (Terreno)',
    chunkSize: 96,
    castShadow: false,
    receiveShadow: !isLowMemDevice,
    tagTerrainOccluders: true,
  });
  scene.add(terrainChunked.group);
  rawTerrainGeo.dispose?.();

  // Compact baked periodic 3D loop for Lago Alpino + GPU ripple micro-detail
  const waterMesh = buildVolumetricAlpineLake({
    waterY: 0,
    sampleTerrainHeight: sampleCinematicTerrainHeight,
    isLowMem: isLowMemDevice,
  });
  applyUpperWaterMaterial(waterMesh.material, {
    isLowMem: isLowMemDevice,
    waterNormalTex: pbr?.waterNormalTex || null,
    waterRoughnessTex: pbr?.waterRoughnessTex || null,
    normalScale: 0.65,
  });
  waterGeo = waterMesh.geometry;
  scene.add(waterMesh);

  // Sub-alpine spruce forest split into spatial frustum-culled chunks (adaptive density)
  const forest = buildCinematicForestMeshes(anchors, { isLowMem: isLowMemDevice, isMobile: isMobileDevice });
  foliageChunked = createChunkedMeshGroup(forest.foliageGeo, forest.foliageMesh.material, {
    name: 'Follaje Pinos',
    chunkSize: 80,
    castShadow: !isLowMemDevice,
    receiveShadow: !isLowMemDevice,
  });
  trunkChunked = createChunkedMeshGroup(forest.trunkGeo, forest.trunkMesh.material, {
    name: 'Troncos Pinos',
    chunkSize: 80,
    castShadow: !isMobileDevice && !isLowMemDevice,
    receiveShadow: !isLowMemDevice,
  });
  scene.add(foliageChunked.group);
  scene.add(trunkChunked.group);
  forest.foliageGeo?.dispose?.();
  forest.trunkGeo?.dispose?.();

  // Feathered volumetric valley mist banks
  mist = buildCinematicMistRibbons(pbr?.mistTex || null);
  for (const m of mist.meshes) scene.add(m);

  // Act I forest river canyon, wooden footbridge, pines, rocks & roaring waterfall (shared Act II PBR!)
  // Titles are rendered as a crisp 2D screen-space overlay for sharp readability and fast low-RAM performance.
  const preludeFolder = buildCinematicPrelude({
    sampleCoreHeight: sampleCinematicTerrainHeight,
    pbr,
    isLowMem: isLowMemDevice,
    isMobile: isMobileDevice,
  });
  const riverWaterMesh = preludeFolder.getObjectByName('Río del Bosque') || null;
  const waterfallCollarMesh = preludeFolder.getObjectByName('Espuma Base Cascada') || null;
  const waterfallSprayMesh = preludeFolder.getObjectByName('Rocío Base Cascada') || null;
  const riverMotesMesh = preludeFolder.getObjectByName('Luciérnagas del Río') || null;
  const bridgeLight = preludeFolder.getObjectByName('Luz Puente') || null;
  const bridgeLightBaseIntensity = bridgeLight?.intensity ?? 26;
  if (riverWaterMesh?.material) {
    applyUpperWaterMaterial(riverWaterMesh.material, {
      isLowMem: isLowMemDevice,
      waterNormalTex: pbr?.waterNormalTex || null,
      waterRoughnessTex: pbr?.waterRoughnessTex || null,
      normalScale: 0.72,
    });
  }
  scene.add(preludeFolder);

  // Real-time baked 3D volumetric liquid covering the ENTIRE cinematic animation (zero flat water planes or quads!)
  splashPhysics = new PhysicsSystem();
  splashPhysics.floorEnabled = false;
  splashPhysics.setQuality(isLowMemDevice ? 'low' : (isMobileDevice ? 'medium' : 'high'));
  let splashBakeMounted = false;
  const inflowNode = preludeFolder.getObjectByName('Nacimiento Río (Inflow)');
  const fallbackCoveredFlows = inflowNode ? [inflowNode] : [];
  const startLiveWaterfallBake = () => {
    const splashBakeFps = isLowMemDevice ? 8 : (isMobileDevice ? 10 : 12);
    bakeFluidSimulation(scene, {
      preset: isLowMemDevice ? 'draft' : (isMobileDevice ? 'draft' : 'medium'),
      durationSec: totalSec,
      preseed: true,
      prewarmFrames: 36,
      fps: splashBakeFps,
      gravity: splashPhysics.gravity,
      floorEnabled: false,
      signal: splashBakeAbort.signal,
      onFrame: ({ frame, meshData, setup, coveredFlows, fps: bFps, resolution }) => {
        if (disposed) return;
        const wrapped = { frames: [meshData] };
        recolorBakedFluidToUpperWater(wrapped);
        attachBakedFluidFlowUvs(wrapped);
        if (!splashBakeMounted) {
          splashBakeMounted = true;
          const entry = splashPhysics.setBakedFluid({
            owner: setup.owner,
            sourceMeshes: setup.sourceMeshes,
            coveredFlows,
            fps: bFps,
            resolution,
            frames: [meshData],
          }, scene);
          applyUpperWaterMaterial(entry?.material, {
            isLowMem: isLowMemDevice,
            waterNormalTex: pbr?.waterNormalTex || null,
            waterRoughnessTex: pbr?.waterRoughnessTex || null,
            normalScale: 0.72,
          });
          splashPhysics.start(scene);
        } else if (frame > 0) {
          splashPhysics.appendBakedFluidFrame(meshData);
        }
      },
    }).catch(() => {});
  };

  // Mount a pre-baked 3D waterfall cache styled identically to the upper lake water
  const mountPrebakedWaterfall = (bakeData) => {
    if (disposed || splashBakeAbort.signal.aborted || !bakeData) return;
    try {
      bakeData.owner = preludeFolder.getObjectByName('Dominio Cascada') || null;
      bakeData.coveredFlows = fallbackCoveredFlows;
      recolorBakedFluidToUpperWater(bakeData);
      attachBakedFluidFlowUvs(bakeData);
      splashBakeMounted = true;
      const entry = splashPhysics.setBakedFluid(bakeData, scene);
      applyUpperWaterMaterial(entry?.material, {
        isLowMem: isLowMemDevice,
        waterNormalTex: pbr?.waterNormalTex || null,
        waterRoughnessTex: pbr?.waterRoughnessTex || null,
        normalScale: 0.72,
      });
      splashPhysics.start(scene);
    } catch (err) {
      console.warn('[Made3D] No se pudo montar la cascada 3D:', err);
    }
  };

  // Always load the ultra-light seamless loop (742 KB / 4,240 tris) on EVERY device so the waterfall is always visible.
  // Only skip the heavy 4.8 MB bake & main-thread fluid simulation on mobile/low-mem/saveData.
  const waterfallLoopFallbackUrl = './assets/waterfall_loop.m3dfluid.gz';
  loadPrebakedFluid(PREBAKED_WATERFALL_LOOP_URL, { signal: splashBakeAbort.signal })
    .then(mountPrebakedWaterfall)
    .catch(() => {
      if (disposed || splashBakeAbort.signal.aborted) return;
      loadPrebakedFluid(waterfallLoopFallbackUrl, { signal: splashBakeAbort.signal })
        .then(mountPrebakedWaterfall)
        .catch(() => {
          if (disposed || splashBakeAbort.signal.aborted || isLowMemDevice || isMobileDevice || saveData) return;
          loadPrebakedFluid(PREBAKED_WATERFALL_URL, { signal: splashBakeAbort.signal })
            .then(mountPrebakedWaterfall)
            .catch(() => {
              if (disposed || splashBakeAbort.signal.aborted || renderer.deviceTier !== 'high') return;
              startLiveWaterfallBake();
            });
        });
    });

  // Hidden alpine exploration landmarks tucked outside the camera corridor
  const hiddenDetailsFolder = buildCinematicHiddenDetails({
    sampleHeight: sampleCinematicTerrainHeight,
    minDistToCorridor,
    clearZones: [anchors.audacityBase, anchors.prideBase, anchors.brand],
  });
  scene.add(hiddenDetailsFolder);

  // Made + rigged black Kawasaki Ninja ZX-10R (bridge wheelie, alpine ramp cliff jump & riverbank finale)
  const madeAction = buildCinematicMadeAction({
    sampleCoreHeight: sampleCinematicTerrainHeight,
    totalDuration: totalSec,
    doc,
  });
  scene.add(madeAction.folder);

  // Dramatic fixed moonlight with crisp baked static PCF shadow map (zero flicker/swimming) + velvet twilight rim & glow
  const ambient = new AmbientLight(0x8e90d8, 0.54);
  const moonLight = new DirectionalLight(0xe3e8ff, 1.88);
  moonLight.position.set(anchors.moonPos.x + 18, 118, -280);
  moonLight.target.set(anchors.passX, 0, -40);
  moonLight.castShadow = !isLowMemDevice;
  moonLight.shadow = {
    mapSize: isMobileDevice ? 512 : 1024,
    autoQuality: false,
    camera: { left: -175, right: 175, top: 155, bottom: -155, near: 20, far: 640 },
    bias: 0.0022,
    radius: isMobileDevice ? 1.25 : 1.75,
    strength: 0.76,
  };

  const rimLight = new DirectionalLight(0x8d7ae6, 0.96);
  rimLight.position.set(-92, 42, 85);
  rimLight.target.set(0, 10, -70);

  const passGlow = new PointLight(0xb8a8ff, 84, 220, 1.22);
  passGlow.position.set(anchors.passX, 26, -206);

  scene.add(ambient, moonLight, rimLight, passGlow);

  // Real-time WebGL2 compositor post-processing: soft pearl-lavender bloom, depth mist, subtle DOF, light vignette & fine grain
  renderer.compositorParams = {
    enabled: !isLowMemDevice,
    exposure: 1.09,
    gamma: 1.0,
    brightness: 1.0,
    contrast: 1.09,
    hueRad: 0.0,
    saturation: 1.12,
    value: 1.0,
    warmth: 0.02,
    bloomStrength: isLowMemDevice ? 0.0 : (isMobileDevice ? 0.24 : 0.36),
    bloomThreshold: 0.68,
    bloomRadius: isMobileDevice ? 1.08 : 1.32,
    bloomTint: [0.88, 0.80, 1.0],
    dofFocus: 0.24,
    dofAperture: isMobileDevice ? 0.0 : 0.12,
    dofRange: 0.28,
    mistStart: 0.13,
    mistFalloff: 0.56,
    mistStrength: 0.36,
    mistColor: [0.085, 0.068, 0.145],
    chromatic: isLowMemDevice ? 0.0 : 0.11,
    vignetteAmount: 0.26,
    vignetteSoftness: 0.64,
    vignetteColor: [0.02, 0.015, 0.048],
    grain: isLowMemDevice ? 0.0 : 0.16,
    letterboxRatio: 0.0,
  };

  let lastW = 0;
  let lastH = 0;
  let lastRawW = 0;
  let lastRawH = 0;
  let activeLayout = null;
  let shadowBaked = false;
  let consecutiveErrors = 0;
  let slowFrames = 0;
  let frameCount = 0;
  let compDisabledByPerf = !renderer.compositorParams?.enabled;

  return {
    mode: 'made3d-expanded',
    render(elapsedMs, splashTimeline) {
      if (disposed) return null;
      if (renderer.isContextLost?.()) {
        return { failed: true };
      }
      const vp = resolveCinematicViewportSize(win, doc);
      const layout = computeCinematicViewportLayout(vp.width, vp.height);
      if (
        layout.stageW !== lastW ||
        layout.stageH !== lastH ||
        layout.rawW !== lastRawW ||
        layout.rawH !== lastRawH
      ) {
        lastW = layout.stageW;
        lastH = layout.stageH;
        lastRawW = layout.rawW;
        lastRawH = layout.rawH;
        activeLayout = layout;
        // Preserve crisp horizontal detail on portrait screens where height > width
        renderer.minInternalHeight = layout.isPortrait
          ? Math.round(baseMinInternalHeight * Math.min(1.5, layout.stageH / Math.max(1, layout.stageW) * 0.88))
          : baseMinInternalHeight;
        renderer.setSize(layout.stageW, layout.stageH, false);
        camera.aspect = layout.aspect;
        camera.updateProjection();
        onLayout?.(layout);
      }

      const durMs = totalSec * 1000;
      const tSec = Math.max(0, Math.min(totalSec, elapsedMs / 1000));
      const pose = evaluateCinematicCameraPose(shotSpecs, tSec);

      camera.position.set(pose.pos[0], pose.pos[1], pose.pos[2]);
      camera.lookAt(pose.target[0], pose.target[1], pose.target[2]);
      const effFov = computeCinematicFov(pose.fov, camera.aspect);
      if (Math.abs(camera.fov - effFov) > 0.01) {
        camera.fov = effFov;
        camera.updateProjection();
      }

      // Gradually deepen dusty rose-violet twilight -> dreamy velvet aurora night
      const darken = smoothstep(0.05, 0.88, clamp01(elapsedMs / durMs));
      const bgR = lerp(0.064, 0.020, darken);
      const bgG = lerp(0.052, 0.018, darken);
      const bgB = lerp(0.135, 0.058, darken);
      scene.background.set(bgR, bgG, bgB);
      scene.fog.color.set(bgR, bgG, bgB);
      scene.fog.density = lerp(0.0020, 0.0030, darken);
      starsMat.opacity = lerp(0.38, 0.94, darken);
      ambient.intensity = lerp(0.64, 0.38, darken);
      moonLight.intensity = lerp(1.56, 2.08, darken);
      haloMat.opacity = 0.16 + 0.045 * Math.sin(tSec * 0.82);
      coronaMat.opacity = 0.085 + 0.028 * Math.sin(tSec * 0.65 + 0.6);
      if (auroraVeil?.mat && auroraVeil?.mesh) {
        auroraVeil.mat.opacity = lerp(0.32, 0.56, darken) + 0.06 * Math.sin(tSec * 0.55);
        auroraVeil.mesh.position.x = anchors.passX - 6 + Math.sin(tSec * 0.18) * 18;
      }
      if (shootingStar3D) {
        const starFade = clamp01((durMs - elapsedMs) / 2400);
        shootingStar3D.update(elapsedMs, starFade);
      }

      // Update compositor grading & velvet atmospheric depth mist smoothly over the flight
      if (renderer.compositorParams) {
        renderer.compositorParams.warmth = lerp(0.03, -0.04, darken);
        renderer.compositorParams.mistColor[0] = lerp(0.115, 0.046, darken);
        renderer.compositorParams.mistColor[1] = lerp(0.095, 0.038, darken);
        renderer.compositorParams.mistColor[2] = lerp(0.220, 0.125, darken);
        renderer.compositorParams.mistStrength = lerp(0.30, 0.40, darken);
        renderer.compositorParams.bloomStrength = compDisabledByPerf || isLowMemDevice
          ? 0.0
          : (isMobileDevice ? lerp(0.18, 0.28, darken) : lerp(0.30, 0.42, darken));
        renderer.compositorParams.vignetteAmount = activeLayout?.isPortrait
          ? lerp(0.18, 0.30, darken)
          : lerp(0.22, 0.34, darken);
      }

      // Smoothly drift volumetric valley mist banks
      for (const m of mist.meshes) {
        m.position.x = m.userData.baseX + Math.sin(tSec * m.userData.speed + m.userData.phase) * 9.0;
      }
      // Subtle floating forest fireflies & cozy bridge lantern pulse (nearly zero cost)
      if (riverMotesMesh) {
        riverMotesMesh.position.y = Math.sin(tSec * 0.85) * 0.55;
        riverMotesMesh.position.x = Math.cos(tSec * 0.52) * 0.4;
        if (riverMotesMesh.material) {
          riverMotesMesh.material.opacity = 0.6 + 0.25 * Math.sin(tSec * 2.1);
        }
      }
      if (bridgeLight) {
        bridgeLight.intensity = bridgeLightBaseIntensity + Math.sin(tSec * 3.4) * 2.2 + Math.cos(tSec * 5.7) * 1.1;
      }

      // Animate Made + Kawasaki bridge wheelie, mountain ramp jump & riverbank campfire finale in sync with timeline
      madeAction?.updateAt?.(tSec);

      // Drive full-animation baked 3D volumetric liquid synced directly to cinematic timeline (zero lag on slow devices!)
      if (splashPhysics && splashBakeMounted) {
        splashPhysics.setBakedFluidTime(tSec);
      }
      // Play back compact quantized baked 3D water loops + animated GPU ripple micro-detail
      animateWaterMicroDetail(pbr, tSec);
      if (riverWaterMesh) updateVolumetricWater(riverWaterMesh, tSec);
      if (waterfallCollarMesh || waterfallSprayMesh) {
        updateWaterfallChurn(waterfallCollarMesh, waterfallSprayMesh, tSec);
      }
      if (waterMesh) updateVolumetricWater(waterMesh, tSec);

      const renderStartMs = typeof win?.performance?.now === 'function' ? win.performance.now() : Date.now();
      try {
        const reuseShadow = shadowBaked && Boolean(renderer._lastShadowInfo);
        renderer.render(scene, camera, {
          skipAdapt: false,
          time: tSec,
          reflectionShadows: false,
          reuseShadowMap: reuseShadow,
        });
        if (renderer._lastShadowInfo) shadowBaked = true;
        consecutiveErrors = 0;
      } catch (err) {
        console.warn('[Made3D] Error en cinematográfica 3D:', err);
        consecutiveErrors++;
        // First degrade compositor & shadows and retry directly to screen before falling back to 2D
        if (renderer.compositorParams?.enabled || renderer.shadowsEnabled) {
          compDisabledByPerf = true;
          if (renderer.compositorParams) renderer.compositorParams.enabled = false;
          renderer.shadowsEnabled = false;
          try {
            renderer.render(scene, camera, { skipAdapt: true, time: tSec, reflectionShadows: false });
            consecutiveErrors = 0;
          } catch (_) {
            return { failed: true };
          }
        } else if (consecutiveErrors >= 2) {
          return { failed: true };
        } else {
          return null;
        }
      }
      frameCount++;
      const renderCostMs = (typeof win?.performance?.now === 'function' ? win.performance.now() : Date.now()) - renderStartMs;
      if (frameCount > 3) {
        if (renderCostMs > 68) {
          slowFrames++;
          if (slowFrames >= 5) {
            slowFrames = 0;
            if (!compDisabledByPerf && renderer.compositorParams?.enabled) {
              compDisabledByPerf = true;
              renderer.compositorParams.enabled = false;
            } else if (renderer.shadowsEnabled) {
              renderer.shadowsEnabled = false;
            }
          }
        } else {
          slowFrames = Math.max(0, slowFrames - 1);
        }
      }

      const fp = clamp01(elapsedMs / durMs);
      const zoomT =
        elapsedMs >= splashTimeline.zoomStartMs
          ? clamp01(
              (elapsedMs - splashTimeline.zoomStartMs) /
                Math.max(1, splashTimeline.blackoutStartMs - splashTimeline.zoomStartMs)
            )
          : 0;
      return {
        flightProgress: fp,
        roll: 0,
        fov: camera.fov,
        zoomT,
      };
    },
    dispose() {
      disposePartial();
      try {
        gl?.getExtension?.('WEBGL_lose_context')?.loseContext?.();
      } catch (_) {}
    },
  };
  } catch (err) {
    console.warn('[Made3D] No se pudo inicializar la escena 3D, usando respaldo aesthetic 2D:', err);
    disposePartial();
    return null;
  }
}

// ============================================================
// CANVAS2D FALLBACK (No-WebGL environments only)
// ============================================================

function createFallback2DRenderer(canvas, win, { doc = null, onLayout = null, drawTitles = true } = {}) {
  let ctx = null;
  try {
    ctx = typeof canvas?.getContext === 'function' ? canvas.getContext('2d') : null;
  } catch (_) {
    ctx = null;
  }
  if (!ctx) return null;

  const stars = Array.from({ length: 120 }, (_, i) => ({
    x: ((i * 9301 + 49297) % 233280) / 233280,
    y: (((i * 4219 + 17389) % 233280) / 233280) * 0.56,
    r: 0.7 + (i % 3) * 0.55,
    p: i * 0.8,
  }));

  const drawExtruded2DText = (text, cx, cy, font, alpha, scale) => {
    if (alpha <= 0.01) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);
    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let d = 7; d >= 1; d--) {
      ctx.fillStyle = `rgba(26, 46, 82, ${(0.48 - d * 0.04).toFixed(3)})`;
      ctx.fillText(text, d * 0.9, d * 0.9);
    }
    ctx.fillStyle = '#f2f7ff';
    ctx.fillText(text, 0, 0);
    ctx.restore();
  };

  let lastRawW = 0;
  let lastRawH = 0;
  return {
    mode: '2d',
    render(elapsedMs, timeline) {
      const vp = resolveCinematicViewportSize(win, doc);
      const layout = computeCinematicViewportLayout(vp.width, vp.height);
      const w = layout.stageW;
      const h = layout.stageH;
      if (canvas.width !== w || canvas.height !== h || layout.rawW !== lastRawW || layout.rawH !== lastRawH) {
        canvas.width = w;
        canvas.height = h;
        lastRawW = layout.rawW;
        lastRawH = layout.rawH;
        onLayout?.(layout);
      }
      const shortSide = Math.min(w, h);

      const fp = clamp01(elapsedMs / Math.max(1, timeline.holdStartMs));
      const zoomT =
        elapsedMs >= timeline.zoomStartMs
          ? clamp01((elapsedMs - timeline.zoomStartMs) / Math.max(1, timeline.blackoutStartMs - timeline.zoomStartMs))
          : 0;
      const zScale = 1 + easeInExpo(zoomT) * 2.1;
      const darken = smoothstep(0.08, 0.9, fp);

      ctx.save();
      ctx.fillStyle = '#03050a';
      ctx.fillRect(0, 0, w, h);

      const sky = ctx.createLinearGradient(0, 0, 0, h * 0.65);
      sky.addColorStop(0, `rgb(${Math.round(lerp(18, 7, darken))},${Math.round(lerp(15, 7, darken))},${Math.round(lerp(42, 22, darken))})`);
      sky.addColorStop(0.55, `rgb(${Math.round(lerp(44, 20, darken))},${Math.round(lerp(28, 16, darken))},${Math.round(lerp(78, 46, darken))})`);
      sky.addColorStop(1, `rgb(${Math.round(lerp(82, 34, darken))},${Math.round(lerp(42, 22, darken))},${Math.round(lerp(102, 54, darken))})`);
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h * 0.68);

      // Layered shimmering Velvet Twilight Aurora ribbons behind mountains in 2D mode
      const tSec = elapsedMs * 0.001;
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const drawAuroraWave = (yCenter, bandH, phase, alpha, colA, colB, colC) => {
        ctx.beginPath();
        const steps = 18;
        for (let i = 0; i <= steps; i++) {
          const u = i / steps;
          const x = u * w;
          const y = yCenter + Math.sin(u * Math.PI * 2.4 + tSec * 0.42 + phase) * h * 0.042
            + Math.cos(u * Math.PI * 4.1 - tSec * 0.25 + phase) * h * 0.016;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.lineTo(w, yCenter + bandH);
        ctx.lineTo(0, yCenter + bandH);
        ctx.closePath();
        const ag = ctx.createLinearGradient(0, yCenter - bandH * 0.35, w, yCenter + bandH * 0.65);
        ag.addColorStop(0, `rgba(${colA}, 0)`);
        ag.addColorStop(0.24, `rgba(${colA}, ${(alpha * 0.85).toFixed(3)})`);
        ag.addColorStop(0.56, `rgba(${colB}, ${alpha.toFixed(3)})`);
        ag.addColorStop(0.82, `rgba(${colC}, ${(alpha * 0.62).toFixed(3)})`);
        ag.addColorStop(1, `rgba(${colC}, 0)`);
        ctx.fillStyle = ag;
        ctx.fill();
      };
      drawAuroraWave(h * 0.24, h * 0.28, 0.2, 0.16 + 0.08 * darken, '110,231,196', '167,139,250', '244,114,182');
      drawAuroraWave(h * 0.31, h * 0.22, 1.9, 0.12 + 0.06 * darken, '125,211,252', '196,181,253', '249,168,212');
      ctx.restore();

      ctx.fillStyle = 'rgba(242, 236, 255, 0.85)';
      for (const s of stars) {
        const tw = 0.6 + 0.4 * Math.sin(elapsedMs * 0.002 + s.p);
        ctx.globalAlpha = tw * (0.38 + darken * 0.58);
        ctx.beginPath();
        ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      ctx.translate(w * 0.5, h * 0.54);
      ctx.scale(zScale, zScale);
      ctx.translate(-w * 0.5, -h * 0.54);

      const driftX = Math.sin(fp * Math.PI * 2.1) * Math.min(44, w * 0.08);
      const moonX = w * 0.5 + driftX * 0.15;
      const moonY = h * 0.34;
      const moonR = Math.min(132, shortSide * 0.25);
      const moonGlow = ctx.createRadialGradient(moonX, moonY, Math.max(4, moonR * 0.05), moonX, moonY, moonR);
      moonGlow.addColorStop(0, 'rgba(245, 240, 255, 0.88)');
      moonGlow.addColorStop(0.28, 'rgba(183, 168, 255, 0.28)');
      moonGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = moonGlow;
      ctx.beginPath();
      ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
      ctx.fill();

      const drawRidge = (baseY, amp, freq, shift, color) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(-40, h);
        for (let x = -40; x <= w + 40; x += 28) {
          const nx = (x + shift) * freq;
          const ridge = 1 - Math.abs(Math.sin(nx));
          ctx.lineTo(x, baseY - (ridge * amp + Math.sin(nx * 2.3) * amp * 0.25));
        }
        ctx.lineTo(w + 40, h);
        ctx.closePath();
        ctx.fill();
      };

      const adv = fp * 240;
      const ridgeScale = Math.min(1, shortSide / 520);
      const freqScale = layout.isPortrait ? 1.55 : 1;
      drawRidge(h * 0.58, 125 * ridgeScale, 0.0046 * freqScale, adv * 0.25 + driftX * 0.2, '#1f1938');
      drawRidge(h * 0.61, 95 * ridgeScale, 0.0068 * freqScale, adv * 0.55 + driftX * 0.45, '#120f24');

      // Soft drifting mist hugging the mountain base
      const mistG = ctx.createLinearGradient(0, h * 0.50, 0, h * 0.66);
      mistG.addColorStop(0, 'rgba(186, 168, 255, 0)');
      mistG.addColorStop(0.55, 'rgba(186, 168, 255, 0.16)');
      mistG.addColorStop(1, 'rgba(24, 18, 48, 0)');
      ctx.fillStyle = mistG;
      ctx.fillRect(0, h * 0.50, w, h * 0.16);

      const lake = ctx.createLinearGradient(0, h * 0.6, 0, h);
      lake.addColorStop(0, '#21193f');
      lake.addColorStop(0.45, '#120e28');
      lake.addColorStop(1, '#060510');
      ctx.fillStyle = lake;
      ctx.fillRect(0, h * 0.6, w, h * 0.4);

      // Shimmering pearl-lavender moonlight reflection column across the lake
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let ri = 0; ri < 14; ri++) {
        const rt = ri / 13;
        const ry = h * (0.62 + rt * 0.32);
        const rw = Math.max(18, moonR * (0.48 + rt * 1.15) * (0.8 + 0.2 * Math.sin(tSec * 1.9 + ri * 1.3)));
        const rx = moonX + Math.sin(tSec * 1.4 + ri * 0.9) * (6 + rt * 14);
        ctx.fillStyle = `rgba(232, 224, 255, ${((1 - rt * 0.65) * 0.14).toFixed(3)})`;
        ctx.fillRect(rx - rw * 0.5, ry, rw, 2.2 + rt * 1.6);
      }
      ctx.restore();

      if (drawTitles) {
        const alphaOf = (spec) => {
          if (elapsedMs < spec.startMs || elapsedMs > spec.endMs) return 0;
          if (elapsedMs < spec.peakInMs) return smoothstep(spec.startMs, spec.peakInMs, elapsedMs);
          if (elapsedMs > spec.fadeOutStartMs) return 1 - smoothstep(spec.fadeOutStartMs, spec.endMs, elapsedMs);
          return 1;
        };
        const titleFontPx = Math.round(Math.min(w * (layout.isPortrait ? 0.056 : 0.052), 52));
        const brandFontPx = Math.round(Math.min(w * (layout.isPortrait ? 0.095 : 0.085), 86));
        const verFontPx = Math.round(Math.min(w * (layout.isPortrait ? 0.042 : 0.036), 36));
        for (const pSpec of timeline.preludeTitles || []) {
          drawExtruded2DText(pSpec.text, w * 0.5, h * 0.48, `700 ${titleFontPx}px "Plus Jakarta Sans", sans-serif`, alphaOf(pSpec), 1);
        }
        drawExtruded2DText(timeline.titles[0].text, w * 0.5, h * 0.48, `700 ${titleFontPx}px "Plus Jakarta Sans", sans-serif`, alphaOf(timeline.titles[0]), 1);
        drawExtruded2DText(timeline.titles[1].text, w * 0.5, h * 0.48, `700 ${titleFontPx}px "Plus Jakarta Sans", sans-serif`, alphaOf(timeline.titles[1]), 1);
        const aBrd = alphaOf(timeline.titles[2]);
        drawExtruded2DText(timeline.titles[2].brandLine, w * 0.5, h * 0.44, `700 ${brandFontPx}px "Chakra Petch", sans-serif`, aBrd, 1);
        drawExtruded2DText(timeline.titles[2].versionLine, w * 0.5, h * 0.54, `700 ${verFontPx}px "JetBrains Mono", monospace`, aBrd, 1);
      }
      ctx.restore();

      return { flightProgress: fp, roll: 0, fov: computeCinematicFov(52, layout.aspect), zoomT };
    },
    dispose() {},
  };
}

// ============================================================
// ATMOSPHERIC POST-FX OVERLAY (Motes & Vignette)
// ============================================================

function createAtmosphereOverlay(canvas, win, { doc = null } = {}) {
  let ctx = null;
  try {
    ctx = typeof canvas?.getContext === 'function' ? canvas.getContext('2d') : null;
  } catch (_) {
    ctx = null;
  }
  if (!ctx) return null;

  const rng = mulberry32(202609);
  const palette = ['244,238,255', '196,181,253', '167,243,208', '253,230,185'];
  const isFxMobile = Boolean(win?.matchMedia?.('(pointer: coarse)')?.matches || /Android|iPhone|iPad|iPod|Mobile/i.test(String(win?.navigator?.userAgent || '')));
  const motes = Array.from({ length: isFxMobile ? 24 : 42 }, (_, idx) => ({
    x: rng(),
    y: rng(),
    vx: (rng() - 0.5) * 0.012,
    vy: -0.004 - rng() * 0.009,
    size: 4 + rng() * 7.5,
    phase: rng() * Math.PI * 2,
    tintIdx: idx % palette.length,
  }));

  // Pre-render tiny feathered bokeh sprites once (zero per-frame blur!)
  const makeSprite = (rgb) => {
    const c = doc?.createElement?.('canvas');
    if (!c) return null;
    c.width = 32;
    c.height = 32;
    const sc = c.getContext?.('2d');
    if (!sc) return null;
    const g = sc.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, `rgba(255,255,255,0.95)`);
    g.addColorStop(0.28, `rgba(${rgb},0.55)`);
    g.addColorStop(0.65, `rgba(${rgb},0.12)`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    sc.fillStyle = g;
    sc.fillRect(0, 0, 32, 32);
    return c;
  };
  const bokehSprites = palette.map(makeSprite);

  let lastT = 0;
  return {
    render(elapsedMs, state) {
      const vp = resolveCinematicViewportSize(win, doc);
      const layout = computeCinematicViewportLayout(vp.width, vp.height);
      const maxFxW = isFxMobile ? 720 : 1280;
      const fxScale = layout.stageW > maxFxW ? maxFxW / layout.stageW : 1;
      const w = Math.max(1, Math.round(layout.stageW * fxScale));
      const h = Math.max(1, Math.round(layout.stageH * fxScale));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      const dt = lastT === 0 ? 0.016 : Math.min(0.05, Math.max(0.004, (elapsedMs - lastT) * 0.001));
      lastT = elapsedMs;

      ctx.clearRect(0, 0, w, h);

      const zFade = 1 - clamp01(state.zoomT * 1.25);
      if (zFade > 0.01) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        for (const m of motes) {
          m.x = (m.x + m.vx * dt + 1) % 1;
          m.y = (m.y + m.vy * dt + 1) % 1;
          const pulse = 0.42 + 0.58 * Math.sin(elapsedMs * 0.0018 + m.phase);
          const alpha = pulse * 0.42 * zFade;
          const sp = bokehSprites[m.tintIdx];
          if (sp) {
            ctx.globalAlpha = alpha;
            const d = m.size;
            ctx.drawImage(sp, m.x * w - d * 0.5, m.y * h - d * 0.5, d, d);
          } else {
            ctx.globalAlpha = 1;
            ctx.fillStyle = `rgba(${palette[m.tintIdx]}, ${(alpha * 0.65).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(m.x * w, m.y * h, m.size * 0.25, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        ctx.restore();
      }

      // Gentler velvet plum-tinted vignette so edges stay atmospheric instead of crushed black
      const vigStrength = 0.28 + smoothstep(0.15, 0.95, state.flightProgress) * 0.18 + state.zoomT * 0.52;
      const shortSide = Math.min(w, h);
      const halfDiag = Math.hypot(w, h) * 0.5;
      const innerR = layout.isPortrait
        ? shortSide * lerp(0.36, 0.08, easeInExpo(state.zoomT))
        : Math.max(w, h) * lerp(0.38, 0.08, easeInExpo(state.zoomT));
      const outerR = layout.isPortrait
        ? halfDiag * 1.12
        : Math.max(w, h) * 0.76;
      const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, innerR, w * 0.5, h * 0.5, outerR);
      vig.addColorStop(0, 'rgba(6, 5, 16, 0)');
      vig.addColorStop(1, `rgba(6, 5, 16, ${Math.min(0.96, vigStrength).toFixed(3)})`);
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);
    },
  };
}

// ============================================================
// STYLES
// ============================================================

function injectSplashStyles(doc) {
  const existingStyle = doc?.getElementById?.(SPLASH_STYLE_ID);
  if (existingStyle) existingStyle.remove?.();
  if (!doc?.head) return;

  const style = doc.createElement('style');
  style.id = SPLASH_STYLE_ID;
  style.textContent = `
    #${SPLASH_OVERLAY_ID} {
      position: fixed;
      inset: 0;
      z-index: 2147482000;
      overflow: hidden;
      background: radial-gradient(ellipse at 50% 38%, #1d1538 0%, #0d0a1f 58%, #04030a 100%);
      color: #f2f5fb;
      opacity: 1;
      transition: opacity 620ms cubic-bezier(0.22, 1, 0.36, 1);
      user-select: none;
      -webkit-user-select: none;
      touch-action: none;
    }

    #${SPLASH_OVERLAY_ID}.is-closing {
      opacity: 0;
      pointer-events: none;
    }

    #${SPLASH_OVERLAY_ID} .m3d-cine-canvas,
    #${SPLASH_OVERLAY_ID} .m3d-cine-fx {
      position: fixed;
      top: var(--m3d-cine-stage-top, 0px);
      left: 0;
      width: 100%;
      height: var(--m3d-cine-stage-h, 100%);
      display: block;
      pointer-events: none;
    }

    #${SPLASH_OVERLAY_ID} .m3d-cine-canvas {
      z-index: 1;
    }

    #${SPLASH_OVERLAY_ID} .m3d-cine-fx {
      z-index: 2;
    }

    #${SPLASH_OVERLAY_ID} .m3d-cine-bar {
      position: fixed;
      left: 0;
      right: 0;
      height: clamp(18px, 6.2vh, 56px);
      background: #000000;
      z-index: 3;
      pointer-events: none;
    }

    #${SPLASH_OVERLAY_ID} .m3d-cine-bar.is-top {
      top: 0;
      height: max(var(--m3d-cine-bar-h, clamp(18px, 6.2vh, 56px)), var(--safe-top, env(safe-area-inset-top, 0px)));
    }

    #${SPLASH_OVERLAY_ID} .m3d-cine-bar.is-bottom {
      bottom: 0;
      height: max(var(--m3d-cine-bar-h, clamp(18px, 6.2vh, 56px)), var(--safe-bottom, env(safe-area-inset-bottom, 0px)));
    }

    #${SPLASH_OVERLAY_ID} .m3d-cine-titles {
      position: fixed;
      inset: 0;
      z-index: 4;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: clamp(6px, 1.4vh, 14px);
      padding: clamp(24px, 8vh, 64px) clamp(20px, 6vw, 64px);
      text-align: center;
      pointer-events: none;
      opacity: 0;
      will-change: opacity, transform;
    }

    #${SPLASH_OVERLAY_ID} .m3d-cine-title-scrim {
      position: absolute;
      width: min(88vw, 820px);
      height: min(40vh, 290px);
      border-radius: 999px;
      background: radial-gradient(ellipse at center, rgba(16, 12, 34, 0.44) 0%, rgba(16, 12, 34, 0.16) 46%, rgba(16, 12, 34, 0) 76%);
      pointer-events: none;
      z-index: 0;
    }

    #${SPLASH_OVERLAY_ID} .m3d-cine-ornament {
      position: relative;
      z-index: 1;
      width: clamp(54px, 14vw, 132px);
      height: 1px;
      margin: 2px 0;
      border-radius: 999px;
      background: linear-gradient(90deg, rgba(167, 139, 250, 0) 0%, rgba(244, 214, 255, 0.72) 50%, rgba(125, 211, 252, 0) 100%);
      box-shadow: 0 0 12px rgba(196, 181, 253, 0.55);
      pointer-events: none;
    }

    #${SPLASH_OVERLAY_ID} .m3d-cine-ornament[hidden] {
      display: none;
    }

    #${SPLASH_OVERLAY_ID} .m3d-cine-title-main,
    #${SPLASH_OVERLAY_ID} .m3d-cine-title-sub {
      position: relative;
      z-index: 1;
      margin: 0;
      max-width: 100%;
      font-family: "Plus Jakarta Sans", "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      color: transparent;
      -webkit-background-clip: text;
      background-clip: text;
      -webkit-text-fill-color: transparent;
    }

    #${SPLASH_OVERLAY_ID} .m3d-cine-title-main {
      font-size: clamp(24px, 4.8vw, 56px);
      font-weight: 500;
      line-height: 1.18;
      letter-spacing: 0.02em;
      text-wrap: balance;
      background-image: linear-gradient(125deg, #fffdf9 0%, #efe9ff 42%, #d8e9ff 72%, #f9d8ec 100%);
      filter: drop-shadow(0 3px 18px rgba(8, 6, 22, 0.78)) drop-shadow(0 0 22px rgba(183, 168, 255, 0.36));
    }

    #${SPLASH_OVERLAY_ID} .m3d-cine-titles.is-brand .m3d-cine-title-main {
      font-size: clamp(32px, 6.9vw, 76px);
      font-weight: 700;
      letter-spacing: -0.015em;
      background-image: linear-gradient(118deg, #ffffff 0%, #f3e8ff 34%, #cfeaff 68%, #fbcfe8 100%);
      filter: drop-shadow(0 6px 26px rgba(8, 6, 22, 0.82)) drop-shadow(0 0 38px rgba(196, 181, 253, 0.46));
    }

    #${SPLASH_OVERLAY_ID} .m3d-cine-title-sub {
      font-size: clamp(12px, 1.9vw, 19px);
      font-weight: 500;
      letter-spacing: 0.36em;
      padding-left: 0.36em;
      text-transform: uppercase;
      background-image: linear-gradient(90deg, #99f6e4 0%, #f5f3ff 48%, #f9a8d4 100%);
      filter: drop-shadow(0 2px 12px rgba(8, 6, 22, 0.82)) drop-shadow(0 0 18px rgba(196, 181, 253, 0.44));
    }

    #${SPLASH_OVERLAY_ID} .m3d-cine-title-sub[hidden] {
      display: none;
    }

    #${SPLASH_OVERLAY_ID} .m3d-cine-blackout {
      position: fixed;
      inset: 0;
      z-index: 5;
      background: #04030a;
      opacity: 1;
      pointer-events: none;
      will-change: opacity;
    }

    #${SPLASH_OVERLAY_ID} .m3d-cine-audio-btn {
      position: fixed;
      right: clamp(12px, 2.4vw, 24px);
      bottom: max(clamp(4px, 1.4vh, 14px), calc(var(--safe-bottom, env(safe-area-inset-bottom, 0px)) + 6px));
      z-index: 6;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      height: 28px;
      padding: 0 10px;
      border: 1px solid rgba(233, 213, 255, 0.24);
      border-radius: 999px;
      background: rgba(16, 12, 30, 0.56);
      color: rgba(245, 243, 255, 0.90);
      font: 500 11px/1 "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif;
      letter-spacing: 0.03em;
      cursor: pointer;
      backdrop-filter: blur(10px);
      -webkit-backdrop-filter: blur(10px);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.14);
      transition: opacity 180ms ease, background 180ms ease, border-color 180ms ease, transform 140ms ease;
    }

    #${SPLASH_OVERLAY_ID} .m3d-cine-audio-btn:hover {
      background: rgba(34, 24, 58, 0.78);
      border-color: rgba(216, 180, 254, 0.48);
      color: #ffffff;
    }

    #${SPLASH_OVERLAY_ID} .m3d-cine-audio-btn:active {
      transform: scale(0.95);
    }

    #${SPLASH_OVERLAY_ID} .m3d-cine-audio-btn svg {
      width: 14px;
      height: 14px;
      flex: 0 0 auto;
    }

    #${SPLASH_OVERLAY_ID} .m3d-cine-audio-btn.is-muted {
      opacity: 0.68;
    }

    #${SPLASH_OVERLAY_ID} .m3d-cine-audio-btn.is-blocked {
      border-color: rgba(147, 197, 253, 0.48);
      background: rgba(15, 26, 48, 0.8);
    }

    #${SPLASH_OVERLAY_ID} .m3d-cine-audio-btn[hidden] {
      display: none;
    }

    #${SPLASH_OVERLAY_ID}.is-closing .m3d-cine-audio-btn {
      opacity: 0;
      pointer-events: none;
    }

    #${SPLASH_OVERLAY_ID}.is-portrait .m3d-cine-titles {
      top: var(--m3d-cine-stage-top, 0px);
      bottom: auto;
      left: 0;
      right: 0;
      height: var(--m3d-cine-stage-h, 100%);
      padding: clamp(20px, 5vw, 40px) clamp(18px, 6vw, 36px);
      gap: clamp(6px, 1.2vh, 12px);
    }

    #${SPLASH_OVERLAY_ID}.is-portrait .m3d-cine-title-scrim {
      width: min(92vw, 520px);
      height: min(26vh, 170px);
    }

    #${SPLASH_OVERLAY_ID}.is-portrait .m3d-cine-title-main {
      font-size: clamp(21px, 6.2vw, 38px);
      line-height: 1.18;
    }

    #${SPLASH_OVERLAY_ID}.is-portrait .m3d-cine-titles.is-brand .m3d-cine-title-main {
      font-size: clamp(26px, 8.2vw, 52px);
      line-height: 1.08;
    }

    #${SPLASH_OVERLAY_ID}.is-portrait .m3d-cine-title-sub {
      font-size: clamp(11px, 3.1vw, 17px);
      letter-spacing: 0.22em;
    }

    #${SPLASH_OVERLAY_ID}.is-portrait .m3d-cine-audio-btn {
      right: max(clamp(12px, 4vw, 22px), calc(var(--safe-right, env(safe-area-inset-right, 0px)) + 10px));
      bottom: max(clamp(14px, 2.2vh, 24px), calc(var(--safe-bottom, env(safe-area-inset-bottom, 0px)) + 12px));
      height: 32px;
      padding: 0 12px;
    }

    @media (orientation: portrait) {
      #${SPLASH_OVERLAY_ID} .m3d-cine-title-scrim {
        width: min(92vw, 520px);
        height: min(26vh, 170px);
      }
      #${SPLASH_OVERLAY_ID} .m3d-cine-title-main {
        font-size: clamp(21px, 6.2vw, 38px);
        line-height: 1.18;
      }
      #${SPLASH_OVERLAY_ID} .m3d-cine-titles.is-brand .m3d-cine-title-main {
        font-size: clamp(26px, 8.2vw, 52px);
        line-height: 1.08;
      }
      #${SPLASH_OVERLAY_ID} .m3d-cine-title-sub {
        font-size: clamp(11px, 3.1vw, 17px);
        letter-spacing: 0.22em;
      }
    }

    @media (max-height: 460px) {
      #${SPLASH_OVERLAY_ID} .m3d-cine-bar.is-top,
      #${SPLASH_OVERLAY_ID} .m3d-cine-bar.is-bottom {
        height: 14px;
      }
      #${SPLASH_OVERLAY_ID} .m3d-cine-audio-btn {
        bottom: 6px;
        height: 24px;
        padding: 0 8px;
        font-size: 10px;
      }
    }
  `;
  doc.head.appendChild(style);
}

// ============================================================
// PUBLIC ENTRY POINT
// ============================================================

export function playVersionSplash({
  version = VERSION,
  force = false,
  storage = getDefaultStorage(),
  doc = typeof document !== 'undefined' ? document : null,
  win = typeof window !== 'undefined' ? window : null,
  onDone = null,
} = {}) {
  const finishNoop = () => {
    try {
      onDone?.();
    } catch (_) {}
  };

  if (!doc?.body || !win) {
    finishNoop();
    return { skipped: true, skip: () => {}, finished: Promise.resolve() };
  }

  if (!force && !shouldShowVersionSplash(version, storage)) {
    finishNoop();
    return { skipped: true, skip: () => {}, finished: Promise.resolve() };
  }

  const existing = doc.getElementById?.(SPLASH_OVERLAY_ID);
  if (existing) existing.remove?.();

  injectSplashStyles(doc);

  const reducedMotion = detectReducedMotion(doc, win);
  const timeline = buildSplashTimeline(version, { reducedMotion });

  const overlay = doc.createElement('div');
  overlay.id = SPLASH_OVERLAY_ID;
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', `Made3dStudio BETA ${timeline.version}`);
  overlay.setAttribute('data-cine-2d-text', 'true');
  if (reducedMotion) overlay.classList.add('is-reduced');

  const sceneCanvas = doc.createElement('canvas');
  sceneCanvas.className = 'm3d-cine-canvas';
  sceneCanvas.setAttribute('aria-hidden', 'true');

  const fxCanvas = doc.createElement('canvas');
  fxCanvas.className = 'm3d-cine-fx';
  fxCanvas.setAttribute('aria-hidden', 'true');

  const barTop = doc.createElement('div');
  barTop.className = 'm3d-cine-bar is-top';
  barTop.setAttribute('aria-hidden', 'true');

  const barBottom = doc.createElement('div');
  barBottom.className = 'm3d-cine-bar is-bottom';
  barBottom.setAttribute('aria-hidden', 'true');

  const titlesEl = doc.createElement('div');
  titlesEl.className = 'm3d-cine-titles';
  titlesEl.setAttribute('aria-hidden', 'true');

  const titleScrimEl = doc.createElement('div');
  titleScrimEl.className = 'm3d-cine-title-scrim';
  titleScrimEl.setAttribute('aria-hidden', 'true');

  const titleMainEl = doc.createElement('div');
  titleMainEl.className = 'm3d-cine-title-main';

  const titleOrnamentEl = doc.createElement('div');
  titleOrnamentEl.className = 'm3d-cine-ornament';
  titleOrnamentEl.setAttribute('aria-hidden', 'true');
  titleOrnamentEl.hidden = true;

  const titleSubEl = doc.createElement('div');
  titleSubEl.className = 'm3d-cine-title-sub';
  titleSubEl.hidden = true;

  titlesEl.append(titleScrimEl, titleMainEl, titleOrnamentEl, titleSubEl);

  const blackoutEl = doc.createElement('div');
  blackoutEl.className = 'm3d-cine-blackout';
  blackoutEl.setAttribute('aria-hidden', 'true');

  const audioBtn = doc.createElement('button');
  audioBtn.type = 'button';
  audioBtn.className = 'm3d-cine-audio-btn';
  audioBtn.setAttribute('aria-label', 'Silenciar sonido');
  audioBtn.setAttribute('aria-pressed', 'false');
  audioBtn.hidden = true;

  const updateAudioBtnUI = (state) => {
    if (!audioBtn) return;
    if (state === 'unavailable' || state === 'idle') {
      audioBtn.hidden = true;
      return;
    }
    audioBtn.hidden = false;
    const isMuted = state === 'muted';
    const isBlocked = state === 'blocked';
    audioBtn.classList.toggle('is-muted', isMuted);
    audioBtn.classList.toggle('is-blocked', isBlocked);
    audioBtn.setAttribute('aria-pressed', isMuted ? 'true' : 'false');
    audioBtn.setAttribute(
      'aria-label',
      isBlocked ? 'Activar sonido' : isMuted ? 'Activar sonido' : 'Silenciar sonido'
    );
    const speakerIcon = isMuted
      ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5L6 9H2v6h4l5 4V5z"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>'
      : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>';
    audioBtn.innerHTML = isBlocked
      ? `${speakerIcon}<span>Activar sonido</span>`
      : speakerIcon;
  };

  // Deliberately NO skip button — this cinematic plays uninterrupted once per version
  overlay.append(sceneCanvas, fxCanvas, barTop, barBottom, titlesEl, blackoutEl, audioBtn);
  doc.body.appendChild(overlay);

  let currentElapsedMs = 0;
  const audioEngine = createCinematicAudioEngine({
    win,
    timeline,
    storage,
    onStateChange: (state) => updateAudioBtnUI(state),
  });
  audioBtn.addEventListener('click', (ev) => {
    ev.stopPropagation?.();
    audioEngine.toggleMute(currentElapsedMs);
  });
  audioEngine.start(() => currentElapsedMs);
  updateAudioBtnUI(audioEngine.getState());

  const applyLayout = (layout) => {
    if (!layout) return;
    overlay.classList.toggle('is-portrait', Boolean(layout.isPortrait));
    overlay.setAttribute('data-cine-orientation', layout.isPortrait ? 'portrait' : 'landscape');
    const style = overlay.style;
    if (!style || typeof style.setProperty !== 'function') return;
    if (layout.isPortrait) {
      const minBarPx = Math.round(Math.max(18, Math.min(44, layout.rawH * 0.045)));
      const effectiveBarH = Math.max(layout.barH, minBarPx);
      style.setProperty('--m3d-cine-stage-top', `${layout.offsetY}px`);
      style.setProperty('--m3d-cine-stage-h', `${layout.stageH}px`);
      style.setProperty('--m3d-cine-bar-h', `${effectiveBarH}px`);
    } else {
      style.setProperty('--m3d-cine-stage-top', '0px');
      style.setProperty('--m3d-cine-stage-h', '100%');
      style.setProperty('--m3d-cine-bar-h', 'clamp(18px, 6.2vh, 56px)');
    }
  };
  const initialVp = resolveCinematicViewportSize(win, doc);
  applyLayout(computeCinematicViewportLayout(initialVp.width, initialVp.height));

  const createSafe2DFallback = () => {
    try {
      sceneRenderer?.dispose?.();
    } catch (_) {}
    return createFallback2DRenderer(sceneCanvas, win, { doc, onLayout: applyLayout, drawTitles: false });
  };
  let sceneRenderer = null;
  if (!reducedMotion) {
    try {
      sceneRenderer = createExpandedCinematicRenderer(sceneCanvas, win, timeline.version, { doc, onLayout: applyLayout });
    } catch (err) {
      console.warn('[Made3D] Fallo al iniciar escena 3D, cambiando a respaldo 2D:', err);
      sceneRenderer = null;
    }
    if (!sceneRenderer) {
      sceneRenderer = createSafe2DFallback();
    }
  } else {
    sceneRenderer = createSafe2DFallback();
    sceneRenderer?.render(timeline.titles[2].peakInMs, timeline);
  }
  const onContextLost = (ev) => {
    ev?.preventDefault?.();
    if (closed || closing) return;
    if (sceneRenderer && sceneRenderer.mode !== '2d') {
      sceneRenderer = createSafe2DFallback();
    }
  };
  sceneCanvas.addEventListener?.('webglcontextlost', onContextLost);
  const fxOverlay = reducedMotion ? null : createAtmosphereOverlay(fxCanvas, win, { doc });

  let closed = false;
  let closing = false;
  let rafId = 0;
  let closeTimer = 0;
  let safetyTimer = 0;
  let resolveFinished = null;
  const finished = new Promise((resolve) => {
    resolveFinished = resolve;
  });

  const cancelPending = () => {
    if (rafId && typeof win.cancelAnimationFrame === 'function') {
      win.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (closeTimer) {
      clearTimeout(closeTimer);
      closeTimer = 0;
    }
    if (safetyTimer) {
      clearTimeout(safetyTimer);
      safetyTimer = 0;
    }
  };

  const closeSplash = ({ immediate = false } = {}) => {
    if (closed) return;
    if (closing && !immediate) return;
    closing = true;
    cancelPending();
    try {
      audioEngine?.dispose?.();
    } catch (_) {}
    if (!force) {
      markVersionSplashSeen(timeline.version, storage);
    }

    const finalize = () => {
      if (closed) return;
      closed = true;
      try {
        sceneCanvas.removeEventListener?.('webglcontextlost', onContextLost);
        sceneRenderer?.dispose?.();
      } catch (_) {}
      sceneRenderer = null;
      overlay.remove?.();
      resolveFinished?.();
      finishNoop();
    };

    if (immediate) {
      finalize();
      return;
    }

    overlay.classList.add('is-closing');
    closeTimer = setTimeout(finalize, 600);
  };

  const applyBlackout = (elapsedMs) => {
    let blackAlpha = 0;
    if (elapsedMs < timeline.fadeInEndMs) {
      blackAlpha = 1 - smoothstep(0, timeline.fadeInEndMs, elapsedMs);
    } else if (elapsedMs >= timeline.zoomStartMs) {
      const zt = clamp01(
        (elapsedMs - timeline.zoomStartMs) / Math.max(1, timeline.blackoutStartMs - timeline.zoomStartMs)
      );
      blackAlpha = smoothstep(0.4, 0.96, zt);
    }
    if (elapsedMs >= timeline.blackoutStartMs) blackAlpha = 1;
    if (blackoutEl?.style) blackoutEl.style.opacity = blackAlpha.toFixed(3);
  };

  const allTitleSpecs = [...(timeline.preludeTitles || []), ...(timeline.titles || [])];
  let lastTitleId = '';
  const applyOverlayTitle = (elapsedMs) => {
    let activeSpec = null;
    let activeAlpha = 0;
    for (const spec of allTitleSpecs) {
      if (elapsedMs < spec.startMs || elapsedMs > spec.endMs) continue;
      let a = 1;
      if (elapsedMs < spec.peakInMs) a = smoothstep(spec.startMs, spec.peakInMs, elapsedMs);
      else if (elapsedMs > spec.fadeOutStartMs) a = 1 - smoothstep(spec.fadeOutStartMs, spec.endMs, elapsedMs);
      if (a > activeAlpha) {
        activeAlpha = a;
        activeSpec = spec;
      }
    }
    if (!activeSpec || activeAlpha <= 0.005) {
      if (titlesEl?.style) titlesEl.style.opacity = '0';
      return;
    }
    const isBrand = activeSpec.id === 'brand';
    if (lastTitleId !== activeSpec.id) {
      lastTitleId = activeSpec.id;
      titlesEl.classList.toggle('is-brand', isBrand);
      titleMainEl.textContent = isBrand ? (activeSpec.brandLine || activeSpec.text) : activeSpec.text;
      if (isBrand && activeSpec.versionLine) {
        titleOrnamentEl.hidden = false;
        titleSubEl.textContent = activeSpec.versionLine;
        titleSubEl.hidden = false;
      } else {
        titleOrnamentEl.hidden = true;
        titleSubEl.textContent = '';
        titleSubEl.hidden = true;
      }
    }
    const risePx = (1 - activeAlpha) * (isBrand ? 18 : 14);
    const scale = (isBrand ? 0.945 : 0.965) + (isBrand ? 0.055 : 0.035) * activeAlpha;
    if (titlesEl?.style) {
      titlesEl.style.opacity = activeAlpha.toFixed(3);
      titlesEl.style.transform = `translate3d(0, ${risePx.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
    }
    if (titleMainEl?.style) {
      const baseTrack = isBrand ? -0.015 : 0.02;
      const track = baseTrack + (1 - activeAlpha) * (isBrand ? 0.065 : 0.05);
      titleMainEl.style.letterSpacing = `${track.toFixed(4)}em`;
    }
  };

  if (typeof win.requestAnimationFrame === 'function') {
    const getNow = () => (typeof win.performance?.now === 'function' ? win.performance.now() : Date.now());
    let startTs = getNow();
    let firstFrameDone = false;

    const tick = () => {
      if (closed || closing) return;
      const now = getNow();
      const elapsed = Math.max(0, now - startTs);
      currentElapsedMs = elapsed;
      audioEngine?.update?.(elapsed);
      if (sceneRenderer) {
        let state = sceneRenderer.render(elapsed, timeline);
        if (state?.failed && sceneRenderer.mode !== '2d') {
          sceneRenderer = createSafe2DFallback();
          state = sceneRenderer?.render(elapsed, timeline) || null;
        }
        if (fxOverlay && state && !state.failed) fxOverlay.render(elapsed, state);
      }
      if (!firstFrameDone) {
        firstFrameDone = true;
        // Anchor opening fade-in to the first painted frame so slow devices never miss the intro
        startTs = getNow();
      }
      applyOverlayTitle(elapsed);
      applyBlackout(elapsed);

      if (elapsed >= timeline.closeStartMs) {
        closeSplash({ immediate: false });
        return;
      }
      rafId = win.requestAnimationFrame(tick);
    };

    tick();
  } else {
    applyOverlayTitle(timeline.titles[2]?.peakInMs ?? timeline.titles[0].peakInMs);
    applyBlackout(timeline.titles[0].peakInMs);
  }

  safetyTimer = setTimeout(() => closeSplash({ immediate: false }), timeline.totalMs + 6000);
  safetyTimer?.unref?.();

  return {
    skipped: false,
    version: timeline.version,
    timeline,
    audio: audioEngine,
    skip: () => closeSplash({ immediate: false }),
    finished,
  };
}
