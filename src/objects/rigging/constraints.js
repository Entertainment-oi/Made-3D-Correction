import { Vec3 } from '../../math/Vec3.js';
import { Quat } from '../../math/Quat.js';
import { Mat4 } from '../../math/Mat4.js';

export const CONSTRAINT_TYPES = Object.freeze({
  aim: { id: 'aim', label: 'Apuntar a (Track To)', badge: 'Aim' },
  piston: { id: 'piston', label: 'Pistón hidráulico', badge: 'Pistón' },
  limitDist: { id: 'limitDist', label: 'Límite de distancia', badge: 'Límite' },
  hinge: { id: 'hinge', label: 'Bisagra (R · 1 eje)', badge: 'R' },
  ball: { id: 'ball', label: 'Rótula (R2 · Libre)', badge: 'R2' },
  waypoint: { id: 'waypoint', label: 'Punto / Articulación intermedia', badge: 'RINT' },
  crank: { id: 'crank', label: 'Motor (biela-manivela)', badge: 'Motor' },
});

export const CONSTRAINT_AXES = Object.freeze([
  { id: '+y', label: '+Y', vec: [0, 1, 0] },
  { id: '-y', label: '-Y', vec: [0, -1, 0] },
  { id: '+z', label: '+Z', vec: [0, 0, 1] },
  { id: '-z', label: '-Z', vec: [0, 0, -1] },
  { id: '+x', label: '+X', vec: [1, 0, 0] },
  { id: '-x', label: '-X', vec: [-1, 0, 0] },
]);

const _posA = new Vec3();
const _posB = new Vec3();
const _curPos = new Vec3();
const _dir = new Vec3();
const _up = new Vec3();
const _colX = new Vec3();
const _colY = new Vec3();
const _qParent = new Quat();
const _qTarget = new Quat();
const _qLocal = new Quat();
const _qDelta = new Quat();
const _scale = new Vec3();
const _pPos = new Vec3();
const _pScale = new Vec3();
const _mat = new Mat4();
const _invMat = new Mat4();
const _localPos = new Vec3();
const _tmpV1 = new Vec3();
const _tmpV2 = new Vec3();
const _tmpV3 = new Vec3();

// Seguimiento por WeakMap (no ensucia userData/JSON) para detectar cambios de jerarquía
// después de crear el hidráulico y recordar siempre el "lado positivo" (evitar volteos).
const _restQuatParentMap = new WeakMap();
const _anchorRestParentMap = new WeakMap();
const _ownerRestParentMap = new WeakMap();
const _ownerAnchorMap = new WeakMap();
const _posRefLocalOnAMap = new WeakMap();
const _posRefLocalOnBMap = new WeakMap();
const _wpLastPosMap = new WeakMap();
const _wpLastQuatMap = new WeakMap();
const _wpPrevDistMap = new WeakMap();
const _wpNextDistMap = new WeakMap();
const _sepLowerRestDistMap = new WeakMap();
const _wpExtendedMap = new WeakMap();
const _wpPrevNodeLastPosMap = new WeakMap();
const _wpLastDirMap = new WeakMap();
const _wpNextDirMap = new WeakMap();
const _wpBendLatchMap = new WeakMap();
const _wpLastEndBMap = new WeakMap();
const _chainLastEndBMap = new WeakMap();
const _chainLastTargetBMap = new WeakMap();
const _chainCursorMap = new WeakMap();
const _chainLastPoseMap = new WeakMap();

const ALIGN_STRAIGHT_DOT = Math.cos((1.8 * Math.PI) / 180); // ~1.8° -> línea recta/alineada (permite meter el pistón)
const ALIGN_MAGNET_DOT = Math.cos((2.8 * Math.PI) / 180); // ~2.8° -> mini imán corto y preciso
const JOINT_STRAIGHT_SNAP_DOT = Math.cos((1.2 * Math.PI) / 180); // ~1.2° -> imán fino por articulación (no aplana curvas suaves)
const QUAT_MAGNET_DOT = Math.cos((1.5 * Math.PI) / 180); // ~3° de rotación total -> imán corto a rotación recta

export function normalizeWaypointRole(role) {
  if (role === 'RINT2' || role === 'INT2') return 'RINT2';
  if (role === 'RINT' || role === 'INT') return 'RINT';
  return 'P';
}

let _constraintSeq = 1;

function axisVec(axisId, out = new Vec3()) {
  const entry = CONSTRAINT_AXES.find((a) => a.id === axisId) || CONSTRAINT_AXES[0];
  return out.set(entry.vec[0], entry.vec[1], entry.vec[2]);
}

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function toVec3Array(v, fallback = [0, 0, 0]) {
  if (Array.isArray(v) && v.length >= 3) {
    return [
      Number.isFinite(Number(v[0])) ? Number(v[0]) : fallback[0],
      Number.isFinite(Number(v[1])) ? Number(v[1]) : fallback[1],
      Number.isFinite(Number(v[2])) ? Number(v[2]) : fallback[2],
    ];
  }
  return [fallback[0], fallback[1], fallback[2]];
}

function toQuatArray(q) {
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

function normalizeArr3(v, fallback = [0, 0, 1]) {
  const a = toVec3Array(v, fallback);
  const len = Math.hypot(a[0], a[1], a[2]);
  if (len < 1e-6) return [fallback[0], fallback[1], fallback[2]];
  return [a[0] / len, a[1] / len, a[2] / len];
}

function getWorldPos(node, out = new Vec3()) {
  node.updateWorldMatrix(true, false);
  return out.setFromMatrixPosition(node.matrixWorld);
}

function setNodeWorldPos(node, worldPos) {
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

function getNodeWorldQuat(node, out = new Quat()) {
  node.updateWorldMatrix(true, false);
  node.matrixWorld.decompose(_pPos, out, _pScale);
  return out.normalize();
}

function setNodeWorldQuat(node, targetWorldQuat, influence = 1) {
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

function transformWorldVec(node, localVec, out = new Vec3()) {
  node.updateWorldMatrix(true, false);
  out.copy(localVec).applyMatrix4(node.matrixWorld);
  return out;
}

function transformWorldDir(node, localDir, out = new Vec3()) {
  getNodeWorldQuat(node, _qParent);
  return out.copy(localDir).applyQuaternion(_qParent).normalize();
}

/**
 * Busca el ancestro común más cercano entre dos nodos (por ejemplo, la carpeta del brazo grúa).
 * Permite usar su orientación local como referencia `up`, de modo que mover o rotar la carpeta
 * nunca retuerza los cilindros ni las etapas telescópicas.
 */
function findCommonAncestor(nodeA, nodeB) {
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
function extractTwistAroundAxis(qDelta, axisArr) {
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
function buildAimWorldQuat(worldDir, axisId = '+y', upAxisId = '+z', out = new Quat(), upHintWorld = null) {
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

export function createConstraintRecord(type = 'aim', opts = {}) {
  const safeType = CONSTRAINT_TYPES[type] ? type : 'aim';
  const id = opts.id || `c_${Date.now().toString(36)}_${_constraintSeq++}`;
  const rec = {
    id,
    type: safeType,
    name: typeof opts.name === 'string' && opts.name.trim()
      ? opts.name.trim()
      : CONSTRAINT_TYPES[safeType].label,
    enabled: opts.enabled !== false,
    target: opts.target || null,
    anchorB: opts.anchorB || null,
    axis: CONSTRAINT_AXES.some((a) => a.id === opts.axis) ? opts.axis : '+y',
    upAxis: CONSTRAINT_AXES.some((a) => a.id === opts.upAxis) ? opts.upAxis : '+z',
    slide: Number.isFinite(Number(opts.slide)) ? clamp(Number(opts.slide), 0, 1) : 0,
    flip: Boolean(opts.flip),
    followPosition: opts.followPosition !== false,
    useMinDist: Boolean(opts.useMinDist),
    minDist: Number.isFinite(Number(opts.minDist)) ? Math.max(0, Number(opts.minDist)) : 0.2,
    useMaxDist: Boolean(opts.useMaxDist),
    maxDist: Number.isFinite(Number(opts.maxDist)) ? Math.max(0.01, Number(opts.maxDist)) : 5.0,
    minNextDist: Number.isFinite(Number(opts.minNextDist)) && Number(opts.minNextDist) > 0
      ? Number(opts.minNextDist)
      : null,
    maxNextDist: Number.isFinite(Number(opts.maxNextDist)) && Number(opts.maxNextDist) > 0
      ? Number(opts.maxNextDist)
      : null,
    clampToSegment: Boolean(opts.clampToSegment),
    clampToTip: Boolean(opts.clampToTip),
    rideWithSeparator: Boolean(opts.rideWithSeparator),
    stayPutBelowSeparator: Boolean(opts.stayPutBelowSeparator),
    restSegDist: Number.isFinite(Number(opts.restSegDist)) && Number(opts.restSegDist) > 0
      ? Number(opts.restSegDist)
      : null,
    telescoping: Boolean(opts.telescoping),
    influence: Number.isFinite(Number(opts.influence)) ? clamp(Number(opts.influence), 0, 1) : 1,
    // Metadatos para conjuntos hidráulicos rápidos y articulaciones R / R2
    rigId: typeof opts.rigId === 'string' && opts.rigId ? opts.rigId : null,
    rigName: typeof opts.rigName === 'string' && opts.rigName ? opts.rigName : null,
    rigRole: typeof opts.rigRole === 'string' && opts.rigRole ? opts.rigRole : null,
    stageIndex: Number.isInteger(opts.stageIndex) ? opts.stageIndex : null,
    enforceStroke: Boolean(opts.enforceStroke),
    lockAxes: opts.lockAxes !== false,
    restQuat: toQuatArray(opts.restQuat),
    localOffset: toVec3Array(opts.localOffset, [0, 0, 0]),
    axisDir: normalizeArr3(opts.axisDir, [0, 0, 1]),
    snapMode: typeof opts.snapMode === 'string' ? opts.snapMode : 'center',
    markerRadius: Number.isFinite(Number(opts.markerRadius)) ? clamp(Number(opts.markerRadius), 0.06, 1.5) : 0.22,
    moveMode: opts.moveMode === 'stretch' ? 'stretch' : 'freeze',
    linkedTargets: Array.isArray(opts.linkedTargets) ? opts.linkedTargets.filter(Boolean) : [],
    isPreview: Boolean(opts.isPreview),
    crankRadius: Number(opts.crankRadius) || 0,
    rodLength: Number(opts.rodLength) || 0,
    phase: Number(opts.phase) || 0,
    gearRatio: Number.isFinite(Number(opts.gearRatio)) && Number(opts.gearRatio) !== 0
      ? Number(opts.gearRatio)
      : 1,
  };
  return rec;
}

export function getNodeConstraints(node) {
  if (!node || !node.userData || !Array.isArray(node.userData.constraints)) return [];
  return node.userData.constraints;
}

export function addNodeConstraint(node, type = 'aim', opts = {}) {
  if (!node) return null;
  if (!node.userData) node.userData = {};
  if (!Array.isArray(node.userData.constraints)) node.userData.constraints = [];
  // Un mismo objeto solo puede tener una articulación principal (R o R2) para evitar conflictos
  if (type === 'hinge' || type === 'ball') {
    node.userData.constraints = node.userData.constraints.filter(
      (existing) => !existing || (existing.type !== 'hinge' && existing.type !== 'ball')
    );
  }
  const nextOpts = { ...opts };
  if ((type === 'hinge' || type === 'limitDist' || type === 'waypoint') && !nextOpts.restQuat && node.quaternion) {
    nextOpts.restQuat = [node.quaternion.x, node.quaternion.y, node.quaternion.z, node.quaternion.w];
  }
  const rec = createConstraintRecord(type, nextOpts);
  node.userData.constraints.push(rec);
  return rec;
}

export function removeNodeConstraint(node, constraintId) {
  const list = getNodeConstraints(node);
  const idx = list.findIndex((c) => c && c.id === constraintId);
  if (idx < 0) return false;
  list.splice(idx, 1);
  if (list.length === 0 && node.userData) {
    delete node.userData.constraints;
  }
  return true;
}

function isNodeAliveInScene(node, scene) {
  if (!node) return false;
  let cur = node;
  while (cur) {
    if (cur === scene) return true;
    cur = cur.parent;
  }
  return false;
}

function nodeHasJoint(node, type = null) {
  const list = getNodeConstraints(node);
  return list.some((c) => {
    if (!c || c.enabled === false) return false;
    if (type === 'R' || type === 'hinge') return c.type === 'hinge';
    if (type === 'R2' || type === 'ball') return c.type === 'ball';
    return c.type === 'hinge' || c.type === 'ball';
  });
}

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

/**
 * Busca la articulación R (bisagra) o R2 (rótula) más cercana en la cadena padre de `anchorB`.
 * Se detiene en `anchorA` o en una Carpeta (`isFolder`) para nunca rotar carpetas contenedoras.
 */
function findStrokeJointPivot(anchorB, anchorA, scene) {
  let cur = anchorB?.parent || null;
  while (cur && cur !== scene && cur !== anchorA) {
    if (cur.isFolder) break;
    const list = getNodeConstraints(cur);
    const hinge = list.find((c) => c && c.enabled !== false && c.type === 'hinge');
    if (hinge) return { node: cur, joint: hinge };
    const ball = list.find((c) => c && c.enabled !== false && c.type === 'ball');
    if (ball) return { node: cur, joint: ball };
    cur = cur.parent;
  }
  return null;
}

/**
 * Hace cumplir el bloqueo de 1 eje de una articulación R (bisagra):
 * elimina cualquier rotación fuera del eje indicado por el círculo verde (swing-twist).
 */
function enforceHingeAxisLock(node, c) {
  if (!node || !c || c.enabled === false || c.type !== 'hinge' || c.lockAxes === false) return false;
  const prevParent = _restQuatParentMap.get(c);
  if (prevParent !== undefined && prevParent !== node.parent && node.quaternion) {
    // El nodo cambió de padre después de crear el hidráulico: recalibrar restQuat en el nuevo espacio padre
    c.restQuat = [node.quaternion.x, node.quaternion.y, node.quaternion.z, node.quaternion.w];
    _restQuatParentMap.set(c, node.parent);
    return false;
  }
  if (!c.restQuat) {
    c.restQuat = [node.quaternion.x, node.quaternion.y, node.quaternion.z, node.quaternion.w];
    _restQuatParentMap.set(c, node.parent);
    return false;
  }
  if (prevParent === undefined) {
    _restQuatParentMap.set(c, node.parent);
  }
  const rest = new Quat(c.restQuat[0], c.restQuat[1], c.restQuat[2], c.restQuat[3]).normalize();
  const invRest = rest.clone().invert();
  const qCur = node.quaternion.clone().normalize();
  // qDelta = invRest * qCur (rotación local respecto a la pose base)
  const qDelta = invRest.multiply(qCur).normalize();
  const axis = normalizeArr3(c.axisDir, [0, 0, 1]);
  const qTwist = extractTwistAroundAxis(qDelta, axis);
  const qLocked = rest.multiply(qTwist).normalize();

  // Evitar escrituras innecesarias si ya está alineado al eje
  const dot = Math.abs(qCur.x * qLocked.x + qCur.y * qLocked.y + qCur.z * qLocked.z + qCur.w * qLocked.w);
  if (dot > 0.99999) return false;

  node.quaternion.copy(qLocked);
  node.updateMatrixWorld(true, true);
  return true;
}

function findActiveHingeOnNode(node) {
  if (!node) return null;
  const list = getNodeConstraints(node);
  return list.find((c) => c && c.enabled !== false && c.type === 'hinge' && c.lockAxes !== false) || null;
}

function findActiveBallOnNode(node) {
  if (!node) return null;
  const list = getNodeConstraints(node);
  return list.find((c) => c && c.enabled !== false && c.type === 'ball') || null;
}

function isSameOrDescendant(node, ancestor) {
  if (!node || !ancestor) return false;
  let cur = node;
  while (cur) {
    if (cur === ancestor) return true;
    cur = cur.parent;
  }
  return false;
}

function isPistonStageNode(node) {
  return getNodeConstraints(node).some((c) => c && c.enabled !== false && c.type === 'piston');
}

function getMoveTargetForAnchor(anchorFixed, movingEnd, scene) {
  let targetMoveNode = movingEnd;
  const p = movingEnd?.parent;
  if (p && p !== scene && !p.isFolder && p !== anchorFixed && !isPistonStageNode(p)) {
    if (!isSameOrDescendant(anchorFixed, p)) {
      targetMoveNode = p;
    }
  }
  return targetMoveNode;
}

/**
 * Decide qué extremo (A o B) está siendo arrastrado por el usuario y cuál actúa como anclaje fijo.
 * Prioridad:
 * 1) Si la selección activa en el visor es un extremo o su padre (y no el otro), ese es el móvil.
 * 2) Si ambos (o ninguno) están seleccionados, compara cuánto se desplazaron desde el frame anterior.
 */
function resolveAnchorAndMover(nodeA, nodeB, constraint, options = {}) {
  const selected = options?.selected || null;
  const selectedList = Array.isArray(options?.selectedList) ? options.selectedList : (selected ? [selected] : []);

  let selA = false;
  let selB = false;
  for (const s of selectedList) {
    if (!s || s.isFolder) continue;
    if (isSameOrDescendant(nodeA, s)) selA = true;
    if (isSameOrDescendant(nodeB, s)) selB = true;
  }

  getWorldPos(nodeA, _posA);
  getWorldPos(nodeB, _posB);

  const lastA = constraint?._lastPosA;
  const lastB = constraint?._lastPosB;
  const movedA = lastA ? Math.hypot(_posA.x - lastA[0], _posA.y - lastA[1], _posA.z - lastA[2]) : 0;
  const movedB = lastB ? Math.hypot(_posB.x - lastB[0], _posB.y - lastB[1], _posB.z - lastB[2]) : 0;

  // Si solo se movió uno (ej. deshacer), ese es el móvil aunque el seleccionado sea el otro
  if (movedA > 1e-4 && movedB <= 1e-4) return { fixed: nodeB, mover: nodeA, moverIsA: true };
  if (movedB > 1e-4 && movedA <= 1e-4) return { fixed: nodeA, mover: nodeB, moverIsA: false };

  // Preferir el extremo seleccionado cuando solo uno está seleccionado
  if (selA && !selB) return { fixed: nodeB, mover: nodeA, moverIsA: true };
  if (selB && !selA) return { fixed: nodeA, mover: nodeB, moverIsA: false };

  // Si ninguno está claramente seleccionado, elegir el que realmente se movió más
  if (movedA > movedB + 1e-4) return { fixed: nodeB, mover: nodeA, moverIsA: true };
  return { fixed: nodeA, mover: nodeB, moverIsA: false };
}

function saveLastEndpoints(constraint, nodeA, nodeB) {
  if (!constraint || !nodeA || !nodeB) return;
  getWorldPos(nodeA, _posA);
  getWorldPos(nodeB, _posB);
  constraint._lastPosA = [_posA.x, _posA.y, _posA.z];
  constraint._lastPosB = [_posB.x, _posB.y, _posB.z];
  const d = new Vec3().subVectors(_posB, _posA);
  constraint._lastRelA = d.clone().applyQuaternion(getNodeWorldQuat(nodeA, new Quat()).invert()).toArray();
  constraint._lastRelB = d.multiplyScalar(-1).applyQuaternion(getNodeWorldQuat(nodeB, new Quat()).invert()).toArray();
}

/** Separación anterior (mover - fixed) en mundo, o null si aún no hay historial. */
function getPrevOffset(constraint, fixed, moverIsA) {
  const rel = moverIsA ? constraint?._lastRelB : constraint?._lastRelA;
  if (!rel) return null;
  return new Vec3(rel[0], rel[1], rel[2]).applyQuaternion(getNodeWorldQuat(fixed, new Quat()));
}

function ensureRestSlideDirs(constraint, nodeA, nodeB) {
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

function getPositiveRefDirW(fixed, constraint, moverIsA, fallbackLocalAxis, hingeFixed = null) {
  const map = moverIsA ? _posRefLocalOnBMap : _posRefLocalOnAMap;
  const hasJoint = Boolean(findActiveBallOnNode(fixed) || hingeFixed);
  const localArr = (hasJoint && constraint ? map.get(constraint) : null)
    || (Array.isArray(fallbackLocalAxis) && fallbackLocalAxis.length >= 3 ? fallbackLocalAxis : [0, 1, 0]);
  const localV = new Vec3(localArr[0], localArr[1], localArr[2]);
  if (localV.lengthSq() < 1e-8) localV.set(0, 1, 0);
  const dirW = transformWorldDir(fixed, localV.normalize(), new Vec3());
  if (hingeFixed) {
    const planeN = transformWorldDir(fixed, new Vec3(...normalizeArr3(hingeFixed.axisDir, [0, 0, 1])), new Vec3());
    dirW.addScaledVector(planeN, -dirW.dot(planeN));
    if (dirW.lengthSq() > 1e-8) dirW.normalize();
    else dirW.copy(transformWorldDir(fixed, new Vec3(0, 1, 0), new Vec3()));
  }
  return dirW;
}

function recordPositiveRefDir(constraint, moverIsA, fixed, worldDir) {
  if (!constraint || !fixed || !worldDir || worldDir.lengthSq() < 1e-8) return;
  const qInv = getNodeWorldQuat(fixed, new Quat()).invert();
  const localD = worldDir.clone().normalize().applyQuaternion(qInv).normalize();
  const map = moverIsA ? _posRefLocalOnBMap : _posRefLocalOnAMap;
  map.set(constraint, [localD.x, localD.y, localD.z]);
}

/**
 * Regla del pivote opuesto para TRASLACIÓN (`Move Gizmo`) cuando mueves `mover` y `fixed` actúa de pivote:
 * - `fixed` tiene `R2` (rótula): **`mover` se mueve libre en 3D** (esfera `[minDist, maxDist]`).
 * - `fixed` tiene `R` (bisagra): **`mover` solo se mueve en el plano del círculo verde de `fixed`**.
 *   (Incluso en `R + R`, nunca se bloquean mutuamente: cada lado usa el `R` opuesto como pivote.)
 * - `fixed` NO tiene `R` ni `R2`: **`mover` solo puede deslizarse en línea recta** sobre el eje del pistón,
 *   sin poder orbitar hacia los lados (incluso si `mover` sí tiene `R` o `R2`).
 *
 * La ROTACIÓN propia de `mover` se controla por separado según la articulación del propio `mover`.
 */
function enforceAnchorMotionPlane(fixed, mover, scene, slideAxisId = '+y', restDirLocalOnFixed = null, prevOffset = null) {
  if (!fixed || !mover || fixed === mover) return false;
  if (!isNodeAliveInScene(fixed, scene) || !isNodeAliveInScene(mover, scene)) return false;

  // Si mover ya está montado sobre un pivote articular (ej. brazo grúa), el pivote gobierna su arco
  const pivotInfo = findStrokeJointPivot(mover, fixed, scene);
  if (pivotInfo?.node) return false;

  const hingeFixed = findActiveHingeOnNode(fixed);
  const ballFixed = findActiveBallOnNode(fixed);

  // Caso 1: El pivote opuesto (fixed) es R2 => libertad total en 3D para mover
  if (ballFixed) return false;

  getWorldPos(fixed, _posA);
  getWorldPos(mover, _posB);
  _dir.subVectors(_posB, _posA);

  // Con historial: recortar solo lo que se movió ahora, conservando la pose donde la dejó el usuario
  if (prevOffset && prevOffset.lengthSq() > 1e-8) {
    const delta = new Vec3().subVectors(_dir, prevOffset);
    if (delta.lengthSq() < 1e-8) return false;
    const blocked = new Vec3();
    if (hingeFixed) {
      const n = transformWorldDir(fixed, new Vec3(...normalizeArr3(hingeFixed.axisDir, [0, 0, 1])), new Vec3());
      blocked.copy(n).multiplyScalar(delta.dot(n));
    } else {
      const u = prevOffset.clone().normalize();
      blocked.copy(delta).addScaledVector(u, -delta.dot(u));
    }
    if (blocked.lengthSq() < 1e-8) return false;
    const node = getMoveTargetForAnchor(fixed, mover, scene);
    const w = getWorldPos(node, _curPos);
    w.sub(blocked);
    setNodeWorldPos(node, w);
    return true;
  }

  // Caso 2: El pivote opuesto (fixed) es R => mover se desliza en el plano del círculo verde de fixed
  // (Sin intersectar con el R de mover, para que R + R nunca se bloqueen uno al otro)
  if (hingeFixed) {
    const planeNormal = transformWorldDir(fixed, new Vec3(...normalizeArr3(hingeFixed.axisDir, [0, 0, 1])), new Vec3());
    const outOfPlane = _dir.dot(planeNormal);
    if (Math.abs(outOfPlane) < 1e-4) return false;

    const moveNode = getMoveTargetForAnchor(fixed, mover, scene);
    const curW = getWorldPos(moveNode, _curPos);
    curW.addScaledVector(planeNormal, -outOfPlane);
    setNodeWorldPos(moveNode, curW);
    return true;
  }

  // Caso 3: El pivote opuesto (fixed) NO tiene R ni R2 => solo deslizar en línea recta sobre el eje del pistón
  const localAxis = Array.isArray(restDirLocalOnFixed) && restDirLocalOnFixed.length >= 3
    ? new Vec3(restDirLocalOnFixed[0], restDirLocalOnFixed[1], restDirLocalOnFixed[2])
    : axisVec(slideAxisId, new Vec3());
  if (localAxis.lengthSq() < 1e-8) localAxis.set(0, 1, 0);
  localAxis.normalize();
  const slideDirW = transformWorldDir(fixed, localAxis, new Vec3());
  const proj = _dir.dot(slideDirW);
  const onLine = _tmpV1.copy(slideDirW).multiplyScalar(proj);
  const perp = _tmpV2.subVectors(_dir, onLine);
  if (perp.lengthSq() < 1e-8) return false;

  const moveNode = getMoveTargetForAnchor(fixed, mover, scene);
  const curW = getWorldPos(moveNode, _curPos);
  curW.sub(perp);
  setNodeWorldPos(moveNode, curW);
  return true;
}

/**
 * Hace "tope real" ("hacer fuerza") cuando la distancia entre A y B intenta salirse de [minDist, maxDist]:
 * - Si hay un ancestro con articulación R: gira SOLO en su eje verde hasta el ángulo exacto de tope.
 * - Si hay un ancestro con articulación R2: gira por el arco mínimo hasta el tope.
 * - Si NO hay R/R2: bloquea el giro de la pieza y frena su posición (o la de su padre directo no-carpeta)
 *   para que el usuario no pueda jalarlo más allá del límite.
 */
function enforceStrokeLimit(anchorA, anchorB, minDist, maxDist, scene, influence = 1, ctx = null) {
  if (!anchorA || !anchorB || anchorA === anchorB) return false;
  if (!isNodeAliveInScene(anchorA, scene) || !isNodeAliveInScene(anchorB, scene)) return false;

  const safeMin = Math.max(Number.isFinite(Number(minDist)) ? Number(minDist) : 0, 0.04);
  const effectiveMax = Number.isFinite(Number(maxDist)) ? Math.max(safeMin, Number(maxDist)) : Infinity;
  const constraint = ctx?.constraint || null;
  const moverIsA = Boolean(ctx?.moverIsA);
  const restDirLocalOnFixed = ctx?.restDirLocalOnFixed || null;
  const slideAxisId = ctx?.slideAxisId || '+y';

  const hingeFixed = findActiveHingeOnNode(anchorA);
  const ballFixed = findActiveBallOnNode(anchorA);
  const fallbackLocal = Array.isArray(restDirLocalOnFixed) && restDirLocalOnFixed.length >= 3
    ? restDirLocalOnFixed
    : axisVec(slideAxisId, new Vec3()).toArray();
  const prevOffset = getPrevOffset(constraint, anchorA, moverIsA);
  const refDirW = prevOffset && prevOffset.lengthSq() > 1e-8
    ? prevOffset.normalize()
    : getPositiveRefDirW(anchorA, constraint, moverIsA, fallbackLocal, hingeFixed);

  getWorldPos(anchorA, _posA);
  getWorldPos(anchorB, _posB);
  _dir.subVectors(_posB, _posA);
  const dist = _dir.length();
  const signedAlongRef = _dir.dot(refDirW);
  const crossedSide = dist < 1e-4 || signedAlongRef <= 1e-3;

  const pivotInfo = findStrokeJointPivot(anchorB, anchorA, scene);
  if (pivotInfo?.node) {
    const pivotNode = pivotInfo.node;
    const joint = pivotInfo.joint;
    const pivotPos = getWorldPos(pivotNode, new Vec3());
    const rVec = new Vec3().subVectors(_posB, pivotPos);
    const aVec = new Vec3().subVectors(_posA, pivotPos);
    const rLen = rVec.length();
    const aLen = aVec.length();

    const targetDist = clamp(dist, safeMin, effectiveMax);
    if (!crossedSide && Math.abs(targetDist - dist) < 1e-4) {
      if (dist > safeMin * 0.5 && signedAlongRef > 0.02) {
        recordPositiveRefDir(constraint, moverIsA, anchorA, _dir);
      }
      return false;
    }

    if (rLen > 1e-4 && aLen > 1e-4) {
      if (joint.type === 'hinge') {
        const axisLocal = normalizeArr3(joint.axisDir, [0, 0, 1]);
        const axisWorld = transformWorldDir(pivotNode, new Vec3(...axisLocal), new Vec3());
        const rDot = rVec.dot(axisWorld);
        const aDot = aVec.dot(axisWorld);
        const rProj = new Vec3().copy(rVec).addScaledVector(axisWorld, -rDot);
        const aProj = new Vec3().copy(aVec).addScaledVector(axisWorld, -aDot);
        const rP = rProj.length();
        const aP = aProj.length();
        const axialDiff = rDot - aDot;
        const planarTargetSq = targetDist * targetDist - axialDiff * axialDiff;

        if (rP > 1e-4 && aP > 1e-4 && planarTargetSq >= 0) {
          const cosPhi = clamp((rP * rP + aP * aP - planarTargetSq) / (2 * rP * aP), -1, 1);
          const phi = Math.acos(cosPhi);
          const curCos = clamp(rProj.dot(aProj) / (rP * aP), -1, 1);
          const curCross = new Vec3().crossVectors(aProj, rProj).dot(axisWorld);
          const curSigned = Math.atan2(curCross, curCos * rP * aP);
          let d1 = phi - curSigned;
          let d2 = -phi - curSigned;
          while (d1 > Math.PI) d1 -= Math.PI * 2;
          while (d1 < -Math.PI) d1 += Math.PI * 2;
          while (d2 > Math.PI) d2 -= Math.PI * 2;
          while (d2 < -Math.PI) d2 += Math.PI * 2;
          // Elegir la rama más cercana y permitir recuperar si el brazo cruzó el límite
          const bestDelta = Math.abs(d1) <= Math.abs(d2) ? d1 : d2;
          const maxAllowed = crossedSide ? Math.PI * 0.98 : Math.PI * 0.85;
          if (Math.abs(bestDelta) <= maxAllowed) {
            const qCur = getNodeWorldQuat(pivotNode, new Quat());
            _qDelta.setFromAxisAngle(axisWorld, bestDelta * influence);
            _qTarget.copy(_qDelta).multiply(qCur).normalize();
            setNodeWorldQuat(pivotNode, _qTarget, 1);
            enforceHingeAxisLock(pivotNode, joint);
            return true;
          }
        }
      } else {
        const cosPhi = clamp((rLen * rLen + aLen * aLen - targetDist * targetDist) / (2 * rLen * aLen), -1, 1);
        const phi = Math.acos(cosPhi);
        const curCos = clamp(rVec.dot(aVec) / (rLen * aLen), -1, 1);
        const curAngle = Math.acos(curCos);
        const rotAxis = new Vec3().crossVectors(aVec, rVec);
        if (rotAxis.lengthSq() > 1e-8) {
          rotAxis.normalize();
          const delta = (phi - curAngle) * influence;
          if (Math.abs(delta) <= Math.PI * 0.9) {
            const qCur = getNodeWorldQuat(pivotNode, new Quat());
            _qDelta.setFromAxisAngle(rotAxis, delta);
            _qTarget.copy(_qDelta).multiply(qCur).normalize();
            setNodeWorldQuat(pivotNode, _qTarget, 1);
            return true;
          }
        }
      }
    }
    return false;
  }

  // Sin pivote articular en ancestros: tope ESTRICTO en [safeMin, effectiveMax] y NUNCA cruzar al lado opuesto!
  let desiredMoverW = null;
  if (!hingeFixed && !ballFixed) {
    // Línea recta (sin R ni R2): clampa la distancia CON SIGNO sobre el eje positivo
    const clampedSigned = clamp(signedAlongRef, safeMin, effectiveMax);
    if (!crossedSide && Math.abs(clampedSigned - signedAlongRef) < 1e-4 && dist <= effectiveMax + 1e-4 && dist >= safeMin - 1e-4) {
      return false;
    }
    desiredMoverW = new Vec3().copy(_posA).addScaledVector(refDirW, clampedSigned);
  } else if (crossedSide) {
    // Intentó encogerse más allá de A y pasarse al otro lado => devolver estrictamente al lado positivo!
    desiredMoverW = new Vec3().copy(_posA).addScaledVector(refDirW, safeMin);
  } else {
    const targetDist = clamp(dist, safeMin, effectiveMax);
    if (Math.abs(targetDist - dist) < 1e-4) {
      if (signedAlongRef > 0.05) {
        recordPositiveRefDir(constraint, moverIsA, anchorA, _dir);
      }
      return false;
    }
    const unitDir = new Vec3().copy(_dir).multiplyScalar(1 / dist);
    if (unitDir.dot(refDirW) > 0.05) {
      recordPositiveRefDir(constraint, moverIsA, anchorA, unitDir);
    }
    desiredMoverW = new Vec3().copy(_posA).addScaledVector(unitDir, targetDist);
  }

  const shiftVec = new Vec3().subVectors(desiredMoverW, _posB);
  if (shiftVec.lengthSq() < 1e-10) return false;
  // Al frenar un tope duro o evitar volteo, aplicar fuerza completa para que nunca se estire de más ni traspase
  if (!crossedSide && dist <= effectiveMax && influence < 0.999) {
    shiftVec.multiplyScalar(influence);
  }

  const targetMoveNode = getMoveTargetForAnchor(anchorA, anchorB, scene);
  const curW = getWorldPos(targetMoveNode, _curPos);
  curW.add(shiftVec);
  setNodeWorldPos(targetMoveNode, curW);
  return true;
}

/**
 * Si una pieza forma parte de un pistón como anclaje (sin R y sin R2 propios),
 * mantiene su rotación fija (solo se puede deslizar o mover junto con su carpeta).
 */
function enforceOptionalJointRotationLock(node, restMap) {
  if (!node || node.isFolder) return false;
  if (nodeHasJoint(node)) return false; // Si tiene R o R2, su propia lógica controla la rotación
  const saved = restMap.get(node);
  if (!saved) return false;
  const qCur = node.quaternion;
  const dot = Math.abs(qCur.x * saved[0] + qCur.y * saved[1] + qCur.z * saved[2] + qCur.w * saved[3]);
  if (dot > 0.99999) return false;
  node.quaternion.set(saved[0], saved[1], saved[2], saved[3]);
  node.updateMatrixWorld(true, true);
  return true;
}

function getPistonUpHint(fixed, mover, upAxisId = '+z') {
  const hingeFixed = findActiveHingeOnNode(fixed);
  if (hingeFixed) {
    const axisLocal = normalizeArr3(hingeFixed.axisDir, [0, 0, 1]);
    return transformWorldDir(fixed, new Vec3(...axisLocal), new Vec3());
  }
  const hingeMover = findActiveHingeOnNode(mover);
  if (hingeMover) {
    const axisLocal = normalizeArr3(hingeMover.axisDir, [0, 0, 1]);
    return transformWorldDir(mover, new Vec3(...axisLocal), new Vec3());
  }
  const common = findCommonAncestor(fixed, mover);
  const localUp = axisVec(upAxisId, new Vec3());
  if (common && !common.isScene) {
    return transformWorldDir(common, localUp, new Vec3());
  }
  return localUp;
}

/**
 * Si un anclaje es hijo directo de un bloque sólido (no carpeta) que no contiene al otro anclaje
 * ni tiene articulación propia, replica el bloqueo de rotación del anclaje en ese bloque padre.
 * Así, por ejemplo, si `Cubo B` es padre de un anclaje sin R/R2, no se podrá rotar `Cubo B`;
 * si `Cubo A` es padre de un anclaje con R, `Cubo A` solo rotará en su eje R;
 * y si es padre de R2, rotará libremente en 3D.
 */
function getSolidOwnerParentForAnchor(anchor, otherAnchor, scene) {
  const p = anchor?.parent;
  if (!p || p === scene || p.isFolder || p === otherAnchor) return null;
  if (isPistonStageNode(p)) return null;
  if (isSameOrDescendant(otherAnchor, p)) return null;
  if (nodeHasJoint(p)) return null;
  return p;
}

function syncOwnerRestQuat(owner, anchor) {
  if (!owner?.quaternion) return false;
  if (!owner.userData) owner.userData = {};
  const prevParent = _ownerRestParentMap.get(owner);
  const prevAnchor = _ownerAnchorMap.get(owner);
  const needSeed =
    !owner.userData._hydParentRestQuat ||
    (prevParent !== undefined && prevParent !== owner.parent) ||
    (prevAnchor !== undefined && prevAnchor !== anchor);
  if (needSeed) {
    owner.userData._hydParentRestQuat = [
      owner.quaternion.x, owner.quaternion.y, owner.quaternion.z, owner.quaternion.w,
    ];
    _ownerRestParentMap.set(owner, owner.parent);
    _ownerAnchorMap.set(owner, anchor);
    return true;
  }
  if (prevParent === undefined) _ownerRestParentMap.set(owner, owner.parent);
  if (prevAnchor === undefined) _ownerAnchorMap.set(owner, anchor);
  return false;
}

function enforceParentAnchorRotationRule(anchor, otherAnchor, scene, restMap) {
  const owner = getSolidOwnerParentForAnchor(anchor, otherAnchor, scene);
  if (!owner) return false;
  if (findActiveBallOnNode(anchor)) return false; // R2 => padre rota libre en 3D
  const hinge = findActiveHingeOnNode(anchor);
  if (syncOwnerRestQuat(owner, anchor)) return false;
  if (hinge) {
    // R => padre solo rota en el eje de R
    const restArr = owner.userData._hydParentRestQuat;
    if (!restArr) return false;
    const rest = new Quat(restArr[0], restArr[1], restArr[2], restArr[3]).normalize();
    const qCur = owner.quaternion.clone().normalize();
    const qDelta = rest.clone().invert().multiply(qCur).normalize();
    const axis = normalizeArr3(hinge.axisDir, [0, 0, 1]);
    const qTwist = extractTwistAroundAxis(qDelta, axis);
    const qLocked = rest.multiply(qTwist).normalize();
    const dot = Math.abs(qCur.x * qLocked.x + qCur.y * qLocked.y + qCur.z * qLocked.z + qCur.w * qLocked.w);
    if (dot > 0.99999) return false;
    owner.quaternion.copy(qLocked);
    owner.updateMatrixWorld(true, true);
    return true;
  }
  // Sin R ni R2 => padre no puede rotar
  restMap.set(owner, owner.userData._hydParentRestQuat);
  return enforceOptionalJointRotationLock(owner, restMap);
}

function getStageForwardTipOffset(node, axisId = '+y') {
  if (!node || !node.geometry) return 0;
  const geo = node.geometry;
  if (!geo.boundingBox && typeof geo.computeBoundingBox === 'function') {
    geo.computeBoundingBox();
  }
  const bb = geo.boundingBox;
  if (!bb?.min || !bb?.max) return estimateMeshLengthAlongAxis(node);
  const sx = Math.abs(node.scale?.x || 1);
  const sy = Math.abs(node.scale?.y || 1);
  const sz = Math.abs(node.scale?.z || 1);
  switch (axisId) {
    case '-y': return Math.max(0, -bb.min.y * sy);
    case '+x': return Math.max(0, bb.max.x * sx);
    case '-x': return Math.max(0, -bb.min.x * sx);
    case '+z': return Math.max(0, bb.max.z * sz);
    case '-z': return Math.max(0, -bb.min.z * sz);
    case '+y':
    default:   return Math.max(0, bb.max.y * sy);
  }
}

function getWaypointBarrelLength(wpNode, prevNode, c, allEntries = null) {
  if (!wpNode || !prevNode || !Array.isArray(allEntries) || !allEntries.length) return 0;
  let maxLen = 0;
  const rigId = c?.rigId || null;
  for (let i = 0; i < allEntries.length; i++) {
    const { node: n, list } = allEntries[i];
    if (!n || n === wpNode || n === prevNode || !Array.isArray(list)) continue;
    for (let j = 0; j < list.length; j++) {
      const mc = list[j];
      if (!mc || mc.enabled === false || mc.type !== 'piston') continue;
      if (rigId && mc.rigId && mc.rigId !== rigId) continue;
      if (mc.target !== prevNode || mc.anchorB !== wpNode) continue;
      // Solo la funda/cilindro anclada en A (slide ~ 0, sin flip) define cuánto tiene que salir el punto.
      const slide = Number.isFinite(Number(mc.slide)) ? Number(mc.slide) : 0;
      if (slide <= 0.15 && !mc.flip) {
        const len = getStageForwardTipOffset(n, mc.axis || '+y');
        if (len > maxLen) maxLen = len;
      }
    }
  }
  return maxLen;
}

function getWaypointSeg2MaxLength(wpNode, nextNode, c, allEntries = null) {
  if (!wpNode || !nextNode || !Array.isArray(allEntries) || !allEntries.length) return 0;
  let maxLen = 0;
  const rigId = c?.rigId || null;
  for (let i = 0; i < allEntries.length; i++) {
    const { node: n, list } = allEntries[i];
    if (!n || n === wpNode || n === nextNode || !Array.isArray(list)) continue;
    for (let j = 0; j < list.length; j++) {
      const mc = list[j];
      if (!mc || mc.enabled === false || mc.type !== 'piston') continue;
      if (rigId && mc.rigId && mc.rigId !== rigId) continue;
      if (mc.target !== wpNode || mc.anchorB !== nextNode) continue;
      const ax = mc.axis || '+y';
      const fwd = getStageForwardTipOffset(n, ax);
      let back = 0;
      const bb = n?.geometry?.boundingBox;
      if (bb?.min && bb?.max) {
        const sx = Math.abs(n.scale?.x || 1);
        const sy = Math.abs(n.scale?.y || 1);
        const sz = Math.abs(n.scale?.z || 1);
        if (ax === '+y') back = Math.max(0, -bb.min.y * sy);
        else if (ax === '-y') back = Math.max(0, bb.max.y * sy);
        else if (ax === '+x') back = Math.max(0, -bb.min.x * sx);
        else if (ax === '-x') back = Math.max(0, bb.max.x * sx);
        else if (ax === '+z') back = Math.max(0, -bb.min.z * sz);
        else if (ax === '-z') back = Math.max(0, bb.max.z * sz);
      }
      const total = fwd + back;
      if (total > maxLen) maxLen = total;
    }
  }
  return maxLen;
}

function getLinkedModelBackExtent(wpPos, linkedTargets, refLineDirW) {
  if (!wpPos || !Array.isArray(linkedTargets) || !linkedTargets.length || !refLineDirW) return 0;
  let maxBack = 0;
  const corner = new Vec3();
  const rel = new Vec3();
  for (let i = 0; i < linkedTargets.length; i++) {
    const t = linkedTargets[i];
    if (!t || !t.geometry) continue;
    const geo = t.geometry;
    if (!geo.boundingBox && typeof geo.computeBoundingBox === 'function') {
      geo.computeBoundingBox();
    }
    const bb = geo.boundingBox;
    if (!bb?.min || !bb?.max) continue;
    t.updateWorldMatrix?.(true, false);
    const mw = t.matrixWorld?.elements;
    if (!mw) continue;
    const xs = [bb.min.x, bb.max.x];
    const ys = [bb.min.y, bb.max.y];
    const zs = [bb.min.z, bb.max.z];
    for (let xi = 0; xi < 2; xi++) {
      for (let yi = 0; yi < 2; yi++) {
        for (let zi = 0; zi < 2; zi++) {
          const lx = xs[xi], ly = ys[yi], lz = zs[zi];
          corner.set(
            mw[0] * lx + mw[4] * ly + mw[8] * lz + mw[12],
            mw[1] * lx + mw[5] * ly + mw[9] * lz + mw[13],
            mw[2] * lx + mw[6] * ly + mw[10] * lz + mw[14]
          );
          rel.subVectors(corner, wpPos);
          const proj = rel.dot(refLineDirW);
          if (-proj > maxBack) maxBack = -proj;
        }
      }
    }
  }
  return maxBack;
}

function computeWaypointAtMaxState(c, curPrevDist, minSeg, maxSeg, prevRestMax, wasAtMax = false, extraClear = 0) {
  const hasExplicitMax = Boolean(c?.useMaxDist) && Number.isFinite(maxSeg) && maxSeg > 0;
  const baseMax = hasExplicitMax ? maxSeg : Math.max(minSeg, Number.isFinite(prevRestMax) ? prevRestMax : curPrevDist);
  const targetMax = hasExplicitMax && extraClear > 0 ? Math.min(baseMax, Math.max(minSeg, extraClear)) : baseMax;
  const reqMax = hasExplicitMax ? Math.max(baseMax, targetMax) : targetMax;
  const margin = wasAtMax ? 0.06 : 0.03;
  return {
    isAtMax: curPrevDist >= reqMax - margin,
    hasExplicitMax,
    targetMax: reqMax,
  };
}

function ensureWaypointRestQuat(node, c) {
  if (!node || !c || !node.quaternion) return false;
  const prevParent = _restQuatParentMap.get(c);
  if (prevParent !== undefined && prevParent !== node.parent) {
    c.restQuat = [node.quaternion.x, node.quaternion.y, node.quaternion.z, node.quaternion.w];
    _restQuatParentMap.set(c, node.parent);
    return false;
  }
  if (!c.restQuat) {
    c.restQuat = [node.quaternion.x, node.quaternion.y, node.quaternion.z, node.quaternion.w];
    _restQuatParentMap.set(c, node.parent);
    return false;
  }
  if (prevParent === undefined) _restQuatParentMap.set(c, node.parent);
  return true;
}

function lockWaypointRotationToRest(node, c) {
  if (!node || !c || c.enabled === false || c.type !== 'waypoint') return false;
  if (!ensureWaypointRestQuat(node, c)) return false;
  const rest = new Quat(c.restQuat[0], c.restQuat[1], c.restQuat[2], c.restQuat[3]).normalize();
  const qCur = node.quaternion.clone().normalize();
  const dot = Math.abs(qCur.x * rest.x + qCur.y * rest.y + qCur.z * rest.z + qCur.w * rest.w);
  if (dot > 0.99999) return false;
  node.quaternion.copy(rest);
  node.updateMatrixWorld(true, true);
  return true;
}

function enforceWaypointAxisLock(node, c) {
  if (!node || !c || c.enabled === false || c.type !== 'waypoint') return false;
  if (normalizeWaypointRole(c.rigRole) !== 'RINT' || c.lockAxes === false) return false;
  if (!ensureWaypointRestQuat(node, c)) return false;
  const rest = new Quat(c.restQuat[0], c.restQuat[1], c.restQuat[2], c.restQuat[3]).normalize();
  const invRest = rest.clone().invert();
  const qCur = node.quaternion.clone().normalize();
  const qDelta = invRest.multiply(qCur).normalize();
  const axis = normalizeArr3(c.axisDir, [0, 0, 1]);
  const qTwist = extractTwistAroundAxis(qDelta, axis);
  const qLocked = rest.multiply(qTwist).normalize();
  const dot = Math.abs(qCur.x * qLocked.x + qCur.y * qLocked.y + qCur.z * qLocked.z + qCur.w * qLocked.w);
  if (dot > 0.99999) return false;
  node.quaternion.copy(qLocked);
  node.updateMatrixWorld(true, true);
  return true;
}

function isNodeDirectlySelected(node, options = {}) {
  const selected = options?.selected || null;
  const list = Array.isArray(options?.selectedList) ? options.selectedList : (selected ? [selected] : []);
  for (const s of list) {
    if (!s || s.isFolder) continue;
    if (s === node) return true;
  }
  return false;
}

function isNodeOrAncestorSelected(node, options = {}) {
  const selected = options?.selected || null;
  const list = Array.isArray(options?.selectedList) ? options.selectedList : (selected ? [selected] : []);
  for (const s of list) {
    if (!s || s.isFolder) continue;
    if (isSameOrDescendant(node, s)) return true;
  }
  return false;
}

function shiftChainDownstream(startNode, delta, scene, visited = new Set()) {
  if (!startNode || visited.has(startNode) || delta.lengthSq() < 1e-10) return false;
  visited.add(startNode);
  const curW = getWorldPos(startNode, new Vec3());
  curW.add(delta);
  setNodeWorldPos(startNode, curW);
  if (startNode.userData && Array.isArray(startNode.userData.constraints)) {
    for (const c of startNode.userData.constraints) {
      if (!c || c.enabled === false || c.type !== 'waypoint') continue;
      if (c.anchorB && c.anchorB !== startNode && isNodeAliveInScene(c.anchorB, scene)) {
        const nextIsWp = getNodeConstraints(c.anchorB).some((nc) => nc && nc.type === 'waypoint' && nc.rigId === c.rigId);
        if (nextIsWp) {
          shiftChainDownstream(c.anchorB, delta, scene, visited);
        } else {
          const nw = getWorldPos(c.anchorB, new Vec3());
          nw.add(delta);
          setNodeWorldPos(c.anchorB, nw);
        }
      }
    }
  }
  return true;
}

function shiftLinkedTargets(targets, delta, wpNode, movedSet) {
  if (!Array.isArray(targets) || !targets.length || delta.lengthSq() < 1e-10) return false;
  let moved = false;
  for (const t of targets) {
    if (!t || t === wpNode || movedSet.has(t)) continue;
    // Si ya es hijo de wpNode o de otro nodo ya movido, evitar doble movimiento.
    let ancestorMoved = false;
    for (const m of movedSet) {
      if (isSameOrDescendant(t, m)) {
        ancestorMoved = true;
        break;
      }
    }
    if (ancestorMoved) {
      movedSet.add(t);
      continue;
    }
    const curW = getWorldPos(t, new Vec3());
    curW.add(delta);
    setNodeWorldPos(t, curW);
    movedSet.add(t);
    moved = true;
  }
  return moved;
}

function isSeparatorPNode(node) {
  if (!node) return false;
  const list = node?.userData?.constraints;
  if (!Array.isArray(list)) return false;
  for (let i = 0; i < list.length; i++) {
    const nc = list[i];
    if (nc && nc.enabled !== false && nc.type === 'waypoint' && normalizeWaypointRole(nc.rigRole) === 'P') {
      return true;
    }
  }
  return false;
}

function getSeparatorUpperIntermediates(wpNode, c, scene, allEntries) {
  if (!c?.rigId || normalizeWaypointRole(c.rigRole) !== 'P') return [];
  const entries = Array.isArray(allEntries) ? allEntries : [];
  const out = [];
  const seen = new Set([wpNode]);
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const n = entry?.node;
    const list = entry?.list;
    if (!n || seen.has(n) || !Array.isArray(list)) continue;
    if (n === c.target || n === c.anchorB || !isNodeAliveInScene(n, scene)) continue;
    for (let j = 0; j < list.length; j++) {
      const nc = list[j];
      if (!nc || nc.enabled === false || nc.rigId !== c.rigId || nc.type !== 'piston') continue;
      if (nc.rigRole === 'segment_intermediate' && nc.rideWithSeparator && nc.anchorB === wpNode) {
        seen.add(n);
        out.push(n);
        break;
      }
    }
  }
  return out;
}

function rotateLinkedTargetsAroundPivot(targets, pivotPos, qDelta, wpNode, movedSet) {
  if (!Array.isArray(targets) || !targets.length || !pivotPos || !qDelta) return false;
  if (Math.abs(qDelta.w) >= 0.999999) return false;
  let moved = false;
  for (const t of targets) {
    if (!t || t === wpNode || movedSet.has(t)) continue;
    // Si ya es hijo de wpNode, rota automáticamente alrededor de wpNode.
    if (isSameOrDescendant(t, wpNode)) {
      movedSet.add(t);
      continue;
    }
    const curW = getWorldPos(t, new Vec3());
    const offset = curW.sub(pivotPos).applyQuaternion(qDelta);
    setNodeWorldPos(t, pivotPos.clone().add(offset));
    if (t.quaternion) {
      const qCurT = getNodeWorldQuat(t, new Quat());
      const qNextT = qDelta.clone().multiply(qCurT).normalize();
      setNodeWorldQuat(t, qNextT, 1);
    }
    movedSet.add(t);
    moved = true;
  }
  return moved;
}

/**
 * Si el anclaje base (A) tiene una articulación R (bisagra 1 eje) o R2 (rótula 3D)
 * y el/los puntos RINT/RINT2 aún no han salido para poder rotar, calcula el giro
 * necesario para que la base R/R2 oriente el pistón recto hacia el destino B.
 */
function rotateBaseJointTowardTarget(anchorA, refDirW, targetPosW, minTotalDist = 0.05) {
  if (!anchorA || !refDirW || !targetPosW) return null;
  const ballA = findActiveBallOnNode(anchorA);
  const hingeA = !ballA ? findActiveHingeOnNode(anchorA) : null;
  if (!ballA && !hingeA) return null;

  const anchorPos = getWorldPos(anchorA, new Vec3());
  const toTarget = new Vec3().subVectors(targetPosW, anchorPos);
  const totalLen = toTarget.length();
  if (totalLen < 1e-5) return null;

  let desiredDir = toTarget.clone().multiplyScalar(1 / totalLen);
  let qStep = null;

  if (hingeA) {
    const axisLocal = normalizeArr3(hingeA.axisDir, [0, 0, 1]);
    const hingeAxisW = transformWorldDir(anchorA, new Vec3(...axisLocal), new Vec3());
    if (hingeAxisW.lengthSq() < 1e-8) return null;
    hingeAxisW.normalize();
    const refProj = refDirW.clone().addScaledVector(hingeAxisW, -refDirW.dot(hingeAxisW));
    const tgtProj = toTarget.clone().addScaledVector(hingeAxisW, -toTarget.dot(hingeAxisW));
    if (refProj.lengthSq() < 1e-6 || tgtProj.lengthSq() < 1e-6) return null;
    refProj.normalize();
    tgtProj.normalize();
    if (tgtProj.dot(refProj) < 0 && totalLen < Math.max(0.08, minTotalDist)) return null;
    const sinA = new Vec3().crossVectors(refProj, tgtProj).dot(hingeAxisW);
    const cosA = clamp(refProj.dot(tgtProj), -1, 1);
    const ang = Math.atan2(sinA, cosA);
    if (Math.abs(ang) < 1e-5) return null;
    qStep = new Quat().setFromAxisAngle(hingeAxisW, ang);
    desiredDir = refDirW.clone().applyQuaternion(qStep).normalize();
  } else {
    const d = clamp(refDirW.dot(desiredDir), -1, 1);
    if (d < 0 && totalLen < Math.max(0.08, minTotalDist)) return null;
    if (d > 0.999999) return null;
    const axis = new Vec3().crossVectors(refDirW, desiredDir);
    const axLen = axis.length();
    if (axLen < 1e-6) return null;
    axis.multiplyScalar(1 / axLen);
    qStep = new Quat().setFromAxisAngle(axis, Math.acos(d));
  }

  return { qStep, desiredDir, anchorPos };
}

function applyBaseJointRotationToChain(anchorA, rotInfo, wpEntries) {
  if (!anchorA || !rotInfo?.qStep) return false;
  const { qStep, anchorPos } = rotInfo;
  if (Math.abs(qStep.w) >= 0.999999) return false;

  if (anchorA.quaternion) {
    const qCurA = getNodeWorldQuat(anchorA, new Quat());
    setNodeWorldQuat(anchorA, qStep.clone().multiply(qCurA).normalize(), 1);
  }
  const movedSet = new Set([anchorA]);
  for (let i = 0; i < wpEntries.length; i++) {
    const { wpNode, c, linkedTargets, upperIntermediates } = wpEntries[i];
    if (!wpNode) continue;
    rotateLinkedTargetsAroundPivot([wpNode], anchorPos, qStep, anchorA, movedSet);
    if (wpNode.quaternion && c) {
      c.restQuat = [wpNode.quaternion.x, wpNode.quaternion.y, wpNode.quaternion.z, wpNode.quaternion.w];
      _restQuatParentMap.set(c, wpNode.parent);
    }
    if (Array.isArray(linkedTargets) && linkedTargets.length > 0) {
      rotateLinkedTargetsAroundPivot(linkedTargets, anchorPos, qStep, wpNode, movedSet);
    }
    if (Array.isArray(upperIntermediates) && upperIntermediates.length > 0) {
      rotateLinkedTargetsAroundPivot(upperIntermediates, anchorPos, qStep, wpNode, movedSet);
    }
  }
  return true;
}

/**
 * Resuelve un punto intermedio separador (`P`) o articulación intermedia doblable (`RINT` 1 eje / `RINT2` libre)
 * como UN solo pistón telescópico continuo:
 * - Al empujar `B` hacia `A`, primero se encoge `B` hacia el punto y luego empuja el punto (y sus vinculados)
 *   adentro del cilindro base, sin trabarse a la mitad.
 * - Al jalar `B` hacia afuera, el punto (y sus vinculados) sale primero hasta su máximo (`maxDist`);
 *   recién cuando el segmento vinculado ya salió a su máximo se desbloquea la rotación (`RINT` 1 eje / `RINT2` libre).
 */
function solveWaypointConstraint(wpNode, c, scene, options = {}, allEntries = null) {
  if (!wpNode || !c || c.enabled === false || c.type !== 'waypoint') return false;
  const prevNode = c.target;
  const nextNode = c.anchorB;
  if (!prevNode || !nextNode || !isNodeAliveInScene(prevNode, scene) || !isNodeAliveInScene(nextNode, scene)) {
    return false;
  }

  const role = normalizeWaypointRole(c.rigRole);
  const moveMode = c.moveMode === 'stretch' ? 'stretch' : 'freeze';
  const linkedTargets = Array.isArray(c.linkedTargets)
    ? c.linkedTargets.filter((n) => n && n !== wpNode && isNodeAliveInScene(n, scene))
    : [];
  const upperIntermediates = getSeparatorUpperIntermediates(wpNode, c, scene, allEntries);

  const wpPos = getWorldPos(wpNode, new Vec3());
  const prevPos = getWorldPos(prevNode, new Vec3());
  const nextPos = getWorldPos(nextNode, new Vec3());

  const curPrevVec = new Vec3().subVectors(wpPos, prevPos);
  let curPrevDist = curPrevVec.length();
  const curNextVec = new Vec3().subVectors(nextPos, wpPos);
  let curNextDist = curNextVec.length();

  const lastWpPos = _wpLastPosMap.get(c);
  const wpMoved = lastWpPos ? new Vec3().subVectors(wpPos, lastWpPos) : new Vec3();
  const lastPrevPos = _wpPrevNodeLastPosMap.get(c);
  const prevNodeMoved = lastPrevPos ? new Vec3().subVectors(prevPos, lastPrevPos) : new Vec3();

  // Inicializar referencias en la primera evaluación
  if (!_wpPrevDistMap.has(c)) {
    _wpPrevDistMap.set(c, Math.max(0.08, curPrevDist));
  }
  if (!_wpNextDistMap.has(c)) {
    _wpNextDistMap.set(c, Math.max(0.08, curNextDist));
  }
  if (!c._restDirLocalOnA && curPrevDist > 1e-5) {
    const dW = curPrevVec.clone().multiplyScalar(1 / curPrevDist);
    const qInv = getNodeWorldQuat(prevNode, new Quat()).invert();
    const dL = dW.applyQuaternion(qInv).normalize();
    c._restDirLocalOnA = [dL.x, dL.y, dL.z];
  }
  if (!c._restDirLocalOnB && curNextDist > 1e-5) {
    const dW = curNextVec.clone().multiplyScalar(1 / curNextDist);
    const qInv = getNodeWorldQuat(wpNode, new Quat()).invert();
    const dL = dW.applyQuaternion(qInv).normalize();
    c._restDirLocalOnB = [dL.x, dL.y, dL.z];
  }
  if (!_wpLastDirMap.has(c)) {
    const initDir = curPrevDist > 1e-5
      ? curPrevVec.clone().multiplyScalar(1 / curPrevDist)
      : transformWorldDir(prevNode, new Vec3(...(c._restDirLocalOnA || [0, 1, 0])), new Vec3());
    if (initDir.lengthSq() < 1e-8) initDir.set(0, 1, 0);
    _wpLastDirMap.set(c, initDir.normalize());
  }
  if (!_wpNextDirMap.has(c)) {
    const initNextDir = curNextDist > 1e-5
      ? curNextVec.clone().multiplyScalar(1 / curNextDist)
      : transformWorldDir(wpNode, new Vec3(...(c._restDirLocalOnB || [0, 1, 0])), new Vec3());
    if (initNextDir.lengthSq() < 1e-8) initNextDir.set(0, 1, 0);
    _wpNextDirMap.set(c, initNextDir.normalize());
  }

  const wpSel = isNodeDirectlySelected(wpNode, options) || isNodeOrAncestorSelected(wpNode, options);
  const nextSel = isNodeOrAncestorSelected(nextNode, options);
  const prevSel = isNodeOrAncestorSelected(prevNode, options);

  const barrelLen = getWaypointBarrelLength(wpNode, prevNode, c, allEntries);
  const seg2MaxLen = getWaypointSeg2MaxLength(wpNode, nextNode, c, allEntries);
  const computeSeg2ClearDist = (safeMaxN) => (
    c.telescoping && seg2MaxLen > 0
      ? Math.min(seg2MaxLen, Number.isFinite(safeMaxN) ? safeMaxN : seg2MaxLen)
      : 0
  );

  // Caso 1: El usuario está moviendo/rotando el propio punto intermedio (P / RINT / RINT2)
  if (wpSel && !nextSel && !prevSel) {
    let changed = false;
    let effectiveWpMoved = wpMoved;
    if (c.telescoping && wpMoved.lengthSq() > 1e-7) {
      const baseMinSlide = c.useMinDist ? Math.max(0.05, Number(c.minDist) || 0.05) : 0.08;
      const safeMinNextSlide = Number.isFinite(Number(c.minNextDist)) && Number(c.minNextDist) > 0
        ? Math.max(0.05, Number(c.minNextDist))
        : baseMinSlide;
      const maxSegSlide = c.useMaxDist ? Math.max(baseMinSlide, Number(c.maxDist) || 9999) : Infinity;
      const barrelMinSlide = barrelLen > 0
        ? Math.min(Math.max(baseMinSlide, barrelLen - safeMinNextSlide), maxSegSlide)
        : 0;
      const minSegSlide = Math.max(baseMinSlide, barrelMinSlide);
      const refDirSlide = (
        _wpLastDirMap.get(c)
        || transformWorldDir(prevNode, new Vec3(...(c._restDirLocalOnA || [0, 1, 0])), new Vec3())
      ).clone();
      if (refDirSlide.lengthSq() < 1e-8) refDirSlide.set(0, 1, 0);
      refDirSlide.normalize();
      const basePosSlide = lastWpPos || wpPos;
      const maxSlideLimit = role === 'P' ? Infinity : maxSegSlide;
      const projSlide = clamp(new Vec3().subVectors(wpPos, prevPos).dot(refDirSlide), minSegSlide, maxSlideLimit);
      const clampedWpPos = new Vec3().copy(prevPos).addScaledVector(refDirSlide, projSlide);
      effectiveWpMoved = new Vec3().subVectors(clampedWpPos, basePosSlide);
      if (clampedWpPos.distanceToSquared(wpPos) > 1e-7) {
        setNodeWorldPos(wpNode, clampedWpPos);
        wpPos.copy(clampedWpPos);
        curPrevVec.subVectors(wpPos, prevPos);
        curPrevDist = curPrevVec.length();
        curNextVec.subVectors(nextPos, wpPos);
        curNextDist = curNextVec.length();
        changed = true;
      }
    }
    // Al separarlo manualmente (incluso si el rig se guardó antes como telescópico), el nuevo límite máximo se expande hasta la nueva distancia
    if ((!c.telescoping || role === 'P') && curPrevDist > 1e-4) {
      const prevMax = Number.isFinite(Number(c.maxDist)) && c.useMaxDist ? Number(c.maxDist) : 0;
      if (curPrevDist > prevMax) {
        c.maxDist = Number(curPrevDist.toFixed(4));
        c.useMaxDist = true;
      }
      _wpPrevDistMap.set(c, Math.max(_wpPrevDistMap.get(c) || 0, curPrevDist));
    }

    const movedSet = new Set([wpNode]);
    if (effectiveWpMoved.lengthSq() > 1e-7) {
      // 1) Mover los objetos que el usuario vinculó explícitamente a este punto (sin auto-vincular otros)
      if (shiftLinkedTargets(linkedTargets, effectiveWpMoved, wpNode, movedSet)) {
        changed = true;
      }
      // 2) En telescópico o si el usuario activó "Estirar resto", arrastrar también los intermedios encima y la cadena aguas abajo
      if ((c.telescoping || moveMode === 'stretch') && upperIntermediates.length > 0) {
        if (shiftLinkedTargets(upperIntermediates, effectiveWpMoved, wpNode, movedSet)) {
          changed = true;
        }
      }
      if ((c.telescoping || moveMode === 'stretch') && !movedSet.has(nextNode) && !isSameOrDescendant(nextNode, wpNode)) {
        shiftChainDownstream(nextNode, effectiveWpMoved, scene, movedSet);
        changed = true;
      }
      // Si está en 'freeze', los nodos no vinculados (incluidos intermedios abajo) se quedan libres donde están
      const updatedNextPos = getWorldPos(nextNode, new Vec3());
      const updatedNextDist = updatedNextPos.distanceTo(wpPos);
      if (moveMode === 'freeze' && updatedNextDist > (_wpNextDistMap.get(c) || 0)) {
        _wpNextDistMap.set(c, updatedNextDist);
      }
    }

    const freshWpPos = getWorldPos(wpNode, new Vec3());
    const freshNextPos = getWorldPos(nextNode, new Vec3());
    const freshNextDist = freshNextPos.distanceTo(freshWpPos);
    const minSeg = c.useMinDist ? Math.max(0.05, Number(c.minDist) || 0.05) : 0.08;
    const maxSeg = Number.isFinite(Number(c.maxDist)) && c.useMaxDist ? Number(c.maxDist) : Infinity;
    const safeMinNext = Number.isFinite(Number(c.minNextDist)) && Number(c.minNextDist) > 0
      ? Math.max(0.05, Number(c.minNextDist))
      : minSeg;
    const safeMaxNext = Number.isFinite(Number(c.maxNextDist)) && Number(c.maxNextDist) > 0
      ? Math.max(safeMinNext + 0.05, Number(c.maxNextDist))
      : Infinity;
    const prevRestMax = _wpPrevDistMap.get(c) || curPrevDist;
    const refDirForClear = curPrevDist > 1e-5
      ? curPrevVec.clone().multiplyScalar(1 / curPrevDist)
      : (_wpLastDirMap.get(c) || transformWorldDir(prevNode, new Vec3(...(c._restDirLocalOnA || [0, 1, 0])), new Vec3())).clone().normalize();
    const linkedBack = barrelLen > 0 ? getLinkedModelBackExtent(freshWpPos, linkedTargets, refDirForClear) : 0;
    const wasExt = Boolean(_wpExtendedMap.get(c));
    const { isAtMax, hasExplicitMax } = computeWaypointAtMaxState(
      c, curPrevDist, minSeg, maxSeg, prevRestMax, wasExt, barrelLen > 0 ? barrelLen + linkedBack : 0
    );
    const seg2ClearDist = computeSeg2ClearDist(safeMaxNext);
    const seg2Margin = wasExt ? 0.06 : 0.03;
    const isSeg2Cleared = seg2ClearDist <= 0 || freshNextDist >= seg2ClearDist - seg2Margin;
    const canRotate = (hasExplicitMax ? isAtMax : curPrevDist > minSeg + 0.02) && isSeg2Cleared;
    _wpExtendedMap.set(c, isAtMax && isSeg2Cleared);
    c._isExtended = isAtMax && isSeg2Cleared;

    if (!canRotate && (role === 'RINT' || role === 'RINT2')) {
      _wpBendLatchMap.set(c, false);
      if (lockWaypointRotationToRest(wpNode, c)) changed = true;
    } else if (role === 'RINT' || role === 'RINT2') {
      if (role === 'RINT' && enforceWaypointAxisLock(wpNode, c)) changed = true;
      // Mini-imán al alinear la rotación del punto directamente con la posición recta
      if (c.restQuat && wpNode.quaternion) {
        const restQ = new Quat(c.restQuat[0], c.restQuat[1], c.restQuat[2], c.restQuat[3]).normalize();
        const curQL = wpNode.quaternion.clone().normalize();
        const qDot = Math.abs(curQL.x * restQ.x + curQL.y * restQ.y + curQL.z * restQ.z + curQL.w * restQ.w);
        if (qDot >= QUAT_MAGNET_DOT && qDot < 0.999999) {
          wpNode.quaternion.copy(restQ);
          wpNode.updateMatrixWorld(true, true);
          _wpBendLatchMap.set(c, false);
          changed = true;
        }
      }
      // Usar RINT/RINT2 como pivote exacto: rotar vinculados y brazo superior alrededor de wpPos
      const qCurW = getNodeWorldQuat(wpNode, new Quat());
      const qLastW = _wpLastQuatMap.get(c);
      if (qLastW) {
        const qDelta = qCurW.clone().multiply(qLastW.clone().invert()).normalize();
        if (Math.abs(qDelta.w) < 0.999999) {
          const rotMoved = new Set([wpNode]);
          if (rotateLinkedTargetsAroundPivot(linkedTargets, freshWpPos, qDelta, wpNode, rotMoved)) {
            changed = true;
          }
          if (c.telescoping && !rotMoved.has(nextNode) && !isSameOrDescendant(nextNode, wpNode)) {
            rotateLinkedTargetsAroundPivot([nextNode], freshWpPos, qDelta, wpNode, rotMoved);
            changed = true;
          }
        }
      }
    }

    const finalWpPos = getWorldPos(wpNode, new Vec3());
    const finalPrevPos = getWorldPos(prevNode, new Vec3());
    const finalNextPos = getWorldPos(nextNode, new Vec3());
    _wpLastPosMap.set(c, finalWpPos);
    _wpLastEndBMap.set(c, finalNextPos.clone());
    _wpLastQuatMap.set(c, getNodeWorldQuat(wpNode, new Quat()));
    _wpPrevNodeLastPosMap.set(c, finalPrevPos);
    const fPV = new Vec3().subVectors(finalWpPos, finalPrevPos);
    const fPL = fPV.length();
    if (fPL > 0.04) {
      _wpLastDirMap.set(c, fPV.clone().multiplyScalar(1 / fPL));
    }
    const fNV = new Vec3().subVectors(finalNextPos, finalWpPos);
    const fNL = fNV.length();
    if (fNL > 0.04) {
      _wpNextDirMap.set(c, fNV.clone().multiplyScalar(1 / fNL));
    }
    const refAlignD = fPL > 1e-5 ? fPV.clone().multiplyScalar(1 / fPL) : refDirForClear;
    c._isAligned = fNL <= 1e-5 || fNV.clone().multiplyScalar(1 / fNL).dot(refAlignD) >= ALIGN_STRAIGHT_DOT;
    return changed;
  }

  // Caso 2: El usuario mueve el extremo anterior (A) -> en modo 'stretch' arrastra el punto y sus vinculados;
  // en modo 'freeze' contrae/estira con topes [minSeg, maxSeg] y NUNCA deja que A traspase a P ni los modelos.
  if (prevSel && !wpSel && !nextSel) {
    let changed = false;
    const minSeg = c.useMinDist ? Math.max(0.05, Number(c.minDist) || 0.05) : 0.08;
    const maxSeg = c.useMaxDist ? Math.max(minSeg, Number(c.maxDist) || 9999) : Infinity;

    if (moveMode === 'stretch' && prevNodeMoved.lengthSq() > 1e-7) {
      const movedSet = new Set([prevNode]);
      if (!isSameOrDescendant(wpNode, prevNode)) {
        const nw = wpPos.clone().add(prevNodeMoved);
        setNodeWorldPos(wpNode, nw);
        movedSet.add(wpNode);
        shiftLinkedTargets(linkedTargets, prevNodeMoved, wpNode, movedSet);
        shiftChainDownstream(nextNode, prevNodeMoved, scene, movedSet);
        changed = true;
      }
    } else {
      const refDirW = _wpLastDirMap.get(c)
        || transformWorldDir(prevNode, new Vec3(...(c._restDirLocalOnA || [0, 1, 0])), new Vec3());
      const signedAlongPrev = curPrevVec.dot(refDirW);
      const crossedSide = curPrevDist < 1e-4 || signedAlongPrev <= 1e-3;

      if (crossedSide) {
        // A intentó traspasar el punto P/RINT/RINT2: frenarlo estrictamente en su lado válido a minSeg
        const clampedPrevW = wpPos.clone().addScaledVector(refDirW, -minSeg);
        if (clampedPrevW.distanceToSquared(prevPos) > 1e-7) {
          setNodeWorldPos(prevNode, clampedPrevW);
          changed = true;
        }
      } else if (curPrevDist < minSeg - 1e-4) {
        // Tope mínimo de contracción
        const unitDir = curPrevVec.clone().multiplyScalar(1 / curPrevDist);
        const clampedPrevW = wpPos.clone().addScaledVector(unitDir, -minSeg);
        if (clampedPrevW.distanceToSquared(prevPos) > 1e-7) {
          setNodeWorldPos(prevNode, clampedPrevW);
          changed = true;
        }
      } else if (Number.isFinite(maxSeg) && curPrevDist > maxSeg + 1e-4) {
        // Tope máximo de extensión
        const unitDir = curPrevVec.clone().multiplyScalar(1 / curPrevDist);
        const clampedPrevW = wpPos.clone().addScaledVector(unitDir, -maxSeg);
        if (clampedPrevW.distanceToSquared(prevPos) > 1e-7) {
          setNodeWorldPos(prevNode, clampedPrevW);
          changed = true;
        }
      } else if (signedAlongPrev > 0.02) {
        _wpLastDirMap.set(c, curPrevVec.clone().multiplyScalar(1 / curPrevDist));
      }
    }

    const freshWpPos = getWorldPos(wpNode, new Vec3());
    const freshPrevPos = getWorldPos(prevNode, new Vec3());
    const freshNextPos = getWorldPos(nextNode, new Vec3());
    const freshPrevVec = new Vec3().subVectors(freshWpPos, freshPrevPos);
    const freshPrevDist = freshPrevVec.length();
    const freshNextVec = new Vec3().subVectors(freshNextPos, freshWpPos);
    const freshNextDist = freshNextVec.length();
    const prevRestMax = _wpPrevDistMap.get(c) || freshPrevDist;
    const safeMinNext = Number.isFinite(Number(c.minNextDist)) && Number(c.minNextDist) > 0
      ? Math.max(0.05, Number(c.minNextDist))
      : minSeg;
    const safeMaxNext = Number.isFinite(Number(c.maxNextDist)) && Number(c.maxNextDist) > 0
      ? Math.max(safeMinNext + 0.05, Number(c.maxNextDist))
      : Infinity;
    const refDirC2 = freshPrevDist > 1e-5
      ? freshPrevVec.clone().multiplyScalar(1 / freshPrevDist)
      : (_wpLastDirMap.get(c) || new Vec3(0, 1, 0)).clone().normalize();
    const linkedBack = barrelLen > 0 ? getLinkedModelBackExtent(freshWpPos, linkedTargets, refDirC2) : 0;
    const wasExt = Boolean(_wpExtendedMap.get(c));
    const { isAtMax } = computeWaypointAtMaxState(
      c, freshPrevDist, minSeg, maxSeg, prevRestMax, wasExt, barrelLen > 0 ? barrelLen + linkedBack : 0
    );
    const seg2ClearDist = computeSeg2ClearDist(safeMaxNext);
    const isSeg2Cleared = seg2ClearDist <= 0 || freshNextDist >= seg2ClearDist - (wasExt ? 0.06 : 0.03);
    const isUnlocked = isAtMax && isSeg2Cleared;
    _wpExtendedMap.set(c, isUnlocked);
    c._isExtended = isUnlocked;
    c._isAligned = freshNextDist <= 1e-5 || freshNextVec.clone().multiplyScalar(1 / freshNextDist).dot(refDirC2) >= ALIGN_STRAIGHT_DOT;
    if (!isUnlocked && (role === 'RINT' || role === 'RINT2')) {
      _wpBendLatchMap.set(c, false);
      if (lockWaypointRotationToRest(wpNode, c)) changed = true;
    } else if (role === 'RINT') {
      if (enforceWaypointAxisLock(wpNode, c)) changed = true;
    }
    _wpLastPosMap.set(c, freshWpPos);
    _wpLastEndBMap.set(c, freshNextPos.clone());
    _wpLastQuatMap.set(c, getNodeWorldQuat(wpNode, new Quat()));
    _wpPrevNodeLastPosMap.set(c, freshPrevPos);
    return changed;
  }

  // Caso 3: El usuario mueve el extremo siguiente (ej. B) -> pistón telescópico continuo + rotación solo al salir todo el modelo
  const minSeg = c.useMinDist ? Math.max(0.05, Number(c.minDist) || 0.05) : 0.08;
  const maxSeg = c.useMaxDist ? Math.max(minSeg, Number(c.maxDist) || 9999) : Infinity;
  const safeMinNext = Number.isFinite(Number(c.minNextDist)) && Number(c.minNextDist) > 0
    ? Math.max(0.05, Number(c.minNextDist))
    : (c.useMinDist ? minSeg : Math.min(minSeg, (_wpNextDistMap.get(c) || curNextDist) * 0.5));
  const prevRestMax = _wpPrevDistMap.get(c) || curPrevDist;
  const nextRestMax = _wpNextDistMap.get(c) || curNextDist;
  const expandedMaxNext = Number.isFinite(Number(c.maxNextDist)) && Number(c.maxNextDist) > 0
    ? Math.max(safeMinNext + 0.05, Number(c.maxNextDist))
    : (Number.isFinite(maxSeg) ? Math.max(nextRestMax, maxSeg) : Infinity);
  const safeMaxNext = (c.useMaxDist || (Number.isFinite(Number(c.maxNextDist)) && Number(c.maxNextDist) > 0))
    ? Math.max(expandedMaxNext, safeMinNext + 0.05)
    : Infinity;
  const seg2ClearDist = computeSeg2ClearDist(safeMaxNext);

  // Dirección recta de referencia A -> P/RINT/RINT2
  let refLineDirW = curPrevDist > 1e-5
    ? curPrevVec.clone().multiplyScalar(1 / curPrevDist)
    : (_wpLastDirMap.get(c) || transformWorldDir(prevNode, new Vec3(...(c._restDirLocalOnA || [0, 1, 0])), new Vec3())).clone();
  if (refLineDirW.lengthSq() < 1e-8) refLineDirW.set(0, 1, 0);
  refLineDirW.normalize();

  let curWpPos = wpPos.clone();
  let curP = curPrevVec.clone();
  let curPD = curPrevDist;
  let curN = curNextVec.clone();
  let curND = curNextDist;
  let changed = false;

  const shiftWpAlongLine = (newDistFromA) => {
    const clampedWpDist = clamp(newDistFromA, minSeg, Number.isFinite(maxSeg) ? maxSeg : Math.max(curPD, newDistFromA));
    if (Math.abs(clampedWpDist - curPD) <= 1e-5) return false;
    const newWpPos = new Vec3().copy(prevPos).addScaledVector(refLineDirW, clampedWpDist);
    const wpDelta = new Vec3().subVectors(newWpPos, curWpPos);
    setNodeWorldPos(wpNode, newWpPos);
    const movedSet = new Set([wpNode, nextNode]);
    shiftLinkedTargets(linkedTargets, wpDelta, wpNode, movedSet);
    if (upperIntermediates.length > 0) {
      shiftLinkedTargets(upperIntermediates, wpDelta, wpNode, movedSet);
    }
    curWpPos = newWpPos;
    curP.subVectors(curWpPos, prevPos);
    curPD = curP.length();
    curN.subVectors(nextPos, curWpPos);
    curND = curN.length();
    changed = true;
    return true;
  };

  const curNextUnitW = curND > 1e-5 ? curN.clone().multiplyScalar(1 / curND) : null;
  const alignDot = curNextUnitW ? curNextUnitW.dot(refLineDirW) : 1;
  const isBent = alignDot < ALIGN_STRAIGHT_DOT;
  const wasLatched = Boolean(_wpBendLatchMap.get(c));
  const wasUnlocked = Boolean(_wpExtendedMap.get(c));
  const linkedBack = barrelLen > 0 ? getLinkedModelBackExtent(curWpPos, linkedTargets, refLineDirW) : 0;
  let isStraightOvershootIn = false;

  // Para un Punto separador P (que arrastra B consigo), conservar la separación de reposo P->B
  // para que al bajar B, el punto P regrese abajo a su lugar original sin superponerse con B.
  const useSepFollowDist = role === 'P' && (moveMode === 'stretch' || c.telescoping);
  const sepFollowDist = useSepFollowDist && nextRestMax > safeMinNext
    ? Math.max(safeMinNext, Math.min(nextRestMax, safeMaxNext))
    : safeMinNext;

  // Si el punto intermedio (RINT/RINT2/P) aún NO ha salido para rotar y la base A tiene R o R2,
  // dejar que R/R2 en A gire todo el pistón recto hacia B.
  if (nextSel && !wpSel && !(wasLatched || wasUnlocked)) {
    const minTotalPre = c.telescoping ? Math.max(minSeg + sepFollowDist, barrelLen) : minSeg + sepFollowDist;
    const baseRot = rotateBaseJointTowardTarget(prevNode, refLineDirW, nextPos, minTotalPre);
    if (baseRot && applyBaseJointRotationToChain(prevNode, baseRot, [{ wpNode, c, linkedTargets, upperIntermediates }])) {
      refLineDirW = baseRot.desiredDir.clone();
      curWpPos = getWorldPos(wpNode, new Vec3());
      curP.subVectors(curWpPos, prevPos);
      curPD = curP.length();
      curN.subVectors(nextPos, curWpPos);
      curND = curN.length();
      _wpLastDirMap.set(c, refLineDirW.clone());
      _wpNextDirMap.set(c, refLineDirW.clone());
      changed = true;
    }
  }

  // Al mover B en línea recta (o antes de desbloquear el doblez), arrastrar el punto telescópico
  // como UN solo pistón: hacia adentro se mete todo hasta el cilindro base, y hacia afuera sale
  // primero el punto (con su vinculado) hasta su máximo y luego el modelo completo antes de permitir rotar.
  if (nextSel && !wpSel) {
    const projTotal = new Vec3().subVectors(nextPos, prevPos).dot(refLineDirW);
    const projNext = curN.dot(refLineDirW);
    const prevNextDirW = _wpNextDirMap.get(c);
    const wasPreviouslyStraight = !prevNextDirW || prevNextDirW.dot(refLineDirW) >= ALIGN_STRAIGHT_DOT;
    const perpNextDist = curN.clone().addScaledVector(refLineDirW, -projNext).length();
    isStraightOvershootIn = projNext < sepFollowDist - 1e-4 && wasPreviouslyStraight && perpNextDist <= 0.12;
    const isPushingStraightIn = projNext < sepFollowDist - 1e-4
      && (!((wasLatched || wasUnlocked) && isBent) || isStraightOvershootIn);
    const preMaxState = computeWaypointAtMaxState(
      c, curPD, minSeg, maxSeg, prevRestMax, wasLatched, barrelLen > 0 ? barrelLen + linkedBack : 0
    );

    if (isPushingStraightIn) {
      // Encoger todo: B empuja al punto (y sus vinculados) adentro del cilindro base
      const minTotal = c.telescoping ? Math.max(minSeg + sepFollowDist, barrelLen) : minSeg + sepFollowDist;
      const clampedTotal = Math.max(minTotal, projTotal);
      const desiredWpDist = clamp(clampedTotal - sepFollowDist, minSeg, Number.isFinite(maxSeg) ? maxSeg : Math.max(curPD, minSeg));
      shiftWpAlongLine(desiredWpDist);
      if (isStraightOvershootIn) _wpBendLatchMap.set(c, false);
    } else if (!preMaxState.isAtMax && Number.isFinite(maxSeg) && projTotal > curPD + sepFollowDist + 1e-4) {
      // Estirar: el punto (y sus vinculados) sale PRIMERO hasta su máximo (maxSeg).
      // Si el tramo superior ya tiene holgura (curND > sepFollowDist), avanzar SOLO el delta real de salida
      // para nunca disparar el punto hacia afuera con un movimiento mínimo de B.
      const prevEndB = _wpLastEndBMap.get(c);
      const prevTotalProj = prevEndB ? new Vec3().subVectors(prevEndB, prevPos).dot(refLineDirW) : null;
      const desiredWpDist = prevTotalProj !== null && curND > sepFollowDist + 0.02
        ? clamp(curPD + Math.max(0, projTotal - prevTotalProj), curPD, maxSeg)
        : clamp(projTotal - sepFollowDist, curPD, maxSeg);
      shiftWpAlongLine(desiredWpDist);
    }
  }

  // Verificar si TODO el modelo de RINT/RINT2 (punto + vinculados + tramo superior) ya salió por completo
  const curNextUnitAfter = curND > 1e-5 ? curN.clone().multiplyScalar(1 / curND) : null;
  const alignDotAfter = curNextUnitAfter ? curNextUnitAfter.dot(refLineDirW) : 1;
  const isBentAfter = !isStraightOvershootIn && alignDotAfter < ALIGN_STRAIGHT_DOT;
  const projNextAfter = curN.dot(refLineDirW);
  const linkedBackAfter = barrelLen > 0 ? getLinkedModelBackExtent(curWpPos, linkedTargets, refLineDirW) : 0;
  const { isAtMax, targetMax } = computeWaypointAtMaxState(
    c, curPD, minSeg, maxSeg, prevRestMax, wasLatched && !isStraightOvershootIn, barrelLen > 0 ? barrelLen + linkedBackAfter : 0
  );
  const seg2Margin = (wasLatched || wasUnlocked) && !isStraightOvershootIn ? 0.06 : 0.03;
  // Si aún NO estaba desbloqueado ni doblado, exigir extensión RECTA (projNextAfter) para no trampear jalando de lado dentro del barril.
  // Si ya estaba desbloqueado afuera y el usuario lo dobla, medir la distancia euclidiana (curND) para girar libremente (incl. >90°).
  const useEuclidForSeg2 = !isStraightOvershootIn && (wasLatched || wasUnlocked) && isBentAfter;
  const isSeg2Cleared = seg2ClearDist <= 0
    || (useEuclidForSeg2 ? curND : projNextAfter) >= seg2ClearDist - seg2Margin;

  let isExtended = isAtMax && isSeg2Cleared;
  if (role === 'RINT' || role === 'RINT2') {
    if (isAtMax && isSeg2Cleared) {
      isExtended = true;
      _wpBendLatchMap.set(c, true);
    } else if (wasLatched && isBentAfter && curPD >= targetMax - 0.06 && (seg2ClearDist <= 0 || curND >= seg2ClearDist - 0.06)) {
      // Ya estaba doblado afuera: mantener el doblez sin devolverse
      isExtended = true;
    } else {
      _wpBendLatchMap.set(c, false);
      isExtended = false;
    }
  } else {
    _wpBendLatchMap.set(c, false);
  }
  _wpExtendedMap.set(c, isExtended);
  c._isExtended = isExtended;

  let finalIsAligned = !isBentAfter;

  if (nextSel && !wpSel) {
    const minTotal = c.telescoping ? Math.max(minSeg + sepFollowDist, barrelLen) : minSeg + sepFollowDist;

    if (role === 'P') {
      // Punto separador P: mantiene el límite recto sobre A -> P -> B y nunca se superpone con B
      const minProjFromWp = Math.max(sepFollowDist, minTotal - curPD);
      const proj = curN.dot(refLineDirW);
      const clampedProj = clamp(proj, minProjFromWp, safeMaxNext);
      const targetNextW = new Vec3().copy(curWpPos).addScaledVector(refLineDirW, clampedProj);
      if (targetNextW.distanceToSquared(nextPos) > 1e-7) {
        setNodeWorldPos(nextNode, targetNextW);
        changed = true;
      }
      finalIsAligned = true;
    } else if (role === 'RINT') {
      // RINT (1 eje): recto mientras no haya salido TODO el modelo; al salir pivota en 1 eje usando RINT de pivote
      const axisLocal = normalizeArr3(c.axisDir, [0, 0, 1]);
      const hingeAxisW = transformWorldDir(wpNode, new Vec3(...axisLocal), new Vec3());

      if (!isExtended) {
        const minProjFromWp = Math.max(safeMinNext, minTotal - curPD);
        const proj = curN.dot(refLineDirW);
        const clampedProj = clamp(proj, minProjFromWp, safeMaxNext);
        const targetNextW = new Vec3().copy(curWpPos).addScaledVector(refLineDirW, clampedProj);
        if (targetNextW.distanceToSquared(nextPos) > 1e-7) {
          setNodeWorldPos(nextNode, targetNextW);
          changed = true;
        }
        finalIsAligned = true;
      } else {
        const planarVec = new Vec3().copy(curN).addScaledVector(hingeAxisW, -curN.dot(hingeAxisW));
        const pLen = planarVec.length();
        const unitPlanar = pLen > 1e-5
          ? planarVec.multiplyScalar(1 / pLen)
          : (curPD > 1e-5
            ? curP.clone().addScaledVector(hingeAxisW, -curP.dot(hingeAxisW)).normalize()
            : new Vec3(0, 1, 0));
        const planarDot = unitPlanar.dot(refLineDirW);
        // Mini-imán suave para alinear recto y poder meter el pistón sin esfuerzo
        const snappedStraight = planarDot >= ALIGN_MAGNET_DOT;
        const effectiveDir = snappedStraight ? refLineDirW : unitPlanar;
        const bendMinLen = !snappedStraight && seg2ClearDist > 0
          ? Math.max(safeMinNext, seg2ClearDist)
          : safeMinNext;
        const targetLen = clamp(pLen > 1e-5 ? pLen : nextRestMax, bendMinLen, safeMaxNext);
        const targetNextW = new Vec3().copy(curWpPos).addScaledVector(effectiveDir, targetLen);
        if (targetNextW.distanceToSquared(nextPos) > 1e-7) {
          setNodeWorldPos(nextNode, targetNextW);
          changed = true;
        }
        if (snappedStraight) {
          _wpBendLatchMap.set(c, false);
          finalIsAligned = true;
        } else {
          finalIsAligned = planarDot >= ALIGN_STRAIGHT_DOT;
          if (!finalIsAligned) {
            _wpBendLatchMap.set(c, true);
            _wpExtendedMap.set(c, true);
            c._isExtended = true;
          }
        }
      }
      if (!isExtended) {
        if (lockWaypointRotationToRest(wpNode, c)) changed = true;
      } else if (enforceWaypointAxisLock(wpNode, c)) {
        changed = true;
      }
    } else if (role === 'RINT2') {
      // RINT2 (libre): recto mientras no haya salido TODO el modelo; al salir pivota libre en 3D usando RINT2 de pivote
      if (!isExtended) {
        const minProjFromWp = Math.max(safeMinNext, minTotal - curPD);
        const proj = curN.dot(refLineDirW);
        const clampedProj = clamp(proj, minProjFromWp, safeMaxNext);
        const targetNextW = new Vec3().copy(curWpPos).addScaledVector(refLineDirW, clampedProj);
        if (targetNextW.distanceToSquared(nextPos) > 1e-7) {
          setNodeWorldPos(nextNode, targetNextW);
          changed = true;
        }
        finalIsAligned = true;
        if (lockWaypointRotationToRest(wpNode, c)) changed = true;
      } else {
        const rawDirUnit = curND > 1e-5
          ? curN.clone().multiplyScalar(1 / curND)
          : (_wpNextDirMap.get(c) || refLineDirW).clone();
        const dirDot = rawDirUnit.dot(refLineDirW);
        // Mini-imán suave para alinear recto y poder meter el pistón sin esfuerzo
        const snappedStraight = dirDot >= ALIGN_MAGNET_DOT;
        const effectiveDir = snappedStraight ? refLineDirW.clone() : rawDirUnit;
        const bendMinLen = !snappedStraight && seg2ClearDist > 0
          ? Math.max(safeMinNext, seg2ClearDist)
          : safeMinNext;
        const targetLen = clamp(curND > 1e-5 ? curND : bendMinLen, bendMinLen, safeMaxNext);
        const targetNextW = new Vec3().copy(curWpPos).addScaledVector(effectiveDir, targetLen);
        if (targetNextW.distanceToSquared(nextPos) > 1e-7) {
          setNodeWorldPos(nextNode, targetNextW);
          changed = true;
        }
        _wpNextDirMap.set(c, effectiveDir);
        if (snappedStraight) {
          _wpBendLatchMap.set(c, false);
          finalIsAligned = true;
        } else {
          finalIsAligned = dirDot >= ALIGN_STRAIGHT_DOT;
          if (!finalIsAligned) {
            _wpBendLatchMap.set(c, true);
            _wpExtendedMap.set(c, true);
            c._isExtended = true;
          }
        }
      }
    }
  } else if (role === 'RINT' || role === 'RINT2') {
    if (!isExtended) {
      if (lockWaypointRotationToRest(wpNode, c)) changed = true;
    } else if (role === 'RINT') {
      if (enforceWaypointAxisLock(wpNode, c)) changed = true;
    }
  }

  c._isAligned = finalIsAligned;
  const freshEndWpPos = getWorldPos(wpNode, new Vec3());
  const freshEndNextPos = getWorldPos(nextNode, new Vec3());
  const finalNVec = new Vec3().subVectors(freshEndNextPos, freshEndWpPos);
  const finalNLen = finalNVec.length();
  _wpLastPosMap.set(c, freshEndWpPos);
  _wpLastEndBMap.set(c, freshEndNextPos.clone());
  _wpLastQuatMap.set(c, getNodeWorldQuat(wpNode, new Quat()));
  _wpPrevNodeLastPosMap.set(c, getWorldPos(prevNode, new Vec3()));
  if (curPD > 0.04) {
    const refD = _wpLastDirMap.get(c);
    if (!refD || curP.dot(refD) > 0.01) {
      _wpLastDirMap.set(c, curP.clone().multiplyScalar(1 / curPD));
    }
  }
  if (finalNLen > 0.04) {
    const refND = _wpNextDirMap.get(c);
    if (!refND || finalNVec.dot(refND) > 0.01) {
      _wpNextDirMap.set(c, finalNVec.clone().multiplyScalar(1 / finalNLen));
    }
  }
  return changed;
}

/**
 * Resuelve en conjunto una cadena multi-punto (2, 3 o más P / RINT / RINT2 dentro de una SOLA restricción rigId):
 * - Empujar B hacia adentro encoge todo en secuencia (B -> wpK -> ... -> wp1) hasta quedar dentro del cilindro base sin traspasar el piso.
 * - Jalar B hacia afuera saca primero wp1 al máximo, luego wp2, ..., luego B; recién al salir TODO el tramo previo se habilita doblar/rotar.
 * - Cada RINT/RINT2 pivota exactamente en su centro y arrastra todos sus vinculados y tramos superiores como un brazo rígido.
 * - Cada articulación tiene su propio estado `_isAligned` (línea verde/naranja) y mini-imán suave (~6.5° / ~6°).
 */
/**
 * Red de seguridad al arrastrar (o soltar) B o un RINT/RINT2: ningún punto de la cadena puede
 * moverse mucho más que el propio dedo. Si el cálculo produce un salto, se descarta.
 */
function solveChainWithoutJumps(chain, scene, options = {}, allEntries = null) {
  const key = chain?.[0]?.c;
  const solve = () => solveMultiWaypointChain(chain, scene, options, allEntries);
  const prevEndB = key && _chainLastEndBMap.get(key);
  const endB = chain?.[chain.length - 1]?.c?.anchorB;
  const points = prevEndB && endB
    ? [...chain.map(({ node, c }) => [node, _wpLastPosMap.get(c)]), [endB, prevEndB]]
    : [];
  const dragged = points.find(([n]) => isNodeOrAncestorSelected(n, options));
  // Solo se vigilan arrastres que mueven un punto (no los giros ni los cambios desde el panel)
  const drag = _chainCursorMap.get(key);
  if (!options.gizmoDragging) _chainCursorMap.delete(key);
  if (!dragged || points.some(([, p]) => !p)) return solve();

  const [node, prevPos] = dragged;
  const target = getWorldPos(node, new Vec3());
  const moved = Boolean(options.gizmoDragging) && target.distanceToSquared(prevPos) > 1e-8;
  if (!moved && drag?.node !== node) return solve();
  // Al soltar, o en fotogramas sin movimiento del dedo, no se permite ningún reacomodo
  const step = moved ? target.distanceTo(drag?.node === node ? drag.target : prevPos) : 0;
  if (moved) _chainCursorMap.set(key, { node, target });

  const nodes = points.map(([n]) => n);
  for (const { c } of chain) nodes.push(...(Array.isArray(c.linkedTargets) ? c.linkedTargets.filter(Boolean) : []));
  const pose = nodes.map((n) => {
    const known = points.find(([p]) => p === n);
    return [n, known ? known[1] : getWorldPos(n, new Vec3()), getNodeWorldQuat(n, new Quat())];
  });
  const maps = [_wpLastPosMap, _wpLastQuatMap, _wpPrevDistMap, _wpNextDistMap, _wpExtendedMap,
    _wpPrevNodeLastPosMap, _wpLastDirMap, _wpNextDirMap, _wpBendLatchMap, _wpLastEndBMap,
    _chainLastEndBMap, _chainLastTargetBMap, _chainLastPoseMap];
  const memory = chain.map(({ c }) => maps.map((m) => [m.has(c), m.get(c)]));

  const changed = solve();
  const limit = step * 2 + 0.1;
  if (points.every(([n, p]) => getWorldPos(n, new Vec3()).distanceTo(p) <= limit)) return changed;

  for (const [n, pos, quat] of pose) {
    if (n.quaternion) setNodeWorldQuat(n, quat, 1);
    setNodeWorldPos(n, pos);
  }
  chain.forEach(({ c }, i) => maps.forEach((m, j) => {
    const [had, value] = memory[i][j];
    if (had) m.set(c, value);
    else m.delete(c);
  }));
  // El siguiente paso se mide desde donde está el dedo, no desde el anterior
  if (node === endB && options.gizmoDragging) _chainLastTargetBMap.set(key, target);
  return true;
}

function solveMultiWaypointChain(chain, scene, options = {}, allEntries = null) {
  if (!Array.isArray(chain) || chain.length < 2) return false;
  const K = chain.length;
  const anchors = [chain[0].c.target];
  for (let i = 0; i < K; i++) anchors.push(chain[i].node);
  anchors.push(chain[K - 1].c.anchorB);

  for (let s = 0; s < anchors.length; s++) {
    if (!anchors[s] || !isNodeAliveInScene(anchors[s], scene)) return false;
  }

  let changed = false;
  const minSeg = new Array(K + 1);
  const maxSeg = new Array(K + 1);
  const segLenMax = new Array(K + 1);
  const isTele = chain.some((item) => Boolean(item.c.telescoping));

  for (let i = 0; i < K; i++) {
    const ci = chain[i].c;
    minSeg[i] = ci.useMinDist ? Math.max(0.05, Number(ci.minDist) || 0.05) : 0.08;
    maxSeg[i] = ci.useMaxDist ? Math.max(minSeg[i], Number(ci.maxDist) || 9999) : Infinity;
    segLenMax[i] = isTele ? getWaypointSeg2MaxLength(anchors[i], anchors[i + 1], ci, allEntries) : 0;
  }
  const cLast = chain[K - 1].c;
  minSeg[K] = Number.isFinite(Number(cLast.minNextDist)) && Number(cLast.minNextDist) > 0
    ? Math.max(0.05, Number(cLast.minNextDist))
    : minSeg[K - 1];
  maxSeg[K] = Number.isFinite(Number(cLast.maxNextDist)) && Number(cLast.maxNextDist) > 0
    ? Math.max(minSeg[K] + 0.05, Number(cLast.maxNextDist))
    : (Number.isFinite(maxSeg[K - 1]) ? Math.max(minSeg[K] + 0.05, maxSeg[K - 1]) : Infinity);
  segLenMax[K] = isTele ? getWaypointSeg2MaxLength(anchors[K], anchors[K + 1], cLast, allEntries) : 0;

  // Mínimo acumulado desde A para que ninguna etapa se hunda por debajo de A
  const minCum = new Array(K + 1).fill(0);
  for (let s = 0; s <= K; s++) {
    const prevCum = s === 0 ? 0 : minCum[s - 1];
    let val = Math.max(prevCum + minSeg[s], isTele ? (segLenMax[s] || 0) : 0);
    if (s === 0 && Number.isFinite(maxSeg[0])) val = Math.min(val, maxSeg[0]);
    minCum[s] = val;
  }

  // Inicializar referencias para cada waypoint en la primera evaluación
  for (let i = 0; i < K; i++) {
    const { node: wpN, c } = chain[i];
    const pPos = getWorldPos(anchors[i], new Vec3());
    const wPos = getWorldPos(wpN, new Vec3());
    const nPos = getWorldPos(anchors[i + 2], new Vec3());
    const pv = new Vec3().subVectors(wPos, pPos);
    const pLen = pv.length();
    const nv = new Vec3().subVectors(nPos, wPos);
    const nLen = nv.length();
    if (!_wpPrevDistMap.has(c)) _wpPrevDistMap.set(c, Math.max(0.08, pLen));
    if (!_wpNextDistMap.has(c)) _wpNextDistMap.set(c, Math.max(0.08, nLen));
    if (!c._restDirLocalOnA && pLen > 1e-5) {
      const qInv = getNodeWorldQuat(anchors[i], new Quat()).invert();
      const dL = pv.clone().multiplyScalar(1 / pLen).applyQuaternion(qInv).normalize();
      c._restDirLocalOnA = [dL.x, dL.y, dL.z];
    }
    if (!c._restDirLocalOnB && nLen > 1e-5) {
      const qInv = getNodeWorldQuat(wpN, new Quat()).invert();
      const dL = nv.clone().multiplyScalar(1 / nLen).applyQuaternion(qInv).normalize();
      c._restDirLocalOnB = [dL.x, dL.y, dL.z];
    }
    if (!_wpLastDirMap.has(c)) {
      const d = pLen > 1e-5
        ? pv.clone().multiplyScalar(1 / pLen)
        : transformWorldDir(anchors[i], new Vec3(...(c._restDirLocalOnA || [0, 1, 0])), new Vec3());
      _wpLastDirMap.set(c, (d.lengthSq() > 1e-8 ? d : new Vec3(0, 1, 0)).normalize());
    }
    if (!_wpNextDirMap.has(c)) {
      const d = nLen > 1e-5
        ? nv.clone().multiplyScalar(1 / nLen)
        : transformWorldDir(wpN, new Vec3(...(c._restDirLocalOnB || [0, 1, 0])), new Vec3());
      _wpNextDirMap.set(c, (d.lengthSq() > 1e-8 ? d : new Vec3(0, 1, 0)).normalize());
    }
    if (!_wpLastQuatMap.has(c)) {
      _wpLastQuatMap.set(c, getNodeWorldQuat(wpN, new Quat()));
    }
  }

  const getAliveLinked = (wpIdx) => {
    const wpNode = chain[wpIdx].node;
    const raw = chain[wpIdx].c.linkedTargets;
    return Array.isArray(raw) ? raw.filter((n) => n && n !== wpNode && isNodeAliveInScene(n, scene)) : [];
  };

  const shiftWpWithLinked = (wpIdx, newPos) => {
    const wpNode = chain[wpIdx].node;
    const curPos = getWorldPos(wpNode, new Vec3());
    const delta = new Vec3().subVectors(newPos, curPos);
    if (delta.lengthSq() <= 1e-9) return false;
    setNodeWorldPos(wpNode, newPos);
    shiftLinkedTargets(getAliveLinked(wpIdx), delta, wpNode, new Set([wpNode]));
    changed = true;
    return true;
  };

  const shiftDownstreamFrom = (startWpIdx, delta, movedSet) => {
    if (delta.lengthSq() <= 1e-9) return;
    for (let j = startWpIdx; j < K; j++) {
      const wj = chain[j].node;
      if (!movedSet.has(wj) && !isSameOrDescendant(wj, anchors[startWpIdx])) {
        setNodeWorldPos(wj, getWorldPos(wj, new Vec3()).add(delta));
        movedSet.add(wj);
        changed = true;
      }
      shiftLinkedTargets(getAliveLinked(j), delta, wj, movedSet);
    }
    const endB = anchors[K + 1];
    if (!movedSet.has(endB) && !isSameOrDescendant(endB, anchors[startWpIdx])) {
      setNodeWorldPos(endB, getWorldPos(endB, new Vec3()).add(delta));
      movedSet.add(endB);
      changed = true;
    }
  };

  const rotateDownstreamAroundPivot = (startWpIdx, pivotPos, qDelta, pivotNode) => {
    if (Math.abs(qDelta.w) >= 0.999999) return;
    const movedSet = new Set([pivotNode]);
    // Vincular primero los propios objetos de startWpIdx
    const selfLinked = getAliveLinked(startWpIdx);
    if (rotateLinkedTargetsAroundPivot(selfLinked, pivotPos, qDelta, pivotNode, movedSet)) {
      changed = true;
    }
    // Rotar todos los waypoints aguas abajo, sus vinculados y el extremo B
    const targets = [];
    for (let j = startWpIdx + 1; j < K; j++) {
      targets.push(chain[j].node);
      for (const lt of getAliveLinked(j)) targets.push(lt);
    }
    targets.push(anchors[K + 1]);
    if (rotateLinkedTargetsAroundPivot(targets, pivotPos, qDelta, pivotNode, movedSet)) {
      changed = true;
    }
  };

  const readState = () => {
    const pos = anchors.map((n) => getWorldPos(n, new Vec3()));
    const vec = new Array(K + 1);
    const dist = new Array(K + 1);
    const dir = new Array(K + 1);
    for (let s = 0; s <= K; s++) {
      vec[s] = new Vec3().subVectors(pos[s + 1], pos[s]);
      dist[s] = vec[s].length();
      if (dist[s] > 1e-5) {
        dir[s] = vec[s].clone().multiplyScalar(1 / dist[s]);
      } else if (s === 0) {
        dir[s] = (_wpLastDirMap.get(chain[0].c) || new Vec3(0, 1, 0)).clone().normalize();
      } else {
        dir[s] = dir[s - 1].clone();
      }
    }
    return { pos, vec, dist, dir };
  };

  const solvePivotTarget = (wpIdx, pivotPos, curTargetPos, prevDir, minL, maxL, clearL, isUnlockedNow) => {
    const { node: wpNode, c } = chain[wpIdx];
    const role = normalizeWaypointRole(c.rigRole);
    const curN = new Vec3().subVectors(curTargetPos, pivotPos);
    const curND = curN.length();

    if (role === 'P' || !isUnlockedNow) {
      const proj = clamp(curN.dot(prevDir), minL, maxL);
      return {
        targetPos: pivotPos.clone().addScaledVector(prevDir, proj),
        snappedStraight: true,
        aligned: true,
      };
    }

    let unitDir;
    let rawLen;
    if (role === 'RINT') {
      const axisLocal = normalizeArr3(c.axisDir, [0, 0, 1]);
      const hingeAxisW = transformWorldDir(wpNode, new Vec3(...axisLocal), new Vec3());
      const planar = curN.clone().addScaledVector(hingeAxisW, -curN.dot(hingeAxisW));
      rawLen = planar.length();
      unitDir = rawLen > 1e-5 ? planar.multiplyScalar(1 / rawLen) : prevDir.clone();
    } else {
      rawLen = curND;
      unitDir = curND > 1e-5 ? curN.clone().multiplyScalar(1 / curND) : prevDir.clone();
    }

    const dot = unitDir.dot(prevDir);
    const snappedStraight = dot >= ALIGN_MAGNET_DOT;
    const effectiveDir = snappedStraight ? prevDir.clone() : unitDir;
    const bendMin = !snappedStraight && clearL > 0 ? Math.max(minL, clearL) : minL;
    const targetLen = clamp(rawLen > 1e-5 ? rawLen : bendMin, bendMin, maxL);
    return {
      targetPos: pivotPos.clone().addScaledVector(effectiveDir, targetLen),
      snappedStraight,
      aligned: snappedStraight || dot >= ALIGN_STRAIGHT_DOT,
    };
  };

  const selA = isNodeOrAncestorSelected(anchors[0], options);
  const selB = isNodeOrAncestorSelected(anchors[K + 1], options);
  let selWpIdx = -1;
  for (let i = 0; i < K; i++) {
    if (isNodeDirectlySelected(chain[i].node, options) || isNodeOrAncestorSelected(chain[i].node, options)) {
      selWpIdx = i;
      break;
    }
  }

  let st0 = readState();

  const applyTelescopeRange = (startAnchorIdx, axisDir, totalBudget) => {
    // Sub-cadena desde anchors[startAnchorIdx] hasta anchors[K+1] (B)
    const nSeg = (K + 1) - startAnchorIdx;
    const subMinCum = new Array(nSeg).fill(0);
    for (let k = 0; k < nSeg; k++) {
      const s = startAnchorIdx + k;
      const prevC = k === 0 ? 0 : subMinCum[k - 1];
      let val = Math.max(prevC + minSeg[s], isTele ? (segLenMax[s] || 0) : 0);
      if (k === 0 && Number.isFinite(maxSeg[s])) val = Math.min(val, maxSeg[s]);
      subMinCum[k] = val;
    }
    const subMinTotal = subMinCum[nSeg - 1];
    let subMaxTotal = 0;
    for (let k = 0; k < nSeg; k++) {
      const ms = maxSeg[startAnchorIdx + k];
      subMaxTotal = Number.isFinite(ms) && Number.isFinite(subMaxTotal) ? subMaxTotal + ms : Infinity;
    }
    const clampedTotal = clamp(totalBudget, subMinTotal, subMaxTotal);
    const subDist = new Array(nSeg);
    let curTotal = 0;
    for (let k = 0; k < nSeg; k++) {
      const s = startAnchorIdx + k;
      let curD;
      if (s === K) {
        const prevTip = _wpNextDistMap.get(chain[K - 1].c);
        curD = Number.isFinite(prevTip) ? prevTip : getWorldPos(anchors[s], new Vec3()).distanceTo(getWorldPos(anchors[s + 1], new Vec3()));
      } else {
        curD = getWorldPos(anchors[s], new Vec3()).distanceTo(getWorldPos(anchors[s + 1], new Vec3()));
      }
      subDist[k] = clamp(curD, minSeg[s], maxSeg[s]);
      curTotal += subDist[k];
    }

    // Garantizar el piso acumulado (ninguna etapa se hunde por debajo de A) moviendo solo el déficit necesario
    let cumFix = 0;
    for (let k = 0; k < nSeg; k++) {
      cumFix += subDist[k];
      if (cumFix < subMinCum[k] - 1e-6) {
        let need = subMinCum[k] - cumFix;
        subDist[k] += need;
        curTotal += need;
        cumFix += need;
        // Absorber ese ajuste de los tramos superiores antes de alterar el largo total
        for (let j = k + 1; j < nSeg && need > 1e-6; j++) {
          const sj = startAnchorIdx + j;
          const take = Math.min(need, Math.max(0, subDist[j] - minSeg[sj]));
          if (take > 1e-6) {
            subDist[j] -= take;
            curTotal -= take;
            need -= take;
          }
        }
      }
    }

    const diff = clampedTotal - curTotal;
    if (diff > 1e-6) {
      // Estirar: repartir el avance de abajo hacia arriba respetando el tope máximo de cada tramo
      let rem = diff;
      for (let k = 0; k < nSeg && rem > 1e-6; k++) {
        const ms = maxSeg[startAnchorIdx + k];
        const cap = Number.isFinite(ms) ? Math.max(0, ms - subDist[k]) : Infinity;
        const add = Math.min(rem, cap);
        subDist[k] += add;
        rem -= add;
      }
    } else if (diff < -1e-6) {
      // Encoger: restar el retroceso de arriba hacia abajo sin violar minSeg ni el piso acumulado
      let excess = -diff;
      const cumAt = new Array(nSeg);
      let cSum = 0;
      for (let k = 0; k < nSeg; k++) {
        cSum += subDist[k];
        cumAt[k] = cSum;
      }
      let minSlack = Infinity;
      for (let k = nSeg - 1; k >= 0 && excess > 1e-6; k--) {
        const s = startAnchorIdx + k;
        minSlack = Math.min(minSlack, Math.max(0, cumAt[k] - subMinCum[k]));
        const canShrink = Math.max(0, Math.min(excess, subDist[k] - minSeg[s], minSlack));
        if (canShrink > 1e-6) {
          subDist[k] -= canShrink;
          excess -= canShrink;
          minSlack -= canShrink;
        }
      }
    }
    const originPos = getWorldPos(anchors[startAnchorIdx], new Vec3());
    let cum = 0;
    for (let k = 0; k < nSeg; k++) {
      cum += subDist[k];
      const nextIdx = startAnchorIdx + k + 1;
      const desired = originPos.clone().addScaledVector(axisDir, cum);
      if (nextIdx <= K) {
        shiftWpWithLinked(nextIdx - 1, desired);
      } else if (desired.distanceToSquared(getWorldPos(anchors[nextIdx], new Vec3())) > 1e-7) {
        setNodeWorldPos(anchors[nextIdx], desired);
        changed = true;
      }
    }
  };

  const quatFromUnitVectors = (fromU, toU) => {
    const q = new Quat();
    const d = clamp(fromU.dot(toU), -1, 1);
    if (d > 0.999999) return q;
    if (d < -0.999999) {
      const ortho = Math.abs(fromU.x) < 0.9 ? new Vec3(1, 0, 0) : new Vec3(0, 1, 0);
      const axis = new Vec3().crossVectors(fromU, ortho).normalize();
      q.setFromAxisAngle(axis, Math.PI);
      return q;
    }
    const axis = new Vec3().crossVectors(fromU, toU);
    const len = axis.length();
    if (len < 1e-7) return q;
    axis.multiplyScalar(1 / len);
    q.setFromAxisAngle(axis, Math.acos(d));
    return q;
  };

  // --- Caso A: El usuario mueve el extremo B ---
  // Si está retraído/bloqueado o se mueve recto, telescopa como un solo pistón.
  // Si hay articulaciones desbloqueadas y se mueve/gira de lado, aplica IK (CCD) a TODOS los RINT/RINT2 desbloqueados respetando sus reglas.
  if (selB && selWpIdx < 0 && !selA) {
    const targetB = st0.pos[K + 1].clone();
    const refDir = st0.dir[0].clone();
    const totalVec = new Vec3().subVectors(targetB, st0.pos[0]);
    const totalLen = totalVec.length();
    const totalDir = totalLen > 1e-5 ? totalVec.clone().multiplyScalar(1 / totalLen) : refDir;

    const canBendArr = chain.map((it) => {
      const role = normalizeWaypointRole(it.c.rigRole);
      if (role !== 'RINT' && role !== 'RINT2') return false;
      return Boolean(_wpExtendedMap.get(it.c) || _wpBendLatchMap.get(it.c));
    });
    const anyBendable = canBendArr.some(Boolean);
    let baseJointRotated = false;
    if (!anyBendable) {
      const baseRot = rotateBaseJointTowardTarget(anchors[0], refDir, targetB, minCum[K]);
      if (baseRot) {
        const wpEntriesForRot = chain.map((it, idx) => ({
          wpNode: it.node,
          c: it.c,
          linkedTargets: getAliveLinked(idx),
          upperIntermediates: getSeparatorUpperIntermediates(it.node, it.c, scene, allEntries),
        }));
        if (applyBaseJointRotationToChain(anchors[0], baseRot, wpEntriesForRot)) {
          st0 = readState();
          refDir.copy(baseRot.desiredDir);
          for (let i = 0; i < K; i++) {
            _wpLastDirMap.set(chain[i].c, baseRot.desiredDir.clone());
            _wpNextDirMap.set(chain[i].c, baseRot.desiredDir.clone());
          }
          baseJointRotated = true;
          changed = true;
        }
      }
    }
    const totalVecAfterRot = baseJointRotated ? new Vec3().subVectors(targetB, st0.pos[0]) : totalVec;
    const totalLenAfterRot = totalVecAfterRot.length();
    const totalDirAfterRot = totalLenAfterRot > 1e-5 ? totalVecAfterRot.clone().multiplyScalar(1 / totalLenAfterRot) : refDir;
    const isTargetNearStraight = totalDirAfterRot.dot(refDir) >= ALIGN_MAGNET_DOT;

    // Encontrar el punto doblado MÁS CERCANO a B (lastBentIdx) para permitir meter primero los tramos alineados de arriba
    let anyAlreadyBent = false;
    let allJointsNearStraight = true;
    let lastBentIdx = -1;
    let curChainLen = 0;
    for (let s = 0; s < K; s++) curChainLen += st0.dist[s];
    const lastCPre = chain[K - 1].c;
    const tipCanBendPre = Boolean(canBendArr[K - 1]);
    const tipMinPre = (isTele && tipCanBendPre)
      ? Math.max(minSeg[K], Math.min(segLenMax[K] || 0, Number.isFinite(maxSeg[K]) ? maxSeg[K] : (segLenMax[K] || 0)))
      : minSeg[K];
    curChainLen += clamp(_wpNextDistMap.get(lastCPre) || tipMinPre, tipMinPre, maxSeg[K]);
    for (let i = 0; i < K; i++) {
      if (canBendArr[i]) {
        const lastPrevD = _wpLastDirMap.get(chain[i].c) || st0.dir[i];
        const lastNextD = _wpNextDirMap.get(chain[i].c) || st0.dir[i + 1];
        const jDot = lastPrevD.dot(lastNextD);
        if (jDot < ALIGN_STRAIGHT_DOT) {
          anyAlreadyBent = true;
          lastBentIdx = i;
        }
        if (jDot < ALIGN_MAGNET_DOT) allJointsNearStraight = false;
      }
    }
    const prevEndB = _chainLastEndBMap.get(chain[0].c);
    const prevTargetB = _chainLastTargetBMap.get(chain[0].c);
    const prevPose = _chainLastPoseMap.get(chain[0].c);
    const curBaseQuat = getNodeWorldQuat(anchors[0], new Quat());
    const curWpQuats = chain.map((it) => getNodeWorldQuat(it.node, new Quat()));
    const isQuatSame = (qA, qB) => Boolean(qA && qB && Math.abs(qA.x * qB.x + qA.y * qB.y + qA.z * qB.z + qA.w * qB.w) > 0.9999999);
    const isChainUnchanged = Boolean(
      prevEndB
      && prevPose
      && targetB.distanceToSquared(prevEndB) < 1e-8
      && st0.pos[0].distanceToSquared(prevPose.basePos) < 1e-8
      && isQuatSame(curBaseQuat, prevPose.baseQuat)
      && prevPose.wpPos.length === K
      && st0.pos.slice(1, K + 1).every((p, idx) => p.distanceToSquared(prevPose.wpPos[idx]) < 1e-8)
      && curWpQuats.every((q, idx) => isQuatSame(q, prevPose.wpQuat[idx]))
    );
    if (isChainUnchanged && !options.force) {
      if (options.gizmoDragging === false) {
        _chainLastTargetBMap.set(chain[0].c, prevEndB.clone());
      }
      return false;
    }

    const activeDragEnded = options.gizmoDragging === false;
    const dragRefB = activeDragEnded
      ? prevEndB
      : (prevTargetB && targetB.distanceToSquared(prevTargetB) > 1e-10 ? prevTargetB : prevEndB);
    const rawDragVec = dragRefB ? new Vec3().subVectors(targetB, dragRefB) : null;
    const rawDragLen = rawDragVec ? rawDragVec.length() : 0;
    let dragUnit = rawDragLen > 1e-5 ? rawDragVec.clone().multiplyScalar(1 / rawDragLen) : null;
    let effectiveDragVec = rawDragVec;
    if (Array.isArray(options.gizmoDragAxis) && options.gizmoDragAxis.length >= 3 && rawDragLen > 1e-5) {
      const gx = Number(options.gizmoDragAxis[0]) || 0;
      const gy = Number(options.gizmoDragAxis[1]) || 0;
      const gz = Number(options.gizmoDragAxis[2]) || 0;
      const gLen = Math.hypot(gx, gy, gz);
      if (gLen > 1e-5) {
        const gAxis = new Vec3(gx / gLen, gy / gLen, gz / gLen);
        const gProj = rawDragVec.dot(gAxis);
        effectiveDragVec = gAxis.clone().multiplyScalar(gProj);
        if (Math.abs(gProj) > 1e-5) {
          dragUnit = gAxis.multiplyScalar(gProj >= 0 ? 1 : -1);
        }
      }
    }
    _chainLastTargetBMap.set(chain[0].c, activeDragEnded && prevEndB ? prevEndB.clone() : targetB.clone());

    let anyUpperRetracted = false;
    if (lastBentIdx >= 0 && isTele) {
      for (let s = lastBentIdx + 1; s <= K; s++) {
        if (Number.isFinite(maxSeg[s]) && st0.dist[s] < maxSeg[s] - 0.08) {
          anyUpperRetracted = true;
          break;
        }
      }
    }
    const totalProjBase = totalVec.dot(refDir);
    const totalPerpDist = totalVec.clone().addScaledVector(refDir, -totalProjBase).length();
    const prevEndProj = prevEndB ? new Vec3().subVectors(prevEndB, st0.pos[0]).dot(refDir) : null;
    const isFastStraightDownRetract = isTele
      && totalPerpDist <= 0.12
      && totalProjBase < st0.dist[0] - 0.05
      && (allJointsNearStraight || (prevEndProj !== null && totalProjBase < prevEndProj - 0.35 && totalProjBase <= minCum[K] + 0.35));

    const isNearFullReachStraight = !anyUpperRetracted && totalLen >= curChainLen - 0.25;
    const isMovingAlongBase = !dragUnit || Math.abs(dragUnit.dot(refDir)) >= 0.45;
    const isPushingDownAlongBase = !dragUnit || dragUnit.dot(refDir) <= -0.25;
    const shouldSnapChainStraight = isFastStraightDownRetract || (isTargetNearStraight && isMovingAlongBase && (
      !anyAlreadyBent
      || isNearFullReachStraight
      || (allJointsNearStraight && (!anyUpperRetracted || isPushingDownAlongBase))
    ));

    // Calcular largo seguro para no saltar ni "salirse todo" cuando el imán alinea una cadena retraída/doblada
    const computeSafeBaseTotal = (allowUnclamped = false) => {
      if (allowUnclamped || !prevEndB || !effectiveDragVec || totalProjBase <= curChainLen) {
        return totalProjBase;
      }
      const maxStepOut = Math.max(0, effectiveDragVec.dot(refDir));
      return Math.min(totalProjBase, curChainLen + maxStepOut);
    };

    // Sub-cadena alineada por encima del último punto doblado (de wp_{lastBentIdx} hasta B)
    let partialRetractHandled = false;
    if (lastBentIdx >= 0 && lastBentIdx < K && !shouldSnapChainStraight) {
      const subStart = lastBentIdx + 1;
      const subOrigin = st0.pos[subStart];
      // Si el doblez es el del último punto, el eje del tramo es el anterior (B ya se movió)
      const subAxis = (subStart === K ? (_wpNextDirMap.get(lastCPre) || st0.dir[K]) : st0.dir[subStart]).clone().normalize();
      const subVec = new Vec3().subVectors(targetB, subOrigin);
      const subLen = subVec.length();
      const subProj = subVec.dot(subAxis);
      const subUnit = subLen > 1e-5 ? subVec.clone().multiplyScalar(1 / subLen) : subAxis;
      const perpDist = subVec.clone().addScaledVector(subAxis, -subProj).length();
      let prevSubLen = 0;
      let subMaxTotal = 0;
      let subMaxFinite = true;
      for (let s = subStart; s < K; s++) {
        prevSubLen += st0.dist[s];
        if (Number.isFinite(maxSeg[s])) subMaxTotal += maxSeg[s];
        else subMaxFinite = false;
      }
      prevSubLen += clamp(_wpNextDistMap.get(lastCPre) || tipMinPre, tipMinPre, maxSeg[K]);
      if (Number.isFinite(maxSeg[K])) subMaxTotal += maxSeg[K];
      else subMaxFinite = false;

      const fromEndVec = prevEndB ? new Vec3().subVectors(targetB, prevEndB) : null;
      const fromEndLen = fromEndVec ? fromEndVec.length() : 0;
      const fromEndUnit = fromEndLen > 1e-5 ? fromEndVec.clone().multiplyScalar(1 / fromEndLen) : null;
      const isSubAtMax = subMaxFinite && prevSubLen >= subMaxTotal - 1e-3;
      const isPushingInAlongSub = subProj < prevSubLen - 1e-3
        && perpDist <= 0.06
        && (!dragUnit || dragUnit.dot(subAxis) <= -0.45);
      const isPullingOutAlongSub = !isSubAtMax
        && subProj > prevSubLen + 1e-3
        && subUnit.dot(subAxis) >= ALIGN_MAGNET_DOT
        && (!dragUnit || dragUnit.dot(subAxis) >= 0.90)
        && (!fromEndUnit || fromEndUnit.dot(subAxis) >= 0.90);
      const isSubAlignedMove = subLen < 1e-4 || isPushingInAlongSub || isPullingOutAlongSub;

      if (isSubAlignedMove) {
        // Limpiar el latch de los tramos alineados de arriba y encogerlos/estirarlos hasta el punto doblado de abajo
        for (let i = subStart; i < K; i++) {
          _wpBendLatchMap.set(chain[i].c, false);
        }
        const safeSubProj = isPullingOutAlongSub && effectiveDragVec
          ? Math.min(subProj, prevSubLen + Math.max(0, effectiveDragVec.dot(subAxis)))
          : subProj;
        applyTelescopeRange(subStart, subAxis, safeSubProj);
        const stAfterSub = readState();
        _wpNextDistMap.set(lastCPre, Math.max(minSeg[K], stAfterSub.dist[K]));
        _wpNextDirMap.set(chain[lastBentIdx].c, subAxis.clone());
        partialRetractHandled = true;
      }
    }

    if (partialRetractHandled) {
      // Ya se encogió/estiró la sub-cadena superior alineada respetando el doblez inferior
    } else if (!anyBendable || (!anyAlreadyBent && isTargetNearStraight && isMovingAlongBase)) {
      // Encoger/estirar recto como un solo pistón telescópico continuo
      for (let i = 0; i < K; i++) _wpBendLatchMap.set(chain[i].c, false);
      const freshProjBase = new Vec3().subVectors(targetB, st0.pos[0]).dot(refDir);
      applyTelescopeRange(0, refDir, baseJointRotated ? freshProjBase : computeSafeBaseTotal(!anyBendable && !prevEndB));
      const stAfter = readState();
      _wpNextDistMap.set(chain[K - 1].c, Math.max(minSeg[K], stAfter.dist[K]));
    } else if (shouldSnapChainStraight) {
      // Estaba doblado y el usuario acercó B a la recta extendida -> mini-imán alinea toda la cadena sin disparar su longitud
      for (let i = 0; i < K; i++) {
        _wpBendLatchMap.set(chain[i].c, false);
        const wpN = chain[i].node;
        const c = chain[i].c;
        if (c.restQuat && wpN.quaternion) {
          wpN.quaternion.set(c.restQuat[0], c.restQuat[1], c.restQuat[2], c.restQuat[3]).normalize();
          wpN.updateMatrixWorld(true, true);
        }
      }
      applyTelescopeRange(0, refDir, computeSafeBaseTotal(false));
      const stAfter = readState();
      _wpNextDistMap.set(chain[K - 1].c, Math.max(minSeg[K], stAfter.dist[K]));
      changed = true;
    } else {
      // 1) Restaurar el extremo B a su largo previo válido (evita que CCD parta con error 0 o expulse B si el último punto está metido)
      const lastC = chain[K - 1].c;
      const lastWpPos = getWorldPos(anchors[K], new Vec3());
      const tipCanBend = Boolean(canBendArr[K - 1]);
      const prevTipDir = (tipCanBend ? (_wpNextDirMap.get(lastC) || st0.dir[K - 1]) : st0.dir[K - 1]).clone().normalize();
      const tipMinL = (isTele && tipCanBend)
        ? Math.max(minSeg[K], Math.min(segLenMax[K] || 0, Number.isFinite(maxSeg[K]) ? maxSeg[K] : (segLenMax[K] || 0)))
        : minSeg[K];
      const prevTipLen = clamp(_wpNextDistMap.get(lastC) || tipMinL, tipMinL, maxSeg[K]);
      const restoredB = lastWpPos.clone().addScaledVector(prevTipDir, prevTipLen);
      setNodeWorldPos(anchors[K + 1], restoredB);
      changed = true;

      // Tope de bajada: sin él, al seguir jalando hacia abajo la cadena se enrosca hacia la base
      // y B "retrocede". Se limita el objetivo y B se queda quieto en el fondo.
      const firstBend = canBendArr.indexOf(true);
      const bendPivot = getWorldPos(anchors[firstBend + 1], new Vec3());
      let reach = prevTipLen;
      for (let s = firstBend + 1; s < K; s++) reach += st0.dist[s];
      const rel = new Vec3().subVectors(targetB, bendPivot);
      const axial = rel.dot(refDir);
      const side = rel.addScaledVector(refDir, -axial);
      const sideLen = Math.min(side.length(), reach);
      // Si B ya estaba por debajo (doblez cerrado con el tramo metido), su altura actual es el
      // tope: el límite solo frena la bajada, nunca lo sube de golpe.
      const curAxial = new Vec3().subVectors(restoredB, bendPivot).dot(refDir);
      const floor = Math.min(curAxial, -Math.min(0.2 * reach, Math.sqrt(reach * reach - sideLen * sideLen)));
      const goalB = axial >= floor
        ? targetB
        : bendPivot.clone().addScaledVector(refDir, floor).add(side.normalize().multiplyScalar(sideLen));

      // 2) CCD IK suave y balanceado sobre TODOS los RINT/RINT2 desbloqueados (evita latigazos y dobla en curva orgánica)
      const qStep = new Quat();
      const qIdentity = new Quat();
      const MAX_BEND_COS = -0.82; // ~145° máximo de doblez por articulación (evita colapsar sobre su propia barra)
      const iterCount = 16;
      // Lado del doblez: el codo siempre apunta hacia donde está B respecto a la recta base.
      // Así no puede "brincar" al lado contrario a mitad del arrastre.
      const sideVec = new Vec3().subVectors(targetB, st0.pos[0]);
      sideVec.addScaledVector(refDir, -sideVec.dot(refDir));
      const sideDir = sideVec.length() > 0.15 ? sideVec.normalize() : null;
      for (let iter = 0; iter < iterCount; iter++) {
        const baseDamp = iter < 12 ? 0.42 : 0.62;
        for (let i = K - 1; i >= 0; i--) {
          if (!canBendArr[i]) continue;
          // Repartir el movimiento de forma equilibrada entre la base y la punta
          const shareFactor = K > 1 ? 0.8 + 0.35 * ((K - 1 - i) / (K - 1)) : 1.0;
          const damp = Math.min(0.85, baseDamp * shareFactor);
          const wpNode = chain[i].node;
          const ci = chain[i].c;
          const role = normalizeWaypointRole(ci.rigRole);
          const pivotPos = getWorldPos(anchors[i + 1], new Vec3());
          const prevAnchorPos = getWorldPos(anchors[i], new Vec3());
          const nextAnchorPos = getWorldPos(anchors[i + 2], new Vec3());
          const effPos = getWorldPos(anchors[K + 1], new Vec3());
          const toEff = new Vec3().subVectors(effPos, pivotPos);
          const toTgt = new Vec3().subVectors(goalB, pivotPos);
          if (toEff.lengthSq() < 1e-6 || toTgt.lengthSq() < 1e-6) continue;

          qStep.set(0, 0, 0, 1);
          if (role === 'RINT') {
            const axisLocal = normalizeArr3(ci.axisDir, [0, 0, 1]);
            const hingeAxisW = transformWorldDir(wpNode, new Vec3(...axisLocal), new Vec3()).normalize();
            const pEff = toEff.clone().addScaledVector(hingeAxisW, -toEff.dot(hingeAxisW));
            const pTgt = toTgt.clone().addScaledVector(hingeAxisW, -toTgt.dot(hingeAxisW));
            if (pEff.lengthSq() < 1e-6 || pTgt.lengthSq() < 1e-6) continue;
            pEff.normalize();
            pTgt.normalize();
            const sinA = new Vec3().crossVectors(pEff, pTgt).dot(hingeAxisW);
            const cosA = clamp(pEff.dot(pTgt), -1, 1);
            const ang = clamp(Math.atan2(sinA, cosA) * damp, -Math.PI * 0.2, Math.PI * 0.2);
            if (Math.abs(ang) < 1e-5) continue;
            qStep.setFromAxisAngle(hingeAxisW, ang);
          } else {
            const uEff = toEff.clone().normalize();
            const uTgt = toTgt.clone().normalize();
            const qFull = quatFromUnitVectors(uEff, uTgt);
            if (Math.abs(qFull.w) > 0.999999) continue;
            qStep.copy(qIdentity).slerp(qFull, damp);
          }

          if (Math.abs(qStep.w) < 0.999999) {
            // Evitar que la articulación se doble más de ~145° sobre su propio tramo anterior
            const parentV = new Vec3().subVectors(pivotPos, prevAnchorPos);
            const childV = new Vec3().subVectors(nextAnchorPos, pivotPos);
            if (parentV.lengthSq() > 1e-6 && childV.lengthSq() > 1e-6) {
              const pDir = parentV.normalize();
              const cDirNew = childV.normalize().applyQuaternion(qStep).normalize();
              if (pDir.dot(cDirNew) < MAX_BEND_COS) continue;
              // Si el paso dobla hacia el lado contrario, frenar la articulación en recto
              const lateral = cDirNew.clone().addScaledVector(pDir, -cDirNew.dot(pDir));
              if (sideDir && lateral.dot(sideDir) < -1e-3) {
                const cDirNow = new Vec3().subVectors(nextAnchorPos, pivotPos).normalize();
                qStep.copy(quatFromUnitVectors(cDirNow, pDir));
              }
            }
            if (wpNode.quaternion) {
              const qCurW = getNodeWorldQuat(wpNode, new Quat());
              setNodeWorldQuat(wpNode, qStep.clone().multiply(qCurW).normalize(), 1);
            }
            rotateDownstreamAroundPivot(i, pivotPos, qStep, wpNode);
          }
        }
        // Si ya llegó al objetivo con buena precisión, salir temprano
        if (getWorldPos(anchors[K + 1], new Vec3()).distanceToSquared(goalB) < 1e-6) break;
      }

      // 3) Mini-imán fino por articulación (~1.2°): no aplana curvas suaves multi-junta ni invierte dirección de arrastre
      for (let i = 0; i < K; i++) {
        if (!canBendArr[i]) continue;
        const stM = readState();
        const dot = stM.dir[i].dot(stM.dir[i + 1]);
        if (dot >= JOINT_STRAIGHT_SNAP_DOT) {
          let snapped = false;
          if (dot < 0.999999) {
            const qSnap = quatFromUnitVectors(stM.dir[i + 1], stM.dir[i]);
            const pivotPos = stM.pos[i + 1];
            const bBeforeSnap = stM.pos[K + 1];
            const bAfterSnap = bBeforeSnap.clone().sub(pivotPos).applyQuaternion(qSnap).add(pivotPos);
            const snapDelta = bAfterSnap.sub(bBeforeSnap);
            const reversesDrag = dragUnit && dragUnit.dot(snapDelta) < -1e-3;
            if (!reversesDrag) {
              const wpNode = chain[i].node;
              if (wpNode.quaternion) {
                const qCurW = getNodeWorldQuat(wpNode, new Quat());
                setNodeWorldQuat(wpNode, qSnap.clone().multiply(qCurW).normalize(), 1);
              }
              rotateDownstreamAroundPivot(i, pivotPos, qSnap, wpNode);
              snapped = true;
            }
          } else {
            snapped = true;
          }
          _wpBendLatchMap.set(chain[i].c, !snapped);
        } else {
          _wpBendLatchMap.set(chain[i].c, true);
        }
      }

      const stEnd = readState();
      _wpNextDistMap.set(lastC, clamp(stEnd.dist[K], tipMinL, maxSeg[K]));
    }
  }
  // --- Caso B: El usuario mueve o rota un waypoint intermedio wp_s ---
  else if (selWpIdx >= 0 && !selB && !selA) {
    const wpNode = chain[selWpIdx].node;
    const c = chain[selWpIdx].c;
    const role = normalizeWaypointRole(c.rigRole);
    const lastWpPos = _wpLastPosMap.get(c);
    const basePos = lastWpPos || st0.pos[selWpIdx + 1];
    const wpMoved = lastWpPos ? new Vec3().subVectors(st0.pos[selWpIdx + 1], lastWpPos) : new Vec3();
    const wpMovedLenSq = wpMoved.lengthSq();

    if (wpMovedLenSq > 1e-7) {
      if (selWpIdx === 0) {
        if (isTele) {
          // En pistón telescópico multi-etapa, wp1 desliza suavemente a lo largo del eje de A y arrastra lo superior
          const refDir0 = (_wpLastDirMap.get(c) || st0.dir[0]).clone().normalize();
          const minSlide0 = Math.max(
            minSeg[0],
            Math.min(segLenMax[0] || 0, Number.isFinite(maxSeg[0]) ? maxSeg[0] : (segLenMax[0] || 0))
          );
          const maxSlide0 = role === 'P' ? Infinity : maxSeg[0];
          const proj0 = clamp(new Vec3().subVectors(st0.pos[1], st0.pos[0]).dot(refDir0), minSlide0, maxSlide0);
          if (role === 'P' && proj0 > 1e-4) {
            const prevMax0 = Number.isFinite(Number(c.maxDist)) && c.useMaxDist ? Number(c.maxDist) : 0;
            if (proj0 > prevMax0) {
              c.maxDist = Number(proj0.toFixed(4));
              c.useMaxDist = true;
              maxSeg[0] = proj0;
            }
            _wpPrevDistMap.set(c, Math.max(_wpPrevDistMap.get(c) || 0, proj0));
          }
          const finalPos0 = st0.pos[0].clone().addScaledVector(refDir0, proj0);
          const effectiveDelta0 = new Vec3().subVectors(finalPos0, basePos);
          setNodeWorldPos(wpNode, finalPos0);
          changed = true;
          const movedSet = new Set([wpNode]);
          shiftLinkedTargets(getAliveLinked(0), effectiveDelta0, wpNode, movedSet);
          shiftDownstreamFrom(1, effectiveDelta0, movedSet);
        } else {
          const d0 = st0.dist[0];
          if (d0 > 1e-4) {
            const prevMax = Number.isFinite(Number(c.maxDist)) && c.useMaxDist ? Number(c.maxDist) : 0;
            if (d0 > prevMax) {
              c.maxDist = Number(d0.toFixed(4));
              c.useMaxDist = true;
              maxSeg[0] = d0;
            }
            _wpPrevDistMap.set(c, Math.max(_wpPrevDistMap.get(c) || 0, d0));
          }
          const movedSet = new Set([wpNode]);
          shiftLinkedTargets(getAliveLinked(0), wpMoved, wpNode, movedSet);
          if (c.moveMode === 'stretch') {
            const upper0 = getSeparatorUpperIntermediates(wpNode, c, scene, allEntries);
            if (upper0.length > 0) shiftLinkedTargets(upper0, wpMoved, wpNode, movedSet);
            shiftDownstreamFrom(1, wpMoved, movedSet);
          }
        }
      } else {
        const parentIdx = selWpIdx - 1;
        const parentNode = chain[parentIdx].node;
        const parentC = chain[parentIdx].c;
        const parentRole = normalizeWaypointRole(parentC.rigRole);
        const parentPos = st0.pos[parentIdx + 1];
        const parentUnlocked = Boolean(_wpExtendedMap.get(parentC) || _wpBendLatchMap.get(parentC));
        const clearL = isTele ? Math.min(segLenMax[selWpIdx] || 0, Number.isFinite(maxSeg[selWpIdx]) ? maxSeg[selWpIdx] : (segLenMax[selWpIdx] || 0)) : 0;
        const res = solvePivotTarget(
          parentIdx,
          parentPos,
          st0.pos[selWpIdx + 1],
          st0.dir[parentIdx],
          minSeg[selWpIdx],
          role === 'P' ? Infinity : maxSeg[selWpIdx],
          clearL,
          parentUnlocked
        );
        const finalPos = res.targetPos;
        const oldVec = new Vec3().subVectors(basePos, parentPos);
        const newVec = new Vec3().subVectors(finalPos, parentPos);
        const oldLen = oldVec.length();
        const newLen = newVec.length();
        if (role === 'P' && newLen > 1e-4) {
          const prevMaxS = Number.isFinite(Number(c.maxDist)) && c.useMaxDist ? Number(c.maxDist) : 0;
          if (newLen > prevMaxS) {
            c.maxDist = Number(newLen.toFixed(4));
            c.useMaxDist = true;
            maxSeg[selWpIdx] = newLen;
          }
          _wpPrevDistMap.set(c, Math.max(_wpPrevDistMap.get(c) || 0, newLen));
        }

        if (parentUnlocked && oldLen > 1e-5 && newLen > 1e-5) {
          const oldDir = oldVec.clone().multiplyScalar(1 / oldLen);
          const newDir = newVec.clone().multiplyScalar(1 / newLen);
          const qParentDelta = quatFromUnitVectors(oldDir, newDir);
          if (Math.abs(qParentDelta.w) < 0.999999) {
            if (parentNode.quaternion) {
              const qPCur = getNodeWorldQuat(parentNode, new Quat());
              setNodeWorldQuat(parentNode, qParentDelta.clone().multiply(qPCur).normalize(), 1);
              if (parentRole === 'RINT') enforceWaypointAxisLock(parentNode, parentC);
            }
            // Rotar collar del padre + wp_s + todo lo de abajo usando parentNode como pivote exacto
            rotateDownstreamAroundPivot(parentIdx, parentPos, qParentDelta, parentNode);
            changed = true;
          }
          // Aplicar además cualquier deslizamiento axial residual (acercar/alejar wp_s a lo largo de newDir)
          const curWpAfterRot = getWorldPos(wpNode, new Vec3());
          const slideDelta = new Vec3().subVectors(finalPos, curWpAfterRot);
          if (slideDelta.lengthSq() > 1e-7) {
            setNodeWorldPos(wpNode, finalPos);
            const movedSet = new Set([wpNode]);
            shiftLinkedTargets(getAliveLinked(selWpIdx), slideDelta, wpNode, movedSet);
            shiftDownstreamFrom(selWpIdx + 1, slideDelta, movedSet);
            changed = true;
          }
          _wpBendLatchMap.set(parentC, !res.snappedStraight);
        } else {
          const effectiveDelta = new Vec3().subVectors(finalPos, basePos);
          setNodeWorldPos(wpNode, finalPos);
          changed = true;
          const movedSet = new Set([wpNode]);
          shiftLinkedTargets(getAliveLinked(selWpIdx), effectiveDelta, wpNode, movedSet);
          shiftDownstreamFrom(selWpIdx + 1, effectiveDelta, movedSet);
          if (parentUnlocked) _wpBendLatchMap.set(parentC, !res.snappedStraight);
        }
      }
    }

    // Verificar si wp_sel puede rotar manualmente (todos los tramos previos al máx + su tramo superior salido)
    const stAfterMove = readState();
    let upOk = true;
    for (let u = 0; u <= selWpIdx; u++) {
      const cu = chain[u].c;
      const wasU = Boolean(_wpExtendedMap.get(cu) || _wpBendLatchMap.get(cu));
      const { isAtMax: uMax } = computeWaypointAtMaxState(cu, stAfterMove.dist[u], minSeg[u], maxSeg[u], _wpPrevDistMap.get(cu) || stAfterMove.dist[u], wasU);
      if (!uMax) { upOk = false; break; }
    }
    const nextSegClear = !isTele || segLenMax[selWpIdx + 1] <= 0
      || stAfterMove.dist[selWpIdx + 1] >= Math.min(segLenMax[selWpIdx + 1], Number.isFinite(maxSeg[selWpIdx + 1]) ? maxSeg[selWpIdx + 1] : segLenMax[selWpIdx + 1]) - (Boolean(_wpExtendedMap.get(c)) ? 0.06 : 0.03);
    const canRot = upOk && nextSegClear;

    if (!canRot && (role === 'RINT' || role === 'RINT2')) {
      _wpBendLatchMap.set(c, false);
      if (lockWaypointRotationToRest(wpNode, c)) changed = true;
    } else if (role === 'RINT' || role === 'RINT2') {
      if (role === 'RINT' && enforceWaypointAxisLock(wpNode, c)) changed = true;
      if (c.restQuat && wpNode.quaternion) {
        const restQ = new Quat(c.restQuat[0], c.restQuat[1], c.restQuat[2], c.restQuat[3]).normalize();
        const curQL = wpNode.quaternion.clone().normalize();
        const qDot = Math.abs(curQL.x * restQ.x + curQL.y * restQ.y + curQL.z * restQ.z + curQL.w * restQ.w);
        if (qDot >= QUAT_MAGNET_DOT && qDot < 0.999999) {
          wpNode.quaternion.copy(restQ);
          wpNode.updateMatrixWorld(true, true);
          _wpBendLatchMap.set(c, false);
          changed = true;
        }
      }
      const qCurW = getNodeWorldQuat(wpNode, new Quat());
      const qLastW = _wpLastQuatMap.get(c);
      if (qLastW) {
        const qDelta = qCurW.clone().multiply(qLastW.clone().invert()).normalize();
        if (Math.abs(qDelta.w) < 0.999999) {
          rotateDownstreamAroundPivot(selWpIdx, getWorldPos(wpNode, new Vec3()), qDelta, wpNode);
        }
      }
    }
  }
  // --- Caso C: El usuario mueve el extremo A ---
  else if (selA && selWpIdx < 0 && !selB) {
    const c0 = chain[0].c;
    const lastPrevPos = _wpPrevNodeLastPosMap.get(c0);
    const prevMoved = lastPrevPos ? new Vec3().subVectors(st0.pos[0], lastPrevPos) : new Vec3();
    if (c0.moveMode === 'stretch' && prevMoved.lengthSq() > 1e-7) {
      const movedSet = new Set([anchors[0]]);
      shiftDownstreamFrom(0, prevMoved, movedSet);
    } else {
      const refDirW = _wpLastDirMap.get(c0) || st0.dir[0];
      const signed = st0.vec[0].dot(refDirW);
      if (st0.dist[0] < 1e-4 || signed <= 1e-3) {
        setNodeWorldPos(anchors[0], st0.pos[1].clone().addScaledVector(refDirW, -minSeg[0]));
        changed = true;
      } else if (st0.dist[0] < minSeg[0] - 1e-4) {
        setNodeWorldPos(anchors[0], st0.pos[1].clone().addScaledVector(st0.dir[0], -minSeg[0]));
        changed = true;
      } else if (Number.isFinite(maxSeg[0]) && st0.dist[0] > maxSeg[0] + 1e-4) {
        setNodeWorldPos(anchors[0], st0.pos[1].clone().addScaledVector(st0.dir[0], -maxSeg[0]));
        changed = true;
      }
    }
  }

  // --- Paso final: actualizar estados de desbloqueo, alineación y cachés para TODOS los waypoints ---
  const stF = readState();
  let upstreamAllAtMax = true;
  for (let i = 0; i < K; i++) {
    const { node: wpN, c } = chain[i];
    const role = normalizeWaypointRole(c.rigRole);
    const wasLatched = Boolean(_wpBendLatchMap.get(c));
    const wasUnlocked = Boolean(_wpExtendedMap.get(c));
    const { isAtMax, targetMax } = computeWaypointAtMaxState(
      c, stF.dist[i], minSeg[i], maxSeg[i], _wpPrevDistMap.get(c) || stF.dist[i], wasLatched || wasUnlocked
    );
    const alignDot = stF.dir[i].dot(stF.dir[i + 1]);
    const isAligned = stF.dist[i + 1] <= 1e-5 || alignDot >= ALIGN_STRAIGHT_DOT;
    const isBent = !isAligned;
    const clearL = isTele ? Math.min(segLenMax[i + 1] || 0, Number.isFinite(maxSeg[i + 1]) ? maxSeg[i + 1] : (segLenMax[i + 1] || 0)) : 0;
    const marginNext = (wasLatched || wasUnlocked) ? 0.06 : 0.03;
    const projNext = stF.vec[i + 1].dot(stF.dir[i]);
    const useEuclid = (wasLatched || wasUnlocked) && isBent;
    const isNextCleared = clearL <= 0 || (useEuclid ? stF.dist[i + 1] : projNext) >= clearL - marginNext;

    let unlocked = upstreamAllAtMax && isAtMax && isNextCleared;
    if (role === 'RINT' || role === 'RINT2') {
      if (unlocked) {
        if (isBent) _wpBendLatchMap.set(c, true);
      } else if (wasLatched && isBent && upstreamAllAtMax && stF.dist[i] >= targetMax - 0.06 && (clearL <= 0 || stF.dist[i + 1] >= clearL - 0.06)) {
        unlocked = true;
      } else {
        _wpBendLatchMap.set(c, false);
        unlocked = false;
      }
      if (!unlocked && selWpIdx !== i) {
        if (lockWaypointRotationToRest(wpN, c)) changed = true;
      } else if (unlocked && role === 'RINT' && selWpIdx !== i) {
        if (enforceWaypointAxisLock(wpN, c)) changed = true;
      }
    } else {
      _wpBendLatchMap.set(c, false);
    }

    upstreamAllAtMax = upstreamAllAtMax && isAtMax;
    _wpExtendedMap.set(c, unlocked);
    c._isExtended = unlocked;
    c._isAligned = isAligned;

    _wpLastPosMap.set(c, stF.pos[i + 1].clone());
    _wpLastQuatMap.set(c, getNodeWorldQuat(wpN, new Quat()));
    _wpPrevNodeLastPosMap.set(c, stF.pos[i].clone());
    if (stF.dist[i] > 0.04) _wpLastDirMap.set(c, stF.dir[i].clone());
    if (stF.dist[i + 1] > 0.04) _wpNextDirMap.set(c, stF.dir[i + 1].clone());
  }

  _chainLastEndBMap.set(chain[0].c, stF.pos[K + 1].clone());
  _chainLastPoseMap.set(chain[0].c, {
    basePos: stF.pos[0].clone(),
    baseQuat: getNodeWorldQuat(anchors[0], new Quat()),
    wpPos: stF.pos.slice(1, K + 1).map((p) => p.clone()),
    wpQuat: chain.map((it) => getNodeWorldQuat(it.node, new Quat())),
  });
  if (!(selB && selWpIdx < 0 && !selA) || options.gizmoDragging === false) {
    _chainLastTargetBMap.set(chain[0].c, stF.pos[K + 1].clone());
  }
  return changed;
}

function applySingleConstraint(node, c, scene, options = {}) {
  if (!c || c.enabled === false) return false;
  const influence = clamp(Number.isFinite(Number(c.influence)) ? Number(c.influence) : 1, 0, 1);
  if (influence <= 1e-4) return false;

  if (c.type === 'hinge') {
    return enforceHingeAxisLock(node, c);
  }
  if (c.type === 'ball') {
    // R2 es rótula libre: permite rotar en todos los ejes.
    return false;
  }

  if (c.type === 'aim') {
    const target = c.target;
    if (!target || target === node || !isNodeAliveInScene(target, scene)) return false;
    getWorldPos(node, _posA);
    getWorldPos(target, _posB);
    _dir.subVectors(_posB, _posA);
    if (_dir.lengthSq() < 1e-8) return false;
    const upHintW = getPistonUpHint(node, target, c.upAxis || '+z');
    const q = buildAimWorldQuat(_dir, c.axis || '+y', c.upAxis || '+z', _qTarget, upHintW);
    if (!q) return false;
    setNodeWorldQuat(node, q, influence);
    return true;
  }

  if (c.type === 'piston') {
    if (c.rideWithSeparator) return false;
    const isBelowSep = Boolean(
      c.stayPutBelowSeparator
      || (c.rigRole === 'segment_intermediate' && isSeparatorPNode(c.anchorB) && !isSeparatorPNode(c.target))
    );
    const a = c.target;
    const b = c.anchorB;
    if (!a || !b || a === node || b === node || a === b) return false;
    if (!isNodeAliveInScene(a, scene) || !isNodeAliveInScene(b, scene)) return false;

    const minD = c.useMinDist ? Math.max(0.04, Number(c.minDist) || 0.04) : 0.08;
    const maxD = c.useMaxDist ? Math.max(minD, Number(c.maxDist) || 9999) : Infinity;

    ensureRestSlideDirs(c, a, b);
    const { fixed, mover, moverIsA } = resolveAnchorAndMover(a, b, c, options);
    const restDirOnFixed = moverIsA ? c._restDirLocalOnB : c._restDirLocalOnA;

    // 1) Respetar EXCLUSIVAMENTE la regla del pivote opuesto (fixed):
    //    R2 => libre 3D, R => plano de fixed, Nada => línea recta del eje del pistón
    if (c.enforceStroke || findActiveHingeOnNode(a) || findActiveHingeOnNode(b)) {
      enforceAnchorMotionPlane(fixed, mover, scene, c.axis || '+y', restDirOnFixed, getPrevOffset(c, fixed, moverIsA));
    }

    // 2) Frenar distancia en [minDist, maxDist] y evitar SIEMPRE que se voltee o traspase al otro lado
    if (c.enforceStroke) {
      enforceStrokeLimit(fixed, mover, minD, maxD, scene, influence, {
        constraint: c,
        moverIsA,
        restDirLocalOnFixed: restDirOnFixed,
        slideAxisId: c.axis || '+y',
      });
    }

    getWorldPos(a, _posA);
    getWorldPos(b, _posB);
    _dir.subVectors(_posB, _posA);
    const rawDist = _dir.length();
    if (rawDist < 1e-6) return false;
    _dir.multiplyScalar(1 / rawDist);

    // Debajo de un Punto separador (P): si P se separa por encima de su distancia de reposo,
    // los intermedios inferiores se quedan quietos en su tope normal; si B/P bajan por debajo
    // de esa distancia, actúan como pistón normal y bajan/suben juntos hasta el fondo.
    let segRawDist = rawDist;
    if (isBelowSep) {
      let restDist = Number.isFinite(Number(c.restSegDist)) && Number(c.restSegDist) > 0
        ? Number(c.restSegDist)
        : _sepLowerRestDistMap.get(c);
      if (!(restDist > 0)) {
        restDist = rawDist;
        _sepLowerRestDistMap.set(c, restDist);
      }
      segRawDist = Math.min(rawDist, Math.max(minD, restDist));
    }
    const clampedDist = clamp(segRawDist, minD, maxD);

    // Si el usuario creó una jerarquía donde esta etapa es PADRE de A o B,
    // preservamos la posición/rotación mundial de A/B para que la jerarquía nunca se rompa.
    const keepA = isSameOrDescendant(a, node) && node !== a;
    const keepB = isSameOrDescendant(b, node) && node !== b;
    const savedAPos = keepA ? getWorldPos(a, new Vec3()) : null;
    const savedAQuat = keepA ? getNodeWorldQuat(a, new Quat()) : null;
    const savedBPos = keepB ? getWorldPos(b, new Vec3()) : null;
    const savedBQuat = keepB ? getNodeWorldQuat(b, new Quat()) : null;

    if (c.followPosition !== false || isBelowSep) {
      const t = clamp(Number.isFinite(Number(c.slide)) ? Number(c.slide) : 0, 0, 1);
      let d = clampedDist * t;
      if (c.clampToSegment) {
        const len = getStageForwardTipOffset(node, c.axis || '+y') + (() => {
          const bb = node?.geometry?.boundingBox;
          if (!bb?.min || !bb?.max) return 0;
          const ax = c.axis || '+y';
          const sx = Math.abs(node.scale?.x || 1);
          const sy = Math.abs(node.scale?.y || 1);
          const sz = Math.abs(node.scale?.z || 1);
          if (ax === '+y') return Math.max(0, -bb.min.y * sy);
          if (ax === '-y') return Math.max(0, bb.max.y * sy);
          if (ax === '+x') return Math.max(0, -bb.min.x * sx);
          if (ax === '-x') return Math.max(0, bb.max.x * sx);
          if (ax === '+z') return Math.max(0, -bb.min.z * sz);
          if (ax === '-z') return Math.max(0, bb.max.z * sz);
          return 0;
        })();
        const totalLen = Math.max(0.05, len);
        const bb = node?.geometry?.boundingBox;
        const ax = c.axis || '+y';
        const isCentered = Boolean(bb?.min && bb?.max && (
          ax === '+y' || ax === '-y' ? bb.min.y < -totalLen * 0.2
          : ax === '+x' || ax === '-x' ? bb.min.x < -totalLen * 0.2
          : bb.min.z < -totalLen * 0.2
        ));
        const half = totalLen * 0.5;
        if (c.clampToTip) {
          // Segmento superior (wp -> B): al encoger, las puntas quedan al ras de B y se meten hacia atrás dentro del cilindro base
          if (c.flip) {
            d = segRawDist >= totalLen ? clamp(d, totalLen, segRawDist) : segRawDist;
          } else if (isCentered) {
            d = segRawDist >= totalLen ? clamp(d, half, segRawDist - half) : segRawDist - half;
          } else {
            d = segRawDist >= totalLen ? clamp(d, 0, segRawDist - totalLen) : segRawDist - totalLen;
          }
        } else {
          // Segmento base (A -> wp): nunca se hunde por debajo de A (no traspasa el piso)
          if (c.flip) {
            d = segRawDist >= totalLen ? clamp(d, totalLen, segRawDist) : totalLen;
          } else if (isCentered) {
            d = segRawDist >= totalLen ? clamp(d, half, segRawDist - half) : half;
          } else {
            d = segRawDist >= totalLen ? clamp(d, 0, segRawDist - totalLen) : 0;
          }
        }
      }
      const targetPos = _curPos.copy(_posA).addScaledVector(_dir, d);
      if (influence < 0.999) {
        const curW = getWorldPos(node, _scale);
        targetPos.lerpVectors(curW, targetPos, influence);
      }
      setNodeWorldPos(node, targetPos);
    }

    const aimVec = c.flip ? _scale.copy(_dir).multiplyScalar(-1) : _dir;
    const upHintW = getPistonUpHint(fixed, mover, c.upAxis || '+z');
    const q = buildAimWorldQuat(aimVec, c.axis || '+y', c.upAxis || '+z', _qTarget, upHintW);
    if (q) {
      setNodeWorldQuat(node, q, influence);
    }

    if (keepA && savedAPos && savedAQuat) {
      setNodeWorldPos(a, savedAPos);
      setNodeWorldQuat(a, savedAQuat, 1);
    }
    if (keepB && savedBPos && savedBQuat) {
      setNodeWorldPos(b, savedBPos);
      setNodeWorldQuat(b, savedBQuat, 1);
    }

    return true;
  }

  if (c.type === 'limitDist') {
    const target = c.target;
    if (!target || target === node || !isNodeAliveInScene(target, scene)) return false;
    const minD = c.useMinDist ? Math.max(0.04, Number(c.minDist) || 0.04) : 0.08;
    const maxD = c.useMaxDist ? Math.max(minD, Number(c.maxDist) || 9999) : Infinity;

    ensureRestSlideDirs(c, target, node);
    const { fixed, mover, moverIsA } = resolveAnchorAndMover(target, node, c, options);
    const restDirOnFixed = moverIsA ? c._restDirLocalOnB : c._restDirLocalOnA;
    const movedPlane = enforceAnchorMotionPlane(fixed, mover, scene, c.axis || '+y', restDirOnFixed, getPrevOffset(c, fixed, moverIsA));
    const clamped = enforceStrokeLimit(fixed, mover, minD, maxD, scene, influence, {
      constraint: c,
      moverIsA,
      restDirLocalOnFixed: restDirOnFixed,
      slideAxisId: c.axis || '+y',
    });
    return clamped || movedPlane;
  }

  return false;
}

const _crankContAngleMap = new WeakMap(); // crank -> continuous unwrapped angle (rad)
const _crankLastRawMap = new WeakMap();   // crank -> last raw quat angle (rad)
const _crankSpinSignMap = new WeakMap();  // crank -> +1 | -1 continuous direction through TDC/BDC
const _crankDrivenPosMap = new WeakMap(); // node -> last solved local Y (piston/rod)
const _crankGearAngleMap = new WeakMap(); // node -> last solved local angle (gear)

function _unwrapAngleDelta(prev, cur) {
  let d = cur - prev;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function _getNodeAngleAroundAxis(node, axisArr) {
  if (!node?.quaternion) return 0;
  const ax = normalizeArr3(axisArr, [1, 0, 0]);
  const q = node.quaternion;
  const qLen = Math.hypot(q.x, q.y, q.z, q.w) || 1;
  const qx = q.x / qLen, qy = q.y / qLen, qz = q.z / qLen, qw = q.w / qLen;
  const dot = qx * ax[0] + qy * ax[1] + qz * ax[2];
  return 2 * Math.atan2(dot, qw);
}

function _setNodeAngleAroundAxis(node, axisArr, angle) {
  const ax = normalizeArr3(axisArr, [1, 0, 0]);
  const half = angle * 0.5;
  const s = Math.sin(half);
  node.quaternion.set(ax[0] * s, ax[1] * s, ax[2] * s, Math.cos(half));
  node.updateMatrixWorld(true, true);
}

function _getCrankContinuousAngle(crank) {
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

function _setCrankContinuousAngle(crank, contAngle) {
  const prev = _crankContAngleMap.get(crank);
  if (prev !== undefined) {
    const d = contAngle - prev;
    if (Math.abs(d) > 1e-6) _crankSpinSignMap.set(crank, d >= 0 ? 1 : -1);
  }
  _crankContAngleMap.set(crank, contAngle);
  _setNodeAngleAroundAxis(crank, [1, 0, 0], contAngle);
  _crankLastRawMap.set(crank, _getNodeAngleAroundAxis(crank, [1, 0, 0]));
}

function _solveCrankAngleFromPistonDy(dy, r, len, curAngle, phase, spinSign) {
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

function _solveCrankAngleFromRodDy(dy, r, len, curAngle, phase, spinSign) {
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
export function solveCranks(root, options = {}) {
  if (!root || typeof root.traverse !== 'function') return 0;
  const items = [];
  root.traverse((node) => {
    for (const c of getNodeConstraints(node)) {
      if (!c || c.type !== 'crank' || c.enabled === false) continue;
      const crank = c.target;
      if (!crank || crank.parent !== node.parent) continue;
      items.push({ node, c, crank });
    }
  });
  if (!items.length) return 0;

  let moved = 0;
  const selected = options?.selected || null;
  const selList = Array.isArray(options?.selectedList) && options.selectedList.length
    ? options.selectedList
    : (selected ? [selected] : []);
  const selSet = new Set(selList.filter(Boolean));

  // Actualizar ángulos continuos iniciales de cada cigüeñal
  const cranks = new Set();
  for (let i = 0; i < items.length; i++) cranks.add(items[i].crank);
  for (const crank of cranks) _getCrankContinuousAngle(crank);

  // Paso inverso: si el usuario arrastró un pistón, biela o engranaje (y NO el cigüeñal),
  // resolver el ángulo del cigüeñal a partir de esa pieza para mover TODO el motor.
  const reversedCranks = new Set();
  if (selSet.size > 0) {
    for (let i = 0; i < items.length; i++) {
      const { node, c, crank } = items[i];
      if (!selSet.has(node) || selSet.has(crank) || reversedCranks.has(crank)) continue;
      const role = c.rigRole || 'piston';
      const curAngle = _crankContAngleMap.get(crank) || 0;
      const spinSign = _crankSpinSignMap.get(crank) || 1;
      if (role === 'piston' && c.crankRadius > 0 && c.rodLength > c.crankRadius) {
        const lastY = _crankDrivenPosMap.get(node);
        if (lastY !== undefined && Math.abs(node.position.y - lastY) > 1e-4) {
          const dy = node.position.y - crank.position.y;
          const nextA = _solveCrankAngleFromPistonDy(dy, c.crankRadius, c.rodLength, curAngle, c.phase || 0, spinSign);
          if (Math.abs(nextA - curAngle) > 1e-5) {
            _setCrankContinuousAngle(crank, nextA);
            reversedCranks.add(crank);
            moved++;
          }
        }
      } else if (role === 'rod' && c.crankRadius > 0 && c.rodLength > c.crankRadius) {
        const lastY = _crankDrivenPosMap.get(node);
        if (lastY !== undefined && Math.abs(node.position.y - lastY) > 1e-4) {
          const dy = node.position.y - crank.position.y;
          const nextA = _solveCrankAngleFromRodDy(dy, c.crankRadius, c.rodLength, curAngle, c.phase || 0, spinSign);
          if (Math.abs(nextA - curAngle) > 1e-5) {
            _setCrankContinuousAngle(crank, nextA);
            reversedCranks.add(crank);
            moved++;
          }
        }
      } else if (role === 'gear') {
        const ratio = Number.isFinite(Number(c.gearRatio)) && Number(c.gearRatio) !== 0 ? Number(c.gearRatio) : 1;
        const axis = normalizeArr3(c.axisDir, [1, 0, 0]);
        const curGearA = _getNodeAngleAroundAxis(node, axis);
        const lastGearA = _crankGearAngleMap.get(node);
        if (lastGearA !== undefined) {
          const dGear = _unwrapAngleDelta(lastGearA, curGearA);
          if (Math.abs(dGear) > 1e-4) {
            _setCrankContinuousAngle(crank, curAngle + dGear / ratio);
            reversedCranks.add(crank);
            moved++;
          }
        }
      }
    }
  }

  // Paso directo: actualizar todas las piezas acopladas a cada cigüeñal
  for (let i = 0; i < items.length; i++) {
    const { node, c, crank } = items[i];
    const role = c.rigRole || 'piston';
    const contAngle = _crankContAngleMap.get(crank) || 0;
    const ratio = Number.isFinite(Number(c.gearRatio)) && Number(c.gearRatio) !== 0 ? Number(c.gearRatio) : 1;

    if (role === 'gear') {
      const axis = normalizeArr3(c.axisDir, [1, 0, 0]);
      const targetA = contAngle * ratio + (c.phase || 0);
      const prevA = _getNodeAngleAroundAxis(node, axis);
      if (Math.abs(_unwrapAngleDelta(prevA, targetA)) >= 1e-5) {
        _setNodeAngleAroundAxis(node, axis, targetA);
        moved++;
      }
      _crankGearAngleMap.set(node, _getNodeAngleAroundAxis(node, axis));
      continue;
    }

    if (role === 'valve' || role === 'spring') {
      const liftMax = Math.max(0, Number(c.crankRadius) || 0.08);
      const springLen = Math.max(0.05, Number(c.rodLength) || 0.2);
      const camA = contAngle * ratio + (c.phase || 0);
      const w = Math.cos(camA);
      // Leva empuja hacia abajo (-Y) solo en la ventana activa (~135°)
      const lift = w > 0.35 ? liftMax * Math.pow((w - 0.35) / 0.65, 1.5) : 0;
      const x = crank.position.x + (c.localOffset?.[0] || 0);
      const restY = crank.position.y + (c.localOffset?.[1] || 0);
      const z = crank.position.z + (c.localOffset?.[2] || 0);
      if (role === 'valve') {
        const y = restY - lift;
        if (Math.abs(node.position.x - x) + Math.abs(node.position.y - y) + Math.abs(node.position.z - z) >= 1e-5) {
          node.position.set(x, y, z);
          node.updateMatrixWorld(true, true);
          moved++;
        }
      } else {
        const sy = Math.max(0.35, 1 - lift / springLen);
        const y = restY - lift * 0.5;
        const posDiff = Math.abs(node.position.x - x) + Math.abs(node.position.y - y) + Math.abs(node.position.z - z);
        const scaleDiff = Math.abs((node.scale?.y ?? 1) - sy);
        if (posDiff >= 1e-5 || scaleDiff >= 1e-4) {
          node.position.set(x, y, z);
          if (node.scale) node.scale.y = sy;
          node.updateMatrixWorld(true, true);
          moved++;
        }
      }
      continue;
    }

    const r = c.crankRadius;
    const len = c.rodLength;
    if (!(r > 0) || !(len > r)) continue;
    const angle = contAngle + (c.phase || 0);
    const z = r * Math.sin(angle);
    const rise = Math.sqrt(len * len - z * z);
    const x = crank.position.x + c.localOffset[0];
    const isRod = role === 'rod';
    const y = crank.position.y + r * Math.cos(angle) + (isRod ? rise / 2 : rise);
    const nz = crank.position.z + (isRod ? z / 2 : 0);
    const tilt = isRod ? Math.atan2(-z, rise) : null;
    const same =
      Math.abs(node.position.x - x) + Math.abs(node.position.y - y) + Math.abs(node.position.z - nz) < 1e-5 &&
      (tilt === null || Math.abs(node.quaternion.x - Math.sin(tilt / 2)) < 1e-5);
    if (!same) {
      node.position.set(x, y, nz);
      if (tilt !== null) node.rotation.set(tilt, 0, 0);
      node.updateMatrixWorld(true, true);
      moved++;
    }
    _crankDrivenPosMap.set(node, y);
  }

  return moved;
}

const _scLastPistonPosMap = new WeakMap();
const _scSpinSignMap = new WeakMap();
const _scLastPinDirMap = new WeakMap();

function _findCrankAncestor(anchor, scene) {
  let cur = anchor?.parent || null;
  while (cur && cur !== scene && !cur.isFolder) {
    const hinge = findActiveHingeOnNode(cur);
    if (hinge) return { node: cur, hinge };
    cur = cur.parent;
  }
  return null;
}

/**
 * Resuelve de forma puramente geométrica mecanismos reales biela-manivela creados con hidráulicos:
 * - Biela: restricción hidráulica `piston` rígida (`minDist ≈ maxDist`) con anclaje A montado en un eje con R
 *   y anclaje B en un pistón deslizable.
 * - Guía lineal: restricción `limitDist` o `piston` sin R/R2 entre la base fija y el pistón.
 * Funciona bidireccionalmente: girar el cigüeñal mueve pistones y bielas; arrastrar un pistón gira el cigüeñal y todo el conjunto.
 */
function solveHydraulicSliderCranks(entries, scene, options = {}) {
  if (!Array.isArray(entries) || !entries.length) return false;
  // 1) Indexar guías lineales (Nada + Nada) por su nodo móvil (pistón)
  const slidersByNode = new Map();
  for (let i = 0; i < entries.length; i++) {
    const { node, list } = entries[i];
    for (let j = 0; j < list.length; j++) {
      const c = list[j];
      if (!c || c.enabled === false) continue;
      if (c.type !== 'limitDist' && !(c.type === 'piston' && c.enforceStroke)) continue;
      const base = c.target;
      const mover = c.type === 'piston' ? c.anchorB : node;
      if (!base || !mover || base === mover || !isNodeAliveInScene(base, scene) || !isNodeAliveInScene(mover, scene)) continue;
      if (findActiveHingeOnNode(base) || findActiveBallOnNode(base)) continue;
      if (findActiveHingeOnNode(mover) || findActiveBallOnNode(mover)) continue;
      const minD = c.useMinDist ? Number(c.minDist) : 0;
      const maxD = c.useMaxDist ? Number(c.maxDist) : 9999;
      if (maxD - minD <= 0.06) continue; // Es una biela rígida, no una guía deslizante
      ensureRestSlideDirs(c, base, mover);
      slidersByNode.set(mover, { c, base, mover });
    }
  }
  if (slidersByNode.size === 0) return false;

  // 2) Detectar bielas rígidas hidráulicas conectadas a un eje R y a una guía lineal
  const links = [];
  const seenPairs = new Set();
  for (let i = 0; i < entries.length; i++) {
    const { list } = entries[i];
    for (let j = 0; j < list.length; j++) {
      const c = list[j];
      if (!c || c.enabled === false || c.type !== 'piston' || !c.enforceStroke) continue;
      if (c.rigRole === 'segment_intermediate') continue;
      if (!c.useMinDist || !c.useMaxDist) continue;
      const minD = Number(c.minDist);
      const maxD = Number(c.maxDist);
      if (!(minD > 0.05) || !(maxD >= minD) || (maxD - minD) > 0.06) continue;
      const A = c.target;
      const B = c.anchorB;
      if (!A || !B || A === B || !isNodeAliveInScene(A, scene) || !isNodeAliveInScene(B, scene)) continue;
      const key = `${c.rigId || ''}`;
      if (key && seenPairs.has(key)) continue;
      const crankInfo = _findCrankAncestor(A, scene);
      if (!crankInfo) continue;
      const slider = slidersByNode.get(B) || (B.parent ? slidersByNode.get(B.parent) : null);
      if (!slider || isSameOrDescendant(slider.base, crankInfo.node)) continue;
      if (key) seenPairs.add(key);

      const dirLocal = slider.c._restDirLocalOnA || axisToArr(slider.c.axis || '+y');
      const sliderDirW = transformWorldDir(slider.base, new Vec3(...dirLocal), new Vec3());
      if (sliderDirW.lengthSq() < 1e-8) sliderDirW.set(0, 1, 0);
      sliderDirW.normalize();

      links.push({
        rodC: c,
        A,
        B,
        rodLen: (minD + maxD) * 0.5,
        crank: crankInfo.node,
        hinge: crankInfo.hinge,
        slider,
        sliderDirW,
      });
    }
  }
  if (!links.length) return false;

  let changed = false;
  const selRaw = Array.isArray(options?.selectedList) && options.selectedList.length
    ? options.selectedList
    : (options?.selected ? [options.selected] : []);
  const selSet = new Set(selRaw.filter(Boolean));

  // Rastrear sentido de giro de cada cigüeñal para pasar suavemente por PMS/PMI
  const cranksSet = new Set(links.map((lk) => lk.crank));
  for (const lk of links) {
    const cPos = getWorldPos(lk.crank, new Vec3());
    const aPos = getWorldPos(lk.A, new Vec3());
    const axisW = transformWorldDir(lk.crank, new Vec3(...normalizeArr3(lk.hinge.axisDir, [1, 0, 0])), new Vec3()).normalize();
    const curDir = aPos.sub(cPos).addScaledVector(axisW, -aPos.dot(axisW));
    if (curDir.lengthSq() > 1e-8) {
      curDir.normalize();
      const prevDir = _scLastPinDirMap.get(lk.A);
      if (prevDir) {
        const sinD = new Vec3().crossVectors(prevDir, curDir).dot(axisW);
        if (Math.abs(sinD) > 1e-4) _scSpinSignMap.set(lk.crank, sinD >= 0 ? 1 : -1);
      }
      _scLastPinDirMap.set(lk.A, curDir);
    }
  }

  // 3) Paso inverso: si el usuario movió un pistón (y NO el cigüeñal), girar el cigüeñal con intersección círculo-esfera
  const reversedCranks = new Set();
  if (selSet.size > 0) {
    for (const lk of links) {
      if (reversedCranks.has(lk.crank) || selSet.has(lk.crank)) continue;
      const isPistonSel = selSet.has(lk.slider.mover) || selSet.has(lk.B);
      if (!isPistonSel) continue;
      const curMoverPos = getWorldPos(lk.slider.mover, new Vec3());
      const lastMoverPos = _scLastPistonPosMap.get(lk.slider.mover);
      if (!lastMoverPos || curMoverPos.distanceToSquared(lastMoverPos) < 1e-8) continue;

      const crankPosW = getWorldPos(lk.crank, new Vec3());
      const aPosW = getWorldPos(lk.A, new Vec3());
      const bPosW = getWorldPos(lk.B, new Vec3());
      const pinOffW = bPosW.clone().sub(curMoverPos);
      const basePosW = getWorldPos(lk.slider.base, new Vec3());
      const axisW = transformWorldDir(lk.crank, new Vec3(...normalizeArr3(lk.hinge.axisDir, [1, 0, 0])), new Vec3()).normalize();

      const aVec = aPosW.clone().sub(crankPosW);
      const aProj = aVec.clone().addScaledVector(axisW, -aVec.dot(axisW));
      const r = aProj.length();
      if (r < 1e-4) continue;
      const aUnit = aProj.clone().multiplyScalar(1 / r);

      // Proyectar el movimiento pedido del pistón a lo largo de su guía lineal
      const rawT = curMoverPos.clone().sub(basePosW).dot(lk.sliderDirW);
      const L = lk.rodLen;
      // Rango alcanzable aproximado sobre la línea de guía para el brazo r y biela L
      const lineStartW = basePosW.clone().add(pinOffW);
      const oc = lineStartW.clone().sub(crankPosW);
      const ocPerp = oc.clone().addScaledVector(axisW, -oc.dot(axisW));
      const dirPerp = lk.sliderDirW.clone().addScaledVector(axisW, -lk.sliderDirW.dot(axisW));
      const dpLen = dirPerp.length();
      if (dpLen < 1e-4) continue;
      const uLine = dirPerp.clone().multiplyScalar(1 / dpLen);
      const axialOff = lineStartW.clone().sub(aPosW).dot(axisW);
      const effLenSq = L * L - axialOff * axialOff;
      if (effLenSq <= 1e-6) continue;
      const effLen = Math.sqrt(effLenSq);

      // Encontrar rango válido de t donde |ocPerp + t * dirPerp| esté en [|effLen - r|, effLen + r]
      const closestS = -ocPerp.dot(uLine);
      const closestVec = ocPerp.clone().addScaledVector(uLine, closestS);
      const lateralSq = closestVec.lengthSq();
      const maxD = effLen + r;
      const maxT = maxD * maxD > lateralSq ? (closestS + Math.sqrt(maxD * maxD - lateralSq)) / dpLen : closestS / dpLen;
      const minD = Math.abs(effLen - r);
      const minT = minD * minD > lateralSq ? (closestS + Math.sqrt(minD * minD - lateralSq)) / dpLen : closestS / dpLen;
      const clampedT = clamp(rawT, Math.min(minT, maxT), Math.max(minT, maxT));
      const clampedPinW = lineStartW.clone().addScaledVector(lk.sliderDirW, clampedT);
      const bVec = clampedPinW.sub(crankPosW);
      const bProj = bVec.addScaledVector(axisW, -bVec.dot(axisW));
      const d = bProj.length();
      if (d < 1e-4) continue;
      const bUnit = bProj.multiplyScalar(1 / d);

      // Ley de cosenos: ángulo entre brazo r y vector hacia el bulón
      const cosPhi = clamp((d * d + r * r - effLenSq) / (2 * r * d), -1, 1);
      const phi = Math.acos(cosPhi);
      const curSin = new Vec3().crossVectors(bUnit, aUnit).dot(axisW);
      const curCos = clamp(bUnit.dot(aUnit), -1, 1);
      const curAngFromB = Math.atan2(curSin, curCos);
      const spinSign = _scSpinSignMap.get(lk.crank) || 1;
      const dPos = Math.abs(_unwrapAngleDelta(curAngFromB, phi));
      const dNeg = Math.abs(_unwrapAngleDelta(curAngFromB, -phi));
      const targetAngFromB = Math.abs(dPos - dNeg) < 0.04 ? (spinSign >= 0 ? phi : -phi) : (dPos < dNeg ? phi : -phi);
      const deltaAng = _unwrapAngleDelta(curAngFromB, targetAngFromB);

      if (Math.abs(deltaAng) > 1e-5) {
        const qStep = new Quat().setFromAxisAngle(axisW, deltaAng);
        const qCur = getNodeWorldQuat(lk.crank, new Quat());
        setNodeWorldQuat(lk.crank, qStep.multiply(qCur).normalize(), 1);
        scene.updateMatrixWorld(true, true);
        _scSpinSignMap.set(lk.crank, deltaAng >= 0 ? 1 : -1);
        reversedCranks.add(lk.crank);
        changed = true;
      }
    }
  }

  // 4) Paso directo: resolver cada pistón exactamente sobre su guía lineal (intersección recta-esfera)
  for (const lk of links) {
    const aPosW = getWorldPos(lk.A, new Vec3());
    const curMoverPos = getWorldPos(lk.slider.mover, new Vec3());
    const bPosW = getWorldPos(lk.B, new Vec3());
    const pinOffW = bPosW.clone().sub(curMoverPos);
    const basePosW = getWorldPos(lk.slider.base, new Vec3());
    const lineStartW = basePosW.clone().add(pinOffW);
    const oc = lineStartW.clone().sub(aPosW);
    const b = oc.dot(lk.sliderDirW);
    const cTerm = oc.lengthSq() - lk.rodLen * lk.rodLen;
    const disc = b * b - cTerm;
    const sqrtD = disc > 0 ? Math.sqrt(disc) : 0;
    const curT = curMoverPos.clone().sub(basePosW).dot(lk.sliderDirW);
    const t1 = -b + sqrtD;
    const t2 = -b - sqrtD;
    const t = curT >= 0 ? Math.max(t1, t2) : (Math.abs(t1 - curT) <= Math.abs(t2 - curT) ? t1 : t2);
    const targetMoverPos = basePosW.clone().addScaledVector(lk.sliderDirW, t);
    if (targetMoverPos.distanceToSquared(curMoverPos) > 1e-8) {
      setNodeWorldPos(lk.slider.mover, targetMoverPos);
      changed = true;
    }
    _scLastPistonPosMap.set(lk.slider.mover, targetMoverPos);
    // Sincronizar la dirección de referencia de la biela rígida tras el giro del cigüeñal
    // para que enforceStrokeLimit / enforceSharedStops no confundan un giro grande (>90°) con un volteo.
    scene.updateMatrixWorld(true, true);
    const curA = getWorldPos(lk.A, new Vec3());
    const curB = getWorldPos(lk.B, new Vec3());
    const ab = curB.sub(curA);
    if (ab.lengthSq() > 1e-8) {
      const qaInv = getNodeWorldQuat(lk.A, new Quat()).invert();
      const qbInv = getNodeWorldQuat(lk.B, new Quat()).invert();
      const relA = ab.clone().applyQuaternion(qaInv);
      const relB = ab.multiplyScalar(-1).applyQuaternion(qbInv);
      lk.rodC._lastRelA = [relA.x, relA.y, relA.z];
      lk.rodC._lastRelB = [relB.x, relB.y, relB.z];
    }
  }

  // Sincronizar _scLastPinDirMap con la orientación final de cada cigüeñal
  for (const crank of cranksSet) {
    if (!reversedCranks.has(crank)) continue;
    for (const lk of links) {
      if (lk.crank !== crank) continue;
      const cPos = getWorldPos(crank, new Vec3());
      const aPos = getWorldPos(lk.A, new Vec3());
      const axisW = transformWorldDir(crank, new Vec3(...normalizeArr3(lk.hinge.axisDir, [1, 0, 0])), new Vec3()).normalize();
      const d = aPos.sub(cPos).addScaledVector(axisW, -aPos.dot(axisW));
      if (d.lengthSq() > 1e-8) _scLastPinDirMap.set(lk.A, d.normalize());
    }
  }

  return changed;
}

function axisToArr(axisId = '+y') {
  switch (axisId) {
    case '-y': return [0, -1, 0];
    case '+x': return [1, 0, 0];
    case '-x': return [-1, 0, 0];
    case '+z': return [0, 0, 1];
    case '-z': return [0, 0, -1];
    case '+y':
    default: return [0, 1, 0];
  }
}

/**
 * Evalúa todas las restricciones mecánicas activas en la escena.
 * Orden estricto para estabilidad:
 * 0. Actualizar matrices del mundo (carpetas movidas/rotadas primero!).
 * 1. Bloqueos de rotación propios (articulaciones R = 1 eje, sin R/R2 = bloqueada, R2 = libre)
 *    tanto en el anclaje como en su bloque padre directo no-carpeta.
 * 2. Regla del pivote opuesto y topes reales de carrera ("hacer fuerza" sobre pivote R/R2 o bloque).
 * 3. Alineación rígida de cilindros y etapas telescópicas en el marco de su carpeta común.
 */
export function evaluateSceneConstraints(scene, options = {}) {
  if (!scene || typeof scene.traverse !== 'function') return 0;
  let updated = solveSceneConstraints(scene, options);
  const cranksMoved = solveCranks(scene, options);
  updated += cranksMoved;
  if (cranksMoved > 0 && options?.selected && !options.selected.userData?.constraints?.some((c) => c?.type === 'piston' || c?.type === 'limitDist')) {
    updated += solveSceneConstraints(scene, options);
  }
  if (enforceSharedStops(scene, options)) updated += 1 + solveSceneConstraints(scene, options);
  commitStrokeState(scene);
  return updated;
}

const _lastValidPose = new WeakMap();

function collectStrokes(scene) {
  const out = [];
  scene.traverse((node) => {
    for (const c of getNodeConstraints(node)) {
      if (!c || c.enabled === false) continue;
      const isPiston = c.type === 'piston';
      if (!isPiston && c.type !== 'limitDist') continue;
      const a = c.target;
      const b = isPiston ? c.anchorB : node;
      if (!a || !b || a === b || !isNodeAliveInScene(a, scene) || !isNodeAliveInScene(b, scene)) continue;
      out.push({ c, a, b });
    }
  });
  return out;
}

function strokeIsValid({ c, a, b }) {
  const pa = getWorldPos(a, new Vec3());
  const d = getWorldPos(b, new Vec3()).sub(pa);
  const len = d.length();
  if (c.useMinDist && len < (Number(c.minDist) || 0) - 0.003) return false;
  if (c.useMaxDist && len > (Number(c.maxDist) || 9999) + 0.003) return false;
  const prev = getPrevOffset(c, a, false);
  return !prev || prev.dot(d) > 0;
}

/**
 * Si el objeto seleccionado mueve varios pistones a la vez (o es el padre de un anclaje),
 * lo detiene justo en el tope, tanto al moverlo como al rotarlo.
 */
function enforceSharedStops(scene, options) {
  const list = Array.isArray(options.selectedList) && options.selectedList.length
    ? options.selectedList
    : options.selected ? [options.selected] : [];
  if (!list.length) return false;
  const ignoreRigId = options?.ignoreRigId || null;
  const strokes = collectStrokes(scene).filter((s) => s.c.enforceStroke && (!ignoreRigId || s.c.rigId !== ignoreRigId));
  if (!strokes.length) return false;
  let changed = false;

  for (const node of list) {
    if (!node?.quaternion) continue;
    const affected = strokes.filter((s) => isSameOrDescendant(s.a, node) !== isSameOrDescendant(s.b, node));
    if (!affected.length) continue;
    // Un solo anclaje de un solo pistón ya lo resuelve el tope normal (permite deslizar)
    if (affected.length === 1 && (affected[0].a === node || affected[0].b === node)) continue;
    if (affected.every(strokeIsValid)) continue;
    const last = _lastValidPose.get(node);
    if (!last || last.parent !== node.parent) continue;

    const toPos = node.position.clone();
    const toQuat = node.quaternion.clone();
    const apply = (t) => {
      node.position.copy(last.pos).lerp(toPos, t);
      node.quaternion.copy(last.quat).slerp(toQuat, t);
      node.updateMatrixWorld(true, true);
    };
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 20; i++) {
      const mid = (lo + hi) / 2;
      apply(mid);
      if (affected.every(strokeIsValid)) lo = mid;
      else hi = mid;
    }
    apply(lo);
    changed = true;
  }
  return changed;
}

/** Guarda la última pose válida y la separación de cada pistón. */
function commitStrokeState(scene) {
  const strokes = collectStrokes(scene);
  const ok = new Map();
  for (const s of strokes) {
    const valid = strokeIsValid(s);
    for (const end of [s.a, s.b]) {
      for (let n = end; n && n !== scene; n = n.parent) ok.set(n, valid && ok.get(n) !== false);
    }
  }
  for (const [n, valid] of ok) {
    if (valid && n.quaternion) {
      _lastValidPose.set(n, { pos: n.position.clone(), quat: n.quaternion.clone(), parent: n.parent });
    }
  }
  for (const s of strokes) saveLastEndpoints(s.c, s.a, s.b);
}

/** Rango real en el que las piezas de un pistón siguen encajadas (sin separarse ni sobresalir). */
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

function solveSceneConstraints(scene, options = {}) {
  let updated = 0;

  // Paso 0: asegurar matrices frescas desde la raíz antes de leer cualquier posición mundial
  if (typeof scene.updateMatrixWorld === 'function') {
    scene.updateMatrixWorld(true);
  }

  const entries = [];
  const anchorRestMap = new Map();
  const anchorPairs = [];
  const ignoreRigId = options?.ignoreRigId || null;
  scene.traverse((node) => {
    const rawList = node?.userData?.constraints;
    if (Array.isArray(rawList) && rawList.length > 0) {
      const list = ignoreRigId ? rawList.filter((c) => !c || c.rigId !== ignoreRigId) : rawList;
      if (!list.length) return;
      entries.push({ node, list });
      for (const c of list) {
        if (!c || c.enabled === false) continue;
        if (c.rigId && (c.type === 'piston' || c.type === 'limitDist')) {
          // Las etapas internas de una cadena multi-segmento con waypoints (P / RINT / RINT2)
          // NO deben bloquear la rotación ni pelear con A, P o B.
          if (c.rigRole === 'segment_intermediate') continue;
          const endA = c.target;
          const endB = c.type === 'piston' ? c.anchorB : node;
          const syncAnchorRest = (end) => {
            if (!end || !end.quaternion || end.isHydraulicWaypoint) return;
            end.userData = end.userData || {};
            const prevParent = _anchorRestParentMap.get(end);
            if (!end.userData._hydAnchorRest || (prevParent !== undefined && prevParent !== end.parent)) {
              end.userData._hydAnchorRest = [
                end.quaternion.x, end.quaternion.y, end.quaternion.z, end.quaternion.w,
              ];
            }
            _anchorRestParentMap.set(end, end.parent);
            anchorRestMap.set(end, end.userData._hydAnchorRest);
          };
          syncAnchorRest(endA);
          syncAnchorRest(endB);
          if (endA && endB && endA !== endB && !endA.isHydraulicWaypoint && !endB.isHydraulicWaypoint) {
            anchorPairs.push([endA, endB]);
          }
        }
      }
    }
  });
  if (entries.length === 0) return 0;

  // Paso 1: bloquear ejes de bisagras R, bloquear giro de anclajes sin R/R2 y reflejarlo en su cubo padre
  // (el bloqueo de rotación de RINT/RINT2 se evalúa en el Paso 1.5 según si está afuera o encogido)
  for (let i = 0; i < entries.length; i++) {
    const { node, list } = entries[i];
    for (let j = 0; j < list.length; j++) {
      const c = list[j];
      if (!c || c.enabled === false) continue;
      if (c.type === 'hinge') {
        if (enforceHingeAxisLock(node, c)) updated++;
      }
    }
  }
  for (const [anchorNode] of anchorRestMap.entries()) {
    if (enforceOptionalJointRotationLock(anchorNode, anchorRestMap)) updated++;
  }
  for (let i = 0; i < anchorPairs.length; i++) {
    const [a, b] = anchorPairs[i];
    if (enforceParentAnchorRotationRule(a, b, scene, anchorRestMap)) updated++;
    if (enforceParentAnchorRotationRule(b, a, scene, anchorRestMap)) updated++;
  }

  // Paso 1.5: resolver puntos intermedios separadores / articulaciones doblables (P, RINT, RINT2) en orden de cadena
  const waypointEntries = [];
  for (let i = 0; i < entries.length; i++) {
    const { node, list } = entries[i];
    for (let j = 0; j < list.length; j++) {
      const c = list[j];
      if (c && c.enabled !== false && c.type === 'waypoint') {
        waypointEntries.push({ node, c });
      }
    }
  }
  if (waypointEntries.length > 0) {
    // Agrupar por rigId para resolver cadenas con 2 o más waypoints (P / RINT / RINT2) como un solo pistón articulado
    const byRig = new Map();
    const standalone = [];
    for (let i = 0; i < waypointEntries.length; i++) {
      const item = waypointEntries[i];
      if (item.c.rigId) {
        const arr = byRig.get(item.c.rigId) || [];
        arr.push(item);
        byRig.set(item.c.rigId, arr);
      } else {
        standalone.push(item);
      }
    }
    for (const group of byRig.values()) {
      group.sort((a, b) => (a.c.stageIndex ?? 0) - (b.c.stageIndex ?? 0));
      if (group.length >= 2) {
        if (solveChainWithoutJumps(group, scene, options, entries)) updated++;
      } else if (solveWaypointConstraint(group[0].node, group[0].c, scene, options, entries)) {
        updated++;
      }
    }
    for (let i = 0; i < standalone.length; i++) {
      if (solveWaypointConstraint(standalone[i].node, standalone[i].c, scene, options, entries)) {
        updated++;
      }
    }
  }

  // Paso 1.75: resolver mecanismos biela-manivela armados con hidráulicos reales
  // (biela de largo fijo R+R acoplada a un eje con R y a un pistón con guía lineal Nada+Nada)
  if (solveHydraulicSliderCranks(entries, scene, options)) updated++;

  // Paso 2: topes reales de carrera (limitDist y pistones con enforceStroke)
  for (let i = 0; i < entries.length; i++) {
    const { node, list } = entries[i];
    for (let j = 0; j < list.length; j++) {
      const c = list[j];
      if (!c || c.enabled === false) continue;
      if (c.type === 'limitDist' || (c.type === 'piston' && c.enforceStroke)) {
        if (applySingleConstraint(node, c, scene, options)) updated++;
      }
    }
  }

  // Paso 3: orientación y posición de etapas telescópicas y Aim
  for (let i = 0; i < entries.length; i++) {
    const { node, list } = entries[i];
    for (let j = 0; j < list.length; j++) {
      const c = list[j];
      if (!c || c.enabled === false) continue;
      if (c.type === 'aim' || (c.type === 'piston' && !c.enforceStroke)) {
        if (applySingleConstraint(node, c, scene, options)) updated++;
      }
    }
  }

  // Re-alinear etapas con enforceStroke por si otro tope movió A o B
  for (let i = 0; i < entries.length; i++) {
    const { node, list } = entries[i];
    for (let j = 0; j < list.length; j++) {
      const c = list[j];
      if (!c || c.enabled === false) continue;
      if (c.type === 'piston' && c.enforceStroke) {
        if (applySingleConstraint(node, c, scene, options)) updated++;
      }
    }
  }

  return updated;
}

export function collectHydraulicAssemblies(scene) {
  const byRig = new Map();
  if (!scene || typeof scene.traverse !== 'function') return [];

  scene.traverse((node) => {
    const list = getNodeConstraints(node);
    for (const c of list) {
      if (!c || !c.rigId || c.isPreview) continue;
      let rig = byRig.get(c.rigId);
      if (!rig) {
        rig = {
          rigId: c.rigId,
          name: c.rigName || 'Hidráulico',
          anchorA: null,
          intermediates: [],
          waypoints: [],
          anchorB: null,
          joints: [],
          useMinDist: false,
          minDist: 0.4,
          useMaxDist: false,
          maxDist: 3.5,
          enforceStroke: true,
          axis: '+y',
          participants: new Set(),
          records: [],
        };
        byRig.set(c.rigId, rig);
      }

      rig.records.push({ node, constraint: c });
      rig.participants.add(node);
      if (c.target) rig.participants.add(c.target);
      if (c.anchorB) rig.participants.add(c.anchorB);

      if (c.type === 'piston') {
        if (!rig.anchorA && c.rigRole !== 'segment_intermediate' && c.target) rig.anchorA = c.target;
        if (!rig.anchorB && c.rigRole !== 'segment_intermediate' && c.anchorB) rig.anchorB = c.anchorB;
        if (c.useMinDist) {
          rig.useMinDist = true;
          rig.minDist = c.minDist;
        }
        if (c.useMaxDist) {
          rig.useMaxDist = true;
          rig.maxDist = c.maxDist;
        }
        if (c.enforceStroke) rig.enforceStroke = true;
        if (c.axis) rig.axis = c.axis;
        rig.intermediates.push({
          node,
          stageIndex: Number.isInteger(c.stageIndex) ? c.stageIndex : rig.intermediates.length,
          slide: c.slide,
          flip: Boolean(c.flip),
          target: c.target || null,
          anchorB: c.anchorB || null,
        });
      } else if (c.type === 'waypoint') {
        const wpRole = normalizeWaypointRole(c.rigRole);
        rig.waypoints.push({
          id: c.id,
          role: wpRole,
          node,
          stageIndex: Number.isInteger(c.stageIndex) ? c.stageIndex : rig.waypoints.length,
          target: c.target || null,
          anchorB: c.anchorB || null,
          axisDir: normalizeArr3(c.axisDir, [0, 0, 1]),
          localOffset: toVec3Array(c.localOffset, [0, 0, 0]),
          markerRadius: c.markerRadius || 0.2,
          lockAxes: c.lockAxes !== false,
          restQuat: toQuatArray(c.restQuat),
          useMinDist: Boolean(c.useMinDist),
          minDist: c.minDist,
          useMaxDist: Boolean(c.useMaxDist),
          maxDist: c.maxDist,
          minNextDist: c.minNextDist,
          maxNextDist: c.maxNextDist,
          telescoping: Boolean(c.telescoping),
          moveMode: c.moveMode === 'stretch' ? 'stretch' : 'freeze',
          linkedTargets: Array.isArray(c.linkedTargets) ? c.linkedTargets.filter(Boolean) : [],
        });
        if (c.axis) rig.axis = c.axis;
      } else if (c.type === 'limitDist') {
        if (!rig.anchorA && c.target) rig.anchorA = c.target;
        if (!rig.anchorB) rig.anchorB = node;
        if (c.useMinDist) {
          rig.useMinDist = true;
          rig.minDist = c.minDist;
        }
        if (c.useMaxDist) {
          rig.useMaxDist = true;
          rig.maxDist = c.maxDist;
        }
        rig.enforceStroke = c.enforceStroke !== false;
      } else if (c.type === 'hinge' || c.type === 'ball') {
        rig.joints.push({
          id: c.id,
          type: c.type === 'hinge' ? 'R' : 'R2',
          node,
          localOffset: toVec3Array(c.localOffset, [0, 0, 0]),
          axisDir: normalizeArr3(c.axisDir, [0, 0, 1]),
          snapMode: c.snapMode || 'center',
          markerRadius: c.markerRadius || 0.22,
          lockAxes: c.lockAxes !== false,
          restQuat: toQuatArray(c.restQuat),
        });
      }
    }
  });

  const out = [];
  for (const rig of byRig.values()) {
    rig.intermediates.sort((a, b) => a.stageIndex - b.stageIndex);
    rig.waypoints.sort((a, b) => a.stageIndex - b.stageIndex);
    // Derivar A y B desde los extremos de la cadena de waypoints si no se fijaron por pistón/limitDist
    if (rig.waypoints.length > 0) {
      if (!rig.anchorA && rig.waypoints[0].target) rig.anchorA = rig.waypoints[0].target;
      if (!rig.anchorB && rig.waypoints[rig.waypoints.length - 1].anchorB) {
        rig.anchorB = rig.waypoints[rig.waypoints.length - 1].anchorB;
      }
    }
    out.push(rig);
  }
  return out;
}

export function removeHydraulicAssembly(scene, rigId) {
  if (!scene || !rigId || typeof scene.traverse !== 'function') return 0;
  let removed = 0;
  scene.traverse((node) => {
    const list = getNodeConstraints(node);
    if (!list.length) return;
    const next = list.filter((c) => !c || c.rigId !== rigId);
    if (next.length !== list.length) {
      removed += list.length - next.length;
      if (next.length === 0) delete node.userData.constraints;
      else node.userData.constraints = next;
    }
  });
  return removed;
}

export function applyHydraulicAssembly(
  draft,
  scene,
  { isPreview = false, preservePositions = false, arrangeStages = false } = {}
) {
  if (!draft || !scene) return null;
  const rigId = draft.rigId || `hyd_${Date.now().toString(36)}_${_constraintSeq++}`;
  const rigName = (draft.name || 'Hidráulico').trim() || 'Hidráulico';
  removeHydraulicAssembly(scene, rigId);

  const anchorA = draft.anchorA || null;
  const anchorB = draft.anchorB || null;
  const stages = (Array.isArray(draft.intermediates) ? draft.intermediates : []).filter(
    (n) => n && n !== anchorA && n !== anchorB
  );
  const useMinDist = Boolean(draft.useMinDist);
  const useMaxDist = Boolean(draft.useMaxDist);
  let minDist = Number.isFinite(Number(draft.minDist)) ? Math.max(0, Number(draft.minDist)) : 0.4;
  let maxDist = Number.isFinite(Number(draft.maxDist)) ? Math.max(minDist + 0.05, Number(draft.maxDist)) : 3.5;
  const enforceStroke = draft.enforceStroke !== false;
  const axis = CONSTRAINT_AXES.some((a) => a.id === draft.axis) ? draft.axis : '+y';

  // Cuando preservamos posiciones reales (creación desde el asistente), asegurar que la distancia
  // actual quede dentro de [minDist, maxDist] para que A y B NO se muevan de donde los pusiste.
  let segLen = 0;
  let segDir = null;
  let pA = null;
  if (anchorA && anchorB && anchorA !== anchorB) {
    pA = getWorldPos(anchorA, new Vec3());
    const pB = getWorldPos(anchorB, new Vec3());
    const diff = new Vec3().subVectors(pB, pA);
    segLen = diff.length();
    if (segLen > 1e-5) segDir = diff.multiplyScalar(1 / segLen);
    if (preservePositions && segLen > 1e-4) {
      if (useMinDist && minDist > segLen) minDist = Math.max(0.05, Number((segLen * 0.98).toFixed(3)));
      if (useMaxDist && maxDist < segLen) maxDist = Number((segLen * 1.02).toFixed(3));
    }
  }

  // Guardar rotación base actual de los anclajes (fresca al crear en sitio)
  for (const anc of [anchorA, anchorB]) {
    if (anc?.quaternion) {
      anc.userData = anc.userData || {};
      if (preservePositions || !anc.userData._hydAnchorRest) {
        anc.userData._hydAnchorRest = [
          anc.quaternion.x, anc.quaternion.y, anc.quaternion.z, anc.quaternion.w,
        ];
      }
    }
  }

  const rawWaypoints = Array.isArray(draft.waypoints)
    ? draft.waypoints.filter((w) => w?.node && w.node !== anchorA && w.node !== anchorB)
    : [];

  if (anchorA && anchorB && anchorA !== anchorB && rawWaypoints.length > 0) {
    // Ordenar waypoints según su posición real en chainOrder para que segAnchors coincida siempre con el usuario
    const rawWpSet = new Set(rawWaypoints.map((w) => w.node));
    const wpByNode = new Map(rawWaypoints.map((w) => [w.node, w]));
    const chainSeq = Array.isArray(draft.chainOrder) && draft.chainOrder.length > 0
      ? draft.chainOrder.filter((entry) => entry && entry.node)
      : [
          { kind: 'A', node: anchorA },
          ...stages.filter((n) => !rawWpSet.has(n)).map((n) => ({ kind: 'M', node: n })),
          ...rawWaypoints.map((w) => ({ kind: normalizeWaypointRole(w.role), node: w.node, wp: w })),
          { kind: 'B', node: anchorB },
        ];

    const orderedWaypoints = [];
    for (const entry of chainSeq) {
      if (wpByNode.has(entry.node) && !orderedWaypoints.includes(wpByNode.get(entry.node))) {
        orderedWaypoints.push(wpByNode.get(entry.node));
      }
    }
    for (const w of rawWaypoints) {
      if (!orderedWaypoints.includes(w)) orderedWaypoints.push(w);
    }

    const wpNodes = orderedWaypoints.map((w) => w.node);
    const wpSet = new Set(wpNodes);
    const linkedToAnyWp = new Set();
    for (const w of orderedWaypoints) {
      if (Array.isArray(w.linkedTargets)) {
        for (const t of w.linkedTargets) {
          if (t && t !== anchorA && t !== anchorB && !wpSet.has(t)) linkedToAnyWp.add(t);
        }
      }
    }

    const segAnchors = [anchorA, ...wpNodes, anchorB];
    const segStageLists = Array.from({ length: segAnchors.length - 1 }, () => []);
    let curSeg = 0;
    let globalOrderIdx = 0;
    const wpOrderMap = new Map();
    const stageOrderMap = new Map();

    for (const entry of chainSeq) {
      if (entry.node === anchorA || entry.node === anchorB) continue;
      if (wpSet.has(entry.node)) {
        wpOrderMap.set(entry.node, globalOrderIdx++);
        const nextWpPos = wpNodes.indexOf(entry.node);
        if (nextWpPos >= 0) curSeg = Math.min(segStageLists.length - 1, nextWpPos + 1);
      } else {
        stageOrderMap.set(entry.node, globalOrderIdx++);
        // Si un intermedio está vinculado explícitamente a un P/RINT/RINT2, NO le ponemos pistón que pelee con el punto!
        if (!linkedToAnyWp.has(entry.node)) {
          segStageLists[curSeg].push(entry.node);
        }
      }
    }

    // Calcular longitudes reales de cada segmento
    const segLengths = [];
    let totalChainLen = 0;
    for (let s = 0; s < segAnchors.length - 1; s++) {
      const p0 = getWorldPos(segAnchors[s], new Vec3());
      const p1 = getWorldPos(segAnchors[s + 1], new Vec3());
      const len = Math.max(0.08, p0.distanceTo(p1));
      segLengths.push(len);
      totalChainLen += len;
    }

    // Crear restricciones waypoint para cada P / RINT / RINT2
    orderedWaypoints.forEach((wp, wIdx) => {
      const prevN = segAnchors[wIdx];
      const nextN = segAnchors[wIdx + 2];
      const segL = segLengths[wIdx];
      const sStagesForMin = segStageLists[wIdx] || [];
      const ratio = totalChainLen > 1e-4 ? segL / totalChainLen : 1 / segLengths.length;
      const wpRole = normalizeWaypointRole(wp.role);
      const isTelescoping = Boolean(wp.telescoping);
      const isSeparatorP = wpRole === 'P' && !isTelescoping;
      const autoStageMin = !isSeparatorP && sStagesForMin.length > 0
        ? Math.max(0.08, Math.min(segL * 0.94, Math.max(...sStagesForMin.map((n) => estimateMeshLengthAlongAxis(n))) * 0.9))
        : 0.08;
      let segMin = wp.useMinDist && Number.isFinite(Number(wp.minDist))
        ? Math.max(0.05, Number(wp.minDist))
        : (useMinDist ? Math.max(0.05, Math.min(segL * 0.96, minDist * ratio)) : autoStageMin);
      let segMax = wp.useMaxDist && Number.isFinite(Number(wp.maxDist))
        ? Math.max(segL, Number(wp.maxDist))
        : (useMaxDist ? Math.max(segL, maxDist * ratio) : Math.max(segL, segMin + 0.1));
      if (!isTelescoping && (!preservePositions || arrangeStages) && sStagesForMin.length >= 2) {
        const fit = computeStageFitRange(
          sStagesForMin,
          sStagesForMin.map((_, i) => i / (sStagesForMin.length - 1)),
          sStagesForMin.map((_, i) => i === sStagesForMin.length - 1),
          axis
        );
        if (fit && fit.max > fit.min + 0.08) {
          segMin = clamp(segMin, fit.min, fit.max - 0.05);
          segMax = clamp(segMax, segMin + 0.05, fit.max);
        }
      }

      const restQuat = toQuatArray(wp.restQuat) || toQuatArray(wp.node.quaternion);
      const linked = Array.isArray(wp.linkedTargets)
        ? wp.linkedTargets.filter((n) => n && n !== wp.node)
        : [];
      addNodeConstraint(wp.node, 'waypoint', {
        id: wp.id || undefined,
        name: `${rigName} · ${wpRole} ${wIdx + 1}`,
        target: prevN,
        anchorB: nextN,
        axis,
        upAxis: '+z',
        useMinDist: useMinDist || Boolean(wp.useMinDist) || (!isSeparatorP && sStagesForMin.length > 0),
        minDist: Number(segMin.toFixed(3)),
        useMaxDist: useMaxDist || Boolean(wp.useMaxDist),
        maxDist: Number(segMax.toFixed(3)),
        minNextDist: Number.isFinite(Number(wp.minNextDist)) && Number(wp.minNextDist) > 0
          ? Number(wp.minNextDist)
          : undefined,
        maxNextDist: Number.isFinite(Number(wp.maxNextDist)) && Number(wp.maxNextDist) > 0
          ? Number(wp.maxNextDist)
          : undefined,
        telescoping: isTelescoping,
        enforceStroke,
        rigId,
        rigName,
        rigRole: wpRole,
        stageIndex: wpOrderMap.has(wp.node) ? wpOrderMap.get(wp.node) : wIdx,
        lockAxes: wpRole === 'RINT',
        localOffset: toVec3Array(wp.localOffset, [0, 0, 0]),
        axisDir: normalizeArr3(wp.axisDir, [0, 0, 1]),
        markerRadius: wp.markerRadius || 0.2,
        moveMode: wp.moveMode === 'stretch' ? 'stretch' : 'freeze',
        linkedTargets: linked,
        restQuat,
        isPreview,
      });
    });

    // Para cada Punto separador P (no telescópico), detectar el menor orden de sus objetos vinculados
    // para dejar fijos los intermedios de abajo y mover junto con P los que estén encima.
    const sepMinLinkedOrder = new Map();
    orderedWaypoints.forEach((wp) => {
      if (normalizeWaypointRole(wp.role) !== 'P' || wp.telescoping) return;
      let minOrd = Infinity;
      if (Array.isArray(wp.linkedTargets)) {
        for (const t of wp.linkedTargets) {
          const ord = stageOrderMap.get(t);
          if (Number.isFinite(ord) && ord < minOrd) minOrd = ord;
        }
      }
      sepMinLinkedOrder.set(wp.node, minOrd);
    });

    // Asignar cada etapa intermedia M no vinculada a un punto al segmento correspondiente
    for (let s = 0; s < segStageLists.length; s++) {
      const sStages = segStageLists[s];
      if (!sStages.length) continue;
      const segA = segAnchors[s];
      const segB = segAnchors[s + 1];
      const spA = getWorldPos(segA, new Vec3());
      const spB = getWorldPos(segB, new Vec3());
      const sDiff = new Vec3().subVectors(spB, spA);
      const sLen = sDiff.length();
      const sDir = sLen > 1e-5 ? sDiff.clone().multiplyScalar(1 / sLen) : null;
      const isBelowSeparatorP = sepMinLinkedOrder.has(segB);
      const minLinkedOrd = isBelowSeparatorP ? sepMinLinkedOrder.get(segB) : Infinity;

      sStages.forEach((stageNode, idx) => {
        let slide = 0.5;
        let flip = false;
        if (preservePositions && !arrangeStages && sDir && sLen > 1e-4) {
          const pM = getWorldPos(stageNode, new Vec3());
          slide = clamp(new Vec3().subVectors(pM, spA).dot(sDir) / sLen, 0, 1);
        } else if (sStages.length === 1) {
          slide = 0.5;
        } else if (sStages.length === 2) {
          slide = idx === 0 ? 0.0 : 1.0;
          flip = idx === 1;
        } else {
          slide = idx / (sStages.length - 1);
          flip = idx === sStages.length - 1;
        }

        const stageOrd = stageOrderMap.get(stageNode);
        const rideWithSeparator = isBelowSeparatorP && Number.isFinite(minLinkedOrd) && Number.isFinite(stageOrd) && stageOrd > minLinkedOrd;
        const stayPutBelowSeparator = isBelowSeparatorP;
        const useClamp = !isBelowSeparatorP && Boolean(draft.telescoping || orderedWaypoints.some((w) => w.telescoping));
        const rec = addNodeConstraint(stageNode, 'piston', {
          name: `${rigName} · Etapa ${s + 1}.${idx + 1}`,
          target: segA,
          anchorB: segB,
          axis,
          upAxis: '+z',
          slide,
          flip,
          followPosition: !rideWithSeparator,
          rideWithSeparator,
          stayPutBelowSeparator,
          restSegDist: isBelowSeparatorP && !rideWithSeparator && sLen > 0.04 ? Number(sLen.toFixed(4)) : null,
          useMinDist: false,
          minDist: 0.08,
          useMaxDist: false,
          maxDist: 9999,
          clampToSegment: useClamp,
          clampToTip: useClamp && s > 0,
          enforceStroke: false,
          rigId,
          rigName,
          rigRole: 'segment_intermediate',
          stageIndex: stageOrderMap.has(stageNode) ? stageOrderMap.get(stageNode) : s * 10 + idx,
          isPreview,
        });
        if (rec) ensureRestSlideDirs(rec, segA, segB);
      });
    }
  } else if (anchorA && anchorB && anchorA !== anchorB) {
    const n = stages.length;
    if ((!preservePositions || arrangeStages) && n >= 2) {
      const fit = computeStageFitRange(
        stages,
        stages.map((_, i) => i / (n - 1)),
        stages.map((_, i) => i === n - 1),
        axis
      );
      if (fit && fit.max > fit.min + 0.1) {
        if (useMinDist) minDist = clamp(minDist, fit.min, fit.max - 0.1);
        if (useMaxDist) maxDist = clamp(maxDist, minDist + 0.1, fit.max);
      }
    }
    // Asistente sin reacomodo: las piezas se quedan donde las pusiste; solo se baja el máximo para que no se separen
    if (preservePositions && !arrangeStages && useMaxDist && n >= 2 && pA && segDir && segLen > 1e-4) {
      const slides = stages.map((node) =>
        clamp(getWorldPos(node, new Vec3()).sub(pA).dot(segDir) / segLen, 0, 1)
      );
      const fit = computeStageFitRange(stages, slides, stages.map(() => false), axis, { gapsOnly: true });
      if (fit && fit.max >= segLen) maxDist = Math.max(minDist + 0.05, Math.min(maxDist, fit.max));
    }
    stages.forEach((stageNode, idx) => {
      let slide = 0.5;
      let flip = false;
      if (preservePositions && !arrangeStages && pA && segDir && segLen > 1e-4) {
        const pM = getWorldPos(stageNode, new Vec3());
        const proj = new Vec3().subVectors(pM, pA).dot(segDir) / segLen;
        slide = clamp(proj, 0, 1);
        flip = false;
      } else if (n === 1) {
        slide = 0.5;
        flip = false;
      } else if (n === 2) {
        slide = idx === 0 ? 0.0 : 1.0;
        flip = idx === 1;
      } else {
        slide = idx / (n - 1);
        flip = idx === n - 1;
      }

      const rec = addNodeConstraint(stageNode, 'piston', {
        name: `${rigName} · Etapa ${idx + 1}`,
        target: anchorA,
        anchorB,
        axis,
        upAxis: '+z',
        slide,
        flip,
        followPosition: preservePositions ? true : true,
        useMinDist,
        minDist,
        useMaxDist,
        maxDist,
        enforceStroke: idx === 0 ? enforceStroke : false,
        rigId,
        rigName,
        rigRole: 'intermediate',
        stageIndex: idx,
        isPreview,
      });
      if (rec) ensureRestSlideDirs(rec, anchorA, anchorB);
    });

    // Siempre crear el registro limitDist cuando no hay etapas intermedias,
    // para que un hidráulico solo con A y B (sin tubos y sin R/R2) funcione y quede guardado.
    if (n === 0) {
      const rec = addNodeConstraint(anchorB, 'limitDist', {
        name: `${rigName} · Tope`,
        target: anchorA,
        useMinDist,
        minDist,
        useMaxDist,
        maxDist,
        enforceStroke,
        rigId,
        rigName,
        rigRole: 'anchorB',
        isPreview,
      });
      if (rec) ensureRestSlideDirs(rec, anchorA, anchorB);
    }
  }

  // Deduplicar joints por nodo (si el usuario agregó R y luego R2 al mismo objeto, se queda solo el último)
  const rawJoints = Array.isArray(draft.joints) ? draft.joints : [];
  const jointByNode = new Map();
  for (const j of rawJoints) {
    if (!j?.node) continue;
    jointByNode.set(j.node, j);
  }
  let jIdx = 0;
  for (const j of jointByNode.values()) {
    const isHinge = j.type === 'R' || j.type === 'hinge';
    const restQuat = toQuatArray(j.restQuat) || toQuatArray(j.node.quaternion);
    addNodeConstraint(j.node, isHinge ? 'hinge' : 'ball', {
      name: `${rigName} · ${isHinge ? 'Bisagra R' : 'Rótula R2'} ${++jIdx}`,
      rigId,
      rigName,
      rigRole: 'joint',
      localOffset: toVec3Array(j.localOffset, [0, 0, 0]),
      axisDir: normalizeArr3(j.axisDir, [0, 0, 1]),
      snapMode: j.snapMode || 'center',
      markerRadius: j.markerRadius || 0.22,
      lockAxes: j.lockAxes !== false,
      restQuat,
      isPreview,
    });
  }

  evaluateSceneConstraints(scene);
  return rigId;
}

/**
 * Re-sincroniza los mapas internos de seguimiento (deltas de waypoints, direcciones positivas
 * y últimas poses válidas de pistones) con la pose ACTUAL de la escena.
 * Se llama tras Deshacer/Rehacer para que las restricciones nunca peleen contra la pose restaurada.
 */
export function resetWaypointTracking(scene) {
  if (!scene || typeof scene.traverse !== 'function') return 0;
  scene.updateMatrixWorld?.(true);
  let count = 0;
  scene.traverse((node) => {
    const list = getNodeConstraints(node);
    for (const c of list) {
      if (!c) continue;
      if (c.type === 'waypoint') {
        const prevNode = c.target;
        const nextNode = c.anchorB;
        const wpPos = getWorldPos(node, new Vec3());
        _wpLastPosMap.set(c, wpPos);
        _wpLastQuatMap.set(c, getNodeWorldQuat(node, new Quat()));
        if (prevNode && isNodeAliveInScene(prevNode, scene)) {
          const prevPos = getWorldPos(prevNode, new Vec3());
          _wpPrevNodeLastPosMap.set(c, prevPos);
          const pv = new Vec3().subVectors(wpPos, prevPos);
          const pLen = pv.length();
          if (pLen > 1e-4) {
            _wpPrevDistMap.set(c, pLen);
            _wpLastDirMap.set(c, pv.multiplyScalar(1 / pLen));
          }
        }
        if (nextNode && isNodeAliveInScene(nextNode, scene)) {
          const nextPos = getWorldPos(nextNode, new Vec3());
          const nv = new Vec3().subVectors(nextPos, wpPos);
          const nLen = nv.length();
          if (nLen > 1e-4) {
            _wpNextDistMap.set(c, nLen);
            _wpNextDirMap.set(c, nv.multiplyScalar(1 / nLen));
          }
        }
        _wpLastEndBMap.delete(c);
        _chainLastEndBMap.delete(c);
        _chainLastTargetBMap.delete(c);
        _chainLastPoseMap.delete(c);
        count++;
      } else if (c.type === 'piston' || c.type === 'limitDist') {
        const a = c.target;
        const b = c.type === 'piston' ? c.anchorB : node;
        if (a && b && isNodeAliveInScene(a, scene) && isNodeAliveInScene(b, scene)) {
          saveLastEndpoints(c, a, b);
          for (const end of [a, b]) {
            for (let n = end; n && n !== scene; n = n.parent) {
              if (n.quaternion) {
                _lastValidPose.set(n, { pos: n.position.clone(), quat: n.quaternion.clone(), parent: n.parent });
              }
            }
          }
          count++;
        }
      }
    }
  });
  return count;
}

/**
 * Captura una instantánea compacta de todos los nodos y parámetros dinámicos de restricciones
 * para que Deshacer/Rehacer restaure también piezas acopladas y límites `maxDist` actualizados.
 */
export function captureConstraintUndoSnapshot(scene) {
  if (!scene || typeof scene.traverse !== 'function') return null;
  const nodeSet = new Set();
  const constraintRefs = [];
  scene.traverse((node) => {
    if (node.isHydraulicWaypoint) nodeSet.add(node);
    const list = getNodeConstraints(node);
    if (!list.length) return;
    nodeSet.add(node);
    for (const c of list) {
      if (!c || c.isPreview) continue;
      if (c.target) nodeSet.add(c.target);
      if (c.anchorB) nodeSet.add(c.anchorB);
      if (Array.isArray(c.linkedTargets)) {
        for (const lt of c.linkedTargets) {
          if (lt) nodeSet.add(lt);
        }
      }
      constraintRefs.push(c);
    }
  });
  if (constraintRefs.length === 0 && nodeSet.size === 0) return null;

  const nodes = [];
  for (const n of nodeSet) {
    if (!n || !n.position || !n.quaternion || !n.scale) continue;
    nodes.push({
      node: n,
      pos: [n.position.x, n.position.y, n.position.z],
      quat: [n.quaternion.x, n.quaternion.y, n.quaternion.z, n.quaternion.w],
      scale: [n.scale.x, n.scale.y, n.scale.z],
    });
  }
  const constraints = constraintRefs.map((c) => ({
    c,
    useMinDist: Boolean(c.useMinDist),
    minDist: c.minDist,
    useMaxDist: Boolean(c.useMaxDist),
    maxDist: c.maxDist,
    localOffset: Array.isArray(c.localOffset) ? [...c.localOffset] : null,
    axisDir: Array.isArray(c.axisDir) ? [...c.axisDir] : null,
    isExtended: Boolean(c._isExtended),
    bendLatched: Boolean(_wpBendLatchMap.get(c)),
  }));
  return { nodes, constraints };
}

export function applyConstraintUndoSnapshot(snapshot, scene) {
  if (!snapshot) return false;
  for (const item of snapshot.constraints || []) {
    const c = item?.c;
    if (!c) continue;
    c.useMinDist = Boolean(item.useMinDist);
    c.minDist = item.minDist;
    c.useMaxDist = Boolean(item.useMaxDist);
    c.maxDist = item.maxDist;
    if (Array.isArray(item.localOffset)) c.localOffset = [...item.localOffset];
    if (Array.isArray(item.axisDir)) c.axisDir = [...item.axisDir];
    c._isExtended = Boolean(item.isExtended);
    _wpExtendedMap.set(c, Boolean(item.isExtended));
    _wpBendLatchMap.set(c, Boolean(item.bendLatched));
  }
  for (const entry of snapshot.nodes || []) {
    const n = entry?.node;
    if (!n || (scene && !isNodeAliveInScene(n, scene))) continue;
    n.position?.set(entry.pos[0], entry.pos[1], entry.pos[2]);
    n.quaternion?.set(entry.quat[0], entry.quat[1], entry.quat[2], entry.quat[3]);
    n.scale?.set(entry.scale[0], entry.scale[1], entry.scale[2]);
    n.updateMatrixWorld?.(true, true);
  }
  if (scene) {
    resetWaypointTracking(scene);
    solveCranks(scene);
  }
  return true;
}

export function serializeConstraintsData(constraints, getUid) {
  if (!Array.isArray(constraints) || constraints.length === 0) return null;
  const out = [];
  for (const c of constraints) {
    if (!c || typeof c !== 'object' || c.isPreview) continue;
    out.push({
      id: c.id || null,
      type: c.type || 'aim',
      name: c.name || null,
      enabled: c.enabled !== false,
      targetUid: c.target && typeof getUid === 'function' ? getUid(c.target) : null,
      anchorBUid: c.anchorB && typeof getUid === 'function' ? getUid(c.anchorB) : null,
      axis: c.axis || '+y',
      upAxis: c.upAxis || '+z',
      slide: Number.isFinite(Number(c.slide)) ? Number(c.slide) : 0,
      flip: Boolean(c.flip),
      followPosition: c.followPosition !== false,
      useMinDist: Boolean(c.useMinDist),
      minDist: Number.isFinite(Number(c.minDist)) ? Number(c.minDist) : 0.2,
      useMaxDist: Boolean(c.useMaxDist),
      maxDist: Number.isFinite(Number(c.maxDist)) ? Number(c.maxDist) : 5.0,
      minNextDist: Number.isFinite(Number(c.minNextDist)) && Number(c.minNextDist) > 0 ? Number(c.minNextDist) : null,
      maxNextDist: Number.isFinite(Number(c.maxNextDist)) && Number(c.maxNextDist) > 0 ? Number(c.maxNextDist) : null,
      clampToSegment: Boolean(c.clampToSegment),
      clampToTip: Boolean(c.clampToTip),
      rideWithSeparator: Boolean(c.rideWithSeparator),
      stayPutBelowSeparator: Boolean(c.stayPutBelowSeparator),
      restSegDist: Number.isFinite(Number(c.restSegDist)) && Number(c.restSegDist) > 0 ? Number(c.restSegDist) : null,
      telescoping: Boolean(c.telescoping),
      influence: Number.isFinite(Number(c.influence)) ? Number(c.influence) : 1,
      rigId: c.rigId || null,
      rigName: c.rigName || null,
      rigRole: c.rigRole || null,
      stageIndex: Number.isInteger(c.stageIndex) ? c.stageIndex : null,
      enforceStroke: Boolean(c.enforceStroke),
      lockAxes: c.lockAxes !== false,
      restQuat: toQuatArray(c.restQuat),
      localOffset: toVec3Array(c.localOffset, [0, 0, 0]),
      axisDir: normalizeArr3(c.axisDir, [0, 0, 1]),
      snapMode: c.snapMode || 'center',
      crankRadius: Number(c.crankRadius) || 0,
      rodLength: Number(c.rodLength) || 0,
      phase: Number(c.phase) || 0,
      gearRatio: Number.isFinite(Number(c.gearRatio)) && Number(c.gearRatio) !== 0 ? Number(c.gearRatio) : 1,
      markerRadius: Number.isFinite(Number(c.markerRadius)) ? Number(c.markerRadius) : 0.22,
      moveMode: c.moveMode === 'stretch' ? 'stretch' : 'freeze',
      linkedTargetUids:
        Array.isArray(c.linkedTargets) && typeof getUid === 'function'
          ? c.linkedTargets.map((n) => getUid(n)).filter(Boolean)
          : [],
    });
  }
  return out.length ? out : null;
}

export function deserializeConstraintsData(raw, byUid) {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const resolveNode = (uid) => {
    if (!uid || !byUid) return null;
    if (typeof byUid.get === 'function') return byUid.get(uid) || null;
    return byUid[uid] || null;
  };
  const list = raw
    .filter((item) => item && typeof item === 'object')
    .map((item) =>
      createConstraintRecord(item.type || 'aim', {
        id: item.id || undefined,
        name: item.name || undefined,
        enabled: item.enabled !== false,
        target: resolveNode(item.targetUid),
        anchorB: resolveNode(item.anchorBUid),
        axis: item.axis || '+y',
        upAxis: item.upAxis || '+z',
        slide: item.slide,
        flip: item.flip,
        followPosition: item.followPosition,
        useMinDist: item.useMinDist,
        minDist: item.minDist,
        useMaxDist: item.useMaxDist,
        maxDist: item.maxDist,
        minNextDist: item.minNextDist,
        maxNextDist: item.maxNextDist,
        clampToSegment: Boolean(item.clampToSegment),
        clampToTip: Boolean(item.clampToTip),
        rideWithSeparator: Boolean(item.rideWithSeparator),
        stayPutBelowSeparator: Boolean(item.stayPutBelowSeparator),
        restSegDist: Number.isFinite(Number(item.restSegDist)) && Number(item.restSegDist) > 0 ? Number(item.restSegDist) : null,
        telescoping: Boolean(item.telescoping),
        influence: item.influence,
        rigId: item.rigId || undefined,
        rigName: item.rigName || undefined,
        rigRole: item.rigRole || undefined,
        stageIndex: Number.isInteger(item.stageIndex) ? item.stageIndex : undefined,
        enforceStroke: Boolean(item.enforceStroke),
        lockAxes: item.lockAxes !== false,
        restQuat: item.restQuat,
        localOffset: item.localOffset,
        axisDir: item.axisDir,
        snapMode: item.snapMode,
        markerRadius: item.markerRadius,
        crankRadius: item.crankRadius,
        rodLength: item.rodLength,
        phase: item.phase,
        gearRatio: item.gearRatio,
        moveMode: item.moveMode === 'stretch' ? 'stretch' : 'freeze',
        linkedTargets: Array.isArray(item.linkedTargetUids)
          ? item.linkedTargetUids.map((u) => resolveNode(u)).filter(Boolean)
          : [],
      })
    );
  return list.length ? list : null;
}
