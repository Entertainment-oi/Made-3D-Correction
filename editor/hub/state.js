import {
  getActiveProjectId,
  setActiveProjectId,
  formatBytes,
  formatRelativeTime,
} from '../projectStorage.js';
import { navigateWithPreload } from '../ui/pageTransition.js';
import { saveOrDownloadBlob } from '../deviceStorage.js';
import {
  readHubStore,
  applyCustomItemOrder,
  getDescendantFolderIds,
  getFolderTreeProjectIds,
} from './folders.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

export const ui = {
  scroll: document.querySelector('.hub-scroll'),
  subtitle: document.getElementById('hub-subtitle'),
  grid: document.getElementById('projects-grid'),
  empty: document.getElementById('hub-empty'),
  emptyTitle: document.getElementById('hub-empty-title'),
  emptyDesc: document.getElementById('hub-empty-desc'),
  stats: document.getElementById('hub-stats'),
  search: document.getElementById('project-search'),
  sort: document.getElementById('project-sort'),
  btnRefresh: document.getElementById('btn-refresh-projects'),
  btnSelectMode: document.getElementById('btn-toggle-select'),
  selectBanner: document.getElementById('hub-select-banner'),
  selectCount: document.getElementById('hub-select-count'),
  btnSelectAll: document.getElementById('btn-select-all'),
  btnSelectMove: document.getElementById('btn-select-move'),
  btnSelectDelete: document.getElementById('btn-select-delete'),
  btnDoneSelect: document.getElementById('btn-done-select'),
  btnOrganize: document.getElementById('btn-toggle-organize'),
  btnDoneOrganize: document.getElementById('btn-done-organize'),
  organizeBanner: document.getElementById('hub-organize-banner'),

  folderBar: document.getElementById('hub-folder-bar'),
  btnFolderBack: document.getElementById('btn-folder-back'),
  folderCurrentIcon: document.getElementById('hub-folder-current-icon'),
  folderCurrentName: document.getElementById('hub-folder-current-name'),
  folderCurrentCount: document.getElementById('hub-folder-current-count'),
  folderBreadcrumb: document.getElementById('hub-folder-breadcrumb'),
  folderStats: document.getElementById('hub-folder-stats'),
  btnCurrentFolderMove: document.getElementById('btn-current-folder-move'),
  btnCurrentFolderIcon: document.getElementById('btn-current-folder-icon'),
  btnCurrentFolderRename: document.getElementById('btn-current-folder-rename'),
  btnCurrentFolderDuplicate: document.getElementById('btn-current-folder-duplicate'),
  btnCurrentFolderDelete: document.getElementById('btn-current-folder-delete'),

  importInput: document.getElementById('project-import-input'),
  dropOverlay: document.getElementById('drop-overlay'),
  dropTitle: document.getElementById('drop-card-title'),
  dropDesc: document.getElementById('drop-card-desc'),
  toast: document.getElementById('hub-toast'),

  modalNew: document.getElementById('modal-new-project'),
  modalNewTitle: document.getElementById('modal-new-title'),
  formNew: document.getElementById('form-new-project'),
  newName: document.getElementById('new-project-name'),
  templateGrid: document.getElementById('template-grid'),
  templateSelectedLabel: document.getElementById('template-selected-label'),
  templateDrillBar: document.getElementById('template-drill-bar'),
  btnTemplateBack: document.getElementById('btn-template-back'),
  templateDrillTitle: document.getElementById('template-drill-title'),
  templateDrillCount: document.getElementById('template-drill-count'),
  newOpenNow: document.getElementById('new-project-open-now'),
  newOpenNowLabel: document.getElementById('new-open-now-label'),
  btnConfirmNew: document.getElementById('btn-confirm-new-project'),

  modalRename: document.getElementById('modal-rename-project'),
  formRename: document.getElementById('form-rename-project'),
  renameInput: document.getElementById('rename-project-input'),
  btnConfirmRename: document.getElementById('btn-confirm-rename'),

  modalFolder: document.getElementById('modal-folder'),
  modalFolderTitle: document.getElementById('modal-folder-title'),
  formFolder: document.getElementById('form-folder'),
  folderNameInput: document.getElementById('folder-name-input'),
  folderIconGrid: document.getElementById('folder-icon-grid'),
  folderColorRow: document.getElementById('folder-color-row'),
  folderCustomIconInput: document.getElementById('folder-custom-icon-input'),
  btnFolderUploadIcon: document.getElementById('btn-folder-upload-icon'),
  btnFolderClearIcon: document.getElementById('btn-folder-clear-icon'),
  folderCustomIconPreview: document.getElementById('folder-custom-icon-preview'),
  folderCustomIconImg: document.getElementById('folder-custom-icon-img'),
  btnConfirmFolder: document.getElementById('btn-confirm-folder'),

  modalExport: document.getElementById('modal-export-project'),
  exportSubtitle: document.getElementById('export-project-subtitle'),
  btnExportMade3d: document.getElementById('btn-export-made3d'),
  exportMade3dTitle: document.getElementById('export-made3d-title'),
  exportMade3dDesc: document.getElementById('export-made3d-desc'),
  exportMade3dExt: document.getElementById('export-made3d-ext'),
  btnExportGlb: document.getElementById('btn-export-glb'),
  btnExportGltf: document.getElementById('btn-export-gltf'),

  modalMove: document.getElementById('modal-move-project'),
  modalMoveTitle: document.getElementById('modal-move-title'),
  moveSubtitle: document.getElementById('move-project-subtitle'),
  moveFolderList: document.getElementById('move-folder-list'),

  modalDelete: document.getElementById('modal-delete-project'),
  modalDeleteTitle: document.getElementById('modal-delete-title'),
  deleteThumb: document.getElementById('delete-preview-thumb'),
  deleteFolderIcon: document.getElementById('delete-preview-folder-icon'),
  deleteName: document.getElementById('delete-preview-name'),
  deleteMeta: document.getElementById('delete-preview-meta'),
  deleteFolderMode: document.getElementById('delete-folder-mode'),
  btnDeleteModeKeep: document.getElementById('btn-delete-mode-keep'),
  btnDeleteModeAll: document.getElementById('btn-delete-mode-all'),
  deleteWarningText: document.getElementById('delete-warning-text'),
  deleteCodeGate: document.getElementById('delete-code-gate'),
  deleteCodeDisplay: document.getElementById('delete-code-display'),
  deleteCodeInput: document.getElementById('delete-code-input'),
  deleteCodeHint: document.getElementById('delete-code-hint'),
  btnConfirmDelete: document.getElementById('btn-confirm-delete'),

  btnHubSettings: document.getElementById('btn-hub-settings'),
};

export const state = {
  projects: [],
  hubStore: readHubStore(),
  currentFolderId: null,
  organizeMode: false,
  selectMode: false,
  selectedProjectIds: new Set(),
  addMenuOpen: false,
  activeId: getActiveProjectId(),
  searchQuery: '',
  sortBy: 'recent',
  selectedTemplate: 'cube',
  openTemplateCategory: null,
  myThingsTemplateItems: [],
  myThingsTemplateFilter: 'all',
  myThingsEditingId: null,
  targetProjectId: null,
  targetFolderId: null,
  moveMode: null, // 'projects' | 'folder' | null
  moveProjectIds: [],
  deleteMode: 'project', // 'project' | 'folder' | 'batch'
  deleteFolderAction: 'keep', // 'keep' | 'all'
  deleteBatchIds: [],
  deleteRequiredCode: '',
  folderModalMode: 'create', // 'create' | 'edit'
  folderDraftIcon: 'folder',
  folderDraftColor: '',
  folderDraftCustomIcon: null,
  toastTimer: 0,
  busy: false,
};

export const hubActions = {
  openRenameModal: null,
  openExportModal: null,
  openMoveProjectModal: null,
  openMoveFolderModal: null,
  openMoveSelectedModal: null,
  openDeleteModal: null,
  openDeleteSelectedModal: null,
  duplicateProject: null,
  openCreateFolderModal: null,
  openEditFolderModal: null,
  openDeleteFolderModal: null,
  duplicateFolder: null,
  openFolder: null,
  toggleAddMenu: null,
  closeAddMenu: null,
  triggerImport: null,
  openNewProjectModal: null,
};

export function reloadHubStore() {
  state.hubStore = readHubStore();
  if (state.currentFolderId && !state.hubStore.folders.some((f) => f.id === state.currentFolderId)) {
    state.currentFolderId = null;
  }
  return state.hubStore;
}

export function createSvgIcon(paths, viewBox = '0 0 24 24') {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', viewBox);
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.9');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  for (const def of paths) {
    const el = document.createElementNS(SVG_NS, def.tag);
    for (const [k, v] of Object.entries(def.attrs)) {
      el.setAttribute(k, v);
    }
    svg.appendChild(el);
  }
  return svg;
}

export function createGripDotsIcon() {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'currentColor');
  svg.setAttribute('stroke', 'none');
  svg.setAttribute('aria-hidden', 'true');
  for (const [cx, cy] of [
    [9, 6],
    [15, 6],
    [9, 12],
    [15, 12],
    [9, 18],
    [15, 18],
  ]) {
    const c = document.createElementNS(SVG_NS, 'circle');
    c.setAttribute('cx', String(cx));
    c.setAttribute('cy', String(cy));
    c.setAttribute('r', '1.8');
    svg.appendChild(c);
  }
  return svg;
}

export function showToast(message, isError = false, duration = 3200) {
  if (!ui.toast) return;
  if (state.toastTimer) clearTimeout(state.toastTimer);
  ui.toast.textContent = message;
  ui.toast.classList.toggle('is-error', Boolean(isError));
  ui.toast.hidden = false;
  if (duration > 0) {
    state.toastTimer = setTimeout(() => {
      ui.toast.hidden = true;
      state.toastTimer = 0;
    }, duration);
  }
}

export function openModal(modalEl) {
  if (!modalEl) return;
  hubActions.closeAddMenu?.();
  modalEl.hidden = false;
}

export function closeModal(modalEl) {
  if (!modalEl) return;
  modalEl.hidden = true;
}

export function closeAllModals() {
  closeModal(ui.modalNew);
  closeModal(ui.modalRename);
  closeModal(ui.modalFolder);
  closeModal(ui.modalExport);
  closeModal(ui.modalMove);
  closeModal(ui.modalDelete);
  hubActions.closeAddMenu?.();
  state.targetProjectId = null;
  state.targetFolderId = null;
  state.moveMode = null;
  state.moveProjectIds = [];
  state.deleteRequiredCode = '';
  state.deleteMode = 'project';
  state.deleteFolderAction = 'keep';
  state.deleteBatchIds = [];
}

export function openProjectInStudio(id) {
  if (!id) return Promise.resolve();
  setActiveProjectId(id);
  const url = `./studio.html?project=${encodeURIComponent(String(id))}`;
  return navigateWithPreload(url, {
    targetKind: 'studio',
    message: 'Abriendo estudio 3D...',
    preloadMessage: 'Verificando orientación y cargando escena...',
    nextBootMessage: 'Abriendo estudio 3D...',
  });
}

export function sanitizeFileName(name, fallback = 'proyecto') {
  const cleaned = String(name || fallback)
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '_')
    .replace(/\s+/g, '_');
  return cleaned || fallback;
}

export function downloadBlob(blob, filename) {
  void saveOrDownloadBlob(blob, filename, {
    subfolder: 'exportaciones',
    requestPermission: true,
    onSavedToFolder: (res) => {
      showToast(`Guardado en carpeta (${res.path})`);
    },
  });
}

export function getProjectsInFolder(folderId) {
  const map = state.hubStore?.projectFolderMap || {};
  return state.projects.filter((p) => (map[p.id] || null) === (folderId || null));
}

export function getProjectsInFolderTree(folderId) {
  if (!folderId) return state.projects.slice();
  const ids = new Set(getFolderTreeProjectIds(folderId, state.hubStore));
  return state.projects.filter((p) => ids.has(p.id));
}

export function getFilteredAndSortedProjects() {
  const q = state.searchQuery.trim().toLowerCase();
  let list = state.projects.slice();
  if (q) {
    list = list.filter((p) => (p.name || '').toLowerCase().includes(q));
  }
  if (state.sortBy === 'name') {
    list.sort((a, b) => (a.name || '').localeCompare(b.name || '', 'es', { sensitivity: 'base' }));
  } else if (state.sortBy === 'size') {
    list.sort((a, b) => (b.sizeBytes || 0) - (a.sizeBytes || 0));
  } else {
    list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  }
  return list;
}

export function getVisibleHubItems() {
  const q = state.searchQuery.trim().toLowerCase();
  const map = state.hubStore?.projectFolderMap || {};
  const currentFid = state.currentFolderId || null;

  let folders = [];
  if (q) {
    const scopeFolderIds = currentFid
      ? new Set(getDescendantFolderIds(currentFid, state.hubStore))
      : null;
    folders = (state.hubStore?.folders || []).filter((f) => {
      if (scopeFolderIds && !scopeFolderIds.has(f.id)) return false;
      if ((f.name || '').toLowerCase().includes(q)) return true;
      const treeIds = new Set(getFolderTreeProjectIds(f.id, state.hubStore));
      return state.projects.some(
        (p) => treeIds.has(p.id) && (p.name || '').toLowerCase().includes(q)
      );
    });
  } else {
    folders = (state.hubStore?.folders || []).filter((f) => (f.parentId || null) === currentFid);
  }

  const currentTreeIds =
    currentFid && q ? new Set(getFolderTreeProjectIds(currentFid, state.hubStore)) : null;

  let projects = state.projects.filter((p) => {
    const pFid = map[p.id] || null;
    if (currentFid) {
      return q ? currentTreeIds.has(p.id) : pFid === currentFid;
    }
    if (q) return true; // when searching from root, show matching projects even inside folders
    return pFid === null;
  });

  if (q) {
    projects = projects.filter((p) => (p.name || '').toLowerCase().includes(q));
  }

  const sortProjects = (arr) => {
    if (state.sortBy === 'name') {
      arr.sort((a, b) => (a.name || '').localeCompare(b.name || '', 'es', { sensitivity: 'base' }));
    } else if (state.sortBy === 'size') {
      arr.sort((a, b) => (b.sizeBytes || 0) - (a.sizeBytes || 0));
    } else {
      arr.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    }
  };
  sortProjects(projects);

  const items = [
    ...folders.map((data) => ({ kind: 'folder', data })),
    ...projects.map((data) => ({ kind: 'project', data })),
  ];

  // Respect user's manual drag-and-drop order when not actively filtering
  if (!q) {
    return applyCustomItemOrder(items, currentFid, state.hubStore);
  }
  return items;
}

export function buildCardMetaText(p) {
  const objCount = Math.max(0, Number(p.objectCount) || 0);
  const clipCount = Math.max(0, Number(p.clipCount) || 0);
  const parts = [`${objCount} ${objCount === 1 ? 'obj' : 'objs'}`];
  if (clipCount > 0) {
    parts.push(`${clipCount} ${clipCount === 1 ? 'anim' : 'anims'}`);
  }
  parts.push(formatRelativeTime(p.updatedAt));
  parts.push(formatBytes(p.sizeBytes || 0));
  return parts.join(' · ');
}
