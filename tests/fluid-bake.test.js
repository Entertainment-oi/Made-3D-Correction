import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';

import { Scene } from '../src/core/Scene.js';
import { Mesh } from '../src/objects/Mesh.js';
import { BoxGeometry } from '../src/geometry/primitives.js';
import { StandardMaterial } from '../src/materials/BuiltinMaterials.js';
import { PhysicsSystem } from '../src/physics/PhysicsSystem.js';
import {
  bakeFluidSimulation,
  extractSurfaceNetsMesh,
  encodeBakedFluidBinary,
  decodeBakedFluidBinary,
} from '../src/physics/FluidBaker.js';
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

test('waterfall prelude has zero flat water planes and bakes pre-seeded end-to-end 3D liquid on frame 0', async () => {
  const scene = new Scene();
  const prelude = buildCinematicPrelude({ sampleCoreHeight: () => 0, pbr: null });
  scene.add(prelude);

  // Confirm no flat waterfall/foam planes remain
  for (const removed of ['Cascada', 'Velo Cascada', 'Espuma Cascada', 'Espuma Cresta', 'Corriente Superior', 'Neblina Cascada', 'Neblina Cascada Alta']) {
    assert.equal(prelude.getObjectByName(removed), null, `${removed} flat plane must be removed`);
  }

  const inflow = prelude.getObjectByName('Nacimiento Río (Inflow)');
  assert.ok(inflow, 'single inflow source must exist');
  assert.ok(inflow.position.z <= 235, `inflow should sit at upstream river head (got z=${inflow.position.z})`);

  const t0 = performance.now();
  const streamed = [];
  const bakeData = await bakeFluidSimulation(scene, {
    preset: 'draft',
    frameCount: 8,
    preseed: true,
    prewarmFrames: 8,
    fps: 12,
    floorEnabled: false,
    onFrame: (info) => streamed.push(info.frame),
  });
  const ms = Math.round(performance.now() - t0);

  assert.equal(bakeData.frameCount, 8);
  assert.deepEqual(streamed, [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.ok(bakeData.avgTriangles > 100, `waterfall bake should produce sleek 3D mesh (got ${bakeData.avgTriangles} tris in ${ms}ms)`);

  // Frame 0 MUST already span from upstream birth point (z < 248) down to plunge pool (y < -18, z > 308)
  const fr0 = bakeData.frames[0];
  let minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < fr0.vertexCount; i++) {
    const y = fr0.positions[i * 3 + 1];
    const z = fr0.positions[i * 3 + 2];
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  assert.ok(minZ < 248, `frame 0 should start near upstream birth point (minZ=${minZ.toFixed(1)})`);
  assert.ok(maxZ > 308, `frame 0 should reach plunge pool (maxZ=${maxZ.toFixed(1)})`);
  assert.ok(minY < -18, `frame 0 should drop all the way to river basin (minY=${minY.toFixed(1)})`);
  assert.ok(maxY > -0.5, `frame 0 should sit at upper river surface (maxY=${maxY.toFixed(1)})`);

  // Verify PhysicsSystem suppresses live billboard droplet pools for baked covered flows & appends frames smoothly
  const sys = new PhysicsSystem();
  sys.floorEnabled = false;
  const entry = sys.setBakedFluid({
    owner: bakeData.owner,
    sourceMeshes: bakeData.sourceMeshes,
    coveredFlows: bakeData.coveredFlows,
    fps: bakeData.fps,
    resolution: bakeData.resolution,
    frames: [bakeData.frames[0]],
  }, scene);
  assert.equal(entry.frameCount, 1);
  sys.appendBakedFluidFrame(bakeData.frames[1]);
  assert.equal(entry.frameCount, 2);
  sys.start(scene);
  for (let i = 0; i < 12; i++) sys.step(scene, 1 / 60);
  assert.equal(sys._fluidStates.size, 0, 'baked covered flow must not allocate live flat droplet quads');

  console.log(`# waterfall draft bake: ${bakeData.frameCount}f, ~${bakeData.avgTriangles} tris/f, ${ms}ms, Y=[${minY.toFixed(1)}..${maxY.toFixed(1)}], Z=[${minZ.toFixed(1)}..${maxZ.toFixed(1)}]`);
});

test('M3DF v2 binary codec round-trips frames and pre-baked 62s waterfall cache has zero gaps', async () => {
  const scene = new Scene();
  const prelude = buildCinematicPrelude({ sampleCoreHeight: () => 0, pbr: null });
  scene.add(prelude);

  // Round-trip test on a short bake
  const shortBake = await bakeFluidSimulation(scene, {
    preset: 'draft',
    frameCount: 4,
    preseed: true,
    prewarmFrames: 4,
    fps: 8,
    floorEnabled: false,
  });
  const encoded = encodeBakedFluidBinary(shortBake);
  const decoded = decodeBakedFluidBinary(encoded);
  assert.equal(decoded.frameCount, shortBake.frameCount);
  assert.equal(decoded.fps, shortBake.fps);
  assert.equal(decoded.resolution, shortBake.resolution);
  for (let i = 0; i < shortBake.frameCount; i++) {
    assert.equal(decoded.frames[i].vertexCount, shortBake.frames[i].vertexCount);
    assert.equal(decoded.frames[i].triangleCount, shortBake.frames[i].triangleCount);
    assert.deepEqual(Array.from(decoded.frames[i].indices), Array.from(shortBake.frames[i].indices));
    // Verify positions match within uint16 quantization precision (< 0.01m)
    const oPos = shortBake.frames[i].positions;
    const dPos = decoded.frames[i].positions;
    for (let k = 0; k < oPos.length; k += 17) {
      assert.ok(Math.abs(oPos[k] - dPos[k]) < 0.01, `position drift too large at idx ${k}`);
    }
  }

  // Verify the bundled full-duration pre-baked waterfall cache (covers full 63.5s finale!)
  const assetPath = new URL('../public/assets/waterfall_bake.m3dfluid.gz', import.meta.url);
  assert.ok(fs.existsSync(assetPath), 'public/assets/waterfall_bake.m3dfluid.gz must exist');
  const gzBytes = fs.readFileSync(assetPath);
  assert.ok(gzBytes.byteLength > 200_000 && gzBytes.byteLength < 4 * 1024 * 1024, `expected Nokia-friendly cache (<4MB), got ${gzBytes.byteLength} bytes`);

  const rawBytes = zlib.gunzipSync(gzBytes);
  const prebaked = decodeBakedFluidBinary(rawBytes);
  assert.ok(prebaked.duration >= 63.5, `pre-baked cache must cover full >=63.5s cinematic through Made3dStudio BETA 0.2.6 (got ${prebaked.duration.toFixed(1)}s)`);

  // Sample start, quarter, middle, three-quarter, and final frames for unbroken flow & vivid plunge-pool foam
  const sampleIndices = [
    0,
    Math.floor(prebaked.frameCount * 0.25),
    Math.floor(prebaked.frameCount * 0.5),
    Math.floor(prebaked.frameCount * 0.75),
    prebaked.frameCount - 1,
  ];
  let upperRSum = 0, upperCnt = 0, poolRSum = 0, poolCnt = 0;
  for (const fi of sampleIndices) {
    const fr = prebaked.frames[fi];
    const bins = new Uint16Array(6); // z slices: [240..255..270..285..300..315..330]
    let minY = Infinity, maxZ = -Infinity, minZ = Infinity;
    for (let i = 0; i < fr.vertexCount; i++) {
      const y = fr.positions[i * 3 + 1];
      const z = fr.positions[i * 3 + 2];
      const r = fr.colors[i * 3];
      if (y < minY) minY = y;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
      if (z < 285) { upperRSum += r; upperCnt++; }
      if (y < -18 && z > 304) { poolRSum += r; poolCnt++; }
      const b = Math.floor((z - 240) / 15);
      if (b >= 0 && b < 6) bins[b]++;
    }
    assert.ok(minZ < 245, `frame ${fi} must start near upstream river head (minZ=${minZ.toFixed(1)})`);
    assert.ok(maxZ > 315, `frame ${fi} must reach plunge pool (maxZ=${maxZ.toFixed(1)})`);
    assert.ok(minY < -18, `frame ${fi} must drop to river basin (minY=${minY.toFixed(1)})`);
    for (let b = 0; b < 6; b++) {
      assert.ok(bins[b] > 0, `frame ${fi} has empty gap in Z slice ${240 + b * 15}..${255 + b * 15}`);
    }
  }
  const upperAvgR = upperRSum / Math.max(1, upperCnt);
  const poolAvgR = poolRSum / Math.max(1, poolCnt);
  assert.ok(upperAvgR < 0.22, `upper river should stay deep moonlit sapphire (avgR=${upperAvgR.toFixed(3)})`);
  assert.ok(poolAvgR > 0.65, `plunge pool should show vivid white splash foam (avgR=${poolAvgR.toFixed(3)})`);

  // Verify frustum-culled spatial Z-chunks & timeline-locked playback on PhysicsSystem
  const sys = new PhysicsSystem();
  const entry = sys.setBakedFluid(prebaked, scene);
  assert.equal(entry.chunkMeshes.length, 4, 'long waterfall should split into 4 AABB frustum-culled chunks');
  for (const cm of entry.chunkMeshes) {
    assert.equal(cm.frustumCulled, true, 'each fluid chunk must enable frustum culling');
    assert.equal(cm.userData.useAabbCulling, true, 'each fluid chunk must enable tight AABB culling');
    assert.equal(cm.castShadow, false, 'translucent baked water must skip redundant shadow pass');
  }
  const geoStart = entry.mesh.geometry;
  sys.setBakedFluidTime(63.4);
  assert.notEqual(entry.mesh.geometry, geoStart, 'setBakedFluidTime should swap straight to finale frame');
  sys.clearAllBakedFluids(scene);

  console.log(`# pre-baked waterfall cache: ${prebaked.frameCount}f, ${prebaked.duration.toFixed(1)}s, ${(gzBytes.byteLength / 1048576).toFixed(2)}MB gz, ~${prebaked.avgTriangles} tris/f, foam=${upperAvgR.toFixed(2)}->${poolAvgR.toFixed(2)}`);
});
