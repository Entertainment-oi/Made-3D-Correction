import { getVisibleViewportSize } from '../../src/core/viewportCoords.js';

let _initialized = false;
let _deferredPrompt = null;
let _isInstalled = false;
let _isIOS = false;
let _iosModalEl = null;
let _styleInjected = false;
let _lastWindowBlurOrHideAt = 0;
let _lastGestureLandscapeTryAt = 0;
// Estado al pasar la app a segundo plano: si estaba en horizontal / pantalla completa,
// al volver se restaura aunque el sistema haya soltado el bloqueo de orientación.
let _resumeRestore = { pending: false, wasFs: false, wasLandscape: false };
let _hasUserInteracted = false;

function injectPWAStyles() {
  if (_styleInjected || typeof document === 'undefined') return;
  _styleInjected = true;
  const style = document.createElement('style');
  style.id = 'made3d-pwa-styles';
  style.textContent = `
    .pwa-ios-backdrop {
      position: fixed;
      inset: 0;
      z-index: 200;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: calc(16px + var(--safe-top, 0px)) calc(16px + var(--safe-right, 0px)) calc(16px + var(--safe-bottom, 0px)) calc(16px + var(--safe-left, 0px));
      background: var(--ui-scrim);
      backdrop-filter: var(--ui-backdrop-sm);
    }
    .pwa-ios-card {
      width: 100%;
      max-width: min(360px, calc(var(--app-vw, 100vw) - 32px - var(--safe-left, 0px) - var(--safe-right, 0px)));
      border-radius: var(--ui-r-panel);
      border: 1px solid var(--ui-border-strong);
      background: var(--ui-panel-bg);
      backdrop-filter: var(--ui-backdrop);
      -webkit-backdrop-filter: var(--ui-backdrop);
      color: var(--text, #eef0f4);
      padding: 18px 20px;
      box-shadow: var(--shadow, 0 16px 40px rgba(0, 0, 0, 0.58));
      font-family: var(--font, sans-serif);
    }
    .pwa-ios-card h3 {
      margin: 0 0 8px;
      font-size: 15px;
      font-weight: 700;
    }
    .pwa-ios-card p {
      margin: 0;
      font-size: 13px;
      line-height: 1.5;
      color: var(--text-dim, #a0a7b5);
    }
    .pwa-ios-close {
      margin-top: 14px;
      width: 100%;
      height: 36px;
      border-radius: var(--ui-r-control);
      border: 1px solid var(--accent, #f59e0b);
      background: var(--accent, #f59e0b);
      color: var(--accent-contrast, #111215);
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }
  `;
  document.head?.appendChild(style);
}

const FULLSCREEN_SESSION_KEY = 'made3d_was_fullscreen';
export const MOBILE_LANDSCAPE_STORAGE_KEY = 'made3d_mobile_landscape_90';
export const DISPLAY_MODE_STORAGE_KEY = 'made3d_display_mode_v1';
export const VALID_DISPLAY_MODES = Object.freeze(['normal', 'fullscreen']);
let _inFlightFullscreenPromise = null;
let _programmaticFullscreenExit = false;
let _userExitedFullscreenThisSession = false;
let _suppressNextFullscreenLock = false;
let _keepPortraitAfterFsToggle = false;

function getDefaultDisplayStorage() {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch (_) {
    return null;
  }
}

export function normalizeDisplayModePreference(raw) {
  return raw === 'fullscreen' ? 'fullscreen' : 'normal';
}

export function readDisplayModePreference(storage = getDefaultDisplayStorage()) {
  if (!storage || typeof storage.getItem !== 'function') {
    return 'normal';
  }
  try {
    const raw = storage.getItem(DISPLAY_MODE_STORAGE_KEY);
    return raw ? normalizeDisplayModePreference(raw) : 'fullscreen';
  } catch (_) {
    return 'normal';
  }
}

export function writeDisplayModePreference(mode, storage = getDefaultDisplayStorage()) {
  const normalized = normalizeDisplayModePreference(mode);
  if (storage && typeof storage.setItem === 'function') {
    try {
      storage.setItem(DISPLAY_MODE_STORAGE_KEY, normalized);
    } catch (_) {
      /* ignore storage errors */
    }
  }
  return normalized;
}

function readSessionFullscreenFlag() {
  try {
    return typeof sessionStorage !== 'undefined' && sessionStorage.getItem(FULLSCREEN_SESSION_KEY) === '1';
  } catch (_) {
    return false;
  }
}

function writeSessionFullscreenFlag(enabled = false) {
  try {
    if (typeof sessionStorage === 'undefined') return;
    if (enabled) sessionStorage.setItem(FULLSCREEN_SESSION_KEY, '1');
    else sessionStorage.removeItem(FULLSCREEN_SESSION_KEY);
  } catch (_) {}
}

export function isMobileLandscapeStored(storage = getDefaultDisplayStorage()) {
  try {
    return Boolean(storage && typeof storage.getItem === 'function' && storage.getItem(MOBILE_LANDSCAPE_STORAGE_KEY) === '1');
  } catch (_) {
    return false;
  }
}

function detectStandalone() {
  if (typeof window === 'undefined') return false;
  return (
    Boolean(window.matchMedia?.('(display-mode: standalone)').matches) ||
    Boolean(window.matchMedia?.('(display-mode: fullscreen)').matches) ||
    window.navigator?.standalone === true
  );
}

function isDisplayFullscreenMode(win = typeof window !== 'undefined' ? window : null) {
  if (!win) return false;
  try {
    return Boolean(win.matchMedia?.('(display-mode: fullscreen)')?.matches);
  } catch (_) {
    return false;
  }
}

export function isNativeDisplayFullscreen(win = typeof window !== 'undefined' ? window : null) {
  if (!win) return false;
  const isDisplayFs = isDisplayFullscreenMode(win);
  if (!isDisplayFs) return false;
  try {
    const iw = Number(win.innerWidth || 0);
    const ih = Number(win.innerHeight || 0);
    const vvH = Number(win.visualViewport?.height || 0);
    const vpH = vvH >= 100 && ih >= 100 ? Math.min(vvH, ih) : Math.max(vvH, ih);
    const dpr = Number(win.devicePixelRatio || 1);
    let sw = Number(win.screen?.width || 0);
    let sh = Number(win.screen?.height || 0);
    let saw = Number(win.screen?.availWidth || 0);
    let sah = Number(win.screen?.availHeight || 0);
    if (
      Number.isFinite(dpr) &&
      dpr > 1 &&
      sw > 0 &&
      sh > 0 &&
      iw > 0 &&
      ih > 0 &&
      Math.min(sw, sh) > Math.min(iw, ih) * 1.4
    ) {
      sw /= dpr;
      sh /= dpr;
      saw /= dpr;
      sah /= dpr;
    }
    const isPortrait = iw <= ih;
    const scrH = sw > 0 && sh > 0 ? (isPortrait ? Math.max(sw, sh) : Math.min(sw, sh)) : 0;
    const avH = saw > 0 && sah > 0 ? (isPortrait ? Math.max(saw, sah) : Math.min(saw, sah)) : 0;
    if (scrH >= 200 && vpH >= 100) {
      // En horizontal la pantalla completa real ocupa toda la altura: si falta una franja (barra de
      // estado fija que empuja la página hacia abajo) ya NO está en pantalla completa. Antes se toleraban
      // 64 px y la app creía seguir en pantalla completa, así que nunca volvía a ocultar la barra.
      const tolerance = isPortrait ? 64 : 14;
      return vpH >= scrH - tolerance || (avH >= 200 && avH < scrH - 24 && vpH > avH + 16);
    }
  } catch (_) {}
  return true;
}

function detectIOS() {
  if (typeof navigator === 'undefined') return false;
  const ua = String(navigator.userAgent || '').toLowerCase();
  const isTouchMac = ua.includes('macintosh') && Number(navigator.maxTouchPoints || 0) > 1;
  return /iphone|ipad|ipod/.test(ua) || isTouchMac;
}

function detectAndroidMobile() {
  if (typeof navigator === 'undefined') return false;
  const ua = String(navigator.userAgent || '').toLowerCase();
  if (!ua.includes('android')) return false;
  if (typeof navigator.userAgentData?.mobile === 'boolean') {
    return navigator.userAgentData.mobile;
  }
  return ua.includes('mobile') || (typeof window !== 'undefined' && Number(window.screen?.width || 0) < 900);
}

export function getShellHostWindow(win = typeof window !== 'undefined' ? window : null) {
  if (!win) return null;
  try {
    if (win.__MADE3D_SHELL_HOST__) return win;
    if (win.parent && win.parent !== win && win.parent.__MADE3D_SHELL_HOST__) {
      return win.parent;
    }
  } catch (_) {}
  return null;
}

export function getShellHostDocument(win = typeof window !== 'undefined' ? window : null) {
  const hostWin = getShellHostWindow(win);
  try {
    return hostWin?.document || null;
  } catch (_) {
    return null;
  }
}

export function isShellChildWindow(win = typeof window !== 'undefined' ? window : null) {
  if (!win) return false;
  const hostWin = getShellHostWindow(win);
  return Boolean(hostWin && hostWin !== win);
}

export function isFullscreenSupported(
  win = typeof window !== 'undefined' ? window : null,
  doc = typeof document !== 'undefined' ? document : null
) {
  const targetDoc = getShellHostDocument(win) || doc;
  const targetEl = targetDoc?.documentElement;
  if (!targetEl || typeof targetEl.requestFullscreen !== 'function') return false;
  if (targetDoc && targetDoc.fullscreenEnabled === false) return false;
  return true;
}

// Evita llamadas simultáneas a orientation.lock: la segunda cancela a la primera (AbortError)
// y en Android/HyperOS eso deja la app un instante en vertical.
let _lockInFlight = null;
let _lockInFlightForced = false;
let _lockInFlightOrigin = '';
let _pendingForceRelock = false;
let _lockedOnce = false;
let _lockEpoch = 0;

function resetNativeLockState() {
  _lockEpoch += 1;
  _lockInFlight = null;
  _lockInFlightForced = false;
  _lockInFlightOrigin = '';
  _pendingForceRelock = false;
  _lockedOnce = false;
}

// ───── Puente nativo (APK propio con WebView): window.Made3DNative ─────
function getNativeOrientationBridge() {
  try {
    const bridge = typeof window !== 'undefined' ? window.Made3DNative : null;
    return bridge && typeof bridge.setOrientation === 'function' ? bridge : null;
  } catch (_) {
    return null;
  }
}

export function isNativeApp() {
  return Boolean(getNativeOrientationBridge());
}

function nativeSetOrientation(mode) {
  const bridge = getNativeOrientationBridge();
  if (!bridge) return false;
  try {
    bridge.setOrientation(mode);
    return true;
  } catch (_) {
    return false;
  }
}

export async function tryLockNativeLandscape({ force = false, origin = '?' } = {}) {
  if (typeof window === 'undefined') return false;
  if (detectIOS()) return false;
  if (!force && !isMobileLandscapeStored()) return false;
  // APK nativo: en un WebView screen.orientation.lock() no existe; la orientación la fija la Activity.
  if (nativeSetOrientation('landscape')) return true;
  const hostWin = getShellHostWindow(window);
  const candidates = hostWin && hostWin !== window ? [hostWin, window] : [window];
  const isLandscapeNow = () => {
    for (const w of candidates) {
      const type = w?.screen?.orientation?.type;
      if (typeof type === 'string' && type.startsWith('landscape')) {
        return true;
      }
    }
    return false;
  };
  // Si index.html/studio.html ya lanzó un bloqueo temprano, esperarlo: dos lock() seguidos se cancelan entre sí.
  try {
    if (window.__made3dEarlyLock && typeof window.__made3dEarlyLock.then === 'function') {
      await window.__made3dEarlyLock;
    }
  } catch (_) {}
  const supersedePreGestureInit = origin === 'gesture' && _lockInFlightOrigin === 'initPWA';
  // Serializar llamadas del mismo ciclo: nunca lanzar otro orientation.lock mientras haya uno en curso,
  // porque Chrome aborta la promesa activa con AbortError y suelta la orientación a vertical.
  if (_lockInFlight && !supersedePreGestureInit) {
    if (force && !_lockInFlightForced) {
      _pendingForceRelock = true;
    }
    const inFlightOk = await _lockInFlight;
    if (!force || !_pendingForceRelock) {
      return inFlightOk;
    }
    if (_lockInFlight) {
      return _lockInFlight;
    }
  }
  // Sin forzar, si ya estamos en horizontal y ya bloqueamos antes, no volver a bloquear.
  if (!force && _lockedOnce && isLandscapeNow()) {
    return true;
  }
  _pendingForceRelock = false;
  _lockInFlightForced = Boolean(force);
  _lockInFlightOrigin = String(origin || '?');
  const epoch = _lockEpoch;
  const run = (async () => {
    for (const targetWin of candidates) {
      const targetScreen = targetWin?.screen || (typeof screen !== 'undefined' ? screen : null);
      try {
        if (targetScreen?.orientation && typeof targetScreen.orientation.lock === 'function') {
          await targetScreen.orientation.lock('landscape');
          if (_lockEpoch === epoch) {
            _lockedOnce = true;
          }
          return true;
        }
      } catch (err) {
        /* Not supported or requires fullscreen/standalone gesture */
      }
    }
    return false;
  })();
  _lockInFlight = run;
  try {
    return await run;
  } finally {
    if (_lockInFlight === run) {
      _lockInFlight = null;
      _lockInFlightForced = false;
      _lockInFlightOrigin = '';
    }
  }
}

export function tryUnlockNativeOrientation() {
  if (typeof window === 'undefined') return false;
  resetNativeLockState();
  // APK nativo: 'auto' equivale al lock('any') de la web (modo vertical: se permite cualquier orientación).
  if (nativeSetOrientation('auto')) return true;
  const targetWin = getShellHostWindow(window) || window;
  const targetScreen = targetWin?.screen || (typeof screen !== 'undefined' ? screen : null);
  try {
    const o = targetScreen?.orientation;
    // El manifest base es "landscape": unlock() volvería a horizontal y el modo vertical no funcionaría.
    // lock('any') permite todas las orientaciones mientras se elige vertical.
    if (o && typeof o.lock === 'function') {
      try { if (typeof o.unlock === 'function') o.unlock(); } catch (_) {}
      Promise.resolve(o.lock('any')).catch(() => {});
      return true;
    }
    if (o && typeof o.unlock === 'function') {
      o.unlock();
      return true;
    }
  } catch (_) {
    /* ignore unlock errors */
  }
  return false;
}

export async function requestImmersiveFullscreen({ force = false, lockOrientation = true, explicitUserClick = false } = {}) {
  if (typeof document === 'undefined') return false;
  if (lockOrientation) {
    _keepPortraitAfterFsToggle = false;
  }
  const targetWin =
    getShellHostWindow(typeof window !== 'undefined' ? window : null) ||
    (typeof window !== 'undefined' ? window : null);
  const targetDoc = getShellHostDocument(typeof window !== 'undefined' ? window : null) || document;
  const pref = readDisplayModePreference();
  if (targetDoc?.fullscreenElement || isNativeDisplayFullscreen(targetWin)) {
    writeSessionFullscreenFlag(pref === 'fullscreen');
    if (lockOrientation && !detectIOS() && isMobileLandscapeStored()) {
      const vp = getVisibleViewportSize(targetWin, targetDoc);
      const oriType = targetWin?.screen?.orientation?.type || '';
      if (!vp.width || !vp.height || vp.isPortrait || (typeof oriType === 'string' && oriType.startsWith('portrait'))) {
        await tryLockNativeLandscape({ force: true, origin: 'immersive-already-fs' });
      }
    }
    return true;
  }
  // En una TWA / WebAPK nativa con display-mode: fullscreen (p. ej. fullscreen-sticky),
  // nunca invocar DOM requestFullscreen() pasivamente: eso reemplaza sticky-immersive por
  // FullscreenHtmlApiHandler de Chrome, muestra el aviso superior y provoca giros a vertical.
  if (!explicitUserClick && pref === 'fullscreen' && isDisplayFullscreenMode(targetWin)) {
    writeSessionFullscreenFlag(true);
    if (lockOrientation && !detectIOS() && isMobileLandscapeStored()) {
      const vp = getVisibleViewportSize(targetWin, targetDoc);
      const oriType = targetWin?.screen?.orientation?.type || '';
      if (!vp.width || !vp.height || vp.isPortrait || (typeof oriType === 'string' && oriType.startsWith('portrait'))) {
        await tryLockNativeLandscape({ force: true, origin: 'display-fs-guard' });
      }
    }
    return true;
  }
  if (!force && pref !== 'fullscreen') {
    writeSessionFullscreenFlag(false);
    return false;
  }
  if (!force && isFileImportOrPickerActive()) {
    return false;
  }
  const targetEl = targetDoc?.documentElement;
  if (!targetEl || typeof targetEl.requestFullscreen !== 'function' || targetDoc?.fullscreenEnabled === false) {
    return false;
  }
  if (_inFlightFullscreenPromise) {
    return _inFlightFullscreenPromise;
  }
  _inFlightFullscreenPromise = (async () => {
    if (lockOrientation && !detectIOS() && isMobileLandscapeStored()) {
      _lockedOnce = false;
    }
    try {
      await targetEl.requestFullscreen({ navigationUI: 'hide' });
    } catch (e1) {
      try {
        await targetEl.requestFullscreen();
      } catch (e2) {
        return false;
      }
    }
    const active = Boolean(targetDoc?.fullscreenElement || isNativeDisplayFullscreen(targetWin));
    if (active) {
      _userExitedFullscreenThisSession = false;
      writeSessionFullscreenFlag(true);
      if (lockOrientation) {
        await tryLockNativeLandscape({ origin: 'immersive-entered' });
      }
    }
    return active;
  })().finally(() => {
    _inFlightFullscreenPromise = null;
  });
  return _inFlightFullscreenPromise;
}

export async function exitImmersiveFullscreen() {
  if (typeof document === 'undefined') return false;
  resetNativeLockState();
  const targetWin =
    getShellHostWindow(typeof window !== 'undefined' ? window : null) ||
    (typeof window !== 'undefined' ? window : null);
  const targetDoc = getShellHostDocument(typeof window !== 'undefined' ? window : null) || document;
  writeSessionFullscreenFlag(false);
  _resumeRestore = { pending: false, wasFs: false, wasLandscape: false };
  _programmaticFullscreenExit = true;
  try {
    if (targetDoc?.fullscreenElement && typeof targetDoc.exitFullscreen === 'function') {
      await targetDoc.exitFullscreen();
    } else if (document?.fullscreenElement && typeof document.exitFullscreen === 'function') {
      await document.exitFullscreen();
    }
  } catch (_) {
    /* ignore exit errors */
  } finally {
    _programmaticFullscreenExit = false;
  }
  return Boolean(targetDoc?.fullscreenElement || isNativeDisplayFullscreen(targetWin));
}

export async function applyDisplayModePreference(
  mode,
  { fromUserClick = true, storage = getDefaultDisplayStorage() } = {}
) {
  const normalized = writeDisplayModePreference(mode, storage);
  const supported = isFullscreenSupported();
  if (normalized === 'fullscreen') {
    _userExitedFullscreenThisSession = false;
    let active = false;
    if (fromUserClick) {
      const fsWin =
        getShellHostWindow(typeof window !== 'undefined' ? window : null) ||
        (typeof window !== 'undefined' ? window : null);
      const fsDoc =
        getShellHostDocument(typeof window !== 'undefined' ? window : null) ||
        (typeof document !== 'undefined' ? document : null);
      const curVp = fsWin ? getVisibleViewportSize(fsWin, fsDoc) : { width: 0, height: 0, isPortrait: false };
      _keepPortraitAfterFsToggle = Boolean(
        curVp.width > 0 && curVp.height > 0
          ? curVp.isPortrait
          : fsWin && Number(fsWin.innerWidth || 0) <= Number(fsWin.innerHeight || 0)
      );
      _suppressNextFullscreenLock = true;
      try {
        active = await requestImmersiveFullscreen({
          force: true,
          lockOrientation: false,
          explicitUserClick: Boolean(fromUserClick),
        });
      } finally {
        setTimeout(() => {
          _suppressNextFullscreenLock = false;
        }, 400);
      }
    } else {
      const targetWin =
        getShellHostWindow(typeof window !== 'undefined' ? window : null) ||
        (typeof window !== 'undefined' ? window : null);
      const targetDoc = getShellHostDocument(typeof window !== 'undefined' ? window : null) || document;
      active = Boolean(targetDoc?.fullscreenElement || isNativeDisplayFullscreen(targetWin));
    }
    if (typeof window !== 'undefined') {
      try {
        window.dispatchEvent(
          new CustomEvent('made3d:recover-viewport-layout', {
            detail: { restoreFullscreen: false, reason: 'display-mode-fullscreen' },
          })
        );
      } catch (_) {}
    }
    return { mode: normalized, active, supported };
  }
  const activeWin =
    getShellHostWindow(typeof window !== 'undefined' ? window : null) ||
    (typeof window !== 'undefined' ? window : null);
  const activeDoc =
    getShellHostDocument(typeof window !== 'undefined' ? window : null) ||
    (typeof document !== 'undefined' ? document : null);
  const beforeVp = activeWin ? getVisibleViewportSize(activeWin, activeDoc) : { width: 0, height: 0, isPortrait: false };
  const wasLandscape = Boolean(
    beforeVp.width > 0 && beforeVp.height > 0
      ? !beforeVp.isPortrait
      : activeWin && Number(activeWin.innerWidth || 0) > Number(activeWin.innerHeight || 0)
  );
  const wantsLandscape = !_isIOS && (wasLandscape || isMobileLandscapeStored(storage));
  _userExitedFullscreenThisSession = false;
  await exitImmersiveFullscreen();
  let landscapeLocked = false;
  if (fromUserClick && wantsLandscape) {
    landscapeLocked = await tryLockNativeLandscape({ force: true, origin: 'enter-landscape-click' });
  }
  const orientationUnlocked = Boolean(fromUserClick && wasLandscape && !_isIOS && !landscapeLocked);
  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(
        new CustomEvent('made3d:recover-viewport-layout', {
          detail: { restoreFullscreen: false, reason: 'display-mode-normal' },
        })
      );
      if (fromUserClick && wasLandscape && !_isIOS) {
        window.dispatchEvent(
          new CustomEvent('made3d:orientation-unlocked-by-exit', {
            detail: { wasLandscape: true, lockSucceeded: landscapeLocked },
          })
        );
      }
    } catch (_) {}
  }
  return { mode: normalized, active: false, supported, orientationUnlocked };
}

let _immersiveFullscreenBound = false;
function bindAndroidImmersiveFullscreen() {
  if (_immersiveFullscreenBound || typeof window === 'undefined' || typeof document === 'undefined') return;
  _immersiveFullscreenBound = true;

  if (readDisplayModePreference() !== 'fullscreen') {
    writeSessionFullscreenFlag(false);
  }

  const hostDoc = getShellHostDocument(window);
  const docs = hostDoc && hostDoc !== document ? [document, hostDoc] : [document];

  const onWindowInterrupted = () => {
    _lastWindowBlurOrHideAt = Date.now();
  };

  // Solo al ocultarse de verdad (segundo plano): recordar si estaba en horizontal / pantalla completa.
  const rememberStateBeforeBackground = () => {
    resetNativeLockState();
    try {
      const activeDoc = getShellHostDocument(window) || document;
      const activeWin = getShellHostWindow(window) || window;
      const fs = Boolean(activeDoc?.fullscreenElement || isNativeDisplayFullscreen(activeWin));
      const vp = getVisibleViewportSize(activeWin, activeDoc);
      const landscape = Boolean(
        vp.width > 0 && vp.height > 0 ? !vp.isPortrait : isMobileLandscapeStored()
      );
      if (fs || landscape || isMobileLandscapeStored()) {
        _resumeRestore = {
          pending: true,
          wasFs: _resumeRestore.wasFs || fs,
          wasLandscape: _resumeRestore.wasLandscape || landscape || isMobileLandscapeStored(),
        };
      }
    } catch (_) {}
  };

  const dispatchViewportRecover = (detail) => {
    try {
      window.dispatchEvent(
        new CustomEvent('made3d:recover-viewport-layout', {
          detail,
        })
      );
    } catch (_) {}
  };

  const onFullscreenChange = () => {
    const activeDoc = getShellHostDocument(window) || document;
    const activeWin = getShellHostWindow(window) || window;
    const isFs = Boolean(activeDoc?.fullscreenElement || isNativeDisplayFullscreen(activeWin));
    if (isFs) {
      _userExitedFullscreenThisSession = false;
      _resumeRestore.wasFs = false;
      if (readDisplayModePreference() === 'fullscreen') {
        writeSessionFullscreenFlag(true);
      }
      if (!_isIOS && !_suppressNextFullscreenLock && !_keepPortraitAfterFsToggle && isMobileLandscapeStored()) {
        void tryLockNativeLandscape({ force: true, origin: 'fullscreenchange' });
      }
      dispatchViewportRecover({ restoreFullscreen: false, reason: 'fullscreen-enter' });
    } else if (!_programmaticFullscreenExit && !isFileImportOrPickerActive()) {
      resetNativeLockState();
      if (isBrowserDownloadActive()) {
        if (readDisplayModePreference() === 'fullscreen') {
          _userExitedFullscreenThisSession = false;
          setTimeout(() => {
            void recoverFullscreenAfterDownload({ force: true });
          }, 320);
        }
        dispatchViewportRecover({ restoreFullscreen: true, reason: 'download-fullscreenchange' });
        return;
      }
      // Barra de notificaciones / gesto del sistema con la app visible: se acepta la pérdida de pantalla completa
      // sin volver a pedirla (hacerlo provocaba el vaivén de la ventana). El layout lo absorbe safeArea.js.
      if (
        document.visibilityState === 'visible' &&
        !_resumeRestore.pending &&
        Date.now() - _lastWindowBlurOrHideAt < 2500
      ) {
        dispatchViewportRecover({ restoreFullscreen: false, reason: 'system-shade-fullscreen-drop' });
        return;
      }
      const droppedBySystemOverlay =
        _resumeRestore.pending ||
        document.visibilityState !== 'visible' ||
        Date.now() - _lastWindowBlurOrHideAt < 2500;
      if (droppedBySystemOverlay && readDisplayModePreference() === 'fullscreen') {
        _userExitedFullscreenThisSession = false;
        dispatchViewportRecover({ restoreFullscreen: true, reason: 'system-ui-fullscreen-drop' });
        return;
      }
      writeSessionFullscreenFlag(false);
      if (readDisplayModePreference() === 'fullscreen') {
        _userExitedFullscreenThisSession = true;
      }
      dispatchViewportRecover({ restoreFullscreen: false, reason: 'fullscreen-exit' });
    }
  };

  const onWindowResumeFromSystemUI = (evt) => {
    const interruptedRecently =
      _lastWindowBlurOrHideAt > 0 && Date.now() - _lastWindowBlurOrHideAt < 15000;
    if (
      interruptedRecently &&
      readDisplayModePreference() === 'fullscreen' &&
      !isFileImportOrPickerActive()
    ) {
      _userExitedFullscreenThisSession = false;
    }
    if (_resumeRestore.pending && !isFileImportOrPickerActive()) {
      // Volvimos del segundo plano: la caída de pantalla completa/orientación fue del sistema, no del usuario.
      _userExitedFullscreenThisSession = false;
      if (!_isIOS && (_resumeRestore.wasLandscape || isMobileLandscapeStored())) {
        for (const delay of [0, 250, 800, 1800]) {
          const timer = setTimeout(() => {
            if (typeof document === 'undefined' || typeof window === 'undefined') return;
            if (document.visibilityState !== 'visible') return;
            const activeDoc = getShellHostDocument(window) || document;
            const activeWin = getShellHostWindow(window) || window;
            const oriType = activeWin?.screen?.orientation?.type || window?.screen?.orientation?.type || '';
            if (typeof oriType === 'string' && oriType.startsWith('landscape') && (_lockedOnce || _lockInFlight)) return;
            const vp = getVisibleViewportSize(activeWin, activeDoc);
            if (!vp.width || !vp.height || vp.isPortrait || (typeof oriType === 'string' && oriType.startsWith('portrait'))) {
              void tryLockNativeLandscape({ force: true, origin: 'resume-retry' });
            }
          }, delay);
          timer?.unref?.();
        }
      }
    }
    if (!_isIOS && isMobileLandscapeStored()) {
      void tryLockNativeLandscape({ origin: 'resume' });
    }
    // Al bajar la barra de notificaciones la ventana pierde el foco un instante (blur/focus): ahí NO se vuelve
    // a pedir pantalla completa (eso hacía que la ventana luchara por "verse completa" y la web subiera/bajara).
    // Solo se restaura al volver de verdad del segundo plano (visibilitychange).
    const returnedFromBackground = evt && evt.type === 'visibilitychange';
    if (
      returnedFromBackground &&
      readDisplayModePreference() === 'fullscreen' &&
      !_userExitedFullscreenThisSession &&
      !isFileImportOrPickerActive()
    ) {
      const activeDoc = getShellHostDocument(window) || document;
      const activeWin = getShellHostWindow(window) || window;
      if (!activeDoc?.fullscreenElement && !isNativeDisplayFullscreen(activeWin)) {
        void requestImmersiveFullscreen();
      }
    }
    if (interruptedRecently) {
      dispatchViewportRecover({ restoreFullscreen: false, reason: 'window-resume' });
    }
  };

  for (const d of docs) {
    d?.addEventListener?.('fullscreenchange', onFullscreenChange);
  }
  window.addEventListener('blur', onWindowInterrupted);
  window.addEventListener('pagehide', rememberStateBeforeBackground);
  window.addEventListener('focus', onWindowResumeFromSystemUI);
  window.addEventListener('pageshow', onWindowResumeFromSystemUI);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      rememberStateBeforeBackground();
      onWindowInterrupted();
    } else if (document.visibilityState === 'visible') {
      onWindowResumeFromSystemUI({ type: 'visibilitychange' });
    }
  });

  // Si debía estar en horizontal y la pantalla pasa a vertical, intentar bloquear horizontal solo,
  // sin esperar un toque (funciona mientras siga en pantalla completa o como app instalada).
  let _lastAutoRelockAt = 0;
  const autoRelockLandscape = () => {
    if (_isIOS || document.visibilityState !== 'visible') return;
    if (_keepPortraitAfterFsToggle || isFileImportOrPickerActive()) return;
    if (!isMobileLandscapeStored() && !_resumeRestore.wasLandscape) return;
    const activeDoc = getShellHostDocument(window) || document;
    const activeWin = getShellHostWindow(window) || window;
    const oriType = activeWin?.screen?.orientation?.type || window?.screen?.orientation?.type || '';
    const oriPortrait = typeof oriType === 'string' && oriType.startsWith('portrait');
    const oriLandscape = typeof oriType === 'string' && oriType.startsWith('landscape');
    if (oriPortrait) {
      _lockedOnce = false;
    }
    if (oriLandscape && (_lockedOnce || _lockInFlight)) return;
    const vp = getVisibleViewportSize(activeWin, activeDoc);
    if (!oriPortrait && vp.width > 0 && vp.height > 0 && !vp.isPortrait) return;
    const now = Date.now();
    if (now - _lastAutoRelockAt < 350) return;
    _lastAutoRelockAt = now;
    void tryLockNativeLandscape({ force: true, origin: 'autoRelock' });
  };
  try {
    window.screen?.orientation?.addEventListener?.('change', autoRelockLandscape);
  } catch (_) {}
  window.addEventListener('resize', autoRelockLandscape);
  window.addEventListener('orientationchange', autoRelockLandscape);

  const markUserInteracted = () => {
    _hasUserInteracted = true;
  };

  const maybeRestoreFullscreenOnGesture = (e) => {
    _hasUserInteracted = true;
    if (isFileImportOrPickerActive()) return;
    const isTogglingDisplayMode = Boolean(
      e?.target?.closest?.('#btn-pref-display-normal, #btn-pref-display-fullscreen, #btn-studio-display-mode')
    );
    const activeDoc = getShellHostDocument(window) || document;
    const activeWin = getShellHostWindow(window) || window;
    const wantsLandscape = !_isIOS && isMobileLandscapeStored();
    const inDisplayFsContainer =
      readDisplayModePreference() === 'fullscreen' && isDisplayFullscreenMode(activeWin);
    const alreadyFs = Boolean(
      activeDoc?.fullscreenElement || isNativeDisplayFullscreen(activeWin) || inDisplayFsContainer
    );
    const restoring = _resumeRestore.pending && !isTogglingDisplayMode;
    if (restoring) _userExitedFullscreenThisSession = false;
    const restoreFs = restoring && _resumeRestore.wasFs && !alreadyFs && isFullscreenSupported(window, document);
    const wantsFs =
      restoreFs ||
      (readDisplayModePreference() === 'fullscreen' &&
        !_userExitedFullscreenThisSession &&
        !isTogglingDisplayMode &&
        !alreadyFs &&
        isFullscreenSupported(window, document));

    const tryLockIfPortrait = () => {
      if (!wantsLandscape || _keepPortraitAfterFsToggle || isTogglingDisplayMode) return;
      const vp = getVisibleViewportSize(activeWin, activeDoc);
      const now = Date.now();
      if ((!vp.width || !vp.height || vp.isPortrait) && now - _lastGestureLandscapeTryAt > 80) {
        _lastGestureLandscapeTryAt = now;
        void tryLockNativeLandscape({ origin: 'gesture' });
      }
    };

    if (wantsFs) {
      const vp = getVisibleViewportSize(activeWin, activeDoc);
      if (wantsLandscape && (!vp.width || !vp.height || vp.isPortrait)) {
        _lastGestureLandscapeTryAt = Date.now();
      }
      void requestImmersiveFullscreen({ force: restoreFs }).then((entered) => {
        if (entered) {
          const vp2 = getVisibleViewportSize(activeWin, activeDoc);
          if (wantsLandscape || _resumeRestore.wasLandscape) {
            if (!vp2.width || !vp2.height || vp2.isPortrait) void tryLockNativeLandscape({ force: true, origin: 'gesture-fs-entered' });
          }
          _resumeRestore = { pending: false, wasFs: false, wasLandscape: false };
        } else {
          tryLockIfPortrait();
        }
      });
      return;
    }

    if (restoring && _resumeRestore.wasLandscape && !_isIOS) {
      void tryLockNativeLandscape({ force: true, origin: 'gesture-restore' }).then((ok) => {
        if (ok) _resumeRestore = { pending: false, wasFs: false, wasLandscape: false };
      });
    }
    tryLockIfPortrait();
  };

  for (const d of docs) {
    d?.addEventListener?.('pointerdown', markUserInteracted, { capture: true, passive: true });
    d?.addEventListener?.('keydown', markUserInteracted, { capture: true, passive: true });
    d?.addEventListener?.('pointerup', maybeRestoreFullscreenOnGesture, {
      capture: true,
      passive: true,
    });
    d?.addEventListener?.('click', maybeRestoreFullscreenOnGesture, {
      capture: true,
      passive: true,
    });
  }
}

function syncInstallButtons() {
  if (typeof document === 'undefined') return;
  const buttons = document.querySelectorAll('#btn-pwa-install, [data-pwa-install]');
  const visible = !_isInstalled && (Boolean(_deferredPrompt) || _isIOS);
  for (const btn of buttons) {
    btn.hidden = !visible;
    const labelEl = btn.querySelector('[data-pwa-install-label]');
    if (labelEl) {
      labelEl.textContent = _isIOS && !_deferredPrompt ? 'Instalar en iOS' : 'Instalar app';
    }
  }
}

function showIOSInstallModal() {
  if (typeof document === 'undefined') return;
  injectPWAStyles();
  if (!_iosModalEl) {
    const backdrop = document.createElement('div');
    backdrop.id = 'pwa-ios-modal';
    backdrop.className = 'pwa-ios-backdrop';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-labelledby', 'pwa-ios-title');
    backdrop.innerHTML = `
      <div class="pwa-ios-card">
        <h3 id="pwa-ios-title">Instalar Made3D Studio Beta en iPhone / iPad</h3>
        <p>
          1. Toca el botón <strong>Compartir</strong> en la barra de Safari.<br />
          2. Desliza y pulsa <strong>Añadir a pantalla de inicio</strong>.
        </p>
        <button type="button" class="pwa-ios-close" id="btn-pwa-ios-close">Entendido</button>
      </div>
    `;
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop || e.target?.id === 'btn-pwa-ios-close') {
        backdrop.hidden = true;
      }
    });
    document.body.appendChild(backdrop);
    _iosModalEl = backdrop;
  }
  _iosModalEl.hidden = false;
}

export async function triggerPWAInstall({ onInstalled } = {}) {
  if (_isInstalled) return false;
  if (_deferredPrompt) {
    await _deferredPrompt.prompt();
    const choice = await _deferredPrompt.userChoice;
    if (choice?.outcome === 'accepted') {
      _isInstalled = true;
      _deferredPrompt = null;
      syncInstallButtons();
      onInstalled?.();
      return true;
    }
    return false;
  }
  if (_isIOS) {
    showIOSInstallModal();
    return false;
  }
  return false;
}

const DEFAULT_PICKER_GUARD_MS = 120000;
const RETURN_GRACE_MS = 8000;
const POST_IMPORT_GRACE_MS = 5000;

function getSharedImportGuard() {
  if (typeof window === 'undefined') {
    return { busyCount: 0, pickerOpenUntil: 0, graceUntil: 0, downloadUntil: 0 };
  }
  if (!window.__made3dFileImportGuard) {
    window.__made3dFileImportGuard = {
      busyCount: 0,
      pickerOpenUntil: 0,
      graceUntil: 0,
      downloadUntil: 0,
    };
  }
  return window.__made3dFileImportGuard;
}

export function markFilePickerOpen(durationMs = DEFAULT_PICKER_GUARD_MS) {
  const guard = getSharedImportGuard();
  const ms = Math.max(5000, Number(durationMs) || DEFAULT_PICKER_GUARD_MS);
  guard.pickerOpenUntil = Math.max(guard.pickerOpenUntil, Date.now() + ms);
}

export function markBrowserDownloadActive(durationMs = 4500) {
  const guard = getSharedImportGuard();
  const ms = Math.max(1500, Number(durationMs) || 4500);
  guard.downloadUntil = Math.max(guard.downloadUntil || 0, Date.now() + ms);
}

export function isBrowserDownloadActive() {
  const guard = getSharedImportGuard();
  return Date.now() < (guard.downloadUntil || 0);
}

export async function recoverFullscreenAfterDownload({ force = false } = {}) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  if (readDisplayModePreference() !== 'fullscreen') return false;
  if (isFileImportOrPickerActive()) return false;
  if (force || isBrowserDownloadActive()) {
    _userExitedFullscreenThisSession = false;
  }
  if (_userExitedFullscreenThisSession) return false;
  const activeDoc = getShellHostDocument(window) || document;
  const activeWin = getShellHostWindow(window) || window;
  if (activeDoc?.fullscreenElement || isNativeDisplayFullscreen(activeWin)) return true;
  return requestImmersiveFullscreen();
}

export function setFileImportBusy(busy) {
  const guard = getSharedImportGuard();
  if (busy) {
    guard.busyCount = (guard.busyCount || 0) + 1;
    guard.pickerOpenUntil = 0;
  } else {
    guard.busyCount = Math.max(0, (guard.busyCount || 0) - 1);
    guard.pickerOpenUntil = 0;
    guard.graceUntil = Math.max(guard.graceUntil, Date.now() + POST_IMPORT_GRACE_MS);
  }
}

export function isFileImportOrPickerActive() {
  const guard = getSharedImportGuard();
  const now = Date.now();
  return (
    (guard.busyCount || 0) > 0 ||
    now < (guard.pickerOpenUntil || 0) ||
    now < (guard.graceUntil || 0)
  );
}

function isStudioRuntimePage() {
  if (typeof window === 'undefined') return false;
  try {
    return String(window.location?.pathname || '').toLowerCase().endsWith('/studio.html');
  } catch (_) {
    return false;
  }
}

function resolveServiceWorkerTarget() {
  if (typeof window === 'undefined') {
    return { scriptUrl: './sw.js', scope: './' };
  }
  try {
    const loc = new URL(window.location.href);
    const lastSeg = loc.pathname.split('/').pop() || '';
    const baseDirUrl =
      loc.pathname.endsWith('/') || lastSeg.includes('.')
        ? new URL('./', loc.href)
        : new URL(`${loc.pathname}/`, loc.origin);
    return {
      scriptUrl: new URL('sw.js', baseDirUrl.href).href,
      scope: baseDirUrl.href,
    };
  } catch (_) {
    return { scriptUrl: './sw.js', scope: './' };
  }
}

export function initPWA({ onInstalled } = {}) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (_initialized) {
    syncInstallButtons();
    return;
  }
  _initialized = true;

  _isInstalled = detectStandalone();
  _isIOS = detectIOS();

  const onPickerReturnSignal = () => {
    const guard = getSharedImportGuard();
    if ((guard.pickerOpenUntil || 0) > Date.now()) {
      guard.pickerOpenUntil = 0;
      guard.graceUntil = Math.max(guard.graceUntil || 0, Date.now() + RETURN_GRACE_MS);
    }
  };
  window.addEventListener('focus', onPickerReturnSignal);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      onPickerReturnSignal();
    }
  });

  const canActivateWaitingWorker = () => {
    return Boolean(
      !_hasUserInteracted &&
        !isFileImportOrPickerActive() &&
        !isStudioRuntimePage() &&
        !isShellChildWindow(window) &&
        !window.__made3dNavigating
    );
  };

  const shouldSuppressBackgroundSwReload = () => {
    const activeDoc = getShellHostDocument(window) || document;
    return Boolean(
      isFileImportOrPickerActive() ||
        isStudioRuntimePage() ||
        window.__MADE3D_SHELL_HOST__ ||
        isShellChildWindow(window) ||
        window.__made3dNavigating ||
        _hasUserInteracted ||
        _lastGestureLandscapeTryAt > 0 ||
        Boolean(activeDoc?.fullscreenElement)
    );
  };

  const isPreloadOrShellChild = (() => {
    try {
      const search = String(window.location?.search || '');
      if (search.includes('made3d_preload=1')) return true;
    } catch (_) {}
    return isShellChildWindow(window);
  })();

  // En el APK nativo las actualizaciones y el modo sin conexión los gestiona la app (sin service worker).
  if ('serviceWorker' in navigator && !isPreloadOrShellChild && !isNativeApp()) {
    const hadController = Boolean(navigator.serviceWorker.controller);
    let reloadedForController = false;
    let activeRegistration = null;
    navigator.serviceWorker.addEventListener?.('controllerchange', () => {
      if (
        !hadController ||
        reloadedForController ||
        navigator.onLine === false ||
        (document.visibilityState && document.visibilityState !== 'visible') ||
        shouldSuppressBackgroundSwReload()
      ) {
        return;
      }
      try {
        const params = new URLSearchParams(window.location.search);
        if (
          params.get('made3d_preload') === '1' ||
          params.has('__aistudio_auth_token') ||
          params.has('__session_index')
        ) {
          return;
        }
        const lastReload = Number(window.sessionStorage?.getItem('made3d_sw_reload_ts') || 0);
        if (Date.now() - lastReload < 10000) return;
        window.sessionStorage?.setItem('made3d_sw_reload_ts', String(Date.now()));
      } catch (_) {}
      reloadedForController = true;
      window.location.reload();
    });

    const activateWaitingWorker = (registration) => {
      if (registration?.waiting && canActivateWaitingWorker()) {
        registration.waiting.postMessage?.({ type: 'SKIP_WAITING' });
      }
    };

    const safeUpdate = (registration) => {
      if (!registration || navigator.onLine === false || isFileImportOrPickerActive()) return;
      registration.update().catch(() => {});
    };

    const cleanupConflictingRegistrations = async () => {
      if (typeof navigator.serviceWorker.getRegistrations !== 'function') return;
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(
        regs.map((reg) => {
          const scriptUrl =
            reg?.active?.scriptURL || reg?.waiting?.scriptURL || reg?.installing?.scriptURL || '';
          if (!scriptUrl) return undefined;
          try {
            const parsed = new URL(scriptUrl, window.location.href);
            if (!parsed.pathname.endsWith('/sw.js')) {
              return reg.unregister();
            }
          } catch (_) {}
          return undefined;
        })
      );
    };

    // ───── Control de versión por build (no depende de que el service worker recargue la página) ─────
    const BUILD_STATE_KEY = 'made3d_build_heal_v1';
    const localBuildId = typeof __MADE3D_BUILD_ID__ !== 'undefined' ? String(__MADE3D_BUILD_ID__) : '';
    let updateToastShown = false;

    const readRemoteBuildId = async () => {
      if (!localBuildId || navigator.onLine === false) return '';
      try {
        const base = resolveServiceWorkerTarget().scope;
        const res = await fetch(new URL('version.json', base).href + '?t=' + Date.now(), {
          cache: 'no-store',
          credentials: 'same-origin',
        });
        if (!res.ok) return '';
        const data = await res.json();
        return data && data.id ? String(data.id) : '';
      } catch (_) {
        return '';
      }
    };

    // Paso 1: pedir el service worker nuevo y recargar. Paso 2 (o actualización manual): limpiar cachés y SWs.
    const applyNewBuild = async (remoteId, registration, { manual = false } = {}) => {
      let state = null;
      try {
        state = JSON.parse(window.sessionStorage?.getItem(BUILD_STATE_KEY) || 'null');
      } catch (_) {}
      const sameAttempt =
        Boolean(remoteId) &&
        state &&
        state.id === remoteId &&
        Date.now() - Number(state.ts || 0) < 10 * 60 * 1000;
      const step = manual ? 2 : sameAttempt ? Number(state.step || 0) + 1 : 1;
      if (!manual && step > 2) return 'exhausted';
      try {
        window.sessionStorage?.setItem(
          BUILD_STATE_KEY,
          JSON.stringify({ id: remoteId || 'waiting', step: manual ? 0 : step, ts: Date.now() })
        );
      } catch (_) {}
      if (step === 1) {
        try {
          await Promise.race([registration?.update?.(), new Promise((r) => setTimeout(r, 4000))]);
        } catch (_) {}
        try {
          registration?.waiting?.postMessage?.({ type: 'SKIP_WAITING' });
        } catch (_) {}
        await new Promise((resolve) => {
          const timer = setTimeout(resolve, 2500);
          navigator.serviceWorker.addEventListener?.(
            'controllerchange',
            () => {
              clearTimeout(timer);
              resolve();
            },
            { once: true }
          );
        });
      } else {
        try {
          registration?.waiting?.postMessage?.({ type: 'SKIP_WAITING' });
        } catch (_) {}
        try {
          const keys = await caches.keys();
          await Promise.all(keys.map((k) => caches.delete(k)));
        } catch (_) {}
        try {
          const regs = await navigator.serviceWorker.getRegistrations();
          await Promise.all(regs.map((r) => r.unregister()));
        } catch (_) {}
      }
      window.location.reload();
      return 'reloading';
    };

    const showUpdateToast = (remoteId, registration) => {
      if (updateToastShown || typeof document === 'undefined' || !document.body) return;
      updateToastShown = true;
      const en = /^en/i.test(String(document.documentElement?.lang || ''));
      const box = document.createElement('div');
      box.setAttribute('role', 'status');
      box.style.cssText =
        'position:fixed;left:50%;bottom:calc(16px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:2147483000;display:flex;gap:10px;align-items:center;padding:10px 14px;border-radius:var(--ui-r-panel);background:var(--ui-panel-bg);backdrop-filter:var(--ui-backdrop);-webkit-backdrop-filter:var(--ui-backdrop);color:var(--text,#fff);border:1px solid var(--ui-border-strong);font:600 13px var(--font,system-ui,sans-serif);box-shadow:var(--ui-highlight),var(--ui-shadow);max-width:92vw';
      const label = document.createElement('span');
      label.textContent = en ? 'A new version of Made3D is available' : 'Hay una versión nueva de Made3D';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = en ? 'Update' : 'Actualizar';
      btn.style.cssText =
        'padding:6px 12px;border-radius:8px;border:0;background:var(--accent,#4772b3);color:var(--accent-contrast,#f8fafc);font:700 13px var(--font,system-ui,sans-serif);cursor:pointer';
      const close = document.createElement('button');
      close.type = 'button';
      close.textContent = '✕';
      close.setAttribute('aria-label', en ? 'Close' : 'Cerrar');
      close.style.cssText = 'border:0;background:transparent;color:var(--text,#fff);font-size:14px;cursor:pointer;padding:4px';
      btn.addEventListener('click', () => {
        btn.disabled = true;
        btn.textContent = en ? 'Updating…' : 'Actualizando…';
        void applyNewBuild(remoteId, registration, { manual: true }).then((r) => {
          if (r !== 'reloading') box.remove();
        });
      });
      close.addEventListener('click', () => box.remove());
      box.append(label, btn, close);
      document.body.appendChild(box);
    };

    const checkForNewBuild = async (registration, { autoApply = false } = {}) => {
      try {
        const hasWaiting = Boolean(registration?.waiting);
        const remoteId = localBuildId ? await readRemoteBuildId() : '';
        const versionChanged = Boolean(remoteId && remoteId !== localBuildId);
        if (!versionChanged && !hasWaiting) return;
        safeUpdate(registration);
        // Solo se recarga sola justo al abrir la app (antes de tocar nada y fuera del estudio).
        const canAuto =
          autoApply &&
          !_hasUserInteracted &&
          !isStudioRuntimePage() &&
          !isFileImportOrPickerActive() &&
          !window.__made3dNavigating &&
          document.visibilityState === 'visible';
        if (canAuto) {
          const r = await applyNewBuild(remoteId || 'waiting', registration);
          if (r === 'reloading') return;
        }
        showUpdateToast(remoteId || 'waiting', registration);
      } catch (_) {}
    };

    const isCloudPreviewDevHost = (() => {
      try {
        return /^ais-dev-/i.test(String(window.location?.hostname || ''));
      } catch (_) {
        return false;
      }
    })();

    const { scriptUrl, scope } = resolveServiceWorkerTarget();

    if (isCloudPreviewDevHost) {
      if (typeof navigator !== 'undefined' && navigator.serviceWorker?.getRegistrations) {
        navigator.serviceWorker
          .getRegistrations()
          .then((regs) =>
            Promise.all((regs || []).map((r) => r.unregister?.().catch(() => {})))
          )
          .catch(() => {});
      }
      if (typeof caches !== 'undefined' && typeof caches.keys === 'function') {
        caches
          .keys()
          .then((keys) =>
            Promise.all(
              (keys || [])
                .filter((k) => /^(made3d-studio-|workbox-|vite-pwa-)/.test(String(k || '')))
                .map((k) => caches.delete(k).catch(() => {}))
            )
          )
          .catch(() => {});
      }
    } else {
      cleanupConflictingRegistrations()
        .catch(() => {})
        .finally(() => {
          if (typeof navigator === 'undefined' || !navigator.serviceWorker?.register) return;
          navigator.serviceWorker
            .register(scriptUrl, { scope, updateViaCache: 'none' })
            .then((registration) => {
              if (!registration) return;
              activeRegistration = registration;
              if (registration.waiting) {
                activateWaitingWorker(registration);
                showUpdateToast('', registration);
              }
            registration.addEventListener?.('updatefound', () => {
              const installing = registration.installing;
              if (!installing) return;
              installing.addEventListener?.('statechange', () => {
                if (installing.state === 'installed' && navigator.serviceWorker.controller) {
                  if (canActivateWaitingWorker()) {
                    installing.postMessage?.({ type: 'SKIP_WAITING' });
                  }
                  if (shouldSuppressBackgroundSwReload()) {
                    showUpdateToast('', registration);
                  }
                }
              });
            });
            safeUpdate(registration);
            const launchCheckTimer = setTimeout(() => {
              void checkForNewBuild(registration, { autoApply: true });
            }, 1200);
            launchCheckTimer?.unref?.();
            document.addEventListener?.('visibilitychange', () => {
              if (document.visibilityState !== 'visible') return;
              safeUpdate(registration);
              void checkForNewBuild(registration);
            });
            const initialUpdateTimer = setTimeout(() => {
              safeUpdate(registration);
            }, 6000);
            initialUpdateTimer?.unref?.();
            window.addEventListener('online', () => {
              safeUpdate(activeRegistration || registration);
              void checkForNewBuild(activeRegistration || registration);
            });
            const periodicUpdateTimer = setInterval(() => {
              safeUpdate(registration);
              void checkForNewBuild(registration);
            }, 30 * 60 * 1000);
            periodicUpdateTimer?.unref?.();
          })
          .catch(() => {
            const fallbackTimer = setTimeout(() => {
              void checkForNewBuild(null, { autoApply: false });
            }, 1800);
            fallbackTimer?.unref?.();
          });
      });
    }
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    _deferredPrompt = e;
    syncInstallButtons();
  });

  window.addEventListener('appinstalled', () => {
    _isInstalled = true;
    _deferredPrompt = null;
    syncInstallButtons();
    onInstalled?.();
  });

  document.addEventListener('click', (e) => {
    const btn = e.target?.closest?.('#btn-pwa-install, [data-pwa-install]');
    if (!btn) return;
    e.preventDefault();
    void triggerPWAInstall({ onInstalled });
  });

  syncInstallButtons();
  bindAndroidImmersiveFullscreen();
  if (!_isIOS && isMobileLandscapeStored()) {
    void tryLockNativeLandscape({ origin: 'initPWA' });
  }
}
