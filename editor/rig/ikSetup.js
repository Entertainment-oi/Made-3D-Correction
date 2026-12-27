import { Vec3 } from '../../src/math/Vec3.js';
import { Quat } from '../../src/math/Quat.js';
import { Mat4 } from '../../src/math/Mat4.js';
import { Raycaster } from '../../src/core/Raycaster.js';
import { computeBounds } from '../../src/core/autoScale.js';
import { clientToLocalPoint } from '../../src/core/viewportCoords.js';
import { Bone } from '../../src/objects/Bone.js';
import { SkeletonHelper } from '../../src/objects/SkeletonHelper.js';
import {
  collectRigBones,
  collectRigMeshes,
  orientBoneWorld,
  pickRigSurface,
  projectPoint,
  rootLocalToWorld,
  worldToRootLocal,
} from '../../src/objects/rigging/rigMath.js';
import { bindMeshesToSkeleton } from '../../src/objects/rigging/skinWeights.js';
import {
  IK_CHAIN_DEFS,
  IK_COLOR_HEX,
  IK_TEMPLATE_JOINTS,
  IK_TEMPLATE_LINKS,
  createTwoBoneChainData,
  createMultiBoneChainData,
  isIkBone,
  refreshSkeletonsForRoot,
} from '../../src/objects/rigging/ikSolver.js';
import { dom, setStatus } from '../dom.js';
import {
  viewport,
  sceneStore,
  rig,
  markUserNode,
  isInScene,
} from '../store.js';
import { history } from '../history.js';
import {
  resizeRenderer,
  syncGizmoSpaceUI,
} from '../viewport.js';
import {
  syncAppModeUI,
  syncGizmoXyzPanel,
  syncSelectedUI,
  renderObjectList,
} from '../inspectorUI.js';

import {
  drawViewGizmoCanvas,
  hitTestViewGizmoCanvas,
} from '../ui/viewGizmo.js';

const _raycaster = new Raycaster();
const _vA = new Vec3();
const _vB = new Vec3();
const _vC = new Vec3();
const _vD = new Vec3();
const _mat = new Mat4();
const _invMat = new Mat4();
const _qA = new Quat();

export const ikSetupState = {
  active: false,
  mode: 'humanoid', // 'humanoid' | 'custom'
  tool: 'move', // 'move' | 'add' | 'pencil'
  targetRoot: null,
  mirror: true,
  markers: [],
  dragMarkerId: null,
  hoverMarkerId: null,
  selectedMarkerId: null,
  connectFromId: null,
  cursorScreen: null,
  userEditedMarkers: false,
  symmetryOrigin: new Vec3(0, 1, 0),
  symmetryNormal: new Vec3(1, 0, 0),
  camRight: new Vec3(1, 0, 0),
  camUp: new Vec3(0, 1, 0),
  camForward: new Vec3(0, 0, -1),
  snapshot: null,
  _bound: false,
  _dragPointerId: null,
  _pencilPointerId: null,
  _pencilDragStartId: null,
  _pencilMoved: false,
  _nextCustomSeq: 1,
  _gizmoPtrId: null,
  _gizmoStartX: 0,
  _gizmoStartY: 0,
  _gizmoLastX: 0,
  _gizmoLastY: 0,
  _gizmoMoved: false,
  _gizmoHoverId: null,
  _savedSkinnedPoses: new Map(),
};

function clamp(v, a, b) {
  return v < a ? a : v > b ? b : v;
}

function getCameraBasis(cam) {
  const right = new Vec3(1, 0, 0);
  const up = new Vec3(0, 1, 0);
  const forward = new Vec3(0, 0, -1);
  if (cam && cam.quaternion) {
    right.applyQuaternion(cam.quaternion).normalize();
    up.applyQuaternion(cam.quaternion).normalize();
    forward.applyQuaternion(cam.quaternion).normalize();
  }
  return { right, up, forward };
}

function getWrapDimensions() {
  const el = dom.viewportWrap;
  const W = Math.max(1, el?.clientWidth || 1);
  const H = Math.max(1, el?.clientHeight || 1);
  return { W, H, aspect: W / H };
}

function getTargetMeshBounds(root) {
  const b = computeBounds(root, { ignoreFloors: true });
  if (!b.empty && b.maxDim > 1e-4) return b;
  return {
    empty: false,
    min: new Vec3(-0.6, 0, -0.4),
    max: new Vec3(0.6, 2.0, 0.4),
    size: new Vec3(1.2, 2.0, 0.8),
    center: new Vec3(0, 1.0, 0),
    radius: 1.2,
    maxDim: 2.0,
  };
}

function measureProjectedSpan(bounds, right, up) {
  const min = bounds.min;
  const max = bounds.max;
  let minU = Infinity;
  let maxU = -Infinity;
  let minV = Infinity;
  let maxV = -Infinity;
  for (let ix = 0; ix < 2; ix++) {
    const x = ix ? max.x : min.x;
    for (let iy = 0; iy < 2; iy++) {
      const y = iy ? max.y : min.y;
      for (let iz = 0; iz < 2; iz++) {
        const z = iz ? max.z : min.z;
        const u = x * right.x + y * right.y + z * right.z;
        const v = x * up.x + y * up.y + z * up.z;
        if (u < minU) minU = u;
        if (u > maxU) maxU = u;
        if (v < minV) minV = v;
        if (v > maxV) maxV = v;
      }
    }
  }
  return {
    spanU: Math.max(0.25, maxU - minU),
    spanV: Math.max(0.25, maxV - minV),
  };
}

function frameOrthoCameraToTarget(theta = 0, phi = Math.PI * 0.5) {
  const ortho = viewport.orthoCam;
  const controls = viewport.controls;
  if (!ortho || !controls || !ikSetupState.targetRoot) return;

  const { aspect } = getWrapDimensions();
  const bounds = getTargetMeshBounds(ikSetupState.targetRoot);

  controls.camera = ortho;
  viewport.camera = ortho;
  controls.target.copy(bounds.center);
  controls.theta = theta;
  controls.phi = clamp(phi, 0.02, Math.PI - 0.02);
  controls._dTheta = 0;
  controls._dPhi = 0;
  controls.radius = Math.max(8, bounds.maxDim * 4);
  controls.enableRotate = false;
  controls.enablePan = true;
  controls.enableZoom = true;
  controls.update();

  const { right, up, forward } = getCameraBasis(ortho);
  ikSetupState.camRight.copy(right);
  ikSetupState.camUp.copy(up);
  ikSetupState.camForward.copy(forward);
  ikSetupState.symmetryOrigin.copy(bounds.center);
  ikSetupState.symmetryNormal.copy(right);

  const { spanU, spanV } = measureProjectedSpan(bounds, right, up);
  const halfH = Math.max(0.42, Math.max(spanV, spanU / Math.max(0.25, aspect)) * 0.68);
  viewport.orthoHalfH = halfH;
  ortho.top = halfH;
  ortho.bottom = -halfH;
  ortho.left = -halfH * aspect;
  ortho.right = halfH * aspect;
  ortho.updateProjection();
}

function buildTemplateMarkersInCurrentView() {
  const root = ikSetupState.targetRoot;
  const bounds = getTargetMeshBounds(root);
  const right = ikSetupState.camRight;
  const up = ikSetupState.camUp;
  const { spanU, spanV } = measureProjectedSpan(bounds, right, up);
  const widthScale = Math.max(spanU * 1.15, spanV * 0.72);

  return IK_TEMPLATE_JOINTS.map((def) => {
    const wp = bounds.center
      .clone()
      .addScaledVector(right, def.nx * widthScale)
      .addScaledVector(up, (def.ny - 0.5) * spanV);
    return {
      ...def,
      worldPos: wp,
    };
  });
}

function loadMarkersFromExistingRig(root) {
  const saved = root?.userData?.ikRig;
  if (saved && Array.isArray(saved.markers) && saved.markers.length) {
    const byId = new Map(saved.markers.map((m) => [m.id, m]));
    const fallbackList = buildTemplateMarkersInCurrentView();
    const list = IK_TEMPLATE_JOINTS.map((def, idx) => {
      const rec = byId.get(def.id);
      if (rec && Array.isArray(rec.localPos)) {
        const lp = new Vec3(rec.localPos[0] || 0, rec.localPos[1] || 0, rec.localPos[2] || 0);
        return {
          ...def,
          worldPos: rootLocalToWorld(root, lp, new Vec3()),
          _fromSaved: true,
        };
      }
      return { ...fallbackList[idx], _fromSaved: false };
    });
    const chestEntry = list.find((m) => m.id === 'chest');
    const spineEntry = list.find((m) => m.id === 'spine');
    const headEntry = list.find((m) => m.id === 'head');
    if (chestEntry && !chestEntry._fromSaved && spineEntry && headEntry) {
      chestEntry.worldPos.lerpVectors(spineEntry.worldPos, headEntry.worldPos, 0.45);
    }
    return list.map(({ _fromSaved, ...rest }) => rest);
  }

  // Intentar inferir desde huesos IK ya existentes por nombre
  const existingBones = collectRigBones(root);
  const byName = new Map(existingBones.map((b) => [b.name, b]));
  const hasAnyNamed = IK_TEMPLATE_JOINTS.some((def) => byName.has(def.name));
  if (hasAnyNamed) {
    const fallbackList = buildTemplateMarkersInCurrentView();
    const list = IK_TEMPLATE_JOINTS.map((def, idx) => {
      const b = byName.get(def.name);
      if (b) {
        b.updateWorldMatrix(true, false);
        return {
          ...def,
          worldPos: b.getWorldPosition(new Vec3()),
          _fromSaved: true,
        };
      }
      return { ...fallbackList[idx], _fromSaved: false };
    });
    const chestEntry = list.find((m) => m.id === 'chest');
    const spineEntry = list.find((m) => m.id === 'spine');
    const headEntry = list.find((m) => m.id === 'head');
    if (chestEntry && !chestEntry._fromSaved && spineEntry && headEntry) {
      chestEntry.worldPos.lerpVectors(spineEntry.worldPos, headEntry.worldPos, 0.45);
    }
    return list.map(({ _fromSaved, ...rest }) => rest);
  }

  return null;
}

function getMarkerById(id) {
  if (!id) return null;
  return ikSetupState.markers.find((m) => m.id === id) || null;
}

function getMarkerChildren(id) {
  if (!id) return [];
  return ikSetupState.markers.filter((m) => m.parentId === id);
}

function wouldCreateCycle(parentId, childId) {
  if (!parentId || !childId) return false;
  if (parentId === childId) return true;
  const visited = new Set([childId]);
  let cur = getMarkerById(parentId);
  while (cur) {
    if (visited.has(cur.id)) return true;
    visited.add(cur.id);
    cur = cur.parentId ? getMarkerById(cur.parentId) : null;
  }
  return false;
}

function getCustomMarkerRole(m) {
  if (!m) return 'standalone';
  const hasParent = Boolean(m.parentId && getMarkerById(m.parentId));
  const hasChildren = getMarkerChildren(m.id).length > 0;
  if (!hasParent && !hasChildren) return 'standalone';
  if (!hasParent && hasChildren) return 'root';
  if (hasParent && hasChildren) return 'mid';
  return 'effector';
}

function getCustomMarkerHex(role) {
  if (role === 'root') return IK_COLOR_HEX.blue;
  if (role === 'mid') return IK_COLOR_HEX.red;
  if (role === 'effector') return IK_COLOR_HEX.orange;
  return '#94a3b8';
}

function buildChainStarterMarkersInCurrentView() {
  const root = ikSetupState.targetRoot;
  const bounds = getTargetMeshBounds(root);
  const right = ikSetupState.camRight;
  const up = ikSetupState.camUp;
  const { spanU, spanV } = measureProjectedSpan(bounds, right, up);
  const count = 5;
  const list = [];
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    const id = `custom_${i + 1}`;
    const curveX = Math.sin(t * Math.PI * 0.85) * 0.14 * Math.max(spanU, spanV * 0.6);
    const wp = bounds.center
      .clone()
      .addScaledVector(right, curveX)
      .addScaledVector(up, (t - 0.5) * spanV * 0.78);
    list.push({
      id,
      name: `Hueso_${i + 1}`,
      label: `Hueso ${i + 1}`,
      parentId: i > 0 ? `custom_${i}` : null,
      mirrorId: null,
      mirrorable: false,
      color: i === 0 ? 'blue' : i === count - 1 ? 'orange' : 'red',
      worldPos: wp,
    });
  }
  ikSetupState._nextCustomSeq = count + 1;
  return list;
}

function loadCustomMarkersFromExistingRig(root) {
  const saved = root?.userData?.ikRig;
  if (!saved || saved.kind !== 'custom' || !Array.isArray(saved.markers) || !saved.markers.length) {
    return null;
  }
  let maxSeq = 0;
  const list = saved.markers.map((rec, idx) => {
    const id = rec.id || `custom_${idx + 1}`;
    const match = String(id).match(/(\d+)$/);
    if (match) maxSeq = Math.max(maxSeq, Number.parseInt(match[1], 10) || 0);
    const lp = Array.isArray(rec.localPos)
      ? new Vec3(rec.localPos[0] || 0, rec.localPos[1] || 0, rec.localPos[2] || 0)
      : new Vec3();
    return {
      id,
      name: rec.name || `Hueso_${idx + 1}`,
      label: rec.label || rec.name || `Hueso ${idx + 1}`,
      parentId: rec.parentId || null,
      mirrorId: rec.mirrorId || null,
      mirrorable: Boolean(rec.mirrorable && rec.mirrorId),
      color: rec.color || 'blue',
      worldPos: rootLocalToWorld(root, lp, new Vec3()),
    };
  });
  ikSetupState._nextCustomSeq = Math.max(maxSeq + 1, list.length + 1);
  return list;
}

function addCustomMarkerAtWorldPos(worldPt) {
  const bounds = getTargetMeshBounds(ikSetupState.targetRoot);
  const { spanU, spanV } = measureProjectedSpan(bounds, ikSetupState.camRight, ikSetupState.camUp);
  const centerDist = worldPt.clone().sub(ikSetupState.symmetryOrigin).dot(ikSetupState.symmetryNormal);
  const snapCenter = Math.max(0.025, Math.min(spanU, spanV) * 0.035);
  const shouldMirror = Boolean(ikSetupState.mirror && Math.abs(centerDist) > snapCenter);

  const seq = ikSetupState._nextCustomSeq++;
  const basePos = worldPt.clone();
  if (ikSetupState.mirror && !shouldMirror) {
    basePos.addScaledVector(ikSetupState.symmetryNormal, -centerDist);
  }

  const m = {
    id: `custom_${seq}`,
    name: shouldMirror ? `Hueso_${seq}_L` : `Hueso_${seq}`,
    label: shouldMirror ? `Hueso ${seq}` : `Hueso ${seq}`,
    side: shouldMirror ? 'L' : undefined,
    parentId: null,
    mirrorId: null,
    mirrorable: shouldMirror,
    color: 'blue',
    worldPos: basePos,
  };
  ikSetupState.markers.push(m);

  if (shouldMirror) {
    const seqR = ikSetupState._nextCustomSeq++;
    const pairPos = mirrorPointAcrossPlane(
      basePos,
      ikSetupState.symmetryOrigin,
      ikSetupState.symmetryNormal,
      new Vec3()
    );
    const pair = {
      id: `custom_${seqR}`,
      name: `Hueso_${seq}_R`,
      label: `Hueso ${seq}`,
      side: 'R',
      parentId: null,
      mirrorId: m.id,
      mirrorable: true,
      color: 'blue',
      worldPos: pairPos,
    };
    m.mirrorId = pair.id;
    ikSetupState.markers.push(pair);
  }

  ikSetupState.selectedMarkerId = m.id;
  ikSetupState.userEditedMarkers = true;
  syncIkSetupUI();
  setStatus(
    shouldMirror
      ? `Hueso "${m.label}" agregado con espejo. Usa Lápiz para conectar.`
      : `Hueso "${m.label}" agregado. Usa Lápiz para conectar.`
  );
  return m;
}

function connectOrToggleCustomMarkers(fromId, toId) {
  const fromM = getMarkerById(fromId);
  const toM = getMarkerById(toId);
  if (!fromM || !toM || fromId === toId) return { ok: false, reason: 'invalid' };

  const applyMirrorLink = (a, b, connect) => {
    if (!ikSetupState.mirror || !a.mirrorable || !a.mirrorId || !b.mirrorable || !b.mirrorId) return;
    const ma = getMarkerById(a.mirrorId);
    const mb = getMarkerById(b.mirrorId);
    if (!ma || !mb || ma.id === mb.id) return;
    if (!connect) {
      if (mb.parentId === ma.id) mb.parentId = null;
    } else if (!wouldCreateCycle(ma.id, mb.id)) {
      mb.parentId = ma.id;
    }
  };

  if (toM.parentId === fromM.id) {
    toM.parentId = null;
    applyMirrorLink(fromM, toM, false);
    ikSetupState.userEditedMarkers = true;
    setStatus(`Conexión quitada entre ${fromM.label} y ${toM.label}.`);
    return { ok: true, action: 'disconnect' };
  }

  if (wouldCreateCycle(fromM.id, toM.id)) {
    setStatus('No se puede crear un ciclo entre esos huesos.', true);
    return { ok: false, reason: 'cycle' };
  }

  toM.parentId = fromM.id;
  applyMirrorLink(fromM, toM, true);
  ikSetupState.userEditedMarkers = true;
  setStatus(`Conectado: ${fromM.label} → ${toM.label}. Toca otro hueso para seguir la cadena.`);
  return { ok: true, action: 'connect' };
}

export function deleteSelectedCustomMarker() {
  if (!ikSetupState.active || ikSetupState.mode !== 'custom') return false;
  const id = ikSetupState.selectedMarkerId;
  const target = getMarkerById(id);
  if (!target) {
    setStatus('Selecciona primero un hueso para quitar.', true);
    return false;
  }

  const removeIds = new Set([target.id]);
  if (ikSetupState.mirror && target.mirrorable && target.mirrorId) {
    removeIds.add(target.mirrorId);
  } else if (target.mirrorId) {
    const partner = getMarkerById(target.mirrorId);
    if (partner) {
      partner.mirrorId = null;
      partner.mirrorable = false;
    }
  }

  for (const m of ikSetupState.markers) {
    if (m.parentId && removeIds.has(m.parentId)) {
      m.parentId = null;
    }
  }
  ikSetupState.markers = ikSetupState.markers.filter((m) => !removeIds.has(m.id));
  ikSetupState.selectedMarkerId = null;
  if (ikSetupState.connectFromId && removeIds.has(ikSetupState.connectFromId)) {
    ikSetupState.connectFromId = null;
  }
  ikSetupState.userEditedMarkers = true;
  syncIkSetupUI();
  setStatus(`Hueso "${target.label}" eliminado.`);
  return true;
}

export function setIkSetupTool(nextTool) {
  const valid = nextTool === 'add' || nextTool === 'pencil' ? nextTool : 'move';
  ikSetupState.tool = ikSetupState.mode === 'custom' ? valid : 'move';
  if (ikSetupState.tool !== 'pencil') {
    ikSetupState.connectFromId = null;
    ikSetupState.cursorScreen = null;
  }
  if (ikSetupState.active) {
    if (ikSetupState.tool === 'add') {
      setStatus('Agregar hueso: toca en cualquier parte del personaje para colocar un punto.');
    } else if (ikSetupState.tool === 'pencil') {
      setStatus('Lápiz: toca o arrastra de un hueso a otro para conectarlos en cadena IK.');
    } else if (ikSetupState.mode === 'custom') {
      setStatus('Mover: arrastra cualquier hueso para acomodarlo o tócalo para seleccionarlo.');
    }
  }
  syncIkSetupUI();
  return ikSetupState.tool;
}

function extractCustomChains(markers) {
  const byId = new Map(markers.map((m) => [m.id, m]));
  const childrenMap = new Map();
  for (const m of markers) childrenMap.set(m.id, []);
  for (const m of markers) {
    if (m.parentId && byId.has(m.parentId)) {
      childrenMap.get(m.parentId).push(m.id);
    }
  }

  const leaves = markers.filter((m) => (childrenMap.get(m.id)?.length || 0) === 0 && m.parentId && byId.has(m.parentId));
  const chains = [];
  const usedIds = new Set();

  for (let i = 0; i < leaves.length; i++) {
    const leaf = leaves[i];
    const path = [];
    let cur = leaf;
    const guard = new Set();
    while (cur && !guard.has(cur.id)) {
      guard.add(cur.id);
      path.unshift(cur.id);
      const pId = cur.parentId;
      if (!pId || !byId.has(pId)) break;
      const pChildren = childrenMap.get(pId) || [];
      if (pChildren.length > 1) {
        // Incluir el nodo de unión como base fija de esta rama
        path.unshift(pId);
        break;
      }
      cur = byId.get(pId);
    }
    if (path.length >= 3) {
      const key = path.join('>');
      if (usedIds.has(key)) continue;
      usedIds.add(key);
      chains.push({
        id: `custom_chain_${chains.length + 1}`,
        type: path.length >= 4 ? 'fabrik' : 'twoBone',
        ids: path,
      });
    }
  }
  return { chains, childrenMap };
}

function resetSkinnedMeshesToBindPoseForSetup(root) {
  ikSetupState._savedSkinnedPoses.clear();
  if (!root) return;
  const bones = collectRigBones(root);
  if (!bones.length) return;

  const meshes = collectRigMeshes(root).filter((m) => m.isSkinnedMesh && m.skeleton);
  if (!meshes.length) return;

  const meshWorld = new Mat4();
  const bindInv = new Mat4();
  const invBoneInv = new Mat4();
  const curSkin = new Mat4();
  const parentInv = new Mat4();
  const localMat = new Mat4();
  const boneTargets = new Map();
  let needsReset = false;

  for (const sm of meshes) {
    const sk = sm.skeleton;
    sm.updateWorldMatrix(true, false);
    meshWorld.copy(sm.matrixWorld);
    bindInv.copyInverse(sm.bindMatrix);
    for (let i = 0; i < sk.bones.length; i++) {
      const b = sk.bones[i];
      const inv = sk.boneInverses?.[i];
      if (!b || !inv) continue;
      b.updateWorldMatrix(true, false);
      curSkin.multiplyMatrices(b.matrixWorld, inv).multiply(sm.bindMatrix);
      let diff = 0;
      for (let k = 0; k < 16; k++) {
        diff = Math.max(diff, Math.abs(curSkin.elements[k] - meshWorld.elements[k]));
      }
      if (diff > 1e-3) needsReset = true;
      if (!boneTargets.has(b)) {
        invBoneInv.copyInverse(inv);
        boneTargets.set(b, new Mat4().multiplyMatrices(meshWorld, bindInv).multiply(invBoneInv));
      }
    }
  }

  if (!needsReset || !boneTargets.size) return;

  for (const b of boneTargets.keys()) {
    ikSetupState._savedSkinnedPoses.set(b, {
      position: b.position.clone(),
      quaternion: b.quaternion.clone(),
      scale: b.scale.clone(),
    });
  }

  const getDepth = (n) => {
    let d = 0;
    let p = n?.parent;
    while (p) {
      d++;
      p = p.parent;
    }
    return d;
  };
  const sorted = Array.from(boneTargets.keys()).sort((a, b) => getDepth(a) - getDepth(b));
  for (const b of sorted) {
    const tw = boneTargets.get(b);
    if (b.parent) {
      b.parent.updateWorldMatrix(true, false);
      parentInv.copyInverse(b.parent.matrixWorld);
      localMat.multiplyMatrices(parentInv, tw);
    } else {
      localMat.copy(tw);
    }
    localMat.decompose(b.position, b.quaternion, b.scale);
    b.updateMatrixWorld(true, false);
  }
  refreshSkeletonsForRoot(root);
}

function restoreSavedSkinnedPoses(root) {
  if (!ikSetupState._savedSkinnedPoses.size) return;
  for (const [b, pose] of ikSetupState._savedSkinnedPoses.entries()) {
    if (!b || !pose) continue;
    b.position.copy(pose.position);
    b.quaternion.copy(pose.quaternion);
    b.scale.copy(pose.scale);
    b.updateMatrixWorld(true, false);
  }
  ikSetupState._savedSkinnedPoses.clear();
  if (root) refreshSkeletonsForRoot(root);
}

function mirrorPointAcrossPlane(pt, origin, normal, out = new Vec3()) {
  const dx = pt.x - origin.x;
  const dy = pt.y - origin.y;
  const dz = pt.z - origin.z;
  const dist = dx * normal.x + dy * normal.y + dz * normal.z;
  return out.set(
    pt.x - 2 * dist * normal.x,
    pt.y - 2 * dist * normal.y,
    pt.z - 2 * dist * normal.z
  );
}

function unprojectToMarkerPlane(lx, ly, planeOrigin) {
  const cam = viewport.camera;
  if (!cam) return null;
  const { W, H } = getWrapDimensions();
  const ndcX = (lx / W) * 2 - 1;
  const ndcY = -(ly / H) * 2 + 1;
  _raycaster.setFromCamera({ x: ndcX, y: ndcY }, cam);
  const ro = _raycaster.ray.origin;
  const rd = _raycaster.ray.direction;
  const n = ikSetupState.camForward;
  const denom = rd.x * n.x + rd.y * n.y + rd.z * n.z;
  if (Math.abs(denom) < 1e-6) return null;
  const t = ((planeOrigin.x - ro.x) * n.x + (planeOrigin.y - ro.y) * n.y + (planeOrigin.z - ro.z) * n.z) / denom;
  return new Vec3(ro.x + rd.x * t, ro.y + rd.y * t, ro.z + rd.z * t);
}

function pickSetupMarker2D(lx, ly, isTouch = false) {
  const cam = viewport.camera;
  if (!cam || !ikSetupState.markers.length) return null;
  const { W, H } = getWrapDimensions();
  const threshold = isTouch ? 24 : 15;
  const p = { x: 0, y: 0, w: 1 };
  let best = null;
  let bestD2 = threshold * threshold;
  for (const m of ikSetupState.markers) {
    projectPoint(m.worldPos, cam, W, H, p);
    const dx = p.x - lx;
    const dy = p.y - ly;
    const d2 = dx * dx + dy * dy;
    if (d2 <= bestD2) {
      bestD2 = d2;
      best = m;
    }
  }
  return best;
}

function setSceneIsolation(targetRoot, isolate) {
  const s = ikSetupState.snapshot;
  if (!s) return;

  if (isolate) {
    s.userVisibility = sceneStore.userObjects.map((o) => ({ obj: o, visible: o.visible }));
    s.gridVisible = sceneStore.grid ? sceneStore.grid.visible : true;
    s.floorVisible = sceneStore.floor ? sceneStore.floor.visible : true;
    s.skeletonHelpers = [];

    for (const entry of s.userVisibility) {
      if (entry.obj && entry.obj !== targetRoot) {
        entry.obj.visible = false;
      } else if (entry.obj === targetRoot) {
        entry.obj.visible = true;
      }
    }
    if (sceneStore.grid) sceneStore.grid.visible = false;
    if (sceneStore.floor) sceneStore.floor.visible = false;

    viewport.scene?.traverse((n) => {
      if (n.isSkeletonHelper) {
        s.skeletonHelpers.push({ obj: n, visible: n.visible });
        n.visible = false;
      }
    });
  } else {
    if (Array.isArray(s.userVisibility)) {
      for (const entry of s.userVisibility) {
        if (entry.obj) entry.obj.visible = entry.visible;
      }
    }
    if (sceneStore.grid) sceneStore.grid.visible = s.gridVisible;
    if (sceneStore.floor) sceneStore.floor.visible = s.floorVisible;
    if (Array.isArray(s.skeletonHelpers)) {
      for (const entry of s.skeletonHelpers) {
        if (entry.obj) entry.obj.visible = entry.visible;
      }
    }
  }
}

export function isIkSetupActive() {
  return Boolean(ikSetupState.active);
}

export function syncIkSetupUI() {
  const on = Boolean(ikSetupState.active);
  const isCustom = on && ikSetupState.mode === 'custom';
  const shell = typeof document !== 'undefined' ? document.querySelector('.app-shell') : null;
  shell?.classList.toggle('is-ik-setup', on);
  dom.viewportWrap?.classList.toggle('is-ik-setup', on);
  dom.viewportWrap?.classList.toggle('is-ik-tool-add', isCustom && ikSetupState.tool === 'add');
  dom.viewportWrap?.classList.toggle('is-ik-tool-pencil', isCustom && ikSetupState.tool === 'pencil');

  if (dom.rigIkBar) dom.rigIkBar.hidden = !on;
  if (dom.ikViewGizmo) dom.ikViewGizmo.hidden = !on;
  if (on && dom.viewportViewGizmo) dom.viewportViewGizmo.hidden = true;

  if (dom.btnIkMove) {
    dom.btnIkMove.hidden = !isCustom;
    dom.btnIkMove.classList.toggle('is-active', isCustom && ikSetupState.tool === 'move');
    dom.btnIkMove.setAttribute('aria-pressed', isCustom && ikSetupState.tool === 'move' ? 'true' : 'false');
  }
  if (dom.btnIkAdd) {
    dom.btnIkAdd.hidden = !isCustom;
    dom.btnIkAdd.classList.toggle('is-active', isCustom && ikSetupState.tool === 'add');
    dom.btnIkAdd.setAttribute('aria-pressed', isCustom && ikSetupState.tool === 'add' ? 'true' : 'false');
  }
  if (dom.btnIkPencil) {
    dom.btnIkPencil.hidden = !isCustom;
    dom.btnIkPencil.classList.toggle('is-active', isCustom && ikSetupState.tool === 'pencil');
    dom.btnIkPencil.setAttribute('aria-pressed', isCustom && ikSetupState.tool === 'pencil' ? 'true' : 'false');
  }
  if (dom.btnIkDelete) {
    dom.btnIkDelete.hidden = !isCustom;
    dom.btnIkDelete.disabled = !isCustom || !getMarkerById(ikSetupState.selectedMarkerId);
  }

  if (dom.btnIkMirror) {
    dom.btnIkMirror.classList.toggle('is-active', Boolean(ikSetupState.mirror));
    dom.btnIkMirror.setAttribute('aria-pressed', ikSetupState.mirror ? 'true' : 'false');
  }
  if (on && dom.rigOverlay) {
    dom.rigOverlay.hidden = false;
  }
  if (on && viewport.gizmo) {
    viewport.gizmo.enabled = false;
    viewport.gizmo.visible = false;
  }
  if (on) {
    renderIkViewGizmo();
  }
}

export function toggleIkSetupMirror() {
  ikSetupState.mirror = !ikSetupState.mirror;
  if (ikSetupState.mirror && ikSetupState.active) {
    // Re-sincronizar puntos reflejables respecto al eje actual si no estaban emparejados
    setStatus(
      ikSetupState.mode === 'custom'
        ? 'Espejo IK activado: los huesos nuevos y conectados se reflejarán.'
        : 'Espejo IK activado (no afecta a espalda ni cabeza).'
    );
  } else if (ikSetupState.active) {
    setStatus('Espejo IK desactivado.');
  }
  syncIkSetupUI();
  return ikSetupState.mirror;
}

export function enterIkSetupMode(targetRoot, opts = {}) {
  const template = opts?.template === 'custom' || opts?.template === 'chain' ? opts.template : 'humanoid';
  const mode = template === 'humanoid' ? 'humanoid' : 'custom';

  const meshes = targetRoot ? collectRigMeshes(targetRoot) : [];
  if ((!targetRoot || !meshes.length) && !viewport.isLayoutEditor) {
    setStatus(
      !targetRoot
        ? 'No hay ningún modelo válido para configurar IK.'
        : 'Selecciona un modelo con malla 3D para configurar el esqueleto IK.',
      true
    );
    return false;
  }

  bindIkSetupEvents();

  // Capturar snapshot completo antes de aislar
  const prevCam = viewport.camera;
  const ctrl = viewport.controls;
  ikSetupState.snapshot = {
    prevAppMode: viewport.appMode || 'pose',
    prevSelected: sceneStore.selected,
    prevSelectedList: sceneStore.selectedList ? sceneStore.selectedList.slice() : [],
    prevCamera: prevCam,
    prevOrthoHalfH: viewport.orthoHalfH,
    prevOrthoBounds: viewport.orthoCam
      ? {
          left: viewport.orthoCam.left,
          right: viewport.orthoCam.right,
          top: viewport.orthoCam.top,
          bottom: viewport.orthoCam.bottom,
        }
      : null,
    prevTarget: ctrl ? ctrl.target.clone() : new Vec3(),
    prevRadius: ctrl ? ctrl.radius : 10,
    prevTheta: ctrl ? ctrl.theta : 0,
    prevPhi: ctrl ? ctrl.phi : Math.PI * 0.35,
    prevEnableRotate: ctrl ? ctrl.enableRotate : true,
    prevEnablePan: ctrl ? ctrl.enablePan : true,
    prevEnableZoom: ctrl ? ctrl.enableZoom : true,
    prevEnableDamping: ctrl ? ctrl.enableDamping : true,
  };

  ikSetupState.active = true;
  ikSetupState.mode = mode;
  ikSetupState.tool = template === 'custom' ? 'add' : 'move';
  ikSetupState.targetRoot = meshes.length ? targetRoot : null;
  ikSetupState.dragMarkerId = null;
  ikSetupState.hoverMarkerId = null;
  ikSetupState.selectedMarkerId = null;
  ikSetupState.connectFromId = null;
  ikSetupState.cursorScreen = null;
  ikSetupState._pencilPointerId = null;
  ikSetupState._pencilDragStartId = null;
  ikSetupState._pencilMoved = false;
  ikSetupState._nextCustomSeq = 1;
  ikSetupState.userEditedMarkers = false;
  ikSetupState.mirror = mode === 'custom'
    ? targetRoot?.userData?.ikRig?.kind === 'custom'
      ? targetRoot.userData.ikRig.mirror !== false
      : false
    : targetRoot?.userData?.ikRig?.mirror !== false;
  viewport._leRigSubmode = 'ik';

  if (ikSetupState.targetRoot && !viewport.isLayoutEditor) {
    resetSkinnedMeshesToBindPoseForSetup(ikSetupState.targetRoot);
    setSceneIsolation(ikSetupState.targetRoot, true);
  }

  rig.active = true;
  rig.rigger.setBoneTool(false, viewport.scene);
  rig.rigger.setWeightPaint(false, null, viewport.scene);
  rig.rigger.setEnabled(false);

  if (ikSetupState.targetRoot && !viewport.isLayoutEditor) {
    if (ctrl) {
      ctrl.enabled = true;
      ctrl.enableDamping = false;
    }
    frameOrthoCameraToTarget(0, Math.PI * 0.5);
    if (viewport.gizmo) {
      viewport.gizmo.camera = viewport.orthoCam;
    }
    if (mode === 'custom') {
      const loadedCustom = template === 'custom' ? loadCustomMarkersFromExistingRig(ikSetupState.targetRoot) : null;
      if (loadedCustom) {
        ikSetupState.markers = loadedCustom;
        ikSetupState.tool = 'move';
        ikSetupState.userEditedMarkers = true;
      } else if (template === 'chain') {
        ikSetupState.markers = buildChainStarterMarkersInCurrentView();
        ikSetupState.tool = 'move';
        ikSetupState.userEditedMarkers = false;
      } else {
        ikSetupState.markers = [];
        ikSetupState.tool = 'add';
        ikSetupState.userEditedMarkers = false;
      }
    } else {
      const loaded = loadMarkersFromExistingRig(ikSetupState.targetRoot);
      ikSetupState.markers = loaded || buildTemplateMarkersInCurrentView();
      ikSetupState.userEditedMarkers = Boolean(loaded);
    }
  } else {
    ikSetupState.markers = [];
  }

  syncAppModeUI('esqueleto');
  if (dom.rigToolBar) dom.rigToolBar.hidden = true;
  if (dom.rigWeightsBar) dom.rigWeightsBar.hidden = true;
  syncIkSetupUI();
  resizeRenderer();

  if (!viewport.isLayoutEditor) {
    if (mode === 'custom') {
      setStatus(
        template === 'chain'
          ? 'Cadena IK lista: acomoda los huesos, agrega más con Hueso o conéctalos con Lápiz.'
          : 'IK personalizado: toca la malla para agregar huesos y usa Lápiz para conectarlos.'
      );
    } else {
      setStatus('Modo IK 2D: acomoda los puntos sobre tu personaje y pulsa Aceptar.');
    }
  }
  return true;
}

function exitIkSetupCommon({ restorePose = false } = {}) {
  const root = ikSetupState.targetRoot;
  const s = ikSetupState.snapshot;
  if (restorePose && root) {
    restoreSavedSkinnedPoses(root);
  } else {
    ikSetupState._savedSkinnedPoses.clear();
  }

  setSceneIsolation(root, false);

  ikSetupState.active = false;
  ikSetupState.mode = 'humanoid';
  ikSetupState.tool = 'move';
  ikSetupState.dragMarkerId = null;
  ikSetupState.hoverMarkerId = null;
  ikSetupState.selectedMarkerId = null;
  ikSetupState.connectFromId = null;
  ikSetupState.cursorScreen = null;
  ikSetupState._dragPointerId = null;
  ikSetupState._pencilPointerId = null;
  ikSetupState._pencilDragStartId = null;
  ikSetupState._pencilMoved = false;
  ikSetupState._gizmoPtrId = null;

  if (s) {
    if (viewport.orthoCam && s.prevOrthoBounds) {
      viewport.orthoHalfH = s.prevOrthoHalfH;
      viewport.orthoCam.left = s.prevOrthoBounds.left;
      viewport.orthoCam.right = s.prevOrthoBounds.right;
      viewport.orthoCam.top = s.prevOrthoBounds.top;
      viewport.orthoCam.bottom = s.prevOrthoBounds.bottom;
      viewport.orthoCam.updateProjection();
    }
    const targetCam = s.prevCamera || viewport.perspCam;
    viewport.camera = targetCam;
    if (viewport.controls) {
      viewport.controls.camera = targetCam;
      viewport.controls.target.copy(s.prevTarget);
      viewport.controls.radius = s.prevRadius;
      viewport.controls.theta = s.prevTheta;
      viewport.controls.phi = s.prevPhi;
      viewport.controls._dTheta = 0;
      viewport.controls._dPhi = 0;
      viewport.controls.enableRotate = s.prevEnableRotate;
      viewport.controls.enablePan = s.prevEnablePan;
      viewport.controls.enableZoom = s.prevEnableZoom;
      viewport.controls.enableDamping = s.prevEnableDamping;
      viewport.controls.enabled = true;
      viewport.controls.update();
    }
    if (viewport.gizmo && targetCam) {
      viewport.gizmo.camera = targetCam;
    }
  }

  ikSetupState.snapshot = null;
  ikSetupState.targetRoot = null;
  ikSetupState.markers = [];

  if (dom.rigOverlay) {
    const c = dom.rigOverlay.getContext('2d');
    if (c) c.clearRect(0, 0, dom.rigOverlay.width, dom.rigOverlay.height);
  }
  syncIkSetupUI();
  resizeRenderer();
}

export function cancelIkSetupMode({ stayInRigMode = false } = {}) {
  if (!ikSetupState.active) return false;
  const prevAppMode = ikSetupState.snapshot?.prevAppMode || 'pose';
  const prevSelected = ikSetupState.snapshot?.prevSelected;
  const prevList = ikSetupState.snapshot?.prevSelectedList || [];

  exitIkSetupCommon({ restorePose: true });

  if (!stayInRigMode) {
    viewport._leRigSubmode = null;
    rig.active = false;
    rig.rigger.setEnabled(false);
  }

  if (prevSelected && isInScene(prevSelected)) {
    sceneStore.selected = prevSelected;
    sceneStore.selectedList = prevList.length ? prevList : [prevSelected];
  }
  if (viewport.gizmo) {
    viewport.gizmo.attach(sceneStore.selectedList.length ? sceneStore.selectedList : sceneStore.selected);
    viewport.gizmo.enabled = !viewport.isLayoutEditor;
    viewport.gizmo.visible = Boolean(sceneStore.selected);
  }

  if (!stayInRigMode) {
    const fallbackMode = prevAppMode === 'esqueleto' ? 'pose' : prevAppMode;
    syncAppModeUI(fallbackMode);
  }
  syncSelectedUI();
  syncGizmoXyzPanel();
  renderObjectList();
  if (!stayInRigMode) {
    setStatus('Configuración IK cancelada.');
  }
  return true;
}

function nearestMeshDepthForPoint(worldPt, meshes, camForward) {
  let bestD2 = Infinity;
  let bestDepth = worldPt.dot(camForward);
  const v = new Vec3();
  for (const m of meshes) {
    const pos = m?.geometry?.attributes?.position;
    if (!pos || !pos.count) continue;
    m.updateWorldMatrix(true, false);
    const e = m.matrixWorld.elements;
    const arr = pos.array;
    const step = pos.count > 8000 ? Math.ceil(pos.count / 8000) : 1;
    for (let i = 0; i < pos.count; i += step) {
      const o = i * 3;
      const lx = arr[o];
      const ly = arr[o + 1];
      const lz = arr[o + 2];
      v.set(
        e[0] * lx + e[4] * ly + e[8] * lz + e[12],
        e[1] * lx + e[5] * ly + e[9] * lz + e[13],
        e[2] * lx + e[6] * ly + e[10] * lz + e[14]
      );
      const d2 = v.distanceToSquared(worldPt);
      if (d2 < bestD2) {
        bestD2 = d2;
        bestDepth = v.dot(camForward);
      }
    }
  }
  const curDepth = worldPt.dot(camForward);
  return worldPt.clone().addScaledVector(camForward, bestDepth - curDepth);
}

function handleReplaceRootInStore(oldObj, newObj) {
  const uIdx = sceneStore.userObjects.indexOf(oldObj);
  if (uIdx >= 0) sceneStore.userObjects[uIdx] = newObj;
  if (sceneStore.spinObjects.has(oldObj)) {
    sceneStore.spinObjects.delete(oldObj);
    sceneStore.spinObjects.add(newObj);
  }
  markUserNode(newObj);
}

function snapshotBoneStates(root) {
  const bones = collectRigBones(root);
  return bones.map((b) => ({
    bone: b,
    parent: b.parent,
    index: b.parent ? b.parent.children.indexOf(b) : -1,
    position: b.position.clone(),
    quaternion: b.quaternion.clone(),
    scale: b.scale.clone(),
    length: b.length,
    userData: b.userData ? { ...b.userData } : {},
  }));
}

function restoreBoneSnapshots(list) {
  if (!Array.isArray(list)) return;
  for (const st of list) {
    if (st.bone.parent && st.bone.parent !== st.parent) {
      st.bone.removeFromParent();
    }
  }
  for (const st of list) {
    const b = st.bone;
    if (st.parent) {
      if (!st.parent.children.includes(b)) {
        const at = st.index >= 0 ? Math.min(st.index, st.parent.children.length) : st.parent.children.length;
        st.parent.children.splice(at, 0, b);
      }
      b.parent = st.parent;
    }
    b.position.copy(st.position);
    b.quaternion.copy(st.quaternion);
    b.scale.copy(st.scale);
    b.length = st.length;
    b.userData = { ...st.userData };
    b.updateMatrixWorld(true, false);
  }
}

export function acceptIkSetupMode() {
  if (!ikSetupState.active || !ikSetupState.targetRoot) return false;

  const targetRoot = ikSetupState.targetRoot;
  const cam = viewport.camera;
  const meshes = collectRigMeshes(targetRoot);
  if (!meshes.length || !cam) {
    setStatus('No hay mallas válidas en este modelo para fijar el IK.', true);
    return false;
  }

  cam.updateMatrixWorld(true, true);
  const { W, H } = getWrapDimensions();
  const { right, up, forward } = getCameraBasis(cam);
  const towardCam = forward.clone().multiplyScalar(-1).normalize();

  const isCustom = ikSetupState.mode === 'custom';
  if (isCustom && !ikSetupState.markers.length) {
    setStatus('Agrega al menos un hueso antes de aceptar.', true);
    return false;
  }

  // 1) Calcular profundidad con Imán para centrar cada hueso dentro de la malla
  const worldPts = new Map();
  const ptScreen = { x: 0, y: 0, w: 1 };
  for (const marker of ikSetupState.markers) {
    projectPoint(marker.worldPos, cam, W, H, ptScreen);
    const ndcX = (ptScreen.x / W) * 2 - 1;
    const ndcY = -(ptScreen.y / H) * 2 + 1;
    const hit = pickRigSurface(cam, ndcX, ndcY, meshes, { magnet: true });
    if (hit && hit.point) {
      worldPts.set(marker.id, hit.point.clone());
    } else {
      worldPts.set(marker.id, nearestMeshDepthForPoint(marker.worldPos, meshes, forward));
    }
  }

  // 2) Capturar estado previo completo para Undo/Redo
  const prevSnapshots = snapshotBoneStates(targetRoot);
  const prevIkRig = targetRoot.userData?.ikRig
    ? {
        ...targetRoot.userData.ikRig,
        chains: Array.isArray(targetRoot.userData.ikRig.chains)
          ? targetRoot.userData.ikRig.chains.map((c) => ({ ...c }))
          : [],
        markers: Array.isArray(targetRoot.userData.ikRig.markers)
          ? targetRoot.userData.ikRig.markers.map((m) => ({ ...m, localPos: Array.isArray(m.localPos) ? m.localPos.slice() : [0, 0, 0] }))
          : [],
      }
    : null;
  const prevSelected = ikSetupState.snapshot?.prevSelected || targetRoot;

  // Preservar huesos FK añadidos por el usuario encima de huesos IK (ej. dedos en Muñeca_L/R)
  const preservedFkChildren = [];
  const oldBones = collectRigBones(targetRoot);
  for (const b of oldBones) {
    if (!isIkBone(b) && b.parent && isIkBone(b.parent)) {
      b.updateWorldMatrix(true, false);
      b.matrixWorld.decompose(_vA, _qA, _vB);
      preservedFkChildren.push({
        bone: b,
        parentIkName: b.parent.name,
        worldPos: _vA.clone(),
        worldQuat: _qA.clone(),
      });
    }
  }
  for (const entry of preservedFkChildren) {
    entry.bone.removeFromParent();
  }
  for (const b of oldBones) {
    if (b.parent && !preservedFkChildren.some((e) => e.bone === b)) {
      b.removeFromParent();
    }
  }

  // 3) Construir jerarquía de huesos (Personalizado vs Humanoide)
  const boneById = new Map();
  const boneByName = new Map();
  const ikBones = [];
  let chains = [];
  let fallbackFkParent = null;

  if (isCustom) {
    const markerById = new Map(ikSetupState.markers.map((m) => [m.id, m]));
    const { chains: rawChains, childrenMap } = extractCustomChains(ikSetupState.markers);

    for (const m of ikSetupState.markers) {
      const bone = new Bone();
      bone.name = m.name || m.label || m.id;
      const role = getCustomMarkerRole(m);
      bone.userData = {
        rigType: 'ik',
        ikId: m.id,
        ikRole: role === 'effector' ? 'effector' : role === 'root' ? 'customRoot' : role === 'mid' ? 'customMid' : 'customBone',
        ikSide: m.side || null,
        ikChainId: null,
        ikColor: role === 'effector' ? 'orange' : role === 'mid' ? 'red' : 'blue',
      };
      boneById.set(m.id, bone);
      boneByName.set(bone.name, bone);
      ikBones.push(bone);
    }

    for (const m of ikSetupState.markers) {
      const bone = boneById.get(m.id);
      if (m.parentId && boneById.has(m.parentId)) {
        boneById.get(m.parentId).add(bone);
      } else {
        targetRoot.add(bone);
      }
    }

    // Asignar roles de cadena detectada (priorizar sin pisar el rol de nodos unión con varias ramas)
    for (const rc of rawChains) {
      const isMulti = rc.type === 'fabrik';
      for (let i = 0; i < rc.ids.length; i++) {
        const mid = rc.ids[i];
        const b = boneById.get(mid);
        if (!b) continue;
        const isHub = (childrenMap.get(mid)?.length || 0) > 1;
        if (!b.userData.ikChainId) b.userData.ikChainId = rc.id;
        if (i === rc.ids.length - 1) {
          b.userData.ikRole = 'effector';
          b.userData.ikColor = 'orange';
        } else if (!isHub) {
          if (isMulti) {
            b.userData.ikRole = i === 0 ? 'customRoot' : 'customMid';
            b.userData.ikColor = i === 0 ? 'blue' : 'red';
          } else {
            b.userData.ikRole = i === 0 ? 'upper' : 'pole';
            b.userData.ikColor = i === 0 ? 'orange' : 'red';
          }
        }
      }
    }

    // Orientar padres antes que hijos
    const getDepth = (m) => {
      let d = 0;
      let cur = m;
      const seen = new Set();
      while (cur && cur.parentId && markerById.has(cur.parentId) && !seen.has(cur.id)) {
        seen.add(cur.id);
        d++;
        cur = markerById.get(cur.parentId);
      }
      return d;
    };
    const orderedMarkers = ikSetupState.markers.slice().sort((a, b) => getDepth(a) - getDepth(b));
    for (const m of orderedMarkers) {
      const bone = boneById.get(m.id);
      const pos = worldPts.get(m.id) || m.worldPos;
      const kids = childrenMap.get(m.id) || [];
      let tip = null;
      if (kids.length > 0) {
        const firstKidPos = worldPts.get(kids[0]);
        if (firstKidPos && firstKidPos.distanceToSquared(pos) > 1e-6) {
          tip = firstKidPos;
        }
      } else if (m.parentId && worldPts.has(m.parentId)) {
        const pPos = worldPts.get(m.parentId);
        const dir = pos.clone().sub(pPos);
        const len = dir.length();
        if (len > 1e-4) {
          tip = pos.clone().addScaledVector(dir.normalize(), Math.max(0.08, len * 0.45));
        }
      }
      if (!tip) {
        tip = pos.clone().addScaledVector(up, 0.16);
      }
      orientBoneWorld(bone, pos, tip);
    }

    fallbackFkParent = ikBones[0] || null;
  } else {
    for (const def of IK_TEMPLATE_JOINTS) {
      const bone = new Bone();
      bone.name = def.name;
      bone.userData = {
        rigType: 'ik',
        ikId: def.id,
        ikRole: def.role,
        ikSide: def.side || null,
        ikChainId: def.chainId || null,
        ikColor: def.color,
      };
      boneById.set(def.id, bone);
      boneByName.set(def.name, bone);
      ikBones.push(bone);
    }

    const pelvis = boneById.get('pelvis');
    const spine = boneById.get('spine');
    const chest = boneById.get('chest');
    const head = boneById.get('head');
    const shoulderL = boneById.get('shoulder_L');
    const elbowL = boneById.get('elbow_L');
    const wristL = boneById.get('wrist_L');
    const shoulderR = boneById.get('shoulder_R');
    const elbowR = boneById.get('elbow_R');
    const wristR = boneById.get('wrist_R');
    const hipL = boneById.get('hip_L');
    const kneeL = boneById.get('knee_L');
    const footL = boneById.get('foot_L');
    const hipR = boneById.get('hip_R');
    const kneeR = boneById.get('knee_R');
    const footR = boneById.get('foot_R');

    targetRoot.add(pelvis);
    pelvis.add(spine);
    spine.add(chest);
    chest.add(head);
    chest.add(shoulderL);
    shoulderL.add(elbowL);
    elbowL.add(wristL);
    chest.add(shoulderR);
    shoulderR.add(elbowR);
    elbowR.add(wristR);
    pelvis.add(hipL);
    hipL.add(kneeL);
    kneeL.add(footL);
    pelvis.add(hipR);
    hipR.add(kneeR);
    kneeR.add(footR);

    const pOf = (id) => worldPts.get(id);

    // Orientar padres antes que hijos
    orientBoneWorld(pelvis, pOf('pelvis'), pOf('spine'));
    orientBoneWorld(spine, pOf('spine'), pOf('chest'));
    orientBoneWorld(chest, pOf('chest'), pOf('head'));

    const torsoSpan = Math.max(0.12, pOf('chest').distanceTo(pOf('head')));
    const headTip = pOf('head').clone().addScaledVector(up, torsoSpan * 0.55);
    orientBoneWorld(head, pOf('head'), headTip);

    const orientLimb = (upperB, midB, endB, uPos, mPos, ePos, isFoot = false) => {
      orientBoneWorld(upperB, uPos, mPos);
      orientBoneWorld(midB, mPos, ePos);
      const forearmLen = Math.max(0.08, mPos.distanceTo(ePos));
      if (isFoot) {
        const fTip = ePos.clone().addScaledVector(towardCam, forearmLen * 0.35);
        orientBoneWorld(endB, ePos, fTip);
      } else {
        const dir = ePos.clone().sub(mPos);
        if (dir.lengthSq() < 1e-6) dir.copy(right);
        else dir.normalize();
        const hTip = ePos.clone().addScaledVector(dir, forearmLen * 0.32);
        orientBoneWorld(endB, ePos, hTip);
      }
    };

    orientLimb(shoulderL, elbowL, wristL, pOf('shoulder_L'), pOf('elbow_L'), pOf('wrist_L'), false);
    orientLimb(shoulderR, elbowR, wristR, pOf('shoulder_R'), pOf('elbow_R'), pOf('wrist_R'), false);
    orientLimb(hipL, kneeL, footL, pOf('hip_L'), pOf('knee_L'), pOf('foot_L'), true);
    orientLimb(hipR, kneeR, footR, pOf('hip_R'), pOf('knee_R'), pOf('foot_R'), true);

    fallbackFkParent = wristL;
  }

  // Re-conectar huesos FK hijos preservados (ej. dedos)
  const extraFkBones = [];
  for (const entry of preservedFkChildren) {
    const newParent = boneByName.get(entry.parentIkName) || fallbackFkParent;
    if (!newParent) continue;
    newParent.add(entry.bone);
    newParent.updateWorldMatrix(true, false);
    const invP = _invMat.copyInverse(newParent.matrixWorld);
    entry.bone.position.copy(entry.worldPos).applyMatrix4(invP);
    newParent.matrixWorld.decompose(_vB, _qA, _vC);
    _qA.normalize().invert();
    entry.bone.quaternion.copy(_qA).multiply(entry.worldQuat).normalize();
    entry.bone.updateMatrixWorld(true, true);
    entry.bone.traverse((n) => {
      if (n.isBone && !extraFkBones.includes(n)) extraFkBones.push(n);
    });
  }

  const allOrderedBones = [...ikBones, ...extraFkBones];

  // 4) Fijar piel automáticamente a la malla
  const bindRes = bindMeshesToSkeleton(meshes, allOrderedBones, {
    scene: viewport.scene,
    onReplaceMesh: handleReplaceRootInStore,
  });

  if (!bindRes.ok) {
    restoreBoneSnapshots(prevSnapshots);
    setStatus('No se pudieron calcular los pesos del esqueleto IK.', true);
    return false;
  }

  const finalRoot = bindRes.replaceMap.get(targetRoot) || targetRoot;
  markUserNode(finalRoot);

  // 5) Construir las cadenas IK y guardar marcadores en espacio local
  if (isCustom) {
    const { chains: rawChains } = extractCustomChains(ikSetupState.markers);
    chains = [];
    for (const rc of rawChains) {
      const cBones = rc.ids.map((id) => boneById.get(id)).filter(Boolean);
      if (cBones.length < 3) continue;
      if (rc.type === 'fabrik') {
        const ch = createMultiBoneChainData(rc.id, cBones, finalRoot);
        if (ch) chains.push(ch);
      } else {
        chains.push(
          createTwoBoneChainData(rc.id, cBones[0], cBones[1], cBones[2], finalRoot, {
            defaultPoleDir: towardCam.clone().normalize(),
          })
        );
      }
    }
  } else {
    const armPoleDir = towardCam.clone().multiplyScalar(-1).normalize();
    const legPoleDir = towardCam.clone().normalize();
    chains = IK_CHAIN_DEFS.map((cDef) => {
      const upper = boneById.get(cDef.upperId);
      const mid = boneById.get(cDef.midId);
      const end = boneById.get(cDef.endId);
      const defaultPoleDir = cDef.id.startsWith('leg') ? legPoleDir : armPoleDir;
      return createTwoBoneChainData(cDef.id, upper, mid, end, finalRoot, {
        defaultPoleZ: cDef.defaultPoleZ,
        defaultPoleDir,
      });
    });
  }

  const markersLocal = ikSetupState.markers.map((m) => {
    const finalW = worldPts.get(m.id) || m.worldPos;
    const lp = worldToRootLocal(finalRoot, finalW, new Vec3());
    const entry = {
      id: m.id,
      localPos: [lp.x, lp.y, lp.z],
    };
    if (isCustom) {
      entry.name = m.name;
      entry.label = m.label;
      entry.parentId = m.parentId || null;
      entry.mirrorId = m.mirrorId || null;
      entry.mirrorable = Boolean(m.mirrorable);
      entry.color = m.color || 'blue';
    }
    return entry;
  });

  const nextIkRig = {
    version: isCustom ? 2 : 1,
    ...(isCustom ? { kind: 'custom' } : {}),
    mirror: Boolean(ikSetupState.mirror),
    chains,
    markers: markersLocal,
  };
  if (!finalRoot.userData) finalRoot.userData = {};
  finalRoot.userData.ikRig = nextIkRig;

  const afterSnapshots = snapshotBoneStates(finalRoot);

  // Salir del modo aislado y entrar a modo pose/General con Mover activo
  exitIkSetupCommon({ restorePose: false });
  rig.active = false;
  rig.rigger.setEnabled(false);

  SkeletonHelper.invalidateScene(viewport.scene, {
    gizmo: viewport.gizmo,
    picker: viewport.picker,
    mixer: sceneStore.mixer,
  });

  const nextSelected = bindRes.primarySkinned || finalRoot;
  sceneStore.selected = nextSelected;
  sceneStore.selectedList = [nextSelected];

  if (viewport.gizmo) {
    viewport.gizmo.attach(nextSelected);
    viewport.gizmo.setMode('translate');
    document.querySelectorAll('.seg-btn[data-mode]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.mode === 'translate');
    });
    viewport.gizmo.enabled = !viewport.isLayoutEditor;
    viewport.gizmo.visible = true;
  }

  history.push({
    type: 'rigIkSetup',
    label: 'Configurar esqueleto IK',
    undo: () => {
      bindRes.undo();
      const restoredRoot = bindRes.replaceMap.has(targetRoot) ? targetRoot : finalRoot;
      for (const b of afterSnapshots) {
        if (b.bone.parent && !prevSnapshots.some((p) => p.bone === b.bone)) {
          b.bone.removeFromParent();
        }
      }
      restoreBoneSnapshots(prevSnapshots);
      if (restoredRoot.userData) {
        if (prevIkRig) restoredRoot.userData.ikRig = prevIkRig;
        else delete restoredRoot.userData.ikRig;
      }
      SkeletonHelper.invalidateScene(viewport.scene, {
        gizmo: viewport.gizmo,
        picker: viewport.picker,
        mixer: sceneStore.mixer,
      });
      if (prevSelected && isInScene(prevSelected)) {
        sceneStore.selected = prevSelected;
        sceneStore.selectedList = [prevSelected];
      } else {
        sceneStore.selected = restoredRoot;
        sceneStore.selectedList = [restoredRoot];
      }
      if (viewport.gizmo) {
        viewport.gizmo.attach(sceneStore.selectedList);
      }
      syncSelectedUI();
      syncGizmoXyzPanel();
      renderObjectList();
    },
    redo: () => {
      for (const st of prevSnapshots) {
        if (st.bone.parent && !afterSnapshots.some((a) => a.bone === st.bone)) {
          st.bone.removeFromParent();
        }
      }
      restoreBoneSnapshots(afterSnapshots);
      bindRes.redo();
      if (!finalRoot.userData) finalRoot.userData = {};
      finalRoot.userData.ikRig = nextIkRig;
      SkeletonHelper.invalidateScene(viewport.scene, {
        gizmo: viewport.gizmo,
        picker: viewport.picker,
        mixer: sceneStore.mixer,
      });
      sceneStore.selected = nextSelected;
      sceneStore.selectedList = [nextSelected];
      if (viewport.gizmo) {
        viewport.gizmo.attach(sceneStore.selectedList);
        viewport.gizmo.setMode('translate');
      }
      syncSelectedUI();
      syncGizmoXyzPanel();
      renderObjectList();
    },
  });

  syncAppModeUI('pose');
  syncGizmoSpaceUI(viewport.gizmo?.space || 'local');
  syncSelectedUI();
  syncGizmoXyzPanel();
  renderObjectList();
  setStatus(
    isCustom
      ? (chains.length
          ? `Esqueleto IK personalizado fijado (${chains.length} cadena${chains.length === 1 ? '' : 's'}). Mueve la punta para doblar.`
          : 'Esqueleto personalizado fijado a la malla.')
      : 'Esqueleto IK fijado a la malla. Toca muñecas, pies, codos o rodillas para posar.'
  );
  return true;
}

export function renderIkSetupOverlay(camera) {
  if (!ikSetupState.active || !dom.rigOverlay || !camera) return false;
  const canvas = dom.rigOverlay;
  const wrap = dom.viewportWrap;
  const W = Math.max(1, wrap?.clientWidth || canvas.clientWidth || 1);
  const H = Math.max(1, wrap?.clientHeight || canvas.clientHeight || 1);
  const dpr = Math.min(2, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
  if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
  }
  const c = canvas.getContext('2d');
  if (!c) return false;

  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, W, H);

  camera.updateMatrixWorld(true, false);

  // 1) Línea vertical divisoria de espejo (cuando Espejo está activo)
  if (ikSetupState.mirror) {
    const pCenter = { x: 0, y: 0, w: 1 };
    const pUp = { x: 0, y: 0, w: 1 };
    const topPt = ikSetupState.symmetryOrigin.clone().add(ikSetupState.camUp);
    projectPoint(ikSetupState.symmetryOrigin, camera, W, H, pCenter);
    projectPoint(topPt, camera, W, H, pUp);

    let dx = pUp.x - pCenter.x;
    let dy = pUp.y - pCenter.y;
    const len = Math.hypot(dx, dy);
    if (len < 1e-4) {
      dx = 0;
      dy = -1;
    } else {
      dx /= len;
      dy /= len;
    }
    const ext = Math.max(W, H) * 1.5;

    c.save();
    c.beginPath();
    c.setLineDash([7, 6]);
    c.lineWidth = 1.6;
    c.strokeStyle = 'rgba(245, 158, 11, 0.72)';
    c.moveTo(pCenter.x - dx * ext, pCenter.y - dy * ext);
    c.lineTo(pCenter.x + dx * ext, pCenter.y + dy * ext);
    c.stroke();
    c.restore();
  }

  // 2) Proyectar todos los marcadores IK
  const projById = new Map();
  for (const m of ikSetupState.markers) {
    const out = { x: 0, y: 0, w: 1 };
    projectPoint(m.worldPos, camera, W, H, out);
    projById.set(m.id, out);
  }

  // Guías de conectividad (humanoide o personalizado con flechas direccionales)
  const isCustom = ikSetupState.mode === 'custom';
  if (isCustom) {
    c.save();
    for (const m of ikSetupState.markers) {
      if (!m.parentId) continue;
      const a = projById.get(m.parentId);
      const b = projById.get(m.id);
      if (!a || !b) continue;
      c.beginPath();
      c.lineWidth = 2.4;
      c.strokeStyle = 'rgba(226, 232, 240, 0.72)';
      c.moveTo(a.x, a.y);
      c.lineTo(b.x, b.y);
      c.stroke();

      // Pequeña flecha de dirección padre -> hijo
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy);
      if (len > 22) {
        const ux = dx / len;
        const uy = dy / len;
        const tipX = a.x + dx * 0.62;
        const tipY = a.y + dy * 0.62;
        c.beginPath();
        c.fillStyle = 'rgba(56, 189, 248, 0.92)';
        c.moveTo(tipX + ux * 5, tipY + uy * 5);
        c.lineTo(tipX - ux * 4 - uy * 4.2, tipY - uy * 4 + ux * 4.2);
        c.lineTo(tipX - ux * 4 + uy * 4.2, tipY - uy * 4 - ux * 4.2);
        c.closePath();
        c.fill();
      }
    }

    // Vista previa elástica al conectar con Lápiz
    if (ikSetupState.tool === 'pencil' && ikSetupState.connectFromId && ikSetupState.cursorScreen) {
      const fromPt = projById.get(ikSetupState.connectFromId);
      const hoverTarget = ikSetupState.hoverMarkerId && ikSetupState.hoverMarkerId !== ikSetupState.connectFromId
        ? projById.get(ikSetupState.hoverMarkerId)
        : null;
      const endPt = hoverTarget || ikSetupState.cursorScreen;
      if (fromPt && endPt) {
        c.beginPath();
        c.setLineDash([6, 5]);
        c.lineWidth = 2.2;
        c.strokeStyle = hoverTarget ? '#38bdf8' : 'rgba(250, 204, 21, 0.88)';
        c.moveTo(fromPt.x, fromPt.y);
        c.lineTo(endPt.x, endPt.y);
        c.stroke();
      }
    }
    c.restore();

    if (!ikSetupState.markers.length) {
      c.save();
      c.font = '600 13px "Plus Jakarta Sans", system-ui, sans-serif';
      const msg = 'Toca la malla para agregar huesos y usa Lápiz para conectarlos';
      const tw = c.measureText(msg).width;
      const bw = Math.min(W - 24, tw + 28);
      const bh = 36;
      const bx = (W - bw) * 0.5;
      const by = H * 0.5 - bh * 0.5;
      c.fillStyle = 'rgba(10, 14, 22, 0.82)';
      c.strokeStyle = 'rgba(56, 189, 248, 0.45)';
      c.lineWidth = 1.2;
      c.beginPath();
      if (typeof c.roundRect === 'function') c.roundRect(bx, by, bw, bh, 10);
      else c.rect(bx, by, bw, bh);
      c.fill();
      c.stroke();
      c.fillStyle = '#e2e8f0';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(msg, W * 0.5, by + bh * 0.5 + 0.5, bw - 16);
      c.restore();
    }
  } else {
    c.save();
    c.setLineDash([4, 4]);
    c.lineWidth = 1.4;
    c.strokeStyle = 'rgba(255, 255, 255, 0.34)';
    for (const [aId, bId] of IK_TEMPLATE_LINKS) {
      const a = projById.get(aId);
      const b = projById.get(bId);
      if (!a || !b) continue;
      c.beginPath();
      c.moveTo(a.x, a.y);
      c.lineTo(b.x, b.y);
      c.stroke();
    }
    c.restore();
  }

  // 3) Puntos de colores (Naranja, Rojo, Azul o Pizarra si está suelto en modo personalizado)
  for (const m of ikSetupState.markers) {
    const pt = projById.get(m.id);
    if (!pt) continue;
    const customRole = isCustom ? getCustomMarkerRole(m) : null;
    const hex = isCustom
      ? getCustomMarkerHex(customRole)
      : (IK_COLOR_HEX[m.color] || IK_COLOR_HEX.blue);
    const isDrag = ikSetupState.dragMarkerId === m.id;
    const isHover = ikSetupState.hoverMarkerId === m.id;
    const isSel = isCustom && ikSetupState.selectedMarkerId === m.id;
    const isConnectFrom = isCustom && ikSetupState.connectFromId === m.id;
    const r = isDrag ? 11 : (isHover || isSel || isConnectFrom) ? 9.5 : 8;

    c.save();
    if (isSel || isConnectFrom) {
      c.beginPath();
      c.arc(pt.x, pt.y, r + 6.5, 0, Math.PI * 2);
      c.strokeStyle = isConnectFrom ? '#facc15' : '#38bdf8';
      c.lineWidth = 2;
      c.setLineDash(isConnectFrom ? [3, 3] : []);
      c.stroke();
      c.setLineDash([]);
    } else if (isCustom && customRole === 'root') {
      c.beginPath();
      c.arc(pt.x, pt.y, r + 5, 0, Math.PI * 2);
      c.strokeStyle = 'rgba(56, 189, 248, 0.55)';
      c.lineWidth = 1.4;
      c.stroke();
    }

    c.beginPath();
    c.arc(pt.x, pt.y, r + 2.5, 0, Math.PI * 2);
    c.fillStyle = 'rgba(8, 10, 14, 0.85)';
    c.fill();

    c.beginPath();
    c.arc(pt.x, pt.y, r, 0, Math.PI * 2);
    c.fillStyle = hex;
    c.fill();

    c.lineWidth = isDrag || isHover || isSel ? 2.4 : 1.7;
    c.strokeStyle = isDrag ? '#ffffff' : 'rgba(255, 255, 255, 0.88)';
    c.stroke();

    c.beginPath();
    c.arc(pt.x, pt.y, 2.3, 0, Math.PI * 2);
    c.fillStyle = '#ffffff';
    c.fill();

    if (isDrag || isHover || isSel || isConnectFrom) {
      let label = m.side ? `${m.label} (${m.side})` : m.label;
      if (isCustom) {
        const roleTag = customRole === 'root' ? 'Raíz' : customRole === 'effector' ? 'Punta IK' : customRole === 'mid' ? 'Centro' : 'Libre';
        label = `${label} · ${roleTag}`;
      }
      c.font = '600 11px "Plus Jakarta Sans", system-ui, sans-serif';
      const tw = c.measureText(label).width;
      const bw = tw + 14;
      const bh = 22;
      const bx = clamp(pt.x - bw * 0.5, 6, W - bw - 6);
      const by = pt.y - r - bh - 10 < 6 ? pt.y + r + 10 : pt.y - r - bh - 10;
      c.fillStyle = 'rgba(15, 18, 25, 0.92)';
      c.strokeStyle = isConnectFrom ? '#facc15' : hex;
      c.lineWidth = 1.2;
      c.beginPath();
      if (typeof c.roundRect === 'function') {
        c.roundRect(bx, by, bw, bh, 6);
      } else {
        c.rect(bx, by, bw, bh);
      }
      c.fill();
      c.stroke();
      c.fillStyle = '#f8fafc';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(label, bx + bw * 0.5, by + bh * 0.5 + 0.5);
    }
    c.restore();
  }

  renderIkViewGizmo();
  return true;
}

export function renderIkViewGizmo() {
  return drawViewGizmoCanvas(dom.ikViewGizmo, viewport.camera, ikSetupState._gizmoHoverId);
}

function hitTestViewGizmo(lx, ly) {
  return hitTestViewGizmoCanvas(dom.ikViewGizmo, viewport.camera, lx, ly);
}

export function bindIkSetupEvents() {
  if (ikSetupState._bound) return;
  ikSetupState._bound = true;

  // Botones barra izquierda
  dom.btnIkMove?.addEventListener('click', () => {
    setIkSetupTool('move');
  });
  dom.btnIkAdd?.addEventListener('click', () => {
    setIkSetupTool(ikSetupState.tool === 'add' ? 'move' : 'add');
  });
  dom.btnIkPencil?.addEventListener('click', () => {
    setIkSetupTool(ikSetupState.tool === 'pencil' ? 'move' : 'pencil');
  });
  dom.btnIkDelete?.addEventListener('click', () => {
    deleteSelectedCustomMarker();
  });
  dom.btnIkMirror?.addEventListener('click', () => {
    toggleIkSetupMirror();
  });
  dom.btnIkAccept?.addEventListener('click', () => {
    acceptIkSetupMode();
  });
  dom.btnIkCancel?.addEventListener('click', () => {
    cancelIkSetupMode();
  });

  // Eventos de arrastre, creación y conexión con lápiz sobre el visor
  const onViewportDown = (e) => {
    if (!ikSetupState.active) return;
    if (e.target !== dom.canvas) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    const [lx, ly] = clientToLocalPoint(dom.viewportWrap, e);
    const isTouch = e.pointerType !== 'mouse';
    const hit = pickSetupMarker2D(lx, ly, isTouch);
    const isCustom = ikSetupState.mode === 'custom';

    // Modo Lápiz: seleccionar hueso origen y conectar por toque o arrastre
    if (isCustom && ikSetupState.tool === 'pencil') {
      e.stopImmediatePropagation();
      e.preventDefault();
      ikSetupState.cursorScreen = { x: lx, y: ly };
      if (!hit) {
        ikSetupState.connectFromId = null;
        ikSetupState.selectedMarkerId = null;
        ikSetupState._pencilPointerId = null;
        ikSetupState._pencilDragStartId = null;
        syncIkSetupUI();
        setStatus('Lápiz: toca un hueso para iniciar una conexión.');
        return;
      }
      ikSetupState._pencilPointerId = e.pointerId;
      ikSetupState._pencilDragStartId = hit.id;
      ikSetupState._pencilMoved = false;
      ikSetupState.selectedMarkerId = hit.id;
      if (viewport.controls) {
        viewport.controls.cancelPointer?.(e.pointerId);
        viewport.controls.enabled = false;
      }
      try {
        dom.viewportWrap?.setPointerCapture?.(e.pointerId);
      } catch (_) {}
      if (!ikSetupState.connectFromId) {
        ikSetupState.connectFromId = hit.id;
        syncIkSetupUI();
        setStatus(`Lápiz: ahora toca o arrastra hacia el siguiente hueso desde "${hit.label}".`);
      } else if (ikSetupState.connectFromId === hit.id) {
        ikSetupState.connectFromId = null;
        ikSetupState._pencilDragStartId = null;
        syncIkSetupUI();
        setStatus('Conexión cancelada.');
      } else {
        const res = connectOrToggleCustomMarkers(ikSetupState.connectFromId, hit.id);
        ikSetupState.connectFromId = res.ok && res.action === 'connect' ? hit.id : null;
        ikSetupState._pencilDragStartId = null;
        syncIkSetupUI();
      }
      return;
    }

    // Modo Agregar hueso: colocar nuevo punto en la posición tocada
    if (isCustom && ikSetupState.tool === 'add') {
      if (hit) {
        e.stopImmediatePropagation();
        e.preventDefault();
        ikSetupState.selectedMarkerId = hit.id;
        ikSetupState.dragMarkerId = hit.id;
        ikSetupState._dragPointerId = e.pointerId;
        if (viewport.controls) {
          viewport.controls.cancelPointer?.(e.pointerId);
          viewport.controls.enabled = false;
        }
        try {
          dom.viewportWrap?.setPointerCapture?.(e.pointerId);
        } catch (_) {}
        syncIkSetupUI();
        return;
      }
      const planeOrigin = ikSetupState.symmetryOrigin;
      const wp = unprojectToMarkerPlane(lx, ly, planeOrigin);
      if (wp) {
        e.stopImmediatePropagation();
        e.preventDefault();
        addCustomMarkerAtWorldPos(wp);
      }
      return;
    }

    if (!hit) {
      if (isCustom && ikSetupState.selectedMarkerId) {
        ikSetupState.selectedMarkerId = null;
        syncIkSetupUI();
      }
      return;
    }

    e.stopImmediatePropagation();
    e.preventDefault();

    ikSetupState.selectedMarkerId = hit.id;
    ikSetupState.dragMarkerId = hit.id;
    ikSetupState._dragPointerId = e.pointerId;
    if (viewport.controls) {
      viewport.controls.cancelPointer?.(e.pointerId);
      viewport.controls.enabled = false;
    }
    try {
      dom.viewportWrap?.setPointerCapture?.(e.pointerId);
    } catch (_) {}
    if (isCustom) syncIkSetupUI();
  };

  const onWindowMove = (e) => {
    if (!ikSetupState.active) return;
    const [lx, ly] = clientToLocalPoint(dom.viewportWrap, e);
    const isCustom = ikSetupState.mode === 'custom';

    if (isCustom && ikSetupState.tool === 'pencil') {
      ikSetupState.cursorScreen = { x: lx, y: ly };
      const hovered = pickSetupMarker2D(lx, ly, e.pointerType !== 'mouse');
      ikSetupState.hoverMarkerId = hovered ? hovered.id : null;
      if (ikSetupState._pencilPointerId === e.pointerId && ikSetupState._pencilDragStartId) {
        if (!hovered || hovered.id !== ikSetupState._pencilDragStartId) {
          ikSetupState._pencilMoved = true;
        }
      }
      return;
    }

    if (ikSetupState.dragMarkerId && ikSetupState._dragPointerId === e.pointerId) {
      const marker = ikSetupState.markers.find((m) => m.id === ikSetupState.dragMarkerId);
      if (!marker) return;
      const worldPt = unprojectToMarkerPlane(lx, ly, marker.worldPos);
      if (!worldPt) return;

      marker.worldPos.copy(worldPt);
      ikSetupState.userEditedMarkers = true;

      if (ikSetupState.mirror && marker.mirrorable && marker.mirrorId) {
        const pair = ikSetupState.markers.find((m) => m.id === marker.mirrorId);
        if (pair) {
          mirrorPointAcrossPlane(
            marker.worldPos,
            ikSetupState.symmetryOrigin,
            ikSetupState.symmetryNormal,
            pair.worldPos
          );
        }
      }
      return;
    }

    if (e.pointerType === 'mouse' && e.target === dom.canvas) {
      const hovered = pickSetupMarker2D(lx, ly, false);
      ikSetupState.hoverMarkerId = hovered ? hovered.id : null;
    }
  };

  const onWindowUp = (e) => {
    if (!ikSetupState.active) return;
    if (ikSetupState._pencilPointerId === e.pointerId) {
      const startId = ikSetupState._pencilDragStartId;
      const moved = ikSetupState._pencilMoved;
      ikSetupState._pencilPointerId = null;
      ikSetupState._pencilDragStartId = null;
      ikSetupState._pencilMoved = false;
      try {
        if (dom.viewportWrap?.hasPointerCapture?.(e.pointerId)) {
          dom.viewportWrap.releasePointerCapture(e.pointerId);
        }
      } catch (_) {}
      if (viewport.controls) {
        viewport.controls.enabled = true;
      }
      if (startId && moved) {
        const [lx, ly] = clientToLocalPoint(dom.viewportWrap, e);
        const endHit = pickSetupMarker2D(lx, ly, e.pointerType !== 'mouse');
        if (endHit && endHit.id !== startId) {
          const res = connectOrToggleCustomMarkers(startId, endHit.id);
          ikSetupState.connectFromId = res.ok && res.action === 'connect' ? endHit.id : null;
          ikSetupState.selectedMarkerId = endHit.id;
          syncIkSetupUI();
        }
      }
      return;
    }
    if (ikSetupState._dragPointerId === e.pointerId) {
      ikSetupState.dragMarkerId = null;
      ikSetupState._dragPointerId = null;
      try {
        if (dom.viewportWrap?.hasPointerCapture?.(e.pointerId)) {
          dom.viewportWrap.releasePointerCapture(e.pointerId);
        }
      } catch (_) {}
      if (viewport.controls) {
        viewport.controls.enabled = true;
      }
    }
  };

  const onKeyDown = (e) => {
    if (!ikSetupState.active || ikSetupState.mode !== 'custom') return;
    const tag = String(e.target?.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    if (e.key === 'Delete' || e.key === 'Backspace') {
      if (ikSetupState.selectedMarkerId) {
        e.preventDefault();
        deleteSelectedCustomMarker();
      }
    } else if (e.key === 'Escape' && ikSetupState.connectFromId) {
      e.preventDefault();
      ikSetupState.connectFromId = null;
      syncIkSetupUI();
      setStatus('Conexión de lápiz cancelada.');
    }
  };

  dom.viewportWrap?.addEventListener('pointerdown', onViewportDown, true);
  if (typeof window !== 'undefined') {
    window.addEventListener('pointermove', onWindowMove);
    window.addEventListener('pointerup', onWindowUp);
    window.addEventListener('pointercancel', onWindowUp);
    window.addEventListener('keydown', onKeyDown);
  }

  // Eventos del widget 3D de flechas en esquina superior derecha
  const gizmoCanvas = dom.ikViewGizmo;
  if (gizmoCanvas) {
    gizmoCanvas.addEventListener('pointerdown', (e) => {
      if (!ikSetupState.active) return;
      e.stopPropagation();
      e.preventDefault();
      const [lx, ly] = clientToLocalPoint(gizmoCanvas, e);
      ikSetupState._gizmoPtrId = e.pointerId;
      ikSetupState._gizmoStartX = lx;
      ikSetupState._gizmoStartY = ly;
      ikSetupState._gizmoLastX = lx;
      ikSetupState._gizmoLastY = ly;
      ikSetupState._gizmoMoved = false;
      try {
        gizmoCanvas.setPointerCapture(e.pointerId);
      } catch (_) {}
    });

    gizmoCanvas.addEventListener('pointermove', (e) => {
      if (!ikSetupState.active) return;
      const [lx, ly] = clientToLocalPoint(gizmoCanvas, e);
      if (ikSetupState._gizmoPtrId !== e.pointerId) {
        const hit = hitTestViewGizmo(lx, ly);
        ikSetupState._gizmoHoverId = hit ? hit.id : null;
        return;
      }
      const totalDist = Math.hypot(lx - ikSetupState._gizmoStartX, ly - ikSetupState._gizmoStartY);
      if (totalDist > 4) ikSetupState._gizmoMoved = true;

      const dx = lx - ikSetupState._gizmoLastX;
      const dy = ly - ikSetupState._gizmoLastY;
      ikSetupState._gizmoLastX = lx;
      ikSetupState._gizmoLastY = ly;

      if (ikSetupState._gizmoMoved && viewport.controls) {
        viewport.controls.theta -= dx * 0.015;
        viewport.controls.phi = clamp(viewport.controls.phi - dy * 0.015, 0.02, Math.PI - 0.02);
        viewport.controls.update();
        const basis = getCameraBasis(viewport.camera);
        ikSetupState.camRight.copy(basis.right);
        ikSetupState.camUp.copy(basis.up);
        ikSetupState.camForward.copy(basis.forward);
      }
    });

    const onGizmoUp = (e) => {
      if (!ikSetupState.active || ikSetupState._gizmoPtrId !== e.pointerId) return;
      const [lx, ly] = clientToLocalPoint(gizmoCanvas, e);
      const wasMoved = ikSetupState._gizmoMoved;
      ikSetupState._gizmoPtrId = null;
      ikSetupState._gizmoMoved = false;
      try {
        if (gizmoCanvas.hasPointerCapture?.(e.pointerId)) {
          gizmoCanvas.releasePointerCapture(e.pointerId);
        }
      } catch (_) {}

      if (!wasMoved) {
        const hit = hitTestViewGizmo(lx, ly);
        if (hit) {
          frameOrthoCameraToTarget(hit.theta, hit.phi);
          if (!ikSetupState.userEditedMarkers && ikSetupState.mode !== 'custom') {
            ikSetupState.markers = buildTemplateMarkersInCurrentView();
          }
          setStatus(`Vista ajustada (${hit.label}).`);
        }
      }
    };

    gizmoCanvas.addEventListener('pointerup', onGizmoUp);
    gizmoCanvas.addEventListener('pointercancel', onGizmoUp);
    gizmoCanvas.addEventListener('pointerleave', () => {
      ikSetupState._gizmoHoverId = null;
    });
  }
}
