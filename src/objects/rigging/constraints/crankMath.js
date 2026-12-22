import { Quat } from '../../../math/Quat.js';
import { clamp, normalizeArr3 } from './mathAndState.js';

export const _crankContAngleMap = new WeakMap(); // crank -> continuous unwrapped angle (rad)
export const _crankLastRawMap = new WeakMap();   // crank -> last raw quat angle (rad)
export const _crankSpinSignMap = new WeakMap();  // crank -> +1 | -1 continuous direction through TDC/BDC
export const _crankDrivenPosMap = new WeakMap(); // node -> last solved local Y (piston/rod)
export const _crankGearAngleMap = new WeakMap(); // node -> last solved local angle (gear)

export function _unwrapAngleDelta(prev, cur) {
  let d = cur - prev;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function _getNodeAngleAroundAxis(node, axisArr) {
  if (!node?.quaternion) return 0;
  const ax = normalizeArr3(axisArr, [1, 0, 0]);
  const q = node.quaternion;
  const qLen = Math.hypot(q.x, q.y, q.z, q.w) || 1;
  const qx = q.x / qLen, qy = q.y / qLen, qz = q.z / qLen, qw = q.w / qLen;
  const dot = qx * ax[0] + qy * ax[1] + qz * ax[2];
  return 2 * Math.atan2(dot, qw);
}

export function _setNodeAngleAroundAxis(node, axisArr, angle) {
  const ax = normalizeArr3(axisArr, [1, 0, 0]);
  const half = angle * 0.5;
  const s = Math.sin(half);
  node.quaternion.set(ax[0] * s, ax[1] * s, ax[2] * s, Math.cos(half));
  node.updateMatrixWorld(true, true);
}

export function _getCrankContinuousAngle(crank) {
  const raw = _getNodeAngleAroundAxis(crank, [1, 0, 0]);
  const prevRaw = _crankLastRawMap.get(crank);
  let cont = _crankContAngleMap.get(crank);
  if (cont === undefined || prevRaw === undefined) {
    cont = raw;
  } else {
    const d = _unwrapAngleDelta(prevRaw, raw);
    if (Math.abs(d) > 1e-6) {
      cont += d;
      _crankSpinSignMap.set(crank, d >= 0 ? 1 : -1);
    }
  }
  _crankLastRawMap.set(crank, raw);
  _crankContAngleMap.set(crank, cont);
  return cont;
}

export function _setCrankContinuousAngle(crank, contAngle) {
  const prev = _crankContAngleMap.get(crank);
  if (prev !== undefined) {
    const d = contAngle - prev;
    if (Math.abs(d) > 1e-6) _crankSpinSignMap.set(crank, d >= 0 ? 1 : -1);
  }
  _crankContAngleMap.set(crank, contAngle);
  _setNodeAngleAroundAxis(crank, [1, 0, 0], contAngle);
  _crankLastRawMap.set(crank, _getNodeAngleAroundAxis(crank, [1, 0, 0]));
}

export function _solveCrankAngleFromPistonDy(dy, r, len, curAngle, phase, spinSign) {
  const minDy = len - r;
  const maxDy = len + r;
  const clampedDy = clamp(dy, minDy, maxDy);
  const cosA = clamp((clampedDy * clampedDy + r * r - len * len) / (2 * r * clampedDy), -1, 1);
  const mag = Math.acos(cosA);
  const curA = curAngle + phase;
  const normCur = Math.atan2(Math.sin(curA), Math.cos(curA));
  let sgn = Math.abs(Math.sin(normCur)) > 0.06 ? (Math.sin(normCur) >= 0 ? 1 : -1) : (spinSign || 1);
  // Si el usuario cruzó el punto muerto superior o inferior, elegir la rama más cercana al ángulo actual
  const candPos = mag;
  const candNeg = -mag;
  const dPos = Math.abs(_unwrapAngleDelta(normCur, candPos));
  const dNeg = Math.abs(_unwrapAngleDelta(normCur, candNeg));
  const chosenA = Math.abs(dPos - dNeg) < 0.04 ? (sgn >= 0 ? candPos : candNeg) : (dPos < dNeg ? candPos : candNeg);
  return curAngle + _unwrapAngleDelta(curA, chosenA);
}

export function _solveCrankAngleFromRodDy(dy, r, len, curAngle, phase, spinSign) {
  const rodMidY = (a) => {
    const s = r * Math.sin(a);
    return r * Math.cos(a) + Math.sqrt(Math.max(0, len * len - s * s)) * 0.5;
  };
  const minY = rodMidY(Math.PI);
  const maxY = rodMidY(0);
  const target = clamp(dy, minY, maxY);
  let lo = 0;
  let hi = Math.PI;
  for (let i = 0; i < 16; i++) {
    const mid = (lo + hi) * 0.5;
    if (rodMidY(mid) > target) lo = mid;
    else hi = mid;
  }
  const mag = (lo + hi) * 0.5;
  const curA = curAngle + phase;
  const normCur = Math.atan2(Math.sin(curA), Math.cos(curA));
  const sgn = Math.abs(Math.sin(normCur)) > 0.06 ? (Math.sin(normCur) >= 0 ? 1 : -1) : (spinSign || 1);
  const dPos = Math.abs(_unwrapAngleDelta(normCur, mag));
  const dNeg = Math.abs(_unwrapAngleDelta(normCur, -mag));
  const chosenA = Math.abs(dPos - dNeg) < 0.04 ? (sgn >= 0 ? mag : -mag) : (dPos < dNeg ? mag : -mag);
  return curAngle + _unwrapAngleDelta(curA, chosenA);
}

/**
 * Motor mecánico bidireccional:
 * - Girar el cigüeñal (`target`) mueve bielas, pistones, engranajes, árbol de levas, válvulas y resortes.
 * - Mover un pistón/biela o girar cualquier engranaje/árbol de levas/ventilador gira el cigüeñal y todo el conjunto.
 */
