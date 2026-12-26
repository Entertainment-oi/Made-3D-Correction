import {
  Object3D,
  Mesh,
  Geometry,
  StandardMaterial,
  PointLight,
  BoxGeometry,
  CylinderGeometry,
  Texture,
  Vec3,
  Quat,
  Mat4,
} from '../../../made3d.module.js';
import { AnimationClip } from '../../../src/modules/animation.js';
import { Bone, Skeleton, SkinnedMesh } from '../../../src/modules/rigging.js';
import { buildUndressClip } from './madeBikerClips.js';
import { buildKawasakiNinja } from './kawasakiBike.js';

export const MADE_HEAD_YAW_DEG = 50;
export const MADE_HEAD_YAW_RAD = (MADE_HEAD_YAW_DEG * Math.PI) / 180;
export const MADE_HEAD_SIZE = 0.22;

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const gauss = (x, mu, sigma) => {
  const d = (x - mu) / sigma;
  return Math.exp(-0.5 * d * d);
};
const hexToRgb = (hex) => [
  ((hex >> 16) & 255) / 255,
  ((hex >> 8) & 255) / 255,
  (hex & 255) / 255,
];
const mulRgb = (rgb, s) => [clamp01(rgb[0] * s), clamp01(rgb[1] * s), clamp01(rgb[2] * s)];
const mixRgb = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const lerpP = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const vSub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const vAdd = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const vScale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const vDot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const vCross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const vLen = (a) => Math.hypot(a[0], a[1], a[2]);
const vNorm = (a) => {
  const l = vLen(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const vecToObj = (v) => ({ x: v[0], y: v[1], z: v[2] });

const smin = (a, b, k) => {
  if (k <= 1e-6) return a < b ? a : b;
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
const smax = (a, b, k) => -smin(-a, -b, k);

function sdEllipsoid(px, py, pz, cx, cy, cz, rx, ry, rz) {
  const dx = (px - cx) / rx;
  const dy = (py - cy) / ry;
  const dz = (pz - cz) / rz;
  const k0 = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (k0 < 1e-8) return -Math.min(rx, ry, rz);
  const dx2 = dx / rx, dy2 = dy / ry, dz2 = dz / rz;
  const k1 = Math.sqrt(dx2 * dx2 + dy2 * dy2 + dz2 * dz2);
  return (k0 * (k0 - 1)) / Math.max(1e-8, k1);
}

function sdTaperedCapsule(px, py, pz, ax, ay, az, bx, by, bz, ra, rb) {
  const bax = bx - ax, bay = by - ay, baz = bz - az;
  const pax = px - ax, pay = py - ay, paz = pz - az;
  const l2 = bax * bax + bay * bay + baz * baz;
  const t = l2 > 1e-10 ? clamp01((pax * bax + pay * bay + paz * baz) / l2) : 0;
  const cx = ax + bax * t, cy = ay + bay * t, cz = az + baz * t;
  const r = ra + (rb - ra) * t;
  return Math.hypot(px - cx, py - cy, pz - cz) - r;
}

function quatFromBasis(xx, xy, xz, yx, yy, yz, zx, zy, zz) {
  const m00 = xx, m01 = yx, m02 = zx;
  const m10 = xy, m11 = yy, m12 = zy;
  const m20 = xz, m21 = yz, m22 = zz;
  const trace = m00 + m11 + m22;
  let x, y, z, w;
  if (trace > 0) {
    const s = 0.5 / Math.sqrt(trace + 1.0);
    w = 0.25 / s;
    x = (m21 - m12) * s;
    y = (m02 - m20) * s;
    z = (m10 - m01) * s;
  } else if (m00 > m11 && m00 > m22) {
    const s = 2.0 * Math.sqrt(1.0 + m00 - m11 - m22);
    w = (m21 - m12) / s;
    x = 0.25 * s;
    y = (m01 + m10) / s;
    z = (m02 + m20) / s;
  } else if (m11 > m22) {
    const s = 2.0 * Math.sqrt(1.0 + m11 - m00 - m22);
    w = (m02 - m20) / s;
    x = (m01 + m10) / s;
    y = 0.25 * s;
    z = (m12 + m21) / s;
  } else {
    const s = 2.0 * Math.sqrt(1.0 + m22 - m00 - m11);
    w = (m10 - m01) / s;
    x = (m02 + m20) / s;
    y = (m12 + m21) / s;
    z = 0.25 * s;
  }
  const q = new Quat(x, y, z, w);
  q.normalize();
  return q;
}

/**
 * Generates a crisp 512x512 Made3D logo texture on a deep black background,
 * matching public/icon.svg (lavender-blue-violet outer hexagon + golden 3D cube).
 */
export function createMadeLogoCubeTexture(doc = typeof document !== 'undefined' ? document : null) {
  if (!doc || typeof doc.createElement !== 'function') return null;
  const size = 512;
  const cv = doc.createElement('canvas');
  cv.width = size;
  cv.height = size;
  const ctx = cv.getContext?.('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#06070a';
  ctx.fillRect(0, 0, size, size);

  const bgGlow = ctx.createRadialGradient(size * 0.5, size * 0.5, 18, size * 0.5, size * 0.5, size * 0.56);
  bgGlow.addColorStop(0, 'rgba(245, 158, 11, 0.08)');
  bgGlow.addColorStop(0.5, 'rgba(91, 120, 189, 0.05)');
  bgGlow.addColorStop(1, 'rgba(0, 0, 0, 0.28)');
  ctx.fillStyle = bgGlow;
  ctx.fillRect(0, 0, size, size);

  const pad = 20;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 4;
  ctx.strokeRect(pad, pad, size - pad * 2, size - pad * 2);

  // Subtle inner metallic bevel frame & crisp corner accents
  ctx.strokeStyle = 'rgba(199, 210, 242, 0.08)';
  ctx.lineWidth = 2;
  ctx.strokeRect(pad + 12, pad + 12, size - (pad + 12) * 2, size - (pad + 12) * 2);

  ctx.save();
  ctx.translate(56, 56);
  ctx.scale(6.25, 6.25);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 3.2;

  const drawPoly = (pts) => {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    ctx.stroke();
  };

  const outerGrad = ctx.createLinearGradient(8, 6, 56, 58);
  outerGrad.addColorStop(0, '#dbeafe');
  outerGrad.addColorStop(0.50, '#6483d4');
  outerGrad.addColorStop(1, '#8b68c4');
  ctx.strokeStyle = outerGrad;
  ctx.shadowColor = 'rgba(129, 140, 248, 0.44)';
  ctx.shadowBlur = 16;
  drawPoly([
    [32, 7],
    [53.65, 19.5],
    [53.65, 44.5],
    [32, 57],
    [10.35, 44.5],
    [10.35, 19.5],
  ]);

  const cubeGrad = ctx.createLinearGradient(19, 18, 45, 46);
  cubeGrad.addColorStop(0, '#fef08a');
  cubeGrad.addColorStop(0.45, '#f59e0b');
  cubeGrad.addColorStop(1, '#c2410c');
  ctx.strokeStyle = cubeGrad;
  ctx.shadowColor = 'rgba(245, 158, 11, 0.62)';
  ctx.shadowBlur = 18;

  drawPoly([[21.61, 26], [32, 32], [32, 44], [21.61, 38]]);
  drawPoly([[32, 32], [42.39, 26], [42.39, 38], [32, 44]]);
  drawPoly([[32, 20], [42.39, 26], [32, 32], [21.61, 26]]);
  ctx.restore();

  const tex = new Texture(cv);
  tex.name = 'Logo Made3D (Cabeza)';
  // BoxGeometry maps UV v=1 to top of each face -> flipY=true renders the logo right-side up!
  tex.flipY = true;
  tex.needsUpdate = true;
  return tex;
}

/** Normal maps procedurales: se calcula un relieve h(px, py) y de él salen las normales. */
function createMadeNormalTexture(doc, name, width, height, heightFn) {
  const cv = doc?.createElement?.('canvas');
  if (!cv) return null;
  cv.width = width;
  cv.height = height;
  const ctx = cv.getContext?.('2d');
  if (!ctx?.createImageData) return null;
  const h = new Float32Array(width * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) h[y * width + x] = heightFn(x, y);
  const img = ctx.createImageData(width, height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dx = h[y * width + (x + 1) % width] - h[y * width + (x + width - 1) % width];
      const dy = h[((y + 1) % height) * width + x] - h[((y + height - 1) % height) * width + x];
      const len = Math.hypot(dx, dy, 1);
      img.data.set([127.5 - 127.5 * dx / len, 127.5 - 127.5 * dy / len, 127.5 + 127.5 / len, 255], (y * width + x) * 4);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new Texture(cv, { colorSpace: 'linear', flipY: false });
  tex.name = name;
  tex.needsUpdate = true;
  return tex;
}

// granos de cuero: celdas irregulares que se repiten sin costura (n celdas por lado)
function leatherHeight(x, y, size, n, depth) {
  const c = size / n;
  let f1 = 1e9, f2 = 1e9;
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const gx = Math.floor(x / c) + i, gy = Math.floor(y / c) + j;
      const k = ((gx + n) % n) * 127.1 + ((gy + n) % n) * 311.7;
      const rx = Math.abs(Math.sin(k) * 43758.5) % 1, ry = Math.abs(Math.sin(k + 9.2) * 24634.6) % 1;
      const d = Math.hypot(x - (gx + rx) * c, y - (gy + ry) * c) / c;
      if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
    }
  }
  return depth * Math.min(1, (f2 - f1) * 2.2);
}

// cuerpo: 256 px = 0.5 m de ancho; en vertical 512 px = 1 unidad de V (4 unidades en total)
function bodyFabricHeight(x, y) {
  const v = y / 512;
  const tau = Math.PI * 2;
  if (v < 0.245) return 0;                                                        // botas: liso
  if (v < 0.93) return 0.32 * Math.sin(tau * (x + y) / 8) + 0.10 * Math.sin(tau * x / 4); // pantalón: sarga diagonal
  if (v < 1.8) return 0.13 * Math.sin((Math.PI * 2 * x) / 4) + 0.07 * Math.sin((Math.PI * 2 * y) / 4) * Math.sin((Math.PI * 2 * x) / 8); // manga larga: punto fino
  return leatherHeight(x, y, 256, 32, 0.55);                                      // manos: poros de piel
}

function ensureOutwardWinding(positions, indices) {
  let vol6 = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 3, b = indices[i + 1] * 3, c = indices[i + 2] * 3;
    const ax = positions[a], ay = positions[a + 1], az = positions[a + 2];
    const bx = positions[b], by = positions[b + 1], bz = positions[b + 2];
    const cx = positions[c], cy = positions[c + 1], cz = positions[c + 2];
    vol6 +=
      ax * (by * cz - bz * cy) +
      ay * (bz * cx - bx * cz) +
      az * (bx * cy - by * cx);
  }
  if (vol6 < 0) {
    for (let i = 0; i < indices.length; i += 3) {
      const tmp = indices[i + 1];
      indices[i + 1] = indices[i + 2];
      indices[i + 2] = tmp;
    }
  }
}

/**
 * Enforces globally consistent outward winding across EVERY connected triangle
 * of a closed manifold mesh via edge-adjacency BFS + signed-volume check!
 * Guarantees 0 flipped/culled faces anywhere on the surface!
 */
function fixManifoldConsistentWinding(positions, indices) {
  const triCount = indices.length / 3;
  // Map undirected edge -> list of { tri, a, b } where a->b is directed order inside tri
  const edgeMap = new Map();
  for (let t = 0; t < triCount; t++) {
    const v0 = indices[t * 3], v1 = indices[t * 3 + 1], v2 = indices[t * 3 + 2];
    for (const [a, b] of [[v0, v1], [v1, v2], [v2, v0]]) {
      const lo = a < b ? a : b;
      const hi = a < b ? b : a;
      const key = lo * 262144 + hi;
      let list = edgeMap.get(key);
      if (!list) { list = []; edgeMap.set(key, list); }
      list.push({ t, a, b });
    }
  }

  const visited = new Uint8Array(triCount);
  const queue = new Int32Array(triCount);

  for (let start = 0; start < triCount; start++) {
    if (visited[start]) continue;
    let qh = 0, qt = 0;
    visited[start] = 1;
    queue[qt++] = start;
    const compTris = [];

    while (qh < qt) {
      const t = queue[qh++];
      compTris.push(t);
      const v0 = indices[t * 3], v1 = indices[t * 3 + 1], v2 = indices[t * 3 + 2];
      for (const [a, b] of [[v0, v1], [v1, v2], [v2, v0]]) {
        const lo = a < b ? a : b;
        const hi = a < b ? b : a;
        const list = edgeMap.get(lo * 262144 + hi);
        if (!list || list.length !== 2) continue;
        const other = list[0].t === t ? list[1] : list[0];
        if (visited[other.t]) continue;
        // For consistent manifold orientation, shared edge MUST be traversed in OPPOSITE order!
        if (other.a === a && other.b === b) {
          const ot = other.t * 3;
          const tmp = indices[ot + 1];
          indices[ot + 1] = indices[ot + 2];
          indices[ot + 2] = tmp;
          // Update stored edge orientation inside edgeMap for other.t
          const ov0 = indices[ot], ov1 = indices[ot + 1], ov2 = indices[ot + 2];
          for (const [oa, ob] of [[ov0, ov1], [ov1, ov2], [ov2, ov0]]) {
            const olo = oa < ob ? oa : ob;
            const ohi = oa < ob ? ob : oa;
            const ol = edgeMap.get(olo * 262144 + ohi);
            if (!ol) continue;
            for (const entry of ol) {
              if (entry.t === other.t) { entry.a = oa; entry.b = ob; }
            }
          }
        }
        visited[other.t] = 1;
        queue[qt++] = other.t;
      }
    }

    // Verify signed volume of this entire connected component is strictly positive (outward!)
    let vol6 = 0;
    for (let i = 0; i < compTris.length; i++) {
      const ot = compTris[i] * 3;
      const a = indices[ot] * 3, b = indices[ot + 1] * 3, c = indices[ot + 2] * 3;
      vol6 +=
        positions[a] * (positions[b + 1] * positions[c + 2] - positions[b + 2] * positions[c + 1]) +
        positions[a + 1] * (positions[b + 2] * positions[c] - positions[b] * positions[c + 2]) +
        positions[a + 2] * (positions[b] * positions[c + 1] - positions[b + 1] * positions[c]);
    }
    if (vol6 < 0) {
      for (let i = 0; i < compTris.length; i++) {
        const ot = compTris[i] * 3;
        const tmp = indices[ot + 1];
        indices[ot + 1] = indices[ot + 2];
        indices[ot + 2] = tmp;
      }
    }
  }
}

function taubinSmooth(positions, indices, iterations = 3, lambda = 0.42, mu = -0.44) {
  const n = positions.length / 3;
  const nbrSums = new Float32Array(n * 3);
  const nbrCnts = new Uint16Array(n);
  const edges = new Set();
  const ea = [];
  const eb = [];

  for (let i = 0; i < indices.length; i += 3) {
    const t0 = indices[i], t1 = indices[i + 1], t2 = indices[i + 2];
    for (const [u, v] of [[t0, t1], [t1, t2], [t2, t0]]) {
      const lo = u < v ? u : v;
      const hi = u < v ? v : u;
      const key = lo * 262144 + hi;
      if (!edges.has(key)) {
        edges.add(key);
        ea.push(lo);
        eb.push(hi);
      }
    }
  }

  const pass = (factor) => {
    nbrSums.fill(0);
    nbrCnts.fill(0);
    for (let e = 0; e < ea.length; e++) {
      const u = ea[e], v = eb[e];
      const u3 = u * 3, v3 = v * 3;
      nbrSums[u3] += positions[v3]; nbrSums[u3 + 1] += positions[v3 + 1]; nbrSums[u3 + 2] += positions[v3 + 2]; nbrCnts[u]++;
      nbrSums[v3] += positions[u3]; nbrSums[v3 + 1] += positions[u3 + 1]; nbrSums[v3 + 2] += positions[u3 + 2]; nbrCnts[v]++;
    }
    for (let i = 0; i < n; i++) {
      const c = nbrCnts[i];
      if (!c) continue;
      const i3 = i * 3, inv = 1 / c;
      positions[i3] += factor * (nbrSums[i3] * inv - positions[i3]);
      positions[i3 + 1] += factor * (nbrSums[i3 + 1] * inv - positions[i3 + 1]);
      positions[i3 + 2] += factor * (nbrSums[i3 + 2] * inv - positions[i3 + 2]);
    }
  };

  for (let it = 0; it < iterations; it++) {
    pass(lambda);
    pass(mu);
  }
}

/**
 * Parallel-transport (Bishop) framed organic loft Geometry.
 * Explicitly verifies radial outward winding even for open straps (capBottom/capTop false)!
 */
function buildOrganicLoft(
  rings,
  radialSegs = 28,
  { capBottom = true, capTop = true, upRef = [0, 0, 1], baseAxis = null } = {}
) {
  const nRings = rings.length;
  const stride = radialSegs + 1;
  const positions = [];
  const uvs = [];
  const shades = [];
  const indices = [];

  const tangents = [];
  for (let r = 0; r < nRings; r++) {
    const prev = rings[Math.max(0, r - 1)];
    const next = rings[Math.min(nRings - 1, r + 1)];
    let t = [(next.x || 0) - (prev.x || 0), (next.y || 0) - (prev.y || 0), (next.z || 0) - (prev.z || 0)];
    if (vLen(t) < 1e-6) t = r === 0 ? [0, 1, 0] : tangents[r - 1];
    tangents.push(vNorm(t));
  }

  let curT = tangents[0];
  let curU;
  if (baseAxis) {
    curU = vNorm(vSub(baseAxis, vScale(curT, vDot(baseAxis, curT))));
  } else {
    const ref = Math.abs(vDot(curT, upRef)) > 0.92 ? [1, 0, 0] : upRef;
    curU = vNorm(vCross(curT, ref));
  }
  let curW = vNorm(vCross(curU, curT));
  if (!baseAxis && Math.abs(curT[1]) > 0.8 && curT[1] > 0 && curW[2] < 0) {
    curU = vScale(curU, -1);
    curW = vScale(curW, -1);
  }

  for (let r = 0; r < nRings; r++) {
    const ring = rings[r];
    const t = ring.axis ? vNorm(ring.axis) : tangents[r];
    if (r > 0) {
      const uProj = vSub(curU, vScale(t, vDot(curU, t)));
      if (vLen(uProj) > 1e-5) curU = vNorm(uProj);
      curW = vNorm(vCross(curU, t));
      curT = t;
    }

    const cx = ring.x || 0, cy = ring.y || 0, cz = ring.z || 0;
    const v = r / Math.max(1, nRings - 1);
    for (let s = 0; s < stride; s++) {
      const uFrac = s / radialSegs;
      const theta = uFrac * Math.PI * 2;
      const ct = Math.cos(theta), st = Math.sin(theta);
      let rx = ring.rx, rz = ring.rz ?? ring.rx, ox = 0, oz = 0, shade = ring.shade ?? 1;
      if (ring.eval) {
        const res = ring.eval(theta, ct, st, r, v);
        if (res.rx !== undefined) rx = res.rx;
        if (res.rz !== undefined) rz = res.rz;
        if (res.ox !== undefined) ox = res.ox;
        if (res.oz !== undefined) oz = res.oz;
        if (res.shade !== undefined) shade *= res.shade;
      }
      const lx = ct * rx + ox, lz = st * rz + oz;
      positions.push(
        cx + curU[0] * lx + curW[0] * lz,
        cy + curU[1] * lx + curW[1] * lz,
        cz + curU[2] * lx + curW[2] * lz
      );
      uvs.push(uFrac, v);
      shades.push(shade);
    }
  }

  // Test radial outward direction on first tube quad so open tubes are 100% outward too!
  let flipTube = false;
  if (nRings >= 2 && radialSegs >= 3) {
    const a = 0, b = 1, c = stride;
    const ax = positions[a * 3], ay = positions[a * 3 + 1], az = positions[a * 3 + 2];
    const bx = positions[b * 3], by = positions[b * 3 + 1], bz = positions[b * 3 + 2];
    const cx = positions[c * 3], cy = positions[c * 3 + 1], cz = positions[c * 3 + 2];
    const e1 = [cx - ax, cy - ay, cz - az];
    const e2 = [bx - ax, by - ay, bz - az];
    const nrm = vCross(e1, e2);
    const out = [
      (ax + bx) * 0.5 - (rings[0].x || 0),
      (ay + by) * 0.5 - (rings[0].y || 0),
      (az + bz) * 0.5 - (rings[0].z || 0),
    ];
    if (vDot(nrm, out) < 0) flipTube = true;
  }

  for (let r = 0; r < nRings - 1; r++) {
    for (let s = 0; s < radialSegs; s++) {
      const a = r * stride + s, b = a + 1, c = (r + 1) * stride + s, d = c + 1;
      if (flipTube) indices.push(a, b, c, b, d, c);
      else indices.push(a, c, b, b, c, d);
    }
  }

  const addCap = (ringIdx, flip) => {
    const ring = rings[ringIdx];
    const centerIdx = positions.length / 3;
    positions.push(ring.x || 0, ring.y || 0, ring.z || 0);
    uvs.push(0.5, 0.5);
    shades.push((ring.shade ?? 1) * 0.92);
    const base = ringIdx * stride;
    for (let s = 0; s < radialSegs; s++) {
      const i0 = base + s, i1 = base + s + 1;
      if (flip ^ flipTube) indices.push(centerIdx, i0, i1);
      else indices.push(centerIdx, i1, i0);
    }
  };
  if (capBottom) addCap(0, true);
  if (capTop) addCap(nRings - 1, false);

  if (capBottom && capTop) ensureOutwardWinding(positions, indices);

  const geo = new Geometry();
  geo.setAttribute('position', new Float32Array(positions), 3);
  geo.setAttribute('uv', new Float32Array(uvs), 2);
  geo.setIndex(new Uint16Array(indices));
  geo.computeNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  geo._m3dShades = shades;
  return geo;
}

/**
 * Evaluates the fitted inner torso cross-section radii (balanced athletic biker silhouette).
 */
function evalInnerTorsoRadii(y) {
  const knots = [
    [0.880, 0.156, 0.104, -0.002], // slimmer athletic hips (not overly wide!)
    [0.935, 0.149, 0.099, -0.001], // clean belt line
    [0.990, 0.136, 0.092,  0.001],
    [1.045, 0.131, 0.089,  0.003], // natural athletic V-taper waist
    [1.105, 0.140, 0.096,  0.005],
    [1.168, 0.160, 0.109,  0.007],
    [1.230, 0.180, 0.120,  0.008],
    [1.292, 0.197, 0.129,  0.009],
    [1.352, 0.207, 0.130,  0.008],
    [1.404, 0.204, 0.122,  0.004],
    [1.440, 0.178, 0.108, -0.001],
    [1.472, 0.104, 0.082, -0.005],
  ];
  let i = 0;
  while (i < knots.length - 2 && y > knots[i + 1][0]) i++;
  const k0 = knots[i], k1 = knots[i + 1];
  const rawT = clamp01((y - k0[0]) / Math.max(1e-5, k1[0] - k0[0]));
  const t = rawT * rawT * (3 - 2 * rawT);
  return {
    rx: lerp(k0[1], k1[1], t),
    rz: lerp(k0[2], k1[2], t),
    zOff: lerp(k0[3], k1[3], t),
  };
}

/**
 * Evaluates anatomical surface relief + subtle compression-shirt wrinkles ("arrugas") + baked AO!
 */
function evalTorsoAnatomy(y, theta) {
  const ct = Math.cos(theta);
  const st = Math.sin(theta);
  const absX = Math.abs(ct);

  let drFront = 0;
  let drBack = 0;
  let drSide = 0;
  let shade = 1.0;

  if (st > 0) {
    const fMask = Math.pow(st, 1.12);

    // Heroic square-cut pectorals sweeping naturally toward anterior deltoid insertion
    const pecY = gauss(y, 1.320, 0.056) * smoothstep(1.224, 1.264, y) * smoothstep(1.432, 1.376, y);
    const pecLobe = Math.exp(-Math.pow((absX - 0.45) / 0.36, 2));
    const pecFull = pecY * pecLobe * fMask;
    drFront += 0.031 * pecFull;
    shade += 0.38 * pecFull;

    // Upper pectoral shelf & clean sternum valley
    const upperPec = gauss(y, 1.378, 0.024) * smoothstep(0.14, 0.40, absX) * smoothstep(0.88, 0.56, absX) * fMask;
    drFront += 0.008 * upperPec;
    shade += 0.16 * upperPec;

    const sternum = Math.exp(-Math.pow(absX / 0.13, 2)) * gauss(y, 1.318, 0.074) * fMask;
    drFront -= 0.015 * sternum;
    shade -= 0.42 * sternum;

    const underPec = gauss(y, 1.242, 0.017) * smoothstep(0.07, 0.34, absX) * smoothstep(0.88, 0.56, absX) * fMask;
    drFront -= 0.0115 * underPec;
    shade -= 0.38 * underPec;

    // Crisp clavicles & suprasternal notch
    const clav = gauss(y, 1.416, 0.014) * smoothstep(0.14, 0.40, absX) * smoothstep(0.84, 0.56, absX) * fMask;
    drFront += 0.0075 * clav;
    shade += 0.22 * clav;
    const notch = gauss(y, 1.424, 0.020) * Math.exp(-Math.pow(absX / 0.14, 2)) * fMask;
    drFront -= 0.007 * notch;
    shade -= 0.28 * notch;

    // Athletic Abdomen / 6-pack + obliques + Apollo's belt V-cut
    const absZone = smoothstep(0.952, 1.005, y) * smoothstep(1.236, 1.186, y) * fMask;
    const abCol = Math.exp(-Math.pow((absX - 0.195) / 0.165, 2));
    const abBellies = (
      gauss(y, 1.182, 0.022) * 0.96 +
      gauss(y, 1.119, 0.021) * 1.08 +
      gauss(y, 1.052, 0.023) * 0.98
    ) * abCol * absZone;
    drFront += 0.0125 * abBellies;
    shade += 0.30 * abBellies;

    const lineaAlba = Math.exp(-Math.pow(absX / 0.088, 2)) * absZone;
    drFront -= 0.007 * lineaAlba;
    shade -= 0.32 * lineaAlba;

    const abGrooves = (
      gauss(y, 1.150, 0.0095) +
      gauss(y, 1.086, 0.0095) +
      gauss(y, 1.018, 0.0105)
    ) * abCol * absZone;
    drFront -= 0.0052 * abGrooves;
    shade -= 0.28 * abGrooves;

    const obliqueGroove = Math.exp(-Math.pow((absX - 0.47) / 0.12, 2)) * absZone;
    drFront -= 0.0062 * obliqueGroove;
    shade -= 0.25 * obliqueGroove;

    // Sculpted external obliques (iliac crest / Apollo's belt ridge)
    const obliqueRidge = Math.exp(-Math.pow((absX - 0.64) / 0.16, 2)) * gauss(y, 1.038, 0.056) * fMask;
    drFront += 0.0068 * obliqueRidge;
    shade += 0.16 * obliqueRidge;

    // Subtle serratus anterior rib definition below side pecs
    const serratus = gauss(y, 1.215, 0.045) * Math.exp(-Math.pow((absX - 0.72) / 0.14, 2)) * fMask;
    const serrWave = 0.5 + 0.5 * Math.sin(y * 165);
    drFront += 0.0042 * serratus * serrWave;
    shade += 0.12 * serratus * serrWave;

    // Subtle compression shirt fabric wrinkles near waist & armpit tension
    const waistWrinkle = Math.sin(y * 115 + absX * 4.5) * gauss(y, 0.992, 0.036) * fMask;
    drFront += 0.0016 * waistWrinkle;
    shade += 0.05 * waistWrinkle;

    const chestPull = Math.sin((y - absX * 0.18) * 95) * gauss(y, 1.33, 0.045) * smoothstep(0.55, 0.88, absX) * fMask;
    drFront += 0.0018 * chestPull;
    shade += 0.055 * chestPull;
  } else {
    const bMask = Math.pow(-st, 1.12);
    // Deep spinal furrow + erector spinae ridges
    const spineGroove = Math.exp(-Math.pow(absX / 0.13, 2)) * smoothstep(0.95, 1.05, y) * smoothstep(1.45, 1.38, y) * bMask;
    drBack -= 0.0115 * spineGroove;
    shade -= 0.34 * spineGroove;

    const erectors = Math.exp(-Math.pow((absX - 0.23) / 0.13, 2)) * smoothstep(0.96, 1.04, y) * smoothstep(1.36, 1.22, y) * bMask;
    drBack += 0.0075 * erectors;
    shade += 0.18 * erectors;

    // Muscular trapezius diamond & scapulae + rear deltoid cap
    const trap = gauss(y, 1.402, 0.042) * Math.exp(-Math.pow(absX / 0.42, 2)) * bMask;
    drBack += 0.0105 * trap;
    shade += 0.22 * trap;

    const scap = gauss(y, 1.340, 0.058) * Math.exp(-Math.pow((absX - 0.48) / 0.25, 2)) * bMask;
    drBack += 0.0125 * scap;
    shade += 0.22 * scap;

    // Latissimus dorsi sweep on mid-upper back
    const lats = gauss(y, 1.215, 0.072) * smoothstep(0.28, 0.72, absX) * bMask;
    drBack += 0.0085 * lats;
    shade += 0.16 * lats;

    const lumbar = gauss(y, 1.038, 0.054) * bMask;
    drBack -= 0.007 * lumbar;
    shade -= 0.14 * lumbar;

    const backWrinkle = Math.sin(y * 110 - absX * 3.5) * gauss(y, 0.992, 0.038) * bMask;
    drBack += 0.0016 * backWrinkle;
    shade += 0.045 * backWrinkle;
  }

  // Broad muscular latissimus dorsi silhouette flare along torso sides
  drSide += 0.0095 * gauss(y, 1.272, 0.078) * Math.pow(absX, 1.6);
  // Subtle athletic trapezius slope at top shoulder line
  drSide += 0.0055 * gauss(y, 1.426, 0.032) * smoothstep(0.25, 0.72, absX);
  return { drFront, drBack, drSide, shade: clamp(shade, 0.54, 1.42) };
}

/**
 * Shared open-front lapel curve so jacket body, inner lining, front facing trim,
 * zipper track, pearl racing stripe, and mandarin collar align with ZERO gaps!
 */
function evalJacketGap(v) {
  return lerp(0.76, 0.85, smoothstep(0.0, 0.88, v));
}

function evalJacketBackCurve(theta, v) {
  return Math.max(0, -Math.sin(theta)) * (1 - v) * 0.016;
}

/**
 * Evaluates a point on the TAILORED open-front biker jacket
 * hugging cleanly around the chest, shoulders, waist, and hips with subtle leather drape folds!
 */
function evalJacketDrapePoint(y, theta, offsetOut = 0) {
  const ct = Math.cos(theta);
  const st = Math.sin(theta);

  const knots = [
    [0.955, 0.166, 0.114,  0.000], // fitted hip hem — no boxy flare!
    [1.025, 0.158, 0.109,  0.002], // tailored waist hugs closer to body
    [1.095, 0.162, 0.112,  0.005],
    [1.175, 0.178, 0.123,  0.007],
    [1.260, 0.200, 0.138,  0.008],
    [1.345, 0.204, 0.146,  0.008],
    [1.420, 0.196, 0.136,  0.001], // clean shoulder wrap over rear & front deltoid
    [1.482, 0.152, 0.112, -0.004], // snug collarbone & shoulder yoke meeting sleeve cap seamlessly
  ];

  let i = 0;
  while (i < knots.length - 2 && y > knots[i + 1][0]) i++;
  const k0 = knots[i], k1 = knots[i + 1];
  const rawT = clamp01((y - k0[0]) / Math.max(1e-5, k1[0] - k0[0]));
  const t = rawT * rawT * (3 - 2 * rawT);
  const rx = lerp(k0[1], k1[1], t);
  const rz = lerp(k0[2], k1[2], t);
  const zOff = lerp(k0[3], k1[3], t);

  // Subtle tailored leather gravity folds & diagonal waist/back wrinkles
  const vDrop = smoothstep(1.38, 0.96, y);
  const drapeVert =
    0.0026 * Math.sin(theta * 3.0) * vDrop +
    0.0014 * Math.cos(theta * 5.0 + 0.5) * vDrop;
  const diagWrinkle =
    0.0016 * Math.sin(y * 54 + Math.abs(ct) * 3.2) * vDrop * (0.4 + 0.6 * Math.abs(st));
  const hemCurl = gauss(y, 0.962, 0.018) * 0.0022;

  const squircle = 1 + 0.022 * Math.cos(4 * theta) * smoothstep(1.00, 1.32, y);
  const totalOff = offsetOut + drapeVert + diagWrinkle + hemCurl;

  const fx = ct * (rx * squircle + totalOff);
  const fz = zOff + st * (rz * squircle + totalOff * 0.85);
  const foldShade = 0.95 + 0.08 * Math.sin(theta * 3.0) * vDrop + 0.05 * Math.sin(y * 54 + Math.abs(ct) * 3.2) * vDrop;
  return {
    x: fx,
    y,
    z: fz,
    shade: clamp(foldShade, 0.78, 1.15),
  };
}

/**
 * Thick, watertight open-front satin rose-pink biker jacket draping straight down over the waist.
 * Uses higher mesh density, rounded front lapel edge bevel, and consistent BFS manifold winding
 * so there are ZERO open seams, cracks, or flipped faces!
 */
function buildDrapeJacketGeo(thickness = 0.014, arcSegs = 56, ySteps = 32) {
  const yMin = 0.955;
  const yMax = 1.482;
  const cols = arcSegs + 1;
  const positions = [];
  const uvs = [];
  const shades = [];
  const indices = [];

  const writeLayer = (offsetOut, vFlip, shadeMul) => {
    const base = positions.length / 3;
    for (let r = 0; r <= ySteps; r++) {
      const v = r / ySteps;
      const yBase = lerp(yMin, yMax, v);
      const gap = evalJacketGap(v);
      const aStart = Math.PI * 0.5 + gap;
      const aEnd = Math.PI * 2.5 - gap;

      for (let s = 0; s < cols; s++) {
        const u = s / arcSegs;
        const theta = aStart + u * (aEnd - aStart);
        const y = yBase - evalJacketBackCurve(theta, v);
        // Subtle seam tuck along the front edge bevel so outer/inner close seamlessly with rounded hem feel
        const edgeBevel = smoothstep(0.0, 0.045, Math.min(u, 1 - u));
        const bevelOff = offsetOut > 0 ? offsetOut * (0.78 + 0.22 * edgeBevel) : offsetOut + (1 - edgeBevel) * 0.003;
        const pt = evalJacketDrapePoint(y, theta, bevelOff);
        const edgeShade = 0.85 + 0.15 * smoothstep(0, 0.09, Math.min(u, 1 - u));
        const vertShade = 0.88 + 0.16 * smoothstep(0.0, 0.72, v);
        positions.push(pt.x, pt.y, pt.z);
        uvs.push(u, vFlip ? 1 - v : v);
        shades.push(clamp(shadeMul * edgeShade * vertShade * pt.shade, 0.56, 1.18));
      }
    }
    return base;
  };

  const outerBase = writeLayer(thickness, false, 1.0);
  const innerBase = writeLayer(0, true, 0.56); // richer lining depth AO

  for (let r = 0; r < ySteps; r++) {
    for (let s = 0; s < arcSegs; s++) {
      const a = outerBase + r * cols + s, b = a + 1, c = outerBase + (r + 1) * cols + s, d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  for (let r = 0; r < ySteps; r++) {
    for (let s = 0; s < arcSegs; s++) {
      const a = innerBase + r * cols + s, b = a + 1, c = innerBase + (r + 1) * cols + s, d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }
  for (let r = 0; r < ySteps; r++) {
    const o0 = outerBase + r * cols, o1 = o0 + cols, i0 = innerBase + r * cols, i1 = i0 + cols;
    indices.push(o0, i0, o1, o1, i0, i1);
    const o2 = o0 + arcSegs, o3 = o1 + arcSegs, i2 = i0 + arcSegs, i3 = i1 + arcSegs;
    indices.push(o2, o3, i2, o3, i3, i2);
  }
  for (let s = 0; s < arcSegs; s++) {
    const ob0 = outerBase + s, ob1 = ob0 + 1, ib0 = innerBase + s, ib1 = ib0 + 1;
    indices.push(ob0, ob1, ib0, ob1, ib1, ib0);
    const ot0 = outerBase + ySteps * cols + s, ot1 = ot0 + 1, it0 = innerBase + ySteps * cols + s, it1 = it0 + 1;
    indices.push(ot0, it0, ot1, ot1, it0, it1);
  }

  fixManifoldConsistentWinding(positions, indices);
  const geo = new Geometry();
  geo.setAttribute('position', new Float32Array(positions), 3);
  geo.setAttribute('uv', new Float32Array(uvs), 2);
  geo.setIndex(new Uint16Array(indices));
  geo.computeNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  geo._m3dShades = shades;
  geo._evalGap = evalJacketGap;
  geo._yMin = yMin;
  geo._yMax = yMax;
  geo._ySteps = ySteps;
  return geo;
}

/**
 * Conformed watertight leather trim/stripe/zipper ribbon welded snugly into
 * the jacket surface using exact backCurve matching so NO gaps or floating strips appear!
 */
function buildJacketRibbonGeo(samples, { offsetOut = 0.015, halfWidthRad = 0.052, thickness = 0.009 } = {}) {
  const n = samples.length;
  const positions = [];
  const uvs = [];
  const shades = [];
  const indices = [];

  const writeRing = (rOff, wSign, sh) => {
    const base = positions.length / 3;
    for (let i = 0; i < n; i++) {
      const { y, theta, hw = halfWidthRad } = samples[i];
      const pt = evalJacketDrapePoint(y, theta + wSign * hw, offsetOut + rOff);
      positions.push(pt.x, pt.y, pt.z);
      uvs.push(wSign > 0 ? 1 : 0, i / Math.max(1, n - 1));
      shades.push(sh * pt.shade);
    }
    return base;
  };

  // Sink inner side slightly inside jacket wall (-0.006) so trim is anchored solid with ZERO hover gap!
  const oL = writeRing(thickness, -1, 1.04);
  const oR = writeRing(thickness, +1, 1.04);
  const iL = writeRing(-0.006, -1, 0.72);
  const iR = writeRing(-0.006, +1, 0.72);

  for (let i = 0; i < n - 1; i++) {
    indices.push(oL + i, oL + i + 1, oR + i, oR + i, oL + i + 1, oR + i + 1);
    indices.push(iL + i, iR + i, iL + i + 1, iR + i, iR + i + 1, iL + i + 1);
    indices.push(oL + i, iL + i, oL + i + 1, oL + i + 1, iL + i, iL + i + 1);
    indices.push(oR + i, oR + i + 1, iR + i, oR + i + 1, iR + i + 1, iR + i);
  }
  indices.push(oL, oR, iL, oR, iR, iL);
  const last = n - 1;
  indices.push(oL + last, iL + last, oR + last, oR + last, iL + last, iR + last);

  fixManifoldConsistentWinding(positions, indices);
  const geo = new Geometry();
  geo.setAttribute('position', new Float32Array(positions), 3);
  geo.setAttribute('uv', new Float32Array(uvs), 2);
  geo.setIndex(new Uint16Array(indices));
  geo.computeNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  geo._m3dShades = shades;
  return geo;
}

/**
 * Tailored mandarin biker collar seated deeply inside the jacket neckline (y = 1.428..1.490)
 * using the exact same evalJacketGap curve so there is ZERO gap or step around the collar!
 */
function buildMandarinCollarGeo(thickness = 0.015, arcSegs = 40) {
  const rings = [
    { y: 1.440, rx: 0.146, rz: 0.111, z: -0.002, gap: evalJacketGap(0.95) },
    { y: 1.464, rx: 0.128, rz: 0.098, z: -0.004, gap: evalJacketGap(1.00) },
    { y: 1.482, rx: 0.116, rz: 0.092, z: -0.004, gap: evalJacketGap(1.00) + 0.02 },
    { y: 1.498, rx: 0.110, rz: 0.088, z: -0.004, gap: evalJacketGap(1.00) + 0.04 },
  ];
  const nRings = rings.length;
  const cols = arcSegs + 1;
  const positions = [];
  const uvs = [];
  const shades = [];
  const indices = [];

  const writeLayer = (offR, sh) => {
    const base = positions.length / 3;
    for (let r = 0; r < nRings; r++) {
      const rg = rings[r];
      const aStart = Math.PI * 0.5 + rg.gap;
      const aEnd = Math.PI * 2.5 - rg.gap;
      for (let s = 0; s < cols; s++) {
        const u = s / arcSegs;
        const th = lerp(aStart, aEnd, u);
        positions.push(Math.cos(th) * (rg.rx + offR), rg.y, rg.z + Math.sin(th) * (rg.rz + offR));
        uvs.push(u, r / (nRings - 1));
        shades.push(sh * (0.90 + 0.12 * (r / (nRings - 1))));
      }
    }
    return base;
  };
  const ob = writeLayer(thickness, 1.0);
  const ib = writeLayer(-0.002, 0.56);
  for (let r = 0; r < nRings - 1; r++) {
    for (let s = 0; s < arcSegs; s++) {
      const a = ob + r * cols + s, b = a + 1, c = ob + (r + 1) * cols + s, d = c + 1;
      indices.push(a, c, b, b, c, d);
      const ia = ib + r * cols + s, ib1 = ia + 1, ic = ib + (r + 1) * cols + s, id = ic + 1;
      indices.push(ia, ib1, ic, ib1, id, ic);
    }
  }
  for (let r = 0; r < nRings - 1; r++) {
    indices.push(ob + r * cols, ib + r * cols, ob + (r + 1) * cols, ob + (r + 1) * cols, ib + r * cols, ib + (r + 1) * cols);
    indices.push(ob + r * cols + arcSegs, ob + (r + 1) * cols + arcSegs, ib + r * cols + arcSegs, ob + (r + 1) * cols + arcSegs, ib + (r + 1) * cols + arcSegs, ib + r * cols + arcSegs);
  }
  for (let s = 0; s < arcSegs; s++) {
    indices.push(ob + s, ob + s + 1, ib + s, ob + s + 1, ib + s + 1, ib + s);
    const topO = ob + (nRings - 1) * cols + s, topI = ib + (nRings - 1) * cols + s;
    indices.push(topO, topI, topO + 1, topO + 1, topI, topI + 1);
  }
  fixManifoldConsistentWinding(positions, indices);
  const geo = new Geometry();
  geo.setAttribute('position', new Float32Array(positions), 3);
  geo.setAttribute('uv', new Float32Array(uvs), 2);
  geo.setIndex(new Uint16Array(indices));
  geo.computeNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  geo._m3dShades = shades;
  return geo;
}

/**
 * Full-shoulder-coverage contoured biker jacket sleeve mesh (closed watertight shell!).
 * Built around the raised ~40° A-pose arm with a gusseted dome cap seated deep inside
 * the torso shoulder yoke so arms raise overhead cleanly with ZERO tearing or opening,
 * and tapers smoothly from athletic forearm down to a realistic SLENDER wrist cuff!
 */
function buildJacketSleeveGeo(aj, side, radialSegs = 32) {
  // Anchored neatly inside shoulder yoke so sleeve wraps cleanly over top AND underarm when arm raises!
  const sAnchor = [side * 0.128, 1.390, aj.shoulder[2]];
  const sh = aj.shoulder;
  const el = aj.elbow;
  const wr = aj.wrist;

  const upDir = vNorm(vSub(el, sh));
  const fDir = vNorm(vSub(wr, el));
  const shSpan = vNorm(vSub(sh, sAnchor));

  // Build strictly monotonic spine stations from shoulder seam over rounded deltoid dome down to wrist cuff
  const stations = [];
  const addSt = (p, axis, rx, rz, kind = 'arm', extraShade = 1.0) => {
    stations.push({ p, axis: vNorm(axis), rx, rz, kind, extraShade });
  };

  // Smooth rounded shoulder cap with generous front/back/underarm clearance + gradual axis transition into upper arm
  const capArc = [
    { t: 0.00, yOff: -0.004, ax: [side * 0.97, -0.20, 0], rx: 0.084, rz: 0.098, sh: 0.92 },
    { t: 0.25, yOff: -0.010, ax: [side * 0.93, -0.34, 0], rx: 0.080, rz: 0.100, sh: 0.96 },
    { t: 0.50, yOff: -0.013, ax: [side * 0.88, -0.46, 0], rx: 0.079, rz: 0.101, sh: 1.00 },
    { t: 0.76, yOff: -0.018, ax: [side * 0.82, -0.57, 0], rx: 0.079, rz: 0.100, sh: 1.03 },
  ];
  for (const c of capArc) {
    const p = lerpP(sAnchor, sh, c.t);
    addSt([p[0], p[1] + c.yOff, p[2]], c.ax, c.rx, c.rz, 'cap', c.sh);
  }
  const shBlendAx = vNorm(vAdd(vScale(shSpan, 0.40), vScale(upDir, 0.60)));
  addSt([sh[0], sh[1] - 0.016, sh[2]], shBlendAx, 0.079, 0.096, 'shoulder', 1.04);

  // Smooth upper arm tube (monotonic t=0.06..0.80 stops BEFORE elbow-0.032 so rings NEVER fold backward!)
  const upEndT = 0.80;
  for (let i = 1; i <= 7; i++) {
    const u = i / 7;
    const t = lerp(0.06, upEndT, u);
    const p = lerpP(sh, el, t);
    const bicep = gauss(t, 0.44, 0.24) * 0.0065;
    const r = lerp(0.078, 0.077, t) + bicep;
    const axBlend = vNorm(lerpP(shBlendAx, upDir, smoothstep(0.0, 0.55, t)));
    addSt(p, axBlend, r * 1.01, r * 1.01, 'upper', 1.0 + 0.04 * gauss(t, 0.44, 0.24));
  }

  // Smooth non-self-intersecting elbow bend with generous radial clearance over inner arm!
  const elMidAxis = vNorm(vAdd(upDir, fDir));
  addSt(vAdd(el, vScale(upDir, -0.032)), vNorm(lerpP(upDir, elMidAxis, 0.38)), 0.081, 0.080, 'elbow', 0.97);
  addSt(el, elMidAxis, 0.083, 0.082, 'elbow', 1.03);
  addSt(vAdd(el, vScale(fDir, 0.032)), vNorm(lerpP(elMidAxis, fDir, 0.62)), 0.081, 0.080, 'elbow', 0.97);

  // Smooth forearm tapering cleanly down to snug wrist cuff!
  const cuffEnd = vAdd(wr, vScale(fDir, -0.022));
  for (let i = 1; i <= 10; i++) {
    const t = i / 10;
    const p = lerpP(el, cuffEnd, lerp(0.14, 1.0, t));
    const tCurve = Math.pow(t, 0.92);
    const baseRx = lerp(0.070, 0.0365, tCurve);
    const baseRz = lerp(0.071, 0.0410, tCurve);
    const foreBulge = gauss(t, 0.26, 0.22) * 0.006;
    const seamGroove = -gauss(t, 0.86, 0.028) * 0.0012;
    const cuffLip = gauss(t, 0.955, 0.052) * 0.0024;
    const rx = baseRx + foreBulge + seamGroove + cuffLip;
    const rz = baseRz + foreBulge + seamGroove + cuffLip;
    const cShade = t > 0.86
      ? (t > 0.97 ? 0.86 : 1.03)
      : (0.99 - gauss(t, 0.86, 0.028) * 0.12);
    addSt(p, fDir, rx, rz, t > 0.86 ? 'cuff' : 'fore', cShade);
  }

  // Thick folded inner lining lip tucked smoothly inside cuff
  addSt(vAdd(cuffEnd, vScale(fDir, 0.002)), fDir, 0.0335, 0.0385, 'cuff_roll', 0.72);
  addSt(vAdd(cuffEnd, vScale(fDir, -0.016)), fDir, 0.0295, 0.0345, 'cuff_in', 0.42);

  const positions = [];
  const uvs = [];
  const shades = [];
  const indices = [];
  const cols = radialSegs + 1;

  for (let r = 0; r < stations.length; r++) {
    const st = stations[r];
    const ax = st.axis;
    // Build stable orthonormal frame around sleeve axis with Z aligned forward!
    const fwdRaw = vSub([0, 0, 1], vScale(ax, vDot([0, 0, 1], ax)));
    const fwd = vLen(fwdRaw) > 1e-4 ? vNorm(fwdRaw) : [0, 0, 1];
    const lat = vNorm(vCross(fwd, ax));

    const vCoord = r / Math.max(1, stations.length - 1);
    for (let s = 0; s < cols; s++) {
      const u = s / radialSegs;
      const th = u * Math.PI * 2;
      const ct = Math.cos(th), sn = Math.sin(th);
      const lx = ct * st.rx;
      const lz = sn * st.rz;
      positions.push(
        st.p[0] + lat[0] * lx + fwd[0] * lz,
        st.p[1] + lat[1] * lx + fwd[1] * lz,
        st.p[2] + lat[2] * lx + fwd[2] * lz
      );
      uvs.push(u, vCoord);
      const lightBias = 0.92 + 0.10 * sn + 0.06 * (side * ct);
      shades.push(clamp(st.extraShade * lightBias, 0.56, 1.14));
    }
  }

  for (let r = 0; r < stations.length - 1; r++) {
    for (let s = 0; s < radialSegs; s++) {
      const a = r * cols + s, b = a + 1, c = (r + 1) * cols + s, d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  // Línea de hombro continua: la parte alta de la manga sigue una sola pendiente (sin piquito ni bajada)
  for (let r = 0; r < stations.length; r++) {
    const cy = stations[r].p[1];
    for (let s = 0; s < cols; s++) {
      const k = (r * cols + s) * 3;
      const axAbs = Math.abs(positions[k]);
      const up = (positions[k + 1] - cy) / Math.max(1e-5, stations[r].rx);
      const w = smoothstep(0.30, 0.75, up) * smoothstep(0.30, 0.25, axAbs);
      const line = 1.472 - 0.40 * Math.max(0, axAbs - 0.16);
      positions[k + 1] = lerp(positions[k + 1], line, w);
    }
  }

  const topCenter = positions.length / 3;
  positions.push(stations[0].p[0], stations[0].p[1], stations[0].p[2]);
  uvs.push(0.5, 0);
  shades.push(0.55);
  for (let s = 0; s < radialSegs; s++) indices.push(topCenter, s, s + 1);

  const botCenter = positions.length / 3;
  const lastRow = (stations.length - 1) * cols;
  const lp = stations[stations.length - 1].p;
  positions.push(lp[0], lp[1], lp[2]);
  uvs.push(0.5, 1);
  shades.push(0.45);
  for (let s = 0; s < radialSegs; s++) indices.push(botCenter, lastRow + s + 1, lastRow + s);

  fixManifoldConsistentWinding(positions, indices);
  const geo = new Geometry();
  geo.setAttribute('position', new Float32Array(positions), 3);
  geo.setAttribute('uv', new Float32Array(uvs), 2);
  geo.setIndex(new Uint16Array(indices));
  geo.computeNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  geo._m3dShades = shades;
  return geo;
}

/**
 * Smooth rounded-bevel 3D leather belt strap wrapping tightly around the slimmer hips.
 */
function buildBeltStrapGeo(yCenter, rx, rz, zOff, halfH = 0.017, thickness = 0.0065, radialSegs = 72, rAtThetaY = null) {
  const profile = [
    [-halfH,         0.000, 0.72],
    [-halfH,         thickness * 0.65, 0.88],
    [-halfH * 0.62,  thickness, 1.00],
    [ 0,             thickness * 1.15, 1.12], // subtle rounded convex strap crown!
    [ halfH * 0.62,  thickness, 1.02],
    [ halfH,         thickness * 0.65, 0.90],
    [ halfH,         0.000, 0.72],
  ];
  const pCount = profile.length;
  const positions = [];
  const uvs = [];
  const shades = [];
  const indices = [];

  for (let s = 0; s <= radialSegs; s++) {
    const u = s / radialSegs;
    const th = u * Math.PI * 2;
    const ct = Math.cos(th), st = Math.sin(th);
    for (let p = 0; p < pCount; p++) {
      const [dy, dr, sh] = profile[p];
      const y = yCenter + dy;
      const baseR = rAtThetaY ? rAtThetaY(th, y) : null;
      const rr = baseR !== null ? baseR + dr : null;
      positions.push(
        rr !== null ? ct * rr : ct * (rx + dr),
        y,
        zOff + (rr !== null ? st * rr : st * (rz + dr))
      );
      uvs.push(u, p / (pCount - 1));
      shades.push(sh);
    }
  }
  for (let s = 0; s < radialSegs; s++) {
    for (let p = 0; p < pCount - 1; p++) {
      const a = s * pCount + p, b = a + 1, c = (s + 1) * pCount + p, d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  // Close inner seam against waist
  for (let s = 0; s < radialSegs; s++) {
    const b0 = s * pCount, b1 = (s + 1) * pCount;
    const t0 = b0 + pCount - 1, t1 = b1 + pCount - 1;
    indices.push(b0, t0, b1, b1, t0, t1);
  }
  fixManifoldConsistentWinding(positions, indices);
  const geo = new Geometry();
  geo.setAttribute('position', new Float32Array(positions), 3);
  geo.setAttribute('uv', new Float32Array(uvs), 2);
  geo.setIndex(new Uint16Array(indices));
  geo.computeNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  geo._m3dShades = shades;
  return geo;
}

/**
 * Smooth 3D rounded-rectangle chrome belt buckle frame curved gently along the waist!
 */
function buildBeltBuckleFrameGeo(yCenter, rx, rz, zOff, halfW = 0.036, halfH = 0.021, tubeR = 0.0056, pathSegs = 32, tubeSegs = 12, rAtThetaY = null, strapOffset = 0.0075) {
  const cornerR = Math.min(0.0065, halfW * 0.45, halfH * 0.45);
  const ix = halfW - cornerR;
  const iy = halfH - cornerR;
  const pts = [];
  const corners = [
    [ ix,  iy,  0,             Math.PI * 0.5, -ix,  iy, 8], // top bar right->left
    [-ix,  iy,  Math.PI * 0.5, Math.PI,       -ix, -iy, 4], // left bar top->bottom
    [-ix, -iy,  Math.PI,       Math.PI * 1.5,  ix, -iy, 8], // bottom bar left->right
    [ ix, -iy,  Math.PI * 1.5, Math.PI * 2,    ix,  iy, 4], // right bar bottom->top
  ];
  const perCorner = Math.max(4, Math.floor(pathSegs / 4));
  for (const [cx, cy, a0, a1, nx, ny, edgeSegs] of corners) {
    for (let i = 0; i < perCorner; i++) {
      const a = lerp(a0, a1, i / perCorner);
      pts.push([cx + Math.cos(a) * cornerR, cy + Math.sin(a) * cornerR]);
    }
    const ex0 = cx + Math.cos(a1) * cornerR;
    const ey0 = cy + Math.sin(a1) * cornerR;
    const ex1 = nx + Math.cos(a1) * cornerR;
    const ey1 = ny + Math.sin(a1) * cornerR;
    for (let k = 1; k < edgeSegs; k++) {
      const t = k / edgeSegs;
      pts.push([lerp(ex0, ex1, t), lerp(ey0, ey1, t)]);
    }
  }

  const N = pts.length;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i < N; i++) {
    const [uX, uY] = pts[i];
    const [nX, nY] = pts[(i + 1) % N];
    const [pX, pY] = pts[(i - 1 + N) % N];
    const tX = nX - pX, tY = nY - pY;
    const tLen = Math.hypot(tX, tY) || 1;
    const radX = tY / tLen, radY = -tX / tLen;

    // Place the buckle cleanly along the exact front (x, y) surface of the belt (never dives backward!)
    const y = yCenter + uY;
    let basePt, outDir, tanDir;
    if (rAtThetaY && rAtThetaY.isFrontZ) {
      const z0 = rAtThetaY(uX, y) + strapOffset;
      const dx = 0.003;
      const dzdx = (rAtThetaY(uX + dx, y) - rAtThetaY(uX - dx, y)) / (2 * dx);
      basePt = [uX, y, z0];
      outDir = vNorm([-dzdx, 0, 1]);
      tanDir = vNorm([1, 0, dzdx]);
    } else {
      const theta = Math.PI * 0.5 - uX / Math.max(0.05, rz);
      const ct = Math.cos(theta), st = Math.sin(theta);
      basePt = rAtThetaY
        ? [ct * (rAtThetaY(theta, y) + strapOffset), y, zOff + st * (rAtThetaY(theta, y) + strapOffset)]
        : [ct * (rx + 0.015), y, zOff + st * (rz + 0.015)];
      outDir = vNorm([ct, 0, st]);
      tanDir = [st, 0, -ct];
    }
    const inPlane = [radX * tanDir[0], radY, radX * tanDir[2]];

    for (let j = 0; j < tubeSegs; j++) {
      const phi = (j / tubeSegs) * Math.PI * 2;
      const cp = Math.cos(phi) * tubeR, sp = Math.sin(phi) * tubeR;
      positions.push(
        basePt[0] + inPlane[0] * cp + outDir[0] * sp,
        basePt[1] + inPlane[1] * cp + outDir[1] * sp,
        basePt[2] + inPlane[2] * cp + outDir[2] * sp
      );
      uvs.push(i / N, j / tubeSegs);
    }
  }
  for (let i = 0; i < N; i++) {
    const ni = (i + 1) % N;
    for (let j = 0; j < tubeSegs; j++) {
      const nj = (j + 1) % tubeSegs;
      const a = i * tubeSegs + j, b = i * tubeSegs + nj;
      const c = ni * tubeSegs + j, d = ni * tubeSegs + nj;
      indices.push(a, c, b, b, c, d);
    }
  }
  fixManifoldConsistentWinding(positions, indices);
  const geo = new Geometry();
  geo.setAttribute('position', new Float32Array(positions), 3);
  geo.setAttribute('uv', new Float32Array(uvs), 2);
  geo.setIndex(new Uint16Array(indices));
  geo.computeNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Smooth contoured rounded-arch belt keeper loop hugging tightly around the belt strap.
 */
function buildBeltKeeperLoopGeo(yCenter, rx, rz, zOff, angleRad, halfH = 0.0165, halfW = 0.0072, lift = 0.0092, rAtThetaY = null) {
  const stations = [
    { dy: -halfH,        dr: -0.0008,     wx: halfW * 0.90 },
    { dy: -halfH * 0.84, dr: lift * 0.88, wx: halfW },
    { dy:  0,            dr: lift,        wx: halfW * 1.04 },
    { dy:  halfH * 0.84, dr: lift * 0.88, wx: halfW },
    { dy:  halfH,        dr: -0.0008,     wx: halfW * 0.90 },
  ];
  const th = angleRad;
  const ct = Math.cos(th), st = Math.sin(th);
  const tan = [-st, 0, ct];
  const loftPts = stations.map((s) => {
    const y = yCenter + s.dy;
    const baseR = rAtThetaY ? rAtThetaY(th, y) : null;
    return {
      x: baseR !== null ? ct * (baseR + s.dr) : ct * (rx + s.dr),
      y,
      z: zOff + (baseR !== null ? st * (baseR + s.dr) : st * (rz + s.dr)),
      rx: s.wx,
      rz: 0.0026,
    };
  });
  return buildOrganicLoft(loftPts, 10, { baseAxis: tan, capBottom: true, capTop: true });
}

/**
 * Watertight Surface Nets extractor with:
 * - Newton zero-crossing projection onto exact analytic SDF isosurface
 * - Shrink-free Taubin smoothing
 * - True SDF outward gradient winding per triangle + full BFS manifold winding repair!
 * Guarantees 0 open edges & 0 flipped/missing faces!
 */
function buildWatertightSurfaceNet(evalSDF, {
  min,
  max,
  step,
  projectSteps = 3,
  smoothIters = 4,
} = {}) {
  const nx = Math.ceil((max[0] - min[0]) / step) + 1;
  const ny = Math.ceil((max[1] - min[1]) / step) + 1;
  const nz = Math.ceil((max[2] - min[2]) / step) + 1;
  const slice = nx * ny;
  const field = new Float32Array(nx * ny * nz);

  for (let k = 0; k < nz; k++) {
    const z = min[2] + k * step;
    const zOff = k * slice;
    for (let j = 0; j < ny; j++) {
      const y = min[1] + j * step;
      const yOff = zOff + j * nx;
      for (let i = 0; i < nx; i++) {
        field[yOff + i] = evalSDF(min[0] + i * step, y, z);
      }
    }
  }

  const cubeEdges = [
    [0, 1], [2, 3], [4, 5], [6, 7],
    [0, 2], [1, 3], [4, 6], [5, 7],
    [0, 4], [1, 5], [2, 6], [3, 7],
  ];
  const cellVert = new Int32Array((nx - 1) * (ny - 1) * (nz - 1));
  cellVert.fill(-1);
  const cSlice = (nx - 1) * (ny - 1);

  const positions = [];
  const uvs = [];
  const vals = new Float32Array(8);
  const cxOff = [0, 1, 0, 1, 0, 1, 0, 1];
  const cyOff = [0, 0, 1, 1, 0, 0, 1, 1];
  const czOff = [0, 0, 0, 0, 1, 1, 1, 1];

  const grad = (x, y, z) => {
    const e = step * 0.14;
    return [
      evalSDF(x + e, y, z) - evalSDF(x - e, y, z),
      evalSDF(x, y + e, z) - evalSDF(x, y - e, z),
      evalSDF(x, y, z + e) - evalSDF(x, y, z - e),
    ];
  };

  for (let k = 0; k < nz - 1; k++) {
    for (let j = 0; j < ny - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        let mask = 0;
        for (let c = 0; c < 8; c++) {
          const v = field[(k + czOff[c]) * slice + (j + cyOff[c]) * nx + (i + cxOff[c])];
          vals[c] = v;
          if (v < 0) mask |= 1 << c;
        }
        if (mask === 0 || mask === 255) continue;

        let sx = 0, sy = 0, sz = 0, cnt = 0;
        for (let e = 0; e < 12; e++) {
          const a = cubeEdges[e][0], b = cubeEdges[e][1];
          const va = vals[a], vb = vals[b];
          if ((va < 0) === (vb < 0)) continue;
          const denom = vb - va;
          const t = Math.abs(denom) > 1e-8 ? clamp01(-va / denom) : 0.5;
          sx += lerp(cxOff[a], cxOff[b], t);
          sy += lerp(cyOff[a], cyOff[b], t);
          sz += lerp(czOff[a], czOff[b], t);
          cnt++;
        }
        const inv = 1 / Math.max(1, cnt);
        let vx = min[0] + (i + sx * inv) * step;
        let vy = min[1] + (j + sy * inv) * step;
        let vz = min[2] + (k + sz * inv) * step;

        for (let p = 0; p < projectSteps; p++) {
          const f = evalSDF(vx, vy, vz);
          const [gx, gy, gz] = grad(vx, vy, vz);
          const gLen = Math.hypot(gx, gy, gz);
          if (gLen > 1e-6) {
            const sl = clamp(f * 0.78, -step * 0.38, step * 0.38);
            vx -= (gx / gLen) * sl;
            vy -= (gy / gLen) * sl;
            vz -= (gz / gLen) * sl;
          }
        }

        const vid = positions.length / 3;
        cellVert[k * cSlice + j * (nx - 1) + i] = vid;
        positions.push(vx, vy, vz);
        uvs.push(clamp01((vx - min[0]) / (max[0] - min[0])), clamp01((vy - min[1]) / (max[1] - min[1])));
      }
    }
  }

  // Emit quads using strictly consistent axis-right-hand-rule order (NO per-triangle guesswork flips!)
  const indices = [];
  const cv = (i, j, k) => cellVert[k * cSlice + j * (nx - 1) + i];
  const emitQuad = (q0, q1, q2, q3, positive) => {
    if (q0 < 0 || q1 < 0 || q2 < 0 || q3 < 0) return;
    if (positive) indices.push(q0, q1, q2, q0, q2, q3);
    else indices.push(q0, q2, q1, q0, q3, q2);
  };

  // X edges: tangent=(+1,0,0), CCW loop in YZ = (j-1,k-1) -> (j,k-1) -> (j,k) -> (j-1,k)
  for (let k = 1; k < nz - 1; k++) {
    for (let j = 1; j < ny - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        const va = field[k * slice + j * nx + i];
        const vb = field[k * slice + j * nx + i + 1];
        if ((va < 0) !== (vb < 0)) {
          emitQuad(cv(i, j - 1, k - 1), cv(i, j, k - 1), cv(i, j, k), cv(i, j - 1, k), va < 0);
        }
      }
    }
  }
  // Y edges: tangent=(0,+1,0), CCW loop in ZX = (i-1,k-1) -> (i-1,k) -> (i,k) -> (i,k-1)
  for (let k = 1; k < nz - 1; k++) {
    for (let j = 0; j < ny - 1; j++) {
      for (let i = 1; i < nx - 1; i++) {
        const va = field[k * slice + j * nx + i];
        const vb = field[k * slice + (j + 1) * nx + i];
        if ((va < 0) !== (vb < 0)) {
          emitQuad(cv(i - 1, j, k - 1), cv(i - 1, j, k), cv(i, j, k), cv(i, j, k - 1), va < 0);
        }
      }
    }
  }
  // Z edges: tangent=(0,0,+1), CCW loop in XY = (i-1,j-1) -> (i,j-1) -> (i,j) -> (i-1,j)
  for (let k = 0; k < nz - 1; k++) {
    for (let j = 1; j < ny - 1; j++) {
      for (let i = 1; i < nx - 1; i++) {
        const va = field[k * slice + j * nx + i];
        const vb = field[(k + 1) * slice + j * nx + i];
        if ((va < 0) !== (vb < 0)) {
          emitQuad(cv(i - 1, j - 1, k), cv(i, j - 1, k), cv(i, j, k), cv(i - 1, j, k), va < 0);
        }
      }
    }
  }

  taubinSmooth(positions, indices, smoothIters, 0.42, -0.44);
  // 100% mathematically consistent outward winding across EVERY connected component!
  fixManifoldConsistentWinding(positions, indices);

  const geo = new Geometry();
  geo.setAttribute('position', new Float32Array(positions), 3);
  geo.setAttribute('uv', new Float32Array(uvs), 2);
  geo.setIndex(indices.length > 65535 ? new Uint32Array(indices) : new Uint16Array(indices));
  geo.computeNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Chamarra en UNA sola malla: torso y mangas se funden en un mismo campo de distancia,
 * con arrugas y con holgura sobre el cuerpo para que la malla de abajo no traspase.
 */
function buildUnifiedJacket(armJoints, bodySDF, thickness = 0.014) {
  const smin = (a, b, k) => { const h = clamp01(0.5 + 0.5 * (b - a) / k); return lerp(b, a, h) - k * h * (1 - h); };
  const arms = [-1, 1].map((side) => {
    const aj = armJoints[side < 0 ? 'L' : 'R'];
    const sh = aj.shoulder, el = aj.elbow, wr = aj.wrist;
    const fDir = vNorm(vSub(wr, el));
    const cuff = vAdd(wr, vScale(fDir, -0.022));
    const chain = [
      [[side * 0.130, 1.386, sh[2]], 0.078],
      [[sh[0], sh[1] - 0.008, sh[2]], 0.078],
      [lerpP(sh, el, 0.55), 0.078],
      [el, 0.074],
      [lerpP(el, cuff, 0.30), 0.072],
      [lerpP(el, cuff, 0.75), 0.052],
      [vAdd(cuff, vScale(fDir, 0.02)), 0.043],
    ];
    return { side, aj, sh, el, wr, fDir, cuff, chain };
  });

  // distancia a la manga y posición a lo largo del brazo
  const armDist = (a, x, y, z) => {
    let best = 1e9, along = 0, acc = 0;
    for (let i = 0; i < a.chain.length - 1; i++) {
      const [p0, r0] = a.chain[i], [p1, r1] = a.chain[i + 1];
      const d = vSub(p1, p0), len = vLen(d);
      const t = clamp01(vDot(vSub([x, y, z], p0), d) / Math.max(1e-6, len * len));
      const q = lerpP(p0, p1, t);
      const dist = vLen(vSub([x, y, z], q)) - lerp(r0, r1, t);
      if (dist < best) { best = dist; along = acc + t * len; }
      acc += len;
    }
    return { d: best, along, total: acc };
  };

  const cache = new Map();
  const torsoDist = (x, y, z) => {
    const yc = clamp(y, 0.955, 1.482);
    const key = Math.round(yc * 2000);
    let k = cache.get(key);
    if (!k) {
      const zf = evalJacketDrapePoint(yc, Math.PI * 0.5, thickness).z;
      const zb = evalJacketDrapePoint(yc, -Math.PI * 0.5, thickness).z;
      k = { rx: evalJacketDrapePoint(yc, 0, thickness).x, rz: (zf - zb) * 0.5, zc: (zf + zb) * 0.5 };
      cache.set(key, k);
    }
    // descarte rápido lejos de la superficie
    const rough = Math.hypot(x / k.rx, (z - k.zc) / k.rz);
    if (rough > 1.45 || rough < 0.60) return Math.max((rough - 1) * k.rz, y - 1.482);
    const pt = evalJacketDrapePoint(yc, Math.atan2((z - k.zc) / k.rz, x / k.rx), thickness);
    const d = Math.hypot(x, z - k.zc) - Math.hypot(pt.x, pt.z - k.zc);
    return Math.max(d, y - 1.482);
  };

  const solid = (x, y, z) => {
    const side = x < 0 ? 0 : 1;
    const a = arms[side];
    const arm = armDist(a, x, y, z);
    // línea del hombro continua (sin piquito ni bajada)
    const shoulderLine = y - (1.474 - 0.40 * Math.max(0, Math.abs(x) - 0.16));
    let sleeve = -smin(-arm.d, -shoulderLine, 0.03);
    let d = smin(torsoDist(x, y, z), sleeve, 0.028);
    // holgura garantizada sobre el cuerpo (no traspasa)
    if (y > 0.95 && y < 1.5 && d < 0.035 && d > -0.05) d = Math.min(d, bodySDF(x, y, z) - thickness - 0.006);
    return d;
  };

  const shell = (x, y, z) => {
    const d = solid(x, y, z);
    let f = Math.max(d, -(d + thickness + 0.003)); // pared > 2 vóxeles: sin agujeros
    f = Math.max(f, 0.955 - y); // dobladillo
    // cuello
    const neck = 1 - Math.hypot(x / 0.100, (z + 0.004) / 0.078);
    f = Math.max(f, Math.min(neck * 0.078, y - 1.43));
    // abertura frontal
    if (y > 0.94 && z > 0) {
      const yc = clamp(y, 0.955, 1.482);
      const v = (yc - 0.955) / (1.482 - 0.955);
      const edge = evalJacketDrapePoint(yc, Math.PI * 0.5 - evalJacketGap(v), thickness).x;
      f = Math.max(f, Math.min(edge - Math.abs(x), z - 0.02));
    }
    // puños abiertos
    const a = arms[x < 0 ? 0 : 1];
    const past = vDot(vSub([x, y, z], a.cuff), a.fDir);
    if (Math.abs(x) > 0.36) f = Math.max(f, past);
    return f;
  };

  // ---- Pliegues de tela gruesa: diagonales, de largo limitado, valle marcado y lomo suave ----
  // manga: [posición en el brazo (m), ángulo alrededor, inclinación, largo angular, profundidad, ancho]
  const SLEEVE_FOLDS = [
    [0.125,  0.3,  0.040, 0.9, 0.0070, 0.016], // tirón desde la axila
    [0.165, -0.6, -0.035, 0.8, 0.0055, 0.014],
    [0.215,  2.6,  0.030, 0.9, 0.0045, 0.016],
    [0.305,  0.5, -0.034, 1.1, 0.0080, 0.014], // abanico en el codo
    [0.345,  0.1,  0.006, 1.2, 0.0090, 0.013],
    [0.385,  0.6,  0.032, 1.0, 0.0075, 0.014],
    [0.350,  3.0, -0.028, 0.8, 0.0050, 0.015],
    [0.490, -0.2,  0.022, 1.3, 0.0065, 0.012], // tela amontonada sobre el puño
    [0.525,  1.6, -0.024, 1.3, 0.0070, 0.012],
    [0.505, -2.2,  0.018, 1.1, 0.0055, 0.012],
  ];
  // torso: [x0, y0, x1, y1, profundidad, ancho] (se reflejan a ambos lados)
  const TORSO_FOLDS = [
    [0.175, 1.305, 0.105, 1.205, 0.0065, 0.016],
    [0.185, 1.245, 0.095, 1.150, 0.0050, 0.014],
    [0.175, 1.085, 0.085, 1.055, 0.0060, 0.013],
    [0.150, 1.040, 0.060, 1.050, 0.0045, 0.012],
    [0.140, 1.300, 0.040, 1.180, 0.0040, 0.018],
  ];
  const profile = (d, w) => 0.6 * Math.exp(-(((Math.abs(d) - 1.3 * w) / w) ** 2)) - Math.exp(-((d / (0.65 * w)) ** 2));
  const foldAt = (x, y, z) => {
    const a = arms[x < 0 ? 0 : 1];
    const arm = armDist(a, x, y, z);
    if (Math.abs(x) > 0.13 && arm.d < torsoDist(x, y, z)) {
      const q = vSub([x, y, z], a.sh);
      const axis = arm.along < vLen(vSub(a.el, a.sh)) + 0.085 ? vNorm(vSub(a.el, a.sh)) : a.fDir;
      const rad = vSub(q, vScale(axis, vDot(q, axis)));
      const out = vNorm(vCross([0, 0, 1], axis));
      const phi = Math.atan2(vDot(rad, out) * (out[0] * a.side < 0 ? -1 : 1), rad[2]);
      let v = 0;
      for (const [s0, p0, slope, len, depth, w] of SLEEVE_FOLDS) {
        const dp = Math.atan2(Math.sin(phi - p0), Math.cos(phi - p0));
        v += depth * Math.exp(-((dp / len) ** 4)) * profile(arm.along - s0 - slope * dp, w);
      }
      return { v, n: vNorm(rad) };
    }
    const ax = Math.abs(x);
    let v = 0;
    for (const [x0, y0, x1, y1, depth, w] of TORSO_FOLDS) {
      const dx = x1 - x0, dy = y1 - y0;
      const t = clamp01(((ax - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy));
      const d = Math.hypot(ax - x0 - t * dx, y - y0 - t * dy);
      v += depth * Math.sin(Math.PI * (0.12 + 0.76 * t)) * profile(d, w);
    }
    return { v, n: vNorm([x, 0, z]) };
  };

  const geo = buildWatertightSurfaceNet(shell, {
    min: [-0.60, 0.93, -0.21], max: [0.60, 1.53, 0.21], step: 0.0083, projectSteps: 1, smoothIters: 4,
  });
  // se desplazan por igual las dos caras de la tela, y nunca más de 3 mm hacia el cuerpo
  const pos = geo.attributes.position.array;
  const shadeByVertex = new Float32Array(pos.length / 3);
  for (let i = 0; i < pos.length; i += 3) {
    const { v, n } = foldAt(pos[i], pos[i + 1], pos[i + 2]);
    const off = Math.max(-0.003, v + 0.0015);
    for (let c = 0; c < 3; c++) pos[i + c] += n[c] * off;
    shadeByVertex[i / 3] = clamp(1 + v * 24, 0.78, 1.12);
  }
  geo._m3dShades = shadeByVertex; // sombra suave dentro de cada pliegue
  geo.computeNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  const isSleeve = (x, y, z) => Math.abs(x) > 0.13 && armDist(arms[x < 0 ? 0 : 1], x, y, z).d < torsoDist(x, y, z);
  // franjas y cierres siguen los mismos pliegues para no quedar flotando
  const follow = (g, lift) => {
    const a = g.attributes.position.array;
    const e = 0.002;
    for (let i = 0; i < a.length; i += 3) {
      const p = [a[i], a[i + 1], a[i + 2]];
      const target = lift + (torsoDist(p[0], p[1], p[2]) > 0.004 ? 0.0025 : 0);
      for (let it = 0; it < 4; it++) {
        const d = solid(p[0], p[1], p[2]);
        const n = vNorm([
          solid(p[0] + e, p[1], p[2]) - solid(p[0] - e, p[1], p[2]),
          solid(p[0], p[1] + e, p[2]) - solid(p[0], p[1] - e, p[2]),
          solid(p[0], p[1], p[2] + e) - solid(p[0], p[1], p[2] - e),
        ]);
        const step = clamp(d - target, -0.012, 0.012);
        for (let c = 0; c < 3; c++) p[c] -= n[c] * step;
      }
      const { v, n } = foldAt(p[0], p[1], p[2]);
      const off = Math.max(-0.003, v + 0.0015);
      for (let c = 0; c < 3; c++) a[i + c] = p[c] + n[c] * off;
    }
    g.computeNormals();
    return g;
  };
  return { geo, isSleeve, follow };
}

function createUnifiedBodyBuilder(name, boneIndexMap) {
  const positions = [];
  const uvs = [];
  const colors = [];
  const indices = [];
  const skinIdx = [];
  const skinWt = [];
  let vOff = 0;

  const pushWeight = (rawPairs) => {
    const merged = new Map();
    for (const p of rawPairs) {
      if (!p || p[0] < 0 || p[1] <= 1e-5) continue;
      merged.set(p[0], (merged.get(p[0]) || 0) + p[1]);
    }
    const filtered = Array.from(merged.entries()).sort((a, b) => b[1] - a[1]).slice(0, 4);
    let sum = 0;
    for (const p of filtered) sum += p[1];
    if (sum <= 1e-6) {
      skinIdx.push(boneIndexMap.get('Hips') ?? 0, 0, 0, 0);
      skinWt.push(1, 0, 0, 0);
      return;
    }
    for (let k = 0; k < 4; k++) {
      if (k < filtered.length) {
        skinIdx.push(filtered[k][0]);
        skinWt.push(filtered[k][1] / sum);
      } else {
        skinIdx.push(0);
        skinWt.push(0);
      }
    }
  };

  return {
    add(geo, colorHex, { pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1], matrix = null, colorFn = null } = {}, weightFn) {
      let e;
      if (matrix) {
        e = matrix.elements;
      } else {
        const m = new Mesh(geo, null);
        m.position.set(pos[0], pos[1], pos[2]);
        m.rotation.set(rot[0], rot[1], rot[2]);
        m.scale.set(scale[0], scale[1], scale[2]);
        m.updateWorldMatrix(true, false);
        e = m.matrixWorld.elements;
      }
      const baseRgb = hexToRgb(colorHex);
      const pArr = geo.attributes.position.array;
      const uvArr = geo.attributes.uv?.array;
      const shades = geo._m3dShades || null;
      const count = pArr.length / 3;

      for (let i = 0; i < count; i++) {
        const o = i * 3;
        const x = pArr[o], y = pArr[o + 1], z = pArr[o + 2];
        const wx = e[0] * x + e[4] * y + e[8] * z + e[12];
        const wy = e[1] * x + e[5] * y + e[9] * z + e[13];
        const wz = e[2] * x + e[6] * y + e[10] * z + e[14];
        positions.push(wx, wy, wz);
        uvs.push(uvArr ? uvArr[i * 2] : 0, uvArr ? uvArr[i * 2 + 1] : 0);

        const s = shades ? shades[i] : 1;
        const rgb = colorFn ? colorFn(wx, wy, wz, baseRgb, s, x, y, z) : mulRgb(baseRgb, s);
        colors.push(clamp01(rgb[0]), clamp01(rgb[1]), clamp01(rgb[2]));
        pushWeight(weightFn(wx, wy, wz, x, y, z));
      }

      const idx = geo.index?.array;
      if (idx) {
        for (let i = 0; i < idx.length; i++) indices.push(idx[i] + vOff);
      } else {
        for (let i = 0; i < count; i++) indices.push(vOff + i);
      }
      vOff += count;
    },
    smoothRange(vStart, vEnd, boneNames, iterations = 8, selfWeight = 0.45) {
      const edgeSet = new Set();
      const ea = [], eb = [];
      for (let t = 0; t < indices.length; t += 3) {
        const t0 = indices[t], t1 = indices[t + 1], t2 = indices[t + 2];
        for (const [u, v] of [[t0, t1], [t1, t2], [t2, t0]]) {
          if (u < vStart || u >= vEnd || v < vStart || v >= vEnd) continue;
          const lo = u < v ? u : v, hi = u < v ? v : u;
          const key = lo * 262144 + hi;
          if (!edgeSet.has(key)) { edgeSet.add(key); ea.push(lo); eb.push(hi); }
        }
      }
      const count = vEnd - vStart;
      let cur = Array.from({ length: count }, (_, k) => {
        const m = new Map();
        const o = (vStart + k) * 4;
        for (let j = 0; j < 4; j++) {
          const w = skinWt[o + j];
          if (w > 1e-5) m.set(skinIdx[o + j], (m.get(skinIdx[o + j]) || 0) + w);
        }
        return m;
      });
      const nbrs = Array.from({ length: count }, () => []);
      for (let e = 0; e < ea.length; e++) {
        nbrs[ea[e] - vStart].push(eb[e] - vStart);
        nbrs[eb[e] - vStart].push(ea[e] - vStart);
      }
      const isL = boneNames.map((n) => n.endsWith('.L'));
      const isR = boneNames.map((n) => n.endsWith('.R'));
      const hipsIdx = boneNames.indexOf('Hips');
      const nbrWeightTotal = 1 - selfWeight;

      for (let it = 0; it < iterations; it++) {
        const next = cur.map((m, i) => {
          const list = nbrs[i];
          if (!list.length) return m;
          const wx = positions[(vStart + i) * 3];
          const acc = new Map();
          for (const [b, w] of m.entries()) acc.set(b, (acc.get(b) || 0) + w * selfWeight);
          const nShare = nbrWeightTotal / list.length;
          for (let j = 0; j < list.length; j++) {
            for (const [b, w] of cur[list[j]].entries()) acc.set(b, (acc.get(b) || 0) + w * nShare);
          }
          for (const b of Array.from(acc.keys())) {
            if (isL[b] && wx >= 0) {
              const v = acc.get(b); acc.delete(b);
              if (hipsIdx >= 0) acc.set(hipsIdx, (acc.get(hipsIdx) || 0) + v);
            } else if (isR[b] && wx <= 0) {
              const v = acc.get(b); acc.delete(b);
              if (hipsIdx >= 0) acc.set(hipsIdx, (acc.get(hipsIdx) || 0) + v);
            }
          }
          const top = Array.from(acc.entries()).sort((a, b) => b[1] - a[1]).slice(0, 4);
          let sum = 0;
          for (const p of top) sum += p[1];
          const out = new Map();
          if (sum > 1e-6) for (const p of top) out.set(p[0], p[1] / sum);
          else if (hipsIdx >= 0) out.set(hipsIdx, 1);
          return out;
        });
        cur = next;
      }

      for (let i = 0; i < count; i++) {
        const o = (vStart + i) * 4;
        const top = Array.from(cur[i].entries()).sort((a, b) => b[1] - a[1]).slice(0, 4);
        let sum = 0;
        for (const p of top) sum += p[1];
        for (let k = 0; k < 4; k++) {
          if (k < top.length && sum > 1e-6) { skinIdx[o + k] = top[k][0]; skinWt[o + k] = top[k][1] / sum; }
          else { skinIdx[o + k] = 0; skinWt[o + k] = 0; }
        }
      }
    },
    getVertexCount() { return vOff; },
    /** Suma otra pieza a esta malla. */
    append(other) {
      const d = other.data;
      for (const i of d.indices) indices.push(i + vOff);
      for (const v of d.positions) positions.push(v);
      for (const v of d.colors) colors.push(v);
      for (const v of d.skinIdx) skinIdx.push(v);
      for (const v of d.skinWt) skinWt.push(v);
      for (let i = 0; i < d.positions.length / 3; i++) uvs.push(0, 0);
      vOff += d.positions.length / 3;
    },
    /** Crea una prenda copiando los triángulos elegidos de otra malla, separados de la piel y con los mismos pesos. */
    copyFrom(src, count, normals, keep, offset, colorFn, hem) {
      const s = src.data, map = new Map();
      const take = (i) => {
        if (map.has(i)) return map.get(i);
        const p = [0, 1, 2].map((k) => s.positions[i * 3 + k] + normals[i * 3 + k] * offset);
        if (hem && !keep(i)) hem(i, p);
        positions.push(...p);
        const c = [s.colors[i * 3], s.colors[i * 3 + 1], s.colors[i * 3 + 2]];
        colors.push(...(colorFn ? colorFn(c, p) : c));
        uvs.push(0, 0);
        for (let k = 0; k < 4; k++) { skinIdx.push(s.skinIdx[i * 4 + k]); skinWt.push(s.skinWt[i * 4 + k]); }
        map.set(i, vOff);
        return vOff++;
      };
      for (let t = 0; t < s.indices.length; t += 3) {
        const tri = [s.indices[t], s.indices[t + 1], s.indices[t + 2]];
        if (tri.every((i) => i < count) && tri.some(keep)) indices.push(...tri.map(take));
      }
    },
    get data() { return { positions, colors, skinIdx, skinWt, indices }; },
    /** Une dos partes (antebrazo y mano) en una sola superficie: las corta por el mismo plano y cose los bordes. */
    stitch(inA, inB, point, dir, fore, hand) {
      const height = (i) => [0, 1, 2].reduce((sum, k) => sum + (positions[i * 3 + k] - point[k]) * dir[k], 0);
      const near = (i) => Math.hypot(...[0, 1, 2].map((k) => positions[i * 3 + k] - point[k])) < (fore === undefined ? 0.11 : 0.19); // el tobillo no debe alcanzar la otra pierna
      // quita los triángulos que tocan la franja de unión y devuelve el borde limpio que queda
      const cut = (inside, sign) => {
        // recorta los triángulos justo en el plano (no solo los borra), así el borde queda cerrado y parejo
        const out = [], split = new Map(), nextOf = new Map();
        const dist = (i) => height(i) * sign + 0.009;
        const onPlane = (a, b) => {
          const key = a < b ? a + ':' + b : b + ':' + a;
          if (!split.has(key)) {
            const t = dist(a) / (dist(a) - dist(b)), src = t < 0.5 ? a : b;
            positions.push(...[0, 1, 2].map((k) => lerp(positions[a * 3 + k], positions[b * 3 + k], t)));
            for (let k = 0; k < 3; k++) colors.push(colors[src * 3 + k]);
            uvs.push(uvs[src * 2], uvs[src * 2 + 1]);
            for (let k = 0; k < 4; k++) { skinIdx.push(skinIdx[src * 4 + k]); skinWt.push(skinWt[src * 4 + k]); }
            split.set(key, vOff++);
          }
          return split.get(key);
        };
        for (let t = 0; t < indices.length; t += 3) {
          const tri = [indices[t], indices[t + 1], indices[t + 2]];
          if (!tri.every((i) => inside(i) && near(i)) || tri.every((i) => dist(i) <= 0)) { out.push(...tri); continue; }
          const poly = [];
          let exit = -1, enter = -1;
          for (let k = 0; k < 3; k++) {
            const a = tri[k], b = tri[(k + 1) % 3];
            const inA0 = dist(a) <= 0, inB0 = dist(b) <= 0;
            if (inA0) poly.push(a);
            if (inA0 !== inB0) {
              const m = onPlane(a, b);
              poly.push(m);
              if (inA0) exit = m; else enter = m;
            }
          }
          if (exit >= 0 && enter >= 0) nextOf.set(exit, enter);
          for (let k = 1; k + 1 < poly.length; k++) out.push(poly[0], poly[k], poly[k + 1]);
        }
        indices.length = 0;
        for (const i of out) indices.push(i);
        // el borde en su orden real: se sigue arista por arista y se queda el lazo más largo
        let best = [];
        const seen = new Set();
        for (const first of nextOf.keys()) {
          const loop = [];
          for (let i = first; i !== undefined && !seen.has(i); i = nextOf.get(i)) { seen.add(i); loop.push(i); }
          if (loop.length > best.length) best = loop;
        }
        return best;
      };
      const ringA = cut(inA, 1), ringB = cut(inB, -1);
      if (ringA.length < 3 || ringB.length < 3) return false;
      // el antebrazo se afina poco a poco hasta el grosor de la muñeca (sin escalón)
      const centerOf = (ring) => [0, 1, 2].map((k) => ring.reduce((sum, i) => sum + positions[i * 3 + k], 0) / ring.length);
      const radial = (i, c) => {
        const d = [0, 1, 2].map((k) => positions[i * 3 + k] - c[k]);
        const along = vDot(d, dir);
        return d.map((value, k) => value - dir[k] * along);
      };
      const cB = centerOf(ringB);
      const span = fore === undefined ? 0.06 : 0.17; // largo de la transición
      // en cada dirección el antebrazo toma el radio que tiene la muñeca justo ahí
      const side1 = vNorm(vSub([0, 0, 1], vScale(dir, dir[2])));
      const side2 = vCross(dir, side1);
      const turn = (r) => Math.atan2(vDot(r, side2), vDot(r, side1));
      const profile = ringB.map((i) => { const r = radial(i, cB); return [turn(r), Math.hypot(...r)]; }).sort((p, q) => p[0] - q[0]);
      const radiusAt = (ang) => {
        let n = profile.findIndex((e) => e[0] >= ang);
        if (n < 0) n = 0;
        const hi = profile[n], lo = profile[(n + profile.length - 1) % profile.length];
        const span = (hi[0] - lo[0] + Math.PI * 2) % (Math.PI * 2) || 1;
        return lerp(lo[1], hi[1], clamp01(((ang - lo[0] + Math.PI * 2) % (Math.PI * 2)) / span));
      };
      for (const i of new Set(indices)) {
        const h = height(i);
        if (!(inA(i) || ringA.includes(i)) || !near(i) || h < -span || h > -0.0085) continue;
        const t = clamp01((h + span) / (span - 0.009));
        const w = t * t * (3 - 2 * t);
        const r = radial(i, cB);
        const len = Math.hypot(...r) || 1;
        const scale = radiusAt(turn(r)) / len - 1;
        for (let k = 0; k < 3; k++) positions[i * 3 + k] += r[k] * scale * w;
      }
      // puente de varios anillos entre los dos bordes (queda cerrado y con vértices para suavizar)
      const all = [...ringA, ...ringB];
      const mid = [0, 1, 2].map((k) => all.reduce((sum, i) => sum + positions[i * 3 + k], 0) / all.length);
      const u = vNorm(vSub([0, 0, 1], vScale(dir, dir[2])));
      const v = [dir[1] * u[2] - dir[2] * u[1], dir[2] * u[0] - dir[0] * u[2], dir[0] * u[1] - dir[1] * u[0]];
      const point3 = (i) => [positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]];
      const angleOf = (i) => Math.atan2(vDot(vSub(point3(i), mid), v), vDot(vSub(point3(i), mid), u));
      // cada borde se mide por longitud de arco, empezando en el mismo lado
      const measure = (loop) => {
        let first = 0;
        loop.forEach((i, n) => { if (Math.abs(angleOf(i)) < Math.abs(angleOf(loop[first]))) first = n; });
        const ids = [...loop.slice(first), ...loop.slice(0, first)];
        const acc = [0];
        for (let n = 0; n < ids.length; n++) acc.push(acc[n] + vLen(vSub(point3(ids[(n + 1) % ids.length]), point3(ids[n]))));
        const total = acc[ids.length] || 1;
        return ids.map((i, n) => [acc[n] / total, i]);
      };
      // puente cerrado: cada arista del borde se usa en sentido contrario al de la piel
      const zip = (A, B) => {
        let ia = 0, ib = 0;
        const id = (R, n) => R[n % R.length][1];
        const t = (R, n) => (n >= R.length ? 1 + R[n % R.length][0] : R[n][0]);
        while (ia < A.length || ib < B.length) {
          const stepA = ib >= B.length || (ia < A.length && t(A, ia + 1) < t(B, ib + 1));
          if (stepA) { indices.push(id(A, ia + 1), id(A, ia), id(B, ib)); ia++; }
          else { indices.push(id(B, ib), id(B, ib + 1), id(A, ia)); ib++; }
        }
      };
      const A = measure(ringA), B = measure([...ringB].reverse());
      const sample = (R, at) => {
        let n = R.findIndex((e) => e[0] > at);
        if (n < 0) n = R.length;
        const lo = R[n - 1], hi = R[n % R.length];
        const end = n === R.length ? 1 : hi[0];
        const f = clamp01((at - lo[0]) / ((end - lo[0]) || 1));
        return { p: [0, 1, 2].map((k) => lerp(positions[lo[1] * 3 + k], positions[hi[1] * 3 + k], f)), i: f < 0.5 ? lo[1] : hi[1] };
      };
      const SEG = 48, LAYERS = 4;
      let prevRing = A;
      for (let l = 1; l <= LAYERS; l++) {
        const ring = [];
        for (let j = 0; j < SEG; j++) {
          const a = sample(A, j / SEG), b = sample(B, j / SEG), w = l / (LAYERS + 1);
          const src = w < 0.5 ? a.i : b.i;
          positions.push(...[0, 1, 2].map((k) => lerp(a.p[k], b.p[k], w)));
          for (let k = 0; k < 3; k++) colors.push(colors[src * 3 + k]);
          uvs.push(uvs[src * 2], uvs[src * 2 + 1]);
          for (let k = 0; k < 4; k++) { skinIdx.push(skinIdx[src * 4 + k]); skinWt.push(skinWt[src * 4 + k]); }
          ring.push([j / SEG, vOff++]);
        }
        zip(prevRing, ring);
        prevRing = ring;
      }
      zip(prevRing, B);
      // se suavizan los pesos alrededor de la costura para que la muñeca se doble sin estirarse
      const next = new Map();
      for (let t = 0; t < indices.length; t += 3) {
        for (let k = 0; k < 3; k++) {
          const i = indices[t + k], j = indices[t + ((k + 1) % 3)];
          if (!near(i) || !near(j)) continue;
          if (!next.has(i)) next.set(i, new Set());
          if (!next.has(j)) next.set(j, new Set());
          next.get(i).add(j); next.get(j).add(i);
        }
      }
      const read = (i) => new Map([0, 1, 2, 3].filter((k) => skinWt[i * 4 + k] > 0).map((k) => [skinIdx[i * 4 + k], skinWt[i * 4 + k]]));
      let weights = new Map([...next.keys()].map((i) => [i, read(i)]));
      const free = [...next.keys()].filter((i) => Math.abs(height(i)) < 0.075);
      for (let it = 0; it < 40; it++) {
        const out = new Map(weights);
        for (const i of free) {
          const m = new Map();
          const addW = (src, f) => { for (const [b, w] of src) m.set(b, (m.get(b) || 0) + w * f); };
          addW(weights.get(i), 0.4);
          for (const j of next.get(i)) addW(weights.get(j), 0.6 / next.get(i).size);
          out.set(i, m);
        }
        weights = out;
      }
      // se relaja la forma alrededor de la costura para borrar el escalón
      for (let it = 0; it < 24; it++) {
        const k0 = it % 2 ? -0.53 : 0.5;
        const prev = positions.slice();
        for (const i of free) {
          const fall = 1 - Math.abs(height(i)) / 0.075;
          for (let k = 0; k < 3; k++) {
            let sum = 0;
            for (const j of next.get(i)) sum += prev[j * 3 + k];
            positions[i * 3 + k] += (sum / next.get(i).size - prev[i * 3 + k]) * k0 * Math.min(1, fall * 2);
          }
        }
      }
      for (const i of free) {
        const top = [...weights.get(i)].sort((p, q) => q[1] - p[1]).slice(0, 4);
        const sum = top.reduce((total, [, w]) => total + w, 0);
        for (let k = 0; k < 4; k++) {
          skinIdx[i * 4 + k] = top[k] ? top[k][0] : 0;
          skinWt[i * 4 + k] = top[k] ? top[k][1] / sum : 0;
        }
      }
      return true;
    },
    /** Alisa la tela para que no calque los músculos (sin hundirse en la piel) y dobla los bordes hacia dentro. */
    tailor(offset, thickness, rounds = 14) {
      const n = vOff;
      const start = positions.slice();
      const near = Array.from({ length: n }, () => new Set());
      const edges = new Map();
      for (let t = 0; t < indices.length; t += 3) {
        for (let k = 0; k < 3; k++) {
          const a = indices[t + k], b = indices[t + ((k + 1) % 3)];
          near[a].add(b); near[b].add(a);
          const key = a < b ? a * 1e6 + b : b * 1e6 + a;
          edges.set(key, edges.has(key) ? null : [a, b]);
        }
      }
      const border = [...edges.values()].filter(Boolean);
      const fixed = new Set(border.flat());
      const normalOf = () => {
        const g = new Geometry();
        g.setAttribute('position', new Float32Array(positions), 3);
        g.setIndex(new Uint32Array(indices));
        g.computeNormals();
        return g.attributes.normal.array;
      };
      const skinNormal = normalOf();
      for (let r = 0; r < rounds; r++) {
        const prev = positions.slice();
        for (let i = 0; i < n; i++) {
          if (fixed.has(i) || !near[i].size) continue;
          for (let k = 0; k < 3; k++) {
            let sum = 0;
            for (const j of near[i]) sum += prev[j * 3 + k];
            positions[i * 3 + k] = prev[i * 3 + k] * 0.4 + (sum / near[i].size) * 0.6;
          }
          // nunca más cerca de la piel que al empezar
          let out = 0;
          for (let k = 0; k < 3; k++) out += (positions[i * 3 + k] - start[i * 3 + k]) * skinNormal[i * 3 + k];
          if (out < 0) for (let k = 0; k < 3; k++) positions[i * 3 + k] -= skinNormal[i * 3 + k] * out;
        }
      }
      const normal = normalOf();
      const fold = new Map();
      const folded = (i) => {
        if (!fold.has(i)) {
          for (let k = 0; k < 3; k++) positions.push(positions[i * 3 + k] - normal[i * 3 + k] * thickness);
          for (let k = 0; k < 3; k++) colors.push(colors[i * 3 + k] * 0.72);
          uvs.push(0, 0);
          for (let k = 0; k < 4; k++) { skinIdx.push(skinIdx[i * 4 + k]); skinWt.push(skinWt[i * 4 + k]); }
          fold.set(i, vOff++);
        }
        return fold.get(i);
      };
      for (const [a, b] of border) {
        const c = folded(a), d = folded(b);
        indices.push(b, a, c, b, c, d);
      }
    },
    remapBones(map) {
      for (let i = 0; i < skinIdx.length; i++) if (map.has(skinIdx[i])) skinIdx[i] = map.get(skinIdx[i]);
    },
    buildSkinned(skeleton, material, uvFn = null, inflate = 0) {
      const geo = new Geometry();
      geo.setAttribute('position', new Float32Array(positions), 3);
      if (uvFn) {
        for (let i = 0; i < positions.length / 3; i++) {
          const [u, v] = uvFn(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]);
          uvs[i * 2] = u;
          uvs[i * 2 + 1] = v;
        }
      }
      geo.setAttribute('uv', new Float32Array(uvs), 2);
      geo.setAttribute('color', new Float32Array(colors), 3);
      geo.setAttribute('skinIndex', new Float32Array(skinIdx), 4);
      geo.setAttribute('skinWeight', new Float32Array(skinWt), 4);
      geo.setIndex(indices.length > 65535 ? new Uint32Array(indices) : new Uint16Array(indices));
      geo.computeNormals();
      if (inflate) { // engrosa la prenda para que lo de abajo no asome
        const p = geo.attributes.position.array, n = geo.attributes.normal.array;
        for (let i = 0; i < p.length; i++) p[i] += n[i] * inflate;
        geo.computeNormals();
      }
      geo.computeBoundingBox();
      geo.computeBoundingSphere();

      const mesh = new SkinnedMesh(geo, material);
      mesh.name = name;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.updateWorldMatrix(true, false);
      mesh.bind(skeleton, mesh.matrixWorld.clone());
      mesh.refreshSkinning();
      return mesh;
    },
  };
}

/** Banda de sandalia: sigue la altura del empeine de un lado al otro de la suela. */
function buildSlipperBandGeo(toWorld, z0, z1, lift = 0, arcSegs = 40, zSegs = 10) {
  const pos = [], idx = [];
  const rows = arcSegs + 1, cols = zSegs + 1;
  const top = (z) => lerp(0.086, 0.058, smoothstep(0.045, 0.115, z));
  for (const off of [0.0055 + lift, lift]) {
    for (let i = 0; i < rows; i++) {
      const a = (i / arcSegs) * Math.PI;
      for (let j = 0; j < cols; j++) {
        const z = z0 + (z1 - z0) * (j / zSegs);
        const c = Math.cos(a);
        const x = Math.sign(c) * Math.abs(c) ** 0.75 * (0.054 + off);
        pos.push(...toWorld(x, 0.012 + Math.sin(a) ** 0.7 * (top(z) - 0.012 + off), z));
      }
    }
  }
  const id = (layer, i, j) => layer * rows * cols + i * cols + j;
  const quad = (a, b, c, d) => idx.push(a, b, c, a, c, d);
  for (let i = 0; i < arcSegs; i++) {
    for (let j = 0; j < zSegs; j++) {
      quad(id(0, i, j), id(0, i + 1, j), id(0, i + 1, j + 1), id(0, i, j + 1));
      quad(id(1, i, j), id(1, i, j + 1), id(1, i + 1, j + 1), id(1, i + 1, j));
    }
    quad(id(0, i, 0), id(1, i, 0), id(1, i + 1, 0), id(0, i + 1, 0));
    quad(id(0, i, zSegs), id(0, i + 1, zSegs), id(1, i + 1, zSegs), id(1, i, zSegs));
  }
  const geo = new Geometry();
  geo.setAttribute('position', new Float32Array(pos), 3);
  geo.setIndex(new Uint16Array(idx));
  geo.computeNormals();
  return geo;
}

function createOrientedBone(name, parent, worldHead, worldDir, length, hintZ = [0, 0, 1]) {
  const b = new Bone();
  b.name = name;
  b.length = length;
  parent.add(b);
  parent.updateWorldMatrix(true, false);

  const pInv = new Mat4().copyInverse(parent.matrixWorld);
  const localPos = new Vec3(worldHead[0], worldHead[1], worldHead[2]).applyMatrix4(pInv);
  b.position.copy(localPos);

  const yAxis = vNorm(worldDir);
  let xRaw = vCross(yAxis, hintZ);
  if (vLen(xRaw) < 1e-4) xRaw = vCross(yAxis, [1, 0, 0]);
  const xAxis = vNorm(xRaw);
  const zAxis = vNorm(vCross(xAxis, yAxis));

  const qWorld = quatFromBasis(
    xAxis[0], xAxis[1], xAxis[2],
    yAxis[0], yAxis[1], yAxis[2],
    zAxis[0], zAxis[1], zAxis[2]
  );
  const qParent = new Quat();
  parent.getWorldQuaternion(qParent);
  qParent.invert();
  b.quaternion.copy(qParent).multiply(qWorld);
  b.updateMatrixWorld(true, false);
  return b;
}

/**
 * Builds the ultra-polished "Made (Biker 3D)" character template:
 * - ZERO flipped or missing faces (consistent manifold BFS winding verified on every part!)
 * - ONE connected smooth sculpted body shell (torso + shoulders + arms + hips + round glutes + legs!)
 * - ONE connected sculpted glove+hand+5-finger shell per hand attached flush into each forearm!
 * - Rich clothing wrinkles & folds ("arrugas"), depth, lapels, zipper pull, belt loops & detailed boots!
 * - Natural straight-draping open rose-pink biker jacket with 3 animatable bones (41 bones total!)
 * - Clean 0.22m floating black logo cube head rotated 50° on Y (NO corner cubes!)
 */
export function buildMadeBikerTemplate({ scene, base, userObjects, doc = typeof document !== 'undefined' ? document : null }) {
  base.stage.bgMode = 'solid';
  base.stage.bgColor = '#141319';
  base.stage.fogEnabled = true;
  base.stage.fogFar = 34;
  base.stage.gridVisible = true;
  base.stage.floorVisible = true;
  base.stage.neutralMode = false;
  base.stage.shadowsEnabled = true;
  base.stage.orbitLight = false;
  base.stage.ambientIntensity = 0.56;
  base.stage.dirLight = {
    visible: true,
    intensity: 2.38,
    color: 0xfff8fc,
    castShadow: true,
    mapSize: 1024,
    autoQuality: true,
    radius: 1.4,
    position: [3.4, 5.4, 5.2],
  };
  base.stage.pointLight = {
    visible: true,
    intensity: 1.60,
    color: 0xdbeafe,
    castShadow: false,
    mapSize: 1024,
    autoQuality: true,
    radius: 1.2,
    position: [-3.4, 3.2, -2.5],
  };
  base.viewportCamera = {
    type: 'perspective',
    fov: 38,
    orthoHalfH: 2.25,
    position: [1.42, 1.38, 4.35],
    target: [0.46, 0.78, -0.12],
    activeSceneCameraUid: null,
  };

  const matUnifiedBody = new StandardMaterial({
    name: 'Made · Cuerpo Unificado',
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.78,
    metalness: 0.02,
    shininess: 10,
    transparent: false,
    opacity: 1,
    depthWrite: true,
    side: 'front',
  });
  const matSkin = new StandardMaterial({
    name: 'Made · Piel',
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.62,
    metalness: 0.02,
    shininess: 10,
    transparent: false,
    opacity: 1,
    depthWrite: true,
    side: 'front',
  });

  const COL_JACKET = 0xdb4789;
  const COL_PLUM   = 0x761a47;
  const COL_PEARL  = 0xf8eff4;
  const COL_TEE    = 0x1e1d26;
  const COL_PANTS  = 0x161722;
  const COL_SKIN   = 0xe692b1; // Warm natural rose-pink skin (prevents blown-out white specular!)
  const COL_GLOVES = 0x201d28;
  const COL_BOOTS  = 0x13131b;
  const COL_SOLE   = 0x272736;
  const COL_CHROME = 0xe4eaf6;

  const matPedestal = new StandardMaterial({
    name: 'Made · Base Estudio',
    color: 0x191822,
    roughness: 0.44,
    metalness: 0.56,
    shininess: 50,
    transparent: false,
    opacity: 1,
    depthWrite: true,
    side: 'front',
  });

  const logoTex = createMadeLogoCubeTexture(doc);
  const matCubeLogo = new StandardMaterial({
    name: 'Made · Cabeza Logo 3D',
    color: logoTex ? 0xffffff : 0x0a0b10,
    map: logoTex || null,
    emissive: logoTex ? 0xffffff : 0x000000,
    emissiveMap: logoTex || null,
    emissiveIntensity: logoTex ? 0.58 : 0,
    roughness: 0.18,
    metalness: 0.16,
    shininess: 98,
    transparent: false,
    opacity: 1,
    depthWrite: true,
    side: 'front',
  });

  const root = new Object3D();
  root.name = 'Made (Biker 3D)';
  scene.add(root);
  userObjects.push(root);

  // =========================================================================
  // 1. 46-BONE HUMANOID + 5-FINGER + EXPANDED 8-BONE JACKET DRAPE SKELETON
  // =========================================================================
  const bones = [];
  const boneIndexMap = new Map();
  const regBone = (b) => {
    boneIndexMap.set(b.name, bones.length);
    bones.push(b);
    return b;
  };

  const hipsPos  = [0, 0.905, -0.004];
  const spinePos = [0, 1.050,  0.000];
  const chestPos = [0, 1.240,  0.006];
  const headPos  = [0, 1.635,  0.010];

  const hips  = regBone(createOrientedBone('Hips',  root,  hipsPos,  vSub(spinePos, hipsPos),  vLen(vSub(spinePos, hipsPos)),  [0, 0, 1]));
  const spine = regBone(createOrientedBone('Spine', hips,  spinePos, vSub(chestPos, spinePos), vLen(vSub(chestPos, spinePos)), [0, 0, 1]));
  const chest = regBone(createOrientedBone('Chest', spine, chestPos, [0, 1, 0], 0.22, [0, 0, 1]));

  // Keep Head bone strictly neutral (identity rotation); yaw is applied on child object Cabeza Cubo Made3D!
  const headBone = new Bone();
  headBone.name = 'Head';
  headBone.length = 0.14;
  // hueso de cuello entre el pecho y la cabeza (solo rig, la cabeza sigue flotando)
  const neckBone = new Bone();
  neckBone.name = 'Neck';
  neckBone.length = 0.08;
  chest.add(neckBone);
  chest.updateMatrixWorld(true, true);
  const neckPos = new Vec3(0, 1.49, 0).applyMatrix4(new Mat4().copyInverse(chest.matrixWorld));
  neckBone.position.copy(neckPos);
  neckBone.updateMatrixWorld(true, false);
  regBone(neckBone);
  neckBone.add(headBone);
  chest.updateWorldMatrix(true, false);
  const neckInv = new Mat4().copyInverse(neckBone.matrixWorld);
  headBone.position.copy(new Vec3(headPos[0], headPos[1], headPos[2]).applyMatrix4(neckInv));
  headBone.rotation.set(0, 0, 0);
  headBone.updateMatrixWorld(true, false);
  regBone(headBone);

  // Expanded 8-bone jacket drape rig: upper/lower front lapels, side flanks, and upper/lower back tail!
  const jkFrontL = regBone(createOrientedBone('JacketFront.L',    chest,    [-0.122, 1.325,  0.098], [-0.04, -0.99,  0.02], 0.19, [0, 0, 1]));
  regBone(createOrientedBone('JacketFrontLow.L', jkFrontL, [-0.118, 1.135,  0.096], [-0.04, -0.99,  0.02], 0.18, [0, 0, 1]));
  const jkFrontR = regBone(createOrientedBone('JacketFront.R',    chest,    [ 0.122, 1.325,  0.098], [ 0.04, -0.99,  0.02], 0.19, [0, 0, 1]));
  regBone(createOrientedBone('JacketFrontLow.R', jkFrontR, [ 0.118, 1.135,  0.096], [ 0.04, -0.99,  0.02], 0.18, [0, 0, 1]));
  regBone(createOrientedBone('JacketSide.L',     chest,    [-0.172, 1.260, -0.002], [-0.06, -0.99,  0.00], 0.28, [0, 0, 1]));
  regBone(createOrientedBone('JacketSide.R',     chest,    [ 0.172, 1.260, -0.002], [ 0.06, -0.99,  0.00], 0.28, [0, 0, 1]));
  const jkBack   = regBone(createOrientedBone('JacketBack',       chest,    [ 0.000, 1.315, -0.118], [ 0.00, -0.99, -0.03], 0.19, [0, 0, 1]));
  regBone(createOrientedBone('JacketBackLow',    jkBack,   [ 0.000, 1.125, -0.112], [ 0.00, -0.99, -0.03], 0.18, [0, 0, 1]));

  // Relaxed ~40° rigging A-pose so arms raise overhead (-90°..-120°) AND lower cleanly with zero armpit collapse!
  const armJoints = {
    L: { clav: [-0.088, 1.404, -0.004], shoulder: [-0.214, 1.396, -0.004], elbow: [-0.388, 1.198, -0.016], wrist: [-0.516, 0.992, 0.014] },
    R: { clav: [ 0.088, 1.404, -0.004], shoulder: [ 0.214, 1.396, -0.004], elbow: [ 0.388, 1.198, -0.016], wrist: [ 0.516, 0.992, 0.014] },
  };
  // Slightly wider athletic leg stance to support fuller muscular thighs & calves with clean separation!
  const legJoints = {
    L: { hip: [-0.088, 0.865, -0.002], knee: [-0.098, 0.492, 0.004], ankle: [-0.108, 0.090, -0.014], toe: [-0.100, 0.032, 0.152] },
    R: { hip: [ 0.088, 0.865, -0.002], knee: [ 0.098, 0.492, 0.004], ankle: [ 0.108, 0.090, -0.014], toe: [ 0.100, 0.032, 0.152] },
  };

  // Close, natural parallel finger layout with straight ulnar pinky edge aligned flush to palm!
  const fingerDefs = [
    { key: 'Middle', base: [-0.002, -0.082,  0.0072], dir1: [-0.08, -0.997,  0.0040], dir2: [-0.14, -0.990,  0.0032], dir3: [-0.21, -0.978,  0.0024], len1: 0.045, len2: 0.029, len3: 0.022, r1: 0.0118, r2: 0.009 },
    { key: 'Thumb',  base: [-0.015, -0.028,  0.034],  dir1: [-0.28, -0.70,   0.66],  dir2: [-0.24, -0.81,   0.53],  dir3: [-0.22, -0.89,   0.40],  len1: 0.031, len2: 0.024, len3: 0.019, r1: 0.0150, r2: 0.0110 },
    { key: 'Index',  base: [-0.002, -0.078,  0.0272], dir1: [-0.07, -0.995,  0.0180], dir2: [-0.12, -0.991,  0.0144], dir3: [-0.19, -0.981,  0.0108], len1: 0.041, len2: 0.026, len3: 0.021, r1: 0.0116, r2: 0.0089 },
    { key: 'Ring',   base: [-0.003, -0.079, -0.0138], dir1: [-0.09, -0.995, -0.0140], dir2: [-0.16, -0.986, -0.0112], dir3: [-0.24, -0.970, -0.0084], len1: 0.043, len2: 0.027, len3: 0.021, r1: 0.0113, r2: 0.0087 },
    { key: 'Pinky',  base: [-0.003, -0.072, -0.033], dir1: [-0.11, -0.990, -0.0420], dir2: [-0.18, -0.980, -0.0336], dir3: [-0.27, -0.960, -0.0252], len1: 0.034, len2: 0.022, len3: 0.020, r1: 0.0101, r2: 0.0079 },
  ];

  const handBoneFrames = {};
  for (const side of [-1, 1]) {
    const s = side < 0 ? 'L' : 'R';
    const aj = armJoints[s];
    const clavDir = vSub(aj.shoulder, aj.clav);
    const upDir = vSub(aj.elbow, aj.shoulder);
    const foreDir = vSub(aj.wrist, aj.elbow);
    const handDir = vNorm(vAdd(vScale(vNorm(foreDir), 0.78), [0, -0.22, 0.03]));

    const clavicle = regBone(createOrientedBone('Shoulder.' + s, chest, aj.clav, clavDir, vLen(clavDir), [0, 0, 1]));
    const upperArm = regBone(createOrientedBone('UpperArm.' + s, clavicle, aj.shoulder, upDir, vLen(upDir), [0, 0, 1]));
    const forearm  = regBone(createOrientedBone('Forearm.' + s, upperArm, aj.elbow, foreDir, vLen(foreDir), [0, 0, 1]));
    const hand     = regBone(createOrientedBone('Hand.' + s, forearm, aj.wrist, handDir, 0.088, [0, 0, 1]));

    const hDown = handDir;
    const hFwd = vNorm(vSub([0, 0, 1], vScale(hDown, vDot([0, 0, 1], hDown))));
    const hRight = vNorm(vCross(hFwd, hDown));
    const hUp = vScale(hDown, -1);
    const handGloveMatrix = new Mat4();
    const he = handGloveMatrix.elements;
    he[0] = hRight[0]; he[1] = hRight[1]; he[2] = hRight[2]; he[3] = 0;
    he[4] = hUp[0];    he[5] = hUp[1];    he[6] = hUp[2];    he[7] = 0;
    he[8] = hFwd[0];   he[9] = hFwd[1];   he[10] = hFwd[2];  he[11] = 0;
    he[12] = aj.wrist[0]; he[13] = aj.wrist[1]; he[14] = aj.wrist[2]; he[15] = 1;

    const toHandWorld = (lx, ly, lz) => [
      aj.wrist[0] + hRight[0] * lx + hUp[0] * ly + hFwd[0] * lz,
      aj.wrist[1] + hRight[1] * lx + hUp[1] * ly + hFwd[1] * lz,
      aj.wrist[2] + hRight[2] * lx + hUp[2] * ly + hFwd[2] * lz,
    ];
    const dirToHandWorld = (dx, dy, dz) => vNorm([
      hRight[0] * dx + hUp[0] * dy + hFwd[0] * dz,
      hRight[1] * dx + hUp[1] * dy + hFwd[1] * dz,
      hRight[2] * dx + hUp[2] * dy + hFwd[2] * dz,
    ]);

    const fFrames = [];
    for (const f of fingerDefs) {
      const lBase = [side * f.base[0], f.base[1], f.base[2]];
      const ld1 = vNorm([side * f.dir1[0], f.dir1[1], f.dir1[2]]);
      const ld2 = vNorm([side * f.dir2[0], f.dir2[1], f.dir2[2]]);
      const lp1 = vAdd(lBase, vScale(ld1, f.len1));
      const lp2 = vAdd(lp1, vScale(ld2, f.len2));
      const ld3 = vNorm([side * f.dir3[0], f.dir3[1], f.dir3[2]]);
      const lp3 = vAdd(lp2, vScale(ld3, f.len3));

      const p0 = toHandWorld(lBase[0], lBase[1], lBase[2]);
      const d1 = dirToHandWorld(ld1[0], ld1[1], ld1[2]);
      const d2 = dirToHandWorld(ld2[0], ld2[1], ld2[2]);
      const p1 = vAdd(p0, vScale(d1, f.len1));
      const p2 = vAdd(p1, vScale(d2, f.len2));
      const d3 = dirToHandWorld(ld3[0], ld3[1], ld3[2]);

      const fHintZ = f.key === 'Thumb' ? dirToHandWorld(side * 0.55, 0.16, 0.82) : hFwd;
      const f1 = regBone(createOrientedBone(f.key + '.' + s, hand, p0, d1, f.len1, fHintZ));
      const fm = regBone(createOrientedBone(f.key + 'Mid.' + s, f1, p1, d2, f.len2, fHintZ));
      const f2 = regBone(createOrientedBone(f.key + 'Tip.' + s, fm, p2, d3, f.len3, fHintZ));

      fFrames.push({
        ...f, lBase, lp1, lp2, lp3, ld1, ld2, ld3,
        p0, p1, p2, d1, d2,
        b1: boneIndexMap.get(f1.name),
        bm: boneIndexMap.get(fm.name),
        b2: boneIndexMap.get(f2.name),
      });
    }
    handBoneFrames[s] = { wrist: aj.wrist, foreDir, handDir, hRight, hUp, hFwd, gloveMatrix: handGloveMatrix, fingers: fFrames };
  }

  for (const side of [-1, 1]) {
    const s = side < 0 ? 'L' : 'R';
    const lj = legJoints[s];
    const thigh = regBone(createOrientedBone('Thigh.' + s, hips, lj.hip, vSub(lj.knee, lj.hip), vLen(vSub(lj.knee, lj.hip)), [0, 0, 1]));
    const shin  = regBone(createOrientedBone('Shin.' + s, thigh, lj.knee, vSub(lj.ankle, lj.knee), vLen(vSub(lj.ankle, lj.knee)), [0, 0, 1]));
    regBone(createOrientedBone('Foot.' + s, shin, lj.ankle, vSub(lj.toe, lj.ankle), vLen(vSub(lj.toe, lj.ankle)), [0, 1, 0]));
  }

  // Huesos propios de la chamarra: cada uno es hijo del hueso del cuerpo que copia,
  // así la sigue al posar a Made y además se puede mover por separado para quitársela.
  const jacketMap = new Map();
  for (const name of ['Hips', 'Spine', 'Chest', 'Shoulder.L', 'UpperArm.L', 'Forearm.L', 'Shoulder.R', 'UpperArm.R', 'Forearm.R']) {
    const parent = bones[boneIndexMap.get(name)];
    const b = new Bone();
    b.name = 'Jacket' + name;
    b.length = parent.length;
    parent.add(b);
    jacketMap.set(boneIndexMap.get(name), bones.length);
    regBone(b);
  }
  for (const s of ['L', 'R']) jacketMap.set(boneIndexMap.get('Hand.' + s), boneIndexMap.get('JacketForearm.' + s));

  // las solapas y la espalda cuelgan del pecho de la chamarra para moverse con él
  for (const name of ['JacketFront.L', 'JacketFront.R', 'JacketSide.L', 'JacketSide.R', 'JacketBack']) {
    bones[boneIndexMap.get('JacketChest')].add(bones[boneIndexMap.get(name)]);
  }

  // Huesos propios de los guantes: copian antebrazo, mano y los tres huesos de cada dedo
  const gloveMap = new Map();
  for (const s of ['L', 'R']) {
    const fingers = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'].flatMap((f) => [f, f + 'Mid', f + 'Tip']);
    for (const name of ['Forearm', 'Hand', ...fingers].map((n) => n + '.' + s)) {
      const parent = bones[boneIndexMap.get(name)];
      const b = new Bone();
      b.name = 'Glove' + name;
      b.length = parent.length;
      parent.add(b);
      gloveMap.set(boneIndexMap.get(name), bones.length);
      regBone(b);
    }
  }

  // Huesos propios del resto de la ropa (cada uno sigue a su hueso del cuerpo)
  const sides = (names) => names.flatMap((n) => [n + '.L', n + '.R']);
  const garmentRig = (prefix, names) => {
    const map = new Map();
    for (const name of names) {
      const parent = bones[boneIndexMap.get(name)];
      const b = new Bone();
      b.name = prefix + name;
      b.length = parent.length;
      parent.add(b);
      map.set(boneIndexMap.get(name), bones.length);
      regBone(b);
    }
    return map;
  };
  const wardrobeRigs = [
    garmentRig('Shirt', ['Hips', 'Spine', 'Chest', ...sides(['Shoulder', 'UpperArm', 'Forearm', 'Hand'])]),
    garmentRig('Pants', ['Hips', 'Spine', ...sides(['Thigh', 'Shin', 'Foot'])]),
    garmentRig('Tee', ['Hips', 'Spine', 'Chest', ...sides(['Shoulder', 'UpperArm', 'Forearm'])]),
    garmentRig('Short', ['Hips', 'Spine', ...sides(['Thigh', 'Shin'])]),
    garmentRig('Boot', sides(['Shin', 'Foot'])),
    garmentRig('Slipper', sides(['Foot'])),
  ];

  root.updateWorldMatrix(true, true);
  const skeleton = new Skeleton(bones);
  const bi = (n) => boneIndexMap.get(n);

  const armRUpDir = vNorm(vSub(armJoints.R.elbow, armJoints.R.shoulder));
  const armRUpLen = vLen(vSub(armJoints.R.elbow, armJoints.R.shoulder));
  const armRForeDir = vNorm(vSub(armJoints.R.wrist, armJoints.R.elbow));
  const armRForeLen = vLen(vSub(armJoints.R.wrist, armJoints.R.elbow));

  // =========================================================================
  // 2. CONTINUOUS BODY SDF (Torso + Arms + Pelvis/Glutes + FULLER Athletic Legs!)
  // =========================================================================
  const evalBodySDF = (x, y, z) => {
    const ax = Math.abs(x);

    let dTorso = 1e6;
    if (y > 0.72 && y < 1.56) {
      const yc = clamp(y, 0.880, 1.472);
      const { rx, rz, zOff } = evalInnerTorsoRadii(yc);
      const dz = z - zOff;
      const th = Math.atan2(dz / Math.max(0.02, rz), x / Math.max(0.02, rx));
      const sq = 1 + 0.028 * Math.cos(4 * th) * smoothstep(1.02, 1.32, yc);
      const anat = evalTorsoAnatomy(yc, th);
      const effRx = rx * sq + anat.drSide;
      const effRz = rz * sq + (dz >= 0 ? anat.drFront : anat.drBack);
      const nx = x / Math.max(0.03, effRx);
      const nz = dz / Math.max(0.03, effRz);
      const dRad = (Math.hypot(nx, nz) - 1.0) * Math.min(effRx, effRz);
      dTorso = smax(dRad, Math.max(y - 1.472, 0.880 - y), 0.018);
    }

    // Balanced athletic pelvis & natural glutes (keeps hips slimmer than chest!)
    const dPelvisCore = sdEllipsoid(x, y, z, 0, 0.865, -0.002, 0.146, 0.104, 0.098);
    const dGlute = sdEllipsoid(ax, y, z, 0.062, 0.834, -0.038, 0.066, 0.084, 0.064);
    let dPelvis = smin(dPelvisCore, dGlute, 0.042);
    const cleftBump = gauss(y, 0.834, 0.060) * Math.exp(-Math.pow(ax / 0.020, 2)) * smoothstep(-0.04, -0.104, z);
    dPelvis += 0.0045 * cleftBump;

    // FULLER, strong athletic legs (NO chicken legs! Strong quads, outer sweep, hamstrings, double-headed calves!)
    const ljR = legJoints.R;
    const dThigh = sdTaperedCapsule(ax, y, z, ljR.hip[0], ljR.hip[1], ljR.hip[2], ljR.knee[0], ljR.knee[1], ljR.knee[2], 0.092, 0.071);
    const dShin  = sdTaperedCapsule(ax, y, z, ljR.knee[0], ljR.knee[1], ljR.knee[2], ljR.ankle[0], ljR.ankle[1], ljR.ankle[2], 0.069, 0.043);

    // Sculpted muscle volume: vastus lateralis sweep, rectus femoris quad, teardrop vastus medialis, hamstrings, gastrocnemius!
    const quadBulge   = gauss(y, 0.678, 0.098) * smoothstep(-0.01, 0.085, z) * smoothstep(0.115, 0.01, Math.abs(ax - ljR.hip[0]));
    const outerSweep  = gauss(y, 0.660, 0.105) * smoothstep(ljR.hip[0] + 0.01, ljR.hip[0] + 0.095, ax);
    const innerVMO    = gauss(y, 0.562, 0.048) * smoothstep(0.01, 0.068, z) * smoothstep(ljR.knee[0] + 0.01, ljR.knee[0] - 0.055, ax);
    const hamBulge    = gauss(y, 0.668, 0.086) * smoothstep(0.0, -0.072, z) * smoothstep(0.105, 0.01, Math.abs(ax - ljR.hip[0]));
    const calfBulge   = gauss(y, 0.354, 0.078) * smoothstep(0.01, -0.062, z) * smoothstep(0.095, 0.01, Math.abs(ax - ljR.ankle[0]));
    const calfWidth   = gauss(y, 0.358, 0.074) * smoothstep(0.02, 0.085, Math.abs(ax - ljR.ankle[0])) * smoothstep(0.05, -0.05, z);
    const innerCalf   = gauss(y, 0.388, 0.050) * smoothstep(0.005, 0.050, ljR.ankle[0] - ax) * smoothstep(0.03, -0.04, z);
    const shinCrest   = gauss(y, 0.330, 0.110) * smoothstep(0.02, 0.06, z) * Math.exp(-Math.pow((ax - ljR.ankle[0] + 0.004) / 0.014, 2));
    const aboveKnee   = gauss(y, 0.552, 0.030) * smoothstep(0.0, -0.05, z);
    const patella     = gauss(y, 0.495, 0.036) * smoothstep(0.02, 0.082, z) * smoothstep(0.066, 0.005, Math.abs(ax - ljR.knee[0]));

    // Rich denim fabric wrinkles
    const hipWhisker   = Math.sin((y + ax * 0.72) * 112) * gauss(y, 0.790, 0.044) * smoothstep(0.025, 0.095, z);
    const thighFold    = Math.sin((y - ax * 0.55) * 90)  * gauss(y, 0.640, 0.065) * smoothstep(-0.02, 0.06, z);
    const kneeWrinkle  = Math.sin((y - ljR.knee[1]) * 188) * gauss(y, ljR.knee[1] + 0.008, 0.052) * smoothstep(0.02, 0.07, z);
    const backKneeFold = Math.sin((y - ljR.knee[1]) * 175) * gauss(y, ljR.knee[1] + 0.004, 0.044) * smoothstep(-0.02, -0.06, z);
    const ankleStack   = Math.sin(y * 175) * gauss(y, 0.292, 0.050);

    let dLeg = smin(dThigh, dShin, 0.036)
      - 0.015 * quadBulge
      - 0.011 * outerSweep
      - 0.007 * innerVMO
      - 0.010 * hamBulge
      - 0.021 * calfBulge
      - 0.009 * calfWidth
      - 0.0085 * patella
      - 0.007 * innerCalf
      - 0.0035 * shinCrest
      + 0.005 * aboveKnee
      - 0.0032 * hipWhisker
      - 0.0022 * thighFold
      - 0.0038 * kneeWrinkle
      - 0.0030 * backKneeFold
      - 0.0034 * ankleStack;

    const gluteFold = gauss(y, 0.742, 0.016) * smoothstep(-0.04, -0.098, z) * smoothstep(0.02, 0.080, ax);
    dLeg += 0.0032 * gluteFold;

    const crotchBlend = 0.024 * smoothstep(0.75, 0.88, y);
    const dTorsoPelvis = smin(dTorso, dPelvis, 0.036);
    const dLower = smin(dTorsoPelvis, dLeg, crotchBlend);

    // Sculpted athletic arms under skin-tight fitted black compression long sleeve (~40° A-pose!)
    // Softened deltoid top transition eliminates sharp shoulder ridge; sleeve ends cleanly INSIDE smooth radial cuff ring!
    const ajR = armJoints.R;
    const dDelt  = sdEllipsoid(ax, y, z, ajR.shoulder[0] - 0.006, ajR.shoulder[1] - 0.008, ajR.shoulder[2], 0.074, 0.068, 0.072);
    const dUpArm = sdTaperedCapsule(ax, y, z, ajR.shoulder[0], ajR.shoulder[1], ajR.shoulder[2], ajR.elbow[0], ajR.elbow[1], ajR.elbow[2], 0.064, 0.052);
    const dFore  = sdTaperedCapsule(ax, y, z, ajR.elbow[0], ajR.elbow[1], ajR.elbow[2], ajR.wrist[0], ajR.wrist[1], ajR.wrist[2], 0.056, 0.0315);

    const sUp = (ax - ajR.shoulder[0]) * armRUpDir[0] + (y - ajR.shoulder[1]) * armRUpDir[1] + (z - ajR.shoulder[2]) * armRUpDir[2];
    const sFore = (ax - ajR.elbow[0]) * armRForeDir[0] + (y - ajR.elbow[1]) * armRForeDir[1] + (z - ajR.elbow[2]) * armRForeDir[2];
    const tUp = sUp / armRUpLen;
    const tFore = sFore / armRForeLen;

    const deltCap      = gauss(tUp, 0.12, 0.22) * smoothstep(0.18, 0.25, ax);
    const deltSplit    = gauss(tUp, 0.28, 0.08) * smoothstep(0.20, 0.28, ax);
    const bicepPeak    = gauss(tUp, 0.50, 0.22) * smoothstep(0.002, 0.050, z);
    const tricepBack   = gauss(tUp, 0.46, 0.23) * smoothstep(-0.004, -0.050, z);
    const armGroove    = gauss(tUp, 0.52, 0.22) * Math.exp(-Math.pow((z + 0.006) / 0.014, 2)) * smoothstep(0.23, 0.29, ax);
    const forearmPeak  = gauss(tFore, 0.28, 0.20) * smoothstep(0.04, 0.16, tFore) * smoothstep(0.78, 0.38, tFore);
    const foreGroove   = gauss(tFore, 0.38, 0.22) * Math.exp(-Math.pow((z + 0.004) / 0.012, 2));

    let dArm = smin(smin(dDelt, dUpArm, 0.028), dFore, 0.036)
      - 0.0070 * deltCap
      + 0.0006 * deltSplit
      - 0.0105 * bicepPeak
      - 0.0095 * tricepBack
      + 0.0028 * armGroove
      - 0.0075 * forearmPeak
      + 0.0014 * foreGroove
      + 0.0055 * gauss(tUp, 0.34, 0.055) * smoothstep(0.20, 0.27, ax)   // separa hombro y bíceps
      + 0.0040 * armGroove / 1.0                                           // separa bíceps y tríceps
      + 0.0045 * gauss(tUp, 0.90, 0.070)                                   // antes del codo
      + 0.0035 * foreGroove / 1.0;

    // Tuck coarse voxel sleeve end deeply inside the crisp 32-seg smooth radial cuff collar (ZERO jagged cut!)
    const dAlongForeFromWrist = (ax - ajR.wrist[0]) * armRForeDir[0] + (y - ajR.wrist[1]) * armRForeDir[1] + (z - ajR.wrist[2]) * armRForeDir[2];
    dArm = smax(dArm, dAlongForeFromWrist + 0.044, 0.008);

    const armBlendK = 0.042 * smoothstep(1.22, 1.38, y);
    return smin(dLower, dArm, armBlendK);
  };

  // =========================================================================
  // 3. BARE PINK HAND SDF + SNUG REMOVABLE BIKER GLOVE SDF (ZERO FUSED FINGERS!)
  // =========================================================================
  const evalBareHandSDF = (hf, side, lx, ly, lz, palmOnly = false) => {
    // Sleek anatomical OVAL wrist (flatter front-to-back, wider side-to-side — zero lump/tumor above hand!)
    const dWrist = sdEllipsoid(lx, ly, lz, 0, 0.032, 0.000, 0.0315, 0.064, 0.0405);
    const dWristTrim = smax(dWrist, ly - 0.072, 0.005);

    // Compact anatomical palm with outer (ulnar) edge leveled flush to straight pinky outer edge
    const dPalm1 = sdEllipsoid(lx, ly, lz, -side * 0.002, -0.047, -0.003, 0.0178, 0.044, 0.0385);
    const dPalm2 = sdEllipsoid(lx, ly, lz, -side * 0.002, -0.068, -0.004, 0.0150, 0.018, 0.0385);
    const dThenar = sdEllipsoid(lx, ly, lz, -side * 0.008, -0.038, 0.024, 0.0145, 0.030, 0.0165);
    const dHypo   = sdEllipsoid(lx, ly, lz, -side * 0.006, -0.050, -0.029, 0.0108, 0.032, 0.0155);

    let d = smin(dWristTrim, dPalm1, 0.018);
    d = smin(d, dPalm2, 0.011);
    d = smin(d, dThenar, 0.009);
    d = smin(d, dHypo, 0.009);

    // Dedos carnosos: tres falanges con adelgazamiento suave y yemas redondeadas
    for (const f of hf.fingers) {
      const { lBase, lp1, lp2, lp3, r1, r2 } = f;
      const cap = (a, b, ra, rb) => sdTaperedCapsule(lx, ly, lz, a[0], a[1], a[2], b[0], b[1], b[2], ra, rb);
      const ra = lerp(r1, r2, 0.40);
      const rb = lerp(r1, r2, 0.72);
      let dF = cap(lBase, lp1, r1, ra);
      dF = smin(dF, cap(lp1, lp2, ra, rb), 0.002);
      dF = smin(dF, cap(lp2, lp3, rb, r2), 0.002);
      if (palmOnly && f.key !== 'Thumb') dF = cap(lBase, lerpP(lBase, lp1, 0.22), r1 * 0.88, r1 * 0.84);
      d = smin(d, dF, f.key === 'Thumb' ? 0.010 : 0.0018);
    }
    // membrana entre pulgar e índice
    d = smin(d, sdTaperedCapsule(lx, ly, lz, -side * 0.008, -0.040, 0.030, -side * 0.002, -0.074, 0.028, 0.0095, 0.0075), 0.012);
    // hueco de la palma
    d = smax(d, -sdEllipsoid(lx, ly, lz, -side * 0.0280, -0.052, 0.002, 0.010, 0.022, 0.018), 0.008);
    return d;
  };

  // color de uña natural: media luna clara en la base y borde libre muy corto (u = base→punta, v = ancho)
  const nailColor = (u, v) => {
    let col = mixRgb(rgbSkin, rgbSkinNail, 0.38);
    col = mixRgb(col, [1, 0.91, 0.89], 0.35 * smoothstep(1.15, 0.75, Math.hypot((u + 0.95) / 0.50, v / 0.65)));
    return mixRgb(col, [0.97, 0.89, 0.84], 0.55 * smoothstep(0.66, 0.84, u));
  };

  // un dedo suelto (sin pulgar): la misma forma sirve para la piel y, un poco más gruesa, para el guante
  const buildFingerGeo = (f, grow = 0) => {
    const { lBase, lp1, lp2, lp3, r1, r2 } = f;
    const ra = lerp(r1, r2, 0.40), rb = lerp(r1, r2, 0.72);
    const cap = (x, y, z, a, b, r0, rr) => sdTaperedCapsule(x, y, z, a[0], a[1], a[2], b[0], b[1], b[2], r0, rr);
    const pts = [lBase, lp1, lp2, lp3];
    return buildWatertightSurfaceNet((x, y, z) => smin(smin(
      cap(x, y, z, lBase, lp1, r1 * 0.94, ra * 0.95),
      cap(x, y, z, lp1, lp2, ra * 0.95, rb * 0.96), 0.002),
    cap(x, y, z, lp2, lp3, rb * 0.96, r2 * 0.97), 0.002) - grow, {
      min: [0, 1, 2].map((k) => Math.min(...pts.map((q) => q[k])) - 0.016),
      max: [0, 1, 2].map((k) => Math.max(...pts.map((q) => q[k])) + 0.016),
      step: 0.0024, projectSteps: 2, smoothIters: 3,
    });
  };

  const buildBareHandGeo = (s, side) => {
    const hf = handBoneFrames[s];
    return buildWatertightSurfaceNet(
      (lx, ly, lz) => evalBareHandSDF(hf, side, lx, ly, lz, true),
      {
        min: [-0.090, -0.232, -0.140],
        max: [ 0.090,  0.094,  0.145],
        step: 0.0031,
        projectSteps: 2,
        smoothIters: 3,
      }
    );
  };

  const buildRemovableGloveGeo = (s, side) => {
    const hf = handBoneFrames[s];
    const evalGloveSDF = (lx, ly, lz) => {
      // Sleek 0.5mm fitted leather wrap so closer fingers stay separate with ZERO fused webs!
      const dBase = evalBareHandSDF(hf, side, lx, ly, lz, true) - 0.0009;
      // Sleek fitted oval glove cuff (~2.5mm over oval wrist — ZERO balloon bulge/tumor!)
      const dCuffRaw = sdEllipsoid(lx, ly, lz, 0, 0.016, 0.000, 0.0340, 0.040, 0.0430);
      const dCuff = smax(dCuffRaw, ly - 0.035, 0.005);
      const strapRing = gauss(ly, 0.015, 0.0055) * 0.0012;
      const cuffLip = gauss(ly, 0.030, 0.004) * 0.0008;
      // Sleek integrated knuckle armor plate seated squarely on metacarpals (stays flush in a tight fist!)
      const dKnuckle = sdTaperedCapsule(
        lx, ly, lz,
        side * 0.014, -0.056, -0.034,
        side * 0.015, -0.056,  0.028,
        0.0030, 0.0030
      );
      let d = smin(dBase, dCuff - strapRing - cuffLip, 0.010);
      d = smin(d, dKnuckle, 0.007);
      return smax(d, ly - 0.035, 0.0045);
    };
    return buildWatertightSurfaceNet(evalGloveSDF, {
      min: [-0.094, -0.238, -0.145],
      max: [ 0.094,  0.076,  0.150],
      step: 0.0037,
      projectSteps: 2,
      smoothIters: 3,
    });
  };

  // =========================================================================
  // 4. ANATOMICAL WEIGHTS (engineered for clean overhead arm raising + C1 fairing!)
  // =========================================================================
  const wBodyConnected = (x, y, z) => {
    const s = x < 0 ? 'L' : 'R';
    const ax = Math.abs(x);
    const aj = armJoints[s];
    const lj = legJoints[s];

    const dArmSeg = Math.min(
      sdTaperedCapsule(x, y, z, aj.shoulder[0], aj.shoulder[1], aj.shoulder[2], aj.elbow[0], aj.elbow[1], aj.elbow[2], 0, 0),
      sdTaperedCapsule(x, y, z, aj.elbow[0], aj.elbow[1], aj.elbow[2], aj.wrist[0], aj.wrist[1], aj.wrist[2], 0, 0)
    );
    const uDir = vNorm(vSub(aj.elbow, aj.shoulder));
    const uLen = vLen(vSub(aj.elbow, aj.shoulder));
    const fDir = vNorm(vSub(aj.wrist, aj.elbow));
    const fLen = vLen(vSub(aj.wrist, aj.elbow));
    const sideSafe = smoothstep(0.04, 0.155, ax);

    const tSpine = smoothstep(0.96, 1.155, y);
    const tChest = smoothstep(1.13, 1.36, y);
    const wHips = 1 - tSpine;
    const wSpine = tSpine * (1 - tChest);
    const wChest = tChest;

    if (y > 0.86 && dArmSeg < 0.175 && ax > 0.095) {
      const p = [x, y, z];
      const dUp = vDot(vSub(p, aj.shoulder), uDir);
      const dFore = vDot(vSub(p, aj.elbow), fDir);
      // Wide clavicle+upper-arm armpit gusset so rotating BOTH Shoulder & UpperArm overhead stays smooth!
      const freeArm = smoothstep(0.195, 0.305, ax) * smoothstep(1.26, 1.12, y - (ax - 0.21) * 0.48);
      const shoulderMask = smoothstep(0.185, 0.080, dArmSeg) * smoothstep(0.085, 0.245, ax) * smoothstep(1.09, 1.32, y + (ax - 0.17) * 0.72);
      const armMask = Math.max(freeArm, shoulderMask);
      const toArm = Math.max(freeArm, smoothstep(-0.130, 0.180, dUp) * armMask * smoothstep(0.06, 0.22, ax));
      const toClav = (1 - toArm) * shoulderMask * sideSafe * 0.58;
      // Slightly wider outer-elbow bisector keeps hard 90-125° flexes rounded instead of pinching flat!
      const dElbowBisect = 0.5 * ((dUp - uLen) + dFore);
      const elSpan = z < 0 ? 0.042 : 0.026;
      const toFore = smoothstep(-elSpan, elSpan * 0.94, dElbowBisect);
      const toHand = smoothstep(fLen - 0.048, fLen + 0.016, dFore);

      const rem = clamp01(1 - toArm - toClav);
      return [
        [bi('Hips'), wHips * rem],
        [bi('Spine'), wSpine * rem],
        [bi('Chest'), wChest * rem],
        [bi('Shoulder.' + s), toClav],
        [bi('UpperArm.' + s), toArm * (1 - toFore)],
        [bi('Forearm.' + s), toArm * toFore * (1 - toHand)],
        [bi('Hand.' + s), toArm * toFore * toHand],
      ];
    }

    if (y < 0.96) {
      const outerBoost = smoothstep(0.04, 0.18, ax) * 0.068;
      const gluteGuard = z < -0.02 ? 0.026 : 0.0;
      const toThighRaw = smoothstep(lj.hip[1] + 0.046 + outerBoost - gluteGuard, lj.hip[1] - 0.218, y);
      const pelvisMidGuard = lerp(1.0, smoothstep(0.024, 0.102, ax), smoothstep(0.58, 0.84, y));
      const toThigh = toThighRaw * pelvisMidGuard;
      // Wider patella/knee hinge arc for smoother deep knee flexion without collapsing back of knee
      const kneeSpan = z < 0 ? 0.040 : 0.060;
      const toShin = smoothstep(lj.knee[1] + kneeSpan, lj.knee[1] - kneeSpan, y);
      const toFoot = smoothstep(lj.ankle[1] + 0.080, lj.ankle[1] - 0.036, y);

      return [
        [bi('Hips'), 1 - toThigh],
        [bi('Thigh.' + s), toThigh * (1 - toShin)],
        [bi('Shin.' + s), toThigh * toShin * (1 - toFoot)],
        [bi('Foot.' + s), toThigh * toShin * toFoot],
      ];
    }

    return [[bi('Hips'), wHips], [bi('Spine'), wSpine], [bi('Chest'), wChest]];
  };

  // Unified jacket drape weights sharing the exact same wide clavicle+armpit progression as the sleeves!
  const wJacket = (x, y, z) => {
    const s = x < 0 ? 'L' : 'R';
    const ax = Math.abs(x);
    const aj = armJoints[s];
    const uDir = vNorm(vSub(aj.elbow, aj.shoulder));
    const dUp = vDot(vSub([x, y, z], aj.shoulder), uDir);

    // Wide smooth clavicle + armpit follow so rotating BOTH Shoulder & UpperArm upward keeps torso & sleeve welded!
    const armFlank = smoothstep(0.095, 0.225, ax)
      * smoothstep(1.08, 1.34, y)
      * smoothstep(0.138, 0.050, z)
      * smoothstep(-0.155, 0.125, dUp);
    const wArm = armFlank * 0.78;
    const shoulderYoke = (1 - wArm)
      * smoothstep(1.10, 1.40, y)
      * smoothstep(0.085, 0.215, ax)
      * smoothstep(0.138, 0.050, z)
      * 0.58;

    const swing = smoothstep(1.405, 0.96, y) * 0.68 * Math.max(0, 1 - wArm * 1.45 - shoulderYoke * 0.85);
    const lowBlend = smoothstep(1.22, 0.99, y);
    if (swing <= 1e-4) {
      const wC = Math.max(0, 1 - shoulderYoke - wArm);
      const out = [[bi('Chest'), wC]];
      if (shoulderYoke > 1e-4) out.push([bi('Shoulder.' + s), shoulderYoke]);
      if (wArm > 1e-4) out.push([bi('UpperArm.' + s), wArm]);
      return out;
    }
    // Smooth wide angular blend across Front -> Side -> Back panels (zero sharp seam!)
    const frontMask = smoothstep(-0.06, 0.125, z) * smoothstep(0.01, 0.095, ax);
    const backMask  = smoothstep(0.08, -0.125, z);
    const sideMask  = Math.max(0, 1 - frontMask - backMask) * smoothstep(0.10, 0.185, ax);
    const norm = Math.max(1e-5, frontMask + backMask + sideMask);
    const f = frontMask / norm, b = backMask / norm, sd = sideMask / norm;

    const wChest = Math.max(0, 1 - swing - shoulderYoke - wArm);
    const wFrontU = swing * f * (1 - lowBlend);
    const wFrontL = swing * f * lowBlend;
    const wSide   = swing * sd;
    const wBackU  = swing * b * (1 - lowBlend);
    const wBackL  = swing * b * lowBlend;
    return [
      [bi('Chest'), wChest],
      [bi('Shoulder.' + s), shoulderYoke],
      [bi('UpperArm.' + s), wArm],
      [bi('JacketFront.' + s), wFrontU],
      [bi('JacketFrontLow.' + s), wFrontL],
      [bi('JacketSide.' + s), wSide],
      [bi('JacketBack'), wBackU],
      [bi('JacketBackLow'), wBackL],
    ];
  };

  const makeArmPartWeightFn = (s) => {
    const aj = armJoints[s];
    const uDir = vNorm(vSub(aj.elbow, aj.shoulder));
    const uLen = vLen(vSub(aj.elbow, aj.shoulder));
    const fDir = vNorm(vSub(aj.wrist, aj.elbow));
    const fLen = vLen(vSub(aj.wrist, aj.elbow));
    return (x, y, z) => {
      const p = [x, y, z];
      const dUp = vDot(vSub(p, aj.shoulder), uDir);
      const dFore = vDot(vSub(p, aj.elbow), fDir);
      const toArm = smoothstep(-0.155, 0.135, dUp);
      const dElbowBisect = 0.5 * ((dUp - uLen) + dFore);
      const elSpan = z < 0 ? 0.042 : 0.026;
      const toFore = smoothstep(-elSpan, elSpan * 0.94, dElbowBisect);
      const toHand = smoothstep(fLen - 0.048, fLen + 0.016, dFore);
      const torsoW = 1 - toArm;
      return [
        [bi('Shoulder.' + s), torsoW * 0.56],
        [bi('Chest'), torsoW * 0.44],
        [bi('UpperArm.' + s), toArm * (1 - toFore)],
        [bi('Forearm.' + s), toArm * toFore * (1 - toHand)],
        [bi('Hand.' + s), toArm * toFore * toHand],
      ];
    };
  };

  const makeHandWeightFn = (s, only = null) => {
    const all = handBoneFrames[s];
    const hf = only ? { ...all, fingers: all.fingers.filter((f) => f.key === only) } : all;
    const bHand = bi('Hand.' + s);
    const bFore = bi('Forearm.' + s);
    return (_wx, _wy, _wz, lx, ly, lz) => {
      const lp = [lx, ly, lz];
      let thumbDist = 1e9;
      let wF1Sum = 0;
      const fEntries = [];
      let dMin = 1e9;

      for (const f of hf.fingers) {
        const d1 = sdTaperedCapsule(lx, ly, lz, f.lBase[0], f.lBase[1], f.lBase[2], f.lp1[0], f.lp1[1], f.lp1[2], f.r1, f.r1);
        const d2 = sdTaperedCapsule(lx, ly, lz, f.lp1[0], f.lp1[1], f.lp1[2], f.lp2[0], f.lp2[1], f.lp2[2], f.r2, f.r2);
        const d3 = sdTaperedCapsule(lx, ly, lz, f.lp2[0], f.lp2[1], f.lp2[2], f.lp3[0], f.lp3[1], f.lp3[2], f.r2, f.r2);
        const d = Math.min(d1, d2, d3);
        if (f.key === 'Thumb') thumbDist = d;
        if (d < dMin) dMin = d;
        fEntries.push({ f, d });
      }

      const tFore = (ly > -0.042 && thumbDist > 0.012)
        ? smoothstep(-0.042, 0.018, ly) * smoothstep(0.012, 0.036, thumbDist)
        : 0;
      const wBase = 1 - tFore;
      if (dMin > 0.036) {
        return tFore > 1e-4 ? [[bHand, wBase], [bFore, tFore]] : [[bHand, 1]];
      }

      const rawWeights = [];
      let affinitySum = 0;
      for (const { f, d } of fEntries) {
        const isThumb = f.key === 'Thumb';
        const ownerOuter = isThumb ? 0.064 : 0.030;
        const ownerInner = isThumb ? 0.002 : 0.008;
        const owner = smoothstep(ownerOuter, ownerInner, d);
        if (owner <= 1e-4) continue;
        const aff = owner * Math.exp(-Math.max(0, d - dMin) / (isThumb ? 0.024 : 0.0044));
        affinitySum += aff;
        rawWeights.push({ f, owner, aff });
      }

      if (affinitySum <= 1e-5) {
        return tFore > 1e-4 ? [[bHand, wBase], [bFore, tFore]] : [[bHand, 1]];
      }

      const out = [];
      for (const { f, owner, aff } of rawWeights) {
        const share = aff / affinitySum;
        const isThumb = f.key === 'Thumb';
        const s0 = vDot(vSub(lp, f.lBase), f.ld1);
        const s1 = vDot(vSub(lp, f.lp1), f.ld1);
        const toF1 = smoothstep(-f.r1 * (isThumb ? 4.8 : 2.25), f.r1 * (isThumb ? 3.8 : 1.65), s0) * owner * share;
        const toMid = smoothstep(-f.r1 * (isThumb ? 1.7 : 0.9), f.r1 * (isThumb ? 1.7 : 0.9), s1);
        const toTip = smoothstep(-f.r2 * (isThumb ? 1.7 : 0.9), f.r2 * (isThumb ? 1.7 : 0.9), vDot(vSub(lp, f.lp2), f.ld2));
        const wf = wBase * toF1;
        wF1Sum += toF1;
        if (wf > 1e-4) {
          out.push([f.b1, wf * (1 - toMid)]);
          out.push([f.bm, wf * toMid * (1 - toTip)]);
          out.push([f.b2, wf * toMid * toTip]);
        }
      }

      const wHand = wBase * clamp01(1 - wF1Sum);
      out.push([bHand, wHand]);
      if (tFore > 1e-4) out.push([bFore, tFore]);
      return out;
    };
  };

  const makeLegPartWeightFn = (s) => {
    const lj = legJoints[s];
    return (_x, y, z) => {
      const toThigh = smoothstep(lj.hip[1] + 0.05, lj.hip[1] - 0.12, y);
      const kneeSpan = z < 0 ? 0.095 : 0.115;
      const toShin = smoothstep(lj.knee[1] + kneeSpan, lj.knee[1] - kneeSpan, y);
      const toFoot = smoothstep(lj.ankle[1] + 0.068, lj.ankle[1] - 0.032, y);
      return [
        [bi('Hips'), 1 - toThigh],
        [bi('Thigh.' + s), toThigh * (1 - toShin)],
        [bi('Shin.' + s), toShin * (1 - toFoot)],
        [bi('Foot.' + s), toShin * toFoot],
      ];
    };
  };

  const makeBootWeightFn = (s) => {
    const lj = legJoints[s];
    const footDir = vNorm([lj.toe[0] - lj.ankle[0], 0, lj.toe[2] - lj.ankle[2]]);
    return (x, y, z) => {
      const fwd = (x - lj.ankle[0]) * footDir[0] + (z - lj.ankle[2]) * footDir[2];
      const footByPos = Math.max(
        smoothstep(0.065, 0.028, y),
        smoothstep(0.025, 0.075, fwd) * smoothstep(0.14, 0.095, y)
      );
      const footByY = smoothstep(lj.ankle[1] + 0.072, lj.ankle[1] - 0.032, y);
      const toFoot = Math.max(footByY, footByPos);
      return [[bi('Shin.' + s), 1 - toFoot], [bi('Foot.' + s), toFoot]];
    };
  };

  const wRigid = (boneName) => {
    const idx = bi(boneName);
    return () => [[idx, 1]];
  };

  // =========================================================================
  // 5. BUILD UNIFIED BODY ("Made Cuerpo") + REMOVABLE JACKET & GLOVES!
  // =========================================================================
  const body = createUnifiedBodyBuilder('Made Cuerpo', boneIndexMap);
  const jacket = createUnifiedBodyBuilder('Chamarra Made3D', boneIndexMap);
  const gloves = createUnifiedBodyBuilder('Guantes Made3D', boneIndexMap);
  const boneNames = bones.map((b) => b.name);

  // --- A. CONNECTED BODY SHELL (smooth sculpted muscles, matte compression shirt, fuller athletic legs!) ---
  const connectedBodyGeo = buildWatertightSurfaceNet(evalBodySDF, {
    min: [-0.56, 0.020, -0.205],
    max: [ 0.56, 1.505,  0.205],
    step: 0.0125,
    projectSteps: 3,
    smoothIters: 16,
  });

  // borra los grumos de la rejilla sin encoger el volumen
  taubinSmooth(connectedBodyGeo.attributes.position.array, connectedBodyGeo.index.array, 60, 0.5, -0.52);
  connectedBodyGeo.computeNormals();

  const rgbTee = hexToRgb(COL_TEE);
  const rgbJacket = hexToRgb(COL_JACKET);
  const rgbPants = hexToRgb(COL_PANTS);
  const rgbPlum = hexToRgb(COL_PLUM);
  const rgbPearl = hexToRgb(COL_PEARL);
  const rgbSkin = hexToRgb(COL_SKIN);
  const rgbSkinBlush = hexToRgb(0xe87fa8);
  const rgbSkinNail = hexToRgb(0xfce1ec);
  const rgbGloves = hexToRgb(COL_GLOVES);

  const shadeArmShirt = (x, y, z, aj, uDir, uLen, fDir, fLen) => {
    const sUp = vDot(vSub([x, y, z], aj.shoulder), uDir);
    const sFore = vDot(vSub([x, y, z], aj.elbow), fDir);
    const tUp = sUp / uLen;
    const tFore = sFore / fLen;

    const deltPeak   = gauss(tUp, 0.08, 0.21);
    const deltSplit  = gauss(tUp, 0.27, 0.07);
    const bicepPeak  = gauss(tUp, 0.52, 0.20) * smoothstep(0.002, 0.050, z);
    const tricepBack = gauss(tUp, 0.46, 0.22) * smoothstep(-0.004, -0.050, z);
    const armGroove  = gauss(tUp, 0.52, 0.22) * Math.exp(-Math.pow((z + 0.006) / 0.014, 2));
    const forePeak   = gauss(tFore, 0.20, 0.17) * smoothstep(0.0, 0.10, tFore) * smoothstep(0.72, 0.34, tFore);
    const foreGroove = gauss(tFore, 0.36, 0.20) * Math.exp(-Math.pow((z + 0.004) / 0.012, 2));
    const elbowFold  = Math.sin(sUp * 185) * gauss(tUp, 0.96, 0.14);
    // Subtle athletic compression weave micro-texture!
    const weave = 0.025 * Math.sin((sUp + sFore) * 320 + z * 190);
    const shade = clamp(
      0.91 + 0.34 * deltPeak - 0.10 * deltSplit + 0.44 * bicepPeak + 0.34 * tricepBack
      - 0.22 * armGroove + 0.32 * forePeak - 0.14 * foreGroove + 0.08 * elbowFold + weave,
      0.50, 1.48
    );
    const lit = mulRgb(rgbTee, shade);
    const coolHi = [0.27, 0.27, 0.37];
    const tHi = clamp01((shade - 1.0) * 1.38);
    return mixRgb(lit, coolHi, tHi * 0.52);
  };

  // ---- Pliegues del pantalón: [altura, ángulo (0 = frente), inclinación, largo angular, profundidad, ancho] ----
  const PANT_FOLDS = [
    [0.785,  0.7,  0.050, 0.9, 0.0045, 0.022], // tirones de la ingle
    [0.535,  0.1,  0.018, 1.2, 0.0045, 0.022], // rodilla
    [0.505,  3.0,  0.018, 1.0, 0.0050, 0.020], // corva
    [0.325,  0.4,  0.028, 1.6, 0.0055, 0.019], // tela amontonada sobre la bota
    [0.280, -0.9, -0.025, 1.7, 0.0065, 0.018],
  ];
  const foldDelta = []; // pliegues de tela: solo los conserva el pantalón, no la piel
  const pantFold = (x, y, z) => {
    if (y > 0.86 || y < 0.235) return { v: 0, nx: 0, nz: 0 };
    const side = x < 0 ? -1 : 1;
    const lj = legJoints[x < 0 ? 'L' : 'R'];
    const [a, b] = y >= lj.knee[1] ? [lj.knee, lj.hip] : [lj.ankle, lj.knee];
    const t = clamp01((y - a[1]) / (b[1] - a[1]));
    const rx = x - lerp(a[0], b[0], t), rz = z - lerp(a[2], b[2], t);
    const len = Math.max(1e-5, Math.hypot(rx, rz));
    const phi = Math.atan2(rx * side, rz);
    let v = 0;
    for (const [y0, p0, slope, arc, depth, w] of PANT_FOLDS) {
      const dp = Math.atan2(Math.sin(phi - p0), Math.cos(phi - p0));
      const d = y - y0 - slope * dp;
      const prof = 0.6 * Math.exp(-(((Math.abs(d) - 1.3 * w) / w) ** 2)) - Math.exp(-((d / (0.65 * w)) ** 2));
      v += depth * Math.exp(-((dp / arc) ** 4)) * prof;
    }
    v *= smoothstep(0.860, 0.815, y) * smoothstep(0.235, 0.265, y);
    return { v, nx: rx / len, nz: rz / len };
  };
  // Pierna: un solo perfil continuo [altura, frente, atrás, interior, exterior]
  const LEG_PROFILE = [
    [0.090, 0.034, 0.040, 0.037, 0.037], [0.125, 0.033, 0.037, 0.035, 0.035], [0.170, 0.031, 0.033, 0.032, 0.032],
    [0.230, 0.033, 0.040, 0.036, 0.037], [0.300, 0.038, 0.057, 0.049, 0.049], [0.355, 0.042, 0.070, 0.059, 0.057],
    [0.400, 0.043, 0.065, 0.055, 0.058], [0.450, 0.045, 0.045, 0.044, 0.047], [0.495, 0.056, 0.043, 0.049, 0.049],
    [0.545, 0.052, 0.049, 0.056, 0.051], [0.610, 0.066, 0.065, 0.061, 0.068], [0.690, 0.077, 0.079, 0.069, 0.081],
    [0.780, 0.085, 0.088, 0.078, 0.090],
  ];
  {
    const a = connectedBodyGeo.attributes.position.array;
    for (let k = 0; k < a.length; k += 3) {
      const x = a[k], y = a[k + 1], z = a[k + 2];
      if (y > 0.76 || Math.abs(x) > 0.24) continue;
      const lj = legJoints[x < 0 ? 'L' : 'R'];
      const [lo, hi] = y >= lj.knee[1] ? [lj.knee, lj.hip] : [lj.ankle, lj.knee];
      const t = clamp01((y - lo[1]) / (hi[1] - lo[1]));
      const cx = lerp(lo[0], hi[0], t), cz = lerp(lo[2], hi[2], t);
      const dx = x - cx, dz = z - cz, len = Math.hypot(dx, dz);
      if (len < 0.004 || len > 0.14) continue;
      let n = 1;
      while (n < LEG_PROFILE.length - 1 && LEG_PROFILE[n][0] < y) n++;
      const p = LEG_PROFILE[n - 1], q = LEG_PROFILE[n];
      const f = clamp01((y - p[0]) / (q[0] - p[0]));
      const c = dz / len, sn = (dx * (x < 0 ? -1 : 1)) / len;
      const rz = lerp(p[c > 0 ? 1 : 2], q[c > 0 ? 1 : 2], f);
      const rx = lerp(p[sn > 0 ? 4 : 3], q[sn > 0 ? 4 : 3], f);
      const w = smoothstep(0.76, 0.66, y);
      const scale = 1 + (1 / Math.hypot(c / rz, sn / rx) / len - 1) * w;
      a[k] = cx + dx * scale;
      a[k + 2] = cz + dz * scale;
    }
    for (let k = 0; k < a.length; k += 3) {
      const { v, nx, nz } = pantFold(a[k], a[k + 1], a[k + 2]);
      a[k] += nx * v;
      a[k + 2] += nz * v;
      foldDelta.push([k, nx * v, nz * v]);
    }
    connectedBodyGeo.computeNormals();
    connectedBodyGeo.computeBoundingBox();
    connectedBodyGeo.computeBoundingSphere();
  }

  const withSeams = (colorFn) => (x, y, z, ...rest) => {
    const col = colorFn(x, y, z, ...rest);
    const ax = Math.abs(x);
    if (y < 0.975 || ax > 0.30) return col;
    const t = clamp01(((ax - 0.075) * 0.13 + (y - 1.47) * -0.22) / (0.13 * 0.13 + 0.22 * 0.22));
    const raglan = Math.hypot(ax - 0.075 - 0.13 * t, y - 1.47 + 0.22 * t); // del cuello a la axila
    const side = y < 1.25 && ax > 0.09 && ax < 0.20 ? Math.abs(z + 0.004) : 1;
    const d = Math.min(raglan, side);
    return mulRgb(col, 1 + 0.45 * gauss(d, 0.007, 0.003) - 0.45 * gauss(d, 0, 0.003));
  };
  body.add(connectedBodyGeo, COL_TEE, {
    colorFn: withSeams((x, y, z) => {
      const ax = Math.abs(x);
      const s = x < 0 ? 'L' : 'R';
      const aj = armJoints[s];
      const lj = legJoints[s];
      const uDir = vNorm(vSub(aj.elbow, aj.shoulder));
      const uLen = vLen(vSub(aj.elbow, aj.shoulder));
      const fDir = vNorm(vSub(aj.wrist, aj.elbow));
      const fLen = vLen(vSub(aj.wrist, aj.elbow));

      // Skin-tight fitted BLACK long-sleeve compression shirt with crisp rolled wrist cuff hem!
      const isArmZone = smoothstep(0.165, 0.225, ax) * smoothstep(1.16, 1.29, y + (ax - 0.19) * 1.25);
      if (isArmZone > 0.01 && y > 0.86) {
        const tU = vDot(vSub([x, y, z], aj.shoulder), uDir) / uLen;
        const cut = gauss(tU, 0.34, 0.06) + 0.8 * gauss(tU, 0.90, 0.08)
          + 0.8 * gauss(tU, 0.60, 0.20) * Math.exp(-(((z + 0.006) / 0.016) ** 2));
        const peak = gauss(tU, 0.13, 0.11) + gauss(tU, 0.55, 0.13) * smoothstep(0.0, 0.045, z);
        const armCol = mulRgb(shadeArmShirt(x, y, z, aj, uDir, uLen, fDir, fLen), clamp(1 - 0.28 * cut + 0.20 * peak, 0.65, 1.3));
        const sFore = vDot(vSub([x, y, z], aj.elbow), fDir);
        const dFromWrist = fLen - sFore; // positive upstream toward elbow
        // Voxel sleeve end is tucked inside the smooth 32-seg radial cuff collar: fade gently into dark inner shadow
        const innerFade = 0.72 + 0.28 * smoothstep(0.042, 0.068, dFromWrist);
        const finalArm = mulRgb(armCol, innerFade);
        const tSleeve = smoothstep(0.15, 0.72, isArmZone);
        if (tSleeve >= 0.99) return finalArm;
        const { rx, rz, zOff } = evalInnerTorsoRadii(clamp(y, 0.880, 1.472));
        const th = Math.atan2((z - zOff) / Math.max(0.02, rz), x / Math.max(0.02, rx));
        const anat = evalTorsoAnatomy(clamp(y, 0.880, 1.472), th);
        const torsoCol = mulRgb(rgbTee, clamp(anat.shade, 0.52, 1.40));
        return mixRgb(torsoCol, finalArm, tSleeve);
      }

      // Sculpted black compression shirt torso with crisp pecs/abs/obliques/lats/wrinkles
      if (y >= 0.945) {
        const { rx, rz, zOff } = evalInnerTorsoRadii(clamp(y, 0.880, 1.472));
        const th = Math.atan2((z - zOff) / Math.max(0.02, rz), x / Math.max(0.02, rx));
        const anat = evalTorsoAnatomy(clamp(y, 0.880, 1.472), th);
        const hemAO = 0.84 + 0.16 * smoothstep(0.945, 0.995, y);
        const lit = mulRgb(rgbTee, clamp((1 + (anat.shade - 1) * 1.35) * hemAO, 0.45, 1.5));
        const coolHi = [0.25, 0.25, 0.34];
        const tHi = clamp01((anat.shade - 1.0) * 1.45);
        const teeCol = mixRgb(lit, coolHi, tHi * 0.48);
        if (y < 0.972) {
          return mixRgb(teeCol, mulRgb(rgbPlum, 0.85), smoothstep(0.972, 0.955, y) * 0.65);
        }
        return teeCol;
      }

      if (y >= 0.916) {
        return mulRgb(rgbPants, 0.70 + 0.12 * gauss(y, 0.936, 0.015));
      }

      // Obsidian moto denim with diagonal twill micro-grain, quad/calf highlights & crisp wrinkles!
      const twill        = 0.024 * Math.sin((y * 260 + ax * 190));
      const frontSheen   = z > 0.02 ? 0.20 * smoothstep(0.02, 0.095, z) : 0;
      const quadHi       = gauss(y, 0.678, 0.092) * smoothstep(0.02, 0.095, z) * 0.14;
      const calfHi       = gauss(y, 0.354, 0.072) * smoothstep(-0.01, -0.075, z) * 0.12;
      const gluteShade   = z < -0.02 ? 0.07 * gauss(y, 0.834, 0.068) * smoothstep(0.01, 0.078, ax) : 0;
      const cleftAO      = z < -0.04 ? 0.12 * gauss(y, 0.834, 0.062) * Math.exp(-Math.pow(ax / 0.024, 2)) : 0;
      const underGluteAO = z < -0.04 ? 0.10 * gauss(y, 0.742, 0.018) * smoothstep(0.02, 0.080, ax) : 0;
      const foldShade    = clamp(pantFold(x, y, z).v * 26, -0.16, 0.12);

      const pantsShade = clamp(
        0.95 + twill + frontSheen + quadHi + calfHi + gluteShade - cleftAO - underGluteAO + foldShade,
        0.52, 1.34
      );
      let col = mulRgb(rgbPants, pantsShade);
      if (pantsShade > 1.0) col = mixRgb(col, [0.18, 0.19, 0.28], clamp01((pantsShade - 1.0) * 1.4) * 0.38);

      if (y > 0.24 && y < 0.84) {
        const tX = y >= lj.knee[1] ? clamp01((y - lj.knee[1]) / (lj.hip[1] - lj.knee[1])) : clamp01((y - lj.ankle[1]) / (lj.knee[1] - lj.ankle[1]));
        const cx = Math.abs(y >= lj.knee[1] ? lerp(lj.knee[0], lj.hip[0], tX) : lerp(lj.ankle[0], lj.knee[0], tX));
        if (ax > cx + 0.042) col = mixRgb(col, rgbJacket, smoothstep(0.015, 0.006, Math.abs(z - 0.004)) * 0.90);
      }
      return col;
    }),
  }, wBodyConnected);

  body.smoothRange(0, body.getVertexCount(), boneNames, 6, 0.4);

  // --- Guardarropa: cada prenda sale de la malla del cuerpo y debajo queda la piel ---
  const bodyCount = body.getVertexCount();
  const nrm = connectedBodyGeo.attributes.normal.array;
  const data = body.data;
  const dominant = (i) => {
    let best = 0;
    for (let k = 1; k < 4; k++) if (data.skinWt[i * 4 + k] > data.skinWt[i * 4 + best]) best = k;
    return boneNames[data.skinIdx[i * 4 + best]];
  };
  const yOf = (i) => data.positions[i * 3 + 1];
  const isArm = (i) => /^(Shoulder|UpperArm|Forearm|Hand)\./.test(dominant(i));
  const isUpperArm = (i) => {
    const s = data.positions[i * 3] < 0 ? 'L' : 'R', aj = armJoints[s];
    const p = [data.positions[i * 3], yOf(i), data.positions[i * 3 + 2]];
    return vDot(vSub(p, aj.shoulder), vNorm(vSub(aj.elbow, aj.shoulder))) < 0.56 * vLen(vSub(aj.elbow, aj.shoulder));
  };
  const longShirt = createUnifiedBodyBuilder('Playera Manga Larga', boneIndexMap);
  const pants = createUnifiedBodyBuilder('Pantalón Biker', boneIndexMap);
  const tee = createUnifiedBodyBuilder('Playera Manga Corta', boneIndexMap);
  const shorts = createUnifiedBodyBuilder('Short', boneIndexMap);
  const rgbTeeShirt = hexToRgb(0xd9d3f2), rgbShorts = hexToRgb(0x54618f);
  // los vértices que sobresalen del corte se llevan a la línea exacta del dobladillo
  const atY = (y) => (i, p) => { if (!isArm(i)) p[1] = y; };
  const sleeveHem = (i, p) => {
    if (!isArm(i)) { p[1] = 0.93; return; }
    const s = data.positions[i * 3] < 0 ? 'L' : 'R', aj = armJoints[s];
    const d = vNorm(vSub(aj.elbow, aj.shoulder));
    const extra = vDot(vSub(p, aj.shoulder), d) - 0.56 * vLen(vSub(aj.elbow, aj.shoulder));
    for (let k = 0; k < 3; k++) p[k] -= d[k] * Math.max(0, extra);
  };
  const shortsHem = (i, p) => { if (!isArm(i)) p[1] = clamp(p[1], 0.60, 0.955); };
  const tint = (rgb) => () => rgb;
  longShirt.copyFrom(body, bodyCount, nrm, (i) => isArm(i) || yOf(i) >= 0.945, 0.0035, null, atY(0.945));
  pants.copyFrom(body, bodyCount, nrm, (i) => !isArm(i) && yOf(i) < 0.95, 0.0075, null, atY(0.95));
  tee.copyFrom(body, bodyCount, nrm, (i) => (isArm(i) ? isUpperArm(i) : yOf(i) >= 0.93), 0.012, tint(rgbTeeShirt), sleeveHem);
  shorts.copyFrom(body, bodyCount, nrm, (i) => !isArm(i) && yOf(i) < 0.955 && yOf(i) > 0.60, 0.015, tint(rgbShorts), shortsHem);
  longShirt.tailor(0.0035, 0.003, 4);
  pants.tailor(0.0075, 0.006, 30);
  tee.tailor(0.012, 0.008, 80);
  shorts.tailor(0.015, 0.010, 60);
  for (const [k, dx, dz] of foldDelta) {
    data.positions[k] -= dx;
    data.positions[k + 2] -= dz;
  }
  // el cuerpo queda con piel rosa y un bóxer de base
  for (let i = 0; i < bodyCount; i++) {
    const y = yOf(i);
    for (let k = 0; k < 3; k++) data.colors[i * 3 + k] = rgbSkin[k];
  }
  // Piel: primero se quitan los bultos y luego se esculpe una anatomía suave y limpia
  {
    // Alisado Taubin con vecinos precalculados (rápido); piernas y brazos llevan más pasadas
    const P = data.positions, I = data.indices;
    const sets = Array.from({ length: bodyCount }, () => new Set());
    for (let t = 0; t < I.length; t += 3) {
      const [u, v, w] = [I[t], I[t + 1], I[t + 2]];
      sets[u].add(v).add(w); sets[v].add(u).add(w); sets[w].add(u).add(v);
    }
    const near = sets.map((set) => Int32Array.from(set));
    const move = (ids, f) => {
      const next = new Float64Array(ids.length * 3);
      ids.forEach((i, j) => {
        const nb = near[i];
        for (let c = 0; c < 3; c++) {
          let sum = 0;
          for (const n of nb) sum += P[n * 3 + c];
          next[j * 3 + c] = P[i * 3 + c] + (nb.length ? f * (sum / nb.length - P[i * 3 + c]) : 0);
        }
      });
      ids.forEach((i, j) => { for (let c = 0; c < 3; c++) P[i * 3 + c] = next[j * 3 + c]; });
    };
    const smooth = (ids, rounds) => { for (let n = 0; n < rounds; n++) { move(ids, 0.6); move(ids, -0.61); } };
    const all = [], limbs = [];
    for (let i = 0; i < bodyCount; i++) {
      const y = P[i * 3 + 1];
      all.push(i);
      if (isArm(i) || (y > 0.18 && y < 0.80)) limbs.push(i);
    }
    smooth(all, 24);
    smooth(limbs, 100);
    // Piernas: el radio se promedia por altura y ángulo para borrar las ondas anchas
    const Y0 = 0.17, DY = 0.02, NY = 34, NA = 24;
    for (const side of [-1, 1]) {
      const lj = legJoints[side < 0 ? 'L' : 'R'];
      const cells = new Float64Array(NY * NA), count = new Float64Array(NY * NA), verts = [];
      for (let i = 0; i < bodyCount; i++) {
        const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
        if (x * side <= 0 || y < Y0 || y > 0.82 || isArm(i)) continue;
        const [a, b] = y >= lj.knee[1] ? [lj.knee, lj.hip] : [lj.ankle, lj.knee];
        const t = clamp01((y - a[1]) / (b[1] - a[1]));
        const cx = lerp(a[0], b[0], t), cz = lerp(a[2], b[2], t);
        const r = Math.hypot(x - cx, z - cz);
        const fa = ((Math.atan2(z - cz, x - cx) / (2 * Math.PI) + 1) % 1) * NA;
        const fy = (y - Y0) / DY;
        verts.push([i, cx, cz, r, fa, fy]);
        const cell = Math.min(NY - 1, Math.floor(fy)) * NA + (Math.floor(fa) % NA);
        cells[cell] += r; count[cell]++;
      }
      const grid = new Float64Array(NY * NA);
      for (let row = 0; row < NY; row++) for (let col = 0; col < NA; col++) {
        let sum = 0, wsum = 0;
        for (let dr = -4; dr <= 4; dr++) for (let dc = -2; dc <= 2; dc++) {
          const rr = row + dr, cc = (col + dc + NA) % NA, n = rr >= 0 && rr < NY ? count[rr * NA + cc] : 0;
          if (!n) continue;
          const w = Math.exp(-((dr / 2.2) ** 2) - (dc / 1.3) ** 2);
          sum += w * cells[rr * NA + cc] / n; wsum += w;
        }
        grid[row * NA + col] = wsum ? sum / wsum : 0;
      }
      for (const [i, cx, cz, r, fa, fy] of verts) {
        const u = fa - 0.5, v = clamp(fy - 0.5, 0, NY - 1.001);
        const c0 = Math.floor(u), r0 = Math.floor(v);
        const at = (rr, cc) => grid[rr * NA + ((cc % NA) + NA) % NA] || r;
        const target = lerp(lerp(at(r0, c0), at(r0, c0 + 1), u - c0), lerp(at(r0 + 1, c0), at(r0 + 1, c0 + 1), u - c0), v - r0);
        const y = P[i * 3 + 1];
        const k = 1 + (target / Math.max(r, 1e-5) - 1) * smoothstep(0.19, 0.27, y) * smoothstep(0.80, 0.72, y);
        P[i * 3] = cx + (P[i * 3] - cx) * k;
        P[i * 3 + 2] = cz + (P[i * 3 + 2] - cz) * k;
      }
    }
    smooth(limbs, 8);
  }
  const skinNormals = () => {
    const P = data.positions, I = data.indices, N = new Float64Array(bodyCount * 3);
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
      const n = vCross([P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]]);
      for (const v of [a, b, c]) for (let k = 0; k < 3; k++) N[v + k] += n[k];
    }
    for (let v = 0; v < N.length; v += 3) {
      const n = vNorm([N[v], N[v + 1], N[v + 2]]);
      for (let k = 0; k < 3; k++) N[v + k] = n[k];
    }
    return N;
  };
  const g = (d, w) => Math.exp(-((d / w) ** 2));
  const band = (v, a, b, f = 0.02) => smoothstep(a - f, a + f, v) * smoothstep(b + f, b - f, v);
  // relieve en metros: positivo = músculo, negativo = surco
  const skinRelief = (i, x, y, z, nz) => {
    const ax = Math.abs(x), front = smoothstep(0.1, 0.6, nz), back = smoothstep(0.1, 0.6, -nz);
    const s = x < 0 ? 'L' : 'R';
    let r = 0;
    if (isArm(i)) {
      const aj = armJoints[s];
      const along = (a, b) => vDot(vSub([x, y, z], a), vSub(b, a)) / vDot(vSub(b, a), vSub(b, a));
      const u = along(aj.shoulder, aj.elbow), f = along(aj.elbow, aj.wrist);
      r += 0.0030 * g(u - 0.12, 0.16) - 0.0024 * g(u - 0.31, 0.055);
      r += 0.0030 * g(u - 0.60, 0.17) * (front + back);
      r += 0.0022 * g(f - 0.22, 0.16);
      return r;
    }
    if (y > 0.94) {
      // pecho, clavículas y abdomen
      const pecLine = 1.262 + 1.9 * (ax - 0.075) ** 2;
      r += front * (0.0042 * g(ax - 0.072, 0.050) * g(y - 1.325, 0.045)
        - 0.0042 * g(y - pecLine, 0.009) * band(ax, 0.018, 0.135, 0.015)
        - 0.0034 * g(ax, 0.009) * band(y, 1.265, 1.385)
        + 0.0032 * g(y - (1.405 + 0.10 * ax), 0.008) * band(ax, 0.028, 0.135, 0.012)
        - 0.0028 * g(ax, 0.007) * band(y, 0.985, 1.215)
        - 0.0022 * (g(y - 1.170, 0.008) + g(y - 1.112, 0.008) + g(y - 1.052, 0.008)) * band(ax, 0.008, 0.052, 0.010)
        + 0.0016 * (g(y - 1.198, 0.018) + g(y - 1.141, 0.018) + g(y - 1.082, 0.018)) * g(ax - 0.030, 0.020)
        - 0.0030 * g(ax - 0.066, 0.009) * band(y, 1.030, 1.195)
        - 0.0026 * g(ax - (0.040 + 0.55 * (y - 0.955)), 0.010) * band(y, 0.950, 1.050)
        - 0.0050 * g(ax, 0.008) * g(y - 1.018, 0.008));
      // columna, omóplatos y zona lumbar
      r += back * (-0.0040 * g(ax, 0.011) * band(y, 0.970, 1.390)
        + 0.0022 * g(ax - 0.032, 0.018) * band(y, 0.980, 1.200)
        + 0.0030 * g(ax - 0.082, 0.042) * g(y - 1.325, 0.048)
        - 0.0020 * g(y - (1.270 + 0.45 * (ax - 0.08)), 0.010) * band(ax, 0.040, 0.130));
      return r;
    }
    const lj = legJoints[s];
    const [a, b] = y >= lj.knee[1] ? [lj.knee, lj.hip] : [lj.ankle, lj.knee];
    const t = clamp01((y - a[1]) / (b[1] - a[1]));
    const lx = (x - lerp(a[0], b[0], t)) * (x < 0 ? -1 : 1); // + hacia fuera
    // muslo, rótula y pantorrilla
    r += front * (-0.0022 * g(lx - 0.004, 0.011) * band(y, 0.575, 0.740, 0.04)
      + 0.0026 * g(lx + 0.030, 0.024) * g(y - 0.565, 0.040)
      + 0.0032 * g(lx, 0.024) * g(y - 0.500, 0.024)
      - 0.0016 * g(y - 0.462, 0.012) * g(lx, 0.035)
      + 0.0014 * g(lx, 0.010) * band(y, 0.180, 0.430, 0.04));
    r += back * (-0.0022 * g(lx, 0.011) * band(y, 0.560, 0.730, 0.04)
      + 0.0034 * (g(lx - 0.022, 0.018) + g(lx + 0.022, 0.018)) * g(y - 0.375, 0.050)
      - 0.0022 * g(lx, 0.008) * band(y, 0.320, 0.420, 0.03));
    return r;
  };
  {
    const n0 = skinNormals();
    const deep = hexToRgb(0xc85f8c), light = hexToRgb(0xf4a9c4);
    for (let i = 0; i < bodyCount; i++) {
      const k = i * 3, P = data.positions;
      const r = skinRelief(i, P[k], P[k + 1], P[k + 2], n0[k + 2]);
      for (let c = 0; c < 3; c++) P[k + c] += n0[k + c] * r;
      // sombra rosada (nunca gris) en los surcos y un brillo leve en los volúmenes
      const tint = r < 0 ? deep : light;
      const w = clamp01(Math.abs(r) / 0.0045) * (r < 0 ? 0.42 : 0.35);
      for (let c = 0; c < 3; c++) data.colors[k + c] = lerp(rgbSkin[c], tint[c], w);
    }
    nrm.set(skinNormals());
  }
  // bóxer en 3D: prenda con grosor, pretina y dobladillos rectos
  // cada detalle es una pieza propia, así los bordes entre colores quedan rectos
  const boxerPart = ({ lo, hi, gap, color, thick = 0.0035, rounds = 6, x = null, z = null }) => {
    const part = createUnifiedBodyBuilder('Bóxer', boneIndexMap);
    const P = data.positions;
    const inside = (i) => !isArm(i) && yOf(i) > lo && yOf(i) < hi
      && (!x || (Math.abs(P[i * 3]) >= x[0] && Math.abs(P[i * 3]) <= x[1]))
      && (!z || (P[i * 3 + 2] >= z[0] && P[i * 3 + 2] <= z[1]));
    // las franjas verticales toman también los vecinos y los recortan a la línea exacta
    const near = (i) => !isArm(i) && yOf(i) > lo && yOf(i) < hi
      && (!x || (Math.abs(P[i * 3]) >= x[0] - 0.003 && Math.abs(P[i * 3]) <= x[1] + 0.003))
      && (!z || (P[i * 3 + 2] >= z[0] - 0.003 && P[i * 3 + 2] <= z[1] + 0.003));
    part.copyFrom(body, bodyCount, nrm, near, gap, () => color, (i, p) => { p[1] = clamp(p[1], lo, hi); });
    const Q = part.data.positions;
    for (let k = 0; k < Q.length; k += 3) {
      Q[k + 1] = clamp(Q[k + 1], lo, hi);
      if (x) Q[k] = (Q[k] < 0 ? -1 : 1) * clamp(Math.abs(Q[k]), x[0], x[1]);
      if (z) Q[k + 2] = clamp(Q[k + 2], z[0], z[1]);
    }
    part.tailor(gap, thick, rounds);
    body.append(part);
  };
  const cloth = mulRgb(rgbPlum, 0.75), dark = mulRgb(rgbPlum, 0.45);
  const pink = hexToRgb(COL_JACKET), white = [0.93, 0.89, 0.92];
  boxerPart({ lo: 0.755, hi: 0.920, gap: 0.004, color: cloth });          // tela
  boxerPart({ lo: 0.776, hi: 0.915, gap: 0.0052, color: pink, thick: 0.001, x: [0.10, 0.30], z: [-0.016, 0.006] });  // franjas laterales
  boxerPart({ lo: 0.800, hi: 0.913, gap: 0.0047, color: dark, thick: 0.001, x: [0, 0.0025], z: [-0.2, 0.2] });       // costura central
  // pretina, líneas, dobladillos y logo: bandas lisas que siguen el contorno de la piel
  // (side 0 = cintura; -1/1 = cada pierna; arc limita la banda a un parche frontal)
  const boxerBand = ({ lo, hi, gap, color, side = 0, arc = null }) => {
    const part = createUnifiedBodyBuilder('Bóxer', boneIndexMap);
    const out = part.data, P = data.positions;
    const SEG = arc ? 8 : 72, cx = side * 0.093, cz = -0.004;
    const angleOf = (j) => (arc ? Math.PI * 0.5 + arc - (2 * arc * j) / SEG : (-2 * Math.PI * j) / SEG);
    const ringAt = (y) => {
      const pts = [];
      for (let i = 0; i < bodyCount; i++) {
        const x = P[i * 3];
        if (isArm(i) || Math.abs(P[i * 3 + 1] - y) > 0.007 || (side && x * side <= 0)) continue;
        const dx = x - cx, dz = P[i * 3 + 2] - cz;
        pts.push([Math.atan2(dz, dx), Math.hypot(dx, dz), i]);
      }
      const raw = Array.from({ length: SEG + 1 }, (_, j) => {
        const th = angleOf(j);
        let r = 0, id = pts.length ? pts[0][2] : 0, best = 9;
        for (const [a, d, i] of pts) {
          const off = Math.abs(Math.atan2(Math.sin(a - th), Math.cos(a - th)));
          if (off < 0.09) r = Math.max(r, d);
          if (off < best) { best = off; id = i; }
        }
        return [r, id];
      });
      return raw.map(([r, id], j) => {
        let sum = 0, n = 0;
        for (let d = -3; d <= 3; d++) {
          const q = arc ? clamp(j + d, 0, SEG) : (j + d + SEG) % SEG;
          if (raw[q][0] > 0) { sum += raw[q][0]; n++; }
        }
        return [Math.max(r, n ? sum / n : 0), id];
      });
    };
    const rows = [[lo, -0.004], [lo, 0], [(lo + hi) / 2, 0], [hi, 0], [hi, -0.004]];
    for (const [y, inset] of rows) {
      ringAt(y).forEach(([r, id], j) => {
        const th = angleOf(j), rr = r + gap + inset;
        out.positions.push(cx + Math.cos(th) * rr, y, cz + Math.sin(th) * rr);
        out.colors.push(...color);
        for (let k = 0; k < 4; k++) { out.skinIdx.push(data.skinIdx[id * 4 + k]); out.skinWt.push(data.skinWt[id * 4 + k]); }
      });
    }
    for (let row = 0; row < rows.length - 1; row++) {
      for (let j = 0; j < SEG; j++) {
        const q = row * (SEG + 1) + j, up = q + SEG + 1;
        // el ángulo decrece con j: así las caras miran hacia fuera
        out.indices.push(q, q + 1, up, q + 1, up + 1, up);
      }
    }
    body.append(part);
  };
  boxerBand({ lo: 0.912, hi: 0.948, gap: 0.005, color: white });
  boxerBand({ lo: 0.920, hi: 0.925, gap: 0.0071, color: pink });
  boxerBand({ lo: 0.933, hi: 0.937, gap: 0.0071, color: dark });
  for (const side of [-1, 1]) {
    boxerBand({ lo: 0.753, hi: 0.774, gap: 0.0058, color: pink, side });
    boxerBand({ lo: 0.774, hi: 0.779, gap: 0.0054, color: white, side });
  }
  boxerBand({ lo: 0.916, hi: 0.944, gap: 0.0081, color: dark, arc: 0.17 });
  boxerBand({ lo: 0.923, hi: 0.937, gap: 0.0093, color: hexToRgb(0xf59e0b), arc: 0.065 });

  // (Belt is attached right after the clothing-vs-skin push-out pass so it hugs the FINAL jeans surface cleanly!)

  // Dark neck-hole depth recess on inner black shirt (matches COL_TEE so no stray pink slit peeks through!)
  longShirt.add(buildOrganicLoft([
    { y: 1.448, rx: 0.094, rz: 0.074, z: -0.005, shade: 0.44 },
    { y: 1.462, rx: 0.094, rz: 0.074, z: -0.005, shade: 0.34 },
  ], 24), COL_TEE, {}, wRigid('Chest'));

  // --- C. BARE PINK SKIN HANDS + CRISP 32-SEG FINISHED WRIST SLEEVE CUFF (zero jagged voxels!) ---
  for (const side of [-1, 1]) {
    const s = side < 0 ? 'L' : 'R';
    const hf = handBoneFrames[s];
    const aj = armJoints[s];
    const fDir = vNorm(vSub(aj.wrist, aj.elbow));

    // Snug 32-segment radial sleeve cuff hugging the stronger pink wrist (zero hollow mug gap!)
    const cuffTop = vAdd(aj.wrist, vScale(fDir, -0.064));
    const cuffMid = vAdd(aj.wrist, vScale(fDir, -0.040));
    const cuffEnd = vAdd(aj.wrist, vScale(fDir, -0.020));
    const cuffIn  = vAdd(aj.wrist, vScale(fDir, -0.034));
    longShirt.add(buildOrganicLoft([
      { ...vecToObj(cuffTop), axis: fDir, rx: 0.0480, rz: 0.0530, shade: 0.92 },
      { ...vecToObj(cuffMid), axis: fDir, rx: 0.0445, rz: 0.0505, shade: 1.03 },
      { ...vecToObj(cuffEnd), axis: fDir, rx: 0.0410, rz: 0.0475, shade: 0.94 },
      { ...vecToObj(cuffIn),  axis: fDir, rx: 0.0330, rz: 0.0410, shade: 0.38 },
    ], 32), COL_PLUM, {
      colorFn: (x, y, z, base, sh) => {
        const sFromWr = vDot(vSub([x, y, z], aj.wrist), fDir);
        // Upper band blends smoothly from black compression sleeve into plum cuff trim!
        const tBlack = smoothstep(-0.046, -0.060, sFromWr);
        const col = mixRgb(base, rgbTee, tBlack);
        return mulRgb(col, clamp(sh, 0.38, 1.12));
      },
    }, wRigid('Forearm.' + s));

    const hStart = body.getVertexCount();
    const bareHandGeo = buildBareHandGeo(s, side);
    body.add(bareHandGeo, COL_SKIN, {
      matrix: hf.gloveMatrix,
      colorFn: (_wx, _wy, _wz, base, _sh, lx, ly, lz) => {
        // Soft warm pink skin with gentle rosy blush near fingertips (matte-natural finish!)
        let col = base.slice();
        const isDorsal = side * lx > 0.005;
        const knuckleBand = gauss(ly, -0.072, 0.015) * (isDorsal ? 0.12 : 0.0);
        col = mixRgb(col, rgbSkinBlush, knuckleBand);

        for (const f of hf.fingers) {
          const dTip = Math.hypot(lx - f.lp3[0], ly - f.lp3[1], lz - f.lp3[2]);
          if (dTip < f.r2 * 2.2) {
            const blush = smoothstep(f.r2 * 2.2, f.r2 * 0.6, dTip);
            col = mixRgb(col, rgbSkinBlush, blush * 0.12);
          }
        }
        return col; // mismo tono base que el resto de la piel
      },
    }, makeHandWeightFn(s));
    body.smoothRange(hStart, body.getVertexCount(), boneNames, 2, 0.4);
    const wj = armJoints[s];
    const wristDir = vNorm(vSub(wj.wrist, wj.elbow));
    const hEnd = body.getVertexCount();
    body.stitch((i) => i < bodyCount, (i) => i >= hStart && i < hEnd, vSub(wj.wrist, vScale(wristDir, 0.056)), wristDir,
      boneIndexMap.get('Forearm.' + s), boneIndexMap.get('Hand.' + s));

    const hf2 = handBoneFrames[s];
    for (const f of hf2.fingers) {
      const { lBase, lp1, lp2, lp3, ld3, r1, r2 } = f;
      const ra = lerp(r1, r2, 0.40), rb = lerp(r1, r2, 0.72);
      const cap = (x, y, z, a, b, r0, rr) => sdTaperedCapsule(x, y, z, a[0], a[1], a[2], b[0], b[1], b[2], r0, rr);
      const box = (pts, m) => ({
        min: [0, 1, 2].map((k) => Math.min(...pts.map((q) => q[k])) - m),
        max: [0, 1, 2].map((k) => Math.max(...pts.map((q) => q[k])) + m),
      });
      if (f.key !== 'Thumb') {
        // cada dedo es su propia superficie: se tocan sin fusionarse
        body.add(buildFingerGeo(f), COL_SKIN, { matrix: hf2.gloveMatrix }, makeHandWeightFn(s, f.key));
      }
      // uña en relieve, curvada sobre la última falange
      const hint = f.key === 'Thumb' ? [side * 0.5, 0.1, 0.85] : [side, 0, 0];
      const n = vNorm(vSub(hint, vScale(ld3, vDot(hint, ld3))));
      const w = vCross(ld3, n);
      const c = lerpP(lp2, lp3, 0.68);
      const k = f.key === 'Thumb' ? 1 : 0.965;
      body.add(buildWatertightSurfaceNet((x, y, z) => {
        const v = vSub([x, y, z], c);
        const tip = cap(x, y, z, lp2, lp3, rb * k, r2 * k);
        const u = vDot(v, ld3) / (f.len3 * 0.44), q = vDot(v, w) / (r2 * 0.76);
        const area = ((Math.abs(u) ** 2.8 + Math.abs(q) ** 2.8) ** (1 / 2.8) - 1) * r2 * 0.7;
        const lift = 0.0001 + 0.0006 * smoothstep(-1.0, -0.3, u); // la base entra bajo la cutícula
        return Math.max(tip - lift, -tip - 0.0012, area, -vDot(v, n));
      }, { ...box([c], 0.016), step: 0.0007, projectSteps: 2, smoothIters: 1 }),
      0xf2c4c4, {
        matrix: hf2.gloveMatrix,
        colorFn: (_x, _y, _z, _b, _s, x, y, z) => {
          const v = vSub([x, y, z], c);
          return nailColor(vDot(v, ld3) / (f.len3 * 0.44), vDot(v, w) / (r2 * 0.76));
        },
      }, () => [[f.b2, 1]]);
    }
  }

  // Brazo: una sola curva continua desde medio brazo, pasando por el codo, hasta la muñeca
  // [metros desde el codo (negativo = hacia el hombro), radio delgado, radio ancho]
  const ARM_PROFILE = [
    [-0.180, 0.067, 0.067], [-0.130, 0.061, 0.061], [-0.080, 0.051, 0.052], [-0.040, 0.045, 0.046],
    [0.000, 0.043, 0.045], [0.050, 0.045, 0.049], [0.095, 0.042, 0.046], [0.145, 0.034, 0.039],
    [0.190, 0.028, 0.035], [0.228, 0.027, 0.035], [0.280, 0.028, 0.040],
  ];
  const shapeForearm = (builder, grow) => {
    const { positions: P, colors: C } = builder.data;
    for (const s of ['L', 'R']) {
      const aj = armJoints[s];
      const dirUp = vNorm(vSub(aj.elbow, aj.shoulder)), dirFore = vNorm(vSub(aj.wrist, aj.elbow));
      const upLen = vLen(vSub(aj.elbow, aj.shoulder)), foreLen = vLen(vSub(aj.wrist, aj.elbow));
      // eje con el codo redondeado, muestreado cada 4 mm aprox.
      const bendA = vSub(aj.elbow, vScale(dirUp, 0.06)), bendB = vAdd(aj.elbow, vScale(dirFore, 0.06));
      const path = [];
      for (let d = -0.200; d <= 0.3001; d += 0.004) {
        let p;
        if (d < -0.06) p = vAdd(aj.elbow, vScale(dirUp, Math.max(d, -upLen)));
        else if (d > 0.06) p = vAdd(aj.elbow, vScale(dirFore, d));
        else {
          const t = (d + 0.06) / 0.12;
          p = lerpP(lerpP(bendA, aj.elbow, t), lerpP(aj.elbow, bendB, t), t);
        }
        path.push([d, p]);
      }
      const u = vNorm(vSub([0, 0, 1], vScale(dirFore, dirFore[2])));
      for (let k = 0; k < P.length; k += 3) {
        const q = [P[k], P[k + 1], P[k + 2]];
        if (q[0] * aj.wrist[0] <= 0 || Math.abs(q[0]) < 0.19 || vLen(vSub(q, aj.elbow)) > 0.36) continue;
        let best = 1, bi = 0;
        for (let i = 0; i < path.length; i++) {
          const c = path[i][1];
          const dd = (q[0] - c[0]) ** 2 + (q[1] - c[1]) ** 2 + (q[2] - c[2]) ** 2;
          if (dd < best) { best = dd; bi = i; }
        }
        // proyección exacta sobre los segmentos vecinos, para que no queden escalones
        let d = path[bi][0], c = path[bi][1], r2 = best;
        for (const j of [bi - 1, bi]) {
          if (j < 0 || j + 1 >= path.length) continue;
          const [d0, p0] = path[j], [d1, p1] = path[j + 1];
          const seg = vSub(p1, p0), t = clamp01(vDot(vSub(q, p0), seg) / vDot(seg, seg));
          const pt = lerpP(p0, p1, t), dist = vDot(vSub(q, pt), vSub(q, pt));
          if (dist <= r2) { r2 = dist; c = pt; d = lerp(d0, d1, t); }
        }
        const rad = vSub(q, c), r = vLen(rad);
        if (d < -0.175 || d > foreLen + 0.034 || r < 0.004 || r > 0.095) continue;
        let n = 1;
        while (n < ARM_PROFILE.length - 1 && ARM_PROFILE[n][0] < d) n++;
        const a = ARM_PROFILE[n - 1], b = ARM_PROFILE[n];
        const f = clamp01((d - a[0]) / (b[0] - a[0]));
        const thin = lerp(a[1], b[1], f) + grow, wide = lerp(a[2], b[2], f) + grow;
        const side = vCross(dirFore, u);
        const target = 1 / Math.hypot(vDot(rad, u) / r / wide, vDot(rad, side) / r / thin);
        const w = smoothstep(-0.175, -0.095, d) * smoothstep(foreLen + 0.034, foreLen - 0.005, d);
        const scale = 1 + (target / r - 1) * w;
        for (let j = 0; j < 3; j++) P[k + j] = c[j] + rad[j] * scale;
        // sin manchas de sombra heredadas del bulto anterior
        if (builder === body) for (let j = 0; j < 3; j++) C[k + j] = lerp(C[k + j], rgbSkin[j], w);
      }
    }
  };
  shapeForearm(body, 0);
  shapeForearm(longShirt, 0.0035);

  const boots = createUnifiedBodyBuilder('Botas Biker', boneIndexMap);
  const slippers = createUnifiedBodyBuilder('Pantuflas Blancas', boneIndexMap);
  // --- D. UPGRADED SCULPTED MOTO BOOTS (lugged sole, welt rim, curved 3D buckles, tongue & speed hooks!) ---
  for (const side of [-1, 1]) {
    const s = side < 0 ? 'L' : 'R';
    const lj = legJoints[s];
    const wBoot = makeBootWeightFn(s);
    const wLegPart = makeLegPartWeightFn(s);

    const bx = lj.ankle[0];
    const footYaw = Math.atan2(lj.toe[0] - lj.ankle[0], lj.toe[2] - lj.ankle[2]);
    const fCos = Math.cos(footYaw), fSin = Math.sin(footYaw);
    const toBootWorld = (lx, ly, lz) => [bx + lx * fCos + lz * fSin, ly, lj.ankle[2] + (-lx * fSin + lz * fCos)];
    const bootAxis = [-fCos, 0, fSin];

    // Pie descalzo de una sola superficie: talón, arco, empeine, tobillo y cinco dedos
    const TOES = [[0.0275, 0.0138, 0.176], [0.0035, 0.0090, 0.171], [-0.013, 0.0086, 0.163], [-0.029, 0.0082, 0.154], [-0.0435, 0.0077, 0.145]];
    // cortes del pie de talón a dedos: [largo, medio ancho, altura]
    const SHAPE = [[-0.062, 0.020, 0.050], [-0.045, 0.031, 0.072], [-0.015, 0.035, 0.084], [0.025, 0.037, 0.068], [0.065, 0.041, 0.050], [0.100, 0.044, 0.039], [0.124, 0.044, 0.033]];
    const footSDF = (x, y, z) => {
      const dx = x - bx, dz = z - lj.ankle[2];
      const lx = dx * fCos - dz * fSin, lz = dx * fSin + dz * fCos;
      const cap = (a, b, ra, rb) => sdTaperedCapsule(lx, y, lz, a[0], a[1], a[2], b[0], b[1], b[2], ra, rb);
      let n = 0;
      while (n < SHAPE.length - 2 && lz > SHAPE[n + 1][0]) n++;
      const p0 = SHAPE[n], p1 = SHAPE[n + 1];
      const t = clamp01((lz - p0[0]) / (p1[0] - p0[0]));
      const hw = lerp(p0[1], p1[1], t), hh = (lerp(p0[2], p1[2], t) - 0.015) / 2;
      const q = (Math.abs(lx / hw) ** 2.4 + Math.abs((y - 0.015 - hh) / hh) ** 2.4) ** (1 / 2.4);
      let d = (q - 1) * Math.min(hw, hh);
      d = smax(d, Math.max(SHAPE[0][0] - lz, lz - 0.124), 0.014); // talón y base de los dedos redondeados
      d = smin(d, cap([0, 0.060, -0.006], [0, 0.175, 0], 0.033, 0.036), 0.038); // tobillo
      // en el pie solo queda el arranque de cada dedo; el resto es una malla aparte
      for (const [off, r] of TOES) {
        const tx = -side * off;
        d = smin(d, cap([tx * 0.92, 0.015 + r, 0.108], [tx * 0.94, 0.015 + r, 0.123], r * 0.88, r * 0.84), 0.006);
      }
      // tobillos (maléolos), talón de Aquiles y tendones del empeine
      d = smin(d, Math.hypot(lx + side * 0.024, y - 0.095, lz + 0.008) - 0.0125, 0.014);
      d = smin(d, Math.hypot(lx - side * 0.025, y - 0.082, lz + 0.014) - 0.0120, 0.014);
      d = smin(d, cap([0, 0.050, -0.040], [0, 0.150, -0.026], 0.011, 0.009), 0.016);
      for (const [off] of TOES.slice(0, 3)) {
        d = smin(d, cap([0, 0.066, 0.012], [-side * off, 0.029, 0.108], 0.0026, 0.0024), 0.010);
      }
      // arco del lado interno
      d = smax(d, -sdEllipsoid(lx, y, lz, -side * 0.040, 0.015, 0.022, 0.022, 0.017, 0.042), 0.008);
      return smax(d, 0.015 - y, 0.005); // planta plana
    };
    const footStart = body.getVertexCount();
    body.add(buildWatertightSurfaceNet(footSDF, {
      min: [bx - 0.14, 0.005, lj.ankle[2] - 0.14],
      max: [bx + 0.14, 0.190, lj.ankle[2] + 0.22],
      step: 0.0029,
      projectSteps: 3,
      smoothIters: 4,
    }), COL_SKIN, {}, wBoot);
    const toeNails = TOES.map(([off, rr, tip]) => {
      const tx = -side * off;
      const a = [tx * 0.98, 0.015 + rr * 1.06, (0.112 + tip) / 2 + 0.002], b = [tx, 0.015 + rr * 0.92, tip - rr];
      const c = [tx, 0.015 + rr * 1.7, tip - rr * 1.05];
      const [wx, wy, wz] = toBootWorld(c[0], c[1], c[2]);
      const geo = buildWatertightSurfaceNet((x, y, z) => {
        const dx = x - bx, dz = z - lj.ankle[2];
        const lx = dx * fCos - dz * fSin, lz = dx * fSin + dz * fCos;
        const toe = sdTaperedCapsule(lx, y, lz, a[0], a[1], a[2], b[0], b[1], b[2], rr * 0.90, rr * 0.96);
        const area = ((Math.abs((lx - tx) / (rr * 0.76)) ** 2.8 + Math.abs((lz - c[2]) / (rr * 0.86)) ** 2.8) ** (1 / 2.8) - 1) * rr * 0.7;
        const lift = 0.0002 + 0.0007 * smoothstep(-1.0, -0.3, (lz - c[2]) / (rr * 0.86));
        return Math.max(toe - lift, -toe - 0.0012, area, b[1] - y);
      }, { min: [wx - 0.016, wy - 0.014, wz - 0.016], max: [wx + 0.016, wy + 0.010, wz + 0.016], step: 0.0007, projectSteps: 2, smoothIters: 1 });
      const colorFn = (x, _y, z) => {
        const dx = x - bx, dz = z - lj.ankle[2];
        return nailColor((dx * fSin + dz * fCos - c[2]) / (rr * 0.86), (dx * fCos - dz * fSin - tx) / (rr * 0.76));
      };
      return { geo, colorFn };
    });
    const toeGeos = TOES.map(([off, rr, tip]) => {
      const tx = -side * off;
      const a = [tx * 0.92, 0.015 + rr * 0.82, 0.110], m = [tx * 0.98, 0.015 + rr * 1.06, (0.112 + tip) / 2 + 0.002];
      const b = [tx, 0.015 + rr * 0.92, tip - rr];
      const [wx, , wz] = toBootWorld(tx, 0, (0.112 + tip) / 2);
      return buildWatertightSurfaceNet((x, y, z) => {
        const dx = x - bx, dz = z - lj.ankle[2];
        const lx = dx * fCos - dz * fSin, lz = dx * fSin + dz * fCos;
        const cap = (p, q, ra, rb) => sdTaperedCapsule(lx, y, lz, p[0], p[1], p[2], q[0], q[1], q[2], ra, rb);
        return smax(smin(cap(a, m, rr * 0.82, rr * 0.90), cap(m, b, rr * 0.90, rr * 0.96), 0.003), 0.015 - y, 0.004);
      }, { min: [wx - 0.045, 0.008, wz - 0.050], max: [wx + 0.045, 0.060, wz + 0.050], step: 0.0018, projectSteps: 2, smoothIters: 2 });
    });
    // pierna y pie quedan cosidos en una sola piel, sin piezas encimadas
    const footEnd = body.getVertexCount();
    body.stitch((i) => i < bodyCount, (i) => i >= footStart && i < footEnd, [bx, 0.125, lj.ankle[2]], [0, -1, 0]);
    for (const geo of toeGeos) body.add(geo, COL_SKIN, {}, wBoot);
    for (const { geo, colorFn } of toeNails) body.add(geo, 0xf2c4c4, { colorFn }, wBoot);

    // Sandalia: suela oscura, plantilla crema acolchada y banda ceñida al empeine
    const sole = (y, hh, grow, color) => slippers.add(buildOrganicLoft([[-0.084, 0.030], [-0.070, 0.046], [-0.035, 0.050], [0.020, 0.047], [0.085, 0.058], [0.135, 0.062], [0.170, 0.055], [0.190, 0.038], [0.198, 0.018]].map(([lz, hw]) => {
      const [wx, , wz] = toBootWorld(0, y, lz);
      return { x: wx, y, z: wz, rx: hw + grow, rz: hh };
    }), 40, { baseAxis: bootAxis, capBottom: true, capTop: true }), color, {}, wBoot);
    sole(0.0045, 0.0045, 0.002, 0x272736);
    sole(0.0120, 0.0035, 0.000, 0xf3ede4);
    slippers.add(buildSlipperBandGeo(toBootWorld, 0.048, 0.112), 0xfbf7f2, {}, wBoot);
    slippers.add(buildSlipperBandGeo(toBootWorld, 0.071, 0.089, 0.0012), 0xdb4789, {}, wBoot);

    // Sculpted chunky lugged sole with raised heel block, midfoot arch shank & rounded toe cap!
    const solePts = [
      [-0.084, 0.042, 0.002, 0.042],
      [-0.036, 0.058, 0.000, 0.043],
      [ 0.018, 0.051, 0.010, 0.034],
      [ 0.076, 0.063, 0.000, 0.033],
      [ 0.136, 0.059, 0.001, 0.030],
      [ 0.174, 0.044, 0.006, 0.026],
      [ 0.194, 0.022, 0.012, 0.021],
    ];
    boots.add(buildOrganicLoft(
      solePts.map(([lz, hw, hb, ht], idx) => {
        const [wx, wy, wz] = toBootWorld(0, (hb + ht) * 0.5, lz);
        return { x: wx, y: wy, z: wz, rx: hw, rz: (ht - hb) * 0.5, shade: idx === 2 ? 0.78 : 1.0 };
      }),
      28, { baseAxis: bootAxis }
    ), COL_SOLE, {
      colorFn: (_wx, wy, _wz, base, sh) => {
        const lug = 0.88 + 0.14 * Math.sin(wy * 260);
        return mulRgb(base, clamp(sh * lug, 0.65, 1.18));
      },
    }, wBoot);

    // Molded plum welt rim seated cleanly BETWEEN sole & upper (wider than upper so ZERO pink slits clip through!)
    const weltPts = [
      [-0.082, 0.046, 0.041],
      [-0.034, 0.061, 0.041],
      [ 0.020, 0.055, 0.033],
      [ 0.078, 0.066, 0.031],
      [ 0.136, 0.061, 0.028],
      [ 0.172, 0.046, 0.025],
      [ 0.190, 0.024, 0.021],
    ];
    boots.add(buildOrganicLoft(
      weltPts.map(([lz, hw, wy]) => {
        const [wx, _, wz] = toBootWorld(0, wy, lz);
        return { x: wx, y: wy, z: wz, rx: hw, rz: 0.006, shade: 0.94 };
      }),
      28, { baseAxis: bootAxis }
    ), COL_PLUM, {}, wBoot);

    // Contoured leather upper + smooth rounded toe box + sculpted heel counter (no flat cut-off front cap!)
    const upperPts = [
      [-0.080, 0.044, 0.082, 0.041],
      [-0.032, 0.058, 0.091, 0.050],
      [ 0.026, 0.056, 0.081, 0.047],
      [ 0.084, 0.058, 0.067, 0.036],
      [ 0.138, 0.052, 0.052, 0.026],
      [ 0.170, 0.038, 0.042, 0.018],
      [ 0.188, 0.020, 0.033, 0.011],
    ];
    boots.add(buildOrganicLoft(
      upperPts.map(([lz, hw, yc, hh], idx) => {
        const [wx, wy, wz] = toBootWorld(0, yc, lz);
        return { x: wx, y: wy, z: wz, rx: hw, rz: hh, shade: idx === 2 ? 0.86 : (idx === 4 ? 1.12 : 1.0) };
      }),
      30, { baseAxis: bootAxis }
    ), COL_BOOTS, {}, wBoot);

    // Protective moto shifter pad across top of toe box / instep
    const [spX, spY, spZ] = toBootWorld(0, 0.076, 0.106);
    boots.add(buildOrganicLoft([
      { x: spX, y: spY - 0.006, z: spZ - 0.018, rx: 0.044, rz: 0.012, shade: 0.88 },
      { x: spX, y: spY + 0.002, z: spZ + 0.016, rx: 0.038, rz: 0.010, shade: 1.08 },
    ], 16, { baseAxis: bootAxis }), COL_PLUM, {}, wBoot);

    // Tall contoured shaft hugging fuller calves smoothly + ankle flex ridges + padded top collar!
    const shaftRings = [
      { x: bx, y: 0.072, z: lj.ankle[2], rx: 0.058, rz: 0.067, shade: 0.90 },
      { x: bx, y: 0.118, z: lj.ankle[2], rx: 0.059, rz: 0.068, shade: 0.98 },
      { x: bx, y: 0.146, z: lj.ankle[2], rx: 0.061, rz: 0.069, shade: 0.84 },
      { x: bx, y: 0.180, z: lj.ankle[2] + 0.001, rx: 0.063, rz: 0.071, shade: 1.00 },
      { x: bx, y: 0.226, z: lj.ankle[2] + 0.002, rx: 0.067, rz: 0.074, shade: 1.05 },
      { x: bx, y: 0.270, z: lj.ankle[2] + 0.002, rx: 0.071, rz: 0.077, shade: 1.12 }, // padded cuff lip!
    ];
    boots.add(buildOrganicLoft(shaftRings, 30, { capBottom: true, capTop: true }), COL_BOOTS, {}, wBoot);

    // Padded plum top cuff collar ring
    boots.add(buildOrganicLoft([
      { x: bx, y: 0.252, z: lj.ankle[2] + 0.002, rx: 0.072, rz: 0.078, shade: 0.90 },
      { x: bx, y: 0.265, z: lj.ankle[2] + 0.002, rx: 0.075, rz: 0.081, shade: 1.06 },
      { x: bx, y: 0.278, z: lj.ankle[2] + 0.002, rx: 0.072, rz: 0.078, shade: 0.96 },
    ], 30, { capBottom: true, capTop: true }), COL_PLUM, {}, wBoot);

    // Metallic heel counter guard
    const [hcX, hcY, hcZ] = toBootWorld(0, 0.074, -0.074);
    boots.add(buildOrganicLoft([
      { x: hcX, y: hcY - 0.022, z: hcZ, rx: 0.036, rz: 0.012, shade: 0.90 },
      { x: hcX, y: hcY + 0.022, z: hcZ, rx: 0.030, rz: 0.010, shade: 1.12 },
    ], 14, { baseAxis: bootAxis }), COL_CHROME, {}, wBoot);

    // Dual contoured biker straps with real rounded-arch chrome buckle frames & front speed-hook lacing!
    for (const sy of [0.156, 0.218]) {
      const sRx = sy > 0.2 ? 0.067 : 0.063;
      const sRz = sy > 0.2 ? 0.074 : 0.070;
      boots.add(buildOrganicLoft([
        { x: bx, y: sy - 0.011, z: lj.ankle[2] + 0.002, rx: sRx, rz: sRz, shade: 0.92 },
        { x: bx, y: sy + 0.011, z: lj.ankle[2] + 0.002, rx: sRx + 0.001, rz: sRz + 0.001, shade: 1.08 },
      ], 30, { capBottom: true, capTop: true }), COL_PLUM, {}, wBoot);

      // Curved beveled 3D outer chrome buckle frame (top/bottom/left/right bars + center pin!)
      const bkX = bx + side * (sRx + 0.004);
      const bkZ = lj.ankle[2] + 0.008;
      const wShaft = wRigid('Shin.' + s);
      boots.add(buildOrganicLoft([
        { x: bkX, y: sy - 0.014, z: bkZ - 0.010, rx: 0.0045, rz: 0.004 },
        { x: bkX, y: sy + 0.014, z: bkZ - 0.010, rx: 0.0045, rz: 0.004 },
      ], 8), COL_CHROME, {}, wShaft);
      boots.add(buildOrganicLoft([
        { x: bkX, y: sy - 0.014, z: bkZ + 0.010, rx: 0.0045, rz: 0.004 },
        { x: bkX, y: sy + 0.014, z: bkZ + 0.010, rx: 0.0045, rz: 0.004 },
      ], 8), COL_CHROME, {}, wShaft);
      boots.add(buildOrganicLoft([
        { x: bkX, y: sy - 0.014, z: bkZ - 0.011, rx: 0.0045, rz: 0.004 },
        { x: bkX, y: sy - 0.014, z: bkZ + 0.011, rx: 0.0045, rz: 0.004 },
      ], 8), COL_CHROME, {}, wShaft);
      boots.add(buildOrganicLoft([
        { x: bkX, y: sy + 0.014, z: bkZ - 0.011, rx: 0.0045, rz: 0.004 },
        { x: bkX, y: sy + 0.014, z: bkZ + 0.011, rx: 0.0045, rz: 0.004 },
      ], 8), COL_CHROME, {}, wShaft);
      boots.add(new CylinderGeometry(0.0028, 0.0028, 0.024, 8), COL_CHROME, {
        pos: [bkX + side * 0.002, sy, bkZ],
        rot: [Math.PI * 0.5, 0, 0],
      }, wShaft);
    }

    // Subtle front vamp speed-hook lacing studs above the ankle flex ridge (rigid metal hardware!)
    const wShaft = wRigid('Shin.' + s);
    for (const ly of [0.146, 0.172, 0.198, 0.224, 0.244]) {
      for (const ls of [-0.016, 0.016]) {
        const [lx, _, lz] = toBootWorld(ls, ly, 0.071);
        boots.add(new CylinderGeometry(0.0038, 0.0038, 0.005, 8), COL_CHROME, {
          pos: [lx, ly, lz],
          rot: [Math.PI * 0.5, footYaw, 0],
        }, wShaft);
      }
    }

    // Plum moto thigh cargo pocket/accent hugging fuller thigh
    pants.add(buildOrganicLoft([
      { x: lj.hip[0] + side * 0.098, y: 0.625, z: 0.008, rx: 0.010, rz: 0.042 },
      { x: lj.hip[0] + side * 0.104, y: 0.675, z: 0.008, rx: 0.012, rz: 0.046 },
      { x: lj.hip[0] + side * 0.106, y: 0.725, z: 0.008, rx: 0.010, rz: 0.042 },
    ], 14), COL_PLUM, {}, wLegPart);
  }

  // La ropa siempre por encima: se empuja hacia fuera donde la piel o el bóxer la atraviesan
  {
    const normalsOf = ({ positions: P, indices: I }) => {
      const N = new Float64Array(P.length);
      for (let t = 0; t < I.length; t += 3) {
        const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
        const n = vCross([P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]]);
        for (const v of [a, b, c]) for (let k = 0; k < 3; k++) N[v + k] += n[k];
      }
      return N;
    };
    const skin = body.data.positions, skinN = normalsOf(body.data), CELL = 0.014, grid = new Map();
    const key = (i, j, k) => (i + 512) * 1048576 + (j + 512) * 1024 + (k + 512);
    for (let v = 0; v < skin.length; v += 3) {
      const id = key(Math.floor(skin[v] / CELL), Math.floor(skin[v + 1] / CELL), Math.floor(skin[v + 2] / CELL));
      if (!grid.has(id)) grid.set(id, []);
      grid.get(id).push(v);
    }
    for (const garment of [longShirt, pants, tee, shorts]) {
      const P = garment.data.positions, N = normalsOf(garment.data);
      for (let v = 0; v < P.length; v += 3) {
        const n = vNorm([N[v], N[v + 1], N[v + 2]]);
        const cell = [0, 1, 2].map((k) => Math.floor(P[v + k] / CELL));
        let push = 0;
        for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
          for (const q of grid.get(key(cell[0] + i, cell[1] + j, cell[2] + k)) || []) {
            const d = [skin[q] - P[v], skin[q + 1] - P[v + 1], skin[q + 2] - P[v + 2]];
            const h = vDot(d, n);
            if (h < -0.002 || h > 0.012 || vLen(vSub(d, vScale(n, h))) > 0.008) continue;
            if (vDot(n, vNorm([skinN[q], skinN[q + 1], skinN[q + 2]])) < 0.5) continue;
            push = Math.max(push, h + 0.0022);
          }
        }
        for (let k = 0; k < 3; k++) P[v + k] += n[k] * push;
      }
    }
  }

  // --- B. TAILORED 3D CONICAL BELT (built AFTER clothing push-out so it hugs the FINAL jeans surface cleanly!) ---
  {
    const beltY = 0.928;
    const beltHalfH = 0.0155; // y = 0.9125 .. 0.9435 (cleanly BELOW the ~0.953 jeans waistband hem!)
    const bZOff = -0.001;
    const pPos = pants.data.positions;
    const pIdx = pants.data.indices;
    const pSI = pants.data.skinIdx;
    const pSW = pants.data.skinWt;

    const beltSamples = [];
    for (let i = 0; i < pPos.length / 3; i++) {
      const px = pPos[i * 3], py = pPos[i * 3 + 1], pz = pPos[i * 3 + 2];
      if (py < beltY - 0.028 || py > beltY + 0.028) continue;
      beltSamples.push({ x: px, y: py, z: pz, i });
    }

    // Build exact horizontal triangle-slice rings at 7 heights spanning the final pushed-out jeans waistband
    const BINS = 72;
    const sliceYs = [beltY - 0.020, beltY - 0.013, beltY - 0.0065, beltY, beltY + 0.0065, beltY + 0.013, beltY + 0.020];
    const sliceRings = sliceYs.map((yS) => {
      const ring = new Float32Array(BINS);
      for (let t = 0; t < pIdx.length; t += 3) {
        const ia = pIdx[t], ib = pIdx[t + 1], ic = pIdx[t + 2];
        const edges = [[ia, ib], [ib, ic], [ic, ia]];
        for (let e = 0; e < 3; e++) {
          const a = edges[e][0] * 3, b = edges[e][1] * 3;
          const ya = pPos[a + 1], yb = pPos[b + 1];
          if ((ya <= yS && yb >= yS) || (yb <= yS && ya >= yS)) {
            const dy = yb - ya;
            const u = Math.abs(dy) > 1e-6 ? (yS - ya) / dy : 0.5;
            const x = pPos[a] + (pPos[b] - pPos[a]) * u;
            const z = pPos[a + 2] + (pPos[b + 2] - pPos[a + 2]) * u - bZOff;
            const r = Math.hypot(x, z);
            if (r < 0.06) continue;
            const th = Math.atan2(z, x);
            const bi = Math.floor((((th % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2) * BINS) % BINS;
            if (r > ring[bi]) ring[bi] = r;
          }
        }
      }
      for (let b = 0; b < BINS; b++) {
        if (ring[b] > 0.06) continue;
        for (let d = 1; d < 8; d++) {
          const l = ring[(b - d + BINS) % BINS], r = ring[(b + d) % BINS];
          if (l > 0.06 && r > 0.06) { ring[b] = 0.5 * (l + r); break; }
          if (l > 0.06) { ring[b] = l; break; }
          if (r > 0.06) { ring[b] = r; break; }
        }
      }
      // Max-preserving 3-tap smooth + tiny 2.0mm clearance so ZERO triangles clip anywhere around 360°
      const smooth = new Float32Array(BINS);
      for (let b = 0; b < BINS; b++) {
        const avg = (ring[(b - 1 + BINS) % BINS] + ring[b] * 2 + ring[(b + 1) % BINS]) * 0.25;
        smooth[b] = Math.max(ring[b], avg) + 0.0020;
      }
      return smooth;
    });

    // Bilinear (angle, height) contour evaluator hugging the exact conical jeans slope
    const jeansRAt = (th, y) => {
      const yf = clamp((y - sliceYs[0]) / (sliceYs[sliceYs.length - 1] - sliceYs[0]), 0, 1) * (sliceYs.length - 1);
      const r0 = Math.min(sliceYs.length - 1, Math.floor(yf));
      const r1 = Math.min(sliceYs.length - 1, r0 + 1);
      const ty = yf - r0;
      const u = ((((th % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2)) * BINS;
      const i0 = Math.floor(u) % BINS;
      const i1 = (i0 + 1) % BINS;
      const tx = u - Math.floor(u);
      const v0 = lerp(sliceRings[r0][i0], sliceRings[r0][i1], tx);
      const v1 = lerp(sliceRings[r1][i0], sliceRings[r1][i1], tx);
      return lerp(v0, v1, ty);
    };

    // Solve exact front surface Z(x, y) directly on the SAME smooth belt contour (zero jitter, zero diving!)
    const frontZAtXY = (x, y) => {
      let lo = 0.08, hi = Math.PI - 0.08;
      for (let it = 0; it < 16; it++) {
        const mid = 0.5 * (lo + hi);
        const mx = Math.cos(mid) * jeansRAt(mid, y);
        if (mx > x) lo = mid; else hi = mid;
      }
      const th = 0.5 * (lo + hi);
      return bZOff + Math.sin(th) * jeansRAt(th, y);
    };
    frontZAtXY.isFrontZ = true;

    const beltInnerRAt = (th, y) => jeansRAt(th, y) - 0.0006; // inner edge seats snugly into jeans fabric
    const bRx = 0.5 * (jeansRAt(0, beltY) + jeansRAt(Math.PI, beltY));
    const bRz = 0.5 * (jeansRAt(Math.PI * 0.5, beltY) + jeansRAt(-Math.PI * 0.5, beltY));
    const bFrontZ = frontZAtXY(0, beltY);

    // Copy nearest jeans waistband vertex weights so the belt moves seamlessly with the jeans during poses
    const boneNameList = [];
    for (const [bn, bi] of boneIndexMap.entries()) boneNameList[bi] = bn;
    const wBelt = (x, y, z) => {
      if (!beltSamples.length) return wRigid('Hips')(x, y, z);
      let bestD = Infinity, bestI = -1;
      for (let k = 0; k < beltSamples.length; k++) {
        const s = beltSamples[k];
        const d = (s.x - x) ** 2 + (s.y - y) ** 2 + (s.z - z) ** 2;
        if (d < bestD) { bestD = d; bestI = s.i; }
      }
      if (bestI < 0) return wRigid('Hips')(x, y, z);
      const out = [];
      for (let k = 0; k < 4; k++) {
        const w = pSW[bestI * 4 + k];
        if (w > 1e-4) {
          const bn = boneNameList[pSI[bestI * 4 + k]];
          if (bn) out.push([bn, w]);
        }
      }
      return out.length ? out : wRigid('Hips')(x, y, z);
    };

    // Sleek 7.5 mm leather strap hugging the final tapered jeans waistband seamlessly around 360°
    pants.add(buildBeltStrapGeo(beltY, bRx, bRz, bZOff, beltHalfH, 0.0075, 72, beltInnerRAt), COL_PLUM, {}, wBelt);
    // Chrome buckle frame hugging the exact smooth front contour (subdivided bars, stays strictly inside hem!)
    pants.add(buildBeltBuckleFrameGeo(beltY, bRx, bRz, bZOff, 0.031, 0.0155, 0.0038, 32, 12, frontZAtXY, 0.0102), COL_CHROME, {}, wBelt);
    // Inner leather buckle tab seated cleanly behind the chrome frame
    pants.add(buildOrganicLoft([
      { x: 0, y: beltY - 0.010, z: frontZAtXY(0, beltY - 0.010) + 0.0068, rx: 0.017, rz: 0.0032, shade: 0.92 },
      { x: 0, y: beltY + 0.010, z: frontZAtXY(0, beltY + 0.010) + 0.0068, rx: 0.017, rz: 0.0032, shade: 1.04 },
    ], 14, { capBottom: true, capTop: true }), COL_PLUM, {}, wBelt);
    // Chrome prong/pin centered cleanly in front of the leather tab
    pants.add(new CylinderGeometry(0.0028, 0.0028, 0.018, 10), COL_CHROME, {
      pos: [0, beltY, bFrontZ + 0.0124],
    }, wBelt);
    // 3 chrome eyelets seated cleanly on the outer face of the leather strap
    for (const eAngle of [Math.PI * 0.5 + 0.34, Math.PI * 0.5 + 0.48, Math.PI * 0.5 + 0.62]) {
      const er = jeansRAt(eAngle, beltY) + 0.0078;
      const ex = Math.cos(eAngle) * er;
      const ez = bZOff + Math.sin(eAngle) * er;
      pants.add(new CylinderGeometry(0.0038, 0.0038, 0.0034, 10), COL_CHROME, {
        pos: [ex, beltY, ez],
        rot: [Math.PI * 0.5, 0, eAngle - Math.PI * 0.5],
      }, wBelt);
    }
    // 5 slim tailored belt keeper loops spanning flush inside the jeans waistband (strictly < hem!)
    for (const lAngle of [Math.PI * 0.5 - 0.42, Math.PI * 0.5 + 0.42, 0.02, Math.PI - 0.02, -Math.PI * 0.5]) {
      pants.add(buildBeltKeeperLoopGeo(beltY, bRx, bRz, bZOff, lAngle, 0.0165, 0.0072, 0.0092, jeansRAt), COL_PLUM, {}, wBelt);
    }
  }

  matUnifiedBody.normalMap = createMadeNormalTexture(doc, 'Normal · Tela y piel', 256, 2048, bodyFabricHeight);
  const bodyUv = (x, y, z) => {
    const isHand = Math.abs(x) > 0.44 && y < 1.08;
    return [(x + 0.9 * z) / 0.5, ((isHand ? y + 1.6 : y) + 0) / 4];
  };
  const wardrobe = [longShirt, pants, tee, shorts, boots, slippers].map((g, i) => {
    g.remapBones(wardrobeRigs[i]);
    const m = g.buildSkinned(skeleton, matUnifiedBody, bodyUv);
    m.visible = i < 2 || g === boots; // playera corta, short y pantuflas empiezan guardados
    return m;
  });
  const unifiedBody = body.buildSkinned(skeleton, matSkin, (x, y, z) => [(x + 0.9 * z) / 0.08, (y + 0.35 * z) / 0.08]);
  root.add(unifiedBody);
  wardrobe.forEach((m) => root.add(m));

  // =========================================================================
  // 5B. REMOVABLE "Chamarra Made3D" (toggle eye icon in Outliner to remove!)
  // =========================================================================
  const matJacket = new StandardMaterial({
    name: 'Made · Chamarra Biker',
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.42,
    metalness: 0.08,
    shininess: 30,
    transparent: false,
    opacity: 1,
    depthWrite: true,
    side: 'front',
  });

  const jacketGeo = buildDrapeJacketGeo(0.014, 56, 32);
  const unified = buildUnifiedJacket(armJoints, evalBodySDF, 0.014);
  const armData = [-1, 1].map((side) => {
    const aj = armJoints[side < 0 ? 'L' : 'R'];
    const uDir = vNorm(vSub(aj.elbow, aj.shoulder));
    const uLen = vLen(vSub(aj.elbow, aj.shoulder));
    const fDir = vNorm(vSub(aj.wrist, aj.elbow));
    const fLen = vLen(vSub(aj.wrist, aj.elbow));
    const wArm = makeArmPartWeightFn(side < 0 ? 'L' : 'R');
          const sleeveColor = (x, y, z, base, sh) => {
        let col = mulRgb(base, sh);
        const sUp = vDot(vSub([x, y, z], aj.shoulder), uDir);
        const sFore = vDot(vSub([x, y, z], aj.elbow), fDir);
        // Pearl white biker stripe running cleanly down shoulder & upper sleeve outer face
        if (sUp > -0.02 && sUp < uLen * 0.92) {
          const perpZ = Math.abs(z - aj.shoulder[2]);
          const radial = vSub([x, y, z], vAdd(aj.shoulder, vScale(uDir, sUp)));
          const outMask = smoothstep(0.015, 0.055, radial[0] * side + radial[1] * 0.6);
          const latStripe = smoothstep(0.020, 0.009, perpZ) * outMask;
          col = mixRgb(col, rgbPearl, latStripe * 0.92);
        }
        // Dark plum armored elbow patch
        const elbowDist = Math.hypot(x - aj.elbow[0], y - aj.elbow[1]);
        if (z < -0.022 && elbowDist < 0.062) {
          col = mixRgb(col, rgbPlum, smoothstep(0.062, 0.038, elbowDist));
        }
        // Crisp tailored plum cuff band + dark stitch seam + pebble leather grain!
        const grain = 0.024 * Math.sin((sUp + sFore) * 240 + z * 190);
        col = mulRgb(col, clamp(1.0 + grain, 0.88, 1.12));
        const dFromWrist = fLen - sFore;
        if (dFromWrist < 0.060) {
          const seam = 1.0 - 0.30 * gauss(dFromWrist, 0.052, 0.003);
          const lipHi = 1.0 + 0.12 * gauss(dFromWrist, 0.026, 0.004);
          col = mulRgb(col, seam * lipHi);
          col = mixRgb(col, rgbPlum, smoothstep(0.050, 0.034, dFromWrist) * 0.94);
        }
        return col;
      };
    return { wArm, sleeveColor };
  });
  const uStart = jacket.getVertexCount();
  jacket.add(unified.geo, COL_JACKET, {
    colorFn: (x, y, z, base, fs) => {
      const grain = 1 + 0.026 * Math.sin(y * 230 + x * 190) * Math.cos(z * 210 - y * 170);
      if (unified.isSleeve(x, y, z)) return armData[x < 0 ? 0 : 1].sleeveColor(x, y, z, base, 0.98 * grain * fs);
      return mulRgb(base, clamp((0.90 + 0.12 * smoothstep(0.955, 1.33, y)) * grain * fs, 0.6, 1.15));
    },
  }, (x, y, z) => (unified.isSleeve(x, y, z) ? armData[x < 0 ? 0 : 1].wArm(x, y, z) : wJacket(x, y, z)));
  jacket.smoothRange(uStart, jacket.getVertexCount(), boneNames, 6, 0.40);

  jacket.add(buildMandarinCollarGeo(0.015, 40), COL_PLUM, {}, wRigid('Chest'));

  for (const side of [-1, 1]) {
    const s = side < 0 ? 'L' : 'R';
    const aj = armJoints[s];
    const hf = handBoneFrames[s];
    const wArmPart = makeArmPartWeightFn(s);

    // Conformed high-density front facing, pearl racing stripe & zipper welded snugly onto exact jacket curve!
    const gapSamples = [], stripeSamples = [], zipSamples = [];
    const nFront = 24;
    for (let i = 0; i <= nFront; i++) {
      const v = i / nFront;
      const gap = evalJacketGap(v);
      const edgeTheta = Math.PI * 0.5 + side * gap;
      const yBase = lerp(0.955 + 0.004, 1.482 - 0.004, v);
      const yEdge = yBase - evalJacketBackCurve(edgeTheta, v);
      const yStripe = yBase - evalJacketBackCurve(edgeTheta + side * 0.18, v);
      gapSamples.push({ y: yEdge, theta: edgeTheta, hw: 0.078 });
      stripeSamples.push({ y: yStripe, theta: edgeTheta + side * 0.18, hw: 0.050 });
      zipSamples.push({ y: yEdge, theta: edgeTheta - side * 0.014, hw: 0.020 });
    }
    jacket.add(unified.follow(buildJacketRibbonGeo(gapSamples.slice(0, nFront - 1), { offsetOut: 0.017, thickness: 0.010 }), 0.003), COL_PLUM, {}, wJacket);
    jacket.add(unified.follow(buildJacketRibbonGeo(stripeSamples.slice(3, nFront - 4), { offsetOut: 0.020, thickness: 0.006 }), 0.004), COL_PEARL, {}, wJacket);
    jacket.add(unified.follow(buildJacketRibbonGeo(zipSamples.slice(0, nFront - 2), { offsetOut: 0.023, thickness: 0.006 }), 0.006), COL_CHROME, {}, wJacket);

    if (side < 0) {
      const vZip = 0.78;
      const thZip = Math.PI * 0.5 - evalJacketGap(vZip) + 0.014;
      const yZip = lerp(0.955 + 0.004, 1.482 - 0.004, vZip) - evalJacketBackCurve(thZip - 0.014, vZip);
      const zp = evalJacketDrapePoint(yZip, thZip, 0.018);
      jacket.add(new BoxGeometry(0.009, 0.018, 0.005), COL_CHROME, { pos: [zp.x, zp.y, zp.z], rot: [0.08, -0.22, 0] }, wJacket);
    }

    const backSamples = [];
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      const th = -Math.PI * 0.5 + side * lerp(0.04, 0.72, t);
      const yRaw = lerp(1.275, 1.375, t);
      const vEst = clamp01((yRaw - 0.955) / (1.482 - 0.955));
      backSamples.push({ y: yRaw - evalJacketBackCurve(th, vEst), theta: th, hw: 0.046 });
    }
    jacket.add(unified.follow(buildJacketRibbonGeo(backSamples, { offsetOut: 0.022, thickness: 0.006 }), 0.004), COL_PEARL, {}, wJacket);

    // FULL shoulder-coverage sculpted jacket sleeve (aligned to ~40° A-pose arm axis & tapered slender wrist!)
    const uDir = vNorm(vSub(aj.elbow, aj.shoulder));
    const uLen = vLen(vSub(aj.elbow, aj.shoulder));
    const fDir = vNorm(vSub(aj.wrist, aj.elbow));
    const fLen = vLen(vSub(aj.wrist, aj.elbow));


    // Chrome wrist cuff zip + tiny cuff snap stud snugly hugging the outer tapered sleeve cuff
    const fLat = vNorm(vCross([0, 0, 1], fDir));
    const zipA = vAdd(lerpP(aj.elbow, aj.wrist, 0.72), vAdd(vScale(fLat, side * 0.041), [0, 0, 0.009]));
    const zipB = vAdd(lerpP(aj.elbow, aj.wrist, 0.88), vAdd(vScale(fLat, side * 0.035), [0, 0, 0.008]));
    jacket.add(buildOrganicLoft([
      { ...vecToObj(zipA), rx: 0.0038, rz: 0.0046 },
      { ...vecToObj(zipB), rx: 0.0038, rz: 0.0046 },
    ], 8), COL_CHROME, {}, wArmPart);
    const cuffSnap = vAdd(lerpP(aj.elbow, aj.wrist, 0.86), vAdd(vScale(fLat, side * 0.038), [0, 0, -0.012]));
    jacket.add(new CylinderGeometry(0.0048, 0.0048, 0.0038, 10), COL_CHROME, {
      pos: cuffSnap,
      rot: [0, 0, side * Math.PI * 0.5],
    }, wArmPart);

  }

  matJacket.normalMap = createMadeNormalTexture(doc, 'Normal · Cuero chamarra', 256, 256, (x, y) => leatherHeight(x, y, 256, 24, 0.6));
  jacket.remapBones(jacketMap);
  const jacketMesh = jacket.buildSkinned(skeleton, matJacket, (x, y, z) => [(x + 0.9 * z) / 0.14, (y + 0.35 * z) / 0.14]);
  root.add(jacketMesh);

  // =========================================================================
  // 5C. REMOVABLE "Guantes Made3D" (toggle eye icon in Outliner to reveal bare pink hands!)
  // =========================================================================
  const matGloves = new StandardMaterial({
    name: 'Made · Guantes Biker',
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.46,
    metalness: 0.08,
    shininess: 28,
    transparent: false,
    opacity: 1,
    depthWrite: true,
    side: 'front',
  });

  for (const side of [-1, 1]) {
    const s = side < 0 ? 'L' : 'R';
    const hf = handBoneFrames[s];
    const gStart = gloves.getVertexCount();
    const gloveGeo = buildRemovableGloveGeo(s, side);
    gloves.add(gloveGeo, COL_GLOVES, {
      matrix: hf.gloveMatrix,
      colorFn: (_wx, _wy, _wz, base, _sh, lx, ly, lz) => {
        // Plum tailored wrist strap band
        if (ly > 0.011 && ly < 0.025) {
          const band = smoothstep(0.011, 0.015, ly) * smoothstep(0.025, 0.021, ly);
          return mixRgb(base, rgbPlum, band * 0.96);
        }
        // Subtle cuff hem trim
        if (ly > 0.036) {
          return mixRgb(base, rgbPlum, smoothstep(0.036, 0.043, ly) * 0.72);
        }
        // Rose-pink armored knuckle guard seated squarely on back of metacarpals (stays flush in a fist!)
        const backDist = Math.abs(lx - side * 0.017);
        if (backDist < 0.014 && Math.abs(ly + 0.056) < 0.011 && Math.abs(lz + 0.004) < 0.032) {
          const kMask = smoothstep(0.014, 0.005, backDist) * smoothstep(0.011, 0.005, Math.abs(ly + 0.056));
          return mixRgb(base, rgbJacket, kMask * 0.94);
        }
        const crease = 0.068 * Math.sin(ly * 220) * smoothstep(-0.16, -0.02, ly);
        const palmAO = side * lx < -0.01 ? -0.10 : 0.06;
        return mulRgb(base, clamp(0.98 + palmAO + crease, 0.72, 1.18));
      },
    }, makeHandWeightFn(s));

    // Tiny chrome snap button flush on back of sleek glove wrist strap
    const snapPos = vAdd(
      hf.wrist,
      vAdd(vScale(hf.hUp, 0.016), vScale(hf.hRight, side * 0.0245))
    );
    gloves.add(new CylinderGeometry(0.0052, 0.0052, 0.004, 10), COL_CHROME, {
      pos: snapPos,
      rot: [0, 0, side * Math.PI * 0.5],
    }, wRigid('Hand.' + s));

    gloves.smoothRange(gStart, gloves.getVertexCount(), boneNames, 2, 0.4);

    // dedos del guante: dentro de la misma malla, pero sin soldarse entre sí
    for (const f of hf.fingers) {
      if (f.key === 'Thumb') continue;
      gloves.add(buildFingerGeo(f, 0.0009), COL_GLOVES, { matrix: hf.gloveMatrix }, makeHandWeightFn(s, f.key));
    }
  }

  matGloves.normalMap = createMadeNormalTexture(doc, 'Normal · Cuero guantes', 256, 256, (x, y) => leatherHeight(x, y, 256, 32, 0.8));
  gloves.remapBones(gloveMap);
  const glovesMesh = gloves.buildSkinned(skeleton, matGloves, (x, y, z) => [(x + 0.9 * z) / 0.07, (y + 0.35 * z) / 0.07], 0.0005);
  root.add(glovesMesh);

  // =========================================================================
  // 6. CLEAN FLOATING BLACK LOGO CUBE HEAD (0.22 m, 50° Y, NO CORNER CUBES!)
  // =========================================================================
  const headGroup = new Object3D();
  headGroup.name = 'Cabeza Cubo Made3D';
  // Rotate the cube head object itself (50° Y) while keeping the Head bone strictly neutral!
  headGroup.rotation.set(0, MADE_HEAD_YAW_RAD, 0);
  headBone.add(headGroup);

  const headCube = new Mesh(new BoxGeometry(MADE_HEAD_SIZE, MADE_HEAD_SIZE, MADE_HEAD_SIZE), matCubeLogo);
  headCube.name = 'Cubo Logo Made3D';
  headCube.castShadow = true;
  headCube.receiveShadow = true;
  headGroup.add(headCube);

  // =========================================================================
  // 7. KAWASAKI NINJA ZX-10R, STUDIO BASE & RIM LIGHTS
  // =========================================================================
  const kawasaki = buildKawasakiNinja({ doc, name: 'Kawasaki Ninja ZX-10R', leanDeg: -6 });
  kawasaki.root.position.set(0.98, 0, -0.32);
  kawasaki.root.rotation.y = -0.58;
  scene.add(kawasaki.root);
  userObjects.push(kawasaki.root);

  const pedestal = new Mesh(new CylinderGeometry(1.75, 1.82, 0.05, 56), matPedestal);
  pedestal.name = 'Base Exhibición';
  pedestal.position.set(0.48, -0.025, -0.14);
  pedestal.castShadow = false;
  pedestal.receiveShadow = true;
  scene.add(pedestal);
  userObjects.push(pedestal);

  const rimLight = new PointLight(0xdbeafe, 4.4, 9.5, 2);
  rimLight.name = 'Luz Contorno';
  rimLight.position.set(1.75, 2.05, -1.55);
  scene.add(rimLight);
  userObjects.push(rimLight);

  const bikeKeyLight = new PointLight(0xeef6ff, 3.8, 9.0, 2);
  bikeKeyLight.name = 'Luz Brillo Kawasaki';
  bikeKeyLight.position.set(2.45, 1.85, 1.55);
  scene.add(bikeKeyLight);
  userObjects.push(bikeKeyLight);

  const idleClip = new AnimationClip('Made Idle', 3.6);
  const restHX = headBone.position.x, restHY = headBone.position.y, restHZ = headBone.position.z;
  headBone.position.set(restHX, restHY, restHZ);
  headBone.rotation.set(0, 0, 0);
  idleClip.setObjectKeyframe(headBone, 0.0, ['position', 'rotation']);

  headBone.position.set(restHX, restHY + 0.032, restHZ);
  headBone.rotation.set(0.024, 0.08, 0.012);
  idleClip.setObjectKeyframe(headBone, 1.8, ['position', 'rotation']);

  headBone.position.set(restHX, restHY, restHZ);
  headBone.rotation.set(0, 0, 0);
  idleClip.setObjectKeyframe(headBone, 3.6, ['position', 'rotation']);

  const takeOffClips = [buildUndressClip(root, bones), ...(kawasaki.clips || [])];

  return {
    clip: idleClip,
    extraClips: takeOffClips,
    owner: root,
    skeletonBound: true,
    boneCount: bones.length,
    lighting: {
      fogColorHex: '#141319',
      fogEnabled: true,
      fogFar: 34,
      neutralMode: false,
      orbitLight: false,
      ambientLight: { intensity: 0.56 },
      dirLight: null,
      pointLight: null,
    },
    counts: {
      objectCounter: userObjects.length,
      folderCounter: 0,
      cameraCounter: 0,
      lightCounter: 2,
    },
  };
}
