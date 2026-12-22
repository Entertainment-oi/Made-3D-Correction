import { Vec3 } from '../../../math/Vec3.js';
import { Quat } from '../../../math/Quat.js';
import { Mat4 } from '../../../math/Mat4.js';
import { CONSTRAINT_AXES } from './constants.js';

let _constraintSeq = 1;
export function nextConstraintSeq() {
  return _constraintSeq++;
}

export const _posA = new Vec3();
export const _posB = new Vec3();
export const _curPos = new Vec3();
export const _dir = new Vec3();
export const _up = new Vec3();
export const _colX = new Vec3();
export const _colY = new Vec3();
export const _qParent = new Quat();
export const _qTarget = new Quat();
export const _qLocal = new Quat();
export const _qDelta = new Quat();
export const _scale = new Vec3();
export const _pPos = new Vec3();
export const _pScale = new Vec3();
export const _mat = new Mat4();
export const _invMat = new Mat4();
export const _localPos = new Vec3();
export const _tmpV1 = new Vec3();
export const _tmpV2 = new Vec3();
export const _tmpV3 = new Vec3();

// Seguimiento por WeakMap (no ensucia userData/JSON) para detectar cambios de jerarquía
// después de crear el hidráulico y recordar siempre el "lado positivo" (evitar volteos).
export const _restQuatParentMap = new WeakMap();
export const _anchorRestParentMap = new WeakMap();
export const _ownerRestParentMap = new WeakMap();
export const _ownerAnchorMap = new WeakMap();
export const _posRefLocalOnAMap = new WeakMap();
export const _posRefLocalOnBMap = new WeakMap();
export const _wpLastPosMap = new WeakMap();
export const _wpLastQuatMap = new WeakMap();
export const _wpPrevDistMap = new WeakMap();
export const _wpNextDistMap = new WeakMap();
export const _sepLowerRestDistMap = new WeakMap();
export const _wpExtendedMap = new WeakMap();
export const _wpPrevNodeLastPosMap = new WeakMap();
export const _wpLastDirMap = new WeakMap();
export const _wpNextDirMap = new WeakMap();
export const _wpBendLatchMap = new WeakMap();
export const _wpLastEndBMap = new WeakMap();
export const _chainLastEndBMap = new WeakMap();
export const _chainLastTargetBMap = new WeakMap();
export const _chainCursorMap = new WeakMap();
export const _chainLastPoseMap = new WeakMap();

export function axisVec(axisId, out = new Vec3()) {
  const entry = CONSTRAINT_AXES.find((a) => a.id === axisId) || CONSTRAINT_AXES[0];
  return out.set(entry.vec[0], entry.vec[1], entry.vec[2]);
}

export function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

export function toVec3Array(v, fallback = [0, 0, 0]) {
  if (Array.isArray(v) && v.length >= 3) {
    return [
      Number.isFinite(Number(v[0])) ? Number(v[0]) : fallback[0],
      Number.isFinite(Number(v[1])) ? Number(v[1]) : fallback[1],
      Number.isFinite(Number(v[2])) ? Number(v[2]) : fallback[2],
    ];
  }
  return [fallback[0], fallback[1], fallback[2]];
}

export function toQuatArray(q) {
  if (!q) return null;
  if (Array.isArray(q) && q.length >= 4) {
    const len = Math.hypot(q[0], q[1], q[2], q[3]);
    if (len < 1e-6) return [0, 0, 0, 1];
    return [q[0] / len, q[1] / len, q[2] / len, q[3] / len];
  }
  if (typeof q === 'object' && Number.isFinite(q.w)) {
    const len = Math.hypot(q.x || 0, q.y || 0, q.z || 0, q.w);
    if (len < 1e-6) return [0, 0, 0, 1];
    return [(q.x || 0) / len, (q.y || 0) / len, (q.z || 0) / len, q.w / len];
  }
  return null;
}

export function normalizeArr3(v, fallback = [0, 0, 1]) {
  const a = toVec3Array(v, fallback);
  const len = Math.hypot(a[0], a[1], a[2]);
  if (len < 1e-6) return [fallback[0], fallback[1], fallback[2]];
  return [a[0] / len, a[1] / len, a[2] / len];
}

export function getWorldPos(node, out = new Vec3()) {
  node.updateWorldMatrix(true, false);
  return out.setFromMatrixPosition(node.matrixWorld);
}

export function setNodeWorldPos(node, worldPos) {
  if (node.parent) {
    node.parent.updateWorldMatrix(true, false);
    _invMat.copyInverse(node.parent.matrixWorld);
    _localPos.copy(worldPos).applyMatrix4(_invMat);
    node.position.copy(_localPos);
  } else {
    node.position.copy(worldPos);
  }
  node.updateMatrixWorld(true, true);
}

export function getNodeWorldQuat(node, out = new Quat()) {
  node.updateWorldMatrix(true, false);
  node.matrixWorld.decompose(_pPos, out, _pScale);
  return out.normalize();
}

export function setNodeWorldQuat(node, targetWorldQuat, influence = 1) {
  const w = clamp(Number.isFinite(influence) ? influence : 1, 0, 1);
  if (node.parent) {
    node.parent.updateWorldMatrix(true, false);
    node.parent.matrixWorld.decompose(_pPos, _qParent, _pScale);
    _qParent.normalize().invert();
    _qLocal.copy(_qParent).multiply(targetWorldQuat).normalize();
  } else {
    _qLocal.copy(targetWorldQuat).normalize();
  }
  if (w >= 0.999) {
    node.quaternion.copy(_qLocal);
  } else if (w > 0) {
    node.quaternion.slerp(_qLocal, w);
  }
  node.updateMatrixWorld(true, true);
}

export function transformWorldVec(node, localVec, out = new Vec3()) {
  node.updateWorldMatrix(true, false);
  out.copy(localVec).applyMatrix4(node.matrixWorld);
  return out;
}

export function transformWorldDir(node, localDir, out = new Vec3()) {
  getNodeWorldQuat(node, _qParent);
  return out.copy(localDir).applyQuaternion(_qParent).normalize();
}

/**
 * Busca el ancestro común más cercano entre dos nodos (por ejemplo, la carpeta del brazo grúa).
 * Permite usar su orientación local como referencia `up`, de modo que mover o rotar la carpeta
 * nunca retuerza los cilindros ni las etapas telescópicas.
 */
export function findCommonAncestor(nodeA, nodeB) {
  if (!nodeA || !nodeB) return null;
  const ancestorsA = new Set();
  let cur = nodeA.parent;
  while (cur) {
    ancestorsA.add(cur);
    cur = cur.parent;
  }
  cur = nodeB.parent;
  while (cur) {
    if (ancestorsA.has(cur)) return cur;
    cur = cur.parent;
  }
  return null;
}

/**
 * Descomposición swing-twist: extrae únicamente la rotación (twist) alrededor del eje unitario `axis`
 * para que una articulación R (bisagra) solo pueda girar en el plano de su círculo verde.
 */
export function extractTwistAroundAxis(qDelta, axisArr) {
  const ax = axisArr[0], ay = axisArr[1], az = axisArr[2];
  const dot = qDelta.x * ax + qDelta.y * ay + qDelta.z * az;
  const tx = ax * dot;
  const ty = ay * dot;
  const tz = az * dot;
  const tw = qDelta.w;
  const len = Math.hypot(tx, ty, tz, tw);
  if (len < 1e-6) return new Quat(0, 0, 0, 1);
  return new Quat(tx / len, ty / len, tz / len, tw / len);
}

/**
 * Construye un cuaternión en espacio mundo cuyo eje local `axisId` apunta hacia `worldDir`
 * manteniendo una orientación estable respecto al vector `upHintWorld` (opcional).
 */
export function buildAimWorldQuat(worldDir, axisId = '+y', upAxisId = '+z', out = new Quat(), upHintWorld = null) {
  const fwd = new Vec3().copy(worldDir);
  if (fwd.lengthSq() < 1e-10) return null;
  fwd.normalize();

  const upHint = upHintWorld
    ? _up.copy(upHintWorld).normalize()
    : axisVec(upAxisId, _up);
  if (Math.abs(fwd.dot(upHint)) > 0.96) {
    if (Math.abs(fwd.y) < 0.9) upHint.set(0, 1, 0);
    else upHint.set(0, 0, 1);
  }

  // Base dextrógira (det = +1): side = fwd x upHint, orthoUp = side x fwd
  const side = _colX.crossVectors(fwd, upHint);
  if (side.lengthSq() < 1e-10) return null;
  side.normalize();
  const orthoUp = _colY.crossVectors(side, fwd).normalize();

  const e = _mat.elements;
  let bx;
  let by;
  let bz;
  switch (axisId) {
    case '+y':
      bx = side;
      by = fwd;
      bz = orthoUp;
      break;
    case '-y':
      bx = side.clone().multiplyScalar(-1);
      by = fwd.clone().multiplyScalar(-1);
      bz = orthoUp;
      break;
    case '+z':
      bx = side.clone().multiplyScalar(-1);
      by = orthoUp;
      bz = fwd;
      break;
    case '-z':
      bx = side;
      by = orthoUp;
      bz = fwd.clone().multiplyScalar(-1);
      break;
    case '+x':
      bx = fwd;
      by = orthoUp;
      bz = side;
      break;
    case '-x':
      bx = fwd.clone().multiplyScalar(-1);
      by = orthoUp;
      bz = side.clone().multiplyScalar(-1);
      break;
    default:
      bx = side;
      by = fwd;
      bz = orthoUp;
      break;
  }

  e[0] = bx.x; e[4] = by.x; e[8] = bz.x; e[12] = 0;
  e[1] = bx.y; e[5] = by.y; e[9] = bz.y; e[13] = 0;
  e[2] = bx.z; e[6] = by.z; e[10] = bz.z; e[14] = 0;
  e[3] = 0; e[7] = 0; e[11] = 0; e[15] = 1;
  return out.setFromRotationMatrix(_mat).normalize();
}

export function ensureRestSlideDirs(constraint, nodeA, nodeB) {
  if (!constraint || !nodeA || !nodeB) return;
  if (!constraint._restDirLocalOnA || !constraint._restDirLocalOnB) {
    getWorldPos(nodeA, _posA);
    getWorldPos(nodeB, _posB);
    const diff = new Vec3().subVectors(_posB, _posA);
    if (diff.lengthSq() < 1e-8) return;
    diff.normalize();
    const qAInv = getNodeWorldQuat(nodeA, new Quat()).invert();
    const qBInv = getNodeWorldQuat(nodeB, new Quat()).invert();
    const dA = diff.clone().applyQuaternion(qAInv).normalize();
    const dB = diff.clone().multiplyScalar(-1).applyQuaternion(qBInv).normalize();
    constraint._restDirLocalOnA = [dA.x, dA.y, dA.z];
    constraint._restDirLocalOnB = [dB.x, dB.y, dB.z];
  }
  if (!_posRefLocalOnAMap.has(constraint) && constraint._restDirLocalOnA) {
    _posRefLocalOnAMap.set(constraint, [...constraint._restDirLocalOnA]);
  }
  if (!_posRefLocalOnBMap.has(constraint) && constraint._restDirLocalOnB) {
    _posRefLocalOnBMap.set(constraint, [...constraint._restDirLocalOnB]);
  }
}
