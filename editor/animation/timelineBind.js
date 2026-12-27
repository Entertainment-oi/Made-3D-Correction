import { AnimationMixer } from '../../src/modules/animation.js';
import {
  clientToLocalPoint,
  clientToViewportPoint,
} from '../../made3d.module.js';
import { dom, setStatus } from '../dom.js';
import { viewport, sceneStore, cameraView, timeline, animState } from '../store.js';
import { registerLazyPanelBinder } from '../ui/lazyPanels.js';
import { history } from '../history.js';
import {
  MIN_PX_PER_SEC,
  MAX_PX_PER_SEC,
  LONG_PRESS_MS,
  LONG_PRESS_MOVE_PX,
  RULER_H,
  animUiState,
  getEffectiveClipContext,
  getTimelineGridSteps,
} from './constants.js';
import {
  snapTimelineTime,
  getClipOwner,
  createClipForObject,
  evaluateActiveAnimationsAt,
  setTimelineTime,
  getActiveClipDuration,
  jumpToZeroTime,
  jumpPrevKeyframe,
  jumpNextKeyframe,
  setTimelinePlaying,
  toggleTimelinePlayback,
} from './playback.js';
import {
  applyInterpolation,
  toggleKeyframeAtCurrentTime,
} from './keyframes.js';
import {
  getTimelineCanvasMetrics,
  setTimelineHoverZone,
  setActiveMediaTrim,
  setActiveMediaDragNode,
  setActiveMediaDropRow,
  timeToX,
  hitTestTimelineKeyframe,
  getActiveTimelineVideoNode,
  getActiveTimelineMediaNodes,
  getTimelineMediaNodesByKind,
  captureMediaTrackOrder,
  restoreMediaTrackOrder,
  reorderMediaTrackNode,
  getOtherSegmentsInSameLane,
  assignMediaNodeToLane,
  segmentsOverlapInTime,
  getActiveMediaTrackKind,
  setActiveMediaTrackKind,
  setActiveVideoNode,
  setActiveAudioNode,
  setActiveImageNode,
  getMediaScrollY,
  setMediaScrollY,
  getMediaScrollbarGeometry,
  getAllMediaTimelineEnd,
  getVideoTimelineLayout,
  getTimelineHeightBounds,
  drawTimelineCanvas,
  syncAnimationHeader,
  renderAnimationManagerList,
  setTimelineCollapsed,
  closeKeyframeContextMenu,
  openKeyframeContextMenu,
  closeTimelineSubpopovers,
  syncTimelinePopoverBounds,
  syncTimelineLayering,
  resetAllKeysAutoScroll,
} from './timelineCanvas.js';
import {
  cloneVideoSegments,
  getSegmentTimelineEnd,
  getVideoMediaTotalEnd,
  trimVideoSegmentStart,
  trimVideoSegmentEnd,
  trimImageSegmentStart,
  trimImageSegmentEnd,
  moveVideoSegment,
  splitVideoSegmentAt,
  deleteVideoSegment,
  rippleCloseVideoGaps,
} from '../media/videoSegments.js';
import { syncAllVideoMediaFrames, requestVideoFilmstripThumbnails } from '../media/videoRuntime.js';
import {
  syncAllAudioMediaPlayback,
  updateAudioMediaNode,
} from '../media/audioRuntime.js';
import { openMediaEditorForNode } from '../ioActions.js';
import { syncSelectedUI } from '../ui/objectInspector.js';

function getEditMediaTarget() {
  const { videoNode, audioNode, imageNode, activeKind } = getActiveTimelineMediaNodes();
  if (activeKind === 'audio' && audioNode?.userData?.audioMedia) {
    return { kind: 'audio', node: audioNode, meta: audioNode.userData.audioMedia };
  }
  if (activeKind === 'image' && imageNode?.userData?.imageMedia) {
    return { kind: 'image', node: imageNode, meta: imageNode.userData.imageMedia };
  }
  if (videoNode?.userData?.videoMedia) {
    return { kind: 'video', node: videoNode, meta: videoNode.userData.videoMedia };
  }
  if (audioNode?.userData?.audioMedia) {
    return { kind: 'audio', node: audioNode, meta: audioNode.userData.audioMedia };
  }
  if (imageNode?.userData?.imageMedia) {
    return { kind: 'image', node: imageNode, meta: imageNode.userData.imageMedia };
  }
  return null;
}

function getMediaMeta(kind, node) {
  if (kind === 'audio') return node?.userData?.audioMedia || null;
  if (kind === 'image') return node?.userData?.imageMedia || null;
  return node?.userData?.videoMedia || null;
}

function getMaxTimelineMediaEnd() {
  // Cuenta TODOS los audios y TODAS las imágenes de la escena, no solo el que está activo.
  return getAllMediaTimelineEnd();
}

function syncMediaTimelineDurationAfterEdit(node, prevEnd) {
  const nextEnd = Math.max(0.2, getMaxTimelineMediaEnd());
  timeline.defaultDuration = nextEnd;
  const clip = timeline.currentClip;
  if (clip && getClipOwner(clip) === node) {
    const kfs = clip.getKeyframeTimes?.() || [];
    const maxKf = kfs.length ? kfs[kfs.length - 1] : 0;
    if (Math.abs((clip.duration || 0) - prevEnd) < 0.15 || (clip.duration || 0) < nextEnd) {
      clip.duration = Math.max(nextEnd, maxKf);
    }
  }
}

function applyMediaSegmentsState(kind, node, segments, selectedId = null, nextDuration = null) {
  const meta = getMediaMeta(kind, node);
  if (!meta) return;
  meta.segments = cloneVideoSegments(segments);
  if (selectedId && meta.segments.some((s) => s.id === selectedId)) {
    meta.selectedSegmentId = selectedId;
  } else if (!meta.segments.some((s) => s.id === meta.selectedSegmentId)) {
    meta.selectedSegmentId = meta.segments[0]?.id || null;
  }
  const end = nextDuration ?? Math.max(0.2, getMaxTimelineMediaEnd());
  timeline.defaultDuration = end;
  if (kind === 'audio') {
    syncAllAudioMediaPlayback(sceneStore.userObjects, timeline.currentTime, timeline.playing, timeline.speed || 1);
  } else {
    syncAllVideoMediaFrames(node, timeline.currentTime, false);
  }
  syncAnimationHeader();
  drawTimelineCanvas();
}

function hitTestMediaSegmentsInRow(kind, node, meta, x, y, top, rowH, handleTol) {
  if (!node || !meta || y < top || y > top + rowH || y < RULER_H) return null;
  const segs = Array.isArray(meta.segments) ? meta.segments : [];
  for (const seg of segs) {
    const x0 = timeToX(seg.timelineStart);
    const x1 = timeToX(getSegmentTimelineEnd(seg));
    // Mismas agarraderas anchas que los filtros: los extremos recortan/alargan, el centro mueve.
    const hw = Math.min(Math.max(14, handleTol * 0.8), Math.max(8, (x1 - x0) * 0.34));
    const slack = 4;
    if (x < x0 - slack || x > x1 + slack) continue;
    if (x <= x0 + hw) return { kind, node, meta, seg, part: 'trimStart' };
    if (x >= x1 - hw) return { kind, node, meta, seg, part: 'trimEnd' };
    return { kind, node, meta, seg, part: 'move' };
  }
  return null;
}

function getMediaMetaKey(kind) {
  if (kind === 'audio') return 'audioMedia';
  if (kind === 'image') return 'imageMedia';
  return 'videoMedia';
}

function clampTrimStartAgainstObstacles(origStart, nextStart, obstacles) {
  let clamped = Math.max(0, nextStart);
  for (const obs of obstacles) {
    if (obs.end <= origStart + 0.005 && clamped < obs.end) {
      clamped = obs.end;
    }
  }
  return clamped;
}

function clampTrimEndAgainstObstacles(origEnd, nextEnd, obstacles) {
  let clamped = nextEnd;
  for (const obs of obstacles) {
    if (obs.start >= origEnd - 0.005 && clamped > obs.start) {
      clamped = obs.start;
    }
  }
  return clamped;
}

function clampMoveStartAgainstObstacles(origStart, origEnd, nextStart, obstacles) {
  const dur = Math.max(0.05, origEnd - origStart);
  let clamped = Math.max(0, nextStart);
  for (const obs of obstacles) {
    if (clamped < obs.end - 0.005 && obs.start < clamped + dur - 0.005) {
      if (origStart >= obs.end - 0.005) {
        clamped = Math.max(clamped, obs.end);
      } else if (origEnd <= obs.start + 0.005) {
        clamped = Math.min(clamped, Math.max(0, obs.start - dur));
      } else {
        return origStart;
      }
    }
  }
  return clamped;
}

function hitTestMediaSegment(x, y, handleTol = 11) {
  const layout = getVideoTimelineLayout();
  for (const row of layout.videoRows || []) {
    const nodes = Array.isArray(row.nodes) && row.nodes.length ? row.nodes : [row.node];
    for (const rowNode of nodes) {
      const hitV = hitTestMediaSegmentsInRow(
        'video',
        rowNode,
        rowNode?.userData?.videoMedia,
        x,
        y,
        row.top,
        row.h,
        handleTol
      );
      if (hitV) return hitV;
    }
  }
  for (const row of layout.audioRows || []) {
    const nodes = Array.isArray(row.nodes) && row.nodes.length ? row.nodes : [row.node];
    for (const rowNode of nodes) {
      const hitA = hitTestMediaSegmentsInRow(
        'audio',
        rowNode,
        rowNode?.userData?.audioMedia,
        x,
        y,
        row.top,
        row.h,
        handleTol
      );
      if (hitA) return hitA;
    }
  }
  for (const row of layout.imageRows || []) {
    const nodes = Array.isArray(row.nodes) && row.nodes.length ? row.nodes : [row.node];
    for (const rowNode of nodes) {
      const hitI = hitTestMediaSegmentsInRow(
        'image',
        rowNode,
        rowNode?.userData?.imageMedia,
        x,
        y,
        row.top,
        row.h,
        handleTol
      );
      if (hitI) return hitI;
    }
  }
  return null;
}

let _bound = false;
let _domBound = false;
let _ro = null;

function bindAnimationModeDom() {
  if (_domBound || !dom.animTimeline) return;
  _domBound = true;

  dom.btnAnimMenu?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!dom.animManagerPopover) return;
    const willOpen = dom.animManagerPopover.hidden;
    closeTimelineSubpopovers(willOpen ? 'anim-manager-popover' : null);
    dom.animManagerPopover.hidden = !willOpen;
    dom.btnAnimMenu.classList.toggle('is-active', willOpen);
    dom.btnAnimMenu.setAttribute('aria-expanded', String(willOpen));
    syncTimelineLayering();
    if (willOpen) renderAnimationManagerList();
  });

  dom.btnAnimMgrClose?.addEventListener('click', () => closeTimelineSubpopovers());

  dom.btnAnimCreate?.addEventListener('click', () => {
    const rawTarget = sceneStore.selected || cameraView.activeSceneCam || sceneStore.userObjects[0];
    const owner = rawTarget ? timeline.resolveClipOwner(rawTarget) : null;
    if (!owner) {
      setStatus('Agrega o selecciona un objeto primero.', true);
      return;
    }
    const clipDur = Math.max(1.0, Number(timeline.defaultDuration) || 1.0);
    const clip = createClipForObject(owner, '', { duration: clipDur, select: true });
    setStatus(`Animación "${clip.name}" creada para ${owner.name || 'objeto'}.`);
  });

  dom.btnTlKeyframe?.addEventListener('click', toggleKeyframeAtCurrentTime);
  dom.btnTlMiniKf?.addEventListener('click', toggleKeyframeAtCurrentTime);
  dom.btnTlZoomIn?.addEventListener('click', () => {
    animState.pxPerSec = Math.min(MAX_PX_PER_SEC, Math.round(animState.pxPerSec * 1.35));
    drawTimelineCanvas();
  });
  dom.btnTlZoomOut?.addEventListener('click', () => {
    animState.pxPerSec = Math.max(MIN_PX_PER_SEC, Math.round(animState.pxPerSec / 1.35));
    drawTimelineCanvas();
  });
  dom.btnTlZero?.addEventListener('click', jumpToZeroTime);
  dom.btnTlPrevKf?.addEventListener('click', jumpPrevKeyframe);
  dom.btnTlPlay?.addEventListener('click', toggleTimelinePlayback);
  dom.btnTlMiniPlay?.addEventListener('click', toggleTimelinePlayback);
  dom.btnTlNextKf?.addEventListener('click', jumpNextKeyframe);

  const toggleAutoKey = () => {
    timeline.autoKeyframe = !timeline.autoKeyframe;
    syncAnimationHeader();
    setStatus(
      timeline.autoKeyframe
        ? 'Auto-Key activado: los cambios crean keyframes.'
        : 'Auto-Key desactivado.'
    );
  };
  dom.btnTlAutokey?.addEventListener('click', toggleAutoKey);
  dom.btnTlMiniAutokey?.addEventListener('click', toggleAutoKey);

  dom.btnTlCollapse?.addEventListener('click', () => {
    const panel = document.getElementById('anim-timeline');
    if (!panel || panel.classList.contains('is-leaving')) return;
    panel.classList.add('is-leaving');
    setTimeout(() => {
      setTimelineCollapsed(true);
      panel.classList.remove('is-leaving');
    }, 200);
  });
  dom.btnTlExpand?.addEventListener('click', () => setTimelineCollapsed(false));
  dom.animTlMiniTime?.addEventListener('click', () => setTimelineCollapsed(false));

  if (typeof localStorage !== 'undefined') {
    try {
      const savedCollapsed = localStorage.getItem('made3d_timeline_collapsed_v1');
      if (savedCollapsed === '1') setTimelineCollapsed(true, { persist: false });
      else if (savedCollapsed === '0') setTimelineCollapsed(false, { persist: false });
    } catch (_) {}
  }

  dom.btnTlCurve?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!dom.animCurvePopover) return;
    const willOpen = dom.animCurvePopover.hidden;
    closeTimelineSubpopovers(willOpen ? 'anim-curve-popover' : null);
    dom.animCurvePopover.hidden = !willOpen;
    dom.btnTlCurve.classList.toggle('is-active', willOpen);
    syncTimelineLayering();
    if (willOpen) syncTimelinePopoverBounds(dom.animCurvePopover);
  });

  document.querySelectorAll('#anim-curve-popover [data-anim-interp]').forEach((btn) => {
    btn.addEventListener('click', () => {
      applyInterpolation(btn.dataset.animInterp);
      closeTimelineSubpopovers();
    });
  });

  dom.btnTlMore?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!dom.animSettingsPopover) return;
    const willOpen = dom.animSettingsPopover.hidden;
    closeTimelineSubpopovers(willOpen ? 'anim-settings-popover' : null);
    dom.animSettingsPopover.hidden = !willOpen;
    dom.btnTlMore.classList.toggle('is-active', willOpen);
    syncTimelineLayering();
    if (willOpen) syncTimelinePopoverBounds(dom.animSettingsPopover);
  });

  dom.animSetSpeed?.addEventListener('input', (e) => {
    timeline.speed = Math.max(0.1, Math.min(3, Number(e.target.value) || 1));
    if (dom.animSetSpeedVal) dom.animSetSpeedVal.textContent = `${timeline.speed.toFixed(2)}×`;
  });

  dom.animSetDuration?.addEventListener('change', (e) => {
    const nextDur = Math.max(0.2, Number(e.target.value) || 3);
    const clip = timeline.currentClip;
    if (!clip) {
      timeline.defaultDuration = nextDur;
      if (timeline.currentTime > nextDur) timeline.currentTime = nextDur;
      syncAnimationHeader();
      drawTimelineCanvas();
      return;
    }
    const before = clip.captureSnapshot();
    clip.duration = nextDur;
    if (timeline.currentTime > nextDur) timeline.currentTime = nextDur;
    const after = clip.captureSnapshot();
    history.push({ type: 'animClip', clip, owner: getClipOwner(clip), before, after, label: 'Duración' });
    syncAnimationHeader();
    drawTimelineCanvas();
  });

  dom.animSetLoop?.addEventListener('change', (e) => {
    timeline.loopMode = e.target.value || 'repeat';
  });
  dom.animSetAutokey?.addEventListener('change', (e) => {
    timeline.autoKeyframe = e.target.checked;
    syncAnimationHeader();
  });
  dom.animSetOnlyKeyed?.addEventListener('change', (e) => {
    animUiState.onlyKeyedLanes = Boolean(e.target.checked);
    resetAllKeysAutoScroll();
    drawTimelineCanvas();
  });
  dom.animSetSnap?.addEventListener('change', (e) => {
    timeline.snap = e.target.checked;
  });
  dom.animSetAllKeys?.addEventListener('change', (e) => {
    animUiState.showAllKeys = Boolean(e.target.checked);
    if (dom.animSetOnlyKeyedRow) dom.animSetOnlyKeyedRow.style.display = animUiState.showAllKeys ? '' : 'none';
    resetAllKeysAutoScroll();
    closeKeyframeContextMenu();
    drawTimelineCanvas();
  });

  dom.btnMediaTrackSwitch?.addEventListener('click', () => {
    const { videoNode, audioNode } = getActiveTimelineMediaNodes();
    if (!videoNode || !audioNode) return;
    setActiveMediaTrackKind(getActiveMediaTrackKind() === 'audio' ? 'video' : 'audio');
    syncAnimationHeader();
    drawTimelineCanvas();
  });

  dom.btnVideoMute?.addEventListener('click', () => {
    const { audioNode } = getActiveTimelineMediaNodes();
    const am = audioNode?.userData?.audioMedia;
    if (!audioNode || !am) return;
    const before = Boolean(am.muted);
    const after = !before;
    const setMute = (val) => {
      updateAudioMediaNode(audioNode, { muted: val });
      syncAnimationHeader();
      drawTimelineCanvas();
      if (sceneStore.selected === audioNode) syncSelectedUI();
    };
    setMute(after);
    history.push({
      type: 'audioMute',
      label: after ? 'Silenciar audio' : 'Activar audio',
      undo: () => setMute(before),
      redo: () => setMute(after),
    });
  });

  dom.btnVideoSplit?.addEventListener('click', () => {
    const target = getEditMediaTarget();
    if (!target) return;
    const { kind, node, meta } = target;
    if (timeline.playing) setTimelinePlaying(false);
    const beforeSegs = cloneVideoSegments(meta.segments);
    const beforeSel = meta.selectedSegmentId;
    const res = splitVideoSegmentAt(meta.segments, timeline.currentTime, meta.selectedSegmentId);
    if (!res) {
      setStatus(
        kind === 'audio'
          ? 'Coloca la línea azul dentro de un tramo de audio para dividirlo.'
          : kind === 'image'
          ? 'Coloca la línea azul dentro de un tramo de imagen para dividirlo.'
          : 'Coloca la línea azul dentro de un tramo de video para dividirlo.',
        true
      );
      return;
    }
    meta.segments = res.segments;
    meta.selectedSegmentId = res.rightId;
    if (kind === 'audio') syncAllAudioMediaPlayback(sceneStore.userObjects, timeline.currentTime, timeline.playing, timeline.speed || 1);
    else syncAllVideoMediaFrames(node, timeline.currentTime, false);
    syncAnimationHeader();
    drawTimelineCanvas();
    const afterSegs = cloneVideoSegments(meta.segments);
    const afterSel = meta.selectedSegmentId;
    const labelName = kind === 'audio' ? 'Audio' : kind === 'image' ? 'Imagen' : 'Video';
    history.push({
      type: 'mediaSegments',
      label: `Dividir ${labelName.toLowerCase()}`,
      undo: () => applyMediaSegmentsState(kind, node, beforeSegs, beforeSel),
      redo: () => applyMediaSegmentsState(kind, node, afterSegs, afterSel),
    });
    setStatus(`${labelName} dividido en ${timeline.currentTime.toFixed(2)}s.`);
  });

  dom.btnVideoCut?.addEventListener('click', () => {
    const target = getEditMediaTarget();
    if (!target) return;
    const { kind, node, meta } = target;
    const segs = Array.isArray(meta.segments) ? meta.segments : [];
    if (segs.length <= 1) return;
    const targetId = segs.some((s) => s.id === meta.selectedSegmentId) ? meta.selectedSegmentId : null;
    if (!targetId) {
      setStatus('Selecciona un tramo primero para borrarlo.', true);
      return;
    }
    if (timeline.playing) setTimelinePlaying(false);
    const prevEnd = getMaxTimelineMediaEnd();
    const beforeSegs = cloneVideoSegments(segs);
    const beforeSel = meta.selectedSegmentId;
    const removedIdx = segs.findIndex((s) => s.id === targetId);
    const nextSegs = deleteVideoSegment(segs, targetId, { ripple: false });
    if (!nextSegs) return;
    meta.segments = nextSegs;
    const fallbackIdx = Math.max(0, Math.min(nextSegs.length - 1, removedIdx < 0 ? 0 : removedIdx));
    meta.selectedSegmentId = nextSegs[fallbackIdx]?.id || null;
    syncMediaTimelineDurationAfterEdit(node, prevEnd);
    if (kind === 'audio') syncAllAudioMediaPlayback(sceneStore.userObjects, timeline.currentTime, timeline.playing, timeline.speed || 1);
    else syncAllVideoMediaFrames(node, timeline.currentTime, false);
    syncAnimationHeader();
    drawTimelineCanvas();
    const afterSegs = cloneVideoSegments(meta.segments);
    const afterSel = meta.selectedSegmentId;
    const labelKind = kind === 'audio' ? 'audio' : kind === 'image' ? 'imagen' : 'video';
    history.push({
      type: 'mediaSegments',
      label: `Cortar tramo de ${labelKind}`,
      undo: () => applyMediaSegmentsState(kind, node, beforeSegs, beforeSel, prevEnd),
      redo: () => applyMediaSegmentsState(kind, node, afterSegs, afterSel),
    });
    setStatus(`Tramo de ${labelKind} recortado.`);
  });

  dom.btnVideoCloseGaps?.addEventListener('click', () => {
    const target = getEditMediaTarget();
    if (!target) return;
    const { kind, node, meta } = target;
    if (timeline.playing) setTimelinePlaying(false);
    const prevEnd = getMaxTimelineMediaEnd();
    const beforeSegs = cloneVideoSegments(meta.segments);
    const beforeSel = meta.selectedSegmentId;
    meta.segments = rippleCloseVideoGaps(meta.segments);
    syncMediaTimelineDurationAfterEdit(node, prevEnd);
    if (kind === 'audio') syncAllAudioMediaPlayback(sceneStore.userObjects, timeline.currentTime, timeline.playing, timeline.speed || 1);
    else syncAllVideoMediaFrames(node, timeline.currentTime, false);
    syncAnimationHeader();
    drawTimelineCanvas();
    const afterSegs = cloneVideoSegments(meta.segments);
    const labelKind = kind === 'audio' ? 'audio' : kind === 'image' ? 'imagen' : 'video';
    history.push({
      type: 'mediaSegments',
      label: `Juntar tramos de ${labelKind}`,
      undo: () => applyMediaSegmentsState(kind, node, beforeSegs, beforeSel, prevEnd),
      redo: () => applyMediaSegmentsState(kind, node, afterSegs, beforeSel),
    });
    setStatus('Huecos entre tramos cerrados.');
  });

  dom.btnVideoChroma?.addEventListener('click', () => {
    const videoNode = getActiveTimelineVideoNode();
    if (!videoNode) return;
    void openMediaEditorForNode(videoNode);
  });

  document.addEventListener('pointerdown', (e) => {
    if (viewport.appMode !== 'pose') return;
    if (!e.target.closest('#anim-kf-menu')) {
      closeKeyframeContextMenu();
    }
    const inside =
      e.target.closest('#m3d-portal-layer') ||
      e.target.closest('#anim-kf-menu') ||
      e.target.closest('#anim-manager-popover') ||
      e.target.closest('#btn-anim-menu') ||
      e.target.closest('#anim-curve-popover') ||
      e.target.closest('#btn-tl-curve') ||
      e.target.closest('#anim-settings-popover') ||
      e.target.closest('#btn-tl-more');
    if (!inside) closeTimelineSubpopovers();
  });

  document.addEventListener('made3d:audio-peaks-ready', () => {
    if (viewport.appMode === 'pose' && !animState.timelineCollapsed) drawTimelineCanvas();
  });

  dom.animKfMenu?.addEventListener('contextmenu', (e) => e.preventDefault());

  if (dom.animTlResize && dom.animTimeline) {
    let resizeDrag = null;
    dom.animTlResize.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      dom.animTlResize.setPointerCapture(e.pointerId);
      const pt = clientToViewportPoint(e);
      const { minH, maxH, isMob90, isHoriz, safeBottom } = getTimelineHeightBounds();
      const renderedH = Math.round((dom.animTimeline.clientHeight || 0) - (isHoriz ? safeBottom : 0));
      const rawStartH = renderedH > 0
        ? renderedH
        : (isMob90 ? (animState.mobileTimelineHeight ?? 90) : animState.timelineHeight);
      const startH = Math.max(minH, Math.min(maxH, rawStartH));
      resizeDrag = { pointerId: e.pointerId, startY: pt.y, startH, isMob90 };
    });
    dom.animTlResize.addEventListener('pointermove', (e) => {
      if (!resizeDrag || e.pointerId !== resizeDrag.pointerId) return;
      const pt = clientToViewportPoint(e);
      const dy = resizeDrag.startY - pt.y;
      const { minH, maxH } = getTimelineHeightBounds();
      const nextH = Math.round(Math.max(minH, Math.min(maxH, resizeDrag.startH + dy)));
      if (resizeDrag.isMob90) animState.mobileTimelineHeight = nextH;
      else animState.timelineHeight = nextH;
      dom.animTimeline.style.setProperty('--anim-tl-height', `${nextH}px`);
      dom.animTimeline.classList.toggle('is-tl-compact', nextH <= 104);
      drawTimelineCanvas();
      syncTimelinePopoverBounds();
    });
    const endResize = (e) => {
      if (resizeDrag && e.pointerId === resizeDrag.pointerId) {
        resizeDrag = null;
      }
    };
    dom.animTlResize.addEventListener('pointerup', endResize);
    dom.animTlResize.addEventListener('pointercancel', endResize);
  }

  if (dom.animTlCanvas) {
    let tlDrag = null;
    let holdTimer = 0;
    let lastHoldOpenedAt = 0;
    const activePointers = new Map();
    let pinchState = null;

    const clearHoldTimer = () => {
      if (holdTimer) {
        clearTimeout(holdTimer);
        holdTimer = 0;
      }
    };

    dom.animTlCanvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      clearHoldTimer();
      if (tlDrag?.holdTriggered || performance.now() - lastHoldOpenedAt < 650) {
        return;
      }
      const [x, y] = clientToLocalPoint(dom.animTlCanvas, e);
      const isTouchCtx = Boolean(e.pointerType && e.pointerType !== 'mouse') || Boolean(e.sourceCapabilities?.firesTouchEvents);
      const clip = getEffectiveClipContext().clip;
      const hit = hitTestTimelineKeyframe(clip, x, y, isTouchCtx ? 22 : 16);
      openKeyframeContextMenu({ x, y, hit, clip });
    });

    dom.animTlCanvas.addEventListener('pointerdown', (e) => {
      if (e.button === 2) return;
      e.preventDefault();
      closeTimelineSubpopovers();
      clearHoldTimer();

      const [x, y] = clientToLocalPoint(dom.animTlCanvas, e);
      activePointers.set(e.pointerId, { x, y });

      try {
        dom.animTlCanvas.setPointerCapture(e.pointerId);
      } catch {}

      if (activePointers.size >= 2) {
        const pts = Array.from(activePointers.values());
        const dist = Math.max(12, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
        pinchState = { startDist: dist, startPxPerSec: animState.pxPerSec };
        tlDrag = null;
        return;
      }

      const isTouch = e.pointerType && e.pointerType !== 'mouse';
      const durHitTol = isTouch ? 24 : 14;
      const kfHitTol = isTouch ? 22 : 13;
      const dur = getActiveClipDuration();
      const xDur = timeToX(dur);
      const clipCtx = getEffectiveClipContext();
      const clip = clipCtx.clip;
      const { width: tlWidth } = getTimelineCanvasMetrics();

      if (timeline.playing) setTimelinePlaying(false);

      if (xDur > tlWidth + 24 && x >= tlWidth - 62 && y <= RULER_H + 6) {
        setTimelineTime(dur);
        return;
      }

      const inDurBadge = y <= RULER_H + 4 && Math.abs(x - xDur) <= Math.max(durHitTol, 28);
      if (inDurBadge) {
        tlDrag = {
          mode: 'duration',
          pointerId: e.pointerId,
          startX: x,
          startY: y,
          startDur: dur,
          before: clip ? clip.captureSnapshot() : null,
          holdTriggered: false,
        };
        return;
      }

      const sb = getMediaScrollbarGeometry();
      if (sb && x >= sb.railX - 8 && y >= sb.trackTop - 4 && y <= sb.trackTop + sb.trackH + 4) {
        const insideThumb = y >= sb.thumbY - 4 && y <= sb.thumbY + sb.thumbH + 4;
        const dragOffset = insideThumb ? y - sb.thumbY : sb.thumbH * 0.5;
        if (!insideThumb && sb.maxThumbY > 0) {
          const prog = Math.max(0, Math.min(1, (y - sb.trackTop - dragOffset) / sb.maxThumbY));
          setMediaScrollY(prog * sb.maxScroll);
          drawTimelineCanvas();
        }
        tlDrag = {
          mode: 'mediaScrollbar',
          pointerId: e.pointerId,
          dragOffset,
          moved: true,
          holdTriggered: false,
        };
        return;
      }

      // Priorizar clips y tiradores de recorte sobre la línea vertical de duración (xDur).
      const mediaHit = hitTestMediaSegment(x, y, isTouch ? 18 : 10);
      if (mediaHit) {
        const { kind, node, meta, seg, part } = mediaHit;
        const wasSelected =
          !animState.mediaBarHidden && getActiveMediaTrackKind() === kind && meta.selectedSegmentId === seg.id;
        animState.mediaBarHidden = false;
        setActiveMediaTrackKind(kind);
        if (kind === 'video') setActiveVideoNode(node);
        if (kind === 'audio') setActiveAudioNode(node);
        if (kind === 'image') setActiveImageNode(node);
        meta.selectedSegmentId = seg.id;
        const dragMode = part === 'trimStart' ? 'mediaTrimStart' : part === 'trimEnd' ? 'mediaTrimEnd' : 'mediaMove';
        const mediaList = getTimelineMediaNodesByKind(kind);
        if (part === 'trimStart' || part === 'trimEnd') {
          setActiveMediaTrim({ kind, node, segId: seg.id, part });
        } else {
          setActiveMediaTrim(null);
        }
        syncAnimationHeader();
        drawTimelineCanvas();
        tlDrag = {
          mode: dragMode,
          mediaKind: kind,
          pointerId: e.pointerId,
          pointerType: e.pointerType,
          mediaNode: node,
          segId: seg.id,
          wasSelected,
          startX: x,
          startY: y,
          startScrollY: getMediaScrollY(),
          startMediaRow: mediaList.indexOf(node),
          beforeMediaOrder: captureMediaTrackOrder(kind),
          reorderedMedia: false,
          origSegStart: seg.timelineStart,
          origSegEnd: getSegmentTimelineEnd(seg),
          prevTotalEnd: getMaxTimelineMediaEnd(),
          beforeSegments: cloneVideoSegments(meta.segments),
          moved: false,
          holdTriggered: false,
        };
        return;
      }

      const hit = hitTestTimelineKeyframe(clip, x, y, kfHitTol);
      if (hit && clip) {
        tlDrag = {
          mode: 'keyframe',
          pointerId: e.pointerId,
          pointerType: e.pointerType,
          startX: x,
          startY: y,
          origTime: hit.time,
          curTime: hit.time,
          properties: hit.filter ? [hit.filter] : null,
          // En "Ver todos los keyframes" cada keyframe pertenece a SU hueso, no al seleccionado.
          target: hit.target || clipCtx.filterTarget,
          owner: clipCtx.owner,
          clip,
          hit,
          moved: false,
          holdTriggered: false,
          before: clip.captureSnapshot(),
        };
        holdTimer = setTimeout(() => {
          if (!tlDrag || tlDrag.pointerId !== e.pointerId || tlDrag.moved) return;
          tlDrag.holdTriggered = true;
          lastHoldOpenedAt = performance.now();
          openKeyframeContextMenu({ x, y, hit: tlDrag.hit, clip: tlDrag.clip });
        }, LONG_PRESS_MS);
        return;
      }

      if (Math.abs(x - xDur) <= durHitTol) {
        tlDrag = {
          mode: 'duration',
          pointerId: e.pointerId,
          startX: x,
          startY: y,
          startDur: dur,
          before: clip ? clip.captureSnapshot() : null,
          holdTriggered: false,
        };
        return;
      }

      tlDrag = {
        mode: 'scrub',
        pointerId: e.pointerId,
        pointerType: e.pointerType,
        startX: x,
        startY: y,
        startTime: timeline.currentTime,
        startScrollY: getMediaScrollY(),
        canScrollMediaY: Boolean(sb && y > RULER_H),
        axisLock: null,
        moved: false,
        holdTriggered: false,
      };
      holdTimer = setTimeout(() => {
        if (!tlDrag || tlDrag.pointerId !== e.pointerId || tlDrag.moved) return;
        // En las pestañas de Audio / Vídeo / Imagen / Filtros no hay keyframes a la vista.
        if ((animState.tlTab || 'keys') !== 'keys') return;
        tlDrag.holdTriggered = true;
        lastHoldOpenedAt = performance.now();
        openKeyframeContextMenu({ x, y, hit: null, clip });
      }, LONG_PRESS_MS);
    });

    dom.animTlCanvas.addEventListener('pointermove', (e) => {
      const [x, y] = clientToLocalPoint(dom.animTlCanvas, e);

      if (activePointers.has(e.pointerId)) {
        activePointers.set(e.pointerId, { x, y });
      }
      if (pinchState && activePointers.size >= 2) {
        const pts = Array.from(activePointers.values());
        const dist = Math.max(12, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
        const nextPx = pinchState.startPxPerSec * (dist / pinchState.startDist);
        animState.pxPerSec = Math.max(MIN_PX_PER_SEC, Math.min(MAX_PX_PER_SEC, nextPx));
        drawTimelineCanvas();
        return;
      }

      if (!tlDrag) {
        const dur = getActiveClipDuration();
        const xDur = timeToX(dur);
        const sb = getMediaScrollbarGeometry();
        const overSb = Boolean(sb && x >= sb.railX - 8 && y >= sb.trackTop - 4 && y <= sb.trackTop + sb.trackH + 4);
        const overDurBadge = !overSb && y <= RULER_H + 4 && Math.abs(x - xDur) <= 24;
        const mediaHit = !overSb && !overDurBadge ? hitTestMediaSegment(x, y, 10) : null;
        const clip = getEffectiveClipContext().clip;
        const overKf = !overSb && !overDurBadge && !mediaHit && Boolean(hitTestTimelineKeyframe(clip, x, y, 14));
        const overDur = !overSb && (overDurBadge || (!mediaHit && !overKf && Math.abs(x - xDur) <= 14));
        const nextZone = overSb
          ? 'mediaScrollbar'
          : overDur
          ? 'duration'
          : mediaHit
          ? `${mediaHit.kind}-${mediaHit.part}`
          : overKf
          ? 'keyframe'
          : null;
        if (nextZone !== getTimelineCanvasMetrics().hoverZone) {
          setTimelineHoverZone(nextZone);
          dom.animTlCanvas.style.cursor =
            overSb
              ? 'ns-resize'
              : overDur || mediaHit?.part === 'trimStart' || mediaHit?.part === 'trimEnd'
              ? 'ew-resize'
              : mediaHit?.part === 'move' || overKf
              ? 'pointer'
              : 'grab';
          drawTimelineCanvas();
        }
        return;
      }

      if (e.pointerId !== tlDrag.pointerId || tlDrag.holdTriggered) return;
      const dx = x - tlDrag.startX;
      const dy = y - tlDrag.startY;
      const moveTol = (tlDrag.pointerType || e.pointerType) === 'mouse' ? LONG_PRESS_MOVE_PX : 14;
      if (Math.hypot(dx, dy) > moveTol) {
        tlDrag.moved = true;
        clearHoldTimer();
      }

      if (tlDrag.mode === 'mediaScrollbar') {
        const sb = getMediaScrollbarGeometry();
        if (sb && sb.maxThumbY > 0) {
          const prog = Math.max(0, Math.min(1, (y - sb.trackTop - tlDrag.dragOffset) / sb.maxThumbY));
          if (setMediaScrollY(prog * sb.maxScroll)) drawTimelineCanvas();
        }
        return;
      }

      if (tlDrag.mode === 'duration') {
        const rawDur = tlDrag.startDur + dx / animState.pxPerSec;
        let snapped;
        if (timeline.snap) {
          const { subStep } = getTimelineGridSteps(animState.pxPerSec);
          snapped = Math.max(0.2, Math.round(Math.round(rawDur / subStep) * subStep * 1000) / 1000);
        } else {
          snapped = Math.max(0.2, Math.round(rawDur * 100) / 100);
        }
        if (timeline.currentClip) {
          timeline.currentClip.duration = snapped;
        } else {
          timeline.defaultDuration = snapped;
        }
        syncAnimationHeader();
        drawTimelineCanvas();
      } else if (
        tlDrag.mode === 'mediaTrimStart' ||
        tlDrag.mode === 'mediaTrimEnd' ||
        tlDrag.mode === 'mediaMove'
      ) {
        if (!tlDrag.moved) return;
        const kind = tlDrag.mediaKind;
        const meta = getMediaMeta(kind, tlDrag.mediaNode);
        if (!meta) return;
        const dtSec = dx / animState.pxPerSec;
        const baseSegs = tlDrag.beforeSegments;
        if (tlDrag.mode === 'mediaTrimStart') {
          setActiveMediaDropRow(null);
          const rawStart = timeline.snap ? snapTimelineTime(tlDrag.origSegStart + dtSec) : tlDrag.origSegStart + dtSec;
          const obstacles = getOtherSegmentsInSameLane(kind, tlDrag.mediaNode);
          const nextStart = clampTrimStartAgainstObstacles(tlDrag.origSegStart, rawStart, obstacles);
          meta.segments =
            kind === 'image'
              ? trimImageSegmentStart(baseSegs, tlDrag.segId, nextStart)
              : trimVideoSegmentStart(baseSegs, tlDrag.segId, nextStart);
        } else if (tlDrag.mode === 'mediaTrimEnd') {
          setActiveMediaDropRow(null);
          const rawEnd = timeline.snap ? snapTimelineTime(tlDrag.origSegEnd + dtSec) : tlDrag.origSegEnd + dtSec;
          const obstacles = getOtherSegmentsInSameLane(kind, tlDrag.mediaNode);
          const nextEnd = clampTrimEndAgainstObstacles(tlDrag.origSegEnd, rawEnd, obstacles);
          meta.segments =
            kind === 'image'
              ? trimImageSegmentEnd(baseSegs, tlDrag.segId, nextEnd)
              : trimVideoSegmentEnd(baseSegs, tlDrag.segId, nextEnd, meta.duration || Infinity);
        } else {
          // Arrastrar horizontalmente mueve en el tiempo; verticalmente comparte carril (si no solapa) o reordena.
          setActiveMediaDragNode(tlDrag.mediaNode);
          const rawStart = timeline.snap ? snapTimelineTime(tlDrag.origSegStart + dtSec) : tlDrag.origSegStart + dtSec;
          let candidateSegs = moveVideoSegment(baseSegs, tlDrag.segId, rawStart);

          const layout = getVideoTimelineLayout();
          const rowsKey = kind === 'video' ? 'videoRows' : kind === 'image' ? 'imageRows' : 'audioRows';
          const topKey = kind === 'video' ? 'videoTop' : kind === 'image' ? 'imageTop' : 'audioTop';
          const rowHKey = kind === 'video' ? 'videoRowH' : kind === 'image' ? 'imageRowH' : 'audioRowH';
          const rows = layout[rowsKey] || [];
          const metaKey = getMediaMetaKey(kind);
          let dropHighlight = null;

          if (rows.length > 1) {
            const rowH = Math.max(24, layout[rowHKey] || 30);
            const tlH = getTimelineCanvasMetrics().height || 140;
            if (layout.mediaMaxScroll > 2) {
              if (y > tlH - 18) setMediaScrollY(getMediaScrollY() + 10);
              else if (y < RULER_H + 18) setMediaScrollY(getMediaScrollY() - 10);
            }
            const updatedLayout = getVideoTimelineLayout();
            const updatedRows = updatedLayout[rowsKey] || rows;
            const targetIdx = Math.max(
              0,
              Math.min(
                updatedRows.length - 1,
                Math.floor((y - updatedLayout[topKey]) / Math.max(1, rowH))
              )
            );
            const targetRow = updatedRows[targetIdx];
            const isOwnRow = targetRow && Array.isArray(targetRow.nodes) && targetRow.nodes.includes(tlDrag.mediaNode);
            if (targetRow && !isOwnRow) {
              const otherNodes = (targetRow.nodes || []).filter((n) => n && n !== tlDrag.mediaNode);
              const canShare = otherNodes.every(
                (other) => !segmentsOverlapInTime(candidateSegs, other.userData?.[metaKey]?.segments || [])
              );
              if (canShare) {
                if (assignMediaNodeToLane(kind, tlDrag.mediaNode, targetRow.lane, candidateSegs)) {
                  tlDrag.reorderedMedia = true;
                  dropHighlight = { kind, lane: targetRow.lane, canShare: true };
                }
              } else {
                const anySharedLane = updatedRows.some((r) => (r.nodes?.length || 0) > 1);
                if (!anySharedLane && reorderMediaTrackNode(kind, tlDrag.mediaNode, targetIdx)) {
                  tlDrag.reorderedMedia = true;
                }
              }
            } else if (targetRow && isOwnRow && (targetRow.nodes?.length || 0) > 1) {
              // Mantener sin solapamiento dentro del carril compartido
              const obstacles = getOtherSegmentsInSameLane(kind, tlDrag.mediaNode, targetRow.lane);
              const clampedStart = clampMoveStartAgainstObstacles(
                tlDrag.origSegStart,
                tlDrag.origSegEnd,
                rawStart,
                obstacles
              );
              candidateSegs = moveVideoSegment(baseSegs, tlDrag.segId, clampedStart);
            }
          } else {
            const obstacles = getOtherSegmentsInSameLane(kind, tlDrag.mediaNode);
            if (obstacles.length) {
              const clampedStart = clampMoveStartAgainstObstacles(
                tlDrag.origSegStart,
                tlDrag.origSegEnd,
                rawStart,
                obstacles
              );
              candidateSegs = moveVideoSegment(baseSegs, tlDrag.segId, clampedStart);
            }
          }
          setActiveMediaDropRow(dropHighlight);
          meta.segments = candidateSegs;
        }
        syncMediaTimelineDurationAfterEdit(tlDrag.mediaNode, tlDrag.prevTotalEnd);
        if (kind === 'video' || kind === 'image') {
          syncAllVideoMediaFrames(tlDrag.mediaNode, timeline.currentTime, false);
        }
        syncAnimationHeader();
        drawTimelineCanvas();
      } else if (tlDrag.mode === 'mediaScroll') {
        if (setMediaScrollY((tlDrag.startScrollY || 0) - dy)) drawTimelineCanvas();
      } else if (tlDrag.mode === 'keyframe' && tlDrag.clip) {
        if (!tlDrag.moved) return;
        const rawT = tlDrag.origTime + dx / animState.pxPerSec;
        const nextT = Math.min(Math.max(0, getActiveClipDuration()), snapTimelineTime(rawT));
        if (Math.abs(nextT - tlDrag.curTime) > 1e-4) {
          tlDrag.clip.previewMoveKeyframe(tlDrag.before, tlDrag.origTime, nextT, {
            properties: tlDrag.properties,
            target: tlDrag.target,
            owner: tlDrag.owner,
            eps: timeline.keyframeHitEps,
          });
          tlDrag.curTime = nextT;
          evaluateActiveAnimationsAt(timeline.currentTime);
          syncAnimationHeader();
          drawTimelineCanvas();
        }
      } else if (tlDrag.mode === 'scrub') {
        if (!tlDrag.moved) return;
        if (tlDrag.canScrollMediaY && !tlDrag.axisLock) {
          if (Math.abs(dy) > Math.abs(dx) * 1.15) tlDrag.axisLock = 'scrollY';
          else tlDrag.axisLock = 'scrub';
        }
        if (tlDrag.axisLock === 'scrollY') {
          if (setMediaScrollY((tlDrag.startScrollY || 0) - dy)) drawTimelineCanvas();
          return;
        }
        const rawT = tlDrag.startTime - dx / animState.pxPerSec;
        setTimelineTime(Math.max(0, rawT));
      }
    });

    const endTlDrag = (e) => {
      activePointers.delete(e.pointerId);
      if (activePointers.size < 2) pinchState = null;

      if (!tlDrag || e.pointerId !== tlDrag.pointerId) return;
      clearHoldTimer();
      const finished = tlDrag;
      tlDrag = null;
      setActiveMediaTrim(null);
      setActiveMediaDragNode(null);
      setActiveMediaDropRow(null);

      if (finished.holdTriggered) return;

      // Tocar un espacio vacío (sin arrastrar) deselecciona audio / vídeo / filtros.
      if (finished.mode === 'scrub' && !finished.moved) {
        animState.mediaBarHidden = true;
        document.dispatchEvent(new CustomEvent('tl-deselect'));
      }

      if (finished.mode === 'duration') {
        const finalDur = getActiveClipDuration();
        if (timeline.currentTime > finalDur) {
          timeline.currentTime = finalDur;
          evaluateActiveAnimationsAt(timeline.currentTime);
        }
        if (timeline.currentClip && finished.before && Math.abs(finalDur - finished.startDur) > 1e-3) {
          history.push({
            type: 'animClip',
            clip: timeline.currentClip,
            owner: getClipOwner(timeline.currentClip),
            before: finished.before,
            after: timeline.currentClip.captureSnapshot(),
            label: 'Duración animación',
          });
        }
        syncAnimationHeader();
        drawTimelineCanvas();
      } else if (
        finished.mode === 'mediaTrimStart' ||
        finished.mode === 'mediaTrimEnd' ||
        finished.mode === 'mediaMove'
      ) {
        const kind = finished.mediaKind;
        const meta = getMediaMeta(kind, finished.mediaNode);
        // Un toque (sin arrastrar) sobre el tramo ya seleccionado lo deselecciona.
        if (!finished.moved && finished.wasSelected) animState.mediaBarHidden = true;
        if (meta && finished.moved) {
          const afterSegs = cloneVideoSegments(meta.segments);
          const selId = meta.selectedSegmentId;
          const nextEnd = getMaxTimelineMediaEnd();
          const beforeOrder = finished.beforeMediaOrder;
          const afterOrder = finished.reorderedMedia ? captureMediaTrackOrder(kind) : null;
          const label =
            kind === 'audio'
              ? (finished.reorderedMedia ? 'Reordenar pista de audio' : finished.mode === 'mediaMove' ? 'Mover tramo de audio' : 'Recortar audio')
              : kind === 'image'
              ? (finished.reorderedMedia ? 'Reordenar imagen' : finished.mode === 'mediaMove' ? 'Mover tramo de imagen' : 'Duración de imagen')
              : (finished.reorderedMedia ? 'Reordenar pista de video' : finished.mode === 'mediaMove' ? 'Mover tramo de video' : 'Recortar video');
          history.push({
            type: 'mediaSegments',
            label,
            undo: () => {
              if (beforeOrder && afterOrder) restoreMediaTrackOrder(beforeOrder);
              applyMediaSegmentsState(kind, finished.mediaNode, finished.beforeSegments, selId, finished.prevTotalEnd);
            },
            redo: () => {
              if (beforeOrder && afterOrder) restoreMediaTrackOrder(afterOrder);
              applyMediaSegmentsState(kind, finished.mediaNode, afterSegs, selId, nextEnd);
            },
          });
          if (kind === 'video') {
            const vidEnd = Math.max(0.2, getVideoMediaTotalEnd(meta));
            const sampleCount = Math.min(18, Math.max(4, Math.ceil(vidEnd * 1.5)));
            const times = Array.from({ length: sampleCount }, (_, i) => (i / sampleCount) * (meta.duration || vidEnd));
            requestVideoFilmstripThumbnails(finished.mediaNode, times, () => drawTimelineCanvas());
          }
        }
        syncAnimationHeader();
        drawTimelineCanvas();
      } else if (finished.mode === 'keyframe' && finished.clip && finished.before) {
        if (!finished.moved) {
          setTimelineTime(finished.origTime);
        } else if (Math.abs(finished.curTime - finished.origTime) > 1e-3) {
          finished.clip.commitMoveKeyframe(
            finished.before,
            finished.origTime,
            finished.curTime,
            {
              properties: finished.properties,
              target: finished.target,
              owner: finished.owner,
              eps: timeline.keyframeHitEps,
              mergeEps: 0.025,
            }
          );
          evaluateActiveAnimationsAt(timeline.currentTime);
          syncAnimationHeader();
          drawTimelineCanvas();
          history.push({
            type: 'animClip',
            clip: finished.clip,
            owner: getClipOwner(finished.clip),
            before: finished.before,
            after: finished.clip.captureSnapshot(),
            label: 'Mover keyframe',
          });
        } else {
          finished.clip.restoreSnapshot(finished.before);
          evaluateActiveAnimationsAt(timeline.currentTime);
          drawTimelineCanvas();
        }
      }
      renderAnimationManagerList();
    };

    dom.animTlCanvas.addEventListener('pointerup', endTlDrag);
    dom.animTlCanvas.addEventListener('pointercancel', endTlDrag);

    dom.animTlCanvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        closeKeyframeContextMenu();
        const sb = getMediaScrollbarGeometry();
        if (sb && !e.shiftKey && !e.ctrlKey && !e.metaKey && Math.abs(e.deltaY) >= Math.abs(e.deltaX)) {
          if (setMediaScrollY(getMediaScrollY() + e.deltaY)) drawTimelineCanvas();
          return;
        }
        if (!e.shiftKey && Math.abs(e.deltaY) >= Math.abs(e.deltaX)) {
          const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
          animState.pxPerSec = Math.max(MIN_PX_PER_SEC, Math.min(MAX_PX_PER_SEC, animState.pxPerSec * factor));
          drawTimelineCanvas();
        } else {
          const deltaSec = (e.deltaX || e.deltaY) / animState.pxPerSec;
          setTimelineTime(timeline.currentTime + deltaSec);
        }
      },
      { passive: false }
    );
  }

  if (dom.animTlTrackWrap && typeof ResizeObserver !== 'undefined') {
    let roRaf = 0;
    _ro = new ResizeObserver(() => {
      if (viewport.appMode !== 'pose' || animState.timelineCollapsed || roRaf) return;
      roRaf = requestAnimationFrame(() => {
        roRaf = 0;
        if (viewport.appMode === 'pose' && !animState.timelineCollapsed) {
          drawTimelineCanvas();
          syncTimelinePopoverBounds();
        }
      });
    });
    _ro.observe(dom.animTlTrackWrap);
  }

  if (viewport.scene && !sceneStore.mixer) {
    sceneStore.mixer = new AnimationMixer(viewport.scene);
  }
}

export function bindAnimationUI() {
  if (_bound) return;
  _bound = true;
  if (viewport.scene && !sceneStore.mixer) {
    sceneStore.mixer = new AnimationMixer(viewport.scene);
  }
  registerLazyPanelBinder('animation', bindAnimationModeDom);
  bindAnimationModeDom();
}
