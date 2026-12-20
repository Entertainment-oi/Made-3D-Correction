import { ensureJsonSerializableSceneData, buildProjectJsonBlob } from './project/serializer/buffers.js';
import { markBrowserDownloadActive } from './ui/pwa.js';
import { openSyncProgress } from './ui/syncProgress.js';
import { setNativeTransferProgressSuppressed } from './ui/transferProgress.js';

export const STORAGE_PREFS_KEY = 'made3d_storage_mode_v1';
export const REQUIRED_STORAGE_FOLDERS = Object.freeze([
  'proyectos',
  'controles',
  'exportaciones',
  'Mis cosas',
]);

const HANDLE_DB_NAME = 'made3d_device_storage_db';
const HANDLE_DB_VERSION = 1;
const HANDLE_STORE_NAME = 'handles';
const ROOT_HANDLE_KEY = 'workspace_root';

let _handleDbPromise = null;
const _pendingControlSyncTimers = new Map();
const _projectSyncQueues = new Map();

export function createDefaultStoragePreferences() {
  return {
    mode: 'browser',
    folderName: '',
    lastSyncAt: 0,
    subfolders: {
      proyectos: false,
      controles: false,
      exportaciones: false,
      'Mis cosas': false,
    },
    subfolderStatuses: {
      proyectos: 'pending',
      controles: 'pending',
      exportaciones: 'pending',
      'Mis cosas': 'pending',
    },
  };
}

export function normalizeStoragePreferences(raw) {
  const base = createDefaultStoragePreferences();
  if (!raw || typeof raw !== 'object') return base;
  const mode = raw.mode === 'folder' ? 'folder' : 'browser';
  const folderName = typeof raw.folderName === 'string' ? raw.folderName.trim().slice(0, 120) : '';
  const lastSyncAt = Number.isFinite(Number(raw.lastSyncAt)) ? Math.max(0, Number(raw.lastSyncAt)) : 0;

  const subfolders = {};
  const subfolderStatuses = {};
  for (const name of REQUIRED_STORAGE_FOLDERS) {
    subfolders[name] = Boolean(raw.subfolders?.[name]);
    const st = raw.subfolderStatuses?.[name];
    subfolderStatuses[name] =
      st === 'existing' || st === 'created' || st === 'error' ? st : subfolders[name] ? 'existing' : 'pending';
  }

  return {
    mode,
    folderName,
    lastSyncAt,
    subfolders,
    subfolderStatuses,
  };
}

export function readStoragePreferences(
  storage = typeof localStorage !== 'undefined' ? localStorage : null
) {
  if (!storage) return createDefaultStoragePreferences();
  try {
    const raw = storage.getItem(STORAGE_PREFS_KEY);
    if (!raw) return createDefaultStoragePreferences();
    return normalizeStoragePreferences(JSON.parse(raw));
  } catch (_) {
    return createDefaultStoragePreferences();
  }
}

export function hasExplicitStoragePreference(
  storage = typeof localStorage !== 'undefined' ? localStorage : null
) {
  if (!storage || typeof storage.getItem !== 'function') return false;
  try {
    const raw = storage.getItem(STORAGE_PREFS_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    return Boolean(
      parsed &&
        typeof parsed === 'object' &&
        (parsed.mode === 'browser' || parsed.mode === 'folder')
    );
  } catch (_) {
    return false;
  }
}

export function writeStoragePreferences(
  patchOrPrefs,
  storage = typeof localStorage !== 'undefined' ? localStorage : null
) {
  const current = readStoragePreferences(storage);
  const merged = normalizeStoragePreferences({
    ...current,
    ...(patchOrPrefs && typeof patchOrPrefs === 'object' ? patchOrPrefs : {}),
    subfolders: {
      ...current.subfolders,
      ...(patchOrPrefs?.subfolders || {}),
    },
    subfolderStatuses: {
      ...current.subfolderStatuses,
      ...(patchOrPrefs?.subfolderStatuses || {}),
    },
  });
  if (storage) {
    try {
      storage.setItem(STORAGE_PREFS_KEY, JSON.stringify(merged));
    } catch (_) {
      /* ignore */
    }
  }
  return merged;
}

export function syncStoragePreferencesAcrossTabs(onChange) {
  if (typeof window === 'undefined' || typeof onChange !== 'function') {
    return () => {};
  }
  const handler = (e) => {
    if (e.key === STORAGE_PREFS_KEY) {
      onChange(readStoragePreferences());
    }
  };
  window.addEventListener('storage', handler);
  return () => window.removeEventListener('storage', handler);
}

export function isCrossOriginIframe(win = typeof window !== 'undefined' ? window : null) {
  if (!win) return false;
  try {
    if (!win.top || win.self === win.top) return false;
  } catch (_) {
    return true;
  }
  try {
    const ancestorOrigins = win.location?.ancestorOrigins;
    if (ancestorOrigins && ancestorOrigins.length > 0) {
      const ownOrigin = win.location.origin;
      for (let i = 0; i < ancestorOrigins.length; i++) {
        if (ancestorOrigins[i] !== ownOrigin) return true;
      }
    }
    void win.top.location.href;
    return false;
  } catch (_) {
    return true;
  }
}

export function getDeviceFolderCapability(win = typeof window !== 'undefined' ? window : null) {
  const hasPickerApi = Boolean(win && typeof win.showDirectoryPicker === 'function');
  const blockedByIframe = isCrossOriginIframe(win);
  return {
    hasPickerApi,
    blockedByIframe,
    supported: hasPickerApi && !blockedByIframe,
  };
}

export function isDeviceFolderSupported(win = typeof window !== 'undefined' ? window : null) {
  return getDeviceFolderCapability(win).supported;
}

export function sanitizeStorageId(id) {
  return String(id || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_');
}

export function sanitizeStorageFilename(rawName, fallback = 'archivo') {
  const cleaned = String(rawName || '')
    .replace(/\0/g, '')
    .replace(/\.\.+/g, '_')
    .replace(/[<>:"/\\|?*\x00-\x1f]+/g, '_')
    .replace(/\s+/g, '_')
    .replace(/^[._]+|[._]+$/g, '');
  if (!cleaned) return fallback;
  return cleaned.slice(0, 140);
}

export function buildProjectStorageFilename(project) {
  const safeId = sanitizeStorageId(project?.id) || 'sin_id';
  const rawName = String(project?.name || 'proyecto').trim() || 'proyecto';
  const base = sanitizeStorageFilename(rawName, 'proyecto').slice(0, 80);
  return `${base}__${safeId}.made3d`;
}

export function buildMyThingStorageFilename(record) {
  const safeId = sanitizeStorageId(record?.id) || 'sin_id';
  const rawName = String(record?.name || 'elemento').trim() || 'elemento';
  const base = sanitizeStorageFilename(rawName, 'elemento').slice(0, 80);
  return `${base}__${safeId}.m3dthing.json`;
}

const HANDLE_DB_TIMEOUT_MS = 3000;

function openHandleDatabase() {
  if (_handleDbPromise) return _handleDbPromise;
  _handleDbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined' || !indexedDB || typeof indexedDB.open !== 'function') {
      _handleDbPromise = null;
      reject(new Error('IndexedDB no disponible.'));
      return;
    }
    let settled = false;
    let timer = null;
    const cleanup = () => {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
    };
    const fail = (err) => {
      if (settled) return;
      settled = true;
      cleanup();
      _handleDbPromise = null;
      reject(err);
    };
    if (typeof setTimeout === 'function') {
      timer = setTimeout(() => {
        fail(new Error('Tiempo agotado al abrir almacenamiento de carpeta.'));
      }, HANDLE_DB_TIMEOUT_MS);
      timer?.unref?.();
    }
    let req;
    try {
      req = indexedDB.open(HANDLE_DB_NAME, HANDLE_DB_VERSION);
    } catch (err) {
      fail(err || new Error('No se pudo abrir almacenamiento de carpeta.'));
      return;
    }
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(HANDLE_STORE_NAME)) {
        db.createObjectStore(HANDLE_STORE_NAME);
      }
    };
    req.onsuccess = () => {
      if (settled) {
        try {
          req.result?.close?.();
        } catch (_) {}
        return;
      }
      settled = true;
      cleanup();
      const db = req.result;
      if (db) {
        db.onversionchange = () => {
          try {
            db.close();
          } catch (_) {}
          _handleDbPromise = null;
        };
        db.onclose = () => {
          _handleDbPromise = null;
        };
      }
      resolve(db);
    };
    req.onerror = () => fail(req.error || new Error('No se pudo abrir almacenamiento de carpeta.'));
    req.onblocked = () => fail(new Error('El almacenamiento de carpeta está bloqueado.'));
  });
  return _handleDbPromise;
}

export async function saveDirectoryHandle(handle) {
  if (!handle || typeof indexedDB === 'undefined') return false;
  try {
    const db = await openHandleDatabase();
    return await new Promise((resolve) => {
      let settled = false;
      const done = (val) => {
        if (settled) return;
        settled = true;
        if (timer) clearTimeout(timer);
        resolve(val);
      };
      const timer = typeof setTimeout === 'function' ? setTimeout(() => done(false), HANDLE_DB_TIMEOUT_MS) : null;
      timer?.unref?.();
      const tx = db.transaction(HANDLE_STORE_NAME, 'readwrite');
      tx.onerror = () => done(false);
      tx.onabort = () => done(false);
      const store = tx.objectStore(HANDLE_STORE_NAME);
      const req = store.put(handle, ROOT_HANDLE_KEY);
      req.onsuccess = () => done(true);
      req.onerror = () => done(false);
    });
  } catch (_) {
    return false;
  }
}

// En la app Android (WebView) la carpeta elegida es un objeto propio (made3d_native_bridge.js).
// IndexedDB solo guarda sus datos, no sus métodos: el puente los vuelve a montar al leerla.
function rehydrateSavedHandle(saved) {
  if (!saved || typeof saved !== 'object' || !saved.__m3dNative) return saved;
  try {
    const fn = typeof window !== 'undefined' ? window.__made3dRehydrateHandle : null;
    return typeof fn === 'function' ? fn(saved) || null : null;
  } catch (_) {
    return null;
  }
}

export async function getSavedDirectoryHandle() {
  if (typeof indexedDB === 'undefined') return null;
  try {
    const db = await openHandleDatabase();
    return await new Promise((resolve) => {
      let settled = false;
      const done = (val) => {
        if (settled) return;
        settled = true;
        if (timer) clearTimeout(timer);
        resolve(val);
      };
      const timer = typeof setTimeout === 'function' ? setTimeout(() => done(null), HANDLE_DB_TIMEOUT_MS) : null;
      timer?.unref?.();
      const tx = db.transaction(HANDLE_STORE_NAME, 'readonly');
      tx.onerror = () => done(null);
      tx.onabort = () => done(null);
      const store = tx.objectStore(HANDLE_STORE_NAME);
      const req = store.get(ROOT_HANDLE_KEY);
      req.onsuccess = () => done(rehydrateSavedHandle(req.result || null));
      req.onerror = () => done(null);
    });
  } catch (_) {
    return null;
  }
}

export async function clearSavedDirectoryHandle() {
  if (typeof indexedDB === 'undefined') return false;
  try {
    const db = await openHandleDatabase();
    return await new Promise((resolve) => {
      let settled = false;
      const done = (val) => {
        if (settled) return;
        settled = true;
        if (timer) clearTimeout(timer);
        resolve(val);
      };
      const timer = typeof setTimeout === 'function' ? setTimeout(() => done(false), HANDLE_DB_TIMEOUT_MS) : null;
      timer?.unref?.();
      const tx = db.transaction(HANDLE_STORE_NAME, 'readwrite');
      tx.onerror = () => done(false);
      tx.onabort = () => done(false);
      const store = tx.objectStore(HANDLE_STORE_NAME);
      const req = store.delete(ROOT_HANDLE_KEY);
      req.onsuccess = () => done(true);
      req.onerror = () => done(false);
    });
  } catch (_) {
    return false;
  }
}

export async function verifyDirectoryPermission(handle, { request = false } = {}) {
  if (!handle) return 'unavailable';
  const opts = { mode: 'readwrite' };
  try {
    let perm = 'granted';
    if (typeof handle.queryPermission === 'function') {
      perm = await handle.queryPermission(opts);
    }
    if (perm === 'granted') return 'granted';
    if (request && typeof handle.requestPermission === 'function') {
      perm = await handle.requestPermission(opts);
    }
    return perm || 'prompt';
  } catch (_) {
    return 'denied';
  }
}

export async function inspectAndEnsureSubfolders(rootHandle, { createMissing = true, storage } = {}) {
  if (!rootHandle || typeof rootHandle.getDirectoryHandle !== 'function') {
    const errorStatuses = {};
    for (const folder of REQUIRED_STORAGE_FOLDERS) errorStatuses[folder] = 'error';
    return {
      ok: false,
      folderName: '',
      statuses: errorStatuses,
      existing: [],
      created: [],
      missing: [...REQUIRED_STORAGE_FOLDERS],
      handles: {},
    };
  }

  const statuses = {};
  const subfolders = {};
  const existing = [];
  const created = [];
  const missing = [];
  const handles = {};

  for (const folderName of REQUIRED_STORAGE_FOLDERS) {
    try {
      const dir = await rootHandle.getDirectoryHandle(folderName, { create: false });
      statuses[folderName] = 'existing';
      subfolders[folderName] = true;
      handles[folderName] = dir;
      existing.push(folderName);
    } catch (err) {
      if (!createMissing) {
        statuses[folderName] = 'pending';
        subfolders[folderName] = false;
        missing.push(folderName);
        continue;
      }
      try {
        const dir = await rootHandle.getDirectoryHandle(folderName, { create: true });
        statuses[folderName] = 'created';
        subfolders[folderName] = true;
        handles[folderName] = dir;
        created.push(folderName);
      } catch (_) {
        statuses[folderName] = 'error';
        subfolders[folderName] = false;
        missing.push(folderName);
      }
    }
  }

  const folderName = String(rootHandle.name || '').trim() || 'Carpeta seleccionada';
  if (storage !== null) {
    writeStoragePreferences(
      {
        folderName,
        subfolders,
        subfolderStatuses: statuses,
      },
      storage
    );
  }

  return {
    ok: missing.length === 0,
    folderName,
    statuses,
    existing,
    created,
    missing,
    handles,
  };
}

export async function pickDeviceFolderAndPrepare({
  pickerFn = undefined,
  win = typeof window !== 'undefined' ? window : null,
  storage = typeof localStorage !== 'undefined' ? localStorage : null,
  persistHandle = true,
} = {}) {
  const usingDefaultPicker = typeof pickerFn !== 'function';
  const capability = usingDefaultPicker ? getDeviceFolderCapability(win) : null;
  const resolvedPickerFn = usingDefaultPicker
    ? capability.supported
      ? (opts) => win.showDirectoryPicker(opts)
      : null
    : pickerFn;

  if (usingDefaultPicker && capability.blockedByIframe) {
    return {
      ok: false,
      unsupported: true,
      blockedByIframe: true,
      cancelled: false,
      error:
        'El navegador bloquea elegir carpetas dentro de una vista embebida. Ábrelo en una pestaña nueva.',
    };
  }

  if (!resolvedPickerFn) {
    return {
      ok: false,
      unsupported: true,
      blockedByIframe: false,
      cancelled: false,
      error: 'Tu navegador actual no permite elegir carpetas locales directamente.',
    };
  }

  let handle = null;
  try {
    try {
      handle = await resolvedPickerFn({ id: 'made3d_workspace', mode: 'readwrite' });
    } catch (firstErr) {
      if (firstErr?.name === 'TypeError') {
        handle = await resolvedPickerFn({ mode: 'readwrite' });
      } else {
        throw firstErr;
      }
    }
  } catch (err) {
    if (err?.name === 'AbortError') {
      return {
        ok: false,
        cancelled: true,
        unsupported: false,
        blockedByIframe: false,
        error: '',
      };
    }
    const msg = String(err?.message || '');
    const isIframeSecurityErr = /cross[- ]origin|sub[- ]?frames/i.test(msg);
    if (isIframeSecurityErr) {
      return {
        ok: false,
        cancelled: false,
        unsupported: true,
        blockedByIframe: true,
        error:
          'El navegador bloquea elegir carpetas dentro de una vista embebida. Ábrelo en una pestaña nueva.',
      };
    }
    if (/user gesture|user activation/i.test(msg)) {
      return {
        ok: false,
        cancelled: false,
        unsupported: false,
        blockedByIframe: false,
        error: 'Pulsa directamente el botón "Elegir carpeta" para abrir el selector del dispositivo.',
      };
    }
    if (err?.name === 'SecurityError' || err?.name === 'NotAllowedError') {
      return {
        ok: false,
        cancelled: false,
        unsupported: false,
        blockedByIframe: false,
        error:
          'El navegador no permitió acceder a esa carpeta. Prueba eligiendo o creando una subcarpeta dentro de Documentos.',
      };
    }
    return {
      ok: false,
      cancelled: false,
      unsupported: false,
      blockedByIframe: false,
      error: msg || 'No se pudo abrir el selector de carpetas.',
    };
  }

  if (!handle) {
    return {
      ok: false,
      cancelled: true,
      unsupported: false,
      blockedByIframe: false,
      error: '',
    };
  }

  const permission = await verifyDirectoryPermission(handle, { request: true });
  if (permission !== 'granted') {
    return {
      ok: false,
      cancelled: false,
      permission,
      error: 'Se necesita permiso de lectura y escritura en la carpeta.',
    };
  }

  if (persistHandle) {
    await saveDirectoryHandle(handle);
  }

  const inspected = await inspectAndEnsureSubfolders(handle, {
    createMissing: true,
    storage,
  });

  const nextSubfolders = {};
  for (const folder of REQUIRED_STORAGE_FOLDERS) {
    nextSubfolders[folder] = inspected.statuses[folder] !== 'error';
  }

  const prefs = writeStoragePreferences(
    {
      mode: 'folder',
      folderName: inspected.folderName || handle.name || 'Carpeta local',
      subfolders: nextSubfolders,
      subfolderStatuses: inspected.statuses,
    },
    storage
  );

  return {
    ok: inspected.ok,
    handle,
    permission,
    prefs,
    ...inspected,
  };
}

export async function getDeviceStorageStatus({
  requestPermission = false,
  storage = typeof localStorage !== 'undefined' ? localStorage : null,
  handleOverride = null,
  win = typeof window !== 'undefined' ? window : null,
} = {}) {
  const prefs = readStoragePreferences(storage);
  const capability = getDeviceFolderCapability(win);
  const supported = capability.supported;
  const handle = handleOverride || (await getSavedDirectoryHandle());

  if (!handle) {
    return {
      supported,
      hasPickerApi: capability.hasPickerApi,
      blockedByIframe: capability.blockedByIframe,
      prefs,
      hasHandle: false,
      permission: 'unavailable',
      handle: null,
    };
  }

  const permission = await verifyDirectoryPermission(handle, { request: requestPermission });
  let inspected = null;
  if (permission === 'granted') {
    inspected = await inspectAndEnsureSubfolders(handle, { createMissing: false, storage });
  }

  return {
    supported,
    hasPickerApi: capability.hasPickerApi,
    blockedByIframe: capability.blockedByIframe,
    prefs: readStoragePreferences(storage),
    hasHandle: true,
    permission,
    handle,
    inspected,
  };
}

function splitStorageFilenameParts(safeName) {
  const str = String(safeName || 'archivo');
  const dotIdx = str.lastIndexOf('.');
  if (dotIdx > 0 && dotIdx < str.length - 1) {
    return { stem: str.slice(0, dotIdx), ext: str.slice(dotIdx) };
  }
  return { stem: str, ext: '' };
}

async function entryExistsInDirectory(subDir, filename) {
  if (subDir && typeof subDir.getFileHandle === 'function') {
    try {
      await subDir.getFileHandle(filename, { create: false });
      return true;
    } catch (err) {
      if (err?.name === 'TypeMismatchError') return true;
    }
  }
  if (subDir && typeof subDir.getDirectoryHandle === 'function') {
    try {
      await subDir.getDirectoryHandle(filename, { create: false });
      return true;
    } catch (err) {
      if (err?.name === 'TypeMismatchError') return true;
    }
  }
  return false;
}

async function resolveUniqueFilenameInDirectory(subDir, safeName) {
  const existingLower = new Set();
  let hasListing = false;
  try {
    if (typeof subDir?.keys === 'function') {
      hasListing = true;
      for await (const entryName of subDir.keys()) {
        if (typeof entryName === 'string') existingLower.add(entryName.toLowerCase());
      }
    } else if (typeof subDir?.entries === 'function') {
      hasListing = true;
      for await (const [entryName] of subDir.entries()) {
        if (typeof entryName === 'string') existingLower.add(entryName.toLowerCase());
      }
    }
  } catch (_) {
    hasListing = false;
  }

  const exists = async (candidate) => {
    if (hasListing && existingLower.has(candidate.toLowerCase())) return true;
    return entryExistsInDirectory(subDir, candidate);
  };

  if (!(await exists(safeName))) return safeName;

  const { stem, ext } = splitStorageFilenameParts(safeName);
  const maxStemLen = Math.max(1, 140 - ext.length - 12);
  const cleanStem = stem.slice(0, maxStemLen) || 'archivo';

  for (let index = 1; index <= 999; index++) {
    const candidate = sanitizeStorageFilename(`${cleanStem}_(${index})${ext}`, 'archivo');
    if (!(await exists(candidate))) return candidate;
  }

  const fallbackTag = Date.now().toString(36);
  return sanitizeStorageFilename(`${cleanStem}_${fallbackTag}${ext}`, 'archivo');
}

export async function writeFileInSubfolder(rootHandle, subfolderName, filename, dataOrBlob, { uniqueName = false } = {}) {
  if (!rootHandle || !REQUIRED_STORAGE_FOLDERS.includes(subfolderName)) {
    throw new Error('Subcarpeta de almacenamiento inválida.');
  }
  const safeName = sanitizeStorageFilename(filename, 'archivo');
  const subDir = await rootHandle.getDirectoryHandle(subfolderName, { create: true });
  const targetName = uniqueName
    ? await resolveUniqueFilenameInDirectory(subDir, safeName)
    : safeName;
  const fileHandle = await subDir.getFileHandle(targetName, { create: true });
  const writable = await fileHandle.createWritable();
  try {
    try {
      await writable.write(dataOrBlob);
    } catch (writeErr) {
      if (dataOrBlob && typeof dataOrBlob.arrayBuffer === 'function') {
        const bytes = new Uint8Array(await dataOrBlob.arrayBuffer());
        await writable.write(bytes);
      } else {
        throw writeErr;
      }
    }
    await writable.close();
  } catch (err) {
    try {
      await writable.abort?.();
    } catch (_) {
      /* ignore */
    }
    throw err;
  }
  return { subfolder: subfolderName, filename: targetName };
}

async function removeMatchingProjectFilesInDir(dir, suffix, skipLower, report) {
  let removed = 0;
  const matches = [];
  if (typeof dir.keys === 'function') {
    for await (const entryName of dir.keys()) {
      if (typeof entryName === 'string' && entryName.endsWith(suffix)) {
        if (skipLower && entryName.toLowerCase() === skipLower) continue;
        matches.push(entryName);
      }
    }
  } else if (typeof dir.entries === 'function') {
    for await (const [entryName] of dir.entries()) {
      if (typeof entryName === 'string' && entryName.endsWith(suffix)) {
        if (skipLower && entryName.toLowerCase() === skipLower) continue;
        matches.push(entryName);
      }
    }
  }
  for (const name of matches) {
    if (typeof dir.removeEntry !== 'function') continue;
    try {
      await dir.removeEntry(name);
      removed++;
    } catch (err) {
      if (report) {
        report.failed = (report.failed || 0) + 1;
        report.error = err?.message || String(err);
      }
    }
  }
  return removed;
}

function splitSafeSubfolderPath(rawPath) {
  return String(rawPath || '')
    .split(/[\\/]+/)
    .map((seg) => sanitizeStorageFilename(seg, ''))
    .filter((seg) => seg && seg !== '.' && seg !== '..')
    .slice(0, 6);
}

function normalizeSafeSubfolderPath(rawPath) {
  return splitSafeSubfolderPath(rawPath).join('/');
}

async function resolveSubfolderDir(rootDir, rawPath, { create = false } = {}) {
  const parts = splitSafeSubfolderPath(rawPath);
  let cur = rootDir;
  for (const part of parts) {
    cur = await cur.getDirectoryHandle(part, { create });
  }
  return cur;
}

async function resolveSubfolderParentAndName(rootDir, rawPath, { createParents = false } = {}) {
  const parts = splitSafeSubfolderPath(rawPath);
  if (!parts.length) return { parentDir: rootDir, name: '', parts };
  let cur = rootDir;
  for (let i = 0; i < parts.length - 1; i++) {
    cur = await cur.getDirectoryHandle(parts[i], { create: createParents });
  }
  return { parentDir: cur, name: parts[parts.length - 1], parts };
}

export async function removeProjectFilesById(rootHandle, projectId, report = null, { excludeName = null, excludeFolder = null } = {}) {
  const safeId = sanitizeStorageId(projectId);
  if (!rootHandle || !safeId) return 0;
  let removed = 0;
  const suffix = `__${safeId}.made3d`;
  const skipLower = excludeName ? String(excludeName).toLowerCase() : null;
  const skipFolderLower = excludeFolder ? normalizeSafeSubfolderPath(excludeFolder).toLowerCase() : null;

  const walk = async (dir, relPath, depth) => {
    const isSkipFolder = skipFolderLower
      ? relPath.toLowerCase() === skipFolderLower
      : relPath === '';
    removed += await removeMatchingProjectFilesInDir(dir, suffix, isSkipFolder ? skipLower : null, report);
    if (depth >= 6) return;
    const entries = await listDirectoryEntries(dir);
    for (const entry of entries) {
      if (entry && entry.kind === 'directory' && entry.name) {
        const nextRel = relPath ? `${relPath}/${entry.name}` : entry.name;
        await walk(entry, nextRel, depth + 1);
      }
    }
  };

  try {
    const dir = await rootHandle.getDirectoryHandle('proyectos', { create: false });
    await walk(dir, '', 0);
  } catch (err) {
    if (report && err?.name !== 'NotFoundError') {
      report.failed = (report.failed || 0) + 1;
      report.error = err?.message || String(err);
    }
  }
  return removed;
}

async function listDirectoryEntries(dir) {
  const out = [];
  if (!dir) return out;
  if (typeof dir.values === 'function') {
    for await (const entry of dir.values()) {
      if (entry) out.push(entry);
    }
  } else if (typeof dir.entries === 'function') {
    for await (const [, entry] of dir.entries()) {
      if (entry) out.push(entry);
    }
  }
  return out;
}

async function writeDataToDir(dir, filename, dataOrBlob) {
  const safeName = sanitizeStorageFilename(filename, 'archivo');
  const fileHandle = await dir.getFileHandle(safeName, { create: true });
  const writable = await fileHandle.createWritable();
  try {
    try {
      await writable.write(dataOrBlob);
    } catch (writeErr) {
      if (dataOrBlob && typeof dataOrBlob.arrayBuffer === 'function') {
        const bytes = new Uint8Array(await dataOrBlob.arrayBuffer());
        await writable.write(bytes);
      } else {
        throw writeErr;
      }
    }
    await writable.close();
  } catch (err) {
    try { await writable.abort?.(); } catch (_) {}
    throw err;
  }
  return safeName;
}

export async function ensureProjectSubfolder(folderName, options = {}) {
  const safePath = normalizeSafeSubfolderPath(folderName);
  if (!safePath) return { ok: false, skipped: true };
  try {
    const handle = await resolveWritableFolderHandle(options);
    if (!handle) return { ok: false, skipped: true };
    const proyectosDir = await handle.getDirectoryHandle('proyectos', { create: true });
    await resolveSubfolderDir(proyectosDir, safePath, { create: true });
    return { ok: true, folderName: safePath };
  } catch (err) {
    return { ok: false, error: err?.message || String(err) };
  }
}

async function copyDirectoryContents(srcDir, dstDir) {
  const entries = await listDirectoryEntries(srcDir);
  for (const entry of entries) {
    if (entry.kind === 'file' && typeof entry.getFile === 'function') {
      const file = await entry.getFile();
      await writeDataToDir(dstDir, entry.name, file);
    } else if (entry.kind === 'directory') {
      const nextDst = await dstDir.getDirectoryHandle(entry.name, { create: true });
      await copyDirectoryContents(entry, nextDst);
    }
  }
}

export async function renameProjectSubfolder(oldFolderName, newFolderName, options = {}) {
  const safeOld = normalizeSafeSubfolderPath(oldFolderName);
  const safeNew = normalizeSafeSubfolderPath(newFolderName);
  if (!safeOld || !safeNew || safeOld === safeNew) return { ok: true, skipped: true, folderName: safeNew };
  try {
    const handle = await resolveWritableFolderHandle(options);
    if (!handle) return { ok: false, skipped: true };
    const proyectosDir = await handle.getDirectoryHandle('proyectos', { create: true });
    const oldInfo = await resolveSubfolderParentAndName(proyectosDir, safeOld, { createParents: false }).catch(() => null);
    let oldDir = null;
    if (oldInfo && oldInfo.name) {
      oldDir = await oldInfo.parentDir.getDirectoryHandle(oldInfo.name, { create: false }).catch(() => null);
    }
    if (!oldDir) {
      await resolveSubfolderDir(proyectosDir, safeNew, { create: true });
      return { ok: true, folderName: safeNew };
    }
    const oldParentPath = oldInfo.parts.slice(0, -1).join('/');
    const newParts = splitSafeSubfolderPath(safeNew);
    const newParentPath = newParts.slice(0, -1).join('/');
    const newLeaf = newParts[newParts.length - 1];
    if (oldParentPath === newParentPath && typeof oldDir.move === 'function') {
      try {
        await oldDir.move(newLeaf);
        return { ok: true, folderName: safeNew };
      } catch (_) {}
    }
    const newDir = await resolveSubfolderDir(proyectosDir, safeNew, { create: true });
    await copyDirectoryContents(oldDir, newDir);
    if (typeof oldInfo.parentDir.removeEntry === 'function') {
      try {
        await oldInfo.parentDir.removeEntry(oldInfo.name, { recursive: true });
      } catch (_) {}
    }
    return { ok: true, folderName: safeNew };
  } catch (err) {
    return { ok: false, error: err?.message || String(err) };
  }
}

export async function removeProjectSubfolder(folderName, options = {}) {
  const safePath = normalizeSafeSubfolderPath(folderName);
  if (!safePath) return { ok: false, skipped: true };
  try {
    const handle = await resolveWritableFolderHandle(options);
    if (!handle) return { ok: false, skipped: true };
    const proyectosDir = await handle.getDirectoryHandle('proyectos', { create: false });
    const { parentDir, name } = await resolveSubfolderParentAndName(proyectosDir, safePath, { createParents: false });
    if (name && typeof parentDir.removeEntry === 'function') {
      await parentDir.removeEntry(name, { recursive: true });
    }
    return { ok: true, folderName: safePath };
  } catch (err) {
    if (err?.name === 'NotFoundError') return { ok: true, skipped: true };
    return { ok: false, error: err?.message || String(err) };
  }
}

export async function moveProjectFileBetweenSubfolders(projectId, fromFolderName, toFolderName, options = {}) {
  const safeId = sanitizeStorageId(projectId);
  if (!safeId) return { ok: false, skipped: true };
  const safeFrom = fromFolderName ? normalizeSafeSubfolderPath(fromFolderName) : '';
  const safeTo = toFolderName ? normalizeSafeSubfolderPath(toFolderName) : '';
  if (safeFrom === safeTo) return { ok: true, skipped: true };
  try {
    const handle = await resolveWritableFolderHandle(options);
    if (!handle) return { ok: false, skipped: true };
    const proyectosDir = await handle.getDirectoryHandle('proyectos', { create: true });
    const suffix = `__${safeId}.made3d`;

    const findMatch = async (dir) => {
      if (!dir) return null;
      const entries = await listDirectoryEntries(dir);
      return entries.find((e) => e.kind === 'file' && String(e.name || '').endsWith(suffix)) || null;
    };

    let srcDir = safeFrom ? await resolveSubfolderDir(proyectosDir, safeFrom, { create: false }).catch(() => null) : proyectosDir;
    let match = await findMatch(srcDir);

    // Fallback: recursively search root and nested subfolders if expected source doesn't have the file
    if (!match) {
      const searchTree = async (dir, depth) => {
        const hit = await findMatch(dir);
        if (hit) return { dir, match: hit };
        if (depth >= 6) return null;
        const entries = await listDirectoryEntries(dir);
        for (const entry of entries) {
          if (entry.kind !== 'directory') continue;
          const nested = await searchTree(entry, depth + 1);
          if (nested) return nested;
        }
        return null;
      };
      const found = await searchTree(proyectosDir, 0);
      if (found) {
        srcDir = found.dir;
        match = found.match;
      }
    }

    if (!match || !srcDir) {
      // Nothing to move on disk yet (e.g., project only in browser)
      return { ok: true, skipped: true };
    }

    const dstDir = safeTo ? await resolveSubfolderDir(proyectosDir, safeTo, { create: true }) : proyectosDir;
    if (srcDir === dstDir) return { ok: true, skipped: true };

    const file = await match.getFile();
    await writeDataToDir(dstDir, match.name, file);
    if (typeof srcDir.removeEntry === 'function') {
      await srcDir.removeEntry(match.name).catch(() => {});
    }
    return { ok: true, filename: match.name, from: safeFrom || null, to: safeTo || null };
  } catch (err) {
    return { ok: false, error: err?.message || String(err) };
  }
}

export function serializeProjectForDeviceFile(record) {
  const payload = {
    format: 'made3d-project',
    version: 1,
    exportedAt: Date.now(),
    project: {
      id: String(record.id),
      name: record.name || 'Proyecto sin título',
      createdAt: Number(record.createdAt) || Date.now(),
      updatedAt: Number(record.updatedAt) || Date.now(),
      thumbnail: record.thumbnail || null,
      objectCount: Math.max(0, Number(record.objectCount) || 0),
      clipCount: Math.max(0, Number(record.clipCount) || 0),
      template: record.template || null,
      sceneData: record.sceneData ? ensureJsonSerializableSceneData(record.sceneData) : null,
    },
  };
  return JSON.stringify(payload);
}

async function resolveWritableFolderHandleDetailed({
  rootHandle = null,
  requestPermission = false,
  storage = typeof localStorage !== 'undefined' ? localStorage : null,
} = {}) {
  const prefs = readStoragePreferences(storage);
  if (prefs.mode !== 'folder' && !rootHandle) {
    return { handle: null, reason: 'no-folder-mode', permission: null, folderName: prefs.folderName || '' };
  }
  const handle = rootHandle || (await getSavedDirectoryHandle());
  if (!handle) {
    return { handle: null, reason: 'missing-handle', permission: null, folderName: prefs.folderName || '' };
  }
  const folderName = String(handle.name || prefs.folderName || '').trim();
  const perm = await verifyDirectoryPermission(handle, { request: requestPermission });
  if (perm !== 'granted') {
    return { handle: null, reason: 'permission-denied', permission: perm, folderName };
  }
  return { handle, reason: 'ok', permission: perm, folderName };
}

async function resolveWritableFolderHandle(options = {}) {
  const res = await resolveWritableFolderHandleDetailed(options);
  return res.handle;
}

export function syncProjectToDeviceFolder(record, options = {}) {
  if (!record || !record.id) return Promise.resolve({ ok: false, skipped: true });
  const key = sanitizeStorageId(record.id) || String(record.id);
  const prev = _projectSyncQueues.get(key) || Promise.resolve();
  const run = prev
    .catch(() => {})
    .then(() => runSyncProjectToDeviceFolder(record, options));
  _projectSyncQueues.set(key, run);
  return run.finally(() => {
    if (_projectSyncQueues.get(key) === run) {
      _projectSyncQueues.delete(key);
    }
  });
}

async function runSyncProjectToDeviceFolder(record, options = {}) {
  const suppressNative = Boolean(options.background);
  if (suppressNative) setNativeTransferProgressSuppressed(true);
  try {
    const handle = await resolveWritableFolderHandle(options);
    if (!handle) return { ok: false, skipped: true };
    const filename = buildProjectStorageFilename(record);
    let dataBlob = options.prebuiltBlob || null;
    if (!dataBlob) {
      const payload = {
        format: 'made3d-project',
        version: 1,
        exportedAt: Date.now(),
        project: {
          id: String(record.id),
          name: record.name || 'Proyecto sin título',
          createdAt: Number(record.createdAt) || Date.now(),
          updatedAt: Number(record.updatedAt) || Date.now(),
          thumbnail: record.thumbnail || null,
          objectCount: Math.max(0, Number(record.objectCount) || 0),
          clipCount: Math.max(0, Number(record.clipCount) || 0),
          template: record.template || null,
          sceneData: record.sceneData || null,
        },
      };
      // Blob por fragmentos evita JSON.stringify de un solo string gigante en proyectos >60MB.
      dataBlob =
        typeof Blob === 'function'
          ? await buildProjectJsonBlob(payload, { onProgress: options?.onProgress || null })
          : serializeProjectForDeviceFile(record);
    }
    const blobSize = typeof dataBlob === 'string' ? dataBlob.length : Number(dataBlob?.size) || 0;
    if (blobSize <= 0) {
      return { ok: false, error: 'El archivo del proyecto quedó vacío; no se sobrescribió la copia anterior.' };
    }
    // Escribir primero y borrar nombres antiguos SOLO cuando la nueva escritura terminó bien.
    const safeSubfolder = options.projectSubfolder ? normalizeSafeSubfolderPath(options.projectSubfolder) : '';
    let written;
    if (safeSubfolder) {
      const proyectosDir = await handle.getDirectoryHandle('proyectos', { create: true });
      const targetDir = await resolveSubfolderDir(proyectosDir, safeSubfolder, { create: true });
      const savedFilename = await writeDataToDir(targetDir, filename, dataBlob);
      written = { subfolder: `proyectos/${safeSubfolder}`, filename: savedFilename };
    } else {
      written = await writeFileInSubfolder(handle, 'proyectos', filename, dataBlob);
    }
    if (!options.skipRemoveCheck) {
      await removeProjectFilesById(handle, record.id, null, {
        excludeName: written.filename,
        excludeFolder: safeSubfolder || null,
      });
    }
    return { ok: true, ...written };
  } catch (err) {
    return { ok: false, error: err?.message || String(err) };
  } finally {
    if (suppressNative) setNativeTransferProgressSuppressed(false);
  }
}

export async function removeProjectFromDeviceFolder(projectId, options = {}) {
  if (!projectId) return { ok: false, skipped: true };
  try {
    const handle = await resolveWritableFolderHandle(options);
    if (!handle) return { ok: false, skipped: true };
    const report = {};
    const removed = await removeProjectFilesById(handle, projectId, report);
    if (report.failed) {
      return { ok: false, removed, error: report.error || 'No se pudo borrar el archivo.' };
    }
    return { ok: true, removed };
  } catch (err) {
    return { ok: false, error: err?.message || String(err) };
  }
}

export async function removeMyThingFilesById(rootHandle, thingId) {
  const safeId = sanitizeStorageId(thingId);
  if (!rootHandle || !safeId) return 0;
  let removed = 0;
  const suffix = `__${safeId}.m3dthing.json`;
  try {
    const dir = await rootHandle.getDirectoryHandle('Mis cosas', { create: false });
    const matches = [];
    if (typeof dir.keys === 'function') {
      for await (const entryName of dir.keys()) {
        if (typeof entryName === 'string' && entryName.endsWith(suffix)) {
          matches.push(entryName);
        }
      }
    } else if (typeof dir.entries === 'function') {
      for await (const [entryName] of dir.entries()) {
        if (typeof entryName === 'string' && entryName.endsWith(suffix)) {
          matches.push(entryName);
        }
      }
    }
    for (const name of matches) {
      if (typeof dir.removeEntry === 'function') {
        await dir.removeEntry(name);
        removed++;
      }
    }
  } catch (_) {
    /* dir missing or removeEntry unsupported */
  }
  return removed;
}

export function serializeMyThingForDeviceFile(record) {
  const payload = {
    format: 'made3d-my-thing',
    version: 1,
    exportedAt: Date.now(),
    item: {
      id: String(record.id),
      name: record.name || 'Elemento',
      kind: record.kind || 'object',
      summary: String(record.summary || ''),
      previewDataUrl: record.previewDataUrl || null,
      createdAt: Number(record.createdAt) || Date.now(),
      updatedAt: Number(record.updatedAt) || Date.now(),
      payload: record.payload ? ensureJsonSerializableSceneData(record.payload) : null,
    },
  };
  return JSON.stringify(payload);
}

export async function syncMyThingToDeviceFolder(record, options = {}) {
  if (!record || !record.id) return { ok: false, skipped: true };
  try {
    const handle = await resolveWritableFolderHandle(options);
    if (!handle) return { ok: false, skipped: true };
    await removeMyThingFilesById(handle, record.id);
    const filename = buildMyThingStorageFilename(record);
    const json = serializeMyThingForDeviceFile(record);
    const written = await writeFileInSubfolder(handle, 'Mis cosas', filename, json);
    return { ok: true, ...written };
  } catch (err) {
    return { ok: false, error: err?.message || String(err) };
  }
}

export async function removeMyThingFromDeviceFolder(thingId, options = {}) {
  if (!thingId) return { ok: false, skipped: true };
  try {
    const handle = await resolveWritableFolderHandle(options);
    if (!handle) return { ok: false, skipped: true };
    const removed = await removeMyThingFilesById(handle, thingId);
    return { ok: true, removed };
  } catch (err) {
    return { ok: false, error: err?.message || String(err) };
  }
}

export async function syncControlsToDeviceFolder(mode, profilesStore, options = {}) {
  const normalizedMode = mode === 'vertical' ? 'vertical' : 'horizontal';
  if (!profilesStore || !Array.isArray(profilesStore.profiles)) {
    return { ok: false, skipped: true };
  }
  try {
    const handle = await resolveWritableFolderHandle(options);
    if (!handle) return { ok: false, skipped: true };
    const payload = {
      version: 1,
      mode: normalizedMode,
      updatedAt: Date.now(),
      activeProfileId: profilesStore.activeProfileId,
      profiles: profilesStore.profiles,
    };
    const filename = `controles-${normalizedMode}.json`;
    const written = await writeFileInSubfolder(
      handle,
      'controles',
      filename,
      JSON.stringify(payload, null, 2)
    );
    return { ok: true, ...written };
  } catch (err) {
    return { ok: false, error: err?.message || String(err) };
  }
}

export function scheduleControlsSyncToDeviceFolder(mode, profilesStore) {
  if (typeof window === 'undefined') return;
  const prefs = readStoragePreferences();
  if (prefs.mode !== 'folder') return;
  const normalizedMode = mode === 'vertical' ? 'vertical' : 'horizontal';
  const prevTimer = _pendingControlSyncTimers.get(normalizedMode);
  if (prevTimer) clearTimeout(prevTimer);
  const timer = setTimeout(() => {
    _pendingControlSyncTimers.delete(normalizedMode);
    void syncControlsToDeviceFolder(normalizedMode, profilesStore);
  }, 320);
  _pendingControlSyncTimers.set(normalizedMode, timer);
}

export async function saveExportToDeviceFolder(filename, dataOrBlob, options = {}) {
  const subfolder = REQUIRED_STORAGE_FOLDERS.includes(options.subfolder)
    ? options.subfolder
    : 'exportaciones';
  try {
    const resolved = await resolveWritableFolderHandleDetailed(options);
    if (!resolved.handle) {
      return {
        ok: false,
        skipped: true,
        reason: resolved.reason,
        permission: resolved.permission,
        folderName: resolved.folderName,
      };
    }
    const written = await writeFileInSubfolder(resolved.handle, subfolder, filename, dataOrBlob, {
      uniqueName: options.uniqueName !== false,
    });
    return {
      ok: true,
      folderName: resolved.folderName,
      path: `${written.subfolder}/${written.filename}`,
      ...written,
    };
  } catch (err) {
    return {
      ok: false,
      reason: 'write-error',
      error: err?.message || String(err),
    };
  }
}

function scheduleDownloadViewportRecovery() {
  if (typeof window === 'undefined' || typeof CustomEvent !== 'function') return;
  const emit = () => {
    try {
      window.dispatchEvent(
        new CustomEvent('made3d:recover-viewport-layout', {
          detail: { restoreFullscreen: true, reason: 'browser-download' },
        })
      );
    } catch (_) {}
  };
  setTimeout(emit, 220);
  setTimeout(emit, 750);
}

export function triggerBrowserDownload(blob, filename) {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return false;
  markBrowserDownloadActive(4500);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = sanitizeStorageFilename(filename, 'exportacion');
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    try { a.remove(); } catch (_) {}
    try { URL.revokeObjectURL(url); } catch (_) {}
  }, 4000);
  scheduleDownloadViewportRecovery();
  return true;
}

export async function saveOrDownloadBlob(
  blob,
  filename,
  {
    subfolder = 'exportaciones',
    requestPermission = true,
    onSavedToFolder = null,
    onFolderError = null,
    onFallbackDownload = null,
    storage = typeof localStorage !== 'undefined' ? localStorage : null,
    rootHandle = null,
  } = {}
) {
  const prefs = readStoragePreferences(storage);
  let folderAttempted = false;
  let folderFailure = null;
  if (prefs.mode === 'folder' || rootHandle) {
    folderAttempted = true;
    const res = await saveExportToDeviceFolder(filename, blob, {
      subfolder,
      requestPermission,
      storage,
      rootHandle,
    });
    if (res.ok) {
      onSavedToFolder?.(res);
      return { savedToFolder: true, downloaded: false, folderAttempted: true, ...res };
    }
    folderFailure = {
      folderReason: res.reason || 'write-error',
      folderPermission: res.permission || null,
      folderName: res.folderName || prefs.folderName || '',
      folderError: res.error || '',
    };
    onFolderError?.({ ...res, ...folderFailure });
  }
  const downloaded = triggerBrowserDownload(blob, filename);
  onFallbackDownload?.(filename);
  return {
    savedToFolder: false,
    downloaded,
    filename,
    folderAttempted,
    ...(folderFailure || {}),
  };
}

function projectIdFromStorageFilename(name) {
  const m = /__([A-Za-z0-9_-]+)\.made3d$/i.exec(String(name || ''));
  return m ? m[1] : '';
}

/**
 * Lee los proyectos de proyectos/. Para no leer archivos pesados dos veces:
 * - skipIds: ids (ya sanitizados) que ya existen en el navegador; se saltan sin abrir el archivo.
 * - report.presentIds: se rellena con los ids de todos los .made3d que hay en la carpeta.
 */
export async function readProjectsFromDeviceFolder(rootHandle, { skipIds = null, report = null, onProgress = null } = {}) {
  if (!rootHandle) return [];
  const imported = [];
  const presentIds = new Set();
  const discoveredFolders = [];
  try {
    const dir = await rootHandle.getDirectoryHandle('proyectos', { create: false });
    const workItems = [];

    const scanDir = async (currentDir, relPath, folderInfo, depth) => {
      const entries = await listDirectoryEntries(currentDir).catch(() => []);
      for (const entry of entries) {
        if (!entry) continue;
        if (entry.kind === 'file' && String(entry.name || '').toLowerCase().endsWith('.made3d')) {
          workItems.push({ entry, folderName: folderInfo ? folderInfo.relativePath : null, folderInfo });
        } else if (entry.kind === 'directory' && entry.name && depth < 6) {
          const entryName = String(entry.name);
          const nextRel = relPath ? `${relPath}/${entryName}` : entryName;
          const nextInfo = { name: entryName, relativePath: nextRel, projectIds: [] };
          discoveredFolders.push(nextInfo);
          await scanDir(entry, nextRel, nextInfo, depth + 1);
        }
      }
    };
    await scanDir(dir, '', null, 0);

    const toRead = [];
    for (const item of workItems) {
      const fid = projectIdFromStorageFilename(item.entry.name);
      if (fid) {
        presentIds.add(fid);
        if (item.folderInfo) item.folderInfo.projectIds.push(fid);
      }
      if (fid && skipIds && skipIds.has(fid)) continue;
      toRead.push(item);
    }
    let done = 0;
    const nowMs = () =>
      typeof performance !== 'undefined' && typeof performance.now === 'function'
        ? performance.now()
        : Date.now();
    for (const item of toRead) {
      const { entry, folderName, folderInfo } = item;
      await onProgress?.({ done, total: toRead.length, name: entry.name, doneBytes: 0, totalBytes: 0 });
      try {
        const file = await entry.getFile();
        const totalBytes = Number(file?.size) || 0;
        let text = '';
        if (totalBytes > 2 * 1024 * 1024 && typeof file.stream === 'function') {
          try {
            const reader = file.stream().getReader();
            const decoder = new TextDecoder('utf-8');
            const chunks = [];
            let got = 0;
            let lastYield = nowMs();
            for (;;) {
              const { done: eof, value } = await reader.read();
              if (eof) break;
              chunks.push(decoder.decode(value, { stream: true }));
              got += value.byteLength;
              const t = nowMs();
              if (t - lastYield >= 40 || got >= totalBytes) {
                await onProgress?.({
                  done,
                  total: toRead.length,
                  name: entry.name,
                  doneBytes: got,
                  totalBytes,
                  label: `Leyendo ${entry.name}…`,
                });
                lastYield = nowMs();
              }
            }
            chunks.push(decoder.decode());
            text = chunks.join('');
          } catch (_) {
            // Si stream() falla en algún WebView, caemos a lectura directa completa.
            text = await file.text();
          }
        } else {
          text = await file.text();
          if (totalBytes > 0) {
            await onProgress?.({
              done,
              total: toRead.length,
              name: entry.name,
              doneBytes: totalBytes,
              totalBytes,
            });
          }
        }
        await onProgress?.({
          done,
          total: toRead.length,
          name: entry.name,
          doneBytes: totalBytes,
          totalBytes,
          label: `Analizando ${entry.name}…`,
        });
        if (totalBytes > 2 * 1024 * 1024) {
          await new Promise((r) => setTimeout(r, 0));
        }
        const parsed = JSON.parse(text);
        if (parsed?.format === 'made3d-project' && parsed?.project) {
          const p = parsed.project;
          const sd = p.sceneData;
          const sceneOk =
            sd == null ||
            (typeof sd === 'object' && (!('nodes' in sd) || Array.isArray(sd.nodes)));
          if (sceneOk && (p.id || p.name)) {
            if (folderName) p._deviceFolderName = folderName;
            imported.push(p);
            if (p.id) {
              presentIds.add(sanitizeStorageId(p.id));
              if (folderInfo && !folderInfo.projectIds.includes(p.id)) {
                folderInfo.projectIds.push(p.id);
              }
            }
          }
        }
      } catch (_) {
        /* ignore malformed project file */
      }
      done++;
    }
    await onProgress?.({ done, total: toRead.length, name: '', doneBytes: 0, totalBytes: 0 });
  } catch (_) {
    /* folder absent */
  }
  if (report) {
    report.presentIds = presentIds;
    report.folders = discoveredFolders;
  }
  return imported;
}

export async function readMyThingsFromDeviceFolder(rootHandle) {
  if (!rootHandle) return [];
  const imported = [];
  try {
    const dir = await rootHandle.getDirectoryHandle('Mis cosas', { create: false });
    const entries = [];
    if (typeof dir.values === 'function') {
      for await (const entry of dir.values()) {
        entries.push(entry);
      }
    } else if (typeof dir.entries === 'function') {
      for await (const [, entry] of dir.entries()) {
        entries.push(entry);
      }
    }
    for (const entry of entries) {
      if (!entry || entry.kind !== 'file') continue;
      if (!String(entry.name || '').toLowerCase().endsWith('.m3dthing.json')) continue;
      try {
        const file = await entry.getFile();
        const text = await file.text();
        const parsed = JSON.parse(text);
        if (parsed?.format !== 'made3d-my-thing' || !parsed?.item) continue;
        const it = parsed.item;
        if (!it.id && !it.name) continue;
        imported.push(it);
      } catch (_) {
        /* ignore malformed thing file */
      }
    }
  } catch (_) {
    /* folder absent */
  }
  return imported;
}

const SYNC_STEPS = 6;

export async function syncAllExistingToDeviceFolder({
  rootHandle = null,
  requestPermission = false,
  storage = typeof localStorage !== 'undefined' ? localStorage : null,
  projects = null,
  listProjectsFn = null,
  importProjectFn = null,
  myThings = null,
  listMyThingsFn = null,
  importMyThingFn = null,
  profilesByMode = null,
  readLayoutProfilesFn = null,
  onProgress = null,
  showProgress = true,
} = {}) {
  const overlay = showProgress ? openSyncProgress() : null;
  const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
  const report = async (step, label, done = null, total = null, extra = null) => {
    const info = { step, steps: SYNC_STEPS, label, done, total, ...(extra || {}) };
    overlay?.update(info);
    try {
      onProgress?.(info);
    } catch (_) {}
    await tick();
  };
  try {
    return await runSyncAllExisting({
      rootHandle,
      requestPermission,
      storage,
      projects,
      listProjectsFn,
      importProjectFn,
      myThings,
      listMyThingsFn,
      importMyThingFn,
      profilesByMode,
      readLayoutProfilesFn,
      report,
    });
  } finally {
    overlay?.close();
  }
}

async function runSyncAllExisting({
  rootHandle,
  requestPermission,
  storage,
  projects,
  listProjectsFn,
  importProjectFn,
  myThings,
  listMyThingsFn,
  importMyThingFn,
  profilesByMode,
  readLayoutProfilesFn,
  report,
}) {
  await report(1, 'Comprobando la carpeta…');
  const handle = rootHandle || (await getSavedDirectoryHandle());
  if (!handle) {
    return { ok: false, error: 'No hay ninguna carpeta seleccionada.' };
  }
  const permission = await verifyDirectoryPermission(handle, { request: requestPermission });
  if (permission !== 'granted') {
    return { ok: false, permission, error: 'Permiso de carpeta no concedido.' };
  }

  const inspected = await inspectAndEnsureSubfolders(handle, { createMissing: true, storage });

  // 1. Leer proyectos de la carpeta que falten en el navegador (los que ya existen no se abren)
  let currentProjects = Array.isArray(projects)
    ? [...projects]
    : typeof listProjectsFn === 'function'
      ? await listProjectsFn()
      : [];

  const folderReport = {};
  if (typeof importProjectFn === 'function') {
    await report(2, 'Buscando proyectos en la carpeta…');
    const localIds = new Set(currentProjects.map((p) => sanitizeStorageId(p?.id)).filter(Boolean));
    const folderProjects = await readProjectsFromDeviceFolder(handle, {
      skipIds: localIds,
      report: folderReport,
      onProgress: ({ done, total, name, doneBytes, totalBytes, label }) =>
        report(
          2,
          label || (name ? `Leyendo proyecto: ${name}` : 'Proyectos de la carpeta leídos'),
          done,
          total,
          totalBytes > 0 ? { doneBytes, totalBytes } : null
        ),
    });
    const byId = new Map(currentProjects.map((p) => [p.id, p]));
    let importedCount = 0;
    let i = 0;
    for (const fp of folderProjects) {
      if (!fp.id) {
        i++;
        continue;
      }
      const localMatch = byId.get(fp.id);
      if (!localMatch) {
        await report(
          3,
          `Guardando "${fp.name || 'proyecto'}" en el navegador…`,
          i,
          folderProjects.length,
          { pct: Math.round((i / Math.max(1, folderProjects.length)) * 100) }
        );
        const saved = await importProjectFn(fp);
        if (saved) {
          byId.set(saved.id, saved);
          importedCount++;
        }
      }
      i++;
      await report(
        3,
        `Importado "${fp.name || 'proyecto'}"`,
        i,
        folderProjects.length,
        { pct: Math.round((i / Math.max(1, folderProjects.length)) * 100) }
      );
    }
    if (importedCount > 0) {
      currentProjects = Array.from(byId.values());
    }
  }
  const presentIds = folderReport.presentIds || new Set();

  // 2. Guardar en proyectos/ solo los que todavía no están en la carpeta
  let writtenProjects = 0;
  let skippedProjects = 0;
  let pIdx = 0;
  for (const proj of currentProjects) {
    if (presentIds.has(sanitizeStorageId(proj?.id))) {
      skippedProjects++;
      pIdx++;
      continue;
    }
    await report(
      4,
      `Preparando "${proj?.name || 'proyecto'}" para tu carpeta…`,
      pIdx,
      currentProjects.length,
      { pct: 0 }
    );
    const res = await syncProjectToDeviceFolder(proj, {
      rootHandle: handle,
      storage,
      skipRemoveCheck: true,
      onProgress: (_r, msg, doneBytes, totalBytes) => {
        void report(4, msg || `Empaquetando "${proj?.name || 'proyecto'}"…`, pIdx, currentProjects.length, {
          doneBytes,
          totalBytes,
        });
      },
    });
    if (res.ok) writtenProjects++;
    pIdx++;
    await report(
      4,
      `Guardado "${proj?.name || 'proyecto'}"`,
      pIdx,
      currentProjects.length,
      { pct: Math.round((pIdx / Math.max(1, currentProjects.length)) * 100) }
    );
  }
  await report(4, 'Proyectos al día', currentProjects.length, currentProjects.length, { pct: 100 });

  // 3. Leer elementos de Mis cosas existentes del dispositivo que falten en el navegador
  await report(5, 'Sincronizando "Mis cosas"…');
  let currentMyThings = Array.isArray(myThings)
    ? [...myThings]
    : typeof listMyThingsFn === 'function'
      ? await listMyThingsFn()
      : [];

  const folderThings = await readMyThingsFromDeviceFolder(handle);
  const folderThingsById = new Map(folderThings.map((t) => [t.id, t]));
  if (typeof importMyThingFn === 'function') {
    const byId = new Map(currentMyThings.map((item) => [item.id, item]));
    let importedThingsCount = 0;
    for (const ft of folderThings) {
      if (!ft.id) continue;
      const localMatch = byId.get(ft.id);
      if (!localMatch || (Number(ft.updatedAt) || 0) > (Number(localMatch.updatedAt) || 0)) {
        const saved = await importMyThingFn(ft);
        if (saved) {
          byId.set(saved.id, saved);
          importedThingsCount++;
        }
      }
    }
    if (importedThingsCount > 0) {
      currentMyThings = Array.from(byId.values());
    }
  }

  // 4. Guardar en Mis cosas/ los que no están o cambiaron
  let writtenMyThings = 0;
  for (const item of currentMyThings) {
    const inFolder = folderThingsById.get(item.id);
    if (inFolder && (Number(inFolder.updatedAt) || 0) === (Number(item.updatedAt) || 0)) {
      writtenMyThings++;
      continue;
    }
    const res = await syncMyThingToDeviceFolder(item, {
      rootHandle: handle,
      storage,
    });
    if (res.ok) writtenMyThings++;
  }

  // 5. Guardar perfiles de controles horizontal y vertical en controles/
  await report(6, 'Guardando controles…');
  let writtenControls = 0;
  for (const mode of ['horizontal', 'vertical']) {
    const store = profilesByMode?.[mode] || (readLayoutProfilesFn ? readLayoutProfilesFn(mode, storage) : null);
    if (store) {
      const res = await syncControlsToDeviceFolder(mode, store, {
        rootHandle: handle,
        storage,
      });
      if (res.ok) writtenControls++;
    }
  }

  const nextSubfolders = {};
  for (const folder of REQUIRED_STORAGE_FOLDERS) {
    nextSubfolders[folder] = inspected.statuses[folder] !== 'error';
  }

  const prefs = writeStoragePreferences(
    {
      mode: 'folder',
      folderName: inspected.folderName,
      lastSyncAt: Date.now(),
      subfolders: nextSubfolders,
      subfolderStatuses: inspected.statuses,
    },
    storage
  );

  return {
    ok: inspected.ok,
    prefs,
    ...inspected,
    writtenProjects: writtenProjects + skippedProjects,
    skippedProjects,
    writtenMyThings,
    writtenControls,
    discoveredFolders: folderReport.folders || [],
  };
}

let _pendingStreakSyncTimer = 0;

export async function syncStreakToDeviceFolder(streakState, options = {}) {
  if (!streakState || typeof streakState !== 'object') {
    return { ok: false, skipped: true };
  }
  try {
    const handle = await resolveWritableFolderHandle(options);
    if (!handle) return { ok: false, skipped: true };
    const payload = {
      version: 1,
      updatedAt: Date.now(),
      streak: streakState,
    };
    const written = await writeFileInSubfolder(
      handle,
      'controles',
      'racha-mascotas.json',
      JSON.stringify(payload, null, 2)
    );
    return { ok: true, ...written };
  } catch (err) {
    return { ok: false, error: err?.message || String(err) };
  }
}

export function scheduleStreakSyncToDeviceFolder(streakState) {
  if (typeof window === 'undefined') return;
  const prefs = readStoragePreferences();
  if (prefs.mode !== 'folder') return;
  if (_pendingStreakSyncTimer) clearTimeout(_pendingStreakSyncTimer);
  _pendingStreakSyncTimer = setTimeout(() => {
    _pendingStreakSyncTimer = 0;
    void syncStreakToDeviceFolder(streakState);
  }, 450);
}

export async function readStreakFromDeviceFolder(rootHandle) {
  try {
    if (!rootHandle || typeof rootHandle.getDirectoryHandle !== 'function') return null;
    const controlsDir = await rootHandle.getDirectoryHandle('controles', { create: false });
    const fileHandle = await controlsDir.getFileHandle('racha-mascotas.json', { create: false });
    const file = await fileHandle.getFile();
    const parsed = JSON.parse(await file.text());
    return parsed?.streak && typeof parsed.streak === 'object' ? parsed.streak : null;
  } catch (_) {
    return null;
  }
}

