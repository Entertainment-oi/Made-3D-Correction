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

// Smooth polynomial union / difference for organic continuous anatomy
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

/**
 * Converts right-handed orthonormal column vectors (X, Y, Z) into a Quat.
 */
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

  drawPoly([
    [21.61, 26],
    [32, 32],
    [32, 44],
    [21.61, 38],
  ]);
  drawPoly([
    [32, 32],
    [42.39, 26],
    [42.39, 38],
    [32, 44],
  ]);
  drawPoly([
    [32, 20],
    [42.39, 26],
    [32, 32],
    [21.61, 26],
  ]);
  ctx.restore();

  const tex = new Texture(cv);
  tex.name = 'Logo Made3D (Cabeza)';
  tex.flipY = false;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Computes signed volume of a closed indexed triangle mesh.
 * Negative volume indicates inverted (inside-out) winding.
 */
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
 * Applies shrink-free Taubin smoothing to any indexed triangle mesh for buttery smooth contours.
 */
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
      nbrSums[u3] += positions[v3];
      nbrSums[u3 + 1] += positions[v3 + 1];
      nbrSums[u3 + 2] += positions[v3 + 2];
      nbrCnts[u]++;
      nbrSums[v3] += positions[u3];
      nbrSums[v3 + 1] += positions[u3 + 1];
      nbrSums[v3 + 2] += positions[u3 + 2];
      nbrCnts[v]++;
    }
    for (let i = 0; i < n; i++) {
      const c = nbrCnts[i];
      if (!c) continue;
      const i3 = i * 3;
      const inv = 1 / c;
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
 * Guarantees twist-free cross-sections and 100% outward-facing winding.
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
    let t = [
      (next.x || 0) - (prev.x || 0),
      (next.y || 0) - (prev.y || 0),
      (next.z || 0) - (prev.z || 0),
    ];
    if (vLen(t) < 1e-6) {
      t = r === 0 ? [0, 1, 0] : tangents[r - 1];
    }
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
      if (vLen(uProj) > 1e-5) {
        curU = vNorm(uProj);
      }
      curW = vNorm(vCross(curU, t));
      curT = t;
    }

    const cx = ring.x || 0;
    const cy = ring.y || 0;
    const cz = ring.z || 0;
    const v = r / Math.max(1, nRings - 1);

    for (let s = 0; s < stride; s++) {
      const uFrac = s / radialSegs;
      const theta = uFrac * Math.PI * 2;
      const ct = Math.cos(theta);
      const st = Math.sin(theta);

      let rx = ring.rx;
      let rz = ring.rz ?? ring.rx;
      let ox = 0;
      let oz = 0;
      let shade = ring.shade ?? 1;

      if (ring.eval) {
        const res = ring.eval(theta, ct, st, r, v);
        if (res.rx !== undefined) rx = res.rx;
        if (res.rz !== undefined) rz = res.rz;
        if (res.ox !== undefined) ox = res.ox;
        if (res.oz !== undefined) oz = res.oz;
        if (res.shade !== undefined) shade *= res.shade;
      }

      const lx = ct * rx + ox;
      const lz = st * rz + oz;
      positions.push(
        cx + curU[0] * lx + curW[0] * lz,
        cy + curU[1] * lx + curW[1] * lz,
        cz + curU[2] * lx + curW[2] * lz
      );
      uvs.push(uFrac, v);
      shades.push(shade);
    }
  }

  for (let r = 0; r < nRings - 1; r++) {
    for (let s = 0; s < radialSegs; s++) {
      const a = r * stride + s;
      const b = a + 1;
      const c = (r + 1) * stride + s;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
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
      const i0 = base + s;
      const i1 = base + s + 1;
      if (flip) indices.push(centerIdx, i0, i1);
      else indices.push(centerIdx, i1, i0);
    }
  };
  if (capBottom) addCap(0, true);
  if (capTop) addCap(nRings - 1, false);

  if (capBottom && capTop) {
    ensureOutwardWinding(positions, indices);
  }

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
 * Evaluates the fitted inner torso cross-section radii at height y (for anatomical compression shirt).
 */
function evalInnerTorsoRadii(y) {
  const knots = [
    // [y, rx, rz, zOff]
    [0.880, 0.178, 0.118, -0.005],
    [0.935, 0.156, 0.105, -0.003],
    [0.990, 0.132, 0.092, -0.001],
    [1.045, 0.118, 0.084,  0.002], // sleek athletic waist inside open jacket
    [1.105, 0.130, 0.093,  0.004],
    [1.168, 0.152, 0.107,  0.006],
    [1.230, 0.178, 0.121,  0.008],
    [1.292, 0.197, 0.130,  0.010],
    [1.352, 0.209, 0.132,  0.009],
    [1.404, 0.208, 0.124,  0.004],
    [1.440, 0.184, 0.110, -0.001],
    [1.472, 0.106, 0.084, -0.005],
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
 * Evaluates anatomical surface relief (displacement + baked AO shade) on the fitted torso.
 * Smooth wide Gaussians keep muscles athletic and silky-smooth with zero pointy artifacts.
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

    // Pectorals (rounded lobes, soft under-pec crease, clean sternum valley)
    const pecY = gauss(y, 1.318, 0.056) * smoothstep(1.224, 1.266, y) * smoothstep(1.425, 1.372, y);
    const pecLobe = Math.exp(-Math.pow((absX - 0.44) / 0.35, 2));
    const pecFull = pecY * pecLobe * fMask;
    drFront += 0.025 * pecFull;
    shade += 0.30 * pecFull;

    const sternum = Math.exp(-Math.pow(absX / 0.145, 2)) * gauss(y, 1.314, 0.072) * fMask;
    drFront -= 0.011 * sternum;
    shade -= 0.36 * sternum;

    const underPec = gauss(y, 1.242, 0.018) * smoothstep(0.08, 0.36, absX) * smoothstep(0.86, 0.56, absX) * fMask;
    drFront -= 0.0085 * underPec;
    shade -= 0.32 * underPec;

    // Clavicles & suprasternal notch
    const clav = gauss(y, 1.414, 0.015) * smoothstep(0.14, 0.38, absX) * smoothstep(0.82, 0.56, absX) * fMask;
    drFront += 0.005 * clav;
    shade += 0.16 * clav;
    const notch = gauss(y, 1.422, 0.022) * Math.exp(-Math.pow(absX / 0.15, 2)) * fMask;
    drFront -= 0.005 * notch;
    shade -= 0.22 * notch;

    // Athletic Abdomen / Abs (3 soft horizontal pairs + linea alba + obliques)
    const absZone = smoothstep(0.955, 1.005, y) * smoothstep(1.235, 1.185, y) * fMask;
    const abCol = Math.exp(-Math.pow((absX - 0.20) / 0.175, 2));
    const abBellies = (
      gauss(y, 1.180, 0.023) * 0.90 +
      gauss(y, 1.118, 0.022) * 1.00 +
      gauss(y, 1.052, 0.024) * 0.92
    ) * abCol * absZone;
    drFront += 0.0085 * abBellies;
    shade += 0.22 * abBellies;

    const lineaAlba = Math.exp(-Math.pow(absX / 0.10, 2)) * absZone;
    drFront -= 0.005 * lineaAlba;
    shade -= 0.26 * lineaAlba;

    const abGrooves = (
      gauss(y, 1.150, 0.011) +
      gauss(y, 1.086, 0.011) +
      gauss(y, 1.018, 0.012)
    ) * abCol * absZone;
    drFront -= 0.0038 * abGrooves;
    shade -= 0.22 * abGrooves;

    const obliqueGroove = Math.exp(-Math.pow((absX - 0.48) / 0.14, 2)) * absZone;
    drFront -= 0.0045 * obliqueGroove;
    shade -= 0.18 * obliqueGroove;
  } else {
    const bMask = Math.pow(-st, 1.15);
    const spineGroove = Math.exp(-Math.pow(absX / 0.15, 2)) * smoothstep(0.95, 1.05, y) * smoothstep(1.45, 1.38, y) * bMask;
    drBack -= 0.008 * spineGroove;
    shade -= 0.24 * spineGroove;

    const scap = gauss(y, 1.345, 0.058) * Math.exp(-Math.pow((absX - 0.44) / 0.27, 2)) * bMask;
    drBack += 0.009 * scap;
    shade += 0.15 * scap;

    const lumbar = gauss(y, 1.045, 0.060) * bMask;
    drBack -= 0.006 * lumbar;
    shade -= 0.10 * lumbar;
  }

  drSide += 0.005 * gauss(y, 1.275, 0.075) * Math.pow(absX, 1.8);
  return { drFront, drBack, drSide, shade: clamp(shade, 0.60, 1.34) };
}

/**
 * Evaluates a point on the NATURAL STRAIGHT-DRAPING open-front biker jacket!
 * Unlike the fitted shirt underneath, the jacket hangs straight & relaxed from the
 * chest/shoulders over the waist down to the hip hem (NO waist pinching!).
 */
function evalJacketDrapePoint(y, theta, offsetOut = 0) {
  const ct = Math.cos(theta);
  const st = Math.sin(theta);

  // Straight relaxed moto-jacket hang (broad shoulders -> natural hang straight over waist/hips!)
  const knots = [
    // [y, rx, rz, zOff]
    [0.955, 0.200, 0.146,  0.002], // relaxed hip hem — does NOT cinch into waist!
    [1.025, 0.197, 0.145,  0.003],
    [1.095, 0.197, 0.145,  0.004], // hangs straight past the fitted waist!
    [1.175, 0.201, 0.146,  0.005],
    [1.260, 0.209, 0.148,  0.007],
    [1.345, 0.218, 0.147,  0.008],
    [1.410, 0.214, 0.136,  0.004],
    [1.454, 0.128, 0.098, -0.004], // clean collar opening
  ];

  let i = 0;
  while (i < knots.length - 2 && y > knots[i + 1][0]) i++;
  const k0 = knots[i], k1 = knots[i + 1];
  const rawT = clamp01((y - k0[0]) / Math.max(1e-5, k1[0] - k0[0]));
  const t = rawT * rawT * (3 - 2 * rawT);
  const rx = lerp(k0[1], k1[1], t);
  const rz = lerp(k0[2], k1[2], t);
  const zOff = lerp(k0[3], k1[3], t);

  // Subtle soft vertical leather drape folds (gentle & realistic, zero jagged creases)
  const vDrop = smoothstep(1.36, 0.96, y);
  const drapeWave = 0.0035 * Math.sin(theta * 3.0) * vDrop + 0.002 * Math.cos(theta * 5.0 + 0.4) * vDrop;

  // Gently curve the upper sides slightly forward/rounded around shoulders
  const squircle = 1 + 0.024 * Math.cos(4 * theta) * smoothstep(1.00, 1.32, y);

  const fx = ct * (rx * squircle + offsetOut + drapeWave);
  const fz = zOff + st * (rz * squircle + offsetOut + drapeWave * 0.7);
  return {
    x: fx,
    y,
    z: fz,
    shade: clamp(0.96 + 0.06 * Math.sin(theta * 3.0) * vDrop, 0.82, 1.12),
  };
}

/**
 * Thick open-front satin rose-pink biker jacket draping straight down over the waist.
 * Wide front opening clearly frames the sculpted black compression shirt underneath!
 */
function buildDrapeJacketGeo(thickness = 0.015, arcSegs = 40, ySteps = 22) {
  const yMin = 0.955;
  const yMax = 1.454;
  const cols = arcSegs + 1;
  const positions = [];
  const uvs = [];
  const shades = [];
  const indices = [];

  // Clean wide open front so sculpted chest, abs, and belt all show clearly!
  const evalGap = (v) => lerp(0.76, 0.84, smoothstep(0.0, 0.85, v));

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
        // Gentle tail drop at center back for authentic biker jacket silhouette
        const backCurve = Math.max(0, -Math.sin(theta)) * (1 - v) * 0.018;
        const y = yBase - backCurve;
        const pt = evalJacketDrapePoint(y, theta, offsetOut);
        const edgeShade = 0.88 + 0.12 * smoothstep(0, 0.12, Math.min(u, 1 - u));
        const vertShade = 0.88 + 0.16 * smoothstep(0.0, 0.72, v);
        positions.push(pt.x, pt.y, pt.z);
        uvs.push(u, vFlip ? 1 - v : v);
        shades.push(clamp(shadeMul * edgeShade * vertShade * pt.shade, 0.65, 1.16));
      }
    }
    return base;
  };

  const outerBase = writeLayer(thickness, false, 1.0);
  const innerBase = writeLayer(0, true, 0.62);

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

  ensureOutwardWinding(positions, indices);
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

/**
 * Conforming surface ribbon lying flush on the straight-draping jacket.
 */
function buildJacketRibbonGeo(samples, { offsetOut = 0.015, halfWidthRad = 0.052, thickness = 0.008 } = {}) {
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

  ensureOutwardWinding(positions, indices);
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
 * Conforming plum mandarin collar sitting cleanly around the top opening of the jacket.
 */
function buildMandarinCollarGeo(thickness = 0.014, arcSegs = 28) {
  const rings = [
    { y: 1.442, rx: 0.120, rz: 0.095, z: -0.004, gap: 0.80 },
    { y: 1.466, rx: 0.114, rz: 0.091, z: -0.004, gap: 0.85 },
    { y: 1.488, rx: 0.108, rz: 0.088, z: -0.004, gap: 0.90 },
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
        positions.push(
          Math.cos(th) * (rg.rx + offR),
          rg.y,
          rg.z + Math.sin(th) * (rg.rz + offR)
        );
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
  ensureOutwardWinding(positions, indices);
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
 * Extracts a single connected, watertight, smooth organic manifold mesh from an analytic SDF
 * using fast Surface Nets with exact zero-crossing gradient projection, Taubin fairing,
 * and mathematically verified outward winding!
 */
function buildConnectedBodySurfaceNet(evalSDF, {
  min = [-0.47, 0.055, -0.195],
  max = [0.47, 1.495, 0.195],
  step = 0.0175,
  projectSteps = 3,
  smoothIters = 4,
} = {}) {
  const nx = Math.ceil((max[0] - min[0]) / step) + 1;
  const ny = Math.ceil((max[1] - min[1]) / step) + 1;
  const nz = Math.ceil((max[2] - min[2]) / step) + 1;
  const slice = nx * ny;
  const field = new Float32Array(nx * ny * nz);

  // Evaluate SDF grid (super fast pure analytic math)
  for (let k = 0; k < nz; k++) {
    const z = min[2] + k * step;
    const zOff = k * slice;
    for (let j = 0; j < ny; j++) {
      const y = min[1] + j * step;
      const yOff = zOff + j * nx;
      for (let i = 0; i < nx; i++) {
        const x = min[0] + i * step;
        field[yOff + i] = evalSDF(x, y, z);
      }
    }
  }

  // 12 edges of unit cube (corner indices: c = dx + dy*2 + dz*4)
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
    const e = 0.0025;
    return [
      evalSDF(x + e, y, z) - evalSDF(x - e, y, z),
      evalSDF(x, y + e, z) - evalSDF(x, y - e, z),
      evalSDF(x, y, z + e) - evalSDF(x, y, z - e),
    ];
  };

  // Surface Nets dual vertex creation at each sign-changing cell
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

        // Exact zero-crossing Newton projection onto smooth analytic SDF isosurface
        for (let p = 0; p < projectSteps; p++) {
          const f = evalSDF(vx, vy, vz);
          const [gx, gy, gz] = grad(vx, vy, vz);
          const gLen = Math.hypot(gx, gy, gz);
          if (gLen > 1e-6) {
            const stepLen = clamp(f * 0.78, -step * 0.4, step * 0.4);
            vx -= (gx / gLen) * stepLen;
            vy -= (gy / gLen) * stepLen;
            vz -= (gz / gLen) * stepLen;
          }
        }

        const vid = positions.length / 3;
        cellVert[k * cSlice + j * (nx - 1) + i] = vid;
        positions.push(vx, vy, vz);
        uvs.push(clamp01((vx - min[0]) / (max[0] - min[0])), clamp01((vy - min[1]) / (max[1] - min[1])));
      }
    }
  }

  // Emit quads across every interior sign-changing grid edge
  const indices = [];
  const pushOrientedTri = (a, b, c, outDir) => {
    const a3 = a * 3, b3 = b * 3, c3 = c * 3;
    const e1x = positions[b3] - positions[a3];
    const e1y = positions[b3 + 1] - positions[a3 + 1];
    const e1z = positions[b3 + 2] - positions[a3 + 2];
    const e2x = positions[c3] - positions[a3];
    const e2y = positions[c3 + 1] - positions[a3 + 1];
    const e2z = positions[c3 + 2] - positions[a3 + 2];
    const nxx = e1y * e2z - e1z * e2y;
    const nyy = e1z * e2x - e1x * e2z;
    const nzz = e1x * e2y - e1y * e2x;
    if (nxx * outDir[0] + nyy * outDir[1] + nzz * outDir[2] >= 0) {
      indices.push(a, b, c);
    } else {
      indices.push(a, c, b);
    }
  };
  const pushQuad = (q0, q1, q2, q3, outDir) => {
    if (q0 < 0 || q1 < 0 || q2 < 0 || q3 < 0) return;
    pushOrientedTri(q0, q1, q2, outDir);
    pushOrientedTri(q0, q2, q3, outDir);
  };
  const cv = (i, j, k) => cellVert[k * cSlice + j * (nx - 1) + i];

  // Edges along X
  for (let k = 1; k < nz - 1; k++) {
    for (let j = 1; j < ny - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        const va = field[k * slice + j * nx + i];
        const vb = field[k * slice + j * nx + i + 1];
        if ((va < 0) !== (vb < 0)) {
          const s = va < 0 ? 1 : -1;
          pushQuad(cv(i, j - 1, k - 1), cv(i, j, k - 1), cv(i, j, k), cv(i, j - 1, k), [s, 0, 0]);
        }
      }
    }
  }
  // Edges along Y
  for (let k = 1; k < nz - 1; k++) {
    for (let j = 0; j < ny - 1; j++) {
      for (let i = 1; i < nx - 1; i++) {
        const va = field[k * slice + j * nx + i];
        const vb = field[k * slice + (j + 1) * nx + i];
        if ((va < 0) !== (vb < 0)) {
          const s = va < 0 ? 1 : -1;
          pushQuad(cv(i - 1, j, k - 1), cv(i - 1, j, k), cv(i, j, k), cv(i, j, k - 1), [0, s, 0]);
        }
      }
    }
  }
  // Edges along Z
  for (let k = 0; k < nz - 1; k++) {
    for (let j = 1; j < ny - 1; j++) {
      for (let i = 1; i < nx - 1; i++) {
        const va = field[k * slice + j * nx + i];
        const vb = field[(k + 1) * slice + j * nx + i];
        if ((va < 0) !== (vb < 0)) {
          const s = va < 0 ? 1 : -1;
          pushQuad(cv(i - 1, j - 1, k), cv(i, j - 1, k), cv(i, j, k), cv(i - 1, j, k), [0, 0, s]);
        }
      }
    }
  }

  // Smooth out any remaining faceting with shrink-free Taubin smoothing
  taubinSmooth(positions, indices, smoothIters, 0.42, -0.44);
  ensureOutwardWinding(positions, indices);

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
 * Accumulates the connected body mesh + draped jacket + gloves + boots into ONE
 * single unified SkinnedMesh ("Made Cuerpo") with per-vertex RGB colors & Float32 skin weights.
 */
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
    const filtered = Array.from(merged.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4);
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
        const rgb = colorFn ? colorFn(wx, wy, wz, baseRgb, s) : mulRgb(baseRgb, s);
        colors.push(clamp01(rgb[0]), clamp01(rgb[1]), clamp01(rgb[2]));
        pushWeight(weightFn(wx, wy, wz));
      }

      const idx = geo.index?.array;
      if (idx) {
        for (let i = 0; i < idx.length; i++) indices.push(idx[i] + vOff);
      } else {
        for (let i = 0; i < count; i++) indices.push(vOff + i);
      }
      vOff += count;
    },
    buildSkinned(skeleton, material) {
      const geo = new Geometry();
      geo.setAttribute('position', new Float32Array(positions), 3);
      geo.setAttribute('uv', new Float32Array(uvs), 2);
      geo.setAttribute('color', new Float32Array(colors), 3);
      // Float32Array strictly matches src/objects/rigging/skinWeights.js & WebGPU/WebGL2!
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
    smoothRange(vStart, vEnd, boneNames, iterations = 6) {
      // Build unique edges strictly within [vStart, vEnd)
      const edgeSet = new Set();
      const ea = [];
      const eb = [];
      for (let t = 0; t < indices.length; t += 3) {
        const t0 = indices[t], t1 = indices[t + 1], t2 = indices[t + 2];
        for (const [u, v] of [[t0, t1], [t1, t2], [t2, t0]]) {
          if (u < vStart || u >= vEnd || v < vStart || v >= vEnd) continue;
          const lo = u < v ? u : v;
          const hi = u < v ? v : u;
          const key = lo * 65536 + hi;
          if (!edgeSet.has(key)) {
            edgeSet.add(key);
            ea.push(lo);
            eb.push(hi);
          }
        }
      }
      const count = vEnd - vStart;
      // Sparse adjacency weight lists per vertex (Map<boneIdx, weight>)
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
        const a = ea[e] - vStart, b = eb[e] - vStart;
        nbrs[a].push(b);
        nbrs[b].push(a);
      }
      const isL = boneNames.map((n) => n.endsWith('.L'));
      const isR = boneNames.map((n) => n.endsWith('.R'));
      const hipsIdx = boneNames.indexOf('Hips');

      for (let it = 0; it < iterations; it++) {
        const next = cur.map((m, i) => {
          const list = nbrs[i];
          if (!list.length) return m;
          const wx = positions[(vStart + i) * 3];
          const acc = new Map();
          // Keep 45% self + 55% neighbor average for gentle natural weight fairing
          for (const [b, w] of m.entries()) acc.set(b, (acc.get(b) || 0) + w * 0.45);
          const nShare = 0.55 / list.length;
          for (let j = 0; j < list.length; j++) {
            for (const [b, w] of cur[list[j]].entries()) {
              acc.set(b, (acc.get(b) || 0) + w * nShare);
            }
          }
          // Enforce strict zero L/R cross-bleed across the body midline
          for (const b of Array.from(acc.keys())) {
            if (isL[b] && wx >= 0) {
              const v = acc.get(b);
              acc.delete(b);
              if (hipsIdx >= 0) acc.set(hipsIdx, (acc.get(hipsIdx) || 0) + v);
            } else if (isR[b] && wx <= 0) {
              const v = acc.get(b);
              acc.delete(b);
              if (hipsIdx >= 0) acc.set(hipsIdx, (acc.get(hipsIdx) || 0) + v);
            }
          }
          // Keep top 4 influences and normalize strictly to 1.0
          const top = Array.from(acc.entries()).sort((a, b) => b[1] - a[1]).slice(0, 4);
          let sum = 0;
          for (const p of top) sum += p[1];
          const out = new Map();
          if (sum > 1e-6) {
            for (const p of top) out.set(p[0], p[1] / sum);
          } else if (hipsIdx >= 0) {
            out.set(hipsIdx, 1);
          }
          return out;
        });
        cur = next;
      }

      // Write smoothed normalized weights back to Float32 skin buffers
      for (let i = 0; i < count; i++) {
        const o = (vStart + i) * 4;
        const top = Array.from(cur[i].entries()).sort((a, b) => b[1] - a[1]).slice(0, 4);
        let sum = 0;
        for (const p of top) sum += p[1];
        for (let k = 0; k < 4; k++) {
          if (k < top.length && sum > 1e-6) {
            skinIdx[o + k] = top[k][0];
            skinWt[o + k] = top[k][1] / sum;
          } else {
            skinIdx[o + k] = 0;
            skinWt[o + k] = 0;
          }
        }
      }
    },
    getVertexCount() {
      return vOff;
    },
  };
}

/**
 * Places and orients a Bone cleanly in WORLD space so its local +Y axis points
 * directly along `worldDir` toward its child/tail.
 */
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
  if (vLen(xRaw) < 1e-4) {
    xRaw = vCross(yAxis, [1, 0, 0]);
  }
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
 * Builds the upgraded "Made (Biker 3D)" character template:
 * - Torso, shoulders, armpits, arms, hips, smooth round glutes, thighs, knees, calves & ankles
 *   are ONE truly connected, smooth continuous manifold mesh (Surface Nets + Taubin fairing!)
 * - Natural straight-draping open satin rose-pink biker jacket (does NOT pinch at waist!)
 *   with 3 animatable rigging bones (`JacketFront.L`, `JacketFront.R`, `JacketBack`)
 * - Fitted sculpted black compression shirt underneath showing pecs, sternum, clavicles & abs
 * - Properly wrist-aligned armored gloves + palm + thenar pad + 5 smooth fingers per hand
 * - Sleek contoured moto boots with smooth ankle weights (no weird foot tearing or knee spikes!)
 * - Clean 0.22m floating black logo cube head rotated 50° on Y (NO corner cubes!)
 * - Clean 41-bone humanoid + jacket + 5-finger FK Skeleton!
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
    intensity: 2.35,
    color: 0xfff8fc,
    castShadow: true,
    mapSize: 1024,
    autoQuality: true,
    radius: 1.4,
    position: [3.4, 5.4, 5.2],
  };
  base.stage.pointLight = {
    visible: true,
    intensity: 1.55,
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

  // Single strictly OPAQUE unified PBR vertex-color material with velvety smooth satin response
  const matUnifiedBody = new StandardMaterial({
    name: 'Made · Cuerpo Unificado',
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.40,
    metalness: 0.12,
    shininess: 52,
    transparent: false,
    opacity: 1,
    depthWrite: true,
    side: 'front',
  });

  const COL_JACKET = 0xdb4789;   // satin rose-pink biker leather
  const COL_PLUM   = 0x761a47;   // deep plum lapels, collar, belt & accents
  const COL_PEARL  = 0xf8eff4;   // crisp pearl racing stripes
  const COL_TEE    = 0x1e1d26;   // sculpted charcoal-black compression shirt
  const COL_PANTS  = 0x161722;   // slim obsidian moto denim
  const COL_GLOVES = 0x201d28;   // dark riding gloves & fingers
  const COL_BOOTS  = 0x13131b;   // black leather moto boots
  const COL_SOLE   = 0x262634;   // subtle slate sole rim
  const COL_CHROME = 0xe4eaf6;   // brushed chrome zipper & buckle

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
  // 1. PROPERLY ORIENTED 41-BONE HUMANOID + 5-FINGER + JACKET DRAPE SKELETON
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

  // Floating cube head bone keeps pure 50° Y rotation above collar (no neck!)
  const headBone = new Bone();
  headBone.name = 'Head';
  headBone.length = 0.14;
  chest.add(headBone);
  chest.updateWorldMatrix(true, false);
  const chestInv = new Mat4().copyInverse(chest.matrixWorld);
  const localHeadPos = new Vec3(headPos[0], headPos[1], headPos[2]).applyMatrix4(chestInv);
  headBone.position.copy(localHeadPos);
  headBone.rotation.set(0, MADE_HEAD_YAW_RAD, 0);
  headBone.updateMatrixWorld(true, false);
  regBone(headBone);

  // 3 Animatable Jacket Drape Bones (parented to Chest!)
  regBone(createOrientedBone('JacketFront.L', chest, [-0.145, 1.320,  0.102], [-0.05, -0.99,  0.05], 0.36, [0, 0, 1]));
  regBone(createOrientedBone('JacketFront.R', chest, [ 0.145, 1.320,  0.102], [ 0.05, -0.99,  0.05], 0.36, [0, 0, 1]));
  regBone(createOrientedBone('JacketBack',    chest, [ 0.000, 1.310, -0.128], [ 0.00, -0.99, -0.05], 0.35, [0, 0, 1]));

  const armJoints = {
    L: {
      clav:     [-0.088, 1.404, -0.004],
      shoulder: [-0.212, 1.396, -0.004],
      elbow:    [-0.326, 1.132, -0.014],
      wrist:    [-0.418, 0.878,  0.008],
    },
    R: {
      clav:     [ 0.088, 1.404, -0.004],
      shoulder: [ 0.212, 1.396, -0.004],
      elbow:    [ 0.326, 1.132, -0.014],
      wrist:    [ 0.418, 0.878,  0.008],
    },
  };

  // Knee pivot centered cleanly inside the leg cross-section (z = 0.004) to eliminate back-of-knee spike!
  const legJoints = {
    L: {
      hip:   [-0.102, 0.865, -0.002],
      knee:  [-0.112, 0.492,  0.004],
      ankle: [-0.118, 0.090, -0.014],
      toe:   [-0.106, 0.032,  0.148],
    },
    R: {
      hip:   [ 0.102, 0.865, -0.002],
      knee:  [ 0.112, 0.492,  0.004],
      ankle: [ 0.118, 0.090, -0.014],
      toe:   [ 0.106, 0.032,  0.148],
    },
  };

  // Anatomical finger definitions in RIGHT-side local hand frame relative to wrist
  // (Hand bone local +Y points down the forearm->palm axis; +X = back of hand, -X = palm interior, +Z = thumb/index side).
  const fingerDefs = [
    {
      key: 'Middle',
      base: [-0.003, -0.082, 0.009],
      dir1: [-0.12, -0.99, 0.02],
      dir2: [-0.20, -0.98, 0.01],
      len1: 0.042, len2: 0.036, r1: 0.0098, r2: 0.0080,
      hintZ: [0, 0, 1],
    },
    {
      key: 'Thumb',
      base: [-0.016, -0.024, 0.036],
      dir1: [-0.34, -0.74, 0.58],
      dir2: [-0.26, -0.84, 0.47],
      len1: 0.033, len2: 0.027, r1: 0.0112, r2: 0.0090,
      hintZ: [0, 0, 1],
    },
    {
      key: 'Index',
      base: [-0.003, -0.077, 0.028],
      dir1: [-0.10, -0.98, 0.13],
      dir2: [-0.18, -0.98, 0.10],
      len1: 0.037, len2: 0.032, r1: 0.0096, r2: 0.0078,
      hintZ: [0, 0, 1],
    },
    {
      key: 'Ring',
      base: [-0.004, -0.078, -0.011],
      dir1: [-0.13, -0.99, -0.06],
      dir2: [-0.21, -0.97, -0.05],
      len1: 0.038, len2: 0.033, r1: 0.0092, r2: 0.0075,
      hintZ: [0, 0, 1],
    },
    {
      key: 'Pinky',
      base: [-0.003, -0.072, -0.029],
      dir1: [-0.14, -0.98, -0.15],
      dir2: [-0.22, -0.96, -0.13],
      len1: 0.030, len2: 0.025, r1: 0.0080, r2: 0.0065,
      hintZ: [0, 0, 1],
    },
  ];

  const handBoneFrames = {};
  for (const side of [-1, 1]) {
    const s = side < 0 ? 'L' : 'R';
    const aj = armJoints[s];
    const clavDir = vSub(aj.shoulder, aj.clav);
    const upDir = vSub(aj.elbow, aj.shoulder);
    const foreDir = vSub(aj.wrist, aj.elbow);
    // Align hand cleanly straight along the forearm direction for seamless wrist & glove fit!
    const handDir = vNorm(vAdd(vScale(vNorm(foreDir), 0.72), [0, -0.28, 0.02]));

    const clavicle = regBone(createOrientedBone('Shoulder.' + s, chest, aj.clav, clavDir, vLen(clavDir), [0, 0, 1]));
    const upperArm = regBone(createOrientedBone('UpperArm.' + s, clavicle, aj.shoulder, upDir, vLen(upDir), [0, 0, 1]));
    const forearm  = regBone(createOrientedBone('Forearm.' + s, upperArm, aj.elbow, foreDir, vLen(foreDir), [0, 0, 1]));
    const hand     = regBone(createOrientedBone('Hand.' + s, forearm, aj.wrist, handDir, 0.086, [0, 0, 1]));

    // Build orthonormal local hand frame where local -Y points down handDir,
    // +Z points forward (thumb/index side), and +X*side points toward the back of the hand!
    const hDown = handDir;
    const hFwd = vNorm(vSub([0, 0, 1], vScale(hDown, vDot([0, 0, 1], hDown))));
    const hRight = vNorm(vCross(hFwd, hDown)); // points roughly +X (right)
    const hUp = vScale(hDown, -1); // +Y of our glove authoring frame points UP the wrist!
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
      const p0 = toHandWorld(side * f.base[0], f.base[1], f.base[2]);
      const d1 = dirToHandWorld(side * f.dir1[0], f.dir1[1], f.dir1[2]);
      const d2 = dirToHandWorld(side * f.dir2[0], f.dir2[1], f.dir2[2]);
      const p1 = vAdd(p0, vScale(d1, f.len1));
      const p2 = vAdd(p1, vScale(d2, f.len2));

      const fHintZ = f.key === 'Thumb'
        ? dirToHandWorld(side * 0.55, 0.16, 0.82)
        : hFwd;

      const f1 = regBone(createOrientedBone(f.key + '.' + s, hand, p0, d1, f.len1, fHintZ));
      const f2 = regBone(createOrientedBone(f.key + 'Tip.' + s, f1, p1, d2, f.len2, fHintZ));

      fFrames.push({
        ...f, p0, p1, p2, d1, d2,
        b1: boneIndexMap.get(f1.name),
        b2: boneIndexMap.get(f2.name),
      });
    }
    handBoneFrames[s] = { wrist: aj.wrist, foreDir, handDir, gloveMatrix: handGloveMatrix, hRight, hUp, hFwd, fingers: fFrames };
  }

  for (const side of [-1, 1]) {
    const s = side < 0 ? 'L' : 'R';
    const lj = legJoints[s];
    const thighDir = vSub(lj.knee, lj.hip);
    const shinDir = vSub(lj.ankle, lj.knee);
    const footDir = vSub(lj.toe, lj.ankle);

    const thigh = regBone(createOrientedBone('Thigh.' + s, hips, lj.hip, thighDir, vLen(thighDir), [0, 0, 1]));
    const shin  = regBone(createOrientedBone('Shin.' + s, thigh, lj.knee, shinDir, vLen(shinDir), [0, 0, 1]));
    regBone(createOrientedBone('Foot.' + s, shin, lj.ankle, footDir, vLen(footDir), [0, 1, 0]));
  }

  root.updateWorldMatrix(true, true);
  const skeleton = new Skeleton(bones);
  const bi = (n) => boneIndexMap.get(n);

  // =========================================================================
  // 2. CONTINUOUS ANALYTIC SDF FOR CONNECTED TORSO + ARMS + PELVIS + LEGS
  // =========================================================================
  const evalBodySDF = (x, y, z) => {
    const ax = Math.abs(x);

    // --- Torso (smooth athletic V-taper + sculpted chest/abs/back) ---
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
      const dTop = y - 1.472;
      const dBot = 0.880 - y;
      dTorso = smax(dRad, Math.max(dTop, dBot), 0.018);
    }

    // --- Pelvis + TWO LARGE SMOOTH ROUND GLUTE ELLIPSOIDS (ZERO pointiness!) ---
    const dPelvisCore = sdEllipsoid(x, y, z, 0, 0.865, -0.004, 0.188, 0.112, 0.120);
    const dGlute = sdEllipsoid(ax, y, z, 0.072, 0.836, -0.056, 0.088, 0.094, 0.088);
    let dPelvis = smin(dPelvisCore, dGlute, 0.044);
    // Gentle smooth central glute cleft
    const cleftBump = gauss(y, 0.835, 0.068) * Math.exp(-Math.pow(ax / 0.022, 2)) * smoothstep(-0.04, -0.115, z);
    dPelvis += 0.012 * cleftBump;

    // --- Legs (continuous thigh -> smooth knee -> calf -> ankle; symmetric via |x|) ---
    const ljR = legJoints.R;
    const thighR = y > ljR.knee[1]
      ? lerp(0.070, 0.106, smoothstep(ljR.knee[1], ljR.hip[1] - 0.03, y))
      : 0.070;
    const dThigh = sdTaperedCapsule(ax, y, z, ljR.hip[0], ljR.hip[1], ljR.hip[2], ljR.knee[0], ljR.knee[1], ljR.knee[2], 0.105, 0.070);
    const dShin  = sdTaperedCapsule(ax, y, z, ljR.knee[0], ljR.knee[1], ljR.knee[2], ljR.ankle[0], ljR.ankle[1], ljR.ankle[2], 0.069, 0.050);

    // Subtle smooth muscle forms: quad front, calf back, soft rounded patella (NO spike behind knee!)
    const quadBulge = gauss(y, 0.675, 0.095) * smoothstep(0.0, 0.09, z) * smoothstep(0.11, 0.01, Math.abs(ax - ljR.hip[0]));
    const calfBulge = gauss(y, 0.352, 0.072) * smoothstep(0.0, -0.06, z) * smoothstep(0.09, 0.01, Math.abs(ax - ljR.ankle[0]));
    const patella   = gauss(y, 0.495, 0.036) * smoothstep(0.02, 0.08, z) * smoothstep(0.06, 0.005, Math.abs(ax - ljR.knee[0]));
    let dLeg = smin(dThigh, dShin, 0.034) - 0.014 * quadBulge - 0.020 * calfBulge - 0.009 * patella;
    // Slight slenderizing of lateral-to-anterior leg shape
    void thighR;
    // Keep thighs cleanly separated right below the pelvis crotch (zero webbing down thighs!)
    const crotchBlend = 0.036 * smoothstep(0.75, 0.88, y);
    const dTorsoPelvis = smin(dTorso, dPelvis, 0.042);
    const dLower = smin(dTorsoPelvis, dLeg, crotchBlend);

    // --- Arms (symmetric via |x|; smooth deltoid blends into chest/shoulder, crisp armpits!) ---
    const ajR = armJoints.R;
    const dDelt  = sdEllipsoid(ax, y, z, ajR.shoulder[0] - 0.004, ajR.shoulder[1] - 0.002, ajR.shoulder[2], 0.086, 0.088, 0.085);
    const dUpArm = sdTaperedCapsule(ax, y, z, ajR.shoulder[0], ajR.shoulder[1], ajR.shoulder[2], ajR.elbow[0], ajR.elbow[1], ajR.elbow[2], 0.079, 0.059);
    const dFore  = sdTaperedCapsule(ax, y, z, ajR.elbow[0], ajR.elbow[1], ajR.elbow[2], ajR.wrist[0], ajR.wrist[1], ajR.wrist[2], 0.058, 0.041);
    const bicepBulge = gauss(y, 1.255, 0.065) * smoothstep(0.20, 0.31, ax) * smoothstep(0.0, 0.06, z);
    const forearmBulge = gauss(y, 1.055, 0.062) * smoothstep(0.28, 0.40, ax);
    let dArm = smin(smin(dDelt, dUpArm, 0.022), dFore, 0.026) - 0.007 * bicepBulge - 0.005 * forearmBulge;
    // Cleanly terminate forearm SDF right inside the wrist cuff so it never pokes below the palm!
    dArm = smax(dArm, (ajR.wrist[1] - 0.016) - y, 0.010);

    // Height-gated armpit blend: wide & silky on top of shoulder, crisp separation at armpit!
    const armBlendK = 0.036 * smoothstep(1.24, 1.39, y);
    return smin(dLower, dArm, armBlendK);
  };

  // =========================================================================
  // 3. ANATOMICAL SKIN WEIGHTS (strictly zero L/R bleed, smooth bends!)
  // =========================================================================
  const wBodyConnected = (x, y, z) => {
    const s = x < 0 ? 'L' : 'R';
    const ax = Math.abs(x);
    const aj = armJoints[s];
    const lj = legJoints[s];

    // Check arm proximity (upper torso/arm vs waist/legs)
    const dArmSeg = Math.min(
      sdTaperedCapsule(x, y, z, aj.shoulder[0], aj.shoulder[1], aj.shoulder[2], aj.elbow[0], aj.elbow[1], aj.elbow[2], 0, 0),
      sdTaperedCapsule(x, y, z, aj.elbow[0], aj.elbow[1], aj.elbow[2], aj.wrist[0], aj.wrist[1], aj.wrist[2], 0, 0)
    );
    const uDir = vNorm(vSub(aj.elbow, aj.shoulder));
    const uLen = vLen(vSub(aj.elbow, aj.shoulder));
    const fDir = vNorm(vSub(aj.wrist, aj.elbow));
    const fLen = vLen(vSub(aj.wrist, aj.elbow));

    // Strictly guard L/R separation near midline
    const sideSafe = smoothstep(0.03, 0.145, ax);

    // Core torso spine blend (starts at y=0.96 so lower/upper branches are 100% continuous!)
    const tSpine = smoothstep(0.96, 1.155, y);
    const tChest = smoothstep(1.13, 1.36, y);
    const wHips = 1 - tSpine;
    const wSpine = tSpine * (1 - tChest);
    const wChest = tChest;

    // --- Arm weights (wide smooth deltoid/armpit transition, 100% pure arm below y=1.12!) ---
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
      const toHand = smoothstep(fLen - 0.05, fLen + 0.02, dFore);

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

    // --- Lower body / Hip / Glute / Knee / Ankle weights ---
    if (y < 0.96) {
      // Smooth wide glute/hip->thigh blend keeping upper glute soft & crotch midline solidly with Hips!
      const outerBoost = smoothstep(0.04, 0.18, ax) * 0.065;
      const gluteGuard = z < -0.02 ? 0.025 : 0.0;
      const toThighRaw = smoothstep(lj.hip[1] + 0.040 + outerBoost - gluteGuard, lj.hip[1] - 0.210, y);
      // Wide smooth midline guard so the inner thigh & crotch crease never shear sharply!
      const pelvisMidGuard = lerp(1.0, smoothstep(0.020, 0.095, ax), smoothstep(0.59, 0.84, y));
      const toThigh = toThighRaw * pelvisMidGuard;

      // Smooth knee transition centered cleanly on knee pivot (y = 0.492)
      const kneeSpan = z < 0 ? 0.095 : 0.115;
      const toShin = smoothstep(lj.knee[1] + kneeSpan, lj.knee[1] - kneeSpan, y);

      // Smooth ankle blend (NO jump discontinuity!)
      const toFoot = smoothstep(lj.ankle[1] + 0.068, lj.ankle[1] - 0.032, y);

      const wT = toThigh * (1 - toShin);
      const wS = toThigh * toShin * (1 - toFoot);
      const wF = toThigh * toShin * toFoot;
      const wPelv = 1 - toThigh;
      return [
        [bi('Hips'), wPelv],
        [bi('Thigh.' + s), wT],
        [bi('Shin.' + s), wS],
        [bi('Foot.' + s), wF],
      ];
    }

    return [[bi('Hips'), wHips], [bi('Spine'), wSpine], [bi('Chest'), wChest]];
  };

  // Jacket weights with animatable `JacketFront.L`, `JacketFront.R`, and `JacketBack`!
  const wJacket = (x, y, z) => {
    // Upper yoke/shoulders ride solidly with Chest so collar never separates!
    const swing = smoothstep(1.375, 0.96, y) * 0.68;
    if (swing <= 1e-4) return [[bi('Chest'), 1]];

    // Wide smooth front-to-back drape transition so swinging a flap flares smoothly like real leather!
    const backMask = smoothstep(0.115, -0.125, z);
    const frontMask = 1 - backMask;
    // Strictly split L vs R along x = 0 (zero L/R bleed!)
    const s = x < 0 ? 'L' : 'R';
    const sideMask = smoothstep(0.015, 0.105, Math.abs(x));

    const wBack = swing * backMask;
    const wSideFront = swing * frontMask * sideMask;
    const wChest = 1 - wBack - wSideFront;
    return [
      [bi('Chest'), Math.max(0, wChest)],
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
      const toHand = smoothstep(fLen - 0.05, fLen + 0.02, dFore);
      return [
        [bi('Shoulder.' + s), (1 - toArm) * 0.6],
        [bi('Chest'), (1 - toArm) * 0.4],
        [bi('UpperArm.' + s), toArm * (1 - toFore)],
        [bi('Forearm.' + s), toArm * toFore * (1 - toHand)],
        [bi('Hand.' + s), toArm * toFore * toHand],
      ];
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

  // Smooth unified boot weight (NO hard jump at y=0.17! Sole/toes rigidly follow Foot!)
  const makeBootWeightFn = (s) => {
    const lj = legJoints[s];
    const footDir = vNorm([lj.toe[0] - lj.ankle[0], 0, lj.toe[2] - lj.ankle[2]]);
    return (x, y, z) => {
      // Forefoot / sole bottom stays solidly rigid with Foot.L/R so boots never warp weirdly
      const fwd = (x - lj.ankle[0]) * footDir[0] + (z - lj.ankle[2]) * footDir[2];
      const footByPos = Math.max(
        smoothstep(0.065, 0.028, y),
        smoothstep(0.025, 0.075, fwd) * smoothstep(0.14, 0.095, y)
      );
      const footByY = smoothstep(lj.ankle[1] + 0.072, lj.ankle[1] - 0.032, y);
      const toFoot = Math.max(footByY, footByPos);
      const toShin = 1 - toFoot;
      return [
        [bi('Shin.' + s), toShin],
        [bi('Foot.' + s), toFoot],
      ];
    };
  };

  const wRigid = (boneName) => {
    const idx = bi(boneName);
    return () => [[idx, 1]];
  };

  // =========================================================================
  // 4. BUILD ONE SINGLE UNIFIED MESH ("Made Cuerpo")
  // =========================================================================
  const body = createUnifiedBodyBuilder('Made Cuerpo', boneIndexMap);

  // --- A. ONE TRULY CONNECTED SMOOTH BODY (Torso + Arms + Pelvis/Glutes + Legs!) ---
  const connectedBodyGeo = buildConnectedBodySurfaceNet(evalBodySDF, {
    min: [-0.47, 0.055, -0.195],
    max: [0.47, 1.495, 0.195],
    step: 0.0195,
    projectSteps: 3,
    smoothIters: 4,
  });

  const rgbTee = hexToRgb(COL_TEE);
  const rgbJacket = hexToRgb(COL_JACKET);
  const rgbPants = hexToRgb(COL_PANTS);
  const rgbPlum = hexToRgb(COL_PLUM);
  const rgbPearl = hexToRgb(COL_PEARL);

  body.add(connectedBodyGeo, COL_TEE, {
    colorFn: (x, y, z) => {
      const ax = Math.abs(x);
      const s = x < 0 ? 'L' : 'R';
      const aj = armJoints[s];
      const lj = legJoints[s];

      // 1. Sleek rose-pink jacket sleeves seamlessly transitioning across the deltoid shoulder cap!
      const isArmZone = smoothstep(0.165, 0.215, ax) * smoothstep(1.16, 1.29, y + (ax - 0.18) * 1.4);
      if (isArmZone > 0.01 && y > 0.80) {
        const upDist = sdTaperedCapsule(x, y, z, aj.shoulder[0], aj.shoulder[1], aj.shoulder[2], aj.elbow[0], aj.elbow[1], aj.elbow[2], 0, 0);
        const shadeArm = 0.90 + 0.12 * smoothstep(-0.08, 0.08, z) + 0.08 * smoothstep(0.15, 0.42, ax);
        let col = mulRgb(rgbJacket, clamp(shadeArm, 0.78, 1.15));

        // Clean pearl racing stripe painted seamlessly along outer upper arm
        if (y > 1.16 && y < 1.38 && upDist < 0.09) {
          const latStripe = smoothstep(0.019, 0.009, Math.abs(z - aj.shoulder[2])) * smoothstep(0.19, 0.23, ax) * smoothstep(0.02, 0.06, x * (s === 'L' ? -1 : 1) - 0.22);
          col = mixRgb(col, rgbPearl, latStripe * 0.9);
        }
        // Subtle plum elbow pad zone painted on back of elbow
        const elbowDist = Math.hypot(x - aj.elbow[0], y - aj.elbow[1]);
        if (z < -0.025 && elbowDist < 0.056) {
          col = mixRgb(col, rgbPlum, smoothstep(0.056, 0.036, elbowDist));
        }

        // Mix cleanly with torso black shirt at deltoid shoulder seam
        const tSleeve = smoothstep(0.15, 0.72, isArmZone);
        if (tSleeve >= 0.99) return col;
        const teeCol = mulRgb(rgbTee, 0.95);
        return mixRgb(teeCol, col, tSleeve);
      }

      // 2. Sculpted black compression shirt on torso (y >= 0.945)
      if (y >= 0.945) {
        const { rx, rz, zOff } = evalInnerTorsoRadii(clamp(y, 0.880, 1.472));
        const th = Math.atan2((z - zOff) / Math.max(0.02, rz), x / Math.max(0.02, rx));
        const anat = evalTorsoAnatomy(clamp(y, 0.880, 1.472), th);
        const hemAO = 0.88 + 0.12 * smoothstep(0.945, 0.995, y);
        const lit = mulRgb(rgbTee, clamp(anat.shade * hemAO, 0.56, 1.38));
        const coolHi = [0.23, 0.23, 0.30];
        const tHi = clamp01((anat.shade - 1.0) * 1.45);
        const teeCol = mixRgb(lit, coolHi, tHi * 0.44);
        // Smooth blend right into belt edge
        if (y < 0.975) {
          const bT = smoothstep(0.975, 0.958, y);
          return mixRgb(teeCol, mulRgb(rgbPlum, 0.96), bT);
        }
        return teeCol;
      }

      // 3. Fitted plum belt band cleanly painted on waist (0.915..0.958)
      if (y >= 0.915) {
        const beltShade = 0.90 + 0.14 * gauss(y, 0.936, 0.015);
        return mulRgb(rgbPlum, beltShade);
      }

      // 4. Slim obsidian moto denim below belt (with smooth rounded glute AO & denim highlights!)
      const frontSheen = z > 0.02 ? 0.14 * smoothstep(0.02, 0.10, z) : 0;
      const gluteShade = z < -0.02 ? 0.08 * gauss(y, 0.836, 0.068) * smoothstep(0.01, 0.08, ax) : 0;
      const cleftAO = z < -0.04 ? 0.22 * gauss(y, 0.835, 0.068) * Math.exp(-Math.pow(ax / 0.026, 2)) : 0;
      let pantsShade = clamp(0.96 + frontSheen + gluteShade - cleftAO, 0.65, 1.24);
      let col = mulRgb(rgbPants, pantsShade);
      if (pantsShade > 1.0) {
        col = mixRgb(col, [0.16, 0.17, 0.25], clamp01((pantsShade - 1.0) * 1.4) * 0.35);
      }

      // Subtle rose outer-leg racing seam stripe painted directly onto smooth leg surface
      if (y > 0.22 && y < 0.84) {
        const tX = y >= lj.knee[1]
          ? clamp01((y - lj.knee[1]) / (lj.hip[1] - lj.knee[1]))
          : clamp01((y - lj.ankle[1]) / (lj.knee[1] - lj.ankle[1]));
        const cx = Math.abs(y >= lj.knee[1] ? lerp(lj.knee[0], lj.hip[0], tX) : lerp(lj.ankle[0], lj.knee[0], tX));
        if (ax > cx + 0.04) {
          const sMask = smoothstep(0.016, 0.007, Math.abs(z - 0.004));
          col = mixRgb(col, rgbJacket, sMask * 0.85);
        }
      }
      // Subtle plum knee accent lines on front knee
      if (z > 0.045 && Math.abs(y - lj.knee[1]) < 0.042 && Math.abs(ax - Math.abs(lj.knee[0])) < 0.052) {
        const rib = Math.pow(Math.max(0, Math.cos(((y - lj.knee[1]) / 0.020) * Math.PI * 2)), 4);
        col = mixRgb(col, rgbJacket, rib * 0.45);
      }
      return col;
    },
  }, wBodyConnected);

  // Run 8 passes of graph-Laplacian skin weight smoothing across the connected body mesh
  // for silky-smooth bends at shoulders, armpits, glutes, inner thighs, knees & ankles!
  body.smoothRange(0, body.getVertexCount(), bones.map((b) => b.name), 8);

  // Subtle low-profile chrome belt buckle flush at waist center front
  body.add(new BoxGeometry(0.068, 0.042, 0.016), COL_CHROME, { pos: [0, 0.936, 0.118] }, wRigid('Hips'));
  body.add(new BoxGeometry(0.044, 0.024, 0.020), COL_PLUM,   { pos: [0, 0.936, 0.119] }, wRigid('Hips'));

  // Subtle dark neck-hole lining inside top collar opening
  body.add(buildOrganicLoft([
    { y: 1.452, rx: 0.098, rz: 0.078, z: -0.005, shade: 0.50 },
    { y: 1.468, rx: 0.098, rz: 0.078, z: -0.005, shade: 0.40 },
  ], 24), COL_PLUM, {}, wRigid('Chest'));

  // --- B. NATURAL STRAIGHT-DRAPING OPEN BIKER JACKET (RIGGED!) ---
  const jacketGeo = buildDrapeJacketGeo(0.015, 40, 22);
  body.add(jacketGeo, COL_JACKET, {}, wJacket);

  // Plum mandarin collar sitting cleanly at the top edge
  body.add(buildMandarinCollarGeo(0.014, 28), COL_PLUM, {}, wRigid('Chest'));

  // Conforming folded plum lapels, curved pearl racing stripes, chrome zipper, back chevrons & epaulets
  for (const side of [-1, 1]) {
    const gapSamples = [];
    const stripeSamples = [];
    const zipSamples = [];
    for (let i = 0; i <= 14; i++) {
      const v = i / 14;
      const y = lerp(0.962, 1.448, v);
      const gap = jacketGeo._evalGap(v);
      const edgeTheta = Math.PI * 0.5 + side * gap;
      gapSamples.push({ y, theta: edgeTheta, hw: 0.078 });
      stripeSamples.push({ y, theta: edgeTheta + side * 0.18, hw: 0.052 });
      zipSamples.push({ y, theta: edgeTheta - side * 0.014, hw: 0.020 });
    }
    body.add(buildJacketRibbonGeo(gapSamples, { offsetOut: 0.014, thickness: 0.010 }), COL_PLUM, {}, wJacket);
    body.add(buildJacketRibbonGeo(stripeSamples.slice(2, 12), { offsetOut: 0.016, thickness: 0.006 }), COL_PEARL, {}, wJacket);
    body.add(buildJacketRibbonGeo(zipSamples, { offsetOut: 0.018, thickness: 0.006 }), COL_CHROME, {}, wJacket);

    // Back chevron racing stripes
    const backSamples = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      const y = lerp(1.275, 1.375, t);
      const th = -Math.PI * 0.5 + side * lerp(0.06, 0.72, t);
      backSamples.push({ y, theta: th, hw: 0.048 });
    }
    body.add(buildJacketRibbonGeo(backSamples, { offsetOut: 0.016, thickness: 0.006 }), COL_PEARL, {}, wJacket);

    // Shoulder epaulets
    const epauletSamples = [];
    for (let i = 0; i <= 6; i++) {
      const t = i / 6;
      const y = lerp(1.418, 1.444, Math.sin(t * Math.PI));
      const th = Math.PI * 0.5 + side * lerp(1.06, 1.50, t);
      epauletSamples.push({ y, theta: th, hw: 0.13 });
    }
    body.add(buildJacketRibbonGeo(epauletSamples, { offsetOut: 0.015, thickness: 0.008 }), COL_PLUM, {}, wRigid('Chest'));
  }

  // --- C. SLEEVE DETAILS + PROPERLY ALIGNED ARMORED GLOVES & 5 SMOOTH FINGERS ---
  for (const side of [-1, 1]) {
    const s = side < 0 ? 'L' : 'R';
    const aj = armJoints[s];
    const hf = handBoneFrames[s];
    const wArmPart = makeArmPartWeightFn(s);

    // Chrome wrist cuff zip aligned cleanly along forearm
    const fLat = vNorm(vCross([0, 0, 1], vNorm(hf.foreDir)));
    const zipA = vAdd(lerpP(aj.elbow, aj.wrist, 0.76), vAdd(vScale(fLat, side * 0.042), [0, 0, 0.012]));
    const zipB = vAdd(lerpP(aj.elbow, aj.wrist, 0.94), vAdd(vScale(fLat, side * 0.039), [0, 0, 0.010]));
    body.add(buildOrganicLoft([
      { ...vecToObj(zipA), rx: 0.005, rz: 0.006 },
      { ...vecToObj(zipB), rx: 0.005, rz: 0.006 },
    ], 8), COL_CHROME, {}, wArmPart);

    // Build ENTIRE GLOVE (cuff, sculpted palm, thenar pad, knuckle guard) in local Hand frame!
    // Guarantees 100% concentric alignment with the forearm & wrist bone!
    const gMat = hf.gloveMatrix;

    // Smooth overlapping wrist cuff wrapping concentrically up the forearm
    body.add(buildOrganicLoft([
      { x: 0, y: -0.010, z: 0, rx: 0.043, rz: 0.042, shade: 0.92 },
      { x: 0, y:  0.014, z: 0, rx: 0.046, rz: 0.045, shade: 0.98 },
      { x: 0, y:  0.038, z: 0, rx: 0.048, rz: 0.046, shade: 1.02 },
    ], 22), COL_GLOVES, { matrix: gMat }, wRigid('Hand.' + s));

    // Plum glove wrist accent strap
    body.add(buildOrganicLoft([
      { x: 0, y: 0.016, z: 0, rx: 0.047, rz: 0.046 },
      { x: 0, y: 0.028, z: 0, rx: 0.048, rz: 0.047 },
    ], 22, { capBottom: false, capTop: false }), COL_PLUM, { matrix: gMat }, wRigid('Hand.' + s));

    // Smooth contoured palm aligned straight down the hand centerline
    body.add(buildOrganicLoft([
      { x: -side * 0.003, y: -0.082, z: 0.002, rx: 0.016, rz: 0.041, shade: 0.92 },
      { x: -side * 0.003, y: -0.066, z: 0.004, rx: 0.021, rz: 0.045, shade: 1.00 },
      { x: -side * 0.002, y: -0.038, z: 0.006, rx: 0.024, rz: 0.046, shade: 1.03 },
      { x: -side * 0.001, y: -0.014, z: 0.002, rx: 0.029, rz: 0.041, shade: 0.96 },
      { x: 0,             y:  0.000, z: 0.000, rx: 0.036, rz: 0.040, shade: 0.92 },
    ], 24), COL_GLOVES, { matrix: gMat }, wRigid('Hand.' + s));

    // Smooth sculpted thenar muscle pad wrapping thumb base right into the palm
    body.add(buildOrganicLoft([
      { x: -side * 0.014, y: -0.040, z: 0.024, rx: 0.014, rz: 0.016 },
      { x: -side * 0.012, y: -0.024, z: 0.032, rx: 0.015, rz: 0.017 },
      { x: -side * 0.006, y: -0.010, z: 0.026, rx: 0.012, rz: 0.014 },
    ], 14), COL_GLOVES, { matrix: gMat }, wRigid('Hand.' + s));

    // Curved rose-pink armored knuckle guard sitting dead-center across back of metacarpals!
    body.add(buildOrganicLoft([
      { x: side * 0.013, y: -0.072, z: -0.030, rx: 0.008, rz: 0.010 },
      { x: side * 0.018, y: -0.072, z: -0.002, rx: 0.010, rz: 0.013 },
      { x: side * 0.015, y: -0.071, z:  0.026, rx: 0.008, rz: 0.010 },
    ], 14), COL_JACKET, { matrix: gMat }, wRigid('Hand.' + s));

    // 5 smooth articulated sculpted fingers
    const bHandIdx = bi('Hand.' + s);
    for (const f of hf.fingers) {
      const { p0, p1, p2, r1, r2, b1, b2, d1, d2 } = f;
      const wFinger = (px, py, pz) => {
        const p = [px, py, pz];
        const s0 = vDot(vSub(p, p0), d1);
        const toF1 = smoothstep(-r1 * 1.15, r1 * 0.95, s0);
        const s1 = vDot(vSub(p, p1), d1);
        const toTip = smoothstep(-r1 * 1.15, r1 * 1.15, s1);
        return [
          [bHandIdx, (1 - toF1) * 0.65],
          [b1, (toF1 + (1 - toF1) * 0.35) * (1 - toTip)],
          [b2, toTip],
        ];
      };
      const fGeo = buildOrganicLoft([
        { ...vecToObj(vSub(p0, vScale(d1, r1 * 0.45))), rx: r1 * 0.72, rz: r1 * 0.68, shade: 0.88 },
        { ...vecToObj(p0),                             rx: r1 * 1.02, rz: r1 * 0.95, shade: 0.96 },
        { ...vecToObj(lerpP(p0, p1, 0.35)),            rx: r1 * 0.96, rz: r1 * 0.90, shade: 1.00 },
        { ...vecToObj(lerpP(p0, p1, 0.72)),            rx: r1 * 0.94, rz: r1 * 0.88, shade: 1.00 },
        { ...vecToObj(vSub(p1, vScale(d1, r1 * 0.25))),rx: r1 * 0.97, rz: r1 * 0.91, shade: 1.03 },
        { ...vecToObj(p1),                             rx: r1 * 0.99, rz: r1 * 0.92, shade: 1.05 },
        { ...vecToObj(vAdd(p1, vScale(d2, r1 * 0.25))),rx: r1 * 0.91, rz: r1 * 0.85, shade: 1.00 },
        { ...vecToObj(lerpP(p1, p2, 0.52)),            rx: r2 * 0.96, rz: r2 * 0.88, shade: 1.02 },
        { ...vecToObj(p2),                             rx: r2 * 0.83, rz: r2 * 0.77, shade: 0.97 },
        { ...vecToObj(vAdd(p2, vScale(d2, r2 * 0.42))),rx: r2 * 0.48, rz: r2 * 0.44, shade: 0.90 },
      ], 14, { capBottom: true, capTop: true, baseAxis: [side, 0, 0] });
      body.add(fGeo, COL_GLOVES, {}, wFinger);
    }
  }

  // --- D. SMOOTH CONTOURED MOTO BOOTS (unified smooth ankle weights, flush at y = 0.000!) ---
  for (const side of [-1, 1]) {
    const s = side < 0 ? 'L' : 'R';
    const lj = legJoints[s];
    const wBoot = makeBootWeightFn(s);
    const wLegPart = makeLegPartWeightFn(s);

    const bx = lj.ankle[0];
    const footYaw = Math.atan2(lj.toe[0] - lj.ankle[0], lj.toe[2] - lj.ankle[2]);
    const fCos = Math.cos(footYaw), fSin = Math.sin(footYaw);
    const toBootWorld = (lx, ly, lz) => [
      bx + lx * fCos + lz * fSin,
      ly,
      lj.ankle[2] + (-lx * fSin + lz * fCos),
    ];

    // Use [-fCos, 0, fSin] so cross(U, T) points strictly +Y UP on horizontal boot lofts!
    const bootAxis = [-fCos, 0, fSin];

    // Smooth sculpted lugged sole resting flush at y = 0.000
    const solePts = [
      [-0.072, 0.042, 0.000, 0.036],
      [-0.032, 0.052, 0.000, 0.037],
      [ 0.018, 0.047, 0.005, 0.034],
      [ 0.072, 0.056, 0.000, 0.033],
      [ 0.130, 0.054, 0.000, 0.029],
      [ 0.172, 0.038, 0.004, 0.023],
    ];
    body.add(buildOrganicLoft(
      solePts.map(([lz, hw, hb, ht]) => {
        const [wx, wy, wz] = toBootWorld(0, (hb + ht) * 0.5, lz);
        return { x: wx, y: wy, z: wz, rx: hw, rz: (ht - hb) * 0.5 };
      }),
      22,
      { baseAxis: bootAxis }
    ), COL_SOLE, {}, wBoot);

    // Smooth almond-toe leather upper with clean arch & rounded heel counter
    const upperPts = [
      [-0.070, 0.043, 0.074, 0.040],
      [-0.028, 0.053, 0.084, 0.049],
      [ 0.024, 0.054, 0.080, 0.045],
      [ 0.080, 0.054, 0.064, 0.034],
      [ 0.134, 0.049, 0.050, 0.025],
      [ 0.168, 0.032, 0.038, 0.016],
    ];
    body.add(buildOrganicLoft(
      upperPts.map(([lz, hw, yc, hh]) => {
        const [wx, wy, wz] = toBootWorld(0, yc, lz);
        return { x: wx, y: wy, z: wz, rx: hw, rz: hh };
      }),
      24,
      { baseAxis: bootAxis }
    ), COL_BOOTS, {}, wBoot);

    // Smooth boot shaft seamlessly overlapping the connected leg ankle & calf!
    const shaftRings = [
      { x: bx, y: 0.072, z: lj.ankle[2], rx: 0.055, rz: 0.065, shade: 0.90 },
      { x: bx, y: 0.125, z: lj.ankle[2], rx: 0.057, rz: 0.066, shade: 0.95 },
      { x: bx, y: 0.180, z: lj.ankle[2] + 0.001, rx: 0.060, rz: 0.068, shade: 1.00 },
      { x: bx, y: 0.228, z: lj.ankle[2] + 0.002, rx: 0.063, rz: 0.070, shade: 1.04 },
      { x: bx, y: 0.258, z: lj.ankle[2] + 0.002, rx: 0.065, rz: 0.072, shade: 1.06 },
    ];
    body.add(buildOrganicLoft(shaftRings, 26), COL_BOOTS, {}, wBoot);

    // Plum ankle strap + brushed chrome buckle flush on outer boot shaft
    body.add(buildOrganicLoft([
      { x: bx, y: 0.200, z: lj.ankle[2] + 0.002, rx: 0.065, rz: 0.072 },
      { x: bx, y: 0.224, z: lj.ankle[2] + 0.002, rx: 0.066, rz: 0.073 },
    ], 26, { capBottom: false, capTop: false }), COL_PLUM, {}, wBoot);
    body.add(new BoxGeometry(0.016, 0.022, 0.020), COL_CHROME, {
      pos: [bx + side * 0.066, 0.212, lj.ankle[2] + 0.008],
      rot: [0, footYaw, 0],
    }, wBoot);

    // Sleek plum outer thigh pocket flush against smooth thigh
    body.add(buildOrganicLoft([
      { x: lj.hip[0] + side * 0.095, y: 0.625, z: 0.008, rx: 0.011, rz: 0.040 },
      { x: lj.hip[0] + side * 0.100, y: 0.675, z: 0.008, rx: 0.013, rz: 0.044 },
      { x: lj.hip[0] + side * 0.102, y: 0.725, z: 0.008, rx: 0.011, rz: 0.040 },
    ], 14), COL_PLUM, {}, wLegPart);
  }

  // Finalize ONE SINGLE unified opaque SkinnedMesh ("Made Cuerpo")
  const unifiedBody = body.buildSkinned(skeleton, matUnifiedBody);
  root.add(unifiedBody);

  // =========================================================================
  // 5. CLEAN FLOATING BLACK LOGO CUBE HEAD (0.22 m, 50° Y, NO CORNER CUBES!)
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
  // 6. CLEAN MINIMAL STUDIO BASE & RIM LIGHT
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

  // Subtle levitation idle clip around 50° Y on Head FK bone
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
