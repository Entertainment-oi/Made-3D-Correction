import test from 'node:test';
import assert from 'node:assert/strict';
import {
  Scene,
  Mesh,
  BoxGeometry,
  StandardMaterial,
  DirectionalLight,
  PerspectiveCamera,
  Geometry,
  BufferAttribute,
  Texture,
  Mat4,
} from '../made3d.module.js';
import { Renderer } from '../src/render/Renderer.js';
import {
  LOD_MIN_TRIANGLES,
  buildClusterIndex,
  buildClusterIndexSliced,
} from '../src/render/interactionLod.js';
import {
  detectDeviceTier,
  getMaxTextureDimForTier,
  downscaleRgbaMip0,
} from '../src/render/rendererHelpers.js';
import { GL2Backend } from '../src/render/WebGL2/GL2Backend.js';

function createDenseGridGeometry(nx, nz, { totalVertsCap = Infinity } = {}) {
  const geo = new Geometry();
  const vxCount = nx + 1;
  const vzCount = nz + 1;
  const pos = new Float32Array(vxCount * vzCount * 3);
  let p = 0;
  for (let z = 0; z < vzCount; z++) {
    for (let x = 0; x < vxCount; x++) {
      pos[p++] = (x / nx) * 20 - 10;
      pos[p++] = Math.sin(x * 0.2) * Math.cos(z * 0.2);
      pos[p++] = (z / nz) * 20 - 10;
    }
  }
  const idx = new Uint32Array(nx * nz * 6);
  let t = 0;
  for (let z = 0; z < nz; z++) {
    for (let x = 0; x < nx; x++) {
      const a = z * vxCount + x;
      const b = a + 1;
      const c = (z + 1) * vxCount + x;
      const d = c + 1;
      idx[t++] = Math.min(a, totalVertsCap);
      idx[t++] = Math.min(c, totalVertsCap);
      idx[t++] = Math.min(b, totalVertsCap);
      idx[t++] = Math.min(b, totalVertsCap);
      idx[t++] = Math.min(c, totalVertsCap);
      idx[t++] = Math.min(d, totalVertsCap);
    }
  }
  geo.setAttribute('position', new BufferAttribute(pos, 3));
  geo.setIndex(new BufferAttribute(idx, 1));
  return geo;
}

function createHeadlessRenderer(opts = {}) {
  const r = new Renderer({ _deferBackend: true, canvas: {}, ...opts });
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
    drawItem: (it) => drawn.push({ mesh: it.mesh, material: it.material }),
    endMainPass: () => {},
    _stats: () => ({ shadowCalls, reusedCalls, drawn, reset() { shadowCalls = 0; reusedCalls = 0; drawn.length = 0; } }),
  };
  return r;
}

test('buildClusterIndex respects targetTriangles budget and uses Uint16Array when indices <= 65535', () => {
  // 250 * 250 quads = 125,000 tris (< LOD_MIN_TRIANGLES default, testing buildClusterIndex directly)
  // Using 255 * 255 -> 65,536 vertices (max idx 65535) and 130,050 tris
  const geo16 = createDenseGridGeometry(254, 254); // 255*255 = 65025 verts (<= 65535), 129,032 tris
  const pos16 = geo16.attributes.position.array;
  const idx16 = geo16.index.array;
  const lod16 = buildClusterIndex(pos16, idx16, { targetTriangles: 18000 });
  assert.ok(lod16 instanceof Uint16Array, 'expected Uint16Array when all vertex indices <= 65535');
  assert.equal(lod16.length % 3, 0);
  const triOut16 = lod16.length / 3;
  assert.ok(triOut16 > 500 && triOut16 <= 22000, `expected <= 22k tris, got ${triOut16}`);

  // Larger vertex count (> 65535) must upgrade to Uint32Array
  const geo32 = createDenseGridGeometry(340, 340); // 116,281 verts, 231,200 tris (> LOD_MIN_TRIANGLES)
  assert.ok(geo32.index.array.length / 3 >= LOD_MIN_TRIANGLES);
  const lod32 = buildClusterIndex(geo32.attributes.position.array, geo32.index.array, { targetTriangles: 16000 });
  assert.ok(lod32 instanceof Uint32Array, 'expected Uint32Array when max vertex index > 65535');
  assert.equal(lod32.length % 3, 0);
  const triOut32 = lod32.length / 3;
  assert.ok(triOut32 > 500 && triOut32 <= 21000, `expected <= 21k tris, got ${triOut32}`);

  // Backward-compatible scalar ratio signature still works
  const lodScalar = buildClusterIndex(pos16, idx16, 0.2);
  assert.ok(lodScalar.length > 0 && lodScalar.length % 3 === 0);
});

test('buildClusterIndexSliced finishes asynchronously within budget without throwing', async () => {
  const geo = createDenseGridGeometry(340, 340);
  let cancelled = false;
  const lod = await new Promise((resolve) => {
    buildClusterIndexSliced(
      geo.attributes.position.array,
      geo.index.array,
      { targetTriangles: 14000 },
      {
        sliceMs: 1,
        isCancelled: () => cancelled,
        onDone: (res) => resolve(res),
      }
    );
  });
  assert.ok(lod && lod.length > 0 && lod.length % 3 === 0);
  assert.ok(lod.length / 3 <= 20000, `expected sliced LOD <= 20k tris, got ${lod.length / 3}`);
});

test('detectDeviceTier and getMaxTextureDimForTier enforce ultra-low caps and downscaleRgbaMip0 preserves source', () => {
  const weakGl = {
    RENDERER: 0x1f01,
    getExtension: (name) => (name === 'WEBGL_debug_renderer_info' ? { UNMASKED_RENDERER_WEBGL: 0x9246 } : null),
    getParameter: (p) => (p === 0x9246 ? 'ARM Mali-400 MP' : ''),
  };
  assert.equal(detectDeviceTier(weakGl), 'ultra-low');
  assert.equal(getMaxTextureDimForTier('ultra-low', 'auto', true, 4096), 1024);
  assert.equal(getMaxTextureDimForTier('medium', 'auto', true, 4096), 2048);
  assert.equal(getMaxTextureDimForTier('high', 'low', false, 4096), 1024);

  const src = new Uint8Array(128 * 128 * 4);
  for (let i = 0; i < src.length; i += 4) {
    src[i] = 200; src[i + 1] = 100; src[i + 2] = 50; src[i + 3] = 255;
  }
  const srcCopy = src.slice();
  const down = downscaleRgbaMip0(src, 128, 128, 64);
  assert.equal(down.width, 64);
  assert.equal(down.height, 64);
  assert.equal(down.data[0], 200);
  assert.equal(down.data[1], 100);
  assert.equal(down.data[2], 50);
  assert.equal(down.data[3], 255);
  assert.deepEqual(src, srcCopy);
});

test('Renderer adapts resolution during slow interaction, snaps crisp at rest, throttles shadows, and culls sub-pixel meshes', () => {
  const r = createHeadlessRenderer({ quality: 'auto', canvas: { width: 800, height: 600, style: {} } });
  r.deviceTier = 'ultra-low';
  r.setQuality('auto');
  r.maxPixelRatio = 2;
  r.pixelRatio = 1.0;
  r.setSize(800, 600);

  // Simulated frame warmup + slow interaction frames
  r.interacting = true;
  r._n = 20;
  r._cool = 0;
  r._last = 950;
  r._lastAdaptAt = 0;
  r._ema = 38;
  r._renderMsEma = 32;
  r._adapt(1000, true);
  const droppedDpr = r.pixelRatio;
  assert.ok(droppedDpr < 1.0, `expected ultra-low DPR drop under 32ms frame, got ${droppedDpr}`);

  const interactiveEff = r._effectivePixelRatio();
  assert.ok(interactiveEff < droppedDpr, 'expected pixelated scale < DPR while interacting');
  assert.equal(r.domElement.style.imageRendering, 'pixelated');

  // Disabling pixelateOnRotate keeps crisp native DPR even while interacting
  r.setPixelateOnRotate(false);
  assert.equal(r._effectivePixelRatio(), r.pixelRatio);
  assert.equal(r.domElement.style.imageRendering, '');

  // Re-enabling pixelateOnRotate restores interactive pixelation immediately
  r.setPixelateOnRotate(true);
  assert.ok(r._effectivePixelRatio() < r.pixelRatio);
  assert.equal(r.domElement.style.imageRendering, 'pixelated');

  // Settled frame restores crisp DPR and removes pixelated styling
  r.interacting = false;
  r._resize();
  assert.equal(r._effectivePixelRatio(), r.pixelRatio);
  assert.equal(r.domElement.style.imageRendering, '');

  // Shadow throttling & sub-pixel culling check
  const scene = new Scene();
  const cam = new PerspectiveCamera(50, 800 / 600, 0.1, 1000);
  cam.position.set(0, 0, 10);
  cam.lookAt(0, 0, 0);
  cam.updateProjection();

  const dir = new DirectionalLight(0xffffff, 1);
  dir.castShadow = true;
  scene.add(dir);

  const bigMesh = new Mesh(new BoxGeometry(2, 2, 2), new StandardMaterial());
  scene.add(bigMesh);

  // Tiny distant box (< 2px on screen at z = -400)
  const tinyMesh = new Mesh(new BoxGeometry(0.02, 0.02, 0.02), new StandardMaterial());
  tinyMesh.position.set(0, 0, -400);
  scene.add(tinyMesh);

  // First interactive render: renders shadow once, culls tinyMesh
  r._frame = 0;
  r.render(scene, cam, { interacting: true });
  let st = r.backend._stats();
  assert.equal(st.shadowCalls, 1);
  assert.equal(st.drawn.some((d) => d.mesh === bigMesh), true);
  assert.equal(st.drawn.some((d) => d.mesh === tinyMesh), false, 'tiny sub-pixel mesh should be culled while interacting');

  // Immediate next interactive frame should throttle/reuse shadow map
  st.reset();
  r.render(scene, cam, { interacting: true });
  st = r.backend._stats();
  assert.equal(st.shadowCalls, 0);
  assert.equal(st.reusedCalls, 1, 'expected interactive shadow throttling on ultra-low tier');

  // At rest, shadow map updates cleanly and tiny mesh is visible again
  st.reset();
  r.render(scene, cam, { interacting: false });
  st = r.backend._stats();
  assert.equal(st.shadowCalls, 1);
  assert.equal(st.drawn.some((d) => d.mesh === tinyMesh), true, 'tiny mesh should draw at rest');
});

test('GL2Backend uses UNSIGNED_SHORT for Uint16 LOD and GL2Resources clamps non-paint textures without mutating source mip0', async () => {
  const calls = { drawElements: [], texImage2D: [] };
  const fakeBuf = {};
  const fakeTex = {};
  const fakeVao = {};
  const gl = {
    TEXTURE_2D: 0x0de1,
    TRIANGLES: 0x0004,
    UNSIGNED_SHORT: 0x1403,
    UNSIGNED_INT: 0x1405,
    ELEMENT_ARRAY_BUFFER: 0x8893,
    ARRAY_BUFFER: 0x8892,
    STATIC_DRAW: 0x88e4,
    DEPTH_TEST: 0x0b71,
    LEQUAL: 0x0203,
    CULL_FACE: 0x0b44,
    BACK: 0x0405,
    CCW: 0x0901,
    BLEND: 0x0be2,
    SCISSOR_TEST: 0x0c11,
    TEXTURE0: 0x84c0,
    RGBA: 0x1908,
    RGBA8: 0x8058,
    SRGB8_ALPHA8: 0x8c43,
    UNSIGNED_BYTE: 0x1401,
    REPEAT: 0x2901,
    CLAMP_TO_EDGE: 0x812f,
    MIRRORED_REPEAT: 0x8370,
    NEAREST: 0x2600,
    LINEAR: 0x2601,
    LINEAR_MIPMAP_LINEAR: 0x2703,
    TEXTURE_WRAP_S: 0x2802,
    TEXTURE_WRAP_T: 0x2803,
    TEXTURE_MAG_FILTER: 0x2800,
    TEXTURE_MIN_FILTER: 0x2801,
    TEXTURE_BASE_LEVEL: 0x813c,
    TEXTURE_MAX_LEVEL: 0x813d,
    UNPACK_FLIP_Y_WEBGL: 0x9240,
    UNPACK_PREMULTIPLY_ALPHA_WEBGL: 0x9241,
    createVertexArray: () => fakeVao,
    bindVertexArray: () => {},
    createBuffer: () => fakeBuf,
    bindBuffer: () => {},
    bufferData: () => {},
    createTexture: () => fakeTex,
    bindTexture: () => {},
    activeTexture: () => {},
    texParameteri: () => {},
    texParameterf: () => {},
    pixelStorei: () => {},
    generateMipmap: () => {},
    enable: () => {},
    disable: () => {},
    depthFunc: () => {},
    depthMask: () => {},
    cullFace: () => {},
    frontFace: () => {},
    vertexAttrib4f: () => {},
    getExtension: () => null,
    getParameter: () => 4096,
    isContextLost: () => false,
    drawElements: (mode, count, type, offset) => calls.drawElements.push({ mode, count, type, offset }),
    texImage2D: (_t, level, _intFmt, w, h) => calls.texImage2D.push({ level, w, h }),
  };

  const r = new Renderer({ _deferBackend: true, canvas: { width: 800, height: 600, getContext: () => gl } });
  r.deviceTier = 'ultra-low';
  r.isMobile = true;
  const backend = new GL2Backend(r, gl);

  // Test default behavior: NEVER deform mesh geometry while interacting
  const geo = createDenseGridGeometry(460, 460, { totalVertsCap: 60000 }); // > 400k tris, vertices capped <= 60000
  const mesh = new Mesh(geo, new StandardMaterial());
  const gg = {
    vao: fakeVao,
    indexed: true,
    indexBuf: fakeBuf,
    indexType: gl.UNSIGNED_INT,
    count: geo.index.array.length,
    lodBuf: null,
    lodData: null,
  };
  assert.equal(r.interactionMeshLod, false);
  r.interacting = true;
  backend._issue(mesh, gg, false, 'triangles');
  assert.equal(calls.drawElements.length, 1);
  assert.equal(calls.drawElements[0].count, geo.index.array.length, 'default mode must keep full intact mesh while moving');

  // Opt-in LOD Uint16 path (scheduled asynchronously via getLodIndex + _onLodReady)
  r.interactionMeshLod = true;
  const lodReady = new Promise((resolve) => {
    const keepAlive = setTimeout(() => resolve(null), 2000);
    r._onLodReady = (g, res) => {
      clearTimeout(keepAlive);
      resolve(res);
    };
  });
  backend._issue(mesh, gg, false, 'triangles');
  const builtLod = await lodReady;
  assert.ok(builtLod, 'expected async LOD build to finish');

  calls.drawElements.length = 0;
  backend._issue(mesh, gg, false, 'triangles');
  assert.equal(calls.drawElements.length, 1);
  assert.equal(calls.drawElements[0].type, gl.UNSIGNED_SHORT, 'expected GL2Backend to draw Uint16 LOD with UNSIGNED_SHORT');
  assert.ok(calls.drawElements[0].count < geo.index.array.length);

  // At rest, draws full-resolution geometry index buffer
  calls.drawElements.length = 0;
  r.interacting = false;
  backend._issue(mesh, gg, false, 'triangles');
  assert.equal(calls.drawElements[0].count, geo.index.array.length);

  // Test non-mutating texture downscale to 1024 for regular texture, and full resolution for paint texture
  const bigMip = new Uint8Array(2048 * 2048 * 4);
  const regTex = new Texture();
  regTex.mipmaps = [{ width: 2048, height: 2048, data: bigMip }];
  regTex.minFilter = 'linear-mipmap';
  regTex.needsUpdate = true;

  const paintTex = new Texture();
  paintTex.mipmaps = [{ width: 2048, height: 2048, data: bigMip }];
  paintTex.minFilter = 'linear-mipmap';
  paintTex.userData = { isPaintTexture: true };
  paintTex.needsUpdate = true;

  calls.texImage2D.length = 0;
  backend.res.bindTexture(regTex, 0);
  const lastReg = calls.texImage2D[calls.texImage2D.length - 1];
  assert.equal(lastReg.w, 1024);
  assert.equal(lastReg.h, 1024);
  assert.equal(regTex.mipmaps[0].width, 2048, 'original texture mipmap width must remain unmutated');
  assert.equal(regTex.mipmaps[0].data.length, bigMip.length, 'original texture mipmap buffer must remain unmutated');

  calls.texImage2D.length = 0;
  backend.res.bindTexture(paintTex, 1);
  const lastPaint = calls.texImage2D[calls.texImage2D.length - 1];
  assert.equal(lastPaint.w, 2048, 'paint texture must preserve native 2048px resolution');
});

test('canUseQemLod filters unsafe meshes and Renderer.resolveRenderGeometry restores original mesh outside interaction', async () => {
  const { canUseQemLod } = await import('../src/render/qemLod.js');

  const smallGeo = createDenseGridGeometry(20, 20);
  const smallMesh = new Mesh(smallGeo, new StandardMaterial());
  assert.equal(canUseQemLod(smallMesh, { isMobile: true }), false);

  const bigGeo = createDenseGridGeometry(120, 120); // ~28,800 tris
  const bigMesh = new Mesh(bigGeo, new StandardMaterial());
  assert.equal(canUseQemLod(bigMesh, { isMobile: true }), true);
  assert.equal(canUseQemLod(bigMesh, { isMobile: false }), false);

  const skinnedMesh = new Mesh(bigGeo, new StandardMaterial());
  skinnedMesh.isSkinnedMesh = true;
  assert.equal(canUseQemLod(skinnedMesh, { isMobile: true }), false);

  const floorMesh = new Mesh(bigGeo, new StandardMaterial());
  floorMesh.isFloor = true;
  assert.equal(canUseQemLod(floorMesh, { isMobile: true }), false);

  const morphGeo = createDenseGridGeometry(120, 120);
  morphGeo.morphAttributes.position.push({ array: new Float32Array(9) });
  const morphMesh = new Mesh(morphGeo, new StandardMaterial());
  assert.equal(canUseQemLod(morphMesh, { isMobile: true }), false);

  const r = new Renderer({ _deferBackend: true, canvas: { width: 640, height: 480, getContext: () => null } });
  assert.equal(r.interactionMeshLod, false);
  assert.equal(r.qemInteractionLod, true);
  r.interacting = false;
  assert.equal(r.resolveRenderGeometry(bigMesh), bigGeo);
  r.interacting = true;
  r._skipQemLod = true;
  assert.equal(r.resolveRenderGeometry(bigMesh), bigGeo);
  r._skipQemLod = false;
  r._shadingMode = 'wireframe';
  assert.equal(r.resolveRenderGeometry(bigMesh), bigGeo);
});

