import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AdaptiveGovernor,
  TIER_FULL,
  TIER_BALANCED,
  TIER_FAST,
  TIER_ULTRA,
  TIER_SURVIVAL,
} from '../src/render/adaptiveGovernor.js';
import {
  Scene,
  Mesh,
  BoxGeometry,
  StandardMaterial,
  PerspectiveCamera,
  Renderer,
} from '../made3d.module.js';
import { MegaModelManager } from '../src/render/megaModel.js';
import { GL2Resources } from '../src/render/WebGL2/GL2Resources.js';
import { Geometry } from '../src/geometry/Geometry.js';
import { SoftwareOcclusionCuller } from '../src/render/occlusionCuller.js';

test('AdaptiveGovernor pre-conditions ultra-low devices before first frame on 60MB/100MB models', () => {
  const gov = new AdaptiveGovernor({ deviceTier: 'ultra-low', isMobile: true, deviceMemoryGB: 2, targetFps: 30 });
  assert.equal(gov.level, TIER_FAST);
  assert.equal(gov.allowCasPostPass, false, 'ultra-low starts direct-to-backbuffer without heavy CAS FBO');

  // 65 MB model on ultra-low phone
  gov.notifySceneLoad({ totalTriangles: 850_000, uniqueTriangles: 600_000 }, 65 * 1024 * 1024);
  assert.equal(gov.level, TIER_SURVIVAL);
  assert.equal(gov.allowShadowUpdates, false);
  assert.equal(gov.allowSyncGeometryPack, false);
  assert.equal(gov.allowQemWorker, false);
  assert.equal(gov.allowClusterLod, false);
  assert.equal(gov.displayRatioCap, 1.25, 'output display ratio stays >=1.25 so Turbo GSR visibly sharpens low-res renders');
  assert.ok(gov.screenCullPxInteract >= 10);

  // Desktop workstation with 100MB model stays far richer while still protected
  const deskGov = new AdaptiveGovernor({ deviceTier: 'high', isMobile: false, deviceMemoryGB: 16, targetFps: 60 });
  assert.equal(deskGov.level, TIER_FULL);
  deskGov.notifySceneLoad({ totalTriangles: 900_000, uniqueTriangles: 700_000 }, 100 * 1024 * 1024);
  assert.equal(deskGov.level, TIER_FAST);
  assert.equal(deskGov.allowShadowUpdates, true);
});

test('AdaptiveGovernor ignores warmup spikes, drops rapidly under load, recovers quality with headroom, and reuses result object', () => {
  const gov = new AdaptiveGovernor({ deviceTier: 'medium', isMobile: false, deviceMemoryGB: 8, targetFps: 60 });
  assert.equal(gov.level, TIER_FULL);

  // Startup shader compile spike (frames 1..5) must NOT drop quality
  for (let i = 1; i <= 5; i++) {
    const r = gov.recordFrame(i * 100, 120, 95, 120_000, 40, 20 * 1024 * 1024, false, 1.5, 0.35, 1.5);
    assert.equal(r.levelChanged, false);
    assert.equal(r.ratioStep, 0);
  }
  assert.equal(gov.level, TIER_FULL);

  // Reuse check: consecutive calls return the exact same result object (zero heap churn)
  let ratio = 1.5;
  const rA = gov.recordFrame(1000, 90, 75, 400_000, 120, 60 * 1024 * 1024, true, ratio, 0.35, 1.5);
  const rB = gov.recordFrame(1200, 90, 75, 400_000, 120, 60 * 1024 * 1024, true, ratio, 0.35, 1.5);
  assert.equal(rA, rB, 'recordFrame must reuse its result object to avoid GC pressure');

  // Sustained severe load drives ratio down AND escalates governor tier to protect FPS
  let t = 1400;
  for (let i = 0; i < 14; i++) {
    t += 220;
    const res = gov.recordFrame(t, 85, 70, 500_000, 180, 80 * 1024 * 1024, true, ratio, 0.35, 1.5);
    ratio = Math.max(0.35, Math.min(1.5, ratio + res.ratioStep));
  }
  assert.ok(ratio < 0.7, `expected pixelRatio to drop under severe load, got ${ratio}`);
  assert.ok(gov.level >= TIER_FAST, `expected governor to escalate to FAST+, got level ${gov.level}`);
  assert.equal(gov.allowCasPostPass, false, 'CAS FBO must disable when frame budget is tight');

  // Sustained headroom restores resolution FIRST and then recovers governor tier cleanly
  const droppedLevel = gov.level;
  const droppedRatio = ratio;
  for (let i = 0; i < 60; i++) {
    t += 900;
    const res = gov.recordFrame(t, 8, 5, 40_000, 20, 10 * 1024 * 1024, false, ratio, 0.35, 1.5);
    ratio = Math.max(0.35, Math.min(1.5, ratio + res.ratioStep));
  }
  assert.ok(ratio > droppedRatio + 0.3, `expected ratio recovery from ${droppedRatio}, got ${ratio}`);
  assert.ok(gov.level < droppedLevel, `expected governor tier recovery from ${droppedLevel}, got ${gov.level}`);
  assert.ok(gov.level <= TIER_BALANCED);
});

test('AdaptiveGovernor blocks sync CPU packing and huge QEM array clones on constrained memory', () => {
  const ultra = new AdaptiveGovernor({ deviceTier: 'ultra-low', isMobile: true, deviceMemoryGB: 2 });
  // Ultra-low starts at TIER_FAST -> sync packing off immediately
  assert.equal(ultra.canSyncPackGeometry(500), false);
  // 20MB QEM clone > 16MB ultra-low cap
  assert.equal(ultra.canCloneForQem(20 * 1024 * 1024), false);

  const med = new AdaptiveGovernor({ deviceTier: 'medium', isMobile: false, deviceMemoryGB: 8 });
  assert.equal(med.canSyncPackGeometry(1000), true);
  assert.equal(med.canSyncPackGeometry(200_000), false, 'huge 200K-vert mesh must never block main thread with sync packing');
  assert.equal(med.canCloneForQem(16 * 1024 * 1024), true);
  assert.equal(med.canCloneForQem(90 * 1024 * 1024), false);
});

test('Renderer always resets megaManager.beginFrame() even when shadows are disabled and skips occlusion scans when no occluders exist', () => {
  const scene = new Scene();
  const mat = new StandardMaterial({ color: 0xffffff });
  for (let i = 0; i < 6; i++) {
    const m = new Mesh(new BoxGeometry(1, 1, 1), mat);
    m.position.set(i * 2, 0, -5);
    scene.add(m);
  }
  const cam = new PerspectiveCamera(50, 16 / 9, 0.1, 200);
  cam.position.set(0, 2, 8);
  cam.lookAt(4, 0, -5);
  cam.updateMatrixWorld();
  cam.updateViewMatrix();

  let occResetCalls = 0;
  const r = new Renderer({ _deferBackend: true, canvas: {} });
  r.shadowsEnabled = false;
  r.megaMode = true;
  r.megaManager = new MegaModelManager({ active: true, deviceTier: 'ultra-low', isMobile: true });
  r._occlusionCuller = new SoftwareOcclusionCuller();
  const origReset = r._occlusionCuller.reset.bind(r._occlusionCuller);
  r._occlusionCuller.reset = (vp) => { occResetCalls++; return origReset(vp); };

  r.backend = {
    type: 'webgl2',
    isContextLost: () => false,
    getCapabilities: () => ({ maxTextureSize: 2048, maxRenderbufferSize: 2048, maxViewportWidth: 2048, maxViewportHeight: 2048 }),
    getShadowMapSize: () => 0,
    beginMainPass: () => {},
    drawSky: () => {},
    drawItem: () => {},
    endMainPass: () => {},
    dispose: () => {},
  };

  // Simulate exhausted upload budget from previous frame
  r.megaManager.frameUploadCount = 99;
  r.megaManager.frameLodUploads = 99;
  r.render(scene, cam, { skipAdapt: true });

  assert.equal(r.megaManager.frameUploadCount, 0, 'megaManager.beginFrame() MUST reset upload counts even with shadows off');
  assert.equal(r.megaManager.frameLodUploads, 0, 'megaManager.beginFrame() MUST reset LOD uploads even with shadows off');
  assert.equal(occResetCalls, 0, 'occlusion culler MUST be skipped in O(1) when scene has zero occluder-tagged meshes');
});

test('GL2Resources skips synchronous CPU quantization for massive meshes above safe cap', () => {
  const uploads = [];
  const gl = {
    ARRAY_BUFFER: 0x8892,
    ELEMENT_ARRAY_BUFFER: 0x8893,
    STATIC_DRAW: 0x88e4,
    UNSIGNED_INT: 0x1405,
    UNSIGNED_SHORT: 0x1403,
    SHORT: 0x1402,
    BYTE: 0x1400,
    UNSIGNED_BYTE: 0x1401,
    FLOAT: 0x1406,
    createVertexArray: () => ({}),
    bindVertexArray: () => {},
    createBuffer: () => ({}),
    bindBuffer: () => {},
    enableVertexAttribArray: () => {},
    disableVertexAttribArray: () => {},
    vertexAttribPointer: () => {},
    bufferData: (target, data) => { uploads.push({ target, ctor: data.constructor.name, byteLength: data.byteLength }); },
  };

  const hugeVerts = 25_000;
  const geo = new Geometry();
  geo.setAttribute('position', new Float32Array(hugeVerts * 3), 3);
  geo.setAttribute('normal', new Float32Array(hugeVerts * 3), 3);
  geo.computeBoundingBox();

  const renderer = {
    _frame: 1,
    gpuGeometryCompression: true,
    deviceTier: 'ultra-low',
    isMobile: true,
    governor: new AdaptiveGovernor({ deviceTier: 'ultra-low', isMobile: true, deviceMemoryGB: 2 }),
    info: { memory: { geometries: 0, geometryBytesRaw: 0, geometryBytesGpu: 0, textures: 0, programs: 0, instanceBuffers: 0 } },
  };
  const res = new GL2Resources({ gl, renderer });
  const gg = res.getGeometry(geo);
  assert.equal(gg.posScale, null, 'ultra-low must skip sync CPU quantization on giant mesh to avoid multi-second freeze');
  assert.ok(uploads.every((u) => u.ctor === 'Float32Array'), 'expected zero-copy direct Float32Array upload');
});

test('AdaptiveGovernor damps isolated GC spikes and backs off recovery on oscillation', () => {
  const gov = new AdaptiveGovernor({ deviceTier: 'medium', isMobile: false, deviceMemoryGB: 8, targetFps: 60 });
  // Establish steady healthy baseline (~10ms)
  for (let i = 1; i <= 12; i++) {
    gov.recordFrame(i * 100, 10, 6, 40_000, 20, 10 * 1024 * 1024, false, 1.5, 0.35, 1.5);
  }
  const emaBefore = gov.emaFrameMs;
  // Single isolated 180ms GC/OS hiccup must be clamped, not instantly tank level
  const spikeRes = gov.recordFrame(1500, 180, 140, 40_000, 20, 10 * 1024 * 1024, false, 1.5, 0.35, 1.5);
  assert.equal(spikeRes.levelChanged, false);
  assert.ok(gov.emaFrameMs < emaBefore + 15, `expected damped EMA after isolated spike, got ${gov.emaFrameMs}`);

  // Simulate drop -> quick recovery -> immediate choke -> backoff increases
  gov.level = TIER_FAST;
  gov._lastRecoverAt = 2000;
  gov._lastChangeAt = 1000;
  for (let i = 0; i < 6; i++) {
    gov.recordFrame(2200 + i * 250, 70, 55, 400_000, 120, 60 * 1024 * 1024, true, 0.6, 0.35, 1.5);
  }
  assert.ok(gov._backoffLevel >= 1, `expected oscillation backoff to increase, got ${gov._backoffLevel}`);
});

test('GL2Resources paces first-time texture uploads and caps synchronous generateMipmap per frame', () => {
  let mipCalls = 0;
  let texImageCalls = 0;
  const gl = {
    TEXTURE_2D: 0x0de1,
    TEXTURE0: 0x84c0,
    RGBA: 0x1908,
    RGBA8: 0x8058,
    SRGB8_ALPHA8: 0x8c43,
    UNSIGNED_BYTE: 0x1401,
    LINEAR: 0x2601,
    NEAREST: 0x2600,
    LINEAR_MIPMAP_LINEAR: 0x2703,
    LINEAR_MIPMAP_NEAREST: 0x2701,
    REPEAT: 0x2901,
    CLAMP_TO_EDGE: 0x812f,
    MIRRORED_REPEAT: 0x8370,
    TEXTURE_WRAP_S: 0x2802,
    TEXTURE_WRAP_T: 0x2803,
    TEXTURE_MIN_FILTER: 0x2801,
    TEXTURE_MAG_FILTER: 0x2800,
    TEXTURE_BASE_LEVEL: 0x813c,
    TEXTURE_MAX_LEVEL: 0x813d,
    UNPACK_FLIP_Y_WEBGL: 0x9240,
    UNPACK_PREMULTIPLY_ALPHA_WEBGL: 0x9241,
    createTexture: () => ({}),
    activeTexture: () => {},
    bindTexture: () => {},
    texParameteri: () => {},
    pixelStorei: () => {},
    texImage2D: () => { texImageCalls++; },
    generateMipmap: () => { mipCalls++; },
  };
  let uploads = 0;
  const renderer = {
    _frame: 10,
    _colorSpace: 'srgb',
    _quality: 'auto',
    deviceTier: 'medium',
    isMobile: false,
    interacting: false,
    _rt: null,
    _lockedCaptureSize: null,
    governor: new AdaptiveGovernor({ deviceTier: 'medium', isMobile: false }),
    info: { memory: { textures: 0 } },
    canUploadThisFrame: () => uploads < 2,
    recordFrameUpload: () => { uploads++; },
  };
  const makeTex = () => ({
    version: 1,
    colorSpace: 'linear',
    flipY: false,
    wrapS: 'repeat',
    wrapT: 'repeat',
    minFilter: 'linear-mipmap',
    magFilter: 'linear',
    mipmaps: [{ width: 4, height: 4, data: new Uint8Array(64) }],
    isReady: () => true,
    on: () => {},
    off: () => {},
  });
  const res = new GL2Resources({ gl, renderer, _maxAniso: 1, _aniso: null });
  res.bindTexture(makeTex(), 0);
  res.bindTexture(makeTex(), 1);
  res.bindTexture(makeTex(), 2); // 3rd texture in same frame must be deferred!

  assert.equal(uploads, 2, 'only 2 brand-new textures may upload in this frame');
  assert.equal(mipCalls, 1, 'at most 1 synchronous generateMipmap call per frame');
  assert.equal(res._deferredMipQueue.length, 1, '2nd texture mipmap should be queued for idle flush');
  assert.ok(texImageCalls >= 3, 'placeholder 1x1 must be created cleanly for deferred textures');
});

test('Renderer._resize skips tiny <=4px backbuffer reallocations outside capture/RT', () => {
  const prevWin = globalThis.window;
  globalThis.window = { devicePixelRatio: 1.0 };
  try {
    let widthSets = 0;
    let _w = 800;
    let _h = 600;
    const canvas = {
      style: {},
      get width() { return _w; },
      set width(v) { widthSets++; _w = v; },
      get height() { return _h; },
      set height(v) { _h = v; },
    };
    const r = Object.create(Renderer.prototype);
    r.domElement = canvas;
    r.info = {};
    r.deviceTier = 'medium';
    r.isMobile = false;
    r.sharpUpscale = false;
    r.superResolution = false;
    r.pixelateOnRotate = false;
    r.interacting = false;
    r._rt = null;
    r._lockedCaptureSize = null;
    r._interactionScale = 1;
    r.pixelRatio = 1.0;
    r.minPixelRatio = 0.5;
    r.minInteractionPixelRatio = 0.4;
    r._w = 802; // 2px jitter
    r._h = 601; // 1px jitter
    r._style = false;
    r.backend = { type: 'webgl2' };

    r._resize();
    assert.equal(widthSets, 0, 'tiny <=4px settled jitter must NOT reallocate WebGL backbuffer');
    assert.equal(canvas.width, 800);
  } finally {
    if (prevWin === undefined) delete globalThis.window;
    else globalThis.window = prevWin;
  }
});

test('AdaptiveGovernor keeps Turbo GSR fast upscaler active on low tiers and allows idle temporal refinement up to ULTRA', () => {
  const ultra = new AdaptiveGovernor({ deviceTier: 'ultra-low', isMobile: true, deviceMemoryGB: 2 });
  assert.equal(ultra.allowCasPostPass, false);
  assert.equal(ultra.allowFastUpscale, true, 'Turbo GSR 5-tap upscaler must stay active even on ultra-low');
  assert.equal(ultra.allowMotionTemporal, false, 'ultra-low skips fullscreen motion TAA bandwidth');
  assert.equal(ultra.allowIdleTemporal, true, 'ultra-low can still refine crisp idle frames');

  ultra.notifySceneLoad({ totalTriangles: 900_000, uniqueTriangles: 600_000 }, 65 * 1024 * 1024);
  assert.equal(ultra.level, TIER_SURVIVAL);
  assert.equal(ultra.allowFastUpscale, true, 'Turbo GSR stays available even in SURVIVAL');
  assert.equal(ultra.allowIdleTemporal, false, 'SURVIVAL pauses idle temporal loop');

  const med = new AdaptiveGovernor({ deviceTier: 'medium', isMobile: false, deviceMemoryGB: 8 });
  assert.equal(med.allowCasPostPass, true);
  assert.equal(med.allowMotionTemporal, true);
});

test('Renderer avoids pixelated fallback via Turbo GSR and computes motion reprojection matrix while orbiting', () => {
  const prevWin = globalThis.window;
  globalThis.window = { devicePixelRatio: 2.0 };
  try {
    const r = new Renderer({ _deferBackend: true, canvas: { width: 0, height: 0, style: {} } });
    r.deviceTier = 'ultra-low';
    r.isMobile = true;
    r.governor = new AdaptiveGovernor({ deviceTier: 'ultra-low', isMobile: true, deviceMemoryGB: 2 });
    r.pixelateOnRotate = true;
    r.superResolution = true;
    r.sharpUpscale = true;
    r.fastSpatialUpscale = true;
    r.interacting = true;
    r.pixelRatio = 0.65;
    r._interactionScale = 0.65;
    r.minPixelRatio = 0.35;
    r.minInteractionPixelRatio = 0.25;
    r._w = 400;
    r._h = 800;
    r._style = false;
    r.backend = {
      type: 'webgl2',
      compositor: {},
      isContextLost: () => false,
      getCapabilities: () => ({ maxTextureSize: 2048, maxRenderbufferSize: 2048, maxViewportWidth: 2048, maxViewportHeight: 2048 }),
      getShadowMapSize: () => 0,
      beginMainPass: () => {},
      drawSky: () => {},
      drawItem: () => {},
      endMainPass: () => {},
      dispose: () => {},
    };

    r._resize();
    assert.equal(r.domElement.style.imageRendering, '', 'Turbo GSR eliminates pixelated blocks while orbiting');
    assert.equal(r._upscaling, true, 'super-resolution stays active via Turbo GSR even when allowCasPostPass=false');

    // Now test camera-reprojected motion temporal on a medium tier
    r.deviceTier = 'medium';
    r.isMobile = false;
    r.governor = new AdaptiveGovernor({ deviceTier: 'medium', isMobile: false, deviceMemoryGB: 8 });
    r._resize();
    const scene = new Scene();
    const cam = new PerspectiveCamera(50, 0.5, 0.1, 100);
    cam.position.set(0, 1, 5);
    cam.lookAt(0, 0, 0);
    cam.updateMatrixWorld();
    cam.updateViewMatrix();

    // Frame 1 seeds prevUnjitteredVP
    r.render(scene, cam, { interacting: true, skipAdapt: true });
    assert.equal(r._hasPrevVP, true);

    // Move camera slightly -> Frame 2 must compute a valid non-NaN reprojection matrix and restore projection
    cam.position.set(0.3, 1.05, 4.9);
    cam.lookAt(0, 0, 0);
    cam.updateMatrixWorld();
    cam.updateViewMatrix();
    const origP8 = cam.projectionMatrix.elements[8];
    const origP9 = cam.projectionMatrix.elements[9];

    let sawMotionFlag = false;
    r.backend.beginMainPass = () => { sawMotionFlag = r._motionTemporalInFrame; };
    r.render(scene, cam, { interacting: true, skipAdapt: true });

    assert.equal(sawMotionFlag, true, 'moving frame 2 must activate motion-reprojected temporal upscaling');
    assert.equal(cam.projectionMatrix.elements[8], origP8, 'projection jitter X must be restored after render');
    assert.equal(cam.projectionMatrix.elements[9], origP9, 'projection jitter Y must be restored after render');
    assert.ok(Array.from(r._reprojMatrix.elements).every(Number.isFinite), 'reprojection matrix must be finite');
  } finally {
    if (prevWin === undefined) delete globalThis.window;
    else globalThis.window = prevWin;
  }
});

test('GL2Resources.hasGeometry and Renderer._pendingGeoStream drive progressive heavy-model loading', () => {
  const geo = new Geometry();
  geo.setAttribute('position', new Float32Array(9), 3);
  const res = new GL2Resources({ gl: null, renderer: null });
  assert.equal(res.hasGeometry(geo), false);
  res._geo.set(geo, { vao: {} });
  assert.equal(res.hasGeometry(geo), true);

  const r = Object.create(Renderer.prototype);
  r._pendingGeoStream = true;
  r._temporalAccumEnabled = false;
  r._upscaling = false;
  r._temporalFrames = 0;
  r._temporalMaxFrames = 0;
  r.interacting = false;
  assert.equal(r.needsTemporalFrames(), true, 'pending deferred heavy mesh uploads must keep frames pumping while idle');
  r._pendingGeoStream = false;
  assert.equal(r.needsTemporalFrames(), false);
});

test('AdaptiveGovernor keeps displayRatioCap crisp across tiers for Turbo GSR upscaling', () => {
  const ultra = new AdaptiveGovernor({ deviceTier: 'ultra-low', isMobile: true, deviceMemoryGB: 2 });
  assert.ok(ultra.displayRatioCap >= 1.65, `ultra-low initial cap should stay crisp, got ${ultra.displayRatioCap}`);
  ultra.level = TIER_ULTRA;
  assert.ok(ultra.displayRatioCap >= 1.5);
  ultra.level = TIER_SURVIVAL;
  assert.ok(ultra.displayRatioCap >= 1.25);

  const mobile = new AdaptiveGovernor({ deviceTier: 'low', isMobile: true, deviceMemoryGB: 3 });
  mobile.level = TIER_SURVIVAL;
  assert.ok(mobile.displayRatioCap >= 1.35);

  const desk = new AdaptiveGovernor({ deviceTier: 'medium', isMobile: false, deviceMemoryGB: 8 });
  desk.level = TIER_SURVIVAL;
  assert.ok(desk.displayRatioCap >= 1.5);
});

test('Renderer.applySceneLoadBudget lowers internal pixelRatio immediately before frame 1 on heavy models', () => {
  const prevWin = globalThis.window;
  globalThis.window = { devicePixelRatio: 2.0 };
  try {
    const r = new Renderer({ _deferBackend: true, canvas: { width: 0, height: 0, style: {} } });
    r.deviceTier = 'low';
    r.isMobile = true;
    r.adaptive = true;
    r.maxPixelRatio = 1.5;
    r.minPixelRatio = 0.45;
    r.minInteractionPixelRatio = 0.32;
    r.pixelRatio = 1.5;
    r._w = 400;
    r._h = 800;
    r._style = false;
    r.governor = new AdaptiveGovernor({ deviceTier: 'low', isMobile: true, deviceMemoryGB: 3, targetFps: 30 });
    r.backend = { type: 'webgl2', compositor: {} };

    // Simulate opening a 65 MB heavy model
    r.applySceneLoadBudget({ totalTriangles: 850_000, uniqueTriangles: 600_000 }, 65 * 1024 * 1024);
    assert.equal(r.governor.level, TIER_ULTRA);
    assert.ok(r.pixelRatio <= 0.75, `heavy model must open at low internal pixelRatio, got ${r.pixelRatio}`);
    const sz = r.getInternalRenderSize();
    assert.ok(sz.rw < sz.dw, `expected internal width (${sz.rw}) smaller than crisp display (${sz.dw})`);
    assert.equal(sz.upscaling, true, 'edge-directed reconstructor must activate immediately on frame 1');
  } finally {
    if (prevWin === undefined) delete globalThis.window;
    else globalThis.window = prevWin;
  }
});

test('CompositorPass.applyCasOnly discards unused depth buffer via invalidateFramebuffer for mobile TBDR speed', async () => {
  const { GL2CompositorPass } = await import('../src/render/WebGL2/CompositorPass.js');
  const comp = new GL2CompositorPass();
  comp._casFbo = { id: 'cas' };
  comp._casColorTex = { id: 'col' };
  comp._casW = 320;
  comp._casH = 640;
  comp._gsrProg = { program: {}, byName: {} };

  let invalidated = null;
  const gl = {
    SCISSOR_TEST: 1, DEPTH_TEST: 2, BLEND: 3, CULL_FACE: 4, BACK: 5,
    FRAMEBUFFER: 6, DEPTH_ATTACHMENT: 7, TEXTURE0: 8, TEXTURE_2D: 9, TRIANGLES: 10,
    disable: () => {}, enable: () => {}, depthMask: () => {}, colorMask: () => {}, cullFace: () => {},
    bindFramebuffer: () => {}, viewport: () => {}, useProgram: () => {}, activeTexture: () => {},
    bindTexture: () => {}, drawArrays: () => {},
    invalidateFramebuffer: (_target, attachments) => { invalidated = attachments; },
  };
  const backend = { gl, _skyVao: {}, res: { bindVAO: () => {} }, resetState: () => {} };
  comp.applyCasOnly(backend, { dstFbo: null, srcW: 320, srcH: 640, w: 640, h: 1280, fastMode: true, temporal: false });
  assert.deepEqual(invalidated, [7], 'unused _casFbo DEPTH_ATTACHMENT must be invalidated on mobile TBDR GPUs');
});

test('GL2Backend.drawItem enforces byte-budgeted geometry streaming and caches static normal matrices', async () => {
  const { GL2Backend } = await import('../src/render/WebGL2/GL2Backend.js');

  const bigGeo1 = new Geometry();
  bigGeo1.setAttribute('position', new Float32Array(900_000), 3); // ~3.6 MB
  const bigGeo2 = new Geometry();
  bigGeo2.setAttribute('position', new Float32Array(900_000), 3); // ~3.6 MB
  const bigGeo3 = new Geometry();
  bigGeo3.setAttribute('position', new Float32Array(900_000), 3); // ~3.6 MB

  const uploaded = new Set();
  const mat = new StandardMaterial({ color: 0xffffff });
  const m1 = new Mesh(bigGeo1, mat);
  const m2 = new Mesh(bigGeo2, mat);
  const m3 = new Mesh(bigGeo3, mat);
  m1.updateMatrixWorld();
  m2.updateMatrixWorld();
  m3.updateMatrixWorld();

  let nmCalls = 0;
  const origNm = m1.matrixWorld.normalMatrix.bind(m1.matrixWorld);
  m1.matrixWorld.normalMatrix = (out) => { nmCalls++; return origNm(out); };

  const gl = {
    TRIANGLES: 4,
    UNSIGNED_SHORT: 5123,
    useProgram: () => {},
    uniformMatrix4fv: () => {},
    uniformMatrix3fv: () => {},
    drawArrays: () => {},
  };
  const prog = {
    program: {},
    frame: 1,
    uModel: {},
    uNormalMatrix: {},
    byName: {},
  };
  const renderer = {
    _frame: 1,
    _rt: null,
    _lockedCaptureSize: null,
    _frameGeoUploads: 0,
    _frameGeoUploadBytes: 0,
    _pendingGeoStream: false,
    _globals: {},
    megaMode: false,
    governor: new AdaptiveGovernor({ deviceTier: 'ultra-low', isMobile: true, deviceMemoryGB: 2 }),
    _isGpuSkin: () => false,
    _hasMorph: () => false,
    resolveRenderGeometry: (mesh) => mesh.geometry,
  };
  renderer.governor.heavyScene = true;
  renderer.governor.uploadCapPerFrame = 4;
  renderer.governor.uploadByteBudget = 3 * 1024 * 1024; // smaller than a single 3.6 MB mesh

  const fakeBackend = Object.create(GL2Backend.prototype);
  fakeBackend.gl = gl;
  fakeBackend.renderer = renderer;
  fakeBackend._glCapture = null;
  fakeBackend._cur = prog;
  fakeBackend._lastMat = mat;
  fakeBackend._lastMatProg = prog;
  fakeBackend._nm = new Float32Array(9);
  fakeBackend.res = {
    hasGeometry: (g) => uploaded.has(g),
    getGeometry: (g) => { uploaded.add(g); return { vao: {}, indexed: false, count: 3 }; },
    applyPositionQuantUniforms: () => {},
    setMorphUniforms: () => {},
    setSkinUniforms: () => {},
  };
  fakeBackend._getProgram = () => prog;
  fakeBackend._upload = () => {};
  fakeBackend._uploadSamplers = () => {};
  fakeBackend._setState = () => {};
  fakeBackend._issue = () => {};

  // First oversized mesh (>3 MB budget) must STILL upload so streaming never deadlocks
  fakeBackend.drawItem({ mesh: m1, material: mat, alphaPass: 'all', screenPx: 100 });
  assert.equal(uploaded.has(bigGeo1), true, 'first oversized mesh must upload even if > byteBudget');
  assert.equal(nmCalls, 1, 'normalMatrix computed on first draw');

  // Second mesh exceeds byteBudget in the same frame -> must defer
  fakeBackend.drawItem({ mesh: m2, material: mat, alphaPass: 'all', screenPx: 100 });
  assert.equal(uploaded.has(bigGeo2), false, 'second heavy mesh must defer when byteBudget is exceeded');
  assert.equal(renderer._pendingGeoStream, true);

  // Redrawing unchanged static m1 must reuse cached normalMatrix (no redundant 3x3 inverse)
  fakeBackend.drawItem({ mesh: m1, material: mat, alphaPass: 'all', screenPx: 100 });
  assert.equal(nmCalls, 1, 'static mesh must reuse cached normalMatrix');

  // Mutating m1 world rotation invalidates cached normalMatrix
  m1.matrixWorld.elements[0] = 0.5;
  fakeBackend.drawItem({ mesh: m1, material: mat, alphaPass: 'all', screenPx: 100 });
  assert.equal(nmCalls, 2, 'changed matrixWorld must recompute normalMatrix');
});

test('restoreProjectSceneData pre-budgets renderer BEFORE applyEnvironmentPreset on heavy projects', async () => {
  const { restoreProjectSceneData } = await import('../editor/project/serializer/sceneGraph.js');
  const order = [];
  const scene = new Scene();
  const renderer = {
    enableMegaModelMode: (stats) => order.push(['mega', stats.totalTriangles]),
    applySceneLoadBudget: (stats, bytes) => order.push(['budget', stats.totalTriangles, bytes]),
  };
  const vertCount = 180_000 * 3; // 180K unindexed tris
  const pos = new Float32Array(vertCount * 3);
  const sceneData = {
    textures: [],
    materials: [{ type: 'standard', color: 0xffffff }],
    nodes: [
      {
        kind: 'mesh',
        name: 'HeavySavedMesh',
        material: 0,
        geometry: {
          kind: 'buffer',
          attributes: {
            position: { itemSize: 3, normalized: false, data: pos },
          },
        },
        children: [],
      },
    ],
    environment: { preset: 'studio', intensity: 0.7 },
  };
  const ok = await restoreProjectSceneData(sceneData, {
    viewport: { scene, renderer },
    sceneStore: { userObjects: [], spinObjects: new Set() },
    lighting: {},
    applyEnvironmentPreset: (preset) => order.push(['env', preset]),
  });
  assert.equal(ok, true);
  assert.equal(order[0][0], 'budget', 'applySceneLoadBudget must run BEFORE applyEnvironmentPreset');
  assert.ok(order[0][1] >= 180_000);
  assert.equal(order[1][0], 'env');
});

test('Texture-heavy projects and quality=low immediately lower internal pixelRatio before frame 1 (no high-res flash)', async () => {
  const { restoreProjectSceneData } = await import('../editor/project/serializer/sceneGraph.js');
  const prevWin = globalThis.window;
  globalThis.window = { devicePixelRatio: 2.0 };
  try {
    const r = new Renderer({ _deferBackend: true, canvas: { width: 0, height: 0, style: {} } });
    r.deviceTier = 'low';
    r.isMobile = true;
    r._quality = 'low';
    r.adaptive = false; // even when user picked explicit 'low', heavy load must not flash high-res
    r.maxPixelRatio = 1.5;
    r.minPixelRatio = 0.35;
    r.minInteractionPixelRatio = 0.25;
    r.pixelRatio = 1.5;
    r._w = 400;
    r._h = 800;
    r._style = false;
    r.governor = new AdaptiveGovernor({ deviceTier: 'low', isMobile: true, deviceMemoryGB: 3, targetFps: 30 });
    r.backend = { type: 'webgl2', compositor: {} };

    const smallGeo = new Float32Array(300 * 3); // only 300 tris, but projectSizeBytes is 18 MB (textures!)
    const scene = new Scene();
    const ok = await restoreProjectSceneData(
      {
        textures: [],
        materials: [{ type: 'standard', color: 0xffffff }],
        nodes: [
          {
            kind: 'mesh',
            name: 'TexHeavyMesh',
            material: 0,
            geometry: { kind: 'buffer', attributes: { position: { itemSize: 3, normalized: false, data: smallGeo } } },
            children: [],
          },
        ],
        environment: { preset: 'none' },
      },
      {
        viewport: { scene, renderer: r },
        sceneStore: { userObjects: [], spinObjects: new Set() },
        lighting: {},
        projectSizeBytes: 18 * 1024 * 1024,
      }
    );
    assert.equal(ok, true);
    assert.equal(r.governor.heavyScene, true, '18 MB texture-heavy project must mark heavyScene');
    assert.ok(r.pixelRatio <= 0.78, `expected low initial pixelRatio without high-res flash, got ${r.pixelRatio}`);
    assert.equal(r.getInternalRenderSize().upscaling, true, 'upscaler must be active on frame 1');
  } finally {
    if (prevWin === undefined) delete globalThis.window;
    else globalThis.window = prevWin;
  }
});

