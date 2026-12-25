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
      const dy = wave + (isChannel ? pFoam * 0.22 : (outletBoost ? pFoam * 0.08 : 0));
      heightDeltas[fOff + i] = Math.max(-32767, Math.min(32767, Math.round(dy * WATER_HEIGHT_QUANT)));
      const crestNorm = clamp01(((wave / Math.max(0.01, amp)) - 0.32) / 0.60);
      const foam = clamp01(shoreFoams[i] * 0.65 + pFoam * 0.85 + crestNorm * 0.42);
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
    const count = fr?.vertexCount ?? (colors ? Math.floor(colors.length / 3) : 0);
    if (!colors || !count) continue;
    for (let i = 0; i < count; i++) {
      const o = i * 3;
      const r0 = colors[o];
      const g0 = colors[o + 1];
      const b0 = colors[o + 2];
      // Preserve brightness/foam factor encoded in the baked waterfall ramp (0.048..0.84)
      const lum = clamp01((r0 * 0.55 + g0 * 0.30 + b0 * 0.15 - 0.10) / 0.78);
      if (lum < 0.42) {
        const t = smoothstep(0.0, 0.42, lum);
        colors[o] = lerp(0.045, 0.16, t);
        colors[o + 1] = lerp(0.165, 0.42, t);
        colors[o + 2] = lerp(0.325, 0.58, t);
      } else {
        const t = smoothstep(0.42, 0.96, lum);
        colors[o] = lerp(0.16, 0.84, t);
        colors[o + 1] = lerp(0.42, 0.92, t);
        colors[o + 2] = lerp(0.58, 0.98, t);
      }
    }
  }
  bakeData._matchedUpperWater = true;
  return bakeData;
}

function computeWaterColorAndFoam(depth, shoreFoam, poolFoam, crest) {
  // Deep alpine sapphire-navy -> translucent glacial teal-aqua -> aerated white foam crests
  const deepT = smoothstep(0.15, 3.2, depth);
  let r = lerp(0.16, 0.045, deepT);
  let g = lerp(0.42, 0.165, deepT);
  let b = lerp(0.58, 0.325, deepT);

  const foam = clamp01(shoreFoam * 0.65 + poolFoam * 0.85 + smoothstep(0.32, 0.92, crest) * 0.42);
  const fSmooth = foam * foam * (3 - 2 * foam);
  r = lerp(r, 0.84, fSmooth * 0.88);
  g = lerp(g, 0.92, fSmooth * 0.90);
  b = lerp(b, 0.98, fSmooth * 0.94);
  return [r, g, b];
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
  const segX = isLowMem ? 18 : 26;
  const segZ = isLowMem ? 44 : 68;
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
    const z = lerp(zMin, zMax, vz);
    const cx = sampleRiverCenterX(z);
    // Wider basin right beneath the waterfall plunge pool (z = 296..328)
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

      // Aerated plunge-pool foam directly below the waterfall impact (z = 296..336)
      const distPool = Math.hypot((x - 0) / 15.0, (z - 310) / 18.0);
      const pFoam = (1 - smoothstep(0.35, 1.45, distPool)) * 0.92;
      // Gentle white shoreline & shallow-water foam
      const sFoam = (1 - smoothstep(0.05, 1.35, Math.max(0, rawDepth))) * 0.72 + smoothstep(0.72, 0.98, Math.abs(sideT)) * 0.35;
      // River crest wave baked into initial frame 0
      const crest = evalWaveHeight(x, z, 0, 1.0, 0.34, shoreMask, true);
      const y = isOuterSkirt ? (riverY - 1.8) : (riverY + crest + pFoam * 0.22);

      const o = vi * 3;
      positions[o] = x;
      positions[o + 1] = y;
      positions[o + 2] = z;
      uvs[vi * 2] = ux * 2.0;
      uvs[vi * 2 + 1] = vz * 14.0;
      baseDepths[vi] = Math.max(0, rawDepth);
      shoreFoams[vi] = sFoam;
      poolFoams[vi] = pFoam;
      waveMask[vi] = shoreMask;

      const [r, g, b] = computeWaterColorAndFoam(Math.max(0, rawDepth), sFoam, pFoam, crest / 0.34);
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
    frameCount: isLowMem ? 16 : 24,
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
    colors[o] = lerp(br, 0.84, fSmooth * 0.88);
    colors[o + 1] = lerp(bg, 0.92, fSmooth * 0.90);
    colors[o + 2] = lerp(bb, 0.98, fSmooth * 0.94);
  }

  buildWaterNormals(positions, idxAttr.array, vertCount, normals);
  posAttr.needsUpdate = true;
  normAttr.needsUpdate = true;
  colAttr.needsUpdate = true;
}
