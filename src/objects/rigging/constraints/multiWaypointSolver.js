import { Vec3 } from '../../../math/Vec3.js';
import { Quat } from '../../../math/Quat.js';
import { ALIGN_STRAIGHT_DOT, ALIGN_MAGNET_DOT, JOINT_STRAIGHT_SNAP_DOT, QUAT_MAGNET_DOT, normalizeWaypointRole } from './constants.js';
import { _wpLastPosMap, _wpLastQuatMap, _wpPrevDistMap, _wpNextDistMap, _wpExtendedMap, _wpPrevNodeLastPosMap, _wpLastDirMap, _wpNextDirMap, _wpBendLatchMap, _chainLastEndBMap, _chainLastTargetBMap, _chainLastPoseMap, clamp, normalizeArr3, getWorldPos, setNodeWorldPos, getNodeWorldQuat, setNodeWorldQuat, transformWorldDir } from './mathAndState.js';
import { isNodeAliveInScene } from './records.js';
import { isSameOrDescendant } from './strokeHelpers.js';
import { getWaypointSeg2MaxLength, computeWaypointAtMaxState, lockWaypointRotationToRest, enforceWaypointAxisLock, isNodeDirectlySelected, isNodeOrAncestorSelected, shiftLinkedTargets, getSeparatorUpperIntermediates, rotateLinkedTargetsAroundPivot, rotateBaseJointTowardTarget, applyBaseJointRotationToChain } from './waypointHelpers.js';

export function solveMultiWaypointChain(chain, scene, options = {}, allEntries = null) {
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
