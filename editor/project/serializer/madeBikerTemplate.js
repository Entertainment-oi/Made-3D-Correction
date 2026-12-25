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

function distToSegment(p, a, b) {
  const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2];
  const ab2 = abx * abx + aby * aby + abz * abz;
  if (ab2 < 1e-10) return Math.hypot(p[0] - a[0], p[1] - a[1], p[2] - a[2]);
  const t = clamp01(((p[0] - a[0]) * abx + (p[1] - a[1]) * aby + (p[2] - a[2]) * abz) / ab2);
  return Math.hypot(p[0] - (a[0] + abx * t), p[1] - (a[1] + aby * t), p[2] - (a[2] + abz * t));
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
 * Parallel-transport (Bishop) framed organic loft Geometry.
 * Guarantees twist-free cross-sections and 100% outward-facing winding!
 *
 * Cross-section convention:
 *   ring.eval(theta, ct, st) -> { rx, rz, dx, dz, shade }
 *   where theta = 0 -> +u (right/lateral), theta = PI/2 -> +w (front/+Z).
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

  // Compute smooth tangent along ring progression (ALWAYS from ring r=0 -> n-1)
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

  // Initial orthonormal frame (u, w, t) with right-handed det = +1
  let curT = tangents[0];
  let curU;
  if (baseAxis) {
    curU = vNorm(vSub(baseAxis, vScale(curT, vDot(baseAxis, curT))));
  } else {
    let ref = Math.abs(vDot(curT, upRef)) > 0.92 ? [1, 0, 0] : upRef;
    curU = vNorm(vCross(curT, ref));
  }
  let curW = vNorm(vCross(curU, curT));

  // Verify frame orientation for standard upright torso (y increasing -> u~+X, w~+Z)
  if (!baseAxis && Math.abs(curT[1]) > 0.8 && curT[1] > 0 && curW[2] < 0) {
    curU = vScale(curU, -1);
    curW = vScale(curW, -1);
  }

  const frames = [];
  for (let r = 0; r < nRings; r++) {
    const ring = rings[r];
    const t = ring.axis ? vNorm(ring.axis) : tangents[r];
    if (r > 0) {
      // Parallel-transport previous U onto plane perpendicular to new T
      const uProj = vSub(curU, vScale(t, vDot(curU, t)));
      if (vLen(uProj) > 1e-5) {
        curU = vNorm(uProj);
      }
      curW = vNorm(vCross(curU, t));
      curT = t;
    }
    frames.push({ u: curU, w: curW, t: curT });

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
  geo._m3dFrames = frames;
  return geo;
}

/**
 * Evaluates the sculpted human torso cross-section at height y and angle theta.
 * Used BOTH for the fitted black compression shirt (showing pecs, sternum valley,
 * clavicles, abs, obliques, ribs, spine furrow, and lumbar curve) AND for the
 * open-front cropped rose-pink moto jacket so both hug identically with zero gaps!
 */
function evalTorsoPoint(y, theta, offsetOut = 0) {
  const ct = Math.cos(theta);
  const st = Math.sin(theta);
  const absX = Math.abs(ct);

  // Base dramatic hourglass silhouette (broad athletic shoulders -> ultra-snatched waist -> flared hips)
  const knots = [
    // [y, rx, rz, zOff]
    [0.905, 0.178, 0.120, -0.005],
    [0.945, 0.155, 0.107, -0.003],
    [0.990, 0.132, 0.094, -0.001],
    [1.045, 0.114, 0.084,  0.002], // <<< SNATCHED WAIST
    [1.095, 0.125, 0.092,  0.004],
    [1.148, 0.146, 0.104,  0.006],
    [1.205, 0.172, 0.118,  0.008],
    [1.265, 0.194, 0.128,  0.010],
    [1.325, 0.207, 0.133,  0.011],
    [1.382, 0.214, 0.131,  0.008],
    [1.428, 0.206, 0.119,  0.001],
    [1.466, 0.116, 0.090, -0.005], // sleek collar opening (no neck!)
  ];

  let i = 0;
  while (i < knots.length - 2 && y > knots[i + 1][0]) i++;
  const k0 = knots[i], k1 = knots[i + 1];
  const rawT = clamp01((y - k0[0]) / Math.max(1e-5, k1[0] - k0[0]));
  // Smooth Hermite blend inside segment
  const t = rawT * rawT * (3 - 2 * rawT);
  let rx = lerp(k0[1], k1[1], t);
  let rz = lerp(k0[2], k1[2], t);
  const zOff = lerp(k0[3], k1[3], t);

  // Subtle shoulder/torso squircle shape (flatter front chest & back instead of pure cylinder)
  const squircle = 1 + 0.032 * Math.cos(4 * theta) * smoothstep(1.02, 1.30, y);
  rx *= squircle;
  rz *= squircle;

  // --- ANATOMICAL SCULPTING ---
  let drFront = 0;
  let drBack = 0;
  let drSide = 0;
  let shade = 1.0;

  if (st > 0) {
    // FRONT ANATOMY (+Z)
    const fMask = Math.pow(st, 1.25);

    // 1. Pectoral muscles (rounded left & right lobes, crisp lower fold, sternum cleft)
    const pecY = gauss(y, 1.318, 0.058) * smoothstep(1.222, 1.262, y) * smoothstep(1.426, 1.374, y);
    const pecLobe = Math.exp(-Math.pow((absX - 0.45) / 0.34, 2));
    const pecFull = pecY * pecLobe * fMask;
    drFront += 0.033 * pecFull;
    shade += 0.30 * pecFull; // sculpted highlight on chest crests

    // Sternum valley (clean central cleft between left & right pectorals)
    const sternum = Math.exp(-Math.pow(absX / 0.14, 2)) * gauss(y, 1.315, 0.074) * fMask;
    drFront -= 0.014 * sternum;
    shade -= 0.38 * sternum;

    // Under-pectoral fold (defines the lower edge of the chest cleanly!)
    const underPec = gauss(y, 1.242, 0.017) * smoothstep(0.08, 0.34, absX) * smoothstep(0.88, 0.56, absX) * fMask;
    drFront -= 0.0105 * underPec;
    shade -= 0.34 * underPec;

    // 2. Clavicles & suprasternal notch (upper chest elegance)
    const clav = gauss(y, 1.416, 0.014) * smoothstep(0.14, 0.36, absX) * smoothstep(0.82, 0.56, absX) * fMask;
    drFront += 0.0065 * clav;
    shade += 0.16 * clav;
    const notch = gauss(y, 1.422, 0.020) * Math.exp(-Math.pow(absX / 0.15, 2)) * fMask;
    drFront -= 0.006 * notch;
    shade -= 0.22 * notch;

    // 3. Defined athletic Abdomen / Abs (sleek rectus abdominis + linea alba + oblique troughs)
    const absZone = smoothstep(0.955, 1.005, y) * smoothstep(1.235, 1.185, y) * fMask;
    const abCol = Math.exp(-Math.pow((absX - 0.20) / 0.17, 2));
    // 3 clean subtle horizontal ab segments
    const ab1 = gauss(y, 1.180, 0.022);
    const ab2 = gauss(y, 1.118, 0.021);
    const ab3 = gauss(y, 1.052, 0.023);
    const abBellies = (ab1 * 0.92 + ab2 * 1.0 + ab3 * 0.95) * abCol * absZone;
    drFront += 0.0098 * abBellies;
    shade += 0.22 * abBellies;

    // Vertical linea alba (center line splitting abs cleanly)
    const lineaAlba = Math.exp(-Math.pow(absX / 0.095, 2)) * absZone;
    drFront -= 0.0062 * lineaAlba;
    shade -= 0.28 * lineaAlba;

    // Horizontal tendinous intersections separating ab pairs
    const abLine1 = gauss(y, 1.150, 0.0095) * abCol * absZone;
    const abLine2 = gauss(y, 1.086, 0.0095) * abCol * absZone;
    const abLine3 = gauss(y, 1.018, 0.0110) * abCol * absZone;
    const abGrooves = abLine1 + abLine2 + abLine3;
    drFront -= 0.0046 * abGrooves;
    shade -= 0.22 * abGrooves;

    // Semilunar / oblique grooves framing the abs at the sides
    const obliqueGroove = Math.exp(-Math.pow((absX - 0.48) / 0.13, 2)) * absZone;
    drFront -= 0.0058 * obliqueGroove;
    shade -= 0.20 * obliqueGroove;

    // Lower ribcage subtle contour
    const ribs = gauss(y, 1.215, 0.032) * smoothstep(0.32, 0.62, absX) * fMask;
    drFront += 0.0055 * ribs;
  } else {
    // BACK ANATOMY (-Z)
    const bMask = Math.pow(-st, 1.25);

    // Spine furrow running smoothly down center back
    const spineGroove = Math.exp(-Math.pow(absX / 0.14, 2)) * smoothstep(0.95, 1.05, y) * smoothstep(1.45, 1.38, y) * bMask;
    drBack -= 0.0095 * spineGroove;
    shade -= 0.26 * spineGroove;

    // Scapulae (shoulder blades)
    const scap = gauss(y, 1.345, 0.056) * Math.exp(-Math.pow((absX - 0.44) / 0.26, 2)) * bMask;
    drBack += 0.011 * scap;
    shade += 0.16 * scap;

    // Lumbar lordosis dip above hips
    const lumbar = gauss(y, 1.045, 0.055) * bMask;
    drBack -= 0.007 * lumbar;
    shade -= 0.10 * lumbar;
  }

  // Slight lat flare accentuating the athletic V-taper
  const lats = gauss(y, 1.275, 0.072) * Math.pow(absX, 1.8);
  drSide += 0.006 * lats;

  // Apply offsets cleanly along ellipse direction
  const fx = ct * (rx + offsetOut) + ct * drSide;
  const fz = zOff + st * (rz + offsetOut) + (st > 0 ? drFront : -drBack);

  return {
    x: fx,
    y,
    z: fz,
    shade: clamp(shade, 0.62, 1.34),
  };
}

/**
 * Builds the high-detail sculpted inner black compression shirt directly from evalTorsoPoint
 * with real baked anatomical AO shading in vertex colors!
 */
function buildSculptedShirtGeo(radialSegs = 40, ySteps = 26) {
  const yMin = 0.905;
  const yMax = 1.466;
  const stride = radialSegs + 1;
  const positions = [];
  const uvs = [];
  const shades = [];
  const indices = [];

  for (let r = 0; r <= ySteps; r++) {
    const v = r / ySteps;
    const y = lerp(yMin, yMax, v);
    for (let s = 0; s < stride; s++) {
      const u = s / radialSegs;
      const theta = u * Math.PI * 2;
      const pt = evalTorsoPoint(y, theta, 0);
      positions.push(pt.x, pt.y, pt.z);
      uvs.push(u, v);
      // Slight fabric rim darkening near waist belt & collar edge
      const hemAO = 0.86 + 0.14 * smoothstep(yMin, yMin + 0.045, y);
      const collarAO = 0.90 + 0.10 * smoothstep(yMax, yMax - 0.032, y);
      shades.push(pt.shade * hemAO * collarAO);
    }
  }

  for (let r = 0; r < ySteps; r++) {
    for (let s = 0; s < radialSegs; s++) {
      const a = r * stride + s;
      const b = a + 1;
      const c = (r + 1) * stride + s;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  // Bottom & top caps
  const addCap = (rIdx, yCap, flip, capShade) => {
    const ci = positions.length / 3;
    positions.push(0, yCap, 0);
    uvs.push(0.5, 0.5);
    shades.push(capShade);
    const base = rIdx * stride;
    for (let s = 0; s < radialSegs; s++) {
      if (flip) indices.push(ci, base + s, base + s + 1);
      else indices.push(ci, base + s + 1, base + s);
    }
  };
  addCap(0, yMin, true, 0.7);
  addCap(ySteps, yMax - 0.008, false, 0.45);
  ensureOutwardWinding(positions, indices);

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
 * Thick open-front cropped rose-pink moto jacket hugging the exact torso contour.
 * Front gap opens smoothly over the chest so the sculpted black shirt (pecs & abs)
 * is clearly visible and framed nicely!
 */
function buildContourJacketGeo(thickness = 0.017, arcSegs = 36, ySteps = 18) {
  const yMin = 1.005;
  const yMax = 1.462;
  const cols = arcSegs + 1;
  const positions = [];
  const uvs = [];
  const shades = [];
  const indices = [];

  const evalGap = (v) => {
    // Wider chest opening to showcase the sculpted black compression tee!
    return lerp(0.56, 0.78, smoothstep(0.0, 0.85, v));
  };

  const writeLayer = (offsetOut, vFlip, shadeMul) => {
    const base = positions.length / 3;
    for (let r = 0; r <= ySteps; r++) {
      const v = r / ySteps;
      const y = lerp(yMin, yMax, v);
      const gap = evalGap(v);
      const aStart = Math.PI * 0.5 + gap;
      const aEnd = Math.PI * 2.5 - gap;
      // Subtle jacket flare at very bottom edge
      const bottomFlare = gauss(v, 0, 0.14) * 0.003;
      const baseOff = offsetOut + 0.009 + bottomFlare;

      for (let s = 0; s < cols; s++) {
        const u = s / arcSegs;
        const theta = aStart + u * (aEnd - aStart);
        const pt = evalTorsoPoint(y, theta, baseOff);
        // Smooth subtle leather shading (richer near waist seam & underarms)
        const edgeShade = 0.88 + 0.12 * smoothstep(0, 0.12, Math.min(u, 1 - u));
        const vertShade = 0.90 + 0.14 * smoothstep(0.0, 0.75, v);
        positions.push(pt.x, pt.y, pt.z);
        uvs.push(u, vFlip ? 1 - v : v);
        shades.push(clamp(shadeMul * edgeShade * vertShade * (0.9 + 0.1 * pt.shade), 0.68, 1.18));
      }
    }
    return base;
  };

  const outerBase = writeLayer(thickness, false, 1.0);
  const innerBase = writeLayer(0, true, 0.68);

  // Outer shell (outward normals)
  for (let r = 0; r < ySteps; r++) {
    for (let s = 0; s < arcSegs; s++) {
      const a = outerBase + r * cols + s;
      const b = a + 1;
      const c = outerBase + (r + 1) * cols + s;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  // Inner lining (inward facing away from tee)
  for (let r = 0; r < ySteps; r++) {
    for (let s = 0; s < arcSegs; s++) {
      const a = innerBase + r * cols + s;
      const b = a + 1;
      const c = innerBase + (r + 1) * cols + s;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }
  // Thick front left/right placket caps
  for (let r = 0; r < ySteps; r++) {
    const o0 = outerBase + r * cols;
    const o1 = outerBase + (r + 1) * cols;
    const i0 = innerBase + r * cols;
    const i1 = innerBase + (r + 1) * cols;
    indices.push(o0, i0, o1, o1, i0, i1);

    const o2 = outerBase + r * cols + arcSegs;
    const o3 = outerBase + (r + 1) * cols + arcSegs;
    const i2 = innerBase + r * cols + arcSegs;
    const i3 = innerBase + (r + 1) * cols + arcSegs;
    indices.push(o2, o3, i2, o3, i3, i2);
  }
  // Bottom & top thickness caps
  for (let s = 0; s < arcSegs; s++) {
    const ob0 = outerBase + s, ob1 = ob0 + 1;
    const ib0 = innerBase + s, ib1 = ib0 + 1;
    indices.push(ob0, ob1, ib0, ob1, ib1, ib0);

    const ot0 = outerBase + ySteps * cols + s, ot1 = ot0 + 1;
    const it0 = innerBase + ySteps * cols + s, it1 = it0 + 1;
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
 * Conforming surface ribbon strip lying flush on the torso/jacket surface.
 * Zero floating boxes!
 */
function buildTorsoRibbonGeo(samples, { offsetOut = 0.028, halfWidthRad = 0.055, thickness = 0.008 } = {}) {
  const n = samples.length;
  const positions = [];
  const uvs = [];
  const indices = [];

  const writeRing = (rOff, wSign, zMul) => {
    const base = positions.length / 3;
    for (let i = 0; i < n; i++) {
      const { y, theta, hw = halfWidthRad } = samples[i];
      const pt = evalTorsoPoint(y, theta + wSign * hw, offsetOut + rOff);
      positions.push(pt.x, pt.y, pt.z);
      uvs.push(wSign > 0 ? 1 : 0, i / Math.max(1, n - 1));
    }
    return base + zMul * 0;
  };

  // 4 rails around the strip perimeter (outer L, outer R, inner L, inner R)
  const oL = writeRing(thickness, -1, 0);
  const oR = writeRing(thickness, +1, 0);
  const iL = writeRing(0, -1, 0);
  const iR = writeRing(0, +1, 0);

  for (let i = 0; i < n - 1; i++) {
    // outer face
    indices.push(oL + i, oL + i + 1, oR + i, oR + i, oL + i + 1, oR + i + 1);
    // inner face
    indices.push(iL + i, iR + i, iL + i + 1, iR + i, iR + i + 1, iL + i + 1);
    // side walls
    indices.push(oL + i, iL + i, oL + i + 1, oL + i + 1, iL + i, iL + i + 1);
    indices.push(oR + i, oR + i + 1, iR + i, oR + i + 1, iR + i + 1, iR + i);
  }
  // end caps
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
 * Conforming open collar shell sitting cleanly on top of the jacket neck opening.
 */
function buildMandarinCollarGeo(thickness = 0.014, arcSegs = 28) {
  const rings = [
    { y: 1.448, rx: 0.114, rz: 0.092, z: -0.005, gap: 0.72 },
    { y: 1.472, rx: 0.109, rz: 0.089, z: -0.005, gap: 0.78 },
    { y: 1.494, rx: 0.104, rz: 0.086, z: -0.005, gap: 0.85 },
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
 * Accumulates ALL sculpted biker body & outfit parts into ONE SINGLE unified SkinnedMesh
 * with per-vertex RGB colors, baked anatomical shading, and Float32Array skinIndex/skinWeight.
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
    add(geo, colorHex, { pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1], colorFn = null } = {}, weightFn) {
      const m = new Mesh(geo, null);
      m.position.set(pos[0], pos[1], pos[2]);
      m.rotation.set(rot[0], rot[1], rot[2]);
      m.scale.set(scale[0], scale[1], scale[2]);
      m.updateWorldMatrix(true, false);
      const e = m.matrixWorld.elements;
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
        let rgb = colorFn ? colorFn(wx, wy, wz, baseRgb, s) : mulRgb(baseRgb, s);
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
  };
}

/**
 * Places and orients a Bone cleanly in WORLD space so its local +Y axis points
 * directly along `worldDir` toward its child/tail, and its local +Z/+X axes
 * align naturally with the limb's anatomical flexion plane!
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
 * Builds the polished single-mesh "Made (Biker 3D)" character template:
 * - ONE SINGLE opaque unified SkinnedMesh ("Made Cuerpo") with verified outward normals
 * - Anatomically sculpted inner black compression shirt (pectorals, sternum valley,
 *   collarbones, defined abs, obliques, ribs, spine groove, lumbar curve)
 * - Cropped open-front satin rose-pink moto jacket hugging the exact torso contour
 *   with folded plum lapels, curved pearl racing stripes, and chrome zippers
 * - Sculpted athletic arms (deltoid, bicep/tricep, elbow, forearm), armored gloves,
 *   and 5 properly oriented articulated fingers + anatomically abducted thumb per hand
 * - Sculpted hips/glutes, thighs (quads/hamstrings), knees, calves, and contoured
 *   moto boots flush at y = 0.000
 * - Clean 0.22m floating black logo cube head rotated 50° on Y (NO corner cubes!)
 * - Clean 38-bone humanoid FK Skeleton where EVERY bone & leaf bone (feet, thumbs,
 *   finger tips) points cleanly along its true anatomical segment!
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

  // Single strictly OPAQUE unified PBR vertex-color material for the whole sculpted character
  const matUnifiedBody = new StandardMaterial({
    name: 'Made · Cuerpo Unificado',
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.36,
    metalness: 0.14,
    shininess: 64,
    transparent: false,
    opacity: 1,
    depthWrite: true,
    side: 'front',
  });

  // Rich cohesive biker palette baked cleanly into vertex colors
  const COL_JACKET = 0xdb4789;   // satin rose-pink biker leather
  const COL_PLUM   = 0x7e1c4a;   // deep plum contrast lapels, belt & collar
  const COL_PEARL  = 0xf8eff4;   // crisp pearl racing stripes
  const COL_TEE    = 0x1d1c24;   // sculpted charcoal-black fitted compression shirt
  const COL_PANTS  = 0x171822;   // slim obsidian moto denim
  const COL_GLOVES = 0x201c26;   // dark riding gloves & fingers
  const COL_BOOTS  = 0x121218;   // black leather moto boots
  const COL_SOLE   = 0x262632;   // subtle slate sole rim for clean ground read
  const COL_CHROME = 0xe2e8f4;   // brushed chrome zipper & buckle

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
  // 1. PROPERLY ORIENTED 38-BONE HUMANOID + 5-FINGER FK SKELETON
  //    Every bone's local +Y points cleanly toward its child/tail!
  //    (Foot points FORWARD to toes, Thumb & all FingerTips point OUT along phalanges!)
  // =========================================================================
  const bones = [];
  const boneIndexMap = new Map();
  const regBone = (b) => {
    boneIndexMap.set(b.name, bones.length);
    bones.push(b);
    return b;
  };

  const hipsPos = [0, 0.905, -0.004];
  const spinePos = [0, 1.050, 0.002];
  const chestPos = [0, 1.240, 0.008];
  const headPos = [0, 1.635, 0.012];

  const hips = regBone(createOrientedBone('Hips', root, hipsPos, vSub(spinePos, hipsPos), vLen(vSub(spinePos, hipsPos)), [0, 0, 1]));
  const spine = regBone(createOrientedBone('Spine', hips, spinePos, vSub(chestPos, spinePos), vLen(vSub(chestPos, spinePos)), [0, 0, 1]));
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

  const armJoints = {
    L: {
      clav: [-0.090, 1.405, -0.004],
      shoulder: [-0.214, 1.402, -0.005],
      elbow: [-0.326, 1.132, -0.012],
      wrist: [-0.418, 0.876, 0.008],
    },
    R: {
      clav: [0.090, 1.405, -0.004],
      shoulder: [0.214, 1.402, -0.005],
      elbow: [0.326, 1.132, -0.012],
      wrist: [0.418, 0.876, 0.008],
    },
  };

  const legJoints = {
    L: {
      hip: [-0.104, 0.878, -0.002],
      knee: [-0.114, 0.492, 0.014],
      ankle: [-0.120, 0.088, -0.014],
      toe: [-0.106, 0.036, 0.148],
    },
    R: {
      hip: [0.104, 0.878, -0.002],
      knee: [0.114, 0.492, 0.014],
      ankle: [0.120, 0.088, -0.014],
      toe: [0.106, 0.036, 0.148],
    },
  };

  // Anatomical finger & thumb definitions in RIGHT-side local hand space relative to wrist
  // (palms face INWARD toward thighs; +X = back of hand, -X = palm interior, +Z = thumb/index side).
  // Left side mirrors X cleanly!
  // Middle is listed first so Hand.getWorldTail() points cleanly straight down the palm center!
  const fingerDefs = [
    {
      key: 'Middle',
      base: [-0.005, -0.085, 0.009],
      dir1: [-0.16, -0.99, 0.02],
      dir2: [-0.24, -0.97, 0.01],
      len1: 0.042, len2: 0.037, r1: 0.0098, r2: 0.0081,
      hintZ: [0, 0, 1],
    },
    {
      key: 'Thumb',
      base: [-0.018, -0.022, 0.036],
      dir1: [-0.38, -0.72, 0.58],
      dir2: [-0.30, -0.82, 0.48],
      len1: 0.034, len2: 0.028, r1: 0.0112, r2: 0.0092,
      hintZ: [0, 0, 1],
    },
    {
      key: 'Index',
      base: [-0.004, -0.080, 0.029],
      dir1: [-0.14, -0.98, 0.14],
      dir2: [-0.22, -0.97, 0.10],
      len1: 0.037, len2: 0.033, r1: 0.0096, r2: 0.0079,
      hintZ: [0, 0, 1],
    },
    {
      key: 'Ring',
      base: [-0.005, -0.081, -0.012],
      dir1: [-0.17, -0.98, -0.07],
      dir2: [-0.25, -0.96, -0.06],
      len1: 0.038, len2: 0.034, r1: 0.0092, r2: 0.0075,
      hintZ: [0, 0, 1],
    },
    {
      key: 'Pinky',
      base: [-0.004, -0.075, -0.031],
      dir1: [-0.18, -0.97, -0.17],
      dir2: [-0.26, -0.95, -0.14],
      len1: 0.030, len2: 0.026, r1: 0.0080, r2: 0.0065,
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
    const handDir = [-side * 0.14, -0.99, 0.03];

    const clavicle = regBone(createOrientedBone('Shoulder.' + s, chest, aj.clav, clavDir, vLen(clavDir), [0, 0, 1]));
    const upperArm = regBone(createOrientedBone('UpperArm.' + s, clavicle, aj.shoulder, upDir, vLen(upDir), [0, 0, 1]));
    const forearm = regBone(createOrientedBone('Forearm.' + s, upperArm, aj.elbow, foreDir, vLen(foreDir), [0, 0, 1]));
    const hand = regBone(createOrientedBone('Hand.' + s, forearm, aj.wrist, handDir, 0.088, [0, 0, 1]));

    const fFrames = [];
    for (const f of fingerDefs) {
      // Mirror X by `side` (+1 right, -1 left) so palms & thumb always face cleanly inward!
      const p0 = [
        aj.wrist[0] + side * f.base[0],
        aj.wrist[1] + f.base[1],
        aj.wrist[2] + f.base[2],
      ];
      const d1 = vNorm([side * f.dir1[0], f.dir1[1], f.dir1[2]]);
      const d2 = vNorm([side * f.dir2[0], f.dir2[1], f.dir2[2]]);
      const p1 = vAdd(p0, vScale(d1, f.len1));
      const p2 = vAdd(p1, vScale(d2, f.len2));

      // Orient BOTH proximal AND distal finger bones cleanly along their phalanx!
      // For the thumb, use a palmar-normal hint so local rotation curls cleanly across the palm.
      const fHintZ = f.key === 'Thumb'
        ? vNorm([side * 0.55, 0.18, 0.82])
        : f.hintZ;

      const f1 = regBone(createOrientedBone(f.key + '.' + s, hand, p0, d1, f.len1, fHintZ));
      const f2 = regBone(createOrientedBone(f.key + 'Tip.' + s, f1, p1, d2, f.len2, fHintZ));

      fFrames.push({
        ...f,
        p0, p1, p2, d1, d2,
        b1: boneIndexMap.get(f1.name),
        b2: boneIndexMap.get(f2.name),
      });
    }
    handBoneFrames[s] = { wrist: aj.wrist, fingers: fFrames };
  }

  for (const side of [-1, 1]) {
    const s = side < 0 ? 'L' : 'R';
    const lj = legJoints[s];
    const thighDir = vSub(lj.knee, lj.hip);
    const shinDir = vSub(lj.ankle, lj.knee);
    const footDir = vSub(lj.toe, lj.ankle);

    const thigh = regBone(createOrientedBone('Thigh.' + s, hips, lj.hip, thighDir, vLen(thighDir), [0, 0, 1]));
    const shin = regBone(createOrientedBone('Shin.' + s, thigh, lj.knee, shinDir, vLen(shinDir), [0, 0, 1]));
    // Foot bone points FORWARD toward the boot toe box (NOT straight up into the shin!)
    regBone(createOrientedBone('Foot.' + s, shin, lj.ankle, footDir, vLen(footDir), [0, 1, 0]));
  }

  root.updateWorldMatrix(true, true);
  const skeleton = new Skeleton(bones);

  const bi = (n) => boneIndexMap.get(n);

  // =========================================================================
  // 2. HIGH-QUALITY ANATOMICAL SKIN WEIGHTS (capsule & axis projection)
  //    Zero L/R cross-bleed, zero head weights, crisp fingers & boots!
  // =========================================================================
  const wTorso = (_x, y) => {
    const tSpine = smoothstep(0.895, 1.14, y);
    const tChest = smoothstep(1.12, 1.36, y);
    return [
      [bi('Hips'), 1 - tSpine],
      [bi('Spine'), tSpine * (1 - tChest)],
      [bi('Chest'), tChest],
    ];
  };

  const makeArmWeightFn = (s) => {
    const aj = armJoints[s];
    const bChest = bi('Chest');
    const bClav = bi('Shoulder.' + s);
    const bUp = bi('UpperArm.' + s);
    const bFore = bi('Forearm.' + s);
    const bHand = bi('Hand.' + s);

    const uDir = vNorm(vSub(aj.elbow, aj.shoulder));
    const uLen = vLen(vSub(aj.elbow, aj.shoulder));
    const fDir = vNorm(vSub(aj.wrist, aj.elbow));
    const fLen = vLen(vSub(aj.wrist, aj.elbow));

    return (x, y, z) => {
      const p = [x, y, z];
      const dUp = vDot(vSub(p, aj.shoulder), uDir);
      const dFore = vDot(vSub(p, aj.elbow), fDir);

      // Wide smooth shoulder transition so raising/lowering arms never collapses the deltoid
      const toArm = smoothstep(-0.088, 0.105, dUp);
      const wChest = (1 - toArm) * 0.42;
      const wClav = (1 - toArm) * 0.58;

      // Smooth elbow transition centered on elbow joint
      const toFore = smoothstep(uLen - 0.105, uLen + 0.085, dUp);
      // Smooth wrist transition centered right above glove cuff
      const toHand = smoothstep(fLen - 0.055, fLen + 0.025, dFore);

      const wUp = toArm * (1 - toFore);
      const wFore = toArm * toFore * (1 - toHand);
      const wHand = toArm * toFore * toHand;
      return [[bChest, wChest], [bClav, wClav], [bUp, wUp], [bFore, wFore], [bHand, wHand]];
    };
  };

  const makeLegWeightFn = (s) => {
    const lj = legJoints[s];
    const bHips = bi('Hips');
    const bThigh = bi('Thigh.' + s);
    const bShin = bi('Shin.' + s);
    const bFoot = bi('Foot.' + s);

    return (_x, y) => {
      const toThigh = smoothstep(lj.hip[1] + 0.085, lj.hip[1] - 0.145, y);
      const toShin = smoothstep(lj.knee[1] + 0.120, lj.knee[1] - 0.110, y);
      const toFoot = smoothstep(lj.ankle[1] + 0.068, lj.ankle[1] - 0.022, y);

      const wH = 1 - toThigh;
      const wT = toThigh * (1 - toShin);
      const wS = toShin * (1 - toFoot);
      const wF = toShin * toFoot;
      return [[bHips, wH], [bThigh, wT], [bShin, wS], [bFoot, wF]];
    };
  };

  const wRigid = (boneName) => {
    const idx = bi(boneName);
    return () => [[idx, 1]];
  };

  // =========================================================================
  // 3. SCULPT EVERYTHING INTO ONE SINGLE UNIFIED MESH ("Made Cuerpo")
  // =========================================================================
  const body = createUnifiedBodyBuilder('Made Cuerpo', boneIndexMap);

  // --- A. Sculpted Black Fitted Compression Shirt (Pecs, Sternum, Abs, Obliques, Clavicles!) ---
  const shirtGeo = buildSculptedShirtGeo(40, 26);
  body.add(shirtGeo, COL_TEE, {
    colorFn: (_x, _y, _z, base, shade) => {
      // Soft matte sheen on raised chest/ab crests + deep charcoal AO in valleys
      const coolHighlight = [0.22, 0.22, 0.28];
      const tHi = clamp01((shade - 1.0) * 1.45);
      const lit = mulRgb(base, clamp(shade, 0.56, 1.38));
      return mixRgb(lit, coolHighlight, tHi * 0.42);
    },
  }, wTorso);

  // Subtle dark neck-hole lining inside top collar opening
  body.add(buildOrganicLoft([
    { y: 1.454, rx: 0.104, rz: 0.082, z: -0.005, shade: 0.52 },
    { y: 1.466, rx: 0.104, rz: 0.082, z: -0.005, shade: 0.42 },
  ], 24), COL_PLUM, {}, wRigid('Chest'));

  // --- B. Cropped Open-Front Satin Rose-Pink Biker Jacket (conforms to torso!) ---
  const jacketGeo = buildContourJacketGeo(0.017, 36, 18);
  body.add(jacketGeo, COL_JACKET, {}, wTorso);

  // Sleek plum mandarin collar wrapping cleanly around the back/sides
  body.add(buildMandarinCollarGeo(0.014, 28), COL_PLUM, {}, wRigid('Chest'));

  // Conforming folded plum biker lapels + curved pearl racing stripes + chrome zipper trim
  for (const side of [-1, 1]) {
    const gapSamples = [];
    const stripeSamples = [];
    const zipSamples = [];
    for (let i = 0; i <= 12; i++) {
      const v = i / 12;
      const y = lerp(1.015, 1.452, v);
      const gap = jacketGeo._evalGap(v);
      const edgeTheta = Math.PI * 0.5 + side * gap;
      gapSamples.push({ y, theta: edgeTheta, hw: 0.085 });
      stripeSamples.push({ y, theta: edgeTheta + side * 0.19, hw: 0.055 });
      zipSamples.push({ y, theta: edgeTheta - side * 0.015, hw: 0.022 });
    }
    // Folded plum lapel trim hugging the front edge of the jacket
    body.add(buildTorsoRibbonGeo(gapSamples, { offsetOut: 0.025, thickness: 0.011 }), COL_PLUM, {}, wTorso);
    // Crisp pearl racing stripe following the chest curve
    body.add(buildTorsoRibbonGeo(stripeSamples.slice(2, 11), { offsetOut: 0.027, thickness: 0.006 }), COL_PEARL, {}, wTorso);
    // Metallic chrome front zipper track
    body.add(buildTorsoRibbonGeo(zipSamples, { offsetOut: 0.029, thickness: 0.007 }), COL_CHROME, {}, wTorso);

    // Back chevron racing stripes hugging upper back curve
    const backSamples = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      const y = lerp(1.275, 1.375, t);
      const th = -Math.PI * 0.5 + side * lerp(0.06, 0.72, t);
      backSamples.push({ y, theta: th, hw: 0.048 });
    }
    body.add(buildTorsoRibbonGeo(backSamples, { offsetOut: 0.026, thickness: 0.006 }), COL_PEARL, {}, wRigid('Chest'));

    // Sleek plum shoulder epaulets hugging the upper shoulder slope
    const epauletSamples = [];
    for (let i = 0; i <= 6; i++) {
      const t = i / 6;
      const y = lerp(1.425, 1.452, Math.sin(t * Math.PI));
      const th = Math.PI * 0.5 + side * lerp(1.12, 1.56, t);
      epauletSamples.push({ y, theta: th, hw: 0.14 });
    }
    body.add(buildTorsoRibbonGeo(epauletSamples, { offsetOut: 0.025, thickness: 0.009 }), COL_PLUM, {}, wRigid('Chest'));
  }

  // --- C. Sculpted Cinched Belt & Chrome Buckle ---
  const beltRings = [];
  for (let i = 0; i <= 4; i++) {
    const t = i / 4;
    const y = lerp(0.922, 0.976, t);
    beltRings.push({
      y,
      rx: lerp(0.175, 0.145, t),
      rz: lerp(0.120, 0.103, t),
      z: lerp(-0.004, -0.002, t),
      shade: 0.92 + 0.12 * Math.sin(t * Math.PI),
    });
  }
  body.add(buildOrganicLoft(beltRings, 32), COL_PLUM, {}, wRigid('Hips'));
  body.add(new BoxGeometry(0.070, 0.046, 0.018), COL_CHROME, { pos: [0, 0.949, 0.114] }, wRigid('Hips'));
  body.add(new BoxGeometry(0.046, 0.026, 0.022), COL_PLUM, { pos: [0, 0.949, 0.115] }, wRigid('Hips'));

  // --- D. Sculpted Arms, Sleeves, Armored Gloves & 5 REAL Fingers (100% outward normals!) ---
  for (const side of [-1, 1]) {
    const s = side < 0 ? 'L' : 'R';
    const aj = armJoints[s];
    const wArm = makeArmWeightFn(s);

    // Continuous loft from wrist -> forearm -> elbow -> bicep/tricep -> deltoid cap!
    // Built with parallel-transport frames and verified outward winding (NEVER inside-out!)
    const armProfile = [
      // [segment (0=U,1=F), t, rx, rz, shade]
      [1, 1.00, 0.041, 0.040, 0.88], // wrist cuff
      [1, 0.82, 0.047, 0.045, 0.94],
      [1, 0.56, 0.056, 0.053, 1.00], // lower forearm
      [1, 0.30, 0.062, 0.060, 1.04], // upper forearm / brachioradialis
      [1, 0.12, 0.061, 0.059, 0.96],
      [0, 1.00, 0.061, 0.059, 0.93], // elbow joint center
      [0, 0.88, 0.065, 0.064, 0.96],
      [0, 0.70, 0.072, 0.076, 1.02], // bicep/tricep fullness
      [0, 0.45, 0.078, 0.082, 1.06],
      [0, 0.22, 0.082, 0.083, 1.08], // deltoid
      [0, 0.04, 0.083, 0.082, 1.06],
      [0, -0.06, 0.068, 0.068, 0.94], // rounded top shoulder cap tucking cleanly into torso
    ];

    const armRings = armProfile.map(([seg, t, rx, rz, shade]) => {
      const pt = seg === 0 ? lerpP(aj.shoulder, aj.elbow, t) : lerpP(aj.elbow, aj.wrist, t);
      return {
        x: pt[0], y: pt[1], z: pt[2],
        rx, rz, shade,
        eval: (_th, ct, st) => {
          // Subtle anatomical bicep front bulge & tricep back fullness on upper arm
          let mul = 1;
          if (seg === 0 && t > 0.2 && t < 0.85) {
            const m = Math.sin(((t - 0.2) / 0.65) * Math.PI);
            if (st > 0) mul += 0.06 * m * st * st; // front bicep
            else mul += 0.04 * m * st * st; // back tricep
          }
          // Subtle elbow outer flatness
          if (seg === 0 && t > 0.88) mul += 0.025 * Math.abs(ct);
          return { rx: rx * mul, rz: rz * mul };
        },
      };
    });

    const armGeo = buildOrganicLoft(armRings, 26, {
      capBottom: true,
      capTop: true,
      baseAxis: [side, 0, 0],
    });
    body.add(armGeo, COL_JACKET, {}, wArm);

    // Outer sleeve pearl racing stripe hugging the upper arm loft cleanly
    const uMid = lerpP(aj.shoulder, aj.elbow, 0.44);
    const uDir = vNorm(vSub(aj.elbow, aj.shoulder));
    const lat = vNorm(vSub([side, 0, 0], vScale(uDir, vDot([side, 0, 0], uDir))));
    body.add(
      buildOrganicLoft([
        { ...vecToObj(vAdd(lerpP(aj.shoulder, aj.elbow, 0.16), vScale(lat, 0.080))), rx: 0.008, rz: 0.013 },
        { ...vecToObj(vAdd(uMid, vScale(lat, 0.077))), rx: 0.008, rz: 0.013 },
        { ...vecToObj(vAdd(lerpP(aj.shoulder, aj.elbow, 0.78), vScale(lat, 0.067))), rx: 0.007, rz: 0.012 },
      ], 10, { baseAxis: [0, 0, 1] }),
      COL_PEARL,
      {},
      wArm
    );

    // Plum elbow flex guard pad sitting snugly at back of elbow
    const elbowPadPts = [
      { x: aj.elbow[0] + side * 0.005, y: aj.elbow[1] - 0.046, z: aj.elbow[2] - 0.056, rx: 0.032, rz: 0.018 },
      { x: aj.elbow[0] + side * 0.006, y: aj.elbow[1],         z: aj.elbow[2] - 0.062, rx: 0.044, rz: 0.022 },
      { x: aj.elbow[0] + side * 0.005, y: aj.elbow[1] + 0.046, z: aj.elbow[2] - 0.056, rx: 0.032, rz: 0.018 },
    ];
    body.add(buildOrganicLoft(elbowPadPts, 14), COL_PLUM, {}, wRigid('Forearm.' + s));

    // Chrome wrist cuff zip
    const wristZipA = vAdd(lerpP(aj.elbow, aj.wrist, 0.76), [side * 0.044, 0, 0.010]);
    const wristZipB = vAdd(lerpP(aj.elbow, aj.wrist, 0.96), [side * 0.039, 0, 0.010]);
    body.add(buildOrganicLoft([
      { ...vecToObj(wristZipA), rx: 0.006, rz: 0.007 },
      { ...vecToObj(wristZipB), rx: 0.006, rz: 0.007 },
    ], 8), COL_CHROME, {}, wRigid('Forearm.' + s));

    // --- Armored Riding Glove + Sculpted Palm + Thenar Thumb Pad + 5 Fingers ---
    const wx = aj.wrist[0], wy = aj.wrist[1], wz = aj.wrist[2];

    // Glove cuff collar
    body.add(buildOrganicLoft([
      { x: wx - side * 0.001, y: wy - 0.010, z: wz, rx: 0.043, rz: 0.043 },
      { x: wx + side * 0.006, y: wy + 0.016, z: wz, rx: 0.046, rz: 0.045 },
      { x: wx + side * 0.012, y: wy + 0.036, z: wz, rx: 0.048, rz: 0.046 },
    ], 18), COL_GLOVES, {}, wRigid('Hand.' + s));

    // Sculpted palm (contoured metacarpal block — wider front-to-back, slimmer side-to-side!)
    const palmRings = [
      { x: wx - side * 0.005, y: wy - 0.084, z: wz + 0.002, rx: 0.016, rz: 0.042, shade: 0.92 },
      { x: wx - side * 0.004, y: wy - 0.068, z: wz + 0.005, rx: 0.021, rz: 0.046, shade: 1.00 },
      { x: wx - side * 0.002, y: wy - 0.040, z: wz + 0.008, rx: 0.023, rz: 0.047, shade: 1.03 },
      { x: wx - side * 0.001, y: wy - 0.014, z: wz + 0.004, rx: 0.024, rz: 0.042, shade: 0.96 },
      { x: wx,                y: wy - 0.002, z: wz + 0.001, rx: 0.030, rz: 0.038, shade: 0.90 },
    ];
    body.add(buildOrganicLoft(palmRings, 20), COL_GLOVES, {}, wRigid('Hand.' + s));

    // Subtle sculpted thenar muscle pad connecting thumb cleanly to palm
    body.add(buildOrganicLoft([
      { x: wx - side * 0.016, y: wy - 0.040, z: wz + 0.024, rx: 0.014, rz: 0.016 },
      { x: wx - side * 0.014, y: wy - 0.024, z: wz + 0.033, rx: 0.015, rz: 0.018 },
      { x: wx - side * 0.008, y: wy - 0.012, z: wz + 0.028, rx: 0.012, rz: 0.014 },
    ], 12), COL_GLOVES, {}, wRigid('Hand.' + s));

    // Rose-pink armored knuckle guard curved cleanly across back of hand
    body.add(buildOrganicLoft([
      { x: wx + side * 0.012, y: wy - 0.072, z: wz - 0.032, rx: 0.009, rz: 0.011 },
      { x: wx + side * 0.016, y: wy - 0.072, z: wz - 0.004, rx: 0.011, rz: 0.014 },
      { x: wx + side * 0.015, y: wy - 0.071, z: wz + 0.026, rx: 0.009, rz: 0.011 },
    ], 12), COL_JACKET, {}, wRigid('Hand.' + s));

    // 5 Articulated sculpted fingers (continuous loft per finger — smooth knuckles & tips, 100% outward!)
    const bHandIdx = bi('Hand.' + s);
    for (const f of handBoneFrames[s].fingers) {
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
      const p0Back = vSub(p0, vScale(d1, r1 * 0.45));
      const p01a = lerpP(p0, p1, 0.25);
      const p01b = lerpP(p0, p1, 0.65);
      const p1Pre = vSub(p1, vScale(d1, r1 * 0.28));
      const p1Post = vAdd(p1, vScale(d2, r1 * 0.28));
      const p12 = lerpP(p1, p2, 0.55);
      const p2Tip = vAdd(p2, vScale(d2, r2 * 0.42));

      const fGeo = buildOrganicLoft([
        { ...vecToObj(p0Back), rx: r1 * 0.72, rz: r1 * 0.68, shade: 0.86 },
        { ...vecToObj(p0),     rx: r1 * 1.04, rz: r1 * 0.96, shade: 0.95 },
        { ...vecToObj(p01a),   rx: r1 * 0.96, rz: r1 * 0.90, shade: 1.00 },
        { ...vecToObj(p01b),   rx: r1 * 0.94, rz: r1 * 0.88, shade: 1.00 },
        { ...vecToObj(p1Pre),  rx: r1 * 0.98, rz: r1 * 0.92, shade: 1.04 },
        { ...vecToObj(p1),     rx: r1 * 1.00, rz: r1 * 0.92, shade: 1.06 }, // crisp knuckle swell
        { ...vecToObj(p1Post), rx: r1 * 0.92, rz: r1 * 0.86, shade: 1.00 },
        { ...vecToObj(p12),    rx: r2 * 0.96, rz: r2 * 0.88, shade: 1.02 },
        { ...vecToObj(p2),     rx: r2 * 0.84, rz: r2 * 0.78, shade: 0.98 },
        { ...vecToObj(p2Tip),  rx: r2 * 0.48, rz: r2 * 0.44, shade: 0.90 },
      ], 12, { capBottom: true, capTop: true, baseAxis: [side, 0, 0] });

      body.add(fGeo, COL_GLOVES, {}, wFinger);
    }
  }

  // --- E. Sculpted Flared Pelvis, Hips & Glutes ---
  const hipRings = [
    { y: 0.775, rx: 0.168, rz: 0.114, z: -0.006, shade: 0.86 },
    { y: 0.818, rx: 0.186, rz: 0.128, z: -0.006, shade: 0.96 },
    { y: 0.862, rx: 0.194, rz: 0.135, z: -0.004, shade: 1.04 }, // sculpted athletic hip curve
    { y: 0.898, rx: 0.188, rz: 0.129, z: -0.004, shade: 1.00 },
    { y: 0.938, rx: 0.175, rz: 0.120, z: -0.004, shade: 0.92 },
  ].map((rg) => ({
    ...rg,
    eval: (_th, ct, st) => {
      // Natural rounded gluteal fullness on the back + subtle center cleft
      if (st < 0) {
        const gY = gauss(rg.y, 0.855, 0.044);
        const absX = Math.abs(ct);
        const glute = Math.exp(-Math.pow((absX - 0.42) / 0.34, 2)) * (-st) * (-st);
        const cleft = Math.exp(-Math.pow(absX / 0.12, 2)) * (-st);
        return {
          oz: -0.036 * gY * glute + 0.010 * gY * cleft,
          shade: rg.shade + 0.12 * gY * glute - 0.20 * gY * cleft,
        };
      }
      return { shade: rg.shade };
    },
  }));
  body.add(buildOrganicLoft(hipRings, 34), COL_PANTS, {}, (x, y, z) => {
    const side = x < 0 ? 'L' : 'R';
    const dL = distToSegment([x, y, z], legJoints.L.hip, legJoints.L.knee);
    const dR = distToSegment([x, y, z], legJoints.R.hip, legJoints.R.knee);
    const sideOk = side === 'L' ? dL < dR : dR <= dL;
    const outerBias = smoothstep(0.055, 0.165, Math.abs(x));
    const lowerT = smoothstep(0.89, 0.775, y);
    const wT = sideOk ? outerBias * lowerT * 0.45 : 0;
    return [[bi('Hips'), 1 - wT], [bi('Thigh.' + side), wT]];
  });

  // --- F. Sculpted Legs (Quads, Hamstrings, Kneecaps, Calves) & Stylish Moto Boots ---
  for (const side of [-1, 1]) {
    const s = side < 0 ? 'L' : 'R';
    const lj = legJoints[s];
    const wLeg = makeLegWeightFn(s);

    const legProfile = [
      // [y, rx, rz, zOff, shade, frontQuad, backCalf]
      [0.205, 0.054, 0.058, -0.012, 0.88, 0.000, 0.000],
      [0.280, 0.062, 0.068, -0.013, 0.94, 0.000, 0.006],
      [0.355, 0.074, 0.081, -0.010, 1.04, 0.002, 0.022], // sculpted calf fullness
      [0.425, 0.072, 0.077,  0.004, 0.98, 0.004, 0.008],
      [0.468, 0.069, 0.073,  0.011, 0.95, 0.008, 0.000],
      [0.492, 0.069, 0.073,  0.014, 0.96, 0.012, -0.004], // knee center & subtle patella
      [0.525, 0.074, 0.078,  0.013, 0.98, 0.010, 0.000],
      [0.595, 0.085, 0.091,  0.010, 1.02, 0.014, 0.006],
      [0.680, 0.096, 0.103,  0.006, 1.06, 0.018, 0.012], // strong quad/hamstring contour
      [0.770, 0.106, 0.114,  0.002, 1.04, 0.012, 0.010],
      [0.865, 0.108, 0.116, -0.002, 0.92, 0.004, 0.004],
    ];

    const legRings = legProfile.map(([y, rx, rz, zOff, shade, frontQuad, backCalf]) => {
      const tX = y >= lj.knee[1]
        ? clamp01((y - lj.knee[1]) / (lj.hip[1] - lj.knee[1]))
        : clamp01((y - lj.ankle[1]) / (lj.knee[1] - lj.ankle[1]));
      const cx = y >= lj.knee[1] ? lerp(lj.knee[0], lj.hip[0], tX) : lerp(lj.ankle[0], lj.knee[0], tX);
      return {
        x: cx, y, z: zOff, rx, rz, shade,
        eval: (_th, ct, st) => {
          let oz = 0;
          if (st > 0) oz += frontQuad * st * st;
          else oz -= backCalf * st * st;
          // Subtle soft highlight down front denim thigh
          const denimSheen = st > 0.35 ? 0.10 * st : 0;
          // Slight inner-thigh flatten so legs never clip at top
          const innerFlat = Math.sign(ct) === -side ? -0.006 * Math.abs(ct) * smoothstep(0.60, 0.85, y) : 0;
          return { ox: innerFlat, oz, shade: shade + denimSheen };
        },
      };
    });

    body.add(buildOrganicLoft(legRings, 26), COL_PANTS, {
      colorFn: (_x, _y, _z, base, shade) => {
        const hi = [0.16, 0.17, 0.24];
        const t = clamp01((shade - 1.0) * 1.4);
        return mixRgb(mulRgb(base, shade), hi, t * 0.38);
      },
    }, wLeg);

    // Conforming rose stitched knee ribs
    for (let r = -1; r <= 1; r++) {
      const ky = lj.knee[1] + r * 0.020;
      body.add(buildOrganicLoft([
        { x: lj.knee[0] - 0.036, y: ky, z: lj.knee[2] + 0.072, rx: 0.005, rz: 0.006 },
        { x: lj.knee[0],         y: ky, z: lj.knee[2] + 0.084, rx: 0.005, rz: 0.006 },
        { x: lj.knee[0] + 0.036, y: ky, z: lj.knee[2] + 0.072, rx: 0.005, rz: 0.006 },
      ], 10), COL_JACKET, {}, wLeg);
    }

    // Sleek rose outer-leg racing seam stripe conforming to leg curve
    const stripePts = [0.28, 0.40, 0.492, 0.60, 0.74, 0.82].map((sy) => {
      const tX = sy >= lj.knee[1]
        ? clamp01((sy - lj.knee[1]) / (lj.hip[1] - lj.knee[1]))
        : clamp01((sy - lj.ankle[1]) / (lj.knee[1] - lj.ankle[1]));
      const cx = sy >= lj.knee[1] ? lerp(lj.knee[0], lj.hip[0], tX) : lerp(lj.ankle[0], lj.knee[0], tX);
      const rad = sy > 0.7 ? 0.106 : sy > 0.55 ? 0.088 : sy > 0.44 ? 0.071 : 0.074;
      const cz = sy > 0.55 ? 0.006 : sy > 0.44 ? 0.012 : -0.008;
      return { x: cx + side * rad, y: sy, z: cz, rx: 0.006, rz: 0.009 };
    });
    body.add(buildOrganicLoft(stripePts, 8), COL_JACKET, {}, wLeg);

    // Side plum moto pocket patch sitting cleanly on outer thigh
    body.add(buildOrganicLoft([
      { x: lj.hip[0] + side * 0.098, y: 0.625, z: 0.010, rx: 0.012, rz: 0.042 },
      { x: lj.hip[0] + side * 0.102, y: 0.675, z: 0.010, rx: 0.014, rz: 0.046 },
      { x: lj.hip[0] + side * 0.104, y: 0.725, z: 0.010, rx: 0.012, rz: 0.042 },
    ], 12), COL_PLUM, {}, wRigid('Thigh.' + s));

    // --- Sculpted Contoured Leather Moto Boots (flush at y = 0.000, NO brick boxes!) ---
    const bx = lj.ankle[0];
    const footYaw = Math.atan2(lj.toe[0] - lj.ankle[0], lj.toe[2] - lj.ankle[2]);
    const fCos = Math.cos(footYaw), fSin = Math.sin(footYaw);
    const toBootWorld = (lx, ly, lz) => [
      bx + lx * fCos + lz * fSin,
      ly,
      lj.ankle[2] + (-lx * fSin + lz * fCos),
    ];
    const wBoot = (x, y) => (y > 0.17 ? wLeg(x, y, 0) : [[bi('Foot.' + s), 1]]);

    // Boot sole (sculpted rounded lugged outsole resting flush at y = 0.000!)
    const solePts = [
      // [lz, halfW, hBot, hTop]
      [-0.070, 0.042, 0.000, 0.038],
      [-0.030, 0.052, 0.000, 0.038],
      [ 0.020, 0.046, 0.006, 0.035], // sleek slight arch gap
      [ 0.075, 0.056, 0.000, 0.034],
      [ 0.135, 0.054, 0.000, 0.030],
      [ 0.172, 0.038, 0.004, 0.024],
    ];
    const soleRings = solePts.map(([lz, hw, hb, ht]) => {
      const [wx, wy, wz] = toBootWorld(0, (hb + ht) * 0.5, lz);
      return { x: wx, y: wy, z: wz, rx: hw, rz: (ht - hb) * 0.5 };
    });
    body.add(buildOrganicLoft(soleRings, 18, { baseAxis: [fCos, 0, -fSin] }), COL_SOLE, {}, wRigid('Foot.' + s));

    // Boot upper (smooth almond toe box -> arched instep -> sculpted heel counter!)
    const upperPts = [
      // [lz, halfW, yCenter, halfH]
      [-0.068, 0.042, 0.074, 0.040],
      [-0.025, 0.052, 0.082, 0.048],
      [ 0.025, 0.053, 0.080, 0.046],
      [ 0.085, 0.054, 0.064, 0.034],
      [ 0.138, 0.048, 0.052, 0.026],
      [ 0.168, 0.032, 0.040, 0.017],
    ];
    const upperRings = upperPts.map(([lz, hw, yc, hh]) => {
      const [wx, wy, wz] = toBootWorld(0, yc, lz);
      return { x: wx, y: wy, z: wz, rx: hw, rz: hh };
    });
    body.add(buildOrganicLoft(upperRings, 20, { baseAxis: [fCos, 0, -fSin] }), COL_BOOTS, {}, wRigid('Foot.' + s));

    // Contoured boot shaft rising cleanly over ankle
    const shaftRings = [
      { x: bx, y: 0.072, z: lj.ankle[2], rx: 0.055, rz: 0.066, shade: 0.90 },
      { x: bx, y: 0.145, z: lj.ankle[2], rx: 0.058, rz: 0.066, shade: 0.96 },
      { x: bx, y: 0.215, z: lj.ankle[2] + 0.002, rx: 0.062, rz: 0.069, shade: 1.02 },
      { x: bx, y: 0.258, z: lj.ankle[2] + 0.002, rx: 0.065, rz: 0.071, shade: 1.06 },
    ];
    body.add(buildOrganicLoft(shaftRings, 22), COL_BOOTS, {}, wBoot);

    // Sleek plum ankle strap + brushed chrome buckle flush against outer boot shaft
    body.add(buildOrganicLoft([
      { x: bx, y: 0.205, z: lj.ankle[2] + 0.002, rx: 0.065, rz: 0.072 },
      { x: bx, y: 0.228, z: lj.ankle[2] + 0.002, rx: 0.066, rz: 0.073 },
    ], 22, { capBottom: false, capTop: false }), COL_PLUM, {}, wBoot);
    body.add(new BoxGeometry(0.018, 0.024, 0.022), COL_CHROME, {
      pos: [bx + side * 0.067, 0.216, lj.ankle[2] + 0.008],
      rot: [0, footYaw, 0],
    }, wBoot);
  }

  // Finalize ONE SINGLE unified opaque SkinnedMesh for the entire character!
  const unifiedBody = body.buildSkinned(skeleton, matUnifiedBody);
  root.add(unifiedBody);

  // =========================================================================
  // 4. CLEAN FLOATING BLACK LOGO CUBE HEAD (0.22 m, 50° Y, NO CORNER CUBES!)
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
  // 5. CLEAN MINIMAL STUDIO BASE & RIM LIGHT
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

  // Subtle levitation idle clip around 50° Y on the Head FK bone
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

function vecToObj(v) {
  return { x: v[0], y: v[1], z: v[2] };
}
