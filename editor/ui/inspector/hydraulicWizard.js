import {
  CONSTRAINT_AXES,
  computeMagnetSnapPoints,
  applyHydraulicAssembly,
  removeHydraulicAssembly,
  evaluateSceneConstraints,
  setConstraintPreviewDraft,
} from '../../../src/modules/rigging.js';
import { rectToLogicalTutorialRect } from '../tutorial.js';
import { setStatus } from '../../dom.js';
import { viewport, sceneStore } from '../../store.js';
import { markViewportDirty } from '../../viewport.js';

let _el = null;
let _draft = null;
let _minimized = false;
let _itemSeq = 1;
let _rigSeq = 1;
let _savedSnapshot = new Map();
let _originalRigBackup = null;
let _onChanged = null;
let _distTimer = null;
let _openDropdown = null; // null | 'chain' | 'limit'

function nodeLabel(node, fallback = 'Sin vincular') {
  if (!node) return fallback;
  return node.name || `Objeto #${node.id}`;
}

function getSelectedObjects() {
  const list = Array.isArray(sceneStore.selectedList)
    ? sceneStore.selectedList.filter(Boolean)
    : [];
  if (list.length > 0) return [...new Set(list)];
  return sceneStore.selected ? [sceneStore.selected] : [];
}

function summarizeNodes(nodes, emptyText = 'Sin vincular') {
  const valid = (Array.isArray(nodes) ? nodes : []).filter(Boolean);
  if (valid.length === 0) return emptyText;
  if (valid.length === 1) return nodeLabel(valid[0]);
  return `${valid.length} objetos (${nodeLabel(valid[0])}…)`;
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
  for (const it of draft.items || []) {
    for (const n of it.nodes || []) captureNodeTransform(n);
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

function getItemByKind(draft, kind) {
  return (draft?.items || []).find((it) => it.kind === kind) || null;
}

function getPrimaryNode(item) {
  return (item?.nodes || []).find(Boolean) || null;
}

function getJointTargetNode(draft, item) {
  if (!item) return null;
  if (item.bindMode === 'points') {
    const ptItem = getItemByKind(draft, item.targetPoint === 'A' ? 'A' : 'B');
    return getPrimaryNode(ptItem);
  }
  return getPrimaryNode(item);
}

function computeCurrentDist(draft) {
  const aNode = getPrimaryNode(getItemByKind(draft, 'A'));
  const bNode = getPrimaryNode(getItemByKind(draft, 'B'));
  if (!aNode || !bNode) return null;
  aNode.updateWorldMatrix(true, false);
  bNode.updateWorldMatrix(true, false);
  const ma = aNode.matrixWorld?.elements;
  const mb = bNode.matrixWorld?.elements;
  if (!ma || !mb) return null;
  return Math.hypot(mb[12] - ma[12], mb[13] - ma[13], mb[14] - ma[14]);
}

function rotateVectorEulerDeg(baseVec, rxDeg, ryDeg, rzDeg) {
  let x = baseVec[0];
  let y = baseVec[1];
  let z = baseVec[2];
  const rx = (Number(rxDeg) || 0) * (Math.PI / 180);
  const ry = (Number(ryDeg) || 0) * (Math.PI / 180);
  const rz = (Number(rzDeg) || 0) * (Math.PI / 180);

  if (Math.abs(rx) > 1e-6) {
    const c = Math.cos(rx), s = Math.sin(rx);
    const ny = y * c - z * s;
    const nz = y * s + z * c;
    y = ny; z = nz;
  }
  if (Math.abs(ry) > 1e-6) {
    const c = Math.cos(ry), s = Math.sin(ry);
    const nx = x * c + z * s;
    const nz = -x * s + z * c;
    x = nx; z = nz;
  }
  if (Math.abs(rz) > 1e-6) {
    const c = Math.cos(rz), s = Math.sin(rz);
    const nx = x * c - y * s;
    const ny = x * s + y * c;
    x = nx; y = ny;
  }
  const len = Math.hypot(x, y, z) || 1;
  return [x / len, y / len, z / len];
}

function updateJointAxisFromAngles(item) {
  const base =
    item.axisPreset === 'x' ? [1, 0, 0] : item.axisPreset === 'y' ? [0, 1, 0] : [0, 0, 1];
  item.axisDir = rotateVectorEulerDeg(base, item.rotX || 0, item.rotY || 0, item.rotZ || 0);
}

/**
 * Pequeño tirón magnético automático al mover el marcador R / R2 cerca del centro o puntas de la malla.
 */
function applyMagnetPull(item, rawOffset, node) {
  const out = [Number(rawOffset[0]) || 0, Number(rawOffset[1]) || 0, Number(rawOffset[2]) || 0];
  item.snapHit = null;
  if (!node) return out;
  const snap = computeMagnetSnapPoints(node);
  item.markerRadius = snap.radius;
  const threshold = Math.max(0.09, snap.length * 0.14);
  const candidates = [
    ['center', snap.centerLocal],
    ['tipA', snap.tipALocal],
    ['tipB', snap.tipBLocal],
  ];
  let best = null;
  let bestDist = threshold;
  for (const [mode, pt] of candidates) {
    const d = Math.hypot(out[0] - pt[0], out[1] - pt[1], out[2] - pt[2]);
    if (d < bestDist) {
      bestDist = d;
      best = { mode, pt };
    }
  }
  if (best) {
    item.snapHit = best.mode;
    item.snapMode = best.mode;
    return [
      Number(best.pt[0].toFixed(3)),
      Number(best.pt[1].toFixed(3)),
      Number(best.pt[2].toFixed(3)),
    ];
  }
  item.snapMode = 'custom';
  return [
    Number(out[0].toFixed(3)),
    Number(out[1].toFixed(3)),
    Number(out[2].toFixed(3)),
  ];
}

function buildAssemblyDraftFromWizard(draft) {
  const itemA = getItemByKind(draft, 'A');
  const itemB = getItemByKind(draft, 'B');
  const anchorA = getPrimaryNode(itemA);
  const anchorB = getPrimaryNode(itemB);
  const intermediates = [];
  const joints = [];
  const multiGroups = [];

  if (itemA?.nodes?.length > 1) {
    multiGroups.push({ primary: itemA.nodes[0], extras: itemA.nodes.slice(1) });
  }
  if (itemB?.nodes?.length > 1) {
    multiGroups.push({ primary: itemB.nodes[0], extras: itemB.nodes.slice(1) });
  }

  for (const it of draft.items || []) {
    if (it.kind === 'M') {
      const mPrimary = getPrimaryNode(it);
      if (mPrimary && mPrimary !== anchorA && mPrimary !== anchorB) {
        intermediates.push(mPrimary);
        if (it.nodes.length > 1) {
          multiGroups.push({ primary: mPrimary, extras: it.nodes.slice(1) });
        }
      }
    } else if (it.kind === 'R' || it.kind === 'R2') {
      const targetNode = getJointTargetNode(draft, it);
      if (targetNode) {
        joints.push({
          id: it.id,
          type: it.kind,
          node: targetNode,
          localOffset: Array.isArray(it.localOffset) ? [...it.localOffset] : [0, 0, 0],
          axisDir: Array.isArray(it.axisDir) ? [...it.axisDir] : [0, 0, 1],
          snapMode: it.snapMode || 'center',
          markerRadius: it.markerRadius || 0.22,
          lockAxes: true,
          restQuat: targetNode.quaternion
            ? [
                targetNode.quaternion.x,
                targetNode.quaternion.y,
                targetNode.quaternion.z,
                targetNode.quaternion.w,
              ]
            : [0, 0, 0, 1],
        });
        if (it.bindMode === 'model' && it.nodes.length > 1) {
          multiGroups.push({ primary: targetNode, extras: it.nodes.slice(1) });
        }
      }
    }
  }

  const minLim = (draft.limits || []).find((l) => l.kind === 'min' && Number.isFinite(l.value));
  const maxLim = (draft.limits || []).find((l) => l.kind === 'max' && Number.isFinite(l.value));

  return {
    rigId: draft.rigId,
    name: draft.name,
    anchorA,
    intermediates,
    anchorB,
    joints,
    multiGroups,
    useMinDist: Boolean(minLim),
    minDist: minLim ? Number(minLim.value) : 0.4,
    useMaxDist: Boolean(maxLim),
    maxDist: maxLim ? Number(maxLim.value) : 3.5,
    enforceStroke: draft.enforceStroke !== false,
    axis: draft.axis || '+y',
  };
}

function buildOverlayPreviewDraft(draft) {
  const itemA = getItemByKind(draft, 'A');
  const itemB = getItemByKind(draft, 'B');
  const anchorA = getPrimaryNode(itemA);
  const anchorB = getPrimaryNode(itemB);
  const intermediates = [];
  const joints = [];

  for (const it of draft.items || []) {
    if (it.kind === 'M') {
      const p = getPrimaryNode(it);
      if (p) intermediates.push(p);
    } else if (it.kind === 'R' || it.kind === 'R2') {
      const targetNode = getJointTargetNode(draft, it);
      if (targetNode) {
        joints.push({
          id: it.id,
          type: it.kind,
          node: targetNode,
          localOffset: Array.isArray(it.localOffset) ? [...it.localOffset] : [0, 0, 0],
          axisDir: Array.isArray(it.axisDir) ? [...it.axisDir] : [0, 0, 1],
          markerRadius: it.markerRadius || 0.22,
          snapHit: it.snapHit || null,
        });
      }
    }
  }

  return {
    rigId: draft.rigId,
    anchorA,
    intermediates,
    anchorB,
    joints,
    selectedJointId: draft.activeItemId,
  };
}

function syncPreview() {
  if (!_draft || !viewport.scene) {
    setConstraintPreviewDraft(null);
    return;
  }
  captureDraftTransforms(_draft);
  setConstraintPreviewDraft(buildOverlayPreviewDraft(_draft));
  // Mientras el asistente está abierto, NO movemos ni frenamos tus modelos
  // para que puedas acomodar todo y capturar Mínimo y Máximo libremente.
  markViewportDirty(5);
}

function markDirty() {
  if (_draft) _draft.isDirty = true;
}

function reparentPreserveWorld(child, newParent) {
  if (!child || !newParent || child === newParent || child.parent === newParent) return false;
  // Evitar ciclos (no hacer hijo a un ancestro del padre)
  let cur = newParent;
  while (cur) {
    if (cur === child) return false;
    cur = cur.parent;
  }
  // Conservar si el objeto ya está dentro de una carpeta existente distinta
  if (child.parent && child.parent.isFolder && newParent !== child.parent) {
    return false;
  }
  // Usar Object3D.reparent nativo (respeta pivotes, jerarquía y keepWorld)
  if (typeof child.reparent === 'function') {
    return child.reparent(newParent, { keepWorld: true });
  }
  child.updateWorldMatrix(true, false);
  newParent.updateWorldMatrix(true, false);
  const childMw = child.matrixWorld?.clone?.();
  if (!childMw) return false;

  newParent.add(child);
  if (typeof newParent.matrixWorld?.clone === 'function') {
    const invP = newParent.matrixWorld.clone().invert();
    invP.multiply(childMw);
    invP.decompose(child.position, child.quaternion, child.scale);
    child.updateMatrixWorld(true, true);
  }
  return true;
}

function makeDraggablePanel(panel, handle) {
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
    const nextT = Math.max(toolbarBottom(), Math.min(maxT, origTop + (e.clientY - startY)));
    panel.style.left = `${nextL}px`;
    panel.style.top = `${nextT}px`;
    panel.style.setProperty('--hyd-top', `${nextT}px`);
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

function attachRowDragHandle(handle, rowEl, itemIndex, listEl) {
  handle.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    e.preventDefault();
    _openDropdown = null;
    handle.setPointerCapture?.(e.pointerId);
    rowEl.classList.add('is-dragging');

    let slotIndex = itemIndex;
    const rows = Array.from(listEl.querySelectorAll('.hyd-row-card'));

    const onMove = (ev) => {
      rows.forEach((r) => r.classList.remove('is-drop-above', 'is-drop-below'));
      let chosen = rows.length;
      for (let i = 0; i < rows.length; i++) {
        const rect = rows[i].getBoundingClientRect();
        const mid = rect.top + rect.height * 0.5;
        if (ev.clientY < mid) {
          chosen = i;
          rows[i].classList.add('is-drop-above');
          break;
        }
      }
      if (chosen === rows.length && rows.length > 0) {
        rows[rows.length - 1].classList.add('is-drop-below');
      }
      slotIndex = chosen;
    };

    const onUp = (ev) => {
      handle.removeEventListener('pointermove', onMove);
      handle.removeEventListener('pointerup', onUp);
      handle.removeEventListener('pointercancel', onUp);
      try {
        handle.releasePointerCapture?.(ev.pointerId);
      } catch {
        /* ignore */
      }
      rowEl.classList.remove('is-dragging');
      rows.forEach((r) => r.classList.remove('is-drop-above', 'is-drop-below'));

      if (_draft) {
        const insertAt = Math.max(
          0,
          Math.min(_draft.items.length - 1, slotIndex > itemIndex ? slotIndex - 1 : slotIndex)
        );
        if (insertAt !== itemIndex) {
          const [moved] = _draft.items.splice(itemIndex, 1);
          _draft.items.splice(insertAt, 0, moved);
          markDirty();
          syncPreview();
          render();
        }
      }
    };

    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', onUp);
    handle.addEventListener('pointercancel', onUp);
  });
}

function ensureContainer() {
  if (_el && document.body.contains(_el)) return _el;
  const el = document.createElement('aside');
  el.id = 'hydraulic-wizard-panel';
  el.className = 'hydraulic-wizard';
  el.setAttribute('aria-label', 'Asistente de hidráulico');
  el.hidden = true;
  el.addEventListener('click', () => {
    if (_openDropdown) {
      _openDropdown = null;
      render();
    }
  });
  document.body.appendChild(el);
  _el = el;
  return el;
}

function updateLiveDistReadouts() {
  if (!_el || !_draft || _el.hidden) return;
  const d = computeCurrentDist(_draft);
  const txt = d === null ? '—' : `${d.toFixed(2)} m`;
  _el.querySelectorAll('.hyd-live-dist').forEach((node) => {
    node.textContent = txt;
  });
}

function createChainItem(kind, opts = {}) {
  return {
    id: opts.id || `hi_${Date.now().toString(36)}_${_itemSeq++}`,
    kind, // 'A' | 'B' | 'M' | 'R' | 'R2'
    nodes: Array.isArray(opts.nodes) ? opts.nodes.filter(Boolean) : [],
    menuOpen: false,
    // Propiedades solo para R / R2
    bindMode: opts.bindMode === 'model' ? 'model' : 'points', // 'points' | 'model'
    targetPoint: opts.targetPoint === 'A' ? 'A' : 'B',
    localOffset: Array.isArray(opts.localOffset) ? [...opts.localOffset] : [0, 0, 0],
    axisPreset: opts.axisPreset || 'z',
    rotX: Number(opts.rotX) || 0,
    rotY: Number(opts.rotY) || 0,
    rotZ: Number(opts.rotZ) || 0,
    axisDir: Array.isArray(opts.axisDir) ? [...opts.axisDir] : [0, 0, 1],
    snapMode: opts.snapMode || 'center',
    snapHit: null,
    markerRadius: Number(opts.markerRadius) || 0.22,
  };
}

function bindSelectedToItem(item) {
  if (!item) return;
  if (item.kind === 'R' || item.kind === 'R2') {
    if (item.bindMode === 'points') {
      const targetNode = getJointTargetNode(_draft, item);
      if (!targetNode) {
        setStatus(`Primero vincula el punto ${item.targetPoint} para unir ${item.kind}.`, true);
        return;
      }
      // Si no se ha movido manualmente, hacer pequeño tirón al centro del modelo
      item.localOffset = applyMagnetPull(item, item.localOffset, targetNode);
      markDirty();
      syncPreview();
      render();
      setStatus(`${item.kind} vinculado al punto ${item.targetPoint} (${nodeLabel(targetNode)}).`);
      return;
    }
  }

  const sel = getSelectedObjects();
  if (sel.length === 0) {
    setStatus('Selecciona en el visor uno o varios modelos antes de pulsar Vincular.', true);
    return;
  }
  item.nodes = sel;
  sel.forEach((n) => captureNodeTransform(n));
  if (item.kind === 'R' || item.kind === 'R2') {
    const primary = getPrimaryNode(item);
    item.localOffset = applyMagnetPull(item, item.localOffset, primary);
  }
  markDirty();
  syncPreview();
  render();
  setStatus(
    sel.length === 1
      ? `Vinculado "${nodeLabel(sel[0])}" a ${item.kind}.`
      : `${sel.length} objetos vinculados a ${item.kind}.`
  );
}

function appendSelectedToItem(item) {
  const sel = getSelectedObjects();
  if (sel.length === 0) {
    setStatus('Selecciona en el visor el modelo que deseas añadir.', true);
    return;
  }
  const set = new Set(item.nodes);
  sel.forEach((n) => {
    set.add(n);
    captureNodeTransform(n);
  });
  item.nodes = [...set];
  markDirty();
  syncPreview();
  render();
}

function unlinkSelectedFromViewport(item) {
  const sel = new Set(getSelectedObjects());
  if (sel.size === 0) {
    setStatus('Selecciona en el visor los objetos que deseas desvincular.', true);
    return;
  }
  const before = item.nodes.length;
  item.nodes = item.nodes.filter((n) => !sel.has(n));
  if (item.nodes.length !== before) {
    markDirty();
    syncPreview();
    render();
    setStatus(`Desvinculado(s) ${before - item.nodes.length} objeto(s) de ${item.kind}.`);
  } else {
    setStatus('Ninguno de los objetos seleccionados estaba vinculado aquí.', true);
  }
}

let _savePill = null;
let _savePillMin = false;

function renderSavePill() {
  if (!_savePill) {
    _savePill = document.createElement('div');
    _savePill.id = 'hyd-save-pill';
    _savePill.className = 'hyd-save-pill';
    document.body.appendChild(_savePill);
  }
  _savePill.hidden = !_draft;
  if (!_draft) return;
  _savePill.innerHTML = '';
  _savePill.classList.toggle('is-min', _savePillMin);
  const button = (className, text, label, onClick) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = className;
    b.textContent = text;
    b.title = label;
    b.setAttribute('aria-label', label);
    b.addEventListener('click', onClick);
    _savePill.appendChild(b);
  };
  const toggle = () => {
    _savePillMin = !_savePillMin;
    renderSavePill();
  };
  if (_savePillMin) {
    button('hyd-save-open', '✓', 'Mostrar botón de guardar', toggle);
  } else {
    button('hyd-save-go', 'Guardar', 'Guardar restricción', () => closeHydraulicWizard({ save: true }));
    button('hyd-save-hide', '–', 'Minimizar botón de guardar', toggle);
  }
}

/* Borde inferior de las barras superiores: el panel nunca sube más que eso. */
function toolbarBottom() {
  let bottom = 0;
  for (const node of document.querySelectorAll('header.topbar, #viewport-shading-bar')) {
    const rect = node.getBoundingClientRect();
    if (!rect.height) continue;
    const r = rectToLogicalTutorialRect(rect);
    if (r.top < 160) bottom = Math.max(bottom, r.bottom);
  }
  return Math.round(bottom || 66) + 8;
}

function render() {
  const panel = ensureContainer();
  // En horizontal cada columna tiene su propio scroll.
  const scrolls = ['.hyd-body', '.hyd-body > :nth-child(2)', '.hyd-body > :nth-child(4)'];
  const saved = scrolls.map((q) => panel.querySelector(q)?.scrollTop || 0);
  panel.style.setProperty('--hyd-top', `${toolbarBottom()}px`);
  renderSavePill();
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
  title.textContent = _minimized ? `${_draft.name} · Asistente` : 'Asistente Hidráulico';
  titleWrap.append(dot, title);

  const headActions = document.createElement('div');
  headActions.className = 'hyd-head-actions';
  const minBtn = document.createElement('button');
  minBtn.type = 'button';
  minBtn.className = 'hyd-icon-btn';
  minBtn.title = _minimized ? 'Expandir asistente' : 'Minimizar para mover modelos';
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
  makeDraggablePanel(panel, head);

  if (_minimized) return;

  const body = document.createElement('div');
  body.className = 'hyd-body';

  // Nombre
  const nameRow = document.createElement('div');
  nameRow.className = 'hyd-field-row';
  const nameInput = document.createElement('input');
  nameInput.type = 'text';
  nameInput.className = 'input-text hyd-name-input';
  nameInput.value = _draft.name;
  nameInput.placeholder = 'Nombre del hidráulico';
  nameInput.addEventListener('input', () => {
    _draft.name = nameInput.value;
    markDirty();
  });
  nameRow.appendChild(nameInput);
  body.appendChild(nameRow);

  // ==================== SECCIÓN 1: CADENA (+ menú: Intermedio / R / R2) ====================
  const chainSec = document.createElement('div');
  chainSec.className = 'hyd-section';

  const chainHead = document.createElement('div');
  chainHead.className = 'hyd-section-head';
  const chainLbl = document.createElement('span');
  chainLbl.textContent = 'Cadena de piezas';

  const plusWrap = document.createElement('div');
  plusWrap.className = 'hyd-plus-wrap';
  const plusBtn = document.createElement('button');
  plusBtn.type = 'button';
  plusBtn.className = 'hyd-plus-btn';
  plusBtn.textContent = '+';
  plusBtn.title = 'Agregar Intermedio, R o R2';
  plusBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    _openDropdown = _openDropdown === 'chain' ? null : 'chain';
    render();
  });
  plusWrap.appendChild(plusBtn);

  if (_openDropdown === 'chain') {
    const dd = document.createElement('div');
    dd.className = 'hyd-dropdown';

    const addOption = (txt, color, onPick) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'hyd-dropdown-item';
      const d = document.createElement('span');
      d.className = 'hyd-dd-dot';
      d.style.background = color;
      b.append(d, txt);
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        _openDropdown = null;
        onPick();
      });
      dd.appendChild(b);
    };

    addOption('Intermedio', '#4ade80', () => {
      const item = createChainItem('M');
      const bIdx = _draft.items.findIndex((it) => it.kind === 'B');
      if (bIdx >= 0) _draft.items.splice(bIdx, 0, item);
      else _draft.items.push(item);
      _draft.activeItemId = item.id;
      markDirty();
      syncPreview();
      render();
    });

    addOption('R (1 eje)', '#22c55e', () => {
      const item = createChainItem('R', { bindMode: 'points', targetPoint: 'B' });
      // Colocar R en las puntas (al final si A está al inicio)
      _draft.items.push(item);
      _draft.activeItemId = item.id;
      markDirty();
      syncPreview();
      render();
    });

    addOption('R2 (libre)', '#10b981', () => {
      const item = createChainItem('R2', { bindMode: 'points', targetPoint: 'B' });
      _draft.items.push(item);
      _draft.activeItemId = item.id;
      markDirty();
      syncPreview();
      render();
    });

    plusWrap.appendChild(dd);
  }

  chainHead.append(chainLbl, plusWrap);
  chainSec.appendChild(chainHead);

  // Lista reordenable con 6 puntos (⋮⋮)
  const listEl = document.createElement('div');
  listEl.className = 'hyd-chain-list';

  let mCounter = 0;
  _draft.items.forEach((item, idx) => {
    const isJoint = item.kind === 'R' || item.kind === 'R2';
    const isEndpoint = item.kind === 'A' || item.kind === 'B';
    const isActive = _draft.activeItemId === item.id;

    let badgeTxt = item.kind;
    let badgeCls = 'is-r';
    if (item.kind === 'A') badgeCls = 'is-a';
    else if (item.kind === 'B') badgeCls = 'is-b';
    else if (item.kind === 'M') {
      mCounter++;
      badgeTxt = `M${mCounter}`;
      badgeCls = 'is-m';
    }

    const card = document.createElement('div');
    card.className = `hyd-row-card${isActive ? ' is-active' : ''}`;
    card.addEventListener('click', () => {
      if (_draft.activeItemId !== item.id) {
        _draft.activeItemId = item.id;
        syncPreview();
        render();
      }
    });

    const mainRow = document.createElement('div');
    mainRow.className = 'hyd-row-main';

    // Asa de 6 puntos para arrastrar arriba/abajo
    const drag = document.createElement('span');
    drag.className = 'hyd-drag-handle';
    drag.textContent = '⋮⋮';
    drag.title = 'Arrastra arriba o abajo para cambiar el orden';
    attachRowDragHandle(drag, card, idx, listEl);

    const badge = document.createElement('span');
    badge.className = `hyd-slot-badge ${badgeCls}`;
    badge.textContent = badgeTxt;

    const name = document.createElement('span');
    let labelTxt = summarizeNodes(item.nodes);
    let isEmpty = item.nodes.length === 0;
    if (isJoint && item.bindMode === 'points') {
      const targetNode = getJointTargetNode(_draft, item);
      labelTxt = targetNode ? `En ${item.targetPoint}: ${nodeLabel(targetNode)}` : `En punto ${item.targetPoint}`;
      isEmpty = !targetNode;
    }
    name.className = `hyd-slot-name${isEmpty ? ' is-empty' : ''}`;
    name.textContent = labelTxt;
    name.title = labelTxt;

    const bindBtn = document.createElement('button');
    bindBtn.type = 'button';
    bindBtn.className = 'hyd-bind-btn';
    bindBtn.textContent = 'Vincular';
    bindBtn.title = 'Vincular los modelos seleccionados actualmente en el visor';
    bindBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      _draft.activeItemId = item.id;
      bindSelectedToItem(item);
    });

    // Menú hamburguesa (≡) para ver/desvincular objetos
    const menuBtn = document.createElement('button');
    menuBtn.type = 'button';
    menuBtn.className = `hyd-menu-btn${item.menuOpen ? ' is-on' : ''}`;
    menuBtn.textContent = '≡';
    menuBtn.title = 'Ver y desvincular objetos';
    menuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      item.menuOpen = !item.menuOpen;
      render();
    });

    mainRow.append(drag, badge, name, bindBtn, menuBtn);

    // Solo M, R y R2 se pueden borrar; A y B NO se pueden borrar
    if (!isEndpoint) {
      const rmBtn = document.createElement('button');
      rmBtn.type = 'button';
      rmBtn.className = 'hyd-mini-icon is-danger';
      rmBtn.textContent = '×';
      rmBtn.title = 'Quitar';
      rmBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        _draft.items.splice(idx, 1);
        if (_draft.activeItemId === item.id) _draft.activeItemId = null;
        markDirty();
        syncPreview();
        render();
      });
      mainRow.appendChild(rmBtn);
    }

    card.appendChild(mainRow);

    // Editor inline para R / R2 (Puntos vs Modelo + posición con imán + rotación del círculo)
    if (isJoint && isActive) {
      const sub = document.createElement('div');
      sub.className = 'hyd-row-submenu';

      // Selector Puntos / Modelo
      const seg = document.createElement('div');
      seg.className = 'hyd-mode-seg';
      const btnPts = document.createElement('button');
      btnPts.type = 'button';
      btnPts.className = `hyd-mode-btn${item.bindMode === 'points' ? ' is-on' : ''}`;
      btnPts.textContent = 'Puntos (A/B)';
      btnPts.addEventListener('click', (e) => {
        e.stopPropagation();
        item.bindMode = 'points';
        const tn = getJointTargetNode(_draft, item);
        if (tn) item.localOffset = applyMagnetPull(item, item.localOffset, tn);
        markDirty();
        syncPreview();
        render();
      });
      const btnMod = document.createElement('button');
      btnMod.type = 'button';
      btnMod.className = `hyd-mode-btn${item.bindMode === 'model' ? ' is-on' : ''}`;
      btnMod.textContent = 'Modelo';
      btnMod.addEventListener('click', (e) => {
        e.stopPropagation();
        item.bindMode = 'model';
        markDirty();
        syncPreview();
        render();
      });
      seg.append(btnPts, btnMod);
      sub.appendChild(seg);

      // Si está en Puntos, elegir A o B
      if (item.bindMode === 'points') {
        const ptRow = document.createElement('div');
        ptRow.className = 'hyd-inline-row';
        const lbl = document.createElement('span');
        lbl.className = 'hyd-mini-lbl';
        lbl.textContent = 'Anclar en:';
        const ptBtns = document.createElement('div');
        ptBtns.className = 'hyd-btn-pair';
        ['A', 'B'].forEach((k) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = `hyd-snap-btn${item.targetPoint === k ? ' is-on' : ''}`;
          b.textContent = `Punto ${k}`;
          b.addEventListener('click', (e) => {
            e.stopPropagation();
            item.targetPoint = k;
            const tn = getJointTargetNode(_draft, item);
            if (tn) item.localOffset = applyMagnetPull(item, [0, 0, 0], tn);
            markDirty();
            syncPreview();
            render();
          });
          ptBtns.appendChild(b);
        });
        ptRow.append(lbl, ptBtns);
        sub.appendChild(ptRow);
      }

      // Mover marcador (X/Y/Z) con pequeño jalón magnético automático al centro/puntas
      const targetNode = getJointTargetNode(_draft, item);
      if (item.snapHit) {
        const pill = document.createElement('span');
        pill.className = 'hyd-magnet-pill';
        pill.textContent =
          item.snapHit === 'center'
            ? 'Imán: Centro'
            : item.snapHit === 'tipA'
            ? 'Imán: Punta 1'
            : 'Imán: Punta 2';
        sub.appendChild(pill);
      }

      const xyzGrid = document.createElement('div');
      xyzGrid.className = 'hyd-xyz-grid';
      ['X', 'Y', 'Z'].forEach((axName, axIdx) => {
        const r = document.createElement('div');
        r.className = 'hyd-xyz-row';
        const l = document.createElement('span');
        l.className = 'hyd-xyz-lbl';
        l.textContent = axName;

        const rng = document.createElement('input');
        rng.type = 'range';
        rng.min = '-1.5';
        rng.max = '1.5';
        rng.step = '0.02';
        rng.className = 'hyd-range';
        rng.value = String(item.localOffset[axIdx] || 0);

        const num = document.createElement('input');
        num.type = 'number';
        num.step = '0.05';
        num.className = 'hyd-xyz-num';
        num.value = String(item.localOffset[axIdx] || 0);

        const onVal = (rawVal) => {
          const v = Number(rawVal);
          if (!Number.isFinite(v)) return;
          const next = [...item.localOffset];
          next[axIdx] = v;
          item.localOffset = applyMagnetPull(item, next, targetNode);
          rng.value = String(item.localOffset[axIdx]);
          num.value = String(item.localOffset[axIdx]);
          markDirty();
          syncPreview();
        };
        rng.addEventListener('input', (e) => {
          e.stopPropagation();
          onVal(rng.value);
        });
        rng.addEventListener('change', (e) => {
          e.stopPropagation();
          render();
        });
        num.addEventListener('change', (e) => {
          e.stopPropagation();
          onVal(num.value);
          render();
        });

        r.append(l, rng, num);
        xyzGrid.appendChild(r);
      });
      sub.appendChild(xyzGrid);

      // Si es R, rotar la dirección del círculo 3D verde
      if (item.kind === 'R') {
        const axRow = document.createElement('div');
        axRow.className = 'hyd-inline-row';
        const lbl = document.createElement('span');
        lbl.className = 'hyd-mini-lbl';
        lbl.textContent = 'Plano R:';
        const sel = document.createElement('select');
        sel.className = 'input-select hyd-axis-select';
        [
          ['z', 'Z (Izq/Der)'],
          ['x', 'X (Arr/Aba)'],
          ['y', 'Y (Horiz.)'],
        ].forEach(([val, txt]) => {
          const o = document.createElement('option');
          o.value = val;
          o.textContent = txt;
          if ((item.axisPreset || 'z') === val) o.selected = true;
          sel.appendChild(o);
        });
        sel.addEventListener('change', (e) => {
          e.stopPropagation();
          item.axisPreset = sel.value;
          updateJointAxisFromAngles(item);
          markDirty();
          syncPreview();
        });
        axRow.append(lbl, sel);
        sub.appendChild(axRow);

        const rotRow = document.createElement('div');
        rotRow.className = 'hyd-xyz-row';
        const rl = document.createElement('span');
        rl.className = 'hyd-xyz-lbl';
        rl.textContent = '°';
        const rr = document.createElement('input');
        rr.type = 'range';
        rr.min = '-90';
        rr.max = '90';
        rr.step = '1';
        rr.className = 'hyd-range';
        rr.value = String(item.rotY || 0);
        const rn = document.createElement('input');
        rn.type = 'number';
        rn.min = '-90';
        rn.max = '90';
        rn.className = 'hyd-xyz-num';
        rn.value = String(item.rotY || 0);
        const setAng = (v) => {
          item.rotY = Number(v) || 0;
          rr.value = String(item.rotY);
          rn.value = String(item.rotY);
          updateJointAxisFromAngles(item);
          markDirty();
          syncPreview();
        };
        rr.addEventListener('input', (e) => {
          e.stopPropagation();
          setAng(rr.value);
        });
        rn.addEventListener('change', (e) => {
          e.stopPropagation();
          setAng(rn.value);
        });
        rotRow.append(rl, rr, rn);
        sub.appendChild(rotRow);
      }

      card.appendChild(sub);
    }

    // Submenú hamburguesa (≡) con objetos vinculados, +, Desvincular
    if (item.menuOpen) {
      const menu = document.createElement('div');
      menu.className = 'hyd-row-submenu';
      menu.addEventListener('click', (e) => e.stopPropagation());

      if (item.nodes.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'hyd-empty-hint';
        empty.textContent = 'Ningún objeto vinculado aún.';
        menu.appendChild(empty);
      } else {
        item.nodes.forEach((n, nIdx) => {
          const row = document.createElement('div');
          row.className = 'hyd-linked-item';
          const nm = document.createElement('span');
          nm.className = 'hyd-linked-name';
          nm.textContent = nodeLabel(n);
          const rm = document.createElement('button');
          rm.type = 'button';
          rm.className = 'hyd-mini-icon is-danger';
          rm.textContent = '×';
          rm.title = 'Desvincular este objeto';
          rm.addEventListener('click', () => {
            item.nodes.splice(nIdx, 1);
            markDirty();
            syncPreview();
            render();
          });
          row.append(nm, rm);
          menu.appendChild(row);
        });
      }

      const acts = document.createElement('div');
      acts.className = 'hyd-submenu-actions';
      const addSelBtn = document.createElement('button');
      addSelBtn.type = 'button';
      addSelBtn.className = 'mini-btn hyd-green-btn';
      addSelBtn.textContent = '+ Añadir sel.';
      addSelBtn.addEventListener('click', () => appendSelectedToItem(item));

      const unlinkSelBtn = document.createElement('button');
      unlinkSelBtn.type = 'button';
      unlinkSelBtn.className = 'mini-btn';
      unlinkSelBtn.textContent = 'Desvincular sel.';
      unlinkSelBtn.addEventListener('click', () => unlinkSelectedFromViewport(item));

      acts.append(addSelBtn, unlinkSelBtn);
      menu.appendChild(acts);
      card.appendChild(menu);
    }

    listEl.appendChild(card);
  });

  chainSec.appendChild(listEl);

  // Eje longitudinal
  const axRow = document.createElement('div');
  axRow.className = 'hyd-inline-row';
  const axLbl = document.createElement('span');
  axLbl.className = 'hyd-mini-lbl';
  axLbl.textContent = 'Eje de tubos:';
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
    markDirty();
    syncPreview();
  });
  axRow.append(axLbl, axSel);
  chainSec.appendChild(axRow);
  body.appendChild(chainSec);

  // ==================== SECCIÓN 2: LÍMITES (+ menú: Mínimo / Máximo) ====================
  const limSec = document.createElement('div');
  limSec.className = 'hyd-section';

  const limHead = document.createElement('div');
  limHead.className = 'hyd-section-head';
  const limLbl = document.createElement('span');
  limLbl.textContent = 'Límites de recorrido';

  const limPlusWrap = document.createElement('div');
  limPlusWrap.className = 'hyd-plus-wrap';
  const limPlusBtn = document.createElement('button');
  limPlusBtn.type = 'button';
  limPlusBtn.className = 'hyd-plus-btn';
  limPlusBtn.textContent = '+';
  limPlusBtn.title = 'Agregar límite Mínimo o Máximo';
  limPlusBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    _openDropdown = _openDropdown === 'limit' ? null : 'limit';
    render();
  });
  limPlusWrap.appendChild(limPlusBtn);

  if (_openDropdown === 'limit') {
    const dd = document.createElement('div');
    dd.className = 'hyd-dropdown';
    [
      ['min', 'Mínimo', '#fbbf24'],
      ['max', 'Máximo', '#c084fc'],
    ].forEach(([kind, txt, col]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'hyd-dropdown-item';
      const d = document.createElement('span');
      d.className = 'hyd-dd-dot';
      d.style.background = col;
      b.append(d, txt);
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        _openDropdown = null;
        // Reemplazar si ya existía ese tipo
        _draft.limits = _draft.limits.filter((l) => l.kind !== kind);
        _draft.limits.push({ id: `lim_${kind}_${_itemSeq++}`, kind, value: null });
        markDirty();
        render();
      });
      dd.appendChild(b);
    });
    limPlusWrap.appendChild(dd);
  }

  limHead.append(limLbl, limPlusWrap);
  limSec.appendChild(limHead);

  if (_draft.limits.length === 0) {
    const hint = document.createElement('div');
    hint.className = 'hyd-empty-hint';
    hint.textContent = 'Pulsa "+" para agregar Mínimo o Máximo, mueve tu modelo y da clic en Vincular.';
    limSec.appendChild(hint);
  } else {
    _draft.limits.forEach((lim) => {
      const row = document.createElement('div');
      row.className = 'hyd-row-main';

      const bdg = document.createElement('span');
      bdg.className = `hyd-slot-badge ${lim.kind === 'min' ? 'is-lim-min' : 'is-lim-max'}`;
      bdg.textContent = lim.kind === 'min' ? 'Mín' : 'Máx';

      const valEl = document.createElement('span');
      valEl.className = `hyd-slot-name${Number.isFinite(lim.value) ? '' : ' is-empty'}`;
      if (Number.isFinite(lim.value)) {
        const num = document.createElement('input');
        num.type = 'number';
        num.step = '0.05';
        num.min = '0';
        num.className = 'hyd-lim-num-inline';
        num.value = String(Number(lim.value).toFixed(2));
        num.addEventListener('change', () => {
          const parsed = Number(num.value);
          if (Number.isFinite(parsed) && parsed >= 0) {
            lim.value = parsed;
            markDirty();
          }
        });
        valEl.appendChild(num);
      } else {
        valEl.textContent = 'Mueve y vincula';
      }

      const capBtn = document.createElement('button');
      capBtn.type = 'button';
      capBtn.className = 'hyd-bind-btn';
      capBtn.textContent = 'Vincular';
      capBtn.title = 'Guardar la distancia actual como este límite';
      capBtn.addEventListener('click', () => {
        const cur = computeCurrentDist(_draft);
        if (cur === null) {
          setStatus('Primero vincula el Punto A y el Punto B para capturar el límite.', true);
          return;
        }
        lim.value = Number(cur.toFixed(2));
        markDirty();
        render();
        setStatus(`Límite ${lim.kind === 'min' ? 'mínimo' : 'máximo'} guardado en ${lim.value} m.`);
      });

      const rmBtn = document.createElement('button');
      rmBtn.type = 'button';
      rmBtn.className = 'hyd-mini-icon is-danger';
      rmBtn.textContent = '×';
      rmBtn.addEventListener('click', () => {
        _draft.limits = _draft.limits.filter((item) => item.id !== lim.id);
        markDirty();
        render();
      });

      row.append(bdg, valEl, capBtn, rmBtn);
      limSec.appendChild(row);
    });
  }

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

  body.appendChild(limSec);
  panel.appendChild(body);
  scrolls.forEach((q, i) => {
    const node = panel.querySelector(q);
    if (node) node.scrollTop = saved[i];
  });

  if (!_distTimer) {
    _distTimer = setInterval(updateLiveDistReadouts, 180);
  }
}

export function openHydraulicWizard({ assembly = null, onChanged = null } = {}) {
  _onChanged = onChanged || _onChanged;
  _minimized = false;
  _openDropdown = null;
  _savedSnapshot.clear();

  if (assembly) {
    _originalRigBackup = {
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
    };

    const items = [
      createChainItem('A', { nodes: assembly.anchorA ? [assembly.anchorA] : [] }),
      ...assembly.intermediates.map((m) => createChainItem('M', { nodes: m?.node ? [m.node] : [] })),
      createChainItem('B', { nodes: assembly.anchorB ? [assembly.anchorB] : [] }),
      ...assembly.joints.map((j) => {
        const isA = j.node === assembly.anchorA;
        const isB = j.node === assembly.anchorB;
        return createChainItem(j.type === 'R2' ? 'R2' : 'R', {
          id: j.id,
          nodes: j.node ? [j.node] : [],
          bindMode: isA || isB ? 'points' : 'model',
          targetPoint: isA ? 'A' : 'B',
          localOffset: j.localOffset,
          axisDir: j.axisDir,
          snapMode: j.snapMode,
          markerRadius: j.markerRadius,
        });
      }),
    ];
    const limits = [];
    if (assembly.useMinDist) limits.push({ id: `lim_min_${_itemSeq++}`, kind: 'min', value: assembly.minDist });
    if (assembly.useMaxDist) limits.push({ id: `lim_max_${_itemSeq++}`, kind: 'max', value: assembly.maxDist });

    _draft = {
      rigId: assembly.rigId,
      name: assembly.name,
      items,
      limits,
      enforceStroke: assembly.enforceStroke !== false,
      axis: assembly.axis || '+y',
      activeItemId: items[0]?.id || null,
      isDirty: false,
    };
  } else {
    _originalRigBackup = null;
    // Sin auto-vincular nada: A y B empiezan vacíos hasta que el usuario seleccione y pulse Vincular
    const itemA = createChainItem('A');
    const itemB = createChainItem('B');
    _draft = {
      rigId: `hyd_${Date.now().toString(36)}_${_rigSeq++}`,
      name: `Hidráulico ${_rigSeq - 1}`,
      items: [itemA, itemB],
      limits: [],
      enforceStroke: true,
      axis: '+y',
      activeItemId: itemA.id,
      isDirty: false,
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
    const built = buildAssemblyDraftFromWizard(_draft);
    if (!built.anchorA || !built.anchorB || built.anchorA === built.anchorB) {
      setStatus('Vincula dos objetos distintos para el Punto A y el Punto B antes de guardar.', true);
      return;
    }

    // Si hay múltiples objetos vinculados al mismo slot, anidarlos como hijos del principal (sin romper carpetas existentes)
    for (const grp of built.multiGroups) {
      for (const extra of grp.extras) {
        reparentPreserveWorld(extra, grp.primary);
      }
    }

    applyHydraulicAssembly(built, viewport.scene, { isPreview: false, preservePositions: true });
    setStatus(`Restricción "${_draft.name}" guardada en su lugar.`);
  } else {
    removeHydraulicAssembly(viewport.scene, activeRigId);
    if (_originalRigBackup) {
      applyHydraulicAssembly(_originalRigBackup, viewport.scene, { isPreview: false, preservePositions: true });
    }
    restoreSnapshots();
    if (viewport.scene) evaluateSceneConstraints(viewport.scene);
    setStatus('Cambios del asistente descartados.');
  }

  _draft = null;
  _originalRigBackup = null;
  _openDropdown = null;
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
