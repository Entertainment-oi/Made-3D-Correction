import test from 'node:test';
import assert from 'node:assert/strict';
import {
  Scene,
  Mesh,
  Object3D,
  BoxGeometry,
  Geometry,
  PerspectiveCamera,
  StandardMaterial,
  Mat4,
  Renderer,
  splitGeometryIntoChunks,
  autoChunkScene,
  SoftwareOcclusionCuller,
  computeConservativeShrunkBox,
  computeTerrainSubsurfaceOccluder,
} from '../made3d.module.js';
import { cmpOpaqueFrontToBack } from '../src/render/rendererHelpers.js';

function createMockRenderer(opts = {}) {
  const drawn = [];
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
    renderShadowMap: () => ({ texture: {}, matrix: new Mat4(), size: 1024 }),
    reuseShadowMap: (_l, mat) => ({ texture: {}, matrix: mat || new Mat4(), size: 1024 }),
    beginMainPass: () => { drawn.length = 0; },
    drawSky: () => {},
    drawItem: (item) => { drawn.push(item.mesh); },
    endMainPass: () => {},
    dispose: () => {},
  };
  return { renderer: r, drawn };
}

function makeSubdividedCube(seg = 24, size = 10) {
  const geo = new Geometry();
  const pos = [];
  const norm = [];
  const idx = [];
  const half = size * 0.5;
  const faces = [
    { n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0], o: [0, 0, half] },
    { n: [0, 0, -1], u: [-1, 0, 0], v: [0, 1, 0], o: [0, 0, -half] },
    { n: [1, 0, 0], u: [0, 0, -1], v: [0, 1, 0], o: [half, 0, 0] },
    { n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0], o: [-half, 0, 0] },
    { n: [0, 1, 0], u: [1, 0, 0], v: [0, 0, -1], o: [0, half, 0] },
    { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1], o: [0, -half, 0] },
  ];
  let base = 0;
  for (const f of faces) {
    for (let j = 0; j <= seg; j++) {
      const vt = (j / seg - 0.5) * size;
      for (let i = 0; i <= seg; i++) {
        const ut = (i / seg - 0.5) * size;
        pos.push(
          f.o[0] + f.u[0] * ut + f.v[0] * vt,
          f.o[1] + f.u[1] * ut + f.v[1] * vt,
          f.o[2] + f.u[2] * ut + f.v[2] * vt
        );
        norm.push(f.n[0], f.n[1], f.n[2]);
      }
    }
    const row = seg + 1;
    for (let j = 0; j < seg; j++) {
      for (let i = 0; i < seg; i++) {
        const a = base + j * row + i;
        const b = a + 1;
        const c = a + row;
        const d = c + 1;
        idx.push(a, b, d, a, d, c);
      }
    }
    base += row * row;
  }
  geo.setAttribute('position', new Float32Array(pos), 3);
  geo.setAttribute('normal', new Float32Array(norm), 3);
  geo.setIndex(new Uint32Array(idx));
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

function translationMat(x, y, z) {
  const m = new Mat4();
  m.elements[12] = x;
  m.elements[13] = y;
  m.elements[14] = z;
  return m;
}

test('splitGeometryIntoChunks soporta partición 3D (axis: "xyz") preservando todos los triángulos', () => {
  const geo = makeSubdividedCube(8, 12);
  const beforeTris = geo.triangleCount;
  const res = splitGeometryIntoChunks(geo, {
    axis: 'xyz',
    cellsX: 2,
    cellsY: 2,
    cellsZ: 2,
    namePrefix: 'Edificio',
  });
  assert.ok(res.chunkCount >= 2 && res.chunkCount <= 8, `Expected 2..8 chunks, got ${res.chunkCount}`);
  assert.equal(res.totalTriangles, beforeTris);
  assert.equal(res.grid.axis, 'xyz');
  assert.equal(res.grid.cellsY, 2);

  let sum = 0;
  for (const c of res.chunks) {
    sum += c.triangleCount;
    assert.ok(typeof c.cellY === 'number');
    assert.equal(c.key.split(':').length, 3);
    assert.ok(c.geometry.index.array instanceof Uint16Array);
  }
  assert.equal(sum, beforeTris);
});

test('autoChunkScene divide mallas estáticas grandes internamente sin romper la malla unificada en la escena', () => {
  const root = new Object3D();
  const mat = new StandardMaterial({ color: 0xffffff });
  const bigGeo = makeSubdividedCube(40, 20); // 40*40*2*6 = 19,200 tris
  const smallGeo = new BoxGeometry(2, 2, 2);

  const bigMesh = new Mesh(bigGeo, mat);
  bigMesh.name = 'Ciudad';
  bigMesh.position.set(5, 2, -3);
  const smallMesh = new Mesh(smallGeo, mat);
  smallMesh.name = 'Caja';
  root.add(bigMesh, smallMesh);

  const stats = autoChunkScene(root, {
    minTriangles: 10_000,
    maxChunksPerMesh: 16,
    minTrianglesPerChunk: 2000,
  });

  assert.equal(stats.chunkedMeshes, 1);
  assert.ok(stats.totalChunks >= 2);
  assert.equal(stats.internalOnly, true);
  assert.equal(stats.disposedGeometries, 0, 'Original unified geometry must remain intact');

  // Hierarchy stays completely untouched — single unified Mesh!
  assert.equal(root.children[0], bigMesh);
  assert.equal(root.children[1], smallMesh);
  assert.equal(bigMesh.children.length, 0);
  assert.equal(bigMesh.geometry, bigGeo);
  assert.ok(bigMesh._internalChunks);
  assert.ok(!Object.keys(bigMesh).includes('_internalChunks'), '_internalChunks must be non-enumerable');
  assert.ok(!Object.keys(bigMesh.userData || {}).includes('_internalChunks'));

  // All internal chunk proxies share parent matrixWorld, material, and uuid
  for (const proxy of bigMesh._internalChunks.chunks) {
    assert.equal(proxy.matrixWorld, bigMesh.matrixWorld);
    assert.equal(proxy.material, mat);
    assert.equal(proxy.uuid, bigMesh.uuid);
    assert.equal(proxy.frustumCulled, true);
    assert.equal(proxy.pickable, false);
  }

  // Renderer expands & frustum-culls internal chunks, and falls back when geometry mutates
  const scene = new Scene();
  scene.add(bigMesh);
  bigMesh.updateMatrixWorld();

  const cam = new PerspectiveCamera(50, 16 / 9, 0.5, 100);
  cam.position.set(5, 2, 32);
  cam.lookAt(5, 2, -3);
  cam.updateMatrixWorld();
  cam.updateViewMatrix();

  const { renderer, drawn } = createMockRenderer({ isMobile: true, deviceTier: 'low' });
  renderer.render(scene, cam, { skipAdapt: true });
  assert.ok(drawn.length >= 2, `Expected Renderer to draw internal chunks, got ${drawn.length}`);
  assert.ok(drawn.every((m) => m.userData?.isInternalChunk));

  // Mutating the geometry bumps version -> Renderer cleanly falls back to the live unified geometry
  bigGeo.attributes.position.needsUpdate = true;
  renderer.render(scene, cam, { skipAdapt: true });
  assert.equal(drawn.length, 1);
  assert.equal(drawn[0], bigMesh);
});

test('autoChunkScene conserva el modo legacy con grupo hijo cuando internal: false', () => {
  const root = new Object3D();
  const mat = new StandardMaterial({ color: 0xffffff });
  const bigGeo = makeSubdividedCube(40, 20);
  const bigMesh = new Mesh(bigGeo, mat);
  bigMesh.name = 'Ciudad';
  bigMesh.position.set(5, 2, -3);
  root.add(bigMesh);

  const stats = autoChunkScene(root, {
    minTriangles: 10_000,
    maxChunksPerMesh: 16,
    minTrianglesPerChunk: 2000,
    internal: false,
  });

  assert.equal(stats.chunkedMeshes, 1);
  assert.equal(stats.internalOnly, false);
  assert.equal(stats.disposedGeometries, 1);
  const group = root.children[0];
  assert.equal(group.userData.isSpatialChunkGroup, true);
  assert.equal(group.position.x, 5);
});

test('SoftwareOcclusionCuller descarta objetos tapados detrás de un muro y conserva objetos visibles', () => {
  const cam = new PerspectiveCamera(50, 16 / 9, 0.5, 100);
  cam.position.set(0, 0, 10);
  cam.lookAt(0, 0, 0);
  cam.updateMatrixWorld();
  cam.updateViewMatrix();
  const vp = new Mat4().multiplyMatrices(cam.projectionMatrix, cam.viewMatrix);

  const culler = new SoftwareOcclusionCuller(48, 27, 4);
  culler.reset(vp.elements);

  const wallGeo = new BoxGeometry(10, 10, 2);
  const wallBox = computeConservativeShrunkBox(wallGeo.getBoundingBox(), 0.9);
  const wallWorld = translationMat(0, 0, 2); // z=1..3, clearly in front of camera
  assert.equal(culler.rasterizeBoxOccluder(wallBox, wallWorld.elements), true);

  const hiddenGeo = new BoxGeometry(2, 2, 2);
  const hiddenWorld = translationMat(0, 0, -10); // directly behind wall
  assert.equal(culler.isBoxOccluded(hiddenGeo.getBoundingBox(), hiddenWorld.elements), true);

  const sideWorld = translationMat(16, 0, -10); // genuinely outside wall silhouette
  assert.equal(culler.isBoxOccluded(hiddenGeo.getBoundingBox(), sideWorld.elements), false);

  const frontWorld = translationMat(0, 0, 6); // in front of wall
  assert.equal(culler.isBoxOccluded(hiddenGeo.getBoundingBox(), frontWorld.elements), false);
});

test('Renderer integra SoftwareOcclusionCuller y reporta info.occluded sin descartar objetos al frente', () => {
  const scene = new Scene();
  const mat = new StandardMaterial({ color: 0xffffff });

  const wall = new Mesh(new BoxGeometry(10, 10, 2), mat);
  wall.name = 'Muro';
  wall.position.set(0, 0, 2);
  wall.userData = { isOccluder: true };

  const behind = new Mesh(new BoxGeometry(2, 2, 2), mat);
  behind.name = 'Detrás';
  behind.position.set(0, 0, -12);

  const visibleSide = new Mesh(new BoxGeometry(2, 2, 2), mat);
  visibleSide.name = 'Lado';
  visibleSide.position.set(16, 0, -10);

  const inFront = new Mesh(new BoxGeometry(1.5, 1.5, 1.5), mat);
  inFront.name = 'Frente';
  inFront.position.set(0, 0, 6);

  scene.add(wall, behind, visibleSide, inFront);

  const cam = new PerspectiveCamera(50, 16 / 9, 0.5, 100);
  cam.position.set(0, 0, 12);
  cam.lookAt(0, 0, 0);
  cam.updateMatrixWorld();
  cam.updateViewMatrix();

  const { renderer, drawn } = createMockRenderer({ isMobile: true, deviceTier: 'low' });
  renderer.render(scene, cam, { skipAdapt: true });

  const names = drawn.map((m) => m.name);
  assert.ok(names.includes('Muro'));
  assert.ok(names.includes('Frente'));
  assert.ok(names.includes('Lado'));
  assert.ok(!names.includes('Detrás'), `Expected 'Detrás' to be occluded, got drawn: ${names.join(', ')}`);
  assert.equal(renderer.info.occluded, 1);
});

test('cmpOpaqueFrontToBack ordena anillos cercanos antes que lejanos para Early-Z en móvil', () => {
  const matA = { id: 1 };
  const matB = { id: 2 };
  const items = [
    { order: 0, material: matA, depth: 50 },
    { order: 0, material: matB, depth: 5 },
    { order: 0, material: matA, depth: 8 },
  ];
  items.sort(cmpOpaqueFrontToBack);
  assert.deepEqual(items.map((x) => x.depth), [8, 5, 50]);
});

test('computeTerrainSubsurfaceOccluder genera caja conservadora bajo la superficie', () => {
  const geo = new Geometry();
  const seg = 6;
  const pos = [];
  for (let z = 0; z <= seg; z++) {
    for (let x = 0; x <= seg; x++) {
      pos.push((x - seg / 2) * 10, 2 + Math.sin(x) * 3, (z - seg / 2) * 10);
    }
  }
  geo.setAttribute('position', new Float32Array(pos), 3);
  geo.computeBoundingBox();

  const occ = computeTerrainSubsurfaceOccluder(geo, 0.1);
  assert.ok(occ);
  assert.ok(occ.max.y < -0.5, `Subsurface top (${occ.max.y}) must stay strictly below surface min Y`);
  assert.ok(occ.min.y < occ.max.y);
});
