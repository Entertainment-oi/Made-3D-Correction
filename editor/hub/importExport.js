import {
  saveProject,
  createProject,
  generateProjectId,
} from '../projectStorage.js';
import { moveProjectFileBetweenSubfolders } from '../deviceStorage.js';
import { assignProjectToFolder, getFolderById } from './folders.js';
let _serializerPromise = null;
function loadProjectSerializer() {
  if (!_serializerPromise) {
    _serializerPromise = import('../projectSerializer.js').catch((err) => {
      _serializerPromise = null;
      throw err;
    });
  }
  return _serializerPromise;
}
import { ui, state, reloadHubStore, showToast } from './state.js';
import { refreshProjects } from './cards.js';
import { setFileImportBusy } from '../ui/pwa.js';
import { openTransferProgress, yieldToUI } from '../ui/transferProgress.js';

function assignImportedProjectToActiveFolder(saved) {
  const activeFid = state.currentFolderId || null;
  if (!activeFid || !saved?.id) return;
  const folder = getFolderById(activeFid, state.hubStore);
  if (!folder) return;
  assignProjectToFolder(saved.id, folder.id);
  reloadHubStore();
  void moveProjectFileBetweenSubfolders(saved.id, '', folder.deviceName).catch(() => null);
}

async function readTextFileWithProgress(file, onProgress) {
  const total = Number(file?.size) || 0;
  if (total > 2 * 1024 * 1024 && typeof file.stream === 'function') {
    const reader = file.stream().getReader();
    const decoder = new TextDecoder('utf-8');
    const chunks = [];
    let got = 0;
    const now = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
    let lastYield = now();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(decoder.decode(value, { stream: true }));
      got += value.byteLength;
      const t = now();
      if (t - lastYield >= 40 || got >= total) {
        onProgress?.(got / total, `Leyendo ${file.name}…`, got, total);
        if (got < total) {
          await yieldToUI();
          lastYield = now();
        }
      }
    }
    chunks.push(decoder.decode());
    return chunks.join('');
  }
  const text = await file.text();
  onProgress?.(1, `Leyendo ${file?.name || 'archivo'}…`, total, total);
  return text;
}

export async function importMade3dFile(file, { onProgress = null } = {}) {
  const report = (r, label, d, t) => {
    if (typeof onProgress === 'function') onProgress(Math.max(0, Math.min(1, r)), label, d, t);
  };
  const text = await readTextFileWithProgress(file, (r, msg, d, t) => report(r * 0.48, msg, d, t));
  report(0.52, `Analizando ${file.name}…`);
  await yieldToUI();

  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (_) {
    throw new Error(`El archivo "${file.name}" no es un JSON válido o está incompleto.`);
  }

  const p = parsed?.project || parsed;
  const sceneData = p?.sceneData || (parsed?.nodes ? parsed : null);
  if (!sceneData || typeof sceneData !== 'object') {
    throw new Error(`"${file.name}" no contiene datos válidos de un proyecto Made3D.`);
  }

  const fallbackName = file.name.replace(/\.(made3d|json)$/i, '') || 'Proyecto importado';
  const name = String(p?.name || fallbackName).trim() || fallbackName;
  const objectCount = Math.max(0, Number(p?.objectCount) || (sceneData.nodes || []).length);
  const clipCount = Math.max(0, Number(p?.clipCount) || (sceneData.clips || []).length);
  let thumbnail = p?.thumbnail || null;
  if (!thumbnail) {
    report(0.7, 'Generando vista previa…');
    const { renderThumbnailFromSceneData } = await loadProjectSerializer();
    thumbnail = await renderThumbnailFromSceneData(sceneData, { timeoutMs: 10000 }).catch(() => null);
  }

  report(0.86, `Guardando "${name}"…`);
  await yieldToUI();
  const saved = await saveProject({
    id: generateProjectId(),
    name,
    createdAt: Number(p?.createdAt) || Date.now(),
    updatedAt: Date.now(),
    thumbnail,
    objectCount,
    clipCount,
    template: p?.template || null,
    sceneData,
  });
  report(1, `Proyecto "${name}" importado`);
  return saved;
}

export async function handleImportFiles(fileList) {
  const files = Array.from(fileList || []);
  if (!files.length || state.busy) return;

  state.busy = true;
  setFileImportBusy(true);
  const progress = openTransferProgress({
    title: 'Importando proyecto / modelo',
    label: 'Preparando archivos…',
    initialPct: 1,
    note: 'Los modelos muy pesados pueden tardar unos segundos. No cierres la app.',
  });

  try {
    const projectFiles = files.filter((f) => /\.(made3d|json)$/i.test(f.name));
    const assetFiles = files.filter((f) => !/\.(made3d|json)$/i.test(f.name));

    let importedCount = 0;
    let lastImported = null;

    const totalTasks =
      projectFiles.length +
      (assetFiles.length > 0
        ? assetFiles.some((f) => /\.(gltf|obj|proj)$/i.test(f.name))
          ? 1
          : Math.max(1, assetFiles.filter((f) => /\.(glb|fbx|zip|drc|prisma|prisma3d)$/i.test(f.name)).length)
        : 0);
    let taskIdx = 0;
    const mapTask = (idx) => {
      const start = 1 + (idx / Math.max(1, totalTasks)) * 96;
      const end = 1 + ((idx + 1) / Math.max(1, totalTasks)) * 96;
      return (r, msg, d, t) => {
        progress.update({
          pct: start + Math.max(0, Math.min(1, r)) * (end - start),
          label: msg,
          doneBytes: d,
          totalBytes: t,
        });
      };
    };

    for (const pf of projectFiles) {
      lastImported = await importMade3dFile(pf, { onProgress: mapTask(taskIdx++) });
      assignImportedProjectToActiveFolder(lastImported);
      importedCount++;
    }

    if (assetFiles.length > 0) {
      const { buildProjectFromModelFiles } = await loadProjectSerializer();
      const hasSplitScene = assetFiles.some((f) => /\.(gltf|obj|proj)$/i.test(f.name));
      const standaloneModels = assetFiles.filter((f) => /\.(glb|fbx|zip|drc|prisma|prisma3d)$/i.test(f.name));

      if (!hasSplitScene && standaloneModels.length > 1) {
        for (const modelFile of standaloneModels) {
          const cb = mapTask(taskIdx++);
          const built = await buildProjectFromModelFiles([modelFile], {
            onProgress: (r, msg, d, t) => cb(r * 0.9, msg, d, t),
          });
          cb(0.94, `Guardando "${built.name}"…`);
          lastImported = await createProject(built);
          assignImportedProjectToActiveFolder(lastImported);
          cb(1, `Listo: ${built.name}`);
          importedCount++;
        }
      } else {
        const cb = mapTask(taskIdx++);
        const built = await buildProjectFromModelFiles(assetFiles, {
          onProgress: (r, msg, d, t) => cb(r * 0.9, msg, d, t),
        });
        cb(0.94, `Guardando "${built.name}"…`);
        lastImported = await createProject(built);
        assignImportedProjectToActiveFolder(lastImported);
        cb(1, `Listo: ${built.name}`);
        importedCount++;
      }
    }

    progress.update({ pct: 98, label: 'Actualizando lista de proyectos…' });
    await refreshProjects();
    if (importedCount === 1 && lastImported) {
      progress.complete(`Importado: "${lastImported.name}"`);
      progress.closeLater(420);
      showToast(`Proyecto importado: "${lastImported.name}"`);
    } else if (importedCount > 1) {
      progress.complete(`${importedCount} proyectos importados`);
      progress.closeLater(420);
      showToast(`${importedCount} proyectos importados correctamente`);
    } else {
      progress.close();
      showToast('No se encontraron modelos o proyectos compatibles.', true);
    }
  } catch (err) {
    progress.fail(`Error: ${err?.message || err}`);
    progress.closeLater(1400);
    showToast(`Error al importar: ${err?.message || err}`, true);
  } finally {
    state.busy = false;
    setFileImportBusy(false);
    if (ui.importInput) ui.importInput.value = '';
  }
}
