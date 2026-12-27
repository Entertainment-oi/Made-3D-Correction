import { RAD2DEG, DEG2RAD, HistoryManager, Vec3, Quat } from '../../made3d.module.js';
import { applyWorldDeltaQuat } from '../../src/modules/gizmo.js';
import {
  findIkBodyControlContext,
  captureChainTargets,
  solvePelvisMove,
  solveSpineBendTarget,
  solveSocketDrag,
  solveTwoBoneChain,
  solveMultiBoneChain,
  updateChainPoleFromMidWorld,
  collectIkRootNodes,
  refreshSkeletonsForRoot,
} from '../../src/modules/rigging.js';
import { snapshotMeshModelingState } from '../../src/modules/modeling.js';
import { dom, bindDoubleTap, setStatus } from '../dom.js';
import {
  viewport,
  sceneStore,
  cameraView,
  sculpt,
  edit,
  rig,
  paint,
  shaderEditor,
  compositorEditor,
  snapshotLocal,
} from '../store.js';
import { history } from '../history.js';
import {
  resetCamera,
  refreshCamera,
  setGizmoStyle,
  setGizmoMode,
  setEditPivotMode,
  syncGizmoSpaceUI,
  syncSnapUI,
} from '../viewport.js';
import { runEditDelete } from '../editController.js';
import { duplicateSelected, deleteSelected } from '../sceneActions.js';
import { recordAutoKeyframeIfNeeded } from '../animationController.js';
import { isIkSetupActive } from '../rig/ikSetup.js';
import { closeAllPopovers, syncViewCameraQuickBtn } from './popovers.js';
import { updateStudioPreferences } from './studioPreferences.js';
import { isTypingPreviewProtectingBlur } from './typingPreview.js';

const _ikWorldPos = new Vec3();
const _editCentroid = new Vec3();
const _rotAxis = new Vec3();
const _rotWorldQuat = new Quat();
const _rotDeltaQuat = new Quat();
const _rotPos = new Vec3();
const _rotScale = new Vec3();

function getRotationAxisWorld(obj, axis, space) {
  _rotAxis.set(axis === 'x' ? 1 : 0, axis === 'y' ? 1 : 0, axis === 'z' ? 1 : 0);
  if (space === 'world') return _rotAxis.clone();
  if (typeof obj.updateWorldMatrix === 'function') obj.updateWorldMatrix(true, false);
  else obj.updateMatrixWorld?.(true);
  obj.matrixWorld.decompose(_rotPos, _rotWorldQuat, _rotScale);
  return _rotAxis.clone().applyQuaternion(_rotWorldQuat).normalize();
}

const EDIT_XYZ_LABELS = {
  translate: 'Mover selección',
  rotate: 'Rotar selección',
  scale: 'Escalar selección',
};

function fmtRawDeg(rawDeg) {
  const deg = Math.round(rawDeg * 100) / 100;
  return String(Object.is(deg, -0) || Math.abs(deg) < 1e-6 ? 0 : deg);
}

function fmtDeg(rad) {
  return fmtRawDeg(rad * RAD2DEG);
}

export function refreshObjectSkeletons(objOrList, scene = viewport.scene) {
  const list = Array.isArray(objOrList) ? objOrList : [objOrList];
  const objs = list.filter(Boolean);
  if (!objs.length) return;

  const ikRoots = new Set();
  const touchedBones = new Set();
  for (const o of objs) {
    if (typeof o.updateWorldMatrix === 'function') o.updateWorldMatrix(true, true);
    else o.updateMatrixWorld?.(true);
    if (o.isBone) touchedBones.add(o);
    if (typeof o.traverse === 'function') {
      o.traverse((n) => {
        if (n.isBone) touchedBones.add(n);
      });
    }
    for (const r of collectIkRootNodes(o)) {
      ikRoots.add(r);
    }
  }

  for (const r of ikRoots) {
    refreshSkeletonsForRoot(r);
  }

  if (scene && (touchedBones.size > 0 || objs.some((o) => o.isBone))) {
    scene.traverse((n) => {
      if (!n?.isSkinnedMesh || !n.skeleton) return;
      const skelBones = n.skeleton.bones || [];
      const hitsBone = touchedBones.size > 0 && skelBones.some((b) => touchedBones.has(b));
      if (hitsBone || objs.some((o) => o === n)) {
        n.skeleton.update();
        if (typeof n.refreshSkinning === 'function') n.refreshSkinning();
      }
    });
  }

  viewport.gizmo?.invalidateRig?.();
}

function getGizmoIkContext(obj, mode) {
  if (!obj || mode !== 'translate') return null;
  return findIkBodyControlContext(obj, viewport.scene);
}

export function syncGizmoXyzPanel() {
  if (!dom.gizmoXyzPanel) return;
  const mode = edit.active
    ? (edit.editor.cutTool ? 'select' : edit.editor.transformMode)
    : (viewport.gizmo?.mode || 'select');
  const activeTransform = mode === 'translate' || mode === 'rotate' || mode === 'scale';
  const rigBlocking = rig.active && (rig.rigger.boneTool || rig.rigger.weightPaint);
  if (
    !viewport.gizmoXyzOpen ||
    !activeTransform ||
    (sculpt.active && sculpt.sculptor?.enabled) ||
    (paint.active && paint.painter?.enabled) ||
    shaderEditor.active ||
    compositorEditor.active ||
    isIkSetupActive() ||
    rigBlocking
  ) {
    dom.gizmoXyzPanel.hidden = true;
    syncViewCameraQuickBtn();
    return;
  }

  const titles = { translate: 'Mover', rotate: 'Rotar', scale: 'Escalar' };
  if (dom.gizmoXyzTitle) dom.gizmoXyzTitle.textContent = titles[mode] || 'Transformar';
  dom.gizmoXyzPanel.hidden = false;
  syncViewCameraQuickBtn();

  const focused = Boolean(
    document.activeElement?.closest('#gizmo-xyz-panel') ||
    [dom.gizmoValX, dom.gizmoValY, dom.gizmoValZ].some((el) => isTypingPreviewProtectingBlur(el))
  );
  if (focused) return;

  const step = mode === 'rotate' ? '1' : '0.1';
  [dom.gizmoValX, dom.gizmoValY, dom.gizmoValZ].forEach((inp) => {
    if (inp) inp.step = step;
  });

  if (edit.active && edit.editor.mesh) {
    const centroid = edit.editor.getSelectionCentroidLocal(_editCentroid);
    const hasSel = Boolean(centroid);
    [dom.gizmoValX, dom.gizmoValY, dom.gizmoValZ].forEach((inp) => {
      if (inp) inp.disabled = !hasSel;
    });
    if (!hasSel) {
      const def = mode === 'rotate' ? '0' : mode === 'scale' ? '1.00' : '0.00';
      if (dom.gizmoValX) dom.gizmoValX.value = def;
      if (dom.gizmoValY) dom.gizmoValY.value = def;
      if (dom.gizmoValZ) dom.gizmoValZ.value = def;
      return;
    }
    if (mode === 'translate') {
      if (dom.gizmoValX) dom.gizmoValX.value = centroid.x.toFixed(2);
      if (dom.gizmoValY) dom.gizmoValY.value = centroid.y.toFixed(2);
      if (dom.gizmoValZ) dom.gizmoValZ.value = centroid.z.toFixed(2);
    } else if (mode === 'rotate') {
      const rot = edit.editor.getSelectionNumericRotateDeg();
      if (dom.gizmoValX) dom.gizmoValX.value = fmtRawDeg(rot.x);
      if (dom.gizmoValY) dom.gizmoValY.value = fmtRawDeg(rot.y);
      if (dom.gizmoValZ) dom.gizmoValZ.value = fmtRawDeg(rot.z);
    } else if (mode === 'scale') {
      const sc = edit.editor.getSelectionNumericScale();
      if (dom.gizmoValX) dom.gizmoValX.value = sc.x.toFixed(2);
      if (dom.gizmoValY) dom.gizmoValY.value = sc.y.toFixed(2);
      if (dom.gizmoValZ) dom.gizmoValZ.value = sc.z.toFixed(2);
    }
    return;
  }

  const o = sceneStore.selected;
  const lockCamScale = mode === 'scale' && Boolean(o && o.isCamera);
  [dom.gizmoValX, dom.gizmoValY, dom.gizmoValZ].forEach((inp) => {
    if (inp) inp.disabled = !o || lockCamScale;
  });

  if (!o) {
    const def = mode === 'rotate' ? '0' : mode === 'scale' ? '1.00' : '0.00';
    if (dom.gizmoValX) dom.gizmoValX.value = def;
    if (dom.gizmoValY) dom.gizmoValY.value = def;
    if (dom.gizmoValZ) dom.gizmoValZ.value = def;
    return;
  }

  if (mode === 'translate') {
    const ikCtx = getGizmoIkContext(o, mode);
    if (ikCtx) {
      o.updateWorldMatrix(true, false);
      o.getWorldPosition(_ikWorldPos);
      if (dom.gizmoValX) dom.gizmoValX.value = _ikWorldPos.x.toFixed(2);
      if (dom.gizmoValY) dom.gizmoValY.value = _ikWorldPos.y.toFixed(2);
      if (dom.gizmoValZ) dom.gizmoValZ.value = _ikWorldPos.z.toFixed(2);
    } else {
      if (dom.gizmoValX) dom.gizmoValX.value = o.position.x.toFixed(2);
      if (dom.gizmoValY) dom.gizmoValY.value = o.position.y.toFixed(2);
      if (dom.gizmoValZ) dom.gizmoValZ.value = o.position.z.toFixed(2);
    }
  } else if (mode === 'rotate') {
    if (dom.gizmoValX) dom.gizmoValX.value = fmtDeg(o.rotation.x);
    if (dom.gizmoValY) dom.gizmoValY.value = fmtDeg(o.rotation.y);
    if (dom.gizmoValZ) dom.gizmoValZ.value = fmtDeg(o.rotation.z);
  } else if (mode === 'scale') {
    if (dom.gizmoValX) dom.gizmoValX.value = o.scale.x.toFixed(2);
    if (dom.gizmoValY) dom.gizmoValY.value = o.scale.y.toFixed(2);
    if (dom.gizmoValZ) dom.gizmoValZ.value = o.scale.z.toFixed(2);
  }
}

export function syncTransformInputs() {
  syncGizmoXyzPanel();
}

export function bindGizmoControls() {
  document.querySelectorAll('.seg-btn[data-mode]').forEach((btn) => {
    const mode = btn.dataset.mode;
    if (mode === 'select') {
      btn.addEventListener('click', () => {
        viewport.gizmoXyzOpen = false;
        setGizmoMode('select');
      });
    } else {
      bindDoubleTap(
        btn,
        () => setGizmoMode(mode),
        () => {
          setGizmoMode(mode);
          viewport.gizmoXyzOpen = true;
          syncGizmoXyzPanel();
        },
        { delayMs: 280, waitSingle: false }
      );
    }
  });

  dom.btnGizmoXyzClose?.addEventListener('click', () => {
    viewport.gizmoXyzOpen = false;
    syncGizmoXyzPanel();
  });

  let xyzTarget = null;
  let xyzBeforeObj = null;
  let xyzBeforeMesh = null;
  let xyzEditMode = null;
  let xyzEditDirty = false;
  let xyzIkCtx = null;
  let xyzBeforeIk = null;
  let xyzIkPoleBefore = null;
  let xyzIkAnchoredLegs = null;
  let xyzIkAnchoredChains = null;
  let xyzIkInitQuats = null;
  let xyzRotSession = null;
  const xyzInputs = [dom.gizmoValX, dom.gizmoValY, dom.gizmoValZ];
  const axes = ['x', 'y', 'z'];

  xyzInputs.forEach((input, idx) => {
    if (!input) return;
    input.addEventListener('focus', () => {
      if (edit.active && edit.editor.mesh) {
        const edMode = edit.editor.cutTool ? 'select' : edit.editor.transformMode;
        const hasSel = Boolean(edit.editor.getSelectionCentroidLocal(_editCentroid));
        if (hasSel && (edMode === 'translate' || edMode === 'rotate' || edMode === 'scale')) {
          xyzTarget = edit.editor.mesh;
          xyzBeforeMesh = snapshotMeshModelingState(edit.editor.mesh);
          xyzEditMode = edMode;
          xyzEditDirty = false;
          xyzBeforeObj = null;
          xyzIkCtx = null;
          xyzBeforeIk = null;
          xyzIkPoleBefore = null;
          xyzIkAnchoredLegs = null;
          xyzIkAnchoredChains = null;
          xyzIkInitQuats = null;
        } else {
          xyzTarget = null;
          xyzBeforeMesh = null;
          xyzEditMode = null;
          xyzEditDirty = false;
          xyzBeforeObj = null;
          xyzIkCtx = null;
          xyzBeforeIk = null;
          xyzIkPoleBefore = null;
          xyzIkAnchoredLegs = null;
          xyzIkAnchoredChains = null;
          xyzIkInitQuats = null;
          xyzRotSession = null;
        }
        return;
      }

      if (sceneStore.selected) {
        const mode = viewport.gizmo?.mode || 'translate';
        const ikCtx = getGizmoIkContext(sceneStore.selected, mode);
        xyzTarget = sceneStore.selected;
        xyzBeforeMesh = null;
        xyzEditMode = null;
        xyzEditDirty = false;
        if (ikCtx) {
          xyzIkCtx = ikCtx;
          xyzBeforeIk = ikCtx.bones.map((b) => snapshotLocal(b));
          xyzIkPoleBefore = ikCtx.role === 'pole' && ikCtx.chain?.poleLocal
            ? { ...ikCtx.chain.poleLocal }
            : null;
          xyzIkAnchoredLegs = ikCtx.legChains?.length ? captureChainTargets(ikCtx.legChains) : null;
          xyzIkInitQuats = ikCtx.type === 'fabrik' && ikCtx.bones?.length
            ? ikCtx.bones.map((b) => b.quaternion.clone())
            : ikCtx.spineChain?.length
            ? ikCtx.spineChain.map((b) => b.quaternion.clone())
            : null;
          if (ikCtx.type === 'socket') {
            const extra = ikCtx.bone?.userData?.ikId?.startsWith('hip') ? ikCtx.legChains : [];
            const uniq = [];
            for (const ch of [ikCtx.chain, ...(extra || [])]) {
              if (ch && !uniq.includes(ch)) uniq.push(ch);
            }
            xyzIkAnchoredChains = captureChainTargets(uniq);
          } else {
            xyzIkAnchoredChains = null;
          }
          xyzBeforeObj = null;
          xyzRotSession = null;
        } else {
          xyzIkCtx = null;
          xyzBeforeIk = null;
          xyzIkPoleBefore = null;
          xyzIkAnchoredLegs = null;
          xyzIkAnchoredChains = null;
          xyzIkInitQuats = null;
          xyzBeforeObj = snapshotLocal(sceneStore.selected);
          if (mode === 'rotate') {
            const rawDeg = parseFloat(input.value);
            const axis = axes[idx];
            const startDeg = Number.isFinite(rawDeg)
              ? rawDeg
              : sceneStore.selected.rotation[axis] * RAD2DEG;
            const space = viewport.gizmo?.space || 'local';
            xyzRotSession = {
              obj: sceneStore.selected,
              axis,
              space,
              startDeg,
              startQuat: sceneStore.selected.quaternion.clone(),
              axisWorld: getRotationAxisWorld(sceneStore.selected, axis, space),
            };
          } else {
            xyzRotSession = null;
          }
        }
      }
    });

    input.addEventListener('input', () => {
      const val = parseFloat(input.value);
      if (!Number.isFinite(val)) return;

      if (edit.active && edit.editor.mesh) {
        const edMode = edit.editor.cutTool ? 'select' : edit.editor.transformMode;
        let applied = false;
        if (edMode === 'translate') {
          applied = edit.editor.setSelectionCentroidAxis(axes[idx], val);
        } else if (edMode === 'rotate') {
          applied = edit.editor.setSelectionNumericRotateAxis(axes[idx], val);
        } else if (edMode === 'scale') {
          applied = edit.editor.setSelectionNumericScaleAxis(axes[idx], val);
        }
        if (applied) xyzEditDirty = true;
        return;
      }

      const o = sceneStore.selected;
      if (!o) return;
      const mode = viewport.gizmo?.mode || 'translate';
      if (mode === 'translate') {
        const ikCtx = xyzIkCtx && xyzTarget === o ? xyzIkCtx : getGizmoIkContext(o, mode);
        if (ikCtx) {
          o.updateWorldMatrix(true, false);
          o.getWorldPosition(_ikWorldPos);
          _ikWorldPos[axes[idx]] = val;
          if (ikCtx.type === 'fabrik') {
            solveMultiBoneChain(ikCtx.chain, _ikWorldPos, ikCtx.root, {
              activeBoneIndex: ikCtx.activeBoneIndex,
              initialQuats: xyzIkInitQuats,
              keepEndWorldRot: false,
              refreshSkin: true,
            });
          } else if (ikCtx.role === 'effector') {
            solveTwoBoneChain(ikCtx.chain, _ikWorldPos, ikCtx.root, {
              keepEndWorldRot: true,
              refreshSkin: true,
            });
          } else if (ikCtx.role === 'pole') {
            updateChainPoleFromMidWorld(ikCtx.chain, _ikWorldPos, ikCtx.root, {
              keepEndWorldRot: true,
              refreshSkin: true,
            });
          } else if (ikCtx.type === 'pelvis') {
            solvePelvisMove(ikCtx, _ikWorldPos, xyzIkAnchoredLegs || [], { refreshSkin: true });
          } else if (ikCtx.type === 'spine') {
            solveSpineBendTarget(ikCtx, _ikWorldPos, {
              initialQuats: xyzIkInitQuats,
              anchoredLegs: xyzIkAnchoredLegs || [],
              refreshSkin: true,
            });
          } else if (ikCtx.type === 'socket') {
            solveSocketDrag(ikCtx, _ikWorldPos, {
              initialBones: ikCtx.spineChain,
              initialQuats: xyzIkInitQuats,
              anchoredChains: xyzIkAnchoredChains || [],
              refreshSkin: true,
            });
          }
          viewport.gizmo?.invalidateRig?.();
          return;
        }
        o.position[axes[idx]] = val;
      } else if (mode === 'rotate') {
        const axis = axes[idx];
        const session =
          xyzRotSession && xyzRotSession.obj === o && xyzRotSession.axis === axis
            ? xyzRotSession
            : null;
        if (session) {
          const deltaRad = (val - session.startDeg) * DEG2RAD;
          _rotDeltaQuat.setFromAxisAngle(session.axisWorld, deltaRad);
          applyWorldDeltaQuat(o, session.startQuat, _rotDeltaQuat);
        } else {
          o.rotation[axis] = val * DEG2RAD;
        }
      } else if (mode === 'scale') {
        if (o.isCamera) return;
        const safeScale = Math.abs(val) < 1e-4 ? (val < 0 ? -1e-4 : 1e-4) : val;
        o.scale[axes[idx]] = safeScale;
      }
      if (typeof o.updateWorldMatrix === 'function') o.updateWorldMatrix(true, true);
      else o.updateMatrixWorld(true);
      refreshObjectSkeletons(o, viewport.scene);
      if (cameraView.activeSceneCam === o && !cameraView.camViewLocked) {
        if (mode === 'rotate') viewport.controls.syncTargetFromCamera(Math.max(0.5, viewport.controls.radius || 6), { preservePose: true });
        else viewport.controls.syncFromCamera({ preservePose: true });
      }
    });

    input.addEventListener('change', () => {
      if (xyzBeforeMesh && edit.active && edit.editor.mesh === xyzTarget) {
        if (xyzEditDirty) {
          const afterMesh = snapshotMeshModelingState(xyzTarget);
          if (afterMesh) {
            history.push({
              type: 'meshEdit',
              mesh: xyzTarget,
              beforeState: xyzBeforeMesh,
              afterState: afterMesh,
              label: EDIT_XYZ_LABELS[xyzEditMode] || 'Editar selección',
            });
          }
          xyzBeforeMesh = snapshotMeshModelingState(xyzTarget);
          xyzEditDirty = false;
        }
        syncGizmoXyzPanel();
        return;
      }

      const cur = sceneStore.selected;
      if (cur && xyzIkCtx && xyzBeforeIk && xyzTarget === cur) {
        const afterList = xyzIkCtx.bones.map((b) => snapshotLocal(b));
        const changed = afterList.some((after, i) =>
          HistoryManager.hasTransformChanged(xyzBeforeIk[i], after, { includePivot: false })
        );
        const poleAfter = xyzIkCtx.role === 'pole' && xyzIkCtx.chain?.poleLocal
          ? { ...xyzIkCtx.chain.poleLocal }
          : null;
        const poleChanged = Boolean(
          xyzIkPoleBefore &&
          poleAfter &&
          (Math.abs(xyzIkPoleBefore.x - poleAfter.x) > 1e-6 ||
            Math.abs(xyzIkPoleBefore.y - poleAfter.y) > 1e-6 ||
            Math.abs(xyzIkPoleBefore.z - poleAfter.z) > 1e-6)
        );
        if (changed || poleChanged) {
          const ikPolePatch = poleChanged
            ? { chain: xyzIkCtx.chain, before: { ...xyzIkPoleBefore }, after: poleAfter }
            : null;
          history.runGrouped('Mover IK', () => {
            history.push({
              type: 'transform',
              os: xyzIkCtx.bones,
              before: xyzBeforeIk,
              after: afterList,
              ...(ikPolePatch ? { ikPolePatch } : {}),
            });
            recordAutoKeyframeIfNeeded(xyzIkCtx.bones, {
              beforeList: xyzBeforeIk,
              afterList,
            });
          });
        }
        xyzBeforeIk = afterList;
        xyzIkPoleBefore = poleAfter;
        syncGizmoXyzPanel();
        return;
      }

      if (cur && xyzBeforeObj && xyzTarget === cur) {
        const afterState = snapshotLocal(cur);
        if (HistoryManager.hasTransformChanged(xyzBeforeObj, afterState, { includePivot: false })) {
          history.runGrouped('Transformar', () => {
            history.push({
              type: 'transform',
              os: [cur],
              before: [xyzBeforeObj],
              after: [afterState],
            });
            recordAutoKeyframeIfNeeded([cur], { beforeList: [xyzBeforeObj], afterList: [afterState] });
          });
        }
        xyzBeforeObj = afterState;
        if (xyzRotSession && xyzRotSession.obj === cur) {
          const curVal = parseFloat(input.value);
          if (Number.isFinite(curVal)) {
            xyzRotSession.startDeg = curVal;
            xyzRotSession.startQuat = cur.quaternion.clone();
            xyzRotSession.axisWorld = getRotationAxisWorld(cur, xyzRotSession.axis, xyzRotSession.space);
          } else {
            xyzRotSession = null;
          }
        }
      }
      syncGizmoXyzPanel();
    });
  });

  dom.btnDockDuplicate?.addEventListener('click', duplicateSelected);
  dom.btnResetCam?.addEventListener('click', resetCamera);
  dom.btnRefreshCam?.addEventListener('click', () => {
    refreshCamera();
    setStatus('Cámara actualizada sin moverla; mapas visibles hasta mover la cámara.');
  });
  dom.btnUndo?.addEventListener('click', () => history.undo());
  dom.btnRedo?.addEventListener('click', () => history.redo());
  dom.btnToolbarDelete?.addEventListener('click', () => {
    if (edit.active) runEditDelete();
    else deleteSelected();
  });

  dom.gizmoStyleSelect?.addEventListener('change', (e) => setGizmoStyle(e.target.value));
  dom.btnSpace?.addEventListener('click', () => {
    const cur = viewport.gizmo ? viewport.gizmo.space : edit.editor.space;
    const next = cur === 'world' ? 'local' : 'world';
    if (viewport.gizmo) viewport.gizmo.setSpace(next);
    edit.editor.setSpace(next);
    syncGizmoSpaceUI(next);
    syncGizmoXyzPanel();
    updateStudioPreferences({ gizmoSpace: next });
  });

  dom.btnSnap?.addEventListener('click', () => {
    viewport.snapOn = !viewport.snapOn;
    if (viewport.gizmo) {
      if (typeof viewport.gizmo.setSnapSettings === 'function') {
        viewport.gizmo.setSnapSettings({ enabled: viewport.snapOn });
      } else {
        viewport.gizmo.setSnap(viewport.snapOn);
      }
    }
    edit.editor.setSnap(viewport.snapOn);
    syncSnapUI(viewport.snapOn);
    updateStudioPreferences({ snapOn: viewport.snapOn });
  });

  const toggleEditPivot = () => setEditPivotMode(!viewport.gizmo?.editPivot);
  dom.btnEditPivot?.addEventListener('click', toggleEditPivot);
  dom.btnInspectorEditPivot?.addEventListener('click', () => {
    toggleEditPivot();
    closeAllPopovers();
  });
}
