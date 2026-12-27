import {
  Object3D,
  Mesh,
  Geometry,
  StandardMaterial,
  BasicMaterial,
  Texture,
  BoxGeometry,
  CylinderGeometry,
  TorusGeometry,
  Vec3,
  Quat,
} from '../../../made3d.module.js';
import { AnimationClip } from '../../../src/modules/animation.js';
import { Bone, Skeleton } from '../../../src/modules/rigging.js';

// =============================================================================
// Kawasaki Ninja ZX-10R (Metallic Spark Black / Carbon / Pinstripe rosa Made)
// Coordinate frame: right-handed Y-up, facing +Z, tires grounded at y = 0.0
// Real-world proportions (meters): wheelbase 1.45m, length ~2.08m, seat 0.835m
// Includes full mechanical articulated rig + 2 ready-to-play AnimationClips:
//   - "Kawasaki Demo Rig" (kickstand up, steering, suspension, levers, wheels)
//   - "Kawasaki Wheelie"  (launch dip, controlled wheelie, fork landing)
// =============================================================================

const DEG = Math.PI / 180;
const TAU = Math.PI * 2;

const REAR_AXLE_Z = -0.725;
const REAR_RADIUS = 0.315;
const FRONT_AXLE_Z = 0.725;
const FRONT_RADIUS = 0.305;

const SWINGARM_PIVOT = [0, 0.43, -0.16];
const STEER_PIVOT = [0, 0.89, 0.435];
const KICKSTAND_PIVOT = [0.145, 0.25, -0.10];

// -----------------------------------------------------------------------------
// Math & procedural geometry helpers
// -----------------------------------------------------------------------------

function vSub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function vAdd(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function vScale(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
function vDot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function vCross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}
function vLen(a) { return Math.hypot(a[0], a[1], a[2]); }
function vNorm(a) {
  const l = Math.hypot(a[0], a[1], a[2]);
  return l > 1e-8 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 1, 0];
}
function lerp(a, b, t) { return a + (b - a) * t; }
function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
function smoothstep(t) {
  const u = clamp01(t);
  return u * u * (3 - 2 * u);
}

function quatFromTo(from, to) {
  const a = vNorm(from);
  const b = vNorm(to);
  const d = vDot(a, b);
  if (d > 0.999999) return new Quat(0, 0, 0, 1);
  if (d < -0.999999) {
    let ortho = vCross([1, 0, 0], a);
    if (vLen(ortho) < 1e-4) ortho = vCross([0, 0, 1], a);
    ortho = vNorm(ortho);
    return new Quat(ortho[0], ortho[1], ortho[2], 0);
  }
  const c = vCross(a, b);
  return new Quat(c[0], c[1], c[2], 1 + d).normalize();
}

function quatAxis(axis, angleRad) {
  return new Quat().setFromAxisAngle(new Vec3(axis[0], axis[1], axis[2]).normalize(), angleRad);
}

function ensureOutwardWinding(pos, idx) {
  let vol6 = 0;
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
    vol6 +=
      pos[a] * (pos[b + 1] * pos[c + 2] - pos[b + 2] * pos[c + 1]) +
      pos[a + 1] * (pos[b + 2] * pos[c] - pos[b] * pos[c + 2]) +
      pos[a + 2] * (pos[b] * pos[c + 1] - pos[b + 1] * pos[c]);
  }
  if (vol6 < 0) {
    for (let i = 0; i < idx.length; i += 3) {
      const tmp = idx[i + 1];
      idx[i + 1] = idx[i + 2];
      idx[i + 2] = tmp;
    }
  }
}

function makeGeo(pos, nor, uv, idx, { autoWind = false, recompute = false } = {}) {
  const g = new Geometry();
  if (autoWind) ensureOutwardWinding(pos, idx);
  g.setAttribute('position', new Float32Array(pos), 3);
  if (recompute || !nor || nor.length !== pos.length) {
    g.setIndex(idx);
    g.computeNormals();
  } else {
    g.setAttribute('normal', new Float32Array(nor), 3);
    g.setIndex(idx);
  }
  g.setAttribute(
    'uv',
    uv && uv.length === (pos.length / 3) * 2 ? new Float32Array(uv) : new Float32Array((pos.length / 3) * 2),
    2
  );
  return g;
}

/** Revolves a 2D closed/open profile [[x, r], ...] around the X axis. */
function buildLatheX(profile, radialSegs = 48, { closedProfile = true, uvScaleU = 1, uvScaleV = 1 } = {}) {
  const pts = closedProfile ? [...profile, profile[0]] : profile;
  const nP = pts.length;
  const pos = [], nor = [], uv = [], idx = [];
  const arc = [0];
  for (let i = 1; i < nP; i++) {
    arc.push(arc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  }
  const totalArc = Math.max(1e-5, arc[nP - 1]);

  const pNor = [];
  for (let i = 0; i < nP; i++) {
    const prev = pts[i > 0 ? i - 1 : (closedProfile ? nP - 2 : 0)];
    const next = pts[i < nP - 1 ? i + 1 : (closedProfile ? 1 : nP - 1)];
    const dx = next[0] - prev[0];
    const dr = next[1] - prev[1];
    const len = Math.hypot(dx, dr) || 1;
    pNor.push([-dr / len, dx / len]);
  }

  for (let i = 0; i < nP; i++) {
    const [px, pr] = pts[i];
    const [nx, nr] = pNor[i];
    const v = (arc[i] / totalArc) * uvScaleV;
    for (let s = 0; s <= radialSegs; s++) {
      const u = s / radialSegs;
      const th = u * TAU;
      const ct = Math.cos(th), st = Math.sin(th);
      pos.push(px, pr * ct, pr * st);
      nor.push(nx, nr * ct, nr * st);
      uv.push(u * uvScaleU, v);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < nP - 1; i++) {
    for (let s = 0; s < radialSegs; s++) {
      const a = i * stride + s, b = a + 1, d = (i + 1) * stride + s, c = d + 1;
      idx.push(a, d, b, b, d, c);
    }
  }

  if (closedProfile) {
    let vol6 = 0;
    for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
      vol6 +=
        pos[a] * (pos[b + 1] * pos[c + 2] - pos[b + 2] * pos[c + 1]) +
        pos[a + 1] * (pos[b + 2] * pos[c] - pos[b] * pos[c + 2]) +
        pos[a + 2] * (pos[b] * pos[c + 1] - pos[b + 1] * pos[c]);
    }
    if (vol6 < 0) {
      for (let i = 0; i < idx.length; i += 3) {
        const tmp = idx[i + 1];
        idx[i + 1] = idx[i + 2];
        idx[i + 2] = tmp;
      }
      for (let i = 0; i < nor.length; i++) nor[i] = -nor[i];
    }
  }
  return makeGeo(pos, nor, uv, idx);
}

/** Swept tube along 3D curve using parallel transport frames. */
function buildTubeGeo(points, radii, radialSegs = 12, { capped = true } = {}) {
  const n = points.length;
  const rArr = Array.isArray(radii) ? radii : new Array(n).fill(radii);
  const tangents = points.map((_, i) => vNorm(vSub(points[Math.min(n - 1, i + 1)], points[Math.max(0, i - 1)])));
  const ref = Math.abs(tangents[0][1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  let N = vNorm(vCross(tangents[0], ref));
  let B = vNorm(vCross(tangents[0], N));

  const pos = [], nor = [], uv = [], idx = [];
  let accLen = 0;
  for (let i = 0; i < n; i++) {
    if (i > 0) {
      accLen += vLen(vSub(points[i], points[i - 1]));
      const q = quatFromTo(tangents[i - 1], tangents[i]);
      const nv = new Vec3(N[0], N[1], N[2]).applyQuaternion(q);
      N = vNorm([nv.x, nv.y, nv.z]);
      B = vNorm(vCross(tangents[i], N));
    }
    const p = points[i], r = rArr[i];
    for (let s = 0; s <= radialSegs; s++) {
      const u = s / radialSegs, th = u * TAU;
      const ct = Math.cos(th), st = Math.sin(th);
      const nx = N[0] * ct + B[0] * st;
      const ny = N[1] * ct + B[1] * st;
      const nz = N[2] * ct + B[2] * st;
      pos.push(p[0] + nx * r, p[1] + ny * r, p[2] + nz * r);
      nor.push(nx, ny, nz);
      uv.push(u, accLen * 4);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < n - 1; i++) {
    for (let s = 0; s < radialSegs; s++) {
      const a = i * stride + s, b = a + 1, d = (i + 1) * stride + s, c = d + 1;
      idx.push(a, b, d, b, c, d);
    }
  }
  if (capped) {
    const sc = pos.length / 3, t0 = tangents[0];
    pos.push(points[0][0], points[0][1], points[0][2]);
    nor.push(-t0[0], -t0[1], -t0[2]);
    uv.push(0.5, 0.5);
    for (let s = 0; s < radialSegs; s++) idx.push(sc, s + 1, s);

    const ec = pos.length / 3, tn = tangents[n - 1], base = (n - 1) * stride;
    pos.push(points[n - 1][0], points[n - 1][1], points[n - 1][2]);
    nor.push(tn[0], tn[1], tn[2]);
    uv.push(0.5, 0.5);
    for (let s = 0; s < radialSegs; s++) idx.push(ec, base + s, base + s + 1);
  }
  return makeGeo(pos, nor, uv, idx, { autoWind: capped, recompute: false });
}

function buildClosedLoft(rings, { capStart = true, capEnd = true } = {}) {
  const nR = rings.length, nS = rings[0].length;
  const pos = [], uv = [], idx = [];
  for (let r = 0; r < nR; r++) {
    const v = r / Math.max(1, nR - 1);
    for (let s = 0; s <= nS; s++) {
      const p = rings[r][s % nS];
      pos.push(p[0], p[1], p[2]);
      uv.push(s / nS, v);
    }
  }
  const stride = nS + 1;
  for (let r = 0; r < nR - 1; r++) {
    for (let s = 0; s < nS; s++) {
      const a = r * stride + s, b = a + 1, d = (r + 1) * stride + s, c = d + 1;
      idx.push(a, b, d, b, c, d);
    }
  }
  const centroid = (ring) => {
    let cx = 0, cy = 0, cz = 0;
    for (const p of ring) { cx += p[0]; cy += p[1]; cz += p[2]; }
    return [cx / ring.length, cy / ring.length, cz / ring.length];
  };
  if (capStart) {
    const c0 = centroid(rings[0]), ci = pos.length / 3;
    pos.push(c0[0], c0[1], c0[2]); uv.push(0.5, 0);
    for (let s = 0; s < nS; s++) idx.push(ci, s + 1, s);
  }
  if (capEnd) {
    const c1 = centroid(rings[nR - 1]), ci = pos.length / 3, base = (nR - 1) * stride;
    pos.push(c1[0], c1[1], c1[2]); uv.push(0.5, 1);
    for (let s = 0; s < nS; s++) idx.push(ci, base + s, base + s + 1);
  }
  return makeGeo(pos, null, uv, idx, { autoWind: capStart && capEnd, recompute: true });
}

function buildSolidPanelGrid(grid, thickness = 0.008, { flip = false } = {}) {
  const rows = grid.length, cols = grid[0].length;
  const normals = Array.from({ length: rows }, () => Array.from({ length: cols }, () => [0, 1, 0]));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const du = vSub(grid[r][Math.min(cols - 1, c + 1)], grid[r][Math.max(0, c - 1)]);
      const dv = vSub(grid[Math.min(rows - 1, r + 1)][c], grid[Math.max(0, r - 1)][c]);
      const n = vNorm(vCross(du, dv));
      normals[r][c] = flip ? vScale(n, -1) : n;
    }
  }
  const pos = [], uv = [], idx = [];
  const frontCount = rows * cols;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const p = grid[r][c];
      pos.push(p[0], p[1], p[2]);
      uv.push(c / Math.max(1, cols - 1), r / Math.max(1, rows - 1));
    }
  }
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const p = vAdd(grid[r][c], vScale(normals[r][c], -thickness));
      pos.push(p[0], p[1], p[2]);
      uv.push(c / Math.max(1, cols - 1), r / Math.max(1, rows - 1));
    }
  }
  const at = (r, c) => r * cols + c;
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const a = at(r, c), b = at(r, c + 1), d = at(r + 1, c), e = at(r + 1, c + 1);
      if (flip) idx.push(a, d, b, b, d, e);
      else idx.push(a, b, d, b, e, d);
      const ab = frontCount + a, bb = frontCount + b, db = frontCount + d, eb = frontCount + e;
      if (flip) idx.push(ab, bb, db, bb, eb, db);
      else idx.push(ab, db, bb, bb, db, eb);
    }
  }
  const stitch = (pairs) => {
    for (let i = 0; i < pairs.length - 1; i++) {
      const a = pairs[i], b = pairs[i + 1];
      idx.push(a, frontCount + a, b, b, frontCount + a, frontCount + b);
    }
  };
  stitch(Array.from({ length: cols }, (_, c) => at(0, c)));
  stitch(Array.from({ length: rows }, (_, r) => at(r, cols - 1)));
  stitch(Array.from({ length: cols }, (_, c) => at(rows - 1, cols - 1 - c)));
  stitch(Array.from({ length: rows }, (_, r) => at(rows - 1 - r, 0)));
  return makeGeo(pos, null, uv, idx, { autoWind: true, recompute: true });
}

function makeRod(name, a, b, radiusA, radiusB, mat, segs = 12, castShadow = true) {
  const va = new Vec3(a[0], a[1], a[2]), vb = new Vec3(b[0], b[1], b[2]);
  const dir = vb.clone().sub(va);
  const len = Math.max(1e-4, dir.length());
  const mesh = new Mesh(new CylinderGeometry(radiusB, radiusA, len, segs, 1), mat);
  mesh.name = name;
  mesh.position.copy(va.clone().add(vb).multiplyScalar(0.5));
  const dn = dir.normalize();
  mesh.quaternion.copy(quatFromTo([0, 1, 0], [dn.x, dn.y, dn.z]));
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  return mesh;
}

function makeBeam(name, a, b, width, height, mat, castShadow = true) {
  const va = new Vec3(a[0], a[1], a[2]), vb = new Vec3(b[0], b[1], b[2]);
  const dir = vb.clone().sub(va);
  const len = Math.max(1e-4, dir.length());
  const mesh = new Mesh(new BoxGeometry(width, len, height), mat);
  mesh.name = name;
  mesh.position.copy(va.clone().add(vb).multiplyScalar(0.5));
  const dn = dir.normalize();
  mesh.quaternion.copy(quatFromTo([0, 1, 0], [dn.x, dn.y, dn.z]));
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  return mesh;
}

function mirrorX(grid) {
  return grid.map((row) => row.map((p) => [-p[0], p[1], p[2]]));
}

/** Creates an inverse-space frame child so parts placed inside an angled pivot use exact bike coords. */
function makePivotFrame(pivotName, frameName, worldOrigin, worldAxis = null, useBone = false) {
  const pivot = useBone ? new Bone() : new Object3D();
  pivot.name = pivotName;
  pivot.position.set(worldOrigin[0], worldOrigin[1], worldOrigin[2]);
  const restQuat = worldAxis ? quatFromTo([0, 1, 0], worldAxis) : new Quat(0, 0, 0, 1);
  pivot.quaternion.copy(restQuat);
  if (useBone) pivot.length = 0.22;

  const content = new Object3D();
  content.name = frameName;
  const invQ = restQuat.clone().invert();
  content.quaternion.copy(invQ);
  const offset = new Vec3(-worldOrigin[0], -worldOrigin[1], -worldOrigin[2]).applyQuaternion(invQ);
  content.position.copy(offset);
  pivot.add(content);
  return { pivot, content, restQuat, invQ };
}

// -----------------------------------------------------------------------------
// Procedural PBR Textures
// -----------------------------------------------------------------------------

function makeCanvas(doc, w, h) {
  const cv = doc?.createElement?.('canvas');
  if (!cv) return null;
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext?.('2d');
  return ctx ? { cv, ctx } : null;
}

// Normal map repetible a partir de un relieve h(x, y)
function createReliefNormal(doc, name, repeat, heightFn, size = 128) {
  const c = makeCanvas(doc, size, size);
  if (!c?.ctx.createImageData) return null;
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) h[y * size + x] = heightFn(x, y);
  const img = c.ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = h[y * size + (x + 1) % size] - h[y * size + (x + size - 1) % size];
      const dy = h[((y + 1) % size) * size + x] - h[((y + size - 1) % size) * size + x];
      const len = Math.hypot(dx, dy, 1);
      img.data.set([127.5 - 127.5 * dx / len, 127.5 - 127.5 * dy / len, 127.5 + 127.5 / len, 255], (y * size + x) * 4);
    }
  }
  c.ctx.putImageData(img, 0, 0);
  const tex = new Texture(c.cv, { colorSpace: 'linear', flipY: false, wrapS: 'repeat', wrapT: 'repeat' });
  tex.name = name;
  tex.repeat.set(repeat[0], repeat[1]);
  tex.needsUpdate = true;
  return tex;
}

// ruido suave que se repite sin costura (celdas de `cell` px en un mosaico de 128)
function tileNoise(x, y, cell, seed = 0) {
  const n = 128 / cell;
  const r = (i, j) => Math.abs(Math.sin(((i % n) * 127.1 + (j % n) * 311.7 + seed) + 1.3) * 43758.5453) % 1;
  const i = Math.floor(x / cell), j = Math.floor(y / cell);
  const fx = x / cell - i, fy = y / cell - j;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return lerp(lerp(r(i, j), r(i + 1, j), u), lerp(r(i, j + 1), r(i + 1, j + 1), u), v);
}

function createCarbonTextures(doc) {
  const c = makeCanvas(doc, 128, 128);
  const n = makeCanvas(doc, 128, 128);
  if (!c || !n) return { map: null, normalMap: null };

  const size = 128, cell = 8;
  const img = c.ctx.createImageData(size, size);
  const hMap = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const gx = Math.floor(x / cell), gy = Math.floor(y / cell);
      const lx = (x % cell) / cell, ly = (y % cell) / cell;
      const warp = ((gx + gy) & 3) < 2;
      const arch = warp ? Math.sin(ly * Math.PI) : Math.sin(lx * Math.PI);
      const sheen = warp ? 0.45 + 0.55 * arch : 0.18 + 0.36 * arch;
      const fine = 0.92 + 0.08 * Math.sin((warp ? lx : ly) * Math.PI * 6);
      const v = Math.round((14 + sheen * 44) * fine);
      const i = (y * size + x) * 4;
      img.data[i] = v; img.data[i + 1] = v + 1; img.data[i + 2] = v + 3; img.data[i + 3] = 255;
      hMap[y * size + x] = arch * (warp ? 0.65 : 0.45);
    }
  }
  c.ctx.putImageData(img, 0, 0);

  const nImg = n.ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (hMap[y * size + (x + 1) % size] - hMap[y * size + (x + size - 1) % size]) * 1.6;
      const dy = (hMap[((y + 1) % size) * size + x] - hMap[((y + size - 1) % size) * size + x]) * 1.6;
      const len = Math.hypot(dx, dy, 1);
      const i = (y * size + x) * 4;
      nImg.data[i] = Math.round(127.5 - (127.5 * dx) / len);
      nImg.data[i + 1] = Math.round(127.5 - (127.5 * dy) / len);
      nImg.data[i + 2] = Math.round(127.5 + 127.5 / len);
      nImg.data[i + 3] = 255;
    }
  }
  n.ctx.putImageData(nImg, 0, 0);

  const map = new Texture(c.cv, { colorSpace: 'srgb', flipY: false, wrapS: 'repeat', wrapT: 'repeat' });
  map.name = 'Kawasaki Carbon Albedo';
  map.repeat.set(4, 4);
  map.needsUpdate = true;

  const normalMap = new Texture(n.cv, { colorSpace: 'linear', flipY: false, wrapS: 'repeat', wrapT: 'repeat' });
  normalMap.name = 'Kawasaki Carbon Normal';
  normalMap.repeat.set(4, 4);
  normalMap.needsUpdate = true;
  return { map, normalMap };
}

function createTireTreadNormal(doc) {
  const n = makeCanvas(doc, 256, 128);
  if (!n) return null;
  const w = 256, h = 128, hMap = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const v = y / h, sideDist = Math.abs(v - 0.5) * 2;
    const isBand = sideDist > 0.10 && sideDist < 0.72;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      let val = 0.03 * Math.sin(x * 0.7 + y * 0.9);
      if (isBand) {
        const dir = v < 0.5 ? 1 : -1;
        const phase = (u * 14 + dir * sideDist * 2.2) % 1;
        if (phase < 0.095 && sideDist < 0.62 && sideDist > 0.15) val = -0.9;
      }
      hMap[y * w + x] = val;
    }
  }
  const img = n.ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (hMap[y * w + (x + 1) % w] - hMap[y * w + (x + w - 1) % w]) * 2.2;
      const dy = (hMap[((y + 1) % h) * w + x] - hMap[((y + h - 1) % h) * w + x]) * 2.2;
      const len = Math.hypot(dx, dy, 1);
      const i = (y * w + x) * 4;
      img.data[i] = Math.round(127.5 - (127.5 * dx) / len);
      img.data[i + 1] = Math.round(127.5 - (127.5 * dy) / len);
      img.data[i + 2] = Math.round(127.5 + 127.5 / len);
      img.data[i + 3] = 255;
    }
  }
  n.ctx.putImageData(img, 0, 0);
  const tex = new Texture(n.cv, { colorSpace: 'linear', flipY: false, wrapS: 'repeat', wrapT: 'clamp' });
  tex.name = 'Kawasaki Tire Tread Normal';
  tex.needsUpdate = true;
  return tex;
}

function createBrakeRotorTexture(doc) {
  const c = makeCanvas(doc, 256, 64);
  if (!c) return null;
  const { cv, ctx } = c;
  ctx.fillStyle = '#aeb6c2';
  ctx.fillRect(0, 0, 256, 64);
  // Subtle circular brushed steel streaks
  for (let y = 0; y < 64; y += 2) {
    ctx.fillStyle = (y % 4 === 0) ? 'rgba(255,255,255,0.09)' : 'rgba(25,30,38,0.09)';
    ctx.fillRect(0, y, 256, 1);
  }
  // Cross-drilled cooling holes along circumferential band
  ctx.fillStyle = '#181c22';
  for (let x = 8; x < 256; x += 16) {
    for (let k = 0; k < 3; k++) {
      const cx = (x + k * 4.5) % 256;
      const cy = 18 + k * 14;
      ctx.beginPath();
      ctx.arc(cx, cy, 2.3, 0, TAU);
      ctx.fill();
    }
  }
  const tex = new Texture(cv, { colorSpace: 'srgb', flipY: false, wrapS: 'repeat', wrapT: 'clamp' });
  tex.name = 'Kawasaki Drilled Rotor';
  tex.needsUpdate = true;
  return tex;
}

function createExhaustHeaderTexture(doc) {
  const c = makeCanvas(doc, 64, 256);
  if (!c) return null;
  const { cv, ctx } = c;
  // Subtle brushed titanium with warm bronze -> blue heat-bluing near cylinder head
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#72658d');
  grad.addColorStop(0.18, '#6e84ad');
  grad.addColorStop(0.36, '#a08c6f');
  grad.addColorStop(0.65, '#8e887f');
  grad.addColorStop(1.0, '#7b766e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 256);
  // Subtle weld seam bands
  ctx.fillStyle = 'rgba(40,38,52,0.35)';
  for (const y of [48, 112, 178, 224]) ctx.fillRect(0, y, 64, 3);
  const tex = new Texture(cv, { colorSpace: 'srgb', flipY: false, wrapS: 'repeat', wrapT: 'clamp' });
  tex.name = 'Kawasaki Titanium Heat Tint';
  tex.needsUpdate = true;
  return tex;
}

function createTFTDashTexture(doc) {
  const c = makeCanvas(doc, 256, 128);
  if (!c) return null;
  const { cv, ctx } = c;
  ctx.fillStyle = '#070a0d';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#db4789';
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, 248, 120);
  for (let i = 0; i < 24; i++) {
    const x = 16 + i * 9.4, h = 10 + Math.min(18, i * 1.1);
    ctx.fillStyle = i >= 19 ? '#ff2c2c' : i >= 14 ? '#ff9ac4' : '#db4789';
    ctx.globalAlpha = i < 6 ? 1 : 0.25;
    ctx.fillRect(x, 40 - h, 6.5, h);
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#eef8ff';
  ctx.font = 'bold 52px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('0', 112, 96);
  ctx.font = 'bold 12px sans-serif';
  ctx.fillStyle = '#89a3b5';
  ctx.fillText('km/h', 112, 114);
  ctx.fillStyle = '#24121a';
  ctx.fillRect(184, 52, 52, 58);
  ctx.strokeStyle = '#db4789';
  ctx.lineWidth = 2;
  ctx.strokeRect(184, 52, 52, 58);
  ctx.fillStyle = '#ff6aa8';
  ctx.font = 'bold 40px sans-serif';
  ctx.fillText('N', 210, 95);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#db4789';
  ctx.font = 'bold 12px sans-serif';
  ctx.fillText('SPORT  KTRC 1', 16, 114);
  const tex = new Texture(cv, { colorSpace: 'srgb', flipY: true });
  tex.name = 'Kawasaki TFT Dash';
  tex.needsUpdate = true;
  return tex;
}

function createBadgeTexture(doc, label, sublabel = '', accent = '#db4789') {
  const c = makeCanvas(doc, 256, 64);
  if (!c) return null;
  const { cv, ctx } = c;
  ctx.fillStyle = '#090b0f';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 56, 256, 4);
  ctx.fillStyle = '#dce4ea';
  ctx.font = 'italic bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 128, sublabel ? 24 : 30);
  if (sublabel) {
    ctx.fillStyle = accent;
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText(sublabel, 128, 46);
  }
  const tex = new Texture(cv, { colorSpace: 'srgb', flipY: true });
  tex.name = `Badge ${label}`;
  tex.needsUpdate = true;
  return tex;
}

function createPlateTexture(doc) {
  const c = makeCanvas(doc, 256, 140);
  if (!c) return null;
  const { cv, ctx } = c;
  ctx.fillStyle = '#0f1216';
  ctx.fillRect(0, 0, 256, 140);
  ctx.strokeStyle = '#db4789';
  ctx.lineWidth = 6;
  ctx.strokeRect(5, 5, 246, 130);
  ctx.fillStyle = '#db4789';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('KAWASAKI · NINJA', 128, 36);
  ctx.fillStyle = '#f1f5f9';
  ctx.font = 'bold 50px monospace';
  ctx.fillText('MADE3D', 128, 92);
  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText('ZX-10R', 128, 120);
  const tex = new Texture(cv, { colorSpace: 'srgb', flipY: true });
  tex.name = 'Kawasaki Plate';
  tex.needsUpdate = true;
  return tex;
}

// -----------------------------------------------------------------------------
// Wheel Assembly Builder (returns spin pivot positioned at wheel center!)
// -----------------------------------------------------------------------------

function buildWheelAssembly(name, {
  radius,
  tireWidth,
  rimOuterR,
  rimInnerR,
  dualDisc = true,
  discR = 0.165,
  mats,
  useBone = false,
}) {
  const spinPivot = useBone ? new Bone() : new Object3D();
  spinPivot.name = name;
  if (useBone) spinPivot.length = 0.18;

  const hw = tireWidth * 0.5, beadW = hw * 0.80, beadR = rimOuterR - 0.008;
  const profile = [
    [-beadW, beadR],
    [-hw * 0.95, lerp(beadR, radius, 0.34)],
    [-hw, lerp(beadR, radius, 0.58)],
    [-hw * 0.90, lerp(beadR, radius, 0.78)],
    [-hw * 0.62, lerp(beadR, radius, 0.91)],
    [-hw * 0.30, lerp(beadR, radius, 0.985)],
    [0, radius],
    [hw * 0.30, lerp(beadR, radius, 0.985)],
    [hw * 0.62, lerp(beadR, radius, 0.91)],
    [hw * 0.90, lerp(beadR, radius, 0.78)],
    [hw, lerp(beadR, radius, 0.58)],
    [hw * 0.95, lerp(beadR, radius, 0.34)],
    [beadW, beadR],
    [beadW * 0.92, beadR - 0.015],
    [-beadW * 0.92, beadR - 0.015],
  ];
  const tire = new Mesh(buildLatheX(profile, 56, { closedProfile: true }), mats.tire);
  tire.name = `${name} Neumático`;
  tire.castShadow = true;
  tire.receiveShadow = true;
  spinPivot.add(tire);

  const rw = beadW * 1.03;
  const rimProfile = [
    [-rw, rimOuterR], [-rw * 0.86, rimOuterR], [-rw * 0.80, rimInnerR],
    [rw * 0.80, rimInnerR], [rw * 0.86, rimOuterR], [rw, rimOuterR],
    [rw, rimOuterR - 0.012], [rw * 0.84, rimInnerR - 0.014],
    [-rw * 0.84, rimInnerR - 0.014], [-rw, rimOuterR - 0.012],
  ];
  const rim = new Mesh(buildLatheX(rimProfile, 48, { closedProfile: true }), mats.rimBlack);
  rim.name = `${name} Rin`;
  rim.castShadow = true;
  rim.receiveShadow = true;
  spinPivot.add(rim);

  for (const side of [-1, 1]) {
    const stripe = new Mesh(new TorusGeometry(rimOuterR - 0.004, 0.0036, 10, 56), mats.limeAccent);
    stripe.rotation.y = Math.PI / 2;
    stripe.position.x = side * (rw * 0.99);
    spinPivot.add(stripe);
  }

  const hubW = rw * 1.48;
  const hub = new Mesh(new CylinderGeometry(0.056, 0.056, hubW, 24), mats.rimBlack);
  hub.rotation.z = Math.PI / 2;
  hub.castShadow = true;
  spinPivot.add(hub);

  const axleCap = new Mesh(new CylinderGeometry(0.022, 0.022, hubW + 0.055, 16), mats.titanium);
  axleCap.rotation.z = Math.PI / 2;
  spinPivot.add(axleCap);

  // 5 split Y-spokes (10 radial forged arms)
  for (let i = 0; i < 5; i++) {
    const baseAngle = (i / 5) * TAU;
    for (const s of [-1, 1]) {
      const a0 = baseAngle + s * 0.08, a1 = baseAngle + s * 0.255;
      const p0 = [s * 0.012, Math.cos(a0) * 0.048, Math.sin(a0) * 0.048];
      const p1 = [s * 0.024, Math.cos(a1) * (rimInnerR + 0.003), Math.sin(a1) * (rimInnerR + 0.003)];
      spinPivot.add(makeBeam(`${name} Rayo ${i}${s < 0 ? 'a' : 'b'}`, p0, p1, 0.016, 0.022, mats.rimBlack));
    }
  }

  spinPivot.add(makeRod(`${name} Válvula`, [0, -(rimInnerR - 0.006), 0], [0, -(rimInnerR - 0.028), 0], 0.004, 0.004, mats.gold, 8, false));

  // Floating drilled brake discs
  const discSides = dualDisc ? [-1, 1] : [-1];
  for (const side of discSides) {
    const dx = side * (rw * 0.85 + 0.016);
    const outerRing = [
      [dx - 0.003, discR], [dx + 0.003, discR],
      [dx + 0.003, discR * 0.72], [dx - 0.003, discR * 0.72],
    ];
    const rotor = new Mesh(buildLatheX(outerRing, 44, { closedProfile: true, uvScaleU: 6, uvScaleV: 1 }), mats.rotorSteel);
    rotor.name = `${name} Disco ${side < 0 ? 'L' : 'R'}`;
    rotor.castShadow = true;
    rotor.receiveShadow = true;
    spinPivot.add(rotor);

    const carrierRing = [
      [dx - 0.0035, discR * 0.73], [dx + 0.0035, discR * 0.73],
      [dx + 0.0035, 0.052], [dx - 0.0035, 0.052],
    ];
    spinPivot.add(new Mesh(buildLatheX(carrierRing, 32, { closedProfile: true }), mats.darkGold));

    for (let b = 0; b < 10; b++) {
      const ang = (b / 10) * TAU;
      const bobbin = new Mesh(new CylinderGeometry(0.007, 0.007, 0.009, 10), mats.titanium);
      bobbin.rotation.z = Math.PI / 2;
      bobbin.position.set(dx, Math.cos(ang) * discR * 0.725, Math.sin(ang) * discR * 0.725);
      spinPivot.add(bobbin);
    }
  }

  return spinPivot;
}

// -----------------------------------------------------------------------------
// Sculpted Bodywork Builders
// -----------------------------------------------------------------------------

function buildFuelTankGeo() {
  const stations = [
    [ 0.40, 0.87, 0.99, 0.092, 0.95],
    [ 0.31, 0.85, 1.07, 0.148, 0.98],
    [ 0.21, 0.82, 1.12, 0.188, 0.99],
    [ 0.10, 0.80, 1.115, 0.194, 0.97],
    [-0.02, 0.79, 1.06, 0.170, 0.93],
    [-0.12, 0.79, 0.95, 0.132, 0.88],
    [-0.19, 0.79, 0.85, 0.108, 0.82],
  ];
  const nS = 24;
  return buildClosedLoft(stations.map(([z, yB, yT, hw, yMid]) => {
    const ring = [];
    for (let s = 0; s < nS; s++) {
      const th = (s / nS) * TAU, sx = Math.sin(th), cy = Math.cos(th);
      const rearFactor = clamp01((0.12 - z) / 0.28);
      const kneeIndent = cy < 0.15 && cy > -0.65 ? rearFactor * 0.026 * Math.sin(clamp01((0.15 - cy) / 0.8) * Math.PI) : 0;
      const x = sx * Math.max(0.05, hw - kneeIndent) * (cy > 0 ? Math.pow(Math.abs(cy), 0.12) * 0.14 + 0.88 : 0.86);
      const y = cy >= 0 ? lerp(yMid, yT, Math.pow(cy, 0.72)) : lerp(yMid, yB, Math.pow(-cy, 0.85));
      ring.push([x, y, z]);
    }
    return ring;
  }));
}

function buildSeatGeo() {
  const stations = [
    [-0.15, 0.80, 0.84, 0.106],
    [-0.25, 0.785, 0.835, 0.138],
    [-0.36, 0.785, 0.835, 0.144],
    [-0.45, 0.795, 0.865, 0.128],
    [-0.50, 0.83, 0.90, 0.118],
  ];
  const nS = 18;
  return buildClosedLoft(stations.map(([z, yB, yT, hw]) => {
    const ring = [];
    for (let s = 0; s < nS; s++) {
      const th = (s / nS) * TAU, sx = Math.sin(th), cy = Math.cos(th);
      const y = cy >= 0 ? lerp(yB + (yT - yB) * 0.45, yT, Math.pow(cy, 0.65)) : lerp(yB + (yT - yB) * 0.45, yB, -cy);
      ring.push([sx * hw, y, z]);
    }
    return ring;
  }));
}

// Tapas bajo el asiento: cierran el hueco entre chasis, asiento y colín
function buildUnderSeatGeo() {
  const stations = [
    [-0.08, 0.56, 0.82, 0.118],
    [-0.28, 0.58, 0.82, 0.134],
    [-0.45, 0.65, 0.85, 0.124],
    [-0.62, 0.71, 0.93, 0.104],
    [-0.80, 0.83, 1.00, 0.066],
  ];
  const nS = 18;
  return buildClosedLoft(stations.map(([z, yB, yT, hw]) => {
    const ring = [];
    for (let s = 0; s < nS; s++) {
      const th = (s / nS) * TAU, sx = Math.sin(th), cy = Math.cos(th);
      const x = Math.sign(sx) * Math.pow(Math.abs(sx), 0.6) * hw;
      const y = lerp(yB, yT, 0.5 + 0.5 * Math.sign(cy) * Math.pow(Math.abs(cy), 0.6));
      ring.push([x, y, z]);
    }
    return ring;
  }));
}

function buildTailCowlGeo() {
  const stations = [
    [-0.40, 0.79, 0.90, 0.132],
    [-0.50, 0.82, 0.97, 0.130],
    [-0.62, 0.87, 1.03, 0.116],
    [-0.76, 0.93, 1.07, 0.094],
    [-0.89, 0.98, 1.075, 0.064],
    [-0.98, 1.015, 1.055, 0.032],
  ];
  const nS = 20;
  return buildClosedLoft(stations.map(([z, yB, yT, hw]) => {
    const ring = [];
    for (let s = 0; s < nS; s++) {
      const th = (s / nS) * TAU, sx = Math.sin(th), cy = Math.cos(th);
      const sharp = Math.pow(Math.abs(sx), 0.82) * Math.sign(sx);
      const y = cy >= 0 ? lerp((yB + yT) * 0.5, yT, Math.pow(cy, 0.78)) : lerp((yB + yT) * 0.5, yB, Math.pow(-cy, 0.9));
      ring.push([sharp * hw, y, z]);
    }
    return ring;
  }));
}

const NOSE_ROWS = [
  [[0.00, 0.70, 0.88], [0.055, 0.70, 0.86], [0.130, 0.71, 0.79], [0.200, 0.73, 0.64], [0.228, 0.74, 0.45]],
  [[0.00, 0.775, 0.985], [0.062, 0.775, 0.945], [0.155, 0.785, 0.84], [0.218, 0.81, 0.66], [0.240, 0.84, 0.46]],
  [[0.00, 0.85, 0.955], [0.080, 0.865, 0.915], [0.172, 0.885, 0.805], [0.222, 0.895, 0.62], [0.232, 0.92, 0.44]],
  [[0.00, 0.93, 0.80], [0.075, 0.94, 0.77], [0.143, 0.955, 0.69], [0.186, 0.96, 0.56], [0.195, 0.96, 0.43]],
];

function buildNoseCowlGrid(side = 1) {
  return side > 0 ? NOSE_ROWS : mirrorX(NOSE_ROWS);
}

// Parche pegado a la superficie de la nariz (u = columna, v = fila)
function buildNosePatchGrid(side, corners, lift = 0.011) {
  const at = (u, v) => {
    const c = Math.min(3, Math.floor(u)), r = Math.min(2, Math.floor(v));
    const tu = u - c, tv = v - r;
    const p = [0, 1, 2].map((k) => lerp(
      lerp(NOSE_ROWS[r][c][k], NOSE_ROWS[r][c + 1][k], tu),
      lerp(NOSE_ROWS[r + 1][c][k], NOSE_ROWS[r + 1][c + 1][k], tu), tv));
    return [p[0] + lift * 0.4, p[1], p[2] + lift];
  };
  const [a, b, c, d] = corners; // abajo-centro, abajo-lado, arriba-lado, arriba-centro
  const rows = [0, 0.5, 1].map((tv) => [0, 0.25, 0.5, 0.75, 1].map((tu) => at(
    lerp(lerp(a[0], b[0], tu), lerp(d[0], c[0], tu), tv),
    lerp(lerp(a[1], b[1], tu), lerp(d[1], c[1], tu), tv))));
  return side > 0 ? rows : mirrorX(rows);
}

function buildSideFairingGrid(side = 1) {
  const rows = [
    [[0.140, 0.25, 0.34], [0.148, 0.24, 0.14], [0.148, 0.25, -0.06], [0.140, 0.28, -0.24], [0.125, 0.34, -0.34]],
    [[0.192, 0.42, 0.48], [0.214, 0.42, 0.26], [0.208, 0.44, 0.04], [0.184, 0.48, -0.14], [0.155, 0.52, -0.26]],
    [[0.222, 0.62, 0.58], [0.242, 0.62, 0.36], [0.232, 0.63, 0.14], [0.198, 0.65, -0.04], [0.168, 0.67, -0.16]],
    [[0.216, 0.78, 0.55], [0.228, 0.80, 0.38], [0.212, 0.83, 0.22], [0.182, 0.84, 0.06], [0.155, 0.83, -0.08]],
  ];
  return side > 0 ? rows : mirrorX(rows);
}

function buildWindscreenGrid() {
  const rows = [];
  for (let r = 0; r < 5; r++) {
    const tv = r / 4;
    const z = lerp(0.75, 0.40, tv);
    const yEdge = lerp(0.92, 1.07, Math.pow(tv, 0.85));
    const archH = lerp(0.065, 0.115, Math.sin(tv * Math.PI * 0.78));
    const halfW = lerp(0.14, 0.185, Math.sin(tv * Math.PI * 0.65 + 0.15));
    const row = [];
    for (let c = 0; c < 9; c++) {
      const tu = (c / 8) * 2 - 1, dome = Math.cos(tu * Math.PI * 0.5);
      row.push([tu * halfW, yEdge + dome * archH, z + dome * 0.055 * (1 - tv * 0.5)]);
    }
    rows.push(row);
  }
  return rows;
}

function buildFrontFenderGrid() {
  const rows = [];
  const angles = [42, 60, 78, 96, 114, 130];
  for (let r = 0; r < angles.length; r++) {
    const ang = angles[r] * DEG, tr = r / (angles.length - 1), rad = FRONT_RADIUS + 0.017;
    const cy = FRONT_RADIUS + Math.sin(ang) * rad, cz = FRONT_AXLE_Z + Math.cos(ang) * rad;
    const hw = lerp(0.064, 0.080, Math.sin(tr * Math.PI));
    const row = [];
    for (let c = 0; c < 7; c++) {
      const tu = (c / 6) * 2 - 1, drop = tu * tu * 0.044;
      row.push([tu * hw, cy - drop * Math.sin(ang), cz - drop * Math.cos(ang)]);
    }
    rows.push(row);
  }
  return rows;
}

function buildRearHuggerGrid() {
  const rows = [];
  for (const deg of [104, 120, 136, 152, 168]) {
    const ang = deg * DEG, rad = REAR_RADIUS + 0.018;
    const cy = REAR_RADIUS + Math.sin(ang) * rad, cz = REAR_AXLE_Z + Math.cos(ang) * rad;
    const row = [];
    for (let c = 0; c < 7; c++) {
      const tu = (c / 6) * 2 - 1, drop = tu * tu * 0.052;
      row.push([tu * 0.098, cy - drop * Math.sin(ang), cz - drop * Math.cos(ang)]);
    }
    rows.push(row);
  }
  return rows;
}

function buildWingletGeo(side = 1) {
  const rows = [
    [[0.195, 0.72, 0.68], [0.245, 0.715, 0.64], [0.282, 0.722, 0.59]],
    [[0.198, 0.725, 0.57], [0.252, 0.728, 0.54], [0.288, 0.742, 0.52]],
  ];
  return buildSolidPanelGrid(side > 0 ? rows : mirrorX(rows), 0.008, { flip: side > 0 });
}

// -----------------------------------------------------------------------------
// Ready-to-play Rig Animation Clips
// -----------------------------------------------------------------------------

function buildKawasakiClips(rig, leanDeg) {
  const leanRad = leanDeg * DEG;
  const leanSign = leanDeg < 0 ? -1 : leanDeg > 0 ? 1 : 0;
  const baseRoll = leanSign * Math.abs(leanRad);
  const steerRest = rig.steerRestQuat.clone();

  const sampleClip = (name, duration, fps, objects, applyAt) => {
    const clip = new AnimationClip(name, duration);
    const saved = objects.map((o) => ({ o, p: o.position.clone(), q: o.quaternion.clone() }));
    const lastQ = new Map();
    const total = Math.round(duration * fps);
    for (let f = 0; f <= total; f++) {
      const t = (f / total) * duration;
      applyAt(t);
      for (const o of objects) {
        const q = o.quaternion, prev = lastQ.get(o);
        if (prev && q.x * prev.x + q.y * prev.y + q.z * prev.z + q.w * prev.w < 0) {
          q.set(-q.x, -q.y, -q.z, -q.w);
        }
        lastQ.set(o, q.clone());
        clip.setObjectKeyframe(o, t, ['position', 'quaternion']);
      }
    }
    for (const { o, p, q } of saved) { o.position.copy(p); o.quaternion.copy(q); }
    return clip;
  };

  const tracked = [
    rig.chassisPivot,
    rig.steeringPivot,
    rig.frontForkTravel,
    rig.frontWheelSpin,
    rig.swingarmPivot,
    rig.rearWheelSpin,
    rig.kickstandPivot,
    rig.brakeLeverPivot,
    rig.clutchLeverPivot,
    rig.throttleGripPivot,
    rig.shiftPedalPivot,
  ];

  // 1) Showcase rig demonstration (6.0 s): upright off stand, steer L/R, bounce suspension, squeeze levers, spin wheels
  const demoClip = sampleClip('Kawasaki Demo Rig', 6.0, 12, tracked, (t) => {
    const lift = smoothstep(t / 1.0) * (1 - smoothstep((t - 5.0) / 1.0));
    rig.chassisPivot.quaternion.copy(quatAxis([0, 0, 1], baseRoll * (1 - lift)));
    rig.chassisPivot.position.set(0, lerp(0.002, 0.0, lift), 0);

    // Kickstand tucks neatly backward when bike lifts upright
    rig.kickstandPivot.quaternion.copy(quatAxis([1, 0, 0], -lift * 1.48));

    // Steering sweep left -> right -> center around exact steering head axis
    const steer =
      smoothstep((t - 1.1) / 0.7) * (1 - smoothstep((t - 2.0) / 0.6)) * 0.44 -
      smoothstep((t - 2.5) / 0.7) * (1 - smoothstep((t - 3.4) / 0.6)) * 0.44;
    rig.steeringPivot.quaternion.copy(steerRest).multiply(quatAxis([0, 1, 0], steer));

    // Front & rear suspension compression test
    const bounce = smoothstep((t - 3.6) / 0.35) * (1 - smoothstep((t - 4.0) / 0.45));
    rig.frontForkTravel.position.set(0, bounce * 0.068, 0);
    rig.swingarmPivot.quaternion.copy(quatAxis([1, 0, 0], -bounce * 0.095));

    // Controls: brake & clutch levers, throttle blip, shift lever tap
    const brake = smoothstep((t - 3.55) / 0.25) * (1 - smoothstep((t - 4.15) / 0.3));
    rig.brakeLeverPivot.quaternion.copy(quatAxis([0, 1, 0], -brake * 0.28));
    const clutch = smoothstep((t - 4.1) / 0.25) * (1 - smoothstep((t - 4.75) / 0.3));
    rig.clutchLeverPivot.quaternion.copy(quatAxis([0, 1, 0], clutch * 0.28));
    const rev = Math.sin(clamp01((t - 1.6) / 0.9) * Math.PI) * 0.65;
    rig.throttleGripPivot.quaternion.copy(quatAxis([1, 0, 0], -rev));
    const shift = Math.sin(clamp01((t - 4.2) / 0.4) * Math.PI) * 0.24;
    rig.shiftPedalPivot.quaternion.copy(quatAxis([1, 0, 0], shift));

    // Smooth wheel spins during upright section
    const spin = clamp01((t - 1.0) / 4.0) * TAU * 2;
    rig.frontWheelSpin.quaternion.copy(quatAxis([1, 0, 0], spin));
    rig.rearWheelSpin.quaternion.copy(quatAxis([1, 0, 0], spin));
  });

  // 2) Wheelie sequence (4.8 s): upright launch dip -> aggressive wheelie -> smooth fork landing
  const wheelieClip = sampleClip('Kawasaki Wheelie', 4.8, 15, tracked, (t) => {
    const up = smoothstep(t / 0.65) * (1 - smoothstep((t - 4.15) / 0.65));
    const wheelie = smoothstep((t - 0.95) / 0.75) * (1 - smoothstep((t - 2.95) / 0.7));
    const launchDip = smoothstep((t - 0.55) / 0.25) * (1 - smoothstep((t - 0.95) / 0.25));
    const landDip = smoothstep((t - 3.50) / 0.25) * (1 - smoothstep((t - 3.95) / 0.4));
    const pitch = -wheelie * (30 * DEG);

    // Pivot around rear contact patch when pitching up so rear wheel stays on ground!
    const pivotZ = REAR_AXLE_Z;
    const yLift = Math.sin(Math.abs(pitch)) * (-pivotZ);
    rig.chassisPivot.position.set(0, 0.002 + yLift, 0);
    rig.chassisPivot.quaternion.copy(quatAxis([1, 0, 0], pitch)).multiply(quatAxis([0, 0, 1], baseRoll * (1 - up)));
    rig.kickstandPivot.quaternion.copy(quatAxis([1, 0, 0], -up * 1.48));
    rig.steeringPivot.quaternion.copy(steerRest);

    // Fork extends slightly in air, compresses sharply on landing
    const fork = clamp01(launchDip * 0.055 + landDip * 0.095 - wheelie * 0.025);
    rig.frontForkTravel.position.set(0, fork, 0);
    rig.swingarmPivot.quaternion.copy(quatAxis([1, 0, 0], -(launchDip * 0.08 + wheelie * 0.06 + landDip * 0.05)));

    // Throttle wide open & fast rear wheel spin
    const gas = smoothstep((t - 0.7) / 0.35) * (1 - smoothstep((t - 3.1) / 0.4));
    rig.throttleGripPivot.quaternion.copy(quatAxis([1, 0, 0], -gas * 0.95));
    rig.brakeLeverPivot.quaternion.copy(quatAxis([0, 1, 0], -landDip * 0.22));
    rig.clutchLeverPivot.quaternion.copy(quatAxis([0, 1, 0], 0));
    rig.shiftPedalPivot.quaternion.copy(quatAxis([1, 0, 0], 0));

    rig.rearWheelSpin.quaternion.copy(quatAxis([1, 0, 0], clamp01((t - 0.5) / 3.8) * TAU * 8));
    rig.frontWheelSpin.quaternion.copy(quatAxis([1, 0, 0], clamp01((t - 0.5) / 3.8) * TAU * 3.5));
  });

  return [demoClip, wheelieClip];
}

// -----------------------------------------------------------------------------
// Main Builder Export
// -----------------------------------------------------------------------------

export function buildKawasakiNinja({
  doc = typeof document !== 'undefined' ? document : null,
  name = 'Kawasaki Ninja ZX-10R',
  leanDeg = -6,
  useBones = false,
} = {}) {
  const root = new Object3D();
  root.name = name;

  const chassisPivot = useBones ? new Bone() : new Object3D();
  chassisPivot.name = 'Rig Chasis';
  if (useBones) chassisPivot.length = 0.55;
  root.add(chassisPivot);

  // Materials & Procedural PBR textures
  const carbon = createCarbonTextures(doc);
  const tireNormal = createTireTreadNormal(doc);
  const rotorTex = createBrakeRotorTexture(doc);
  const headerTex = createExhaustHeaderTexture(doc);
  const tftTex = createTFTDashTexture(doc);
  const badgeKawa = createBadgeTexture(doc, 'Kawasaki', 'NINJA', '#db4789');
  const badgeNinja = createBadgeTexture(doc, 'ZX-10R', 'KRT EDITION', '#db4789');
  const plateTex = createPlateTexture(doc);

  const nPaint = createReliefNormal(doc, 'Normal · Pintura', [3, 3], (x, y) => 0.35 * tileNoise(x, y, 8, 1));
  const nPlastic = createReliefNormal(doc, 'Normal · Plástico', [4, 4], (x, y) => 0.7 * tileNoise(x, y, 2, 2));
  const nCast = createReliefNormal(doc, 'Normal · Fundición', [3, 3], (x, y) => 0.9 * tileNoise(x, y, 4, 3) + 0.4 * tileNoise(x, y, 2, 4));
  const nBrushed = createReliefNormal(doc, 'Normal · Metal cepillado', [2, 2], (x, y) => 0.55 * tileNoise(0, y, 2, 5));
  const nSuede = createReliefNormal(doc, 'Normal · Alcántara', [5, 5], (x, y) => 1.1 * tileNoise(x, y, 2, 6) + 0.5 * tileNoise(x, y, 8, 7));
  const nBraid = createReliefNormal(doc, 'Normal · Malla trenzada', [2, 8], (x, y) => 0.8 * Math.sin((x + y) * Math.PI / 8) * Math.sin((x - y) * Math.PI / 8));

  const mats = {
    glossBlack: new StandardMaterial({
      name: 'Kawasaki Negro Brillante', normalMap: nPaint, normalScale: 0.25,
      color: 0x101319, metalness: 0.55, roughness: 0.14, shininess: 140, specular: 0.95,
    }),
    satinBlack: new StandardMaterial({
      name: 'Kawasaki Negro Satinado', normalMap: nPlastic, normalScale: 0.45,
      color: 0x171a20, metalness: 0.35, roughness: 0.42, shininess: 48, specular: 0.45,
    }),
    carbon: new StandardMaterial({
      name: 'Fibra de Carbono',
      color: carbon.map ? 0xffffff : 0x1d2026,
      map: carbon.map, normalMap: carbon.normalMap, normalScale: 0.85,
      metalness: 0.25, roughness: 0.26, shininess: 85, specular: 0.72,
    }),
    frameMetal: new StandardMaterial({
      name: 'Chasis Aluminio Oscuro', normalMap: nCast, normalScale: 0.5,
      color: 0x20242c, metalness: 0.78, roughness: 0.34, shininess: 72, specular: 0.7,
    }),
    engineDark: new StandardMaterial({
      name: 'Motor Magnesio', normalMap: nCast, normalScale: 0.85,
      color: 0x1c2026, metalness: 0.65, roughness: 0.48, shininess: 42, specular: 0.5,
    }),
    rimBlack: new StandardMaterial({
      name: 'Rines Negro Forjado', normalMap: nPaint, normalScale: 0.35,
      color: 0x12151a, metalness: 0.70, roughness: 0.24, shininess: 96, specular: 0.82,
    }),
    tire: new StandardMaterial({
      name: 'Caucho Supersport',
      color: 0x16181c, normalMap: tireNormal, normalScale: 0.9,
      metalness: 0.0, roughness: 0.86, shininess: 12, specular: 0.16,
    }),
    seat: new StandardMaterial({
      name: 'Asiento Alcántara', normalMap: nSuede, normalScale: 0.9,
      color: 0x18191e, metalness: 0.0, roughness: 0.92, shininess: 6, specular: 0.10,
    }),
    limeAccent: new StandardMaterial({
      name: 'Acento Rosa Made', normalMap: nPaint, normalScale: 0.25,
      color: 0xdb4789, emissive: 0x260612,
      metalness: 0.28, roughness: 0.26, shininess: 90, specular: 0.7,
    }),
    gold: new StandardMaterial({
      name: 'Horquilla Anodizada Dorada', normalMap: nBrushed, normalScale: 0.3,
      color: 0xc29b45, metalness: 0.90, roughness: 0.24, shininess: 120, specular: 0.92,
    }),
    darkGold: new StandardMaterial({
      name: 'Anodizado Bronce Oscuro', normalMap: nBrushed, normalScale: 0.45,
      color: 0x4c4230, metalness: 0.85, roughness: 0.34, shininess: 80, specular: 0.7,
    }),
    chrome: new StandardMaterial({
      name: 'Cromo Barras',
      color: 0xd9e1ea, metalness: 0.98, roughness: 0.08, shininess: 180, specular: 1.0,
    }),
    rotorSteel: new StandardMaterial({
      name: 'Disco Perforado Acero',
      color: rotorTex ? 0xffffff : 0xaab2be,
      map: rotorTex, metalness: 0.92, roughness: 0.26, shininess: 120, specular: 0.88,
    }),
    titanium: new StandardMaterial({
      name: 'Titanio Escape', normalMap: nBrushed, normalScale: 0.55,
      color: headerTex ? 0xffffff : 0x8b867d,
      map: headerTex, metalness: 0.88, roughness: 0.30, shininess: 96, specular: 0.82,
    }),
    hoseBlack: new StandardMaterial({
      name: 'Manguera Freno', normalMap: nBraid, normalScale: 0.7,
      color: 0x13161b, metalness: 0.15, roughness: 0.55, shininess: 24, specular: 0.3,
    }),
    redCal: new StandardMaterial({
      name: 'Detalle Brembo Rojo', normalMap: nPaint, normalScale: 0.3,
      color: 0xc92228, metalness: 0.35, roughness: 0.28, shininess: 80, specular: 0.7,
    }),
    windscreen: new StandardMaterial({
      name: 'Cúpula Ahumada',
      color: 0x0b0f14, metalness: 0.2, roughness: 0.06,
      transparent: true, opacity: 0.62, shininess: 180, specular: 1.0, side: 'double',
    }),
    mirrorGlass: new StandardMaterial({
      name: 'Espejo',
      color: 0xc4d4e6, metalness: 0.96, roughness: 0.05, shininess: 180, specular: 1.0,
    }),
    headlightLed: new BasicMaterial({ name: 'LED Faro Delantero', color: 0xeaf6ff }),
    drlLed: new BasicMaterial({ name: 'LED DRL Cejas', color: 0xd6efff }),
    tailLed: new BasicMaterial({ name: 'LED Stop Trasero', color: 0xff1e2d }),
    amberLed: new BasicMaterial({ name: 'Intermitente Ámbar', color: 0xff9914 }),
    tftMat: new BasicMaterial({ name: 'Pantalla TFT', color: tftTex ? 0xffffff : 0x26121a, map: tftTex }),
    badgeKawa: new StandardMaterial({
      name: 'Emblema Kawasaki', color: badgeKawa ? 0xffffff : 0x101319,
      map: badgeKawa, metalness: 0.45, roughness: 0.20, shininess: 100,
    }),
    badgeNinja: new StandardMaterial({
      name: 'Emblema Ninja ZX-10R', color: badgeNinja ? 0xffffff : 0x101319,
      map: badgeNinja, metalness: 0.45, roughness: 0.20, shininess: 100,
    }),
    plateMat: new StandardMaterial({
      name: 'Placa', color: plateTex ? 0xffffff : 0x1a1e24,
      map: plateTex, roughness: 0.35, metalness: 0.2,
    }),
  };

  // ===========================================================================
  // 1. RIG HIERARCHY: SWINGARM & REAR WHEEL
  // ===========================================================================
  const swing = makePivotFrame('Rig Basculante', 'Conjunto Basculante', SWINGARM_PIVOT, null, useBones);
  chassisPivot.add(swing.pivot);
  const swingContent = swing.content;

  const rearWheelSpin = buildWheelAssembly('Rig Rueda Trasera', {
    radius: REAR_RADIUS, tireWidth: 0.192, rimOuterR: 0.222, rimInnerR: 0.200,
    dualDisc: false, discR: 0.118, mats, useBone: useBones,
  });
  rearWheelSpin.position.set(0, REAR_RADIUS, REAR_AXLE_Z);
  swingContent.add(rearWheelSpin);

  // Rear sprocket (rotates WITH rear wheel!)
  const rearSprocket = new Mesh(new CylinderGeometry(0.112, 0.112, 0.009, 32), mats.darkGold);
  rearSprocket.name = 'Corona Trasera';
  rearSprocket.rotation.z = Math.PI / 2;
  rearSprocket.position.set(0.116, 0, 0);
  rearWheelSpin.add(rearSprocket);

  // Drive chain & swingarm beams
  const frontSprocketPos = [0.116, 0.385, -0.18];
  swingContent.add(makeBeam('Cadena Superior', [0.116, REAR_RADIUS + 0.104, REAR_AXLE_Z], [frontSprocketPos[0], frontSprocketPos[1] + 0.04, frontSprocketPos[2]], 0.014, 0.016, mats.titanium, false));
  swingContent.add(makeBeam('Cadena Inferior', [0.116, REAR_RADIUS - 0.104, REAR_AXLE_Z], [frontSprocketPos[0], frontSprocketPos[1] - 0.04, frontSprocketPos[2]], 0.014, 0.016, mats.titanium, false));

  for (const side of [-1, 1]) {
    const sx = side * 0.128;
    swingContent.add(makeBeam(`Basculante Inf ${side < 0 ? 'L' : 'R'}`, [sx * 0.92, SWINGARM_PIVOT[1], SWINGARM_PIVOT[2]], [sx, REAR_RADIUS, REAR_AXLE_Z], 0.030, 0.068, mats.frameMetal));
    swingContent.add(makeBeam(`Basculante Ref ${side < 0 ? 'L' : 'R'}`, [sx * 0.92, SWINGARM_PIVOT[1] + 0.055, SWINGARM_PIVOT[2] - 0.04], [sx, REAR_RADIUS + 0.035, REAR_AXLE_Z + 0.12], 0.024, 0.030, mats.frameMetal));
    const block = new Mesh(new BoxGeometry(0.024, 0.042, 0.058), mats.satinBlack);
    block.position.set(sx + side * 0.012, REAR_RADIUS, REAR_AXLE_Z);
    swingContent.add(block);
    // Paddock stand spool bobbin
    const spool = new Mesh(new CylinderGeometry(0.011, 0.011, 0.024, 12), mats.limeAccent);
    spool.rotation.z = Math.PI / 2;
    spool.position.set(sx + side * 0.030, REAR_RADIUS - 0.022, REAR_AXLE_Z + 0.095);
    swingContent.add(spool);
  }
  swingContent.add(makeBeam('Puente Basculante', [-0.11, 0.43, -0.32], [0.11, 0.43, -0.32], 0.06, 0.06, mats.frameMetal));

  const rearCal = new Mesh(new BoxGeometry(0.038, 0.048, 0.072), mats.satinBlack);
  rearCal.name = 'Caliper Trasero';
  rearCal.position.set(-0.118, REAR_RADIUS + 0.095, REAR_AXLE_Z + 0.065);
  swingContent.add(rearCal);

  // Braided rear brake line routing along right swingarm
  swingContent.add(new Mesh(buildTubeGeo([
    [-0.120, REAR_RADIUS + 0.10, REAR_AXLE_Z + 0.09],
    [-0.132, 0.41, -0.50],
    [-0.132, 0.45, -0.30],
    [-0.122, 0.44, -0.17],
  ], 0.0045, 8, { capped: false }), mats.hoseBlack));

  // Carbon rear hugger (moves with swingarm!)
  const hugger = new Mesh(buildSolidPanelGrid(buildRearHuggerGrid(), 0.006), mats.carbon);
  hugger.name = 'Guardabarros Trasero Carbono';
  hugger.castShadow = true;
  hugger.receiveShadow = true;
  swingContent.add(hugger);

  // Rear monoshock with pink coil spring (mounted on chassis)
  const shockTop = [0, 0.66, -0.22], shockBot = [0, 0.38, -0.32];
  chassisPivot.add(makeRod('Monoshock Cuerpo', shockTop, shockBot, 0.022, 0.016, mats.gold, 12));
  for (let i = 0; i < 6; i++) {
    const t = (i + 0.5) / 6;
    const coil = new Mesh(new TorusGeometry(0.030, 0.006, 8, 20), mats.limeAccent);
    coil.position.set(0, lerp(shockTop[1], shockBot[1], t), lerp(shockTop[2], shockBot[2], t));
    coil.rotation.x = Math.PI / 2 + 0.35;
    chassisPivot.add(coil);
  }

  // ===========================================================================
  // 2. RIG HIERARCHY: STEERING HEAD, USD FORKS, SUSPENSION TRAVEL & FRONT WHEEL
  // ===========================================================================
  const steerAxis = vNorm([0, STEER_PIVOT[1] - FRONT_RADIUS, STEER_PIVOT[2] - FRONT_AXLE_Z]);
  const steer = makePivotFrame('Rig Dirección', 'Conjunto Dirección', STEER_PIVOT, steerAxis, useBones);
  chassisPivot.add(steer.pivot);
  const steerContent = steer.content;

  // Fork travel slider (slides cleanly along exact fork axis inside steer.pivot!)
  const forkTravel = useBones ? new Bone() : new Object3D();
  forkTravel.name = 'Rig Suspensión Delantera';
  if (useBones) forkTravel.length = 0.25;
  steer.pivot.add(forkTravel);

  const forkContent = new Object3D();
  forkContent.name = 'Botellas Inferiores';
  forkContent.quaternion.copy(steer.invQ);
  forkContent.position.copy(steer.content.position);
  forkTravel.add(forkContent);

  // Front wheel spin pivot inside forkContent so it steers AND compresses AND spins!
  const frontWheelSpin = buildWheelAssembly('Rig Rueda Delantera', {
    radius: FRONT_RADIUS, tireWidth: 0.122, rimOuterR: 0.220, rimInnerR: 0.198,
    dualDisc: true, discR: 0.168, mats, useBone: useBones,
  });
  frontWheelSpin.position.set(0, FRONT_RADIUS, FRONT_AXLE_Z);
  forkContent.add(frontWheelSpin);

  const topClampY = 0.89, topClampZ = 0.435, botClampY = 0.72, botClampZ = 0.515;
  for (const side of [-1, 1]) {
    const fx = side * 0.104;
    // Upper USD gold anodized outer stanchions (fixed to steering clamps)
    steerContent.add(makeRod(
      `Horquilla USD ${side < 0 ? 'L' : 'R'}`,
      [fx, 0.54, 0.614], [fx, topClampY + 0.02, topClampZ - 0.01], 0.027, 0.029, mats.gold, 16
    ));
    const cap = new Mesh(new CylinderGeometry(0.018, 0.020, 0.016, 12), mats.limeAccent);
    cap.position.set(fx, topClampY + 0.026, topClampZ - 0.012);
    cap.rotation.x = -26 * DEG;
    steerContent.add(cap);

    // Lower chrome stanchions, axle feet & radial calipers (slide with forkTravel!)
    const foot = new Mesh(new BoxGeometry(0.036, 0.065, 0.055), mats.satinBlack);
    foot.position.set(fx, FRONT_RADIUS + 0.015, FRONT_AXLE_Z - 0.005);
    forkContent.add(foot);
    forkContent.add(makeRod(
      `Barra Cromo ${side < 0 ? 'L' : 'R'}`,
      [fx, FRONT_RADIUS + 0.04, FRONT_AXLE_Z - 0.02], [fx, 0.56, 0.605], 0.020, 0.020, mats.chrome, 16
    ));

    const cal = new Mesh(new BoxGeometry(0.042, 0.088, 0.062), mats.satinBlack);
    cal.name = `Caliper Delantero ${side < 0 ? 'L' : 'R'}`;
    cal.position.set(side * 0.088, FRONT_RADIUS + 0.055, FRONT_AXLE_Z - 0.145);
    cal.rotation.x = 0.45;
    forkContent.add(cal);
    const calBadge = new Mesh(new BoxGeometry(0.044, 0.018, 0.032), mats.redCal);
    calBadge.position.set(side * 0.088, FRONT_RADIUS + 0.058, FRONT_AXLE_Z - 0.148);
    calBadge.rotation.x = 0.45;
    forkContent.add(calBadge);

    // Front braided brake hose routing up from caliper to triple clamp
    steerContent.add(new Mesh(buildTubeGeo([
      [side * 0.095, FRONT_RADIUS + 0.095, FRONT_AXLE_Z - 0.135],
      [side * 0.128, 0.56, 0.595],
      [side * 0.125, 0.72, 0.52],
      [side * 0.095, 0.86, 0.45],
    ], 0.0045, 8, { capped: false }), mats.hoseBlack));
  }

  steerContent.add(makeBeam('Tija Superior', [-0.118, topClampY, topClampZ], [0.118, topClampY, topClampZ], 0.055, 0.024, mats.frameMetal));
  steerContent.add(makeBeam('Tija Inferior', [-0.118, botClampY, botClampZ], [0.118, botClampY, botClampZ], 0.058, 0.032, mats.frameMetal));
  steerContent.add(makeRod('Columna Dirección', [0, botClampY - 0.02, botClampZ - 0.04], [0, topClampY + 0.01, topClampZ - 0.04], 0.024, 0.024, mats.frameMetal, 12));
  steerContent.add(makeRod('Amortiguador Dirección', [-0.085, topClampY + 0.022, topClampZ + 0.025], [0.085, topClampY + 0.022, topClampZ + 0.025], 0.009, 0.009, mats.gold, 10, false));

  // Front carbon fender (moves with forkTravel!)
  const frontFender = new Mesh(buildSolidPanelGrid(buildFrontFenderGrid(), 0.006), mats.carbon);
  frontFender.name = 'Guardabarros Delantero Carbono';
  frontFender.castShadow = true;
  frontFender.receiveShadow = true;
  forkContent.add(frontFender);

  // Clip-on handlebars, throttle twist, switch cubes & articulated brake/clutch levers
  let brakeLeverPivot = null, clutchLeverPivot = null, throttleGripPivot = null;
  for (const side of [-1, 1]) {
    const barStart = [side * 0.115, 0.875, 0.43];
    const barEnd = [side * 0.345, 0.835, 0.36];
    steerContent.add(makeRod(`Semimanillar ${side < 0 ? 'L' : 'R'}`, barStart, barEnd, 0.012, 0.012, mats.frameMetal, 10));

    // Switch cube housing with red starter/kill accent on right
    const swCube = new Mesh(new BoxGeometry(0.038, 0.044, 0.040), mats.satinBlack);
    swCube.position.set(side * 0.195, 0.862, 0.406);
    steerContent.add(swCube);
    if (side > 0) {
      const killBtn = new Mesh(new BoxGeometry(0.016, 0.012, 0.014), mats.redCal);
      killBtn.position.set(side * 0.195, 0.876, 0.388);
      steerContent.add(killBtn);
    }

    // Rubber grip (right side wraps inside throttleGripPivot so it twists!)
    const gripStart = [side * 0.220, 0.858, 0.398];
    if (side > 0) {
      const thr = makePivotFrame('Rig Acelerador', 'Acelerador Marco', gripStart, null, useBones);
      steerContent.add(thr.pivot);
      thr.content.add(makeRod('Puño Acelerador R', gripStart, barEnd, 0.017, 0.017, mats.seat, 12));
      const thrRing = new Mesh(new TorusGeometry(0.017, 0.0025, 8, 16), mats.limeAccent);
      thrRing.position.set(gripStart[0] + 0.008, gripStart[1], gripStart[2]);
      thrRing.rotation.y = Math.PI / 2 - 0.3;
      thr.content.add(thrRing);
      throttleGripPivot = thr.pivot;
    } else {
      steerContent.add(makeRod('Puño L', gripStart, barEnd, 0.017, 0.017, mats.seat, 12));
    }

    // CNC Bar-end weight
    const capEnd = new Mesh(new CylinderGeometry(0.016, 0.016, 0.018, 12), mats.titanium);
    capEnd.position.set(barEnd[0] + side * 0.010, barEnd[1] - 0.002, barEnd[2] - 0.003);
    capEnd.rotation.z = Math.PI / 2;
    steerContent.add(capEnd);

    // Articulated brake & clutch levers
    const lOrigin = [side * 0.195, 0.855, 0.445];
    const lPivot = makePivotFrame(side < 0 ? 'Rig Palanca Embrague' : 'Rig Palanca Freno', `Palanca ${side < 0 ? 'L' : 'R'}`, lOrigin, null, useBones);
    steerContent.add(lPivot.pivot);
    lPivot.content.add(makeRod(side < 0 ? 'Palanca Embrague' : 'Palanca Freno', lOrigin, [side * 0.325, 0.836, 0.415], 0.006, 0.004, mats.titanium, 8, false));
    if (side < 0) clutchLeverPivot = lPivot.pivot;
    else brakeLeverPivot = lPivot.pivot;
  }

  // Brake fluid reservoir cup on right bar
  const cup = new Mesh(new CylinderGeometry(0.017, 0.017, 0.030, 12), mats.windscreen);
  cup.position.set(0.20, 0.915, 0.43);
  steerContent.add(cup);

  // ===========================================================================
  // 3. TWIN-SPAR FRAME, INLINE-4 ENGINE, RADIATOR & FRAME SLIDERS
  // ===========================================================================
  for (const side of [-1, 1]) {
    chassisPivot.add(new Mesh(buildTubeGeo([
      [side * 0.068, 0.85, 0.42], [side * 0.168, 0.78, 0.24],
      [side * 0.194, 0.66, 0.02], [side * 0.162, 0.50, -0.14],
      [side * 0.142, 0.42, -0.17],
    ], [0.024, 0.032, 0.034, 0.028, 0.024], 10), mats.frameMetal));

    chassisPivot.add(makeRod(`Subchasis Inf ${side < 0 ? 'L' : 'R'}`, [side * 0.125, 0.59, -0.14], [side * 0.095, 0.86, -0.58], 0.013, 0.011, mats.frameMetal, 8));
    chassisPivot.add(makeRod(`Subchasis Sup ${side < 0 ? 'L' : 'R'}`, [side * 0.130, 0.73, -0.15], [side * 0.088, 0.94, -0.66], 0.012, 0.010, mats.limeAccent, 8));

    // Crash-bobbin frame slider protruding cleanly from mid fairing
    const slider = new Mesh(new CylinderGeometry(0.022, 0.024, 0.062, 16), mats.satinBlack);
    slider.name = `Tope Caída ${side < 0 ? 'L' : 'R'}`;
    slider.rotation.z = Math.PI / 2;
    slider.position.set(side * 0.242, 0.535, 0.14);
    chassisPivot.add(slider);
    const sliderRing = new Mesh(new TorusGeometry(0.020, 0.003, 8, 16), mats.limeAccent);
    sliderRing.rotation.y = Math.PI / 2;
    sliderRing.position.set(side * 0.273, 0.535, 0.14);
    chassisPivot.add(sliderRing);
  }

  const engineBlock = new Mesh(new BoxGeometry(0.32, 0.34, 0.40), mats.engineDark);
  engineBlock.name = 'Bloque Motor I4';
  engineBlock.position.set(0, 0.45, 0.02);
  engineBlock.castShadow = true;
  engineBlock.receiveShadow = true;
  chassisPivot.add(engineBlock);

  const cylHead = new Mesh(new BoxGeometry(0.33, 0.15, 0.22), mats.frameMetal);
  cylHead.position.set(0, 0.65, 0.14);
  cylHead.rotation.x = 0.42;
  chassisPivot.add(cylHead);

  for (const side of [-1, 1]) {
    const cover = new Mesh(new CylinderGeometry(0.088, 0.092, 0.055, 22), mats.satinBlack);
    cover.rotation.z = Math.PI / 2;
    cover.position.set(side * 0.168, 0.39, -0.02);
    chassisPivot.add(cover);
    const trimRing = new Mesh(new TorusGeometry(0.072, 0.004, 8, 22), mats.limeAccent);
    trimRing.rotation.y = Math.PI / 2;
    trimRing.position.set(side * 0.197, 0.39, -0.02);
    chassisPivot.add(trimRing);
  }

  const rad = new Mesh(new BoxGeometry(0.33, 0.26, 0.036), mats.satinBlack);
  rad.name = 'Radiador';
  rad.position.set(0, 0.46, 0.36);
  rad.rotation.x = -0.34;
  chassisPivot.add(rad);

  // ===========================================================================
  // 4. SCULPTED BLACK BODYWORK, BADGES, RIVETS, TFT DASH & MIRRORS
  // ===========================================================================
  const tank = new Mesh(buildFuelTankGeo(), mats.glossBlack);
  tank.name = 'Tanque Combustible';
  tank.castShadow = true;
  tank.receiveShadow = true;
  chassisPivot.add(tank);

  const tankSpine = new Mesh(new BoxGeometry(0.068, 0.014, 0.44), mats.carbon);
  tankSpine.position.set(0, 1.115, 0.13);
  tankSpine.rotation.x = 0.06;
  chassisPivot.add(tankSpine);

  // Carbon knee/fishbone tank pad near seat nose
  const tankPad = new Mesh(new BoxGeometry(0.076, 0.012, 0.125), mats.carbon);
  tankPad.position.set(0, 0.96, -0.085);
  tankPad.rotation.x = 0.92;
  chassisPivot.add(tankPad);

  const fuelCap = new Mesh(new CylinderGeometry(0.044, 0.046, 0.014, 20), mats.titanium);
  fuelCap.position.set(0, 1.124, 0.18);
  fuelCap.rotation.x = 0.10;
  chassisPivot.add(fuelCap);

  for (const side of [-1, 1]) {
    const tankDecal = new Mesh(new BoxGeometry(0.004, 0.042, 0.165), mats.badgeKawa);
    tankDecal.position.set(side * 0.194, 0.99, 0.14);
    tankDecal.rotation.y = side * (Math.PI / 2 - 0.10);
    chassisPivot.add(tankDecal);
  }

  const seat = new Mesh(buildSeatGeo(), mats.seat);
  seat.name = 'Asiento Piloto';
  seat.castShadow = true;
  seat.receiveShadow = true;
  chassisPivot.add(seat);

  const underSeat = new Mesh(buildUnderSeatGeo(), mats.glossBlack);
  underSeat.name = 'Tapas Bajo Asiento';
  underSeat.castShadow = true;
  underSeat.receiveShadow = true;
  chassisPivot.add(underSeat);

  const tail = new Mesh(buildTailCowlGeo(), mats.glossBlack);
  tail.name = 'Colín Trasero';
  tail.castShadow = true;
  tail.receiveShadow = true;
  chassisPivot.add(tail);

  for (const side of [-1, 1]) {
    chassisPivot.add(makeRod(`Franja Colín ${side < 0 ? 'L' : 'R'}`, [side * 0.130, 0.91, -0.49], [side * 0.056, 1.055, -0.90], 0.0055, 0.003, mats.limeAccent, 8, false));
  }

  const tailLight = new Mesh(new BoxGeometry(0.115, 0.022, 0.036), mats.tailLed);
  tailLight.name = 'LED Stop';
  tailLight.position.set(0, 1.028, -0.965);
  tailLight.rotation.x = -0.35;
  chassisPivot.add(tailLight);

  chassisPivot.add(makeBeam('Portaplacas', [0, 0.99, -0.87], [0, 0.84, -1.00], 0.028, 0.014, mats.satinBlack, false));
  const plate = new Mesh(new BoxGeometry(0.175, 0.098, 0.006), mats.plateMat);
  plate.name = 'Placa';
  plate.position.set(0, 0.815, -1.015);
  plate.rotation.x = -0.58;
  chassisPivot.add(plate);
  for (const side of [-1, 1]) {
    const rb = new Mesh(new BoxGeometry(0.034, 0.010, 0.012), mats.amberLed);
    rb.position.set(side * 0.105, 0.875, -0.985);
    chassisPivot.add(rb);
  }

  for (const side of [-1, 1]) {
    const nose = new Mesh(buildSolidPanelGrid(buildNoseCowlGrid(side), 0.012, { flip: side < 0 }), mats.glossBlack);
    nose.name = `Carenado Frontal ${side < 0 ? 'L' : 'R'}`;
    nose.castShadow = true;
    nose.receiveShadow = true;
    chassisPivot.add(nose);

    const fairing = new Mesh(buildSolidPanelGrid(buildSideFairingGrid(side), 0.011, { flip: side < 0 }), mats.glossBlack);
    fairing.name = `Carenado Lateral ${side < 0 ? 'L' : 'R'}`;
    fairing.castShadow = true;
    fairing.receiveShadow = true;
    chassisPivot.add(fairing);

    // Side fairing cooling vent louvers
    for (let g = 0; g < 3; g++) {
      const gill = makeBeam(`Branquia ${side < 0 ? 'L' : 'R'}${g}`, [side * 0.226, 0.56 - g * 0.045, 0.26 - g * 0.03], [side * 0.208, 0.54 - g * 0.045, 0.10 - g * 0.03], 0.010, 0.016, mats.satinBlack, false);
      chassisPivot.add(gill);
    }

    chassisPivot.add(makeBeam(`Quilla Carbono ${side < 0 ? 'L' : 'R'}`, [side * 0.155, 0.27, 0.30], [side * 0.145, 0.31, -0.22], 0.018, 0.088, mats.carbon));
    chassisPivot.add(makeRod(`Franja Lateral ${side < 0 ? 'L' : 'R'}`, [side * 0.232, 0.72, 0.56], [side * 0.205, 0.44, -0.10], 0.006, 0.0038, mats.limeAccent, 8, false));

    const sideBadge = new Mesh(new BoxGeometry(0.004, 0.044, 0.19), mats.badgeNinja);
    sideBadge.position.set(side * 0.244, 0.625, 0.34);
    sideBadge.rotation.y = side * (Math.PI / 2 - 0.04);
    sideBadge.rotation.z = -0.05;
    chassisPivot.add(sideBadge);

    const wing = new Mesh(buildWingletGeo(side), mats.carbon);
    wing.name = `Alerón Aero ${side < 0 ? 'L' : 'R'}`;
    wing.castShadow = true;
    chassisPivot.add(wing);

    // Windscreen fairing mounting rivets (3 per side)
    for (const [rx, ry, rz] of [[0.142, 0.945, 0.69], [0.165, 0.995, 0.58], [0.178, 1.045, 0.46]]) {
      const bolt = new Mesh(new CylinderGeometry(0.006, 0.006, 0.008, 8), mats.titanium);
      bolt.rotation.z = Math.PI / 2;
      bolt.position.set(side * rx, ry, rz);
      chassisPivot.add(bolt);
    }
  }

  // Toma Ram-Air y faros afilados, pegados a la nariz
  for (const side of [-1, 1]) {
    const patch = (name, mat, corners, lift) => {
      const m = new Mesh(buildSolidPanelGrid(buildNosePatchGrid(side, corners, lift), 0.004, { flip: side < 0 }), mat);
      m.name = `${name} ${side < 0 ? 'L' : 'R'}`;
      chassisPivot.add(m);
    };
    patch('Toma Ram-Air', mats.satinBlack, [[0, 0.55], [0.75, 0.75], [0.95, 1.45], [0, 1.25]], 0.010);
    patch('Borde Ram-Air', mats.limeAccent, [[0, 0.45], [0.75, 0.66], [0.75, 0.75], [0, 0.55]], 0.012);
    patch('Faro', mats.headlightLed, [[1.05, 1.15], [2.25, 1.35], [2.45, 1.95], [1.15, 1.55]], 0.012);
    patch('Ceja DRL', mats.drlLed, [[1.1, 1.66], [2.5, 2.08], [2.55, 2.2], [1.1, 1.78]], 0.012);
  }

  const screen = new Mesh(buildSolidPanelGrid(buildWindscreenGrid(), 0.005), mats.windscreen);
  screen.name = 'Cúpula Ahumada';
  chassisPivot.add(screen);

  // TFT Instrument cluster
  const tftFrame = new Mesh(new BoxGeometry(0.148, 0.082, 0.018), mats.satinBlack);
  tftFrame.position.set(0, 0.955, 0.56);
  tftFrame.rotation.x = -0.58;
  chassisPivot.add(tftFrame);
  const tftScreen = new Mesh(new BoxGeometry(0.132, 0.068, 0.004), mats.tftMat);
  tftScreen.position.set(0, 0.959, 0.551);
  tftScreen.rotation.x = -0.58;
  chassisPivot.add(tftScreen);

  // Aero Mirrors with integrated amber blinkers
  for (const side of [-1, 1]) {
    const mirrorPos = [side * 0.345, 1.045, 0.64];
    chassisPivot.add(makeBeam(`Espejo Brazo ${side < 0 ? 'L' : 'R'}`, [side * 0.155, 0.945, 0.68], mirrorPos, 0.018, 0.022, mats.satinBlack));
    const housing = new Mesh(new BoxGeometry(0.115, 0.062, 0.036), mats.glossBlack);
    housing.position.set(mirrorPos[0] + side * 0.035, mirrorPos[1] + 0.01, mirrorPos[2]);
    housing.rotation.y = side * -0.25;
    chassisPivot.add(housing);
    const glass = new Mesh(new BoxGeometry(0.102, 0.050, 0.004), mats.mirrorGlass);
    glass.position.set(mirrorPos[0] + side * 0.035, mirrorPos[1] + 0.01, mirrorPos[2] - 0.019);
    glass.rotation.y = side * -0.25;
    chassisPivot.add(glass);
    const blinker = new Mesh(new BoxGeometry(0.068, 0.008, 0.006), mats.amberLed);
    blinker.position.set(mirrorPos[0] + side * 0.035, mirrorPos[1] + 0.01, mirrorPos[2] + 0.019);
    blinker.rotation.y = side * -0.25;
    chassisPivot.add(blinker);
  }

  // ===========================================================================
  // 5. TITANIUM 4-INTO-1 HEADERS, HEAT SHIELD & CARBON SLIP-ON EXHAUST
  // ===========================================================================
  for (const hx of [-0.095, -0.032, 0.032, 0.095]) {
    const header = new Mesh(buildTubeGeo([
      [hx, 0.56, 0.25], [hx * 0.95, 0.36, 0.31], [hx * 0.85, 0.22, 0.16],
      [hx * 0.35 - 0.07, 0.21, -0.08], [-0.14, 0.22, -0.26],
    ], 0.017, 10), mats.titanium);
    header.castShadow = true;
    chassisPivot.add(header);
  }

  chassisPivot.add(new Mesh(buildTubeGeo([
    [-0.14, 0.22, -0.24], [-0.175, 0.28, -0.38], [-0.195, 0.39, -0.49],
  ], [0.028, 0.030, 0.032], 12), mats.titanium));

  const muffA = [-0.195, 0.39, -0.49], muffB = [-0.205, 0.58, -0.84];
  chassisPivot.add(makeRod('Escape Carbono', muffA, muffB, 0.048, 0.056, mats.carbon, 18));
  // Titanium mounting strap bands on muffler
  chassisPivot.add(makeRod('Escape Abrazadera 1', [-0.197, 0.425, -0.555], [-0.198, 0.435, -0.573], 0.052, 0.053, mats.titanium, 18));
  chassisPivot.add(makeRod('Escape Abrazadera 2', [-0.203, 0.545, -0.775], [-0.204, 0.555, -0.793], 0.057, 0.058, mats.titanium, 18));
  chassisPivot.add(makeRod('Escape Punta Titanio', muffB, [-0.207, 0.608, -0.892], 0.056, 0.044, mats.titanium, 18));
  chassisPivot.add(makeRod('Escape Boca', [-0.206, 0.602, -0.880], [-0.208, 0.614, -0.900], 0.034, 0.032, mats.satinBlack, 14, false));

  // Exhaust hanger bracket from right passenger subframe down to muffler clamp
  chassisPivot.add(makeBeam('Soporte Escape', [-0.185, 0.66, -0.58], [-0.204, 0.55, -0.78], 0.012, 0.024, mats.frameMetal));

  // ===========================================================================
  // 6. REARSETS, CARBON HEEL GUARDS, SHIFT PEDAL & KICKSTAND RIG
  // ===========================================================================
  let shiftPedalPivot = null;
  for (const side of [-1, 1]) {
    const pegBase = [side * 0.162, 0.42, -0.24];
    const pegTip = [side * 0.258, 0.42, -0.24];
    chassisPivot.add(makeBeam(`Estribera Soporte ${side < 0 ? 'L' : 'R'}`, [side * 0.145, 0.45, -0.18], pegBase, 0.016, 0.028, mats.frameMetal));
    chassisPivot.add(makeRod(`Estribera ${side < 0 ? 'L' : 'R'}`, pegBase, pegTip, 0.010, 0.010, mats.titanium, 8));
    chassisPivot.add(makeRod(`Estribera Pasajero ${side < 0 ? 'L' : 'R'}`, [side * 0.115, 0.78, -0.45], [side * 0.185, 0.66, -0.58], 0.008, 0.008, mats.frameMetal, 8));
    // Carbon heel guard plate
    const heel = new Mesh(new BoxGeometry(0.006, 0.068, 0.095), mats.carbon);
    heel.position.set(side * 0.172, 0.468, -0.265);
    heel.rotation.x = 0.25;
    chassisPivot.add(heel);
  }

  // Articulated gear shift pedal + linkage rod on left side (+X)
  const shiftF = makePivotFrame('Rig Pedal Cambios', 'Pedal Cambios', [0.162, 0.42, -0.24], null, useBones);
  chassisPivot.add(shiftF.pivot);
  shiftF.content.add(makeBeam('Palanca Cambios', [0.185, 0.415, -0.23], [0.195, 0.395, -0.10], 0.010, 0.012, mats.titanium, false));
  shiftF.content.add(makeRod('Punta Cambios', [0.195, 0.395, -0.10], [0.232, 0.395, -0.10], 0.008, 0.008, mats.seat, 8, false));
  chassisPivot.add(makeRod('Varilla Cambios', [0.165, 0.415, -0.16], [0.155, 0.44, -0.02], 0.004, 0.004, mats.limeAccent, 8, false));
  shiftPedalPivot = shiftF.pivot;

  // Rear brake pedal on right side (-X)
  chassisPivot.add(makeBeam('Pedal Freno Trasero', [-0.185, 0.415, -0.23], [-0.195, 0.395, -0.11], 0.010, 0.012, mats.titanium, false));

  // Kickstand pivot hinged at lower left frame mount
  const radLean = Math.abs(leanDeg) * DEG;
  const leanSign = leanDeg < 0 ? -1 : leanDeg > 0 ? 1 : 0;
  const ksFootX = 0.305;
  const ksDrop = leanSign * ksFootX * Math.sin(radLean);
  const ksFoot = [ksFootX, 0.008 + Math.max(0, -ksDrop), -0.05];

  const ks = makePivotFrame('Rig Pata Lateral', 'Conjunto Pata', KICKSTAND_PIVOT, null, useBones);
  chassisPivot.add(ks.pivot);
  ks.content.add(makeRod('Pata Lateral', KICKSTAND_PIVOT, ksFoot, 0.011, 0.009, mats.satinBlack, 10));
  const ksPad = new Mesh(new BoxGeometry(0.052, 0.010, 0.068), mats.satinBlack);
  ksPad.name = 'Base Pata Lateral';
  ksPad.position.set(ksFoot[0], ksFoot[1] - 0.003, ksFoot[2]);
  if (leanDeg !== 0) ksPad.rotation.z = -leanSign * radLean;
  ks.content.add(ksPad);

  // Subtle parked lean around contact line
  if (leanDeg !== 0) {
    chassisPivot.rotation.z = leanSign * radLean;
    chassisPivot.position.y = 0.002;
  }

  const rig = {
    chassisPivot,
    steeringPivot: steer.pivot,
    steerRestQuat: steer.restQuat,
    frontForkTravel: forkTravel,
    frontWheelSpin,
    swingarmPivot: swing.pivot,
    rearWheelSpin,
    kickstandPivot: ks.pivot,
    brakeLeverPivot,
    clutchLeverPivot,
    throttleGripPivot,
    shiftPedalPivot,
  };

  const clips = buildKawasakiClips(rig, leanDeg);
  const skeleton = useBones ? new Skeleton(Object.values(rig).filter((o) => o?.isBone)) : null;

  return {
    root,
    frontWheel: frontWheelSpin,
    rearWheel: rearWheelSpin,
    rig,
    skeleton,
    clips,
    mats,
  };
}
