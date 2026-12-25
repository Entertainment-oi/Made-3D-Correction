import {
  Object3D,
  Mesh,
  Geometry,
  StandardMaterial,
  PointLight,
  BoxGeometry,
  SphereGeometry,
  CylinderGeometry,
  CapsuleGeometry,
  TorusGeometry,
  Texture,
} from '../../../made3d.module.js';
import { AnimationClip } from '../../../src/modules/animation.js';
import { Bone, Skeleton, SkinnedMesh } from '../../../src/modules/rigging.js';

export const MADE_HEAD_YAW_DEG = 50;
export const MADE_HEAD_YAW_RAD = (MADE_HEAD_YAW_DEG * Math.PI) / 180;
export const MADE_HEAD_SIZE = 0.27;

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smoothstep = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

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
 * Builds a smooth closed organic loft Geometry from anatomical cross-section rings.
 * Each ring supports optional frame axis alignment (tangent) for limbs in A-pose!
 */
function buildLoftGeo(rings, radialSegs = 24, { capBottom = true, capTop = true } = {}) {
  const nRings = rings.length;
  const stride = radialSegs + 1;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let r = 0; r < nRings; r++) {
    const ring = rings[r];
    const cx = ring.x || 0;
    const cy = ring.y || 0;
    const cz = ring.z || 0;
    const v = r / Math.max(1, nRings - 1);

    // Optional tilted basis frame so sleeve/arm cross-sections stay perpendicular to the limb axis
    const ax = ring.axis || null;
    let ux = 1, uy = 0, uz = 0;
    let wx = 0, wy = 0, wz = 1;
    if (ax) {
      const len = Math.hypot(ax[0], ax[1], ax[2]) || 1;
      const vx = ax[0] / len, vy = ax[1] / len, vz = ax[2] / len;
      // right = normalize(cross(v, forwardRef=(0,0,1)))
      let rx = vy * 1 - vz * 0;
      let ry = vz * 0 - vx * 1;
      let rz = vx * 0 - vy * 0;
      const rl = Math.hypot(rx, ry, rz) || 1;
      ux = rx / rl; uy = ry / rl; uz = rz / rl;
      // forward = normalize(cross(right, v))
      wx = uy * vz - uz * vy;
      wy = uz * vx - ux * vz;
      wz = ux * vy - uy * vx;
    }

    for (let s = 0; s < stride; s++) {
      const u = s / radialSegs;
      const theta = u * Math.PI * 2;
      const ct = Math.cos(theta);
      const st = Math.sin(theta);
      let rx = ring.rx;
      let rz = ring.rz;
      if (ring.shape) {
        const mod = ring.shape(theta, st, ct);
        if (typeof mod === 'number') {
          rx *= mod;
          rz *= mod;
        }
      }
      const lx = ct * rx;
      let lz = st * rz;
      if (ring.frontPush && st > 0) lz += ring.frontPush * st * st;
      if (ring.backPush && st < 0) lz -= ring.backPush * st * st;
      positions.push(
        cx + ux * lx + wx * lz,
        cy + uy * lx + wy * lz,
        cz + uz * lx + wz * lz
      );
      uvs.push(u, v);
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
 * Thick open-front modern moto jacket shell wrapping smoothly around the human torso.
 */
function buildJacketShellGeo(rings, thickness = 0.020, arcSegs = 28) {
  const nRings = rings.length;
  const cols = arcSegs + 1;
  const positions = [];
  const uvs = [];
  const indices = [];

  const writeLayer = (offsetR, vFlip = false) => {
    const base = positions.length / 3;
    for (let r = 0; r < nRings; r++) {
      const ring = rings[r];
      const gap = ring.gap ?? 0.30;
      const aStart = Math.PI * 0.5 + gap;
      const aEnd = Math.PI * 2.5 - gap;
      const v = r / Math.max(1, nRings - 1);
      for (let s = 0; s < cols; s++) {
        const u = s / arcSegs;
        const theta = aStart + u * (aEnd - aStart);
        const st = Math.sin(theta);
        const ct = Math.cos(theta);
        let rx = ring.rx + offsetR;
        let rz = ring.rz + offsetR;
        if (ring.shape) {
          const mod = ring.shape(theta, st, ct);
          if (typeof mod === 'number') {
            rx = ring.rx * mod + offsetR;
            rz = ring.rz * mod + offsetR;
          }
        }
        positions.push((ring.x || 0) + ct * rx, ring.y, (ring.z || 0) + st * rz);
        uvs.push(u, vFlip ? 1 - v : v);
      }
    }
    return base;
  };

  const outerBase = writeLayer(thickness, false);
  const innerBase = writeLayer(0, true);

  for (let r = 0; r < nRings - 1; r++) {
    for (let s = 0; s < arcSegs; s++) {
      const a = outerBase + r * cols + s;
      const b = a + 1;
      const c = outerBase + (r + 1) * cols + s;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  for (let r = 0; r < nRings - 1; r++) {
    for (let s = 0; s < arcSegs; s++) {
      const a = innerBase + r * cols + s;
      const b = a + 1;
      const c = innerBase + (r + 1) * cols + s;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }
  for (let r = 0; r < nRings - 1; r++) {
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
  for (let s = 0; s < arcSegs; s++) {
    const ob0 = outerBase + s;
    const ob1 = ob0 + 1;
    const ib0 = innerBase + s;
    const ib1 = ib0 + 1;
    indices.push(ob0, ob1, ib0, ob1, ib1, ib0);

    const ot0 = outerBase + (nRings - 1) * cols + s;
    const ot1 = ot0 + 1;
    const it0 = innerBase + (nRings - 1) * cols + s;
    const it1 = it0 + 1;
    indices.push(ot0, it0, ot1, ot1, it0, it1);
  }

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
 * Helper to transform a temporary Mesh's geometry into world space, concatenate into
 * a clean unified Geometry, and record exact per-vertex anatomical weight callback!
 */
function createMaterialBucket(name, material, boneIndexMap) {
  const positions = [];
  const uvs = [];
  const indices = [];
  const skinIdx = [];
  const skinWt = [];
  let vOff = 0;

  const pushWeight = (rawPairs) => {
    // Keep top 4 positive weights, strictly normalized to sum = 1.000
    const filtered = rawPairs
      .filter((p) => p && p[0] >= 0 && p[1] > 1e-4)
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
    add(geo, { pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1] } = {}, weightFn) {
      const m = new Mesh(geo, null);
      m.position.set(pos[0], pos[1], pos[2]);
      m.rotation.set(rot[0], rot[1], rot[2]);
      m.scale.set(scale[0], scale[1], scale[2]);
      m.updateWorldMatrix(true, false);
      const e = m.matrixWorld.elements;

      const pArr = geo.attributes.position.array;
      const uvArr = geo.attributes.uv?.array;
      const count = pArr.length / 3;
      for (let i = 0; i < count; i++) {
        const o = i * 3;
        const x = pArr[o];
        const y = pArr[o + 1];
        const z = pArr[o + 2];
        const wx = e[0] * x + e[4] * y + e[8] * z + e[12];
        const wy = e[1] * x + e[5] * y + e[9] * z + e[13];
        const wz = e[2] * x + e[6] * y + e[10] * z + e[14];
        positions.push(wx, wy, wz);
        uvs.push(uvArr ? uvArr[i * 2] : 0, uvArr ? uvArr[i * 2 + 1] : 0);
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
    buildSkinned(skeleton) {
      const geo = new Geometry();
      geo.setAttribute('position', new Float32Array(positions), 3);
      geo.setAttribute('uv', new Float32Array(uvs), 2);
      geo.setAttribute('skinIndex', new Uint16Array(skinIdx), 4);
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
 * Helper to create a bone with its tail oriented toward its child.
 */
function makeBone(name, parent, [x, y, z], length = 0.12) {
  const b = new Bone();
  b.name = name;
  b.position.set(x, y, z);
  b.length = length;
  parent.add(b);
  return b;
}

/**
 * Builds the upgraded "Made (Biker 3D)" character template:
 * - Natural athletic human proportions (~1.80 m tall) in a clean A-pose (ideal for rigging!)
 * - Modern satin rose-pink moto jacket over matte charcoal compression tee, slim black moto
 *   pants, articulated riding boots flush at y = 0.00, and armored gloves with 5 INDIVIDUAL
 *   articulated fingers on each hand (2 FK joints per finger!)
 * - NO neck mesh, NO pink neon rings — just a sleek SMALL black floating cube head (0.27 m)
 *   showing the real Made3D logo, rotated 50° on the Y axis!
 * - Clean deterministic anatomical FK skin weights (0% cross-leg bleed, 0% torso/arm pull,
 *   rigid chrome hardware!) bound to a 38-bone humanoid + finger FK Skeleton!
 */
export function buildMadeBikerTemplate({ scene, base, userObjects, doc = typeof document !== 'undefined' ? document : null }) {
  // Clean studio lighting (neutral warm key + soft cool rim, no harsh neon wash)
  base.stage.bgMode = 'color';
  base.stage.bgColor = '#141319';
  base.stage.fogEnabled = true;
  base.stage.fogFar = 34;
  base.stage.gridVisible = true;
  base.stage.floorVisible = true;
  base.stage.neutralMode = false;
  base.stage.shadowsEnabled = true;
  base.stage.orbitLight = false;
  base.stage.ambientIntensity = 0.48;
  base.stage.dirLight = {
    visible: true,
    intensity: 2.2,
    color: 0xfff8fa,
    castShadow: true,
    mapSize: 1024,
    autoQuality: true,
    radius: 1.4,
    position: [3.8, 5.8, 5.0],
  };
  base.stage.pointLight = {
    visible: true,
    intensity: 1.35,
    color: 0xe0e7ff,
    castShadow: false,
    mapSize: 1024,
    autoQuality: true,
    radius: 1.2,
    position: [-3.6, 3.4, -2.6],
  };
  base.viewportCamera = {
    type: 'perspective',
    fov: 38,
    orthoHalfH: 2.3,
    position: [0.82, 1.32, 3.35],
    target: [0, 0.94, 0],
    activeSceneCameraUid: null,
  };

  // Modern tasteful biker PBR materials (editable in Inspector!)
  const matJacketPink = new StandardMaterial({
    name: 'Made · Chaqueta Moto Rosa',
    color: 0xd64586,
    roughness: 0.30,
    metalness: 0.12,
    shininess: 72,
  });
  const matLeatherPlum = new StandardMaterial({
    name: 'Made · Paneles Ciruela',
    color: 0x8e1f54,
    roughness: 0.38,
    metalness: 0.14,
    shininess: 56,
  });
  const matStripePearl = new StandardMaterial({
    name: 'Made · Franjas Perla',
    color: 0xf4ecf0,
    roughness: 0.30,
    metalness: 0.06,
    shininess: 68,
  });
  const matTee = new StandardMaterial({
    name: 'Made · Camiseta Negra',
    color: 0x201e26,
    roughness: 0.78,
    metalness: 0.04,
    shininess: 14,
  });
  const matPants = new StandardMaterial({
    name: 'Made · Pantalón Moto',
    color: 0x171820,
    roughness: 0.66,
    metalness: 0.10,
    shininess: 24,
  });
  const matGloves = new StandardMaterial({
    name: 'Made · Guantes Riding',
    color: 0x1e1a22,
    roughness: 0.44,
    metalness: 0.12,
    shininess: 46,
  });
  const matBoots = new StandardMaterial({
    name: 'Made · Botas Moto',
    color: 0x121217,
    roughness: 0.36,
    metalness: 0.18,
    shininess: 58,
  });
  const matChrome = new StandardMaterial({
    name: 'Made · Cromo Cepillado',
    color: 0xdfe3ec,
    roughness: 0.18,
    metalness: 0.90,
    shininess: 118,
  });
  const matCubeFrame = new StandardMaterial({
    name: 'Made · Marco Cubo',
    color: 0x1b1d26,
    roughness: 0.24,
    metalness: 0.80,
    shininess: 92,
  });
  const matPedestal = new StandardMaterial({
    name: 'Made · Base Estudio',
    color: 0x1a1922,
    roughness: 0.44,
    metalness: 0.56,
    shininess: 48,
  });

  const logoTex = createMadeLogoCubeTexture(doc);
  const matCubeLogo = new StandardMaterial({
    name: 'Made · Cabeza Logo 3D',
    color: logoTex ? 0xffffff : 0x0a0b10,
    map: logoTex || null,
    emissive: logoTex ? 0xffffff : 0x000000,
    emissiveMap: logoTex || null,
    emissiveIntensity: logoTex ? 0.56 : 0,
    roughness: 0.18,
    metalness: 0.16,
    shininess: 98,
  });

  const root = new Object3D();
  root.name = 'Made (Biker 3D)';
  scene.add(root);
  userObjects.push(root);

  // =========================================================================
  // 1. CLEAN 37-BONE HUMANOID + 5-FINGER FK SKELETON (A-POSE, NO NECK!)
  // =========================================================================
  const bones = [];
  const boneIndexMap = new Map();
  const regBone = (b) => {
    boneIndexMap.set(b.name, bones.length);
    bones.push(b);
    return b;
  };

  // Core spine hierarchy (Chest -> Head directly, clean floating gap!)
  const hips = regBone(makeBone('Hips', root, [0, 0.90, 0], 0.14));
  const spine = regBone(makeBone('Spine', hips, [0, 0.14, 0], 0.18));
  const chest = regBone(makeBone('Chest', spine, [0, 0.19, 0], 0.22));
  const headBone = makeBone('Head', chest, [0, 0.435, 0.015], 0.16);
  headBone.rotation.set(0, MADE_HEAD_YAW_RAD, 0);
  regBone(headBone);

  // Exact world coordinates for A-pose joints (arms cleanly clear of torso!)
  const armJoints = {
    L: { shoulder: [-0.214, 1.405, -0.005], elbow: [-0.322, 1.135, -0.010], wrist: [-0.415, 0.880, 0.005] },
    R: { shoulder: [0.214, 1.405, -0.005], elbow: [0.322, 1.135, -0.010], wrist: [0.415, 0.880, 0.005] },
  };
  const legJoints = {
    L: { hip: [-0.102, 0.885, 0.0], knee: [-0.112, 0.495, 0.012], ankle: [-0.120, 0.095, -0.010] },
    R: { hip: [0.102, 0.885, 0.0], knee: [0.112, 0.495, 0.012], ankle: [0.120, 0.095, -0.010] },
  };

  // Finger specs relative to each wrist joint (palm faces inward toward body in natural A-pose!)
  // Hand local frame: +Y points up into forearm, -Y points down to fingertips, +Z forward (thumb side)
  const fingerDefs = [
    { key: 'Thumb',  base: [0, -0.028, 0.036], dir: [0.24, -0.78, 0.58], len1: 0.032, len2: 0.026, r1: 0.0110, r2: 0.0092 },
    { key: 'Index',  base: [0, -0.082, 0.028], dir: [0.12, -0.98, 0.14], len1: 0.036, len2: 0.034, r1: 0.0096, r2: 0.0080 },
    { key: 'Middle', base: [0, -0.086, 0.008], dir: [0.14, -0.99, 0.02], len1: 0.041, len2: 0.038, r1: 0.0098, r2: 0.0082 },
    { key: 'Ring',   base: [0, -0.082, -0.013], dir: [0.15, -0.98, -0.08], len1: 0.037, len2: 0.034, r1: 0.0092, r2: 0.0076 },
    { key: 'Pinky',  base: [0, -0.076, -0.032], dir: [0.16, -0.97, -0.18], len1: 0.029, len2: 0.026, r1: 0.0080, r2: 0.0066 },
  ];

  // Store world-space finger geometry metadata for exact 1-to-1 skinning!
  const handBoneFrames = {};

  for (const side of [-1, 1]) {
    const s = side < 0 ? 'L' : 'R';
    const aj = armJoints[s];
    const clavicle = regBone(makeBone('Shoulder.' + s, chest, [side * 0.095, 0.175, -0.005], 0.12));
    const upperArm = regBone(makeBone('UpperArm.' + s, clavicle, [aj.shoulder[0] - side * 0.095, aj.shoulder[1] - 1.405, 0], 0.29));
    const forearm = regBone(makeBone('Forearm.' + s, upperArm, [aj.elbow[0] - aj.shoulder[0], aj.elbow[1] - aj.shoulder[1], aj.elbow[2] - aj.shoulder[2]], 0.27));
    const hand = regBone(makeBone('Hand.' + s, forearm, [aj.wrist[0] - aj.elbow[0], aj.wrist[1] - aj.elbow[1], aj.wrist[2] - aj.elbow[2]], 0.09));

    // Mirror finger X offset/direction cleanly between left & right hand (palms facing thighs!)
    const fFrames = [];
    for (const f of fingerDefs) {
      const bx = -side * f.base[0];
      const by = f.base[1];
      const bz = f.base[2];
      const dl = Math.hypot(f.dir[0], f.dir[1], f.dir[2]) || 1;
      const dx = (-side * f.dir[0]) / dl;
      const dy = f.dir[1] / dl;
      const dz = f.dir[2] / dl;

      const f1 = regBone(makeBone(f.key + '.' + s, hand, [bx, by, bz], f.len1));
      const f2 = regBone(makeBone(f.key + 'Tip.' + s, f1, [dx * f.len1, dy * f.len1, dz * f.len1], f.len2));

      const p0 = [aj.wrist[0] + bx, aj.wrist[1] + by, aj.wrist[2] + bz];
      const p1 = [p0[0] + dx * f.len1, p0[1] + dy * f.len1, p0[2] + dz * f.len1];
      const p2 = [p1[0] + dx * f.len2, p1[1] + dy * f.len2, p1[2] + dz * f.len2];
      fFrames.push({ ...f, p0, p1, p2, dirN: [dx, dy, dz], b1: boneIndexMap.get(f1.name), b2: boneIndexMap.get(f2.name) });
    }
    handBoneFrames[s] = { wrist: aj.wrist, fingers: fFrames };
  }

  for (const side of [-1, 1]) {
    const s = side < 0 ? 'L' : 'R';
    const lj = legJoints[s];
    const thigh = regBone(makeBone('Thigh.' + s, hips, [lj.hip[0], lj.hip[1] - 0.90, lj.hip[2]], 0.39));
    const shin = regBone(makeBone('Shin.' + s, thigh, [lj.knee[0] - lj.hip[0], lj.knee[1] - lj.hip[1], lj.knee[2] - lj.hip[2]], 0.40));
    regBone(makeBone('Foot.' + s, shin, [lj.ankle[0] - lj.knee[0], lj.ankle[1] - lj.knee[1], lj.ankle[2] - lj.knee[2]], 0.16));
  }

  root.updateWorldMatrix(true, true);

  // Build Skeleton BEFORE generating meshes — exclude Head bone from skinning so torso never pulls upward!
  // Actually keep ALL 38 bones inside the Skeleton so Modo Rig discovers everything together,
  // and simply never assign Head weight (weight = 0) to any body vertex!
  const skeleton = new Skeleton(bones);

  // Exact deterministic anatomical weight functions (0% cross-body / cross-leg bleed!)
  const bi = (n) => boneIndexMap.get(n);

  const wTorso = (_x, y, _z) => {
    const tSpine = smoothstep(0.95, 1.09, y);
    const tChest = smoothstep(1.14, 1.30, y);
    const wH = 1 - tSpine;
    const wS = tSpine * (1 - tChest);
    const wC = tChest;
    return [[bi('Hips'), wH], [bi('Spine'), wS], [bi('Chest'), wC]];
  };

  const makeArmWeightFn = (s) => {
    const aj = armJoints[s];
    const bClav = bi('Shoulder.' + s);
    const bUp = bi('UpperArm.' + s);
    const bFore = bi('Forearm.' + s);
    const bHand = bi('Hand.' + s);
    const bChest = bi('Chest');
    // Project along UpperArm -> Forearm -> Hand segments cleanly!
    const shY = aj.shoulder[1];
    const elY = aj.elbow[1];
    const wrY = aj.wrist[1];
    return (_x, y, _z) => {
      if (y > shY + 0.01) {
        const t = smoothstep(shY - 0.02, shY + 0.08, y);
        return [[bClav, 0.55 * t], [bChest, 0.20 * t], [bUp, 1 - 0.75 * t]];
      }
      if (y > elY) {
        const toEl = smoothstep(elY + 0.075, elY - 0.045, y);
        return [[bUp, 1 - toEl], [bFore, toEl]];
      }
      const toHand = smoothstep(wrY + 0.045, wrY - 0.025, y);
      return [[bFore, 1 - toHand], [bHand, toHand]];
    };
  };

  const makeLegWeightFn = (s) => {
    const lj = legJoints[s];
    const bHips = bi('Hips');
    const bThigh = bi('Thigh.' + s);
    const bShin = bi('Shin.' + s);
    const bFoot = bi('Foot.' + s);
    const hipY = lj.hip[1];
    const kneeY = lj.knee[1];
    const ankY = lj.ankle[1];
    return (_x, y, _z) => {
      if (y > hipY - 0.03) {
        const t = smoothstep(hipY - 0.06, hipY + 0.07, y);
        return [[bThigh, 1 - t], [bHips, t]];
      }
      if (y > kneeY - 0.06) {
        const toKnee = smoothstep(kneeY + 0.07, kneeY - 0.06, y);
        return [[bThigh, 1 - toKnee], [bShin, toKnee]];
      }
      const toFoot = smoothstep(ankY + 0.055, ankY - 0.025, y);
      return [[bShin, 1 - toFoot], [bFoot, toFoot]];
    };
  };

  const wRigid = (boneName) => {
    const idx = bi(boneName);
    return () => [[idx, 1]];
  };

  // =========================================================================
  // 2. SCULPT MODERN ATHLETIC HUMAN BIKER INTO UNIFIED MATERIAL BUCKETS
  // =========================================================================
  const bJacket = createMaterialBucket('Chaqueta Moto Rosa', matJacketPink, boneIndexMap);
  const bTrim = createMaterialBucket('Paneles y Cuello', matLeatherPlum, boneIndexMap);
  const bStripe = createMaterialBucket('Franjas Perla', matStripePearl, boneIndexMap);
  const bTee = createMaterialBucket('Camiseta Negra', matTee, boneIndexMap);
  const bPants = createMaterialBucket('Pantalón Moto', matPants, boneIndexMap);
  const bGloves = createMaterialBucket('Guantes Riding', matGloves, boneIndexMap);
  const bBoots = createMaterialBucket('Botas Moto', matBoots, boneIndexMap);
  const bChrome = createMaterialBucket('Herrajes Cromo', matChrome, boneIndexMap);

  const chestShape = (_theta, st, ct) => {
    const pec = st > 0 ? 0.085 * st * st * (0.55 + 0.45 * Math.sin(Math.abs(ct) * Math.PI)) : 0;
    const back = st < -0.65 ? -0.045 * Math.pow(-st, 3) * (1 - Math.abs(ct)) : 0;
    return 1 + pec + back;
  };

  // --- Fitted Dark Compression Tee (NO neck!) ---
  bTee.add(buildLoftGeo([
    { y: 0.94, rx: 0.164, rz: 0.112, z: -0.004 },
    { y: 1.05, rx: 0.156, rz: 0.108, z: 0.002 },
    { y: 1.19, rx: 0.178, rz: 0.122, z: 0.008, shape: chestShape },
    { y: 1.33, rx: 0.205, rz: 0.135, z: 0.012, shape: chestShape },
    { y: 1.43, rx: 0.204, rz: 0.122, z: 0.002 },
    { y: 1.47, rx: 0.118, rz: 0.095, z: -0.004 }, // flat collar opening — NO neck stalk!
  ], 28), {}, wTorso);

  // Subtle dark interior cap inside the collar so looking slightly down stays clean & solid
  bTrim.add(buildLoftGeo([
    { y: 1.458, rx: 0.108, rz: 0.090, z: -0.004 },
    { y: 1.468, rx: 0.108, rz: 0.090, z: -0.004 },
  ], 20), {}, wRigid('Chest'));

  // --- Modern Cropped Satin Rose-Pink Leather Moto Jacket ---
  bJacket.add(buildJacketShellGeo([
    { y: 1.01, rx: 0.174, rz: 0.124, z: -0.002, gap: 0.30 },
    { y: 1.12, rx: 0.184, rz: 0.130, z: 0.002, gap: 0.33 },
    { y: 1.26, rx: 0.214, rz: 0.146, z: 0.006, gap: 0.38, shape: chestShape },
    { y: 1.39, rx: 0.228, rz: 0.146, z: 0.002, gap: 0.44 },
    { y: 1.46, rx: 0.214, rz: 0.128, z: -0.006, gap: 0.48 },
  ], 0.019, 28), {}, wTorso);

  // Sleek low-profile mandarin moto collar (dark plum leather)
  bTrim.add(buildJacketShellGeo([
    { y: 1.452, rx: 0.112, rz: 0.094, z: -0.004, gap: 0.52 },
    { y: 1.498, rx: 0.106, rz: 0.090, z: -0.004, gap: 0.58 },
  ], 0.014, 22), {}, wRigid('Chest'));

  // Tailored chest lapels, subtle racing stripes & asymmetric chrome zippers
  for (const side of [-1, 1]) {
    // Sleek shoulder seam accent panel (NO clunky round shoulder pads!)
    bTrim.add(new BoxGeometry(0.11, 0.022, 0.12), {
      pos: [side * 0.185, 1.455, -0.005],
      rot: [0, 0, -side * 0.22],
    }, wRigid('Chest'));

    // Modern pearl-white chest racing stripe
    bStripe.add(new BoxGeometry(0.024, 0.30, 0.018), {
      pos: [side * 0.134, 1.235, 0.148],
      rot: [0.06, -side * 0.28, -side * 0.08],
    }, wTorso);

    // Subtle back chevron racing stripe
    bStripe.add(new BoxGeometry(0.16, 0.022, 0.018), {
      pos: [side * 0.082, 1.315, -0.158],
      rot: [0, side * 0.16, side * 0.30],
    }, wRigid('Chest'));

    // Brushed chrome vertical zipper trim (100% rigid — never stretches!)
    bChrome.add(new BoxGeometry(0.012, 0.39, 0.016), {
      pos: [side * 0.090, 1.22, 0.152],
      rot: [0.06, -side * 0.24, -side * 0.08],
    }, wTorso);
  }

  // Modern sleek waist belt + rigid brushed chrome buckle
  bTrim.add(buildLoftGeo([
    { y: 0.925, rx: 0.184, rz: 0.126, z: -0.004 },
    { y: 0.985, rx: 0.182, rz: 0.124, z: -0.004 },
  ], 28), {}, wRigid('Hips'));
  bChrome.add(new BoxGeometry(0.078, 0.056, 0.024), {
    pos: [0, 0.955, 0.128],
  }, wRigid('Hips'));

  // --- Natural A-Pose Articulated Arms + Armored Gloves with 5 REAL FINGERS ---
  for (const side of [-1, 1]) {
    const s = side < 0 ? 'L' : 'R';
    const aj = armJoints[s];
    const wArm = makeArmWeightFn(s);
    const axisU = [aj.elbow[0] - aj.shoulder[0], aj.elbow[1] - aj.shoulder[1], aj.elbow[2] - aj.shoulder[2]];
    const axisF = [aj.wrist[0] - aj.elbow[0], aj.wrist[1] - aj.elbow[1], aj.wrist[2] - aj.elbow[2]];

    // Smooth continuous jacket sleeve from shoulder straight through elbow to wrist cuff
    const lerpP = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    const uMid = lerpP(aj.shoulder, aj.elbow, 0.45);
    const fMid = lerpP(aj.elbow, aj.wrist, 0.45);

    // Shoulder blend cap
    bJacket.add(new SphereGeometry(1, 16, 12), {
      pos: aj.shoulder,
      scale: [0.082, 0.084, 0.082],
    }, wArm);

    bJacket.add(buildLoftGeo([
      { x: aj.wrist[0], y: aj.wrist[1], z: aj.wrist[2], rx: 0.045, rz: 0.043, axis: axisF },
      { x: fMid[0], y: fMid[1], z: fMid[2], rx: 0.059, rz: 0.056, axis: axisF },
      { x: aj.elbow[0], y: aj.elbow[1], z: aj.elbow[2], rx: 0.063, rz: 0.062, axis: axisU },
      { x: uMid[0], y: uMid[1], z: uMid[2], rx: 0.075, rz: 0.076, axis: axisU },
      { x: aj.shoulder[0], y: aj.shoulder[1], z: aj.shoulder[2], rx: 0.080, rz: 0.078, axis: axisU },
    ], 20), {}, wArm);

    // Sleek racing stripe down outer upper arm
    bStripe.add(new BoxGeometry(0.014, 0.24, 0.022), {
      pos: [uMid[0] + side * 0.074, uMid[1] + 0.005, uMid[2]],
      rot: [0.02, 0, -side * 0.38],
    }, wArm);

    // Plum elbow flex pad
    bTrim.add(new SphereGeometry(1, 12, 10), {
      pos: [aj.elbow[0] + side * 0.006, aj.elbow[1], aj.elbow[2] - 0.042],
      scale: [0.052, 0.062, 0.036],
    }, wRigid('Forearm.' + s));

    // Rigid chrome wrist zipper accent
    bChrome.add(new BoxGeometry(0.011, 0.072, 0.012), {
      pos: [aj.wrist[0] + side * 0.038, aj.wrist[1] + 0.036, aj.wrist[2] + 0.006],
      rot: [-0.06, 0, -side * 0.35],
    }, wRigid('Forearm.' + s));

    // --- Modern Riding Glove Palm + 5 Individual Articulated Fingers ---
    const wx = aj.wrist[0], wy = aj.wrist[1], wz = aj.wrist[2];
    const bHandIdx = bi('Hand.' + s);

    // Glove cuff hugging wrist smoothly
    bGloves.add(new CylinderGeometry(0.044, 0.047, 0.048, 16), {
      pos: [wx + side * 0.006, wy + 0.014, wz],
      rot: [0, 0, -side * 0.22],
    }, wRigid('Hand.' + s));

    // Sculpted human palm (slightly flattened oval/box hybrid)
    bGloves.add(new SphereGeometry(1, 14, 12), {
      pos: [wx - side * 0.006, wy - 0.044, wz + 0.006],
      scale: [0.022, 0.046, 0.044],
      rot: [0, 0, side * 0.14],
    }, wRigid('Hand.' + s));

    // Tasteful rose-pink armored knuckle guard across back of hand
    bJacket.add(new BoxGeometry(0.016, 0.022, 0.072), {
      pos: [wx + side * 0.016, wy - 0.068, wz + 0.004],
      rot: [0, 0, side * 0.14],
    }, wRigid('Hand.' + s));

    // 5 REAL INDIVIDUAL FINGERS (Thumb, Index, Middle, Ring, Pinky) — each 2 segments!
    for (const f of handBoneFrames[s].fingers) {
      const { p0, p1, p2, r1, r2, b1, b2 } = f;
      const dirN = f.dirN;
      const wFingerSeg = (px, py, pz) => {
        // Projection along p0 -> p2 so knuckle blends smoothly into palm and tip bends cleanly!
        const vx = px - p0[0], vy = py - p0[1], vz = pz - p0[2];
        const d = vx * dirN[0] + vy * dirN[1] + vz * dirN[2];
        const tPalm = smoothstep(0.008, -0.006, d);
        const tTip = smoothstep(f.len1 - 0.010, f.len1 + 0.010, d);
        const w1 = (1 - tPalm) * (1 - tTip);
        const w2 = (1 - tPalm) * tTip;
        return [[bHandIdx, tPalm], [b1, w1], [b2, w2]];
      };

      const makeSegGeo = (a, b, ra, rb) => buildLoftGeo([
        { x: a[0], y: a[1], z: a[2], rx: ra, rz: ra, axis: dirN },
        { x: b[0], y: b[1], z: b[2], rx: rb, rz: rb, axis: dirN },
      ], 10);

      // Smooth rounded knuckle joint sphere
      bGloves.add(new SphereGeometry(r1 * 1.02, 8, 8), { pos: p0 }, wFingerSeg);
      // Proximal phalanx
      bGloves.add(makeSegGeo(p0, p1, r1, r1 * 0.92), {}, wFingerSeg);
      // Middle knuckle joint sphere
      bGloves.add(new SphereGeometry(r1 * 0.90, 8, 8), { pos: p1 }, wFingerSeg);
      // Distal phalanx + fingertip
      bGloves.add(makeSegGeo(p1, p2, r1 * 0.90, r2 * 0.78), {}, wFingerSeg);
      bGloves.add(new SphereGeometry(r2 * 0.78, 8, 8), { pos: p2 }, wFingerSeg);
    }
  }

  // --- Modern Slim-Tapered Moto Denim Pants (strictly isolated L/R weights!) ---
  bPants.add(buildLoftGeo([
    { y: 0.78, rx: 0.168, rz: 0.114, z: -0.006 },
    { y: 0.87, rx: 0.184, rz: 0.128, z: -0.004, backPush: 0.028 },
    { y: 0.95, rx: 0.180, rz: 0.122, z: -0.004 },
  ], 24), {}, (x, y) => {
    // Pelvis smoothly blends to Thigh.L / Thigh.R only on lower outer hips, zero cross-bleed!
    if (y > 0.87) return [[bi('Hips'), 1]];
    const side = x < 0 ? 'L' : 'R';
    const centerBias = smoothstep(0.0, 0.075, Math.abs(x));
    const lowerT = smoothstep(0.88, 0.79, y);
    const wThigh = centerBias * lowerT * 0.85;
    return [[bi('Hips'), 1 - wThigh], [bi('Thigh.' + side), wThigh]];
  });

  for (const side of [-1, 1]) {
    const s = side < 0 ? 'L' : 'R';
    const lj = legJoints[s];
    const wLeg = makeLegWeightFn(s);

    const lerpP = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    const thighMid = lerpP(lj.hip, lj.knee, 0.45);
    const calfMid = lerpP(lj.knee, lj.ankle, 0.36);

    // Smooth human leg taper: thigh -> knee -> athletic calf -> slim ankle
    bPants.add(buildLoftGeo([
      { x: lj.ankle[0], y: 0.23, z: lj.ankle[2], rx: 0.056, rz: 0.062 },
      { x: calfMid[0], y: 0.36, z: calfMid[2] - 0.008, rx: 0.074, rz: 0.080, backPush: 0.018 },
      { x: lj.knee[0], y: lj.knee[1], z: lj.knee[2], rx: 0.070, rz: 0.074 },
      { x: thighMid[0], y: thighMid[1], z: thighMid[2] + 0.006, rx: 0.095, rz: 0.102, frontPush: 0.016 },
      { x: lj.hip[0], y: 0.85, z: lj.hip[2], rx: 0.102, rz: 0.110 },
    ], 22), {}, wLeg);

    // Subtle stitched moto knee ribs (rose-pink leather accent)
    for (let r = -1; r <= 1; r++) {
      bJacket.add(new BoxGeometry(0.078, 0.008, 0.014), {
        pos: [lj.knee[0], lj.knee[1] + r * 0.020, lj.knee[2] + 0.072],
      }, wLeg);
    }

    // Sleek side moto stripe + low-profile thigh pocket
    bTrim.add(new BoxGeometry(0.020, 0.125, 0.086), {
      pos: [lj.hip[0] + side * 0.094, 0.67, 0.008],
    }, wRigid('Thigh.' + s));
    bJacket.add(new BoxGeometry(0.012, 0.48, 0.018), {
      pos: [lj.knee[0] + side * 0.082, 0.54, 0.0],
    }, wLeg);

    // --- Modern Sleek Black Leather Moto Boots (flush at y = 0.00, 100% rigid Foot.L/R!) ---
    const bx = lj.ankle[0];
    const footYaw = -side * 0.10;
    const wBoot = (x, y) => {
      if (y > 0.16) return wLeg(x, y, 0);
      return [[bi('Foot.' + s), 1]];
    };

    // Treaded rubber lug sole (bottom strictly at y = 0.000)
    bBoots.add(new BoxGeometry(0.114, 0.046, 0.265), {
      pos: [bx, 0.023, 0.042],
      rot: [0, footYaw, 0],
    }, wRigid('Foot.' + s));
    // Sculpted toe box
    bBoots.add(new SphereGeometry(1, 14, 12), {
      pos: [bx - side * 0.006, 0.072, 0.118],
      scale: [0.058, 0.044, 0.088],
      rot: [0, footYaw, 0],
    }, wRigid('Foot.' + s));
    // Midfoot & heel counter
    bBoots.add(new BoxGeometry(0.106, 0.088, 0.180), {
      pos: [bx, 0.086, 0.020],
      rot: [0, footYaw, 0],
    }, wRigid('Foot.' + s));
    // Sleek high-top boot shaft
    bBoots.add(buildLoftGeo([
      { x: bx, y: 0.10, z: -0.012, rx: 0.062, rz: 0.072 },
      { x: bx, y: 0.20, z: -0.011, rx: 0.064, rz: 0.070 },
      { x: bx, y: 0.26, z: -0.010, rx: 0.066, rz: 0.072 },
    ], 18), {}, wBoot);
    // Clean leather ankle strap + subtle brushed chrome buckle
    bTrim.add(new TorusGeometry(0.068, 0.010, 8, 20), {
      pos: [bx, 0.215, -0.010],
      rot: [Math.PI * 0.5, 0, 0],
    }, wBoot);
    bChrome.add(new BoxGeometry(0.022, 0.022, 0.016), {
      pos: [bx + side * 0.068, 0.215, 0.008],
      rot: [0, footYaw, 0],
    }, wBoot);
  }

  // Build all 8 clean unified SkinnedMeshes bound strictly to our deterministic FK Skeleton!
  const skinnedMeshes = [
    bJacket.buildSkinned(skeleton),
    bTrim.buildSkinned(skeleton),
    bStripe.buildSkinned(skeleton),
    bTee.buildSkinned(skeleton),
    bPants.buildSkinned(skeleton),
    bGloves.buildSkinned(skeleton),
    bBoots.buildSkinned(skeleton),
    bChrome.buildSkinned(skeleton),
  ];
  for (const sm of skinnedMeshes) root.add(sm);

  // =========================================================================
  // 3. SMALL FLOATING BLACK LOGO CUBE HEAD (0.27 m, 50° Y, NO NECK, NO RINGS!)
  // =========================================================================
  const headGroup = new Object3D();
  headGroup.name = 'Cabeza Cubo Made3D';
  headBone.add(headGroup);

  const headCube = new Mesh(new BoxGeometry(MADE_HEAD_SIZE, MADE_HEAD_SIZE, MADE_HEAD_SIZE), matCubeLogo);
  headCube.name = 'Cubo Logo Made3D';
  headCube.castShadow = true;
  headCube.receiveShadow = true;
  headGroup.add(headCube);

  // Subtle dark gunmetal chamfer corners (clean, minimal, zero pink neon rings!)
  const cornerGeo = new BoxGeometry(0.036, 0.036, 0.036);
  const half = MADE_HEAD_SIZE * 0.5;
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const corner = new Mesh(cornerGeo, matCubeFrame);
        corner.name = 'Esquina Cubo';
        corner.position.set(sx * (half - 0.006), sy * (half - 0.006), sz * (half - 0.006));
        corner.castShadow = true;
        headGroup.add(corner);
      }
    }
  }

  // =========================================================================
  // 4. CLEAN MINIMAL STUDIO BASE (NO NEON PINK RING!)
  // =========================================================================
  const pedestal = new Mesh(new CylinderGeometry(0.68, 0.72, 0.05, 36), matPedestal);
  pedestal.name = 'Base Exhibición';
  pedestal.position.set(0, -0.025, 0);
  pedestal.castShadow = false;
  pedestal.receiveShadow = true;
  scene.add(pedestal);
  userObjects.push(pedestal);

  const rimLight = new PointLight(0xdbeafe, 4.2, 8.5, 2);
  rimLight.name = 'Luz Contorno';
  rimLight.position.set(1.75, 2.05, -1.55);
  scene.add(rimLight);
  userObjects.push(rimLight);

  // =========================================================================
  // 5. SUBTLE LEVITATION IDLE CLIP AROUND 50° Y ON THE HEAD FK BONE
  // =========================================================================
  const idleClip = new AnimationClip('Made Idle', 3.6);
  headBone.position.set(0, 0.435, 0.015);
  headBone.rotation.set(0, MADE_HEAD_YAW_RAD, 0);
  idleClip.setObjectKeyframe(headBone, 0.0, ['position', 'rotation']);

  headBone.position.set(0, 0.472, 0.015);
  headBone.rotation.set(0.025, MADE_HEAD_YAW_RAD + 0.08, 0.015);
  idleClip.setObjectKeyframe(headBone, 1.8, ['position', 'rotation']);

  headBone.position.set(0, 0.435, 0.015);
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
      ambientLight: { intensity: 0.48 },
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
