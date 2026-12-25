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

