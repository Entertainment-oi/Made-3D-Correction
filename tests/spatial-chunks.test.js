import test from 'node:test';
import assert from 'node:assert/strict';
import {
  Scene,
  Mesh,
  PlaneGeometry,
  BoxGeometry,
  PerspectiveCamera,
  StandardMaterial,
  DirectionalLight,
  Mat4,
  Frustum,
  Renderer,
  splitGeometryIntoChunks,
  createChunkedMeshGroup,
  chunkMesh,
  isTransformedBoxInFrustum,
} from '../made3d.module.js';
import { MirrorMaterial } from '../src/materials/StylizedMaterials.js';
import {
  buildCinematicTerrainGeometry,
  buildCinematicShotSpecs,
  evaluateCinematicCameraPose,
} from '../editor/project/serializer/cinematicTemplate.js';

function createMockRenderer(opts = {}) {
  const passes = [];
  let shadowPasses = 0;
  const r = new Renderer({ _deferBackend: true, canvas: {} });
  if (opts.isMobile !== undefined) r.isMobile = opts.isMobile;
  if (opts.deviceTier !== undefined) r.deviceTier = opts.deviceTier;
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
    renderShadowMap: () => {
      shadowPasses++;
      return { texture: {}, matrix: new Mat4(), size: 1024 };
    },
    reuseShadowMap: (_light, mat) => ({ texture: {}, matrix: mat || new Mat4(), size: 1024 }),
    beginMainPass: (_clear, rt) => {
      passes.push({ rt, renderingReflection: r._renderingReflection, drawn: [] });
    },
    drawSky: () => {},
    drawItem: (item) => {
      passes[passes.length - 1]?.drawn.push(item.mesh);
    },
    endMainPass: () => {},
    dispose: () => {},
  };
  return { renderer: r, passes, getShadowPasses: () => shadowPasses };
}

test('splitGeometryIntoChunks preserva triángulos, atributos, compacta vértices y usa Uint16Array', () => {
  const geo = buildCinematicTerrainGeometry();
  const totalBefore = geo.triangleCount;
  const res = splitGeometryIntoChunks(geo, { chunkSize: 96, namePrefix: 'Terreno' });

  assert.ok(res.chunkCount > 12, `Expected many chunks, got ${res.chunkCount}`);
  assert.equal(res.totalTriangles, totalBefore);

  let summedTris = 0;
  for (const c of res.chunks) {
    summedTris += c.triangleCount;
    assert.ok(c.geometry.attributes.position);
    assert.ok(c.geometry.attributes.normal);
    assert.ok(c.geometry.attributes.color);
    assert.ok(c.geometry.attributes.uv);
    assert.ok(c.vertexCount > 0 && c.vertexCount <= 65535);
    assert.ok(c.geometry.index.array instanceof Uint16Array, 'Small chunks should use Uint16Array indices');
    assert.ok(c.bounds && Number.isFinite(c.bounds.min.x) && Number.isFinite(c.bounds.max.z));
  }
  assert.equal(summedTris, totalBefore);
});

test('createChunkedMeshGroup y chunkMesh habilitan frustum culling AABB y descartan la mayoría del terreno fuera de cámara', () => {
  const geo = buildCinematicTerrainGeometry();
  const mat = new StandardMaterial({ vertexColors: true });
  const chunked = createChunkedMeshGroup(geo, mat, {
    name: 'Montañas (Terreno)',
    chunkSize: 96,
    receiveShadow: true,
    castShadow: true,
  });

  assert.equal(chunked.group.name, 'Montañas (Terreno)');
  assert.ok(chunked.chunks.length > 12);
  for (const m of chunked.chunks) {
    assert.equal(m.material, mat);
    assert.equal(m.frustumCulled, true);
    assert.equal(m.userData.isSpatialChunk, true);
    assert.equal(m.userData.useAabbCulling, true);
  }

  const scene = new Scene();
  scene.add(chunked.group);
  const specs = buildCinematicShotSpecs();
  const pose = evaluateCinematicCameraPose(specs, 0);
  const cam = new PerspectiveCamera(pose.fov, 16 / 9, 0.5, 780);
  cam.position.set(pose.pos[0], pose.pos[1], pose.pos[2]);
  cam.lookAt(pose.target[0], pose.target[1], pose.target[2]);
  cam.updateMatrixWorld();
  cam.updateViewMatrix();

  const { renderer, passes } = createMockRenderer();
  renderer.render(scene, cam, { skipAdapt: true });

  const drawnCount = passes[0].drawn.length;
  assert.ok(drawnCount > 0, 'Some terrain chunks must be visible');
  assert.ok(renderer.info.culled > 0, 'Off-screen terrain chunks must be culled');
  assert.ok(
    drawnCount < chunked.chunks.length * 0.75,
    `Expected camera frustum to cull a large portion of terrain chunks (drawn ${drawnCount}/${chunked.chunks.length})`
  );

  const singleMesh = new Mesh(new BoxGeometry(10, 10, 10), mat);
  const wrapped = chunkMesh(singleMesh, { chunkSize: 5 });
  assert.ok(wrapped.chunks.length >= 1);
  wrapped.dispose();
  chunked.dispose();
});

test('Frustum.intersectsBox e isTransformedBoxInFrustum descartan cajas detrás de la cámara', () => {
  const cam = new PerspectiveCamera(50, 16 / 9, 0.5, 100);
  cam.position.set(0, 0, 10);
  cam.lookAt(0, 0, 0);
  cam.updateMatrixWorld();
  cam.updateViewMatrix();
  const vp = new Mat4().multiplyMatrices(cam.projectionMatrix, cam.viewMatrix);
  const frustum = new Frustum().setFromMatrix(vp);

  const boxInFront = { min: { x: -1, y: -1, z: -1 }, max: { x: 1, y: 1, z: 1 } };
  const boxBehind = { min: { x: -1, y: -1, z: 15 }, max: { x: 1, y: 1, z: 20 } };
  const identity = new Mat4().elements;

  assert.equal(isTransformedBoxInFrustum(frustum, boxInFront, identity), true);
  assert.equal(isTransformedBoxInFrustum(frustum, boxBehind, identity), false);
});

test('rendererMirrors omite espejos fuera de cámara y no duplica el pase de sombras', () => {
  const scene = new Scene();
  const light = new DirectionalLight(0xffffff, 1.5);
  light.position.set(10, 20, 10);
  light.castShadow = true;
  scene.add(light);

  const floor = new Mesh(new PlaneGeometry(20, 20), new MirrorMaterial({ resolution: 256, reflectionMode: 'planar' }));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  const cube = new Mesh(new BoxGeometry(2, 2, 2), new StandardMaterial({ color: 0xffffff }));
  cube.position.set(0, 1, 0);
  cube.castShadow = true;
  scene.add(cube);

  const cam = new PerspectiveCamera(50, 16 / 9, 0.5, 100);
  cam.position.set(0, 4, 14);
  cam.lookAt(0, 1, 0);
  cam.updateMatrixWorld();
  cam.updateViewMatrix();

  // On desktop with reflectionShadows: false, shadow map runs only ONCE (main pass), never twice.
  const desktop = createMockRenderer({ isMobile: false, deviceTier: 'high' });
  desktop.renderer.render(scene, cam, { skipAdapt: true, reflectionShadows: false });
  assert.equal(desktop.passes.length, 2, 'Should run 1 reflection pass + 1 main pass');
  assert.equal(desktop.getShadowPasses(), 1, 'Reflection pass must not trigger a second shadow map pass');

  // Reusing a baked static shadow map with planar reflections preserves uShadowLight and lightVP across frames.
  desktop.renderer.render(scene, cam, { skipAdapt: true, reflectionShadows: false, reuseShadowMap: true });
  assert.equal(desktop.passes.length, 4, 'Second frame should also run 1 reflection pass + 1 main pass');
  assert.equal(desktop.getShadowPasses(), 1, 'Static shadow reuse must not trigger another shadow pass');
  assert.equal(desktop.renderer._globals.uShadowLight, 0, 'Main pass must keep directional shadow light bound');
  assert.ok(desktop.renderer._lastShadowInfo?.lightVP, 'Cached shadow lightVP must remain intact after reflection pass');

  // If mirror is behind camera, reflection pass is skipped entirely.
  const camAway = new PerspectiveCamera(50, 16 / 9, 0.5, 100);
  camAway.position.set(0, 4, 50);
  camAway.lookAt(0, 4, 100);
  camAway.updateMatrixWorld();
  camAway.updateViewMatrix();
  const culled = createMockRenderer({ isMobile: false, deviceTier: 'high' });
  culled.renderer.render(scene, camAway, { skipAdapt: true });
  assert.equal(culled.passes.length, 1, 'Off-screen mirror must skip its reflection pass');
});
