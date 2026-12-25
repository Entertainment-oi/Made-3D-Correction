import test from 'node:test';
import assert from 'node:assert/strict';
import {
  Geometry,
  isGeometryPackable,
  packPositionUint16,
  packNormalSnorm,
  packColorUint8,
  packUvUint16,
  packIndexUint16,
} from '../made3d.module.js';
import {
  GL_BYTE,
  GL_SHORT,
  GL_UNSIGNED_BYTE,
  GL_UNSIGNED_SHORT,
  GL_FLOAT,
} from '../src/render/gpuGeometryPack.js';
import { GL2Resources } from '../src/render/WebGL2/GL2Resources.js';

function makeGridGeometry(seg = 24, tileUv = false) {
  const geo = new Geometry();
  const pos = [];
  const norm = [];
  const col = [];
  const uv = [];
  const idx = [];
  for (let z = 0; z <= seg; z++) {
    for (let x = 0; x <= seg; x++) {
      const u = x / seg;
      const v = z / seg;
      pos.push((u - 0.5) * 40, Math.sin(u * 4) * 3.5 + Math.cos(v * 3) * 2.0, (v - 0.5) * 40);
      const nx = Math.cos(u * 4) * 0.3;
      const nz = Math.sin(v * 3) * 0.25;
      const ny = Math.sqrt(Math.max(0.01, 1 - nx * nx - nz * nz));
      norm.push(nx, ny, nz);
      col.push(u, v, 0.5);
      uv.push(tileUv ? u * 4 : u, tileUv ? v * 4 : v);
    }
  }
  const row = seg + 1;
  for (let z = 0; z < seg; z++) {
    for (let x = 0; x < seg; x++) {
      const a = z * row + x;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  geo.setAttribute('position', new Float32Array(pos), 3);
  geo.setAttribute('normal', new Float32Array(norm), 3);
  geo.setAttribute('color', new Float32Array(col), 3);
  geo.setAttribute('uv', new Float32Array(uv), 2);
  geo.setIndex(new Uint32Array(idx));
  geo.computeBoundingBox();
  return geo;
}

function createMockGl() {
  const pointers = [];
  const uploads = [];
  const uniforms3fv = [];
  const uniforms3f = [];
  return {
    ARRAY_BUFFER: 0x8892,
    ELEMENT_ARRAY_BUFFER: 0x8893,
    STATIC_DRAW: 0x88e4,
    UNSIGNED_INT: 0x1405,
    UNSIGNED_SHORT: 0x1403,
    SHORT: 0x1402,
    BYTE: 0x1400,
    UNSIGNED_BYTE: 0x1401,
    FLOAT: 0x1406,
    pointers,
    uploads,
    uniforms3fv,
    uniforms3f,
    createVertexArray: () => ({}),
    bindVertexArray: () => {},
    deleteVertexArray: () => {},
    createBuffer: () => ({}),
    bindBuffer: () => {},
    deleteBuffer: () => {},
    enableVertexAttribArray: () => {},
    disableVertexAttribArray: () => {},
    vertexAttribPointer: (loc, size, type, normalized) => {
      pointers.push({ loc, size, type, normalized });
    },
    bufferData: (target, data) => {
      uploads.push({ target, ctor: data.constructor.name, byteLength: data.byteLength });
    },
    uniform3fv: (loc, v) => { uniforms3fv.push({ loc, v: Array.from(v) }); },
    uniform3f: (loc, x, y, z) => { uniforms3f.push({ loc, v: [x, y, z] }); },
  };
}

test('packPositionUint16 reduce 50% VRAM y reconstruye posiciones con precisión sub-milimétrica', () => {
  const geo = makeGridGeometry(20);
  const src = geo.attributes.position.array;
  const copyBefore = new Float32Array(src);
  const packed = packPositionUint16(src, geo.boundingBox);
  assert.ok(packed);
  assert.equal(packed.glType, GL_UNSIGNED_SHORT);
  assert.equal(packed.normalized, true);
  assert.equal(packed.array.byteLength, src.byteLength / 2);

  // Source CPU buffer stays completely untouched
  assert.deepEqual(src, copyBefore);

  // Round-trip accuracy via the exact shader formula: (q / 65535) * scale + offset
  let maxErr = 0;
  for (let i = 0; i < src.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const dec = (packed.array[i + k] / 65535) * packed.scale[k] + packed.offset[k];
      maxErr = Math.max(maxErr, Math.abs(dec - src[i + k]));
    }
  }
  assert.ok(maxErr < 0.001, `Expected maxErr < 0.001 on 40-unit mesh, got ${maxErr}`);
});

test('packNormalSnorm, packColorUint8, packUvUint16 y packIndexUint16 comprimen sin dañar datos ni tiling', () => {
  const geo = makeGridGeometry(20);
  const tiled = makeGridGeometry(20, true);

  const n16 = packNormalSnorm(geo.attributes.normal.array, false);
  assert.equal(n16.glType, GL_SHORT);
  assert.equal(n16.array.byteLength, geo.attributes.normal.array.byteLength / 2);

  const n8 = packNormalSnorm(geo.attributes.normal.array, true);
  assert.equal(n8.glType, GL_BYTE);
  assert.equal(n8.array.byteLength, geo.attributes.normal.array.byteLength / 4);

  const c8 = packColorUint8(geo.attributes.color.array);
  assert.equal(c8.glType, GL_UNSIGNED_BYTE);
  assert.equal(c8.array.byteLength, geo.attributes.color.array.byteLength / 4);

  const uv16 = packUvUint16(geo.attributes.uv.array);
  assert.equal(uv16.glType, GL_UNSIGNED_SHORT);
  assert.equal(uv16.array.byteLength, geo.attributes.uv.array.byteLength / 2);

  // Tiled UVs outside [0, 1] must stay untouched Float32
  assert.equal(packUvUint16(tiled.attributes.uv.array), null);

  const idx16 = packIndexUint16(geo.index.array, geo.vertexCount);
  assert.equal(idx16.glType, GL_UNSIGNED_SHORT);
  assert.equal(idx16.array.byteLength, geo.index.array.byteLength / 2);
});

test('packPositionUint16 soporta planos completamente planos (span == 0 en un eje)', () => {
  const src = new Float32Array([0, 5, 0, 10, 5, 0, 10, 5, 10, 0, 5, 10]);
  const packed = packPositionUint16(src);
  assert.ok(packed);
  assert.equal(packed.scale[1], 0);
  assert.equal(packed.offset[1], 5);
  for (let i = 0; i < src.length; i += 3) {
    const decY = (packed.array[i + 1] / 65535) * packed.scale[1] + packed.offset[1];
    assert.equal(decY, 5);
  }
});

test('GL2Resources sube geometría comprimida directamente a WebGL2 y recorta >50% de VRAM', () => {
  const gl = createMockGl();
  const renderer = {
    _frame: 1,
    gpuGeometryCompression: true,
    deviceTier: 'low',
    info: { memory: { geometries: 0, geometryBytesRaw: 0, geometryBytesGpu: 0, textures: 0, programs: 0, instanceBuffers: 0 } },
  };
  const res = new GL2Resources({ gl, renderer });
  const geo = makeGridGeometry(24); // 625 vertices >= 256 threshold
  assert.equal(isGeometryPackable(geo), true);

  const gg = res.getGeometry(geo);
  assert.ok(gg.posScale && gg.posOffset);
  assert.equal(gg.indexType, gl.UNSIGNED_SHORT);

  // Confirm hardware-normalized integer types were passed straight to WebGL2
  const byLoc = Object.fromEntries(gl.pointers.map((p) => [p.loc, p]));
  assert.equal(byLoc[0].type, GL_UNSIGNED_SHORT);
  assert.equal(byLoc[0].normalized, true);
  assert.equal(byLoc[1].type, GL_SHORT);
  assert.equal(byLoc[1].normalized, true);
  assert.equal(byLoc[2].type, GL_UNSIGNED_SHORT);
  assert.equal(byLoc[2].normalized, true);
  assert.equal(byLoc[7].type, GL_UNSIGNED_BYTE);
  assert.equal(byLoc[7].normalized, true);

  // Confirm real >50% VRAM savings tracked accurately
  const mem = renderer.info.memory;
  assert.ok(mem.geometryBytesRaw > 0);
  const ratio = mem.geometryBytesGpu / mem.geometryBytesRaw;
  assert.ok(ratio < 0.5, `Expected >50% total VRAM reduction, got ratio=${ratio.toFixed(3)}`);

  // Confirm applyPositionQuantUniforms sends scale/offset once per packed geometry
  const prog = { uPosQuantScale: 1, uPosQuantOffset: 2, _pqScaleRef: null, _pqPacked: false };
  res.applyPositionQuantUniforms(prog, gg);
  assert.equal(gl.uniforms3fv.length, 2);
  res.applyPositionQuantUniforms(prog, gg);
  assert.equal(gl.uniforms3fv.length, 2, 'Should skip redundant uniform upload for same scale ref');

  // Unpacked geometry restores identity cleanly
  res.applyPositionQuantUniforms(prog, { posScale: null, posOffset: null });
  assert.equal(gl.uniforms3f.length, 2);
  assert.deepEqual(gl.uniforms3f[0].v, [1, 1, 1]);
  assert.deepEqual(gl.uniforms3f[1].v, [0, 0, 0]);

  // Confirm disposal releases byte counts cleanly back to 0
  res.disposeGeometry(geo);
  assert.equal(mem.geometryBytesRaw, 0);
  assert.equal(mem.geometryBytesGpu, 0);
  assert.equal(GL_FLOAT, 0x1406);
});
