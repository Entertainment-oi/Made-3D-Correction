import { Vec3 } from '../../../math/Vec3.js';
import { Quat } from '../../../math/Quat.js';
import { ALIGN_STRAIGHT_DOT, ALIGN_MAGNET_DOT, QUAT_MAGNET_DOT, normalizeWaypointRole } from './constants.js';
import { _wpLastPosMap, _wpLastQuatMap, _wpPrevDistMap, _wpNextDistMap, _wpExtendedMap, _wpPrevNodeLastPosMap, _wpLastDirMap, _wpNextDirMap, _wpBendLatchMap, _wpLastEndBMap, _chainLastEndBMap, _chainLastTargetBMap, _chainCursorMap, _chainLastPoseMap, clamp, normalizeArr3, getWorldPos, setNodeWorldPos, getNodeWorldQuat, setNodeWorldQuat, transformWorldDir } from './mathAndState.js';
import { isNodeAliveInScene } from './records.js';
import { isSameOrDescendant } from './strokeHelpers.js';
import { getWaypointBarrelLength, getWaypointSeg2MaxLength, getLinkedModelBackExtent, computeWaypointAtMaxState, lockWaypointRotationToRest, enforceWaypointAxisLock, isNodeDirectlySelected, isNodeOrAncestorSelected, shiftChainDownstream, shiftLinkedTargets, getSeparatorUpperIntermediates, rotateLinkedTargetsAroundPivot, rotateBaseJointTowardTarget, applyBaseJointRotationToChain } from './waypointHelpers.js';
import { solveMultiWaypointChain } from './multiWaypointSolver.js';

export function solveWaypointConstraint(wpNode, c, scene, options = {}, allEntries = null) {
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
export function solveChainWithoutJumps(chain, scene, options = {}, allEntries = null) {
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
