import { Vec3 } from '../made3d.module.js';
import { dom, setStatus } from './dom.js';
import { viewport, cameraView, uvEditor, shaderEditor } from './store.js';
import { exitCameraView } from './cameraView.js';
import { resizeRenderer, markViewportDirty } from './viewport.js';
import { isIkSetupActive } from './rig/ikSetup.js';
import { readCamera2dPreferences } from './ui/camera2dPreferences.js';
import { readLanguagePreference } from './ui/languagePreferences.js';

const SIDE_DEFS = Object.freeze({
  front: { id: 'front', es: 'Frontal', en: 'Front', theta: 0, phi: Math.PI / 2 },
  back: { id: 'back', es: 'Trasera', en: 'Back', theta: Math.PI, phi: Math.PI / 2 },
  right: { id: 'right', es: 'Derecha', en: 'Right', theta: Math.PI / 2, phi: Math.PI / 2 },
  left: { id: 'left', es: 'Izquierda', en: 'Left', theta: -Math.PI / 2, phi: Math.PI / 2 },
  top: { id: 'top', es: 'Superior', en: 'Top', theta: 0, phi: 0.01 },
  bottom: { id: 'bottom', es: 'Inferior', en: 'Bottom', theta: 0, phi: Math.PI - 0.01 },
});

const _tmpVec = new Vec3();

export const camera2dState = {
  active: false,
  side: null,
  snapshot: null,
};

viewport._clearCamera2dOnSceneCam = () => {
  if (camera2dState.active) {
    camera2dState.active = false;
    camera2dState.side = null;
    camera2dState.snapshot = null;
  }
  if (viewport.controls) viewport.controls.enableRotate = true;
};

function getSideLabel(side, lang = 'es') {
  if (!side) return '';
  return lang === 'en' ? side.en : side.es;
}

function snapAngleToQuarterTurn(angle) {
  if (!Number.isFinite(angle)) return 0;
  const step = Math.PI / 2;
  return Math.round(angle / step) * step;
}

export function detectNearest2dSide(camPos, targetPos, fallbackQuat = null, currentTheta = 0) {
  let dx = 0;
  let dy = 0;
  let dz = 1;

  if (camPos && targetPos) {
    dx = Number(camPos.x || 0) - Number(targetPos.x || 0);
    dy = Number(camPos.y || 0) - Number(targetPos.y || 0);
    dz = Number(camPos.z || 0) - Number(targetPos.z || 0);
  }

  const lenSq = dx * dx + dy * dy + dz * dz;
  if (lenSq < 1e-6 && fallbackQuat) {
    _tmpVec.set(0, 0, 1).applyQuaternion(fallbackQuat);
    dx = _tmpVec.x;
    dy = _tmpVec.y;
    dz = _tmpVec.z;
  }

  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  const az = Math.abs(dz);

  if (ay >= ax && ay >= az) {
    const base = dy >= 0 ? SIDE_DEFS.top : SIDE_DEFS.bottom;
    return {
      ...base,
      theta: snapAngleToQuarterTurn(currentTheta),
    };
  }
  if (ax >= az) {
    return { ...(dx >= 0 ? SIDE_DEFS.right : SIDE_DEFS.left) };
  }
  return { ...(dz >= 0 ? SIDE_DEFS.front : SIDE_DEFS.back) };
}

function getViewportAspect() {
  const el = dom.viewportWrap || viewport.renderer?.domElement;
  const w = Math.max(1, Number(el?.clientWidth || el?.width || 16));
  const h = Math.max(1, Number(el?.clientHeight || el?.height || 9));
  return w / h;
}

function applyOrthoHalfHeight(halfH) {
  const ortho = viewport.orthoCam;
  if (!ortho) return;
  const safeHalfH = Math.max(0.15, Math.min(500, Number(halfH) || 5.5));
  const aspect = getViewportAspect();
  viewport.orthoHalfH = safeHalfH;
  ortho.left = -safeHalfH * aspect;
  ortho.right = safeHalfH * aspect;
  ortho.top = safeHalfH;
  ortho.bottom = -safeHalfH;
  ortho.updateProjection?.();
}

function cancelActiveControlPointers(controls) {
  if (!controls) return;
  if (controls._ptrs && typeof controls._ptrs.keys === 'function') {
    for (const id of Array.from(controls._ptrs.keys())) {
      if (typeof controls.cancelPointer === 'function') {
        controls.cancelPointer(id);
      } else {
        controls._ptrs.delete(id);
      }
    }
  }
  controls._pinch = 0;
  controls._dTheta = 0;
  controls._dPhi = 0;
}

function syncCameraTypeUI(useOrtho) {
  if (dom.cameraType) dom.cameraType.value = useOrtho ? 'orthographic' : 'perspective';
  if (dom.fovRow) dom.fovRow.hidden = Boolean(useOrtho);
}

export function isCamera2dActive() {
  return Boolean(camera2dState.active);
}

export function clearCamera2dStateOnManualSwitch(useOrtho) {
  if (viewport.controls) {
    viewport.controls.enableRotate = true;
  }
  if (!useOrtho || camera2dState.active) {
    camera2dState.active = false;
    camera2dState.side = null;
    camera2dState.snapshot = null;
  }
}

export function enterCamera2dMode({ silent = false } = {}) {
  const ortho = viewport.orthoCam;
  const controls = viewport.controls;
  if (!ortho || !controls) return false;

  const lang = readLanguagePreference();
  const prevCam = cameraView.activeSceneCam || viewport.camera || viewport.perspCam || ortho;
  const prevPos = prevCam.position ? prevCam.position.clone() : new Vec3(0, 0, 8);
  const prevTarget = controls.target ? controls.target.clone() : new Vec3(0, 0, 0);
  const prevTheta = Number.isFinite(controls.theta) ? controls.theta : 0;
  const prevPhi = Number.isFinite(controls.phi) ? controls.phi : Math.PI / 2;
  const prevRadius = Math.max(0.2, Number.isFinite(controls.radius) ? controls.radius : prevPos.distanceTo(prevTarget) || 8);
  const wasOrtho = Boolean(viewport.camera && viewport.camera === ortho && !cameraView.activeSceneCam);
  const fov = Number(prevCam.fov ?? viewport.perspCam?.fov ?? 50);

  if (cameraView.activeSceneCam) {
    exitCameraView({ restoreSnapshot: false });
  }

  cancelActiveControlPointers(controls);

  camera2dState.snapshot = {
    position: prevPos,
    target: prevTarget,
    theta: prevTheta,
    phi: prevPhi,
    radius: prevRadius,
    wasOrtho,
    prevOrthoHalfH: viewport.orthoHalfH || 5.5,
  };

  const side = detectNearest2dSide(prevPos, prevTarget, prevCam.quaternion, prevTheta);
  camera2dState.side = side;
  camera2dState.active = true;

  if (!wasOrtho) {
    const halfH = Math.max(0.25, prevRadius * Math.tan((fov * Math.PI) / 360));
    applyOrthoHalfHeight(halfH);
  } else {
    const currentHalfH = Math.max(0.15, (ortho.top - ortho.bottom) * 0.5 || viewport.orthoHalfH || 5.5);
    applyOrthoHalfHeight(currentHalfH);
  }

  viewport.camera = ortho;
  controls.camera = ortho;
  controls.target.copy(prevTarget);
  controls.radius = prevRadius;
  controls.theta = side.theta;
  controls.phi = side.phi;
  controls._dTheta = 0;
  controls._dPhi = 0;
  controls.enableRotate = false;
  controls.update(true);

  if (viewport.gizmo) viewport.gizmo.camera = ortho;
  syncCameraTypeUI(true);
  resizeRenderer();
  markViewportDirty(6);

  if (!silent) {
    const sideLabel = getSideLabel(side, lang);
    setStatus(
      lang === 'en'
        ? `2D camera active (${sideLabel}). Drag to pan, pinch or scroll to zoom.`
        : `Cámara 2D activa (${sideLabel}). Arrastra para mover y pellizca o usa la rueda para zoom.`
    );
  }
  return true;
}

export function exitCamera2dMode({ restorePose = true, silent = false } = {}) {
  const controls = viewport.controls;
  if (!camera2dState.active) {
    if (controls) controls.enableRotate = true;
    return false;
  }

  const lang = readLanguagePreference();
  const snap = camera2dState.snapshot;
  camera2dState.active = false;
  camera2dState.side = null;
  camera2dState.snapshot = null;

  if (controls) {
    cancelActiveControlPointers(controls);
    controls.enableRotate = true;
  }

  const targetCam = snap?.wasOrtho ? viewport.orthoCam : viewport.perspCam;
  if (targetCam) {
    viewport.camera = targetCam;
    if (controls) {
      controls.camera = targetCam;
      if (restorePose && snap) {
        controls.theta = snap.theta;
        controls.phi = snap.phi;
        controls.radius = Math.max(controls.minDistance || 0.05, snap.radius);
        controls._dTheta = 0;
        controls._dPhi = 0;
        if (snap.wasOrtho && Number.isFinite(snap.prevOrthoHalfH)) {
          applyOrthoHalfHeight(snap.prevOrthoHalfH);
        }
        controls.update(true);
      } else {
        controls.syncFromCamera();
      }
    }
    if (viewport.gizmo) viewport.gizmo.camera = targetCam;
    syncCameraTypeUI(targetCam === viewport.orthoCam);
  }

  resizeRenderer();
  markViewportDirty(6);

  if (!silent) {
    setStatus(
      lang === 'en'
        ? '3D camera restored.'
        : 'Cámara 3D restaurada.'
    );
  }
  return true;
}

export function toggleCamera2dMode(opts = {}) {
  if (camera2dState.active) {
    return exitCamera2dMode(opts);
  }
  return enterCamera2dMode(opts);
}

function isBlockingModalOpen() {
  return Boolean(
    isIkSetupActive() ||
    uvEditor.active ||
    shaderEditor.active ||
    (dom.rigModeChoiceModal && !dom.rigModeChoiceModal.hidden) ||
    (dom.uvModeChoiceModal && !dom.uvModeChoiceModal.hidden) ||
    (dom.uvRepackModal && !dom.uvRepackModal.hidden) ||
    (dom.exportOptionsModal && !dom.exportOptionsModal.hidden) ||
    (dom.renderPreviewModal && !dom.renderPreviewModal.hidden)
  );
}

function isViewportTouchTarget(target) {
  if (!target || typeof target.closest !== 'function') return false;
  return Boolean(target.closest('#viewport, #gl-canvas'));
}

let _gestureBound = false;

export function bindCamera2dThreeFingerGesture(hostEl = dom.viewportWrap) {
  if (_gestureBound || !hostEl || typeof hostEl.addEventListener !== 'function') return;
  _gestureBound = true;

  const MAX_TAP_MS = 650;
  const MAX_PRE_MOVE_PX = 28;
  const MAX_HOLD_MOVE_PX = 38;

  let trackedEarly = new Map();
  let earlyMovedTooFar = false;

  let armed = false;
  let startTs = 0;
  let startPoints = new Map();
  let cancelled = false;
  let fired = false;

  const recordTouchPositions = (touches, map) => {
    map.clear();
    for (let i = 0; i < touches.length; i++) {
      const t = touches[i];
      map.set(t.identifier ?? i, { x: Number(t.clientX || 0), y: Number(t.clientY || 0) });
    }
  };

  const didExceedMove = (touches, baseMap, maxPx) => {
    for (let i = 0; i < touches.length; i++) {
      const t = touches[i];
      const base = baseMap.get(t.identifier ?? i);
      if (!base) continue;
      if (Math.hypot(Number(t.clientX || 0) - base.x, Number(t.clientY || 0) - base.y) > maxPx) {
        return true;
      }
    }
    return false;
  };

  const resetAll = () => {
    trackedEarly.clear();
    earlyMovedTooFar = false;
    armed = false;
    startTs = 0;
    startPoints.clear();
    cancelled = false;
    fired = false;
  };

  hostEl.addEventListener(
    'touchstart',
    (e) => {
      const touches = e.touches;
      if (!touches) return;

      if (touches.length <= 2) {
        if (touches.length === 1) {
          earlyMovedTooFar = false;
          fired = false;
          cancelled = false;
          armed = false;
        }
        recordTouchPositions(touches, trackedEarly);
        return;
      }

      if (touches.length === 3 && !armed && !fired && !cancelled) {
        const prefs = readCamera2dPreferences();
        if (!prefs.touchGestureEnabled || isBlockingModalOpen() || earlyMovedTooFar) {
          cancelled = true;
          return;
        }
        for (let i = 0; i < touches.length; i++) {
          if (!isViewportTouchTarget(touches[i]?.target || e.target)) {
            cancelled = true;
            return;
          }
        }
        armed = true;
        startTs = Date.now();
        recordTouchPositions(touches, startPoints);
        cancelActiveControlPointers(viewport.controls);
        return;
      }

      if (touches.length > 3) {
        cancelled = true;
        armed = false;
      }
    },
    { passive: true }
  );

  hostEl.addEventListener(
    'touchmove',
    (e) => {
      const touches = e.touches;
      if (!touches) return;
      if (armed && !cancelled) {
        if (didExceedMove(touches, startPoints, MAX_HOLD_MOVE_PX)) {
          cancelled = true;
          armed = false;
        }
      } else if (!fired && touches.length > 0 && touches.length < 3 && trackedEarly.size > 0) {
        if (didExceedMove(touches, trackedEarly, MAX_PRE_MOVE_PX)) {
          earlyMovedTooFar = true;
        }
      }
    },
    { passive: true }
  );

  const onEnd = (e) => {
    const touches = e.touches;
    if (armed && !cancelled && !fired) {
      const elapsed = Date.now() - startTs;
      if (elapsed <= MAX_TAP_MS && (!touches || touches.length < 3)) {
        fired = true;
        armed = false;
        toggleCamera2dMode({ source: 'touch' });
      } else if (elapsed > MAX_TAP_MS) {
        cancelled = true;
        armed = false;
      }
    }
    if (!touches || touches.length === 0) {
      resetAll();
    }
  };

  hostEl.addEventListener('touchend', onEnd, { passive: true });
  hostEl.addEventListener('touchcancel', () => resetAll(), { passive: true });
}
