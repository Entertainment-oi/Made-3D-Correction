import { bindRangeControls } from '../editor/ui/rangeControls.js';
import { bindWebControls } from '../editor/ui/webControls.js';
import { initNativeLandscapeGuard } from '../editor/ui/mobileLandscape.js';
import { bindScrollbars } from '../editor/ui/scrollbars.js';
import {
  isPreloadMode,
  notifyPreloadReady,
  finishPageBoot,
  navigateWithPreload,
  verifyOrientationBeforeSwitch,
  settleFullscreenBeforeBoot,
} from '../editor/ui/pageTransition.js';
import {
  bindSafeAreaSync,
  SAFE_AREA_STORAGE_KEY,
  SCREEN_CORNERS_STORAGE_KEY,
  ensureScreenCornersPrompt,
} from '../editor/ui/safeArea.js';
import {
  applyThemeToDocument,
  syncThemeAcrossTabs,
} from '../editor/ui/themePreferences.js';
import {
  applyLanguageToDocument,
  syncLanguageAcrossTabs,
} from '../editor/ui/languagePreferences.js';
import {
  applyMotionToDocument,
  syncMotionAcrossTabs,
} from '../editor/ui/motionPreferences.js';
import {
  applyInterfaceModeToDocument,
  syncInterfaceModeAcrossTabs,
} from '../editor/ui/interfaceModePreferences.js';
import { initFuturisticAurora } from '../editor/ui/futuristicAurora.js';
import {
  initPWA,
  markFilePickerOpen,
  isFileImportOrPickerActive,
} from '../editor/ui/pwa.js';
import { initZoomGuard } from '../editor/ui/zoomGuard.js';
import { wasTypingPreviewJustDismissed } from '../editor/ui/typingPreview.js';
import { ensureInitialStoragePrompt } from '../editor/ui/storagePrompt.js';
import { ensureInitialInterfaceModePrompt } from '../editor/ui/interfaceModePrompt.js';
import { initProjectsTutorials } from '../editor/ui/tutorial.js';
const APP_VERSION = '0.2.6';
const VERSION_SPLASH_SEEN_KEY = 'made3d_seen_version_v1';

function needsVersionSplash(version = APP_VERSION) {
  try {
    return window.localStorage?.getItem(VERSION_SPLASH_SEEN_KEY) !== String(version);
  } catch (_) {
    return false;
  }
}

let _versionSplashModPromise = null;
function loadVersionSplashModule() {
  if (!_versionSplashModPromise) {
    _versionSplashModPromise = import('../editor/ui/versionSplash.js').catch((err) => {
      _versionSplashModPromise = null;
      throw err;
    });
  }
  return _versionSplashModPromise;
}

let splashActive = false;
let splashResolved = !needsVersionSplash(APP_VERSION);

function canShowInitialPrompts() {
  return !isPreloadMode() && !splashActive && (splashResolved || !needsVersionSplash(APP_VERSION));
}
import {
  ui,
  state,
  hubActions,
  showToast,
  closeModal,
  closeAllModals,
  getVisibleHubItems,
} from '../editor/hub/state.js';
import { getFolderById } from '../editor/hub/folders.js';
import { cancelActiveHubDrag } from '../editor/hub/dragOrganize.js';
import { renderProjects, refreshProjects } from '../editor/hub/cards.js';
import {
  handleCreateNewProject,
  handleRenameSubmit,
  handleExportMade3d,
  handleExportGlb,
  handleExportGltf,
  handleConfirmDelete,
  handleFolderSubmit,
  handleFolderIconUpload,
  renderFolderPickerUI,
  openEditFolderModal,
  openDeleteFolderModal,
  openMoveFolderModal,
  openMoveSelectedModal,
  openDeleteSelectedModal,
  setDeleteFolderAction,
  handleDuplicateFolder,
  updateDeleteCodeValidation,
} from '../editor/hub/modals.js';
import { handleImportFiles } from '../editor/hub/importExport.js';

applyThemeToDocument();
syncThemeAcrossTabs();
applyLanguageToDocument();
syncLanguageAcrossTabs();
applyMotionToDocument();
syncMotionAcrossTabs();
applyInterfaceModeToDocument();
syncInterfaceModeAcrossTabs();
initFuturisticAurora('.hub-shell');

function bindEvents() {
  ui.search?.addEventListener('input', () => {
    state.searchQuery = ui.search.value || '';
    renderProjects();
  });

  ui.sort?.addEventListener('change', () => {
    state.sortBy = ui.sort.value || 'recent';
    renderProjects();
  });

  const triggerImport = () => {
    markFilePickerOpen();
    ui.importInput?.click();
  };
  hubActions.triggerImport = triggerImport;

  ui.btnRefresh?.addEventListener('click', () => {
    void refreshProjects({ showSpinner: true, notify: true });
  });

  const setSelectMode = (next) => {
    const enabled = Boolean(next);
    if (enabled && state.organizeMode) {
      cancelActiveHubDrag();
      state.organizeMode = false;
    }
    state.selectMode = enabled;
    if (!enabled) state.selectedProjectIds.clear();
    renderProjects();
  };
  ui.btnSelectMode?.addEventListener('click', () => setSelectMode(!state.selectMode));
  ui.btnDoneSelect?.addEventListener('click', () => setSelectMode(false));
  ui.btnSelectAll?.addEventListener('click', () => {
    const visibleProjectIds = getVisibleHubItems()
      .filter((it) => it.kind === 'project')
      .map((it) => it.data.id);
    const allSelected =
      visibleProjectIds.length > 0 &&
      visibleProjectIds.every((id) => state.selectedProjectIds.has(id));
    if (allSelected) {
      for (const id of visibleProjectIds) state.selectedProjectIds.delete(id);
    } else {
      for (const id of visibleProjectIds) state.selectedProjectIds.add(id);
    }
    renderProjects();
  });
  ui.btnSelectMove?.addEventListener('click', () => openMoveSelectedModal());
  ui.btnSelectDelete?.addEventListener('click', () => openDeleteSelectedModal());

  const setOrganizeMode = (next) => {
    const enabled = Boolean(next);
    if (!enabled) cancelActiveHubDrag();
    if (enabled && state.selectMode) {
      state.selectMode = false;
      state.selectedProjectIds.clear();
    }
    state.organizeMode = enabled;
    renderProjects();
  };
  ui.btnOrganize?.addEventListener('click', () => setOrganizeMode(!state.organizeMode));
  ui.btnDoneOrganize?.addEventListener('click', () => setOrganizeMode(false));

  const getActiveFolder = () =>
    state.currentFolderId ? getFolderById(state.currentFolderId, state.hubStore) : null;

  ui.btnFolderBack?.addEventListener('click', () => {
    if (state.organizeMode) return;
    const active = getActiveFolder();
    hubActions.openFolder?.(active?.parentId || null);
  });

  ui.btnCurrentFolderMove?.addEventListener('click', () => {
    const f = getActiveFolder();
    if (f) openMoveFolderModal(f);
  });
  ui.btnCurrentFolderIcon?.addEventListener('click', () => {
    const f = getActiveFolder();
    if (f) openEditFolderModal(f, 'icon');
  });
  ui.btnCurrentFolderRename?.addEventListener('click', () => {
    const f = getActiveFolder();
    if (f) openEditFolderModal(f, 'name');
  });
  ui.btnCurrentFolderDuplicate?.addEventListener('click', () => {
    const f = getActiveFolder();
    if (f) void handleDuplicateFolder(f.id);
  });
  ui.btnCurrentFolderDelete?.addEventListener('click', () => {
    const f = getActiveFolder();
    if (f) openDeleteFolderModal(f);
  });

  ui.importInput?.addEventListener('change', async (e) => {
    const input = e.target;
    const files = input?.files ? Array.from(input.files) : [];
    if (!files.length) {
      if (input) input.value = '';
      return;
    }
    try {
      await handleImportFiles(files);
    } finally {
      if (input) input.value = '';
    }
  });

  if (ui.templateGrid) {
    let tplDragActive = false;
    let tplDragMoved = false;
    let tplDragStartX = 0;
    let tplDragStartScroll = 0;
    let tplSuppressClick = false;

    ui.templateGrid.addEventListener('click', (e) => {
      if (tplSuppressClick) {
        tplSuppressClick = false;
        e.preventDefault();
        return;
      }
      const btn = e.target.closest('.template-option');
      if (!btn) return;
      state.selectedTemplate = btn.dataset.template || 'cube';
      for (const item of ui.templateGrid.querySelectorAll('.template-option')) {
        const active = item === btn;
        item.classList.toggle('is-active', active);
        item.setAttribute('aria-checked', active ? 'true' : 'false');
      }
      btn.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
    });

    ui.templateGrid.addEventListener(
      'wheel',
      (e) => {
        if (ui.templateGrid.scrollWidth <= ui.templateGrid.clientWidth + 1) return;
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && e.deltaY !== 0) {
          e.preventDefault();
          ui.templateGrid.scrollLeft += e.deltaY;
        }
      },
      { passive: false }
    );

    ui.templateGrid.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      tplDragActive = true;
      tplDragMoved = false;
      tplDragStartX = e.clientX;
      tplDragStartScroll = ui.templateGrid.scrollLeft;
    });

    window.addEventListener('pointermove', (e) => {
      if (!tplDragActive || !ui.templateGrid) return;
      const dx = e.clientX - tplDragStartX;
      if (!tplDragMoved && Math.abs(dx) > 6) {
        tplDragMoved = true;
        ui.templateGrid.classList.add('is-dragging');
      }
      if (tplDragMoved) {
        ui.templateGrid.scrollLeft = tplDragStartScroll - dx;
      }
    });

    const endTplDrag = () => {
      if (!tplDragActive) return;
      tplDragActive = false;
      if (tplDragMoved) {
        tplSuppressClick = true;
        setTimeout(() => {
          tplSuppressClick = false;
        }, 0);
      }
      tplDragMoved = false;
      ui.templateGrid?.classList.remove('is-dragging');
    };
    window.addEventListener('pointerup', endTplDrag);
    window.addEventListener('pointercancel', endTplDrag);
  }

  ui.newName?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      ui.newName?.blur?.();
    }
  });
  ui.formNew?.addEventListener('submit', (e) => void handleCreateNewProject(e));
  ui.formRename?.addEventListener('submit', (e) => void handleRenameSubmit(e));

  ui.formFolder?.addEventListener('submit', (e) => void handleFolderSubmit(e));
  ui.folderIconGrid?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-folder-icon]');
    if (!btn) return;
    state.folderDraftCustomIcon = null;
    state.folderDraftIcon = btn.dataset.folderIcon || 'folder';
    renderFolderPickerUI();
  });
  ui.folderColorRow?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-folder-color]');
    if (!btn) return;
    state.folderDraftColor = btn.dataset.folderColor || '';
    renderFolderPickerUI();
  });
  ui.btnFolderUploadIcon?.addEventListener('click', () => {
    markFilePickerOpen();
    ui.folderCustomIconInput?.click();
  });
  ui.folderCustomIconInput?.addEventListener('change', (e) => {
    const file = e.target?.files?.[0];
    if (file) handleFolderIconUpload(file);
    if (e.target) e.target.value = '';
  });
  ui.btnFolderClearIcon?.addEventListener('click', () => {
    state.folderDraftCustomIcon = null;
    if (ui.folderCustomIconInput) ui.folderCustomIconInput.value = '';
    renderFolderPickerUI();
  });

  ui.btnExportMade3d?.addEventListener('click', () => void handleExportMade3d());
  ui.btnExportGlb?.addEventListener('click', () => void handleExportGlb());
  ui.btnExportGltf?.addEventListener('click', () => void handleExportGltf());
  ui.btnDeleteModeKeep?.addEventListener('click', () => setDeleteFolderAction('keep'));
  ui.btnDeleteModeAll?.addEventListener('click', () => setDeleteFolderAction('all'));
  ui.deleteCodeInput?.addEventListener('input', () => updateDeleteCodeValidation());
  ui.btnConfirmDelete?.addEventListener('click', () => void handleConfirmDelete());

  // Cerrar modales con botón, clic fuera o Escape
  for (const closeBtn of document.querySelectorAll('[data-close-modal]')) {
    closeBtn.addEventListener('click', () => {
      const id = closeBtn.getAttribute('data-close-modal');
      closeModal(document.getElementById(id));
      state.targetProjectId = null;
      state.targetFolderId = null;
      state.moveMode = null;
      state.moveProjectIds = [];
      state.deleteRequiredCode = '';
      state.deleteMode = 'project';
      state.deleteFolderAction = 'keep';
      state.deleteBatchIds = [];
    });
  }

  for (const modalEl of [ui.modalNew, ui.modalRename, ui.modalFolder, ui.modalExport, ui.modalMove, ui.modalDelete]) {
    if (!modalEl) continue;
    let lastDownTarget = null;
    let lastDownAt = 0;
    const recordDown = (e) => {
      lastDownTarget = e.target;
      lastDownAt = Date.now();
    };
    modalEl.addEventListener('pointerdown', recordDown);
    modalEl.addEventListener('mousedown', recordDown);
    modalEl.addEventListener('click', (e) => {
      if (e.target !== modalEl) return;
      if (wasTypingPreviewJustDismissed(600)) return;
      if (lastDownAt > 0 && Date.now() - lastDownAt < 1200 && lastDownTarget !== modalEl) return;
      lastDownTarget = null;
      lastDownAt = 0;
      closeAllModals();
    });
  }

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      cancelActiveHubDrag();
      hubActions.closeAddMenu?.();
      closeAllModals();
    }
  });

  // Arrastrar y soltar en toda la página
  let dragDepth = 0;
  window.addEventListener('dragenter', (e) => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    e.preventDefault();
    dragDepth++;
    if (ui.dropOverlay) ui.dropOverlay.hidden = false;
  });

  window.addEventListener('dragover', (e) => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
  });

  window.addEventListener('dragleave', () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0 && ui.dropOverlay) ui.dropOverlay.hidden = true;
  });

  window.addEventListener('drop', (e) => {
    e.preventDefault();
    dragDepth = 0;
    if (ui.dropOverlay) ui.dropOverlay.hidden = true;
    const files = e.dataTransfer?.files;
    if (files && files.length) void handleImportFiles(files);
  });

  let _scrollbarHandles = [];
  const syncAllScrollbars = () => {
    for (const h of _scrollbarHandles) h?.sync?.();
  };

  const projectsTutorials = !isPreloadMode()
    ? initProjectsTutorials({
        triggerBtn: document.getElementById('btn-hub-tutorial'),
      })
    : null;

  const btnHubCinematic = document.getElementById('btn-hub-cinematic');
  btnHubCinematic?.addEventListener('click', () => {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        if (!window.__m3dCineAudioCtx || window.__m3dCineAudioCtx.state === 'closed') {
          try {
            window.__m3dCineAudioCtx = new AudioCtx({ latencyHint: 'playback' });
          } catch (_) {
            window.__m3dCineAudioCtx = new AudioCtx();
          }
        }
        const ac = window.__m3dCineAudioCtx;
        if (ac.state === 'suspended') {
          void ac.resume?.().catch?.(() => {});
        }
      }
    } catch (_) {}
    splashActive = true;
    void loadVersionSplashModule()
      .then((mod) => {
        mod.playVersionSplash({
          version: APP_VERSION,
          force: true,
          onDone: () => {
            splashActive = false;
          },
        });
      })
      .catch(() => {
        splashActive = false;
        showToast('No se pudo cargar la cinematográfica en este momento. Intenta de nuevo.');
      });
  });

  const btnHubExportGlb = document.getElementById('btn-hub-export-glb');
  btnHubExportGlb?.addEventListener('click', () => {
    void import('../editor/hub/tempGlbExport.js')
      .then((mod) => mod.openTempGlbExportModal())
      .catch(() => showToast('No se pudo abrir el exportador GLB.'));
  });

  const syncInitialPrompts = () => {
    if (!canShowInitialPrompts()) return;
    const cornersModal = ensureScreenCornersPrompt({
      onChange: () => requestAnimationFrame(syncAllScrollbars),
      onSelect: () => syncInitialPrompts(),
    });
    if (cornersModal) return;
    const storageModal = ensureInitialStoragePrompt({
      onSelect: async (res) => {
        if (res?.mode === 'folder') {
          await refreshProjects();
          const folderLabel = res.folderName ? `"${res.folderName}"` : 'del dispositivo';
          showToast(`Carpeta ${folderLabel} conectada con proyectos/, controles/, exportaciones/ y Mis cosas/.`);
        } else {
          showToast('Guardado en el navegador activado.');
        }
        requestAnimationFrame(syncAllScrollbars);
        projectsTutorials?.maybeShowWelcome();
      },
    });
    if (storageModal) return;
    projectsTutorials?.maybeShowWelcome();
  };

  const runPostSplashFlow = () => {
    if (!canShowInitialPrompts()) return;
    try {
      const modeModal = ensureInitialInterfaceModePrompt({
        onSelect: () => syncInitialPrompts(),
      });
      if (modeModal) return;
    } catch (_) {}
    try {
      syncInitialPrompts();
    } catch (_) {}
  };

  let lastReturnResyncAt = 0;
  const resyncOnReturn = (ev) => {
    if (typeof window !== 'undefined' && window.__MADE3D_SHELL_HOST__) return;
    const now = Date.now();
    if (!ev?.persisted && now - lastReturnResyncAt < 200) return;
    lastReturnResyncAt = now;
    dragDepth = 0;
    if (ui.dropOverlay) ui.dropOverlay.hidden = true;
    verifyOrientationBeforeSwitch();
    applyThemeToDocument();
    applyLanguageToDocument();
    if (!state.busy && !isFileImportOrPickerActive()) {
      if (canShowInitialPrompts()) {
        runPostSplashFlow();
      }
      void refreshProjects();
    }
    if (ev && ev.persisted) {
      finishPageBoot({ immediate: true });
    }
    requestAnimationFrame(syncAllScrollbars);
  };

  window.addEventListener('focus', resyncOnReturn);
  window.addEventListener('pageshow', resyncOnReturn);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      resyncOnReturn();
    }
  });

  ui.btnHubSettings?.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    const targetHref = ui.btnHubSettings.getAttribute('href') || './settings.html';
    void navigateWithPreload(targetHref, {
      targetKind: 'settings',
      message: 'Abriendo configuración...',
      preloadMessage: 'Verificando orientación y cargando configuración...',
      nextBootMessage: 'Abriendo configuración...',
    });
  });

  verifyOrientationBeforeSwitch();
  bindSafeAreaSync(() => requestAnimationFrame(syncAllScrollbars));
  const handleViewportSync = () => {
    verifyOrientationBeforeSwitch();
    requestAnimationFrame(syncAllScrollbars);
  };
  window.addEventListener('resize', handleViewportSync);
  window.addEventListener('orientationchange', handleViewportSync);
  window.visualViewport?.addEventListener?.('resize', handleViewportSync);
  window.addEventListener('storage', (e) => {
    if (
      !e ||
      !e.key ||
      e.key === SAFE_AREA_STORAGE_KEY ||
      e.key === SCREEN_CORNERS_STORAGE_KEY
    ) {
      handleViewportSync();
    }
  });
  if (typeof MutationObserver === 'function' && document.documentElement) {
    const docObs = new MutationObserver(() => requestAnimationFrame(syncAllScrollbars));
    docObs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  }

  applyThemeToDocument();
  syncThemeAcrossTabs();

  bindRangeControls();
  bindWebControls();
  _scrollbarHandles = bindScrollbars(['.hub-scroll', '.hub-modal-card'], { axis: 'y' });
  return { syncInitialPrompts, runPostSplashFlow };
}

const { runPostSplashFlow } = bindEvents();
const _preload = isPreloadMode();
if (!_preload) {
  if (needsVersionSplash(APP_VERSION)) {
    void loadVersionSplashModule().catch(() => {});
  }
  try {
    initZoomGuard();
  } catch (_) {}
  try {
    initPWA();
  } catch (_) {}
  try {
    initNativeLandscapeGuard();
  } catch (_) {}
}

try {
  const refreshRace =
    typeof setTimeout === 'function'
      ? new Promise((resolve) => {
          const t = setTimeout(() => resolve('timeout'), 5000);
          t?.unref?.();
          Promise.resolve(refreshProjects()).then(
            () => {
              clearTimeout(t);
              resolve('ok');
            },
            () => {
              clearTimeout(t);
              resolve('err');
            }
          );
        })
      : refreshProjects();
  await refreshRace;
} catch (_) {
  try {
    renderProjects();
  } catch (__) {}
}

if (_preload) {
  notifyPreloadReady('projects');
} else {
  try {
    await settleFullscreenBeforeBoot();
  } catch (_) {}
  let bootFinished = false;
  let bootFallbackTimer = 0;
  let splashStarted = false;
  const finishSplashAndContinue = () => {
    splashActive = false;
    splashResolved = true;
    finishPageBoot();
    runPostSplashFlow();
  };
  const runInitialFlow = () => {
    if (splashStarted) return;
    splashStarted = true;
    if (!needsVersionSplash(APP_VERSION)) {
      splashActive = false;
      splashResolved = true;
      finishPageBoot();
      runPostSplashFlow();
      return;
    }
    splashActive = true;
    void loadVersionSplashModule()
      .then((mod) => {
        if (mod.shouldShowVersionSplash(APP_VERSION)) {
          mod.playVersionSplash({
            version: APP_VERSION,
            onDone: finishSplashAndContinue,
          });
          finishPageBoot({ immediate: true });
          return;
        }
        finishSplashAndContinue();
      })
      .catch(() => {
        finishSplashAndContinue();
      });
  };
  const completeBoot = () => {
    if (bootFinished) return;
    bootFinished = true;
    if (bootFallbackTimer && typeof clearTimeout === 'function') {
      clearTimeout(bootFallbackTimer);
      bootFallbackTimer = 0;
    }
    runInitialFlow();
  };
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(completeBoot);
  }
  if (typeof setTimeout === 'function') {
    bootFallbackTimer = setTimeout(completeBoot, 140);
    bootFallbackTimer?.unref?.();
  }
  if (typeof requestAnimationFrame !== 'function' && typeof setTimeout !== 'function') {
    completeBoot();
  }
}
