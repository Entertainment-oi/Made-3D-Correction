import { Texture } from '../../../made3d.module.js';

function hash2(ix, iy, period, seed) {
  const x = ((ix % period) + period) % period;
  const y = ((iy % period) + period) % period;
  let h = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return ((h >>> 0) % 100000) / 100000;
}

function tileableValueNoise(u, v, freq, seed) {
  const px = u * freq;
  const py = v * freq;
  const x0 = Math.floor(px);
  const y0 = Math.floor(py);
  const fx = px - x0;
  const fy = py - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const n00 = hash2(x0, y0, freq, seed);
  const n10 = hash2(x0 + 1, y0, freq, seed);
  const n01 = hash2(x0, y0 + 1, freq, seed);
  const n11 = hash2(x0 + 1, y0 + 1, freq, seed);
  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function tileableFbm(u, v, baseFreq, octaves, seed) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let freq = baseFreq;
  for (let i = 0; i < octaves; i++) {
    sum += tileableValueNoise(u, v, freq, seed + i * 31) * amp;
    norm += amp;
    freq *= 2;
    amp *= 0.5;
  }
  return sum / Math.max(1e-6, norm);
}

function makeCanvas(w, h) {
  if (typeof document === 'undefined' || !document.createElement) return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function clampByte(v) {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

/**
 * Generates seamless procedural PBR textures for the Beta 0.2.6 realistic alpine cinematic.
 * Returns null cleanly in non-DOM environments (Node unit tests / SSR).
 */
export function createCinematicPbrTextures() {
  const probe = makeCanvas(2, 2);
  if (!probe) return null;

  // 1) Terrain granite/snow heightfield -> seamless normal map, roughness map & subtle detail albedo
  const tSize = 256;
  const heights = new Float32Array(tSize * tSize);
  for (let y = 0; y < tSize; y++) {
    const v = y / tSize;
    for (let x = 0; x < tSize; x++) {
      const u = x / tSize;
      // Layered rock strata + crisp fractured ridge noise + fine mineral grain
      const macro = tileableFbm(u, v, 6, 4, 101);
      const ridge = 1 - Math.abs(tileableFbm(u * 1.0, v * 1.0, 12, 3, 211) * 2 - 1);
      const strata = Math.sin((v * 10 + macro * 2.1) * Math.PI * 2) * 0.14;
      const grit = tileableFbm(u, v, 32, 2, 307) * 0.18;
      heights[y * tSize + x] = macro * 0.48 + ridge * ridge * 0.34 + strata + grit;
    }
  }

  const normalCanvas = makeCanvas(tSize, tSize);
  const roughCanvas = makeCanvas(tSize, tSize);
  const detailCanvas = makeCanvas(tSize, tSize);
  const nCtx = normalCanvas.getContext('2d');
  const rCtx = roughCanvas.getContext('2d');
  const dCtx = detailCanvas.getContext('2d');
  const nImg = nCtx.createImageData(tSize, tSize);
  const rImg = rCtx.createImageData(tSize, tSize);
  const dImg = dCtx.createImageData(tSize, tSize);

  const strength = 5.4;
  for (let y = 0; y < tSize; y++) {
    const ym = (y - 1 + tSize) % tSize;
    const yp = (y + 1) % tSize;
    for (let x = 0; x < tSize; x++) {
      const xm = (x - 1 + tSize) % tSize;
      const xp = (x + 1) % tSize;
      const hL = heights[y * tSize + xm];
      const hR = heights[y * tSize + xp];
      const hD = heights[ym * tSize + x];
      const hU = heights[yp * tSize + x];
      const dx = (hL - hR) * strength;
      const dy = (hD - hU) * strength;
      const dz = 1.0;
      const len = Math.hypot(dx, dy, dz) || 1;
      const idx = (y * tSize + x) * 4;

      nImg.data[idx] = clampByte(((dx / len) * 0.5 + 0.5) * 255);
      nImg.data[idx + 1] = clampByte(((dy / len) * 0.5 + 0.5) * 255);
      nImg.data[idx + 2] = clampByte(((dz / len) * 0.5 + 0.5) * 255);
      nImg.data[idx + 3] = 255;

      // Roughness: crevices slightly rougher, exposed rock ridges subtly glisten in moonlight
      const hVal = heights[y * tSize + x];
      const slope = Math.min(1, Math.hypot(hL - hR, hD - hU) * 6.0);
      const rough = Math.max(0.46, Math.min(0.96, 0.88 - slope * 0.2 + (hVal - 0.5) * 0.14));
      const rb = clampByte(rough * 255);
      rImg.data[idx] = rb;
      rImg.data[idx + 1] = rb;
      rImg.data[idx + 2] = rb;
      rImg.data[idx + 3] = 255;

      // Neutral high-value micro-detail map multiplied onto vertex colors (rock cracks & mineral sparkle)
      const shade = Math.max(0.68, Math.min(1.0, 0.78 + hVal * 0.22 - slope * 0.16));
      const db = clampByte(shade * 255);
      dImg.data[idx] = db;
      dImg.data[idx + 1] = db;
      dImg.data[idx + 2] = clampByte(Math.min(1, shade * 1.02) * 255);
      dImg.data[idx + 3] = 255;
    }
  }
  nCtx.putImageData(nImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  dCtx.putImageData(dImg, 0, 0);

  const terrainNormalTex = new Texture(normalCanvas, {
    colorSpace: 'linear',
    wrapS: 'repeat',
    wrapT: 'repeat',
  });
  terrainNormalTex.repeat.set(16, 18);

  const terrainRoughnessTex = new Texture(roughCanvas, {
    colorSpace: 'linear',
    wrapS: 'repeat',
    wrapT: 'repeat',
  });
  terrainRoughnessTex.repeat.set(16, 18);

  const terrainDetailTex = new Texture(detailCanvas, {
    colorSpace: 'srgb',
    wrapS: 'repeat',
    wrapT: 'repeat',
  });
  terrainDetailTex.repeat.set(16, 18);

  // 2) Realistic cratered full moon albedo texture (Maria seas + highlands + impact craters)
  const mSize = 256;
  const moonCanvas = makeCanvas(mSize, mSize);
  const mCtx = moonCanvas.getContext('2d');
  const mImg = mCtx.createImageData(mSize, mSize);

  const craters = [
    { x: 0.34, y: 0.36, r: 0.16, dark: 0.28 },
    { x: 0.56, y: 0.28, r: 0.13, dark: 0.24 },
    { x: 0.48, y: 0.52, r: 0.19, dark: 0.26 },
    { x: 0.68, y: 0.58, r: 0.12, dark: 0.22 },
    { x: 0.27, y: 0.6, r: 0.11, dark: 0.2 },
    { x: 0.61, y: 0.42, r: 0.08, dark: 0.18 },
    { x: 0.41, y: 0.68, r: 0.055, dark: 0.14 },
    { x: 0.52, y: 0.74, r: 0.04, dark: 0.12 },
    { x: 0.29, y: 0.46, r: 0.05, dark: 0.15 },
    { x: 0.72, y: 0.34, r: 0.06, dark: 0.16 },
  ];

  for (let y = 0; y < mSize; y++) {
    const v = y / mSize;
    for (let x = 0; x < mSize; x++) {
      const u = x / mSize;
      const mariaNoise = tileableFbm(u, v, 5, 4, 709);
      const fine = tileableFbm(u, v, 18, 3, 811);
      let lum = 0.8 + mariaNoise * 0.2 + fine * 0.1;

      for (let i = 0; i < craters.length; i++) {
        const c = craters[i];
        let du = Math.abs(u - c.x);
        if (du > 0.5) du = 1 - du;
        const dv = v - c.y;
        const dist = Math.hypot(du, dv) / c.r;
        if (dist < 1.25) {
          const bowl = dist < 0.88 ? (1 - dist / 0.88) : 0;
          const rim = dist >= 0.78 && dist <= 1.2 ? Math.sin(((dist - 0.78) / 0.42) * Math.PI) * 0.1 : 0;
          lum -= bowl * bowl * c.dark * (0.65 + fine * 0.55);
          lum += rim;
        }
      }

      // Subtle cool-silver lunar tone so bloom creates a natural night-sky glow
      const idx = (y * mSize + x) * 4;
      const base = Math.max(0.46, Math.min(1.0, lum));
      mImg.data[idx] = clampByte(base * 238);
      mImg.data[idx + 1] = clampByte(base * 245);
      mImg.data[idx + 2] = clampByte(Math.min(1, base * 1.04) * 255);
      mImg.data[idx + 3] = 255;
    }
  }
  mCtx.putImageData(mImg, 0, 0);
  const moonTex = new Texture(moonCanvas, {
    colorSpace: 'srgb',
    wrapS: 'repeat',
    wrapT: 'clamp',
  });

  // 3) Soft feathered volumetric valley mist texture (eliminates hard plane borders!)
  const fW = 256;
  const fH = 128;
  const mistCanvas = makeCanvas(fW, fH);
  const fCtx = mistCanvas.getContext('2d');
  const fImg = fCtx.createImageData(fW, fH);
  for (let y = 0; y < fH; y++) {
    const v = y / (fH - 1);
    const edgeY = Math.sin(v * Math.PI);
    const softY = edgeY * edgeY;
    for (let x = 0; x < fW; x++) {
      const u = x / (fW - 1);
      const edgeX = Math.sin(u * Math.PI);
      const softX = Math.pow(edgeX, 1.8);
      const wisp = tileableFbm(u, v, 5, 4, 521);
      const wisp2 = tileableFbm(u * 2, v, 6, 3, 613);
      const alpha = Math.max(0, Math.min(1, softX * softY * (wisp * 0.72 + wisp2 * 0.42)));
      const idx = (y * fW + x) * 4;
      fImg.data[idx] = 152;
      fImg.data[idx + 1] = 186;
      fImg.data[idx + 2] = 232;
      fImg.data[idx + 3] = clampByte(alpha * 255);
    }
  }
  fCtx.putImageData(fImg, 0, 0);
  const mistTex = new Texture(mistCanvas, {
    colorSpace: 'srgb',
    wrapS: 'clamp',
    wrapT: 'clamp',
  });

  // 4) Brushed dark-silver metallic normal map for extruded 3D titles
  const txSize = 128;
  const textNormCanvas = makeCanvas(txSize, txSize);
  const tnCtx = textNormCanvas.getContext('2d');
  const tnImg = tnCtx.createImageData(txSize, txSize);
  for (let y = 0; y < txSize; y++) {
    const v = y / txSize;
    for (let x = 0; x < txSize; x++) {
      const u = x / txSize;
      const brush = (tileableValueNoise(u, v, 4, 907) - 0.5) * 0.2 + (tileableValueNoise(u, v, 32, 919) - 0.5) * 0.08;
      const nx = brush * 0.18;
      const ny = (tileableValueNoise(u, v, 24, 929) - 0.5) * 0.28;
      const nz = 1.0;
      const l = Math.hypot(nx, ny, nz) || 1;
      const idx = (y * txSize + x) * 4;
      tnImg.data[idx] = clampByte(((nx / l) * 0.5 + 0.5) * 255);
      tnImg.data[idx + 1] = clampByte(((ny / l) * 0.5 + 0.5) * 255);
      tnImg.data[idx + 2] = clampByte(((nz / l) * 0.5 + 0.5) * 255);
      tnImg.data[idx + 3] = 255;
    }
  }
  tnCtx.putImageData(tnImg, 0, 0);
  const metalNormalTex = new Texture(textNormCanvas, {
    colorSpace: 'linear',
    wrapS: 'repeat',
    wrapT: 'repeat',
  });
  metalNormalTex.repeat.set(3, 1);

  // 5) Feathered vertical waterfall curtain texture (streaky ice-water, zero hard borders)
  const wfW = 256;
  const wfH = 256;
  const wfCanvas = makeCanvas(wfW, wfH);
  const wfCtx = wfCanvas.getContext('2d');
  const wfImg = wfCtx.createImageData(wfW, wfH);
  for (let y = 0; y < wfH; y++) {
    const v = y / (wfH - 1); // 0 = top crest, 1 = splash base
    const edgeY = Math.sin(v * Math.PI);
    const topFade = Math.min(1, v / 0.14);
    const botFade = Math.min(1, (1 - v) / 0.18);
    const vMask = Math.pow(topFade * botFade, 0.75);
    const baseFoam = Math.pow(Math.max(0, (v - 0.58) / 0.42), 1.6);
    const crestFoam = Math.pow(Math.max(0, (0.28 - v) / 0.28), 1.5);
    for (let x = 0; x < wfW; x++) {
      const u = x / (wfW - 1);
      const side = Math.pow(Math.sin(u * Math.PI), 1.65);
      // Vertically elongated cascading streaks
      const streakA = tileableFbm(u * 2.4, v * 0.65, 8, 4, 419);
      const streakB = tileableFbm(u * 5.2, v * 1.1, 6, 3, 601);
      const streaks = Math.max(0, Math.min(1, streakA * 0.68 + streakB * 0.44 - 0.16));
      const foam = Math.max(0, Math.min(1, streaks * 0.68 + baseFoam * 0.52 + crestFoam * 0.36));
      const alpha = Math.max(0, Math.min(1, side * vMask * (0.26 + streaks * 0.58 + baseFoam * 0.35 + edgeY * 0.08)));
      const idx = (y * wfW + x) * 4;
      // Moody moonlit alpine palette: deep glacial blue -> soft silver foam
      wfImg.data[idx] = clampByte(38 + foam * 145);
      wfImg.data[idx + 1] = clampByte(78 + foam * 136);
      wfImg.data[idx + 2] = clampByte(132 + foam * 112);
      wfImg.data[idx + 3] = clampByte(alpha * 255);
    }
  }
  wfCtx.putImageData(wfImg, 0, 0);
  const waterfallTex = new Texture(wfCanvas, {
    colorSpace: 'srgb',
    wrapS: 'clamp',
    wrapT: 'clamp',
  });

  // 6) Feathered radial plunge-pool foam texture (eliminates polygon disc edge)
  const fmSize = 256;
  const fmCanvas = makeCanvas(fmSize, fmSize);
  const fmCtx = fmCanvas.getContext('2d');
  const fmImg = fmCtx.createImageData(fmSize, fmSize);
  for (let y = 0; y < fmSize; y++) {
    const dy = (y / (fmSize - 1)) * 2 - 1;
    for (let x = 0; x < fmSize; x++) {
      const dx = (x / (fmSize - 1)) * 2 - 1;
      const dist = Math.hypot(dx, dy);
      const falloff = Math.max(0, 1 - Math.min(1, dist / 0.94));
      const soft = falloff * falloff * (3 - 2 * falloff);
      const wisp = tileableFbm(x / fmSize, y / fmSize, 6, 4, 823);
      const rings = 0.72 + 0.28 * Math.sin(dist * 14.0 - wisp * 3.5);
      const core = Math.pow(Math.max(0, 1 - dist / 0.55), 1.8);
      const alpha = Math.max(0, Math.min(1, soft * (wisp * 0.65 * rings + core * 0.65)));
      const idx = (y * fmSize + x) * 4;
      fmImg.data[idx] = clampByte(115 + core * 95);
      fmImg.data[idx + 1] = clampByte(162 + core * 68);
      fmImg.data[idx + 2] = clampByte(218 + core * 32);
      fmImg.data[idx + 3] = clampByte(alpha * 255);
    }
  }
  fmCtx.putImageData(fmImg, 0, 0);
  const foamTex = new Texture(fmCanvas, {
    colorSpace: 'srgb',
    wrapS: 'clamp',
    wrapT: 'clamp',
  });

  // 7) Ultra-soft feathered dark radial backdrop halo for floating 3D title contrast
  const bdW = 256;
  const bdH = 128;
  const bdCanvas = makeCanvas(bdW, bdH);
  const bdCtx = bdCanvas.getContext('2d');
  const bdImg = bdCtx.createImageData(bdW, bdH);
  for (let y = 0; y < bdH; y++) {
    const dy = (y / (bdH - 1)) * 2 - 1;
    for (let x = 0; x < bdW; x++) {
      const dx = (x / (bdW - 1)) * 2 - 1;
      const dist = Math.hypot(dx, dy);
      const t = Math.max(0, 1 - Math.min(1, dist / 0.92));
      const alpha = Math.pow(t * t * (3 - 2 * t), 1.6);
      const idx = (y * bdW + x) * 4;
      bdImg.data[idx] = 4;
      bdImg.data[idx + 1] = 10;
      bdImg.data[idx + 2] = 22;
      bdImg.data[idx + 3] = clampByte(alpha * 255);
    }
  }
  bdCtx.putImageData(bdImg, 0, 0);
  const textBackdropTex = new Texture(bdCanvas, {
    colorSpace: 'srgb',
    wrapS: 'clamp',
    wrapT: 'clamp',
  });

  return {
    terrainNormalTex,
    terrainRoughnessTex,
    terrainDetailTex,
    moonTex,
    mistTex,
    metalNormalTex,
    waterfallTex,
    foamTex,
    textBackdropTex,
    dispose() {
      terrainNormalTex.dispose();
      terrainRoughnessTex.dispose();
      terrainDetailTex.dispose();
      moonTex.dispose();
      mistTex.dispose();
      metalNormalTex.dispose();
      waterfallTex.dispose();
      foamTex.dispose();
      textBackdropTex.dispose();
    },
  };
}
