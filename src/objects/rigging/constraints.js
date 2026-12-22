import { Vec3 } from '../../math/Vec3.js';
import { Quat } from '../../math/Quat.js';
import { Mat4 } from '../../math/Mat4.js';
import {
  CONSTRAINT_TYPES,
  CONSTRAINT_AXES,
  ALIGN_STRAIGHT_DOT,
  ALIGN_MAGNET_DOT,
  JOINT_STRAIGHT_SNAP_DOT,
  QUAT_MAGNET_DOT,
  normalizeWaypointRole,
} from './constraints/constants.js';
import {
  nextConstraintSeq,
  _posA, _posB, _curPos, _dir, _up, _colX, _colY,
  _qParent, _qTarget, _qLocal, _qDelta,
  _scale, _pPos, _pScale, _mat, _invMat, _localPos,
  _tmpV1, _tmpV2, _tmpV3,
  _restQuatParentMap, _anchorRestParentMap, _ownerRestParentMap, _ownerAnchorMap,
  _posRefLocalOnAMap, _posRefLocalOnBMap, _wpLastPosMap, _wpLastQuatMap,
  _wpPrevDistMap, _wpNextDistMap, _sepLowerRestDistMap, _wpExtendedMap,
  _wpPrevNodeLastPosMap, _wpLastDirMap, _wpNextDirMap, _wpBendLatchMap,
  _wpLastEndBMap, _chainLastEndBMap, _chainLastTargetBMap, _chainCursorMap, _chainLastPoseMap,
  axisVec, clamp, toVec3Array, toQuatArray, normalizeArr3,
  getWorldPos, setNodeWorldPos, getNodeWorldQuat, setNodeWorldQuat, ensureRestSlideDirs,
  transformWorldVec, transformWorldDir, findCommonAncestor, extractTwistAroundAxis, buildAimWorldQuat,
} from './constraints/mathAndState.js';
import {
  createConstraintRecord, getNodeConstraints, addNodeConstraint, removeNodeConstraint,
  isNodeAliveInScene, nodeHasJoint,
} from './constraints/records.js';
import {
  computeMagnetSnapPoints, estimateMeshLengthAlongAxis, estimateAutoStrokeLimits, computeStageFitRange,
} from './constraints/hydraulicMath.js';
import {
  _crankContAngleMap, _crankLastRawMap, _crankSpinSignMap, _crankDrivenPosMap, _crankGearAngleMap,
  _unwrapAngleDelta, _getNodeAngleAroundAxis, _setNodeAngleAroundAxis,
  _getCrankContinuousAngle, _setCrankContinuousAngle,
  _solveCrankAngleFromPistonDy, _solveCrankAngleFromRodDy,
} from './constraints/crankMath.js';

export {
  CONSTRAINT_TYPES, CONSTRAINT_AXES, normalizeWaypointRole,
  createConstraintRecord, getNodeConstraints, addNodeConstraint, removeNodeConstraint,
  computeMagnetSnapPoints, estimateMeshLengthAlongAxis, estimateAutoStrokeLimits, computeStageFitRange,
};
import { enforceHingeAxisLock, findActiveHingeOnNode, findActiveBallOnNode, isSameOrDescendant, resolveAnchorAndMover, saveLastEndpoints, getPrevOffset, enforceAnchorMotionPlane, enforceStrokeLimit, enforceOptionalJointRotationLock, getPistonUpHint, enforceParentAnchorRotationRule } from './constraints/strokeHelpers.js';
import { getStageForwardTipOffset, isSeparatorPNode } from './constraints/waypointHelpers.js';
import { solveWaypointConstraint, solveChainWithoutJumps } from './constraints/waypointSolver.js';
import { serializeConstraintsData, deserializeConstraintsData } from './constraints/serialization.js';
import { collectHydraulicAssemblies, removeHydraulicAssembly, applyHydraulicAssembly, registerSceneEvaluator } from './constraints/hydraulicAssembly.js';
export { serializeConstraintsData, deserializeConstraintsData, collectHydraulicAssemblies, removeHydraulicAssembly, applyHydraulicAssembly };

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

registerSceneEvaluator(evaluateSceneConstraints);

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
