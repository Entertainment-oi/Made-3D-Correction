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
import { Bone, bindMeshesToSkeleton } from '../../../src/modules/rigging.js';
import { mergeObjectMeshes } from '../../../src/modules/modeling.js';

export const MADE_HEAD_YAW_DEG = 50;
export const MADE_HEAD_YAW_RAD = (MADE_HEAD_YAW_DEG * Math.PI) / 180;

/**
 * Generates a crisp 512x512 Made3D logo texture on a deep black background,
 * matching public/icon.svg (lavender-blue-violet outer hexagon + golden 3D cube).
 * Returns null cleanly in headless Node environments without document.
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
  bgGlow.addColorStop(0, 'rgba(245, 158, 11, 0.09)');
  bgGlow.addColorStop(0.5, 'rgba(91, 120, 189, 0.06)');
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
  ctx.shadowColor = 'rgba(129, 140, 248, 0.38)';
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
  ctx.shadowColor = 'rgba(245, 158, 11, 0.58)';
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
 * Builds a smooth closed organic loft Geometry from elliptical/anatomical cross-section rings.
 * Each ring: { x?, y, z?, rx, rz, frontMod?, backMod?, angleStart?, angleEnd?, open?, shape? }
 */
function buildLoftGeo(rings, radialSegs = 20, { capBottom = true, capTop = true, openArc = false } = {}) {
  const nRings = rings.length;
  const cols = openArc ? radialSegs + 1 : radialSegs;
  const stride = openArc ? cols : cols + 1; // seam-duplicated UV col for closed loops
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let r = 0; r < nRings; r++) {
    const ring = rings[r];
    const cx = ring.x || 0;
    const cy = ring.y;
    const cz = ring.z || 0;
    const a0 = ring.angleStart ?? 0;
    const a1 = ring.angleEnd ?? Math.PI * 2;
    const v = r / Math.max(1, nRings - 1);

    for (let s = 0; s < stride; s++) {
      const u = s / radialSegs;
      const theta = a0 + u * (a1 - a0);
      const st = Math.sin(theta);
      const ct = Math.cos(theta);
      // Optional muscle/garment contour modulation
      let rx = ring.rx;
      let rz = ring.rz;
      if (ring.shape) {
        const mod = ring.shape(theta, st, ct);
        if (typeof mod === 'number') {
          rx *= mod;
          rz *= mod;
        } else if (mod) {
          rx *= mod.rx ?? 1;
          rz *= mod.rz ?? 1;
        }
      }
      // Note: theta=0 -> +X, theta=PI/2 -> +Z (front face facing camera)
      let px = cx + ct * rx;
      let pz = cz + st * rz;
      if (ring.frontFlatten && st > 0) pz -= ring.frontFlatten * st * st;
      if (ring.frontPush && st > 0) pz += ring.frontPush * st;
      if (ring.backPush && st < 0) pz += ring.backPush * Math.abs(st);
      positions.push(px, cy, pz);
      uvs.push(u, v);
    }
  }

  for (let r = 0; r < nRings - 1; r++) {
    for (let s = 0; s < radialSegs; s++) {
      const a = r * stride + s;
      const b = a + 1;
      const c = (r + 1) * stride + s;
      const d = c + 1;
      // Outward CCW winding when rings ascend along +Y
      indices.push(a, c, b, b, c, d);
    }
  }

  const addCap = (ringIdx, flip) => {
    const ring = rings[ringIdx];
    const centerIdx = positions.length / 3;
    positions.push(ring.x || 0, ring.y, ring.z || 0);
    uvs.push(0.5, 0.5);
    const base = ringIdx * stride;
    for (let s = 0; s < radialSegs; s++) {
      const i0 = base + s;
      const i1 = base + s + 1;
      if (flip) indices.push(centerIdx, i0, i1);
      else indices.push(centerIdx, i1, i0);
    }
  };

  if (!openArc && capBottom) addCap(0, true);
  if (!openArc && capTop) addCap(nRings - 1, false);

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
 * Builds a thick open-front shell (for the modern cropped moto jacket!) by lofting
 * an outer arc and inner arc and stitching both vertical front lapels + top/bottom rims.
 */
function buildJacketShellGeo(rings, thickness = 0.022, arcSegs = 22) {
  // Open arc from right lapel (+Z right side, ~0.34*PI) around back (-Z) to left lapel (~0.66*PI)?
  // With theta=0 -> +X, theta=PI/2 -> +Z:
  // Center of front chest is theta = PI/2. Leave a clean modern open V/zip gap around PI/2!
  const nRings = rings.length;
  const cols = arcSegs + 1;
  const positions = [];
  const uvs = [];
  const indices = [];

  const writeLayer = (offsetR, vFlip = false) => {
    const base = positions.length / 3;
    for (let r = 0; r < nRings; r++) {
      const ring = rings[r];
      const gap = ring.gap ?? 0.30; // half-angle gap around front +Z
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

  // Outer surface (facing outward)
  for (let r = 0; r < nRings - 1; r++) {
    for (let s = 0; s < arcSegs; s++) {
      const a = outerBase + r * cols + s;
      const b = a + 1;
      const c = outerBase + (r + 1) * cols + s;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  // Inner surface (facing inward)
  for (let r = 0; r < nRings - 1; r++) {
    for (let s = 0; s < arcSegs; s++) {
      const a = innerBase + r * cols + s;
      const b = a + 1;
      const c = innerBase + (r + 1) * cols + s;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }
  // Front vertical lapel edges (s=0 and s=arcSegs)
  for (let r = 0; r < nRings - 1; r++) {
    // s = 0 edge
    const o0 = outerBase + r * cols;
    const o1 = outerBase + (r + 1) * cols;
    const i0 = innerBase + r * cols;
    const i1 = innerBase + (r + 1) * cols;
    indices.push(o0, i0, o1, o1, i0, i1);
    // s = arcSegs edge
    const o2 = outerBase + r * cols + arcSegs;
    const o3 = outerBase + (r + 1) * cols + arcSegs;
    const i2 = innerBase + r * cols + arcSegs;
    const i3 = innerBase + (r + 1) * cols + arcSegs;
    indices.push(o2, o3, i2, o3, i3, i2);
  }
  // Bottom and top thickness rims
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

function makeTempPart(geo, { pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1] } = {}) {
  const m = new Mesh(geo, null);
  m.position.set(pos[0], pos[1], pos[2]);
  m.rotation.set(rot[0], rot[1], rot[2]);
  m.scale.set(scale[0], scale[1], scale[2]);
  m.updateWorldMatrix(true, false);
  return m;
}

/**
 * Merges a list of part meshes sharing one material into a single clean Mesh
 * using Made3D's native mergeObjectMeshes() engine (fast welded mode, zero holes).
 */
function buildUnifiedMesh(name, partSpecs, material, { threshold = 0.004, seamSmooth = 0.0, remeshOrganic = false } = {}) {
  const temps = partSpecs.map((p) => makeTempPart(p.geo, p));
  if (temps.length === 1) {
    const single = temps[0];
    single.name = name;
    single.material = material;
    single.castShadow = true;
    single.receiveShadow = true;
    return single;
  }

  // Place primary at world origin so merged vertices stay clean in character space
  const anchor = makeTempPart(new BoxGeometry(0.001, 0.001, 0.001));
  anchor.position.set(0, 0, 0);
  anchor.updateWorldMatrix(true, false);

  const primary = temps[0];
  const res = mergeObjectMeshes(temps, {
    primary,
    threshold,
    removeInteriorFaces: false,
    stitchTJunctions: false,
    solidity: 0.72,
    seamSmooth,
    remeshOrganic,
  });

  if (res && res.ok) {
    // Re-bake primary's transform into world-origin space so every unified mesh shares identity matrix
    const matW = primary.matrixWorld;
    const posArr = primary.geometry.attributes.position.array;
    const e = matW.elements;
    for (let i = 0; i < posArr.length; i += 3) {
      const x = posArr[i];
      const y = posArr[i + 1];
      const z = posArr[i + 2];
      posArr[i] = e[0] * x + e[4] * y + e[8] * z + e[12];
      posArr[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
      posArr[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
    }
    primary.geometry.attributes.position.needsUpdate = true;
    primary.geometry.computeNormals();
    primary.geometry.computeBoundingBox();
    primary.geometry.computeBoundingSphere();

    const out = new Mesh(primary.geometry, material);
    out.name = name;
    out.castShadow = true;
    out.receiveShadow = true;
    return out;
  }

  // Fallback direct concat if mergeObjectMeshes ever declines
  const allPos = [];
  const allUv = [];
  const allIdx = [];
  let vOff = 0;
  for (const t of temps) {
    const p = t.geometry.attributes.position.array;
    const uv = t.geometry.attributes.uv?.array;
    const e = t.matrixWorld.elements;
    const count = p.length / 3;
    for (let i = 0; i < count; i++) {
      const o = i * 3;
      const x = p[o];
      const y = p[o + 1];
      const z = p[o + 2];
      allPos.push(
        e[0] * x + e[4] * y + e[8] * z + e[12],
        e[1] * x + e[5] * y + e[9] * z + e[13],
        e[2] * x + e[6] * y + e[10] * z + e[14]
      );
      allUv.push(uv ? uv[i * 2] : 0, uv ? uv[i * 2 + 1] : 0);
    }
    const idx = t.geometry.index?.array;
    if (idx) {
      for (let i = 0; i < idx.length; i++) allIdx.push(idx[i] + vOff);
    } else {
      for (let i = 0; i < count; i++) allIdx.push(vOff + i);
    }
    vOff += count;
  }
  const geo = new Geometry();
  geo.setAttribute('position', new Float32Array(allPos), 3);
  geo.setAttribute('uv', new Float32Array(allUv), 2);
  geo.setIndex(new Uint32Array(allIdx));
  geo.computeNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  const out = new Mesh(geo, material);
  out.name = name;
  out.castShadow = true;
  out.receiveShadow = true;
  return out;
}

function makeBone(name, parent, [x, y, z], length = 0.14) {
  const b = new Bone();
  b.name = name;
  b.position.set(x, y, z);
  b.length = length;
  parent.add(b);
  return b;
}

/**
 * Builds the upgraded "Made (Biker 3D)" character template:
 * - Realistic stylized-human athletic proportions (natural V-taper, sculpted limbs & posture)
 * - Modern pink streetwear/moto biker jacket over dark fitted compression shirt, slim tech-biker pants,
 *   curved high-top moto riding boots flush at y = 0.00, and armored riding gloves
 * - Unified clean meshes grouped by PBR material via Made3D's native mergeObjectMeshes()
 * - Floating black cube head displaying the actual Made3D logo, rotated 50° on the Y axis
 * - Full native 19-bone humanoid FK Skeleton bound with Made3D's bindMeshesToSkeleton()
 */
export function buildMadeBikerTemplate({ scene, base, userObjects, doc = typeof document !== 'undefined' ? document : null }) {
  // Studio backdrop & 3-point lighting tailored for satin pink leather + charcoal techwear + chrome
  base.stage.bgMode = 'color';
  base.stage.bgColor = '#110d17';
  base.stage.fogEnabled = true;
  base.stage.fogFar = 36;
  base.stage.gridVisible = true;
  base.stage.floorVisible = true;
  base.stage.neutralMode = false;
  base.stage.shadowsEnabled = true;
  base.stage.orbitLight = false;
  base.stage.ambientIntensity = 0.44;
  base.stage.dirLight = {
    visible: true,
    intensity: 2.25,
    color: 0xfff5fa,
    castShadow: true,
    mapSize: 1024,
    autoQuality: true,
    radius: 1.4,
    position: [4.2, 6.2, 5.2],
  };
  base.stage.pointLight = {
    visible: true,
    intensity: 1.35,
    color: 0xdbeafe,
    castShadow: false,
    mapSize: 1024,
    autoQuality: true,
    radius: 1.2,
    position: [-3.8, 3.6, -2.8],
  };
  base.viewportCamera = {
    type: 'perspective',
    fov: 40,
    orthoHalfH: 2.5,
    position: [0.85, 1.42, 3.55],
    target: [0, 1.03, 0],
    activeSceneCameraUid: null,
  };

  // Modern PBR materials (editable individually in Made3D Inspector)
  const matSkinPink = new StandardMaterial({
    name: 'Made · Piel Rosada',
    color: 0xf48fb1,
    roughness: 0.46,
    metalness: 0.03,
    shininess: 32,
  });
  const matJacketPink = new StandardMaterial({
    name: 'Made · Chaqueta Moto Rosa',
    color: 0xdb2777,
    roughness: 0.28,
    metalness: 0.14,
    shininess: 78,
  });
  const matJacketTrim = new StandardMaterial({
    name: 'Made · Paneles Magenta',
    color: 0x9d174d,
    roughness: 0.36,
    metalness: 0.16,
    shininess: 60,
  });
  const matRacingStripe = new StandardMaterial({
    name: 'Made · Franjas Blancas-Rosa',
    color: 0xfce7f3,
    roughness: 0.26,
    metalness: 0.08,
    shininess: 72,
  });
  const matCompression = new StandardMaterial({
    name: 'Made · Camiseta Técnica',
    color: 0x1b1924,
    roughness: 0.72,
    metalness: 0.08,
    shininess: 18,
  });
  const matPantsTech = new StandardMaterial({
    name: 'Made · Pantalón Moto',
    color: 0x161720,
    roughness: 0.62,
    metalness: 0.14,
    shininess: 26,
  });
  const matBoots = new StandardMaterial({
    name: 'Made · Botas Moto',
    color: 0x121218,
    roughness: 0.32,
    metalness: 0.22,
    shininess: 62,
  });
  const matChrome = new StandardMaterial({
    name: 'Made · Cromo Cepillado',
    color: 0xe2e6f0,
    roughness: 0.18,
    metalness: 0.92,
    shininess: 118,
  });
  const matCubeFrame = new StandardMaterial({
    name: 'Made · Marco Cubo',
    color: 0x1b1d26,
    roughness: 0.24,
    metalness: 0.80,
    shininess: 92,
  });
  const matNeonPink = new StandardMaterial({
    name: 'Made · Energía Rosa',
    color: 0xf472b6,
    emissive: 0xec4899,
    emissiveIntensity: 1.4,
    roughness: 0.22,
    metalness: 0.18,
  });
  const matPedestal = new StandardMaterial({
    name: 'Made · Base Estudio',
    color: 0x181520,
    roughness: 0.42,
    metalness: 0.62,
    shininess: 52,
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

  // Root rig/character node
  const root = new Object3D();
  root.name = 'Made (Biker 3D)';
  scene.add(root);
  userObjects.push(root);

  // =========================================================================
  // 1. ANATOMICAL HUMAN PART GROUPS (subsequently unified per PBR material)
  // =========================================================================
  const skinParts = [];
  const shirtParts = [];
  const jacketParts = [];
  const trimParts = [];
  const stripeParts = [];
  const pantsParts = [];
  const bootParts = [];
  const chromeParts = [];
  const neonParts = [];

  // --- Human Athletic Torso (Fitted Compression Shirt underneath) ---
  const chestShape = (theta, st, ct) => {
    // Subtle pectoral fullness on front, broad lats on sides, spinal hollow on back
    const pec = st > 0 ? 0.08 * Math.pow(st, 2) * (0.55 + 0.45 * Math.sin(Math.abs(ct) * Math.PI)) : 0;
    const spine = st < -0.7 ? -0.05 * Math.pow(-st, 3) * (1 - Math.abs(ct)) : 0;
    return 1 + pec + spine;
  };
  shirtParts.push({
    geo: buildLoftGeo([
      { y: 0.96, rx: 0.168, rz: 0.118, z: -0.005 },
      { y: 1.06, rx: 0.160, rz: 0.114, z: 0.004 }, // athletic narrow waist
      { y: 1.18, rx: 0.184, rz: 0.128, z: 0.010, shape: chestShape }, // lower ribcage
      { y: 1.32, rx: 0.214, rz: 0.142, z: 0.014, shape: chestShape }, // sculpted pecs
      { y: 1.43, rx: 0.218, rz: 0.130, z: 0.002 }, // upper chest / collarbone shelf
      { y: 1.48, rx: 0.115, rz: 0.095, z: -0.006 }, // shirt collar opening
    ], 24),
  });

  // Sculpted pectoral & athletic ab contour relief subtly visible under compression shirt
  for (const side of [-1, 1]) {
    shirtParts.push({
      geo: new SphereGeometry(1, 14, 10),
      pos: [side * 0.086, 1.335, 0.098],
      scale: [0.098, 0.068, 0.054],
    });
  }

  // Smooth muscular human neck base (terminating cleanly below floating cube gap)
  skinParts.push({
    geo: buildLoftGeo([
      { y: 1.44, rx: 0.092, rz: 0.082, z: -0.005 },
      { y: 1.50, rx: 0.070, rz: 0.068, z: -0.003 },
      { y: 1.545, rx: 0.062, rz: 0.060, z: -0.002 },
    ], 18),
  });

  // --- Modern Cropped Pink Leather Moto/Racing Jacket ---
  const jacketRings = [
    { y: 1.03, rx: 0.180, rz: 0.130, z: -0.002, gap: 0.32 },
    { y: 1.13, rx: 0.194, rz: 0.138, z: 0.004, gap: 0.35 },
    { y: 1.26, rx: 0.228, rz: 0.156, z: 0.008, gap: 0.40, shape: chestShape },
    { y: 1.39, rx: 0.244, rz: 0.158, z: 0.002, gap: 0.46 },
    { y: 1.47, rx: 0.225, rz: 0.140, z: -0.008, gap: 0.50 },
  ];
  jacketParts.push({ geo: buildJacketShellGeo(jacketRings, 0.024, 24) });

  // Structured modern mandarin moto collar
  trimParts.push({
    geo: buildJacketShellGeo([
      { y: 1.46, rx: 0.112, rz: 0.098, z: -0.006, gap: 0.58 },
      { y: 1.525, rx: 0.106, rz: 0.094, z: -0.006, gap: 0.66 },
    ], 0.016, 18),
  });

  // Modern racing shoulder armor pads + ribbed flex zones + chest/back chevron stripes
  for (const side of [-1, 1]) {
    // Sleek sculpted shoulder cap (replaces retro punk spikes!)
    trimParts.push({
      geo: new SphereGeometry(1, 16, 12),
      pos: [side * 0.238, 1.435, -0.004],
      scale: [0.098, 0.068, 0.118],
      rot: [0, 0, -side * 0.32],
    });
    // White-pink modern moto racing stripe along chest lapel & shoulder
    stripeParts.push({
      geo: new BoxGeometry(0.032, 0.30, 0.026),
      pos: [side * 0.145, 1.245, 0.158],
      rot: [0.08, -side * 0.30, -side * 0.12],
    });
    stripeParts.push({
      geo: new BoxGeometry(0.18, 0.026, 0.024),
      pos: [side * 0.092, 1.32, -0.172],
      rot: [0, side * 0.16, side * 0.32],
    });
    // Asymmetric modern front chrome zipper trim
    chromeParts.push({
      geo: new BoxGeometry(0.014, 0.40, 0.018),
      pos: [side * 0.098, 1.23, 0.162],
      rot: [0.07, -side * 0.26, -side * 0.10],
    });
    // Ribbed shoulder/side accent bars
    for (let k = 0; k < 3; k++) {
      trimParts.push({
        geo: new BoxGeometry(0.018, 0.022, 0.095),
        pos: [side * (0.205 + k * 0.004), 1.13 + k * 0.038, 0.0],
        rot: [0, 0, side * 0.12],
      });
    }
  }

  // Sleek modern waist belt + brushed chrome buckle + low-profile moto snap tab
  trimParts.push({
    geo: buildLoftGeo([
      { y: 0.94, rx: 0.194, rz: 0.136, z: -0.004 },
      { y: 1.015, rx: 0.192, rz: 0.134, z: -0.004 },
    ], 24),
  });
  chromeParts.push({
    geo: new BoxGeometry(0.092, 0.068, 0.032),
    pos: [0, 0.978, 0.136],
  });
  // Thin neon-pink accent stitch strip on rear jacket hem
  neonParts.push({
    geo: new BoxGeometry(0.24, 0.012, 0.018),
    pos: [0, 1.06, -0.152],
  });

  // --- Modern Athletic Human Arms (Articulated Moto Sleeves + Armored Gloves) ---
  for (const side of [-1, 1]) {
    // Sleek shoulder-to-elbow jacket sleeve (smooth curved athletic tube)
    const sx = side * 0.258;
    const ex = side * 0.312;
    const wx = side * 0.298;

    // Deltoid sleeve cap
    jacketParts.push({
      geo: new SphereGeometry(1, 16, 12),
      pos: [sx, 1.40, -0.006],
      scale: [0.098, 0.105, 0.098],
    });
    // Upper arm sleeve (bicep + tricep taper)
    jacketParts.push({
      geo: buildLoftGeo([
        { x: ex, y: 1.12, z: -0.015, rx: 0.068, rz: 0.068 },
        { x: sx + side * 0.035, y: 1.24, z: -0.008, rx: 0.084, rz: 0.088 },
        { x: sx + side * 0.012, y: 1.36, z: -0.006, rx: 0.092, rz: 0.094 },
      ], 18),
    });
    // Crisp racing stripe running down outer sleeve
    stripeParts.push({
      geo: new BoxGeometry(0.016, 0.25, 0.028),
      pos: [sx + side * 0.104, 1.255, -0.006],
      rot: [0.05, 0, side * 0.17],
    });
    // Armored elbow pad
    trimParts.push({
      geo: new SphereGeometry(1, 12, 10),
      pos: [ex + side * 0.008, 1.11, -0.048],
      scale: [0.064, 0.072, 0.048],
    });

    // Forearm sleeve tapering cleanly to slim wrist cuff
    jacketParts.push({
      geo: buildLoftGeo([
        { x: wx, y: 0.90, z: 0.105, rx: 0.048, rz: 0.046 },
        { x: (ex + wx) * 0.5, y: 1.01, z: 0.046, rx: 0.064, rz: 0.062 },
        { x: ex, y: 1.12, z: -0.015, rx: 0.070, rz: 0.068 },
      ], 18),
    });

    // Chrome cuff zipper accent
    chromeParts.push({
      geo: new BoxGeometry(0.014, 0.09, 0.014),
      pos: [wx + side * 0.048, 0.94, 0.072],
      rot: [-0.46, 0, 0],
    });

    // Small exposed wrist skin strip for human realism
    skinParts.push({
      geo: new CylinderGeometry(0.042, 0.040, 0.04, 14),
      pos: [wx, 0.88, 0.115],
      rot: [-0.46, 0, 0],
    });

    // Modern armored riding glove (sleek sculpted hand + carbon/pink knuckle guard + thumb)
    trimParts.push({
      geo: new BoxGeometry(0.090, 0.098, 0.062),
      pos: [wx, 0.825, 0.145],
      rot: [-0.40, -side * 0.15, side * 0.08],
    });
    // Pink knuckle shell guard
    jacketParts.push({
      geo: new BoxGeometry(0.084, 0.028, 0.024),
      pos: [wx, 0.842, 0.172],
      rot: [-0.40, -side * 0.15, side * 0.08],
    });
    // Curled fingers silhouette
    trimParts.push({
      geo: new CapsuleGeometry(0.028, 0.056, 6, 12),
      pos: [wx, 0.775, 0.168],
      rot: [0.0, 0, Math.PI * 0.5],
    });
    // Sculpted thumb
    trimParts.push({
      geo: new CapsuleGeometry(0.018, 0.042, 6, 10),
      pos: [wx - side * 0.050, 0.818, 0.165],
      rot: [0.35, 0, side * 0.42],
    });
  }

  // --- Modern Slim-Tapered Tech-Biker Moto Pants ---
  // Smooth anatomical pelvis/hip bridge connecting waist to both thighs
  pantsParts.push({
    geo: buildLoftGeo([
      { y: 0.78, rx: 0.175, rz: 0.120, z: -0.008 },
      { y: 0.86, rx: 0.194, rz: 0.138, z: -0.006, backPush: 0.028 }, // subtle natural glute shape
      { y: 0.96, rx: 0.188, rz: 0.132, z: -0.004 },
    ], 24),
  });

  for (const side of [-1, 1]) {
    const hipX = side * 0.106;
    const kneeX = side * 0.132;
    const ankleX = side * 0.148;

    // Athletic tapered thigh -> knee -> calf -> slim ankle
    pantsParts.push({
      geo: buildLoftGeo([
        { x: ankleX, y: 0.25, z: -0.014, rx: 0.060, rz: 0.066 },
        { x: (kneeX + ankleX) * 0.5, y: 0.38, z: -0.024, rx: 0.078, rz: 0.086, backPush: 0.016 }, // calf peak
        { x: kneeX, y: 0.51, z: 0.010, rx: 0.076, rz: 0.080 }, // knee
        { x: (hipX + kneeX) * 0.5, y: 0.68, z: 0.014, rx: 0.104, rz: 0.112, frontPush: 0.018 }, // quad sweep
        { x: hipX, y: 0.84, z: -0.004, rx: 0.108, rz: 0.116 },
      ], 20),
    });

    // Ribbed stretch moto knee panel
    trimParts.push({
      geo: new SphereGeometry(1, 12, 10),
      pos: [kneeX, 0.515, 0.066],
      scale: [0.060, 0.066, 0.036],
    });
    for (let r = -1; r <= 1; r++) {
      jacketParts.push({
        geo: new BoxGeometry(0.086, 0.009, 0.018),
        pos: [kneeX, 0.515 + r * 0.022, 0.094],
      });
    }

    // Modern zippered thigh cargo pocket + pink seam stripe
    trimParts.push({
      geo: new BoxGeometry(0.030, 0.14, 0.096),
      pos: [hipX + side * 0.102, 0.67, 0.01],
      rot: [0, 0, side * 0.08],
    });
    jacketParts.push({
      geo: new BoxGeometry(0.014, 0.50, 0.022),
      pos: [kneeX + side * 0.092, 0.54, 0.002],
      rot: [0, 0, side * 0.05],
    });

    // --- Modern Sleek High-Top Moto Riding Boots (flush at y = 0.00!) ---
    const bx = ankleX + side * 0.008;
    const footYaw = -side * 0.14;

    // Curved sculpted sneaker-boot lug sole (bottom strictly at y = 0.00)
    bootParts.push({
      geo: new BoxGeometry(0.128, 0.052, 0.275),
      pos: [bx, 0.026, 0.044],
      rot: [0, footYaw, 0],
    });
    // Neon-pink heel accent tab on sole edge
    neonParts.push({
      geo: new BoxGeometry(0.132, 0.014, 0.065),
      pos: [bx, 0.038, -0.064],
      rot: [0, footYaw, 0],
    });
    // Sculpted upper toe box & vamp
    bootParts.push({
      geo: new SphereGeometry(1, 14, 12),
      pos: [bx - side * 0.010, 0.080, 0.122],
      scale: [0.066, 0.052, 0.096],
      rot: [0, footYaw, 0],
    });
    // Midfoot & heel counter body
    bootParts.push({
      geo: new BoxGeometry(0.118, 0.096, 0.190),
      pos: [bx, 0.096, 0.020],
      rot: [0, footYaw, 0],
    });
    // Sleek high-top ankle collar shaft
    bootParts.push({
      geo: buildLoftGeo([
        { x: bx, y: 0.11, z: -0.018, rx: 0.068, rz: 0.080 },
        { x: bx, y: 0.22, z: -0.016, rx: 0.070, rz: 0.078 },
        { x: bx, y: 0.29, z: -0.014, rx: 0.074, rz: 0.080 },
      ], 18),
    });
    // Modern pink ankle strap & chrome buckle clasp
    jacketParts.push({
      geo: new TorusGeometry(0.075, 0.012, 8, 20),
      pos: [bx, 0.235, -0.014],
      rot: [Math.PI * 0.5, 0, 0],
    });
    chromeParts.push({
      geo: new BoxGeometry(0.026, 0.026, 0.020),
      pos: [bx + side * 0.076, 0.235, 0.008],
      rot: [0, footYaw, 0],
    });
  }

  // =========================================================================
  // 2. UNIFY EACH MATERIAL GROUP WITH MADE3D'S NATIVE mergeObjectMeshes()
  // =========================================================================
  const unifiedMeshes = [
    buildUnifiedMesh('Cuerpo Piel', skinParts, matSkinPink),
    buildUnifiedMesh('Camiseta Técnica', shirtParts, matCompression),
    buildUnifiedMesh('Chaqueta Moto Rosa', jacketParts, matJacketPink),
    buildUnifiedMesh('Guantes y Paneles', trimParts, matJacketTrim),
    buildUnifiedMesh('Franjas Racing', stripeParts, matRacingStripe),
    buildUnifiedMesh('Pantalón Moto', pantsParts, matPantsTech),
    buildUnifiedMesh('Botas Moto', bootParts, matBoots),
    buildUnifiedMesh('Herrajes Cromo', chromeParts, matChrome),
    buildUnifiedMesh('Detalles Neón', neonParts, matNeonPink),
  ];

  for (const m of unifiedMeshes) root.add(m);

  // =========================================================================
  // 3. REAL 19-BONE HUMANOID FK SKELETON + RIGID FLOATING CUBE HEAD (50° Y)
  // =========================================================================
  const bones = [];
  const regBone = (b) => { bones.push(b); return b; };

  const hips = regBone(makeBone('Hips', root, [0, 0.92, 0], 0.12));
  const spine = regBone(makeBone('Spine', hips, [0, 0.14, 0], 0.16));
  const chest = regBone(makeBone('Chest', spine, [0, 0.19, 0], 0.20));
  const neck = regBone(makeBone('Neck', chest, [0, 0.23, 0], 0.12));
  // Head bone starts rotated exactly 50 degrees around the Y axis!
  const headBone = makeBone('Head', neck, [0, 0.40, 0.02], 0.24);
  headBone.rotation.set(0, MADE_HEAD_YAW_RAD, 0);
  regBone(headBone);

  for (const side of [-1, 1]) {
    const s = side < 0 ? 'L' : 'R';
    const shoulder = regBone(makeBone('Shoulder.' + s, chest, [side * 0.10, 0.17, 0], 0.14));
    const upperArm = regBone(makeBone('UpperArm.' + s, shoulder, [side * 0.158, -0.02, -0.006], 0.27));
    const forearm = regBone(makeBone('Forearm.' + s, upperArm, [side * 0.054, -0.28, -0.009], 0.24));
    regBone(makeBone('Hand.' + s, forearm, [-side * 0.014, -0.24, 0.13], 0.12));
  }

  for (const side of [-1, 1]) {
    const s = side < 0 ? 'L' : 'R';
    const thigh = regBone(makeBone('Thigh.' + s, hips, [side * 0.106, -0.08, -0.004], 0.34));
    const shin = regBone(makeBone('Shin.' + s, thigh, [side * 0.026, -0.33, 0.014], 0.30));
    regBone(makeBone('Foot.' + s, shin, [side * 0.016, -0.39, -0.018], 0.18));
  }

  root.updateWorldMatrix(true, true);

  // Bind all unified body/outfit meshes to the FK body bones (excluding Head so the collar never pulls upward!)
  const bodySkinBones = bones.filter((b) => b !== headBone);
  const bindRes = bindMeshesToSkeleton(unifiedMeshes, bodySkinBones, {
    scene,
    weightOptions: { falloff: 1.0 },
  });

  // --- Floating black cube head with actual Made3D logo (rigid child of Head FK bone!) ---
  const headGroup = new Object3D();
  headGroup.name = 'Cabeza Cubo Made3D';
  headGroup.position.set(0, 0, 0);
  headBone.add(headGroup);

  const cubeSize = 0.44;
  const headCube = new Mesh(new BoxGeometry(cubeSize, cubeSize, cubeSize), matCubeLogo);
  headCube.name = 'Cubo Logo Made3D';
  headCube.castShadow = true;
  headCube.receiveShadow = true;
  headGroup.add(headCube);

  // Sleek dark metallic chamfer corner frame brackets around the cube
  const cornerGeo = new BoxGeometry(0.056, 0.056, 0.056);
  const half = cubeSize * 0.5;
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const corner = new Mesh(cornerGeo, matCubeFrame);
        corner.name = 'Esquina Cubo';
        corner.position.set(sx * (half - 0.010), sy * (half - 0.010), sz * (half - 0.010));
        corner.castShadow = true;
        headGroup.add(corner);
      }
    }
  }

  // Subtle glowing pink frame under the floating cube
  const cubeRim = new Mesh(new TorusGeometry(0.228, 0.010, 10, 4), matNeonPink);
  cubeRim.name = 'Borde Neón Cabeza';
  cubeRim.position.set(0, -half - 0.012, 0);
  cubeRim.rotation.set(Math.PI * 0.5, 0, Math.PI * 0.25);
  cubeRim.castShadow = false;
  headGroup.add(cubeRim);

  // Floating neon-pink levitation energy ring mounted cleanly on Neck bone inside the air gap
  const neckRing = new Mesh(new TorusGeometry(0.125, 0.012, 12, 28), matNeonPink);
  neckRing.name = 'Anillo Flotante Cuello';
  neckRing.position.set(0, 0.115, 0.0);
  neckRing.rotation.set(Math.PI * 0.5, 0, 0);
  neckRing.castShadow = false;
  neck.add(neckRing);

  // =========================================================================
  // 4. GROUNDED STUDIO PEDESTAL + NEON RIM + PINK ACCENT LIGHT
  // =========================================================================
  const pedestal = new Mesh(new CylinderGeometry(0.72, 0.78, 0.06, 36), matPedestal);
  pedestal.name = 'Base Exhibición';
  pedestal.position.set(0, -0.03, 0);
  pedestal.castShadow = false;
  pedestal.receiveShadow = true;
  scene.add(pedestal);
  userObjects.push(pedestal);

  const pedestalRim = new Mesh(new TorusGeometry(0.73, 0.013, 10, 48), matNeonPink);
  pedestalRim.name = 'Aro Neón Base';
  pedestalRim.position.set(0, 0.002, 0);
  pedestalRim.rotation.set(Math.PI * 0.5, 0, 0);
  pedestalRim.castShadow = false;
  scene.add(pedestalRim);
  userObjects.push(pedestalRim);

  const pinkAccent = new PointLight(0xf472b6, 5.8, 9.5, 2);
  pinkAccent.name = 'Luz Rosa Biker';
  pinkAccent.position.set(1.85, 2.25, -1.55);
  scene.add(pinkAccent);
  userObjects.push(pinkAccent);

  // =========================================================================
  // 5. SUBTLE LEVITATION IDLE CLIP AROUND 50° Y ON THE HEAD FK BONE
  // =========================================================================
  const idleClip = new AnimationClip('Made Idle', 3.6);
  headBone.position.set(0, 0.40, 0.02);
  headBone.rotation.set(0, MADE_HEAD_YAW_RAD, 0);
  idleClip.setObjectKeyframe(headBone, 0.0, ['position', 'rotation']);
  neckRing.position.set(0, 0.115, 0.0);
  idleClip.setObjectKeyframe(neckRing, 0.0, ['position']);

  headBone.position.set(0, 0.455, 0.02);
  headBone.rotation.set(0.03, MADE_HEAD_YAW_RAD + 0.10, 0.02);
  idleClip.setObjectKeyframe(headBone, 1.8, ['position', 'rotation']);
  neckRing.position.set(0, 0.135, 0.0);
  idleClip.setObjectKeyframe(neckRing, 1.8, ['position']);

  headBone.position.set(0, 0.40, 0.02);
  headBone.rotation.set(0, MADE_HEAD_YAW_RAD, 0);
  idleClip.setObjectKeyframe(headBone, 3.6, ['position', 'rotation']);
  neckRing.position.set(0, 0.115, 0.0);
  idleClip.setObjectKeyframe(neckRing, 3.6, ['position']);

  return {
    clip: idleClip,
    owner: root,
    skeletonBound: Boolean(bindRes?.ok),
    boneCount: bones.length,
    lighting: {
      fogColorHex: '#110d17',
      fogEnabled: true,
      fogFar: 36,
      neutralMode: false,
      orbitLight: false,
      ambientLight: { intensity: 0.44 },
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
