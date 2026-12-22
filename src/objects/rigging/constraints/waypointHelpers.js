import { Vec3 } from '../../../math/Vec3.js';
import { Quat } from '../../../math/Quat.js';
import { normalizeWaypointRole } from './constants.js';
import { _restQuatParentMap, clamp, normalizeArr3, getWorldPos, setNodeWorldPos, getNodeWorldQuat, setNodeWorldQuat, transformWorldDir, extractTwistAroundAxis } from './mathAndState.js';
import { getNodeConstraints, isNodeAliveInScene } from './records.js';
import { estimateMeshLengthAlongAxis } from './hydraulicMath.js';
import { findActiveHingeOnNode, findActiveBallOnNode, isSameOrDescendant } from './strokeHelpers.js';

export function getStageForwardTipOffset(node, axisId = '+y') {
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

export function getWaypointBarrelLength(wpNode, prevNode, c, allEntries = null) {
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

export function getWaypointSeg2MaxLength(wpNode, nextNode, c, allEntries = null) {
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

export function getLinkedModelBackExtent(wpPos, linkedTargets, refLineDirW) {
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

export function computeWaypointAtMaxState(c, curPrevDist, minSeg, maxSeg, prevRestMax, wasAtMax = false, extraClear = 0) {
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

export function ensureWaypointRestQuat(node, c) {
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

export function lockWaypointRotationToRest(node, c) {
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

export function enforceWaypointAxisLock(node, c) {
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

export function isNodeDirectlySelected(node, options = {}) {
  const selected = options?.selected || null;
  const list = Array.isArray(options?.selectedList) ? options.selectedList : (selected ? [selected] : []);
  for (const s of list) {
    if (!s || s.isFolder) continue;
    if (s === node) return true;
  }
  return false;
}

export function isNodeOrAncestorSelected(node, options = {}) {
  const selected = options?.selected || null;
  const list = Array.isArray(options?.selectedList) ? options.selectedList : (selected ? [selected] : []);
  for (const s of list) {
    if (!s || s.isFolder) continue;
    if (isSameOrDescendant(node, s)) return true;
  }
  return false;
}

export function shiftChainDownstream(startNode, delta, scene, visited = new Set()) {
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

export function shiftLinkedTargets(targets, delta, wpNode, movedSet) {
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

export function isSeparatorPNode(node) {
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

export function getSeparatorUpperIntermediates(wpNode, c, scene, allEntries) {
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

export function rotateLinkedTargetsAroundPivot(targets, pivotPos, qDelta, wpNode, movedSet) {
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
export function rotateBaseJointTowardTarget(anchorA, refDirW, targetPosW, minTotalDist = 0.05) {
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

export function applyBaseJointRotationToChain(anchorA, rotInfo, wpEntries) {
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
