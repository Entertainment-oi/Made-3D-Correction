import { clientToLocalPoint } from '../made3d.module.js';
import { dom, escapeHtml, setStatus } from './dom.js';
import { viewport, compositorEditor, cameraView, timeline } from './store.js';
import { ensureLazyPanel, registerLazyPanelBinder } from './ui/lazyPanels.js';
import { ShaderNodeCanvas } from './shader/nodeCanvas.js';
import { ShaderGraphHistory } from './shader/shaderHistory.js';
import {
  COMPOSITOR_NODE_CATEGORIES,
  COMPOSITOR_NODE_DEFS,
  COMPOSITOR_SOCKET_TYPES,
  COMPOSITOR_TEMPLATES,
  areCompositorSocketsCompatible,
  createCompositorNodeInstance,
  cloneCompositorGraph,
  createDefaultCompositorGraph,
  evaluateCompositorGraph,
  getCompositorKeyframeCount,
  removeCompositorKeyframeAt,
  setCompositorKeyframe,
} from '../src/compositor/compositorGraph.js';
import { resizeRenderer } from './viewport.js';

export const COMPOSITOR_GRAPH_STORAGE_KEY = 'made3d_compositor_graph_v1';
export const COMPOSITOR_PRESETS_STORAGE_KEY = 'made3d_compositor_presets_v1';
const COMP_HISTORY_ID = 'scene_compositor';

let _canvas = null;
const _compHistory = new ShaderGraphHistory({ maxDepth: 60, cloneFn: cloneCompositorGraph });
let _graph = null;
let _useViewer = false;
let _callbacks = {
  syncPopoverMode: null,
  onCompositorChanged: null,
};

export function registerCompositorCallbacks({ syncPopoverMode = null, onCompositorChanged = null } = {}) {
  if (syncPopoverMode) _callbacks.syncPopoverMode = syncPopoverMode;
  if (onCompositorChanged) _callbacks.onCompositorChanged = onCompositorChanged;
}

export function loadStoredCompositorGraph() {
  if (typeof localStorage === 'undefined') return createDefaultCompositorGraph('cinematic');
  try {
    const raw = localStorage.getItem(COMPOSITOR_GRAPH_STORAGE_KEY);
    if (!raw) return createDefaultCompositorGraph('cinematic');
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.nodes) || !parsed.nodes.length) {
      return createDefaultCompositorGraph('cinematic');
    }
    return cloneCompositorGraph(parsed);
  } catch (_) {
    return createDefaultCompositorGraph('cinematic');
  }
}

export function saveStoredCompositorGraph(graph) {
  if (typeof localStorage === 'undefined' || !graph) return;
  try {
    localStorage.setItem(COMPOSITOR_GRAPH_STORAGE_KEY, JSON.stringify(cloneCompositorGraph(graph)));
  } catch (_) {}
}

export function getCompositorGraph() {
  if (!_graph) {
    _graph = loadStoredCompositorGraph();
  }
  return _graph;
}

export function isUsingCompositorViewer() {
  return _useViewer;
}

export function setUseCompositorViewer(flag) {
  _useViewer = Boolean(flag);
  syncViewerButton();
  updateCompositorStatusUI();
  notifyCompositorChanged();
}

export function listUserCompositorPresets() {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(COMPOSITOR_PRESETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((p) => p && p.id && p.name && p.graph && Array.isArray(p.graph.nodes));
  } catch (_) {
    return [];
  }
}

function writeUserCompositorPresets(list) {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(COMPOSITOR_PRESETS_STORAGE_KEY, JSON.stringify(list));
  } catch (_) {}
}

export function saveUserCompositorPreset(name) {
  const cleanName = String(name || '').trim().slice(0, 36);
  if (!cleanName) return null;
  const list = listUserCompositorPresets();
  const preset = {
    id: `cp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    savedAt: Date.now(),
    graph: cloneCompositorGraph(getCompositorGraph()),
  };
  list.unshift(preset);
  writeUserCompositorPresets(list.slice(0, 24));
  return preset;
}

export function deleteUserCompositorPreset(id) {
  const next = listUserCompositorPresets().filter((p) => p.id !== id);
  writeUserCompositorPresets(next);
  return next;
}

export function applyUserCompositorPreset(id) {
  const preset = listUserCompositorPresets().find((p) => p.id === id);
  if (!preset) return false;
  _compHistory.push(COMP_HISTORY_ID, getCompositorGraph(), `Preset ${preset.name}`);
  _graph = cloneCompositorGraph(preset.graph);
  saveStoredCompositorGraph(_graph);
  syncCompositorUI({ fit: true });
  notifyCompositorChanged();
  return preset;
}

export function getEvaluatedCompositor(opts = {}) {
  const g = getCompositorGraph();
  const hasKfs = getCompositorKeyframeCount(g) > 0;
  const time = opts.time !== undefined ? opts.time : (hasKfs ? (Number(timeline?.currentTime) || 0) : null);
  const useViewer = opts.useViewer !== undefined ? opts.useViewer : _useViewer;
  return evaluateCompositorGraph(g, { useViewer, time });
}

export function syncCompositorAnimationAt(time = timeline?.currentTime) {
  const g = getCompositorGraph();
  const kfCount = getCompositorKeyframeCount(g);
  if (kfCount <= 0) return false;
  const mode = viewport.shadingMode || 'rendered';
  const opts = viewport.shadingOptions;
  const compMode = mode === 'material' ? opts?.mpCompositor : (mode === 'rendered' ? opts?.rdCompositor : 'disabled');
  const active = compMode === 'always' || (compMode === 'camera' && Boolean(cameraView?.camViewLocked));
  if (viewport.renderer) {
    if (active) {
      const evalRes = evaluateCompositorGraph(g, { useViewer: _useViewer, time: Number(time) || 0 });
      viewport.renderer.compositorParams = evalRes.connected ? evalRes.gpu : { enabled: false };
      viewport._dirtyFrames = Math.max(viewport._dirtyFrames || 0, 2);
    } else {
      viewport.renderer.compositorParams = { enabled: false };
    }
  }
  syncKeyframeButton();
  return true;
}

export function notifyCompositorChanged() {
  _callbacks.onCompositorChanged?.(getEvaluatedCompositor());
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('made3d:compositor-changed'));
  }
}

function getWorkspaceEl() {
  return dom.compEditorPanel?.parentElement || document.querySelector('.workspace');
}

function clampSplitRatio(val) {
  const n = Number(val);
  if (!Number.isFinite(n)) return 0.42;
  return Math.max(0.22, Math.min(0.72, n));
}

function scheduleLayoutRefresh({ fit = false } = {}) {
  requestAnimationFrame(() => {
    resizeRenderer();
    if (fit) {
      _canvas?.fitView({ keepAutoFit: true });
    } else {
      _canvas?._renderWires();
    }
  });
}

function updateCompositorStatusUI(evalRes = null) {
  if (!dom.compStatusBadge) return;
  const g = getCompositorGraph();
  const res = evalRes || evaluateCompositorGraph(g);
  const warns = res?.warnings || [];
  if (warns.length) {
    dom.compStatusBadge.textContent = warns[0];
    dom.compStatusBadge.classList.add('is-warn');
  } else {
    const nCount = g.nodes?.length || 0;
    const lCount = g.links?.length || 0;
    dom.compStatusBadge.textContent = `${nCount}n · ${lCount}c`;
    dom.compStatusBadge.classList.remove('is-warn');
  }
}

function syncCompositorUseNodesButton() {
  if (!dom.btnCompUseNodes) return;
  const mode = viewport.shadingMode || 'rendered';
  const opts = viewport.shadingOptions;
  const compMode = mode === 'material' ? opts?.mpCompositor : (mode === 'rendered' ? opts?.rdCompositor : 'disabled');
  const on = compMode === 'always' || compMode === 'camera';
  dom.btnCompUseNodes.classList.toggle('is-active', on);
  dom.btnCompUseNodes.textContent = compMode === 'always' ? 'Activo: Siempre' : (compMode === 'camera' ? 'Activo: Cámara' : 'Usar nodos');
}

function syncViewerButton() {
  if (!dom.btnCompViewer) return;
  const g = getCompositorGraph();
  const hasViewer = Boolean(g.nodes?.some((n) => n.type === 'viewer'));
  dom.btnCompViewer.classList.toggle('is-active', _useViewer);
  dom.btnCompViewer.textContent = _useViewer ? (hasViewer ? 'Viendo: Viewer' : 'Viewer (sin nodo)') : 'Viewer';
}

function nodeHasKeyframeAt(graph, nodeId, time) {
  if (!graph?.keyframes || !nodeId) return false;
  const t = Math.max(0, Number(time) || 0);
  const prefix = `${nodeId}:`;
  for (const [key, list] of Object.entries(graph.keyframes)) {
    if (!key.startsWith(prefix) || !Array.isArray(list)) continue;
    if (list.some((kf) => Math.abs(kf.time - t) < 0.015)) return true;
  }
  return false;
}

function syncKeyframeButton() {
  if (!dom.btnCompKeyframe) return;
  const g = getCompositorGraph();
  const total = getCompositorKeyframeCount(g);
  const selId = _canvas?.selectedNodeId || null;
  const t = Number(timeline?.currentTime) || 0;
  const hasAtNow = selId ? nodeHasKeyframeAt(g, selId, t) : false;
  dom.btnCompKeyframe.classList.toggle('is-active', hasAtNow);
  dom.btnCompKeyframe.textContent = total > 0 ? `◆ Key (${total})` : '◆ Key';
  dom.btnCompKeyframe.title = hasAtNow
    ? `Quitar keyframe del nodo en ${t.toFixed(2)}s`
    : `Guardar keyframe del nodo seleccionado en ${t.toFixed(2)}s`;
}

export function toggleCompositorKeyframe() {
  const g = getCompositorGraph();
  const selId = _canvas?.selectedNodeId || null;
  const node = selId ? g.nodes?.find((n) => n.id === selId) : null;
  if (!node) {
    setStatus('Selecciona un nodo (ej. Glare, DOF, Desenfoque) para animar sus valores.');
    return false;
  }
  const def = COMPOSITOR_NODE_DEFS[node.type];
  const floatInputs = (def?.inputs || []).filter((inp) => inp.type === 'float');
  if (!floatInputs.length) {
    setStatus(`El nodo "${def?.title || node.type}" no tiene parámetros numéricos animables.`);
    return false;
  }
  const t = Math.max(0, Number(timeline?.currentTime) || 0);
  _compHistory.push(COMP_HISTORY_ID, g, 'Keyframe compositor');
  if (nodeHasKeyframeAt(g, node.id, t)) {
    const removed = removeCompositorKeyframeAt(g, t, node.id);
    saveStoredCompositorGraph(g);
    syncKeyframeButton();
    syncUndoRedoButtons();
    notifyCompositorChanged();
    setStatus(`Se quitaron ${removed} keyframe(s) de ${def.title} en ${t.toFixed(2)}s`);
    return true;
  }
  let added = 0;
  for (const inp of floatInputs) {
    const val = node.inputValues?.[inp.id] ?? inp.default;
    if (setCompositorKeyframe(g, t, node.id, inp.id, val)) added++;
  }
  saveStoredCompositorGraph(g);
  syncKeyframeButton();
  syncUndoRedoButtons();
  notifyCompositorChanged();
  setStatus(`Keyframe guardado (${added} param.) para ${def.title} en ${t.toFixed(2)}s`);
  return true;
}

export function syncCompositorSplitLayout() {
  const ws = getWorkspaceEl();
  const active = Boolean(compositorEditor.active);
  if (compositorEditor.previewCollapsed && compositorEditor.panelCollapsed) {
    compositorEditor.panelCollapsed = false;
  }
  const previewCollapsed = active && Boolean(compositorEditor.previewCollapsed);
  const panelCollapsed = active && Boolean(compositorEditor.panelCollapsed);
  const swapSides = active && Boolean(compositorEditor.swapSides);
  compositorEditor.splitRatio = clampSplitRatio(compositorEditor.splitRatio);

  if (ws) {
    ws.classList.toggle('is-comp-mode', active);
    ws.classList.toggle('is-comp-swapped', swapSides);
    ws.classList.toggle('is-comp-preview-collapsed', previewCollapsed);
    ws.classList.toggle('is-comp-panel-collapsed', panelCollapsed);
    if (active) {
      ws.style.setProperty('--shader-preview-basis', `${(compositorEditor.splitRatio * 100).toFixed(2)}%`);
    } else if (!ws.classList.contains('is-shader-mode')) {
      ws.style.removeProperty('--shader-preview-basis');
    }
  }

  if (dom.viewportWrap) {
    dom.viewportWrap.classList.toggle('is-comp-preview', active);
  }
  if (dom.compEditorPanel) dom.compEditorPanel.hidden = !active;
  if (dom.compSplitResizer) dom.compSplitResizer.hidden = !active || previewCollapsed || panelCollapsed;
  if (dom.btnCompRestorePreview) dom.btnCompRestorePreview.hidden = !previewCollapsed;
  if (dom.btnCompRestorePanel) dom.btnCompRestorePanel.hidden = !panelCollapsed;
  if (dom.btnCompTogglePreview) dom.btnCompTogglePreview.classList.toggle('is-active', !compositorEditor.previewCollapsed);
  if (dom.btnCompSwapSides) dom.btnCompSwapSides.classList.toggle('is-active', Boolean(compositorEditor.swapSides));
  if (dom.btnCompTogglePanel) dom.btnCompTogglePanel.classList.toggle('is-active', !compositorEditor.panelCollapsed);
  syncCompositorUseNodesButton();
}

function syncUndoRedoButtons() {
  if (dom.btnCompUndo) dom.btnCompUndo.disabled = !_compHistory.canUndo(COMP_HISTORY_ID);
  if (dom.btnCompRedo) dom.btnCompRedo.disabled = !_compHistory.canRedo(COMP_HISTORY_ID);
}

export function undoCompositorGraph() {
  const restored = _compHistory.undo(COMP_HISTORY_ID, getCompositorGraph());
  if (!restored) return false;
  _graph = restored.graph;
  saveStoredCompositorGraph(_graph);
  _canvas?.setGraph(_graph, { fit: false, preserveSelection: true });
  updateCompositorStatusUI();
  syncUndoRedoButtons();
  notifyCompositorChanged();
  if (restored.label) setStatus(`Deshecho: ${restored.label}`);
  return true;
}

export function redoCompositorGraph() {
  const restored = _compHistory.redo(COMP_HISTORY_ID, getCompositorGraph());
  if (!restored) return false;
  _graph = restored.graph;
  saveStoredCompositorGraph(_graph);
  _canvas?.setGraph(_graph, { fit: false, preserveSelection: true });
  updateCompositorStatusUI();
  syncUndoRedoButtons();
  notifyCompositorChanged();
  if (restored.label) setStatus(`Rehecho: ${restored.label}`);
  return true;
}

export function ensureCompositorCanvas() {
  if (_canvas || !dom.compositorNodeStage) return _canvas;
  _canvas = new ShaderNodeCanvas(dom.compositorNodeStage, {
    nodeDefs: COMPOSITOR_NODE_DEFS,
    socketTypes: COMPOSITOR_SOCKET_TYPES,
    areCompatible: areCompositorSocketsCompatible,
    createNodeInstance: createCompositorNodeInstance,
    cloneGraph: cloneCompositorGraph,
    nonDeletableLabel: 'Los nodos Render Layers y Composite no se pueden eliminar.',
    onChange({ graph, commitHistory, beforeGraph, label }) {
      if (commitHistory && beforeGraph) {
        _compHistory.push(COMP_HISTORY_ID, beforeGraph, label || 'Editar compositor');
        syncUndoRedoButtons();
      }
      _graph = cloneCompositorGraph(graph);
      saveStoredCompositorGraph(_graph);
      updateCompositorStatusUI();
      notifyCompositorChanged();
    },
    onLayoutChange(graph, meta = null) {
      if (meta?.commitHistory && meta.beforeGraph) {
        _compHistory.push(COMP_HISTORY_ID, meta.beforeGraph, meta.label || 'Mover nodo');
        syncUndoRedoButtons();
      }
      _graph = cloneCompositorGraph(graph);
      saveStoredCompositorGraph(_graph);
    },
    onSelectionChange(sel) {
      if (dom.btnCompDelNode) {
        const canDel = Boolean(sel?.deletableNode || sel?.linkId);
        dom.btnCompDelNode.disabled = !canDel;
        dom.btnCompDelNode.title = sel?.linkId ? 'Quitar cable seleccionado' : 'Eliminar nodo seleccionado';
      }
      syncKeyframeButton();
    },
    onViewChange({ zoom }) {
      if (dom.btnCompFit && Number.isFinite(zoom)) {
        const pct = Math.round(zoom * 100);
        dom.btnCompFit.textContent = `${pct}%`;
      }
    },
    onStatus(msg) {
      setStatus(msg, true);
    },
  });
  return _canvas;
}

export function syncCompositorUI({ fit = false } = {}) {
  syncCompositorUseNodesButton();
  syncViewerButton();
  syncKeyframeButton();
  syncUndoRedoButtons();
  if (compositorEditor.active && dom.compositorNodeStage) {
    const canvas = ensureCompositorCanvas();
    canvas.setGraph(getCompositorGraph(), { fit });
  }
  updateCompositorStatusUI();
}

export function setCompositorModeLayout(active) {
  compositorEditor.active = Boolean(active);
  syncCompositorSplitLayout();

  if (compositorEditor.active) {
    syncCompositorUI({ fit: true });
    if (
      !dom.compEditorPanel &&
      typeof document !== 'undefined' &&
      typeof document.getElementById === 'function' &&
      document.getElementById('viewport-wrap')
    ) {
      void ensureLazyPanel('compositor').then(() => {
        if (compositorEditor.active) {
          syncCompositorSplitLayout();
          syncCompositorUI({ fit: true });
          scheduleLayoutRefresh({ fit: true });
        }
      });
    }
    scheduleLayoutRefresh({ fit: true });
  } else {
    closeCompositorPopovers();
    requestAnimationFrame(() => resizeRenderer());
  }
}

export function openCompositorEditor() {
  if (_callbacks.syncPopoverMode) {
    _callbacks.syncPopoverMode('compositor');
  } else {
    setCompositorModeLayout(true);
  }
}

function resetPopoverPosition(pop) {
  if (!pop) return;
  pop.style.left = '';
  pop.style.top = '';
  pop.style.right = '';
  pop.style.bottom = '';
}

function closeCompositorPopovers() {
  if (dom.popCompAddNode) {
    dom.popCompAddNode.hidden = true;
    resetPopoverPosition(dom.popCompAddNode);
  }
  if (dom.popCompTemplates) {
    dom.popCompTemplates.hidden = true;
    resetPopoverPosition(dom.popCompTemplates);
  }
  dom.btnCompAddNode?.classList.remove('is-active');
  dom.btnCompTemplates?.classList.remove('is-active');
}

function buildAddNodeMenu(filterText = '') {
  if (!dom.compAddNodeList) return;
  dom.compAddNodeList.innerHTML = '';
  const q = String(filterText || '').trim().toLowerCase();

  for (const cat of COMPOSITOR_NODE_CATEGORIES) {
    const items = Object.values(COMPOSITOR_NODE_DEFS).filter((d) => {
      if (d.deletable === false) return false;
      if (d.category !== cat.id) return false;
      if (!q) return true;
      return d.title.toLowerCase().includes(q) || d.type.toLowerCase().includes(q);
    });
    if (!items.length) continue;

    const grp = document.createElement('div');
    grp.className = 'sn-picker-group';
    const title = document.createElement('div');
    title.className = 'sn-picker-title';
    title.style.setProperty('--cat-col', cat.color);
    title.textContent = cat.label;
    grp.appendChild(title);

    const grid = document.createElement('div');
    grid.className = 'sn-picker-grid';
    for (const def of items) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sn-picker-item';
      btn.textContent = def.title;
      btn.addEventListener('click', () => {
        ensureCompositorCanvas()?.addNode(def.type);
        closeCompositorPopovers();
      });
      grid.appendChild(btn);
    }
    grp.appendChild(grid);
    dom.compAddNodeList.appendChild(grp);
  }

  if (!dom.compAddNodeList.children.length) {
    const empty = document.createElement('div');
    empty.className = 'sn-picker-empty';
    empty.textContent = 'No se encontraron nodos.';
    dom.compAddNodeList.appendChild(empty);
  }
}

function buildTemplatesMenu() {
  if (!dom.compTemplatesList) return;
  dom.compTemplatesList.innerHTML = '';

  const userPresets = listUserCompositorPresets();
  if (userPresets.length) {
    const uHead = document.createElement('div');
    uHead.className = 'comp-preset-section-label';
    uHead.textContent = 'Mis presets';
    dom.compTemplatesList.appendChild(uHead);

    for (const preset of userPresets) {
      const row = document.createElement('div');
      row.className = 'comp-user-preset-row';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sn-tpl-item';
      const nCount = preset.graph?.nodes?.length || 0;
      const kfCount = getCompositorKeyframeCount(preset.graph);
      const meta = kfCount > 0 ? `${nCount} nodos · ${kfCount} keyframes` : `${nCount} nodos`;
      btn.innerHTML = `<strong>${escapeHtml(preset.name)}</strong><small>${meta}</small>`;
      btn.addEventListener('click', () => {
        applyUserCompositorPreset(preset.id);
        closeCompositorPopovers();
        setStatus(`Preset "${preset.name}" aplicado`);
      });

      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'comp-user-preset-del';
      del.title = `Eliminar preset "${preset.name}"`;
      del.setAttribute('aria-label', `Eliminar preset ${preset.name}`);
      del.textContent = '×';
      del.addEventListener('click', (e) => {
        e.stopPropagation();
        deleteUserCompositorPreset(preset.id);
        buildTemplatesMenu();
        setStatus(`Preset "${preset.name}" eliminado`);
      });

      row.appendChild(btn);
      row.appendChild(del);
      dom.compTemplatesList.appendChild(row);
    }

    const bHead = document.createElement('div');
    bHead.className = 'comp-preset-section-label';
    bHead.textContent = 'Preajustes';
    dom.compTemplatesList.appendChild(bHead);
  }

  for (const tpl of COMPOSITOR_TEMPLATES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'sn-tpl-item';
    btn.innerHTML = `<strong>${escapeHtml(tpl.name)}</strong><small>${escapeHtml(tpl.description)}</small>`;
    btn.addEventListener('click', () => {
      _compHistory.push(COMP_HISTORY_ID, getCompositorGraph(), `Plantilla ${tpl.name}`);
      _graph = createDefaultCompositorGraph(tpl.id);
      saveStoredCompositorGraph(_graph);
      syncCompositorUI({ fit: true });
      notifyCompositorChanged();
      closeCompositorPopovers();
      setStatus(`Plantilla "${tpl.name}" cargada en el Compositor`);
    });
    dom.compTemplatesList.appendChild(btn);
  }
}

let _domBound = false;
function bindCompositorDom() {
  if (_domBound || !dom.compEditorPanel) return;
  _domBound = true;
  buildAddNodeMenu('');
  buildTemplatesMenu();

  dom.btnCompUseNodes?.addEventListener('click', async () => {
    const { getViewportShadingMode, getViewportShadingOptions, updateShadingOptions } = await import('./ui/shadingBar.js');
    const mode = getViewportShadingMode();
    if (mode !== 'material' && mode !== 'rendered') {
      setStatus('El Compositor se aplica en Material Preview y Procesado.');
      return;
    }
    const key = mode === 'material' ? 'mpCompositor' : 'rdCompositor';
    const cur = getViewportShadingOptions()[key];
    const next = cur === 'disabled' ? 'always' : (cur === 'always' ? 'camera' : 'disabled');
    updateShadingOptions({ [key]: next });
    syncCompositorUseNodesButton();
  });

  dom.btnCompViewer?.addEventListener('click', () => {
    setUseCompositorViewer(!_useViewer);
    const hasViewer = Boolean(getCompositorGraph().nodes?.some((n) => n.type === 'viewer'));
    if (_useViewer && !hasViewer) {
      setStatus('Añade un nodo "Viewer (Previa)" desde + Nodo para previsualizar cualquier punto.');
    } else if (_useViewer) {
      setStatus('Mostrando salida del nodo Viewer.');
    } else {
      setStatus('Mostrando salida final de Composite.');
    }
  });

  dom.btnCompKeyframe?.addEventListener('click', () => toggleCompositorKeyframe());

  dom.btnCompAddNode?.addEventListener('click', (e) => {
    e.stopPropagation();
    const open = dom.popCompAddNode?.hidden;
    closeCompositorPopovers();
    if (dom.popCompAddNode && open) {
      if (dom.compAddSearch) dom.compAddSearch.value = '';
      buildAddNodeMenu('');
      dom.popCompAddNode.hidden = false;
      dom.btnCompAddNode.classList.add('is-active');
    }
  });

  dom.compAddSearch?.addEventListener('input', () => buildAddNodeMenu(dom.compAddSearch.value));

  dom.btnCompTemplates?.addEventListener('click', (e) => {
    e.stopPropagation();
    const open = dom.popCompTemplates?.hidden;
    closeCompositorPopovers();
    if (dom.popCompTemplates && open) {
      buildTemplatesMenu();
      dom.popCompTemplates.hidden = false;
      dom.btnCompTemplates.classList.add('is-active');
    }
  });

  const handleSavePreset = () => {
    const raw = dom.compPresetNameInput?.value || '';
    const saved = saveUserCompositorPreset(raw);
    if (!saved) {
      setStatus('Escribe un nombre para guardar tu preset.', true);
      return;
    }
    if (dom.compPresetNameInput) dom.compPresetNameInput.value = '';
    buildTemplatesMenu();
    setStatus(`Preset "${saved.name}" guardado`);
  };
  dom.btnCompSavePreset?.addEventListener('click', handleSavePreset);
  dom.compPresetNameInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSavePreset();
    }
  });

  dom.btnCompReset?.addEventListener('click', () => {
    _compHistory.push(COMP_HISTORY_ID, getCompositorGraph(), 'Restablecer compositor');
    _graph = createDefaultCompositorGraph('cinematic');
    saveStoredCompositorGraph(_graph);
    syncCompositorUI({ fit: true });
    notifyCompositorChanged();
    setStatus('Compositor restablecido a Cinematográfico.');
  });

  dom.btnCompUndo?.addEventListener('click', () => undoCompositorGraph());
  dom.btnCompRedo?.addEventListener('click', () => redoCompositorGraph());
  dom.btnCompDelNode?.addEventListener('click', () => _canvas?.deleteSelected());
  dom.btnCompZoomIn?.addEventListener('click', () => _canvas?.zoomBy(1.16));
  dom.btnCompZoomOut?.addEventListener('click', () => _canvas?.zoomBy(0.86));
  dom.btnCompFit?.addEventListener('click', () => _canvas?.fitView());

  dom.btnCompTogglePreview?.addEventListener('click', () => {
    compositorEditor.previewCollapsed = !compositorEditor.previewCollapsed;
    if (compositorEditor.previewCollapsed) compositorEditor.panelCollapsed = false;
    syncCompositorSplitLayout();
    scheduleLayoutRefresh({ fit: false });
  });
  dom.btnCompRestorePreview?.addEventListener('click', () => {
    compositorEditor.previewCollapsed = false;
    syncCompositorSplitLayout();
    scheduleLayoutRefresh({ fit: false });
  });
  dom.btnCompTogglePanel?.addEventListener('click', () => {
    compositorEditor.panelCollapsed = !compositorEditor.panelCollapsed;
    if (compositorEditor.panelCollapsed) {
      compositorEditor.previewCollapsed = false;
      closeCompositorPopovers();
    }
    syncCompositorSplitLayout();
    scheduleLayoutRefresh({ fit: false });
  });
  dom.btnCompRestorePanel?.addEventListener('click', () => {
    compositorEditor.panelCollapsed = false;
    syncCompositorSplitLayout();
    scheduleLayoutRefresh({ fit: false });
  });
  dom.btnCompSwapSides?.addEventListener('click', () => {
    compositorEditor.swapSides = !compositorEditor.swapSides;
    syncCompositorSplitLayout();
    scheduleLayoutRefresh({ fit: false });
  });

  // Draggable split resizer
  if (dom.compSplitResizer) {
    let splitDrag = null;
    dom.compSplitResizer.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const ws = getWorkspaceEl();
      if (!ws || !compositorEditor.active) return;
      e.preventDefault();
      e.stopPropagation();
      ws.classList.add('is-resizing');
      splitDrag = { pointerId: e.pointerId };
      try { dom.compSplitResizer.setPointerCapture?.(e.pointerId); } catch (_) {}
    });
    const onMove = (e) => {
      if (!splitDrag || !compositorEditor.active) return;
      if (splitDrag.pointerId !== undefined && e.pointerId !== splitDrag.pointerId) return;
      const ws = getWorkspaceEl();
      if (!ws) return;
      if (e.cancelable) e.preventDefault();
      const w = ws.clientWidth || 1;
      const h = ws.clientHeight || 1;
      const [lx, ly] = clientToLocalPoint(ws, e, w, h);
      const isCol = typeof getComputedStyle === 'function'
        ? getComputedStyle(ws).flexDirection.startsWith('column')
        : false;
      const rawFrac = isCol ? ly / h : lx / w;
      if (!Number.isFinite(rawFrac)) return;
      const previewFrac = compositorEditor.swapSides ? 1 - rawFrac : rawFrac;
      compositorEditor.splitRatio = clampSplitRatio(previewFrac);
      ws.style.setProperty('--shader-preview-basis', `${(compositorEditor.splitRatio * 100).toFixed(2)}%`);
      resizeRenderer();
      _canvas?._renderWires();
    };
    const endDrag = (e) => {
      if (!splitDrag) return;
      if (e?.pointerId !== undefined && splitDrag.pointerId !== undefined && e.pointerId !== splitDrag.pointerId) return;
      const pid = splitDrag.pointerId;
      splitDrag = null;
      getWorkspaceEl()?.classList.remove('is-resizing');
      try {
        if (pid !== undefined && dom.compSplitResizer.hasPointerCapture?.(pid)) {
          dom.compSplitResizer.releasePointerCapture(pid);
        }
      } catch (_) {}
      if (compositorEditor.active) scheduleLayoutRefresh({ fit: false });
    };
    dom.compSplitResizer.addEventListener('pointermove', onMove);
    dom.compSplitResizer.addEventListener('pointerup', endDrag);
    dom.compSplitResizer.addEventListener('pointercancel', endDrag);
    if (typeof window !== 'undefined') {
      window.addEventListener('pointermove', onMove, { passive: false, capture: true });
      window.addEventListener('pointerup', endDrag, true);
      window.addEventListener('pointercancel', endDrag, true);
      window.addEventListener('blur', () => endDrag(null));
    }
  }

  // Draggable add-node / template popovers
  const stageWrap = dom.compositorNodeStage?.parentElement;
  for (const pop of [dom.popCompAddNode, dom.popCompTemplates]) {
    if (!pop) continue;
    pop.querySelector('.sn-popover-close')?.addEventListener('click', (e) => {
      e.stopPropagation();
      closeCompositorPopovers();
    });
    const head = pop.querySelector('.sn-popover-head');
    if (head && stageWrap) {
      let popDrag = null;
      head.addEventListener('pointerdown', (e) => {
        if (e.target.closest('.sn-popover-close')) return;
        if (e.button && e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        const wrapW = stageWrap.clientWidth || 1;
        const wrapH = stageWrap.clientHeight || 1;
        const [lx, ly] = clientToLocalPoint(stageWrap, e, wrapW, wrapH);
        popDrag = {
          pointerId: e.pointerId,
          startX: lx,
          startY: ly,
          origLeft: pop.offsetLeft,
          origTop: pop.offsetTop,
        };
        pop.style.right = 'auto';
        pop.style.left = `${popDrag.origLeft}px`;
        pop.style.top = `${popDrag.origTop}px`;
        try { head.setPointerCapture(e.pointerId); } catch (_) {}
      });
      head.addEventListener('pointermove', (e) => {
        if (!popDrag || popDrag.pointerId !== e.pointerId) return;
        const wrapW = stageWrap.clientWidth || 1;
        const wrapH = stageWrap.clientHeight || 1;
        const [lx, ly] = clientToLocalPoint(stageWrap, e, wrapW, wrapH);
        const maxLeft = Math.max(4, wrapW - pop.offsetWidth - 4);
        const maxTop = Math.max(4, wrapH - pop.offsetHeight - 4);
        pop.style.left = `${Math.round(Math.max(4, Math.min(maxLeft, popDrag.origLeft + (lx - popDrag.startX))))}px`;
        pop.style.top = `${Math.round(Math.max(4, Math.min(maxTop, popDrag.origTop + (ly - popDrag.startY))))}px`;
      });
      const endPopDrag = (e) => {
        if (!popDrag || popDrag.pointerId !== e.pointerId) return;
        popDrag = null;
        try { head.releasePointerCapture(e.pointerId); } catch (_) {}
      };
      head.addEventListener('pointerup', endPopDrag);
      head.addEventListener('pointercancel', endPopDrag);
      head.addEventListener('dblclick', () => resetPopoverPosition(pop));
    }
  }

  dom.compEditorPanel?.addEventListener('pointerdown', (e) => {
    if (
      !e.target.closest('#pop-comp-add-node') &&
      !e.target.closest('#btn-comp-add-node') &&
      !e.target.closest('#pop-comp-templates') &&
      !e.target.closest('#btn-comp-templates')
    ) {
      closeCompositorPopovers();
    }
  });
}

let _controllerRegistered = false;
export function bindCompositorController() {
  if (!_controllerRegistered) {
    _controllerRegistered = true;
    registerLazyPanelBinder('compositor', () => {
      bindCompositorDom();
      if (compositorEditor.active) {
        syncCompositorSplitLayout();
        syncCompositorUI({ fit: true });
      }
    });
    if (typeof window !== 'undefined') {
      window.addEventListener('made3d:shading-changed', () => {
        if (compositorEditor.active) syncCompositorUseNodesButton();
      });
    }
  }
  bindCompositorDom();
}
