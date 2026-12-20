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
  propFalloff: 'smooth', // 'smooth' | 'sphere' | 'root' | 'inverse_square' | 'sharp' | 'linear' | 'constant' | 'random'
  propConnectedOnly: false,
};

const VALID_TARGETS = new Set(['grid', 'ground', 'vertex', 'edge', 'midpoint', 'face', 'origin']);
const VALID_FALLOFFS = new Set([
  'smooth',
  'sphere',
  'root',
  'inverse_square',
  'sharp',
  'linear',
  'constant',
  'random',
]);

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
  { id: 'smooth', label: 'Suave', title: 'Transición suave (Smooth)' },
  { id: 'sphere', label: 'Esfera', title: 'Curva esférica abombada (Sphere)' },
  { id: 'root', label: 'Raíz', title: 'Curva de raíz cuadrada (Root)' },
  { id: 'inverse_square', label: 'Cuad. inv.', title: 'Caída cuadrática inversa (Inverse Square)' },
  { id: 'sharp', label: 'Aguda', title: 'Pico pronunciado (Sharp)' },
  { id: 'linear', label: 'Lineal', title: 'Pendiente recta uniforme (Linear)' },
  { id: 'constant', label: 'Plana', title: 'Misma fuerza en todo el radio (Constant)' },
  { id: 'random', label: 'Azar', title: 'Desplazamiento orgánico aleatorio (Random)' },
];

const FALLOFF_LABELS = Object.fromEntries(FALLOFF_ITEMS.map((it) => [it.id, it.label]));

const state = { ...DEFAULT_PREFS, popoverOpen: false, propPopoverOpen: false };

const DOUBLE_TAP_MS = 340;
let _lastSnapTapAt = 0;
let _singleSnapTimer = null;
let _lastPropTapAt = 0;
let _singlePropTimer = null;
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
    if (typeof p.propConnectedOnly === 'boolean') state.propConnectedOnly = p.propConnectedOnly;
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
        propConnectedOnly: state.propConnectedOnly,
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
    propConnectedOnly: Boolean(state.propConnectedOnly),
  };
}

export function applySnapToEngine() {
  viewport.snapOn = Boolean(state.enabled);
  const propCfg = {
    enabled: state.propEnabled,
    radius: state.propRadius,
    falloff: state.propFalloff,
    connectedOnly: state.propConnectedOnly,
  };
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
    viewport.gizmo.setProportional?.(propCfg);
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
    edit.editor.setProportional?.(propCfg);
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

export function syncProportionalFromEngine(cfg) {
  if (!cfg || typeof cfg !== 'object') return;
  let changed = false;
  if (typeof cfg.enabled === 'boolean' && cfg.enabled !== state.propEnabled) {
    state.propEnabled = cfg.enabled;
    changed = true;
  }
  if (Number.isFinite(Number(cfg.radius))) {
    const r = clamp(cfg.radius, 0.05, 10, state.propRadius);
    if (Math.abs(r - state.propRadius) > 1e-4) {
      state.propRadius = r;
      changed = true;
    }
  }
  if (VALID_FALLOFFS.has(cfg.falloff) && cfg.falloff !== state.propFalloff) {
    state.propFalloff = cfg.falloff;
    changed = true;
  }
  if (typeof cfg.connectedOnly === 'boolean' && cfg.connectedOnly !== state.propConnectedOnly) {
    state.propConnectedOnly = cfg.connectedOnly;
    changed = true;
  }
  if (!changed) return;
  savePrefs();
  syncButtonUI();
  if (state.propPopoverOpen) {
    const slider = dom.propPopover?.querySelector('#prop-pop-radius');
    const lbl = dom.propPopover?.querySelector('#prop-pop-radius-val');
    if (slider) slider.value = String(state.propRadius);
    if (lbl) lbl.textContent = state.propRadius.toFixed(2);
    if (dom.propPopover) syncAllRanges(dom.propPopover);
  }
  markViewportDirty(2);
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
  if (btn) {
    btn.classList.toggle('is-active', Boolean(state.enabled));
    btn.classList.remove('is-prop-only');
    btn.classList.toggle('has-open-pop', state.popoverOpen);
    btn.setAttribute('aria-pressed', state.enabled ? 'true' : 'false');
    btn.setAttribute('aria-expanded', state.popoverOpen ? 'true' : 'false');
  }
  if (dom.snapPropDot) {
    dom.snapPropDot.hidden = true;
  }
  const propBtn = dom.btnPropCircle;
  if (propBtn) {
    propBtn.classList.toggle('is-active', Boolean(state.propEnabled));
    propBtn.classList.toggle('is-prop-only', Boolean(state.propEnabled));
    propBtn.classList.toggle('has-open-pop', state.propPopoverOpen);
    propBtn.setAttribute('aria-pressed', state.propEnabled ? 'true' : 'false');
    propBtn.setAttribute('aria-expanded', state.propPopoverOpen ? 'true' : 'false');
    const modeName = edit.active ? 'Edición' : 'Objeto';
    const falloffLabel = FALLOFF_LABELS[state.propFalloff] || 'Suave';
    propBtn.title = state.propEnabled
      ? `Edición proporcional ACTIVA (${modeName} · ${falloffLabel} · R ${state.propRadius.toFixed(2)}) — O para alternar · 2 toques / clic der. para opciones`
      : 'Edición proporcional (O): mueve suavemente vértices u objetos cercanos · 1 toque activa · 2 toques abre opciones';
  }
}

function renderSnapPopover() {
  const pop = dom.snapPopover;
  if (!pop) return;
  const isEdit = Boolean(edit.active);
  const isGrid = state.target === 'grid';
  const isGround = state.target === 'ground';
  const isFace = state.target === 'face';

  pop.innerHTML = `
    <div class="snap-pop-head">
      <span class="snap-pop-title">Imán (Snap)</span>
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
        : `
          <label class="snap-toggle-row" title="Suelda automáticamente vértices que queden muy juntos al soltar el arrastre">
            <span>Auto-soldar al soltar</span>
            <input type="checkbox" id="snap-pop-automerge" ${state.autoMerge ? 'checked' : ''} />
          </label>
          <div class="snap-field-row">
            <span class="snap-field-label">Dist. soldar</span>
            <input type="number" id="snap-pop-mergedist" class="num-mini" min="0.002" max="0.5" step="0.01" value="${state.mergeDist}" />
          </div>
        `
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
      renderSnapPopover();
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

function renderPropPopover() {
  const pop = dom.propPopover;
  if (!pop) return;
  const isEdit = Boolean(edit.active);

  pop.innerHTML = `
    <div class="snap-pop-head">
      <span class="snap-pop-title">Edición proporcional</span>
      <button type="button" class="flyout-close-btn" data-prop-close aria-label="Cerrar">×</button>
    </div>

    <label class="snap-toggle-row" title="Atajo: tecla O">
      <span>Activar (O)</span>
      <input type="checkbox" id="prop-pop-enabled" ${state.propEnabled ? 'checked' : ''} />
    </label>

    <div class="snap-field-row">
      <span class="snap-field-label">Radio</span>
      <input type="range" id="prop-pop-radius" min="0.05" max="5" step="0.05" value="${Math.min(5, state.propRadius)}" />
      <span class="snap-field-val" id="prop-pop-radius-val">${state.propRadius.toFixed(2)}</span>
    </div>

    <div class="snap-sec-label">Curva de caída (Falloff)</div>
    <div class="snap-target-grid">
      ${FALLOFF_ITEMS.map(
        (it) => `<button type="button" class="snap-chip-btn ${state.propFalloff === it.id ? 'is-active' : ''}" data-prop-falloff="${it.id}" title="${it.title}">${it.label}</button>`
      ).join('')}
    </div>

    ${
      isEdit
        ? `<label class="snap-toggle-row" title="Solo afecta vértices unidos por aristas (evita arrastrar partes separadas o cercanas sin conexión)">
            <span>Solo conectados</span>
            <input type="checkbox" id="prop-pop-connected" ${state.propConnectedOnly ? 'checked' : ''} />
          </label>`
        : ''
    }

    <div class="snap-pop-divider"></div>
    <div class="snap-hint-row">
      Al mover, rotar o escalar, arrastra suavemente ${isEdit ? 'vértices' : 'objetos'} cercanos dentro del radio. Usa la <strong>rueda</strong> al arrastrar para cambiar el radio.
    </div>
  `;

  pop.querySelector('[data-prop-close]')?.addEventListener('click', closePropPopover);

  pop.querySelector('#prop-pop-enabled')?.addEventListener('change', (e) => {
    state.propEnabled = Boolean(e.target.checked);
    savePrefs();
    applySnapToEngine();
    markViewportDirty(2);
    setStatus(state.propEnabled ? 'Edición proporcional activada (O).' : 'Edición proporcional desactivada.');
  });

  pop.querySelector('#prop-pop-radius')?.addEventListener('input', (e) => {
    state.propRadius = clamp(e.target.value, 0.05, 10, DEFAULT_PREFS.propRadius);
    const lbl = pop.querySelector('#prop-pop-radius-val');
    if (lbl) lbl.textContent = state.propRadius.toFixed(2);
    savePrefs();
    applySnapToEngine();
    markViewportDirty(2);
  });

  pop.querySelectorAll('[data-prop-falloff]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const f = btn.dataset.propFalloff;
      if (!VALID_FALLOFFS.has(f)) return;
      state.propFalloff = f;
      savePrefs();
      applySnapToEngine();
      renderPropPopover();
      markViewportDirty(2);
    });
  });

  pop.querySelector('#prop-pop-connected')?.addEventListener('change', (e) => {
    state.propConnectedOnly = Boolean(e.target.checked);
    savePrefs();
    applySnapToEngine();
    markViewportDirty(2);
  });

  syncAllRanges(pop);
}

function positionBelow(pop, btn) {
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

export function closePropPopover() {
  state.propPopoverOpen = false;
  if (dom.propPopover) dom.propPopover.hidden = true;
  syncButtonUI();
}

export function toggleSnapPopover() {
  const pop = dom.snapPopover;
  if (!pop) return;
  if (state.popoverOpen) {
    closeSnapPopover();
    return;
  }
  closePropPopover();
  closeAnnotatePopover();
  closeShadingPopover();
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('made3d:close-mode-subbar'));
  state.popoverOpen = true;
  renderSnapPopover();
  pop.hidden = false;
  positionBelow(pop, dom.btnSnapCircle);
  syncButtonUI();
}

export function togglePropPopover() {
  const pop = dom.propPopover;
  if (!pop) return;
  if (state.propPopoverOpen) {
    closePropPopover();
    return;
  }
  closeSnapPopover();
  closeAnnotatePopover();
  closeShadingPopover();
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('made3d:close-mode-subbar'));
  state.propPopoverOpen = true;
  renderPropPopover();
  pop.hidden = false;
  positionBelow(pop, dom.btnPropCircle);
  syncButtonUI();
}

function toggleSnapActive() {
  state.enabled = !state.enabled;
  savePrefs();
  applySnapToEngine();
  if (state.popoverOpen) renderSnapPopover();
  setStatus(state.enabled ? 'Imán (Snap) activado.' : 'Imán (Snap) desactivado.');
}

export function toggleProportionalEditing() {
  state.propEnabled = !state.propEnabled;
  savePrefs();
  applySnapToEngine();
  if (state.propPopoverOpen) renderPropPopover();
  markViewportDirty(2);
  setStatus(
    state.propEnabled
      ? `Edición proporcional activada (${FALLOFF_LABELS[state.propFalloff] || 'Suave'} · R ${state.propRadius.toFixed(2)}).`
      : 'Edición proporcional desactivada.'
  );
  return state.propEnabled;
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
      const isDoubleTap = _lastSnapTapAt > 0 && now - _lastSnapTapAt <= DOUBLE_TAP_MS;
      if (isDoubleTap) {
        _lastSnapTapAt = 0;
        if (_singleSnapTimer) {
          clearTimeout(_singleSnapTimer);
          _singleSnapTimer = null;
        }
        toggleSnapPopover();
        return;
      }
      _lastSnapTapAt = now;
      if (_singleSnapTimer) clearTimeout(_singleSnapTimer);
      _singleSnapTimer = setTimeout(() => {
        _singleSnapTimer = null;
        toggleSnapActive();
      }, 220);
    });
    dom.btnSnapCircle.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      toggleSnapPopover();
    });
  }

  if (dom.btnPropCircle) {
    dom.btnPropCircle.addEventListener('click', (e) => {
      e.stopPropagation();
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const isDoubleTap = _lastPropTapAt > 0 && now - _lastPropTapAt <= DOUBLE_TAP_MS;
      if (isDoubleTap) {
        _lastPropTapAt = 0;
        if (_singlePropTimer) {
          clearTimeout(_singlePropTimer);
          _singlePropTimer = null;
        }
        togglePropPopover();
        return;
      }
      _lastPropTapAt = now;
      if (_singlePropTimer) clearTimeout(_singlePropTimer);
      _singlePropTimer = setTimeout(() => {
        _singlePropTimer = null;
        toggleProportionalEditing();
      }, 220);
    });
    dom.btnPropCircle.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      togglePropPopover();
    });
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('pointerdown', (e) => {
      const t = e.target;
      if (state.popoverOpen && !dom.snapPopover?.contains?.(t) && !dom.btnSnapCircle?.contains?.(t)) {
        closeSnapPopover();
      }
      if (state.propPopoverOpen && !dom.propPopover?.contains?.(t) && !dom.btnPropCircle?.contains?.(t)) {
        closePropPopover();
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (state.popoverOpen) closeSnapPopover();
        if (state.propPopoverOpen) closePropPopover();
      }
    });
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('resize', () => {
      if (state.popoverOpen) positionBelow(dom.snapPopover, dom.btnSnapCircle);
      if (state.propPopoverOpen) positionBelow(dom.propPopover, dom.btnPropCircle);
    });
    window.addEventListener('made3d:app-mode-change', () => {
      closeSnapPopover();
      closePropPopover();
      syncButtonUI();
    });
    window.addEventListener('made3d:shading-popover-open', () => {
      closeSnapPopover();
      closePropPopover();
    });
  }
}
