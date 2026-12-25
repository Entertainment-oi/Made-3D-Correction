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
export function createCinematicPbrTextures({ sizeScale = 1 } = {}) {
  const probe = makeCanvas(2, 2);
  if (!probe) return null;
  const scale = Math.max(0.25, Math.min(1, Number(sizeScale) || 1));
  const scaled = (n, min = 32) => Math.max(min, Math.round(n * scale));

  // 1) Terrain granite/snow heightfield -> seamless normal map, roughness map & subtle detail albedo
  const tSize = scaled(256, 64);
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
  const mSize = scaled(256, 64);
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
  const fW = scaled(256, 64);
  const fH = scaled(128, 32);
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

  // 5) Seamless vertically-tileable waterfall ribbon texture (GPU UV-scrolled, feathered side edges)
  const wfW = scaled(256, 64);
  const wfH = scaled(256, 64);
  const wfCanvas = makeCanvas(wfW, wfH);
  const wfCtx = wfCanvas.getContext('2d');
  const wfImg = wfCtx.createImageData(wfW, wfH);
  for (let y = 0; y < wfH; y++) {
    const v = y / wfH; // Exact [0, 1) period so wrapT='repeat' has zero seam
    for (let x = 0; x < wfW; x++) {
      const u = x / (wfW - 1);
      // Soft feathered sides so waterfall blends organically into dark granite cliffs
      const side = Math.pow(Math.sin(u * Math.PI), 1.4);
      // Multi-scale elongated vertical ribbons (integer baseFreq in v = seamless repeat!)
      const ribA = tileableFbm(u * 2.0, v, 8, 4, 419);
      const ribB = tileableFbm(u * 4.0, v * 2.0, 6, 3, 601);
      const micro = tileableFbm(u * 6.0, v * 3.0, 8, 2, 733);
      const ribbons = Math.max(0, Math.min(1, ribA * 0.56 + ribB * 0.34 + micro * 0.24 - 0.14));
      // Sharp white-silver aerated foam strands floating over translucent glacial blue gaps
      const foam = Math.pow(Math.max(0, ribbons * 1.18 - 0.12), 1.45);
      const strand = Math.pow(Math.max(0, Math.sin(u * 42 + ribA * 5.0) * 0.5 + 0.5), 3.0) * 0.28;
      const foamFinal = Math.max(0, Math.min(1, foam + strand * ribB));
      const alpha = Math.max(0, Math.min(1, side * (0.14 + ribbons * 0.62 + foamFinal * 0.36)));
      const idx = (y * wfW + x) * 4;
      // Realistic moonlit alpine water: deep slate-teal troughs -> crisp icy foam crests
      wfImg.data[idx] = clampByte(34 + foamFinal * 188);
      wfImg.data[idx + 1] = clampByte(74 + foamFinal * 164);
      wfImg.data[idx + 2] = clampByte(124 + foamFinal * 124);
      wfImg.data[idx + 3] = clampByte(alpha * 255);
    }
  }
  wfCtx.putImageData(wfImg, 0, 0);
  const waterfallTex = new Texture(wfCanvas, {
    colorSpace: 'srgb',
    wrapS: 'clamp',
    wrapT: 'repeat',
  });

  // 5b) Seamless upper river current ribbon texture (flows toward the waterfall crest)
  const rcW = scaled(128, 32);
  const rcH = scaled(256, 64);
  const rcCanvas = makeCanvas(rcW, rcH);
  const rcCtx = rcCanvas.getContext('2d');
  const rcImg = rcCtx.createImageData(rcW, rcH);
  for (let y = 0; y < rcH; y++) {
    const v = y / rcH; // Exact [0, 1) period for seamless repeat
    for (let x = 0; x < rcW; x++) {
      const u = x / (rcW - 1);
      const side = Math.pow(Math.sin(u * Math.PI), 1.6);
      const flowA = tileableFbm(u * 2.0, v, 6, 3, 947);
      const flowB = tileableFbm(u * 4.0, v * 2.0, 6, 3, 1019);
      const streak = Math.max(0, flowA * 0.6 + flowB * 0.55 - 0.38);
      const alpha = Math.max(0, Math.min(1, side * streak * 1.45));
      const idx = (y * rcW + x) * 4;
      rcImg.data[idx] = clampByte(112 + streak * 135);
      rcImg.data[idx + 1] = clampByte(158 + streak * 90);
      rcImg.data[idx + 2] = clampByte(214 + streak * 40);
      rcImg.data[idx + 3] = clampByte(alpha * 255);
    }
  }
  rcCtx.putImageData(rcImg, 0, 0);
  const riverCurrentTex = new Texture(rcCanvas, {
    colorSpace: 'srgb',
    wrapS: 'clamp',
    wrapT: 'repeat',
  });

  // 6) Feathered radial plunge-pool foam texture (eliminates polygon disc edge)
  const fmSize = scaled(256, 64);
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
  const bdW = scaled(256, 64);
  const bdH = scaled(128, 32);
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

  // 8) Ultra-light seamless 128x128 water micro-ripple normal & glint roughness maps (shared across lake, river & waterfall)
  const wSize = scaled(128, 64);
  const wHeights = new Float32Array(wSize * wSize);
  for (let y = 0; y < wSize; y++) {
    const v = y / wSize;
    for (let x = 0; x < wSize; x++) {
      const u = x / wSize;
      const r1 = tileableFbm(u, v, 6, 3, 701);
      const r2 = tileableFbm(u, v, 14, 2, 733);
      const wave = Math.sin((v * 4 + r1 * 1.4) * Math.PI * 2) * 0.22;
      const cross = Math.cos((u * 3 - v * 2 + r2 * 0.8) * Math.PI * 2) * 0.14;
      wHeights[y * wSize + x] = r1 * 0.42 + r2 * 0.24 + wave + cross;
    }
  }
  const wNormCanvas = makeCanvas(wSize, wSize);
  const wRoughCanvas = makeCanvas(wSize, wSize);
  const wnCtx = wNormCanvas.getContext('2d');
  const wrCtx = wRoughCanvas.getContext('2d');
  const wnImg = wnCtx.createImageData(wSize, wSize);
  const wrImg = wrCtx.createImageData(wSize, wSize);
  const wStr = 4.2;
  for (let y = 0; y < wSize; y++) {
    const ym = (y - 1 + wSize) % wSize;
    const yp = (y + 1) % wSize;
    for (let x = 0; x < wSize; x++) {
      const xm = (x - 1 + wSize) % wSize;
      const xp = (x + 1) % wSize;
      const dx = (wHeights[y * wSize + xm] - wHeights[y * wSize + xp]) * wStr;
      const dy = (wHeights[ym * wSize + x] - wHeights[yp * wSize + x]) * wStr;
      const dz = 1.0;
      const len = Math.hypot(dx, dy, dz) || 1;
      const idx = (y * wSize + x) * 4;
      wnImg.data[idx] = clampByte(((dx / len) * 0.5 + 0.5) * 255);
      wnImg.data[idx + 1] = clampByte(((dy / len) * 0.5 + 0.5) * 255);
      wnImg.data[idx + 2] = clampByte(((dz / len) * 0.5 + 0.5) * 255);
      wnImg.data[idx + 3] = 255;

      const hVal = wHeights[y * wSize + x];
      const rough = Math.max(0.05, Math.min(0.42, 0.14 + (0.6 - hVal) * 0.22));
      const rb = clampByte(rough * 255);
      wrImg.data[idx] = rb;
      wrImg.data[idx + 1] = rb;
      wrImg.data[idx + 2] = rb;
      wrImg.data[idx + 3] = 255;
    }
  }
  wnCtx.putImageData(wnImg, 0, 0);
  wrCtx.putImageData(wrImg, 0, 0);
  const waterNormalTex = new Texture(wNormCanvas, {
    colorSpace: 'linear',
    wrapS: 'repeat',
    wrapT: 'repeat',
  });
  waterNormalTex.repeat.set(3, 3);
  const waterRoughnessTex = new Texture(wRoughCanvas, {
    colorSpace: 'linear',
    wrapS: 'repeat',
    wrapT: 'repeat',
  });
  waterRoughnessTex.repeat.set(3, 3);

  return {
    terrainNormalTex,
    terrainRoughnessTex,
    terrainDetailTex,
    moonTex,
    mistTex,
    metalNormalTex,
    waterfallTex,
    riverCurrentTex,
    foamTex,
    textBackdropTex,
    waterNormalTex,
    waterRoughnessTex,
    dispose() {
      terrainNormalTex.dispose();
      terrainRoughnessTex.dispose();
      terrainDetailTex.dispose();
      moonTex.dispose();
      mistTex.dispose();
      metalNormalTex.dispose();
      waterfallTex.dispose();
      riverCurrentTex.dispose();
      foamTex.dispose();
      textBackdropTex.dispose();
      waterNormalTex.dispose();
      waterRoughnessTex.dispose();
    },
  };
}
