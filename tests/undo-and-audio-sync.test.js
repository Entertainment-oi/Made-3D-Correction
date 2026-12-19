import test from 'node:test';
import assert from 'node:assert/strict';

import { Object3D } from '../src/core/Object3D.js';
import { Scene } from '../src/core/Scene.js';
import { AnimationTimeline } from '../src/animation/AnimationTimeline.js';
import { viewport, sceneStore, timeline } from '../editor/store.js';
import { history } from '../editor/history.js';
import {
  restoreClipState,
} from '../editor/animation/playback.js';
import { setAnimationHooks } from '../editor/animation/constants.js';
import {
  createAudioMediaNode,
  syncAllAudioMediaPlayback,
  stopAllAudioMediaPlayback,
} from '../editor/media/audioRuntime.js';

test('restoreClipState solo re-evalua el clip restaurado y no altera otros objetos con clips', () => {
  const prevScene = viewport.scene;
  const prevUserObjects = sceneStore.userObjects;
  const prevClip = timeline.currentClip;
  const prevTime = timeline.currentTime;
  const prevPlaying = timeline.playing;

  try {
    const scene = new Scene();
    const objA = new Object3D();
    objA.name = 'A';
    const objB = new Object3D();
    objB.name = 'B';
    scene.add(objA, objB);

    viewport.scene = scene;
    sceneStore.userObjects = [objA, objB];
    timeline.clearAllClips();
    timeline.playing = false;

    const clipA = timeline.createClip(objA, 'ClipA', { duration: 2, select: true });
    objA.position.set(0, 0, 0);
    clipA.setObjectKeyframe(objA, 0, ['position']);
    const beforeSnapA = clipA.captureSnapshot();
    objA.position.set(5, 0, 0);
    clipA.setObjectKeyframe(objA, 0, ['position']);

    const clipB = timeline.createClip(objB, 'ClipB', { duration: 2, select: false });
    objB.position.set(1, 0, 0);
    clipB.setObjectKeyframe(objB, 0, ['position']);

    // El usuario movió objB manualmente (sin keyframe) a x=9
    objB.position.set(9, 0, 0);
    timeline.currentTime = 0;

    restoreClipState(clipA, beforeSnapA);

    assert.equal(objA.position.x, 0, 'objA debe restaurarse según clipA');
    assert.equal(objB.position.x, 9, 'objB no debe ser pisado por clipB al deshacer clipA');
  } finally {
    stopAllAudioMediaPlayback();
    timeline.clearAllClips();
    timeline.currentClip = prevClip;
    timeline.currentTime = prevTime;
    timeline.playing = prevPlaying;
    viewport.scene = prevScene;
    sceneStore.userObjects = prevUserObjects;
    setAnimationHooks({});
  }
});

test('AnimationTimeline snapshot preserva el clip activo por objeto al deshacer/rehacer', () => {
  const tl = new AnimationTimeline();
  const obj = new Object3D();
  obj.name = 'Hero';
  const c1 = tl.createClip(obj, 'Walk', { duration: 2, select: true });
  const c2 = tl.createClip(obj, 'Jump', { duration: 2, select: true });

  assert.equal(tl.getActiveClipForObject(obj), c2);
  const snapWithC2 = tl.captureStateSnapshot();

  tl.selectClip(c1);
  assert.equal(tl.getActiveClipForObject(obj), c1);

  tl.restoreStateSnapshot(snapWithC2, obj);
  assert.equal(tl.getActiveClipForObject(obj), c2, 'debe conservar c2 como clip activo de Hero');
});

test('history.undo ejecuta flushAutoKeyframeSessions antes de sacar del stack', () => {
  const prevFlush = history._hooks.flushAutoKeyframeSessions;
  let flushed = 0;
  try {
    history.clear();
    history.setHooks({
      flushAutoKeyframeSessions: () => {
        flushed++;
      },
    });
    history.push({
      type: 'custom',
      label: 'Prueba',
      undo: () => {},
      redo: () => {},
    });
    history.undo();
    assert.equal(flushed, 1, 'debe flushear sesiones pendientes de auto-keyframe antes de deshacer');
  } finally {
    history.clear();
    history.setHooks({ flushAutoKeyframeSessions: prevFlush });
  }
});

test('syncAllAudioMediaPlayback evita cortes/clicks y no repite setTargetAtTime si el volumen no cambió', () => {
  const prevAC = globalThis.AudioContext;
  const createdSources = [];
  let gainAutomationCalls = 0;
  let fakeTime = 1.0;

  class FakeAudioContext {
    constructor() {
      this.state = 'running';
      this.destination = {};
    }
    get currentTime() {
      return fakeTime;
    }
    resume() {
      this.state = 'running';
      return Promise.resolve();
    }
    createGain() {
      const gain = {
        value: 1,
        setTargetAtTime(v) {
          gainAutomationCalls++;
          this.value = v;
        },
        setValueAtTime(v) {
          this.value = v;
        },
        linearRampToValueAtTime(v) {
          this.value = v;
        },
        cancelScheduledValues() {},
      };
      return {
        gain,
        connect() {},
        disconnect() {},
      };
    }
    createBufferSource() {
      const src = {
        buffer: null,
        playbackRate: { value: 1 },
        onended: null,
        started: 0,
        stopped: 0,
        connect() {},
        disconnect() {},
        start() {
          this.started++;
        },
        stop() {
          this.stopped++;
        },
      };
      createdSources.push(src);
      return src;
    }
  }

  globalThis.AudioContext = FakeAudioContext;
  try {
    const audioNode = createAudioMediaNode({
      audioBuffer: { duration: 10 },
      name: 'Music.mp3',
      duration: 10,
      volume: 0.8,
      peaks: [0.5, 0.7],
    });

    // Arranque inicial
    syncAllAudioMediaPlayback([audioNode], 0, true, 1);
    assert.equal(createdSources.length, 1);
    const firstCalls = gainAutomationCalls;

    // Simular un frame lento (0.35s de deriva al mover cámara) con el mismo volumen: NO debe cortar ni spamear ganancia
    fakeTime = 1.35;
    syncAllAudioMediaPlayback([audioNode], 0.0, true, 1);
    assert.equal(createdSources.length, 1, 'no debe reiniciar el audio por una deriva <= 0.5s');
    assert.equal(createdSources[0].stopped, 0, 'el origen activo debe seguir sonando sin cortes');
    assert.equal(gainAutomationCalls, firstCalls, 'no debe llamar setTargetAtTime si el volumen no cambió');

    // Con forceResync (scrub o vuelta de loop), sí debe resincronizar limpiamente
    syncAllAudioMediaPlayback([audioNode], 2.0, true, 1, { forceResync: true });
    assert.equal(createdSources.length, 2, 'forceResync debe crear un nuevo source en el tiempo buscado');
    assert.equal(createdSources[0].stopped, 1, 'el source anterior debe detenerse con fade');
  } finally {
    stopAllAudioMediaPlayback();
    globalThis.AudioContext = prevAC;
  }
});
