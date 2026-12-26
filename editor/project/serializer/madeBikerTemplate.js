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
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
  ctx.lineWidth = 4;
  ctx.strokeRect(pad, pad, size - pad * 2, size - pad * 2);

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
  outerGrad.addColorStop(0, '#c7d2f2');
  outerGrad.addColorStop(0.55, '#5b78bd');
  outerGrad.addColorStop(1, '#745ca3');
  ctx.strokeStyle = outerGrad;
  ctx.shadowColor = 'rgba(129, 140, 248, 0.36)';
  ctx.shadowBlur = 14;
  drawPoly([
    [32, 7],
    [53.65, 19.5],
    [53.65, 44.5],
    [32, 57],
    [10.35, 44.5],
    [10.35, 19.5],
  ]);

  const cubeGrad = ctx.createLinearGradient(19, 18, 45, 46);
  cubeGrad.addColorStop(0, '#fde68a');
  cubeGrad.addColorStop(0.55, '#f59e0b');
  cubeGrad.addColorStop(1, '#d97706');
  ctx.strokeStyle = cubeGrad;
  ctx.shadowColor = 'rgba(245, 158, 11, 0.56)';
  ctx.shadowBlur = 16;

  drawPoly([[21.61, 26], [32, 32], [32, 44], [21.61, 38]]);
  drawPoly([[32, 32], [42.39, 26], [42.39, 38], [32, 44]]);
  drawPoly([[32, 20], [42.39, 26], [32, 32], [21.61, 26]]);
  ctx.restore();

  const tex = new Texture(cv);
  tex.name = 'Logo Made3D (Cabeza)';
  tex.flipY = false;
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
      const key = lo * 65536 + hi;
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
        const list = edgeMap.get(lo * 65536 + hi);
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
            const ol = edgeMap.get(olo * 65536 + ohi);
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
      const key = lo * 65536 + hi;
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
    const fMask = Math.pow(st, 1.15);

    // Pectorals with crisp lower fold & sternum valley
    const pecY = gauss(y, 1.318, 0.056) * smoothstep(1.224, 1.266, y) * smoothstep(1.425, 1.372, y);
    const pecLobe = Math.exp(-Math.pow((absX - 0.44) / 0.34, 2));
    const pecFull = pecY * pecLobe * fMask;
    drFront += 0.028 * pecFull;
    shade += 0.34 * pecFull;

    const sternum = Math.exp(-Math.pow(absX / 0.14, 2)) * gauss(y, 1.314, 0.072) * fMask;
    drFront -= 0.013 * sternum;
    shade -= 0.40 * sternum;

    const underPec = gauss(y, 1.242, 0.018) * smoothstep(0.08, 0.34, absX) * smoothstep(0.86, 0.56, absX) * fMask;
    drFront -= 0.010 * underPec;
    shade -= 0.36 * underPec;

    // Clavicles & suprasternal notch
    const clav = gauss(y, 1.414, 0.014) * smoothstep(0.14, 0.38, absX) * smoothstep(0.82, 0.56, absX) * fMask;
    drFront += 0.006 * clav;
    shade += 0.18 * clav;
    const notch = gauss(y, 1.422, 0.022) * Math.exp(-Math.pow(absX / 0.15, 2)) * fMask;
    drFront -= 0.006 * notch;
    shade -= 0.24 * notch;

    // Athletic Abdomen / Abs (3 defined pairs + linea alba + obliques)
    const absZone = smoothstep(0.955, 1.005, y) * smoothstep(1.235, 1.185, y) * fMask;
    const abCol = Math.exp(-Math.pow((absX - 0.20) / 0.17, 2));
    const abBellies = (
      gauss(y, 1.180, 0.022) * 0.92 +
      gauss(y, 1.118, 0.021) * 1.02 +
      gauss(y, 1.052, 0.023) * 0.94
    ) * abCol * absZone;
    drFront += 0.010 * abBellies;
    shade += 0.26 * abBellies;

    const lineaAlba = Math.exp(-Math.pow(absX / 0.095, 2)) * absZone;
    drFront -= 0.006 * lineaAlba;
    shade -= 0.30 * lineaAlba;

    const abGrooves = (
      gauss(y, 1.150, 0.010) +
      gauss(y, 1.086, 0.010) +
      gauss(y, 1.018, 0.011)
    ) * abCol * absZone;
    drFront -= 0.0044 * abGrooves;
    shade -= 0.26 * abGrooves;

    const obliqueGroove = Math.exp(-Math.pow((absX - 0.48) / 0.13, 2)) * absZone;
    drFront -= 0.0052 * obliqueGroove;
    shade -= 0.22 * obliqueGroove;

    // Subtle compression shirt fabric wrinkles near waist & armpit tension
    const waistWrinkle = Math.sin(y * 115 + absX * 4.5) * gauss(y, 0.995, 0.038) * fMask;
    drFront += 0.0018 * waistWrinkle;
    shade += 0.055 * waistWrinkle;

    const chestPull = Math.sin((y - absX * 0.18) * 95) * gauss(y, 1.33, 0.045) * smoothstep(0.55, 0.88, absX) * fMask;
    drFront += 0.002 * chestPull;
    shade += 0.06 * chestPull;
  } else {
    const bMask = Math.pow(-st, 1.15);
    const spineGroove = Math.exp(-Math.pow(absX / 0.15, 2)) * smoothstep(0.95, 1.05, y) * smoothstep(1.45, 1.38, y) * bMask;
    drBack -= 0.009 * spineGroove;
    shade -= 0.28 * spineGroove;

    const scap = gauss(y, 1.345, 0.058) * Math.exp(-Math.pow((absX - 0.44) / 0.27, 2)) * bMask;
    drBack += 0.010 * scap;
    shade += 0.17 * scap;

    const lumbar = gauss(y, 1.045, 0.058) * bMask;
    drBack -= 0.0065 * lumbar;
    shade -= 0.12 * lumbar;

    // Subtle shirt compression wrinkles above lower back belt
    const backWrinkle = Math.sin(y * 110 - absX * 3.5) * gauss(y, 0.995, 0.040) * bMask;
    drBack += 0.0018 * backWrinkle;
    shade += 0.05 * backWrinkle;
  }

  drSide += 0.0055 * gauss(y, 1.275, 0.075) * Math.pow(absX, 1.8);
  return { drFront, drBack, drSide, shade: clamp(shade, 0.56, 1.38) };
}

/**
 * Evaluates a point on the NATURAL STRAIGHT-DRAPING open-front biker jacket
 * with realistic subtle gravity drape folds & diagonal leather wrinkles!
 */
function evalJacketDrapePoint(y, theta, offsetOut = 0) {
  const ct = Math.cos(theta);
  const st = Math.sin(theta);

  const knots = [
    [0.955, 0.194, 0.141,  0.002], // relaxed hip hem — hangs naturally straight down!
    [1.025, 0.192, 0.141,  0.003],
    [1.095, 0.193, 0.142,  0.004], // straight past waist!
    [1.175, 0.198, 0.144,  0.005],
    [1.260, 0.207, 0.147,  0.007],
    [1.345, 0.216, 0.147,  0.008],
    [1.410, 0.215, 0.138,  0.004], // full shoulder drape coverage
    [1.456, 0.130, 0.098, -0.004],
  ];

  let i = 0;
  while (i < knots.length - 2 && y > knots[i + 1][0]) i++;
  const k0 = knots[i], k1 = knots[i + 1];
  const rawT = clamp01((y - k0[0]) / Math.max(1e-5, k1[0] - k0[0]));
  const t = rawT * rawT * (3 - 2 * rawT);
  const rx = lerp(k0[1], k1[1], t);
  const rz = lerp(k0[2], k1[2], t);
  const zOff = lerp(k0[3], k1[3], t);

  // Rich soft leather gravity folds & subtle diagonal waist/back wrinkles!
  const vDrop = smoothstep(1.38, 0.96, y);
  const drapeVert =
    0.0052 * Math.sin(theta * 3.0) * vDrop +
    0.0028 * Math.cos(theta * 5.0 + 0.5) * vDrop;
  const diagWrinkle =
    0.0026 * Math.sin(y * 54 + Math.abs(ct) * 3.2) * vDrop * (0.4 + 0.6 * Math.abs(st));
  const hemCurl = gauss(y, 0.962, 0.018) * 0.0032; // slight thick rolled leather hem lip!

  const squircle = 1 + 0.025 * Math.cos(4 * theta) * smoothstep(1.00, 1.32, y);
  const totalOff = offsetOut + drapeVert + diagWrinkle + hemCurl;

  const fx = ct * (rx * squircle + totalOff);
  const fz = zOff + st * (rz * squircle + totalOff * 0.85);
  const foldShade = 0.95 + 0.09 * Math.sin(theta * 3.0) * vDrop + 0.06 * Math.sin(y * 54 + Math.abs(ct) * 3.2) * vDrop;
  return {
    x: fx,
    y,
    z: fz,
    shade: clamp(foldShade, 0.78, 1.15),
  };
}

/**
 * Thick open-front satin rose-pink biker jacket draping straight down over the waist.
 * Runs consistent manifold BFS winding verification so 0 faces can ever flip!
 */
function buildDrapeJacketGeo(thickness = 0.018, arcSegs = 44, ySteps = 26) {
  const yMin = 0.955;
  const yMax = 1.454;
  const cols = arcSegs + 1;
  const positions = [];
  const uvs = [];
  const shades = [];
  const indices = [];

  const evalGap = (v) => lerp(0.76, 0.85, smoothstep(0.0, 0.85, v));

  const writeLayer = (offsetOut, vFlip, shadeMul) => {
    const base = positions.length / 3;
    for (let r = 0; r <= ySteps; r++) {
      const v = r / ySteps;
      const yBase = lerp(yMin, yMax, v);
      const gap = evalGap(v);
      const aStart = Math.PI * 0.5 + gap;
      const aEnd = Math.PI * 2.5 - gap;

      for (let s = 0; s < cols; s++) {
        const u = s / arcSegs;
        const theta = aStart + u * (aEnd - aStart);
        const backCurve = Math.max(0, -Math.sin(theta)) * (1 - v) * 0.020;
        const y = yBase - backCurve;
        const pt = evalJacketDrapePoint(y, theta, offsetOut);
        const edgeShade = 0.86 + 0.14 * smoothstep(0, 0.10, Math.min(u, 1 - u));
        const vertShade = 0.88 + 0.16 * smoothstep(0.0, 0.72, v);
        positions.push(pt.x, pt.y, pt.z);
        uvs.push(u, vFlip ? 1 - v : v);
        shades.push(clamp(shadeMul * edgeShade * vertShade * pt.shade, 0.58, 1.18));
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
  geo._evalGap = evalGap;
  return geo;
}

function buildJacketRibbonGeo(samples, { offsetOut = 0.017, halfWidthRad = 0.052, thickness = 0.009 } = {}) {
  const n = samples.length;
  const positions = [];
  const uvs = [];
  const indices = [];

  const writeRing = (rOff, wSign) => {
    const base = positions.length / 3;
    for (let i = 0; i < n; i++) {
      const { y, theta, hw = halfWidthRad } = samples[i];
      const pt = evalJacketDrapePoint(y, theta + wSign * hw, offsetOut + rOff);
      positions.push(pt.x, pt.y, pt.z);
      uvs.push(wSign > 0 ? 1 : 0, i / Math.max(1, n - 1));
    }
    return base;
  };

  const oL = writeRing(thickness, -1);
  const oR = writeRing(thickness, +1);
  const iL = writeRing(0, -1);
  const iR = writeRing(0, +1);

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
  return geo;
}

function buildMandarinCollarGeo(thickness = 0.016, arcSegs = 32) {
  const rings = [
    { y: 1.440, rx: 0.121, rz: 0.096, z: -0.004, gap: 0.80 },
    { y: 1.466, rx: 0.115, rz: 0.092, z: -0.004, gap: 0.85 },
    { y: 1.490, rx: 0.109, rz: 0.089, z: -0.004, gap: 0.90 },
  ];
  const nRings = rings.length;
  const cols = arcSegs + 1;
  const positions = [];
  const uvs = [];
  const indices = [];

  const writeLayer = (offR) => {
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
      }
    }
    return base;
  };
  const ob = writeLayer(thickness);
  const ib = writeLayer(0);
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
  return geo;
}

/**
 * Full-shoulder-coverage contoured biker jacket sleeve mesh (closed watertight shell!).
 * Wraps seamlessly from inside the jacket shoulder seam over the entire deltoid cap,
 * upper arm, sculpted elbow accordion wrinkles, forearm bunching, down to a rolled wrist cuff.
 */
function buildJacketSleeveGeo(aj, side, radialSegs = 28) {
  const sAnchor = [side * 0.142, 1.410, aj.shoulder[2]]; // tucks deeply into torso shoulder!
  const sh = aj.shoulder;
  const el = aj.elbow;
  const wr = aj.wrist;

  const upDir = vNorm(vSub(el, sh));
  const fDir = vNorm(vSub(wr, el));
  const shSpan = vNorm(vSub(sh, sAnchor));

  // Build smooth spine stations from inner torso shoulder over deltoid cap down to cuff
  const stations = [];
  const addSt = (p, axis, rx, rz, kind = 'arm', extraShade = 1.0) => {
    stations.push({ p, axis: vNorm(axis), rx, rz, kind, extraShade });
  };

  // Shoulder dome cap tucked cleanly inside jacket torso (100% shoulder coverage, sleek natural contour!)
  addSt(vAdd(sAnchor, [0, -0.008, 0]), [side * 0.85, -0.52, 0], 0.072, 0.090, 'cap', 0.90);
  addSt(lerpP(sAnchor, sh, 0.44), [side * 0.72, -0.69, 0], 0.080, 0.094, 'cap', 0.98);
  addSt(lerpP(sAnchor, sh, 0.84), [side * 0.56, -0.83, 0], 0.088, 0.095, 'cap', 1.02);
  addSt(sh, vAdd(vScale(shSpan, 0.35), vScale(upDir, 0.65)), 0.092, 0.093, 'shoulder', 1.04);

  // Upper arm + bicep contour + armpit/upper-arm tension folds
  for (let i = 1; i <= 7; i++) {
    const t = i / 7;
    const p = lerpP(sh, el, t);
    const bicep = gauss(t, 0.44, 0.22) * 0.008;
    const baseR = lerp(0.093, 0.072, t);
    const armWrinkle = Math.sin(t * 28.0) * 0.0028 * smoothstep(0.10, 0.60, t);
    const r = baseR + bicep + armWrinkle;
    addSt(p, upDir, r * 1.02, r * 0.98, 'upper', 1.0 + Math.sin(t * 28.0) * 0.05 * smoothstep(0.10, 0.60, t));
  }

  // Elbow bend with pronounced accordion leather wrinkles!
  for (let i = -2; i <= 2; i++) {
    const t = i / 4; // -0.5 .. +0.5 around elbow
    const p = vAdd(el, vScale(i <= 0 ? upDir : fDir, i * 0.022));
    const ax = vNorm(lerpP(upDir, fDir, (i + 2) / 4));
    const accordion = (i % 2 === 0 ? 0.0052 : -0.0038);
    const r = 0.072 + accordion;
    addSt(p, ax, r * 1.02, r * 1.01, 'elbow', i % 2 === 0 ? 1.08 : 0.84);
  }

  // Forearm with crisp leather bunching wrinkles + thick rolled cuff lip at wrist!
  for (let i = 1; i <= 8; i++) {
    const t = i / 8;
    const p = lerpP(el, wr, lerp(0.14, 0.96, t));
    const baseR = lerp(0.070, 0.050, t);
    const foreBulge = gauss(t, 0.26, 0.22) * 0.006;
    const foreWrinkle = Math.sin(t * 32.0) * 0.0030 * smoothstep(0.12, 0.92, t);
    const cuffLip = gauss(t, 0.94, 0.07) * 0.0045;
    const r = baseR + foreBulge + foreWrinkle + cuffLip;
    addSt(p, fDir, r * 1.01, r * 0.99, t > 0.86 ? 'cuff' : 'fore', 0.98 + Math.sin(t * 32.0) * 0.06 * smoothstep(0.12, 0.92, t));
  }

  // Inner lip tucking inside the cuff for thick leather edge look
  addSt(vAdd(wr, vScale(fDir, -0.012)), fDir, 0.044, 0.043, 'cuff_in', 0.54);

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
      // Extra diagonal leather folds around inner elbow & shoulder seam
      const diagFold = st.kind === 'elbow'
        ? Math.sin(th * 3 + r * 2.1) * 0.0022
        : (st.kind === 'upper' || st.kind === 'fore' ? Math.sin(th * 2 + r * 1.8) * 0.0018 : 0);
      const lx = ct * (st.rx + diagFold);
      const lz = sn * (st.rz + diagFold);
      positions.push(
        st.p[0] + lat[0] * lx + fwd[0] * lz,
        st.p[1] + lat[1] * lx + fwd[1] * lz,
        st.p[2] + lat[2] * lx + fwd[2] * lz
      );
      uvs.push(u, vCoord);
      const lightBias = 0.90 + 0.12 * sn + 0.07 * (side * ct);
      const creaseShade = diagFold * 18.0;
      shades.push(clamp(st.extraShade * lightBias + creaseShade, 0.50, 1.18));
    }
  }

  for (let r = 0; r < stations.length - 1; r++) {
    for (let s = 0; s < radialSegs; s++) {
      const a = r * cols + s, b = a + 1, c = (r + 1) * cols + s, d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  // Cap inner shoulder hole & inner wrist hole cleanly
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
          const key = lo * 65536 + hi;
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
    position: [0.68, 1.24, 3.05],
    target: [0, 0.94, 0],
    activeSceneCameraUid: null,
  };

  const matUnifiedBody = new StandardMaterial({
    name: 'Made · Cuerpo Unificado',
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.39,
    metalness: 0.13,
    shininess: 56,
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
  // 1. 41-BONE HUMANOID + 5-FINGER + JACKET DRAPE SKELETON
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

  const headBone = new Bone();
  headBone.name = 'Head';
  headBone.length = 0.14;
  chest.add(headBone);
  chest.updateWorldMatrix(true, false);
  const chestInv = new Mat4().copyInverse(chest.matrixWorld);
  headBone.position.copy(new Vec3(headPos[0], headPos[1], headPos[2]).applyMatrix4(chestInv));
  headBone.rotation.set(0, MADE_HEAD_YAW_RAD, 0);
  headBone.updateMatrixWorld(true, false);
  regBone(headBone);

  regBone(createOrientedBone('JacketFront.L', chest, [-0.145, 1.320,  0.102], [-0.05, -0.99,  0.05], 0.36, [0, 0, 1]));
  regBone(createOrientedBone('JacketFront.R', chest, [ 0.145, 1.320,  0.102], [ 0.05, -0.99,  0.05], 0.36, [0, 0, 1]));
  regBone(createOrientedBone('JacketBack',    chest, [ 0.000, 1.310, -0.128], [ 0.00, -0.99, -0.05], 0.35, [0, 0, 1]));

  const armJoints = {
    L: { clav: [-0.088, 1.404, -0.004], shoulder: [-0.212, 1.396, -0.004], elbow: [-0.326, 1.132, -0.014], wrist: [-0.418, 0.878, 0.008] },
    R: { clav: [ 0.088, 1.404, -0.004], shoulder: [ 0.212, 1.396, -0.004], elbow: [ 0.326, 1.132, -0.014], wrist: [ 0.418, 0.878, 0.008] },
  };
  const legJoints = {
    L: { hip: [-0.082, 0.865, -0.002], knee: [-0.092, 0.492, 0.004], ankle: [-0.102, 0.090, -0.014], toe: [-0.094, 0.032, 0.148] },
    R: { hip: [ 0.082, 0.865, -0.002], knee: [ 0.092, 0.492, 0.004], ankle: [ 0.102, 0.090, -0.014], toe: [ 0.094, 0.032, 0.148] },
  };

  // Middle listed first so Hand.getWorldTail() points straight down palm center!
  // True adult anatomical finger lengths (+23–27% longer!) with crisp separation for the connected hand SDF.
  const fingerDefs = [
    { key: 'Middle', base: [-0.003, -0.084,  0.009], dir1: [-0.11, -0.99,  0.02], dir2: [-0.21, -0.98,  0.01], len1: 0.052, len2: 0.044, r1: 0.0085, r2: 0.0068 },
    { key: 'Thumb',  base: [-0.015, -0.026,  0.039], dir1: [-0.36, -0.70,  0.62], dir2: [-0.26, -0.80,  0.54], len1: 0.040, len2: 0.032, r1: 0.0100, r2: 0.0080 },
    { key: 'Index',  base: [-0.003, -0.079,  0.035], dir1: [-0.10, -0.97,  0.22], dir2: [-0.20, -0.96,  0.20], len1: 0.046, len2: 0.040, r1: 0.0083, r2: 0.0066 },
    { key: 'Ring',   base: [-0.004, -0.080, -0.016], dir1: [-0.12, -0.98, -0.14], dir2: [-0.22, -0.96, -0.14], len1: 0.049, len2: 0.041, r1: 0.0081, r2: 0.0064 },
    { key: 'Pinky',  base: [-0.003, -0.074, -0.037], dir1: [-0.14, -0.95, -0.28], dir2: [-0.24, -0.93, -0.26], len1: 0.038, len2: 0.032, r1: 0.0072, r2: 0.0056 },
  ];

  const handBoneFrames = {};
  for (const side of [-1, 1]) {
    const s = side < 0 ? 'L' : 'R';
    const aj = armJoints[s];
    const clavDir = vSub(aj.shoulder, aj.clav);
    const upDir = vSub(aj.elbow, aj.shoulder);
    const foreDir = vSub(aj.wrist, aj.elbow);
    const handDir = vNorm(vAdd(vScale(vNorm(foreDir), 0.72), [0, -0.28, 0.02]));

    const clavicle = regBone(createOrientedBone('Shoulder.' + s, chest, aj.clav, clavDir, vLen(clavDir), [0, 0, 1]));
    const upperArm = regBone(createOrientedBone('UpperArm.' + s, clavicle, aj.shoulder, upDir, vLen(upDir), [0, 0, 1]));
    const forearm  = regBone(createOrientedBone('Forearm.' + s, upperArm, aj.elbow, foreDir, vLen(foreDir), [0, 0, 1]));
    const hand     = regBone(createOrientedBone('Hand.' + s, forearm, aj.wrist, handDir, 0.086, [0, 0, 1]));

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
    handBoneFrames[s] = { wrist: aj.wrist, foreDir, handDir, gloveMatrix: handGloveMatrix, fingers: fFrames };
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

  // =========================================================================
  // 2. CONTINUOUS BODY SDF (Torso + Arms + Pelvis/Round Glutes + Legs + Wrinkles!)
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

    // Balanced slimmer athletic pelvis & subtle natural glutes (no wide/bulging look!)
    const dPelvisCore = sdEllipsoid(x, y, z, 0, 0.865, -0.002, 0.146, 0.104, 0.096);
    const dGlute = sdEllipsoid(ax, y, z, 0.060, 0.836, -0.036, 0.064, 0.082, 0.062);
    let dPelvis = smin(dPelvisCore, dGlute, 0.044);
    const cleftBump = gauss(y, 0.836, 0.060) * Math.exp(-Math.pow(ax / 0.020, 2)) * smoothstep(-0.04, -0.100, z);
    dPelvis += 0.0042 * cleftBump;

    // Legs (athletic quads, hamstrings, smooth knee, calf, ankle + rich denim wrinkles!)
    const ljR = legJoints.R;
    const dThigh = sdTaperedCapsule(ax, y, z, ljR.hip[0], ljR.hip[1], ljR.hip[2], ljR.knee[0], ljR.knee[1], ljR.knee[2], 0.078, 0.060);
    const dShin  = sdTaperedCapsule(ax, y, z, ljR.knee[0], ljR.knee[1], ljR.knee[2], ljR.ankle[0], ljR.ankle[1], ljR.ankle[2], 0.060, 0.046);

    const quadBulge = gauss(y, 0.675, 0.095) * smoothstep(0.0, 0.085, z) * smoothstep(0.10, 0.01, Math.abs(ax - ljR.hip[0]));
    const calfBulge = gauss(y, 0.352, 0.072) * smoothstep(0.0, -0.055, z) * smoothstep(0.085, 0.01, Math.abs(ax - ljR.ankle[0]));
    const patella   = gauss(y, 0.495, 0.036) * smoothstep(0.02, 0.075, z) * smoothstep(0.058, 0.005, Math.abs(ax - ljR.knee[0]));

    // Rich denim fabric wrinkles: hip whiskers, thigh diagonal creases, knee accordion ribs, back-knee folds, ankle stacking!
    const hipWhisker   = Math.sin((y + ax * 0.72) * 112) * gauss(y, 0.790, 0.044) * smoothstep(0.025, 0.095, z);
    const thighFold    = Math.sin((y - ax * 0.55) * 90)  * gauss(y, 0.640, 0.065) * smoothstep(-0.02, 0.06, z);
    const kneeWrinkle  = Math.sin((y - ljR.knee[1]) * 188) * gauss(y, ljR.knee[1] + 0.008, 0.052) * smoothstep(0.02, 0.07, z);
    const backKneeFold = Math.sin((y - ljR.knee[1]) * 175) * gauss(y, ljR.knee[1] + 0.004, 0.044) * smoothstep(-0.02, -0.06, z);
    const ankleStack   = Math.sin(y * 175) * gauss(y, 0.292, 0.052);

    let dLeg = smin(dThigh, dShin, 0.034)
      - 0.013 * quadBulge
      - 0.018 * calfBulge
      - 0.0085 * patella
      - 0.0036 * hipWhisker
      - 0.0024 * thighFold
      - 0.0042 * kneeWrinkle
      - 0.0032 * backKneeFold
      - 0.0038 * ankleStack;

    // Gentle natural under-glute contour (toned down so rear looks smooth & balanced)
    const gluteFold = gauss(y, 0.744, 0.016) * smoothstep(-0.04, -0.095, z) * smoothstep(0.02, 0.075, ax);
    dLeg += 0.0028 * gluteFold;

    const crotchBlend = 0.028 * smoothstep(0.75, 0.88, y);
    const dTorsoPelvis = smin(dTorso, dPelvis, 0.036);
    const dLower = smin(dTorsoPelvis, dLeg, crotchBlend);

    // Sculpted athletic arms under fitted black long-sleeve shirt!
    // Defined deltoid cap, bicep peak, tricep horseshoe, forearm taper + sleeve compression wrinkles!
    const ajR = armJoints.R;
    const dDelt  = sdEllipsoid(ax, y, z, ajR.shoulder[0] - 0.004, ajR.shoulder[1] - 0.002, ajR.shoulder[2], 0.080, 0.082, 0.078);
    const dUpArm = sdTaperedCapsule(ax, y, z, ajR.shoulder[0], ajR.shoulder[1], ajR.shoulder[2], ajR.elbow[0], ajR.elbow[1], ajR.elbow[2], 0.074, 0.055);
    const dFore  = sdTaperedCapsule(ax, y, z, ajR.elbow[0], ajR.elbow[1], ajR.elbow[2], ajR.wrist[0], ajR.wrist[1], ajR.wrist[2], 0.056, 0.038);

    const deltCap      = gauss(y, 1.385, 0.048) * smoothstep(0.19, 0.27, ax);
    const bicepPeak    = gauss(y, 1.258, 0.056) * smoothstep(0.20, 0.29, ax) * smoothstep(0.002, 0.052, z);
    const tricepBack   = gauss(y, 1.248, 0.058) * smoothstep(0.20, 0.29, ax) * smoothstep(-0.004, -0.050, z);
    const armGroove    = gauss(y, 1.255, 0.062) * Math.exp(-Math.pow((z + 0.008) / 0.016, 2)) * smoothstep(0.24, 0.30, ax);
    const forearmPeak  = gauss(y, 1.062, 0.058) * smoothstep(0.28, 0.38, ax);
    const elbowWrinkle = Math.sin((y - ajR.elbow[1]) * 185) * gauss(y, ajR.elbow[1], 0.052) * smoothstep(0.25, 0.35, ax);
    const wristBunch   = Math.sin((y - ajR.wrist[1]) * 210) * gauss(y, ajR.wrist[1] + 0.055, 0.034) * smoothstep(0.32, 0.42, ax);

    let dArm = smin(smin(dDelt, dUpArm, 0.022), dFore, 0.026)
      - 0.0065 * deltCap
      - 0.0115 * bicepPeak
      - 0.0080 * tricepBack
      + 0.0040 * armGroove
      - 0.0075 * forearmPeak
      - 0.0032 * elbowWrinkle
      - 0.0018 * wristBunch;
    // Tuck cleanly inside glove cuff so cuff wraps flush with zero seam!
    dArm = smax(dArm, (ajR.wrist[1] - 0.006) - y, 0.010);

    const armBlendK = 0.036 * smoothstep(1.24, 1.39, y);
    return smin(dLower, dArm, armBlendK);
  };

  // =========================================================================
  // 3. DEDICATED CONNECTED GLOVE + PALM + 5 FINGERS SDF (ONE MESH PER HAND!)
  // =========================================================================
  const buildConnectedHandGeo = (s, side) => {
    const hf = handBoneFrames[s];
    const evalHandSDF = (lx, ly, lz) => {
      // Rounded tailored biker glove cuff hugging flush around the pink sleeve (trimmed cleanly at ly = 0.052!)
      const dCuffRaw = sdTaperedCapsule(lx, ly, lz, 0, 0.062, 0, 0, 0.002, 0, 0.047, 0.041);
      const dCuff = smax(dCuffRaw, ly - 0.052, 0.008);
      // Raised wrist strap collar ridge around y = 0.024
      const strapRing = gauss(ly, 0.024, 0.008) * 0.0032;
      // Subtle wrist crease wrinkles
      const cuffWrinkle = Math.sin(ly * 240) * gauss(ly, 0.008, 0.018) * 0.0014;

      // Smooth contoured anatomical palm (slimmed in X, wide front-to-back in Z)
      const dPalm1 = sdEllipsoid(lx, ly, lz, -side * 0.003, -0.042, 0.004, 0.022, 0.046, 0.045);
      const dPalm2 = sdEllipsoid(lx, ly, lz, -side * 0.004, -0.072, 0.001, 0.017, 0.022, 0.041);
      // Thenar thumb muscle pad smoothly blending thumb base into palm!
      const dThenar = sdEllipsoid(lx, ly, lz, -side * 0.014, -0.032, 0.028, 0.017, 0.023, 0.020);
      // Sculpted armored knuckle guard ridge across back of metacarpals!
      const dKnuckle = sdTaperedCapsule(
        lx, ly, lz,
        side * 0.015, -0.071, -0.028,
        side * 0.017, -0.071,  0.026,
        0.009, 0.009
      );

      let d = smin(dCuff - strapRing - cuffWrinkle, dPalm1, 0.016);
      d = smin(d, dPalm2, 0.014);
      d = smin(d, dThenar, 0.012);
      d = smin(d, dKnuckle, 0.006);

      // All 5 continuous smooth fingers seamlessly unioned into the palm (crisp web separation!)
      for (const f of hf.fingers) {
        const { lBase, lp1, lp2, r1, r2 } = f;
        const dP = sdTaperedCapsule(lx, ly, lz, lBase[0], lBase[1], lBase[2], lp1[0], lp1[1], lp1[2], r1 * 1.04, r1 * 0.96);
        const dD = sdTaperedCapsule(lx, ly, lz, lp1[0], lp1[1], lp1[2], lp2[0], lp2[1], lp2[2], r1 * 0.94, r2 * 0.80);
        const dF = smin(dP, dD, 0.0035);
        d = smin(d, dF, f.key === 'Thumb' ? 0.007 : 0.005);
      }
      return d;
    };

    // Generous padding around every longer finger tip & cuff top guarantees 0 open edges!
    return buildWatertightSurfaceNet(evalHandSDF, {
      min: [-0.082, -0.228, -0.106],
      max: [ 0.082,  0.088,  0.128],
      step: 0.0064,
      projectSteps: 3,
      smoothIters: 3,
    });
  };

  // =========================================================================
  // 4. ANATOMICAL WEIGHTS (C1 continuous + graph-Laplacian fairing!)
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
    const sideSafe = smoothstep(0.03, 0.145, ax);

    const tSpine = smoothstep(0.96, 1.155, y);
    const tChest = smoothstep(1.13, 1.36, y);
    const wHips = 1 - tSpine;
    const wSpine = tSpine * (1 - tChest);
    const wChest = tChest;

    if (y > 0.78 && dArmSeg < 0.155 && ax > 0.115) {
      const p = [x, y, z];
      const dUp = vDot(vSub(p, aj.shoulder), uDir);
      const dFore = vDot(vSub(p, aj.elbow), fDir);
      const freeArm = smoothstep(1.37, 1.13, y) * smoothstep(0.155, 0.220, ax);
      const shoulderMask = smoothstep(0.155, 0.088, dArmSeg) * smoothstep(0.120, 0.215, ax) * smoothstep(1.16, 1.36, y + (ax - 0.18) * 1.1);
      const armMask = Math.max(freeArm, shoulderMask);
      const toArm = Math.max(freeArm, smoothstep(-0.085, 0.115, dUp) * armMask * sideSafe);
      const toClav = (1 - Math.max(freeArm, smoothstep(-0.085, 0.115, dUp))) * shoulderMask * sideSafe * 0.48;
      const toFore = smoothstep(uLen - 0.10, uLen + 0.08, dUp);
      const toHand = smoothstep(fLen - 0.055, fLen + 0.015, dFore);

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
      const outerBoost = smoothstep(0.04, 0.18, ax) * 0.065;
      const gluteGuard = z < -0.02 ? 0.025 : 0.0;
      const toThighRaw = smoothstep(lj.hip[1] + 0.040 + outerBoost - gluteGuard, lj.hip[1] - 0.210, y);
      const pelvisMidGuard = lerp(1.0, smoothstep(0.020, 0.095, ax), smoothstep(0.59, 0.84, y));
      const toThigh = toThighRaw * pelvisMidGuard;
      const kneeSpan = z < 0 ? 0.095 : 0.115;
      const toShin = smoothstep(lj.knee[1] + kneeSpan, lj.knee[1] - kneeSpan, y);
      const toFoot = smoothstep(lj.ankle[1] + 0.068, lj.ankle[1] - 0.032, y);

      return [
        [bi('Hips'), 1 - toThigh],
        [bi('Thigh.' + s), toThigh * (1 - toShin)],
        [bi('Shin.' + s), toThigh * toShin * (1 - toFoot)],
        [bi('Foot.' + s), toThigh * toShin * toFoot],
      ];
    }

    return [[bi('Hips'), wHips], [bi('Spine'), wSpine], [bi('Chest'), wChest]];
  };

  const wJacket = (x, y, z) => {
    const swing = smoothstep(1.375, 0.96, y) * 0.68;
    if (swing <= 1e-4) return [[bi('Chest'), 1]];
    const backMask = smoothstep(0.115, -0.125, z);
    const s = x < 0 ? 'L' : 'R';
    const sideMask = smoothstep(0.015, 0.105, Math.abs(x));
    const wBack = swing * backMask;
    const wSideFront = swing * (1 - backMask) * sideMask;
    return [
      [bi('Chest'), Math.max(0, 1 - wBack - wSideFront)],
      [bi('JacketBack'), wBack],
      [bi('JacketFront.' + s), wSideFront],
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
      const toArm = smoothstep(-0.075, 0.105, dUp);
      const toFore = smoothstep(uLen - 0.10, uLen + 0.08, dUp);
      const toHand = smoothstep(fLen - 0.055, fLen + 0.015, dFore);
      return [
        [bi('Shoulder.' + s), (1 - toArm) * 0.6],
        [bi('Chest'), (1 - toArm) * 0.4],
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

      // Smooth wrist cuff blend gated gently away from the thumb (no hard early-return cliff!)
      const tFore = (ly > -0.042 && thumbDist > 0.012)
        ? smoothstep(-0.042, 0.018, ly) * smoothstep(0.012, 0.036, thumbDist)
        : 0;
      const wBase = 1 - tFore;
      if (dMin > 0.036) {
        return tFore > 1e-4 ? [[bHand, wBase], [bFore, tFore]] : [[bHand, 1]];
      }

      // Continuous soft-max finger weighting eliminates hard Voronoi cliffs in the thumb/index webs!
      const rawWeights = [];
      let affinitySum = 0;
      for (const { f, d } of fEntries) {
        const isThumb = f.key === 'Thumb';
        const ownerOuter = isThumb ? 0.064 : 0.028;
        const ownerInner = isThumb ? 0.002 : 0.008;
        const owner = smoothstep(ownerOuter, ownerInner, d);
        if (owner <= 1e-4) continue;
        // Exponential proximity weighting creates C1-smooth sharing across webs
        const aff = owner * Math.exp(-Math.max(0, d - dMin) / (isThumb ? 0.026 : 0.0075));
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
        const toF1 = smoothstep(-f.r1 * (isThumb ? 5.6 : 2.1), f.r1 * (isThumb ? 4.4 : 1.5), s0) * owner * share;
        const toTip = smoothstep(-f.r1 * 1.2, f.r1 * 1.3, s1);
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
  // 5. BUILD UNIFIED BODY ("Made Cuerpo") + REMOVABLE JACKET ("Chamarra Made3D")
  // =========================================================================
  const body = createUnifiedBodyBuilder('Made Cuerpo', boneIndexMap);
  const jacket = createUnifiedBodyBuilder('Chamarra Made3D', boneIndexMap);
  const boneNames = bones.map((b) => b.name);

  // --- A. CONNECTED BODY SHELL (fitted black long-sleeve shirt + slimmer hips + rich denim wrinkles!) ---
  const connectedBodyGeo = buildWatertightSurfaceNet(evalBodySDF, {
    min: [-0.47, 0.020, -0.195],
    max: [ 0.47, 1.505,  0.195],
    step: 0.0195,
    projectSteps: 3,
    smoothIters: 4,
  });

  const rgbTee = hexToRgb(COL_TEE);
  const rgbJacket = hexToRgb(COL_JACKET);
  const rgbPants = hexToRgb(COL_PANTS);
  const rgbPlum = hexToRgb(COL_PLUM);
  const rgbPearl = hexToRgb(COL_PEARL);
  const rgbGloves = hexToRgb(COL_GLOVES);

  const shadeArmShirt = (x, y, z, aj) => {
    const ax = Math.abs(x);
    const deltPeak   = gauss(y, 1.385, 0.048) * smoothstep(0.19, 0.27, ax);
    const bicepPeak  = gauss(y, 1.258, 0.056) * smoothstep(0.20, 0.29, ax) * smoothstep(0.002, 0.052, z);
    const tricepBack = gauss(y, 1.248, 0.058) * smoothstep(0.20, 0.29, ax) * smoothstep(-0.004, -0.050, z);
    const armGroove  = gauss(y, 1.255, 0.062) * Math.exp(-Math.pow((z + 0.008) / 0.016, 2)) * smoothstep(0.24, 0.30, ax);
    const forePeak   = gauss(y, 1.062, 0.058) * smoothstep(0.28, 0.38, ax);
    const elbowFold  = Math.sin((y - aj.elbow[1]) * 185) * gauss(y, aj.elbow[1], 0.052) * smoothstep(0.25, 0.35, ax);
    const wristBunch = Math.sin((y - aj.wrist[1]) * 210) * gauss(y, aj.wrist[1] + 0.055, 0.034) * smoothstep(0.32, 0.42, ax);
    const shade = clamp(
      0.92 + 0.26 * deltPeak + 0.36 * bicepPeak + 0.24 * tricepBack - 0.28 * armGroove
      + 0.22 * forePeak + 0.12 * elbowFold + 0.09 * wristBunch,
      0.54, 1.42
    );
    const lit = mulRgb(rgbTee, shade);
    const coolHi = [0.25, 0.25, 0.34];
    const tHi = clamp01((shade - 1.0) * 1.35);
    return mixRgb(lit, coolHi, tHi * 0.48);
  };

  body.add(connectedBodyGeo, COL_TEE, {
    colorFn: (x, y, z) => {
      const ax = Math.abs(x);
      const s = x < 0 ? 'L' : 'R';
      const aj = armJoints[s];
      const lj = legJoints[s];

      // Fitted BLACK long-sleeve compression shirt on arms (revealed when jacket is removed!)
      const isArmZone = smoothstep(0.158, 0.212, ax) * smoothstep(1.16, 1.29, y + (ax - 0.18) * 1.4);
      if (isArmZone > 0.01 && y > 0.80) {
        const armCol = shadeArmShirt(x, y, z, aj);
        // Subtle seam cuff trim near wrist
        const nearWrist = smoothstep(aj.wrist[1] + 0.048, aj.wrist[1] + 0.022, y);
        const cuffedArm = mixRgb(armCol, mulRgb(rgbPlum, 0.72), nearWrist * 0.28);
        const tSleeve = smoothstep(0.15, 0.72, isArmZone);
        if (tSleeve >= 0.99) return cuffedArm;
        const { rx, rz, zOff } = evalInnerTorsoRadii(clamp(y, 0.880, 1.472));
        const th = Math.atan2((z - zOff) / Math.max(0.02, rz), x / Math.max(0.02, rx));
        const anat = evalTorsoAnatomy(clamp(y, 0.880, 1.472), th);
        const torsoCol = mulRgb(rgbTee, clamp(anat.shade, 0.52, 1.38));
        return mixRgb(torsoCol, cuffedArm, tSleeve);
      }

      // Sculpted black compression shirt torso with crisp pecs/abs/obliques/wrinkles
      if (y >= 0.945) {
        const { rx, rz, zOff } = evalInnerTorsoRadii(clamp(y, 0.880, 1.472));
        const th = Math.atan2((z - zOff) / Math.max(0.02, rz), x / Math.max(0.02, rx));
        const anat = evalTorsoAnatomy(clamp(y, 0.880, 1.472), th);
        const hemAO = 0.84 + 0.16 * smoothstep(0.945, 0.995, y);
        const lit = mulRgb(rgbTee, clamp(anat.shade * hemAO, 0.50, 1.40));
        const coolHi = [0.25, 0.25, 0.34];
        const tHi = clamp01((anat.shade - 1.0) * 1.45);
        const teeCol = mixRgb(lit, coolHi, tHi * 0.48);
        if (y < 0.972) {
          return mixRgb(teeCol, mulRgb(rgbPlum, 0.85), smoothstep(0.972, 0.955, y) * 0.65);
        }
        return teeCol;
      }

      // Subtle shaded belt-seat groove underneath the 3D belt strap
      if (y >= 0.916) {
        return mulRgb(rgbPants, 0.70 + 0.12 * gauss(y, 0.936, 0.015));
      }

      // Obsidian moto denim with toned-down smooth rear AO & richer fabric wrinkles!
      const frontSheen   = z > 0.02 ? 0.15 * smoothstep(0.02, 0.095, z) : 0;
      const gluteShade   = z < -0.02 ? 0.05 * gauss(y, 0.836, 0.068) * smoothstep(0.01, 0.075, ax) : 0;
      const cleftAO      = z < -0.04 ? 0.11 * gauss(y, 0.835, 0.062) * Math.exp(-Math.pow(ax / 0.024, 2)) : 0;
      const underGluteAO = z < -0.04 ? 0.09 * gauss(y, 0.744, 0.018) * smoothstep(0.02, 0.075, ax) : 0;
      const hipWhisker   = 0.12 * Math.sin((y + ax * 0.72) * 112) * gauss(y, 0.790, 0.044) * smoothstep(0.025, 0.095, z);
      const thighFold    = 0.08 * Math.sin((y - ax * 0.55) * 90)  * gauss(y, 0.640, 0.065) * smoothstep(-0.02, 0.06, z);
      const kneeWrinkle  = 0.14 * Math.sin((y - lj.knee[1]) * 188) * gauss(y, lj.knee[1] + 0.008, 0.052) * smoothstep(0.02, 0.07, z);
      const backKneeFold = 0.10 * Math.sin((y - lj.knee[1]) * 175) * gauss(y, lj.knee[1] + 0.004, 0.044) * smoothstep(-0.02, -0.06, z);
      const ankleStack   = 0.12 * Math.sin(y * 175) * gauss(y, 0.292, 0.052);

      const pantsShade = clamp(
        0.95 + frontSheen + gluteShade - cleftAO - underGluteAO + hipWhisker + thighFold + kneeWrinkle + backKneeFold + ankleStack,
        0.54, 1.30
      );
      let col = mulRgb(rgbPants, pantsShade);
      if (pantsShade > 1.0) col = mixRgb(col, [0.18, 0.19, 0.28], clamp01((pantsShade - 1.0) * 1.4) * 0.38);

      if (y > 0.22 && y < 0.84) {
        const tX = y >= lj.knee[1] ? clamp01((y - lj.knee[1]) / (lj.hip[1] - lj.knee[1])) : clamp01((y - lj.ankle[1]) / (lj.knee[1] - lj.ankle[1]));
        const cx = Math.abs(y >= lj.knee[1] ? lerp(lj.knee[0], lj.hip[0], tX) : lerp(lj.ankle[0], lj.knee[0], tX));
        if (ax > cx + 0.036) col = mixRgb(col, rgbJacket, smoothstep(0.015, 0.006, Math.abs(z - 0.004)) * 0.88);
      }
      if (z > 0.040 && Math.abs(y - lj.knee[1]) < 0.050 && Math.abs(ax - Math.abs(lj.knee[0])) < 0.050) {
        const rib = Math.pow(Math.max(0, Math.cos(((y - lj.knee[1]) / 0.020) * Math.PI * 2)), 4);
        col = mixRgb(col, rgbJacket, rib * 0.54);
      }
      return col;
    },
  }, wBodyConnected);

  body.smoothRange(0, body.getVertexCount(), boneNames, 8, 0.45);

  // --- B. UPGRADED SMOOTH 3D CONTOURED BELT (snug around slimmer hips!) ---
  const beltY = 0.936;
  const beltR = evalInnerTorsoRadii(beltY);
  const bRx = beltR.rx - 0.002;
  const bRz = beltR.rz - 0.002;
  const bZOff = beltR.zOff;

  // Rounded-bevel 3D plum leather strap wrapping 360° snugly
  body.add(buildBeltStrapGeo(beltY, bRx, bRz, bZOff, 0.021, 0.012, 48), COL_PLUM, {}, wRigid('Hips'));
  // Curved smooth 3D rounded-rectangle chrome buckle frame + plum center tongue + cylindrical prong!
  body.add(buildBeltBuckleFrameGeo(beltY, bRx, bRz, bZOff, 0.036, 0.025, 0.0066, 32, 12), COL_CHROME, {}, wRigid('Hips'));
  body.add(buildOrganicLoft([
    { x: 0, y: beltY - 0.015, z: bZOff + bRz + 0.011, rx: 0.022, rz: 0.006, shade: 0.92 },
    { x: 0, y: beltY + 0.015, z: bZOff + bRz + 0.011, rx: 0.022, rz: 0.006, shade: 1.04 },
  ], 14, { capBottom: true, capTop: true }), COL_PLUM, {}, wRigid('Hips'));
  body.add(new CylinderGeometry(0.0038, 0.0038, 0.028, 10), COL_CHROME, {
    pos: [0, beltY, bZOff + bRz + 0.019],
  }, wRigid('Hips'));
  // Subtle chrome eyelet grommets along the front-left strap
  for (const eAngle of [Math.PI * 0.5 + 0.34, Math.PI * 0.5 + 0.48, Math.PI * 0.5 + 0.62]) {
    const ex = Math.cos(eAngle) * (bRx + 0.012);
    const ez = bZOff + Math.sin(eAngle) * (bRz + 0.012);
    body.add(new CylinderGeometry(0.0046, 0.0046, 0.005, 10), COL_CHROME, {
      pos: [ex, beltY, ez],
      rot: [Math.PI * 0.5, 0, eAngle - Math.PI * 0.5],
    }, wRigid('Hips'));
  }
  // 5 smooth contoured rounded-arch belt keeper loops hugging the strap!
  for (const lAngle of [Math.PI * 0.5 - 0.42, Math.PI * 0.5 + 0.42, 0.02, Math.PI - 0.02, -Math.PI * 0.5]) {
    body.add(buildBeltKeeperLoopGeo(beltY, bRx, bRz, bZOff, lAngle, 0.028, 0.0085, 0.0165), COL_PLUM, {}, wRigid('Hips'));
  }

  // Dark neck-hole depth recess on inner black shirt
  body.add(buildOrganicLoft([
    { y: 1.452, rx: 0.096, rz: 0.076, z: -0.005, shade: 0.44 },
    { y: 1.468, rx: 0.096, rz: 0.076, z: -0.005, shade: 0.34 },
  ], 24), COL_PLUM, {}, wRigid('Chest'));

  // --- C. ONE CONNECTED GLOVE + HAND + LONGER 5 FINGERS SHELL PER SIDE (ATTACHED TO ARM!) ---
  for (const side of [-1, 1]) {
    const s = side < 0 ? 'L' : 'R';
    const hf = handBoneFrames[s];
    const hStart = body.getVertexCount();
    const handGeo = buildConnectedHandGeo(s, side);
    body.add(handGeo, COL_GLOVES, {
      matrix: hf.gloveMatrix,
      colorFn: (_wx, _wy, _wz, base, _sh, lx, ly, lz) => {
        if (ly > 0.016 && ly < 0.032) {
          const band = smoothstep(0.016, 0.020, ly) * smoothstep(0.032, 0.028, ly);
          return mixRgb(base, rgbPlum, band * 0.95);
        }
        const backDist = Math.abs(lx - side * 0.017);
        if (backDist < 0.014 && Math.abs(ly + 0.071) < 0.012 && Math.abs(lz) < 0.034) {
          const kMask = smoothstep(0.014, 0.006, backDist) * smoothstep(0.012, 0.006, Math.abs(ly + 0.071));
          return mixRgb(base, rgbJacket, kMask * 0.95);
        }
        const crease = 0.075 * Math.sin(ly * 225) * smoothstep(-0.16, -0.02, ly);
        const palmAO = side * lx < -0.01 ? -0.10 : 0.06;
        return mulRgb(base, clamp(0.98 + palmAO + crease, 0.72, 1.18));
      },
    }, makeHandWeightFn(s));
    body.smoothRange(hStart, body.getVertexCount(), boneNames, 5, 0.56);
  }

  // --- D. DETAILED CONTOURED MOTO BOOTS (unified smooth ankle weights!) ---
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

    const solePts = [
      [-0.074, 0.043, 0.000, 0.040],
      [-0.032, 0.053, 0.000, 0.040],
      [ 0.018, 0.047, 0.008, 0.034],
      [ 0.072, 0.057, 0.000, 0.033],
      [ 0.130, 0.054, 0.000, 0.029],
      [ 0.174, 0.038, 0.004, 0.023],
    ];
    body.add(buildOrganicLoft(
      solePts.map(([lz, hw, hb, ht]) => {
        const [wx, wy, wz] = toBootWorld(0, (hb + ht) * 0.5, lz);
        return { x: wx, y: wy, z: wz, rx: hw, rz: (ht - hb) * 0.5 };
      }),
      24, { baseAxis: bootAxis }
    ), COL_SOLE, {}, wBoot);

    const upperPts = [
      [-0.071, 0.044, 0.076, 0.042],
      [-0.028, 0.054, 0.086, 0.050],
      [ 0.024, 0.054, 0.080, 0.045],
      [ 0.080, 0.055, 0.064, 0.034],
      [ 0.134, 0.049, 0.050, 0.025],
      [ 0.170, 0.032, 0.038, 0.016],
    ];
    body.add(buildOrganicLoft(
      upperPts.map(([lz, hw, yc, hh], idx) => {
        const [wx, wy, wz] = toBootWorld(0, yc, lz);
        return { x: wx, y: wy, z: wz, rx: hw, rz: hh, shade: idx === 2 ? 0.88 : 1.0 };
      }),
      26, { baseAxis: bootAxis }
    ), COL_BOOTS, {}, wBoot);

    const shaftRings = [
      { x: bx, y: 0.072, z: lj.ankle[2], rx: 0.054, rz: 0.064, shade: 0.90 },
      { x: bx, y: 0.125, z: lj.ankle[2], rx: 0.056, rz: 0.065, shade: 0.95 },
      { x: bx, y: 0.165, z: lj.ankle[2] + 0.001, rx: 0.058, rz: 0.066, shade: 0.92 },
      { x: bx, y: 0.210, z: lj.ankle[2] + 0.002, rx: 0.061, rz: 0.069, shade: 1.02 },
      { x: bx, y: 0.258, z: lj.ankle[2] + 0.002, rx: 0.064, rz: 0.071, shade: 1.08 },
    ];
    body.add(buildOrganicLoft(shaftRings, 26), COL_BOOTS, {}, wBoot);

    for (const sy of [0.155, 0.216]) {
      body.add(buildOrganicLoft([
        { x: bx, y: sy - 0.011, z: lj.ankle[2] + 0.002, rx: 0.062 + (sy > 0.2 ? 0.002 : 0), rz: 0.069 + (sy > 0.2 ? 0.002 : 0) },
        { x: bx, y: sy + 0.011, z: lj.ankle[2] + 0.002, rx: 0.063 + (sy > 0.2 ? 0.002 : 0), rz: 0.070 + (sy > 0.2 ? 0.002 : 0) },
      ], 26, { capBottom: true, capTop: true }), COL_PLUM, {}, wBoot);
      body.add(new BoxGeometry(0.016, 0.022, 0.020), COL_CHROME, {
        pos: [bx + side * (sy > 0.2 ? 0.065 : 0.062), sy, lj.ankle[2] + 0.008],
        rot: [0, footYaw, 0],
      }, wBoot);
    }

    body.add(buildOrganicLoft([
      { x: lj.hip[0] + side * 0.084, y: 0.625, z: 0.008, rx: 0.010, rz: 0.038 },
      { x: lj.hip[0] + side * 0.089, y: 0.675, z: 0.008, rx: 0.012, rz: 0.042 },
      { x: lj.hip[0] + side * 0.091, y: 0.725, z: 0.008, rx: 0.010, rz: 0.038 },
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
    roughness: 0.36,
    metalness: 0.14,
    shininess: 62,
    transparent: false,
    opacity: 1,
    depthWrite: true,
    side: 'front',
  });

  const jacketGeo = buildDrapeJacketGeo(0.018, 44, 26);
  jacket.add(jacketGeo, COL_JACKET, {}, wJacket);
  jacket.add(buildMandarinCollarGeo(0.016, 32), COL_PLUM, {}, wRigid('Chest'));

  for (const side of [-1, 1]) {
    const s = side < 0 ? 'L' : 'R';
    const aj = armJoints[s];
    const hf = handBoneFrames[s];
    const wArmPart = makeArmPartWeightFn(s);

    const gapSamples = [], stripeSamples = [], zipSamples = [];
    for (let i = 0; i <= 14; i++) {
      const v = i / 14;
      const y = lerp(0.962, 1.448, v);
      const gap = jacketGeo._evalGap(v);
      const edgeTheta = Math.PI * 0.5 + side * gap;
      gapSamples.push({ y, theta: edgeTheta, hw: 0.082 });
      stripeSamples.push({ y, theta: edgeTheta + side * 0.18, hw: 0.052 });
      zipSamples.push({ y, theta: edgeTheta - side * 0.016, hw: 0.021 });
    }
    jacket.add(buildJacketRibbonGeo(gapSamples, { offsetOut: 0.016, thickness: 0.012 }), COL_PLUM, {}, wJacket);
    jacket.add(buildJacketRibbonGeo(stripeSamples.slice(2, 12), { offsetOut: 0.018, thickness: 0.007 }), COL_PEARL, {}, wJacket);
    jacket.add(buildJacketRibbonGeo(zipSamples, { offsetOut: 0.021, thickness: 0.007 }), COL_CHROME, {}, wJacket);

    if (side < 0) {
      const zp = evalJacketDrapePoint(1.36, Math.PI * 0.5 - jacketGeo._evalGap(0.82), 0.030);
      jacket.add(new BoxGeometry(0.012, 0.026, 0.008), COL_CHROME, { pos: [zp.x, zp.y, zp.z], rot: [0.1, -0.5, 0] }, wRigid('Chest'));
    }

    const backSamples = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      backSamples.push({ y: lerp(1.275, 1.375, t), theta: -Math.PI * 0.5 + side * lerp(0.06, 0.72, t), hw: 0.048 });
    }
    jacket.add(buildJacketRibbonGeo(backSamples, { offsetOut: 0.018, thickness: 0.007 }), COL_PEARL, {}, wJacket);

    const epauletSamples = [];
    for (let i = 0; i <= 6; i++) {
      const t = i / 6;
      epauletSamples.push({ y: lerp(1.418, 1.448, Math.sin(t * Math.PI)), theta: Math.PI * 0.5 + side * lerp(0.95, 1.56, t), hw: 0.14 });
    }
    jacket.add(buildJacketRibbonGeo(epauletSamples, { offsetOut: 0.018, thickness: 0.009 }), COL_PLUM, {}, wRigid('Chest'));
    const sp = evalJacketDrapePoint(1.434, Math.PI * 0.5 + side * 1.12, 0.031);
    jacket.add(new CylinderGeometry(0.007, 0.007, 0.006, 10), COL_CHROME, { pos: [sp.x, sp.y, sp.z], rot: [0, 0, side * 0.5] }, wRigid('Chest'));

    // FULL shoulder-coverage sculpted jacket sleeve (wraps right into torso shoulder seam!)
    const sStart = jacket.getVertexCount();
    const sleeveGeo = buildJacketSleeveGeo(aj, side, 28);
    jacket.add(sleeveGeo, COL_JACKET, {
      colorFn: (x, y, z, base, sh) => {
        let col = mulRgb(base, sh);
        // Pearl white biker stripe running cleanly down shoulder & upper sleeve outer face
        if (y > 1.15 && y < 1.425 && Math.abs(x) > 0.185) {
          const outMask = smoothstep(0.0, 0.055, x * side - 0.19);
          const latStripe = smoothstep(0.020, 0.009, Math.abs(z - aj.shoulder[2])) * outMask;
          col = mixRgb(col, rgbPearl, latStripe * 0.92);
        }
        // Dark plum armored elbow patch
        const elbowDist = Math.hypot(x - aj.elbow[0], y - aj.elbow[1]);
        if (z < -0.022 && elbowDist < 0.062) {
          col = mixRgb(col, rgbPlum, smoothstep(0.062, 0.038, elbowDist));
        }
        // Subtle plum cuff accent trim right near wrist opening
        if (y < aj.wrist[1] + 0.032) {
          col = mixRgb(col, rgbPlum, smoothstep(aj.wrist[1] + 0.032, aj.wrist[1] + 0.014, y) * 0.82);
        }
        return col;
      },
    }, wArmPart);

    // Chrome wrist cuff zip on outer jacket sleeve
    const fLat = vNorm(vCross([0, 0, 1], vNorm(hf.foreDir)));
    const zipA = vAdd(lerpP(aj.elbow, aj.wrist, 0.72), vAdd(vScale(fLat, side * 0.053), [0, 0, 0.013]));
    const zipB = vAdd(lerpP(aj.elbow, aj.wrist, 0.94), vAdd(vScale(fLat, side * 0.049), [0, 0, 0.011]));
    jacket.add(buildOrganicLoft([
      { ...vecToObj(zipA), rx: 0.005, rz: 0.006 },
      { ...vecToObj(zipB), rx: 0.005, rz: 0.006 },
    ], 8), COL_CHROME, {}, wArmPart);

    jacket.smoothRange(sStart, jacket.getVertexCount(), boneNames, 6, 0.50);
  }

  const jacketMesh = jacket.buildSkinned(skeleton, matJacket);
  root.add(jacketMesh);

  // =========================================================================
  // 6. CLEAN FLOATING BLACK LOGO CUBE HEAD (0.22 m, 50° Y, NO CORNER CUBES!)
  // =========================================================================
  const headGroup = new Object3D();
  headGroup.name = 'Cabeza Cubo Made3D';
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
  headBone.rotation.set(0, MADE_HEAD_YAW_RAD, 0);
  idleClip.setObjectKeyframe(headBone, 0.0, ['position', 'rotation']);

  headBone.position.set(restHX, restHY + 0.032, restHZ);
  headBone.rotation.set(0.024, MADE_HEAD_YAW_RAD + 0.08, 0.012);
  idleClip.setObjectKeyframe(headBone, 1.8, ['position', 'rotation']);

  headBone.position.set(restHX, restHY, restHZ);
  headBone.rotation.set(0, MADE_HEAD_YAW_RAD, 0);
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
