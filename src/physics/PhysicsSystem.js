import { InstancedMesh } from '../objects/InstancedMesh.js';
import { Mesh } from '../objects/Mesh.js';
import { Geometry } from '../geometry/Geometry.js';
import { BufferAttribute } from '../geometry/BufferAttribute.js';
import { PlaneGeometry } from '../geometry/primitives.js';
import { BasicMaterial } from '../materials/BuiltinMaterials.js';
import { Texture } from '../textures/Texture.js';
import { Vec3 } from '../math/Vec3.js';
import { Quat } from '../math/Quat.js';
import { buildBakedFluidRenderObject } from './FluidBaker.js';

const MAX_FLUID_DROPLETS = 160;
const FIXED_DT = 1 / 60;
const MAX_FRAME_DT = 0.05;
const MAX_SUBSTEPS = 3;
const MAX_DEFORM_VERTICES = 4500;

const QUALITY_PRESETS = {
  low: { dropScale: 0.42, spawnScale: 0.5, spreadPass: false, normalSkip: 2 },
  medium: { dropScale: 0.75, spawnScale: 0.78, spreadPass: true, normalSkip: 1 },
  high: { dropScale: 1.0, spawnScale: 1.0, spreadPass: true, normalSkip: 0 },
};

const _tmpVec = new Vec3();
const _tmpQuat = new Quat();
const _tmpScale = new Vec3();
const _tmpForce = new Vec3();
const _tmpAxis = new Vec3();
const _tmpDir = new Vec3();
const _tmpDelta = new Vec3();
const _upVec = new Vec3(0, 1, 0);

function clamp(v, min, max) {
  const n = Number(v);
  if (!Number.isFinite(n)) return min;
  return n < min ? min : n > max ? max : n;
}

function getPhysicsEntry(node, type) {
  const list = node?.userData?.physics;
  if (!Array.isArray(list)) return null;
  for (let i = 0; i < list.length; i++) {
    const entry = list[i];
    if (entry && entry.type === type && entry.enabled !== false) return entry;
  }
  return null;
}

function hasAnyPhysics(node) {
  const list = node?.userData?.physics;
  if (!Array.isArray(list)) return false;
  for (let i = 0; i < list.length; i++) {
    if (list[i] && list[i].enabled !== false) return true;
  }
  return false;
}

function transformPoint(m, x, y, z, out) {
  out.x = m[0] * x + m[4] * y + m[8] * z + m[12];
  out.y = m[1] * x + m[5] * y + m[9] * z + m[13];
  out.z = m[2] * x + m[6] * y + m[10] * z + m[14];
  return out;
}

function transformDirection(m, x, y, z, out) {
  out.x = m[0] * x + m[4] * y + m[8] * z;
  out.y = m[1] * x + m[5] * y + m[9] * z;
  out.z = m[2] * x + m[6] * y + m[10] * z;
  const len = Math.hypot(out.x, out.y, out.z);
  if (len > 1e-8) {
    out.x /= len;
    out.y /= len;
    out.z /= len;
  } else {
    out.x = 0;
    out.y = -1;
    out.z = 0;
  }
  return out;
}

function createWaterStreakTexture() {
  if (typeof document === 'undefined' || !document.createElement) return null;
  const w = 64;
  const h = 64;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    const dy = (y / (h - 1)) * 2 - 1;
    for (let x = 0; x < w; x++) {
      const dx = (x / (w - 1)) * 2 - 1;
      // Soft elongated mist/streak alpha (zero hard sphere silhouette!)
      const d = Math.hypot(dx * 1.18, dy * 0.92);
      const t = Math.max(0, 1 - Math.min(1, d));
      const soft = t * t * (3 - 2 * t);
      const core = Math.pow(t, 2.2);
      const idx = (y * w + x) * 4;
      img.data[idx] = Math.round(168 + core * 84);
      img.data[idx + 1] = Math.round(206 + core * 48);
      img.data[idx + 2] = Math.round(238 + core * 17);
      img.data[idx + 3] = Math.round(soft * (0.42 + core * 0.48) * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  return new Texture(canvas, {
    colorSpace: 'srgb',
    wrapS: 'clamp',
    wrapT: 'clamp',
  });
}

function createSoftPuffTexture(mode = 'smoke') {
  if (typeof document === 'undefined' || !document.createElement) return null;
  const w = 64;
  const h = 64;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    const dy = (y / (h - 1)) * 2 - 1;
    for (let x = 0; x < w; x++) {
      const dx = (x / (w - 1)) * 2 - 1;
      const d = Math.hypot(dx, dy);
      const t = Math.max(0, 1 - Math.min(1, d));
      const soft = t * t * (3 - 2 * t);
      const core = Math.pow(t, 1.8);
      const idx = (y * w + x) * 4;
      if (mode === 'fire') {
        img.data[idx] = 255;
        img.data[idx + 1] = Math.round(92 + core * 155);
        img.data[idx + 2] = Math.round(14 + core * 115);
        img.data[idx + 3] = Math.round(soft * (0.45 + core * 0.5) * 255);
      } else if (mode === 'fire_smoke') {
        img.data[idx] = Math.round(95 + core * 160);
        img.data[idx + 1] = Math.round(88 + core * 105);
        img.data[idx + 2] = Math.round(84 + core * 28);
        img.data[idx + 3] = Math.round(soft * (0.38 + core * 0.45) * 255);
      } else {
        const g = Math.round(148 + core * 78);
        img.data[idx] = g;
        img.data[idx + 1] = g + 2;
        img.data[idx + 2] = Math.min(255, g + 6);
        img.data[idx + 3] = Math.round(soft * (0.34 + core * 0.36) * 255);
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  return new Texture(canvas, {
    colorSpace: 'srgb',
    wrapS: 'clamp',
    wrapT: 'clamp',
  });
}

function computeWorldBox(node) {
  node.updateWorldMatrix(true, false);
  const m = node.matrixWorld.elements;
  const bb = node.geometry?.getBoundingBox?.();
  if (!bb) {
    const cx = m[12], cy = m[13], cz = m[14];
    const sx = Math.max(0.15, Math.hypot(m[0], m[1], m[2]) * 0.5);
    const sy = Math.max(0.15, Math.hypot(m[4], m[5], m[6]) * 0.5);
    const sz = Math.max(0.15, Math.hypot(m[8], m[9], m[10]) * 0.5);
    return {
      minX: cx - sx, minY: cy - sy, minZ: cz - sz,
      maxX: cx + sx, maxY: cy + sy, maxZ: cz + sz,
      cx, cy, cz, hx: sx, hy: sy, hz: sz,
      radius: Math.max(sx, sy, sz),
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
  const cx = (minX + maxX) * 0.5;
  const cy = (minY + maxY) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  const hx = Math.max(0.05, (maxX - minX) * 0.5);
  const hy = Math.max(0.05, (maxY - minY) * 0.5);
  const hz = Math.max(0.05, (maxZ - minZ) * 0.5);
  return {
    minX, minY, minZ, maxX, maxY, maxZ,
    cx, cy, cz, hx, hy, hz,
    radius: Math.max(hx, hy, hz),
  };
}

function getFieldAcceleration(fields, px, py, pz, time, out, targetType = null, velX = 0, velY = 0, velZ = 0, fieldWeights = null) {
  let fx = 0, fy = 0, fz = 0;
  const allW = fieldWeights ? clamp(fieldWeights.all ?? 1, 0, 5) : 1;
  if (allW <= 0) {
    out.x = 0; out.y = 0; out.z = 0;
    return out;
  }
  for (let i = 0; i < fields.length; i++) {
    const f = fields[i];
    if (targetType && f.affectMask && f.affectMask[targetType] === false) continue;
    const kindW = fieldWeights && fieldWeights[f.kind] !== undefined
      ? clamp(fieldWeights[f.kind], 0, 5)
      : 1;
    const w = allW * kindW;
    if (w <= 0) continue;
    const dx = px - f.cx;
    const dy = py - f.cy;
    const dz = pz - f.cz;
    const distSq = dx * dx + dy * dy + dz * dz;
    const useMax = f.useMaxDistance !== false;
    const r = Math.max(0.25, f.radius);
    if (useMax && distSq > r * r) continue;
    const rawDist = Math.sqrt(distSq);
    const minDist = Math.max(0, Number(f.minDistance ?? 0));
    const dist = Math.max(rawDist, minDist);
    let falloff = 1;
    if (useMax) {
      const t = Math.min(1, rawDist / r);
      const falloffMode = f.falloff || 'linear';
      falloff = falloffMode === 'constant'
        ? 1
        : falloffMode === 'smooth'
          ? (1 - t) * (1 - t)
          : 1 - t;
    } else if (minDist > 0 && rawDist > minDist) {
      falloff = minDist / dist;
    }
    const str = f.strength * falloff * w;
    const noiseAmt = clamp(f.noise ?? 0, 0, 1);

    if (f.kind === 'wind') {
      const nMod = noiseAmt > 0 ? (1 + Math.sin(time * 5.1 + px * 1.4 + py * 1.1) * noiseAmt * 0.55) : 1;
      const ws = str * nMod;
      fx += f.dirX * ws;
      fy += f.dirY * ws;
      fz += f.dirZ * ws;
      if (noiseAmt > 0) {
        const j = Math.abs(str) * noiseAmt * 0.35;
        fx += Math.sin(py * 2.3 + time * 4.2) * j;
        fy += Math.cos(pz * 2.1 + time * 3.7) * j * 0.6;
        fz += Math.sin(px * 1.9 - time * 3.9) * j;
      }
    } else if (f.kind === 'gravity') {
      if (rawDist > 0.05) {
        const effD = Math.max(rawDist, minDist, 0.15);
        const inv = -str / effD;
        fx += dx * inv;
        fy += dy * inv;
        fz += dz * inv;
      }
    } else if (f.kind === 'turbulence') {
      const freq = Math.max(0.2, Number(f.turbulenceFreq ?? 1.0));
      const s = str * 1.15 * (1 + noiseAmt * 0.45);
      fx += Math.sin(py * 2.1 * freq + time * 3.1 * freq) * s;
      fy += Math.cos(pz * 2.3 * freq + time * 2.6 * freq) * s * 0.65;
      fz += Math.sin(px * 1.9 * freq - time * 2.8 * freq) * s;
    } else if (f.kind === 'vortex') {
      const ax = f.upX, ay = f.upY, az = f.upZ;
      const tx = ay * dz - az * dy;
      const ty = az * dx - ax * dz;
      const tz = ax * dy - ay * dx;
      const tLen = Math.hypot(tx, ty, tz);
      if (tLen > 1e-4) {
        const inv = str / tLen;
        fx += tx * inv;
        fy += ty * inv;
        fz += tz * inv;
      }
    } else if (f.kind === 'drag') {
      const k = Math.max(0, Math.abs(str)) * 0.65;
      fx -= velX * k;
      fy -= velY * k;
      fz -= velZ * k;
    } else if (f.kind === 'harmonic') {
      const k = str * 1.25;
      const damp = 0.6 * w;
      fx += -dx * k - velX * damp * falloff;
      fy += -dy * k - velY * damp * falloff;
      fz += -dz * k - velZ * damp * falloff;
    }
  }
  out.x = fx;
  out.y = fy;
  out.z = fz;
  return out;
}

function buildWeldedMeshState(node, pinMode = 'top') {
  const geo = node?.geometry;
  const posAttr = geo?.attributes?.position;
  if (!posAttr?.array || posAttr.count < 3 || posAttr.count > MAX_DEFORM_VERTICES) return null;

  const origPos = new Float32Array(posAttr.array);
  const vCount = posAttr.count;
  const keyToUnique = new Map();
  const vertexToUnique = new Int32Array(vCount);
  const uniqueCoords = [];

  for (let i = 0; i < vCount; i++) {
    const o = i * 3;
    const x = origPos[o], y = origPos[o + 1], z = origPos[o + 2];
    const key = `${Math.round(x * 1000)},${Math.round(y * 1000)},${Math.round(z * 1000)}`;
    let uid = keyToUnique.get(key);
    if (uid === undefined) {
      uid = uniqueCoords.length / 3;
      keyToUnique.set(key, uid);
      uniqueCoords.push(x, y, z);
    }
    vertexToUnique[i] = uid;
  }

  const uCount = uniqueCoords.length / 3;
  const restLocal = new Float32Array(uniqueCoords);
  const curWorld = new Float32Array(uCount * 3);
  const prevWorld = new Float32Array(uCount * 3);
  const velWorld = new Float32Array(uCount * 3);
  const pinned = new Uint8Array(uCount);

  node.updateWorldMatrix(true, false);
  const mw = node.matrixWorld.elements;
  let maxLocalY = -Infinity;
  let minLocalY = Infinity;
  for (let u = 0; u < uCount; u++) {
    const o = u * 3;
    const lx = restLocal[o], ly = restLocal[o + 1], lz = restLocal[o + 2];
    if (ly > maxLocalY) maxLocalY = ly;
    if (ly < minLocalY) minLocalY = ly;
    transformPoint(mw, lx, ly, lz, _tmpVec);
    curWorld[o] = prevWorld[o] = _tmpVec.x;
    curWorld[o + 1] = prevWorld[o + 1] = _tmpVec.y;
    curWorld[o + 2] = prevWorld[o + 2] = _tmpVec.z;
  }

  const heightSpan = Math.max(0.05, maxLocalY - minLocalY);
  let minLocalX = Infinity;
  let maxLocalX = -Infinity;
  for (let u = 0; u < uCount; u++) {
    const lx = restLocal[u * 3];
    if (lx < minLocalX) minLocalX = lx;
    if (lx > maxLocalX) maxLocalX = lx;
  }
  const widthSpan = Math.max(0.05, maxLocalX - minLocalX);

  if (pinMode === 'none') {
    pinned.fill(0);
  } else if (pinMode === 'bottom') {
    const pinThreshold = minLocalY + heightSpan * 0.08;
    for (let u = 0; u < uCount; u++) {
      pinned[u] = restLocal[u * 3 + 1] <= pinThreshold ? 1 : 0;
    }
  } else if (pinMode === 'corners') {
    const yThreshold = maxLocalY - heightSpan * 0.08;
    const xMargin = widthSpan * 0.14;
    let cornerCount = 0;
    for (let u = 0; u < uCount; u++) {
      const lx = restLocal[u * 3];
      const ly = restLocal[u * 3 + 1];
      const isTop = ly >= yThreshold;
      const isSide = lx <= minLocalX + xMargin || lx >= maxLocalX - xMargin;
      if (isTop && isSide) {
        pinned[u] = 1;
        cornerCount++;
      }
    }
    if (cornerCount === 0 && uCount > 0) {
      const pinThreshold = maxLocalY - heightSpan * 0.08;
      for (let u = 0; u < uCount; u++) {
        pinned[u] = restLocal[u * 3 + 1] >= pinThreshold ? 1 : 0;
      }
    }
  } else {
    const pinThreshold = maxLocalY - heightSpan * 0.08;
    let pinnedCount = 0;
    for (let u = 0; u < uCount; u++) {
      if (restLocal[u * 3 + 1] >= pinThreshold) {
        pinned[u] = 1;
        pinnedCount++;
      }
    }
    if (pinnedCount === uCount && uCount > 0) {
      let maxLocalZ = -Infinity;
      let minLocalZ = Infinity;
      for (let u = 0; u < uCount; u++) {
        const lz = restLocal[u * 3 + 2];
        if (lz > maxLocalZ) maxLocalZ = lz;
        if (lz < minLocalZ) minLocalZ = lz;
      }
      const zThreshold = maxLocalZ - Math.max(0.05, maxLocalZ - minLocalZ) * 0.08;
      for (let u = 0; u < uCount; u++) {
        pinned[u] = restLocal[u * 3 + 2] >= zThreshold ? 1 : 0;
      }
    }
  }

  const edgeMap = new Map();
  const edges = [];
  const edgeKinds = [];
  const bendPairs = [];
  const bendSet = new Set();
  const adjSet = new Set();
  const idx = geo.index?.array;
  const triCount = idx ? (idx.length / 3) | 0 : (vCount / 3) | 0;
  const registerEdge = (ua, ub, opp) => {
    if (ua === ub) return;
    const a = ua < ub ? ua : ub;
    const b = ua < ub ? ub : ua;
    const k = a * 65536 + b;
    let rec = edgeMap.get(k);
    if (!rec) {
      const ao = a * 3, bo = b * 3;
      const dist = Math.hypot(
        curWorld[bo] - curWorld[ao],
        curWorld[bo + 1] - curWorld[ao + 1],
        curWorld[bo + 2] - curWorld[ao + 2]
      );
      if (dist <= 1e-5) return;
      rec = { a, b, dist, opp0: opp, opp1: -1 };
      edgeMap.set(k, rec);
      adjSet.add(k);
    } else if (rec.opp1 === -1 && opp !== rec.opp0) {
      rec.opp1 = opp;
    }
  };
  for (let t = 0; t < triCount; t++) {
    const i0 = idx ? idx[t * 3] : t * 3;
    const i1 = idx ? idx[t * 3 + 1] : t * 3 + 1;
    const i2 = idx ? idx[t * 3 + 2] : t * 3 + 2;
    const u0 = vertexToUnique[i0];
    const u1 = vertexToUnique[i1];
    const u2 = vertexToUnique[i2];
    registerEdge(u0, u1, u2);
    registerEdge(u1, u2, u0);
    registerEdge(u2, u0, u1);
  }

  for (const rec of edgeMap.values()) {
    const { a, b, dist, opp0, opp1 } = rec;
    let isShear = 0;
    if (opp0 >= 0 && opp1 >= 0) {
      const ao = a * 3, bo = b * 3, o0 = opp0 * 3, o1 = opp1 * 3;
      const ax0 = curWorld[ao] - curWorld[o0], ay0 = curWorld[ao + 1] - curWorld[o0 + 1], az0 = curWorld[ao + 2] - curWorld[o0 + 2];
      const bx0 = curWorld[bo] - curWorld[o0], by0 = curWorld[bo + 1] - curWorld[o0 + 1], bz0 = curWorld[bo + 2] - curWorld[o0 + 2];
      const l0 = Math.hypot(ax0, ay0, az0) * Math.hypot(bx0, by0, bz0);
      const ax1 = curWorld[ao] - curWorld[o1], ay1 = curWorld[ao + 1] - curWorld[o1 + 1], az1 = curWorld[ao + 2] - curWorld[o1 + 2];
      const bx1 = curWorld[bo] - curWorld[o1], by1 = curWorld[bo + 1] - curWorld[o1 + 1], bz1 = curWorld[bo + 2] - curWorld[o1 + 2];
      const l1 = Math.hypot(ax1, ay1, az1) * Math.hypot(bx1, by1, bz1);
      if (l0 > 1e-6 && l1 > 1e-6) {
        const cos0 = (ax0 * bx0 + ay0 * by0 + az0 * bz0) / l0;
        const cos1 = (ax1 * bx1 + ay1 * by1 + az1 * bz1) / l1;
        // Opposite vertices near 90° indicate a quad diagonal -> shear edge
        if (Math.abs(cos0) < 0.25 && Math.abs(cos1) < 0.25) {
          isShear = 1;
        }
      }
      const pA = opp0 < opp1 ? opp0 : opp1;
      const pB = opp0 < opp1 ? opp1 : opp0;
      const bk = pA * 65536 + pB;
      adjSet.add(bk);
      if (!isShear && !bendSet.has(bk) && !edgeMap.has(bk)) {
        const bDist = Math.hypot(
          curWorld[pB * 3] - curWorld[pA * 3],
          curWorld[pB * 3 + 1] - curWorld[pA * 3 + 1],
          curWorld[pB * 3 + 2] - curWorld[pA * 3 + 2]
        );
        if (bDist > 1e-5) {
          bendSet.add(bk);
          bendPairs.push(pA, pB, bDist);
        }
      }
    }
    edges.push(a, b, dist);
    edgeKinds.push(isShear);
  }

  return {
    origPos,
    vertexToUnique,
    restLocal,
    curWorld,
    prevWorld,
    velWorld,
    pinned,
    edges: new Float32Array(edges),
    edgeKinds: new Uint8Array(edgeKinds),
    bendPairs: new Float32Array(bendPairs),
    adjSet,
    uCount,
    vCount,
    pinMode,
    frameTick: 0,
  };
}

function writeWorldVerticesToMesh(node, state, recomputeNormals = true) {
  const geo = node?.geometry;
  const posAttr = geo?.attributes?.position;
  if (!posAttr?.array) return;
  node.updateWorldMatrix(true, false);
  const inv = node.matrixWorld.clone().invert().elements;
  const arr = posAttr.array;
  const cw = state.curWorld;
  const vToU = state.vertexToUnique;
  for (let i = 0; i < state.vCount; i++) {
    const u = vToU[i] * 3;
    const wx = cw[u], wy = cw[u + 1], wz = cw[u + 2];
    const o = i * 3;
    arr[o] = inv[0] * wx + inv[4] * wy + inv[8] * wz + inv[12];
    arr[o + 1] = inv[1] * wx + inv[5] * wy + inv[9] * wz + inv[13];
    arr[o + 2] = inv[2] * wx + inv[6] * wy + inv[10] * wz + inv[14];
  }
  posAttr.needsUpdate = true;
  if (recomputeNormals && typeof geo.computeNormals === 'function') {
    geo.computeNormals();
  }
  if (typeof geo.computeBoundingBox === 'function') {
    geo.computeBoundingBox();
  }
  if (typeof geo.computeBoundingSphere === 'function') {
    geo.computeBoundingSphere();
  }
}

function resolvePointAgainstBox(px, py, pz, vx, vy, vz, box, radius, friction, bounce, stickiness) {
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

  let nx = 0, ny = 0, nz = 0, pen = dTop;
  ny = 1;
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
    const rest = Math.max(0, bounce * (1 - stickiness));
    const jn = -(1 + rest) * vn;
    rvx += jn * nx;
    rvy += jn * ny;
    rvz += jn * nz;
    const tx = rvx - (rvx * nx + rvy * ny + rvz * nz) * nx;
    const ty = rvy - (rvx * nx + rvy * ny + rvz * nz) * ny;
    const tz = rvz - (rvx * nx + rvy * ny + rvz * nz) * nz;
    const drag = Math.max(0, Math.min(1, friction * 0.65 + stickiness * 0.35));
    rvx -= tx * drag;
    rvy -= ty * drag;
    rvz -= tz * drag;
  }
  return { x: outX, y: outY, z: outZ, vx: rvx, vy: rvy, vz: rvz, hit: true, nx, ny, nz };
}

/**
 * Zero-GC Structure-of-Arrays fluid particle pool (O(1) swap-remove, potato-friendly!)
 */
function createFluidPool(capacity, mesh) {
  const pool = {
    capacity,
    count: 0,
    spawnAcc: 0,
    mesh,
    px: new Float32Array(capacity),
    py: new Float32Array(capacity),
    pz: new Float32Array(capacity),
    vx: new Float32Array(capacity),
    vy: new Float32Array(capacity),
    vz: new Float32Array(capacity),
    life: new Float32Array(capacity),
    maxLife: new Float32Array(capacity),
    size: new Float32Array(capacity),
    splashed: new Uint8Array(capacity),
    grid: new Map(),
    get droplets() {
      const out = [];
      for (let i = 0; i < this.count; i++) {
        out.push({
          x: this.px[i], y: this.py[i], z: this.pz[i],
          vx: this.vx[i], vy: this.vy[i], vz: this.vz[i],
          life: this.life[i], maxLife: this.maxLife[i],
          size: this.size[i], splashed: this.splashed[i] === 1,
        });
      }
      return out;
    },
    spawn(x, y, z, vx, vy, vz, maxLife, size) {
      if (this.count >= this.capacity) return -1;
      const i = this.count++;
      this.px[i] = x; this.py[i] = y; this.pz[i] = z;
      this.vx[i] = vx; this.vy[i] = vy; this.vz[i] = vz;
      this.life[i] = 0;
      this.maxLife[i] = maxLife;
      this.size[i] = size;
      this.splashed[i] = 0;
      return i;
    },
    removeSwap(i) {
      const last = --this.count;
      if (i !== last) {
        this.px[i] = this.px[last];
        this.py[i] = this.py[last];
        this.pz[i] = this.pz[last];
        this.vx[i] = this.vx[last];
        this.vy[i] = this.vy[last];
        this.vz[i] = this.vz[last];
        this.life[i] = this.life[last];
        this.maxLife[i] = this.maxLife[last];
        this.size[i] = this.size[last];
        this.splashed[i] = this.splashed[last];
      }
    },
    clear() {
      this.count = 0;
      this.spawnAcc = 0;
      this.grid.clear();
    },
  };
  return pool;
}

/**
 * Lightweight O(n) spatial-hash dispersion pass (simplified FLIP/SPH spread so droplets
 * fan out organically like real rushing water instead of collapsing into single-file streaks).
 */
function applyFastFluidSpread(pool, cellSize, strength, dt, surfaceTension = 0, picBlend = 0) {
  const n = pool.count;
  if (n < 4 || (strength <= 0.001 && surfaceTension <= 0.001 && picBlend <= 0.001)) return;
  const invCell = 1 / Math.max(0.2, cellSize);
  const grid = pool.grid;
  grid.clear();

  for (let i = 0; i < n; i++) {
    const cx = Math.floor(pool.px[i] * invCell);
    const cy = Math.floor(pool.py[i] * invCell);
    const cz = Math.floor(pool.pz[i] * invCell);
    const key = ((cx + 512) << 20) ^ ((cy + 512) << 10) ^ (cz + 512);
    const prev = grid.get(key);
    if (prev !== undefined) {
      const dx = pool.px[i] - pool.px[prev];
      const dy = pool.py[i] - pool.py[prev];
      const dz = pool.pz[i] - pool.pz[prev];
      const dSq = dx * dx + dy * dy + dz * dz;
      const minD = cellSize * 0.72;
      const maxD = cellSize * 1.15;
      if (dSq > 1e-6 && dSq < maxD * maxD) {
        const d = Math.sqrt(dSq);
        const invD = 1 / d;
        if (d < minD) {
          const push = ((minD - d) * strength * dt) * invD;
          pool.vx[i] += dx * push;
          pool.vy[i] += dy * push * 0.45;
          pool.vz[i] += dz * push;
          pool.vx[prev] -= dx * push;
          pool.vy[prev] -= dy * push * 0.45;
          pool.vz[prev] -= dz * push;
        } else if (surfaceTension > 0.001) {
          // Outer shell cohesion (Mantaflow surface tension)
          const pull = ((d - minD) * surfaceTension * 2.2 * dt) * invD;
          pool.vx[i] -= dx * pull;
          pool.vy[i] -= dy * pull * 0.65;
          pool.vz[i] -= dz * pull;
          pool.vx[prev] += dx * pull;
          pool.vy[prev] += dy * pull * 0.65;
          pool.vz[prev] += dz * pull;
        }
        if (picBlend > 0.005) {
          const blend = Math.min(0.4, picBlend * dt * 8);
          const dvx = (pool.vx[prev] - pool.vx[i]) * blend;
          const dvy = (pool.vy[prev] - pool.vy[i]) * blend;
          const dvz = (pool.vz[prev] - pool.vz[i]) * blend;
          pool.vx[i] += dvx; pool.vy[i] += dvy; pool.vz[i] += dvz;
          pool.vx[prev] -= dvx; pool.vy[prev] -= dvy; pool.vz[prev] -= dvz;
        }
      }
    }
    grid.set(key, i);
  }
}

function alignQuadToVelocity(vx, vy, vz, outQuat) {
  const len = Math.hypot(vx, vy, vz);
  if (len < 1e-4) {
    outQuat.set(0, 0, 0, 1);
    return outQuat;
  }
  const dx = vx / len;
  const dy = vy / len;
  const dz = vz / len;
  const dot = dy; // dot((0,1,0), dir)
  if (dot > 0.999) {
    outQuat.set(0, 0, 0, 1);
  } else if (dot < -0.999) {
    outQuat.set(1, 0, 0, 0);
  } else {
    // cross((0,1,0), dir) = (dz, 0, -dx)
    outQuat.set(dz, 0, -dx, 1 + dot).normalize();
  }
  return outQuat;
}

export class PhysicsSystem {
  constructor() {
    this.running = false;
    this.gravity = -9.8;
    this.floorEnabled = true;
    this.floorY = 0;
    this.timeScale = 1.0;
    this.quality = 'medium'; // 'low' (papa) | 'medium' | 'high'
    this.elapsed = 0;
    this._acc = 0;

    this._snapshots = new WeakMap();
    this._rigidStates = new WeakMap();
    this._clothStates = new WeakMap();
    this._softStates = new WeakMap();
    this._fluidStates = new Map();
    this._bakedFluid = null;
    this._bakedHiddenNodes = new Set();
    this._bakedCoveredFlows = new Set();
    this._sharedDropGeo = null;
    this._sharedStreakTex = null;
    this._sharedWaterMat = null;
    this._sharedSmokeMat = null;
    this._sharedFireMat = null;
    this._sharedFireSmokeMat = null;
    this._listeners = new Set();
    this._snapshotNodes = new Set();
    this._domainMaterialBackups = new Map();
  }

  _buildDomainBoxEdges(mesh) {
    const bb = mesh?.geometry?.getBoundingBox?.();
    const minX = bb ? bb.min.x : -0.5;
    const minY = bb ? bb.min.y : -0.5;
    const minZ = bb ? bb.min.z : -0.5;
    const maxX = bb ? bb.max.x : 0.5;
    const maxY = bb ? bb.max.y : 0.5;
    const maxZ = bb ? bb.max.z : 0.5;
    const sig = `${minX.toFixed(4)},${minY.toFixed(4)},${minZ.toFixed(4)},${maxX.toFixed(4)},${maxY.toFixed(4)},${maxZ.toFixed(4)}`;
    const positions = new Float32Array([
      // Bottom 4 edges
      minX, minY, minZ, maxX, minY, minZ,
      maxX, minY, minZ, maxX, minY, maxZ,
      maxX, minY, maxZ, minX, minY, maxZ,
      minX, minY, maxZ, minX, minY, minZ,
      // Top 4 edges
      minX, maxY, minZ, maxX, maxY, minZ,
      maxX, maxY, minZ, maxX, maxY, maxZ,
      maxX, maxY, maxZ, minX, maxY, maxZ,
      minX, maxY, maxZ, minX, maxY, minZ,
      // Vertical 4 edges
      minX, minY, minZ, minX, maxY, minZ,
      maxX, minY, minZ, maxX, maxY, minZ,
      maxX, minY, maxZ, maxX, maxY, maxZ,
      minX, minY, maxZ, minX, maxY, maxZ,
    ]);
    return { sig, positions };
  }

  _collectDomainMeshes(root) {
    const out = [];
    if (!root) return out;
    const visit = (n) => {
      if (!n) return;
      if (n.userData?.isPhysicsDomainHelper || n.userData?.isPhysicsFluidMesh || n.userData?.isBakedFluidMesh) return;
      if (typeof n.isHelper === 'function' && n.isHelper()) return;
      if (n.isMesh && n.geometry) out.push(n);
      const ch = n.children;
      if (Array.isArray(ch)) {
        for (let i = 0; i < ch.length; i++) visit(ch[i]);
      }
    };
    visit(root);
    return out;
  }

  _restoreDomainMesh(mesh, backup) {
    if (!mesh || !backup) return;
    mesh.castShadow = backup.castShadow;
    mesh.receiveShadow = backup.receiveShadow;
    mesh.pickable = backup.pickable;
    if (mesh.userData) {
      if (backup.hasUserPickable) mesh.userData.pickable = backup.userPickable;
      else delete mesh.userData.pickable;
      if (backup.hasHideFill) mesh.userData.domainHideFill = backup.domainHideFill;
      else delete mesh.userData.domainHideFill;
    }
    if (backup.helper) {
      if (backup.helper.parent) backup.helper.parent.remove(backup.helper);
      backup.helper.geometry?.dispose?.();
      backup.helper.material?.dispose?.();
    }
  }

  syncDomainPreview(node) {
    if (!node) return false;
    const list = node.userData?.physics;
    const domainCfg = Array.isArray(list)
      ? list.find((e) => e && e.type === 'fluid' && e.enabled !== false && e.role === 'domain')
      : null;
    const shouldPreview = Boolean(domainCfg && domainCfg.domainPreview !== false);

    if (shouldPreview) {
      const isConfirmed = Boolean(node.userData?.domainConfirmed);
      const meshes = this._collectDomainMeshes(node);
      let entry = this._domainMaterialBackups.get(node);
      if (!entry || !entry.meshes) {
        entry = {
          nodePickable: node.pickable !== false,
          hasNodeUserPickable: Boolean(node.userData && Object.prototype.hasOwnProperty.call(node.userData, 'pickable')),
          nodeUserPickable: node.userData?.pickable,
          meshes: new Map(),
        };
        this._domainMaterialBackups.set(node, entry);
      }

      // Restore any mesh no longer under node
      const activeSet = new Set(meshes);
      for (const [mNode, mb] of entry.meshes.entries()) {
        if (!activeSet.has(mNode)) {
          this._restoreDomainMesh(mNode, mb);
          entry.meshes.delete(mNode);
        }
      }

      if (!node.userData) node.userData = {};
      node.pickable = !isConfirmed;
      node.userData.pickable = !isConfirmed;

      for (const mesh of meshes) {
        let mb = entry.meshes.get(mesh);
        if (!mb) {
          mb = {
            castShadow: mesh.castShadow !== false,
            receiveShadow: mesh.receiveShadow !== false,
            pickable: mesh.pickable !== false,
            hasUserPickable: Boolean(mesh.userData && Object.prototype.hasOwnProperty.call(mesh.userData, 'pickable')),
            userPickable: mesh.userData?.pickable,
            hasHideFill: Boolean(mesh.userData && Object.prototype.hasOwnProperty.call(mesh.userData, 'domainHideFill')),
            domainHideFill: mesh.userData?.domainHideFill,
            helper: null,
            sig: '',
          };
          entry.meshes.set(mesh, mb);
        }

        if (!mesh.userData) mesh.userData = {};
        mesh.castShadow = false;
        mesh.receiveShadow = false;
        mesh.pickable = !isConfirmed;
        mesh.userData.pickable = !isConfirmed;
        mesh.userData.domainHideFill = true;

        const { sig, positions } = this._buildDomainBoxEdges(mesh);
        if (!mb.helper) {
          const lineGeo = new Geometry();
          lineGeo.setAttribute('position', new BufferAttribute(positions, 3));
          const lineMat = new BasicMaterial({
            color: '#38bdf8',
            fog: false,
            depthTest: true,
            depthWrite: false,
            transparent: true,
            opacity: isConfirmed ? 0.45 : 0.96,
          });
          const helper = new Mesh(lineGeo, lineMat);
          helper.name = 'DomainBoundsHelper';
          helper.drawMode = 'lines';
          helper.frustumCulled = false;
          helper.castShadow = false;
          helper.receiveShadow = false;
          helper.renderOrder = 980;
          helper.pickable = false;
          helper.outline = false;
          helper.exportable = false;
          helper.isHelper = () => true;
          helper.userData = { isPhysicsDomainHelper: true, pickable: false };
          mesh.add(helper);
          mb.helper = helper;
          mb.sig = sig;
        } else {
          if (mb.sig !== sig) {
            mb.helper.geometry.setAttribute('position', new BufferAttribute(positions, 3));
            mb.sig = sig;
          }
          if (mb.helper.material) {
            mb.helper.material.color.set(isConfirmed ? '#7dd3fc' : '#38bdf8');
            mb.helper.material.opacity = isConfirmed ? 0.45 : 0.96;
            mb.helper.material.needsUpdate = true;
          }
          if (mb.helper.parent !== mesh) {
            mesh.add(mb.helper);
          }
        }
      }
      return true;
    }

    const backup = this._domainMaterialBackups.get(node);
    if (backup && backup.meshes) {
      for (const [mNode, mb] of backup.meshes.entries()) {
        this._restoreDomainMesh(mNode, mb);
      }
      node.pickable = backup.nodePickable;
      if (node.userData) {
        if (backup.hasNodeUserPickable) node.userData.pickable = backup.nodeUserPickable;
        else delete node.userData.pickable;
      }
    }
    this._domainMaterialBackups.delete(node);
    return false;
  }

  getBakedHiddenNodes() {
    return this._bakedHiddenNodes;
  }

  /**
   * Mounts a pre-baked 3D volumetric fluid mesh cache into the scene.
   * Replaces flat fluid planes/droplets covered by the bake for ultra-fast 1-draw-call playback!
   */
  setBakedFluid(bakeData, scene) {
    this.clearAllBakedFluids(scene);
    if (!bakeData || !bakeData.frames?.length || !scene) return null;
    const entry = buildBakedFluidRenderObject(bakeData);
    // Hide flat source planes so the real 3D solid liquid mesh stands out cleanly
    for (const item of entry.hiddenPrevState) {
      if (item.node) {
        item.node.visible = false;
        this._bakedHiddenNodes.add(item.node);
      }
    }
    // Suppress live flat droplet quads on every flow node covered by this bake
    for (const fn of (bakeData.coveredFlows || [])) {
      if (fn) {
        this._bakedCoveredFlows.add(fn);
        const fState = this._fluidStates.get(fn);
        if (fState) {
          if (fState.mesh?.parent) fState.mesh.parent.remove(fState.mesh);
          else scene?.remove?.(fState.mesh);
          fState.mesh?.dispose?.();
          fState.clear();
          this._fluidStates.delete(fn);
        }
      }
    }
    const meshes = entry.chunkMeshes || [entry.mesh];
    const showSolidMesh = bakeData.meshEnabled !== false;
    for (const m of meshes) {
      m.visible = showSolidMesh;
      scene.add(m);
    }
    entry.meshEnabled = showSolidMesh;
    entry.backend = bakeData.backend || null;
    this._bakedFluid = entry;
    if (showSolidMesh) this._applyBakedFluidFrame(0);
    this._emitChange();
    return entry;
  }

  appendBakedFluidFrame(frameData) {
    if (!this._bakedFluid || !frameData) return false;
    this._bakedFluid.appendFrame(frameData);
    return true;
  }

  setBakedFluidTime(timeSec) {
    if (!this._bakedFluid) return false;
    this._applyBakedFluidFrame(timeSec);
    return true;
  }

  getBakedFluidSummary() {
    if (!this._bakedFluid) return null;
    return {
      frameCount: this._bakedFluid.frameCount,
      fps: this._bakedFluid.fps,
      avgTriangles: this._bakedFluid.avgTriangles,
      resolution: this._bakedFluid.resolution,
      meshEnabled: this._bakedFluid.meshEnabled !== false,
      backend: this._bakedFluid.backend || null,
    };
  }

  getBakedFluidData() {
    if (!this._bakedFluid || typeof this._bakedFluid.getBakeData !== 'function') return null;
    return this._bakedFluid.getBakeData();
  }

  clearAllBakedFluids(scene = null) {
    if (this._bakedFluid) {
      this._bakedFluid.dispose(scene);
      this._bakedFluid = null;
    }
    this._bakedHiddenNodes.clear();
    this._bakedCoveredFlows.clear();
    this._emitChange();
  }

  _applyBakedFluidFrame(timeSec) {
    const bf = this._bakedFluid;
    if (!bf || !bf.frameCount || bf.meshEnabled === false) return;
    const idx = ((Math.floor(Math.max(0, timeSec) * bf.fps) % bf.frameCount) + bf.frameCount) % bf.frameCount;
    if (typeof bf.applyFrame === 'function') {
      bf.applyFrame(idx);
      return;
    }
    const geo = bf.geometries[idx];
    if (geo && bf.mesh.geometry !== geo) {
      bf.mesh.geometry = geo;
    }
  }

  setQuality(mode) {
    const valid = mode === 'low' || mode === 'high' ? mode : 'medium';
    if (this.quality === valid) return this.quality;
    this.quality = valid;
    this._emitChange();
    return this.quality;
  }

  onChange(fn) {
    if (typeof fn === 'function') this._listeners.add(fn);
    return () => this._listeners.delete(fn);
  }

  _emitChange() {
    for (const fn of this._listeners) {
      try { fn(this); } catch (_) {}
    }
  }

  start(scene = null) {
    if (scene) this._captureSnapshots(scene);
    this.running = true;
    this._emitChange();
  }

  pause() {
    this.running = false;
    this._emitChange();
  }

  toggle(scene = null) {
    if (this.running) this.pause();
    else this.start(scene);
    return this.running;
  }

  _captureSnapshots(scene) {
    if (!scene) return;
    scene.traverse((node) => {
      if (!node || node.userData?.isPhysicsFluidMesh) return;
      if (!hasAnyPhysics(node)) return;
      if (this._snapshots.has(node)) return;
      const snap = {
        px: node.position.x, py: node.position.y, pz: node.position.z,
        qx: node.quaternion.x, qy: node.quaternion.y, qz: node.quaternion.z, qw: node.quaternion.w,
        sx: node.scale.x, sy: node.scale.y, sz: node.scale.z,
        origPos: node.geometry?.attributes?.position?.array
          ? new Float32Array(node.geometry.attributes.position.array)
          : null,
      };
      this._snapshots.set(node, snap);
      this._snapshotNodes.add(node);
    });
  }

  reset(scene = null) {
    this.running = false;
    this.elapsed = 0;
    this._acc = 0;

    for (const node of this._snapshotNodes) {
      const snap = this._snapshots.get(node);
      if (snap) {
        node.position.set(snap.px, snap.py, snap.pz);
        node.quaternion.set(snap.qx, snap.qy, snap.qz, snap.qw);
        node.scale.set(snap.sx, snap.sy, snap.sz);
        if (snap.origPos && node.geometry?.attributes?.position?.array) {
          const arr = node.geometry.attributes.position.array;
          if (arr.length === snap.origPos.length) {
            arr.set(snap.origPos);
            node.geometry.attributes.position.needsUpdate = true;
            node.geometry.computeNormals?.();
            node.geometry.computeBoundingBox?.();
            node.geometry.computeBoundingSphere?.();
          }
        }
        node.updateWorldMatrix?.(true, false);
      }
      this._rigidStates.delete(node);
      this._clothStates.delete(node);
      this._softStates.delete(node);
    }

    this._clearAllFluidHelpers(scene);
    this._applyBakedFluidFrame(0); // Rewind baked fluid to frame 0 without deleting the cache!
    this._snapshots = new WeakMap();
    this._snapshotNodes.clear();
    this._emitChange();
  }

  _clearAllFluidHelpers(scene) {
    for (const [node, fState] of this._fluidStates.entries()) {
      if (fState.mesh) {
        if (fState.mesh.parent) fState.mesh.parent.remove(fState.mesh);
        else scene?.remove?.(fState.mesh);
        fState.mesh.dispose?.();
      }
      fState.clear();
      this._fluidStates.delete(node);
    }
  }

  _ensureFluidAssets() {
    if (!this._sharedDropGeo) {
      // 2-triangle quad instead of 80-triangle sphere -> ~40× lighter on GPU!
      this._sharedDropGeo = new PlaneGeometry(0.42, 0.42);
    }
    if (!this._sharedStreakTex) {
      this._sharedStreakTex = createWaterStreakTexture();
    }
    if (!this._sharedWaterMat) {
      this._sharedWaterMat = new BasicMaterial({
        color: this._sharedStreakTex ? '#e6f4ff' : '#9ad8ff',
        map: this._sharedStreakTex,
        transparent: true,
        opacity: 0.46,
        depthWrite: false,
        side: 'double',
        fog: true,
      });
    }
  }

  _getFluidMaterial(flowType = 'liquid') {
    this._ensureFluidAssets();
    if (flowType === 'smoke') {
      if (!this._sharedSmokeMat) {
        const tex = createSoftPuffTexture('smoke');
        this._sharedSmokeMat = new BasicMaterial({
          color: '#d4d8e0',
          map: tex,
          transparent: true,
          opacity: 0.42,
          depthWrite: false,
          side: 'double',
          fog: true,
        });
      }
      return this._sharedSmokeMat;
    }
    if (flowType === 'fire') {
      if (!this._sharedFireMat) {
        const tex = createSoftPuffTexture('fire');
        this._sharedFireMat = new BasicMaterial({
          color: '#ffaa38',
          map: tex,
          transparent: true,
          opacity: 0.78,
          depthWrite: false,
          side: 'double',
          fog: false,
        });
      }
      return this._sharedFireMat;
    }
    if (flowType === 'fire_smoke') {
      if (!this._sharedFireSmokeMat) {
        const tex = createSoftPuffTexture('fire_smoke');
        this._sharedFireSmokeMat = new BasicMaterial({
          color: '#ffbe70',
          map: tex,
          transparent: true,
          opacity: 0.56,
          depthWrite: false,
          side: 'double',
          fog: true,
        });
      }
      return this._sharedFireSmokeMat;
    }
    return this._sharedWaterMat;
  }

  _getFluidState(node, scene, capacity = MAX_FLUID_DROPLETS, flowType = 'liquid') {
    let fState = this._fluidStates.get(node);
    const mat = this._getFluidMaterial(flowType);
    if (fState) {
      if (fState.mesh && fState.mesh.material !== mat) {
        fState.mesh.material = mat;
      }
      return fState;
    }
    const cap = Math.max(16, Math.min(360, Math.round(capacity) || MAX_FLUID_DROPLETS));
    const mesh = new InstancedMesh(this._sharedDropGeo, mat, cap);
    mesh.count = 0;
    mesh.isParticleMesh = true;
    mesh.isHelper = () => true;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.userData = {
      pickable: false,
      isPhysicsFluidMesh: true,
      physicsOwner: node,
    };
    scene?.add?.(mesh);
    fState = createFluidPool(cap, mesh);
    this._fluidStates.set(node, fState);
    return fState;
  }

  hasActiveSimulation(scene) {
    if (!this.running || !scene) return false;
    if (this._bakedFluid && this._bakedFluid.frameCount > 0) return true;
    let active = false;
    scene.traverse((node) => {
      if (active || node?.userData?.isPhysicsFluidMesh || node?.userData?.isBakedFluidMesh) return;
      if (hasAnyPhysics(node)) active = true;
    });
    return active;
  }

  invalidateClothState(node) {
    if (!node) return;
    const state = this._clothStates.get(node);
    if (state) {
      const posAttr = node.geometry?.attributes?.position;
      if (posAttr?.array && state.origPos && posAttr.array.length === state.origPos.length) {
        posAttr.array.set(state.origPos);
        posAttr.needsUpdate = true;
        node.geometry.computeNormals?.();
        node.geometry.computeBoundingSphere?.();
        node.geometry.computeBoundingBox?.();
      }
      this._clothStates.delete(node);
    }
  }

  invalidateSoftState(node) {
    if (!node) return;
    const state = this._softStates.get(node);
    if (state) {
      const posAttr = node.geometry?.attributes?.position;
      if (posAttr?.array && state.origPos && posAttr.array.length === state.origPos.length) {
        posAttr.array.set(state.origPos);
        posAttr.needsUpdate = true;
        node.geometry.computeNormals?.();
        node.geometry.computeBoundingSphere?.();
        node.geometry.computeBoundingBox?.();
      }
      this._softStates.delete(node);
    }
  }

  hasFluidInScene(scene) {
    if (!scene) return false;
    if (this._bakedFluid && this._bakedFluid.frameCount > 0) return true;
    let found = false;
    scene.traverse((node) => {
      if (found || node?.userData?.isPhysicsFluidMesh || node?.userData?.isBakedFluidMesh) return;
      const list = node?.userData?.physics;
      if (!Array.isArray(list)) return;
      for (let i = 0; i < list.length; i++) {
        if (list[i]?.type === 'fluid') {
          found = true;
          return;
        }
      }
    });
    return found;
  }

  step(scene, rawDt, { draggingNodes = null } = {}) {
    if (!this.running || !scene) return false;
    const scale = clamp(this.timeScale ?? 1, 0.1, 3.0);
    const clampedDt = clamp(rawDt, 0, MAX_FRAME_DT) * scale;
    if (clampedDt <= 0) return false;

    this._captureSnapshots(scene);
    this._acc += clampedDt;
    let steps = 0;
    let stepped = false;

    while (this._acc >= FIXED_DT && steps < MAX_SUBSTEPS) {
      this._stepFixed(scene, FIXED_DT, draggingNodes);
      this._acc -= FIXED_DT;
      this.elapsed += FIXED_DT;
      steps++;
      stepped = true;
    }
    if (steps === 0 && this._acc > 0) {
      this._stepFixed(scene, this._acc, draggingNodes);
      this.elapsed += this._acc;
      this._acc = 0;
      stepped = true;
    }

    return stepped;
  }

  _stepFixed(scene, dt, draggingNodes) {
    const q = QUALITY_PRESETS[this.quality] || QUALITY_PRESETS.medium;
    const rigidNodes = [];
    const colliders = [];
    const fluidFlows = [];
    const fluidOutflows = [];
    const fluidGuides = [];
    const fluidDomains = [];
    const clothNodes = [];
    const softNodes = [];
    const fields = [];
    const particleEmitters = [];
    const activeFluidOwners = new Set();

    scene.traverse((node) => {
      if (!node || node.visible === false || node.userData?.isPhysicsFluidMesh || node.userData?.isBakedFluidMesh || node.userData?.isPhysicsDomainHelper) return;
      if (node.isParticleEmitter) {
        particleEmitters.push(node);
      }
      const list = node.userData?.physics;
      if (!Array.isArray(list) || !list.length) return;

      for (let i = 0; i < list.length; i++) {
        const cfg = list[i];
        if (!cfg || cfg.enabled === false) continue;

        if (cfg.type === 'collision') {
          const box = computeWorldBox(node);
          colliders.push({
            node,
            box,
            friction: clamp(cfg.friction ?? 0.5, 0, 1),
            damping: clamp(cfg.damping ?? 0.35, 0, 1),
            stickiness: clamp(cfg.stickiness ?? 0, 0, 1),
            thickness: clamp(cfg.thickness ?? 0, 0, 1),
            permeability: clamp(cfg.permeability ?? 0, 0, 1),
            killParticles: Boolean(cfg.killParticles),
            particleDamping: clamp(cfg.particleDamping ?? cfg.damping ?? 0.35, 0, 1),
            particleRandom: clamp(cfg.particleRandom ?? 0, 0, 1),
          });
        } else if (cfg.type === 'rigidbody') {
          rigidNodes.push({ node, cfg });
        } else if (cfg.type === 'fluid') {
          if (cfg.role === 'domain') {
            fluidDomains.push({ node, cfg, box: computeWorldBox(node) });
            this.syncDomainPreview(node);
          } else if (cfg.role === 'effector') {
            if (cfg.useEffector === false) continue;
            const box = computeWorldBox(node);
            const thickness = clamp(cfg.thickness ?? 0, 0, 1);
            if ((cfg.effectorType || 'collision') === 'guide') {
              node.updateWorldMatrix(true, false);
              transformDirection(node.matrixWorld.elements, 0, 1, 0, _tmpAxis);
              const velMul = clamp(cfg.guideVelocity ?? 1.0, 0.1, 3.0);
              fluidGuides.push({
                node,
                box,
                thickness,
                dirX: _tmpAxis.x,
                dirY: _tmpAxis.y,
                dirZ: _tmpAxis.z,
                strength: clamp((cfg.guideStrength ?? 6) * velMul, 0.2, 45),
              });
            } else {
              colliders.push({
                node,
                box,
                friction: clamp(cfg.friction ?? cfg.viscosity ?? 0.2, 0, 1),
                damping: 0.45,
                stickiness: clamp(cfg.stickiness ?? 0, 0, 1),
                bounce: clamp(cfg.bounce ?? 0.25, 0, 1),
                thickness,
              });
            }
          } else if (cfg.flowBehavior === 'outflow') {
            if (cfg.useFlow === false) continue;
            fluidOutflows.push({ node, cfg, box: computeWorldBox(node) });
          } else {
            if (cfg.useFlow === false) continue;
            // Zero-CPU GPU UV scroll on textured fluid sheets with wrapT: 'repeat'
            const matMap = node.material?.map;
            if (matMap && matMap.wrapT === 'repeat') {
              const spd = Number(cfg.scrollSpeed ?? cfg.flowSpeed ?? 2.5);
              const nextY = (matMap.offset.y - spd * 0.08 * dt) % 1;
              matMap.offset.y = nextY < 0 ? nextY + 1 : nextY;
            }
            if (!cfg.scrollOnly && !this._bakedCoveredFlows.has(node)) {
              fluidFlows.push({ node, cfg });
              activeFluidOwners.add(node);
            }
          }
        } else if (cfg.type === 'cloth' && node.isMesh) {
          clothNodes.push({ node, cfg });
        } else if (cfg.type === 'softbody' && node.isMesh) {
          softNodes.push({ node, cfg });
        } else if (cfg.type === 'force') {
          node.updateWorldMatrix(true, false);
          const m = node.matrixWorld.elements;
          transformDirection(m, 1, 0, 0, _tmpDir);
          transformDirection(m, 0, 1, 0, _tmpAxis);
          fields.push({
            kind: cfg.kind || 'wind',
            strength: Number(cfg.strength ?? 5),
            radius: Math.max(0.25, Number(cfg.radius ?? 4)),
            useMaxDistance: cfg.useMaxDistance !== false,
            minDistance: Math.max(0, Number(cfg.minDistance ?? 0)),
            noise: clamp(cfg.noise ?? 0, 0, 1),
            turbulenceFreq: Math.max(0.2, Number(cfg.turbulenceFreq ?? 1.0)),
            falloff: cfg.falloff || 'linear',
            affectMask: {
              rigidbody: cfg.affectRigid !== false,
              fluid: cfg.affectFluid !== false,
              cloth: cfg.affectCloth !== false,
              softbody: cfg.affectSoft !== false,
              particles: cfg.affectParticles !== false,
            },
            cx: m[12], cy: m[13], cz: m[14],
            dirX: _tmpDir.x, dirY: _tmpDir.y, dirZ: _tmpDir.z,
            upX: _tmpAxis.x, upY: _tmpAxis.y, upZ: _tmpAxis.z,
          });
        }
      }
    });

    for (const [owner, fState] of this._fluidStates.entries()) {
      if (!activeFluidOwners.has(owner)) {
        if (fState.mesh?.parent) fState.mesh.parent.remove(fState.mesh);
        fState.mesh?.dispose?.();
        this._fluidStates.delete(owner);
      }
    }

    const isDragged = (node) => Boolean(draggingNodes && draggingNodes.has(node));

    this._stepRigidBodies(rigidNodes, colliders, fields, dt, isDragged);
    this._stepFluids(fluidFlows, fluidDomains, fluidOutflows, fluidGuides, colliders, fields, scene, dt, q);
    this._stepCloth(clothNodes, colliders, fields, dt, isDragged, q);
    this._stepSoftBodies(softNodes, colliders, fields, dt, isDragged, q);
    this._applyToParticleEmitters(particleEmitters, colliders, fields, dt);
    if (this._bakedFluid) {
      this._applyBakedFluidFrame(this.elapsed);
    }
  }

  _stepRigidBodies(rigidNodes, colliders, fields, dt, isDragged) {
    const activeBoxes = [];

    for (let i = 0; i < rigidNodes.length; i++) {
      const { node, cfg } = rigidNodes[i];
      let st = this._rigidStates.get(node);
      if (!st) {
        st = {
          vx: 0, vy: 0, vz: 0,
          wx: 0, wy: 0, wz: 0,
          initApplied: false,
          sleeping: Boolean(cfg.startDeactivated),
          lastX: node.position.x,
          lastY: node.position.y,
          lastZ: node.position.z,
        };
        this._rigidStates.set(node, st);
      }

      const mode = cfg.mode || 'dynamic';
      const box = computeWorldBox(node);
      const margin = Math.max(0, Number(cfg.collisionMargin ?? 0));

      if (mode !== 'dynamic' || isDragged(node)) {
        if (mode === 'kinematic' || isDragged(node)) {
          const invDt = dt > 1e-5 ? 1 / dt : 0;
          st.vx = (node.position.x - st.lastX) * invDt;
          st.vy = (node.position.y - st.lastY) * invDt;
          st.vz = (node.position.z - st.lastZ) * invDt;
        } else {
          st.vx = st.vy = st.vz = 0;
        }
        st.wx = st.wy = st.wz = 0;
        st.lastX = node.position.x;
        st.lastY = node.position.y;
        st.lastZ = node.position.z;
        activeBoxes.push({ node, cfg, st, box, mass: 1e6, isDynamic: false, margin });
        continue;
      }

      const mass = Math.max(0.1, Number(cfg.mass ?? 1));
      const friction = clamp(cfg.friction ?? 0.5, 0, 1);
      const bounce = clamp(cfg.restitution ?? 0.25, 0, 1);
      const gravityScale = clamp(cfg.gravityScale ?? 1, -2, 3);
      const linearDamp = clamp(cfg.linearDamping ?? 0.12, 0, 5);
      const angularDamp = clamp(cfg.angularDamping ?? 0.12, 0, 5);
      const freezeX = Boolean(cfg.freezeX);
      const freezeY = Boolean(cfg.freezeY);
      const freezeZ = Boolean(cfg.freezeZ);

      if (!st.initApplied) {
        st.initApplied = true;
        if (cfg.useInitialVelocity) {
          st.vx = Number(cfg.initVx ?? 0);
          st.vy = Number(cfg.initVy ?? 0);
          st.vz = Number(cfg.initVz ?? 0);
          if (Math.hypot(st.vx, st.vy, st.vz) > 0.01) st.sleeping = false;
        }
      }

      getFieldAcceleration(fields, box.cx, box.cy, box.cz, this.elapsed, _tmpForce, 'rigidbody', st.vx, st.vy, st.vz);
      if (st.sleeping) {
        if (Math.hypot(_tmpForce.x, _tmpForce.y, _tmpForce.z) > 0.25) {
          st.sleeping = false;
        } else {
          st.lastX = node.position.x;
          st.lastY = node.position.y;
          st.lastZ = node.position.z;
          activeBoxes.push({ node, cfg, st, box, mass, isDynamic: true, margin });
          continue;
        }
      }

      if (!freezeX) st.vx += (_tmpForce.x / mass) * dt; else st.vx = 0;
      if (!freezeY) st.vy += (this.gravity * gravityScale + _tmpForce.y / mass) * dt; else st.vy = 0;
      if (!freezeZ) st.vz += (_tmpForce.z / mass) * dt; else st.vz = 0;

      const airDamp = Math.max(0, 1 - linearDamp * dt);
      const rotDamp = Math.max(0, 1 - angularDamp * dt);
      st.vx *= airDamp;
      st.vy *= airDamp;
      st.vz *= airDamp;
      st.wx *= rotDamp;
      st.wy *= rotDamp;
      st.wz *= rotDamp;

      let nx = node.position.x + (freezeX ? 0 : st.vx * dt);
      let ny = node.position.y + (freezeY ? 0 : st.vy * dt);
      let nz = node.position.z + (freezeZ ? 0 : st.vz * dt);
      let curMinY = box.minY - margin + (freezeY ? 0 : st.vy * dt);

      if (this.floorEnabled && curMinY < this.floorY) {
        const push = this.floorY - curMinY;
        ny += freezeY ? 0 : push;
        if (st.vy < 0) {
          const prevVy = st.vy;
          const nextVy = Math.abs(prevVy) > 0.25 ? -prevVy * bounce : 0;
          const jn = (nextVy - prevVy) * mass;
          st.vy = nextVy;
          const slide = Math.max(0, 1 - friction * 0.22);
          const dvx = st.vx * (slide - 1);
          const dvz = st.vz * (slide - 1);
          st.vx += dvx;
          st.vz += dvz;
          // Angular impulse from friction against floor + slight settling torque for boxes
          if (cfg.shape !== 'sphere') {
            const invI = 1 / Math.max(0.05, mass * (box.hx * box.hx + box.hy * box.hy + box.hz * box.hz) / 3);
            const rx = 0, ry = -box.hy, rz = 0;
            const jx = dvx * mass, jz = dvz * mass;
            st.wx += (ry * jz - rz * jn) * invI * 0.35;
            st.wz += (rx * jn - ry * jx) * invI * 0.35;
            // Gentle box-rest alignment torque toward flat face when nearly stationary
            const tiltX = node.quaternion.x, tiltZ = node.quaternion.z;
            if (Math.abs(nextVy) < 0.6 && (Math.abs(tiltX) > 0.01 || Math.abs(tiltZ) > 0.01)) {
              st.wx *= 0.85;
              st.wz *= 0.85;
            }
          } else {
            st.wx *= slide;
            st.wy *= slide;
            st.wz *= slide;
          }
        }
      }

      node.position.set(nx, ny, nz);
      node.updateWorldMatrix(true, false);
      const updatedBox = computeWorldBox(node);

      for (let c = 0; c < colliders.length; c++) {
        const col = colliders[c];
        if (col.node === node) continue;
        if (col.permeability >= 0.99) continue;
        const r = (cfg.shape === 'sphere' ? updatedBox.radius : Math.min(updatedBox.hx, updatedBox.hy, updatedBox.hz)) + (col.thickness || 0) + margin;
        const hit = resolvePointAgainstBox(
          updatedBox.cx, updatedBox.cy, updatedBox.cz,
          st.vx, st.vy, st.vz,
          col.box, r,
          Math.max(friction, col.friction),
          bounce * (1 - col.damping * 0.5),
          col.stickiness
        );
        if (hit) {
          const oldVx = st.vx, oldVy = st.vy, oldVz = st.vz;
          if (!freezeX) node.position.x += hit.x - updatedBox.cx;
          if (!freezeY) node.position.y += hit.y - updatedBox.cy;
          if (!freezeZ) node.position.z += hit.z - updatedBox.cz;
          if (!freezeX) st.vx = hit.vx;
          if (!freezeY) st.vy = hit.vy;
          if (!freezeZ) st.vz = hit.vz;
          // Torque from off-center obstacle contact
          const jx = (st.vx - oldVx) * mass;
          const jy = (st.vy - oldVy) * mass;
          const jz = (st.vz - oldVz) * mass;
          const invI = cfg.shape === 'sphere'
            ? 2.5 / Math.max(0.05, mass * updatedBox.radius * updatedBox.radius)
            : 3 / Math.max(0.05, mass * (updatedBox.hx * updatedBox.hx + updatedBox.hy * updatedBox.hy + updatedBox.hz * updatedBox.hz));
          const leverX = -hit.nx * updatedBox.hx;
          const leverY = -hit.ny * updatedBox.hy;
          const leverZ = -hit.nz * updatedBox.hz;
          st.wx += (leverY * jz - leverZ * jy) * invI * 0.3;
          st.wy += (leverZ * jx - leverX * jz) * invI * 0.3;
          st.wz += (leverX * jy - leverY * jx) * invI * 0.3;
        }
      }

      const speedSq = st.vx * st.vx + st.vz * st.vz;
      if (speedSq > 0.05 && cfg.shape === 'sphere') {
        const invR = 1 / Math.max(0.15, updatedBox.radius);
        st.wx = st.vz * invR * 0.45;
        st.wz = -st.vx * invR * 0.45;
      }
      if (Math.abs(st.wx) + Math.abs(st.wy) + Math.abs(st.wz) > 1e-4) {
        const ang = Math.hypot(st.wx, st.wy, st.wz) * dt;
        if (ang > 1e-6) {
          const len = Math.hypot(st.wx, st.wy, st.wz);
          _tmpAxis.set(st.wx / len, st.wy / len, st.wz / len);
          _tmpQuat.setFromAxisAngle(_tmpAxis, ang);
          node.quaternion.premultiply(_tmpQuat).normalize();
        }
      }

      st.lastX = node.position.x;
      st.lastY = node.position.y;
      st.lastZ = node.position.z;
      node.updateWorldMatrix(true, false);
      activeBoxes.push({
        node, cfg, st,
        box: computeWorldBox(node),
        mass,
        isDynamic: true,
        margin,
      });
    }

    for (let i = 0; i < activeBoxes.length; i++) {
      const a = activeBoxes[i];
      for (let j = i + 1; j < activeBoxes.length; j++) {
        const b = activeBoxes[j];
        if (!a.isDynamic && !b.isDynamic) continue;
        const mSum = a.margin + b.margin;
        let nx = 0, ny = 0, nz = 0, pen = 0;

        const aIsSphere = a.cfg.shape === 'sphere';
        const bIsSphere = b.cfg.shape === 'sphere';
        let contactX = (a.box.cx + b.box.cx) * 0.5;
        let contactY = (a.box.cy + b.box.cy) * 0.5;
        let contactZ = (a.box.cz + b.box.cz) * 0.5;

        if (aIsSphere && bIsSphere) {
          const dx = a.box.cx - b.box.cx;
          const dy = a.box.cy - b.box.cy;
          const dz = a.box.cz - b.box.cz;
          const dist = Math.hypot(dx, dy, dz);
          const minD = a.box.radius + b.box.radius + mSum;
          if (dist >= minD) continue;
          pen = minD - dist;
          if (dist > 1e-5) {
            nx = dx / dist; ny = dy / dist; nz = dz / dist;
          } else {
            nx = 0; ny = 1; nz = 0;
          }
          contactX = b.box.cx + nx * b.box.radius;
          contactY = b.box.cy + ny * b.box.radius;
          contactZ = b.box.cz + nz * b.box.radius;
        } else if (aIsSphere !== bIsSphere) {
          const sph = aIsSphere ? a : b;
          const bx = aIsSphere ? b : a;
          const cx = clamp(sph.box.cx, bx.box.minX, bx.box.maxX);
          const cy = clamp(sph.box.cy, bx.box.minY, bx.box.maxY);
          const cz = clamp(sph.box.cz, bx.box.minZ, bx.box.maxZ);
          const dx = sph.box.cx - cx;
          const dy = sph.box.cy - cy;
          const dz = sph.box.cz - cz;
          const dist = Math.hypot(dx, dy, dz);
          const minD = sph.box.radius + mSum;
          if (dist >= minD) continue;
          pen = minD - dist;
          if (dist > 1e-5) {
            nx = dx / dist; ny = dy / dist; nz = dz / dist;
          } else {
            nx = 0; ny = 1; nz = 0;
          }
          // Normal must point from B to A
          if (!aIsSphere) { nx = -nx; ny = -ny; nz = -nz; }
          contactX = cx; contactY = cy; contactZ = cz;
        } else {
          const ox = Math.min(a.box.maxX, b.box.maxX) - Math.max(a.box.minX, b.box.minX) + mSum;
          const oy = Math.min(a.box.maxY, b.box.maxY) - Math.max(a.box.minY, b.box.minY) + mSum;
          const oz = Math.min(a.box.maxZ, b.box.maxZ) - Math.max(a.box.minZ, b.box.minZ) + mSum;
          if (ox <= 0 || oy <= 0 || oz <= 0) continue;
          pen = oy;
          ny = a.box.cy >= b.box.cy ? 1 : -1;
          if (ox < pen) { pen = ox; nx = a.box.cx >= b.box.cx ? 1 : -1; ny = 0; nz = 0; }
          if (oz < pen) { pen = oz; nx = 0; ny = 0; nz = a.box.cz >= b.box.cz ? 1 : -1; }
          contactX = (Math.max(a.box.minX, b.box.minX) + Math.min(a.box.maxX, b.box.maxX)) * 0.5;
          contactY = (Math.max(a.box.minY, b.box.minY) + Math.min(a.box.maxY, b.box.maxY)) * 0.5;
          contactZ = (Math.max(a.box.minZ, b.box.minZ) + Math.min(a.box.maxZ, b.box.maxZ)) * 0.5;
        }

        const invA = a.isDynamic ? 1 / a.mass : 0;
        const invB = b.isDynamic ? 1 / b.mass : 0;
        const invSum = invA + invB;
        if (invSum <= 0) continue;

        a.st.sleeping = false;
        b.st.sleeping = false;

        const sepA = (invA / invSum) * pen;
        const sepB = (invB / invSum) * pen;
        if (a.isDynamic) {
          if (!a.cfg.freezeX) a.node.position.x += nx * sepA;
          if (!a.cfg.freezeY) a.node.position.y += ny * sepA;
          if (!a.cfg.freezeZ) a.node.position.z += nz * sepA;
        }
        if (b.isDynamic) {
          if (!b.cfg.freezeX) b.node.position.x -= nx * sepB;
          if (!b.cfg.freezeY) b.node.position.y -= ny * sepB;
          if (!b.cfg.freezeZ) b.node.position.z -= nz * sepB;
        }

        const rvx = a.st.vx - b.st.vx;
        const rvy = a.st.vy - b.st.vy;
        const rvz = a.st.vz - b.st.vz;
        const vn = rvx * nx + rvy * ny + rvz * nz;
        if (vn < 0) {
          const rest = Math.min(
            clamp(a.cfg.restitution ?? 0.25, 0, 1),
            clamp(b.cfg.restitution ?? 0.25, 0, 1)
          );
          const jImp = (-(1 + rest) * vn) / invSum;
          const jx = jImp * nx, jy = jImp * ny, jz = jImp * nz;
          if (a.isDynamic) {
            if (!a.cfg.freezeX) a.st.vx += jx * invA;
            if (!a.cfg.freezeY) a.st.vy += jy * invA;
            if (!a.cfg.freezeZ) a.st.vz += jz * invA;
          }
          if (b.isDynamic) {
            if (!b.cfg.freezeX) b.st.vx -= jx * invB;
            if (!b.cfg.freezeY) b.st.vy -= jy * invB;
            if (!b.cfg.freezeZ) b.st.vz -= jz * invB;
          }
          // Lever-arm angular impulse (r × J / I) + tangential friction
          const fric = Math.max(clamp(a.cfg.friction ?? 0.5, 0, 1), clamp(b.cfg.friction ?? 0.5, 0, 1));
          const tx = rvx - vn * nx;
          const ty = rvy - vn * ny;
          const tz = rvz - vn * nz;
          const tDrag = fric * 0.35;
          if (a.isDynamic) {
            if (!a.cfg.freezeX) a.st.vx -= tx * tDrag * (invA / invSum);
            if (!a.cfg.freezeY) a.st.vy -= ty * tDrag * (invA / invSum);
            if (!a.cfg.freezeZ) a.st.vz -= tz * tDrag * (invA / invSum);
            const invIA = aIsSphere
              ? 2.5 / Math.max(0.05, a.mass * a.box.radius * a.box.radius)
              : 3 / Math.max(0.05, a.mass * (a.box.hx * a.box.hx + a.box.hy * a.box.hy + a.box.hz * a.box.hz));
            const rAx = contactX - a.box.cx, rAy = contactY - a.box.cy, rAz = contactZ - a.box.cz;
            const fjx = jx - tx * tDrag * 0.5, fjy = jy - ty * tDrag * 0.5, fjz = jz - tz * tDrag * 0.5;
            a.st.wx += (rAy * fjz - rAz * fjy) * invIA * 0.45;
            a.st.wy += (rAz * fjx - rAx * fjz) * invIA * 0.45;
            a.st.wz += (rAx * fjy - rAy * fjx) * invIA * 0.45;
          }
          if (b.isDynamic) {
            if (!b.cfg.freezeX) b.st.vx += tx * tDrag * (invB / invSum);
            if (!b.cfg.freezeY) b.st.vy += ty * tDrag * (invB / invSum);
            if (!b.cfg.freezeZ) b.st.vz += tz * tDrag * (invB / invSum);
            const invIB = bIsSphere
              ? 2.5 / Math.max(0.05, b.mass * b.box.radius * b.box.radius)
              : 3 / Math.max(0.05, b.mass * (b.box.hx * b.box.hx + b.box.hy * b.box.hy + b.box.hz * b.box.hz));
            const rBx = contactX - b.box.cx, rBy = contactY - b.box.cy, rBz = contactZ - b.box.cz;
            const fjx = -jx + tx * tDrag * 0.5, fjy = -jy + ty * tDrag * 0.5, fjz = -jz + tz * tDrag * 0.5;
            b.st.wx += (rBy * fjz - rBz * fjy) * invIB * 0.45;
            b.st.wy += (rBz * fjx - rBx * fjz) * invIB * 0.45;
            b.st.wz += (rBx * fjy - rBy * fjx) * invIB * 0.45;
          }
        }
      }
    }
  }

  _stepFluids(fluidFlows, fluidDomains, fluidOutflows, fluidGuides, colliders, fields, scene, rawDt, q) {
    const primaryDomainCfg = fluidDomains[0]?.cfg || null;
    const domainScale = clamp(primaryDomainCfg?.timeScale ?? 1, 0.1, 3.0);
    const liveSubsteps = Math.round(clamp(primaryDomainCfg?.substeps ?? 1, 1, 4));
    const dt = (rawDt * domainScale) / liveSubsteps;
    const domainDiffusion = clamp(primaryDomainCfg?.diffusion ?? 0.05, 0, 1);
    const domainBuoyancy = clamp(primaryDomainCfg?.buoyancy ?? 0.65, 0, 2);
    const domainVorticity = clamp(primaryDomainCfg?.vorticity ?? 0.35, 0, 1);
    const liquidMethod = primaryDomainCfg?.liquidMethod || 'flip';
    const flipRatio = clamp(primaryDomainCfg?.flipRatio ?? (liquidMethod === 'apic' ? 0.78 : 0.94), 0.5, 1.0);
    const surfaceTension = clamp(primaryDomainCfg?.surfaceTension ?? 0.15, 0, 1);
    const particleRadiusMul = clamp(primaryDomainCfg?.particleRadius ?? 1.0, 0.5, 2.5);
    const dissolveEnabled = primaryDomainCfg?.dissolveEnabled !== false;
    const dissolveSpeed = clamp(primaryDomainCfg?.dissolveSpeed ?? 1.0, 0.2, 4.0);
    const flameRate = clamp(primaryDomainCfg?.flameRate ?? 1.0, 0.2, 3.0);
    const flameHeight = clamp(primaryDomainCfg?.flameHeight ?? 1.0, 0.3, 2.5);
    const noiseEnabled = Boolean(primaryDomainCfg?.noiseEnabled);
    const noiseStrength = clamp(primaryDomainCfg?.noiseStrength ?? 1.0, 0, 3.0);
    const noiseScale = clamp(primaryDomainCfg?.noiseScale ?? 2.0, 0.5, 6.0);
    const useGuides = primaryDomainCfg?.useGuides !== false;
    const guideWeight = clamp(primaryDomainCfg?.guideWeight ?? 1.0, 0, 3.0);
    const borders = {
      left: primaryDomainCfg?.borderLeft !== false,
      right: primaryDomainCfg?.borderRight !== false,
      front: primaryDomainCfg?.borderFront !== false,
      back: primaryDomainCfg?.borderBack !== false,
      top: primaryDomainCfg?.borderTop !== false,
      bottom: primaryDomainCfg?.borderBottom !== false,
    };
    const fluidFieldWeights = {
      all: clamp(primaryDomainCfg?.fieldAll ?? 1.0, 0, 3),
      gravity: clamp(primaryDomainCfg?.gravityScale ?? 1.0, -2, 3),
      wind: clamp(primaryDomainCfg?.windWeight ?? 1.0, 0, 3),
      turbulence: clamp(primaryDomainCfg?.turbulenceWeight ?? 1.0, 0, 3),
      vortex: clamp(primaryDomainCfg?.vortexWeight ?? 1.0, 0, 3),
      drag: clamp(primaryDomainCfg?.dragWeight ?? 1.0, 0, 3),
      harmonic: clamp(primaryDomainCfg?.harmonicWeight ?? 1.0, 0, 3),
    };

    for (let f = 0; f < fluidFlows.length; f++) {
      const { node, cfg } = fluidFlows[f];
      const flowType = cfg.flowType || (primaryDomainCfg?.domainType === 'gas' ? 'smoke' : 'liquid');
      const isGas = flowType === 'smoke' || flowType === 'fire' || flowType === 'fire_smoke';
      const flowBehavior = cfg.flowBehavior || 'inflow';
      const baseCap = Math.round(cfg.maxDroplets ?? MAX_FLUID_DROPLETS);
      const poolCap = Math.max(16, Math.min(360, Math.round(baseCap * q.dropScale)));
      const pool = this._getFluidState(node, scene, baseCap, flowType);
      const box = computeWorldBox(node);

      const flowSpeed = Math.max(0.2, Number(cfg.flowSpeed ?? 2.5));
      const viscosity = clamp(cfg.viscosity ?? primaryDomainCfg?.viscosity ?? 0.05, 0, 1);
      const foamAmt = clamp(cfg.foam ?? primaryDomainCfg?.foam ?? 0.5, 0, 1);
      const dropScale = (Number.isFinite(Number(cfg.dropSize)) ? Math.max(0.1, Number(cfg.dropSize)) : 1.0) * particleRadiusMul;
      const customSplashY = Number.isFinite(Number(cfg.splashY)) ? Number(cfg.splashY) : null;
      const hasLegacyInitDir =
        Number.isFinite(Number(cfg.initVx)) ||
        Number.isFinite(Number(cfg.initVy)) ||
        Number.isFinite(Number(cfg.initVz));
      const useInitVel = cfg.useInitialVelocity === true || (cfg.useInitialVelocity !== false && hasLegacyInitDir);
      const initVx = Number(cfg.initVx ?? 0);
      const initVy = Number(cfg.initVy ?? (isGas ? flowSpeed * 0.55 : -flowSpeed * 0.6));
      const initVz = Number(cfg.initVz ?? 0);
      const spawnHalfX = Number.isFinite(Number(cfg.spawnWidth))
        ? Math.max(0.05, Number(cfg.spawnWidth) * 0.5)
        : Math.min(box.hx, 1.4);
      const spawnHalfZ = Number.isFinite(Number(cfg.spawnDepth))
        ? Math.max(0.05, Number(cfg.spawnDepth) * 0.5)
        : Math.min(box.hz, 0.55);
      const spawnY = Number.isFinite(Number(cfg.spawnY)) ? Number(cfg.spawnY) : box.maxY;
      const flowFuel = clamp(cfg.fuel ?? 1.0, 0.1, 3.0);
      const persistLiquid = !isGas && !cfg.upperChannel && primaryDomainCfg?.persistLiquid !== false;
      const lifeBaseRaw = Number.isFinite(Number(cfg.maxLife))
        ? Math.max(0.5, Number(cfg.maxLife))
        : (isGas
          ? ((flowType === 'fire' ? 1.1 : 2.4) * flameHeight * (0.7 + flowFuel * 0.3) / (dissolveEnabled ? Math.max(0.3, dissolveSpeed) : 0.35))
          : 2.2);
      const lifeBase = Math.max(0.4, lifeBaseRaw);
      const dropRadius = 0.09 * dropScale;
      const picBlend = isGas ? 0.1 : (1 - flipRatio) * (liquidMethod === 'apic' ? 1.2 : 0.85);

      const targetLimit = Math.min(pool.capacity, poolCap);
      for (let sub = 0; sub < liveSubsteps; sub++) {
        if (flowBehavior === 'geometry') {
          if (!pool._geoSeeded) {
            pool._geoSeeded = true;
            const seedTotal = Math.min(targetLimit, Math.max(24, Math.round(targetLimit * 0.72)));
            const geoType = String(node?.geometry?.type || node?.geometry?.constructor?.name || '').toLowerCase();
            const isEllipsoid = geoType.includes('sphere') || geoType.includes('capsule') || geoType.includes('ico');
            let tries = 0;
            while (pool.count < seedTotal && tries < seedTotal * 4) {
              tries++;
              const fx = Math.random() * 2 - 1;
              const fy = Math.random() * 2 - 1;
              const fz = Math.random() * 2 - 1;
              if (isEllipsoid && (fx * fx + fy * fy + fz * fz) > 1) continue;
              const gMaxLife = isGas ? Math.max(2.5, lifeBase * 2.2) : Math.max(20, lifeBase * 8);
              pool.spawn(
                box.cx + fx * box.hx * 0.9,
                box.cy + fy * box.hy * 0.9,
                box.cz + fz * box.hz * 0.9,
                useInitVel ? initVx : 0,
                useInitVel ? initVy : 0,
                useInitVel ? initVz : 0,
                gMaxLife,
                (0.8 + Math.random() * 0.65) * dropScale
              );
              pool.life[pool.count - 1] = gMaxLife * 0.12;
            }
          }
        } else {
          const spawnRate = Math.min(110, Math.max(12, (20 + flowSpeed * 9) * q.spawnScale));
          pool.spawnAcc += spawnRate * dt;
          while (pool.spawnAcc >= 1 && pool.count < targetLimit) {
            pool.spawnAcc -= 1;
            const spreadX = (Math.random() * 2 - 1) * spawnHalfX;
            const spreadZ = (Math.random() * 2 - 1) * spawnHalfZ;
            const jitter = 0.8 + Math.random() * 0.4;
            const spreadAmt = (0.3 + (isGas ? domainDiffusion : foamAmt) * 0.65) * dropScale;
            pool.spawn(
              box.cx + spreadX,
              spawnY - Math.random() * 0.14 * dropScale,
              box.cz + spreadZ,
              (useInitVel ? initVx * jitter : 0) + (Math.random() * 2 - 1) * spreadAmt,
              useInitVel ? initVy * jitter : (isGas ? (flowType === 'fire' ? 2.6 : 1.7) * (0.7 + domainBuoyancy * 0.5) * (0.7 + flameRate * 0.3) : -flowSpeed * (0.45 + Math.random() * 0.35)),
              (useInitVel ? initVz * jitter : 0) + (Math.random() * 2 - 1) * spreadAmt,
              lifeBase + Math.random() * (flowType === 'fire' ? 0.5 : 1.4),
              (0.75 + Math.random() * 0.9) * dropScale
            );
          }
        }

        if (q.spreadPass) {
          applyFastFluidSpread(
            pool,
            Math.max(0.45, dropScale * 1.4),
            1.6 + (isGas ? domainDiffusion * 2.5 : foamAmt * 1.8),
            dt,
            isGas ? 0 : surfaceTension,
            picBlend
          );
        }

        const drag = Math.max(0.12, Math.exp(-(viscosity * 2.2 + (isGas ? 0.32 : 0.08)) * dt));
        const activeFloorY = isGas ? null : (customSplashY !== null ? customSplashY : (this.floorEnabled ? this.floorY : null));
        const minWorldY = activeFloorY !== null ? activeFloorY - 12 : -60;
        const dropOffZ = cfg.dropOffZ ?? 289.2;
        const surfaceY = Number.isFinite(Number(cfg.surfaceY)) ? Number(cfg.surfaceY) : 0.08;

        for (let i = pool.count - 1; i >= 0; i--) {
          const life = persistLiquid
            ? Math.min(pool.maxLife[i] * 0.55, pool.life[i] + dt)
            : (pool.life[i] + dt);
          const y0 = pool.py[i];
          if ((!persistLiquid && life >= pool.maxLife[i]) || y0 < minWorldY) {
            pool.removeSwap(i);
            continue;
          }
          pool.life[i] = life;

          const x0 = pool.px[i], z0 = pool.pz[i];
          let useGravity;
          if (isGas) {
            const heatLift = flowType === 'fire' ? 5.6 : flowType === 'fire_smoke' ? 4.2 : 2.8;
            useGravity = heatLift * (0.35 + domainBuoyancy) * (0.7 + flameRate * 0.3);
          } else {
            useGravity = (cfg.upperChannel && z0 < dropOffZ ? this.gravity * 0.06 : this.gravity * (1 - viscosity * 0.35)) * fluidFieldWeights.gravity;
          }
          getFieldAcceleration(fields, x0, y0, z0, this.elapsed + sub * dt, _tmpForce, 'fluid', pool.vx[i], pool.vy[i], pool.vz[i], fluidFieldWeights);
          let vx = (pool.vx[i] + _tmpForce.x * dt) * drag;
          let vy = (pool.vy[i] + (useGravity + _tmpForce.y) * dt) * drag;
          let vz = (pool.vz[i] + _tmpForce.z * dt) * drag;

          if (isGas && domainVorticity > 0.01) {
            const swirl = domainVorticity * 2.6;
            vx += Math.sin(y0 * 1.9 + this.elapsed * 3.1) * swirl * dt;
            vz += Math.cos(x0 * 1.7 - this.elapsed * 2.7) * swirl * dt;
          }
          if (isGas && noiseEnabled && noiseStrength > 0.01) {
            const ns = noiseScale * 1.35;
            const nAmp = noiseStrength * 2.2;
            vx += (Math.sin(y0 * ns + this.elapsed * 4.3 + z0 * ns * 0.7) * Math.cos(x0 * ns * 0.6)) * nAmp * dt;
            vy += Math.sin(x0 * ns * 0.8 + z0 * ns * 0.8 - this.elapsed * 3.1) * nAmp * 0.45 * dt;
            vz += (Math.cos(x0 * ns - this.elapsed * 3.9 + y0 * ns * 0.7) * Math.sin(z0 * ns * 0.6)) * nAmp * dt;
          }
          if (isGas && domainDiffusion > 0.01) {
            const drift = domainDiffusion * 1.8;
            vx += (Math.random() * 2 - 1) * drift * dt;
            vz += (Math.random() * 2 - 1) * drift * dt;
          }

          // Apply Guide effectors (smoothly steer particles along effector's up direction)
          if (useGuides && guideWeight > 0) {
            for (let g = 0; g < fluidGuides.length; g++) {
              const gd = fluidGuides[g];
              const gb = gd.box;
              const padG = gd.thickness;
              if (
                x0 >= gb.minX - padG && x0 <= gb.maxX + padG &&
                y0 >= gb.minY - padG && y0 <= gb.maxY + padG &&
                z0 >= gb.minZ - padG && z0 <= gb.maxZ + padG
              ) {
                const blend = Math.min(1, dt * 4.5);
                const gStr = gd.strength * guideWeight;
                vx += (gd.dirX * gStr - vx) * blend;
                vy += (gd.dirY * gStr - vy) * blend;
                vz += (gd.dirZ * gStr - vz) * blend;
              }
            }
          }

          let x = x0 + vx * dt;
          let y = y0 + vy * dt;
          let z = z0 + vz * dt;

          if (!isGas && cfg.upperChannel && z < dropOffZ && y < surfaceY) {
            y = surfaceY;
            if (vy < 0) vy = 0;
          }

          if (activeFloorY !== null && y < activeFloorY + dropRadius) {
            y = activeFloorY + dropRadius;
            if (vy < -0.5) {
              pool.splashed[i] = 1;
              vy = -vy * (0.24 + foamAmt * 0.22);
              vx += (Math.random() * 2 - 1) * (0.7 + foamAmt * 1.1) * dropScale;
              vz += (Math.random() * 2 - 1) * (0.7 + foamAmt * 1.1) * dropScale;
            } else {
              vy = 0;
              vx *= 0.9;
              vz *= 0.9;
            }
          }

          let killed = false;
          for (let c = 0; c < colliders.length; c++) {
            const col = colliders[c];
            if (col.node === node) continue;
            if (col.permeability > 0 && Math.random() < col.permeability) continue;
            const colDamp = col.particleDamping ?? col.damping ?? 0.35;
            const colBounce = (col.bounce ?? (isGas ? 0.12 : 0.25 + foamAmt * 0.2)) * (1 - colDamp * 0.5);
            const hit = resolvePointAgainstBox(
              x, y, z, vx, vy, vz,
              col.box, dropRadius + (col.thickness || 0), col.friction * 0.5, colBounce, col.stickiness
            );
            if (hit) {
              if (col.killParticles) { killed = true; break; }
              const randAmt = ((isGas ? domainDiffusion : foamAmt) * 0.45 + (col.particleRandom || 0) * 1.2) * dropScale;
              x = hit.x; y = hit.y; z = hit.z;
              vx = hit.vx + (Math.random() * 2 - 1) * randAmt;
              vy = hit.vy;
              vz = hit.vz + (Math.random() * 2 - 1) * randAmt;
              pool.splashed[i] = 1;
            }
          }
          if (killed) {
            pool.removeSwap(i);
            continue;
          }

          let drained = false;
          for (let o = 0; o < fluidOutflows.length; o++) {
            const ob = fluidOutflows[o].box;
            if (x >= ob.minX && x <= ob.maxX && y >= ob.minY && y <= ob.maxY && z >= ob.minZ && z <= ob.maxZ) {
              drained = true;
              break;
            }
          }
          if (drained) {
            pool.removeSwap(i);
            continue;
          }

          let exitedDomain = false;
          for (let m = 0; m < fluidDomains.length; m++) {
            const dom = fluidDomains[m].box;
            const pad = dropRadius;
            if (x < dom.minX + pad) { if (borders.left) { x = dom.minX + pad; vx = Math.abs(vx) * 0.35; } else exitedDomain = true; }
            if (x > dom.maxX - pad) { if (borders.right) { x = dom.maxX - pad; vx = -Math.abs(vx) * 0.35; } else exitedDomain = true; }
            if (z < dom.minZ + pad) { if (borders.back) { z = dom.minZ + pad; vz = Math.abs(vz) * 0.35; } else exitedDomain = true; }
            if (z > dom.maxZ - pad) { if (borders.front) { z = dom.maxZ - pad; vz = -Math.abs(vz) * 0.35; } else exitedDomain = true; }
            if (y < dom.minY + pad) { if (borders.bottom) { y = dom.minY + pad; vy = Math.abs(vy) * 0.22; pool.splashed[i] = 1; } else exitedDomain = true; }
            if (y > dom.maxY - pad) { if (borders.top) { y = dom.maxY - pad; vy = -Math.abs(vy) * 0.2; } else exitedDomain = true; }
          }
          if (exitedDomain) {
            pool.removeSwap(i);
            continue;
          }

          pool.px[i] = x; pool.py[i] = y; pool.pz[i] = z;
          pool.vx[i] = vx; pool.vy[i] = vy; pool.vz[i] = vz;
        }
      }

      // Track live adaptive domain bounds around active particles when enabled
      if (primaryDomainCfg?.adaptiveDomain && fluidDomains.length > 0 && pool.count > 0) {
        const dEntry = fluidDomains[0];
        const db = dEntry.box;
        const marginCells = clamp(primaryDomainCfg.adaptiveMargin ?? 4, 1, 16);
        const padW = Math.max(0.25, marginCells * 0.12);
        let aMinX = Infinity, aMinY = Infinity, aMinZ = Infinity;
        let aMaxX = -Infinity, aMaxY = -Infinity, aMaxZ = -Infinity;
        for (let i = 0; i < pool.count; i++) {
          const px = pool.px[i], py = pool.py[i], pz = pool.pz[i];
          if (px < aMinX) aMinX = px; if (px > aMaxX) aMaxX = px;
          if (py < aMinY) aMinY = py; if (py > aMaxY) aMaxY = py;
          if (pz < aMinZ) aMinZ = pz; if (pz > aMaxZ) aMaxZ = pz;
        }
        dEntry.node.userData = dEntry.node.userData || {};
        dEntry.node.userData.adaptiveBounds = {
          minX: Math.max(db.minX, aMinX - padW),
          minY: Math.max(db.minY, aMinY - padW),
          minZ: Math.max(db.minZ, aMinZ - padW),
          maxX: Math.min(db.maxX, aMaxX + padW),
          maxY: Math.min(db.maxY, aMaxY + padW),
          maxZ: Math.min(db.maxZ, aMaxZ + padW),
        };
      }

      // Upload quad transforms (1 single draw call!)
      const mesh = pool.mesh;
      mesh.count = pool.count;
      for (let i = 0; i < pool.count; i++) {
        const lifeT = pool.life[i] / pool.maxLife[i];
        const fadeIn = persistLiquid ? 1 : (lifeT < 0.12 ? lifeT / 0.12 : 1);
        const fadeOut = persistLiquid ? 1 : (lifeT > 0.65 ? Math.max(0.02, 1 - (lifeT - 0.65) / 0.35) : 1);
        const alphaScale = fadeIn * fadeOut;
        const vx = pool.vx[i], vy = pool.vy[i], vz = pool.vz[i];
        const speed = Math.hypot(vx, vy, vz);
        const splashed = pool.splashed[i] === 1;
        const baseS = pool.size[i] * alphaScale;

        _tmpVec.set(pool.px[i], pool.py[i], pool.pz[i]);
        if (isGas) {
          const expand = 1.0 + lifeT * (1.2 + domainDiffusion * 1.4);
          const puff = baseS * expand * (flowType === 'fire' ? 1.15 : 1.75);
          _tmpQuat.set(0, 0, 0, 1);
          _tmpScale.set(puff, puff * (flowType === 'fire' ? 1.35 : 1.0), puff);
        } else if (splashed) {
          const puff = baseS * (1.8 + foamAmt * 1.4);
          _tmpQuat.set(0, 0, 0, 1);
          _tmpScale.set(puff * 1.25, puff * 0.9, puff);
        } else {
          alignQuadToVelocity(vx, vy, vz, _tmpQuat);
          const stretch = Math.min(4.2, 1.0 + speed * 0.22);
          _tmpScale.set(baseS * 0.72, baseS * stretch, baseS);
        }
        mesh.setTransformAt(i, _tmpVec, _tmpQuat, _tmpScale);
      }
      mesh.commit();
    }
  }

  _stepCloth(clothNodes, colliders, fields, dt, isDragged, q) {
    for (let i = 0; i < clothNodes.length; i++) {
      const { node, cfg } = clothNodes[i];
      if (isDragged(node)) continue;

      const pinMode = cfg.pinMode || 'top';
      let state = this._clothStates.get(node);
      if (state && state.pinMode !== pinMode) {
        this._clothStates.delete(node);
        state = null;
      }
      if (!state) {
        state = buildWeldedMeshState(node, pinMode);
        if (!state) continue;
        this._clothStates.set(node, state);
      }

      node.updateWorldMatrix(true, false);
      const mw = node.matrixWorld.elements;
      const mass = Math.max(0.05, Number(cfg.mass ?? 0.3));
      const tensionStiff = clamp(cfg.stiffness ?? 0.6, 0.05, 1);
      const compressionStiff = clamp(cfg.compressionStiffness ?? 0.5, 0, 1);
      const shearStiff = clamp(cfg.shearStiffness ?? 0.45, 0, 1);
      const bending = clamp(cfg.bending ?? 0.25, 0, 1);
      const tensionDamp = clamp(cfg.tensionDamping ?? 0.25, 0, 1);
      const compressionDamp = clamp(cfg.compressionDamping ?? 0.25, 0, 1);
      const shearDamp = clamp(cfg.shearDamping ?? 0.2, 0, 1);
      const bendingDamp = clamp(cfg.bendingDamping ?? 0.15, 0, 1);
      const shrink = clamp(cfg.shrink ?? 0, -0.5, 0.5);
      const airDamp = clamp(cfg.airDamping ?? 0.2, 0, 0.95);
      const gravScale = clamp(cfg.gravityScale ?? 1.0, -2, 3);
      const colEnabled = cfg.collisionsEnabled !== false;
      const colDist = clamp(cfg.collisionDistance ?? 0.04, 0.01, 0.5);
      const clothFric = clamp(cfg.friction ?? 0.35, 0, 1);
      const selfColEnabled = Boolean(cfg.selfCollisionsEnabled);
      const selfDist = clamp(cfg.selfCollisionDistance ?? 0.05, 0.01, 0.35);
      const selfFric = clamp(cfg.selfFriction ?? 0.3, 0, 1);
      const requestedSteps = Math.round(clamp(cfg.qualitySteps ?? 5, 1, 12));
      const subSteps = q.normalSkip >= 2 ? Math.max(2, Math.round(requestedSteps * 0.5)) : requestedSteps;
      const dtSub = dt / subSteps;
      const dtSq = dtSub * dtSub;
      // Frame-rate and substep-independent exponential air viscosity damping
      const airDragRate = 0.45 + airDamp * 6.0;
      const damp = Math.exp(-airDragRate * dtSub);
      const fieldWeights = {
        all: cfg.fieldAll ?? 1.0,
        wind: cfg.windFactor ?? 1.0,
        gravity: 1.0,
        turbulence: cfg.turbulenceWeight ?? 1.0,
        vortex: cfg.vortexWeight ?? 1.0,
        drag: cfg.dragWeight ?? 1.0,
        harmonic: cfg.harmonicWeight ?? 1.0,
      };
      const invDtSub = 1 / Math.max(1e-5, dtSub);
      const hasFields = fields.length > 0 && clamp(fieldWeights.all, 0, 5) > 0;

      const cw = state.curWorld;
      const pw = state.prevWorld;
      const pinned = state.pinned;
      const rl = state.restLocal;
      const edges = state.edges;
      const edgeKinds = state.edgeKinds;
      const bendPairs = state.bendPairs;
      const restScale = Math.max(0.4, 1 - shrink);
      const relaxIters = (q.normalSkip >= 2 || subSteps >= 4) ? 1 : 2;
      const tensionGain = tensionStiff * 0.9;
      const compressionGain = compressionStiff * 0.7;
      const shearGain = shearStiff * 0.35;

      for (let sub = 0; sub < subSteps; sub++) {
        // 1) Verlet integration with ZERO implicit/phantom wind
        for (let u = 0; u < state.uCount; u++) {
          const o = u * 3;
          if (pinned[u]) {
            transformPoint(mw, rl[o], rl[o + 1], rl[o + 2], _tmpVec);
            cw[o] = pw[o] = _tmpVec.x;
            cw[o + 1] = pw[o + 1] = _tmpVec.y;
            cw[o + 2] = pw[o + 2] = _tmpVec.z;
            continue;
          }
          const x = cw[o], y = cw[o + 1], z = cw[o + 2];
          const vx = (x - pw[o]) * damp;
          const vy = (y - pw[o + 1]) * damp;
          const vz = (z - pw[o + 2]) * damp;

          let fx = 0, fy = 0, fz = 0;
          if (hasFields) {
            getFieldAcceleration(
              fields, x, y, z, this.elapsed + sub * dtSub, _tmpForce, 'cloth',
              vx * invDtSub, vy * invDtSub, vz * invDtSub, fieldWeights
            );
            fx = _tmpForce.x;
            fy = _tmpForce.y;
            fz = _tmpForce.z;
          }

          const ax = fx / mass;
          const ay = this.gravity * 0.55 * gravScale + fy / mass;
          const az = fz / mass;

          pw[o] = x; pw[o + 1] = y; pw[o + 2] = z;
          cw[o] = x + vx + ax * dtSq;
          cw[o + 1] = y + vy + ay * dtSq;
          cw[o + 2] = z + vz + az * dtSq;
        }

        // 2) Structural (tension / compression) and shear constraints + internal spring damping
        for (let it = 0; it < relaxIters; it++) {
          for (let e = 0, ei = 0; e < edges.length; e += 3, ei++) {
            const a = edges[e] | 0;
            const b = edges[e + 1] | 0;
            const pa = pinned[a], pb = pinned[b];
            if (pa && pb) continue;
            const restLen = edges[e + 2] * restScale;
            const ao = a * 3, bo = b * 3;
            const dx = cw[bo] - cw[ao];
            const dy = cw[bo + 1] - cw[ao + 1];
            const dz = cw[bo + 2] - cw[ao + 2];
            const dist = Math.hypot(dx, dy, dz);
            if (dist < 1e-6) continue;
            const kind = edgeKinds ? edgeKinds[ei] : 0;
            const isStretch = dist >= restLen;
            const kStiff = kind === 1
              ? shearGain
              : (isStretch ? tensionGain : compressionGain);
            if (kStiff > 0.001) {
              const diff = ((dist - restLen) / dist) * kStiff;
              if (pa) {
                cw[bo] -= dx * diff;
                cw[bo + 1] -= dy * diff;
                cw[bo + 2] -= dz * diff;
              } else if (pb) {
                cw[ao] += dx * diff;
                cw[ao + 1] += dy * diff;
                cw[ao + 2] += dz * diff;
              } else {
                const half = diff * 0.5;
                cw[ao] += dx * half; cw[ao + 1] += dy * half; cw[ao + 2] += dz * half;
                cw[bo] -= dx * half; cw[bo + 1] -= dy * half; cw[bo + 2] -= dz * half;
              }
            }
            // Internal spring damping strictly dissipates relative velocity along the edge
            if (it === 0) {
              const kDamp = kind === 1 ? shearDamp : (isStretch ? tensionDamp : compressionDamp);
              if (kDamp > 0.001) {
                const invD = 1 / dist;
                const nx = dx * invD, ny = dy * invD, nz = dz * invD;
                const vax = cw[ao] - pw[ao], vay = cw[ao + 1] - pw[ao + 1], vaz = cw[ao + 2] - pw[ao + 2];
                const vbx = cw[bo] - pw[bo], vby = cw[bo + 1] - pw[bo + 1], vbz = cw[bo + 2] - pw[bo + 2];
                const relVn = (vbx - vax) * nx + (vby - vay) * ny + (vbz - vaz) * nz;
                const dAmt = relVn * Math.min(0.45, kDamp * 0.35);
                if (pa) {
                  const s = dAmt * 1.6;
                  pw[bo] += nx * s; pw[bo + 1] += ny * s; pw[bo + 2] += nz * s;
                } else if (pb) {
                  const s = dAmt * 1.6;
                  pw[ao] -= nx * s; pw[ao + 1] -= ny * s; pw[ao + 2] -= nz * s;
                } else {
                  pw[ao] -= nx * dAmt; pw[ao + 1] -= ny * dAmt; pw[ao + 2] -= nz * dAmt;
                  pw[bo] += nx * dAmt; pw[bo + 1] += ny * dAmt; pw[bo + 2] += nz * dAmt;
                }
              }
            }
          }
        }

        // 3) Rest-length across-edge bending springs (no artificial shrinkage!)
        if (bending > 0.005 && bendPairs && bendPairs.length > 0) {
          const bK = bending * 0.45;
          for (let bp = 0; bp < bendPairs.length; bp += 3) {
            const a = bendPairs[bp] | 0;
            const b = bendPairs[bp + 1] | 0;
            const pa = pinned[a], pb = pinned[b];
            if (pa && pb) continue;
            const restLen = bendPairs[bp + 2] * restScale;
            const ao = a * 3, bo = b * 3;
            const dx = cw[bo] - cw[ao];
            const dy = cw[bo + 1] - cw[ao + 1];
            const dz = cw[bo + 2] - cw[ao + 2];
            const dist = Math.hypot(dx, dy, dz);
            if (dist < 1e-6) continue;
            const diff = ((dist - restLen) / dist) * bK;
            if (pa) {
              cw[bo] -= dx * diff; cw[bo + 1] -= dy * diff; cw[bo + 2] -= dz * diff;
            } else if (pb) {
              cw[ao] += dx * diff; cw[ao + 1] += dy * diff; cw[ao + 2] += dz * diff;
            } else {
              const half = diff * 0.5;
              cw[ao] += dx * half; cw[ao + 1] += dy * half; cw[ao + 2] += dz * half;
              cw[bo] -= dx * half; cw[bo + 1] -= dy * half; cw[bo + 2] -= dz * half;
            }
            if (bendingDamp > 0.001) {
              const invD = 1 / dist;
              const nx = dx * invD, ny = dy * invD, nz = dz * invD;
              const relVn = ((cw[bo] - pw[bo]) - (cw[ao] - pw[ao])) * nx
                + ((cw[bo + 1] - pw[bo + 1]) - (cw[ao + 1] - pw[ao + 1])) * ny
                + ((cw[bo + 2] - pw[bo + 2]) - (cw[ao + 2] - pw[ao + 2])) * nz;
              const dAmt = relVn * Math.min(0.4, bendingDamp * 0.3);
              if (pa) {
                pw[bo] += nx * dAmt; pw[bo + 1] += ny * dAmt; pw[bo + 2] += nz * dAmt;
              } else if (pb) {
                pw[ao] -= nx * dAmt; pw[ao + 1] -= ny * dAmt; pw[ao + 2] -= nz * dAmt;
              } else {
                pw[ao] -= nx * dAmt; pw[ao + 1] -= ny * dAmt; pw[ao + 2] -= nz * dAmt;
                pw[bo] += nx * dAmt; pw[bo + 1] += ny * dAmt; pw[bo + 2] += nz * dAmt;
              }
            }
          }
        } else if (bending > 0.02 && state.uCount > 2) {
          // Fallback Laplacian pass only when mesh has no quad/shared bending pairs
          if (!state._smoothAcc || state._smoothAcc.length !== state.uCount * 3) {
            state._smoothAcc = new Float32Array(state.uCount * 3);
            state._smoothCnt = new Uint16Array(state.uCount);
          }
          const acc = state._smoothAcc;
          const cnt = state._smoothCnt;
          acc.fill(0);
          cnt.fill(0);
          for (let e = 0; e < edges.length; e += 3) {
            const a = edges[e] | 0;
            const b = edges[e + 1] | 0;
            const ao = a * 3, bo = b * 3;
            acc[ao] += cw[bo]; acc[ao + 1] += cw[bo + 1]; acc[ao + 2] += cw[bo + 2]; cnt[a]++;
            acc[bo] += cw[ao]; acc[bo + 1] += cw[ao + 1]; acc[bo + 2] += cw[ao + 2]; cnt[b]++;
          }
          const bAlpha = (bending * 0.08) / subSteps;
          for (let u = 0; u < state.uCount; u++) {
            if (pinned[u] || cnt[u] === 0) continue;
            const o = u * 3;
            const inv = 1 / cnt[u];
            cw[o] += (acc[o] * inv - cw[o]) * bAlpha;
            cw[o + 1] += (acc[o + 1] * inv - cw[o + 1]) * bAlpha;
            cw[o + 2] += (acc[o + 2] * inv - cw[o + 2]) * bAlpha;
          }
        }

        // 4) Object collisions (zero normal bounce to prevent resting jitter)
        if (colEnabled) {
          for (let u = 0; u < state.uCount; u++) {
            if (pinned[u]) continue;
            const o = u * 3;
            if (this.floorEnabled && cw[o + 1] < this.floorY + colDist) {
              cw[o + 1] = this.floorY + colDist;
              if (pw[o + 1] > cw[o + 1]) pw[o + 1] = cw[o + 1];
              const fBlend = Math.min(1, clothFric * 0.55);
              pw[o] += (cw[o] - pw[o]) * fBlend;
              pw[o + 2] += (cw[o + 2] - pw[o + 2]) * fBlend;
            }
            for (let c = 0; c < colliders.length; c++) {
              const col = colliders[c];
              if (col.node === node || col.permeability >= 0.99) continue;
              const hit = resolvePointAgainstBox(
                cw[o], cw[o + 1], cw[o + 2], 0, 0, 0,
                col.box, colDist + (col.thickness || 0), Math.max(clothFric, col.friction), 0, col.stickiness
              );
              if (hit) {
                cw[o] = hit.x; cw[o + 1] = hit.y; cw[o + 2] = hit.z;
                const vx = cw[o] - pw[o], vy = cw[o + 1] - pw[o + 1], vz = cw[o + 2] - pw[o + 2];
                const vn = vx * hit.nx + vy * hit.ny + vz * hit.nz;
                let tvx = vx, tvy = vy, tvz = vz;
                if (vn < 0) {
                  tvx -= hit.nx * vn; tvy -= hit.ny * vn; tvz -= hit.nz * vn;
                }
                const fBlend = Math.min(1, Math.max(clothFric, col.friction) * 0.55 + col.stickiness * 0.4);
                const keep = 1 - fBlend;
                pw[o] = cw[o] - tvx * keep;
                pw[o + 1] = cw[o + 1] - tvy * keep;
                pw[o + 2] = cw[o + 2] - tvz * keep;
              }
            }
          }
        }

        // 5) Optional spatial-hash Self Collisions (skips adjacent & diagonal neighbors)
        if (selfColEnabled && state.uCount > 3 && state.uCount <= 1200) {
          this._resolveSelfCollisions(state, selfDist, selfFric, true);
        }
      }

      state.frameTick++;
      const doNormals = q.normalSkip === 0 || (state.frameTick % (q.normalSkip + 1) === 0);
      writeWorldVerticesToMesh(node, state, doNormals);
    }
  }

  _resolveSelfCollisions(state, selfDist, selfFric, isVerlet) {
    const cw = state.curWorld;
    const pw = isVerlet ? state.prevWorld : state.velWorld;
    const pinned = state.pinned;
    const adjSet = state.adjSet;
    const uCount = state.uCount;
    const cellSize = Math.max(0.02, selfDist * 2.0);
    const invCell = 1 / cellSize;
    const grid = state._selfGrid || (state._selfGrid = new Map());
    grid.clear();

    for (let u = 0; u < uCount; u++) {
      const o = u * 3;
      const cx = Math.floor(cw[o] * invCell);
      const cy = Math.floor(cw[o + 1] * invCell);
      const cz = Math.floor(cw[o + 2] * invCell);
      const key = `${cx},${cy},${cz}`;
      let bucket = grid.get(key);
      if (!bucket) { bucket = []; grid.set(key, bucket); }
      bucket.push(u);
    }

    const minDistSq = selfDist * selfDist;
    const fric = Math.min(0.95, selfFric * 0.5);

    for (let u = 0; u < uCount; u++) {
      const uo = u * 3;
      const cx = Math.floor(cw[uo] * invCell);
      const cy = Math.floor(cw[uo + 1] * invCell);
      const cz = Math.floor(cw[uo + 2] * invCell);
      const pu = pinned ? pinned[u] : 0;

      for (let dz = -1; dz <= 1; dz++) {
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const bucket = grid.get(`${cx + dx},${cy + dy},${cz + dz}`);
            if (!bucket) continue;
            for (let k = 0; k < bucket.length; k++) {
              const v = bucket[k];
              if (v <= u) continue;
              const pv = pinned ? pinned[v] : 0;
              if (pu && pv) continue;
              if (adjSet && adjSet.has(u * 65536 + v)) continue;
              const vo = v * 3;
              const ex = cw[vo] - cw[uo];
              const ey = cw[vo + 1] - cw[uo + 1];
              const ez = cw[vo + 2] - cw[uo + 2];
              const dSq = ex * ex + ey * ey + ez * ez;
              if (dSq >= minDistSq || dSq < 1e-10) continue;
              const d = Math.sqrt(dSq);
              const nx = ex / d, ny = ey / d, nz = ez / d;
              const pen = selfDist - d;
              if (pu) {
                cw[vo] += nx * pen; cw[vo + 1] += ny * pen; cw[vo + 2] += nz * pen;
              } else if (pv) {
                cw[uo] -= nx * pen; cw[uo + 1] -= ny * pen; cw[uo + 2] -= nz * pen;
              } else {
                const half = pen * 0.5;
                cw[uo] -= nx * half; cw[uo + 1] -= ny * half; cw[uo + 2] -= nz * half;
                cw[vo] += nx * half; cw[vo + 1] += ny * half; cw[vo + 2] += nz * half;
              }
              if (isVerlet && fric > 0.001) {
                const vux = cw[uo] - pw[uo], vuy = cw[uo + 1] - pw[uo + 1], vuz = cw[uo + 2] - pw[uo + 2];
                const vvx = cw[vo] - pw[vo], vvy = cw[vo + 1] - pw[vo + 1], vvz = cw[vo + 2] - pw[vo + 2];
                const rvx = vvx - vux, rvy = vvy - vuy, rvz = vvz - vuz;
                const vn = rvx * nx + rvy * ny + rvz * nz;
                const tx = rvx - nx * vn, ty = rvy - ny * vn, tz = rvz - nz * vn;
                const ft = fric * 0.5;
                if (!pu) { pw[uo] -= tx * ft; pw[uo + 1] -= ty * ft; pw[uo + 2] -= tz * ft; }
                if (!pv) { pw[vo] += tx * ft; pw[vo + 1] += ty * ft; pw[vo + 2] += tz * ft; }
              }
            }
          }
        }
      }
    }
  }

  _stepSoftBodies(softNodes, colliders, fields, dt, isDragged, q) {
    for (let i = 0; i < softNodes.length; i++) {
      const { node, cfg } = softNodes[i];
      if (isDragged(node)) continue;

      let state = this._softStates.get(node);
      if (!state) {
        state = buildWeldedMeshState(node, 'none');
        if (!state) continue;
        this._softStates.set(node, state);
      }

      node.updateWorldMatrix(true, false);
      const mw = node.matrixWorld.elements;
      const stiffness = clamp(cfg.stiffness ?? 0.5, 0.05, 1);
      const bending = clamp(cfg.bending ?? 0.2, 0, 1);
      const damping = clamp(cfg.damping ?? 0.3, 0, 0.98);
      const airDamp = clamp(cfg.airDamping ?? 0.15, 0, 0.95);
      const useGoal = cfg.useGoal !== false;
      const goal = useGoal ? clamp(cfg.goal ?? 0.7, 0.05, 1) : 0;
      const goalDamp = clamp(cfg.goalDamping ?? 0.35, 0, 1);
      const pressure = clamp(cfg.pressure ?? 0, -2, 3);
      const bounce = clamp(cfg.bounce ?? 0.25 + stiffness * 0.3, 0, 1);
      const colEnabled = cfg.collisionsEnabled !== false;
      const colDist = clamp(cfg.collisionDistance ?? 0.03, 0.01, 0.5);
      const selfColEnabled = Boolean(cfg.selfCollisionsEnabled);
      const selfDist = clamp(cfg.selfCollisionDistance ?? 0.05, 0.01, 0.35);
      const requestedSteps = Math.round(clamp(cfg.qualitySteps ?? 4, 1, 10));
      const subSteps = q.normalSkip >= 2 ? Math.max(1, Math.round(requestedSteps * 0.5)) : requestedSteps;
      const dtSub = dt / subSteps;
      const kGoal = useGoal ? (18 + stiffness * 75 * goal) : 0;
      const dampRate = 1.1 + damping * 7.0 + airDamp * 4.5 + (useGoal ? goalDamp * 2.5 : 0);
      const dampFactor = Math.exp(-dampRate * dtSub);
      const softGrav = clamp(cfg.gravityScale ?? 1, -2, 3);
      const fieldWeights = {
        all: cfg.fieldAll ?? 1.0,
        wind: cfg.windFactor ?? 1.0,
        gravity: 1.0,
        turbulence: cfg.turbulenceWeight ?? 1.0,
        vortex: cfg.vortexWeight ?? 1.0,
        drag: cfg.dragWeight ?? 1.0,
        harmonic: cfg.harmonicWeight ?? 1.0,
      };
      const hasFields = fields.length > 0 && clamp(fieldWeights.all, 0, 5) > 0;

      const cw = state.curWorld;
      const vw = state.velWorld;
      const rl = state.restLocal;
      const edges = state.edges;
      const bendPairs = state.bendPairs;

      for (let sub = 0; sub < subSteps; sub++) {
        // Compute centroid for optional balloon internal pressure force
        let cX = 0, cY = 0, cZ = 0;
        if (Math.abs(pressure) > 0.01 && state.uCount > 0) {
          for (let u = 0; u < state.uCount; u++) {
            const o = u * 3;
            cX += cw[o]; cY += cw[o + 1]; cZ += cw[o + 2];
          }
          const invN = 1 / state.uCount;
          cX *= invN; cY *= invN; cZ *= invN;
        }

        for (let u = 0; u < state.uCount; u++) {
          const o = u * 3;
          transformPoint(mw, rl[o], rl[o + 1], rl[o + 2], _tmpVec);
          const gx = _tmpVec.x, gy = _tmpVec.y, gz = _tmpVec.z;

          const x = cw[o], y = cw[o + 1], z = cw[o + 2];
          let fx = 0, fy = 0, fz = 0;
          if (hasFields) {
            getFieldAcceleration(
              fields, x, y, z, this.elapsed + sub * dtSub, _tmpForce, 'softbody',
              vw[o], vw[o + 1], vw[o + 2], fieldWeights
            );
            fx = _tmpForce.x; fy = _tmpForce.y; fz = _tmpForce.z;
          }

          const sag = (useGoal ? (1 - goal) * 0.25 : 0.85) * this.gravity * softGrav;
          let ax = (useGoal ? (gx - x) * kGoal : 0) + fx;
          let ay = (useGoal ? (gy - y) * kGoal : 0) + sag + fy;
          let az = (useGoal ? (gz - z) * kGoal : 0) + fz;

          if (Math.abs(pressure) > 0.01) {
            const dx = x - cX, dy = y - cY, dz = z - cZ;
            const d = Math.hypot(dx, dy, dz);
            if (d > 1e-4) {
              const pPush = pressure * 14.0;
              ax += (dx / d) * pPush;
              ay += (dy / d) * pPush;
              az += (dz / d) * pPush;
            }
          }

          vw[o] = (vw[o] + ax * dtSub) * dampFactor;
          vw[o + 1] = (vw[o + 1] + ay * dtSub) * dampFactor;
          vw[o + 2] = (vw[o + 2] + az * dtSub) * dampFactor;

          let nx = x + vw[o] * dtSub;
          let ny = y + vw[o + 1] * dtSub;
          let nz = z + vw[o + 2] * dtSub;

          if (colEnabled) {
            if (this.floorEnabled && ny < this.floorY + colDist) {
              ny = this.floorY + colDist;
              if (vw[o + 1] < 0) vw[o + 1] = Math.abs(vw[o + 1]) > 0.25 ? -vw[o + 1] * bounce : 0;
              vw[o] *= 0.9;
              vw[o + 2] *= 0.9;
            }
            for (let c = 0; c < colliders.length; c++) {
              const col = colliders[c];
              if (col.node === node || col.permeability >= 0.99) continue;
              const hit = resolvePointAgainstBox(
                nx, ny, nz, vw[o], vw[o + 1], vw[o + 2],
                col.box, colDist + (col.thickness || 0), col.friction, bounce * (1 - col.damping * 0.4), col.stickiness
              );
              if (hit) {
                nx = hit.x; ny = hit.y; nz = hit.z;
                vw[o] = hit.vx; vw[o + 1] = hit.vy; vw[o + 2] = hit.vz;
              }
            }
          }

          if (useGoal) {
            _tmpDelta.set(nx - gx, ny - gy, nz - gz);
            const maxDisp = 2.5;
            if (_tmpDelta.lengthSq() > maxDisp * maxDisp) {
              _tmpDelta.normalize().multiplyScalar(maxDisp);
              nx = gx + _tmpDelta.x;
              ny = gy + _tmpDelta.y;
              nz = gz + _tmpDelta.z;
            }
          }

          cw[o] = nx; cw[o + 1] = ny; cw[o + 2] = nz;
        }

        // Edge spring constraints + internal velocity damping
        if (edges.length > 0 && stiffness > 0.02) {
          const edgeFactor = useGoal ? stiffness * 0.35 : (0.35 + stiffness * 0.5);
          for (let e = 0; e < edges.length; e += 3) {
            const a = edges[e] | 0;
            const b = edges[e + 1] | 0;
            const restLen = edges[e + 2];
            const ao = a * 3, bo = b * 3;
            const dx = cw[bo] - cw[ao];
            const dy = cw[bo + 1] - cw[ao + 1];
            const dz = cw[bo + 2] - cw[ao + 2];
            const dist = Math.hypot(dx, dy, dz);
            if (dist < 1e-6) continue;
            const diff = ((dist - restLen) / dist) * edgeFactor * 0.5;
            cw[ao] += dx * diff; cw[ao + 1] += dy * diff; cw[ao + 2] += dz * diff;
            cw[bo] -= dx * diff; cw[bo + 1] -= dy * diff; cw[bo + 2] -= dz * diff;
            if (damping > 0.01) {
              const invD = 1 / dist;
              const nx = dx * invD, ny = dy * invD, nz = dz * invD;
              const relVn = (vw[bo] - vw[ao]) * nx + (vw[bo + 1] - vw[ao + 1]) * ny + (vw[bo + 2] - vw[ao + 2]) * nz;
              const dv = relVn * Math.min(0.4, damping * 0.32);
              vw[ao] += nx * dv; vw[ao + 1] += ny * dv; vw[ao + 2] += nz * dv;
              vw[bo] -= nx * dv; vw[bo + 1] -= ny * dv; vw[bo + 2] -= nz * dv;
            }
          }
        }

        // Rest-length bending springs for soft bodies
        if (bending > 0.01 && bendPairs && bendPairs.length > 0) {
          const bK = bending * 0.25;
          for (let bp = 0; bp < bendPairs.length; bp += 3) {
            const a = bendPairs[bp] | 0;
            const b = bendPairs[bp + 1] | 0;
            const restLen = bendPairs[bp + 2];
            const ao = a * 3, bo = b * 3;
            const dx = cw[bo] - cw[ao];
            const dy = cw[bo + 1] - cw[ao + 1];
            const dz = cw[bo + 2] - cw[ao + 2];
            const dist = Math.hypot(dx, dy, dz);
            if (dist < 1e-6) continue;
            const diff = ((dist - restLen) / dist) * bK * 0.5;
            cw[ao] += dx * diff; cw[ao + 1] += dy * diff; cw[ao + 2] += dz * diff;
            cw[bo] -= dx * diff; cw[bo + 1] -= dy * diff; cw[bo + 2] -= dz * diff;
          }
        }

        if (selfColEnabled && state.uCount > 3 && state.uCount <= 1200) {
          this._resolveSelfCollisions(state, selfDist, 0.2, false);
        }
      }

      state.frameTick++;
      const doNormals = q.normalSkip === 0 || (state.frameTick % (q.normalSkip + 1) === 0);
      writeWorldVerticesToMesh(node, state, doNormals);
    }
  }

  _applyToParticleEmitters(emitters, colliders, fields, dt) {
    if (!emitters.length || (!colliders.length && !fields.length)) return;
    for (let i = 0; i < emitters.length; i++) {
      const em = emitters[i];
      if (!em.worldSpace || !em._particles || !em._particles.length) continue;
      const list = em._particles;
      for (let p = list.length - 1; p >= 0; p--) {
        const pt = list[p];
        if (fields.length) {
          getFieldAcceleration(fields, pt.x, pt.y, pt.z, this.elapsed, _tmpForce, 'particles', pt.vx, pt.vy, pt.vz);
          pt.vx += _tmpForce.x * dt;
          pt.vy += _tmpForce.y * dt;
          pt.vz += _tmpForce.z * dt;
        }
        if (this.floorEnabled && pt.y < this.floorY + 0.04) {
          pt.y = this.floorY + 0.04;
          if (pt.vy < 0) {
            pt.vy = -pt.vy * 0.28;
            pt.vx *= 0.86;
            pt.vz *= 0.86;
          }
        }
        let killed = false;
        for (let c = 0; c < colliders.length; c++) {
          const col = colliders[c];
          if (col.permeability > 0 && Math.random() < col.permeability) continue;
          const hit = resolvePointAgainstBox(
            pt.x, pt.y, pt.z, pt.vx, pt.vy, pt.vz,
            col.box, 0.05 + (col.thickness || 0), col.friction, 0.3 * (1 - (col.particleDamping || 0) * 0.5), col.stickiness
          );
          if (hit) {
            if (col.killParticles) { killed = true; break; }
            pt.x = hit.x; pt.y = hit.y; pt.z = hit.z;
            pt.vx = hit.vx; pt.vy = hit.vy; pt.vz = hit.vz;
          }
        }
        if (killed) list.splice(p, 1);
      }
    }
  }
}

export const physicsSystem = new PhysicsSystem();
