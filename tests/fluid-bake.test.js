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
  assert.ok(inflow.position.z >= 285 && inflow.position.z <= 289, `inflow should sit flush at waterfall crest (got z=${inflow.position.z})`);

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
  assert.ok(bakeData.avgTriangles > 100, `waterfall bake should produce smooth 3D mesh (got ${bakeData.avgTriangles} tris in ${ms}ms)`);

  // Frame 0 MUST emerge flush at the crest (z < 290), follow a natural gravity arc (maxZ < 316, no firehose), and reach plunge pool (y < -18)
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
  assert.ok(minZ < 290, `frame 0 should emerge seamlessly at crest (minZ=${minZ.toFixed(1)})`);
  assert.ok(maxZ > 301 && maxZ < 316, `frame 0 should arc naturally down the steep cliff without firehose overshoot (maxZ=${maxZ.toFixed(1)})`);
  assert.ok(minY < -18, `frame 0 should drop all the way to river basin (minY=${minY.toFixed(1)})`);
  assert.ok(maxY > -0.5, `frame 0 should meet Lago Alpino crest (maxY=${maxY.toFixed(1)})`);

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

test('M3DF v2 binary codec round-trips frames and pre-baked 64s waterfall cache has zero gaps', async () => {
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
  assert.ok(gzBytes.byteLength > 200_000 && gzBytes.byteLength < 6 * 1024 * 1024, `expected compact cache (<6MB), got ${gzBytes.byteLength} bytes`);

  const rawBytes = zlib.gunzipSync(gzBytes);
  const prebaked = decodeBakedFluidBinary(rawBytes);
  assert.ok(prebaked.duration >= 63.5, `pre-baked cache must cover full >=63.5s cinematic through Made3dStudio BETA 0.2.6 (got ${prebaked.duration.toFixed(1)}s)`);

  // Sample start, quarter, middle, three-quarter, and final frames for unbroken vertical drop & vivid plunge-pool foam
  const sampleIndices = [
    0,
    Math.floor(prebaked.frameCount * 0.25),
    Math.floor(prebaked.frameCount * 0.5),
    Math.floor(prebaked.frameCount * 0.75),
    prebaked.frameCount - 1,
  ];
  let crestRSum = 0, crestCnt = 0, poolRSum = 0, poolCnt = 0;
  for (const fi of sampleIndices) {
    const fr = prebaked.frames[fi];
    const yBins = new Uint16Array(6); // [-24..-20, -20..-16, -16..-12, -12..-8, -8..-4, -4..0]
    let minY = Infinity, maxZ = -Infinity, minZ = Infinity;
    for (let i = 0; i < fr.vertexCount; i++) {
      const y = fr.positions[i * 3 + 1];
      const z = fr.positions[i * 3 + 2];
      const r = fr.colors[i * 3];
      if (y < minY) minY = y;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
      if (y >= -4 && y <= 2) { crestRSum += r; crestCnt++; }
      if (y < -18) { poolRSum += r; poolCnt++; }
      const b = Math.floor((y + 24) / 4);
      if (b >= 0 && b < 6) yBins[b]++;
    }
    assert.ok(minZ < 290, `frame ${fi} must start flush at waterfall crest (minZ=${minZ.toFixed(1)})`);
    assert.ok(maxZ > 303 && maxZ < 316, `frame ${fi} must hug steep cliff without firehose overshoot (maxZ=${maxZ.toFixed(1)})`);
    assert.ok(minY < -18, `frame ${fi} must reach river basin (minY=${minY.toFixed(1)})`);
    for (let b = 0; b < 6; b++) {
      assert.ok(yBins[b] > 0, `frame ${fi} has empty vertical gap in Y band ${-24 + b * 4}..${-20 + b * 4}`);
    }
  }
  const crestAvgR = crestRSum / Math.max(1, crestCnt);
  const poolAvgR = poolRSum / Math.max(1, poolCnt);
  assert.ok(crestAvgR < 0.35, `crest should stay deep moonlit sapphire (avgR=${crestAvgR.toFixed(3)})`);
  assert.ok(poolAvgR > 0.65, `plunge pool should show vivid white splash foam (avgR=${poolAvgR.toFixed(3)})`);

  // Verify AABB frustum culling & timeline-locked playback on PhysicsSystem
  const sys = new PhysicsSystem();
  const entry = sys.setBakedFluid(prebaked, scene);
  assert.ok(entry.chunkMeshes.length >= 1);
  for (const cm of entry.chunkMeshes) {
    assert.equal(cm.frustumCulled, true, 'baked fluid must enable frustum culling');
    assert.equal(cm.userData.useAabbCulling, true, 'baked fluid must enable tight AABB culling');
    assert.equal(cm.castShadow, false, 'translucent baked water must skip redundant shadow pass');
  }
  const geoStart = entry.mesh.geometry;
  sys.setBakedFluidTime(63.4);
  assert.notEqual(entry.mesh.geometry, geoStart, 'setBakedFluidTime should swap straight to finale frame');
  sys.clearAllBakedFluids(scene);

  console.log(`# pre-baked waterfall cache: ${prebaked.frameCount}f, ${prebaked.duration.toFixed(1)}s, ${(gzBytes.byteLength / 1048576).toFixed(2)}MB gz, ~${prebaked.avgTriangles} tris/f, foam=${crestAvgR.toFixed(2)}->${poolAvgR.toFixed(2)}`);
});

test('fluid Geometry/Outflow behaviors, domain wireframe preview, pickable bake, and material inheritance work cleanly', async () => {
  // 1) Domain wireframe preview toggles on and restores original material cleanly
  const scene = new Scene();
  const sys = new PhysicsSystem();
  const domainMat = new StandardMaterial({ color: '#ff8800', opacity: 0.9, transparent: false });
  domainMat.wireframe = false;
  const domain = new Mesh(new BoxGeometry(6, 6, 6), domainMat);
  domain.position.set(0, 2, 0);
  domain.userData.physics = [{ type: 'fluid', enabled: true, role: 'domain', domainPreview: true }];
  scene.add(domain);

  assert.equal(sys.syncDomainPreview(domain), true);
  assert.equal(domain.userData.domainHideFill, true, 'domain preview should hide solid fill');
  const helper1 = domain.children.find((c) => c.userData?.isPhysicsDomainHelper);
  assert.ok(helper1, 'domain preview should attach 12-edge DomainBoundsHelper');
  assert.equal(helper1.drawMode, 'lines', 'domain helper should draw crisp lines');
  assert.equal(domainMat.wireframe, false, 'original material wireframe should stay untouched');
  assert.equal(domainMat.transparent, false, 'original material transparency should stay untouched');
  assert.equal(domainMat.opacity, 0.9, 'original material opacity should stay untouched');

  domain.userData.physics[0].domainPreview = false;
  assert.equal(sys.syncDomainPreview(domain), false);
  assert.equal(domain.userData.domainHideFill, undefined, 'disabling preview should restore solid fill');
  assert.equal(domain.children.find((c) => c.userData?.isPhysicsDomainHelper), undefined, 'disabling preview should remove helper');
  assert.equal(domainMat.wireframe, false, 'disabling preview should preserve wireframe');
  assert.equal(domainMat.transparent, false, 'disabling preview should preserve transparent');
  assert.equal(domainMat.opacity, 0.9, 'disabling preview should preserve opacity');

  // 2) Live Geometry one-shot seeding & Outflow draining
  const blob = new Mesh(new BoxGeometry(1.5, 1.5, 1.5), new StandardMaterial({ color: '#22c55e' }));
  blob.position.set(0, 4, 0);
  blob.userData.physics = [{ type: 'fluid', enabled: true, role: 'flow', flowBehavior: 'geometry' }];
  scene.add(blob);

  sys.start(scene);
  sys.step(scene, 1 / 60);
  const fState = sys._fluidStates.get(blob);
  assert.ok(fState && fState.count > 0, 'geometry flow should seed droplets immediately');
  const initialCount = fState.count;
  for (let i = 0; i < 15; i++) sys.step(scene, 1 / 60);
  assert.ok(fState.count <= initialCount, 'geometry flow should not keep spawning new droplets');

  // Add an outflow right where droplets are and verify they get drained
  const drain = new Mesh(new BoxGeometry(10, 10, 10), new StandardMaterial({ color: '#ef4444' }));
  drain.position.set(0, 2, 0);
  drain.userData.physics = [{ type: 'fluid', enabled: true, role: 'flow', flowBehavior: 'outflow' }];
  scene.add(drain);
  sys.step(scene, 1 / 60);
  assert.equal(fState.count, 0, 'outflow should drain all droplets entering its volume');
  sys.reset(scene);

  // 3) Baked Geometry fluid is pickable & inherits custom material color
  scene.remove(drain);
  const bakeData = await bakeFluidSimulation(scene, {
    preset: 'draft',
    frameCount: 4,
    preseed: false,
    prewarmFrames: 0,
    fps: 12,
    inheritMaterial: true,
    materialSource: blob,
    keepSourceVisible: true,
  });
  assert.ok(bakeData.avgTriangles > 20, 'baked geometry fluid should produce real 3D mesh');
  assert.equal(bakeData.materialHint?.color, '#22c55e', 'bake should inherit source material color');

  const entry = sys.setBakedFluid(bakeData, scene);
  assert.equal(entry.mesh.isPickable(), true, 'baked fluid mesh must be selectable in viewport');
  assert.equal(entry.mesh.userData.pickable, true, 'baked fluid userData.pickable must be true');
  assert.equal(blob.visible, true, 'keepSourceVisible should keep original mesh visible');
  assert.equal(entry.material.color.getHexString(), '22c55e', 'baked fluid material should match inherited color');
  sys.clearAllBakedFluids(scene);
});

test('domain confirm/edit locks pickability and re-baking succeeds after source meshes are hidden', async () => {
  const scene = new Scene();
  const sys = new PhysicsSystem();

  // 1) Domain preview respects domainConfirmed for opacity and pickability
  const domainMat = new StandardMaterial({ color: '#38bdf8', opacity: 1, transparent: false });
  domainMat.wireframe = false;
  const domain = new Mesh(new BoxGeometry(6, 6, 6), domainMat);
  domain.position.set(0, 2.5, 0);
  domain.pickable = true;
  domain.userData.physics = [{ type: 'fluid', enabled: true, role: 'domain', domainPreview: true }];
  domain.userData.domainConfirmed = false;
  scene.add(domain);

  assert.equal(sys.syncDomainPreview(domain), true);
  const helper2 = domain.children.find((c) => c.userData?.isPhysicsDomainHelper);
  assert.ok(helper2, 'editing domain preview should attach edge helper');
  assert.equal(helper2.material.opacity, 0.96, 'editing domain edges should be clearly visible');
  assert.equal(domain.userData.domainHideFill, true, 'domain fill should be hidden');
  assert.equal(domain.pickable, true, 'editing domain preview should remain pickable');

  domain.userData.domainConfirmed = true;
  assert.equal(sys.syncDomainPreview(domain), true);
  assert.equal(helper2.material.opacity, 0.45, 'confirmed domain edges should turn subtle');
  assert.equal(domain.pickable, false, 'confirmed domain preview should not block viewport clicks');

  domain.userData.domainConfirmed = false;
  assert.equal(sys.syncDomainPreview(domain), true);
  assert.equal(helper2.material.opacity, 0.96, 're-editing domain should restore edit edge opacity');
  assert.equal(domain.pickable, true, 're-editing domain should restore pickability');

  domain.userData.physics[0].domainPreview = false;
  assert.equal(sys.syncDomainPreview(domain), false);
  assert.equal(domain.userData.domainHideFill, undefined, 'turning off preview should show solid fill again');
  assert.equal(domainMat.opacity, 1, 'original opacity should remain intact');
  assert.equal(domain.pickable, true, 'turning off preview should restore original pickability');

  // 2) Re-baking succeeds even after the first bake hid the source flow mesh
  const blob = new Mesh(new BoxGeometry(1.5, 1.5, 1.5), new StandardMaterial({ color: '#38bdf8' }));
  blob.position.set(0, 3.2, 0);
  blob.userData.physics = [{ type: 'fluid', enabled: true, role: 'flow', flowBehavior: 'geometry' }];
  scene.add(blob);

  const firstBake = await bakeFluidSimulation(scene, {
    preset: 'draft',
    frameCount: 4,
    preseed: false,
    prewarmFrames: 0,
    fps: 12,
    onlyDomain: domain,
  });
  sys.setBakedFluid(firstBake, scene);
  assert.equal(blob.visible, false, 'first bake should hide source mesh by default');
  assert.ok(sys.getBakedHiddenNodes().has(blob), 'getBakedHiddenNodes should track hidden source mesh');

  const secondBake = await bakeFluidSimulation(scene, {
    preset: 'draft',
    frameCount: 4,
    preseed: false,
    prewarmFrames: 0,
    fps: 12,
    onlyDomain: domain,
    includeHiddenNodes: sys.getBakedHiddenNodes(),
  });
  assert.ok(secondBake.avgTriangles > 20, 're-bake should produce valid 3D liquid frames');

  const entry2 = sys.setBakedFluid(secondBake, scene);
  assert.ok(entry2 && entry2.mesh.isMesh);
  assert.equal(blob.visible, false, 'source mesh stays hidden while re-baked fluid is active');

  sys.clearAllBakedFluids(scene);
  assert.equal(blob.visible, true, 'clearing baked fluid should restore source mesh visibility');
});

test('gas/smoke/fire rise with buoyancy, guide effectors steer flow, cacheStart/End and meshEnabled work', async () => {
  const scene = new Scene();
  const sys = new PhysicsSystem();

  // 1) Smoke flow rises upward under buoyancy
  const smoker = new Mesh(new BoxGeometry(1, 0.5, 1), new StandardMaterial({ color: '#aaaaaa' }));
  smoker.position.set(0, 1, 0);
  smoker.userData.physics = [
    { type: 'fluid', enabled: true, role: 'flow', flowType: 'smoke', flowBehavior: 'inflow', flowSpeed: 2.0 },
  ];
  scene.add(smoker);

  // Add a domain with gas type
  const gasDom = new Mesh(new BoxGeometry(8, 10, 8), new StandardMaterial({ color: '#ffffff' }));
  gasDom.position.set(0, 5, 0);
  gasDom.userData.physics = [
    { type: 'fluid', enabled: true, role: 'domain', domainType: 'gas', diffusion: 0.3, buoyancy: 1.0, vorticity: 0.4, timeScale: 1.0 },
  ];
  scene.add(gasDom);

  sys.start(scene);
  for (let i = 0; i < 30; i++) sys.step(scene, 1 / 60);
  const sState = sys._fluidStates.get(smoker);
  assert.ok(sState && sState.count > 0, 'smoke flow should emit puffs');
  let avgY = 0;
  for (let i = 0; i < sState.count; i++) avgY += sState.py[i];
  avgY /= sState.count;
  assert.ok(avgY > smoker.position.y + 0.3, `smoke should rise above emitter (avgY=${avgY.toFixed(2)})`);
  sys.reset(scene);

  // 2) Guide effector steers droplets sideways along its rotated +Y axis (rotated -90° around Z => points +X)
  scene.remove(gasDom);
  smoker.userData.physics[0].flowType = 'liquid';
  const guide = new Mesh(new BoxGeometry(6, 6, 6), new StandardMaterial({ color: '#22c55e' }));
  guide.position.set(0, 1, 0);
  guide.quaternion.set(0, 0, -Math.SQRT1_2, Math.SQRT1_2); // +Y becomes +X
  guide.userData.physics = [
    { type: 'fluid', enabled: true, role: 'effector', effectorType: 'guide', thickness: 0.5, guideStrength: 10 },
  ];
  scene.add(guide);

  sys.start(scene);
  for (let i = 0; i < 30; i++) sys.step(scene, 1 / 60);
  const gState = sys._fluidStates.get(smoker);
  let avgVx = 0;
  for (let i = 0; i < gState.count; i++) avgVx += gState.vx[i];
  avgVx /= Math.max(1, gState.count);
  assert.ok(avgVx > 1.0, `guide effector should steer liquid along +X (avgVx=${avgVx.toFixed(2)})`);
  sys.reset(scene);

  // 3) Bake honors startFrame/endFrame and meshEnabled: false hides solid mesh
  scene.remove(guide);
  const liqDom = new Mesh(new BoxGeometry(6, 6, 6), new StandardMaterial({ color: '#38bdf8' }));
  liqDom.position.set(0, 2, 0);
  liqDom.userData.physics = [
    {
      type: 'fluid',
      enabled: true,
      role: 'domain',
      domainType: 'liquid',
      resolution: 22,
      timeScale: 1.0,
      diffusion: 0.1,
      meshEnabled: false,
      cacheStart: 5,
      cacheEnd: 9,
    },
  ];
  scene.add(liqDom);

  const bakeData = await bakeFluidSimulation(scene, {
    onlyDomain: liqDom,
    startFrame: 5,
    endFrame: 9,
    preseed: false,
    prewarmFrames: 4,
    fps: 12,
  });
  assert.equal(bakeData.frameCount, 5, 'startFrame=5..endFrame=9 should bake exactly 5 frames');
  assert.equal(bakeData.resolution, 22, 'bake should use domain resolution setting');
  assert.equal(bakeData.meshEnabled, false, 'bake should carry meshEnabled=false');

  const entry = sys.setBakedFluid(bakeData, scene);
  assert.equal(entry.mesh.visible, false, 'baked solid mesh should stay hidden when Malla is unchecked');
  sys.clearAllBakedFluids(scene);
});

test('auto water material gives glossy translucent aqua shading with foam vertex colors and honors Domain foam', async () => {
  const buildAndMeasure = async (foamVal) => {
    const scene = new Scene();
    const sys = new PhysicsSystem();
    const flow = new Mesh(new BoxGeometry(1.4, 0.4, 1.4), new StandardMaterial({ color: '#888888', roughness: 0.9, opacity: 1 }));
    flow.position.set(0, 3.0, 0);
    flow.userData.physics = [{ type: 'fluid', enabled: true, role: 'flow', flowType: 'liquid', flowBehavior: 'inflow', flowSpeed: 4 }];
    const dom = new Mesh(new BoxGeometry(6, 5, 6), new StandardMaterial({ color: '#38bdf8' }));
    dom.position.set(0, 2.0, 0);
    dom.userData.physics = [{
      type: 'fluid',
      enabled: true,
      role: 'domain',
      domainType: 'liquid',
      resolution: 20,
      viscosity: 0.02,
      foam: foamVal,
      meshEnabled: true,
      autoWaterMaterial: true,
    }];
    scene.add(flow, dom);

    const bakeData = await bakeFluidSimulation(scene, {
      onlyDomain: dom,
      preset: 'draft',
      frameCount: 6,
      preseed: false,
      prewarmFrames: 18,
      inheritMaterial: false,
      fps: 12,
      floorEnabled: true,
      floorY: 0,
    });
    const entry = sys.setBakedFluid(bakeData, scene);
    const lastFrame = bakeData.frames[bakeData.frames.length - 1];
    let avgR = 0;
    for (let i = 0; i < lastFrame.vertexCount; i++) avgR += lastFrame.colors[i * 3];
    avgR /= Math.max(1, lastFrame.vertexCount);
    return { entry, avgR, lastFrame, sys, scene };
  };

  const low = await buildAndMeasure(0.0);
  const high = await buildAndMeasure(1.0);

  assert.equal(high.entry.material.vertexColors, true, 'auto water material must use baked vertex colors for aqua depth & white foam');
  assert.ok(high.entry.material.roughness <= 0.06, `auto water roughness should be glossy (got ${high.entry.material.roughness})`);
  assert.ok(high.entry.material.transparent && high.entry.material.opacity < 0.85, 'auto water should be translucent');
  assert.ok(high.lastFrame.triangleCount > 20, 'baked water should produce a solid 3D mesh');
  assert.ok(high.avgR > low.avgR, `higher Domain foam (${high.avgR.toFixed(3)}) should brighten water surface foam vs low (${low.avgR.toFixed(3)})`);

  low.sys.clearAllBakedFluids(low.scene);
  high.sys.clearAllBakedFluids(high.scene);
});

test('baked fluid mesh stays strictly manifold with zero inverted triangles across frames', async () => {
  const scene = new Scene();
  const obstacle = new Mesh(new BoxGeometry(1.2, 0.9, 1.8), new StandardMaterial({ color: '#334155' }));
  obstacle.position.set(0.3, 1.0, 0);
  obstacle.userData.physics = [{ type: 'fluid', enabled: true, role: 'effector', effectorType: 'collision', thickness: 0.06 }];
  const spout = new Mesh(new BoxGeometry(0.6, 0.35, 0.6), new StandardMaterial({ color: '#94a3b8' }));
  spout.position.set(-1.3, 2.9, 0);
  spout.userData.physics = [{
    type: 'fluid',
    enabled: true,
    role: 'flow',
    flowType: 'liquid',
    flowBehavior: 'inflow',
    useInitialVelocity: true,
    initVx: 3.2,
    initVy: -0.4,
    initVz: 0,
    flowSpeed: 4.5,
  }];
  const dom = new Mesh(new BoxGeometry(5.2, 4.0, 4.2), new StandardMaterial({ color: '#38bdf8' }));
  dom.position.set(0, 2.0, 0);
  dom.userData.physics = [{
    type: 'fluid',
    enabled: true,
    role: 'domain',
    domainType: 'liquid',
    resolution: 32,
    viscosity: 0.03,
    diffusion: 0.08,
    foam: 0.72,
    meshEnabled: true,
  }];
  scene.add(obstacle, spout, dom);

  const bakeData = await bakeFluidSimulation(scene, {
    onlyDomain: dom,
    includeHiddenNodes: new Set([dom]),
    preset: 'draft',
    resolution: 32,
    frameCount: 40,
    fps: 24,
    prewarmFrames: 24,
    floorEnabled: true,
    floorY: 0,
    persistLiquid: false,
  });

  let badEdges = 0;
  let invertedTris = 0;
  for (let f = 0; f < bakeData.frames.length; f++) {
    const { positions: p, normals: n, indices: idx, triangleCount } = bakeData.frames[f];
    const edgeDirCount = new Map();
    for (let t = 0; t < triangleCount; t++) {
      const a = idx[t * 3];
      const b = idx[t * 3 + 1];
      const c = idx[t * 3 + 2];
      // Topological edge check must count every triangle (even tiny/sliver ones)
      const edges = [[a, b], [b, c], [c, a]];
      for (const [u, v] of edges) {
        const k = u < v ? `${u}_${v}` : `${v}_${u}`;
        edgeDirCount.set(k, (edgeDirCount.get(k) || 0) + (u < v ? 1 : -1));
      }
      const ax = p[a * 3], ay = p[a * 3 + 1], az = p[a * 3 + 2];
      const e1x = p[b * 3] - ax, e1y = p[b * 3 + 1] - ay, e1z = p[b * 3 + 2] - az;
      const e2x = p[c * 3] - ax, e2y = p[c * 3 + 1] - ay, e2z = p[c * 3 + 2] - az;
      const fnx = e1y * e2z - e1z * e2y;
      const fny = e1z * e2x - e1x * e2z;
      const fnz = e1x * e2y - e1y * e2x;
      const fl = Math.hypot(fnx, fny, fnz);
      if (fl < 1e-6) continue;
      const anx = n[a * 3] + n[b * 3] + n[c * 3];
      const any = n[a * 3 + 1] + n[b * 3 + 1] + n[c * 3 + 1];
      const anz = n[a * 3 + 2] + n[b * 3 + 2] + n[c * 3 + 2];
      const al = Math.hypot(anx, any, anz);
      if (al > 1e-6 && (fnx * anx + fny * any + fnz * anz) / (fl * al) < -0.5) {
        invertedTris++;
      }
    }
    for (const val of edgeDirCount.values()) {
      if (val !== 0) badEdges++;
    }
  }

  assert.equal(badEdges, 0, `expected closed manifold Surface Nets mesh with 0 inconsistent edges, got ${badEdges}`);
  assert.equal(invertedTris, 0, `expected 0 inverted back-facing triangles, got ${invertedTris}`);
});

test('Mantaflow baked fluid honors border collisions, useFlow/useEffector, fieldWeights, and APIC/meshSmooth', async () => {
  const buildDropScene = (domOverrides = {}, flowOverrides = {}) => {
    const scene = new Scene();
    const emitter = new Mesh(new BoxGeometry(1.2, 0.4, 1.2), new StandardMaterial({ color: '#38bdf8' }));
    emitter.position.set(0, 2.2, 0);
    emitter.userData.physics = [{
      type: 'fluid',
      enabled: true,
      role: 'flow',
      flowType: 'liquid',
      flowBehavior: 'geometry',
      ...flowOverrides,
    }];
    const dom = new Mesh(new BoxGeometry(4.5, 4.0, 4.5), new StandardMaterial({ color: '#ffffff' }));
    dom.position.set(0, 2.0, 0);
    dom.userData.physics = [{
      type: 'fluid',
      enabled: true,
      role: 'domain',
      domainType: 'liquid',
      resolution: 20,
      substeps: 2,
      viscosity: 0.04,
      meshEnabled: true,
      ...domOverrides,
    }];
    scene.add(emitter, dom);
    return { scene, dom, emitter };
  };

  // 1) Open bottom border lets falling liquid drain out vs closed bottom containing it
  const closed = buildDropScene({ borderBottom: true });
  const closedBake = await bakeFluidSimulation(closed.scene, {
    onlyDomain: closed.dom,
    preset: 'draft',
    resolution: 20,
    frameCount: 4,
    preseed: false,
    prewarmFrames: 36,
    floorEnabled: false,
    fps: 12,
  });
  const open = buildDropScene({ borderBottom: false });
  const openBake = await bakeFluidSimulation(open.scene, {
    onlyDomain: open.dom,
    preset: 'draft',
    resolution: 20,
    frameCount: 4,
    preseed: false,
    prewarmFrames: 36,
    floorEnabled: false,
    fps: 12,
  });
  assert.ok(closedBake.frames[3].triangleCount > 20, 'closed bottom border should retain liquid mesh');
  assert.ok(
    openBake.frames[3].triangleCount < closedBake.frames[3].triangleCount,
    `open bottom border (${openBake.frames[3].triangleCount} tris) should drain liquid vs closed (${closedBake.frames[3].triangleCount} tris)`
  );

  // 2) useFlow: false produces zero emitted liquid
  const noFlow = buildDropScene({}, { useFlow: false });
  await assert.rejects(
    () => bakeFluidSimulation(noFlow.scene, {
      onlyDomain: noFlow.dom,
      preset: 'draft',
      resolution: 20,
      frameCount: 3,
      preseed: false,
      prewarmFrames: 0,
      fps: 12,
    }),
    /fluido/i
  );

  // 3) fieldWeights gravityScale: 0 keeps geometry liquid hovering near spawn height
  const zeroG = buildDropScene({ gravityScale: 0, liquidMethod: 'apic', flipRatio: 0.78, surfaceTension: 0.4, particleRadius: 1.2, meshSmooth: 1, bubblesEnabled: true, foamEnabled: false, sprayEnabled: false });
  const zeroGBake = await bakeFluidSimulation(zeroG.scene, {
    onlyDomain: zeroG.dom,
    preset: 'draft',
    resolution: 20,
    frameCount: 4,
    preseed: false,
    prewarmFrames: 16,
    floorEnabled: false,
    fps: 12,
  });
  const fr = zeroGBake.frames[zeroGBake.frames.length - 1];
  assert.ok(fr.triangleCount > 10, 'APIC zero-G bake should produce a valid mesh');
  let avgY = 0;
  for (let i = 0; i < fr.vertexCount; i++) avgY += fr.positions[i * 3 + 1];
  avgY /= Math.max(1, fr.vertexCount);
  assert.ok(avgY > 1.5, `gravityScale=0 should keep liquid suspended near emitter (avgY=${avgY.toFixed(2)})`);

  // 4) fieldAll: 0 suppresses external wind force field
  const buildWindScene = (fieldAll) => {
    const { scene, dom } = buildDropScene({ fieldAll, gravityScale: 0 });
    const wind = new Mesh(new BoxGeometry(1, 1, 1), new StandardMaterial({ color: '#eeeeee' }));
    wind.position.set(0, 2, 0);
    wind.userData.physics = [{ type: 'force', enabled: true, fieldType: 'wind', strength: 25, falloffPower: 0, maxDistance: 0 }];
    scene.add(wind);
    return { scene, dom };
  };
  const withWind = buildWindScene(1.0);
  const noWind = buildWindScene(0.0);
  const wBake = await bakeFluidSimulation(withWind.scene, { onlyDomain: withWind.dom, preset: 'draft', resolution: 20, frameCount: 3, preseed: false, prewarmFrames: 12, floorEnabled: false, fps: 12 });
  const nBake = await bakeFluidSimulation(noWind.scene, { onlyDomain: noWind.dom, preset: 'draft', resolution: 20, frameCount: 3, preseed: false, prewarmFrames: 12, floorEnabled: false, fps: 12 });
  const avgX = (frame) => {
    if (!frame.vertexCount) return 0;
    let s = 0;
    for (let i = 0; i < frame.vertexCount; i++) s += frame.positions[i * 3];
    return s / frame.vertexCount;
  };
  assert.ok(Math.abs(avgX(nBake.frames[2])) < Math.abs(avgX(wBake.frames[2])) + 0.05, 'fieldAll=0 should resist external wind acceleration');
});

test('real-time fluid solver honors border collisions, useFlow, useEffector, substeps, and dissolveSpeed', () => {
  // 1) useFlow: false emits no droplets
  {
    const scene = new Scene();
    const sys = new PhysicsSystem();
    const flow = new Mesh(new BoxGeometry(1, 0.5, 1), new StandardMaterial({ color: '#38bdf8' }));
    flow.position.set(0, 3, 0);
    flow.userData.physics = [{ type: 'fluid', enabled: true, role: 'flow', useFlow: false, flowType: 'liquid', flowBehavior: 'inflow' }];
    scene.add(flow);
    sys.start(scene);
    for (let i = 0; i < 20; i++) sys.step(scene, 1 / 60);
    const st = sys._fluidStates.get(flow);
    assert.ok(!st || st.count === 0, 'useFlow=false should emit zero droplets in real-time mode');
  }

  // 2) borderBottom: false allows live droplets to exit domain bottom
  {
    const runBorder = (borderBottom) => {
      const scene = new Scene();
      const sys = new PhysicsSystem();
      sys.floorEnabled = false;
      const dom = new Mesh(new BoxGeometry(4, 3, 4), new StandardMaterial({ color: '#ffffff' }));
      dom.position.set(0, 1.5, 0);
      dom.userData.physics = [{
        type: 'fluid',
        enabled: true,
        role: 'domain',
        domainType: 'liquid',
        substeps: 2,
        liquidMethod: 'apic',
        flipRatio: 0.78,
        surfaceTension: 0.25,
        borderBottom,
      }];
      const blob = new Mesh(new BoxGeometry(1, 0.8, 1), new StandardMaterial({ color: '#38bdf8' }));
      blob.position.set(0, 2.2, 0);
      blob.userData.physics = [{ type: 'fluid', enabled: true, role: 'flow', flowType: 'liquid', flowBehavior: 'geometry' }];
      scene.add(dom, blob);
      sys.start(scene);
      for (let i = 0; i < 90; i++) sys.step(scene, 1 / 60);
      return sys._fluidStates.get(blob)?.count ?? 0;
    };
    const kept = runBorder(true);
    const drained = runBorder(false);
    assert.ok(kept > 0, 'closed bottom border should retain live droplets');
    assert.ok(drained < kept, `open bottom border (${drained}) should drain live droplets vs closed (${kept})`);
  }

  // 3) useEffector: false disables guide steering
  {
    const runGuide = (useEffector) => {
      const scene = new Scene();
      const sys = new PhysicsSystem();
      const flow = new Mesh(new BoxGeometry(1, 0.5, 1), new StandardMaterial({ color: '#38bdf8' }));
      flow.position.set(0, 1.5, 0);
      flow.userData.physics = [{ type: 'fluid', enabled: true, role: 'flow', flowType: 'liquid', flowBehavior: 'inflow', flowSpeed: 2 }];
      const guide = new Mesh(new BoxGeometry(6, 6, 6), new StandardMaterial({ color: '#22c55e' }));
      guide.position.set(0, 1.5, 0);
      guide.quaternion.set(0, 0, -Math.SQRT1_2, Math.SQRT1_2); // +Y -> +X
      guide.userData.physics = [{ type: 'fluid', enabled: true, role: 'effector', useEffector, effectorType: 'guide', thickness: 0.5, guideStrength: 10, guideVelocity: 1.5 }];
      scene.add(flow, guide);
      sys.start(scene);
      for (let i = 0; i < 25; i++) sys.step(scene, 1 / 60);
      const st = sys._fluidStates.get(flow);
      let avgVx = 0;
      for (let i = 0; i < st.count; i++) avgVx += st.vx[i];
      return avgVx / Math.max(1, st.count);
    };
    const activeVx = runGuide(true);
    const disabledVx = runGuide(false);
    assert.ok(activeVx > 1.0, `active guide should steer liquid along +X (got ${activeVx.toFixed(2)})`);
    assert.ok(Math.abs(disabledVx) < 0.35, `useEffector=false should disable guide steering (got ${disabledVx.toFixed(2)})`);
  }

  // 4) Higher dissolveSpeed shortens live gas lifetime
  {
    const runGas = (dissolveSpeed) => {
      const scene = new Scene();
      const sys = new PhysicsSystem();
      const dom = new Mesh(new BoxGeometry(6, 10, 6), new StandardMaterial({ color: '#ffffff' }));
      dom.position.set(0, 5, 0);
      dom.userData.physics = [{
        type: 'fluid',
        enabled: true,
        role: 'domain',
        domainType: 'gas',
        dissolveEnabled: true,
        dissolveSpeed,
        flameRate: 1.2,
        flameHeight: 1.0,
      }];
      const smoker = new Mesh(new BoxGeometry(1, 0.5, 1), new StandardMaterial({ color: '#aaaaaa' }));
      smoker.position.set(0, 1, 0);
      smoker.userData.physics = [{ type: 'fluid', enabled: true, role: 'flow', flowType: 'fire_smoke', flowBehavior: 'inflow', flowSpeed: 2.0, fuel: 1.0 }];
      scene.add(dom, smoker);
      sys.start(scene);
      for (let i = 0; i < 90; i++) sys.step(scene, 1 / 60);
      return sys._fluidStates.get(smoker)?.count ?? 0;
    };
    const slowCount = runGas(0.5);
    const fastCount = runGas(3.0);
    assert.ok(slowCount > fastCount, `faster dissolveSpeed (${fastCount} puffs) should leave fewer gas puffs than slow (${slowCount})`);
  }

  // 5) Domain useGuides: false ignores guide effectors and gas noiseEnabled runs cleanly
  {
    const scene = new Scene();
    const sys = new PhysicsSystem();
    const dom = new Mesh(new BoxGeometry(6, 10, 6), new StandardMaterial({ color: '#ffffff' }));
    dom.position.set(0, 5, 0);
    dom.userData.physics = [{
      type: 'fluid',
      enabled: true,
      role: 'domain',
      domainType: 'gas',
      useGuides: false,
      guideWeight: 1.0,
      noiseEnabled: true,
      noiseStrength: 1.5,
      noiseScale: 2.5,
      adaptiveDomain: true,
      adaptiveMargin: 4,
    }];
    const flow = new Mesh(new BoxGeometry(1, 0.5, 1), new StandardMaterial({ color: '#aaaaaa' }));
    flow.position.set(0, 1.5, 0);
    flow.userData.physics = [{ type: 'fluid', enabled: true, role: 'flow', flowType: 'smoke', flowBehavior: 'inflow', flowSpeed: 2.0 }];
    const guide = new Mesh(new BoxGeometry(6, 6, 6), new StandardMaterial({ color: '#22c55e' }));
    guide.position.set(0, 1.5, 0);
    guide.quaternion.set(0, 0, -Math.SQRT1_2, Math.SQRT1_2); // +Y -> +X
    guide.userData.physics = [{ type: 'fluid', enabled: true, role: 'effector', useEffector: true, effectorType: 'guide', thickness: 0.5, guideStrength: 12, guideVelocity: 1.5 }];
    scene.add(dom, flow, guide);
    sys.start(scene);
    for (let i = 0; i < 25; i++) sys.step(scene, 1 / 60);
    const st = sys._fluidStates.get(flow);
    assert.ok(st && st.count > 0, 'gas with noiseEnabled should emit puffs');
    let avgVx = 0;
    for (let i = 0; i < st.count; i++) avgVx += st.vx[i];
    avgVx /= Math.max(1, st.count);
    assert.ok(Math.abs(avgVx) < 0.8, `domain useGuides=false should ignore guide steering (avgVx=${avgVx.toFixed(2)})`);
  }
});

test('made_fluid.wasm accelerates bakeFluidSimulation and matches JS fallback manifold geometry', async () => {
  const build = () => {
    const scene = new Scene();
    const spout = new Mesh(new BoxGeometry(0.8, 0.35, 0.8), new StandardMaterial({ color: '#38bdf8' }));
    spout.position.set(-1.1, 2.8, 0);
    spout.userData.physics = [{
      type: 'fluid',
      enabled: true,
      role: 'flow',
      flowType: 'liquid',
      flowBehavior: 'inflow',
      useInitialVelocity: true,
      initVx: 2.8,
      initVy: -0.4,
      initVz: 0,
      flowSpeed: 4.0,
    }];
    const dom = new Mesh(new BoxGeometry(5.0, 4.0, 4.0), new StandardMaterial({ color: '#ffffff' }));
    dom.position.set(0, 2.0, 0);
    dom.userData.physics = [{
      type: 'fluid',
      enabled: true,
      role: 'domain',
      domainType: 'liquid',
      resolution: 32,
      substeps: 2,
      viscosity: 0.04,
      surfaceTension: 0.2,
      meshEnabled: true,
      meshSmooth: 2,
    }];
    scene.add(spout, dom);
    return { scene, dom };
  };

  const wScene = build();
  const tW0 = performance.now();
  const wBake = await bakeFluidSimulation(wScene.scene, {
    onlyDomain: wScene.dom,
    preset: 'draft',
    resolution: 32,
    frameCount: 16,
    prewarmFrames: 20,
    fps: 24,
    useWasm: true,
  });
  const wasmMs = Math.round(performance.now() - tW0);

  const jScene = build();
  const tJ0 = performance.now();
  const jBake = await bakeFluidSimulation(jScene.scene, {
    onlyDomain: jScene.dom,
    preset: 'draft',
    resolution: 32,
    frameCount: 16,
    prewarmFrames: 20,
    fps: 24,
    useWasm: false,
  });
  const jsMs = Math.round(performance.now() - tJ0);

  assert.equal(wBake.backend, 'wasm', 'bakeFluidSimulation should run on made_fluid.wasm');
  assert.equal(jBake.backend, 'js', 'useWasm=false should select JS fallback');
  assert.ok(wBake.avgTriangles > 50, `WASM bake should produce rich 3D mesh (got ${wBake.avgTriangles} tris)`);
  const triRatio = wBake.avgTriangles / Math.max(1, jBake.avgTriangles);
  assert.ok(triRatio > 0.9 && triRatio < 1.1, `WASM and JS triangle counts should closely match (ratio=${triRatio.toFixed(3)})`);
  console.log(`# made_fluid.wasm benchmark: WASM=${wasmMs}ms (${wBake.avgTriangles} tris) vs JS=${jsMs}ms (${jBake.avgTriangles} tris)`);
});

test('analytic sphere effector wraps liquid smoothly using double-density SPH on made_fluid.wasm', async () => {
  const { collectFluidBakeSetup } = await import('../src/physics/FluidBaker.js');
  const { SphereGeometry } = await import('../src/geometry/primitives.js');

  const scene = new Scene();
  const rock = new Mesh(new SphereGeometry(0.66, 28, 20), new StandardMaterial({ color: '#334155' }));
  rock.position.set(0.32, 1.32, 0);
  rock.userData.physics = [{
    type: 'fluid',
    enabled: true,
    role: 'effector',
    useEffector: true,
    effectorType: 'collision',
    thickness: 0.04,
    friction: 0.12,
    bounce: 0.28,
    stickiness: 0.01,
  }];
  const spout = new Mesh(new BoxGeometry(0.64, 0.28, 0.64), new StandardMaterial({ color: '#94a3b8' }));
  spout.position.set(-1.55, 3.15, 0);
  spout.userData.physics = [{
    type: 'fluid',
    enabled: true,
    role: 'flow',
    flowType: 'liquid',
    flowBehavior: 'inflow',
    useInitialVelocity: true,
    initVx: 3.45,
    initVy: -0.45,
    initVz: 0,
    flowSpeed: 4.5,
  }];
  const dom = new Mesh(new BoxGeometry(5.6, 4.2, 4.6), new StandardMaterial({ color: '#38bdf8' }));
  dom.position.set(0, 2.1, 0);
  dom.userData.physics = [{
    type: 'fluid',
    enabled: true,
    role: 'domain',
    domainType: 'liquid',
    resolution: 40,
    substeps: 3,
    liquidMethod: 'flip',
    flipRatio: 0.92,
    surfaceTension: 0.22,
    viscosity: 0.025,
    particleRadius: 1.05,
    foam: 0.78,
    meshEnabled: true,
    meshSmooth: 2,
  }];
  scene.add(rock, spout, dom);

  const setup = collectFluidBakeSetup(scene, { onlyDomain: dom });
  assert.equal(setup.colliders.length, 1);
  assert.ok(setup.colliders[0].sphere, 'SphereGeometry effector should use analytic sphere collider');
  assert.ok(Math.abs(setup.colliders[0].sphere.r - 0.66) < 0.04, `expected sphere radius ~0.66, got ${setup.colliders[0].sphere.r}`);

  const bake = await bakeFluidSimulation(scene, {
    onlyDomain: dom,
    preset: 'draft',
    resolution: 40,
    frameCount: 12,
    prewarmFrames: 24,
    fps: 24,
    useWasm: true,
  });
  assert.equal(bake.backend, 'wasm');
  assert.ok(bake.avgTriangles > 150, `expected rich fluid mesh wrapping sphere rock, got ${bake.avgTriangles} tris`);

  // Verify fluid stays outside the core of the sphere rock (no deep penetration)
  const fr = bake.frames[bake.frames.length - 1];
  let deepInside = 0;
  for (let i = 0; i < fr.vertexCount; i++) {
    const dx = fr.positions[i * 3] - 0.32;
    const dy = fr.positions[i * 3 + 1] - 1.32;
    const dz = fr.positions[i * 3 + 2];
    if (dx * dx + dy * dy + dz * dz < 0.42 * 0.42) deepInside++;
  }
  assert.equal(deepInside, 0, `fluid mesh vertices should deflect around sphere rock, found ${deepInside} deep inside`);
});

test('bakeFluidSimulation emits init/prewarm/bake progress and honors AbortSignal without hanging', async () => {
  const { loadMadeFluid } = await import('../src/libs/made-fluid/made_fluid.js');

  // 1) Aborted signal rejects immediately without waiting for network
  const aborted = new AbortController();
  aborted.abort();
  await assert.rejects(
    () => loadMadeFluid('https://example.invalid/never-resolves.wasm', { signal: aborted.signal, timeoutMs: 3000 }),
    /cancelado/i
  );

  // 2) Full progress lifecycle emits init -> prewarm -> bake
  const scene = new Scene();
  const spout = new Mesh(new BoxGeometry(0.6, 0.3, 0.6), new StandardMaterial({ color: '#38bdf8' }));
  spout.position.set(0, 2.5, 0);
  spout.userData.physics = [{ type: 'fluid', enabled: true, role: 'flow', flowType: 'liquid', flowBehavior: 'inflow', flowSpeed: 3.0 }];
  const dom = new Mesh(new BoxGeometry(4, 4, 4), new StandardMaterial({ color: '#ffffff' }));
  dom.position.set(0, 2, 0);
  dom.userData.physics = [{ type: 'fluid', enabled: true, role: 'domain', domainType: 'liquid', resolution: 24, substeps: 1 }];
  scene.add(spout, dom);

  const phases = new Set();
  await bakeFluidSimulation(scene, {
    onlyDomain: dom,
    preset: 'draft',
    resolution: 24,
    frameCount: 4,
    prewarmFrames: 6,
    fps: 12,
    onProgress: ({ phase }) => phases.add(phase),
  });
  assert.ok(phases.has('init'), 'should emit init phase');
  assert.ok(phases.has('prewarm'), 'should emit prewarm phase');
  assert.ok(phases.has('bake'), 'should emit bake phase');
});


