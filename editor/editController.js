import {
  ensureEditableBase,
  getMeshSubsurf,
  canIncrementSubsurf,
  syncMeshSubsurf,
  getMeshModifiers,
} from '../src/modules/modeling.js';
import { drawLightsOverlay, drawCamerasOverlay, drawParticlesOverlay } from '../src/modules/gizmo.js';
import { drawConstraintsOverlay } from '../src/modules/rigging.js';
import { dom, setStatus, syncMeshTargetSelect, escapeHtml } from './dom.js';
import {
  viewport,
  sceneStore,
  cameraView,
  sculpt,
  edit,
  rig,
  paint,
} from './store.js';
import { history } from './history.js';
import { setSculptMode } from './sculptController.js';
import { exitCameraView } from './cameraView.js';
import { syncSelectedUI, syncAppModeUI, syncGizmoXyzPanel, renderObjectList } from './inspectorUI.js';
import { syncAllRanges } from './ui/rangeControls.js';
import { ensureLazyPanel } from './ui/lazyPanels.js';
import { registerModeDockCloseFlyouts } from './ui/modeDockBar.js';
import {
  getEditablePrimaryMesh,
  getEditableTargets,
  getSelectedMergeTargetMeshes,
  renderMergeTargetsList,
  getMergePanelState,
  isMergeScenePickActive,
  getMergeScenePickMode,
  openMergePanelView,
  toggleMergeMeshList,
  setVertMergeMethod,
  setVertMergeScope,
  setEdgeMergeMethod,
  startMergeScenePick,
  stopMergeScenePick,
  handleMergeToggleButton,
  syncMergePanelUI,
  renderMergePickOverlay,
} from './edit/mergeTargets.js';
import {
  syncSubsurfUI,
  updateEditDensityPreview,
  runEditDensityStep as runEditDensityStepImpl,
  runEditDensityScale as runEditDensityScaleImpl,
  setSelectedSubsurfOptions as setSelectedSubsurfOptionsImpl,
  stepSelectedSubsurf as stepSelectedSubsurfImpl,
  applySelectedSubsurf as applySelectedSubsurfImpl,
  simplifyObjectMesh as simplifyObjectMeshImpl,
} from './edit/subsurfDensity.js';

export {
  getEditablePrimaryMesh,
  getEditableTargets,
  getSelectedMergeTargetMeshes,
  renderMergeTargetsList,
  getMergePanelState,
  isMergeScenePickActive,
  getMergeScenePickMode,
  openMergePanelView,
  toggleMergeMeshList,
  setVertMergeMethod,
  setVertMergeScope,
  setEdgeMergeMethod,
  startMergeScenePick,
  stopMergeScenePick,
  handleMergeToggleButton,
  syncMergePanelUI,
  syncSubsurfUI,
  updateEditDensityPreview,
};

function syncEditToolbarFlyoutState() {
  const hasOpen = Boolean(
    (dom.popEditExtrude && !dom.popEditExtrude.hidden) ||
    (dom.popEditSubdivide && !dom.popEditSubdivide.hidden) ||
    (dom.popEditSmooth && !dom.popEditSmooth.hidden) ||
    (dom.popEditMerge && !dom.popEditMerge.hidden) ||
    (dom.popEditMore && !dom.popEditMore.hidden)
  );
  dom.editToolBar?.classList.toggle('has-open-flyout', hasOpen);
}

export function closeEditFlyouts(exceptId = null, opts = null) {
  if (opts?.closeBtn?.closest?.('#pop-edit-merge')) {
    stopMergeScenePick({ resetTab: true });
  }
  const flyouts = [
    dom.popEditExtrude,
    dom.popEditSubdivide,
    dom.popEditSmooth,
    dom.popEditMerge,
    dom.popEditMore,
  ];
  for (const f of flyouts) {
    if (f && f.id !== exceptId) f.hidden = true;
  }
  dom.btnEditSmoothToggle?.classList.toggle('is-active', Boolean(dom.popEditSmooth && !dom.popEditSmooth.hidden));
  const mergeOpen = Boolean(dom.popEditMerge && !dom.popEditMerge.hidden);
  const mergePicking = isMergeScenePickActive();
  dom.btnEditMergeToggle?.classList.toggle('is-active', mergeOpen || mergePicking);
  dom.btnEditMergeToggle?.classList.toggle('is-picking', mergePicking);
  dom.btnEditMore?.classList.toggle('is-active', Boolean(dom.popEditMore && !dom.popEditMore.hidden));
  syncEditToolbarFlyoutState();
}
registerModeDockCloseFlyouts('edicion', closeEditFlyouts);

export function toggleEditFlyout(flyoutEl) {
  if (!flyoutEl) return;
  const willOpen = flyoutEl.hidden;
  closeEditFlyouts(willOpen ? flyoutEl.id : null);
  flyoutEl.hidden = !willOpen;
  if (willOpen && flyoutEl === dom.popEditMerge) {
    renderMergeTargetsList();
    syncMergePanelUI();
  }
  if (willOpen) syncAllRanges(flyoutEl);
  dom.btnEditSmoothToggle?.classList.toggle('is-active', Boolean(dom.popEditSmooth && !dom.popEditSmooth.hidden));
  const mergeOpen = Boolean(dom.popEditMerge && !dom.popEditMerge.hidden);
  const mergePicking = isMergeScenePickActive();
  dom.btnEditMergeToggle?.classList.toggle('is-active', mergeOpen || mergePicking);
  dom.btnEditMergeToggle?.classList.toggle('is-picking', mergePicking);
  dom.btnEditMore?.classList.toggle('is-active', Boolean(dom.popEditMore && !dom.popEditMore.hidden));
  syncEditToolbarFlyoutState();
}

export function syncEditUI() {
  const active = Boolean(edit.active);
  const cutActive = active && Boolean(edit.editor.cutTool);

  if (dom.editSelBar) dom.editSelBar.hidden = !active;
  if (dom.editToolBar) dom.editToolBar.hidden = !active;
  if (dom.editSubbarTools) dom.editSubbarTools.hidden = !active;
  if (!active) closeEditFlyouts();

  document.querySelectorAll('[data-edit-sel]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.editSel === edit.editor.selectionMode);
  });

  if (active) {
    document.querySelectorAll('.seg-btn[data-mode]').forEach((btn) => {
      btn.classList.toggle('is-active', !cutActive && btn.dataset.mode === edit.editor.transformMode);
    });
  }

  const targetMesh = active ? edit.editor.mesh : getEditablePrimaryMesh();
  const stats = active && edit.editor.mesh === targetMesh ? edit.editor.getStats() : null;
  const hasMesh = Boolean(targetMesh);
  const hasSelection = Boolean(stats && stats.selectedCount > 0);
  const multiActive = Boolean(active && edit.editor.multiSelectMode);

  if (dom.btnEditMultiSelect) {
    dom.btnEditMultiSelect.disabled = !hasMesh;
    dom.btnEditMultiSelect.classList.toggle('is-active', multiActive);
    dom.btnEditMultiSelect.classList.toggle('is-yellow-active', multiActive);
  }
  if (dom.btnEditBoxSelect) {
    dom.btnEditBoxSelect.disabled = !hasMesh;
    dom.btnEditBoxSelect.classList.toggle('is-active', Boolean(active && edit.editor.boxSelectMode));
  }

  if (dom.btnEditExtrude) dom.btnEditExtrude.disabled = !hasMesh || (active && !hasSelection);
  if (dom.btnEditBevel) dom.btnEditBevel.disabled = !hasMesh || !active || !hasSelection;
  if (dom.btnEditBridgeFill) dom.btnEditBridgeFill.disabled = !hasMesh || !active || !hasSelection;

  if (dom.btnSubEditJoin) dom.btnSubEditJoin.disabled = !hasMesh || !active || !hasSelection;
  if (dom.btnSubEditSeparate) dom.btnSubEditSeparate.disabled = !hasMesh || !active || !hasSelection;
  if (dom.btnSubEditFill) dom.btnSubEditFill.disabled = !hasMesh || !active;
  if (dom.btnSubEditConnect) {
    const canConnect =
      hasMesh &&
      active &&
      Boolean(stats) &&
      ((edit.editor.selectionMode === 'vertex' || edit.editor.selectionMode === 'edge') && stats.selectedCount === 2);
    dom.btnSubEditConnect.disabled = !canConnect;
  }
  if (dom.btnSubEditBevel) {
    dom.btnSubEditBevel.disabled = !hasMesh || !active || !hasSelection;
  }

  const avgCrease = active && hasSelection ? edit.editor.getSelectionAverageCrease() : 0;
  const creasePct = Math.round(avgCrease * 100);
  if (dom.editCreaseRange) {
    dom.editCreaseRange.disabled = !active || !hasSelection;
    if (document.activeElement !== dom.editCreaseRange) {
      dom.editCreaseRange.value = String(creasePct);
    }
  }
  if (dom.editCreaseVal) dom.editCreaseVal.textContent = `${creasePct}%`;
  document.querySelectorAll('[data-edit-crease]').forEach((btn) => {
    btn.disabled = !active || !hasSelection;
  });

  if (dom.btnEditCutToggle) {
    dom.btnEditCutToggle.disabled = !hasMesh;
    dom.btnEditCutToggle.classList.toggle('is-active', Boolean(edit.cutMenuOpen) || (cutActive && edit.editor.cutTool !== 'scissors'));
  }
  if (dom.editCutSubbar) {
    dom.editCutSubbar.hidden = !(active && edit.cutMenuOpen);
  }
  syncEditToolbarFlyoutState();
  document.querySelectorAll('[data-edit-cut-mode]').forEach((btn) => {
    btn.disabled = !hasMesh;
    btn.classList.toggle('is-active', cutActive && btn.dataset.editCutMode === edit.editor.cutTool);
  });
  if (dom.editSnapDivision) {
    dom.editSnapDivision.disabled = !hasMesh || Boolean(edit.editor.freeTopologyCut);
    dom.editSnapDivision.checked = edit.editor.snapDivision !== false;
  }
  if (dom.editFreeTopologyCut) {
    dom.editFreeTopologyCut.disabled = !hasMesh;
    dom.editFreeTopologyCut.checked = Boolean(edit.editor.freeTopologyCut);
  }
  if (dom.btnEditMoreFreeCut) {
    dom.btnEditMoreFreeCut.disabled = !hasMesh;
    dom.btnEditMoreFreeCut.classList.toggle('is-active', cutActive && edit.editor.cutTool === 'knife');
  }
  if (dom.btnSubEditScissors) {
    const scissorsOn = cutActive && edit.editor.cutTool === 'scissors';
    dom.btnSubEditScissors.disabled = !hasMesh;
    dom.btnSubEditScissors.classList.toggle('is-active', scissorsOn);
    dom.btnSubEditScissors.setAttribute('aria-pressed', scissorsOn ? 'true' : 'false');
  }

  if (dom.btnEditSubdivide) dom.btnEditSubdivide.disabled = !hasMesh;
  if (dom.btnEditDelete) dom.btnEditDelete.disabled = !active || !hasSelection;
  if (dom.btnToolbarDelete) dom.btnToolbarDelete.disabled = active ? !hasSelection : !sceneStore.selected;
  if (dom.btnEditSelectAll) dom.btnEditSelectAll.disabled = !active;
  if (dom.btnEditInvert) dom.btnEditInvert.disabled = !active;
  if (dom.btnEditClearSel) dom.btnEditClearSel.disabled = !active || !hasSelection;
  const editableTargets = getEditableTargets();
  syncMeshTargetSelect(dom.editTargetMesh, editableTargets, targetMesh, 'Sin mallas');
  renderMergeTargetsList();
  syncMergePanelUI();

  if (dom.editMeshInfo) {
    if (active && stats && targetMesh) {
      const unitLabel =
        edit.editor.selectionMode === 'vertex'
          ? 'vértice(s)'
          : edit.editor.selectionMode === 'edge'
          ? 'arista(s)'
          : 'cara(s)';
      const multiSuffix = editableTargets.length > 1 ? `<br>${editableTargets.length} mallas disponibles` : '';
      dom.editMeshInfo.innerHTML =
        `<strong>${escapeHtml(targetMesh.name || `Malla #${targetMesh.id}`)}</strong><br>` +
        `${stats.verts} V · ${stats.edges} A · ${stats.faces} C · Sel: ${stats.selectedCount} ${unitLabel}${multiSuffix}`;
    } else {
      dom.editMeshInfo.textContent = '';
    }
  }

  const mod = targetMesh ? getMeshSubsurf(targetMesh) : null;
  const level = mod ? mod.level : 0;
  const smoothnessPct = Math.round((mod?.smoothness ?? 1) * 100);
  const canInc = Boolean(targetMesh && canIncrementSubsurf(targetMesh));
  if (dom.btnEditSubsurfDec) dom.btnEditSubsurfDec.disabled = !hasMesh || level <= 0;
  if (dom.btnEditSubsurfInc) dom.btnEditSubsurfInc.disabled = !hasMesh || !canInc;
  if (dom.editSubsurfVal) dom.editSubsurfVal.textContent = `×${level}`;
  if (dom.editSubsurfBadge) {
    dom.editSubsurfBadge.textContent = level > 0 ? `Suave ×${level}` : 'Original';
  }
  if (dom.editSubsurfSmoothness) {
    dom.editSubsurfSmoothness.disabled = !hasMesh;
    if (document.activeElement !== dom.editSubsurfSmoothness) {
      dom.editSubsurfSmoothness.value = String(smoothnessPct);
    }
  }
  if (dom.editSubsurfSmoothnessNum) {
    dom.editSubsurfSmoothnessNum.disabled = !hasMesh;
    if (document.activeElement !== dom.editSubsurfSmoothnessNum) {
      dom.editSubsurfSmoothnessNum.value = String(smoothnessPct);
    }
  }
  if (dom.editSubsurfCage) {
    dom.editSubsurfCage.disabled = !hasMesh;
    dom.editSubsurfCage.checked = mod ? mod.showCage !== false : true;
  }
  if (dom.editSubsurfAlwaysCage) {
    dom.editSubsurfAlwaysCage.disabled = !hasMesh;
    dom.editSubsurfAlwaysCage.checked = Boolean(mod && mod.alwaysShowCage);
  }

  updateEditDensityPreview(targetMesh, { syncInputs: true });

  syncSubsurfUI();
  syncGizmoXyzPanel();
  syncAllRanges();
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('made3d:mode-subbar-sync'));
}

export function runEditDensityStep(delta) {
  runEditDensityStepImpl(delta, { setEditMode, syncEditUI });
}

export function runEditDensityScale(rawPct) {
  runEditDensityScaleImpl(rawPct, { setEditMode, syncEditUI });
}

export function setSelectedSubsurfOptions(opts, options = {}) {
  setSelectedSubsurfOptionsImpl(opts, options, { syncEditUI });
}

export function stepSelectedSubsurf(delta) {
  stepSelectedSubsurfImpl(delta, { syncEditUI });
}

export function applySelectedSubsurf() {
  applySelectedSubsurfImpl({ syncEditUI });
}

export function simplifyObjectMesh(ratioPct) {
  return simplifyObjectMeshImpl(ratioPct, { syncEditUI });
}

export function setEditMode(enabled) {
  const next = Boolean(enabled);
  let candidate = null;

  if (next) {
    if (cameraView.activeSceneCam) exitCameraView();
    if (sculpt.active) setSculptMode(false);
    if (paint.active) history._hooks.setPaintMode?.(false);
    if (rig.active) history._hooks.setRigMode?.(false);
    if (viewport.gizmo?.drag) {
      viewport.gizmo.cancel();
      if (dom.gizmoReadout) dom.gizmoReadout.hidden = true;
    }

    candidate = getEditablePrimaryMesh();
    if (!candidate && !viewport.isLayoutEditor) {
      setStatus('Selecciona o crea una malla editable primero.', true);
      syncAppModeUI(sculpt.active ? 'modelar' : paint.active ? 'pintar' : rig.active ? 'esqueleto' : 'pose');
      return false;
    }

    if (candidate && sceneStore.selected !== candidate) {
      sceneStore.selected = candidate;
      sceneStore.selectedList = [candidate];
      if (viewport.gizmo) viewport.gizmo.attach(candidate);
      renderObjectList();
      syncSelectedUI();
    }

    if (candidate && getMeshModifiers(candidate).some((m) => m.enabled !== false && m.showInEdit === false)) {
      syncMeshSubsurf(candidate, { isEditMode: true });
    }
    edit.editor.setMesh(candidate || null);
    if (viewport.gizmo) {
      edit.editor.setSpace(viewport.gizmo.space);
      edit.editor.setSnap(viewport.snapOn);
    }
  } else {
    const prevMesh = edit.editor.mesh || sceneStore.selected;
    stopMergeScenePick({ resetTab: true });
    edit.cutMenuOpen = false;
    edit.editor.setMesh(null);
    if (prevMesh && getMeshModifiers(prevMesh).some((m) => m.enabled !== false && m.showInEdit === false)) {
      syncMeshSubsurf(prevMesh, { isEditMode: false });
    }
    if (dom.gizmoReadout) dom.gizmoReadout.hidden = true;
    closeEditFlyouts();
  }

  const wasActive = edit.active;
  edit.active = next;
  edit.editor.setEnabled(next && !viewport.isLayoutEditor);

  if (viewport.controls) {
    viewport.controls.enabled =
      !(cameraView.activeSceneCam && cameraView.camViewLocked) &&
      !(next && edit.editor.cutTool === 'knife');
  }
  if (viewport.gizmo) {
    const rigHidingGizmo = rig.active && (rig.rigger.boneTool || rig.rigger.weightPaint);
    viewport.gizmo.enabled = !viewport.isLayoutEditor && !next && !sculpt.active && !paint.active && !rigHidingGizmo;
    viewport.gizmo.visible = !next && !sculpt.active && !paint.active && !rigHidingGizmo && !(cameraView.activeSceneCam && sceneStore.selected === cameraView.activeSceneCam);
    viewport.gizmo.outlineWhenHidden = !next;
    if (!next) {
      document.querySelectorAll('.seg-btn[data-mode]').forEach((btn) => {
        btn.classList.toggle('is-active', btn.dataset.mode === viewport.gizmo.mode);
      });
    }
  }

  const nextMode = next
    ? 'edicion'
    : sculpt.active
    ? 'modelar'
    : paint.active
    ? 'pintar'
    : rig.active
    ? 'esqueleto'
    : 'pose';
  syncAppModeUI(nextMode);
  if (next && !dom.editToolBar && typeof document !== 'undefined' && document.getElementById('viewport-wrap')) {
    void ensureLazyPanel('edit').then(() => {
      if (edit.active || viewport.isLayoutEditor) syncEditUI();
    });
  }
  syncEditUI();
  if (next && candidate) {
    const faceCount = edit.editor.baseMesh?.faces?.length || 0;
    if (faceCount >= 20000) {
      setStatus(
        `Malla densa (${faceCount.toLocaleString('es-ES')} caras): vista ligera activa para evitar trabas. Puedes usar Densidad o Simplificar.`,
        false,
        { force: true }
      );
    }
  }
  return true;
}

export function toggleEditCutTool(mode = null) {
  if (!edit.active && !setEditMode(true)) return;
  if (mode) {
    // Activar desde barra superior (p. ej. Trazo) sin abrir el desplegable inferior
    edit.editor.setCutTool(edit.editor.cutTool === mode ? null : mode);
  } else {
    // Botón "Dividir": despliega/oculta las 3 opciones en la misma barra
    const willOpen = !edit.cutMenuOpen;
    edit.cutMenuOpen = willOpen;
    if (!willOpen && edit.editor.cutTool) {
      edit.editor.setCutTool(null);
    }
  }
  syncEditUI();
  if (edit.cutMenuOpen && !mode && dom.editCutSubbar) {
    requestAnimationFrame(() => {
      try {
        dom.editCutSubbar?.scrollIntoView?.({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
      } catch (_) {}
    });
  }
  if (edit.editor.cutTool && mode) {
    setStatus(
      edit.editor.cutTool === 'loop'
        ? 'Corte 360° activo: arrastra sobre el objeto para dividir (cámara libre).'
        : edit.editor.cutTool === 'scissors'
        ? 'Trazo activo: coloca y desliza el punto 1 en una arista o vértice (cámara libre afuera).'
        : 'Corte por línea activo: cámara bloqueada, traza sobre las caras del modelo.'
    );
  }
}

export function setEditCutMode(mode) {
  edit.editor.setCutMode(mode);
  if (!edit.active && !setEditMode(true)) return;
  edit.editor.setCutTool(edit.editor.cutTool === mode ? null : mode);
  syncEditUI();
  if (!edit.editor.cutTool) {
    setStatus('Herramienta de corte desactivada.');
    return;
  }
  setStatus(
    mode === 'loop'
      ? 'Modo Bucle 360° activo: arrastra sobre la malla para dividir (cámara libre).'
      : mode === 'scissors'
      ? 'Modo Trazo activo: desliza el punto 1 en una arista o vértice y luego el punto 2 para cortar (cámara libre afuera).'
      : 'Modo Línea libre activo: cámara bloqueada, traza sobre las caras.'
  );
}

export function runEditExtrude() {
  if (!edit.active && !setEditMode(true)) return;
  const raw = Number(dom.editExtrudeDist?.value);
  const dist = Number.isFinite(raw) ? raw : 0.25;
  const res = edit.editor.extrudeSelection(dist);
  if (!res.changed) {
    setStatus(res.error || 'Selecciona caras, aristas o vértices para extruir.', true);
    return;
  }
  syncEditUI();
  setStatus(`Extrusión aplicada (${dist.toFixed(2)}).`);
}

export function runEditSubdivide() {
  if (!edit.active && !setEditMode(true)) return;
  const cuts = Math.max(1, Math.min(4, parseInt(dom.editSubdivideCuts?.value ?? '1', 10) || 1));
  const res = edit.editor.subdivideSelection(cuts);
  if (!res.changed) {
    setStatus(res.error || 'No se pudo dividir la selección.', true);
    return;
  }
  syncEditUI();
  setStatus(`Malla dividida (${cuts} corte${cuts > 1 ? 's' : ''}).`);
}

export function toggleEditMultiSelect(force = null) {
  if (!edit.active && !setEditMode(true)) return;
  const next = force !== null ? Boolean(force) : !edit.editor.multiSelectMode;
  edit.editor.setMultiSelectMode(next);
  syncEditUI();
  setStatus(
    next
      ? 'Selección múltiple activa (amarillo).'
      : 'Selección múltiple desactivada.'
  );
}

export function toggleEditBoxSelect(force = null) {
  if (!edit.active && !setEditMode(true)) return;
  const next = force !== null ? Boolean(force) : !edit.editor.boxSelectMode;
  edit.editor.setBoxSelectMode(next);
  syncEditUI();
  setStatus(
    next
      ? 'Recuadro activo: arrastra para seleccionar elementos.'
      : 'Recuadro desactivado.'
  );
}

export function runEditBevel() {
  if (!edit.active && !setEditMode(true)) return;
  const rawW = Number(dom.editBevelWidth?.value);
  const width = Number.isFinite(rawW) && rawW > 0 ? rawW : 0.08;
  const rawSeg = parseInt(dom.editBevelSegments?.value ?? '1', 10);
  const segments = Number.isFinite(rawSeg) ? Math.max(1, Math.min(4, rawSeg)) : 1;
  const res = edit.editor.bevelSelection(width, segments);
  if (!res.changed) {
    setStatus(res.error || 'Selecciona caras, aristas o vértices para biselar.', true);
    return;
  }
  syncEditUI();
  setStatus(`Biselado aplicado (${width.toFixed(2)}, ${segments} seg.).`);
}

export function runEditBridgeFill() {
  if (!edit.active && !setEditMode(true)) return;
  const res = edit.editor.fillOrBridgeSelection();
  if (!res.changed) {
    setStatus(res.error || 'Selecciona un borde abierto para rellenar o 2 caras para puente.', true);
    return;
  }
  syncEditUI();
  setStatus(
    res.op === 'bridge'
      ? `Puente creado (${res.createdFaces} caras).`
      : 'Hueco rellenado.'
  );
}

export function runEditMerge(opts = {}) {
  if (!edit.active && !setEditMode(true)) return false;
  const rawD = opts.threshold ?? dom.editMergeVertDist?.value ?? dom.editMergeDist?.value;
  const dist = Number.isFinite(Number(rawD)) && Number(rawD) > 0 ? Number(rawD) : 0.015;
  const res = edit.editor.mergeByDistance(dist, {
    scope: opts.scope ?? 'auto',
    iterative: opts.iterative !== false,
    dedupeFaces: opts.dedupeFaces !== false,
  });
  if (!res.changed) {
    setStatus(res.error || 'No hay vértices cercanos dentro de esa distancia.', true);
    return false;
  }
  syncEditUI();
  setStatus(`${res.mergedCount} vértice(s) fusionados.`);
  return true;
}

export function runEditMergeCenter() {
  if (!edit.active && !setEditMode(true)) return;
  const res = edit.editor.mergeSelectedToCenter();
  if (!res.changed) {
    setStatus(res.error || 'Selecciona al menos 2 vértices para unir al centro.', true);
    return;
  }
  syncEditUI();
  setStatus(`${res.mergedCount + 1} vértice(s) soldados al centro.`);
}

export function runEditJoin() {
  if (!edit.active && !setEditMode(true)) return;
  const res = edit.editor.joinSelection();
  if (!res.changed) {
    setStatus(res.error || 'Selecciona 2+ vértices para soldar o 2 aristas/caras para unirlas.', true);
    return;
  }
  syncEditUI();
  if (res.op === 'merge_center') {
    setStatus(`${res.mergedCount + 1} vértice(s) unidos al centro.`);
  } else if (res.op === 'join_edges') {
    setStatus('Aristas unidas con una nueva cara.');
  } else if (res.op === 'bridge') {
    setStatus(`Puente creado (${res.createdFaces} caras).`);
  } else {
    setStatus('Unión completada.');
  }
}

export function runEditSeparate() {
  if (!edit.active && !setEditMode(true)) return;
  const res = edit.editor.separateSelection();
  if (!res.changed) {
    setStatus(res.error || 'Selecciona caras, aristas o vértices para separar.', true);
    return;
  }
  syncEditUI();
  setStatus(`Selección separada (${res.detachedVerts} vértice(s) desacoplados).`);
}

export function runEditFillHoles() {
  if (!edit.active && !setEditMode(true)) return;
  const res = edit.editor.fillHoles();
  if (!res.changed) {
    setStatus(res.error || 'No se encontraron huecos para rellenar.', true);
    return;
  }
  syncEditUI();
  const n = res.createdFaces || 1;
  setStatus(
    res.op === 'bridge'
      ? `Puente creado (${n} caras).`
      : n === 1
      ? 'Hueco rellenado.'
      : `${n} huecos rellenados.`
  );
}

export function runEditConnectCut() {
  if (!edit.active && !setEditMode(true)) return;
  const res = edit.editor.connectVerticesCut();
  if (!res.changed) {
    setStatus(res.error || 'Selecciona exactamente 2 vértices (o 2 aristas) para cortar.', true);
    return;
  }
  syncEditUI();
  setStatus(
    res.op === 'connect_loose'
      ? 'Arista de conexión creada entre los 2 vértices.'
      : `Corte aplicado (${res.cuts || 1} división${(res.cuts || 1) > 1 ? 'es' : ''}).`
  );
}

export function runEditCrease(value) {
  if (!edit.active && !setEditMode(true)) return;
  const v = Math.max(0, Math.min(1, Number(value) || 0));
  const res = edit.editor.setSelectionCrease(v);
  if (!res.changed) {
    setStatus(res.error || 'Selecciona aristas, caras o vértices primero.', true);
    return;
  }
  syncEditUI();
  setStatus(`Dureza aplicada: ${Math.round(res.value * 100)}%.`);
}

export function runEditDelete() {
  if (!edit.active) return;
  const res = edit.editor.deleteSelectedElements();
  if (!res.changed) {
    setStatus(res.error || 'Selecciona elementos válidos para eliminar.', true);
    return;
  }
  syncEditUI();
  setStatus('Elementos seleccionados eliminados.');
}

export function renderEditOverlay(camera) {
  if (!dom.editOverlay || !camera || !viewport.scene) return;
  const cageMeshes = [];
  const selectedSet = new Set();
  if (sceneStore.selected) selectedSet.add(sceneStore.selected);
  for (const s of sceneStore.selectedList) selectedSet.add(s);

  if (edit.active) {
    viewport.scene.traverse((n) => {
      if (!n || !n.isMesh) return;
      if (n._subsurf && (n._subsurfDirtyFromGeometry || (n.geometry && n.geometry._modifiedBySculpt && !n.geometry._isGeneratedSubsurf))) {
        ensureEditableBase(n);
      }
      if (!n._subsurf || !n._subsurf.baseMesh) return;
      const mod = n._subsurf;
      const isSel = selectedSet.has(n);
      if (mod.alwaysShowCage || (isSel && mod.showCage !== false)) {
        cageMeshes.push(n);
      }
    });
  }

  const multiSelectSet = new Set();
  if (viewport.gizmo?.multiSelectMode || sceneStore.selectedList.length > 1) {
    for (const s of sceneStore.selectedList) multiSelectSet.add(s);
  }

  edit.editor.drawOverlay(dom.editOverlay, camera, cageMeshes, {
    referenceElement: dom.canvas,
    selectedSet,
    multiSelectSet,
    showPassiveCages: Boolean(edit.active),
  });

  const ctx = dom.editOverlay.getContext('2d');
  if (ctx) {
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    const W = dom.editOverlay.width / dpr;
    const H = dom.editOverlay.height / dpr;
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (edit.active && isMergeScenePickActive() && getMergeScenePickMode() === 'meshes') {
      renderMergePickOverlay(ctx, camera, W, H);
    } else if (!edit.active && viewport.gizmo && !viewport.gizmo._vis && viewport.gizmo.outline && viewport.gizmo.outliner?.mode !== 'gpu' && sceneStore.selectedList.length) {
      const multiSelect = Boolean(viewport.gizmo.multiSelectMode || sceneStore.selectedList.length > 1);
      viewport.gizmo.outliner.drawCanvas(ctx, camera, sceneStore.selectedList, W, H, {
        multiSelect,
      });
    }
    drawLightsOverlay(
      ctx,
      camera,
      viewport.scene,
      W,
      H,
      {
        selected: sceneStore.selected,
        selectedSet,
        multiSelectSet,
      }
    );
    drawCamerasOverlay(
      ctx,
      camera,
      viewport.scene,
      W,
      H,
      {
        selected: sceneStore.selected,
        selectedSet,
        multiSelectSet,
      }
    );
    drawParticlesOverlay(
      ctx,
      camera,
      viewport.scene,
      W,
      H,
      {
        selected: sceneStore.selected,
        selectedSet,
        multiSelectSet,
      }
    );
    drawConstraintsOverlay(
      ctx,
      camera,
      viewport.scene,
      W,
      H,
      {
        selected: sceneStore.selected,
        selectedSet,
        multiSelectSet,
      }
    );
    ctx.restore();
  }
}
