export const SMART_RENDER_PREFS_KEY = 'made3d_smart_render_v1';

export const DEFAULT_SMART_RENDER_PREFS = Object.freeze({
  temporalUpscale: true,
  foveatedRendering: true,
  staticShadowCache: true,
  autoBake: true,
});

function getStorage() {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch (_) {
    return null;
  }
}

export function normalizeSmartRenderPrefs(raw) {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_SMART_RENDER_PREFS };
  }
  return {
    temporalUpscale: raw.temporalUpscale === undefined ? DEFAULT_SMART_RENDER_PREFS.temporalUpscale : Boolean(raw.temporalUpscale),
    foveatedRendering: raw.foveatedRendering === undefined ? DEFAULT_SMART_RENDER_PREFS.foveatedRendering : Boolean(raw.foveatedRendering),
    staticShadowCache: raw.staticShadowCache === undefined ? DEFAULT_SMART_RENDER_PREFS.staticShadowCache : Boolean(raw.staticShadowCache),
    autoBake: raw.autoBake === undefined ? DEFAULT_SMART_RENDER_PREFS.autoBake : Boolean(raw.autoBake),
  };
}

export function readSmartRenderPrefs(storage = getStorage()) {
  if (!storage || typeof storage.getItem !== 'function') {
    return { ...DEFAULT_SMART_RENDER_PREFS };
  }
  try {
    const raw = storage.getItem(SMART_RENDER_PREFS_KEY);
    if (!raw) return { ...DEFAULT_SMART_RENDER_PREFS };
    return normalizeSmartRenderPrefs(JSON.parse(raw));
  } catch (_) {
    return { ...DEFAULT_SMART_RENDER_PREFS };
  }
}

export function writeSmartRenderPrefs(prefs, storage = getStorage()) {
  const normalized = normalizeSmartRenderPrefs(prefs);
  if (storage && typeof storage.setItem === 'function') {
    try {
      storage.setItem(SMART_RENDER_PREFS_KEY, JSON.stringify(normalized));
    } catch (_) {
      /* ignore storage errors */
    }
  }
  return normalized;
}

export function updateSmartRenderPrefs(patch = {}, storage = getStorage()) {
  const current = readSmartRenderPrefs(storage);
  return writeSmartRenderPrefs({ ...current, ...patch }, storage);
}
