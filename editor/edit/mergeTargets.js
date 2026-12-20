import { Raycaster } from '../../src/core/Raycaster.js';
import { MeshEditor } from '../../src/modules/modeling.js';
import { dom, setStatus } from '../dom.js';
import { viewport, sceneStore, edit, isMeshVisibleInHierarchy } from '../store.js';

const mergeTargetMeshes = new Set();
let _lastMergePrimary = null;

const mergePanelState = {
  activeTab: 'hub', // 'hub' | 'meshes' | 'vertices' | 'edges'
  listExpanded: false,
  scenePickMode: null, // null | 'meshes' | 'vertices' | 'edges'
  vertMethod: 'distance', // 'distance' | 'center'
  vertScope: 'all', // 'selected' | 'all'
  edgeMethod: 'join', // 'join' | 'bridge' | 'weld'
};

const _pickRaycaster = new Raycaster();
let _meshPickCleanup = null;
let _savedMeshPickRestore = false;

const TAB_TITLES = {
  hub: 'Fusionar',
  meshes: 'Fusionar · Mallas',
  vertices: 'Fusionar · Vértices',
  edges: 'Fusionar · Aristas',
};

function collectEditableMeshesFromNode(node, out, seen, { visibleOnly = true } = {}) {
  if (!node) return;
  const parts = typeof node.collectMeshes === 'function'
    ? node.collectMeshes({ includeSelf: true })
    : [node];
  for (const m of parts) {
    if (!m || seen.has(m)) continue;
    if (!MeshEditor.isEditable(m)) continue;
    if (visibleOnly && !isMeshVisibleInHierarchy(m)) continue;
    seen.add(m);
    out.push(m);
  }
}

export function getEditableTargets() {
  const seen = new Set();
  const out = [];
  if (sceneStore.selected) {
    collectEditableMeshesFromNode(sceneStore.selected, out, seen, { visibleOnly: true });
  }
  for (const root of sceneStore.userObjects) {
    collectEditableMeshesFromNode(root, out, seen, { visibleOnly: true });
  }
  return out;
}

export function getEditablePrimaryMesh() {
  if (MeshEditor.isEditable(sceneStore.selected)) return sceneStore.selected;
  if (sceneStore.selected) {
    const parts = sceneStore.selected.collectMeshes({ includeSelf: true }).filter(MeshEditor.isEditable);
    const visible = parts.find(isMeshVisibleInHierarchy);
    if (visible) return visible;
    if (parts.length) return parts[0];
  }
  const visibleTargets = getEditableTargets();
  if (visibleTargets.length) return visibleTargets[0];
  for (const root of sceneStore.userObjects) {
    const parts = root.collectMeshes({ includeSelf: true }).filter(MeshEditor.isEditable);
    if (parts.length) return parts[0];
  }
  return null;
}

function collectMergeableSceneMeshes() {
  const seen = new Set();
  const list = [];
  for (const root of sceneStore.userObjects) {
    if (!root) continue;
    const meshes = root.collectMeshes ? root.collectMeshes({ includeSelf: true }) : [root];
    for (const m of meshes) {
      if (!m || seen.has(m)) continue;
      if (m.isMesh && m.geometry && !m.isFloor && !m.isSkinnedMesh) {
        seen.add(m);
        list.push(m);
      }
    }
  }
  return list;
}

export function getSelectedMergeTargetMeshes() {
  const available = new Set(collectMergeableSceneMeshes());
  const out = [];
  for (const m of mergeTargetMeshes) {
    if (available.has(m)) out.push(m);
  }
  return out;
}

function pruneAndSeedMergeTargets() {
  const available = collectMergeableSceneMeshes();
  const availSet = new Set(available);

  for (const m of [...mergeTargetMeshes]) {
    if (!availSet.has(m)) mergeTargetMeshes.delete(m);
  }

  const activePrimary = edit.active && edit.editor.mesh ? edit.editor.mesh : getEditablePrimaryMesh();
  if (activePrimary && availSet.has(activePrimary) && activePrimary !== _lastMergePrimary) {
    mergeTargetMeshes.add(activePrimary);
    _lastMergePrimary = activePrimary;
  }
  for (const sel of sceneStore.selectedList) {
    if (sel && availSet.has(sel) && sceneStore.selectedList.length > 1) {
      mergeTargetMeshes.add(sel);
    }
  }
  if (!mergeTargetMeshes.size && activePrimary && availSet.has(activePrimary)) {
    mergeTargetMeshes.add(activePrimary);
  }

  return { available, activePrimary };
}

function updateMeshBadgesAndApplyBtn(availableLen) {
  const checkedCount = getSelectedMergeTargetMeshes().length;
  if (dom.editMergeMeshesCount) {
    dom.editMergeMeshesCount.textContent = String(checkedCount);
  }
  if (dom.editMergeHubMeshesBadge) {
    dom.editMergeHubMeshesBadge.textContent = String(checkedCount);
  }
  if (dom.btnEditMergeMeshes) {
    dom.btnEditMergeMeshes.disabled = !edit.active || availableLen < 2;
    dom.btnEditMergeMeshes.textContent = checkedCount >= 2 ? `Unir (${checkedCount})` : 'Unir';
  }
}

export function getMergePanelState() {
  return { ...mergePanelState };
}

export function isMergeScenePickActive() {
  return mergePanelState.scenePickMode !== null;
}

export function getMergeScenePickMode() {
  return mergePanelState.scenePickMode;
}

function syncMergeToggleButtonState() {
  if (!dom.btnEditMergeToggle) return;
  const open = Boolean(dom.popEditMerge && !dom.popEditMerge.hidden);
  const picking = isMergeScenePickActive();
  dom.btnEditMergeToggle.classList.toggle('is-active', open || picking);
  dom.btnEditMergeToggle.classList.toggle('is-picking', picking);
}

function detachMeshPickListeners() {
  if (_meshPickCleanup) {
    _meshPickCleanup();
    _meshPickCleanup = null;
  }
  if (_savedMeshPickRestore) {
    _savedMeshPickRestore = false;
    if (edit.active && !viewport.isLayoutEditor) {
      edit.editor.setEnabled(true);
    }
  }
}

function attachMeshPickListeners() {
  detachMeshPickListeners();
  const canvas = dom.canvas;
  if (!canvas) return;

  if (edit.active && edit.editor.enabled) {
    edit.editor.setEnabled(false);
    _savedMeshPickRestore = true;
  }

  const activePointers = new Set();
  let startX = 0;
  let startY = 0;
  let startTime = 0;
  let startPointerId = null;
  let cancelledByMulti = false;

  const onPointerDown = (e) => {
    if (mergePanelState.scenePickMode !== 'meshes' || !edit.active) return;
    activePointers.add(e.pointerId);
    if (activePointers.size > 1) {
      cancelledByMulti = true;
      return;
    }
    if (e.pointerType === 'mouse' && e.button !== 0) {
      cancelledByMulti = true;
      return;
    }
    cancelledByMulti = false;
    startPointerId = e.pointerId;
    startX = e.clientX;
    startY = e.clientY;
    startTime = performance.now();
  };

  const onPointerUp = (e) => {
    const wasPrimary = e.pointerId === startPointerId;
    activePointers.delete(e.pointerId);
    if (activePointers.size === 0) startPointerId = null;
    if (!wasPrimary || cancelledByMulti) return;
    if (mergePanelState.scenePickMode !== 'meshes' || !edit.active) return;

    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    const dist = Math.hypot(dx, dy);
    const dt = performance.now() - startTime;
    if (dist > 7 || dt > 600) return;

    const camera = viewport.camera;
    if (!camera) return;
    const rect = canvas.getBoundingClientRect();
    if (!(rect.width > 0 && rect.height > 0)) return;
    const ndc = {
      x: ((e.clientX - rect.left) / rect.width) * 2 - 1,
      y: -((e.clientY - rect.top) / rect.height) * 2 + 1,
    };

    const available = collectMergeableSceneMeshes();
    if (!available.length) return;
    _pickRaycaster.setFromCamera(ndc, camera);
    const hits = _pickRaycaster.intersectObjects(available, false);
    if (!hits.length) return;

    const hitMesh = hits[0].object;
    if (!hitMesh) return;
    const name = hitMesh.name || `Malla #${hitMesh.id}`;
    if (mergeTargetMeshes.has(hitMesh)) {
      mergeTargetMeshes.delete(hitMesh);
      const count = getSelectedMergeTargetMeshes().length;
      setStatus(`Quitada: ${name} (${count} elegida${count === 1 ? '' : 's'}). Toca Fusionar al terminar.`);
    } else {
      mergeTargetMeshes.add(hitMesh);
      const count = getSelectedMergeTargetMeshes().length;
      setStatus(`Elegida: ${name} (${count} elegida${count === 1 ? '' : 's'}). Toca Fusionar al terminar.`);
    }
    renderMergeTargetsList();
    syncMergePanelUI();
  };

  const onPointerCancel = (e) => {
    activePointers.delete(e.pointerId);
    if (e.pointerId === startPointerId) {
      startPointerId = null;
      cancelledByMulti = true;
    }
  };

  canvas.addEventListener('pointerdown', onPointerDown, true);
  window.addEventListener('pointerup', onPointerUp, true);
  window.addEventListener('pointercancel', onPointerCancel, true);

  _meshPickCleanup = () => {
    canvas.removeEventListener('pointerdown', onPointerDown, true);
    window.removeEventListener('pointerup', onPointerUp, true);
    window.removeEventListener('pointercancel', onPointerCancel, true);
  };
}

export function stopMergeScenePick({ resetTab = false } = {}) {
  const wasActive = mergePanelState.scenePickMode !== null;
  mergePanelState.scenePickMode = null;
  detachMeshPickListeners();
  if (resetTab) mergePanelState.activeTab = 'hub';
  syncMergeToggleButtonState();
  return wasActive;
}

export function startMergeScenePick(kind, { onCloseFlyouts } = {}) {
  const valid = kind === 'meshes' || kind === 'vertices' || kind === 'edges';
  if (!valid) return;

  detachMeshPickListeners();
  mergePanelState.activeTab = kind;
  mergePanelState.scenePickMode = kind;

  if (dom.popEditMerge) dom.popEditMerge.hidden = true;
  if (typeof onCloseFlyouts === 'function') onCloseFlyouts();
  dom.editToolBar?.classList.remove('has-open-flyout');

  if (kind === 'meshes') {
    pruneAndSeedMergeTargets();
    attachMeshPickListeners();
    const count = getSelectedMergeTargetMeshes().length;
    setStatus(
      count
        ? `Toca modelos en la escena para agregar o quitar (${count} elegido${count === 1 ? '' : 's'}). Pulsa Fusionar al terminar.`
        : 'Toca los modelos en la escena que quieras fusionar. Pulsa Fusionar al terminar.'
    );
  } else if (kind === 'vertices') {
    edit.editor.setSelectionMode('vertex');
    edit.editor.setMultiSelectMode(true);
    mergePanelState.vertScope = 'selected';
    setStatus('Toca los vértices que quieras unir. Pulsa Fusionar al terminar.');
  } else if (kind === 'edges') {
    edit.editor.setSelectionMode('edge');
    edit.editor.setMultiSelectMode(true);
    setStatus('Toca las aristas que quieras unir. Pulsa Fusionar al terminar.');
  }

  syncMergePanelUI();
  syncMergeToggleButtonState();
}

export function openMergePanelView(view = 'hub') {
  const next = view === 'meshes' || view === 'vertices' || view === 'edges' ? view : 'hub';
  mergePanelState.activeTab = next;
  if (next === 'meshes') renderMergeTargetsList();
  syncMergePanelUI();
}

export function toggleMergeMeshList(force = null) {
  mergePanelState.listExpanded = force !== null ? Boolean(force) : !mergePanelState.listExpanded;
  syncMergePanelUI();
}

export function setVertMergeMethod(method) {
  mergePanelState.vertMethod = method === 'center' ? 'center' : 'distance';
  syncMergePanelUI();
}

export function setVertMergeScope(scope) {
  mergePanelState.vertScope = scope === 'selected' ? 'selected' : 'all';
  syncMergePanelUI();
}

export function setEdgeMergeMethod(method) {
  mergePanelState.edgeMethod = method === 'bridge' || method === 'weld' ? method : 'join';
  syncMergePanelUI();
}

export function handleMergeToggleButton({ closeEditFlyouts, syncAllRanges } = {}) {
  const flyout = dom.popEditMerge;
  if (!flyout) return;

  // Si estaba eligiendo en la escena, reabrimos directamente la pestaña guardada
  if (isMergeScenePickActive()) {
    const resumeTab = mergePanelState.activeTab || 'hub';
    stopMergeScenePick({ resetTab: false });
    if (typeof closeEditFlyouts === 'function') closeEditFlyouts(flyout.id);
    flyout.hidden = false;
    openMergePanelView(resumeTab);
    if (typeof syncAllRanges === 'function') syncAllRanges(flyout);
    syncMergeToggleButtonState();
    dom.editToolBar?.classList.add('has-open-flyout');
    return;
  }

  if (!flyout.hidden) {
    flyout.hidden = true;
    mergePanelState.activeTab = 'hub';
    syncMergeToggleButtonState();
    dom.editToolBar?.classList.remove('has-open-flyout');
    return;
  }

  if (typeof closeEditFlyouts === 'function') closeEditFlyouts(flyout.id);
  mergePanelState.activeTab = 'hub';
  flyout.hidden = false;
  renderMergeTargetsList();
  syncMergePanelUI();
  if (typeof syncAllRanges === 'function') syncAllRanges(flyout);
  syncMergeToggleButtonState();
  dom.editToolBar?.classList.add('has-open-flyout');
}

export function syncMergePanelUI() {
  const tab = mergePanelState.activeTab;
  const available = collectMergeableSceneMeshes();
  const stats = edit.active && edit.editor.mesh ? edit.editor.getStats() : null;
  const vCount = stats ? (stats.selectedVerts || 0) : 0;
  const eCount = stats ? (stats.selectedEdges || 0) : 0;

  if (dom.btnEditMergeBack) dom.btnEditMergeBack.hidden = tab === 'hub';
  if (dom.editMergeTitle) dom.editMergeTitle.textContent = TAB_TITLES[tab] || 'Fusionar';

  if (dom.editMergeViewHub) dom.editMergeViewHub.hidden = tab !== 'hub';
  if (dom.editMergeViewMeshes) dom.editMergeViewMeshes.hidden = tab !== 'meshes';
  if (dom.editMergeViewVertices) dom.editMergeViewVertices.hidden = tab !== 'vertices';
  if (dom.editMergeViewEdges) dom.editMergeViewEdges.hidden = tab !== 'edges';

  // Badges del menú principal
  updateMeshBadgesAndApplyBtn(available.length);
  if (dom.editMergeHubVertsBadge) dom.editMergeHubVertsBadge.textContent = String(vCount);
  if (dom.editMergeHubEdgesBadge) dom.editMergeHubEdgesBadge.textContent = String(eCount);

  // Vista Mallas: acordeón + orgánica vs curva suave (0-1)
  if (dom.btnEditMergeListToggle) {
    dom.btnEditMergeListToggle.setAttribute('aria-expanded', mergePanelState.listExpanded ? 'true' : 'false');
  }
  if (dom.editMergeListWrap) {
    dom.editMergeListWrap.hidden = !mergePanelState.listExpanded;
  }
  const isOrganic = dom.editWeldRemesh ? dom.editWeldRemesh.checked : true;
  if (dom.editMergeOrganicOpts) dom.editMergeOrganicOpts.hidden = !isOrganic;
  if (dom.editMergeCurveOpts) dom.editMergeCurveOpts.hidden = isOrganic;

  const curveVal = Number(dom.editWeldCurveSmoothNum?.value ?? dom.editWeldCurveSmooth?.value ?? 0.5);
  dom.popEditMerge?.querySelectorAll('[data-curve-preset]').forEach((chip) => {
    const target = Number(chip.dataset.curvePreset);
    chip.classList.toggle('is-active', Number.isFinite(curveVal) && Math.abs(curveVal - target) < 0.01);
  });

  // Vista Vértices
  if (dom.editMergeVertsCount) {
    dom.editMergeVertsCount.textContent = vCount === 1
      ? '1 vértice seleccionado'
      : `${vCount} vértices seleccionados`;
  }
  if (dom.btnEditMergeVertsClear) dom.btnEditMergeVertsClear.hidden = vCount === 0;

  dom.popEditMerge?.querySelectorAll('[data-vert-merge-mode]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.vertMergeMode === mergePanelState.vertMethod);
  });
  dom.popEditMerge?.querySelectorAll('[data-vert-merge-scope]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.vertMergeScope === mergePanelState.vertScope);
  });

  if (dom.editMergeVertDistOpts) {
    dom.editMergeVertDistOpts.hidden = mergePanelState.vertMethod !== 'distance';
  }
  if (dom.editMergeVertCenterOpts) {
    dom.editMergeVertCenterOpts.hidden = mergePanelState.vertMethod !== 'center';
  }
  if (dom.editMergeVertCenterHint) {
    dom.editMergeVertCenterHint.textContent = vCount >= 2
      ? `Listo: los ${vCount} vértices elegidos se unirán en un solo punto medio.`
      : 'Elige al menos 2 vértices en la escena para unirlos al punto medio.';
  }
  const vDistVal = Number(dom.editMergeVertDist?.value ?? dom.editMergeVertDistRange?.value ?? 0.015);
  dom.popEditMerge?.querySelectorAll('[data-vert-dist]').forEach((chip) => {
    const target = Number(chip.dataset.vertDist);
    chip.classList.toggle('is-active', Number.isFinite(vDistVal) && Math.abs(vDistVal - target) < 0.0005);
  });

  if (dom.btnEditMergeVertsApply) {
    const needTwo =
      mergePanelState.vertMethod === 'center' ||
      (mergePanelState.vertMethod === 'distance' && mergePanelState.vertScope === 'selected');
    dom.btnEditMergeVertsApply.disabled = !edit.active || (needTwo && vCount < 2);
    dom.btnEditMergeVertsApply.textContent = (needTwo && vCount >= 2) ? `Unir (${vCount})` : 'Unir';
  }

  // Vista Aristas
  if (dom.editMergeEdgesCount) {
    dom.editMergeEdgesCount.textContent = eCount === 1
      ? '1 arista seleccionada'
      : `${eCount} aristas seleccionadas`;
  }
  if (dom.btnEditMergeEdgesClear) dom.btnEditMergeEdgesClear.hidden = eCount === 0;

  dom.popEditMerge?.querySelectorAll('[data-edge-merge-mode]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.edgeMergeMode === mergePanelState.edgeMethod);
  });

  if (dom.editMergeEdgeJoinOpts) {
    dom.editMergeEdgeJoinOpts.hidden = mergePanelState.edgeMethod !== 'join';
  }
  if (dom.editMergeEdgeBridgeOpts) {
    dom.editMergeEdgeBridgeOpts.hidden = mergePanelState.edgeMethod !== 'bridge';
  }
  if (dom.editMergeEdgeWeldOpts) {
    dom.editMergeEdgeWeldOpts.hidden = mergePanelState.edgeMethod !== 'weld';
  }

  const autoFill = Boolean(dom.editMergeEdgeAutofill?.checked);
  if (dom.editMergeEdgeJoinHint) {
    if (eCount === 2) {
      dom.editMergeEdgeJoinHint.textContent = 'Listo: se creará una cara limpia uniendo las 2 aristas elegidas.';
    } else if (eCount > 2) {
      dom.editMergeEdgeJoinHint.textContent = `Listo: se rellenará o creará puente con las ${eCount} aristas elegidas.`;
    } else if (autoFill) {
      dom.editMergeEdgeJoinHint.textContent = 'Sin aristas elegidas: se buscarán y rellenarán los huecos abiertos de la malla.';
    } else {
      dom.editMergeEdgeJoinHint.textContent = 'Selecciona 2 aristas para crear un triángulo o quad limpio, o un borde abierto para rellenarlo.';
    }
  }
  if (dom.editMergeEdgeBridgeHint) {
    dom.editMergeEdgeBridgeHint.textContent = eCount >= 2
      ? `Listo: intentará crear puente o rellenar usando las ${eCount} aristas seleccionadas.`
      : 'Selecciona 1 contorno abierto para rellenarlo o 2 bucles separados para crear un puente poligonal.';
  }

  const eDistVal = Number(dom.editMergeEdgeDist?.value ?? dom.editMergeEdgeDistRange?.value ?? 0.015);
  dom.popEditMerge?.querySelectorAll('[data-edge-dist]').forEach((chip) => {
    const target = Number(chip.dataset.edgeDist);
    chip.classList.toggle('is-active', Number.isFinite(eDistVal) && Math.abs(eDistVal - target) < 0.0005);
  });

  if (dom.btnEditMergeEdgesApply) {
    let disabled = !edit.active;
    if (mergePanelState.edgeMethod === 'join' && eCount < 2 && !autoFill) {
      disabled = disabled || eCount === 0;
    } else if (mergePanelState.edgeMethod === 'bridge' && eCount === 0) {
      disabled = true;
    }
    dom.btnEditMergeEdgesApply.disabled = disabled;
    dom.btnEditMergeEdgesApply.textContent = (eCount >= 2) ? `Unir (${eCount})` : 'Unir';
  }

  syncMergeToggleButtonState();
}

export function renderMergeTargetsList() {
  const container = dom.editMergeTargetsList;
  const { available, activePrimary } = pruneAndSeedMergeTargets();
  updateMeshBadgesAndApplyBtn(available.length);

  if (!container) return;
  container.innerHTML = '';

  if (available.length < 2) {
    const note = document.createElement('div');
    note.className = 'meta-text';
    note.textContent = 'Agrega al menos 2 mallas en la escena para fusionarlas.';
    container.appendChild(note);
    return;
  }

  for (const mesh of available) {
    const checked = mergeTargetMeshes.has(mesh);
    const label = document.createElement('label');
    label.className = 'merge-target-item' + (checked ? ' is-checked' : '');

    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = checked;
    cb.addEventListener('change', () => {
      if (cb.checked) mergeTargetMeshes.add(mesh);
      else mergeTargetMeshes.delete(mesh);
      label.classList.toggle('is-checked', cb.checked);
      updateMeshBadgesAndApplyBtn(available.length);
    });

    const nameSpan = document.createElement('span');
    nameSpan.className = 'merge-target-name';
    nameSpan.textContent = mesh === activePrimary
      ? `${mesh.name || `Malla #${mesh.id}`} (activa)`
      : (mesh.name || `Malla #${mesh.id}`);

    const faceCount = mesh._subsurf?.baseMesh
      ? mesh._subsurf.baseMesh.faces.length
      : Math.floor((mesh.geometry?.getStats?.().triangles) || 0);
    const countSpan = document.createElement('span');
    countSpan.className = 'merge-target-count';
    countSpan.textContent = `${faceCount}c`;

    label.append(cb, nameSpan, countSpan);
    container.appendChild(label);
  }
}

export function renderMergePickOverlay(ctx, camera, W, H) {
  if (!ctx || !camera || mergePanelState.scenePickMode !== 'meshes') return;
  const targets = getSelectedMergeTargetMeshes();
  if (!targets.length) return;
  const outliner = viewport.gizmo?.outliner;
  if (outliner && typeof outliner.drawCanvas === 'function') {
    outliner.drawCanvas(ctx, camera, targets, W, H, {
      multiSelect: true,
      multiColor: '#facc15',
      lineWidth: 2.5,
    });
  }
}
