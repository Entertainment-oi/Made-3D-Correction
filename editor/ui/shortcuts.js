import { SCULPT_SYMMETRIES, SCULPT_FALLOFFS } from '../../src/modules/sculpt.js';
import { snapshotMeshModelingState } from '../../src/modules/modeling.js';
import { dom, setStatus, bindDoubleTap } from '../dom.js';
import { viewport, sceneStore, cameraView, sculpt, edit, rig, paint, shaderEditor, compositorEditor, uvEditor } from '../store.js';
import { history } from '../history.js';
import { focusOnObject, selectObject, setGizmoMode, setEditPivotMode, syncGizmoSpaceUI } from '../viewport.js';
import { exitCameraView } from '../cameraView.js';
import {
  syncSculptUI,
  setSculptMode,
  addClaySphere,
  subdivideSelectedMesh,
  simplifySelectedMesh,
  applyClayMaterialToSelected,
  getSculptTargets,
} from '../sculptController.js';
import {
  getEditablePrimaryMesh,
  getEditableTargets,
  syncEditUI,
  setEditMode,
  closeEditFlyouts,
  toggleEditFlyout,
  toggleEditCutTool,
  setEditCutMode,
  setSelectedSubsurfOptions,
  stepSelectedSubsurf,
  applySelectedSubsurf,
  simplifyObjectMesh,
  runEditExtrude,
  runEditSubdivide,
  runEditDelete,
  toggleEditMultiSelect,
  toggleEditBoxSelect,
  runEditBevel,
  runEditBridgeFill,
  runEditMerge,
  runEditMergeCenter,
  runEditJoin,
  runEditSeparate,
  runEditFillHoles,
  runEditConnectCut,
  runEditCrease,
  updateEditDensityPreview,
  runEditDensityStep,
  runEditDensityScale,
  getSelectedMergeTargetMeshes,
  getMergePanelState,
  openMergePanelView,
  toggleMergeMeshList,
  setVertMergeMethod,
  setVertMergeScope,
  setEdgeMergeMethod,
  startMergeScenePick,
  stopMergeScenePick,
  handleMergeToggleButton,
  syncMergePanelUI,
} from '../editController.js';
import { deleteSelected } from '../sceneActions.js';
import { mergeSelectedObjects } from '../meshMerge.js';
import { toggleTimelinePlayback } from '../animationController.js';
import { closeAllPopovers, syncAppModeUI } from './popovers.js';
import { renderObjectList } from './outliner.js';
import { syncSelectedUI } from './objectInspector.js';
import { syncGizmoXyzPanel } from './gizmoPanel.js';
import { closePaintFlyouts } from '../paintController.js';
import { closeRigWeightFlyouts, getRigContext, syncRigUI } from '../rigController.js';
import { exitUvEditor } from '../paint/uvEditor.js';
import {
  hasOpenShaderModal,
  closeShaderCodeModal,
  undoShaderGraph,
  redoShaderGraph,
} from '../shaderController.js';
import { undoCompositorGraph, redoCompositorGraph } from '../compositorController.js';
import { cancelIkSetupMode, isIkSetupActive } from '../rig/ikSetup.js';
import { updateStudioPreferences } from './studioPreferences.js';
import { readCamera2dPreferences, isCamera2dShortcutMatch } from './camera2dPreferences.js';
import {
  isCamera2dActive,
  exitCamera2dMode,
  toggleCamera2dMode,
  bindCamera2dThreeFingerGesture,
} from '../camera2dMode.js';
import { registerLazyPanelBinder } from './lazyPanels.js';
import { toggleProportionalEditing, syncProportionalFromEngine } from './snapPopover.js';
import { toggleViewportXray } from './shadingBar.js';
import { syncAllRanges } from './rangeControls.js';

let _editDomBound = false;
let _sculptDomBound = false;

function bindEditModeDom() {
  if (_editDomBound || !dom.editToolBar) return;
  _editDomBound = true;

  // Modo Edición
  document.querySelectorAll('[data-edit-sel]').forEach((btn) => {
    btn.addEventListener('click', () => {
      edit.editor.setSelectionMode(btn.dataset.editSel);
      if (!edit.active) setEditMode(true);
      else syncEditUI();
    });
  });

  bindDoubleTap(
    dom.btnEditExtrude,
    () => runEditExtrude(),
    () => toggleEditFlyout(dom.popEditExtrude),
    {
      delayMs: 250,
      waitSingle: true,
      beforeTap: () => {
        if (dom.popEditExtrude && !dom.popEditExtrude.hidden) {
          closeEditFlyouts();
          return true;
        }
        return false;
      },
    }
  );
  dom.btnEditExtrudeApply?.addEventListener('click', () => {
    runEditExtrude();
    closeEditFlyouts();
  });

  dom.btnEditCutToggle?.addEventListener('click', () => {
    closeEditFlyouts();
    toggleEditCutTool();
  });
  document.querySelectorAll('[data-edit-cut-mode]').forEach((btn) => {
    btn.addEventListener('click', () => setEditCutMode(btn.dataset.editCutMode));
  });

  bindDoubleTap(
    dom.btnEditSubdivide,
    () => runEditSubdivide(),
    () => toggleEditFlyout(dom.popEditSubdivide),
    {
      delayMs: 250,
      waitSingle: true,
      beforeTap: () => {
        if (dom.popEditSubdivide && !dom.popEditSubdivide.hidden) {
          closeEditFlyouts();
          return true;
        }
        return false;
      },
    }
  );
  dom.btnEditSubdivideApply?.addEventListener('click', () => {
    runEditSubdivide();
    closeEditFlyouts();
  });

  dom.btnEditSmoothToggle?.addEventListener('click', () => toggleEditFlyout(dom.popEditSmooth));
  dom.btnEditMergeToggle?.addEventListener('click', () => {
    handleMergeToggleButton({ closeEditFlyouts, syncAllRanges });
  });
  dom.btnEditMore?.addEventListener('click', () => toggleEditFlyout(dom.popEditMore));

  dom.editToolBar.querySelectorAll('[data-close-flyout]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.closest('#pop-edit-merge')) {
        stopMergeScenePick({ resetTab: true });
      }
      closeEditFlyouts();
      if (dom.popSculptMore) dom.popSculptMore.hidden = true;
      dom.btnSculptMore?.classList.remove('is-active');
      dom.sculptParamsBar?.classList.remove('has-open-flyout');
      closePaintFlyouts();
      closeRigWeightFlyouts();
    });
  });

  // Navegación del panel Fusionar (Menú 3 opciones + flecha volver)
  dom.btnEditMergeBack?.addEventListener('click', () => {
    stopMergeScenePick({ resetTab: false });
    openMergePanelView('hub');
    syncAllRanges(dom.popEditMerge);
  });
  dom.btnEditMergeOpenMeshes?.addEventListener('click', () => {
    openMergePanelView('meshes');
    syncAllRanges(dom.popEditMerge);
  });
  dom.btnEditMergeOpenVertices?.addEventListener('click', () => {
    openMergePanelView('vertices');
    syncAllRanges(dom.popEditMerge);
  });
  dom.btnEditMergeOpenEdges?.addEventListener('click', () => {
    openMergePanelView('edges');
    syncAllRanges(dom.popEditMerge);
  });

  // Seleccionar en la escena (cierra menú visualmente, guarda vista interna)
  dom.btnEditMergePickMeshes?.addEventListener('click', () => {
    if (!edit.active && !setEditMode(true)) return;
    startMergeScenePick('meshes', { onCloseFlyouts: () => closeEditFlyouts() });
  });
  dom.btnEditMergePickVerts?.addEventListener('click', () => {
    if (!edit.active && !setEditMode(true)) return;
    startMergeScenePick('vertices', { onCloseFlyouts: () => closeEditFlyouts() });
  });
  dom.btnEditMergePickEdges?.addEventListener('click', () => {
    if (!edit.active && !setEditMode(true)) return;
    startMergeScenePick('edges', { onCloseFlyouts: () => closeEditFlyouts() });
  });

  // Acordeón de lista de mallas (contraída por defecto)
  dom.btnEditMergeListToggle?.addEventListener('click', () => {
    toggleMergeMeshList();
  });

  // Orgánica vs curva suave en la unión (0-1)
  dom.editWeldRemesh?.addEventListener('change', () => {
    syncMergePanelUI();
    syncAllRanges(dom.popEditMerge);
  });

  const readWeldSolidity = () => {
    const raw = Number(dom.editWeldSolidityNum?.value ?? dom.editWeldSolidity?.value ?? 80);
    const pct = Number.isFinite(raw) ? Math.max(0, Math.min(100, raw)) : 80;
    return pct / 100;
  };
  const syncWeldSolidityInputs = (val, sourceEl) => {
    const pct = Number(val);
    if (!Number.isFinite(pct)) return;
    const clamped = String(Math.round(Math.max(0, Math.min(100, pct))));
    if (dom.editWeldSolidity && dom.editWeldSolidity !== sourceEl) dom.editWeldSolidity.value = clamped;
    if (dom.editWeldSolidityNum && dom.editWeldSolidityNum !== sourceEl) dom.editWeldSolidityNum.value = clamped;
    syncAllRanges(dom.popEditMerge);
  };
  dom.editWeldSolidity?.addEventListener('input', (e) => syncWeldSolidityInputs(e.target.value, dom.editWeldSolidity));
  dom.editWeldSolidityNum?.addEventListener('input', (e) => syncWeldSolidityInputs(e.target.value, dom.editWeldSolidityNum));
  dom.editWeldSolidityNum?.addEventListener('change', (e) => syncWeldSolidityInputs(e.target.value, null));

  const readWeldSeamSmooth = () => {
    const raw = Number(dom.editWeldSeamSmoothNum?.value ?? dom.editWeldSeamSmooth?.value ?? 50);
    const pct = Number.isFinite(raw) ? Math.max(0, Math.min(100, raw)) : 50;
    return pct / 100;
  };
  const syncWeldSeamSmoothInputs = (val, sourceEl) => {
    const pct = Number(val);
    if (!Number.isFinite(pct)) return;
    const clamped = String(Math.round(Math.max(0, Math.min(100, pct))));
    if (dom.editWeldSeamSmooth && dom.editWeldSeamSmooth !== sourceEl) dom.editWeldSeamSmooth.value = clamped;
    if (dom.editWeldSeamSmoothNum && dom.editWeldSeamSmoothNum !== sourceEl) dom.editWeldSeamSmoothNum.value = clamped;
    syncAllRanges(dom.popEditMerge);
  };
  dom.editWeldSeamSmooth?.addEventListener('input', (e) => syncWeldSeamSmoothInputs(e.target.value, dom.editWeldSeamSmooth));
  dom.editWeldSeamSmoothNum?.addEventListener('input', (e) => syncWeldSeamSmoothInputs(e.target.value, dom.editWeldSeamSmoothNum));
  dom.editWeldSeamSmoothNum?.addEventListener('change', (e) => syncWeldSeamSmoothInputs(e.target.value, null));

  const readWeldCurveSmooth = () => {
    const raw = Number(dom.editWeldCurveSmoothNum?.value ?? dom.editWeldCurveSmooth?.value ?? 0.5);
    return Number.isFinite(raw) ? Math.max(0, Math.min(1, raw)) : 0.5;
  };
  const syncWeldCurveSmoothInputs = (val, sourceEl) => {
    const n = Number(val);
    if (!Number.isFinite(n)) return;
    const clamped = String(Math.round(Math.max(0, Math.min(1, n)) * 100) / 100);
    if (dom.editWeldCurveSmooth && dom.editWeldCurveSmooth !== sourceEl) dom.editWeldCurveSmooth.value = clamped;
    if (dom.editWeldCurveSmoothNum && dom.editWeldCurveSmoothNum !== sourceEl) dom.editWeldCurveSmoothNum.value = clamped;
    syncMergePanelUI();
    syncAllRanges(dom.popEditMerge);
  };
  dom.editWeldCurveSmooth?.addEventListener('input', (e) => syncWeldCurveSmoothInputs(e.target.value, dom.editWeldCurveSmooth));
  dom.editWeldCurveSmoothNum?.addEventListener('input', (e) => syncWeldCurveSmoothInputs(e.target.value, dom.editWeldCurveSmoothNum));
  dom.editWeldCurveSmoothNum?.addEventListener('change', (e) => syncWeldCurveSmoothInputs(e.target.value, null));
  dom.popEditMerge?.querySelectorAll('[data-curve-preset]').forEach((chip) => {
    chip.addEventListener('click', () => syncWeldCurveSmoothInputs(chip.dataset.curvePreset, null));
  });

  // Controles de Vértices
  const syncVertDistInputs = (val, sourceEl) => {
    const n = Number(val);
    if (!Number.isFinite(n) || n <= 0) return;
    const clampedNum = Math.max(0.0001, n);
    const numStr = String(Math.round(clampedNum * 10000) / 10000);
    const rangeStr = String(Math.max(0.001, Math.min(0.5, clampedNum)));
    if (dom.editMergeVertDist && dom.editMergeVertDist !== sourceEl) dom.editMergeVertDist.value = numStr;
    if (dom.editMergeVertDistRange && dom.editMergeVertDistRange !== sourceEl) dom.editMergeVertDistRange.value = rangeStr;
    syncMergePanelUI();
    syncAllRanges(dom.popEditMerge);
  };
  dom.editMergeVertDistRange?.addEventListener('input', (e) => syncVertDistInputs(e.target.value, dom.editMergeVertDistRange));
  dom.editMergeVertDist?.addEventListener('input', (e) => syncVertDistInputs(e.target.value, dom.editMergeVertDist));
  dom.editMergeVertDist?.addEventListener('change', (e) => syncVertDistInputs(e.target.value, null));
  dom.popEditMerge?.querySelectorAll('[data-vert-dist]').forEach((chip) => {
    chip.addEventListener('click', () => syncVertDistInputs(chip.dataset.vertDist, null));
  });
  dom.popEditMerge?.querySelectorAll('[data-vert-merge-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setVertMergeMethod(btn.dataset.vertMergeMode);
      syncAllRanges(dom.popEditMerge);
    });
  });
  dom.popEditMerge?.querySelectorAll('[data-vert-merge-scope]').forEach((btn) => {
    btn.addEventListener('click', () => setVertMergeScope(btn.dataset.vertMergeScope));
  });
  dom.btnEditMergeVertsClear?.addEventListener('click', () => {
    edit.editor.clearSelection();
    syncEditUI();
  });

  // Controles de Aristas
  const syncEdgeDistInputs = (val, sourceEl) => {
    const n = Number(val);
    if (!Number.isFinite(n) || n <= 0) return;
    const clampedNum = Math.max(0.0001, n);
    const numStr = String(Math.round(clampedNum * 10000) / 10000);
    const rangeStr = String(Math.max(0.001, Math.min(0.5, clampedNum)));
    if (dom.editMergeEdgeDist && dom.editMergeEdgeDist !== sourceEl) dom.editMergeEdgeDist.value = numStr;
    if (dom.editMergeEdgeDistRange && dom.editMergeEdgeDistRange !== sourceEl) dom.editMergeEdgeDistRange.value = rangeStr;
    syncMergePanelUI();
    syncAllRanges(dom.popEditMerge);
  };
  dom.editMergeEdgeDistRange?.addEventListener('input', (e) => syncEdgeDistInputs(e.target.value, dom.editMergeEdgeDistRange));
  dom.editMergeEdgeDist?.addEventListener('input', (e) => syncEdgeDistInputs(e.target.value, dom.editMergeEdgeDist));
  dom.editMergeEdgeDist?.addEventListener('change', (e) => syncEdgeDistInputs(e.target.value, null));
  dom.popEditMerge?.querySelectorAll('[data-edge-dist]').forEach((chip) => {
    chip.addEventListener('click', () => syncEdgeDistInputs(chip.dataset.edgeDist, null));
  });
  dom.popEditMerge?.querySelectorAll('[data-edge-merge-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setEdgeMergeMethod(btn.dataset.edgeMergeMode);
      syncAllRanges(dom.popEditMerge);
    });
  });
  dom.editMergeEdgeAutofill?.addEventListener('change', () => syncMergePanelUI());
  dom.btnEditMergeEdgesClear?.addEventListener('click', () => {
    edit.editor.clearSelection();
    syncEditUI();
  });

  // Acciones Unir
  dom.btnEditMerge?.addEventListener('click', runEditMerge);
  dom.btnEditMergeCenter?.addEventListener('click', runEditMergeCenter);
  dom.btnEditJoinEdges?.addEventListener('click', runEditJoin);

  dom.btnEditMergeMeshes?.addEventListener('click', () => {
    const targets = getSelectedMergeTargetMeshes();
    if (targets.length < 2) {
      setStatus('Marca o elige al menos 2 mallas para fusionarlas.', true);
      return;
    }
    const remeshOrganic = dom.editWeldRemesh ? dom.editWeldRemesh.checked : true;
    const seamSmooth = remeshOrganic ? readWeldSeamSmooth() : readWeldCurveSmooth();
    const ok = mergeSelectedObjects({
      targets,
      threshold: Math.max(0.0001, Number(dom.editMergeDist?.value) || 0.015),
      removeInteriorFaces: dom.editWeldInterior ? dom.editWeldInterior.checked : true,
      stitchTJunctions: dom.editWeldStitch ? dom.editWeldStitch.checked : true,
      remeshOrganic,
      solidity: readWeldSolidity(),
      seamSmooth,
    });
    if (ok) {
      stopMergeScenePick({ resetTab: true });
      closeEditFlyouts();
    }
  });

  dom.btnEditMergeVertsApply?.addEventListener('click', () => {
    const state = getMergePanelState();
    if (state.vertMethod === 'center') {
      runEditMergeCenter();
      stopMergeScenePick({ resetTab: true });
      closeEditFlyouts();
      return;
    }
    const threshold = Math.max(0.0001, Number(dom.editMergeVertDist?.value) || 0.015);
    const ok = runEditMerge({
      threshold,
      scope: state.vertScope,
      iterative: dom.editMergeVertIterative ? dom.editMergeVertIterative.checked : true,
      dedupeFaces: dom.editMergeVertDedupe ? dom.editMergeVertDedupe.checked : true,
    });
    if (ok) {
      stopMergeScenePick({ resetTab: true });
      closeEditFlyouts();
    }
  });

  dom.btnEditMergeEdgesApply?.addEventListener('click', () => {
    const state = getMergePanelState();
    const stats = edit.active ? edit.editor.getStats() : null;
    const eCount = stats?.selectedEdges || 0;
    if (state.edgeMethod === 'join') {
      if (eCount === 0 && dom.editMergeEdgeAutofill?.checked) {
        runEditFillHoles();
      } else {
        runEditJoin();
      }
    } else if (state.edgeMethod === 'bridge') {
      runEditBridgeFill();
    } else {
      const threshold = Math.max(0.0001, Number(dom.editMergeEdgeDist?.value) || 0.015);
      runEditMerge({
        threshold,
        scope: eCount > 0 ? 'selected' : 'all',
        iterative: dom.editMergeEdgeIterative ? dom.editMergeEdgeIterative.checked : true,
        dedupeFaces: dom.editMergeEdgeDedupe ? dom.editMergeEdgeDedupe.checked : true,
      });
    }
    stopMergeScenePick({ resetTab: true });
    closeEditFlyouts();
  });

  dom.editTargetMesh?.addEventListener('change', (e) => {
    const val = String(e.target.value || '');
    const targets = getEditableTargets();
    const nextMesh = targets.find((m, idx) => String(m.id ?? idx) === val);
    if (!nextMesh) return;
    selectObject(nextMesh);
    setStatus(`Editando: ${nextMesh.name || `Malla #${nextMesh.id}`}`);
  });

  dom.btnEditSelectAll?.addEventListener('click', () => { edit.editor.selectAll(); syncEditUI(); });
  dom.btnEditInvert?.addEventListener('click', () => { edit.editor.invertSelection(); syncEditUI(); });
  dom.btnEditClearSel?.addEventListener('click', () => { edit.editor.clearSelection(); syncEditUI(); });
  dom.btnEditMultiSelect?.addEventListener('click', () => toggleEditMultiSelect());
  dom.btnEditBoxSelect?.addEventListener('click', () => toggleEditBoxSelect());
  dom.editSnapDivision?.addEventListener('change', (e) => {
    edit.editor.setSnapDivision(e.target.checked);
    syncEditUI();
    setStatus(e.target.checked ? 'Ajustar división activado: reajusta el corte 360° al arrastrar.' : 'Ajustar división desactivado: mueve y corta libremente sin correcciones.');
  });
  dom.editFreeTopologyCut?.addEventListener('change', (e) => {
    edit.editor.setFreeTopologyCut(e.target.checked);
    syncEditUI();
    setStatus(
      e.target.checked
        ? 'Corte libre (sin topología) activado: corta en cualquier ángulo sin seguir anillos de caras.'
        : 'Guía por topología activada en corte 360°.'
    );
  });
  dom.btnEditMoreFreeCut?.addEventListener('click', () => {
    closeEditFlyouts();
    setEditCutMode('knife');
  });
  dom.btnEditBevel?.addEventListener('click', runEditBevel);
  dom.btnEditBridgeFill?.addEventListener('click', runEditBridgeFill);
  dom.btnEditDelete?.addEventListener('click', runEditDelete);
  dom.editCreaseRange?.addEventListener('input', (e) => {
    if (dom.editCreaseVal) dom.editCreaseVal.textContent = `${e.target.value}%`;
  });
  dom.editCreaseRange?.addEventListener('change', (e) => runEditCrease(Number(e.target.value) / 100));
  document.querySelectorAll('[data-edit-crease]').forEach((btn) => {
    btn.addEventListener('click', () => runEditCrease(Number(btn.dataset.editCrease)));
  });

  // Densidad de vértices
  dom.btnEditDensityDec?.addEventListener('click', () => runEditDensityStep(-1));
  dom.btnEditDensityInc?.addEventListener('click', () => runEditDensityStep(1));
  {
    const syncDensityInputs = (val, sourceEl) => {
      const num = Number(val);
      if (!Number.isFinite(num)) return;
      const maxPct = Math.max(400, Number(dom.editDensityScale?.max) || 400);
      const clamped = String(Math.round(Math.max(1, Math.min(maxPct, num))));
      if (dom.editDensityScale && dom.editDensityScale !== sourceEl) dom.editDensityScale.value = clamped;
      if (dom.editDensityScaleNum && dom.editDensityScaleNum !== sourceEl) dom.editDensityScaleNum.value = clamped;
      updateEditDensityPreview();
    };
    dom.editDensityScale?.addEventListener('input', (e) => syncDensityInputs(e.target.value, dom.editDensityScale));
    dom.editDensityScaleNum?.addEventListener('input', (e) => syncDensityInputs(e.target.value, dom.editDensityScaleNum));
    dom.editDensityScaleNum?.addEventListener('change', (e) => syncDensityInputs(e.target.value, null));
    dom.btnEditDensityApply?.addEventListener('click', () => {
      const pct = dom.editDensityScaleNum?.value ?? dom.editDensityScale?.value ?? 100;
      runEditDensityScale(pct);
    });
  }

  dom.btnEditSubsurfDec?.addEventListener('click', () => stepSelectedSubsurf(-1));
  dom.btnEditSubsurfInc?.addEventListener('click', () => stepSelectedSubsurf(1));
  bindSubsurfSmoothnessInputs([dom.editSubsurfSmoothness, dom.editSubsurfSmoothnessNum]);
  dom.editSubsurfCage?.addEventListener('change', (e) => setSelectedSubsurfOptions({ showCage: e.target.checked }));
  dom.editSubsurfAlwaysCage?.addEventListener('change', (e) => setSelectedSubsurfOptions({ alwaysShowCage: e.target.checked }));
}

let _smoothBefore = null;
let _smoothTarget = null;
function parseSubsurfSmoothness(rawVal) {
  const pct = Number(rawVal);
  if (!Number.isFinite(pct)) return null;
  return Math.max(1, Math.min(100, pct)) / 100;
}
function onSubsurfSmoothInput(rawVal, sourceEl) {
  const target = edit.active && edit.editor.mesh ? edit.editor.mesh : getEditablePrimaryMesh();
  if (!target) return;
  const s = parseSubsurfSmoothness(rawVal);
  if (s === null) return;
  if (!_smoothBefore || _smoothTarget !== target) {
    _smoothBefore = snapshotMeshModelingState(target);
    _smoothTarget = target;
  }
  setSelectedSubsurfOptions({ smoothness: s }, { commitHistory: false });
  const pctStr = String(Math.round(s * 100));
  [dom.subsurfSmoothness, dom.subsurfSmoothnessNum, dom.editSubsurfSmoothness, dom.editSubsurfSmoothnessNum].forEach((elInput) => {
    if (elInput && elInput !== sourceEl) elInput.value = pctStr;
  });
}
function onSubsurfSmoothCommit(rawVal) {
  const target = edit.active && edit.editor.mesh ? edit.editor.mesh : getEditablePrimaryMesh();
  const s = parseSubsurfSmoothness(rawVal);
  const before = _smoothTarget === target ? _smoothBefore : null;
  _smoothBefore = null;
  _smoothTarget = null;
  if (s === null) { syncEditUI(); return; }
  setSelectedSubsurfOptions({ smoothness: s }, { commitHistory: true, beforeState: before });
}
function bindSubsurfSmoothnessInputs(inputs) {
  inputs.forEach((elInput) => {
    if (!elInput) return;
    elInput.addEventListener('input', (e) => onSubsurfSmoothInput(e.target.value, elInput));
    elInput.addEventListener('change', (e) => onSubsurfSmoothCommit(e.target.value));
  });
}

function bindSculptModeDom() {
  if (_sculptDomBound || !dom.sculptBrushBar) return;
  _sculptDomBound = true;

  const SCULPT_FALLOFF_LABELS = { smooth: 'Suave', sphere: 'Esférica', tip: 'Punta fina' };
  const SCULPT_SYMMETRY_LABELS = { none: 'Ninguna', x: 'Eje X', y: 'Eje Y', z: 'Eje Z' };

  if (dom.sculptFalloff) {
    dom.sculptFalloff.innerHTML = '';
    SCULPT_FALLOFFS.forEach((falloff) => {
      const opt = document.createElement('option');
      opt.value = falloff;
      opt.textContent = SCULPT_FALLOFF_LABELS[falloff] || falloff;
      opt.selected = falloff === sculpt.sculptor.falloff;
      dom.sculptFalloff.appendChild(opt);
    });
  }

  if (dom.sculptSymmetry) {
    dom.sculptSymmetry.innerHTML = '';
    SCULPT_SYMMETRIES.forEach((sym) => {
      const opt = document.createElement('option');
      opt.value = sym;
      opt.textContent = SCULPT_SYMMETRY_LABELS[sym] || sym;
      opt.selected = sym === sculpt.sculptor.symmetry;
      dom.sculptSymmetry.appendChild(opt);
    });
  }

  dom.sculptParamsBar?.querySelectorAll('[data-close-flyout]').forEach((btn) => {
    btn.addEventListener('click', () => {
      closeEditFlyouts();
      if (dom.popSculptMore) dom.popSculptMore.hidden = true;
      dom.btnSculptMore?.classList.remove('is-active');
      dom.sculptParamsBar?.classList.remove('has-open-flyout');
      closePaintFlyouts();
      closeRigWeightFlyouts();
    });
  });

  document.querySelectorAll('[data-sculpt-tool]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sculpt.sculptor.tool = btn.dataset.sculptTool;
      if (!sculpt.active) setSculptMode(true);
      else syncSculptUI();
    });
  });
  dom.sculptRadius?.addEventListener('input', (e) => {
    const v = Number(e.target.value);
    sculpt.sculptor.radius = v;
    if (dom.sculptRadiusVal) dom.sculptRadiusVal.textContent = v.toFixed(2);
  });
  dom.sculptStrength?.addEventListener('input', (e) => {
    const v = Number(e.target.value);
    sculpt.sculptor.strength = v;
    if (dom.sculptStrengthVal) dom.sculptStrengthVal.textContent = v.toFixed(2);
  });
  dom.btnSculptMore?.addEventListener('click', () => {
    if (!dom.popSculptMore) return;
    const willOpen = dom.popSculptMore.hidden;
    dom.popSculptMore.hidden = !willOpen;
    dom.btnSculptMore.classList.toggle('is-active', willOpen);
    dom.sculptParamsBar?.classList.toggle('has-open-flyout', willOpen);
  });
  dom.btnSculptSubdivide?.addEventListener('click', subdivideSelectedMesh);
  dom.sculptSimplifyRatio?.addEventListener('input', (e) => {
    const pct = Math.max(10, Math.min(90, Math.round(Number(e.target.value) || 50)));
    if (dom.sculptSimplifyVal) dom.sculptSimplifyVal.textContent = `${pct}%`;
  });
  dom.btnSculptSimplify?.addEventListener('click', () => {
    const pct = Number(dom.sculptSimplifyRatio?.value ?? 50);
    simplifySelectedMesh(pct);
  });
  dom.sculptFalloff?.addEventListener('change', (e) => { sculpt.sculptor.falloff = e.target.value; });
  dom.sculptSymmetry?.addEventListener('change', (e) => {
    sculpt.sculptor.symmetry = e.target.value;
    sculpt.sculptor.hover = null;
  });
  dom.sculptInvert?.addEventListener('change', (e) => { sculpt.sculptor.invert = e.target.checked; });
  dom.sculptFrontOnly?.addEventListener('change', (e) => { sculpt.sculptor.frontFacesOnly = e.target.checked; });
  dom.btnSculptClayMat?.addEventListener('click', applyClayMaterialToSelected);
  dom.sculptTargetMesh?.addEventListener('change', (e) => {
    const val = String(e.target.value || '');
    const targets = getSculptTargets();
    const nextMesh = targets.find((m, idx) => String(m.id ?? idx) === val);
    if (!nextMesh) return;
    if (sculpt.sculptor.isStroking) sculpt.sculptor.commitStroke();
    selectObject(nextMesh);
    setStatus(`Esculpiendo: ${nextMesh.name || `Malla #${nextMesh.id}`}`);
  });
  dom.btnSculptNewClay?.addEventListener('click', () => {
    if (dom.popSculptMore) dom.popSculptMore.hidden = true;
    addClaySphere({ recordHistory: true, enterSculpt: true });
  });
}

export function bindShortcutsAndModes() {
  dom.viewportWrap?.addEventListener('pointerdown', (e) => {
    if (e.target !== dom.canvas) return;
    closeEditFlyouts();
    if (dom.popSculptMore) dom.popSculptMore.hidden = true;
    dom.btnSculptMore?.classList.remove('is-active');
    dom.sculptParamsBar?.classList.remove('has-open-flyout');
    closePaintFlyouts();
    closeRigWeightFlyouts();
  });
  bindCamera2dThreeFingerGesture(dom.viewportWrap);

  // Alisar (Subsurf) en popover Objeto (siempre presente en studio.html)
  dom.btnSubsurfDec?.addEventListener('click', () => stepSelectedSubsurf(-1));
  dom.btnSubsurfInc?.addEventListener('click', () => stepSelectedSubsurf(1));
  dom.btnObjEnterEdit?.addEventListener('click', () => {
    closeAllPopovers();
    setEditMode(true);
  });
  dom.btnSubsurfApply?.addEventListener('click', applySelectedSubsurf);
  dom.objSimplifyRatio?.addEventListener('input', (e) => {
    const pct = Math.max(10, Math.min(90, Math.round(Number(e.target.value) || 50)));
    if (dom.objSimplifyRatioVal) dom.objSimplifyRatioVal.textContent = `${pct}%`;
  });
  dom.btnObjSimplify?.addEventListener('click', () => {
    const pct = Number(dom.objSimplifyRatio?.value ?? 50);
    simplifyObjectMesh(pct);
  });
  bindSubsurfSmoothnessInputs([dom.subsurfSmoothness, dom.subsurfSmoothnessNum]);
  dom.subsurfShowCage?.addEventListener('change', (e) => setSelectedSubsurfOptions({ showCage: e.target.checked }));
  dom.subsurfAlwaysCage?.addEventListener('change', (e) => setSelectedSubsurfOptions({ alwaysShowCage: e.target.checked }));
  dom.subsurfSmoothShading?.addEventListener('change', (e) => setSelectedSubsurfOptions({ smoothShading: e.target.checked }));

  registerLazyPanelBinder('edit', bindEditModeDom);
  registerLazyPanelBinder('sculpt', bindSculptModeDom);
  bindEditModeDom();
  bindSculptModeDom();

  // Botones rápidos de topología en la sub-barra superior (siempre montados en studio.html)
  dom.btnSubEditJoin?.addEventListener('click', runEditJoin);
  dom.btnSubEditSeparate?.addEventListener('click', runEditSeparate);
  dom.btnSubEditFill?.addEventListener('click', runEditFillHoles);
  dom.btnSubEditConnect?.addEventListener('click', runEditConnectCut);

  // Atajos de teclado
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !e.defaultPrevented) {
      if (dom.uvRepackModal && !dom.uvRepackModal.hidden) {
        e.preventDefault();
        dom.uvRepackModal.hidden = true;
        return;
      }
      if (dom.uvModeChoiceModal && !dom.uvModeChoiceModal.hidden) {
        e.preventDefault();
        dom.uvModeChoiceModal.hidden = true;
        return;
      }
      if (dom.paintUvModal && !dom.paintUvModal.hidden) {
        e.preventDefault();
        dom.paintUvModal.hidden = true;
        return;
      }
      if (dom.exportOptionsModal && !dom.exportOptionsModal.hidden) {
        e.preventDefault();
        dom.btnExportOptCancel?.click();
        return;
      }
      if (dom.renderPreviewModal && !dom.renderPreviewModal.hidden) {
        e.preventDefault();
        dom.btnRenderPreviewClose?.click();
        return;
      }
      if (hasOpenShaderModal()) {
        e.preventDefault();
        closeShaderCodeModal();
        return;
      }
      if (viewport.openPopover) {
        e.preventDefault();
        closeAllPopovers();
        return;
      }
      if (uvEditor.active) {
        e.preventDefault();
        exitUvEditor({ commit: false });
        return;
      }
      if (!sculpt.active && !rig.active && !paint.active && (shaderEditor.active || compositorEditor.active)) {
        e.preventDefault();
        syncAppModeUI('pose');
        return;
      }
      if (!sculpt.active && !rig.active && !paint.active && cameraView.activeSceneCam) {
        e.preventDefault();
        exitCameraView();
        return;
      }
      if (!sculpt.active && !rig.active && !paint.active && isCamera2dActive()) {
        e.preventDefault();
        exitCamera2dMode();
        return;
      }
      if (dom.rigModeChoiceModal && !dom.rigModeChoiceModal.hidden) {
        e.preventDefault();
        dom.btnRigChoiceCancel?.click();
        return;
      }
      if (isIkSetupActive()) {
        e.preventDefault();
        cancelIkSetupMode();
        return;
      }
      if (rig.active && (rig.rigger.boneTool || rig.rigger.weightPaint)) {
        e.preventDefault();
        rig.rigger.flushActiveWeightStroke?.();
        rig.rigger.boneTool = false;
        rig.rigger.weightPaint = false;
        rig.rigger.hover = null;
        history._hooks.ensureRigWeightPaintRestored?.();
        history._hooks.syncRigUI?.();
        return;
      }
    }

    if (
      isIkSetupActive() ||
      (dom.rigModeChoiceModal && !dom.rigModeChoiceModal.hidden) ||
      (dom.uvModeChoiceModal && !dom.uvModeChoiceModal.hidden) ||
      (dom.uvRepackModal && !dom.uvRepackModal.hidden) ||
      hasOpenShaderModal()
    ) return;

    const activeEl = document.activeElement;
    const tag = activeEl?.tagName;
    if (
      activeEl?.isContentEditable ||
      tag === 'SELECT' ||
      tag === 'TEXTAREA' ||
      (tag === 'INPUT' && !['range', 'checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'color'].includes((activeEl.type || 'text').toLowerCase()))
    ) return;

    if (uvEditor.active) {
      if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'z' || e.key.toLowerCase() === 'y')) {
        e.preventDefault();
      }
      return;
    }

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (shaderEditor.active) {
        if (e.shiftKey) redoShaderGraph();
        else undoShaderGraph();
      } else if (compositorEditor.active) {
        if (e.shiftKey) redoCompositorGraph();
        else undoCompositorGraph();
      } else {
        if (e.shiftKey) history.redo();
        else history.undo();
      }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      if (shaderEditor.active) redoShaderGraph();
      else if (compositorEditor.active) redoCompositorGraph();
      else history.redo();
      return;
    }

    if (shaderEditor.active) {
      if (e.key === 'Delete' || e.key === 'Backspace') {
        const delBtn = dom.btnShaderDelNode;
        if (delBtn && !delBtn.disabled) {
          e.preventDefault();
          delBtn.click();
        }
      }
      return;
    }
    if (compositorEditor.active) {
      if (e.key === 'Delete' || e.key === 'Backspace') {
        const delBtn = dom.btnCompDelNode;
        if (delBtn && !delBtn.disabled) {
          e.preventDefault();
          delBtn.click();
        }
      }
      return;
    }

    if (!e.repeat && isCamera2dShortcutMatch(e, readCamera2dPreferences())) {
      e.preventDefault();
      toggleCamera2dMode({ source: 'keyboard' });
      return;
    }

    if (e.code === 'Space' && viewport.appMode === 'pose' && !edit.active && !sculpt.active && !rig.active && !paint.active) {
      e.preventDefault();
      toggleTimelinePlayback();
      return;
    }

    const k = e.key.toLowerCase();
    if (e.key === 'Tab') {
      e.preventDefault();
      setEditMode(!edit.active);
      return;
    }
    if (k === 'b') {
      e.preventDefault();
      setSculptMode(!sculpt.active);
      return;
    }
    if ((sculpt.active || paint.active) && (e.key === '[' || e.key === ']')) return;
    if (rig.active && rig.rigger.weightPaint && (e.key === '[' || e.key === ']')) {
      e.preventDefault();
      const ctx = getRigContext();
      const nextSize = e.key === '[' ? rig.rigger.brushSize * 0.85 : rig.rigger.brushSize * 1.18;
      rig.rigger.setBrushSize(nextSize, ctx?.hasSkinnedWeights ? ctx : null);
      syncRigUI();
      return;
    }

    if (edit.active) {
      if (k === '1') { edit.editor.setSelectionMode('vertex'); syncEditUI(); return; }
      if (k === '2') { edit.editor.setSelectionMode('edge'); syncEditUI(); return; }
      if (k === '3') { edit.editor.setSelectionMode('face'); syncEditUI(); return; }
      if (k === 'k') { e.preventDefault(); toggleEditCutTool(); return; }
      if (k === 'j') { e.preventDefault(); runEditConnectCut(); return; }
      if (k === 'm') { e.preventDefault(); runEditJoin(); return; }
      if (k === 'v') { e.preventDefault(); runEditSeparate(); return; }
      if (k === 'a' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        edit.editor.selectAll();
        syncEditUI();
        return;
      }
    }

    if (k === 'z' && e.altKey && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      toggleViewportXray();
      return;
    }
    if (k === 'o' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      toggleProportionalEditing();
      return;
    }

    if (k === 'q') { viewport.gizmoXyzOpen = false; setGizmoMode('select'); }
    else if (k === 'w') setGizmoMode('translate');
    else if (k === 'e') setGizmoMode('rotate');
    else if (k === 'r') setGizmoMode('scale');
    else if (k === 'p') {
      e.preventDefault();
      setEditPivotMode(!viewport.gizmo?.editPivot);
    } else if (k === 'delete' || k === 'backspace') {
      e.preventDefault();
      if (edit.active) runEditDelete();
      else deleteSelected();
    } else if (k === 'f') focusOnObject(sceneStore.selected);
  });

  // Enlace de MeshEditor & Sculptor
  edit.editor.attach({
    domElement: dom.viewportWrap,
    pointerDownTarget: () => dom.canvas,
    getCamera: () => viewport.camera,
    getControls: () => viewport.controls,
    getControlsEnabled: () => !(cameraView.activeSceneCam && cameraView.camViewLocked) && !(edit.active && edit.editor.cutTool === 'knife'),
    getSwitchTargets: getEditableTargets,
    onSwitchMesh: (mesh) => {
      if (!mesh || mesh === sceneStore.selected) return;
      selectObject(mesh);
      setStatus(`Editando: ${mesh.name || `Malla #${mesh.id}`}`);
    },
    onSelectionChange: () => syncEditUI(),
    onModeChange: () => syncEditUI(),
    onSpaceChange: (nextSpace) => {
      if (viewport.gizmo) viewport.gizmo.setSpace(nextSpace);
      syncGizmoSpaceUI(nextSpace);
      syncGizmoXyzPanel();
      updateStudioPreferences({ gizmoSpace: nextSpace });
      setStatus(nextSpace === 'local' ? 'Espacio del gizmo: Local' : 'Espacio del gizmo: Mundo');
    },
    onReadoutChange: () => {
      if (!dom.gizmoReadout) return;
      dom.gizmoReadout.hidden = true;
      dom.gizmoReadout.textContent = '';
    },
    onEditCommit: (ev) => {
      if (ev && ev.beforeState && ev.afterState) {
        history.push({
          type: 'meshEdit',
          mesh: ev.mesh,
          beforeState: ev.beforeState,
          afterState: ev.afterState,
          label: ev.label || 'Edición 3D',
        });
      }
      syncEditUI();
    },
    onProportionalChange: (cfg) => syncProportionalFromEngine(cfg),
    onExit: () => setEditMode(false),
  });

  sculpt.sculptor.attach({
    domElement: dom.viewportWrap,
    pointerDownTarget: () => dom.canvas,
    overlay: dom.sculptOverlay,
    getCamera: () => viewport.camera,
    getControls: () => viewport.controls,
    getScene: () => viewport.scene,
    getTargets: getSculptTargets,
    getControlsEnabled: () => !(cameraView.activeSceneCam && cameraView.camViewLocked),
    onSelect: (mesh) => {
      if (mesh !== sceneStore.selected) {
        sceneStore.selected = mesh;
        sceneStore.selectedList = mesh ? [mesh] : [];
        if (viewport.gizmo) viewport.gizmo.attach(mesh);
        syncSelectedUI();
        syncSculptUI();
        renderObjectList();
      }
    },
    onStrokeEnd: (res) => {
      if (res && res.diff) {
        history.push({
          type: 'sculpt',
          mesh: res.mesh,
          geo: res.geometry,
          diff: res.diff,
          beforeState: res.beforeState,
          afterState: res.afterState,
        });
        syncSculptUI();
      }
    },
    onStrokeCancel: () => setStatus('Trazo cancelado.'),
    onRadiusChange: () => syncSculptUI(),
    onExit: () => setSculptMode(false),
  });
}
