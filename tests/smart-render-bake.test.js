import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  Scene,
  Mesh,
  BoxGeometry,
  PerspectiveCamera,
  DirectionalLight,
  StandardMaterial,
  Mat4,
  Renderer,
  BufferAttribute,
  SmartBakeManager,
  computeBakedVertexAo,
} from '../made3d.module.js';
import {
  DEFAULT_SMART_RENDER_PREFS,
  normalizeSmartRenderPrefs,
  readSmartRenderPrefs,
  writeSmartRenderPrefs,
  updateSmartRenderPrefs,
} from '../editor/ui/smartRenderPreferences.js';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function createMockRenderer(opts = {}) {
  let shadowRenders = 0;
  let shadowReuses = 0;
  const r = new Renderer({ _deferBackend: true, canvas: { width: 400, height: 800, style: {} } });
  r.deviceTier = opts.deviceTier || 'ultra-low';
  r.isMobile = opts.isMobile !== undefined ? opts.isMobile : true;
  r.shadowsEnabled = true;
  r.detailMapsEnabled = true;
  r.sharpUpscale = true;
  r.superResolution = true;
  r.temporalUpscale = true;
  r.staticShadowCache = true;
  r.pixelRatio = 0.65;
  r.maxPixelRatio = 1.0;
  r.minPixelRatio = 0.35;
  r.minInteractionPixelRatio = 0.25;
  r._w = 400;
  r._h = 800;
  r._internalW = 260;
  r._internalH = 520;
  r._displayW = 700;
  r._displayH = 1400;
  r._upscaling = true;
  r.backend = {
    type: 'webgl2',
    compositor: {},
    isContextLost: () => false,
    getCapabilities: () => ({
      maxTextureSize: 4096,
      maxRenderbufferSize: 4096,
      maxViewportWidth: 4096,
      maxViewportHeight: 4096,
    }),
    getShadowMapSize: () => 512,
    prepareRenderTarget: () => {},
    renderShadowMap: () => {
      shadowRenders++;
      return { texture: {}, matrix: new Mat4(), size: 512 };
    },
    reuseShadowMap: (_l, mat) => {
      shadowReuses++;
      return { texture: {}, matrix: mat || new Mat4(), size: 512 };
    },
    beginMainPass: () => {},
    drawSky: () => {},
    drawItem: () => {},
    endMainPass: () => {},
    dispose: () => {},
  };
  return {
    renderer: r,
    getShadowCounts: () => ({ shadowRenders, shadowReuses }),
  };
}

test('Renderer foveated strength adapts safely by device tier and respects explicit overrides', () => {
  const { renderer } = createMockRenderer({ deviceTier: 'ultra-low', isMobile: true });
  assert.ok(renderer.getEffectiveFoveated() >= 0.7);

  renderer.deviceTier = 'low';
  renderer.isMobile = true;
  renderer.foveatedRendering = null;
  assert.ok(renderer.getEffectiveFoveated() > 0 && renderer.getEffectiveFoveated() < 0.6);

  renderer.deviceTier = 'high';
  renderer.isMobile = false;
  renderer.foveatedRendering = null;
  assert.equal(renderer.getEffectiveFoveated(), 0);

  renderer.foveatedRendering = true;
  assert.ok(renderer.getEffectiveFoveated() > 0.4);

  renderer.foveatedRendering = false;
  assert.equal(renderer.getEffectiveFoveated(), 0);

  renderer.foveatedRendering = true;
  renderer.foveatedStrength = 0.33;
  assert.equal(renderer.getEffectiveFoveated(), 0.33);
});

test('Temporal super-resolution converges over 4 settled frames, resets on move, and never mutates camera projection', () => {
  const scene = new Scene();
  const box = new Mesh(new BoxGeometry(2, 2, 2), new StandardMaterial({ color: 0xffffff }));
  scene.add(box);

  const cam = new PerspectiveCamera(50, 0.5, 0.1, 100);
  cam.position.set(0, 2, 6);
  cam.lookAt(0, 0, 0);
  cam.updateMatrixWorld();
  cam.updateViewMatrix();
  const origProj = cam.projectionMatrix.elements.slice();

  const { renderer } = createMockRenderer({ deviceTier: 'ultra-low' });

  // Frame 0..3 when settled
  const samples = [];
  for (let i = 0; i < 4; i++) {
    renderer.render(scene, cam, { skipAdapt: true, interacting: false });
    samples.push(renderer.info.temporalSample);
    assert.deepEqual(Array.from(cam.projectionMatrix.elements), Array.from(origProj), 'projectionMatrix must be restored after render');
  }
  assert.deepEqual(samples, [0, 1, 2, 3]);
  assert.equal(renderer.needsTemporalFrames(), false, 'convergence must stop after 4 samples');

  // Moving camera resets temporal accumulation
  cam.position.set(2, 2, 6);
  cam.lookAt(0, 0, 0);
  cam.updateMatrixWorld();
  cam.updateViewMatrix();
  renderer.render(scene, cam, { skipAdapt: true, interacting: false });
  assert.equal(renderer.info.temporalSample, 0);
  assert.equal(renderer.needsTemporalFrames(), true);

  // Interacting also resets temporal state
  renderer.render(scene, cam, { skipAdapt: true, interacting: true });
  assert.equal(renderer.info.temporalSample, 0);
});

test('Static shadow cache reuses shadow map during camera orbit and invalidates on transform/deform/light change', () => {
  const scene = new Scene();
  const light = new DirectionalLight(0xffffff, 1.5);
  light.position.set(5, 8, 5);
  light.target.set(0, 0, 0);
  light.castShadow = true;
  scene.add(light);

  const mesh = new Mesh(new BoxGeometry(2, 2, 2), new StandardMaterial({ color: 0xffffff }));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  scene.add(mesh);

  const cam = new PerspectiveCamera(50, 1, 0.1, 100);
  cam.position.set(0, 3, 8);
  cam.lookAt(0, 0, 0);

  const { renderer, getShadowCounts } = createMockRenderer();

  // First render computes shadow map
  renderer.render(scene, cam, { skipAdapt: true, interacting: false });
  assert.deepEqual(getShadowCounts(), { shadowRenders: 1, shadowReuses: 0 });

  // Moving ONLY the camera reuses cached shadow map
  cam.position.set(6, 4, 4);
  cam.lookAt(0, 0, 0);
  renderer.render(scene, cam, { skipAdapt: true, interacting: false });
  assert.deepEqual(getShadowCounts(), { shadowRenders: 1, shadowReuses: 1 });
  assert.equal(renderer.info.shadowReused, true);

  // Rotating a caster invalidates cache
  mesh.rotation.y = 0.7;
  renderer.render(scene, cam, { skipAdapt: true, interacting: false });
  assert.deepEqual(getShadowCounts(), { shadowRenders: 2, shadowReuses: 1 });

  // Deforming geometry invalidates cache
  mesh.geometry.attributes.position.needsUpdate = true;
  renderer.render(scene, cam, { skipAdapt: true, interacting: false });
  assert.deepEqual(getShadowCounts(), { shadowRenders: 3, shadowReuses: 1 });

  // Changing light intensity invalidates cache
  light.intensity = 2.5;
  renderer.render(scene, cam, { skipAdapt: true, interacting: false });
  assert.deepEqual(getShadowCounts(), { shadowRenders: 4, shadowReuses: 1 });
});

test('SmartBakeManager classifies edits, isolates live editing, preserves shared materials, and restores losslessly', () => {
  const scene = new Scene();
  const shadowReasons = [];
  const bakedMeshes = [];
  const bake = new SmartBakeManager({
    enabled: true,
    onShadowDirty: (_m, reason) => shadowReasons.push(reason),
    onMeshBaked: (m) => bakedMeshes.push(m),
  });

  const floor = new Mesh(new BoxGeometry(10, 0.2, 10), new StandardMaterial({ color: 0x333333 }));
  floor.isFloor = true;
  floor.position.set(0, 0, 0);
  scene.add(floor);

  const meshA = new Mesh(new BoxGeometry(1, 1, 1), new StandardMaterial({ color: 0xffffff }));
  meshA.position.set(0, 0.5, 0);
  meshA.updateMatrixWorld();

  const meshB = new Mesh(new BoxGeometry(1, 1, 1), new StandardMaterial({ color: 0xffffff }));
  meshB.position.set(3, 0.5, 0);
  meshB.updateMatrixWorld();

  // Shared material pair should NOT have vertexColors mutated
  const sharedMat = new StandardMaterial({ color: 0x88aaee });
  const shared1 = new Mesh(new BoxGeometry(1, 1, 1), sharedMat);
  const shared2 = new Mesh(new BoxGeometry(1, 1, 1), sharedMat);
  scene.add(meshA, meshB, shared1, shared2);

  // Sync & bake
  bake.syncScene(scene);
  assert.equal(bake.getStats().pendingCount, 2);
  assert.equal(bake.bakeAllNow(scene), 2);
  assert.equal(sharedMat.vertexColors, false, 'shared material must remain untouched');
  assert.equal(meshA.material.vertexColors, true);
  assert.ok(meshA.geometry.attributes.color instanceof BufferAttribute);
  assert.ok(meshB.geometry.attributes.color instanceof BufferAttribute);

  // Transform-only edit on meshA preserves its baked AO and only marks shadows dirty
  meshA.position.set(1.5, 0.5, 0);
  meshA.updateMatrixWorld();
  const tSync = bake.syncScene(scene);
  assert.equal(tSync.shadowDirty, true);
  assert.equal(tSync.queued, 0, 'transform-only edit must keep existing baked AO');
  assert.ok(shadowReasons.includes('transform'));

  // Entering live edit ONLY restores meshA while meshB stays baked
  bake.setEditingObjects([meshA]);
  assert.equal(meshA.material.vertexColors, false);
  assert.equal(meshB.material.vertexColors, true);
  assert.equal(bake.getStats().liveEditingCount, 1);

  // Deforming meshA while editing queues only meshA upon exiting edit
  meshA.geometry.attributes.position.needsUpdate = true;
  bake.setEditingObjects([]);
  assert.equal(bake.getStats().pendingCount, 1);
  assert.equal(bake.stepQueue(scene, 50), 1);
  assert.equal(meshA.material.vertexColors, true);

  // Topology change restores and re-queues
  const oldGeo = meshA.geometry;
  meshA.geometry = new BoxGeometry(2, 2, 2);
  assert.notEqual(oldGeo.id, meshA.geometry.id);
  const topSync = bake.syncScene(scene);
  assert.equal(topSync.queued, 1);
  assert.ok(shadowReasons.includes('topology'));

  // AO darkens vertices near floor compared to top vertices
  const ao = computeBakedVertexAo(meshB, [], { strength: 0.7, floorY: 0, hasFloor: true });
  const pos = meshB.geometry.attributes.position.array;
  let bottomAvg = 0, bottomN = 0, topAvg = 0, topN = 0;
  for (let i = 0; i < meshB.geometry.vertexCount; i++) {
    if (pos[i * 3 + 1] < 0) { bottomAvg += ao[i]; bottomN++; }
    else { topAvg += ao[i]; topN++; }
  }
  assert.ok(bottomAvg / bottomN < topAvg / topN, 'bottom vertices near floor should have stronger AO darkening');

  // Restoring all removes baked colors and restores material flags
  bake.restoreAll();
  assert.equal(meshB.material.vertexColors, false);
  assert.equal(meshB.geometry.attributes.color, undefined);
});

test('smartRenderPreferences persist cleanly and Studio files wire all new controls', () => {
  const map = new Map();
  const storage = {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
  };

  assert.deepEqual(readSmartRenderPrefs(storage), DEFAULT_SMART_RENDER_PREFS);
  assert.deepEqual(normalizeSmartRenderPrefs(null), DEFAULT_SMART_RENDER_PREFS);

  writeSmartRenderPrefs({ temporalUpscale: false, foveatedRendering: true, staticShadowCache: false, autoBake: true }, storage);
  const updated = updateSmartRenderPrefs({ autoBake: false }, storage);
  assert.deepEqual(updated, {
    temporalUpscale: false,
    foveatedRendering: true,
    staticShadowCache: false,
    autoBake: false,
  });

  const studioHtml = fs.readFileSync(path.join(ROOT_DIR, 'studio.html'), 'utf8');
  assert.match(studioHtml, /id="smart-temporal-upscale"/);
  assert.match(studioHtml, /id="smart-foveated"/);
  assert.match(studioHtml, /id="smart-shadow-cache"/);
  assert.match(studioHtml, /id="smart-auto-bake"/);
  assert.match(studioHtml, /id="btn-smart-rebake"/);

  const compCode = fs.readFileSync(path.join(ROOT_DIR, 'src/render/WebGL2/CompositorPass.js'), 'utf8');
  assert.match(compCode, /uFoveated/);
  assert.match(compCode, /TAA_FRAG/);
});
