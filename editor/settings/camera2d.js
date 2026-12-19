import { isMobilePhoneDevice } from '../../made3d.module.js';
import {
  DEFAULT_CAMERA_2D_PREFERENCES,
  readCamera2dPreferences,
  updateCamera2dPreferences,
  resetCamera2dPreferences,
  normalizeShortcutKeyInput,
  formatCamera2dShortcutLabel,
  getReservedShortcutConflict,
  syncCamera2dPreferencesAcrossTabs,
} from '../ui/camera2dPreferences.js';
import { readLanguagePreference } from '../ui/languagePreferences.js';
import { showToast, settingsRuntime } from './state.js';

export function initCamera2dSection() {
  const keyBadge = document.getElementById('cam2d-key-state');
  const keyCapEl = document.getElementById('cam2d-key-cap');
  const btnCapture = document.getElementById('btn-cam2d-key-capture');
  const btnClear = document.getElementById('btn-cam2d-key-clear');
  const btnReset = document.getElementById('btn-cam2d-key-reset');
  const btnKeyOn = document.getElementById('btn-cam2d-key-on');
  const btnKeyOff = document.getElementById('btn-cam2d-key-off');
  const keyHintEl = document.getElementById('cam2d-key-hint');
  const keyConflictEl = document.getElementById('cam2d-key-conflict');

  const touchBadge = document.getElementById('cam2d-touch-state');
  const btnTouchOn = document.getElementById('btn-cam2d-touch-on');
  const btnTouchOff = document.getElementById('btn-cam2d-touch-off');
  const touchHintEl = document.getElementById('cam2d-touch-hint');

  let listening = false;

  const stopListening = () => {
    if (!listening) return;
    listening = false;
    window.removeEventListener('keydown', onCaptureKeyDown, true);
    syncUI();
  };

  const syncUI = (prefsOverride = null) => {
    const prefs = prefsOverride || readCamera2dPreferences();
    const lang = readLanguagePreference();
    const isEn = lang === 'en';
    const isPhone = isMobilePhoneDevice();

    const keyLabel = formatCamera2dShortcutLabel(prefs, lang);
    const hasKey = Boolean(prefs.shortcutKey);
    const conflict = hasKey ? getReservedShortcutConflict(prefs.shortcutKey, prefs.shortcutCode) : '';

    if (keyBadge) {
      if (!prefs.shortcutEnabled) {
        keyBadge.textContent = isEn ? 'Off' : 'Desactivado';
      } else if (listening) {
        keyBadge.textContent = isEn ? 'Listening…' : 'Esperando tecla…';
      } else {
        keyBadge.textContent = keyLabel;
      }
    }

    if (keyCapEl) {
      keyCapEl.textContent = listening
        ? (isEn ? 'Press a key…' : 'Pulsa una tecla…')
        : keyLabel;
      keyCapEl.classList.toggle('is-listening', listening);
      keyCapEl.classList.toggle('is-empty', !listening && !hasKey);
    }

    if (btnCapture) {
      btnCapture.classList.toggle('is-active', listening);
      btnCapture.classList.toggle('is-listening', listening);
      btnCapture.setAttribute('aria-pressed', listening ? 'true' : 'false');
      btnCapture.textContent = listening
        ? (isEn ? 'Cancel (Esc)' : 'Cancelar (Esc)')
        : (isEn ? 'Change key' : 'Cambiar tecla');
    }

    if (btnClear) {
      btnClear.disabled = !hasKey;
    }

    if (btnReset) {
      const isDefault =
        prefs.shortcutKey === DEFAULT_CAMERA_2D_PREFERENCES.shortcutKey &&
        prefs.shortcutCode === DEFAULT_CAMERA_2D_PREFERENCES.shortcutCode &&
        prefs.shortcutEnabled === DEFAULT_CAMERA_2D_PREFERENCES.shortcutEnabled;
      btnReset.disabled = isDefault;
    }

    if (btnKeyOn) {
      btnKeyOn.classList.toggle('is-active', prefs.shortcutEnabled);
      btnKeyOn.setAttribute('aria-pressed', prefs.shortcutEnabled ? 'true' : 'false');
    }
    if (btnKeyOff) {
      btnKeyOff.classList.toggle('is-active', !prefs.shortcutEnabled);
      btnKeyOff.setAttribute('aria-pressed', !prefs.shortcutEnabled ? 'true' : 'false');
    }

    if (keyConflictEl) {
      if (conflict && prefs.shortcutEnabled) {
        keyConflictEl.hidden = false;
        keyConflictEl.textContent = isEn
          ? `Note: "${keyLabel}" is also used by "${conflict}". Choose another key to avoid conflicts.`
          : `Aviso: la tecla "${keyLabel}" también se usa en "${conflict}". Elige otra para evitar conflictos.`;
      } else {
        keyConflictEl.hidden = true;
        keyConflictEl.textContent = '';
      }
    }

    if (keyHintEl) {
      if (isPhone) {
        keyHintEl.textContent = isEn
          ? 'This shortcut works when using a computer or a physical keyboard connected to your phone.'
          : 'Este atajo funciona en computadora o si conectas un teclado físico al teléfono.';
      } else if (!prefs.shortcutEnabled) {
        keyHintEl.textContent = isEn
          ? 'Keyboard shortcut disabled. Enable it to switch between 3D and 2D camera from the viewport.'
          : 'Atajo de teclado desactivado. Actívalo para entrar y salir de la cámara 2D desde el visor.';
      } else if (!hasKey) {
        keyHintEl.textContent = isEn
          ? 'Press "Change key" and tap any key on your keyboard to assign it.'
          : 'Pulsa "Cambiar tecla" y presiona una tecla de tu teclado para asignarla.';
      } else {
        keyHintEl.textContent = isEn
          ? `Press "${keyLabel}" in the Studio to open the 2D camera from the side you are facing. Press it again to return to 3D.`
          : `Pulsa "${keyLabel}" en el Estudio para abrir la cámara 2D según el lado desde el que miras. Púlsala de nuevo para volver a 3D.`;
      }
    }

    if (touchBadge) {
      touchBadge.textContent = prefs.touchGestureEnabled
        ? (isEn ? '3 fingers · On' : '3 dedos · Activo')
        : (isEn ? 'Off' : 'Desactivado');
    }
    if (btnTouchOn) {
      btnTouchOn.classList.toggle('is-active', prefs.touchGestureEnabled);
      btnTouchOn.setAttribute('aria-pressed', prefs.touchGestureEnabled ? 'true' : 'false');
    }
    if (btnTouchOff) {
      btnTouchOff.classList.toggle('is-active', !prefs.touchGestureEnabled);
      btnTouchOff.setAttribute('aria-pressed', !prefs.touchGestureEnabled ? 'true' : 'false');
    }
    if (touchHintEl) {
      if (prefs.touchGestureEnabled) {
        touchHintEl.textContent = isEn
          ? 'Tap the 3D viewport with 3 fingers at once to open the 2D camera aligned to the closest side (Front, Back, Left, Right, Top, or Bottom). Tap with 3 fingers again to return to 3D.'
          : 'Toca el visor 3D con 3 dedos a la vez para abrir la cámara 2D alineada al lado más cercano (Frontal, Trasera, Izquierda, Derecha, Superior o Inferior). Vuelve a tocar con 3 dedos para regresar a 3D.';
      } else {
        touchHintEl.textContent = isEn
          ? 'The 3-finger gesture is disabled on touch screens.'
          : 'El gesto de 3 dedos está desactivado en pantallas táctiles.';
      }
    }
  };

  function onCaptureKeyDown(e) {
    if (!listening) return;
    e.preventDefault();
    e.stopPropagation();

    const lang = readLanguagePreference();
    if (e.key === 'Escape') {
      stopListening();
      showToast(lang === 'en' ? 'Key assignment cancelled.' : 'Asignación de tecla cancelada.');
      return;
    }

    const parsed = normalizeShortcutKeyInput(e.key, e.code);
    if (!parsed) {
      return;
    }

    const saved = updateCamera2dPreferences({
      shortcutKey: parsed.key,
      shortcutCode: parsed.code,
      shortcutEnabled: true,
    });
    listening = false;
    window.removeEventListener('keydown', onCaptureKeyDown, true);
    syncUI(saved);

    const label = formatCamera2dShortcutLabel(saved, lang);
    const conflict = getReservedShortcutConflict(saved.shortcutKey, saved.shortcutCode);
    if (conflict) {
      showToast(
        lang === 'en'
          ? `Key "${label}" saved (conflicts with "${conflict}").`
          : `Tecla "${label}" guardada (también se usa en "${conflict}").`,
        true,
        3400
      );
    } else {
      showToast(
        lang === 'en'
          ? `3D/2D key set to "${label}".`
          : `Tecla 3D/2D configurada en "${label}".`
      );
    }
  }

  btnCapture?.addEventListener('click', () => {
    if (listening) {
      stopListening();
      return;
    }
    listening = true;
    syncUI();
    window.addEventListener('keydown', onCaptureKeyDown, true);
  });

  btnClear?.addEventListener('click', () => {
    stopListening();
    const saved = updateCamera2dPreferences({
      shortcutKey: '',
      shortcutCode: '',
    });
    syncUI(saved);
    const lang = readLanguagePreference();
    showToast(lang === 'en' ? '3D/2D key cleared.' : 'Tecla 3D/2D quitada.');
  });

  btnReset?.addEventListener('click', () => {
    stopListening();
    const current = readCamera2dPreferences();
    const saved = updateCamera2dPreferences({
      shortcutKey: DEFAULT_CAMERA_2D_PREFERENCES.shortcutKey,
      shortcutCode: DEFAULT_CAMERA_2D_PREFERENCES.shortcutCode,
      shortcutEnabled: true,
      touchGestureEnabled: current.touchGestureEnabled,
    });
    syncUI(saved);
    const lang = readLanguagePreference();
    const label = formatCamera2dShortcutLabel(saved, lang);
    showToast(
      lang === 'en'
        ? `3D/2D key reset to "${label}".`
        : `Tecla 3D/2D restablecida a "${label}".`
    );
  });

  btnKeyOn?.addEventListener('click', () => {
    const saved = updateCamera2dPreferences({ shortcutEnabled: true });
    syncUI(saved);
    const lang = readLanguagePreference();
    showToast(lang === 'en' ? 'Keyboard shortcut enabled.' : 'Atajo de teclado activado.');
  });
  btnKeyOff?.addEventListener('click', () => {
    stopListening();
    const saved = updateCamera2dPreferences({ shortcutEnabled: false });
    syncUI(saved);
    const lang = readLanguagePreference();
    showToast(lang === 'en' ? 'Keyboard shortcut disabled.' : 'Atajo de teclado desactivado.');
  });

  btnTouchOn?.addEventListener('click', () => {
    const saved = updateCamera2dPreferences({ touchGestureEnabled: true });
    syncUI(saved);
    const lang = readLanguagePreference();
    showToast(lang === 'en' ? '3-finger gesture enabled.' : 'Gesto de 3 dedos activado.');
  });
  btnTouchOff?.addEventListener('click', () => {
    const saved = updateCamera2dPreferences({ touchGestureEnabled: false });
    syncUI(saved);
    const lang = readLanguagePreference();
    showToast(lang === 'en' ? '3-finger gesture disabled.' : 'Gesto de 3 dedos desactivado.');
  });

  if (typeof window !== 'undefined') {
    window.addEventListener('blur', stopListening);
    window.addEventListener('made3d:languagechange', () => syncUI());
    window.addEventListener('resize', () => syncUI());
  }

  settingsRuntime.syncCamera2d = () => syncUI();
  syncCamera2dPreferencesAcrossTabs((next) => syncUI(next));
  syncUI();

  return {
    syncUI,
    resetToDefaults: () => {
      stopListening();
      syncUI(resetCamera2dPreferences());
    },
  };
}
