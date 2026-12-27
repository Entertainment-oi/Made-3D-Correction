import {
  Painter,
  PAINT_BRUSH_PRESETS,
  PAINT_SYMMETRIES,
  PAINT_MODES,
  PAINT_RESOLUTIONS,
} from '../src/modules/paint.js';
import { isCssLandscape90 } from '../made3d.module.js';
import { rectToLogicalRect } from './ui/webControls.js';
import { recordColorHistory } from './paint/colorPaletteStore.js';
import { dom, setStatus, syncMeshTargetSelect, escapeHtml } from './dom.js';
import {
  viewport,
  sceneStore,
  cameraView,
  sculpt,
  edit,
  rig,
  paint,
  isMeshVisibleInHierarchy,
} from './store.js';
import { history } from './history.js';
import { selectObject } from './viewport.js';
import { exitCameraView } from './cameraView.js';
import { setSculptMode } from './sculptController.js';
import { setEditMode } from './editController.js';
import { syncSelectedUI, syncAppModeUI, syncGizmoXyzPanel, renderObjectList } from './inspectorUI.js';
import { syncRangeVisual, syncAllRanges } from './ui/rangeControls.js';
import { ensureLazyPanel, registerLazyPanelBinder } from './ui/lazyPanels.js';
import { registerModeDockCloseFlyouts } from './ui/modeDockBar.js';
import {
  getOrCreatePaintSpaceId,
  collectSpaceTextures,
} from './paint/textureSpaces.js';
import {
  configureTextureManager,
  clearDeclinedSetupMesh,
  markDeclinedSetupMesh,
  isSetupMeshDeclined,
  resetDeclinedSetupMeshes,
  syncTextureManagerScrollbar,
  bindTextureManagerDom,
  getPrimaryTex,
  hasMeshTexture,
  getMeshBaseColorHex,
  getPaintSpaceOwnerForMesh,
  registerPaintTexture,
  getFolderPaintContext,
  openInlineForm,
  closeInlineForm,
  renderPaintManagerList,
} from './paint/textureManager.js';
import {
  layoutPaintColorFlyout,
  updateColorControls,
  bindPaintColorControls,
} from './paint/colorWheel.js';
import {
  clearPendingUvPreviewTimers,
  clearPendingUvTimerOnly,
  updatePaintUvPreview,
  scheduleUvPreviewUpdate,
  closePaintUvModal,
  bindPaintUvControls,
} from './paint/uvPreview.js';

export { updatePaintUvPreview, hasMeshTexture, renderPaintManagerList };

let _bound = false;
let _pendingTexSetupMesh = null;
let _pendingTexSetupCallback = null;
let _pendingTexSetupForceNew = false;
let _lastTexBgChoice = 'uv-only';
let _uvEditorHooks = {
  openChoice: null,
  exitUvEditor: null,
  isUvActive: () => false,
  renderOverlay: null,
};

export function registerUvEditorHooks(hooks) {
  if (hooks && typeof hooks === 'object') {
    Object.assign(_uvEditorHooks, hooks);
  }
}

export function closePaintTextureSetupModal({ markDeclined = false } = {}) {
  if (markDeclined && _pendingTexSetupMesh) {
    markDeclinedSetupMesh(_pendingTexSetupMesh);
  }
  _pendingTexSetupMesh = null;
  _pendingTexSetupCallback = null;
  _pendingTexSetupForceNew = false;
  if (dom.paintTexSetupModal) {
    dom.paintTexSetupModal.hidden = true;
  }
}

export function openPaintTextureSetupModal(
  mesh,
  { onCreated = null, allowExisting = false, forceNew = false } = {}
) {
  if (!mesh || !Painter.isPaintable(mesh)) return false;
  if (!dom.paintTexSetupModal) {
    if (typeof document !== 'undefined' && document.getElementById('viewport-wrap')) {
      void ensureLazyPanel('paint').then(() => {
        if (dom.paintTexSetupModal) {
          openPaintTextureSetupModal(mesh, { onCreated, allowExisting, forceNew });
        }
      });
    }
    return false;
  }
  if (hasMeshTexture(mesh) && !allowExisting && !forceNew) {
    onCreated?.(getPrimaryTex(mesh), mesh);
    return false;
  }
  _pendingTexSetupMesh = mesh;
  _pendingTexSetupCallback = typeof onCreated === 'function' ? onCreated : null;
  _pendingTexSetupForceNew = Boolean(forceNew);

  const existingTex = getPrimaryTex(mesh);
  const folderCtx = getFolderPaintContext(mesh);
  const meshLabel = mesh.name || `Malla #${mesh.id}`;

  if (dom.paintTexSetupMesh) {
    dom.paintTexSetupMesh.textContent = existingTex && !forceNew
      ? `Configura cómo crear o adaptar la textura de "${meshLabel}".`
      : `"${meshLabel}" necesita una textura. Configura cómo deseas crearla.`;
  }

  // Nombre
  const folderName = folderCtx?.folder?.name || '';
  const defaultName =
    existingTex && !forceNew
      ? (existingTex.userData?.customName || existingTex.name || meshLabel)
      : folderCtx
      ? `${folderName || 'Modelo'}_atlas`
      : `${meshLabel}_tex`;
  if (dom.paintTexNameInput) {
    dom.paintTexNameInput.value = defaultName;
  }

  // Alcance: carpeta completa vs objeto seleccionado
  if (dom.paintTexScopeRow) {
    if (folderCtx && folderCtx.meshes.length >= 2) {
      dom.paintTexScopeRow.hidden = false;
      if (dom.paintTexScopeDesc) {
        dom.paintTexScopeDesc.textContent =
          `"${folderName || 'Carpeta'}" tiene ${folderCtx.meshes.length} piezas. ¿Quieres 1 sola textura compartida para todo el modelo o solo para "${meshLabel}"?`;
      }
      const preferFolder = Boolean(folderCtx.sharedAtlasTex || !existingTex || folderCtx.meshes.some((m) => !hasMeshTexture(m)));
      if (dom.paintTexScopeFolder) dom.paintTexScopeFolder.checked = preferFolder;
      if (dom.paintTexScopeSingle) dom.paintTexScopeSingle.checked = !preferFolder;
    } else {
      dom.paintTexScopeRow.hidden = true;
      if (dom.paintTexScopeSingle) dom.paintTexScopeSingle.checked = true;
      if (dom.paintTexScopeFolder) dom.paintTexScopeFolder.checked = false;
    }
  }

  // Resolución
  const curW = existingTex?.mipmaps?.[0]?.width || existingTex?.width || Number(paint.painter.resolution) || 1024;
  const curH = existingTex?.mipmaps?.[0]?.height || existingTex?.height || curW;
  const defW = Math.max(64, Math.min(4096, Math.round(curW)));
  const defH = Math.max(64, Math.min(4096, Math.round(curH)));
  const presetVal = `${defW}x${defH}`;
  if (dom.paintTexSetupPreset) {
    const hasOpt = Array.from(dom.paintTexSetupPreset.options).some((o) => o.value === presetVal);
    dom.paintTexSetupPreset.value = hasOpt ? presetVal : 'custom';
  }
  if (dom.paintTexSetupWidth) dom.paintTexSetupWidth.value = String(defW);
  if (dom.paintTexSetupHeight) dom.paintTexSetupHeight.value = String(defH);

  // Color base y modo de fondo
  const baseHex = existingTex?.userData?.baseColorHex || getMeshBaseColorHex(mesh);
  if (dom.paintTexBgColor) dom.paintTexBgColor.value = baseHex;
  if (dom.paintTexSetupSwatch) dom.paintTexSetupSwatch.style.background = baseHex;
  if (dom.paintTexSetupBaseLabel) {
    dom.paintTexSetupBaseLabel.textContent = `Color base: ${baseHex.toUpperCase()}`;
  }

  const curBgMode = existingTex?.userData?.backgroundMode || _lastTexBgChoice;
  if (dom.paintTexBgTransparent) dom.paintTexBgTransparent.checked = curBgMode === 'transparent';
  if (dom.paintTexBgUv) dom.paintTexBgUv.checked = curBgMode === 'uv-only';
  if (dom.paintTexBgSolid) dom.paintTexBgSolid.checked = curBgMode === 'solid';

  const hasAnyExistingTex = Boolean(
    existingTex || folderCtx?.meshes?.some((m) => hasMeshTexture(m))
  );
  if (dom.paintTexPreserveRow) {
    dom.paintTexPreserveRow.hidden = !hasAnyExistingTex;
  }
  if (dom.paintTexPreserveCheck) {
    dom.paintTexPreserveCheck.checked = hasAnyExistingTex && !forceNew;
  }

  dom.paintTexSetupModal.hidden = false;
  return true;
}

function confirmPaintTextureSetup() {
  const mesh = _pendingTexSetupMesh;
  const cb = _pendingTexSetupCallback;
  const forceNew = _pendingTexSetupForceNew;
  if (!mesh || !Painter.isPaintable(mesh)) {
    closePaintTextureSetupModal();
    return;
  }
  const width = Math.max(64, Math.min(4096, Math.round(Number(dom.paintTexSetupWidth?.value) || 1024)));
  const height = Math.max(64, Math.min(4096, Math.round(Number(dom.paintTexSetupHeight?.value) || 1024)));
  const backgroundMode = dom.paintTexBgTransparent?.checked
    ? 'transparent'
    : dom.paintTexBgSolid?.checked
    ? 'solid'
    : 'uv-only';
  const baseColor = dom.paintTexBgColor?.value || getMeshBaseColorHex(mesh);
  const texName = dom.paintTexNameInput?.value?.trim() || `${mesh.name || 'Textura'}`;
  const folderCtx = getFolderPaintContext(mesh);
  const spaceOwner = getPaintSpaceOwnerForMesh(mesh);
  const spaceId = getOrCreatePaintSpaceId(spaceOwner);
  const useFolderScope = Boolean(
    folderCtx &&
      folderCtx.meshes.length >= 2 &&
      dom.paintTexScopeRow &&
      !dom.paintTexScopeRow.hidden &&
      dom.paintTexScopeFolder?.checked
  );
  const preserveExisting = Boolean(
    dom.paintTexPreserveRow &&
      !dom.paintTexPreserveRow.hidden &&
      dom.paintTexPreserveCheck?.checked
  );

  _lastTexBgChoice = backgroundMode;
  clearDeclinedSetupMesh(mesh);

  let tex = null;

  if (useFolderScope) {
    const packRes = Painter.packSharedFolderUvAtlas(folderCtx.meshes, {
      width,
      height,
      backgroundMode,
      baseColor,
      preserveExisting,
      name: texName,
      folderName: folderCtx.folder?.name || '',
      scene: viewport.scene,
    });
    tex = packRes?.isTexture ? packRes : (packRes?.texture || null);
    if (tex) {
      for (const m of folderCtx.meshes) clearDeclinedSetupMesh(m);
    }
  } else {
    const existing = getPrimaryTex(mesh);
    if (existing && preserveExisting && !forceNew) {
      const upgraded = Painter.ensurePaintTexture(mesh, {
        width,
        height,
        backgroundMode,
        baseColor,
        name: texName,
        scene: viewport.scene,
      });
      if (upgraded) {
        tex = Painter.resizePaintTexture(mesh, { width, height }, viewport.scene) || upgraded;
      }
    } else {
      if (existing) registerPaintTexture(existing, spaceOwner);
      tex = Painter.ensurePaintTexture(mesh, {
        width,
        height,
        backgroundMode,
        baseColor,
        name: texName,
        forceCreate: true,
        scene: viewport.scene,
      });
    }
  }

  if (width === height && PAINT_RESOLUTIONS.includes(width)) {
    paint.painter.resolution = width;
  }

  if (tex) {
    tex.name = texName;
    if (!tex.userData) tex.userData = {};
    tex.userData.customName = texName;
    tex.userData.paintSpaceId = spaceId;
    if (!tex.userData.paintFolderId) tex.userData.paintFolderId = null;
    registerPaintTexture(tex, spaceOwner);
  }

  closePaintTextureSetupModal();

  if (tex) {
    syncSelectedUI();
    syncPaintUI();
    updatePaintUvPreview(mesh);
    if (dom.paintManagerPopover && !dom.paintManagerPopover.hidden) {
      renderPaintManagerList();
    }
    const bgLabel =
      backgroundMode === 'transparent'
        ? 'transparente'
        : backgroundMode === 'uv-only'
        ? 'solo UVs'
        : 'fondo completo';
    setStatus(
      useFolderScope
        ? `Atlas compartido "${texName}" (${width}×${height} px, ${folderCtx.meshes.length} piezas, ${bgLabel}) listo.`
        : `Textura "${texName}" (${width}×${height} px, ${bgLabel}) lista.`
    );
    cb?.(tex, mesh);
  }
}

const SYMMETRY_LABELS = { none: 'Ninguna', x: 'Eje X', y: 'Eje Y', z: 'Eje Z' };
const MODE_LABELS = { texture: 'Textura (UV)', vertex: 'Vértices' };
const PRESET_LABELS = {
  round: 'Redondo',
  hard: 'Duro',
  soft: 'Suave',
  chisel: 'Biselado',
  stipple: 'Tiza',
  splatter: 'Salpicar',
  pixel: 'Píxel',
  rake: 'Cerdas',
};

export function getPaintTargets() {
  const seen = new Set();
  const out = [];
  const pushVisible = (source) => {
    const parts = Painter.collectTargets(source);
    for (const m of parts) {
      if (!m || seen.has(m)) continue;
      if (!isMeshVisibleInHierarchy(m)) continue;
      seen.add(m);
      out.push(m);
    }
  };
  if (sceneStore.selected) pushVisible(sceneStore.selected);
  pushVisible(sceneStore.userObjects);
  return out;
}

export function getPaintPrimaryMesh() {
  if (Painter.isPaintable(sceneStore.selected)) return sceneStore.selected;
  if (sceneStore.selected) {
    const parts = Painter.collectTargets(sceneStore.selected);
    const visible = parts.find(isMeshVisibleInHierarchy);
    if (visible) return visible;
    if (parts.length) return parts[0];
  }
  const all = getPaintTargets();
  if (all.length) return all[0];
  const any = Painter.collectTargets(sceneStore.userObjects);
  return any.length ? any[0] : null;
}

function syncPaintFlyoutLayering() {
  const colorOpen = Boolean(dom.popPaintColor && !dom.popPaintColor.hidden);
  const moreOpen = Boolean(dom.popPaintMore && !dom.popPaintMore.hidden);
  const mgrOpen = Boolean(dom.paintManagerPopover && !dom.paintManagerPopover.hidden);
  dom.paintParamsBar?.classList.toggle('has-open-flyout', colorOpen || moreOpen);
  dom.paintTopLeft?.classList.toggle('has-open-flyout', mgrOpen);
}

export function closePaintFlyouts(exceptId = null) {
  const flyouts = [dom.popPaintBrushes, dom.popPaintColor, dom.popPaintMore, dom.paintManagerPopover];
  for (const f of flyouts) {
    if (f && f.id !== exceptId) f.hidden = true;
  }
  const colorOpen = Boolean(dom.popPaintColor && !dom.popPaintColor.hidden);
  const moreOpen = Boolean(dom.popPaintMore && !dom.popPaintMore.hidden);
  const mgrOpen = Boolean(dom.paintManagerPopover && !dom.paintManagerPopover.hidden);
  dom.btnPaintColor?.classList.toggle('is-active', colorOpen);
  dom.btnPaintColor?.setAttribute('aria-expanded', colorOpen ? 'true' : 'false');
  dom.btnPaintMore?.classList.toggle('is-active', moreOpen);
  dom.btnPaintMenu?.classList.toggle('is-active', mgrOpen);
  dom.btnPaintMenu?.setAttribute('aria-expanded', mgrOpen ? 'true' : 'false');
  syncPaintFlyoutLayering();
}
registerModeDockCloseFlyouts('pintar', closePaintFlyouts);

function positionPaintBrushFlyout() {
  const flyout = dom.popPaintBrushes;
  const wrap = dom.viewportWrap;
  const btn = dom.btnPaintBrush || dom.paintBrushBar;
  if (!flyout || !wrap || !btn) return;
  if (
    flyout.classList.contains('is-mode-dock-flyout') &&
    (!dom.paintBrushBar?.dataset?.leBarPos || dom.paintBrushBar.dataset.leBarPos === 'bottom-center')
  ) {
    flyout.style.left = '';
    flyout.style.right = '';
    flyout.style.top = '';
    flyout.style.bottom = '';
    flyout.style.maxHeight = '';
    flyout.style.transform = '';
    return;
  }
  const isRot90 = isCssLandscape90();
  const wrapRect = rectToLogicalRect(wrap.getBoundingClientRect(), {
    isRot90,
    innerWidth: window.innerWidth,
  });
  const btnRect = rectToLogicalRect(btn.getBoundingClientRect(), {
    isRot90,
    innerWidth: window.innerWidth,
  });
  if (!wrapRect.width || !wrapRect.height || !btnRect.height) return;
  const flyW = flyout.offsetWidth || 248;
  const estH = flyout.offsetHeight || 240;
  const btnRelLeft = btnRect.left - wrapRect.left;
  const btnRelRight = btnRect.right - wrapRect.left;
  const onRightSide = btnRelLeft + btnRect.width * 0.5 > wrapRect.width * 0.55;
  let nextLeft = onRightSide ? btnRelLeft - flyW - 10 : btnRelRight + 10;
  nextLeft = Math.max(10, Math.min(Math.max(10, wrapRect.width - flyW - 10), nextLeft));

  const centerY = btnRect.top + btnRect.height * 0.5 - wrapRect.top;
  const minCenter = estH * 0.5 + 10;
  const maxCenter = Math.max(minCenter, wrapRect.height - estH * 0.5 - 66);
  const clamped = Math.max(minCenter, Math.min(maxCenter, centerY));
  flyout.style.left = `${Math.round(nextLeft)}px`;
  flyout.style.right = 'auto';
  flyout.style.top = `${Math.round(clamped)}px`;
  flyout.style.transform = 'translateY(-50%)';

  // Barra de pinceles abajo: el submenú se abre encima del botón Pincel.
  if (dom.paintBrushBar?.dataset?.leBarPos?.startsWith('bottom')) {
    const centerX = btnRelLeft + btnRect.width * 0.5 - flyW * 0.5;
    const maxLeft = Math.max(10, wrapRect.width - flyW - 10);
    const spaceAbove = btnRect.top - wrapRect.top - 20;
    flyout.style.left = `${Math.round(Math.max(10, Math.min(maxLeft, centerX)))}px`;
    flyout.style.maxHeight = `${Math.round(spaceAbove)}px`;
    flyout.style.top = `${Math.round(Math.max(10, spaceAbove + 10 - Math.min(estH, spaceAbove)))}px`;
    flyout.style.transform = 'none';
  } else {
    flyout.style.maxHeight = '';
  }
}

function openPaintBrushFlyout() {
  if (!dom.popPaintBrushes) return;
  closePaintFlyouts(dom.popPaintBrushes.id);
  dom.popPaintBrushes.hidden = false;
  syncPaintUI();
  requestAnimationFrame(() => positionPaintBrushFlyout());
}

export function syncPaintUI() {
  const active = Boolean(paint.active);
  const painter = paint.painter;

  if (dom.paintTopLeft) dom.paintTopLeft.hidden = !active;
  if (dom.paintBrushBar) dom.paintBrushBar.hidden = !active;
  if (dom.paintParamsBar) dom.paintParamsBar.hidden = !active;
  if (dom.paintUvCard) dom.paintUvCard.hidden = !active;
  if (!active) {
    closePaintFlyouts();
    closePaintUvModal();
    closeInlineForm();
  } else {
    syncPaintFlyoutLayering();
  }

  const toolActive = Boolean(paint.active && painter.enabled);
  document.querySelectorAll('[data-paint-tool]').forEach((btn) => {
    btn.classList.toggle('is-active', toolActive && btn.dataset.paintTool === painter.tool);
  });

  const activePreset = PAINT_BRUSH_PRESETS.includes(painter.brushPreset) ? painter.brushPreset : 'round';
  const presetLabel = PRESET_LABELS[activePreset] || 'Redondo';
  document.querySelectorAll('[data-paint-brush-preset]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.paintBrushPreset === activePreset);
  });
  if (dom.paintBrushPresetBadge) dom.paintBrushPresetBadge.textContent = presetLabel;
  if (dom.btnPaintBrush) {
    dom.btnPaintBrush.title = `Pincel · ${presetLabel} (2× clic para cambiar tipo)`;
  }

  updateColorControls(painter.color);

  if (dom.paintRadius) {
    dom.paintRadius.value = String(painter.radius);
    syncRangeVisual(dom.paintRadius);
    if (dom.paintRadiusVal) dom.paintRadiusVal.textContent = painter.radius.toFixed(2);
  }
  if (dom.paintStrength) {
    dom.paintStrength.value = String(painter.strength);
    syncRangeVisual(dom.paintStrength);
    if (dom.paintStrengthVal) dom.paintStrengthVal.textContent = painter.strength.toFixed(2);
  }
  if (dom.paintHardness) {
    dom.paintHardness.value = String(painter.hardness);
    syncRangeVisual(dom.paintHardness);
    if (dom.paintHardnessVal) dom.paintHardnessVal.textContent = painter.hardness.toFixed(2);
  }
  if (dom.paintSymmetry) dom.paintSymmetry.value = painter.symmetry;
  if (dom.paintMode) dom.paintMode.value = painter.paintMode;
  if (dom.paintResolution) {
    dom.paintResolution.value = String(painter.resolution);
    dom.paintResolution.disabled = painter.paintMode === 'vertex';
  }
  if (dom.paintFrontOnly) dom.paintFrontOnly.checked = Boolean(painter.frontFacesOnly);

  const paintTargets = getPaintTargets();
  const targetMesh = getPaintPrimaryMesh();
  syncMeshTargetSelect(dom.paintTargetMesh, paintTargets, targetMesh, 'Sin mallas');
  if (dom.btnPaintFillAll) dom.btnPaintFillAll.disabled = !targetMesh;
  if (dom.btnPaintClear) dom.btnPaintClear.disabled = !targetMesh;
  if (dom.btnPaintCreateTex) {
    dom.btnPaintCreateTex.hidden = !targetMesh || painter.paintMode !== 'texture';
  }
  if (dom.btnPaintEditUv) {
    dom.btnPaintEditUv.disabled = !targetMesh;
  }

  if (dom.paintMeshInfo) {
    if (targetMesh) {
      const vCount = targetMesh.geometry?.attributes?.position?.count || 0;
      const tex = getPrimaryTex(targetMesh);
      const spaceOwner = getPaintSpaceOwnerForMesh(targetMesh);
      if (tex) registerPaintTexture(tex, spaceOwner);
      const isPaintTex = Boolean(tex?.userData?.isPaintTexture && tex?.mipmaps?.[0]);
      const bgHint = tex?.userData?.backgroundMode === 'uv-only'
        ? ' · Solo UVs'
        : tex?.userData?.backgroundMode === 'transparent'
        ? ' · Transparente'
        : '';
      const uvHint = tex?.userData?.sharedFolderAtlas
        ? ' · Atlas compartido'
        : targetMesh.geometry?._customUnwrappedUvs
        ? ' · Atlas UV auto'
        : '';
      const detail =
        painter.paintMode === 'vertex'
          ? `${vCount.toLocaleString('es-ES')} vértices`
          : isPaintTex
          ? `Textura ${tex.mipmaps[0].width}×${tex.mipmaps[0].height} px${bgHint}${uvHint}`
          : tex?.image?.width
          ? `Textura ${tex.image.width}×${tex.image.height} px${bgHint}${uvHint}`
          : 'Sin textura aún (toca para crear)';
      const lowPolyTip =
        painter.paintMode === 'vertex' && vCount < 400
          ? '<br><em>Pocos vértices: usa Textura (UV) para trazos nítidos.</em>'
          : '';
      const multiSuffix = paintTargets.length > 1 ? `<br>${paintTargets.length} mallas pintables` : '';
      dom.paintMeshInfo.innerHTML =
        `<strong>${escapeHtml(targetMesh.name || `Malla #${targetMesh.id}`)}</strong><br>${detail}${lowPolyTip}${multiSuffix}`;
    } else {
      dom.paintMeshInfo.textContent = 'Selecciona o crea una malla para pintar.';
    }
  }

  if (active) {
    updatePaintUvPreview(targetMesh);
    if (dom.paintManagerPopover && !dom.paintManagerPopover.hidden) {
      renderPaintManagerList();
    }
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('made3d:mode-subbar-sync'));
}

export function setPaintMode(enabled) {
  const next = Boolean(enabled);
  const wasActive = paint.active;

  if (!next && _uvEditorHooks.isUvActive?.()) {
    _uvEditorHooks.exitUvEditor?.({ commit: false, silent: true });
  }
  if (next && cameraView.activeSceneCam) exitCameraView();
  if (next && edit.active) setEditMode(false);
  if (next && sculpt.active) setSculptMode(false);
  if (next && rig.active) history._hooks.setRigMode?.(false);

  if (viewport.gizmo?.drag) {
    viewport.gizmo.cancel();
    if (dom.gizmoReadout) dom.gizmoReadout.hidden = true;
  }

  if (next && !Painter.isPaintable(sceneStore.selected)) {
    const candidate = getPaintPrimaryMesh();
    if (candidate) {
      sceneStore.selected = candidate;
      sceneStore.selectedList = [candidate];
      if (viewport.gizmo) viewport.gizmo.attach(candidate);
      renderObjectList();
      syncSelectedUI();
    }
  }

  paint.active = next;
  paint.painter.setEnabled(next && !viewport.isLayoutEditor);
  if (next) {
    paint.painter.previewHoverAtCenter?.(viewport.camera, getPaintTargets());
  } else {
    clearPendingUvPreviewTimers();
    closePaintTextureSetupModal();
    resetDeclinedSetupMeshes();
  }

  if (viewport.controls) {
    viewport.controls.enabled = !(cameraView.activeSceneCam && cameraView.camViewLocked);
  }
  if (viewport.gizmo) {
    const rigHidingGizmo = rig.active && (rig.rigger.boneTool || rig.rigger.weightPaint);
    viewport.gizmo.enabled = !viewport.isLayoutEditor && !next && !sculpt.active && !edit.active && !rigHidingGizmo;
    viewport.gizmo.visible =
      !next &&
      !sculpt.active &&
      !edit.active &&
      !rigHidingGizmo &&
      !(cameraView.activeSceneCam && sceneStore.selected === cameraView.activeSceneCam);
  }

  if (dom.paintOverlay) {
    dom.paintOverlay.hidden = !next;
    if (!next) {
      const ctx = dom.paintOverlay.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, dom.paintOverlay.width, dom.paintOverlay.height);
    }
  }
  dom.viewportWrap?.classList.toggle('is-paint-cursor', next);

  const nextMode = next
    ? 'pintar'
    : sculpt.active
    ? 'modelar'
    : edit.active
    ? 'edicion'
    : rig.active
    ? 'esqueleto'
    : 'pose';

  syncAppModeUI(nextMode);
  if (next && !dom.paintBrushBar && typeof document !== 'undefined' && document.getElementById('viewport-wrap')) {
    void ensureLazyPanel('paint').then(() => {
      if (paint.active || viewport.isLayoutEditor) syncPaintUI();
    });
  }
  if (next) {
    document.querySelectorAll('.seg-btn[data-mode]').forEach((btn) => {
      btn.classList.remove('is-active');
      btn.setAttribute('aria-pressed', 'false');
    });
  }
  syncPaintUI();
  syncGizmoXyzPanel();

  if (next && paint.painter.paintMode === 'texture' && !viewport.isLayoutEditor) {
    const primary = getPaintPrimaryMesh();
    if (primary && !hasMeshTexture(primary) && !isSetupMeshDeclined(primary)) {
      openPaintTextureSetupModal(primary);
    }
  }
}

export function setPaintToolActive(enabled) {
  if (!paint.active) return false;
  const next = Boolean(enabled);
  paint.painter.setEnabled(next && !viewport.isLayoutEditor);
  if (next) {
    paint.painter.previewHoverAtCenter?.(viewport.camera, getPaintTargets());
  }
  if (dom.paintOverlay) {
    dom.paintOverlay.hidden = !next;
    if (!next) {
      const ctx = dom.paintOverlay.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, dom.paintOverlay.width, dom.paintOverlay.height);
    }
  }
  dom.viewportWrap?.classList.toggle('is-paint-cursor', next);
  if (viewport.gizmo) {
    const rigHidingGizmo = rig.active && (rig.rigger.boneTool || rig.rigger.weightPaint);
    viewport.gizmo.enabled = !viewport.isLayoutEditor && !next && !sculpt.active && !edit.active && !rigHidingGizmo;
    viewport.gizmo.visible =
      !next &&
      !sculpt.active &&
      !edit.active &&
      !rigHidingGizmo &&
      !sceneStore.selected?.isAudio &&
      !sceneStore.selected?.userData?.audioMedia &&
      !(cameraView.activeSceneCam && sceneStore.selected === cameraView.activeSceneCam);
  }
  if (next) {
    viewport.gizmoXyzOpen = false;
    document.querySelectorAll('.seg-btn[data-mode]').forEach((btn) => {
      btn.classList.remove('is-active');
      btn.setAttribute('aria-pressed', 'false');
    });
  }
  syncPaintUI();
  syncGizmoXyzPanel();
  return next;
}

export function renderPaintOverlay(camera) {
  if (_uvEditorHooks.isUvActive?.()) {
    _uvEditorHooks.renderOverlay?.(camera);
    return;
  }
  if (!paint.active || !camera) return;
  paint.painter.drawAttachedOverlay(camera);
}

export function fillPaintTargetAll() {
  const mesh = getPaintPrimaryMesh();
  if (!mesh) {
    setStatus('Selecciona una malla para rellenar.', true);
    return;
  }
  if (paint.painter.paintMode === 'texture' && !hasMeshTexture(mesh)) {
    openPaintTextureSetupModal(mesh, {
      onCreated: () => fillPaintTargetAll(),
    });
    return;
  }
  if (paint.painter.isStroking) paint.painter.commitStroke();
  const res = paint.painter.fillAll(mesh, paint.painter.color, viewport.scene);
  if (res && res.diff) {
    history.push({
      type: 'paint',
      label: 'Relleno total',
      mesh: res.mesh,
      geometry: res.geometry,
      texture: res.texture,
      diff: res.diff,
    });
    syncSelectedUI();
    syncPaintUI();
    setStatus(`Color ${paint.painter.color.toUpperCase()} aplicado a "${mesh.name || 'malla'}".`);
  }
}

export function clearPaintTarget() {
  const mesh = getPaintPrimaryMesh();
  if (!mesh) {
    setStatus('Selecciona una malla para limpiar.', true);
    return;
  }
  if (paint.painter.isStroking) paint.painter.commitStroke();
  const res = paint.painter.clearPaint(mesh, viewport.scene);
  if (res && res.diff) {
    history.push({
      type: 'paint',
      label: 'Limpiar pintura',
      mesh: res.mesh,
      geometry: res.geometry,
      texture: res.texture,
      diff: res.diff,
    });
    syncSelectedUI();
    syncPaintUI();
    setStatus(`Pintura limpiada en "${mesh.name || 'malla'}".`);
  } else {
    setStatus('La malla ya se encuentra en su color base.');
  }
}

let _paintDomBound = false;
function bindPaintModeDom() {
  if (_paintDomBound || !dom.paintBrushBar) return;
  _paintDomBound = true;

  if (dom.paintSymmetry) {
    dom.paintSymmetry.innerHTML = '';
    for (const sym of PAINT_SYMMETRIES) {
      const opt = document.createElement('option');
      opt.value = sym;
      opt.textContent = SYMMETRY_LABELS[sym] || sym;
      opt.selected = sym === paint.painter.symmetry;
      dom.paintSymmetry.appendChild(opt);
    }
  }

  if (dom.paintMode) {
    dom.paintMode.innerHTML = '';
    for (const m of PAINT_MODES) {
      const opt = document.createElement('option');
      opt.value = m;
      opt.textContent = MODE_LABELS[m] || m;
      opt.selected = m === paint.painter.paintMode;
      dom.paintMode.appendChild(opt);
    }
  }

  if (dom.paintResolution) {
    dom.paintResolution.innerHTML = '';
    for (const res of PAINT_RESOLUTIONS) {
      const opt = document.createElement('option');
      opt.value = String(res);
      opt.textContent = `${res} px`;
      opt.selected = res === paint.painter.resolution;
      dom.paintResolution.appendChild(opt);
    }
  }

  bindPaintColorControls(syncPaintUI);

  // Menú hamburguesa superior izquierda (Gestor de texturas y carpetas)
  dom.btnPaintMenu?.addEventListener('click', () => {
    if (!dom.paintManagerPopover) return;
    const willOpen = dom.paintManagerPopover.hidden;
    closePaintFlyouts(willOpen ? dom.paintManagerPopover.id : null);
    dom.paintManagerPopover.hidden = !willOpen;
    dom.btnPaintMenu.classList.toggle('is-active', willOpen);
    dom.btnPaintMenu.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
    syncPaintFlyoutLayering();
    if (willOpen) {
      closeInlineForm();
      renderPaintManagerList();
      syncTextureManagerScrollbar({ createIfMissing: true });
    }
  });
  dom.btnPaintMgrClose?.addEventListener('click', () => {
    closePaintFlyouts();
    closeInlineForm();
  });
  dom.btnPaintMgrNewTex?.addEventListener('click', () => {
    const mesh = getPaintPrimaryMesh();
    if (!mesh) {
      setStatus('Selecciona un objeto para crear una textura.', true);
      return;
    }
    closePaintFlyouts();
    openPaintTextureSetupModal(mesh, { allowExisting: true, forceNew: true });
  });
  dom.btnPaintFolderAdd?.addEventListener('click', () => {
    const primary = getPaintPrimaryMesh();
    const spaceOwner = getPaintSpaceOwnerForMesh(primary);
    if (!spaceOwner) return;
    const spaceId = getOrCreatePaintSpaceId(spaceOwner);
    const { space } = collectSpaceTextures(spaceOwner, { sceneStore });
    const nextIdx = (space?.folders?.length || 0) + 1;
    openInlineForm('new-folder', `Carpeta ${nextIdx}`, null, spaceId);
  });

  bindTextureManagerDom();

  dom.btnPaintAtlasSync?.addEventListener('click', () => {
    const mesh = getPaintPrimaryMesh();
    const folderCtx = getFolderPaintContext(mesh);
    if (!folderCtx?.sharedAtlasTex) return;
    const addedCount =
      folderCtx.unsyncedMeshes?.length ||
      folderCtx.meshes.filter((m) => getPrimaryTex(m) !== folderCtx.sharedAtlasTex).length;
    const res = Painter.syncNewMeshesIntoSharedAtlas(folderCtx.sharedAtlasTex, folderCtx.meshes, {
      scene: viewport.scene,
    });
    if (res) {
      for (const m of folderCtx.meshes) clearDeclinedSetupMesh(m);
      syncSelectedUI();
      updatePaintUvPreview();
      renderPaintManagerList();
      syncPaintUI();
      history._hooks.onProjectDirty?.();
      setStatus(
        addedCount === 1
          ? '1 pieza nueva integrada al atlas compartido.'
          : `${addedCount} piezas nuevas integradas al atlas compartido.`
      );
    } else {
      setStatus('No se pudieron integrar las piezas nuevas al atlas.', true);
    }
  });

  // Doble toque o segundo toque en "Pincel" abre el menú de tipos de pincel.
  let brushSecondTapTimer = 0;
  let lastBrushTapAt = 0;
  document.querySelectorAll('[data-paint-tool]').forEach((btn) => {
    const tool = btn.dataset.paintTool;
    if (tool === 'brush') {
      btn.addEventListener('click', () => {
        const now = Date.now();
        const isSecondTap = now - lastBrushTapAt < 340;
        const alreadyBrush = paint.active && paint.painter.enabled && paint.painter.tool === 'brush';
        lastBrushTapAt = now;
        clearTimeout(brushSecondTapTimer);
        if (!paint.active) {
          paint.painter.tool = 'brush';
          setPaintMode(true);
          return;
        }
        if (!paint.painter.enabled) {
          paint.painter.tool = 'brush';
          setPaintToolActive(true);
          return;
        }
        if (isSecondTap || (alreadyBrush && dom.popPaintBrushes?.hidden)) {
          lastBrushTapAt = 0;
          openPaintBrushFlyout();
          return;
        }
        if (dom.popPaintBrushes && !dom.popPaintBrushes.hidden) {
          closePaintFlyouts();
        }
        paint.painter.tool = 'brush';
        syncPaintUI();
        brushSecondTapTimer = setTimeout(() => {
          lastBrushTapAt = 0;
        }, 360);
      });
    } else {
      btn.addEventListener('click', () => {
        clearTimeout(brushSecondTapTimer);
        lastBrushTapAt = 0;
        if (dom.popPaintBrushes) dom.popPaintBrushes.hidden = true;
        paint.painter.tool = tool;
        if (!paint.active) setPaintMode(true);
        else if (!paint.painter.enabled) setPaintToolActive(true);
        else syncPaintUI();
      });
    }
  });

  document.querySelectorAll('[data-paint-brush-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const preset = btn.dataset.paintBrushPreset;
      paint.painter.setBrushPreset(preset);
      paint.painter.tool = 'brush';
      closePaintFlyouts();
      if (!paint.active) setPaintMode(true);
      else if (!paint.painter.enabled) setPaintToolActive(true);
      else syncPaintUI();
      setStatus(`Pincel: ${PRESET_LABELS[paint.painter.brushPreset] || paint.painter.brushPreset}`);
    });
  });

  dom.btnPaintColor?.addEventListener('click', () => {
    if (!dom.popPaintColor) return;
    const willOpen = dom.popPaintColor.hidden;
    closePaintFlyouts(willOpen ? dom.popPaintColor.id : null);
    dom.popPaintColor.hidden = !willOpen;
    dom.btnPaintColor.classList.toggle('is-active', willOpen);
    dom.btnPaintColor.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
    syncPaintFlyoutLayering();
    if (willOpen) {
      syncAllRanges(dom.popPaintColor);
      updateColorControls(paint.painter.color);
      layoutPaintColorFlyout();
      requestAnimationFrame(() => layoutPaintColorFlyout());
    }
  });

  dom.paintRadius?.addEventListener('input', (e) => {
    const v = Number(e.target.value);
    paint.painter.radius = v;
    if (dom.paintRadiusVal) dom.paintRadiusVal.textContent = v.toFixed(2);
  });

  dom.paintStrength?.addEventListener('input', (e) => {
    const v = Number(e.target.value);
    paint.painter.strength = v;
    if (dom.paintStrengthVal) dom.paintStrengthVal.textContent = v.toFixed(2);
  });

  dom.paintHardness?.addEventListener('input', (e) => {
    const v = Number(e.target.value);
    paint.painter.hardness = v;
    if (dom.paintHardnessVal) dom.paintHardnessVal.textContent = v.toFixed(2);
  });

  dom.btnPaintMore?.addEventListener('click', () => {
    if (!dom.popPaintMore) return;
    const willOpen = dom.popPaintMore.hidden;
    closePaintFlyouts(willOpen ? dom.popPaintMore.id : null);
    dom.popPaintMore.hidden = !willOpen;
    dom.btnPaintMore.classList.toggle('is-active', willOpen);
    syncPaintFlyoutLayering();
    if (willOpen) syncPaintUI();
  });

  dom.paintSymmetry?.addEventListener('change', (e) => {
    paint.painter.symmetry = e.target.value;
    paint.painter.hover = null;
  });

  dom.paintMode?.addEventListener('change', (e) => {
    paint.painter.paintMode = e.target.value;
    if (paint.active && paint.painter.paintMode === 'texture') {
      const primary = getPaintPrimaryMesh();
      if (primary && !hasMeshTexture(primary)) {
        openPaintTextureSetupModal(primary);
      }
    }
    syncPaintUI();
    syncSelectedUI();
  });

  dom.paintResolution?.addEventListener('change', (e) => {
    const nextRes = Number(e.target.value) || 1024;
    paint.painter.resolution = nextRes;
    const mesh = getPaintPrimaryMesh();
    const tex = getPrimaryTex(mesh);
    if (mesh && paint.painter.paintMode === 'texture' && tex?.userData?.isPaintTexture) {
      Painter.resizePaintTexture(mesh, nextRes, viewport.scene);
      setStatus(`Resolución de textura ajustada a ${nextRes}×${nextRes} px.`);
    }
    syncPaintUI();
  });

  dom.paintFrontOnly?.addEventListener('change', (e) => {
    paint.painter.frontFacesOnly = e.target.checked;
  });

  dom.paintTargetMesh?.addEventListener('change', (e) => {
    const val = String(e.target.value || '');
    const targets = getPaintTargets();
    const nextMesh = targets.find((m, idx) => String(m.id ?? idx) === val);
    if (!nextMesh) return;
    if (paint.painter.isStroking) paint.painter.commitStroke();
    selectObject(nextMesh);
    paint.painter.previewHoverAtCenter?.(viewport.camera, [nextMesh]);
    if (paint.active && paint.painter.paintMode === 'texture' && !hasMeshTexture(nextMesh)) {
      openPaintTextureSetupModal(nextMesh);
    }
    setStatus(`Pintando: ${nextMesh.name || `Malla #${nextMesh.id}`}`);
  });

  dom.btnPaintFillAll?.addEventListener('click', fillPaintTargetAll);
  dom.btnPaintClear?.addEventListener('click', clearPaintTarget);
  dom.btnPaintCreateTex?.addEventListener('click', () => {
    closePaintFlyouts();
    const mesh = getPaintPrimaryMesh();
    if (mesh) openPaintTextureSetupModal(mesh, { allowExisting: true, forceNew: true });
  });
  dom.btnPaintEditUv?.addEventListener('click', () => {
    closePaintFlyouts();
    const mesh = getPaintPrimaryMesh();
    if (!mesh) {
      setStatus('Selecciona un objeto para editar sus UVs.', true);
      return;
    }
    _uvEditorHooks.openChoice?.(mesh);
  });

  // Modal de configuración de textura
  dom.paintTexBgColor?.addEventListener('input', (e) => {
    const hex = String(e.target.value || '#ffffff').toUpperCase();
    if (dom.paintTexSetupSwatch) {
      dom.paintTexSetupSwatch.style.background = hex;
    }
    if (dom.paintTexSetupBaseLabel) {
      dom.paintTexSetupBaseLabel.textContent = `Color base: ${hex}`;
    }
  });
  dom.paintTexSetupPreset?.addEventListener('change', () => {
    const val = dom.paintTexSetupPreset.value;
    if (val === 'custom') {
      dom.paintTexSetupWidth?.focus();
      return;
    }
    const [pw, ph] = val.split('x').map(Number);
    if (pw > 0 && ph > 0) {
      if (dom.paintTexSetupWidth) dom.paintTexSetupWidth.value = String(pw);
      if (dom.paintTexSetupHeight) dom.paintTexSetupHeight.value = String(ph);
    }
  });
  const onTexSetupDimInput = () => {
    if (dom.paintTexSetupPreset) dom.paintTexSetupPreset.value = 'custom';
  };
  dom.paintTexSetupWidth?.addEventListener('input', onTexSetupDimInput);
  dom.paintTexSetupHeight?.addEventListener('input', onTexSetupDimInput);
  dom.btnPaintTexSetupX?.addEventListener('click', () => closePaintTextureSetupModal({ markDeclined: true }));
  dom.btnPaintTexSetupCancel?.addEventListener('click', () => closePaintTextureSetupModal({ markDeclined: true }));
  dom.paintTexSetupModal?.addEventListener('click', (e) => {
    if (e.target === dom.paintTexSetupModal) closePaintTextureSetupModal({ markDeclined: true });
  });
  dom.btnPaintTexSetupConfirm?.addEventListener('click', confirmPaintTextureSetup);

  bindPaintUvControls(getPaintPrimaryMesh);
}

configureTextureManager({
  getPaintPrimaryMesh,
  syncPaintUI,
});

export function bindPaintControls() {
  if (_bound) return;
  _bound = true;

  registerLazyPanelBinder('paint', bindPaintModeDom);
  bindPaintModeDom();

  paint.painter.attach({
    domElement: dom.viewportWrap,
    pointerDownTarget: () => dom.canvas,
    overlay: dom.paintOverlay,
    getCamera: () => viewport.camera,
    getControls: () => viewport.controls,
    getScene: () => viewport.scene,
    getTargets: getPaintTargets,
    getControlsEnabled: () => !(cameraView.activeSceneCam && cameraView.camViewLocked),
    onSelect: (mesh) => {
      if (mesh !== sceneStore.selected) {
        sceneStore.selected = mesh;
        sceneStore.selectedList = mesh ? [mesh] : [];
        if (viewport.gizmo) viewport.gizmo.attach(mesh);
        syncSelectedUI();
        renderObjectList();
        syncPaintUI();
      }
    },
    beforeBeginStroke: (mesh) => {
      if (paint.painter.paintMode === 'texture' && paint.painter.tool !== 'picker' && !hasMeshTexture(mesh)) {
        clearDeclinedSetupMesh(mesh);
        openPaintTextureSetupModal(mesh);
        return false;
      }
      return true;
    },
    onColorPick: (pickedHex) => {
      updateColorControls(pickedHex);
      recordColorHistory(pickedHex);
      paint.painter.tool = 'brush';
      syncPaintUI();
      setStatus(`Color capturado: ${pickedHex.toUpperCase()}`);
    },
    onStrokeStep: () => {
      scheduleUvPreviewUpdate(getPaintPrimaryMesh);
    },
    onStrokeEnd: (res) => {
      clearPendingUvTimerOnly();
      if (res && res.diff) {
        if (paint.painter.tool !== 'eraser' && paint.painter.tool !== 'picker') {
          recordColorHistory(paint.painter.color);
        }
        if (res.texture) registerPaintTexture(res.texture, getPaintSpaceOwnerForMesh(res.mesh));
        history.push({
          type: 'paint',
          label: 'Trazo de pintura',
          mesh: res.mesh,
          geometry: res.geometry,
          texture: res.texture,
          diff: res.diff,
        });
        syncSelectedUI();
        syncPaintUI();
      } else if (paint.active) {
        updatePaintUvPreview(getPaintPrimaryMesh());
      }
    },
    onStrokeCancel: () => {
      clearPendingUvTimerOnly();
      if (paint.active) updatePaintUvPreview(getPaintPrimaryMesh());
      setStatus('Trazo cancelado.');
    },
    onRadiusChange: () => syncPaintUI(),
    onExit: () => {
      if (dom.paintTexSetupModal && !dom.paintTexSetupModal.hidden) {
        closePaintTextureSetupModal({ markDeclined: true });
        return;
      }
      if (dom.paintManagerPopover && !dom.paintManagerPopover.hidden) {
        closePaintFlyouts();
        closeInlineForm();
        return;
      }
      if (dom.paintUvModal && !dom.paintUvModal.hidden) {
        closePaintUvModal();
        return;
      }
      setPaintMode(false);
    },
  });
}
