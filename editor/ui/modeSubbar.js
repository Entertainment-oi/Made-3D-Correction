import { dom } from '../dom.js';
import { viewport, sceneStore, lighting, sculpt, edit, paint } from '../store.js';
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
  runEditJoin,
  runEditSeparate,
  runEditFillHoles,
  runEditConnectCut,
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
    if (it.heading) {
      html.push(`<div class="msp-head msp-section">${it.heading}</div>`);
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
  const popW = pop.offsetWidth || 200;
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

function openSceneViewSubmenu(anchor, { focusLabel = 'Enfocar selección (F)', title = 'Vista' } = {}) {
  const floorOn = Boolean(sceneStore.floor?.visible);
  const gridOn = Boolean(sceneStore.grid?.visible);
  const shadowsOn = Boolean(lighting.shadowsEnabled);
  const sunOn = Boolean(!lighting.neutralMode && isStageSunActive());
  const xrayOn = isViewportXrayActive();
  openSubmenu(
    anchor,
    [
      {
        label: 'Rayos X (Alt+Z)',
        checkable: true,
        active: xrayOn,
        onClick: () => toggleViewportXray(),
      },
      { divider: true },
      { heading: 'Escena' },
      {
        label: 'Suelo visible',
        checkable: true,
        active: floorOn,
        onClick: () => {
          if (sceneStore.floor) sceneStore.floor.visible = !floorOn;
          markViewportDirty(3);
        },
      },
      {
        label: 'Rejilla visible',
        checkable: true,
        active: gridOn,
        onClick: () => {
          if (sceneStore.grid) sceneStore.grid.visible = !gridOn;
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
      { heading: 'Cámara' },
      {
        label: focusLabel,
        onClick: () => (sceneStore.selected ? focusOnObject(sceneStore.selected) : resetCamera()),
      },
      {
        label: 'Reiniciar cámara',
        onClick: () => resetCamera(),
      },
    ],
    title
  );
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

  for (const viewBtn of [dom.btnSubPoseView, dom.btnSubEditView, dom.btnSubSculptView, dom.btnSubPaintView, dom.btnSubRigView]) {
    if (viewBtn) viewBtn.classList.toggle('is-active', xrayOn);
  }

  if (dom.btnSubEditAction && edit?.editor) {
    const scissorsOn = Boolean(edit.active && edit.editor.cutTool === 'scissors');
    dom.btnSubEditAction.classList.toggle('is-active', scissorsOn);
    if (dom.subEditActionLabel) dom.subEditActionLabel.textContent = scissorsOn ? 'Acción · Trazo' : 'Acción';
  }

  if (dom.btnSubEditSel && edit?.editor) {
    const on = Boolean(edit.editor.multiSelectMode || edit.editor.boxSelectMode);
    dom.btnSubEditSel.classList.toggle('is-active', on);
  }

  if (dom.btnSubSculptAction && sculpt?.sculptor) {
    const sym = sculpt.sculptor.symmetry || 'none';
    const inv = Boolean(sculpt.sculptor.invert);
    const active = inv || sym !== 'none';
    dom.btnSubSculptAction.classList.toggle('is-active', active);
    if (dom.subSculptActionLabel) {
      const tags = [];
      if (inv) tags.push('−');
      if (sym !== 'none') tags.push(sym.toUpperCase());
      dom.subSculptActionLabel.textContent = tags.length ? `Acción · ${tags.join(' ')}` : 'Acción';
    }
  }

  if (dom.btnSubPaintAction && paint?.painter) {
    const sym = paint.painter.symmetry || 'none';
    dom.btnSubPaintAction.classList.toggle('is-active', sym !== 'none');
    if (dom.subPaintActionLabel) {
      dom.subPaintActionLabel.textContent = sym !== 'none' ? `Acción · ${sym.toUpperCase()}` : 'Acción';
    }
  }

  if (dom.btnSubRigAction) {
    const mirrorOn = Boolean(dom.btnRigMirror?.classList.contains('is-active'));
    const magnetOn = Boolean(dom.btnRigMagnet?.classList.contains('is-active'));
    const weightsOn = Boolean(dom.btnRigWeights?.classList.contains('is-active'));
    const poseOn = Boolean(dom.btnRigPosePreview?.classList.contains('is-active'));
    const anyOn = mirrorOn || magnetOn || weightsOn || poseOn;
    dom.btnSubRigAction.classList.toggle('is-active', anyOn);
    if (dom.subRigActionLabel) {
      if (poseOn) dom.subRigActionLabel.textContent = 'Acción · Pose';
      else if (weightsOn) dom.subRigActionLabel.textContent = 'Acción · Pesos';
      else dom.subRigActionLabel.textContent = 'Acción';
    }
  }
}

export function initModeSubbar() {
  if (_bound) return;
  _bound = true;

  // --- Espacio global ---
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

  // --- Objeto / Pose ---
  dom.btnSubPoseAction?.addEventListener('click', (e) => {
    e.stopPropagation();
    const hasSel = getSelectedObjects().length > 0;
    openSubmenu(
      dom.btnSubPoseAction,
      [
        { heading: 'Posicionamiento' },
        { label: 'Apoyar en el suelo (Y=0)', disabled: !hasSel, onClick: () => alignSelectedObjectsToGround() },
        { label: 'Centrar en origen (0,0,0)', disabled: !hasSel, onClick: () => applyTransformReset('center') },
        { divider: true },
        { heading: 'Restablecer' },
        { label: 'Posición', disabled: !hasSel, onClick: () => applyTransformReset('pos') },
        { label: 'Rotación', disabled: !hasSel, onClick: () => applyTransformReset('rot') },
        { label: 'Escala', disabled: !hasSel, onClick: () => applyTransformReset('scale') },
        { label: 'Restablecer todo', disabled: !hasSel, onClick: () => applyTransformReset('all') },
        { divider: true },
        { heading: 'Espejo' },
        { label: 'Voltear eje X', disabled: !hasSel, onClick: () => mirrorSelectedAxis('x') },
        { label: 'Voltear eje Y', disabled: !hasSel, onClick: () => mirrorSelectedAxis('y') },
        { label: 'Voltear eje Z', disabled: !hasSel, onClick: () => mirrorSelectedAxis('z') },
      ],
      'Acciones de objeto'
    );
  });

  dom.btnSubPoseView?.addEventListener('click', (e) => {
    e.stopPropagation();
    openSceneViewSubmenu(dom.btnSubPoseView, { focusLabel: 'Enfocar selección (F)', title: 'Vista' });
  });

  // --- Edición ---
  dom.btnSubEditAction?.addEventListener('click', (e) => {
    e.stopPropagation();
    const active = Boolean(edit.active);
    const hasMesh = Boolean(edit.editor?.mesh);
    const stats = active ? edit.editor?.getStats?.() : null;
    const hasSel = Boolean(stats && stats.selectedCount > 0);
    const canConnect =
      hasMesh &&
      active &&
      Boolean(stats) &&
      (edit.editor.selectionMode === 'vertex' || edit.editor.selectionMode === 'edge') &&
      stats.selectedCount === 2;
    const scissorsOn = Boolean(active && edit.editor?.cutTool === 'scissors');

    openSubmenu(
      dom.btnSubEditAction,
      [
        { heading: 'Topología' },
        { label: 'Unir (soldar / puente)', disabled: !hasMesh || !active || !hasSel, onClick: () => runEditJoin() },
        { label: 'Separar', disabled: !hasMesh || !active || !hasSel, onClick: () => runEditSeparate() },
        { label: 'Llenar huecos', disabled: !hasMesh || !active, onClick: () => runEditFillHoles() },
        { label: 'Biselar', disabled: !hasMesh || !active || !hasSel, onClick: () => runEditBevel() },
        { divider: true },
        { heading: 'Corte' },
        { label: 'Cortar V-V (2 puntos)', disabled: !canConnect, onClick: () => runEditConnectCut() },
        {
          label: 'Trazo (corte libre)',
          checkable: true,
          active: scissorsOn,
          disabled: !hasMesh,
          onClick: () => toggleEditCutTool('scissors'),
        },
      ],
      'Acciones de edición'
    );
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
        { heading: 'Modo de selección' },
        { label: 'Multi-selección', checkable: true, active: multiOn, onClick: () => toggleEditMultiSelect() },
        { label: 'Selección en caja', checkable: true, active: boxOn, onClick: () => toggleEditBoxSelect() },
      ],
      'Selección'
    );
  });

  dom.btnSubEditView?.addEventListener('click', (e) => {
    e.stopPropagation();
    openSceneViewSubmenu(dom.btnSubEditView, { focusLabel: 'Enfocar malla (F)', title: 'Vista' });
  });

  // --- Esculpido ---
  dom.btnSubSculptAction?.addEventListener('click', (e) => {
    e.stopPropagation();
    const invOn = Boolean(sculpt?.sculptor?.invert);
    const frontOnly = Boolean(sculpt?.sculptor?.frontFacesOnly);
    const curSym = sculpt?.sculptor?.symmetry || 'none';
    const curFalloff = sculpt?.sculptor?.falloff || 'smooth';
    const symOpts = readSelectOptions(dom.sculptSymmetry, [
      { value: 'none', label: 'Ninguna' },
      { value: 'x', label: 'Eje X' },
      { value: 'y', label: 'Eje Y' },
      { value: 'z', label: 'Eje Z' },
    ]);
    const falloffOpts = readSelectOptions(dom.sculptFalloff, [
      { value: 'smooth', label: 'Suave' },
      { value: 'sphere', label: 'Esférica' },
      { value: 'tip', label: 'Punta fina' },
      { value: 'flat', label: 'Plana' },
    ]);

    openSubmenu(
      dom.btnSubSculptAction,
      [
        { heading: 'Pincel' },
        {
          label: 'Invertir (añadir / restar)',
          checkable: true,
          active: invOn,
          onClick: () => {
            if (!sculpt?.sculptor) return;
            sculpt.sculptor.invert = !sculpt.sculptor.invert;
            syncSculptUI();
          },
        },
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
        { divider: true },
        { heading: 'Simetría' },
        ...symOpts.map((o) => ({
          label: o.label,
          checkable: true,
          active: curSym === o.value,
          onClick: () => {
            if (!sculpt?.sculptor) return;
            sculpt.sculptor.symmetry = o.value;
            sculpt.sculptor.hover = null;
            syncSculptUI();
          },
        })),
        { divider: true },
        { heading: 'Caída del pincel' },
        ...falloffOpts.map((o) => ({
          label: o.label,
          checkable: true,
          active: curFalloff === o.value,
          onClick: () => {
            if (!sculpt?.sculptor) return;
            sculpt.sculptor.falloff = o.value;
            syncSculptUI();
          },
        })),
        { divider: true },
        { heading: 'Malla' },
        { label: 'Subdividir malla', onClick: () => subdivideSelectedMesh() },
        { label: 'Simplificar 25%', onClick: () => void simplifySelectedMesh(25) },
        { label: 'Simplificar 50%', onClick: () => void simplifySelectedMesh(50) },
        { label: 'Aplicar material arcilla', onClick: () => applyClayMaterialToSelected() },
        { label: '+ Nueva esfera de arcilla', onClick: () => addClaySphere() },
      ],
      'Acciones de esculpido'
    );
  });

  dom.btnSubSculptView?.addEventListener('click', (e) => {
    e.stopPropagation();
    openSceneViewSubmenu(dom.btnSubSculptView, { focusLabel: 'Enfocar malla (F)', title: 'Vista' });
  });

  // --- Pintar ---
  dom.btnSubPaintAction?.addEventListener('click', (e) => {
    e.stopPropagation();
    const curSym = paint?.painter?.symmetry || 'none';
    const curMode = paint?.painter?.paintMode || 'texture';
    const frontOnly = Boolean(paint?.painter?.frontFacesOnly);
    const symOpts = readSelectOptions(dom.paintSymmetry, [
      { value: 'none', label: 'Ninguna' },
      { value: 'x', label: 'Eje X' },
      { value: 'y', label: 'Eje Y' },
      { value: 'z', label: 'Eje Z' },
    ]);
    const modeOpts = readSelectOptions(dom.paintMode, [
      { value: 'texture', label: 'Textura UV' },
      { value: 'vertex', label: 'Vértices' },
    ]);

    openSubmenu(
      dom.btnSubPaintAction,
      [
        { heading: 'Pintura' },
        { label: 'Rellenar todo', onClick: () => fillPaintTargetAll() },
        { label: 'Limpiar pintura', onClick: () => clearPaintTarget() },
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
        { divider: true },
        { heading: 'Modo' },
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
        { heading: 'Simetría' },
        ...symOpts.map((o) => ({
          label: o.label,
          checkable: true,
          active: curSym === o.value,
          onClick: () => {
            if (!paint?.painter) return;
            paint.painter.symmetry = o.value;
            paint.painter.hover = null;
            syncPaintUI();
          },
        })),
        { divider: true },
        { heading: 'UV y textura' },
        { label: 'Abrir editor UV', onClick: () => dom.btnPaintEditUv?.click() },
        { label: 'Nueva / configurar textura', onClick: () => openPaintTextureSetupModal() },
      ],
      'Acciones de pintura'
    );
  });

  dom.btnSubPaintView?.addEventListener('click', (e) => {
    e.stopPropagation();
    openSceneViewSubmenu(dom.btnSubPaintView, { focusLabel: 'Enfocar objeto (F)', title: 'Vista' });
  });

  // --- Esqueleto ---
  dom.btnSubRigAction?.addEventListener('click', (e) => {
    e.stopPropagation();
    const mirrorOn = Boolean(dom.btnRigMirror?.classList.contains('is-active'));
    const magnetOn = Boolean(dom.btnRigMagnet?.classList.contains('is-active'));
    const lockActive = Boolean(dom.btnRigLockBone?.classList.contains('is-active'));
    const previewOn = Boolean(dom.btnRigPosePreview?.classList.contains('is-active'));
    const weightsActive = Boolean(dom.btnRigWeights?.classList.contains('is-active'));
    const bindReady = Boolean(dom.btnRigBind && !dom.btnRigBind.hidden && !dom.btnRigBind.disabled);
    const weightsReady = Boolean(dom.btnRigWeights && !dom.btnRigWeights.hidden && !dom.btnRigWeights.disabled);
    const axisEl = dom.rigMirrorAxis;
    const axisCur = axisEl ? String(axisEl.value || 'x').toLowerCase() : '';

    const items = [
      { heading: 'Huesos' },
      {
        label: 'Espejo automático',
        checkable: true,
        active: mirrorOn,
        disabled: !dom.btnRigMirror || dom.btnRigMirror.disabled,
        onClick: () => dom.btnRigMirror?.click(),
      },
      {
        label: 'Imán a la malla',
        checkable: true,
        active: magnetOn,
        disabled: !dom.btnRigMagnet || dom.btnRigMagnet.disabled,
        onClick: () => dom.btnRigMagnet?.click(),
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
      items.push({ divider: true }, { heading: 'Eje espejo' });
      Array.from(axisEl.options).forEach((opt) => {
        const val = String(opt.value || '').toLowerCase();
        items.push({
          label: opt.textContent || opt.value,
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
    items.push(
      { divider: true },
      { heading: 'Pesos y vinculación' },
      {
        label: bindReady && !weightsReady ? 'Vincular malla al esqueleto' : 'Editar pesos de huesos',
        checkable: weightsReady,
        active: weightsActive,
        disabled: !weightsReady && !bindReady,
        onClick: () => {
          if (weightsReady) dom.btnRigWeights?.click();
          else if (bindReady) dom.btnRigBind?.click();
        },
      },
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
      { divider: true },
      { heading: 'Pose' },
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
      }
    );

    openSubmenu(dom.btnSubRigAction, items, 'Acciones de esqueleto');
  });

  dom.btnSubRigView?.addEventListener('click', (e) => {
    e.stopPropagation();
    openSceneViewSubmenu(dom.btnSubRigView, { focusLabel: 'Enfocar selección (F)', title: 'Vista' });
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
