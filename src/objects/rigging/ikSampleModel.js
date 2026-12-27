import { Geometry } from '../../geometry/Geometry.js';
import { StandardMaterial } from '../../materials/BuiltinMaterials.js';
import { Vec3 } from '../../math/Vec3.js';
import { Bone } from '../Bone.js';
import { Skeleton } from '../Skeleton.js';
import { SkinnedMesh } from '../SkinnedMesh.js';
import { IK_CHAIN_DEFS, IK_TEMPLATE_JOINTS, createTwoBoneChainData } from './ikSolver.js';

const JOINT_POSITIONS = Object.freeze({
  pelvis: [0, 0.96, 0],
  spine: [0, 1.15, 0],
  chest: [0, 1.38, 0],
  head: [0, 1.62, 0],

  shoulder_L: [-0.24, 1.44, 0],
  elbow_L: [-0.50, 1.24, -0.05],
  wrist_L: [-0.74, 1.04, 0.03],

  shoulder_R: [0.24, 1.44, 0],
  elbow_R: [0.50, 1.24, -0.05],
  wrist_R: [0.74, 1.04, 0.03],

  hip_L: [-0.14, 0.90, 0],
  knee_L: [-0.15, 0.50, 0.06],
  foot_L: [-0.15, 0.09, 0.0],

  hip_R: [0.14, 0.90, 0],
  knee_R: [0.15, 0.50, 0.06],
  foot_R: [0.15, 0.09, 0.0],
});

const JOINT_PARENT = Object.freeze({
  pelvis: null,
  spine: 'pelvis',
  chest: 'spine',
  head: 'chest',
  shoulder_L: 'chest',
  elbow_L: 'shoulder_L',
  wrist_L: 'elbow_L',
  shoulder_R: 'chest',
  elbow_R: 'shoulder_R',
  wrist_R: 'elbow_R',
  hip_L: 'pelvis',
  knee_L: 'hip_L',
  foot_L: 'knee_L',
  hip_R: 'pelvis',
  knee_R: 'hip_R',
  foot_R: 'knee_R',
});

function smoothstep01(t) {
  const c = t < 0 ? 0 : t > 1 ? 1 : t;
  return c * c * (3 - 2 * c);
}

function hexToRgb01(hex) {
  if (typeof hex === 'string') {
    const clean = hex.replace('#', '');
    const n = parseInt(clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean, 16);
    if (Number.isFinite(n)) {
      return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
    }
  }
  const n = Number.isFinite(hex) ? hex : 0x38bdf8;
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function makePalette(accentHex) {
  const accent = hexToRgb01(accentHex);
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  return {
    armor: [0.81, 0.85, 0.90],       // satin light studio slate (reads shadows beautifully)
    armorShade: [0.60, 0.66, 0.74],  // secondary armor panel tone
    joint: [0.16, 0.19, 0.24],       // matte dark graphite inner joints/undersuit
    jointMid: [0.25, 0.29, 0.36],    // subtle mechanical collar ring
    accent,                          // bright caller accent (default #38bdf8 cyan)
    accentSoft: mix(accent, [0.84, 0.88, 0.93], 0.35),
    visor: [0.06, 0.08, 0.12],       // dark recessed visor face
    sole: [0.13, 0.15, 0.19],        // dark rubber boot sole
  };
}

function makeMeshBuilder() {
  const pos = [];
  const nor = [];
  const uv = [];
  const col = [];
  const si = [];
  const sw = [];
  const idx = [];

  const pushVert = (x, y, z, nx, ny, nz, u, v, rgb, b0, w0, b1, w1) => {
    const nl = Math.hypot(nx, ny, nz) || 1;
    const sum = (w0 || 0) + (w1 || 0);
    const nw0 = sum > 1e-6 ? w0 / sum : 1;
    const nw1 = sum > 1e-6 ? w1 / sum : 0;
    const vertIdx = pos.length / 3;
    pos.push(x, y, z);
    nor.push(nx / nl, ny / nl, nz / nl);
    uv.push(u, v);
    col.push(rgb[0], rgb[1], rgb[2]);
    si.push(b0 | 0, b1 | 0, 0, 0);
    sw.push(nw0, nw1, 0, 0);
    return vertIdx;
  };

  const addGridTriangles = (grid) => {
    const rows = grid.length;
    for (let iy = 0; iy < rows - 1; iy++) {
      const r0 = grid[iy];
      const r1 = grid[iy + 1];
      const cols = r0.length;
      for (let ix = 0; ix < cols - 1; ix++) {
        const a = r0[ix];
        const b = r0[ix + 1];
        const c = r1[ix + 1];
        const d = r1[ix];
        idx.push(a, b, c, a, c, d);
      }
    }
  };

  /**
   * Genera un tubo/cápsula suavizado entre `a` y `b` con radio perfilable y color por vértice.
   */
  const addProfileLimb = (a, b, rFn, radialSegs, lenSegs, getWeight, getColor) => {
    const ax = a[0], ay = a[1], az = a[2];
    const dx = b[0] - ax;
    const dy = b[1] - ay;
    const dz = b[2] - az;
    const len = Math.hypot(dx, dy, dz) || 1;
    const tx = dx / len, ty = dy / len, tz = dz / len;

    let ux = 0, uy = 0, uz = 1;
    if (Math.abs(tz) > 0.9) {
      ux = 1; uy = 0; uz = 0;
    }
    let rx = uy * tz - uz * ty;
    let ry = uz * tx - ux * tz;
    let rz = ux * ty - uy * tx;
    const rl = Math.hypot(rx, ry, rz) || 1;
    rx /= rl; ry /= rl; rz /= rl;
    const bx = ty * rz - tz * ry;
    const by = tz * rx - tx * rz;
    const bz = tx * ry - ty * rx;

    const rA = rFn(0);
    const rB = rFn(1);
    const grid = [];
    const capSteps = 4;

    // Tapa inicial hemisférica
    for (let ci = 0; ci < capSteps; ci++) {
      const ang = (ci / capSteps) * (Math.PI * 0.5);
      const rad = Math.sin(ang) * rA;
      const axial = -Math.cos(ang) * rA;
      const sinC = Math.sin(ang);
      const cosC = Math.cos(ang);
      const [b0, w0, b1, w1] = getWeight(0);
      const row = [];
      for (let ix = 0; ix <= radialSegs; ix++) {
        const u = ix / radialSegs;
        const theta = u * Math.PI * 2;
        const cT = Math.cos(theta);
        const sT = Math.sin(theta);
        const nxDir = rx * cT + bx * sT;
        const nyDir = ry * cT + by * sT;
        const nzDir = rz * cT + bz * sT;
        const px = ax + tx * axial + nxDir * rad;
        const py = ay + ty * axial + nyDir * rad;
        const pz = az + tz * axial + nzDir * rad;
        const nx = nxDir * sinC - tx * cosC;
        const ny = nyDir * sinC - ty * cosC;
        const nz = nzDir * sinC - tz * cosC;
        row.push(pushVert(px, py, pz, nx, ny, nz, u, 0, getColor(0, theta), b0, w0, b1, w1));
      }
      grid.push(row);
    }

    // Segmentos del cuerpo con perfilado anatómico
    for (let iy = 0; iy <= lenSegs; iy++) {
      const t = iy / lenSegs;
      const rad = rFn(t);
      const eps = 0.02;
      const slope = (rFn(Math.min(1, t + eps)) - rFn(Math.max(0, t - eps))) / (2 * eps * len);
      const cx = ax + dx * t;
      const cy = ay + dy * t;
      const cz = az + dz * t;
      const [b0, w0, b1, w1] = getWeight(t);
      const row = [];
      for (let ix = 0; ix <= radialSegs; ix++) {
        const u = ix / radialSegs;
        const theta = u * Math.PI * 2;
        const cT = Math.cos(theta);
        const sT = Math.sin(theta);
        const nxDir = rx * cT + bx * sT;
        const nyDir = ry * cT + by * sT;
        const nzDir = rz * cT + bz * sT;
        row.push(
          pushVert(
            cx + nxDir * rad,
            cy + nyDir * rad,
            cz + nzDir * rad,
            nxDir - tx * slope,
            nyDir - ty * slope,
            nzDir - tz * slope,
            u,
            t,
            getColor(t, theta),
            b0,
            w0,
            b1,
            w1
          )
        );
      }
      grid.push(row);
    }

    // Tapa final hemisférica
    for (let ci = 1; ci <= capSteps; ci++) {
      const ang = (ci / capSteps) * (Math.PI * 0.5);
      const rad = Math.cos(ang) * rB;
      const axial = len + Math.sin(ang) * rB;
      const cosC = Math.cos(ang);
      const sinC = Math.sin(ang);
      const [b0, w0, b1, w1] = getWeight(1);
      const row = [];
      for (let ix = 0; ix <= radialSegs; ix++) {
        const u = ix / radialSegs;
        const theta = u * Math.PI * 2;
        const cT = Math.cos(theta);
        const sT = Math.sin(theta);
        const nxDir = rx * cT + bx * sT;
        const nyDir = ry * cT + by * sT;
        const nzDir = rz * cT + bz * sT;
        const px = ax + tx * axial + nxDir * rad;
        const py = ay + ty * axial + nyDir * rad;
        const pz = az + tz * axial + nzDir * rad;
        const nx = nxDir * cosC + tx * sinC;
        const ny = nyDir * cosC + ty * sinC;
        const nz = nzDir * cosC + tz * sinC;
        row.push(pushVert(px, py, pz, nx, ny, nz, u, 1, getColor(1, theta), b0, w0, b1, w1));
      }
      grid.push(row);
    }

    addGridTriangles(grid);
  };

  /**
   * Genera un elipsoide suave (articulaciones, cabeza, manos, pies) orientado a ejes dados.
   */
  const addEllipsoid = (cx, cy, cz, rx, ry, rz, wSeg, hSeg, getWeight, getColor, axX = null, axY = null, axZ = null) => {
    const ex = axX || [1, 0, 0];
    const ey = axY || [0, 1, 0];
    const ez = axZ || [0, 0, 1];
    const grid = [];
    for (let iy = 0; iy <= hSeg; iy++) {
      const v = iy / hSeg;
      const phi = v * Math.PI;
      const sinP = Math.sin(phi);
      const cosP = Math.cos(phi);
      const row = [];
      for (let ix = 0; ix <= wSeg; ix++) {
        const u = ix / wSeg;
        const theta = u * Math.PI * 2;
        const lx = -Math.cos(theta) * sinP;
        const ly = cosP;
        const lz = Math.sin(theta) * sinP;
        const sx = lx * rx;
        const sy = ly * ry;
        const sz = lz * rz;
        const px = cx + ex[0] * sx + ey[0] * sy + ez[0] * sz;
        const py = cy + ex[1] * sx + ey[1] * sy + ez[1] * sz;
        const pz = cz + ex[2] * sx + ey[2] * sy + ez[2] * sz;
        const nLx = lx / rx;
        const nLy = ly / ry;
        const nLz = lz / rz;
        const nx = ex[0] * nLx + ey[0] * nLy + ez[0] * nLz;
        const ny = ex[1] * nLx + ey[1] * nLy + ez[1] * nLz;
        const nz = ex[2] * nLx + ey[2] * nLy + ez[2] * nLz;
        const [b0, w0, b1, w1] = getWeight(v, ly, lz);
        row.push(pushVert(px, py, pz, nx, ny, nz, u, 1 - v, getColor(lx, ly, lz, v), b0, w0, b1, w1));
      }
      grid.push(row);
    }
    for (let iy = 0; iy < hSeg; iy++) {
      for (let ix = 0; ix < wSeg; ix++) {
        const a = grid[iy][ix + 1];
        const b = grid[iy][ix];
        const c = grid[iy + 1][ix];
        const d = grid[iy + 1][ix + 1];
        if (iy !== 0) idx.push(a, b, d);
        if (iy !== hSeg - 1) idx.push(b, c, d);
      }
    }
  };

  /**
   * Genera una bota estilizada de suela plana apoyada exactamente en `yMin = 0`.
   */
  const addFlatBoot = (cx, ankleY, cz, halfW, bootLen, height, wSeg, hSeg, getWeight, getColor) => {
    const grid = [];
    for (let iy = 0; iy <= hSeg; iy++) {
      const v = iy / hSeg;
      const phi = v * Math.PI;
      const sinP = Math.sin(phi);
      const cosP = Math.cos(phi);
      const row = [];
      for (let ix = 0; ix <= wSeg; ix++) {
        const u = ix / wSeg;
        const theta = u * Math.PI * 2;
        const lx = -Math.cos(theta) * sinP;
        const ly = cosP;
        const lz = Math.sin(theta) * sinP;

        // Ancho ligeramente mayor en puntera y talón firme
        const toeBias = lz > 0 ? 1 + lz * 0.14 : 0.9;
        const px = cx + lx * halfW * toeBias;
        const pz = cz + lz * bootLen;
        // Aplanar la suela inferior exactamente en y = 0
        let rawY = ly * (height * 0.52) + height * 0.48;
        if (rawY < 0.022) rawY = Math.max(0, rawY * 0.25);
        // Alzar ligeramente la caña en el talón/tobillo
        if (lz < 0.15 && ly > 0.25) {
          rawY += Math.min(0.032, (ankleY - height * 0.65) * 0.35 * (1 - Math.max(0, lz + 0.15)));
        }
        const py = Math.max(0, rawY);

        const nLx = lx / halfW;
        const nLy = rawY <= 0.015 ? -1.4 : ly / (height * 0.5);
        const nLz = lz / bootLen;
        const [b0, w0, b1, w1] = getWeight(v, ly, lz);
        row.push(pushVert(px, py, pz, nLx, nLy, nLz, u, 1 - v, getColor(lx, py, lz), b0, w0, b1, w1));
      }
      grid.push(row);
    }
    for (let iy = 0; iy < hSeg; iy++) {
      for (let ix = 0; ix < wSeg; ix++) {
        const a = grid[iy][ix + 1];
        const b = grid[iy][ix];
        const c = grid[iy + 1][ix];
        const d = grid[iy + 1][ix + 1];
        if (iy !== 0) idx.push(a, b, d);
        if (iy !== hSeg - 1) idx.push(b, c, d);
      }
    }
  };

  /**
   * Genera el torso y cuello anatómicos por perfiles elípticos a lo largo del eje Y.
   */
  const addTorsoProfile = (rings, radialSegs, getWeight, getColor) => {
    const grid = [];
    for (let iy = 0; iy < rings.length; iy++) {
      const [y, rx, rz, zOff = 0] = rings[iy];
      const v = iy / (rings.length - 1);
      const prev = rings[Math.max(0, iy - 1)];
      const next = rings[Math.min(rings.length - 1, iy + 1)];
      const dy = Math.max(1e-4, next[0] - prev[0]);
      const drx = next[1] - prev[1];
      const drz = next[2] - prev[2];
      const slopeAvg = (drx + drz) * 0.5 / dy;
      const [b0, w0, b1, w1] = getWeight(y);

      const row = [];
      for (let ix = 0; ix <= radialSegs; ix++) {
        const u = ix / radialSegs;
        const theta = u * Math.PI * 2;
        const cT = Math.cos(theta);
        const sT = Math.sin(theta);
        // Sutil relieve pectoral/dorsal en la parte superior del pecho
        const chestCurve = y >= 1.24 && y <= 1.46 && sT > 0 ? 1 + 0.08 * Math.sin(((y - 1.24) / 0.22) * Math.PI) * sT : 1;
        // Sutil plano abdominal frontal
        const sq = y >= 0.90 && y <= 1.45 ? 1 + 0.04 * Math.cos(theta * 4) : 1;
        const px = cT * rx * sq;
        const pz = zOff + sT * rz * chestCurve * sq;
        let nx = rx > 1e-4 ? cT / rx : cT;
        let nz = rz > 1e-4 ? sT / rz : sT;
        let ny = -slopeAvg;
        if (iy === 0) {
          nx *= 0.25; nz *= 0.25; ny = -1;
        } else if (iy === rings.length - 1) {
          nx *= 0.25; nz *= 0.25; ny = 1;
        }
        row.push(pushVert(px, y, pz, nx, ny, nz, u, v, getColor(y, cT, sT), b0, w0, b1, w1));
      }
      grid.push(row);
    }
    for (let iy = 0; iy < grid.length - 1; iy++) {
      const r0 = grid[iy];
      const r1 = grid[iy + 1];
      for (let ix = 0; ix < radialSegs; ix++) {
        const a = r0[ix];
        const b = r0[ix + 1];
        const c = r1[ix + 1];
        const d = r1[ix];
        idx.push(a, d, c, a, c, b);
      }
    }
  };

  /**
   * Genera una cabeza de maniquí de estudio esculpida (mandíbula definida, arco superciliar y sienes suaves).
   */
  const addSculptedHead = (cx, cy, cz, rx, ry, rz, wSeg, hSeg, getWeight, getColor) => {
    const grid = [];
    for (let iy = 0; iy <= hSeg; iy++) {
      const v = iy / hSeg;
      const phi = v * Math.PI;
      const sinP = Math.sin(phi);
      const cosP = Math.cos(phi);
      const row = [];
      for (let ix = 0; ix <= wSeg; ix++) {
        const u = ix / wSeg;
        const theta = u * Math.PI * 2;
        const lx = -Math.cos(theta) * sinP;
        const ly = cosP;
        const lz = Math.sin(theta) * sinP;

        // Afinar la mandíbula y proyectar ligeramente el mentón y el arco de la frente
        const jawTaper = ly < 0 ? 1 + ly * 0.28 : 1 - Math.max(0, ly - 0.5) * 0.06;
        const templeFlat = Math.abs(lx) > 0.72 && ly > -0.25 && ly < 0.45 ? 0.94 : 1;
        const chinPush = ly < -0.35 && lz > 0.25 ? (0.016 * (-ly - 0.35) * lz) : 0;
        const browPush = ly > 0.14 && ly < 0.46 && lz > 0.4 ? (0.010 * Math.sin(((ly - 0.14) / 0.32) * Math.PI) * lz) : 0;
        const occiput = ly > 0.05 && lz < -0.3 ? (-0.014 * Math.sin(Math.min(1, ly * 1.3) * Math.PI) * (-lz)) : 0;

        const px = cx + lx * rx * jawTaper * templeFlat;
        const py = cy + ly * ry;
        const pz = cz + lz * rz + chinPush + browPush + occiput;
        const nLx = lx / (rx * Math.max(0.5, jawTaper));
        const nLy = ly / ry;
        const nLz = lz / rz;
        const [b0, w0, b1, w1] = getWeight(v, ly, lz);
        row.push(pushVert(px, py, pz, nLx, nLy, nLz, u, 1 - v, getColor(lx, ly, lz, v), b0, w0, b1, w1));
      }
      grid.push(row);
    }
    for (let iy = 0; iy < hSeg; iy++) {
      for (let ix = 0; ix < wSeg; ix++) {
        const a = grid[iy][ix + 1];
        const b = grid[iy][ix];
        const c = grid[iy + 1][ix];
        const d = grid[iy + 1][ix + 1];
        if (iy !== 0) idx.push(a, b, d);
        if (iy !== hSeg - 1) idx.push(b, c, d);
      }
    }
  };

  return {
    addProfileLimb,
    addEllipsoid,
    addSculptedHead,
    addFlatBoot,
    addTorsoProfile,
    toGeometry() {
      const geo = new Geometry();
      geo.setAttribute('position', new Float32Array(pos), 3);
      geo.setAttribute('normal', new Float32Array(nor), 3);
      geo.setAttribute('uv', new Float32Array(uv), 2);
      geo.setAttribute('color', new Float32Array(col), 3);
      geo.setAttribute('skinIndex', new Float32Array(si), 4);
      geo.setAttribute('skinWeight', new Float32Array(sw), 4);
      geo.setIndex(idx);
      geo.computeBoundingBox();
      return geo;
    },
  };
}

function buildBasisAlong(a, b) {
  const dir = new Vec3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  if (dir.lengthSq() < 1e-8) dir.set(0, -1, 0);
  else dir.normalize();
  const upRef = Math.abs(dir.y) < 0.9 ? new Vec3(0, 1, 0) : new Vec3(0, 0, 1);
  const right = new Vec3().crossVectors(upRef, dir).normalize();
  const up = new Vec3().crossVectors(right, dir).normalize();
  return {
    ex: [right.x, right.y, right.z],
    ey: [dir.x, dir.y, dir.z],
    ez: [up.x, up.y, up.z],
  };
}

/**
 * Construye un maniquí humanoide articulado estilo estudio Blender con rig IK anatómico
 * de 16 huesos (4 cadenas IK de 2 huesos para brazos y piernas + pelvis, espalda, pecho y cabeza).
 */
export function createSampleIkModel({ color = 0x38bdf8, shininess = 48, position = null } = {}) {
  const pal = makePalette(color);
  const boneIndexById = new Map();
  const bones = [];
  const boneById = new Map();

  for (let i = 0; i < IK_TEMPLATE_JOINTS.length; i++) {
    const def = IK_TEMPLATE_JOINTS[i];
    const b = new Bone();
    b.name = def.name;
    b.length = 0;
    b.userData = {
      rigType: 'ik',
      ikId: def.id,
      ikRole: def.role,
      ikColor: def.color,
      ...(def.side ? { ikSide: def.side } : {}),
      ...(def.chainId ? { ikChainId: def.chainId } : {}),
    };
    boneIndexById.set(def.id, i);
    boneById.set(def.id, b);
    bones.push(b);
  }

  for (const def of IK_TEMPLATE_JOINTS) {
    const b = boneById.get(def.id);
    const wp = JOINT_POSITIONS[def.id];
    const pId = JOINT_PARENT[def.id];
    if (pId) {
      const parentBone = boneById.get(pId);
      const pWp = JOINT_POSITIONS[pId];
      b.position.set(wp[0] - pWp[0], wp[1] - pWp[1], wp[2] - pWp[2]);
      parentBone.add(b);
    } else {
      b.position.set(wp[0], wp[1], wp[2]);
    }
  }

  const idxOf = (id) => boneIndexById.get(id) ?? 0;
  const iPelvis = idxOf('pelvis');
  const iSpine = idxOf('spine');
  const iChest = idxOf('chest');
  const iHead = idxOf('head');

  const mb = makeMeshBuilder();

  // 1. Torso articulado (pelvis armor, cintura grafito, caja torácica, collarín y cuello segmentado)
  const torsoRings = [
    [0.82, 0.001, 0.001, 0],
    [0.85, 0.145, 0.105, 0],
    [0.91, 0.184, 0.128, 0.002],
    [0.98, 0.180, 0.124, 0.004], // cintura baja / cinturón
    [1.04, 0.148, 0.102, 0.002], // núcleo abdominal oscuro
    [1.12, 0.146, 0.100, 0.0],
    [1.21, 0.178, 0.118, 0.006], // inicio costillas
    [1.31, 0.218, 0.136, 0.012], // pectoral
    [1.42, 0.236, 0.138, 0.006], // trapecios/hombros
    [1.49, 0.210, 0.120, 0.0],
    [1.54, 0.112, 0.092, 0.002], // collarín
    [1.57, 0.068, 0.068, 0.004], // cuello oscuro
    [1.65, 0.064, 0.064, 0.008],
    [1.67, 0.001, 0.001, 0.008],
  ];
  mb.addTorsoProfile(
    torsoRings,
    24,
    (y) => {
      if (y <= 1.00) return [iPelvis, 1, iSpine, 0];
      if (y <= 1.20) {
        const t = smoothstep01((y - 1.00) / 0.20);
        return [iPelvis, 1 - t, iSpine, t];
      }
      if (y <= 1.42) {
        const t = smoothstep01((y - 1.20) / 0.22);
        return [iSpine, 1 - t, iChest, t];
      }
      if (y <= 1.54) return [iChest, 1, iHead, 0];
      const tHead = smoothstep01((y - 1.54) / 0.12);
      return [iChest, 1 - tHead, iHead, tHead];
    },
    (y, cT, sT) => {
      // Cuello oscuro con anillo superior
      if (y >= 1.545) return y > 1.60 && y < 1.62 ? pal.jointMid : pal.joint;
      // Collarín de acento alrededor de la base del cuello
      if (y >= 1.485 && y < 1.545 && sT > 0.15) return pal.accent;
      // Cinturón y hebilla frontal
      if (y >= 0.96 && y <= 1.005) {
        return sT > 0.72 && Math.abs(cT) < 0.36 ? pal.accent : pal.joint;
      }
      // Núcleo abdominal mecánico (permite ver bien el giro de espalda)
      if (y > 1.005 && y < 1.185) {
        return Math.abs(cT) < 0.32 && sT > 0.4 ? pal.jointMid : pal.joint;
      }
      // Emblema / franja central en el pecho
      if (y >= 1.28 && y <= 1.40 && sT > 0.74 && Math.abs(cT) < 0.28) {
        return y >= 1.33 && y <= 1.375 ? pal.accent : pal.joint;
      }
      // Placa dorsal oscura
      if (y >= 1.22 && y <= 1.44 && sT < -0.68 && Math.abs(cT) < 0.42) {
        return Math.abs(cT) < 0.12 ? pal.accentSoft : pal.armorShade;
      }
      // Sombreado sutil en zonas inferiores de pelvis
      if (y < 0.96) return pal.armorShade;
      return pal.armor;
    }
  );

  // Collarín mecánico asentado entre el pecho y el cuello para disimular el giro de cabeza
  mb.addEllipsoid(
    0,
    1.535,
    0.004,
    0.106,
    0.032,
    0.094,
    20,
    10,
    () => [iChest, 0.78, iHead, 0.22],
    (_lx, ly, lz) => (ly > 0.25 && lz > 0.15 ? pal.accent : pal.joint)
  );

  // 2. Cabeza estilizada esculpida tipo maniquí Blender/sci-fi con visor frontal y audífonos laterales
  mb.addSculptedHead(
    0,
    1.775,
    0.015,
    0.138,
    0.170,
    0.154,
    28,
    20,
    () => [iHead, 1, iChest, 0],
    (lx, ly, lz) => {
      // Visor oscuro frontal con franja de acento en los ojos (indica claramente el frente)
      if (lz > 0.36 && ly > -0.24 && ly < 0.34 && Math.abs(lx) < 0.84) {
        if (ly > 0.03 && ly < 0.13 && Math.abs(lx) < 0.64) return pal.accent;
        if (ly > 0.13 && ly < 0.18 && Math.abs(lx) < 0.56) return pal.accentSoft;
        return pal.visor;
      }
      // Línea guía superior central (cresta de orientación)
      if (ly > 0.36 && Math.abs(lx) < 0.10 && lz > -0.78) {
        return Math.abs(lx) < 0.035 && ly > 0.55 ? pal.accentSoft : pal.armorShade;
      }
      // Mentón/respiradero frontal
      if (ly < -0.52 && lz > 0.22) {
        return Math.abs(lx) < 0.24 && ly > -0.72 ? pal.joint : pal.armorShade;
      }
      // Sienes / paneles laterales sutiles
      if (Math.abs(lx) > 0.72 && ly > -0.22 && ly < 0.38 && lz < 0.25 && lz > -0.45) {
        return pal.armorShade;
      }
      return pal.armor;
    }
  );

  // Discos laterales (orejas mecánicas que marcan claramente el eje X y perfil de cabeza)
  for (const side of [-1, 1]) {
    mb.addEllipsoid(
      side * 0.132,
      1.775,
      0.008,
      0.028,
      0.050,
      0.050,
      16,
      10,
      () => [iHead, 1, iChest, 0],
      (lx, _ly, lz) => (lx * side > 0.58 ? (Math.hypot(_ly, lz) < 0.45 ? pal.joint : pal.accent) : pal.joint)
    );
  }

  // 3. Brazos articulados con hombreras, bolas de articulación grafito y manos con pulgar
  const addArm = (shoulderId, elbowId, wristId, sideSign) => {
    const pS = JOINT_POSITIONS[shoulderId];
    const pE = JOINT_POSITIONS[elbowId];
    const pW = JOINT_POSITIONS[wristId];
    const iS = idxOf(shoulderId);
    const iE = idxOf(elbowId);
    const iW = idxOf(wristId);

    // Esfera del hombro (articulación oscura)
    mb.addEllipsoid(
      pS[0],
      pS[1],
      pS[2],
      0.072,
      0.072,
      0.072,
      14,
      10,
      () => [iS, 0.78, iChest, 0.22],
      () => pal.joint
    );

    // Hombrera curva de acento
    mb.addEllipsoid(
      pS[0] + sideSign * 0.024,
      pS[1] + 0.032,
      pS[2],
      0.086,
      0.056,
      0.082,
      16,
      10,
      () => [iS, 0.85, iChest, 0.15],
      (_lx, ly) => (ly > 0.22 ? pal.accent : pal.armor)
    );

    // Brazo superior (bíceps perfilado)
    mb.addProfileLimb(
      pS,
      pE,
      (t) => 0.068 - 0.014 * t + 0.008 * Math.sin(t * Math.PI),
      16,
      10,
      (t) => {
        if (t < 0.14) {
          const k = smoothstep01(t / 0.14) * 0.28 + 0.72;
          return [iS, k, iChest, 1 - k];
        }
        if (t > 0.78) {
          const k = smoothstep01((t - 0.78) / 0.22) * 0.5;
          return [iS, 1 - k, iE, k];
        }
        return [iS, 1, iE, 0];
      },
      (t) => {
        if (t < 0.16 || t > 0.86) return pal.joint;
        if (t > 0.78 && t <= 0.86) return pal.armorShade;
        return pal.armor;
      }
    );

    // Esfera del codo (articulación oscura)
    mb.addEllipsoid(
      pE[0],
      pE[1],
      pE[2],
      0.054,
      0.054,
      0.054,
      12,
      9,
      () => [iE, 0.55, iS, 0.45],
      () => pal.joint
    );

    // Antebrazo (más ancho cerca del codo y estilizado hacia la muñeca)
    mb.addProfileLimb(
      pE,
      pW,
      (t) => 0.055 - 0.014 * t + 0.007 * Math.sin(t * Math.PI * 0.85),
      16,
      10,
      (t) => {
        if (t < 0.2) {
          const k = smoothstep01(t / 0.2) * 0.5 + 0.5;
          return [iE, k, iS, 1 - k];
        }
        if (t > 0.82) {
          const k = smoothstep01((t - 0.82) / 0.18) * 0.65;
          return [iE, 1 - k, iW, k];
        }
        return [iE, 1, iW, 0];
      },
      (t) => {
        if (t < 0.14 || t > 0.88) return pal.joint;
        if (t >= 0.76 && t <= 0.88) return pal.accent;
        return pal.armor;
      }
    );

    // Mano esculpida (palma plana + 4 dedos curvados + pulgar simétrico)
    const { ex, ey, ez } = buildBasisAlong(pE, pW);
    const palmCenter = [
      pW[0] + ey[0] * 0.056,
      pW[1] + ey[1] * 0.056,
      pW[2] + ey[2] * 0.056,
    ];
    mb.addEllipsoid(
      palmCenter[0],
      palmCenter[1],
      palmCenter[2],
      0.044,
      0.060,
      0.022,
      14,
      10,
      () => [iW, 1, iE, 0],
      (_lx, ly) => (ly < -0.25 ? pal.armor : pal.jointMid),
      ex,
      ey,
      ez
    );
    // 4 dedos estilizados con curvatura natural (ligados a la muñeca, sin huesos extra)
    const fingerSpecs = [
      { lat: -0.028, len: 0.056, r: 0.0105, curl: 0.016 }, // índice
      { lat: -0.009, len: 0.064, r: 0.0108, curl: 0.018 }, // medio
      { lat: 0.010, len: 0.059, r: 0.0102, curl: 0.017 },  // anular
      { lat: 0.028, len: 0.047, r: 0.0092, curl: 0.015 },  // meñique
    ];
    for (const f of fingerSpecs) {
      const fBase = [
        pW[0] + ey[0] * 0.104 + ex[0] * f.lat * sideSign,
        pW[1] + ey[1] * 0.104 + ex[1] * f.lat * sideSign,
        pW[2] + ey[2] * 0.104 + ex[2] * f.lat * sideSign,
      ];
      const fMid = [
        fBase[0] + ey[0] * (f.len * 0.56) + ez[0] * (f.curl * 0.35),
        fBase[1] + ey[1] * (f.len * 0.56) + ez[1] * (f.curl * 0.35),
        fBase[2] + ey[2] * (f.len * 0.56) + ez[2] * (f.curl * 0.35),
      ];
      const fTip = [
        fBase[0] + ey[0] * f.len + ez[0] * f.curl,
        fBase[1] + ey[1] * f.len + ez[1] * f.curl,
        fBase[2] + ey[2] * f.len + ez[2] * f.curl,
      ];
      mb.addProfileLimb(
        fBase,
        fMid,
        (t) => f.r * (1 - 0.10 * t),
        8,
        2,
        () => [iW, 1, iE, 0],
        () => pal.armorShade
      );
      mb.addProfileLimb(
        fMid,
        fTip,
        (t) => f.r * (0.90 - 0.22 * t),
        8,
        2,
        () => [iW, 1, iE, 0],
        (t) => (t > 0.65 ? pal.jointMid : pal.armor)
      );
    }
    // Pulgar articulado estilizado en el borde frontal de la palma
    const thumbBase = [
      pW[0] + ey[0] * 0.036 + ex[0] * 0.036 * -sideSign,
      pW[1] + ey[1] * 0.036 + ex[1] * 0.036 * -sideSign,
      pW[2] + ey[2] * 0.036 + ex[2] * 0.036 * -sideSign,
    ];
    const thumbTip = [
      thumbBase[0] + ey[0] * 0.044 + ex[0] * 0.024 * -sideSign,
      thumbBase[1] + ey[1] * 0.044 + ex[1] * 0.024 * -sideSign,
      thumbBase[2] + ey[2] * 0.044 + ex[2] * 0.024 * -sideSign,
    ];
    mb.addProfileLimb(
      thumbBase,
      thumbTip,
      (t) => 0.0155 - 0.0038 * t,
      8,
      3,
      () => [iW, 1, iE, 0],
      () => pal.armorShade
    );
  };

  addArm('shoulder_L', 'elbow_L', 'wrist_L', -1);
  addArm('shoulder_R', 'elbow_R', 'wrist_R', 1);

  // 4. Piernas articuladas con esferas de cadera/rodilla, rodilleras de acento y botas planas en Y=0
  const addLeg = (hipId, kneeId, footId) => {
    const pH = JOINT_POSITIONS[hipId];
    const pK = JOINT_POSITIONS[kneeId];
    const pF = JOINT_POSITIONS[footId];
    const iH = idxOf(hipId);
    const iK = idxOf(kneeId);
    const iF = idxOf(footId);

    // Esfera de cadera
    mb.addEllipsoid(
      pH[0],
      pH[1],
      pH[2],
      0.086,
      0.082,
      0.086,
      14,
      10,
      () => [iH, 0.72, iPelvis, 0.28],
      () => pal.joint
    );

    // Muslo con curva de cuádriceps
    mb.addProfileLimb(
      pH,
      pK,
      (t) => 0.095 - 0.025 * t + 0.010 * Math.sin(t * Math.PI * 0.9),
      18,
      10,
      (t) => {
        if (t < 0.15) {
          const k = smoothstep01(t / 0.15) * 0.30 + 0.70;
          return [iH, k, iPelvis, 1 - k];
        }
        if (t > 0.78) {
          const k = smoothstep01((t - 0.78) / 0.22) * 0.5;
          return [iH, 1 - k, iK, k];
        }
        return [iH, 1, iK, 0];
      },
      (t) => {
        if (t < 0.16 || t > 0.86) return pal.joint;
        if (t > 0.16 && t < 0.22) return pal.armorShade;
        return pal.armor;
      }
    );

    // Esfera de rodilla oscura
    mb.addEllipsoid(
      pK[0],
      pK[1],
      pK[2],
      0.068,
      0.068,
      0.068,
      14,
      10,
      () => [iK, 0.55, iH, 0.45],
      () => pal.joint
    );

    // Rodillera frontal de acento
    mb.addEllipsoid(
      pK[0],
      pK[1] + 0.008,
      pK[2] + 0.056,
      0.052,
      0.058,
      0.026,
      12,
      8,
      () => [iK, 0.75, iH, 0.25],
      (_lx, ly) => (ly > -0.2 ? pal.accent : pal.jointMid)
    );

    // Pantorrilla con volumen muscular
    mb.addProfileLimb(
      pK,
      pF,
      (t) => 0.069 - 0.020 * t + 0.011 * Math.sin(Math.min(1, t * 1.35) * Math.PI),
      18,
      10,
      (t) => {
        if (t < 0.2) {
          const k = smoothstep01(t / 0.2) * 0.5 + 0.5;
          return [iK, k, iH, 1 - k];
        }
        if (t > 0.84) {
          const k = smoothstep01((t - 0.84) / 0.16) * 0.7;
          return [iK, 1 - k, iF, k];
        }
        return [iK, 1, iF, 0];
      },
      (t) => {
        if (t < 0.14 || t > 0.88) return pal.joint;
        if (t >= 0.78 && t <= 0.88) return pal.armorShade;
        return pal.armor;
      }
    );

    // Tobillo mecánico
    mb.addEllipsoid(
      pF[0],
      pF[1],
      pF[2],
      0.050,
      0.048,
      0.050,
      12,
      8,
      () => [iF, 0.72, iK, 0.28],
      () => pal.joint
    );

    // Bota plana firmemente apoyada en Y = 0 con suela grafito, talonera y franja de acento
    mb.addFlatBoot(
      pF[0],
      pF[1],
      pF[2] + 0.056,
      0.070,
      0.132,
      0.104,
      20,
      12,
      () => [iF, 1, iK, 0],
      (_lx, py, lz) => {
        if (py < 0.026) return pal.sole;
        if (py >= 0.026 && py < 0.044) return pal.accent;
        if (lz < -0.52 && py > 0.044) return pal.jointMid;
        if (lz > 0.56) return pal.armorShade;
        return pal.armor;
      }
    );
  };

  addLeg('hip_L', 'knee_L', 'foot_L');
  addLeg('hip_R', 'knee_R', 'foot_R');

  const geo = mb.toGeometry();
  const mat = new StandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.40,
    metalness: 0.16,
    shininess,
  });
  const skinned = new SkinnedMesh(geo, mat);
  skinned.name = 'Personaje IK';
  skinned.castShadow = true;
  skinned.receiveShadow = true;

  skinned.add(boneById.get('pelvis'));
  if (Array.isArray(position)) {
    skinned.position.set(position[0] || 0, position[1] || 0, position[2] || 0);
  } else if (position && position.x !== undefined) {
    skinned.position.copy(position);
  } else {
    skinned.position.set(0, 0, 0);
  }

  skinned.updateWorldMatrix(true, true);
  skinned.bind(new Skeleton(bones), skinned.matrixWorld.clone());

  const chains = [];
  for (const cDef of IK_CHAIN_DEFS) {
    const upper = boneById.get(cDef.upperId);
    const mid = boneById.get(cDef.midId);
    const end = boneById.get(cDef.endId);
    if (upper && mid && end) {
      chains.push(
        createTwoBoneChainData(cDef.id, upper, mid, end, skinned, {
          defaultPoleZ: cDef.defaultPoleZ,
        })
      );
    }
  }

  const markers = IK_TEMPLATE_JOINTS.map((def) => ({
    id: def.id,
    localPos: JOINT_POSITIONS[def.id].slice(),
  }));

  skinned.userData = {
    ...(skinned.userData || {}),
    ikRig: {
      version: 1,
      mirror: true,
      chains,
      markers,
    },
  };

  return skinned;
}
