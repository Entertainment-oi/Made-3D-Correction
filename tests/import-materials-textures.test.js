import test from 'node:test';
import assert from 'node:assert/strict';
import { BoxGeometry, Mesh, Object3D, StandardMaterial, Texture } from '../made3d.module.js';
import { OBJLoader, FBXLoader } from '../src/modules/loaders.js';
import { sceneStore } from '../editor/store.js';
import {
  enablePbrForMappedMaterial,
  indexImportedModelMaterialsAndTextures,
} from '../editor/ui/inspector/materialLibrary.js';

function resetStore() {
  sceneStore.userObjects = [];
  sceneStore.selected = null;
  sceneStore.selectedList = [];
  sceneStore.defaultMaterial = null;
  sceneStore.materials = [];
  sceneStore.importedTextures = [];
  sceneStore.paintTextures = [];
  sceneStore.materialCounter = 0;
}

// Una textura "en memoria" (como las ImageBitmap de glTF): no tiene `src`, solo un objeto de imagen propio.
const fakeImage = () => ({ width: 8, height: 8 });
const makeTex = (opts = {}) => new Texture(opts.image || fakeImage(), { width: 8, height: 8, ...opts });

test('Importar: materiales con el mismo color pero distinta textura NO se fusionan en uno solo', async () => {
  resetStore();
  const root = new Object3D();
  const skin = new StandardMaterial({ color: 0xffffff, map: makeTex() });
  const cloth = new StandardMaterial({ color: 0xffffff, map: makeTex() });
  const a = new Mesh(new BoxGeometry(1, 1, 1), skin);
  const b = new Mesh(new BoxGeometry(1, 1, 1), cloth);
  root.add(a, b);

  const res = await indexImportedModelMaterialsAndTextures(root, { modelName: 'Personaje.glb' });

  assert.notEqual(a.material, b.material, 'cada material con su textura debe seguir separado');
  assert.equal(a.material.map, skin.map);
  assert.equal(b.material.map, cloth.map);
  assert.equal(res.materials.length, 2);
  resetStore();
});

test('Importar: materiales con nombre propio distinto se conservan aunque se vean igual', async () => {
  resetStore();
  const root = new Object3D();
  const m1 = new StandardMaterial({ color: 0xcccccc });
  m1.name = 'Camisa';
  const m2 = new StandardMaterial({ color: 0xcccccc });
  m2.name = 'Pantalon';
  const a = new Mesh(new BoxGeometry(1, 1, 1), m1);
  const b = new Mesh(new BoxGeometry(1, 1, 1), m2);
  root.add(a, b);

  await indexImportedModelMaterialsAndTextures(root, { modelName: 'Ropa.fbx' });

  assert.notEqual(a.material, b.material);
  assert.equal(a.material.name, 'Camisa');
  assert.equal(b.material.name, 'Pantalon');
  resetStore();
});

test('Importar: texturas con el mismo nombre y tamaño pero imágenes distintas no se unifican', async () => {
  resetStore();
  const root = new Object3D();
  const t1 = makeTex({ name: 'Texture' });
  const t2 = makeTex({ name: 'Texture' });
  t1.name = 'Texture';
  t2.name = 'Texture';
  const m1 = new StandardMaterial({ map: t1 });
  const m2 = new StandardMaterial({ map: t2 });
  m1.name = 'A';
  m2.name = 'B';
  const a = new Mesh(new BoxGeometry(1, 1, 1), m1);
  const b = new Mesh(new BoxGeometry(1, 1, 1), m2);
  root.add(a, b);

  await indexImportedModelMaterialsAndTextures(root, { modelName: 'X.glb' });

  assert.equal(a.material.map, t1);
  assert.equal(b.material.map, t2);
  assert.notEqual(a.material.map, b.material.map);
  resetStore();
});

test('Importar: la misma imagen usada como color y como normal queda en dos texturas (sRGB y lineal)', async () => {
  resetStore();
  const shared = fakeImage();
  const color = makeTex({ image: shared, colorSpace: 'srgb' });
  const normal = makeTex({ image: shared, colorSpace: 'linear' });
  const mat = new StandardMaterial({ map: color, normalMap: normal });
  mat.name = 'Pared';
  const root = new Object3D();
  root.add(new Mesh(new BoxGeometry(1, 1, 1), mat));

  await indexImportedModelMaterialsAndTextures(root, { modelName: 'Pared.obj' });

  assert.equal(mat.map.colorSpace, 'srgb');
  assert.equal(mat.normalMap.colorSpace, 'linear');
  assert.notEqual(mat.map, mat.normalMap);
  resetStore();
});

test('Importar: un material con mapa de normales pasa a la sección PBR conservando el brillo', async () => {
  resetStore();
  const mat = new StandardMaterial({ color: 0xffffff, shininess: 60, normalMap: makeTex({ colorSpace: 'linear' }) });
  mat.name = 'Roca';
  assert.equal(mat.hasPbr, false);

  assert.equal(enablePbrForMappedMaterial(mat), true);
  assert.equal(mat.hasPbr, true);
  assert.ok(mat.roughness < 0.9 && mat.roughness > 0.1, 'el brillo previo se convierte en rugosidad razonable');

  const root = new Object3D();
  const plain = new StandardMaterial({ color: 0x336699 });
  plain.name = 'Liso';
  const withNormal = new StandardMaterial({ color: 0xffffff, normalMap: makeTex({ colorSpace: 'linear' }) });
  withNormal.name = 'ConNormal';
  root.add(new Mesh(new BoxGeometry(1, 1, 1), plain), new Mesh(new BoxGeometry(1, 1, 1), withNormal));
  await indexImportedModelMaterialsAndTextures(root, { modelName: 'Mix.obj' });

  assert.equal(withNormal.hasPbr, true);
  assert.equal(plain.hasPbr, false, 'un material sin mapas PBR no cambia de modo');
  resetStore();
});

test('Importar: un normal map suelto nunca se toma como "la textura única" del modelo', async () => {
  resetStore();
  const root = new Object3D();
  const fallback = new StandardMaterial({ color: 0xd1d5db });
  fallback.userData = { isLoaderDefault: true };
  const real = new StandardMaterial({ color: 0xffffff, normalMap: makeTex({ colorSpace: 'linear' }) });
  real.name = 'Real';
  const a = new Mesh(new BoxGeometry(1, 1, 1), fallback);
  const b = new Mesh(new BoxGeometry(1, 1, 1), real);
  root.add(a, b);

  await indexImportedModelMaterialsAndTextures(root, { modelName: 'M.glb' });

  assert.equal(a.material.map ?? null, null, 'el normal map no debe acabar como color base');
  resetStore();
});

test('OBJLoader: MTL con normal map, PBR, map_d y nombres con otra capitalización', () => {
  const mtl = [
    'newmtl Body',
    'Kd 0.8 0.8 0.8',
    'Ns 250',
    'map_Kd -s 1 1 1 Body_BaseColor.png',
    'map_Bump -bm 0.7 Body_Normal.png',
    'newmtl Metal Part',
    'Kd 0 0 0',
    'Pr 0.3',
    'Pm 1',
    'map_Kd Metal.png',
    'map_Ke Metal_Emit.png',
    'newmtl Leaf',
    'Kd 0 1 0',
    'map_Kd leaf.png',
    'map_d leaf.png',
    'map_Bump leaf_height.png',
  ].join('\n');
  const obj = [
    'v 0 0 0', 'v 1 0 0', 'v 0 1 0',
    'usemtl body', 'f 1 2 3',
    'usemtl Metal Part', 'f 1 2 3',
    'usemtl Leaf', 'f 1 2 3',
  ].join('\n');
  const requested = [];
  const root = new OBJLoader().parse(obj, {
    mtl,
    textureLoader: (file, o = {}) => {
      requested.push([file, o.colorSpace]);
      return new Texture(fakeImage(), { colorSpace: o.colorSpace });
    },
  });
  const byName = {};
  root.traverse((n) => { if (n.isMesh) byName[n.material.name] = n.material; });

  assert.equal(Object.keys(byName).length, 3, 'se crean los 3 materiales del MTL');
  assert.equal(byName.Body.hasPbr, true, 'con normal map el material va a PBR');
  assert.equal(byName.Body.normalMap.colorSpace, 'linear');
  assert.equal(byName.Body.map.colorSpace, 'srgb');
  assert.ok(Math.abs(byName.Body.roughness - 0.5) < 0.01, 'Ns de Blender (250) => rugosidad 0.5');
  assert.equal(byName.Body.normalScale.x, 0.7);
  assert.equal(byName['Metal Part'].metalness, 1);
  assert.ok(Math.abs(byName['Metal Part'].roughness - 0.3) < 1e-6);
  assert.ok(byName['Metal Part'].emissiveMap);
  assert.equal(byName['Metal Part'].color.getHex(), 0xffffff, 'Kd negro con textura => color blanco');
  assert.equal(byName.Leaf.alphaTest, 0.5);
  assert.equal(byName.Leaf.normalMap ?? null, null, 'un bump de altura no se usa como normal map');
});

test('FBXLoader: la textura de specular no se toma como color, el normal map va en lineal y PBR', async () => {
  const OriginalImage = globalThis.Image;
  globalThis.Image = class { set src(v) { this._src = v; } get src() { return this._src; } };
  try {
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
      'base64'
    );
    const fbx = `; FBX 7.4.0 project file
FBXHeaderExtension:  {
  FBXHeaderVersion: 1003
  FBXVersion: 7400
}
Objects:  {
  Geometry: 1001, "Geometry::G", "Mesh" {
    Vertices: *12 {
      a: 0,0,0,1,0,0,1,1,0,0,1,0
    }
    PolygonVertexIndex: *4 {
      a: 0,1,2,-4
    }
  }
  Model: 2001, "Model::Plano", "Mesh" {
    Properties70:  {
    }
  }
  Material: 3001, "Material::Piel", "" {
    Properties70:  {
      P: "DiffuseColor", "Color", "", "A",1,1,1
    }
  }
  Material: 3002, "Material::Ropa", "" {
    Properties70:  {
      P: "DiffuseColor", "Color", "", "A",0.5,0.5,0.5
    }
  }
  Texture: 4001, "Texture::spec", "" {
    RelativeFilename: "piel_spec.png"
  }
  Texture: 4002, "Texture::color", "" {
    RelativeFilename: "piel_color.png"
    Properties70:  {
      P: "Scaling", "Vector", "", "A",4,2,1
      P: "WrapModeU", "enum", "", "",1
    }
  }
  Texture: 4003, "Texture::normal", "" {
    RelativeFilename: "piel_n.png"
  }
  Texture: 4004, "Texture::ropa", "" {
    RelativeFilename: "ropa.png"
  }
}
Connections:  {
  C: "OO",1001,2001
  C: "OO",3001,2001
  C: "OO",3002,2001
  C: "OO",2001,0
  C: "OP",4001,3001, "SpecularColor"
  C: "OP",4002,3001, "DiffuseColor"
  C: "OP",4003,3001, "NormalMap"
  C: "OP",4004,3002, "DiffuseColor"
}
`;
    const resources = { byPath: {}, byName: {}, baseDir: '' };
    for (const name of ['piel_spec.png', 'piel_color.png', 'piel_n.png', 'ropa.png']) {
      const f = { name, type: 'image/png', arrayBuffer: async () => png };
      resources.byName[name] = f;
      resources.byPath[name] = f;
    }
    const res = await new FBXLoader({ autoScale: false }).parse(fbx, '', resources);
    const piel = res.materials.find((m) => m.name === 'Piel');
    const ropa = res.materials.find((m) => m.name === 'Ropa');

    assert.equal(res.materials.length, 2);
    assert.equal(piel.map.userData.sourceFile, 'piel_color.png', 'el color es DiffuseColor, no SpecularColor');
    assert.equal(piel.map.colorSpace, 'srgb');
    assert.equal(piel.map.repeat.x, 4);
    assert.equal(piel.map.repeat.y, 2);
    assert.equal(piel.map.wrapS, 'clamp');
    assert.equal(piel.normalMap.userData.sourceFile, 'piel_n.png');
    assert.equal(piel.normalMap.colorSpace, 'linear');
    assert.equal(piel.hasPbr, true, 'normal map => PBR');
    assert.equal(ropa.map.userData.sourceFile, 'ropa.png');
    assert.equal(ropa.hasPbr, false);
  } finally {
    globalThis.Image = OriginalImage;
  }
});
