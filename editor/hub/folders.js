import { sanitizeStorageFilename } from '../deviceStorage.js';

export const FOLDERS_STORAGE_KEY = 'made3d_project_folders_v1';

export const FOLDER_ICON_KEYS = Object.freeze([
  'folder',
  'cube',
  'star',
  'palette',
  'bolt',
  'gamepad',
  'camera',
  'layers',
  'heart',
  'film',
  'sparkles',
  'rocket',
  'wrench',
  'shield',
  'music',
  'globe',
]);

export const FOLDER_COLOR_SWATCHES = Object.freeze([
  '',
  '#5b78bd',
  '#38bdf8',
  '#34d399',
  '#f59e0b',
  '#fb7185',
  '#a78bfa',
  '#f97316',
  '#94a3b8',
]);

export const FOLDER_ICON_PATHS = Object.freeze({
  folder: [
    { tag: 'path', attrs: { d: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z' } },
  ],
  cube: [
    { tag: 'path', attrs: { d: 'M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z' } },
    { tag: 'polyline', attrs: { points: '3.27 6.96 12 12.01 20.73 6.96' } },
    { tag: 'line', attrs: { x1: '12', y1: '22.08', x2: '12', y2: '12' } },
  ],
  star: [
    { tag: 'polygon', attrs: { points: '12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2' } },
  ],
  palette: [
    { tag: 'circle', attrs: { cx: '13.5', cy: '6.5', r: '1' } },
    { tag: 'circle', attrs: { cx: '17.5', cy: '10.5', r: '1' } },
    { tag: 'circle', attrs: { cx: '8.5', cy: '7.5', r: '1' } },
    { tag: 'circle', attrs: { cx: '6.5', cy: '12.5', r: '1' } },
    { tag: 'path', attrs: { d: 'M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z' } },
  ],
  bolt: [
    { tag: 'polygon', attrs: { points: '13 2 3 14 12 14 11 22 21 10 12 10 13 2' } },
  ],
  gamepad: [
    { tag: 'line', attrs: { x1: '6', y1: '12', x2: '10', y2: '12' } },
    { tag: 'line', attrs: { x1: '8', y1: '10', x2: '8', y2: '14' } },
    { tag: 'circle', attrs: { cx: '15', cy: '13', r: '1' } },
    { tag: 'circle', attrs: { cx: '18', cy: '11', r: '1' } },
    { tag: 'rect', attrs: { x: '2', y: '6', width: '20', height: '12', rx: '4' } },
  ],
  camera: [
    { tag: 'path', attrs: { d: 'M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z' } },
    { tag: 'circle', attrs: { cx: '12', cy: '13', r: '4' } },
  ],
  layers: [
    { tag: 'polygon', attrs: { points: '12 2 2 7 12 12 22 7 12 2' } },
    { tag: 'polyline', attrs: { points: '2 17 12 22 22 17' } },
    { tag: 'polyline', attrs: { points: '2 12 12 17 22 12' } },
  ],
  heart: [
    { tag: 'path', attrs: { d: 'M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z' } },
  ],
  film: [
    { tag: 'rect', attrs: { x: '2', y: '2', width: '20', height: '20', rx: '2.18', ry: '2.18' } },
    { tag: 'line', attrs: { x1: '7', y1: '2', x2: '7', y2: '22' } },
    { tag: 'line', attrs: { x1: '17', y1: '2', x2: '17', y2: '22' } },
    { tag: 'line', attrs: { x1: '2', y1: '12', x2: '22', y2: '12' } },
  ],
  sparkles: [
    { tag: 'path', attrs: { d: 'M12 3l1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2L12 3z' } },
    { tag: 'path', attrs: { d: 'M19 3l.7 2.1L22 6l-2.3.9L19 9l-.7-2.1L16 6l2.3-.9L19 3z' } },
  ],
  rocket: [
    { tag: 'path', attrs: { d: 'M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z' } },
    { tag: 'path', attrs: { d: 'M12 15l-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z' } },
    { tag: 'path', attrs: { d: 'M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0' } },
    { tag: 'path', attrs: { d: 'M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5' } },
  ],
  wrench: [
    { tag: 'path', attrs: { d: 'M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z' } },
  ],
  shield: [
    { tag: 'path', attrs: { d: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z' } },
  ],
  music: [
    { tag: 'path', attrs: { d: 'M9 18V5l12-2v13' } },
    { tag: 'circle', attrs: { cx: '6', cy: '18', r: '3' } },
    { tag: 'circle', attrs: { cx: '18', cy: '16', r: '3' } },
  ],
  globe: [
    { tag: 'circle', attrs: { cx: '12', cy: '12', r: '10' } },
    { tag: 'line', attrs: { x1: '2', y1: '12', x2: '22', y2: '12' } },
    { tag: 'path', attrs: { d: 'M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z' } },
  ],
});

function getDefaultStorage() {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch (_) {
    return null;
  }
}

export function generateFolderId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `fld_${crypto.randomUUID()}`;
  }
  return `fld_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function generateDeleteCode(randomFn = Math.random) {
  const n = Math.floor(1000 + Math.max(0, Math.min(0.999999, Number(randomFn()) || 0)) * 9000);
  return String(n);
}

export function sanitizeFolderName(name, fallback = 'Nueva carpeta') {
  const cleaned = String(name || '')
    .trim()
    .replace(/[\\/:*?"<>|\x00-\x1f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .slice(0, 60);
  return cleaned || fallback;
}

export function toDeviceFolderName(name) {
  return sanitizeStorageFilename(String(name || '').trim() || 'carpeta', 'carpeta').slice(0, 60);
}

export function createEmptyHubStore() {
  return {
    version: 1,
    folders: [],
    projectFolderMap: {},
    itemOrder: {},
  };
}

export function normalizeHubStore(raw) {
  const base = createEmptyHubStore();
  if (!raw || typeof raw !== 'object') return base;

  const folders = [];
  const seenIds = new Set();
  if (Array.isArray(raw.folders)) {
    for (const f of raw.folders) {
      if (!f || typeof f !== 'object' || !f.id) continue;
      const id = String(f.id).trim();
      if (!id || seenIds.has(id)) continue;
      seenIds.add(id);
      const iconKey = FOLDER_ICON_KEYS.includes(f.icon) ? f.icon : 'folder';
      const customIconDataUrl =
        typeof f.customIconDataUrl === 'string' && /^data:image\//i.test(f.customIconDataUrl)
          ? f.customIconDataUrl
          : null;
      const color =
        typeof f.color === 'string' && /^#[0-9a-f]{3,6}$/i.test(f.color.trim())
          ? f.color.trim()
          : '';
      const parentId = f.parentId && String(f.parentId) !== id ? String(f.parentId) : null;
      folders.push({
        id,
        name: sanitizeFolderName(f.name, 'Carpeta'),
        deviceName: f.deviceName ? toDeviceFolderName(f.deviceName) : toDeviceFolderName(f.name),
        icon: iconKey,
        customIconDataUrl,
        color,
        parentId,
        createdAt: Number(f.createdAt) || Date.now(),
        updatedAt: Number(f.updatedAt) || Date.now(),
      });
    }
  }

  // Drop dangling or self-referencing parentIds and break any cycles
  const byId = new Map(folders.map((f) => [f.id, f]));
  for (const f of folders) {
    if (f.parentId && !byId.has(f.parentId)) {
      f.parentId = null;
    }
  }
  for (const f of folders) {
    const visited = new Set([f.id]);
    let cur = f.parentId;
    while (cur) {
      if (visited.has(cur)) {
        f.parentId = null;
        break;
      }
      visited.add(cur);
      cur = byId.get(cur)?.parentId || null;
    }
  }

  const projectFolderMap = {};
  if (raw.projectFolderMap && typeof raw.projectFolderMap === 'object') {
    for (const [pid, fid] of Object.entries(raw.projectFolderMap)) {
      if (!pid || !fid) continue;
      const fidStr = String(fid);
      if (seenIds.has(fidStr)) {
        projectFolderMap[String(pid)] = fidStr;
      }
    }
  }

  const itemOrder = {};
  if (raw.itemOrder && typeof raw.itemOrder === 'object') {
    for (const [scope, list] of Object.entries(raw.itemOrder)) {
      if (Array.isArray(list)) {
        itemOrder[String(scope)] = list.filter((k) => typeof k === 'string' && k.length > 0);
      }
    }
  }

  return { version: 1, folders, projectFolderMap, itemOrder };
}

export function readHubStore(storage = getDefaultStorage()) {
  if (!storage || typeof storage.getItem !== 'function') return createEmptyHubStore();
  try {
    const raw = storage.getItem(FOLDERS_STORAGE_KEY);
    if (!raw) return createEmptyHubStore();
    return normalizeHubStore(JSON.parse(raw));
  } catch (_) {
    return createEmptyHubStore();
  }
}

export function writeHubStore(store, storage = getDefaultStorage()) {
  const clean = normalizeHubStore(store);
  if (storage && typeof storage.setItem === 'function') {
    try {
      storage.setItem(FOLDERS_STORAGE_KEY, JSON.stringify(clean));
    } catch (_) {}
  }
  return clean;
}

export function orderScopeKey(parentFolderId = null) {
  return parentFolderId ? `folder:${parentFolderId}` : 'root';
}

export function createFolderRecord(
  { name, icon = 'folder', color = '', customIconDataUrl = null, parentId = null, deviceName = '' } = {},
  storage = getDefaultStorage()
) {
  const store = readHubStore(storage);
  const now = Date.now();
  const safeName = sanitizeFolderName(name, `Carpeta ${store.folders.length + 1}`);
  const folder = {
    id: generateFolderId(),
    name: safeName,
    deviceName: deviceName ? toDeviceFolderName(deviceName) : toDeviceFolderName(safeName),
    icon: FOLDER_ICON_KEYS.includes(icon) ? icon : 'folder',
    customIconDataUrl:
      typeof customIconDataUrl === 'string' && /^data:image\//i.test(customIconDataUrl)
        ? customIconDataUrl
        : null,
    color: typeof color === 'string' && /^#[0-9a-f]{3,6}$/i.test(color.trim()) ? color.trim() : '',
    parentId: parentId || null,
    createdAt: now,
    updatedAt: now,
  };
  store.folders.push(folder);
  const scope = orderScopeKey(folder.parentId);
  const prevOrder = Array.isArray(store.itemOrder[scope]) ? store.itemOrder[scope] : [];
  store.itemOrder[scope] = [`fld:${folder.id}`, ...prevOrder];
  writeHubStore(store, storage);
  return { folder, store };
}

export function updateFolderRecord(folderId, patch = {}, storage = getDefaultStorage()) {
  const store = readHubStore(storage);
  const idx = store.folders.findIndex((f) => f.id === folderId);
  if (idx < 0) return null;
  const prev = store.folders[idx];
  const nextName = patch.name !== undefined ? sanitizeFolderName(patch.name, prev.name) : prev.name;
  const next = {
    ...prev,
    name: nextName,
    deviceName:
      patch.deviceName !== undefined
        ? toDeviceFolderName(patch.deviceName)
        : patch.name !== undefined
          ? toDeviceFolderName(nextName)
          : prev.deviceName,
    icon: patch.icon !== undefined && FOLDER_ICON_KEYS.includes(patch.icon) ? patch.icon : prev.icon,
    customIconDataUrl:
      patch.customIconDataUrl !== undefined
        ? typeof patch.customIconDataUrl === 'string' && /^data:image\//i.test(patch.customIconDataUrl)
          ? patch.customIconDataUrl
          : null
        : prev.customIconDataUrl,
    color:
      patch.color !== undefined
        ? typeof patch.color === 'string' && /^#[0-9a-f]{3,6}$/i.test(patch.color.trim())
          ? patch.color.trim()
          : ''
        : prev.color,
    updatedAt: Date.now(),
  };
  store.folders[idx] = next;
  writeHubStore(store, storage);
  return { prev, folder: next, store };
}

export function assignProjectToFolder(projectId, folderId, storage = getDefaultStorage()) {
  if (!projectId) return readHubStore(storage);
  const store = readHubStore(storage);
  const prevFolderId = store.projectFolderMap[projectId] || null;
  const nextFolderId = folderId && store.folders.some((f) => f.id === folderId) ? folderId : null;

  if (prevFolderId === nextFolderId) return store;

  // Remove from previous scope order
  const prevScope = orderScopeKey(prevFolderId);
  if (Array.isArray(store.itemOrder[prevScope])) {
    store.itemOrder[prevScope] = store.itemOrder[prevScope].filter((k) => k !== `proj:${projectId}`);
  }

  if (nextFolderId) {
    store.projectFolderMap[projectId] = nextFolderId;
  } else {
    delete store.projectFolderMap[projectId];
  }

  // Add to target scope order (front)
  const nextScope = orderScopeKey(nextFolderId);
  const list = Array.isArray(store.itemOrder[nextScope]) ? store.itemOrder[nextScope] : [];
  store.itemOrder[nextScope] = [`proj:${projectId}`, ...list.filter((k) => k !== `proj:${projectId}`)];

  return writeHubStore(store, storage);
}

export function setScopeItemOrder(parentFolderId, keys, storage = getDefaultStorage()) {
  const store = readHubStore(storage);
  const scope = orderScopeKey(parentFolderId);
  store.itemOrder[scope] = Array.isArray(keys) ? keys.filter((k) => typeof k === 'string') : [];
  return writeHubStore(store, storage);
}

export function getFolderPath(folderId, store = readHubStore()) {
  if (!folderId || !store?.folders) return [];
  const byId = new Map(store.folders.map((f) => [f.id, f]));
  const chain = [];
  const seen = new Set();
  let cur = byId.get(folderId) || null;
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id);
    chain.push(cur);
    cur = cur.parentId ? byId.get(cur.parentId) || null : null;
  }
  chain.reverse();
  return chain;
}

export function getChildFolders(parentFolderId = null, store = readHubStore()) {
  const target = parentFolderId || null;
  return (store?.folders || []).filter((f) => (f.parentId || null) === target);
}

export function getDescendantFolderIds(folderId, store = readHubStore()) {
  if (!folderId || !store?.folders) return [];
  const out = [];
  const seen = new Set([folderId]);
  const queue = [folderId];
  while (queue.length > 0) {
    const cur = queue.shift();
    for (const f of store.folders) {
      if ((f.parentId || null) === cur && !seen.has(f.id)) {
        seen.add(f.id);
        out.push(f.id);
        queue.push(f.id);
      }
    }
  }
  return out;
}

export function canMoveFolderToParent(folderId, targetParentId = null, store = readHubStore()) {
  if (!folderId) return false;
  const folder = getFolderById(folderId, store);
  if (!folder) return false;
  const nextParent = targetParentId || null;
  if (nextParent === folderId) return false;
  if (nextParent !== null && !getFolderById(nextParent, store)) return false;
  const descendants = new Set(getDescendantFolderIds(folderId, store));
  if (nextParent && descendants.has(nextParent)) return false;
  return true;
}

export function getFolderRelativeDevicePath(folderId, store = readHubStore()) {
  const chain = getFolderPath(folderId, store);
  if (!chain.length) return '';
  return chain
    .map((f) => toDeviceFolderName(f.deviceName || f.name))
    .filter(Boolean)
    .join('/');
}

export function flattenFoldersTree(store = readHubStore(), { excludeFolderId = null } = {}) {
  const excluded = new Set();
  if (excludeFolderId) {
    excluded.add(excludeFolderId);
    for (const did of getDescendantFolderIds(excludeFolderId, store)) {
      excluded.add(did);
    }
  }
  const result = [];
  const visit = (parentId, depth, trail) => {
    const children = getChildFolders(parentId, store);
    for (const folder of children) {
      if (excluded.has(folder.id)) continue;
      const nextTrail = [...trail, folder.name];
      result.push({
        folder,
        depth,
        pathLabel: nextTrail.join(' / '),
      });
      visit(folder.id, depth + 1, nextTrail);
    }
  };
  visit(null, 0, []);
  return result;
}

export function moveFolderToParent(folderId, targetParentId = null, storage = getDefaultStorage()) {
  const store = readHubStore(storage);
  if (!canMoveFolderToParent(folderId, targetParentId, store)) {
    return { ok: false, store, prevParentId: null, nextParentId: null };
  }
  const folder = store.folders.find((f) => f.id === folderId);
  const prevParentId = folder.parentId || null;
  const nextParentId = targetParentId || null;
  if (prevParentId === nextParentId) {
    return { ok: true, changed: false, store, folder, prevParentId, nextParentId };
  }

  const prevScope = orderScopeKey(prevParentId);
  if (Array.isArray(store.itemOrder[prevScope])) {
    store.itemOrder[prevScope] = store.itemOrder[prevScope].filter((k) => k !== `fld:${folderId}`);
  }
  folder.parentId = nextParentId;
  folder.updatedAt = Date.now();

  const nextScope = orderScopeKey(nextParentId);
  const nextOrder = Array.isArray(store.itemOrder[nextScope]) ? store.itemOrder[nextScope] : [];
  store.itemOrder[nextScope] = [`fld:${folderId}`, ...nextOrder.filter((k) => k !== `fld:${folderId}`)];

  const saved = writeHubStore(store, storage);
  return { ok: true, changed: true, store: saved, folder, prevParentId, nextParentId };
}

export function removeFolderRecord(
  folderId,
  storage = getDefaultStorage(),
  { keepContents = false } = {}
) {
  const store = readHubStore(storage);
  const idx = store.folders.findIndex((f) => f.id === folderId);
  if (idx < 0) {
    return { removedFolder: null, removedFolderIds: [], removedProjectIds: [], keptProjectIds: [], keptChildFolderIds: [], store };
  }
  const removedFolder = store.folders[idx];
  const parentId = removedFolder.parentId || null;
  const parentScope = orderScopeKey(parentId);
  const prevParentOrder = Array.isArray(store.itemOrder[parentScope])
    ? store.itemOrder[parentScope].filter((k) => k !== `fld:${folderId}`)
    : [];

  if (keepContents) {
    store.folders.splice(idx, 1);
    const keptChildFolderIds = [];
    const keptProjectIds = [];
    const promotedKeys = [];

    for (const f of store.folders) {
      if ((f.parentId || null) === folderId) {
        f.parentId = parentId;
        f.updatedAt = Date.now();
        keptChildFolderIds.push(f.id);
        promotedKeys.push(`fld:${f.id}`);
      }
    }
    for (const [pid, fid] of Object.entries(store.projectFolderMap)) {
      if (fid === folderId) {
        keptProjectIds.push(pid);
        if (parentId) {
          store.projectFolderMap[pid] = parentId;
        } else {
          delete store.projectFolderMap[pid];
        }
        promotedKeys.push(`proj:${pid}`);
      }
    }

    store.itemOrder[parentScope] = [
      ...promotedKeys,
      ...prevParentOrder.filter((k) => !promotedKeys.includes(k)),
    ];
    delete store.itemOrder[orderScopeKey(folderId)];

    writeHubStore(store, storage);
    return {
      removedFolder,
      removedFolderIds: [folderId],
      removedProjectIds: [],
      keptProjectIds,
      keptChildFolderIds,
      store,
    };
  }

  // Recursive delete: remove folder + all descendants and report every mapped project inside
  const toRemoveSet = new Set([folderId, ...getDescendantFolderIds(folderId, store)]);
  const removedFolderIds = Array.from(toRemoveSet);
  store.folders = store.folders.filter((f) => !toRemoveSet.has(f.id));

  const removedProjectIds = [];
  for (const [pid, fid] of Object.entries(store.projectFolderMap)) {
    if (toRemoveSet.has(fid)) {
      removedProjectIds.push(pid);
      delete store.projectFolderMap[pid];
    }
  }

  store.itemOrder[parentScope] = prevParentOrder;
  for (const rid of removedFolderIds) {
    delete store.itemOrder[orderScopeKey(rid)];
  }

  writeHubStore(store, storage);
  return {
    removedFolder,
    removedFolderIds,
    removedProjectIds,
    keptProjectIds: [],
    keptChildFolderIds: [],
    store,
  };
}

export function getFolderById(folderId, store = readHubStore()) {
  if (!folderId) return null;
  return store.folders.find((f) => f.id === folderId) || null;
}

export function getFolderProjectIds(folderId, store = readHubStore()) {
  const out = [];
  for (const [pid, fid] of Object.entries(store.projectFolderMap || {})) {
    if (fid === folderId) out.push(pid);
  }
  return out;
}

export function getFolderTreeProjectIds(folderId, store = readHubStore()) {
  if (!folderId) return [];
  const scopeSet = new Set([folderId, ...getDescendantFolderIds(folderId, store)]);
  const out = [];
  for (const [pid, fid] of Object.entries(store.projectFolderMap || {})) {
    if (scopeSet.has(fid)) out.push(pid);
  }
  return out;
}

export function computeFolderStats(projects = []) {
  const list = Array.isArray(projects) ? projects : [];
  let projectCount = 0;
  let totalBytes = 0;
  let objectCount = 0;
  let clipCount = 0;
  for (const p of list) {
    if (!p || typeof p !== 'object') continue;
    projectCount++;
    totalBytes += Math.max(0, Number(p.sizeBytes) || 0);
    objectCount += Math.max(0, Number(p.objectCount) || 0);
    clipCount += Math.max(0, Number(p.clipCount) || 0);
  }
  return {
    projectCount,
    totalBytes,
    objectCount,
    clipCount,
  };
}

export function mergeDiscoveredDeviceFolders(discoveredFolders = [], storage = getDefaultStorage()) {
  if (!Array.isArray(discoveredFolders) || !discoveredFolders.length) {
    return { store: readHubStore(storage), createdFolders: [] };
  }
  const store = readHubStore(storage);
  const createdFolders = [];
  let changed = false;

  // Sort shallower folders first so parents exist before children
  const sorted = discoveredFolders.slice().sort((a, b) => {
    const pa = typeof a === 'object' ? String(a?.relativePath || a?.name || '') : String(a || '');
    const pb = typeof b === 'object' ? String(b?.relativePath || b?.name || '') : String(b || '');
    return pa.split('/').length - pb.split('/').length;
  });

  const pathToFolderId = new Map();
  for (const f of store.folders) {
    const rel = getFolderRelativeDevicePath(f.id, store).toLowerCase();
    if (rel) pathToFolderId.set(rel, f.id);
  }

  for (const entry of sorted) {
    const relPathRaw = typeof entry === 'object' && entry?.relativePath ? String(entry.relativePath) : '';
    const segments = relPathRaw
      ? relPathRaw.split('/').map((s) => s.trim()).filter(Boolean)
      : [typeof entry === 'string' ? entry : String(entry?.name || '')].filter(Boolean);
    if (!segments.length) continue;

    let parentId = null;
    let currentFolder = null;
    let runningRel = '';
    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      const safeDevice = toDeviceFolderName(seg);
      const cleanName = sanitizeFolderName(seg.replace(/_/g, ' '), '');
      if (!cleanName || !safeDevice) continue;
      runningRel = runningRel ? `${runningRel}/${safeDevice}` : safeDevice;
      const relKey = runningRel.toLowerCase();

      let existing = pathToFolderId.has(relKey)
        ? store.folders.find((f) => f.id === pathToFolderId.get(relKey))
        : null;
      if (!existing) {
        existing = store.folders.find(
          (f) =>
            (f.parentId || null) === parentId &&
            ((f.deviceName && f.deviceName.toLowerCase() === safeDevice.toLowerCase()) ||
              f.name.toLowerCase() === cleanName.toLowerCase())
        );
      }
      if (!existing) {
        const now = Date.now();
        existing = {
          id: generateFolderId(),
          name: cleanName,
          deviceName: safeDevice,
          icon: 'folder',
          customIconDataUrl: null,
          color: '',
          parentId,
          createdAt: now,
          updatedAt: now,
        };
        store.folders.push(existing);
        createdFolders.push(existing);
        const scope = orderScopeKey(parentId);
        const prevOrder = Array.isArray(store.itemOrder[scope]) ? store.itemOrder[scope] : [];
        store.itemOrder[scope] = [...prevOrder, `fld:${existing.id}`];
        changed = true;
      }
      pathToFolderId.set(relKey, existing.id);
      parentId = existing.id;
      currentFolder = existing;
    }

    if (currentFolder) {
      const projIds = Array.isArray(entry?.projectIds) ? entry.projectIds : [];
      for (const pid of projIds) {
        if (pid && !store.projectFolderMap[pid]) {
          store.projectFolderMap[pid] = currentFolder.id;
          changed = true;
        }
      }
    }
  }

  if (changed) {
    writeHubStore(store, storage);
  }
  return { store, createdFolders };
}

export function applyCustomItemOrder(items, parentFolderId = null, store = readHubStore()) {
  const scope = orderScopeKey(parentFolderId);
  const order = store.itemOrder?.[scope];
  if (!Array.isArray(order) || order.length === 0) return items;
  const pos = new Map();
  order.forEach((key, idx) => pos.set(key, idx));
  return items.slice().sort((a, b) => {
    const ka = a.kind === 'folder' ? `fld:${a.data.id}` : `proj:${a.data.id}`;
    const kb = b.kind === 'folder' ? `fld:${b.data.id}` : `proj:${b.data.id}`;
    const pa = pos.has(ka) ? pos.get(ka) : Number.MAX_SAFE_INTEGER;
    const pb = pos.has(kb) ? pos.get(kb) : Number.MAX_SAFE_INTEGER;
    if (pa !== pb) return pa - pb;
    return 0;
  });
}

export function reorderKeys(list, draggedKey, targetKey, placeAfter = false) {
  const next = list.filter((k) => k !== draggedKey);
  const targetIdx = next.indexOf(targetKey);
  if (targetIdx < 0) {
    next.push(draggedKey);
    return next;
  }
  next.splice(placeAfter ? targetIdx + 1 : targetIdx, 0, draggedKey);
  return next;
}
