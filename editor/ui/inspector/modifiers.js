import {
  MODIFIER_CATEGORIES,
  MODIFIER_DEFS,
  getMeshModifiers,
  addMeshModifier,
  removeMeshModifier,
  moveMeshModifier,
  duplicateMeshModifier,
  updateMeshModifier,
  toggleMeshModifier,
  applyMeshModifier,
  applyAllMeshModifiers,
  isSubsurfSupported,
  snapshotMeshModelingState,
  hasModelingStateChanged,
} from '../../../src/modules/modeling.js';
import { setStatus } from '../../dom.js';
import { sceneStore, edit } from '../../store.js';
import { history } from '../../history.js';
import { markViewportDirty } from '../../viewport.js';
import { syncAllRanges, syncRangeVisual } from '../rangeControls.js';

let _bound = false;
let _pickerOpen = false;
let _onChanged = null;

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
  if (edit.active && edit.editor?.mesh === mesh && typeof edit.editor.clearSelection === 'function') {
    edit.editor._dirtyOverlay = true;
  }
  markViewportDirty(4);
  if (syncUI) {
    syncModifiersInspectorUI(sceneStore.selected);
  }
  _onChanged?.();
}

function makeRangeRow(labelText, value, min, max, step, fmt, onInput, onCommit) {
  const row = document.createElement('div');
  row.className = 'field-row';

  const lbl = document.createElement('label');
  lbl.className = 'field-label';
  const valSpan = document.createElement('span');
  valSpan.className = 'val-num';
  valSpan.textContent = fmt(value);
  lbl.append(`${labelText} `, valSpan);

  const range = document.createElement('input');
  range.type = 'range';
  range.min = String(min);
  range.max = String(max);
  range.step = String(step);
  range.value = String(value);

  range.addEventListener('input', () => {
    const v = Number(range.value);
    valSpan.textContent = fmt(v);
    syncRangeVisual(range);
    onInput(v);
  });
  range.addEventListener('change', () => {
    onCommit?.(Number(range.value));
  });

  row.append(lbl, range);
  return row;
}

function makeSelectRow(labelText, current, options, onChange) {
  const row = document.createElement('div');
  row.className = 'field-row';
  const lbl = document.createElement('label');
  lbl.className = 'field-label';
  lbl.textContent = labelText;
  const sel = document.createElement('select');
  sel.className = 'input-select constraint-select';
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

function makeCheck(labelText, checked, onChange) {
  const lbl = document.createElement('label');
  lbl.className = 'check-row';
  const chk = document.createElement('input');
  chk.type = 'checkbox';
  chk.checked = Boolean(checked);
  chk.addEventListener('change', () => onChange(chk.checked));
  lbl.append(chk, ` ${labelText}`);
  return lbl;
}

function makeAxisToggles(labelText, values, onToggle) {
  const row = document.createElement('div');
  row.className = 'field-row mod-axis-row';
  const lbl = document.createElement('span');
  lbl.className = 'field-label';
  lbl.textContent = labelText;
  const grp = document.createElement('div');
  grp.className = 'mod-axis-group';
  for (const axis of ['X', 'Y', 'Z']) {
    const btn = document.createElement('button');
    btn.type = 'button';
    const isOn = Boolean(values[axis]);
    btn.className = `mod-axis-btn${isOn ? ' is-on' : ''}`;
    btn.textContent = axis;
    btn.setAttribute('aria-pressed', isOn ? 'true' : 'false');
    btn.addEventListener('click', () => onToggle(axis, !values[axis]));
    grp.appendChild(btn);
  }
  row.append(lbl, grp);
  return row;
}

function buildModifierControls(body, mesh, mod) {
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
      const lvlRow = document.createElement('div');
      lvlRow.className = 'field-row';
      const lbl = document.createElement('span');
      lbl.className = 'field-label';
      lbl.textContent = 'Niveles';
      const stepper = document.createElement('div');
      stepper.className = 'subsurf-stepper';
      const dec = document.createElement('button');
      dec.type = 'button';
      dec.className = 'stepper-btn';
      dec.textContent = '−';
      dec.disabled = (p.level | 0) <= 0;
      const val = document.createElement('span');
      val.className = 'stepper-value';
      val.textContent = `×${p.level | 0}`;
      const inc = document.createElement('button');
      inc.type = 'button';
      inc.className = 'stepper-btn';
      inc.textContent = '+';
      inc.disabled = (p.level | 0) >= 3;
      dec.addEventListener('click', () => instantPatch({ level: Math.max(0, (p.level | 0) - 1) }, 'Subdividir superficie'));
      inc.addEventListener('click', () => instantPatch({ level: Math.min(3, (p.level | 0) + 1) }, 'Subdividir superficie'));
      stepper.append(dec, val, inc);
      lvlRow.append(lbl, stepper);
      body.appendChild(lvlRow);

      body.appendChild(
        makeRangeRow(
          'Suavidad',
          Math.round((p.smoothness ?? 1) * 100),
          1,
          100,
          1,
          (v) => `${Math.round(v)}%`,
          (v) => livePatch({ smoothness: v / 100 }),
          () => commitPatch('Suavidad de subdivisión')
        )
      );
      body.appendChild(
        makeCheck('Sombreado suave', p.smoothShading !== false, (c) =>
          instantPatch({ smoothShading: c }, 'Sombreado de subdivisión')
        )
      );
      break;
    }

    case 'mirror': {
      body.appendChild(
        makeAxisToggles(
          'Eje',
          { X: p.axisX, Y: p.axisY, Z: p.axisZ },
          (ax, on) => instantPatch({ [`axis${ax}`]: on }, 'Eje de simetría')
        )
      );
      body.appendChild(
        makeAxisToggles(
          'Cortar',
          { X: p.bisectX !== false, Y: p.bisectY, Z: p.bisectZ },
          (ax, on) => instantPatch({ [`bisect${ax}`]: on }, 'Corte de simetría')
        )
      );
      body.appendChild(
        makeCheck('Fusionar centro', p.merge !== false, (c) =>
          instantPatch({ merge: c }, 'Fusionar simetría')
        )
      );
      if (p.merge !== false) {
        body.appendChild(
          makeRangeRow(
            'Distancia fusión',
            Number(p.mergeDistance ?? 0.01),
            0.001,
            0.2,
            0.001,
            (v) => v.toFixed(3),
            (v) => livePatch({ mergeDistance: v }),
            () => commitPatch('Distancia fusión simetría')
          )
        );
      }
      break;
    }

    case 'solidify': {
      body.appendChild(
        makeRangeRow(
          'Grosor',
          Number(p.thickness ?? 0.08),
          -0.6,
          0.6,
          0.01,
          (v) => v.toFixed(2),
          (v) => livePatch({ thickness: v }),
          () => commitPatch('Grosor Solidificar')
        )
      );
      body.appendChild(
        makeRangeRow(
          'Desplazamiento',
          Number(p.offset ?? -1),
          -1,
          1,
          0.05,
          (v) => v.toFixed(2),
          (v) => livePatch({ offset: v }),
          () => commitPatch('Desplazamiento Solidificar')
        )
      );
      const checks = document.createElement('div');
      checks.className = 'constraint-checks';
      checks.append(
        makeCheck('Rellenar borde', p.fillRim !== false, (c) => instantPatch({ fillRim: c })),
        makeCheck('Solo borde', Boolean(p.onlyRim), (c) => instantPatch({ onlyRim: c }))
      );
      body.appendChild(checks);
      break;
    }

    case 'array': {
      body.appendChild(
        makeRangeRow(
          'Copias',
          Math.round(Number(p.count ?? 3)),
          1,
          24,
          1,
          (v) => `${Math.round(v)}`,
          (v) => livePatch({ count: Math.round(v) }),
          () => commitPatch('Copias Matriz')
        )
      );
      body.appendChild(
        makeCheck('Desplazamiento relativo', p.useRelative !== false, (c) =>
          instantPatch({ useRelative: c })
        )
      );
      if (p.useRelative !== false) {
        body.append(
          makeRangeRow('Rel. X', Number(p.relativeX ?? 1.15), -3, 3, 0.05, (v) => v.toFixed(2), (v) => livePatch({ relativeX: v }), () => commitPatch()),
          makeRangeRow('Rel. Y', Number(p.relativeY ?? 0), -3, 3, 0.05, (v) => v.toFixed(2), (v) => livePatch({ relativeY: v }), () => commitPatch()),
          makeRangeRow('Rel. Z', Number(p.relativeZ ?? 0), -3, 3, 0.05, (v) => v.toFixed(2), (v) => livePatch({ relativeZ: v }), () => commitPatch())
        );
      }
      body.appendChild(
        makeCheck('Desplazamiento constante', Boolean(p.useConstant), (c) =>
          instantPatch({ useConstant: c })
        )
      );
      if (p.useConstant) {
        body.append(
          makeRangeRow('Const. X', Number(p.constantX ?? 0), -5, 5, 0.05, (v) => v.toFixed(2), (v) => livePatch({ constantX: v }), () => commitPatch()),
          makeRangeRow('Const. Y', Number(p.constantY ?? 0), -5, 5, 0.05, (v) => v.toFixed(2), (v) => livePatch({ constantY: v }), () => commitPatch()),
          makeRangeRow('Const. Z', Number(p.constantZ ?? 0), -5, 5, 0.05, (v) => v.toFixed(2), (v) => livePatch({ constantZ: v }), () => commitPatch())
        );
      }
      break;
    }

    case 'bevel': {
      body.append(
        makeRangeRow('Ancho', Number(p.amount ?? 0.05), 0.005, 0.5, 0.005, (v) => v.toFixed(3), (v) => livePatch({ amount: v }), () => commitPatch('Ancho Bisel')),
        makeRangeRow('Segmentos', Math.round(Number(p.segments ?? 1)), 1, 3, 1, (v) => `${Math.round(v)}`, (v) => livePatch({ segments: Math.round(v) }), () => commitPatch('Segmentos Bisel')),
        makeRangeRow('Ángulo mín.', Math.round(Number(p.angleLimit ?? 30)), 0, 120, 1, (v) => `${Math.round(v)}°`, (v) => livePatch({ angleLimit: v }), () => commitPatch('Ángulo Bisel'))
      );
      break;
    }

    case 'decimate': {
      body.appendChild(
        makeRangeRow(
          'Proporción',
          Math.round(Number(p.ratio ?? 0.5) * 100),
          10,
          100,
          1,
          (v) => `${Math.round(v)}%`,
          (v) => livePatch({ ratio: v / 100 }),
          () => commitPatch('Proporción Diezmar')
        )
      );
      break;
    }

    case 'screw': {
      body.append(
        makeSelectRow('Eje', p.axis || 'y', [['x', 'X'], ['y', 'Y'], ['z', 'Z']], (v) => instantPatch({ axis: v })),
        makeRangeRow('Ángulo', Math.round(Number(p.angle ?? 360)), 10, 360, 5, (v) => `${Math.round(v)}°`, (v) => livePatch({ angle: v }), () => commitPatch('Ángulo Revolución')),
        makeRangeRow('Pasos', Math.round(Number(p.steps ?? 16)), 3, 48, 1, (v) => `${Math.round(v)}`, (v) => livePatch({ steps: Math.round(v) }), () => commitPatch('Pasos Revolución')),
        makeRangeRow('Rosca', Number(p.screwOffset ?? 0), -3, 3, 0.05, (v) => v.toFixed(2), (v) => livePatch({ screwOffset: v }), () => commitPatch('Rosca Revolución')),
        makeRangeRow('Vueltas', Math.round(Number(p.iterations ?? 1)), 1, 6, 1, (v) => `${Math.round(v)}`, (v) => livePatch({ iterations: Math.round(v) }), () => commitPatch('Vueltas Revolución'))
      );
      break;
    }

    case 'edgeSplit': {
      body.appendChild(
        makeRangeRow(
          'Ángulo límite',
          Math.round(Number(p.splitAngle ?? 30)),
          0,
          180,
          1,
          (v) => `${Math.round(v)}°`,
          (v) => livePatch({ splitAngle: v }),
          () => commitPatch('Ángulo Dividir aristas')
        )
      );
      break;
    }

    case 'wireframe': {
      body.append(
        makeRangeRow('Grosor', Number(p.thickness ?? 0.035), 0.005, 0.25, 0.005, (v) => v.toFixed(3), (v) => livePatch({ thickness: v }), () => commitPatch('Grosor Alambre')),
        makeCheck('Reemplazar original', p.replaceOriginal !== false, (c) => instantPatch({ replaceOriginal: c }))
      );
      break;
    }

    case 'triangulate': {
      body.appendChild(
        makeSelectRow(
          'Método',
          p.method || 'short',
          [['short', 'Diagonal corta'], ['fixed', 'Abanico fijo']],
          (v) => instantPatch({ method: v }, 'Método Triangular')
        )
      );
      break;
    }

    case 'simpleDeform': {
      const mode = p.mode || 'twist';
      body.append(
        makeSelectRow(
          'Modo',
          mode,
          [['twist', 'Torcer'], ['bend', 'Doblar'], ['taper', 'Afilar'], ['stretch', 'Estirar']],
          (v) => instantPatch({ mode: v }, 'Modo Deformar')
        ),
        makeSelectRow('Eje', p.axis || 'y', [['x', 'X'], ['y', 'Y'], ['z', 'Z']], (v) => instantPatch({ axis: v }))
      );
      if (mode === 'twist' || mode === 'bend') {
        body.appendChild(
          makeRangeRow('Ángulo', Math.round(Number(p.angle ?? 90)), -360, 360, 5, (v) => `${Math.round(v)}°`, (v) => livePatch({ angle: v }), () => commitPatch('Ángulo Deformar'))
        );
      } else {
        body.appendChild(
          makeRangeRow('Factor', Number(p.factor ?? 0.5), -2, 2, 0.05, (v) => v.toFixed(2), (v) => livePatch({ factor: v }), () => commitPatch('Factor Deformar'))
        );
      }
      body.append(
        makeRangeRow('Límite mín.', Math.round(Number(p.limitMin ?? 0) * 100), 0, 100, 1, (v) => `${Math.round(v)}%`, (v) => livePatch({ limitMin: v / 100 }), () => commitPatch()),
        makeRangeRow('Límite máx.', Math.round(Number(p.limitMax ?? 1) * 100), 0, 100, 1, (v) => `${Math.round(v)}%`, (v) => livePatch({ limitMax: v / 100 }), () => commitPatch())
      );
      break;
    }

    case 'displace': {
      body.append(
        makeSelectRow(
          'Patrón',
          p.pattern || 'noise',
          [['noise', 'Ruido 3D'], ['clouds', 'Nubes (fBM)'], ['wave', 'Onda'], ['radial', 'Radial']],
          (v) => instantPatch({ pattern: v }, 'Patrón Desplazar')
        ),
        makeRangeRow('Fuerza', Number(p.strength ?? 0.14), -1.5, 1.5, 0.02, (v) => v.toFixed(2), (v) => livePatch({ strength: v }), () => commitPatch('Fuerza Desplazar')),
        makeRangeRow('Escala', Number(p.scale ?? 2.2), 0.2, 8, 0.1, (v) => v.toFixed(1), (v) => livePatch({ scale: v }), () => commitPatch('Escala Desplazar')),
        makeRangeRow('Nivel medio', Number(p.midlevel ?? 0.5), 0, 1, 0.02, (v) => v.toFixed(2), (v) => livePatch({ midlevel: v }), () => commitPatch('Nivel medio Desplazar')),
        makeRangeRow('Semilla', Math.round(Number(p.seed ?? 1)), 0, 99, 1, (v) => `${Math.round(v)}`, (v) => livePatch({ seed: Math.round(v) }), () => commitPatch('Semilla Desplazar'))
      );
      break;
    }

    case 'smooth': {
      body.append(
        makeRangeRow('Factor', Number(p.factor ?? 0.5), 0, 1, 0.02, (v) => v.toFixed(2), (v) => livePatch({ factor: v }), () => commitPatch('Factor Suavizar')),
        makeRangeRow('Repeticiones', Math.round(Number(p.repeat ?? 2)), 1, 15, 1, (v) => `${Math.round(v)}`, (v) => livePatch({ repeat: Math.round(v) }), () => commitPatch('Repeticiones Suavizar')),
        makeAxisToggles(
          'Ejes',
          { X: p.axisX !== false, Y: p.axisY !== false, Z: p.axisZ !== false },
          (ax, on) => instantPatch({ [`axis${ax}`]: on }, 'Ejes Suavizar')
        )
      );
      break;
    }

    case 'wave': {
      body.append(
        makeSelectRow('Dirección', p.direction || 'radial', [['radial', 'Radial'], ['x', 'Eje X'], ['z', 'Eje Z']], (v) => instantPatch({ direction: v })),
        makeRangeRow('Altura', Number(p.height ?? 0.15), -1.5, 1.5, 0.02, (v) => v.toFixed(2), (v) => livePatch({ height: v }), () => commitPatch('Altura Onda')),
        makeRangeRow('Ancho', Number(p.width ?? 0.85), 0.1, 4, 0.05, (v) => v.toFixed(2), (v) => livePatch({ width: v }), () => commitPatch('Ancho Onda')),
        makeRangeRow('Estrechez', Number(p.narrowness ?? 1.5), 0.2, 4, 0.1, (v) => v.toFixed(1), (v) => livePatch({ narrowness: v }), () => commitPatch('Estrechez Onda')),
        makeRangeRow('Fase', Number(p.phase ?? 0), -10, 10, 0.1, (v) => v.toFixed(1), (v) => livePatch({ phase: v }), () => commitPatch('Fase Onda'))
      );
      break;
    }

    case 'cast': {
      body.append(
        makeSelectRow(
          'Forma',
          p.shape || 'sphere',
          [['sphere', 'Esfera'], ['cylinder', 'Cilindro'], ['cuboid', 'Cubo']],
          (v) => instantPatch({ shape: v }, 'Forma Proyectar')
        ),
        makeRangeRow('Factor', Number(p.factor ?? 0.75), -1, 1.5, 0.05, (v) => v.toFixed(2), (v) => livePatch({ factor: v }), () => commitPatch('Factor Proyectar')),
        makeRangeRow('Radio (0=auto)', Number(p.radius ?? 0), 0, 5, 0.05, (v) => v.toFixed(2), (v) => livePatch({ radius: v }), () => commitPatch('Radio Proyectar'))
      );
      if (p.shape === 'cylinder') {
        body.appendChild(
          makeSelectRow('Eje', p.axis || 'y', [['x', 'X'], ['y', 'Y'], ['z', 'Z']], (v) => instantPatch({ axis: v }))
        );
      }
      break;
    }

    default:
      break;
  }
}

function renderPicker(pickerEl, mesh) {
  if (!pickerEl) return;
  pickerEl.hidden = !_pickerOpen;
  if (!_pickerOpen) return;
  if (pickerEl.childElementCount > 0) return;

  for (const cat of MODIFIER_CATEGORIES) {
    const section = document.createElement('div');
    section.className = 'mod-picker-cat';
    const title = document.createElement('div');
    title.className = 'mod-picker-cat-title';
    title.textContent = cat.label;
    const grid = document.createElement('div');
    grid.className = 'mod-picker-grid';

    for (const def of Object.values(MODIFIER_DEFS)) {
      if (def.category !== cat.id) continue;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'action-btn mod-picker-item';
      btn.dataset.modType = def.type;
      btn.title = def.description;
      btn.textContent = def.label;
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
          notifyChanged(target, { syncUI: true });
          setStatus(`Modificador "${def.label}" agregado.`);
        }
      });
      grid.appendChild(btn);
    }

    section.append(title, grid);
    pickerEl.appendChild(section);
  }
}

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
  renderPicker(pickerEl, mesh);

  listEl.innerHTML = '';
  if (!mesh || !mods.length) return;

  mods.forEach((mod, idx) => {
    const def = MODIFIER_DEFS[mod.type];
    const card = document.createElement('div');
    card.className = `constraint-card modifier-card${mod.enabled === false ? ' is-disabled' : ''}`;
    card.dataset.modifierId = mod.id;

    const head = document.createElement('div');
    head.className = 'constraint-card-head';

    const collapseBtn = document.createElement('button');
    collapseBtn.type = 'button';
    collapseBtn.className = 'mod-icon-btn';
    collapseBtn.title = mod.collapsed ? 'Expandir' : 'Contraer';
    collapseBtn.textContent = mod.collapsed ? '▸' : '▾';
    collapseBtn.addEventListener('click', () => {
      mod.collapsed = !mod.collapsed;
      syncModifiersInspectorUI(mesh);
    });

    const toggle = document.createElement('input');
    toggle.type = 'checkbox';
    toggle.checked = mod.enabled !== false;
    toggle.title = 'Mostrar u ocultar modificador en el visor';
    toggle.addEventListener('change', () => {
      const before = snapshotMeshModelingState(mesh);
      toggleMeshModifier(mesh, mod.id, toggle.checked);
      pushHistoryIfChanged(mesh, before, `${toggle.checked ? 'Activar' : 'Ocultar'} ${mod.name}`);
      notifyChanged(mesh, { syncUI: true });
    });

    const title = document.createElement('span');
    title.className = 'constraint-card-title';
    title.textContent = mod.name || def?.label || mod.type;

    const badge = document.createElement('span');
    badge.className = `constraint-type-badge${def?.category === 'deform' ? ' is-green' : ''}`;
    badge.textContent = def?.shortLabel || mod.type;

    const actions = document.createElement('div');
    actions.className = 'mod-head-actions';

    const mkBtn = (txt, tip, disabled, onClick) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'mod-icon-btn';
      b.textContent = txt;
      b.title = tip;
      b.setAttribute('aria-label', tip);
      b.disabled = disabled;
      b.addEventListener('click', onClick);
      return b;
    };

    const upBtn = mkBtn('↑', 'Subir en la pila', idx === 0, () => {
      const before = snapshotMeshModelingState(mesh);
      if (moveMeshModifier(mesh, mod.id, -1)) {
        pushHistoryIfChanged(mesh, before, `Mover ${mod.name}`);
        notifyChanged(mesh, { syncUI: true });
      }
    });
    const downBtn = mkBtn('↓', 'Bajar en la pila', idx === mods.length - 1, () => {
      const before = snapshotMeshModelingState(mesh);
      if (moveMeshModifier(mesh, mod.id, 1)) {
        pushHistoryIfChanged(mesh, before, `Mover ${mod.name}`);
        notifyChanged(mesh, { syncUI: true });
      }
    });
    const dupBtn = mkBtn('⧉', 'Duplicar modificador', false, () => {
      const before = snapshotMeshModelingState(mesh);
      if (duplicateMeshModifier(mesh, mod.id)) {
        pushHistoryIfChanged(mesh, before, `Duplicar ${mod.name}`);
        notifyChanged(mesh, { syncUI: true });
        setStatus(`Modificador "${mod.name}" duplicado.`);
      }
    });
    const applyBtn = mkBtn('✓', 'Aplicar (hornear hasta este modificador)', false, () => {
      const before = snapshotMeshModelingState(mesh);
      if (applyMeshModifier(mesh, mod.id)) {
        pushHistoryIfChanged(mesh, before, `Aplicar ${mod.name}`);
        notifyChanged(mesh, { syncUI: true });
        setStatus(`Modificador "${mod.name}" aplicado en la geometría.`);
      }
    });
    const delBtn = mkBtn('×', 'Eliminar modificador', false, () => {
      const before = snapshotMeshModelingState(mesh);
      if (removeMeshModifier(mesh, mod.id)) {
        pushHistoryIfChanged(mesh, before, `Eliminar ${mod.name}`);
        notifyChanged(mesh, { syncUI: true });
        setStatus(`Modificador "${mod.name}" eliminado.`);
      }
    });
    delBtn.classList.add('is-danger');

    actions.append(upBtn, downBtn, dupBtn, applyBtn, delBtn);
    head.append(collapseBtn, toggle, title, badge, actions);
    card.appendChild(head);

    if (!mod.collapsed) {
      const body = document.createElement('div');
      body.className = 'constraint-card-body';
      buildModifierControls(body, mesh, mod);
      if (mod._warning) {
        const warn = document.createElement('div');
        warn.className = 'mod-warning-msg';
        warn.textContent = mod._warning;
        body.appendChild(warn);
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
    const pickerEl = document.getElementById('modifiers-add-picker');
    renderPicker(pickerEl, mesh);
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
}
