export const SECRET_TEMPLATES_STORAGE_KEY = 'made3d_secret_templates_v1';
export const SECRET_TEMPLATE_KEYS = Object.freeze(['made_biker', 'made_biker_mom']);
export const SECRET_TEMPLATES_TAP_TARGET = 7;
export const SECRET_TEMPLATES_RESET_MS = 3000;
export const SECRET_TEMPLATES_PASSCODE = 'AUDACITY';
export const SECRET_TEMPLATES_CHANGE_EVENT = 'made3d:secret-templates-change';

export function isSecretTemplateKey(key) {
  return typeof key === 'string' && SECRET_TEMPLATE_KEYS.includes(key);
}

export function isSecretTemplatesUnlocked() {
  try {
    if (typeof localStorage === 'undefined') return false;
    return localStorage.getItem(SECRET_TEMPLATES_STORAGE_KEY) === '1';
  } catch (_) {
    return false;
  }
}

export function setSecretTemplatesUnlocked(unlocked) {
  const next = Boolean(unlocked);
  try {
    if (typeof localStorage !== 'undefined') {
      if (next) {
        localStorage.setItem(SECRET_TEMPLATES_STORAGE_KEY, '1');
      } else {
        localStorage.removeItem(SECRET_TEMPLATES_STORAGE_KEY);
      }
    }
  } catch (_) {
    /* ignore storage errors */
  }
  if (typeof window !== 'undefined' && typeof CustomEvent === 'function') {
    const detail = { unlocked: next };
    try {
      window.dispatchEvent(new CustomEvent(SECRET_TEMPLATES_CHANGE_EVENT, { detail }));
    } catch (_) {}
  }
  return next;
}

export function verifySecretTemplatesPasscode(value) {
  return String(value ?? '').trim() === SECRET_TEMPLATES_PASSCODE;
}

export function applySecretTemplatesVisibility(container) {
  const unlocked = isSecretTemplatesUnlocked();
  if (!container) return unlocked;

  for (const key of SECRET_TEMPLATE_KEYS) {
    const cards = container.querySelectorAll(`.template-option[data-template="${key}"]`);
    for (const card of cards) {
      card.hidden = !unlocked;
    }
  }

  const charactersSection = container.querySelector('.template-category[data-category="characters"]');
  if (charactersSection) {
    const subtitleEl = charactersSection.querySelector('.template-category-meta small');
    if (subtitleEl) {
      subtitleEl.textContent = unlocked
        ? 'Made Biker, Mamá Made y Personaje IK'
        : 'Personaje IK';
    }
  }

  return unlocked;
}
