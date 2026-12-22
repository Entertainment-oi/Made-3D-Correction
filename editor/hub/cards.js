import {
  listProjects,
  saveProject,
  getActiveProjectId,
  formatBytes,
  formatRelativeTime,
} from '../projectStorage.js';
import {
  readStoragePreferences,
  getDeviceStorageStatus,
  readProjectsFromDeviceFolder,
  sanitizeStorageId,
} from '../deviceStorage.js';
import { setNativeTransferProgressSuppressed } from '../ui/transferProgress.js';
import {
  FOLDER_ICON_PATHS,
  computeFolderStats,
  getFolderById,
  getFolderPath,
  getChildFolders,
  mergeDiscoveredDeviceFolders,
} from './folders.js';
import { bindCardDragHandle, setDragRefreshHandler } from './dragOrganize.js';
import {
  ui,
  state,
  hubActions,
  reloadHubStore,
  createSvgIcon,
  createGripDotsIcon,
  showToast,
  openProjectInStudio,
  getProjectsInFolderTree,
  getVisibleHubItems,
  buildCardMetaText,
} from './state.js';

let _addMenuCloseListener = null;

function createFolderIconElement(folder) {
  if (folder?.customIconDataUrl && /^data:image\//i.test(folder.customIconDataUrl)) {
    const img = document.createElement('img');
    img.src = folder.customIconDataUrl;
    img.alt = folder.name || 'Icono de carpeta';
    img.className = 'folder-custom-img';
    return img;
  }
  const paths = FOLDER_ICON_PATHS[folder?.icon] || FOLDER_ICON_PATHS.folder;
  return createSvgIcon(paths);
}

let _addMenuCloseTimer = null;

export function closeAddMenu(opts = {}) {
  const immediate = Boolean(opts?.immediate);
  state.addMenuOpen = false;
  const menu = document.getElementById('hub-add-submenu');
  const tile = document.getElementById('hub-add-tile');
  if (_addMenuCloseTimer) {
    clearTimeout(_addMenuCloseTimer);
    _addMenuCloseTimer = null;
  }
  if (_addMenuCloseListener) {
    document.removeEventListener('pointerdown', _addMenuCloseListener, true);
    _addMenuCloseListener = null;
  }
  if (tile) {
    tile.classList.remove('is-menu-open');
    tile.setAttribute('aria-expanded', 'false');
  }
  if (!menu) return;
  if (immediate || menu.hidden) {
    menu.classList.remove('is-open', 'is-closing');
    menu.hidden = true;
    return;
  }
  menu.classList.remove('is-open');
  menu.classList.add('is-closing');
  _addMenuCloseTimer = setTimeout(() => {
    _addMenuCloseTimer = null;
    if (state.addMenuOpen) return;
    const curMenu = document.getElementById('hub-add-submenu');
    if (curMenu) {
      curMenu.classList.remove('is-closing');
      curMenu.hidden = true;
    }
  }, 310);
}

export function toggleAddMenu() {
  const menu = document.getElementById('hub-add-submenu');
  const tile = document.getElementById('hub-add-tile');
  if (!menu || !tile) return;
  if (state.addMenuOpen) {
    closeAddMenu();
    return;
  }
  if (_addMenuCloseTimer) {
    clearTimeout(_addMenuCloseTimer);
    _addMenuCloseTimer = null;
  }
  state.addMenuOpen = true;
  menu.classList.remove('is-closing');
  menu.hidden = false;
  // Reiniciar el reflow para que la animación siempre salga desde el botón de enmedio
  void menu.offsetWidth;
  menu.classList.add('is-open');
  tile.classList.add('is-menu-open');
  tile.setAttribute('aria-expanded', 'true');
  setTimeout(() => {
    if (!state.addMenuOpen) return;
    _addMenuCloseListener = (e) => {
      if (tile.contains(e.target) || menu.contains(e.target)) return;
      closeAddMenu();
    };
    document.addEventListener('pointerdown', _addMenuCloseListener, true);
  }, 0);
}

hubActions.closeAddMenu = closeAddMenu;
hubActions.toggleAddMenu = toggleAddMenu;

export function renderStats() {
  if (!ui.stats) return;
  const totalProjects = state.projects.length;
  const totalFolders = (state.hubStore?.folders || []).length;
  let totalBytes = 0;
  for (const p of state.projects) totalBytes += Number(p.sizeBytes) || 0;
  const pLabel = totalProjects === 1 ? '1 proyecto' : `${totalProjects} proyectos`;
  const fLabel =
    totalFolders > 0 ? ` · ${totalFolders === 1 ? '1 carpeta' : `${totalFolders} carpetas`}` : '';
  ui.stats.textContent = `${pLabel}${fLabel} · ${formatBytes(totalBytes)}`;
}

function createFolderStatItem(iconPaths, valueText, labelText, titleText = '') {
  const item = document.createElement('span');
  item.className = 'hub-folder-stat';
  if (titleText) item.title = titleText;

  const icon = document.createElement('span');
  icon.className = 'hub-folder-stat-icon';
  icon.setAttribute('aria-hidden', 'true');
  icon.appendChild(createSvgIcon(iconPaths));

  const value = document.createElement('strong');
  value.className = 'hub-folder-stat-value';
  value.textContent = valueText;

  const label = document.createElement('span');
  label.className = 'hub-folder-stat-label';
  label.textContent = labelText;

  item.append(icon, value, label);
  return item;
}

function renderFolderBreadcrumb() {
  if (!ui.folderBar) return;
  const current = state.currentFolderId
    ? getFolderById(state.currentFolderId, state.hubStore)
    : null;
  if (!current) {
    ui.folderBar.hidden = true;
    if (ui.folderBreadcrumb) {
      ui.folderBreadcrumb.hidden = true;
      ui.folderBreadcrumb.innerHTML = '';
    }
    if (ui.folderStats) {
      ui.folderStats.hidden = true;
      ui.folderStats.innerHTML = '';
    }
    return;
  }
  ui.folderBar.hidden = false;
  const pathChain = getFolderPath(current.id, state.hubStore);
  const parentFolder = pathChain.length > 1 ? pathChain[pathChain.length - 2] : null;
  if (ui.btnFolderBack) {
    ui.btnFolderBack.title = parentFolder
      ? `Volver a "${parentFolder.name}"`
      : 'Volver a Proyectos';
    ui.btnFolderBack.setAttribute(
      'aria-label',
      parentFolder ? `Volver a ${parentFolder.name}` : 'Volver a Proyectos'
    );
  }
  if (ui.folderBreadcrumb) {
    ui.folderBreadcrumb.innerHTML = '';
    if (pathChain.length >= 2) {
      const rootBtn = document.createElement('button');
      rootBtn.type = 'button';
      rootBtn.className = 'hub-crumb-btn';
      rootBtn.textContent = 'Proyectos';
      rootBtn.title = 'Ir a Proyectos';
      rootBtn.addEventListener('click', () => {
        hubActions.openFolder?.(null);
      });
      ui.folderBreadcrumb.appendChild(rootBtn);

      for (let i = 0; i < pathChain.length; i++) {
        const sep = document.createElement('span');
        sep.className = 'hub-crumb-sep';
        sep.setAttribute('aria-hidden', 'true');
        sep.textContent = '/';
        ui.folderBreadcrumb.appendChild(sep);

        const node = pathChain[i];
        const isLast = i === pathChain.length - 1;
        if (isLast) {
          const curSpan = document.createElement('span');
          curSpan.className = 'hub-crumb-current';
          curSpan.textContent = node.name;
          ui.folderBreadcrumb.appendChild(curSpan);
        } else {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'hub-crumb-btn';
          btn.textContent = node.name;
          btn.title = `Ir a "${node.name}"`;
          btn.addEventListener('click', () => {
            hubActions.openFolder?.(node.id);
          });
          ui.folderBreadcrumb.appendChild(btn);
        }
      }
      ui.folderBreadcrumb.hidden = false;
      const scrollCrumbToEnd = () => {
        try {
          ui.folderBreadcrumb.scrollLeft = ui.folderBreadcrumb.scrollWidth;
        } catch (_) {}
      };
      scrollCrumbToEnd();
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(scrollCrumbToEnd);
      }
    } else {
      ui.folderBreadcrumb.hidden = true;
    }
  }
  if (ui.folderCurrentIcon) {
    ui.folderCurrentIcon.innerHTML = '';
    ui.folderCurrentIcon.style.color = current.color || '';
    ui.folderCurrentIcon.appendChild(createFolderIconElement(current));
  }
  if (ui.folderCurrentName) ui.folderCurrentName.textContent = current.name;
  if (ui.folderCurrentCount) {
    ui.folderCurrentCount.textContent = '';
    ui.folderCurrentCount.hidden = true;
  }
  if (ui.folderStats) {
    const inside = getProjectsInFolderTree(current.id);
    const childFolderCount = getChildFolders(current.id, state.hubStore).length;
    const stats = computeFolderStats(inside);
    let globalBytes = 0;
    for (const p of state.projects) globalBytes += Math.max(0, Number(p?.sizeBytes) || 0);
    const sharePct =
      globalBytes > 0 && stats.totalBytes > 0
        ? Math.min(100, Math.round((stats.totalBytes / globalBytes) * 100))
        : 0;
    const sizeTitle =
      sharePct > 0
        ? `${stats.totalBytes.toLocaleString('es')} B · ${sharePct}% del total`
        : `${stats.totalBytes.toLocaleString('es')} B`;

    ui.folderStats.innerHTML = '';
    const frag = document.createDocumentFragment();
    if (childFolderCount > 0) {
      frag.appendChild(
        createFolderStatItem(
          [
            { tag: 'path', attrs: { d: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z' } },
          ],
          String(childFolderCount),
          childFolderCount === 1 ? 'Subcarpeta' : 'Subcarpetas'
        )
      );
    }
    frag.appendChild(
      createFolderStatItem(
        [
          { tag: 'path', attrs: { d: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z' } },
        ],
        String(stats.projectCount),
        stats.projectCount === 1 ? 'Proyecto' : 'Proyectos'
      )
    );
    frag.appendChild(
      createFolderStatItem(
        [
          { tag: 'path', attrs: { d: 'M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z' } },
          { tag: 'polyline', attrs: { points: '3.27 6.96 12 12.01 20.73 6.96' } },
          { tag: 'line', attrs: { x1: '12', y1: '22.08', x2: '12', y2: '12' } },
        ],
        String(stats.objectCount),
        stats.objectCount === 1 ? 'Objeto' : 'Objetos'
      )
    );
    frag.appendChild(
      createFolderStatItem(
        [
          { tag: 'rect', attrs: { x: '2', y: '2', width: '20', height: '20', rx: '2.18', ry: '2.18' } },
          { tag: 'line', attrs: { x1: '7', y1: '2', x2: '7', y2: '22' } },
          { tag: 'line', attrs: { x1: '17', y1: '2', x2: '17', y2: '22' } },
          { tag: 'line', attrs: { x1: '2', y1: '12', x2: '22', y2: '12' } },
        ],
        String(stats.clipCount),
        stats.clipCount === 1 ? 'Animación' : 'Animaciones'
      )
    );
    frag.appendChild(
      createFolderStatItem(
        [
          { tag: 'ellipse', attrs: { cx: '12', cy: '5', rx: '9', ry: '3' } },
          { tag: 'path', attrs: { d: 'M21 12c0 1.66-4 3-9 3s-9-1.34-9-3' } },
          { tag: 'path', attrs: { d: 'M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5' } },
        ],
        formatBytes(stats.totalBytes),
        'Peso',
        sizeTitle
      )
    );
    ui.folderStats.appendChild(frag);
    ui.folderStats.hidden = false;
  }
}

export function createAddTile() {
  const wrap = document.createElement('div');
  wrap.className = 'project-card hub-add-card-wrap';

  const tile = document.createElement('button');
  tile.type = 'button';
  tile.id = 'hub-add-tile';
  tile.className = `hub-add-tile${state.addMenuOpen ? ' is-menu-open' : ''}`;
  tile.setAttribute('aria-haspopup', 'menu');
  tile.setAttribute('aria-expanded', state.addMenuOpen ? 'true' : 'false');
  tile.setAttribute('aria-label', 'Agregar proyecto, importar archivos o crear carpeta');

  const plusRing = document.createElement('span');
  plusRing.className = 'hub-add-plus';
  plusRing.appendChild(
    createSvgIcon([
      { tag: 'line', attrs: { x1: '12', y1: '5', x2: '12', y2: '19' } },
      { tag: 'line', attrs: { x1: '5', y1: '12', x2: '19', y2: '12' } },
    ])
  );

  const label = document.createElement('span');
  label.className = 'hub-add-label';
  label.textContent = 'Agregar';

  const hint = document.createElement('span');
  hint.className = 'hub-add-hint';
  hint.textContent = 'Importar, proyecto o carpeta';

  tile.append(plusRing, label, hint);
  tile.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleAddMenu();
  });

  const menu = document.createElement('div');
  menu.id = 'hub-add-submenu';
  menu.className = `hub-add-submenu${state.addMenuOpen ? ' is-open' : ''}`;
  menu.setAttribute('role', 'menu');
  menu.hidden = !state.addMenuOpen;

  const options = [
    {
      label: 'Importar archivos',
      desc: '.glb, .obj, .fbx, .made3d…',
      icon: [
        { tag: 'path', attrs: { d: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4' } },
        { tag: 'polyline', attrs: { points: '17 8 12 3 7 8' } },
        { tag: 'line', attrs: { x1: '12', y1: '3', x2: '12', y2: '15' } },
      ],
      onClick: () => {
        closeAddMenu();
        hubActions.triggerImport?.();
      },
    },
    {
      label: 'Nuevo proyecto',
      desc: 'Escena o plantilla inicial',
      icon: [
        { tag: 'path', attrs: { d: 'M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z' } },
        { tag: 'polyline', attrs: { points: '3.27 6.96 12 12.01 20.73 6.96' } },
        { tag: 'line', attrs: { x1: '12', y1: '22.08', x2: '12', y2: '12' } },
      ],
      onClick: () => {
        closeAddMenu();
        hubActions.openNewProjectModal?.();
      },
    },
    {
      label: 'Agregar Carpeta',
      desc: 'Organiza tus proyectos',
      icon: [
        { tag: 'path', attrs: { d: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z' } },
        { tag: 'line', attrs: { x1: '12', y1: '10', x2: '12', y2: '16' } },
        { tag: 'line', attrs: { x1: '9', y1: '13', x2: '15', y2: '13' } },
      ],
      onClick: () => {
        closeAddMenu();
        hubActions.openCreateFolderModal?.();
      },
    },
  ];

  for (const opt of options) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'hub-add-menu-item';
    btn.setAttribute('role', 'menuitem');

    const ic = document.createElement('span');
    ic.className = 'hub-add-menu-icon';
    ic.appendChild(createSvgIcon(opt.icon));

    const txt = document.createElement('span');
    txt.className = 'hub-add-menu-text';
    const strong = document.createElement('strong');
    strong.textContent = opt.label;
    const small = document.createElement('small');
    small.textContent = opt.desc;
    txt.append(strong, small);

    btn.append(ic, txt);
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      opt.onClick();
    });
    menu.appendChild(btn);
  }

  wrap.append(tile, menu);
  return wrap;
}

export function createFolderCard(folder) {
  const inside = getProjectsInFolderTree(folder.id);
  const childCount = getChildFolders(folder.id, state.hubStore).length;
  let totalBytes = 0;
  for (const p of inside) totalBytes += Number(p.sizeBytes) || 0;

  const card = document.createElement('article');
  card.className = 'project-card is-folder-card';
  card.dataset.folderId = folder.id;
  if (folder.color) {
    card.style.setProperty('--folder-tint', folder.color);
  }

  const thumbBtn = document.createElement('button');
  thumbBtn.type = 'button';
  thumbBtn.className = 'project-thumb-btn folder-thumb-btn';
  thumbBtn.title = `Abrir carpeta "${folder.name}"`;
  thumbBtn.addEventListener('click', () => {
    if (state.organizeMode || state.selectMode) return;
    hubActions.openFolder?.(folder.id);
  });

  // Miniaturas en mosaico (hasta 4 proyectos dentro de la carpeta o subcarpetas)
  const thumbs = [];
  for (const p of inside) {
    const src = typeof p?.thumbnail === 'string' ? p.thumbnail.trim() : '';
    if (/^(data:image\/|blob:|https?:|\.\/)/i.test(src)) {
      thumbs.push({ src, alt: p.name || 'Vista previa' });
      if (thumbs.length >= 4) break;
    }
  }
  if (thumbs.length > 0) {
    const mosaic = document.createElement('div');
    mosaic.className = `folder-thumb-mosaic is-count-${thumbs.length}`;
    mosaic.setAttribute('aria-hidden', 'true');
    for (const t of thumbs) {
      const img = document.createElement('img');
      img.src = t.src;
      img.alt = t.alt;
      img.loading = 'lazy';
      img.decoding = 'async';
      img.onerror = () => {
        img.remove();
        const remaining = mosaic.querySelectorAll('img').length;
        if (remaining === 0) mosaic.remove();
        else mosaic.className = `folder-thumb-mosaic is-count-${remaining}`;
      };
      mosaic.appendChild(img);
    }
    thumbBtn.appendChild(mosaic);
  }

  const badge = document.createElement('div');
  badge.className = 'folder-thumb-badge';
  const iconBox = document.createElement('div');
  iconBox.className = 'folder-thumb-icon-box';
  iconBox.appendChild(createFolderIconElement(folder));
  badge.appendChild(iconBox);
  thumbBtn.appendChild(badge);

  const countPill = document.createElement('span');
  countPill.className = 'folder-count-pill';
  if (childCount > 0 && inside.length > 0) {
    countPill.textContent = `${childCount} carp. · ${inside.length} proy.`;
  } else if (childCount > 0) {
    countPill.textContent = childCount === 1 ? '1 subcarpeta' : `${childCount} subcarpetas`;
  } else if (inside.length === 0) {
    countPill.textContent = 'Vacía';
  } else {
    countPill.textContent = inside.length === 1 ? '1 proyecto' : `${inside.length} proyectos`;
  }
  thumbBtn.appendChild(countPill);

  const dropHint = document.createElement('div');
  dropHint.className = 'folder-drop-overlay';
  dropHint.textContent = 'Soltar para guardar aquí';
  thumbBtn.appendChild(dropHint);

  const hover = document.createElement('div');
  hover.className = 'project-thumb-hover';
  const openTag = document.createElement('span');
  openTag.className = 'project-thumb-open-tag';
  openTag.textContent = 'Abrir carpeta';
  hover.appendChild(openTag);
  thumbBtn.appendChild(hover);

  const body = document.createElement('div');
  body.className = 'project-body';

  const titleRow = document.createElement('div');
  titleRow.className = 'project-title-row';

  const nameEl = document.createElement('h3');
  nameEl.className = 'project-name';
  nameEl.textContent = folder.name || 'Carpeta';
  nameEl.title = folder.name || 'Carpeta';
  titleRow.appendChild(nameEl);

  const metaEl = document.createElement('div');
  metaEl.className = 'project-meta';
  const metaParts = [formatRelativeTime(folder.updatedAt)];
  if (totalBytes > 0) metaParts.push(formatBytes(totalBytes));
  metaEl.textContent = metaParts.join(' · ');

  body.append(titleRow, metaEl);

  // Actions row (normal mode)
  const actions = document.createElement('div');
  actions.className = 'project-actions';

  const btnOpen = document.createElement('button');
  btnOpen.type = 'button';
  btnOpen.className = 'card-open-btn';
  btnOpen.textContent = 'Abrir';
  btnOpen.addEventListener('click', () => hubActions.openFolder?.(folder.id));

  const btnMove = document.createElement('button');
  btnMove.type = 'button';
  btnMove.className = 'card-icon-btn';
  btnMove.title = 'Mover carpeta';
  btnMove.setAttribute('aria-label', `Mover carpeta ${folder.name}`);
  btnMove.appendChild(
    createSvgIcon([
      { tag: 'path', attrs: { d: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z' } },
      { tag: 'polyline', attrs: { points: '12 11 15 14 12 17' } },
      { tag: 'line', attrs: { x1: '8', y1: '14', x2: '15', y2: '14' } },
    ])
  );
  btnMove.addEventListener('click', () => hubActions.openMoveFolderModal?.(folder));

  const btnIcon = document.createElement('button');
  btnIcon.type = 'button';
  btnIcon.className = 'card-icon-btn';
  btnIcon.title = 'Personalizar icono y color';
  btnIcon.setAttribute('aria-label', `Icono de ${folder.name}`);
  btnIcon.appendChild(
    createSvgIcon([
      { tag: 'rect', attrs: { x: '3', y: '3', width: '18', height: '18', rx: '3' } },
      { tag: 'circle', attrs: { cx: '8.5', cy: '8.5', r: '1.5' } },
      { tag: 'polyline', attrs: { points: '21 15 16 10 5 21' } },
    ])
  );
  btnIcon.addEventListener('click', () => hubActions.openEditFolderModal?.(folder, 'icon'));

  const btnRename = document.createElement('button');
  btnRename.type = 'button';
  btnRename.className = 'card-icon-btn';
  btnRename.title = 'Renombrar carpeta';
  btnRename.setAttribute('aria-label', `Renombrar ${folder.name}`);
  btnRename.appendChild(
    createSvgIcon([
      { tag: 'path', attrs: { d: 'M12 20h9' } },
      { tag: 'path', attrs: { d: 'M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z' } },
    ])
  );
  btnRename.addEventListener('click', () => hubActions.openEditFolderModal?.(folder, 'name'));

  const btnCopy = document.createElement('button');
  btnCopy.type = 'button';
  btnCopy.className = 'card-icon-btn';
  btnCopy.title = 'Copiar carpeta';
  btnCopy.setAttribute('aria-label', `Copiar ${folder.name}`);
  btnCopy.appendChild(
    createSvgIcon([
      { tag: 'rect', attrs: { x: '9', y: '9', width: '13', height: '13', rx: '2', ry: '2' } },
      { tag: 'path', attrs: { d: 'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1' } },
    ])
  );
  btnCopy.addEventListener('click', () => void hubActions.duplicateFolder?.(folder.id));

  const btnDelete = document.createElement('button');
  btnDelete.type = 'button';
  btnDelete.className = 'card-icon-btn is-danger';
  btnDelete.title = 'Eliminar carpeta';
  btnDelete.setAttribute('aria-label', `Eliminar ${folder.name}`);
  btnDelete.appendChild(
    createSvgIcon([
      { tag: 'polyline', attrs: { points: '3 6 5 6 21 6' } },
      { tag: 'path', attrs: { d: 'M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2' } },
      { tag: 'line', attrs: { x1: '10', y1: '11', x2: '10', y2: '17' } },
      { tag: 'line', attrs: { x1: '14', y1: '11', x2: '14', y2: '17' } },
    ])
  );
  btnDelete.addEventListener('click', () => hubActions.openDeleteFolderModal?.(folder));

  actions.append(btnOpen, btnMove, btnIcon, btnRename, btnCopy, btnDelete);

  // Full-width 6-dot drag handle (shown ONLY when organizeMode is active)
  const dragHandle = document.createElement('button');
  dragHandle.type = 'button';
  dragHandle.className = 'card-drag-handle';
  dragHandle.setAttribute('aria-label', `Mover carpeta ${folder.name}`);
  dragHandle.title = 'Arrastra para mover';
  dragHandle.append(createGripDotsIcon(), Object.assign(document.createElement('span'), { textContent: 'Arrastrar carpeta' }));
  bindCardDragHandle(dragHandle, card, { kind: 'folder', id: folder.id, label: folder.name });

  const actionSlot = document.createElement('div');
  actionSlot.className = 'card-action-slot';
  actionSlot.append(actions, dragHandle);

  card.append(thumbBtn, body, actionSlot);
  return card;
}

function toggleProjectSelection(projectId, cardEl) {
  if (!projectId) return;
  if (state.selectedProjectIds.has(projectId)) {
    state.selectedProjectIds.delete(projectId);
  } else {
    state.selectedProjectIds.add(projectId);
  }
  const selected = state.selectedProjectIds.has(projectId);
  if (cardEl) {
    cardEl.classList.toggle('is-selected', selected);
    const thumb = cardEl.querySelector('.project-thumb-btn');
    thumb?.setAttribute('aria-pressed', selected ? 'true' : 'false');
  }
  syncSelectModeUI();
}

export function createProjectCard(project) {
  const isActive = project.id === state.activeId;
  const isSelected = state.selectMode && state.selectedProjectIds.has(project.id);

  const card = document.createElement('article');
  card.className = `project-card${isActive ? ' is-active-project' : ''}${isSelected ? ' is-selected' : ''}`;
  card.dataset.projectId = project.id;

  // Miniatura ("lo último que viste")
  const thumbBtn = document.createElement('button');
  thumbBtn.type = 'button';
  thumbBtn.className = 'project-thumb-btn';
  thumbBtn.title = state.selectMode
    ? `Seleccionar "${project.name}"`
    : `Abrir "${project.name}" en el estudio`;
  if (state.selectMode) {
    thumbBtn.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
  }
  thumbBtn.addEventListener('click', () => {
    if (state.organizeMode) return;
    if (state.selectMode) {
      toggleProjectSelection(project.id, card);
      return;
    }
    openProjectInStudio(project.id);
  });

  const buildPlaceholder = () => {
    const ph = document.createElement('div');
    ph.className = 'project-thumb-placeholder';
    ph.appendChild(
      createSvgIcon([
        { tag: 'path', attrs: { d: 'M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z' } },
        { tag: 'polyline', attrs: { points: '3.27 6.96 12 12.01 20.73 6.96' } },
        { tag: 'line', attrs: { x1: '12', y1: '22.08', x2: '12', y2: '12' } },
      ])
    );
    const span = document.createElement('span');
    span.textContent = 'Sin vista previa';
    ph.appendChild(span);
    return ph;
  };

  const thumbSrc = typeof project.thumbnail === 'string' ? project.thumbnail.trim() : '';
  const hasSafeThumb = /^(data:image\/|blob:|https?:|\.\/)/i.test(thumbSrc);
  if (hasSafeThumb) {
    const img = document.createElement('img');
    img.className = 'project-thumb-img';
    img.alt = project.name || 'Vista previa del proyecto';
    img.loading = 'lazy';
    img.decoding = 'async';
    img.onerror = () => {
      if (img.parentNode === thumbBtn) {
        thumbBtn.replaceChild(buildPlaceholder(), img);
      }
    };
    img.src = thumbSrc;
    thumbBtn.appendChild(img);
  } else {
    thumbBtn.appendChild(buildPlaceholder());
  }

  const selectCheck = document.createElement('span');
  selectCheck.className = 'card-select-check';
  selectCheck.setAttribute('aria-hidden', 'true');
  selectCheck.appendChild(
    createSvgIcon([{ tag: 'polyline', attrs: { points: '20 6 9 17 4 12' } }])
  );
  thumbBtn.appendChild(selectCheck);

  if (isActive) {
    const tag = document.createElement('span');
    tag.className = 'project-active-tag';
    tag.textContent = 'Último abierto';
    thumbBtn.appendChild(tag);
  }

  const hover = document.createElement('div');
  hover.className = 'project-thumb-hover';
  const openTag = document.createElement('span');
  openTag.className = 'project-thumb-open-tag';
  openTag.textContent = 'Abrir en estudio';
  hover.appendChild(openTag);
  thumbBtn.appendChild(hover);

  // Cuerpo
  const body = document.createElement('div');
  body.className = 'project-body';
  body.addEventListener('click', () => {
    if (state.selectMode) {
      toggleProjectSelection(project.id, card);
    }
  });

  const titleRow = document.createElement('div');
  titleRow.className = 'project-title-row';

  const nameEl = document.createElement('h3');
  nameEl.className = 'project-name';
  nameEl.textContent = project.name || 'Proyecto sin título';
  nameEl.title = project.name || 'Proyecto sin título';
  titleRow.appendChild(nameEl);

  const metaEl = document.createElement('div');
  metaEl.className = 'project-meta';
  metaEl.textContent = buildCardMetaText(project);

  body.appendChild(titleRow);
  body.appendChild(metaEl);

  // Acciones
  const actions = document.createElement('div');
  actions.className = 'project-actions';

  const btnOpen = document.createElement('button');
  btnOpen.type = 'button';
  btnOpen.className = 'card-open-btn';
  btnOpen.textContent = 'Abrir';
  btnOpen.addEventListener('click', () => openProjectInStudio(project.id));

  const btnMove = document.createElement('button');
  btnMove.type = 'button';
  btnMove.className = 'card-icon-btn';
  btnMove.title = 'Mover a carpeta';
  btnMove.setAttribute('aria-label', `Mover ${project.name}`);
  btnMove.appendChild(
    createSvgIcon([
      { tag: 'path', attrs: { d: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z' } },
      { tag: 'polyline', attrs: { points: '12 11 15 14 12 17' } },
      { tag: 'line', attrs: { x1: '8', y1: '14', x2: '15', y2: '14' } },
    ])
  );
  btnMove.addEventListener('click', () => hubActions.openMoveProjectModal?.(project));

  const btnRename = document.createElement('button');
  btnRename.type = 'button';
  btnRename.className = 'card-icon-btn';
  btnRename.title = 'Renombrar proyecto';
  btnRename.setAttribute('aria-label', `Renombrar ${project.name}`);
  btnRename.appendChild(
    createSvgIcon([
      { tag: 'path', attrs: { d: 'M12 20h9' } },
      { tag: 'path', attrs: { d: 'M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z' } },
    ])
  );
  btnRename.addEventListener('click', () => hubActions.openRenameModal?.(project));

  const btnDuplicate = document.createElement('button');
  btnDuplicate.type = 'button';
  btnDuplicate.className = 'card-icon-btn';
  btnDuplicate.title = 'Duplicar proyecto';
  btnDuplicate.setAttribute('aria-label', `Duplicar ${project.name}`);
  btnDuplicate.appendChild(
    createSvgIcon([
      { tag: 'rect', attrs: { x: '9', y: '9', width: '13', height: '13', rx: '2', ry: '2' } },
      { tag: 'path', attrs: { d: 'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1' } },
    ])
  );
  btnDuplicate.addEventListener('click', () => void hubActions.duplicateProject?.(project.id));

  const btnExport = document.createElement('button');
  btnExport.type = 'button';
  btnExport.className = 'card-icon-btn';
  btnExport.title = 'Exportar proyecto (.made3d / .glb / .gltf)';
  btnExport.setAttribute('aria-label', `Exportar ${project.name}`);
  btnExport.appendChild(
    createSvgIcon([
      { tag: 'path', attrs: { d: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4' } },
      { tag: 'polyline', attrs: { points: '7 10 12 15 17 10' } },
      { tag: 'line', attrs: { x1: '12', y1: '15', x2: '12', y2: '3' } },
    ])
  );
  btnExport.addEventListener('click', () => hubActions.openExportModal?.(project));

  const btnDelete = document.createElement('button');
  btnDelete.type = 'button';
  btnDelete.className = 'card-icon-btn is-danger';
  btnDelete.title = 'Eliminar proyecto';
  btnDelete.setAttribute('aria-label', `Eliminar ${project.name}`);
  btnDelete.appendChild(
    createSvgIcon([
      { tag: 'polyline', attrs: { points: '3 6 5 6 21 6' } },
      { tag: 'path', attrs: { d: 'M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2' } },
      { tag: 'line', attrs: { x1: '10', y1: '11', x2: '10', y2: '17' } },
      { tag: 'line', attrs: { x1: '14', y1: '11', x2: '14', y2: '17' } },
    ])
  );
  btnDelete.addEventListener('click', () => hubActions.openDeleteModal?.(project));

  actions.appendChild(btnOpen);
  actions.appendChild(btnMove);
  actions.appendChild(btnRename);
  actions.appendChild(btnDuplicate);
  actions.appendChild(btnExport);
  actions.appendChild(btnDelete);

  // Full-width 6-dot drag handle (shown ONLY when organizeMode is active)
  const dragHandle = document.createElement('button');
  dragHandle.type = 'button';
  dragHandle.className = 'card-drag-handle';
  dragHandle.setAttribute('aria-label', `Mover proyecto ${project.name}`);
  dragHandle.title = 'Arrastra para mover';
  dragHandle.append(createGripDotsIcon(), Object.assign(document.createElement('span'), { textContent: 'Arrastrar proyecto' }));
  bindCardDragHandle(dragHandle, card, { kind: 'project', id: project.id, label: project.name });

  const actionSlot = document.createElement('div');
  actionSlot.className = 'card-action-slot';
  actionSlot.append(actions, dragHandle);

  card.appendChild(thumbBtn);
  card.appendChild(body);
  card.appendChild(actionSlot);
  return card;
}

export function syncOrganizeModeUI() {
  if (ui.btnOrganize) {
    ui.btnOrganize.classList.toggle('is-active', state.organizeMode);
    ui.btnOrganize.setAttribute('aria-pressed', state.organizeMode ? 'true' : 'false');
    ui.btnOrganize.title = state.organizeMode
      ? 'Salir del modo mover y organizar'
      : 'Activar modo mover y organizar';
  }
  if (ui.organizeBanner) {
    ui.organizeBanner.hidden = !state.organizeMode;
  }
  if (ui.grid) {
    ui.grid.classList.toggle('is-organizing', state.organizeMode);
  }
}

export function syncSelectModeUI() {
  const count = state.selectedProjectIds.size;
  const visibleProjectIds = getVisibleHubItems()
    .filter((it) => it.kind === 'project')
    .map((it) => it.data.id);
  const allVisibleSelected =
    visibleProjectIds.length > 0 &&
    visibleProjectIds.every((id) => state.selectedProjectIds.has(id));

  if (ui.btnSelectMode) {
    ui.btnSelectMode.classList.toggle('is-active', state.selectMode);
    ui.btnSelectMode.setAttribute('aria-pressed', state.selectMode ? 'true' : 'false');
    ui.btnSelectMode.title = state.selectMode
      ? 'Salir de selección múltiple'
      : 'Seleccionar varios proyectos';
  }
  if (ui.selectBanner) {
    ui.selectBanner.hidden = !state.selectMode;
  }
  if (ui.selectCount) {
    ui.selectCount.textContent =
      count === 0
        ? '0 seleccionados'
        : count === 1
          ? '1 seleccionado'
          : `${count} seleccionados`;
  }
  if (ui.btnSelectAll) {
    ui.btnSelectAll.textContent = allVisibleSelected ? 'Ninguno' : 'Todo';
    ui.btnSelectAll.disabled = visibleProjectIds.length === 0;
  }
  if (ui.btnSelectMove) ui.btnSelectMove.disabled = count === 0;
  if (ui.btnSelectDelete) ui.btnSelectDelete.disabled = count === 0;
  if (ui.grid) {
    ui.grid.classList.toggle('is-selecting', state.selectMode);
  }
}

export function renderProjects() {
  reloadHubStore();
  state.activeId = getActiveProjectId();
  const knownIds = new Set(state.projects.map((p) => p.id));
  for (const id of Array.from(state.selectedProjectIds)) {
    if (!knownIds.has(id)) state.selectedProjectIds.delete(id);
  }
  renderStats();
  renderFolderBreadcrumb();
  syncOrganizeModeUI();
  syncSelectModeUI();

  const items = getVisibleHubItems();
  const isFiltering = state.searchQuery.trim().length > 0;
  closeAddMenu();
  ui.grid.innerHTML = '';

  const frag = document.createDocumentFragment();
  if (!isFiltering && !state.organizeMode && !state.selectMode) {
    frag.appendChild(createAddTile());
  }

  for (const item of items) {
    if (item.kind === 'folder') {
      frag.appendChild(createFolderCard(item.data));
    } else {
      frag.appendChild(createProjectCard(item.data));
    }
  }
  ui.grid.appendChild(frag);

  if (isFiltering && items.length === 0) {
    ui.empty.hidden = false;
    ui.emptyTitle.textContent = 'Sin coincidencias';
    ui.emptyDesc.textContent = `No se encontró ningún proyecto ni carpeta con "${state.searchQuery.trim()}".`;
  } else {
    ui.empty.hidden = true;
  }
}

setDragRefreshHandler(renderProjects);

const FOLDER_SYNC_TIMEOUT_MS = 2500;

function raceWithTimeout(promise, timeoutMs) {
  if (typeof setTimeout !== 'function' || !timeoutMs || timeoutMs <= 0) {
    return promise;
  }
  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      resolve({ timedOut: true });
    }, timeoutMs);
    timer?.unref?.();
    Promise.resolve(promise).then(
      (value) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve({ timedOut: false, value });
      },
      (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

let _folderSyncInFlight = null;

async function syncProjectsFromDeviceFolderSafe() {
  if (_folderSyncInFlight) return _folderSyncInFlight;
  _folderSyncInFlight = (async () => {
    const status = await getDeviceStorageStatus({ requestPermission: false }).catch(() => null);
    if (status?.permission !== 'granted' || !status?.handle) return { changed: false, newFolders: 0, newProjects: 0 };
    // Saltar los proyectos que ya están en IndexedDB para no volver a leer archivos de 60MB+.
    const skipIds = new Set(
      (state.projects || []).map((p) => sanitizeStorageId(p?.id)).filter(Boolean)
    );
    const report = {};
    setNativeTransferProgressSuppressed(true);
    let folderProjects = [];
    try {
      folderProjects = await readProjectsFromDeviceFolder(status.handle, { skipIds, report });
    } finally {
      setNativeTransferProgressSuppressed(false);
    }

    // Automatically register any subfolders discovered inside proyectos/
    let newFolders = 0;
    if (Array.isArray(report.folders) && report.folders.length > 0) {
      const merged = mergeDiscoveredDeviceFolders(report.folders);
      newFolders = merged.createdFolders.length;
    }

    const knownIds = new Set(state.projects.map((p) => p.id));
    let newProjects = 0;
    for (const fp of folderProjects) {
      if (fp?.id && !knownIds.has(fp.id)) {
        await saveProject(fp, { skipDeviceSync: true });
        knownIds.add(fp.id);
        newProjects++;
      }
    }
    if (newProjects > 0 || newFolders > 0) {
      state.projects = await listProjects();
      renderProjects();
    }
    return { changed: newProjects > 0 || newFolders > 0, newFolders, newProjects };
  })().finally(() => {
    _folderSyncInFlight = null;
  });
  return _folderSyncInFlight;
}

export async function refreshProjects({ showSpinner = false, notify = false } = {}) {
  if (showSpinner && ui.btnRefresh) {
    ui.btnRefresh.classList.add('is-spinning');
    ui.btnRefresh.disabled = true;
  }
  try {
    state.projects = await listProjects();
    renderProjects();
    let syncRes = null;
    if (readStoragePreferences().mode === 'folder') {
      const folderSyncPromise = syncProjectsFromDeviceFolderSafe().catch(() => null);
      const raced = await raceWithTimeout(folderSyncPromise, FOLDER_SYNC_TIMEOUT_MS).catch(() => null);
      if (raced && !raced.timedOut) syncRes = raced.value;
    }
    if (notify) {
      const extraParts = [];
      if (syncRes?.newFolders) extraParts.push(`${syncRes.newFolders} carpeta(s) nueva(s)`);
      if (syncRes?.newProjects) extraParts.push(`${syncRes.newProjects} proyecto(s) nuevo(s)`);
      showToast(
        extraParts.length
          ? `Actualizado: se encontraron ${extraParts.join(' y ')}.`
          : 'Proyectos y carpetas actualizados'
      );
    }
  } catch (err) {
    if (!Array.isArray(state.projects)) state.projects = [];
    renderProjects();
    showToast(`Error al cargar proyectos: ${err?.message || err}`, true);
  } finally {
    if (showSpinner && ui.btnRefresh) {
      setTimeout(() => {
        ui.btnRefresh.classList.remove('is-spinning');
        ui.btnRefresh.disabled = false;
      }, 280);
    }
  }
}

hubActions.openFolder = (folderId) => {
  state.currentFolderId = folderId || null;
  state.selectedProjectIds.clear();
  closeAddMenu();
  renderProjects();
  if (ui.scroll) ui.scroll.scrollTop = 0;
};
