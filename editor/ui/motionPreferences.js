export const MOTION_STORAGE_KEY = 'made3d_motion_level_v1';
export const VALID_MOTION_LEVELS = ['none', 'subtle', 'full'];
export const DEFAULT_MOTION_LEVEL = 'full';

const MOTION_LABELS = {
  none: 'Nada',
  subtle: 'Pocas',
  full: 'Completas',
};

const SPANISH_ALIASES = {
  nada: 'none',
  pocas: 'subtle',
  poco: 'subtle',
  completas: 'full',
  completa: 'full',
  full: 'full',
  subtle: 'subtle',
  none: 'none',
};

function getDefaultStorage() {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch (_) {
    return null;
  }
}

export function normalizeMotionLevel(raw) {
  if (raw === null || raw === undefined) return DEFAULT_MOTION_LEVEL;
  const key = String(raw).trim().toLowerCase();
  return SPANISH_ALIASES[key] || DEFAULT_MOTION_LEVEL;
}

export function getMotionLabel(level) {
  const norm = normalizeMotionLevel(level);
  return MOTION_LABELS[norm] || MOTION_LABELS[DEFAULT_MOTION_LEVEL];
}

export function readMotionPreference(storage = getDefaultStorage()) {
  if (!storage || typeof storage.getItem !== 'function') return DEFAULT_MOTION_LEVEL;
  try {
    const raw = storage.getItem(MOTION_STORAGE_KEY);
    if (!raw) return DEFAULT_MOTION_LEVEL;
    return normalizeMotionLevel(raw);
  } catch (_) {
    return DEFAULT_MOTION_LEVEL;
  }
}

export function writeMotionPreference(level, storage = getDefaultStorage()) {
  const norm = normalizeMotionLevel(level);
  if (storage && typeof storage.setItem === 'function') {
    try {
      storage.setItem(MOTION_STORAGE_KEY, norm);
    } catch (_) {}
  }
  return norm;
}

export function applyMotionToDocument(
  level = readMotionPreference(),
  doc = typeof document !== 'undefined' ? document : null
) {
  const norm = normalizeMotionLevel(level);
  if (doc?.documentElement?.dataset) {
    doc.documentElement.dataset.motionLevel = norm;
  }
  return norm;
}

export function syncMotionAcrossTabs(onChange = null) {
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') {
    return () => {};
  }
  const onStorage = (e) => {
    if (!e || !e.key || e.key === MOTION_STORAGE_KEY) {
      const next = applyMotionToDocument(readMotionPreference());
      onChange?.(next);
    }
  };
  const onCustom = (e) => {
    const next = applyMotionToDocument(e?.detail?.level ?? readMotionPreference());
    onChange?.(next);
  };
  window.addEventListener('storage', onStorage);
  window.addEventListener('made3d:motionchange', onCustom);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener('made3d:motionchange', onCustom);
  };
}

let _modeEnterTimer = 0;
let _modeEnterBound = false;

export function replayModeEnterAnimation(
  targetEl = typeof document !== 'undefined' ? document.querySelector?.('.viewport-wrap') : null,
  doc = typeof document !== 'undefined' ? document : null
) {
  if (!targetEl || !targetEl.classList) return false;
  const level = doc?.documentElement?.dataset?.motionLevel || readMotionPreference();
  if (level === 'none') {
    targetEl.classList.remove('is-mode-entering');
    return false;
  }
  if (_modeEnterTimer && typeof clearTimeout === 'function') {
    clearTimeout(_modeEnterTimer);
    _modeEnterTimer = 0;
  }
  targetEl.classList.remove('is-mode-entering');
  // Force a single clean reflow so the keyframe stagger replays every single time
  void targetEl.offsetWidth;
  targetEl.classList.add('is-mode-entering');
  if (typeof setTimeout === 'function') {
    const durationMs = level === 'subtle' ? 280 : 640;
    _modeEnterTimer = setTimeout(() => {
      targetEl.classList.remove('is-mode-entering');
      _modeEnterTimer = 0;
    }, durationMs);
    _modeEnterTimer?.unref?.();
  }
  return true;
}

export function bindModeEnterAnimations() {
  if (_modeEnterBound || typeof window === 'undefined' || typeof window.addEventListener !== 'function') {
    return;
  }
  _modeEnterBound = true;
  window.addEventListener('made3d:app-mode-change', () => {
    replayModeEnterAnimation();
  });
}
