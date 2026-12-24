import test from 'node:test';
import assert from 'node:assert/strict';

import { Scene } from '../src/core/Scene.js';
import { Mesh } from '../src/objects/Mesh.js';
import { BoxGeometry } from '../src/geometry/primitives.js';
import { StandardMaterial } from '../src/materials/BuiltinMaterials.js';
import { PhysicsSystem } from '../src/physics/PhysicsSystem.js';
import { bakeFluidSimulation, extractSurfaceNetsMesh } from '../src/physics/FluidBaker.js';
import { buildCinematicPrelude } from '../editor/project/serializer/cinematicPrelude.js';

test('extractSurfaceNetsMesh creates a smooth closed outward-wound 3D sphere mesh', () => {
  const n = 16;
  const field = new Float32Array(n * n * n);
  const foam = new Float32Array(n * n * n);
  const c = (n - 1) * 0.5;
  for (let z = 0; z < n; z++) {
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const d = Math.hypot(x - c, y - c, z - c);
        const val = Math.max(0, 1 - d / 5.2);
        const i = z * n * n + y * n + x;
        field[i] = val;
        foam[i] = val * 0.4;
      }
    }
  }
  const mesh = extractSurfaceNetsMesh(field, foam, n, n, n, 0.35, -4, -4, -4, 0.5);
  assert.ok(mesh.vertexCount > 40, `expected >40 vertices, got ${mesh.vertexCount}`);
  assert.ok(mesh.triangleCount > 60, `expected >60 triangles, got ${mesh.triangleCount}`);
  assert.equal(mesh.positions.length, mesh.vertexCount * 3);
  assert.equal(mesh.normals.length, mesh.vertexCount * 3);
  assert.equal(mesh.colors.length, mesh.vertexCount * 3);

  // Verify outward normals point away from sphere center (0,0,0)
  const cx = (-4 + c * 0.5);
  let outwardCount = 0;
  for (let i = 0; i < mesh.vertexCount; i++) {
    const o = i * 3;
    const dot =
      (mesh.positions[o] - cx) * mesh.normals[o] +
      (mesh.positions[o + 1] - cx) * mesh.normals[o + 1] +
      (mesh.positions[o + 2] - cx) * mesh.normals[o + 2];
    if (dot > 0) outwardCount++;
  }
  assert.ok(outwardCount / mesh.vertexCount > 0.95, 'normals must point outward on closed sphere');
});

test('bakeFluidSimulation generates volumetric 3D frames and PhysicsSystem plays/rewinds/clears cleanly', async () => {
  const scene = new Scene();
  const emitter = new Mesh(new BoxGeometry(1.4, 0.4, 1.4), new StandardMaterial({ color: '#4fa8ff' }));
  emitter.position.set(0, 3.2, 0);
  emitter.userData.physics = [
    { type: 'fluid', enabled: true, role: 'flow', flowSpeed: 3.5, viscosity: 0.05, foam: 0.6 },
  ];
  const domain = new Mesh(new BoxGeometry(5, 6, 5), new StandardMaterial({ color: '#ffffff' }));
  domain.position.set(0, 2.5, 0);
  domain.userData.physics = [
    { type: 'fluid', enabled: true, role: 'domain', viscosity: 0.05, flowSpeed: 3, foam: 0.5 },
  ];
  scene.add(emitter, domain);

  const bakeData = await bakeFluidSimulation(scene, {
    preset: 'draft',
    frameCount: 10,
    prewarmFrames: 8,
    fps: 20,
  });

  assert.equal(bakeData.frameCount, 10);
  assert.ok(bakeData.avgTriangles > 50, `baked liquid should have real 3D mesh triangles (got ${bakeData.avgTriangles})`);

  const sys = new PhysicsSystem();
  const entry = sys.setBakedFluid(bakeData, scene);
  assert.ok(entry && entry.mesh.isMesh);
  assert.equal(emitter.visible, false, 'flat source emitter mesh should hide while baked 3D mesh is active');

  sys.start(scene);
  assert.equal(sys.hasActiveSimulation(scene), true);
  const geo0 = entry.mesh.geometry;
  for (let i = 0; i < 15; i++) sys.step(scene, 1 / 60);
  assert.notEqual(entry.mesh.geometry, geo0, 'playback should swap to subsequent baked frame geometries');

  // Reset rewinds to frame 0 without deleting the baked cache
  sys.reset(scene);
  assert.ok(sys.getBakedFluidSummary(), 'reset should preserve baked fluid cache');
  assert.equal(entry.mesh.geometry, geo0, 'reset should rewind baked fluid to frame 0');

  // Clear disposes baked mesh and restores source mesh visibility
  sys.clearAllBakedFluids(scene);
  assert.equal(sys.getBakedFluidSummary(), null);
  assert.equal(emitter.visible, true, 'clear should restore source mesh visibility');
});

test('waterfall prelude bakes cleanly into real 3D liquid geometry', async () => {
  const scene = new Scene();
  const prelude = buildCinematicPrelude({ sampleCoreHeight: () => 0, pbr: null });
  scene.add(prelude);

  const t0 = performance.now();
  const bakeData = await bakeFluidSimulation(scene, {
    preset: 'draft',
    frameCount: 8,
    prewarmFrames: 12,
    fps: 20,
  });
  const ms = Math.round(performance.now() - t0);

  assert.equal(bakeData.frameCount, 8);
  assert.ok(bakeData.avgTriangles > 20, `waterfall bake should produce 3D mesh (got ${bakeData.avgTriangles} tris in ${ms}ms)`);
  console.log(`# waterfall draft bake: ${bakeData.frameCount} frames, ~${bakeData.avgTriangles} tris/frame, ${ms}ms`);
});
