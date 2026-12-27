import {
  Mesh,
  StandardMaterial,
  Texture,
  autoScaleObject,
  computeBounds,
  loadGLTFLoader,
  loadOBJLoader,
  loadFBXLoader,
  loadDRACOLoader,
  loadPrismaLoader,
  loadZipLoader,
  loadKTX2Loader,
  loadGLTFExporter,
  loadOBJExporter,
  loadAnimation,
  autoChunkScene,
  autoInstanceScene,
  batchStaticScene,
} from '../made3d.module.js';
import {
  extractZipFilesRecursive,
  inspectArchiveFiles,
  isZipFileLike,
} from '../src/loaders/zipModelIndex.js';
import { dom, setStatus, downloadBlob } from './dom.js';
import { viewport, sceneStore, lighting, timeline } from './store.js';
import { history } from './history.js';
import { selectObject, focusOnObject } from './viewport.js';
import { syncSelectedUI, syncAppModeUI } from './inspectorUI.js';
import { registerUserObject, playAnimationClip, setNeutralLightingMode } from './sceneActions.js';
import {
  getAllSceneClips,
  getClipOwner,
  getClipKeyframeTimes,
  registerImportedClips,
  recordAutoKeyframeIfNeeded,
  setTimelineTime,
  syncAnimationUI,
  setTimelineCollapsed,
} from './animationController.js';
import { openMediaEditorModal } from './media/mediaModal.js';
import { ensureLazyPanel } from './ui/lazyPanels.js';
import {
  createImageMediaPlane,
  createVideoMediaPlane,
  updateImageMediaPlane,
  updateVideoMediaPlane,
  getMediaRuntime,
  syncAllVideoMediaFrames,
  requestVideoFilmstripThumbnails,
  readFileAsDataUrl,
  loadImageElement,
  loadVideoElement,
  restoreMediaNodeRuntime,
} from './media/videoRuntime.js';
import { getVideoMediaTotalEnd } from './media/videoSegments.js';
import { renderSourceToChromaCanvas } from './media/chromaKey.js';
import {
  isAudioFile,
  readFileAsArrayBuffer,
  arrayBufferToDataUrl,
  tryExtractAudioFromMediaFile,
  createAudioMediaNode,
} from './media/audioRuntime.js';
import { setFileImportBusy } from './ui/pwa.js';
import { openTransferProgress } from './ui/transferProgress.js';
import { inspectExportTextureStats, createMergedTexturesExportTarget } from './paint/exportMerge.js';
import {
  registerImportedTexture,
  ensureEditableMaterialForTarget,
  indexImportedModelMaterialsAndTextures,
} from './ui/inspector/materialLibrary.js';
import { estimateSceneStats, isMegaModel } from '../src/render/megaModel.js';

export function buildExportTarget() {
  const scope = dom.exportScope?.value;
  if (scope === 'selected') {
    if (!sceneStore.selected) {
      setStatus('Selecciona un objeto o luz para exportarlo.', true);
      return null;
    }
    return { target: sceneStore.selected, baseName: (sceneStore.selected.name || 'modelo').replace(/\s+/g, '_') };
  }
  const exportables = viewport.scene.getExportables({ recursive: false, onlyVisible: false });
  if (!sceneStore.userObjects.length || !exportables.length) {
    setStatus('No hay objetos exportables en la escena.', true);
    return null;
  }
  return { target: viewport.scene, baseName: 'escena_made3d' };
}

function collectExportableAnimations(target) {
  const all = getAllSceneClips();
  const out = [];
  for (const clip of all) {
    if (!clip) continue;
    if (target === viewport.scene) {
      if (clip.getKeyframeTimes().length > 0) out.push(clip);
      continue;
    }
    const owner = getClipOwner(clip);
    if (clip.targetsObject(target, owner)) {
      out.push(clip);
    }
  }
  return out;
}

function inspectExportCapabilities(target) {
  let hasMeshes = false;
  let hasLights = false;
  let hasRigging = false;
  let hasTextures = false;
  if (target && typeof target.traverse === 'function') {
    target.traverse((node) => {
      if (node.isLight && !node.isAmbientLight) {
        hasLights = true;
      }
      if (node.isSkinnedMesh || node.isBone || node.skeleton) {
        hasRigging = true;
      }
      if (node.isMesh) {
        hasMeshes = true;
        const mat = node.material;
        const hasMaps = Boolean(
          mat &&
            (mat.map ||
              mat.normalMap ||
              mat.roughnessMap ||
              mat.metalnessMap ||
              mat.aoMap ||
              mat.emissiveMap)
        );
        const hasColors = Boolean(node.geometry?.attributes?.color);
        const hasUV = Boolean(node.geometry?.attributes?.uv);
        if (hasMaps || hasColors || hasUV) hasTextures = true;
      }
    });
  }
  const clips = collectExportableAnimations(target);
  const texStats = inspectExportTextureStats(target);
  return { hasMeshes, hasLights, hasRigging, hasTextures, clips, texStats };
}

function promptExportOptions(kind) {
  const modal = dom.exportOptionsModal;
  if (!modal) {
    const info = buildExportTarget();
    if (!info) return Promise.resolve(null);
    return Promise.resolve({
      target: info.target,
      baseName: info.baseName,
      includeRigging: true,
      includeTextures: true,
      texMode: 'individual',
      optimizeMesh: kind === 'glb' || kind === 'gltf',
      compressDraco: false,
      animations: collectExportableAnimations(info.target),
    });
  }

  const baseObjects = sceneStore.userObjects || [];
  const objects = [...baseObjects];
  if (sceneStore.selected && !objects.includes(sceneStore.selected)) {
    objects.push(sceneStore.selected);
  }
  const supportsLights = kind === 'glb' || kind === 'gltf';
  if (supportsLights) {
    if (lighting.dirLight && !objects.includes(lighting.dirLight)) {
      objects.push(lighting.dirLight);
    }
    if (lighting.pointLight && !objects.includes(lighting.pointLight)) {
      objects.push(lighting.pointLight);
    }
  }
  const hasExportableScene = Boolean(
    sceneStore.userObjects.length &&
    viewport.scene.getExportables({ recursive: false, onlyVisible: false }).length
  );
  const supportsRigging = kind === 'glb' || kind === 'gltf' || kind === 'obj';
  const supportsAnimations = kind === 'glb' || kind === 'gltf';
  const supportsGltfOpt = kind === 'glb' || kind === 'gltf';

  if (dom.exportOptOptimize) dom.exportOptOptimize.checked = supportsGltfOpt;
  if (dom.exportOptDraco) dom.exportOptDraco.checked = false;

  if (dom.exportOptTitle) {
    dom.exportOptTitle.textContent = `Exportar a .${kind}`;
  }

  // Poblar selector de objeto específico
  if (dom.exportOptTarget) {
    dom.exportOptTarget.innerHTML = '';
    let defaultIdx = 0;
    objects.forEach((obj, idx) => {
      const opt = document.createElement('option');
      opt.value = String(idx);
      const isStageLight = obj === lighting.dirLight || obj === lighting.pointLight;
      const isUserObj = baseObjects.includes(obj);
      const baseLabel = obj.name || `Objeto ${idx + 1}`;
      opt.textContent = isStageLight && !isUserObj ? `${baseLabel} (Escenario)` : baseLabel;
      if (obj === sceneStore.selected) defaultIdx = idx;
      dom.exportOptTarget.appendChild(opt);
    });
    if (objects.length) {
      dom.exportOptTarget.value = String(defaultIdx);
    }
  }

  if (dom.exportOptScope) {
    const initScope =
      !hasExportableScene || (dom.exportScope?.value === 'selected' && sceneStore.selected)
        ? 'selected'
        : 'scene';
    dom.exportOptScope.value = initScope;
  }

  let clipCheckboxes = [];

  const resolveCurrentTarget = () => {
    const scope = dom.exportOptScope?.value === 'selected' ? 'selected' : 'scene';
    if (scope === 'selected') {
      const idx = Math.max(0, Math.min(objects.length - 1, Number(dom.exportOptTarget?.value) || 0));
      const obj = objects[idx] || sceneStore.selected;
      if (obj) {
        return { target: obj, baseName: (obj.name || 'modelo').replace(/\s+/g, '_') };
      }
    }
    return { target: viewport.scene, baseName: 'escena_made3d' };
  };

  const renderAnimChecklist = (clips) => {
    const listEl = dom.exportOptAnimList;
    if (!listEl) return;
    listEl.innerHTML = '';
    clipCheckboxes = [];
    if (dom.exportAnimDesc) {
      dom.exportAnimDesc.textContent = `Clips detectados (${clips.length}):`;
    }
    clips.forEach((clip) => {
      const owner = getClipOwner(clip);
      const kfCount = getClipKeyframeTimes(clip).length;
      const dur = clip.duration > 0 ? clip.duration.toFixed(1) : '0.0';

      const row = document.createElement('label');
      row.className = 'export-anim-item';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = true;
      clipCheckboxes.push({ cb, clip });

      const info = document.createElement('div');
      info.className = 'export-anim-item-info';
      const nameEl = document.createElement('span');
      nameEl.className = 'export-anim-item-name';
      nameEl.textContent = clip.name || 'Animación';
      const subEl = document.createElement('span');
      subEl.className = 'export-anim-item-sub';
      subEl.textContent = `${owner?.name || 'Escena'} · ${dur}s · ${kfCount} keyframes · ${clip.tracks.length} pistas`;

      info.append(nameEl, subEl);
      row.append(cb, info);
      listEl.appendChild(row);
    });
  };

  const syncModalToTarget = () => {
    const scope = dom.exportOptScope?.value === 'selected' ? 'selected' : 'scene';
    if (dom.exportOptTargetRow) {
      dom.exportOptTargetRow.hidden = scope !== 'selected';
    }
    const { target } = resolveCurrentTarget();
    const { hasMeshes, hasLights, hasRigging, hasTextures, clips, texStats } = inspectExportCapabilities(target);
    const lightOnly = hasLights && !hasMeshes;

    if (dom.rowExportOptRigging) {
      dom.rowExportOptRigging.hidden = !supportsRigging || lightOnly;
      const labelSpan = dom.rowExportOptRigging.querySelector('span');
      if (labelSpan) {
        labelSpan.textContent = hasRigging
          ? kind === 'obj'
            ? 'Rigging y pose actual'
            : 'Rigging y esqueleto'
          : 'Rigging y esqueleto (no detectado)';
      }
    }
    if (dom.exportOptRigging) {
      dom.exportOptRigging.checked = supportsRigging && hasRigging;
      dom.exportOptRigging.disabled = !supportsRigging || !hasRigging;
    }

    if (dom.rowExportOptTextures) {
      dom.rowExportOptTextures.hidden = false;
      const labelSpan = dom.rowExportOptTextures.querySelector('span');
      if (labelSpan) {
        labelSpan.textContent = lightOnly
          ? supportsLights
            ? 'Luz puntual/direccional (KHR_lights_punctual)'
            : 'Las luces solo se exportan en .glb o .gltf'
          : kind === 'mtl'
          ? 'Texturas y materiales (.mtl)'
          : hasTextures
          ? 'Texturas, pintura y UVs'
          : 'Texturas, pintura y UVs (color base)';
      }
    }
    if (dom.exportOptTextures) {
      dom.exportOptTextures.checked = lightOnly ? supportsLights : true;
      dom.exportOptTextures.disabled = kind === 'mtl' || lightOnly;
    }
    if (dom.exportOptTexIndividual) dom.exportOptTexIndividual.checked = true;
    if (dom.exportOptTexMerge) dom.exportOptTexMerge.checked = false;
    if (dom.exportOptTexModeRow) {
      dom.exportOptTexModeRow.hidden = !(
        kind !== 'mtl' &&
        !lightOnly &&
        Boolean(dom.exportOptTextures?.checked) &&
        Boolean(texStats?.hasMultipleTextures)
      );
    }

    if (dom.rowExportOptAnimations) {
      dom.rowExportOptAnimations.hidden = !supportsAnimations;
      const labelSpan = dom.rowExportOptAnimations.querySelector('span');
      if (labelSpan) {
        labelSpan.textContent = clips.length
          ? `Animaciones (${clips.length})`
          : 'Animaciones (no detectadas)';
      }
    }
    if (dom.exportOptAnimations) {
      dom.exportOptAnimations.checked = supportsAnimations && clips.length > 0;
      dom.exportOptAnimations.disabled = !supportsAnimations || clips.length === 0;
    }

    renderAnimChecklist(clips);
    if (dom.exportOptAnimWrap) {
      dom.exportOptAnimWrap.hidden = !(
        supportsAnimations &&
        clips.length > 0 &&
        dom.exportOptAnimations?.checked
      );
    }

    const canOptimizeGltf = supportsGltfOpt && hasMeshes;
    if (dom.exportOptOptimizeSection) {
      dom.exportOptOptimizeSection.hidden = !canOptimizeGltf;
    }
    if (dom.exportOptOptimize) {
      dom.exportOptOptimize.disabled = !canOptimizeGltf;
    }
    if (dom.exportOptDraco) {
      dom.exportOptDraco.disabled = !canOptimizeGltf;
    }
  };

  syncModalToTarget();
  modal.hidden = false;

  return new Promise((resolve) => {
    const cleanup = () => {
      modal.hidden = true;
      dom.exportOptScope?.removeEventListener('change', syncModalToTarget);
      dom.exportOptTarget?.removeEventListener('change', syncModalToTarget);
      dom.exportOptTextures?.removeEventListener('change', onTexturesToggle);
      dom.exportOptAnimations?.removeEventListener('change', onAnimToggle);
      dom.btnExportOptAnimAll?.removeEventListener('click', onAll);
      dom.btnExportOptAnimNone?.removeEventListener('click', onNone);
      dom.btnExportOptConfirm?.removeEventListener('click', onConfirm);
      dom.btnExportOptCancel?.removeEventListener('click', onCancel);
      dom.btnExportOptX?.removeEventListener('click', onCancel);
      modal.removeEventListener('click', onBackdrop);
    };
    const onTexturesToggle = () => {
      if (!dom.exportOptTexModeRow) return;
      const { target } = resolveCurrentTarget();
      const { hasMeshes, hasLights, texStats } = inspectExportCapabilities(target);
      const lightOnly = hasLights && !hasMeshes;
      dom.exportOptTexModeRow.hidden = !(
        kind !== 'mtl' &&
        !lightOnly &&
        Boolean(dom.exportOptTextures?.checked) &&
        Boolean(texStats?.hasMultipleTextures)
      );
    };
    const onAnimToggle = () => {
      if (dom.exportOptAnimWrap) {
        dom.exportOptAnimWrap.hidden = !(
          supportsAnimations &&
          clipCheckboxes.length > 0 &&
          dom.exportOptAnimations?.checked
        );
      }
    };
    const onAll = () => clipCheckboxes.forEach(({ cb }) => { cb.checked = true; });
    const onNone = () => clipCheckboxes.forEach(({ cb }) => { cb.checked = false; });
    const onConfirm = () => {
      const { target, baseName } = resolveCurrentTarget();
      if (dom.exportScope && dom.exportOptScope) {
        dom.exportScope.value = dom.exportOptScope.value;
      }
      const includeRigging = supportsRigging && Boolean(dom.exportOptRigging?.checked);
      const includeTextures = dom.exportOptTextures ? Boolean(dom.exportOptTextures.checked) : true;
      const texMode =
        includeTextures &&
        kind !== 'mtl' &&
        dom.exportOptTexModeRow &&
        !dom.exportOptTexModeRow.hidden &&
        dom.exportOptTexMerge?.checked
          ? 'merge'
          : 'individual';
      const includeAnimations = supportsAnimations && Boolean(dom.exportOptAnimations?.checked);
      const { hasMeshes } = inspectExportCapabilities(target);
      const canOptimizeGltf = supportsGltfOpt && hasMeshes;
      const optimizeMesh = canOptimizeGltf && Boolean(dom.exportOptOptimize?.checked);
      const compressDraco = canOptimizeGltf && Boolean(dom.exportOptDraco?.checked);
      const animations = includeAnimations
        ? clipCheckboxes.filter(({ cb }) => cb.checked).map(({ clip }) => clip)
        : [];
      cleanup();
      resolve({
        target,
        baseName,
        includeRigging,
        includeTextures,
        texMode,
        optimizeMesh,
        compressDraco,
        animations,
      });
    };
    const onCancel = () => {
      cleanup();
      resolve(null);
    };
    const onBackdrop = (e) => {
      if (e.target === modal) onCancel();
    };

    dom.exportOptScope?.addEventListener('change', syncModalToTarget);
    dom.exportOptTarget?.addEventListener('change', syncModalToTarget);
    dom.exportOptTextures?.addEventListener('change', onTexturesToggle);
    dom.exportOptAnimations?.addEventListener('change', onAnimToggle);
    dom.btnExportOptAnimAll?.addEventListener('click', onAll);
    dom.btnExportOptAnimNone?.addEventListener('click', onNone);
    dom.btnExportOptConfirm?.addEventListener('click', onConfirm);
    dom.btnExportOptCancel?.addEventListener('click', onCancel);
    dom.btnExportOptX?.addEventListener('click', onCancel);
    modal.addEventListener('click', onBackdrop);
  });
}

export async function exportSceneFormat(kind) {
  const exportables = viewport.scene.getExportables({ recursive: false, onlyVisible: false });
  const hasUserExportables = Boolean(sceneStore.userObjects.length && exportables.length);
  const supportsLights = kind === 'glb' || kind === 'gltf';
  const hasStageLight = Boolean(lighting.dirLight || lighting.pointLight);
  if (!hasUserExportables && !(supportsLights && hasStageLight)) {
    setStatus('No hay objetos exportables en la escena.', true);
    return;
  }

  if (!dom.exportOptionsModal) {
    await ensureLazyPanel('exportModal');
  }
  const options = await promptExportOptions(kind);
  if (!options) {
    setStatus('Exportación cancelada.');
    return;
  }

  const { target, baseName, includeRigging, includeTextures, texMode, optimizeMesh, compressDraco, animations } = options;
  if (target === viewport.scene && !hasUserExportables) {
    setStatus('No hay objetos en la escena; elige "Solo un objeto específico" para exportar el Sol.', true);
    return;
  }

  const caps = inspectExportCapabilities(target);
  if ((kind === 'obj' || kind === 'mtl') && !caps.hasMeshes) {
    setStatus('Las luces y el Sol solo se pueden exportar en .glb o .gltf (OBJ/MTL solo guarda mallas 3D).', true);
    return;
  }

  history._hooks.ensureRigWeightPaintRestored?.();
  let mergedExportBundle = null;
  const progress = openTransferProgress({
    title: `Exportando .${kind}`,
    label: 'Preparando escena…',
    initialPct: 1,
    note: 'Generando archivo 3D. No cierres la app.',
  });
  try {
    let exportTarget = target;
    let exportAnimations = animations;
    if (includeTextures && texMode === 'merge' && kind !== 'mtl' && caps.hasMeshes) {
      progress.update({ pct: 8, label: 'Fusionando texturas en un atlas…' });
      setStatus('Fusionando texturas en un único atlas para exportar...');
      mergedExportBundle = createMergedTexturesExportTarget(target, animations, { baseName });
      exportTarget = mergedExportBundle.target;
      exportAnimations = mergedExportBundle.animations;
    }

    if (kind === 'glb' || kind === 'gltf') {
      try {
        progress.update({ pct: 12, label: `Generando archivo .${kind}${compressDraco ? ' (Draco)' : ''}…` });
        setStatus(`Generando archivo .${kind}${compressDraco ? ' (Draco)' : ''}...`);
        const { GLTFExporter } = await loadGLTFExporter();
        const exporter = new GLTFExporter();
        const isSingleLightTarget = Boolean(target && target !== viewport.scene && target.isLight);
        const parseOpts = {
          binary: kind === 'glb',
          returnBlob: kind === 'glb',
          animations: exportAnimations,
          includeRigging,
          includeTextures,
          optimize: Boolean(optimizeMesh),
          draco: Boolean(compressDraco),
          onProgress: (r, msg, d, t) => progress.update({ pct: 12 + r * 82, label: msg, doneBytes: d, totalBytes: t }),
          ...(isSingleLightTarget ? { onlyVisible: false, forceExportRoots: true } : {}),
        };
        const dracoSuffix = compressDraco ? ' · Draco' : '';
        const mergedSuffix = mergedExportBundle ? ' · Texturas fusionadas' : '';
        if (kind === 'glb') {
          const result = await exporter.parse(exportTarget, parseOpts);
          const blob = result instanceof Blob ? result : new Blob([result], { type: 'model/gltf-binary' });
          progress.update({ pct: 96, label: `Guardando ${baseName}.glb…`, doneBytes: blob.size, totalBytes: blob.size });
          downloadBlob(blob, `${baseName}.glb`);
          progress.complete(`Exportado: ${baseName}.glb`);
          progress.closeLater(500);
          setStatus(
            `Exportado: ${baseName}.glb (${(blob.size / 1024).toFixed(1)} KB${
              exportAnimations.length ? ` · ${exportAnimations.length} anim.` : ''
            }${dracoSuffix}${mergedSuffix})`
          );
        } else {
          const json = await exporter.parse(exportTarget, parseOpts);
          progress.update({ pct: 92, label: 'Serializando archivo .gltf…' });
          const text = JSON.stringify(json, null, 2);
          const blob = new Blob([text], { type: 'model/gltf+json' });
          progress.update({ pct: 97, label: `Guardando ${baseName}.gltf…`, doneBytes: blob.size, totalBytes: blob.size });
          downloadBlob(blob, `${baseName}.gltf`);
          progress.complete(`Exportado: ${baseName}.gltf`);
          progress.closeLater(500);
          setStatus(
            `Exportado: ${baseName}.gltf (${(text.length / 1024).toFixed(1)} KB${
              exportAnimations.length ? ` · ${exportAnimations.length} anim.` : ''
            }${dracoSuffix}${mergedSuffix})`
          );
        }
      } catch (err) {
        progress.fail(`Error: ${err.message}`);
        progress.closeLater(1200);
        setStatus(`Error al exportar ${kind.toUpperCase()}: ${err.message}`, true);
      }
      return;
    }

    if (kind === 'obj') {
      try {
        progress.update({ pct: 25, label: `Generando ${baseName}.obj…` });
        const { OBJExporter } = await loadOBJExporter();
        const exporter = new OBJExporter();
        const { obj } = exporter.parseWithMaterials(exportTarget, {
          mtlFilename: `${baseName}.mtl`,
          includeRigging,
          includeTextures,
        });
        const blob = new Blob([obj], { type: 'text/plain;charset=utf-8' });
        progress.update({ pct: 95, label: `Guardando ${baseName}.obj…`, doneBytes: blob.size, totalBytes: blob.size });
        downloadBlob(blob, `${baseName}.obj`);
        progress.complete(`Exportado: ${baseName}.obj`);
        progress.closeLater(500);
        setStatus(
          `Exportado: ${baseName}.obj (${(obj.length / 1024).toFixed(1)} KB${
            mergedExportBundle ? ' · Texturas fusionadas' : ''
          })`
        );
      } catch (err) {
        progress.fail(`Error: ${err.message}`);
        progress.closeLater(1200);
        setStatus(`Error al exportar OBJ: ${err.message}`, true);
      }
      return;
    }

    if (kind === 'mtl') {
      try {
        progress.update({ pct: 40, label: `Generando ${baseName}.mtl…` });
        const { OBJExporter } = await loadOBJExporter();
        const exporter = new OBJExporter();
        const { mtl } = exporter.parseWithMaterials(target, {
          mtlFilename: `${baseName}.mtl`,
          includeRigging,
          includeTextures: true,
        });
        if (!mtl) {
          progress.close();
          setStatus('La selección no tiene materiales para exportar .mtl.', true);
          return;
        }
        const blob = new Blob([mtl], { type: 'text/plain;charset=utf-8' });
        downloadBlob(blob, `${baseName}.mtl`);
        progress.complete(`Exportado: ${baseName}.mtl`);
        progress.closeLater(500);
        setStatus(`Exportado: ${baseName}.mtl`);
      } catch (err) {
        progress.fail(`Error: ${err.message}`);
        progress.closeLater(1200);
        setStatus(`Error al exportar MTL: ${err.message}`, true);
      }
    }
  } finally {
    mergedExportBundle?.dispose?.();
    history._hooks.syncRigUI?.();
  }
}

const MAP_MIN_WORLD_SIZE = 12;
const MAP_MAX_WORLD_SIZE = 180;
const MAP_TARGET_WORLD_SIZE = 40;

function adaptImportedMap(root) {
  root.updateWorldMatrix(true, true);
  let bounds = computeBounds(root);
  const rawMaxDim = bounds.empty ? 0 : bounds.maxDim;

  if (!bounds.empty && rawMaxDim > 1e-5) {
    const needsScale = rawMaxDim < MAP_MIN_WORLD_SIZE || rawMaxDim > MAP_MAX_WORLD_SIZE;
    if (needsScale) {
      autoScaleObject(root, {
        targetSize: MAP_TARGET_WORLD_SIZE,
        centerXZ: true,
        alignBottom: true,
        groundY: 0,
      });
    } else {
      // Mantener la escala real del mapa, centrando X/Z en el origen y apoyando su base en Y = 0.
      const dx = -bounds.center.x;
      const dy = -bounds.min.y;
      const dz = -bounds.center.z;
      root.position.set(root.position.x + dx, root.position.y + dy, root.position.z + dz);
      root.updateWorldMatrix(true, true);
    }
    bounds = computeBounds(root);
  }

  root.userData = {
    ...(root.userData || {}),
    isMap: true,
    importedAsMap: true,
  };

  // Ocultar el piso genérico del estudio para evitar z-fighting con el suelo del mapa.
  if (sceneStore.floor && sceneStore.floor.visible) {
    sceneStore.floor.visible = false;
    if (dom.floorVisible) dom.floorVisible.checked = false;
  }

  // Adaptar cámara, controles y volumen de sombras al tamaño del mapa importado.
  const mapRadius = Math.max(8, bounds.empty ? 20 : bounds.radius);
  if (viewport.controls) {
    viewport.controls.maxDistance = Math.max(viewport.controls.maxDistance || 400, mapRadius * 8);
  }
  if (viewport.perspCam) {
    const nextFar = Math.max(viewport.perspCam.far || 800, mapRadius * 16);
    if (nextFar > viewport.perspCam.far) {
      viewport.perspCam.far = nextFar;
      viewport.perspCam.updateProjectionMatrix?.();
    }
  }
  if (lighting.dirLight?.shadow?.camera) {
    const halfSpan = Math.min(80, Math.max(12, mapRadius * 1.15));
    const cam = lighting.dirLight.shadow.camera;
    if (halfSpan > Math.abs(cam.right || 9)) {
      cam.left = -halfSpan;
      cam.right = halfSpan;
      cam.top = halfSpan;
      cam.bottom = -halfSpan;
      cam.near = 0.5;
      cam.far = Math.max(60, halfSpan * 4);
      lighting.dirLight.shadow.needsUpdate = true;
    }
  }

  return bounds;
}

export async function handleModelFiles(fileList, opts = {}) {
  let files = Array.from(fileList || []);
  if (!files.length) return;
  setFileImportBusy(true);
  try {
    return await handleModelFilesInternal(files, opts);
  } finally {
    setFileImportBusy(false);
  }
}

async function handleModelFilesInternal(files, opts = {}) {
  const asMap = Boolean(opts?.asMap);
  const zipCandidates = [];
  for (const f of files) {
    if (await isZipFileLike(f)) zipCandidates.push(f);
  }

  let importProgress = null;
  let archiveWarnings = [];
  let hadZip = zipCandidates.length > 0;
  if (hadZip) {
    importProgress = openTransferProgress({
      title: asMap ? 'Importando mapa (.zip)' : 'Importando paquete .zip',
      label: `Revisando ${zipCandidates[0].name}…`,
      initialPct: 1,
    });
    setStatus(`Revisando ${zipCandidates[0].name}...`);
    try {
      const { ZipLoader } = await loadZipLoader();
      files = await extractZipFilesRecursive(files, ZipLoader, {
        maxDepth: 2,
        warnings: archiveWarnings,
        onProgress: (r, msg, d, t) => {
          importProgress?.update({ pct: 1 + Math.max(0, Math.min(1, r)) * 31, label: msg, doneBytes: d, totalBytes: t });
        },
      });
    } catch (err) {
      importProgress?.fail(`Error al descomprimir ZIP: ${err.message}`);
      importProgress?.closeLater(1200);
      setStatus(`Error al descomprimir ZIP: ${err.message}`, true);
      return;
    }
  }

  const archiveInfo = inspectArchiveFiles(files);
  files = archiveInfo.files;
  const mainModel = archiveInfo.mainModel;
  const zipSummarySuffix = hadZip && archiveInfo.summary ? ` · ZIP: ${archiveInfo.summary}` : '';
  if (hadZip && mainModel && importProgress) {
    importProgress.update({
      pct: 33,
      label: `Encontrado ${mainModel.name}${archiveInfo.textures.length ? ` · ${archiveInfo.textures.length} texturas` : ''}`,
    });
  }
  const ktx2File = !mainModel ? files.find((f) => /\.ktx2$/i.test(f.name)) : null;

  const imgFile = !mainModel && !ktx2File ? files.find((f) => /\.(png|jpe?g|webp|gif|bmp)$/i.test(f.name)) : null;
  const videoFile =
    !mainModel && !ktx2File && !imgFile
      ? files.find((f) => /\.(mp4|webm|mov|m4v|ogv)$/i.test(f.name))
      : null;
  // Si eliges varios audios a la vez, se importan todos (cada uno es su propia pista).
  const audioFiles =
    !mainModel && !ktx2File && !imgFile && !videoFile
      ? files.filter((f) => isAudioFile(f))
      : [];
  const audioFile = audioFiles[0] || null;

  if (!mainModel && ktx2File) {
    setStatus(`Transcodificando textura KTX2: ${ktx2File.name}...`);
    try {
      if (!viewport.ktx2Loader) {
        const { KTX2Loader } = await loadKTX2Loader();
        viewport.ktx2Loader = new KTX2Loader().detectSupport(viewport.renderer);
      }
      const tex = await viewport.ktx2Loader.loadFile(ktx2File, { colorSpace: 'srgb' });
      tex.name = ktx2File.name;
      tex.userData = { customName: ktx2File.name };
      registerImportedTexture(tex, { name: ktx2File.name });
      const mats = sceneStore.selected?.collectMaterials?.() || [];
      const dims = `${tex.width || 0}x${tex.height || 0}`;
      const fmtTag = tex.compressed ? 'comprimida GPU' : 'RGBA32';
      if (mats.length) {
        const { material: primaryEditable } = ensureEditableMaterialForTarget(sceneStore.selected, mats[0]);
        if (primaryEditable && 'map' in primaryEditable) {
          primaryEditable.map = tex;
        } else {
          for (const mat of mats) {
            if ('map' in mat) mat.map = tex;
          }
        }
        syncSelectedUI();
        recordAutoKeyframeIfNeeded([sceneStore.selected], { properties: ['material.map'] });
        setStatus(`Textura KTX2 aplicada a ${sceneStore.selected.name || 'selección'}: ${ktx2File.name} (${dims}, ${fmtTag})`);
      } else {
        const { addPrimitive } = await import('./sceneActions.js');
        const mesh = addPrimitive('box', {
          name: ktx2File.name.replace(/\.ktx2$/i, '') || 'Cubo KTX2',
          color: 0xffffff,
          shininess: 24,
          recordHistory: true,
        });
        mesh.material.map = tex;
        syncSelectedUI();
        focusOnObject(mesh);
        setStatus(`Cubo creado con textura KTX2: ${ktx2File.name} (${dims}, ${fmtTag})`);
      }
    } catch (err) {
      setStatus(`Error al cargar KTX2: ${err.message}`, true);
    }
    return;
  }

  if (!mainModel && imgFile) {
    setStatus(`Abriendo editor de imagen: ${imgFile.name}...`);
    try {
      const dataUrl = await readFileAsDataUrl(imgFile);
      const img = await loadImageElement(dataUrl);
      const selectedMats = sceneStore.selected?.collectMaterials?.() || [];
      const choice = await openMediaEditorModal({
        kind: 'image',
        source: img,
        fileName: imgFile.name,
        hasSelectedMesh: selectedMats.length > 0,
      });
      if (!choice?.confirmed) {
        setStatus('Importación de imagen cancelada.');
        return;
      }

      if (choice.targetMode === 'texture' && selectedMats.length) {
        const cv = document.createElement('canvas');
        renderSourceToChromaCanvas(img, cv, { ...choice.chroma, opacity: 1, maxDim: 2048 });
        const tex = new Texture(cv, {
          width: cv.width || img.naturalWidth || img.width,
          height: cv.height || img.naturalHeight || img.height,
          colorSpace: 'srgb',
          name: imgFile.name,
          userData: { customName: imgFile.name, isChromaMediaTexture: true },
        });
        tex.needsUpdate = true;
        registerImportedTexture(tex, { name: imgFile.name });
        const { material: primaryEditable } = ensureEditableMaterialForTarget(sceneStore.selected, selectedMats[0]);
        const targetMat = primaryEditable || selectedMats[0];
        if (targetMat) {
          if ('map' in targetMat) targetMat.map = tex;
          if (choice.chroma?.preset && choice.chroma.preset !== 'none') {
            targetMat.transparent = true;
          }
          if (typeof targetMat.setOpacity === 'function') targetMat.setOpacity(choice.opacity);
          else targetMat.opacity = choice.opacity;
        }
        syncSelectedUI();
        recordAutoKeyframeIfNeeded([sceneStore.selected], { properties: ['material.map', 'material.opacity'] });
        setStatus(`Textura "${imgFile.name}" aplicada a ${sceneStore.selected.name || 'selección'}.`);
      } else {
        const prevSelected = sceneStore.selected;
        const plane = createImageMediaPlane({
          image: img,
          name: imgFile.name,
          dataUrl,
          chroma: choice.chroma,
          opacity: choice.opacity,
        });
        const reg = registerUserObject(plane, plane.name, true);
        if (reg?.cmd) reg.cmd.prevSelected = prevSelected;
        selectObject(plane);
        focusOnObject(plane);
        setStatus(`Imagen importada: ${plane.name}`);
      }
    } catch (err) {
      setStatus(err.message || `Error al cargar imagen "${imgFile.name}".`, true);
    }
    return;
  }

  if (!mainModel && videoFile) {
    setStatus(`Cargando video: ${videoFile.name}...`);
    try {
      const [dataUrl, arrayBuffer] = await Promise.all([
        readFileAsDataUrl(videoFile),
        readFileAsArrayBuffer(videoFile),
      ]);
      const [videoEl, extractedAudio] = await Promise.all([
        loadVideoElement(dataUrl),
        tryExtractAudioFromMediaFile(videoFile, arrayBuffer),
      ]);
      const choice = await openMediaEditorModal({
        kind: 'video',
        source: videoEl,
        fileName: videoFile.name,
        hasAudioTrack: Boolean(extractedAudio),
        initialExtractAudio: true,
      });
      if (!choice?.confirmed) {
        setStatus('Importación de video cancelada.');
        return;
      }

      const prevSelected = sceneStore.selected;
      const dur = Math.max(0.2, Number(videoEl.duration) || 3.0);
      const plane = createVideoMediaPlane({
        videoEl,
        name: videoFile.name,
        dataUrl,
        chroma: choice.chroma,
        opacity: choice.opacity,
        duration: dur,
        width: videoEl.videoWidth || 1280,
        height: videoEl.videoHeight || 720,
      });

      let audioNode = null;
      if (choice.extractAudio && extractedAudio) {
        audioNode = createAudioMediaNode({
          audioBuffer: extractedAudio.audioBuffer,
          dataUrl: '',
          mimeType: videoFile.type || 'video/mp4',
          name: `${plane.name} (Audio)`,
          duration: Math.max(dur, extractedAudio.duration),
          peaks: extractedAudio.peaks,
          linkedVideoName: videoFile.name,
        });
        history.runGrouped(`Importar ${plane.name}`, () => {
          const regV = registerUserObject(plane, plane.name, true);
          if (regV?.cmd) regV.cmd.prevSelected = prevSelected;
          const regA = registerUserObject(audioNode, audioNode.name, true);
          if (regA?.cmd) regA.cmd.prevSelected = prevSelected;
        });
      } else {
        const reg = registerUserObject(plane, plane.name, true);
        if (reg?.cmd) reg.cmd.prevSelected = prevSelected;
      }

      const totalEnd = getVideoMediaTotalEnd(plane.userData.videoMedia);
      const audioEnd = audioNode ? getVideoMediaTotalEnd(audioNode.userData.audioMedia) : 0;
      const maxEnd = Math.max(totalEnd, audioEnd);
      if (maxEnd > 0.2 && maxEnd > (timeline.defaultDuration || 0)) {
        timeline.defaultDuration = maxEnd;
      }

      selectObject(plane);
      focusOnObject(plane);
      syncAllVideoMediaFrames(viewport.scene, 0, false);

      const sampleCount = Math.min(18, Math.max(4, Math.ceil(totalEnd * 1.5)));
      const thumbTimes = Array.from({ length: sampleCount }, (_, i) => (i / sampleCount) * totalEnd);
      requestVideoFilmstripThumbnails(plane, thumbTimes, () => syncAnimationUI());

      if (choice.openAnimation !== false) {
        if (viewport.appMode !== 'pose') {
          syncAppModeUI('pose');
        }
        setTimelineCollapsed(false);
        setTimelineTime(0);
      } else {
        syncAnimationUI();
      }
      setStatus(
        `Video importado: ${plane.name} (${maxEnd.toFixed(1)}s${audioNode ? ' · con pista de audio' : ''})`
      );
    } catch (err) {
      setStatus(err?.message || `Error al cargar video "${videoFile.name}".`, true);
    }
    return;
  }

  if (!mainModel && audioFile) {
    const imported = [];
    const failed = [];
    for (let i = 0; i < audioFiles.length; i++) {
      const file = audioFiles[i];
      setStatus(`Cargando audio ${i + 1}/${audioFiles.length}: ${file.name}...`);
      try {
        const buffer = await readFileAsArrayBuffer(file);
        const extracted = await tryExtractAudioFromMediaFile(file, buffer);
        if (!extracted) {
          throw new Error(`No se pudo decodificar la pista de audio de "${file.name}".`);
        }
        const mimeType = file.type || 'audio/mpeg';
        const dataUrl = arrayBufferToDataUrl(buffer, mimeType);
        const audioNode = createAudioMediaNode({
          audioBuffer: extracted.audioBuffer,
          dataUrl,
          mimeType,
          name: file.name,
          duration: extracted.duration,
          peaks: extracted.peaks,
        });

        const prevSelected = sceneStore.selected;
        const reg = registerUserObject(audioNode, audioNode.name, true);
        if (reg?.cmd) reg.cmd.prevSelected = prevSelected;

        const totalEnd = getVideoMediaTotalEnd(audioNode.userData.audioMedia);
        if (totalEnd > 0.2 && totalEnd > (timeline.defaultDuration || 0)) {
          timeline.defaultDuration = totalEnd;
        }
        imported.push(audioNode);
      } catch (err) {
        failed.push(err?.message || `Error al cargar audio "${file.name}".`);
      }
    }

    if (imported.length) {
      selectObject(imported[imported.length - 1]);
      if (viewport.appMode !== 'pose') {
        syncAppModeUI('pose');
      }
      setTimelineCollapsed(false);
      setTimelineTime(0);
      const names = imported.length === 1 ? imported[0].name : `${imported.length} audios`;
      setStatus(
        `Audio importado: ${names}${failed.length ? ` · ${failed.length} no se pudo cargar` : ''}. Todas las pistas suenan a la vez.`,
        Boolean(failed.length && !imported.length)
      );
    } else {
      setStatus(failed[0] || `Error al cargar audio "${audioFile.name}".`, true);
    }
    return;
  }

  if (!mainModel) {
    importProgress?.close();
    setStatus(
      asMap
        ? 'No se encontró un mapa 3D (.glb, .gltf, .fbx, .prisma, .drc, .obj o .zip con un modelo) dentro de la selección.'
        : hadZip
          ? 'El archivo .zip no contiene ningún modelo 3D compatible (.glb, .gltf, .fbx, .prisma, .drc o .obj).'
          : 'Selecciona un archivo .glb, .gltf, .fbx, .prisma, .drc, .obj, .zip, .ktx2, imagen (.png, .jpg, .webp), video (.mp4, .webm) o audio (.mp3, .wav, .ogg).',
      true
    );
    return;
  }

  const extras = archiveInfo.extras;
  const progress = importProgress || openTransferProgress({
    title: asMap ? 'Importando mapa 3D' : 'Importando modelo 3D',
    label: `Cargando ${mainModel.name}…`,
    initialPct: 1,
  });
  const basePct = importProgress ? 34 : 1;
  const loadSpan = importProgress ? 52 : 85;
  const mapLoad = (r, msg, d, t) =>
    progress.update({
      pct: basePct + Math.max(0, Math.min(1, r)) * loadSpan,
      label: msg || `Cargando ${mainModel.name}…`,
      doneBytes: d,
      totalBytes: t,
    });

  setStatus(`Cargando ${mainModel.name}...`);

  try {
    let root = null;
    let clips = [];
    let loaderTextures = [];
    let loaderMaterials = [];

    if (/\.(prisma|prisma3d|proj)$/i.test(mainModel.name)) {
      const { PrismaLoader } = await loadPrismaLoader();
      const loader = new PrismaLoader();
      mapLoad(0.15, `Cargando ${mainModel.name}…`, 0, Number(mainModel.size) || 0);
      const prisma = await loader.loadFile(mainModel, extras);
      root = prisma.scene;
      clips = prisma.animations || [];
      mapLoad(1, 'Modelo Prisma cargado');
    } else if (/\.drc$/i.test(mainModel.name)) {
      if (!viewport.dracoLoader) {
        const { DRACOLoader } = await loadDRACOLoader();
        viewport.dracoLoader = new DRACOLoader();
      }
      mapLoad(0.2, `Decodificando ${mainModel.name}…`, 0, Number(mainModel.size) || 0);
      const geo = await viewport.dracoLoader.decodeGeometry(await mainModel.arrayBuffer());
      if (!geo?.attributes?.position || geo.attributes.position.count === 0) {
        throw new Error('El archivo .drc no contiene geometría válida.');
      }
      const hadNor = Boolean(geo.attributes.normal);
      if (!hadNor) {
        geo.computeNormals();
      }
      geo.ensureOutwardWinding({ hadExplicitNormals: hadNor });
      const drcMat = new StandardMaterial({ color: 0xcbd5e1, roughness: 0.55 });
      drcMat.userData = { isLoaderDefault: true };
      const mesh = new Mesh(geo, drcMat);
      mesh.name = mainModel.name.replace(/\.drc$/i, '') || 'Modelo Draco';
      root = mesh;
      mapLoad(1, 'Modelo Draco cargado');
    } else if (/\.fbx$/i.test(mainModel.name)) {
      const { FBXLoader } = await loadFBXLoader();
      const loader = new FBXLoader();
      const fbx = await loader.loadFile(mainModel, extras, { onProgress: mapLoad });
      root = fbx.scene;
      clips = fbx.animations || [];
      loaderTextures = fbx.textures || [];
      loaderMaterials = fbx.materials || [];
    } else if (/\.obj$/i.test(mainModel.name)) {
      const { OBJLoader } = await loadOBJLoader();
      const loader = new OBJLoader();
      root = await loader.loadFile(mainModel, extras, { onProgress: mapLoad, streaming: 'auto' });
      if (root?.userData?.materials) {
        loaderMaterials = Object.values(root.userData.materials);
      }
    } else {
      const { GLTFLoader } = await loadGLTFLoader();
      const maxTexDim = typeof viewport.renderer?._getMaxTextureDim === 'function'
        ? viewport.renderer._getMaxTextureDim()
        : 0;
      const loader = new GLTFLoader({
        ktx2Loader: viewport.ktx2Loader,
        dracoLoader: viewport.dracoLoader,
        renderer: viewport.renderer,
      });
      const gltf = await loader.loadFile(mainModel, extras, {
        onProgress: mapLoad,
        maxTextureDim: maxTexDim,
      });
      if (loader.ktx2Loader && !viewport.ktx2Loader) viewport.ktx2Loader = loader.ktx2Loader;
      if (loader.dracoLoader && !viewport.dracoLoader) viewport.dracoLoader = loader.dracoLoader;
      root = gltf.scene;
      clips = gltf.animations || [];
    }

    if (!root) throw new Error('El archivo no contiene geometría.');

    progress.update({
      pct: 88,
      label: asMap ? 'Adaptando mapa, escala y sombras…' : 'Ajustando escala y sombras…',
    });
    const mapBounds = asMap ? adaptImportedMap(root) : null;
    if (!asMap) {
      autoScaleObject(root, { targetSize: 2.8, centerXZ: true, alignBottom: true });
    }
    let importedHasLights = false;
    root.traverse((node) => {
      if (node.isMesh) {
        node.castShadow = true;
        node.receiveShadow = true;
      } else if (node.isLight && !node.isAmbientLight) {
        importedHasLights = true;
      }
    });
    if (importedHasLights && lighting.neutralMode) {
      setNeutralLightingMode(false, { silent: true });
    }

    progress.update({ pct: 92, label: 'Indexando materiales y texturas…' });
    await indexImportedModelMaterialsAndTextures(root, {
      extraFiles: extras,
      loaderTextures,
      loaderMaterials,
      modelName: mainModel.name,
    });

    progress.update({ pct: 95, label: 'Preparando render adaptativo…' });
    const sceneStats = estimateSceneStats(root);
    const importFileBytes = Number(mainModel?.size) || 0;
    const megaActive = isMegaModel(sceneStats, importFileBytes);
    if (megaActive && typeof viewport.renderer?.enableMegaModelMode === 'function') {
      viewport.renderer.enableMegaModelMode(sceneStats);
      root.userData = { ...(root.userData || {}), megaModelStats: sceneStats };
    }
    if (typeof viewport.renderer?.applySceneLoadBudget === 'function') {
      viewport.renderer.applySceneLoadBudget(sceneStats, importFileBytes);
    } else {
      if (viewport.renderer?.governor) {
        viewport.renderer.governor.notifySceneLoad(sceneStats, importFileBytes);
      }
      viewport.renderer?.resetTemporal?.();
      viewport.renderer?._resize?.();
    }

    // Non-destructive scene optimizations for modest mobile GPUs:
    // Collect any objects referenced by animation tracks so they remain untouched.
    const animatedTargets = new Set();
    for (let ci = 0; ci < clips.length; ci++) {
      const tracks = clips[ci]?.tracks;
      if (!Array.isArray(tracks)) continue;
      for (let ti = 0; ti < tracks.length; ti++) {
        const t = tracks[ti]?.target;
        if (t) animatedTargets.add(t);
      }
    }

    const yieldFrame = () => new Promise((resolve) => setTimeout(resolve, 0));
    const isMobileLike = Boolean(viewport.renderer?.isMobile || viewport.renderer?.deviceTier === 'low' || viewport.renderer?.deviceTier === 'ultra-low');
    const isUltraLow = viewport.renderer?.deviceTier === 'ultra-low';

    // Yield once so progress UI paints before geometry folding passes
    if (megaActive || (sceneStats.totalTriangles || 0) >= 80_000) {
      await yieldFrame();
    }

    // 1) Auto-instancing: fold repeated static meshes sharing (parent, geometry, material) into 1 draw call
    const instStats = autoInstanceScene(root, {
      minInstances: 3,
      excludeObjects: animatedTargets,
    });

    // 2) Auto-chunking: split giant static opaque meshes (skip huge synchronous TypedArray copies that freeze opening on low-end phones)
    let chunkSummarySuffix = '';
    const chunkThreshold = asMap ? (isMobileLike ? 12_000 : 18_000) : (isMobileLike ? 20_000 : 32_000);
    const maxChunkable = isUltraLow ? 140_000 : (isMobileLike ? 220_000 : 360_000);
    if ((sceneStats.maxMeshTriangles || 0) >= chunkThreshold && (sceneStats.maxMeshTriangles || 0) <= maxChunkable && !(isUltraLow && megaActive)) {
      if ((sceneStats.totalTriangles || 0) >= 80_000) await yieldFrame();
      const chunkStats = autoChunkScene(root, {
        minTriangles: chunkThreshold,
        maxChunksPerMesh: isMobileLike ? 16 : 24,
        minTrianglesPerChunk: isMobileLike ? 2000 : 2800,
        tagTerrainOccluders: true,
      });
      if (chunkStats.chunkedMeshes > 0) {
        chunkSummarySuffix = ` · ${chunkStats.totalChunks} chunks activos`;
      }
    }

    // 3) Static batching: only on imported maps (asMap) so user props stay individually editable
    let batchSummarySuffix = '';
    if (asMap) {
      const batchStats = batchStaticScene(root, {
        minBatchSize: 4,
        maxMeshTriangles: isMobileLike ? 1500 : 1000,
        excludeObjects: animatedTargets,
      });
      if (batchStats.batchedGroups > 0) {
        batchSummarySuffix = ` · ${batchStats.mergedMeshes}→${batchStats.batchedGroups} lotes`;
      }
    }
    const instSummarySuffix = instStats.instancedGroups > 0
      ? ` · ${instStats.collapsedMeshes}→${instStats.instancedGroups} inst.`
      : '';

    progress.update({ pct: 97, label: 'Añadiendo modelo a la escena…' });
    const beforeSceneMeta = history.captureSceneMeta();
    const { cmd } = registerUserObject(root, mainModel.name, true);
    selectObject(root);
    focusOnObject(root);

    if (clips.length) {
      const { AnimationMixer } = await loadAnimation();
      if (!sceneStore.mixer || sceneStore.mixer.root !== viewport.scene) {
        sceneStore.mixer = new AnimationMixer(viewport.scene || root);
      } else {
        sceneStore.mixer.invalidateCache?.();
      }
      viewport.picker?.setMixer(sceneStore.mixer);
      registerImportedClips(root, clips);
      const firstNewIdx = sceneStore.animations.indexOf(clips[0]);
      const playIdx = firstNewIdx >= 0 ? firstNewIdx : 0;
      if (dom.animSelect && playIdx >= 0 && playIdx < sceneStore.animations.length) {
        dom.animSelect.value = String(playIdx);
      }
      playAnimationClip(playIdx);
      if (dom.animGroup) dom.animGroup.hidden = false;
    } else {
      sceneStore.mixer?.invalidateCache?.();
      if (viewport.picker && sceneStore.mixer) viewport.picker.setMixer(sceneStore.mixer);
      const hasExistingClips = Boolean(sceneStore.animations?.length && sceneStore.mixer);
      if (dom.animGroup) dom.animGroup.hidden = !hasExistingClips;
    }

    if (cmd) {
      cmd.beforeSceneMeta = beforeSceneMeta;
      cmd.afterSceneMeta = history.captureSceneMeta();
    }

    const mapDimsLabel =
      asMap && mapBounds && !mapBounds.empty
        ? ` (${mapBounds.size.x.toFixed(1)}×${mapBounds.size.y.toFixed(1)}×${mapBounds.size.z.toFixed(1)} u)`
        : '';
    const doneTitle = asMap ? `Mapa cargado: ${mainModel.name}` : `Modelo cargado: ${mainModel.name}`;
    progress.complete(doneTitle);
    progress.closeLater(420);
    const sizeMB = ((Number(mainModel?.size) || 0) / (1024 * 1024)).toFixed(1);
    const megaLabel = megaActive
      ? ` · MegaStream activo (${sceneStats.totalTriangles.toLocaleString('es-ES')} tris, ${sizeMB} MB)`
      : '';
    const warnSuffix = archiveWarnings.length ? ` · ${archiveWarnings.length} aviso(s) en ZIP` : '';
    setStatus(
      `${doneTitle}${mapDimsLabel}${clips.length ? ` (${clips.length} animaciones)` : ''}${zipSummarySuffix}${megaLabel}${instSummarySuffix}${chunkSummarySuffix}${batchSummarySuffix}${warnSuffix}`
    );
  } catch (err) {
    progress.fail(`Error al cargar: ${err.message}`);
    progress.closeLater(1400);
    setStatus(`Error al cargar: ${err.message}`, true);
  }
}

export async function openMediaEditorForNode(node) {
  const meta = node?.userData?.videoMedia || node?.userData?.imageMedia;
  if (!meta) return false;
  const isVideo = Boolean(node.userData.videoMedia);

  let rt = getMediaRuntime(node);
  if (!rt) {
    await restoreMediaNodeRuntime(node, timeline.currentTime);
    rt = getMediaRuntime(node);
  }
  const source = isVideo ? rt?.videoEl : rt?.sourceImage;
  if (!source) {
    setStatus('No hay fuente multimedia cargada para editar.', true);
    return false;
  }

  const prevSnapshot = {
    chroma: { ...(meta.chroma || {}) },
    opacity: node.material?.opacity ?? meta.opacity ?? 1,
  };

  const applyPatch = (patch) => {
    if (isVideo) updateVideoMediaPlane(node, patch);
    else updateImageMediaPlane(node, patch);
  };

  const res = await openMediaEditorModal({
    kind: isVideo ? 'video' : 'image',
    source,
    fileName: meta.name || node.name || (isVideo ? 'Video' : 'Imagen'),
    initialChroma: prevSnapshot.chroma,
    initialOpacity: prevSnapshot.opacity,
    editExisting: true,
    onLiveUpdate: applyPatch,
  });

  if (!res?.confirmed) {
    applyPatch(prevSnapshot);
    if (isVideo) syncAllVideoMediaFrames(node, timeline.currentTime, false);
    return false;
  }

  applyPatch({ chroma: res.chroma, opacity: res.opacity });
  if (isVideo) syncAllVideoMediaFrames(node, timeline.currentTime, false);
  syncSelectedUI();
  if (Math.abs(prevSnapshot.opacity - res.opacity) > 0.005) {
    recordAutoKeyframeIfNeeded([node], { properties: ['material.opacity'] });
  }
  setStatus(`Ajustes de fondo y opacidad guardados en "${node.name || 'medio'}".`);
  return true;
}
