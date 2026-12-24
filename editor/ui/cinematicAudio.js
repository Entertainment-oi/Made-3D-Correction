/**
 * Procedural Web Audio soundtrack & sound design for the Made3dStudio
 * 3D alpine splash cinematic. Zero external audio assets — works offline/PWA.
 *
 * Harmonic arc (D minor -> D add9 / Lydian lift):
 *  - Act I   (0.0s –  9.5s): Deep alpine night wind + Dm9 valley pad + glassy bell on "Audacity presenta".
 *  - Act II  (9.5s – 16.2s): Bbmaj7 -> Fmaj9 lake sweep + warm fifth shimmer on "Con total orgullo".
 *  - Act III (16.2s – 25.0s): Cadd9 -> Dadd9 ascent + sub impact & crystalline chord on "Made3dStudio BETA".
 *  - Finale  (25.0s – 31.5s): Sustained majestic hold -> exponential riser -> resonant blackout hit & tail.
 */

export const CINEMATIC_AUDIO_MUTED_KEY = 'made3d_cine_muted_v1';

const MASTER_GAIN_LEVEL = 0.72;
const FADE_OUT_MS = 950;

function getDefaultStorage() {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch (_) {
    return null;
  }
}

export function readCinematicMutedPreference(storage = getDefaultStorage()) {
  if (!storage || typeof storage.getItem !== 'function') return false;
  try {
    return storage.getItem(CINEMATIC_AUDIO_MUTED_KEY) === '1';
  } catch (_) {
    return false;
  }
}

export function writeCinematicMutedPreference(muted, storage = getDefaultStorage()) {
  const flag = Boolean(muted);
  if (storage && typeof storage.setItem === 'function') {
    try {
      storage.setItem(CINEMATIC_AUDIO_MUTED_KEY, flag ? '1' : '0');
    } catch (_) {
      /* ignore storage errors */
    }
  }
  return flag;
}

/**
 * Pure helper mapping a splash timeline into ordered audio cue descriptors.
 * Useful both for scheduling and for unit-testing exact A/V sync.
 */
export function buildCinematicAudioCues(timeline) {
  if (!timeline) return [];
  const t0 = timeline.titles?.[0] || { startMs: 5000, peakInMs: 6200, endMs: 9500 };
  const t1 = timeline.titles?.[1] || { startMs: 12000, peakInMs: 13200, endMs: 16200 };
  const t2 = timeline.titles?.[2] || { startMs: 19600, peakInMs: 21400, endMs: 30200 };
  const holdStartMs = Number(timeline.holdStartMs) || 25000;
  const zoomStartMs = Number(timeline.zoomStartMs) || 27400;
  const blackoutStartMs = Number(timeline.blackoutStartMs) || 30000;

  if (timeline.reducedMotion) {
    return [
      { id: 'opening', atMs: 0, kind: 'opening', durationMs: 1600 },
      { id: 'title_audacity', atMs: Math.max(0, t0.startMs), kind: 'title1', peakMs: t0.peakInMs },
      { id: 'title_pride', atMs: Math.max(0, t1.startMs), kind: 'title2', peakMs: t1.peakInMs },
      { id: 'title_brand', atMs: Math.max(0, t2.startMs), kind: 'brand', peakMs: t2.peakInMs },
      { id: 'blackout', atMs: Math.max(0, blackoutStartMs), kind: 'blackout' },
    ];
  }

  const preludeCues = (timeline.preludeTitles || []).map((pt, idx) => ({
    id: `prelude_${idx + 1}`,
    atMs: Math.max(0, pt.startMs - 160),
    kind: 'prelude_chime',
    step: idx,
    peakMs: pt.peakInMs,
  }));
  const preludeDurationMs = Number(timeline.preludeDurationMs) || 0;
  if (preludeDurationMs > 0) {
    preludeCues.push({
      id: 'waterfall_ascent',
      atMs: Math.max(0, Math.round(preludeDurationMs * 0.806)),
      kind: 'waterfall_ascent',
    });
  }

  return [
    { id: 'opening', atMs: 0, kind: 'opening', durationMs: 3400 },
    ...preludeCues,
    { id: 'title_audacity', atMs: Math.max(0, t0.startMs - 220), kind: 'title1', peakMs: t0.peakInMs },
    { id: 'turn_two', atMs: Math.max(0, t0.endMs - 150), kind: 'turn2' },
    { id: 'title_pride', atMs: Math.max(0, t1.startMs - 220), kind: 'title2', peakMs: t1.peakInMs },
    { id: 'turn_three', atMs: Math.max(0, t1.endMs - 150), kind: 'turn3' },
    { id: 'title_brand', atMs: Math.max(0, t2.startMs - 260), kind: 'brand', peakMs: t2.peakInMs },
    { id: 'hold', atMs: Math.max(0, holdStartMs), kind: 'hold' },
    { id: 'zoom_riser', atMs: Math.max(0, zoomStartMs), kind: 'riser', endMs: blackoutStartMs },
    { id: 'blackout', atMs: Math.max(0, blackoutStartMs), kind: 'blackout' },
  ].sort((a, b) => a.atMs - b.atMs);
}

function createNoiseBuffer(ctx, durationSec = 4.0, pink = true) {
  const sampleRate = ctx.sampleRate || 44100;
  const length = Math.max(1024, Math.floor(sampleRate * durationSec));
  const buffer = ctx.createBuffer(2, length, sampleRate);

  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let seed = (ch === 0 ? 13379 : 48271) >>> 0;
    const rand = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return (seed / 4294967296) * 2 - 1;
    };

    if (!pink) {
      for (let i = 0; i < length; i++) data[i] = rand();
      continue;
    }

    // Paul Kellet pink-noise approximation for smooth natural alpine wind
    let b0 = 0; let b1 = 0; let b2 = 0; let b3 = 0; let b4 = 0; let b5 = 0; let b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = rand();
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.09;
      b6 = white * 0.115926;
    }

    // Crossfade tail into head so looping is seamless with zero click
    const fadeLen = Math.min(4096, Math.floor(length * 0.06));
    for (let i = 0; i < fadeLen; i++) {
      const w = i / fadeLen;
      data[length - fadeLen + i] = data[length - fadeLen + i] * (1 - w) + data[i] * w;
    }
  }
  return buffer;
}

function createAlpineReverbImpulse(ctx, durationSec = 3.6, decay = 2.6) {
  const sampleRate = ctx.sampleRate || 44100;
  const length = Math.max(1024, Math.floor(sampleRate * durationSec));
  const buffer = ctx.createBuffer(2, length, sampleRate);

  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let seed = (ch === 0 ? 90210 : 77123) >>> 0;
    const rand = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return (seed / 4294967296) * 2 - 1;
    };
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const env = Math.pow(1 - t, decay) * Math.min(1, i / (sampleRate * 0.025));
      // Gentle high-frequency damping emulating wide snowy valley reflections
      const raw = rand() * env;
      lp += (raw - lp) * (0.38 - t * 0.22);
      data[i] = lp * 0.75;
    }
  }
  return buffer;
}

function safeFreq(v) {
  return Math.max(20, Math.min(20000, Number(v) || 440));
}

function safeGain(v) {
  return Math.max(0.0001, Math.min(1.5, Number(v) || 0.0001));
}

export function createCinematicAudioEngine({
  win = typeof window !== 'undefined' ? window : null,
  timeline = null,
  storage = getDefaultStorage(),
  onStateChange = null,
} = {}) {
  const AudioCtx = win?.AudioContext || win?.webkitAudioContext || null;
  const cues = buildCinematicAudioCues(timeline);
  const fired = new Set();

  let ctx = null;
  let masterGain = null;
  let muteGain = null;
  let dryBus = null;
  let wetBus = null;
  let padFilter = null;
  let padGain = null;
  let windFilter = null;
  let windGain = null;
  let pinkNoiseBuf = null;
  let activeNodes = [];
  let padOscs = [];
  let muted = readCinematicMutedPreference(storage);
  let disposed = false;
  let started = false;
  let unlockCleanup = null;
  let lastState = 'idle'; // 'idle' | 'playing' | 'blocked' | 'muted' | 'unavailable'

  const emitState = () => {
    let next = 'unavailable';
    if (!AudioCtx) {
      next = 'unavailable';
    } else if (disposed) {
      next = 'idle';
    } else if (muted) {
      next = 'muted';
    } else if (!ctx || ctx.state === 'suspended') {
      next = 'blocked';
    } else if (ctx.state === 'running') {
      next = 'playing';
    } else {
      next = 'idle';
    }
    if (next !== lastState) {
      lastState = next;
      try {
        onStateChange?.(next, { muted });
      } catch (_) {}
    }
    return next;
  };

  const track = (node) => {
    if (node) activeNodes.push(node);
    return node;
  };

  const stopAndClear = (node, when = 0) => {
    if (!node) return;
    try {
      if (typeof node.stop === 'function') node.stop(when);
    } catch (_) {}
    try {
      if (typeof node.disconnect === 'function') node.disconnect();
    } catch (_) {}
  };

  const playPadChord = (freqs, glideSec = 2.6, gainTarget = 0.16, filterHz = 480) => {
    if (!ctx || !padGain || !padFilter || disposed) return;
    const now = ctx.currentTime;
    const nextOscs = [];

    for (let i = 0; i < freqs.length; i++) {
      const f = freqs[i];
      // Twin slightly detuned oscillators for rich orchestral warmth
      for (const det of [-5.5, 5.5]) {
        const osc = ctx.createOscillator();
        const voiceGain = ctx.createGain();
        osc.type = i === 0 ? 'triangle' : 'sawtooth';
        osc.frequency.setValueAtTime(safeFreq(f), now);
        osc.detune.setValueAtTime(det, now);
        const voiceAmp = (i === 0 ? 0.34 : 0.14) / Math.max(2, freqs.length * 0.55);
        voiceGain.gain.setValueAtTime(0.0001, now);
        voiceGain.gain.linearRampToValueAtTime(voiceAmp, now + Math.max(0.25, glideSec));
        osc.connect(voiceGain);
        voiceGain.connect(padFilter);
        osc.start(now);
        nextOscs.push({ osc, voiceGain });
        track(osc);
      }
    }

    // Smoothly fade out previous chord voices
    const oldOscs = padOscs;
    padOscs = nextOscs;
    for (const old of oldOscs) {
      try {
        old.voiceGain.gain.cancelScheduledValues(now);
        old.voiceGain.gain.setValueAtTime(Math.max(0.0001, old.voiceGain.gain.value), now);
        old.voiceGain.gain.exponentialRampToValueAtTime(0.0001, now + glideSec);
        old.osc.stop(now + glideSec + 0.08);
      } catch (_) {}
    }

    try {
      padFilter.frequency.cancelScheduledValues(now);
      padFilter.frequency.setValueAtTime(Math.max(80, padFilter.frequency.value), now);
      padFilter.frequency.exponentialRampToValueAtTime(safeFreq(filterHz), now + glideSec);
      padGain.gain.cancelScheduledValues(now);
      padGain.gain.setValueAtTime(Math.max(0.0001, padGain.gain.value), now);
      padGain.gain.linearRampToValueAtTime(gainTarget, now + glideSec);
    } catch (_) {}
  };

  const playChime = (freq, { delay = 0, attack = 0.03, decay = 3.2, gain = 0.11, wet = 0.72, overtone = 2.0 } = {}) => {
    if (!ctx || !dryBus || !wetBus || disposed) return;
    const t = ctx.currentTime + Math.max(0, delay);

    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const env = ctx.createGain();
    const drySend = ctx.createGain();
    const wetSend = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(safeFreq(freq), t);
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(safeFreq(freq * overtone), t);

    const o2Gain = ctx.createGain();
    o2Gain.gain.setValueAtTime(0.22, t);

    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(gain, t + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);

    drySend.gain.setValueAtTime(1 - wet * 0.45, t);
    wetSend.gain.setValueAtTime(wet, t);

    osc.connect(env);
    osc2.connect(o2Gain);
    o2Gain.connect(env);
    env.connect(drySend);
    env.connect(wetSend);
    drySend.connect(dryBus);
    wetSend.connect(wetBus);

    osc.start(t);
    osc2.start(t);
    osc.stop(t + attack + decay + 0.12);
    osc2.stop(t + attack + decay + 0.12);
    track(osc);
    track(osc2);
  };

  const playSubImpact = ({ startFreq = 108, endFreq = 36, duration = 2.6, gain = 0.46, delay = 0 } = {}) => {
    if (!ctx || !dryBus || !wetBus || disposed) return;
    const t = ctx.currentTime + Math.max(0, delay);

    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    const wetSend = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(safeFreq(startFreq), t);
    osc.frequency.exponentialRampToValueAtTime(safeFreq(endFreq), t + Math.min(0.65, duration * 0.4));

    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(gain, t + 0.025);
    env.gain.exponentialRampToValueAtTime(0.0001, t + duration);

    wetSend.gain.setValueAtTime(0.42, t);

    osc.connect(env);
    env.connect(dryBus);
    env.connect(wetSend);
    wetSend.connect(wetBus);

    osc.start(t);
    osc.stop(t + duration + 0.15);
    track(osc);
  };

  const playWhooshSwell = ({ fromHz = 180, peakHz = 1150, toHz = 260, riseSec = 1.2, fallSec = 1.8, gain = 0.18, q = 1.2 } = {}) => {
    if (!ctx || !pinkNoiseBuf || !dryBus || !wetBus || disposed) return;
    const t = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = pinkNoiseBuf;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(q, t);
    filter.frequency.setValueAtTime(safeFreq(fromHz), t);
    filter.frequency.exponentialRampToValueAtTime(safeFreq(peakHz), t + riseSec);
    filter.frequency.exponentialRampToValueAtTime(safeFreq(toHz), t + riseSec + fallSec);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(gain, t + riseSec);
    env.gain.exponentialRampToValueAtTime(0.0001, t + riseSec + fallSec);

    const wetSend = ctx.createGain();
    wetSend.gain.setValueAtTime(0.55, t);

    src.connect(filter);
    filter.connect(env);
    env.connect(dryBus);
    env.connect(wetSend);
    wetSend.connect(wetBus);

    src.start(t);
    src.stop(t + riseSec + fallSec + 0.15);
    track(src);
  };

  const playRiser = (durationSec = 2.6) => {
    if (!ctx || !pinkNoiseBuf || !dryBus || !wetBus || disposed) return;
    const t = ctx.currentTime;
    const dur = Math.max(0.8, durationSec);

    // Filtered noise sweep building toward blackout
    const src = ctx.createBufferSource();
    src.buffer = pinkNoiseBuf;
    src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.setValueAtTime(1.6, t);
    bp.frequency.setValueAtTime(160, t);
    bp.frequency.exponentialRampToValueAtTime(2900, t + dur);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.0001, t);
    nGain.gain.exponentialRampToValueAtTime(0.32, t + dur * 0.94);
    nGain.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.08);
    src.connect(bp);
    bp.connect(nGain);
    nGain.connect(dryBus);
    nGain.connect(wetBus);
    src.start(t);
    src.stop(t + dur + 0.15);
    track(src);

    // Rising pitch-bent harmonic drone (D3 -> D4 fifth tension)
    for (const [f0, f1, amp] of [
      [146.83, 293.66, 0.09],
      [220.0, 440.0, 0.075],
    ]) {
      const osc = ctx.createOscillator();
      const og = ctx.createGain();
      const lp = ctx.createBiquadFilter();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f0, t);
      osc.frequency.exponentialRampToValueAtTime(f1, t + dur);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(340, t);
      lp.frequency.exponentialRampToValueAtTime(2400, t + dur);
      og.gain.setValueAtTime(0.0001, t);
      og.gain.exponentialRampToValueAtTime(amp, t + dur * 0.94);
      og.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.06);
      osc.connect(lp);
      lp.connect(og);
      og.connect(dryBus);
      og.connect(wetBus);
      osc.start(t);
      osc.stop(t + dur + 0.15);
      track(osc);
    }

    // Pull pad filter up cleanly for climax
    if (padFilter) {
      try {
        padFilter.frequency.cancelScheduledValues(t);
        padFilter.frequency.setValueAtTime(Math.max(120, padFilter.frequency.value), t);
        padFilter.frequency.exponentialRampToValueAtTime(1550, t + dur);
      } catch (_) {}
    }
  };

  const triggerCue = (cue, elapsedMs) => {
    if (!ctx || disposed) return;
    switch (cue.kind) {
      case 'opening': {
        // Dm9 atmospheric valley chord + gentle opening breath
        playPadChord([73.42, 110.0, 174.61, 220.0, 329.63], 2.8, 0.2, 390);
        playWhooshSwell({ fromHz: 140, peakHz: 520, toHz: 210, riseSec: 1.5, fallSec: 2.2, gain: 0.12, q: 0.9 });
        playSubImpact({ startFreq: 76, endFreq: 36.7, duration: 3.1, gain: 0.28 });
        if (windGain && windFilter) {
          const now = ctx.currentTime;
          windGain.gain.cancelScheduledValues(now);
          windGain.gain.setValueAtTime(0.0001, now);
          windGain.gain.linearRampToValueAtTime(0.14, now + 1.8);
          windFilter.frequency.setValueAtTime(280, now);
        }
        break;
      }
      case 'prelude_chime': {
        const notes = [293.66, 329.63, 392.0, 440.0, 523.25];
        const baseFreq = notes[(cue.step || 0) % notes.length];
        playWhooshSwell({ fromHz: 180, peakHz: 680 + (cue.step || 0) * 90, toHz: 260, riseSec: 0.9, fallSec: 1.5, gain: 0.095, q: 1.0 });
        playChime(baseFreq, { delay: 0.1, attack: 0.04, decay: 3.1, gain: 0.075, wet: 0.8 });
        playChime(baseFreq * 1.5, { delay: 0.34, attack: 0.05, decay: 2.8, gain: 0.05, wet: 0.84 });
        break;
      }
      case 'waterfall_ascent': {
        playPadChord([65.41, 130.81, 196.0, 261.63, 329.63], 2.8, 0.24, 720);
        playWhooshSwell({ fromHz: 220, peakHz: 1380, toHz: 420, riseSec: 2.1, fallSec: 2.5, gain: 0.16, q: 0.75 });
        playSubImpact({ startFreq: 96, endFreq: 38.0, duration: 2.8, gain: 0.32, delay: 0.15 });
        if (windFilter) {
          const now = ctx.currentTime;
          windFilter.frequency.cancelScheduledValues(now);
          windFilter.frequency.linearRampToValueAtTime(620, now + 3.0);
        }
        break;
      }
      case 'title1': {
        // "Audacity presenta" — crystalline A4 / E5 / F5 bell veil
        playWhooshSwell({ fromHz: 210, peakHz: 940, toHz: 320, riseSec: 1.15, fallSec: 1.8, gain: 0.13, q: 1.1 });
        playChime(440.0, { delay: 0.12, attack: 0.04, decay: 3.8, gain: 0.095, wet: 0.78 });
        playChime(659.25, { delay: 0.36, attack: 0.04, decay: 3.5, gain: 0.075, wet: 0.82 });
        playChime(698.46, { delay: 0.62, attack: 0.06, decay: 3.4, gain: 0.055, wet: 0.85 });
        break;
      }
      case 'turn2': {
        // Expansive turn across the mirror lake: Bbmaj7
        playPadChord([58.27, 116.54, 174.61, 220.0, 293.66], 2.9, 0.22, 540);
        playWhooshSwell({ fromHz: 180, peakHz: 680, toHz: 260, riseSec: 1.2, fallSec: 1.6, gain: 0.11, q: 0.85 });
        if (windFilter) {
          const now = ctx.currentTime;
          windFilter.frequency.cancelScheduledValues(now);
          windFilter.frequency.linearRampToValueAtTime(430, now + 2.6);
        }
        break;
      }
      case 'title2': {
        // "Con total orgullo" — soaring Fmaj9 shimmer
        playPadChord([87.31, 130.81, 174.61, 220.0, 329.63], 2.1, 0.24, 680);
        playWhooshSwell({ fromHz: 260, peakHz: 1120, toHz: 360, riseSec: 1.1, fallSec: 1.9, gain: 0.14, q: 1.15 });
        playChime(349.23, { delay: 0.1, attack: 0.04, decay: 3.6, gain: 0.09, wet: 0.78 });
        playChime(523.25, { delay: 0.34, attack: 0.04, decay: 3.6, gain: 0.08, wet: 0.82 });
        playChime(880.0, { delay: 0.58, attack: 0.05, decay: 3.8, gain: 0.06, wet: 0.86 });
        break;
      }
      case 'turn3': {
        // Rising toward the twin peaks & moon: Cadd9 tension lift
        playPadChord([65.41, 130.81, 196.0, 293.66, 392.0], 2.8, 0.25, 790);
        playWhooshSwell({ fromHz: 220, peakHz: 860, toHz: 340, riseSec: 1.3, fallSec: 2.1, gain: 0.13, q: 1.0 });
        if (windFilter) {
          const now = ctx.currentTime;
          windFilter.frequency.cancelScheduledValues(now);
          windFilter.frequency.linearRampToValueAtTime(560, now + 2.8);
        }
        break;
      }
      case 'brand': {
        // Hero reveal: "Made3dStudio BETA" — warm Dadd9/Lydian bloom + cinematic boom
        playPadChord([73.42, 146.83, 220.0, 293.66, 369.99, 440.0], 2.2, 0.28, 1080);
        playSubImpact({ startFreq: 118, endFreq: 36.7, duration: 3.4, gain: 0.44, delay: 0.18 });
        playWhooshSwell({ fromHz: 220, peakHz: 1480, toHz: 420, riseSec: 0.95, fallSec: 2.4, gain: 0.17, q: 0.9 });
        // Shimmering D-major arpeggio crown
        playChime(293.66, { delay: 0.22, attack: 0.025, decay: 4.4, gain: 0.12, wet: 0.78 });
        playChime(440.0,  { delay: 0.42, attack: 0.025, decay: 4.2, gain: 0.1,  wet: 0.8 });
        playChime(587.33, { delay: 0.62, attack: 0.03,  decay: 4.4, gain: 0.09, wet: 0.82 });
        playChime(659.25, { delay: 0.82, attack: 0.03,  decay: 4.6, gain: 0.075, wet: 0.85 });
        playChime(739.99, { delay: 1.02, attack: 0.04,  decay: 4.8, gain: 0.08, wet: 0.88 });
        playChime(1174.66, { delay: 1.24, attack: 0.05, decay: 4.4, gain: 0.05, wet: 0.92, overtone: 1.5 });
        break;
      }
      case 'hold': {
        // Pure suspended shimmer during the rock-solid hold before zoom
        playChime(880.0, { delay: 0.0, attack: 0.08, decay: 3.8, gain: 0.055, wet: 0.9 });
        playChime(1174.66, { delay: 0.4, attack: 0.1, decay: 3.6, gain: 0.042, wet: 0.92 });
        if (windGain) {
          const now = ctx.currentTime;
          windGain.gain.cancelScheduledValues(now);
          windGain.gain.linearRampToValueAtTime(0.09, now + 1.4);
        }
        break;
      }
      case 'riser': {
        const remainingSec = Math.max(0.8, ((cue.endMs ?? elapsedMs + 2400) - elapsedMs) / 1000);
        playRiser(remainingSec);
        break;
      }
      case 'blackout': {
        // Theatrical final sub boom + fading alpine tail
        playSubImpact({ startFreq: 132, endFreq: 34.0, duration: 2.2, gain: 0.5 });
        playChime(293.66, { delay: 0.0, attack: 0.015, decay: 2.2, gain: 0.11, wet: 0.88 });
        playChime(587.33, { delay: 0.02, attack: 0.02, decay: 2.4, gain: 0.075, wet: 0.92 });
        if (padGain && windGain) {
          const now = ctx.currentTime;
          padGain.gain.cancelScheduledValues(now);
          padGain.gain.setValueAtTime(Math.max(0.0001, padGain.gain.value), now);
          padGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.1);
          windGain.gain.cancelScheduledValues(now);
          windGain.gain.setValueAtTime(Math.max(0.0001, windGain.gain.value), now);
          windGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.0);
        }
        break;
      }
      default:
        break;
    }
  };

  const ensureGraph = () => {
    if (ctx || !AudioCtx || disposed) return Boolean(ctx);
    try {
      ctx = new AudioCtx();
    } catch (_) {
      ctx = null;
      emitState();
      return false;
    }

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-12, ctx.currentTime);
    compressor.knee.setValueAtTime(18, ctx.currentTime);
    compressor.ratio.setValueAtTime(4, ctx.currentTime);
    compressor.attack.setValueAtTime(0.012, ctx.currentTime);
    compressor.release.setValueAtTime(0.24, ctx.currentTime);

    masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    masterGain.gain.linearRampToValueAtTime(MASTER_GAIN_LEVEL, ctx.currentTime + 0.45);

    muteGain = ctx.createGain();
    muteGain.gain.setValueAtTime(muted ? 0.0001 : 1.0, ctx.currentTime);

    dryBus = ctx.createGain();
    dryBus.gain.setValueAtTime(0.88, ctx.currentTime);

    wetBus = ctx.createGain();
    wetBus.gain.setValueAtTime(0.68, ctx.currentTime);

    const convolver = ctx.createConvolver();
    convolver.buffer = createAlpineReverbImpulse(ctx, 3.6, 2.6);

    dryBus.connect(compressor);
    wetBus.connect(convolver);
    convolver.connect(compressor);
    compressor.connect(masterGain);
    masterGain.connect(muteGain);
    muteGain.connect(ctx.destination);

    // Pad bus
    padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.Q.setValueAtTime(0.8, ctx.currentTime);
    padFilter.frequency.setValueAtTime(360, ctx.currentTime);
    padGain = ctx.createGain();
    padGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    padFilter.connect(padGain);
    padGain.connect(dryBus);
    const padWet = ctx.createGain();
    padWet.gain.setValueAtTime(0.58, ctx.currentTime);
    padGain.connect(padWet);
    padWet.connect(wetBus);

    // Continuous alpine wind layer
    pinkNoiseBuf = createNoiseBuffer(ctx, 5.0, true);
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = pinkNoiseBuf;
    windSrc.loop = true;

    windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.Q.setValueAtTime(0.75, ctx.currentTime);
    windFilter.frequency.setValueAtTime(310, ctx.currentTime);

    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(0.09, ctx.currentTime);
    lfoGain.gain.setValueAtTime(110, ctx.currentTime);
    lfo.connect(lfoGain);
    lfoGain.connect(windFilter.frequency);

    windGain = ctx.createGain();
    windGain.gain.setValueAtTime(0.0001, ctx.currentTime);

    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(dryBus);
    windGain.connect(wetBus);

    windSrc.start(ctx.currentTime);
    lfo.start(ctx.currentTime);
    track(windSrc);
    track(lfo);

    ctx.addEventListener?.('statechange', () => emitState());
    return true;
  };

  const syncPadForElapsed = (elapsedMs) => {
    // When unlocking mid-cinematic, jump directly into the matching harmonic act
    const t0 = timeline?.titles?.[0] || { endMs: 9500 };
    const t1 = timeline?.titles?.[1] || { endMs: 16200 };
    const t2 = timeline?.titles?.[2] || { startMs: 19600 };
    if (elapsedMs >= t2.startMs) {
      playPadChord([73.42, 146.83, 220.0, 293.66, 369.99, 440.0], 1.2, 0.26, 980);
    } else if (elapsedMs >= t1.endMs) {
      playPadChord([65.41, 130.81, 196.0, 293.66, 392.0], 1.2, 0.24, 720);
    } else if (elapsedMs >= t0.endMs) {
      playPadChord([58.27, 116.54, 174.61, 220.0, 293.66], 1.2, 0.22, 520);
    } else {
      playPadChord([73.42, 110.0, 174.61, 220.0, 329.63], 1.4, 0.2, 390);
    }
    if (windGain) {
      windGain.gain.setValueAtTime(0.14, ctx.currentTime);
    }
  };

  const removeUnlockListeners = () => {
    if (unlockCleanup) {
      unlockCleanup();
      unlockCleanup = null;
    }
  };

  const tryResume = (currentElapsedMs = 0) => {
    if (disposed || !AudioCtx) return Promise.resolve(false);
    if (!ensureGraph()) return Promise.resolve(false);
    if (ctx.state === 'running') {
      emitState();
      return Promise.resolve(true);
    }
    return ctx
      .resume()
      .then(() => {
        if (disposed) return false;
        removeUnlockListeners();
        if (currentElapsedMs > 120 && !fired.has('opening')) {
          fired.add('opening');
          syncPadForElapsed(currentElapsedMs);
        }
        emitState();
        return true;
      })
      .catch(() => {
        emitState();
        return false;
      });
  };

  const attachUnlockListeners = (getElapsedMs) => {
    if (unlockCleanup || !win?.addEventListener || disposed) return;
    const onGesture = (ev) => {
      // Skip if user clicked directly on the audio toggle button (handled there)
      if (ev?.target?.closest?.('.m3d-cine-audio-btn')) return;
      if (!muted) {
        tryResume(typeof getElapsedMs === 'function' ? getElapsedMs() : 0);
      }
    };
    win.addEventListener('pointerdown', onGesture, { passive: true });
    win.addEventListener('keydown', onGesture, { passive: true });
    unlockCleanup = () => {
      win.removeEventListener('pointerdown', onGesture);
      win.removeEventListener('keydown', onGesture);
    };
  };

  return {
    cues,
    isMuted: () => muted,
    getState: () => emitState(),
    start(getElapsedMs = () => 0) {
      if (started || disposed) return;
      started = true;
      if (!AudioCtx) {
        emitState();
        return;
      }
      ensureGraph();
      attachUnlockListeners(getElapsedMs);
      if (!muted) {
        tryResume(0);
      } else {
        emitState();
      }
    },
    update(elapsedMs) {
      if (disposed || !ctx || ctx.state !== 'running' || muted) return;
      for (let i = 0; i < cues.length; i++) {
        const cue = cues[i];
        if (fired.has(cue.id)) continue;
        if (elapsedMs >= cue.atMs) {
          fired.add(cue.id);
          // Skip stale one-shot cues if audio unlocked well past them (except hold/riser/blackout)
          const lateMs = elapsedMs - cue.atMs;
          if (lateMs > 1800 && cue.kind !== 'hold' && cue.kind !== 'riser' && cue.kind !== 'blackout') {
            continue;
          }
          triggerCue(cue, elapsedMs);
        }
      }
    },
    setMuted(nextMuted, currentElapsedMs = 0) {
      muted = writeCinematicMutedPreference(Boolean(nextMuted), storage);
      if (!ctx) {
        if (!muted) tryResume(currentElapsedMs);
        emitState();
        return muted;
      }
      if (muteGain) {
        const now = ctx.currentTime;
        muteGain.gain.cancelScheduledValues(now);
        muteGain.gain.setValueAtTime(safeGain(muteGain.gain.value), now);
        muteGain.gain.linearRampToValueAtTime(muted ? 0.0001 : 1.0, now + 0.14);
      }
      if (!muted) {
        if (ctx.state === 'suspended') {
          tryResume(currentElapsedMs);
        } else if (!fired.has('opening')) {
          fired.add('opening');
          syncPadForElapsed(currentElapsedMs);
        }
      }
      emitState();
      return muted;
    },
    toggleMute(currentElapsedMs = 0) {
      // If browser blocked autoplay and user clicks the button, unmute & resume instead of muting!
      if (!muted && ctx && ctx.state === 'suspended') {
        tryResume(currentElapsedMs);
        return false;
      }
      return this.setMuted(!muted, currentElapsedMs);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      removeUnlockListeners();
      if (ctx && masterGain) {
        try {
          const now = ctx.currentTime;
          masterGain.gain.cancelScheduledValues(now);
          masterGain.gain.setValueAtTime(safeGain(masterGain.gain.value), now);
          masterGain.gain.exponentialRampToValueAtTime(0.0001, now + FADE_OUT_MS / 1000);
        } catch (_) {}
      }
      const closingCtx = ctx;
      const nodesToStop = activeNodes;
      activeNodes = [];
      padOscs = [];
      ctx = null;
      emitState();

      if (closingCtx) {
        const timer = setTimeout(() => {
          for (const n of nodesToStop) stopAndClear(n);
          try {
            closingCtx.close?.();
          } catch (_) {}
        }, FADE_OUT_MS + 80);
        timer?.unref?.();
      }
    },
  };
}
