import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  CINEMATIC_AUDIO_MUTED_KEY,
  readCinematicMutedPreference,
  writeCinematicMutedPreference,
  buildCinematicAudioCues,
  createCinematicAudioEngine,
} from '../editor/ui/cinematicAudio.js';
import { buildSplashTimeline } from '../editor/ui/versionSplash.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

test('cinematicAudio persiste preferencia de silencio correctamente', () => {
  const storage = createMemoryStorage();
  assert.equal(readCinematicMutedPreference(storage), false);
  assert.equal(writeCinematicMutedPreference(true, storage), true);
  assert.equal(storage.getItem(CINEMATIC_AUDIO_MUTED_KEY), '1');
  assert.equal(readCinematicMutedPreference(storage), true);
  assert.equal(writeCinematicMutedPreference(false, storage), false);
  assert.equal(storage.getItem(CINEMATIC_AUDIO_MUTED_KEY), '0');
  assert.equal(readCinematicMutedPreference(storage), false);
});

test('buildCinematicAudioCues se sincroniza con buildSplashTimeline normal y reducedMotion', () => {
  const normalTl = buildSplashTimeline('0.2.6', { reducedMotion: false });
  const normalCues = buildCinematicAudioCues(normalTl);
  assert.ok(normalCues.length >= 8);
  for (let i = 1; i < normalCues.length; i++) {
    assert.ok(
      normalCues[i].atMs >= normalCues[i - 1].atMs,
      `Los cues deben ir en orden cronológico (${normalCues[i - 1].id} -> ${normalCues[i].id})`
    );
  }
  const byId = Object.fromEntries(normalCues.map((c) => [c.id, c]));
  assert.equal(byId.opening.atMs, 0);
  assert.equal(byId.zoom_riser.atMs, normalTl.zoomStartMs);
  assert.equal(byId.zoom_riser.endMs, normalTl.blackoutStartMs);
  assert.equal(byId.blackout.atMs, normalTl.blackoutStartMs);
  assert.ok(byId.title_brand.atMs <= normalTl.titles[2].startMs);

  const reducedTl = buildSplashTimeline('0.2.6', { reducedMotion: true });
  const reducedCues = buildCinematicAudioCues(reducedTl);
  assert.equal(reducedCues.length, 5);
  assert.equal(reducedCues.at(-1).atMs, reducedTl.blackoutStartMs);
});

test('createCinematicAudioEngine degrada con seguridad sin AudioContext', () => {
  const storage = createMemoryStorage();
  const tl = buildSplashTimeline('0.2.6');
  const engine = createCinematicAudioEngine({ win: {}, timeline: tl, storage });
  assert.equal(engine.getState(), 'unavailable');
  engine.start(() => 0);
  engine.update(6000);
  assert.equal(engine.toggleMute(6000), true);
  engine.dispose();
  assert.equal(engine.getState(), 'unavailable');
});

test('versionSplash.js integra motor de sonido, botón discreto y precaché en sw.js', () => {
  const splashSrc = fs.readFileSync('editor/ui/versionSplash.js', 'utf8');
  const swSrc = fs.readFileSync('sw.js', 'utf8');
  assert.match(splashSrc, /createCinematicAudioEngine/);
  assert.match(splashSrc, /m3d-cine-audio-btn/);
  assert.match(splashSrc, /audioEngine\?\.update\?\.\(elapsed\)/);
  assert.match(splashSrc, /audioEngine\?\.dispose\?\.\(\)/);
  assert.match(swSrc, /\.\/editor\/ui\/cinematicAudio\.js/);
});

test('buildCinematicScoreEvents genera partitura orquestal continua con cuerdas, piano, trompa y taiko', async () => {
  const { buildCinematicScoreEvents } = await import('../editor/ui/cinematicAudio.js');
  const tl = buildSplashTimeline('0.2.6', { reducedMotion: false });
  const events = buildCinematicScoreEvents(tl);
  assert.ok(events.length > 60, `expected rich score events, got ${events.length}`);

  const kinds = new Set(events.map((e) => e.kind));
  for (const required of ['strings', 'piano', 'horn', 'taiko']) {
    assert.ok(kinds.has(required), `score must include ${required} voice`);
  }
  for (let i = 1; i < events.length; i++) {
    assert.ok(events[i].atMs >= events[i - 1].atMs, 'score events must be chronologically sorted');
  }
  // Ensure music covers Act I river, waterfall climb, and Act II hero reveal without huge silence gaps
  let maxGap = 0;
  for (let i = 1; i < events.length; i++) {
    maxGap = Math.max(maxGap, events[i].atMs - events[i - 1].atMs);
  }
  assert.ok(maxGap <= 2600, `score should never leave long dead-air gaps (maxGap=${maxGap}ms)`);

  const reduced = buildCinematicScoreEvents(buildSplashTimeline('0.2.6', { reducedMotion: true }));
  assert.equal(reduced.length, 0);
});

function createStrictAudioEnv({ startState = 'suspended', failOptional = false, autoResume = true } = {}) {
  const listeners = new Map();
  let ctxRef = null;
  let oscStarts = 0;
  let bufStarts = 0;
  let destConnected = false;
  let pannerCount = 0;
  let convolverCount = 0;
  let delayCount = 0;
  let lastCtxOptions = null;
  let noiseStats = null;

  const makeParam = (name, initVal, min = -Infinity, max = Infinity) => {
    let val = initVal;
    const assertFinite = (fn, v, t) => {
      assert.ok(Number.isFinite(v), `${name}.${fn} must be finite, got ${v}`);
      if (t !== undefined) assert.ok(Number.isFinite(t) && t >= 0, `${name}.${fn} bad time ${t}`);
      if (fn === 'exponentialRampToValueAtTime') {
        assert.ok(v > 0, `${name}.${fn} target must be > 0, got ${v}`);
      }
      assert.ok(v >= min && v <= max, `${name}.${fn} out of bounds [${min},${max}]: ${v}`);
    };
    return {
      get value() { return val; },
      set value(v) { assertFinite('set', v); val = v; },
      setValueAtTime(v, t) { assertFinite('setValueAtTime', v, t); val = v; },
      linearRampToValueAtTime(v, t) { assertFinite('linearRampToValueAtTime', v, t); val = v; },
      exponentialRampToValueAtTime(v, t) { assertFinite('exponentialRampToValueAtTime', v, t); val = v; },
      setTargetAtTime(v, t, tc) {
        assertFinite('setTargetAtTime', v, t);
        assert.ok(Number.isFinite(tc) && tc > 0, `${name}.setTargetAtTime bad tc ${tc}`);
        val = v;
      },
      cancelScheduledValues(t) { assertFinite('cancelScheduledValues', 1, t); },
    };
  };

  class MockNode {
    constructor(kind) { this.kind = kind; }
    connect(dest) {
      assert.ok(dest, `${this.kind}.connect target missing`);
      if (dest === ctxRef?.destination) destConnected = true;
      return dest;
    }
    disconnect() {}
  }

  let pendingResume = null;
  class MockAudioContext {
    constructor(opts = null) {
      lastCtxOptions = opts;
      this.sampleRate = 48000;
      this.currentTime = 0;
      this.state = startState;
      this.destination = new MockNode('destination');
      ctxRef = this;
    }
    resume() {
      if (autoResume) {
        this.state = 'running';
        return Promise.resolve();
      }
      return new Promise((resolve) => {
        pendingResume = () => {
          this.state = 'running';
          resolve();
        };
      });
    }
    close() { this.state = 'closed'; return Promise.resolve(); }
    addEventListener() {}
    createDynamicsCompressor() {
      if (failOptional) throw new Error('no compressor');
      const n = new MockNode('compressor');
      n.threshold = makeParam('threshold', -24, -100, 0);
      n.knee = makeParam('knee', 30, 0, 40);
      n.ratio = makeParam('ratio', 12, 1, 20);
      n.attack = makeParam('attack', 0.003, 0, 1);
      n.release = makeParam('release', 0.25, 0, 1);
      return n;
    }
    createBiquadFilter() {
      const n = new MockNode('biquad');
      n.type = 'lowpass';
      n.frequency = makeParam('frequency', 350, 0, this.sampleRate / 2);
      n.Q = makeParam('Q', 1);
      n.gain = makeParam('gain', 0, -40, 40);
      return n;
    }
    createGain() {
      const n = new MockNode('gain');
      n.gain = makeParam('gain', 1);
      return n;
    }
    createConvolver() {
      convolverCount++;
      if (failOptional) throw new Error('no convolver');
      return new MockNode('convolver');
    }
    createDelay(max = 1) {
      delayCount++;
      if (failOptional) throw new Error('no delay');
      const n = new MockNode('delay');
      n.delayTime = makeParam('delayTime', 0, 0, max);
      return n;
    }
    createStereoPanner() {
      pannerCount++;
      if (failOptional) throw new Error('no panner');
      const n = new MockNode('panner');
      n.pan = makeParam('pan', 0, -1, 1);
      return n;
    }
    createBuffer(ch, len, sr) {
      const data = Array.from({ length: ch }, () => new Float32Array(len));
      return { numberOfChannels: ch, length: len, sampleRate: sr, getChannelData: (i) => data[i] };
    }
    createBufferSource() {
      const n = new MockNode('bufsrc');
      n.buffer = null;
      n.loop = false;
      n.onended = null;
      n.start = () => {
        bufStarts++;
        if (n.buffer && n.buffer.length > 100 && !noiseStats) {
          const d = n.buffer.getChannelData(0);
          let nans = 0; let sq = 0;
          for (let i = 0; i < d.length; i++) {
            if (!Number.isFinite(d[i])) nans++;
            sq += d[i] * d[i];
          }
          noiseStats = { nans, rms: Math.sqrt(sq / d.length), len: d.length };
        }
      };
      n.stop = () => { n.onended?.(); };
      return n;
    }
    createOscillator() {
      const n = new MockNode('osc');
      n.type = 'sine';
      n.frequency = makeParam('frequency', 440, -this.sampleRate / 2, this.sampleRate / 2);
      n.detune = makeParam('detune', 0);
      n.onended = null;
      n.start = () => { oscStarts++; };
      n.stop = () => { n.onended?.(); };
      return n;
    }
  }

  const win = {
    AudioContext: MockAudioContext,
    addEventListener(evt, fn) {
      if (!listeners.has(evt)) listeners.set(evt, new Set());
      listeners.get(evt).add(fn);
    },
    removeEventListener(evt, fn) {
      listeners.get(evt)?.delete(fn);
    },
  };

  return {
    win,
    MockAudioContext,
    getCtx: () => ctxRef,
    getStats: () => ({ oscStarts, bufStarts, destConnected, pannerCount, convolverCount, delayCount, lastCtxOptions, noiseStats, listeners }),
    triggerGesture(evt) {
      for (const fn of listeners.get(evt) || []) fn({ target: {} });
    },
    flushResume() { pendingResume?.(); },
  };
}

test('createCinematicAudioEngine reproduce partitura completa sin errores ni NaN en buffers', async () => {
  const env = createStrictAudioEnv({ startState: 'running' });
  const tl = buildSplashTimeline('0.2.6', { reducedMotion: false });
  const engine = createCinematicAudioEngine({
    win: env.win,
    timeline: tl,
    storage: createMemoryStorage(),
  });

  engine.start(() => 0);
  await Promise.resolve();
  assert.equal(engine.getState(), 'playing');

  for (let ms = 0; ms <= tl.totalMs; ms += 50) {
    env.getCtx().currentTime = ms / 1000;
    engine.update(ms);
  }

  const stats = env.getStats();
  assert.ok(stats.destConnected, 'audio graph must connect to destination');
  assert.ok(stats.oscStarts > 150, `expected rich orchestral voices, got ${stats.oscStarts}`);
  assert.equal(stats.convolverCount, 0, 'must avoid heavy ConvolverNode FFT during 3D WebGL playback');
  assert.ok(stats.delayCount >= 3, 'must build lightweight multi-tap algorithmic hall reverb');
  assert.ok(stats.pannerCount <= 6, `must reuse fixed stereo buses instead of per-note panners (got ${stats.pannerCount})`);
  assert.equal(stats.lastCtxOptions?.latencyHint, 'playback', 'should request playback buffer latencyHint');
  assert.equal(stats.noiseStats.nans, 0, 'pink noise buffer must contain zero NaNs');
  assert.ok(stats.noiseStats.rms > 0.01, 'pink noise buffer must be non-silent');
  engine.dispose();
});

test('createCinematicAudioEngine desbloquea en touchend/click y reutiliza AudioContext precalentado', async () => {
  const env = createStrictAudioEnv({ startState: 'suspended', autoResume: false });
  const tl = buildSplashTimeline('0.2.6', { reducedMotion: false });
  let elapsed = 0;

  // Simulate pages/projects.js creating AudioContext inside the click gesture
  const prewarmed = new env.MockAudioContext();
  env.win.__m3dCineAudioCtx = prewarmed;

  const engine = createCinematicAudioEngine({
    win: env.win,
    timeline: tl,
    storage: createMemoryStorage(),
  });

  engine.start(() => elapsed);
  assert.equal(env.getCtx(), prewarmed, 'engine should reuse pre-warmed AudioContext');
  assert.equal(env.win.__m3dCineAudioCtx, undefined, 'shared ref should be cleared once claimed');
  assert.equal(engine.getState(), 'blocked');

  // Advance while blocked until 4s, then unlock via mobile touchend gesture
  elapsed = 4000;
  env.triggerGesture('touchend');
  env.flushResume();
  await Promise.resolve();
  assert.equal(engine.getState(), 'playing');

  const statsAfterUnlock = env.getStats();
  assert.ok(statsAfterUnlock.oscStarts >= 5, `pad & melody should start right after mid-timeline unlock (got ${statsAfterUnlock.oscStarts})`);
  assert.equal(engine.setMuted(true, elapsed), true);
  assert.equal(engine.getState(), 'muted');
  assert.equal(engine.setMuted(false, elapsed), false);
  assert.equal(engine.getState(), 'playing');
  engine.dispose();
});

test('createCinematicAudioEngine funciona aunque fallen convolver, delay, compressor o panner', async () => {
  const env = createStrictAudioEnv({ startState: 'running', failOptional: true });
  const tl = buildSplashTimeline('0.2.6', { reducedMotion: false });
  const engine = createCinematicAudioEngine({
    win: env.win,
    timeline: tl,
    storage: createMemoryStorage(),
  });

  engine.start(() => 0);
  await Promise.resolve();
  for (let ms = 0; ms <= 8000; ms += 100) {
    env.getCtx().currentTime = ms / 1000;
    engine.update(ms);
  }
  const stats = env.getStats();
  assert.ok(stats.destConnected, 'fallback graph must still connect to destination');
  assert.ok(stats.oscStarts > 20, 'fallback graph must still schedule orchestral notes');
  engine.dispose();
});


