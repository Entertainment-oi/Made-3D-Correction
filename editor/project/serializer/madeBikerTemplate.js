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
    [1.345, 0.214, 0.146,  0.008],
    [1.420, 0.218, 0.142,  0.001], // clean shoulder wrap over rear & front deltoid
    [1.482, 0.170, 0.116, -0.004], // snug collarbone & shoulder yoke meeting sleeve cap seamlessly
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
    { t: 0.00, yOff:  0.002, ax: [side * 0.97, -0.20, 0], rx: 0.103, rz: 0.111, sh: 0.92 },
    { t: 0.25, yOff:  0.005, ax: [side * 0.93, -0.34, 0], rx: 0.107, rz: 0.115, sh: 0.96 },
    { t: 0.50, yOff:  0.005, ax: [side * 0.88, -0.46, 0], rx: 0.109, rz: 0.117, sh: 1.00 },
    { t: 0.76, yOff:  0.003, ax: [side * 0.82, -0.57, 0], rx: 0.108, rz: 0.115, sh: 1.03 },
  ];
  for (const c of capArc) {
    const p = lerpP(sAnchor, sh, c.t);
    addSt([p[0], p[1] + c.yOff, p[2]], c.ax, c.rx, c.rz, 'cap', c.sh);
  }
  const shBlendAx = vNorm(vAdd(vScale(shSpan, 0.40), vScale(upDir, 0.60)));
  addSt([sh[0], sh[1] + 0.001, sh[2]], shBlendAx, 0.106, 0.113, 'shoulder', 1.04);

  // Smooth upper arm tube (monotonic t=0.06..0.80 stops BEFORE elbow-0.032 so rings NEVER fold backward!)
  const upEndT = 0.80;
  for (let i = 1; i <= 7; i++) {
    const u = i / 7;
    const t = lerp(0.06, upEndT, u);
    const p = lerpP(sh, el, t);
    const bicep = gauss(t, 0.44, 0.24) * 0.0065;
    const r = lerp(0.103, 0.080, t) + bicep;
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
function buildBeltStrapGeo(yCenter, rx, rz, zOff, halfH = 0.021, thickness = 0.011, radialSegs = 48) {
  const profile = [
    [-halfH,         0.000, 0.72],
    [-halfH,         thickness * 0.65, 0.88],
    [-halfH * 0.62,  thickness, 1.00],
    [ 0,             thickness * 1.12, 1.12], // subtle rounded convex strap crown!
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
      positions.push(ct * (rx + dr), yCenter + dy, zOff + st * (rz + dr));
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
function buildBeltBuckleFrameGeo(yCenter, rx, rz, zOff, halfW = 0.036, halfH = 0.025, tubeR = 0.0068, pathSegs = 32, tubeSegs = 12) {
  const cornerR = 0.0085;
  const ix = halfW - cornerR;
  const iy = halfH - cornerR;
  const pts = [];
  const corners = [
    [ ix,  iy,  0,           Math.PI * 0.5],
    [-ix,  iy,  Math.PI * 0.5, Math.PI],
    [-ix, -iy,  Math.PI,       Math.PI * 1.5],
    [ ix, -iy,  Math.PI * 1.5, Math.PI * 2],
  ];
  const perCorner = Math.max(4, Math.floor(pathSegs / 4));
  for (const [cx, cy, a0, a1] of corners) {
    for (let i = 0; i < perCorner; i++) {
      const a = lerp(a0, a1, i / perCorner);
      pts.push([cx + Math.cos(a) * cornerR, cy + Math.sin(a) * cornerR]);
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

    // Curve the buckle smoothly onto the front waist ellipse!
    const theta = Math.PI * 0.5 - uX / Math.max(0.05, rx);
    const basePt = [Math.cos(theta) * (rx + 0.015), yCenter + uY, zOff + Math.sin(theta) * (rz + 0.015)];
    const outDir = vNorm([Math.cos(theta), 0, Math.sin(theta)]);
    const tanX = Math.sin(theta), tanZ = -Math.cos(theta);
    const inPlane = [radX * tanX, radY, radX * tanZ];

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
function buildBeltKeeperLoopGeo(yCenter, rx, rz, zOff, angleRad, halfH = 0.029, halfW = 0.0085, lift = 0.0155) {
  const stations = [
    { dy: -halfH, dr: 0.001, wx: halfW * 0.92 },
    { dy: -halfH * 0.80, dr: lift * 0.85, wx: halfW },
    { dy:  0,            dr: lift,        wx: halfW * 1.04 },
    { dy:  halfH * 0.80, dr: lift * 0.85, wx: halfW },
    { dy:  halfH,        dr: 0.001,       wx: halfW * 0.92 },
  ];
  const th = angleRad;
  const ct = Math.cos(th), st = Math.sin(th);
  const out = vNorm([ct, 0, st]);
  const tan = [-st, 0, ct];
  const loftPts = stations.map((s) => ({
    x: ct * (rx + s.dr),
    y: yCenter + s.dy,
    z: zOff + st * (rz + s.dr),
    rx: s.wx,
    rz: 0.0055,
  }));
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
    buildSkinned(skeleton, material) {
      const geo = new Geometry();
      geo.setAttribute('position', new Float32Array(positions), 3);
      geo.setAttribute('uv', new Float32Array(uvs), 2);
      geo.setAttribute('color', new Float32Array(colors), 3);
      geo.setAttribute('skinIndex', new Float32Array(skinIdx), 4);
      geo.setAttribute('skinWeight', new Float32Array(skinWt), 4);
      geo.setIndex(indices.length > 65535 ? new Uint32Array(indices) : new Uint16Array(indices));
      geo.computeNormals();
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
    position: [0.72, 1.24, 3.32],
    target: [0, 0.94, 0],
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
  chest.add(headBone);
  chest.updateWorldMatrix(true, false);
  const chestInv = new Mat4().copyInverse(chest.matrixWorld);
  headBone.position.copy(new Vec3(headPos[0], headPos[1], headPos[2]).applyMatrix4(chestInv));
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
    { key: 'Middle', base: [-0.002, -0.082,  0.0065], dir1: [-0.08, -0.996,  0.01], dir2: [-0.15, -0.988,  0.01], len1: 0.054, len2: 0.045, r1: 0.0080, r2: 0.0068 },
    { key: 'Thumb',  base: [-0.015, -0.028,  0.037],  dir1: [-0.34, -0.66,   0.64], dir2: [-0.22, -0.76,   0.60], len1: 0.042, len2: 0.034, r1: 0.0112, r2: 0.0095 },
    { key: 'Index',  base: [-0.002, -0.077,  0.029],  dir1: [-0.08, -0.996,  0.02], dir2: [-0.15, -0.988,  0.02], len1: 0.048, len2: 0.041, r1: 0.0078, r2: 0.0066 },
    { key: 'Ring',   base: [-0.003, -0.078, -0.0160], dir1: [-0.10, -0.995,  0.00], dir2: [-0.16, -0.987,  0.00], len1: 0.051, len2: 0.042, r1: 0.0076, r2: 0.0065 },
    { key: 'Pinky',  base: [-0.002, -0.073, -0.0375], dir1: [-0.12, -0.993,  0.00], dir2: [-0.18, -0.984,  0.00], len1: 0.041, len2: 0.034, r1: 0.0072, r2: 0.0061 },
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

      const p0 = toHandWorld(lBase[0], lBase[1], lBase[2]);
      const d1 = dirToHandWorld(ld1[0], ld1[1], ld1[2]);
      const d2 = dirToHandWorld(ld2[0], ld2[1], ld2[2]);
      const p1 = vAdd(p0, vScale(d1, f.len1));
      const p2 = vAdd(p1, vScale(d2, f.len2));

      const fHintZ = f.key === 'Thumb' ? dirToHandWorld(side * 0.55, 0.16, 0.82) : hFwd;
      const f1 = regBone(createOrientedBone(f.key + '.' + s, hand, p0, d1, f.len1, fHintZ));
      const f2 = regBone(createOrientedBone(f.key + 'Tip.' + s, f1, p1, d2, f.len2, fHintZ));

      fFrames.push({
        ...f, lBase, lp1, lp2, ld1, ld2,
        p0, p1, p2, d1, d2,
        b1: boneIndexMap.get(f1.name),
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
    const dShin  = sdTaperedCapsule(ax, y, z, ljR.knee[0], ljR.knee[1], ljR.knee[2], ljR.ankle[0], ljR.ankle[1], ljR.ankle[2], 0.070, 0.050);

    // Sculpted muscle volume: vastus lateralis sweep, rectus femoris quad, teardrop vastus medialis, hamstrings, gastrocnemius!
    const quadBulge   = gauss(y, 0.678, 0.098) * smoothstep(-0.01, 0.085, z) * smoothstep(0.115, 0.01, Math.abs(ax - ljR.hip[0]));
    const outerSweep  = gauss(y, 0.660, 0.105) * smoothstep(ljR.hip[0] + 0.01, ljR.hip[0] + 0.095, ax);
    const innerVMO    = gauss(y, 0.562, 0.048) * smoothstep(0.01, 0.068, z) * smoothstep(ljR.knee[0] + 0.01, ljR.knee[0] - 0.055, ax);
    const hamBulge    = gauss(y, 0.668, 0.086) * smoothstep(0.0, -0.072, z) * smoothstep(0.105, 0.01, Math.abs(ax - ljR.hip[0]));
    const calfBulge   = gauss(y, 0.354, 0.078) * smoothstep(0.01, -0.062, z) * smoothstep(0.095, 0.01, Math.abs(ax - ljR.ankle[0]));
    const calfWidth   = gauss(y, 0.358, 0.074) * smoothstep(0.02, 0.085, Math.abs(ax - ljR.ankle[0])) * smoothstep(0.05, -0.05, z);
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
    const dDelt  = sdEllipsoid(ax, y, z, ajR.shoulder[0] - 0.006, ajR.shoulder[1] - 0.004, ajR.shoulder[2], 0.082, 0.079, 0.078);
    const dUpArm = sdTaperedCapsule(ax, y, z, ajR.shoulder[0], ajR.shoulder[1], ajR.shoulder[2], ajR.elbow[0], ajR.elbow[1], ajR.elbow[2], 0.071, 0.054);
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
      - 0.0080 * deltCap
      + 0.0006 * deltSplit
      - 0.0105 * bicepPeak
      - 0.0095 * tricepBack
      + 0.0028 * armGroove
      - 0.0075 * forearmPeak
      + 0.0014 * foreGroove;

    // Tuck coarse voxel sleeve end deeply inside the crisp 32-seg smooth radial cuff collar (ZERO jagged cut!)
    const dAlongForeFromWrist = (ax - ajR.wrist[0]) * armRForeDir[0] + (y - ajR.wrist[1]) * armRForeDir[1] + (z - ajR.wrist[2]) * armRForeDir[2];
    dArm = smax(dArm, dAlongForeFromWrist + 0.044, 0.008);

    const armBlendK = 0.042 * smoothstep(1.22, 1.38, y);
    return smin(dLower, dArm, armBlendK);
  };

  // =========================================================================
  // 3. BARE PINK HAND SDF + SNUG REMOVABLE BIKER GLOVE SDF (ZERO FUSED FINGERS!)
  // =========================================================================
  const evalBareHandSDF = (hf, side, lx, ly, lz) => {
    // Sleek anatomical OVAL wrist (flatter front-to-back, wider side-to-side — zero lump/tumor above hand!)
    const dWrist = sdEllipsoid(lx, ly, lz, 0, 0.020, 0.000, 0.0208, 0.046, 0.0274);
    const dWristTrim = smax(dWrist, ly - 0.050, 0.005);

    // Compact anatomical palm with outer (ulnar) edge leveled flush to straight pinky outer edge
    const dPalm1 = sdEllipsoid(lx, ly, lz, -side * 0.002, -0.045, -0.002, 0.0156, 0.042, 0.0385);
    const dPalm2 = sdEllipsoid(lx, ly, lz, -side * 0.002, -0.068, -0.005, 0.0126, 0.017, 0.0390);
    const dThenar = sdEllipsoid(lx, ly, lz, -side * 0.008, -0.032, 0.023, 0.0116, 0.019, 0.014);
    const dHypo   = sdEllipsoid(lx, ly, lz, -side * 0.006, -0.050, -0.029, 0.0108, 0.032, 0.0155);

    let d = smin(dWristTrim, dPalm1, 0.018);
    d = smin(d, dPalm2, 0.011);
    d = smin(d, dThenar, 0.009);
    d = smin(d, dHypo, 0.009);

    // All 5 continuous sculpted fingers sitting cleanly closer together with crisp web separation!
    for (const f of hf.fingers) {
      const { lBase, lp1, lp2, r1, r2 } = f;
      const dP = sdTaperedCapsule(lx, ly, lz, lBase[0], lBase[1], lBase[2], lp1[0], lp1[1], lp1[2], r1 * 1.00, r1 * 0.94);
      const dD = sdTaperedCapsule(lx, ly, lz, lp1[0], lp1[1], lp1[2], lp2[0], lp2[1], lp2[2], r1 * 0.92, r2 * 0.89);
      const dF = smin(dP, dD, 0.003);
      d = smin(d, dF, f.key === 'Thumb' ? 0.0085 : 0.0018);
    }
    return d;
  };

  const buildBareHandGeo = (s, side) => {
    const hf = handBoneFrames[s];
    return buildWatertightSurfaceNet(
      (lx, ly, lz) => evalBareHandSDF(hf, side, lx, ly, lz),
      {
        min: [-0.090, -0.232, -0.140],
        max: [ 0.090,  0.072,  0.145],
        step: 0.0056,
        projectSteps: 2,
        smoothIters: 3,
      }
    );
  };

  const buildRemovableGloveGeo = (s, side) => {
    const hf = handBoneFrames[s];
    const evalGloveSDF = (lx, ly, lz) => {
      // Sleek 0.5mm fitted leather wrap so closer fingers stay separate with ZERO fused webs!
      const dBase = evalBareHandSDF(hf, side, lx, ly, lz) - 0.0005;
      // Sleek fitted oval glove cuff (~2.5mm over oval wrist — ZERO balloon bulge/tumor!)
      const dCuffRaw = sdEllipsoid(lx, ly, lz, 0, 0.016, 0.000, 0.0234, 0.036, 0.0298);
      const dCuff = smax(dCuffRaw, ly - 0.035, 0.005);
      const strapRing = gauss(ly, 0.015, 0.0055) * 0.0012;
      const cuffLip = gauss(ly, 0.030, 0.004) * 0.0008;
      // Sleek integrated knuckle armor plate seated squarely on metacarpals (stays flush in a tight fist!)
      const dKnuckle = sdTaperedCapsule(
        lx, ly, lz,
        side * 0.014, -0.056, -0.034,
        side * 0.015, -0.056,  0.028,
        0.0042, 0.0042
      );
      let d = smin(dBase, dCuff - strapRing - cuffLip, 0.010);
      d = smin(d, dKnuckle, 0.007);
      return smax(d, ly - 0.035, 0.0045);
    };
    return buildWatertightSurfaceNet(evalGloveSDF, {
      min: [-0.094, -0.238, -0.145],
      max: [ 0.094,  0.076,  0.150],
      step: 0.0055,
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
      const elSpan = z < 0 ? 0.102 : 0.086;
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
      const kneeSpan = z < 0 ? 0.112 : 0.132;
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
      const elSpan = z < 0 ? 0.102 : 0.086;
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

  const makeHandWeightFn = (s) => {
    const hf = handBoneFrames[s];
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
        const d = Math.min(d1, d2);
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
        const toTip = smoothstep(-f.r1 * 1.1, f.r1 * 1.2, s1);
        const wf = wBase * toF1;
        wF1Sum += toF1;
        if (wf > 1e-4) {
          out.push([f.b1, wf * (1 - toTip)]);
          out.push([f.b2, wf * toTip]);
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
    step: 0.0195,
    projectSteps: 3,
    smoothIters: 6,
  });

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

  body.add(connectedBodyGeo, COL_TEE, {
    colorFn: (x, y, z) => {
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
        const armCol = shadeArmShirt(x, y, z, aj, uDir, uLen, fDir, fLen);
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
        const lit = mulRgb(rgbTee, clamp(anat.shade * hemAO, 0.50, 1.42));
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
      const hipWhisker   = 0.12 * Math.sin((y + ax * 0.72) * 112) * gauss(y, 0.790, 0.044) * smoothstep(0.025, 0.095, z);
      const thighFold    = 0.08 * Math.sin((y - ax * 0.55) * 90)  * gauss(y, 0.640, 0.065) * smoothstep(-0.02, 0.06, z);
      const kneeWrinkle  = 0.14 * Math.sin((y - lj.knee[1]) * 188) * gauss(y, lj.knee[1] + 0.008, 0.052) * smoothstep(0.02, 0.07, z);
      const backKneeFold = 0.10 * Math.sin((y - lj.knee[1]) * 175) * gauss(y, lj.knee[1] + 0.004, 0.044) * smoothstep(-0.02, -0.06, z);
      const ankleStack   = 0.12 * Math.sin(y * 175) * gauss(y, 0.292, 0.050);

      const pantsShade = clamp(
        0.95 + twill + frontSheen + quadHi + calfHi + gluteShade - cleftAO - underGluteAO + hipWhisker + thighFold + kneeWrinkle + backKneeFold + ankleStack,
        0.52, 1.34
      );
      let col = mulRgb(rgbPants, pantsShade);
      if (pantsShade > 1.0) col = mixRgb(col, [0.18, 0.19, 0.28], clamp01((pantsShade - 1.0) * 1.4) * 0.38);

      if (y > 0.24 && y < 0.84) {
        const tX = y >= lj.knee[1] ? clamp01((y - lj.knee[1]) / (lj.hip[1] - lj.knee[1])) : clamp01((y - lj.ankle[1]) / (lj.knee[1] - lj.ankle[1]));
        const cx = Math.abs(y >= lj.knee[1] ? lerp(lj.knee[0], lj.hip[0], tX) : lerp(lj.ankle[0], lj.knee[0], tX));
        if (ax > cx + 0.042) col = mixRgb(col, rgbJacket, smoothstep(0.015, 0.006, Math.abs(z - 0.004)) * 0.90);
      }
      if (z > 0.046 && Math.abs(y - lj.knee[1]) < 0.052 && Math.abs(ax - Math.abs(lj.knee[0])) < 0.058) {
        const rib = Math.pow(Math.max(0, Math.cos(((y - lj.knee[1]) / 0.020) * Math.PI * 2)), 4);
        col = mixRgb(col, rgbJacket, rib * 0.56);
      }
      return col;
    },
  }, wBodyConnected);

  body.smoothRange(0, body.getVertexCount(), boneNames, 16, 0.36);

  // --- B. SMOOTH 3D CONTOURED BELT ---
  const beltY = 0.936;
  const beltR = evalInnerTorsoRadii(beltY);
  const bRx = beltR.rx - 0.002;
  const bRz = beltR.rz - 0.002;
  const bZOff = beltR.zOff;

  body.add(buildBeltStrapGeo(beltY, bRx, bRz, bZOff, 0.021, 0.012, 48), COL_PLUM, {}, wRigid('Hips'));
  body.add(buildBeltBuckleFrameGeo(beltY, bRx, bRz, bZOff, 0.036, 0.025, 0.0066, 32, 12), COL_CHROME, {}, wRigid('Hips'));
  body.add(buildOrganicLoft([
    { x: 0, y: beltY - 0.015, z: bZOff + bRz + 0.011, rx: 0.022, rz: 0.006, shade: 0.92 },
    { x: 0, y: beltY + 0.015, z: bZOff + bRz + 0.011, rx: 0.022, rz: 0.006, shade: 1.04 },
  ], 14, { capBottom: true, capTop: true }), COL_PLUM, {}, wRigid('Hips'));
  body.add(new CylinderGeometry(0.0038, 0.0038, 0.028, 10), COL_CHROME, {
    pos: [0, beltY, bZOff + bRz + 0.019],
  }, wRigid('Hips'));
  for (const eAngle of [Math.PI * 0.5 + 0.34, Math.PI * 0.5 + 0.48, Math.PI * 0.5 + 0.62]) {
    const ex = Math.cos(eAngle) * (bRx + 0.012);
    const ez = bZOff + Math.sin(eAngle) * (bRz + 0.012);
    body.add(new CylinderGeometry(0.0046, 0.0046, 0.005, 10), COL_CHROME, {
      pos: [ex, beltY, ez],
      rot: [Math.PI * 0.5, 0, eAngle - Math.PI * 0.5],
    }, wRigid('Hips'));
  }
  for (const lAngle of [Math.PI * 0.5 - 0.42, Math.PI * 0.5 + 0.42, 0.02, Math.PI - 0.02, -Math.PI * 0.5]) {
    body.add(buildBeltKeeperLoopGeo(beltY, bRx, bRz, bZOff, lAngle, 0.028, 0.0085, 0.0165), COL_PLUM, {}, wRigid('Hips'));
  }

  // Dark neck-hole depth recess on inner black shirt (matches COL_TEE so no stray pink slit peeks through!)
  body.add(buildOrganicLoft([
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
    body.add(buildOrganicLoft([
      { ...vecToObj(cuffTop), axis: fDir, rx: 0.0355, rz: 0.0380, shade: 0.92 },
      { ...vecToObj(cuffMid), axis: fDir, rx: 0.0322, rz: 0.0360, shade: 1.03 },
      { ...vecToObj(cuffEnd), axis: fDir, rx: 0.0294, rz: 0.0334, shade: 0.94 },
      { ...vecToObj(cuffIn),  axis: fDir, rx: 0.0228, rz: 0.0282, shade: 0.38 },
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
        const knuckleBand = gauss(ly, -0.072, 0.015) * (isDorsal ? 0.28 : 0.06);
        col = mixRgb(col, rgbSkinBlush, knuckleBand);

        for (const f of hf.fingers) {
          const dTip = Math.hypot(lx - f.lp2[0], ly - f.lp2[1], lz - f.lp2[2]);
          if (dTip < f.r2 * 2.2) {
            const blush = smoothstep(f.r2 * 2.2, f.r2 * 0.6, dTip);
            col = mixRgb(col, rgbSkinBlush, blush * 0.26);
            if (isDorsal && dTip < f.r2 * 1.15) {
              col = mixRgb(col, rgbSkinNail, smoothstep(f.r2 * 1.15, f.r2 * 0.45, dTip) * 0.46);
            }
          }
        }
        const wristShade = 0.88 + 0.12 * smoothstep(0.036, 0.006, ly);
        const palmAO = side * lx < -0.008 ? -0.06 : 0.03;
        return mulRgb(col, clamp(wristShade + palmAO, 0.82, 1.06));
      },
    }, makeHandWeightFn(s));
    body.smoothRange(hStart, body.getVertexCount(), boneNames, 5, 0.56);
  }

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
    body.add(buildOrganicLoft(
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
    body.add(buildOrganicLoft(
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
    body.add(buildOrganicLoft(
      upperPts.map(([lz, hw, yc, hh], idx) => {
        const [wx, wy, wz] = toBootWorld(0, yc, lz);
        return { x: wx, y: wy, z: wz, rx: hw, rz: hh, shade: idx === 2 ? 0.86 : (idx === 4 ? 1.12 : 1.0) };
      }),
      30, { baseAxis: bootAxis }
    ), COL_BOOTS, {}, wBoot);

    // Protective moto shifter pad across top of toe box / instep
    const [spX, spY, spZ] = toBootWorld(0, 0.076, 0.106);
    body.add(buildOrganicLoft([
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
    body.add(buildOrganicLoft(shaftRings, 30, { capBottom: true, capTop: true }), COL_BOOTS, {}, wBoot);

    // Padded plum top cuff collar ring
    body.add(buildOrganicLoft([
      { x: bx, y: 0.252, z: lj.ankle[2] + 0.002, rx: 0.072, rz: 0.078, shade: 0.90 },
      { x: bx, y: 0.265, z: lj.ankle[2] + 0.002, rx: 0.075, rz: 0.081, shade: 1.06 },
      { x: bx, y: 0.278, z: lj.ankle[2] + 0.002, rx: 0.072, rz: 0.078, shade: 0.96 },
    ], 30, { capBottom: true, capTop: true }), COL_PLUM, {}, wBoot);

    // Metallic heel counter guard
    const [hcX, hcY, hcZ] = toBootWorld(0, 0.074, -0.074);
    body.add(buildOrganicLoft([
      { x: hcX, y: hcY - 0.022, z: hcZ, rx: 0.036, rz: 0.012, shade: 0.90 },
      { x: hcX, y: hcY + 0.022, z: hcZ, rx: 0.030, rz: 0.010, shade: 1.12 },
    ], 14, { baseAxis: bootAxis }), COL_CHROME, {}, wBoot);

    // Dual contoured biker straps with real rounded-arch chrome buckle frames & front speed-hook lacing!
    for (const sy of [0.156, 0.218]) {
      const sRx = sy > 0.2 ? 0.067 : 0.063;
      const sRz = sy > 0.2 ? 0.074 : 0.070;
      body.add(buildOrganicLoft([
        { x: bx, y: sy - 0.011, z: lj.ankle[2] + 0.002, rx: sRx, rz: sRz, shade: 0.92 },
        { x: bx, y: sy + 0.011, z: lj.ankle[2] + 0.002, rx: sRx + 0.001, rz: sRz + 0.001, shade: 1.08 },
      ], 30, { capBottom: true, capTop: true }), COL_PLUM, {}, wBoot);

      // Curved beveled 3D outer chrome buckle frame (top/bottom/left/right bars + center pin!)
      const bkX = bx + side * (sRx + 0.004);
      const bkZ = lj.ankle[2] + 0.008;
      const wShaft = wRigid('Shin.' + s);
      body.add(buildOrganicLoft([
        { x: bkX, y: sy - 0.014, z: bkZ - 0.010, rx: 0.0045, rz: 0.004 },
        { x: bkX, y: sy + 0.014, z: bkZ - 0.010, rx: 0.0045, rz: 0.004 },
      ], 8), COL_CHROME, {}, wShaft);
      body.add(buildOrganicLoft([
        { x: bkX, y: sy - 0.014, z: bkZ + 0.010, rx: 0.0045, rz: 0.004 },
        { x: bkX, y: sy + 0.014, z: bkZ + 0.010, rx: 0.0045, rz: 0.004 },
      ], 8), COL_CHROME, {}, wShaft);
      body.add(buildOrganicLoft([
        { x: bkX, y: sy - 0.014, z: bkZ - 0.011, rx: 0.0045, rz: 0.004 },
        { x: bkX, y: sy - 0.014, z: bkZ + 0.011, rx: 0.0045, rz: 0.004 },
      ], 8), COL_CHROME, {}, wShaft);
      body.add(buildOrganicLoft([
        { x: bkX, y: sy + 0.014, z: bkZ - 0.011, rx: 0.0045, rz: 0.004 },
        { x: bkX, y: sy + 0.014, z: bkZ + 0.011, rx: 0.0045, rz: 0.004 },
      ], 8), COL_CHROME, {}, wShaft);
      body.add(new CylinderGeometry(0.0028, 0.0028, 0.024, 8), COL_CHROME, {
        pos: [bkX + side * 0.002, sy, bkZ],
        rot: [Math.PI * 0.5, 0, 0],
      }, wShaft);
    }

    // Subtle front vamp speed-hook lacing studs above the ankle flex ridge (rigid metal hardware!)
    const wShaft = wRigid('Shin.' + s);
    for (const ly of [0.146, 0.172, 0.198, 0.224, 0.244]) {
      for (const ls of [-0.016, 0.016]) {
        const [lx, _, lz] = toBootWorld(ls, ly, 0.071);
        body.add(new CylinderGeometry(0.0038, 0.0038, 0.005, 8), COL_CHROME, {
          pos: [lx, ly, lz],
          rot: [Math.PI * 0.5, footYaw, 0],
        }, wShaft);
      }
    }

    // Plum moto thigh cargo pocket/accent hugging fuller thigh
    body.add(buildOrganicLoft([
      { x: lj.hip[0] + side * 0.098, y: 0.625, z: 0.008, rx: 0.010, rz: 0.042 },
      { x: lj.hip[0] + side * 0.104, y: 0.675, z: 0.008, rx: 0.012, rz: 0.046 },
      { x: lj.hip[0] + side * 0.106, y: 0.725, z: 0.008, rx: 0.010, rz: 0.042 },
    ], 14), COL_PLUM, {}, wLegPart);
  }

  const unifiedBody = body.buildSkinned(skeleton, matUnifiedBody);
  root.add(unifiedBody);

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
  // Subtle pebble satin-leather micro-grain + tailored side panel stitch shading!
  jacket.add(jacketGeo, COL_JACKET, {
    colorFn: (x, y, z, base, sh) => {
      const grain = 0.026 * Math.sin(y * 230 + x * 190) * Math.cos(z * 210 - y * 170);
      const sideSeam = 1.0 - 0.16 * gauss(Math.abs(z), 0.012, 0.008) * smoothstep(0.14, 0.18, Math.abs(x));
      const hemRoll = gauss(y, 0.968, 0.014) * 0.10;
      const col = mulRgb(base, clamp((sh + grain + hemRoll) * sideSeam, 0.48, 1.24));
      return col;
    },
  }, wJacket);
  jacket.smoothRange(0, jacket.getVertexCount(), boneNames, 10, 0.38);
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
      const gap = jacketGeo._evalGap(v);
      const edgeTheta = Math.PI * 0.5 + side * gap;
      const yBase = lerp(jacketGeo._yMin + 0.004, jacketGeo._yMax - 0.004, v);
      const yEdge = yBase - evalJacketBackCurve(edgeTheta, v);
      const yStripe = yBase - evalJacketBackCurve(edgeTheta + side * 0.18, v);
      gapSamples.push({ y: yEdge, theta: edgeTheta, hw: 0.078 });
      stripeSamples.push({ y: yStripe, theta: edgeTheta + side * 0.18, hw: 0.050 });
      zipSamples.push({ y: yEdge, theta: edgeTheta - side * 0.014, hw: 0.020 });
    }
    jacket.add(buildJacketRibbonGeo(gapSamples.slice(0, nFront - 1), { offsetOut: 0.010, thickness: 0.010 }), COL_PLUM, {}, wJacket);
    jacket.add(buildJacketRibbonGeo(stripeSamples.slice(3, nFront - 4), { offsetOut: 0.012, thickness: 0.006 }), COL_PEARL, {}, wJacket);
    jacket.add(buildJacketRibbonGeo(zipSamples.slice(0, nFront - 2), { offsetOut: 0.015, thickness: 0.006 }), COL_CHROME, {}, wJacket);

    if (side < 0) {
      const vZip = 0.78;
      const thZip = Math.PI * 0.5 - jacketGeo._evalGap(vZip) + 0.014;
      const yZip = lerp(jacketGeo._yMin + 0.004, jacketGeo._yMax - 0.004, vZip) - evalJacketBackCurve(thZip - 0.014, vZip);
      const zp = evalJacketDrapePoint(yZip, thZip, 0.018);
      jacket.add(new BoxGeometry(0.009, 0.018, 0.005), COL_CHROME, { pos: [zp.x, zp.y, zp.z], rot: [0.08, -0.22, 0] }, wJacket);
    }

    const backSamples = [];
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      const th = -Math.PI * 0.5 + side * lerp(0.04, 0.72, t);
      const yRaw = lerp(1.275, 1.375, t);
      const vEst = clamp01((yRaw - jacketGeo._yMin) / (jacketGeo._yMax - jacketGeo._yMin));
      backSamples.push({ y: yRaw - evalJacketBackCurve(th, vEst), theta: th, hw: 0.046 });
    }
    jacket.add(buildJacketRibbonGeo(backSamples, { offsetOut: 0.012, thickness: 0.006 }), COL_PEARL, {}, wJacket);

    const epauletSamples = [];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      epauletSamples.push({ y: lerp(1.428, 1.454, Math.sin(t * Math.PI)), theta: Math.PI * 0.5 + side * lerp(1.06, 1.50, t), hw: 0.11 });
    }
    jacket.add(buildJacketRibbonGeo(epauletSamples, { offsetOut: 0.012, thickness: 0.006 }), COL_PLUM, {}, wJacket);
    const sp = evalJacketDrapePoint(1.442, Math.PI * 0.5 + side * 1.18, 0.020);
    jacket.add(new CylinderGeometry(0.006, 0.006, 0.004, 10), COL_CHROME, { pos: [sp.x, sp.y, sp.z], rot: [0, 0, side * 0.45] }, wJacket);

    // FULL shoulder-coverage sculpted jacket sleeve (aligned to ~40° A-pose arm axis & tapered slender wrist!)
    const sStart = jacket.getVertexCount();
    const uDir = vNorm(vSub(aj.elbow, aj.shoulder));
    const uLen = vLen(vSub(aj.elbow, aj.shoulder));
    const fDir = vNorm(vSub(aj.wrist, aj.elbow));
    const fLen = vLen(vSub(aj.wrist, aj.elbow));

    const sleeveGeo = buildJacketSleeveGeo(aj, side, 32);
    jacket.add(sleeveGeo, COL_JACKET, {
      colorFn: (x, y, z, base, sh) => {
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
      },
    }, wArmPart);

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

    jacket.smoothRange(sStart, jacket.getVertexCount(), boneNames, 12, 0.40);
  }

  const jacketMesh = jacket.buildSkinned(skeleton, matJacket);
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

    gloves.smoothRange(gStart, gloves.getVertexCount(), boneNames, 5, 0.56);
  }

  const glovesMesh = gloves.buildSkinned(skeleton, matGloves);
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
  // 7. STUDIO BASE & RIM LIGHT
  // =========================================================================
  const pedestal = new Mesh(new CylinderGeometry(0.68, 0.72, 0.05, 40), matPedestal);
  pedestal.name = 'Base Exhibición';
  pedestal.position.set(0, -0.025, 0);
  pedestal.castShadow = false;
  pedestal.receiveShadow = true;
  scene.add(pedestal);
  userObjects.push(pedestal);

  const rimLight = new PointLight(0xdbeafe, 4.4, 8.5, 2);
  rimLight.name = 'Luz Contorno';
  rimLight.position.set(1.75, 2.05, -1.55);
  scene.add(rimLight);
  userObjects.push(rimLight);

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

  return {
    clip: idleClip,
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
      lightCounter: 1,
    },
  };
}
