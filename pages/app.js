import { initDebugConsole } from '../editor/ui/debugConsole.js';
import { SkeletonHelper, evaluateSceneConstraints, getConstraintPreviewDraft } from '../src/modules/rigging.js';
import { physicsSystem } from '../src/physics/PhysicsSystem.js';
import { syncObjectDependentModifiers } from '../src/modules/modeling.js';
import { dom, setStatus } from '../editor/dom.js';
import {
  clock,
  viewport,
  sceneStore,
  lighting,
  cameraView,
  recorder,
  sculpt,
  edit,
  paint,
  rig,
  uvEditor,
  debug,
  timeline,
  getCameraMeta,
  isDescendantOrSelf,
} from '../editor/store.js';
import { SystemScheduler } from '../editor/loop.js';
import { history } from '../editor/history.js';
import {
  initEngine,
  buildGizmo,
  selectObject,
  syncCameraHelperSelection,
  syncShadowResolutionUI,
  applyStudioPreferencesToUI,
  resizeRenderer,
  scheduleSettledResize,
  syncDetailMapsCameraState,
  applyDeviceTierDefaults,
  markViewportDirty,
} from '../editor/viewport.js';
import {
  updateViewfinderOverlay,
  exitCameraView,
  stopCameraVideo,
  updateVideoRecordingUI,
  updateCameraViewControlSession,
  flushPendingCameraControlSession,
} from '../editor/cameraView.js';
import {
  setSculptMode,
  syncSculptUI,
  renderSculptOverlay,
} from '../editor/sculptController.js';
import {
  setPaintMode,
  syncPaintUI,
  renderPaintOverlay,
  renderPaintManagerList,
  updatePaintUvPreview,
} from '../editor/paintController.js';
import { exitUvEditor } from '../editor/paint/uvEditor.js';
import {
  setEditMode,
  syncEditUI,
  renderEditOverlay,
} from '../editor/editController.js';
import {
  setRigMode,
  syncRigUI,
  renderRigOverlay,
  ensureRigWeightPaintRestored,
} from '../editor/rigController.js';
import { syncShaderUIOnSelection } from '../editor/shaderController.js';
import { isIkSetupActive } from '../editor/rig/ikSetup.js';
import {
  initStudioProject,
} from '../editor/projectController.js';
import {
  bindUI,
  syncSelectedUI,
  syncTransformInputs,
  syncAnimatedInspectorValues,
  syncAnimatedSettingsLights,
  renderObjectList,
} from '../editor/inspectorUI.js';
import {
  isPreloadMode,
  notifyPreloadReady,
  finishPageBoot,
  verifyOrientationBeforeSwitch,
  settleFullscreenBeforeBoot,
  registerShellDeactivateHandler,
} from '../editor/ui/pageTransition.js';
import {
  bindSafeAreaSync,
  syncSafeAreaInsets,
  SAFE_AREA_STORAGE_KEY,
  SCREEN_CORNERS_STORAGE_KEY,
  ensureScreenCornersPrompt,
} from '../editor/ui/safeArea.js';
import {
  applyThemeToDocument,
  syncThemeAcrossTabs,
} from '../editor/ui/themePreferences.js';
import {
  applyLanguageToDocument,
  syncLanguageAcrossTabs,
} from '../editor/ui/languagePreferences.js';
import {
  applyMotionToDocument,
  syncMotionAcrossTabs,
  bindModeEnterAnimations,
  replayModeEnterAnimation,
} from '../editor/ui/motionPreferences.js';
import {
  applyInterfaceModeToDocument,
  getInterfaceModeLabel,
  syncInterfaceModeAcrossTabs,
  writeInterfaceModePreference,
} from '../editor/ui/interfaceModePreferences.js';
import { initFuturisticAurora } from '../editor/ui/futuristicAurora.js';
import {
  STUDIO_PREFERENCES_STORAGE_KEY,
  readStudioPreferences,
} from '../editor/ui/studioPreferences.js';
import { syncCameraRenderPreferencesUI } from '../editor/ui/inspector/lightCamera.js';
import {
  initPWA,
  isFileImportOrPickerActive,
  recoverFullscreenAfterDownload,
} from '../editor/ui/pwa.js';
import { initNativeLandscapeGuard } from '../editor/ui/mobileLandscape.js';
import { initZoomGuard } from '../editor/ui/zoomGuard.js';
import { ensureInitialStoragePrompt } from '../editor/ui/storagePrompt.js';
import { ensureInitialInterfaceModePrompt } from '../editor/ui/interfaceModePrompt.js';
import { initStudioTutorials } from '../editor/ui/tutorial.js';
import { closeAllPopovers, syncAppModeUI, syncStudioOrientationClass } from '../editor/ui/popovers.js';
import { bindMyThingsUI, renderMyThingsList } from '../editor/ui/myThingsUI.js';
import {
  applyLayoutConfigToDom,
  readLayoutConfig,
  getEffectiveStudioLayoutMode,
  LAYOUT_CONFIG_STORAGE_PREFIX,
  LAYOUT_PROFILES_STORAGE_PREFIX,
} from '../editor/ui/layoutConfig.js';
import {
  getLayoutEditorMode,
  initLayoutEditor,
} from '../editor/ui/layoutEditor.js';
import { ensureAllModePanels, ensureLazyPanel, prefetchModePanels } from '../editor/ui/lazyPanels.js';
import { initRightDock, syncRightDockState, syncStudioLayoutMetrics } from '../editor/ui/rightDock.js';
import { initShadingBar, placeViewportShadingBar } from '../editor/ui/shadingBar.js';
import { initAnnotateTool, renderAnnotateOverlay } from '../editor/ui/annotateTool.js';
import { initViewportViewGizmo, renderViewportViewGizmo } from '../editor/ui/viewGizmo.js';
import { initSnapPopover } from '../editor/ui/snapPopover.js';
import { initModeSubbar } from '../editor/ui/modeSubbar.js';
import { initMadeGuide } from '../editor/guide/madeGuide.js';
import {
  bindAnimationUI,
  syncAnimationUI,
  setTimelineCollapsed,
  stepAnimationTimeline,
  stepCameraTimelinePlayback,
  getMaxSceneAnimationDuration,
  restoreClipState,
  captureAnimStateSnapshot,
  restoreAnimStateSnapshot,
  flushAutoKeyframeSessions,
  setAnimationHooks,
} from '../editor/animationController.js';

applyThemeToDocument();
syncThemeAcrossTabs();
applyLanguageToDocument();
syncLanguageAcrossTabs();
applyMotionToDocument();
syncMotionAcrossTabs();
const syncStudioInterfaceModeUI = (mode) => {
  const buttons = document.querySelectorAll('[data-studio-ifmode]');
  buttons.forEach((btn) => {
    const active = btn.dataset.studioIfmode === mode;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
};

const initialInterfaceMode = applyInterfaceModeToDocument();
syncStudioInterfaceModeUI(initialInterfaceMode);
syncInterfaceModeAcrossTabs((nextMode) => syncStudioInterfaceModeUI(nextMode));
initFuturisticAurora('.app-shell');

const studioIfModeSwitch = document.getElementById('studio-ifmode-switch');
if (studioIfModeSwitch) {
  studioIfModeSwitch.addEventListener('click', (ev) => {
    const btn = ev.target?.closest?.('[data-studio-ifmode]');
    if (!btn) return;
    const next = writeInterfaceModePreference(btn.dataset.studioIfmode);
    applyInterfaceModeToDocument(next);
    syncStudioInterfaceModeUI(next);
    try {
      window.dispatchEvent(new CustomEvent('made3d:interfacemodechange', { detail: { mode: next } }));
    } catch (_) {
      /* ignore */
    }
    setStatus(`Modo de interfaz: ${getInterfaceModeLabel(next)}`);
  });
}

bindModeEnterAnimations();
if (typeof requestAnimationFrame === 'function') {
  requestAnimationFrame(() => replayModeEnterAnimation());
}

setAnimationHooks({
  syncTransformInputs,
  updateViewfinderOverlay,
  syncCameraHelperSelection,
  flushCameraControlSession: flushPendingCameraControlSession,
  syncAnimatedUI: (updatedObjects) => {
    syncAnimatedInspectorValues(updatedObjects);
    syncAnimatedSettingsLights();
    if (dom.menuOutliner && !dom.menuOutliner.hidden) {
      renderObjectList();
    }
  },
});

history.setHooks({
  selectObject,
  syncTransformInputs,
  syncCameraHelperSelection,
  syncSelectedUI,
  syncSculptUI,
  setPaintMode,
  syncPaintUI,
  onUvEditRestored: (cmd) => {
    if (cmd?.mesh) {
      updatePaintUvPreview(cmd.mesh, { force: true });
      renderPaintManagerList();
    }
  },
  onPaintRestored: (mesh) => {
    if (mesh) {
      updatePaintUvPreview(mesh, { force: true });
    }
    renderPaintManagerList();
  },
  renderPaintManagerList,
  syncEditUI,
  setEditMode,
  setRigMode,
  syncRigUI,
  syncShaderUI: syncShaderUIOnSelection,
  ensureRigWeightPaintRestored,
  renderObjectList,
  invalidateRigHelpers: () =>
    SkeletonHelper.invalidateScene(viewport.scene, {
      gizmo: viewport.gizmo,
      picker: viewport.picker,
      mixer: sceneStore.mixer,
    }),
  exitCameraView,
  stopCameraVideo,
  flushAutoKeyframeSessions,
  flushCameraControlSession: flushPendingCameraControlSession,
  syncAnimationUI,
  restoreAnimClip: restoreClipState,
  captureAnimState: captureAnimStateSnapshot,
  restoreAnimState: restoreAnimStateSnapshot,
});

export const scheduler = new SystemScheduler({ clock, debug });
viewport.scheduler = scheduler;

scheduler.register('lightOrbit', (_dt, ctx) => {
  if (lighting.orbitLight && lighting.dirLight) {
    lighting.dirLight.position.set(
      Math.cos(ctx.elapsed * 0.65) * 9,
      9.5,
      Math.sin(ctx.elapsed * 0.65) * 9
    );
  }
});

scheduler.register('spinObjects', (dt) => {
  const sculptingMesh =
    sculpt.active && sculpt.sculptor.isStroking ? sculpt.sculptor.activeMesh : null;
  const paintingMesh =
    paint.active && paint.painter.isStroking ? paint.painter.activeMesh : null;
  const editingMesh =
    edit.active && edit.editor.drag ? edit.editor.mesh : null;
  const uvEditingMesh =
    uvEditor.active ? uvEditor.mesh : null;
  for (const obj of sceneStore.spinObjects) {
    const dragging = viewport.gizmo?.drag && viewport.gizmo.objects.includes(obj);
    const beingSculpted =
      Boolean(sculptingMesh) && (obj === sculptingMesh || isDescendantOrSelf(sculptingMesh, obj));
    const beingPainted =
      Boolean(paintingMesh) && (obj === paintingMesh || isDescendantOrSelf(paintingMesh, obj));
    const beingEdited =
      Boolean(editingMesh) && (obj === editingMesh || isDescendantOrSelf(editingMesh, obj));
    const beingUvEdited =
      Boolean(uvEditingMesh) && (obj === uvEditingMesh || isDescendantOrSelf(uvEditingMesh, obj));
    if (!dragging && !beingSculpted && !beingPainted && !beingEdited && !beingUvEdited) {
      obj.rotation.y += dt * 0.85;
      if (obj === sceneStore.selected) syncTransformInputs();
    }
  }
});

scheduler.register('animationMixer', (dt, ctx) => {
  if (ctx.skipAnimationMixer) return;
  const recDrivesTimeline =
    Boolean(recorder.instance && recorder.instance.recording && !recorder.stopping && recorder.mode === 'realtime') &&
    (recorder.autoAnimStop || getMaxSceneAnimationDuration() > 0);
  if (recDrivesTimeline) return;

  if (timeline.playing) {
    stepAnimationTimeline(dt);
  }
  if (sceneStore.mixer && sceneStore.animPlaying) {
    sceneStore.mixer.update(dt);
  }
});

scheduler.register('cameraViewfinder', (_dt, ctx) => {
  let activeViewportCam = viewport.camera;
  if (cameraView.activeSceneCam) {
    const cam = cameraView.activeSceneCam;
    if (!cameraView.camViewLocked && viewport.controls.update()) {
      if (sceneStore.selected === cam) syncTransformInputs();
    }
    updateCameraViewControlSession();
    const vf = updateViewfinderOverlay();
    if (vf && cameraView.viewCam) {
      cameraView.viewCam.syncFromViewfinder(cam, vf.vpW, vf.vpH, vf.frameH);
      if (viewport.gizmo) viewport.gizmo.camera = cameraView.viewCam;
      activeViewportCam = cameraView.viewCam;
    } else {
      activeViewportCam = cam;
    }
  } else if (viewport.controls) {
    viewport.controls.update();
  }
  syncDetailMapsCameraState(activeViewportCam);
  ctx.activeViewportCam = activeViewportCam;
});

let _lastParticleScanAt = -Infinity;
let _lastParticleUserCount = -1;
let _sceneTopologyDirty = true;
const _particleEmitters = [];

function refreshParticleEmitters(root) {
  _particleEmitters.length = 0;
  if (!root) return;
  root.traverse((n) => {
    if (n?.isParticleEmitter) _particleEmitters.push(n);
  });
}

scheduler.register('particles', (dt, ctx) => {
  ctx.hasActiveParticles = false;
  if (!viewport.scene) return;
  const now = performance.now();
  const objCount = sceneStore.userObjects.length;
  const needScan =
    _sceneTopologyDirty ||
    objCount !== _lastParticleUserCount ||
    (!_wasInteracting && now - _lastParticleScanAt >= 2500);
  if (needScan) {
    refreshParticleEmitters(viewport.scene);
    _lastParticleScanAt = now;
    _lastParticleUserCount = objCount;
  }
  if (_particleEmitters.length === 0) return;
  const billboardCam =
    recorder.instance && recorder.instance.recording && !recorder.stopping && recorder.camera
      ? recorder.camera
      : (ctx.activeViewportCam || viewport.camera);
  for (let i = 0; i < _particleEmitters.length; i++) {
    const n = _particleEmitters[i];
    if (!n) continue;
    n.step(dt, billboardCam);
    if (n.visible !== false && ((n.enabled && n.rate > 0) || (n._particles && n._particles.length > 0))) {
      ctx.hasActiveParticles = true;
    }
  }
});

scheduler.register('videoRecorder', (dt, ctx) => {
  if (ctx.skipVideoRecorder) return;
  if (recorder.instance && recorder.instance.recording && !recorder.stopping) {
    if (recorder.mode === 'realtime' && (recorder.autoAnimStop || getMaxSceneAnimationDuration() > 0)) {
      stepCameraTimelinePlayback(dt);
    }
    recorder.instance.includeGrid = Boolean(getCameraMeta(recorder.camera).includeGrid);
    ctx.didCaptureFrame = recorder.instance.captureFrame(false, {
      viewportCamera: ctx.activeViewportCam,
      deferViewportRender: true,
    });
    ctx.alreadyRenderedViewport = ctx.didCaptureFrame && recorder.instance.didRenderViewport;
    recorder.recordElapsed += dt;
    updateVideoRecordingUI();
    const hitManualDuration = recorder.duration > 0 && recorder.instance.elapsed >= recorder.duration;
    const hitAutoAnimEnd =
      recorder.autoAnimStop &&
      recorder.targetAnimDuration > 0 &&
      recorder.recordElapsed >= recorder.targetAnimDuration;
    if (hitManualDuration || hitAutoAnimEnd) {
      stopCameraVideo();
    }
  }
});

let _lastShadowSceneSig = '';

const _lastCamState = new Float64Array(32);
let _camMovedAt = -Infinity;

// Verdadero mientras la cámara se mueve (y 180 ms después).
function isCameraMoving(cam) {
  const v = cam.matrixWorld.elements;
  const p = cam.projectionMatrix.elements;
  let moved = false;
  for (let i = 0; i < 16; i++) {
    if (Math.abs(_lastCamState[i] - v[i]) > 1e-5 || Math.abs(_lastCamState[16 + i] - p[i]) > 1e-5) moved = true;
    _lastCamState[i] = v[i];
    _lastCamState[16 + i] = p[i];
  }
  const now = performance.now();
  if (moved) _camMovedAt = now;
  return now - _camMovedAt < 180;
}

function getShadowSceneSignature() {
  const dir = lighting.dirLight;
  const r = viewport.renderer;
  const shading = viewport.shadingMode || 'rendered';
  if (shading !== 'rendered') return '';
  if (
    lighting.orbitLight ||
    timeline.playing ||
    sceneStore.animPlaying ||
    sceneStore.spinObjects.size > 0 ||
    viewport.gizmo?.dragging ||
    (paint.active && paint.painter?.isStroking) ||
    (sculpt.active && sculpt.sculptor?.isStroking) ||
    (edit.active && edit.editor?.isTransforming) ||
    (rig.active && rig.isDraggingBone)
  ) {
    return '';
  }

  let hash = 2166136261;
  const mix = (v) => {
    const n = Math.round((Number(v) || 0) * 1000) | 0;
    hash = Math.imul(hash ^ n, 16777619) >>> 0;
  };

  mix(r?.shadowScale || 1);
  mix(r?.detailMapsEnabled === false ? 0 : 1);
  mix(r?.shadowsEnabled === false ? 0 : 1);
  if (dir) {
    mix(dir.visible ? 1 : 0);
    mix(dir.castShadow ? 1 : 0);
    mix(dir.intensity);
    const de = dir.matrixWorld?.elements;
    if (de) {
      mix(de[12]); mix(de[13]); mix(de[14]);
      mix(de[8]); mix(de[9]); mix(de[10]);
    }
  }

  const objs = sceneStore.userObjects;
  mix(objs.length);
  for (let i = 0; i < objs.length; i++) {
    const obj = objs[i];
    if (!obj) continue;
    mix(obj.visible ? 1 : 0);
    mix(obj.castShadow ? 1 : 0);
    const mw = obj.matrixWorld?.elements;
    if (mw) {
      mix(mw[0]); mix(mw[1]); mix(mw[2]);
      mix(mw[4]); mix(mw[5]); mix(mw[6]);
      mix(mw[8]); mix(mw[9]); mix(mw[10]);
      mix(mw[12]); mix(mw[13]); mix(mw[14]);
    }
    if (obj.isLight) {
      mix(obj.intensity);
      mix(obj.range || 0);
    } else if (obj.geometry?.version !== undefined) {
      mix(obj.geometry.version);
    }
  }
  return `${hash}:${objs.length}`;
}

let _wasInteracting = false;
let _lastMainRenderAt = -Infinity;
const IDLE_HEARTBEAT_MS = 480;

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  const wakeViewport = () => markViewportDirty(4);
  const wakeMutate = () => {
    _sceneTopologyDirty = true;
    markViewportDirty(4);
  };
  const wakeMove = (e) => {
    if ((e && e.buttons) || sculpt.active || paint.active || edit.active || rig.active || viewport.gizmo?.drag) {
      markViewportDirty(3);
    }
  };
  window.addEventListener('pointerdown', wakeViewport, { passive: true, capture: true });
  window.addEventListener('pointerup', wakeMutate, { passive: true, capture: true });
  window.addEventListener('pointercancel', wakeViewport, { passive: true, capture: true });
  window.addEventListener('pointermove', wakeMove, { passive: true, capture: true });
  window.addEventListener('wheel', wakeViewport, { passive: true, capture: true });
  window.addEventListener('keydown', wakeMutate, { passive: true, capture: true });
  window.addEventListener('keyup', wakeViewport, { passive: true, capture: true });
  document.addEventListener('input', wakeViewport, { passive: true, capture: true });
  document.addEventListener('change', wakeMutate, { passive: true, capture: true });
  window.addEventListener('drop', wakeMutate, { passive: true, capture: true });
}

scheduler.register('physics', (dt, ctx) => {
  ctx.hasActivePhysics = false;
  if (!viewport.scene || !physicsSystem.running) return;
  const gDrag = viewport.gizmo?.drag || null;
  const draggingNodes = gDrag && Array.isArray(gDrag.objects) ? new Set(gDrag.objects) : null;
  if (physicsSystem.step(viewport.scene, dt, { draggingNodes })) {
    ctx.hasActivePhysics = true;
    if (sceneStore.selected && !draggingNodes?.has(sceneStore.selected)) {
      const hasPhys = Array.isArray(sceneStore.selected.userData?.physics) &&
        sceneStore.selected.userData.physics.some((p) => p?.enabled !== false && p.type === 'rigidbody');
      if (hasPhys) syncTransformInputs();
    }
  }
});

let _cachedHasConstraints = false;
let _cachedHasObjModifiers = false;
let _lastTopologyScanAt = -Infinity;
let _lastTopologyUserCount = -1;

function scanConstraintsAndModifiers(root) {
  let hasC = false;
  let hasM = false;
  if (!root || typeof root.traverse !== 'function') return { hasC, hasM };
  root.traverse((obj) => {
    if (hasC && hasM) return;
    if (!hasC) {
      const cs = obj?.userData?.constraints;
      if (Array.isArray(cs) && cs.length > 0) hasC = true;
    }
    if (!hasM && obj?.isMesh && obj._subsurf?.baseMesh && Array.isArray(obj._modifiers) && obj._modifiers.length > 0) {
      hasM = true;
    }
  });
  return { hasC, hasM };
}

scheduler.register('constraints', () => {
  if (!viewport.scene) return;
  const gDrag = viewport.gizmo?.drag || null;
  const now = performance.now();
  const objCount = sceneStore.userObjects.length;
  const needScan =
    _sceneTopologyDirty ||
    objCount !== _lastTopologyUserCount ||
    (!_wasInteracting && now - _lastTopologyScanAt >= 3000);
  if (needScan) {
    const res = scanConstraintsAndModifiers(viewport.scene);
    _cachedHasConstraints = res.hasC;
    _cachedHasObjModifiers = res.hasM;
    _lastTopologyScanAt = now;
    _lastTopologyUserCount = objCount;
    _sceneTopologyDirty = false;
  }
  const activeInteraction = Boolean(gDrag || timeline.playing || sceneStore.animPlaying || sceneStore.spinObjects.size > 0 || rig.active);
  if (_cachedHasConstraints || activeInteraction) {
    const gizmoDragAxis =
      gDrag && gDrag.type === 'translate' && gDrag.A
        ? [gDrag.A.x, gDrag.A.y, gDrag.A.z]
        : null;
    if (_cachedHasConstraints) {
      evaluateSceneConstraints(viewport.scene, {
        selected: sceneStore.selected,
        selectedList: sceneStore.selectedList,
        gizmoDragging: Boolean(gDrag),
        gizmoDragAxis,
        ignoreRigId: getConstraintPreviewDraft()?.rigId || null,
      });
    }
  }
  if (_cachedHasObjModifiers && syncObjectDependentModifiers(viewport.scene, { isEditMode: Boolean(edit.active) }) > 0) {
    markViewportDirty(2);
  }
});

let _lastWaterAnimAt = 0;
let _lastWaterScanAt = -Infinity;
let _lastWaterUserCount = -1;
let _lastShadowUserCount = -1;
let _cachedHasWater = false;
const _liveEditsBuf = [];
const _prevLiveEdits = [];

function sceneHasAnimatedWater(root) {
  if (!root || root.visible === false) return false;
  if (root.isMesh && root.material) {
    const m = root.material;
    if (m.visible !== false && (m.isMirrorMaterial || m.type === 'mirror') && Number(m.distortion) > 0.001) {
      return true;
    }
  }
  const ch = root.children;
  if (ch) {
    for (let i = 0; i < ch.length; i++) {
      if (sceneHasAnimatedWater(ch[i])) return true;
    }
  }
  return false;
}

scheduler.register('render', (_dt, ctx) => {
  if (ctx.skipRender) return;
  if (!ctx.alreadyRenderedViewport && viewport.renderer && viewport.scene && ctx.activeViewportCam) {
    const camMoving = isCameraMoving(ctx.activeViewportCam);
    const gizmoInteracting = Boolean(viewport.gizmo?.dragging && !edit.active);
    const isInteracting = Boolean(camMoving || gizmoInteracting);
    const settledNow = _wasInteracting && !isInteracting;
    _wasInteracting = isInteracting;

    const isInteractiveStroke = Boolean(
      (rig.active && (rig.rigger.isPainting || rig.rigger.weightPaint)) ||
      (sculpt.active && sculpt.sculptor?.isStroking) ||
      (paint.active && paint.painter?.isStroking)
    );
    const now = performance.now();
    const tier = viewport.renderer?.deviceTier || 'medium';
    const isUltraLow = tier === 'ultra-low';
    const waterIntervalMs = isUltraLow ? 66 : 33;
    const objCount = sceneStore.userObjects.length;
    if (
      (!isInteracting && (objCount !== _lastWaterUserCount || now - _lastWaterScanAt >= 5000)) ||
      (isInteracting && _lastWaterScanAt < 0)
    ) {
      _cachedHasWater = sceneHasAnimatedWater(viewport.scene);
      _lastWaterScanAt = now;
      _lastWaterUserCount = objCount;
    }
    const waterTick =
      !isInteractiveStroke &&
      _cachedHasWater &&
      now - _lastWaterAnimAt >= waterIntervalMs;
    const needsTemporal = Boolean(
      !isInteracting &&
      !isInteractiveStroke &&
      viewport.renderer?.needsTemporalFrames?.()
    );
    const smartBake = viewport.smartBake;
    const isHeavyGov = Boolean(viewport.renderer?.governor?.heavyScene);
    if (smartBake && smartBake.enabled && viewport.scene && !isHeavyGov) {
      let liveLen = 0;
      const buf = _liveEditsBuf;
      if ((edit.active || sculpt.active || paint.active || rig.active || gizmoInteracting) && sceneStore.selected) {
        buf[liveLen++] = sceneStore.selected;
      }
      if (gizmoInteracting && Array.isArray(sceneStore.selectedList) && sceneStore.selectedList.length > 0) {
        for (let i = 0; i < sceneStore.selectedList.length; i++) buf[liveLen++] = sceneStore.selectedList[i];
      }
      buf.length = liveLen;
      let changed = liveLen !== _prevLiveEdits.length;
      if (!changed) {
        for (let i = 0; i < liveLen; i++) {
          if (buf[i] !== _prevLiveEdits[i]) { changed = true; break; }
        }
      }
      if (changed) {
        _prevLiveEdits.length = liveLen;
        for (let i = 0; i < liveLen; i++) _prevLiveEdits[i] = buf[i];
        smartBake.setEditingObjects(buf);
      }
      if (!isInteracting && !isInteractiveStroke && ((viewport._dirtyFrames && viewport._dirtyFrames > 0) || now - (smartBake._lastSyncAt || 0) >= 1500)) {
        smartBake._lastSyncAt = now;
        const syncRes = smartBake.syncScene(viewport.scene);
        if (syncRes.shadowDirty) viewport.renderer?.invalidateShadowCache?.();
      }
    }
    const hasPendingBake = Boolean(smartBake && smartBake.enabled && !isHeavyGov && !isInteracting && !isInteractiveStroke && smartBake._queue?.length > 0);
    const hasLiveMotion = Boolean(
      camMoving ||
      settledNow ||
      needsTemporal ||
      hasPendingBake ||
      ctx.didCaptureFrame ||
      lighting.orbitLight ||
      timeline.playing ||
      sceneStore.animPlaying ||
      sceneStore.spinObjects.size > 0 ||
      ctx.hasActiveParticles ||
      ctx.hasActivePhysics ||
      viewport.gizmo?.drag ||
      viewport.gizmo?.dragging ||
      (edit.active && (edit.editor?.drag || edit.editor?.isTransforming)) ||
      (rig.active && rig.isDraggingBone) ||
      isInteractiveStroke ||
      waterTick ||
      (viewport._dirtyFrames && viewport._dirtyFrames > 0)
    );

    const idleIntervalMs = isUltraLow ? 1200 : (viewport.renderer?.isMobile ? 800 : IDLE_HEARTBEAT_MS);
    if (!hasLiveMotion && now - _lastMainRenderAt < idleIntervalMs) {
      ctx.idleSkipped = true;
      return;
    }
    if (waterTick) _lastWaterAnimAt = now;
    if (hasPendingBake) {
      const budgetMs = isUltraLow ? 2.5 : 4.0;
      const didBake = smartBake.stepQueue(viewport.scene, budgetMs);
      if (didBake > 0 && dom.smartBakeStatus) {
        const s = smartBake.getStats();
        const parts = [`Horneados: ${s.bakedCount}`, `Edición: ${s.liveEditingCount}`];
        if (s.pendingCount > 0) parts.push(`Pend.: ${s.pendingCount}`);
        dom.smartBakeStatus.textContent = parts.join(' · ');
      }
    }
    ctx.idleSkipped = false;
    if (viewport._dirtyFrames > 0) viewport._dirtyFrames--;
    _lastMainRenderAt = now;

    const reuseDuringPaint =
      paint.active &&
      paint.painter.isStroking &&
      !lighting.orbitLight &&
      !timeline.playing &&
      !sceneStore.animPlaying &&
      sceneStore.spinObjects.size === 0;
    const pureCameraOrbit =
      camMoving &&
      !gizmoInteracting &&
      !lighting.orbitLight &&
      !timeline.playing &&
      !sceneStore.animPlaying &&
      sceneStore.spinObjects.size === 0 &&
      !ctx.hasActivePhysics &&
      !isInteractiveStroke &&
      objCount === _lastShadowUserCount &&
      Boolean(_lastShadowSceneSig);
    const shadowSig = pureCameraOrbit ? _lastShadowSceneSig : getShadowSceneSignature();
    const canReuseShadow = pureCameraOrbit || Boolean(shadowSig && shadowSig === _lastShadowSceneSig);
    _lastShadowSceneSig = shadowSig;
    _lastShadowUserCount = objCount;
    viewport.renderer.render(viewport.scene, ctx.activeViewportCam, {
      shadingMode: viewport.shadingMode || 'rendered',
      reuseShadowMap: Boolean(ctx.didCaptureFrame || reuseDuringPaint || canReuseShadow),
      skipAdapt: isInteractiveStroke,
      skipTemporal: isInteractiveStroke,
      interacting: isInteracting,
      skipQemLod: Boolean(edit.active || sculpt.active || paint.active || rig.active),
    });
  }
});

scheduler.register('editOverlay', (_dt, ctx) => {
  if (ctx.idleSkipped) return;
  renderEditOverlay(ctx.activeViewportCam);
});

scheduler.register('sculptOverlay', (_dt, ctx) => {
  if (ctx.idleSkipped) return;
  renderSculptOverlay(ctx.activeViewportCam);
});

scheduler.register('paintOverlay', (_dt, ctx) => {
  if (ctx.idleSkipped) return;
  renderPaintOverlay(ctx.activeViewportCam);
});

scheduler.register('rigOverlay', (_dt, ctx) => {
  if (ctx.idleSkipped) return;
  renderRigOverlay(ctx.activeViewportCam);
});

scheduler.register('annotateOverlay', (_dt, ctx) => {
  if (ctx.idleSkipped) return;
  renderAnnotateOverlay(ctx.activeViewportCam);
});

scheduler.register('viewportViewGizmo', (dt, ctx) => {
  renderViewportViewGizmo(ctx.activeViewportCam || viewport.camera, dt);
});

const _preload = isPreloadMode();
if (!_preload) {
  initZoomGuard();
  initPWA();
  initNativeLandscapeGuard();
}
const _layoutEditorMode = !_preload ? getLayoutEditorMode() : '';
if (_layoutEditorMode) {
  viewport.isLayoutEditor = true;
}

const HORIZ_LEFT_DOCK_MIGRATION_KEY = 'made3d_horiz_left_dock_v1';
function migrateLegacyHorizontalDockConfig() {
  if (typeof localStorage === 'undefined') return;
  try {
    if (localStorage.getItem(HORIZ_LEFT_DOCK_MIGRATION_KEY) === '1') return;

    const layoutKey = `${LAYOUT_CONFIG_STORAGE_PREFIX}horizontal`;
    const rawLayout = localStorage.getItem(layoutKey);
    if (rawLayout) {
      const parsed = JSON.parse(rawLayout);
      if (parsed && typeof parsed === 'object' && parsed.gizmoDockPosition === 'bottom-center') {
        parsed.gizmoDockPosition = 'left';
        localStorage.setItem(layoutKey, JSON.stringify(parsed));
      }
    }

    const profilesKey = `${LAYOUT_PROFILES_STORAGE_PREFIX}horizontal`;
    const rawProfiles = localStorage.getItem(profilesKey);
    if (rawProfiles) {
      const parsedProf = JSON.parse(rawProfiles);
      if (parsedProf && Array.isArray(parsedProf.profiles)) {
        let changed = false;
        for (const prof of parsedProf.profiles) {
          if (
            prof?.config &&
            prof.config.gizmoDockPosition === 'bottom-center' &&
            (prof.isDefault || prof.id === 'default-horizontal' || prof.id === parsedProf.activeProfileId)
          ) {
            prof.config.gizmoDockPosition = 'left';
            changed = true;
          }
        }
        if (changed) {
          localStorage.setItem(profilesKey, JSON.stringify(parsedProf));
        }
      }
    }

    localStorage.setItem(HORIZ_LEFT_DOCK_MIGRATION_KEY, '1');
  } catch (_) {
    /* ignore storage migration errors */
  }
}

let lastAppliedStudioLayoutMode = '';
let lastHorizontalOrientation = null;
const syncSavedStudioLayout = () => {
  lastHorizontalOrientation = syncStudioOrientationClass();
  if (_preload || _layoutEditorMode) return;
  migrateLegacyHorizontalDockConfig();
  const nextMode = getEffectiveStudioLayoutMode();
  lastAppliedStudioLayoutMode = nextMode;
  applyLayoutConfigToDom(readLayoutConfig(nextMode), document, {
    isLayoutEditor: false,
  });
  syncStudioLayoutMetrics();
  queueMicrotask(() => syncStudioLayoutMetrics());
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => syncStudioLayoutMetrics({ scheduleRedraw: true }));
  }
};

const handleCornerPromptChange = () => {
  syncSavedStudioLayout();
  scheduleSettledResize();
};

const activateTutorialSection = (sectionId) => {
  closeAllPopovers();
  if (uvEditor.active) exitUvEditor({ commit: false, silent: true });
  if (sectionId === 'studio') {
    if (edit.active) setEditMode(false);
    if (sculpt.active) setSculptMode(false);
    if (paint.active) setPaintMode(false);
    if (rig.active) setRigMode(false);
    syncAppModeUI('pose');
    return true;
  }
  if (sectionId === 'animacion') {
    if (edit.active) setEditMode(false);
    if (sculpt.active) setSculptMode(false);
    if (paint.active) setPaintMode(false);
    if (rig.active) setRigMode(false);
    syncAppModeUI('pose');
    setTimelineCollapsed(false);
    return true;
  }
  if (sectionId === 'modelar') {
    setSculptMode(true);
    return Boolean(sculpt.active);
  }
  if (sectionId === 'edicion') {
    setEditMode(true);
    return Boolean(edit.active);
  }
  if (sectionId === 'pintar') {
    setPaintMode(true);
    return Boolean(paint.active);
  }
  if (sectionId === 'shaders') {
    if (edit.active) setEditMode(false);
    if (sculpt.active) setSculptMode(false);
    if (paint.active) setPaintMode(false);
    if (rig.active) setRigMode(false);
    syncAppModeUI('shaders');
    return true;
  }
  if (sectionId === 'esqueleto') {
    setRigMode(true);
    return Boolean(
      rig.active ||
        isIkSetupActive() ||
        (dom.rigModeChoiceModal && !dom.rigModeChoiceModal.hidden)
    );
  }
  return true;
};

const studioTutorials =
  !_preload && !_layoutEditorMode
    ? initStudioTutorials({
        triggerBtn: dom.btnNavTutorial,
        activateSection: activateTutorialSection,
        getActiveMode: () => viewport.appMode || 'pose',
      })
    : null;

const syncStudioInitialPrompts = () => {
  if (_preload || _layoutEditorMode) return;
  const ifModeModal = ensureInitialInterfaceModePrompt({
    onSelect: () => syncStudioInitialPrompts(),
  });
  if (ifModeModal) return;
  const cornersModal = ensureScreenCornersPrompt({
    onChange: handleCornerPromptChange,
    onSelect: () => syncStudioInitialPrompts(),
  });
  if (cornersModal) return;
  const storageModal = ensureInitialStoragePrompt({
    onSelect: (res) => {
      if (res?.mode === 'folder') {
        const folderLabel = res.folderName ? `"${res.folderName}"` : 'del dispositivo';
        setStatus(`Carpeta ${folderLabel} conectada (proyectos/, controles/, exportaciones/, Mis cosas/).`);
        void renderMyThingsList();
      } else {
        setStatus('Guardado en el navegador activado.');
      }
      studioTutorials?.maybeShowWelcome();
    },
  });
  if (storageModal) return;
  studioTutorials?.maybeShowWelcome();
};

const syncStudioPreferencesFromStorage = () => {
  const prefs = readStudioPreferences();
  if (viewport.gizmo) {
    if ((viewport.gizmoStyle || 'made3d') !== prefs.gizmoStyle) {
      buildGizmo(prefs.gizmoStyle);
    }
    if (viewport.gizmo.space !== prefs.gizmoSpace) {
      viewport.gizmo.setSpace(prefs.gizmoSpace);
    }
    viewport.snapOn = Boolean(prefs.snapOn);
    viewport.gizmo.setSnap(viewport.snapOn);
  } else {
    viewport.snapOn = Boolean(prefs.snapOn);
    viewport.gizmoStyle = prefs.gizmoStyle;
  }
  edit.editor?.setSpace?.(prefs.gizmoSpace);
  edit.editor?.setSnap?.(Boolean(prefs.snapOn));
  if (viewport.renderer && viewport.renderer.quality !== prefs.renderQuality) {
    viewport.renderer.setQuality(prefs.renderQuality);
    applyDeviceTierDefaults(viewport.renderer, prefs.renderQuality);
    syncShadowResolutionUI();
  }
  if (viewport.renderer && viewport.renderer.pixelateOnRotate !== Boolean(prefs.pixelateOnRotate)) {
    viewport.renderer.setPixelateOnRotate?.(prefs.pixelateOnRotate);
    markViewportDirty(3);
  }
  applyStudioPreferencesToUI(prefs);
  syncCameraRenderPreferencesUI(prefs);
};

const readStudioViewportSig = () => {
  const s = document.documentElement?.style;
  if (!s || typeof s.getPropertyValue !== 'function') return '';
  return [
    s.getPropertyValue('--app-vw'),
    s.getPropertyValue('--app-vh'),
    s.getPropertyValue('--safe-env-top'),
    s.getPropertyValue('--safe-env-right'),
    s.getPropertyValue('--safe-env-bottom'),
    s.getPropertyValue('--safe-env-left'),
  ].join('|');
};

let lastStudioViewportSig = readStudioViewportSig();
let lastStudioReturnSyncAt = 0;
const resyncStudioOnReturn = (ev) => {
  if (typeof window !== 'undefined' && window.__MADE3D_SHELL_HOST__) return;
  const now = Date.now();
  const isRecoverEvent = ev?.type === 'made3d:recover-viewport-layout';
  const isImmediateTrigger =
    ev?.persisted ||
    isRecoverEvent ||
    ev?.type === 'fullscreenchange' ||
    ev?.type === 'resize' ||
    ev?.type === 'orientationchange' ||
    ev?.type === 'storage' ||
    (typeof window !== 'undefined' && window.visualViewport && ev?.target === window.visualViewport);
  if (!isImmediateTrigger && now - lastStudioReturnSyncAt < 180) return;
  lastStudioReturnSyncAt = now;

  if (isRecoverEvent && ev?.detail?.restoreFullscreen) {
    void recoverFullscreenAfterDownload();
  }

  const orientRes = verifyOrientationBeforeSwitch();
  syncSafeAreaInsets();
  applyThemeToDocument();
  applyLanguageToDocument();
  if (ev?.type === 'storage' && (!ev.key || ev.key === STUDIO_PREFERENCES_STORAGE_KEY)) {
    syncStudioPreferencesFromStorage();
  }
  if (!isFileImportOrPickerActive()) {
    syncStudioInitialPrompts();
  }
  const nextStudioViewportSig = readStudioViewportSig();
  const viewportSigChanged = nextStudioViewportSig !== lastStudioViewportSig;
  lastStudioViewportSig = nextStudioViewportSig;

  const isBarPeek = Boolean(document.documentElement?.classList?.contains('is-bar-peek'));
  const nextHorizontal = syncStudioOrientationClass();
  const skipBarPeekRelayout = Boolean(
    isBarPeek &&
      !viewportSigChanged &&
      ev?.type !== 'orientationchange' &&
      ev?.type !== 'made3d:orientationchange' &&
      ev?.type !== 'storage' &&
      nextHorizontal === lastHorizontalOrientation &&
      getEffectiveStudioLayoutMode() === lastAppliedStudioLayoutMode
  );
  const shouldUpdateLayout =
    !skipBarPeekRelayout &&
    (Boolean(orientRes?.viewportChanged && (!isBarPeek || viewportSigChanged)) ||
      viewportSigChanged ||
      nextHorizontal !== lastHorizontalOrientation ||
      getEffectiveStudioLayoutMode() !== lastAppliedStudioLayoutMode ||
      isRecoverEvent ||
      ev?.type === 'made3d:orientationchange' ||
      ev?.type === 'fullscreenchange' ||
      ev?.type === 'resize' ||
      ev?.type === 'focus' ||
      ev?.type === 'visibilitychange' ||
      ev?.type === 'pageshow' ||
      ev?.type === 'orientationchange' ||
      ev?.type === 'storage' ||
      (typeof window !== 'undefined' && window.visualViewport && ev?.target === window.visualViewport));
  if (shouldUpdateLayout) {
    syncSavedStudioLayout();
    syncRightDockState({ resize: true });
    syncStudioLayoutMetrics({ scheduleRedraw: true });
    placeViewportShadingBar();
    scheduleSettledResize();
  }
  if (ev && ev.persisted) {
    finishPageBoot({ immediate: true });
  }
};

verifyOrientationBeforeSwitch();
if (!_preload) {
  bindSafeAreaSync(handleCornerPromptChange);
  window.addEventListener('resize', resyncStudioOnReturn);
  window.addEventListener('orientationchange', resyncStudioOnReturn);
  window.addEventListener('made3d:orientationchange', resyncStudioOnReturn);
  window.visualViewport?.addEventListener?.('resize', resyncStudioOnReturn);
  window.addEventListener('pageshow', resyncStudioOnReturn);
  window.addEventListener('focus', resyncStudioOnReturn);
  window.addEventListener('made3d:recover-viewport-layout', resyncStudioOnReturn);
  document.addEventListener('fullscreenchange', resyncStudioOnReturn);
  document.addEventListener('visibilitychange', (e) => {
    if (document.visibilityState === 'visible') {
      resyncStudioOnReturn(e);
    }
  });
  window.addEventListener('storage', (e) => {
    if (
      !e ||
      !e.key ||
      e.key.startsWith(LAYOUT_CONFIG_STORAGE_PREFIX) ||
      e.key.startsWith(LAYOUT_PROFILES_STORAGE_PREFIX) ||
      e.key === SAFE_AREA_STORAGE_KEY ||
      e.key === SCREEN_CORNERS_STORAGE_KEY ||
      e.key === STUDIO_PREFERENCES_STORAGE_KEY
    ) {
      resyncStudioOnReturn(e);
    }
  });
  if (typeof MutationObserver === 'function' && document.documentElement) {
    let prevClassSig = '';
    const readSig = () => {
      const cl = document.documentElement.classList;
      return `${cl.contains('is-mobile-phone')}|${cl.contains('is-rounded-corners')}|${cl.contains('is-square-corners')}`;
    };
    prevClassSig = readSig();
    const docObs = new MutationObserver(() => {
      const nextSig = readSig();
      if (nextSig === prevClassSig) return;
      prevClassSig = nextSig;
      syncSavedStudioLayout();
      scheduleSettledResize();
    });
    docObs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  }
}

if (!_preload) {
  registerShellDeactivateHandler(() => {
    try {
      window.__made3dShellDisposing = true;
    } catch (_) {}
    try {
      scheduler.stop();
    } catch (_) {}
    try {
      stopCameraVideo();
    } catch (_) {}
    try {
      viewport.renderer?.dispose?.();
    } catch (_) {}
  });
}

let engineReady = false;
try {
  engineReady = await initEngine();
} catch (engineErr) {
  console.error('[studio] Error inicializando motor gráfico:', engineErr);
  engineReady = false;
}

if (engineReady) {
  try {
    applyStudioPreferencesToUI(readStudioPreferences());
    if (!_preload && !_layoutEditorMode) {
      await ensureLazyPanel('animation').catch(() => false);
    }
    bindUI();
    bindAnimationUI();
    bindMyThingsUI();
    await initStudioProject({ preload: _preload });
  } catch (bootErr) {
    console.error('[studio] Error durante el arranque del estudio:', bootErr);
    if (!_preload) {
      try {
        setStatus(`Aviso al iniciar el estudio: ${bootErr?.message || bootErr}`, true);
      } catch (_) {}
    }
  }

  if (_preload) {
    if (viewport.renderer && viewport.scene && viewport.camera) {
      try {
        viewport.renderer.render(viewport.scene, viewport.camera);
      } catch (_) {}
    }
    notifyPreloadReady('studio');
    try {
      viewport.renderer?.dispose?.();
    } catch (_) {}
  } else {
    try {
      if (_layoutEditorMode) {
        await ensureAllModePanels().catch(() => []);
        initLayoutEditor();
      } else {
        syncSavedStudioLayout();
        initRightDock();
        syncAppModeUI(viewport.appMode || 'pose');
        initShadingBar();
        initAnnotateTool();
        initViewportViewGizmo();
        initSnapPopover();
        initModeSubbar();
        initMadeGuide();
        initDebugConsole();
      }
    } catch (layoutErr) {
      console.error('[studio] Error preparando interfaz del estudio:', layoutErr);
    }

    try {
      if (await settleFullscreenBeforeBoot()) {
        if (viewport.gizmo) viewport.gizmo._rect = null;
        resizeRenderer();
      }
    } catch (_) {}
    try {
      scheduler.start();
    } catch (_) {}
    try {
      syncStudioInitialPrompts();
    } catch (_) {}
    let studioBootDone = false;
    let studioBootTimer = 0;
    const completeStudioBoot = () => {
      if (studioBootDone) return;
      studioBootDone = true;
      if (studioBootTimer && typeof clearTimeout === 'function') {
        clearTimeout(studioBootTimer);
        studioBootTimer = 0;
      }
      finishPageBoot();
      prefetchModePanels();
    };
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(completeStudioBoot);
    }
    if (typeof setTimeout === 'function') {
      studioBootTimer = setTimeout(completeStudioBoot, 140);
      studioBootTimer?.unref?.();
    }
    if (typeof requestAnimationFrame !== 'function' && typeof setTimeout !== 'function') {
      completeStudioBoot();
    }
  }
} else if (_preload) {
  notifyPreloadReady('studio', { engineOk: false });
} else {
  try {
    await settleFullscreenBeforeBoot();
  } catch (_) {}
  try {
    syncStudioInitialPrompts();
  } catch (_) {}
  finishPageBoot();
}
