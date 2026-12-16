import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  Scene,
  Mesh,
  BoxGeometry,
  SphereGeometry,
  PlaneGeometry,
  StandardMaterial,
  DirectionalLight,
  PerspectiveCamera,
  Mat4,
  Vec3,
  Raycaster,
} from '../made3d.module.js';
import { intersectGeometry } from '../src/core/raycast.js';
import { Renderer } from '../src/render/Renderer.js';
import { GL2Resources } from '../src/render/WebGL2/GL2Resources.js';
import { GPUResources } from '../src/render/WebGPU/GPUResources.js';
import { preprocessWgsl, WGSL_PRELUDE } from '../src/shaders/WGSL/prelude.js';
import { BASIC_WGSL, STANDARD_WGSL } from '../src/shaders/WGSL/builtin.js';
import { TOON_WGSL, HOLOGRAM_WGSL, MATCAP_WGSL } from '../src/shaders/WGSL/stylized.js';
import { BASIC_FRAG, STANDARD_FRAG } from '../src/shaders/GLSL/builtin.js';
import { TOON_FRAG, HOLOGRAM_FRAG, MATCAP_FRAG } from '../src/shaders/GLSL/stylized.js';
import { NodeShaderMaterial } from '../src/materials/NodeShaderMaterial.js';
import { chooseShadingBarPosition } from '../editor/ui/shadingBar.js';
import { Bone } from '../src/objects/Bone.js';
import { Skeleton } from '../src/objects/Skeleton.js';
import { SkinnedMesh } from '../src/objects/SkinnedMesh.js';
import { SkeletonHelper } from '../src/objects/SkeletonHelper.js';

function createHeadlessRenderer() {
  const r = new Renderer({ _deferBackend: true, canvas: {} });
  let shadowCalls = 0;
  let reusedCalls = 0;
  const drawn = [];
  r.backend = {
    type: 'headless',
    isContextLost: () => false,
    getCapabilities: () => ({ maxTextureSize: 4096, maxRenderbufferSize: 4096, maxViewportWidth: 4096, maxViewportHeight: 4096 }),
    getShadowMapSize: (light) => light?.shadow?.mapSize || 1024,
    renderShadowMap: (light) => {
      shadowCalls++;
      return { texture: { isShadowTexture: true }, matrix: new Mat4(), size: light?.shadow?.mapSize || 1024 };
    },
    reuseShadowMap: (_light, lightVP) => {
      reusedCalls++;
      return { texture: { isShadowTexture: true }, matrix: lightVP, size: 1024 };
    },
    beginMainPass: () => {},
    drawItem: (it) => drawn.push({ ...it }),
    endMainPass: () => {},
    _stats: () => ({ shadowCalls, reusedCalls, drawn }),
  };
  return r;
}

test('ensureOutwardWinding orients inverted closed box outward and produces valid normals', () => {
  const box = new BoxGeometry(2, 2, 2);
  const idx = box.index.array;
  // Flip every triangle winding inward
  for (let i = 0; i < idx.length; i += 3) {
    const tmp = idx[i + 1];
    idx[i + 1] = idx[i + 2];
    idx[i + 2] = tmp;
  }
  box.ensureOutwardWinding();
  box.computeNormals();
  const pos = box.attributes.position.array;
  const nrm = box.attributes.normal.array;
  // Average dot(position, normal) on a convex centered box must be positive
  let dotSum = 0;
  for (let i = 0; i < pos.length; i += 3) {
    dotSum += pos[i] * nrm[i] + pos[i + 1] * nrm[i + 1] + pos[i + 2] * nrm[i + 2];
  }
  assert.ok(dotSum > 0, `expected outward dotSum > 0, got ${dotSum}`);
});

test('intersectGeometry spatial grid raycast matches brute-force hit on dense >512-tri mesh', () => {
  const sphere = new SphereGeometry(1.5, 32, 24); // > 1000 triangles
  const triCount = (sphere.index.array.length / 3) | 0;
  assert.ok(triCount >= 512, `expected >= 512 tris, got ${triCount}`);

  const mesh = new Mesh(sphere, new StandardMaterial({ color: 0xffffff }));
  mesh.position.set(1, -0.5, 0.25);
  mesh.updateMatrixWorld(true);

  const rc = new Raycaster();
  rc.set(new Vec3(1, -0.5, 8), new Vec3(0, 0, -1));

  // Clear any cached grid then test cached spatial grid traversal
  sphere._rayGrid = null;
  const gridHits = [];
  intersectGeometry(rc, gridHits, sphere, mesh.matrixWorld, mesh);
  assert.ok(sphere._rayGrid, 'expected _rayGrid to be built for dense mesh');
  assert.ok(gridHits.length >= 1, 'expected spatial grid raycast hit');

  // Compare closest hit against direct brute-force scan
  const invMat = new Mat4().copyInverse(mesh.matrixWorld);
  const ro = new Vec3().copy(rc.ray.origin).applyMatrix4(invMat);
  const rd = new Vec3().copy(rc.ray.direction); // pure translation mesh -> direction unchanged
  const pos = sphere.attributes.position.array;
  const idx = sphere.index.array;
  let bestLocalT = Infinity;
  const v0 = new Vec3();
  const v1 = new Vec3();
  const v2 = new Vec3();
  const e1 = new Vec3();
  const e2 = new Vec3();
  const h = new Vec3();
  const s = new Vec3();
  const q = new Vec3();
  for (let f = 0; f < triCount; f++) {
    const a = idx[f * 3], b = idx[f * 3 + 1], c = idx[f * 3 + 2];
    v0.set(pos[a * 3], pos[a * 3 + 1], pos[a * 3 + 2]);
    v1.set(pos[b * 3], pos[b * 3 + 1], pos[b * 3 + 2]);
    v2.set(pos[c * 3], pos[c * 3 + 1], pos[c * 3 + 2]);
    e1.subVectors(v1, v0);
    e2.subVectors(v2, v0);
    h.crossVectors(rd, e2);
    const det = e1.dot(h);
    if (Math.abs(det) < 1e-8) continue;
    const invDet = 1 / det;
    s.subVectors(ro, v0);
    const u = invDet * s.dot(h);
    if (u < 0 || u > 1) continue;
    q.crossVectors(s, e1);
    const v = invDet * rd.dot(q);
    if (v < 0 || u + v > 1) continue;
    const t = invDet * e2.dot(q);
    if (t > 1e-6 && t < bestLocalT) bestLocalT = t;
  }
  const expectedWorldDist = new Vec3(
    ro.x + rd.x * bestLocalT,
    ro.y + rd.y * bestLocalT,
    ro.z + rd.z * bestLocalT
  ).applyMatrix4(mesh.matrixWorld).distanceTo(rc.ray.origin);

  assert.ok(
    Math.abs(gridHits[0].distance - expectedWorldDist) < 1e-4,
    `grid hit distance ${gridHits[0].distance} != brute-force ${expectedWorldDist}`
  );
});

test('GL2Resources and GPUResources getWire deduplicate shared triangle edges', () => {
  const plane = new PlaneGeometry(10, 10, 10, 10); // 200 triangles, 121 vertices -> 600 half-edges, only 320 unique edges
  const triEdges = (plane.index.array.length / 3) * 3;
  assert.equal(triEdges, 600);

  // Mock minimal WebGL2 context for GL2Resources.getWire
  const createdBufs = [];
  const fakeGl = {
    ARRAY_BUFFER: 0x8892,
    ELEMENT_ARRAY_BUFFER: 0x8893,
    STATIC_DRAW: 0x88e4,
    UNSIGNED_SHORT: 0x1403,
    UNSIGNED_INT: 0x1405,
    FLOAT: 0x1406,
    createVertexArray: () => ({}),
    bindVertexArray: () => {},
    enableVertexAttribArray: () => {},
    disableVertexAttribArray: () => {},
    vertexAttribPointer: () => {},
    createBuffer: () => ({ id: createdBufs.length + 1 }),
    bindBuffer: () => {},
    bufferData: (_target, data) => { createdBufs.push(data); },
    deleteBuffer: () => {},
  };
  const gl2Res = new GL2Resources({ gl: fakeGl, renderer: { info: { memory: { geometries: 0 } }, _frame: 1 } });
  const gl2Wire = gl2Res.getWire({ attrSig: 'pos:3;|1', buffers: { position: { buf: {}, itemSize: 3, loc: 0 } }, vao: {}, indexed: true }, plane);
  assert.equal(gl2Wire.count, 320 * 2, `expected 640 indices (320 unique edges), got ${gl2Wire.count}`);
  assert.equal(gl2Wire.indexType, fakeGl.UNSIGNED_SHORT);

  // Mock minimal WebGPU device for GPUResources.getWire
  const gpuWrites = [];
  const fakeDevice = {
    createBuffer: ({ size }) => ({ size, destroy: () => {} }),
    queue: { writeBuffer: (_buf, _off, data) => gpuWrites.push(data) },
  };
  const prevGpuUsage = globalThis.GPUBufferUsage;
  globalThis.GPUBufferUsage = { UNIFORM: 64, COPY_DST: 8, INDEX: 16, STORAGE: 128, VERTEX: 32 };
  try {
    const gpuRes = new GPUResources({ device: fakeDevice, renderer: { info: { memory: { geometries: 0 } }, _frame: 1 } });
    const gpuWire = gpuRes.getWire({}, plane);
    assert.equal(gpuWire.count, 320 * 2, `expected 640 indices (320 unique edges), got ${gpuWire.count}`);
  } finally {
    if (prevGpuUsage === undefined) delete globalThis.GPUBufferUsage;
    else globalThis.GPUBufferUsage = prevGpuUsage;
  }
});

test('Shaders support USE_WIREFRAME and USE_SOLID defines across GLSL, WGSL, and NodeShaderMaterial', () => {
  for (const [name, src] of [
    ['BASIC_FRAG', BASIC_FRAG],
    ['STANDARD_FRAG', STANDARD_FRAG],
    ['TOON_FRAG', TOON_FRAG],
    ['HOLOGRAM_FRAG', HOLOGRAM_FRAG],
    ['MATCAP_FRAG', MATCAP_FRAG],
  ]) {
    assert.match(src, /#ifdef USE_WIREFRAME/, `${name} missing USE_WIREFRAME`);
    assert.match(src, /USE_SOLID/, `${name} missing USE_SOLID`);
  }

  for (const [name, src] of [
    ['BASIC_WGSL', BASIC_WGSL],
    ['STANDARD_WGSL', STANDARD_WGSL],
    ['TOON_WGSL', TOON_WGSL],
    ['HOLOGRAM_WGSL', HOLOGRAM_WGSL],
    ['MATCAP_WGSL', MATCAP_WGSL],
  ]) {
    const full = `${WGSL_PRELUDE}\n${src}`;
    const wfOut = preprocessWgsl(full, { USE_WIREFRAME: 1 });
    assert.ok(!wfOut.includes('#ifdef USE_WIREFRAME'), `${name} unstripped #ifdef`);
    assert.match(wfOut, /0\.82/, `${name} USE_WIREFRAME branch should emit 0.82 alpha`);

    const solidOut = preprocessWgsl(full, { USE_SOLID: 1 });
    assert.ok(!solidOut.includes('#ifdef USE_SOLID'), `${name} unstripped #ifdef`);
    assert.match(solidOut, /0\.56/, `${name} USE_SOLID branch should emit gray base`);
  }

  const nodeMat = new NodeShaderMaterial();
  const glslFrag = nodeMat.fragmentShader;
  const wgslSrc = nodeMat.wgslShader;
  assert.match(glslFrag, /#ifdef USE_WIREFRAME/);
  assert.match(glslFrag, /USE_SOLID/);
  assert.match(wgslSrc, /#ifdef USE_WIREFRAME/);
  assert.match(wgslSrc, /USE_SOLID/);
});

test('Renderer shadingMode handles wireframe, solid, material studio lighting, and rendered shadow reuse', () => {
  const r = createHeadlessRenderer();
  const scene = new Scene();
  const sun = new DirectionalLight(0xffffff, 1.4);
  sun.position.set(5, 8, 5);
  sun.castShadow = true;
  scene.add(sun);

  const floor = new Mesh(new PlaneGeometry(20, 20), new StandardMaterial({ color: 0x222222 }));
  floor.isFloor = true;
  scene.add(floor);

  const cube = new Mesh(new BoxGeometry(1, 1, 1), new StandardMaterial({ color: 0x3399ff }));
  cube.castShadow = true;
  scene.add(cube);

  const cam = new PerspectiveCamera(50, 16 / 9, 0.1, 100);
  cam.position.set(0, 2, 6);
  cam.lookAt(0, 0, 0);

  // Wireframe mode skips floor, disables lights/shadows, targets only shading subjects
  r.render(scene, cam, { skipAdapt: true, shadingMode: 'wireframe' });
  let stats = r.backend._stats();
  assert.equal(stats.shadowCalls, 0);
  assert.equal(r._detailMapsOn, false);
  assert.equal(r._shadingMode, 'wireframe');
  const wfItems = stats.drawn.splice(0);
  assert.equal(wfItems.length, 1);
  assert.equal(wfItems[0].mesh, cube);
  assert.equal(r._isShadingSubject(cube), true);
  assert.equal(r._isShadingSubject(floor), false);

  // Solid mode disables lights/shadows/detailMaps while drawing floor + cube
  r.render(scene, cam, { skipAdapt: true, shadingMode: 'solid' });
  assert.equal(r.backend._stats().shadowCalls, 0);
  assert.equal(r._detailMapsOn, false);
  assert.equal(r._shadingMode, 'solid');
  const solidItems = stats.drawn.splice(0);
  assert.equal(solidItems.length, 2); // floor + cube
  assert.ok(solidItems.some((i) => i.mesh === cube));

  // Material Preview activates procedural studio IBL and 2 studio directional lights, zero shadows
  r.render(scene, cam, { skipAdapt: true, shadingMode: 'material' });
  assert.equal(r.backend._stats().shadowCalls, 0);
  assert.equal(r._detailMapsOn, true);
  assert.equal(r._globals.uDirCount, 2);
  assert.equal(r._globals.uEnvHasMap, 1);
  assert.ok(r._studioEnv && r._globals.uEnvMap === r._studioEnv, 'Material Preview creates procedural studio environment texture');
  stats.drawn.splice(0);

  // Rendered mode runs real shadows, and consecutive static orbit with reuseShadowMap reuses it
  r.render(scene, cam, { skipAdapt: true, shadingMode: 'rendered' });
  assert.equal(r.backend._stats().shadowCalls, 1);
  assert.equal(r._shadowOn, true);
  r.render(scene, cam, { skipAdapt: true, shadingMode: 'rendered', reuseShadowMap: true });
  assert.equal(r.backend._stats().shadowCalls, 1);
  assert.equal(r.backend._stats().reusedCalls, 1);
});

test('chooseShadingBarPosition prioritizes right, falls back to left, then center when occupied', () => {
  const vp = { width: 1000, height: 600 };
  const bar = { width: 140, height: 38 };

  // 1. Free viewport -> right
  const p1 = chooseShadingBarPosition(vp, bar, []);
  assert.equal(p1.placement, 'right');
  assert.equal(p1.left, 1000 - 12 - 140);

  // 2. Right occupied (e.g. dock/card at top-right), left free -> left
  const rightObstacle = { left: 820, top: 8, right: 988, bottom: 90 };
  const p2 = chooseShadingBarPosition(vp, bar, [rightObstacle]);
  assert.equal(p2.placement, 'left');
  assert.equal(p2.left, 12);

  // 3. Both right and left occupied -> center
  const leftObstacle = { left: 10, top: 8, right: 170, bottom: 80 };
  const p3 = chooseShadingBarPosition(vp, bar, [rightObstacle, leftObstacle]);
  assert.equal(p3.placement, 'center');
  assert.ok(p3.left > 170 && p3.left + bar.width < 820);

  // 4. Verify studio.html has all 4 shading buttons inside #viewport-shading-bar
  const html = fs.readFileSync(path.resolve('studio.html'), 'utf8');
  assert.match(html, /id="viewport-shading-bar"/);
  assert.match(html, /data-shading="wireframe"/);
  assert.match(html, /data-shading="solid"/);
  assert.match(html, /data-shading="material"/);
  assert.match(html, /data-shading="rendered"/);
});

test('Renderer keeps skyOn enabled in wireframe and solid modes when backgroundMode is sky', () => {
  const r = createHeadlessRenderer();
  const scene = new Scene();
  scene.backgroundMode = 'sky';
  scene.environmentPreset = 'overcast';

  const cube = new Mesh(new BoxGeometry(1, 1, 1), new StandardMaterial({ color: 0xffffff }));
  scene.add(cube);

  const cam = new PerspectiveCamera(50, 16 / 9, 0.1, 100);
  cam.position.set(0, 1, 4);
  cam.lookAt(0, 0, 0);

  for (const mode of ['wireframe', 'solid', 'rendered']) {
    r.render(scene, cam, { skipAdapt: true, shadingMode: mode });
    assert.equal(r._skyOn, true, `expected _skyOn === true in ${mode} mode`);
    assert.equal(r._skyPreset, 'overcast');
  }

  r.render(scene, cam, { skipAdapt: true, shadingMode: 'material' });
  assert.equal(r._skyOn, false, 'material preview uses studio lighting without sky dome');

  scene.backgroundMode = 'color';
  for (const mode of ['wireframe', 'solid']) {
    r.render(scene, cam, { skipAdapt: true, shadingMode: mode });
    assert.equal(r._skyOn, false, `expected _skyOn === false when backgroundMode=color in ${mode}`);
  }
});

test('SkinnedMesh raycast builds and reuses _worldBB and _worldRayGrid on dense >512-tri mesh', () => {
  const geo = new SphereGeometry(1.2, 32, 24);
  const vCount = geo.attributes.position.count;
  const skinIndices = new Float32Array(vCount * 4);
  const skinWeights = new Float32Array(vCount * 4);
  for (let i = 0; i < vCount; i++) {
    skinIndices[i * 4] = i % 2;
    skinWeights[i * 4] = 1;
  }
  geo.setAttribute('skinIndex', skinIndices, 4);
  geo.setAttribute('skinWeight', skinWeights, 4);

  const root = new Bone('Root');
  const child = new Bone('Child');
  child.position.set(0, 0.5, 0);
  root.add(child);
  const skeleton = new Skeleton([root, child]);

  const skinned = new SkinnedMesh(geo, new StandardMaterial({ color: 0xffffff }));
  skinned.bind(skeleton);

  const rc = new Raycaster();
  rc.set(new Vec3(0, 0, 6), new Vec3(0, 0, -1));

  const hits1 = [];
  skinned.raycast(rc, hits1);
  assert.ok(hits1.length >= 1, 'expected SkinnedMesh raycast hit');
  assert.ok(skinned._worldBB, 'expected _worldBB to be built');
  assert.ok(skinned._worldRayGrid, 'expected _worldRayGrid to be built for dense SkinnedMesh');
  const firstGrid = skinned._worldRayGrid;
  const firstVer = skinned._worldRayVer;

  // Second raycast without changing bone transforms reuses cached _worldRayGrid
  const hits2 = [];
  rc.set(new Vec3(0.2, 0.1, 6), new Vec3(0, 0, -1));
  skinned.raycast(rc, hits2);
  assert.ok(hits2.length >= 1);
  assert.equal(skinned._worldRayGrid, firstGrid, 'expected cached _worldRayGrid to be reused when pose unchanged');
  assert.equal(skinned._worldRayVer, firstVer);

  // Moving a bone invalidates cached world ray grid version and rebuilds _worldRayGrid
  root.position.set(2, 0, 0);
  root.updateMatrixWorld(true);
  const hitsMoved = [];
  rc.set(new Vec3(2, 0, 6), new Vec3(0, 0, -1));
  skinned.raycast(rc, hitsMoved);
  assert.ok(hitsMoved.length >= 1, 'expected raycast to hit moved SkinnedMesh');
  assert.notEqual(skinned._worldRayVer, firstVer, 'expected _worldRayVer to advance after bone movement');
  assert.notEqual(skinned._worldRayGrid, firstGrid, 'expected _worldRayGrid to rebuild after bone movement');
});

test('SkeletonHelper setTarget reuses _rigCache when switching between bones in the same rig', () => {
  const scene = new Scene();
  const root = new Bone('Hips');
  const spine = new Bone('Spine');
  const head = new Bone('Head');
  root.add(spine);
  spine.add(head);
  scene.add(root);

  const helper = new SkeletonHelper();
  scene.add(helper);

  helper.setTarget(root);
  const cacheA = helper._rigCache;
  assert.ok(cacheA, 'expected _rigCache to be populated');
  assert.equal(cacheA.bones.length, 3);
  assert.equal(cacheA.selectedBones.has(root), true);

  const ikMap = helper._getIkChainMap(cacheA, scene);
  assert.equal(cacheA._ikMap, ikMap, 'expected _ikMap cached on _rigCache');
  assert.equal(helper._getIkChainMap(cacheA, scene), ikMap, 'expected subsequent _getIkChainMap to return cached map');

  helper.setTarget(head);
  assert.equal(helper._rigCache, cacheA, 'expected _rigCache reused when switching to bone in same rig');
  assert.equal(cacheA.selectedBones.has(head), true);
  assert.equal(cacheA.selectedBones.has(root), false);

  helper.invalidateRig();
  assert.notEqual(helper._rigCache, cacheA, 'expected invalidateRig to clear and rebuild _rigCache');
});

