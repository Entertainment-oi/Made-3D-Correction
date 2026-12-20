import {
  CONSTRAINT_AXES,
  computeMagnetSnapPoints,
  estimateAutoStrokeLimits,
  applyHydraulicAssembly,
  removeHydraulicAssembly,
  evaluateSceneConstraints,
  setConstraintPreviewDraft,
} from '../../../src/modules/rigging.js';
import { setStatus } from '../../dom.js';
import { viewport, sceneStore } from '../../store.js';
import { markViewportDirty } from '../../viewport.js';

let _el = null;
let _draft = null;
let _minimized = false;
let _jointSeq = 1;
let _rigSeq = 1;
let _savedSnapshot = new Map();
let _originalRigBackup = null;
let _onChanged = null;
let _distTimer = null;

function nodeLabel(node, fallback = 'Sin vincular') {
  if (!node) return fallback;
  return node.name || `Objeto #${node.id}`;
}

function captureNodeTransform(node) {
  if (!node || _savedSnapshot.has(node)) return;
  _savedSnapshot.set(node, {
    pos: [node.position?.x || 0, node.position?.y || 0, node.position?.z || 0],
    quat: [
      node.quaternion?.x || 0,
      node.quaternion?.y || 0,
      node.quaternion?.z || 0,
      node.quaternion?.w ?? 1,
    ],
  });
}

function captureDraftTransforms(draft) {
  if (!draft) return;
  if (draft.anchorA) captureNodeTransform(draft.anchorA);
  if (draft.anchorB) captureNodeTransform(draft.anchorB);
  if (Array.isArray(draft.intermediates)) {
    draft.intermediates.forEach((n) => captureNodeTransform(n));
  }
  if (Array.isArray(draft.joints)) {
    draft.joints.forEach((j) => captureNodeTransform(j?.node));
  }
}

function restoreSnapshots() {
  for (const [node, snap] of _savedSnapshot.entries()) {
    if (!node) continue;
    if (node.position) node.position.set(snap.pos[0], snap.pos[1], snap.pos[2]);
    if (node.quaternion) node.quaternion.set(snap.quat[0], snap.quat[1], snap.quat[2], snap.quat[3]);
    node.updateMatrixWorld?.(true, true);
  }
  _savedSnapshot.clear();
}

function computeCurrentDist(draft) {
  if (!draft?.anchorA || !draft?.anchorB) return null;
  draft.anchorA.updateWorldMatrix(true, false);
  draft.anchorB.updateWorldMatrix(true, false);
  const ma = draft.anchorA.matrixWorld?.elements;
  const mb = draft.anchorB.matrixWorld?.elements;
  if (!ma || !mb) return null;
  return Math.hypot(mb[12] - ma[12], mb[13] - ma[13], mb[14] - ma[14]);
}

function syncPreview() {
  if (!_draft || !viewport.scene) {
    setConstraintPreviewDraft(null);
    return;
  }
  captureDraftTransforms(_draft);
  setConstraintPreviewDraft(_draft);
  if (_draft.livePreview) {
    applyHydraulicAssembly(_draft, viewport.scene, { isPreview: true });
  } else {
    removeHydraulicAssembly(viewport.scene, _draft.rigId);
    evaluateSceneConstraints(viewport.scene);
  }
  markViewportDirty(5);
}

function applySnapToJoint(joint, snapMode) {
  if (!joint?.node) return;
  const snap = computeMagnetSnapPoints(joint.node);
  joint.snapMode = snapMode;
  joint.markerRadius = snap.radius;
  if (snapMode === 'tipA') {
    joint.localOffset = [...snap.tipALocal];
  } else if (snapMode === 'tipB') {
    joint.localOffset = [...snap.tipBLocal];
  } else {
    joint.localOffset = [...snap.centerLocal];
  }
}

function rotateAxisPreset(preset, angleDeg = 0) {
  const rad = (Number(angleDeg) || 0) * (Math.PI / 180);
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  if (preset === 'x') return [c, s, 0];
  if (preset === 'y') return [s, c, 0];
  // Por defecto plano vertical en Z (giro izquierda/derecha o arriba/abajo)
  return [s, 0, c];
}

function makeDraggable(panel, handle) {
  let dragging = false;
  let startX = 0;
  let startY = 0;
  let origLeft = 0;
  let origTop = 0;

  handle.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button, input, select')) return;
    dragging = true;
    handle.setPointerCapture?.(e.pointerId);
    const rect = panel.getBoundingClientRect();
    panel.style.right = 'auto';
    panel.style.bottom = 'auto';
    panel.style.left = `${rect.left}px`;
    panel.style.top = `${rect.top}px`;
    origLeft = rect.left;
    origTop = rect.top;
    startX = e.clientX;
    startY = e.clientY;
  });

  handle.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const maxL = Math.max(8, window.innerWidth - panel.offsetWidth - 8);
    const maxT = Math.max(8, window.innerHeight - 44);
    const nextL = Math.max(8, Math.min(maxL, origLeft + (e.clientX - startX)));
    const nextT = Math.max(8, Math.min(maxT, origTop + (e.clientY - startY)));
    panel.style.left = `${nextL}px`;
    panel.style.top = `${nextT}px`;
  });

  const stop = (e) => {
    if (!dragging) return;
    dragging = false;
    try {
      handle.releasePointerCapture?.(e.pointerId);
    } catch {
      /* ignore */
    }
  };
  handle.addEventListener('pointerup', stop);
  handle.addEventListener('pointercancel', stop);
}

function ensureContainer() {
  if (_el && document.body.contains(_el)) return _el;
  const el = document.createElement('aside');
  el.id = 'hydraulic-wizard-panel';
  el.className = 'hydraulic-wizard';
  el.setAttribute('aria-label', 'Asistente de hidráulico');
  el.hidden = true;
  document.body.appendChild(el);
  _el = el;
  return el;
}

function updateLiveDistReadout() {
  if (!_el || !_draft || _el.hidden) return;
  const el = _el.querySelector('.hyd-live-dist');
  if (!el) return;
  const d = computeCurrentDist(_draft);
  el.textContent = d === null ? '—' : `${d.toFixed(2)} m`;
}

function render() {
  const panel = ensureContainer();
  if (!_draft) {
    panel.hidden = true;
    setConstraintPreviewDraft(null);
    if (_distTimer) {
      clearInterval(_distTimer);
      _distTimer = null;
    }
    return;
  }

  panel.hidden = false;
  panel.classList.toggle('is-minimized', _minimized);
  panel.innerHTML = '';

  // Cabecera arrastrable
  const head = document.createElement('div');
  head.className = 'hyd-head';

  const titleWrap = document.createElement('div');
  titleWrap.className = 'hyd-title-wrap';
  const dot = document.createElement('span');
  dot.className = 'hyd-dot';
  const title = document.createElement('span');
  title.className = 'hyd-title';
  title.textContent = _minimized ? `${_draft.name} · En vivo` : 'Asistente Hidráulico';
  titleWrap.append(dot, title);

  const headActions = document.createElement('div');
  headActions.className = 'hyd-head-actions';
  const minBtn = document.createElement('button');
  minBtn.type = 'button';
  minBtn.className = 'hyd-icon-btn';
  minBtn.title = _minimized ? 'Expandir asistente' : 'Minimizar para probar en el visor';
  minBtn.textContent = _minimized ? '▢' : '–';
  minBtn.addEventListener('click', () => {
    _minimized = !_minimized;
    render();
  });

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'hyd-icon-btn';
  closeBtn.title = 'Cancelar sin guardar';
  closeBtn.textContent = '×';
  closeBtn.addEventListener('click', () => closeHydraulicWizard({ save: false }));

  headActions.append(minBtn, closeBtn);
  head.append(titleWrap, headActions);
  panel.appendChild(head);
  makeDraggable(panel, head);

  if (_minimized) {
    return;
  }

  const body = document.createElement('div');
  body.className = 'hyd-body';

  // Nombre del conjunto
  const nameRow = document.createElement('div');
  nameRow.className = 'hyd-field-row';
  const nameInput = document.createElement('input');
  nameInput.type = 'text';
  nameInput.className = 'input-text hyd-name-input';
  nameInput.value = _draft.name;
  nameInput.placeholder = 'Nombre del hidráulico';
  nameInput.addEventListener('input', () => {
    _draft.name = nameInput.value;
  });
  nameRow.appendChild(nameInput);
  body.appendChild(nameRow);

  // Cadena A -> Intermedios (N) -> B
  const chainSec = document.createElement('div');
  chainSec.className = 'hyd-section';
  const chainHead = document.createElement('div');
  chainHead.className = 'hyd-section-head';
  const chainLbl = document.createElement('span');
  chainLbl.textContent = 'Cadena de piezas';
  const addMidBtn = document.createElement('button');
  addMidBtn.type = 'button';
  addMidBtn.className = 'mini-btn';
  addMidBtn.textContent = '+ Intermedio';
  addMidBtn.addEventListener('click', () => {
    _draft.intermediates.push(null);
    render();
    syncPreview();
  });
  chainHead.append(chainLbl, addMidBtn);
  chainSec.appendChild(chainHead);

  const makeSlotRow = (badgeTxt, badgeCls, node, { onBind, onMoveUp, onMoveDown, onRemove } = {}) => {
    const row = document.createElement('div');
    row.className = 'hyd-slot-row';

    const badge = document.createElement('span');
    badge.className = `hyd-slot-badge ${badgeCls}`;
    badge.textContent = badgeTxt;

    const name = document.createElement('span');
    name.className = `hyd-slot-name${node ? '' : ' is-empty'}`;
    name.textContent = nodeLabel(node);
    name.title = nodeLabel(node);

    const bindBtn = document.createElement('button');
    bindBtn.type = 'button';
    bindBtn.className = 'hyd-bind-btn';
    bindBtn.textContent = 'Vincular';
    bindBtn.title = 'Vincular el objeto seleccionado ahora en el visor';
    bindBtn.addEventListener('click', onBind);

    row.append(badge, name, bindBtn);

    if (onMoveUp) {
      const upBtn = document.createElement('button');
      upBtn.type = 'button';
      upBtn.className = 'hyd-mini-icon';
      upBtn.textContent = '↑';
      upBtn.title = 'Subir en la cadena';
      upBtn.addEventListener('click', onMoveUp);
      row.appendChild(upBtn);
    }
    if (onMoveDown) {
      const dnBtn = document.createElement('button');
      dnBtn.type = 'button';
      dnBtn.className = 'hyd-mini-icon';
      dnBtn.textContent = '↓';
      dnBtn.title = 'Bajar en la cadena';
      dnBtn.addEventListener('click', onMoveDown);
      row.appendChild(dnBtn);
    }
    if (onRemove) {
      const rmBtn = document.createElement('button');
      rmBtn.type = 'button';
      rmBtn.className = 'hyd-mini-icon is-danger';
      rmBtn.textContent = '×';
      rmBtn.title = 'Quitar de la cadena';
      rmBtn.addEventListener('click', onRemove);
      row.appendChild(rmBtn);
    }
    return row;
  };

  // Punto A
  chainSec.appendChild(
    makeSlotRow('A', 'is-a', _draft.anchorA, {
      onBind: () => {
        const sel = sceneStore.selected;
        if (!sel) {
          setStatus('Selecciona en el visor la pieza para el punto A.', true);
          return;
        }
        _draft.anchorA = sel;
        captureNodeTransform(sel);
        syncPreview();
        render();
        setStatus(`Punto A vinculado: ${nodeLabel(sel)}`);
      },
    })
  );

  // Intermedios (0..N)
  _draft.intermediates.forEach((mNode, idx) => {
    chainSec.appendChild(
      makeSlotRow(`M${idx + 1}`, 'is-m', mNode, {
        onBind: () => {
          const sel = sceneStore.selected;
          if (!sel) {
            setStatus(`Selecciona la pieza para M${idx + 1}.`, true);
            return;
          }
          _draft.intermediates[idx] = sel;
          captureNodeTransform(sel);
          syncPreview();
          render();
          setStatus(`Intermedio M${idx + 1} vinculado: ${nodeLabel(sel)}`);
        },
        onMoveUp:
          idx > 0
            ? () => {
                const tmp = _draft.intermediates[idx - 1];
                _draft.intermediates[idx - 1] = _draft.intermediates[idx];
                _draft.intermediates[idx] = tmp;
                syncPreview();
                render();
              }
            : null,
        onMoveDown:
          idx < _draft.intermediates.length - 1
            ? () => {
                const tmp = _draft.intermediates[idx + 1];
                _draft.intermediates[idx + 1] = _draft.intermediates[idx];
                _draft.intermediates[idx] = tmp;
                syncPreview();
                render();
              }
            : null,
        onRemove: () => {
          _draft.intermediates.splice(idx, 1);
          syncPreview();
          render();
        },
      })
    );
  });

  // Punto B
  chainSec.appendChild(
    makeSlotRow('B', 'is-b', _draft.anchorB, {
      onBind: () => {
        const sel = sceneStore.selected;
        if (!sel) {
          setStatus('Selecciona en el visor la pieza para el punto B.', true);
          return;
        }
        _draft.anchorB = sel;
        captureNodeTransform(sel);
        syncPreview();
        render();
        setStatus(`Punto B vinculado: ${nodeLabel(sel)}`);
      },
    })
  );

  // Eje frontal
  const axRow = document.createElement('div');
  axRow.className = 'hyd-inline-row';
  const axLbl = document.createElement('span');
  axLbl.className = 'hyd-mini-lbl';
  axLbl.textContent = 'Eje de los tubos:';
  const axSel = document.createElement('select');
  axSel.className = 'input-select hyd-axis-select';
  CONSTRAINT_AXES.forEach((ax) => {
    const opt = document.createElement('option');
    opt.value = ax.id;
    opt.textContent = ax.label;
    if (_draft.axis === ax.id) opt.selected = true;
    axSel.appendChild(opt);
  });
  axSel.addEventListener('change', () => {
    _draft.axis = axSel.value;
    syncPreview();
  });
  axRow.append(axLbl, axSel);
  chainSec.appendChild(axRow);
  body.appendChild(chainSec);

  // Sección Articulaciones R / R2 (círculos verdes pequeños con imán)
  const jSec = document.createElement('div');
  jSec.className = 'hyd-section';
  const jHead = document.createElement('div');
  jHead.className = 'hyd-section-head';
  const jLbl = document.createElement('span');
  jLbl.textContent = 'Articulaciones (R / R2)';
  const jBtns = document.createElement('div');
  jBtns.className = 'hyd-btn-pair';

  const addJoint = (type) => {
    const targetNode = sceneStore.selected || _draft.anchorB || _draft.anchorA;
    if (!targetNode) {
      setStatus('Selecciona un objeto primero para poner R o R2.', true);
      return;
    }
    const j = {
      id: `j_${Date.now().toString(36)}_${_jointSeq++}`,
      type,
      node: targetNode,
      localOffset: [0, 0, 0],
      axisDir: [0, 0, 1],
      axisPreset: 'z',
      axisAngle: 0,
      snapMode: 'center',
      markerRadius: 0.22,
      lockAxes: true,
      restQuat: targetNode.quaternion
        ? [targetNode.quaternion.x, targetNode.quaternion.y, targetNode.quaternion.z, targetNode.quaternion.w]
        : [0, 0, 0, 1],
    };
    applySnapToJoint(j, 'center');
    _draft.joints.push(j);
    _draft.selectedJointId = j.id;
    syncPreview();
    render();
    setStatus(`${type} agregado en ${nodeLabel(targetNode)} (imán al centro).`);
  };

  const addR = document.createElement('button');
  addR.type = 'button';
  addR.className = 'mini-btn hyd-green-btn';
  addR.textContent = '+ R';
  addR.title = 'Bisagra de 1 eje (círculo verde vertical)';
  addR.addEventListener('click', () => addJoint('R'));

  const addR2 = document.createElement('button');
  addR2.type = 'button';
  addR2.className = 'mini-btn hyd-green-btn';
  addR2.textContent = '+ R2';
  addR2.title = 'Rótula libre (cruz verde como luces)';
  addR2.addEventListener('click', () => addJoint('R2'));

  jBtns.append(addR, addR2);
  jHead.append(jLbl, jBtns);
  jSec.appendChild(jHead);

  if (_draft.joints.length === 0) {
    const hint = document.createElement('div');
    hint.className = 'hyd-empty-hint';
    hint.textContent = 'Agrega puntos verdes R (1 eje) o R2 (libre) en tus piezas con imán al centro o puntas.';
    jSec.appendChild(hint);
  } else {
    _draft.joints.forEach((j) => {
      const card = document.createElement('div');
      card.className = `hyd-joint-card${_draft.selectedJointId === j.id ? ' is-active' : ''}`;
      card.addEventListener('click', () => {
        if (_draft.selectedJointId !== j.id) {
          _draft.selectedJointId = j.id;
          syncPreview();
          render();
        }
      });

      const top = document.createElement('div');
      top.className = 'hyd-joint-top';

      const typeBtn = document.createElement('button');
      typeBtn.type = 'button';
      typeBtn.className = 'hyd-joint-badge';
      typeBtn.textContent = j.type;
      typeBtn.title = 'Pulsa para alternar entre R (1 eje) y R2 (libre)';
      typeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        j.type = j.type === 'R' ? 'R2' : 'R';
        syncPreview();
        render();
      });

      const jName = document.createElement('span');
      jName.className = 'hyd-slot-name';
      jName.textContent = nodeLabel(j.node);

      const snapBtns = document.createElement('div');
      snapBtns.className = 'hyd-snap-group';
      [
        ['center', 'C', 'Imán al centro'],
        ['tipA', 'P1', 'Imán a punta 1'],
        ['tipB', 'P2', 'Imán a punta 2'],
      ].forEach(([mode, lbl, titleTxt]) => {
        const sb = document.createElement('button');
        sb.type = 'button';
        sb.className = `hyd-snap-btn${j.snapMode === mode ? ' is-on' : ''}`;
        sb.textContent = lbl;
        sb.title = titleTxt;
        sb.addEventListener('click', (e) => {
          e.stopPropagation();
          applySnapToJoint(j, mode);
          syncPreview();
          render();
        });
        snapBtns.appendChild(sb);
      });

      const rm = document.createElement('button');
      rm.type = 'button';
      rm.className = 'hyd-mini-icon is-danger';
      rm.textContent = '×';
      rm.addEventListener('click', (e) => {
        e.stopPropagation();
        _draft.joints = _draft.joints.filter((item) => item.id !== j.id);
        if (_draft.selectedJointId === j.id) _draft.selectedJointId = null;
        syncPreview();
        render();
      });

      top.append(typeBtn, jName, snapBtns, rm);
      card.appendChild(top);

      // Si está seleccionada esta articulación, mostrar ajuste fino de giro del círculo (para R)
      if (_draft.selectedJointId === j.id && j.type === 'R') {
        const rotRow = document.createElement('div');
        rotRow.className = 'hyd-joint-sub';
        const presetSel = document.createElement('select');
        presetSel.className = 'input-select hyd-axis-select';
        [
          ['z', 'Plano Z'],
          ['x', 'Plano X'],
          ['y', 'Plano Y'],
        ].forEach(([val, txt]) => {
          const o = document.createElement('option');
          o.value = val;
          o.textContent = txt;
          if ((j.axisPreset || 'z') === val) o.selected = true;
          presetSel.appendChild(o);
        });
        presetSel.addEventListener('change', (e) => {
          e.stopPropagation();
          j.axisPreset = presetSel.value;
          j.axisDir = rotateAxisPreset(j.axisPreset, j.axisAngle || 0);
          syncPreview();
        });

        const angRange = document.createElement('input');
        angRange.type = 'range';
        angRange.min = '-90';
        angRange.max = '90';
        angRange.step = '1';
        angRange.value = String(j.axisAngle || 0);
        angRange.className = 'hyd-range';
        angRange.title = 'Girar dirección del círculo R';
        angRange.addEventListener('input', (e) => {
          e.stopPropagation();
          j.axisAngle = Number(angRange.value) || 0;
          j.axisDir = rotateAxisPreset(j.axisPreset || 'z', j.axisAngle);
          syncPreview();
        });

        rotRow.append(presetSel, angRange);
        card.appendChild(rotRow);
      }

      jSec.appendChild(card);
    });
  }
  body.appendChild(jSec);

  // Sección Topes automáticos (no se salen los tubos + hacer fuerza)
  const limSec = document.createElement('div');
  limSec.className = 'hyd-section';
  const limHead = document.createElement('div');
  limHead.className = 'hyd-section-head';
  const limLbl = document.createElement('span');
  limLbl.textContent = 'Topes de recorrido';
  const autoBtn = document.createElement('button');
  autoBtn.type = 'button';
  autoBtn.className = 'mini-btn';
  autoBtn.textContent = 'Auto Mín / Máx';
  autoBtn.title = 'Calcular automáticamente el recorrido seguro para que no se salgan los tubos';
  autoBtn.addEventListener('click', () => {
    const res = estimateAutoStrokeLimits(_draft.intermediates, _draft.anchorA, _draft.anchorB);
    _draft.useMinDist = true;
    _draft.useMaxDist = true;
    _draft.minDist = res.minDist;
    _draft.maxDist = res.maxDist;
    syncPreview();
    render();
    setStatus(`Topes calculados: Mín ${res.minDist} m · Máx ${res.maxDist} m.`);
  });
  limHead.append(limLbl, autoBtn);
  limSec.appendChild(limHead);

  const limGrid = document.createElement('div');
  limGrid.className = 'constraint-limits-row';
  const makeLim = (flagKey, valKey, txt) => {
    const lbl = document.createElement('label');
    lbl.className = 'constraint-lim-item';
    const chk = document.createElement('input');
    chk.type = 'checkbox';
    chk.checked = Boolean(_draft[flagKey]);
    const span = document.createElement('span');
    span.textContent = txt;
    const num = document.createElement('input');
    num.type = 'number';
    num.step = '0.05';
    num.min = '0';
    num.className = 'constraint-lim-num';
    num.value = String(_draft[valKey] ?? 0.4);
    num.disabled = !chk.checked;
    chk.addEventListener('change', () => {
      _draft[flagKey] = chk.checked;
      num.disabled = !chk.checked;
      syncPreview();
    });
    num.addEventListener('input', () => {
      const v = Number(num.value);
      if (Number.isFinite(v) && v >= 0) {
        _draft[valKey] = v;
        syncPreview();
      }
    });
    lbl.append(chk, span, num);
    return lbl;
  };
  limGrid.append(
    makeLim('useMinDist', 'minDist', 'Mín'),
    makeLim('useMaxDist', 'maxDist', 'Máx')
  );
  limSec.appendChild(limGrid);

  const distRow = document.createElement('div');
  distRow.className = 'hyd-dist-row';
  const dLabel = document.createElement('span');
  dLabel.textContent = 'Distancia actual:';
  const dVal = document.createElement('span');
  dVal.className = 'hyd-live-dist';
  const curD = computeCurrentDist(_draft);
  dVal.textContent = curD === null ? '—' : `${curD.toFixed(2)} m`;
  distRow.append(dLabel, dVal);
  limSec.appendChild(distRow);

  const enforceLbl = document.createElement('label');
  enforceLbl.className = 'check-row';
  const enforceChk = document.createElement('input');
  enforceChk.type = 'checkbox';
  enforceChk.checked = _draft.enforceStroke !== false;
  enforceChk.addEventListener('change', () => {
    _draft.enforceStroke = enforceChk.checked;
    syncPreview();
  });
  enforceLbl.append(enforceChk, ' Frenar objeto/brazo en los topes (real)');
  limSec.appendChild(enforceLbl);

  const liveLbl = document.createElement('label');
  liveLbl.className = 'check-row';
  const liveChk = document.createElement('input');
  liveChk.type = 'checkbox';
  liveChk.checked = Boolean(_draft.livePreview);
  liveChk.addEventListener('change', () => {
    _draft.livePreview = liveChk.checked;
    syncPreview();
  });
  liveLbl.append(liveChk, ' Probar en vivo antes de guardar');
  limSec.appendChild(liveLbl);

  body.appendChild(limSec);
  panel.appendChild(body);

  // Pie: Cancelar / Guardar restricción
  const foot = document.createElement('div');
  foot.className = 'hyd-foot';
  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'action-btn';
  cancelBtn.textContent = 'Cancelar';
  cancelBtn.addEventListener('click', () => closeHydraulicWizard({ save: false }));

  const saveBtn = document.createElement('button');
  saveBtn.type = 'button';
  saveBtn.className = 'action-btn is-accent';
  saveBtn.textContent = 'Guardar restricción';
  saveBtn.addEventListener('click', () => closeHydraulicWizard({ save: true }));

  foot.append(cancelBtn, saveBtn);
  panel.appendChild(foot);

  if (!_distTimer) {
    _distTimer = setInterval(updateLiveDistReadout, 180);
  }
}

export function openHydraulicWizard({ assembly = null, onChanged = null } = {}) {
  _onChanged = onChanged || _onChanged;
  _minimized = false;
  _savedSnapshot.clear();
  _originalRigBackup = assembly
    ? {
        rigId: assembly.rigId,
        name: assembly.name,
        anchorA: assembly.anchorA,
        intermediates: assembly.intermediates.map((m) => m.node).filter(Boolean),
        anchorB: assembly.anchorB,
        joints: assembly.joints.map((j) => ({ ...j })),
        useMinDist: Boolean(assembly.useMinDist),
        minDist: assembly.minDist,
        useMaxDist: Boolean(assembly.useMaxDist),
        maxDist: assembly.maxDist,
        enforceStroke: assembly.enforceStroke !== false,
        axis: assembly.axis || '+y',
      }
    : null;

  if (assembly) {
    _draft = {
      ..._originalRigBackup,
      intermediates: [..._originalRigBackup.intermediates],
      joints: _originalRigBackup.joints.map((j) => ({ ...j })),
      livePreview: true,
      selectedJointId: _originalRigBackup.joints[0]?.id || null,
    };
  } else {
    const selList = Array.isArray(sceneStore.selectedList) ? sceneStore.selectedList.filter(Boolean) : [];
    let anchorA = null;
    let anchorB = null;
    let intermediates = [];
    if (selList.length >= 2) {
      anchorA = selList[0];
      anchorB = selList[selList.length - 1];
      intermediates = selList.slice(1, -1);
    } else if (sceneStore.selected) {
      anchorA = sceneStore.selected;
    }
    const auto = estimateAutoStrokeLimits(intermediates, anchorA, anchorB);
    _draft = {
      rigId: `hyd_${Date.now().toString(36)}_${_rigSeq++}`,
      name: `Hidráulico ${_rigSeq - 1}`,
      anchorA,
      intermediates,
      anchorB,
      joints: [],
      useMinDist: true,
      minDist: auto.minDist,
      useMaxDist: true,
      maxDist: auto.maxDist,
      enforceStroke: true,
      axis: '+y',
      livePreview: true,
      selectedJointId: null,
    };
  }

  captureDraftTransforms(_draft);
  render();
  syncPreview();
}

export function closeHydraulicWizard({ save = false } = {}) {
  if (!_draft) return;
  const activeRigId = _draft.rigId;

  if (save) {
    if (!_draft.anchorA || !_draft.anchorB) {
      setStatus('Vincula al menos el Punto A y el Punto B antes de guardar.', true);
      return;
    }
    applyHydraulicAssembly(_draft, viewport.scene, { isPreview: false });
    setStatus(`Restricción "${_draft.name}" guardada.`);
  } else {
    removeHydraulicAssembly(viewport.scene, activeRigId);
    if (_originalRigBackup) {
      applyHydraulicAssembly(_originalRigBackup, viewport.scene, { isPreview: false });
    }
    restoreSnapshots();
    if (viewport.scene) evaluateSceneConstraints(viewport.scene);
    setStatus('Cambios del asistente descartados.');
  }

  _draft = null;
  _originalRigBackup = null;
  _savedSnapshot.clear();
  setConstraintPreviewDraft(null);
  if (_distTimer) {
    clearInterval(_distTimer);
    _distTimer = null;
  }
  render();
  markViewportDirty(6);
  if (typeof _onChanged === 'function') _onChanged();
}

export function isHydraulicWizardOpen() {
  return Boolean(_draft);
}
