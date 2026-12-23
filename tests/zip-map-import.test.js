import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  buildSmartResourceIndex,
  lookupArchiveResource,
  pickBestModelFile,
  inspectArchiveFiles,
  extractZipFilesRecursive,
  isJunkArchiveEntry,
  normalizeArchivePath,
} from '../src/loaders/zipModelIndex.js';
import { ZipLoader } from '../src/loaders/ZipLoader.js';
import { OBJLoader } from '../src/loaders/OBJLoader.js';

function makeFakeZip(entries) {
  const encoder = new TextEncoder();
  const parts = [];
  const central = [];
  let offset = 0;

  for (const e of entries) {
    const nameBytes = encoder.encode(e.name);
    const data = e.data instanceof Uint8Array ? e.data : encoder.encode(e.data);
    const method = e.method ?? 0;
    const flags = e.flags ?? 0x0800;

    const local = new Uint8Array(30 + nameBytes.length);
    const ldv = new DataView(local.buffer);
    ldv.setUint32(0, 0x04034b50, true);
    ldv.setUint16(4, 20, true);
    ldv.setUint16(6, flags, true);
    ldv.setUint16(8, method, true);
    ldv.setUint32(18, data.length, true);
    ldv.setUint32(22, data.length, true);
    ldv.setUint16(26, nameBytes.length, true);
    local.set(nameBytes, 30);

    parts.push(local, data);

    const cd = new Uint8Array(46 + nameBytes.length);
    const cdv = new DataView(cd.buffer);
    cdv.setUint32(0, 0x02014b50, true);
    cdv.setUint16(4, 20, true);
    cdv.setUint16(6, 20, true);
    cdv.setUint16(8, flags, true);
    cdv.setUint16(10, method, true);
    cdv.setUint32(20, data.length, true);
    cdv.setUint32(24, data.length, true);
    cdv.setUint16(28, nameBytes.length, true);
    cdv.setUint32(42, offset, true);
    cd.set(nameBytes, 46);
    central.push(cd);

    offset += local.length + data.length;
  }

  const cdStart = offset;
  let cdSize = 0;
  for (const c of central) {
    parts.push(c);
    cdSize += c.length;
  }

  const eocd = new Uint8Array(22);
  const edv = new DataView(eocd.buffer);
  edv.setUint32(0, 0x06054b50, true);
  edv.setUint16(8, entries.length, true);
  edv.setUint16(10, entries.length, true);
  edv.setUint32(12, cdSize, true);
  edv.setUint32(16, cdStart, true);
  parts.push(eocd);

  const totalLen = parts.reduce((acc, p) => acc + p.length, 0);
  const out = new Uint8Array(totalLen);
  let pos = 0;
  for (const p of parts) {
    out.set(p, pos);
    pos += p.length;
  }
  return out;
}

function makeFile(name, relPath, bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new TextEncoder().encode(bytes);
  return {
    name,
    relativePath: relPath,
    size: u8.byteLength,
    type: '',
    async arrayBuffer() {
      return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength);
    },
    async text() {
      return new TextDecoder().decode(u8);
    },
    slice(start, end) {
      const sub = u8.slice(start, end);
      return {
        async arrayBuffer() {
          return sub.buffer.slice(sub.byteOffset, sub.byteOffset + sub.byteLength);
        },
      };
    },
  };
}

test('zipModelIndex ignora basura macOS/Windows y elige el mejor modelo principal', () => {
  assert.equal(isJunkArchiveEntry('__MACOSX/model/._scene.glb'), true);
  assert.equal(isJunkArchiveEntry('pack/._city.gltf'), true);
  assert.equal(isJunkArchiveEntry('pack/.DS_Store'), true);
  assert.equal(isJunkArchiveEntry('pack/Thumbs.db'), true);
  assert.equal(isJunkArchiveEntry('pack/city.gltf'), false);

  const files = [
    makeFile('._city.gltf', '__MACOSX/._city.gltf', 'junk'),
    makeFile('proxy.glb', 'sub/lod2_proxy.glb', 'x'.repeat(200)),
    makeFile('empty.glb', 'empty.glb', ''),
    makeFile('city.glb', 'maps/city.glb', 'x'.repeat(2000)),
    makeFile('ground.png', 'textures/ground.png', 'png'),
    makeFile('city.mtl', 'materials/city.mtl', 'newmtl mat1'),
  ];

  const info = inspectArchiveFiles(files);
  assert.equal(info.mainModel?.name, 'city.glb');
  assert.equal(info.textures.length, 1);
  assert.equal(info.materials.length, 1);
  assert.equal(info.extras.some((f) => f.name === 'ground.png'), true);
  assert.equal(info.files.some((f) => f.name === '._city.gltf'), false);
});

test('lookupArchiveResource resuelve rutas relativas, mayúsculas, Windows, sufijos y extensiones de textura', () => {
  assert.equal(normalizeArchivePath('C:\\Users\\Dev\\Desktop\\textures\\wall.png'), 'Users/Dev/Desktop/textures/wall.png');

  const files = [
    makeFile('map.gltf', 'source/map.gltf', '{}'),
    makeFile('ground.png', 'assets/textures/ground.png', 'img1'),
    makeFile('wall.jpg', 'assets/Textures/Wall_Diffuse.JPG', 'img2'),
    makeFile('hero.bin', 'source/data/hero.bin', 'bin'),
  ];
  const index = buildSmartResourceIndex(files, files[0]);

  assert.equal(lookupArchiveResource(index, '../assets/textures/ground.png')?.name, 'ground.png');
  assert.equal(lookupArchiveResource(index, 'textures/wall_diffuse.jpg')?.name, 'wall.jpg');
  assert.equal(lookupArchiveResource(index, 'C:\\Export\\textures\\ground.tga', { preferTexture: true })?.name, 'ground.png');
  assert.equal(lookupArchiveResource(index, 'data/hero.bin')?.name, 'hero.bin');
  assert.equal(lookupArchiveResource(index, '100%_bad_uri/ground.png')?.name, 'ground.png');
});

test('extractZipFilesRecursive descomprime ZIP anidados y tolera entradas cifradas/corruptas', async () => {
  const innerTexZip = makeFakeZip([
    { name: 'textures/albedo.png', data: new Uint8Array([137, 80, 78, 71]) },
    { name: 'textures/normal.png', data: new Uint8Array([137, 80, 78, 71]) },
  ]);

  const outerZip = makeFakeZip([
    { name: 'pack/._scene.glb', data: 'appledouble' },
    { name: 'pack/secret.txt', data: 'encrypted', flags: 0x0001 },
    { name: 'pack/source/scene.obj', data: 'v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n' },
    { name: 'pack/textures.zip', data: innerTexZip },
  ]);

  const warnings = [];
  const extracted = await extractZipFilesRecursive(
    [makeFile('map.zip', 'map.zip', outerZip)],
    ZipLoader,
    { maxDepth: 2, warnings }
  );

  const info = inspectArchiveFiles(extracted);
  assert.equal(info.mainModel?.name, 'scene.obj');
  assert.equal(info.textures.length, 2);
  assert.equal(warnings.length, 1);
});

test('OBJLoader encuentra MTL en otra carpeta del ZIP aunque el OBJ no lo referencie exactamente', async () => {
  const objFile = makeFile('map.obj', 'models/map.obj', 'mtllib missing_ref.mtl\nv 0 0 0\nv 1 0 0\nv 0 1 0\nusemtl GroundMat\nf 1 2 3\n');
  const mtlFile = makeFile('map.mtl', 'materials/map.mtl', 'newmtl GroundMat\nKd 0.2 0.8 0.3\n');
  const loader = new OBJLoader();
  const root = await loader.loadFile(objFile, [mtlFile]);
  assert.ok(root);
  let foundMat = null;
  root.traverse((n) => {
    if (n.isMesh && n.material?.name === 'GroundMat') foundMat = n.material;
  });
  assert.ok(foundMat, 'debe enlazar el material GroundMat desde el .mtl en otra carpeta');
});

test('El menú de 2.5s incluye "Importar mapa" conectado a handleModelFiles({ asMap: true })', () => {
  const html = fs.readFileSync('studio.html', 'utf8');
  const domJs = fs.readFileSync('editor/dom.js', 'utf8');
  const menuJs = fs.readFileSync('editor/ui/viewportMenu.js', 'utf8');
  const ioJs = fs.readFileSync('editor/ioActions.js', 'utf8');
  const css = fs.readFileSync('styles/animation-and-modals.css', 'utf8');

  assert.match(html, /id="btn-ctx-import-map"/);
  assert.match(html, /Importar mapa/);
  assert.match(html, /id="map-file-input"/);
  assert.match(domJs, /mapFileInput:\s*'map-file-input'/);
  assert.match(domJs, /btnCtxImportMap:\s*'btn-ctx-import-map'/);
  assert.match(menuJs, /handleModelFiles\(files,\s*\{\s*asMap:\s*true\s*\}\)/);
  assert.match(ioJs, /function adaptImportedMap\(root\)/);
  assert.match(css, /#btn-ctx-import-map/);
});
