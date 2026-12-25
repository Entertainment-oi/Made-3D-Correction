import { Texture } from './Texture.js';

const PI = Math.PI;
const TAU = Math.PI * 2;

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const s2l = (v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));

const _f32Scratch = new Float32Array(1);
const _u32Scratch = new Uint32Array(_f32Scratch.buffer);

function floatToHalf(val) {
  _f32Scratch[0] = Number.isFinite(val) ? val : 0;
  const x = _u32Scratch[0];
  const sign = (x >> 16) & 0x8000;
  const exp = (x >> 23) & 0xff;
  let mant = x & 0x7fffff;
  if (exp === 0xff) return sign | 0x7c00 | (mant ? 0x0200 : 0);
  const newExp = exp - 127 + 15;
  if (newExp >= 31) return sign | 0x7c00;
  if (newExp <= 0) {
    if (newExp < -10) return sign;
    mant = (mant | 0x800000) >> (1 - newExp);
    return sign | ((mant + 0x1000) >> 13);
  }
  const rounded = mant + 0x1000;
  if (rounded & 0x800000) {
    return (newExp + 1 >= 31) ? (sign | 0x7c00) : (sign | ((newExp + 1) << 10));
  }
  return sign | (newExp << 10) | (rounded >> 13);
}

function toUint8Array(input) {
  if (input instanceof Uint8Array) return input;
  if (input instanceof ArrayBuffer) return new Uint8Array(input);
  if (ArrayBuffer.isView(input)) {
    return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  }
  throw new Error('EnvironmentLoader: buffer inválido.');
}

/**
 * Calcula los 9 coeficientes de Armónicos Esféricos L2 (irradiancia / π)
 * en un arreglo Float32Array(36) alineado a 9 vec4 (r, g, b, 0) a partir de una
 * textura equirectangular Float32 RGBA (fila y=0 en el cenit +Y).
 */
export function computeIrradianceSH(rgbaFloat, width, height) {
  const sh = new Float32Array(36);
  if (!rgbaFloat || !width || !height) return sh;

  // Factores de convolución coseno normalizados por π (Ramamoorthi & Hanrahan, dividido por π)
  const A0 = 1.0;
  const A1 = 2.0 / 3.0;
  const A2 = 0.25;

  const Y00 = 0.28209479177387814;
  const Y1 = 0.4886025119029199;
  const Y2n = 1.0925484305920792;
  const Y20 = 0.31539156525252005;
  const Y22 = 0.5462742152960396;

  const acc = new Float64Array(27);
  let totalWeight = 0;

  const dPhi = TAU / width;
  const dTheta = PI / height;

  for (let y = 0; y < height; y++) {
    const v = (y + 0.5) / height;
    const theta = v * PI;
    const sinTheta = Math.sin(theta);
    const dy = Math.cos(theta);
    const dw = Math.max(1e-6, sinTheta * dTheta * dPhi);

    for (let x = 0; x < width; x++) {
      const u = (x + 0.5) / width;
      const phi = (u - 0.5) * TAU;
      const dx = sinTheta * Math.cos(phi);
      const dz = sinTheta * Math.sin(phi);

      const off = (y * width + x) * 4;
      // Clampear picos extremos para estabilidad numérica de SH manteniendo balance energético
      const r = Math.min(rgbaFloat[off] || 0, 64);
      const g = Math.min(rgbaFloat[off + 1] || 0, 64);
      const b = Math.min(rgbaFloat[off + 2] || 0, 64);

      const b0 = Y00;
      const b1 = Y1 * dy;
      const b2 = Y1 * dz;
      const b3 = Y1 * dx;
      const b4 = Y2n * dx * dz;
      const b5 = Y2n * dz * dy;
      const b6 = Y20 * (3 * dy * dy - 1);
      const b7 = Y2n * dx * dy;
      const b8 = Y22 * (dx * dx - dz * dz);

      const basis = [b0, b1, b2, b3, b4, b5, b6, b7, b8];
      for (let k = 0; k < 9; k++) {
        const w = basis[k] * dw;
        acc[k * 3 + 0] += r * w;
        acc[k * 3 + 1] += g * w;
        acc[k * 3 + 2] += b * w;
      }
      totalWeight += dw;
    }
  }

  // Normalizar peso esférico exacto (~4π)
  const norm = totalWeight > 0 ? (TAU * 2) / totalWeight : 1;
  const bands = [A0, A1, A1, A1, A2, A2, A2, A2, A2];
  const weights = [Y00, Y1, Y1, Y1, Y2n, Y2n, Y20, Y2n, Y22];
  for (let k = 0; k < 9; k++) {
    const scale = norm * bands[k] * weights[k];
    sh[k * 4 + 0] = acc[k * 3 + 0] * scale;
    sh[k * 4 + 1] = acc[k * 3 + 1] * scale;
    sh[k * 4 + 2] = acc[k * 3 + 2] * scale;
    sh[k * 4 + 3] = 0;
  }
  return sh;
}

function buildMipmapsFromFloat(rgbaFloat, width, height) {
  let maxVal = 1.0;
  const totalPx = width * height;
  for (let i = 0; i < totalPx; i++) {
    const o = i * 4;
    const m = Math.max(rgbaFloat[o], rgbaFloat[o + 1], rgbaFloat[o + 2]);
    if (m > maxVal) maxVal = m;
  }
  // Limitar ganancia para preservar precisión 8-bit en tonos medios
  const gain = Math.max(1.0, Math.min(16.0, maxVal));
  const invGain = 1.0 / gain;

  const mipmaps = [];
  let curFloat = rgbaFloat;
  let w = width;
  let h = height;

  while (true) {
    const u8 = new Uint8Array(w * h * 4);
    const f16 = new Uint16Array(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      const o = i * 4;
      const lr = Math.max(0, curFloat[o + 0] * invGain);
      const lg = Math.max(0, curFloat[o + 1] * invGain);
      const lb = Math.max(0, curFloat[o + 2] * invGain);
      u8[o + 0] = Math.round(clamp01(lr) * 255);
      u8[o + 1] = Math.round(clamp01(lg) * 255);
      u8[o + 2] = Math.round(clamp01(lb) * 255);
      u8[o + 3] = 255;
      f16[o + 0] = floatToHalf(lr);
      f16[o + 1] = floatToHalf(lg);
      f16[o + 2] = floatToHalf(lb);
      f16[o + 3] = 0x3c00;
    }
    mipmaps.push({ data: u8, halfData: f16, width: w, height: h });

    if (w === 1 && h === 1) break;
    const nw = Math.max(1, w >> 1);
    const nh = Math.max(1, h >> 1);
    const nextFloat = new Float32Array(nw * nh * 4);

    // Filtro separable suave 4x4 wrap-X / clamp-Y ponderado por ángulo sólido sin(theta)
    // para evitar pellizcos en los polos y ofrecer reflejos rugosos más limpios.
    const rowSin = new Float32Array(h);
    for (let ry = 0; ry < h; ry++) {
      rowSin[ry] = Math.max(0.08, Math.sin(((ry + 0.5) / h) * PI));
    }

    for (let y = 0; y < nh; y++) {
      const sy = Math.min(h - 1, y * 2);
      const sy0 = Math.max(0, sy - 1);
      const sy2 = Math.min(h - 1, sy + 1);
      const sy3 = Math.min(h - 1, sy + 2);
      const yRows = [sy0, sy, sy2, sy3];
      const yBaseW = [0.16, 0.34, 0.34, 0.16];
      const xBaseW = [0.16, 0.34, 0.34, 0.16];
      for (let x = 0; x < nw; x++) {
        const sx = x * 2;
        const sxL = (sx - 1 + w) % w;
        const sxR = (sx + 1) % w;
        const sxR2 = (sx + 2) % w;
        const xCols = [sxL, sx, sxR, sxR2];

        let r = 0, g = 0, b = 0, wSum = 0;
        for (let ryIdx = 0; ryIdx < 4; ryIdx++) {
          const py = yRows[ryIdx];
          const wy = yBaseW[ryIdx] * rowSin[py];
          const rowOff = py * w;
          for (let rxIdx = 0; rxIdx < 4; rxIdx++) {
            const px = xCols[rxIdx];
            const wt = wy * xBaseW[rxIdx];
            const idx = (rowOff + px) * 4;
            r += curFloat[idx + 0] * wt;
            g += curFloat[idx + 1] * wt;
            b += curFloat[idx + 2] * wt;
            wSum += wt;
          }
        }
        const dst = (y * nw + x) * 4;
        const invW = wSum > 0 ? 1 / wSum : 1;
        nextFloat[dst + 0] = r * invW;
        nextFloat[dst + 1] = g * invW;
        nextFloat[dst + 2] = b * invW;
        nextFloat[dst + 3] = 1;
      }
    }
    curFloat = nextFloat;
    w = nw;
    h = nh;
  }

  return { mipmaps, gain, maxMip: Math.max(0, mipmaps.length - 1) };
}

function finalizeEnvTexture(rgbaFloat, width, height, preset = 'hdr') {
  const sh = computeIrradianceSH(rgbaFloat, width, height);
  const { mipmaps, gain, maxMip } = buildMipmapsFromFloat(rgbaFloat, width, height);
  const tex = new Texture(null, {
    mipmaps,
    width,
    height,
    colorSpace: 'linear',
    flipY: false,
    wrapS: 'repeat',
    wrapT: 'clamp',
    minFilter: 'linear-mipmap',
    magFilter: 'linear',
  });
  tex.userData.ibl = {
    sh,
    gain,
    maxMip,
    preset,
    width,
    height,
  };
  return tex;
}

/**
 * Parsea un archivo Radiance HDR (.hdr / RGBE) y construye un mapa equirectangular
 * con cadena de mipmaps + armónicos esféricos L2 para iluminación IBL.
 */
export function parseRGBE(buffer) {
  const u8 = toUint8Array(buffer);
  let pos = 0;

  const readLine = () => {
    const start = pos;
    while (pos < u8.length && u8[pos] !== 0x0a) pos++;
    let end = pos;
    if (end > start && u8[end - 1] === 0x0d) end--;
    if (pos < u8.length && u8[pos] === 0x0a) pos++;
    let line = '';
    for (let i = start; i < end; i++) line += String.fromCharCode(u8[i]);
    return line;
  };

  const magic = readLine();
  if (!magic.startsWith('#?RADIANCE') && !magic.startsWith('#?RGBE')) {
    throw new Error('parseRGBE: cabecera Radiance HDR no válida.');
  }

  let exposure = 1.0;
  let formatValid = false;
  while (pos < u8.length) {
    const line = readLine();
    if (!line.trim()) break;
    if (line.startsWith('FORMAT=')) {
      const fmt = line.slice(7).trim();
      if (fmt === '32-bit_rle_rgbe' || fmt === '32-bit_rle_xyze') formatValid = true;
    } else if (line.startsWith('EXPOSURE=')) {
      const ex = parseFloat(line.slice(9).trim());
      if (Number.isFinite(ex) && ex > 0) exposure *= ex;
    }
  }
  if (!formatValid && pos >= u8.length) {
    throw new Error('parseRGBE: archivo HDR incompleto.');
  }

  const resLine = readLine().trim();
  const match = resLine.match(/^([-+][XY])\s+(\d+)\s+([-+][XY])\s+(\d+)$/);
  if (!match) {
    throw new Error(`parseRGBE: resolución inválida "${resLine}".`);
  }

  const axisA = match[1];
  const dimA = parseInt(match[2], 10);
  const axisB = match[3];
  const dimB = parseInt(match[4], 10);

  const flipY = axisA === '+Y';
  const flipX = axisB === '-X';
  const height = axisA.endsWith('Y') ? dimA : dimB;
  const width = axisB.endsWith('X') ? dimB : dimA;

  if (!width || !height || width > 16384 || height > 16384) {
    throw new Error(`parseRGBE: dimensiones fuera de rango (${width}×${height}).`);
  }

  const rgbaFloat = new Float32Array(width * height * 4);
  const scanline = new Uint8Array(width * 4);
  const invExposure = 1.0 / exposure;

  for (let y = 0; y < height; y++) {
    if (pos + 4 > u8.length) break;
    const b0 = u8[pos];
    const b1 = u8[pos + 1];
    const b2 = u8[pos + 2];
    const b3 = u8[pos + 3];

    if (b0 !== 2 || b1 !== 2 || (b2 & 0x80) !== 0 || ((b2 << 8) | b3) !== width) {
      // Sin RLE moderno o RLE antiguo sin compresión por canal
      const needed = width * 4;
      if (pos + needed > u8.length) {
        throw new Error('parseRGBE: datos RGBE truncados.');
      }
      scanline.set(u8.subarray(pos, pos + needed));
      pos += needed;
    } else {
      pos += 4;
      for (let ch = 0; ch < 4; ch++) {
        let ptr = 0;
        while (ptr < width && pos < u8.length) {
          const count = u8[pos++];
          if (count > 128) {
            const run = count - 128;
            const val = u8[pos++];
            for (let k = 0; k < run && ptr < width; k++) {
              scanline[ptr++ * 4 + ch] = val;
            }
          } else {
            const run = count;
            for (let k = 0; k < run && ptr < width && pos < u8.length; k++) {
              scanline[ptr++ * 4 + ch] = u8[pos++];
            }
          }
        }
      }
    }

    const dstY = flipY ? (height - 1 - y) : y;
    for (let x = 0; x < width; x++) {
      const dstX = flipX ? (width - 1 - x) : x;
      const sOff = x * 4;
      const r = scanline[sOff];
      const g = scanline[sOff + 1];
      const b = scanline[sOff + 2];
      const e = scanline[sOff + 3];
      const dOff = (dstY * width + dstX) * 4;
      if (e > 0) {
        const f = Math.pow(2.0, e - 128 - 8) * invExposure;
        rgbaFloat[dOff + 0] = (r + 0.5) * f;
        rgbaFloat[dOff + 1] = (g + 0.5) * f;
        rgbaFloat[dOff + 2] = (b + 0.5) * f;
      } else {
        rgbaFloat[dOff + 0] = 0;
        rgbaFloat[dOff + 1] = 0;
        rgbaFloat[dOff + 2] = 0;
      }
      rgbaFloat[dOff + 3] = 1;
    }
  }

  return finalizeEnvTexture(rgbaFloat, width, height, 'hdr');
}

const smoothstep = (e0, e1, x) => {
  const t = clamp01((x - e0) / (e1 - e0 || 1e-6));
  return t * t * (3 - 2 * t);
};

const lerp = (a, b, t) => a + (b - a) * t;

function hash3(ix, iy, iz) {
  let n = ix * 15731 + iy * 789221 + iz * 1376312589;
  n = (n << 13) ^ n;
  return 1.0 - (((n * (n * n * 15731 + 789221) + 1376312589) & 0x7fffffff) / 1073741824.0);
}

function vnoise3(x, y, z) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fy = y - iy;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const uz = fz * fz * (3 - 2 * fz);

  const n000 = hash3(ix, iy, iz);
  const n100 = hash3(ix + 1, iy, iz);
  const n010 = hash3(ix, iy + 1, iz);
  const n110 = hash3(ix + 1, iy + 1, iz);
  const n001 = hash3(ix, iy, iz + 1);
  const n101 = hash3(ix + 1, iy, iz + 1);
  const n011 = hash3(ix, iy + 1, iz + 1);
  const n111 = hash3(ix + 1, iy + 1, iz + 1);

  const nx00 = lerp(n000, n100, ux);
  const nx10 = lerp(n010, n110, ux);
  const nx01 = lerp(n001, n101, ux);
  const nx11 = lerp(n011, n111, ux);
  const nxy0 = lerp(nx00, nx10, uy);
  const nxy1 = lerp(nx01, nx11, uy);
  return lerp(nxy0, nxy1, uz) * 0.5 + 0.5;
}

function fbm3(x, y, z, octaves = 3) {
  let sum = 0;
  let amp = 0.55;
  let freq = 1.0;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += vnoise3(x * freq, y * freq, z * freq) * amp;
    norm += amp;
    freq *= 2.06;
    amp *= 0.48;
  }
  return norm > 0 ? sum / norm : 0.5;
}

function addSoftLight(dir, lightDir, sizeSin, color) {
  const dot = Math.max(0, dir[0] * lightDir[0] + dir[1] * lightDir[1] + dir[2] * lightDir[2]);
  const falloff = Math.pow(dot, Math.max(1, 2.0 / Math.max(0.015, sizeSin * sizeSin)));
  return [color[0] * falloff, color[1] * falloff, color[2] * falloff];
}

function addDiscLight(dir, lightDir, radiusCos, edgeSoftness, color) {
  const dot = dir[0] * lightDir[0] + dir[1] * lightDir[1] + dir[2] * lightDir[2];
  const m = smoothstep(radiusCos - edgeSoftness, radiusCos + edgeSoftness * 0.25, dot);
  return [color[0] * m, color[1] * m, color[2] * m];
}

function addRectBox(dir, center, right, up, halfW, halfH, feather, color) {
  const denom = dir[0] * center[0] + dir[1] * center[1] + dir[2] * center[2];
  if (denom <= 0.05) return [0, 0, 0];
  const dx = dir[0] * right[0] + dir[1] * right[1] + dir[2] * right[2];
  const dy = dir[0] * up[0] + dir[1] * up[1] + dir[2] * up[2];
  const u = dx / denom;
  const v = dy / denom;
  const f = Math.max(0.02, feather || 0.14);
  const edgeX = smoothstep(halfW + f, Math.max(0, halfW - f * 0.35), Math.abs(u));
  const edgeY = smoothstep(halfH + f, Math.max(0, halfH - f * 0.35), Math.abs(v));
  const core = 0.72 + 0.28 * Math.exp(-(u * u) / (halfW * halfW + 0.04) - (v * v) / (halfH * halfH + 0.04));
  const m = edgeX * edgeY * core;
  return [color[0] * m, color[1] * m, color[2] * m];
}

function normVec(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

function crossVec(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function makeBasis(center) {
  const c = normVec(center);
  const upRef = Math.abs(c[1]) > 0.9 ? [0, 0, -1] : [0, 1, 0];
  const right = normVec(crossVec(upRef, c));
  const up = normVec(crossVec(c, right));
  return { center: c, right, up };
}

/**
 * Genera un entorno HDRI procedural equirectangular listo para PBR/IBL.
 * Presets: 'studio', 'sunset', 'overcast', 'night', 'outdoor', 'warehouse',
 *          'golden', 'aurora', 'neon'.
 */
export function createProceduralEnvironment(preset = 'studio', width = 512, height = 256) {
  const mode = String(preset || 'studio').toLowerCase();
  const rgbaFloat = new Float32Array(width * height * 4);

  // Bases ortonormales limpias para paneles de estudio y neón
  const stKey = makeBasis([0.48, 0.68, 0.55]);
  const stFill = makeBasis([-0.82, 0.34, 0.46]);
  const stTop = makeBasis([0.0, 0.98, 0.14]);
  const stRim = makeBasis([-0.24, 0.44, -0.86]);

  const sunSunset = normVec([0.82, 0.13, -0.55]);
  const sunGolden = normVec([0.72, 0.36, -0.59]);
  const sunOutdoor = normVec([0.52, 0.72, 0.45]);
  const skyOvercast = normVec([0.22, 0.9, 0.36]);
  const moonDir = normVec([0.42, 0.66, -0.62]);

  // Bases para tubos LED del estudio neón
  const neonLeft = makeBasis([-0.88, 0.18, 0.44]);
  const neonRight = makeBasis([0.86, 0.22, 0.46]);
  const neonRim = makeBasis([0.08, 0.36, -0.93]);
  const neonTop = makeBasis([0.0, 0.98, 0.18]);

  // Bases para claraboyas arquitectónicas de bodega
  const whBay1 = makeBasis([0.36, 0.88, 0.3]);
  const whBay2 = makeBasis([-0.36, 0.88, -0.3]);
  const whBay3 = makeBasis([0.38, 0.88, -0.28]);
  const whBay4 = makeBasis([-0.38, 0.88, 0.28]);
  const whDoor = makeBasis([0.92, 0.08, 0.38]);
  const whClerestory = makeBasis([-0.92, 0.32, 0.22]);

  // Eje de Vía Láctea sutil para noche
  const mwNormal = normVec([0.55, 0.42, -0.72]);
  // Eje de cortinas de aurora polar
  const auAxis = normVec([0.16, 0.1, -0.98]);

  for (let y = 0; y < height; y++) {
    const v = (y + 0.5) / height;
    const theta = v * PI;
    const sinTheta = Math.sin(theta);
    const dy = Math.cos(theta);

    for (let x = 0; x < width; x++) {
      const u = (x + 0.5) / width;
      const phi = (u - 0.5) * TAU;
      const dx = sinTheta * Math.cos(phi);
      const dz = sinTheta * Math.sin(phi);
      const dir = [dx, dy, dz];

      let r = 0, g = 0, b = 0;

      if (mode === 'sunset') {
        const up = clamp01(dy);
        const down = clamp01(-dy);
        const horiz = Math.exp(-Math.abs(dy) * 5.2);
        const midBand = Math.exp(-Math.pow((dy - 0.16) * 4.2, 2));
        const sunDot = Math.max(0, dx * sunSunset[0] + dy * sunSunset[1] + dz * sunSunset[2]);

        // Dispersión Rayleigh/Mie: índigo -> magenta/rosa -> ámbar dorado
        r = lerp(0.11, 0.05, Math.pow(up, 0.72)) + 0.52 * midBand + 1.38 * horiz;
        g = lerp(0.10, 0.08, Math.pow(up, 0.72)) + 0.19 * midBand + 0.56 * horiz;
        b = lerp(0.28, 0.24, Math.pow(up, 0.68)) + 0.31 * midBand + 0.28 * horiz;

        // Dispersión cálida alrededor del sol
        const mieBroad = Math.pow(sunDot, 5.0) * (0.45 + 0.55 * horiz);
        const mieTight = Math.pow(sunDot, 26.0);
        r += mieBroad * 1.15 + mieTight * 2.1;
        g += mieBroad * 0.48 + mieTight * 1.12;
        b += mieBroad * 0.14 + mieTight * 0.38;

        // Disco solar limpio (pico controlado para preservar rango 8-bit)
        const sunDisc = addDiscLight(dir, sunSunset, 0.9968, 0.0028, [10.4, 5.6, 2.2]);
        r += sunDisc[0];
        g += sunDisc[1];
        b += sunDisc[2];

        // Nubes cirro/estratocúmulo sin costuras iluminadas desde abajo
        if (dy > -0.02) {
          const pScale = 1.0 / (Math.max(0.12, dy) + 0.24);
          const n = fbm3(dx * pScale * 1.45 + 1.7, dy * 2.4, dz * pScale * 1.45 - 0.8, 3);
          const cloudMask = smoothstep(0.49, 0.78, n) * smoothstep(0.01, 0.16, dy) * smoothstep(0.95, 0.38, dy);
          const lit = 0.25 + 0.75 * Math.pow(sunDot, 2.2);
          const cR = lerp(0.19, 1.85, lit);
          const cG = lerp(0.12, 0.78, lit);
          const cB = lerp(0.24, 0.42, lit);
          r = lerp(r, cR, cloudMask * 0.62);
          g = lerp(g, cG, cloudMask * 0.62);
          b = lerp(b, cB, cloudMask * 0.62);
        } else {
          // Horizonte montañoso suave + rebote terrestre cálido
          const hillH = -0.018 - 0.025 * fbm3(dx * 5.2, 0.3, dz * 5.2, 2);
          const hillMask = smoothstep(hillH + 0.01, hillH - 0.02, dy);
          const gFade = Math.pow(down, 0.65);
          const gR = lerp(0.16 + 0.12 * Math.pow(sunDot, 3.0), 0.035, gFade);
          const gG = lerp(0.09 + 0.05 * Math.pow(sunDot, 3.0), 0.026, gFade);
          const gB = lerp(0.095, 0.034, gFade);
          r = lerp(r, gR, hillMask * 0.92 + down * 0.08);
          g = lerp(g, gG, hillMask * 0.92 + down * 0.08);
          b = lerp(b, gB, hillMask * 0.92 + down * 0.08);
        }
      } else if (mode === 'golden') {
        const up = clamp01(dy);
        const down = clamp01(-dy);
        const horiz = Math.exp(-Math.abs(dy) * 4.2);
        const sunDot = Math.max(0, dx * sunGolden[0] + dy * sunGolden[1] + dz * sunGolden[2]);

        r = lerp(0.46, 0.19, Math.pow(up, 0.75)) + 0.92 * horiz;
        g = lerp(0.50, 0.35, Math.pow(up, 0.75)) + 0.62 * horiz;
        b = lerp(0.64, 0.72, Math.pow(up, 0.72)) + 0.36 * horiz;

        const mie = Math.pow(sunDot, 4.5) * 0.78 + Math.pow(sunDot, 22.0) * 1.45;
        r += mie * 1.05;
        g += mie * 0.72;
        b += mie * 0.34;

        const sunDisc = addDiscLight(dir, sunGolden, 0.9965, 0.0028, [10.8, 8.2, 4.8]);
        r += sunDisc[0];
        g += sunDisc[1];
        b += sunDisc[2];

        if (dy > 0.0) {
          const pScale = 1.0 / (Math.max(0.14, dy) + 0.28);
          const n = fbm3(dx * pScale * 1.35 + 4.1, dy * 2.1, dz * pScale * 1.35 + 2.2, 3);
          const cm = smoothstep(0.52, 0.80, n) * smoothstep(0.02, 0.22, dy) * smoothstep(0.95, 0.35, dy);
          const lit = 0.42 + 0.58 * Math.pow(sunDot, 1.8);
          r = lerp(r, lerp(0.48, 1.75, lit), cm * 0.55);
          g = lerp(g, lerp(0.42, 1.24, lit), cm * 0.55);
          b = lerp(b, lerp(0.48, 0.82, lit), cm * 0.55);
        } else {
          const gVar = 0.88 + 0.24 * fbm3(dx * 3.8, dy * 2.2, dz * 3.8, 2);
          const gFade = Math.pow(down, 0.55);
          r = lerp(0.30, 0.14, gFade) * gVar + 0.12 * Math.pow(sunDot, 3.0) * (1 - gFade);
          g = lerp(0.24, 0.11, gFade) * gVar + 0.07 * Math.pow(sunDot, 3.0) * (1 - gFade);
          b = lerp(0.16, 0.07, gFade) * gVar;
        }
      } else if (mode === 'overcast') {
        const up = clamp01(dy);
        const down = clamp01(-dy);
        const horiz = Math.exp(-Math.abs(dy) * 3.2);
        const pScale = 1.0 / (Math.max(0.16, Math.abs(dy)) + 0.34);
        const cloudA = fbm3(dx * pScale * 1.2 + 0.4, dy * 1.8, dz * pScale * 1.2 - 1.3, 3);
        const cloudB = fbm3(dx * 2.4 - 2.1, dy * 2.6, dz * 2.4 + 0.7, 2);
        const breakMask = smoothstep(0.36, 0.76, cloudA * 0.7 + cloudB * 0.3);

        const skyR = lerp(0.68, 0.46, Math.pow(up, 0.8)) + 0.14 * horiz;
        const skyG = lerp(0.73, 0.53, Math.pow(up, 0.8)) + 0.14 * horiz;
        const skyB = lerp(0.80, 0.65, Math.pow(up, 0.8)) + 0.14 * horiz;

        if (dy >= 0) {
          const deck = lerp(0.72, 1.18, breakMask);
          r = skyR * deck;
          g = skyG * deck;
          b = skyB * deck;
          const broad = addSoftLight(dir, skyOvercast, 0.82, [0.46, 0.50, 0.56]);
          r += broad[0];
          g += broad[1];
          b += broad[2];
        } else {
          const gFade = Math.pow(down, 0.55);
          const gVar = 0.92 + 0.16 * cloudB;
          const gMix = smoothstep(-0.18, 0.0, dy);
          const gR = lerp(0.18, 0.29, 1 - gFade) * gVar;
          const gG = lerp(0.19, 0.30, 1 - gFade) * gVar;
          const gB = lerp(0.21, 0.33, 1 - gFade) * gVar;
          r = lerp(gR, skyR * 0.82, gMix);
          g = lerp(gG, skyG * 0.82, gMix);
          b = lerp(gB, skyB * 0.82, gMix);
        }
      } else if (mode === 'night') {
        const up = clamp01(dy);
        const down = clamp01(-dy);
        const horiz = Math.exp(-Math.abs(dy) * 5.0);

        // Noche natural oscura (preserva dominancia B > G > R y bajo nivel SH)
        r = 0.0018 * (1 - down) + 0.0016 * up + 0.0095 * horiz;
        g = 0.0034 * (1 - down) + 0.0036 * up + 0.0155 * horiz;
        b = 0.0105 * (1 - down) + 0.0115 * up + 0.0340 * horiz;

        if (dy >= 0) {
          // Velo muy sutil de Vía Láctea diagonal
          const mwPlane = Math.abs(dx * mwNormal[0] + dy * mwNormal[1] + dz * mwNormal[2]);
          const mwBand = Math.exp(-mwPlane * mwPlane * 16.0) * smoothstep(0.05, 0.42, dy);
          const mwDust = fbm3(dx * 5.5 + 3.0, dy * 5.5, dz * 5.5 - 1.5, 3);
          const mw = mwBand * smoothstep(0.32, 0.78, mwDust);
          r += mw * 0.0065;
          g += mw * 0.0085;
          b += mw * 0.0160;

          // Nubes nocturnas finas tocadas ligeramente por la luna
          const pScale = 1.0 / (Math.max(0.16, dy) + 0.32);
          const nc = fbm3(dx * pScale * 1.4 - 1.2, dy * 2.0, dz * pScale * 1.4 + 3.1, 2);
          const moonDot = Math.max(0, dx * moonDir[0] + dy * moonDir[1] + dz * moonDir[2]);
          const nMask = smoothstep(0.55, 0.82, nc) * smoothstep(0.04, 0.25, dy) * 0.35;
          r += nMask * (0.004 + 0.014 * Math.pow(moonDot, 4.0));
          g += nMask * (0.006 + 0.018 * Math.pow(moonDot, 4.0));
          b += nMask * (0.012 + 0.028 * Math.pow(moonDot, 4.0));
        } else {
          const groundFade = 1 - down * 0.72;
          r *= 0.34 * groundFade;
          g *= 0.35 * groundFade;
          b *= 0.42 * groundFade;
        }

        // Luna realista con mares basálticos, fase gibosa suave y halo atmosférico discreto
        const moonDot = dx * moonDir[0] + dy * moonDir[1] + dz * moonDir[2];
        if (moonDot > 0.992) {
          const mUpRef = [0, 1, 0];
          const mR = normVec(crossVec(mUpRef, moonDir));
          const mU = normVec(crossVec(moonDir, mR));
          const moonRad = 0.036;
          const ox = (dx * mR[0] + dy * mR[1] + dz * mR[2]) / moonRad;
          const oy = (dx * mU[0] + dy * mU[1] + dz * mU[2]) / moonRad;
          const r2 = ox * ox + oy * oy;
          if (r2 < 1.0) {
            const oz = Math.sqrt(1.0 - r2);
            const discEdge = smoothstep(1.0, 0.90, Math.sqrt(r2));
            const sunM = normVec([-0.46, 0.28, 0.84]);
            const ndl = Math.max(0, ox * sunM[0] + oy * sunM[1] + oz * sunM[2]);
            const maria = smoothstep(0.42, 0.66, fbm3(ox * 2.2 + 1.4, oy * 2.2 - 0.8, oz * 2.2, 3));
            const detail = 0.85 + 0.30 * fbm3(ox * 7.5 - 2.1, oy * 7.5 + 1.3, oz * 7.5, 2);
            const albedo = lerp(0.95, 0.50, maria) * detail;
            const lit = Math.pow(ndl, 0.62) * 0.95 + 0.045;
            r += discEdge * albedo * lit * 0.92;
            g += discEdge * albedo * lit * 0.90;
            b += discEdge * albedo * lit * 0.86;
          }
        }
        const moonHalo = addSoftLight(dir, moonDir, 0.12, [0.042, 0.056, 0.095]);
        const moonGlow = addSoftLight(dir, moonDir, 0.30, [0.012, 0.019, 0.040]);
        r += moonHalo[0] + moonGlow[0];
        g += moonHalo[1] + moonGlow[1];
        b += moonHalo[2] + moonGlow[2];
      } else if (mode === 'aurora') {
        const up = clamp01(dy);
        const down = clamp01(-dy);
        const horiz = Math.exp(-Math.abs(dy) * 4.8);

        // Cielo polar azul-índigo aterciopelado
        r = 0.005 * (1 - down) + 0.004 * up + 0.020 * horiz;
        g = 0.010 * (1 - down) + 0.011 * up + 0.036 * horiz;
        b = 0.028 * (1 - down) + 0.032 * up + 0.070 * horiz;

        if (dy > 0.01) {
          // Proyección multicapa por altitud (coincide con SKY_FRAG/SKY_WGSL para reflejos PBR reales)
          const invY = 1.0 / Math.max(dy, 0.09);
          let ar = 0, ag = 0, ab = 0;
          const slices = 6;
          for (let s = 0; s < slices; s++) {
            const ht = s / (slices - 1);
            const h = lerp(0.18, 0.62, ht);
            const px = dx * invY * h;
            const pz = dz * invY * h;
            const uR = px * auAxis[0] + pz * auAxis[2];
            const vA = -px * auAxis[2] + pz * auAxis[0];

            const w1 = 0.42 * Math.sin(uR * 0.92 + 0.6) + 0.19 * Math.sin(uR * 1.85 - 1.1);
            const w2 = 0.36 * Math.sin(uR * 0.78 - 1.6) + 0.16 * Math.cos(uR * 1.55 + 0.5);
            const d1 = Math.abs(vA - 0.55 - w1);
            const d2 = Math.abs(vA + 0.95 - w2);
            const c1 = Math.exp(-d1 * d1 * 18.0);
            const c2 = Math.exp(-d2 * d2 * 14.0) * 0.68;
            const rays = 0.62 + 0.38 * Math.sin(uR * 11.0 + Math.sin(uR * 3.7) * 2.2) * Math.sin(uR * 19.0 - 0.8);
            const edgeFade = smoothstep(0.02, 0.18, dy) * smoothstep(3.8, 0.9, invY * 0.35);
            const vProf = Math.exp(-Math.pow((ht - 0.18) * 2.3, 2)) + 0.32 * smoothstep(0.0, 0.12, ht) * (1.0 - ht);
            const wgt = (c1 + c2) * Math.max(0.25, rays) * edgeFade * vProf * (1.0 / slices) * 1.45;

            const pinkRim = smoothstep(0.14, 0.0, ht) * 0.45;
            const violetTop = smoothstep(0.32, 0.92, ht);
            const cr = lerp(0.07, 0.48, violetTop) + pinkRim * 0.72;
            const cg = lerp(0.86, 0.18, violetTop) - pinkRim * 0.25;
            const cb = lerp(0.56, 0.82, violetTop) + pinkRim * 0.32;
            ar += Math.max(0, cr) * wgt;
            ag += Math.max(0, cg) * wgt;
            ab += Math.max(0, cb) * wgt;
          }
          r += ar;
          g += ag;
          b += ab;

          // Halo lunar polar suave (el disco nítido lo aporta SKY_FRAG/SKY_WGSL)
          const mHalo = addSoftLight(dir, moonDir, 0.16, [0.05, 0.08, 0.13]);
          const mGlow = addSoftLight(dir, moonDir, 0.34, [0.015, 0.024, 0.048]);
          r += mHalo[0] + mGlow[0];
          g += mHalo[1] + mGlow[1];
          b += mHalo[2] + mGlow[2];
        } else {
          // Nieve polar con reflejo esmeralda/violeta sutil de la aurora
          const gFade = Math.pow(down, 0.58);
          const snow = 0.86 + 0.26 * fbm3(dx * 4.2, dy * 2.1, dz * 4.2, 2);
          r = lerp(0.032, 0.014, gFade) * snow;
          g = lerp(0.088, 0.028, gFade) * snow;
          b = lerp(0.128, 0.050, gFade) * snow;
        }
      } else if (mode === 'outdoor') {
        const up = clamp01(dy);
        const down = clamp01(-dy);
        const horiz = Math.exp(-Math.abs(dy) * 4.4);
        const sunDot = Math.max(0, dx * sunOutdoor[0] + dy * sunOutdoor[1] + dz * sunOutdoor[2]);

        // Cielo azul Rayleigh natural + bruma cálida en horizonte
        r = lerp(0.56, 0.16, Math.pow(up, 0.65)) + 0.34 * horiz;
        g = lerp(0.72, 0.42, Math.pow(up, 0.68)) + 0.24 * horiz;
        b = lerp(0.92, 0.96, Math.pow(up, 0.72)) + 0.14 * horiz;

        const mie = Math.pow(sunDot, 6.0) * 0.48 + Math.pow(sunDot, 28.0) * 1.15;
        r += mie * 1.0;
        g += mie * 0.92;
        b += mie * 0.72;

        const sun = addDiscLight(dir, sunOutdoor, 0.9966, 0.0028, [12.0, 10.9, 8.8]);
        r += sun[0];
        g += sun[1];
        b += sun[2];

        if (dy >= 0) {
          // Cúmulos volumétricos sin costuras (parte superior iluminada, base fría)
          const pScale = 1.0 / (Math.max(0.14, dy) + 0.26);
          const n = fbm3(dx * pScale * 1.3 - 0.9, dy * 1.9, dz * pScale * 1.3 + 1.5, 3);
          const cMask = smoothstep(0.50, 0.78, n) * smoothstep(0.02, 0.14, dy) * smoothstep(0.98, 0.42, dy);
          const shade = smoothstep(0.45, 0.78, n) * 0.5 + 0.5 * Math.pow(sunDot, 1.5);
          const cR = lerp(0.56, 1.55, shade);
          const cG = lerp(0.64, 1.56, shade);
          const cB = lerp(0.78, 1.58, shade);
          r = lerp(r, cR, cMask * 0.72);
          g = lerp(g, cG, cMask * 0.72);
          b = lerp(b, cB, cMask * 0.72);
        } else {
          // Suelo natural de pradera/tierra con variación suave
          const gVar = 0.85 + 0.30 * fbm3(dx * 4.5 + 1.2, dy * 2.5, dz * 4.5 - 2.3, 2);
          const gFade = Math.pow(down, 0.58);
          const blend = smoothstep(-0.08, 0.0, dy);
          const gR = lerp(0.24, 0.13, gFade) * gVar;
          const gG = lerp(0.28, 0.16, gFade) * gVar;
          const gB = lerp(0.18, 0.09, gFade) * gVar;
          r = lerp(gR, r * 0.85, blend);
          g = lerp(gG, g * 0.85, blend);
          b = lerp(gB, b * 0.85, blend);
        }
      } else if (mode === 'warehouse') {
        const up = clamp01(dy);
        const down = clamp01(-dy);
        const wallBand = Math.exp(-Math.abs(dy) * 5.2);
        const corrugated = 0.92 + 0.08 * Math.sin(phi * 36.0);
        const dust = 0.92 + 0.16 * fbm3(dx * 4.2, dy * 3.2, dz * 4.2, 2);

        // Interior arquitectónico oscuro con paredes acanaladas y piso de concreto
        if (dy >= 0) {
          r = (0.075 + 0.11 * wallBand) * lerp(corrugated, 1.0, smoothstep(0.15, 0.45, dy));
          g = (0.082 + 0.115 * wallBand) * lerp(corrugated, 1.0, smoothstep(0.15, 0.45, dy));
          b = (0.102 + 0.128 * wallBand) * lerp(corrugated, 1.0, smoothstep(0.15, 0.45, dy));
          // Vigas estructurales sutiles en el techo
          if (dy > 0.35) {
            const truss = smoothstep(0.86, 0.98, Math.abs(Math.sin((dx * 2.8 + dz * 2.8) * Math.PI * 0.5)));
            const tDark = 1.0 - truss * 0.48 * up;
            r *= tDark; g *= tDark; b *= tDark;
          }
        } else {
          const gFade = Math.pow(down, 0.55);
          r = lerp(0.12, 0.055, gFade) * dust;
          g = lerp(0.125, 0.058, gFade) * dust;
          b = lerp(0.14, 0.066, gFade) * dust;
        }

        // Claraboyas industriales suavizadas (sin píxeles duros ni aliasing)
        const sky1 = addRectBox(dir, whBay1.center, whBay1.right, whBay1.up, 0.28, 0.12, 0.09, [4.6, 5.1, 5.8]);
        const sky2 = addRectBox(dir, whBay2.center, whBay2.right, whBay2.up, 0.28, 0.12, 0.09, [4.2, 4.7, 5.4]);
        const sky3 = addRectBox(dir, whBay3.center, whBay3.right, whBay3.up, 0.26, 0.11, 0.09, [3.8, 4.3, 5.0]);
        const sky4 = addRectBox(dir, whBay4.center, whBay4.right, whBay4.up, 0.26, 0.11, 0.09, [3.6, 4.1, 4.8]);
        // Ventanal superior (clerestory) y portón cálido lateral para contraste frío/cálido
        const cler = addRectBox(dir, whClerestory.center, whClerestory.right, whClerestory.up, 0.62, 0.11, 0.12, [1.85, 2.25, 2.9]);
        const door = addRectBox(dir, whDoor.center, whDoor.right, whDoor.up, 0.24, 0.34, 0.14, [3.1, 2.05, 1.15]);
        // Lámpara cálida industrial suspendida
        const lamp = addSoftLight(dir, normVec([0.08, 0.72, -0.52]), 0.16, [2.9, 1.95, 1.0]);

        r += sky1[0] + sky2[0] + sky3[0] + sky4[0] + cler[0] + door[0] + lamp[0];
        g += sky1[1] + sky2[1] + sky3[1] + sky4[1] + cler[1] + door[1] + lamp[1];
        b += sky1[2] + sky2[2] + sky3[2] + sky4[2] + cler[2] + door[2] + lamp[2];
      } else if (mode === 'neon') {
        const up = clamp01(dy);
        const down = clamp01(-dy);
        const horiz = Math.exp(-Math.abs(dy) * 4.5);

        // Ciclorama oscuro futurista con tubos LED cian y magenta/violeta
        r = 0.022 + 0.018 * up + 0.040 * horiz;
        g = 0.024 + 0.022 * up + 0.042 * horiz;
        b = 0.042 + 0.046 * up + 0.072 * horiz;
        if (dy < 0) {
          const gFade = Math.pow(down, 0.6);
          r *= 1 - gFade * 0.68;
          g *= 1 - gFade * 0.68;
          b *= 1 - gFade * 0.62;
        }

        const tubeL = addRectBox(dir, neonLeft.center, neonLeft.right, neonLeft.up, 0.09, 0.56, 0.10, [0.9, 5.2, 7.6]);
        const glowL = addSoftLight(dir, neonLeft.center, 0.52, [0.16, 0.62, 0.92]);
        const tubeR = addRectBox(dir, neonRight.center, neonRight.right, neonRight.up, 0.09, 0.56, 0.10, [7.2, 1.4, 5.4]);
        const glowR = addSoftLight(dir, neonRight.center, 0.52, [0.85, 0.24, 0.68]);
        const rimBack = addRectBox(dir, neonRim.center, neonRim.right, neonRim.up, 0.62, 0.06, 0.09, [2.6, 2.2, 4.8]);
        const topStrip = addRectBox(dir, neonTop.center, neonTop.right, neonTop.up, 0.42, 0.16, 0.14, [2.2, 2.4, 2.8]);

        r += tubeL[0] + glowL[0] + tubeR[0] + glowR[0] + rimBack[0] + topStrip[0];
        g += tubeL[1] + glowL[1] + tubeR[1] + glowR[1] + rimBack[1] + topStrip[1];
        b += tubeL[2] + glowL[2] + tubeR[2] + glowR[2] + rimBack[2] + topStrip[2];
      } else {
        // 'studio' (por defecto): ciclorama fotográfico profesional con key cálido, fill frío, overhead y rim
        const up = clamp01(dy);
        const down = clamp01(-dy);
        const horiz = Math.exp(-Math.abs(dy) * 2.8);

        r = 0.13 + 0.16 * up + 0.24 * horiz;
        g = 0.14 + 0.175 * up + 0.25 * horiz;
        b = 0.17 + 0.215 * up + 0.285 * horiz;

        if (dy < 0) {
          const floorFade = Math.pow(down, 0.62);
          r *= 1 - floorFade * 0.60;
          g *= 1 - floorFade * 0.60;
          b *= 1 - floorFade * 0.58;
        }

        const keyBox = addRectBox(dir, stKey.center, stKey.right, stKey.up, 0.30, 0.20, 0.11, [6.4, 5.9, 5.2]);
        const fillStrip = addRectBox(dir, stFill.center, stFill.right, stFill.up, 0.16, 0.44, 0.14, [2.6, 3.3, 4.4]);
        const topPanel = addRectBox(dir, stTop.center, stTop.right, stTop.up, 0.44, 0.18, 0.18, [2.4, 2.5, 2.7]);
        const rimStrip = addRectBox(dir, stRim.center, stRim.right, stRim.up, 0.48, 0.08, 0.10, [4.0, 4.4, 5.0]);
        const ambientFill = addSoftLight(dir, stFill.center, 0.65, [0.42, 0.50, 0.66]);

        r += keyBox[0] + fillStrip[0] + topPanel[0] + rimStrip[0] + ambientFill[0];
        g += keyBox[1] + fillStrip[1] + topPanel[1] + rimStrip[1] + ambientFill[1];
        b += keyBox[2] + fillStrip[2] + topPanel[2] + rimStrip[2] + ambientFill[2];
      }

      const off = (y * width + x) * 4;
      rgbaFloat[off + 0] = r;
      rgbaFloat[off + 1] = g;
      rgbaFloat[off + 2] = b;
      rgbaFloat[off + 3] = 1;
    }
  }

  return finalizeEnvTexture(rgbaFloat, width, height, mode);
}

/**
 * Convierte una imagen equirectangular LDR (PNG/JPG/WebP) en un mapa IBL completo
 * con mipmaps prefiltrados, coeficientes SH y expansión suave de brillos especulares.
 */
export function createEnvironmentFromImage(img, name = 'image') {
  const wRaw = img.naturalWidth || img.videoWidth || img.width || 256;
  const hRaw = img.naturalHeight || img.videoHeight || img.height || 128;
  const width = Math.min(1024, Math.max(32, wRaw));
  const height = Math.min(512, Math.max(16, hRaw));

  if (typeof document !== 'undefined') {
    const cv = document.createElement('canvas');
    cv.width = width;
    cv.height = height;
    const ctx = cv.getContext('2d');
    if (ctx) {
      ctx.drawImage(img, 0, 0, width, height);
      const imgData = ctx.getImageData(0, 0, width, height).data;
      const rgbaFloat = new Float32Array(width * height * 4);
      for (let i = 0; i < width * height; i++) {
        const o = i * 4;
        const lr = s2l(imgData[o + 0] / 255);
        const lg = s2l(imgData[o + 1] / 255);
        const lb = s2l(imgData[o + 2] / 255);
        const peak = Math.max(lr, lg, lb);
        // Realce suave solo en altas luces (ventanas/sol) para reflejos PBR con rango realista
        const boost = peak > 0.72 ? 1.0 + Math.pow((peak - 0.72) / 0.28, 2.2) * 3.2 : 1.0;
        const mul = 1.18 * boost;
        rgbaFloat[o + 0] = lr * mul;
        rgbaFloat[o + 1] = lg * mul;
        rgbaFloat[o + 2] = lb * mul;
        rgbaFloat[o + 3] = 1;
      }
      return finalizeEnvTexture(rgbaFloat, width, height, name);
    }
  }

  const fallback = new Texture(img, {
    colorSpace: 'srgb',
    flipY: false,
    wrapS: 'repeat',
    wrapT: 'clamp',
    minFilter: 'linear-mipmap',
    magFilter: 'linear',
  });
  const sh = new Float32Array(36);
  sh[0] = 0.45; sh[1] = 0.45; sh[2] = 0.48;
  fallback.userData.ibl = { sh, gain: 1.0, maxMip: 6, preset: name, width, height };
  return fallback;
}

/**
 * Reconstruye un mapa IBL completo desde píxeles lineales cuantizados a 8-bit y su ganancia HDR original.
 * Acepta tanto un objeto { data, width, height } como una imagen/canvas decodificada en DOM.
 */
export function createEnvironmentFromLinearImage(source, gain = 1.0, name = 'custom') {
  const safeGain = Number.isFinite(Number(gain)) && Number(gain) > 0 ? Number(gain) : 1.0;

  if (source && source.data && source.width > 0 && source.height > 0) {
    const width = source.width | 0;
    const height = source.height | 0;
    const src = source.data;
    const rgbaFloat = new Float32Array(width * height * 4);
    for (let i = 0; i < width * height; i++) {
      const o = i * 4;
      rgbaFloat[o + 0] = (src[o + 0] / 255) * safeGain;
      rgbaFloat[o + 1] = (src[o + 1] / 255) * safeGain;
      rgbaFloat[o + 2] = (src[o + 2] / 255) * safeGain;
      rgbaFloat[o + 3] = 1;
    }
    return finalizeEnvTexture(rgbaFloat, width, height, name);
  }

  const wRaw = source?.naturalWidth || source?.videoWidth || source?.width || 256;
  const hRaw = source?.naturalHeight || source?.videoHeight || source?.height || 128;
  const width = Math.min(1024, Math.max(1, wRaw));
  const height = Math.min(512, Math.max(1, hRaw));

  if (typeof document !== 'undefined' && source) {
    const cv = document.createElement('canvas');
    cv.width = width;
    cv.height = height;
    const ctx = cv.getContext('2d');
    if (ctx) {
      ctx.drawImage(source, 0, 0, width, height);
      const imgData = ctx.getImageData(0, 0, width, height).data;
      const rgbaFloat = new Float32Array(width * height * 4);
      for (let i = 0; i < width * height; i++) {
        const o = i * 4;
        rgbaFloat[o + 0] = (imgData[o + 0] / 255) * safeGain;
        rgbaFloat[o + 1] = (imgData[o + 1] / 255) * safeGain;
        rgbaFloat[o + 2] = (imgData[o + 2] / 255) * safeGain;
        rgbaFloat[o + 3] = 1;
      }
      return finalizeEnvTexture(rgbaFloat, width, height, name);
    }
  }

  const fallback = new Texture(source || null, {
    width,
    height,
    colorSpace: 'linear',
    flipY: false,
    wrapS: 'repeat',
    wrapT: 'clamp',
    minFilter: 'linear-mipmap',
    magFilter: 'linear',
  });
  const sh = new Float32Array(36);
  sh[0] = 0.45 * safeGain; sh[1] = 0.45 * safeGain; sh[2] = 0.48 * safeGain;
  fallback.userData.ibl = { sh, gain: safeGain, maxMip: 6, preset: name, width, height };
  return fallback;
}

/**
 * Carga un archivo de entorno HDRI (.hdr) o equirectangular LDR (.png/.jpg/.jpeg/.webp).
 */
export async function loadEnvironmentFromFile(file) {
  if (!file) throw new Error('Archivo de entorno inválido.');
  const lower = (file.name || '').toLowerCase();
  const ab = await file.arrayBuffer();
  const head = new Uint8Array(ab, 0, Math.min(10, ab.byteLength));
  const isHdrHeader = head[0] === 0x23 && head[1] === 0x3f; // "#?"
  if (lower.endsWith('.hdr') || isHdrHeader) {
    const tex = parseRGBE(ab);
    if (file.name) {
      tex.name = file.name;
      tex.userData.customName = file.name;
    }
    return tex;
  }

  if (typeof Blob === 'undefined' || typeof Image === 'undefined') {
    throw new Error('La carga de imágenes equirectangulares requiere un entorno con DOM.');
  }
  const blob = new Blob([ab], { type: file.type || 'image/png' });
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise((resolve, reject) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = () => reject(new Error('No se pudo decodificar la imagen de entorno.'));
      im.src = url;
    });
    const tex = createEnvironmentFromImage(img, file.name || 'image');
    if (file.name) {
      tex.name = file.name;
      tex.userData.customName = file.name;
    }
    return tex;
  } finally {
    URL.revokeObjectURL(url);
  }
}
