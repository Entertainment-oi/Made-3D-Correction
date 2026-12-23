export const INTERFACE_MODE_STORAGE_KEY = 'made3d_interface_mode_v1';
export const INTERFACE_MODE_CHOSEN_KEY = 'made3d_interface_mode_chosen_v1';
export const VALID_INTERFACE_MODES = Object.freeze(['classic', 'intermediate', 'futuristic']);
export const DEFAULT_INTERFACE_MODE = 'classic';

export const INTERFACE_MODES = Object.freeze([
  {
    id: 'classic',
    label: 'Clásico',
    shortLabel: 'Clásico',
    description: 'Paneles mate compactos, bordes definidos y estética técnica de estudio.',
  },
  {
    id: 'intermediate',
    label: 'Intermedio',
    shortLabel: 'Intermedio',
    description: 'Superficies esmeriladas suaves, esquinas equilibradas y mayor comodidad visual.',
  },
  {
    id: 'futuristic',
    label: 'Futurista',
    shortLabel: 'Futurista',
    description: 'Cabina espacial translúcida con reflejos sutiles, tipografía geométrica y micro-retícula.',
  },
]);

const MODE_ALIASES = {
  classic: 'classic',
  clasico: 'classic',
  'clásico': 'classic',
  blender: 'classic',
  intermediate: 'intermediate',
  intermedio: 'intermediate',
  modern: 'intermediate',
  moderno: 'intermediate',
  futuristic: 'futuristic',
  futurista: 'futuristic',
  scifi: 'futuristic',
  'sci-fi': 'futuristic',
};

function getDefaultStorage() {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch (_) {
    return null;
  }
}

export function normalizeInterfaceMode(raw) {
  if (raw === null || raw === undefined) return DEFAULT_INTERFACE_MODE;
  const key = String(raw).trim().toLowerCase();
  return MODE_ALIASES[key] || DEFAULT_INTERFACE_MODE;
}

export function getInterfaceModeInfo(mode) {
  const norm = normalizeInterfaceMode(mode);
  return INTERFACE_MODES.find((m) => m.id === norm) || INTERFACE_MODES[0];
}

export function getInterfaceModeLabel(mode) {
  return getInterfaceModeInfo(mode).label;
}

export function getInterfaceModeShortLabel(mode) {
  return getInterfaceModeInfo(mode).shortLabel;
}

export function getInterfaceModeDescription(mode) {
  return getInterfaceModeInfo(mode).description;
}

export function readInterfaceModePreference(storage = getDefaultStorage()) {
  if (!storage || typeof storage.getItem !== 'function') return DEFAULT_INTERFACE_MODE;
  try {
    const raw = storage.getItem(INTERFACE_MODE_STORAGE_KEY);
    if (!raw) return DEFAULT_INTERFACE_MODE;
    return normalizeInterfaceMode(raw);
  } catch (_) {
    return DEFAULT_INTERFACE_MODE;
  }
}

export function writeInterfaceModePreference(mode, storage = getDefaultStorage()) {
  const norm = normalizeInterfaceMode(mode);
  if (storage && typeof storage.setItem === 'function') {
    try {
      storage.setItem(INTERFACE_MODE_STORAGE_KEY, norm);
    } catch (_) {
      /* ignore storage errors */
    }
  }
  return norm;
}

export function hasChosenInterfaceMode(storage = getDefaultStorage()) {
  if (!storage || typeof storage.getItem !== 'function') return true;
  try {
    return (
      storage.getItem(INTERFACE_MODE_CHOSEN_KEY) === '1' ||
      Boolean(storage.getItem(INTERFACE_MODE_STORAGE_KEY))
    );
  } catch (_) {
    return true;
  }
}

export function markInterfaceModeChosen(mode = DEFAULT_INTERFACE_MODE, storage = getDefaultStorage()) {
  const norm = writeInterfaceModePreference(mode, storage);
  if (storage && typeof storage.setItem === 'function') {
    try {
      storage.setItem(INTERFACE_MODE_CHOSEN_KEY, '1');
    } catch (_) {
      /* ignore storage errors */
    }
  }
  return norm;
}

export function applyInterfaceModeToDocument(
  mode = readInterfaceModePreference(),
  doc = typeof document !== 'undefined' ? document : null
) {
  const norm = normalizeInterfaceMode(mode);
  if (doc?.documentElement?.dataset) {
    doc.documentElement.dataset.interfaceMode = norm;
  }
  return norm;
}

export function syncInterfaceModeAcrossTabs(onChange = null) {
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') {
    return () => {};
  }
  const onStorage = (e) => {
    if (!e || !e.key || e.key === INTERFACE_MODE_STORAGE_KEY) {
      const next = applyInterfaceModeToDocument(readInterfaceModePreference());
      onChange?.(next);
    }
  };
  const onCustom = (e) => {
    const next = applyInterfaceModeToDocument(e?.detail?.mode ?? readInterfaceModePreference());
    onChange?.(next);
  };
  window.addEventListener('storage', onStorage);
  window.addEventListener('made3d:interfacemodechange', onCustom);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener('made3d:interfacemodechange', onCustom);
  };
}
