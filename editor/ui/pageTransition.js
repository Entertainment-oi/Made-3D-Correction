import { isMobilePhoneDevice, getVisibleViewportSize } from '../../src/core/viewportCoords.js';
import { syncSafeAreaInsets } from './safeArea.js';
import {
  getShellHostWindow,
  getShellHostDocument,
  isShellChildWindow,
  isNativeDisplayFullscreen,
  readDisplayModePreference,
} from './pwa.js';
import { initFuturisticAurora } from './futuristicAurora.js';

const TRANSITION_MSG_KEY = 'made3d_transition_msg';
const FULLSCREEN_SESSION_KEY = 'made3d_was_fullscreen';
const PRELOAD_PARAM = 'made3d_preload';
const READY_EVENT_TYPE = 'made3d:preload-ready';
const SHELL_FRAME_ID = 'm3d-shell-frame';
const SHELL_NAVIGATE_EVENT = 'made3d:shell-navigate';
const SHELL_READY_EVENT = 'made3d:shell-ready';
const SHELL_URL_SYNC_EVENT = 'made3d:shell-url-sync';

let _navigating = false;
let _bootHideTimer = 0;
let _navResetTimer = 0;
let _lifecycleBound = false;
let _shellDeactivateHandler = null;
let _shellListenerBound = false;
let _shellActiveFrame = null;
let _shellNavSeq = 0;
let _tipRotateTimer = 0;
let _tipSwapTimer = 0;
let _tipIndex = -1;
let _tipButtonBound = null;

const LAST_TIP_SESSION_KEY = 'made3d_last_boot_tip_idx';
const BOOT_TIP_INTERVAL_MS = 5200;

export const BOOT_LOADER_TIPS = Object.freeze([
  { kind: 'Consejo', text: 'Mantén pulsada una fila de la jerarquía durante 1.5 s en táctil, o arrastra con clic izquierdo en ratón, para reordenarla o sacarla directo a la raíz.' },
  { kind: 'Truco', text: 'Toca dos veces Mover, Rotar o Escalar para abrir el panel numérico XYZ y escribir medidas exactas.' },
  { kind: 'Atajo', text: 'Usa Q, W, E y R en teclado para cambiar rápido entre Cursor, Mover, Rotar y Escalar.' },
  { kind: 'Consejo', text: 'Al elegir Cursor dentro de Esculpido o Pintar solo pausas el pincel; puedes seleccionar otra pieza sin salir del modo.' },
  { kind: 'Curiosidad', text: 'Made3D incluye tres diseños de interfaz distintos (Clásico, Intermedio y Futurista) que se guardan automáticamente.' },
  { kind: 'Truco', text: 'Los modificadores no son destructivos; puedes reordenarlos, ocultar su vista previa o apagarlos antes de aplicarlos.' },
  { kind: 'Consejo', text: 'En el modificador Matriz, activar «Unir primero y último» cierra un anillo uniendo solo la primera copia con la última.' },
  { kind: 'Atajo', text: 'Pulsa [ y ] en Esculpido para ajustar el radio del pincel, o { y } para variar su fuerza al instante.' },
  { kind: 'Curiosidad', text: 'El horneado de fluidos se acelera con WebAssembly para reproducir agua a una sola llamada de dibujo por cuadro.' },
  { kind: 'Truco', text: 'La Aceleración inteligente combina acumulación temporal, renderizado foveado y caché de sombras para mantener fluidez en móviles modestos.' },
  { kind: 'Consejo', text: 'Puedes renombrar cualquier objeto directamente en la jerarquía tocando su nombre sin perder el foco ni salir de la escena.' },
  { kind: 'Curiosidad', text: 'Los entornos HDRI «Noche» y «Aurora» renderizan la luna con cráteres y cortinas polares en resolución nativa.' },
  { kind: 'Truco', text: 'En el modificador Biselar, un perfil mayor a 0.5 abomba el borde hacia afuera y menor a 0.5 lo ahueca hacia adentro.' },
  { kind: 'Consejo', text: 'Los fluidos con «Dominio adaptativo» ajustan automáticamente los límites activos alrededor de las partículas simuladas.' },
  { kind: 'Atajo', text: 'Usa la tecla F para centrar la cámara en el objeto seleccionado y P para alternar la edición del pivote.' },
  { kind: 'Curiosidad', text: 'El suavizado en Esculpido usa un algoritmo Taubin que reduce el relieve sin encoger el volumen del modelo.' },
  { kind: 'Truco', text: 'Puedes arrastrar un objeto de la jerarquía sobre el botón Agregar para guardarlo al instante en «Mis cosas».' },
  { kind: 'Consejo', text: 'En el modificador Simetría puedes usar un objeto de referencia o el origen mundial para reflejar varias piezas alrededor del mismo centro.' },
]);

function formatTipCount(idx) {
  const num = String(idx + 1).padStart(2, '0');
  const total = String(BOOT_LOADER_TIPS.length).padStart(2, '0');
  return `${num} / ${total}`;
}

function getBootTipEls() {
  if (typeof document === 'undefined' || typeof document.getElementById !== 'function') return null;
  const loader = document.getElementById('app-boot-loader');
  const textEl = document.getElementById('boot-loader-tip-text');
  if (!loader || !textEl) return null;
  return {
    loader,
    kindEl: document.getElementById('boot-loader-tip-kind'),
    countEl: document.getElementById('boot-loader-tip-count'),
    textEl,
    nextBtn: document.getElementById('boot-loader-tip-next'),
    wrap: textEl.closest?.('.boot-loader-tips') || null,
  };
}

function applyBootTip(els, idx, { animate = false } = {}) {
  const total = BOOT_LOADER_TIPS.length;
  if (!total || !els) return;
  const safeIdx = ((idx % total) + total) % total;
  _tipIndex = safeIdx;
  try {
    sessionStorage.setItem(LAST_TIP_SESSION_KEY, String(safeIdx));
  } catch (_) {}
  const tip = BOOT_LOADER_TIPS[safeIdx];
  const write = () => {
    if (els.kindEl) els.kindEl.textContent = tip.kind;
    if (els.countEl) els.countEl.textContent = formatTipCount(safeIdx);
    els.textEl.textContent = tip.text;
    els.wrap?.classList?.remove('is-tip-swapping');
  };
  if (_tipSwapTimer) {
    clearTimeout(_tipSwapTimer);
    _tipSwapTimer = 0;
  }
  if (!animate || !els.wrap?.classList) {
    write();
    return;
  }
  els.wrap.classList.add('is-tip-swapping');
  _tipSwapTimer = setTimeout(() => {
    _tipSwapTimer = 0;
    write();
  }, 160);
}

function pickInitialTipIndex() {
  const total = BOOT_LOADER_TIPS.length;
  let last = -1;
  try {
    const raw = sessionStorage.getItem(LAST_TIP_SESSION_KEY);
    if (raw !== null && raw !== '') last = parseInt(raw, 10);
  } catch (_) {}
  let next = Math.floor(Math.random() * total);
  if (total > 1 && next === last) next = (next + 1 + Math.floor(Math.random() * (total - 1))) % total;
  return next;
}

export function stopBootLoaderTips() {
  if (_tipRotateTimer) {
    clearInterval(_tipRotateTimer);
    _tipRotateTimer = 0;
  }
  if (_tipSwapTimer) {
    clearTimeout(_tipSwapTimer);
    _tipSwapTimer = 0;
  }
}

export function initBootLoaderTips({ forceRotate = false } = {}) {
  const els = getBootTipEls();
  if (!els) return;
  if (els.loader.hidden) {
    stopBootLoaderTips();
    return;
  }
  if (els.nextBtn && _tipButtonBound !== els.nextBtn && typeof els.nextBtn.addEventListener === 'function') {
    _tipButtonBound = els.nextBtn;
    els.nextBtn.addEventListener('click', (e) => {
      e?.stopPropagation?.();
      const cur = getBootTipEls();
      if (!cur || cur.loader.hidden) return;
      applyBootTip(cur, _tipIndex + 1, { animate: true });
      if (_tipRotateTimer) {
        clearInterval(_tipRotateTimer);
        _tipRotateTimer = 0;
      }
      _tipRotateTimer = setInterval(() => {
        const live = getBootTipEls();
        if (!live || live.loader.hidden) {
          stopBootLoaderTips();
          return;
        }
        applyBootTip(live, _tipIndex + 1, { animate: true });
      }, BOOT_TIP_INTERVAL_MS);
    });
  }
  if (_tipIndex < 0 || forceRotate) {
    applyBootTip(els, _tipIndex < 0 ? pickInitialTipIndex() : _tipIndex + 1, { animate: false });
  }
  if (!_tipRotateTimer) {
    _tipRotateTimer = setInterval(() => {
      const live = getBootTipEls();
      if (!live || live.loader.hidden) {
        stopBootLoaderTips();
        return;
      }
      applyBootTip(live, _tipIndex + 1, { animate: true });
    }, BOOT_TIP_INTERVAL_MS);
  }
}

function syncSessionFullscreenBeforeUnload() {
  if (typeof window !== 'undefined') {
    window.__made3dNavigating = true;
  }
  try {
    if (typeof sessionStorage === 'undefined') return;
    const activeWin = getShellHostWindow(window) || window;
    const activeDoc = getShellHostDocument(window) || document;
    const isFs = Boolean(activeDoc?.fullscreenElement || isNativeDisplayFullscreen(activeWin));
    if (readDisplayModePreference() === 'fullscreen' && isFs) {
      sessionStorage.setItem(FULLSCREEN_SESSION_KEY, '1');
    } else {
      sessionStorage.removeItem(FULLSCREEN_SESSION_KEY);
    }
  } catch (_) {}
}

export function registerShellDeactivateHandler(handler) {
  _shellDeactivateHandler = typeof handler === 'function' ? handler : null;
  if (typeof window !== 'undefined') {
    window.__made3dShellPrepareUnload = () => {
      try {
        _shellDeactivateHandler?.();
      } catch (_) {}
    };
  }
}

export function syncShellHistoryUrl(targetUrl) {
  if (typeof window === 'undefined') return;
  if (!isShellChildWindow(window)) return;
  try {
    const resolved = new URL(targetUrl, window.location.href).toString();
    getShellHostWindow(window)?.postMessage(
      { type: SHELL_URL_SYNC_EVENT, url: resolved },
      window.location.origin
    );
  } catch (_) {}
}

export function resetNavigationState() {
  _navigating = false;
  if (typeof window !== 'undefined') {
    window.__made3dNavigating = false;
  }
  if (_navResetTimer) {
    clearTimeout(_navResetTimer);
    _navResetTimer = 0;
  }
}

export function isPreloadMode() {
  try {
    return new URLSearchParams(window.location.search).get(PRELOAD_PARAM) === '1';
  } catch (_) {
    return false;
  }
}

function getLayoutEditorPreviewMode() {
  try {
    const val = new URLSearchParams(window.location.search).get('layoutEditor');
    return val === 'horizontal' || val === 'vertical' ? val : '';
  } catch (_) {
    return '';
  }
}

export function verifyOrientationBeforeSwitch() {
  const isPhone = isMobilePhoneDevice();
  const vp =
    typeof window !== 'undefined'
      ? getVisibleViewportSize(window, typeof document !== 'undefined' ? document : null)
      : { width: 0, height: 0, isPortrait: false };
  const isPortrait =
    typeof window !== 'undefined'
      ? vp.width > 0 && vp.height > 0
        ? vp.isPortrait
        : window.innerWidth <= window.innerHeight
      : false;
  const safeRes = syncSafeAreaInsets({ isPhoneOverride: isPhone });
  return {
    isPhone,
    landscapeEnabled: !isPortrait,
    shouldRotate: false,
    isPortrait,
    viewportChanged: Boolean(safeRes?.changed),
  };
}

export async function settleFullscreenBeforeBoot() {
  if (typeof window === 'undefined' || typeof document === 'undefined' || isPreloadMode()) {
    return false;
  }
  verifyOrientationBeforeSwitch();
  const activeDoc = getShellHostDocument(window) || document;
  const activeWin = getShellHostWindow(window) || window;
  return Boolean(activeDoc?.fullscreenElement || isNativeDisplayFullscreen(activeWin));
}

export function showBootLoader(message = 'Cargando...') {
  if (_bootHideTimer) {
    clearTimeout(_bootHideTimer);
    _bootHideTimer = 0;
  }
  if (typeof window !== 'undefined') {
    window.__made3dBootCompleted = false;
  }
  if (typeof document === 'undefined') return;
  const loader = document.getElementById('app-boot-loader');
  const textEl = document.getElementById('app-boot-loader-text');
  if (textEl && message) textEl.textContent = message;
  document.documentElement?.classList.add('is-booting');
  if (loader) {
    if (loader.style && typeof window !== 'undefined' && window.__MADE3D_SHELL_HOST__) {
      loader.style.zIndex = '250';
    }
    loader.classList.remove('is-leaving');
    loader.hidden = false;
    initFuturisticAurora('#app-boot-loader');
    initBootLoaderTips({ forceRotate: true });
  }
}

if (typeof document !== 'undefined') {
  const bootVisuals = () => {
    initFuturisticAurora('#app-boot-loader');
    initBootLoaderTips();
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootVisuals, { once: true });
  } else {
    bootVisuals();
  }
}

export function finishPageBoot({ immediate = false } = {}) {
  if (_bootHideTimer) {
    clearTimeout(_bootHideTimer);
    _bootHideTimer = 0;
  }
  if (typeof window !== 'undefined') {
    window.__made3dBootCompleted = true;
    if (window.__made3dBootWatchdogTimer) {
      clearTimeout(window.__made3dBootWatchdogTimer);
      window.__made3dBootWatchdogTimer = 0;
    }
  }
  try {
    sessionStorage.removeItem(TRANSITION_MSG_KEY);
  } catch (_) {
    /* ignore */
  }
  if (typeof document === 'undefined') return;
  const loader = document.getElementById('app-boot-loader');
  document.documentElement?.classList.remove('is-booting');
  stopBootLoaderTips();

  const inShellChild = typeof window !== 'undefined' && isShellChildWindow(window);
  if (inShellChild) {
    if (loader) {
      loader.hidden = true;
      loader.classList.remove('is-leaving');
    }
    try {
      getShellHostWindow(window)?.postMessage(
        {
          type: SHELL_READY_EVENT,
          title: document.title || '',
          url: window.location?.href || '',
        },
        window.location.origin
      );
    } catch (_) {
      try {
        getShellHostWindow(window)?.postMessage(
          {
            type: SHELL_READY_EVENT,
            title: document.title || '',
            url: window.location?.href || '',
          },
          '*'
        );
      } catch (__) {}
    }
    return;
  }

  if (!loader) return;
  if (immediate || loader.hidden) {
    loader.hidden = true;
    loader.classList.remove('is-leaving');
    return;
  }
  loader.classList.add('is-leaving');
  _bootHideTimer = setTimeout(() => {
    _bootHideTimer = 0;
    loader.hidden = true;
    loader.classList.remove('is-leaving');
  }, 190);
}

function bindPageLifecycle() {
  if (_lifecycleBound || typeof window === 'undefined') return;
  _lifecycleBound = true;

  const resyncWithSettle = () => {
    verifyOrientationBeforeSwitch();
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => verifyOrientationBeforeSwitch());
    }
    if (typeof setTimeout === 'function') {
      setTimeout(() => verifyOrientationBeforeSwitch(), 160);
    }
  };

  window.addEventListener('pagehide', () => {
    _navigating = false;
    if (_navResetTimer) {
      clearTimeout(_navResetTimer);
      _navResetTimer = 0;
    }
  });

  window.addEventListener('pageshow', (event) => {
    resetNavigationState();
    resyncWithSettle();
    if (event && event.persisted) {
      finishPageBoot({ immediate: true });
    }
  });

  window.visualViewport?.addEventListener?.('resize', verifyOrientationBeforeSwitch);
}

bindPageLifecycle();

export function notifyPreloadReady(targetKind, extra = {}) {
  if (!isPreloadMode()) return false;
  const isPhone = isMobilePhoneDevice();
  const payload = {
    type: READY_EVENT_TYPE,
    target: targetKind,
    isPhone,
    landscapeEnabled: true,
    isCssRotated: false,
    ...extra,
  };
  try {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage(payload, window.location.origin);
    }
  } catch (_) {
    try {
      window.parent?.postMessage(payload, '*');
    } catch (__) {
      /* ignore */
    }
  }
  return true;
}

function buildPreloadUrl(targetUrl) {
  const url = new URL(targetUrl, window.location.href);
  url.searchParams.set(PRELOAD_PARAM, '1');
  return url.toString();
}

function canUsePersistentShell() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  if (typeof window.history?.pushState !== 'function') return false;
  if (typeof document.querySelector !== 'function' || typeof document.createElement !== 'function') {
    return false;
  }
  try {
    const proto = String(window.location?.protocol || '');
    if (proto && proto !== 'http:' && proto !== 'https:' && proto !== 'file:') {
      return false;
    }
  } catch (_) {}
  return true;
}

function removeOriginalHostViews() {
  if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return;
  try {
  } catch (_) {}
  try {
    const staleNodes = document.querySelectorAll(
      '.hub-shell, .app-shell, .settings-shell, .hub-modal, .studio-modal, .m3d-corners-modal, .m3d-storage-modal, .drop-overlay'
    );
    for (const node of staleNodes) {
      node?.remove?.();
    }
  } catch (_) {}
}

function bindShellHostListeners() {
  if (_shellListenerBound || typeof window === 'undefined') return;
  _shellListenerBound = true;

  window.addEventListener('message', (event) => {
    const data = event?.data;
    if (!data || typeof data !== 'object') return;
    if (event.origin && window.location?.origin && event.origin !== window.location.origin) {
      return;
    }
    if (data.type === SHELL_NAVIGATE_EVENT && typeof data.url === 'string') {
      void navigateShellHost(data.url, {
        targetKind: data.targetKind || 'studio',
        message: data.message || 'Cargando...',
        nextBootMessage: data.nextBootMessage || '',
        timeoutMs: Number(data.timeoutMs) || 8000,
      });
    } else if (data.type === SHELL_URL_SYNC_EVENT && typeof data.url === 'string') {
      try {
        const resolved = new URL(data.url, window.location.href).toString();
        if (typeof window.history?.replaceState === 'function') {
          window.history.replaceState({ made3dShellUrl: resolved }, '', resolved);
        }
      } catch (_) {}
    }
  });

  window.addEventListener('popstate', (event) => {
    if (!window.__MADE3D_SHELL_HOST__) return;
    const nextUrl = event?.state?.made3dShellUrl || window.location.href;
    void navigateShellHost(nextUrl, {
      fromPopState: true,
      message: 'Cargando...',
      timeoutMs: 8000,
    });
  });
}

async function navigateShellHost(
  targetUrl,
  {
    targetKind = 'studio',
    message = 'Preparando...',
    nextBootMessage = '',
    beforePreload = null,
    timeoutMs = 8000,
    fromPopState = false,
  } = {}
) {
  const navId = ++_shellNavSeq;
  _navigating = true;
  if (_navResetTimer) {
    clearTimeout(_navResetTimer);
    _navResetTimer = 0;
  }

  try {
    if (!fromPopState && typeof window.history?.replaceState === 'function' && !window.history.state?.made3dShellUrl) {
      try {
        window.history.replaceState({ made3dShellUrl: window.location.href }, '', window.location.href);
      } catch (_) {}
    }

    window.__MADE3D_SHELL_HOST__ = true;
    document.documentElement?.classList?.add('is-shell-host');
    bindShellHostListeners();

    verifyOrientationBeforeSwitch();
    showBootLoader(nextBootMessage || message);

    try {
      if (typeof beforePreload === 'function') {
        await beforePreload();
      }
    } catch (_) {
      /* continue navigation even if pre-step reports non-fatal error */
    }
    if (navId !== _shellNavSeq) return;

    try {
      _shellDeactivateHandler?.();
      _shellDeactivateHandler = null;
    } catch (_) {}

    if (_shellActiveFrame) {
      try {
        _shellActiveFrame.contentWindow?.__made3dShellPrepareUnload?.();
      } catch (_) {}
      try {
        _shellActiveFrame.src = 'about:blank';
        _shellActiveFrame.remove();
      } catch (_) {}
      _shellActiveFrame = null;
    }

    const resolvedUrl = new URL(targetUrl, window.location.href).toString();
    const frame = document.createElement('iframe');
    frame.id = SHELL_FRAME_ID;
    frame.setAttribute('title', targetKind === 'studio' ? 'Made3D Studio' : 'Made3D');
    frame.setAttribute('allow', 'fullscreen; autoplay; clipboard-read; clipboard-write');
    frame.style.cssText =
      'border:0;margin:0;padding:0;background:var(--bg,#0d0e12);z-index:150;';

    let readyTitle = '';
    const maxWait = Math.max(Number(timeoutMs) || 8000, 10000);

    await new Promise((resolve) => {
      let settled = false;
      let mainTimer = 0;
      let loadGraceTimer = 0;

      const cleanup = () => {
        if (mainTimer) {
          clearTimeout(mainTimer);
          mainTimer = 0;
        }
        if (loadGraceTimer) {
          clearTimeout(loadGraceTimer);
          loadGraceTimer = 0;
        }
        window.removeEventListener('message', onReadyMessage);
        frame.removeEventListener?.('load', onFrameLoad);
        frame.removeEventListener?.('error', onFrameError);
      };

      const done = () => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve();
      };

      const onReadyMessage = (event) => {
        if (event.source !== frame.contentWindow) return;
        const data = event.data;
        if (!data || data.type !== SHELL_READY_EVENT) return;
        if (typeof data.title === 'string' && data.title) {
          readyTitle = data.title;
        }
        done();
      };

      const onFrameLoad = () => {
        if (settled || loadGraceTimer) return;
        loadGraceTimer = setTimeout(done, 2600);
      };

      const onFrameError = () => {
        done();
      };

      window.addEventListener('message', onReadyMessage);
      frame.addEventListener?.('load', onFrameLoad);
      frame.addEventListener?.('error', onFrameError);
      mainTimer = setTimeout(done, maxWait);

      frame.src = resolvedUrl;
      _shellActiveFrame = frame;
      document.body.appendChild(frame);
    });

    if (navId !== _shellNavSeq) {
      try {
        if (_shellActiveFrame !== frame) {
          frame.src = 'about:blank';
          frame.remove();
        }
      } catch (_) {}
      return;
    }

    removeOriginalHostViews();
    if (!fromPopState && typeof window.history?.pushState === 'function') {
      try {
        window.history.pushState({ made3dShellUrl: resolvedUrl }, '', resolvedUrl);
      } catch (_) {}
    }
    if (readyTitle) {
      try {
        document.title = readyTitle;
      } catch (_) {}
    }
    verifyOrientationBeforeSwitch();
    resetNavigationState();
    finishPageBoot();
  } catch (err) {
    if (navId === _shellNavSeq) {
      resetNavigationState();
      finishPageBoot({ immediate: true });
    }
    throw err;
  }
}

export async function navigateWithPreload(
  targetUrl,
  {
    targetKind = 'studio',
    message = 'Preparando...',
    preloadMessage = 'Verificando orientación y cargando...',
    nextBootMessage = '',
    beforePreload = null,
    timeoutMs = 7000,
  } = {}
) {
  if (_navigating) return;
  _navigating = true;
  if (_navResetTimer) {
    clearTimeout(_navResetTimer);
    _navResetTimer = 0;
  }

  try {
    syncSessionFullscreenBeforeUnload();

    if (isShellChildWindow(window)) {
      verifyOrientationBeforeSwitch();
      showBootLoader(message);
      try {
        if (typeof beforePreload === 'function') {
          await beforePreload();
        }
      } catch (_) {
        /* continue navigation even if pre-step reports non-fatal error */
      }
      const resolvedUrl = new URL(targetUrl, window.location.href).toString();
      const hostWin = getShellHostWindow(window);
      const payload = {
        type: SHELL_NAVIGATE_EVENT,
        url: resolvedUrl,
        targetKind,
        message,
        nextBootMessage,
        timeoutMs,
      };
      _navResetTimer = setTimeout(() => {
        resetNavigationState();
        finishPageBoot({ immediate: true });
      }, 10000);
      try {
        hostWin?.postMessage(payload, window.location.origin);
      } catch (_) {
        hostWin?.postMessage(payload, '*');
      }
      return;
    }

    if (canUsePersistentShell()) {
      await navigateShellHost(targetUrl, {
        targetKind,
        message,
        nextBootMessage,
        beforePreload,
        timeoutMs,
      });
      return;
    }

    verifyOrientationBeforeSwitch();
    showBootLoader(message);

    try {
      if (typeof beforePreload === 'function') {
        await beforePreload();
      }
    } catch (_) {
      /* continue navigation even if pre-step reports non-fatal error */
    }

    verifyOrientationBeforeSwitch();
    showBootLoader(preloadMessage);

    const preloadUrl = buildPreloadUrl(targetUrl);
    const resolvedBootMsg =
      nextBootMessage ||
      (targetKind === 'studio' ? 'Abriendo estudio 3D...' : 'Abriendo gestor de proyectos...');

    try {
      sessionStorage.setItem(TRANSITION_MSG_KEY, resolvedBootMsg);
    } catch (_) {
      /* ignore */
    }

    await new Promise((resolve) => {
      let settled = false;
      let timer = 0;
      const iframe = document.createElement('iframe');

      const cleanup = () => {
        if (timer) {
          clearTimeout(timer);
          timer = 0;
        }
        window.removeEventListener('message', onMessage);
        try {
          iframe.src = 'about:blank';
          iframe.remove();
        } catch (_) {
          /* ignore */
        }
      };

      const done = () => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve();
      };

      const onMessage = (event) => {
        if (event.source !== iframe.contentWindow) return;
        const data = event.data;
        if (!data || data.type !== READY_EVENT_TYPE) return;
        if (targetKind && data.target && data.target !== targetKind) return;
        verifyOrientationBeforeSwitch();
        done();
      };

      window.addEventListener('message', onMessage);
      timer = setTimeout(done, timeoutMs);

      iframe.setAttribute('aria-hidden', 'true');
      iframe.tabIndex = -1;
      iframe.style.cssText =
        'position:fixed;inset:0;width:100%;height:100%;border:0;opacity:0;pointer-events:none;z-index:-1;';
      iframe.src = preloadUrl;
      document.body.appendChild(iframe);
    });

    syncSessionFullscreenBeforeUnload();
    _navResetTimer = setTimeout(() => {
      resetNavigationState();
      finishPageBoot({ immediate: true });
    }, 10000);

    window.location.href = targetUrl;
  } catch (err) {
    resetNavigationState();
    finishPageBoot({ immediate: true });
    throw err;
  }
}
