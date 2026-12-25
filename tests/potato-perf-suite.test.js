import test from 'node:test';
import assert from 'node:assert/strict';
import {
  Scene,
  Object3D,
  Mesh,
  BoxGeometry,
  PerspectiveCamera,
  StandardMaterial,
  Mat4,
  Renderer,
  autoInstanceScene,
  batchStaticScene,
} from '../made3d.module.js';

function createMockRenderer(opts = {}) {
  const drawn = [];
  const r = new Renderer({ _deferBackend: true, canvas: {} });
  if (opts.isMobile !== undefined) r.isMobile = opts.isMobile;
  if (opts.deviceTier !== undefined) r.deviceTier = opts.deviceTier;
  if (opts.lowEndTextureCap !== undefined) r.lowEndTextureCap = opts.lowEndTextureCap;
  r.backend = {
    type: 'webgl2',
    isContextLost: () => false,
    getCapabilities: () => ({
      maxTextureSize: 4096,
      maxRenderbufferSize: 4096,
      maxViewportWidth: 4096,
      maxViewportHeight: 4096,
    }),
    getShadowMapSize: () => 1024,
    prepareRenderTarget: () => {},
    renderShadowMap: () => ({ texture: {}, matrix: new Mat4(), size: 1024 }),
    reuseShadowMap: (_l, mat) => ({ texture: {}, matrix: mat || new Mat4(), size: 1024 }),
    beginMainPass: () => { drawn.length = 0; },
    drawSky: () => {},
    drawItem: (item) => { drawn.push({ name: item.mesh?.name, screenPx: item.screenPx }); },
    endMainPass: () => {},
    dispose: () => {},
  };
  return { renderer: r, drawn };
}

test('autoInstanceScene colapsa copias estáticas en un solo InstancedMesh respetando objetos animados', () => {
  const root = new Object3D();
  const sharedGeo = new BoxGeometry(1, 2, 1);
  const sharedMat = new StandardMaterial({ color: 0x33aa55 });
  const animated = new Set();

  for (let i = 0; i < 6; i++) {
    const m = new Mesh(sharedGeo, sharedMat);
    m.name = 'Pino';
    m.position.set(i * 4, 0, -i);
    if (i === 5) animated.add(m);
    root.add(m);
  }

  const stats = autoInstanceScene(root, { minInstances: 3, excludeObjects: animated });
  assert.equal(stats.instancedGroups, 1);
  assert.equal(stats.collapsedMeshes, 5);
  assert.equal(root.children.length, 2, 'Expected 1 InstancedMesh + 1 excluded animated Mesh');

  const inst = root.children.find((c) => c.isInstancedMesh);
  assert.ok(inst);
  assert.equal(inst.count, 5);
  assert.equal(inst.geometry, sharedGeo, 'Source geometry must be shared untouched');
  assert.equal(inst.material, sharedMat);
  assert.ok(inst.boundingSphere && inst.boundingSphere.radius > 0);
  // Check 4th instance translation preserved
  assert.equal(inst.instanceMatrix.array[3 * 16 + 12], 12);
  assert.equal(inst.instanceMatrix.array[3 * 16 + 14], -3);
});

test('batchStaticScene fusiona piezas pequeñas estáticas sin mutar geometrías originales', () => {
  const root = new Object3D();
  const mat = new StandardMaterial({ color: 0xffffff });
  const origGeos = [];

  for (let i = 0; i < 5; i++) {
    const g = new BoxGeometry(1, 1, 1);
    origGeos.push(g);
    const m = new Mesh(g, mat);
    m.name = 'Roca';
    m.position.set(i * 3, 1, 0);
    root.add(m);
  }
  const beforePos0 = origGeos[0].attributes.position.array.slice();

  // Keep one shared copy externally to check immutability of geometry data
  const stats = batchStaticScene(root, { minBatchSize: 4, maxMeshTriangles: 1000 });
  assert.equal(stats.batchedGroups, 1);
  assert.equal(stats.mergedMeshes, 5);
  assert.equal(root.children.length, 1);

  const merged = root.children[0];
  assert.equal(merged.userData.staticBatched, true);
  assert.equal(merged.geometry.index.array instanceof Uint16Array, true);
  assert.equal(merged.geometry.triangleCount, 5 * 12);
  assert.deepEqual(Array.from(origGeos[0].attributes.position.array), Array.from(beforePos0));
});

test('Renderer aplica descarte por tamaño en pantalla siempre en móvil y calcula screenPx', () => {
  const scene = new Scene();
  const mat = new StandardMaterial({ color: 0xffffff });

  const tinyFar = new Mesh(new BoxGeometry(0.1, 0.1, 0.1), mat);
  tinyFar.name = 'PolvoLejano';
  tinyFar.position.set(0, 0, -250);

  const nearHero = new Mesh(new BoxGeometry(2, 2, 2), mat);
  nearHero.name = 'Heroe';
  nearHero.position.set(0, 0, -5);

  scene.add(tinyFar, nearHero);

  const cam = new PerspectiveCamera(50, 16 / 9, 0.5, 500);
  cam.position.set(0, 0, 0);
  cam.lookAt(0, 0, -10);
  cam.updateMatrixWorld();
  cam.updateViewMatrix();

  const { renderer, drawn } = createMockRenderer({ isMobile: true, deviceTier: 'ultra-low' });
  renderer.alwaysScreenCull = true;
  renderer._h = 400;
  renderer.render(scene, cam, { skipAdapt: true, interacting: false });

  const names = drawn.map((it) => it.name);
  assert.ok(names.includes('Heroe'));
  assert.ok(!names.includes('PolvoLejano'), 'Tiny far object should be culled even when not interacting with alwaysScreenCull');
  assert.ok(Number.isFinite(drawn[0].screenPx) && drawn[0].screenPx > 100);
});

test('Renderer soporta lowEndTextureCap=512 en ultra-low y throttle de subidas por frame', () => {
  const { renderer } = createMockRenderer({ isMobile: true, deviceTier: 'ultra-low', lowEndTextureCap: 512 });
  assert.equal(renderer._getMaxTextureDim(), 512);

  assert.equal(renderer.canUploadThisFrame(), true);
  renderer.recordFrameUpload();
  assert.equal(renderer.canUploadThisFrame(), true);
  renderer.recordFrameUpload();
  assert.equal(renderer.canUploadThisFrame(), false, 'ultra-low frame upload cap should stop at 2');
});

test('Renderer calcula nitidez CAS adaptativa automáticamente cuando baja la resolución interna', () => {
  const renderer = Object.create(Renderer.prototype);
  renderer.sharpUpscale = true;
  renderer.sharpness = null;
  renderer.pixelRatio = 2.0;
  renderer.interacting = false;
  renderer.pixelateOnRotate = false;
  renderer._rt = null;
  renderer._lockedCaptureSize = null;
  renderer._interactionScale = 1;
  renderer.minPixelRatio = 0.35;
  renderer.minInteractionPixelRatio = 0.25;

  // At full native DPR (2.0 on 2.0 screen), no extra sharpening pass is needed
  assert.equal(renderer.getEffectiveSharpness(2.0), 0);

  // On a potato phone rendering at 0.75 on a 2.0 screen, CAS sharpness turns up automatically
  renderer.pixelRatio = 0.75;
  const potatoSharp = renderer.getEffectiveSharpness(2.0);
  assert.ok(potatoSharp >= 0.65 && potatoSharp <= 0.78, `expected strong CAS sharpness for heavy downscale, got ${potatoSharp}`);

  // Mild downscale (1.5 on 2.0 screen) gets gentle sharpening
  renderer.pixelRatio = 1.5;
  const mildSharp = renderer.getEffectiveSharpness(2.0);
  assert.ok(mildSharp >= 0.18 && mildSharp < potatoSharp, `mild downscale (${mildSharp}) should be softer than heavy (${potatoSharp})`);

  // Respects explicit disable and manual override
  renderer.sharpness = 0.42;
  assert.equal(renderer.getEffectiveSharpness(2.0), 0.42);
  renderer.sharpUpscale = false;
  assert.equal(renderer.getEffectiveSharpness(2.0), 0);
});

test('Super-resolution mantiene el render 3D interno pequeño y presenta un canvas nítido de alta resolución', () => {
  const prevWin = globalThis.window;
  globalThis.window = { devicePixelRatio: 2.0 };
  try {
    const renderer = Object.create(Renderer.prototype);
    renderer.domElement = { width: 0, height: 0, style: {} };
    renderer.info = {};
    renderer.deviceTier = 'ultra-low';
    renderer.isMobile = true;
    renderer.sharpUpscale = true;
    renderer.superResolution = true;
    renderer.pixelateOnRotate = false;
    renderer.interacting = false;
    renderer._rt = null;
    renderer._lockedCaptureSize = null;
    renderer._interactionScale = 1;
    renderer.pixelRatio = 0.65;
    renderer.minPixelRatio = 0.35;
    renderer.minInteractionPixelRatio = 0.25;
    renderer._w = 400;
    renderer._h = 800;
    renderer._style = false;
    renderer.backend = { type: 'webgl2', compositor: {} };

    renderer._resize();
    const s = renderer.getInternalRenderSize();
    assert.equal(s.rw, 260, 'internal width should stay small (0.65x) for fast GPU fill-rate');
    assert.equal(s.rh, 520, 'internal height should stay small (0.65x) for fast GPU fill-rate');
    assert.equal(s.dw, 700, 'display width should stay crisp (1.75x cap on ultra-low)');
    assert.equal(s.dh, 1400, 'display height should stay crisp (1.75x cap on ultra-low)');
    assert.equal(s.upscaling, true);
    assert.equal(renderer.domElement.width, 700);
    assert.equal(renderer.domElement.height, 1400);
    assert.equal(renderer.info.upscaling, true);
  } finally {
    if (prevWin === undefined) delete globalThis.window;
    else globalThis.window = prevWin;
  }
});

test('Renderer protege contra picos de arranque, permite recuperar resolución y respeta minInternalHeight en móvil horizontal', () => {
  const prevWin = globalThis.window;
  globalThis.window = { devicePixelRatio: 2.0 };
  try {
    const r = Object.create(Renderer.prototype);
    r.domElement = { width: 0, height: 0, style: {} };
    r.info = {};
    r.adaptive = true;
    r.deviceTier = 'low';
    r.isMobile = true;
    r.sharpUpscale = true;
    r.superResolution = true;
    r.pixelateOnRotate = false;
    r.interacting = false;
    r._rt = null;
    r._lockedCaptureSize = null;
    r._interactionScale = 1;
    r.pixelRatio = 1.0;
    r.maxPixelRatio = 1.25;
    r.minPixelRatio = 0.78;
    r.minInteractionPixelRatio = 0.5;
    r.minInternalHeight = 320;
    r._target = 1000 / 30;
    r._n = 2;
    r._ema = 120;
    r._renderMsEma = 95;
    r._last = 100;
    r._lastAdaptAt = 0;
    r._cool = 0;
    r._ceil = Infinity;
    r._dropFrom = null;
    r._w = 880;
    r._h = 390;
    r._style = false;
    r.backend = { type: 'webgl2', compositor: {} };

    // Startup spike before warmup must NOT crush resolution
    r._adapt(180);
    assert.equal(r.pixelRatio, 1.0, 'startup shader compile spike should not drop pixelRatio');

    // After warmup under sustained load, pixelRatio steps down smoothly
    r._n = 12;
    r._last = 620;
    r._adapt(700);
    assert.ok(r.pixelRatio < 1.0 && r.pixelRatio >= 0.78, `expected bounded drop, got ${r.pixelRatio}`);
    const lowered = r.pixelRatio;

    // Sustained fast frames recover resolution back upward (no one-way lock!)
    r._ema = 16;
    r._renderMsEma = 12;
    r._last = 1200;
    r._adapt(1216);
    r._last = 1650;
    r._adapt(1666);
    assert.ok(r.pixelRatio > lowered, `expected resolution recovery from ${lowered}, got ${r.pixelRatio}`);

    // Landscape phone internal height never falls below minInternalHeight
    r.pixelRatio = 0.35;
    r.minPixelRatio = 0.35;
    r._resize();
    const s = r.getInternalRenderSize();
    assert.ok(s.rh >= 319, `expected internal height >= 320px floor on 390px landscape phone, got ${s.rh}`);
    assert.ok(s.dh >= 600, `expected crisp display height >= 600px, got ${s.dh}`);
  } finally {
    if (prevWin === undefined) delete globalThis.window;
    else globalThis.window = prevWin;
  }
});



