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

test('ondas de audio calculan picos visibles incluso en audios suaves o vacíos', async () => {
  const { computeWaveformPeaks, getAudioMediaPeakSlice } = await import('../editor/media/audioRuntime.js');
  const quietBuf = {
    duration: 2,
    length: 2000,
    numberOfChannels: 1,
    sampleRate: 1000,
    getChannelData: () => new Float32Array(2000).fill(0.05),
  };
  const peaks = computeWaveformPeaks(quietBuf, 64);
  assert.equal(peaks.length, 64);
  assert.ok(peaks.every((p) => p > 0.04));

  const sliceQuiet = getAudioMediaPeakSlice({ duration: 2, peaks }, 0, 2, 16);
  assert.equal(sliceQuiet.length, 16);
  assert.ok(sliceQuiet.every((v) => v > 0.15), 'audios suaves deben amplificarse visualmente');

  const sliceEmpty = getAudioMediaPeakSlice({ duration: 2, peaks: [] }, 0, 2, 24);
  assert.equal(sliceEmpty.length, 24);
  assert.ok(new Set(sliceEmpty).size > 1, 'fallback sin picos debe mostrar variación de onda');
});

test('las pistas de audio pueden arrastrarse/reordenarse verticalmente y deshacer el orden', async () => {
  const { sceneStore } = await import('../editor/store.js');
  const {
    getTimelineAudioNodes,
    reorderAudioTrackNode,
    captureAudioTrackOrder,
    restoreAudioTrackOrder,
  } = await import('../editor/animation/timelineCanvas.js');

  const prev = sceneStore.userObjects;
  const a1 = createAudioMediaNode({ name: 'uno.mp3', duration: 2 });
  const a2 = createAudioMediaNode({ name: 'dos.mp3', duration: 2 });
  const a3 = createAudioMediaNode({ name: 'tres.mp3', duration: 2 });
  sceneStore.userObjects = [a1, a2, a3];
  try {
    const before = captureAudioTrackOrder();
    assert.deepEqual(getTimelineAudioNodes(), [a1, a2, a3]);
    assert.equal(reorderAudioTrackNode(a1, 2), true);
    assert.deepEqual(getTimelineAudioNodes(), [a2, a3, a1]);
    restoreAudioTrackOrder(before);
    assert.deepEqual(getTimelineAudioNodes(), [a1, a2, a3]);
  } finally {
    sceneStore.userObjects = prev;
  }
});

test('las pistas de vídeo e imagen también pueden reordenarse verticalmente y deshacer el orden', async () => {
  const { sceneStore } = await import('../editor/store.js');
  const { collectSceneVideoNodes } = await import('../editor/media/videoRuntime.js');
  const {
    getTimelineVideoNodes,
    getTimelineImageNodes,
    reorderMediaTrackNode,
    captureMediaTrackOrder,
    restoreMediaTrackOrder,
  } = await import('../editor/animation/timelineCanvas.js');

  const prev = sceneStore.userObjects;
  const makeNode = (kind, name) => ({
    name,
    children: [],
    userData: {
      [`${kind}Media`]: {
        name,
        duration: kind === 'image' ? undefined : 3,
        segments: [{ id: `${name}-s1`, timelineStart: 0, sourceStart: 0, sourceEnd: 3, duration: 3, speed: 1 }],
        selectedSegmentId: `${name}-s1`,
      },
    },
  });

  const v1 = makeNode('video', 'v1.mp4');
  const v2 = makeNode('video', 'v2.mp4');
  const v3 = makeNode('video', 'v3.mp4');
  const i1 = makeNode('image', 'i1.png');
  const i2 = makeNode('image', 'i2.png');
  const i3 = makeNode('image', 'i3.png');
  sceneStore.userObjects = [v1, v2, v3, i1, i2, i3];

  try {
    assert.deepEqual(collectSceneVideoNodes(sceneStore.userObjects), [v1, v2, v3]);

    const beforeV = captureMediaTrackOrder('video');
    assert.equal(reorderMediaTrackNode('video', v1, 2), true);
    assert.deepEqual(getTimelineVideoNodes(), [v2, v3, v1]);
    restoreMediaTrackOrder(beforeV);
    assert.deepEqual(getTimelineVideoNodes(), [v1, v2, v3]);

    const beforeI = captureMediaTrackOrder('image');
    assert.equal(reorderMediaTrackNode('image', i3, 0), true);
    assert.deepEqual(getTimelineImageNodes(), [i3, i1, i2]);
    restoreMediaTrackOrder(beforeI);
    assert.deepEqual(getTimelineImageNodes(), [i1, i2, i3]);
  } finally {
    sceneStore.userObjects = prev;
  }
});

test('la pestaña de línea de tiempo recuerda la última elegida y arranca en keyframes', async () => {
  const mem = new Map();
  const prevStorage = globalThis.localStorage;
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  try {
    const { loadSavedTimelineTab, setTimelineTab, animState } = await import('../editor/store.js');
    assert.equal(loadSavedTimelineTab(), 'keys');
    setTimelineTab('audio');
    assert.equal(animState.tlTab, 'audio');
    assert.equal(loadSavedTimelineTab(), 'audio');
    setTimelineTab('keys');
    assert.equal(loadSavedTimelineTab(), 'keys');
  } finally {
    globalThis.localStorage = prevStorage;
  }
});

test('poner keyframes en 0s y 1s con audio presente conserva ambos y btn-tl-anims está a la izquierda', async () => {
  const { Object3D } = await import('../src/core/Object3D.js');
  const { AnimationTimeline } = await import('../src/animation/AnimationTimeline.js');
  const { ANIM_TIMELINE_HTML } = await import('../editor/ui/templates/animationModeTemplate.js');

  const tl = new AnimationTimeline();
  const cube = new Object3D();
  cube.name = 'Cubo';
  const audio = createAudioMediaNode({ name: 'pista.mp3', duration: 6 });
  tl.defaultDuration = 6;
  tl.syncForSelection(cube);
  const k0 = tl.insertKeyframe(cube, 0, { properties: ['position', 'quaternion', 'scale'] });
  assert.equal(k0.ok, true);
  tl.currentTime = 1;
  const k1 = tl.insertKeyframe(cube, 1, { properties: ['position', 'quaternion', 'scale'] });
  assert.equal(k1.ok, true);
  assert.deepEqual(tl.getKeyframeTimesForSelection(cube), [0, 1]);

  // Keyframe de audio guarda audio.volume
  tl.syncForSelection(audio);
  const ka = tl.insertKeyframe(audio, 0, { properties: ['audio.volume'] });
  assert.equal(ka.ok, true);
  assert.equal(tl.hasKeyframeAtSelection(audio, 0, ['audio.volume']), true);

  // El botón para crear animaciones está dentro de .anim-tl-controls-left
  const leftStart = ANIM_TIMELINE_HTML.indexOf('anim-tl-controls-left');
  const rightStart = ANIM_TIMELINE_HTML.indexOf('anim-tl-right');
  const animBtnPos = ANIM_TIMELINE_HTML.indexOf("id='btn-tl-anims'");
  assert.ok(leftStart >= 0 && rightStart > leftStart);
  assert.ok(animBtnPos > leftStart && animBtnPos < rightStart, '#btn-tl-anims debe estar en el lado izquierdo');
});

