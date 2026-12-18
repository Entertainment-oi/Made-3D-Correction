export const MIN_VIDEO_SEGMENT_DURATION = 0.12;
export const MIN_SEGMENT_SPEED = 0.25;
export const MAX_SEGMENT_SPEED = 4;

let _segCounter = 1;
export function nextVideoSegmentId() {
  return `vseg_${Date.now().toString(36)}_${_segCounter++}`;
}

function roundTime(v) {
  return Math.round((Number(v) || 0) * 1000) / 1000;
}

// Velocidad del tramo (1 = normal). Los tramos viejos no la traen y valen 1.
export function getSegmentSpeed(seg) {
  const s = Number(seg?.speed);
  if (!Number.isFinite(s) || s <= 0) return 1;
  return Math.max(MIN_SEGMENT_SPEED, Math.min(MAX_SEGMENT_SPEED, Math.round(s * 100) / 100));
}

// Duración del tramo EN LA LÍNEA DE TIEMPO (con la velocidad aplicada).
export function getSegmentTimelineLength(seg) {
  if (!seg) return 0;
  const src = Math.max(0, (Number(seg.sourceEnd) || 0) - (Number(seg.sourceStart) || 0));
  return roundTime(src / getSegmentSpeed(seg));
}

export function createInitialVideoSegments(duration = 3.0) {
  const dur = Math.max(MIN_VIDEO_SEGMENT_DURATION, roundTime(duration) || 3.0);
  return [
    {
      id: nextVideoSegmentId(),
      timelineStart: 0,
      sourceStart: 0,
      sourceEnd: dur,
      speed: 1,
    },
  ];
}

export function cloneVideoSegments(segments = []) {
  return (Array.isArray(segments) ? segments : []).map((seg) => ({
    id: seg.id || nextVideoSegmentId(),
    timelineStart: Math.max(0, roundTime(seg.timelineStart)),
    sourceStart: Math.max(0, roundTime(seg.sourceStart)),
    sourceEnd: Math.max(roundTime(seg.sourceStart) + MIN_VIDEO_SEGMENT_DURATION, roundTime(seg.sourceEnd)),
    speed: getSegmentSpeed(seg),
  }));
}

export function normalizeVideoSegments(segments = [], sourceDuration = Infinity) {
  const maxSrc = Number.isFinite(sourceDuration) && sourceDuration > 0 ? roundTime(sourceDuration) : Infinity;
  const sorted = cloneVideoSegments(segments).sort((a, b) => a.timelineStart - b.timelineStart);
  const out = [];
  let cursor = 0;

  for (const seg of sorted) {
    const timelineStart = Math.max(cursor, roundTime(seg.timelineStart));
    const sourceStart = Math.max(0, Math.min(maxSrc - MIN_VIDEO_SEGMENT_DURATION, roundTime(seg.sourceStart)));
    const rawEnd = Math.min(maxSrc, roundTime(seg.sourceEnd));
    const sourceEnd = Math.max(sourceStart + MIN_VIDEO_SEGMENT_DURATION, rawEnd);
    const next = {
      id: seg.id || nextVideoSegmentId(),
      timelineStart,
      sourceStart,
      sourceEnd,
      speed: getSegmentSpeed(seg),
    };
    out.push(next);
    cursor = roundTime(timelineStart + getSegmentTimelineLength(next));
  }
  return out;
}

export function getSegmentTimelineEnd(seg) {
  if (!seg) return 0;
  return roundTime((Number(seg.timelineStart) || 0) + getSegmentTimelineLength(seg));
}

export function getVideoMediaTotalEnd(videoMedia) {
  if (!videoMedia) return 0;
  const segments = Array.isArray(videoMedia.segments) ? videoMedia.segments : [];
  if (!segments.length) return Math.max(0, Number(videoMedia.duration) || 0);
  let maxEnd = 0;
  for (const seg of segments) {
    const end = getSegmentTimelineEnd(seg);
    if (end > maxEnd) maxEnd = end;
  }
  return roundTime(maxEnd);
}

export function evaluateVideoSegmentAt(videoMedia, timelineTime = 0) {
  if (!videoMedia || !Array.isArray(videoMedia.segments) || !videoMedia.segments.length) {
    return { segment: null, sourceTime: 0, visible: false };
  }
  const t = Math.max(0, Number(timelineTime) || 0);
  for (const seg of videoMedia.segments) {
    const start = Number(seg.timelineStart) || 0;
    const dur = getSegmentTimelineLength(seg);
    const end = start + dur;
    if (t >= start - 1e-4 && t <= end + 1e-4) {
      const localOffset = Math.max(0, Math.min(dur, t - start));
      return {
        segment: seg,
        sourceTime: roundTime((Number(seg.sourceStart) || 0) + localOffset * getSegmentSpeed(seg)),
        visible: true,
      };
    }
  }
  return { segment: null, sourceTime: 0, visible: false };
}

export function trimVideoSegmentStart(segments = [], id, nextTimelineStart) {
  const list = cloneVideoSegments(segments).sort((a, b) => a.timelineStart - b.timelineStart);
  const idx = list.findIndex((s) => s.id === id);
  if (idx < 0) return list;

  const seg = list[idx];
  const speed = getSegmentSpeed(seg);
  const prevEnd = idx > 0 ? getSegmentTimelineEnd(list[idx - 1]) : 0;
  const curEnd = getSegmentTimelineEnd(seg);
  const minByPrev = Math.max(prevEnd, roundTime(seg.timelineStart - seg.sourceStart / speed));
  const maxByDur = roundTime(curEnd - MIN_VIDEO_SEGMENT_DURATION / speed);
  const clampedStart = Math.max(minByPrev, Math.min(maxByDur, roundTime(nextTimelineStart)));
  const delta = roundTime(clampedStart - seg.timelineStart);

  seg.timelineStart = clampedStart;
  seg.sourceStart = roundTime(Math.max(0, seg.sourceStart + delta * speed));
  return list;
}

export function trimVideoSegmentEnd(segments = [], id, nextTimelineEnd, sourceDuration = Infinity) {
  const list = cloneVideoSegments(segments).sort((a, b) => a.timelineStart - b.timelineStart);
  const idx = list.findIndex((s) => s.id === id);
  if (idx < 0) return list;

  const seg = list[idx];
  const speed = getSegmentSpeed(seg);
  const maxSrc = Number.isFinite(sourceDuration) && sourceDuration > 0 ? roundTime(sourceDuration) : Infinity;
  const nextStart = idx + 1 < list.length ? list[idx + 1].timelineStart : Infinity;
  const maxDurBySrc = roundTime((maxSrc - seg.sourceStart) / speed);
  const maxEnd = Math.min(nextStart, roundTime(seg.timelineStart + maxDurBySrc));
  const minEnd = roundTime(seg.timelineStart + MIN_VIDEO_SEGMENT_DURATION / speed);
  const clampedEnd = Math.max(minEnd, Math.min(maxEnd, roundTime(nextTimelineEnd)));

  seg.sourceEnd = roundTime(seg.sourceStart + (clampedEnd - seg.timelineStart) * speed);
  return list;
}

export function moveVideoSegment(segments = [], id, nextTimelineStart) {
  const list = cloneVideoSegments(segments).sort((a, b) => a.timelineStart - b.timelineStart);
  const idx = list.findIndex((s) => s.id === id);
  if (idx < 0) return list;

  const seg = list[idx];
  const len = getSegmentTimelineLength(seg);
  const minStart = idx > 0 ? getSegmentTimelineEnd(list[idx - 1]) : 0;
  const maxStart = idx + 1 < list.length ? roundTime(list[idx + 1].timelineStart - len) : Infinity;
  seg.timelineStart = Math.max(minStart, Math.min(maxStart, roundTime(nextTimelineStart)));
  return list;
}

// Para imágenes estáticas: los extremos permiten alargar o acortar libremente
// el tiempo en escena (sin depender de una duración fija de archivo).
export function trimImageSegmentStart(segments = [], id, nextTimelineStart) {
  const list = cloneVideoSegments(segments).sort((a, b) => a.timelineStart - b.timelineStart);
  const idx = list.findIndex((s) => s.id === id);
  if (idx < 0) return list;

  const seg = list[idx];
  const speed = getSegmentSpeed(seg);
  const prevEnd = idx > 0 ? getSegmentTimelineEnd(list[idx - 1]) : 0;
  const curEnd = getSegmentTimelineEnd(seg);
  const maxStart = roundTime(curEnd - MIN_VIDEO_SEGMENT_DURATION / speed);
  const clampedStart = Math.max(prevEnd, Math.min(maxStart, roundTime(nextTimelineStart)));
  const nextLen = Math.max(MIN_VIDEO_SEGMENT_DURATION / speed, roundTime(curEnd - clampedStart));

  seg.timelineStart = clampedStart;
  seg.sourceStart = 0;
  seg.sourceEnd = roundTime(nextLen * speed);
  return list;
}

export function trimImageSegmentEnd(segments = [], id, nextTimelineEnd) {
  const list = cloneVideoSegments(segments).sort((a, b) => a.timelineStart - b.timelineStart);
  const idx = list.findIndex((s) => s.id === id);
  if (idx < 0) return list;

  const seg = list[idx];
  const speed = getSegmentSpeed(seg);
  const nextStart = idx + 1 < list.length ? list[idx + 1].timelineStart : Infinity;
  const minEnd = roundTime(seg.timelineStart + MIN_VIDEO_SEGMENT_DURATION / speed);
  const clampedEnd = Math.max(minEnd, Math.min(nextStart, roundTime(nextTimelineEnd)));

  seg.sourceEnd = roundTime(seg.sourceStart + (clampedEnd - seg.timelineStart) * speed);
  return list;
}

export function splitVideoSegmentAt(segments = [], splitTime, preferredId = null) {
  const list = cloneVideoSegments(segments).sort((a, b) => a.timelineStart - b.timelineStart);
  const t = roundTime(splitTime);

  const matches = (seg) => {
    const start = seg.timelineStart;
    const end = getSegmentTimelineEnd(seg);
    return t >= start + MIN_VIDEO_SEGMENT_DURATION && t <= end - MIN_VIDEO_SEGMENT_DURATION;
  };

  let idx = preferredId ? list.findIndex((s) => s.id === preferredId && matches(s)) : -1;
  if (idx < 0) idx = list.findIndex(matches);
  if (idx < 0) return null;

  const seg = list[idx];
  const cutOffset = roundTime(t - seg.timelineStart);
  const splitSourceTime = roundTime(seg.sourceStart + cutOffset * getSegmentSpeed(seg));
  const rightSeg = {
    id: nextVideoSegmentId(),
    timelineStart: t,
    sourceStart: splitSourceTime,
    sourceEnd: seg.sourceEnd,
    speed: getSegmentSpeed(seg),
  };
  seg.sourceEnd = splitSourceTime;
  list.splice(idx + 1, 0, rightSeg);
  return { segments: list, leftId: seg.id, rightId: rightSeg.id };
}

export function rippleCloseVideoGaps(segments = []) {
  const list = cloneVideoSegments(segments).sort((a, b) => a.timelineStart - b.timelineStart);
  let cursor = 0;
  for (const seg of list) {
    const len = getSegmentTimelineLength(seg);
    seg.timelineStart = cursor;
    cursor = roundTime(cursor + len);
  }
  return list;
}

export function deleteVideoSegment(segments = [], id, { ripple = false } = {}) {
  const list = cloneVideoSegments(segments).sort((a, b) => a.timelineStart - b.timelineStart);
  if (list.length <= 1) return null;
  const next = list.filter((s) => s.id !== id);
  if (next.length === list.length) return null;
  return ripple ? rippleCloseVideoGaps(next) : next;
}

// Cambia la velocidad de UN tramo. Mantiene su inicio; si al hacerse más lento
// pisa al siguiente, los tramos que siguen se corren hacia adelante.
export function setVideoSegmentSpeed(segments = [], id, nextSpeed) {
  const list = cloneVideoSegments(segments).sort((a, b) => a.timelineStart - b.timelineStart);
  const idx = list.findIndex((s) => s.id === id);
  if (idx < 0) return list;
  list[idx].speed = getSegmentSpeed({ speed: nextSpeed });
  let cursor = getSegmentTimelineEnd(list[idx]);
  for (let i = idx + 1; i < list.length; i++) {
    if (list[i].timelineStart >= cursor - 1e-4) break;
    list[i].timelineStart = cursor;
    cursor = getSegmentTimelineEnd(list[i]);
  }
  return list;
}
