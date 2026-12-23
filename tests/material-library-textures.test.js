import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  BoxGeometry,
  Mesh,
  Object3D,
  StandardMaterial,
  Texture,
} from '../made3d.module.js';
import { OBJLoader } from '../src/modules/loaders.js';
import { sceneStore } from '../editor/store.js';
import { dom } from '../editor/dom.js';
import {
  isDefaultMaterial,
  getOrCreateDefaultMaterial,
  registerImportedTexture,
  listAvailableImportedTextures,
  syncMaterialLibraryFromScene,
  indexImportedModelMaterialsAndTextures,
} from '../editor/ui/inspector/materialLibrary.js';
import {
  bindMaterialInspectorControls,
  syncMaterialInspectorControls,
} from '../editor/ui/inspector/material.js';

function makeMockElement(tagName = 'div', id = '') {
  const listeners = new Map();
  const classes = new Set();
  const children = [];
  const attrs = new Map();
  const el = {
    tagName: tagName.toUpperCase(),
    id,
    value: '',
    textContent: '',
    checked: false,
    hidden: false,
    disabled: false,
    open: tagName === 'details' && id === 'mat-section-material',
    title: '',
    options: [],
    dataset: {},
    style: {
      setProperty() {},
      backgroundColor: '',
      backgroundImage: '',
    },
    children,
    classList: {
      add(...names) { for (const n of names) classes.add(n); },
      remove(...names) { for (const n of names) classes.delete(n); },
      toggle(name, force) {
        if (force === undefined) {
          if (classes.has(name)) { classes.delete(name); return false; }
          classes.add(name);
          return true;
        }
        if (force) classes.add(name);
        else classes.delete(name);
        return Boolean(force);
      },
      contains(name) { return classes.has(name); },
    },
    get className() {
      return Array.from(classes).join(' ');
    },
    set className(val) {
      classes.clear();
      for (const token of String(val || '').split(/\s+/).filter(Boolean)) {
        classes.add(token);
      }
    },
    setAttribute(k, v) { attrs.set(k, String(v)); },
    getAttribute(k) { return attrs.get(k) ?? null; },
    appendChild(child) { children.push(child); child.parentNode = el; return child; },
    remove() {
      const p = el.parentNode;
      if (p?.children) {
        const idx = p.children.indexOf(el);
        if (idx >= 0) p.children.splice(idx, 1);
      }
      el.parentNode = null;
    },
    contains(target) { return target === el || children.includes(target); },
    set innerHTML(v) {
      if (v === '') children.length = 0;
    },
    get innerHTML() {
      return '';
    },
    querySelector(sel) {
      if (sel.startsWith('.')) {
        const clsList = sel.slice(1).split('.').filter(Boolean);
        return children.find((c) => clsList.every((cls) => c.classList?.contains(cls))) || null;
      }
      return null;
    },
    querySelectorAll() { return []; },
    scrollIntoView() {},
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      const list = listeners.get(type);
      if (!list) return;
      const idx = list.indexOf(fn);
      if (idx >= 0) list.splice(idx, 1);
    },
    dispatch(type, extra = {}) {
      const evt = { target: el, preventDefault() {}, stopPropagation() {}, ...extra };
      for (const fn of listeners.get(type) || []) fn(evt);
    },
    click() {
      el.dispatch('click');
    },
  };
  if (id === 'mat-shader-type') {
    el.options = [{ value: 'standard' }, { value: 'basic' }, { value: 'toon' }];
  }
  return el;
}

function resetMaterialStoreState() {
  sceneStore.userObjects = [];
  sceneStore.selected = null;
  sceneStore.selectedList = [];
  sceneStore.defaultMaterial = null;
  sceneStore.materials = [];
  sceneStore.importedTextures = [];
  sceneStore.paintTextures = [];
  sceneStore.materialCounter = 0;
}

test('studio.html expone secciones desplegables, barra horizontal de círculos, sin presets y mini menú de textura', () => {
  const html = fs.readFileSync(path.resolve('studio.html'), 'utf8');
  assert.ok(html.includes('id="mat-section-material" class="mat-section" open'), 'La sección Material debe abrir por defecto');
  assert.ok(html.includes('id="mat-section-pbr" class="mat-section"'), 'Debe existir sección PBR y Mapas');
  assert.ok(html.includes('id="mat-section-surface" class="mat-section"'), 'Debe existir sección Superficie y Sombreado');
  assert.ok(html.includes('id="mat-section-shader" class="mat-section"'), 'Debe existir sección Shader');
  assert.ok(html.includes('id="mat-library-circles"'), 'Debe existir barra horizontal de círculos de materiales');
  assert.ok(html.includes('id="btn-mat-add-circle"'), 'Debe existir botón + para crear material');
  assert.ok(!html.includes('id="btn-mat-dup-circle"'), 'Duplicar debe estar en el menú al mantener presionado el material');
  assert.ok(!html.includes('id="mat-texture-preset"'), 'Se deben quitar las texturas predeterminadas del selector');
  assert.ok(html.includes('id="btn-mat-open-tex-menu"'), 'Debe existir botón Textura');
  assert.ok(html.includes('id="mat-tex-picker-menu"'), 'Debe existir mini menú de texturas importadas');

  const menuStart = html.indexOf('id="mat-tex-picker-menu"');
  const cancelIdx = html.indexOf('id="btn-mat-tex-cancel"', menuStart);
  const confirmIdx = html.indexOf('id="btn-mat-tex-confirm"', menuStart);
  assert.ok(cancelIdx > menuStart && confirmIdx > cancelIdx, 'El botón cancelar va primero en la esquina superior izquierda y luego confirmar');
});

test('Material Por defecto compartido no es editable: editar crea un nuevo material y conserva el original', () => {
  const prevDoc = globalThis.document;
  const elements = new Map();
  const ids = [
    ['mat-section-material', 'details'],
    ['mat-section-pbr', 'details'],
    ['mat-section-surface', 'details'],
    ['mat-section-shader', 'details'],
    ['mat-active-name', 'span'],
    ['mat-library-bar', 'div'],
    ['mat-library-circles', 'div'],
    ['btn-mat-add-circle', 'button'],
    ['mat-shader-type', 'select'],
    ['mat-color', 'input'],
    ['btn-mat-open-tex-menu', 'button'],
    ['mat-tex-swatch', 'span'],
    ['mat-texture-state', 'span'],
    ['btn-mat-texture-clear', 'button'],
    ['mat-tex-picker-menu', 'div'],
    ['btn-mat-tex-cancel', 'button'],
    ['mat-tex-picker-title', 'span'],
    ['btn-mat-tex-confirm', 'button'],
    ['btn-mat-tex-import', 'button'],
    ['mat-tex-picker-list', 'div'],
    ['row-mat-shininess', 'div'],
    ['mat-shininess', 'input'],
    ['mat-shininess-val', 'span'],
    ['row-mat-specular', 'div'],
    ['mat-specular', 'input'],
    ['mat-specular-val', 'span'],
    ['mat-pbr-block', 'div'],
    ['mat-pbr', 'input'],
    ['mat-pbr-controls', 'div'],
    ['mat-roughness', 'input'],
    ['mat-roughness-val', 'span'],
    ['mat-metalness', 'input'],
    ['mat-metalness-val', 'span'],
    ['mat-normal-scale', 'input'],
    ['mat-normal-scale-val', 'span'],
    ['mat-ao-intensity', 'input'],
    ['mat-ao-intensity-val', 'span'],
    ['mat-env-intensity', 'input'],
    ['mat-env-intensity-val', 'span'],
    ['row-mat-alpha-mode', 'div'],
    ['mat-alpha-mode', 'select'],
    ['row-mat-alpha-test', 'div'],
    ['mat-alpha-test', 'input'],
    ['mat-alpha-test-val', 'span'],
    ['mat-opacity', 'input'],
    ['mat-opacity-val', 'span'],
    ['row-mat-side', 'div'],
    ['mat-side', 'select'],
    ['mat-wireframe', 'input'],
    ['shader-params', 'div'],
  ];
  for (const [id, tag] of ids) {
    elements.set(id, makeMockElement(tag, id));
  }
  elements.get('mat-tex-picker-menu').hidden = true;

  const mockBody = makeMockElement('body', 'mock-body');
  globalThis.document = {
    activeElement: null,
    body: mockBody,
    getElementById: (id) => elements.get(id) || null,
    querySelector: () => null,
    querySelectorAll: () => [],
    createElement: (tag) => makeMockElement(tag),
    addEventListener() {},
    removeEventListener() {},
  };

  resetMaterialStoreState();

  try {
    const defMat = getOrCreateDefaultMaterial();
    assert.equal(isDefaultMaterial(defMat), true);

    const cube = new Mesh(new BoxGeometry(1, 1, 1), defMat);
    cube.name = 'Cubo';
    const sphere = new Mesh(new BoxGeometry(1, 1, 1), defMat);
    sphere.name = 'Esfera';
    sceneStore.userObjects.push(cube, sphere);
    sceneStore.selected = cube;
    sceneStore.selectedList = [cube];

    const syncUI = () => {
      const m = sceneStore.selected?.getPrimaryMaterial?.();
      if (m) syncMaterialInspectorControls(m);
    };

    bindMaterialInspectorControls({ onSyncSelectedUI: syncUI });
    syncUI();

    assert.equal(dom.matLibraryCircles.children.length, 1);
    assert.equal(dom.matActiveName.textContent, 'Por defecto (solo lectura)');

    // Intentar editar color sobre Por defecto: debe clonar Material 1 para el cubo y mantener Por defecto en la esfera
    dom.matColor.value = '#ff3366';
    dom.matColor.dispatch('input');

    assert.notEqual(cube.material, defMat);
    assert.equal(isDefaultMaterial(cube.material), false);
    assert.equal(sphere.material, defMat);
    assert.equal(defMat.color.getHexString(), 'e2e8f0');
    assert.equal(cube.material.color.getHexString(), 'ff3366');
    assert.equal(sceneStore.materials.length, 2);
    assert.equal(dom.matLibraryCircles.children.length, 2);

    // Seleccionar la esfera (que sigue con Por defecto) y tocar el círculo de Material 1 para aplicarlo
    sceneStore.selected = sphere;
    sceneStore.selectedList = [sphere];
    syncUI();
    assert.equal(sphere.material, defMat);

    dom.matLibraryCircles.children[1].click();
    assert.equal(sphere.material, cube.material);

    // Editar Material 1 ahora cambia ambos objetos compartidos
    dom.matColor.value = '#00cc88';
    dom.matColor.dispatch('input');
    assert.equal(cube.material.color.getHexString(), '00cc88');
    assert.equal(sphere.material.color.getHexString(), '00cc88');

    // Botón + crea un nuevo círculo de material compartido y lo asigna
    dom.btnMatAddCircle.click();
    assert.equal(sceneStore.materials.length, 3);
    assert.notEqual(sphere.material, cube.material);
    assert.equal(isDefaultMaterial(sphere.material), false);
    assert.equal(dom.matLibraryCircles.children.length, 3);

    // Menú contextual / mantener presionado en material "Por defecto": Borrar está deshabilitado
    dom.matLibraryCircles.children[0].dispatch('contextmenu', { clientX: 40, clientY: 60 });
    const defMenu = mockBody.children.find((c) => c.id === 'mat-circle-context-menu');
    assert.ok(defMenu, 'debe abrir menú contextual al mantener presionado o hacer clic derecho');
    assert.equal(defMenu.children[0].dataset.matAction, 'duplicate');
    assert.equal(defMenu.children[1].dataset.matAction, 'delete');
    assert.equal(defMenu.children[1].disabled, true, 'Por defecto no se debe poder borrar');

    // Duplicar material mediante el menú crea una copia independiente y la asigna
    const beforeDupMat = sphere.material;
    beforeDupMat.color.set('#3366ff');
    beforeDupMat.name = 'Metal';
    dom.matLibraryCircles.children[2].dispatch('contextmenu', { clientX: 80, clientY: 60 });
    const matMenu = mockBody.children.find((c) => c.id === 'mat-circle-context-menu');
    assert.ok(matMenu, 'debe abrir menú para el material seleccionado');
    assert.equal(matMenu.children[1].disabled, false, 'un material normal debe poder borrarse');
    matMenu.children[0].click();

    assert.equal(sceneStore.materials.length, 4);
    assert.notEqual(sphere.material, beforeDupMat);
    assert.equal(sphere.material.color.getHexString(), '3366ff');
    assert.equal(sphere.material.name, 'Metal copia');
    sphere.material.color.set('#ffaa00');
    assert.equal(beforeDupMat.color.getHexString(), '3366ff', 'editar el duplicado no debe afectar el original');

    // Duplicar de nuevo genera nombre incremental limpio y luego Borrar lo elimina y reasigna a Por defecto
    dom.matLibraryCircles.children[3].dispatch('contextmenu', { clientX: 100, clientY: 60 });
    mockBody.children.find((c) => c.id === 'mat-circle-context-menu').children[0].click();
    assert.equal(sceneStore.materials.length, 5);
    assert.equal(sphere.material.name, 'Metal copia 2');

    const matToDelete = sphere.material;
    dom.matLibraryCircles.children[4].dispatch('contextmenu', { clientX: 120, clientY: 60 });
    mockBody.children.find((c) => c.id === 'mat-circle-context-menu').children[1].click();
    assert.equal(sceneStore.materials.includes(matToDelete), false, 'el material borrado debe salir de la librería');
    assert.equal(sphere.material, defMat, 'el objeto que usaba el material borrado debe pasar a Por defecto');
    assert.equal(sceneStore.materials.length, 4);

    // Borrar "Metal copia" y "Metal" también no afecta a "Por defecto"
    assert.equal(mockBody.children.length, 0, 'el menú debe cerrarse tras ejecutar una acción');

    // Mini menú de textura: listar importadas, cancelar en esquina superior izquierda y confirmar con ✓
    const texA = new Texture(null, { width: 8, height: 8, name: 'madera_custom.png' });
    registerImportedTexture(texA, { name: 'madera_custom.png' });

    dom.btnMatOpenTexMenu.click();
    assert.equal(dom.matTexPickerMenu.hidden, false);
    // Tiene "Sin textura" + "madera_custom.png"
    assert.equal(dom.matTexPickerList.children.length, 2);

    // Elegir textura y cancelar: no debe aplicarse al material
    const beforeTex = sphere.material.map;
    dom.matTexPickerList.children[1].click();
    dom.btnMatTexCancel.click();
    assert.equal(dom.matTexPickerMenu.hidden, true);
    assert.equal(sphere.material.map, beforeTex);

    // Elegir textura y confirmar con ✓ sobre un objeto que tiene Por defecto: clona y aplica textura
    const cone = new Mesh(new BoxGeometry(1, 1, 1), defMat);
    cone.name = 'Cono';
    sceneStore.userObjects.push(cone);
    sceneStore.selected = cone;
    sceneStore.selectedList = [cone];
    syncUI();

    dom.btnMatOpenTexMenu.click();
    dom.matTexPickerList.children[1].click();
    dom.btnMatTexConfirm.click();

    assert.equal(dom.matTexPickerMenu.hidden, true);
    assert.notEqual(cone.material, defMat);
    assert.equal(cone.material.map, texA);
    assert.equal(defMat.map, null);
  } finally {
    resetMaterialStoreState();
    globalThis.document = prevDoc;
  }
});

test('indexImportedModelMaterialsAndTextures registra materiales y vincula una única textura entre partes divididas de un modelo', async () => {
  resetMaterialStoreState();

  // Caso A: Modelo dividido en 2 partes donde ninguna parte quedó enlazada directamente, pero hay 1 textura única del modelo
  const root = new Object3D();
  root.name = 'Personaje';
  const fallbackA = new StandardMaterial({ color: 0xd1d5db });
  fallbackA.userData = { isLoaderDefault: true };
  const fallbackB = new StandardMaterial({ color: 0xd1d5db });
  fallbackB.userData = { isLoaderDefault: true };

  const head = new Mesh(new BoxGeometry(1, 1, 1), fallbackA);
  head.name = 'Cabeza';
  const body = new Mesh(new BoxGeometry(1, 1, 1), fallbackB);
  body.name = 'Cuerpo';
  root.add(head, body);

  const singleTex = new Texture(null, { width: 16, height: 16, name: 'atlas_personaje.png' });
  const res = await indexImportedModelMaterialsAndTextures(root, {
    loaderTextures: [singleTex],
    modelName: 'Personaje.glb',
  });

  assert.equal(head.material.map, singleTex);
  assert.equal(body.material.map, singleTex);
  // Al tener propiedades y textura idénticas tras vincular, ambas partes comparten el mismo material en la librería
  assert.equal(head.material, body.material);
  assert.equal(isDefaultMaterial(head.material), false);
  assert.ok(res.materials.includes(head.material));
  assert.ok(listAvailableImportedTextures().includes(singleTex));

  // Caso B: OBJ con múltiples objetos que comparten un único material sin map -> al indexar sin textura usa Por defecto
  const objText = [
    'o Parte1',
    'v 0 0 0',
    'v 1 0 0',
    'v 0 1 0',
    'f 1 2 3',
    'o Parte2',
    'v 0 0 1',
    'v 1 0 1',
    'v 0 1 1',
    'f 4 5 6',
  ].join('\n');
  const objRoot = new OBJLoader().parse(objText);
  await indexImportedModelMaterialsAndTextures(objRoot, { modelName: 'Piezas.obj' });
  const objMats = [];
  objRoot.traverse((n) => {
    if (n.isMesh) objMats.push(n.material);
  });
  assert.equal(objMats.length, 2);
  assert.equal(isDefaultMaterial(objMats[0]), true);
  assert.equal(objMats[0], objMats[1]);

  syncMaterialLibraryFromScene();
  resetMaterialStoreState();
});
