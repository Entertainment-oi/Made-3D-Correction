import { dom } from '../dom.js';
import { viewport, sceneStore, lighting, sculpt, edit, paint, rig } from '../store.js';
import { history } from '../history.js';
import { focusOnObject, resetCamera, syncShadowResolutionUI, syncGizmoSpaceUI, markViewportDirty } from '../viewport.js';
import {
  isStageSunActive,
  setStageSunEnabled,
  setGlobalShadowsEnabled,
} from '../sceneActions.js';
import {
  subdivideSelectedMesh,
  simplifySelectedMesh,
  applyClayMaterialToSelected,
  addClaySphere,
  syncSculptUI,
} from '../sculptController.js';
import {
  fillPaintTargetAll,
  clearPaintTarget,
  openPaintTextureSetupModal,
  syncPaintUI,
} from '../paintController.js';
import {
  toggleEditMultiSelect,
  toggleEditBoxSelect,
  toggleEditCutTool,
  runEditBevel,
} from '../editController.js';
import {
  alignSelectedObjectsToGround,
  closeSnapPopover,
  closePropPopover,
} from './snapPopover.js';
import { closeAnnotatePopover } from './annotateTool.js';
import { closeShadingPopover, isViewportXrayActive, toggleViewportXray } from './shadingBar.js';
import { syncSelectedUI } from './objectInspector.js';
import { syncGizmoXyzPanel } from './gizmoPanel.js';
import { updateStudioPreferences } from './studioPreferences.js';

let _bound = false;
let _openAnchor = null;

function getSelectedObjects() {
  if (viewport.gizmo?.objects?.length) return viewport.gizmo.objects.slice();
  return sceneStore.selected ? [sceneStore.selected] : [];
}

function captureTransforms(objs) {
  return objs.map((o) => ({
    p: o.position.clone(),
    q: o.quaternion.clone(),
    s: o.scale.clone(),
    pv: o.pivot ? o.pivot.clone() : null,
  }));
}

function applyTransformReset(kind) {
  const objs = getSelectedObjects();
  if (!objs.length) return;
  const before = captureTransforms(objs);
  for (const o of objs) {
    if (!o) continue;
    if (kind === 'center' || kind === 'pos' || kind === 'all') {
      o.position.set(0, 0, 0);
    }
    if (kind === 'rot' || kind === 'all') {
      o.rotation?.set?.(0, 0, 0);
      o.quaternion?.set?.(0, 0, 0, 1);
    }
    if (kind === 'scale' || kind === 'all') {
      o.scale.set(1, 1, 1);
    }
    o.updateMatrixWorld?.(true, true);
  }
  const after = captureTransforms(objs);
  history.push({ type: 'transform', os: objs, before, after, label: 'Restablecer transformación' });
  viewport.gizmo?._fire?.('objectChange');
  syncSelectedUI();
  markViewportDirty(4);
}

function mirrorSelectedAxis(axis) {
  const objs = getSelectedObjects();
  if (!objs.length) return;
  const before = captureTransforms(objs);
  for (const o of objs) {
    if (!o || !o.scale) continue;
    o.scale[axis] = -o.scale[axis];
    if (Math.abs(o.scale[axis]) < 1e-4) o.scale[axis] = -1;
    o.updateMatrixWorld?.(true, true);
  }
  const after = captureTransforms(objs);
  history.push({ type: 'transform', os: objs, before, after, label: `Espejo ${axis.toUpperCase()}` });
  viewport.gizmo?._fire?.('objectChange');
  syncSelectedUI();
  markViewportDirty(4);
}

export function closeModeSubbarPopover() {
  const pop = dom.modeSubbarPopover;
  if (pop) {
    pop.hidden = true;
    pop.innerHTML = '';
  }
  if (_openAnchor) {
    _openAnchor.classList.remove('is-open');
    _openAnchor.setAttribute('aria-expanded', 'false');
    _openAnchor = null;
  }
}

function openSubmenu(anchor, items, title = '') {
  const pop = dom.modeSubbarPopover;
  if (!pop || !anchor) return;
  if (_openAnchor === anchor && !pop.hidden) {
    closeModeSubbarPopover();
    return;
  }
  closeModeSubbarPopover();
  closeSnapPopover();
  closePropPopover();
  closeAnnotatePopover();
  closeShadingPopover();

  const html = [];
  if (title) {
    html.push(`<div class="msp-head">${title}</div>`);
  }
  items.forEach((it, idx) => {
    if (it.divider) {
      html.push('<div class="msp-divider"></div>');
      return;
    }
    const activeCls = it.active ? ' is-active' : '';
    const check = it.checkable ? `<span class="msp-check">${it.active ? '✓' : ''}</span>` : '';
    html.push(
      `<button type="button" class="msp-item${activeCls}" role="menuitem" data-msp-idx="${idx}" ${it.disabled ? 'disabled' : ''}>` +
        `<span class="msp-label">${it.label}</span>${check}` +
      `</button>`
    );
  });
  pop.innerHTML = html.join('');
  pop.hidden = false;

  const r = anchor.getBoundingClientRect();
  const popW = pop.offsetWidth || 190;
  const left = Math.max(8, Math.min(window.innerWidth - popW - 8, r.left));
  pop.style.left = `${Math.round(left)}px`;
  pop.style.top = `${Math.round(r.bottom + 6)}px`;

  _openAnchor = anchor;
  anchor.classList.add('is-open');
  anchor.setAttribute('aria-expanded', 'true');

  pop.querySelectorAll('[data-msp-idx]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const item = items[Number(btn.dataset.mspIdx)];
      if (!item || item.disabled) return;
      const keepOpen = Boolean(item.keepOpen);
      item.onClick?.();
      syncModeSubbarState();
      if (!keepOpen) closeModeSubbarPopover();
    });
  });
}

function readSelectOptions(selectEl, fallback) {
  if (selectEl && selectEl.options && selectEl.options.length) {
    return Array.from(selectEl.options).map((o) => ({ value: o.value, label: o.textContent || o.value }));
  }
  return fallback;
}

export function syncModeSubbarBars(activeMode = viewport.appMode) {
  const mode = activeMode || viewport.appMode || 'pose';
  if (dom.poseSubbarTools) dom.poseSubbarTools.hidden = mode !== 'pose';
  if (dom.editSubbarTools) dom.editSubbarTools.hidden = mode !== 'edicion';
  if (dom.sculptSubbarTools) dom.sculptSubbarTools.hidden = mode !== 'modelar';
  if (dom.paintSubbarTools) dom.paintSubbarTools.hidden = mode !== 'pintar';
  if (dom.rigSubbarTools) dom.rigSubbarTools.hidden = mode !== 'esqueleto';
  syncModeSubbarState();
}

export function syncModeSubbarState() {
  const xrayOn = isViewportXrayActive();
  if (dom.btnSubPoseSpace) {
    const space = viewport.gizmo ? viewport.gizmo.space : edit?.editor?.space || 'local';
    const isLocal = space !== 'world';
    dom.btnSubPoseSpace.classList.toggle('is-active', isLocal);
    dom.btnSubPoseSpace.setAttribute('aria-pressed', isLocal ? 'true' : 'false');
    if (dom.subPoseSpaceLabel) dom.subPoseSpaceLabel.textContent = isLocal ? 'Local' : 'Mundo';
  }
  if (dom.btnSubEditScissors && edit?.editor) {
    const on = Boolean(edit.active && edit.editor.cutTool === 'scissors');
    dom.btnSubEditScissors.classList.toggle('is-active', on);
    dom.btnSubEditScissors.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  if (dom.btnSubEditXray) {
    dom.btnSubEditXray.classList.toggle('is-active', xrayOn);
    dom.btnSubEditXray.setAttribute('aria-pressed', xrayOn ? 'true' : 'false');
  }
  if (dom.btnSubRigXray) {
    dom.btnSubRigXray.classList.toggle('is-active', xrayOn);
    dom.btnSubRigXray.setAttribute('aria-pressed', xrayOn ? 'true' : 'false');
  }
  if (dom.btnSubSculptInvert && sculpt?.sculptor) {
    const on = Boolean(sculpt.sculptor.invert);
    dom.btnSubSculptInvert.classList.toggle('is-active', on);
    dom.btnSubSculptInvert.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  if (dom.btnSubSculptSym && sculpt?.sculptor) {
    const sym = sculpt.sculptor.symmetry || 'none';
    dom.btnSubSculptSym.classList.toggle('is-active', sym !== 'none');
    if (dom.subSculptSymLabel) {
      dom.subSculptSymLabel.textContent = sym !== 'none' ? `Sim: ${sym.toUpperCase()}` : 'Simetría';
    }
  }
  if (dom.btnSubPaintSym && paint?.painter) {
    const sym = paint.painter.symmetry || 'none';
    dom.btnSubPaintSym.classList.toggle('is-active', sym !== 'none');
    if (dom.subPaintSymLabel) {
      dom.subPaintSymLabel.textContent = sym !== 'none' ? `Sim: ${sym.toUpperCase()}` : 'Simetría';
    }
  }
  if (dom.btnSubEditSel && edit?.editor) {
    const on = Boolean(edit.editor.multiSelectMode || edit.editor.boxSelectMode);
    dom.btnSubEditSel.classList.toggle('is-active', on);
  }
  if (dom.btnSubRigMirror && dom.btnRigMirror) {
    const on = dom.btnRigMirror.classList.contains('is-active');
    dom.btnSubRigMirror.classList.toggle('is-active', on);
    dom.btnSubRigMirror.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  if (dom.btnSubRigMagnet && dom.btnRigMagnet) {
    const on = dom.btnRigMagnet.classList.contains('is-active');
    dom.btnSubRigMagnet.classList.toggle('is-active', on);
    dom.btnSubRigMagnet.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  if (dom.btnSubRigWeights && dom.subRigWeightsLabel) {
    const bindVisible = Boolean(dom.btnRigBind && !dom.btnRigBind.hidden && !dom.btnRigBind.disabled);
    const weightsActive = Boolean(dom.btnRigWeights?.classList.contains('is-active'));
    dom.btnSubRigWeights.classList.toggle('is-active', weightsActive);
    dom.subRigWeightsLabel.textContent = bindVisible && (!dom.btnRigWeights || dom.btnRigWeights.hidden) ? 'Vincular' : 'Pesos';
  }
  if (dom.btnSubRigPose && dom.btnRigPosePreview) {
    const on = dom.btnRigPosePreview.classList.contains('is-active');
    dom.btnSubRigPose.classList.toggle('is-active', on);
  }
}

export function initModeSubbar() {
  if (_bound) return;
  _bound = true;

  // --- General / Pose ---
  dom.btnSubPoseGround?.addEventListener('click', () => {
    alignSelectedObjectsToGround();
  });

  dom.btnSubPoseSpace?.addEventListener('click', () => {
    const cur = viewport.gizmo ? viewport.gizmo.space : edit?.editor?.space || 'local';
    const next = cur === 'world' ? 'local' : 'world';
    if (viewport.gizmo) viewport.gizmo.setSpace(next);
    edit?.editor?.setSpace?.(next);
    syncGizmoSpaceUI(next);
    syncGizmoXyzPanel();
    updateStudioPreferences({ gizmoSpace: next });
    syncModeSubbarState();
  });

  dom.btnSubPoseAlign?.addEventListener('click', (e) => {
    e.stopPropagation();
    const hasSel = getSelectedObjects().length > 0;
    openSubmenu(
      dom.btnSubPoseAlign,
      [
        { label: 'Centrar en origen (0,0,0)', disabled: !hasSel, onClick: () => applyTransformReset('center') },
        { label: 'Restablecer posición', disabled: !hasSel, onClick: () => applyTransformReset('pos') },
        { label: 'Restablecer rotación', disabled: !hasSel, onClick: () => applyTransformReset('rot') },
        { label: 'Restablecer escala', disabled: !hasSel, onClick: () => applyTransformReset('scale') },
        { divider: true },
        { label: 'Restablecer todo', disabled: !hasSel, onClick: () => applyTransformReset('all') },
      ],
      'Alinear y restablecer'
    );
  });

  dom.btnSubPoseMirror?.addEventListener('click', (e) => {
    e.stopPropagation();
    const hasSel = getSelectedObjects().length > 0;
    openSubmenu(
      dom.btnSubPoseMirror,
      [
        { label: 'Voltear eje X', disabled: !hasSel, onClick: () => mirrorSelectedAxis('x') },
        { label: 'Voltear eje Y', disabled: !hasSel, onClick: () => mirrorSelectedAxis('y') },
        { label: 'Voltear eje Z', disabled: !hasSel, onClick: () => mirrorSelectedAxis('z') },
      ],
      'Espejo'
    );
  });

  dom.btnSubPoseFocus?.addEventListener('click', () => {
    const sel = sceneStore.selected;
    if (sel) focusOnObject(sel);
    else resetCamera();
  });

  dom.btnSubPoseView?.addEventListener('click', (e) => {
    e.stopPropagation();
    const floorOn = Boolean(sceneStore.floor?.visible);
    const gridOn = Boolean(sceneStore.grid?.visible);
    const shadowsOn = Boolean(lighting.shadowsEnabled);
    const sunOn = Boolean(!lighting.neutralMode && isStageSunActive());
    openSubmenu(
      dom.btnSubPoseView,
      [
        {
          label: 'Suelo visible',
          checkable: true,
          active: floorOn,
          onClick: () => {
            if (sceneStore.floor) sceneStore.floor.visible = !floorOn;
            if (dom.toggleFloor) dom.toggleFloor.checked = !floorOn;
            markViewportDirty(3);
          },
        },
        {
          label: 'Rejilla visible',
          checkable: true,
          active: gridOn,
          onClick: () => {
            if (sceneStore.grid) sceneStore.grid.visible = !gridOn;
            if (dom.toggleGrid) dom.toggleGrid.checked = !gridOn;
            markViewportDirty(3);
          },
        },
        {
          label: 'Sombras',
          checkable: true,
          active: shadowsOn,
          onClick: () => {
            setGlobalShadowsEnabled(!shadowsOn);
            syncShadowResolutionUI();
            markViewportDirty(4);
          },
        },
        {
          label: 'Sol principal',
          checkable: true,
          active: sunOn,
          onClick: () => {
            setStageSunEnabled(!sunOn);
            markViewportDirty(4);
          },
        },
        { divider: true },
        {
          label: 'Rayos X (Alt+Z)',
          checkable: true,
          active: isViewportXrayActive(),
          onClick: () => toggleViewportXray(),
        },
        {
          label: 'Reiniciar cámara',
          onClick: () => resetCamera(),
        },
      ],
      'Visibilidad de escena'
    );
  });

  // --- Edición ---
  dom.btnSubEditScissors?.addEventListener('click', () => {
    toggleEditCutTool('scissors');
    syncModeSubbarState();
  });

  dom.btnSubEditBevel?.addEventListener('click', () => {
    runEditBevel();
  });

  dom.btnSubEditXray?.addEventListener('click', () => {
    toggleViewportXray();
    syncModeSubbarState();
  });

  dom.btnSubEditSel?.addEventListener('click', (e) => {
    e.stopPropagation();
    const multiOn = Boolean(edit?.editor?.multiSelectMode);
    const boxOn = Boolean(edit?.editor?.boxSelectMode);
    openSubmenu(
      dom.btnSubEditSel,
      [
        { label: 'Seleccionar todo', onClick: () => dom.btnEditSelectAll?.click() },
        { label: 'Invertir selección', onClick: () => dom.btnEditInvert?.click() },
        { label: 'Limpiar selección', onClick: () => dom.btnEditClearSel?.click() },
        { divider: true },
        { label: 'Multi-selección', checkable: true, active: multiOn, onClick: () => toggleEditMultiSelect() },
        { label: 'Selección en caja', checkable: true, active: boxOn, onClick: () => toggleEditBoxSelect() },
      ],
      'Selección'
    );
  });

  // --- Esculpido ---
  dom.btnSubSculptInvert?.addEventListener('click', () => {
    if (!sculpt?.sculptor) return;
    sculpt.sculptor.invert = !sculpt.sculptor.invert;
    syncSculptUI();
    syncModeSubbarState();
  });

  dom.btnSubSculptSym?.addEventListener('click', (e) => {
    e.stopPropagation();
    const cur = sculpt?.sculptor?.symmetry || 'none';
    const opts = readSelectOptions(dom.sculptSymmetry, [
      { value: 'none', label: 'Ninguna' },
      { value: 'x', label: 'Eje X' },
      { value: 'y', label: 'Eje Y' },
      { value: 'z', label: 'Eje Z' },
    ]);
    openSubmenu(
      dom.btnSubSculptSym,
      opts.map((o) => ({
        label: o.label,
        checkable: true,
        active: cur === o.value,
        onClick: () => {
          if (!sculpt?.sculptor) return;
          sculpt.sculptor.symmetry = o.value;
          syncSculptUI();
        },
      })),
      'Simetría'
    );
  });

  dom.btnSubSculptFalloff?.addEventListener('click', (e) => {
    e.stopPropagation();
    const cur = sculpt?.sculptor?.falloff || 'smooth';
    const opts = readSelectOptions(dom.sculptFalloff, [
      { value: 'smooth', label: 'Suave' },
      { value: 'sphere', label: 'Esférica' },
      { value: 'sharp', label: 'Punta' },
      { value: 'flat', label: 'Plana' },
    ]);
    openSubmenu(
      dom.btnSubSculptFalloff,
      opts.map((o) => ({
        label: o.label,
        checkable: true,
        active: cur === o.value,
        onClick: () => {
          if (!sculpt?.sculptor) return;
          sculpt.sculptor.falloff = o.value;
          syncSculptUI();
        },
      })),
      'Caída del pincel'
    );
  });

  dom.btnSubSculptSubdiv?.addEventListener('click', () => {
    subdivideSelectedMesh();
  });

  dom.btnSubSculptMesh?.addEventListener('click', (e) => {
    e.stopPropagation();
    const frontOnly = Boolean(sculpt?.sculptor?.frontFacesOnly);
    openSubmenu(
      dom.btnSubSculptMesh,
      [
        { label: 'Simplificar 25%', onClick: () => void simplifySelectedMesh(25) },
        { label: 'Simplificar 50%', onClick: () => void simplifySelectedMesh(50) },
        { label: 'Aplicar material arcilla', onClick: () => applyClayMaterialToSelected() },
        { label: '+ Nueva esfera de arcilla', onClick: () => addClaySphere() },
        { label: 'Enfocar malla', onClick: () => (sceneStore.selected ? focusOnObject(sceneStore.selected) : resetCamera()) },
        { divider: true },
        {
          label: 'Solo caras frontales',
          checkable: true,
          active: frontOnly,
          onClick: () => {
            if (!sculpt?.sculptor) return;
            sculpt.sculptor.frontFacesOnly = !frontOnly;
            syncSculptUI();
          },
        },
      ],
      'Utilidades de malla'
    );
  });

  // --- Pintar ---
  dom.btnSubPaintSym?.addEventListener('click', (e) => {
    e.stopPropagation();
    const cur = paint?.painter?.symmetry || 'none';
    const opts = readSelectOptions(dom.paintSymmetry, [
      { value: 'none', label: 'Ninguna' },
      { value: 'x', label: 'Eje X' },
      { value: 'y', label: 'Eje Y' },
      { value: 'z', label: 'Eje Z' },
    ]);
    openSubmenu(
      dom.btnSubPaintSym,
      opts.map((o) => ({
        label: o.label,
        checkable: true,
        active: cur === o.value,
        onClick: () => {
          if (!paint?.painter) return;
          paint.painter.symmetry = o.value;
          paint.painter.hover = null;
          syncPaintUI();
        },
      })),
      'Simetría'
    );
  });

  dom.btnSubPaintFill?.addEventListener('click', () => fillPaintTargetAll());
  dom.btnSubPaintClear?.addEventListener('click', () => clearPaintTarget());

  dom.btnSubPaintMode?.addEventListener('click', (e) => {
    e.stopPropagation();
    const curMode = paint?.painter?.paintMode || 'texture';
    const frontOnly = Boolean(paint?.painter?.frontFacesOnly);
    const modeOpts = readSelectOptions(dom.paintMode, [
      { value: 'texture', label: 'Textura UV' },
      { value: 'vertex', label: 'Vértices' },
    ]);
    openSubmenu(
      dom.btnSubPaintMode,
      [
        ...modeOpts.map((o) => ({
          label: o.label,
          checkable: true,
          active: curMode === o.value,
          onClick: () => {
            if (dom.paintMode) {
              dom.paintMode.value = o.value;
              dom.paintMode.dispatchEvent(new Event('change', { bubbles: true }));
            } else if (paint?.painter) {
              paint.painter.paintMode = o.value;
              syncPaintUI();
            }
          },
        })),
        { divider: true },
        {
          label: 'Solo caras frontales',
          checkable: true,
          active: frontOnly,
          onClick: () => {
            if (!paint?.painter) return;
            paint.painter.frontFacesOnly = !frontOnly;
            syncPaintUI();
          },
        },
        { label: 'Nueva / configurar textura', onClick: () => openPaintTextureSetupModal() },
      ],
      'Modo de pintura'
    );
  });

  dom.btnSubPaintUv?.addEventListener('click', () => dom.btnPaintEditUv?.click());

  // --- Esqueleto ---
  dom.btnSubRigXray?.addEventListener('click', () => {
    toggleViewportXray();
    syncModeSubbarState();
  });
  dom.btnSubRigMirror?.addEventListener('click', () => {
    dom.btnRigMirror?.click();
    syncModeSubbarState();
  });
  dom.btnSubRigMagnet?.addEventListener('click', () => {
    dom.btnRigMagnet?.click();
    syncModeSubbarState();
  });
  dom.btnSubRigWeights?.addEventListener('click', () => {
    if (dom.btnRigWeights && !dom.btnRigWeights.hidden && !dom.btnRigWeights.disabled) {
      dom.btnRigWeights.click();
    } else if (dom.btnRigBind && !dom.btnRigBind.disabled) {
      dom.btnRigBind.click();
    }
    syncModeSubbarState();
  });
  dom.btnSubRigPose?.addEventListener('click', (e) => {
    e.stopPropagation();
    const previewOn = Boolean(dom.btnRigPosePreview?.classList.contains('is-active'));
    const lockActive = Boolean(dom.btnRigLockBone?.classList.contains('is-active'));
    const axisEl = dom.rigMirrorAxis;
    const axisCur = axisEl ? String(axisEl.value || 'x').toLowerCase() : '';
    const items = [
      {
        label: previewOn ? 'Salir de prueba de pose' : 'Probar pose',
        checkable: true,
        active: previewOn,
        disabled: !dom.btnRigPosePreview || dom.btnRigPosePreview.disabled,
        onClick: () => dom.btnRigPosePreview?.click(),
      },
      {
        label: 'Pose neutra (Reset)',
        disabled: !dom.btnRigPoseReset || dom.btnRigPoseReset.disabled,
        onClick: () => dom.btnRigPoseReset?.click(),
      },
      { divider: true },
      {
        label: 'Suavizar pesos',
        disabled: !dom.btnRigSmoothWeights || dom.btnRigSmoothWeights.disabled,
        onClick: () => dom.btnRigSmoothWeights?.click(),
      },
      {
        label: 'Limpiar pesos bajos',
        disabled: !dom.btnRigPruneWeights || dom.btnRigPruneWeights.disabled,
        onClick: () => dom.btnRigPruneWeights?.click(),
      },
    ];
    if (dom.btnRigLockBone) {
      items.push({
        label: 'Bloquear hueso',
        checkable: true,
        active: lockActive,
        disabled: Boolean(dom.btnRigLockBone.disabled),
        onClick: () => dom.btnRigLockBone?.click(),
      });
    }
    if (axisEl && axisEl.options && axisEl.options.length) {
      items.push({ divider: true });
      Array.from(axisEl.options).forEach((opt) => {
        const val = String(opt.value || '').toLowerCase();
        items.push({
          label: `Eje espejo: ${opt.textContent || opt.value}`,
          checkable: true,
          active: axisCur === val,
          disabled: Boolean(axisEl.disabled),
          onClick: () => {
            axisEl.value = opt.value;
            axisEl.dispatchEvent(new Event('change', { bubbles: true }));
          },
        });
      });
    }
    openSubmenu(dom.btnSubRigPose, items, 'Pose y pesos');
  });

  document.addEventListener('pointerdown', (e) => {
    const pop = dom.modeSubbarPopover;
    if (!pop || pop.hidden) return;
    const t = e.target;
    if (pop.contains?.(t)) return;
    if (_openAnchor?.contains?.(t)) return;
    closeModeSubbarPopover();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && dom.modeSubbarPopover && !dom.modeSubbarPopover.hidden) {
      closeModeSubbarPopover();
    }
  });

  window.addEventListener('resize', () => {
    if (dom.modeSubbarPopover && !dom.modeSubbarPopover.hidden) closeModeSubbarPopover();
  });
  window.addEventListener('made3d:app-mode-change', () => {
    closeModeSubbarPopover();
    syncModeSubbarBars();
  });
  window.addEventListener('made3d:close-mode-subbar', () => {
    closeModeSubbarPopover();
  });
  window.addEventListener('made3d:mode-subbar-sync', () => {
    syncModeSubbarState();
  });

  syncModeSubbarBars(viewport.appMode || 'pose');
}
