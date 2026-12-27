import {
  Scene,
  Fog,
  PerspectiveCamera,
  OrthographicCamera,
  Renderer,
  OrbitControls,
  PlaneGeometry,
  StandardMaterial,
  Mesh,
  AmbientLight,
  DirectionalLight,
  PointLight,
  Picker,
  Color,
  SmartBakeManager,
} from '../made3d.module.js';
import { readSmartRenderPrefs } from './ui/smartRenderPreferences.js';
import { GridHelper } from '../src/modules/helpers.js';
import { GizmoMade3d, GizmoClassic } from '../src/modules/gizmo.js';
import { MeshEditor } from '../src/modules/modeling.js';
import {
  syncConstraintFromJointHandle,
  captureConstraintUndoSnapshot,
} from '../src/modules/rigging.js';
import { syncSnapCircleUI, syncProportionalFromEngine, getSnapSettingsSnapshot } from './ui/snapPopover.js';
import {
  dom,
  setStatus,
  showFallback,
  hideFallback,
  updateReadout,
} from './dom.js';
import {
  viewport,
  sceneStore,
  lighting,
  cameraView,
  sculpt,
  edit,
  rig,
  paint,
  cloneLocalState,
  isInScene,
} from './store.js';
import { history } from './history.js';
import { updateViewfinderOverlay, exitCameraView, bindCameraViewControls } from './cameraView.js';
import { syncSculptUI, setSculptMode, setSculptToolActive } from './sculptController.js';
import { setEditMode, syncEditUI } from './editController.js';
import { syncSelectedUI, syncGizmoXyzPanel, syncViewCameraQuickBtn, renderObjectList } from './inspectorUI.js';
import { recordAutoKeyframeIfNeeded, syncAnimationUI, syncAnimationHeader } from './animationController.js';
import { isIkSetupActive } from './rig/ikSetup.js';
import { syncRangeVisual } from './ui/rangeControls.js';
import { readStudioPreferences, updateStudioPreferences } from './ui/studioPreferences.js';

function getWrapSize() {
  const el = dom.viewportWrap;
  const cw = el?.clientWidth || 0;
  const ch = el?.clientHeight || 0;
  if (cw > 0 && ch > 0) return { w: Math.floor(cw), h: Math.floor(ch) };
  const rect = el?.getBoundingClientRect?.() || { width: 1, height: 1 };
  return { w: Math.max(1, Math.floor(rect.width)), h: Math.max(1, Math.floor(rect.height)) };
}

export function markViewportDirty(frames = 4) {
  viewport._dirtyFrames = Math.max(viewport._dirtyFrames || 0, Math.max(1, frames | 0));
}

let _lastCanvasWrapW = 0;
let _lastCanvasWrapH = 0;

export function resizeRenderer() {
  if (!viewport.renderer || !dom.viewportWrap) return;
  markViewportDirty(3);
  if (viewport.gizmo) {
    viewport.gizmo._rect = null;
  }
  const { w, h } = getWrapSize();
  _lastCanvasWrapW = w;
  _lastCanvasWrapH = h;
  viewport.renderer.setSize(w, h, false);
  const aspect = w / h;
  if (viewport.perspCam) {
    viewport.perspCam.aspect = aspect;
    viewport.perspCam.updateProjection();
  }
  if (viewport.orthoCam) {
    const hh = Math.max(0.05, (viewport.orthoCam.top - viewport.orthoCam.bottom) * 0.5 || viewport.orthoHalfH);
    viewport.orthoCam.left = -hh * aspect;
    viewport.orthoCam.right = hh * aspect;
    viewport.orthoCam.top = hh;
    viewport.orthoCam.bottom = -hh;
    viewport.orthoCam.updateProjection();
  }
  if (cameraView.activeSceneCam) {
    updateViewfinderOverlay();
  }
}

let _settledResizeRaf = 0;
let _settledResizeTimers = [];

export function scheduleSettledResize() {
  if (viewport.gizmo) {
    viewport.gizmo._rect = null;
  }
  resizeRenderer();
  if (!_settledResizeRaf && typeof requestAnimationFrame === 'function') {
    _settledResizeRaf = requestAnimationFrame(() => {
      _settledResizeRaf = 0;
      resizeRenderer();
    });
  }
  for (const id of _settledResizeTimers) {
    clearTimeout(id);
  }
  _settledResizeTimers = [
    setTimeout(() => resizeRenderer(), 120),
    setTimeout(() => resizeRenderer(), 320),
  ];
}

export function syncShadowResolutionUI() {
  if (!lighting.dirLight || !viewport.renderer || !dom.dirShadowRes) return;
  const enabled = Boolean(lighting.shadowsEnabled && lighting.dirLight.castShadow);
  const eff = enabled ? viewport.renderer.getShadowMapSize(lighting.dirLight) : 0;
  if (dom.dirShadowResVal) {
    dom.dirShadowResVal.textContent = enabled ? `${eff} px` : 'Off';
  }
  dom.dirShadowRes.disabled = !enabled;
  if (dom.dirShadowSoft) dom.dirShadowSoft.disabled = !enabled;
}

export function syncCameraHelperSelection() {
  if (!viewport.scene) return;
  const walk = (n) => {
    if (!n || n.isBone || n.isSkeletonHelper || n.isGizmo || n.isParticleMesh) return;
    if (n.isCameraHelper && typeof n.setSelected === 'function') {
      n.setSelected(Boolean(sceneStore.selected && n.camera === sceneStore.selected));
      return;
    }
    const ch = n.children;
    if (Array.isArray(ch)) {
      for (let i = 0; i < ch.length; i++) walk(ch[i]);
    }
  };
  walk(viewport.scene);
}

export function selectObject(obj) {
  if (dom.gizmoReadout) dom.gizmoReadout.hidden = true;
  sceneStore.selected = obj || null;
  sceneStore.selectedList = obj ? [obj] : [];
  if (rig.active && rig.rigger.weightPaint && obj?.isBone) {
    rig.rigger.selectWeightBone(obj);
  }
  if (edit.active) {
    if (obj && MeshEditor.isEditable(obj)) {
      if (edit.editor.mesh !== obj) edit.editor.setMesh(obj);
    } else {
      setEditMode(false);
    }
  }
  let syncedByGizmo = false;
  if (viewport.gizmo) {
    const targetArg = obj && !obj.isAudio ? obj : null;
    const prevObjs = viewport.gizmo.objects || [];
    const nextLen = targetArg ? 1 : 0;
    const same = prevObjs.length === nextLen && (!targetArg || prevObjs[0] === targetArg);
    const rigHidingGizmo = isIkSetupActive() || (rig.active && (rig.rigger.boneTool || (rig.rigger.weightPaint && !rig.rigger.posePreview)));
    viewport.gizmo.setMultiSelectMode?.(false);
    viewport.gizmo.attach(targetArg);
    const sculptToolOn = Boolean(sculpt.active && sculpt.sculptor?.enabled);
    const paintToolOn = Boolean(paint.active && paint.painter?.enabled);
    viewport.gizmo.visible = !obj?.isAudio && !obj?.userData?.audioMedia && !sculptToolOn && !edit.active && !paintToolOn && !rigHidingGizmo && !(cameraView.activeSceneCam && obj === cameraView.activeSceneCam);
    syncedByGizmo = !same;
  }
  if (!syncedByGizmo) {
    syncCameraHelperSelection();
    syncSelectedUI();
    syncEditUI();
    history._hooks.syncPaintUI?.();
    history._hooks.syncRigUI?.();
    history._hooks.syncShaderUI?.(obj);
    syncGizmoXyzPanel();
    syncViewCameraQuickBtn();
    syncAnimationUI();
    renderObjectList();
  }
  syncSculptUI();
  markViewportDirty(3);
}

function snapshotDetailMapsPose(cam) {
  if (!cam) return null;
  return {
    cam,
    px: cam.position?.x || 0,
    py: cam.position?.y || 0,
    pz: cam.position?.z || 0,
    qx: cam.quaternion?.x || 0,
    qy: cam.quaternion?.y || 0,
    qz: cam.quaternion?.z || 0,
    qw: cam.quaternion?.w ?? 1,
    fov: cam.fov,
    top: cam.top,
    bottom: cam.bottom,
    left: cam.left,
    right: cam.right,
  };
}

export function hideDetailMaps() {
  if (viewport.renderer) {
    viewport.renderer.detailMapsEnabled = false;
  }
  viewport._detailMapsCamPose = null;
  if (dom.btnRefreshCam) {
    dom.btnRefreshCam.classList.remove('is-active');
  }
}

export function syncDetailMapsCameraState(activeCam = null) {
  const renderer = viewport.renderer;
  if (!renderer || !renderer.detailMapsEnabled) {
    if (dom.btnRefreshCam?.classList.contains('is-active')) {
      dom.btnRefreshCam.classList.remove('is-active');
    }
    viewport._detailMapsCamPose = null;
    return false;
  }

  const cam = activeCam || (cameraView.activeSceneCam ? (cameraView.viewCam || cameraView.activeSceneCam) : viewport.camera);
  const controls = viewport.controls;
  const isInteracting = Boolean(
    controls &&
    (controls._didInteract ||
      Math.abs(controls._dTheta || 0) > 1e-5 ||
      Math.abs(controls._dPhi || 0) > 1e-5)
  );
  if (isInteracting || !cam) {
    hideDetailMaps();
    return false;
  }

  const pose = viewport._detailMapsCamPose;
  if (!pose) {
    viewport._detailMapsCamPose = snapshotDetailMapsPose(cam);
    return true;
  }

  const dx = (cam.position?.x || 0) - pose.px;
  const dy = (cam.position?.y || 0) - pose.py;
  const dz = (cam.position?.z || 0) - pose.pz;
  const posMoved = dx * dx + dy * dy + dz * dz > 1e-8;

  const qDot =
    (cam.quaternion?.x || 0) * pose.qx +
    (cam.quaternion?.y || 0) * pose.qy +
    (cam.quaternion?.z || 0) * pose.qz +
    (cam.quaternion?.w ?? 1) * pose.qw;
  const rotMoved = 1 - Math.abs(qDot) > 1e-7;

  const projChanged =
    Math.abs((cam.fov ?? 0) - (pose.fov ?? 0)) > 1e-4 ||
    Math.abs((cam.top ?? 0) - (pose.top ?? 0)) > 1e-4 ||
    Math.abs((cam.bottom ?? 0) - (pose.bottom ?? 0)) > 1e-4 ||
    Math.abs((cam.left ?? 0) - (pose.left ?? 0)) > 1e-4 ||
    Math.abs((cam.right ?? 0) - (pose.right ?? 0)) > 1e-4;

  if (cam !== pose.cam || posMoved || rotMoved || projChanged) {
    hideDetailMaps();
    return false;
  }
  return true;
}

export function refreshCamera() {
  const controls = viewport.controls;
  if (controls) {
    controls._dTheta = 0;
    controls._dPhi = 0;
    controls._ptrs?.clear?.();
    controls._pinch = 0;
    controls._didInteract = false;
    if (!cameraView.activeSceneCam) {
      controls.enabled = !(edit.active && edit.editor?.cutTool === 'knife');
      if (viewport.camera) {
        controls.camera = viewport.camera;
      }
    }
    controls.recalculateDistanceToCenter?.();
  }
  if (viewport.gizmo) {
    viewport.gizmo._rect = null;
  }
  resizeRenderer();

  let activeCam = viewport.camera;
  if (cameraView.activeSceneCam) {
    const vf = updateViewfinderOverlay();
    if (vf && cameraView.viewCam) {
      cameraView.viewCam.syncFromViewfinder(cameraView.activeSceneCam, vf.vpW, vf.vpH, vf.frameH);
      activeCam = cameraView.viewCam;
    } else {
      activeCam = cameraView.activeSceneCam;
    }
  }

  if (viewport.renderer) {
    viewport.renderer.detailMapsEnabled = true;
  }
  viewport._detailMapsCamPose = snapshotDetailMapsPose(activeCam);
  if (dom.btnRefreshCam) {
    dom.btnRefreshCam.classList.add('is-active');
  }
  markViewportDirty(3);
  return activeCam;
}

export function resetCamera() {
  if (cameraView.activeSceneCam) {
    exitCameraView({ restoreSnapshot: false });
  }
  if (viewport.controls) {
    viewport.controls._dTheta = 0;
    viewport.controls._dPhi = 0;
    viewport.controls._ptrs?.clear?.();
    viewport.controls._pinch = 0;
    viewport.controls._didInteract = false;
    viewport.controls.enabled = !(edit.active && edit.editor?.cutTool === 'knife');
    if (viewport.camera) {
      viewport.controls.camera = viewport.camera;
    }
  }
  if (viewport.orthoCam) {
    viewport.orthoHalfH = 5.5;
    viewport.orthoCam.top = viewport.orthoHalfH;
    viewport.orthoCam.bottom = -viewport.orthoHalfH;
  }
  if (viewport.camera) {
    viewport.camera.position.set(6.5, 4.8, 8.2);
  }
  if (viewport.perspCam && viewport.perspCam !== viewport.camera) {
    viewport.perspCam.position.set(6.5, 4.8, 8.2);
  }
  if (viewport.orthoCam && viewport.orthoCam !== viewport.camera) {
    viewport.orthoCam.position.set(6.5, 4.8, 8.2);
  }
  if (viewport.controls) {
    viewport.controls.target.set(0, 0, 0);
    viewport.controls.syncFromCamera?.();
    viewport.controls.update?.();
  }
  if (viewport.gizmo) {
    viewport.gizmo._rect = null;
  }
  resizeRenderer();
  hideDetailMaps();
  markViewportDirty(4);
}

export function focusOnObject(obj) {
  if (!obj) return;
  if (cameraView.activeSceneCam) {
    exitCameraView({ restoreSnapshot: false });
  }
  viewport.controls?.focusOnObject(obj);
  hideDetailMaps();
  markViewportDirty(4);
}

export function syncEditPivotUI() {
  const on = Boolean(viewport.gizmo && viewport.gizmo.editPivot);
  if (dom.btnEditPivot) {
    dom.btnEditPivot.textContent = on ? 'Pivote: On' : 'Pivote: Off';
    dom.btnEditPivot.classList.toggle('is-active', on);
  }
  if (dom.btnInspectorEditPivot) {
    dom.btnInspectorEditPivot.classList.toggle('is-active', on);
    dom.btnInspectorEditPivot.textContent = on ? 'Salir editar pivote' : 'Editar pivote en visor';
  }
}

export function syncSnapUI(snapOn = viewport.snapOn) {
  const enabled = Boolean(snapOn);
  if (dom.btnSnap) {
    dom.btnSnap.textContent = enabled ? 'Snap: On' : 'Snap: Off';
    dom.btnSnap.classList.toggle('is-active', enabled);
  }
  syncSnapCircleUI();
  return enabled;
}

export function syncGizmoSpaceUI(
  space = viewport.gizmo?.space || edit.editor?.space || readStudioPreferences().gizmoSpace
) {
  const normalized = space === 'world' ? 'world' : 'local';
  if (dom.btnSpace) {
    dom.btnSpace.textContent = normalized === 'world' ? 'Espacio: Mundo' : 'Espacio: Local';
    dom.btnSpace.classList.toggle('is-active', normalized === 'local');
  }
  if (dom.btnSubPoseSpace) {
    const isLocal = normalized === 'local';
    dom.btnSubPoseSpace.classList.toggle('is-active', isLocal);
    dom.btnSubPoseSpace.setAttribute('aria-pressed', isLocal ? 'true' : 'false');
    if (dom.subPoseSpaceLabel) dom.subPoseSpaceLabel.textContent = isLocal ? 'Local' : 'Mundo';
  }
  return normalized;
}

export function applyStudioPreferencesToUI(prefs = readStudioPreferences()) {
  syncGizmoSpaceUI(viewport.gizmo ? viewport.gizmo.space : prefs.gizmoSpace);
  syncSnapUI(viewport.snapOn);
  if (dom.gizmoStyleSelect) {
    dom.gizmoStyleSelect.value = prefs.gizmoStyle;
  }
  if (dom.renderQuality) {
    dom.renderQuality.value = prefs.renderQuality;
  }
  if (dom.pixelateOnRotate) {
    dom.pixelateOnRotate.checked = Boolean(prefs.pixelateOnRotate);
  }
  const smartPrefs = readSmartRenderPrefs();
  if (dom.smartTemporalUpscale) {
    dom.smartTemporalUpscale.checked = Boolean(smartPrefs.temporalUpscale);
  }
  if (dom.smartFoveated) {
    dom.smartFoveated.checked = Boolean(smartPrefs.foveatedRendering);
  }
  if (dom.smartShadowCache) {
    dom.smartShadowCache.checked = Boolean(smartPrefs.staticShadowCache);
  }
  if (dom.smartAutoBake) {
    dom.smartAutoBake.checked = Boolean(smartPrefs.autoBake);
  }
  syncSmartBakeStatusUI();
  if (dom.renderBackend) {
    const resolvedBackend =
      prefs.renderBackend === 'webgpu' && viewport.renderer && !viewport.renderer.isWebGPU
        ? viewport.renderer.backendType
        : prefs.renderBackend;
    dom.renderBackend.value = resolvedBackend;
  }
  const useOrtho =
    (viewport.camera && viewport.orthoCam && viewport.camera === viewport.orthoCam) ||
    (!viewport.camera && prefs.viewportCameraType === 'orthographic');
  if (dom.cameraType) {
    dom.cameraType.value = useOrtho ? 'orthographic' : 'perspective';
  }
  if (dom.fovRow) {
    dom.fovRow.hidden = Boolean(useOrtho);
  }
  const fovVal = Math.round(viewport.perspCam?.fov ?? prefs.viewportCameraFov);
  if (dom.cameraFov) {
    dom.cameraFov.value = String(fovVal);
    syncRangeVisual(dom.cameraFov);
  }
  if (dom.cameraFovVal) {
    dom.cameraFovVal.textContent = `${fovVal}°`;
  }
}

export function buildGizmo(style) {
  const normalizedStyle = style === 'classic' ? 'classic' : 'made3d';
  const prevMode = viewport.gizmo ? viewport.gizmo.mode : 'translate';
  const prevSpace = viewport.gizmo ? viewport.gizmo.space : readStudioPreferences().gizmoSpace;
  const prevEditPivot = viewport.gizmo ? viewport.gizmo.editPivot : false;
  const prevAttached = viewport.gizmo ? viewport.gizmo.objects.slice() : [];
  if (viewport.gizmo) {
    viewport.gizmo.dispose();
  }

  const GizmoCtor = normalizedStyle === 'classic' ? GizmoClassic : GizmoMade3d;
  const gizmo = new GizmoCtor(viewport.camera, viewport.renderer.domElement, {
    controls: viewport.controls,
    picker: viewport.picker,
    selectionRoot: viewport.scene,
    mode: prevMode,
    space: prevSpace,
    editPivot: prevEditPivot,
    trackHistory: false,
    outlinerMode: typeof viewport.renderer?.renderOutline === 'function' ? 'gpu' : 'canvas',
    outlineWhenHidden: !edit.active,
  });
  const prevSnapSettings = viewport.gizmo?.snapSettings ? { ...viewport.gizmo.snapSettings } : null;
  if (prevSnapSettings && typeof gizmo.setSnapSettings === 'function') {
    gizmo.setSnapSettings({ ...prevSnapSettings, enabled: Boolean(viewport.snapOn) });
  } else {
    gizmo.setSnap(Boolean(viewport.snapOn));
  }
  const snapSnap = getSnapSettingsSnapshot();
  const prevProp = viewport.gizmo?.proportional
    ? { ...viewport.gizmo.proportional }
    : {
        enabled: snapSnap.propEnabled,
        radius: snapSnap.propRadius,
        falloff: snapSnap.propFalloff,
        connectedOnly: snapSnap.propConnectedOnly,
      };
  gizmo.setProportional?.(prevProp);
  edit.editor?.setSpace?.(gizmo.space);
  edit.editor?.setSnap?.(Boolean(viewport.snapOn));

  gizmo.addEventListener('proportionalChange', (cfg) => {
    syncProportionalFromEngine(cfg);
  });

  gizmo.addEventListener('editPivotChange', () => {
    syncEditPivotUI();
    markViewportDirty(3);
  });

  gizmo.addEventListener('spaceChange', ({ value }) => {
    edit.editor.setSpace(value);
    syncGizmoSpaceUI(value);
    updateStudioPreferences({ gizmoSpace: value });
    markViewportDirty(3);
  });

  gizmo.addEventListener('multiSelectChange', (e) => {
    if (e?.value ?? e?.enabled) {
      setStatus('Multi-selección activa (amarillo). Toca más objetos o el vacío para salir.');
    }
    syncSelectedUI();
    renderObjectList();
    markViewportDirty(3);
  });

  gizmo.addEventListener('select', (e) => {
    const list = gizmo.objects ? gizmo.objects.slice() : [];
    sceneStore.selectedList = list;
    sceneStore.selected = e.object || (list.length ? list[list.length - 1] : null);
    const rigHidingGizmo = isIkSetupActive() || (rig.active && (rig.rigger.boneTool || (rig.rigger.weightPaint && !rig.rigger.posePreview)));
    const sculptToolOn = Boolean(sculpt.active && sculpt.sculptor?.enabled);
    const paintToolOn = Boolean(paint.active && paint.painter?.enabled);
    if (rigHidingGizmo || sculptToolOn || edit.active || paintToolOn) {
      gizmo.visible = false;
    } else if (cameraView.activeSceneCam) {
      gizmo.visible = sceneStore.selected !== cameraView.activeSceneCam;
    } else {
      gizmo.visible = true;
    }
    syncCameraHelperSelection();
    syncSelectedUI();
    syncEditUI();
    history._hooks.syncPaintUI?.();
    history._hooks.syncRigUI?.();
    history._hooks.syncShaderUI?.(sceneStore.selected);
    syncGizmoXyzPanel();
    syncViewCameraQuickBtn();
    syncAnimationUI();
    renderObjectList();
    markViewportDirty(3);
  });

  gizmo.addEventListener('boxselect-armed', () => {
    setStatus('Recuadro activo: arrastra para seleccionar varios objetos.');
  });

  gizmo.addEventListener('pick', (e) => {
    const hit = e.hit;
    if (!hit) return;
    if (hit.type === 'box') {
      const count = Array.isArray(hit.objects) ? hit.objects.length : 0;
      setStatus(count ? `${count} objeto(s) seleccionado(s).` : 'Sin objetos en el recuadro.');
    } else if (hit.type === 'bone' && hit.bone) {
      const cands = hit.candidates || [hit.bone];
      const name = hit.bone.name || `Hueso #${hit.bone.id}`;
      if (cands.length > 1) {
        const idx = cands.indexOf(hit.bone) + 1;
        setStatus(`Hueso: ${name} (${idx}/${cands.length} superpuestos)`);
      } else {
        setStatus(`Hueso seleccionado: ${name}`);
      }
    } else if (hit.type === 'light' && hit.object) {
      setStatus(`Luz seleccionada: ${hit.object.name || 'Luz'}`);
    } else if (hit.type === 'camera' && hit.object) {
      setStatus(`Cámara seleccionada: ${hit.object.name || 'Cámara'}`);
    } else if (hit.type === 'particle' && hit.object) {
      setStatus(`Emisor seleccionado: ${hit.object.name || 'Partículas'}`);
    } else if (hit.type === 'waypoint' && hit.object) {
      setStatus(`${hit.role || 'Punto'} seleccionado: ${hit.object.name || 'Punto hidráulico'} — muévelo con el gizmo.`);
    } else if (hit.type === 'joint' && hit.object) {
      setStatus(`${hit.role || 'R'} seleccionado en "${hit.jointOwner?.name || 'objeto'}" — arrastra el gizmo para acomodarlo.`);
    }
  });

  gizmo.addEventListener('objectChange', () => {
    if (sceneStore.selected?.isHydraulicJointHandle) {
      syncConstraintFromJointHandle(sceneStore.selected);
    }
    syncGizmoXyzPanel();
    markViewportDirty(3);
  });

  let _dragConstraintBefore = null;
  gizmo.addEventListener('dragstart', () => {
    _dragConstraintBefore = viewport.scene ? captureConstraintUndoSnapshot(viewport.scene) : null;
    updateReadout(gizmo);
    markViewportDirty(4);
  });

  gizmo.addEventListener('drag', () => {
    updateReadout(gizmo);
    markViewportDirty(4);
  });

  gizmo.addEventListener('dragend', (e) => {
    if (dom.gizmoReadout) dom.gizmoReadout.hidden = true;
    const constraintBefore = _dragConstraintBefore;
    _dragConstraintBefore = null;
    const constraintAfter =
      constraintBefore && viewport.scene ? captureConstraintUndoSnapshot(viewport.scene) : null;
    if (e && e.os && e.before && e.after) {
      history.runGrouped('Transformar', () => {
        history.push({
          type: 'transform',
          os: e.os.slice(),
          before: e.before.map(cloneLocalState),
          after: e.after.map(cloneLocalState),
          ...(e.ikPolePatch ? { ikPolePatch: e.ikPolePatch } : {}),
          ...(constraintBefore && constraintAfter ? { constraintBefore, constraintAfter } : {}),
        });
        recordAutoKeyframeIfNeeded(e.os, {
          beforeList: e.before,
          afterList: e.after,
          ...(e.rotDelta ? { rotDelta: e.rotDelta } : {}),
        });
      });
    }
    history.updateButtons();
    markViewportDirty(4);
  });

  viewport.gizmo = gizmo;
  viewport.gizmoStyle = normalizedStyle;
  viewport.scene.add(gizmo);
  if (cameraView.activeSceneCam && cameraView.viewCam) {
    gizmo.camera = cameraView.viewCam;
  }
  if (prevAttached.length) {
    gizmo.attach(prevAttached);
    sceneStore.selectedList = prevAttached.slice();
  }
  if (cameraView.activeSceneCam) {
    gizmo.visible = sceneStore.selected !== cameraView.activeSceneCam;
    gizmo.deselectOnEscape = false;
  }
  if (viewport.isLayoutEditor) {
    gizmo.enabled = false;
  }
  const sculptToolOn = Boolean(sculpt.active && sculpt.sculptor?.enabled);
  const paintToolOn = Boolean(paint.active && paint.painter?.enabled);
  if (sculptToolOn || edit.active || paintToolOn || isIkSetupActive() || (rig.active && (rig.rigger.boneTool || (rig.rigger.weightPaint && !rig.rigger.posePreview)))) {
    gizmo.enabled = false;
    gizmo.visible = false;
  }
  const activeMode = edit.active ? edit.editor.transformMode : gizmo.mode;
  document.querySelectorAll('.seg-btn[data-mode]').forEach((btn) => {
    const active = btn.dataset.mode === activeMode;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
  syncEditPivotUI();
  syncGizmoSpaceUI(gizmo.space);
  history.updateButtons();
  markViewportDirty(3);
}

export function setGizmoStyle(style) {
  const normalized = style === 'classic' ? 'classic' : 'made3d';
  if (dom.gizmoReadout) dom.gizmoReadout.hidden = true;
  buildGizmo(normalized);
  if (dom.gizmoStyleSelect) dom.gizmoStyleSelect.value = normalized;
  updateStudioPreferences({ gizmoStyle: normalized });
  markViewportDirty(3);
}

export function setGizmoMode(mode) {
  if (sculpt.active) {
    setSculptToolActive(false);
  }
  if (paint.active) {
    paint.painter?.setEnabled?.(false);
    if (dom.paintOverlay) {
      dom.paintOverlay.hidden = true;
      const ctx = dom.paintOverlay.getContext?.('2d');
      if (ctx) ctx.clearRect(0, 0, dom.paintOverlay.width, dom.paintOverlay.height);
    }
    dom.viewportWrap?.classList.remove('is-paint-cursor');
    history._hooks.syncPaintUI?.();
  }
  if (rig.active && (rig.rigger.boneTool || (rig.rigger.weightPaint && !rig.rigger.posePreview))) {
    rig.rigger.flushActiveWeightStroke?.();
    rig.rigger.boneTool = false;
    rig.rigger.weightPaint = false;
    rig.rigger.hover = null;
    history._hooks.ensureRigWeightPaintRestored?.();
    if (rig.rigger.selectedBone && isInScene(rig.rigger.selectedBone) && (!sceneStore.selected || !sceneStore.selected.isBone)) {
      selectObject(rig.rigger.selectedBone);
    } else {
      history._hooks.syncRigUI?.();
    }
  }
  if (edit.active) {
    edit.editor.setTransformMode(mode);
    document.querySelectorAll('.seg-btn[data-mode]').forEach((btn) => {
      const active = btn.dataset.mode === mode;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    syncEditUI();
    syncGizmoXyzPanel();
    markViewportDirty(3);
    return;
  }
  if (viewport.gizmo) {
    const ikBlocking = isIkSetupActive();
    viewport.gizmo.enabled = !viewport.isLayoutEditor && !ikBlocking;
    viewport.gizmo.visible =
      !ikBlocking &&
      !sceneStore.selected?.isAudio &&
      !sceneStore.selected?.userData?.audioMedia &&
      !(cameraView.activeSceneCam && sceneStore.selected === cameraView.activeSceneCam);
    if (viewport.gizmo.editPivot) viewport.gizmo.setEditPivot(false);
    viewport.gizmo.setMode(mode);
  }
  document.querySelectorAll('.seg-btn[data-mode]').forEach((btn) => {
    const active = btn.dataset.mode === mode;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
  syncEditPivotUI();
  syncGizmoXyzPanel();
  syncAnimationHeader();
  markViewportDirty(3);
}

export function setEditPivotMode(on) {
  if (sculpt.active && on) setSculptMode(false);
  if (paint.active && on) history._hooks.setPaintMode?.(false);
  if (edit.active && on) setEditMode(false);
  if (rig.active && on) history._hooks.setRigMode?.(false);
  const next = Boolean(on);
  if (viewport.gizmo) viewport.gizmo.setEditPivot(next);
  syncEditPivotUI();
  markViewportDirty(3);
}

export function applyDeviceTierDefaults(renderer, quality = renderer?.quality) {
  if (!renderer) return;
  const isUltraLow = renderer.deviceTier === 'ultra-low';
  const usePotato = quality === 'low' || (isUltraLow && quality !== 'high');
  if (usePotato) {
    renderer.alwaysScreenCull = true;
    renderer.occlusionCulling = true;
    renderer.interactionMeshLod = false;
    renderer.qemInteractionLod = !isUltraLow;
    renderer.distanceLod = true;
    renderer.sharpUpscale = true;
    renderer.superResolution = true;
    // Allow governor to drop resolution smoothly down to real safe floors when heavy 50-100MB models need FPS.
    renderer.minInternalHeight = isUltraLow ? 160 : 220;
    const maxR = Number(renderer.maxPixelRatio) || 1;
    renderer.minPixelRatio = Math.min(maxR, isUltraLow ? 0.35 : 0.45);
    renderer.minInteractionPixelRatio = Math.min(renderer.minPixelRatio, isUltraLow ? 0.25 : 0.35);
    renderer.targetFps = 30;
    renderer._target = 1000 / 30;
    renderer._maxFrameUploads = isUltraLow ? 2 : 3;
    renderer.lowEndTextureCap = isUltraLow ? 512 : 1024;
    renderer._maxTexDimCache = 0;
    renderer._lodOptions = null;
    renderer._qemLodOptions = null;
    renderer.governor?.configure({
      deviceTier: renderer.deviceTier || 'low',
      isMobile: Boolean(renderer.isMobile),
      targetFps: 30,
    });
    if (viewport.scheduler && typeof viewport.scheduler.setMaxFps === 'function') {
      viewport.scheduler.setMaxFps(30);
    }
  } else {
    renderer.alwaysScreenCull = undefined;
    renderer.interactionMeshLod = false;
    renderer.qemInteractionLod = true;
    renderer.minInternalHeight = 0;
    renderer.targetFps = 60;
    renderer._target = 1000 / 60;
    renderer._maxFrameUploads = 0;
    renderer.lowEndTextureCap = 0;
    renderer._maxTexDimCache = 0;
    renderer._lodOptions = null;
    renderer._qemLodOptions = null;
    renderer.governor?.configure({
      deviceTier: renderer.deviceTier || 'medium',
      isMobile: Boolean(renderer.isMobile),
      targetFps: 60,
    });
    if (viewport.scheduler && typeof viewport.scheduler.setMaxFps === 'function') {
      viewport.scheduler.setMaxFps(0);
    }
  }
  applySmartRenderPrefs(renderer, readSmartRenderPrefs());
}

export function applySmartRenderPrefs(renderer, smartPrefs = readSmartRenderPrefs()) {
  if (!renderer || !smartPrefs) return;
  renderer.temporalUpscale = Boolean(smartPrefs.temporalUpscale);
  renderer.foveatedRendering = Boolean(smartPrefs.foveatedRendering);
  renderer.staticShadowCache = Boolean(smartPrefs.staticShadowCache);
  renderer.resetTemporal?.();
  if (viewport.smartBake) {
    viewport.smartBake.setDeviceTier(renderer.deviceTier || 'medium');
    viewport.smartBake.setEnabled(Boolean(smartPrefs.autoBake), viewport.scene || null);
  }
}

export function syncSmartBakeStatusUI() {
  if (!dom.smartBakeStatus) return;
  const bake = viewport.smartBake;
  if (!bake) {
    dom.smartBakeStatus.textContent = 'Horneados: 0 · Edición: 0';
    return;
  }
  const s = bake.getStats();
  if (!s.enabled) {
    dom.smartBakeStatus.textContent = 'Horneado desactivado';
    return;
  }
  const parts = [`Horneados: ${s.bakedCount}`, `Edición: ${s.liveEditingCount}`];
  if (s.pendingCount > 0) parts.push(`Pend.: ${s.pendingCount}`);
  dom.smartBakeStatus.textContent = parts.join(' · ');
}

export async function initEngine(backendPref = null) {
  const prefs = readStudioPreferences();
  const requestedBackend = backendPref || prefs.renderBackend || 'auto';
  viewport.snapOn = Boolean(prefs.snapOn);
  viewport.gizmoStyle = prefs.gizmoStyle;

  try {
    const reqAA = prefs.renderQuality === 'high' ? true : undefined;
    let renderer;
    try {
      renderer = await Renderer.create({
        canvas: dom.canvas,
        backend: requestedBackend,
        quality: prefs.renderQuality,
        pixelateOnRotate: prefs.pixelateOnRotate,
        antialias: reqAA,
        alpha: true,
        neutralLighting: Boolean(lighting.neutralMode),
        shadowsEnabled: Boolean(lighting.shadowsEnabled),
        detailMapsEnabled: false,
      });
    } catch (primaryErr) {
      if (requestedBackend === 'auto') throw primaryErr;
      renderer = await Renderer.create({
        canvas: dom.canvas,
        backend: 'auto',
        quality: prefs.renderQuality,
        pixelateOnRotate: prefs.pixelateOnRotate,
        antialias: reqAA,
        alpha: true,
        neutralLighting: Boolean(lighting.neutralMode),
        shadowsEnabled: Boolean(lighting.shadowsEnabled),
        detailMapsEnabled: false,
      });
    }
    applyDeviceTierDefaults(renderer, prefs.renderQuality);
    renderer.onContextLost = () => {
      showFallback('Se perdió el contexto gráfico. Puedes reintentar o recargar la página.');
    };
    renderer.onContextRestored = () => {
      hideFallback();
      markViewportDirty(4);
    };
    renderer._onLodReady = () => markViewportDirty(3);
    viewport.renderer = renderer;
    renderer.shadingMode = viewport.shadingMode || 'rendered';
    renderer.shadingOptions = viewport.shadingOptions || null;
    hideDetailMaps();
    viewport.ktx2Loader = null;
    viewport.dracoLoader = null;
  } catch (err) {
    showFallback(err && err.message ? err.message : 'No se pudo crear el contexto gráfico (WebGPU / WebGL2).');
    return false;
  }

  const scene = new Scene();
  scene.background = new Color(lighting.fogColorHex);
  scene.backgroundMode = lighting.bgMode || 'sky';
  scene.fog = new Fog(lighting.fogColorHex, 10, lighting.fogFar);
  viewport.scene = scene;
  const smartPrefs = readSmartRenderPrefs();
  if (!viewport.smartBake) {
    viewport.smartBake = new SmartBakeManager({
      enabled: Boolean(smartPrefs.autoBake),
      onShadowDirty: () => {
        viewport.renderer?.invalidateShadowCache?.();
      },
      onMeshBaked: () => {
        viewport.renderer?.resetTemporal?.();
        markViewportDirty(2);
      },
    });
  }
  viewport.smartBake.setDeviceTier(viewport.renderer?.deviceTier || 'medium');
  viewport.smartBake.setEnabled(Boolean(smartPrefs.autoBake), scene);

  const { w: initW, h: initH } = getWrapSize();
  const aspect = Math.max(1, initW) / Math.max(1, initH);
  viewport.perspCam = new PerspectiveCamera(prefs.viewportCameraFov, aspect, 0.05, 1200);
  viewport.perspCam.position.set(6.5, 4.8, 8.2);

  viewport.orthoCam = new OrthographicCamera(
    -viewport.orthoHalfH * aspect,
    viewport.orthoHalfH * aspect,
    viewport.orthoHalfH,
    -viewport.orthoHalfH,
    0.05,
    1200
  );
  viewport.orthoCam.position.copy(viewport.perspCam.position);

  viewport.camera = prefs.viewportCameraType === 'orthographic' ? viewport.orthoCam : viewport.perspCam;

  const controls = new OrbitControls(viewport.camera, viewport.renderer.domElement);
  controls.target.set(0, 0, 0);
  controls.minDistance = 0.05;
  controls.maxDistance = 600;
  controls.zoomSpeed = 1.8;
  controls.rotateSpeed = 1.15;
  controls.panSpeed = 1.15;
  controls.dampingFactor = 0.18;
  controls.update();
  controls.addEventListener?.('start', () => markViewportDirty(6));
  controls.addEventListener?.('change', () => markViewportDirty(4));
  controls.addEventListener?.('end', () => markViewportDirty(6));
  viewport.controls = controls;
  bindCameraViewControls(controls);

  const picker = new Picker(viewport.renderer.domElement);
  picker.getSelection = () => ({
    selected: sceneStore.selected,
    selectedSet: new Set(
      Array.isArray(sceneStore.selectedList) && sceneStore.selectedList.length
        ? sceneStore.selectedList
        : sceneStore.selected
        ? [sceneStore.selected]
        : []
    ),
  });
  viewport.picker = picker;

  const grid = new GridHelper(28, 28, 0x4b515c, 0x22262e, { opacity: 0.7 });
  grid.position.y = 0.002;
  grid.pickable = false;
  grid.exportable = false;
  scene.add(grid);
  sceneStore.grid = grid;

  const floorGeo = new PlaneGeometry(40, 40);
  const floorMat = new StandardMaterial({ color: 0x16181d, shininess: 8 });
  const floor = new Mesh(floorGeo, floorMat);
  floor.name = 'Piso';
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  floor.castShadow = false;
  floor.pickable = false;
  floor.exportable = false;
  floor.isFloor = true;
  scene.add(floor);
  sceneStore.floor = floor;

  const ambient = new AmbientLight(0xffffff, 0);
  ambient.exportable = false;
  ambient.visible = !lighting.neutralMode;
  scene.add(ambient);
  lighting.ambientLight = ambient;

  const dir = new DirectionalLight(0xfff3df, 0);
  dir.name = 'Sol 1';
  dir.position.set(7, 10, 6);
  dir.target.set(0, 0, 0);
  dir.castShadow = false;
  dir.shadow.mapSize = 1024;
  dir.shadow.bias = 0.002;
  dir.shadow.radius = 1.25;
  dir.shadow.camera = { left: -9, right: 9, top: 9, bottom: -9, near: 0.5, far: 36 };
  dir.pickable = false;
  dir.exportable = false;
  dir.showOverlay = false;
  dir.userData.enabled = false;
  dir.visible = false;
  scene.add(dir);
  lighting.dirLight = dir;

  const point = new PointLight(0xffffff, 0, 12, 2);
  point.name = 'Luz puntual 1';
  point.position.set(-4.5, 3.2, -3.5);
  point.castShadow = false;
  point.pickable = false;
  point.exportable = false;
  point.showOverlay = false;
  point.userData.enabled = false;
  point.visible = false;
  scene.add(point);
  lighting.pointLight = point;

  buildGizmo(prefs.gizmoStyle);
  resizeRenderer();
  syncShadowResolutionUI();
  applyStudioPreferencesToUI(prefs);

  const scheduleViewportResize = (ev) => {
    if (document.documentElement?.classList?.contains('is-bar-peek') && ev?.type !== 'orientationchange') {
      const { w, h } = getWrapSize();
      if (w === _lastCanvasWrapW && h === _lastCanvasWrapH) {
        return;
      }
    }
    scheduleSettledResize();
  };

  const ro = new ResizeObserver(scheduleViewportResize);
  ro.observe(dom.viewportWrap);
  window.addEventListener('resize', scheduleViewportResize);
  window.addEventListener('orientationchange', scheduleViewportResize);
  window.visualViewport?.addEventListener?.('resize', scheduleViewportResize);
  document.addEventListener('fullscreenchange', scheduleViewportResize);
  markViewportDirty(6);

  return true;
}

export async function switchRenderBackend(backendPref = 'auto') {
  if (!dom.viewportWrap || !dom.canvas) return null;
  const oldRenderer = viewport.renderer;
  const oldCanvas = dom.canvas;
  const nextCanvas = document.createElement('canvas');
  nextCanvas.id = oldCanvas.id || 'viewport';
  nextCanvas.tabIndex = oldCanvas.tabIndex;

  const quality = oldRenderer ? oldRenderer.quality : 'auto';
  const pixelateOnRotate = oldRenderer ? oldRenderer.pixelateOnRotate : readStudioPreferences().pixelateOnRotate;
  const clearColor = oldRenderer ? oldRenderer.clearColor.slice() : [0, 0, 0];
  const colorSpace = oldRenderer ? oldRenderer.colorSpace : 'srgb';

  const { w: nextW, h: nextH } = getWrapSize();
  nextCanvas.width = nextW;
  nextCanvas.height = nextH;

  const nextRenderer = await Renderer.create({
    canvas: nextCanvas,
    backend: backendPref,
    quality,
    pixelateOnRotate,
    colorSpace,
    antialias: quality === 'high' ? true : undefined,
    neutralLighting: Boolean(lighting.neutralMode),
    shadowsEnabled: Boolean(lighting.shadowsEnabled),
    detailMapsEnabled: false,
  });
  applyDeviceTierDefaults(nextRenderer, quality);
  nextRenderer.clearColor = clearColor;
  nextRenderer.onContextLost = () => {
    showFallback('Se perdió el contexto gráfico. Puedes reintentar o recargar la página.');
  };
  nextRenderer.onContextRestored = () => {
    hideFallback();
    markViewportDirty(4);
  };
  nextRenderer._onLodReady = () => markViewportDirty(3);

  const prevCtrl = viewport.controls;
  const ctrlCam = prevCtrl?.camera || viewport.camera;
  if (prevCtrl) prevCtrl.dispose();
  if (viewport.gizmo) viewport.gizmo.dispose();
  if (oldRenderer) oldRenderer.dispose();

  oldCanvas.replaceWith(nextCanvas);
  dom.canvas = nextCanvas;
  viewport.renderer = nextRenderer;
  nextRenderer.shadingMode = viewport.shadingMode || 'rendered';
  nextRenderer.shadingOptions = viewport.shadingOptions || null;
  hideDetailMaps();
  if (viewport.ktx2Loader) {
    viewport.ktx2Loader.detectSupport(nextRenderer);
  }

  const nextCtrl = new OrbitControls(ctrlCam, nextCanvas);
  if (prevCtrl) nextCtrl.copySettingsFrom(prevCtrl);
  nextCtrl.enabled = !(cameraView.activeSceneCam && cameraView.camViewLocked);
  nextCtrl.update();
  nextCtrl.addEventListener?.('start', () => markViewportDirty(6));
  nextCtrl.addEventListener?.('change', () => markViewportDirty(4));
  nextCtrl.addEventListener?.('end', () => markViewportDirty(6));
  viewport.controls = nextCtrl;
  bindCameraViewControls(nextCtrl);

  if (viewport.picker) viewport.picker.dom = nextCanvas;
  viewport.scene?.invalidateMaterials();

  buildGizmo(viewport.gizmoStyle || 'made3d');
  resizeRenderer();
  syncShadowResolutionUI();
  hideFallback();
  markViewportDirty(6);
  return nextRenderer;
}
