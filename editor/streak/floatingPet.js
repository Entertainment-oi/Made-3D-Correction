import {
  loadStreakState,
  saveStreakState,
  syncStreakAcrossTabs,
  evaluateDailyStatus,
  computePetMood,
  petCompanion,
  setFloatingPetEnabled,
  setFloatingPetPosition,
  getActivePet,
} from './streakState.js';
import { renderPetSvg } from './petRenderer.js';
import { checkStreakNotifications } from './notifications.js';
import { initStreakVaultSync } from './encryptedVault.js';
import { readLanguagePreference } from '../ui/languagePreferences.js';

function isEn() {
  try {
    return String(document?.documentElement?.lang || readLanguagePreference() || 'es')
      .toLowerCase()
      .startsWith('en');
  } catch (_) {
    return false;
  }
}

function showMiniToast(text) {
  const existing = document.querySelector('.m3d-floating-pet-toast');
  if (existing) existing.remove();
  const el = document.createElement('div');
  el.className = 'm3d-floating-pet-toast';
  el.textContent = text;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2600);
}

function popEffect(layer, symbol, isCoin = false) {
  if (!layer) return;
  const el = document.createElement('span');
  el.className = 'm3d-pet-heart-pop' + (isCoin ? ' is-coin' : '');
  el.textContent = symbol;
  el.style.left = `${30 + Math.random() * 40}%`;
  el.style.top = '14%';
  el.style.setProperty('--dx', `${((Math.random() - 0.5) * 34).toFixed(1)}px`);
  layer.appendChild(el);
  setTimeout(() => el.remove(), 820);
}

const SINGLETON_KEY = '__made3dFloatingPetInstance';

/**
 * Lightweight, draggable, pettable floating companion widget.
 * Uses a strict singleton guard and GPU translate3d positioning so Android
 * WebView/Chrome never ghosts, duplicates, or drops the pet while dragging.
 */
export function initFloatingPet() {
  if (typeof window !== 'undefined' && window[SINGLETON_KEY]) {
    try {
      window[SINGLETON_KEY].render?.();
      return window[SINGLETON_KEY];
    } catch (_) {
      /* fall through to fresh mount */
    }
  }
  const stale = document.getElementById('m3d-floating-pet');
  if (stale) stale.remove();

  // If mounted inside the persistent Made3D shell iframe, ensure the host shell doesn't keep a stale duplicate pet
  try {
    if (typeof window !== 'undefined' && window.parent && window.parent !== window && window.parent.__MADE3D_SHELL_HOST__) {
      window.parent.__made3dFloatingPetInstance?.destroy?.();
      window.parent.document?.getElementById?.('m3d-floating-pet')?.remove?.();
    }
  } catch (_) {
    /* ignore cross-origin */
  }

  void initStreakVaultSync();
  let state = saveStreakState(evaluateDailyStatus(loadStreakState()).state, { skipBackup: true });

  const root = document.createElement('div');
  root.id = 'm3d-floating-pet';
  root.className = 'm3d-floating-pet';
  root.setAttribute('role', 'button');
  root.setAttribute('tabindex', '0');
  root.setAttribute('draggable', 'false');
  root.setAttribute('aria-label', isEn() ? 'Floating companion pet' : 'Mascota compañera');
  root.innerHTML = `<div class="m3d-pet-pop-layer"></div><div class="m3d-floating-pet-sprite"></div>`;
  document.body.appendChild(root);

  const spriteEl = root.querySelector('.m3d-floating-pet-sprite');
  const popLayer = root.querySelector('.m3d-pet-pop-layer');

  const HALF = 39;
  let curPx = 0;
  let curPy = 0;

  const setTransform = (cx, cy) => {
    curPx = cx;
    curPy = cy;
    root.style.transform = `translate3d(${Math.round(cx - HALF)}px, ${Math.round(cy - HALF)}px, 0)`;
  };

  const clampCenter = (x, y) => {
    const w = window.innerWidth || 800;
    const h = window.innerHeight || 600;
    return {
      x: Math.max(44, Math.min(w - 44, x)),
      y: Math.max(52, Math.min(h - 52, y)),
      w,
      h,
    };
  };

  const applyPosition = () => {
    const w = window.innerWidth || 800;
    const h = window.innerHeight || 600;
    const { x, y } = clampCenter(
      (state.floatingPos?.xPct ?? 0.88) * w,
      (state.floatingPos?.yPct ?? 0.72) * h
    );
    setTransform(x, y);
  };

  let lastSpriteSig = '';
  let dragging = false;
  let isSelfSaving = false;

  const render = () => {
    const enabled = state.floatingEnabled !== false;
    root.hidden = !enabled;
    if (!enabled) return;
    if (!dragging) applyPosition();
    const { species } = getActivePet(state);
    const mood = computePetMood(state);
    const sig = `${species.id}|${mood}|${JSON.stringify(state.equippedAccessories)}`;
    if (sig !== lastSpriteSig) {
      lastSpriteSig = sig;
      spriteEl.innerHTML = renderPetSvg(species.id, {
        size: 74,
        mood,
        equipped: state.equippedAccessories,
      });
    }
  };

  let moved = false;
  let pointerId = null;
  let startX = 0;
  let startY = 0;
  let offsetX = 0;
  let offsetY = 0;
  let lastTapAt = 0;
  let moodRevertTimer = 0;

  const scheduleMoodRefresh = (delayMs = 2800) => {
    if (moodRevertTimer) clearTimeout(moodRevertTimer);
    moodRevertTimer = setTimeout(() => {
      if (!dragging) render();
    }, delayMs);
  };

  const saveQuietly = (nextState) => {
    isSelfSaving = true;
    try {
      state = saveStreakState(nextState);
    } finally {
      isSelfSaving = false;
    }
  };

  root.addEventListener('dragstart', (e) => e.preventDefault());
  root.addEventListener('contextmenu', (e) => e.preventDefault());

  root.addEventListener('pointerdown', (e) => {
    if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
    if (dragging) return;
    e.preventDefault();
    dragging = true;
    moved = false;
    pointerId = e.pointerId;
    startX = e.clientX;
    startY = e.clientY;
    offsetX = curPx - e.clientX;
    offsetY = curPy - e.clientY;
    try {
      root.setPointerCapture?.(pointerId);
    } catch (_) {}
  });

  root.addEventListener('pointermove', (e) => {
    if (!dragging || e.pointerId !== pointerId) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    if (!moved && Math.hypot(dx, dy) > 8) {
      moved = true;
      root.classList.add('is-dragging');
    }
    if (moved) {
      e.preventDefault();
      const { x, y, w, h } = clampCenter(e.clientX + offsetX, e.clientY + offsetY);
      setTransform(x, y);
      state = {
        ...state,
        floatingPos: { xPct: x / w, yPct: y / h },
      };
    }
  });

  const endPointer = (e) => {
    if (!dragging || (pointerId !== null && e.pointerId !== pointerId)) return;
    const wasMoved = moved;
    const capturedId = pointerId;
    dragging = false;
    moved = false;
    pointerId = null;
    root.classList.remove('is-dragging');
    try {
      root.releasePointerCapture?.(capturedId);
    } catch (_) {}

    if (wasMoved) {
      const { x, y, w, h } = clampCenter(curPx, curPy);
      setTransform(x, y);
      saveQuietly(setFloatingPetPosition(state, x / w, y / h));
      return;
    }

    if (e.type === 'pointercancel') return;

    // Check double-tap to hide
    const now = Date.now();
    if (now - lastTapAt < 310) {
      lastTapAt = 0;
      saveQuietly(setFloatingPetEnabled(state, false));
      render();
      showMiniToast(
        isEn()
          ? 'Pet hidden. Re-enable it in Projects → Streak.'
          : 'Mascota oculta. Actívala de nuevo en Proyectos → Racha.'
      );
      return;
    }
    lastTapAt = now;

    // Single tap = pet reaction!
    const res = petCompanion(state, now);
    saveQuietly(res.state);
    render();
    root.classList.remove('is-petted');
    void root.offsetWidth;
    root.classList.add('is-petted');
    popEffect(popLayer, '♥', false);
    if (res.coinsAwarded > 0) {
      setTimeout(() => popEffect(popLayer, `+${res.coinsAwarded}`, true), 90);
    }
    scheduleMoodRefresh(2900);
  };

  root.addEventListener('pointerup', endPointer);
  root.addEventListener('pointercancel', endPointer);

  const onResize = () => {
    if (!dragging) applyPosition();
  };
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onResize);

  const unsubscribe = syncStreakAcrossTabs((next) => {
    if (isSelfSaving || dragging) return;
    state = next;
    render();
  });

  const checkNotifs = () => {
    if (document.visibilityState === 'hidden') return;
    void checkStreakNotifications(state, { en: isEn() });
  };
  const notifTimer = setInterval(checkNotifs, 30000);
  notifTimer?.unref?.();
  document.addEventListener('visibilitychange', checkNotifs);

  render();

  const instance = {
    destroy() {
      unsubscribe();
      if (moodRevertTimer) clearTimeout(moodRevertTimer);
      clearInterval(notifTimer);
      document.removeEventListener('visibilitychange', checkNotifs);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
      root.remove();
      if (typeof window !== 'undefined' && window[SINGLETON_KEY] === instance) {
        delete window[SINGLETON_KEY];
      }
    },
    render,
  };

  if (typeof window !== 'undefined') {
    window[SINGLETON_KEY] = instance;
  }

  return instance;
}
