import test from 'node:test';
import assert from 'node:assert/strict';
import {
  Scene,
  Mesh,
  BoxGeometry,
  StandardMaterial,
  PerspectiveCamera,
  Geometry,
  BufferAttribute,
} from '../made3d.module.js';
import { GLTFLoader } from '../src/loaders/GLTFLoader.js';
import { OBJLoader } from '../src/loaders/OBJLoader.js';
import {
  GLB_MAGIC,
  GLB_CHUNK_JSON,
  GLB_CHUNK_BIN,
  openGlbRangeReader,
  buildGltfRefCounts,
} from '../src/loaders/stream/glbStream.js';
import {
  MegaModelManager,
  computeMegaBudgets,
  estimateSceneStats,
  isMegaModel,
  getWireframeMaxTriangles,
} from '../src/render/megaModel.js';
import { Renderer } from '../src/render/Renderer.js';
import { GL2Resources } from '../src/render/WebGL2/GL2Resources.js';

function pad4Bytes(u8, fill = 0x20) {
  const rem = u8.byteLength % 4;
  if (rem === 0) return u8;
  const out = new Uint8Array(u8.byteLength + (4 - rem));
  out.fill(fill);
  out.set(u8, 0);
  return out;
}

function buildTestGlb({ positions, normals, uvs, indices }) {
  const posBytes = new Uint8Array(positions.buffer, positions.byteOffset, positions.byteLength);
  const norBytes = new Uint8Array(normals.buffer, normals.byteOffset, normals.byteLength);
  const uvBytes = new Uint8Array(uvs.buffer, uvs.byteOffset, uvs.byteLength);
  const idxBytes = new Uint8Array(indices.buffer, indices.byteOffset, indices.byteLength);

  const posOff = 0;
  const norOff = posOff + pad4Bytes(posBytes, 0).byteLength;
  const uvOff = norOff + pad4Bytes(norBytes, 0).byteLength;
  const idxOff = uvOff + pad4Bytes(uvBytes, 0).byteLength;
  const binLen = idxOff + pad4Bytes(idxBytes, 0).byteLength;

  const bin = new Uint8Array(binLen);
  bin.set(posBytes, posOff);
  bin.set(norBytes, norOff);
  bin.set(uvBytes, uvOff);
  bin.set(idxBytes, idxOff);

  const jsonObj = {
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ name: 'MegaQuad', mesh: 0 }],
    meshes: [{
      name: 'MegaQuadMesh',
      primitives: [{
        attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 },
        indices: 3,
      }],
    }],
    buffers: [{ byteLength: bin.byteLength }],
    bufferViews: [
      { buffer: 0, byteOffset: posOff, byteLength: posBytes.byteLength },
      { buffer: 0, byteOffset: norOff, byteLength: norBytes.byteLength },
      { buffer: 0, byteOffset: uvOff, byteLength: uvBytes.byteLength },
      { buffer: 0, byteOffset: idxOff, byteLength: idxBytes.byteLength },
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: positions.length / 3, type: 'VEC3' },
      { bufferView: 1, componentType: 5126, count: normals.length / 3, type: 'VEC3' },
      { bufferView: 2, componentType: 5126, count: uvs.length / 2, type: 'VEC2' },
      { bufferView: 3, componentType: 5125, count: indices.length, type: 'SCALAR' },
    ],
  };

  const jsonRaw = new TextEncoder().encode(JSON.stringify(jsonObj));
  const jsonChunk = pad4Bytes(jsonRaw, 0x20);
  const totalLen = 12 + 8 + jsonChunk.byteLength + 8 + bin.byteLength;
  const out = new Uint8Array(totalLen);
  const dv = new DataView(out.buffer);

  dv.setUint32(0, GLB_MAGIC, true);
  dv.setUint32(4, 2, true);
  dv.setUint32(8, totalLen, true);

  let off = 12;
  dv.setUint32(off, jsonChunk.byteLength, true);
  dv.setUint32(off + 4, GLB_CHUNK_JSON, true);
  off += 8;
  out.set(jsonChunk, off);
  off += jsonChunk.byteLength;

  dv.setUint32(off, bin.byteLength, true);
  dv.setUint32(off + 4, GLB_CHUNK_BIN, true);
  off += 8;
  out.set(bin, off);

  return out;
}

function makeSliceOnlyGlbFile(name, bytes) {
  const slices = [];
  return {
    name,
    size: bytes.byteLength,
    slices,
    async arrayBuffer() {
      throw new Error('Full-file arrayBuffer() must NOT be called in streaming GLB mode');
    },
    slice(start = 0, end = bytes.byteLength, type = '') {
      const s = Math.max(0, start);
      const e = Math.min(bytes.byteLength, end);
      slices.push([s, e]);
      const copy = bytes.slice(s, e);
      return {
        size: copy.byteLength,
        type,
        async arrayBuffer() {
          return copy.buffer;
        },
      };
    },
  };
}

test('GLTFLoader streams GLB via file.slice() without calling arrayBuffer() and matches parse()', async () => {
  const positions = new Float32Array([
    -1, 0, 0,
    1, 0, 0,
    1, 2, 0,
    -1, 2, 0,
  ]);
  const normals = new Float32Array([
    0, 0, 1,
    0, 0, 1,
    0, 0, 1,
    0, 0, 1,
  ]);
  const uvs = new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]);
  const indices = new Uint32Array([0, 1, 2, 0, 2, 3]);
  const glbBytes = buildTestGlb({ positions, normals, uvs, indices });

  // Validate openGlbRangeReader directly
  const fileA = makeSliceOnlyGlbFile('giant.glb', glbBytes);
  const reader = await openGlbRangeReader(fileA);
  assert.ok(reader);
  assert.equal(reader.hasBin, true);
  assert.equal(reader.json.nodes[0].name, 'MegaQuad');

  const refs = buildGltfRefCounts(reader.json);
  assert.equal(refs.bvRefs.length, 4);
  assert.deepEqual(Array.from(refs.bvRefs), [1, 1, 1, 1]);

  // Load full scene via GLTFLoader streaming mode
  const fileB = makeSliceOnlyGlbFile('giant.glb', glbBytes);
  const loader = new GLTFLoader();
  const streamed = await loader.loadFile(fileB, [], { streaming: true });
  const regular = await loader.parse(glbBytes.buffer.slice(glbBytes.byteOffset, glbBytes.byteOffset + glbBytes.byteLength));

  assert.equal(streamed.megaStats.streamed, true);
  assert.ok(streamed.megaStats.sliceReadCalls >= 2, 'expected header + coalesced read-ahead slice');
  assert.ok(streamed.megaStats.sliceReadCalls < 5, 'expected coalesced read-ahead to avoid per-accessor IPC storm');
  assert.ok(fileB.slices.length >= 4);

  let sMesh = null, rMesh = null;
  streamed.scene.traverse((n) => { if (n?.isMesh) sMesh = n; });
  regular.scene.traverse((n) => { if (n?.isMesh) rMesh = n; });
  assert.ok(sMesh && rMesh);
  assert.deepEqual(Array.from(sMesh.geometry.attributes.position.array), Array.from(rMesh.geometry.attributes.position.array));
  assert.deepEqual(Array.from(sMesh.geometry.attributes.normal.array), Array.from(rMesh.geometry.attributes.normal.array));
  assert.deepEqual(Array.from(sMesh.geometry.attributes.uv.array), Array.from(rMesh.geometry.attributes.uv.array));
  assert.deepEqual(Array.from(sMesh.geometry.index.array), Array.from(rMesh.geometry.index.array));
});

test('OBJLoader streams OBJ in tiny chunks without calling file.text() and matches parse()', async () => {
  const objText = [
    '# MegaStream OBJ test',
    'o PanelA',
    'v 0 0 0',
    'v 2 0 0',
    'v 2 2 0',
    'v 0 2 0',
    'vt 0 0',
    'vt 1 0',
    'vt 1 1',
    'vt 0 1',
    'vn 0 0 1',
    'f 1/1/1 2/2/1 3/3/1 4/4/1',
    'o PanelB',
    'v 3 0 0',
    'v 5 0 0',
    'v 4 2 0',
    'f -3//-1 -2//-1 -1//-1',
  ].join('\n');

  const bytes = new TextEncoder().encode(objText);
  const chunkSize = 11; // intentionally splits inside lines and tokens
  const mockFile = {
    name: 'huge.obj',
    size: bytes.byteLength,
    async text() {
      throw new Error('file.text() must NOT be called in streaming OBJ mode');
    },
    stream() {
      let off = 0;
      return new ReadableStream({
        pull(controller) {
          if (off >= bytes.byteLength) {
            controller.close();
            return;
          }
          controller.enqueue(bytes.slice(off, off + chunkSize));
          off += chunkSize;
        },
      });
    },
  };

  const loader = new OBJLoader();
  const streamedRoot = await loader.loadFile(mockFile, [], { streaming: true });
  const parsedRoot = loader.parse(objText);

  assert.equal(streamedRoot.userData.megaStats.streamed, true);
  const sMeshes = streamedRoot.children.filter((c) => c.isMesh);
  const pMeshes = parsedRoot.children.filter((c) => c.isMesh);
  assert.equal(sMeshes.length, pMeshes.length);
  assert.equal(sMeshes.length, 2);

  for (let i = 0; i < sMeshes.length; i++) {
    assert.equal(sMeshes[i].name, pMeshes[i].name);
    assert.deepEqual(
      Array.from(sMeshes[i].geometry.attributes.position.array),
      Array.from(pMeshes[i].geometry.attributes.position.array)
    );
    assert.equal(
      Boolean(sMeshes[i].geometry.attributes.uv),
      Boolean(pMeshes[i].geometry.attributes.uv)
    );
    if (sMeshes[i].geometry.attributes.uv) {
      assert.deepEqual(
        Array.from(sMeshes[i].geometry.attributes.uv.array),
        Array.from(pMeshes[i].geometry.attributes.uv.array)
      );
    }
    assert.deepEqual(
      Array.from(sMeshes[i].geometry.index.array),
      Array.from(pMeshes[i].geometry.index.array)
    );
  }
});

test('MegaModelManager enforces budgets, routes >750K-vert meshes to cluster LOD, filters shadow casters, and supports OPFS eviction/rehydration', async () => {
  const lowBudgets = computeMegaBudgets({ deviceTier: 'ultra-low', isMobile: true, deviceMemoryGB: 2 });
  const highBudgets = computeMegaBudgets({ deviceTier: 'high', isMobile: false, backendType: 'webgpu', deviceMemoryGB: 16 });
  assert.equal(lowBudgets.tier, 'constrained');
  assert.equal(highBudgets.tier, 'high');
  assert.ok(highBudgets.maxUploadBytesPerFrame > lowBudgets.maxUploadBytesPerFrame);
  assert.ok(highBudgets.wireframeMaxTris > lowBudgets.wireframeMaxTris);

  const mgr = new MegaModelManager({ active: true, deviceTier: 'medium', isMobile: false, deviceMemoryGB: 4 });
  mgr.beginFrame();
  // First upload always allowed even if huge
  assert.equal(mgr.canUpload('mesh0', 50 * 1024 * 1024), true);
  mgr.recordUpload('mesh0', 50 * 1024 * 1024);
  // Subsequent upload deferred past frame budget
  assert.equal(mgr.canUpload('mesh1', 1024), false);
  assert.equal(mgr.getPendingCount(), 1);
  // Next frame resets budget
  mgr.beginFrame();
  assert.equal(mgr.canUpload('mesh1', 1024), true);

  // LOD routing: >750K verts must pick 'cluster' instead of letting QEM bail out
  const fakeHugeGeo = {
    attributes: { position: { count: 900_000, array: new Float32Array(3) } },
    index: { array: new Uint32Array(900_000 * 3) },
  };
  assert.equal(mgr.selectLodMode({ geometry: fakeHugeGeo }, { interacting: true, isMobile: false }), 'cluster');
  assert.equal(mgr.selectLodMode({ geometry: fakeHugeGeo }, { interacting: false, screenPx: 40, isMobile: false }), 'cluster');
  assert.equal(mgr.selectLodMode({ geometry: fakeHugeGeo }, { interacting: false, screenPx: 600, isMobile: false }), 'full');

  const fakeMediumGeo = {
    attributes: { position: { count: 90_000, array: new Float32Array(3) } },
    index: { array: new Uint32Array(90_000 * 3) },
  };
  assert.equal(mgr.selectLodMode({ geometry: fakeMediumGeo }, { interacting: true, isMobile: false }), 'qem');

  // Shadow caster filtering drops tiny distant meshes during interactive mega frames
  const cam = new PerspectiveCamera(50, 1, 0.1, 1000);
  cam.position.set(0, 0, 10);
  cam.lookAt(0, 0, 0);
  cam.updateProjection();

  const nearCaster = new Mesh(new BoxGeometry(2, 2, 2), new StandardMaterial());
  nearCaster.updateMatrixWorld();
  const farTinyCaster = new Mesh(new BoxGeometry(0.05, 0.05, 0.05), new StandardMaterial());
  farTinyCaster.position.set(0, 0, -400);
  farTinyCaster.updateMatrixWorld();

  const filtered = mgr.filterShadowCasters([nearCaster, farTinyCaster], {
    interacting: true,
    camera: cam,
    viewportHeight: 600,
  });
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0], nearCaster);
  assert.equal(mgr.culledShadowCasters, 1);

  // OPFS eviction & transparent rehydration with mock directory handle
  const store = new Map();
  const mockOpfsDir = {
    async getFileHandle(name) {
      return {
        async createWritable() {
          const parts = [];
          return {
            async write(chunk) { parts.push(chunk.slice()); },
            async close() {
              const total = parts.reduce((a, p) => a + p.byteLength, 0);
              const merged = new Uint8Array(total);
              let off = 0;
              for (const p of parts) { merged.set(p, off); off += p.byteLength; }
              store.set(name, merged);
            },
          };
        },
        async getFile() {
          const data = store.get(name);
          return { async arrayBuffer() { return data.slice().buffer; } };
        },
      };
    },
    async removeEntry(name) { store.delete(name); },
  };

  const geo = new Geometry();
  const origPos = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]);
  const origIdx = new Uint16Array([0, 1, 2]);
  geo.setAttribute('position', new BufferAttribute(origPos.slice(), 3));
  geo.setIndex(new BufferAttribute(origIdx.slice(), 1));

  const evicted = await mgr.evictGeometryToOpfs(geo, { opfsDir: mockOpfsDir });
  assert.equal(evicted, true);
  assert.equal(geo.attributes.position.array, null);
  assert.equal(geo.index.array, null);
  assert.equal(geo.userData._cpuEvictedToOpfs, true);
  assert.ok(geo.getBoundingSphere().radius > 0);

  const hydrated = await mgr.hydrateGeometryFromOpfs(geo);
  assert.equal(hydrated, true);
  assert.deepEqual(Array.from(geo.attributes.position.array), Array.from(origPos));
  assert.deepEqual(Array.from(geo.index.array), Array.from(origIdx));
  assert.equal(geo.userData._cpuEvictedToOpfs, undefined);
});

test('estimateSceneStats deduplicates shared geometries and Renderer.enableMegaModelMode protects wireframe OOM', () => {
  const sharedGeo = new BoxGeometry(1, 1, 1);
  const scene = new Scene();
  scene.add(new Mesh(sharedGeo, new StandardMaterial()));
  scene.add(new Mesh(sharedGeo, new StandardMaterial()));

  const stats = estimateSceneStats(scene);
  assert.equal(stats.meshCount, 2);
  assert.equal(stats.uniqueGeometries, 1);
  assert.equal(stats.totalTriangles, 24);
  assert.equal(stats.uniqueTriangles, 12);
  assert.equal(isMegaModel(stats, 1024), false);
  assert.equal(isMegaModel(stats, 200 * 1024 * 1024), true);

  const r = new Renderer({ _deferBackend: true, canvas: { width: 640, height: 480, getContext: () => null } });
  assert.equal(r.megaMode, false);
  r.enableMegaModelMode(stats);
  assert.equal(r.megaMode, true);
  assert.ok(r.megaManager);
  assert.ok(getWireframeMaxTriangles(r) > 0);

  // Verify GL2Resources.getWire refuses to allocate huge edge hash table above cap
  const glMock = {
    UNSIGNED_SHORT: 0x1403,
    UNSIGNED_INT: 0x1405,
    ARRAY_BUFFER: 0x8892,
    ELEMENT_ARRAY_BUFFER: 0x8893,
    STATIC_DRAW: 0x88e4,
    FLOAT: 0x1406,
    createVertexArray: () => ({}),
    bindVertexArray: () => {},
    createBuffer: () => ({}),
    bindBuffer: () => {},
    bufferData: () => {},
    disableVertexAttribArray: () => {},
    enableVertexAttribArray: () => {},
    vertexAttribPointer: () => {},
  };
  r.megaManager.budgets.wireframeMaxTris = 4;
  const res = new GL2Resources({ gl: glMock, renderer: r });
  const gg = { vao: {}, buffers: {}, attrSig: 'pos', wire: null };
  const w = res.getWire(gg, sharedGeo); // 12 tris > 4 cap
  assert.equal(w.count, 0);

  r.disableMegaModelMode();
  assert.equal(r.megaMode, false);
});

test('Mobile anti-stutter: skips QEM proxies, throttles LOD GPU uploads, reuses shadow buffer, and coalesces GLB reads', async () => {
  const mgr = new MegaModelManager({ active: true, deviceTier: 'ultra-low', isMobile: true, deviceMemoryGB: 2 });
  assert.ok(mgr.budgets.maxClusterSliceMs <= 2.5);
  assert.equal(mgr.budgets.maxLodUploadsPerFrame, 1);

  // QEM proxy must NEVER trigger main-thread cluster LOD
  const qemProxy = {
    userData: { isQemLodProxy: true },
    attributes: { position: { count: 500_000, array: new Float32Array(3) } },
    index: { array: new Uint32Array(500_000 * 3) },
  };
  assert.equal(mgr.shouldUseClusterLodGeo(qemProxy, { isMobile: true }), false);

  // Mid-large mesh eligible for QEM Worker must NOT trigger main-thread cluster LOD
  const qemEligible = {
    attributes: { position: { count: 100_000, array: new Float32Array(3) } },
    index: { array: new Uint32Array(150_000 * 3) },
  };
  assert.equal(mgr.shouldUseClusterLodGeo(qemEligible, { isMobile: true }), false);

  // Giant >400K-vert mobile mesh DOES route to serialized cluster LOD
  const giantMobile = {
    attributes: { position: { count: 450_000, array: new Float32Array(3) } },
    index: { array: new Uint32Array(450_000 * 3) },
  };
  assert.equal(mgr.shouldUseClusterLodGeo(giantMobile, { isMobile: true }), true);

  // LOD GPU upload budget: max 1 upload per frame on mobile
  mgr.beginFrame();
  assert.equal(mgr.canUploadLod(), true);
  mgr.recordLodUpload();
  assert.equal(mgr.canUploadLod(), false);
  mgr.beginFrame();
  assert.equal(mgr.canUploadLod(), true);

  // Reused internal shadow output array (zero per-frame GC allocation)
  const boxA = new Mesh(new BoxGeometry(1, 1, 1), new StandardMaterial());
  boxA.updateMatrixWorld();
  const out1 = mgr.filterShadowCasters([boxA], { interacting: true });
  const out2 = mgr.filterShadowCasters([boxA], { interacting: true });
  assert.equal(out1, out2);

  // Coalesced GLB read-ahead cache: 4 sequential small accessors should hit slice() far fewer times
  const positions = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0]);
  const normals = new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]);
  const uvs = new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]);
  const indices = new Uint32Array([0, 1, 2, 1, 3, 2]);
  const glb = buildTestGlb({ positions, normals, uvs, indices });
  const file = makeSliceOnlyGlbFile('coalesced.glb', glb);
  const reader = await openGlbRangeReader(file);
  const slicesBefore = file.slices.length;
  for (const bv of reader.json.bufferViews) {
    const u8 = await reader.readRange(bv.byteOffset, bv.byteLength);
    assert.equal(u8.byteLength, bv.byteLength);
  }
  const binSliceCalls = file.slices.length - slicesBefore;
  assert.equal(binSliceCalls, 1, `expected 1 coalesced read-ahead slice for 4 small bufferViews, got ${binSliceCalls}`);
  reader.releaseCache();
});
