import { Geometry } from '../geometry/Geometry.js';
import { Mesh } from '../objects/Mesh.js';
import { StandardMaterial } from '../materials/BuiltinMaterials.js';
import { loadMadeFluid, createMadeFluidSession } from '../libs/made-fluid/made_fluid.js';

/**
 * Resolution presets (grid cells along the longest domain axis).
 * Playback uses pre-baked Surface Nets 3D meshes -> 1 draw call per frame!
 */
export const FLUID_BAKE_PRESETS = {
  draft: { resolution: 32, targetVoxels: 24000, maxParticles: 420, substeps: 2, label: 'Borrador (32)' },
  medium: { resolution: 42, targetVoxels: 58000, maxParticles: 1100, substeps: 2, label: 'Media (42)' },
  high: { resolution: 50, targetVoxels: 92000, maxParticles: 1650, substeps: 3, label: 'Alta (50)' },
};

function clamp(v, min, max) {
  const n = Number(v);
  if (!Number.isFinite(n)) return min;
  return n < min ? min : n > max ? max : n;
}

function computeWorldBox(node) {
  node.updateWorldMatrix(true, false);
  const m = node.matrixWorld.elements;
  const bb = node.geometry?.getBoundingBox?.();
  if (!bb) {
    const cx = m[12], cy = m[13], cz = m[14];
    const sx = Math.max(0.25, Math.hypot(m[0], m[1], m[2]) * 0.5);
    const sy = Math.max(0.25, Math.hypot(m[4], m[5], m[6]) * 0.5);
    const sz = Math.max(0.25, Math.hypot(m[8], m[9], m[10]) * 0.5);
    return {
      minX: cx - sx, minY: cy - sy, minZ: cz - sz,
      maxX: cx + sx, maxY: cy + sy, maxZ: cz + sz,
      cx, cy, cz, hx: sx, hy: sy, hz: sz,
    };
  }
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  const xs = [bb.min.x, bb.max.x];
  const ys = [bb.min.y, bb.max.y];
  const zs = [bb.min.z, bb.max.z];
  for (let ix = 0; ix < 2; ix++) {
    for (let iy = 0; iy < 2; iy++) {
      for (let iz = 0; iz < 2; iz++) {
        const x = xs[ix], y = ys[iy], z = zs[iz];
        const wx = m[0] * x + m[4] * y + m[8] * z + m[12];
        const wy = m[1] * x + m[5] * y + m[9] * z + m[13];
        const wz = m[2] * x + m[6] * y + m[10] * z + m[14];
        if (wx < minX) minX = wx; if (wx > maxX) maxX = wx;
        if (wy < minY) minY = wy; if (wy > maxY) maxY = wy;
        if (wz < minZ) minZ = wz; if (wz > maxZ) maxZ = wz;
      }
    }
  }
  return {
    minX, minY, minZ, maxX, maxY, maxZ,
    cx: (minX + maxX) * 0.5,
    cy: (minY + maxY) * 0.5,
    cz: (minZ + maxZ) * 0.5,
    hx: Math.max(0.1, (maxX - minX) * 0.5),
    hy: Math.max(0.1, (maxY - minY) * 0.5),
    hz: Math.max(0.1, (maxZ - minZ) * 0.5),
  };
}

function transformDirection(m, x, y, z) {
  const ox = m[0] * x + m[4] * y + m[8] * z;
  const oy = m[1] * x + m[5] * y + m[9] * z;
  const oz = m[2] * x + m[6] * y + m[10] * z;
  const len = Math.hypot(ox, oy, oz);
  if (len < 1e-8) return [0, -1, 0];
  return [ox / len, oy / len, oz / len];
}

function resolvePointAgainstBox(px, py, pz, vx, vy, vz, box, radius, friction, bounce, stickiness = 0) {
  const minX = box.minX - radius, maxX = box.maxX + radius;
  const minY = box.minY - radius, maxY = box.maxY + radius;
  const minZ = box.minZ - radius, maxZ = box.maxZ + radius;
  if (px < minX || px > maxX || py < minY || py > maxY || pz < minZ || pz > maxZ) {
    return null;
  }
  const dLeft = px - minX;
  const dRight = maxX - px;
  const dBottom = py - minY;
  const dTop = maxY - py;
  const dBack = pz - minZ;
  const dFront = maxZ - pz;

  let nx = 0, ny = 1, nz = 0, pen = dTop;
  if (dBottom < pen) { pen = dBottom; nx = 0; ny = -1; nz = 0; }
  if (dLeft < pen) { pen = dLeft; nx = -1; ny = 0; nz = 0; }
  if (dRight < pen) { pen = dRight; nx = 1; ny = 0; nz = 0; }
  if (dBack < pen) { pen = dBack; nx = 0; ny = 0; nz = -1; }
  if (dFront < pen) { pen = dFront; nx = 0; ny = 0; nz = 1; }

  const outX = px + nx * pen;
  const outY = py + ny * pen;
  const outZ = pz + nz * pen;
  const vn = vx * nx + vy * ny + vz * nz;
  let rvx = vx, rvy = vy, rvz = vz;
  if (vn < 0) {
    const rest = Math.max(0, bounce * (1 - clamp(stickiness, 0, 1)));
    const jn = -(1 + rest) * vn;
    rvx += jn * nx;
    rvy += jn * ny;
    rvz += jn * nz;
    const tx = rvx - (rvx * nx + rvy * ny + rvz * nz) * nx;
    const ty = rvy - (rvx * nx + rvy * ny + rvz * nz) * ny;
    const tz = rvz - (rvx * nx + rvy * ny + rvz * nz) * nz;
    const drag = clamp(friction * 0.55 + stickiness * 0.4, 0, 0.96);
    rvx -= tx * drag;
    rvy -= ty * drag;
    rvz -= tz * drag;
  }
  return { x: outX, y: outY, z: outZ, vx: rvx, vy: rvy, vz: rvz };
}

function resolvePointAgainstSphere(px, py, pz, vx, vy, vz, sphere, radius, friction, bounce, stickiness = 0) {
  const dx = px - sphere.cx;
  const dy = py - sphere.cy;
  const dz = pz - sphere.cz;
  const rTotal = sphere.r + radius;
  const dSq = dx * dx + dy * dy + dz * dz;
  if (dSq >= rTotal * rTotal) {
    return null;
  }
  const dist = Math.sqrt(dSq);
  let nx = 0, ny = 1, nz = 0;
  if (dist > 1e-6) {
    const inv = 1 / dist;
    nx = dx * inv;
    ny = dy * inv;
    nz = dz * inv;
  }
  const outX = sphere.cx + nx * rTotal;
  const outY = sphere.cy + ny * rTotal;
  const outZ = sphere.cz + nz * rTotal;
  const vn = vx * nx + vy * ny + vz * nz;
  let rvx = vx, rvy = vy, rvz = vz;
  if (vn < 0) {
    const rest = Math.max(0, bounce * (1 - clamp(stickiness, 0, 1)));
    const jn = -(1 + rest) * vn;
    rvx += jn * nx;
    rvy += jn * ny;
    rvz += jn * nz;
    const rvn = rvx * nx + rvy * ny + rvz * nz;
    const tx = rvx - rvn * nx;
    const ty = rvy - rvn * ny;
    const tz = rvz - rvn * nz;
    const drag = clamp(friction * 0.5 + stickiness * 0.4, 0, 0.96);
    rvx -= tx * drag;
    rvy -= ty * drag;
    rvz -= tz * drag;
  }
  return { x: outX, y: outY, z: outZ, vx: rvx, vy: rvy, vz: rvz };
}

function detectSphereCollider(node, box) {
  const geoType = String(node?.geometry?.type || node?.geometry?.constructor?.name || '').toLowerCase();
  if (!geoType.includes('sphere') && !geoType.includes('icosahedron')) return null;
  const minR = Math.min(box.hx, box.hy, box.hz);
  const maxR = Math.max(box.hx, box.hy, box.hz);
  if (minR < 1e-4 || maxR / minR > 1.15) return null;
  return { cx: box.cx, cy: box.cy, cz: box.cz, r: (box.hx + box.hy + box.hz) / 3 };
}

/**
 * Deterministic PRNG so baking the same scene gives consistent results.
 */
function mulberry32(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Collects fluid flows, domain box, colliders, and force fields from a scene.
 */
export function collectFluidBakeSetup(scene, { onlyDomain = null, includeHiddenNodes = null } = {}) {
  const flows = [];
  const outflows = [];
  const guides = [];
  const domains = [];
  const colliders = [];
  const fields = [];
  const sourceMeshes = [];

  if (!scene) return { flows, outflows, guides, domains, colliders, fields, domainBox: null, domainCfg: null, owner: null, sourceMeshes };

  scene.traverse((node) => {
    if (!node || node.userData?.isPhysicsFluidMesh || node.userData?.isBakedFluidMesh) {
      return;
    }
    if (node.visible === false && !(includeHiddenNodes && includeHiddenNodes.has(node))) {
      return;
    }
    const list = node.userData?.physics;
    if (!Array.isArray(list) || !list.length) return;
    for (let i = 0; i < list.length; i++) {
      const cfg = list[i];
      if (!cfg || cfg.enabled === false) continue;

      if (cfg.type === 'fluid') {
        if (cfg.role === 'domain') {
          domains.push({ node, cfg, box: computeWorldBox(node) });
        } else if (cfg.role === 'effector') {
          if (cfg.useEffector === false) continue;
          const box = computeWorldBox(node);
          const thickness = clamp(cfg.thickness ?? 0, 0, 1);
          if ((cfg.effectorType || 'collision') === 'guide') {
            node.updateWorldMatrix(true, false);
            const dir = transformDirection(node.matrixWorld.elements, 0, 1, 0);
            const velMul = clamp(cfg.guideVelocity ?? 1.0, 0.1, 3.0);
            guides.push({
              node,
              box,
              thickness,
              dx: dir[0],
              dy: dir[1],
              dz: dir[2],
              strength: clamp((cfg.guideStrength ?? 6) * velMul, 0.2, 45),
            });
          } else {
            colliders.push({
              node,
              box,
              sphere: detectSphereCollider(node, box),
              friction: clamp(cfg.friction ?? cfg.viscosity ?? 0.2, 0, 1),
              bounce: clamp(cfg.bounce ?? 0.25, 0, 1),
              stickiness: clamp(cfg.stickiness ?? 0, 0, 1),
              thickness,
            });
          }
        } else if (cfg.flowBehavior === 'outflow') {
          if (cfg.useFlow === false) continue;
          outflows.push({ node, cfg, box: computeWorldBox(node) });
        } else if (cfg.scrollOnly) {
          sourceMeshes.push(node);
        } else {
          if (cfg.useFlow === false) continue;
          const box = computeWorldBox(node);
          flows.push({ node, cfg, box });
          if (node.isMesh) sourceMeshes.push(node);
        }
      } else if (cfg.type === 'collision') {
        const box = computeWorldBox(node);
        colliders.push({
          node,
          box,
          sphere: detectSphereCollider(node, box),
          friction: clamp(cfg.friction ?? 0.5, 0, 1),
          bounce: 0.22 * (1 - clamp(cfg.particleDamping ?? cfg.damping ?? 0.35, 0, 1) * 0.5),
          thickness: clamp(cfg.thickness ?? 0, 0, 1),
          killParticles: Boolean(cfg.killParticles),
          permeability: clamp(cfg.permeability ?? 0, 0, 1),
        });
      } else if (cfg.type === 'force') {
        if (cfg.affectFluid === false) continue;
        node.updateWorldMatrix(true, false);
        const m = node.matrixWorld.elements;
        const dir = transformDirection(m, 1, 0, 0);
        const up = transformDirection(m, 0, 1, 0);
        fields.push({
          kind: cfg.kind || 'wind',
          strength: Number(cfg.strength ?? 5),
          radius: Math.max(0.25, Number(cfg.radius ?? 4)),
          useMaxDistance: cfg.useMaxDistance !== false,
          minDistance: Math.max(0, Number(cfg.minDistance ?? 0)),
          noise: clamp(cfg.noise ?? 0, 0, 1),
          turbulenceFreq: Math.max(0.2, Number(cfg.turbulenceFreq ?? 1.0)),
          falloff: cfg.falloff || 'linear',
          cx: m[12], cy: m[13], cz: m[14],
          dx: dir[0], dy: dir[1], dz: dir[2],
          ux: up[0], uy: up[1], uz: up[2],
        });
      }
    }
  });

  if (!flows.length) {
    return { flows, outflows, guides, domains, colliders, fields, domainBox: null, domainCfg: null, owner: null, sourceMeshes };
  }

  let chosenDomain = onlyDomain ? domains.find((d) => d.node === onlyDomain) : domains[0];
  let domainBox;
  if (chosenDomain) {
    domainBox = { ...chosenDomain.box };
  } else {
    // Auto-build a tight bounding domain covering all flow emitters + drop room
    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    for (const f of flows) {
      const sw = Number.isFinite(Number(f.cfg.spawnWidth)) ? Number(f.cfg.spawnWidth) * 0.5 : f.box.hx;
      const sd = Number.isFinite(Number(f.cfg.spawnDepth)) ? Number(f.cfg.spawnDepth) * 0.5 : f.box.hz;
      const sy = Number.isFinite(Number(f.cfg.spawnY)) ? Number(f.cfg.spawnY) : f.box.maxY;
      const splashY = Number.isFinite(Number(f.cfg.splashY)) ? Number(f.cfg.splashY) : Math.min(0, f.box.minY - 4);
      minX = Math.min(minX, f.box.cx - sw - 2.5);
      maxX = Math.max(maxX, f.box.cx + sw + 2.5);
      minY = Math.min(minY, splashY - 0.8);
      maxY = Math.max(maxY, sy + 2.0);
      minZ = Math.min(minZ, f.box.cz - sd - 2.5);
      maxZ = Math.max(maxZ, f.box.cz + sd + 6.0);
    }
    domainBox = {
      minX, minY, minZ, maxX, maxY, maxZ,
      cx: (minX + maxX) * 0.5,
      cy: (minY + maxY) * 0.5,
      cz: (minZ + maxZ) * 0.5,
      hx: Math.max(0.5, (maxX - minX) * 0.5),
      hy: Math.max(0.5, (maxY - minY) * 0.5),
      hz: Math.max(0.5, (maxZ - minZ) * 0.5),
    };
  }

  // Keep domain padding so Surface Nets closes cleanly on edges
  const owner = chosenDomain ? chosenDomain.node : flows[0].node;
  const domainCfg = chosenDomain ? chosenDomain.cfg : null;
  return { flows, outflows, guides, domains, colliders, fields, domainBox, domainCfg, owner, sourceMeshes };
}

/**
 * Separable 3D box blur pass (in-place via scratch buffer) for silky liquid surface merging.
 */
function smoothScalarField(src, tmp, nx, ny, nz) {
  const sY = nx;
  const sZ = nx * ny;
  // Pass X -> tmp
  for (let z = 0; z < nz; z++) {
    const zo = z * sZ;
    for (let y = 0; y < ny; y++) {
      const yo = zo + y * sY;
      for (let x = 0; x < nx; x++) {
        const xm = x > 0 ? x - 1 : 0;
        const xp = x < nx - 1 ? x + 1 : nx - 1;
        tmp[yo + x] = (src[yo + xm] + src[yo + x] * 2 + src[yo + xp]) * 0.25;
      }
    }
  }
  // Pass Y -> src
  for (let z = 0; z < nz; z++) {
    const zo = z * sZ;
    for (let y = 0; y < ny; y++) {
      const ym = y > 0 ? y - 1 : 0;
      const yp = y < ny - 1 ? y + 1 : ny - 1;
      const yo = zo + y * sY;
      const ymo = zo + ym * sY;
      const ypo = zo + yp * sY;
      for (let x = 0; x < nx; x++) {
        src[yo + x] = (tmp[ymo + x] + tmp[yo + x] * 2 + tmp[ypo + x]) * 0.25;
      }
    }
  }
  // Pass Z -> tmp -> copy back to src
  for (let z = 0; z < nz; z++) {
    const zm = z > 0 ? z - 1 : 0;
    const zp = z < nz - 1 ? z + 1 : nz - 1;
    const zo = z * sZ;
    const zmo = zm * sZ;
    const zpo = zp * sZ;
    for (let i = 0; i < sZ; i++) {
      tmp[zo + i] = (src[zmo + i] + src[zo + i] * 2 + src[zpo + i]) * 0.25;
    }
  }
  src.set(tmp);
}

/**
 * Forces the 1-voxel outer shell to 0 so every Surface Nets liquid volume closes watertightly
 * against domain walls with zero missing faces or orphaned boundary vertices.
 */
function zeroFieldBorder(field, nx, ny, nz) {
  const sY = nx;
  const sZ = nx * ny;
  for (let z = 0; z < nz; z++) {
    const zEdge = z === 0 || z === nz - 1;
    const zo = z * sZ;
    for (let y = 0; y < ny; y++) {
      const yEdge = y === 0 || y === ny - 1;
      const yo = zo + y * sY;
      if (zEdge || yEdge) {
        field.fill(0, yo, yo + nx);
      } else {
        field[yo] = 0;
        field[yo + nx - 1] = 0;
      }
    }
  }
}

const CUBE_EDGES = [
  [0, 1], [2, 3], [4, 5], [6, 7],
  [0, 2], [1, 3], [4, 6], [5, 7],
  [0, 4], [1, 5], [2, 6], [3, 7],
];

const CORNER_OFFSETS = [
  [0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0],
  [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1],
];

/**
 * Extracts a smooth, watertight, outward-wound 3D triangle mesh from a scalar density grid
 * using Naive Surface Nets. Inside = field >= iso, outside = field < iso.
 */
export function extractSurfaceNetsMesh(field, foamField, nx, ny, nz, iso, originX, originY, originZ, cellSize, opts = {}) {
  const sY = nx;
  const sZ = nx * ny;
  const cellVert = new Int32Array(nx * ny * nz);
  cellVert.fill(-1);

  const positions = [];
  const foamVals = [];

  const sample = (x, y, z) => {
    const cx = x < 0 ? 0 : x >= nx ? nx - 1 : x;
    const cy = y < 0 ? 0 : y >= ny ? ny - 1 : y;
    const cz = z < 0 ? 0 : z >= nz ? nz - 1 : z;
    return field[cz * sZ + cy * sY + cx];
  };

  const sampleFoam = (x, y, z) => {
    if (!foamField) return 0;
    const cx = x < 0 ? 0 : x >= nx ? nx - 1 : x;
    const cy = y < 0 ? 0 : y >= ny ? ny - 1 : y;
    const cz = z < 0 ? 0 : z >= nz ? nz - 1 : z;
    const f = field[cz * sZ + cy * sY + cx];
    if (f <= 1e-5) return 0;
    return foamField[cz * sZ + cy * sY + cx] / f;
  };

  const cornerVals = new Float32Array(8);
  let vertCount = 0;

  // 1) Place one smooth vertex inside each surface-crossing voxel cell
  for (let z = 0; z < nz - 1; z++) {
    for (let y = 0; y < ny - 1; y++) {
      for (let x = 0; x < nx - 1; x++) {
        let insideMask = 0;
        for (let c = 0; c < 8; c++) {
          const co = CORNER_OFFSETS[c];
          const v = field[(z + co[2]) * sZ + (y + co[1]) * sY + (x + co[0])];
          cornerVals[c] = v;
          if (v >= iso) insideMask |= (1 << c);
        }
        if (insideMask === 0 || insideMask === 255) continue;

        let ax = 0, ay = 0, az = 0, edgeCount = 0;
        for (let e = 0; e < 12; e++) {
          const a = CUBE_EDGES[e][0];
          const b = CUBE_EDGES[e][1];
          const va = cornerVals[a];
          const vb = cornerVals[b];
          if ((va >= iso) === (vb >= iso)) continue;
          const denom = vb - va;
          const t = Math.abs(denom) > 1e-6 ? clamp((iso - va) / denom, 0, 1) : 0.5;
          const ca = CORNER_OFFSETS[a];
          const cb = CORNER_OFFSETS[b];
          ax += ca[0] + (cb[0] - ca[0]) * t;
          ay += ca[1] + (cb[1] - ca[1]) * t;
          az += ca[2] + (cb[2] - ca[2]) * t;
          edgeCount++;
        }
        if (edgeCount === 0) continue;
        const inv = 1 / edgeCount;
        const vx = originX + (x + ax * inv) * cellSize;
        const vy = originY + (y + ay * inv) * cellSize;
        const vz = originZ + (z + az * inv) * cellSize;
        positions.push(vx, vy, vz);
        foamVals.push(clamp(sampleFoam(x, y, z) * 0.5 + sampleFoam(x + 1, y, z) * 0.5, 0, 1));
        cellVert[z * sZ + y * sY + x] = vertCount++;
      }
    }
  }

  if (vertCount === 0) {
    return {
      positions: new Float32Array(0),
      normals: new Float32Array(0),
      colors: new Float32Array(0),
      indices: new Uint16Array(0),
      vertexCount: 0,
      triangleCount: 0,
    };
  }

  const indices = [];
  // Emit strictly manifold CCW outward triangles for every sign-changing edge so adjacent
  // quads always agree on shared-edge orientation (zero flipped/back-face-culled holes!).
  // Both diagonal splits preserve the exact perimeter winding q0->q1->q2->q3->q0.
  const pushManifoldQuad = (i0, i1, i2, i3, outwardPos) => {
    if (i0 < 0 || i1 < 0 || i2 < 0 || i3 < 0) return;
    const q0 = i0;
    const q1 = outwardPos ? i1 : i3;
    const q2 = i2;
    const q3 = outwardPos ? i3 : i1;
    const dx02 = positions[q2 * 3] - positions[q0 * 3];
    const dy02 = positions[q2 * 3 + 1] - positions[q0 * 3 + 1];
    const dz02 = positions[q2 * 3 + 2] - positions[q0 * 3 + 2];
    const dx13 = positions[q3 * 3] - positions[q1 * 3];
    const dy13 = positions[q3 * 3 + 1] - positions[q1 * 3 + 1];
    const dz13 = positions[q3 * 3 + 2] - positions[q1 * 3 + 2];
    if (dx02 * dx02 + dy02 * dy02 + dz02 * dz02 <= dx13 * dx13 + dy13 * dy13 + dz13 * dz13) {
      indices.push(q0, q1, q2, q0, q2, q3);
    } else {
      indices.push(q0, q1, q3, q1, q2, q3);
    }
  };

  // 2) Connect 4 adjacent cells around every sign-changing edge (outer shell is strictly 0 < iso)
  for (let z = 0; z < nz - 1; z++) {
    for (let y = 0; y < ny - 1; y++) {
      for (let x = 0; x < nx - 1; x++) {
        const v0 = field[z * sZ + y * sY + x];
        const s0 = v0 >= iso;

        // X edge (x,y,z) -> (x+1,y,z): (c0->c1)=+Y, (c1->c2)=+Z => (+Y)x(+Z)=+X when s0 is inside
        if (y > 0 && z > 0) {
          const sX = field[z * sZ + y * sY + (x + 1)] >= iso;
          if (s0 !== sX) {
            const c0 = cellVert[(z - 1) * sZ + (y - 1) * sY + x];
            const c1 = cellVert[(z - 1) * sZ + y * sY + x];
            const c2 = cellVert[z * sZ + y * sY + x];
            const c3 = cellVert[z * sZ + (y - 1) * sY + x];
            pushManifoldQuad(c0, c1, c2, c3, s0);
          }
        }
        // Y edge (x,y,z) -> (x,y+1,z): (c0->c1)=+Z, (c1->c2)=+X => (+Z)x(+X)=+Y when s0 is inside
        if (x > 0 && z > 0) {
          const sYFlag = field[z * sZ + (y + 1) * sY + x] >= iso;
          if (s0 !== sYFlag) {
            const c0 = cellVert[(z - 1) * sZ + y * sY + (x - 1)];
            const c1 = cellVert[z * sZ + y * sY + (x - 1)];
            const c2 = cellVert[z * sZ + y * sY + x];
            const c3 = cellVert[(z - 1) * sZ + y * sY + x];
            pushManifoldQuad(c0, c1, c2, c3, s0);
          }
        }
        // Z edge (x,y,z) -> (x,y,z+1): (c0->c1)=+X, (c1->c2)=+Y => (+X)x(+Y)=+Z when s0 is inside
        if (x > 0 && y > 0) {
          const sZFlag = field[(z + 1) * sZ + y * sY + x] >= iso;
          if (s0 !== sZFlag) {
            const c0 = cellVert[z * sZ + (y - 1) * sY + (x - 1)];
            const c1 = cellVert[z * sZ + (y - 1) * sY + x];
            const c2 = cellVert[z * sZ + y * sY + x];
            const c3 = cellVert[z * sZ + y * sY + (x - 1)];
            pushManifoldQuad(c0, c1, c2, c3, s0);
          }
        }
      }
    }
  }

  // 3) Compute silky analytical normals (-∇φ) and density/foam water colors
  const posArr = new Float32Array(positions);
  const normArr = new Float32Array(vertCount * 3);
  const colArr = new Float32Array(vertCount * 3);
  const invCell = 1 / Math.max(1e-5, cellSize);

  const trilinearSample = (gx, gy, gz) => {
    const x0 = Math.floor(gx);
    const y0 = Math.floor(gy);
    const z0 = Math.floor(gz);
    const fx = gx - x0;
    const fy = gy - y0;
    const fz = gz - z0;
    const c000 = sample(x0, y0, z0);
    const c100 = sample(x0 + 1, y0, z0);
    const c010 = sample(x0, y0 + 1, z0);
    const c110 = sample(x0 + 1, y0 + 1, z0);
    const c001 = sample(x0, y0, z0 + 1);
    const c101 = sample(x0 + 1, y0, z0 + 1);
    const c011 = sample(x0, y0 + 1, z0 + 1);
    const c111 = sample(x0 + 1, y0 + 1, z0 + 1);
    const c00 = c000 + (c100 - c000) * fx;
    const c10 = c010 + (c110 - c010) * fx;
    const c01 = c001 + (c101 - c001) * fx;
    const c11 = c011 + (c111 - c011) * fx;
    const c0 = c00 + (c10 - c00) * fy;
    const c1 = c01 + (c11 - c01) * fy;
    return c0 + (c1 - c0) * fz;
  };

  // Area-weighted manifold face normals guard thin fluid sheets/pinches where a wide
  // trilinear gradient stencil can accidentally sample across the opposite side.
  const faceNormArr = new Float32Array(vertCount * 3);
  for (let t = 0; t < indices.length; t += 3) {
    const a = indices[t];
    const b = indices[t + 1];
    const c = indices[t + 2];
    const ax = posArr[a * 3], ay = posArr[a * 3 + 1], az = posArr[a * 3 + 2];
    const e1x = posArr[b * 3] - ax, e1y = posArr[b * 3 + 1] - ay, e1z = posArr[b * 3 + 2] - az;
    const e2x = posArr[c * 3] - ax, e2y = posArr[c * 3 + 1] - ay, e2z = posArr[c * 3 + 2] - az;
    const fnx = e1y * e2z - e1z * e2y;
    const fny = e1z * e2x - e1x * e2z;
    const fnz = e1x * e2y - e1y * e2x;
    faceNormArr[a * 3] += fnx; faceNormArr[a * 3 + 1] += fny; faceNormArr[a * 3 + 2] += fnz;
    faceNormArr[b * 3] += fnx; faceNormArr[b * 3 + 1] += fny; faceNormArr[b * 3 + 2] += fnz;
    faceNormArr[c * 3] += fnx; faceNormArr[c * 3 + 1] += fny; faceNormArr[c * 3 + 2] += fnz;
  }

  for (let i = 0; i < vertCount; i++) {
    const o = i * 3;
    const gx = (posArr[o] - originX) * invCell;
    const gy = (posArr[o + 1] - originY) * invCell;
    const gz = (posArr[o + 2] - originZ) * invCell;
    const eps = 0.75;
    // Outward normal = -gradient of inside-positive density field
    let nxv = trilinearSample(gx - eps, gy, gz) - trilinearSample(gx + eps, gy, gz);
    let nyv = trilinearSample(gx, gy - eps, gz) - trilinearSample(gx, gy + eps, gz);
    let nzv = trilinearSample(gx, gy, gz - eps) - trilinearSample(gx, gy, gz + eps);
    const len = Math.hypot(nxv, nyv, nzv);
    if (len > 1e-6) {
      nxv /= len; nyv /= len; nzv /= len;
    } else {
      nxv = 0; nyv = 1; nzv = 0;
    }
    const fxv = faceNormArr[o];
    const fyv = faceNormArr[o + 1];
    const fzv = faceNormArr[o + 2];
    const flen = Math.hypot(fxv, fyv, fzv);
    if (flen > 1e-8) {
      const fux = fxv / flen;
      const fuy = fyv / flen;
      const fuz = fzv / flen;
      const dot = nxv * fux + nyv * fuy + nzv * fuz;
      if (dot < 0.35) {
        nxv = fux; nyv = fuy; nzv = fuz;
      }
    }
    normArr[o] = nxv;
    normArr[o + 1] = nyv;
    normArr[o + 2] = nzv;

    // Crisp depth-shaded water ramp: crystal sky-aqua for clear user water, deep sapphire-navy for waterfall cache
    const rawFoam = clamp(foamVals[i], 0, 1);
    const foamT = rawFoam <= 0.30 ? 0 : Math.min(1, (rawFoam - 0.30) / 0.44);
    const foamSmooth = foamT * foamT * (3 - 2 * foamT);
    const clearWater = opts.colorMode === 'clear_water';
    const edgeGlow = Math.pow(Math.max(0, 1 - Math.abs(nyv)), 2.0) * (clearWater ? 0.24 : 0.09);
    const baseR = clearWater ? (0.09 + edgeGlow * 0.48) : (0.044 + edgeGlow * 0.24);
    const baseG = clearWater ? (0.48 + edgeGlow * 0.78) : (0.155 + edgeGlow * 0.44);
    const baseB = clearWater ? (0.76 + edgeGlow * 0.88) : (0.295 + edgeGlow * 0.58);
    colArr[o] = Math.min(1, baseR + (0.96 - baseR) * foamSmooth);
    colArr[o + 1] = Math.min(1, baseG + (0.99 - baseG) * foamSmooth);
    colArr[o + 2] = Math.min(1, baseB + (1.00 - baseB) * foamSmooth);
  }

  const idxArr = vertCount > 65535 ? new Uint32Array(indices) : new Uint16Array(indices);
  return {
    positions: posArr,
    normals: normArr,
    colors: colArr,
    indices: idxArr,
    vertexCount: vertCount,
    triangleCount: (idxArr.length / 3) | 0,
  };
}

/**
 * Runs a real 3D SPH-lite particle fluid simulation and extracts a closed, smooth
 * Surface Nets 3D liquid mesh for every baked frame.
 *
 * Yields cleanly between frames when `onProgress` is provided (browser-safe).
 */
export async function bakeFluidSimulation(scene, opts = {}) {
  const preset = FLUID_BAKE_PRESETS[opts.preset] || FLUID_BAKE_PRESETS.medium;
  const hasExplicitRes = Number.isFinite(Number(opts.resolution));
  const resolution = clamp(opts.resolution ?? preset.resolution, 14, 72) | 0;
  const fps = clamp(opts.fps ?? 24, 6, 60) | 0;
  const requestedFrames = Number.isFinite(Number(opts.durationSec))
    ? Math.round(Number(opts.durationSec) * fps)
    : Number(opts.frameCount ?? 48);
  // Allow any positive custom duration requested by the user (zero arbitrary 30s cap!)
  const frameCount = Math.max(1, Number.isFinite(requestedFrames) ? (requestedFrames | 0) : 48);
  const prewarmFrames = clamp(opts.prewarmFrames ?? 24, 0, 360) | 0;
  const preseed = opts.preseed !== false;
  const substeps = clamp(opts.substeps ?? preset.substeps, 1, 4) | 0;
  const gravity = Number.isFinite(Number(opts.gravity)) ? Number(opts.gravity) : -9.8;
  const floorEnabled = opts.floorEnabled !== false;
  const floorY = Number.isFinite(Number(opts.floorY)) ? Number(opts.floorY) : 0;
  const hasExplicitMaxParticles = Number.isFinite(Number(opts.maxParticles));
  const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : null;
  const onFrame = typeof opts.onFrame === 'function' ? opts.onFrame : null;
  const signal = opts.signal || null;

  const setup = collectFluidBakeSetup(scene, {
    onlyDomain: opts.onlyDomain || null,
    includeHiddenNodes: opts.includeHiddenNodes || null,
  });
  if (!setup.flows.length || !setup.domainBox) {
    throw new Error('No hay ningún objeto con física de Fluido en la escena.');
  }
  const coveredFlows = setup.flows.map((f) => f.node);
  const dCfg = setup.domainCfg || null;
  const effectiveSubsteps = clamp(opts.substeps ?? dCfg?.substeps ?? preset.substeps, 1, 6) | 0;
  const domainType = opts.domainType || dCfg?.domainType || 'liquid';
  const isGasDomain = domainType === 'gas';
  const domainTimeScale = clamp(opts.timeScale ?? dCfg?.timeScale ?? 1, 0.1, 3.0);
  const domainDiffusion = clamp(opts.diffusion ?? dCfg?.diffusion ?? 0.05, 0, 1);
  const domainViscosity = opts.viscosity !== undefined
    ? clamp(opts.viscosity, 0, 1)
    : (Number.isFinite(Number(dCfg?.viscosity)) ? clamp(dCfg.viscosity, 0, 1) : null);
  const domainFoam = opts.foam !== undefined
    ? clamp(opts.foam, 0, 1)
    : (Number.isFinite(Number(dCfg?.foam)) ? clamp(dCfg.foam, 0, 1) : null);
  const domainBuoyancy = clamp(opts.buoyancy ?? dCfg?.buoyancy ?? 0.65, 0, 2);
  const domainVorticity = clamp(opts.vorticity ?? dCfg?.vorticity ?? 0.35, 0, 1);
  const liquidMethod = opts.liquidMethod || dCfg?.liquidMethod || 'flip';
  const flipRatio = clamp(opts.flipRatio ?? dCfg?.flipRatio ?? (liquidMethod === 'apic' ? 0.78 : 0.94), 0.5, 1.0);
  const surfaceTension = clamp(opts.surfaceTension ?? dCfg?.surfaceTension ?? 0.15, 0, 1);
  const particleRadiusMul = clamp(opts.particleRadius ?? dCfg?.particleRadius ?? 1.0, 0.5, 2.5);
  const meshSmoothPasses = Math.round(clamp(opts.meshSmooth ?? dCfg?.meshSmooth ?? (isGasDomain ? 1 : 2), 0, 3));
  const foamEnabled = (opts.foamEnabled ?? dCfg?.foamEnabled) !== false;
  const sprayEnabled = (opts.sprayEnabled ?? dCfg?.sprayEnabled) !== false;
  const bubblesEnabled = Boolean(opts.bubblesEnabled ?? dCfg?.bubblesEnabled);
  const dissolveEnabled = (opts.dissolveEnabled ?? dCfg?.dissolveEnabled) !== false;
  const dissolveSpeed = clamp(opts.dissolveSpeed ?? dCfg?.dissolveSpeed ?? 1.0, 0.2, 4.0);
  const flameRate = clamp(opts.flameRate ?? dCfg?.flameRate ?? 1.0, 0.2, 3.0);
  const flameHeight = clamp(opts.flameHeight ?? dCfg?.flameHeight ?? 1.0, 0.3, 2.5);
  const noiseEnabled = Boolean(opts.noiseEnabled ?? dCfg?.noiseEnabled);
  const noiseStrength = clamp(opts.noiseStrength ?? dCfg?.noiseStrength ?? 1.0, 0, 3.0);
  const noiseScale = clamp(opts.noiseScale ?? dCfg?.noiseScale ?? 2.0, 0.5, 6.0);
  const adaptiveDomain = Boolean(opts.adaptiveDomain ?? dCfg?.adaptiveDomain);
  const adaptiveMargin = Math.round(clamp(opts.adaptiveMargin ?? dCfg?.adaptiveMargin ?? 4, 1, 16));
  const useGuides = (opts.useGuides ?? dCfg?.useGuides) !== false;
  const guideWeight = clamp(opts.guideWeight ?? dCfg?.guideWeight ?? 1.0, 0, 3.0);
  const borders = {
    left: (opts.borders?.left ?? dCfg?.borderLeft) !== false,
    right: (opts.borders?.right ?? dCfg?.borderRight) !== false,
    front: (opts.borders?.front ?? dCfg?.borderFront) !== false,
    back: (opts.borders?.back ?? dCfg?.borderBack) !== false,
    top: (opts.borders?.top ?? dCfg?.borderTop) !== false,
    bottom: (opts.borders?.bottom ?? dCfg?.borderBottom) !== false,
  };
  const fieldWeights = {
    all: clamp(opts.fieldWeights?.all ?? dCfg?.fieldAll ?? 1.0, 0, 3),
    gravity: clamp(opts.fieldWeights?.gravity ?? dCfg?.gravityScale ?? 1.0, -2, 3),
    wind: clamp(opts.fieldWeights?.wind ?? dCfg?.windWeight ?? 1.0, 0, 3),
    turbulence: clamp(opts.fieldWeights?.turbulence ?? dCfg?.turbulenceWeight ?? 1.0, 0, 3),
    vortex: clamp(opts.fieldWeights?.vortex ?? dCfg?.vortexWeight ?? 1.0, 0, 3),
    drag: clamp(opts.fieldWeights?.drag ?? dCfg?.dragWeight ?? 1.0, 0, 3),
    harmonic: clamp(opts.fieldWeights?.harmonic ?? dCfg?.harmonicWeight ?? 1.0, 0, 3),
  };
  const isChannelAny = setup.flows.some((f) => Boolean(f.cfg?.upperChannel && Number.isFinite(Number(f.cfg?.dropOffZ))));
  const persistLiquid = !isGasDomain && !isChannelAny && (opts.persistLiquid ?? dCfg?.persistLiquid) !== false;
  const meshEnabled = opts.meshEnabled !== undefined ? Boolean(opts.meshEnabled) : (dCfg?.meshEnabled !== false);
  const effectiveRes = hasExplicitRes
    ? resolution
    : (Number.isFinite(Number(dCfg?.resolution)) ? (clamp(dCfg.resolution, 16, 72) | 0) : resolution);
  const useExplicitRes = hasExplicitRes || Number.isFinite(Number(dCfg?.resolution));
  const autoParticles = hasExplicitMaxParticles
    ? Number(opts.maxParticles)
    : Math.round(preset.maxParticles * clamp(effectiveRes / 42, 0.72, 1.45));
  const maxParticles = clamp(autoParticles, 80, 2600) | 0;
  const finalFrameCount = Number.isFinite(Number(opts.startFrame)) && Number.isFinite(Number(opts.endFrame))
    ? Math.max(1, Math.round(Number(opts.endFrame) - Number(opts.startFrame) + 1))
    : frameCount;

  const dom = setup.domainBox;
  const sizeX = Math.max(0.5, dom.maxX - dom.minX);
  const sizeY = Math.max(0.5, dom.maxY - dom.minY);
  const sizeZ = Math.max(0.5, dom.maxZ - dom.minZ);
  const maxDim = Math.max(sizeX, sizeY, sizeZ);
  const vol = sizeX * sizeY * sizeZ;
  // Volume-budgeted cellSize keeps long rectangular waterfall domains crisp & slender instead of blobby
  let cellSize = useExplicitRes
    ? maxDim / effectiveRes
    : clamp(Math.cbrt(vol / (preset.targetVoxels || 42000)), maxDim / 96, maxDim / 18);
  let nx = Math.max(8, Math.ceil(sizeX / cellSize) + 2);
  let ny = Math.max(8, Math.ceil(sizeY / cellSize) + 2);
  let nz = Math.max(8, Math.ceil(sizeZ / cellSize) + 2);
  const maxVoxels = 200000;
  if (nx * ny * nz > maxVoxels) {
    const scaleUp = Math.cbrt((nx * ny * nz) / maxVoxels);
    cellSize *= scaleUp;
    nx = Math.max(8, Math.ceil(sizeX / cellSize) + 2);
    ny = Math.max(8, Math.ceil(sizeY / cellSize) + 2);
    nz = Math.max(8, Math.ceil(sizeZ / cellSize) + 2);
  }
  const originX = dom.minX - cellSize;
  const originY = dom.minY - cellSize;
  const originZ = dom.minZ - cellSize;

  // Load MadeFluid WebAssembly accelerator (zero-copy linear memory) with timeout + clean JS fallback
  if (signal?.aborted) throw new Error('Horneado cancelado.');
  let wasmSession = null;
  if (opts.useWasm !== false) {
    if (onProgress) {
      onProgress({ phase: 'init', ratio: 0.01, frame: 0, totalFrames: finalFrameCount });
    }
    try {
      const wasmMod = await loadMadeFluid(undefined, { timeoutMs: 25000, signal });
      if (signal?.aborted) throw new Error('Horneado cancelado.');
      wasmSession = createMadeFluidSession(wasmMod, maxParticles, nx, ny, nz);
    } catch (err) {
      if (signal?.aborted) throw new Error('Horneado cancelado.');
      console.warn('[FluidBaker] made_fluid.wasm no disponible, usando motor JS:', err?.message || err);
      wasmSession = null;
    }
  }
  let wv = wasmSession ? wasmSession.views : null;

  let field = wv ? wv.field : new Float32Array(nx * ny * nz);
  const fieldTmp = wv ? null : new Float32Array(nx * ny * nz);
  let foamField = wv ? wv.foamField : new Float32Array(nx * ny * nz);

  // Particle Structure-of-Arrays (zero GC during simulation; lives in WASM memory when active!)
  let px = wv ? wv.px : new Float32Array(maxParticles);
  let py = wv ? wv.py : new Float32Array(maxParticles);
  let pz = wv ? wv.pz : new Float32Array(maxParticles);
  let vx = wv ? wv.vx : new Float32Array(maxParticles);
  let vy = wv ? wv.vy : new Float32Array(maxParticles);
  let vz = wv ? wv.vz : new Float32Array(maxParticles);
  let life = wv ? wv.life : new Float32Array(maxParticles);
  let maxLife = wv ? wv.maxLife : new Float32Array(maxParticles);
  let foam = wv ? wv.foam : new Float32Array(maxParticles);
  let density = wv ? wv.density : new Float32Array(maxParticles);
  const nearDensity = wv ? null : new Float32Array(maxParticles);
  const pressureArr = wv ? null : new Float32Array(maxParticles);
  const nearPressureArr = wv ? null : new Float32Array(maxParticles);
  let visArr = wv ? wv.vis : new Float32Array(maxParticles);

  const syncWasmViews = () => {
    if (!wasmSession) return;
    const next = wasmSession.views;
    if (next === wv) return;
    wv = next;
    field = wv.field;
    foamField = wv.foamField;
    px = wv.px; py = wv.py; pz = wv.pz;
    vx = wv.vx; vy = wv.vy; vz = wv.vz;
    life = wv.life; maxLife = wv.maxLife;
    foam = wv.foam; density = wv.density; visArr = wv.vis;
  };
  const spawnAcc = new Float32Array(setup.flows.length);
  let pCount = 0;

  const rng = mulberry32(opts.seed ?? 20261223);
  const isChannelDomain = Boolean(setup.flows[0]?.cfg?.upperChannel && Number.isFinite(Number(setup.flows[0]?.cfg?.dropOffZ)));
  // Wider overlapping splat + double smoothing merges liquid particles into silky connected ribbons instead of lumpy blobs
  const splatR = cellSize * (isChannelDomain ? 1.56 : (isGasDomain ? 1.68 : 1.72)) * (isChannelDomain ? 1.0 : particleRadiusMul);
  const splatR2 = splatR * splatR;
  const splatCells = Math.ceil(splatR / cellSize);
  const h = cellSize * (isChannelDomain ? 1.55 : 1.95);
  const h2 = h * h;
  const invH = 1 / Math.max(1e-5, h);
  const hashGrid = new Map();

  const spawnParticle = (x, y, z, ivx, ivy, ivz, mLife, visc, initAge = 0, initFoam = 0.14) => {
    if (pCount >= maxParticles) return;
    const i = pCount++;
    px[i] = x; py[i] = y; pz[i] = z;
    vx[i] = ivx; vy[i] = ivy; vz[i] = ivz;
    life[i] = initAge;
    maxLife[i] = mLife;
    foam[i] = initFoam;
    visArr[i] = visc;
  };

  const removeSwap = (i) => {
    const last = --pCount;
    if (i !== last) {
      px[i] = px[last]; py[i] = py[last]; pz[i] = pz[last];
      vx[i] = vx[last]; vy[i] = vy[last]; vz[i] = vz[last];
      life[i] = life[last]; maxLife[i] = maxLife[last];
      foam[i] = foam[last]; visArr[i] = visArr[last];
    }
  };

  // Pre-seed upper-channel flows end-to-end so frame 0 is ALWAYS filled from birth point to plunge pool!
  if (preseed) {
    const gAbs = Math.max(1.0, Math.abs(gravity));
    for (let f = 0; f < setup.flows.length; f++) {
      const { cfg, box } = setup.flows[f];
      if (!cfg.upperChannel || !Number.isFinite(Number(cfg.dropOffZ))) continue;
      const dropOffZ = Number(cfg.dropOffZ);
      const surfaceY = Number.isFinite(Number(cfg.surfaceY)) ? Number(cfg.surfaceY) : 0.04;
      const splashY = Number.isFinite(Number(cfg.splashY)) ? Number(cfg.splashY) : dom.minY + 3.0;
      const initVz = Math.max(4.0, Number(cfg.initVz ?? cfg.flowSpeed ?? 14.0));
      const halfX = Number.isFinite(Number(cfg.spawnWidth)) ? Math.max(0.2, Number(cfg.spawnWidth) * 0.5) : Math.min(box.hx, 4.0);
      const visc = clamp(cfg.viscosity ?? 0.04, 0, 1);
      const lifeBase = Number.isFinite(Number(cfg.maxLife)) ? Math.max(2.0, Number(cfg.maxLife)) : 8.5;
      const dropH = Math.max(1.0, surfaceY - splashY);
      const fallTime = Math.sqrt((2 * dropH) / gAbs);
      const runZ = Math.max(1.0, dropOffZ - box.cz);
      const channelTime = runZ / initVz;
      const poolTime = 1.15;
      const totalArcT = channelTime + fallTime + poolTime;
      const seedCount = Math.min(Math.floor(maxParticles * 0.78), Math.max(60, Math.floor((maxParticles / setup.flows.length) * 0.76)));

      for (let s = 0; s < seedCount; s++) {
        const u = (s + rng()) / seedCount;
        const t = u * totalArcT;
        const lat = (rng() * 2 - 1);
        const latSoft = lat * Math.sqrt(Math.max(0.08, 1 - Math.abs(lat) * 0.35));
        let sx, sy, sz, svx, svy, svz, sFoam;
        if (t <= channelTime) {
          const ct = t / Math.max(1e-4, channelTime);
          sz = box.cz + ct * runZ;
          const meander = Math.sin(sz * 0.09) * 0.55;
          sx = box.cx + meander + latSoft * halfX * (0.72 + ct * 0.28);
          sy = surfaceY + 0.08 + rng() * 0.24;
          svx = (rng() * 2 - 1) * 0.45;
          svy = (rng() * 2 - 1) * 0.1;
          svz = initVz * (0.94 + rng() * 0.14);
          sFoam = 0.08 + ct * 0.18;
        } else if (t <= channelTime + fallTime) {
          const ft = t - channelTime;
          const fn = ft / Math.max(1e-4, fallTime);
          // Match exact natural gravity parabola (no firehose leap, no jump at frame 0!)
          sz = dropOffZ + initVz * 0.90 * ft;
          sx = box.cx + latSoft * halfX * (0.94 + fn * 0.14) + Math.sin(ft * 3.8 + s) * 0.22;
          sy = surfaceY - 0.5 * gAbs * ft * ft;
          svx = latSoft * 0.45 + (rng() * 2 - 1) * 0.45;
          svy = -gAbs * ft;
          svz = initVz * 0.88 + (rng() * 2 - 1) * 0.45;
          sFoam = 0.22 + fn * 0.50;
        } else {
          // Rounded organic plunge-pool apron fanning radially outward (never a square block!)
          const pt = t - channelTime - fallTime;
          const pn = pt / poolTime;
          const impactZ = dropOffZ + initVz * 0.90 * fallTime;
          const ang = (rng() - 0.5) * Math.PI * 1.08;
          const rad = 1.4 + pn * 10.5 * (0.72 + rng() * 0.45);
          sx = box.cx + Math.sin(ang) * rad * 1.18;
          sz = Math.min(dom.maxZ - cellSize * 2.5, impactZ + Math.cos(ang) * rad * 0.72);
          sy = splashY + 0.12 + rng() * (0.9 - pn * 0.55);
          svx = Math.sin(ang) * (1.8 - pn * 0.9);
          svy = rng() * 0.65;
          svz = Math.cos(ang) * (1.9 - pn * 0.9);
          sFoam = Math.max(0.45, 0.96 - pn * 0.35);
        }
        const age = Math.min(lifeBase * 0.86, t * 0.95);
        spawnParticle(sx, sy, sz, svx, svy, svz, lifeBase + rng() * 0.8, visc, age, sFoam);
      }
    }
  }

  // Seed one-shot 'geometry' flow volumes immediately on frame 0 (Blender Flow Behavior: Geometry)
  for (let f = 0; f < setup.flows.length; f++) {
    const { node, cfg, box } = setup.flows[f];
    if ((cfg.flowBehavior || 'inflow') !== 'geometry') continue;
    const visc = domainViscosity !== null ? domainViscosity : clamp(cfg.viscosity ?? 0.05, 0, 1);
    const foamCfg = domainFoam !== null ? domainFoam : clamp(cfg.foam ?? 0.55, 0, 1);
    const lifeBase = Number.isFinite(Number(cfg.maxLife)) ? Math.max(60, Number(cfg.maxLife)) : 120;
    const initAge = lifeBase * 0.1; // past fade-in ramp so volume is full-density on frame 0!
    const geoType = String(node?.geometry?.type || node?.geometry?.constructor?.name || '').toLowerCase();
    const isEllipsoid = geoType.includes('sphere') || geoType.includes('capsule') || geoType.includes('ico') || geoType.includes('octa') || geoType.includes('dodeca');
    const step = Math.max(cellSize * 0.72, 0.14);
    const gxCount = Math.max(2, Math.min(18, Math.ceil((box.hx * 2) / step)));
    const gyCount = Math.max(2, Math.min(18, Math.ceil((box.hy * 2) / step)));
    const gzCount = Math.max(2, Math.min(18, Math.ceil((box.hz * 2) / step)));
    const initVx = Number.isFinite(Number(cfg.initVx)) ? Number(cfg.initVx) : 0;
    const initVy = Number.isFinite(Number(cfg.initVy)) ? Number(cfg.initVy) : 0;
    const initVz = Number.isFinite(Number(cfg.initVz)) ? Number(cfg.initVz) : 0;
    for (let ix = 0; ix < gxCount; ix++) {
      const fx = (ix + 0.5) / gxCount * 2 - 1;
      for (let iy = 0; iy < gyCount; iy++) {
        const fy = (iy + 0.5) / gyCount * 2 - 1;
        for (let iz = 0; iz < gzCount; iz++) {
          const fz = (iz + 0.5) / gzCount * 2 - 1;
          if (isEllipsoid && (fx * fx + fy * fy + fz * fz) > 1.0) continue;
          const jx = (rng() - 0.5) * 0.08;
          const jy = (rng() - 0.5) * 0.08;
          const jz = (rng() - 0.5) * 0.08;
          spawnParticle(
            box.cx + (fx + jx) * box.hx * 0.92,
            box.cy + (fy + jy) * box.hy * 0.92,
            box.cz + (fz + jz) * box.hz * 0.92,
            initVx,
            initVy,
            initVz,
            lifeBase,
            visc,
            initAge,
            0.12 + foamCfg * 0.1
          );
        }
      }
    }
  }

  const smoothEdge = (edge0, edge1, x) => {
    const t = clamp((x - edge0) / Math.max(1e-5, edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  };

  const stepSim = (dt, simTime) => {
    // 1) Emit real 3D liquid particles from enabled 'inflow' nodes using organic elliptical cross-sections
    const inflowCount = setup.flows.reduce((n, f) => n + ((f.cfg.flowBehavior || 'inflow') === 'geometry' ? 0 : 1), 0);
    const perFlowLimit = Math.max(24, Math.floor(maxParticles / Math.max(1, inflowCount)));
    for (let f = 0; f < setup.flows.length; f++) {
      const { cfg, box } = setup.flows[f];
      if ((cfg.flowBehavior || 'inflow') === 'geometry') continue;
      const flowSpeed = Math.max(0.2, Number(cfg.flowSpeed ?? 3.5));
      const visc = domainViscosity !== null ? domainViscosity : clamp(cfg.viscosity ?? 0.05, 0, 1);
      const foamCfg = domainFoam !== null ? domainFoam : clamp(cfg.foam ?? 0.55, 0, 1);
      const flowTemp = clamp(cfg.temperature ?? 1.0, 0.1, 3.0);
      const flowFuel = clamp(cfg.fuel ?? 1.0, 0.1, 3.0);
      const hasLegacyInit =
        Number.isFinite(Number(cfg.initVx)) ||
        Number.isFinite(Number(cfg.initVy)) ||
        Number.isFinite(Number(cfg.initVz));
      const useInitVel = cfg.useInitialVelocity === true || (cfg.useInitialVelocity !== false && hasLegacyInit);
      const initVx = useInitVel ? Number(cfg.initVx ?? 0) : 0;
      const initVy = useInitVel
        ? Number(cfg.initVy ?? (isGasDomain ? flowSpeed * 0.5 * (0.7 + flowTemp * 0.3) : -flowSpeed * 0.55))
        : (isGasDomain ? flowSpeed * 0.55 * (0.6 + domainBuoyancy * 0.5) * (0.7 + flowTemp * 0.3) : -flowSpeed * 0.55);
      const initVz = useInitVel ? Number(cfg.initVz ?? 0) : 0;
      const halfX = Number.isFinite(Number(cfg.spawnWidth)) ? Math.max(0.08, Number(cfg.spawnWidth) * 0.5) : Math.min(box.hx, 2.5);
      const halfZ = Number.isFinite(Number(cfg.spawnDepth)) ? Math.max(0.08, Number(cfg.spawnDepth) * 0.5) : Math.min(box.hz, 1.5);
      const spawnY = Number.isFinite(Number(cfg.spawnY)) ? Number(cfg.spawnY) : box.maxY;
      const defaultEmitRate = Math.max(24, Math.min(200, perFlowLimit * (isChannelDomain ? 1.45 : 0.48)));
      const steadyLife = Math.max(2.6, Math.min(8.0, (perFlowLimit / Math.max(1, defaultEmitRate)) * 0.96));
      const lifeBaseRaw = Number.isFinite(Number(cfg.maxLife))
        ? Math.max(0.8, Number(cfg.maxLife))
        : (isGasDomain ? (3.4 * flameHeight / (dissolveEnabled ? Math.max(0.3, dissolveSpeed) : 0.35)) : (isChannelDomain ? 8.0 : steadyLife));
      const lifeBase = isGasDomain ? Math.max(0.6, lifeBaseRaw * (0.7 + flowFuel * 0.3)) : lifeBaseRaw;

      let emitRate = defaultEmitRate;
      const isUpperChannel = Boolean(cfg.upperChannel && Number.isFinite(Number(cfg.dropOffZ)));
      let chDropOffZ = null;
      if (isUpperChannel) {
        chDropOffZ = Number(cfg.dropOffZ);
        const surfY = Number.isFinite(Number(cfg.surfaceY)) ? Number(cfg.surfaceY) : 0.04;
        const splY = Number.isFinite(Number(cfg.splashY)) ? Number(cfg.splashY) : dom.minY + 3.0;
        const gAbs = Math.max(1.0, Math.abs(gravity));
        const runZ = Math.max(1.0, chDropOffZ - box.cz);
        const chVz = Math.max(4.0, initVz || flowSpeed);
        const transitTime = runZ / chVz + Math.sqrt((2 * Math.max(1.0, surfY - splY)) / gAbs) + 1.05;
        emitRate = Math.max(28, Math.min(emitRate, (perFlowLimit * 0.88) / Math.max(1.0, transitTime)));
      }
      spawnAcc[f] += emitRate * dt;
      while (spawnAcc[f] >= 1) {
        if (pCount >= maxParticles) {
          if (persistLiquid) break;
          // Recycle oldest particle so continuous inflows stay filled; for non-channel water,
          // smoothly accelerate age-out instead of instantly popping full-weight particles!
          let bestIdx = -1;
          let bestScore = -1;
          for (let k = 0; k < pCount; k++) {
            if (isUpperChannel) {
              const ageRatio = life[k] / Math.max(0.1, maxLife[k]);
              const downstreamBonus = pz[k] > chDropOffZ + 4.0 ? 0.55 : 0;
              const score = ageRatio + downstreamBonus;
              if (score > bestScore && pz[k] > chDropOffZ + 1.5) {
                bestScore = score;
                bestIdx = k;
              }
            } else {
              const score = life[k] / Math.max(0.1, maxLife[k]);
              if (score > bestScore) {
                bestScore = score;
                bestIdx = k;
              }
            }
          }
          if (bestIdx < 0) break;
          if (!isUpperChannel && !isGasDomain && bestScore < 0.88) {
            life[bestIdx] = Math.min(maxLife[bestIdx] * 0.99, life[bestIdx] + dt * 5.0);
            spawnAcc[f] = Math.min(spawnAcc[f], 1.0);
            break;
          }
          removeSwap(bestIdx);
        }
        spawnAcc[f] -= 1;
        // Organic elliptical disk spawn (eliminates rigid rectangular slab silhouette!)
        const theta = rng() * Math.PI * 2;
        const rad = Math.sqrt(rng());
        const j = 0.94 + rng() * 0.12;
        const jitterAmt = isChannelDomain
          ? (0.28 + (isGasDomain ? domainDiffusion : foamCfg) * 0.45)
          : (0.08 + (isGasDomain ? domainDiffusion * 0.45 : foamCfg * 0.14));
        spawnParticle(
          box.cx + Math.cos(theta) * rad * halfX,
          spawnY - (isUpperChannel ? rng() * 0.22 : rng() * cellSize * 0.3),
          box.cz + Math.sin(theta) * rad * halfZ,
          initVx * j + (rng() * 2 - 1) * jitterAmt,
          initVy * j,
          initVz * j + (rng() * 2 - 1) * jitterAmt,
          lifeBase + rng() * 1.2,
          visc,
          0,
          0.08
        );
      }
    }

    // 2) Spatial-hash neighbor pressure + viscosity (real cohesive SPH-lite liquid!)
    if (!wasmSession) {
      hashGrid.clear();
      for (let i = 0; i < pCount; i++) {
        density[i] = 1.0;
        const cx = Math.floor(px[i] * invH);
        const cy = Math.floor(py[i] * invH);
        const cz = Math.floor(pz[i] * invH);
        const key = ((cx + 512) << 20) ^ ((cy + 512) << 10) ^ (cz + 512);
        let bucket = hashGrid.get(key);
        if (!bucket) {
          bucket = [];
          hashGrid.set(key, bucket);
        }
        bucket.push(i);
      }
    }

    const stiffness = cellSize * (isChannelDomain ? 6.5 : 9.5);
    const restDensity = isChannelDomain ? 3.6 : 5.4;

    const primaryCfg = setup.flows[0].cfg;
    const chDropZ = Number.isFinite(Number(primaryCfg.dropOffZ)) ? Number(primaryCfg.dropOffZ) : null;
    const isChSim = Boolean(primaryCfg.upperChannel && chDropZ !== null);

    const stScale = isGasDomain ? 0 : (0.8 + surfaceTension * 3.8);
    const picBlend = isGasDomain ? 0.12 : (1 - flipRatio);

    if (wasmSession) {
      wasmSession.sphStep(
        pCount,
        h,
        dt,
        stiffness,
        restDensity,
        stScale,
        picBlend,
        isChSim,
        isGasDomain,
        liquidMethod === 'apic',
        chDropZ ?? 0
      );
    } else {
      const useDdr = !isChSim && !isGasDomain;
      if (useDdr) {
        const kNear = stiffness * 2.25;
        const negCap = -restDensity * 0.08;
        for (let i = 0; i < pCount; i++) {
          const ix = px[i], iy = py[i], iz = pz[i];
          const cx = Math.floor(ix * invH);
          const cy = Math.floor(iy * invH);
          const cz = Math.floor(iz * invH);
          let rho = 1.0;
          let nearRho = 0.0;
          for (let dz = -1; dz <= 1; dz++) {
            for (let dy = -1; dy <= 1; dy++) {
              for (let dx = -1; dx <= 1; dx++) {
                const key = ((cx + dx + 512) << 20) ^ ((cy + dy + 512) << 10) ^ (cz + dz + 512);
                const bucket = hashGrid.get(key);
                if (!bucket) continue;
                for (let b = 0; b < bucket.length; b++) {
                  const j = bucket[b];
                  if (j === i) continue;
                  const rx = ix - px[j];
                  const ry = iy - py[j];
                  const rz = iz - pz[j];
                  const dSq = rx * rx + ry * ry + rz * rz;
                  if (dSq >= h2 || dSq < 1e-7) continue;
                  const q = 1 - Math.sqrt(dSq) * invH;
                  const q2 = q * q;
                  rho += q2;
                  nearRho += q2 * q;
                }
              }
            }
          }
          density[i] = rho;
          nearDensity[i] = nearRho;
          pressureArr[i] = stiffness * Math.max(negCap, rho - restDensity);
          nearPressureArr[i] = kNear * nearRho;
        }
      }

      const maxPush = stiffness * 4.5;
      const maxPull = -stiffness * 1.4;
      for (let i = 0; i < pCount; i++) {
        const ix = px[i], iy = py[i], iz = pz[i];
        const cx = Math.floor(ix * invH);
        const cy = Math.floor(iy * invH);
        const cz = Math.floor(iz * invH);
        let fx = 0, fy = 0, fz = 0;
        let avgVx = 0, avgVy = 0, avgVz = 0, wSum = 0;
        let rho = density[i];
        const pi = pressureArr[i];
        const npi = nearPressureArr[i];
        const visc = visArr[i];
        const inUpper = isChSim && iz < chDropZ;

        for (let dz = -1; dz <= 1; dz++) {
          for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              const key = ((cx + dx + 512) << 20) ^ ((cy + dy + 512) << 10) ^ (cz + dz + 512);
              const bucket = hashGrid.get(key);
              if (!bucket) continue;
              for (let b = 0; b < bucket.length; b++) {
                const j = bucket[b];
                if (j === i) continue;
                const rx = ix - px[j];
                const ry = iy - py[j];
                const rz = iz - pz[j];
                const dSq = rx * rx + ry * ry + rz * rz;
                if (dSq >= h2 || dSq < 1e-7) continue;
                const d = Math.sqrt(dSq);
                const q = 1 - d * invH;
                const invD = 1 / d;
                if (useDdr) {
                  // Symmetric Double-Density Relaxation + Surface Tension outer cohesion
                  const pSym = 0.5 * (pi + pressureArr[j]) * q;
                  const npSym = 0.5 * (npi + nearPressureArr[j]) * q * q;
                  const coh = q <= 0.36 ? q * (0.36 - q) * stiffness * stScale * (1 - visc * 0.25) : 0;
                  const net = clamp(pSym + npSym - coh, maxPull, maxPush);
                  fx += rx * invD * net;
                  fy += ry * invD * net * 0.84;
                  fz += rz * invD * net;
                } else {
                  rho += q * q;
                  const pressure = q * stiffness * (rho > restDensity ? 1.18 : 0.58);
                  fx += rx * invD * pressure;
                  fy += ry * invD * pressure * (inUpper ? 0.18 : 0.65);
                  fz += rz * invD * pressure * (inUpper ? 0.35 : 0.85);
                }
                const vBlend = q * (isChSim ? (0.42 + visc * 2.8) : (0.28 + visc * 2.4));
                fx += (vx[j] - vx[i]) * vBlend;
                fy += (vy[j] - vy[i]) * vBlend;
                fz += (vz[j] - vz[i]) * vBlend;
                if (picBlend > 0.005) {
                  avgVx += vx[j] * q;
                  avgVy += vy[j] * q;
                  avgVz += vz[j] * q;
                  wSum += q;
                }
              }
            }
          }
        }
        if (!useDdr) density[i] = rho;
        vx[i] += fx * dt;
        vy[i] += fy * dt;
        vz[i] += fz * dt;
        if (wSum > 1e-4 && picBlend > 0.005) {
          const invW = 1 / wSum;
          const pFactor = Math.min(0.65, picBlend * (liquidMethod === 'apic' ? 1.25 : 0.85) * dt * 12);
          vx[i] += (avgVx * invW - vx[i]) * pFactor;
          vy[i] += (avgVy * invW - vy[i]) * pFactor;
          vz[i] += (avgVz * invW - vz[i]) * pFactor;
        }
      }
    }

    // 3) Integrate forces, gravity, colliders, organic radial splash, soft domain exit & foam
    const primaryFlow = setup.flows[0].cfg;
    const dropOffZ = Number.isFinite(Number(primaryFlow.dropOffZ)) ? Number(primaryFlow.dropOffZ) : null;
    const isChannel = Boolean(primaryFlow.upperChannel && dropOffZ !== null);
    const targetVz = Math.max(4.0, Number(primaryFlow.initVz ?? primaryFlow.flowSpeed ?? 14.0));
    const surfaceY = Number.isFinite(Number(primaryFlow.surfaceY)) ? Number(primaryFlow.surfaceY) : 0.04;
    const customSplashY = Number.isFinite(Number(primaryFlow.splashY)) ? Number(primaryFlow.splashY) : null;
    const activeFloorY = customSplashY !== null ? customSplashY : (floorEnabled ? floorY : null);
    const pad = cellSize * 0.75;

    for (let i = pCount - 1; i >= 0; i--) {
      if (persistLiquid) {
        life[i] = Math.min(maxLife[i] * 0.55, life[i] + dt);
      } else {
        life[i] += dt;
        if (life[i] >= maxLife[i]) {
          removeSwap(i);
          continue;
        }
      }

      let x = px[i], y = py[i], z = pz[i];
      let fvx = 0, fvy = 0, fvz = 0;
      if (fieldWeights.all > 0) {
        for (let k = 0; k < setup.fields.length; k++) {
          const fld = setup.fields[k];
          const kindW = fieldWeights[fld.kind] !== undefined ? fieldWeights[fld.kind] : 1;
          const totalW = fieldWeights.all * kindW;
          if (totalW <= 0) continue;
          const dx = x - fld.cx, dy = y - fld.cy, dz = z - fld.cz;
          const dSq = dx * dx + dy * dy + dz * dz;
          const useMax = fld.useMaxDistance !== false;
          const r = fld.radius;
          if (useMax && dSq > r * r) continue;
          const dist = Math.sqrt(dSq);
          const minDist = Math.max(0, Number(fld.minDistance ?? 0));
          let fall = 1;
          if (useMax) {
            const t = Math.min(1, dist / r);
            const fm = fld.falloff || 'linear';
            fall = fm === 'constant' ? 1 : fm === 'smooth' ? (1 - t) * (1 - t) : 1 - t;
          } else if (minDist > 0 && dist > minDist) {
            fall = minDist / Math.max(dist, minDist);
          }
          const s = fld.strength * fall * totalW;
          const noiseAmt = clamp(fld.noise ?? 0, 0, 1);
          if (fld.kind === 'wind') {
            const nMod = noiseAmt > 0 ? (1 + Math.sin(simTime * 5.1 + x * 1.4 + y * 1.1) * noiseAmt * 0.55) : 1;
            fvx += fld.dx * s * nMod; fvy += fld.dy * s * nMod; fvz += fld.dz * s * nMod;
          } else if (fld.kind === 'gravity' && dist > 0.05) {
            const inv = -s / Math.max(dist, minDist, 0.15);
            fvx += dx * inv; fvy += dy * inv; fvz += dz * inv;
          } else if (fld.kind === 'turbulence') {
            const freq = Math.max(0.2, Number(fld.turbulenceFreq ?? 1.0));
            const ts = s * (1 + noiseAmt * 0.45);
            fvx += Math.sin(y * 1.9 * freq + simTime * 3.1 * freq) * ts;
            fvy += Math.cos(z * 2.1 * freq + simTime * 2.6 * freq) * ts * 0.5;
            fvz += Math.sin(x * 1.7 * freq - simTime * 2.8 * freq) * ts;
          } else if (fld.kind === 'vortex') {
            const tx = fld.uy * dz - fld.uz * dy;
            const ty = fld.uz * dx - fld.ux * dz;
            const tz = fld.ux * dy - fld.uy * dx;
            const tl = Math.hypot(tx, ty, tz);
            if (tl > 1e-4) {
              fvx += (tx / tl) * s; fvy += (ty / tl) * s; fvz += (tz / tl) * s;
            }
          } else if (fld.kind === 'drag') {
            const kd = Math.max(0, Math.abs(s)) * 0.65;
            fvx -= vx[i] * kd; fvy -= vy[i] * kd; fvz -= vz[i] * kd;
          } else if (fld.kind === 'harmonic') {
            const kh = s * 1.25;
            const hd = 0.6 * totalW;
            fvx += -dx * kh - vx[i] * hd * fall;
            fvy += -dy * kh - vy[i] * hd * fall;
            fvz += -dz * kh - vz[i] * hd * fall;
          }
        }
      }

      if (isGasDomain && domainVorticity > 0.01) {
        const swirl = domainVorticity * 2.6;
        fvx += Math.sin(y * 1.9 + simTime * 3.1) * swirl;
        fvz += Math.cos(x * 1.7 - simTime * 2.7) * swirl;
      }
      if (isGasDomain && noiseEnabled && noiseStrength > 0.01) {
        const ns = noiseScale * 1.35;
        const nAmp = noiseStrength * 2.2;
        fvx += (Math.sin(y * ns + simTime * 4.3 + z * ns * 0.7) * Math.cos(x * ns * 0.6)) * nAmp;
        fvy += Math.sin(x * ns * 0.8 + z * ns * 0.8 - simTime * 3.1) * nAmp * 0.45;
        fvz += (Math.cos(x * ns - simTime * 3.9 + y * ns * 0.7) * Math.sin(z * ns * 0.6)) * nAmp;
      }

      // Subtle organic ribbon sway (gentle enough to NEVER pinch or tear the falling waterfall curtain!)
      if (isChannel && z > dropOffZ - 0.8) {
        fvx += Math.sin(y * 0.45 + simTime * 2.6 + z * 0.25) * 0.68;
        fvz += Math.cos(x * 0.42 - simTime * 2.1 + y * 0.22) * 0.38;
      }

      const inUpperNow = isChannel && z < dropOffZ;
      const useGrav = isGasDomain
        ? Math.abs(gravity) * (0.22 + domainBuoyancy * 0.35) * (0.7 + flameRate * 0.3)
        : (inUpperNow ? gravity * 0.08 : gravity) * fieldWeights.gravity;
      const drag = Math.max(0.5, 1 - (0.06 + visArr[i] * 1.1 + (isGasDomain ? 0.28 : 0)) * dt);
      let cvx = (vx[i] + fvx * dt) * drag;
      let cvy = (vy[i] + (useGrav + fvy) * dt) * drag;
      let cvz = (vz[i] + fvz * dt) * drag;

      // Guide effectors (steer flow along effector's up direction)
      if (useGuides && guideWeight > 0) {
        for (let g = 0; g < setup.guides.length; g++) {
          const gd = setup.guides[g];
          const gb = gd.box;
          const gPad = gd.thickness;
          if (
            x >= gb.minX - gPad && x <= gb.maxX + gPad &&
            y >= gb.minY - gPad && y <= gb.maxY + gPad &&
            z >= gb.minZ - gPad && z <= gb.maxZ + gPad
          ) {
            const blend = Math.min(1, dt * 4.5);
            const gStr = gd.strength * guideWeight;
            cvx += (gd.dx * gStr - cvx) * blend;
            cvy += (gd.dy * gStr - cvy) * blend;
            cvz += (gd.dz * gStr - cvz) * blend;
          }
        }
      }

      // Steady river current guidance along upper gorge -> zero clumping, zero empty gaps at crest!
      if (inUpperNow) {
        cvz += (targetVz - cvz) * Math.min(1, dt * 3.8);
        cvx *= Math.max(0, 1 - dt * 1.1);
        // Gentle lateral centering toward slight natural meander so river stays inside rocky gorge
        const targetX = Math.sin(z * 0.08) * 0.7;
        cvx += (targetX - x) * dt * 0.45;
      }

      x += cvx * dt;
      y += cvy * dt;
      z += cvz * dt;

      let curFoam = foam[i] * (1 - dt * (inUpperNow ? 1.45 : 0.42));

      // Crest aeration rim right as water tips over the waterfall ledge
      if (isChannel && z > dropOffZ - 2.2 && z < dropOffZ + 3.0) {
        curFoam = Math.max(curFoam, 0.48);
      }

      if (inUpperNow) {
        if (y < surfaceY) {
          y = surfaceY;
          if (cvy < 0) cvy = 0;
        } else if (y > surfaceY + 0.14) {
          y = surfaceY + 0.14;
          if (cvy > 0) cvy *= 0.15;
        }
      }

      // Active floor / plunge pool bounce -> radial splash fan-out + vivid white aerated foam crown!
      const foamScale = !foamEnabled ? 0 : (domainFoam !== null ? (0.35 + domainFoam * 1.15) : 1.0);
      if (activeFloorY !== null && y < activeFloorY + pad * 0.85) {
        y = activeFloorY + pad * 0.85;
        if (cvy < -1.0) {
          if (foamEnabled) curFoam = Math.min(1, Math.max(curFoam, 0.72 * foamScale));
          cvy = -cvy * (isChannel ? 0.16 : Math.max(0.08, 0.28 - visArr[i] * 0.2));
          const ang = isChannel ? (rng() - 0.5) * Math.PI * 1.1 : rng() * Math.PI * 2;
          const burst = (1.35 + rng() * 2.4) * (1 - visArr[i] * 0.65);
          cvx += Math.sin(ang) * burst;
          cvz += Math.cos(ang) * burst * (isChannel ? 0.65 : 1.0);
          life[i] += isChannel ? 0.22 : 0.04;
        } else {
          if (foamEnabled) curFoam = Math.max(curFoam, (isChannel ? 0.78 : 0.42 * foamScale));
          cvy = 0;
          const slide = Math.max(0.65, 0.94 - visArr[i] * 0.28);
          cvx *= slide;
          cvz *= slide;
          if (!persistLiquid) {
            life[i] += dt * (isChannel ? 2.5 : 0.18);
          }
        }
      }

      // Colliders (padded with Surface Thickness so thin walls never leak fluid!)
      let killedByCollider = false;
      for (let c = 0; c < setup.colliders.length; c++) {
        const col = setup.colliders[c];
        if (col.permeability > 0 && rng() < col.permeability) continue;
        const colPad = pad * 0.65 + (col.thickness || 0);
        const hit = col.sphere
          ? resolvePointAgainstSphere(x, y, z, cvx, cvy, cvz, col.sphere, colPad, col.friction, col.bounce, col.stickiness || 0)
          : resolvePointAgainstBox(x, y, z, cvx, cvy, cvz, col.box, colPad, col.friction, col.bounce, col.stickiness || 0);
        if (hit) {
          if (col.killParticles) { killedByCollider = true; break; }
          x = hit.x; y = hit.y; z = hit.z;
          cvx = hit.vx; cvy = hit.vy; cvz = hit.vz;
          curFoam = Math.min(1, curFoam + (sprayEnabled ? 0.32 : 0.1));
        }
      }
      if (killedByCollider) {
        removeSwap(i);
        continue;
      }

      // Outflows (Blender Flow Behavior: Outflow) drain any particle entering their volume
      let drained = false;
      for (let o = 0; o < setup.outflows.length; o++) {
        const ob = setup.outflows[o].box;
        if (x >= ob.minX && x <= ob.maxX && y >= ob.minY && y <= ob.maxY && z >= ob.minZ && z <= ob.maxZ) {
          drained = true;
          break;
        }
      }
      if (drained) {
        removeSwap(i);
        continue;
      }

      // Domain border collisions (Blender Border Collisions: Left/Right/Front/Back/Top/Bottom)
      if (isChannel) {
        if (x < dom.minX + pad || x > dom.maxX - pad || z > dom.maxZ - pad || z < dom.minZ - pad) {
          removeSwap(i);
          continue;
        }
        if (y < dom.minY + pad) {
          y = dom.minY + pad;
          cvy = Math.abs(cvy) * 0.15;
          curFoam = Math.min(1, curFoam + 0.35);
          life[i] += dt * 3.0;
        }
        if (y > dom.maxY - pad) {
          y = dom.maxY - pad;
          cvy = -Math.abs(cvy) * 0.2;
        }
      } else {
        let exited = false;
        if (x < dom.minX + pad) { if (borders.left) { x = dom.minX + pad; cvx = Math.abs(cvx) * 0.25; } else exited = true; }
        if (x > dom.maxX - pad) { if (borders.right) { x = dom.maxX - pad; cvx = -Math.abs(cvx) * 0.25; } else exited = true; }
        if (z < dom.minZ + pad) { if (borders.back) { z = dom.minZ + pad; cvz = Math.abs(cvz) * 0.25; } else exited = true; }
        if (z > dom.maxZ - pad) { if (borders.front) { z = dom.maxZ - pad; cvz = -Math.abs(cvz) * 0.25; } else exited = true; }
        if (y < dom.minY + pad) { if (borders.bottom) { y = dom.minY + pad; cvy = Math.abs(cvy) * 0.2; if (sprayEnabled) curFoam = Math.min(1, curFoam + 0.4); } else exited = true; }
        if (y > dom.maxY - pad) { if (borders.top) { y = dom.maxY - pad; cvy = -Math.abs(cvy) * 0.2; } else exited = true; }
        if (exited) {
          removeSwap(i);
          continue;
        }
      }

      if (!inUpperNow) {
        const fallSpd = Math.abs(cvy);
        const fBoost = !foamEnabled ? 0 : (domainFoam !== null ? (0.35 + domainFoam * 1.2) : 1.0);
        if (sprayEnabled && fallSpd > (isChannel ? 8.5 : 4.2) && density[i] < restDensity * 1.55) {
          curFoam = Math.min(isChannel ? 0.68 : 0.92, curFoam + dt * (isChannel ? 0.55 : 0.95 * (fBoost || 0.7)));
        }
        if (bubblesEnabled && !isGasDomain && density[i] > restDensity * 1.15 && Math.hypot(cvx, cvy, cvz) > 0.6) {
          curFoam = Math.min(0.88, curFoam + dt * 0.35 * (fBoost || 0.7));
        }
        if (foamEnabled && activeFloorY !== null && y < activeFloorY + 3.8 && z > (dropOffZ ?? -Infinity) + 6.0) {
          curFoam = Math.max(curFoam, isChannel ? 0.86 : 0.74 * fBoost);
        }
      }

      px[i] = x; py[i] = y; pz[i] = z;
      vx[i] = cvx; vy[i] = cvy; vz[i] = cvz;
      foam[i] = curFoam;
    }
  };

  const sY = nx;
  const sZ = nx * ny;
  const frameDt = (1 / fps) * domainTimeScale;
  const subDt = frameDt / effectiveSubsteps;
  let simTime = 0;

  const frames = [];
  let totalTris = 0;
  try {
    // Prewarm so frame 0 settles into organic turbulent flow
    for (let p = 0; p < prewarmFrames; p++) {
      if (signal?.aborted) throw new Error('Horneado cancelado.');
      for (let s = 0; s < effectiveSubsteps; s++) {
        stepSim(subDt, simTime);
        simTime += subDt;
      }
      if (onProgress && (p === 0 || p % 4 === 0 || p === prewarmFrames - 1)) {
        onProgress({ phase: 'prewarm', ratio: (p + 1) / Math.max(1, prewarmFrames + finalFrameCount), frame: 0, totalFrames: finalFrameCount });
        // Yield so browser paints 'Estabilizando…' and stays responsive to Cancel during prewarm
        await new Promise((resolve) => setTimeout(resolve, 0));
        if (signal?.aborted) throw new Error('Horneado cancelado.');
      }
    }

    const edgeMargin = cellSize * 2.8;
    const primaryFlow = setup.flows[0].cfg;
    const dropOffZ = Number.isFinite(Number(primaryFlow.dropOffZ)) ? Number(primaryFlow.dropOffZ) : null;
    const isChannel = Boolean(primaryFlow.upperChannel && dropOffZ !== null);

    for (let f = 0; f < finalFrameCount; f++) {
      if (signal?.aborted) throw new Error('Horneado cancelado.');

      for (let s = 0; s < effectiveSubsteps; s++) {
        stepSim(subDt, simTime);
        simTime += subDt;
      }

      const totalSmooth = isChannel ? 1 : meshSmoothPasses;
      const extraDiffSmooth = domainDiffusion > 0.35 && totalSmooth < 3;
      const iso = isChannel ? 0.40 : (isGasDomain ? 0.34 : 0.48);
      const clearWater = !isChannel && !isGasDomain;
      let meshData;

      if (wasmSession) {
        wasmSession.splatAndSmooth(
          pCount,
          originX, originY, originZ,
          cellSize,
          splatR,
          dom,
          isChannel,
          dropOffZ ?? 0,
          edgeMargin,
          totalSmooth,
          extraDiffSmooth,
          isGasDomain,
          adaptiveDomain,
          adaptiveMargin
        );
        meshData = wasmSession.extractSurfaceNets(
          iso,
          originX, originY, originZ,
          cellSize,
          clearWater
        );
        syncWasmViews();
      } else {
        // Adaptive Domain (Blender gas optimization): crop splatting outside live plume AABB + margin
        let adMinX = 1, adMaxX = nx - 2, adMinY = 1, adMaxY = ny - 2, adMinZ = 1, adMaxZ = nz - 2;
        if (isGasDomain && adaptiveDomain && pCount > 0) {
          let pMinX = Infinity, pMaxX = -Infinity, pMinY = Infinity, pMaxY = -Infinity, pMinZ = Infinity, pMaxZ = -Infinity;
          for (let i = 0; i < pCount; i++) {
            if (px[i] < pMinX) pMinX = px[i];
            if (px[i] > pMaxX) pMaxX = px[i];
            if (py[i] < pMinY) pMinY = py[i];
            if (py[i] > pMaxY) pMaxY = py[i];
            if (pz[i] < pMinZ) pMinZ = pz[i];
            if (pz[i] > pMaxZ) pMaxZ = pz[i];
          }
          adMinX = Math.max(1, Math.floor((pMinX - originX) / cellSize) - adaptiveMargin);
          adMaxX = Math.min(nx - 2, Math.ceil((pMaxX - originX) / cellSize) + adaptiveMargin);
          adMinY = Math.max(1, Math.floor((pMinY - originY) / cellSize) - adaptiveMargin);
          adMaxY = Math.min(ny - 2, Math.ceil((pMaxY - originY) / cellSize) + adaptiveMargin);
          adMinZ = Math.max(1, Math.floor((pMinZ - originZ) / cellSize) - adaptiveMargin);
          adMaxZ = Math.min(nz - 2, Math.ceil((pMaxZ - originZ) / cellSize) + adaptiveMargin);
        }

        // Splat particles with smooth age + domain-edge tapering so ends dissolve organically (never boxy!)
        field.fill(0);
        foamField.fill(0);
        for (let i = 0; i < pCount; i++) {
          const lifeT = life[i] / Math.max(1e-4, maxLife[i]);
          const ageIn = lifeT < 0.08 ? lifeT / 0.08 : 1;
          const ageOut = lifeT > 0.68 ? Math.max(0, 1 - (lifeT - 0.68) / 0.32) : 1;
          const tx = Math.min(px[i] - dom.minX, dom.maxX - px[i]);
          const tz = Math.min(pz[i] - dom.minZ, dom.maxZ - pz[i]);
          const tyTop = dom.maxY - py[i];
          const tyBot = py[i] - dom.minY;
          const edgeFade = isChannel
            ? smoothEdge(0, edgeMargin * 0.95, tx) *
              smoothEdge(0, edgeMargin * 1.1, tz) *
              smoothEdge(0, edgeMargin * 0.65, tyTop) *
              smoothEdge(0, cellSize * 0.9, tyBot)
            : 1.0;
          const pWeight = ageIn * ageOut * edgeFade * (isChannel ? (pz[i] > dropOffZ ? 0.96 : 0.90) : 1.0);
          if (pWeight <= 0.05) continue;

          const gx = (px[i] - originX) / cellSize;
          const gy = (py[i] - originY) / cellSize;
          const gz = (pz[i] - originZ) / cellSize;
          const ix0 = Math.max(adMinX, Math.floor(gx - splatCells));
          const ix1 = Math.min(adMaxX, Math.ceil(gx + splatCells));
          const iy0 = Math.max(adMinY, Math.floor(gy - splatCells));
          const iy1 = Math.min(adMaxY, Math.ceil(gy + splatCells));
          const iz0 = Math.max(adMinZ, Math.floor(gz - splatCells));
          const iz1 = Math.min(adMaxZ, Math.ceil(gz + splatCells));
          const pf = foam[i];

          for (let iz = iz0; iz <= iz1; iz++) {
            const dz = (iz - gz) * cellSize;
            const dz2 = dz * dz;
            const zo = iz * sZ;
            for (let iy = iy0; iy <= iy1; iy++) {
              const dy = (iy - gy) * cellSize;
              const dyz2 = dz2 + dy * dy;
              if (dyz2 >= splatR2) continue;
              const yo = zo + iy * sY;
              for (let ix = ix0; ix <= ix1; ix++) {
                const dx = (ix - gx) * cellSize;
                const d2 = dyz2 + dx * dx;
                if (d2 >= splatR2) continue;
                const w = 1 - d2 / splatR2;
                const k = w * w * pWeight;
                const idx = yo + ix;
                field[idx] += k;
                foamField[idx] += k * pf;
              }
            }
          }
        }

        // Smooth both scalar density and foam fields using Domain Mesh Smooth setting
        for (let sp = 0; sp < totalSmooth; sp++) {
          smoothScalarField(field, fieldTmp, nx, ny, nz);
          smoothScalarField(foamField, fieldTmp, nx, ny, nz);
        }
        if (extraDiffSmooth) {
          smoothScalarField(field, fieldTmp, nx, ny, nz);
        }
        zeroFieldBorder(field, nx, ny, nz);

        meshData = extractSurfaceNetsMesh(
          field,
          foamField,
          nx, ny, nz,
          iso,
          originX, originY, originZ,
          cellSize,
          { colorMode: clearWater ? 'clear_water' : 'waterfall' }
        );
      }

      frames.push(meshData);
      totalTris += meshData.triangleCount;

      if (onFrame) {
        onFrame({
          frame: f,
          totalFrames: finalFrameCount,
          meshData,
          setup,
          coveredFlows,
          fps,
          resolution: effectiveRes,
        });
      }

      if (onProgress || onFrame) {
        if (onProgress) {
          onProgress({
            phase: 'bake',
            ratio: (prewarmFrames + f + 1) / Math.max(1, prewarmFrames + finalFrameCount),
            frame: f + 1,
            totalFrames: finalFrameCount,
            triangles: meshData.triangleCount,
          });
        }
        // Yield to browser paint loop so playback & progress bar stay silky smooth
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    }
  } finally {
    if (wasmSession) {
      wasmSession.dispose();
    }
  }

  let materialHint = null;
  if (opts.inheritMaterial) {
    const matSrcNode = opts.materialSource || setup.flows[0]?.node || setup.owner;
    const srcMat = matSrcNode?.material;
    if (srcMat) {
      const hex = typeof srcMat.color?.getHexString === 'function'
        ? `#${srcMat.color.getHexString()}`
        : (typeof srcMat.color === 'string' ? srcMat.color : null);
      materialHint = {
        color: hex || '#b4d8ff',
        roughness: Number.isFinite(Number(srcMat.roughness)) ? Number(srcMat.roughness) : 0.05,
        metalness: Number.isFinite(Number(srcMat.metalness)) ? Number(srcMat.metalness) : 0.24,
        opacity: Number.isFinite(Number(srcMat.opacity)) ? Math.max(0.1, Math.min(1, Number(srcMat.opacity))) : 0.72,
      };
    }
  }

  return {
    owner: setup.owner,
    sourceMeshes: setup.sourceMeshes,
    coveredFlows,
    keepSourceVisible: Boolean(opts.keepSourceVisible),
    meshEnabled,
    domainType,
    backend: wasmSession ? 'wasm' : 'js',
    materialHint,
    fps,
    frameCount: frames.length,
    duration: frames.length / fps,
    resolution: effectiveRes,
    avgTriangles: Math.round(totalTris / Math.max(1, frames.length)),
    frames,
  };
}

/**
 * Splits a frame's indexed triangle mesh into compact spatial Z-chunks so the renderer's
 * AABB frustum culling draws ONLY the triangles currently visible in the camera!
 */
function buildFrameChunkGeometries(fr, chunkSplits) {
  const numChunks = chunkSplits.length + 1;
  if (numChunks <= 1 || !fr || !fr.vertexCount || !fr.indices?.length) {
    const geo = new Geometry();
    geo.setAttribute('position', fr.positions, 3);
    geo.setAttribute('normal', fr.normals, 3);
    geo.setAttribute('color', fr.colors, 3);
    if (fr.uvs && fr.uvs.length >= fr.vertexCount * 2) {
      geo.setAttribute('uv', fr.uvs, 2);
    }
    geo.setIndex(fr.indices);
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    return [geo];
  }

  const pos = fr.positions;
  const norm = fr.normals;
  const col = fr.colors;
  const idx = fr.indices;
  const buckets = Array.from({ length: numChunks }, () => []);

  for (let k = 0; k < idx.length; k += 3) {
    const a = idx[k], b = idx[k + 1], c = idx[k + 2];
    const cz = (pos[a * 3 + 2] + pos[b * 3 + 2] + pos[c * 3 + 2]) * 0.3333333;
    let bi = numChunks - 1;
    for (let s = 0; s < chunkSplits.length; s++) {
      if (cz < chunkSplits[s]) { bi = s; break; }
    }
    buckets[bi].push(a, b, c);
  }

  const geos = new Array(numChunks);
  const remap = new Int32Array(fr.vertexCount);
  for (let bi = 0; bi < numChunks; bi++) {
    const list = buckets[bi];
    if (!list.length) {
      geos[bi] = null;
      continue;
    }
    remap.fill(-1);
    const hasUvs = Boolean(fr.uvs && fr.uvs.length >= fr.vertexCount * 2);
    const srcUvs = hasUvs ? fr.uvs : null;
    const outPos = [];
    const outNorm = [];
    const outCol = [];
    const outUv = hasUvs ? [] : null;
    const outIdx = [];
    let vc = 0;
    for (let k = 0; k < list.length; k++) {
      const oldI = list[k];
      let ni = remap[oldI];
      if (ni < 0) {
        ni = vc++;
        remap[oldI] = ni;
        const o = oldI * 3;
        outPos.push(pos[o], pos[o + 1], pos[o + 2]);
        outNorm.push(norm[o], norm[o + 1], norm[o + 2]);
        outCol.push(col[o], col[o + 1], col[o + 2]);
        if (hasUvs) {
          const uo = oldI * 2;
          outUv.push(srcUvs[uo], srcUvs[uo + 1]);
        }
      }
      outIdx.push(ni);
    }
    const g = new Geometry();
    g.setAttribute('position', new Float32Array(outPos), 3);
    g.setAttribute('normal', new Float32Array(outNorm), 3);
    g.setAttribute('color', new Float32Array(outCol), 3);
    if (hasUvs) g.setAttribute('uv', new Float32Array(outUv), 2);
    g.setIndex(vc > 65535 ? new Uint32Array(outIdx) : new Uint16Array(outIdx));
    g.computeBoundingBox();
    g.computeBoundingSphere();
    geos[bi] = g;
  }
  return geos;
}

/**
 * Converts raw baked frame arrays into frustum-culled GPU Geometry chunks wrapped in
 * glossy translucent water Meshes. Elongated rivers/waterfalls automatically split into
 * 4 AABB-culled spatial chunks with an 8-frame lazy GPU cache (<1MB VRAM, 0 off-screen tris!).
 */
export function buildBakedFluidRenderObject(bakeData) {
  const frames = bakeData.frames || [];
  const firstFrame = frames[0];
  let chunkSplits = [];
  if (firstFrame && firstFrame.vertexCount > 0) {
    let minZ = Infinity, maxZ = -Infinity;
    const p = firstFrame.positions;
    for (let i = 0; i < firstFrame.vertexCount; i++) {
      const z = p[i * 3 + 2];
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
    const spanZ = maxZ - minZ;
    if (spanZ > 28) {
      chunkSplits = [
        minZ + spanZ * 0.28,
        minZ + spanZ * 0.56,
        minZ + spanZ * 0.78,
      ];
    }
  }
  const numChunks = chunkSplits.length + 1;
  const useLazyCache = numChunks > 1 && frames.length > 24;

  const mh = bakeData.materialHint;
  const material = new StandardMaterial({
    color: mh?.color || '#d8f1ff',
    vertexColors: !mh?.color,
    emissive: '#000000',
    roughness: mh?.roughness ?? 0.025,
    metalness: mh?.metalness ?? 0.35,
    envMapIntensity: mh?.color ? 1.0 : 2.0,
    shininess: mh?.color ? 220 : 320,
    specular: 1.0,
    transparent: (mh?.opacity ?? 0.58) < 0.99,
    opacity: mh?.opacity ?? 0.58,
    depthWrite: true,
    side: 'front',
    fog: true,
  });

  const makeMesh = (name) => {
    const m = new Mesh(new Geometry(), material);
    m.name = name;
    m.castShadow = false; // Translucent water shouldn't cost a second shadow pass on low-end GPUs!
    m.receiveShadow = true;
    m.frustumCulled = true;
    m.userData = {
      isBakedFluidMesh: true,
      useAabbCulling: true,
      pickable: true,
    };
    return m;
  };

  const chunkMeshes = [];
  for (let i = 0; i < numChunks; i++) {
    chunkMeshes.push(makeMesh(numChunks > 1 ? `Líquido Horneado 3D [${i + 1}/${numChunks}]` : 'Líquido Horneado 3D'));
  }
  const mesh = chunkMeshes[0];

  let totalTris = frames.reduce((acc, fr) => acc + (fr.triangleCount || 0), 0);
  const rawFrames = useLazyCache ? frames.slice() : null;
  const eagerGeos = useLazyCache ? null : frames.map((fr) => buildFrameChunkGeometries(fr, chunkSplits));
  const geometries = useLazyCache ? new Array(frames.length) : eagerGeos.map((cg) => cg[0]);

  const lruMap = new Map();
  const MAX_CACHED_FRAMES = 8;
  const getChunkGeos = (idx) => {
    if (!useLazyCache) return eagerGeos[idx];
    if (lruMap.has(idx)) {
      const val = lruMap.get(idx);
      lruMap.delete(idx);
      lruMap.set(idx, val);
      return val;
    }
    const built = buildFrameChunkGeometries(rawFrames[idx], chunkSplits);
    lruMap.set(idx, built);
    if (lruMap.size > MAX_CACHED_FRAMES) {
      const oldestKey = lruMap.keys().next().value;
      const oldest = lruMap.get(oldestKey);
      lruMap.delete(oldestKey);
      if (oldest) {
        for (const g of oldest) g?.dispose?.();
      }
    }
    return built;
  };

  let activeIdx = -1;
  const applyFrame = (idx) => {
    const count = useLazyCache ? rawFrames.length : eagerGeos.length;
    if (!count) return;
    const clampedIdx = ((idx | 0) % count + count) % count;
    if (clampedIdx === activeIdx) return;
    activeIdx = clampedIdx;
    const cGeos = getChunkGeos(clampedIdx);
    if (!cGeos) return;
    for (let i = 0; i < numChunks; i++) {
      const g = cGeos[i];
      const m = chunkMeshes[i];
      if (g) {
        if (m.geometry !== g) m.geometry = g;
        m.visible = true;
      } else {
        m.visible = false;
      }
    }
  };
  applyFrame(0);

  const rawFramesList = frames.slice();
  const bakeMeta = {
    fps: bakeData.fps,
    resolution: bakeData.resolution,
    owner: bakeData.owner || null,
    sourceMeshes: Array.isArray(bakeData.sourceMeshes) ? bakeData.sourceMeshes.slice() : [],
    coveredFlows: Array.isArray(bakeData.coveredFlows) ? bakeData.coveredFlows.slice() : [],
    keepSourceVisible: Boolean(bakeData.keepSourceVisible),
    meshEnabled: bakeData.meshEnabled !== false,
    domainType: bakeData.domainType || 'liquid',
    backend: bakeData.backend || null,
    materialHint: bakeData.materialHint ? { ...bakeData.materialHint } : null,
  };

  const entry = {
    mesh,
    chunkMeshes,
    geometries,
    material,
    fps: bakeData.fps,
    frameCount: frames.length,
    avgTriangles: Math.round(totalTris / Math.max(1, frames.length)),
    resolution: bakeData.resolution,
    sourceMeshes: bakeData.sourceMeshes || [],
    keepSourceVisible: Boolean(bakeData.keepSourceVisible),
    hiddenPrevState: bakeData.keepSourceVisible
      ? []
      : (bakeData.sourceMeshes || []).map((m) => ({ node: m, visible: m.visible !== false })),
    applyFrame,
    getBakeData() {
      return {
        ...bakeMeta,
        frameCount: rawFramesList.length,
        duration: rawFramesList.length / Math.max(1, bakeMeta.fps || 24),
        avgTriangles: entry.avgTriangles,
        meshEnabled: entry.meshEnabled !== false,
        backend: entry.backend || bakeMeta.backend || null,
        frames: rawFramesList.slice(),
      };
    },
    appendFrame(fr) {
      if (!fr) return;
      rawFramesList.push(fr);
      if (useLazyCache) {
        rawFrames.push(fr);
        entry.frameCount = rawFrames.length;
      } else {
        const built = buildFrameChunkGeometries(fr, chunkSplits);
        eagerGeos.push(built);
        geometries.push(built[0]);
        entry.frameCount = eagerGeos.length;
      }
      totalTris += fr.triangleCount || 0;
      entry.avgTriangles = Math.round(totalTris / Math.max(1, entry.frameCount));
    },
    dispose(scene = null) {
      for (const m of chunkMeshes) {
        if (m.parent) m.parent.remove(m);
        else scene?.remove?.(m);
      }
      if (useLazyCache) {
        for (const cg of lruMap.values()) {
          for (const g of cg) g?.dispose?.();
        }
        lruMap.clear();
      } else {
        for (const cg of eagerGeos) {
          for (const g of cg) g?.dispose?.();
        }
      }
      material.dispose?.();
      for (const item of this.hiddenPrevState) {
        if (item.node) item.node.visible = item.visible;
      }
    },
  };
  return entry;
}

const M3DF_MAGIC = [0x4d, 0x33, 0x44, 0x46]; // 'M3DF'

/**
 * Recomputes smooth area-weighted outward vertex normals directly from indexed triangles.
 * (FluidBaker Surface Nets guarantees outward triangle winding.)
 */
function recomputeSmoothNormals(positions, indices, vertCount) {
  const normals = new Float32Array(vertCount * 3);
  const ic = indices.length;
  for (let k = 0; k < ic; k += 3) {
    const i0 = indices[k] * 3;
    const i1 = indices[k + 1] * 3;
    const i2 = indices[k + 2] * 3;
    const e1x = positions[i1] - positions[i0];
    const e1y = positions[i1 + 1] - positions[i0 + 1];
    const e1z = positions[i1 + 2] - positions[i0 + 2];
    const e2x = positions[i2] - positions[i0];
    const e2y = positions[i2 + 1] - positions[i0 + 1];
    const e2z = positions[i2 + 2] - positions[i0 + 2];
    const nx = e1y * e2z - e1z * e2y;
    const ny = e1z * e2x - e1x * e2z;
    const nz = e1x * e2y - e1y * e2x;
    normals[i0] += nx; normals[i0 + 1] += ny; normals[i0 + 2] += nz;
    normals[i1] += nx; normals[i1 + 1] += ny; normals[i1 + 2] += nz;
    normals[i2] += nx; normals[i2 + 1] += ny; normals[i2 + 2] += nz;
  }
  for (let i = 0; i < vertCount; i++) {
    const o = i * 3;
    const len = Math.hypot(normals[o], normals[o + 1], normals[o + 2]);
    if (len > 1e-6) {
      const inv = 1 / len;
      normals[o] *= inv;
      normals[o + 1] *= inv;
      normals[o + 2] *= inv;
    } else {
      normals[o] = 0;
      normals[o + 1] = 1;
      normals[o + 2] = 0;
    }
  }
  return normals;
}

/**
 * Encodes a baked fluid cache into a compact binary Uint8Array (.m3dfluid v2):
 * planar byte-shuffled delta uint16 positions, 1-byte foam factor (reconstructed against
 * the moonlit sapphire palette on decode), zigzag-varint delta indices, and recomputed normals.
 * Typically ~3.2x smaller than naive quantized Float32 after gzip.
 */
export function encodeBakedFluidBinary(bakeData) {
  const frames = bakeData?.frames || [];
  const chunks = [];

  const hdr = new ArrayBuffer(20);
  const hView = new DataView(hdr);
  const hBytes = new Uint8Array(hdr);
  for (let i = 0; i < 4; i++) hBytes[i] = M3DF_MAGIC[i];
  hView.setUint16(4, 2, true); // version 2
  hView.setUint16(6, clamp(bakeData.fps ?? 10, 1, 120) | 0, true);
  hView.setUint32(8, frames.length >>> 0, true);
  hView.setUint16(12, clamp(bakeData.resolution ?? 30, 1, 512) | 0, true);
  hView.setUint16(14, 0, true);
  hView.setUint32(16, (bakeData.avgTriangles ?? 0) >>> 0, true);
  chunks.push(hBytes);

  for (let i = 0; i < frames.length; i++) {
    const fr = frames[i];
    const vc = fr.vertexCount | 0;
    const ic = fr.indices?.length | 0;
    if (vc <= 0) {
      const emptyHdr = new ArrayBuffer(8);
      const ev = new DataView(emptyHdr);
      ev.setUint32(0, 0, true);
      ev.setUint32(4, 0, true);
      chunks.push(new Uint8Array(emptyHdr));
      continue;
    }

    const pos = fr.positions;
    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    for (let v = 0; v < vc; v++) {
      const o = v * 3;
      const x = pos[o], y = pos[o + 1], z = pos[o + 2];
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
      if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
    }

    const sx = 65535 / Math.max(1e-5, maxX - minX);
    const sy = 65535 / Math.max(1e-5, maxY - minY);
    const sz = 65535 / Math.max(1e-5, maxZ - minZ);

    const pxHi = new Uint8Array(vc), pxLo = new Uint8Array(vc);
    const pyHi = new Uint8Array(vc), pyLo = new Uint8Array(vc);
    const pzHi = new Uint8Array(vc), pzLo = new Uint8Array(vc);
    let lx = 0, ly = 0, lz = 0;
    for (let v = 0; v < vc; v++) {
      const o = v * 3;
      const qx = Math.round(clamp((pos[o] - minX) * sx, 0, 65535));
      const qy = Math.round(clamp((pos[o + 1] - minY) * sy, 0, 65535));
      const qz = Math.round(clamp((pos[o + 2] - minZ) * sz, 0, 65535));
      const dx = (qx - lx) & 0xffff;
      const dy = (qy - ly) & 0xffff;
      const dz = (qz - lz) & 0xffff;
      lx = qx; ly = qy; lz = qz;
      pxHi[v] = dx >>> 8; pxLo[v] = dx & 0xff;
      pyHi[v] = dy >>> 8; pyLo[v] = dy & 0xff;
      pzHi[v] = dz >>> 8; pzLo[v] = dz & 0xff;
    }

    // Recover exact normalized foam scalar [0..1] from vertex red channel & normal Y
    const foamU8 = new Uint8Array(vc);
    const col = fr.colors;
    const norm = fr.normals;
    for (let v = 0; v < vc; v++) {
      const o = v * 3;
      const nyv = norm ? norm[o + 1] : 1;
      const edgeGlow = Math.pow(Math.max(0, 1 - Math.abs(nyv)), 2.2) * 0.14;
      const baseR = 0.048 + edgeGlow * 0.28;
      const f = col ? clamp((col[o] - baseR) / Math.max(1e-4, 0.84 - baseR), 0, 1) : 0;
      foamU8[v] = Math.round(f * 255);
    }

    // Zigzag varint delta-encoded triangle indices
    const idx = fr.indices;
    const idxBuf = new Uint8Array(ic * 4);
    let idxLen = 0;
    let prev = 0;
    for (let k = 0; k < ic; k++) {
      const d = (idx[k] | 0) - prev;
      prev = idx[k] | 0;
      let z = d >= 0 ? (d << 1) : ((-d << 1) - 1);
      while (z >= 0x80) {
        idxBuf[idxLen++] = (z & 0x7f) | 0x80;
        z >>>= 7;
      }
      idxBuf[idxLen++] = z;
    }

    const fHdr = new ArrayBuffer(36);
    const fv = new DataView(fHdr);
    fv.setUint32(0, vc >>> 0, true);
    fv.setUint32(4, ic >>> 0, true);
    fv.setFloat32(8, minX, true);
    fv.setFloat32(12, minY, true);
    fv.setFloat32(16, minZ, true);
    fv.setFloat32(20, maxX, true);
    fv.setFloat32(24, maxY, true);
    fv.setFloat32(28, maxZ, true);
    fv.setUint32(32, idxLen >>> 0, true);

    chunks.push(new Uint8Array(fHdr), pxHi, pxLo, pyHi, pyLo, pzHi, pzLo, foamU8, idxBuf.subarray(0, idxLen));
  }

  let totalBytes = 0;
  for (let i = 0; i < chunks.length; i++) totalBytes += chunks[i].byteLength;
  const out = new Uint8Array(totalBytes);
  let off = 0;
  for (let i = 0; i < chunks.length; i++) {
    out.set(chunks[i], off);
    off += chunks[i].byteLength;
  }
  return out;
}

/**
 * Decodes a compact binary .m3dfluid v2 buffer back into a bakeData object ready for PhysicsSystem.setBakedFluid().
 */
export function decodeBakedFluidBinary(input) {
  const bytes = input instanceof Uint8Array
    ? input
    : new Uint8Array(input?.buffer || input, input?.byteOffset || 0, input?.byteLength || input?.length || 0);
  if (bytes.byteLength < 20) {
    throw new Error('Archivo .m3dfluid inválido o incompleto.');
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let off = 0;
  for (let i = 0; i < 4; i++) {
    if (bytes[off++] !== M3DF_MAGIC[i]) {
      throw new Error('Formato de horneado no reconocido (cabecera M3DF).');
    }
  }
  const version = view.getUint16(off, true); off += 2;
  if (version !== 2) {
    throw new Error(`Versión .m3dfluid no compatible: ${version}`);
  }
  const fps = Math.max(1, view.getUint16(off, true)); off += 2;
  const frameCount = view.getUint32(off, true); off += 4;
  const resolution = view.getUint16(off, true); off += 2;
  off += 2; // reserved
  const avgTrianglesHeader = view.getUint32(off, true); off += 4;

  const frames = new Array(frameCount);
  let totalTris = 0;

  for (let i = 0; i < frameCount; i++) {
    const vc = view.getUint32(off, true); off += 4;
    const ic = view.getUint32(off, true); off += 4;
    if (vc <= 0) {
      frames[i] = {
        positions: new Float32Array(0),
        normals: new Float32Array(0),
        colors: new Float32Array(0),
        indices: new Uint16Array(0),
        vertexCount: 0,
        triangleCount: 0,
      };
      continue;
    }

    const minX = view.getFloat32(off, true); off += 4;
    const minY = view.getFloat32(off, true); off += 4;
    const minZ = view.getFloat32(off, true); off += 4;
    const maxX = view.getFloat32(off, true); off += 4;
    const maxY = view.getFloat32(off, true); off += 4;
    const maxZ = view.getFloat32(off, true); off += 4;
    const idxLen = view.getUint32(off, true); off += 4;

    const sx = (maxX - minX) / 65535;
    const sy = (maxY - minY) / 65535;
    const sz = (maxZ - minZ) / 65535;

    const pxHiOff = off; off += vc;
    const pxLoOff = off; off += vc;
    const pyHiOff = off; off += vc;
    const pyLoOff = off; off += vc;
    const pzHiOff = off; off += vc;
    const pzLoOff = off; off += vc;
    const foamOff = off; off += vc;
    const idxStart = off; off += idxLen;

    const positions = new Float32Array(vc * 3);
    let qx = 0, qy = 0, qz = 0;
    for (let v = 0; v < vc; v++) {
      qx = (qx + ((bytes[pxHiOff + v] << 8) | bytes[pxLoOff + v])) & 0xffff;
      qy = (qy + ((bytes[pyHiOff + v] << 8) | bytes[pyLoOff + v])) & 0xffff;
      qz = (qz + ((bytes[pzHiOff + v] << 8) | bytes[pzLoOff + v])) & 0xffff;
      const o = v * 3;
      positions[o] = minX + qx * sx;
      positions[o + 1] = minY + qy * sy;
      positions[o + 2] = minZ + qz * sz;
    }

    const indices = vc > 65535 ? new Uint32Array(ic) : new Uint16Array(ic);
    let pIdx = idxStart;
    let prev = 0;
    for (let k = 0; k < ic; k++) {
      let z = 0;
      let shift = 0;
      while (pIdx < idxStart + idxLen) {
        const b = bytes[pIdx++];
        z |= (b & 0x7f) << shift;
        if ((b & 0x80) === 0) break;
        shift += 7;
      }
      const d = (z & 1) !== 0 ? -((z >>> 1) + 1) : (z >>> 1);
      prev += d;
      indices[k] = prev;
    }

    const normals = recomputeSmoothNormals(positions, indices, vc);
    const colors = new Float32Array(vc * 3);
    const invF = 1 / 255;
    for (let v = 0; v < vc; v++) {
      const o = v * 3;
      const foamSmooth = bytes[foamOff + v] * invF;
      const edgeGlow = Math.pow(Math.max(0, 1 - Math.abs(normals[o + 1])), 2.2) * 0.14;
      const baseR = 0.048 + edgeGlow * 0.28;
      const baseG = 0.165 + edgeGlow * 0.48;
      const baseB = 0.305 + edgeGlow * 0.62;
      colors[o] = baseR + (0.84 - baseR) * foamSmooth;
      colors[o + 1] = baseG + (0.92 - baseG) * foamSmooth;
      colors[o + 2] = baseB + (0.99 - baseB) * foamSmooth;
    }

    const triCount = (ic / 3) | 0;
    totalTris += triCount;
    frames[i] = {
      positions,
      normals,
      colors,
      indices,
      vertexCount: vc,
      triangleCount: triCount,
    };
  }

  return {
    owner: null,
    sourceMeshes: [],
    coveredFlows: [],
    fps,
    frameCount: frames.length,
    duration: frames.length / fps,
    resolution,
    avgTriangles: avgTrianglesHeader || Math.round(totalTris / Math.max(1, frames.length)),
    frames,
  };
}

/**
 * Fetches and decodes a pre-baked .m3dfluid or gzipped .m3dfluid.gz asset for instant 0ms playback.
 */
export async function loadPrebakedFluid(url, { signal = null } = {}) {
  if (typeof fetch !== 'function') {
    throw new Error('fetch no disponible.');
  }
  const resp = await fetch(url, signal ? { signal } : undefined);
  if (!resp.ok) {
    throw new Error(`No se pudo cargar ${url} (${resp.status}).`);
  }
  const rawBuf = new Uint8Array(await resp.arrayBuffer());
  const isGzip = rawBuf.length >= 2 && rawBuf[0] === 0x1f && rawBuf[1] === 0x8b;
  if (!isGzip) {
    return decodeBakedFluidBinary(rawBuf);
  }
  if (typeof DecompressionStream !== 'function') {
    throw new Error('DecompressionStream no disponible para leer .m3dfluid.gz.');
  }
  const ds = new DecompressionStream('gzip');
  const stream = new Blob([rawBuf]).stream().pipeThrough(ds);
  const decompressed = new Uint8Array(await new Response(stream).arrayBuffer());
  return decodeBakedFluidBinary(decompressed);
}
