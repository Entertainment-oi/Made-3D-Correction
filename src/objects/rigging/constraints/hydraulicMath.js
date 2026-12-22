import {
  _posA, _posB, _tmpV1, _tmpV2, _tmpV3,
  clamp, getWorldPos, transformWorldDir, transformWorldVec,
} from './mathAndState.js';
import { Vec3 } from '../../../math/Vec3.js';

/**
 * Calcula los puntos de imán (centro y puntas del eje más largo) en coordenadas locales y mundo.
 */
export function computeMagnetSnapPoints(node) {
  const zero = [0, 0, 0];
  if (!node) {
    return {
      centerLocal: zero,
      tipALocal: zero,
      tipBLocal: zero,
      centerWorld: new Vec3(),
      tipAWorld: new Vec3(),
      tipBWorld: new Vec3(),
      axisLocal: [0, 1, 0],
      length: 0.5,
      radius: 0.22,
    };
  }

  let minX = -0.25, maxX = 0.25;
  let minY = -0.25, maxY = 0.25;
  let minZ = -0.25, maxZ = 0.25;
  const geo = node.geometry;
  if (geo) {
    if (!geo.boundingBox && typeof geo.computeBoundingBox === 'function') {
      geo.computeBoundingBox();
    }
    const bb = geo.boundingBox;
    if (bb?.min && bb?.max && Number.isFinite(bb.min.x) && Number.isFinite(bb.max.x)) {
      minX = bb.min.x; maxX = bb.max.x;
      minY = bb.min.y; maxY = bb.max.y;
      minZ = bb.min.z; maxZ = bb.max.z;
    }
  }

  const cx = (minX + maxX) * 0.5;
  const cy = (minY + maxY) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  const sx = Math.abs(node.scale?.x || 1);
  const sy = Math.abs(node.scale?.y || 1);
  const sz = Math.abs(node.scale?.z || 1);
  const dx = (maxX - minX) * sx;
  const dy = (maxY - minY) * sy;
  const dz = (maxZ - minZ) * sz;

  let tipALocal = [cx, cy, cz];
  let tipBLocal = [cx, cy, cz];
  let axisLocal = [0, 1, 0];
  let length = Math.max(dx, dy, dz, 0.2);

  if (dy >= dx && dy >= dz) {
    tipALocal = [cx, minY, cz];
    tipBLocal = [cx, maxY, cz];
    axisLocal = [0, 1, 0];
    length = Math.max(dy, 0.2);
  } else if (dx >= dy && dx >= dz) {
    tipALocal = [minX, cy, cz];
    tipBLocal = [maxX, cy, cz];
    axisLocal = [1, 0, 0];
    length = Math.max(dx, 0.2);
  } else {
    tipALocal = [cx, cy, minZ];
    tipBLocal = [cx, cy, maxZ];
    axisLocal = [0, 0, 1];
    length = Math.max(dz, 0.2);
  }

  const thickness = Math.max(0.08, Math.min(dx, dy, dz));
  const radius = clamp(thickness * 0.72, 0.14, 0.34);

  const centerLocal = [cx, cy, cz];
  const centerWorld = transformWorldVec(node, _tmpV1.set(cx, cy, cz), new Vec3());
  const tipAWorld = transformWorldVec(node, _tmpV2.set(tipALocal[0], tipALocal[1], tipALocal[2]), new Vec3());
  const tipBWorld = transformWorldVec(node, _tmpV3.set(tipBLocal[0], tipBLocal[1], tipBLocal[2]), new Vec3());

  return {
    centerLocal,
    tipALocal,
    tipBLocal,
    centerWorld,
    tipAWorld,
    tipBWorld,
    axisLocal,
    length,
    radius,
  };
}

export function estimateMeshLengthAlongAxis(node) {
  if (!node) return 0.8;
  return Math.max(0.1, computeMagnetSnapPoints(node).length);
}

export function estimateAutoStrokeLimits(stageNodes = [], anchorA = null, anchorB = null) {
  const validStages = (Array.isArray(stageNodes) ? stageNodes : []).filter(Boolean);
  let currentDist = 2.0;
  if (anchorA && anchorB) {
    getWorldPos(anchorA, _posA);
    getWorldPos(anchorB, _posB);
    currentDist = Math.max(0.1, _posA.distanceTo(_posB));
  }

  if (validStages.length === 0) {
    const minD = Math.max(0.15, Number((currentDist * 0.45).toFixed(2)));
    const maxD = Math.max(minD + 0.25, Number((currentDist * 1.55).toFixed(2)));
    return { minDist: minD, maxDist: maxD, currentDist: Number(currentDist.toFixed(2)) };
  }

  const lengths = validStages.map((n) => estimateMeshLengthAlongAxis(n));
  const maxStage = Math.max(...lengths);
  const sumLen = lengths.reduce((acc, v) => acc + v, 0);

  const minDist = Math.max(0.15, Number((maxStage * 0.94).toFixed(2)));
  const overlapFactor = validStages.length >= 2 ? 0.82 : 0.95;
  const rawMax = Math.max(sumLen * overlapFactor, maxStage * 1.05, minDist + 0.2);
  const maxDist = Number(Math.max(minDist + 0.15, rawMax).toFixed(2));

  return {
    minDist,
    maxDist,
    currentDist: Number(currentDist.toFixed(2)),
  };
}

export function computeStageFitRange(stages, slides, flips, axis = '+y', { gapsOnly = false } = {}) {
  const key = axis.slice(-1);
  const sign = axis.startsWith('-') ? -1 : 1;
  const spans = [];
  for (const node of stages) {
    const geo = node?.geometry;
    if (!geo) return null;
    geo.computeBoundingBox?.();
    const box = geo.boundingBox;
    if (!box) return null;
    const k = Math.abs(node.scale?.[key] ?? 1);
    const lo = box.min[key] * sign * k;
    const hi = box.max[key] * sign * k;
    spans.push([Math.min(lo, hi), Math.max(lo, hi)]);
  }
  if (spans.length < 2) return null;
  let min = null;
  let max = null;
  for (let d = 0.05; d <= 30; d += 0.01) {
    const seg = spans
      .map(([lo, hi], i) => {
        const at = slides[i] * d;
        return flips[i] ? [at - hi, at - lo] : [at + lo, at + hi];
      })
      .sort((x, y) => x[0] - y[0]);
    let end = 0;
    let fits = true;
    for (const [from, to] of seg) {
      if ((!gapsOnly && (from < -0.03 || to > d + 0.03)) || from > end - (end > 0 ? 0.05 : -0.03)) fits = false;
      end = Math.max(end, to);
    }
    if (fits && end >= d - 0.03) {
      if (min === null) min = d;
      max = d;
    } else if (min !== null) break;
  }
  return min === null ? null : { min: Number(min.toFixed(2)), max: Number(max.toFixed(2)) };
}
