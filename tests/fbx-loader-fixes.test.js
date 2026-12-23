import test from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';

import { FBXLoader } from '../src/loaders/FBXLoader.js';

function buildBinaryFbx(nodes, version = 7400) {
  const parts = [];
  const pushBytes = (b) => parts.push(Buffer.from(b));

  const header = Buffer.alloc(27);
  header.write('Kaydara FBX Binary  \x00', 0, 'latin1');
  header[21] = 0x1a;
  header[22] = 0x00;
  header.writeUInt32LE(version, 23);
  pushBytes(header);

  let cursor = header.length;

  const encodeProp = (p) => {
    if (p.type === 'L') {
      const b = Buffer.alloc(9);
      b[0] = 'L'.charCodeAt(0);
      b.writeBigInt64LE(BigInt(p.value), 1);
      return b;
    }
    if (p.type === 'I') {
      const b = Buffer.alloc(5);
      b[0] = 'I'.charCodeAt(0);
      b.writeInt32LE(p.value, 1);
      return b;
    }
    if (p.type === 'D') {
      const b = Buffer.alloc(9);
      b[0] = 'D'.charCodeAt(0);
      b.writeDoubleLE(p.value, 1);
      return b;
    }
    if (p.type === 'S') {
      const str = Buffer.from(p.value, 'utf8');
      const b = Buffer.alloc(5 + str.length);
      b[0] = 'S'.charCodeAt(0);
      b.writeUInt32LE(str.length, 1);
      str.copy(b, 5);
      return b;
    }
    if (p.type === 'X') {
      // Unknown property type extension
      const b = Buffer.alloc(5);
      b[0] = 'X'.charCodeAt(0);
      b.writeUInt32LE(0x12345678, 1);
      return b;
    }
    if (p.type === 'd' || p.type === 'i') {
      const raw = p.type === 'd'
        ? Buffer.from(new Float64Array(p.value).buffer)
        : Buffer.from(new Int32Array(p.value).buffer);
      const encoding = p.compress ? 1 : 0;
      const payload = p.compress ? zlib.deflateSync(raw) : raw;
      const b = Buffer.alloc(13 + payload.length);
      b[0] = p.type.charCodeAt(0);
      b.writeUInt32LE(p.value.length, 1);
      b.writeUInt32LE(encoding, 5);
      b.writeUInt32LE(payload.length, 9);
      payload.copy(b, 13);
      return b;
    }
    throw new Error(`Unsupported prop type: ${p.type}`);
  };

  const writeNode = (node) => {
    const startOffset = cursor;
    const nameBuf = Buffer.from(node.name, 'utf8');
    const propBufs = (node.props || []).map(encodeProp);
    const propsBytes = Buffer.concat(propBufs);
    const headerBuf = Buffer.alloc(13 + nameBuf.length);
    const isEndSentinel = false;
    assert.equal(isEndSentinel, false);

    // Reserve header space, update endOffset after children
    parts.push(headerBuf);
    cursor += headerBuf.length;
    nameBuf.copy(headerBuf, 13);

    parts.push(propsBytes);
    cursor += propsBytes.length;

    if (node.children && node.children.length > 0) {
      for (const ch of node.children) writeNode(ch);
      const nullEnd = Buffer.alloc(13);
      parts.push(nullEnd);
      cursor += nullEnd.length;
    }

    headerBuf.writeUInt32LE(cursor, 0);
    headerBuf.writeUInt32LE((node.props || []).length, 4);
    headerBuf.writeUInt32LE(propsBytes.length, 8);
    headerBuf.writeUInt8(nameBuf.length, 12);
    void startOffset;
  };

  for (const n of nodes) writeNode(n);
  const eof = Buffer.alloc(13);
  parts.push(eof);

  const combined = Buffer.concat(parts);
  return combined.buffer.slice(combined.byteOffset, combined.byteOffset + combined.byteLength);
}

test('FBX binario preserva IDs de 64 bits sin colisiones y es serializable a JSON', async () => {
  // Estos IDs se redondean al MISMO número en IEEE-754 float64!
  const GEO_ID = 9007199254740992n; // 2^53
  const MODEL_ID = 9007199254740993n; // 2^53 + 1 -> redondea a 2^53
  const MAT_ID = 9007199254740996n; // 2^53 + 4

  assert.equal(Number(GEO_ID), Number(MODEL_ID), 'Precondición: los IDs deben colisionar en float64');

  const buf = buildBinaryFbx([
    {
      name: 'Objects',
      children: [
        {
          name: 'Geometry',
          props: [
            { type: 'L', value: GEO_ID },
            { type: 'S', value: 'Geo64\x00\x01Geometry' },
            { type: 'S', value: 'Mesh' },
          ],
          children: [
            { name: 'Vertices', props: [{ type: 'd', value: [0, 0, 0, 2, 0, 0, 0, 2, 0], compress: true }] },
            { name: 'PolygonVertexIndex', props: [{ type: 'i', value: [0, 1, -3], compress: true }] },
          ],
        },
        {
          name: 'Model',
          props: [
            { type: 'L', value: MODEL_ID },
            { type: 'S', value: 'Malla64\x00\x01Model' },
            { type: 'S', value: 'Mesh' },
          ],
        },
        {
          name: 'Material',
          props: [
            { type: 'L', value: MAT_ID },
            { type: 'S', value: 'Mat64\x00\x01Material' },
            { type: 'S', value: '' },
          ],
          children: [
            {
              name: 'Properties70',
              children: [
                {
                  name: 'P',
                  props: [
                    { type: 'S', value: 'DiffuseColor' },
                    { type: 'S', value: 'Color' },
                    { type: 'S', value: '' },
                    { type: 'S', value: 'A' },
                    { type: 'D', value: 0.1 },
                    { type: 'D', value: 0.8 },
                    { type: 'D', value: 0.2 },
                  ],
                },
              ],
            },
          ],
        },
      ],
    },
    {
      name: 'Connections',
      children: [
        { name: 'C', props: [{ type: 'S', value: 'OO' }, { type: 'L', value: GEO_ID }, { type: 'L', value: MODEL_ID }] },
        { name: 'C', props: [{ type: 'S', value: 'OO' }, { type: 'L', value: MAT_ID }, { type: 'L', value: MODEL_ID }] },
        { name: 'C', props: [{ type: 'S', value: 'OO' }, { type: 'L', value: MODEL_ID }, { type: 'L', value: 0 }] },
      ],
    },
  ]);

  const res = await new FBXLoader({ autoScale: false }).parse(buf);
  let mesh = null;
  res.scene.traverse((o) => { if (o.isMesh) mesh = o; });
  assert.ok(mesh, 'Debe resolver malla con IDs de 64 bits sin colisiones');
  assert.equal(mesh.name, 'Malla64');
  assert.equal(mesh.userData.fbxId, MODEL_ID.toString());
  assert.doesNotThrow(() => JSON.stringify(mesh.userData));
  assert.ok(mesh.material.color.g > 0.7, 'Debe conectar el material con ID de 64 bits');
});

test('FBX no vuelve invisibles materiales con TransparencyFactor=1 sin TransparentColor real', async () => {
  const buf = buildBinaryFbx([
    {
      name: 'Objects',
      children: [
        {
          name: 'Geometry',
          props: [{ type: 'L', value: 1 }, { type: 'S', value: 'G\x00\x01Geometry' }, { type: 'S', value: 'Mesh' }],
          children: [
            { name: 'Vertices', props: [{ type: 'd', value: [0, 0, 0, 1, 0, 0, 0, 1, 0], compress: false }] },
            { name: 'PolygonVertexIndex', props: [{ type: 'i', value: [0, 1, -3], compress: false }] },
          ],
        },
        {
          name: 'Model',
          props: [{ type: 'L', value: 2 }, { type: 'S', value: 'Opaco\x00\x01Model' }, { type: 'S', value: 'Mesh' }],
        },
        {
          name: 'Material',
          props: [{ type: 'L', value: 3 }, { type: 'S', value: 'MatOpacoZeroTC\x00\x01Material' }, { type: 'S', value: '' }],
          children: [
            {
              name: 'Properties70',
              children: [
                { name: 'P', props: [{ type: 'S', value: 'TransparencyFactor' }, { type: 'S', value: 'Number' }, { type: 'S', value: '' }, { type: 'S', value: 'A' }, { type: 'D', value: 1 }] },
                { name: 'P', props: [{ type: 'S', value: 'TransparentColor' }, { type: 'S', value: 'Color' }, { type: 'S', value: '' }, { type: 'S', value: 'A' }, { type: 'D', value: 0 }, { type: 'D', value: 0 }, { type: 'D', value: 0 }] },
              ],
            },
          ],
        },
        {
          name: 'Material',
          props: [{ type: 'L', value: 4 }, { type: 'S', value: 'MatOpacoSinTC\x00\x01Material' }, { type: 'S', value: '' }],
          children: [
            {
              name: 'Properties70',
              children: [
                { name: 'P', props: [{ type: 'S', value: 'TransparencyFactor' }, { type: 'S', value: 'Number' }, { type: 'S', value: '' }, { type: 'S', value: 'A' }, { type: 'D', value: 1 }] },
              ],
            },
          ],
        },
        {
          name: 'Material',
          props: [{ type: 'L', value: 5 }, { type: 'S', value: 'MatCristal\x00\x01Material' }, { type: 'S', value: '' }],
          children: [
            {
              name: 'Properties70',
              children: [
                { name: 'P', props: [{ type: 'S', value: 'TransparencyFactor' }, { type: 'S', value: 'Number' }, { type: 'S', value: '' }, { type: 'S', value: 'A' }, { type: 'D', value: 0.6 }] },
                { name: 'P', props: [{ type: 'S', value: 'TransparentColor' }, { type: 'S', value: 'Color' }, { type: 'S', value: '' }, { type: 'S', value: 'A' }, { type: 'D', value: 1 }, { type: 'D', value: 1 }, { type: 'D', value: 1 }] },
              ],
            },
          ],
        },
        // Nodo con tipo de propiedad desconocido para comprobar resiliencia
        {
          name: 'CustomMeta',
          props: [{ type: 'X', value: 1 }],
        },
      ],
    },
    {
      name: 'Connections',
      children: [
        { name: 'C', props: [{ type: 'S', value: 'OO' }, { type: 'L', value: 1 }, { type: 'L', value: 2 }] },
        { name: 'C', props: [{ type: 'S', value: 'OO' }, { type: 'L', value: 3 }, { type: 'L', value: 2 }] },
        { name: 'C', props: [{ type: 'S', value: 'OO' }, { type: 'L', value: 2 }, { type: 'L', value: 0 }] },
      ],
    },
  ]);

  const res = await new FBXLoader({ autoScale: false }).parse(buf);
  const byName = new Map(res.materials.map((m) => [m.name, m]));
  assert.equal(byName.get('MatOpacoZeroTC').opacity, 1);
  assert.equal(byName.get('MatOpacoZeroTC').transparent, false);
  assert.equal(byName.get('MatOpacoSinTC').opacity, 1);
  assert.equal(byName.get('MatOpacoSinTC').transparent, false);
  assert.ok(Math.abs(byName.get('MatCristal').opacity - 0.4) < 1e-4);
  assert.equal(byName.get('MatCristal').transparent, true);
});

test('FBX ASCII 6.x con IDs de texto, geometría en Model, rutas Windows y BOM funciona', async () => {
  const fbx6 = `\uFEFF; FBX 6.1.0 project file
FBXHeaderExtension:  {
  FBXVersion: 6100
}
Objects:  {
  Model: "Model::CuboLegacy", "Mesh" {
    Vertices: 0,0,0, 1,0,0, 1,1,0, 0,1,0
    PolygonVertexIndex: 0,1,2,-4
    Properties60:  {
      Property: "Lcl Translation", "Lcl Translation", "A+", 4,5,6
    }
  }
  Material: "Material::Madera", "" {
    Properties60:  {
      Property: "DiffuseColor", "Color", "A+", 0.6,0.4,0.2
    }
  }
  Texture: "Texture::MaderaTex", "" {
    FileName: "C:\\textures\\madera.png"
    RelativeFilename: "textures\\madera.png"
  }
}
Connections:  {
  Connect: "OO", "Model::CuboLegacy", "Model::Scene"
  Connect: "OO", "Material::Madera", "Model::CuboLegacy"
}
`;

  const pngBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const texFile = {
    name: 'madera.png',
    webkitRelativePath: 'textures/madera.png',
    type: 'image/png',
    size: pngBytes.byteLength,
    async arrayBuffer() { return pngBytes.buffer.slice(0); },
  };
  const fbxFile = {
    name: 'legacy.fbx',
    size: Buffer.byteLength(fbx6, 'utf8'),
    async arrayBuffer() {
      const b = Buffer.from(fbx6, 'utf8');
      return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
    },
  };

  const prevImage = globalThis.Image;
  globalThis.Image = class MockImage {
    constructor() { this.naturalWidth = 1; this.naturalHeight = 1; }
    set src(v) { this._src = v; if (this.onload) this.onload(); }
    get src() { return this._src || ''; }
  };
  try {
    const res = await new FBXLoader({ autoScale: false }).loadFile(fbxFile, [texFile]);
    let mesh = null;
    res.scene.traverse((o) => { if (o.isMesh) mesh = o; });
    assert.ok(mesh, 'Debe importar geometría embebida en Model FBX 6.x');
    assert.equal(mesh.name, 'CuboLegacy');
    assert.equal(mesh.position.x, 4);
    assert.equal(mesh.geometry.attributes.position.count, 6);
    assert.equal(res.materials.length, 1);
    assert.equal(res.materials[0].name, 'Madera');
    assert.equal(res.textures.length, 1, 'Debe resolver ruta Windows con barras invertidas sin corromperla');
  } finally {
    if (prevImage === undefined) delete globalThis.Image;
    else globalThis.Image = prevImage;
  }
});

test('FBX ASCII con IDs de 64 bits no colisiona y FBX vacío lanza error claro', async () => {
  const ascii64 = `; FBX 7.4.0 project file
Objects:  {
  Geometry: 9007199254740993, "Geometry::G64", "Mesh" {
    Vertices: *9 { a: 0,0,0, 1,0,0, 0,1,0 }
    PolygonVertexIndex: *3 { a: 0,1,-3 }
  }
  Model: 9007199254740994, "Model::M64", "Mesh" {}
}
Connections:  {
  C: "OO", 9007199254740993, 9007199254740994
  C: "OO", 9007199254740994, 0
}
`;
  const res = await new FBXLoader({ autoScale: false }).parse(ascii64);
  let mesh = null;
  res.scene.traverse((o) => { if (o.isMesh) mesh = o; });
  assert.ok(mesh, 'Debe importar FBX ASCII con IDs de 64 bits');
  assert.equal(mesh.name, 'M64');

  await assert.rejects(
    () => new FBXLoader({ autoScale: false }).parse('; FBX 7.4.0\nObjects: {}\nConnections: {}\n'),
    /no contiene geometría compatible/i
  );
});
