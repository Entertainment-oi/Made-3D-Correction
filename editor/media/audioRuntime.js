import { Object3D } from '../../made3d.module.js';
import {
  createInitialVideoSegments,
  cloneVideoSegments,
  normalizeVideoSegments,
  evaluateVideoSegmentAt,
  getSegmentSpeed,
} from './videoSegments.js';

export const AUDIO_EXTENSION_RE = /\.(mp3|wav|ogg|m4a|aac|flac|weba|opus)$/i;

const _audioRuntimeMap = new WeakMap();
const _activePlaybackNodes = new Set();

let _sharedAudioCtx = null;

export function isAudioFile(file) {
  if (!file) return false;
  const name = String(file.name || file.relativePath || '');
  if (AUDIO_EXTENSION_RE.test(name)) return true;
  const mime = String(file.type || '').toLowerCase();
  return mime.startsWith('audio/');
}

export function clampAudioVolume(v) {
  const num = Number(v);
  if (!Number.isFinite(num)) return 1;
  return Math.max(0, Math.min(2, num));
}

export function getAudioContext() {
  if (_sharedAudioCtx && _sharedAudioCtx.state !== 'closed') return _sharedAudioCtx;
  if (typeof globalThis === 'undefined') return null;
  const Ctor = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!Ctor) return null;
  try {
    _sharedAudioCtx = new Ctor();
  } catch {
    _sharedAudioCtx = null;
  }
  return _sharedAudioCtx;
}

export async function resumeAudioContextSafe() {
  const ctx = getAudioContext();
  if (!ctx) return null;
  if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
    try {
      await ctx.resume();
    } catch {
      // Ignore autoplay blocks until user gesture
    }
  }
  return ctx;
}

export function readFileAsArrayBuffer(file) {
  if (!file) return Promise.reject(new Error('Archivo no válido.'));
  if (typeof file.arrayBuffer === 'function') return file.arrayBuffer();
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(fr.result);
    fr.onerror = () => reject(fr.error || new Error('No se pudo leer el archivo.'));
    fr.readAsArrayBuffer(file);
  });
}

export function arrayBufferToDataUrl(arrayBuffer, mimeType = 'audio/mpeg') {
  const bytes = arrayBuffer instanceof Uint8Array ? arrayBuffer : new Uint8Array(arrayBuffer || 0);
  if (!bytes.length) return '';
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    const slice = bytes.subarray(i, i + chunk);
    binary += String.fromCharCode(...slice);
  }
  return `data:${mimeType || 'application/octet-stream'};base64,${btoa(binary)}`;
}

export async function dataUrlToArrayBuffer(dataUrl) {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx < 0) return null;
  const header = dataUrl.slice(0, commaIdx);
  const body = dataUrl.slice(commaIdx + 1);
  if (/;base64/i.test(header)) {
    const binary = atob(body);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      out[i] = binary.charCodeAt(i);
    }
    return out.buffer;
  }
  if (typeof fetch === 'function') {
    const res = await fetch(dataUrl);
    return await res.arrayBuffer();
  }
  return null;
}

export async function decodeAudioDataSafe(arrayBuffer, timeoutMs = 4000) {
  if (!arrayBuffer || !(arrayBuffer.byteLength > 0)) return null;
  const ctx = getAudioContext();
  if (!ctx || typeof ctx.decodeAudioData !== 'function') return null;
  try {
    const copy = arrayBuffer.slice(0);
    const audioBuffer = await new Promise((resolve, reject) => {
      let settled = false;
      let timer = null;
      const cleanup = () => {
        if (timer && typeof clearTimeout === 'function') {
          clearTimeout(timer);
          timer = null;
        }
      };
      const onOk = (buf) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(buf);
      };
      const onErr = (err) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(err || new Error('Sin audio decodificable.'));
      };
      if (typeof setTimeout === 'function' && timeoutMs > 0) {
        timer = setTimeout(() => onErr(new Error('Tiempo agotado al decodificar audio.')), timeoutMs);
        timer?.unref?.();
      }
      const maybePromise = ctx.decodeAudioData(copy, onOk, onErr);
      if (maybePromise && typeof maybePromise.then === 'function') {
        maybePromise.then(onOk, onErr);
      }
    });
    if (!audioBuffer || !(audioBuffer.duration > 0)) return null;
    return audioBuffer;
  } catch {
    return null;
  }
}

export function computeWaveformPeaks(audioBuffer, bucketCount = 320) {
  if (!audioBuffer || typeof audioBuffer.getChannelData !== 'function') return [];
  const count = Math.max(16, Math.min(1024, Math.round(bucketCount) || 320));
  const length = Math.max(0, Number(audioBuffer.length) || 0);
  const channels = Math.max(1, Number(audioBuffer.numberOfChannels) || 1);
  if (!length) return [];

  const chData = [];
  for (let c = 0; c < channels; c++) {
    chData.push(audioBuffer.getChannelData(c));
  }

  const peaks = new Array(count);
  const samplesPerBucket = length / count;
  for (let i = 0; i < count; i++) {
    const start = Math.floor(i * samplesPerBucket);
    const end = Math.max(start + 1, Math.min(length, Math.floor((i + 1) * samplesPerBucket)));
    const step = Math.max(1, Math.floor((end - start) / 256));
    let maxAmp = 0;
    for (let s = start; s < end; s += step) {
      for (let c = 0; c < channels; c++) {
        const v = Math.abs(chData[c][s] || 0);
        if (v > maxAmp) maxAmp = v;
      }
    }
    peaks[i] = Math.round(Math.min(1, maxAmp) * 1000) / 1000;
  }
  return peaks;
}

export function getAudioMediaPeakSlice(audioMedia, sourceStart = 0, sourceEnd = null, barCount = 48) {
  const peaks = Array.isArray(audioMedia?.peaks) ? audioMedia.peaks : [];
  const totalDur = Math.max(0.05, Number(audioMedia?.duration) || 1);
  const count = Math.max(4, Math.round(barCount) || 48);
  const startFrac = Math.max(0, Math.min(1, (Number(sourceStart) || 0) / totalDur));
  const endFrac = Math.max(
    startFrac + 0.001,
    Math.min(1, (sourceEnd != null ? Number(sourceEnd) : totalDur) / totalDur)
  );
  const out = new Array(count);
  const span = endFrac - startFrac;
  const hasRealPeaks = peaks.length > 0 && peaks.some((p) => (Number(p) || 0) > 0.001);
  if (!hasRealPeaks) {
    for (let i = 0; i < count; i++) {
      const f = startFrac + (i / Math.max(1, count - 1)) * span;
      const wave = 0.28 + 0.22 * Math.abs(Math.sin(f * Math.PI * 18)) + 0.14 * Math.abs(Math.sin(f * Math.PI * 43));
      out[i] = Math.round(Math.min(0.8, wave) * 1000) / 1000;
    }
    return out;
  }
  let maxPeak = 0;
  for (let i = 0; i < count; i++) {
    const f0 = startFrac + (i / count) * span;
    const f1 = startFrac + ((i + 1) / count) * span;
    const i0 = Math.max(0, Math.min(peaks.length - 1, Math.floor(f0 * peaks.length)));
    const i1 = Math.max(i0 + 1, Math.min(peaks.length, Math.ceil(f1 * peaks.length)));
    let maxV = 0;
    for (let j = i0; j < i1; j++) {
      const p = Number(peaks[j]) || 0;
      if (p > maxV) maxV = p;
    }
    out[i] = maxV;
    if (maxV > maxPeak) maxPeak = maxV;
  }
  if (maxPeak > 0.001 && maxPeak < 0.65) {
    const gain = Math.min(4, 0.85 / maxPeak);
    for (let i = 0; i < count; i++) {
      out[i] = Math.min(1, out[i] * gain);
    }
  }
  return out;
}

export async function tryExtractAudioFromMediaFile(file, existingBuffer = null) {
  try {
    const buffer = existingBuffer || (await readFileAsArrayBuffer(file));
    const audioBuffer = await decodeAudioDataSafe(buffer);
    if (!audioBuffer) return null;
    const peaks = computeWaveformPeaks(audioBuffer, 320);
    return {
      audioBuffer,
      duration: Math.max(0.2, Number(audioBuffer.duration) || 0.2),
      sampleRate: audioBuffer.sampleRate || 48000,
      numberOfChannels: audioBuffer.numberOfChannels || 2,
      peaks,
      hasAudibleSignal: peaks.some((p) => p > 0.002),
    };
  } catch {
    return null;
  }
}

export function createAudioMediaNode({
  audioBuffer = null,
  dataUrl = '',
  mimeType = 'audio/mpeg',
  name = 'Audio',
  duration = null,
  peaks = null,
  segments = null,
  volume = 1,
  muted = false,
  linkedVideoName = null,
} = {}) {
  const cleanName = String(name || 'Audio').replace(/\.[^.]+$/, '') || 'Audio';
  const dur = Math.max(0.2, Number(duration ?? audioBuffer?.duration) || 3);
  const rawSegs =
    Array.isArray(segments) && segments.length
      ? cloneVideoSegments(segments)
      : createInitialVideoSegments(dur, 'aseg');
  const normSegs = normalizeVideoSegments(rawSegs, dur);
  const peakList =
    Array.isArray(peaks) && peaks.length
      ? peaks.map((p) => Math.max(0, Math.min(1, Number(p) || 0)))
      : audioBuffer
      ? computeWaveformPeaks(audioBuffer, 320)
      : [];

  const obj = new Object3D();
  obj.name = cleanName;
  obj.isAudio = true;
  obj.pickable = false;
  obj.exportable = false;
  obj.outline = false;

  obj.userData = {
    ...(obj.userData || {}),
    audioMedia: {
      kind: 'audio',
      name: String(name || cleanName),
      mimeType: String(mimeType || 'audio/mpeg'),
      dataUrl: String(dataUrl || ''),
      duration: dur,
      peaks: peakList,
      volume: clampAudioVolume(volume),
      muted: Boolean(muted),
      linkedVideoName: linkedVideoName ? String(linkedVideoName) : null,
      selectedSegmentId: normSegs[0]?.id || null,
      segments: normSegs,
    },
  };

  _audioRuntimeMap.set(obj, {
    kind: 'audio',
    audioBuffer: audioBuffer || null,
    activeSource: null,
    activeGain: null,
    activeGainValue: null,
    activeSegmentId: null,
    activeStartSourceTime: 0,
    activeStartCtxTime: 0,
    activeSpeed: 1,
    pendingLoad: null,
  });

  return obj;
}

export function getAudioRuntime(node) {
  return node ? _audioRuntimeMap.get(node) || null : null;
}

export function isAudioMediaNode(node) {
  return Boolean(node?.userData?.audioMedia);
}

export function findLinkedVideoNode(audioNode, rootOrRoots = null) {
  const am = audioNode?.userData?.audioMedia;
  if (!am || !rootOrRoots) return null;
  const targetName = am.linkedVideoName || '';
  const aBase = stripExtLower(am.name || audioNode.name);
  let fallbackByName = null;
  const seen = new Set();
  const visit = (node) => {
    if (!node || seen.has(node)) return null;
    seen.add(node);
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
  if (Array.isArray(rootOrRoots)) {
    for (const r of rootOrRoots) {
      const hit = visit(r);
      if (hit) return hit;
    }
  } else {
    const hit = visit(rootOrRoots);
    if (hit) return hit;
  }
  return fallbackByName;
}

export async function restoreAudioMediaRuntime(node, rootOrRoots = null) {
  if (!node?.userData?.audioMedia) return false;
  const am = node.userData.audioMedia;
  node.isAudio = true;
  node.pickable = false;
  node.exportable = false;
  node.outline = false;

  let rt = _audioRuntimeMap.get(node);
  if (!rt) {
    rt = {
      kind: 'audio',
      audioBuffer: null,
      activeSource: null,
      activeGain: null,
      activeGainValue: null,
      activeSegmentId: null,
      activeStartSourceTime: 0,
      activeStartCtxTime: 0,
      activeSpeed: 1,
      pendingLoad: null,
    };
    _audioRuntimeMap.set(node, rt);
  }

  if (rt.audioBuffer) return true;
  if (rt.pendingLoad) return rt.pendingLoad;
  const linkedVideo = !am.dataUrl ? findLinkedVideoNode(node, rootOrRoots) : null;
  const sourceDataUrl = am.dataUrl || linkedVideo?.userData?.videoMedia?.dataUrl || '';
  if (!sourceDataUrl) return false;

  rt.pendingLoad = (async () => {
    try {
      const ab = await dataUrlToArrayBuffer(sourceDataUrl);
      if (!ab) return false;
      const decoded = await decodeAudioDataSafe(ab);
      if (!decoded) return false;
      rt.audioBuffer = decoded;
      if (!(Number(am.duration) > 0.2) && decoded.duration > 0.2) {
        am.duration = decoded.duration;
      }
      if (!Array.isArray(am.peaks) || !am.peaks.length || !am.peaks.some((p) => (Number(p) || 0) > 0.001)) {
        am.peaks = computeWaveformPeaks(decoded, 320);
      }
      if (typeof document !== 'undefined' && typeof CustomEvent === 'function') {
        try {
          document.dispatchEvent(new CustomEvent('made3d:audio-peaks-ready', { detail: { node } }));
        } catch {}
      }
      return true;
    } catch {
      return false;
    } finally {
      rt.pendingLoad = null;
    }
  })();

  return rt.pendingLoad;
}

export function collectSceneAudioNodes(rootOrRoots) {
  const out = [];
  if (!rootOrRoots) return out;
  const seen = new Set();
  const visit = (node) => {
    if (!node || seen.has(node)) return;
    seen.add(node);
    if (node.userData?.audioMedia) out.push(node);
    if (Array.isArray(node.children)) {
      for (const ch of node.children) visit(ch);
    }
  };
  if (Array.isArray(rootOrRoots)) {
    for (const r of rootOrRoots) visit(r);
  } else {
    visit(rootOrRoots);
  }
  return out;
}

function stripExtLower(str) {
  return String(str || '').trim().replace(/\.[^.]+$/, '').toLowerCase();
}

export function findLinkedAudioNode(videoNode, rootOrRoots = null) {
  if (!videoNode) return null;
  if (videoNode.userData?.audioMedia) return videoNode;
  const allAudio = collectSceneAudioNodes(rootOrRoots || videoNode);
  if (!allAudio.length) return null;

  const vName = videoNode.name || videoNode.userData?.videoMedia?.name || '';
  const vFile = videoNode.userData?.videoMedia?.name || vName;
  const vBase = stripExtLower(vFile);

  for (const a of allAudio) {
    const am = a.userData.audioMedia;
    if (am.linkedVideoName && (am.linkedVideoName === vFile || am.linkedVideoName === vName)) {
      return a;
    }
  }
  for (const a of allAudio) {
    if (a.parent === videoNode) return a;
  }
  for (const a of allAudio) {
    const aBase = stripExtLower(a.userData.audioMedia?.name || a.name);
    if (vBase && aBase && (aBase === vBase || aBase === `${vBase} (audio)`)) return a;
  }
  return null;
}

export function findActiveAudioMediaNode(selected, rootOrRoots) {
  if (selected?.userData?.audioMedia) return selected;
  let cur = selected?.parent || null;
  while (cur) {
    if (cur.userData?.audioMedia) return cur;
    cur = cur.parent;
  }
  if (selected?.userData?.videoMedia) {
    const linked = findLinkedAudioNode(selected, rootOrRoots);
    if (linked) return linked;
  }
  const all = collectSceneAudioNodes(rootOrRoots);
  return all[0] || null;
}

export function updateAudioMediaNode(node, patch = {}) {
  const am = node?.userData?.audioMedia;
  if (!am) return false;
  if (patch.volume !== undefined) {
    am.volume = clampAudioVolume(patch.volume);
  }
  if (patch.muted !== undefined) {
    am.muted = Boolean(patch.muted);
  }
  if (patch.linkedVideoName !== undefined) {
    am.linkedVideoName = patch.linkedVideoName ? String(patch.linkedVideoName) : null;
  }
  if (patch.segments !== undefined) {
    am.segments = normalizeVideoSegments(patch.segments, am.duration);
  }
  const rt = _audioRuntimeMap.get(node);
  const ctx = getAudioContext();
  if (rt?.activeGain && ctx) {
    const effGain = node.visible === false || am.muted ? 0 : clampAudioVolume(am.volume);
    if (rt.activeGainValue === null || Math.abs(rt.activeGainValue - effGain) > 1e-4) {
      rt.activeGainValue = effGain;
      try {
        rt.activeGain.gain.setTargetAtTime(effGain, ctx.currentTime, 0.015);
      } catch {
        rt.activeGain.gain.value = effGain;
      }
    }
  }
  return true;
}

let _lastResumeAttemptMs = -Infinity;

function stopAudioRuntimeSource(rt, { immediate = false, ctx = null } = {}) {
  if (!rt) return;
  const oldSrc = rt.activeSource;
  const oldGain = rt.activeGain;
  rt.activeSource = null;
  rt.activeGain = null;
  rt.activeGainValue = null;
  rt.activeSegmentId = null;

  if (oldSrc) {
    oldSrc.onended = null;
    const canFade =
      !immediate &&
      oldGain &&
      ctx &&
      ctx.state === 'running' &&
      typeof oldGain.gain?.cancelScheduledValues === 'function' &&
      typeof oldGain.gain?.linearRampToValueAtTime === 'function';
    if (canFade) {
      try {
        const nowT = ctx.currentTime;
        const curVal = Number.isFinite(oldGain.gain.value) ? oldGain.gain.value : 0;
        oldGain.gain.cancelScheduledValues(nowT);
        oldGain.gain.setValueAtTime(curVal, nowT);
        oldGain.gain.linearRampToValueAtTime(0, nowT + 0.008);
        oldSrc.stop(nowT + 0.01);
        oldSrc.onended = () => {
          try { oldSrc.disconnect(); } catch {}
          try { oldGain.disconnect(); } catch {}
        };
        return;
      } catch {
        // fall through to immediate stop
      }
    }
    try {
      oldSrc.stop();
    } catch {
      // already stopped
    }
    try {
      oldSrc.disconnect();
    } catch {
      // ignore
    }
  }
  if (oldGain) {
    try {
      oldGain.disconnect();
    } catch {
      // ignore
    }
  }
}

export function stopAllAudioMediaPlayback() {
  for (const node of _activePlaybackNodes) {
    const rt = _audioRuntimeMap.get(node);
    if (rt) stopAudioRuntimeSource(rt, { immediate: true });
  }
  _activePlaybackNodes.clear();
}

export function syncAllAudioMediaPlayback(rootOrRoots, timelineTime = 0, isPlaying = false, speed = 1, opts = {}) {
  const audioNodes = collectSceneAudioNodes(rootOrRoots);
  const presentSet = new Set(audioNodes);
  const ctx = isPlaying ? getAudioContext() : null;
  const forceResync = Boolean(opts && opts.forceResync);

  for (const tracked of Array.from(_activePlaybackNodes)) {
    if (!presentSet.has(tracked) || !isPlaying) {
      const rt = _audioRuntimeMap.get(tracked);
      if (rt) stopAudioRuntimeSource(rt, { immediate: !isPlaying && !_sharedAudioCtx, ctx: _sharedAudioCtx });
      _activePlaybackNodes.delete(tracked);
    }
  }

  if (!isPlaying || !audioNodes.length || !ctx) return;
  if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowMs - _lastResumeAttemptMs > 300) {
      _lastResumeAttemptMs = nowMs;
      void ctx.resume().catch(() => {});
    }
  }

  const spd = Math.max(0.1, Number(speed) || 1);

  for (const node of audioNodes) {
    const am = node.userData.audioMedia;
    let rt = _audioRuntimeMap.get(node);
    if (!rt) {
      void restoreAudioMediaRuntime(node, rootOrRoots);
      continue;
    }
    if (!rt.audioBuffer) {
      if (!rt.pendingLoad && (am.dataUrl || am.linkedVideoName)) {
        void restoreAudioMediaRuntime(node, rootOrRoots);
      }
      continue;
    }

    const evalRes = evaluateVideoSegmentAt(am, timelineTime);
    if (!evalRes.visible || !evalRes.segment) {
      stopAudioRuntimeSource(rt, { ctx });
      _activePlaybackNodes.delete(node);
      continue;
    }

    const effGain = node.visible === false || am.muted ? 0 : clampAudioVolume(am.volume);
    // Velocidad real = velocidad de la línea de tiempo × velocidad del tramo.
    const rate = spd * getSegmentSpeed(evalRes.segment);

    if (rt.activeSource && rt.activeSegmentId === evalRes.segment.id) {
      const expectedSrc = rt.activeStartSourceTime + (ctx.currentTime - rt.activeStartCtxTime) * rt.activeSpeed;
      const drift = Math.abs(expectedSrc - evalRes.sourceTime);
      const speedChanged = Math.abs(rt.activeSpeed - rate) > 0.015;
      if (!forceResync && drift <= 0.5 && !speedChanged) {
        if (rt.activeGain && (rt.activeGainValue === null || Math.abs(rt.activeGainValue - effGain) > 1e-4)) {
          rt.activeGainValue = effGain;
          try {
            rt.activeGain.gain.setTargetAtTime(effGain, ctx.currentTime, 0.015);
          } catch {
            rt.activeGain.gain.value = effGain;
          }
        }
        continue;
      }
      stopAudioRuntimeSource(rt, { ctx });
    } else if (rt.activeSource) {
      stopAudioRuntimeSource(rt, { ctx });
    }

    const bufDur = Math.max(0.02, Number(rt.audioBuffer.duration) || am.duration || 0.2);
    const clampedOffset = Math.max(0, Math.min(bufDur - 0.005, evalRes.sourceTime));
    const segSourceEnd = Math.min(bufDur, Math.max(clampedOffset + 0.01, evalRes.segment.sourceEnd));
    const remSourceDur = Math.max(0.01, segSourceEnd - clampedOffset);

    try {
      const src = ctx.createBufferSource();
      src.buffer = rt.audioBuffer;
      src.playbackRate.value = rate;

      const gain = ctx.createGain();
      if (
        effGain > 0.001 &&
        ctx.state === 'running' &&
        typeof gain.gain?.setValueAtTime === 'function' &&
        typeof gain.gain?.linearRampToValueAtTime === 'function'
      ) {
        const nowT = ctx.currentTime;
        gain.gain.setValueAtTime(0, nowT);
        gain.gain.linearRampToValueAtTime(effGain, nowT + 0.004);
      } else {
        gain.gain.value = effGain;
      }

      src.connect(gain);
      gain.connect(ctx.destination);

      rt.activeSource = src;
      rt.activeGain = gain;
      rt.activeGainValue = effGain;
      rt.activeSegmentId = evalRes.segment.id;
      rt.activeStartSourceTime = clampedOffset;
      rt.activeStartCtxTime = ctx.currentTime;
      rt.activeSpeed = rate;
      _activePlaybackNodes.add(node);

      src.onended = () => {
        if (rt.activeSource === src) {
          rt.activeSource = null;
          rt.activeGain = null;
          rt.activeGainValue = null;
          rt.activeSegmentId = null;
          _activePlaybackNodes.delete(node);
        }
      };

      src.start(0, clampedOffset, remSourceDur);
    } catch {
      stopAudioRuntimeSource(rt, { immediate: true });
      _activePlaybackNodes.delete(node);
    }
  }
}

export function hasAnySceneAudio(rootOrRoots) {
  return collectSceneAudioNodes(rootOrRoots).length > 0;
}

export function hasAudibleSceneAudio(rootOrRoots, timeline = null) {
  const nodes = collectSceneAudioNodes(rootOrRoots);
  for (const node of nodes) {
    const am = node.userData.audioMedia;
    if (!am || !Array.isArray(am.segments) || !am.segments.length) continue;
    if (am.muted) continue;
    const hasVolKf = Boolean(timeline && findKeyframedTrack(timeline, node, 'audio.volume'));
    const hasVisKf = Boolean(timeline && findKeyframedTrack(timeline, node, 'visible'));
    const volOk = (Number(am.volume ?? 1) > 0.0005) || hasVolKf;
    const visOk = node.visible !== false || hasVisKf;
    if (volOk && visOk) return true;
  }
  return false;
}

function findKeyframedTrack(timeline, node, property) {
  if (!timeline || typeof timeline.getObjectClips !== 'function') return null;
  const clips = timeline.getAllClips ? timeline.getAllClips() : [];
  for (const clip of clips) {
    if (!clip || !Array.isArray(clip.tracks)) continue;
    for (const tr of clip.tracks) {
      if (tr && tr.target === node && (tr.property === property || tr.name?.endsWith(`.${property}`))) {
        return tr;
      }
    }
  }
  return null;
}
