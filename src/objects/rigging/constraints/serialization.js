import { toVec3Array, toQuatArray, normalizeArr3 } from './mathAndState.js';
import { createConstraintRecord } from './records.js';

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
