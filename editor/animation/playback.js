import { dom, setStatus } from '../dom.js';
import { viewport, sceneStore, cameraView, timeline, edit, userNodeSet, markUserNode, isDescendantOrSelf } from '../store.js';
import {
  UNIFIED_TRANSFORM_PROPS,
  _animHooks,
  _uiHooks,
  animUiState,
} from './constants.js';
import { syncAllVideoMediaFrames } from '../media/videoRuntime.js';
import { syncAllAudioMediaPlayback, stopAllAudioMediaPlayback } from '../media/audioRuntime.js';
import { syncCompositorAnimationAt } from '../compositorController.js';
import { syncAnimatedModifiers } from '../../src/modules/modeling.js';

export function snapTimelineTime(t) {
  return timeline.snapTime(t);
}

export function getActiveToolKeyframeProperties() {
  if (edit.active) return null;
  return UNIFIED_TRANSFORM_PROPS.slice();
}

export function getObjectClips(obj) {
  return timeline.getObjectClips(obj);
}

export function getActiveClipForObject(obj) {
  return timeline.getActiveClipForObject(obj);
}

export function getClipOwner(clip) {
  return timeline.getClipOwner(clip);
}

export function getAllSceneClips() {
  return timeline.getAllClips(sceneStore.animations);
}

export function syncSceneClipListToStore() {
  sceneStore.animations = timeline.getAllClips();
  if (dom.animSelect) {
    dom.animSelect.innerHTML = '';
    sceneStore.animations.forEach((clip, idx) => {
      const opt = document.createElement('option');
      opt.value = String(idx);
      opt.textContent = clip.name || `Clip ${idx + 1}`;
      dom.animSelect.appendChild(opt);
    });
  }
}

export function snapshotClipState(clip) {
  return clip ? clip.captureSnapshot() : null;
}

export function restoreClipState(clip, snap) {
  if (!clip || !snap) return;
  clip.restoreSnapshot(snap);
  const updatedObjects = timeline.evaluateClipAt(clip, timeline.currentTime, viewport.scene);
  syncUserObjectsAfterEval(updatedObjects);
  syncActiveCameraViewAfterEval(updatedObjects);
  _animHooks.syncTransformInputs?.();
  _animHooks.syncCameraHelperSelection?.();
  _animHooks.syncAnimatedUI?.(updatedObjects);
}

export function createClipForObject(obj, name = '', { duration = timeline.defaultDuration || 1.0, select = true } = {}) {
  const rawTarget = obj || sceneStore.selected || cameraView.activeSceneCam || null;
  const owner = rawTarget ? timeline.resolveClipOwner(rawTarget) : null;
  const clip = timeline.createClip(owner, name, { duration, select });
  syncSceneClipListToStore();
  const restored = timeline.lastRestored;
  if (restored.length) {
    syncActiveCameraViewAfterEval(restored);
    _animHooks.syncTransformInputs?.();
    _animHooks.syncCameraHelperSelection?.();
    _animHooks.syncAnimatedUI?.(restored);
  }
  _uiHooks.syncAnimationUI?.();
  return clip;
}

export function selectClip(clip) {
  timeline.selectClip(clip, { roots: sceneStore.userObjects, fallbackRoot: viewport.scene });
  const updatedObjects = timeline.lastRestored;
  syncUserObjectsAfterEval(updatedObjects);
  syncActiveCameraViewAfterEval(updatedObjects);
  _animHooks.syncTransformInputs?.();
  _animHooks.syncCameraHelperSelection?.();
  _animHooks.syncAnimatedUI?.(updatedObjects);
  _uiHooks.syncAnimationUI?.();
}

export function renameClip(clip, newName) {
  if (!timeline.renameClip(clip, newName)) return;
  syncSceneClipListToStore();
  _uiHooks.syncAnimationUI?.();
}

export function deleteClip(clip) {
  if (!timeline.deleteClip(clip, sceneStore.selected)) return;
  if (Array.isArray(sceneStore.animations)) {
    sceneStore.animations = sceneStore.animations.filter((c) => c !== clip);
  }
  syncSceneClipListToStore();
  if (timeline.lastRestored.length) {
    _animHooks.syncTransformInputs?.();
    _animHooks.syncAnimatedUI?.(timeline.lastRestored);
  }
  _uiHooks.syncAnimationUI?.();
}

export function cleanupClipsForObject(obj) {
  timeline.cleanupClipsForObject(obj, sceneStore.selected);
  syncSceneClipListToStore();
  _uiHooks.syncAnimationUI?.();
}

export function clearAllCustomClips() {
  timeline.clearAllClips();
  animUiState.lastSyncedSelection = undefined;
  syncSceneClipListToStore();
  _uiHooks.syncAnimationUI?.();
}

export function captureAnimStateSnapshot() {
  return timeline.captureStateSnapshot();
}

export function restoreAnimStateSnapshot(snap) {
  timeline.restoreStateSnapshot(snap, sceneStore.selected);
  animUiState.lastSyncedSelection = sceneStore.selected;
  syncSceneClipListToStore();
  _uiHooks.syncAnimationUI?.();
}

export function registerImportedClips(root, clips = []) {
  timeline.registerImportedClips(root, clips);
  syncSceneClipListToStore();
  _uiHooks.syncAnimationUI?.();
}

export function syncUserObjectsAfterEval(updatedObjects = []) {
  if (!viewport.scene || !Array.isArray(updatedObjects) || !updatedObjects.length) return false;
  let changed = false;
  for (const obj of updatedObjects) {
    if (!obj) continue;
    if (obj.parent === viewport.scene) {
      if ((userNodeSet.has(obj) || sceneStore.userObjects.includes(obj)) && !sceneStore.userObjects.includes(obj)) {
        sceneStore.userObjects.push(obj);
        changed = true;
      }
    } else if (sceneStore.userObjects.includes(obj)) {
      markUserNode(obj);
      sceneStore.userObjects = sceneStore.userObjects.filter((u) => u !== obj);
      changed = true;
    }
  }
  return changed;
}

function syncActiveCameraViewAfterEval(updatedObjects = []) {
  const cam = cameraView.activeSceneCam;
  if (!cam || !Array.isArray(updatedObjects) || !updatedObjects.length) return;
  const affected = updatedObjects.some((obj) => isDescendantOrSelf(cam, obj));
  if (!affected) return;
  if (viewport.controls && viewport.controls.camera === cam && !viewport.controls._didInteract) {
    const dist = Math.max(2, Math.min(24, viewport.controls.radius || 6));
    viewport.controls.syncTargetFromCamera(dist, { preservePose: true });
  }
  _animHooks.updateViewfinderOverlay?.();
}

export function evaluateClipAt(clip, time) {
  const updatedObjects = timeline.evaluateClipAt(clip, time, viewport.scene);
  syncAllVideoMediaFrames(viewport.scene, time, timeline.playing);
  syncAllAudioMediaPlayback(sceneStore.userObjects, time, timeline.playing, timeline.speed || 1);
  syncUserObjectsAfterEval(updatedObjects);
  syncActiveCameraViewAfterEval(updatedObjects);
}

export function evaluateActiveAnimationsAt(time) {
  const updatedObjects = timeline.evaluateAt(time, sceneStore.userObjects, viewport.scene);
  syncAllVideoMediaFrames(viewport.scene, time, timeline.playing);
  syncAllAudioMediaPlayback(sceneStore.userObjects, time, timeline.playing, timeline.speed || 1);
  syncUserObjectsAfterEval(updatedObjects);
  syncActiveCameraViewAfterEval(updatedObjects);
  _animHooks.syncTransformInputs?.();
  _animHooks.syncCameraHelperSelection?.();
  _animHooks.syncAnimatedUI?.(updatedObjects);
}

const _playClock = { armed: false, lastMs: 0 };

export function setTimelineTime(t) {
  _animHooks.flushCameraControlSession?.();
  _uiHooks.flushAutoKeyframeSessions?.();
  const updatedObjects = timeline.setCurrentTime(t, sceneStore.userObjects, viewport.scene);
  if (_playClock.armed && timeline.playing) {
    _playClock.lastMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
  }
  syncAllVideoMediaFrames(viewport.scene, timeline.currentTime, timeline.playing);
  syncAllAudioMediaPlayback(sceneStore.userObjects, timeline.currentTime, timeline.playing, timeline.speed || 1, {
    forceResync: true,
  });
  syncUserObjectsAfterEval(updatedObjects);
  syncActiveCameraViewAfterEval(updatedObjects);
  syncCompositorAnimationAt(timeline.currentTime);
  syncAnimatedModifiers(viewport.scene, timeline.currentTime);
  _animHooks.syncTransformInputs?.();
  _animHooks.syncCameraHelperSelection?.();
  _animHooks.syncAnimatedUI?.(updatedObjects);
  _uiHooks.syncAnimationHeader?.();
  _uiHooks.drawTimelineCanvas?.();
}

export function getActiveClipDuration() {
  return timeline.getActiveDuration();
}

export function jumpToZeroTime() {
  if (timeline.playing) setTimelinePlaying(false);
  setTimelineTime(0);
}

export function jumpPrevKeyframe() {
  const kfs = timeline.getKeyframeTimesForSelection(sceneStore.selected || cameraView.activeSceneCam);
  if (!kfs.length) return;
  const cur = timeline.currentTime;
  for (let i = kfs.length - 1; i >= 0; i--) {
    if (kfs[i] < cur - 0.015) {
      setTimelineTime(kfs[i]);
      return;
    }
  }
  setTimelineTime(kfs[0]);
}

export function jumpNextKeyframe() {
  const kfs = timeline.getKeyframeTimesForSelection(sceneStore.selected || cameraView.activeSceneCam);
  if (!kfs.length) return;
  const cur = timeline.currentTime;
  for (let i = 0; i < kfs.length; i++) {
    if (kfs[i] > cur + 0.015) {
      setTimelineTime(kfs[i]);
      return;
    }
  }
  setTimelineTime(kfs[kfs.length - 1]);
}

export function setTimelinePlaying(play) {
  if (play) {
    _animHooks.flushCameraControlSession?.();
    _uiHooks.flushAutoKeyframeSessions?.();
  }
  const res = timeline.setPlaying(play, sceneStore.userObjects, sceneStore.animations);
  if (timeline.playing) {
    _playClock.armed = true;
    _playClock.lastMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
  } else {
    _playClock.armed = false;
  }
  if (play && res.empty) {
    setStatus('Agrega al menos 2 keyframes, un video o un audio para reproducir la animación.');
  }
  syncAllVideoMediaFrames(viewport.scene, timeline.currentTime, timeline.playing);
  syncAllAudioMediaPlayback(sceneStore.userObjects, timeline.currentTime, timeline.playing, timeline.speed || 1, {
    forceResync: timeline.playing,
  });
  _uiHooks.syncAnimationHeader?.();
}

export function toggleTimelinePlayback() {
  setTimelinePlaying(!timeline.playing);
}

export function getTimelinePlaybackDuration() {
  return timeline.getPlaybackDuration(sceneStore.userObjects, sceneStore.animations);
}

export function stepAnimationTimeline(dt) {
  // En vista de cámara se reproducen todas las animaciones, hasta la más larga.
  timeline.playAll = Boolean(cameraView.activeSceneCam);
  let stepDt = dt;
  if (_playClock.armed && timeline.playing) {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const wallDt = (now - _playClock.lastMs) / 1000;
    _playClock.lastMs = now;
    if (wallDt > 0 && wallDt <= 1.0) {
      stepDt = wallDt;
    }
  }
  const prevTime = timeline.currentTime;
  const prevDir = timeline._pingPongDir;
  const stepRes = timeline.step(stepDt, sceneStore.userObjects, sceneStore.animations, viewport.scene);
  if (!stepRes.playing) {
    _playClock.armed = false;
  }
  const loopChanged =
    stepRes.currentTime < prevTime - 0.01 ||
    (timeline.loopMode === 'pingpong' && timeline._pingPongDir !== prevDir);
  syncAllVideoMediaFrames(viewport.scene, stepRes.currentTime, stepRes.playing);
  syncAllAudioMediaPlayback(sceneStore.userObjects, stepRes.currentTime, stepRes.playing, timeline.speed || 1, {
    forceResync: loopChanged,
  });
  syncUserObjectsAfterEval(stepRes.updatedObjects);
  syncActiveCameraViewAfterEval(stepRes.updatedObjects);
  syncCompositorAnimationAt(stepRes.currentTime);
  syncAnimatedModifiers(viewport.scene, stepRes.currentTime);
  _animHooks.syncTransformInputs?.();
  _animHooks.syncCameraHelperSelection?.();
  _animHooks.syncAnimatedUI?.(stepRes.updatedObjects);
  if (viewport.appMode === 'pose') {
    _uiHooks.syncAnimationHeader?.();
    _uiHooks.drawTimelineCanvas?.();
  }
}

export function getMaxSceneAnimationDuration() {
  return timeline.getMaxDuration(sceneStore.userObjects, sceneStore.animations);
}

export function beginCameraTimelinePlayback() {
  timeline.playing = false;
  stopAllAudioMediaPlayback();
  timeline.currentTime = 0;
  evaluateActiveAnimationsAt(0);

  if (sceneStore.mixer && sceneStore.animations.length) {
    sceneStore.mixer.stopAllAction();
    for (const clip of sceneStore.animations) {
      const act = sceneStore.mixer.clipAction(clip, 'once');
      act.reset();
      act.setLoop('once');
      act.play();
    }
    sceneStore.animPlaying = true;
  }

  if (viewport.appMode === 'pose') {
    _uiHooks.syncAnimationHeader?.();
    _uiHooks.drawTimelineCanvas?.();
  }
}

export function stepCameraTimelinePlayback(dt) {
  const speed = timeline.speed > 0 ? timeline.speed : 1;
  timeline.currentTime += dt * speed;
  evaluateActiveAnimationsAt(timeline.currentTime);
  syncCompositorAnimationAt(timeline.currentTime);
  if (sceneStore.mixer && sceneStore.animPlaying) {
    sceneStore.mixer.update(dt * speed);
  }
  if (viewport.appMode === 'pose') {
    _uiHooks.syncAnimationHeader?.();
    _uiHooks.drawTimelineCanvas?.();
  }
}
