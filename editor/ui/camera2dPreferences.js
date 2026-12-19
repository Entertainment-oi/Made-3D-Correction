export const CAMERA_2D_STORAGE_KEY = 'made3d_camera2d_prefs_v1';

export const DEFAULT_CAMERA_2D_PREFERENCES = Object.freeze({
  shortcutKey: 'o',
  shortcutCode: 'KeyO',
  shortcutEnabled: true,
  touchGestureEnabled: true,
});

const IGNORED_KEYS = new Set([
  'shift',
  'control',
  'ctrl',
  'alt',
  'altgraph',
  'meta',
  'os',
  'capslock',
  'numlock',
  'scrolllock',
  'dead',
  'unidentified',
  'process',
  'escape',
  'enter',
]);

const RESERVED_SHORTCUTS = Object.freeze({
  tab: 'Modo Edición',
  b: 'Esculpir',
  q: 'Seleccionar',
  w: 'Mover',
  e: 'Rotar',
  r: 'Escalar',
  p: 'Editar pivote',
  f: 'Enfocar objeto',
  ' ': 'Reproducir animación',
  delete: 'Eliminar',
  backspace: 'Eliminar',
  '1': 'Vértices (Edición)',
  '2': 'Aristas (Edición)',
  '3': 'Caras (Edición)',
  k: 'Cortar (Edición)',
  a: 'Seleccionar todo (Edición)',
});

function getDefaultStorage() {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch (_) {
    return null;
  }
}

export function normalizeShortcutKeyInput(rawKey, rawCode = '') {
  const key = String(rawKey ?? '').trim();
  const code = String(rawCode ?? '').trim();

  if (code === 'Space' || rawKey === ' ') {
    return { key: ' ', code: 'Space' };
  }

  const lowerKey = key.toLowerCase();
  if (!lowerKey || IGNORED_KEYS.has(lowerKey)) {
    return null;
  }

  if (/^F([1-9]|1[0-2])$/i.test(key)) {
    const fKey = key.toUpperCase();
    return { key: fKey, code: code || fKey };
  }

  if (/^Key([A-Z])$/.test(code)) {
    return { key: code.slice(3).toLowerCase(), code };
  }

  if (/^Digit([0-9])$/.test(code)) {
    return { key: code.slice(5), code };
  }

  if (/^Numpad([0-9])$/.test(code)) {
    return { key: code.slice(6), code };
  }

  if (key.length === 1) {
    return { key: lowerKey, code };
  }

  const specialMap = {
    arrowup: 'ArrowUp',
    arrowdown: 'ArrowDown',
    arrowleft: 'ArrowLeft',
    arrowright: 'ArrowRight',
    home: 'Home',
    end: 'End',
    pageup: 'PageUp',
    pagedown: 'PageDown',
    insert: 'Insert',
  };
  if (specialMap[lowerKey]) {
    return { key: specialMap[lowerKey], code: code || specialMap[lowerKey] };
  }

  return null;
}

export function normalizeCamera2dPreferences(raw) {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_CAMERA_2D_PREFERENCES };
  }

  const rawKey = raw.shortcutKey === undefined ? DEFAULT_CAMERA_2D_PREFERENCES.shortcutKey : raw.shortcutKey;
  const rawCode = raw.shortcutCode === undefined ? DEFAULT_CAMERA_2D_PREFERENCES.shortcutCode : raw.shortcutCode;

  let shortcutKey = '';
  let shortcutCode = '';

  if (rawKey !== '' && rawKey !== null) {
    const parsed = normalizeShortcutKeyInput(rawKey, rawCode);
    if (parsed) {
      shortcutKey = parsed.key;
      shortcutCode = parsed.code;
    } else {
      shortcutKey = DEFAULT_CAMERA_2D_PREFERENCES.shortcutKey;
      shortcutCode = DEFAULT_CAMERA_2D_PREFERENCES.shortcutCode;
    }
  }

  return {
    shortcutKey,
    shortcutCode,
    shortcutEnabled:
      raw.shortcutEnabled === undefined
        ? DEFAULT_CAMERA_2D_PREFERENCES.shortcutEnabled
        : Boolean(raw.shortcutEnabled),
    touchGestureEnabled:
      raw.touchGestureEnabled === undefined
        ? DEFAULT_CAMERA_2D_PREFERENCES.touchGestureEnabled
        : Boolean(raw.touchGestureEnabled),
  };
}

export function formatCamera2dShortcutLabel(prefs = DEFAULT_CAMERA_2D_PREFERENCES, lang = 'es') {
  const key = String(prefs?.shortcutKey ?? '');
  const code = String(prefs?.shortcutCode ?? '');
  if (!key) return lang === 'en' ? 'Unassigned' : 'Sin tecla';
  if (code === 'Space' || key === ' ') return lang === 'en' ? 'Space' : 'Espacio';
  if (/^Numpad([0-9])$/.test(code)) return `Num ${code.slice(6)}`;
  const arrowLabels = {
    ArrowUp: '↑',
    ArrowDown: '↓',
    ArrowLeft: '←',
    ArrowRight: '→',
    PageUp: 'PgUp',
    PageDown: 'PgDn',
  };
  if (arrowLabels[key]) return arrowLabels[key];
  if (key.length === 1) return key.toUpperCase();
  return key;
}

export function getReservedShortcutConflict(key, code = '') {
  const parsed = normalizeShortcutKeyInput(key, code);
  if (!parsed) return '';
  if (parsed.code === 'Space' || parsed.key === ' ') return RESERVED_SHORTCUTS[' '];
  return RESERVED_SHORTCUTS[parsed.key.toLowerCase()] || '';
}

export function isCamera2dShortcutMatch(event, prefs = DEFAULT_CAMERA_2D_PREFERENCES) {
  if (!event || !prefs || !prefs.shortcutEnabled || !prefs.shortcutKey) return false;
  if (event.ctrlKey || event.metaKey || event.altKey) return false;

  const targetCode = String(prefs.shortcutCode || '');
  const evCode = String(event.code || '');
  if (targetCode && evCode && targetCode === evCode) return true;

  const targetKey = String(prefs.shortcutKey || '');
  const evKey = String(event.key || '');
  if (!targetKey || !evKey) return false;
  if (targetKey === ' ') return evKey === ' ' || evCode === 'Space';
  return evKey.toLowerCase() === targetKey.toLowerCase();
}

export function readCamera2dPreferences(storage = getDefaultStorage()) {
  if (!storage || typeof storage.getItem !== 'function') {
    return { ...DEFAULT_CAMERA_2D_PREFERENCES };
  }
  try {
    const raw = storage.getItem(CAMERA_2D_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CAMERA_2D_PREFERENCES };
    return normalizeCamera2dPreferences(JSON.parse(raw));
  } catch (_) {
    return { ...DEFAULT_CAMERA_2D_PREFERENCES };
  }
}

export function writeCamera2dPreferences(prefs, storage = getDefaultStorage()) {
  const normalized = normalizeCamera2dPreferences(prefs);
  if (storage && typeof storage.setItem === 'function') {
    try {
      storage.setItem(CAMERA_2D_STORAGE_KEY, JSON.stringify(normalized));
    } catch (_) {
      /* ignore storage errors */
    }
  }
  return normalized;
}

export function updateCamera2dPreferences(patch = {}, storage = getDefaultStorage()) {
  const current = readCamera2dPreferences(storage);
  if (!patch || typeof patch !== 'object') return current;
  return writeCamera2dPreferences({ ...current, ...patch }, storage);
}

export function resetCamera2dPreferences(storage = getDefaultStorage()) {
  const defaults = { ...DEFAULT_CAMERA_2D_PREFERENCES };
  if (storage && typeof storage.removeItem === 'function') {
    try {
      storage.removeItem(CAMERA_2D_STORAGE_KEY);
    } catch (_) {
      /* ignore storage errors */
    }
  }
  return defaults;
}

export function syncCamera2dPreferencesAcrossTabs(onChange) {
  if (typeof window === 'undefined' || typeof onChange !== 'function') return () => {};
  const handler = (e) => {
    if (!e || !e.key || e.key === CAMERA_2D_STORAGE_KEY) {
      onChange(readCamera2dPreferences());
    }
  };
  window.addEventListener('storage', handler);
  return () => window.removeEventListener('storage', handler);
}
