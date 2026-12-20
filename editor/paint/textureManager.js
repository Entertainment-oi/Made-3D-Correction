import { Painter, rgbToHex } from '../../src/modules/paint.js';
import { dom, setStatus, downloadBlob } from '../dom.js';
import { viewport, sceneStore, paint, findOwningUserRoot } from '../store.js';
import { syncSelectedUI } from '../inspectorUI.js';
import { bindScrollbar } from '../ui/scrollbars.js';
import {
  resolveTextureSpaceOwner,
  getOrCreatePaintSpaceId,
  createTextureFolder,
  renameTextureFolder,
  toggleTextureFolderCollapsed,
  moveTextureToFolder,
  deleteTextureFolder,
  collectSpaceTextures,
} from './textureSpaces.js';
import { updatePaintUvPreview } from './uvPreview.js';
import {
  startFloatingDragGhost,
  updateFloatingDragGhost,
  endFloatingDragGhost,
  updateSceneSaveDropHover,
  isPointOverSceneSaveDrop,
  isPointOutsideElementBounds,
  createDragEdgeAutoScroller,
} from '../ui/dragVisual.js';
import { describeTextureForMyThings } from '../scene/myThings.js';
import { saveTextureDirectlyToMyThings } from '../ui/myThingsUI.js';

let _inlineFormState = null;
let _texScrollbarCtrl = null;
let _dragTex = null;
let _dragTexCard = null;
let _dragSpaceId = null;
let _dropFolderTargetEl = null;
let _pointerTexDragging = false;
let _folderElToId = new WeakMap();
let _declinedSetupMeshes = new WeakSet();

let _hooks = {
  getPaintPrimaryMesh: () => null,
  syncPaintUI: () => {},
};

export function configureTextureManager(hooks) {
  if (hooks && typeof hooks === 'object') {
    Object.assign(_hooks, hooks);
  }
}

export function clearDeclinedSetupMesh(mesh) {
  if (mesh) _declinedSetupMeshes.delete(mesh);
}

export function markDeclinedSetupMesh(mesh) {
  if (mesh) _declinedSetupMeshes.add(mesh);
}

export function isSetupMeshDeclined(mesh) {
  return Boolean(mesh && _declinedSetupMeshes.has(mesh));
}

export function resetDeclinedSetupMeshes() {
  _declinedSetupMeshes = new WeakSet();
}

export function syncTextureManagerScrollbar({ createIfMissing = false } = {}) {
  if (createIfMissing && !_texScrollbarCtrl && dom.paintTexList) {
    _texScrollbarCtrl = bindScrollbar(dom.paintTexList, { axis: 'y', inset: 3, edgeOffset: 2 });
  }
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => _texScrollbarCtrl?.sync?.());
  } else {
    _texScrollbarCtrl?.sync?.();
  }
}

export function bindTextureManagerDom() {
  if (dom.paintTexRootDrop) {
    dom.paintTexRootDrop.addEventListener('dragover', (e) => {
      if (!_dragTex || !_dragTex.userData?.paintFolderId) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      setTexDropTargetHighlight(dom.paintTexRootDrop);
    });
    dom.paintTexRootDrop.addEventListener('dragleave', () => {
      if (_dropFolderTargetEl === dom.paintTexRootDrop) setTexDropTargetHighlight(null);
    });
    dom.paintTexRootDrop.addEventListener('drop', (e) => {
      if (!_dragTex || !_dragSpaceId || !_dragTex.userData?.paintFolderId) return;
      e.preventDefault();
      const movingTex = _dragTex;
      const movingSpaceId = _dragSpaceId;
      clearTexDragState();
      applyTexFolderDrop(movingTex, movingSpaceId, null);
    });
  }

  dom.btnPaintMgrInlineOk?.addEventListener('click', submitInlineForm);
  dom.btnPaintMgrInlineCancel?.addEventListener('click', closeInlineForm);
  dom.paintMgrInlineInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      submitInlineForm();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      closeInlineForm();
    }
  });
}

export function getPrimaryMat(mesh) {
  return Array.isArray(mesh?.material) ? mesh.material[0] : mesh?.material;
}

export function getPrimaryTex(mesh) {
  return getPrimaryMat(mesh)?.map || null;
}

export function hasMeshTexture(mesh) {
  return Boolean(getPrimaryTex(mesh));
}

export function getMeshBaseColorHex(mesh) {
  const c = getPrimaryMat(mesh)?.color;
  if (!c) return '#ffffff';
  return rgbToHex(c.r * 255, c.g * 255, c.b * 255);
}

export function getPaintSpaceOwnerForMesh(mesh) {
  return resolveTextureSpaceOwner(mesh, {
    scene: viewport.scene,
    findOwningUserRoot,
  });
}

export function registerPaintTexture(tex, spaceOwner = null) {
  if (!tex || !tex.isTexture) return tex;
  if (!tex.userData) tex.userData = {};
  if (spaceOwner) {
    tex.userData.paintSpaceId = getOrCreatePaintSpaceId(spaceOwner);
  }
  if (!Array.isArray(sceneStore.paintTextures)) sceneStore.paintTextures = [];
  if (!sceneStore.paintTextures.includes(tex)) {
    sceneStore.paintTextures.push(tex);
  }
  return tex;
}

function getTextureDisplayName(tex, index = 0) {
  return tex?.userData?.customName || tex?.name || `Textura ${index + 1}`;
}

function countMeshesUsingTexture(tex) {
  if (!tex) return 0;
  let count = 0;
  for (const root of sceneStore.userObjects || []) {
    root?.traverse?.((node) => {
      if (!node || !node.isMesh) return;
      if (getPrimaryTex(node) === tex) count++;
    });
  }
  return count;
}

function getOwningFolderNode(mesh) {
  if (!mesh || !viewport.scene) return null;
  let cur = mesh.parent;
  let fallbackGroup = null;
  while (cur && cur !== viewport.scene) {
    const parts = Painter.collectTargets(cur);
    if (parts.length >= 2) {
      if (cur.isFolder) return cur;
      if (!fallbackGroup) fallbackGroup = cur;
    }
    cur = cur.parent;
  }
  const userRoot = findOwningUserRoot(mesh);
  if (userRoot && userRoot !== mesh && Painter.collectTargets(userRoot).length >= 2) {
    return userRoot;
  }
  return fallbackGroup;
}

export function getFolderPaintContext(mesh) {
  const folder = getOwningFolderNode(mesh);
  if (!folder) return null;
  const meshes = Painter.collectTargets(folder);
  if (meshes.length < 2) return null;

  const atlasCounts = new Map();
  let sharedAtlasTex = null;
  let bestCount = 0;

  for (const m of meshes) {
    const tex = getPrimaryTex(m);
    if (!tex) continue;
    if (tex.userData?.sharedFolderAtlas) {
      sharedAtlasTex = tex;
      break;
    }
    const nextCount = (atlasCounts.get(tex) || 0) + 1;
    atlasCounts.set(tex, nextCount);
    if (nextCount > bestCount && nextCount >= 2) {
      bestCount = nextCount;
      sharedAtlasTex = tex;
    }
  }

  const unsyncedMeshes = sharedAtlasTex
    ? meshes.filter((m) => getPrimaryTex(m) !== sharedAtlasTex)
    : [];

  return {
    folder,
    meshes,
    sharedAtlasTex,
    unsyncedMeshes,
  };
}

function setTexDropTargetHighlight(el) {
  if (_dropFolderTargetEl && _dropFolderTargetEl !== el) {
    _dropFolderTargetEl.classList.remove('is-drop-target');
  }
  _dropFolderTargetEl = el || null;
  if (_dropFolderTargetEl) {
    _dropFolderTargetEl.classList.add('is-drop-target');
  }
}

function updateTexRootDropBar(show) {
  if (!dom.paintTexRootDrop) return;
  const canDropRoot = Boolean(show && _dragTex && _dragTex.userData?.paintFolderId);
  dom.paintTexRootDrop.hidden = !canDropRoot;
  if (!canDropRoot) dom.paintTexRootDrop.classList.remove('is-drop-target');
}

function clearTexDragState() {
  if (_dragTexCard) {
    _dragTexCard.classList.remove('is-dragging', 'is-drag-primed');
    _dragTexCard = null;
  }
  setTexDropTargetHighlight(null);
  endFloatingDragGhost();
  _dragTex = null;
  _dragSpaceId = null;
  _pointerTexDragging = false;
  updateTexRootDropBar(false);
}

function applyTexFolderDrop(tex, spaceId, targetFolderId) {
  if (!tex || !spaceId) return;
  const prevFolderId = tex.userData?.paintFolderId || null;
  const nextFolderId = targetFolderId || null;
  if (prevFolderId === nextFolderId) return;
  moveTextureToFolder(tex, spaceId, nextFolderId);
  if (nextFolderId) {
    toggleTextureFolderCollapsed(sceneStore, spaceId, nextFolderId, false);
  }
  renderPaintManagerList();
  setStatus(
    nextFolderId
      ? `Textura "${getTextureDisplayName(tex)}" movida a la carpeta.`
      : `Textura "${getTextureDisplayName(tex)}" sacada a la raíz.`
  );
}

function beginPointerTexDrag(tex, spaceId, cardEl, pointerId, startClientX = 0, startClientY = 0) {
  if (!tex || _pointerTexDragging) return;
  _pointerTexDragging = true;
  _dragTex = tex;
  _dragSpaceId = spaceId;
  _dragTexCard = cardEl;
  cardEl.draggable = false;
  cardEl.classList.remove('is-drag-primed');
  cardEl.classList.add('is-dragging');
  updateTexRootDropBar(true);

  const sourceFolderId = tex.userData?.paintFolderId || null;
  const sourceFolderEl = sourceFolderId ? (cardEl.closest?.('.paint-tex-folder') || null) : null;
  sourceFolderEl?.classList.add('is-drag-source-folder');

  const texInfo = describeTextureForMyThings(tex);
  const thumbEl = cardEl.querySelector('.paint-tex-thumb');
  const fallbackRect = (!startClientX && !startClientY && typeof cardEl.getBoundingClientRect === 'function')
    ? cardEl.getBoundingClientRect()
    : null;
  const cx = startClientX || (fallbackRect ? fallbackRect.left + fallbackRect.width * 0.35 : 0);
  const cy = startClientY || (fallbackRect ? fallbackRect.top + fallbackRect.height * 0.5 : 0);

  startFloatingDragGhost({
    sourceEl: cardEl,
    clientX: cx,
    clientY: cy,
    label: texInfo.defaultName,
    subtitle: texInfo.summary,
    kind: 'texture',
    previewCanvas: thumbEl,
    allowSceneDrop: true,
    initialHint: 'Arrastra a carpeta o Escena',
  });

  const evaluateTarget = (clientX, clientY) => {
    const overScene = updateSceneSaveDropHover(clientX, clientY);
    if (overScene) {
      sourceFolderEl?.classList.remove('is-exit-warning');
      setTexDropTargetHighlight(null);
      updateFloatingDragGhost(clientX, clientY, {
        hintText: 'Guardar en Agregar › Mis cosas',
        hintTone: 'scene',
      });
      return;
    }

    const hitEl = document.elementFromPoint(clientX, clientY);
    const rootHit = dom.paintTexRootDrop && !dom.paintTexRootDrop.hidden && hitEl?.closest?.('#paint-tex-root-drop');
    if (rootHit) {
      sourceFolderEl?.classList.remove('is-exit-warning');
      setTexDropTargetHighlight(dom.paintTexRootDrop);
      updateFloatingDragGhost(clientX, clientY, {
        hintText: 'Sacar de carpeta',
        hintTone: 'reparent',
      });
      return;
    }
    const folderHit = hitEl?.closest?.('.paint-tex-folder');
    const folderId = folderHit ? _folderElToId.get(folderHit) : null;
    if (folderHit && folderId && _dragTex?.userData?.paintFolderId !== folderId) {
      sourceFolderEl?.classList.remove('is-exit-warning');
      setTexDropTargetHighlight(folderHit);
      updateFloatingDragGhost(clientX, clientY, {
        hintText: 'Mover a carpeta',
        hintTone: 'reparent',
      });
      return;
    }

    if (
      sourceFolderEl &&
      _dragTex?.userData?.paintFolderId &&
      isPointOutsideElementBounds(sourceFolderEl, { clientX, clientY }, 2)
    ) {
      setTexDropTargetHighlight(null);
      sourceFolderEl.classList.add('is-exit-warning');
      updateFloatingDragGhost(clientX, clientY, {
        hintText: 'Soltar para sacar de carpeta',
        hintTone: 'reparent',
      });
      return;
    }

    sourceFolderEl?.classList.remove('is-exit-warning');
    setTexDropTargetHighlight(null);
    updateFloatingDragGhost(clientX, clientY, {
      hintText: 'Arrastra a carpeta o Escena',
      hintTone: '',
    });
  };

  const autoScroller = createDragEdgeAutoScroller(dom.paintTexList, {
    edgePx: 42,
    maxSpeedPx: 12,
    horizontalSlopPx: 44,
    onScroll: (scrollEv) => {
      _texScrollbarCtrl?.sync?.();
      evaluateTarget(scrollEv.clientX, scrollEv.clientY);
    },
  });

  const onMove = (ev) => {
    if (pointerId != null && ev.pointerId !== pointerId) return;
    if (ev.cancelable) ev.preventDefault();
    evaluateTarget(ev.clientX, ev.clientY);
    autoScroller.update(ev);
  };

  const cleanup = () => {
    autoScroller.stop();
    sourceFolderEl?.classList.remove('is-drag-source-folder', 'is-exit-warning');
    window.removeEventListener('pointermove', onMove, true);
    window.removeEventListener('pointerup', onUp, true);
    window.removeEventListener('pointercancel', onCancel, true);
  };

  const onUp = (ev) => {
    if (pointerId != null && ev.pointerId !== pointerId) return;
    const exitedSourceFolder = Boolean(
      sourceFolderEl &&
      _dragTex?.userData?.paintFolderId &&
      isPointOutsideElementBounds(sourceFolderEl, ev, 2)
    );
    cleanup();
    const sceneDropHit = isPointOverSceneSaveDrop(ev.clientX, ev.clientY);
    const hitEl = document.elementFromPoint(ev.clientX, ev.clientY);
    const rootHit = dom.paintTexRootDrop && !dom.paintTexRootDrop.hidden && hitEl?.closest?.('#paint-tex-root-drop');
    const folderHit = hitEl?.closest?.('.paint-tex-folder');
    const folderId = folderHit ? _folderElToId.get(folderHit) : null;
    const movingTex = _dragTex;
    const movingSpaceId = _dragSpaceId;
    clearTexDragState();

    if (!movingTex) return;
    if (sceneDropHit) {
      void saveTextureDirectlyToMyThings(movingTex);
      return;
    }
    if (!movingSpaceId) return;
    if (rootHit && movingTex.userData?.paintFolderId) {
      applyTexFolderDrop(movingTex, movingSpaceId, null);
    } else if (folderId && movingTex.userData?.paintFolderId !== folderId) {
      applyTexFolderDrop(movingTex, movingSpaceId, folderId);
    } else if (exitedSourceFolder && movingTex.userData?.paintFolderId) {
      applyTexFolderDrop(movingTex, movingSpaceId, null);
    }
  };

  const onCancel = (ev) => {
    if (pointerId != null && ev.pointerId !== pointerId) return;
    cleanup();
    clearTexDragState();
  };

  window.addEventListener('pointermove', onMove, { passive: false, capture: true });
  window.addEventListener('pointerup', onUp, true);
  window.addEventListener('pointercancel', onCancel, true);
}

export function openInlineForm(mode, initialValue, targetId = null, spaceId = null) {
  if (!dom.paintMgrInlineForm || !dom.paintMgrInlineInput) return;
  _inlineFormState = { mode, targetId, spaceId };
  dom.paintMgrInlineForm.hidden = false;
  dom.paintMgrInlineInput.value = initialValue || '';
  dom.paintMgrInlineInput.placeholder =
    mode === 'new-folder'
      ? 'Nombre de la carpeta...'
      : mode === 'rename-folder'
      ? 'Nuevo nombre de la carpeta...'
      : 'Nuevo nombre de la textura...';
  requestAnimationFrame(() => {
    dom.paintMgrInlineInput?.focus();
    dom.paintMgrInlineInput?.select();
  });
}

export function closeInlineForm() {
  _inlineFormState = null;
  if (dom.paintMgrInlineForm) dom.paintMgrInlineForm.hidden = true;
}

function submitInlineForm() {
  const st = _inlineFormState;
  if (!st || !dom.paintMgrInlineInput) {
    closeInlineForm();
    return;
  }
  const value = dom.paintMgrInlineInput.value.trim();
  if (!value) {
    closeInlineForm();
    return;
  }
  if (st.mode === 'new-folder' && st.spaceId) {
    const created = createTextureFolder(sceneStore, st.spaceId, value);
    setStatus(`Carpeta "${created.name}" creada.`);
  } else if (st.mode === 'rename-folder' && st.spaceId && st.targetId) {
    const updated = renameTextureFolder(sceneStore, st.spaceId, st.targetId, value);
    if (updated) setStatus(`Carpeta renombrada a "${updated.name}".`);
  } else if (st.mode === 'rename-tex' && st.targetId) {
    const tex = st.targetId;
    tex.name = value;
    if (!tex.userData) tex.userData = {};
    tex.userData.customName = value;
    setStatus(`Textura renombrada a "${value}".`);
  }
  closeInlineForm();
  renderPaintManagerList();
  _hooks.syncPaintUI();
}

function applyTextureToMesh(mesh, tex) {
  if (!mesh || !tex || !Painter.isPaintable(mesh)) return;
  Painter.ensureUniqueResources(mesh, viewport.scene);
  const mat = getPrimaryMat(mesh);
  if (!mat) return;
  mat.map = tex;
  if (tex.userData?.isPaintTexture && mat.color && typeof mat.color.setHex === 'function') {
    mat.color.setHex(0xffffff);
  }
  if (tex.userData?.backgroundMode) {
    if (tex.userData.backgroundMode !== 'solid') {
      mat.transparent = true;
    } else if (tex.userData?.isPaintTexture && !(typeof mat.opacity === 'number' && mat.opacity < 1)) {
      mat.transparent = false;
    }
  }
  if (typeof mat.invalidate === 'function') mat.invalidate();
  mat.needsUpdate = true;
  _declinedSetupMeshes.delete(mesh);
  syncSelectedUI();
  _hooks.syncPaintUI();
  updatePaintUvPreview(mesh);
}

async function exportIndividualTexture(tex, idx = 0) {
  if (!tex) return;
  const blob = await Painter.exportTextureBlob(tex);
  if (!blob) {
    setStatus('No se pudo exportar esta textura.', true);
    return;
  }
  const name = getTextureDisplayName(tex, idx).replace(/[^\w\-áéíóúÁÉÍÓÚñÑ]+/g, '_');
  const w = tex.mipmaps?.[0]?.width || tex.image?.width || tex.width || 1024;
  const h = tex.mipmaps?.[0]?.height || tex.image?.height || tex.height || 1024;
  const filename = `${name}_${w}x${h}.png`;
  downloadBlob(blob, filename);
  setStatus(`Textura exportada: ${filename}`);
}

function deleteManagedTexture(tex) {
  if (!tex) return;
  if (Array.isArray(sceneStore.paintTextures)) {
    sceneStore.paintTextures = sceneStore.paintTextures.filter((t) => t !== tex);
  }
  let clearedCount = 0;
  for (const root of sceneStore.userObjects || []) {
    root?.traverse?.((node) => {
      if (!node || !node.isMesh) return;
      const mats = Array.isArray(node.material) ? node.material : node.material ? [node.material] : [];
      for (const m of mats) {
        if (m && m.map === tex) {
          m.map = null;
          m.invalidate?.();
          m.needsUpdate = true;
          clearedCount++;
        }
      }
    });
  }
  if (typeof tex.dispose === 'function') {
    try { tex.dispose(); } catch (_) {}
  }
  renderPaintManagerList();
  syncSelectedUI();
  _hooks.syncPaintUI();
  setStatus(
    clearedCount
      ? `Textura eliminada y desvinculada de ${clearedCount} malla${clearedCount === 1 ? '' : 's'}.`
      : 'Textura eliminada.'
  );
}

function createTextureCardElement(tex, idx, { primary, activeTex, spaceId, isChild = false }) {
  const item = document.createElement('div');
  item.className = 'paint-tex-item' + (isChild ? ' is-child' : '');
  if (tex === activeTex) item.classList.add('is-active');
  item.draggable = false;

  const top = document.createElement('div');
  top.className = 'paint-tex-item-top';

  const handle = document.createElement('span');
  handle.className = 'paint-tex-drag-handle';
  handle.title = 'Arrastra para agrupar o guardar en Escena';
  handle.textContent = '⋮⋮';
  handle.addEventListener('pointerdown', (e) => {
    if (e.button && e.button !== 0) return;
    e.stopPropagation();
    if (e.cancelable) e.preventDefault();
    beginPointerTexDrag(tex, spaceId, item, e.pointerId, e.clientX, e.clientY);
  });

  // Arrastrar desde la tarjeta: umbral inmediato en ratón o pulsación corta en táctil
  item.addEventListener('pointerdown', (e) => {
    if (e.button && e.button !== 0) return;
    if (e.target?.closest?.('button,input,select,.paint-tex-drag-handle')) return;
    const startX = e.clientX;
    const startY = e.clientY;
    const pid = e.pointerId;
    const isMouse = e.pointerType === 'mouse';
    let holdTimer = 0;
    let primeTimer = 0;

    const cleanupWatch = () => {
      clearTimeout(holdTimer);
      clearTimeout(primeTimer);
      item.classList.remove('is-drag-primed');
      window.removeEventListener('pointermove', onWatchMove, true);
      window.removeEventListener('pointerup', cleanupWatch, true);
      window.removeEventListener('pointercancel', cleanupWatch, true);
    };

    const onWatchMove = (mv) => {
      if (mv.pointerId !== pid) return;
      const dist = Math.hypot(mv.clientX - startX, mv.clientY - startY);
      if (isMouse) {
        if (dist >= 5) {
          cleanupWatch();
          beginPointerTexDrag(tex, spaceId, item, pid, mv.clientX, mv.clientY);
        }
        return;
      }
      if (dist > 8) cleanupWatch();
    };

    if (!isMouse) {
      primeTimer = setTimeout(() => {
        item.classList.add('is-drag-primed');
      }, 90);
      holdTimer = setTimeout(() => {
        cleanupWatch();
        try { navigator.vibrate?.(15); } catch {}
        beginPointerTexDrag(tex, spaceId, item, pid, startX, startY);
      }, 210);
    }

    window.addEventListener('pointermove', onWatchMove, true);
    window.addEventListener('pointerup', cleanupWatch, true);
    window.addEventListener('pointercancel', cleanupWatch, true);
  });

  item.addEventListener('dragstart', (e) => {
    if (_pointerTexDragging) {
      e.preventDefault();
      return;
    }
    _dragTex = tex;
    _dragSpaceId = spaceId;
    _dragTexCard = item;
    item.classList.add('is-dragging');
    updateTexRootDropBar(true);
    try {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', getTextureDisplayName(tex, idx));
    } catch (_) {}
  });
  item.addEventListener('dragend', () => clearTexDragState());

  const thumb = document.createElement('canvas');
  thumb.className = 'paint-tex-thumb';
  thumb.width = 40;
  thumb.height = 40;
  Painter.renderUvPreview(thumb, { material: { map: tex }, geometry: null }, {
    width: 40,
    height: 40,
    showWireframe: false,
  });

  const info = document.createElement('div');
  info.className = 'paint-tex-item-info';

  const nameEl = document.createElement('div');
  nameEl.className = 'paint-tex-item-name';
  nameEl.textContent = getTextureDisplayName(tex, idx);

  const w = tex.mipmaps?.[0]?.width || tex.image?.naturalWidth || tex.image?.width || tex.width || 0;
  const h = tex.mipmaps?.[0]?.height || tex.image?.naturalHeight || tex.image?.height || tex.height || 0;
  const useCount = countMeshesUsingTexture(tex);
  const tags = [w && h ? `${w}×${h}` : 'Imagen'];
  if (tex.userData?.sharedFolderAtlas) tags.push('Atlas');
  if (useCount > 0) tags.push(`${useCount} pieza${useCount === 1 ? '' : 's'}`);

  const metaEl = document.createElement('div');
  metaEl.className = 'paint-tex-item-meta';
  metaEl.textContent = tags.join(' · ');

  info.appendChild(nameEl);
  info.appendChild(metaEl);
  top.appendChild(handle);
  top.appendChild(thumb);
  top.appendChild(info);

  const actions = document.createElement('div');
  actions.className = 'paint-tex-item-actions';

  const btnUse = document.createElement('button');
  btnUse.type = 'button';
  btnUse.className = 'paint-mgr-icon-btn';
  btnUse.textContent = tex === activeTex ? 'Activa' : 'Usar';
  btnUse.disabled = !primary || tex === activeTex;
  btnUse.addEventListener('click', () => {
    if (!primary) return;
    applyTextureToMesh(primary, tex);
    renderPaintManagerList();
    setStatus(`Textura "${getTextureDisplayName(tex, idx)}" aplicada a "${primary.name || 'malla'}".`);
  });

  const btnRen = document.createElement('button');
  btnRen.type = 'button';
  btnRen.className = 'paint-mgr-icon-btn';
  btnRen.textContent = 'Renombrar';
  btnRen.addEventListener('click', () => {
    openInlineForm('rename-tex', getTextureDisplayName(tex, idx), tex, spaceId);
  });

  const btnExp = document.createElement('button');
  btnExp.type = 'button';
  btnExp.className = 'paint-mgr-icon-btn';
  btnExp.textContent = 'PNG';
  btnExp.title = 'Exportar esta textura individual en PNG';
  btnExp.addEventListener('click', () => {
    void exportIndividualTexture(tex, idx);
  });

  const btnDel = document.createElement('button');
  btnDel.type = 'button';
  btnDel.className = 'paint-mgr-icon-btn is-danger';
  btnDel.textContent = '×';
  btnDel.title = 'Eliminar textura';
  btnDel.addEventListener('click', () => {
    deleteManagedTexture(tex);
  });

  actions.appendChild(btnUse);
  actions.appendChild(btnRen);
  actions.appendChild(btnExp);
  actions.appendChild(btnDel);

  item.appendChild(top);
  item.appendChild(actions);
  return item;
}

export function renderPaintManagerList() {
  const primary = _hooks.getPaintPrimaryMesh();
  const spaceOwner = getPaintSpaceOwnerForMesh(primary);
  const activeTex = getPrimaryTex(primary);
  const folderCtx = getFolderPaintContext(primary);

  if (dom.paintMgrOwner) {
    dom.paintMgrOwner.textContent = folderCtx
      ? `${folderCtx.folder.name || 'Carpeta'} (${folderCtx.meshes.length} piezas)`
      : spaceOwner
      ? (spaceOwner.name || `Malla #${spaceOwner.id}`)
      : 'Sin selección';
  }
  if (dom.btnPaintFolderAdd) {
    dom.btnPaintFolderAdd.disabled = !spaceOwner;
  }

  if (dom.paintAtlasSyncRow) {
    const unsynced = folderCtx?.unsyncedMeshes || [];
    dom.paintAtlasSyncRow.hidden = !folderCtx?.sharedAtlasTex || unsynced.length === 0;
    if (!dom.paintAtlasSyncRow.hidden && dom.paintAtlasSyncText) {
      dom.paintAtlasSyncText.textContent =
        unsynced.length === 1
          ? `1 pieza nueva ("${unsynced[0].name || 'Malla'}") sin integrar al atlas.`
          : `${unsynced.length} piezas nuevas en esta carpeta sin integrar al atlas.`;
    }
  }

  if (!dom.paintTexList) return;
  dom.paintTexList.innerHTML = '';
  _folderElToId = new WeakMap();

  if (!spaceOwner) {
    const empty = document.createElement('div');
    empty.className = 'paint-tex-empty';
    empty.textContent = 'Selecciona un objeto para ver sus texturas y carpetas.';
    dom.paintTexList.appendChild(empty);
    _texScrollbarCtrl?.sync?.();
    return;
  }

  const { spaceId, space, textures } = collectSpaceTextures(spaceOwner, { sceneStore });
  const folders = space?.folders || [];

  if (!textures.length && !folders.length) {
    const empty = document.createElement('div');
    empty.className = 'paint-tex-empty';
    empty.textContent = 'Este objeto aún no tiene texturas. Usa "+ Nueva" o "+ Carpeta".';
    dom.paintTexList.appendChild(empty);
    _texScrollbarCtrl?.sync?.();
    return;
  }

  // 1. Carpetas de este espacio de texturas
  folders.forEach((folder) => {
    const folderTextures = textures.filter((t) => t.userData?.paintFolderId === folder.id);
    const box = document.createElement('div');
    box.className = 'paint-tex-folder';
    _folderElToId.set(box, folder.id);

    box.addEventListener('dragover', (e) => {
      if (!_dragTex || _dragSpaceId !== spaceId || _dragTex.userData?.paintFolderId === folder.id) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      setTexDropTargetHighlight(box);
    });
    box.addEventListener('dragleave', (e) => {
      if (_dropFolderTargetEl === box && !box.contains(e.relatedTarget)) {
        setTexDropTargetHighlight(null);
      }
    });
    box.addEventListener('drop', (e) => {
      if (!_dragTex || _dragSpaceId !== spaceId || _dragTex.userData?.paintFolderId === folder.id) return;
      e.preventDefault();
      const movingTex = _dragTex;
      clearTexDragState();
      applyTexFolderDrop(movingTex, spaceId, folder.id);
    });

    const head = document.createElement('div');
    head.className = 'paint-tex-folder-head';

    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = 'paint-tex-folder-toggle';
    toggleBtn.textContent = folder.collapsed ? '▸' : '▾';
    toggleBtn.title = folder.collapsed ? 'Expandir carpeta' : 'Contraer carpeta';
    toggleBtn.addEventListener('click', () => {
      toggleTextureFolderCollapsed(sceneStore, spaceId, folder.id);
      renderPaintManagerList();
    });

    const nameEl = document.createElement('span');
    nameEl.className = 'paint-tex-folder-name';
    nameEl.textContent = folder.name;

    const countEl = document.createElement('span');
    countEl.className = 'paint-tex-folder-count';
    countEl.textContent = String(folderTextures.length);

    const btnRen = document.createElement('button');
    btnRen.type = 'button';
    btnRen.className = 'paint-mgr-icon-btn';
    btnRen.textContent = 'Ren.';
    btnRen.title = 'Renombrar carpeta';
    btnRen.addEventListener('click', () => {
      openInlineForm('rename-folder', folder.name, folder.id, spaceId);
    });

    const btnDel = document.createElement('button');
    btnDel.type = 'button';
    btnDel.className = 'paint-mgr-icon-btn is-danger';
    btnDel.textContent = '×';
    btnDel.title = 'Eliminar carpeta (las texturas vuelven a la raíz)';
    btnDel.addEventListener('click', () => {
      const removed = deleteTextureFolder(sceneStore, spaceId, folder.id, textures);
      renderPaintManagerList();
      if (removed) setStatus(`Carpeta "${removed.name}" eliminada.`);
    });

    head.append(toggleBtn, nameEl, countEl, btnRen, btnDel);
    box.appendChild(head);

    const childrenWrap = document.createElement('div');
    childrenWrap.className = 'paint-tex-folder-children';
    childrenWrap.hidden = Boolean(folder.collapsed);
    if (!folderTextures.length) {
      const hint = document.createElement('div');
      hint.className = 'paint-tex-item-meta';
      hint.textContent = 'Arrastra aquí texturas para agruparlas.';
      childrenWrap.appendChild(hint);
    } else {
      folderTextures.forEach((tex) => {
        const idx = textures.indexOf(tex);
        childrenWrap.appendChild(
          createTextureCardElement(tex, idx, { primary, activeTex, spaceId, isChild: true })
        );
      });
    }
    box.appendChild(childrenWrap);
    dom.paintTexList.appendChild(box);
  });

  // 2. Texturas sueltas en la raíz de este objeto / modelo
  const rootTextures = textures.filter((t) => !t.userData?.paintFolderId);
  rootTextures.forEach((tex) => {
    const idx = textures.indexOf(tex);
    dom.paintTexList.appendChild(
      createTextureCardElement(tex, idx, { primary, activeTex, spaceId, isChild: false })
    );
  });

  requestAnimationFrame(() => _texScrollbarCtrl?.sync?.());
}
