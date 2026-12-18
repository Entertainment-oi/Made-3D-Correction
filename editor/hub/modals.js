import {
  getProject,
  createProject,
  renameProject,
  duplicateProject,
  deleteProject,
} from '../projectStorage.js';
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
  showToast,
  openModal,
  closeAllModals,
  openProjectInStudio,
  sanitizeFileName,
  downloadBlob,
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
    ui.modalNewTitle.textContent = 'Nuevo proyecto';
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
    showToast(`Proyecto "${created.name}" creado`);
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
    const copy = await duplicateProject(id);
    await refreshProjects();
    showToast(`Proyecto duplicado: "${copy.name}"`);
  } catch (err) {
    showToast(`No se pudo duplicar: ${err?.message || err}`, true);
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

export function openDeleteModal(project) {
  state.targetProjectId = project.id;
  if (ui.deleteName) ui.deleteName.textContent = project.name || 'Proyecto sin título';
  if (ui.deleteMeta) ui.deleteMeta.textContent = buildCardMetaText(project);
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

export async function handleConfirmDelete() {
  if (!state.targetProjectId || state.busy) return;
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
