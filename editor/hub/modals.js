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
  getFolderProjectIds,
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
  buildCardMetaText,
} from './state.js';
import { refreshProjects } from './cards.js';
import { openTransferProgress } from '../ui/transferProgress.js';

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

export function openNewProjectModal() {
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

  if (ui.templateGrid) {
    ui.templateGrid.hidden = false;
    for (const btn of ui.templateGrid.querySelectorAll('.template-option')) {
      btn.classList.toggle('is-active', btn.dataset.template === 'cube');
    }
  }
  setNewProjectBtnBusy(false);
  void loadProjectSerializer().catch(() => null);
  openModal(ui.modalNew);
  setTimeout(() => ui.newName?.focus(), 30);
}

export async function handleCreateNewProject(e) {
  e?.preventDefault?.();
  if (state.busy) return;
  state.busy = true;
  setNewProjectBtnBusy(true);
  try {
    const customName = ui.newName?.value.trim() || '';
    const openNow = ui.newOpenNow ? ui.newOpenNow.checked : true;
    const template = state.selectedTemplate || 'cube';
    const targetFolderId = state.currentFolderId || null;
    const targetFolder = targetFolderId ? getFolderById(targetFolderId, state.hubStore) : null;
    const {
      createBlankProjectSceneData,
      renderThumbnailFromSceneData,
    } = await loadProjectSerializer();
    const sceneData = createBlankProjectSceneData(template);
    const objectCount = (sceneData.nodes || []).length;
    const clipCount = (sceneData.clips || []).length;
    const thumbnail = await Promise.resolve(renderThumbnailFromSceneData(sceneData)).catch(() => null);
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
      void moveProjectFileBetweenSubfolders(created.id, '', targetFolder.deviceName).catch(() => null);
    }

    closeAllModals();
    if (openNow) {
      try {
        await openProjectInStudio(created.id);
        return;
      } catch (navErr) {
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
      void moveProjectFileBetweenSubfolders(copy.id, '', origFolder.deviceName).catch(() => null);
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
      const updated = updateFolderRecord(state.targetFolderId, {
        name: rawName,
        icon: state.folderDraftIcon,
        color: state.folderDraftColor,
        customIconDataUrl: state.folderDraftCustomIcon || null,
      });
      if (updated) {
        if (updated.prev.deviceName !== updated.folder.deviceName) {
          await renameProjectSubfolder(updated.prev.deviceName, updated.folder.deviceName).catch(() => null);
        } else {
          await ensureProjectSubfolder(updated.folder.deviceName).catch(() => null);
        }
        reloadHubStore();
        closeAllModals();
        await refreshProjects();
        showToast(`Carpeta "${updated.folder.name}" actualizada`);
      } else {
        closeAllModals();
      }
    } else {
      const { folder } = createFolderRecord({
        name: rawName,
        icon: state.folderDraftIcon,
        color: state.folderDraftColor,
        customIconDataUrl: state.folderDraftCustomIcon || null,
      });
      await ensureProjectSubfolder(folder.deviceName).catch(() => null);
      reloadHubStore();
      closeAllModals();
      await refreshProjects();
      showToast(`Carpeta "${folder.name}" creada`);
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
  try {
    const insideIds = getProjectsInFolder(source.id).map((p) => p.id);
    const { folder: copyFolder } = createFolderRecord({
      name: `${source.name} (copia)`,
      icon: source.icon,
      color: source.color,
      customIconDataUrl: source.customIconDataUrl || null,
    });
    await ensureProjectSubfolder(copyFolder.deviceName).catch(() => null);

    let copiedCount = 0;
    for (const pid of insideIds) {
      try {
        const dup = await duplicateProject(pid);
        assignProjectToFolder(dup.id, copyFolder.id);
        await moveProjectFileBetweenSubfolders(dup.id, '', copyFolder.deviceName).catch(() => null);
        copiedCount++;
      } catch (_) {}
    }

    reloadHubStore();
    await refreshProjects();
    showToast(
      copiedCount > 0
        ? `Carpeta duplicada: "${copyFolder.name}" (${copiedCount} proyecto${copiedCount === 1 ? '' : 's'})`
        : `Carpeta duplicada: "${copyFolder.name}"`
    );
  } catch (err) {
    showToast(`No se pudo copiar la carpeta: ${err?.message || err}`, true);
  } finally {
    state.busy = false;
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
  if (!required || state.deleteMode !== 'folder') {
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

export function openDeleteModal(project) {
  state.deleteMode = 'project';
  state.deleteRequiredCode = '';
  state.targetFolderId = null;
  state.targetProjectId = project.id;
  if (ui.modalDeleteTitle) ui.modalDeleteTitle.textContent = 'Eliminar proyecto';
  if (ui.deleteName) ui.deleteName.textContent = project.name || 'Proyecto sin título';
  if (ui.deleteMeta) ui.deleteMeta.textContent = buildCardMetaText(project);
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

export function openDeleteFolderModal(folder) {
  if (!folder) return;
  const inside = getProjectsInFolder(folder.id);
  const count = inside.length;

  state.deleteMode = 'folder';
  state.targetProjectId = null;
  state.targetFolderId = folder.id;
  state.deleteRequiredCode = count > 0 ? generateDeleteCode() : '';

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
    ui.deleteMeta.textContent =
      count === 0 ? 'Carpeta vacía' : count === 1 ? '1 proyecto dentro' : `${count} proyectos dentro`;
  }
  if (ui.deleteWarningText) {
    ui.deleteWarningText.textContent =
      count > 0
        ? `Atención: esta carpeta contiene ${count} ${count === 1 ? 'proyecto' : 'proyectos'}. Si la eliminas, se borrarán todos los proyectos que lleva dentro de forma permanente.`
        : 'Esta acción eliminará la carpeta vacía del gestor y de tu carpeta vinculada.';
  }
  if (ui.deleteCodeGate) ui.deleteCodeGate.hidden = count === 0;
  if (ui.deleteCodeDisplay) ui.deleteCodeDisplay.textContent = state.deleteRequiredCode || '0000';
  if (ui.deleteCodeInput) ui.deleteCodeInput.value = '';
  if (ui.deleteCodeHint) ui.deleteCodeHint.hidden = true;
  if (ui.btnConfirmDelete) {
    ui.btnConfirmDelete.textContent = count > 0 ? 'Eliminar carpeta y proyectos' : 'Eliminar carpeta';
    ui.btnConfirmDelete.disabled = count > 0;
  }

  openModal(ui.modalDelete);
  if (count > 0) {
    setTimeout(() => ui.deleteCodeInput?.focus(), 40);
  }
}

export async function handleConfirmDelete() {
  if (state.busy) return;

  if (state.deleteMode === 'folder') {
    if (!state.targetFolderId) return;
    if (state.deleteRequiredCode && !updateDeleteCodeValidation()) {
      ui.deleteCodeInput?.focus();
      return;
    }
    state.busy = true;
    try {
      const folder = getFolderById(state.targetFolderId, state.hubStore);
      const folderName = folder?.name || 'Carpeta';
      const deviceName = folder?.deviceName || '';
      const mappedIds = getFolderProjectIds(state.targetFolderId, state.hubStore);
      const visibleIds = getProjectsInFolder(state.targetFolderId).map((p) => p.id);
      const allIds = Array.from(new Set([...visibleIds, ...mappedIds]));

      for (const pid of allIds) {
        await deleteProject(pid).catch(() => null);
      }

      removeFolderRecord(state.targetFolderId);
      if (deviceName) {
        await removeProjectSubfolder(deviceName).catch(() => null);
      }
      if (state.currentFolderId === state.targetFolderId) {
        state.currentFolderId = null;
      }
      reloadHubStore();
      closeAllModals();
      await refreshProjects();
      showToast(
        allIds.length > 0
          ? `Eliminada "${folderName}" y ${allIds.length} ${allIds.length === 1 ? 'proyecto' : 'proyectos'}`
          : `Carpeta "${folderName}" eliminada`
      );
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
hubActions.openDeleteModal = openDeleteModal;
hubActions.duplicateProject = handleDuplicateProject;
hubActions.openCreateFolderModal = openCreateFolderModal;
hubActions.openEditFolderModal = openEditFolderModal;
hubActions.openDeleteFolderModal = openDeleteFolderModal;
hubActions.duplicateFolder = handleDuplicateFolder;
hubActions.openNewProjectModal = openNewProjectModal;

