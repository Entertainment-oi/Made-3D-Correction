import {
  Mesh,
  Object3D,
  Geometry,
  StandardMaterial,
  BasicMaterial,
  PointLight,
} from '../../../made3d.module.js';

function mulberry32(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeBuilder() {
  const pos = [];
  const norm = [];
  const col = [];

  const pushTri = (ax, ay, az, bx, by, bz, cx, cy, cz, r, g, b, r2 = r, g2 = g, b2 = b, r3 = r, g3 = g, b3 = b) => {
    const abx = bx - ax, aby = by - ay, abz = bz - az;
    const acx = cx - ax, acy = cy - ay, acz = cz - az;
    let nx = aby * acz - abz * acy;
    let ny = abz * acx - abx * acz;
    let nz = abx * acy - aby * acx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    pos.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    norm.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    col.push(r, g, b, r2, g2, b2, r3, g3, b3);
  };

  const pushQuad = (a, b, c, d, r, g, bl) => {
    pushTri(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], r, g, bl);
    pushTri(a[0], a[1], a[2], c[0], c[1], c[2], d[0], d[1], d[2], r, g, bl);
  };

  const makeXform = (ox, oy, oz, yaw = 0) => {
    const cs = Math.cos(yaw);
    const sn = Math.sin(yaw);
    return (x, y, z) => [ox + x * cs + z * sn, oy + y, oz - x * sn + z * cs];
  };

  const pushBox = (xf, cx, cy, cz, sx, sy, sz, r, g, b, shade = 0.86) => {
    const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
    const p000 = xf(cx - hx, cy - hy, cz - hz);
    const p100 = xf(cx + hx, cy - hy, cz - hz);
    const p110 = xf(cx + hx, cy + hy, cz - hz);
    const p010 = xf(cx - hx, cy + hy, cz - hz);
    const p001 = xf(cx - hx, cy - hy, cz + hz);
    const p101 = xf(cx + hx, cy - hy, cz + hz);
    const p111 = xf(cx + hx, cy + hy, cz + hz);
    const p011 = xf(cx - hx, cy + hy, cz + hz);
    // +Z front
    pushQuad(p001, p101, p111, p011, r, g, b);
    // -Z back
    pushQuad(p100, p000, p010, p110, r * shade, g * shade, b * shade);
    // +X right
    pushQuad(p101, p100, p110, p111, r * 0.94, g * 0.94, b * 0.94);
    // -X left
    pushQuad(p000, p001, p011, p010, r * 0.9, g * 0.9, b * 0.9);
    // +Y top
    pushQuad(p011, p111, p110, p010, Math.min(1, r * 1.08), Math.min(1, g * 1.08), Math.min(1, b * 1.08));
    // -Y bottom
    pushQuad(p000, p100, p101, p001, r * 0.65, g * 0.65, b * 0.65);
  };

  const pushCylinder = (xf, cx, y0, cz, rBot, rTop, h, sides, r, g, b, rTopCol = r, gTopCol = g, bTopCol = b, capTop = true) => {
    const y1 = y0 + h;
    for (let i = 0; i < sides; i++) {
      const a0 = (i / sides) * Math.PI * 2;
      const a1 = ((i + 1) / sides) * Math.PI * 2;
      const c0 = Math.cos(a0), s0 = Math.sin(a0);
      const c1 = Math.cos(a1), s1 = Math.sin(a1);
      const b0 = xf(cx + c0 * rBot, y0, cz + s0 * rBot);
      const b1 = xf(cx + c1 * rBot, y0, cz + s1 * rBot);
      const t0 = xf(cx + c0 * rTop, y1, cz + s0 * rTop);
      const t1 = xf(cx + c1 * rTop, y1, cz + s1 * rTop);
      const sh = 0.85 + 0.18 * (i % 2);
      pushTri(
        t0[0], t0[1], t0[2], b1[0], b1[1], b1[2], b0[0], b0[1], b0[2],
        rTopCol * sh, gTopCol * sh, bTopCol * sh, r * sh, g * sh, b * sh, r * sh, g * sh, b * sh
      );
      pushTri(
        t0[0], t0[1], t0[2], t1[0], t1[1], t1[2], b1[0], b1[1], b1[2],
        rTopCol * sh, gTopCol * sh, bTopCol * sh, rTopCol * sh, gTopCol * sh, bTopCol * sh, r * sh, g * sh, b * sh
      );
      if (capTop && rTop > 1e-4) {
        const tc = xf(cx, y1, cz);
        pushTri(
          tc[0], tc[1], tc[2], t1[0], t1[1], t1[2], t0[0], t0[1], t0[2],
          rTopCol, gTopCol, bTopCol
        );
      }
    }
  };

  const pushBoulder = (ox, oy, oz, rx, ry, rz, yaw, rng, r, g, b, snowCap = 0) => {
    const xf = makeXform(ox, oy, oz, yaw);
    const sides = 7;
    const rings = [];
    const ringDefs = [
      { y: -ry * 0.45, rad: 0.72 },
      { y: ry * 0.1, rad: 1.0 },
      { y: ry * 0.62, rad: 0.64 },
    ];
    for (let ri = 0; ri < ringDefs.length; ri++) {
      const def = ringDefs[ri];
      const pts = [];
      for (let s = 0; s < sides; s++) {
        const a = (s / sides) * Math.PI * 2 + (rng() - 0.5) * 0.25;
        const j = 0.78 + rng() * 0.42;
        pts.push(xf(Math.cos(a) * rx * def.rad * j, def.y + (rng() - 0.5) * ry * 0.18, Math.sin(a) * rz * def.rad * j));
      }
      rings.push(pts);
    }
    const top = xf((rng() - 0.5) * rx * 0.2, ry * (0.9 + rng() * 0.2), (rng() - 0.5) * rz * 0.2);
    const bot = xf(0, -ry * 0.72, 0);
    const sr = 0.72, sg = 0.78, sb = 0.9;
    const pushOutTri = (a, b, c, r1, g1, b1, r2 = r1, g2 = g1, b2 = b1, r3 = r1, g3 = g1, b3 = b1) => {
      const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2];
      const acx = c[0] - a[0], acy = c[1] - a[1], acz = c[2] - a[2];
      const nx = aby * acz - abz * acy;
      const ny = abz * acx - abx * acz;
      const nz = abx * acy - aby * acx;
      const mx = (a[0] + b[0] + c[0]) / 3 - ox;
      const my = (a[1] + b[1] + c[1]) / 3 - oy;
      const mz = (a[2] + b[2] + c[2]) / 3 - oz;
      if (nx * mx + ny * my + nz * mz < 0) {
        pushTri(a[0], a[1], a[2], c[0], c[1], c[2], b[0], b[1], b[2], r1, g1, b1, r3, g3, b3, r2, g2, b2);
      } else {
        pushTri(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], r1, g1, b1, r2, g2, b2, r3, g3, b3);
      }
    };
    const pushOutQuad = (a, b, c, d, rr, gg, bb) => {
      pushOutTri(a, b, c, rr, gg, bb);
      pushOutTri(a, c, d, rr, gg, bb);
    };
    for (let s = 0; s < sides; s++) {
      const n = (s + 1) % sides;
      const sh = 0.8 + rng() * 0.34;
      const rr = r * sh, gg = g * sh, bb = b * sh;
      pushOutTri(bot, rings[0][s], rings[0][n], rr * 0.7, gg * 0.7, bb * 0.7);
      pushOutQuad(rings[0][s], rings[1][s], rings[1][n], rings[0][n], rr * 0.92, gg * 0.92, bb * 0.92);
      pushOutQuad(rings[1][s], rings[2][s], rings[2][n], rings[1][n],
        rr + (sr - rr) * snowCap * 0.45,
        gg + (sg - gg) * snowCap * 0.45,
        bb + (sb - bb) * snowCap * 0.45
      );
      pushOutTri(top, rings[2][n], rings[2][s],
        rr + (sr - rr) * snowCap,
        gg + (sg - gg) * snowCap,
        bb + (sb - bb) * snowCap
      );
    }
  };

  const toGeometry = () => {
    const geo = new Geometry();
    geo.setAttribute('position', new Float32Array(pos), 3);
    geo.setAttribute('normal', new Float32Array(norm), 3);
    geo.setAttribute('color', new Float32Array(col), 3);
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    return geo;
  };

  const hasData = () => pos.length > 0;

  return { pushTri, pushQuad, makeXform, pushBox, pushCylinder, pushBoulder, toGeometry, hasData };
}

function makeFolder(name) {
  const f = new Object3D();
  f.name = name;
  f.isFolder = true;
  f.selectChildrenAsGroup = false;
  return f;
}

function findValidSpot(cx, cz, radius, sampleH, minDistFn, minY, maxY, step = 6) {
  let best = null;
  for (let dz = -radius; dz <= radius; dz += step) {
    for (let dx = -radius; dx <= radius; dx += step) {
      const x = cx + dx;
      const z = cz + dz;
      const y = sampleH(x, z);
      if (y < minY || y > maxY) continue;
      if (minDistFn && minDistFn(x, z) < 28) continue;
      // Prefer flatter spots close to the target center
      const slope =
        Math.abs(sampleH(x + 3, z) - sampleH(x - 3, z)) +
        Math.abs(sampleH(x, z + 3) - sampleH(x, z - 3));
      const score = Math.hypot(dx, dz) * 0.25 + slope * 1.8;
      if (!best || score < best.score) {
        best = { x, y, z, score };
      }
    }
  }
  return best;
}

function findNearestShore(ox, oz, sampleH, minDistFn) {
  let best = null;
  for (let r = 8; r <= 68; r += 4) {
    const steps = Math.max(16, Math.floor(r * 0.9));
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const x = ox + Math.cos(a) * r;
      const z = oz + Math.sin(a) * r;
      const y = sampleH(x, z);
      if (y >= -0.35 && y <= 0.45) {
        // Confirm water lies right ahead along the outward normal
        const h1 = sampleH(x + 6, z) - sampleH(x - 6, z);
        const h2 = sampleH(x, z + 6) - sampleH(x, z - 6);
        const gl = Math.hypot(h1, h2) || 1;
        const wx = -h1 / gl;
        const wz = -h2 / gl;
        const deepY = sampleH(x + wx * 10, z + wz * 10);
        if (deepY < -0.55) {
          if (minDistFn && minDistFn(x + wx * 10, z + wz * 10) < 22) continue;
          const dist = Math.hypot(x - ox, z - oz);
          if (!best || dist < best.dist) {
            best = { x, z, dirX: wx, dirZ: wz, yaw: Math.atan2(wx, wz), dist };
          }
        }
      }
    }
    if (best) return best;
  }
  return null;
}

/**
 * Builds rich hidden alpine landmarks & shoreline details tucked outside the
 * cinematic camera corridor so explorers are rewarded with a detailed world.
 */
export function buildCinematicHiddenDetails({
  sampleHeight,
  minDistToCorridor,
  clearZones = [],
}) {
  const rng = mulberry32(20260777);
  const folder = makeFolder('Detalles Ocultos');
  const solid = makeBuilder();
  const warmGlow = makeBuilder();
  const runeGlow = makeBuilder();
  const extraLights = [];

  // ------------------------------------------------------------
  // 1) Cabaña del Guardabosques + Muelle + Bote (behind Monolith A)
  // ------------------------------------------------------------
  const cabinSpot =
    findValidSpot(-68, 96, 26, sampleHeight, minDistToCorridor, 2.2, 13.5, 5) ||
    { x: -68, y: Math.max(2.5, sampleHeight(-68, 96)), z: 96 };
  {
    const cx = cabinSpot.x, cy = cabinSpot.y, cz = cabinSpot.z;
    const yaw = 0.72;
    const xf = solid.makeXform(cx, cy, cz, yaw);
    const xfGlow = warmGlow.makeXform(cx, cy, cz, yaw);

    // Deep stone plinth so cabin never floats on alpine slopes
    solid.pushBox(xf, 0, -2.0, 0.2, 7.6, 4.6, 7.8, 0.24, 0.26, 0.3, 0.78);
    // Wooden cabin body (stacked timber walls)
    for (let i = 0; i < 6; i++) {
      const sh = i % 2 === 0 ? 1.0 : 0.88;
      solid.pushBox(xf, 0, 0.52 + i * 0.48, -0.35, 6.2, 0.46, 5.2, 0.28 * sh, 0.17 * sh, 0.1 * sh);
    }
    // Corner log ends
    for (const sx of [-3.15, 3.15]) {
      for (const sz of [-2.95, 2.25]) {
        solid.pushBox(xf, sx, 1.85, sz, 0.46, 2.9, 0.46, 0.22, 0.13, 0.08);
      }
    }
    // Porch deck & steps
    solid.pushBox(xf, 0, 0.32, 3.15, 6.4, 0.28, 2.0, 0.26, 0.16, 0.1);
    solid.pushBox(xf, 0, 0.05, 4.35, 2.4, 0.24, 0.65, 0.22, 0.14, 0.09);
    // Porch support posts & railings
    for (const px of [-2.9, -1.25, 1.25, 2.9]) {
      solid.pushBox(xf, px, 1.65, 3.95, 0.2, 2.55, 0.2, 0.2, 0.12, 0.075);
    }
    solid.pushBox(xf, -2.08, 1.05, 3.95, 1.65, 0.14, 0.14, 0.24, 0.15, 0.09);
    solid.pushBox(xf, 2.08, 1.05, 3.95, 1.65, 0.14, 0.14, 0.24, 0.15, 0.09);
    // Front door
    solid.pushBox(xf, 0, 1.38, 2.27, 1.15, 2.05, 0.12, 0.16, 0.095, 0.058);

    // Gable roof slopes + snow blanket
    const rf = {
      lEave: xf(-3.75, 2.95, -3.55),
      lFront: xf(-3.75, 2.95, 4.35),
      rEave: xf(3.75, 2.95, -3.55),
      rFront: xf(3.75, 2.95, 4.35),
      ridgeB: xf(0, 5.45, -3.55),
      ridgeF: xf(0, 5.45, 4.35),
    };
    const rfs = {
      lEave: xf(-3.82, 3.22, -3.6),
      lFront: xf(-3.82, 3.22, 4.4),
      rEave: xf(3.82, 3.22, -3.6),
      rFront: xf(3.82, 3.22, 4.4),
      ridgeB: xf(0, 5.75, -3.6),
      ridgeF: xf(0, 5.75, 4.4),
    };
    // Timber underside / gables
    solid.pushTri(rf.lFront[0], rf.lFront[1], rf.lFront[2], rf.rFront[0], rf.rFront[1], rf.rFront[2], rf.ridgeF[0], rf.ridgeF[1], rf.ridgeF[2], 0.22, 0.135, 0.08);
    solid.pushTri(rf.rEave[0], rf.rEave[1], rf.rEave[2], rf.lEave[0], rf.lEave[1], rf.lEave[2], rf.ridgeB[0], rf.ridgeB[1], rf.ridgeB[2], 0.18, 0.11, 0.068);
    solid.pushQuad(rf.lEave, rf.lFront, rf.ridgeF, rf.ridgeB, 0.2, 0.14, 0.1);
    solid.pushQuad(rf.rFront, rf.rEave, rf.ridgeB, rf.ridgeF, 0.18, 0.13, 0.095);
    // Snow blanket atop roof
    solid.pushQuad(rfs.lEave, rfs.lFront, rfs.ridgeF, rfs.ridgeB, 0.78, 0.84, 0.94);
    solid.pushQuad(rfs.rFront, rfs.rEave, rfs.ridgeB, rfs.ridgeF, 0.72, 0.78, 0.89);
    // Ridge beam
    solid.pushBox(xf, 0, 5.6, 0.4, 0.34, 0.28, 8.2, 0.18, 0.11, 0.065);
    // Stone chimney + snow rim
    solid.pushBox(xf, -2.0, 4.45, -1.55, 1.18, 4.1, 1.18, 0.27, 0.29, 0.33);
    solid.pushBox(xf, -2.0, 6.55, -1.55, 1.4, 0.26, 1.4, 0.74, 0.8, 0.9);
    // Stacked firewood pile on right wall
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 3 - (row === 2 ? 1 : 0); col++) {
        solid.pushCylinder(xf, 3.65, 0.4 + row * 0.28, -1.4 + col * 0.32 + row * 0.15, 0.13, 0.13, 0.95, 6, 0.24, 0.145, 0.085);
      }
    }
    // Glowing amber windows + porch lantern
    warmGlow.pushBox(xfGlow, -1.8, 1.82, 2.28, 1.15, 1.05, 0.1, 1.0, 0.78, 0.42);
    warmGlow.pushBox(xfGlow, 1.8, 1.82, 2.28, 1.15, 1.05, 0.1, 1.0, 0.78, 0.42);
    warmGlow.pushBox(xfGlow, 3.16, 1.85, -0.35, 0.1, 1.0, 1.15, 1.0, 0.76, 0.4);
    warmGlow.pushBox(xfGlow, -3.16, 1.85, -0.35, 0.1, 1.0, 1.15, 1.0, 0.76, 0.4);
    warmGlow.pushBox(xfGlow, 0, 2.65, 3.85, 0.34, 0.48, 0.34, 1.0, 0.86, 0.56);

    const lanternWorld = xf(0, 2.9, 4.6);
    const cabinLight = new PointLight(0xffac59, 34, 52, 1.45);
    cabinLight.name = 'Luz Cabaña';
    cabinLight.position.set(lanternWorld[0], lanternWorld[1], lanternWorld[2]);
    extraLights.push(cabinLight);

    // Nearby wooden dock + moored rowboat
    const shore = findNearestShore(cx, cz, sampleHeight, minDistToCorridor);
    if (shore) {
      const df = solid.makeXform(shore.x, 0, shore.z, shore.yaw);
      // Deck planks extending 12 units out over the lake
      for (let i = 0; i < 16; i++) {
        const z = -1.2 + i * 0.82;
        const sh = i % 2 === 0 ? 1.0 : 0.88;
        solid.pushBox(df, 0, 0.52, z, 2.6, 0.14, 0.72, 0.25 * sh, 0.165 * sh, 0.105 * sh);
      }
      // Deep timber pilings reaching below lakebed (including shore abutment at pz = -1.0)
      for (const px of [-1.08, 1.08]) {
        for (const pz of [-1.0, 0.5, 4.2, 8.0, 11.2]) {
          solid.pushCylinder(df, px, -3.4, pz, 0.18, 0.15, 4.75, 6, 0.18, 0.12, 0.08);
        }
      }
      // Mooring lantern post at end of dock
      const dfGlow = warmGlow.makeXform(shore.x, 0, shore.z, shore.yaw);
      solid.pushBox(df, 1.12, 1.45, 11.2, 0.18, 1.9, 0.18, 0.19, 0.125, 0.08);
      warmGlow.pushBox(dfGlow, 1.12, 2.35, 11.2, 0.28, 0.36, 0.28, 1.0, 0.82, 0.48);

      // Moored wooden rowboat gently floating beside the pier
      const bf = solid.makeXform(shore.x + shore.dirX * 8.6 - shore.dirZ * 2.8, 0.06, shore.z + shore.dirZ * 8.6 + shore.dirX * 2.8, shore.yaw + 0.35);
      solid.pushBox(bf, 0, 0.08, 0, 1.38, 0.16, 3.6, 0.24, 0.14, 0.08);
      solid.pushBox(bf, -0.72, 0.32, 0, 0.14, 0.52, 3.4, 0.31, 0.18, 0.1);
      solid.pushBox(bf, 0.72, 0.32, 0, 0.14, 0.52, 3.4, 0.29, 0.17, 0.095);
      solid.pushBox(bf, 0, 0.32, -1.72, 1.48, 0.52, 0.16, 0.26, 0.15, 0.09);
      solid.pushBox(bf, 0, 0.32, 1.72, 1.12, 0.5, 0.18, 0.26, 0.15, 0.09);
      // Benches + oars inside boat
      solid.pushBox(bf, 0, 0.38, -0.55, 1.32, 0.1, 0.38, 0.36, 0.22, 0.12);
      solid.pushBox(bf, 0, 0.38, 0.65, 1.32, 0.1, 0.38, 0.36, 0.22, 0.12);
      solid.pushBox(bf, -0.34, 0.52, 0.2, 0.1, 0.08, 2.35, 0.44, 0.3, 0.18);
    }
  }

  // ------------------------------------------------------------
  // 2) Campamento de Exploradores + Fogata (behind Monolith B)
  // ------------------------------------------------------------
  const campSpot =
    findValidSpot(68, -12, 26, sampleHeight, minDistToCorridor, 2.0, 14.5, 5) ||
    { x: 68, y: Math.max(2.5, sampleHeight(68, -12)), z: -12 };
  {
    const cx = campSpot.x, cy = campSpot.y, cz = campSpot.z;
    const xf = solid.makeXform(cx, cy, cz, -0.55);
    const xfGlow = warmGlow.makeXform(cx, cy, cz, -0.55);

    // Stone base pad slightly sunken so props sit firmly on slope
    solid.pushCylinder(xf, 0, -2.5, 0, 6.2, 5.8, 2.75, 9, 0.12, 0.16, 0.14);

    // Stone campfire ring
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const sx = Math.cos(a) * 1.15;
      const sz = Math.sin(a) * 1.15;
      solid.pushBox(xf, sx, 0.38, sz, 0.48, 0.36, 0.42, 0.28, 0.3, 0.34);
    }
    // Crossed firewood logs
    solid.pushBox(xf, 0, 0.36, 0, 1.5, 0.18, 0.2, 0.14, 0.085, 0.055);
    solid.pushBox(xf, 0, 0.44, 0, 0.2, 0.18, 1.5, 0.14, 0.085, 0.055);
    // Warm glowing flame stack
    warmGlow.pushCylinder(xfGlow, 0, 0.42, 0, 0.56, 0.04, 1.15, 6, 1.0, 0.46, 0.12, 1.0, 0.92, 0.45, false);
    warmGlow.pushCylinder(xfGlow, 0.14, 0.44, -0.08, 0.34, 0.02, 0.85, 5, 1.0, 0.72, 0.2, 1.0, 0.96, 0.65, false);

    // A-frame canvas explorer tent beside the fire (grounded on a local stone/timber pad)
    const tx = cx - 3.6;
    const tz = cz - 2.6;
    const ty = Math.min(cy, sampleHeight(tx, tz)) + 0.12;
    const tf = solid.makeXform(tx, ty, tz, 0.82);
    solid.pushBox(tf, 0, -1.05, 0, 3.4, 2.2, 4.2, 0.18, 0.2, 0.24, 0.82);
    const tl0 = tf(-1.45, 0, -1.9), tl1 = tf(-1.45, 0, 1.9);
    const tr0 = tf(1.45, 0, -1.9), tr1 = tf(1.45, 0, 1.9);
    const tp0 = tf(0, 2.25, -1.9), tp1 = tf(0, 2.25, 1.9);
    solid.pushQuad(tl0, tl1, tp1, tp0, 0.68, 0.58, 0.42);
    solid.pushQuad(tr1, tr0, tp0, tp1, 0.58, 0.49, 0.36);
    solid.pushTri(tl1[0], tl1[1], tl1[2], tr1[0], tr1[1], tr1[2], tp1[0], tp1[1], tp1[2], 0.16, 0.12, 0.09);
    solid.pushTri(tr0[0], tr0[1], tr0[2], tl0[0], tl0[1], tl0[2], tp0[0], tp0[1], tp0[2], 0.52, 0.44, 0.32);
    solid.pushBox(tf, 0, 1.15, 1.98, 0.14, 2.35, 0.14, 0.22, 0.14, 0.08);
    solid.pushBox(tf, 0, 1.15, -1.98, 0.14, 2.35, 0.14, 0.22, 0.14, 0.08);

    // Three split-log benches around the fire with grounded stump supports
    for (const [bx, bz, byaw] of [[0, 2.6, 0], [2.4, -1.35, 2.09], [-2.2, 1.4, -1.9]]) {
      const benchX = cx + bx, benchZ = cz + bz;
      const benchY = cy + 0.18;
      const bf = solid.makeXform(benchX, benchY, benchZ, byaw);
      solid.pushBox(bf, 0, 0.32, 0, 1.85, 0.28, 0.48, 0.24, 0.145, 0.09);
      solid.pushCylinder(bf, -0.68, -1.25, 0, 0.18, 0.16, 1.5, 6, 0.17, 0.105, 0.068);
      solid.pushCylinder(bf, 0.68, -1.25, 0, 0.18, 0.16, 1.5, 6, 0.17, 0.105, 0.068);
    }
    // Standing trail signpost sunk into stone pad
    solid.pushBox(xf, 3.8, 0.85, 2.0, 0.22, 4.7, 0.22, 0.2, 0.125, 0.075);
    solid.pushBox(xf, 4.35, 2.7, 2.0, 1.25, 0.34, 0.1, 0.32, 0.21, 0.13);
    solid.pushBox(xf, 3.35, 2.25, 2.0, 1.1, 0.32, 0.1, 0.29, 0.19, 0.12);

    const campLight = new PointLight(0xff8432, 38, 60, 1.45);
    campLight.name = 'Luz Fogata';
    campLight.position.set(cx, cy + 1.55, cz);
    extraLights.push(campLight);
  }

  // ------------------------------------------------------------
  // 3) Mirador Alpino / Torre de Observación (high eastern ridge)
  // ------------------------------------------------------------
  const towerSpot =
    findValidSpot(112, -138, 30, sampleHeight, minDistToCorridor, 14.0, 36.0, 6) ||
    { x: 112, y: Math.max(14.0, sampleHeight(112, -138)), z: -138 };
  {
    const tx = towerSpot.x, ty = towerSpot.y, tz = towerSpot.z;
    const tf = solid.makeXform(tx, ty, tz, -0.88);
    const tfGlow = warmGlow.makeXform(tx, ty, tz, -0.88);
    const deckY = 6.2;
    // Four deep stilt legs anchored far below the ridge so zero floating
    for (const px of [-2.2, 2.2]) {
      for (const pz of [-2.2, 2.2]) {
        solid.pushBox(tf, px, -0.8, pz, 0.42, deckY + 7.6, 0.42, 0.2, 0.13, 0.085);
      }
    }
    // Cross braces
    solid.pushBox(tf, 0, 2.4, 2.2, 4.4, 0.22, 0.22, 0.22, 0.14, 0.09);
    solid.pushBox(tf, 0, 2.4, -2.2, 4.4, 0.22, 0.22, 0.22, 0.14, 0.09);
    solid.pushBox(tf, 2.2, 4.2, 0, 0.22, 0.22, 4.4, 0.22, 0.14, 0.09);
    solid.pushBox(tf, -2.2, 4.2, 0, 0.22, 0.22, 4.4, 0.22, 0.14, 0.09);
    // Lookout deck & railings
    solid.pushBox(tf, 0, deckY, 0, 5.4, 0.34, 5.4, 0.26, 0.17, 0.1);
    for (const px of [-2.45, 2.45]) {
      for (const pz of [-2.45, 2.45]) {
        solid.pushBox(tf, px, deckY + 1.55, pz, 0.24, 2.85, 0.24, 0.2, 0.13, 0.085);
      }
    }
    solid.pushBox(tf, 0, deckY + 1.05, 2.45, 4.9, 0.16, 0.16, 0.25, 0.16, 0.1);
    solid.pushBox(tf, 0, deckY + 1.05, -2.45, 4.9, 0.16, 0.16, 0.25, 0.16, 0.1);
    solid.pushBox(tf, 2.45, deckY + 1.05, 0, 0.16, 0.16, 4.9, 0.25, 0.16, 0.1);
    solid.pushBox(tf, -2.45, deckY + 1.05, 0, 0.16, 0.16, 4.9, 0.25, 0.16, 0.1);
    // Snow-topped pyramid roof
    const rp0 = tf(-3.2, deckY + 2.9, -3.2);
    const rp1 = tf(3.2, deckY + 2.9, -3.2);
    const rp2 = tf(3.2, deckY + 2.9, 3.2);
    const rp3 = tf(-3.2, deckY + 2.9, 3.2);
    const peak = tf(0, deckY + 5.15, 0);
    solid.pushTri(rp1[0], rp1[1], rp1[2], rp0[0], rp0[1], rp0[2], peak[0], peak[1], peak[2], 0.72, 0.78, 0.89);
    solid.pushTri(rp2[0], rp2[1], rp2[2], rp1[0], rp1[1], rp1[2], peak[0], peak[1], peak[2], 0.76, 0.82, 0.92);
    solid.pushTri(rp3[0], rp3[1], rp3[2], rp2[0], rp2[1], rp2[2], peak[0], peak[1], peak[2], 0.7, 0.76, 0.87);
    solid.pushTri(rp0[0], rp0[1], rp0[2], rp3[0], rp3[1], rp3[2], peak[0], peak[1], peak[2], 0.68, 0.74, 0.85);
    // Hanging beacon lantern
    warmGlow.pushBox(tfGlow, 0, deckY + 2.1, 0, 0.75, 0.95, 0.75, 1.0, 0.88, 0.56);

    const towerLight = new PointLight(0xffcf78, 42, 74, 1.35);
    towerLight.name = 'Luz Mirador';
    towerLight.position.set(tx, ty + deckY + 2.0, tz);
    extraLights.push(towerLight);
  }

  // ------------------------------------------------------------
  // 4) Arco de Ruina Lunar + Cristal (hidden behind twin peaks)
  // ------------------------------------------------------------
  {
    const rx = 0, rz = -292;
    const ry = Math.max(0.4, sampleHeight(rx, rz));
    const rf = solid.makeXform(rx, ry, rz, 0);
    const rfRune = runeGlow.makeXform(rx, ry, rz, 0);

    // Stepped ancient granite plinth
    solid.pushCylinder(rf, 0, -4.0, 0, 10.5, 9.5, 4.6, 8, 0.2, 0.23, 0.29);
    solid.pushCylinder(rf, 0, 0.6, 0, 7.6, 7.2, 0.65, 8, 0.26, 0.3, 0.37);
    // Twin monolithic carved pillars
    for (const px of [-4.4, 4.4]) {
      solid.pushBox(rf, px, 4.6, 0, 1.85, 7.2, 1.85, 0.27, 0.31, 0.39);
      solid.pushBox(rf, px, 8.35, 0, 2.35, 0.65, 2.35, 0.34, 0.38, 0.46);
      solid.pushBox(rf, px, 8.85, 0, 2.05, 0.28, 2.05, 0.74, 0.81, 0.92);
    }
    // Segmented stone arch lintel over the pillars
    const archSegs = 7;
    for (let i = 0; i < archSegs; i++) {
      const a = ((i + 0.5) / archSegs) * Math.PI;
      const ax = Math.cos(a) * 4.4;
      const ay = 8.4 + Math.sin(a) * 3.8;
      solid.pushBox(rf, ax, ay, 0, 1.75, 1.25, 1.65, 0.29, 0.33, 0.41);
      if (Math.sin(a) > 0.55) {
        solid.pushBox(rf, ax, ay + 0.72, 0, 1.55, 0.24, 1.5, 0.75, 0.82, 0.94);
      }
    }
    // Standing weathered stones flanking the sanctuary
    solid.pushBox(rf, -8.5, 2.0, 2.2, 1.3, 4.4, 1.0, 0.22, 0.25, 0.31);
    solid.pushBox(rf, 8.6, 1.6, 1.8, 1.15, 3.6, 1.05, 0.22, 0.25, 0.31);
    // Hovering lunar crystal inside the arch
    runeGlow.pushCylinder(rfRune, 0, 4.6, 0, 0.02, 1.1, 1.85, 6, 0.45, 0.82, 1.0, 0.82, 0.95, 1.0, false);
    runeGlow.pushCylinder(rfRune, 0, 6.45, 0, 1.1, 0.02, 1.85, 6, 0.82, 0.95, 1.0, 0.52, 0.88, 1.0, false);

    const ruinLight = new PointLight(0x72caff, 46, 78, 1.32);
    ruinLight.name = 'Brillo Ruina';
    ruinLight.position.set(rx, ry + 6.4, rz);
    extraLights.push(ruinLight);
  }

  // ------------------------------------------------------------
  // 5) Santuario del Sendero Oeste + Farolillos (grounded stone arch & lantern cairns)
  // ------------------------------------------------------------
  const shrineSpot =
    findValidSpot(-98, -74, 30, sampleHeight, minDistToCorridor, 2.4, 18.0, 6) ||
    { x: -98, y: Math.max(2.6, sampleHeight(-98, -74)), z: -74 };
  {
    const sx = shrineSpot.x, sy = shrineSpot.y, sz = shrineSpot.z;
    const sf = solid.makeXform(sx, sy, sz, 0.64);
    const sfGlow = warmGlow.makeXform(sx, sy, sz, 0.64);
    // Deep stepped granite pad so the shrine never floats on alpine slopes
    solid.pushCylinder(sf, 0, -4.2, 0, 5.8, 5.2, 4.6, 8, 0.17, 0.2, 0.24);
    solid.pushCylinder(sf, 0, 0.4, 0, 4.0, 3.7, 0.45, 8, 0.23, 0.26, 0.32);
    // Twin mossy stone pillars + carved lintel beam
    for (const px of [-2.4, 2.4]) {
      solid.pushBox(sf, px, 2.6, 0, 1.0, 3.8, 1.0, 0.22, 0.25, 0.31);
      solid.pushBox(sf, px, 4.65, 0, 1.35, 0.42, 1.35, 0.28, 0.32, 0.38);
      // Warm stone lantern hanging beside each pillar
      warmGlow.pushBox(sfGlow, px * 0.72, 3.65, 0.48, 0.3, 0.4, 0.3, 1.0, 0.84, 0.5);
    }
    solid.pushBox(sf, 0, 5.15, 0, 6.8, 0.55, 1.3, 0.25, 0.28, 0.34);
    solid.pushBox(sf, 0, 5.58, 0, 7.2, 0.24, 1.45, 0.72, 0.79, 0.9);
    // Low mossy altar stone at the center with subtle warm offering candle
    solid.pushBox(sf, 0, 1.25, 0, 1.6, 0.9, 1.0, 0.21, 0.24, 0.29);
    warmGlow.pushBox(sfGlow, 0, 1.88, 0, 0.26, 0.36, 0.26, 1.0, 0.78, 0.42);
    // Guiding stone cairns along the approach trail toward the cabin & lake
    for (const [cxOff, czOff] of [[-4.8, 5.2], [4.2, 6.6], [1.4, 11.4]]) {
      const gx = sx + cxOff;
      const gz = sz + czOff;
      const gy = sampleHeight(gx, gz);
      const cf = solid.makeXform(gx, gy, gz, rng() * Math.PI);
      const cfGlow = warmGlow.makeXform(gx, gy, gz, 0);
      solid.pushBox(cf, 0, -0.5, 0, 0.95, 1.5, 0.92, 0.19, 0.22, 0.27);
      solid.pushBox(cf, 0, 0.48, 0, 0.65, 0.42, 0.62, 0.25, 0.28, 0.34);
      warmGlow.pushBox(cfGlow, 0, 0.88, 0, 0.2, 0.24, 0.2, 1.0, 0.82, 0.48);
    }
  }

  // ------------------------------------------------------------
  // 6) Shoreline boulders, mountain rock outcrops & mossy logs
  // ------------------------------------------------------------
  let placedRocks = 0;
  let attempts = 0;
  while (placedRocks < 150 && attempts < 2800) {
    attempts++;
    const x = -230 + rng() * 460;
    const z = -320 + rng() * 540;
    const y = sampleHeight(x, z);
    // Shoreline pebbles/boulders (-0.5..3.6) OR higher ridge crags (15..32)
    const isShore = y >= -0.45 && y <= 3.6;
    const isRidge = y >= 15.0 && y <= 33.0;
    if (!isShore && !isRidge) continue;
    if (minDistToCorridor(x, z) < 23) continue;
    let tooClose = false;
    for (let i = 0; i < clearZones.length; i++) {
      const cz = clearZones[i];
      if (cz && Math.hypot(x - cz.x, z - cz.z) < 30) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;
    const s = isShore ? 0.75 + rng() * 2.15 : 1.55 + rng() * 3.4;
    const snow = isRidge ? Math.min(0.85, (y - 16) * 0.06) : 0;
    solid.pushBoulder(
      x, y + s * 0.14, z,
      s * (0.85 + rng() * 0.45),
      s * (0.55 + rng() * 0.42),
      s * (0.85 + rng() * 0.45),
      rng() * Math.PI * 2,
      rng,
      isShore ? 0.17 : 0.2,
      isShore ? 0.2 : 0.23,
      isShore ? 0.24 : 0.29,
      snow
    );
    placedRocks++;
  }

  // Build final meshes (flat-shaded vertex-colored + two small glowing meshes)
  if (solid.hasData()) {
    const geo = solid.toGeometry();
    const mesh = new Mesh(
      geo,
      new StandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0.05, shininess: 18 })
    );
    mesh.name = 'Estructuras y Rocas';
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    folder.add(mesh);
  }
  if (warmGlow.hasData()) {
    const mesh = new Mesh(
      warmGlow.toGeometry(),
      new BasicMaterial({ vertexColors: true, fog: true })
    );
    mesh.name = 'Ventanas y Fogata';
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    folder.add(mesh);
  }
  if (runeGlow.hasData()) {
    const mesh = new Mesh(
      runeGlow.toGeometry(),
      new BasicMaterial({ vertexColors: true, fog: true })
    );
    mesh.name = 'Cristal Lunar';
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    folder.add(mesh);
  }
  for (const light of extraLights) {
    folder.add(light);
  }

  return folder;
}
