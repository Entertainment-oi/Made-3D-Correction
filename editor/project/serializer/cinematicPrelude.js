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
import { MirrorMaterial } from '../../../src/modules/stylized.js';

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

  // Smooth waterfall cliff drop from z = 290 down into lower river valley at z = 315
  const cliffT = smoothstep(290, 315, zClamped);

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

  // Keep a wider splash plunge pool directly below the waterfall at z = 304..332
  const poolDist = Math.hypot(x / 18, (zClamped - 318) / 16);
  const poolMask = 1 - smoothstep(0.65, 1.35, poolDist);
  const carvedLower = lerp(lowerFloor, -25.4, poolMask * 0.9);

  // Natural granite waterfall chute stays slightly lower in the center
  return lerp(edgeH, carvedLower, cliffT);
}

function buildPreludeTerrainGeometry(sampleCoreHeight) {
  const segX = 76;
  const segZ = 68;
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

function buildWaterfallCurtainGeometry(widthTop, widthBot, zOffset, bulge, foamBias = 0) {
  const segX = 24;
  const segY = 22;
  const vertCount = (segX + 1) * (segY + 1);
  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const colors = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices = new Uint16Array(segX * segY * 6);

  // Flush with Lago Alpino / upper river outlet at y = 0, z = 290
  const yTop = 0.06;
  const yBot = PRELUDE_RIVER_Y - 0.15;
  const zTop = 289.1 + zOffset;
  const zBot = 313 + zOffset;

  let vi = 0;
  for (let iy = 0; iy <= segY; iy++) {
    const v = iy / segY; // 0 = top crest, 1 = splash base
    const halfW = lerp(widthTop, widthBot, Math.pow(v, 0.8)) * 0.5;
    const y = lerp(yTop, yBot, Math.pow(v, 1.32));
    const zArc = lerp(zTop, zBot, Math.pow(v, 0.72)) + Math.sin(v * Math.PI) * bulge;
    for (let ix = 0; ix <= segX; ix++) {
      const u = ix / segX; // 0..1 across width
      const s = u * 2 - 1;
      const x = s * halfW;
      const edgeTaper = Math.cos(s * Math.PI * 0.5);
      const streak =
        0.5 +
        0.5 * Math.sin(u * 26.0 + Math.sin(v * 5.0) * 0.8) * 0.65 +
        0.35 * Math.cos(u * 42.0 - v * 9.0);
      const zRipple = Math.sin(u * 14.0) * 0.45 * edgeTaper + (1 - Math.abs(s)) * 0.6;

      const o = vi * 3;
      positions[o] = x;
      positions[o + 1] = y;
      positions[o + 2] = zArc + zRipple;
      // Outward facing toward +Z (camera) and slightly upward
      normals[o] = s * 0.15;
      normals[o + 1] = 0.25 + (1 - v) * 0.4;
      normals[o + 2] = 0.92;
      const nl = Math.hypot(normals[o], normals[o + 1], normals[o + 2]) || 1;
      normals[o] /= nl; normals[o + 1] /= nl; normals[o + 2] /= nl;

      const uvO = vi * 2;
      uvs[uvO] = u;
      uvs[uvO + 1] = v;

      // Moody moonlit alpine waterfall colors (no blinding neon cyan)
      const crestFoam = 1 - smoothstep(0.0, 0.24, v);
      const baseFoam = smoothstep(0.68, 1.0, v);
      const foam = clamp01(streak * 0.48 + crestFoam * 0.42 + baseFoam * 0.56 + foamBias);
      colors[o] = lerp(0.16, 0.72, foam);
      colors[o + 1] = lerp(0.28, 0.82, foam);
      colors[o + 2] = lerp(0.46, 0.95, foam);
      vi++;
    }
  }

  let ii = 0;
  const row = segX + 1;
  for (let iy = 0; iy < segY; iy++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iy * row + ix;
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

function buildFoamPoolGeometry() {
  const segs = 22;
  const pos = [];
  const norm = [];
  const col = [];
  const y = PRELUDE_RIVER_Y + 0.16;
  const cz = 314.5;
  const rings = [
    { rx: 14, rz: 10.5, r: 0.86, g: 0.95, b: 1.0 },
    { rx: 22, rz: 15.5, r: 0.42, g: 0.74, b: 0.95 },
  ];
  // Inner core disc
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    const j0 = 0.86 + Math.sin(i * 3.1) * 0.16;
    const j1 = 0.86 + Math.sin((i + 1) * 3.1) * 0.16;
    pos.push(
      0, y + 0.04, cz,
      Math.cos(a1) * rings[0].rx * j1, y, cz + Math.sin(a1) * rings[0].rz * j1,
      Math.cos(a0) * rings[0].rx * j0, y, cz + Math.sin(a0) * rings[0].rz * j0
    );
    norm.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
    col.push(
      0.92, 0.97, 1.0,
      rings[0].r, rings[0].g, rings[0].b,
      rings[0].r, rings[0].g, rings[0].b
    );
  }
  // Outer dissipating turquoise foam ring
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    const j0 = 0.86 + Math.sin(i * 3.1) * 0.16;
    const j1 = 0.86 + Math.sin((i + 1) * 3.1) * 0.16;
    const p0x = Math.cos(a0) * rings[0].rx * j0, p0z = cz + Math.sin(a0) * rings[0].rz * j0;
    const p1x = Math.cos(a1) * rings[0].rx * j1, p1z = cz + Math.sin(a1) * rings[0].rz * j1;
    const q0x = Math.cos(a0) * rings[1].rx * j0, q0z = cz + Math.sin(a0) * rings[1].rz * j0;
    const q1x = Math.cos(a1) * rings[1].rx * j1, q1z = cz + Math.sin(a1) * rings[1].rz * j1;
    pos.push(p0x, y, p0z, p1x, y, p1z, q1x, y - 0.04, q1z);
    pos.push(p0x, y, p0z, q1x, y - 0.04, q1z, q0x, y - 0.04, q0z);
    norm.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
    col.push(
      rings[0].r, rings[0].g, rings[0].b,
      rings[0].r, rings[0].g, rings[0].b,
      0.16, 0.42, 0.68,
      rings[0].r, rings[0].g, rings[0].b,
      0.16, 0.42, 0.68,
      0.16, 0.42, 0.68
    );
  }
  const geo = new Geometry();
  geo.setAttribute('position', new Float32Array(pos), 3);
  geo.setAttribute('normal', new Float32Array(norm), 3);
  geo.setAttribute('color', new Float32Array(col), 3);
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
export function buildCinematicPrelude({ sampleCoreHeight, pbr = null }) {
  const folder = new Object3D();
  folder.name = 'Bosque del Río y Cascada';
  folder.isFolder = true;
  folder.selectChildrenAsGroup = false;

  // 1) Lower forest canyon terrain stitched vertex-for-vertex onto z = 290 using identical Act II PBR material
  const rawGeo = buildPreludeTerrainGeometry(sampleCoreHeight);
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

  // 2) Winding lower river matching Lago Alpino mirror settings identically
  const riverMesh = new Mesh(
    new PlaneGeometry(180, 260),
    new MirrorMaterial({
      color: 0x16446b,
      reflectivity: 0.68,
      roughness: 0.08,
      fresnel: 0.72,
      distortion: 0.16,
      reflectionMode: 'planar',
      resolution: 512,
      clipBias: 0.015,
      shininess: 72,
      specular: 0.55,
      side: 'front',
    })
  );
  riverMesh.name = 'Río del Bosque';
  riverMesh.rotation.x = -Math.PI / 2;
  riverMesh.position.set(0, PRELUDE_RIVER_Y, 420);
  riverMesh.receiveShadow = true;
  riverMesh.castShadow = false;
  riverMesh.userData.physics = [
    { type: 'collision', enabled: true, friction: 0.15, damping: 0.35, stickiness: 0 },
  ];
  folder.add(riverMesh);

  // 3) Moody moonlit multi-layered parallax waterfall aligned to the upper river lip (y = 0, z = 289.1)
  const wfTex = pbr?.waterfallTex || null;
  if (wfTex) {
    wfTex.repeat.set(1, 1.35);
    wfTex.offset.y = 0;
  }
  const waterfallMain = new Mesh(
    buildWaterfallCurtainGeometry(15.5, 20.5, 0, 2.2, 0.04),
    new BasicMaterial({
      vertexColors: !wfTex,
      color: wfTex ? 0xd8ebff : 0xffffff,
      map: wfTex,
      side: 'double',
      transparent: true,
      opacity: wfTex ? 0.8 : 0.72,
      depthWrite: false,
      fog: true,
    })
  );
  waterfallMain.name = 'Cascada';
  waterfallMain.castShadow = false;
  waterfallMain.receiveShadow = false;
  waterfallMain.userData.physics = [
    {
      type: 'fluid',
      enabled: true,
      role: 'flow',
      viscosity: 0.03,
      flowSpeed: 10.5,
      scrollSpeed: 10.5,
      foam: 0.82,
      dropSize: 0.72,
      spawnWidth: 14.2,
      spawnDepth: 2.2,
      spawnY: 0.08,
      initVx: 0,
      initVy: -2.0,
      initVz: 7.4,
      splashY: PRELUDE_RIVER_Y,
      maxLife: 3.1,
      maxDroplets: 160,
    },
  ];

  // Second slower-scrolling veil layer for convincing Blender-style parallax depth
  const wfVeilTex = wfTex ? wfTex.clone() : null;
  if (wfVeilTex) {
    wfVeilTex.repeat.set(1, 1.05);
    wfVeilTex.offset.set(0.18, 0.35);
  }
  const waterfallVeil = new Mesh(
    buildWaterfallCurtainGeometry(17.4, 23.2, 1.35, 3.1, 0.22),
    new BasicMaterial({
      vertexColors: !wfVeilTex,
      color: wfVeilTex ? 0xaecdf0 : 0xffffff,
      map: wfVeilTex,
      side: 'double',
      transparent: true,
      opacity: wfVeilTex ? 0.44 : 0.32,
      depthWrite: false,
      fog: true,
    })
  );
  waterfallVeil.name = 'Velo Cascada';
  if (wfVeilTex) {
    waterfallVeil.userData.physics = [
      {
        type: 'fluid',
        enabled: true,
        role: 'flow',
        scrollOnly: true,
        scrollSpeed: 6.2,
      },
    ];
  }

  const fmTex = pbr?.foamTex || null;
  const foamPool = new Mesh(
    fmTex ? new PlaneGeometry(46, 34) : buildFoamPoolGeometry(),
    new BasicMaterial({
      vertexColors: !fmTex,
      color: fmTex ? 0xd6e8fc : 0xffffff,
      map: fmTex,
      transparent: true,
      opacity: fmTex ? 0.68 : 0.48,
      depthWrite: false,
      fog: true,
    })
  );
  foamPool.name = 'Espuma Cascada';
  if (fmTex) {
    foamPool.rotation.x = -Math.PI / 2;
    foamPool.position.set(0, PRELUDE_RIVER_Y + 0.14, 314.5);
  }

  // Boiling crest foam strip where the upper mirror river breaks over the granite lip
  const crestFoam = fmTex
    ? new Mesh(
        new PlaneGeometry(22, 7.5),
        new BasicMaterial({
          color: 0xe6f3ff,
          map: fmTex,
          transparent: true,
          opacity: 0.72,
          depthWrite: false,
          fog: true,
        })
      )
    : null;
  if (crestFoam) {
    crestFoam.name = 'Espuma Cresta';
    crestFoam.rotation.x = -Math.PI / 2;
    crestFoam.position.set(0, 0.12, 289.2);
    crestFoam.pickable = false;
  }

  // GPU-scrolling upper river current ribbon accelerating from z=191 straight into the cliff lip (z=289)
  const rcTex = pbr?.riverCurrentTex || null;
  if (rcTex) {
    rcTex.repeat.set(1, 2.2);
    rcTex.offset.y = 0;
  }
  const upperRiverRibbon = rcTex
    ? new Mesh(
        new PlaneGeometry(20, 98),
        new BasicMaterial({
          color: 0xcbe4ff,
          map: rcTex,
          transparent: true,
          opacity: 0.56,
          depthWrite: false,
          fog: true,
        })
      )
    : null;
  if (upperRiverRibbon) {
    upperRiverRibbon.name = 'Corriente Superior';
    upperRiverRibbon.rotation.x = -Math.PI / 2;
    upperRiverRibbon.position.set(0, 0.08, 240);
    upperRiverRibbon.pickable = false;
    upperRiverRibbon.userData.physics = [
      {
        type: 'fluid',
        enabled: true,
        role: 'flow',
        scrollOnly: true,
        // Negative scrollSpeed advances PlaneGeometry UV from upstream (-Z, v=1) toward crest (+Z, v=0)
        scrollSpeed: -4.2,
      },
    ];
  }

  // Physics nodes connecting the upper river (z = 210..289) straight over the waterfall crest
  const upperRiverFlow = new Object3D();
  upperRiverFlow.name = 'Río Superior (Flujo)';
  upperRiverFlow.position.set(0, 0.12, 238);
  upperRiverFlow.userData.physics = [
    {
      type: 'fluid',
      enabled: true,
      role: 'flow',
      viscosity: 0.05,
      flowSpeed: 8.5,
      foam: 0.55,
      upperChannel: true,
      dropOffZ: 289.2,
      surfaceY: 0.08,
      dropSize: 0.62,
      spawnWidth: 11.5,
      spawnDepth: 34,
      spawnY: 0.16,
      initVx: 0,
      initVy: 0,
      initVz: 11.5,
      splashY: PRELUDE_RIVER_Y,
      maxLife: 6.2,
      maxDroplets: 120,
    },
  ];

  const riverWind = new Object3D();
  riverWind.name = 'Corriente Río';
  riverWind.position.set(0, 0.5, 250);
  // Rotate -90° on Y so local +X wind pushes water along +Z toward the waterfall crest
  riverWind.rotation.y = -Math.PI / 2;
  riverWind.userData.physics = [
    { type: 'force', enabled: true, kind: 'wind', strength: 4.5, radius: 46 },
  ];

  const fluidDomain = new Object3D();
  fluidDomain.name = 'Dominio Cascada';
  fluidDomain.position.set(0, -7, 272);
  fluidDomain.scale.set(48, 34, 140);
  fluidDomain.userData.physics = [
    { type: 'fluid', enabled: true, role: 'domain', viscosity: 0.04, flowSpeed: 8, foam: 0.6 },
  ];

  folder.add(waterfallMain, waterfallVeil, foamPool, upperRiverFlow, riverWind, fluidDomain);
  if (crestFoam) folder.add(crestFoam);
  if (upperRiverRibbon) folder.add(upperRiverRibbon);

  // Soft feathered mist wisps at plunge pool & crest — ONLY rendered when mistTex exists (no solid squares!)
  if (pbr?.mistTex) {
    const mistMat = new BasicMaterial({
      color: 0xffffff,
      map: pbr.mistTex,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      side: 'double',
      fog: true,
    });
    const mistSpecs = [
      { name: 'Neblina Cascada', pos: [-4, PRELUDE_RIVER_Y + 5.8, 321], w: 48, h: 16 },
      { name: 'Neblina Cascada Alta', pos: [3, -4.5, 313], w: 44, h: 15 },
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
  }

  // 4) Lush sculpted pines + cohesive alpine boulders flanking river & waterfall plunge pool
  const rng = mulberry32(20260444);
  const fPos = [], fNorm = [], fCol = [];
  const tPos = [], tNorm = [], tCol = [];
  const rPos = [], rNorm = [], rCol = [];

  let treesPlaced = 0;
  let tries = 0;
  while (treesPlaced < 230 && tries < 2600) {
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

  // Framing waterfall rocks matching Act II slate-blue alpine granite
  for (const [bx, bz, s] of [
    [-10.5, 291, 4.4], [10.8, 291, 4.8], [-13.5, 304, 5.2], [13.8, 304, 5.0],
    [-14.2, 316, 4.5], [14.6, 317, 4.6], [-18.5, 322, 3.8], [18.8, 321, 3.9],
  ]) {
    const by = samplePreludeTerrainHeight(bx, bz, sampleCoreHeight);
    pushOutBoulder(rPos, rNorm, rCol, bx, by + s * 0.2, bz, s * 1.1, s * 0.85, s, rng() * Math.PI * 2, rng, [0.14, 0.17, 0.21]);
  }
  for (let i = 0; i < 65; i++) {
    const z = 320 + rng() * 195;
    const side = rng() > 0.5 ? 1 : -1;
    const x = samplePreludeRiverCenterX(z) + side * (11.5 + rng() * 24);
    const y = samplePreludeTerrainHeight(x, z, sampleCoreHeight);
    if (y < PRELUDE_RIVER_Y - 0.5) continue;
    const s = 0.95 + rng() * 2.4;
    pushOutBoulder(rPos, rNorm, rCol, x, y + s * 0.1, z, s * 1.15, s * 0.65, s, rng() * Math.PI * 2, rng, [0.14, 0.17, 0.21]);
  }

  // Handcrafted dark-timber arched footbridge with twin posts & rails crossing at z = 425
  const brZ = 425;
  const brX = samplePreludeRiverCenterX(brZ);
  const brY = PRELUDE_RIVER_Y + 4.4;
  for (let i = -8; i <= 8; i++) {
    const px = brX + i * 1.75;
    const archY = brY + Math.cos((i / 8) * Math.PI * 0.5) * 1.8;
    pushOutBoulder(rPos, rNorm, rCol, px, archY, brZ, 0.9, 0.18, 1.9, 0, rng, [0.16, 0.105, 0.072]);
    if (i % 4 === 0) {
      for (const sideZ of [-1.75, 1.75]) {
        pushOutBoulder(rPos, rNorm, rCol, px, archY + 0.95, brZ + sideZ, 0.18, 1.05, 0.18, 0, rng, [0.13, 0.088, 0.06]);
      }
    }
    if (i < 8) {
      const nPx = brX + (i + 1) * 1.75;
      const nArchY = brY + Math.cos(((i + 1) / 8) * Math.PI * 0.5) * 1.8;
      const mx = (px + nPx) * 0.5;
      const my = (archY + nArchY) * 0.5 + 1.55;
      for (const sideZ of [-1.75, 1.75]) {
        pushOutBoulder(rPos, rNorm, rCol, mx, my, brZ + sideZ, 0.98, 0.12, 0.12, 0, rng, [0.15, 0.1, 0.068]);
      }
    }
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

  // 5) Subtle moonlit atmosphere illumination matching Act II contrast (not over-lit cyan)
  const fallGlow = new PointLight(0x6ea8eb, 34, 110, 1.25);
  fallGlow.name = 'Brillo Cascada';
  fallGlow.position.set(0, -6.5, 326);

  const riverGlow = new PointLight(0x5c8fd6, 26, 145, 1.25);
  riverGlow.name = 'Luz Río';
  riverGlow.position.set(4, -4, 412);

  folder.add(pFoliage.group, pTrunks.group, rocksMesh, fallGlow, riverGlow);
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
      text: 'Audacity la mejoró',
      size: 2.55,
      depth: 0.66,
      color: 0xe6f1ff,
      emissive: 0x264b84,
      pos: new Vec3(7, -10.6, 392),
      lookFrom: new Vec3(-4, -11.2, 444),
      start: 6.0, peakIn: 7.2, fadeOutStart: 9.2, end: 10.4, rise: 1.8, minScale: 0.9,
    },
    {
      text: 'Hice cambios',
      size: 2.75,
      depth: 0.72,
      color: 0xeef5ff,
      emissive: 0x2a528f,
      pos: new Vec3(12, -10.0, 362),
      lookFrom: new Vec3(8, -10.8, 404),
      start: 11.2, peakIn: 12.2, fadeOutStart: 13.9, end: 15.0, rise: 1.8, minScale: 0.9,
    },
    {
      text: 'Hice arreglos',
      size: 2.75,
      depth: 0.72,
      color: 0xeef5ff,
      emissive: 0x2a528f,
      pos: new Vec3(6, -9.0, 342),
      lookFrom: new Vec3(12, -10.4, 376),
      start: 15.8, peakIn: 16.8, fadeOutStart: 18.5, end: 19.6, rise: 1.8, minScale: 0.9,
    },
    {
      text: 'Pero esto... Es otra cosa',
      size: 2.7,
      depth: 0.75,
      color: 0xf2f8ff,
      emissive: 0x2d5898,
      pos: new Vec3(-1.5, -3.5, 326),
      lookFrom: new Vec3(1, -8.2, 350),
      start: 20.6, peakIn: 22.0, fadeOutStart: 24.5, end: 25.8, rise: 2.0, minScale: 0.92,
    },
  ];
}
