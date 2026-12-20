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
  getFolderById,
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
  getProjectsInFolder,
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

export function closeAddMenu() {
  state.addMenuOpen = false;
  const menu = document.getElementById('hub-add-submenu');
  const tile = document.getElementById('hub-add-tile');
  if (menu) menu.hidden = true;
  if (tile) {
    tile.classList.remove('is-menu-open');
    tile.setAttribute('aria-expanded', 'false');
  }
  if (_addMenuCloseListener) {
    document.removeEventListener('pointerdown', _addMenuCloseListener, true);
    _addMenuCloseListener = null;
  }
}

export function toggleAddMenu() {
  const menu = document.getElementById('hub-add-submenu');
  const tile = document.getElementById('hub-add-tile');
  if (!menu || !tile) return;
  if (state.addMenuOpen) {
    closeAddMenu();
    return;
  }
  state.addMenuOpen = true;
  menu.hidden = false;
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

function renderFolderBreadcrumb() {
  if (!ui.folderBar) return;
  const current = state.currentFolderId
    ? getFolderById(state.currentFolderId, state.hubStore)
    : null;
  if (!current) {
    ui.folderBar.hidden = true;
    return;
  }
  ui.folderBar.hidden = false;
  const inside = getProjectsInFolder(current.id);
  if (ui.folderCurrentIcon) {
    ui.folderCurrentIcon.innerHTML = '';
    ui.folderCurrentIcon.style.color = current.color || '';
    ui.folderCurrentIcon.appendChild(createFolderIconElement(current));
  }
  if (ui.folderCurrentName) ui.folderCurrentName.textContent = current.name;
  if (ui.folderCurrentCount) {
    ui.folderCurrentCount.textContent =
      inside.length === 1 ? '1 proyecto' : `${inside.length} proyectos`;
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
  menu.className = 'hub-add-submenu';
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
  const inside = getProjectsInFolder(folder.id);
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
    if (state.organizeMode) return;
    hubActions.openFolder?.(folder.id);
  });

  // Subtle background preview mosaic of up to 4 project thumbnails inside
  const previewThumbs = inside
    .map((p) => (typeof p.thumbnail === 'string' ? p.thumbnail.trim() : ''))
    .filter((src) => /^(data:image\/|blob:|https?:|\.\/)/i.test(src))
    .slice(0, 4);

  if (previewThumbs.length > 0) {
    const mosaic = document.createElement('div');
    mosaic.className = `folder-thumb-mosaic is-count-${Math.min(4, previewThumbs.length)}`;
    for (const src of previewThumbs) {
      const img = document.createElement('img');
      img.src = src;
      img.alt = '';
      img.loading = 'lazy';
      img.decoding = 'async';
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
  countPill.textContent =
    inside.length === 0 ? 'Vacía' : inside.length === 1 ? '1 proyecto' : `${inside.length} proyectos`;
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
  const metaParts = [
    inside.length === 1 ? '1 proyecto' : `${inside.length} proyectos`,
    formatRelativeTime(folder.updatedAt),
  ];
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

  actions.append(btnOpen, btnIcon, btnRename, btnCopy, btnDelete);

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

export function createProjectCard(project) {
  const isActive = project.id === state.activeId;

  const card = document.createElement('article');
  card.className = `project-card${isActive ? ' is-active-project' : ''}`;
  card.dataset.projectId = project.id;

  // Miniatura ("lo último que viste")
  const thumbBtn = document.createElement('button');
  thumbBtn.type = 'button';
  thumbBtn.className = 'project-thumb-btn';
  thumbBtn.title = `Abrir "${project.name}" en el estudio`;
  thumbBtn.addEventListener('click', () => {
    if (state.organizeMode) return;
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

export function renderProjects() {
  reloadHubStore();
  state.activeId = getActiveProjectId();
  renderStats();
  renderFolderBreadcrumb();
  syncOrganizeModeUI();

  const items = getVisibleHubItems();
  const isFiltering = state.searchQuery.trim().length > 0;
  closeAddMenu();
  ui.grid.innerHTML = '';

  const frag = document.createDocumentFragment();
  if (!isFiltering && !state.organizeMode) {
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

  if (items.length === 0) {
    ui.empty.hidden = false;
    if (isFiltering) {
      ui.emptyTitle.textContent = 'Sin coincidencias';
      ui.emptyDesc.textContent = `No se encontró ningún proyecto ni carpeta con "${state.searchQuery.trim()}".`;
    } else if (state.currentFolderId) {
      const f = getFolderById(state.currentFolderId, state.hubStore);
      ui.emptyTitle.textContent = `La carpeta "${f?.name || ''}" está vacía`;
      ui.emptyDesc.textContent =
        'Crea un proyecto nuevo, importa archivos o activa el modo mover (6 puntos) para arrastrar proyectos aquí.';
    } else {
      ui.emptyTitle.textContent = 'No hay proyectos guardados';
      ui.emptyDesc.textContent =
        'Pulsa el recuadro "+" para crear un proyecto, agregar una carpeta o importar un modelo (.glb, .gltf, .prisma, .drc, .obj, .zip, .made3d).';
    }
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
  closeAddMenu();
  renderProjects();
  if (ui.scroll) ui.scroll.scrollTop = 0;
};
