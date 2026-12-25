import {
  Mesh,
  Object3D,
  Geometry,
  PlaneGeometry,
  StandardMaterial,
  BasicMaterial,
  PointLight,
  Vec3,
  createChunkedMeshGroup,
} from '../../../made3d.module.js';
import { buildVolumetricLowerRiver, buildWaterfallChurnEffects } from './cinematicWater.js';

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

export const PRELUDE_DURATION = 32.0;
export const PRELUDE_RIVER_Y = -22.0;

export function samplePreludeRiverCenterX(z) {
  // Smooth winding forest river flowing straight out from x = 0 under the waterfall notch at z = 290
  const dz = Math.max(0, z - 290);
  const fadeIn = smoothstep(0, 42, dz);
  return Math.sin(dz * 0.022) * 14.5 * fadeIn;
}

/**
 * Stitches vertex-for-vertex onto the southern edge (z = 290) of the core alpine valley,
 * dropping steeply down the granite waterfall cliff into the lush lower river canyon (y = -22).
 */
export function samplePreludeTerrainHeight(x, z, sampleCoreHeight) {
  const zClamped = Math.max(290, z);
  const edgeH = sampleCoreHeight(x, 290);
  const riverX = samplePreludeRiverCenterX(zClamped);
  const dRiver = Math.abs(x - riverX);

  // Steep granite waterfall cliff dropping naturally from z = 290 down into the deep plunge pool by z = 300
  const cliffT = smoothstep(290, 300, zClamped);

  // Deep riverbed (-25.2) below water surface (-22.0), mossy banks, rounded canyon hills
  const bankMask = smoothstep(10.5, 28, dRiver);
  const slopeMask = smoothstep(24, 95, dRiver);
  const s1 = Math.sin(x * 0.048 - zClamped * 0.036 + 0.5);
  const s2 = Math.cos(x * 0.088 + zClamped * 0.072 - 0.8);
  const softHill = 1 - (Math.sqrt(s1 * s1 + 0.24) - Math.sqrt(0.24)) / (Math.sqrt(1.24) - Math.sqrt(0.24));
  const detail = 0.5 + 0.5 * s2;
  const ridge = softHill * 0.72 + detail * 0.28;

  // Enclose the far southern horizon behind the opening shot
  const southRim = smoothstep(498, 542, zClamped);
  const lowerFloor =
    -25.2 +
    bankMask * (6.2 + ridge * 6.5) +
    slopeMask * (24.0 + ridge * 26.0) +
    southRim * (18.0 + ridge * 16.0);

  // Keep a wider splash plunge pool directly below the steep waterfall cliff at z = 298..324
  const poolDist = Math.hypot(x / 18, (zClamped - 310) / 14);
  const poolMask = 1 - smoothstep(0.65, 1.35, poolDist);
  const carvedLower = lerp(lowerFloor, -25.4, poolMask * 0.9);

  // Natural granite waterfall chute stays slightly lower in the center
  return lerp(edgeH, carvedLower, cliffT);
}

function buildPreludeTerrainGeometry(sampleCoreHeight, { isLowMem = false, isMobile = false } = {}) {
  const segX = isLowMem ? 40 : (isMobile ? 52 : 76);
  const segZ = isLowMem ? 36 : (isMobile ? 48 : 68);
  const minX = -160;
  const width = 320;
  const minZ = 290;
  const depth = 250;

  const vertCount = (segX + 1) * (segZ + 1);
  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const colors = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices = new Uint32Array(segX * segZ * 6);

  const eps = 1.6;
  let vi = 0;
  for (let iz = 0; iz <= segZ; iz++) {
    const vz = iz / segZ;
    const z = minZ + vz * depth;
    for (let ix = 0; ix <= segX; ix++) {
      const ux = ix / segX;
      const x = minX + ux * width;
      const y = samplePreludeTerrainHeight(x, z, sampleCoreHeight);
      const hL = samplePreludeTerrainHeight(x - eps, z, sampleCoreHeight);
      const hR = samplePreludeTerrainHeight(x + eps, z, sampleCoreHeight);
      const hD = samplePreludeTerrainHeight(x, Math.max(290, z - eps), sampleCoreHeight);
      const hU = samplePreludeTerrainHeight(x, z + eps, sampleCoreHeight);

      let nx = hL - hR;
      let ny = 2 * eps;
      let nz = hD - hU;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len; ny /= len; nz /= len;

      const o = vi * 3;
      const uvO = vi * 2;
      positions[o] = x;
      positions[o + 1] = y;
      positions[o + 2] = z;
      normals[o] = nx;
      normals[o + 1] = ny;
      normals[o + 2] = nz;
      uvs[uvO] = x / 640 + 0.5;
      uvs[uvO + 1] = (z - 290) / 700;

      const slope = 1 - clamp01(ny);
      const strata = 0.88 + Math.sin(y * 0.52 + x * 0.045 + z * 0.038) * 0.12;
      const micro = 0.92 + Math.sin(x * 0.19 - z * 0.17) * 0.08;
      const relY = y - PRELUDE_RIVER_Y; // height above lower forest river surface
      let r = 0.04;
      let g = 0.068;
      let b = 0.11;

      if (relY < 0.08) {
        // Submerged glacial silt & dark slate riverbed (matching Lago Alpino)
        r = 0.015;
        g = 0.034;
        b = 0.062;
      } else if (relY < 3.6) {
        // Wet dark shoreline pebbles transitioning to damp alpine bank
        const t = smoothstep(0.08, 3.6, relY);
        r = lerp(0.052, 0.088, t) * micro;
        g = lerp(0.068, 0.112, t) * micro;
        b = lerp(0.088, 0.132, t) * micro;
      } else if (relY < 19.0) {
        // Sub-alpine mossy pine floor vs exposed striated alpine granite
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
      } else if (relY < 34.0) {
        // Striated alpine granite with light snow collecting on flat ledges
        const t = smoothstep(19.0, 34.0, relY);
        const ledgeSnow = smoothstep(23.0, 34.0, relY) * (1 - smoothstep(0.22, 0.44, slope)) * 0.55;
        const baseR = lerp(0.16, 0.27, t) * strata;
        const baseG = lerp(0.185, 0.30, t) * strata;
        const baseB = lerp(0.23, 0.37, t) * strata;
        r = lerp(baseR, 0.68, ledgeSnow);
        g = lerp(baseG, 0.74, ledgeSnow);
        b = lerp(baseB, 0.85, ledgeSnow);
      } else {
        // High canyon cliffs & crisp moonlit glacier snow (matching Act II)
        const snowMix = smoothstep(29.0, 42.0, relY) * (1 - smoothstep(0.38, 0.68, slope));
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

function pushFlatTri(pos, norm, col, a, b, c, c1, c2 = c1, c3 = c1) {
  const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2];
  const acx = c[0] - a[0], acy = c[1] - a[1], acz = c[2] - a[2];
  let nx = aby * acz - abz * acy;
  let ny = abz * acx - abx * acz;
  let nz = abx * acy - aby * acx;
  const len = Math.hypot(nx, ny, nz) || 1;
  nx /= len; ny /= len; nz /= len;
  pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  norm.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
  col.push(c1[0], c1[1], c1[2], c2[0], c2[1], c2[2], c3[0], c3[1], c3[2]);
}

function pushOrientedBox(pos, norm, col, cx, cy, cz, sx, sy, sz, yaw, pitch, baseRgb) {
  const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const cyaw = Math.cos(yaw), syaw = Math.sin(yaw);
  const xf = (x, y, z) => {
    // Pitch around local Z (bridge runs along X), then yaw around Y
    const px = x * cp - y * sp;
    const py = x * sp + y * cp;
    return [
      cx + px * cyaw + z * syaw,
      cy + py,
      cz - px * syaw + z * cyaw,
    ];
  };
  const p000 = xf(-hx, -hy, -hz);
  const p100 = xf(hx, -hy, -hz);
  const p110 = xf(hx, hy, -hz);
  const p010 = xf(-hx, hy, -hz);
  const p001 = xf(-hx, -hy, hz);
  const p101 = xf(hx, -hy, hz);
  const p111 = xf(hx, hy, hz);
  const p011 = xf(-hx, hy, hz);
  const shade = (f) => [
    Math.min(1, baseRgb[0] * f),
    Math.min(1, baseRgb[1] * f),
    Math.min(1, baseRgb[2] * f),
  ];
  const quad = (a, b, c, d, f) => {
    const rgb = shade(f);
    pushFlatTri(pos, norm, col, a, b, c, rgb);
    pushFlatTri(pos, norm, col, a, c, d, rgb);
  };
  quad(p001, p101, p111, p011, 1.0);   // +Z front
  quad(p100, p000, p010, p110, 0.84);  // -Z back
  quad(p101, p100, p110, p111, 0.92);  // +X right
  quad(p000, p001, p011, p010, 0.88);  // -X left
  quad(p011, p111, p110, p010, 1.12);  // +Y top
  quad(p000, p100, p101, p001, 0.62);  // -Y bottom
}

function pushShrubCluster(pos, norm, col, ox, oy, oz, scale, rng) {
  const fronds = 5;
  for (let i = 0; i < fronds; i++) {
    const a = (i / fronds) * Math.PI * 2 + rng() * 0.45;
    const len = (0.85 + rng() * 0.55) * scale;
    const h = (0.55 + rng() * 0.45) * scale;
    const w = (0.36 + rng() * 0.2) * scale;
    const dx = Math.cos(a), dz = Math.sin(a);
    const sx = -dz * w, sz = dx * w;
    const base = [ox, oy - 0.12 * scale, oz];
    const left = [ox + dx * len * 0.55 + sx, oy + h * 0.62, oz + dz * len * 0.55 + sz];
    const right = [ox + dx * len * 0.55 - sx, oy + h * 0.62, oz + dz * len * 0.55 - sz];
    const tip = [ox + dx * len, oy + h * 0.25, oz + dz * len];
    const tone = 0.86 + rng() * 0.26;
    const cDark = [0.032 * tone, 0.088 * tone, 0.072 * tone];
    const cLight = [0.068 * tone, 0.158 * tone, 0.118 * tone];
    pushFlatTri(pos, norm, col, base, left, tip, cDark, cLight, cLight);
    pushFlatTri(pos, norm, col, base, tip, right, cDark, cLight, cLight);
  }
}

function pushReedClump(pos, norm, col, ox, oy, oz, scale, rng) {
  const blades = 5;
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * Math.PI * 2 + rng() * 0.5;
    const h = (1.1 + rng() * 0.9) * scale;
    const w = (0.12 + rng() * 0.06) * scale;
    const lean = (0.28 + rng() * 0.36) * scale;
    const dx = Math.cos(a), dz = Math.sin(a);
    const sx = -dz * w, sz = dx * w;
    const bL = [ox + dx * 0.14 + sx, oy - 0.16, oz + dz * 0.14 + sz];
    const bR = [ox + dx * 0.14 - sx, oy - 0.16, oz + dz * 0.14 - sz];
    const tip = [ox + dx * (0.14 + lean), oy + h, oz + dz * (0.14 + lean)];
    const tone = 0.85 + rng() * 0.28;
    const cBase = [0.04 * tone, 0.085 * tone, 0.07 * tone];
    const cTip = [0.11 * tone, 0.19 * tone, 0.145 * tone];
    pushFlatTri(pos, norm, col, bL, bR, tip, cBase, cBase, cTip);
  }
}

function pushGlowDiamond(pos, norm, col, cx, cy, cz, r, h, rgb) {
  const top = [cx, cy + h, cz];
  const bot = [cx, cy - h, cz];
  const ring = [
    [cx + r, cy, cz],
    [cx, cy, cz + r],
    [cx - r, cy, cz],
    [cx, cy, cz - r],
  ];
  for (let i = 0; i < 4; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % 4];
    pushFlatTri(pos, norm, col, top, b, a, rgb);
    pushFlatTri(pos, norm, col, bot, a, b, rgb);
  }
}

function pushOutBoulder(pos, norm, col, ox, oy, oz, rx, ry, rz, yaw, rng, baseCol) {
  const cs = Math.cos(yaw), sn = Math.sin(yaw);
  const xf = (x, y, z) => [ox + x * cs + z * sn, oy + y, oz - x * sn + z * cs];
  const sides = 7;
  const ringDefs = [
    { y: -ry * 0.45, rad: 0.72 },
    { y: ry * 0.1, rad: 1.0 },
    { y: ry * 0.62, rad: 0.64 },
  ];
  const rings = ringDefs.map((def) => {
    const pts = [];
    for (let s = 0; s < sides; s++) {
      const a = (s / sides) * Math.PI * 2 + (rng() - 0.5) * 0.25;
      const j = 0.8 + rng() * 0.38;
      pts.push(xf(Math.cos(a) * rx * def.rad * j, def.y + (rng() - 0.5) * ry * 0.16, Math.sin(a) * rz * def.rad * j));
    }
    return pts;
  });
  const top = xf(0, ry * (0.9 + rng() * 0.2), 0);
  const bot = xf(0, -ry * 0.72, 0);
  const outTri = (a, b, c, rgb) => {
    const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2];
    const acx = c[0] - a[0], acy = c[1] - a[1], acz = c[2] - a[2];
    const nx = aby * acz - abz * acy;
    const ny = abz * acx - abx * acz;
    const nz = abx * acy - aby * acx;
    const mx = (a[0] + b[0] + c[0]) / 3 - ox;
    const my = (a[1] + b[1] + c[1]) / 3 - oy;
    const mz = (a[2] + b[2] + c[2]) / 3 - oz;
    if (nx * mx + ny * my + nz * mz < 0) pushFlatTri(pos, norm, col, a, c, b, rgb);
    else pushFlatTri(pos, norm, col, a, b, c, rgb);
  };
  for (let s = 0; s < sides; s++) {
    const n = (s + 1) % sides;
    const sh = 0.82 + rng() * 0.3;
    const rgb = [baseCol[0] * sh, baseCol[1] * sh, baseCol[2] * sh];
    outTri(bot, rings[0][s], rings[0][n], [rgb[0] * 0.7, rgb[1] * 0.7, rgb[2] * 0.7]);
    outTri(rings[0][s], rings[1][s], rings[1][n], rgb);
    outTri(rings[0][s], rings[1][n], rings[0][n], rgb);
    outTri(rings[1][s], rings[2][s], rings[2][n], rgb);
    outTri(rings[1][s], rings[2][n], rings[1][n], rgb);
    outTri(top, rings[2][n], rings[2][s], [Math.min(1, rgb[0] * 1.1), Math.min(1, rgb[1] * 1.12), Math.min(1, rgb[2] * 1.15)]);
  }
}

function pushSculptedPine(fPos, fNorm, fCol, tPos, tNorm, tCol, x, y, z, scale, yaw, rng) {
  const wS = scale * (0.86 + rng() * 0.28);
  const hS = scale * (0.9 + rng() * 0.3);
  const leanX = (rng() - 0.5) * 0.35 * scale;
  const leanZ = (rng() - 0.5) * 0.35 * scale;
  const sides = 5;
  const rBot = 0.42 * wS, rTop = 0.1 * wS;
  const yBot = y - 0.8 * scale, yTop = y + 5.2 * hS;
  for (let s = 0; s < sides; s++) {
    const a0 = yaw + (s / sides) * Math.PI * 2;
    const a1 = yaw + ((s + 1) / sides) * Math.PI * 2;
    const b0 = [x + Math.cos(a0) * rBot, yBot, z + Math.sin(a0) * rBot];
    const b1 = [x + Math.cos(a1) * rBot, yBot, z + Math.sin(a1) * rBot];
    const t0 = [x + leanX * 0.6 + Math.cos(a0) * rTop, yTop, z + leanZ * 0.6 + Math.sin(a0) * rTop];
    const t1 = [x + leanX * 0.6 + Math.cos(a1) * rTop, yTop, z + leanZ * 0.6 + Math.sin(a1) * rTop];
    const sh = 0.86 + 0.2 * (s % 2);
    pushFlatTri(tPos, tNorm, tCol, t0, b1, b0, [0.12 * sh, 0.085 * sh, 0.064 * sh], [0.07 * sh, 0.048 * sh, 0.036 * sh], [0.07 * sh, 0.048 * sh, 0.036 * sh]);
    pushFlatTri(tPos, tNorm, tCol, t0, t1, b1, [0.12 * sh, 0.085 * sh, 0.064 * sh], [0.12 * sh, 0.085 * sh, 0.064 * sh], [0.07 * sh, 0.048 * sh, 0.036 * sh]);
  }
  const tint = 0.72 + rng() * 0.46;
  const coolShift = rng() * 0.024;
  const relY = y - PRELUDE_RIVER_Y;
  const snowBase = smoothstep(9.5, 22.5, relY) * (0.34 + rng() * 0.42);
  const cr = 0.032 * tint;
  const cg = (0.106 + coolShift * 0.5) * tint;
  const cb = (0.102 + coolShift) * tint;
  const tiers = [
    { y: 1.55, apexY: 4.55, r: 2.75, boughs: 5, droop: 0.58, lean: 0.16, shade: 0.88, snow: 0.25 },
    { y: 3.15, apexY: 5.95, r: 2.28, boughs: 5, droop: 0.5,  lean: 0.36, shade: 0.98, snow: 0.45 },
    { y: 4.65, apexY: 7.25, r: 1.8,  boughs: 4, droop: 0.4,  lean: 0.58, shade: 1.08, snow: 0.65 },
    { y: 6.05, apexY: 8.45, r: 1.28, boughs: 4, droop: 0.28, lean: 0.78, shade: 1.18, snow: 0.85 },
    { y: 7.25, apexY: 9.85, r: 0.78, boughs: 3, droop: 0.14, lean: 0.96, shade: 1.28, snow: 1.0 },
  ];
  for (let ti = 0; ti < tiers.length; ti++) {
    const tr = tiers[ti];
    const segs = tr.boughs * 2;
    const cx = x + leanX * tr.lean, cz = z + leanZ * tr.lean;
    const nextLean = ti + 1 < tiers.length ? tiers[ti + 1].lean : 1.08;
    const ax = x + leanX * nextLean, ay = y + tr.apexY * hS, az = z + leanZ * nextLean;
    const pts = [];
    for (let i = 0; i < segs; i++) {
      const tip = i % 2 === 0;
      const ang = yaw + ti * 0.71 + (i / segs) * Math.PI * 2;
      const rad = tr.r * wS * (tip ? 0.94 + rng() * 0.18 : 0.56 + rng() * 0.12);
      const yOff = tip ? -tr.droop * hS : tr.droop * 0.42 * hS;
      pts.push([cx + Math.cos(ang) * rad, y + tr.y * hS + yOff, cz + Math.sin(ang) * rad, tip]);
    }
    const sm = clamp01(snowBase * tr.snow);
    const tcr = cr * tr.shade, tcg = cg * tr.shade, tcb = cb * tr.shade;
    const apexCol = [
      lerp(Math.min(1, tcr * 1.48), 0.74, sm * 0.92),
      lerp(Math.min(1, tcg * 1.46), 0.80, sm * 0.92),
      lerp(Math.min(1, tcb * 1.52), 0.92, sm * 0.92),
    ];
    for (let i = 0; i < segs; i++) {
      const p0 = pts[i], p1 = pts[(i + 1) % segs];
      const s0 = p0[3] ? sm * 0.72 : sm * 0.18;
      const s1 = p1[3] ? sm * 0.72 : sm * 0.18;
      const c0 = p0[3]
        ? [lerp(tcr * 1.08, 0.72, s0), lerp(tcg * 1.12, 0.78, s0), lerp(tcb * 1.14, 0.90, s0)]
        : [tcr * 0.58, tcg * 0.62, tcb * 0.70];
      const c1 = p1[3]
        ? [lerp(tcr * 1.08, 0.72, s1), lerp(tcg * 1.12, 0.78, s1), lerp(tcb * 1.14, 0.90, s1)]
        : [tcr * 0.58, tcg * 0.62, tcb * 0.70];
      pushFlatTri(fPos, fNorm, fCol, [ax, ay, az], p1, p0, apexCol, c1, c0);
      if (ti < 4) {
        const uY = y + tr.y * hS + tr.droop * 0.5 * hS;
        pushFlatTri(fPos, fNorm, fCol, [cx, uY, cz], p0, p1, [tcr * 0.32, tcg * 0.36, tcb * 0.44], [c0[0] * 0.45, c0[1] * 0.5, c0[2] * 0.58], [c1[0] * 0.45, c1[1] * 0.5, c1[2] * 0.58]);
      }
    }
  }
}

/**
 * Builds the Act I Forest River & Waterfall Prelude seamlessly attached to the
 * southern edge (z = 290) of the existing alpine labyrinth valley.
 */
export function buildCinematicPrelude({ sampleCoreHeight, pbr = null, isLowMem = false, isMobile = false }) {
  const folder = new Object3D();
  folder.name = 'Bosque del Río y Cascada';
  folder.isFolder = true;
  folder.selectChildrenAsGroup = false;

  // 1) Lower forest canyon terrain stitched vertex-for-vertex onto z = 290 using identical Act II PBR material
  const rawGeo = buildPreludeTerrainGeometry(sampleCoreHeight, { isLowMem, isMobile });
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
  const terrainChunked = createChunkedMeshGroup(rawGeo, terrainMat, {
    name: 'Bosque del Río',
    chunkSize: 100,
    isFolder: true,
    castShadow: false,
    receiveShadow: true,
  });
  rawGeo.dispose?.();
  folder.add(terrainChunked.group);

  // 2) Real 3D volumetric winding lower river (replaces flat PlaneGeometry mirror)
  const riverMesh = buildVolumetricLowerRiver({
    riverY: PRELUDE_RIVER_Y,
    sampleRiverCenterX: samplePreludeRiverCenterX,
    sampleTerrainHeight: (x, z) => samplePreludeTerrainHeight(x, z, sampleCoreHeight),
    isLowMem,
  });
  folder.add(riverMesh);

  // 2b) Lightweight 3D boiling foam billows & ballistic spray puffs wrapping the waterfall impact seam (zero flat planes!)
  const { collarMesh, sprayMesh } = buildWaterfallChurnEffects({ riverY: PRELUDE_RIVER_Y, isLowMem });
  folder.add(collarMesh, sprayMesh);

  // 3) Single Blender-style Inflow flush at the waterfall crest — real 3D water pours straight out of Lago Alpino's full 20m mouth!
  const riverInflow = new Object3D();
  riverInflow.name = 'Nacimiento Río (Inflow)';
  riverInflow.position.set(0, -1.05, 285.0);
  riverInflow.userData.physics = [
    {
      type: 'fluid',
      enabled: true,
      role: 'flow',
      viscosity: 0.04,
      flowSpeed: 5.4,
      foam: 0.65,
      upperChannel: true,
      dropOffZ: 289.4,
      surfaceY: -1.25,
      dropSize: 0.48,
      spawnWidth: 19.2,
      spawnDepth: 6.2,
      spawnY: -1.10,
      initVx: 0,
      initVy: -0.1,
      initVz: 5.4,
      splashY: PRELUDE_RIVER_Y,
      maxLife: 4.8,
      maxDroplets: 320,
    },
  ];

  const riverWind = new Object3D();
  riverWind.name = 'Corriente Río';
  riverWind.position.set(0, 0.3, 289.5);
  // Rotate -90° on Y so local +X pushes water gently over the crest lip along +Z
  riverWind.rotation.y = -Math.PI / 2;
  riverWind.userData.physics = [
    { type: 'force', enabled: true, kind: 'wind', strength: 1.4, radius: 14 },
  ];

  const fluidDomain = new Object3D();
  fluidDomain.name = 'Dominio Cascada';
  fluidDomain.position.set(0, -11.4, 299.5);
  // Tight 36 x 27.2 x 36m domain spanning the full upper gorge mouth & cliff drop
  fluidDomain.scale.set(36, 27.2, 36);
  fluidDomain.userData.physics = [
    { type: 'fluid', enabled: true, role: 'domain', viscosity: 0.04, flowSpeed: 5.4, foam: 0.65 },
  ];

  folder.add(riverInflow, riverWind, fluidDomain);

  // Distant atmospheric river mist wisps + gentle slanted moonlight shafts (zero flat planes on the waterfall!)
  if (pbr?.mistTex) {
    const mistMat = new BasicMaterial({
      color: 0xffffff,
      map: pbr.mistTex,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      side: 'double',
      fog: true,
    });
    const mistSpecs = [
      { name: 'Neblina Río 1', pos: [10, PRELUDE_RIVER_Y + 4.2, 368], w: 58, h: 15 },
      { name: 'Neblina Río 2', pos: [-6, PRELUDE_RIVER_Y + 4.0, 428], w: 62, h: 16 },
    ];
    for (const ms of mistSpecs) {
      const m = new Mesh(new PlaneGeometry(ms.w, ms.h), mistMat);
      m.name = ms.name;
      m.position.set(ms.pos[0], ms.pos[1], ms.pos[2]);
      m.pickable = false;
      folder.add(m);
    }

    const shaftMat = new BasicMaterial({
      color: 0xb7d8ff,
      map: pbr.mistTex,
      transparent: true,
      opacity: isLowMem ? 0.045 : 0.068,
      depthWrite: false,
      side: 'double',
      fog: true,
    });
    const shaftSpecs = isLowMem
      ? [
          { name: 'Rayo Luna Río 1', pos: [-4, PRELUDE_RIVER_Y + 20, 422], w: 22, h: 52, rotZ: -0.28, rotY: 0.18 },
          { name: 'Rayo Luna Río 2', pos: [4, PRELUDE_RIVER_Y + 22, 336], w: 26, h: 56, rotZ: -0.24, rotY: -0.14 },
        ]
      : [
          { name: 'Rayo Luna Río 1', pos: [-8, PRELUDE_RIVER_Y + 21, 434], w: 20, h: 54, rotZ: -0.3, rotY: 0.22 },
          { name: 'Rayo Luna Río 2', pos: [9, PRELUDE_RIVER_Y + 20, 378], w: 22, h: 52, rotZ: -0.26, rotY: -0.18 },
          { name: 'Rayo Luna Río 3', pos: [2, PRELUDE_RIVER_Y + 23, 332], w: 26, h: 58, rotZ: -0.24, rotY: 0.1 },
        ];
    for (const ss of shaftSpecs) {
      const shaft = new Mesh(new PlaneGeometry(ss.w, ss.h), shaftMat);
      shaft.name = ss.name;
      shaft.position.set(ss.pos[0], ss.pos[1], ss.pos[2]);
      shaft.rotation.z = ss.rotZ;
      shaft.rotation.y = ss.rotY;
      shaft.pickable = false;
      folder.add(shaft);
    }
  }

  // 4) Lush sculpted pines + cohesive alpine boulders flanking river & waterfall plunge pool
  const rng = mulberry32(20260444);
  const fPos = [], fNorm = [], fCol = [];
  const tPos = [], tNorm = [], tCol = [];
  const rPos = [], rNorm = [], rCol = [];
  const gPos = [], gNorm = [], gCol = [];
  const mPos = [], mNorm = [], mCol = [];

  const targetPreludeTrees = isLowMem ? 72 : (isMobile ? 120 : 230);
  const maxPreludeTries = isLowMem ? 1100 : (isMobile ? 1600 : 2600);
  let treesPlaced = 0;
  let tries = 0;
  while (treesPlaced < targetPreludeTrees && tries < maxPreludeTries) {
    tries++;
    const x = -135 + rng() * 270;
    const z = 316 + rng() * 204;
    const riverX = samplePreludeRiverCenterX(z);
    if (Math.abs(x - riverX) < 17.5) continue;
    const y = samplePreludeTerrainHeight(x, z, sampleCoreHeight);
    if (y < PRELUDE_RIVER_Y + 1.5 || y > 22) continue;
    pushSculptedPine(fPos, fNorm, fCol, tPos, tNorm, tCol, x, y, z, 0.88 + rng() * 1.2, rng() * Math.PI * 2, rng);
    treesPlaced++;
  }

  // Deeply grounded framing granite boulders flanking the waterfall crest & plunge pool (never floating!)
  for (const [bx, bz, s] of [
    [-10.2, 290.5, 4.4], [10.4, 290.5, 4.8], [-13.8, 300.5, 5.0], [14.0, 300.5, 5.0],
    [-13.5, 310.5, 4.6], [13.8, 310.5, 4.6], [-17.2, 317.0, 4.0], [17.5, 316.5, 4.0],
  ]) {
    const by = samplePreludeTerrainHeight(bx, bz, sampleCoreHeight);
    pushOutBoulder(rPos, rNorm, rCol, bx, by - s * 0.35, bz, s * 1.15, s * 0.95, s * 1.05, rng() * Math.PI * 2, rng, [0.14, 0.17, 0.21]);
  }
  // Natural shoreline rocks breaking up the straight upper-gorge water edge (z = 210..288)
  for (let i = 0; i < 24; i++) {
    const gz = 210 + (i / 23) * 78;
    const halfW = 8.4 + 2.4 * smoothstep(245, 290, gz);
    const side = i % 2 === 0 ? -1 : 1;
    const gx = side * (halfW + 0.6 + rng() * 1.8);
    const gy = sampleCoreHeight(gx, gz);
    const gs = 1.6 + rng() * 1.8;
    pushOutBoulder(rPos, rNorm, rCol, gx, Math.min(gy, 0.3) - gs * 0.25, gz, gs * 1.15, gs * 0.72, gs, rng() * Math.PI * 2, rng, [0.13, 0.16, 0.20]);
  }
  const rockCount = isLowMem ? 20 : (isMobile ? 36 : 65);
  for (let i = 0; i < rockCount; i++) {
    const z = 320 + rng() * 195;
    const side = rng() > 0.5 ? 1 : -1;
    const x = samplePreludeRiverCenterX(z) + side * (11.5 + rng() * 24);
    const y = samplePreludeTerrainHeight(x, z, sampleCoreHeight);
    if (y < PRELUDE_RIVER_Y - 0.5) continue;
    const s = 0.95 + rng() * 2.4;
    const isMossy = y - PRELUDE_RIVER_Y < 3.6;
    const rockCol = isMossy ? [0.11, 0.155, 0.165] : [0.14, 0.17, 0.21];
    pushOutBoulder(rPos, rNorm, rCol, x, y + s * 0.04, z, s * 1.15, s * 0.65, s, rng() * Math.PI * 2, rng, rockCol);
  }

  // Grounded mossy shoreline shrubs/ferns (merged into Pinos del Río chunked geometry — zero extra draw calls!)
  const shrubCount = isLowMem ? 34 : 62;
  for (let i = 0; i < shrubCount; i++) {
    const z = 322 + rng() * 184;
    const side = i % 2 === 0 ? -1 : 1;
    const x = samplePreludeRiverCenterX(z) + side * (12.8 + rng() * 14.0);
    const y = samplePreludeTerrainHeight(x, z, sampleCoreHeight);
    if (y < PRELUDE_RIVER_Y + 0.35 || y > PRELUDE_RIVER_Y + 14.0) continue;
    pushShrubCluster(fPos, fNorm, fCol, x, y, z, 0.9 + rng() * 1.15, rng);
  }

  // Soft shoreline reed / sedge clumps framing both wet riverbanks (zero extra draw calls!)
  const reedCount = isLowMem ? 32 : 58;
  for (let i = 0; i < reedCount; i++) {
    const z = 324 + rng() * 182;
    const side = i % 2 === 0 ? -1 : 1;
    const riverX = samplePreludeRiverCenterX(z);
    const x = riverX + side * (10.4 + rng() * 4.2);
    const y = samplePreludeTerrainHeight(x, z, sampleCoreHeight);
    if (y < PRELUDE_RIVER_Y - 0.65 || y > PRELUDE_RIVER_Y + 1.15) continue;
    pushReedClump(fPos, fNorm, fCol, x, Math.max(y, PRELUDE_RIVER_Y - 0.05), z, 0.85 + rng() * 0.75, rng);
  }

  // Fallen mossy logs resting firmly along the riverbanks
  for (const [dz, side, len, yawOff] of [
    [346, -1, 7.2, 0.45],
    [374, 1, 6.4, -0.62],
    [401, -1, 5.8, 0.85],
    [449, 1, 6.8, -0.35],
    [472, -1, 6.0, 0.52],
  ]) {
    const lx = samplePreludeRiverCenterX(dz) + side * 16.8;
    const yaw = yawOff;
    const dx = Math.cos(yaw) * len * 0.4;
    const dzOff = -Math.sin(yaw) * len * 0.4;
    const yA = samplePreludeTerrainHeight(lx - dx, dz - dzOff, sampleCoreHeight);
    const yB = samplePreludeTerrainHeight(lx + dx, dz + dzOff, sampleCoreHeight);
    const ly = 0.5 * (yA + yB) + 0.22;
    const pitch = Math.atan2(yB - yA, Math.max(0.5, len * 0.8));
    pushOrientedBox(rPos, rNorm, rCol, lx, ly, dz, len, 0.72, 0.78, yaw, pitch, [0.16, 0.11, 0.075]);
    // Moss cap strip on fallen log
    pushOrientedBox(rPos, rNorm, rCol, lx, ly + 0.36, dz, len * 0.72, 0.18, 0.56, yaw, pitch, [0.06, 0.14, 0.1]);
  }

  // Handcrafted, deeply grounded arched timber-and-stone footbridge spanning bank to bank at z = 425
  const brZ = 425;
  const brX = samplePreludeRiverCenterX(brZ);
  const brHalfSpan = 22.0; // reaches well onto dry banks beyond the river channel
  const brHalfW = 1.95;
  const leftBankY = samplePreludeTerrainHeight(brX - brHalfSpan, brZ, sampleCoreHeight);
  const rightBankY = samplePreludeTerrainHeight(brX + brHalfSpan, brZ, sampleCoreHeight);
  const endYLeft = Math.max(PRELUDE_RIVER_Y + 0.9, leftBankY + 0.28);
  const endYRight = Math.max(PRELUDE_RIVER_Y + 0.9, rightBankY + 0.28);
  const midBaseY = 0.5 * (endYLeft + endYRight);
  const archRise = Math.max(2.6, (PRELUDE_RIVER_Y + 4.9) - midBaseY);
  const sampleDeckY = (u) => {
    // u in [-1, 1]
    const base = lerp(endYLeft, endYRight, (u + 1) * 0.5);
    return base + Math.cos(u * Math.PI * 0.5) * archRise;
  };
  const timberDark = [0.135, 0.09, 0.06];
  const timberMid = [0.195, 0.128, 0.082];
  const timberLight = [0.23, 0.152, 0.098];
  const stoneDark = [0.155, 0.175, 0.21];
  const stoneMid = [0.21, 0.232, 0.275];
  const warmAmber = [1.0, 0.82, 0.48];

  // Deep masonry abutments anchored solidly below bank terrain at both ends
  for (const side of [-1, 1]) {
    const ax = brX + side * (brHalfSpan + 1.4);
    const deckEndY = sampleDeckY(side);
    const bankG = samplePreludeTerrainHeight(ax, brZ, sampleCoreHeight);
    const abotBot = Math.min(bankG - 4.8, PRELUDE_RIVER_Y - 5.2);
    const abotTop = deckEndY + 0.08;
    const abotH = Math.max(4.5, abotTop - abotBot);
    pushOrientedBox(rPos, rNorm, rCol, ax, abotBot + abotH * 0.5, brZ, 4.6, abotH, brHalfW * 2 + 1.5, 0, 0, stoneMid);
    // Masonry parapet cheek walls flanking each entrance
    for (const sz of [-1, 1]) {
      const pz = brZ + sz * (brHalfW + 0.55);
      pushOrientedBox(rPos, rNorm, rCol, ax, deckEndY + 0.52, pz, 4.4, 1.05, 0.62, 0, 0, stoneDark);
      // Capstone lip dusted with moonlit frost
      pushOrientedBox(rPos, rNorm, rCol, ax, deckEndY + 1.08, pz, 4.6, 0.2, 0.78, 0, 0, [0.36, 0.4, 0.48]);
      pushOrientedBox(rPos, rNorm, rCol, ax, deckEndY + 1.21, pz, 4.1, 0.07, 0.54, 0, 0, [0.68, 0.75, 0.88]);
    }
    // Grounded stone ramp & approach stepping stones blending down onto the riverbank trail
    for (let s = 1; s <= 4; s++) {
      const sx = ax + side * (2.6 + s * 1.45);
      const sz = brZ + (s % 2 === 0 ? 0.35 : -0.35) * side;
      const sgY = samplePreludeTerrainHeight(sx, sz, sampleCoreHeight);
      const stepY = s === 1 ? lerp(deckEndY, sgY + 0.12, 0.45) : sgY + 0.05;
      const stepBot = Math.min(sgY - 2.2, stepY - 1.8);
      const stepH = Math.max(1.2, stepY - stepBot);
      pushOrientedBox(rPos, rNorm, rCol, sx, stepBot + stepH * 0.5, sz, 1.45, stepH, s === 1 ? brHalfW * 1.8 : 1.7 + (s % 2) * 0.3, 0, 0, s % 2 === 0 ? stoneMid : stoneDark);
    }
  }

  // Deep river support piers / timber bents reaching into the riverbed (below PRELUDE_RIVER_Y - 5.0)
  const pierUs = [-0.66, -0.34, 0.34, 0.66];
  for (const u of pierUs) {
    const px = brX + u * brHalfSpan;
    const dY = sampleDeckY(u);
    const groundY = samplePreludeTerrainHeight(px, brZ, sampleCoreHeight);
    const footBot = Math.min(PRELUDE_RIVER_Y - 5.4, groundY - 2.5);
    const footTop = PRELUDE_RIVER_Y + 0.72;
    const footH = Math.max(3.5, footTop - footBot);
    // Tapered stone footing block cutting the current
    pushOrientedBox(rPos, rNorm, rCol, px, footBot + footH * 0.5, brZ, 1.55, footH, brHalfW * 2 + 1.0, 0, 0, stoneDark);
    pushOrientedBox(rPos, rNorm, rCol, px, footTop + 0.14, brZ, 1.75, 0.28, brHalfW * 2 + 1.15, 0, 0, stoneMid);
    // Pointed upstream/downstream cutwater ripples & wet stones wrapping the pier waterline
    pushOrientedBox(rPos, rNorm, rCol, px, PRELUDE_RIVER_Y + 0.06, brZ - (brHalfW + 0.95), 0.92, 0.14, 1.15, Math.PI * 0.25, 0, [0.56, 0.68, 0.84]);
    pushOrientedBox(rPos, rNorm, rCol, px, PRELUDE_RIVER_Y + 0.04, brZ + (brHalfW + 0.82), 1.08, 0.1, 0.95, Math.PI * 0.25, 0, [0.46, 0.58, 0.74]);
    pushOutBoulder(rPos, rNorm, rCol, px + (u < 0 ? -0.95 : 0.95), PRELUDE_RIVER_Y - 0.12, brZ + (u < 0 ? -1.4 : 1.4), 0.68, 0.42, 0.62, rng() * Math.PI, rng, [0.11, 0.14, 0.18]);
    // Vertical twin timber pilings driven from deep footing up into the under-deck cap beam
    const pileBot = footBot + 0.8;
    const pileTop = dY - 0.18;
    const pileH = Math.max(1.8, pileTop - pileBot);
    for (const sz of [-1, 1]) {
      const pz = brZ + sz * (brHalfW - 0.22);
      pushOrientedBox(rPos, rNorm, rCol, px, pileBot + pileH * 0.5, pz, 0.44, pileH, 0.44, 0, 0, timberDark);
      // Angled knee braces supporting the longitudinal stringers
      for (const bxDir of [-1, 1]) {
        const nu = u + bxDir * 0.085;
        const braceTopY = sampleDeckY(nu) - 0.32;
        const braceMidX = px + bxDir * 0.95;
        const braceBotY = Math.max(footTop + 0.4, dY - 2.0);
        const braceMidY = 0.5 * (braceBotY + braceTopY);
        const bLen = Math.hypot(1.9, braceTopY - braceBotY);
        const bPitch = Math.atan2(braceTopY - braceBotY, bxDir * 1.9);
        pushOrientedBox(rPos, rNorm, rCol, braceMidX, braceMidY, pz, bLen, 0.22, 0.22, 0, bPitch, timberMid);
      }
    }
    // Cross cap beam linking left & right pilings under the deck
    pushOrientedBox(rPos, rNorm, rCol, px, dY - 0.38, brZ, 0.62, 0.44, brHalfW * 2 + 0.6, 0, 0, timberDark);
    // Horizontal tie beam + diagonal X-bracing between pilings (when tall enough above water)
    const spanH = (dY - 0.55) - (footTop + 0.3);
    if (spanH > 1.35) {
      const tieY = footTop + spanH * 0.35;
      pushOrientedBox(rPos, rNorm, rCol, px, tieY, brZ, 0.28, 0.24, brHalfW * 2 - 0.2, 0, 0, timberMid);
      const z0 = brZ - (brHalfW - 0.28);
      const z1 = brZ + (brHalfW - 0.28);
      const y0 = footTop + 0.42;
      const y1 = dY - 0.62;
      const steps = 1;
      for (let st = 0; st < steps; st++) {
        // Two true diagonal cross-struts connecting (px, y0, z0)->(px, y1, z1) and (px, y0, z1)->(px, y1, z0)
        for (const [za, zb] of [[z0, z1], [z1, z0]]) {
          const hw = 0.085;
          const dz = zb - za, dy = y1 - y0;
          const len = Math.hypot(dz, dy) || 1;
          const ny = -dz / len * hw;
          const nz = dy / len * hw;
          const a0 = [px - hw, y0 + ny, za + nz];
          const a1 = [px + hw, y0 + ny, za + nz];
          const a2 = [px + hw, y0 - ny, za - nz];
          const a3 = [px - hw, y0 - ny, za - nz];
          const b0 = [px - hw, y1 + ny, zb + nz];
          const b1 = [px + hw, y1 + ny, zb + nz];
          const b2 = [px + hw, y1 - ny, zb - nz];
          const b3 = [px - hw, y1 - ny, zb - nz];
          pushFlatTri(rPos, rNorm, rCol, a0, a1, b1, timberDark);
          pushFlatTri(rPos, rNorm, rCol, a0, b1, b0, timberDark);
          pushFlatTri(rPos, rNorm, rCol, a1, a2, b2, timberMid);
          pushFlatTri(rPos, rNorm, rCol, a1, b2, b1, timberMid);
          pushFlatTri(rPos, rNorm, rCol, a2, a3, b3, timberDark);
          pushFlatTri(rPos, rNorm, rCol, a2, b3, b2, timberDark);
          pushFlatTri(rPos, rNorm, rCol, a3, a0, b0, timberMid);
          pushFlatTri(rPos, rNorm, rCol, a3, b0, b3, timberMid);
        }
      }
    }
  }

  // Timber planks, curved longitudinal stringers, guardrail posts & continuous arched handrails
  const plankCount = 36;
  const stepX = (brHalfSpan * 2) / plankCount;
  for (let i = 0; i <= plankCount; i++) {
    const u = -1 + (2 * i) / plankCount;
    const px = brX + u * brHalfSpan;
    const uNext = -1 + (2 * Math.min(plankCount, i + 1)) / plankCount;
    const uPrev = -1 + (2 * Math.max(0, i - 1)) / plankCount;
    const dY = sampleDeckY(u);
    const slopePitch = Math.atan2(sampleDeckY(uNext) - sampleDeckY(uPrev), Math.max(0.5, (uNext - uPrev) * brHalfSpan));
    const pCol = i % 2 === 0 ? timberMid : timberLight;
    // Crisp transverse timber deck plank
    pushOrientedBox(rPos, rNorm, rCol, px, dY, brZ, stepX * 0.88, 0.24, brHalfW * 2 + 0.16, 0, slopePitch, pCol);

    if (i < plankCount) {
      const nx = brX + uNext * brHalfSpan;
      const ndY = sampleDeckY(uNext);
      const mx = 0.5 * (px + nx);
      const my = 0.5 * (dY + ndY);
      const segLen = Math.hypot(nx - px, ndY - dY) + 0.14;
      const segPitch = Math.atan2(ndY - dY, nx - px);
      // 3 longitudinal under-deck stringer beams
      for (const sz of [-1.52, 0, 1.52]) {
        pushOrientedBox(rPos, rNorm, rCol, mx, my - 0.24, brZ + sz, segLen, 0.34, 0.3, 0, segPitch, timberDark);
      }
      // Continuous upper & mid handrails along both sides
      for (const sideZ of [-1, 1]) {
        const rz = brZ + sideZ * (brHalfW - 0.08);
        pushOrientedBox(rPos, rNorm, rCol, mx, my + 1.48, rz, segLen, 0.16, 0.18, 0, segPitch, timberLight);
        pushOrientedBox(rPos, rNorm, rCol, mx, my + 0.82, rz, segLen, 0.12, 0.12, 0, segPitch, timberMid);
      }
    }

    // Rail posts anchored into the stringers
    if (i % 4 === 0) {
      const isEntrance = i === 0 || i === plankCount;
      const isMidAccent = i === plankCount / 2;
      const postH = isEntrance ? 2.45 : isMidAccent ? 2.25 : 1.72;
      for (const sideZ of [-1, 1]) {
        const rz = brZ + sideZ * (brHalfW - 0.08);
        pushOrientedBox(rPos, rNorm, rCol, px, dY + postH * 0.5 - 0.14, rz, isEntrance ? 0.34 : 0.24, postH, isEntrance ? 0.34 : 0.24, 0, 0, timberDark);
        if (isEntrance || isMidAccent) {
          // Small timber lantern cap & warm glowing trail lantern
          const ly = dY + postH + 0.08;
          pushOrientedBox(rPos, rNorm, rCol, px, ly + 0.2, rz, 0.44, 0.12, 0.44, 0, 0, timberDark);
          pushGlowDiamond(gPos, gNorm, gCol, px, ly - 0.08, rz, 0.2, 0.28, warmAmber);
        }
      }
    }
  }

  // Two rustic riverbank trail cairns with tiny warm ember markers guiding toward the bridge
  for (const [cx, cz] of [
    [brX - brHalfSpan - 8.5, brZ + 4.8],
    [brX + brHalfSpan + 8.5, brZ - 4.6],
  ]) {
    const cy = samplePreludeTerrainHeight(cx, cz, sampleCoreHeight);
    pushOutBoulder(rPos, rNorm, rCol, cx, cy - 0.15, cz, 0.95, 0.55, 0.88, rng() * Math.PI, rng, stoneDark);
    pushOutBoulder(rPos, rNorm, rCol, cx, cy + 0.42, cz, 0.62, 0.42, 0.58, rng() * Math.PI, rng, stoneMid);
    pushOutBoulder(rPos, rNorm, rCol, cx, cy + 0.85, cz, 0.38, 0.3, 0.36, rng() * Math.PI, rng, [0.28, 0.31, 0.36]);
    pushGlowDiamond(gPos, gNorm, gCol, cx, cy + 1.24, cz, 0.14, 0.18, warmAmber);
  }

  // Lightweight floating forest fireflies along the river canyon (single BasicMaterial mesh!)
  const moteCount = isLowMem ? 18 : 38;
  for (let i = 0; i < moteCount; i++) {
    const mz = 330 + rng() * 172;
    const side = rng() > 0.5 ? 1 : -1;
    const mx = samplePreludeRiverCenterX(mz) + side * (4.0 + rng() * 20.0);
    const my = Math.max(PRELUDE_RIVER_Y + 1.2, samplePreludeTerrainHeight(mx, mz, sampleCoreHeight) + 0.8) + rng() * 4.2;
    const tint = i % 3 === 0 ? [0.68, 0.92, 1.0] : [1.0, 0.88, 0.52];
    const r = 0.08 + rng() * 0.09;
    pushGlowDiamond(mPos, mNorm, mCol, mx, my, mz, r, r * 1.2, tint);
  }

  const fGeo = new Geometry();
  fGeo.setAttribute('position', new Float32Array(fPos), 3);
  fGeo.setAttribute('normal', new Float32Array(fNorm), 3);
  fGeo.setAttribute('color', new Float32Array(fCol), 3);
  fGeo.computeBoundingBox();
  fGeo.computeBoundingSphere();

  const tGeo = new Geometry();
  tGeo.setAttribute('position', new Float32Array(tPos), 3);
  tGeo.setAttribute('normal', new Float32Array(tNorm), 3);
  tGeo.setAttribute('color', new Float32Array(tCol), 3);
  tGeo.computeBoundingBox();
  tGeo.computeBoundingSphere();

  const rGeo = new Geometry();
  rGeo.setAttribute('position', new Float32Array(rPos), 3);
  rGeo.setAttribute('normal', new Float32Array(rNorm), 3);
  rGeo.setAttribute('color', new Float32Array(rCol), 3);
  rGeo.computeBoundingBox();
  rGeo.computeBoundingSphere();

  const pFoliage = createChunkedMeshGroup(
    fGeo,
    new StandardMaterial({ vertexColors: true, roughness: 0.84, metalness: 0.04, shininess: 16 }),
    { name: 'Pinos del Río', chunkSize: 100, isFolder: true, castShadow: true, receiveShadow: true }
  );
  const pTrunks = createChunkedMeshGroup(
    tGeo,
    new StandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0.02, shininess: 6 }),
    { name: 'Troncos del Río', chunkSize: 100, isFolder: true, castShadow: true, receiveShadow: true }
  );
  fGeo.dispose?.();
  tGeo.dispose?.();

  const rocksMesh = new Mesh(
    rGeo,
    new StandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.05, shininess: 16 })
  );
  rocksMesh.name = 'Rocas y Puente del Río';
  rocksMesh.castShadow = true;
  rocksMesh.receiveShadow = true;

  folder.add(pFoliage.group, pTrunks.group, rocksMesh);

  if (gPos.length > 0) {
    const gGeo = new Geometry();
    gGeo.setAttribute('position', new Float32Array(gPos), 3);
    gGeo.setAttribute('normal', new Float32Array(gNorm), 3);
    gGeo.setAttribute('color', new Float32Array(gCol), 3);
    gGeo.computeBoundingBox();
    gGeo.computeBoundingSphere();
    const lanternMesh = new Mesh(gGeo, new BasicMaterial({ vertexColors: true, fog: true }));
    lanternMesh.name = 'Linternas del Puente';
    lanternMesh.castShadow = false;
    lanternMesh.receiveShadow = false;
    folder.add(lanternMesh);
  }

  if (mPos.length > 0) {
    const mGeo = new Geometry();
    mGeo.setAttribute('position', new Float32Array(mPos), 3);
    mGeo.setAttribute('normal', new Float32Array(mNorm), 3);
    mGeo.setAttribute('color', new Float32Array(mCol), 3);
    mGeo.computeBoundingBox();
    mGeo.computeBoundingSphere();
    const motesMat = new BasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
      fog: true,
    });
    const motesMesh = new Mesh(mGeo, motesMat);
    motesMesh.name = 'Luciérnagas del Río';
    motesMesh.castShadow = false;
    motesMesh.receiveShadow = false;
    motesMesh.pickable = false;
    motesMesh.userData.isAmbientMotes = true;
    folder.add(motesMesh);
  }

  // 5) Subtle moonlit atmosphere illumination matching Act II contrast (not over-lit cyan)
  const fallGlow = new PointLight(0x7cb8ff, 38, 108, 1.25);
  fallGlow.name = 'Brillo Cascada';
  fallGlow.position.set(0, -11.5, 318);

  const riverGlow = new PointLight(0x5c8fd6, 26, 145, 1.25);
  riverGlow.name = 'Luz Río';
  riverGlow.position.set(4, -4, 412);

  const bridgeGlow = new PointLight(0xffb45c, 26, 54, 1.45);
  bridgeGlow.name = 'Luz Puente';
  bridgeGlow.position.set(brX, sampleDeckY(0) + 3.2, brZ);

  folder.add(fallGlow, riverGlow, bridgeGlow);
  return folder;
}

/**
 * Prelude Act I shot specs (0.0 -> 32.0s) joining smoothly into Act II at (-6, 15.5, 168).
 */
export function buildCinematicPreludeShotSpecs() {
  return [
    { t: 0.0,  pos: [-13, -11.6, 492], target: [-6, -11.2, 446], fov: 54 },
    { t: 5.2,  pos: [-4, -11.2, 444],  target: [6, -10.8, 402],  fov: 53 },
    { t: 10.4, pos: [8, -10.8, 404],   target: [13, -10.6, 368], fov: 53 },
    { t: 15.0, pos: [12, -10.4, 376],  target: [9, -9.8, 344],   fov: 52 },
    { t: 19.6, pos: [7, -9.6, 360],    target: [2, -7.8, 324],   fov: 52 },
    { t: 25.8, pos: [1, -8.2, 350],    target: [0, -1.5, 304],   fov: 50 },
    // Climb dramatically UP the roaring waterfall face!
    { t: 28.0, pos: [0, 5.5, 328],     target: [0, 11.5, 286],   fov: 52 },
    { t: 30.0, pos: [0, 22.8, 288],    target: [-2, 16.5, 215],  fov: 54 },
    { t: 31.2, pos: [-3, 21.0, 226],   target: [-6, 16.8, 142],  fov: 53 },
  ];
}

/**
 * Prelude Act I 3D story text definitions along the winding forest river & waterfall.
 */
export function buildCinematicPreludeTexts() {
  return [
    {
      text: 'Desde el nacimiento de Made',
      size: 2.35,
      depth: 0.62,
      color: 0xe6f1ff,
      emissive: 0x264b84,
      pos: new Vec3(-6, -10.8, 438),
      lookFrom: new Vec3(-13, -11.6, 492),
      start: 0.8, peakIn: 2.0, fadeOutStart: 4.1, end: 5.2, rise: 1.8, minScale: 0.9,
    },
    {
      text: 'Era solo una biblioteca 3D',
      size: 2.35,
      depth: 0.66,
      color: 0xe6f1ff,
      emissive: 0x264b84,
      pos: new Vec3(7, -10.6, 392),
      lookFrom: new Vec3(-4, -11.2, 444),
      start: 6.0, peakIn: 7.2, fadeOutStart: 9.2, end: 10.4, rise: 1.8, minScale: 0.9,
    },
    {
      text: '¡Hoy es todo un editor!',
      size: 2.5,
      depth: 0.72,
      color: 0xeef5ff,
      emissive: 0x2a528f,
      pos: new Vec3(12, -10.0, 362),
      lookFrom: new Vec3(8, -10.8, 404),
      start: 11.2, peakIn: 12.2, fadeOutStart: 13.9, end: 15.0, rise: 1.8, minScale: 0.9,
    },
    {
      text: 'Un pequeño paso para nosotros',
      size: 2.25,
      depth: 0.72,
      color: 0xeef5ff,
      emissive: 0x2a528f,
      pos: new Vec3(6, -9.0, 342),
      lookFrom: new Vec3(12, -10.4, 376),
      start: 15.8, peakIn: 16.8, fadeOutStart: 18.5, end: 19.6, rise: 1.8, minScale: 0.9,
    },
    {
      text: 'Un gran salto para Made3D',
      size: 2.4,
      depth: 0.75,
      color: 0xf2f8ff,
      emissive: 0x2d5898,
      pos: new Vec3(-1.5, -3.5, 326),
      lookFrom: new Vec3(1, -8.2, 350),
      start: 20.6, peakIn: 22.0, fadeOutStart: 24.5, end: 25.8, rise: 2.0, minScale: 0.92,
    },
  ];
}
