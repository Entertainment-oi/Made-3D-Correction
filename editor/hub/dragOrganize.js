import {
  assignProjectToFolder,
  setScopeItemOrder,
  getFolderById,
  canMoveFolderToParent,
  moveFolderToParent,
  getFolderRelativeDevicePath,
  reorderKeys,
} from './folders.js';
import {
  moveProjectFileBetweenSubfolders,
  renameProjectSubfolder,
} from '../deviceStorage.js';
import { ui, state, reloadHubStore, showToast } from './state.js';

const AUTO_SCROLL_EDGE_PX = 76;
const AUTO_SCROLL_MAX_PX_PER_FRAME = 15;

let _drag = null;
let _onRefreshUI = null;

export function setDragRefreshHandler(fn) {
  _onRefreshUI = typeof fn === 'function' ? fn : null;
}

function getCardKey(el) {
  if (!el) return '';
  if (el.dataset.folderId) return `fld:${el.dataset.folderId}`;
  if (el.dataset.projectId) return `proj:${el.dataset.projectId}`;
  return '';
}

function clearDropHighlights() {
  if (!ui.grid) return;
  for (const el of ui.grid.querySelectorAll('.is-drop-into, .is-drop-before, .is-drop-after, .is-dragging-source')) {
    el.classList.remove('is-drop-into', 'is-drop-before', 'is-drop-after', 'is-dragging-source');
  }
  ui.btnFolderBack?.classList.remove('is-drop-into-out');
}

function stopAutoScroll() {
  if (_drag?.scrollRaf) {
    cancelAnimationFrame(_drag.scrollRaf);
    _drag.scrollRaf = 0;
  }
}

function updateAutoScroll() {
  if (!_drag || !ui.scroll) return;
  const rect = ui.scroll.getBoundingClientRect();
  const y = _drag.lastY;
  let velocity = 0;
  if (y < rect.top + AUTO_SCROLL_EDGE_PX) {
    const ratio = Math.min(1, Math.max(0, (rect.top + AUTO_SCROLL_EDGE_PX - y) / AUTO_SCROLL_EDGE_PX));
    velocity = -Math.round(ratio * ratio * AUTO_SCROLL_MAX_PX_PER_FRAME);
  } else if (y > rect.bottom - AUTO_SCROLL_EDGE_PX) {
    const ratio = Math.min(1, Math.max(0, (y - (rect.bottom - AUTO_SCROLL_EDGE_PX)) / AUTO_SCROLL_EDGE_PX));
    velocity = Math.round(ratio * ratio * AUTO_SCROLL_MAX_PX_PER_FRAME);
  }
  if (velocity !== 0) {
    ui.scroll.scrollTop += velocity;
    evaluateDropTarget(_drag.lastX, _drag.lastY);
  }
  _drag.scrollRaf = requestAnimationFrame(updateAutoScroll);
}

function positionGhost(x, y) {
  if (!_drag?.ghost) return;
  _drag.ghost.style.transform = `translate3d(${Math.round(x - _drag.ghostOffsetX)}px, ${Math.round(y - _drag.ghostOffsetY)}px, 0) scale(0.96)`;
}

function evaluateDropTarget(x, y) {
  if (!_drag) return;
  clearDropHighlights();
  _drag.sourceCard?.classList.add('is-dragging-source');
  _drag.dropTarget = null;

  // Check breadcrumb "Volver / Sacar de la carpeta" drop zone when dragging inside a folder
  if (state.currentFolderId && ui.btnFolderBack && !ui.folderBar?.hidden) {
    const backRect = ui.btnFolderBack.getBoundingClientRect();
    if (
      x >= backRect.left - 8 &&
      x <= backRect.right + 16 &&
      y >= backRect.top - 8 &&
      y <= backRect.bottom + 8
    ) {
      ui.btnFolderBack.classList.add('is-drop-into-out');
      _drag.dropTarget = { type: 'out-of-folder' };
      return;
    }
  }

  // Hit-test cards underneath the pointer (ghost has pointer-events: none)
  const hit = typeof document.elementFromPoint === 'function' ? document.elementFromPoint(x, y) : null;
  const card = hit?.closest?.('.project-card[data-project-id], .project-card[data-folder-id]');
  if (!card || card === _drag.sourceCard) return;

  const targetKey = getCardKey(card);
  if (!targetKey) return;

  const rect = card.getBoundingClientRect();
  const relX = (x - rect.left) / Math.max(1, rect.width);

  // If dragging a project or valid folder onto the middle zone of a folder card -> nest inside folder
  if (card.dataset.folderId && relX >= 0.16 && relX <= 0.84) {
    const canNest =
      _drag.kind === 'project' ||
      (_drag.kind === 'folder' && canMoveFolderToParent(_drag.id, card.dataset.folderId, state.hubStore));
    if (canNest) {
      card.classList.add('is-drop-into');
      _drag.dropTarget = { type: 'into-folder', folderId: card.dataset.folderId, card };
      return;
    }
  }

  // Otherwise reorder before or after the hovered card
  const placeAfter = relX >= 0.5;
  card.classList.add(placeAfter ? 'is-drop-after' : 'is-drop-before');
  _drag.dropTarget = { type: 'reorder', targetKey, placeAfter, card };
}

async function commitDrop(drag) {
  const target = drag.dropTarget;
  if (!target) return;

  if (target.type === 'into-folder' && target.folderId) {
    const nextFolder = getFolderById(target.folderId, state.hubStore);
    if (!nextFolder) return;

    if (drag.kind === 'project') {
      const prevFolderId = state.hubStore.projectFolderMap?.[drag.id] || null;
      const prevRelPath = prevFolderId ? getFolderRelativeDevicePath(prevFolderId, state.hubStore) : '';
      const nextRelPath = getFolderRelativeDevicePath(nextFolder.id, state.hubStore);

      assignProjectToFolder(drag.id, nextFolder.id);
      reloadHubStore();
      _onRefreshUI?.();

      const proj = state.projects.find((p) => p.id === drag.id);
      showToast(`"${proj?.name || 'Proyecto'}" movido a "${nextFolder.name}"`);

      void moveProjectFileBetweenSubfolders(drag.id, prevRelPath, nextRelPath).catch(() => null);
      return;
    }

    if (drag.kind === 'folder' && canMoveFolderToParent(drag.id, nextFolder.id, state.hubStore)) {
      const srcFolder = getFolderById(drag.id, state.hubStore);
      const prevRelPath = getFolderRelativeDevicePath(drag.id, state.hubStore);
      moveFolderToParent(drag.id, nextFolder.id);
      reloadHubStore();
      const nextRelPath = getFolderRelativeDevicePath(drag.id, state.hubStore);
      _onRefreshUI?.();

      showToast(`Carpeta "${srcFolder?.name || 'Carpeta'}" movida a "${nextFolder.name}"`);
      if (prevRelPath && nextRelPath && prevRelPath !== nextRelPath) {
        void renameProjectSubfolder(prevRelPath, nextRelPath).catch(() => null);
      }
      return;
    }
  }

  if (target.type === 'out-of-folder' && state.currentFolderId) {
    const currentFolder = getFolderById(state.currentFolderId, state.hubStore);
    const parentId = currentFolder?.parentId || null;
    const parentFolder = parentId ? getFolderById(parentId, state.hubStore) : null;
    const destLabel = parentFolder ? `"${parentFolder.name}"` : 'Proyectos';

    if (drag.kind === 'project') {
      const prevRelPath = getFolderRelativeDevicePath(state.currentFolderId, state.hubStore);
      const nextRelPath = parentId ? getFolderRelativeDevicePath(parentId, state.hubStore) : '';
      assignProjectToFolder(drag.id, parentId);
      reloadHubStore();
      _onRefreshUI?.();

      const proj = state.projects.find((p) => p.id === drag.id);
      showToast(`"${proj?.name || 'Proyecto'}" movido a ${destLabel}`);

      void moveProjectFileBetweenSubfolders(drag.id, prevRelPath, nextRelPath).catch(() => null);
      return;
    }

    if (drag.kind === 'folder' && canMoveFolderToParent(drag.id, parentId, state.hubStore)) {
      const srcFolder = getFolderById(drag.id, state.hubStore);
      const prevRelPath = getFolderRelativeDevicePath(drag.id, state.hubStore);
      moveFolderToParent(drag.id, parentId);
      reloadHubStore();
      const nextRelPath = getFolderRelativeDevicePath(drag.id, state.hubStore);
      _onRefreshUI?.();

      showToast(`Carpeta "${srcFolder?.name || 'Carpeta'}" movida a ${destLabel}`);
      if (prevRelPath && nextRelPath && prevRelPath !== nextRelPath) {
        void renameProjectSubfolder(prevRelPath, nextRelPath).catch(() => null);
      }
      return;
    }
  }

  if (target.type === 'reorder' && target.targetKey && ui.grid) {
    const currentKeys = [];
    for (const el of ui.grid.querySelectorAll('.project-card[data-folder-id], .project-card[data-project-id]')) {
      const k = getCardKey(el);
      if (k) currentKeys.push(k);
    }
    const nextKeys = reorderKeys(currentKeys, drag.key, target.targetKey, target.placeAfter);
    setScopeItemOrder(state.currentFolderId || null, nextKeys);
    reloadHubStore();
    _onRefreshUI?.();
  }
}

function cleanupDrag() {
  if (!_drag) return;
  stopAutoScroll();
  document.documentElement?.classList?.remove('is-hub-dragging');
  if (_drag.ghost?.parentNode) _drag.ghost.parentNode.removeChild(_drag.ghost);
  clearDropHighlights();
  window.removeEventListener('pointermove', onPointerMove, true);
  window.removeEventListener('pointerup', onPointerUp, true);
  window.removeEventListener('pointercancel', onPointerCancel, true);
  _drag = null;
}

function onPointerMove(e) {
  if (!_drag || e.pointerId !== _drag.pointerId) return;
  e.preventDefault();
  _drag.lastX = e.clientX;
  _drag.lastY = e.clientY;
  positionGhost(e.clientX, e.clientY);
  evaluateDropTarget(e.clientX, e.clientY);
}

function onPointerUp(e) {
  if (!_drag || e.pointerId !== _drag.pointerId) return;
  const finished = _drag;
  cleanupDrag();
  void commitDrop(finished);
}

function onPointerCancel(e) {
  if (!_drag || e.pointerId !== _drag.pointerId) return;
  cleanupDrag();
}

export function bindCardDragHandle(handleBtn, cardEl, { kind, id, label }) {
  if (!handleBtn || !cardEl) return;
  handleBtn.addEventListener('pointerdown', (e) => {
    if (!state.organizeMode) return;
    if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    e.stopPropagation();

    if (_drag) cleanupDrag();

    const rect = cardEl.getBoundingClientRect();
    const ghost = cardEl.cloneNode(true);
    ghost.classList.add('hub-drag-ghost');
    ghost.classList.remove('is-dragging-source', 'is-drop-into', 'is-drop-before', 'is-drop-after');
    ghost.style.width = `${Math.round(rect.width)}px`;
    ghost.style.left = '0px';
    ghost.style.top = '0px';
    ghost.style.transform = `translate3d(${Math.round(rect.left)}px, ${Math.round(rect.top)}px, 0) scale(0.96)`;
    ghost.setAttribute('aria-label', label || 'Moviendo elemento');
    document.body.appendChild(ghost);

    document.documentElement?.classList?.add('is-hub-dragging');
    cardEl.classList.add('is-dragging-source');

    _drag = {
      pointerId: e.pointerId,
      kind,
      id,
      key: kind === 'folder' ? `fld:${id}` : `proj:${id}`,
      sourceCard: cardEl,
      ghost,
      ghostOffsetX: Math.max(24, Math.min(rect.width - 24, e.clientX - rect.left)),
      ghostOffsetY: Math.max(24, Math.min(rect.height - 24, e.clientY - rect.top)),
      lastX: e.clientX,
      lastY: e.clientY,
      dropTarget: null,
      scrollRaf: 0,
    };

    try {
      handleBtn.setPointerCapture?.(e.pointerId);
    } catch (_) {}

    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try { navigator.vibrate(8); } catch (_) {}
    }

    window.addEventListener('pointermove', onPointerMove, true);
    window.addEventListener('pointerup', onPointerUp, true);
    window.addEventListener('pointercancel', onPointerCancel, true);
    _drag.scrollRaf = requestAnimationFrame(updateAutoScroll);
  });
}

export function cancelActiveHubDrag() {
  cleanupDrag();
}
