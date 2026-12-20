import { VERSION } from '../../made3d.module.js';
import { showToast } from './state.js';
import { tSettings } from '../ui/languagePreferences.js';
import { getShellHostWindow } from '../ui/pwa.js';
import { playVersionSplash } from '../ui/versionSplash.js';

export function initInfoSection() {
  const versionText = `v${VERSION || '0.2.5'} Beta`;
  const heroVersionEl = document.getElementById('info-app-version');
  const detailVersionEl = document.getElementById('info-detail-version');
  if (heroVersionEl) heroVersionEl.textContent = versionText;
  if (detailVersionEl) detailVersionEl.textContent = versionText;

  const copyBtn = document.getElementById('btn-info-copy-creator');
  copyBtn?.addEventListener('click', async () => {
    const creator = 'Entertainment-oi';
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(creator);
        showToast(`Usuario "${creator}" copiado al portapapeles.`);
        return;
      }
    } catch (_) {}

    try {
      const tmp = document.createElement('textarea');
      tmp.value = creator;
      tmp.setAttribute('readonly', 'true');
      tmp.style.position = 'fixed';
      tmp.style.opacity = '0';
      document.body.appendChild(tmp);
      tmp.select();
      document.execCommand('copy');
      tmp.remove();
      showToast(`Usuario "${creator}" copiado.`);
    } catch (_) {
      showToast('No se pudo copiar automáticamente: Entertainment-oi', true);
    }
  });

  const replaySplashBtn = document.getElementById('btn-info-replay-splash');
  replaySplashBtn?.addEventListener('click', () => {
    playVersionSplash({ version: VERSION, force: true });
  });

  initNativeUpdateButton();
}

/**
 * Botón "Buscar actualizaciones": solo existe dentro de la app Android nativa
 * (window.Made3DNative). La comprobación y el diálogo "¿Actualizar?" son 100 % nativos;
 * la app responde llamando a window.__made3dUpdateState(estado).
 */
function initNativeUpdateButton() {
  const N = window.Made3DNative;
  const banner = document.getElementById('info-update-banner');
  const btn = document.getElementById('btn-info-check-update');
  const statusEl = document.getElementById('info-update-status');
  const idEl = document.getElementById('info-update-id');
  if (!banner || !btn || !statusEl || !N || typeof N.checkForUpdates !== 'function') return;

  banner.hidden = false;

  const setStatus = (key) => {
    statusEl.removeAttribute('data-i18n');
    statusEl.textContent = tSettings(key);
  };

  try {
    const id = typeof N.getWebVersion === 'function' ? N.getWebVersion() : '';
    if (id && idEl) idEl.textContent = tSettings('info.update.id').replace('{id}', id);
  } catch (_) {}

  const STATE_KEYS = {
    checking: 'info.update.checking',
    uptodate: 'info.update.uptodate',
    available: 'info.update.available',
    publishing: 'info.update.publishing',
    offline: 'info.update.offline',
    busy: 'info.update.busy',
    updating: 'info.update.updating',
    error: 'info.update.error',
    idle: 'info.update.idle',
  };

  let checkTimeoutId = 0;
  const clearCheckTimeout = () => {
    if (checkTimeoutId) {
      clearTimeout(checkTimeoutId);
      checkTimeoutId = 0;
    }
  };

  const applyState = (state) => {
    const key = STATE_KEYS[state] || STATE_KEYS.idle;
    setStatus(key);
    btn.disabled = state === 'checking' || state === 'updating';
    if (state === 'checking') {
      clearCheckTimeout();
      checkTimeoutId = setTimeout(() => {
        checkTimeoutId = 0;
        applyState('error');
      }, 20000);
    } else {
      clearCheckTimeout();
    }
  };

  // settings.html suele cargarse dentro del iframe persistente (#m3d-shell-frame),
  // pero WebView.evaluateJavascript ejecuta __made3dUpdateState en window.top.
  const hostWin = getShellHostWindow(window);
  let topWin = null;
  try {
    topWin = window.top && window.top !== window ? window.top : null;
  } catch (_) {}
  const targets = new Set([window]);
  if (hostWin) targets.add(hostWin);
  if (topWin) targets.add(topWin);

  for (const target of targets) {
    try {
      target.__made3dUpdateState = applyState;
    } catch (_) {}
  }

  window.addEventListener('pagehide', () => {
    clearCheckTimeout();
    for (const target of targets) {
      try {
        if (target.__made3dUpdateState === applyState) {
          delete target.__made3dUpdateState;
        }
      } catch (_) {}
    }
  });

  try {
    const initialState = typeof N.getUpdateState === 'function' ? N.getUpdateState() : '';
    if (initialState && STATE_KEYS[initialState] && initialState !== 'idle') {
      applyState(initialState);
    }
  } catch (_) {}

  btn.addEventListener('click', () => {
    applyState('checking');
    try {
      N.checkForUpdates();
    } catch (_) {
      applyState('offline');
    }
  });
}
