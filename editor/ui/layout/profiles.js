import { scheduleControlsSyncToDeviceFolder } from '../../deviceStorage.js';
import {
  LAYOUT_CONFIG_VERSION,
  LAYOUT_PROFILES_STORAGE_PREFIX,
} from './constants.js';
import {
  normalizeLayoutMode,
  getLayoutStorageKey,
  createDefaultLayoutConfig,
  normalizeLayoutConfig,
} from './model.js';

export function serializeLayoutConfigJson(config) {
  const normalized = normalizeLayoutConfig(config, config?.mode);
  return JSON.stringify(normalized, null, 2);
}

export function serializeLayoutProfileJson(profile) {
  const mode = normalizeLayoutMode(profile?.config?.mode || profile?.mode);
  const payload = {
    version: LAYOUT_CONFIG_VERSION,
    name: String(profile?.name || 'Controles').trim() || 'Controles',
    mode,
    config: normalizeLayoutConfig(profile?.config, mode),
  };
  return JSON.stringify(payload, null, 2);
}

export function parseLayoutConfigJson(jsonText, fallbackMode = 'horizontal') {
  try {
    const parsed = JSON.parse(String(jsonText || ''));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, config: null, name: null, error: 'El JSON debe ser un objeto válido.' };
    }
    const rawCfg =
      parsed.config && typeof parsed.config === 'object' && !Array.isArray(parsed.config)
        ? parsed.config
        : parsed;
    if (
      !rawCfg.containers &&
      !rawCfg.gizmoDockPosition &&
      !rawCfg.items &&
      !rawCfg.containerStyles &&
      !rawCfg.modeBars &&
      !rawCfg.modeItems
    ) {
      return {
        ok: false,
        config: null,
        name: null,
        error: 'El JSON no contiene configuración de controles de Made3D.',
      };
    }
    const mode = normalizeLayoutMode(rawCfg.mode || parsed.mode || fallbackMode);
    const importedName =
      typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name.trim().slice(0, 48) : null;
    return {
      ok: true,
      config: normalizeLayoutConfig(rawCfg, mode),
      name: importedName,
      error: null,
    };
  } catch (err) {
    return {
      ok: false,
      config: null,
      name: null,
      error: err?.message || 'Formato JSON inválido.',
    };
  }
}

export function readLayoutConfig(
  mode = 'horizontal',
  storage = typeof localStorage !== 'undefined' ? localStorage : null
) {
  const normalizedMode = normalizeLayoutMode(mode);
  if (!storage) return createDefaultLayoutConfig(normalizedMode);
  try {
    const raw = storage.getItem(getLayoutStorageKey(normalizedMode));
    if (!raw) return createDefaultLayoutConfig(normalizedMode);
    return normalizeLayoutConfig(JSON.parse(raw), normalizedMode);
  } catch (_) {
    return createDefaultLayoutConfig(normalizedMode);
  }
}

export function writeLayoutConfig(
  config,
  storage = typeof localStorage !== 'undefined' ? localStorage : null
) {
  const normalized = normalizeLayoutConfig(config, config?.mode);
  if (storage) {
    try {
      storage.setItem(getLayoutStorageKey(normalized.mode), JSON.stringify(normalized));
    } catch (_) {
      /* ignore storage errors */
    }
  }
  return normalized;
}

export function resetLayoutConfig(
  mode = 'horizontal',
  storage = typeof localStorage !== 'undefined' ? localStorage : null
) {
  const defaults = createDefaultLayoutConfig(mode);
  return writeLayoutConfig(defaults, storage);
}

export function getLayoutProfilesStorageKey(mode = 'horizontal') {
  return `${LAYOUT_PROFILES_STORAGE_PREFIX}${normalizeLayoutMode(mode)}`;
}

function generateProfileId() {
  return `prof_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function createDefaultProfile(mode = 'horizontal', configOverride = null) {
  const normalizedMode = normalizeLayoutMode(mode);
  return {
    id: `default-${normalizedMode}`,
    name: 'Predeterminado',
    isDefault: true,
    updatedAt: Date.now(),
    config: normalizeLayoutConfig(configOverride || createDefaultLayoutConfig(normalizedMode), normalizedMode),
  };
}

export function readLayoutProfiles(
  mode = 'horizontal',
  storage = typeof localStorage !== 'undefined' ? localStorage : null
) {
  const normalizedMode = normalizeLayoutMode(mode);
  const fallbackStore = () => {
    const seed = createDefaultProfile(normalizedMode, readLayoutConfig(normalizedMode, storage));
    return { activeProfileId: seed.id, profiles: [seed] };
  };

  if (!storage) return fallbackStore();
  try {
    const raw = storage.getItem(getLayoutProfilesStorageKey(normalizedMode));
    if (!raw) {
      const seeded = fallbackStore();
      writeLayoutProfiles(normalizedMode, seeded, storage);
      return seeded;
    }
    const parsed = JSON.parse(raw);
    const listRaw = Array.isArray(parsed?.profiles) ? parsed.profiles : [];
    const seen = new Set();
    const profiles = [];
    for (const item of listRaw) {
      if (!item || typeof item !== 'object') continue;
      const id = typeof item.id === 'string' && item.id.trim() ? item.id.trim() : generateProfileId();
      if (seen.has(id)) continue;
      seen.add(id);
      const name =
        typeof item.name === 'string' && item.name.trim() ? item.name.trim().slice(0, 48) : 'Control personalizado';
      profiles.push({
        id,
        name,
        isDefault: Boolean(item.isDefault),
        updatedAt: Number(item.updatedAt) || Date.now(),
        config: normalizeLayoutConfig(item.config, normalizedMode),
      });
    }
    if (!profiles.length) {
      const seeded = fallbackStore();
      writeLayoutProfiles(normalizedMode, seeded, storage);
      return seeded;
    }
    const activeExists = profiles.some((p) => p.id === parsed?.activeProfileId);
    return {
      activeProfileId: activeExists ? parsed.activeProfileId : profiles[0].id,
      profiles,
    };
  } catch (_) {
    return fallbackStore();
  }
}

export function writeLayoutProfiles(
  mode = 'horizontal',
  store,
  storage = typeof localStorage !== 'undefined' ? localStorage : null
) {
  const normalizedMode = normalizeLayoutMode(mode);
  let profiles = Array.isArray(store?.profiles) ? store.profiles : [];
  if (!profiles.length) {
    profiles = [createDefaultProfile(normalizedMode)];
  }
  const normalizedProfiles = profiles.map((p, idx) => ({
    id: typeof p.id === 'string' && p.id.trim() ? p.id.trim() : generateProfileId(),
    name: typeof p.name === 'string' && p.name.trim() ? p.name.trim().slice(0, 48) : `Control ${idx + 1}`,
    isDefault: Boolean(p.isDefault),
    updatedAt: Number(p.updatedAt) || Date.now(),
    config: normalizeLayoutConfig(p.config, normalizedMode),
  }));
  const active =
    normalizedProfiles.find((p) => p.id === store?.activeProfileId) || normalizedProfiles[0];
  const nextStore = {
    activeProfileId: active.id,
    profiles: normalizedProfiles,
  };
  if (storage) {
    try {
      storage.setItem(getLayoutProfilesStorageKey(normalizedMode), JSON.stringify(nextStore));
    } catch (_) {
      /* ignore */
    }
    if (typeof window !== 'undefined' && typeof localStorage !== 'undefined' && storage === localStorage) {
      scheduleControlsSyncToDeviceFolder(normalizedMode, nextStore);
    }
  }
  writeLayoutConfig(active.config, storage);
  return nextStore;
}

export function getLayoutProfileById(
  mode = 'horizontal',
  profileId = '',
  storage = typeof localStorage !== 'undefined' ? localStorage : null
) {
  const store = readLayoutProfiles(mode, storage);
  const found = profileId ? store.profiles.find((p) => p.id === profileId) : null;
  return found || store.profiles.find((p) => p.id === store.activeProfileId) || store.profiles[0];
}

export function setActiveLayoutProfile(
  mode = 'horizontal',
  profileId,
  storage = typeof localStorage !== 'undefined' ? localStorage : null
) {
  const store = readLayoutProfiles(mode, storage);
  if (!store.profiles.some((p) => p.id === profileId)) return store;
  return writeLayoutProfiles(mode, { ...store, activeProfileId: profileId }, storage);
}

export function createLayoutProfile(
  mode = 'horizontal',
  { name = '', config = null, activate = true } = {},
  storage = typeof localStorage !== 'undefined' ? localStorage : null
) {
  const normalizedMode = normalizeLayoutMode(mode);
  const store = readLayoutProfiles(normalizedMode, storage);
  const cleanName =
    String(name || '').trim().slice(0, 48) || `Mi diseño ${store.profiles.length + 1}`;
  const profile = {
    id: generateProfileId(),
    name: cleanName,
    isDefault: false,
    updatedAt: Date.now(),
    config: normalizeLayoutConfig(config || createDefaultLayoutConfig(normalizedMode), normalizedMode),
  };
  const nextStore = writeLayoutProfiles(
    normalizedMode,
    {
      activeProfileId: activate ? profile.id : store.activeProfileId,
      profiles: [...store.profiles, profile],
    },
    storage
  );
  return {
    store: nextStore,
    profile: nextStore.profiles.find((p) => p.id === profile.id) || profile,
  };
}

export function renameLayoutProfile(
  mode = 'horizontal',
  profileId,
  newName,
  storage = typeof localStorage !== 'undefined' ? localStorage : null
) {
  const store = readLayoutProfiles(mode, storage);
  const clean = String(newName || '').trim().slice(0, 48);
  if (!clean) return store;
  const profiles = store.profiles.map((p) =>
    p.id === profileId ? { ...p, name: clean, updatedAt: Date.now() } : p
  );
  return writeLayoutProfiles(mode, { ...store, profiles }, storage);
}

export function saveLayoutProfileConfig(
  mode = 'horizontal',
  profileId,
  nextConfig,
  storage = typeof localStorage !== 'undefined' ? localStorage : null
) {
  const normalizedMode = normalizeLayoutMode(mode);
  const store = readLayoutProfiles(normalizedMode, storage);
  const targetId = profileId || store.activeProfileId;
  let found = false;
  const profiles = store.profiles.map((p) => {
    if (p.id !== targetId) return p;
    found = true;
    return {
      ...p,
      updatedAt: Date.now(),
      config: normalizeLayoutConfig(nextConfig, normalizedMode),
    };
  });
  if (!found && profiles.length) {
    profiles[0] = {
      ...profiles[0],
      updatedAt: Date.now(),
      config: normalizeLayoutConfig(nextConfig, normalizedMode),
    };
  }
  return writeLayoutProfiles(normalizedMode, { ...store, profiles }, storage);
}

export function deleteLayoutProfile(
  mode = 'horizontal',
  profileId,
  storage = typeof localStorage !== 'undefined' ? localStorage : null
) {
  const normalizedMode = normalizeLayoutMode(mode);
  const store = readLayoutProfiles(normalizedMode, storage);
  const remaining = store.profiles.filter((p) => p.id !== profileId);
  if (!remaining.length) {
    return resetAllLayoutProfiles(normalizedMode, storage);
  }
  const activeProfileId = remaining.some((p) => p.id === store.activeProfileId)
    ? store.activeProfileId
    : remaining[0].id;
  return writeLayoutProfiles(normalizedMode, { activeProfileId, profiles: remaining }, storage);
}

export function resetAllLayoutProfiles(
  mode = 'horizontal',
  storage = typeof localStorage !== 'undefined' ? localStorage : null
) {
  const normalizedMode = normalizeLayoutMode(mode);
  const def = createDefaultProfile(normalizedMode);
  return writeLayoutProfiles(
    normalizedMode,
    { activeProfileId: def.id, profiles: [def] },
    storage
  );
}

export function importLayoutProfileJson(
  mode = 'horizontal',
  jsonText,
  { name = '', activate = true } = {},
  storage = typeof localStorage !== 'undefined' ? localStorage : null
) {
  const normalizedMode = normalizeLayoutMode(mode);
  const parsed = parseLayoutConfigJson(jsonText, normalizedMode);
  if (!parsed.ok) {
    return { ok: false, store: null, profile: null, error: parsed.error };
  }
  const finalName =
    String(name || '').trim() || parsed.name || `Importado (${normalizedMode === 'vertical' ? 'Vert.' : 'Horiz.'})`;
  const res = createLayoutProfile(
    normalizedMode,
    { name: finalName, config: { ...parsed.config, mode: normalizedMode }, activate },
    storage
  );
  return { ok: true, store: res.store, profile: res.profile, error: null };
}
