import {
  Object3D,
  Mesh,
  Geometry,
  StandardMaterial,
  PointLight,
  BoxGeometry,
  SphereGeometry,
  CylinderGeometry,
  TorusGeometry,
  Texture,
} from '../../../made3d.module.js';
import { AnimationClip } from '../../../src/modules/animation.js';
import { Bone, Skeleton, SkinnedMesh } from '../../../src/modules/rigging.js';

export const MADE_HEAD_YAW_DEG = 50;
export const MADE_HEAD_YAW_RAD = (MADE_HEAD_YAW_DEG * Math.PI) / 180;
export const MADE_HEAD_SIZE = 0.22;

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smoothstep = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const hexToRgb = (hex) => [
  ((hex >> 16) & 255) / 255,
  ((hex >> 8) & 255) / 255,
  (hex & 255) / 255,
];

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
 * Smooth closed organic loft Geometry with optional tangent frame alignment for limbs.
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

    const ax = ring.axis || null;
    let ux = 1, uy = 0, uz = 0;
    let wx = 0, wy = 0, wz = 1;
    if (ax) {
      const len = Math.hypot(ax[0], ax[1], ax[2]) || 1;
      const vx = ax[0] / len, vy = ax[1] / len, vz = ax[2] / len;
      let rx = vy;
      let ry = -vx;
      let rz = 0;
      const rl = Math.hypot(rx, ry, rz) || 1;
      ux = rx / rl; uy = ry / rl; uz = rz / rl;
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
 * Thick open-front modern cropped moto jacket shell hugging the snatched waist.
 */
function buildJacketShellGeo(rings, thickness = 0.017, arcSegs = 28) {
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
 * Accumulates ALL biker body & outfit parts into ONE SINGLE unified SkinnedMesh
 * using per-vertex RGB colors and strict Float32Array skinIndex/skinWeight attributes!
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
    add(geo, colorHex, { pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1] } = {}, weightFn) {
      const m = new Mesh(geo, null);
      m.position.set(pos[0], pos[1], pos[2]);
      m.rotation.set(rot[0], rot[1], rot[2]);
      m.scale.set(scale[0], scale[1], scale[2]);
      m.updateWorldMatrix(true, false);
      const e = m.matrixWorld.elements;
      const [cr, cg, cb] = hexToRgb(colorHex);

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
        colors.push(cr, cg, cb);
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

function makeBone(name, parent, [x, y, z], length = 0.12) {
  const b = new Bone();
  b.name = name;
  b.position.set(x, y, z);
  b.length = length;
  parent.add(b);
  return b;
}

/**
 * Builds the polished single-mesh "Made (Biker 3D)" character template:
 * - ONE SINGLE unified SkinnedMesh ("Made Cuerpo") with rich vertex colors
 * - Dramatic stylized telenovela-hero hourglass silhouette (broad shoulders -> ultra-snatched
 *   waist -> flared athletic hips & slim-tapered legs!) in a clean A-pose
 * - Modern satin rose-pink moto jacket, dark plum panels, pearl-white racing stripes,
 *   matte charcoal tee, slim black moto pants, leather riding boots flush at y = 0.00,
 *   and armored gloves with 5 REAL articulated fingers per hand (2 FK joints each!)
 * - Small floating black cube head (0.22 m) with the real Made3D logo, rotated 50° on Y,
 *   NO neck mesh and NO pink neon rings
 * - Clean 38-bone humanoid FK Skeleton with silky-smooth joint weights (Float32Array skinIndex!)
 */
export function buildMadeBikerTemplate({ scene, base, userObjects, doc = typeof document !== 'undefined' ? document : null }) {
  base.stage.bgMode = 'color';
  base.stage.bgColor = '#141319';
  base.stage.fogEnabled = true;
  base.stage.fogFar = 34;
  base.stage.gridVisible = true;
  base.stage.floorVisible = true;
  base.stage.neutralMode = false;
  base.stage.shadowsEnabled = true;
  base.stage.orbitLight = false;
  base.stage.ambientIntensity = 0.50;
  base.stage.dirLight = {
    visible: true,
    intensity: 2.25,
    color: 0xfff8fa,
    castShadow: true,
    mapSize: 1024,
    autoQuality: true,
    radius: 1.4,
    position: [3.8, 5.8, 5.0],
  };
  base.stage.pointLight = {
    visible: true,
    intensity: 1.4,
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
    orthoHalfH: 2.25,
    position: [0.78, 1.28, 3.25],
    target: [0, 0.92, 0],
    activeSceneCameraUid: null,
  };

  // Single unified PBR vertex-color material for the whole sculpted biker body & outfit
  const matUnifiedBody = new StandardMaterial({
    name: 'Made · Cuerpo Unificado',
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.38,
    metalness: 0.16,
    shininess: 58,
  });

  // Palette hexes baked cleanly into vertex colors
  const COL_JACKET = 0xd64586;   // satin rose-pink biker leather
  const COL_PLUM   = 0x8e1f54;   // deep plum contrast panels & collar
  const COL_PEARL  = 0xf5ecf1;   // crisp pearl racing stripes
  const COL_TEE    = 0x201e26;   // matte charcoal inner compression tee
  const COL_PANTS  = 0x171820;   // slim obsidian moto denim
  const COL_GLOVES = 0x211c25;   // dark riding gloves & fingers
  const COL_BOOTS  = 0x111116;   // black leather moto boots
  const COL_CHROME = 0xdce2ee;   // brushed chrome zipper & buckle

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
  // 1. CLEAN 38-BONE HUMANOID + 5-FINGER FK SKELETON (A-POSE, NO NECK!)
  // =========================================================================
  const bones = [];
  const boneIndexMap = new Map();
  const regBone = (b) => {
    boneIndexMap.set(b.name, bones.length);
    bones.push(b);
    return b;
  };

  const hips = regBone(makeBone('Hips', root, [0, 0.90, 0], 0.14));
  const spine = regBone(makeBone('Spine', hips, [0, 0.15, 0], 0.18));
  const chest = regBone(makeBone('Chest', spine, [0, 0.19, 0], 0.22));
  // Small floating cube head directly above collar (0.22m, centered at y=1.635, rotated 50° Y)
  const headBone = makeBone('Head', chest, [0, 0.395, 0.012], 0.14);
  headBone.rotation.set(0, MADE_HEAD_YAW_RAD, 0);
  regBone(headBone);

  const armJoints = {
    L: { shoulder: [-0.214, 1.408, -0.005], elbow: [-0.328, 1.138, -0.010], wrist: [-0.422, 0.882, 0.006] },
    R: { shoulder: [0.214, 1.408, -0.005], elbow: [0.328, 1.138, -0.010], wrist: [0.422, 0.882, 0.006] },
  };
  const legJoints = {
    L: { hip: [-0.104, 0.885, 0.0], knee: [-0.114, 0.495, 0.012], ankle: [-0.122, 0.095, -0.010] },
    R: { hip: [0.104, 0.885, 0.0], knee: [0.114, 0.495, 0.012], ankle: [0.122, 0.095, -0.010] },
  };

  const fingerDefs = [
    { key: 'Thumb',  base: [0, -0.028, 0.036], dir: [0.24, -0.78, 0.58], len1: 0.032, len2: 0.026, r1: 0.0110, r2: 0.0092 },
    { key: 'Index',  base: [0, -0.082, 0.028], dir: [0.12, -0.98, 0.14], len1: 0.036, len2: 0.034, r1: 0.0096, r2: 0.0080 },
    { key: 'Middle', base: [0, -0.086, 0.008], dir: [0.14, -0.99, 0.02], len1: 0.041, len2: 0.038, r1: 0.0098, r2: 0.0082 },
    { key: 'Ring',   base: [0, -0.082, -0.013], dir: [0.15, -0.98, -0.08], len1: 0.037, len2: 0.034, r1: 0.0092, r2: 0.0076 },
    { key: 'Pinky',  base: [0, -0.076, -0.032], dir: [0.16, -0.97, -0.18], len1: 0.029, len2: 0.026, r1: 0.0080, r2: 0.0066 },
  ];

  const handBoneFrames = {};
  for (const side of [-1, 1]) {
    const s = side < 0 ? 'L' : 'R';
    const aj = armJoints[s];
    const clavicle = regBone(makeBone('Shoulder.' + s, chest, [side * 0.092, 0.168, -0.005], 0.12));
    const upperArm = regBone(makeBone('UpperArm.' + s, clavicle, [aj.shoulder[0] - side * 0.092, aj.shoulder[1] - 1.408, 0], 0.29));
    const forearm = regBone(makeBone('Forearm.' + s, upperArm, [aj.elbow[0] - aj.shoulder[0], aj.elbow[1] - aj.shoulder[1], aj.elbow[2] - aj.shoulder[2]], 0.27));
    const hand = regBone(makeBone('Hand.' + s, forearm, [aj.wrist[0] - aj.elbow[0], aj.wrist[1] - aj.elbow[1], aj.wrist[2] - aj.elbow[2]], 0.09));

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
  const skeleton = new Skeleton(bones);

  const bi = (n) => boneIndexMap.get(n);

  // Smooth continuous anatomical weights (ZERO step discontinuities!)
  const wTorso = (_x, y) => {
    const tSpine = smoothstep(0.88, 1.16, y);
    const tChest = smoothstep(1.10, 1.38, y);
    return [
      [bi('Hips'), 1 - tSpine],
      [bi('Spine'), tSpine * (1 - tChest)],
      [bi('Chest'), tChest],
    ];
  };

  // Continuous shoulder-axis -> upper arm -> elbow -> forearm -> wrist blend
  const makeArmWeightFn = (s) => {
    const aj = armJoints[s];
    const bClav = bi('Shoulder.' + s);
    const bUp = bi('UpperArm.' + s);
    const bFore = bi('Forearm.' + s);
    const bHand = bi('Hand.' + s);
    const bChest = bi('Chest');
    const [sx, sy, sz] = aj.shoulder;
    const uxRaw = aj.elbow[0] - sx;
    const uyRaw = aj.elbow[1] - sy;
    const uzRaw = aj.elbow[2] - sz;
    const uLen = Math.hypot(uxRaw, uyRaw, uzRaw) || 1;
    const uDir = [uxRaw / uLen, uyRaw / uLen, uzRaw / uLen];
    const elY = aj.elbow[1];
    const wrY = aj.wrist[1];

    return (x, y, z = 0) => {
      // Project along the shoulder->elbow axis across a generous 21cm zone so
      // the shoulder cap bends smoothly with zero top-edge crease collapse!
      const dArm = (x - sx) * uDir[0] + (y - sy) * uDir[1] + (z - sz) * uDir[2];
      const toArm = smoothstep(-0.095, 0.115, dArm);
      const wChest = (1 - toArm) * 0.42;
      const wClav = (1 - toArm) * 0.58;
      const wArmChain = toArm;

      const toFore = smoothstep(elY + 0.125, elY - 0.105, y);
      const toHand = smoothstep(wrY + 0.065, wrY - 0.030, y);

      const wUp = wArmChain * (1 - toFore);
      const wFore = wArmChain * toFore * (1 - toHand);
      const wHand = wArmChain * toFore * toHand;
      return [[bChest, wChest], [bClav, wClav], [bUp, wUp], [bFore, wFore], [bHand, wHand]];
    };
  };

  // Continuous hip -> thigh -> knee -> shin -> ankle blend (zero cross-leg bleed!)
  const makeLegWeightFn = (s) => {
    const lj = legJoints[s];
    const bHips = bi('Hips');
    const bThigh = bi('Thigh.' + s);
    const bShin = bi('Shin.' + s);
    const bFoot = bi('Foot.' + s);
    const hipY = lj.hip[1];
    const kneeY = lj.knee[1];
    const ankY = lj.ankle[1];

    return (_x, y) => {
      const toThigh = smoothstep(hipY + 0.055, hipY - 0.125, y);
      const toShin = smoothstep(kneeY + 0.120, kneeY - 0.110, y);
      const toFoot = smoothstep(ankY + 0.065, ankY - 0.025, y);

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
  // 2. SCULPT EVERYTHING INTO ONE SINGLE UNIFIED MESH ("Made Cuerpo")
  //    with a DRAMATIC snatched telenovela-hero waist!
  // =========================================================================
  const body = createUnifiedBodyBuilder('Made Cuerpo', boneIndexMap);

  const chestShape = (_theta, st, ct) => {
    const pec = st > 0 ? 0.095 * st * st * (0.55 + 0.45 * Math.sin(Math.abs(ct) * Math.PI)) : 0;
    const back = st < -0.65 ? -0.048 * Math.pow(-st, 3) * (1 - Math.abs(ct)) : 0;
    return 1 + pec + back;
  };

  // --- Inner Matte Charcoal Tee (DRAMATIC TELENOVELA SNATCHED WAIST at y=1.05!) ---
  body.add(buildLoftGeo([
    { y: 0.92, rx: 0.172, rz: 0.118, z: -0.004 }, // flared upper hips
    { y: 0.96, rx: 0.148, rz: 0.104, z: -0.003 },
    { y: 1.005, rx: 0.127, rz: 0.092, z: -0.001 },
    { y: 1.05, rx: 0.116, rz: 0.085, z: 0.002 },  // <<< ULTRA-SNATCHED TELENOVELA WAIST!
    { y: 1.095, rx: 0.126, rz: 0.092, z: 0.004 },
    { y: 1.145, rx: 0.146, rz: 0.104, z: 0.006 },
    { y: 1.205, rx: 0.172, rz: 0.118, z: 0.008, shape: chestShape },
    { y: 1.28, rx: 0.198, rz: 0.130, z: 0.011, shape: chestShape },
    { y: 1.36, rx: 0.214, rz: 0.136, z: 0.012, shape: chestShape }, // broad sculpted chest
    { y: 1.43, rx: 0.210, rz: 0.122, z: 0.002 },
    { y: 1.47, rx: 0.114, rz: 0.092, z: -0.004 }, // clean flat collar — NO neck!
  ], 30), COL_TEE, {}, wTorso);

  // Dark interior cap inside collar
  body.add(buildLoftGeo([
    { y: 1.458, rx: 0.104, rz: 0.086, z: -0.004 },
    { y: 1.468, rx: 0.104, rz: 0.086, z: -0.004 },
  ], 20), COL_PLUM, {}, wRigid('Chest'));

  // --- Cropped Satin Rose-Pink Moto Jacket hugging the snatched waist! ---
  body.add(buildJacketShellGeo([
    { y: 0.99, rx: 0.142, rz: 0.103, z: -0.002, gap: 0.28 },
    { y: 1.02, rx: 0.134, rz: 0.098, z: 0.000, gap: 0.29 },
    { y: 1.05, rx: 0.132, rz: 0.096, z: 0.001, gap: 0.30 }, // <<< snatched waist contour!
    { y: 1.095, rx: 0.143, rz: 0.104, z: 0.003, gap: 0.32 },
    { y: 1.15, rx: 0.165, rz: 0.118, z: 0.005, gap: 0.34 },
    { y: 1.23, rx: 0.198, rz: 0.136, z: 0.007, gap: 0.38, shape: chestShape },
    { y: 1.34, rx: 0.232, rz: 0.148, z: 0.009, gap: 0.43, shape: chestShape },
    { y: 1.42, rx: 0.232, rz: 0.142, z: 0.001, gap: 0.46 },
    { y: 1.46, rx: 0.216, rz: 0.126, z: -0.006, gap: 0.49 },
  ], 0.018, 32), COL_JACKET, {}, wTorso);

  // Sleek low mandarin moto collar (dark plum leather)
  body.add(buildJacketShellGeo([
    { y: 1.452, rx: 0.110, rz: 0.092, z: -0.004, gap: 0.52 },
    { y: 1.494, rx: 0.104, rz: 0.088, z: -0.004, gap: 0.58 },
  ], 0.014, 22), COL_PLUM, {}, wRigid('Chest'));

  // Tailored chest stripes, back chevrons & chrome zippers
  for (const side of [-1, 1]) {
    body.add(new BoxGeometry(0.11, 0.020, 0.115), COL_PLUM, {
      pos: [side * 0.184, 1.452, -0.005],
      rot: [0, 0, -side * 0.22],
    }, wRigid('Chest'));

    // Curved upper chest pearl racing stripe (subdivided to flex cleanly)
    body.add(new BoxGeometry(0.024, 0.22, 0.018, 1, 6, 1), COL_PEARL, {
      pos: [side * 0.132, 1.29, 0.146],
      rot: [0.06, -side * 0.28, -side * 0.22],
    }, wTorso);
    // Back chevron racing stripe
    body.add(new BoxGeometry(0.16, 0.022, 0.018), COL_PEARL, {
      pos: [side * 0.084, 1.32, -0.158],
      rot: [0, side * 0.16, side * 0.30],
    }, wRigid('Chest'));
    // Asymmetric chrome zipper trim (subdivided to bend cleanly with waist/chest)
    body.add(new BoxGeometry(0.011, 0.34, 0.015, 1, 8, 1), COL_CHROME, {
      pos: [side * 0.094, 1.245, 0.148],
      rot: [0.08, -side * 0.24, -side * 0.20],
    }, wTorso);
  }

  // Sleek cinched waist belt + brushed chrome buckle sitting at the dramatic waist curve
  body.add(buildLoftGeo([
    { y: 0.925, rx: 0.178, rz: 0.122, z: -0.004 },
    { y: 0.978, rx: 0.146, rz: 0.104, z: -0.002 },
  ], 28), COL_PLUM, {}, wRigid('Hips'));
  body.add(new BoxGeometry(0.072, 0.050, 0.022), COL_CHROME, {
    pos: [0, 0.952, 0.118],
  }, wRigid('Hips'));

  // --- Natural A-Pose Articulated Arms + Armored Gloves with 5 REAL FINGERS ---
  for (const side of [-1, 1]) {
    const s = side < 0 ? 'L' : 'R';
    const aj = armJoints[s];
    const wArm = makeArmWeightFn(s);
    const axisU = [aj.elbow[0] - aj.shoulder[0], aj.elbow[1] - aj.shoulder[1], aj.elbow[2] - aj.shoulder[2]];
    const axisF = [aj.wrist[0] - aj.elbow[0], aj.wrist[1] - aj.elbow[1], aj.wrist[2] - aj.elbow[2]];
    const lerpP = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

    // Smooth shoulder cap blended smoothly with chest/clavicle
    body.add(new SphereGeometry(1, 16, 12), COL_JACKET, {
      pos: aj.shoulder,
      scale: [0.084, 0.086, 0.084],
    }, wArm);

    // Extra ring subdivisions around elbow for silky smooth FK bending!
    const u30 = lerpP(aj.shoulder, aj.elbow, 0.30);
    const u65 = lerpP(aj.shoulder, aj.elbow, 0.65);
    const u85 = lerpP(aj.shoulder, aj.elbow, 0.85);
    const f15 = lerpP(aj.elbow, aj.wrist, 0.15);
    const f50 = lerpP(aj.elbow, aj.wrist, 0.50);

    const u15 = lerpP(aj.shoulder, aj.elbow, 0.15);
    const f30 = lerpP(aj.elbow, aj.wrist, 0.30);
    body.add(buildLoftGeo([
      { x: aj.wrist[0], y: aj.wrist[1], z: aj.wrist[2], rx: 0.044, rz: 0.042, axis: axisF },
      { x: f50[0], y: f50[1], z: f50[2], rx: 0.058, rz: 0.055, axis: axisF },
      { x: f30[0], y: f30[1], z: f30[2], rx: 0.061, rz: 0.058, axis: axisF },
      { x: f15[0], y: f15[1], z: f15[2], rx: 0.062, rz: 0.060, axis: axisF },
      { x: aj.elbow[0], y: aj.elbow[1], z: aj.elbow[2], rx: 0.063, rz: 0.061, axis: axisU },
      { x: u85[0], y: u85[1], z: u85[2], rx: 0.066, rz: 0.066, axis: axisU },
      { x: u65[0], y: u65[1], z: u65[2], rx: 0.072, rz: 0.074, axis: axisU },
      { x: u30[0], y: u30[1], z: u30[2], rx: 0.078, rz: 0.079, axis: axisU },
      { x: u15[0], y: u15[1], z: u15[2], rx: 0.080, rz: 0.080, axis: axisU },
      { x: aj.shoulder[0], y: aj.shoulder[1], z: aj.shoulder[2], rx: 0.082, rz: 0.080, axis: axisU },
    ], 22), COL_JACKET, {}, wArm);

    // Outer sleeve pearl stripe (subdivided to follow shoulder/elbow bend)
    const uMid = lerpP(aj.shoulder, aj.elbow, 0.45);
    body.add(new BoxGeometry(0.014, 0.24, 0.020, 1, 6, 1), COL_PEARL, {
      pos: [uMid[0] + side * 0.076, uMid[1] + 0.005, uMid[2]],
      rot: [0.02, 0, -side * 0.40],
    }, wArm);

    // Plum elbow flex pad
    body.add(new SphereGeometry(1, 12, 10), COL_PLUM, {
      pos: [aj.elbow[0] + side * 0.006, aj.elbow[1], aj.elbow[2] - 0.042],
      scale: [0.050, 0.060, 0.034],
    }, wRigid('Forearm.' + s));

    // Chrome wrist cuff zip
    body.add(new BoxGeometry(0.011, 0.070, 0.012), COL_CHROME, {
      pos: [aj.wrist[0] + side * 0.038, aj.wrist[1] + 0.036, aj.wrist[2] + 0.006],
      rot: [-0.06, 0, -side * 0.36],
    }, wRigid('Forearm.' + s));

    // Armored riding glove + 5 REAL articulated fingers!
    const wx = aj.wrist[0], wy = aj.wrist[1], wz = aj.wrist[2];

    body.add(new CylinderGeometry(0.044, 0.047, 0.048, 16), COL_GLOVES, {
      pos: [wx + side * 0.006, wy + 0.014, wz],
      rot: [0, 0, -side * 0.22],
    }, wRigid('Hand.' + s));
    body.add(new SphereGeometry(1, 14, 12), COL_GLOVES, {
      pos: [wx - side * 0.006, wy - 0.044, wz + 0.006],
      scale: [0.022, 0.046, 0.044],
      rot: [0, 0, side * 0.14],
    }, wRigid('Hand.' + s));
    // Subtle rose knuckle guard bar
    body.add(new BoxGeometry(0.016, 0.022, 0.072), COL_JACKET, {
      pos: [wx + side * 0.016, wy - 0.068, wz + 0.004],
      rot: [0, 0, side * 0.14],
    }, wRigid('Hand.' + s));

    for (const f of handBoneFrames[s].fingers) {
      const { p0, p1, p2, r1, r2, b1, b2, dirN } = f;
      const wPhalanx1 = () => [[b1, 1]];
      const wPhalanx2 = () => [[b2, 1]];
      // Joint balls stay rigid to their own pivot bone (or smooth 50/50 only at mid-joint)
      // so curled fingers keep crisp round knuckles with ZERO self-pinch!
      const wMidKnuckle = (px, py, pz) => {
        const d = (px - p1[0]) * dirN[0] + (py - p1[1]) * dirN[1] + (pz - p1[2]) * dirN[2];
        const t = smoothstep(-r1 * 1.2, r1 * 1.2, d);
        return [[b1, 1 - t], [b2, t]];
      };
      const makeSeg = (a, b, ra, rb) => buildLoftGeo([
        { x: a[0], y: a[1], z: a[2], rx: ra, rz: ra, axis: dirN },
        { x: b[0], y: b[1], z: b[2], rx: rb, rz: rb, axis: dirN },
      ], 10);

      body.add(new SphereGeometry(r1 * 1.02, 8, 8), COL_GLOVES, { pos: p0 }, wPhalanx1);
      body.add(makeSeg(p0, p1, r1, r1 * 0.92), COL_GLOVES, {}, wPhalanx1);
      body.add(new SphereGeometry(r1 * 0.92, 8, 8), COL_GLOVES, { pos: p1 }, wMidKnuckle);
      body.add(makeSeg(p1, p2, r1 * 0.90, r2 * 0.78), COL_GLOVES, {}, wPhalanx2);
      body.add(new SphereGeometry(r2 * 0.78, 8, 8), COL_GLOVES, { pos: p2 }, wPhalanx2);
    }
  }

  // --- Flared Athletic Hips & Slim-Tapered Moto Denim Pants ---
  // Smoothly owned by Hips so NO sharp crotch discontinuity tears when Thigh.L/R bends!
  body.add(buildLoftGeo([
    { y: 0.79, rx: 0.174, rz: 0.118, z: -0.006 },
    { y: 0.83, rx: 0.188, rz: 0.130, z: -0.005, backPush: 0.022 },
    { y: 0.87, rx: 0.194, rz: 0.136, z: -0.004, backPush: 0.034 }, // sculpted telenovela hip flare!
    { y: 0.905, rx: 0.188, rz: 0.130, z: -0.004, backPush: 0.018 },
    { y: 0.94, rx: 0.178, rz: 0.122, z: -0.004 },
  ], 28), COL_PANTS, {}, (x, y) => {
    // Only outer lower hip corners softly follow their own side's thigh!
    const side = x < 0 ? 'L' : 'R';
    const outerBias = smoothstep(0.055, 0.165, Math.abs(x));
    const lowerT = smoothstep(0.89, 0.79, y);
    const wT = outerBias * lowerT * 0.45;
    return [[bi('Hips'), 1 - wT], [bi('Thigh.' + side), wT]];
  });

  for (const side of [-1, 1]) {
    const s = side < 0 ? 'L' : 'R';
    const lj = legJoints[s];
    const wLeg = makeLegWeightFn(s);
    const lerpP = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

    const tUpper = lerpP(lj.hip, lj.knee, 0.30);
    const tMid = lerpP(lj.hip, lj.knee, 0.65);
    const kAbove = lerpP(lj.hip, lj.knee, 0.88);
    const kBelow = lerpP(lj.knee, lj.ankle, 0.12);
    const calfMid = lerpP(lj.knee, lj.ankle, 0.36);

    // Extra ring subdivisions at hip & knee for buttery smooth bends!
    body.add(buildLoftGeo([
      { x: lj.ankle[0], y: 0.22, z: lj.ankle[2], rx: 0.055, rz: 0.060 },
      { x: calfMid[0], y: 0.36, z: calfMid[2] - 0.008, rx: 0.075, rz: 0.082, backPush: 0.020 },
      { x: kBelow[0], y: kBelow[1], z: kBelow[2], rx: 0.071, rz: 0.075 },
      { x: lj.knee[0], y: lj.knee[1], z: lj.knee[2], rx: 0.070, rz: 0.074 },
      { x: kAbove[0], y: kAbove[1], z: kAbove[2], rx: 0.078, rz: 0.082 },
      { x: tMid[0], y: tMid[1], z: tMid[2] + 0.006, rx: 0.095, rz: 0.102, frontPush: 0.016 },
      { x: tUpper[0], y: tUpper[1], z: tUpper[2] + 0.004, rx: 0.106, rz: 0.114 },
      { x: lj.hip[0], y: 0.86, z: lj.hip[2], rx: 0.108, rz: 0.116 },
    ], 22), COL_PANTS, {}, wLeg);

    // Rose stitched knee ribs
    for (let r = -1; r <= 1; r++) {
      body.add(new BoxGeometry(0.076, 0.008, 0.014), COL_JACKET, {
        pos: [lj.knee[0], lj.knee[1] + r * 0.020, lj.knee[2] + 0.072],
      }, wLeg);
    }

    // Side moto pocket & thin rose seam stripe
    body.add(new BoxGeometry(0.020, 0.12, 0.084), COL_PLUM, {
      pos: [lj.hip[0] + side * 0.098, 0.67, 0.008],
    }, wRigid('Thigh.' + s));
    body.add(new BoxGeometry(0.012, 0.46, 0.018, 1, 10, 1), COL_JACKET, {
      pos: [lj.knee[0] + side * 0.082, 0.54, 0.0],
    }, wLeg);

    // Modern Black Leather Moto Boots (flush at y = 0.000, strictly rigid Foot.L/R!)
    const bx = lj.ankle[0];
    const footYaw = -side * 0.10;
    const wBoot = (x, y) => (y > 0.16 ? wLeg(x, y, 0) : [[bi('Foot.' + s), 1]]);

    body.add(new BoxGeometry(0.114, 0.046, 0.265), COL_BOOTS, {
      pos: [bx, 0.023, 0.042],
      rot: [0, footYaw, 0],
    }, wRigid('Foot.' + s));
    body.add(new SphereGeometry(1, 14, 12), COL_BOOTS, {
      pos: [bx - side * 0.006, 0.072, 0.118],
      scale: [0.058, 0.044, 0.088],
      rot: [0, footYaw, 0],
    }, wRigid('Foot.' + s));
    body.add(new BoxGeometry(0.106, 0.088, 0.180), COL_BOOTS, {
      pos: [bx, 0.086, 0.020],
      rot: [0, footYaw, 0],
    }, wRigid('Foot.' + s));
    body.add(buildLoftGeo([
      { x: bx, y: 0.10, z: -0.012, rx: 0.062, rz: 0.072 },
      { x: bx, y: 0.20, z: -0.011, rx: 0.064, rz: 0.070 },
      { x: bx, y: 0.26, z: -0.010, rx: 0.066, rz: 0.072 },
    ], 18), COL_BOOTS, {}, wBoot);
    body.add(new TorusGeometry(0.068, 0.010, 8, 20), COL_PLUM, {
      pos: [bx, 0.215, -0.010],
      rot: [Math.PI * 0.5, 0, 0],
    }, wBoot);
    body.add(new BoxGeometry(0.022, 0.022, 0.016), COL_CHROME, {
      pos: [bx + side * 0.068, 0.215, 0.008],
      rot: [0, footYaw, 0],
    }, wBoot);
  }

  // Finalize ONE SINGLE unified SkinnedMesh for the entire biker body & outfit!
  const unifiedBody = body.buildSkinned(skeleton, matUnifiedBody);
  root.add(unifiedBody);

  // =========================================================================
  // 3. SMALLER FLOATING BLACK LOGO CUBE HEAD (0.22 m, 50° Y, NO NECK/RINGS!)
  // =========================================================================
  const headGroup = new Object3D();
  headGroup.name = 'Cabeza Cubo Made3D';
  headBone.add(headGroup);

  const headCube = new Mesh(new BoxGeometry(MADE_HEAD_SIZE, MADE_HEAD_SIZE, MADE_HEAD_SIZE), matCubeLogo);
  headCube.name = 'Cubo Logo Made3D';
  headCube.castShadow = true;
  headCube.receiveShadow = true;
  headGroup.add(headCube);

  const cornerGeo = new BoxGeometry(0.030, 0.030, 0.030);
  const half = MADE_HEAD_SIZE * 0.5;
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const corner = new Mesh(cornerGeo, matCubeFrame);
        corner.name = 'Esquina Cubo';
        corner.position.set(sx * (half - 0.005), sy * (half - 0.005), sz * (half - 0.005));
        corner.castShadow = true;
        headGroup.add(corner);
      }
    }
  }

  // =========================================================================
  // 4. CLEAN MINIMAL STUDIO BASE & RIM LIGHT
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

  // Subtle levitation idle clip around 50° Y on the Head FK bone
  const idleClip = new AnimationClip('Made Idle', 3.6);
  headBone.position.set(0, 0.395, 0.012);
  headBone.rotation.set(0, MADE_HEAD_YAW_RAD, 0);
  idleClip.setObjectKeyframe(headBone, 0.0, ['position', 'rotation']);

  headBone.position.set(0, 0.430, 0.012);
  headBone.rotation.set(0.025, MADE_HEAD_YAW_RAD + 0.08, 0.012);
  idleClip.setObjectKeyframe(headBone, 1.8, ['position', 'rotation']);

  headBone.position.set(0, 0.395, 0.012);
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
      ambientLight: { intensity: 0.50 },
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
