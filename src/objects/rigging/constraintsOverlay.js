import { Object3D } from '../../core/Object3D.js';
import { Vec3 } from '../../math/Vec3.js';
import { Quat } from '../../math/Quat.js';
import { Mat4 } from '../../math/Mat4.js';
import {
  getNodeConstraints,
  computeMagnetSnapPoints,
  normalizeWaypointRole,
} from './constraints.js';

let _activePreviewDraft = null;
let _onJointHandleChanged = null;
const _jointHandles = new Map(); // key -> Object3D proxy (invisible, no mesh, excluded from outliner & exports)

/**
 * Establece (o limpia con null) el borrador activo del asistente hidráulico flotante
 * para dibujarlo en tiempo real en el visor 3D (línea punteada A → Intermedios → B y puntos R/R2).
 */
export function setConstraintPreviewDraft(draft) {
  _activePreviewDraft = draft || null;
}

export function getConstraintPreviewDraft() {
  return _activePreviewDraft;
}

export function setJointHandleChangeCallback(fn) {
  _onJointHandleChanged = typeof fn === 'function' ? fn : null;
}

function _projectWorld(wx, wy, wz, vMat, pMat, W, H) {
  const v = vMat?.elements;
  const p = pMat?.elements;
  if (!v || !p) return null;
  const vx = v[0] * wx + v[4] * wy + v[8] * wz + v[12];
  const vy = v[1] * wx + v[5] * wy + v[9] * wz + v[13];
  const vz = v[2] * wx + v[6] * wy + v[10] * wz + v[14];
  const vw = v[3] * wx + v[7] * wy + v[11] * wz + v[15];

  const cx = p[0] * vx + p[4] * vy + p[8] * vz + p[12] * vw;
  const cy = p[1] * vx + p[5] * vy + p[9] * vz + p[13] * vw;
  const cz = p[2] * vx + p[6] * vy + p[10] * vz + p[14] * vw;
  const cw = p[3] * vx + p[7] * vy + p[11] * vz + p[15] * vw;
  if (cw <= 1e-4) return null;
  const invW = 1 / cw;
  const ndcZ = cz * invW;
  if (ndcZ < -1 || ndcZ > 1.2) return null;
  return {
    x: (cx * invW * 0.5 + 0.5) * W,
    y: (0.5 - cy * invW * 0.5) * H,
    z: ndcZ,
  };
}

function _draw3DRingVectors(ctx, cx, cy, cz, u, v, r, vMat, pMat, W, H) {
  const steps = 36;
  ctx.beginPath();
  let started = false;
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const ca = Math.cos(a) * r;
    const sa = Math.sin(a) * r;
    const x = cx + u.x * ca + v.x * sa;
    const y = cy + u.y * ca + v.y * sa;
    const z = cz + u.z * ca + v.z * sa;
    const pt = _projectWorld(x, y, z, vMat, pMat, W, H);
    if (!pt) {
      started = false;
      continue;
    }
    if (!started) {
      ctx.moveTo(pt.x, pt.y);
      started = true;
    } else {
      ctx.lineTo(pt.x, pt.y);
    }
  }
  ctx.stroke();
}

function _orthonormalBasis(axisVec) {
  const n = new Vec3().copy(axisVec);
  if (n.lengthSq() < 1e-8) n.set(0, 0, 1);
  else n.normalize();
  const ref = Math.abs(n.y) < 0.9 ? new Vec3(0, 1, 0) : new Vec3(1, 0, 0);
  const u = new Vec3().crossVectors(ref, n).normalize();
  const v = new Vec3().crossVectors(n, u).normalize();
  return { u, v, n };
}

function _getWorldPointFromLocalOffset(node, localOffset) {
  if (!node) return new Vec3();
  node.updateWorldMatrix(true, false);
  const off = Array.isArray(localOffset) ? localOffset : [0, 0, 0];
  return new Vec3(Number(off[0]) || 0, Number(off[1]) || 0, Number(off[2]) || 0).applyMatrix4(node.matrixWorld);
}

function _getWorldDirFromLocal(node, localDir) {
  if (!node) return new Vec3(0, 0, 1);
  node.updateWorldMatrix(true, false);
  const m = node.matrixWorld?.elements;
  const d = Array.isArray(localDir) ? localDir : [0, 0, 1];
  const lx = Number(d[0]) || 0;
  const ly = Number(d[1]) || 0;
  const lz = Number(d[2]) || 0;
  if (!m) return new Vec3(lx, ly, lz).normalize();
  const wx = m[0] * lx + m[4] * ly + m[8] * lz;
  const wy = m[1] * lx + m[5] * ly + m[9] * lz;
  const wz = m[2] * lx + m[6] * ly + m[10] * lz;
  const out = new Vec3(wx, wy, wz);
  if (out.lengthSq() < 1e-8) return new Vec3(0, 0, 1);
  return out.normalize();
}

function _jointHandleKey(owner, jointRef) {
  const id = jointRef?.id || jointRef?.type || 'joint';
  return `${owner?.id || 'o'}:${id}`;
}

function _quatFromUnitVectors(from, to) {
  const f = new Vec3().copy(from).normalize();
  const t = new Vec3().copy(to).normalize();
  const dot = Math.max(-1, Math.min(1, f.dot(t)));
  if (dot > 0.999999) return new Quat();
  if (dot < -0.999999) {
    const ortho = Math.abs(f.x) < 0.9 ? new Vec3(1, 0, 0) : new Vec3(0, 1, 0);
    const axis = new Vec3().crossVectors(f, ortho).normalize();
    return new Quat().setFromAxisAngle(axis, Math.PI);
  }
  const axis = new Vec3().crossVectors(f, t).normalize();
  return new Quat().setFromAxisAngle(axis, Math.acos(dot));
}

export function syncJointHandleFromConstraint(handle) {
  const meta = handle?.userData?._jointMeta;
  if (!meta?.owner || !meta?.jointRef) return false;
  const { owner, jointRef } = meta;
  const wPos = _getWorldPointFromLocalOffset(owner, jointRef.localOffset);
  handle.position.copy(wPos);
  const axisLocal = Array.isArray(jointRef.axisDir) ? jointRef.axisDir : [0, 0, 1];
  const qAxis = _quatFromUnitVectors(
    new Vec3(0, 0, 1),
    new Vec3(axisLocal[0] || 0, axisLocal[1] || 0, axisLocal[2] || 1)
  );
  owner.updateWorldMatrix(true, false);
  const pPos = new Vec3();
  const qOwner = new Quat();
  const pScale = new Vec3();
  owner.matrixWorld.decompose(pPos, qOwner, pScale);
  handle.quaternion.copy(qOwner.normalize().multiply(qAxis));
  handle.updateMatrixWorld(true, false);
  return true;
}

export function syncConstraintFromJointHandle(handle) {
  const meta = handle?.userData?._jointMeta;
  if (!meta?.owner || !meta?.jointRef) return false;
  const { owner, jointRef, isDraft } = meta;
  handle.updateWorldMatrix(true, false);
  owner.updateWorldMatrix(true, false);

  const wPos = new Vec3().setFromMatrixPosition(handle.matrixWorld);
  const invOwner = new Mat4().copyInverse(owner.matrixWorld);
  const localPos = wPos.clone().applyMatrix4(invOwner);
  const nextOffset = [
    Number(localPos.x.toFixed(3)),
    Number(localPos.y.toFixed(3)),
    Number(localPos.z.toFixed(3)),
  ];
  jointRef.localOffset = nextOffset;

  // Para R (1 eje), también permitir girar el eje con el Gizmo
  const isFree = jointRef.type === 'R2' || jointRef.type === 'ball';
  if (!isFree) {
    const pPos = new Vec3();
    const qOwner = new Quat();
    const pScale = new Vec3();
    owner.matrixWorld.decompose(pPos, qOwner, pScale);
    const invOwnerQ = qOwner.normalize().invert();
    const qLocal = invOwnerQ.multiply(handle.quaternion.clone().normalize());
    const localDir = new Vec3(0, 0, 1).applyQuaternion(qLocal).normalize();
    jointRef.axisDir = [
      Number(localDir.x.toFixed(4)),
      Number(localDir.y.toFixed(4)),
      Number(localDir.z.toFixed(4)),
    ];
  }

  if (_onJointHandleChanged) {
    _onJointHandleChanged({ owner, jointRef, isDraft: Boolean(isDraft), handle });
  }
  return true;
}

/**
 * Obtiene (o crea) un ancla invisible ligera para seleccionar y mover R / R2 con el Gizmo
 * exactamente igual que una luz o una cámara (sin crear mallas 3D en la escena).
 */
export function getOrCreateJointHandle(owner, jointRef, scene, { isDraft = false } = {}) {
  if (!owner || !jointRef || !scene) return null;
  const key = _jointHandleKey(owner, jointRef);
  let handle = _jointHandles.get(key);
  if (!handle) {
    handle = new Object3D();
    handle.isHydraulicJointHandle = true;
    handle.exportable = false;
    handle.pickable = false;
    handle.castShadow = false;
    handle.receiveShadow = false;
    handle.userData = {
      isHelper: true,
      isHydraulicJointHandle: true,
      _jointMeta: { owner, jointRef, isDraft },
    };
    _jointHandles.set(key, handle);
  }
  const jLabel = jointRef.type === 'R2' || jointRef.type === 'ball' ? 'R2' : 'R';
  handle.name = `${jLabel} · ${owner.name || 'Objeto'}`;
  handle.userData._jointMeta = { owner, jointRef, isDraft };
  if (handle.parent !== scene) {
    scene.add(handle);
  }
  syncJointHandleFromConstraint(handle);
  return handle;
}

export function clearJointHandles(scene = null) {
  for (const [, handle] of _jointHandles.entries()) {
    if (handle.parent && (!scene || handle.parent === scene)) {
      handle.parent.remove(handle);
    }
  }
  _jointHandles.clear();
}

function _drawSmallGreenJoint(ctx, vMat, pMat, W, H, centerW, axisW, type, radius, label, isHighlighted) {
  const r = Math.min(Math.max(Number(radius) || 0.22, 0.14), 0.36);
  const mainCol = isHighlighted ? '#86efac' : '#22c55e';
  const dimCol = isHighlighted ? 'rgba(134, 239, 172, 0.8)' : 'rgba(34, 197, 94, 0.65)';

  const center2d = _projectWorld(centerW.x, centerW.y, centerW.z, vMat, pMat, W, H);
  if (!center2d) return;

  ctx.save();
  if (type === 'R2' || type === 'ball') {
    const { u, v, n } = _orthonormalBasis(axisW);
    ctx.strokeStyle = mainCol;
    ctx.lineWidth = isHighlighted ? 2.0 : 1.5;
    _draw3DRingVectors(ctx, centerW.x, centerW.y, centerW.z, u, v, r, vMat, pMat, W, H);
    ctx.strokeStyle = dimCol;
    ctx.lineWidth = isHighlighted ? 1.55 : 1.2;
    _draw3DRingVectors(ctx, centerW.x, centerW.y, centerW.z, v, n, r, vMat, pMat, W, H);
    _draw3DRingVectors(ctx, centerW.x, centerW.y, centerW.z, u, n, r * 0.94, vMat, pMat, W, H);
  } else {
    const { u, v } = _orthonormalBasis(axisW);
    ctx.strokeStyle = 'rgba(10, 14, 18, 0.55)';
    ctx.lineWidth = isHighlighted ? 3.2 : 2.6;
    _draw3DRingVectors(ctx, centerW.x, centerW.y, centerW.z, u, v, r, vMat, pMat, W, H);

    ctx.strokeStyle = mainCol;
    ctx.lineWidth = isHighlighted ? 2.1 : 1.65;
    _draw3DRingVectors(ctx, centerW.x, centerW.y, centerW.z, u, v, r, vMat, pMat, W, H);

    const axTip = new Vec3(centerW.x + axisW.x * r * 0.72, centerW.y + axisW.y * r * 0.72, centerW.z + axisW.z * r * 0.72);
    const axOpp = new Vec3(centerW.x - axisW.x * r * 0.72, centerW.y - axisW.y * r * 0.72, centerW.z - axisW.z * r * 0.72);
    const p1 = _projectWorld(axOpp.x, axOpp.y, axOpp.z, vMat, pMat, W, H);
    const p2 = _projectWorld(axTip.x, axTip.y, axTip.z, vMat, pMat, W, H);
    if (p1 && p2) {
      ctx.strokeStyle = dimCol;
      ctx.lineWidth = 1.15;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    const dotW = new Vec3(centerW.x + v.x * r, centerW.y + v.y * r, centerW.z + v.z * r);
    const dot2d = _projectWorld(dotW.x, dotW.y, dotW.z, vMat, pMat, W, H);
    if (dot2d) {
      ctx.fillStyle = '#bbf7d0';
      ctx.strokeStyle = '#14532d';
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.arc(dot2d.x, dot2d.y, isHighlighted ? 4.0 : 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  ctx.fillStyle = mainCol;
  ctx.beginPath();
  ctx.arc(center2d.x, center2d.y, isHighlighted ? 3.5 : 2.7, 0, Math.PI * 2);
  ctx.fill();

  if (label) {
    ctx.font = '700 9.5px ui-sans-serif, system-ui, -apple-system, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = 'rgba(10, 14, 18, 0.85)';
    ctx.strokeText(label, center2d.x + 8, center2d.y - 8);
    ctx.fillStyle = '#86efac';
    ctx.fillText(label, center2d.x + 8, center2d.y - 8);
  }
  ctx.restore();
}

function _drawWaypointMarker(ctx, vMat, pMat, W, H, centerW, axisW, role, radius, label, isHighlighted, isExtended, isAligned = true, isSubtle = false) {
  const normRole = normalizeWaypointRole(role);
  const baseR = Math.min(Math.max(Number(radius) || 0.2, 0.14), 0.34);
  const r = isSubtle ? baseR * 0.85 : baseR;
  const center2d = _projectWorld(centerW.x, centerW.y, centerW.z, vMat, pMat, W, H);
  if (!center2d) return;

  ctx.save();
  if (isSubtle) ctx.globalAlpha = 0.62;
  if (normRole === 'RINT2') {
    const mainCol = !isAligned ? '#fb923c' : isExtended ? '#f0abfc' : isHighlighted ? '#d8b4fe' : '#a855f7';
    const dimCol = !isAligned ? 'rgba(251, 146, 60, 0.85)' : isExtended ? 'rgba(240, 171, 252, 0.85)' : 'rgba(168, 85, 247, 0.65)';
    const { u, v, n } = _orthonormalBasis(axisW);
    ctx.strokeStyle = mainCol;
    ctx.lineWidth = isHighlighted || isExtended || !isAligned ? 2.1 : 1.55;
    _draw3DRingVectors(ctx, centerW.x, centerW.y, centerW.z, u, v, r, vMat, pMat, W, H);
    ctx.strokeStyle = dimCol;
    ctx.lineWidth = isHighlighted || isExtended || !isAligned ? 1.55 : 1.2;
    _draw3DRingVectors(ctx, centerW.x, centerW.y, centerW.z, v, n, r, vMat, pMat, W, H);
    _draw3DRingVectors(ctx, centerW.x, centerW.y, centerW.z, u, n, r * 0.94, vMat, pMat, W, H);
    ctx.fillStyle = mainCol;
    ctx.beginPath();
    ctx.arc(center2d.x, center2d.y, isHighlighted || isExtended || !isAligned ? 3.8 : 3.0, 0, Math.PI * 2);
    ctx.fill();
    if (label) {
      const txt = !isAligned ? `${label} · doblado` : isExtended ? `${label} · libre` : label;
      ctx.font = '700 9.5px ui-sans-serif, system-ui, -apple-system, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = 'rgba(10, 14, 18, 0.88)';
      ctx.strokeText(txt, center2d.x + 8, center2d.y - 8);
      ctx.fillStyle = mainCol;
      ctx.fillText(txt, center2d.x + 8, center2d.y - 8);
    }
  } else if (normRole === 'RINT') {
    const mainCol = !isAligned ? '#fb923c' : isExtended ? '#5eead4' : isHighlighted ? '#2dd4bf' : '#14b8a6';
    const dimCol = !isAligned ? 'rgba(251, 146, 60, 0.85)' : isExtended ? 'rgba(94, 234, 212, 0.85)' : 'rgba(20, 184, 166, 0.65)';
    const { u, v } = _orthonormalBasis(axisW);
    ctx.strokeStyle = 'rgba(10, 14, 18, 0.55)';
    ctx.lineWidth = isHighlighted || isExtended || !isAligned ? 3.2 : 2.6;
    _draw3DRingVectors(ctx, centerW.x, centerW.y, centerW.z, u, v, r, vMat, pMat, W, H);
    ctx.strokeStyle = mainCol;
    ctx.lineWidth = isHighlighted || isExtended || !isAligned ? 2.15 : 1.7;
    _draw3DRingVectors(ctx, centerW.x, centerW.y, centerW.z, u, v, r, vMat, pMat, W, H);

    const axTip = new Vec3(centerW.x + axisW.x * r * 0.72, centerW.y + axisW.y * r * 0.72, centerW.z + axisW.z * r * 0.72);
    const axOpp = new Vec3(centerW.x - axisW.x * r * 0.72, centerW.y - axisW.y * r * 0.72, centerW.z - axisW.z * r * 0.72);
    const p1 = _projectWorld(axOpp.x, axOpp.y, axOpp.z, vMat, pMat, W, H);
    const p2 = _projectWorld(axTip.x, axTip.y, axTip.z, vMat, pMat, W, H);
    if (p1 && p2) {
      ctx.strokeStyle = dimCol;
      ctx.lineWidth = 1.2;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    const dotW = new Vec3(centerW.x + v.x * r, centerW.y + v.y * r, centerW.z + v.z * r);
    const dot2d = _projectWorld(dotW.x, dotW.y, dotW.z, vMat, pMat, W, H);
    if (dot2d) {
      ctx.fillStyle = !isAligned ? '#ffedd5' : '#ccfbf1';
      ctx.strokeStyle = !isAligned ? '#7c2d12' : '#134e4a';
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.arc(dot2d.x, dot2d.y, isHighlighted || isExtended || !isAligned ? 4.0 : 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.fillStyle = mainCol;
    ctx.beginPath();
    ctx.arc(center2d.x, center2d.y, isHighlighted || isExtended || !isAligned ? 3.5 : 2.8, 0, Math.PI * 2);
    ctx.fill();

    if (label) {
      const txt = !isAligned ? `${label} · doblado` : isExtended ? `${label} · libre` : label;
      ctx.font = '700 9.5px ui-sans-serif, system-ui, -apple-system, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = 'rgba(10, 14, 18, 0.88)';
      ctx.strokeText(txt, center2d.x + 8, center2d.y - 8);
      ctx.fillStyle = mainCol;
      ctx.fillText(txt, center2d.x + 8, center2d.y - 8);
    }
  } else {
    // Punto separador (P): rombo ámbar nítido tipo controlador de luz/cámara (sin malla 3D)
    const mainCol = isHighlighted ? '#fde68a' : '#f59e0b';
    const ringCol = isHighlighted ? 'rgba(253, 230, 138, 0.9)' : 'rgba(245, 158, 11, 0.55)';
    const d = isHighlighted ? 8.0 : 6.5;

    ctx.strokeStyle = ringCol;
    ctx.lineWidth = isHighlighted ? 1.6 : 1.2;
    ctx.beginPath();
    ctx.arc(center2d.x, center2d.y, d + 4.5, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = mainCol;
    ctx.strokeStyle = 'rgba(10, 14, 18, 0.9)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(center2d.x, center2d.y - d);
    ctx.lineTo(center2d.x + d, center2d.y);
    ctx.lineTo(center2d.x, center2d.y + d);
    ctx.lineTo(center2d.x - d, center2d.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (label) {
      ctx.font = '700 9.5px ui-sans-serif, system-ui, -apple-system, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = 'rgba(10, 14, 18, 0.88)';
      ctx.strokeText(label, center2d.x + 12, center2d.y - 8);
      ctx.fillStyle = mainCol;
      ctx.fillText(label, center2d.x + 12, center2d.y - 8);
    }
  }
  ctx.restore();
}

function _collectVisibleRigIds(scene, selected, selectedSet, draft) {
  const visibleRigIds = new Set();
  if (draft?.rigId) visibleRigIds.add(draft.rigId);
  const selJointMeta = selected?.isHydraulicJointHandle ? selected.userData?._jointMeta : null;
  const allNodes = [];
  scene.traverse((n) => {
    const list = getNodeConstraints(n);
    if (!list.length) return;
    allNodes.push({ node: n, list });
    const isDirectlySelected = n === selected || selectedSet.has(n) || (selJointMeta?.owner === n);
    for (const c of list) {
      if (!c) continue;
      if (isDirectlySelected && c.rigId) visibleRigIds.add(c.rigId);
      if (c.rigId && (selectedSet.has(c.target) || selectedSet.has(c.anchorB))) {
        visibleRigIds.add(c.rigId);
      }
      if (c.rigId && ((c.target?.parent && !c.target.parent.isFolder && selectedSet.has(c.target.parent)) || (c.anchorB?.parent && !c.anchorB.parent.isFolder && selectedSet.has(c.anchorB.parent)))) {
        visibleRigIds.add(c.rigId);
      }
      if (c.rigId && Array.isArray(c.linkedTargets) && c.linkedTargets.some((t) => selectedSet.has(t))) {
        visibleRigIds.add(c.rigId);
      }
    }
  });
  return { visibleRigIds, allNodes, selJointMeta };
}

/**
 * Devuelve todos los marcadores interactivos (P, RINT, RINT2, R, R2) proyectados en pantalla
 * que están visibles según la selección actual (ocultos hasta seleccionar su hidráulico o punto).
 */
export function getPickableConstraintMarkers(camera, scene, W, H, options = {}) {
  const markers = [];
  if (!camera || !scene) return markers;

  camera.updateWorldMatrix(true, false);
  const vMat = camera.viewMatrix;
  const pMat = camera.projectionMatrix;
  if (!vMat || !pMat) return markers;

  const selected = options.selected || null;
  const selectedSet = options.selectedSet instanceof Set
    ? options.selectedSet
    : new Set(selected ? [selected] : []);
  const draft = _activePreviewDraft;
  const { visibleRigIds } = _collectVisibleRigIds(scene, selected, selectedSet, draft);
  const seenWaypoints = new Set();

  // 1) Vista previa activa del asistente (prioridad mientras se está editando)
  if (draft) {
    if (Array.isArray(draft.chainNodes)) {
      for (const entry of draft.chainNodes) {
        if (!entry?.node) continue;
        if (entry.kind === 'P' || entry.kind === 'RINT' || entry.kind === 'RINT2' || entry.kind === 'INT' || entry.kind === 'INT2') {
          const wpRole = normalizeWaypointRole(entry.kind);
          const centerW = _getWorldPointFromLocalOffset(entry.node, [0, 0, 0]);
          const pt = _projectWorld(centerW.x, centerW.y, centerW.z, vMat, pMat, W, H);
          if (pt) {
            seenWaypoints.add(entry.node);
            markers.push({
              kind: 'waypoint',
              role: wpRole,
              node: entry.node,
              screenX: pt.x,
              screenY: pt.y,
              worldPos: centerW,
              isDraft: true,
            });
          }
        }
      }
    }
    if (Array.isArray(draft.joints)) {
      for (const j of draft.joints) {
        if (!j?.node) continue;
        const centerW = _getWorldPointFromLocalOffset(j.node, j.localOffset);
        const pt = _projectWorld(centerW.x, centerW.y, centerW.z, vMat, pMat, W, H);
        if (pt) {
          markers.push({
            kind: 'joint',
            role: j.type === 'R2' ? 'R2' : 'R',
            owner: j.node,
            jointRef: j,
            screenX: pt.x,
            screenY: pt.y,
            worldPos: centerW,
            isDraft: true,
          });
        }
      }
    }
  }

  // 2) Waypoints y articulaciones guardados en la escena (solo visibles/agarrables al seleccionar su rig o el punto)
  const walk = (node) => {
    if (!node || node.visible === false) return;
    const isNodeSel = node === selected || selectedSet.has(node);
    if (node.isHydraulicWaypoint && isNodeSel && !seenWaypoints.has(node)) {
      const centerW = _getWorldPointFromLocalOffset(node, [0, 0, 0]);
      const pt = _projectWorld(centerW.x, centerW.y, centerW.z, vMat, pMat, W, H);
      if (pt) {
        seenWaypoints.add(node);
        markers.push({
          kind: 'waypoint',
          role: normalizeWaypointRole(node.userData?.waypointRole),
          node,
          screenX: pt.x,
          screenY: pt.y,
          worldPos: centerW,
          isDraft: false,
        });
      }
    }
    const list = getNodeConstraints(node);
    for (const c of list) {
      if (!c || c.enabled === false || c.isPreview) continue;
      if (draft?.rigId && c.rigId === draft.rigId) continue;
      const isVisible = isNodeSel || Boolean(c.rigId && visibleRigIds.has(c.rigId));
      if (!isVisible) continue;
      if (c.type === 'waypoint' && !seenWaypoints.has(node)) {
        const centerW = _getWorldPointFromLocalOffset(node, [0, 0, 0]);
        const pt = _projectWorld(centerW.x, centerW.y, centerW.z, vMat, pMat, W, H);
        if (pt) {
          seenWaypoints.add(node);
          markers.push({
            kind: 'waypoint',
            role: normalizeWaypointRole(c.rigRole),
            node,
            constraint: c,
            screenX: pt.x,
            screenY: pt.y,
            worldPos: centerW,
            isDraft: false,
          });
        }
        continue;
      }
      if (c.type === 'hinge' || c.type === 'ball') {
        const centerW = _getWorldPointFromLocalOffset(node, c.localOffset);
        const pt = _projectWorld(centerW.x, centerW.y, centerW.z, vMat, pMat, W, H);
        if (pt) {
          markers.push({
            kind: 'joint',
            role: c.type === 'ball' ? 'R2' : 'R',
            owner: node,
            jointRef: c,
            screenX: pt.x,
            screenY: pt.y,
            worldPos: centerW,
            isDraft: false,
          });
        }
      }
    }
    if (Array.isArray(node.children)) {
      for (const ch of node.children) walk(ch);
    }
  };
  walk(scene);

  return markers;
}

/**
 * Dibuja los marcadores verdes R (1 eje) y R2 (rótula cruzada), los puntos intermedios
 * separadores (P) / articulaciones doblables (RINT / RINT2) y la vista previa de la cadena.
 * Todos los marcadores guardados permanecen ocultos hasta seleccionar el hidráulico o el punto.
 */
export function drawConstraintsOverlay(ctx, camera, scene, W, H, options = {}) {
  if (!ctx || !camera || !scene) return;
  const selected = options.selected || null;
  const showLines = options.showLines !== false;
  const selectedSet = options.selectedSet instanceof Set
    ? options.selectedSet
    : new Set(selected ? [selected] : []);
  const draft = _activePreviewDraft;

  camera.updateWorldMatrix(true, false);
  const vMat = camera.viewMatrix;
  const pMat = camera.projectionMatrix;
  if (!vMat || !pMat) return;

  const { visibleRigIds, allNodes, selJointMeta } = _collectVisibleRigIds(scene, selected, selectedSet, draft);
  const drawnWaypoints = new Set();

  ctx.save();

  // 1) Dibujar articulaciones R / R2 y puntos intermedios P / RINT / RINT2 guardados (solo si están seleccionados)
  for (const { node, list } of allNodes) {
    if (!node || node.visible === false) continue;
    const isNodeSel = node === selected || selectedSet.has(node);
    for (const c of list) {
      if (!c || c.enabled === false || c.isPreview) continue;
      if (c.type !== 'hinge' && c.type !== 'ball' && c.type !== 'waypoint') continue;
      if (draft?.rigId && c.rigId === draft.rigId) continue;

      if (c.type === 'waypoint') {
        const wpRole = normalizeWaypointRole(c.rigRole);
        const isRigVisible = isNodeSel || Boolean(c.rigId && visibleRigIds.has(c.rigId));
        if (!isRigVisible) continue;
        const centerW = _getWorldPointFromLocalOffset(node, [0, 0, 0]);
        const axisW = _getWorldDirFromLocal(node, c.axisDir);
        const isAligned = c._isAligned !== false;
        if (c.target && c.anchorB) {
          const pts = [c.target, node, c.anchorB].map((p) => {
            p.updateWorldMatrix(true, false);
            const mw = p.matrixWorld?.elements;
            return mw ? _projectWorld(mw[12], mw[13], mw[14], vMat, pMat, W, H) : null;
          });
          if (pts[0] && pts[1] && pts[2]) {
            ctx.save();
            // Verde cuando está alineado/recto (listo para meter), naranja cuando está doblado/desalineado
            ctx.strokeStyle = isAligned
              ? 'rgba(34, 197, 94, 0.92)'
              : 'rgba(249, 115, 22, 0.92)';
            ctx.lineWidth = isAligned ? 1.9 : 2.1;
            ctx.setLineDash(isAligned ? [6, 3] : [5, 4]);
            ctx.beginPath();
            ctx.moveTo(pts[0].x, pts[0].y);
            ctx.lineTo(pts[1].x, pts[1].y);
            ctx.lineTo(pts[2].x, pts[2].y);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.restore();
          }
        }

        // Líneas finas hacia objetos explícitamente vinculados a este punto
        if (showLines && Array.isArray(c.linkedTargets) && c.linkedTargets.length > 0) {
          const pWp = _projectWorld(centerW.x, centerW.y, centerW.z, vMat, pMat, W, H);
          if (pWp) {
            ctx.save();
            ctx.strokeStyle = 'rgba(251, 191, 36, 0.5)';
            ctx.lineWidth = 1.1;
            ctx.setLineDash([2, 3]);
            for (const lt of c.linkedTargets) {
              if (!lt) continue;
              const ltPos = _getWorldPointFromLocalOffset(lt, [0, 0, 0]);
              const pLt = _projectWorld(ltPos.x, ltPos.y, ltPos.z, vMat, pMat, W, H);
              if (!pLt) continue;
              ctx.beginPath();
              ctx.moveTo(pWp.x, pWp.y);
              ctx.lineTo(pLt.x, pLt.y);
              ctx.stroke();
            }
            ctx.setLineDash([]);
            ctx.restore();
          }
        }

        drawnWaypoints.add(node);
        _drawWaypointMarker(
          ctx,
          vMat,
          pMat,
          W,
          H,
          centerW,
          axisW,
          wpRole,
          c.markerRadius || 0.2,
          wpRole,
          isNodeSel,
          Boolean(c._isExtended),
          isAligned,
          false
        );
        continue;
      }

      const isJointHi = isNodeSel || (selJointMeta?.jointRef === c);
      if (!isJointHi && !(c.rigId && visibleRigIds.has(c.rigId))) continue;
      const centerW = _getWorldPointFromLocalOffset(node, c.localOffset);
      const axisW = _getWorldDirFromLocal(node, c.axisDir);
      _drawSmallGreenJoint(
        ctx,
        vMat,
        pMat,
        W,
        H,
        centerW,
        axisW,
        c.type === 'ball' ? 'R2' : 'R',
        c.markerRadius || 0.22,
        c.type === 'ball' ? 'R2' : 'R',
        isJointHi
      );
    }
  }

  // 2) Vista previa activa del asistente flotante (cadena A → Intermedios / Puntos → B y joints R/R2)
  if (draft) {
    const chain = [];
    if (Array.isArray(draft.chainNodes) && draft.chainNodes.length > 0) {
      let mCount = 0;
      let pCount = 0;
      for (const entry of draft.chainNodes) {
        if (!entry?.node) continue;
        if (entry.kind === 'A') chain.push({ node: entry.node, tag: 'A', color: '#fb923c' });
        else if (entry.kind === 'B') chain.push({ node: entry.node, tag: 'B', color: '#38bdf8' });
        else if (entry.kind === 'P') {
          pCount++;
          chain.push({ node: entry.node, tag: `P${pCount}`, color: '#f59e0b', role: 'P' });
        } else if (entry.kind === 'RINT' || entry.kind === 'INT') {
          chain.push({ node: entry.node, tag: 'RINT', color: '#14b8a6', role: 'RINT', axisDir: entry.axisDir });
        } else if (entry.kind === 'RINT2' || entry.kind === 'INT2') {
          chain.push({ node: entry.node, tag: 'RINT2', color: '#a855f7', role: 'RINT2', axisDir: entry.axisDir });
        } else {
          mCount++;
          chain.push({ node: entry.node, tag: `M${mCount}`, color: '#4ade80' });
        }
      }
    } else {
      if (draft.anchorA) chain.push({ node: draft.anchorA, tag: 'A', color: '#fb923c' });
      if (Array.isArray(draft.intermediates)) {
        draft.intermediates.forEach((m, i) => {
          if (m) chain.push({ node: m, tag: `M${i + 1}`, color: '#4ade80' });
        });
      }
      if (draft.anchorB) chain.push({ node: draft.anchorB, tag: 'B', color: '#38bdf8' });
    }

    if (chain.length >= 2) {
      ctx.save();
      ctx.strokeStyle = 'rgba(74, 222, 128, 0.85)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      let started = false;
      for (const item of chain) {
        item.node.updateWorldMatrix(true, false);
        const mw = item.node.matrixWorld?.elements;
        if (!mw) continue;
        const p2 = _projectWorld(mw[12], mw[13], mw[14], vMat, pMat, W, H);
        if (!p2) {
          started = false;
          continue;
        }
        if (!started) {
          ctx.moveTo(p2.x, p2.y);
          started = true;
        } else {
          ctx.lineTo(p2.x, p2.y);
        }
      }
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    for (const item of chain) {
      item.node.updateWorldMatrix(true, false);
      const mw = item.node.matrixWorld?.elements;
      if (!mw) continue;
      if (item.role === 'P' || item.role === 'RINT' || item.role === 'RINT2') {
        const centerW = new Vec3(mw[12], mw[13], mw[14]);
        const axisW = _getWorldDirFromLocal(item.node, item.axisDir || [0, 0, 1]);
        drawnWaypoints.add(item.node);
        _drawWaypointMarker(
          ctx,
          vMat,
          pMat,
          W,
          H,
          centerW,
          axisW,
          item.role,
          0.2,
          item.tag,
          item.node === selected,
          false
        );
        continue;
      }

      const p2 = _projectWorld(mw[12], mw[13], mw[14], vMat, pMat, W, H);
      if (!p2) continue;
      ctx.fillStyle = item.color;
      ctx.strokeStyle = 'rgba(10, 14, 18, 0.9)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(p2.x, p2.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.font = '700 10px ui-sans-serif, system-ui, -apple-system, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = 'rgba(10, 14, 18, 0.88)';
      ctx.strokeText(item.tag, p2.x + 7, p2.y - 7);
      ctx.fillStyle = item.color;
      ctx.fillText(item.tag, p2.x + 7, p2.y - 7);
    }

    if (Array.isArray(draft.joints)) {
      draft.joints.forEach((j) => {
        if (!j?.node) return;
        const centerW = _getWorldPointFromLocalOffset(j.node, j.localOffset);
        const axisW = _getWorldDirFromLocal(j.node, j.axisDir);
        const isHi =
          draft.selectedJointId === j.id ||
          j.node === selected ||
          (selJointMeta?.jointRef?.id && selJointMeta.jointRef.id === j.id);
        _drawSmallGreenJoint(
          ctx,
          vMat,
          pMat,
          W,
          H,
          centerW,
          axisW,
          j.type === 'R2' ? 'R2' : 'R',
          j.markerRadius || 0.22,
          j.type === 'R2' ? 'R2' : 'R',
          isHi
        );
        if (isHi) {
          const snap = computeMagnetSnapPoints(j.node);
          for (const pt of [snap.centerWorld, snap.tipAWorld, snap.tipBWorld]) {
            const sp = _projectWorld(pt.x, pt.y, pt.z, vMat, pMat, W, H);
            if (!sp) continue;
            ctx.fillStyle = 'rgba(134, 239, 172, 0.72)';
            ctx.beginPath();
            ctx.arc(sp.x, sp.y, 2.3, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      });
    }
  }

  // 3) Waypoints recién creados aún sin guardar: solo se muestran si están seleccionados
  scene.traverse((n) => {
    if (!n || !n.isHydraulicWaypoint || n.visible === false || drawnWaypoints.has(n)) return;
    if (n !== selected && !selectedSet.has(n)) return;
    const role = normalizeWaypointRole(n.userData?.waypointRole);
    const centerW = _getWorldPointFromLocalOffset(n, [0, 0, 0]);
    const axisW = _getWorldDirFromLocal(n, [0, 0, 1]);
    _drawWaypointMarker(ctx, vMat, pMat, W, H, centerW, axisW, role, 0.2, role, true, false);
  });

  ctx.restore();
}
