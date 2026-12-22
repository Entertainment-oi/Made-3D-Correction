import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  FOLDERS_STORAGE_KEY,
  FOLDER_ICON_KEYS,
  generateDeleteCode,
  readHubStore,
  createFolderRecord,
  updateFolderRecord,
  assignProjectToFolder,
  setScopeItemOrder,
  removeFolderRecord,
  getFolderProjectIds,
  getFolderTreeProjectIds,
  getFolderPath,
  getChildFolders,
  getDescendantFolderIds,
  canMoveFolderToParent,
  getFolderRelativeDevicePath,
  flattenFoldersTree,
  moveFolderToParent,
  computeFolderStats,
  mergeDiscoveredDeviceFolders,
  applyCustomItemOrder,
  reorderKeys,
} from '../editor/hub/folders.js';
import { readCssWithImports, readModuleBundle } from './helpers/readSource.js';
import {
  buildProjectStorageFilename,
  ensureProjectSubfolder,
  renameProjectSubfolder,
  removeProjectSubfolder,
  moveProjectFileBetweenSubfolders,
  readProjectsFromDeviceFolder,
  syncProjectToDeviceFolder,
} from '../editor/deviceStorage.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem(k) {
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      map.set(k, String(v));
    },
    removeItem(k) {
      map.delete(k);
    },
  };
}

function createMockFileHandle(name, initialData = '') {
  let content = initialData;
  return {
    kind: 'file',
    name,
    async getFile() {
      return {
        name,
        async text() {
          if (typeof content === 'string') return content;
          if (content && typeof content.text === 'function') return content.text();
          return String(content ?? '');
        },
        async arrayBuffer() {
          const str = typeof content === 'string' ? content : await this.text();
          return new TextEncoder().encode(str).buffer;
        },
      };
    },
    async createWritable() {
      let draft = '';
      return {
        async write(data) {
          if (typeof data === 'string') draft = data;
          else if (data && typeof data.text === 'function') draft = await data.text();
          else if (data instanceof Uint8Array) draft = new TextDecoder().decode(data);
          else draft = String(data ?? '');
        },
        async close() {
          content = draft;
        },
        async abort() {},
      };
    },
    _readRaw() {
      return content;
    },
  };
}

function createMockDirectoryHandle(name = 'Made3D_Root') {
  const dirs = new Map();
  const files = new Map();

  return {
    kind: 'directory',
    name,
    async queryPermission() {
      return 'granted';
    },
    async requestPermission() {
      return 'granted';
    },
    async getDirectoryHandle(dirName, { create = false } = {}) {
      if (dirs.has(dirName)) return dirs.get(dirName);
      if (!create) {
        const err = new Error(`Directory not found: ${dirName}`);
        err.name = 'NotFoundError';
        throw err;
      }
      const child = createMockDirectoryHandle(dirName);
      dirs.set(dirName, child);
      return child;
    },
    async getFileHandle(fileName, { create = false } = {}) {
      if (files.has(fileName)) return files.get(fileName);
      if (!create) {
        const err = new Error(`File not found: ${fileName}`);
        err.name = 'NotFoundError';
        throw err;
      }
      const fh = createMockFileHandle(fileName, '');
      files.set(fileName, fh);
      return fh;
    },
    async removeEntry(entryName) {
      if (files.delete(entryName)) return;
      if (dirs.delete(entryName)) return;
      const err = new Error(`Entry not found: ${entryName}`);
      err.name = 'NotFoundError';
      throw err;
    },
    async *values() {
      for (const d of dirs.values()) yield d;
      for (const f of files.values()) yield f;
    },
    async *entries() {
      for (const [k, d] of dirs.entries()) yield [k, d];
      for (const [k, f] of files.entries()) yield [k, f];
    },
    _dirs: dirs,
    _files: files,
  };
}

test('generateDeleteCode always produces a 4-digit string between 1000 and 9999', () => {
  assert.equal(generateDeleteCode(() => 0), '1000');
  assert.equal(generateDeleteCode(() => 0.5), '5500');
  assert.equal(generateDeleteCode(() => 0.999999), '9999');
  for (let i = 0; i < 30; i++) {
    const code = generateDeleteCode();
    assert.match(code, /^[1-9]\d{3}$/);
  }
});

test('folders CRUD, project assignment, custom ordering, and safe removal', () => {
  const storage = createMemoryStorage();
  const { folder: f1 } = createFolderRecord(
    { name: 'Personajes', icon: 'rocket', color: '#38bdf8' },
    storage
  );
  assert.equal(f1.name, 'Personajes');
  assert.equal(f1.icon, 'rocket');
  assert.equal(f1.color, '#38bdf8');
  assert.ok(FOLDER_ICON_KEYS.includes(f1.icon));

  const updated = updateFolderRecord(
    f1.id,
    {
      name: 'Heroes',
      customIconDataUrl: 'data:image/png;base64,AAAA',
    },
    storage
  );
  assert.equal(updated.folder.name, 'Heroes');
  assert.equal(updated.folder.deviceName, 'Heroes');
  assert.equal(updated.folder.customIconDataUrl, 'data:image/png;base64,AAAA');

  assignProjectToFolder('proj_1', f1.id, storage);
  assignProjectToFolder('proj_2', f1.id, storage);
  const storeAfterAssign = readHubStore(storage);
  assert.deepEqual(getFolderProjectIds(f1.id, storeAfterAssign).sort(), ['proj_1', 'proj_2']);

  // Pulling a project back to root removes it from folder map
  assignProjectToFolder('proj_1', null, storage);
  assert.deepEqual(getFolderProjectIds(f1.id, readHubStore(storage)), ['proj_2']);

  // Reordering keys works before/after
  assert.deepEqual(reorderKeys(['a', 'b', 'c'], 'c', 'a', false), ['c', 'a', 'b']);
  assert.deepEqual(reorderKeys(['a', 'b', 'c'], 'a', 'c', true), ['b', 'c', 'a']);

  setScopeItemOrder(null, ['proj:proj_1', `fld:${f1.id}`], storage);
  const ordered = applyCustomItemOrder(
    [
      { kind: 'folder', data: f1 },
      { kind: 'project', data: { id: 'proj_1' } },
    ],
    null,
    readHubStore(storage)
  );
  assert.equal(ordered[0].kind, 'project');
  assert.equal(ordered[1].kind, 'folder');

  // Removing folder returns project IDs that belonged to it
  const removed = removeFolderRecord(f1.id, storage);
  assert.equal(removed.removedFolder.id, f1.id);
  assert.deepEqual(removed.removedProjectIds, ['proj_2']);
  assert.equal(readHubStore(storage).folders.length, 0);
  assert.ok(storage.getItem(FOLDERS_STORAGE_KEY));
});

test('mergeDiscoveredDeviceFolders creates missing folders and maps discovered projects idempotently', () => {
  const storage = createMemoryStorage();
  const first = mergeDiscoveredDeviceFolders(
    [
      { name: 'Escenarios_SciFi', projectIds: ['p1', 'p2'] },
      { name: 'Pruebas', projectIds: [] },
    ],
    storage
  );
  assert.equal(first.createdFolders.length, 2);
  assert.equal(first.store.folders[0].name, 'Escenarios SciFi');
  assert.equal(first.store.folders[0].deviceName, 'Escenarios_SciFi');
  assert.equal(first.store.projectFolderMap.p1, first.createdFolders[0].id);
  assert.equal(first.store.projectFolderMap.p2, first.createdFolders[0].id);

  // Calling again should not duplicate folders
  const second = mergeDiscoveredDeviceFolders(
    [{ name: 'Escenarios_SciFi', projectIds: ['p1', 'p3'] }],
    storage
  );
  assert.equal(second.createdFolders.length, 0);
  assert.equal(second.store.folders.length, 2);
  assert.equal(second.store.projectFolderMap.p3, first.createdFolders[0].id);
});

test('deviceStorage creates, renames, moves, discovers, and removes project subfolders inside proyectos/', async () => {
  const root = createMockDirectoryHandle('Made3D');
  const opts = { rootHandle: root, requestPermission: false };

  // Create subfolder and write a project into it
  const ensured = await ensureProjectSubfolder('Personajes', opts);
  assert.equal(ensured.ok, true);

  const projectRecord = {
    id: 'proj_hero_1',
    name: 'Caballero',
    createdAt: 1000,
    updatedAt: 2000,
    objectCount: 2,
    clipCount: 0,
    sceneData: { nodes: [] },
  };
  const synced = await syncProjectToDeviceFolder(projectRecord, {
    ...opts,
    projectSubfolder: 'Personajes',
  });
  assert.equal(synced.ok, true);

  const proyectosDir = await root.getDirectoryHandle('proyectos');
  const personajesDir = await proyectosDir.getDirectoryHandle('Personajes');
  const expectedFile = buildProjectStorageFilename(projectRecord);
  assert.ok(personajesDir._files.has(expectedFile));

  // Discover subfolders and projects from disk
  const report = {};
  const loaded = await readProjectsFromDeviceFolder(root, { report });
  assert.equal(loaded.length, 1);
  assert.equal(loaded[0].id, 'proj_hero_1');
  assert.equal(loaded[0]._deviceFolderName, 'Personajes');
  assert.deepEqual(report.folders, [
    { name: 'Personajes', relativePath: 'Personajes', projectIds: ['proj_hero_1'] },
  ]);

  // Rename subfolder and confirm file moved
  const renamed = await renameProjectSubfolder('Personajes', 'Heroes', opts);
  assert.equal(renamed.ok, true);
  assert.equal(proyectosDir._dirs.has('Personajes'), false);
  const heroesDir = await proyectosDir.getDirectoryHandle('Heroes');
  assert.ok(heroesDir._files.has(expectedFile));

  // Move project back out to proyectos/ root
  const movedOut = await moveProjectFileBetweenSubfolders('proj_hero_1', 'Heroes', '', opts);
  assert.equal(movedOut.ok, true);
  assert.equal(heroesDir._files.has(expectedFile), false);
  assert.ok(proyectosDir._files.has(expectedFile));

  // Remove subfolder
  const removed = await removeProjectSubfolder('Heroes', opts);
  assert.equal(removed.ok, true);
  assert.equal(proyectosDir._dirs.has('Heroes'), false);
});

test('index.html and pages/projects.css expose all required Gestor de Proyectos remodel hooks', () => {
  const html = fs.readFileSync(path.resolve('index.html'), 'utf8');
  for (const id of [
    'btn-refresh-projects',
    'btn-toggle-select',
    'btn-toggle-organize',
    'hub-folder-bar',
    'hub-folder-breadcrumb',
    'hub-folder-stats',
    'btn-folder-back',
    'btn-current-folder-move',
    'hub-select-banner',
    'hub-organize-banner',
    'modal-folder',
    'modal-move-project',
    'move-folder-list',
    'folder-icon-grid',
    'folder-color-row',
    'folder-custom-icon-input',
    'delete-folder-mode',
    'btn-delete-mode-keep',
    'btn-delete-mode-all',
    'delete-code-gate',
    'delete-code-display',
    'delete-code-input',
  ]) {
    assert.ok(html.includes(`id="${id}"`), `Missing #${id} in index.html`);
  }

  const css = readCssWithImports('pages/projects.css');
  for (const selector of [
    '.hub-add-tile',
    '.hub-add-submenu',
    '.hub-folder-breadcrumb',
    '.hub-folder-stats',
    '.hub-folder-stat',
    '.hub-select-banner',
    '.folder-thumb-mosaic',
    '.card-select-check',
    '.card-drag-handle',
    '.projects-grid.is-organizing .project-actions',
    '.projects-grid.is-organizing .card-drag-handle',
    '.projects-grid.is-selecting .card-select-check',
    '.move-folder-option',
    '.delete-folder-mode',
    '.hub-drag-ghost',
    '.is-drop-into',
    '.folder-icon-grid',
    '.delete-code-gate',
  ]) {
    assert.ok(css.includes(selector), `Missing ${selector} in pages/projects.css`);
  }
});

test('nested subfolders support path resolution, cycle safety, keepContents removal, and recursive delete', () => {
  const storage = createMemoryStorage();
  const { folder: rootF } = createFolderRecord({ name: 'Juego' }, storage);
  const { folder: childF } = createFolderRecord({ name: 'Personajes', parentId: rootF.id }, storage);
  const { folder: grandF } = createFolderRecord({ name: 'Enemigos', parentId: childF.id }, storage);
  const { folder: otherF } = createFolderRecord({ name: 'Escenarios' }, storage);

  assignProjectToFolder('p_root', rootF.id, storage);
  assignProjectToFolder('p_child', childF.id, storage);
  assignProjectToFolder('p_grand', grandF.id, storage);

  const store = readHubStore(storage);
  assert.deepEqual(
    getFolderPath(grandF.id, store).map((f) => f.name),
    ['Juego', 'Personajes', 'Enemigos']
  );
  assert.equal(getFolderRelativeDevicePath(grandF.id, store), 'Juego/Personajes/Enemigos');
  assert.deepEqual(getChildFolders(rootF.id, store).map((f) => f.id), [childF.id]);
  assert.deepEqual(getDescendantFolderIds(rootF.id, store).sort(), [childF.id, grandF.id].sort());
  assert.deepEqual(getFolderTreeProjectIds(rootF.id, store).sort(), ['p_child', 'p_grand', 'p_root']);

  // Cycle prevention
  assert.equal(canMoveFolderToParent(rootF.id, rootF.id, store), false);
  assert.equal(canMoveFolderToParent(rootF.id, childF.id, store), false);
  assert.equal(canMoveFolderToParent(rootF.id, grandF.id, store), false);
  assert.equal(canMoveFolderToParent(grandF.id, otherF.id, store), true);

  // Move nested folder to another branch
  const moved = moveFolderToParent(grandF.id, otherF.id, storage);
  assert.equal(moved.ok, true);
  assert.equal(moved.changed, true);
  assert.equal(
    getFolderRelativeDevicePath(grandF.id, readHubStore(storage)),
    'Escenarios/Enemigos'
  );

  // Flatten excluding a folder hides it and its descendants
  const flat = flattenFoldersTree(readHubStore(storage), { excludeFolderId: rootF.id });
  const flatIds = flat.map((e) => e.folder.id);
  assert.equal(flatIds.includes(rootF.id), false);
  assert.equal(flatIds.includes(childF.id), false);
  assert.equal(flatIds.includes(otherF.id), true);
  assert.equal(flatIds.includes(grandF.id), true);

  // Remove folder with keepContents: true promotes direct children and projects up to parent
  const kept = removeFolderRecord(rootF.id, storage, { keepContents: true });
  assert.deepEqual(kept.removedProjectIds, []);
  assert.deepEqual(kept.keptProjectIds, ['p_root']);
  assert.deepEqual(kept.keptChildFolderIds, [childF.id]);
  const afterKeep = readHubStore(storage);
  assert.equal(afterKeep.projectFolderMap.p_root, undefined);
  assert.equal(afterKeep.folders.find((f) => f.id === childF.id).parentId, null);

  // Recursive delete removes folder + descendants + mapped projects
  const rec = removeFolderRecord(otherF.id, storage, { keepContents: false });
  assert.deepEqual(rec.removedFolderIds.sort(), [grandF.id, otherF.id].sort());
  assert.deepEqual(rec.removedProjectIds, ['p_grand']);
});

test('mergeDiscoveredDeviceFolders and deviceStorage handle nested relative subfolder paths', async () => {
  const storage = createMemoryStorage();
  const merged = mergeDiscoveredDeviceFolders(
    [
      { name: 'Heroes', relativePath: 'Juego/Heroes', projectIds: ['ph1'] },
      { name: 'Juego', relativePath: 'Juego', projectIds: ['pj1'] },
    ],
    storage
  );
  assert.equal(merged.createdFolders.length, 2);
  const store = readHubStore(storage);
  const juego = store.folders.find((f) => f.name === 'Juego');
  const heroes = store.folders.find((f) => f.name === 'Heroes');
  assert.ok(juego && heroes);
  assert.equal(heroes.parentId, juego.id);
  assert.equal(store.projectFolderMap.pj1, juego.id);
  assert.equal(store.projectFolderMap.ph1, heroes.id);

  const root = createMockDirectoryHandle('Made3D');
  const opts = { rootHandle: root, requestPermission: false };
  await ensureProjectSubfolder('Juego/Heroes', opts);
  const projectRecord = {
    id: 'proj_nested_1',
    name: 'Paladin',
    createdAt: 1000,
    updatedAt: 2000,
    objectCount: 1,
    clipCount: 0,
    sceneData: { nodes: [] },
  };
  const synced = await syncProjectToDeviceFolder(projectRecord, {
    ...opts,
    projectSubfolder: 'Juego/Heroes',
  });
  assert.equal(synced.ok, true);

  const report = {};
  const loaded = await readProjectsFromDeviceFolder(root, { report });
  assert.equal(loaded.length, 1);
  assert.equal(loaded[0]._deviceFolderName, 'Juego/Heroes');
  assert.ok(
    report.folders.some((f) => f.relativePath === 'Juego/Heroes' && f.projectIds.includes('proj_nested_1'))
  );
});

test('computeFolderStats sums project count, sizeBytes, objectCount, and clipCount safely', () => {
  assert.deepEqual(computeFolderStats([]), {
    projectCount: 0,
    totalBytes: 0,
    objectCount: 0,
    clipCount: 0,
  });

  const stats = computeFolderStats([
    { sizeBytes: 1024, objectCount: 5, clipCount: 2 },
    { sizeBytes: 2048, objectCount: 3, clipCount: 0 },
    { sizeBytes: -50, objectCount: NaN, clipCount: 1 },
    null,
  ]);
  assert.deepEqual(stats, {
    projectCount: 3,
    totalBytes: 3072,
    objectCount: 8,
    clipCount: 3,
  });
});

test('folder breadcrumb scrolls horizontally with clickable ancestor navigation', () => {
  const css = readCssWithImports('pages/projects.css');
  const crumbBlockMatch = css.match(/\.hub-folder-breadcrumb\s*\{[^}]*\}/);
  assert.ok(crumbBlockMatch, 'Missing .hub-folder-breadcrumb rule');
  assert.ok(crumbBlockMatch[0].includes('flex-wrap: nowrap'));
  assert.ok(crumbBlockMatch[0].includes('overflow-x: auto'));
  assert.ok(crumbBlockMatch[0].includes('touch-action: pan-x'));
  assert.ok(css.includes('.hub-folder-breadcrumb::-webkit-scrollbar'));

  const cardsJs = fs.readFileSync(path.resolve('editor/hub/cards.js'), 'utf8');
  assert.ok(cardsJs.includes('ui.folderBreadcrumb.scrollLeft = ui.folderBreadcrumb.scrollWidth'));
  const renderFnMatch = cardsJs.match(/function renderFolderBreadcrumb\(\)[\s\S]*?\n\}/);
  assert.ok(renderFnMatch);
  assert.equal(renderFnMatch[0].includes('if (state.organizeMode) return;'), false);
});

