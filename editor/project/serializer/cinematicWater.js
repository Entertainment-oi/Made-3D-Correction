import { Geometry, Mesh, StandardMaterial } from '../../../made3d.module.js';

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

export const WATER_LOOP_DURATION_SEC = 4.8;
const WATER_HEIGHT_QUANT = 1000; // millimeter precision in Int16Array (±32m)

// Actual landing footprint of the baked 3D waterfall curtain (waterfall_loop & waterfall_bake)
export const WATERFALL_IMPACT = {
  cx: -0.5,
  cz: 304.2,
  segHalfW: 7.8,
  baseY: -22.0,
};

function clampRange(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

/**
 * Evaluates strictly periodic boiling churn, front splash collar, expanding concentric
 * ripple rings, and downstream swirling whitewater filaments radiating from where
 * the waterfall curtain plunges into Río del Bosque.
 */
export function evalPlungePoolChurn(x, z, tSec, sampleRiverCenterX = null) {
  const omega = (Math.PI * 2) / WATER_LOOP_DURATION_SEC;
  const { cx, cz, segHalfW } = WATERFALL_IMPACT;
  const clampedX = clampRange(x - cx, -segHalfW, segHalfW);
  const dx = x - (cx + clampedX);
  const dz = z - cz;
  const dist = Math.hypot(dx, dz * 1.12);
  const ang = Math.atan2(dz, x - cx);

  // Multi-harmonic integer-period turbulence (exact zero-seam wrap at WATER_LOOP_DURATION_SEC)
  const turb =
    Math.sin(x * 0.68 + z * 0.56 - omega * 4 * tSec) * 0.44 +
    Math.cos(x * 1.12 - z * 0.88 + omega * 5 * tSec) * 0.31 +
    Math.sin(x * 0.42 - z * 1.24 - omega * 3 * tSec) * 0.25;

  // Raised churning collar hugging the front impact edge (z ≈ 307..311)
  const collar = Math.exp(-Math.pow((dist - 4.4) / 3.2, 2));
  const inner = 1 - smoothstep(1.2, 6.4, dist);
  const boilY = collar * 0.42 + inner * 0.26 + (collar * 0.36 + inner * 0.40) * turb;

  // Expanding concentric splash ripple rings fanning outward from the curtain
  const ringEnv = smoothstep(2.0, 5.6, dist) * (1 - smoothstep(18.0, 44.0, dist));
  const rWave1 = Math.sin(dist * 0.62 - omega * 3 * tSec + Math.sin(ang * 3 + omega * 1 * tSec) * 0.55) * 0.62;
  const rWave2 = Math.cos(dist * 1.18 - omega * 5 * tSec + Math.cos(x * 0.34 - omega * 2 * tSec) * 0.45) * 0.38;
  const ringY = (rWave1 + rWave2) * ringEnv * 0.42;

  // Aerated whitewater foam: solid bright churn at impact, rolling collar, ring crests & downstream streaks
  const coreFoam = (1 - smoothstep(2.8, 9.2, dist)) * (0.95 + 0.07 * turb);
  const collarFoam = collar * (0.82 + 0.22 * clamp01(turb * 0.72 + 0.48));
  const ringCrestFoam = ringEnv * clamp01((rWave1 + rWave2 - 0.06) * 1.15) * 0.66;

  const rx = typeof sampleRiverCenterX === 'function' ? sampleRiverCenterX(z) : 0;
  const lat = Math.abs(x - rx) / 14.0;
  const wakeEnv = smoothstep(302, 309, z) * (1 - smoothstep(332, 376, z)) * (1 - smoothstep(0.18, 1.02, lat));
  const streak1 = Math.sin(x * 0.46 + Math.sin(z * 0.15 - omega * 2 * tSec) * 1.8) * 0.5 + 0.5;
  const streak2 = Math.cos(z * 0.32 - omega * 3 * tSec + x * 0.26) * 0.5 + 0.5;
  const wakeFoam = wakeEnv * Math.pow(streak1 * 0.56 + streak2 * 0.44, 1.0) * 0.94;

  const foam = clamp01(Math.max(coreFoam, collarFoam, wakeFoam) + ringCrestFoam);
  return { dy: boilY + ringY, foam };
}

/**
 * Evaluates a strictly periodic multi-octave 3D traveling wave over loop period T
 * so frame N joins frame 0 with exact mathematical zero-seam continuity.
 */
function evalWaveHeight(x, z, tSec, flowSpeed = 1.0, amp = 0.24, shoreMask = 1.0, isChannel = false) {
  const omega = (Math.PI * 2) / WATER_LOOP_DURATION_SEC;
  const k1 = isChannel ? 2 : 1;
  const k2 = isChannel ? 3 : 2;
  const k3 = isChannel ? 4 : 2;
  const k4 = isChannel ? 3 : 1;
  const s = Math.max(0.5, flowSpeed);
  const w1 = Math.sin(z * (isChannel ? 0.26 : 0.09) - omega * Math.max(1, Math.round(k1 * (s > 1.2 ? 1.5 : 1))) * tSec + Math.sin(x * 0.11) * 1.4);
  const w2 = Math.cos(x * 0.19 + z * 0.14 - omega * k2 * tSec) * 0.55;
  const w3 = Math.sin((x - z * 0.65) * 0.34 - omega * k3 * tSec) * 0.30;
  const w4 = Math.cos((x * 0.72 + z * 0.45) * 0.52 + omega * k4 * tSec) * 0.18;
  return (w1 + w2 + w3 + w4) * 0.5 * amp * shoreMask;
}

export function getUpperWaterMaterialOptions({ isLowMem = false } = {}) {
  return {
    color: 0xffffff,
    vertexColors: true,
    transparent: true,
    opacity: isLowMem ? 0.90 : 0.86,
    roughness: 0.08,
    metalness: 0.22,
    envMapIntensity: 1.0,
    shininess: 118,
    specular: 0.92,
    depthWrite: true,
    side: 'front',
    fog: true,
  };
}

export function applyUpperWaterMaterial(material, opts = {}) {
  if (!material) return material;
  const cfg = getUpperWaterMaterialOptions(opts);
  if (material.color?.setHex) material.color.setHex(cfg.color);
  else material.color = cfg.color;
  material.vertexColors = cfg.vertexColors;
  material.transparent = cfg.transparent;
  material.opacity = cfg.opacity;
  material.metalness = cfg.metalness;
  if ('envMapIntensity' in material) material.envMapIntensity = cfg.envMapIntensity;
  if ('shininess' in material) material.shininess = cfg.shininess;
  material.roughness = cfg.roughness;
  if ('specular' in material) material.specular = cfg.specular;
  material.depthWrite = cfg.depthWrite;
  material.side = cfg.side;
  material.fog = cfg.fog;
  if (opts.waterNormalTex) {
    material.normalMap = opts.waterNormalTex;
    const ns = opts.normalScale ?? 0.62;
    if (material.normalScale?.set) material.normalScale.set(ns, ns);
    else material.normalScale = ns;
  }
  if (opts.waterRoughnessTex) {
    material.roughnessMap = opts.waterRoughnessTex;
  }
  material.needsUpdate = true;
  return material;
}

/**
 * Generates compact world-space flowing UVs on every frame of a baked 3D fluid cache
 * so the shared GPU ripple normal & roughness textures stream seamlessly along the falling water.
 */
export function attachBakedFluidFlowUvs(bakeData, { scaleX = 0.075, scaleFlow = 0.065 } = {}) {
  if (!bakeData || !Array.isArray(bakeData.frames) || bakeData._hasFlowUvs) {
    return bakeData;
  }
  for (const fr of bakeData.frames) {
    const pos = fr?.positions;
    const count = fr?.vertexCount ?? (pos ? Math.floor(pos.length / 3) : 0);
    if (!pos || !count) continue;
    const uvs = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      const o = i * 3;
      const u = pos[o] * scaleX;
      const v = (pos[o + 2] - pos[o + 1] * 1.15) * scaleFlow;
      uvs[i * 2] = u;
      uvs[i * 2 + 1] = v;
    }
    fr.uvs = uvs;
  }
  bakeData._hasFlowUvs = true;
  return bakeData;
}

/**
 * Scrolls the shared seamless GPU water ripple textures smoothly in sync with the timeline.
 */
export function animateWaterMicroDetail(pbr, tSec) {
  if (!pbr) return;
  if (pbr.waterNormalTex?.offset?.set) {
    pbr.waterNormalTex.offset.set(tSec * 0.045, -tSec * 0.16);
  }
  if (pbr.waterRoughnessTex?.offset?.set) {
    pbr.waterRoughnessTex.offset.set(-tSec * 0.032, -tSec * 0.115);
  }
}

function createVolumetricWaterMaterial({ isLowMem = false } = {}) {
  return new StandardMaterial(getUpperWaterMaterialOptions({ isLowMem }));
}

/**
 * Pre-bakes a compact, mathematically seamless quantized 3D wave & foam loop
 * (Int16Array millimeter height deltas + Uint8Array foam crests) so runtime playback
 * requires zero wave trig calculations and minimal RAM (~80-130 KB total).
 */
function bakePeriodicWaterLoop({
  positions,
  vertCount,
  baseDepths,
  shoreFoams,
  poolFoams,
  waveMask,
  flowSpeed,
  amp,
  isChannel,
  frameCount,
  sampleRiverCenterX = null,
}) {
  const fps = frameCount / WATER_LOOP_DURATION_SEC;
  const heightDeltas = new Int16Array(frameCount * vertCount);
  const foamPacked = new Uint8Array(frameCount * vertCount);

  for (let f = 0; f < frameCount; f++) {
    const tSec = (f / frameCount) * WATER_LOOP_DURATION_SEC;
    const fOff = f * vertCount;
    for (let i = 0; i < vertCount; i++) {
      const mask = waveMask[i];
      if (mask <= 0.001) continue;
      const o = i * 3;
      const x = positions[o];
      const z = positions[o + 2];
      const outletBoost = !isChannel && z > 165;
      const wave = evalWaveHeight(
        x,
        z,
        tSec,
        outletBoost ? 1.35 : flowSpeed,
        outletBoost ? amp * 1.18 : amp,
        mask,
        isChannel || outletBoost
      );
      const pFoam = poolFoams[i];
      let dy;
      let foam;
      if (isChannel) {
        const churn = evalPlungePoolChurn(x, z, tSec, sampleRiverCenterX);
        // Let the radial boiling churn & splash collar dominate right beneath the waterfall
        const churnBlend = smoothstep(0.02, 0.45, pFoam);
        dy = wave * (1 - churnBlend * 0.42) + churn.dy * mask;
        const crestNorm = clamp01(((wave / Math.max(0.01, amp)) - 0.30) / 0.58);
        foam = clamp01(Math.max(shoreFoams[i] * 0.65, churn.foam * mask, crestNorm * 0.42));
      } else {
        dy = wave + (outletBoost ? pFoam * 0.08 : 0);
        const crestNorm = clamp01(((wave / Math.max(0.01, amp)) - 0.32) / 0.60);
        foam = clamp01(shoreFoams[i] * 0.65 + pFoam * 0.85 + crestNorm * 0.42);
      }
      heightDeltas[fOff + i] = Math.max(-32767, Math.min(32767, Math.round(dy * WATER_HEIGHT_QUANT)));
      foamPacked[fOff + i] = Math.round(foam * 255);
    }
  }

  return {
    loopDuration: WATER_LOOP_DURATION_SEC,
    fps,
    frameCount,
    heightDeltas,
    foamPacked,
  };
}

/**
 * Remaps baked waterfall fluid vertex colors onto the exact upper-water
 * (Lago Alpino) sapphire -> glacial teal-aqua -> aerated white foam ramp
 * so the falling fluid is visually identical to the upper lake water.
 */
export function recolorBakedFluidToUpperWater(bakeData) {
  if (!bakeData || !Array.isArray(bakeData.frames) || bakeData._matchedUpperWater) {
    return bakeData;
  }
  for (const fr of bakeData.frames) {
    const colors = fr?.colors;
    const pos = fr?.positions;
    const count = fr?.vertexCount ?? (colors ? Math.floor(colors.length / 3) : 0);
    if (!colors || !count) continue;
    for (let i = 0; i < count; i++) {
      const o = i * 3;
      const r0 = colors[o];
      const g0 = colors[o + 1];
      const b0 = colors[o + 2];
      // Preserve brightness/foam factor encoded in the baked waterfall ramp (0.048..0.84)
      const lum = clamp01((r0 * 0.55 + g0 * 0.30 + b0 * 0.15 - 0.10) / 0.78);
      let r;
      let g;
      let b;
      if (lum < 0.42) {
        const t = smoothstep(0.0, 0.42, lum);
        r = lerp(0.045, 0.16, t);
        g = lerp(0.165, 0.42, t);
        b = lerp(0.325, 0.58, t);
      } else {
        const t = smoothstep(0.42, 0.96, lum);
        r = lerp(0.16, 0.86, t);
        g = lerp(0.42, 0.93, t);
        b = lerp(0.58, 0.99, t);
      }
      // Seamlessly blend the waterfall splash apron into the churning river foam & soften submerged base
      if (pos) {
        const y = pos[o + 1];
        const apronBoost = smoothstep(-18.5, -21.2, y) * (1 - smoothstep(-22.35, -23.0, y));
        if (apronBoost > 0.001) {
          r = lerp(r, 0.86, apronBoost * 0.55);
          g = lerp(g, 0.93, apronBoost * 0.55);
          b = lerp(b, 0.99, apronBoost * 0.55);
        }
        const submerge = smoothstep(-22.35, -23.1, y);
        if (submerge > 0.001) {
          r = lerp(r, 0.62, submerge * 0.45);
          g = lerp(g, 0.78, submerge * 0.40);
          b = lerp(b, 0.92, submerge * 0.30);
        }
      }
      colors[o] = r;
      colors[o + 1] = g;
      colors[o + 2] = b;
    }
  }
  bakeData._matchedUpperWater = true;
  return bakeData;
}

function blendFoamColor(depth, foam) {
  // Deep alpine sapphire-navy -> translucent glacial teal-aqua -> aerated white foam matching waterfall
  const deepT = smoothstep(0.15, 3.2, depth);
  const br = lerp(0.16, 0.045, deepT);
  const bg = lerp(0.42, 0.165, deepT);
  const bb = lerp(0.58, 0.325, deepT);
  const fSmooth = foam * foam * (3 - 2 * foam);
  return [
    lerp(br, 0.86, fSmooth * 0.98),
    lerp(bg, 0.93, fSmooth * 0.98),
    lerp(bb, 0.99, fSmooth * 0.99),
  ];
}

function computeWaterColorAndFoam(depth, shoreFoam, poolFoam, crest) {
  const foam = clamp01(shoreFoam * 0.65 + poolFoam * 0.96 + smoothstep(0.32, 0.92, crest) * 0.42);
  return blendFoamColor(depth, foam);
}

function buildWaterNormals(positions, indices, vertCount, normals) {
  normals.fill(0);
  for (let t = 0; t < indices.length; t += 3) {
    const a = indices[t] * 3;
    const b = indices[t + 1] * 3;
    const c = indices[t + 2] * 3;
    const ax = positions[a], ay = positions[a + 1], az = positions[a + 2];
    const e1x = positions[b] - ax, e1y = positions[b + 1] - ay, e1z = positions[b + 2] - az;
    const e2x = positions[c] - ax, e2y = positions[c + 1] - ay, e2z = positions[c + 2] - az;
    const nx = e1y * e2z - e1z * e2y;
    const ny = e1z * e2x - e1x * e2z;
    const nz = e1x * e2y - e1y * e2x;
    normals[a] += nx; normals[a + 1] += ny; normals[a + 2] += nz;
    normals[b] += nx; normals[b + 1] += ny; normals[b + 2] += nz;
    normals[c] += nx; normals[c + 1] += ny; normals[c + 2] += nz;
  }
  for (let i = 0; i < vertCount; i++) {
    const o = i * 3;
    const len = Math.hypot(normals[o], normals[o + 1], normals[o + 2]);
    if (len > 1e-6) {
      normals[o] /= len;
      normals[o + 1] /= len;
      normals[o + 2] /= len;
    } else {
      normals[o] = 0;
      normals[o + 1] = 1;
      normals[o + 2] = 0;
    }
  }
}

/**
 * Builds the winding 3D volumetric lower forest river (`Río del Bosque`, z = 290..540)
 * replacing the old flat PlaneGeometry mirror with sculpted waves, depth colors,
 * plunge-pool foam, and submerged bank skirts.
 */
export function buildVolumetricLowerRiver({
  riverY = -22.0,
  sampleRiverCenterX,
  sampleTerrainHeight,
  isLowMem = false,
} = {}) {
  const segX = isLowMem ? 20 : 30;
  const segZ = isLowMem ? 52 : 76;
  const zMin = 296;
  const zMax = 540;
  const vertCount = (segX + 1) * (segZ + 1);
  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const colors = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const baseDepths = new Float32Array(vertCount);
  const shoreFoams = new Float32Array(vertCount);
  const poolFoams = new Float32Array(vertCount);
  const waveMask = new Float32Array(vertCount);
  const indices = new Uint32Array(segX * segZ * 6);

  let vi = 0;
  for (let iz = 0; iz <= segZ; iz++) {
    const vz = iz / segZ;
    // Cluster vertices densely right inside the waterfall plunge pool (z = 296..350) for crisp radial churn
    const zWarp = Math.pow(vz, 1.62);
    const z = lerp(zMin, zMax, zWarp);
    const cx = sampleRiverCenterX(z);
    // Wider basin right beneath the waterfall plunge pool (z = 296..336)
    const poolWide = (1 - smoothstep(298, 336, z)) * 9.5;
    const halfWidth = 14.5 + poolWide;

    for (let ix = 0; ix <= segX; ix++) {
      const ux = ix / segX;
      const sideT = ux * 2 - 1; // -1..+1
      const x = cx + sideT * halfWidth;
      const bedY = sampleTerrainHeight ? sampleTerrainHeight(x, z) : (riverY - 3.2);
      const rawDepth = riverY - bedY;
      const isOuterSkirt = ix === 0 || ix === segX || iz === segZ;
      const shoreMask = isOuterSkirt ? 0 : smoothstep(0.0, 0.35, 1 - Math.abs(sideT)) * smoothstep(-0.35, 1.4, rawDepth);

      // Footprint mask centered directly under the real waterfall impact curtain
      const distPool = Math.hypot((x - WATERFALL_IMPACT.cx) / 17.5, (z - WATERFALL_IMPACT.cz) / 38.0);
      const pFoam = 1 - smoothstep(0.22, 1.15, distPool);
      // Gentle white shoreline & shallow-water foam
      const sFoam = (1 - smoothstep(0.05, 1.35, Math.max(0, rawDepth))) * 0.72 + smoothstep(0.72, 0.98, Math.abs(sideT)) * 0.35;
      // River crest wave + active plunge-pool churn baked into initial frame 0
      const crest = evalWaveHeight(x, z, 0, 1.35, 0.34, shoreMask, true);
      const churn = evalPlungePoolChurn(x, z, 0, sampleRiverCenterX);
      const churnBlend = smoothstep(0.02, 0.45, pFoam);
      const y = isOuterSkirt ? (riverY - 1.8) : (riverY + crest * (1 - churnBlend * 0.42) + churn.dy * shoreMask);

      const o = vi * 3;
      positions[o] = x;
      positions[o + 1] = y;
      positions[o + 2] = z;
      // World-space UVs matching the baked waterfall flow density (no stretching across clustered rows!)
      uvs[vi * 2] = x * 0.068;
      uvs[vi * 2 + 1] = (z - zMin) * 0.062;
      baseDepths[vi] = Math.max(0, rawDepth);
      shoreFoams[vi] = sFoam;
      poolFoams[vi] = pFoam;
      waveMask[vi] = shoreMask;

      const initFoam = clamp01(Math.max(sFoam * 0.65, churn.foam * shoreMask, clamp01(((crest / 0.34) - 0.30) / 0.58) * 0.42));
      const [r, g, b] = blendFoamColor(Math.max(0, rawDepth), initFoam);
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
      // Upward-facing winding (+Y)
      indices[ii++] = a;
      indices[ii++] = c;
      indices[ii++] = b;
      indices[ii++] = b;
      indices[ii++] = c;
      indices[ii++] = d;
    }
  }

  buildWaterNormals(positions, indices, vertCount, normals);

  const geo = new Geometry();
  geo.setAttribute('position', positions, 3);
  geo.setAttribute('normal', normals, 3);
  geo.setAttribute('color', colors, 3);
  geo.setAttribute('uv', uvs, 2);
  geo.setIndex(indices);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();

  const mesh = new Mesh(geo, createVolumetricWaterMaterial({ isLowMem }));
  mesh.name = 'Río del Bosque';
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  mesh.userData.physics = [
    { type: 'collision', enabled: true, friction: 0.15, damping: 0.35, stickiness: 0 },
  ];
  const bakedLoop = bakePeriodicWaterLoop({
    positions,
    vertCount,
    baseDepths,
    shoreFoams,
    poolFoams,
    waveMask,
    flowSpeed: 1.35,
    amp: 0.34,
    isChannel: true,
    frameCount: isLowMem ? 18 : 24,
    sampleRiverCenterX,
  });
  mesh.userData.waterAnim = {
    kind: 'baked_loop_river',
    baseY: riverY,
    vertCount,
    baseDepths,
    waveMask,
    bakedLoop,
  };
  return mesh;
}

/**
 * Builds the 3D volumetric alpine lake & upper outlet gorge (`Lago Alpino`, z = -340..290)
 * tightly masked to actual submerged terrain cells so it forms a true 3D basin of water
 * connecting directly into the waterfall lip at z = 290 (zero giant flat square plane!).
 */
export function buildVolumetricAlpineLake({
  waterY = 0,
  sampleTerrainHeight,
  isLowMem = false,
} = {}) {
  const segX = isLowMem ? 52 : 76;
  const segZ = isLowMem ? 72 : 104;
  const xMin = -230;
  const xMax = 230;
  const zMin = -340;
  const zMax = 290;
  const row = segX + 1;

  // Sample submerged terrain depths across the grid so dry alpine peaks emit zero wasted water triangles
  const gridDepth = new Float32Array(row * (segZ + 1));
  const gridX = new Float32Array(row * (segZ + 1));
  const gridZ = new Float32Array(row * (segZ + 1));
  for (let iz = 0; iz <= segZ; iz++) {
    const vz = iz / segZ;
    const z = lerp(zMin, zMax, vz);
    for (let ix = 0; ix <= segX; ix++) {
      const ux = ix / segX;
      const x = lerp(xMin, xMax, ux);
      const idx = iz * row + ix;
      const bedY = sampleTerrainHeight ? sampleTerrainHeight(x, z) : -2.6;
      gridX[idx] = x;
      gridZ[idx] = z;
      gridDepth[idx] = waterY - bedY;
    }
  }

  // Keep only quads that touch water (depth > -1.2 keeps a clean tucked shoreline skirt under banks)
  const keepVert = new Int32Array(row * (segZ + 1)).fill(-1);
  const keptQuads = [];
  for (let iz = 0; iz < segZ; iz++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iz * row + ix;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      const maxD = Math.max(gridDepth[a], gridDepth[b], gridDepth[c], gridDepth[d]);
      if (maxD <= -0.35) continue;
      keptQuads.push(a, b, c, d);
      keepVert[a] = 0;
      keepVert[b] = 0;
      keepVert[c] = 0;
      keepVert[d] = 0;
    }
  }

  let vertCount = 0;
  for (let i = 0; i < keepVert.length; i++) {
    if (keepVert[i] === 0) keepVert[i] = vertCount++;
  }

  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const colors = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const baseDepths = new Float32Array(vertCount);
  const shoreFoams = new Float32Array(vertCount);
  const poolFoams = new Float32Array(vertCount);
  const waveMask = new Float32Array(vertCount);

  for (let i = 0; i < keepVert.length; i++) {
    const vi = keepVert[i];
    if (vi < 0) continue;
    const x = gridX[i];
    const z = gridZ[i];
    const rawDepth = gridDepth[i];
    const isOutlet = z > 165;
    // Tuck dry shoreline skirt cleanly beneath banks so there are zero exposed gaps or floating borders
    const shoreMask = rawDepth <= 0 ? 0 : smoothstep(0.0, 1.15, rawDepth);
    // Whitewater acceleration as the outlet river approaches the waterfall lip (z = 240..290)
    const crestLipFoam = smoothstep(238, 290, z) * smoothstep(0.0, 0.8, rawDepth) * 0.88;
    const sFoam = rawDepth > 0 ? (1 - smoothstep(0.02, 0.95, rawDepth)) * 0.65 : 0.45;
    const amp = isOutlet ? 0.28 : 0.22;
    const crest = rawDepth > 0 ? evalWaveHeight(x, z, 0, isOutlet ? 1.35 : 0.9, amp, shoreMask, isOutlet) : 0;
    const y = rawDepth <= -0.15 ? (waterY - 0.85) : (waterY + crest + (isOutlet ? crestLipFoam * 0.08 : 0));

    const o = vi * 3;
    positions[o] = x;
    positions[o + 1] = y;
    positions[o + 2] = z;
    uvs[vi * 2] = (x - xMin) / 60;
    uvs[vi * 2 + 1] = (z - zMin) / 60;
    baseDepths[vi] = Math.max(0, rawDepth);
    shoreFoams[vi] = sFoam;
    poolFoams[vi] = crestLipFoam;
    waveMask[vi] = shoreMask;

    const [r, g, b] = computeWaterColorAndFoam(Math.max(0, rawDepth), sFoam, crestLipFoam, crest / Math.max(0.01, amp));
    colors[o] = r;
    colors[o + 1] = g;
    colors[o + 2] = b;
  }

  const indices = new Uint32Array((keptQuads.length / 4) * 6);
  let ii = 0;
  for (let q = 0; q < keptQuads.length; q += 4) {
    const a = keepVert[keptQuads[q]];
    const b = keepVert[keptQuads[q + 1]];
    const c = keepVert[keptQuads[q + 2]];
    const d = keepVert[keptQuads[q + 3]];
    indices[ii++] = a;
    indices[ii++] = c;
    indices[ii++] = b;
    indices[ii++] = b;
    indices[ii++] = c;
    indices[ii++] = d;
  }

  buildWaterNormals(positions, indices, vertCount, normals);

  const geo = new Geometry();
  geo.setAttribute('position', positions, 3);
  geo.setAttribute('normal', normals, 3);
  geo.setAttribute('color', colors, 3);
  geo.setAttribute('uv', uvs, 2);
  geo.setIndex(indices);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();

  const mesh = new Mesh(geo, createVolumetricWaterMaterial({ isLowMem }));
  mesh.name = 'Lago Alpino';
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  const bakedLoop = bakePeriodicWaterLoop({
    positions,
    vertCount,
    baseDepths,
    shoreFoams,
    poolFoams,
    waveMask,
    flowSpeed: 0.95,
    amp: 0.24,
    isChannel: false,
    frameCount: isLowMem ? 16 : 24,
  });
  mesh.userData.waterAnim = {
    kind: 'baked_loop_lake',
    baseY: waterY,
    vertCount,
    baseDepths,
    waveMask,
    bakedLoop,
  };
  return mesh;
}

/**
 * Plays back a compact quantized periodic baked 3D water loop with smooth inter-frame
 * blending (zero per-vertex trig loops, exact zero-seam wrap, runs effortlessly on weak devices).
 */
export function updateVolumetricWater(mesh, tSec) {
  const anim = mesh?.userData?.waterAnim;
  const geo = mesh?.geometry;
  if (!anim || !geo) return;
  const posAttr = geo.attributes?.position || geo.getAttribute?.('position');
  const normAttr = geo.attributes?.normal || geo.getAttribute?.('normal');
  const colAttr = geo.attributes?.color || geo.getAttribute?.('color');
  const idxAttr = geo.index;
  if (!posAttr || !normAttr || !colAttr || !idxAttr) return;

  const positions = posAttr.array;
  const normals = normAttr.array;
  const colors = colAttr.array;
  const { baseY, vertCount, baseDepths, waveMask, bakedLoop } = anim;
  if (!bakedLoop) return;

  const { frameCount, loopDuration, heightDeltas, foamPacked } = bakedLoop;
  const wrapped = ((tSec % loopDuration) + loopDuration) % loopDuration;
  const fPos = (wrapped / loopDuration) * frameCount;
  const f0 = Math.floor(fPos) % frameCount;
  const f1 = (f0 + 1) % frameCount;
  const frac = fPos - Math.floor(fPos);
  const invFrac = 1 - frac;
  const off0 = f0 * vertCount;
  const off1 = f1 * vertCount;
  const invQuant = 1 / WATER_HEIGHT_QUANT;
  const inv255 = 1 / 255;

  for (let i = 0; i < vertCount; i++) {
    if (waveMask[i] <= 0.001) continue;
    const o = i * 3;
    const dy = (heightDeltas[off0 + i] * invFrac + heightDeltas[off1 + i] * frac) * invQuant;
    positions[o + 1] = baseY + dy;

    const foam = (foamPacked[off0 + i] * invFrac + foamPacked[off1 + i] * frac) * inv255;
    const fSmooth = foam * foam * (3 - 2 * foam);
    const deepT = smoothstep(0.15, 3.2, baseDepths[i]);
    const br = lerp(0.16, 0.045, deepT);
    const bg = lerp(0.42, 0.165, deepT);
    const bb = lerp(0.58, 0.325, deepT);
    colors[o] = lerp(br, 0.86, fSmooth * 0.98);
    colors[o + 1] = lerp(bg, 0.93, fSmooth * 0.98);
    colors[o + 2] = lerp(bb, 0.99, fSmooth * 0.99);
  }

  buildWaterNormals(positions, idxAttr.array, vertCount, normals);
  posAttr.needsUpdate = true;
  normAttr.needsUpdate = true;
  colAttr.needsUpdate = true;
}

// Unit octahedron template (6 verts, 8 outward faces) for lightweight 3D churning foam & spray puffs
const OCTA_VERTS = [
  [0, 1, 0],
  [1, 0, 0],
  [0, 0, 1],
  [-1, 0, 0],
  [0, 0, -1],
  [0, -1, 0],
];
const OCTA_FACES = [
  [0, 2, 1], [0, 3, 2], [0, 4, 3], [0, 1, 4],
  [5, 1, 2], [5, 2, 3], [5, 3, 4], [5, 4, 1],
];

function seededNoise(i, salt = 0) {
  const s = Math.sin((i + 1) * 127.1 + salt * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function buildPuffCloudMesh(name, puffs, material) {
  const vPerPuff = OCTA_VERTS.length;
  const fPerPuff = OCTA_FACES.length;
  const count = puffs.length;
  const positions = new Float32Array(count * vPerPuff * 3);
  const normals = new Float32Array(count * vPerPuff * 3);
  const colors = new Float32Array(count * vPerPuff * 3);
  const indices = new Uint16Array(count * fPerPuff * 3);

  for (let p = 0; p < count; p++) {
    const puff = puffs[p];
    const vBase = p * vPerPuff;
    const iBase = p * fPerPuff * 3;
    for (let v = 0; v < vPerPuff; v++) {
      const n = OCTA_VERTS[v];
      const o = (vBase + v) * 3;
      normals[o] = n[0];
      normals[o + 1] = n[1];
      normals[o + 2] = n[2];
      // Bright moonlit tops, cool glacial mist undersides
      const topMix = n[1] * 0.5 + 0.5;
      colors[o] = lerp(puff.colBot[0], puff.colTop[0], topMix);
      colors[o + 1] = lerp(puff.colBot[1], puff.colTop[1], topMix);
      colors[o + 2] = lerp(puff.colBot[2], puff.colTop[2], topMix);
    }
    for (let f = 0; f < fPerPuff; f++) {
      const tri = OCTA_FACES[f];
      indices[iBase + f * 3] = vBase + tri[0];
      indices[iBase + f * 3 + 1] = vBase + tri[1];
      indices[iBase + f * 3 + 2] = vBase + tri[2];
    }
  }

  const geo = new Geometry();
  geo.setAttribute('position', positions, 3);
  geo.setAttribute('normal', normals, 3);
  geo.setAttribute('color', colors, 3);
  geo.setIndex(indices);

  const mesh = new Mesh(geo, material);
  mesh.name = name;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.pickable = false;
  mesh.frustumCulled = false;
  mesh.userData.churnPuffs = puffs;
  applyChurnPuffsAtTime(mesh, 0);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return mesh;
}

function applyChurnPuffsAtTime(mesh, tSec) {
  const puffs = mesh?.userData?.churnPuffs;
  const posAttr = mesh?.geometry?.attributes?.position;
  if (!puffs || !posAttr) return;
  const positions = posAttr.array;
  const vPerPuff = OCTA_VERTS.length;
  const omega = (Math.PI * 2) / WATER_LOOP_DURATION_SEC;

  for (let p = 0; p < puffs.length; p++) {
    const pf = puffs[p];
    const phase = ((tSec * pf.cycles) / WATER_LOOP_DURATION_SEC + pf.offset) % 1;
    const u = phase < 0 ? phase + 1 : phase;
    let px;
    let py;
    let pz;
    let sx;
    let sy;
    let sz;

    if (pf.kind === 'collar') {
      // Rolling boiling whitewater billows surging up and outward around the impact seam
      const swell = Math.sin(u * Math.PI);
      const roll = Math.sin(omega * pf.cycles * tSec + pf.offset * Math.PI * 2);
      px = pf.bx + pf.dx * u * 1.45 + roll * 0.45;
      py = pf.by + swell * pf.riseY - 0.18 * (1 - swell);
      pz = pf.bz + pf.dz * u * 1.85;
      const sc = pf.radius * (0.72 + swell * 0.56);
      sx = sc * pf.sx;
      sy = sc * pf.sy * (0.85 + swell * 0.35);
      sz = sc * pf.sz;
    } else {
      // Ballistic 3D splash spray tufts arcing up from the plunge pool and settling back down
      const arc = 4 * u * (1 - u);
      const fadeScale = Math.sin(u * Math.PI);
      px = pf.bx + pf.dx * u;
      py = pf.by + arc * pf.riseY;
      pz = pf.bz + pf.dz * u;
      const sc = pf.radius * (0.28 + fadeScale * 0.92);
      sx = sc * pf.sx;
      sy = sc * pf.sy;
      sz = sc * pf.sz;
    }

    const vBase = p * vPerPuff;
    for (let v = 0; v < vPerPuff; v++) {
      const n = OCTA_VERTS[v];
      const o = (vBase + v) * 3;
      positions[o] = px + n[0] * sx;
      positions[o + 1] = py + n[1] * sy;
      positions[o + 2] = pz + n[2] * sz;
    }
  }
  posAttr.needsUpdate = true;
}

/**
 * Builds lightweight true-3D volumetric churning foam billows and ballistic spray puffs
 * (zero flat billboard planes) right where the waterfall plunges into Río del Bosque.
 */
export function buildWaterfallChurnEffects({ riverY = WATERFALL_IMPACT.baseY, isLowMem = false } = {}) {
  const collarCount = isLowMem ? 20 : 32;
  const collarPuffs = [];
  for (let i = 0; i < collarCount; i++) {
    const t = i / Math.max(1, collarCount - 1);
    const lane = t * 2 - 1;
    const jx = (seededNoise(i, 1) - 0.5) * 2.2;
    const jz = seededNoise(i, 2);
    const bx = WATERFALL_IMPACT.cx + lane * 10.6 + jx;
    const bz = WATERFALL_IMPACT.cz + 1.2 + jz * 5.2;
    const rad = 1.05 + seededNoise(i, 3) * 1.15;
    collarPuffs.push({
      kind: 'collar',
      bx,
      by: riverY + 0.05 + seededNoise(i, 4) * 0.35,
      bz,
      dx: lane * (0.55 + seededNoise(i, 5) * 0.85),
      dz: 1.1 + seededNoise(i, 6) * 2.4,
      riseY: 0.55 + seededNoise(i, 7) * 0.95,
      radius: rad,
      sx: 1.15 + seededNoise(i, 8) * 0.55,
      sy: 0.48 + seededNoise(i, 9) * 0.34,
      sz: 0.95 + seededNoise(i, 10) * 0.45,
      cycles: 2 + Math.floor(seededNoise(i, 11) * 2), // integer cycles => exact 4.8s loop
      offset: seededNoise(i, 12),
      colTop: [0.88, 0.94, 1.0],
      colBot: [0.56, 0.74, 0.88],
    });
  }

  const sprayCount = isLowMem ? 16 : 28;
  const sprayPuffs = [];
  for (let i = 0; i < sprayCount; i++) {
    const t = i / Math.max(1, sprayCount - 1);
    const lane = t * 2 - 1;
    const bx = WATERFALL_IMPACT.cx + lane * 10.2 + (seededNoise(i, 21) - 0.5) * 2.4;
    const bz = WATERFALL_IMPACT.cz + 1.6 + seededNoise(i, 22) * 4.8;
    const rad = 0.58 + seededNoise(i, 23) * 0.85;
    sprayPuffs.push({
      kind: 'spray',
      bx,
      by: riverY + 0.15,
      bz,
      dx: lane * (1.2 + seededNoise(i, 24) * 2.2) + (seededNoise(i, 25) - 0.5) * 1.4,
      dz: 2.2 + seededNoise(i, 26) * 5.2,
      riseY: 1.85 + seededNoise(i, 27) * 2.65,
      radius: rad,
      sx: 1.1 + seededNoise(i, 28) * 0.4,
      sy: 0.8 + seededNoise(i, 29) * 0.45,
      sz: 1.0 + seededNoise(i, 30) * 0.4,
      cycles: 3 + Math.floor(seededNoise(i, 31) * 2), // integer cycles => exact 4.8s loop
      offset: seededNoise(i, 32),
      colTop: [0.90, 0.95, 1.0],
      colBot: [0.64, 0.80, 0.94],
    });
  }

  const collarMat = new StandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    transparent: true,
    opacity: 0.74,
    roughness: 0.72,
    metalness: 0.04,
    shininess: 32,
    specular: 0.45,
    depthWrite: false,
    fog: true,
  });
  const sprayMat = new StandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    transparent: true,
    opacity: 0.42,
    roughness: 0.86,
    metalness: 0.0,
    shininess: 14,
    specular: 0.25,
    depthWrite: false,
    fog: true,
  });

  const collarMesh = buildPuffCloudMesh('Espuma Base Cascada', collarPuffs, collarMat);
  const sprayMesh = buildPuffCloudMesh('Rocío Base Cascada', sprayPuffs, sprayMat);
  return { collarMesh, sprayMesh };
}

/**
 * Animates the 3D boiling foam collar and ballistic spray puffs at the waterfall plunge pool.
 */
export function updateWaterfallChurn(collarMesh, sprayMesh, tSec) {
  if (collarMesh) applyChurnPuffsAtTime(collarMesh, tSec);
  if (sprayMesh) applyChurnPuffsAtTime(sprayMesh, tSec);
}
