import { Vec3 } from '../../../math/Vec3.js';
import { Quat } from '../../../math/Quat.js';
import { _posA, _posB, _curPos, _dir, _qTarget, _qDelta, _tmpV1, _tmpV2, _restQuatParentMap, _ownerRestParentMap, _ownerAnchorMap, _posRefLocalOnAMap, _posRefLocalOnBMap, axisVec, clamp, normalizeArr3, getWorldPos, setNodeWorldPos, getNodeWorldQuat, setNodeWorldQuat, transformWorldDir, findCommonAncestor, extractTwistAroundAxis } from './mathAndState.js';
import { getNodeConstraints, isNodeAliveInScene, nodeHasJoint } from './records.js';

/**
 * Busca la articulación R (bisagra) o R2 (rótula) más cercana en la cadena padre de `anchorB`.
 * Se detiene en `anchorA` o en una Carpeta (`isFolder`) para nunca rotar carpetas contenedoras.
 */
export function findStrokeJointPivot(anchorB, anchorA, scene) {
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
export function enforceHingeAxisLock(node, c) {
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

export function findActiveHingeOnNode(node) {
  if (!node) return null;
  const list = getNodeConstraints(node);
  return list.find((c) => c && c.enabled !== false && c.type === 'hinge' && c.lockAxes !== false) || null;
}

export function findActiveBallOnNode(node) {
  if (!node) return null;
  const list = getNodeConstraints(node);
  return list.find((c) => c && c.enabled !== false && c.type === 'ball') || null;
}

export function isSameOrDescendant(node, ancestor) {
  if (!node || !ancestor) return false;
  let cur = node;
  while (cur) {
    if (cur === ancestor) return true;
    cur = cur.parent;
  }
  return false;
}

export function isPistonStageNode(node) {
  return getNodeConstraints(node).some((c) => c && c.enabled !== false && c.type === 'piston');
}

export function getMoveTargetForAnchor(anchorFixed, movingEnd, scene) {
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
export function resolveAnchorAndMover(nodeA, nodeB, constraint, options = {}) {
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

export function saveLastEndpoints(constraint, nodeA, nodeB) {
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
export function getPrevOffset(constraint, fixed, moverIsA) {
  const rel = moverIsA ? constraint?._lastRelB : constraint?._lastRelA;
  if (!rel) return null;
  return new Vec3(rel[0], rel[1], rel[2]).applyQuaternion(getNodeWorldQuat(fixed, new Quat()));
}



export function getPositiveRefDirW(fixed, constraint, moverIsA, fallbackLocalAxis, hingeFixed = null) {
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

export function recordPositiveRefDir(constraint, moverIsA, fixed, worldDir) {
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
export function enforceAnchorMotionPlane(fixed, mover, scene, slideAxisId = '+y', restDirLocalOnFixed = null, prevOffset = null) {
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
export function enforceStrokeLimit(anchorA, anchorB, minDist, maxDist, scene, influence = 1, ctx = null) {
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
export function enforceOptionalJointRotationLock(node, restMap) {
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

export function getPistonUpHint(fixed, mover, upAxisId = '+z') {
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
export function getSolidOwnerParentForAnchor(anchor, otherAnchor, scene) {
  const p = anchor?.parent;
  if (!p || p === scene || p.isFolder || p === otherAnchor) return null;
  if (isPistonStageNode(p)) return null;
  if (isSameOrDescendant(otherAnchor, p)) return null;
  if (nodeHasJoint(p)) return null;
  return p;
}

export function syncOwnerRestQuat(owner, anchor) {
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

export function enforceParentAnchorRotationRule(anchor, otherAnchor, scene, restMap) {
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
