import test from 'node:test';
import assert from 'node:assert/strict';

// AudioContext falso: cuenta cuántas fuentes están sonando a la vez.
const started = [];
class FakeParam { constructor(v = 1) { this.value = v; } setTargetAtTime(v) { this.value = v; } }
class FakeAudioContext {
  constructor() { this.currentTime = 0; this.state = 'running'; this.destination = {}; }
  createBufferSource() {
    const src = {
      buffer: null, playbackRate: new FakeParam(1), onended: null, stopped: false,
      connect() {}, disconnect() {}, start(offset, dur) { src.offset = offset; src.dur = dur; started.push(src); },
      stop() { src.stopped = true; },
    };
    return src;
  }
  createGain() { return { gain: new FakeParam(1), connect() {}, disconnect() {} }; }
  async resume() {}
}
globalThis.AudioContext = FakeAudioContext;

const { createAudioMediaNode, syncAllAudioMediaPlayback, stopAllAudioMediaPlayback, collectSceneAudioNodes, updateAudioMediaNode } =
  await import('../editor/media/audioRuntime.js');

const fakeBuffer = (dur) => ({
  duration: dur, length: Math.round(dur * 1000), numberOfChannels: 1, sampleRate: 1000,
  getChannelData: () => new Float32Array(Math.round(dur * 1000)).fill(0.5),
});

test('dos o más audios suenan a la vez y cada uno conserva su nombre', () => {
  started.length = 0;
  const a = createAudioMediaNode({ audioBuffer: fakeBuffer(4), name: 'musica.mp3', duration: 4 });
  const b = createAudioMediaNode({ audioBuffer: fakeBuffer(3), name: 'pasos.wav', duration: 3 });
  const c = createAudioMediaNode({ audioBuffer: fakeBuffer(2), name: 'voz.ogg', duration: 2 });
  const roots = [a, b, c];

  assert.equal(collectSceneAudioNodes(roots).length, 3);

  syncAllAudioMediaPlayback(roots, 0.5, true, 1);
  assert.equal(started.length, 3, 'las tres pistas deben empezar juntas');
  assert.ok(started.every((s) => !s.stopped));

  // Seguir reproduciendo no reinicia ninguna pista.
  syncAllAudioMediaPlayback(roots, 0.55, true, 1);
  assert.equal(started.length, 3);

  // El volumen es independiente por pista.
  updateAudioMediaNode(b, { volume: 0.2, muted: true });
  assert.equal(b.userData.audioMedia.muted, true);
  assert.equal(a.userData.audioMedia.muted, false);

  stopAllAudioMediaPlayback();
  assert.ok(started.every((s) => s.stopped));
});

test('renombrar el nodo no cambia el nombre del archivo original', () => {
  const a = createAudioMediaNode({ audioBuffer: fakeBuffer(1), name: 'toma-final.mp3', duration: 1 });
  a.name = 'Música de fondo';
  assert.equal(a.userData.audioMedia.name, 'toma-final.mp3');
});
