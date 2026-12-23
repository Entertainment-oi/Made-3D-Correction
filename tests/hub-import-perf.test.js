import test from 'node:test';
import assert from 'node:assert/strict';

import { GLTFLoader } from '../src/loaders/GLTFLoader.js';
import { Texture } from '../src/textures/Texture.js';
import { Mesh } from '../src/objects/Mesh.js';
import { Geometry } from '../src/geometry/Geometry.js';
import { BufferAttribute } from '../src/geometry/BufferAttribute.js';
import { StandardMaterial } from '../src/materials/BuiltinMaterials.js';
import {
  prewarmSceneTextureCache,
  serializeTexturePool,
} from '../editor/project/serializer/textures.js';
import { buildProjectFromModelFiles } from '../editor/project/serializer/templates.js';

// Minimal 1x1 JPEG-like header bytes (SOI + APP0 + EOI) for MIME/blob preservation testing
const TINY_JPEG = new Uint8Array([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
  0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00, 0xff, 0xd9,
]);

// Minimal 1x1 PNG
const TINY_PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4, 0x89,
  0x00, 0x00, 0x00, 0x0a, 0x49, 0x44, 0x41, 0x54,
  0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00, 0x05, 0x00, 0x01,
  0x0d, 0x0a, 0x2d, 0xb4,
  0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
]);

function makeGlb(jsonObj, binBytes) {
  const jsonBytes = new TextEncoder().encode(JSON.stringify(jsonObj));
  const jsonPad = (4 - (jsonBytes.byteLength % 4)) % 4;
  const binPad = (4 - (binBytes.byteLength % 4)) % 4;
  const totalLen = 12 + 8 + jsonBytes.byteLength + jsonPad + 8 + binBytes.byteLength + binPad;
  const out = new Uint8Array(totalLen);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, 0x46546c67, true);
  dv.setUint32(4, 2, true);
  dv.setUint32(8, totalLen, true);
  let off = 12;
  dv.setUint32(off, jsonBytes.byteLength + jsonPad, true);
  dv.setUint32(off + 4, 0x4e4f534a, true);
  off += 8;
  out.set(jsonBytes, off);
  out.fill(0x20, off + jsonBytes.byteLength, off + jsonBytes.byteLength + jsonPad);
  off += jsonBytes.byteLength + jsonPad;
  dv.setUint32(off, binBytes.byteLength + binPad, true);
  dv.setUint32(off + 4, 0x004e4942, true);
  off += 8;
  out.set(binBytes, off);
  return out;
}

function buildTexturedTriangleGlb(imgBytes, mimeType = 'image/png') {
  const pos = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]);
  const uv = new Float32Array([0, 0, 1, 0, 0, 1]);
  const posBytes = new Uint8Array(pos.buffer);
  const uvBytes = new Uint8Array(uv.buffer);
  const imgOff = posBytes.byteLength + uvBytes.byteLength;
  const bin = new Uint8Array(imgOff + imgBytes.byteLength);
  bin.set(posBytes, 0);
  bin.set(uvBytes, posBytes.byteLength);
  bin.set(imgBytes, imgOff);

  const gltf = {
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name: 'Tri' }],
    buffers: [{ byteLength: bin.byteLength }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: posBytes.byteLength },
      { buffer: 0, byteOffset: posBytes.byteLength, byteLength: uvBytes.byteLength },
      { buffer: 0, byteOffset: imgOff, byteLength: imgBytes.byteLength },
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 1, 0] },
      { bufferView: 1, componentType: 5126, count: 3, type: 'VEC2' },
    ],
    images: [{ bufferView: 2, mimeType, name: 'tex0' }],
    textures: [{ source: 0, name: 'tex0' }],
    materials: [{
      name: 'Mat',
      pbrMetallicRoughness: {
        baseColorTexture: { index: 0 },
      },
    }],
    meshes: [{
      primitives: [{
        attributes: { POSITION: 0, TEXCOORD_0: 1 },
        material: 0,
      }],
    }],
  };
  return makeGlb(gltf, bin);
}

test('GLTFLoader solo preserva _sourceBlob cuando preserveSourceBlobs está activo', async () => {
  const prevCib = globalThis.createImageBitmap;
  globalThis.createImageBitmap = async () => ({ width: 512, height: 512, close() {} });
  try {
    const glb = buildTexturedTriangleGlb(TINY_JPEG, 'image/jpeg');
    const loader = new GLTFLoader();

    const defaultRes = await loader.parse(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength), '', null, {
      maxTextureDim: 1024,
    });
    let defaultTex = null;
    defaultRes.scene.traverse((n) => {
      if (n.isMesh && n.material?.map) defaultTex = n.material.map;
    });
    assert.ok(defaultTex, 'debe existir textura');
    assert.equal(defaultTex._sourceBlob, undefined, 'no debe retener blob por defecto en el editor');

    const fastRes = await loader.parse(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength), '', null, {
      maxTextureDim: 1024,
      preserveSourceBlobs: true,
    });
    let fastTex = null;
    fastRes.scene.traverse((n) => {
      if (n.isMesh && n.material?.map) fastTex = n.material.map;
    });
    assert.ok(fastTex?._sourceBlob instanceof Blob, 'debe retener _sourceBlob con preserveSourceBlobs');
    assert.equal(fastTex._sourceBlob.type, 'image/jpeg');
    assert.equal(fastTex._sourceBlobMaxDim, 1024);

    const cloned = fastTex.clone();
    assert.equal(cloned._sourceBlob, fastTex._sourceBlob, 'Texture.clone debe preservar _sourceBlob');
    assert.equal(cloned._sourceBlobMaxDim, 1024, 'Texture.clone debe preservar _sourceBlobMaxDim');
  } finally {
    globalThis.createImageBitmap = prevCib;
  }
});

test('prewarmSceneTextureCache serializa _sourceBlob sin tocar canvas y libera la referencia', async () => {
  const prevDoc = globalThis.document;
  let canvasCreated = 0;
  globalThis.document = {
    createElement(tag) {
      if (tag === 'canvas') canvasCreated++;
      return {
        width: 0,
        height: 0,
        getContext() { return null; },
      };
    },
  };
  try {
    const sharedBlob = new Blob([TINY_JPEG], { type: 'image/jpeg' });
    const texA = new Texture({ width: 512, height: 512 }, { name: 'albedo' });
    texA._sourceBlob = sharedBlob;
    texA._sourceBlobMaxDim = 2048;

    const texB = new Texture({ width: 512, height: 512 }, { name: 'orm' });
    texB._sourceBlob = sharedBlob;
    texB._sourceBlobMaxDim = 2048;

    const geo = new Geometry();
    geo.attributes.position = new BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), 3);
    const mesh = new Mesh(geo, new StandardMaterial({ map: texA, roughnessMap: texB }));

    const progressUpdates = [];
    await prewarmSceneTextureCache({
      sceneStore: { userObjects: [mesh], animations: [] },
      maxTextureDim: 2048,
      onProgress: (r, msg) => progressUpdates.push({ r, msg }),
    });

    assert.equal(canvasCreated, 0, 'no debe crear canvas cuando existe _sourceBlob válido');
    assert.equal(texA._sourceBlob, undefined, 'debe liberar _sourceBlob tras cachear');
    assert.equal(texB._sourceBlob, undefined, 'debe liberar _sourceBlob tras cachear');
    assert.ok(progressUpdates.length >= 1, 'debe reportar progreso');

    const pool = [];
    const texMap = new WeakMap();
    const idxA = serializeTexturePool(pool, texMap, texA);
    assert.equal(idxA, 0);
    assert.ok(pool[0].dataUrl?.startsWith('data:image/jpeg;base64,'), 'debe preservar el MIME image/jpeg original');
  } finally {
    globalThis.document = prevDoc;
  }
});

test('buildProjectFromModelFiles conserva textura embebida sin re-codificar por canvas', async () => {
  const prevCib = globalThis.createImageBitmap;
  const prevDoc = globalThis.document;
  let canvasCreated = 0;

  globalThis.createImageBitmap = async () => ({ width: 1, height: 1, close() {} });
  globalThis.document = {
    createElement(tag) {
      if (tag === 'canvas') canvasCreated++;
      return {
        width: 0,
        height: 0,
        getContext() { return null; },
      };
    },
  };

  try {
    const glb = buildTexturedTriangleGlb(TINY_PNG, 'image/png');
    const file = new File([glb], 'heavy_sample.glb', { type: 'model/gltf-binary' });
    const built = await buildProjectFromModelFiles([file]);

    assert.equal(built.name, 'heavy_sample');
    assert.ok(Array.isArray(built.sceneData?.textures) && built.sceneData.textures.length === 1);
    assert.ok(
      built.sceneData.textures[0].dataUrl?.startsWith('data:image/png;base64,'),
      'debe serializar la textura embebida preservando su MIME original'
    );
    // El único canvas posible es el del intento de miniatura WebGL2 (que retorna null sin DOM real).
    assert.ok(canvasCreated <= 1, `no debe re-codificar texturas por canvas (canvas creados: ${canvasCreated})`);
  } finally {
    globalThis.createImageBitmap = prevCib;
    globalThis.document = prevDoc;
  }
});
