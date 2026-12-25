import {
  MODIFIER_CATEGORIES,
  MODIFIER_DEFS,
  getMeshModifiers,
  addMeshModifier,
  removeMeshModifier,
  moveMeshModifier,
  moveMeshModifierTo,
  renameMeshModifier,
  resetMeshModifier,
  setMeshModifierFlag,
  duplicateMeshModifier,
  updateMeshModifier,
  applyMeshModifier,
  applyAllMeshModifiers,
  cutMeshHalfForMirror,
  isSubsurfSupported,
  snapshotMeshModelingState,
  hasModelingStateChanged,
  registerModifierObjectResolver,
} from '../../../src/modules/modeling.js';
import { setStatus } from '../../dom.js';
import { viewport, sceneStore, edit } from '../../store.js';
import { history } from '../../history.js';
import { markViewportDirty } from '../../viewport.js';
import { syncAllRanges, syncRangeVisual } from '../rangeControls.js';

function resolveModifierSceneObject(targetId) {
  if (!targetId) return null;
  const idStr = String(targetId);
  const list = Array.isArray(sceneStore.userObjects) ? sceneStore.userObjects : [];
  for (const obj of list) {
    if (obj && String(obj.id) === idStr) return obj;
  }
  let found = null;
  if (viewport.scene && typeof viewport.scene.traverse === 'function') {
    viewport.scene.traverse((node) => {
      if (!found && node && String(node.id) === idStr) found = node;
    });
  }
  return found;
}

registerModifierObjectResolver(resolveModifierSceneObject);

let _bound = false;
let _pickerOpen = false;
let _pickerQuery = '';
let _openMenuId = null;
let _renamingId = null;
let _onChanged = null;

// Clean Blender-style outline SVG icons (16x16 viewBox)
const MOD_ICONS = {
  // Header control icons
  cage: '<path d="M12 4L4 20h16L12 4z"/><circle cx="12" cy="4" r="1.5" fill="currentColor"/><circle cx="4" cy="20" r="1.5" fill="currentColor"/><circle cx="20" cy="20" r="1.5" fill="currentColor"/>',
  edit: '<rect x="5" y="5" width="14" height="14" rx="1"/><circle cx="5" cy="5" r="2" fill="currentColor"/><circle cx="19" cy="5" r="2" fill="currentColor"/><circle cx="5" cy="19" r="2" fill="currentColor"/><circle cx="19" cy="19" r="2" fill="currentColor"/>',
  viewport: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  render: '<path d="M4 8h3l2-2h6l2 2h3a1 1 0 0 1 1 1v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a1 1 0 0 1 2-1z"/><circle cx="12" cy="13.5" r="3.5"/>',
  // Modifier type icons
  weightedNormal: '<path d="M12 3v18M5 10l7-7 7 7M4 21h16"/>',
  array: '<rect x="3" y="6" width="6" height="12" rx="1"/><rect x="10" y="6" width="5" height="12" rx="1" opacity="0.7"/><rect x="16" y="6" width="5" height="12" rx="1" opacity="0.45"/>',
  bevel: '<path d="M4 19V9l5-5h11v15H4z"/><path d="M4 9l5-5"/>',
  decimate: '<polygon points="12 3 21 9 18 20 6 20 3 9"/><path d="M12 3v17M3 9h18"/>',
  edgeSplit: '<path d="M4 12h6M14 12h6M12 4v16"/>',
  mirror: '<path d="M12 3v18" stroke-dasharray="2 2"/><polygon points="4 6 10 9 10 15 4 18"/><polygon points="20 6 14 9 14 15 20 18" opacity="0.65"/>',
  remesh: '<rect x="4" y="4" width="7" height="7"/><rect x="13" y="4" width="7" height="7"/><rect x="4" y="13" width="7" height="7"/><rect x="13" y="13" width="7" height="7"/>',
  screw: '<path d="M12 3v18M7 6c4 0 10 1 10 3s-10 2-10 4 10 2 10 4-6 3-10 3"/>',
  skin: '<circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="12" cy="12" r="3"/><path d="M8 16l2.5-2.5M13.5 10.5L16 8"/>',
  solidify: '<path d="M4 7l8-3 8 3v10l-8 3-8-3V7z"/><path d="M4 7l8 3 8-3M12 10v10"/>',
  subsurf: '<rect x="4" y="4" width="16" height="16" rx="6"/><circle cx="12" cy="12" r="4"/>',
  triangulate: '<polygon points="12 3 21 19 3 19"/><path d="M12 3v16"/>',
  wireframe: '<rect x="4" y="4" width="16" height="16"/><path d="M4 12h16M12 4v16M4 4l16 16"/>',
  cast: '<circle cx="12" cy="12" r="8"/><rect x="7" y="7" width="10" height="10" stroke-dasharray="2 2"/>',
  displace: '<path d="M3 16l4-6 4 4 4-8 6 10"/><path d="M3 19h18"/>',
  lattice: '<rect x="4" y="4" width="16" height="16"/><path d="M4 9.5h16M4 14.5h16M9.5 4v16M14.5 4v16"/>',
  shrinkwrap: '<circle cx="12" cy="12" r="5"/><path d="M4 12a8 8 0 0 1 8-8M20 12a8 8 0 0 1-8 8M12 20a8 8 0 0 1-8-8M12 4a8 8 0 0 1 8 8" stroke-dasharray="2 2"/>',
  simpleDeform: '<path d="M7 4h10l-2 16H9L7 4z"/>',
  smooth: '<path d="M4 16c3-8 13-8 16 0"/>',
  wave: '<path d="M2 12c2.5-6 5.5-6 8 0s5.5 6 8 0 3.5-4 4-2"/>',
  boolean: '<circle cx="9.5" cy="12" r="5.5"/><circle cx="14.5" cy="12" r="5.5"/>',
  build: '<rect x="3" y="13" width="6" height="6"/><rect x="11" y="13" width="6" height="6"/><rect x="7" y="5" width="6" height="6" stroke-dasharray="2 2"/>',
  mask: '<path d="M4 5h16v14H4z"/><path d="M4 5l16 14M20 5L4 19" stroke-dasharray="2 2"/>',
  multires: '<rect x="3" y="3" width="18" height="18" rx="4"/><rect x="7" y="7" width="10" height="10" rx="2"/><circle cx="12" cy="12" r="2"/>',
};

function svgIcon(name, cls = 'mod-svg') {
  const path = MOD_ICONS[name] || MOD_ICONS.subsurf;
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
}

function getTargetMesh() {
  const sel = edit.active && edit.editor?.mesh ? edit.editor.mesh : sceneStore.selected;
  return sel && isSubsurfSupported(sel) ? sel : null;
}

function pushHistoryIfChanged(mesh, beforeState, label) {
  if (!beforeState) return;
  const afterState = snapshotMeshModelingState(mesh);
  if (hasModelingStateChanged(beforeState, afterState)) {
    history.push({
      type: 'meshEdit',
      mesh,
      beforeState,
      afterState,
      label,
    });
  }
}

function notifyChanged(mesh, { syncUI = true } = {}) {
  if (mesh) history._hooks.onProjectDirty?.();
  if (edit.active && edit.editor?.mesh === mesh) {
    edit.editor._dirtyOverlay = true;
  }
  markViewportDirty(4);
  if (syncUI) {
    syncModifiersInspectorUI(sceneStore.selected);
  }
  _onChanged?.();
}

// ---------- Blender UI Primitives ----------

function makeRangeRow(labelText, value, min, max, step, fmt, onInput, onCommit) {
  const row = document.createElement('div');
  row.className = 'mod-prop-row';
  const lbl = document.createElement('label');
  lbl.className = 'mod-prop-label';
  lbl.textContent = labelText;

  const ctrl = document.createElement('div');
  ctrl.className = 'mod-prop-slider';
  const range = document.createElement('input');
  range.type = 'range';
  range.min = String(min);
  range.max = String(max);
  range.step = String(step);
  range.value = String(value);
  const valSpan = document.createElement('span');
  valSpan.className = 'mod-prop-val';
  valSpan.textContent = fmt(value);

  range.addEventListener('input', () => {
    const v = Number(range.value);
    valSpan.textContent = fmt(v);
    syncRangeVisual(range);
    onInput(v);
  });
  range.addEventListener('change', () => onCommit?.(Number(range.value)));

  ctrl.append(range, valSpan);
  row.append(lbl, ctrl);
  return row;
}

function makeSegmentedRow(labelText, current, options, onChange) {
  const row = document.createElement('div');
  row.className = 'mod-prop-row';
  const lbl = document.createElement('span');
  lbl.className = 'mod-prop-label';
  lbl.textContent = labelText;
  const grp = document.createElement('div');
  grp.className = 'mod-seg-group';
  for (const [val, txt] of options) {
    const b = document.createElement('button');
    b.type = 'button';
    const active = String(current) === String(val);
    b.className = `mod-seg-btn${active ? ' is-on' : ''}`;
    b.textContent = txt;
    b.setAttribute('aria-pressed', active ? 'true' : 'false');
    b.addEventListener('click', () => onChange(val));
    grp.appendChild(b);
  }
  row.append(lbl, grp);
  return row;
}

function makeSelectRow(labelText, current, options, onChange) {
  const row = document.createElement('div');
  row.className = 'mod-prop-row';
  const lbl = document.createElement('label');
  lbl.className = 'mod-prop-label';
  lbl.textContent = labelText;
  const sel = document.createElement('select');
  sel.className = 'input-select mod-prop-select';
  for (const [val, txt] of options) {
    const opt = document.createElement('option');
    opt.value = String(val);
    opt.textContent = txt;
    if (String(current) === String(val)) opt.selected = true;
    sel.appendChild(opt);
  }
  sel.addEventListener('change', () => onChange(sel.value));
  row.append(lbl, sel);
  return row;
}

function makeObjectSelectRow(labelText, currentId, excludeMesh, onChange, { meshesOnly = false } = {}) {
  const list = Array.isArray(sceneStore.userObjects) ? sceneStore.userObjects : [];
  const options = [['', '(Ninguno / Origen)']];
  for (const obj of list) {
    if (!obj || obj === excludeMesh) continue;
    if (meshesOnly && !obj.isMesh) continue;
    const label = obj.name || obj.type || `Objeto ${obj.id}`;
    options.push([String(obj.id), label]);
  }
  return makeSelectRow(labelText, currentId || '', options, onChange);
}

function makeCheckRow(labelText, checked, onChange) {
  const row = document.createElement('div');
  row.className = 'mod-prop-row is-check';
  const lbl = document.createElement('label');
  lbl.className = 'check-row mod-check';
  const chk = document.createElement('input');
  chk.type = 'checkbox';
  chk.checked = Boolean(checked);
  chk.addEventListener('change', () => onChange(chk.checked));
  lbl.append(chk, ` ${labelText}`);
  row.appendChild(lbl);
  return row;
}

function makeAxisToggles(labelText, values, onToggle) {
  const row = document.createElement('div');
  row.className = 'mod-prop-row';
  const lbl = document.createElement('span');
  lbl.className = 'mod-prop-label';
  lbl.textContent = labelText;
  const grp = document.createElement('div');
  grp.className = 'mod-seg-group is-axes';
  for (const axis of ['X', 'Y', 'Z']) {
    const btn = document.createElement('button');
    btn.type = 'button';
    const isOn = Boolean(values[axis]);
    btn.className = `mod-seg-btn mod-axis-btn${isOn ? ' is-on' : ''}`;
    btn.textContent = axis;
    btn.setAttribute('aria-pressed', isOn ? 'true' : 'false');
    btn.addEventListener('click', () => onToggle(axis, !values[axis]));
    grp.appendChild(btn);
  }
  row.append(lbl, grp);
  return row;
}

function makeSubPanel(title, { open = false, toggleChecked = null, onToggle = null } = {}) {
  const det = document.createElement('details');
  det.className = 'mod-subpanel';
  det.open = Boolean(open);
  const sum = document.createElement('summary');
  sum.className = 'mod-subpanel-summary';
  if (toggleChecked !== null && onToggle) {
    const chk = document.createElement('input');
    chk.type = 'checkbox';
    chk.checked = Boolean(toggleChecked);
    chk.className = 'mod-subpanel-chk';
    chk.addEventListener('click', (e) => e.stopPropagation());
    chk.addEventListener('change', () => onToggle(chk.checked));
    sum.appendChild(chk);
  }
  const sp = document.createElement('span');
  sp.textContent = title;
  sum.appendChild(sp);
  const content = document.createElement('div');
  content.className = 'mod-subpanel-body';
  det.append(sum, content);
  return { el: det, body: content };
}

function makeStepperRow(labelText, value, min, max, onChange) {
  const row = document.createElement('div');
  row.className = 'mod-prop-row';
  const lbl = document.createElement('span');
  lbl.className = 'mod-prop-label';
  lbl.textContent = labelText;
  const stepper = document.createElement('div');
  stepper.className = 'subsurf-stepper mod-stepper';
  const dec = document.createElement('button');
  dec.type = 'button';
  dec.className = 'stepper-btn';
  dec.textContent = '−';
  dec.disabled = value <= min;
  const val = document.createElement('span');
  val.className = 'stepper-value';
  val.textContent = String(value);
  const inc = document.createElement('button');
  inc.type = 'button';
  inc.className = 'stepper-btn';
  inc.textContent = '+';
  inc.disabled = value >= max;
  dec.addEventListener('click', () => onChange(Math.max(min, value - 1)));
  inc.addEventListener('click', () => onChange(Math.min(max, value + 1)));
  stepper.append(dec, val, inc);
  row.append(lbl, stepper);
  return row;
}

// ---------- Per-Modifier Blender Bodies ----------

function buildModifierBody(body, mesh, mod) {
  const p = mod.params || {};
  let gestureBefore = null;
  const startGesture = () => {
    if (!gestureBefore) gestureBefore = snapshotMeshModelingState(mesh);
  };
  const livePatch = (patch) => {
    startGesture();
    updateMeshModifier(mesh, mod.id, patch, { sync: true });
    notifyChanged(mesh, { syncUI: false });
  };
  const commitPatch = (label) => {
    pushHistoryIfChanged(mesh, gestureBefore, label || `Ajustar ${mod.name}`);
    gestureBefore = null;
    notifyChanged(mesh, { syncUI: false });
  };
  const instantPatch = (patch, label) => {
    const before = snapshotMeshModelingState(mesh);
    updateMeshModifier(mesh, mod.id, patch, { sync: true });
    pushHistoryIfChanged(mesh, before, label || `Ajustar ${mod.name}`);
    notifyChanged(mesh, { syncUI: true });
  };

  switch (mod.type) {
    case 'subsurf': {
      body.append(
        makeSegmentedRow('Algoritmo', p.algorithm || 'catmullClark', [['catmullClark', 'Catmull-Clark'], ['simple', 'Simple']], (v) => instantPatch({ algorithm: v })),
        makeStepperRow('Niveles vista', p.level | 0, 0, 3, (v) => instantPatch({ level: v }, 'Nivel de subdivisión')),
        makeStepperRow('Procesar (Render)', p.renderLevel ?? 2, 0, 3, (v) => instantPatch({ renderLevel: v }, 'Nivel de render')),
        makeRangeRow('Suavidad', Math.round((p.smoothness ?? 1) * 100), 1, 100, 1, (v) => `${Math.round(v)}%`, (v) => livePatch({ smoothness: v / 100 }), () => commitPatch()),
        makeCheckRow('Usar pliegues (Crease)', p.useCreases !== false, (c) => instantPatch({ useCreases: c })),
        makeCheckRow('Sombreado suave', p.smoothShading !== false, (c) => instantPatch({ smoothShading: c }))
      );
      const adv = makeSubPanel('Avanzado');
      adv.body.append(
        makeSelectRow('Suavizado bordes', p.boundarySmooth || 'all', [['all', 'Todos'], ['keepCorners', 'Conservar esquinas']], (v) => instantPatch({ boundarySmooth: v })),
        makeCheckRow('Pantalla óptima (aristas base)', Boolean(p.optimalDisplay), (c) => instantPatch({ optimalDisplay: c }))
      );
      body.appendChild(adv.el);
      break;
    }

    case 'multires': {
      body.append(
        makeStepperRow('Niveles vista', p.level | 0, 0, 3, (v) => instantPatch({ level: v }, 'Nivel de multiresolución')),
        makeStepperRow('Esculpir', p.sculptLevel ?? (p.level | 0), 0, 3, (v) => instantPatch({ sculptLevel: v })),
        makeStepperRow('Procesar (Render)', p.renderLevel ?? 2, 0, 3, (v) => instantPatch({ renderLevel: v })),
        makeRangeRow('Suavidad', Math.round((p.smoothness ?? 1) * 100), 1, 100, 1, (v) => `${Math.round(v)}%`, (v) => livePatch({ smoothness: v / 100 }), () => commitPatch()),
        makeCheckRow('Usar pliegues (Crease)', p.useCreases !== false, (c) => instantPatch({ useCreases: c })),
        makeCheckRow('Sombreado suave', p.smoothShading !== false, (c) => instantPatch({ smoothShading: c }))
      );
      const adv = makeSubPanel('Avanzado');
      adv.body.append(
        makeSelectRow('Suavizado bordes', p.boundarySmooth || 'all', [['all', 'Todos'], ['keepCorners', 'Conservar esquinas']], (v) => instantPatch({ boundarySmooth: v }))
      );
      body.appendChild(adv.el);
      break;
    }

    case 'boolean': {
      body.append(
        makeSegmentedRow('Operación', p.operation || 'difference', [['difference', 'Restar'], ['union', 'Unir'], ['intersect', 'Intersectar']], (v) => instantPatch({ operation: v })),
        makeObjectSelectRow('Objeto cortador', p.targetObject, mesh, (v) => instantPatch({ targetObject: v }), { meshesOnly: true })
      );
      if (!p.targetObject) {
        const fb = makeSubPanel('Cortador rápido (sin objeto)', { open: true });
        fb.body.append(
          makeRangeRow('Tamaño', Number(p.cutterSize ?? 0.85), 0.1, 4, 0.05, (v) => v.toFixed(2), (v) => livePatch({ cutterSize: v }), () => commitPatch()),
          makeRangeRow('Offset X', Number(p.offsetX ?? 0.35), -3, 3, 0.05, (v) => v.toFixed(2), (v) => livePatch({ offsetX: v }), () => commitPatch()),
          makeRangeRow('Offset Y', Number(p.offsetY ?? 0.2), -3, 3, 0.05, (v) => v.toFixed(2), (v) => livePatch({ offsetY: v }), () => commitPatch()),
          makeRangeRow('Offset Z', Number(p.offsetZ ?? 0), -3, 3, 0.05, (v) => v.toFixed(2), (v) => livePatch({ offsetZ: v }), () => commitPatch())
        );
        body.appendChild(fb.el);
      }
      break;
    }

    case 'build': {
      body.append(
        makeCheckRow('Sincronizar con línea de tiempo', Boolean(p.useTimeline), (c) => instantPatch({ useTimeline: c })),
        p.useTimeline
          ? makeRangeRow('Inicio (seg.)', Number(p.startSec ?? 0), 0, 20, 0.1, (v) => `${v.toFixed(1)}s`, (v) => livePatch({ startSec: v }), () => commitPatch())
          : makeRangeRow('Progreso', Math.round(Number(p.progress ?? 0.65) * 100), 0, 100, 1, (v) => `${Math.round(v)}%`, (v) => livePatch({ progress: v / 100 }), () => commitPatch())
      );
      if (p.useTimeline) {
        body.appendChild(
          makeRangeRow('Duración (seg.)', Number(p.durationSec ?? 3), 0.1, 20, 0.1, (v) => `${v.toFixed(1)}s`, (v) => livePatch({ durationSec: v }), () => commitPatch())
        );
      }
      body.append(
        makeCheckRow('Orden aleatorio', Boolean(p.randomize), (c) => instantPatch({ randomize: c })),
        makeCheckRow('Invertir', Boolean(p.reverse), (c) => instantPatch({ reverse: c }))
      );
      if (p.randomize) {
        body.appendChild(
          makeRangeRow('Semilla', Math.round(Number(p.seed ?? 1)), 0, 99, 1, (v) => `${Math.round(v)}`, (v) => livePatch({ seed: Math.round(v) }), () => commitPatch())
        );
      }
      break;
    }

    case 'mask': {
      const mode = p.mode || 'axis';
      body.append(
        makeSegmentedRow('Modo', mode, [['axis', 'Eje'], ['radius', 'Radio'], ['checker', 'Tablero']], (v) => instantPatch({ mode: v }))
      );
      if (mode === 'axis') {
        body.appendChild(
          makeSegmentedRow('Eje', p.axis || 'y', [['x', 'X'], ['y', 'Y'], ['z', 'Z']], (v) => instantPatch({ axis: v }))
        );
      }
      body.append(
        makeRangeRow('Umbral', Math.round(Number(p.threshold ?? 0.5) * 100), 0, 100, 1, (v) => `${Math.round(v)}%`, (v) => livePatch({ threshold: v / 100 }), () => commitPatch()),
        makeCheckRow('Invertir', Boolean(p.invert), (c) => instantPatch({ invert: c }))
      );
      break;
    }

    case 'mirror': {
      body.append(
        makeAxisToggles('Eje', { X: p.axisX, Y: p.axisY, Z: p.axisZ }, (ax, on) => instantPatch({ [`axis${ax}`]: on })),
        makeAxisToggles('Cortar (Bisect)', { X: Boolean(p.bisectX), Y: Boolean(p.bisectY), Z: Boolean(p.bisectZ) }, (ax, on) => instantPatch({ [`bisect${ax}`]: on })),
        makeAxisToggles('Invertir (Flip)', { X: p.flipX, Y: p.flipY, Z: p.flipZ }, (ax, on) => instantPatch({ [`flip${ax}`]: on })),
        makeSegmentedRow('Centro', p.useWorldOrigin ? 'world' : 'pivot', [['pivot', 'Pivote'], ['world', 'Mundo (0,0,0)']], (v) => instantPatch({ useWorldOrigin: v === 'world' })),
        makeObjectSelectRow('Objeto espejo', p.mirrorObject, mesh, (v) => instantPatch({ mirrorObject: v })),
        makeCheckRow('Pegar en el centro (Clipping)', Boolean(p.clipping), (c) => instantPatch({ clipping: c })),
        makeCheckRow('Fusionar vértices', p.merge !== false, (c) => instantPatch({ merge: c })),
        makeCheckRow('Mostrar recuadro del espejo', p.showMirrorPlane !== false, (c) => {
          const before = snapshotMeshModelingState(mesh);
          updateMeshModifier(mesh, mod.id, { showMirrorPlane: c }, { sync: false });
          pushHistoryIfChanged(mesh, before, c ? 'Mostrar recuadro del espejo' : 'Ocultar recuadro del espejo');
          markViewportDirty();
          history._hooks.onProjectDirty?.();
          syncModifiersInspectorUI(mesh);
        }),
        makeCheckRow('Mostrar toda la malla (editar ambos lados)', Boolean(p.showFullMesh), (c) => {
          const before = snapshotMeshModelingState(mesh);
          updateMeshModifier(mesh, mod.id, { showFullMesh: c }, { sync: false });
          pushHistoryIfChanged(mesh, before, c ? 'Mostrar toda la malla en simetría' : 'Mostrar solo mitad base');
          markViewportDirty();
          history._hooks.onProjectDirty?.();
          syncModifiersInspectorUI(mesh);
        })
      );
      if (p.merge !== false) {
        body.appendChild(
          makeRangeRow('Distancia fusión', Number(p.mergeDistance ?? 0.01), 0.001, 0.25, 0.001, (v) => v.toFixed(3), (v) => livePatch({ mergeDistance: v }), () => commitPatch())
        );
      }

      // Acciones rápidas estilo Blender: borrar mitad y aplicar espejo
      const activeAxis = p.axisX ? 'x' : p.axisY ? 'y' : p.axisZ ? 'z' : 'x';
      const axU = activeAxis.toUpperCase();
      const quickBar = document.createElement('div');
      quickBar.className = 'mod-quick-actions';
      const mkQuickBtn = (label, tip, onClick) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'action-btn mod-seg-btn mod-quick-btn';
        b.textContent = label;
        b.title = tip;
        b.addEventListener('click', onClick);
        return b;
      };
      quickBar.append(
        mkQuickBtn(`Borrar mitad (−${axU})`, `Corta y elimina el lado negativo en el pivote para editar solo +${axU} con simetría viva`, () => {
          const before = snapshotMeshModelingState(mesh);
          if (cutMeshHalfForMirror(mesh, mod.id, activeAxis, false)) {
            if (edit.active && edit.editor?.mesh === mesh) edit.editor.clearSelection?.();
            pushHistoryIfChanged(mesh, before, `Cortar mitad (−${axU})`);
            notifyChanged(mesh, { syncUI: true });
            setStatus(
              edit.active
                ? `Mitad −${axU} borrada: mueve un vértice en +${axU} y el espejo actualiza −${axU} en vivo.`
                : `Mitad −${axU} borrada y reflejada desde +${axU}. Entra a Modo Edición para modelar una mitad y ver la otra moverse en vivo.`
            );
          } else {
            setStatus(`No quedaron caras en +${axU}; prueba borrar +${axU} o mueve la malla al centro.`, true);
          }
        }),
        mkQuickBtn(`Borrar mitad (+${axU})`, `Corta y elimina el lado positivo en el pivote para editar solo −${axU} con simetría viva`, () => {
          const before = snapshotMeshModelingState(mesh);
          if (cutMeshHalfForMirror(mesh, mod.id, activeAxis, true)) {
            if (edit.active && edit.editor?.mesh === mesh) edit.editor.clearSelection?.();
            pushHistoryIfChanged(mesh, before, `Cortar mitad (+${axU})`);
            notifyChanged(mesh, { syncUI: true });
            setStatus(
              edit.active
                ? `Mitad +${axU} borrada: mueve un vértice en −${axU} y el espejo actualiza +${axU} en vivo.`
                : `Mitad +${axU} borrada y reflejada desde −${axU}. Entra a Modo Edición para modelar una mitad y ver la otra moverse en vivo.`
            );
          } else {
            setStatus(`No quedaron caras en −${axU}; prueba borrar −${axU} o mueve la malla al centro.`, true);
          }
        }),
        mkQuickBtn('Aplicar', 'Convierte las dos mitades reflejadas en geometría real', () => {
          const prevWarn = mod._warning || '';
          const before = snapshotMeshModelingState(mesh);
          if (applyMeshModifier(mesh, mod.id)) {
            if (edit.active && edit.editor?.mesh === mesh) edit.editor.clearSelection?.();
            pushHistoryIfChanged(mesh, before, `Aplicar ${mod.name}`);
            notifyChanged(mesh, { syncUI: true });
            if (prevWarn) {
              setStatus(`"${mod.name}" aplicado. Nota: ${prevWarn}`, true);
            } else {
              setStatus(`Modificador "${mod.name}" aplicado en la geometría.`);
            }
          }
        })
      );
      const hint = document.createElement('div');
      hint.className = 'mod-stats-foot';
      hint.textContent = p.showFullMesh
        ? 'Edición en ambos lados activa: toca o selecciona vértices, aristas o caras en cualquiera de las dos mitades para editar simétricamente.'
        : p.mirrorObject
          ? '«Objeto espejo» activo: al mover el objeto o la referencia en Modo Objeto la simetría se actualiza en vivo.'
          : p.useWorldOrigin
            ? 'Modo Mundo (0,0,0): mueve el objeto en Modo Objeto y verás su reflejo moverse en vivo al lado contrario.'
            : 'Pivote: ideal para Modo Edición (usa «Borrar mitad» y mueve vértices). Para mover el objeto entero en Modo Objeto usa «Mundo (0,0,0)» u «Objeto espejo».';
      body.append(quickBar, hint);

      const dataSub = makeSubPanel('Datos (UV)');
      dataSub.body.append(
        makeCheckRow('Espejar U', Boolean(p.mirrorU), (c) => instantPatch({ mirrorU: c })),
        makeCheckRow('Espejar V', Boolean(p.mirrorV), (c) => instantPatch({ mirrorV: c })),
        makeCheckRow('Invertir U', Boolean(p.flipU), (c) => instantPatch({ flipU: c })),
        makeCheckRow('Invertir V', Boolean(p.flipV), (c) => instantPatch({ flipV: c })),
        makeRangeRow('Desplaz. U', Number(p.offsetU ?? 0), -1, 1, 0.05, (v) => v.toFixed(2), (v) => livePatch({ offsetU: v }), () => commitPatch()),
        makeRangeRow('Desplaz. V', Number(p.offsetV ?? 0), -1, 1, 0.05, (v) => v.toFixed(2), (v) => livePatch({ offsetV: v }), () => commitPatch())
      );
      body.appendChild(dataSub.el);
      break;
    }

    case 'solidify': {
      body.append(
        makeSegmentedRow('Modo', p.mode || 'simple', [['simple', 'Simple'], ['complex', 'Complejo']], (v) => instantPatch({ mode: v })),
        makeRangeRow('Grosor', Number(p.thickness ?? 0.08), -0.8, 0.8, 0.01, (v) => v.toFixed(2), (v) => livePatch({ thickness: v }), () => commitPatch()),
        makeRangeRow('Desplazamiento', Number(p.offset ?? -1), -1, 1, 0.05, (v) => v.toFixed(2), (v) => livePatch({ offset: v }), () => commitPatch()),
        makeCheckRow('Grosor uniforme', Boolean(p.evenThickness), (c) => instantPatch({ evenThickness: c })),
        makeCheckRow('Rellenar borde (Rim)', p.fillRim !== false, (c) => instantPatch({ fillRim: c })),
        makeCheckRow('Solo borde', Boolean(p.onlyRim), (c) => instantPatch({ onlyRim: c }))
      );
      const normSub = makeSubPanel('Normales y Pliegues (Crease)');
      normSub.body.append(
        makeCheckRow('Invertir normales', Boolean(p.flipNormals), (c) => instantPatch({ flipNormals: c })),
        makeRangeRow('Pliegue exterior', Number(p.creaseOuter ?? 0), 0, 1, 0.05, (v) => v.toFixed(2), (v) => livePatch({ creaseOuter: v }), () => commitPatch()),
        makeRangeRow('Pliegue interior', Number(p.creaseInner ?? 0), 0, 1, 0.05, (v) => v.toFixed(2), (v) => livePatch({ creaseInner: v }), () => commitPatch()),
        makeRangeRow('Pliegue borde', Number(p.creaseRim ?? 0), 0, 1, 0.05, (v) => v.toFixed(2), (v) => livePatch({ creaseRim: v }), () => commitPatch()),
        makeRangeRow('Limitar picos', Number(p.clamp ?? 0), 0, 2, 0.05, (v) => v.toFixed(2), (v) => livePatch({ clamp: v }), () => commitPatch()),
        makeRangeRow('UV Borde U', Number(p.rimOffsetU ?? 0), -1, 1, 0.05, (v) => v.toFixed(2), (v) => livePatch({ rimOffsetU: v }), () => commitPatch()),
        makeRangeRow('UV Borde V', Number(p.rimOffsetV ?? 0), -1, 1, 0.05, (v) => v.toFixed(2), (v) => livePatch({ rimOffsetV: v }), () => commitPatch())
      );
      body.appendChild(normSub.el);
      break;
    }

    case 'array': {
      body.append(
        makeSegmentedRow('Tipo ajuste', p.fitType || 'fixed', [['fixed', 'Cantidad fija'], ['fitLength', 'Longitud']], (v) => instantPatch({ fitType: v })),
        (p.fitType || 'fixed') === 'fixed'
          ? makeStepperRow('Copias', Math.round(Number(p.count ?? 3)), 1, 24, (v) => instantPatch({ count: v }, 'Copias Matriz'))
          : makeRangeRow('Longitud', Number(p.fitLength ?? 4), 0.2, 20, 0.1, (v) => v.toFixed(1), (v) => livePatch({ fitLength: v }), () => commitPatch())
      );
      const rel = makeSubPanel('Desplazamiento relativo', { open: p.useRelative !== false, toggleChecked: p.useRelative !== false, onToggle: (c) => instantPatch({ useRelative: c }) });
      rel.body.append(
        makeRangeRow('Factor X', Number(p.relativeX ?? 1.15), -3, 3, 0.05, (v) => v.toFixed(2), (v) => livePatch({ relativeX: v }), () => commitPatch()),
        makeRangeRow('Factor Y', Number(p.relativeY ?? 0), -3, 3, 0.05, (v) => v.toFixed(2), (v) => livePatch({ relativeY: v }), () => commitPatch()),
        makeRangeRow('Factor Z', Number(p.relativeZ ?? 0), -3, 3, 0.05, (v) => v.toFixed(2), (v) => livePatch({ relativeZ: v }), () => commitPatch())
      );
      const con = makeSubPanel('Desplazamiento constante', { open: Boolean(p.useConstant), toggleChecked: Boolean(p.useConstant), onToggle: (c) => instantPatch({ useConstant: c }) });
      con.body.append(
        makeRangeRow('Dist. X', Number(p.constantX ?? 0), -5, 5, 0.05, (v) => v.toFixed(2), (v) => livePatch({ constantX: v }), () => commitPatch()),
        makeRangeRow('Dist. Y', Number(p.constantY ?? 0), -5, 5, 0.05, (v) => v.toFixed(2), (v) => livePatch({ constantY: v }), () => commitPatch()),
        makeRangeRow('Dist. Z', Number(p.constantZ ?? 0), -5, 5, 0.05, (v) => v.toFixed(2), (v) => livePatch({ constantZ: v }), () => commitPatch())
      );
      const rot = makeSubPanel('Rotación / Escala por copia', { open: Boolean(p.useRotationOffset), toggleChecked: Boolean(p.useRotationOffset), onToggle: (c) => instantPatch({ useRotationOffset: c }) });
      rot.body.append(
        makeRangeRow('Rot. X', Math.round(Number(p.rotOffsetX ?? 0)), -180, 180, 5, (v) => `${Math.round(v)}°`, (v) => livePatch({ rotOffsetX: v }), () => commitPatch()),
        makeRangeRow('Rot. Y', Math.round(Number(p.rotOffsetY ?? 0)), -180, 180, 5, (v) => `${Math.round(v)}°`, (v) => livePatch({ rotOffsetY: v }), () => commitPatch()),
        makeRangeRow('Rot. Z', Math.round(Number(p.rotOffsetZ ?? 0)), -180, 180, 5, (v) => `${Math.round(v)}°`, (v) => livePatch({ rotOffsetZ: v }), () => commitPatch()),
        makeRangeRow('Escala copia', Number(p.scaleOffset ?? 1), 0.5, 1.5, 0.02, (v) => v.toFixed(2), (v) => livePatch({ scaleOffset: v }), () => commitPatch())
      );
      const objSec = makeSubPanel('Desplazamiento por objeto', { open: Boolean(p.objectOffset) });
      objSec.body.append(
        makeObjectSelectRow('Objeto referencia', p.objectOffset, mesh, (v) => instantPatch({ objectOffset: v }))
      );
      const mrg = makeSubPanel('Fusionar y UVs', { open: Boolean(p.merge || p.mergeFirstLast) });
      mrg.body.append(
        makeCheckRow('Fusionar copias cercanas', Boolean(p.merge), (c) => instantPatch({ merge: c })),
        makeCheckRow('Fusionar primera y última', Boolean(p.mergeFirstLast), (c) => instantPatch({ mergeFirstLast: c })),
        makeRangeRow('Distancia', Number(p.mergeDistance ?? 0.01), 0.001, 0.25, 0.001, (v) => v.toFixed(3), (v) => livePatch({ mergeDistance: v }), () => commitPatch()),
        makeRangeRow('UV U', Number(p.offsetU ?? 0), -1, 1, 0.05, (v) => v.toFixed(2), (v) => livePatch({ offsetU: v }), () => commitPatch()),
        makeRangeRow('UV V', Number(p.offsetV ?? 0), -1, 1, 0.05, (v) => v.toFixed(2), (v) => livePatch({ offsetV: v }), () => commitPatch())
      );
      body.append(rel.el, con.el, rot.el, objSec.el, mrg.el);
      break;
    }

    case 'bevel': {
      body.append(
        makeSegmentedRow('Afectar', p.affect || 'edges', [['edges', 'Aristas'], ['vertices', 'Vértices']], (v) => instantPatch({ affect: v })),
        makeSelectRow('Tipo ancho', p.offsetType || 'offset', [['offset', 'Desplazamiento'], ['width', 'Ancho'], ['percent', 'Porcentaje']], (v) => instantPatch({ offsetType: v })),
        makeRangeRow('Cantidad', Number(p.amount ?? 0.05), 0.005, 0.6, 0.005, (v) => v.toFixed(3), (v) => livePatch({ amount: v }), () => commitPatch()),
        makeStepperRow('Segmentos', Math.round(Number(p.segments ?? 1)), 1, 4, (v) => instantPatch({ segments: v })),
        makeSegmentedRow('Límite', p.limitMethod || 'angle', [['angle', 'Ángulo'], ['crease', 'Pliegue'], ['none', 'Ninguno']], (v) => instantPatch({ limitMethod: v }))
      );
      if ((p.limitMethod || 'angle') === 'angle') {
        body.appendChild(
          makeRangeRow('Ángulo', Math.round(Number(p.angleLimit ?? 30)), 0, 180, 1, (v) => `${Math.round(v)}°`, (v) => livePatch({ angleLimit: v }), () => commitPatch())
        );
      }
      const shp = makeSubPanel('Perfil y Sombreado');
      shp.body.append(
        makeRangeRow('Forma (Profile)', Number(p.profile ?? 0.5), 0.05, 1, 0.05, (v) => v.toFixed(2), (v) => livePatch({ profile: v }), () => commitPatch()),
        makeCheckRow('Evitar solapamiento', p.clampOverlap !== false, (c) => instantPatch({ clampOverlap: c })),
        makeCheckRow('Endurecer normales', Boolean(p.hardenNormals), (c) => instantPatch({ hardenNormals: c }))
      );
      body.appendChild(shp.el);
      break;
    }

    case 'decimate': {
      const mode = p.mode || 'collapse';
      body.appendChild(
        makeSegmentedRow('Modo', mode, [['collapse', 'Colapsar'], ['unsubdivide', 'Des-subdiv.'], ['planar', 'Plana']], (v) => instantPatch({ mode: v }))
      );
      if (mode === 'collapse') {
        body.append(
          makeRangeRow('Proporción', Math.round(Number(p.ratio ?? 0.5) * 100), 5, 100, 1, (v) => `${Math.round(v)}%`, (v) => livePatch({ ratio: v / 100 }), () => commitPatch()),
          makeCheckRow('Conservar UVs', p.preserveUvs !== false, (c) => instantPatch({ preserveUvs: c })),
          makeCheckRow('Conservar pliegues', p.preserveCreases !== false, (c) => instantPatch({ preserveCreases: c })),
          makeCheckRow('Proteger bordes', p.protectBoundaries !== false, (c) => instantPatch({ protectBoundaries: c }))
        );
      } else if (mode === 'unsubdivide') {
        body.appendChild(
          makeStepperRow('Iteraciones', Math.round(Number(p.iterations ?? 1)), 1, 4, (v) => instantPatch({ iterations: v }))
        );
      } else {
        body.appendChild(
          makeRangeRow('Ángulo límite', Math.round(Number(p.angleLimit ?? 5)), 1, 90, 1, (v) => `${Math.round(v)}°`, (v) => livePatch({ angleLimit: v }), () => commitPatch())
        );
      }
      break;
    }

    case 'remesh': {
      body.append(
        makeSegmentedRow('Modo', p.mode || 'blocks', [['blocks', 'Bloques'], ['smooth', 'Suave'], ['sharp', 'Filoso']], (v) => instantPatch({ mode: v })),
        makeRangeRow('Tamaño vóxel', Number(p.voxelSize ?? 0.2), 0.08, 1.0, 0.02, (v) => v.toFixed(2), (v) => livePatch({ voxelSize: v }), () => commitPatch()),
        makeStepperRow('Suavizado extra', Math.round(Number(p.smoothSteps ?? 0)), 0, 8, (v) => instantPatch({ smoothSteps: v })),
        makeCheckRow('Quitar islas sueltas', Boolean(p.removeDisconnected), (c) => instantPatch({ removeDisconnected: c })),
        makeCheckRow('Sombreado suave', Boolean(p.smoothShading), (c) => instantPatch({ smoothShading: c }))
      );
      break;
    }

    case 'screw': {
      body.append(
        makeSegmentedRow('Eje', p.axis || 'y', [['x', 'X'], ['y', 'Y'], ['z', 'Z']], (v) => instantPatch({ axis: v })),
        makeObjectSelectRow('Objeto eje', p.axisObject, mesh, (v) => instantPatch({ axisObject: v })),
        makeRangeRow('Ángulo', Math.round(Number(p.angle ?? 360)), 5, 360, 5, (v) => `${Math.round(v)}°`, (v) => livePatch({ angle: v }), () => commitPatch()),
        makeRangeRow('Rosca (Screw)', Number(p.screwOffset ?? 0), -4, 4, 0.05, (v) => v.toFixed(2), (v) => livePatch({ screwOffset: v }), () => commitPatch()),
        makeStepperRow('Iteraciones', Math.round(Number(p.iterations ?? 1)), 1, 8, (v) => instantPatch({ iterations: v })),
        makeRangeRow('Pasos', Math.round(Number(p.steps ?? 16)), 3, 48, 1, (v) => `${Math.round(v)}`, (v) => livePatch({ steps: Math.round(v) }), () => commitPatch())
      );
      const opt = makeSubPanel('Fusión, Normales y UV');
      opt.body.append(
        makeCheckRow('Fusionar costura', p.merge !== false, (c) => instantPatch({ merge: c })),
        makeCheckRow('Recalcular orden normales', Boolean(p.calcOrder), (c) => instantPatch({ calcOrder: c })),
        makeCheckRow('Invertir normales', Boolean(p.flipNormals), (c) => instantPatch({ flipNormals: c })),
        makeCheckRow('Sombreado suave', p.smoothShading !== false, (c) => instantPatch({ smoothShading: c })),
        makeCheckRow('Estirar U', Boolean(p.stretchU), (c) => instantPatch({ stretchU: c })),
        makeCheckRow('Estirar V', Boolean(p.stretchV), (c) => instantPatch({ stretchV: c }))
      );
      body.appendChild(opt.el);
      break;
    }

    case 'skin': {
      body.append(
        makeRangeRow('Radio X', Number(p.radiusX ?? 0.06), 0.01, 0.4, 0.005, (v) => v.toFixed(3), (v) => livePatch({ radiusX: v }), () => commitPatch()),
        makeRangeRow('Radio Y', Number(p.radiusY ?? 0.06), 0.01, 0.4, 0.005, (v) => v.toFixed(3), (v) => livePatch({ radiusY: v }), () => commitPatch()),
        makeStepperRow('Lados tubo', Math.round(Number(p.segments ?? 4)), 4, 8, (v) => instantPatch({ segments: v })),
        makeCheckRow('Uniones en nodos', p.smoothJunctions !== false, (c) => instantPatch({ smoothJunctions: c })),
        makeCheckRow('Cerrar extremos', p.capEnds !== false, (c) => instantPatch({ capEnds: c })),
        makeCheckRow('Sombreado suave', p.smoothShading !== false, (c) => instantPatch({ smoothShading: c }))
      );
      break;
    }

    case 'edgeSplit': {
      body.append(
        makeCheckRow('Usar ángulo de arista', p.useEdgeAngle !== false, (c) => instantPatch({ useEdgeAngle: c })),
        makeRangeRow('Ángulo corte', Math.round(Number(p.splitAngle ?? 30)), 0, 180, 1, (v) => `${Math.round(v)}°`, (v) => livePatch({ splitAngle: v }), () => commitPatch()),
        makeCheckRow('Respetar aristas marcadas', p.useSharpEdges !== false, (c) => instantPatch({ useSharpEdges: c })),
        makeCheckRow('Dividir topología real', p.splitTopology !== false, (c) => instantPatch({ splitTopology: c }))
      );
      break;
    }

    case 'weightedNormal': {
      body.append(
        makeSelectRow('Modo peso', p.mode || 'faceArea', [['faceArea', 'Área de cara'], ['cornerAngle', 'Ángulo de esquina'], ['combined', 'Combinado']], (v) => instantPatch({ mode: v })),
        makeRangeRow('Peso', Math.round(Number(p.weight ?? 50)), 1, 100, 1, (v) => `${Math.round(v)}`, (v) => livePatch({ weight: v }), () => commitPatch()),
        makeCheckRow('Conservar filos', p.keepSharp !== false, (c) => instantPatch({ keepSharp: c })),
        makeRangeRow('Ángulo filo', Math.round(Number(p.angleLimit ?? 35)), 0, 180, 1, (v) => `${Math.round(v)}°`, (v) => livePatch({ angleLimit: v }), () => commitPatch())
      );
      break;
    }

    case 'wireframe': {
      body.append(
        makeRangeRow('Grosor', Number(p.thickness ?? 0.035), 0.005, 0.3, 0.005, (v) => v.toFixed(3), (v) => livePatch({ thickness: v }), () => commitPatch()),
        makeRangeRow('Desplazamiento', Number(p.offset ?? 0), -1, 1, 0.05, (v) => v.toFixed(2), (v) => livePatch({ offset: v }), () => commitPatch()),
        makeCheckRow('Grosor uniforme', p.evenThickness !== false, (c) => instantPatch({ evenThickness: c })),
        makeCheckRow('Incluir bordes abiertos', p.useBoundary !== false, (c) => instantPatch({ useBoundary: c })),
        makeCheckRow('Reemplazar original', p.replaceOriginal !== false, (c) => instantPatch({ replaceOriginal: c })),
        makeRangeRow('Pliegue aristas', Number(p.creaseEdges ?? 0), 0, 1, 0.05, (v) => v.toFixed(2), (v) => livePatch({ creaseEdges: v }), () => commitPatch())
      );
      break;
    }

    case 'triangulate': {
      body.append(
        makeSelectRow('Método Quad', p.quadMethod || 'short', [['beauty', 'Estética'], ['short', 'Diagonal corta'], ['long', 'Diagonal larga'], ['fixed', 'Fijo'], ['fixedAlt', 'Fijo alterno']], (v) => instantPatch({ quadMethod: v })),
        makeSelectRow('Método N-gon', p.ngonMethod || 'fan', [['fan', 'Abanico'], ['earClip', 'Recorte de orejas']], (v) => instantPatch({ ngonMethod: v })),
        makeStepperRow('Mín. vértices', Math.round(Number(p.minVertices ?? 4)), 4, 12, (v) => instantPatch({ minVertices: v }))
      );
      break;
    }

    case 'simpleDeform': {
      const mode = p.mode || 'twist';
      body.append(
        makeSegmentedRow('Modo', mode, [['twist', 'Torcer'], ['bend', 'Doblar'], ['taper', 'Afilar'], ['stretch', 'Estirar']], (v) => instantPatch({ mode: v })),
        makeSegmentedRow('Eje', p.axis || 'y', [['x', 'X'], ['y', 'Y'], ['z', 'Z']], (v) => instantPatch({ axis: v })),
        mode === 'twist' || mode === 'bend'
          ? makeRangeRow('Ángulo', Math.round(Number(p.angle ?? 90)), -360, 360, 5, (v) => `${Math.round(v)}°`, (v) => livePatch({ angle: v }), () => commitPatch())
          : makeRangeRow('Factor', Number(p.factor ?? 0.5), -2, 2, 0.05, (v) => v.toFixed(2), (v) => livePatch({ factor: v }), () => commitPatch())
      );
      const rest = makeSubPanel('Restricciones y Origen', { open: true });
      rest.body.append(
        makeObjectSelectRow('Objeto origen', p.originObject, mesh, (v) => instantPatch({ originObject: v })),
        makeRangeRow('Límite mín.', Math.round(Number(p.limitMin ?? 0) * 100), 0, 100, 1, (v) => `${Math.round(v)}%`, (v) => livePatch({ limitMin: v / 100 }), () => commitPatch()),
        makeRangeRow('Límite máx.', Math.round(Number(p.limitMax ?? 1) * 100), 0, 100, 1, (v) => `${Math.round(v)}%`, (v) => livePatch({ limitMax: v / 100 }), () => commitPatch()),
        makeAxisToggles('Bloquear', { X: p.lockX, Y: p.lockY, Z: p.lockZ }, (ax, on) => instantPatch({ [`lock${ax}`]: on }))
      );
      body.appendChild(rest.el);
      break;
    }

    case 'displace': {
      body.append(
        makeSelectRow('Dirección', p.direction || 'normal', [['normal', 'Normal'], ['x', 'Eje X'], ['y', 'Eje Y'], ['z', 'Eje Z'], ['rgb', 'RGB a XYZ']], (v) => instantPatch({ direction: v })),
        makeSelectRow('Textura', p.pattern || 'noise', [['noise', 'Ruido 3D'], ['clouds', 'Nubes (fBM)'], ['marble', 'Mármol'], ['voronoi', 'Voronoi'], ['wave', 'Onda'], ['radial', 'Radial']], (v) => instantPatch({ pattern: v })),
        makeRangeRow('Nivel medio', Number(p.midlevel ?? 0.5), 0, 1, 0.02, (v) => v.toFixed(2), (v) => livePatch({ midlevel: v }), () => commitPatch()),
        makeRangeRow('Fuerza', Number(p.strength ?? 0.14), -1.5, 1.5, 0.02, (v) => v.toFixed(2), (v) => livePatch({ strength: v }), () => commitPatch()),
        makeRangeRow('Escala', Number(p.scale ?? 2.2), 0.2, 8, 0.1, (v) => v.toFixed(1), (v) => livePatch({ scale: v }), () => commitPatch()),
        makeStepperRow('Octavas', Math.round(Number(p.octaves ?? 3)), 1, 5, (v) => instantPatch({ octaves: v })),
        makeRangeRow('Semilla', Math.round(Number(p.seed ?? 1)), 0, 99, 1, (v) => `${Math.round(v)}`, (v) => livePatch({ seed: Math.round(v) }), () => commitPatch())
      );
      const off = makeSubPanel('Coordenadas (Offset)');
      off.body.append(
        makeRangeRow('Offset X', Number(p.offsetX ?? 0), -5, 5, 0.1, (v) => v.toFixed(1), (v) => livePatch({ offsetX: v }), () => commitPatch()),
        makeRangeRow('Offset Y', Number(p.offsetY ?? 0), -5, 5, 0.1, (v) => v.toFixed(1), (v) => livePatch({ offsetY: v }), () => commitPatch()),
        makeRangeRow('Offset Z', Number(p.offsetZ ?? 0), -5, 5, 0.1, (v) => v.toFixed(1), (v) => livePatch({ offsetZ: v }), () => commitPatch())
      );
      body.appendChild(off.el);
      break;
    }

    case 'lattice': {
      body.append(
        makeRangeRow('Fuerza', Number(p.strength ?? 1), 0, 1, 0.02, (v) => v.toFixed(2), (v) => livePatch({ strength: v }), () => commitPatch()),
        makeRangeRow('Abombado', Number(p.bulge ?? 0.25), -1, 1.5, 0.05, (v) => v.toFixed(2), (v) => livePatch({ bulge: v }), () => commitPatch()),
        makeRangeRow('Arriba X', Number(p.topScaleX ?? 1), 0.1, 3, 0.05, (v) => v.toFixed(2), (v) => livePatch({ topScaleX: v }), () => commitPatch()),
        makeRangeRow('Arriba Z', Number(p.topScaleZ ?? 1), 0.1, 3, 0.05, (v) => v.toFixed(2), (v) => livePatch({ topScaleZ: v }), () => commitPatch()),
        makeRangeRow('Abajo X', Number(p.bottomScaleX ?? 1), 0.1, 3, 0.05, (v) => v.toFixed(2), (v) => livePatch({ bottomScaleX: v }), () => commitPatch()),
        makeRangeRow('Abajo Z', Number(p.bottomScaleZ ?? 1), 0.1, 3, 0.05, (v) => v.toFixed(2), (v) => livePatch({ bottomScaleZ: v }), () => commitPatch()),
        makeRangeRow('Cizalla X', Number(p.shearX ?? 0), -2, 2, 0.05, (v) => v.toFixed(2), (v) => livePatch({ shearX: v }), () => commitPatch()),
        makeRangeRow('Cizalla Z', Number(p.shearZ ?? 0), -2, 2, 0.05, (v) => v.toFixed(2), (v) => livePatch({ shearZ: v }), () => commitPatch())
      );
      break;
    }

    case 'shrinkwrap': {
      body.append(
        makeObjectSelectRow('Malla objetivo', p.targetObject, mesh, (v) => instantPatch({ targetObject: v }), { meshesOnly: true }),
        makeRangeRow('Factor', Number(p.factor ?? 1), 0, 1, 0.02, (v) => v.toFixed(2), (v) => livePatch({ factor: v }), () => commitPatch()),
        makeRangeRow('Desplazamiento', Number(p.offset ?? 0), -1, 1, 0.02, (v) => v.toFixed(2), (v) => livePatch({ offset: v }), () => commitPatch())
      );
      if (!p.targetObject) {
        body.append(
          makeSegmentedRow('Forma respaldo', p.targetShape || 'sphere', [['sphere', 'Esfera'], ['cylinder', 'Cilindro'], ['box', 'Cubo'], ['plane', 'Plano']], (v) => instantPatch({ targetShape: v })),
          makeRangeRow('Radio objetivo', Number(p.radius ?? 1), 0.1, 5, 0.05, (v) => v.toFixed(2), (v) => livePatch({ radius: v }), () => commitPatch())
        );
        if (p.targetShape === 'cylinder' || p.targetShape === 'plane') {
          body.appendChild(
            makeSegmentedRow('Eje', p.axis || 'y', [['x', 'X'], ['y', 'Y'], ['z', 'Z']], (v) => instantPatch({ axis: v }))
          );
        }
      }
      break;
    }

    case 'smooth': {
      body.append(
        makeSegmentedRow('Tipo', p.mode || 'simple', [['simple', 'Laplaciano'], ['corrective', 'Correctivo']], (v) => instantPatch({ mode: v })),
        makeAxisToggles('Ejes', { X: p.axisX !== false, Y: p.axisY !== false, Z: p.axisZ !== false }, (ax, on) => instantPatch({ [`axis${ax}`]: on })),
        makeRangeRow('Factor', Number(p.factor ?? 0.5), 0, 1, 0.02, (v) => v.toFixed(2), (v) => livePatch({ factor: v }), () => commitPatch()),
        makeRangeRow('Repeticiones', Math.round(Number(p.repeat ?? 2)), 1, 20, 1, (v) => `${Math.round(v)}`, (v) => livePatch({ repeat: Math.round(v) }), () => commitPatch())
      );
      break;
    }

    case 'wave': {
      body.append(
        makeSegmentedRow('Dirección', p.direction || 'radial', [['radial', 'Radial'], ['x', 'X'], ['z', 'Z']], (v) => instantPatch({ direction: v })),
        makeCheckRow('Movimiento X', p.motionX !== false, (c) => instantPatch({ motionX: c })),
        makeCheckRow('Movimiento Y', p.motionY !== false, (c) => instantPatch({ motionY: c })),
        makeCheckRow('Cíclica', p.cyclic !== false, (c) => instantPatch({ cyclic: c })),
        makeRangeRow('Altura', Number(p.height ?? 0.15), -1.5, 1.5, 0.02, (v) => v.toFixed(2), (v) => livePatch({ height: v }), () => commitPatch()),
        makeRangeRow('Ancho', Number(p.width ?? 0.85), 0.1, 4, 0.05, (v) => v.toFixed(2), (v) => livePatch({ width: v }), () => commitPatch()),
        makeRangeRow('Estrechez', Number(p.narrowness ?? 1.5), 0.2, 4, 0.1, (v) => v.toFixed(1), (v) => livePatch({ narrowness: v }), () => commitPatch()),
        makeRangeRow('Fase', Number(p.phase ?? 0), -10, 10, 0.1, (v) => v.toFixed(1), (v) => livePatch({ phase: v }), () => commitPatch())
      );
      const anim = makeSubPanel('Animación (Línea de tiempo)', { open: Boolean(p.useTimeline), toggleChecked: Boolean(p.useTimeline), onToggle: (c) => instantPatch({ useTimeline: c }) });
      anim.body.append(
        makeRangeRow('Velocidad', Number(p.speed ?? 1.5), -6, 6, 0.1, (v) => v.toFixed(1), (v) => livePatch({ speed: v }), () => commitPatch()),
        makeRangeRow('Duración (0=∞)', Number(p.lifetime ?? 0), 0, 20, 0.2, (v) => `${v.toFixed(1)}s`, (v) => livePatch({ lifetime: v }), () => commitPatch()),
        makeRangeRow('Amortiguación', Number(p.damping ?? 0), 0, 5, 0.1, (v) => v.toFixed(1), (v) => livePatch({ damping: v }), () => commitPatch())
      );
      const orig = makeSubPanel('Posición inicial y atenuación');
      orig.body.append(
        makeRangeRow('Centro X', Number(p.startX ?? 0), -4, 4, 0.05, (v) => v.toFixed(2), (v) => livePatch({ startX: v }), () => commitPatch()),
        makeRangeRow('Centro Z', Number(p.startZ ?? 0), -4, 4, 0.05, (v) => v.toFixed(2), (v) => livePatch({ startZ: v }), () => commitPatch()),
        makeRangeRow('Atenuación', Number(p.falloff ?? 1), 0, 5, 0.1, (v) => v.toFixed(1), (v) => livePatch({ falloff: v }), () => commitPatch())
      );
      body.append(anim.el, orig.el);
      break;
    }

    case 'cast': {
      body.append(
        makeSegmentedRow('Forma', p.shape || 'sphere', [['sphere', 'Esfera'], ['cylinder', 'Cilindro'], ['cuboid', 'Cubo']], (v) => instantPatch({ shape: v })),
        makeObjectSelectRow('Objeto control', p.controlObject, mesh, (v) => instantPatch({ controlObject: v })),
        makeAxisToggles('Ejes', { X: p.useX !== false, Y: p.useY !== false, Z: p.useZ !== false }, (ax, on) => instantPatch({ [`use${ax}`]: on })),
        makeRangeRow('Factor', Number(p.factor ?? 0.75), -1.5, 2, 0.05, (v) => v.toFixed(2), (v) => livePatch({ factor: v }), () => commitPatch()),
        makeRangeRow('Radio (0=auto)', Number(p.radius ?? 0), 0, 5, 0.05, (v) => v.toFixed(2), (v) => livePatch({ radius: v }), () => commitPatch()),
        makeCheckRow('Tamaño desde radio', p.useFromRadius !== false, (c) => instantPatch({ useFromRadius: c }))
      );
      if (p.useFromRadius === false) {
        body.appendChild(
          makeRangeRow('Tamaño', Number(p.size ?? 1), 0.1, 6, 0.05, (v) => v.toFixed(2), (v) => livePatch({ size: v }), () => commitPatch())
        );
      }
      if (p.shape === 'cylinder') {
        body.appendChild(
          makeSegmentedRow('Eje cilindro', p.axis || 'y', [['x', 'X'], ['y', 'Y'], ['z', 'Z']], (v) => instantPatch({ axis: v }))
        );
      }
      break;
    }

    default:
      break;
  }
}

// ---------- Searchable Blender Add Modifier Picker ----------

function renderPicker(pickerEl) {
  if (!pickerEl) return;
  pickerEl.hidden = !_pickerOpen;
  if (!_pickerOpen) return;

  pickerEl.innerHTML = '';

  const search = document.createElement('input');
  search.type = 'search';
  search.className = 'mod-picker-search';
  search.placeholder = 'Buscar modificador…';
  search.value = _pickerQuery;
  search.autocomplete = 'off';
  search.addEventListener('input', () => {
    _pickerQuery = search.value.trim().toLowerCase();
    fillPickerCategories(catsWrap);
  });

  const catsWrap = document.createElement('div');
  catsWrap.className = 'mod-picker-cats';
  pickerEl.append(search, catsWrap);
  fillPickerCategories(catsWrap);
}

function fillPickerCategories(container) {
  container.innerHTML = '';
  const q = _pickerQuery;

  for (const cat of MODIFIER_CATEGORIES) {
    const defs = Object.values(MODIFIER_DEFS).filter(
      (d) =>
        d.category === cat.id &&
        (!q ||
          d.label.toLowerCase().includes(q) ||
          d.shortLabel.toLowerCase().includes(q) ||
          d.description.toLowerCase().includes(q))
    );
    if (!defs.length) continue;

    const section = document.createElement('div');
    section.className = 'mod-picker-cat';
    const title = document.createElement('div');
    title.className = 'mod-picker-cat-title';
    title.textContent = cat.label;

    const grid = document.createElement('div');
    grid.className = 'mod-picker-grid';
    for (const def of defs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'action-btn mod-picker-item';
      btn.dataset.modType = def.type;
      btn.title = def.description;
      btn.innerHTML = `${svgIcon(def.type, 'mod-picker-svg')}<span>${def.label}</span>`;
      btn.addEventListener('click', () => {
        const target = getTargetMesh();
        if (!target) {
          setStatus('Selecciona una malla para agregar modificadores.', true);
          return;
        }
        const before = snapshotMeshModelingState(target);
        const created = addMeshModifier(target, def.type);
        if (created) {
          pushHistoryIfChanged(target, before, `Agregar ${def.label}`);
          _pickerOpen = false;
          _pickerQuery = '';
          notifyChanged(target, { syncUI: true });
          setStatus(`Modificador "${def.label}" agregado.`);
        }
      });
      grid.appendChild(btn);
    }
    section.append(title, grid);
    container.appendChild(section);
  }
}

// ---------- Modifier Header Dropdown Menu ----------

function buildActionMenu(mesh, mod, idx, total) {
  const menu = document.createElement('div');
  menu.className = 'mod-action-menu';

  const addItem = (label, disabled, onClick, isDanger = false) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `mod-menu-item${isDanger ? ' is-danger' : ''}`;
    b.textContent = label;
    b.disabled = disabled;
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      _openMenuId = null;
      onClick();
    });
    menu.appendChild(b);
  };

  addItem('Aplicar', false, () => {
    const prevWarn = mod._warning || '';
    const before = snapshotMeshModelingState(mesh);
    if (applyMeshModifier(mesh, mod.id)) {
      pushHistoryIfChanged(mesh, before, `Aplicar ${mod.name}`);
      notifyChanged(mesh, { syncUI: true });
      if (prevWarn) {
        setStatus(`"${mod.name}" aplicado. Nota: ${prevWarn}`, true);
      } else {
        setStatus(`Modificador "${mod.name}" aplicado en la geometría.`);
      }
    }
  });
  addItem('Duplicar', false, () => {
    const before = snapshotMeshModelingState(mesh);
    if (duplicateMeshModifier(mesh, mod.id)) {
      pushHistoryIfChanged(mesh, before, `Duplicar ${mod.name}`);
      notifyChanged(mesh, { syncUI: true });
      setStatus(`Modificador "${mod.name}" duplicado.`);
    }
  });
  addItem('Renombrar', false, () => {
    _renamingId = mod.id;
    syncModifiersInspectorUI(mesh);
  });

  const sep = document.createElement('div');
  sep.className = 'mod-menu-sep';
  menu.appendChild(sep);

  addItem('Mover al inicio', idx === 0, () => {
    const before = snapshotMeshModelingState(mesh);
    if (moveMeshModifierTo(mesh, mod.id, 0)) {
      pushHistoryIfChanged(mesh, before, `Mover ${mod.name}`);
      notifyChanged(mesh, { syncUI: true });
    }
  });
  addItem('Mover arriba', idx === 0, () => {
    const before = snapshotMeshModelingState(mesh);
    if (moveMeshModifier(mesh, mod.id, -1)) {
      pushHistoryIfChanged(mesh, before, `Mover ${mod.name}`);
      notifyChanged(mesh, { syncUI: true });
    }
  });
  addItem('Mover abajo', idx === total - 1, () => {
    const before = snapshotMeshModelingState(mesh);
    if (moveMeshModifier(mesh, mod.id, 1)) {
      pushHistoryIfChanged(mesh, before, `Mover ${mod.name}`);
      notifyChanged(mesh, { syncUI: true });
    }
  });
  addItem('Mover al final', idx === total - 1, () => {
    const before = snapshotMeshModelingState(mesh);
    if (moveMeshModifierTo(mesh, mod.id, total - 1)) {
      pushHistoryIfChanged(mesh, before, `Mover ${mod.name}`);
      notifyChanged(mesh, { syncUI: true });
    }
  });

  const sep2 = document.createElement('div');
  sep2.className = 'mod-menu-sep';
  menu.appendChild(sep2);

  addItem('Restablecer valores', false, () => {
    const before = snapshotMeshModelingState(mesh);
    if (resetMeshModifier(mesh, mod.id)) {
      pushHistoryIfChanged(mesh, before, `Restablecer ${mod.name}`);
      notifyChanged(mesh, { syncUI: true });
      setStatus(`Valores de "${mod.name}" restablecidos.`);
    }
  });
  addItem('Eliminar', false, () => {
    const before = snapshotMeshModelingState(mesh);
    if (removeMeshModifier(mesh, mod.id)) {
      pushHistoryIfChanged(mesh, before, `Eliminar ${mod.name}`);
      notifyChanged(mesh, { syncUI: true });
      setStatus(`Modificador "${mod.name}" eliminado.`);
    }
  }, true);

  return menu;
}

// ---------- Main Render ----------

export function syncModifiersInspectorUI(obj = sceneStore.selected) {
  const listEl = document.getElementById('modifiers-list');
  const emptyEl = document.getElementById('modifiers-empty');
  const badgeEl = document.getElementById('modifiers-count-badge');
  const applyAllBtn = document.getElementById('btn-modifiers-apply-all');
  const addBtn = document.getElementById('btn-modifier-add-toggle');
  const pickerEl = document.getElementById('modifiers-add-picker');
  if (!listEl) return;

  const mesh = obj && isSubsurfSupported(obj) ? obj : null;
  const mods = mesh ? getMeshModifiers(mesh) : [];

  if (badgeEl) badgeEl.textContent = String(mods.length);
  if (emptyEl) emptyEl.hidden = mods.length > 0;
  if (applyAllBtn) applyAllBtn.hidden = mods.length === 0;
  if (addBtn) addBtn.disabled = !mesh;
  renderPicker(pickerEl);

  listEl.innerHTML = '';
  if (!mesh || !mods.length) return;

  mods.forEach((mod, idx) => {
    const def = MODIFIER_DEFS[mod.type];
    const card = document.createElement('div');
    card.className = `constraint-card modifier-card${mod.enabled === false ? ' is-disabled' : ''}`;
    card.dataset.modifierId = mod.id;

    // Header (exact Blender layout)
    const head = document.createElement('div');
    head.className = 'mod-card-head';

    const collapseBtn = document.createElement('button');
    collapseBtn.type = 'button';
    collapseBtn.className = 'mod-icon-btn mod-chev';
    collapseBtn.title = mod.collapsed ? 'Expandir' : 'Contraer';
    collapseBtn.textContent = mod.collapsed ? '▸' : '▾';
    collapseBtn.addEventListener('click', () => {
      setMeshModifierFlag(mesh, mod.id, 'collapsed', !mod.collapsed);
      syncModifiersInspectorUI(mesh);
    });

    const iconEl = document.createElement('span');
    iconEl.className = `mod-type-icon is-${def?.category || 'generate'}`;
    iconEl.innerHTML = svgIcon(mod.type);

    let titleEl;
    if (_renamingId === mod.id) {
      titleEl = document.createElement('input');
      titleEl.type = 'text';
      titleEl.className = 'mod-rename-input';
      titleEl.value = mod.name || def?.label || mod.type;
      const finishRename = (save) => {
        if (save) {
          const before = snapshotMeshModelingState(mesh);
          if (renameMeshModifier(mesh, mod.id, titleEl.value)) {
            pushHistoryIfChanged(mesh, before, 'Renombrar modificador');
            history._hooks.onProjectDirty?.();
          }
        }
        _renamingId = null;
        syncModifiersInspectorUI(mesh);
      };
      titleEl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') finishRename(true);
        else if (e.key === 'Escape') finishRename(false);
      });
      titleEl.addEventListener('blur', () => finishRename(true));
      requestAnimationFrame(() => titleEl.select());
    } else {
      titleEl = document.createElement('span');
      titleEl.className = 'mod-card-title';
      titleEl.textContent = mod.name || def?.label || mod.type;
      titleEl.title = 'Doble clic para renombrar';
      titleEl.addEventListener('dblclick', () => {
        _renamingId = mod.id;
        syncModifiersInspectorUI(mesh);
      });
    }

    const mkToggle = (iconName, tip, active, onClick) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `mod-toggle-btn${active ? ' is-on' : ''}`;
      b.title = tip;
      b.setAttribute('aria-label', tip);
      b.setAttribute('aria-pressed', active ? 'true' : 'false');
      b.innerHTML = svgIcon(iconName, 'mod-ctrl-svg');
      b.addEventListener('click', onClick);
      return b;
    };

    const toggles = document.createElement('div');
    toggles.className = 'mod-header-toggles';
    toggles.append(
      mkToggle('cage', 'Mostrar en jaula (On Cage)', Boolean(mod.showOnCage), () => {
        setMeshModifierFlag(mesh, mod.id, 'showOnCage', !mod.showOnCage);
        history._hooks.onProjectDirty?.();
        syncModifiersInspectorUI(mesh);
      }),
      mkToggle('edit', 'Mostrar en Modo Edición', mod.showInEdit !== false, () => {
        setMeshModifierFlag(mesh, mod.id, 'showInEdit', !(mod.showInEdit !== false));
        history._hooks.onProjectDirty?.();
        syncModifiersInspectorUI(mesh);
      }),
      mkToggle('viewport', 'Tiempo real (Visor)', mod.enabled !== false, () => {
        const before = snapshotMeshModelingState(mesh);
        setMeshModifierFlag(mesh, mod.id, 'enabled', !(mod.enabled !== false));
        pushHistoryIfChanged(mesh, before, `${mod.enabled !== false ? 'Activar' : 'Ocultar'} ${mod.name}`);
        notifyChanged(mesh, { syncUI: true });
      }),
      mkToggle('render', 'Procesar (Render)', mod.renderEnabled !== false, () => {
        setMeshModifierFlag(mesh, mod.id, 'renderEnabled', !(mod.renderEnabled !== false));
        history._hooks.onProjectDirty?.();
        syncModifiersInspectorUI(mesh);
      })
    );

    const menuWrap = document.createElement('div');
    menuWrap.className = 'mod-menu-wrap';
    const menuBtn = document.createElement('button');
    menuBtn.type = 'button';
    menuBtn.className = `mod-icon-btn${_openMenuId === mod.id ? ' is-active' : ''}`;
    menuBtn.title = 'Más opciones (Aplicar, Duplicar, Mover…)';
    menuBtn.textContent = '⌄';
    menuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      _openMenuId = _openMenuId === mod.id ? null : mod.id;
      syncModifiersInspectorUI(mesh);
    });
    menuWrap.appendChild(menuBtn);
    if (_openMenuId === mod.id) {
      menuWrap.appendChild(buildActionMenu(mesh, mod, idx, mods.length));
    }

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'mod-icon-btn is-danger';
    delBtn.title = 'Eliminar modificador';
    delBtn.textContent = '×';
    delBtn.addEventListener('click', () => {
      const before = snapshotMeshModelingState(mesh);
      if (removeMeshModifier(mesh, mod.id)) {
        pushHistoryIfChanged(mesh, before, `Eliminar ${mod.name}`);
        notifyChanged(mesh, { syncUI: true });
        setStatus(`Modificador "${mod.name}" eliminado.`);
      }
    });

    head.append(collapseBtn, iconEl, titleEl, toggles, menuWrap, delBtn);
    card.appendChild(head);

    if (!mod.collapsed) {
      const body = document.createElement('div');
      body.className = 'mod-card-body';
      buildModifierBody(body, mesh, mod);
      if (mod._warning) {
        const warn = document.createElement('div');
        warn.className = 'mod-warning-msg';
        warn.textContent = mod._warning;
        body.appendChild(warn);
      }
      if (mod._stats) {
        const foot = document.createElement('div');
        foot.className = 'mod-stats-foot';
        foot.textContent = `Salida: ${mod._stats.tris.toLocaleString('es-ES')} tri · ${mod._stats.verts.toLocaleString('es-ES')} vért.`;
        body.appendChild(foot);
      }
      card.appendChild(body);
    }

    listEl.appendChild(card);
  });

  syncAllRanges(listEl);
}

export function bindModifiersInspectorControls({ onChanged } = {}) {
  if (onChanged) _onChanged = onChanged;
  if (_bound) return;
  _bound = true;

  document.getElementById('btn-modifier-add-toggle')?.addEventListener('click', () => {
    const mesh = getTargetMesh();
    if (!mesh) {
      setStatus('Selecciona una malla primero para agregar un modificador.', true);
      return;
    }
    _pickerOpen = !_pickerOpen;
    if (_pickerOpen) _pickerQuery = '';
    renderPicker(document.getElementById('modifiers-add-picker'));
  });

  document.getElementById('btn-modifiers-apply-all')?.addEventListener('click', () => {
    const mesh = getTargetMesh();
    if (!mesh || !getMeshModifiers(mesh).length) return;
    const before = snapshotMeshModelingState(mesh);
    if (applyAllMeshModifiers(mesh)) {
      pushHistoryIfChanged(mesh, before, 'Aplicar todos los modificadores');
      notifyChanged(mesh, { syncUI: true });
      setStatus('Todos los modificadores aplicados en la malla base.');
    }
  });

  document.addEventListener('click', () => {
    if (_openMenuId) {
      _openMenuId = null;
      syncModifiersInspectorUI(sceneStore.selected);
    }
  });
}
