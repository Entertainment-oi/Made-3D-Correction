import { getTemplateData } from '../project/templateCache.js';
import {
  applySecretTemplatesVisibility,
  isSecretTemplateKey,
  isSecretTemplatesUnlocked,
} from '../secretTemplates.js';
import {
  getProject,
  createProject,
  renameProject,
  duplicateProject,
  deleteProject,
} from '../projectStorage.js';
import {
  ensureProjectSubfolder,
  renameProjectSubfolder,
  removeProjectSubfolder,
  moveProjectFileBetweenSubfolders,
} from '../deviceStorage.js';
import {
  FOLDER_ICON_KEYS,
  FOLDER_ICON_PATHS,
  FOLDER_COLOR_SWATCHES,
  createFolderRecord,
  updateFolderRecord,
  assignProjectToFolder,
  removeFolderRecord,
  getFolderById,
  getChildFolders,
  getDescendantFolderIds,
  getFolderProjectIds,
  getFolderTreeProjectIds,
  getFolderRelativeDevicePath,
  flattenFoldersTree,
  canMoveFolderToParent,
  moveFolderToParent,
  generateDeleteCode,
} from './folders.js';
let _serializerPromise = null;
function loadProjectSerializer() {
  if (!_serializerPromise) {
    _serializerPromise = import('../projectSerializer.js').catch(async (firstErr) => {
      _serializerPromise = null;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        throw firstErr;
      }
      await new Promise((r) => setTimeout(r, 120));
      return import('../projectSerializer.js').catch((retryErr) => {
        _serializerPromise = null;
        throw retryErr || firstErr;
      });
    });
  }
  return _serializerPromise;
}
import {
  ui,
  state,
  hubActions,
  reloadHubStore,
  createSvgIcon,
  showToast,
  openModal,
  closeAllModals,
  openProjectInStudio,
  sanitizeFileName,
  downloadBlob,
  getProjectsInFolder,
  getProjectsInFolderTree,
  buildCardMetaText,
} from './state.js';
import { refreshProjects } from './cards.js';
import { openTransferProgress } from '../ui/transferProgress.js';
import {
  isMyThingTemplateKey,
  makeMyThingTemplateKey,
  buildSceneDataFromMyThing,
  loadMyThingByTemplateKey,
  loadMyThingTemplateItems,
  syncMyThingsFromDeviceSilently,
  syncTemplateCategoryUI,
  setTemplateCategoryOpen,
  renderMyThingsTemplateSection,
  renameMyThing,
  deleteMyThing,
} from './templateCategories.js';

function setNewProjectBtnBusy(busy) {
  const btn = ui.btnConfirmNew || (typeof document !== 'undefined' ? document.getElementById('btn-confirm-new-project') : null);
  if (!btn) return;
  if (busy) {
    if (!btn.dataset.idleLabel) {
      btn.dataset.idleLabel = btn.textContent || 'Crear proyecto';
    }
    btn.disabled = true;
    btn.textContent = 'Creando...';
  } else {
    btn.disabled = false;
    btn.textContent = btn.dataset.idleLabel || 'Crear proyecto';
  }
}

const TEMPLATE_PREVIEW_CACHE_KEY = 'made3d_template_previews_v2';
const _templatePreviewCache = new Map();
let _templatePreviewStorageLoaded = false;
let _templatePreviewsPromise = null;
let _templatePreviewStartTimer = 0;
let _templatePreviewRunId = 0;
let _newProjectFocusTimer = 0;

function isNewProjectModalOpen() {
  return Boolean(ui.modalNew && !ui.modalNew.hidden && ui.templateGrid);
}

function isTypingComposerOpen() {
  if (typeof document === 'undefined') return false;
  const el = document.getElementById('m3d-kb-composer');
  return Boolean(el && !el.hidden);
}

function waitMs(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function waitForNextFrame() {
  if (typeof requestAnimationFrame === 'function') {
    return new Promise((resolve) => requestAnimationFrame(() => resolve()));
  }
  return waitMs(16);
}

function hydrateTemplatePreviewCache() {
  if (_templatePreviewStorageLoaded) return;
  _templatePreviewStorageLoaded = true;
  if (typeof sessionStorage === 'undefined') return;
  try {
    const raw = sessionStorage.getItem(TEMPLATE_PREVIEW_CACHE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return;
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'string' && /^data:image\//i.test(v)) {
        _templatePreviewCache.set(k, v);
      }
    }
  } catch (_) {}
}

function persistTemplatePreviewCache() {
  if (typeof sessionStorage === 'undefined') return;
  try {
    const obj = {};
    for (const [k, v] of _templatePreviewCache.entries()) {
      obj[k] = v;
    }
    sessionStorage.setItem(TEMPLATE_PREVIEW_CACHE_KEY, JSON.stringify(obj));
  } catch (_) {}
}

function applyTemplatePreview(templateKey, dataUrl) {
  if (!ui.templateGrid || !templateKey || !dataUrl) return;
  const card = ui.templateGrid.querySelector(`.template-option[data-template="${templateKey}"]`);
  const preview = card?.querySelector('.template-preview');
  if (!preview) return;
  let img = preview.querySelector('.template-preview-img');
  if (!img) {
    img = document.createElement('img');
    img.className = 'template-preview-img';
    img.alt = '';
    img.decoding = 'async';
    img.draggable = false;
    preview.appendChild(img);
  }
  if (img.src === dataUrl) {
    preview.classList.add('has-preview');
    return;
  }
  img.onload = () => preview.classList.add('has-preview');
  img.onerror = () => {
    preview.classList.remove('has-preview');
    img.remove();
  };
  img.src = dataUrl;
  if (img.complete && img.naturalWidth > 0) {
    preview.classList.add('has-preview');
  }
}

async function ensureTemplatePreviews(categoryId = null) {
  if (!ui.templateGrid || typeof document === 'undefined') return;
  hydrateTemplatePreviewCache();

  const scopeEl = categoryId
    ? ui.templateGrid.querySelector(`.template-category[data-category="${categoryId}"]`)
    : ui.templateGrid.querySelector('.template-category.is-open');
  if (!scopeEl || scopeEl.dataset.category === 'my_things') return;

  const keys = Array.from(scopeEl.querySelectorAll('.template-option'))
    .map((btn) => btn.dataset.template)
    .filter((key) => key && !isMyThingTemplateKey(key));

  for (const key of keys) {
    const cached = _templatePreviewCache.get(key);
    if (cached) applyTemplatePreview(key, cached);
  }

  const missing = keys.filter((key) => !_templatePreviewCache.has(key));
  if (!missing.length || _templatePreviewsPromise) return;

  const runId = ++_templatePreviewRunId;
  _templatePreviewsPromise = (async () => {
    let addedAny = false;
    try {
      const {
        createBlankProjectSceneData,
        renderThumbnailFromSceneData,
      } = await loadProjectSerializer();

      for (const key of missing) {
        if (/^made_biker/.test(key)) continue; // usa el dibujo: construirlos congelaba la app
        if (runId !== _templatePreviewRunId || !isNewProjectModalOpen()) break;
        while (isTypingComposerOpen()) {
          if (runId !== _templatePreviewRunId || !isNewProjectModalOpen()) return;
          await waitMs(180);
        }
        if (runId !== _templatePreviewRunId || !isNewProjectModalOpen()) break;
        await waitForNextFrame();
        if (runId !== _templatePreviewRunId || !isNewProjectModalOpen()) break;
        try {
          const sceneData = createBlankProjectSceneData(key);
          if (runId !== _templatePreviewRunId || !isNewProjectModalOpen()) break;
          const thumb = await Promise.resolve(
            renderThumbnailFromSceneData(sceneData, {
              width: 320,
              height: 180,
              timeoutMs: 8000,
            })
          ).catch(() => null);
          if (thumb && /^data:image\//i.test(thumb)) {
            _templatePreviewCache.set(key, thumb);
            addedAny = true;
            if (isNewProjectModalOpen()) {
              applyTemplatePreview(key, thumb);
            }
          }
        } catch (_) {
          /* keep SVG fallback preview */
        }
        if (runId !== _templatePreviewRunId || !isNewProjectModalOpen()) break;
        await waitMs(140);
      }
    } catch (_) {
      /* keep SVG fallback previews */
    } finally {
      if (addedAny) persistTemplatePreviewCache();
      if (runId === _templatePreviewRunId) {
        _templatePreviewsPromise = null;
      }
    }
  })();
}

function cancelTemplatePreviews() {
  _templatePreviewRunId += 1;
  if (_templatePreviewStartTimer) {
    clearTimeout(_templatePreviewStartTimer);
    _templatePreviewStartTimer = 0;
  }
}

function scheduleTemplatePreviews(delayMs = 180, categoryId = null) {
  if (_templatePreviewStartTimer) {
    clearTimeout(_templatePreviewStartTimer);
    _templatePreviewStartTimer = 0;
  }
  hydrateTemplatePreviewCache();
  if (ui.templateGrid) {
    for (const btn of ui.templateGrid.querySelectorAll('.template-option')) {
      const key = btn.dataset.template;
      if (!key || isMyThingTemplateKey(key)) continue;
      const cached = _templatePreviewCache.get(key);
      if (cached) applyTemplatePreview(key, cached);
    }
  }
  const targetCat = categoryId || state.openTemplateCategory;
  if (!targetCat || targetCat === 'my_things') return;
  _templatePreviewStartTimer = setTimeout(() => {
    _templatePreviewStartTimer = 0;
    if (!isNewProjectModalOpen()) return;
    void ensureTemplatePreviews(targetCat);
  }, delayMs);
}

function syncTemplateCategories(openCategoryId = state.openTemplateCategory) {
  if (!isSecretTemplatesUnlocked() && isSecretTemplateKey(state.selectedTemplate)) {
    state.selectedTemplate = 'cube';
  }
  syncTemplateCategoryUI(ui.templateGrid, {
    openCategoryId,
    selectedTemplate: state.selectedTemplate,
    selectedLabelEl: ui.templateSelectedLabel,
    drillBarEl: ui.templateDrillBar,
    drillTitleEl: ui.templateDrillTitle,
    drillCountEl: ui.templateDrillCount,
  });
}

export function renderMyThingsTemplates() {
  if (!ui.templateGrid) return;
  renderMyThingsTemplateSection({
    container: ui.templateGrid,
    items: state.myThingsTemplateItems,
    selectedTemplate: state.selectedTemplate,
    activeFilter: state.myThingsTemplateFilter,
    editingId: state.myThingsEditingId,
    onFilterChange: (nextFilter) => {
      state.myThingsTemplateFilter = nextFilter || 'all';
      renderMyThingsTemplates();
    },
    onRename: async (item, nextName, startEdit = false) => {
      if (startEdit) {
        state.myThingsEditingId = item.id;
        renderMyThingsTemplates();
        return;
      }
      state.myThingsEditingId = null;
      if (nextName && nextName !== item.name) {
        const updated = await renameMyThing(item.id, nextName).catch(() => null);
        if (updated) {
          state.myThingsTemplateItems = state.myThingsTemplateItems.map((it) =>
            it.id === item.id ? { ...it, name: updated.name, updatedAt: updated.updatedAt } : it
          );
          showToast(`Renombrado a "${updated.name}"`);
        }
      }
      renderMyThingsTemplates();
      syncTemplateCategories();
    },
    onDelete: async (item) => {
      const ok = await deleteMyThing(item.id).catch(() => false);
      if (!ok) {
        showToast('No se pudo eliminar de Mis Cosas.', true);
        return;
      }
      state.myThingsTemplateItems = state.myThingsTemplateItems.filter((it) => it.id !== item.id);
      if (state.selectedTemplate === makeMyThingTemplateKey(item.id)) {
        state.selectedTemplate = 'cube';
      }
      renderMyThingsTemplates();
      syncTemplateCategories();
      showToast(`"${item.name}" eliminado de Mis Cosas`);
    },
    onSelectTemplate: (tplKey, cardEl) => handleSelectTemplate(tplKey, cardEl),
  });
}

export async function refreshMyThingsTemplates({ syncDevice = false } = {}) {
  const items = await loadMyThingTemplateItems();
  state.myThingsTemplateItems = items;
  if (isNewProjectModalOpen()) {
    renderMyThingsTemplates();
    syncTemplateCategories();
  }
  if (syncDevice) {
    const imported = await syncMyThingsFromDeviceSilently();
    if (imported && isNewProjectModalOpen()) {
      state.myThingsTemplateItems = await loadMyThingTemplateItems();
      renderMyThingsTemplates();
      syncTemplateCategories();
    }
  }
}

export function handleToggleTemplateCategory(catId) {
  if (!ui.templateGrid || !catId) return;
  const nextOpen = setTemplateCategoryOpen(ui.templateGrid, catId, {
    selectedTemplate: state.selectedTemplate,
    selectedLabelEl: ui.templateSelectedLabel,
    drillBarEl: ui.templateDrillBar,
    drillTitleEl: ui.templateDrillTitle,
    drillCountEl: ui.templateDrillCount,
  });
  state.openTemplateCategory = nextOpen;
  if (nextOpen === 'my_things') {
    void refreshMyThingsTemplates({ syncDevice: true });
  } else if (nextOpen) {
    scheduleTemplatePreviews(140, nextOpen);
  }
}

export function handleCloseTemplateCategory() {
  if (!ui.templateGrid) return;
  cancelTemplatePreviews();
  state.myThingsEditingId = null;
  state.openTemplateCategory = setTemplateCategoryOpen(ui.templateGrid, null, {
    selectedTemplate: state.selectedTemplate,
    selectedLabelEl: ui.templateSelectedLabel,
    drillBarEl: ui.templateDrillBar,
    drillTitleEl: ui.templateDrillTitle,
    drillCountEl: ui.templateDrillCount,
  });
}

export function handleSelectTemplate(templateKey, btnEl = null) {
  if (!ui.templateGrid || !templateKey) return;
  state.selectedTemplate = templateKey;
  syncTemplateCategories();
  if (isMyThingTemplateKey(templateKey) && ui.newName && !ui.newName.value.trim()) {
    const label = btnEl?.querySelector('.template-body strong')?.textContent?.trim() || '';
    if (label) ui.newName.placeholder = label;
  } else if (ui.newName) {
    ui.newName.placeholder = 'Ej. Personaje sci-fi';
  }
}

export function openNewProjectModal() {
  if (_newProjectFocusTimer) {
    clearTimeout(_newProjectFocusTimer);
    _newProjectFocusTimer = 0;
  }
  if (ui.newName) {
    ui.newName.value = '';
    ui.newName.placeholder = 'Ej. Personaje sci-fi';
  }
  if (ui.modalNewTitle) {
    const activeFolder = state.currentFolderId
      ? getFolderById(state.currentFolderId, state.hubStore)
      : null;
    ui.modalNewTitle.textContent = activeFolder
      ? `Nuevo proyecto en "${activeFolder.name}"`
      : 'Nuevo proyecto';
  }
  if (ui.newOpenNowLabel) {
    ui.newOpenNowLabel.textContent = 'Abrir en el estudio al crear';
  }
  state.selectedTemplate = 'cube';
  state.openTemplateCategory = null;
  state.myThingsTemplateFilter = 'all';
  state.myThingsEditingId = null;

  if (ui.templateGrid) {
    ui.templateGrid.hidden = false;
    applySecretTemplatesVisibility(ui.templateGrid);
    hydrateTemplatePreviewCache();
    for (const btn of ui.templateGrid.querySelectorAll('.template-option')) {
      const key = btn.dataset.template;
      if (!key || isMyThingTemplateKey(key)) continue;
      const cached = _templatePreviewCache.get(key);
      if (cached) applyTemplatePreview(key, cached);
    }
    renderMyThingsTemplates();
    syncTemplateCategories(null);
  }
  setNewProjectBtnBusy(false);
  void loadProjectSerializer().catch(() => null);
  openModal(ui.modalNew);
  void refreshMyThingsTemplates({ syncDevice: true });
  _newProjectFocusTimer = setTimeout(() => {
    _newProjectFocusTimer = 0;
    if (!isNewProjectModalOpen() || document.hidden) return;
    try {
      ui.newName?.focus({ preventScroll: true });
    } catch (_) {
      ui.newName?.focus?.();
    }
  }, 60);
}

export async function handleCreateNewProject(e) {
  e?.preventDefault?.();
  if (state.busy) return;
  state.busy = true;
  setNewProjectBtnBusy(true);
  cancelTemplatePreviews();
  try {
    let customName = ui.newName?.value.trim() || '';
    const openNow = ui.newOpenNow ? ui.newOpenNow.checked : true;
    const activeTpl = ui.templateGrid?.querySelector?.('.template-option.is-active')?.dataset?.template || '';
    const rawTemplate = state.selectedTemplate || activeTpl || 'cube';
    const template = !isSecretTemplatesUnlocked() && isSecretTemplateKey(rawTemplate) ? 'cube' : rawTemplate;
    const targetFolderId = state.currentFolderId || null;
    const targetFolder = targetFolderId ? getFolderById(targetFolderId, state.hubStore) : null;
    const {
      createBlankProjectSceneData,
      renderThumbnailFromSceneData,
    } = await loadProjectSerializer();

    let sceneData;
    let thumbnail = null;
    if (isMyThingTemplateKey(template)) {
      const myThing = await loadMyThingByTemplateKey(template);
      if (!myThing) {
        throw new Error('No se encontró ese modelo en Mis Cosas.');
      }
      sceneData = buildSceneDataFromMyThing(myThing, createBlankProjectSceneData);
      if (!customName) {
        customName = myThing.name || '';
      }
      thumbnail = myThing.previewDataUrl || null;
    } else {
      sceneData = await getTemplateData(template, createBlankProjectSceneData);
      thumbnail = _templatePreviewCache.get(template) || null;
    }

    const objectCount = (sceneData.nodes || []).length;
    const clipCount = (sceneData.clips || []).length;
    if (!thumbnail) {
      // Avoid opening a second WebGL2 context while background template previews are still disposing.
      if (_templatePreviewsPromise) {
        await Promise.race([_templatePreviewsPromise.catch(() => null), waitMs(1500)]);
        thumbnail = _templatePreviewCache.get(template) || null;
      }
      if (!thumbnail && !_templatePreviewsPromise) {
        thumbnail = await Promise.resolve(
          renderThumbnailFromSceneData(sceneData, { width: 320, height: 180, timeoutMs: 4500 })
        ).catch(() => null);
      }
    }
    const created = await createProject({
      name: customName,
      template,
      thumbnail,
      sceneData,
      objectCount,
      clipCount,
    });

    if (targetFolder) {
      assignProjectToFolder(created.id, targetFolder.id);
      reloadHubStore();
      const relPath = getFolderRelativeDevicePath(targetFolder.id, state.hubStore);
      void moveProjectFileBetweenSubfolders(created.id, '', relPath).catch(() => null);
    }

    closeAllModals();
    if (openNow) {
      try {
        await openProjectInStudio(created.id);
        return;
      } catch (navErr) {
        console.error('[hub] No se pudo abrir el estudio tras crear proyecto:', navErr);
        await refreshProjects().catch(() => null);
        showToast(`Proyecto "${created.name}" creado, pero no se pudo abrir el estudio: ${navErr?.message || navErr}`, true);
        return;
      }
    }

    await refreshProjects();
    showToast(
      targetFolder
        ? `Proyecto "${created.name}" creado en "${targetFolder.name}"`
        : `Proyecto "${created.name}" creado`
    );
  } catch (err) {
    console.error('[hub] No se pudo crear el proyecto:', err);
    showToast(`No se pudo crear el proyecto: ${err?.message || err}`, true);
  } finally {
    setNewProjectBtnBusy(false);
    state.busy = false;
  }
}

export function openRenameModal(project) {
  state.targetProjectId = project.id;
  if (ui.renameInput) {
    ui.renameInput.value = project.name || '';
  }
  openModal(ui.modalRename);
  setTimeout(() => {
    ui.renameInput?.focus();
    ui.renameInput?.select();
  }, 30);
}

export async function handleRenameSubmit(e) {
  e.preventDefault();
  if (!state.targetProjectId || state.busy) return;
  const nextName = ui.renameInput?.value.trim() || '';
  if (!nextName) return;

  state.busy = true;
  try {
    const updated = await renameProject(state.targetProjectId, nextName);
    closeAllModals();
    await refreshProjects();
    showToast(`Renombrado a "${updated.name}"`);
  } catch (err) {
    showToast(`No se pudo renombrar: ${err?.message || err}`, true);
  } finally {
    state.busy = false;
  }
}

export async function handleDuplicateProject(id) {
  if (state.busy) return;
  state.busy = true;
  try {
    const origFolderId = state.hubStore?.projectFolderMap?.[id] || null;
    const origFolder = origFolderId ? getFolderById(origFolderId, state.hubStore) : null;
    const copy = await duplicateProject(id);
    if (origFolder) {
      assignProjectToFolder(copy.id, origFolder.id);
      reloadHubStore();
      const relPath = getFolderRelativeDevicePath(origFolder.id, state.hubStore);
      void moveProjectFileBetweenSubfolders(copy.id, '', relPath).catch(() => null);
    }
    await refreshProjects();
    showToast(`Proyecto duplicado: "${copy.name}"`);
  } catch (err) {
    showToast(`No se pudo duplicar: ${err?.message || err}`, true);
  } finally {
    state.busy = false;
  }
}

/* ============================================================
   CARPETAS: CREAR, EDITAR, ICONO PERSONALIZADO, DUPLICAR, BORRAR
   ============================================================ */

export function renderFolderPickerUI() {
  if (ui.folderIconGrid) {
    ui.folderIconGrid.innerHTML = '';
    const frag = document.createDocumentFragment();
    for (const key of FOLDER_ICON_KEYS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `folder-icon-option${!state.folderDraftCustomIcon && state.folderDraftIcon === key ? ' is-active' : ''}`;
      btn.dataset.folderIcon = key;
      btn.title = key;
      btn.setAttribute('aria-label', `Icono ${key}`);
      btn.setAttribute('aria-pressed', !state.folderDraftCustomIcon && state.folderDraftIcon === key ? 'true' : 'false');
      if (state.folderDraftColor) {
        btn.style.color = state.folderDraftColor;
      }
      btn.appendChild(createSvgIcon(FOLDER_ICON_PATHS[key] || FOLDER_ICON_PATHS.folder));
      frag.appendChild(btn);
    }
    ui.folderIconGrid.appendChild(frag);
  }

  if (ui.folderColorRow) {
    ui.folderColorRow.innerHTML = '';
    const frag = document.createDocumentFragment();
    for (const hex of FOLDER_COLOR_SWATCHES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      const isActive = (state.folderDraftColor || '') === hex;
      btn.className = `folder-color-swatch${!hex ? ' is-default' : ''}${isActive ? ' is-active' : ''}`;
      btn.dataset.folderColor = hex;
      btn.title = hex || 'Color del tema';
      btn.setAttribute('aria-label', hex ? `Color ${hex}` : 'Color del tema');
      btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
      if (hex) {
        btn.style.background = hex;
      }
      frag.appendChild(btn);
    }
    ui.folderColorRow.appendChild(frag);
  }

  const hasCustom = Boolean(state.folderDraftCustomIcon);
  if (ui.folderCustomIconPreview) ui.folderCustomIconPreview.hidden = !hasCustom;
  if (ui.btnFolderClearIcon) ui.btnFolderClearIcon.hidden = !hasCustom;
  if (ui.folderCustomIconImg) {
    if (hasCustom) {
      ui.folderCustomIconImg.src = state.folderDraftCustomIcon;
    } else {
      ui.folderCustomIconImg.removeAttribute('src');
    }
  }
}

export function openCreateFolderModal() {
  state.folderModalMode = 'create';
  state.targetFolderId = null;
  state.folderDraftIcon = 'folder';
  state.folderDraftColor = '';
  state.folderDraftCustomIcon = null;
  if (ui.modalFolderTitle) ui.modalFolderTitle.textContent = 'Nueva carpeta';
  if (ui.btnConfirmFolder) ui.btnConfirmFolder.textContent = 'Crear carpeta';
  if (ui.folderNameInput) ui.folderNameInput.value = '';
  if (ui.folderCustomIconInput) ui.folderCustomIconInput.value = '';
  renderFolderPickerUI();
  openModal(ui.modalFolder);
  setTimeout(() => ui.folderNameInput?.focus(), 30);
}

export function openEditFolderModal(folder, focusMode = 'name') {
  if (!folder) return;
  state.folderModalMode = 'edit';
  state.targetFolderId = folder.id;
  state.folderDraftIcon = folder.icon || 'folder';
  state.folderDraftColor = folder.color || '';
  state.folderDraftCustomIcon = folder.customIconDataUrl || null;
  if (ui.modalFolderTitle) {
    ui.modalFolderTitle.textContent =
      focusMode === 'icon' ? 'Personalizar carpeta' : 'Editar carpeta';
  }
  if (ui.btnConfirmFolder) ui.btnConfirmFolder.textContent = 'Guardar cambios';
  if (ui.folderNameInput) ui.folderNameInput.value = folder.name || '';
  if (ui.folderCustomIconInput) ui.folderCustomIconInput.value = '';
  renderFolderPickerUI();
  openModal(ui.modalFolder);
  if (focusMode === 'name') {
    setTimeout(() => {
      ui.folderNameInput?.focus();
      ui.folderNameInput?.select();
    }, 30);
  }
}

export function handleFolderIconUpload(file) {
  if (!file || !/^image\//i.test(file.type || '')) {
    showToast('Selecciona un archivo de imagen válido.', true);
    return;
  }
  const reader = new FileReader();
  reader.onerror = () => {
    showToast('No se pudo leer la imagen.', true);
  };
  reader.onload = () => {
    const rawUrl = typeof reader.result === 'string' ? reader.result : '';
    if (!rawUrl) return;
    if (typeof Image === 'undefined' || typeof document === 'undefined') {
      state.folderDraftCustomIcon = rawUrl;
      renderFolderPickerUI();
      return;
    }
    const img = new Image();
    img.onerror = () => {
      showToast('No se pudo cargar la imagen seleccionada.', true);
    };
    img.onload = () => {
      try {
        const maxSide = 160;
        const scale = Math.min(1, maxSide / Math.max(1, img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Sin contexto 2D');
        ctx.drawImage(img, 0, 0, w, h);
        let compressed = '';
        try {
          compressed = canvas.toDataURL('image/webp', 0.86);
        } catch (_) {}
        if (!compressed || !/^data:image\/webp/i.test(compressed)) {
          compressed = canvas.toDataURL('image/png');
        }
        state.folderDraftCustomIcon = compressed;
      } catch (_) {
        state.folderDraftCustomIcon = rawUrl;
      }
      renderFolderPickerUI();
    };
    img.src = rawUrl;
  };
  reader.readAsDataURL(file);
}

export async function handleFolderSubmit(e) {
  e?.preventDefault?.();
  if (state.busy) return;
  const rawName = ui.folderNameInput?.value.trim() || '';
  if (!rawName) return;
  state.busy = true;
  try {
    if (state.folderModalMode === 'edit' && state.targetFolderId) {
      const prevRelPath = getFolderRelativeDevicePath(state.targetFolderId, state.hubStore);
      const updated = updateFolderRecord(state.targetFolderId, {
        name: rawName,
        icon: state.folderDraftIcon,
        color: state.folderDraftColor,
        customIconDataUrl: state.folderDraftCustomIcon || null,
      });
      if (updated) {
        reloadHubStore();
        const nextRelPath = getFolderRelativeDevicePath(updated.folder.id, state.hubStore);
        if (prevRelPath && nextRelPath && prevRelPath !== nextRelPath) {
          await renameProjectSubfolder(prevRelPath, nextRelPath).catch(() => null);
        } else if (nextRelPath) {
          await ensureProjectSubfolder(nextRelPath).catch(() => null);
        }
        closeAllModals();
        await refreshProjects();
        showToast(`Carpeta "${updated.folder.name}" actualizada`);
      } else {
        closeAllModals();
      }
    } else {
      const parentId = state.currentFolderId || null;
      const parentFolder = parentId ? getFolderById(parentId, state.hubStore) : null;
      const { folder } = createFolderRecord({
        name: rawName,
        icon: state.folderDraftIcon,
        color: state.folderDraftColor,
        customIconDataUrl: state.folderDraftCustomIcon || null,
        parentId,
      });
      reloadHubStore();
      const relPath = getFolderRelativeDevicePath(folder.id, state.hubStore);
      if (relPath) await ensureProjectSubfolder(relPath).catch(() => null);
      closeAllModals();
      await refreshProjects();
      showToast(
        parentFolder
          ? `Subcarpeta "${folder.name}" creada en "${parentFolder.name}"`
          : `Carpeta "${folder.name}" creada`
      );
    }
  } catch (err) {
    showToast(`No se pudo guardar la carpeta: ${err?.message || err}`, true);
  } finally {
    state.busy = false;
  }
}

export async function handleDuplicateFolder(folderId) {
  if (!folderId || state.busy) return;
  const source = getFolderById(folderId, state.hubStore);
  if (!source) return;
  state.busy = true;

  const snapshotStore = state.hubStore;
  const totalProjects = getFolderTreeProjectIds(source.id, snapshotStore).length;
  const totalSubfolders = getDescendantFolderIds(source.id, snapshotStore).length;
  const totalSteps = Math.max(1, totalProjects + totalSubfolders + 1);
  let doneSteps = 0;

  const progress =
    totalProjects > 0 || totalSubfolders > 0
      ? openTransferProgress({
          title: 'Duplicando carpeta',
          label: `Creando "${source.name} (copia)"…`,
          initialPct: 1,
          note: 'Copiando estructura y proyectos…',
        })
      : null;

  try {
    let copiedProjects = 0;
    let rootCopyFolder = null;

    const cloneTree = async (srcFolder, destParentId, isRoot) => {
      const { folder: copyFolder } = createFolderRecord({
        name: isRoot ? `${srcFolder.name} (copia)` : srcFolder.name,
        icon: srcFolder.icon,
        color: srcFolder.color,
        customIconDataUrl: srcFolder.customIconDataUrl || null,
        parentId: destParentId || null,
      });
      if (isRoot) rootCopyFolder = copyFolder;

      reloadHubStore();
      const copyRelPath = getFolderRelativeDevicePath(copyFolder.id, state.hubStore);
      if (copyRelPath) await ensureProjectSubfolder(copyRelPath).catch(() => null);

      doneSteps++;
      progress?.update({
        pct: Math.min(95, Math.round((doneSteps / totalSteps) * 100)),
        label: `Carpeta lista: "${copyFolder.name}"`,
      });

      const directProjIds = getFolderProjectIds(srcFolder.id, snapshotStore);
      for (const pid of directProjIds) {
        const projMeta = state.projects.find((p) => p.id === pid);
        const projName = projMeta?.name || 'proyecto';
        progress?.update({
          pct: Math.min(96, Math.round((doneSteps / totalSteps) * 100)),
          label: `Copiando ${copiedProjects + 1} de ${totalProjects}: ${projName}…`,
        });
        try {
          const dup = await duplicateProject(pid);
          assignProjectToFolder(dup.id, copyFolder.id);
          if (copyRelPath) {
            await moveProjectFileBetweenSubfolders(dup.id, '', copyRelPath).catch(() => null);
          }
          copiedProjects++;
        } catch (_) {}
        doneSteps++;
      }

      const children = getChildFolders(srcFolder.id, snapshotStore);
      for (const child of children) {
        await cloneTree(child, copyFolder.id, false);
      }
    };

    await cloneTree(source, source.parentId || null, true);

    reloadHubStore();
    await refreshProjects();
    if (progress) {
      progress.complete(
        copiedProjects > 0
          ? `Copiada "${rootCopyFolder?.name || source.name}" (${copiedProjects} proyecto${copiedProjects === 1 ? '' : 's'})`
          : `Copiada "${rootCopyFolder?.name || source.name}"`
      );
      progress.closeLater(600);
    }
    showToast(
      copiedProjects > 0
        ? `Carpeta duplicada: "${rootCopyFolder?.name || source.name}" (${copiedProjects} proyecto${copiedProjects === 1 ? '' : 's'})`
        : `Carpeta duplicada: "${rootCopyFolder?.name || source.name}"`
    );
  } catch (err) {
    progress?.fail(`Error: ${err?.message || err}`);
    progress?.closeLater(1200);
    showToast(`No se pudo copiar la carpeta: ${err?.message || err}`, true);
  } finally {
    state.busy = false;
  }
}

/* ============================================================
   MOVER PROYECTOS / CARPETAS (BOTÓN RÁPIDO Y SELECCIÓN MÚLTIPLE)
   ============================================================ */

function renderMoveDestinations({ title, subtitle, currentFolderId, excludeFolderId = null }) {
  if (ui.modalMoveTitle) ui.modalMoveTitle.textContent = title;
  if (ui.moveSubtitle) ui.moveSubtitle.textContent = subtitle;
  if (!ui.moveFolderList) return;
  ui.moveFolderList.innerHTML = '';

  const frag = document.createDocumentFragment();

  const buildOption = ({ id, name, iconPaths = null, customIcon = null, color = '', depth = 0, isCurrent = false }) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `move-folder-option${isCurrent ? ' is-current' : ''}`;
    btn.dataset.destFolderId = id || '';
    btn.disabled = isCurrent;
    if (depth > 0) {
      btn.style.paddingLeft = `${12 + Math.min(depth, 5) * 18}px`;
    }

    const iconWrap = document.createElement('span');
    iconWrap.className = 'move-folder-icon';
    if (color) iconWrap.style.color = color;
    if (customIcon && /^data:image\//i.test(customIcon)) {
      const img = document.createElement('img');
      img.src = customIcon;
      img.alt = name;
      img.className = 'folder-custom-img';
      iconWrap.appendChild(img);
    } else {
      iconWrap.appendChild(createSvgIcon(iconPaths || FOLDER_ICON_PATHS.folder));
    }

    const label = document.createElement('span');
    label.className = 'move-folder-name';
    label.textContent = name;

    btn.append(iconWrap, label);
    if (isCurrent) {
      const badge = document.createElement('span');
      badge.className = 'move-folder-badge';
      badge.textContent = 'Actual';
      btn.appendChild(badge);
    }

    btn.addEventListener('click', () => void handleSelectMoveDestination(id || null));
    return btn;
  };

  frag.appendChild(
    buildOption({
      id: null,
      name: 'Proyectos (raíz)',
      iconPaths: [
        { tag: 'path', attrs: { d: 'M3 9.5L12 3l9 6.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1V9.5z' } },
      ],
      isCurrent: currentFolderId === null,
    })
  );

  const tree = flattenFoldersTree(state.hubStore, { excludeFolderId });
  for (const entry of tree) {
    const f = entry.folder;
    frag.appendChild(
      buildOption({
        id: f.id,
        name: f.name,
        iconPaths: FOLDER_ICON_PATHS[f.icon] || FOLDER_ICON_PATHS.folder,
        customIcon: f.customIconDataUrl,
        color: f.color,
        depth: entry.depth,
        isCurrent: currentFolderId !== undefined && currentFolderId === f.id,
      })
    );
  }

  ui.moveFolderList.appendChild(frag);
}

export function openMoveProjectModal(project) {
  if (!project) return;
  const currentFolderId = state.hubStore?.projectFolderMap?.[project.id] || null;
  state.moveMode = 'projects';
  state.moveProjectIds = [project.id];
  state.targetFolderId = null;
  renderMoveDestinations({
    title: 'Mover proyecto',
    subtitle: `Elige el destino para "${project.name}"`,
    currentFolderId,
  });
  openModal(ui.modalMove);
}

export function openMoveFolderModal(folder) {
  if (!folder) return;
  state.moveMode = 'folder';
  state.moveProjectIds = [];
  state.targetFolderId = folder.id;
  renderMoveDestinations({
    title: 'Mover carpeta',
    subtitle: `Elige el destino para "${folder.name}"`,
    currentFolderId: folder.parentId || null,
    excludeFolderId: folder.id,
  });
  openModal(ui.modalMove);
}

export function openMoveSelectedModal() {
  const ids = Array.from(state.selectedProjectIds);
  if (!ids.length) return;
  state.moveMode = 'projects';
  state.moveProjectIds = ids;
  state.targetFolderId = null;
  const label = ids.length === 1 ? '1 proyecto seleccionado' : `${ids.length} proyectos seleccionados`;
  renderMoveDestinations({
    title: 'Mover selección',
    subtitle: `Elige el destino para ${label}`,
    currentFolderId: undefined,
  });
  openModal(ui.modalMove);
}

async function handleSelectMoveDestination(destFolderId) {
  if (state.busy) return;
  const destFolder = destFolderId ? getFolderById(destFolderId, state.hubStore) : null;
  const destLabel = destFolder ? `"${destFolder.name}"` : 'Proyectos';

  if (state.moveMode === 'folder' && state.targetFolderId) {
    const folder = getFolderById(state.targetFolderId, state.hubStore);
    if (!folder || !canMoveFolderToParent(folder.id, destFolderId, state.hubStore)) return;
    state.busy = true;
    try {
      const prevRelPath = getFolderRelativeDevicePath(folder.id, state.hubStore);
      const res = moveFolderToParent(folder.id, destFolderId);
      reloadHubStore();
      const nextRelPath = getFolderRelativeDevicePath(folder.id, state.hubStore);
      if (res.changed && prevRelPath && nextRelPath && prevRelPath !== nextRelPath) {
        await renameProjectSubfolder(prevRelPath, nextRelPath).catch(() => null);
      }
      closeAllModals();
      await refreshProjects();
      showToast(`Carpeta "${folder.name}" movida a ${destLabel}`);
    } catch (err) {
      showToast(`No se pudo mover la carpeta: ${err?.message || err}`, true);
    } finally {
      state.busy = false;
    }
    return;
  }

  if (state.moveMode === 'projects' && state.moveProjectIds.length > 0) {
    const ids = state.moveProjectIds.slice();
    const nextRelPath = destFolderId ? getFolderRelativeDevicePath(destFolderId, state.hubStore) : '';
    const progress =
      ids.length >= 3
        ? openTransferProgress({
            title: 'Moviendo proyectos',
            label: `Preparando ${ids.length} proyectos…`,
            initialPct: 5,
            note: 'Reorganizando proyectos y archivos…',
          })
        : null;
    state.busy = true;
    try {
      let moved = 0;
      for (let i = 0; i < ids.length; i++) {
        const pid = ids[i];
        const prevFolderId = state.hubStore?.projectFolderMap?.[pid] || null;
        if (prevFolderId === (destFolderId || null)) continue;
        const prevRelPath = prevFolderId ? getFolderRelativeDevicePath(prevFolderId, state.hubStore) : '';
        assignProjectToFolder(pid, destFolderId || null);
        await moveProjectFileBetweenSubfolders(pid, prevRelPath, nextRelPath).catch(() => null);
        moved++;
        progress?.update({
          pct: Math.round(((i + 1) / ids.length) * 95),
          label: `Movidos ${i + 1} de ${ids.length}…`,
        });
      }
      reloadHubStore();
      if (state.selectMode) {
        state.selectedProjectIds.clear();
        state.selectMode = false;
      }
      closeAllModals();
      progress?.complete(`Movidos a ${destLabel}`);
      progress?.closeLater(450);
      await refreshProjects();
      if (ids.length === 1) {
        const proj = state.projects.find((p) => p.id === ids[0]);
        showToast(`"${proj?.name || 'Proyecto'}" movido a ${destLabel}`);
      } else {
        showToast(`${moved} ${moved === 1 ? 'proyecto movido' : 'proyectos movidos'} a ${destLabel}`);
      }
    } catch (err) {
      progress?.fail(`Error: ${err?.message || err}`);
      progress?.closeLater(1200);
      showToast(`No se pudo mover: ${err?.message || err}`, true);
    } finally {
      state.busy = false;
    }
  }
}

export function openExportModal(project) {
  state.targetProjectId = project.id;
  if (ui.exportSubtitle) {
    ui.exportSubtitle.textContent = `Proyecto: ${project.name}`;
  }
  if (ui.exportMade3dTitle) {
    ui.exportMade3dTitle.textContent = 'Proyecto completo de Made3D';
  }
  if (ui.exportMade3dDesc) {
    ui.exportMade3dDesc.textContent =
      'Conserva materiales, luces, subdivisión, rig, cámaras y vista previa';
  }
  if (ui.exportMade3dExt) {
    ui.exportMade3dExt.textContent = '.made3d';
  }
  openModal(ui.modalExport);
}

export async function handleExportMade3d() {
  if (!state.targetProjectId || state.busy) return;
  state.busy = true;
  const progress = openTransferProgress({
    title: 'Exportando proyecto .made3d',
    label: 'Leyendo proyecto…',
    initialPct: 1,
    note: 'Empaquetando escena y texturas…',
  });
  try {
    const record = await getProject(state.targetProjectId);
    if (!record) throw new Error('Proyecto no encontrado.');
    progress.update({ pct: 12, label: `Preparando "${record.name}"…` });
    const { buildProjectJsonBlob } = await loadProjectSerializer();
    const payload = {
      format: 'made3d-project',
      version: 1,
      exportedAt: Date.now(),
      project: {
        name: record.name,
        createdAt: record.createdAt,
        updatedAt: record.updatedAt,
        thumbnail: record.thumbnail || null,
        objectCount: record.objectCount || 0,
        clipCount: record.clipCount || 0,
        template: record.template || null,
        sceneData: record.sceneData || null,
      },
    };
    const blob = await buildProjectJsonBlob(payload, {
      onProgress: (r, msg, doneBytes, totalBytes) =>
        progress.update({ pct: 15 + r * 75, label: msg, doneBytes, totalBytes }),
    });
    progress.update({ pct: 94, label: `Guardando "${record.name}.made3d"…`, doneBytes: blob.size, totalBytes: blob.size });
    downloadBlob(blob, `${sanitizeFileName(record.name)}.made3d`);
    closeAllModals();
    progress.complete(`Exportado "${record.name}.made3d"`);
    progress.closeLater(500);
    showToast(`Exportado "${record.name}.made3d"`);
  } catch (err) {
    progress.fail(`Error: ${err?.message || err}`);
    progress.closeLater(1200);
    showToast(`Error al exportar proyecto: ${err?.message || err}`, true);
  } finally {
    state.busy = false;
  }
}

export async function handleExportGlb() {
  if (!state.targetProjectId || state.busy) return;
  state.busy = true;
  const progress = openTransferProgress({
    title: 'Exportando modelo .glb',
    label: 'Cargando datos del proyecto…',
    initialPct: 1,
  });
  try {
    const record = await getProject(state.targetProjectId);
    if (!record) throw new Error('Proyecto no encontrado.');
    progress.update({ pct: 8, label: `Exportando "${record.name}.glb"…` });
    const { exportProjectToGlbBlob } = await loadProjectSerializer();
    const blob = await exportProjectToGlbBlob(record, {
      onProgress: (r, msg, d, t) => progress.update({ pct: 8 + r * 86, label: msg, doneBytes: d, totalBytes: t }),
    });
    progress.update({ pct: 96, label: `Guardando "${record.name}.glb"…`, doneBytes: blob.size, totalBytes: blob.size });
    downloadBlob(blob, `${sanitizeFileName(record.name)}.glb`);
    closeAllModals();
    progress.complete(`Exportado "${record.name}.glb"`);
    progress.closeLater(500);
    showToast(`Exportado "${record.name}.glb"`);
  } catch (err) {
    progress.fail(`Error: ${err?.message || err}`);
    progress.closeLater(1200);
    showToast(`No se pudo exportar a .glb: ${err?.message || err}`, true);
  } finally {
    state.busy = false;
  }
}

export async function handleExportGltf() {
  if (!state.targetProjectId || state.busy) return;
  state.busy = true;
  const progress = openTransferProgress({
    title: 'Exportando modelo .gltf',
    label: 'Cargando datos del proyecto…',
    initialPct: 1,
  });
  try {
    const record = await getProject(state.targetProjectId);
    if (!record) throw new Error('Proyecto no encontrado.');
    progress.update({ pct: 8, label: `Exportando "${record.name}.gltf"…` });
    const { exportProjectToGltfBlob } = await loadProjectSerializer();
    const blob = await exportProjectToGltfBlob(record, {
      onProgress: (r, msg, d, t) => progress.update({ pct: 8 + r * 86, label: msg, doneBytes: d, totalBytes: t }),
    });
    progress.update({ pct: 96, label: `Guardando "${record.name}.gltf"…`, doneBytes: blob.size, totalBytes: blob.size });
    downloadBlob(blob, `${sanitizeFileName(record.name)}.gltf`);
    closeAllModals();
    progress.complete(`Exportado "${record.name}.gltf"`);
    progress.closeLater(500);
    showToast(`Exportado "${record.name}.gltf"`);
  } catch (err) {
    progress.fail(`Error: ${err?.message || err}`);
    progress.closeLater(1200);
    showToast(`No se pudo exportar a .gltf: ${err?.message || err}`, true);
  } finally {
    state.busy = false;
  }
}

export function updateDeleteCodeValidation() {
  const required = state.deleteRequiredCode || '';
  const needsCode =
    state.deleteMode === 'folder' && state.deleteFolderAction === 'all' && Boolean(required);
  if (!needsCode) {
    if (ui.btnConfirmDelete) ui.btnConfirmDelete.disabled = false;
    if (ui.deleteCodeHint) ui.deleteCodeHint.hidden = true;
    return true;
  }
  const typed = String(ui.deleteCodeInput?.value || '').replace(/\D+/g, '').slice(0, 4);
  if (ui.deleteCodeInput && ui.deleteCodeInput.value !== typed) {
    ui.deleteCodeInput.value = typed;
  }
  const matches = typed === required;
  if (ui.btnConfirmDelete) ui.btnConfirmDelete.disabled = !matches;
  if (ui.deleteCodeHint) ui.deleteCodeHint.hidden = typed.length < 4 || matches;
  return matches;
}

export function setDeleteFolderAction(mode = 'keep') {
  const next = mode === 'all' ? 'all' : 'keep';
  state.deleteFolderAction = next;

  const folder = state.targetFolderId ? getFolderById(state.targetFolderId, state.hubStore) : null;
  const parentFolder = folder?.parentId ? getFolderById(folder.parentId, state.hubStore) : null;
  const parentLabel = parentFolder ? `"${parentFolder.name}"` : 'Proyectos';
  const treeCount = folder ? getProjectsInFolderTree(folder.id).length : 0;
  const childFolderCount = folder ? getDescendantFolderIds(folder.id, state.hubStore).length : 0;
  const hasContents = treeCount > 0 || childFolderCount > 0;

  if (ui.btnDeleteModeKeep) {
    ui.btnDeleteModeKeep.classList.toggle('is-active', next === 'keep');
    ui.btnDeleteModeKeep.setAttribute('aria-checked', next === 'keep' ? 'true' : 'false');
  }
  if (ui.btnDeleteModeAll) {
    ui.btnDeleteModeAll.classList.toggle('is-active', next === 'all');
    ui.btnDeleteModeAll.setAttribute('aria-checked', next === 'all' ? 'true' : 'false');
  }

  if (next === 'keep') {
    if (ui.deleteWarningText) {
      ui.deleteWarningText.textContent = hasContents
        ? `Se quitará solo la carpeta. Sus proyectos y subcarpetas pasarán a ${parentLabel} sin borrarse.`
        : 'Esta acción eliminará la carpeta vacía del gestor y de tu carpeta vinculada.';
    }
    if (ui.deleteCodeGate) ui.deleteCodeGate.hidden = true;
    if (ui.deleteCodeInput) ui.deleteCodeInput.value = '';
    if (ui.deleteCodeHint) ui.deleteCodeHint.hidden = true;
    if (ui.btnConfirmDelete) {
      ui.btnConfirmDelete.textContent = hasContents ? 'Quitar carpeta y conservar' : 'Eliminar carpeta';
      ui.btnConfirmDelete.classList.toggle('is-keep-action', hasContents);
      ui.btnConfirmDelete.disabled = false;
    }
  } else {
    if (ui.deleteWarningText) {
      const parts = [];
      if (treeCount > 0) parts.push(`${treeCount} ${treeCount === 1 ? 'proyecto' : 'proyectos'}`);
      if (childFolderCount > 0) {
        parts.push(`${childFolderCount} ${childFolderCount === 1 ? 'subcarpeta' : 'subcarpetas'}`);
      }
      ui.deleteWarningText.textContent =
        parts.length > 0
          ? `Atención: se eliminarán de forma permanente la carpeta y ${parts.join(' y ')} que lleva dentro.`
          : 'Esta acción eliminará la carpeta vacía del gestor y de tu carpeta vinculada.';
    }
    if (ui.deleteCodeGate) ui.deleteCodeGate.hidden = !hasContents;
    if (ui.deleteCodeDisplay) ui.deleteCodeDisplay.textContent = state.deleteRequiredCode || '0000';
    if (ui.btnConfirmDelete) {
      ui.btnConfirmDelete.textContent = hasContents ? 'Eliminar carpeta y todo' : 'Eliminar carpeta';
      ui.btnConfirmDelete.classList.remove('is-keep-action');
    }
    updateDeleteCodeValidation();
    if (hasContents) {
      setTimeout(() => ui.deleteCodeInput?.focus(), 40);
    }
  }
}

export function openDeleteModal(project) {
  state.deleteMode = 'project';
  state.deleteFolderAction = 'keep';
  state.deleteRequiredCode = '';
  state.deleteBatchIds = [];
  state.targetFolderId = null;
  state.targetProjectId = project.id;
  if (ui.modalDeleteTitle) ui.modalDeleteTitle.textContent = 'Eliminar proyecto';
  if (ui.deleteName) ui.deleteName.textContent = project.name || 'Proyecto sin título';
  if (ui.deleteMeta) ui.deleteMeta.textContent = buildCardMetaText(project);
  if (ui.deleteFolderMode) ui.deleteFolderMode.hidden = true;
  if (ui.deleteWarningText) {
    ui.deleteWarningText.textContent =
      'Esta acción eliminará el proyecto y su escena guardada en este navegador de forma permanente.';
  }
  if (ui.deleteFolderIcon) {
    ui.deleteFolderIcon.hidden = true;
    ui.deleteFolderIcon.innerHTML = '';
  }
  if (ui.deleteCodeGate) ui.deleteCodeGate.hidden = true;
  if (ui.deleteCodeInput) ui.deleteCodeInput.value = '';
  if (ui.deleteCodeHint) ui.deleteCodeHint.hidden = true;
  if (ui.btnConfirmDelete) {
    ui.btnConfirmDelete.textContent = 'Eliminar';
    ui.btnConfirmDelete.classList.remove('is-keep-action');
    ui.btnConfirmDelete.disabled = false;
  }
  if (ui.deleteThumb) {
    const src = typeof project.thumbnail === 'string' ? project.thumbnail.trim() : '';
    if (/^(data:image\/|blob:|https?:|\.\/)/i.test(src)) {
      ui.deleteThumb.onerror = () => {
        ui.deleteThumb.removeAttribute('src');
        ui.deleteThumb.hidden = true;
      };
      ui.deleteThumb.src = src;
      ui.deleteThumb.hidden = false;
    } else {
      ui.deleteThumb.removeAttribute('src');
      ui.deleteThumb.hidden = true;
    }
  }
  openModal(ui.modalDelete);
}

export function openDeleteSelectedModal() {
  const ids = Array.from(state.selectedProjectIds);
  if (!ids.length) return;
  const count = ids.length;
  state.deleteMode = 'batch';
  state.deleteFolderAction = 'keep';
  state.deleteRequiredCode = '';
  state.deleteBatchIds = ids;
  state.targetProjectId = null;
  state.targetFolderId = null;

  if (ui.modalDeleteTitle) ui.modalDeleteTitle.textContent = 'Eliminar proyectos';
  if (ui.deleteThumb) {
    ui.deleteThumb.removeAttribute('src');
    ui.deleteThumb.hidden = true;
  }
  if (ui.deleteFolderIcon) {
    ui.deleteFolderIcon.innerHTML = '';
    ui.deleteFolderIcon.style.color = '';
    ui.deleteFolderIcon.appendChild(
      createSvgIcon([
        { tag: 'polyline', attrs: { points: '3 6 5 6 21 6' } },
        { tag: 'path', attrs: { d: 'M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2' } },
      ])
    );
    ui.deleteFolderIcon.hidden = false;
  }
  if (ui.deleteName) {
    ui.deleteName.textContent =
      count === 1 ? '1 proyecto seleccionado' : `${count} proyectos seleccionados`;
  }
  if (ui.deleteMeta) {
    let totalBytes = 0;
    for (const p of state.projects) {
      if (state.selectedProjectIds.has(p.id)) totalBytes += Number(p.sizeBytes) || 0;
    }
    const mb = totalBytes > 0 ? `${(totalBytes / (1024 * 1024)).toFixed(2)} MB` : '0 MB';
    ui.deleteMeta.textContent = `Selección múltiple · ${mb}`;
  }
  if (ui.deleteFolderMode) ui.deleteFolderMode.hidden = true;
  if (ui.deleteCodeGate) ui.deleteCodeGate.hidden = true;
  if (ui.deleteCodeInput) ui.deleteCodeInput.value = '';
  if (ui.deleteCodeHint) ui.deleteCodeHint.hidden = true;
  if (ui.deleteWarningText) {
    ui.deleteWarningText.textContent =
      `Esta acción eliminará ${count === 1 ? 'el proyecto seleccionado' : `los ${count} proyectos seleccionados`} de forma permanente.`;
  }
  if (ui.btnConfirmDelete) {
    ui.btnConfirmDelete.textContent = count === 1 ? 'Eliminar proyecto' : `Eliminar ${count} proyectos`;
    ui.btnConfirmDelete.classList.remove('is-keep-action');
    ui.btnConfirmDelete.disabled = false;
  }
  openModal(ui.modalDelete);
}

export function openDeleteFolderModal(folder) {
  if (!folder) return;
  const inside = getProjectsInFolderTree(folder.id);
  const count = inside.length;
  const childCount = getDescendantFolderIds(folder.id, state.hubStore).length;
  const hasContents = count > 0 || childCount > 0;

  state.deleteMode = 'folder';
  state.deleteBatchIds = [];
  state.targetProjectId = null;
  state.targetFolderId = folder.id;
  state.deleteRequiredCode = hasContents ? generateDeleteCode() : '';

  if (ui.modalDeleteTitle) ui.modalDeleteTitle.textContent = 'Eliminar carpeta';
  if (ui.deleteThumb) {
    ui.deleteThumb.removeAttribute('src');
    ui.deleteThumb.hidden = true;
  }
  if (ui.deleteFolderIcon) {
    ui.deleteFolderIcon.innerHTML = '';
    ui.deleteFolderIcon.style.color = folder.color || '';
    if (folder.customIconDataUrl && /^data:image\//i.test(folder.customIconDataUrl)) {
      const img = document.createElement('img');
      img.src = folder.customIconDataUrl;
      img.alt = folder.name || 'Carpeta';
      img.className = 'folder-custom-img';
      ui.deleteFolderIcon.appendChild(img);
    } else {
      ui.deleteFolderIcon.appendChild(
        createSvgIcon(FOLDER_ICON_PATHS[folder.icon] || FOLDER_ICON_PATHS.folder)
      );
    }
    ui.deleteFolderIcon.hidden = false;
  }
  if (ui.deleteName) ui.deleteName.textContent = folder.name || 'Carpeta';
  if (ui.deleteMeta) {
    if (!hasContents) {
      ui.deleteMeta.textContent = 'Carpeta vacía';
    } else {
      const parts = [];
      if (childCount > 0) parts.push(childCount === 1 ? '1 subcarpeta' : `${childCount} subcarpetas`);
      if (count > 0) parts.push(count === 1 ? '1 proyecto' : `${count} proyectos`);
      ui.deleteMeta.textContent = `${parts.join(' · ')} dentro`;
    }
  }
  if (ui.deleteFolderMode) ui.deleteFolderMode.hidden = !hasContents;
  if (ui.deleteCodeInput) ui.deleteCodeInput.value = '';
  if (ui.deleteCodeHint) ui.deleteCodeHint.hidden = true;
  setDeleteFolderAction('keep');

  openModal(ui.modalDelete);
}

export async function handleConfirmDelete() {
  if (state.busy) return;

  if (state.deleteMode === 'batch') {
    const ids = state.deleteBatchIds.slice();
    if (!ids.length) return;
    const progress =
      ids.length >= 2
        ? openTransferProgress({
            title: 'Eliminando proyectos',
            label: `Preparando ${ids.length} proyectos…`,
            initialPct: 1,
            note: 'Borrando escenas seleccionadas…',
          })
        : null;
    state.busy = true;
    try {
      for (let i = 0; i < ids.length; i++) {
        const pid = ids[i];
        progress?.update({
          pct: Math.round(((i + 1) / ids.length) * 95),
          label: `Eliminando ${i + 1} de ${ids.length}…`,
        });
        await deleteProject(pid).catch(() => null);
      }
      state.selectedProjectIds.clear();
      state.selectMode = false;
      closeAllModals();
      progress?.complete(`Eliminados ${ids.length} proyectos`);
      progress?.closeLater(450);
      await refreshProjects();
      showToast(
        ids.length === 1
          ? 'Proyecto eliminado'
          : `${ids.length} proyectos eliminados`
      );
    } catch (err) {
      progress?.fail(`Error: ${err?.message || err}`);
      progress?.closeLater(1200);
      showToast(`No se pudieron eliminar los proyectos: ${err?.message || err}`, true);
    } finally {
      state.busy = false;
    }
    return;
  }

  if (state.deleteMode === 'folder') {
    if (!state.targetFolderId) return;
    const folder = getFolderById(state.targetFolderId, state.hubStore);
    if (!folder) return;
    const keepContents = state.deleteFolderAction === 'keep';
    if (!keepContents && state.deleteRequiredCode && !updateDeleteCodeValidation()) {
      ui.deleteCodeInput?.focus();
      return;
    }
    state.busy = true;
    try {
      const folderName = folder.name || 'Carpeta';
      const parentId = folder.parentId || null;
      const folderRelPath = getFolderRelativeDevicePath(folder.id, state.hubStore);
      const parentRelPath = parentId ? getFolderRelativeDevicePath(parentId, state.hubStore) : '';
      const descendantSet = new Set(getDescendantFolderIds(folder.id, state.hubStore));

      if (keepContents) {
        const directProjIds = getProjectsInFolder(folder.id).map((p) => p.id);
        for (const pid of directProjIds) {
          if (folderRelPath !== parentRelPath) {
            await moveProjectFileBetweenSubfolders(pid, folderRelPath, parentRelPath).catch(() => null);
          }
        }
        const directChildren = getChildFolders(folder.id, state.hubStore);
        for (const child of directChildren) {
          const oldChildPath = getFolderRelativeDevicePath(child.id, state.hubStore);
          const nextChildPath = parentRelPath
            ? `${parentRelPath}/${child.deviceName || child.name}`
            : child.deviceName || child.name;
          if (oldChildPath && nextChildPath && oldChildPath !== nextChildPath) {
            await renameProjectSubfolder(oldChildPath, nextChildPath).catch(() => null);
          }
        }
        const res = removeFolderRecord(folder.id, undefined, { keepContents: true });
        if (folderRelPath) {
          await removeProjectSubfolder(folderRelPath).catch(() => null);
        }
        if (state.currentFolderId === folder.id) {
          state.currentFolderId = parentId;
        }
        reloadHubStore();
        closeAllModals();
        await refreshProjects();
        const keptTotal = (res.keptProjectIds?.length || 0) + (res.keptChildFolderIds?.length || 0);
        showToast(
          keptTotal > 0
            ? `Carpeta "${folderName}" quitada; su contenido quedó a salvo`
            : `Carpeta "${folderName}" eliminada`
        );
      } else {
        const mappedIds = getFolderTreeProjectIds(folder.id, state.hubStore);
        const visibleIds = getProjectsInFolderTree(folder.id).map((p) => p.id);
        const allIds = Array.from(new Set([...visibleIds, ...mappedIds]));
        const progress =
          allIds.length >= 2
            ? openTransferProgress({
                title: 'Eliminando carpeta',
                label: `Eliminando "${folderName}"…`,
                initialPct: 1,
                note: 'Borrando proyectos incluidos…',
              })
            : null;

        for (let i = 0; i < allIds.length; i++) {
          progress?.update({
            pct: Math.round(((i + 1) / allIds.length) * 92),
            label: `Eliminando ${i + 1} de ${allIds.length}…`,
          });
          await deleteProject(allIds[i]).catch(() => null);
        }

        removeFolderRecord(folder.id, undefined, { keepContents: false });
        if (folderRelPath) {
          await removeProjectSubfolder(folderRelPath).catch(() => null);
        }
        if (state.currentFolderId === folder.id || descendantSet.has(state.currentFolderId)) {
          state.currentFolderId = parentId;
        }
        reloadHubStore();
        closeAllModals();
        progress?.complete(`Carpeta "${folderName}" eliminada`);
        progress?.closeLater(450);
        await refreshProjects();
        showToast(
          allIds.length > 0
            ? `Eliminada "${folderName}" y ${allIds.length} ${allIds.length === 1 ? 'proyecto' : 'proyectos'}`
            : `Carpeta "${folderName}" eliminada`
        );
      }
    } catch (err) {
      showToast(`No se pudo eliminar la carpeta: ${err?.message || err}`, true);
    } finally {
      state.busy = false;
    }
    return;
  }

  if (!state.targetProjectId) return;
  state.busy = true;
  try {
    const target = state.projects.find((p) => p.id === state.targetProjectId);
    let deviceFail = null;
    await deleteProject(state.targetProjectId, {
      onDeviceResult: (res) => {
        if (res && !res.ok && !res.skipped) deviceFail = res.error || 'error desconocido';
      },
    });
    closeAllModals();
    await refreshProjects();
    if (deviceFail) {
      showToast(`Se quitó de Made, pero no se pudo borrar el archivo de tu carpeta: ${deviceFail}`, true);
    } else {
      showToast(target ? `Eliminado "${target.name}"` : 'Proyecto eliminado');
    }
  } catch (err) {
    showToast(`No se pudo eliminar: ${err?.message || err}`, true);
  } finally {
    state.busy = false;
  }
}

hubActions.openRenameModal = openRenameModal;
hubActions.openExportModal = openExportModal;
hubActions.openMoveProjectModal = openMoveProjectModal;
hubActions.openMoveFolderModal = openMoveFolderModal;
hubActions.openMoveSelectedModal = openMoveSelectedModal;
hubActions.openDeleteModal = openDeleteModal;
hubActions.openDeleteSelectedModal = openDeleteSelectedModal;
hubActions.duplicateProject = handleDuplicateProject;
hubActions.openCreateFolderModal = openCreateFolderModal;
hubActions.openEditFolderModal = openEditFolderModal;
hubActions.openDeleteFolderModal = openDeleteFolderModal;
hubActions.duplicateFolder = handleDuplicateFolder;
hubActions.openNewProjectModal = openNewProjectModal;

