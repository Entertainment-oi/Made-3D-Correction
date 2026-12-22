import { CONSTRAINT_TYPES, CONSTRAINT_AXES, normalizeWaypointRole } from './constants.js';
import { nextConstraintSeq, clamp, toVec3Array, toQuatArray, normalizeArr3 } from './mathAndState.js';

export function createConstraintRecord(type = 'aim', opts = {}) {
  const safeType = CONSTRAINT_TYPES[type] ? type : 'aim';
  const id = opts.id || `c_${Date.now().toString(36)}_${nextConstraintSeq()}`;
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

export function isNodeAliveInScene(node, scene) {
  if (!node) return false;
  let cur = node;
  while (cur) {
    if (cur === scene) return true;
    cur = cur.parent;
  }
  return false;
}

export function nodeHasJoint(node, type = null) {
  const list = getNodeConstraints(node);
  return list.some((c) => {
    if (!c || c.enabled === false) return false;
    if (type === 'R' || type === 'hinge') return c.type === 'hinge';
    if (type === 'R2' || type === 'ball') return c.type === 'ball';
    return c.type === 'hinge' || c.type === 'ball';
  });
}
