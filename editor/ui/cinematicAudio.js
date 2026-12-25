/**
 * Procedural Web Audio orchestral film score & spatial alpine sound design
 * for the Made3dStudio 3D splash cinematic.
 * Zero external audio assets — runs seamlessly offline / PWA.
 *
 * Full ~63.5s Harmonic & Emotional Arc (D minor -> F major -> Asus4 -> Dmaj9 Lydian):
 *  - 0.0s – 20.6s:  Mystic moonlit river canyon — Dm9 -> Bbmaj7 -> Gm9 -> Cadd9
 *                   Warm stereo strings, felt piano arpeggios, cello counter-melody & flowing river.
 *  - 20.6s – 32.0s: Waterfall approach & climb — surging waterfall mist roar, rising piano ostinato,
 *                   taiko momentum, opening into luminous Fmaj9 over Lago Alpino.
 *  - 32.0s – 51.6s: Alpine labyrinth turns — soaring French horn & felt piano main theme across
 *                   Dm9 -> Bbmaj7 ("Audacity presenta"), Fmaj9 -> Gm9 ("Con total orgullo"),
 *                   Cadd9 -> Asus4/E anticipation lift.
 *  - 51.6s – 63.5s: Hero reveal ("Made3dStudio BETA") — triumphant Dadd9/Dmaj9 Lydian orchestral
 *                   bloom, booming taiko & sub impact, crystalline harp cascade, hold, riser & blackout.
 */

export const CINEMATIC_AUDIO_MUTED_KEY = 'made3d_cine_muted_v1';

const MASTER_GAIN_LEVEL = 0.78;
const FADE_OUT_MS = 950;
const BEAT_MS = 833; // ~72 BPM majestic cinematic pulse

// Note frequency helpers (A4 = 440 Hz equal temperament)
const NOTE_INDEX = {
  C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5,
  'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11,
};

function hz(noteName) {
  const m = /^([A-G][#b]?)(-?\d)$/.exec(String(noteName || ''));
  if (!m) return 440;
  const semi = NOTE_INDEX[m[1]] + (Number(m[2]) + 1) * 12;
  return 440 * Math.pow(2, (semi - 69) / 12);
}

function chordHz(notes) {
  return notes.map(hz);
}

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
      id: 'waterfall_approach',
      atMs: Math.max(0, Math.round(preludeDurationMs * 0.644)),
      kind: 'waterfall_approach',
    });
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

/**
 * Pure helper generating the continuous evolving orchestral score events
 * (chords, felt-piano arpeggios, lyrical horn melodies, and taiko pulses)
 * scaled precisely to any splash timeline.
 */
export function buildCinematicScoreEvents(timeline) {
  if (!timeline || timeline.reducedMotion) return [];
  const pMs = Number(timeline.preludeDurationMs) || 0;
  const holdStartMs = Number(timeline.holdStartMs) || (pMs + 25000);
  const tBrand = Number(timeline.titles?.[2]?.startMs) || (pMs + 19600);
  const events = [];
  let seq = 0;
  const push = (atMs, kind, data) => {
    if (atMs >= 0 && atMs < holdStartMs + 2200) {
      events.push({ id: `sc_${seq++}_${kind}`, atMs: Math.round(atMs), kind, ...data });
    }
  };

  if (pMs > 0) {
    // Act I: Flowing forest river & waterfall canyon (0 -> ~32s)
    const sections = [
      {
        start: 0,
        end: 5200,
        chord: ['D2', 'A2', 'F3', 'C4', 'E4'],
        filterHz: 480,
        padGain: 0.19,
        arp: ['D4', 'A4', 'F4', 'E4', 'D4', 'A3', 'F4', 'A4'],
        arpStepMs: 650,
        arpVel: 0.10,
        melody: [[1800, 'A4', 2.4, 0.065, 'horn'], [3800, 'G4', 1.9, 0.055, 'horn']],
        taikoBeats: [],
      },
      {
        start: 5200,
        end: 10400,
        chord: ['Bb1', 'F2', 'D3', 'A3', 'C4'],
        filterHz: 560,
        padGain: 0.21,
        arp: ['D4', 'F4', 'A4', 'C5', 'A4', 'F4', 'D4', 'F4'],
        arpStepMs: 620,
        arpVel: 0.11,
        melody: [[5400, 'D5', 2.2, 0.08, 'piano'], [7600, 'C5', 1.8, 0.075, 'piano'], [9100, 'A4', 2.0, 0.08, 'horn']],
        taikoBeats: [5200],
      },
      {
        start: 10400,
        end: 15600,
        chord: ['G1', 'D2', 'Bb2', 'F3', 'A3'],
        filterHz: 620,
        padGain: 0.22,
        arp: ['Bb3', 'D4', 'F4', 'A4', 'G4', 'F4', 'D4', 'A4'],
        arpStepMs: 580,
        arpVel: 0.115,
        melody: [[10600, 'Bb4', 2.2, 0.085, 'horn'], [12900, 'A4', 1.6, 0.075, 'piano'], [14200, 'F4', 2.0, 0.08, 'horn']],
        taikoBeats: [10400, 13000],
      },
      {
        start: 15600,
        end: 20600,
        chord: ['C2', 'G2', 'E3', 'D4', 'G4'],
        filterHz: 740,
        padGain: 0.24,
        arp: ['C4', 'E4', 'G4', 'D5', 'C5', 'G4', 'E4', 'G4'],
        arpStepMs: 520,
        arpVel: 0.125,
        melody: [[15800, 'G4', 2.0, 0.095, 'horn'], [17900, 'A4', 1.8, 0.095, 'horn'], [19400, 'C5', 2.2, 0.10, 'piano']],
        taikoBeats: [15600, 17260, 18920],
      },
      {
        start: 20600,
        end: 25800,
        chord: ['D2', 'A2', 'F3', 'A3', 'D4', 'E4'],
        filterHz: 940,
        padGain: 0.26,
        arp: ['D4', 'F4', 'A4', 'D5', 'E5', 'D5', 'A4', 'F4', 'D4', 'A4', 'D5', 'F5'],
        arpStepMs: 416,
        arpVel: 0.135,
        melody: [[20800, 'D5', 2.4, 0.11, 'horn'], [23300, 'E5', 2.1, 0.115, 'horn'], [24600, 'F5', 1.8, 0.11, 'piano']],
        taikoBeats: [20600, 22260, 23920, 24750, 25350],
      },
      {
        start: 25800,
        end: pMs,
        chord: ['F1', 'C2', 'A2', 'E3', 'G3', 'C4'],
        filterHz: 1120,
        padGain: 0.28,
        arp: ['F4', 'A4', 'C5', 'E5', 'G5', 'E5', 'C5', 'A4'],
        arpStepMs: 440,
        arpVel: 0.13,
        melody: [[26000, 'G5', 2.6, 0.095, 'chime'], [27800, 'A4', 2.8, 0.12, 'horn'], [29800, 'C5', 2.4, 0.11, 'horn']],
        taikoBeats: [25800, 27460, 29120],
      },
    ];

    for (const sec of sections) {
      push(sec.start, 'strings', { notes: sec.chord, glide: 2.2, gain: sec.padGain, filterHz: sec.filterHz });
      let stepIdx = 0;
      for (let t = sec.start + 180; t < sec.end - 180; t += sec.arpStepMs) {
        const note = sec.arp[stepIdx % sec.arp.length];
        const accent = stepIdx % 4 === 0 ? 1.18 : 0.9;
        const pan = -0.35 + ((stepIdx % 8) / 7) * 0.7;
        push(t, 'piano', { note, vel: sec.arpVel * accent, decay: 2.3, pan });
        stepIdx++;
      }
      for (const [mt, note, dur, vel, voice] of sec.melody) {
        push(mt, voice, { note, dur, vel, pan: voice === 'horn' ? -0.14 : 0.18 });
      }
      for (let ti = 0; ti < sec.taikoBeats.length; ti++) {
        push(sec.taikoBeats[ti], 'taiko', { gain: 0.16 + Math.min(0.18, ti * 0.045), pitch: ti === 0 ? 96 : 112 });
      }
    }
  }

  // Act II: Alpine Sanctuary Flight (pMs -> blackout)
  const act2Start = pMs;
  const act2Sections = [
    {
      start: act2Start,
      end: act2Start + 5200,
      chord: ['D2', 'A2', 'F3', 'C4', 'E4'],
      filterHz: 760,
      padGain: 0.24,
      arp: ['D4', 'A4', 'E5', 'F4', 'A4', 'D5', 'C5', 'A4'],
      arpStepMs: 560,
      arpVel: 0.115,
      melody: [[act2Start + 600, 'A4', 2.8, 0.105, 'horn'], [act2Start + 3400, 'F4', 2.2, 0.095, 'horn']],
      taikoBeats: [act2Start + 1200, act2Start + 3700],
    },
    {
      start: act2Start + 5200,
      end: act2Start + 10200,
      chord: ['Bb1', 'F2', 'D3', 'A3', 'C4', 'F4'],
      filterHz: 860,
      padGain: 0.26,
      arp: ['Bb3', 'F4', 'A4', 'D5', 'C5', 'A4', 'F4', 'D4'],
      arpStepMs: 500,
      arpVel: 0.125,
      melody: [[act2Start + 5500, 'D5', 2.5, 0.115, 'horn'], [act2Start + 7900, 'C5', 2.2, 0.11, 'horn']],
      taikoBeats: [act2Start + 5200, act2Start + 6860, act2Start + 8520],
    },
    {
      start: act2Start + 10200,
      end: act2Start + 15000,
      chord: ['F1', 'C2', 'A2', 'E3', 'G3', 'C4'],
      filterHz: 980,
      padGain: 0.27,
      arp: ['F4', 'A4', 'C5', 'E5', 'D5', 'C5', 'A4', 'G4'],
      arpStepMs: 460,
      arpVel: 0.13,
      melody: [[act2Start + 10500, 'F5', 2.6, 0.12, 'horn'], [act2Start + 13100, 'E5', 2.2, 0.11, 'piano']],
      taikoBeats: [act2Start + 10200, act2Start + 11860, act2Start + 13520],
    },
    {
      // Anticipation turn lifting into Hero Reveal (Asus4 / C -> Dmaj9!)
      start: act2Start + 15000,
      end: Math.max(act2Start + 15600, tBrand - 260),
      chord: ['A1', 'E2', 'A2', 'D3', 'E3', 'G3', 'D4'],
      filterHz: 1180,
      padGain: 0.29,
      arp: ['A3', 'E4', 'A4', 'D5', 'E5', 'A5', 'E5', 'D5'],
      arpStepMs: 360,
      arpVel: 0.135,
      melody: [[act2Start + 15200, 'E5', 2.4, 0.125, 'horn'], [act2Start + 17400, 'G5', 1.8, 0.115, 'horn']],
      taikoBeats: [
        act2Start + 15000, act2Start + 16250, act2Start + 17200,
        act2Start + 17900, act2Start + 18450, act2Start + 18900,
      ],
    },
  ];

  for (const sec of act2Sections) {
    if (sec.end <= sec.start) continue;
    push(sec.start, 'strings', { notes: sec.chord, glide: 2.0, gain: sec.padGain, filterHz: sec.filterHz });
    let stepIdx = 0;
    for (let t = sec.start + 150; t < sec.end - 150; t += sec.arpStepMs) {
      const note = sec.arp[stepIdx % sec.arp.length];
      const accent = stepIdx % 4 === 0 ? 1.2 : 0.92;
      const pan = -0.4 + ((stepIdx % 8) / 7) * 0.8;
      push(t, 'piano', { note, vel: sec.arpVel * accent, decay: 2.5, pan });
      stepIdx++;
    }
    for (const [mt, note, dur, vel, voice] of sec.melody) {
      if (mt < sec.end) push(mt, voice, { note, dur, vel, pan: voice === 'horn' ? -0.1 : 0.2 });
    }
    for (let ti = 0; ti < sec.taikoBeats.length; ti++) {
      if (sec.taikoBeats[ti] < sec.end) {
        push(sec.taikoBeats[ti], 'taiko', { gain: 0.2 + Math.min(0.24, ti * 0.045), pitch: ti % 2 === 0 ? 92 : 108 });
      }
    }
  }

  // Hero theme notes ringing majestically right after "Made3dStudio BETA" reveals
  push(tBrand + 150, 'horn', { note: 'A4', dur: 2.8, vel: 0.14, pan: -0.08 });
  push(tBrand + 150, 'horn', { note: 'F#4', dur: 2.8, vel: 0.10, pan: 0.12 });
  push(tBrand + 1750, 'horn', { note: 'D5', dur: 3.4, vel: 0.15, pan: 0.0 });
  push(tBrand + 1750, 'piano', { note: 'D3', vel: 0.20, decay: 4.5, pan: -0.25 });
  push(tBrand + 1750, 'piano', { note: 'A3', vel: 0.16, decay: 4.2, pan: -0.1 });
  push(tBrand + 1950, 'piano', { note: 'F#4', vel: 0.15, decay: 4.2, pan: 0.12 });
  push(tBrand + 2150, 'piano', { note: 'E5', vel: 0.14, decay: 4.2, pan: 0.24 });
  push(tBrand + 2350, 'piano', { note: 'A5', vel: 0.13, decay: 4.0, pan: 0.34 });
  push(tBrand + 1750, 'taiko', { gain: 0.30, pitch: 82 });
  push(tBrand + 3400, 'piano', { note: 'F#5', vel: 0.115, decay: 3.8, pan: -0.22 });
  push(tBrand + 3900, 'chime', { note: 'D6', vel: 0.06, dur: 3.8, pan: 0.28 });
  push(tBrand + 4450, 'piano', { note: 'A4', vel: 0.11, decay: 3.6, pan: -0.14 });

  // Tightening taiko heartbeat pulse leading into zoom riser
  const riserLeadMs = Math.max(tBrand + 2600, holdStartMs);
  for (let i = 0; i < 6; i++) {
    const u = i / 5;
    push(riserLeadMs + i * 420, 'taiko', { gain: 0.14 + u * 0.2, pitch: 88 + u * 26 });
  }

  return events.sort((a, b) => a.atMs - b.atMs);
}

function createNoiseBuffer(ctx, durationSec = 5.0, pink = true) {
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

    // Paul Kellet pink-noise approximation for smooth natural alpine wind & rushing water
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

function safeFreq(v) {
  return Math.max(20, Math.min(20000, Number(v) || 440));
}

function safeGain(v) {
  return Math.max(0.0001, Math.min(1.5, Number(v) || 0.0001));
}

function createStereoPannerOrPass(ctx, panValue) {
  try {
    if (typeof ctx.createStereoPanner === 'function') {
      const p = ctx.createStereoPanner();
      p.pan.setValueAtTime(Math.max(-1, Math.min(1, Number(panValue) || 0)), ctx.currentTime);
      return p;
    }
  } catch (_) {
    /* fallback to centered dry/wet routing */
  }
  return null;
}

export function playSilentUnlockPulse(ctx) {
  if (!ctx || typeof ctx.createBuffer !== 'function' || typeof ctx.createBufferSource !== 'function') return;
  try {
    const buf = ctx.createBuffer(1, 1, ctx.sampleRate || 44100);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    src.start(0);
    src.stop?.(0);
  } catch (_) {
    /* ignore browsers that disallow silent unlock pulses */
  }
}

export function createCinematicAudioEngine({
  win = typeof window !== 'undefined' ? window : null,
  timeline = null,
  storage = getDefaultStorage(),
  onStateChange = null,
} = {}) {
  const AudioCtx = win?.AudioContext || win?.webkitAudioContext || null;
  const cues = buildCinematicAudioCues(timeline);
  const scoreEvents = buildCinematicScoreEvents(timeline);
  const fired = new Set();
  const firedScore = new Set();

  let ctx = null;
  let masterGain = null;
  let muteGain = null;
  let dryBus = null;
  let wetBus = null;
  let busLeft = null;
  let busCenter = null;
  let busRight = null;
  let delayIn = null;
  let padFilter = null;
  let padGain = null;
  let windFilter = null;
  let windGain = null;
  let riverFilter = null;
  let riverGain = null;
  let pinkNoiseBuf = null;
  let activeNodes = [];
  let padOscs = [];
  let muted = readCinematicMutedPreference(storage);
  let disposed = false;
  let started = false;
  let unlockCleanup = null;
  let lastState = 'idle'; // 'idle' | 'playing' | 'blocked' | 'muted' | 'unavailable'
  let lastAmbientUpdateMs = -1000;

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

  const track = (node, cleanupNodes = null) => {
    if (!node) return node;
    activeNodes.push(node);
    // Prune completed one-shot nodes (and their helper panner/send gains) to keep the audio graph light
    if ('onended' in node && node.loop !== true) {
      node.onended = () => {
        const idx = activeNodes.indexOf(node);
        if (idx >= 0) activeNodes.splice(idx, 1);
        try { node.disconnect?.(); } catch (_) {}
        if (Array.isArray(cleanupNodes)) {
          for (const extra of cleanupNodes) {
            try { extra?.disconnect?.(); } catch (_) {}
          }
        }
      };
    }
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

  const pickStereoBus = (panValue) => {
    const p = Number(panValue) || 0;
    if (p < -0.18 && busLeft) return busLeft;
    if (p > 0.18 && busRight) return busRight;
    return busCenter || dryBus;
  };

  const connectWithPan = (sourceNode, panValue, dryAmount = 0.72, wetAmount = 0.65, sendDelay = false) => {
    const created = [];
    const targetBus = pickStereoBus(panValue);

    if (dryAmount > 0.001 && targetBus) {
      const dg = ctx.createGain();
      dg.gain.setValueAtTime(dryAmount, ctx.currentTime);
      sourceNode.connect(dg);
      dg.connect(targetBus);
      created.push(dg);
    }
    if (wetAmount > 0.001 && wetBus) {
      const wg = ctx.createGain();
      wg.gain.setValueAtTime(wetAmount, ctx.currentTime);
      sourceNode.connect(wg);
      wg.connect(wetBus);
      created.push(wg);
    }
    if (sendDelay && delayIn) {
      const dl = ctx.createGain();
      dl.gain.setValueAtTime(0.24, ctx.currentTime);
      sourceNode.connect(dl);
      dl.connect(delayIn);
      created.push(dl);
    }
    return created;
  };

  /**
   * Lush wide-stereo orchestral strings / choir pad with subtle vibrato & breath.
   */
  const playPadChord = (freqs, glideSec = 2.4, gainTarget = 0.22, filterHz = 680) => {
    if (!ctx || !padGain || !padFilter || disposed) return;
    const now = ctx.currentTime;
    const nextOscs = [];

    // Lean orchestral voicing (1 warm voice per note with gentle stereo detuning) to stay buttery-smooth alongside 3D WebGL
    for (let i = 0; i < freqs.length; i++) {
      const f = freqs[i];
      const isBass = i === 0;
      const osc = ctx.createOscillator();
      const voiceGain = ctx.createGain();
      osc.type = isBass ? 'triangle' : (i % 2 === 1 ? 'sawtooth' : 'triangle');
      osc.frequency.setValueAtTime(safeFreq(f), now);
      osc.detune.setValueAtTime(isBass ? 0 : (i % 2 === 1 ? -6.5 : 6.5), now);
      const baseAmp = isBass ? 0.56 : (i % 2 === 1 ? 0.25 : 0.34);
      const voiceAmp = baseAmp / Math.max(1.8, freqs.length * 0.45);
      voiceGain.gain.setValueAtTime(0.0001, now);
      voiceGain.gain.linearRampToValueAtTime(voiceAmp, now + Math.max(0.35, glideSec * 0.85));
      osc.connect(voiceGain);
      voiceGain.connect(padFilter);
      osc.start(now);
      nextOscs.push({ osc, voiceGain });
      track(osc, [voiceGain]);
    }

    // Smooth orchestral crossfade from previous chord
    const oldOscs = padOscs;
    padOscs = nextOscs;
    for (const old of oldOscs) {
      try {
        old.voiceGain.gain.cancelScheduledValues(now);
        old.voiceGain.gain.setValueAtTime(safeGain(old.voiceGain.gain.value), now);
        old.voiceGain.gain.exponentialRampToValueAtTime(0.0001, now + Math.min(1.6, glideSec));
        old.osc.stop(now + Math.min(1.6, glideSec) + 0.08);
      } catch (_) {}
    }

    try {
      padFilter.frequency.cancelScheduledValues(now);
      padFilter.frequency.setValueAtTime(Math.max(100, padFilter.frequency.value), now);
      padFilter.frequency.exponentialRampToValueAtTime(safeFreq(filterHz), now + glideSec);
      padGain.gain.cancelScheduledValues(now);
      padGain.gain.setValueAtTime(safeGain(padGain.gain.value), now);
      padGain.gain.linearRampToValueAtTime(gainTarget, now + glideSec);
    } catch (_) {}
  };

  /**
   * Warm acoustic-inspired alpine felt piano / harp note with velocity-mapped brightness.
   */
  const playPianoNote = (freq, { vel = 0.12, decay = 2.6, pan = 0, delay = 0 } = {}) => {
    if (!ctx || !dryBus || !wetBus || disposed) return;
    const t = ctx.currentTime + Math.max(0, delay);
    const f = safeFreq(freq);

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const env = ctx.createGain();

    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(f, t);
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(safeFreq(f * 2.0), t);

    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.30, t);
    g2.gain.exponentialRampToValueAtTime(0.04, t + decay * 0.55);

    // Warm velocity-mapped felt hammer filter closing smoothly as string rings
    lp.type = 'lowpass';
    lp.Q.setValueAtTime(0.7, t);
    const brightHz = Math.min(4600, f * (4.0 + vel * 8.5));
    lp.frequency.setValueAtTime(safeFreq(brightHz), t);
    lp.frequency.exponentialRampToValueAtTime(safeFreq(Math.max(260, f * 1.45)), t + decay * 0.85);

    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(safeGain(vel * 1.08), t + 0.014);
    env.gain.exponentialRampToValueAtTime(safeGain(vel * 0.38), t + 0.24);
    env.gain.exponentialRampToValueAtTime(0.0001, t + decay);

    osc1.connect(lp);
    osc2.connect(g2); g2.connect(lp);
    lp.connect(env);
    const routeNodes = connectWithPan(env, pan, 0.78, 0.70, true);

    const stopAt = t + decay + 0.12;
    osc1.start(t); osc2.start(t);
    osc1.stop(stopAt); osc2.stop(stopAt);
    track(osc1, [lp, env, g2, ...routeNodes]); track(osc2);
  };

  /**
   * Noble warm French horn / cello expressive swell for the main cinematic melody.
   */
  const playHornNote = (freq, { dur = 2.4, vel = 0.1, pan = -0.1, delay = 0 } = {}) => {
    if (!ctx || !dryBus || !wetBus || disposed) return;
    const t = ctx.currentTime + Math.max(0, delay);
    const f = safeFreq(freq);

    const oscA = ctx.createOscillator();
    const sub = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const env = ctx.createGain();
    const vib = ctx.createOscillator();
    const vibGain = ctx.createGain();

    oscA.type = 'sawtooth';
    sub.type = 'sine';
    oscA.frequency.setValueAtTime(f, t);
    sub.frequency.setValueAtTime(safeFreq(f * 0.5), t);

    // Subtle human-like delayed vibrato
    vib.type = 'sine';
    vib.frequency.setValueAtTime(4.9, t);
    vibGain.gain.setValueAtTime(0.0, t);
    vibGain.gain.linearRampToValueAtTime(5.5, t + Math.min(0.65, dur * 0.45));
    vib.connect(vibGain);
    vibGain.connect(oscA.detune);

    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.32, t);

    // Warm brass swell: filter opens smoothly into the note's peak then relaxes
    const attack = Math.min(0.55, dur * 0.28);
    const peakHz = Math.min(2500, f * 4.2);
    lp.type = 'lowpass';
    lp.Q.setValueAtTime(1.05, t);
    lp.frequency.setValueAtTime(safeFreq(f * 1.1), t);
    lp.frequency.exponentialRampToValueAtTime(safeFreq(peakHz), t + attack);
    lp.frequency.exponentialRampToValueAtTime(safeFreq(f * 1.35), t + dur);

    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(safeGain(vel * 1.12), t + attack);
    env.gain.setValueAtTime(safeGain(vel * 1.0), t + dur * 0.68);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.35);

    oscA.connect(lp);
    sub.connect(subGain); subGain.connect(lp);
    lp.connect(env);
    const routeNodes = connectWithPan(env, pan, 0.72, 0.80, false);

    const stopAt = t + dur + 0.42;
    oscA.start(t); sub.start(t); vib.start(t);
    oscA.stop(stopAt); sub.stop(stopAt); vib.stop(stopAt);
    track(oscA, [lp, env, subGain, vibGain, ...routeNodes]); track(sub); track(vib);
  };

  /**
   * Deep cinematic taiko / orchestral timpani hit for rhythmic momentum & reveals.
   */
  const playTaikoHit = ({ gain = 0.24, pitch = 104, delay = 0 } = {}) => {
    if (!ctx || !pinkNoiseBuf || !dryBus || !wetBus || disposed) return;
    const t = ctx.currentTime + Math.max(0, delay);

    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(safeFreq(pitch * 1.4), t);
    osc.frequency.exponentialRampToValueAtTime(safeFreq(pitch * 0.46), t + 0.28);

    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(safeGain(gain), t + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 1.05);

    osc.connect(env);
    const routeA = connectWithPan(env, 0.0, 0.88, 0.48, false);
    osc.start(t);
    osc.stop(t + 1.15);
    track(osc, [env, ...routeA]);

    // Subtle soft leather mallet thump
    const nSrc = ctx.createBufferSource();
    nSrc.buffer = pinkNoiseBuf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(420, t);
    lp.frequency.exponentialRampToValueAtTime(110, t + 0.16);
    const nEnv = ctx.createGain();
    nEnv.gain.setValueAtTime(0.0001, t);
    nEnv.gain.linearRampToValueAtTime(safeGain(gain * 0.55), t + 0.008);
    nEnv.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);

    nSrc.connect(lp);
    lp.connect(nEnv);
    const routeB = connectWithPan(nEnv, 0.0, 0.78, 0.42, false);
    nSrc.start(t);
    nSrc.stop(t + 0.28);
    track(nSrc, [lp, nEnv, ...routeB]);
  };

  /**
   * Upgraded stereo crystalline glass-harp shimmer accent (replaces bare sine pings).
   */
  const playChime = (freq, { delay = 0, attack = 0.03, decay = 3.4, gain = 0.09, wet = 0.84, overtone = 2.0, pan = 0 } = {}) => {
    if (!ctx || !dryBus || !wetBus || disposed) return;
    const t = ctx.currentTime + Math.max(0, delay);
    const f = safeFreq(freq);

    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const env = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(f, t);
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(safeFreq(f * overtone), t);

    const o2Gain = ctx.createGain();
    o2Gain.gain.setValueAtTime(0.22, t);

    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(safeGain(gain * 1.08), t + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);

    osc.connect(env);
    osc2.connect(o2Gain); o2Gain.connect(env);
    const routeNodes = connectWithPan(env, pan, 1 - wet * 0.45, wet, true);

    const stopAt = t + attack + decay + 0.12;
    osc.start(t); osc2.start(t);
    osc.stop(stopAt); osc2.stop(stopAt);
    track(osc, [env, o2Gain, ...routeNodes]); track(osc2);
  };

  const playSubImpact = ({ startFreq = 112, endFreq = 35, duration = 2.8, gain = 0.44, delay = 0 } = {}) => {
    if (!ctx || !dryBus || !wetBus || disposed) return;
    const t = ctx.currentTime + Math.max(0, delay);

    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(safeFreq(startFreq), t);
    osc.frequency.exponentialRampToValueAtTime(safeFreq(endFreq), t + Math.min(0.68, duration * 0.4));

    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(safeGain(gain), t + 0.025);
    env.gain.exponentialRampToValueAtTime(0.0001, t + duration);

    osc.connect(env);
    const routeNodes = connectWithPan(env, 0, 0.92, 0.45, false);
    osc.start(t);
    osc.stop(t + duration + 0.16);
    track(osc, [env, ...routeNodes]);
  };

  const playWhooshSwell = ({ fromHz = 180, peakHz = 1150, toHz = 260, riseSec = 1.2, fallSec = 1.8, gain = 0.16, q = 1.1 } = {}) => {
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
    env.gain.linearRampToValueAtTime(safeGain(gain), t + riseSec);
    env.gain.exponentialRampToValueAtTime(0.0001, t + riseSec + fallSec);

    src.connect(filter);
    filter.connect(env);
    connectWithPan(env, 0, 0.72, 0.58, false);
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
    bp.Q.setValueAtTime(1.5, t);
    bp.frequency.setValueAtTime(180, t);
    bp.frequency.exponentialRampToValueAtTime(3200, t + dur);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.0001, t);
    nGain.gain.exponentialRampToValueAtTime(0.30, t + dur * 0.94);
    nGain.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.08);
    src.connect(bp);
    bp.connect(nGain);
    connectWithPan(nGain, 0, 0.85, 0.72, false);
    src.start(t);
    src.stop(t + dur + 0.15);
    track(src);

    // Rising wide-stereo orchestral harmonic drone (D3 -> D4 + A3 -> A4 + F#3 -> F#4)
    for (const [f0, f1, amp, pan] of [
      [hz('D3'), hz('D4'), 0.095, -0.35],
      [hz('A3'), hz('A4'), 0.085, 0.35],
      [hz('F#3'), hz('F#4'), 0.06, 0.0],
    ]) {
      const osc = ctx.createOscillator();
      const og = ctx.createGain();
      const lp = ctx.createBiquadFilter();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f0, t);
      osc.frequency.exponentialRampToValueAtTime(f1, t + dur);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(380, t);
      lp.frequency.exponentialRampToValueAtTime(2800, t + dur);
      og.gain.setValueAtTime(0.0001, t);
      og.gain.exponentialRampToValueAtTime(amp, t + dur * 0.94);
      og.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.06);
      osc.connect(lp);
      lp.connect(og);
      connectWithPan(og, pan, 0.75, 0.75, false);
      osc.start(t);
      osc.stop(t + dur + 0.15);
      track(osc);
    }

    if (padFilter) {
      try {
        padFilter.frequency.cancelScheduledValues(t);
        padFilter.frequency.setValueAtTime(Math.max(140, padFilter.frequency.value), t);
        padFilter.frequency.exponentialRampToValueAtTime(1750, t + dur);
      } catch (_) {}
    }
  };

  /**
   * Dynamically shapes continuous forest river / roaring waterfall / high alpine wind
   * strictly matched to where the camera is flying along the 63.5s cinematic.
   */
  const updateAmbience = (elapsedMs) => {
    if (!ctx || !riverGain || !riverFilter || !windGain || !windFilter) return;
    if (elapsedMs - lastAmbientUpdateMs < 180) return;
    lastAmbientUpdateMs = elapsedMs;

    const pMs = Number(timeline?.preludeDurationMs) || 0;
    const blackoutMs = Number(timeline?.blackoutStartMs) || 62000;
    const now = ctx.currentTime;

    let targetRiverGain = 0.0001;
    let targetRiverHz = 420;
    let targetWindGain = 0.09;
    let targetWindHz = 340;

    if (pMs > 0 && elapsedMs < pMs + 4000) {
      const u = elapsedMs / pMs;
      if (u < 0.62) {
        // Gentle moonlit forest river babble rising gradually as we head upstream
        const rise = u / 0.62;
        targetRiverGain = 0.045 + rise * 0.075;
        targetRiverHz = 380 + rise * 260;
        targetWindGain = 0.075 + rise * 0.03;
        targetWindHz = 300 + rise * 80;
      } else if (u < 0.92) {
        // Roaring misty waterfall crest as camera climbs up the cliff face!
        const peak = Math.sin(((u - 0.62) / 0.30) * Math.PI);
        targetRiverGain = 0.12 + peak * 0.18;
        targetRiverHz = 640 + peak * 580;
        targetWindGain = 0.105 + peak * 0.09;
        targetWindHz = 380 + peak * 300;
      } else {
        // Emerging quietly above the waterfall onto serene moonlit Lago Alpino
        const calm = Math.min(1, (elapsedMs - pMs * 0.92) / (pMs * 0.08 + 4000));
        targetRiverGain = Math.max(0.008, 0.12 * (1 - calm));
        targetRiverHz = 640 - calm * 320;
        targetWindGain = 0.11 - calm * 0.02;
        targetWindHz = 460 - calm * 100;
      }
    } else if (elapsedMs < blackoutMs) {
      targetRiverGain = 0.008;
      targetRiverHz = 280;
      targetWindGain = 0.085;
      targetWindHz = 390;
    }

    try {
      riverGain.gain.setTargetAtTime(targetRiverGain, now, 0.35);
      riverFilter.frequency.setTargetAtTime(safeFreq(targetRiverHz), now, 0.4);
      windGain.gain.setTargetAtTime(targetWindGain, now, 0.4);
      windFilter.frequency.setTargetAtTime(safeFreq(targetWindHz), now, 0.45);
    } catch (_) {}
  };

  const triggerScoreEvent = (ev) => {
    if (!ctx || disposed) return;
    switch (ev.kind) {
      case 'strings':
        playPadChord(chordHz(ev.notes), ev.glide || 2.2, ev.gain || 0.22, ev.filterHz || 680);
        break;
      case 'piano':
        playPianoNote(hz(ev.note), { vel: ev.vel || 0.12, decay: ev.decay || 2.4, pan: ev.pan || 0 });
        break;
      case 'horn':
        playHornNote(hz(ev.note), { dur: ev.dur || 2.4, vel: ev.vel || 0.10, pan: ev.pan || 0 });
        break;
      case 'taiko':
        playTaikoHit({ gain: ev.gain || 0.2, pitch: ev.pitch || 100 });
        break;
      case 'chime':
        playChime(hz(ev.note), { gain: ev.vel || 0.08, decay: ev.dur || 3.2, pan: ev.pan || 0 });
        break;
      default:
        break;
    }
  };

  const triggerCue = (cue, elapsedMs) => {
    if (!ctx || disposed) return;
    switch (cue.kind) {
      case 'opening': {
        if (!scoreEvents.length) {
          playPadChord(chordHz(['D2', 'A2', 'F3', 'C4', 'E4']), 2.8, 0.21, 460);
        }
        playWhooshSwell({ fromHz: 140, peakHz: 540, toHz: 220, riseSec: 1.5, fallSec: 2.2, gain: 0.12, q: 0.9 });
        playSubImpact({ startFreq: 78, endFreq: 36.7, duration: 3.1, gain: 0.28 });
        playPianoNote(hz('D3'), { vel: 0.14, decay: 3.8, pan: -0.22, delay: 0.35 });
        playPianoNote(hz('A3'), { vel: 0.12, decay: 3.4, pan: 0.05, delay: 0.65 });
        if (windGain && windFilter) {
          const now = ctx.currentTime;
          windGain.gain.cancelScheduledValues(now);
          windGain.gain.setValueAtTime(0.0001, now);
          windGain.gain.linearRampToValueAtTime(0.11, now + 1.8);
          windFilter.frequency.setValueAtTime(290, now);
        }
        break;
      }
      case 'prelude_chime': {
        const notes = ['D4', 'E4', 'G4', 'A4', 'C5'];
        const baseFreq = hz(notes[(cue.step || 0) % notes.length]);
        const pan = -0.3 + ((cue.step || 0) % 5) * 0.15;
        playWhooshSwell({ fromHz: 180, peakHz: 700 + (cue.step || 0) * 90, toHz: 260, riseSec: 0.85, fallSec: 1.4, gain: 0.085, q: 1.0 });
        playChime(baseFreq, { delay: 0.08, attack: 0.03, decay: 3.2, gain: 0.068, wet: 0.84, pan });
        playChime(baseFreq * 1.5, { delay: 0.32, attack: 0.04, decay: 2.9, gain: 0.046, wet: 0.88, pan: -pan });
        break;
      }
      case 'waterfall_approach': {
        playWhooshSwell({ fromHz: 200, peakHz: 1120, toHz: 380, riseSec: 1.9, fallSec: 2.4, gain: 0.14, q: 0.8 });
        playTaikoHit({ gain: 0.24, pitch: 96, delay: 0.1 });
        break;
      }
      case 'waterfall_ascent': {
        if (!scoreEvents.length) {
          playPadChord(chordHz(['F1', 'C2', 'A2', 'E3', 'G3', 'C4']), 2.6, 0.28, 1080);
        }
        playWhooshSwell({ fromHz: 240, peakHz: 1540, toHz: 420, riseSec: 2.0, fallSec: 2.6, gain: 0.18, q: 0.72 });
        playSubImpact({ startFreq: 102, endFreq: 36.7, duration: 3.0, gain: 0.36, delay: 0.14 });
        playChime(hz('C5'), { delay: 0.25, decay: 3.6, gain: 0.08, pan: -0.25 });
        playChime(hz('G5'), { delay: 0.55, decay: 3.6, gain: 0.065, pan: 0.25 });
        break;
      }
      case 'title1': {
        // "Audacity presenta" — luminous crystalline chord & warm horn swell
        playWhooshSwell({ fromHz: 210, peakHz: 980, toHz: 320, riseSec: 1.15, fallSec: 1.8, gain: 0.13, q: 1.05 });
        playChime(hz('A4'), { delay: 0.10, decay: 3.8, gain: 0.088, pan: -0.28 });
        playChime(hz('E5'), { delay: 0.32, decay: 3.6, gain: 0.072, pan: 0.25 });
        playChime(hz('F5'), { delay: 0.56, decay: 3.6, gain: 0.055, pan: 0.0 });
        playTaikoHit({ gain: 0.22, pitch: 98, delay: 0.12 });
        break;
      }
      case 'turn2': {
        playWhooshSwell({ fromHz: 180, peakHz: 720, toHz: 260, riseSec: 1.2, fallSec: 1.6, gain: 0.11, q: 0.85 });
        break;
      }
      case 'title2': {
        // "Con total orgullo" — soaring Fmaj9 shimmer & regal taiko accent
        playWhooshSwell({ fromHz: 260, peakHz: 1180, toHz: 360, riseSec: 1.1, fallSec: 1.9, gain: 0.14, q: 1.1 });
        playChime(hz('F4'), { delay: 0.08, decay: 3.8, gain: 0.085, pan: -0.32 });
        playChime(hz('C5'), { delay: 0.30, decay: 3.8, gain: 0.078, pan: 0.0 });
        playChime(hz('A5'), { delay: 0.52, decay: 4.0, gain: 0.062, pan: 0.32 });
        playTaikoHit({ gain: 0.26, pitch: 92, delay: 0.1 });
        break;
      }
      case 'turn3': {
        playWhooshSwell({ fromHz: 220, peakHz: 940, toHz: 340, riseSec: 1.3, fallSec: 2.1, gain: 0.14, q: 0.95 });
        break;
      }
      case 'brand': {
        // Hero reveal: "Made3dStudio BETA" — radiant Dmaj9/Lydian orchestral bloom + cinematic boom
        playPadChord(chordHz(['D2', 'A2', 'F#3', 'C#4', 'E4', 'A4']), 1.9, 0.32, 1380);
        playSubImpact({ startFreq: 124, endFreq: 36.7, duration: 3.6, gain: 0.48, delay: 0.16 });
        playTaikoHit({ gain: 0.36, pitch: 82, delay: 0.16 });
        playWhooshSwell({ fromHz: 220, peakHz: 1620, toHz: 420, riseSec: 0.9, fallSec: 2.5, gain: 0.18, q: 0.85 });
        // Shimmering Dmaj9 Lydian harp & piano crown
        const crown = [
          ['D4', 0.20, -0.35],
          ['A4', 0.36, -0.18],
          ['D5', 0.52, 0.0],
          ['E5', 0.68, 0.18],
          ['F#5', 0.84, 0.34],
          ['A5', 1.02, 0.12],
          ['D6', 1.24, -0.12],
        ];
        crown.forEach(([n, d, pan], idx) => {
          playChime(hz(n), { delay: d, attack: 0.02, decay: 4.8, gain: 0.088 - idx * 0.006, wet: 0.86, pan, overtone: idx >= 4 ? 1.5 : 2.0 });
        });
        break;
      }
      case 'hold': {
        playChime(hz('A5'), { delay: 0.0, attack: 0.08, decay: 4.0, gain: 0.055, wet: 0.92, pan: -0.22 });
        playChime(hz('D6'), { delay: 0.36, attack: 0.1, decay: 3.8, gain: 0.044, wet: 0.94, pan: 0.22 });
        if (windGain) {
          const now = ctx.currentTime;
          windGain.gain.cancelScheduledValues(now);
          windGain.gain.setTargetAtTime(0.065, now, 0.5);
        }
        break;
      }
      case 'riser': {
        const remainingSec = Math.max(0.8, ((cue.endMs ?? elapsedMs + 2400) - elapsedMs) / 1000);
        playRiser(remainingSec);
        break;
      }
      case 'blackout': {
        // Theatrical final sub boom + warm low piano/horn resolution ringing out
        playSubImpact({ startFreq: 136, endFreq: 34.0, duration: 2.6, gain: 0.52 });
        playTaikoHit({ gain: 0.38, pitch: 76, delay: 0.0 });
        playPianoNote(hz('D2'), { vel: 0.22, decay: 2.8, pan: -0.2 });
        playPianoNote(hz('D3'), { vel: 0.18, decay: 2.6, pan: 0.0 });
        playChime(hz('D4'), { delay: 0.0, attack: 0.015, decay: 2.6, gain: 0.11, wet: 0.9, pan: -0.2 });
        playChime(hz('A4'), { delay: 0.02, attack: 0.02, decay: 2.8, gain: 0.08, wet: 0.92, pan: 0.2 });
        if (padGain && windGain && riverGain) {
          const now = ctx.currentTime;
          padGain.gain.cancelScheduledValues(now);
          padGain.gain.setValueAtTime(safeGain(padGain.gain.value), now);
          padGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.25);
          windGain.gain.cancelScheduledValues(now);
          windGain.gain.setValueAtTime(safeGain(windGain.gain.value), now);
          windGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.1);
          riverGain.gain.cancelScheduledValues(now);
          riverGain.gain.setValueAtTime(safeGain(riverGain.gain.value), now);
          riverGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);
        }
        break;
      }
      default:
        break;
    }
  };

  const ensureGraph = () => {
    if (ctx || !AudioCtx || disposed) return Boolean(ctx);
    // Reuse a gesture-unlocked AudioContext prepared synchronously on click when available
    const sharedCtx = win?.__m3dCineAudioCtx;
    if (sharedCtx && sharedCtx.state !== 'closed') {
      ctx = sharedCtx;
      try {
        delete win.__m3dCineAudioCtx;
      } catch (_) {
        win.__m3dCineAudioCtx = null;
      }
    } else {
      try {
        ctx = new AudioCtx({ latencyHint: 'playback' });
      } catch (_) {
        try {
          ctx = new AudioCtx();
        } catch (__) {
          ctx = null;
          emitState();
          return false;
        }
      }
    }

    let masterIn = null;
    try {
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-11, ctx.currentTime);
      compressor.knee.setValueAtTime(16, ctx.currentTime);
      compressor.ratio.setValueAtTime(3.6, ctx.currentTime);
      compressor.attack.setValueAtTime(0.01, ctx.currentTime);
      compressor.release.setValueAtTime(0.26, ctx.currentTime);
      masterIn = compressor;
    } catch (_) {
      masterIn = ctx.createGain();
    }

    // Subtle cinema mastering EQ (warm bass body + airy crystalline top)
    let masterOut = masterIn;
    if (typeof ctx.createBiquadFilter === 'function') {
      try {
        const lowWarm = ctx.createBiquadFilter();
        lowWarm.type = 'lowshelf';
        lowWarm.frequency.setValueAtTime(120, ctx.currentTime);
        lowWarm.gain.setValueAtTime(2.4, ctx.currentTime);

        const airShelf = ctx.createBiquadFilter();
        airShelf.type = 'highshelf';
        airShelf.frequency.setValueAtTime(6200, ctx.currentTime);
        airShelf.gain.setValueAtTime(1.8, ctx.currentTime);

        masterIn.connect(lowWarm);
        lowWarm.connect(airShelf);
        masterOut = airShelf;
      } catch (_) {
        masterOut = masterIn;
      }
    }

    masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    masterGain.gain.linearRampToValueAtTime(MASTER_GAIN_LEVEL, ctx.currentTime + 0.35);

    muteGain = ctx.createGain();
    muteGain.gain.setValueAtTime(muted ? 0.0001 : 1.0, ctx.currentTime);

    dryBus = ctx.createGain();
    dryBus.gain.setValueAtTime(0.9, ctx.currentTime);

    wetBus = ctx.createGain();
    wetBus.gain.setValueAtTime(0.68, ctx.currentTime);

    // Fixed stereo buses (only 2 StereoPannerNodes for the entire cinematic instead of hundreds)
    const makePanBus = (panVal) => {
      const g = ctx.createGain();
      g.gain.setValueAtTime(1.0, ctx.currentTime);
      const p = createStereoPannerOrPass(ctx, panVal);
      if (p) {
        g.connect(p);
        p.connect(dryBus);
      } else {
        g.connect(dryBus);
      }
      return g;
    };
    busLeft = makePanBus(-0.34);
    busCenter = ctx.createGain();
    busCenter.gain.setValueAtTime(1.0, ctx.currentTime);
    busCenter.connect(dryBus);
    busRight = makePanBus(0.34);

    // Ultra-lightweight 3-tap stereo algorithmic hall reverb (replaces heavy ConvolverNode FFT
    // so Web Audio never starves or cuts out while 3D WebGL waterfall shaders are rendering)
    let hallConnected = false;
    if (typeof ctx.createDelay === 'function') {
      try {
        const taps = [
          { time: 0.143, fb: 0.42, lpHz: 2400, pan: -0.58, gain: 0.46 },
          { time: 0.211, fb: 0.44, lpHz: 1950, pan: 0.58, gain: 0.46 },
          { time: 0.317, fb: 0.38, lpHz: 1550, pan: 0.0, gain: 0.34 },
        ];
        for (const tap of taps) {
          const d = ctx.createDelay(1.0);
          d.delayTime.setValueAtTime(tap.time, ctx.currentTime);
          const lp = ctx.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.setValueAtTime(tap.lpHz, ctx.currentTime);
          const fb = ctx.createGain();
          fb.gain.setValueAtTime(tap.fb, ctx.currentTime);
          const outG = ctx.createGain();
          outG.gain.setValueAtTime(tap.gain, ctx.currentTime);

          wetBus.connect(d);
          d.connect(lp);
          lp.connect(fb);
          fb.connect(d);
          lp.connect(outG);
          const p = createStereoPannerOrPass(ctx, tap.pan);
          if (p) {
            outG.connect(p);
            p.connect(masterIn);
          } else {
            outG.connect(masterIn);
          }
        }
        hallConnected = true;
      } catch (_) {
        hallConnected = false;
      }
    }
    if (!hallConnected) {
      wetBus.connect(masterIn);
    }
    dryBus.connect(masterIn);

    // Soft tempo-synced cinematic shimmer delay feeding the algorithmic hall
    if (typeof ctx.createDelay === 'function') {
      try {
        const dIn = ctx.createGain();
        dIn.gain.setValueAtTime(0.58, ctx.currentTime);
        const dly = ctx.createDelay(1.0);
        dly.delayTime.setValueAtTime((BEAT_MS * 0.5) / 1000, ctx.currentTime);
        const dlyLp = ctx.createBiquadFilter();
        dlyLp.type = 'lowpass';
        dlyLp.frequency.setValueAtTime(2100, ctx.currentTime);
        const dlyFb = ctx.createGain();
        dlyFb.gain.setValueAtTime(0.28, ctx.currentTime);

        dIn.connect(dly);
        dly.connect(dlyLp);
        dlyLp.connect(dlyFb);
        dlyFb.connect(dly);
        dlyLp.connect(wetBus);
        delayIn = dIn;
      } catch (_) {
        delayIn = null;
      }
    }

    masterOut.connect(masterGain);
    masterGain.connect(muteGain);
    muteGain.connect(ctx.destination);

    // Stereo orchestral strings bus
    padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.Q.setValueAtTime(0.75, ctx.currentTime);
    padFilter.frequency.setValueAtTime(420, ctx.currentTime);
    padGain = ctx.createGain();
    padGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    padFilter.connect(padGain);
    padGain.connect(dryBus);
    const padWet = ctx.createGain();
    padWet.gain.setValueAtTime(0.72, ctx.currentTime);
    padGain.connect(padWet);
    padWet.connect(wetBus);

    // Shared seamless pink noise buffer
    pinkNoiseBuf = createNoiseBuffer(ctx, 5.0, true);

    // Continuous alpine wind layer
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = pinkNoiseBuf;
    windSrc.loop = true;

    windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.Q.setValueAtTime(0.72, ctx.currentTime);
    windFilter.frequency.setValueAtTime(300, ctx.currentTime);

    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(0.09, ctx.currentTime);
    lfoGain.gain.setValueAtTime(95, ctx.currentTime);
    lfo.connect(lfoGain);
    lfoGain.connect(windFilter.frequency);

    windGain = ctx.createGain();
    windGain.gain.setValueAtTime(0.0001, ctx.currentTime);

    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    connectWithPan(windGain, -0.15, 0.55, 0.65, false);

    windSrc.start(ctx.currentTime);
    lfo.start(ctx.currentTime);
    track(windSrc);
    track(lfo);

    // Continuous stereo forest river & roaring waterfall bed (modulated dynamically along the flight)
    const riverSrc = ctx.createBufferSource();
    riverSrc.buffer = pinkNoiseBuf;
    riverSrc.loop = true;

    riverFilter = ctx.createBiquadFilter();
    riverFilter.type = 'bandpass';
    riverFilter.Q.setValueAtTime(0.55, ctx.currentTime);
    riverFilter.frequency.setValueAtTime(420, ctx.currentTime);

    riverGain = ctx.createGain();
    riverGain.gain.setValueAtTime(0.0001, ctx.currentTime);

    riverSrc.connect(riverFilter);
    riverFilter.connect(riverGain);
    connectWithPan(riverGain, 0.12, 0.68, 0.58, false);
    riverSrc.start(ctx.currentTime);
    track(riverSrc);

    ctx.addEventListener?.('statechange', () => emitState());
    return true;
  };

  const markPassedScoreEvents = (elapsedMs) => {
    for (let i = 0; i < scoreEvents.length; i++) {
      if (scoreEvents[i].atMs < elapsedMs - 450) {
        firedScore.add(scoreEvents[i].id);
      }
    }
  };

  const syncPadForElapsed = (elapsedMs) => {
    // When unlocking mid-cinematic, jump smoothly into the matching harmonic act
    const t0 = timeline?.titles?.[0] || { endMs: 9500 };
    const t1 = timeline?.titles?.[1] || { endMs: 16200 };
    const t2 = timeline?.titles?.[2] || { startMs: 19600 };
    if (elapsedMs >= t2.startMs) {
      playPadChord(chordHz(['D2', 'A2', 'F#3', 'C#4', 'E4', 'A4']), 1.2, 0.29, 1200);
    } else if (elapsedMs >= t1.endMs) {
      playPadChord(chordHz(['A1', 'E2', 'A2', 'D3', 'E3', 'G3']), 1.2, 0.25, 920);
    } else if (elapsedMs >= t0.endMs) {
      playPadChord(chordHz(['Bb1', 'F2', 'D3', 'A3', 'C4']), 1.2, 0.23, 760);
    } else {
      playPadChord(chordHz(['D2', 'A2', 'F3', 'C4', 'E4']), 1.4, 0.21, 520);
    }
    markPassedScoreEvents(elapsedMs);
    lastAmbientUpdateMs = -1000;
    updateAmbience(elapsedMs);
  };

  const removeUnlockListeners = () => {
    if (unlockCleanup) {
      unlockCleanup();
      unlockCleanup = null;
    }
  };

  let getElapsedRef = () => 0;

  const ensureAudibleGain = () => {
    if (!ctx || !masterGain || disposed) return;
    try {
      const now = ctx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setValueAtTime(Math.max(0.0001, Math.min(MASTER_GAIN_LEVEL, masterGain.gain.value || 0.0001)), now);
      masterGain.gain.linearRampToValueAtTime(MASTER_GAIN_LEVEL, now + 0.28);
    } catch (_) {}
  };

  const tryResume = (currentElapsedMs = null) => {
    if (disposed || !AudioCtx) return Promise.resolve(false);
    if (!ensureGraph()) return Promise.resolve(false);
    const liveMs = () => {
      if (typeof currentElapsedMs === 'number' && Number.isFinite(currentElapsedMs)) return currentElapsedMs;
      try { return Math.max(0, Number(getElapsedRef?.()) || 0); } catch (_) { return 0; }
    };
    playSilentUnlockPulse(ctx);
    if (ctx.state === 'running') {
      ensureAudibleGain();
      removeUnlockListeners();
      emitState();
      return Promise.resolve(true);
    }
    return ctx
      .resume()
      .then(() => {
        if (disposed) return false;
        removeUnlockListeners();
        ensureAudibleGain();
        const ms = liveMs();
        if (ms > 120 && (!fired.has('opening') || padOscs.length === 0)) {
          fired.add('opening');
          syncPadForElapsed(ms);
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
    const events = ['pointerdown', 'touchend', 'mousedown', 'click', 'keydown'];
    const onGesture = (ev) => {
      // Skip if user clicked directly on the audio toggle button (handled there)
      if (ev?.target?.closest?.('.m3d-cine-audio-btn')) return;
      if (!muted) {
        tryResume(typeof getElapsedMs === 'function' ? getElapsedMs() : 0);
      }
    };
    for (const evt of events) {
      win.addEventListener(evt, onGesture, { capture: true, passive: true });
    }
    unlockCleanup = () => {
      for (const evt of events) {
        win.removeEventListener(evt, onGesture, { capture: true });
      }
    };
  };

  return {
    cues,
    scoreEvents,
    isMuted: () => muted,
    getState: () => emitState(),
    start(getElapsedMs = () => 0) {
      if (started || disposed) return;
      started = true;
      getElapsedRef = typeof getElapsedMs === 'function' ? getElapsedMs : () => 0;
      if (!AudioCtx) {
        emitState();
        return;
      }
      ensureGraph();
      attachUnlockListeners(getElapsedRef);
      if (!muted) {
        tryResume(null);
      } else {
        emitState();
      }
    },
    update(elapsedMs) {
      if (disposed || !ctx || ctx.state !== 'running' || muted) return;
      updateAmbience(elapsedMs);

      const blackoutMs = Number(timeline?.blackoutStartMs) || 62000;
      if (padOscs.length === 0 && elapsedMs > 300 && elapsedMs < blackoutMs - 1500) {
        try { syncPadForElapsed(elapsedMs); } catch (_) {}
      }

      for (let i = 0; i < cues.length; i++) {
        const cue = cues[i];
        if (fired.has(cue.id)) continue;
        if (elapsedMs >= cue.atMs) {
          fired.add(cue.id);
          const lateMs = elapsedMs - cue.atMs;
          if (lateMs > 1800 && cue.kind !== 'hold' && cue.kind !== 'riser' && cue.kind !== 'blackout') {
            continue;
          }
          try { triggerCue(cue, elapsedMs); } catch (_) {}
        }
      }

      for (let i = 0; i < scoreEvents.length; i++) {
        const ev = scoreEvents[i];
        if (firedScore.has(ev.id)) continue;
        if (elapsedMs >= ev.atMs) {
          firedScore.add(ev.id);
          if (elapsedMs - ev.atMs <= 900) {
            try { triggerScoreEvent(ev); } catch (_) {}
          }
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
        } else {
          ensureAudibleGain();
          if (!fired.has('opening') || padOscs.length === 0) {
            fired.add('opening');
            syncPadForElapsed(currentElapsedMs);
          }
        }
      }
      emitState();
      return muted;
    },
    toggleMute(currentElapsedMs = 0) {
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
      const shouldClose = Boolean(closingCtx);
      const nodesToStop = activeNodes;
      activeNodes = [];
      padOscs = [];
      ctx = null;
      emitState();

      if (shouldClose && closingCtx) {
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
