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
  assert.equal(gov.displayRatioCap, 1.0);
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
