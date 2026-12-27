import { isCssLandscape90, getLogicalViewportSize } from '../../made3d.module.js';
import { dom, setStatus } from '../dom.js';
import { AnimationClip } from '../../src/animation/AnimationClip.js';
import { viewport, sceneStore, cameraView, timeline, animState } from '../store.js';
import { syncRangeVisual } from '../ui/rangeControls.js';
import { isTypingPreviewProtectingBlur } from '../ui/typingPreview.js';
import {
  RULER_H,
  TL_MIN_H,
  VIDEO_ROW_H,
  AUDIO_ROW_H,
  IMAGE_ROW_H,
  KEY_LANE_H,
  PENCIL_SVG,
  TRASH_SVG,
  _uiHooks,
  animUiState,
  getEffectiveClipContext,
  getTimelineRows,
  formatTickNumber,
  formatDurationNumber,
  getTimelineGridSteps,
} from './constants.js';
import {
  findActiveVideoMediaNode,
  findActiveImageMediaNode,
  collectSceneVideoNodes,
  collectSceneImageNodes,
  ensureImageMediaSegments,
  getMediaRuntime,
  requestVideoFilmstripThumbnails,
  getCachedVideoThumbnail,
} from '../media/videoRuntime.js';
import {
  findLinkedAudioNode,
  findActiveAudioMediaNode,
  getAudioMediaPeakSlice,
  collectSceneAudioNodes,
} from '../media/audioRuntime.js';
import {
  getSegmentTimelineEnd,
  getSegmentSpeed,
  getVideoMediaTotalEnd,
  evaluateVideoSegmentAt,
  MIN_VIDEO_SEGMENT_DURATION,
} from '../media/videoSegments.js';
import {
  snapTimelineTime,
  getObjectClips,
  getClipOwner,
  getAllSceneClips,
  selectClip,
  renameClip,
  deleteClip,
  getActiveClipDuration,
} from './playback.js';
import {
  getClipKeyframeTimes,
  isPlayheadOnKeyframe,
  getClipInterpolation,
  removeKeyframeAt,
  copyKeyframeFromTimeline,
  pasteKeyframeAtCurrentTime,
} from './keyframes.js';

let _tlCtx = null;
let _tlWidth = 0;
let _tlHeight = 0;
let _tlDpr = 1;
let _tlHoverZone = null; // 'duration' | 'keyframe' | null
let _activeMediaTrim = null; // { kind, node, segId, part: 'trimStart' | 'trimEnd' } | null
let _activeMediaDragNode = null;
let _activeMediaDropRow = null; // { kind, lane, canShare } | null

export function getTimelineCanvasMetrics() {
  return {
    width: _tlWidth,
    height: _tlHeight,
    hoverZone: _tlHoverZone,
  };
}

export function setTimelineHoverZone(zone) {
  _tlHoverZone = zone;
}

export function setActiveMediaTrim(info) {
  _activeMediaTrim = info || null;
}

export function setActiveMediaDragNode(node) {
  _activeMediaDragNode = node || null;
}

export function setActiveAudioDragNode(node) {
  setActiveMediaDragNode(node);
}

export function setActiveMediaDropRow(info) {
  _activeMediaDropRow = info || null;
}

export function timeToX(t) {
  return _tlWidth * 0.5 + (t - timeline.currentTime) * animState.pxPerSec;
}

export function xToTime(x) {
  return timeline.currentTime + (x - _tlWidth * 0.5) / animState.pxPerSec;
}

let _activeMediaTrackKind = 'video';
let _mediaScrollY = 0;
let _lastMediaMaxScroll = 0;
let _lastMediaScrollTab = '';
// Última selección con la que se acomodó la lista de "Ver todos los keyframes".
let _laneSelSeen;

// Vuelve a acomodar la lista al hueso seleccionado (p. ej. al encender "Ver todos los keyframes").
export function resetAllKeysAutoScroll() {
  _laneSelSeen = undefined;
  _mediaScrollY = 0;
}

// Un carril por hueso/objeto que tenga keyframes en el clip, en el orden de la jerarquía del modelo.
function collectKeyLanes(clip, owner, onlyKeyed = true) {
  if (!clip || !Array.isArray(clip.tracks)) return [];
  const found = new Set();
  for (const tr of clip.tracks) {
    if (!tr?.times?.length) continue;
    const obj = tr.target || AnimationClip.resolveTrackTarget(tr, owner)?.object || null;
    if (obj) found.add(obj);
  }
  if (!found.size && onlyKeyed) return [];
  const ordered = [];
  const seen = new Set();
  const visit = (node, depth = 0) => {
    if (!node || seen.has(node) || depth > 256) return;
    seen.add(node);
    if (found.has(node) || (!onlyKeyed && (node.isBone || node === owner))) ordered.push(node);
    for (const ch of node.children || []) visit(ch, depth + 1);
  };
  visit(owner);
  for (const o of found) if (!ordered.includes(o)) ordered.push(o);
  return ordered.map((target) => ({ target, name: target.name || `Obj_${target.id}` }));
}

export function setActiveMediaTrackKind(kind) {
  if (kind === 'audio' || kind === 'image' || kind === 'video') {
    _activeMediaTrackKind = kind;
  } else {
    _activeMediaTrackKind = 'video';
  }
}

export function getActiveMediaTrackKind() {
  return _activeMediaTrackKind;
}

export function getMediaScrollY() {
  return _mediaScrollY;
}

export function setMediaScrollY(nextY) {
  const clamped = Math.max(0, Math.min(_lastMediaMaxScroll, Number(nextY) || 0));
  if (Math.abs(clamped - _mediaScrollY) < 0.25) return false;
  _mediaScrollY = clamped;
  return true;
}

export function getMediaScrollbarGeometry(canvasWidth = _tlWidth, canvasHeight = _tlHeight) {
  const layout = getVideoTimelineLayout(canvasHeight);
  if (!layout.mediaMaxScroll || layout.mediaMaxScroll <= 2) return null;
  const trackTop = RULER_H + 4;
  const trackBottom = Math.max(trackTop + 12, canvasHeight - 4);
  const trackH = trackBottom - trackTop;
  const contentH = Math.max(layout.mediaViewportH + layout.mediaMaxScroll, 1);
  const thumbH = Math.max(22, Math.min(trackH, Math.round(trackH * (layout.mediaViewportH / contentH))));
  const maxThumbY = Math.max(0, trackH - thumbH);
  const progress = Math.max(0, Math.min(1, _mediaScrollY / layout.mediaMaxScroll));
  const thumbY = trackTop + progress * maxThumbY;
  const railW = 10;
  const railX = Math.max(0, canvasWidth - railW - 2);
  return {
    railX,
    railW,
    trackTop,
    trackH,
    thumbY,
    thumbH,
    maxThumbY,
    maxScroll: layout.mediaMaxScroll,
  };
}

function stripExtLower(str) {
  return String(str || '').trim().replace(/\.[^.]+$/, '').toLowerCase();
}

function findLinkedVideoNodeForAudio(audioNode, roots = []) {
  const am = audioNode?.userData?.audioMedia;
  if (!am) return null;
  const targetName = am.linkedVideoName || '';
  const aBase = stripExtLower(am.name || audioNode.name);
  let fallbackByName = null;
  const visit = (node) => {
    if (!node) return null;
    if (node.userData?.videoMedia) {
      const vm = node.userData.videoMedia;
      if (targetName && (vm.name === targetName || node.name === targetName)) {
        return node;
      }
      if (!fallbackByName && aBase) {
        const vBase = stripExtLower(vm.name || node.name);
        if (vBase && (aBase === vBase || aBase === `${vBase} (audio)`)) {
          fallbackByName = node;
        }
      }
    }
    if (Array.isArray(node.children)) {
      for (const ch of node.children) {
        const hit = visit(ch);
        if (hit) return hit;
      }
    }
    return null;
  };
  for (const r of roots || []) {
    const hit = visit(r);
    if (hit) return hit;
  }
  return fallbackByName;
}

// Varios audios pueden convivir (y sonar a la vez). Cuando tocas el tramo de otra
// pista de audio, esa pista pasa a ser la "activa" para la barra y la ventana de edición.
let _videoOverride = null;
let _videoOverrideSel = null;
let _audioOverride = null;
let _audioOverrideSel = null;
let _imageOverride = null;
let _imageOverrideSel = null;

export function setActiveVideoNode(node) {
  _videoOverride = node?.userData?.videoMedia ? node : null;
  _videoOverrideSel = sceneStore.selected || null;
}

export function setActiveAudioNode(node) {
  _audioOverride = node?.userData?.audioMedia ? node : null;
  _audioOverrideSel = sceneStore.selected || null;
}

export function setActiveImageNode(node) {
  _imageOverride = node?.userData?.imageMedia ? node : null;
  _imageOverrideSel = sceneStore.selected || null;
}

function getMediaMetaKeyForKind(kind) {
  if (kind === 'video') return 'videoMedia';
  if (kind === 'image') return 'imageMedia';
  return 'audioMedia';
}

function sortNodesByMediaLane(nodes, metaKey) {
  return nodes
    .map((node, idx) => ({
      node,
      idx,
      lane: Number.isFinite(Number(node?.userData?.[metaKey]?.lane))
        ? Number(node.userData[metaKey].lane)
        : idx,
    }))
    .sort((a, b) => (a.lane !== b.lane ? a.lane - b.lane : a.idx - b.idx))
    .map((entry) => entry.node);
}

// Todas las pistas de vídeo de la escena, ordenadas por su fila (`videoMedia.lane`) si existe.
export function getTimelineVideoNodes() {
  return sortNodesByMediaLane(collectSceneVideoNodes(sceneStore.userObjects), 'videoMedia');
}

// Todas las pistas de audio de la escena, ordenadas por su fila (`audioMedia.lane`) si existe.
export function getTimelineAudioNodes() {
  return sortNodesByMediaLane(collectSceneAudioNodes(sceneStore.userObjects), 'audioMedia');
}

// Todas las imágenes de la escena, ordenadas por su fila (`imageMedia.lane`) si existe.
export function getTimelineImageNodes() {
  const nodes = collectSceneImageNodes(sceneStore.userObjects);
  for (const n of nodes) ensureImageMediaSegments(n.userData.imageMedia);
  return sortNodesByMediaLane(nodes, 'imageMedia');
}

export function getTimelineMediaNodesByKind(kind) {
  if (kind === 'video') return getTimelineVideoNodes();
  if (kind === 'image') return getTimelineImageNodes();
  return getTimelineAudioNodes();
}

export function captureMediaTrackOrder(kind) {
  const metaKey = getMediaMetaKeyForKind(kind);
  return getTimelineMediaNodesByKind(kind).map((node) => ({
    kind,
    metaKey,
    node,
    lane: node.userData?.[metaKey]?.lane,
  }));
}

export function restoreMediaTrackOrder(order) {
  if (!Array.isArray(order)) return;
  for (const item of order) {
    const metaKey = item?.metaKey || getMediaMetaKeyForKind(item?.kind);
    const meta = item?.node?.userData?.[metaKey];
    if (!meta) continue;
    if (Number.isFinite(Number(item.lane))) meta.lane = Number(item.lane);
    else delete meta.lane;
  }
}

export function segmentsOverlapInTime(segsA = [], segsB = [], eps = 0.005) {
  const listA = Array.isArray(segsA) ? segsA : [];
  const listB = Array.isArray(segsB) ? segsB : [];
  for (const a of listA) {
    const a0 = Number(a?.timelineStart) || 0;
    const a1 = getSegmentTimelineEnd(a);
    if (a1 <= a0 + eps) continue;
    for (const b of listB) {
      const b0 = Number(b?.timelineStart) || 0;
      const b1 = getSegmentTimelineEnd(b);
      if (b1 <= b0 + eps) continue;
      if (a0 < b1 - eps && b0 < a1 - eps) return true;
    }
  }
  return false;
}

function getNodeMediaSegments(node, metaKey) {
  return Array.isArray(node?.userData?.[metaKey]?.segments) ? node.userData[metaKey].segments : [];
}

function canNodeJoinLaneNodes(node, laneNodes, metaKey, candidateSegments = null) {
  const segs = candidateSegments ?? getNodeMediaSegments(node, metaKey);
  for (const other of laneNodes) {
    if (!other || other === node) continue;
    if (segmentsOverlapInTime(segs, getNodeMediaSegments(other, metaKey))) {
      return false;
    }
  }
  return true;
}

function groupMediaNodesIntoLanes(nodes, metaKey) {
  const groups = [];
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    const rawLane = node?.userData?.[metaKey]?.lane;
    const hasExplicitLane = rawLane !== undefined && rawLane !== null && Number.isFinite(Number(rawLane));
    if (hasExplicitLane) {
      const laneNum = Math.round(Number(rawLane));
      const existing = groups.find((g) => g.explicit && g.lane === laneNum);
      if (existing && canNodeJoinLaneNodes(node, existing.nodes, metaKey)) {
        existing.nodes.push(node);
        continue;
      }
      groups.push({
        lane: laneNum,
        explicit: true,
        nodes: [node],
      });
    } else {
      groups.push({
        lane: null,
        explicit: false,
        nodes: [node],
      });
    }
  }
  // Assign stable numeric lane indices for any unassigned groups (never colliding with explicit ones)
  const used = new Set(groups.filter((g) => g.explicit).map((g) => g.lane));
  let nextLane = 0;
  for (const g of groups) {
    if (g.lane === null) {
      while (used.has(nextLane)) nextLane++;
      g.lane = nextLane;
      used.add(nextLane);
    }
  }
  groups.sort((a, b) => a.lane - b.lane);
  return groups;
}

export function getMediaLaneGroupsByKind(kind) {
  const metaKey = getMediaMetaKeyForKind(kind);
  return groupMediaNodesIntoLanes(getTimelineMediaNodesByKind(kind), metaKey);
}

export function getOtherSegmentsInSameLane(kind, node, laneOverride = null) {
  const metaKey = getMediaMetaKeyForKind(kind);
  if (!node?.userData?.[metaKey]) return [];
  const groups = getMediaLaneGroupsByKind(kind);
  const group =
    laneOverride !== null
      ? groups.find((g) => g.lane === laneOverride)
      : groups.find((g) => g.nodes.includes(node));
  if (!group) return [];
  const out = [];
  for (const other of group.nodes) {
    if (other === node) continue;
    for (const seg of getNodeMediaSegments(other, metaKey)) {
      out.push({
        start: Number(seg?.timelineStart) || 0,
        end: getSegmentTimelineEnd(seg),
      });
    }
  }
  return out.sort((a, b) => a.start - b.start);
}

export function assignMediaNodeToLane(kind, node, targetLane, candidateSegments = null) {
  const metaKey = getMediaMetaKeyForKind(kind);
  const meta = node?.userData?.[metaKey];
  if (!meta) return false;
  const laneNum = Math.round(Number(targetLane));
  if (!Number.isFinite(laneNum) || laneNum < 0) return false;
  const groups = getMediaLaneGroupsByKind(kind);
  const targetGroup = groups.find((g) => g.lane === laneNum);
  if (targetGroup && !canNodeJoinLaneNodes(node, targetGroup.nodes, metaKey, candidateSegments)) {
    return false;
  }
  // Ensure other nodes already occupying implicit lanes get concrete lane numbers so sharing persists
  for (const g of groups) {
    for (const n of g.nodes) {
      if (n !== node && n?.userData?.[metaKey]) {
        n.userData[metaKey].lane = g.lane;
      }
    }
  }
  meta.lane = laneNum;
  return true;
}

export function findFreeLaneForMediaNode(kind, node, candidateSegments = null) {
  const metaKey = getMediaMetaKeyForKind(kind);
  const groups = getMediaLaneGroupsByKind(kind);
  for (const g of groups) {
    if (canNodeJoinLaneNodes(node, g.nodes, metaKey, candidateSegments)) {
      return g.lane;
    }
  }
  let maxLane = -1;
  for (const g of groups) if (g.lane > maxLane) maxLane = g.lane;
  return maxLane + 1;
}

export function reorderMediaTrackNode(kind, node, targetIndex) {
  const metaKey = getMediaMetaKeyForKind(kind);
  if (!node?.userData?.[metaKey]) return false;
  const list = getTimelineMediaNodesByKind(kind);
  const fromIdx = list.indexOf(node);
  if (fromIdx < 0 || list.length < 2) return false;
  const clampedTarget = Math.max(0, Math.min(list.length - 1, Math.round(targetIndex)));
  if (clampedTarget === fromIdx) return false;
  const [moved] = list.splice(fromIdx, 1);
  list.splice(clampedTarget, 0, moved);
  for (let i = 0; i < list.length; i++) {
    if (list[i]?.userData?.[metaKey]) {
      list[i].userData[metaKey].lane = i;
    }
  }
  return true;
}

export function captureAudioTrackOrder() {
  return captureMediaTrackOrder('audio');
}

export function restoreAudioTrackOrder(order) {
  restoreMediaTrackOrder(order);
}

export function reorderAudioTrackNode(node, targetIndex) {
  return reorderMediaTrackNode('audio', node, targetIndex);
}

// Fin más lejano entre TODOS los videos, audios e imágenes (para la duración de la línea de tiempo).
export function getAllMediaTimelineEnd() {
  let end = 0;
  for (const n of getTimelineVideoNodes()) {
    end = Math.max(end, getVideoMediaTotalEnd(n.userData.videoMedia));
  }
  for (const n of getTimelineAudioNodes()) {
    end = Math.max(end, getVideoMediaTotalEnd(n.userData.audioMedia));
  }
  for (const n of getTimelineImageNodes()) {
    end = Math.max(end, getVideoMediaTotalEnd(n.userData.imageMedia));
  }
  return end;
}

export function getActiveTimelineMediaNodes() {
  const sel = sceneStore.selected;
  let videoNode = null;
  let audioNode = null;
  let imageNode = null;

  if (sel?.userData?.videoMedia) {
    videoNode = sel;
    audioNode =
      findLinkedAudioNode(sel, sceneStore.userObjects) ||
      findActiveAudioMediaNode(sel, sceneStore.userObjects);
  } else if (sel?.userData?.audioMedia) {
    audioNode = sel;
    videoNode = findLinkedVideoNodeForAudio(sel, sceneStore.userObjects);
  } else if (sel?.userData?.imageMedia) {
    imageNode = sel;
    ensureImageMediaSegments(imageNode.userData.imageMedia);
  } else if (!sel) {
    videoNode = findActiveVideoMediaNode(null, sceneStore.userObjects);
    audioNode = videoNode
      ? findLinkedAudioNode(videoNode, sceneStore.userObjects) ||
        findActiveAudioMediaNode(null, sceneStore.userObjects)
      : findActiveAudioMediaNode(null, sceneStore.userObjects);
    imageNode = findActiveImageMediaNode(null, sceneStore.userObjects);
    if (imageNode?.userData?.imageMedia) ensureImageMediaSegments(imageNode.userData.imageMedia);
  }

  if (_videoOverride) {
    const stillThere =
      _videoOverrideSel === (sel || null) && collectSceneVideoNodes(sceneStore.userObjects).includes(_videoOverride);
    if (stillThere) {
      videoNode = _videoOverride;
    } else {
      _videoOverride = null;
      _videoOverrideSel = null;
    }
  }

  if (audioNode && _audioOverride) {
    const stillThere =
      _audioOverrideSel === (sel || null) && collectSceneAudioNodes(sceneStore.userObjects).includes(_audioOverride);
    if (stillThere) {
      audioNode = _audioOverride;
      if (sel?.userData?.audioMedia) videoNode = findLinkedVideoNodeForAudio(audioNode, sceneStore.userObjects);
    } else {
      _audioOverride = null;
      _audioOverrideSel = null;
    }
  }

  if (_imageOverride) {
    const stillThere =
      _imageOverrideSel === (sel || null) && collectSceneImageNodes(sceneStore.userObjects).includes(_imageOverride);
    if (stillThere) {
      imageNode = _imageOverride;
      ensureImageMediaSegments(imageNode.userData.imageMedia);
    } else {
      _imageOverride = null;
      _imageOverrideSel = null;
    }
  }

  let activeKind = null;
  if (_activeMediaTrackKind === 'image' && imageNode) {
    activeKind = 'image';
  } else if (videoNode && audioNode) {
    activeKind = _activeMediaTrackKind === 'audio' ? 'audio' : 'video';
  } else if (videoNode) {
    activeKind = 'video';
  } else if (audioNode) {
    activeKind = 'audio';
  } else if (imageNode) {
    activeKind = 'image';
  }

  return { videoNode, audioNode, imageNode, activeKind };
}

export function getActiveTimelineVideoNode() {
  return getActiveTimelineMediaNodes().videoNode;
}

export function getActiveTimelineAudioNode() {
  return getActiveTimelineMediaNodes().audioNode;
}

export function getActiveTimelineImageNode() {
  return getActiveTimelineMediaNodes().imageNode;
}

// Agarraderas de recorte, iguales a las de los filtros: franja ancha de color con rayitas oscuras.
// Cuando se está recortando (o pasando por encima en audio), la agarradera activa se ilumina en amarillo.
function drawMediaHandles(ctx, sx0, sx1, laneY, laneH, color, opts = null) {
  const segW = sx1 - sx0;
  const hw = Math.min(14, Math.max(8, segW * 0.34));
  const leftActive = Boolean(opts?.leftActive);
  const rightActive = Boolean(opts?.rightActive);
  const leftHover = Boolean(opts?.leftHover);
  const rightHover = Boolean(opts?.rightHover);
  const leftColor = leftActive ? '#facc15' : leftHover ? '#fde047' : color;
  const rightColor = rightActive ? '#facc15' : rightHover ? '#fde047' : color;
  const leftW = leftActive ? Math.min(18, Math.max(hw + 2, 11)) : hw;
  const rightW = rightActive ? Math.min(18, Math.max(hw + 2, 11)) : hw;

  const drawSide = (isLeft, x, width, fillColor, isActive) => {
    ctx.save();
    if (isActive) {
      ctx.shadowColor = 'rgba(250, 204, 21, 0.75)';
      ctx.shadowBlur = 8;
    }
    ctx.fillStyle = fillColor;
    ctx.beginPath();
    ctx.roundRect(x, laneY, width, laneH, isLeft ? [6, 0, 0, 6] : [0, 6, 6, 0]);
    ctx.fill();
    ctx.shadowBlur = 0;

    if (isActive) {
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    // Rayitas de agarre oscuras
    ctx.strokeStyle = isActive ? 'rgba(17, 24, 39, 0.95)' : 'rgba(0, 0, 0, 0.85)';
    ctx.lineWidth = isActive ? 1.4 : 1;
    const gy0 = laneY + Math.min(9, laneH * 0.25);
    const gy1 = laneY + laneH - Math.min(9, laneH * 0.25);
    for (const gx of [x + width * 0.36, x + width * 0.64]) {
      ctx.beginPath();
      ctx.moveTo(gx, gy0);
      ctx.lineTo(gx, gy1);
      ctx.stroke();
    }

    // Señal visual amarilla vertical de recorte cuando está activo
    if (isActive) {
      const lineX = isLeft ? x + 1 : x + width - 1;
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(lineX, laneY - 2);
      ctx.lineTo(lineX, laneY + laneH + 2);
      ctx.stroke();
    }
    ctx.restore();
  };

  drawSide(true, sx0, leftW, leftColor, leftActive);
  drawSide(false, sx1 - rightW, rightW, rightColor, rightActive);
}

// Nombre del medio escrito DENTRO de su tramo (recortado con "…" si no cabe).
function drawMediaSegmentName(ctx, name, x0, x1, laneY, canvasW, suffix = '') {
  const left = Math.max(x0, 0) + 18;
  const maxW = Math.min(x1, canvasW) - left - 18;
  if (maxW < 28) return;
  ctx.save();
  ctx.font = '700 9.5px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  let text = `${String(name || '')}${suffix}`;
  if (ctx.measureText(text).width > maxW - 8) {
    while (text.length > 1 && ctx.measureText(`${text}…`).width > maxW - 8) text = text.slice(0, -1);
    text = `${text}…`;
  }
  const tw = Math.min(maxW, ctx.measureText(text).width + 8);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
  ctx.beginPath();
  ctx.roundRect(left, laneY + 2, tw, 13, 4);
  ctx.fill();
  ctx.fillStyle = '#f1f5f9';
  ctx.fillText(text, left + 4, laneY + 8.5);
  ctx.restore();
}

export function getVideoTimelineLayout(canvasHeight = _tlHeight) {
  const { videoNode, audioNode, imageNode, activeKind } = getActiveTimelineMediaNodes();
  // Cada fila de medios solo se dibuja en su propia pestaña (Vídeo / Audio / Imagen),
  // no en Keyframes ni en Filtros.
  const tlTab = animState.tlTab || 'keys';
  if (tlTab !== _lastMediaScrollTab) {
    _lastMediaScrollTab = tlTab;
    _mediaScrollY = 0;
    _laneSelSeen = undefined;
  }
  const videoNodes = tlTab === 'video' && videoNode?.userData?.videoMedia ? getTimelineVideoNodes() : [];
  if (videoNodes.length && videoNode && !videoNodes.includes(videoNode)) videoNodes.push(videoNode);
  const videoGroups = videoNodes.length ? groupMediaNodesIntoLanes(videoNodes, 'videoMedia') : [];
  const videoCount = videoGroups.length;
  const hasVideoRow = videoCount > 0;

  const audioNodes = tlTab === 'audio' && audioNode?.userData?.audioMedia ? getTimelineAudioNodes() : [];
  if (audioNodes.length && audioNode && !audioNodes.includes(audioNode)) audioNodes.push(audioNode);
  const audioGroups = audioNodes.length ? groupMediaNodesIntoLanes(audioNodes, 'audioMedia') : [];
  const audioCount = audioGroups.length;
  const hasAudioRow = audioCount > 0;

  const imageNodes = tlTab === 'image' && imageNode?.userData?.imageMedia ? getTimelineImageNodes() : [];
  if (imageNodes.length && imageNode && !imageNodes.includes(imageNode)) {
    ensureImageMediaSegments(imageNode.userData.imageMedia);
    imageNodes.push(imageNode);
  }
  const imageGroups = imageNodes.length ? groupMediaNodesIntoLanes(imageNodes, 'imageMedia') : [];
  const imageCount = imageGroups.length;
  const hasImageRow = imageCount > 0;

  const avail = Math.max(36, (canvasHeight || 120) - RULER_H);
  const singleVideoH = hasVideoRow
    ? hasAudioRow
      ? Math.min(38, Math.max(26, Math.floor(avail * 0.34)))
      : Math.min(VIDEO_ROW_H, Math.max(30, Math.floor(avail * 0.56)))
    : 0;
  const videoRowH = videoCount > 1 ? Math.max(30, Math.min(singleVideoH, 34)) : singleVideoH;

  // Alto de UNA pista de audio (con varias pistas mantenemos un mínimo legible de 30px y desplazamos con barra).
  const singleAudioH = hasAudioRow
    ? hasVideoRow
      ? Math.min(34, Math.max(24, Math.floor(avail * 0.30)))
      : Math.min(AUDIO_ROW_H, Math.max(30, Math.floor(avail * 0.52)))
    : 0;
  const audioRowH = audioCount > 1 ? Math.max(30, Math.min(singleAudioH, 34)) : singleAudioH;

  const singleImageH = hasImageRow
    ? Math.min(IMAGE_ROW_H, Math.max(30, Math.floor(avail * 0.52)))
    : 0;
  const imageRowH = imageCount > 1 ? Math.max(30, Math.min(singleImageH, 34)) : singleImageH;

  const mediaOnlyH = videoRowH * videoCount + audioRowH * audioCount + imageRowH * imageCount;

  // "Ver todos los keyframes": carriles (uno por hueso/objeto) que se desplazan con la misma barra.
  const allKeysOn = tlTab === 'keys' && animUiState.showAllKeys;
  let keyLaneList = [];
  if (allKeysOn) {
    const kctx = getEffectiveClipContext();
    keyLaneList = collectKeyLanes(kctx.clip, kctx.owner, animUiState.onlyKeyedLanes !== false);
  }
  const mediaContentH = mediaOnlyH + keyLaneList.length * KEY_LANE_H;
  const mediaMaxScroll = Math.max(0, mediaContentH - avail);
  _lastMediaMaxScroll = mediaMaxScroll;
  if (allKeysOn) {
    // Al tocar otro hueso, la lista sube o baja hasta que el seleccionado quede de primero.
    const selNow = sceneStore.selected || null;
    if (_laneSelSeen !== selNow) {
      _laneSelSeen = selNow;
      const idx = keyLaneList.findIndex((l) => l.target === selNow);
      if (idx >= 0) _mediaScrollY = idx * KEY_LANE_H;
    }
  } else {
    _laneSelSeen = undefined;
  }
  if (_mediaScrollY > mediaMaxScroll) _mediaScrollY = mediaMaxScroll;
  if (_mediaScrollY < 0) _mediaScrollY = 0;

  const scrollOff = mediaMaxScroll > 0 ? _mediaScrollY : 0;
  const videoTop = RULER_H - scrollOff;
  const audioTop = videoTop + videoRowH * videoCount;
  const imageTop = audioTop + audioRowH * audioCount;
  const videoRows = videoGroups.map((g, i) => ({
    lane: g.lane,
    nodes: g.nodes,
    node: g.nodes[0],
    top: videoTop + i * videoRowH,
    h: videoRowH,
  }));
  const audioRows = audioGroups.map((g, i) => ({
    lane: g.lane,
    nodes: g.nodes,
    node: g.nodes[0],
    top: audioTop + i * audioRowH,
    h: audioRowH,
  }));
  const imageRows = imageGroups.map((g, i) => ({
    lane: g.lane,
    nodes: g.nodes,
    node: g.nodes[0],
    top: imageTop + i * imageRowH,
    h: imageRowH,
  }));
  const visibleMediaH = Math.min(avail, mediaOnlyH);
  const kfTop = RULER_H + visibleMediaH + (animState.fxHeight || 0);
  const kfBodyH = Math.max(24, (canvasHeight || 120) - kfTop);
  const keyLanes = keyLaneList.map((l, i) => ({
    ...l,
    index: i,
    top: kfTop - scrollOff + i * KEY_LANE_H,
    h: KEY_LANE_H,
  }));
  return {
    videoNode,
    audioNode,
    imageNode,
    videoNodes,
    videoRows,
    audioNodes,
    audioRows,
    imageNodes,
    imageRows,
    activeKind,
    hasVideoRow,
    hasAudioRow,
    hasImageRow,
    videoTop,
    videoRowH,
    audioTop,
    audioRowH,
    imageTop,
    imageRowH,
    mediaScrollY: scrollOff,
    mediaMaxScroll,
    mediaContentH,
    mediaViewportH: avail,
    kfTop,
    kfBodyH,
    keyLanes,
    allKeysOn,
  };
}

export function hitTestTimelineKeyframe(clip, x, y, hitTol = 13) {
  const { kfTop, kfBodyH, keyLanes, allKeysOn } = getVideoTimelineLayout(_tlHeight);
  if (!clip || y <= kfTop) return null;
  // En Audio / Vídeo / Imagen / Filtros la zona de keyframes está tapada: no se pueden tocar a ciegas.
  if ((animState.tlTab || 'keys') !== 'keys') return null;
  const ctx = getEffectiveClipContext();
  if (allKeysOn) {
    const lane = keyLanes.find((l) => y >= l.top && y < l.top + l.h);
    if (!lane) return null;
    const laneTimes = clip.getKeyframeTimes({ target: lane.target, owner: ctx.owner });
    let laneBestT = null;
    let laneBestDist = hitTol;
    for (const kt of laneTimes) {
      const d = Math.abs(timeToX(kt) - x);
      if (d < laneBestDist) {
        laneBestDist = d;
        laneBestT = kt;
      }
    }
    if (laneBestT === null) return null;
    return { time: laneBestT, filter: null, label: lane.name, rowIndex: lane.index, target: lane.target };
  }
  // Sin nada seleccionado no hay keyframes que tocar (así no aparecen todos los del modelo).
  if (ctx.noTarget) return null;
  const target = clip === ctx.clip ? ctx.filterTarget : null;
  const owner = clip === ctx.clip ? ctx.owner : getClipOwner(clip);
  const { rows } = getTimelineRows(RULER_H + kfBodyH);
  const rowH = Math.max(20, kfBodyH / Math.max(1, rows.length));
  const rowIndex = Math.max(0, Math.min(rows.length - 1, Math.floor((y - kfTop) / rowH)));
  const row = rows[rowIndex];
  const times = clip.getKeyframeTimes({ property: row.filter, target, owner });
  let bestT = null;
  let bestDist = hitTol;
  for (const kt of times) {
    const d = Math.abs(timeToX(kt) - x);
    if (d < bestDist) {
      bestDist = d;
      bestT = kt;
    }
  }
  if (bestT === null) return null;
  return { time: bestT, filter: row.filter, label: row.label, rowIndex };
}

function drawAllKeyLanes(ctx, w, h, keyLanes, kfTop, clipCtx) {
  const clip = clipCtx.clip;
  const sel = sceneStore.selected || null;
  const rootStyle =
    typeof document !== 'undefined' && typeof getComputedStyle === 'function'
      ? getComputedStyle(document.documentElement)
      : null;
  const themeAccent = rootStyle?.getPropertyValue('--accent')?.trim() || '#f59e0b';
  const themeAccentInk = rootStyle?.getPropertyValue('--accent-ink')?.trim() || '#fde68a';

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, kfTop, w, Math.max(0, h - kfTop));
  ctx.clip();

  if (!clip || !keyLanes.length) {
    ctx.font = '600 10px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#71717a';
    ctx.fillText('Aún no hay keyframes en esta animación', w * 0.5, kfTop + 22);
    ctx.restore();
    return;
  }

  for (const lane of keyLanes) {
    if (lane.top + lane.h < kfTop || lane.top > h) continue;
    const isSel = lane.target === sel;
    const yKey = lane.top + 18;

    if (isSel) {
      ctx.fillStyle = 'rgba(250, 204, 21, 0.13)';
      ctx.fillRect(0, lane.top, w, lane.h);
    }
    ctx.strokeStyle = isSel ? 'rgba(250, 204, 21, 0.9)' : 'rgba(255, 255, 255, 0.1)';
    ctx.lineWidth = isSel ? 1.6 : 1;
    ctx.beginPath();
    ctx.moveTo(0, yKey);
    ctx.lineTo(w, yKey);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, lane.top + lane.h);
    ctx.lineTo(w, lane.top + lane.h);
    ctx.stroke();

    const times = clip.getKeyframeTimes({ target: lane.target, owner: clipCtx.owner });
    const r = 4;
    for (const kt of times) {
      const kx = timeToX(kt);
      if (kx < -10 || kx > w + 10) continue;
      const isAtHead = Math.abs(kt - timeline.currentTime) <= timeline.keyframeHitEps;
      ctx.save();
      ctx.translate(kx, yKey);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = isAtHead ? '#60a5fa' : isSel ? '#facc15' : themeAccent;
      ctx.strokeStyle = isAtHead ? '#eff6ff' : themeAccentInk;
      ctx.lineWidth = isAtHead ? 1.4 : 1;
      ctx.fillRect(-r, -r, r * 2, r * 2);
      ctx.strokeRect(-r, -r, r * 2, r * 2);
      ctx.restore();
    }

    // Nombre chiquito arriba del keyframe.
    ctx.font = '600 9px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = isSel ? '#fde047' : '#a1a1aa';
    ctx.fillText(lane.name, 8, lane.top + 8);
  }
  ctx.restore();
}

export function drawTimelineCanvas() {
  const canvas = dom.animTlCanvas;
  const wrap = dom.animTlTrackWrap;
  if (!canvas || !wrap || viewport.appMode !== 'pose' || animState.timelineCollapsed) return;

  const cw = wrap.clientWidth || 0;
  const ch = wrap.clientHeight || 0;
  const rect = cw > 0 && ch > 0 ? null : wrap.getBoundingClientRect();
  const w = Math.max(100, Math.floor(cw > 0 ? cw : rect.width));
  const h = Math.max(36, Math.floor(ch > 0 ? ch : rect.height));
  const dpr = Math.min(2, window.devicePixelRatio || 1);

  if (w !== _tlWidth || h !== _tlHeight || dpr !== _tlDpr) {
    _tlWidth = w;
    _tlHeight = h;
    _tlDpr = dpr;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
  }

  const ctx = _tlCtx || canvas.getContext('2d');
  if (!ctx) return;
  _tlCtx = ctx;

  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);

  const dur = getActiveClipDuration();
  const pxPerSec = animState.pxPerSec;
  const centerX = w * 0.5;

  // Fondo regla y zonas fuera de rango [0, dur]
  const xZero = timeToX(0);
  const xDur = timeToX(dur);

  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  if (xZero > 0) ctx.fillRect(0, RULER_H, Math.min(w, xZero), h - RULER_H);
  if (xDur < w) ctx.fillRect(Math.max(0, xDur), RULER_H, w - Math.max(0, xDur), h - RULER_H);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.035)';
  ctx.fillRect(0, 0, w, RULER_H);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, RULER_H);
  ctx.lineTo(w, RULER_H);
  ctx.stroke();

  // Ticks y números de tiempo adaptativos
  const { step, subStep } = getTimelineGridSteps(pxPerSec);
  const subRatio = Math.max(1, Math.round(step / subStep));
  const tMin = Math.max(0, xToTime(0) - step);
  const tMax = Math.max(dur + step, xToTime(w) + step);

  ctx.font = '500 10.5px "JetBrains Mono", monospace';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';

  const startIdx = Math.max(0, Math.floor(tMin / subStep));
  for (let idx = startIdx; ; idx++) {
    const t = Math.round(idx * subStep * 10000) / 10000;
    if (t > tMax) break;
    const x = timeToX(t);
    if (x < -30 || x > w + 30) continue;
    const isMajor = idx % subRatio === 0;
    if (isMajor) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
      ctx.beginPath();
      ctx.moveTo(x, RULER_H);
      ctx.lineTo(x, h);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.beginPath();
      ctx.moveTo(x, RULER_H - 6);
      ctx.lineTo(x, RULER_H);
      ctx.stroke();

      ctx.fillStyle = '#9ca3af';
      ctx.fillText(formatTickNumber(t), x, 10);
    } else {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.beginPath();
      ctx.moveTo(x, RULER_H - 3.5);
      ctx.lineTo(x, RULER_H);
      ctx.stroke();
    }
  }

  // Fila de película (frames + tramos recortables), audio (onda) y/o imagen (duración + agarraderas)
  const {
    videoNode,
    audioNode,
    imageNode,
    activeKind,
    hasVideoRow,
    hasAudioRow,
    hasImageRow,
    videoRows,
    audioRows,
    imageRows,
    videoTop,
    videoRowH,
    audioTop,
    audioRowH,
    kfTop,
    kfBodyH,
    mediaMaxScroll,
    keyLanes,
    allKeysOn,
  } = getVideoTimelineLayout(h);

  const hasAnyMediaRow = hasVideoRow || hasAudioRow || hasImageRow;
  if (hasAnyMediaRow) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, RULER_H, w, Math.max(0, h - RULER_H));
    ctx.clip();
  }

  for (const videoRow of videoRows || []) {
    const rowNodes = Array.isArray(videoRow.nodes) ? videoRow.nodes : [videoRow.node];
    const rowTop = videoRow.top;
    const rowH = videoRow.h;
    if (rowTop + rowH < RULER_H || rowTop > h) continue;
    const laneY = rowTop + 4;
    const laneH = Math.max(18, rowH - 8);
    const isDraggingRow = rowNodes.includes(_activeMediaDragNode);
    const isDropShare = _activeMediaDropRow?.kind === 'video' && _activeMediaDropRow.lane === videoRow.lane && _activeMediaDropRow.canShare;

    ctx.fillStyle = isDropShare
      ? 'rgba(56, 189, 248, 0.22)'
      : isDraggingRow
      ? 'rgba(56, 189, 248, 0.14)'
      : 'rgba(15, 23, 42, 0.58)';
    ctx.fillRect(0, rowTop, w, rowH);
    ctx.strokeStyle = isDropShare
      ? 'rgba(56, 189, 248, 0.85)'
      : isDraggingRow
      ? 'rgba(253, 224, 71, 0.55)'
      : 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = isDropShare ? 1.8 : 1;
    ctx.beginPath();
    ctx.moveTo(0, rowTop + rowH);
    ctx.lineTo(w, rowTop + rowH);
    ctx.stroke();
    ctx.lineWidth = 1;

    for (const rowNode of rowNodes) {
      const vm = rowNode?.userData?.videoMedia;
      if (!vm) continue;
      const segments = Array.isArray(vm.segments) ? vm.segments : [];
      const isTrackActive = activeKind === 'video' && rowNode === videoNode;
      const isDraggingNode = _activeMediaDragNode === rowNode;
      const missingThumbTimes = [];
      const aspect = Math.max(0.5, Math.min(2.4, (vm.width || 16) / Math.max(1, vm.height || 9)));
      const tileW = Math.max(24, Math.round(laneH * aspect));

      for (const seg of segments) {
        const segEnd = getSegmentTimelineEnd(seg);
        const sx0 = timeToX(seg.timelineStart);
        const sx1 = timeToX(segEnd);
        const segW = sx1 - sx0;
        if (sx1 < -20 || sx0 > w + 20 || segW < 2) continue;

        const isSel = isTrackActive && seg.id === vm.selectedSegmentId;
        const isTrimVStart = _activeMediaTrim?.kind === 'video' && _activeMediaTrim.node === rowNode && _activeMediaTrim.segId === seg.id && _activeMediaTrim.part === 'trimStart';
        const isTrimVEnd = _activeMediaTrim?.kind === 'video' && _activeMediaTrim.node === rowNode && _activeMediaTrim.segId === seg.id && _activeMediaTrim.part === 'trimEnd';
        const isTrimming = isTrimVStart || isTrimVEnd;
        const hoverStart = isSel && _tlHoverZone === 'video-trimStart';
        const hoverEnd = isSel && _tlHoverZone === 'video-trimEnd';

        ctx.save();
        ctx.beginPath();
        ctx.roundRect(sx0, laneY, Math.max(4, segW), laneH, 5);
        ctx.fillStyle = isSel ? 'rgba(30, 58, 95, 0.9)' : 'rgba(30, 41, 59, 0.88)';
        ctx.fill();
        ctx.clip();

        const drawStart = Math.max(sx0, -tileW);
        const drawEnd = Math.min(sx1, w + tileW);
        const firstTileIdx = Math.max(0, Math.floor((drawStart - sx0) / tileW));
        const lastTileIdx = Math.max(firstTileIdx, Math.ceil((drawEnd - sx0) / tileW));
        for (let ti = firstTileIdx; ti < lastTileIdx; ti++) {
          const tx = sx0 + ti * tileW;
          const frac = (tx + tileW * 0.5 - sx0) / Math.max(1, segW);
          const srcT = (seg.sourceStart || 0) + Math.max(0, Math.min(1, frac)) * Math.max(0, seg.sourceEnd - seg.sourceStart);
          const thumb = getCachedVideoThumbnail(rowNode, srcT);
          if (thumb) {
            ctx.drawImage(thumb, tx, laneY, tileW, laneH);
          } else {
            missingThumbTimes.push(Math.round(srcT * 4) / 4);
          }
        }

        drawMediaSegmentName(
          ctx,
          rowNode.name || vm.name,
          sx0,
          sx1,
          laneY,
          w,
          getSegmentSpeed(seg) !== 1 ? ` ×${getSegmentSpeed(seg)}` : ''
        );

        ctx.restore();

        ctx.strokeStyle = isTrimming
          ? '#facc15'
          : isDraggingNode
          ? '#fde047'
          : isSel
          ? '#38bdf8'
          : 'rgba(148, 163, 184, 0.65)';
        ctx.lineWidth = isTrimming || isDraggingNode ? 2.2 : isSel ? 1.8 : 1;
        ctx.beginPath();
        ctx.roundRect(sx0, laneY, Math.max(4, segW), laneH, 5);
        ctx.stroke();

        drawMediaHandles(ctx, sx0, sx1, laneY, laneH, isSel ? '#38bdf8' : '#94a3b8', {
          leftActive: isTrimVStart,
          rightActive: isTrimVEnd,
          leftHover: hoverStart,
          rightHover: hoverEnd,
        });
      }

      if (missingThumbTimes.length) {
        requestVideoFilmstripThumbnails(rowNode, missingThumbTimes.slice(0, 14), () => drawTimelineCanvas());
      }
    }
  }

  for (const audioRow of audioRows) {
    const rowNodes = Array.isArray(audioRow.nodes) ? audioRow.nodes : [audioRow.node];
    const rowTop = audioRow.top;
    const rowH = audioRow.h;
    if (rowTop + rowH < RULER_H || rowTop > h) continue;
    const laneY = rowTop + 3;
    const laneH = Math.max(14, rowH - 6);
    const isDraggingRow = rowNodes.includes(_activeMediaDragNode);
    const isDropShare = _activeMediaDropRow?.kind === 'audio' && _activeMediaDropRow.lane === audioRow.lane && _activeMediaDropRow.canShare;

    ctx.fillStyle = isDropShare
      ? 'rgba(16, 185, 129, 0.24)'
      : isDraggingRow
      ? 'rgba(16, 185, 129, 0.14)'
      : 'rgba(7, 29, 31, 0.56)';
    ctx.fillRect(0, rowTop, w, rowH);
    ctx.strokeStyle = isDropShare
      ? 'rgba(52, 211, 153, 0.9)'
      : isDraggingRow
      ? 'rgba(253, 224, 71, 0.55)'
      : 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = isDropShare ? 1.8 : 1;
    ctx.beginPath();
    ctx.moveTo(0, rowTop + rowH);
    ctx.lineTo(w, rowTop + rowH);
    ctx.stroke();
    ctx.lineWidth = 1;

    for (const rowNode of rowNodes) {
      const am = rowNode?.userData?.audioMedia;
      if (!am) continue;
      const segments = Array.isArray(am.segments) ? am.segments : [];
      const isTrackActive = activeKind === 'audio' && rowNode === audioNode;
      const isMuted = Boolean(am.muted) || rowNode.visible === false;
      const volScale = Math.max(0, Math.min(1.35, Number(am.volume ?? 1)));
      const isDraggingNode = _activeMediaDragNode === rowNode;

      for (const seg of segments) {
        const segEnd = getSegmentTimelineEnd(seg);
        const sx0 = timeToX(seg.timelineStart);
        const sx1 = timeToX(segEnd);
        const segW = sx1 - sx0;
        if (sx1 < -20 || sx0 > w + 20 || segW < 2) continue;

        const isSel = isTrackActive && seg.id === am.selectedSegmentId;
        const isTrimStart = _activeMediaTrim?.kind === 'audio' && _activeMediaTrim.node === rowNode && _activeMediaTrim.segId === seg.id && _activeMediaTrim.part === 'trimStart';
        const isTrimEnd = _activeMediaTrim?.kind === 'audio' && _activeMediaTrim.node === rowNode && _activeMediaTrim.segId === seg.id && _activeMediaTrim.part === 'trimEnd';
        const isTrimming = isTrimStart || isTrimEnd;
        const hoverStart = isSel && _tlHoverZone === 'audio-trimStart';
        const hoverEnd = isSel && _tlHoverZone === 'audio-trimEnd';

        ctx.save();
        ctx.beginPath();
        ctx.roundRect(sx0, laneY, Math.max(4, segW), laneH, 5);
        ctx.fillStyle = isMuted
          ? 'rgba(51, 65, 85, 0.62)'
          : isSel
          ? 'rgba(6, 78, 59, 0.82)'
          : 'rgba(13, 59, 54, 0.78)';
        ctx.fill();
        ctx.clip();

        // Línea central y ondas adaptadas al tramo visible (sin tope de 240 barras para no dejar huecos al hacer zoom).
        const midY = laneY + laneH * 0.5;
        ctx.strokeStyle = isMuted ? 'rgba(148, 163, 184, 0.25)' : 'rgba(110, 231, 183, 0.3)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(Math.max(0, sx0), midY);
        ctx.lineTo(Math.min(w, sx1), midY);
        ctx.stroke();

        const visX0 = Math.max(sx0, 0);
        const visX1 = Math.min(sx1, w);
        const visW = Math.max(0, visX1 - visX0);
        if (visW > 1) {
          const barStep = 3;
          const barW = 2;
          const barCount = Math.max(4, Math.min(600, Math.ceil(visW / barStep)));
          const srcDur = Math.max(0.01, (Number(seg.sourceEnd) || 0) - (Number(seg.sourceStart) || 0));
          const f0 = Math.max(0, Math.min(1, (visX0 - sx0) / Math.max(1, segW)));
          const f1 = Math.max(f0 + 0.001, Math.min(1, (visX1 - sx0) / Math.max(1, segW)));
          const sliceStart = (Number(seg.sourceStart) || 0) + f0 * srcDur;
          const sliceEnd = (Number(seg.sourceStart) || 0) + f1 * srcDur;
          const slice = getAudioMediaPeakSlice(am, sliceStart, sliceEnd, barCount);
          const maxHalf = Math.max(4, laneH * 0.45);
          ctx.fillStyle = isMuted
            ? 'rgba(148, 163, 184, 0.55)'
            : isSel
            ? '#6ee7b7'
            : 'rgba(52, 211, 153, 0.92)';

          for (let b = 0; b < barCount; b++) {
            const bx = visX0 + (b / barCount) * visW;
            const raw = Math.max(0, Number(slice[b]) || 0);
            const shaped = Math.pow(raw, 0.72);
            const amp = Math.max(0.14, Math.min(1, shaped * (isMuted ? 0.45 : Math.max(0.3, volScale))));
            const bh = Math.max(3, amp * maxHalf * 2);
            ctx.fillRect(bx, midY - bh * 0.5, barW, bh);
          }
        }

        drawMediaSegmentName(
          ctx,
          `${isMuted ? '🔇 ' : ''}${rowNode.name || am.name}`,
          sx0,
          sx1,
          laneY,
          w,
          getSegmentSpeed(seg) !== 1 ? ` ×${getSegmentSpeed(seg)}` : ''
        );

        ctx.restore();

        ctx.strokeStyle = isTrimming
          ? '#facc15'
          : isDraggingNode
          ? '#fde047'
          : isSel
          ? '#10b981'
          : isMuted
          ? 'rgba(148, 163, 184, 0.5)'
          : 'rgba(52, 211, 153, 0.65)';
        ctx.lineWidth = isTrimming || isDraggingNode ? 2.2 : isSel ? 1.8 : 1;
        ctx.beginPath();
        ctx.roundRect(sx0, laneY, Math.max(4, segW), laneH, 5);
        ctx.stroke();

        drawMediaHandles(
          ctx,
          sx0,
          sx1,
          laneY,
          laneH,
          isSel ? '#10b981' : isMuted ? '#94a3b8' : '#34d399',
          {
            leftActive: isTrimStart,
            rightActive: isTrimEnd,
            leftHover: hoverStart,
            rightHover: hoverEnd,
          }
        );
      }
    }
  }

  for (const imageRow of imageRows || []) {
    const rowNodes = Array.isArray(imageRow.nodes) ? imageRow.nodes : [imageRow.node];
    const rowTop = imageRow.top;
    const rowH = imageRow.h;
    if (rowTop + rowH < RULER_H || rowTop > h) continue;
    const laneY = rowTop + 3;
    const laneH = Math.max(14, rowH - 6);
    const isDraggingRow = rowNodes.includes(_activeMediaDragNode);
    const isDropShare = _activeMediaDropRow?.kind === 'image' && _activeMediaDropRow.lane === imageRow.lane && _activeMediaDropRow.canShare;

    ctx.fillStyle = isDropShare
      ? 'rgba(217, 70, 239, 0.24)'
      : isDraggingRow
      ? 'rgba(217, 70, 239, 0.16)'
      : 'rgba(46, 16, 56, 0.45)';
    ctx.fillRect(0, rowTop, w, rowH);
    ctx.strokeStyle = isDropShare
      ? 'rgba(240, 171, 252, 0.9)'
      : isDraggingRow
      ? 'rgba(253, 224, 71, 0.55)'
      : 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = isDropShare ? 1.8 : 1;
    ctx.beginPath();
    ctx.moveTo(0, rowTop + rowH);
    ctx.lineTo(w, rowTop + rowH);
    ctx.stroke();
    ctx.lineWidth = 1;

    for (const rowNode of rowNodes) {
      const im = rowNode?.userData?.imageMedia;
      if (!im) continue;
      ensureImageMediaSegments(im);
      const segments = Array.isArray(im.segments) ? im.segments : [];
      const isTrackActive = activeKind === 'image' && rowNode === imageNode;
      const isHidden = rowNode.visible === false;
      const rt = getMediaRuntime(rowNode);
      const thumbImg = rt?.renderedCanvas || rt?.sourceImage || null;
      const isDraggingNode = _activeMediaDragNode === rowNode;

      for (const seg of segments) {
        const segEnd = getSegmentTimelineEnd(seg);
        const sx0 = timeToX(seg.timelineStart);
        const sx1 = timeToX(segEnd);
        const segW = sx1 - sx0;
        if (sx1 < -20 || sx0 > w + 20 || segW < 2) continue;

        const isSel = isTrackActive && seg.id === im.selectedSegmentId;
        const isTrimStart = _activeMediaTrim?.kind === 'image' && _activeMediaTrim.node === rowNode && _activeMediaTrim.segId === seg.id && _activeMediaTrim.part === 'trimStart';
        const isTrimEnd = _activeMediaTrim?.kind === 'image' && _activeMediaTrim.node === rowNode && _activeMediaTrim.segId === seg.id && _activeMediaTrim.part === 'trimEnd';
        const isTrimming = isTrimStart || isTrimEnd;
        const hoverStart = isSel && _tlHoverZone === 'image-trimStart';
        const hoverEnd = isSel && _tlHoverZone === 'image-trimEnd';

        ctx.save();
        ctx.beginPath();
        ctx.roundRect(sx0, laneY, Math.max(4, segW), laneH, 5);
        ctx.fillStyle = isHidden
          ? 'rgba(51, 65, 85, 0.58)'
          : isSel
          ? 'rgba(134, 25, 143, 0.62)'
          : 'rgba(112, 26, 117, 0.48)';
        ctx.fill();
        ctx.clip();

        if (thumbImg) {
          const iw = thumbImg.width || thumbImg.naturalWidth || 16;
          const ih = thumbImg.height || thumbImg.naturalHeight || 9;
          const aspect = Math.max(0.5, Math.min(2.4, iw / Math.max(1, ih)));
          const tileW = Math.max(20, Math.round(laneH * aspect));
          const drawStart = Math.max(sx0, -tileW);
          const drawEnd = Math.min(sx1, w + tileW);
          const firstIdx = Math.max(0, Math.floor((drawStart - sx0) / tileW));
          const lastIdx = Math.max(firstIdx, Math.ceil((drawEnd - sx0) / tileW));
          ctx.globalAlpha = isHidden ? 0.35 : 0.72;
          for (let ti = firstIdx; ti < lastIdx; ti++) {
            const tx = sx0 + ti * tileW;
            try {
              ctx.drawImage(thumbImg, tx, laneY, tileW, laneH);
            } catch {}
          }
          ctx.globalAlpha = 1;
        }

        drawMediaSegmentName(ctx, rowNode.name || im.name || 'Imagen', sx0, sx1, laneY, w);
        ctx.restore();

        ctx.strokeStyle = isTrimming
          ? '#facc15'
          : isDraggingNode
          ? '#fde047'
          : isSel
          ? '#f0abfc'
          : isHidden
          ? 'rgba(148, 163, 184, 0.5)'
          : 'rgba(240, 171, 252, 0.6)';
        ctx.lineWidth = isTrimming || isDraggingNode ? 2.2 : isSel ? 1.8 : 1;
        ctx.beginPath();
        ctx.roundRect(sx0, laneY, Math.max(4, segW), laneH, 5);
        ctx.stroke();

        drawMediaHandles(
          ctx,
          sx0,
          sx1,
          laneY,
          laneH,
          isSel ? '#f0abfc' : isHidden ? '#94a3b8' : '#e879f9',
          {
            leftActive: isTrimStart,
            rightActive: isTrimEnd,
            leftHover: hoverStart,
            rightHover: hoverEnd,
          }
        );
      }
    }
  }

  if (hasAnyMediaRow) {
    ctx.restore();
  }

  // Filas de pistas aisladas al objeto/hueso seleccionado (solo en la pestaña Keyframes).
  if (allKeysOn) {
    drawAllKeyLanes(ctx, w, h, keyLanes, kfTop, getEffectiveClipContext());
  } else if ((animState.tlTab || 'keys') === 'keys') {
    const { rows } = getTimelineRows(RULER_H + kfBodyH);
    const rowH = Math.max(20, kfBodyH / Math.max(1, rows.length));
    const clipCtx = getEffectiveClipContext();
    const clip = clipCtx.clip;

    rows.forEach((row, rIdx) => {
      const yTop = kfTop + rIdx * rowH;
      const yMid = yTop + rowH * 0.5;

      if (rIdx > 0) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
        ctx.beginPath();
        ctx.moveTo(0, yTop);
        ctx.lineTo(w, yTop);
        ctx.stroke();
      }

      ctx.font = '600 10px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillStyle = rIdx === 0 ? '#d4d4d8' : '#71717a';
      ctx.fillText(row.label, 8, yMid);

      if (!clip || clipCtx.noTarget) return;
      const times = clip.getKeyframeTimes({
        property: row.filter,
        target: clipCtx.filterTarget,
        owner: clipCtx.owner,
      });

      const rootStyle =
        typeof document !== 'undefined' && typeof getComputedStyle === 'function'
          ? getComputedStyle(document.documentElement)
          : null;
      const themeAccent = rootStyle?.getPropertyValue('--accent')?.trim() || '#f59e0b';
      const themeAccentInk = rootStyle?.getPropertyValue('--accent-ink')?.trim() || '#fde68a';

      for (const kt of times) {
        const kx = timeToX(kt);
        if (kx < -14 || kx > w + 14) continue;
        const isAtHead = Math.abs(kt - timeline.currentTime) <= timeline.keyframeHitEps;
        const r = 6;

        ctx.save();
        ctx.translate(kx, yMid);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = isAtHead ? '#60a5fa' : themeAccent;
        ctx.strokeStyle = isAtHead ? '#eff6ff' : themeAccentInk;
        ctx.lineWidth = isAtHead ? 1.6 : 1.1;
        ctx.fillRect(-r, -r, r * 2, r * 2);
        ctx.strokeRect(-r, -r, r * 2, r * 2);
        ctx.restore();
      }
    });
  }

  // Barra desplazadora vertical visible cuando hay demasiados audios, imágenes o videos
  if (mediaMaxScroll > 2) {
    const sb = getMediaScrollbarGeometry(w, h);
    if (sb) {
      ctx.save();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.09)';
      ctx.beginPath();
      ctx.roundRect(sb.railX + 2, sb.trackTop, sb.railW - 4, sb.trackH, 999);
      ctx.fill();
      ctx.fillStyle = _tlHoverZone === 'mediaScrollbar' ? '#f59e0b' : 'rgba(255, 255, 255, 0.48)';
      ctx.beginPath();
      ctx.roundRect(sb.railX + 2, sb.thumbY, sb.railW - 4, sb.thumbH, 999);
      ctx.fill();
      ctx.restore();
    }
  }

  // Línea amarilla de duración
  if (xDur >= -24 && xDur <= w + 24) {
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = _tlHoverZone === 'duration' ? 2.5 : 2;
    ctx.beginPath();
    ctx.moveTo(xDur, 0);
    ctx.lineTo(xDur, h);
    ctx.stroke();

    const tagText = `${formatDurationNumber(dur)}s`;
    ctx.font = '700 10px "JetBrains Mono", monospace';
    const tagW = Math.max(36, ctx.measureText(tagText).width + 12);
    const pillX = Math.max(2, Math.min(w - tagW - 2, xDur - tagW * 0.5));
    ctx.fillStyle = _tlHoverZone === 'duration' ? '#fef08a' : '#facc15';
    ctx.beginPath();
    ctx.roundRect(pillX, 2, tagW, 19, 4);
    ctx.fill();
    ctx.fillStyle = '#111215';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tagText, pillX + tagW * 0.5, 11.5);
  } else if (xDur > w + 24) {
    const cueText = `→ ${formatDurationNumber(dur)}s`;
    ctx.font = '700 10px "JetBrains Mono", monospace';
    const cueW = Math.max(46, ctx.measureText(cueText).width + 10);
    ctx.fillStyle = 'rgba(250, 204, 21, 0.9)';
    ctx.beginPath();
    ctx.roundRect(w - cueW - 4, 2, cueW, 19, 4);
    ctx.fill();
    ctx.fillStyle = '#111215';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(cueText, w - cueW * 0.5 - 4, 11.5);
  }

  // Línea azul centrada del tiempo actual
  ctx.strokeStyle = '#3b82f6';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(centerX, 0);
  ctx.lineTo(centerX, h);
  ctx.stroke();

  ctx.fillStyle = '#3b82f6';
  ctx.beginPath();
  ctx.moveTo(centerX - 6, 0);
  ctx.lineTo(centerX + 6, 0);
  ctx.lineTo(centerX + 6, 7);
  ctx.lineTo(centerX, 13);
  ctx.lineTo(centerX - 6, 7);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

export function syncAnimationHeader() {
  const ctx = getEffectiveClipContext();
  const clip = ctx.clip;
  const dur = getActiveClipDuration();
  const activeTarget = sceneStore.selected || cameraView.activeSceneCam;

  const { videoNode, audioNode, imageNode, activeKind } = getActiveTimelineMediaNodes();
  const vm = videoNode?.userData?.videoMedia || null;
  const am = audioNode?.userData?.audioMedia || null;
  const im = imageNode?.userData?.imageMedia || null;

  if (dom.animTlClipLabel) {
    if (clip) {
      const displayNode = ctx.filterTarget || ctx.owner;
      const ownerPrefix = displayNode?.name ? `${displayNode.name} · ` : '';
      dom.animTlClipLabel.textContent = `${ownerPrefix}${clip.name || 'Animación'}`;
    } else if (activeTarget?.userData?.videoMedia) {
      const vEnd = getVideoMediaTotalEnd(activeTarget.userData.videoMedia);
      dom.animTlClipLabel.textContent = `${activeTarget.name || 'Video'} · ${formatDurationNumber(vEnd)}s`;
    } else if (activeTarget?.userData?.audioMedia) {
      const aEnd = getVideoMediaTotalEnd(activeTarget.userData.audioMedia);
      dom.animTlClipLabel.textContent = `${activeTarget.name || 'Audio'} · ${formatDurationNumber(aEnd)}s`;
    } else if (activeTarget?.userData?.imageMedia) {
      const iEnd = getVideoMediaTotalEnd(activeTarget.userData.imageMedia);
      dom.animTlClipLabel.textContent = `${activeTarget.name || 'Imagen'} · ${formatDurationNumber(iEnd)}s`;
    } else if (activeTarget) {
      dom.animTlClipLabel.textContent = `${activeTarget.name || 'Objeto'} · Sin clip`;
    } else {
      dom.animTlClipLabel.textContent = 'Sin animación';
    }
  }

  const editMeta = activeKind === 'audio' ? am : activeKind === 'image' ? im : vm;
  if (dom.animVideoTools) {
    dom.animVideoTools.hidden = !editMeta;
    if (editMeta) {
      if (dom.btnMediaTrackSwitch) {
        const hasBoth = Boolean(vm && am);
        dom.btnMediaTrackSwitch.hidden = !hasBoth;
        dom.btnMediaTrackSwitch.textContent = activeKind === 'audio' ? 'Audio' : 'Video';
        dom.btnMediaTrackSwitch.classList.toggle('is-audio', activeKind === 'audio');
      }
      if (dom.btnVideoMute) {
        dom.btnVideoMute.hidden = !am;
        if (am) {
          const isMuted = Boolean(am.muted);
          dom.btnVideoMute.textContent = isMuted ? 'Activar audio' : 'Silenciar';
          dom.btnVideoMute.classList.toggle('is-muted', isMuted);
        }
      }
      if (dom.btnVideoChroma) {
        dom.btnVideoChroma.hidden = activeKind !== 'video';
      }

      const segs = Array.isArray(editMeta.segments) ? editMeta.segments : [];
      const evalAtHead = evaluateVideoSegmentAt(editMeta, timeline.currentTime);
      const canSplit = Boolean(
        evalAtHead.segment &&
        timeline.currentTime >= evalAtHead.segment.timelineStart + MIN_VIDEO_SEGMENT_DURATION &&
        timeline.currentTime <= getSegmentTimelineEnd(evalAtHead.segment) - MIN_VIDEO_SEGMENT_DURATION
      );
      const targetSegId = segs.some((s) => s.id === editMeta.selectedSegmentId)
        ? editMeta.selectedSegmentId
        : null;
      const canCut = segs.length > 1 && Boolean(targetSegId);
      let hasGap = false;
      let cursor = 0;
      for (const s of segs) {
        if ((s.timelineStart || 0) - cursor > 0.02) {
          hasGap = true;
          break;
        }
        cursor = getSegmentTimelineEnd(s);
      }
      if (dom.btnVideoSplit) dom.btnVideoSplit.disabled = !canSplit;
      if (dom.btnVideoCut) dom.btnVideoCut.disabled = !canCut;
      if (dom.btnVideoCloseGaps) dom.btnVideoCloseGaps.disabled = !hasGap;
    }
  }

  const onKf = isPlayheadOnKeyframe(clip, timeline.currentTime, null);
  if (dom.btnTlKeyframe) {
    dom.btnTlKeyframe.classList.toggle('has-keyframe', onKf);
    const kfDesc = activeTarget?.isCamera
      ? 'posición, rotación y FOV'
      : activeTarget?.userData?.audioMedia
      ? 'volumen'
      : 'posición, rotación y escala';
    dom.btnTlKeyframe.title = onKf
      ? 'Quitar keyframe en el tiempo actual'
      : `Insertar keyframe (${kfDesc}) en el tiempo actual`;
  }
  if (dom.btnTlMiniKf) {
    dom.btnTlMiniKf.classList.toggle('has-keyframe', onKf);
    dom.btnTlMiniKf.title = onKf ? 'Quitar keyframe' : 'Insertar keyframe en el tiempo actual';
  }

  const syncPlayBtn = (btn) => {
    if (!btn) return;
    btn.classList.toggle('is-playing', timeline.playing);
    btn.setAttribute('aria-pressed', String(timeline.playing));
    btn.title = timeline.playing ? 'Pausar animación (Espacio)' : 'Reproducir animación (Espacio)';
    const playIcon = btn.querySelector('.icon-play');
    const pauseIcon = btn.querySelector('.icon-pause') || btn.querySelector('.icon-stop');
    if (playIcon) {
      playIcon.removeAttribute('hidden');
      playIcon.style.display = timeline.playing ? 'none' : 'block';
    }
    if (pauseIcon) {
      pauseIcon.removeAttribute('hidden');
      pauseIcon.style.display = timeline.playing ? 'block' : 'none';
    }
  };
  syncPlayBtn(dom.btnTlPlay);
  syncPlayBtn(dom.btnTlMiniPlay);

  if (dom.animTlMiniTime) {
    dom.animTlMiniTime.textContent = `${(timeline.currentTime || 0).toFixed(2)}s`;
  }

  const autoKeyOn = Boolean(timeline.autoKeyframe);
  for (const btn of [dom.btnTlAutokey, dom.btnTlMiniAutokey]) {
    if (!btn) continue;
    btn.classList.toggle('is-active', autoKeyOn);
    btn.setAttribute('aria-pressed', String(autoKeyOn));
    btn.title = autoKeyOn
      ? 'Auto-Key activado: los cambios crean keyframes'
      : 'Auto-Key desactivado';
  }

  const activeInterp = getClipInterpolation(clip);
  if (typeof document !== 'undefined') {
    document.querySelectorAll('#anim-curve-popover [data-anim-interp]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.animInterp === activeInterp);
    });
  }

  if (dom.animSetSpeed) {
    if (typeof document === 'undefined' || document.activeElement !== dom.animSetSpeed) {
      dom.animSetSpeed.value = String(timeline.speed);
    }
    syncRangeVisual(dom.animSetSpeed);
  }
  if (dom.animSetSpeedVal) {
    dom.animSetSpeedVal.textContent = `${timeline.speed.toFixed(2)}×`;
  }
  if (dom.animSetDuration && (typeof document === 'undefined' || document.activeElement !== dom.animSetDuration)) {
    dom.animSetDuration.value = formatDurationNumber(dur);
  }
  if (dom.animSetLoop) dom.animSetLoop.value = timeline.loopMode;
  if (dom.animSetAutokey) dom.animSetAutokey.checked = autoKeyOn;
  if (dom.animSetSnap) dom.animSetSnap.checked = timeline.snap;
}

function startInlineClipRename(clip, nameSpan) {
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'object-rename-input';
  input.value = clip.name || 'Animación';
  nameSpan.replaceWith(input);
  input.focus();
  input.select();

  let done = false;
  const commit = (save) => {
    if (done) return;
    done = true;
    if (save) renameClip(clip, input.value);
    else renderAnimationManagerList();
  };
  input.addEventListener('click', (e) => e.stopPropagation());
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); commit(true); }
    else if (e.key === 'Escape') { e.preventDefault(); commit(false); }
  });
  input.addEventListener('blur', () => {
    if (isTypingPreviewProtectingBlur(input)) return;
    commit(true);
  });
}

export function renderAnimationManagerList() {
  const listEl = dom.animManagerList;
  if (!listEl) return;
  if (dom.animManagerPopover && dom.animManagerPopover.hidden) return;
  const selected = sceneStore.selected || cameraView.activeSceneCam;
  const effectiveOwner = selected ? timeline.resolveClipOwner(selected) : null;

  if (dom.animMgrOwner) {
    if (selected && effectiveOwner && effectiveOwner !== selected) {
      dom.animMgrOwner.textContent = `Rig: ${effectiveOwner.name || `#${effectiveOwner.id}`} (${selected.name || 'Hueso'})`;
    } else {
      dom.animMgrOwner.textContent = selected ? `Objeto: ${selected.name || `#${selected.id}`}` : 'Sin objeto seleccionado';
    }
  }
  if (dom.btnAnimCreate) {
    dom.btnAnimCreate.disabled = !selected && !sceneStore.userObjects.length;
  }

  listEl.innerHTML = '';
  const selectedClips = effectiveOwner ? getObjectClips(effectiveOwner) : [];
  const otherClips = getAllSceneClips().filter((c) => !selectedClips.includes(c));

  if (!selectedClips.length && !otherClips.length) {
    const empty = document.createElement('div');
    empty.className = 'helper-text';
    empty.textContent = selected
      ? 'Este objeto aún no tiene animaciones. Pulsa "+ Nueva" o mueve el objeto.'
      : 'Selecciona un objeto y pulsa "+ Nueva" para crear su animación.';
    listEl.appendChild(empty);
    return;
  }

  const appendSection = (title, clips) => {
    if (!clips.length) return;
    const lbl = document.createElement('div');
    lbl.className = 'anim-mgr-section-label';
    lbl.textContent = title;
    listEl.appendChild(lbl);

    for (const clip of clips) {
      const owner = getClipOwner(clip);
      const isActive = timeline.currentClip === clip;
      const item = document.createElement('div');
      item.className = 'anim-mgr-item' + (isActive ? ' is-active' : '');

      const main = document.createElement('div');
      main.className = 'anim-mgr-item-main';
      const nameSpan = document.createElement('span');
      nameSpan.className = 'anim-mgr-item-name';
      nameSpan.textContent = clip.name || 'Animación';

      const kfCount = getClipKeyframeTimes(clip).length;
      const dur = clip.duration > 0 ? formatDurationNumber(clip.duration) : '3.0';
      const metaSpan = document.createElement('span');
      metaSpan.className = 'anim-mgr-item-meta';
      metaSpan.textContent = `${owner?.name || 'Escena'} · ${dur}s · ${kfCount} kf`;

      main.append(nameSpan, metaSpan);
      main.addEventListener('click', () => {
        if (owner) {
          timeline.activeClipByObject.set(owner, clip);
        }
        selectClip(clip);
      });

      const actions = document.createElement('div');
      actions.className = 'anim-mgr-item-actions';

      const renBtn = document.createElement('button');
      renBtn.type = 'button';
      renBtn.className = 'outliner-icon-btn';
      renBtn.title = 'Renombrar animación';
      renBtn.innerHTML = PENCIL_SVG;
      renBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        startInlineClipRename(clip, nameSpan);
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'outliner-icon-btn is-danger';
      delBtn.title = 'Borrar animación';
      delBtn.innerHTML = TRASH_SVG;
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        deleteClip(clip);
      });

      actions.append(renBtn, delBtn);
      item.append(main, actions);
      listEl.appendChild(item);
    }
  };

  if (effectiveOwner && selectedClips.length) {
    appendSection(`Animaciones de ${effectiveOwner.name || 'selección'}`, selectedClips);
  }
  if (otherClips.length) {
    appendSection(selected ? 'Otras animaciones en escena' : 'Animaciones en escena', otherClips);
  }
}

const TIMELINE_COLLAPSED_STORAGE_KEY = 'made3d_timeline_collapsed_v1';

export function setTimelineCollapsed(collapsed, { persist = true } = {}) {
  const next = Boolean(collapsed);
  animState.timelineCollapsed = next;
  if (persist && typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(TIMELINE_COLLAPSED_STORAGE_KEY, next ? '1' : '0');
    } catch (_) {}
  }
  if (next) closeTimelineSubpopovers();
  if (dom.viewportWrap) {
    dom.viewportWrap.classList.toggle('has-tl-collapsed', next);
  }
  const inGeneral = viewport.appMode === 'pose' && !viewport.isLayoutEditor;
  if (inGeneral || viewport.isLayoutEditor) {
    if (dom.animTimeline) dom.animTimeline.hidden = next && !viewport.isLayoutEditor;
    if (dom.animTlCollapsedBar) dom.animTlCollapsedBar.hidden = !next || Boolean(viewport.isLayoutEditor);
  }
  syncAnimationHeader();
  if (!next && viewport.appMode === 'pose' && typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(drawTimelineCanvas);
  }
}

export function getTimelineHeightBounds() {
  const isMob90 = isCssLandscape90();
  const { height: vpH } = getLogicalViewportSize();
  const wrapH = dom.viewportWrap?.clientHeight || Math.max(200, (vpH || 720) - 44);
  const dockPos = dom.bottomDock?.dataset?.dockPos || 'left';
  const isHoriz =
    typeof document !== 'undefined' &&
    Boolean(document.documentElement?.classList?.contains('is-studio-horizontal'));
  const hasBottomDock =
    !isHoriz &&
    dockPos.startsWith('bottom') &&
    Boolean(dom.bottomDock && !dom.bottomDock.hidden);
  let safeBottom = 0;
  if (isHoriz && dom.animTimeline && typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
    try {
      safeBottom = parseFloat(window.getComputedStyle(dom.animTimeline).paddingBottom) || 0;
    } catch (_) {}
  }
  const topReserve = isMob90 ? 64 : (isHoriz ? 16 : 22);
  const bottomReserve = hasBottomDock ? 68 : 0;
  const minH = Math.min(TL_MIN_H, Math.max(52, wrapH - 60));
  const maxH = isMob90
    ? Math.max(120, Math.round(wrapH - 64))
    : Math.max(180, Math.round(wrapH - topReserve - bottomReserve - safeBottom));
  return { minH, maxH, isMob90, isHoriz, safeBottom };
}

export function syncAnimationUI() {
  const targetSel = sceneStore.selected || cameraView.activeSceneCam || null;
  if (targetSel !== animUiState.lastSyncedSelection) {
    animUiState.lastSyncedSelection = targetSel;
    timeline.syncForSelection(targetSel);
  } else if (viewport.appMode === 'pose' && targetSel) {
    const resolved = timeline.resolveClipContext(targetSel);
    const curOwner = getClipOwner(timeline.currentClip);
    if (resolved.clip && curOwner !== targetSel && resolved.owner !== curOwner) {
      timeline.currentClip = resolved.clip;
    } else if (!resolved.clip && timeline.currentClip && curOwner !== targetSel) {
      timeline.currentClip = null;
    }
  }

  if (dom.animTimeline) {
    const { minH, maxH, isMob90 } = getTimelineHeightBounds();
    const rawH = isMob90 ? (animState.mobileTimelineHeight ?? 90) : animState.timelineHeight;
    const h = Math.round(Math.max(minH, Math.min(maxH, rawH)));
    dom.animTimeline.style.setProperty('--anim-tl-height', `${h}px`);
    dom.animTimeline.classList.toggle('is-tl-compact', h <= 104);
  }
  syncAnimationHeader();
  renderAnimationManagerList();
  if (viewport.appMode === 'pose' && !animState.timelineCollapsed && typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(drawTimelineCanvas);
  }
}

_uiHooks.syncAnimationUI = syncAnimationUI;
_uiHooks.syncAnimationHeader = syncAnimationHeader;
_uiHooks.drawTimelineCanvas = drawTimelineCanvas;

export function syncTimelineLayering() {
  const tlOpen = Boolean(
    (dom.animCurvePopover && !dom.animCurvePopover.hidden) ||
    (dom.animSettingsPopover && !dom.animSettingsPopover.hidden) ||
    (dom.animKfMenu && !dom.animKfMenu.hidden)
  );
  const topOpen = Boolean(dom.animManagerPopover && !dom.animManagerPopover.hidden);
  dom.animTimeline?.classList.toggle('has-open-flyout', tlOpen);
  dom.animTopLeft?.classList.toggle('has-open-flyout', topOpen);
}

export function closeKeyframeContextMenu() {
  if (dom.animKfMenu) {
    dom.animKfMenu.hidden = true;
    dom.animKfMenu.innerHTML = '';
    dom.animKfMenu.style.maxHeight = '';
  }
  syncTimelineLayering();
}

export function openKeyframeContextMenu({ x, y, hit, clip }) {
  const menu = dom.animKfMenu;
  const wrap = dom.animTlTrackWrap;
  if (!menu || !wrap) return;

  menu.innerHTML = '';

  if (hit && clip) {
    const props = hit.filter ? [hit.filter] : null;
    const title = document.createElement('div');
    title.className = 'anim-kf-menu-title';
    title.textContent = `${hit.filter || hit.target ? hit.label : 'Keyframe'} · ${hit.time.toFixed(2)}s`;
    menu.appendChild(title);

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'anim-kf-menu-btn';
    copyBtn.textContent = 'Copiar keyframe';
    copyBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      copyKeyframeFromTimeline(clip, hit.time, props, hit.target || null);
      closeKeyframeContextMenu();
    });
    menu.appendChild(copyBtn);

    if (timeline.copiedKeyframe) {
      const pasteBtn = document.createElement('button');
      pasteBtn.type = 'button';
      pasteBtn.className = 'anim-kf-menu-btn';
      pasteBtn.textContent = `Pegar keyframe en ${hit.time.toFixed(2)}s`;
      pasteBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        pasteKeyframeAtCurrentTime(hit.target || null, hit.time);
        closeKeyframeContextMenu();
      });
      menu.appendChild(pasteBtn);
    }

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'anim-kf-menu-btn is-danger';
    delBtn.textContent = 'Eliminar keyframe';
    delBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      removeKeyframeAt(clip, hit.time, { properties: props, target: hit.target || null });
      setStatus(`Keyframe eliminado en ${hit.time.toFixed(2)}s.`);
      closeKeyframeContextMenu();
    });
    menu.appendChild(delBtn);
  } else {
    if (!timeline.copiedKeyframe) {
      closeKeyframeContextMenu();
      setStatus('No hay ningún keyframe copiado para pegar. Mantén presionado un keyframe para copiarlo.', true);
      return;
    }
    const targetT = snapTimelineTime(timeline.currentTime);
    const title = document.createElement('div');
    title.className = 'anim-kf-menu-title';
    title.textContent = `Línea azul · ${targetT.toFixed(2)}s`;
    menu.appendChild(title);

    const pasteBtn = document.createElement('button');
    pasteBtn.type = 'button';
    pasteBtn.className = 'anim-kf-menu-btn';
    pasteBtn.textContent = `Pegar keyframe en ${targetT.toFixed(2)}s`;
    pasteBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      pasteKeyframeAtCurrentTime(null, targetT);
      closeKeyframeContextMenu();
    });
    menu.appendChild(pasteBtn);
  }

  menu.hidden = false;
  syncTimelineLayering();
  const menuW = menu.offsetWidth || 176;
  const menuH = menu.offsetHeight || 72;
  const maxLeft = Math.max(6, wrap.clientWidth - menuW - 6);
  const left = Math.max(6, Math.min(maxLeft, x - menuW * 0.5));
  const rawTop = y - menuH - 8;
  const vpWrap = dom.viewportWrap;
  const vpH = vpWrap?.clientHeight || 0;
  let wrapTopInVp = wrap.offsetTop;
  if (vpWrap) {
    let node = wrap;
    let sum = 0;
    while (node && node !== vpWrap) {
      sum += node.offsetTop || 0;
      node = node.offsetParent;
    }
    wrapTopInVp = node === vpWrap ? sum : wrap.offsetTop;
  }
  const minTop = vpWrap ? -(wrapTopInVp - 8) : -(wrap.offsetTop + 140);
  const maxTop = Math.max(minTop, wrap.clientHeight - menuH - 4);
  menu.style.left = `${left}px`;
  menu.style.top = `${Math.max(minTop, Math.min(maxTop, rawTop))}px`;
  menu.style.maxHeight = vpH > 0 ? `${Math.max(88, vpH - 16)}px` : '';
}

export function syncTimelinePopoverBounds(popover = null) {
  const targets = popover
    ? [popover]
    : [dom.animCurvePopover, dom.animSettingsPopover];
  const vpWrap = dom.viewportWrap;
  for (const pop of targets) {
    if (!pop || pop.hidden) continue;
    const anchor = pop.parentElement;
    if (!vpWrap || !anchor) {
      pop.style.top = '';
      pop.style.bottom = '';
      pop.style.maxHeight = '';
      continue;
    }
    const vpH = vpWrap.clientHeight || 0;
    if (vpH <= 0) continue;
    let anchorTop = 0;
    let node = anchor;
    while (node && node !== vpWrap) {
      anchorTop += node.offsetTop || 0;
      node = node.offsetParent;
    }
    if (node !== vpWrap) {
      pop.style.top = '';
      pop.style.bottom = '';
      pop.style.maxHeight = `${Math.max(96, vpH - 24)}px`;
      continue;
    }
    const margin = 8;
    const gap = 8;
    const isTopTimeline = Boolean(dom.animTimeline?.dataset?.leBarPos?.startsWith('top-'));
    if (isTopTimeline) {
      const availBelow = Math.floor(vpH - (anchorTop + (anchor.offsetHeight || 0)) - margin - gap);
      pop.style.top = '';
      pop.style.bottom = '';
      pop.style.maxHeight = `${Math.max(96, availBelow)}px`;
      continue;
    }
    const availAbove = Math.floor(anchorTop - margin - gap);
    if (availAbove >= 140) {
      pop.style.top = '';
      pop.style.bottom = '';
      pop.style.maxHeight = `${availAbove}px`;
    } else {
      // Timeline is very tall relative to the viewport: anchor near top of viewport-wrap so the panel stays readable without clipping
      pop.style.top = `${-(anchorTop - margin)}px`;
      pop.style.bottom = 'auto';
      pop.style.maxHeight = `${Math.max(96, vpH - margin * 2)}px`;
    }
  }
}

export function closeTimelineSubpopovers(exceptId = null) {
  closeKeyframeContextMenu();
  if (dom.animCurvePopover && exceptId !== 'anim-curve-popover') {
    dom.animCurvePopover.hidden = true;
    dom.animCurvePopover.style.top = '';
    dom.animCurvePopover.style.bottom = '';
    dom.animCurvePopover.style.maxHeight = '';
  }
  if (dom.animSettingsPopover && exceptId !== 'anim-settings-popover') {
    dom.animSettingsPopover.hidden = true;
    dom.animSettingsPopover.style.top = '';
    dom.animSettingsPopover.style.bottom = '';
    dom.animSettingsPopover.style.maxHeight = '';
  }
  if (dom.animManagerPopover && exceptId !== 'anim-manager-popover') {
    dom.animManagerPopover.hidden = true;
    dom.btnAnimMenu?.classList.remove('is-active');
    dom.btnAnimMenu?.setAttribute('aria-expanded', 'false');
  }
  dom.btnTlCurve?.classList.toggle('is-active', Boolean(dom.animCurvePopover && !dom.animCurvePopover.hidden));
  dom.btnTlMore?.classList.toggle('is-active', Boolean(dom.animSettingsPopover && !dom.animSettingsPopover.hidden));
  syncTimelineLayering();
}
