import test from 'node:test';
import assert from 'node:assert/strict';

import { GLTFLoader } from '../src/loaders/GLTFLoader.js';
import { openGlbRangeReader } from '../src/loaders/stream/glbStream.js';

function buildGlb(jsonObj, binBytes = new Uint8Array(0), { declaredLength = null, jsonPrefix = '', jsonSuffix = '' } = {}) {
  const jsonText = jsonPrefix + JSON.stringify(jsonObj) + jsonSuffix;
  const rawJson = new TextEncoder().encode(jsonText);
  const jsonPad = (4 - (rawJson.byteLength % 4)) % 4;
  const jsonChunkLen = rawJson.byteLength + jsonPad;

  const binPad = (4 - (binBytes.byteLength % 4)) % 4;
  const binChunkLen = binBytes.byteLength + binPad;
  const hasBin = binBytes.byteLength > 0;

  const totalSize = 12 + 8 + jsonChunkLen + (hasBin ? 8 + binChunkLen : 0);
  const out = new Uint8Array(totalSize);
  const dv = new DataView(out.buffer);

  dv.setUint32(0, 0x46546c67, true); // 'glTF'
  dv.setUint32(4, 2, true);
  dv.setUint32(8, declaredLength !== null ? declaredLength : totalSize, true);

  let off = 12;
  dv.setUint32(off, jsonChunkLen, true);
  dv.setUint32(off + 4, 0x4e4f534a, true); // 'JSON'
  off += 8;
  out.set(rawJson, off);
  for (let i = 0; i < jsonPad; i++) out[off + rawJson.byteLength + i] = 0x20;
  off += jsonChunkLen;

  if (hasBin) {
    dv.setUint32(off, binChunkLen, true);
    dv.setUint32(off + 4, 0x004e4942, true); // 'BIN\0'
    off += 8;
    out.set(binBytes, off);
  }

  return out.buffer;
}

test('GLB con longitud de cabecera 0, BOM y relleno NUL en JSON carga correctamente', async () => {
  const positions = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]);
  const bin = new Uint8Array(positions.buffer);
  const gltf = {
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name: 'Tri' }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3' }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: bin.byteLength }],
    buffers: [{ byteLength: bin.byteLength }],
  };

  const buf = buildGlb(gltf, bin, {
    declaredLength: 0,
    jsonPrefix: '\uFEFF',
    jsonSuffix: '\0\0\0',
  });

  const res = await new GLTFLoader({ autoScale: false }).parse(buf);
  let mesh = null;
  res.scene.traverse((o) => { if (o.isMesh) mesh = o; });
  assert.ok(mesh, 'Debe importar el GLB aunque tenga header length=0, BOM y NUL');
  assert.equal(mesh.geometry.attributes.position.count, 3);

  // También verificar openGlbRangeReader (ruta MegaStream) con BOM y NUL
  const mockFile = {
    size: buf.byteLength,
    slice(start, end, type = '') {
      const sliced = buf.slice(start, end);
      return {
        size: sliced.byteLength,
        type,
        async arrayBuffer() { return sliced; },
      };
    },
  };
  const reader = await openGlbRangeReader(mockFile);
  assert.equal(reader.json.asset.version, '2.0');
  assert.equal(reader.json.nodes[0].name, 'Tri');
});

test('GLB tolera byteLength omitido, referencias fuera de rango e imagen embebida corrupta', async () => {
  const positions = new Float32Array([0, 0, 0, 2, 0, 0, 0, 2, 0]);
  const badImg = new Uint8Array([0x01, 0x02, 0x03, 0x04, 0x05]);
  const bin = new Uint8Array(positions.byteLength + badImg.byteLength);
  bin.set(new Uint8Array(positions.buffer), 0);
  bin.set(badImg, positions.byteLength);

  const gltf = {
    asset: { version: '2.0' },
    scene: 99, // fuera de rango -> debe usar scenes[0]
    scenes: [{ nodes: [0, 77] }], // 77 no existe
    nodes: [{ mesh: 0, children: [88] }], // 88 no existe
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, material: 0 }] }],
    materials: [{ name: 'MatImgRota', pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }],
    textures: [{ source: 0, sampler: 5 }], // sampler 5 no existe
    images: [{ bufferView: 1, mimeType: 'image/png' }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3' }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: positions.byteLength },
      { buffer: 0, byteOffset: positions.byteLength }, // byteLength omitido
    ],
    buffers: [{ byteLength: bin.byteLength }],
  };

  const prevCib = globalThis.createImageBitmap;
  const prevImg = globalThis.Image;
  globalThis.createImageBitmap = async () => { throw new Error('Invalid image'); };
  delete globalThis.Image;

  try {
    const buf = buildGlb(gltf, bin);
    const res = await new GLTFLoader({ autoScale: false }).parse(buf);
    let mesh = null;
    res.scene.traverse((o) => { if (o.isMesh) mesh = o; });
    assert.ok(mesh, 'El GLB debe cargar la geometría aunque la imagen falle');
    assert.equal(mesh.material.name, 'MatImgRota');
    assert.equal(mesh.material.map, null);
  } finally {
    if (prevCib === undefined) delete globalThis.createImageBitmap;
    else globalThis.createImageBitmap = prevCib;
    if (prevImg !== undefined) globalThis.Image = prevImg;
  }
});

test('GLTF con data URI no depende de fetch()', async () => {
  const positions = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]);
  const b64 = Buffer.from(positions.buffer).toString('base64');
  const gltf = {
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3' }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: positions.byteLength }],
    buffers: [{ uri: `data:application/octet-stream;base64,${b64}`, byteLength: positions.byteLength }],
  };

  const prevFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error('CSP blocked fetch'); };
  try {
    const res = await new GLTFLoader({ autoScale: false }).parse(JSON.stringify(gltf));
    let mesh = null;
    res.scene.traverse((o) => { if (o.isMesh) mesh = o; });
    assert.ok(mesh, 'Debe decodificar data URI sin llamar a fetch');
    assert.equal(mesh.geometry.attributes.position.count, 3);
  } finally {
    globalThis.fetch = prevFetch;
  }
});

test('editor/ioActions.js pasa maxTextureDim: maxTexDim sin ReferenceError al importar GLB', async () => {
  const fs = await import('node:fs/promises');
  const src = await fs.readFile(new URL('../editor/ioActions.js', import.meta.url), 'utf8');
  assert.match(src, /const maxTexDim\s*=/);
  assert.match(src, /maxTextureDim\s*:\s*maxTexDim/);
  assert.doesNotMatch(src, /loader\.loadFile\([^)]*\{\s*onProgress:\s*mapLoad,\s*maxTextureDim\s*,/);
});
