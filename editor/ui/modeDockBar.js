import { viewport } from '../store.js';

const STORAGE_KEY = 'made3d.modeDockCollapsed.v1';

const MODE_DOCK_DEFS = Object.freeze({
  edicion: {
    barId: 'edit-tool-bar',
    label: 'Edición',
    allBars: Object.freeze(['edit-sel-bar', 'edit-tool-bar']),
    skeletonCount: 6,
  },
  modelar: {
    barId: 'sculpt-brush-bar',
    label: 'Esculpido',
    allBars: Object.freeze(['sculpt-params-bar', 'sculpt-brush-bar']),
    skeletonCount: 8,
  },
  pintar: {
    barId: 'paint-brush-bar',
    label: 'Pintar',
    allBars: Object.freeze(['paint-top-left', 'paint-uv-card', 'paint-params-bar', 'paint-brush-bar']),
    skeletonCount: 7,
  },
  esqueleto: {
    barId: 'rig-tool-bar',
    label: 'Esqueleto',
    allBars: Object.freeze(['rig-weights-bar', 'rig-tool-bar']),
    skeletonCount: 5,
  },
});

const _collapsed = new Map();
let _loaded = false;
let _currentMode = 'pose';
const _closeFlyoutsHooks = new Map();
const _enteredModes = new Set();
const _staggerTimers = new Map();

function loadState() {
  if (_loaded) return;
  _loaded = true;
  if (typeof localStorage === 'undefined') return;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      for (const mode of Object.keys(MODE_DOCK_DEFS)) {
        if (parsed[mode] === true) _collapsed.set(mode, true);
      }
    }
  } catch (_) {}
}

function saveState() {
  if (typeof localStorage === 'undefined') return;
  try {
    const out = {};
    for (const [mode, val] of _collapsed.entries()) {
      if (val) out[mode] = true;
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(out));
  } catch (_) {}
}

let _closeFlyoutBound = false;

export function closeAllModeDockFlyouts(opts = null) {
  for (const fn of _closeFlyoutsHooks.values()) {
    try {
      fn(null, opts);
    } catch (_) {}
  }
}

function ensureCloseFlyoutDelegation() {
  if (_closeFlyoutBound || typeof document === 'undefined' || typeof document.addEventListener !== 'function') return;
  _closeFlyoutBound = true;
  document.addEventListener('click', (e) => {
    const raw = e?.target;
    const el = raw && raw.nodeType === 3 ? raw.parentElement : raw;
    const btn = el?.closest?.('[data-close-flyout]');
    if (!btn) return;
    e.preventDefault();
    closeAllModeDockFlyouts({ closeBtn: btn });
  });
}

export function registerModeDockCloseFlyouts(fnOrMode, maybeFn = null) {
  ensureCloseFlyoutDelegation();
  if (typeof fnOrMode === 'string' && typeof maybeFn === 'function') {
    _closeFlyoutsHooks.set(fnOrMode, maybeFn);
  } else if (typeof fnOrMode === 'function') {
    _closeFlyoutsHooks.set('edicion', fnOrMode);
  }
}

export function isModeDockCollapsed(mode = _currentMode) {
  loadState();
  return Boolean(_collapsed.get(mode));
}

function ensureSkeletonBar() {
  if (typeof document === 'undefined') return null;
  let el = document.getElementById('mode-dock-skeleton');
  if (el) return el;
  const vp = document.getElementById('viewport-wrap');
  if (!vp) return null;

  el = document.createElement('div');
  el.id = 'mode-dock-skeleton';
  el.className = 'mode-dock-skeleton';
  el.setAttribute('aria-hidden', 'true');
  el.hidden = true;
  vp.appendChild(el);
  return el;
}

function updateSkeletonBar(show, count = 6) {
  const el = show ? ensureSkeletonBar() : (typeof document !== 'undefined' ? document.getElementById('mode-dock-skeleton') : null);
  if (!el) return;
  if (!show) {
    el.hidden = true;
    return;
  }
  const safeCount = Math.max(4, Math.min(8, Number(count) || 6));
  if (el.childElementCount !== safeCount) {
    el.innerHTML = '<span class="mode-dock-skeleton-pill"></span>'.repeat(safeCount);
  }
  el.hidden = false;
}

function ensureToggleButton() {
  if (typeof document === 'undefined') return null;
  let btn = document.getElementById('btn-mode-dock-toggle');
  if (btn) return btn;
  const vp = document.getElementById('viewport-wrap');
  if (!vp) return null;

  btn = document.createElement('button');
  btn.type = 'button';
  btn.id = 'btn-mode-dock-toggle';
  btn.className = 'mode-dock-toggle-btn';
  btn.hidden = true;
  btn.innerHTML =
    '<svg class="mode-dock-toggle-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M6 9l6 6 6-6" />' +
    '</svg>' +
    '<span class="mode-dock-toggle-label"></span>';

  btn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    toggleModeDock();
  });

  vp.appendChild(btn);
  return btn;
}

function collectStaggerItems(barEl) {
  if (!barEl || typeof barEl.querySelectorAll !== 'function') return [];
  const raw = barEl.querySelectorAll(
    ':scope > .tool-slot, :scope > .brush-btn, :scope > .vslider-group, :scope > .seg-btn, :scope > button, :scope > .tool-cube-btn'
  );
  if (raw.length > 0) return Array.from(raw);
  return Array.from(barEl.querySelectorAll('.tool-slot, .brush-btn, .vslider-group, .tool-cube-btn')).slice(0, 12);
}

function clearModeStagger(mode, toggleBtn = null) {
  const prevTimer = _staggerTimers.get(mode);
  if (prevTimer) {
    clearTimeout(prevTimer);
    _staggerTimers.delete(mode);
  }
  const def = MODE_DOCK_DEFS[mode];
  if (def && typeof document !== 'undefined') {
    for (const barId of def.allBars) {
      const barEl = document.getElementById(barId);
      if (!barEl) continue;
      barEl.classList.remove('is-mode-first-enter');
      for (const item of barEl.querySelectorAll('[data-mode-stagger]')) {
        item.removeAttribute('data-mode-stagger');
        item.style.removeProperty('--mode-stagger-i');
      }
    }
  }
  const btn = toggleBtn || (typeof document !== 'undefined' ? document.getElementById('btn-mode-dock-toggle') : null);
  if (btn) btn.classList.remove('is-mode-first-enter');
}

function triggerModeFirstEnter(mode, toggleBtn = null) {
  const def = MODE_DOCK_DEFS[mode];
  if (!def || typeof document === 'undefined') return;
  clearModeStagger(mode, toggleBtn);

  const animatedBars = [];
  let maxDelayIdx = 0;

  for (const barId of def.allBars) {
    const barEl = document.getElementById(barId);
    if (!barEl) continue;
    barEl.classList.add('is-mode-first-enter');
    animatedBars.push(barEl);

    const items = collectStaggerItems(barEl);
    items.forEach((item, idx) => {
      const cappedIdx = Math.min(idx, 10);
      if (cappedIdx > maxDelayIdx) maxDelayIdx = cappedIdx;
      item.setAttribute('data-mode-stagger', '1');
      item.style.setProperty('--mode-stagger-i', String(cappedIdx));
    });
  }

  if (toggleBtn && !toggleBtn.hidden) {
    toggleBtn.classList.add('is-mode-first-enter');
  }

  if (!animatedBars.length) return;
  const totalMs = Math.min(900, 380 + maxDelayIdx * 34);
  if (typeof setTimeout === 'function') {
    const timer = setTimeout(() => {
      clearModeStagger(mode, toggleBtn);
    }, totalMs);
    timer?.unref?.();
    _staggerTimers.set(mode, timer);
  }
}

export function setModeDockCollapsed(mode, collapsed) {
  if (!MODE_DOCK_DEFS[mode]) return;
  loadState();
  const next = Boolean(collapsed);
  _collapsed.set(mode, next);
  saveState();
  if (next) {
    _closeFlyoutsHooks.get(mode)?.();
  }
  syncModeDockUI(_currentMode);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('resize'));
  }
}

export function toggleModeDock(mode = _currentMode) {
  if (!MODE_DOCK_DEFS[mode]) return;
  setModeDockCollapsed(mode, !isModeDockCollapsed(mode));
}

export function syncModeDockUI(mode = viewport.appMode || 'pose') {
  loadState();
  ensureCloseFlyoutDelegation();
  _currentMode = mode || 'pose';
  if (typeof document === 'undefined') return;

  const vp = document.getElementById('viewport-wrap');
  const def = MODE_DOCK_DEFS[_currentMode] || null;
  const inLayoutEditor = Boolean(viewport.isLayoutEditor);
  const hasActiveDock = Boolean(def && !inLayoutEditor);
  const collapsed = hasActiveDock ? isModeDockCollapsed(_currentMode) : false;

  if (vp) {
    vp.classList.toggle('has-mode-dock', hasActiveDock);
    vp.classList.toggle('has-mode-dock-collapsed', hasActiveDock && collapsed);
    vp.classList.toggle('is-mode-dock-edit', _currentMode === 'edicion');
    vp.classList.toggle('is-mode-dock-sculpt', _currentMode === 'modelar');
    vp.classList.toggle('is-mode-dock-paint', _currentMode === 'pintar');
    vp.classList.toggle('is-mode-dock-rig', _currentMode === 'esqueleto');
  }

  for (const [m, info] of Object.entries(MODE_DOCK_DEFS)) {
    const barEl = document.getElementById(info.barId);
    if (!barEl) continue;
    const isThisCollapsed = m === _currentMode && hasActiveDock && collapsed;
    barEl.classList.toggle('is-mode-dock-bar', true);
    barEl.classList.toggle('is-mode-dock-hidden', isThisCollapsed);
    barEl.dataset.modeDockHidden = isThisCollapsed ? 'true' : 'false';
  }

  const activeBarMounted = Boolean(def && document.getElementById(def.barId));
  updateSkeletonBar(hasActiveDock && !collapsed && !activeBarMounted, def?.skeletonCount);

  const btn = ensureToggleButton();
  if (btn) {
    if (!hasActiveDock) {
      btn.hidden = true;
      btn.classList.remove('is-collapsed', 'is-mode-first-enter');
    } else {
      btn.hidden = !activeBarMounted;
      btn.classList.toggle('is-collapsed', collapsed);
      btn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
      const label = collapsed ? `Mostrar barra de ${def.label}` : `Ocultar barra de ${def.label}`;
      btn.title = label;
      btn.setAttribute('aria-label', label);
      const labelEl = btn.querySelector('.mode-dock-toggle-label');
      if (labelEl) {
        labelEl.textContent = collapsed ? def.label : '';
      }
    }
  }

  if (hasActiveDock && activeBarMounted && !_enteredModes.has(_currentMode)) {
    _enteredModes.add(_currentMode);
    triggerModeFirstEnter(_currentMode, btn);
  }
}
