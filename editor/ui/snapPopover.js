import { dom, setStatus } from '../dom.js';
import { viewport, edit, sceneStore } from '../store.js';
import { history } from '../history.js';
import { markViewportDirty } from '../viewport.js';
import { closeAnnotatePopover } from './annotateTool.js';
import { closeShadingPopover } from './shadingBar.js';
import { syncAllRanges } from './rangeControls.js';
import { computeObjectLowestWorldY } from '../../src/gizmo/GizmoTransform.js';

export const SNAP_PREFS_STORAGE_KEY = 'made3d_snap_prefs_v1';

const DEFAULT_PREFS = {
  enabled: false,
  target: 'grid', // 'grid' | 'ground' | 'vertex' | 'edge' | 'midpoint' | 'face' | 'origin'
  gridStep: 0.25,
  distance: 0.35,
  alignRotation: false,
  autoMerge: false,
  mergeDist: 0.04,
  rotStepDeg: 15,
  scaleStep: 0.1,
  propEnabled: false,
  propRadius: 0.75,
  propFalloff: 'smooth', // 'smooth' | 'linear' | 'sharp' | 'constant'
};

const VALID_TARGETS = new Set(['grid', 'ground', 'vertex', 'edge', 'midpoint', 'face', 'origin']);
const VALID_FALLOFFS = new Set(['smooth', 'linear', 'sharp', 'constant']);

const TARGET_ITEMS = [
  { id: 'grid', label: 'Rejilla' },
  { id: 'ground', label: 'Suelo' },
  { id: 'vertex', label: 'Vértice' },
  { id: 'edge', label: 'Arista' },
  { id: 'midpoint', label: 'Centro' },
  { id: 'face', label: 'Cara' },
  { id: 'origin', label: 'Origen' },
];

const FALLOFF_ITEMS = [
  { id: 'smooth', label: 'Suave' },
  { id: 'linear', label: 'Lineal' },
  { id: 'sharp', label: 'Aguda' },
  { id: 'constant', label: 'Plana' },
];

const state = { ...DEFAULT_PREFS, popoverOpen: false };

const DOUBLE_TAP_MS = 340;
let _lastTapAt = 0;
let _singleTimer = null;
let _bound = false;

function clamp(val, min, max, fallback) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function loadPrefs() {
  if (typeof localStorage === 'undefined') return;
  try {
    const raw = localStorage.getItem(SNAP_PREFS_STORAGE_KEY);
    if (!raw) return;
    const p = JSON.parse(raw);
    if (!p || typeof p !== 'object') return;
    if (typeof p.enabled === 'boolean') state.enabled = p.enabled;
    if (VALID_TARGETS.has(p.target)) state.target = p.target;
    state.gridStep = clamp(p.gridStep, 0.01, 5, DEFAULT_PREFS.gridStep);
    state.distance = clamp(p.distance, 0.05, 3, DEFAULT_PREFS.distance);
    if (typeof p.alignRotation === 'boolean') state.alignRotation = p.alignRotation;
    if (typeof p.autoMerge === 'boolean') state.autoMerge = p.autoMerge;
    state.mergeDist = clamp(p.mergeDist, 0.002, 0.5, DEFAULT_PREFS.mergeDist);
    state.rotStepDeg = Math.round(clamp(p.rotStepDeg, 1, 90, DEFAULT_PREFS.rotStepDeg));
    state.scaleStep = clamp(p.scaleStep, 0.01, 2, DEFAULT_PREFS.scaleStep);
    if (typeof p.propEnabled === 'boolean') state.propEnabled = p.propEnabled;
    state.propRadius = clamp(p.propRadius, 0.05, 10, DEFAULT_PREFS.propRadius);
    if (VALID_FALLOFFS.has(p.propFalloff)) state.propFalloff = p.propFalloff;
  } catch (_) {
    /* ignore storage errors */
  }
}

function savePrefs() {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(
      SNAP_PREFS_STORAGE_KEY,
      JSON.stringify({
        enabled: state.enabled,
        target: state.target,
        gridStep: state.gridStep,
        distance: state.distance,
        alignRotation: state.alignRotation,
        autoMerge: state.autoMerge,
        mergeDist: state.mergeDist,
        rotStepDeg: state.rotStepDeg,
        scaleStep: state.scaleStep,
        propEnabled: state.propEnabled,
        propRadius: state.propRadius,
        propFalloff: state.propFalloff,
      })
    );
  } catch (_) {
    /* ignore storage errors */
  }
}

export function getSnapSettingsSnapshot() {
  return {
    enabled: Boolean(state.enabled),
    target: state.target,
    gridStep: state.gridStep,
    distance: state.distance,
    alignRotation: Boolean(state.alignRotation),
    autoMerge: Boolean(state.autoMerge),
    mergeDist: state.mergeDist,
    rotStepDeg: state.rotStepDeg,
    scaleStep: state.scaleStep,
    propEnabled: Boolean(state.propEnabled),
    propRadius: state.propRadius,
    propFalloff: state.propFalloff,
  };
}

export function applySnapToEngine() {
  viewport.snapOn = Boolean(state.enabled);
  if (viewport.gizmo) {
    if (typeof viewport.gizmo.setSnapSettings === 'function') {
      viewport.gizmo.setSnapSettings({
        enabled: state.enabled,
        target: state.target,
        gridStep: state.gridStep,
        distance: state.distance,
        rotStepDeg: state.rotStepDeg,
        scaleStep: state.scaleStep,
        alignRotation: state.alignRotation,
      });
    } else if (typeof viewport.gizmo.setSnap === 'function') {
      viewport.gizmo.setSnap(Boolean(state.enabled), {
        translation: state.gridStep,
        rotation: (state.rotStepDeg * Math.PI) / 180,
        scale: state.scaleStep,
      });
    }
  }
  if (edit.editor) {
    const editTarget =
      state.target === 'ground' || state.target === 'origin' ? 'grid' : state.target;
    edit.editor.setSnapSettings?.({
      enabled: state.enabled,
      target: editTarget,
      gridStep: state.gridStep,
      distance: state.distance,
      autoMerge: state.autoMerge,
      mergeDist: state.mergeDist,
      rotStepDeg: state.rotStepDeg,
      scaleStep: state.scaleStep,
    });
    edit.editor.setProportional?.({
      enabled: state.propEnabled,
      radius: state.propRadius,
      falloff: state.propFalloff,
    });
  }
  if (dom.btnSnap) {
    dom.btnSnap.textContent = state.enabled ? 'Snap: On' : 'Snap: Off';
    dom.btnSnap.classList.toggle('is-active', Boolean(state.enabled));
  }
  if (dom.btnSnapToggle) {
    dom.btnSnapToggle.classList.toggle('is-active', Boolean(state.enabled));
    dom.btnSnapToggle.setAttribute('aria-pressed', state.enabled ? 'true' : 'false');
  }
  syncButtonUI();
}

export function alignSelectedObjectsToGround() {
  const objs = viewport.gizmo?.objects?.length
    ? viewport.gizmo.objects.slice()
    : sceneStore.selected
    ? [sceneStore.selected]
    : [];
  if (!objs.length) {
    setStatus('Selecciona un objeto primero.', true);
    return false;
  }
  const before = objs.map((o) => ({
    p: o.position.clone(),
    q: o.quaternion.clone(),
    s: o.scale.clone(),
    pv: o.pivot ? o.pivot.clone() : null,
  }));
  let moved = false;
  for (const o of objs) {
    if (!o || o.isFloor || o.isGridHelper || o.isAmbientLight || o.isHemisphereLight) continue;
    const minY = computeObjectLowestWorldY(o);
    if (minY === null || !Number.isFinite(minY)) continue;
    const dy = -minY;
    if (Math.abs(dy) < 1e-5) continue;
    if (o.parent) {
      o.parent.updateWorldMatrix?.(true, false);
      const sy = o.parent.matrixWorld?.elements?.[5] || 1;
      o.position.y += dy / (Math.abs(sy) > 1e-5 ? sy : 1);
    } else {
      o.position.y += dy;
    }
    o.updateMatrixWorld?.(true, true);
    moved = true;
  }
  if (!moved) return false;
  const after = objs.map((o) => ({
    p: o.position.clone(),
    q: o.quaternion.clone(),
    s: o.scale.clone(),
    pv: o.pivot ? o.pivot.clone() : null,
  }));
  history.push({ type: 'transform', os: objs, before, after, label: 'Apoyar en suelo' });
  viewport.gizmo?._fire?.('objectChange');
  markViewportDirty(4);
  return true;
}

export function syncSnapCircleUI() {
  state.enabled = Boolean(viewport.snapOn);
  syncButtonUI();
}

function syncButtonUI() {
  const btn = dom.btnSnapCircle;
  if (!btn) return;
  const anyActive = Boolean(state.enabled || (edit.active && state.propEnabled));
  btn.classList.toggle('is-active', Boolean(state.enabled));
  btn.classList.toggle('is-prop-only', Boolean(!state.enabled && edit.active && state.propEnabled));
  btn.classList.toggle('has-open-pop', state.popoverOpen);
  btn.setAttribute('aria-pressed', anyActive ? 'true' : 'false');
  btn.setAttribute('aria-expanded', state.popoverOpen ? 'true' : 'false');
  if (dom.snapPropDot) {
    dom.snapPropDot.hidden = !(state.propEnabled && edit.active);
  }
}

function renderPopover() {
  const pop = dom.snapPopover;
  if (!pop) return;
  const isEdit = Boolean(edit.active);
  const isGrid = state.target === 'grid';
  const isGround = state.target === 'ground';
  const isFace = state.target === 'face';

  pop.innerHTML = `
    <div class="snap-pop-head">
      <span class="snap-pop-title">${isEdit ? 'Imán e influencia' : 'Imán de escena'}</span>
      <button type="button" class="flyout-close-btn" data-snap-close aria-label="Cerrar">×</button>
    </div>

    <label class="snap-toggle-row">
      <span>Activar imán (Snap)</span>
      <input type="checkbox" id="snap-pop-enabled" ${state.enabled ? 'checked' : ''} />
    </label>

    <div class="snap-sec-label">Ajustar a</div>
    <div class="snap-target-grid">
      ${TARGET_ITEMS.map(
        (it) => `<button type="button" class="snap-chip-btn ${state.target === it.id ? 'is-active' : ''}" data-snap-target="${it.id}">${it.label}</button>`
      ).join('')}
    </div>

    ${
      isGround
        ? `<div class="snap-hint-row">Ajusta la base del objeto al plano del suelo (Y = 0).</div>`
        : isGrid
        ? `<div class="snap-field-row">
            <span class="snap-field-label">Paso rejilla</span>
            <input type="range" id="snap-pop-grid" min="0.05" max="1" step="0.05" value="${state.gridStep}" />
            <span class="snap-field-val" id="snap-pop-grid-val">${state.gridStep.toFixed(2)}</span>
          </div>`
        : `<div class="snap-field-row">
            <span class="snap-field-label">Alcance imán</span>
            <input type="range" id="snap-pop-dist" min="0.05" max="1.5" step="0.05" value="${state.distance}" />
            <span class="snap-field-val" id="snap-pop-dist-val">${state.distance.toFixed(2)}</span>
          </div>`
    }

    ${
      !isEdit && isFace
        ? `<label class="snap-toggle-row" title="Orienta el objeto según la normal de la cara tocada">
            <span>Alinear rotación a cara</span>
            <input type="checkbox" id="snap-pop-align-rot" ${state.alignRotation ? 'checked' : ''} />
          </label>`
        : ''
    }

    ${
      !isEdit
        ? `<button type="button" class="snap-action-btn" id="snap-pop-ground-now" title="Coloca la parte inferior del objeto seleccionado sobre Y=0">
            Apoyar selección en el suelo (Y=0)
          </button>`
        : ''
    }

    ${
      isEdit
        ? `
          <label class="snap-toggle-row" title="Suelda automáticamente vértices que queden muy juntos al soltar el arrastre">
            <span>Auto-soldar al soltar</span>
            <input type="checkbox" id="snap-pop-automerge" ${state.autoMerge ? 'checked' : ''} />
          </label>
          <div class="snap-field-row">
            <span class="snap-field-label">Dist. soldar</span>
            <input type="number" id="snap-pop-mergedist" class="num-mini" min="0.002" max="0.5" step="0.01" value="${state.mergeDist}" />
          </div>
          <div class="snap-pop-divider"></div>
          <label class="snap-toggle-row" title="Al mover vértices, aristas o caras, arrastra suavemente los vecinos cercanos">
            <span>Influencia suave (Radio)</span>
            <input type="checkbox" id="snap-pop-prop" ${state.propEnabled ? 'checked' : ''} />
          </label>
          <div class="snap-field-row">
            <span class="snap-field-label">Radio</span>
            <input type="range" id="snap-pop-radius" min="0.1" max="3" step="0.05" value="${state.propRadius}" ${state.propEnabled ? '' : 'disabled'} />
            <span class="snap-field-val" id="snap-pop-radius-val">${state.propRadius.toFixed(2)}</span>
          </div>
          <div class="snap-falloff-grid">
            ${FALLOFF_ITEMS.map(
              (it) => `<button type="button" class="snap-chip-btn ${state.propFalloff === it.id ? 'is-active' : ''}" data-snap-falloff="${it.id}" ${state.propEnabled ? '' : 'disabled'}>${it.label}</button>`
            ).join('')}
          </div>
        `
        : ''
    }

    <div class="snap-pop-divider"></div>

    <div class="snap-steps-row">
      <label class="snap-mini-field">
        <span>Giro°</span>
        <input type="number" id="snap-pop-rot" class="num-mini" min="1" max="90" step="1" value="${state.rotStepDeg}" />
      </label>
      <label class="snap-mini-field">
        <span>Escala</span>
        <input type="number" id="snap-pop-scale" class="num-mini" min="0.01" max="1" step="0.05" value="${state.scaleStep}" />
      </label>
    </div>
  `;

  pop.querySelector('[data-snap-close]')?.addEventListener('click', closeSnapPopover);

  pop.querySelector('#snap-pop-enabled')?.addEventListener('change', (e) => {
    state.enabled = Boolean(e.target.checked);
    savePrefs();
    applySnapToEngine();
  });

  pop.querySelectorAll('[data-snap-target]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const t = btn.dataset.snapTarget;
      if (!VALID_TARGETS.has(t)) return;
      state.target = t;
      savePrefs();
      applySnapToEngine();
      renderPopover();
    });
  });

  pop.querySelector('#snap-pop-grid')?.addEventListener('input', (e) => {
    state.gridStep = clamp(e.target.value, 0.01, 5, DEFAULT_PREFS.gridStep);
    const lbl = pop.querySelector('#snap-pop-grid-val');
    if (lbl) lbl.textContent = state.gridStep.toFixed(2);
    savePrefs();
    applySnapToEngine();
  });

  pop.querySelector('#snap-pop-dist')?.addEventListener('input', (e) => {
    state.distance = clamp(e.target.value, 0.05, 3, DEFAULT_PREFS.distance);
    const lbl = pop.querySelector('#snap-pop-dist-val');
    if (lbl) lbl.textContent = state.distance.toFixed(2);
    savePrefs();
    applySnapToEngine();
  });

  pop.querySelector('#snap-pop-align-rot')?.addEventListener('change', (e) => {
    state.alignRotation = Boolean(e.target.checked);
    savePrefs();
    applySnapToEngine();
  });

  pop.querySelector('#snap-pop-ground-now')?.addEventListener('click', () => {
    alignSelectedObjectsToGround();
  });

  pop.querySelector('#snap-pop-automerge')?.addEventListener('change', (e) => {
    state.autoMerge = Boolean(e.target.checked);
    savePrefs();
    applySnapToEngine();
  });

  pop.querySelector('#snap-pop-mergedist')?.addEventListener('change', (e) => {
    state.mergeDist = clamp(e.target.value, 0.002, 0.5, DEFAULT_PREFS.mergeDist);
    savePrefs();
    applySnapToEngine();
  });

  pop.querySelector('#snap-pop-prop')?.addEventListener('change', (e) => {
    state.propEnabled = Boolean(e.target.checked);
    savePrefs();
    applySnapToEngine();
    renderPopover();
  });

  pop.querySelector('#snap-pop-radius')?.addEventListener('input', (e) => {
    state.propRadius = clamp(e.target.value, 0.05, 10, DEFAULT_PREFS.propRadius);
    const lbl = pop.querySelector('#snap-pop-radius-val');
    if (lbl) lbl.textContent = state.propRadius.toFixed(2);
    savePrefs();
    applySnapToEngine();
  });

  pop.querySelectorAll('[data-snap-falloff]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const f = btn.dataset.snapFalloff;
      if (!VALID_FALLOFFS.has(f)) return;
      state.propFalloff = f;
      savePrefs();
      applySnapToEngine();
      renderPopover();
    });
  });

  pop.querySelector('#snap-pop-rot')?.addEventListener('change', (e) => {
    state.rotStepDeg = Math.round(clamp(e.target.value, 1, 90, DEFAULT_PREFS.rotStepDeg));
    savePrefs();
    applySnapToEngine();
  });

  pop.querySelector('#snap-pop-scale')?.addEventListener('change', (e) => {
    state.scaleStep = clamp(e.target.value, 0.01, 2, DEFAULT_PREFS.scaleStep);
    savePrefs();
    applySnapToEngine();
  });

  syncAllRanges(pop);
}

function positionPopover() {
  const pop = dom.snapPopover;
  const btn = dom.btnSnapCircle;
  if (!pop || !btn) return;
  const r = btn.getBoundingClientRect();
  if (r.width > 0) {
    const popW = pop.offsetWidth || 256;
    const preferRight = r.left > window.innerWidth * 0.5;
    const rawLeft = preferRight ? r.right - popW : r.left;
    const left = Math.max(8, Math.min(window.innerWidth - popW - 8, rawLeft));
    pop.style.left = `${Math.round(left)}px`;
    if (r.bottom > 0) {
      pop.style.top = `${Math.round(r.bottom + 6)}px`;
    }
  }
}

export function closeSnapPopover() {
  state.popoverOpen = false;
  if (dom.snapPopover) dom.snapPopover.hidden = true;
  syncButtonUI();
}

export function toggleSnapPopover() {
  const pop = dom.snapPopover;
  if (!pop) return;
  if (state.popoverOpen) {
    closeSnapPopover();
    return;
  }
  closeAnnotatePopover();
  closeShadingPopover();
  state.popoverOpen = true;
  renderPopover();
  pop.hidden = false;
  positionPopover();
  syncButtonUI();
}

function toggleSnapActive() {
  state.enabled = !state.enabled;
  savePrefs();
  applySnapToEngine();
  if (state.popoverOpen) renderPopover();
}

export function initSnapPopover() {
  loadPrefs();
  applySnapToEngine();

  if (_bound) return;
  _bound = true;

  if (dom.btnSnapCircle) {
    dom.btnSnapCircle.addEventListener('click', (e) => {
      e.stopPropagation();
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const isDoubleTap = _lastTapAt > 0 && now - _lastTapAt <= DOUBLE_TAP_MS;
      if (isDoubleTap) {
        _lastTapAt = 0;
        if (_singleTimer) {
          clearTimeout(_singleTimer);
          _singleTimer = null;
        }
        toggleSnapPopover();
        return;
      }
      _lastTapAt = now;
      if (_singleTimer) clearTimeout(_singleTimer);
      _singleTimer = setTimeout(() => {
        _singleTimer = null;
        toggleSnapActive();
      }, 220);
    });
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('pointerdown', (e) => {
      if (!state.popoverOpen) return;
      const t = e.target;
      if (dom.snapPopover?.contains?.(t)) return;
      if (dom.btnSnapCircle?.contains?.(t)) return;
      closeSnapPopover();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && state.popoverOpen) {
        closeSnapPopover();
      }
    });
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('resize', () => {
      if (state.popoverOpen) positionPopover();
    });
    window.addEventListener('made3d:app-mode-change', () => {
      closeSnapPopover();
      syncButtonUI();
    });
    window.addEventListener('made3d:shading-popover-open', () => {
      closeSnapPopover();
    });
  }
}
