import { bindRangeControls } from '../editor/ui/rangeControls.js';
import { bindWebControls } from '../editor/ui/webControls.js';
import { initNativeLandscapeGuard } from '../editor/ui/mobileLandscape.js';
import { bindScrollbars } from '../editor/ui/scrollbars.js';
import {
  isPreloadMode,
  notifyPreloadReady,
  finishPageBoot,
  navigateWithPreload,
  verifyOrientationBeforeSwitch,
  settleFullscreenBeforeBoot,
} from '../editor/ui/pageTransition.js';
import {
  bindSafeAreaSync,
  SAFE_AREA_STORAGE_KEY,
  SCREEN_CORNERS_STORAGE_KEY,
  ensureScreenCornersPrompt,
} from '../editor/ui/safeArea.js';
import { applyThemeToDocument } from '../editor/ui/themePreferences.js';
import { LANGUAGE_STORAGE_KEY } from '../editor/ui/languagePreferences.js';
import { MOTION_STORAGE_KEY } from '../editor/ui/motionPreferences.js';
import { CAMERA_2D_STORAGE_KEY } from '../editor/ui/camera2dPreferences.js';
import { initPWA, DISPLAY_MODE_STORAGE_KEY } from '../editor/ui/pwa.js';
import { initZoomGuard } from '../editor/ui/zoomGuard.js';
import {
  showToast,
  settingsRuntime,
  createSettingsNavigation,
  createSettingsAccordions,
} from '../editor/settings/state.js';
import {
  initOrientationSection,
  initDisplayModeSection,
  initScreenCornersSection,
  initStorageSection,
  initLanguageSection,
  initMotionSection,
} from '../editor/settings/preferences.js';
import { initThemeSection } from '../editor/settings/theme.js';
import { initEditorSection } from '../editor/settings/editorControls.js';
import { initCamera2dSection } from '../editor/settings/camera2d.js';
import { initEditorResetSection } from '../editor/settings/resetEditor.js';
import { initInfoSection } from '../editor/settings/info.js';
import {
  loadStreakState,
  saveStreakState,
  syncStreakAcrossTabs,
  redeemGiftCode,
  openBonusChest,
  equipAccessory,
  toggleEquipPetAnimation,
  getActivePet,
  registerStreakBackupScheduler,
} from '../editor/streak/streakState.js';
import { showGiftChestPickerOverlay } from '../editor/streak/streakModal.js';
import { initFloatingPet } from '../editor/streak/floatingPet.js';
import { scheduleStreakSyncToDeviceFolder } from '../editor/deviceStorage.js';

const { setActiveSection, setActivePrefTab } = createSettingsNavigation();
createSettingsAccordions();
const displayModeCtrl = initDisplayModeSection();
const mobileOrientCtrl = initOrientationSection();
const screenCornersCtrl = initScreenCornersSection();
initLanguageSection();
initMotionSection();

document.getElementById('btn-settings-projects')?.addEventListener('click', (e) => {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  const href = e.currentTarget.getAttribute('href') || './index.html';
  void navigateWithPreload(href, {
    targetKind: 'projects',
    message: 'Volviendo a proyectos...',
    preloadMessage: 'Verificando orientación y cargando proyectos...',
    nextBootMessage: 'Abriendo gestor de proyectos...',
  });
});

document.getElementById('btn-settings-studio')?.addEventListener('click', (e) => {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  const href = e.currentTarget.getAttribute('href') || './studio.html';
  void navigateWithPreload(href, {
    targetKind: 'studio',
    message: 'Abriendo estudio 3D...',
    preloadMessage: 'Verificando orientación y cargando escena...',
    nextBootMessage: 'Abriendo estudio 3D...',
  });
});

window.addEventListener('resize', () => {
  if (settingsRuntime.activeSection === 'tema') settingsRuntime.renderThemeWheel();
});

const _preload = isPreloadMode();
verifyOrientationBeforeSwitch();
if (!_preload) {
  initZoomGuard();
  initPWA({
    onInstalled: () => showToast('Made3D Studio Beta instalada correctamente.'),
  });
  initNativeLandscapeGuard();
  registerStreakBackupScheduler(scheduleStreakSyncToDeviceFolder);
  initFloatingPet();
}

function initGiftCodeSection() {
  const form = document.getElementById('form-gift-code');
  const input = document.getElementById('gift-code-input');
  const coinsBadge = document.getElementById('pref-gift-coins-badge');
  const feedback = document.getElementById('gift-code-feedback');
  const redeemedWrap = document.getElementById('gift-code-redeemed-wrap');
  const redeemedList = document.getElementById('gift-code-redeemed-list');
  if (!form || !input) return;

  const renderState = (st) => {
    if (coinsBadge) coinsBadge.textContent = `✦ ${st.coins}`;
    const codes = Array.isArray(st.redeemedCodes) ? st.redeemedCodes : [];
    if (redeemedWrap && redeemedList) {
      redeemedWrap.hidden = codes.length === 0;
      redeemedList.innerHTML = codes
        .map((c) => `<span class="gift-code-chip">✓ ${String(c).replace(/[<>&"]/g, '')}</span>`)
        .join('');
    }
  };

  const showFeedback = (msg, isOk) => {
    if (!feedback) return;
    feedback.hidden = false;
    feedback.textContent = msg;
    feedback.classList.toggle('is-ok', Boolean(isOk));
    feedback.classList.toggle('is-err', !isOk);
  };

  renderState(loadStreakState());
  syncStreakAcrossTabs((next) => renderState(next));

  input.addEventListener('input', () => {
    input.value = String(input.value || '')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 6);
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const raw = input.value || '';
    const current = loadStreakState();
    const res = redeemGiftCode(current, raw);
    if (!res.ok) {
      if (res.reason === 'empty_code') {
        showFeedback('Escribe un código de 6 caracteres.', false);
      } else if (res.reason === 'already_redeemed') {
        showFeedback('Este código ya fue canjeado anteriormente.', false);
      } else {
        showFeedback('Código no válido. Verifica los 6 caracteres.', false);
      }
      return;
    }
    const saved = saveStreakState(res.state);
    input.value = '';
    renderState(saved);

    if (res.kind === 'chest_pick') {
      const chestId = res.reward.chestId || 'chest_legendary';
      const chestCount = res.reward.chestCount || 3;
      const pickMsg = `¡Código canjeado! Elige 1 de los ${chestCount} cofres legendarios.`;
      showFeedback(pickMsg, true);
      showToast(pickMsg);

      const activePet = getActivePet(saved);
      showGiftChestPickerOverlay({
        chestId,
        chestCount,
        activeSpeciesId: activePet?.speciesId || 'llamita',
        activeEquipped: saved.equippedAccessories || {},
        onPickChest: () => {
          const latest = loadStreakState();
          const openRes = openBonusChest(latest, chestId);
          if (!openRes.ok) return openRes;
          const updated = saveStreakState(openRes.state);
          renderState(updated);
          return { ...openRes, state: updated };
        },
        onDeferChest: () => {
          const latest = loadStreakState();
          const existingChests = Array.isArray(latest.chests) ? latest.chests : [];
          const deferredChest = {
            uid: `chest_gift_${Date.now()}_${chestId}`,
            chestId,
            obtainedAt: Date.now(),
          };
          const updated = saveStreakState({
            ...latest,
            chests: [...existingChests, deferredChest],
          });
          renderState(updated);
          const deferMsg = 'Guardamos 1 cofre legendario en tu panel de racha para después.';
          showFeedback(deferMsg, true);
          showToast(deferMsg);
        },
        onEquipAccessory: (category, accId) => {
          const latest = loadStreakState();
          const nextState = equipAccessory(latest, category, accId);
          if (nextState !== latest) {
            saveStreakState(nextState);
          }
        },
        onEquipAnimation: (animId) => {
          const latest = loadStreakState();
          const eqRes = toggleEquipPetAnimation(latest, animId);
          if (eqRes.ok) {
            saveStreakState(eqRes.state);
          }
          return eqRes;
        },
        onClose: ({ opened } = {}) => {
          renderState(loadStreakState());
          if (opened) {
            showToast('¡Recompensas legendarias añadidas a tu colección!');
          }
        },
      });
      return;
    }

    const msg = res.repeatable
      ? `¡Código de prueba canjeado! Recibiste +${res.reward.coins} monedas (puedes volver a usarlo).`
      : `¡Código canjeado! Recibiste +${res.reward.coins} monedas.`;
    showFeedback(msg, true);
    showToast(msg);
  });
}
initGiftCodeSection();
initStorageSection();
initThemeSection();
initEditorSection();
initCamera2dSection();
initEditorResetSection({
  onAfterReset: (res) => {
    if (res?.resetCategories?.includes('studioPrefs')) {
      settingsRuntime.syncCamera2d?.();
    }
    if (res?.resetCategories?.includes('displayStorage')) {
      verifyOrientationBeforeSwitch();
      displayModeCtrl.syncUI();
      mobileOrientCtrl.syncFromStorage?.();
      screenCornersCtrl.syncUI();
    }
  },
});
initInfoSection();
bindRangeControls();
bindWebControls();

const _scrollbarHandles = [
  ...bindScrollbars(['.settings-sidebar'], { axis: 'x', edgeOffset: 2 }),
  ...bindScrollbars(['.settings-sidebar', '.settings-content', '.hub-modal-card'], {
    axis: 'y',
  }),
];
settingsRuntime.syncScrollbars = () => {
  for (const h of _scrollbarHandles) h.sync();
};
bindSafeAreaSync(() => requestAnimationFrame(() => settingsRuntime.syncScrollbars()));

const resyncSettingsOnReturn = (ev) => {
  if (typeof window !== 'undefined' && window.__MADE3D_SHELL_HOST__) return;
  verifyOrientationBeforeSwitch();
  displayModeCtrl.syncUI();
  mobileOrientCtrl.syncFromStorage?.();
  screenCornersCtrl.syncUI();
  if (!_preload) {
    ensureScreenCornersPrompt({
      onChange: () => {
        screenCornersCtrl.syncUI();
        requestAnimationFrame(() => settingsRuntime.syncScrollbars());
      },
    });
  }
  applyThemeToDocument();
  if (settingsRuntime.activeSection === 'tema') settingsRuntime.renderThemeWheel();
  settingsRuntime.syncEditorLayout();
  settingsRuntime.syncLanguage?.();
  settingsRuntime.syncMotion?.();
  settingsRuntime.syncCamera2d?.();
  settingsRuntime.refreshStorageStatus();
  if (ev && ev.persisted) {
    finishPageBoot({ immediate: true });
  }
  requestAnimationFrame(() => settingsRuntime.syncScrollbars());
};

window.addEventListener('pageshow', resyncSettingsOnReturn);
window.addEventListener('focus', resyncSettingsOnReturn);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    resyncSettingsOnReturn();
  }
});
window.addEventListener('orientationchange', resyncSettingsOnReturn);
window.visualViewport?.addEventListener?.('resize', resyncSettingsOnReturn);
window.addEventListener('storage', (e) => {
  if (
    !e ||
    !e.key ||
    e.key === DISPLAY_MODE_STORAGE_KEY ||
    e.key === LANGUAGE_STORAGE_KEY ||
    e.key === MOTION_STORAGE_KEY ||
    e.key === CAMERA_2D_STORAGE_KEY ||
    e.key === SAFE_AREA_STORAGE_KEY ||
    e.key === SCREEN_CORNERS_STORAGE_KEY ||
    e.key.startsWith('made3d_editor_')
  ) {
    resyncSettingsOnReturn(e);
  }
});
if (typeof MutationObserver === 'function' && document.documentElement) {
  const docObs = new MutationObserver(() => {
    if (settingsRuntime.activeSection === 'tema') settingsRuntime.renderThemeWheel();
    requestAnimationFrame(() => settingsRuntime.syncScrollbars());
  });
  docObs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
}

try {
  const params = new URLSearchParams(window.location.search);
  const initialSection = params.get('section') || 'preferencias';
  const initialPref = params.get('pref') || 'orientacion';
  setActivePrefTab(initialPref, { updateUrl: false });
  setActiveSection(initialSection, { updateUrl: false });
} catch (_) {
  setActivePrefTab('orientacion', { updateUrl: false });
  setActiveSection('preferencias', { updateUrl: false });
}

if (_preload) {
  notifyPreloadReady('settings', {
    section: settingsRuntime.activeSection,
    orientState: mobileOrientCtrl.getDeviceState(),
  });
} else {
  try {
    await settleFullscreenBeforeBoot();
    settingsRuntime.syncScrollbars();
    if (settingsRuntime.activeSection === 'tema') settingsRuntime.renderThemeWheel();
    ensureScreenCornersPrompt({
      onChange: () => {
        screenCornersCtrl.syncUI();
        requestAnimationFrame(() => settingsRuntime.syncScrollbars());
      },
    });
  } catch (_) {}
  let bootDone = false;
  let bootFallback = 0;
  const complete = () => {
    if (bootDone) return;
    bootDone = true;
    if (bootFallback && typeof clearTimeout === 'function') {
      clearTimeout(bootFallback);
      bootFallback = 0;
    }
    finishPageBoot();
  };
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(complete);
  }
  if (typeof setTimeout === 'function') {
    bootFallback = setTimeout(complete, 140);
    bootFallback?.unref?.();
  }
  if (typeof requestAnimationFrame !== 'function' && typeof setTimeout !== 'function') {
    complete();
  }
}
