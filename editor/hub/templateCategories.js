import {
  listMyThings,
  getMyThing,
  renameMyThing,
  deleteMyThing,
  hydrateMyThingsFromDeviceFolder,
} from '../myThingsStorage.js';
import { applySecretTemplatesVisibility } from '../secretTemplates.js';

export const MY_THING_TEMPLATE_PREFIX = 'mything:';

export const MY_THING_KIND_META = {
  object: { label: 'Objeto', plural: 'Objetos', color: '#f59e0b' },
  folder: { label: 'Carpeta', plural: 'Carpetas', color: '#fbbf24' },
  bone: { label: 'Hueso', plural: 'Huesos', color: '#a78bfa' },
  light: { label: 'Luz', plural: 'Luces', color: '#fde047' },
  camera: { label: 'Cámara', plural: 'Cámaras', color: '#38bdf8' },
  particles: { label: 'Partículas', plural: 'Partículas', color: '#fb923c' },
};

const MY_THING_FILTER_ORDER = ['object', 'folder', 'bone', 'light', 'camera', 'particles'];

export function isMyThingTemplateKey(key) {
  return typeof key === 'string' && key.startsWith(MY_THING_TEMPLATE_PREFIX);
}

export function getMyThingIdFromTemplateKey(key) {
  return isMyThingTemplateKey(key) ? key.slice(MY_THING_TEMPLATE_PREFIX.length) : '';
}

export function makeMyThingTemplateKey(id) {
  return `${MY_THING_TEMPLATE_PREFIX}${String(id || '')}`;
}

export function filterSceneModelMyThings(items) {
  return (Array.isArray(items) ? items : []).filter(
    (item) => item && item.id && item.payload && item.payload.type === 'sceneNodes' && Array.isArray(item.payload.nodes) && item.payload.nodes.length > 0
  );
}

function createFallbackSvg(kind) {
  const meta = MY_THING_KIND_META[kind] || MY_THING_KIND_META.object;
  const stroke = meta.color || '#f59e0b';
  const fill = `${stroke}2e`;
  if (kind === 'folder') {
    return `<svg class="template-preview-svg" viewBox="0 0 160 90" fill="none"><path d="M46 28H70L78 36H114V68H46Z" fill="${fill}" stroke="${stroke}" stroke-width="2" stroke-linejoin="round"/></svg>`;
  }
  if (kind === 'bone') {
    return `<svg class="template-preview-svg" viewBox="0 0 160 90" fill="none"><polygon points="80,16 92,56 80,74 68,56" fill="${fill}" stroke="${stroke}" stroke-width="2" stroke-linejoin="round"/><circle cx="80" cy="16" r="4" fill="#ede9fe" stroke="#7c3aed" stroke-width="1.5"/><circle cx="80" cy="74" r="4" fill="#ede9fe" stroke="#7c3aed" stroke-width="1.5"/></svg>`;
  }
  if (kind === 'camera') {
    return `<svg class="template-preview-svg" viewBox="0 0 160 90" fill="none"><rect x="46" y="28" width="44" height="34" rx="5" fill="${fill}" stroke="${stroke}" stroke-width="2"/><polygon points="90,38 114,28 114,62 90,52" fill="${fill}" stroke="${stroke}" stroke-width="2" stroke-linejoin="round"/></svg>`;
  }
  if (kind === 'light') {
    return `<svg class="template-preview-svg" viewBox="0 0 160 90" fill="none"><circle cx="80" cy="45" r="13" fill="${fill}" stroke="${stroke}" stroke-width="2"/><path d="M80 18V26M80 64V72M53 45H61M99 45H107M61 26L67 32M93 58L99 64M99 26L93 32M67 58L61 64" stroke="${stroke}" stroke-width="2" stroke-linecap="round"/></svg>`;
  }
  if (kind === 'particles') {
    return `<svg class="template-preview-svg" viewBox="0 0 160 90" fill="none"><circle cx="62" cy="34" r="5" fill="${fill}" stroke="${stroke}" stroke-width="1.8"/><circle cx="96" cy="28" r="4" fill="${fill}" stroke="${stroke}" stroke-width="1.8"/><circle cx="82" cy="48" r="7" fill="${fill}" stroke="${stroke}" stroke-width="1.8"/><circle cx="102" cy="58" r="5" fill="${fill}" stroke="${stroke}" stroke-width="1.8"/><circle cx="64" cy="62" r="3.5" fill="${fill}" stroke="${stroke}" stroke-width="1.8"/></svg>`;
  }
  return `<svg class="template-preview-svg" viewBox="0 0 160 90" fill="none"><polygon points="80,18 110,34 80,50 50,34" fill="${fill}" stroke="${stroke}" stroke-width="1.8" stroke-linejoin="round"/><polygon points="50,34 80,50 80,74 50,58" fill="${fill}" stroke="${stroke}" stroke-width="1.6" stroke-linejoin="round"/><polygon points="110,34 80,50 80,74 110,58" fill="${fill}" stroke="${stroke}" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
}

function countNodeKinds(nodes, counters) {
  for (const nd of nodes || []) {
    if (!nd) continue;
    if (nd.kind === 'camera') counters.cameraCounter++;
    else if (nd.kind === 'dirLight' || nd.kind === 'pointLight' || nd.kind === 'spotLight') counters.lightCounter++;
    else if (nd.isFolder) counters.folderCounter++;
    else counters.objectCounter++;
    if (Array.isArray(nd.children) && nd.children.length) {
      countNodeKinds(nd.children, counters);
    }
  }
}

function cloneJsonSafe(val) {
  if (val == null) return val;
  try {
    return structuredClone(val);
  } catch (_) {
    try {
      return JSON.parse(JSON.stringify(val));
    } catch (__) {
      return val;
    }
  }
}

/**
 * Convierte un elemento guardado en "Mis Cosas" (payload.type === 'sceneNodes')
 * en un sceneData completo compatible con createProject / restoreProjectSceneData.
 */
export function buildSceneDataFromMyThing(item, createBlankProjectSceneData) {
  if (!item || !item.payload || item.payload.type !== 'sceneNodes') {
    throw new Error('Este elemento de Mis Cosas no es un modelo de escena válido.');
  }
  const base = createBlankProjectSceneData('empty');
  const p = item.payload;
  const nodes = cloneJsonSafe(Array.isArray(p.nodes) ? p.nodes : []);
  const counters = { objectCounter: 0, folderCounter: 0, cameraCounter: 0, lightCounter: 0 };
  countNodeKinds(nodes, counters);

  base.counters = counters;
  base.textures = cloneJsonSafe(Array.isArray(p.textures) ? p.textures : []);
  base.materials = cloneJsonSafe(Array.isArray(p.materials) ? p.materials : []);
  base.nodes = nodes;
  base.clips = cloneJsonSafe(Array.isArray(p.clips) ? p.clips : []);
  if (Array.isArray(p.paintTextureEntries) && p.paintTextureEntries.length) {
    base.paintTextureEntries = cloneJsonSafe(p.paintTextureEntries);
  }
  if (p.textureSpaces && typeof p.textureSpaces === 'object') {
    base.textureSpaces = cloneJsonSafe(p.textureSpaces);
  }
  if (p.shaderLibrary && typeof p.shaderLibrary === 'object') {
    base.shaderLibrary = cloneJsonSafe(p.shaderLibrary);
  }

  // Encuadrar la cámara de inicio cerca del objeto principal
  const rootPos = Array.isArray(nodes[0]?.position) ? nodes[0].position : [0, 0, 0];
  const tx = Number(rootPos[0]) || 0;
  const ty = Number(rootPos[1]) || 0;
  const tz = Number(rootPos[2]) || 0;
  base.viewportCamera.target = [tx, ty + 0.5, tz];
  base.viewportCamera.position = [tx + 4.4, ty + 3.2, tz + 5.6];

  return base;
}

export async function loadMyThingByTemplateKey(key) {
  const id = getMyThingIdFromTemplateKey(key);
  if (!id) return null;
  return getMyThing(id);
}

export async function loadMyThingTemplateItems() {
  try {
    const raw = await listMyThings();
    return filterSceneModelMyThings(raw);
  } catch (_) {
    return [];
  }
}

export async function syncMyThingsFromDeviceSilently() {
  try {
    const res = await hydrateMyThingsFromDeviceFolder({ requestPermission: false });
    return Boolean(res && res.imported > 0);
  } catch (_) {
    return false;
  }
}

/**
 * Actualiza el estado visual de las categorías horizontales con navegación tipo carpeta (entrar / volver con <).
 */
export function syncTemplateCategoryUI(
  container,
  {
    openCategoryId = null,
    selectedTemplate = 'cube',
    selectedLabelEl = null,
    drillBarEl = null,
    drillTitleEl = null,
    drillCountEl = null,
  } = {}
) {
  if (!container) return;
  applySecretTemplatesVisibility(container);
  const sections = Array.from(container.querySelectorAll('.template-category'));
  let selectedTitle = '';
  let activeSection = null;
  let activeTitle = '';
  let activeCountText = '0';

  for (const section of sections) {
    const catId = section.dataset.category || '';
    const isOpen = Boolean(openCategoryId && catId === openCategoryId);
    section.classList.toggle('is-open', isOpen);
    section.hidden = Boolean(openCategoryId && !isOpen);

    const toggle = section.querySelector('.template-category-toggle');
    const panel = section.querySelector('.template-category-panel');
    if (toggle) {
      toggle.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
      toggle.hidden = isOpen;
    }
    if (panel) panel.hidden = !isOpen;

    const cards = Array.from(section.querySelectorAll('.template-option'));
    const visibleCards = cards.filter((card) => !card.hidden);
    let hasSelected = false;
    for (const card of cards) {
      const active = !card.hidden && card.dataset.template === selectedTemplate;
      card.classList.toggle('is-active', active);
      card.setAttribute('aria-checked', active ? 'true' : 'false');
      if (active) {
        hasSelected = true;
        selectedTitle = card.querySelector('.template-body strong')?.textContent?.trim() || selectedTemplate;
      }
    }
    section.classList.toggle('has-selected', hasSelected);

    const badge = section.querySelector('.template-category-count');
    if (badge && catId !== 'my_things') {
      badge.textContent = String(visibleCards.length);
    }

    const activePill = section.querySelector('.template-category-active-tag');
    if (activePill) {
      activePill.hidden = !hasSelected;
      if (hasSelected && selectedTitle) {
        activePill.textContent = selectedTitle;
      }
    }

    if (isOpen) {
      activeSection = section;
      activeTitle = section.querySelector('.template-category-meta strong')?.textContent?.trim() || catId;
      activeCountText = badge?.textContent?.trim() || String(visibleCards.length);
    }
  }

  container.classList.toggle('is-drilled', Boolean(activeSection));

  if (drillBarEl) {
    drillBarEl.hidden = !activeSection;
    if (drillTitleEl && activeSection) drillTitleEl.textContent = activeTitle;
    if (drillCountEl && activeSection) drillCountEl.textContent = activeCountText;
  }

  if (selectedLabelEl) {
    if (selectedTitle) {
      selectedLabelEl.textContent = selectedTitle;
      selectedLabelEl.hidden = false;
    } else if (isMyThingTemplateKey(selectedTemplate)) {
      selectedLabelEl.textContent = 'Mis Cosas';
      selectedLabelEl.hidden = false;
    } else {
      selectedLabelEl.textContent = '';
      selectedLabelEl.hidden = true;
    }
  }
}

export function setTemplateCategoryOpen(container, catId, options = {}) {
  if (!container) return null;
  const nextOpen = catId || null;
  syncTemplateCategoryUI(container, {
    openCategoryId: nextOpen,
    selectedTemplate: options.selectedTemplate,
    selectedLabelEl: options.selectedLabelEl,
    drillBarEl: options.drillBarEl,
    drillTitleEl: options.drillTitleEl,
    drillCountEl: options.drillCountEl,
  });
  if (nextOpen) {
    const activeGrid = container.querySelector(`.template-category[data-category="${nextOpen}"] .template-category-grid`);
    if (activeGrid) activeGrid.scrollLeft = 0;
  } else {
    container.scrollLeft = 0;
  }
  return nextOpen;
}

/**
 * Renderiza los modelos guardados en "Mis Cosas" dentro de su categoría de plantillas,
 * con filtros por tipo cuando hay más de una clase de elemento y acciones rápidas de renombrar/borrar.
 */
export function renderMyThingsTemplateSection({
  container,
  items = [],
  selectedTemplate = 'cube',
  activeFilter = 'all',
  editingId = null,
  onFilterChange = null,
  onRename = null,
  onDelete = null,
  onSelectTemplate = null,
} = {}) {
  if (!container) return;
  const section = container.querySelector('.template-category[data-category="my_things"]');
  if (!section) return;

  const listEl = section.querySelector('#tpl-cat-my-things-grid');
  const filtersEl = section.querySelector('#tpl-my-things-filters');
  const countBadge = section.querySelector('.template-category-count');
  const subtitleEl = section.querySelector('.template-category-meta small');

  const safeItems = Array.isArray(items) ? items : [];
  if (countBadge) countBadge.textContent = String(safeItems.length);
  if (subtitleEl) {
    if (safeItems.length === 0) {
      subtitleEl.textContent = 'Modelos que guardes desde la escena';
    } else if (safeItems.length === 1) {
      subtitleEl.textContent = '1 modelo guardado en tu biblioteca';
    } else {
      subtitleEl.textContent = `${safeItems.length} modelos guardados en tu biblioteca`;
    }
  }

  // Filtros por tipo dentro de Mis Cosas (solo cuando hay 2 o más tipos distintos)
  const presentKinds = [];
  for (const kind of MY_THING_FILTER_ORDER) {
    if (safeItems.some((it) => (it.kind || 'object') === kind)) {
      presentKinds.push(kind);
    }
  }
  const effectiveFilter = activeFilter !== 'all' && presentKinds.includes(activeFilter) ? activeFilter : 'all';

  if (filtersEl) {
    filtersEl.innerHTML = '';
    if (presentKinds.length >= 2) {
      filtersEl.hidden = false;
      const makeChip = (filterKey, label, count) => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = `template-filter-chip${effectiveFilter === filterKey ? ' is-active' : ''}`;
        chip.dataset.mythingFilter = filterKey;
        chip.textContent = `${label} (${count})`;
        chip.setAttribute('aria-pressed', effectiveFilter === filterKey ? 'true' : 'false');
        chip.addEventListener('click', (e) => {
          e.stopPropagation();
          onFilterChange?.(filterKey);
        });
        return chip;
      };
      filtersEl.appendChild(makeChip('all', 'Todos', safeItems.length));
      for (const kind of presentKinds) {
        const count = safeItems.filter((it) => (it.kind || 'object') === kind).length;
        const meta = MY_THING_KIND_META[kind] || MY_THING_KIND_META.object;
        filtersEl.appendChild(makeChip(kind, meta.plural, count));
      }
    } else {
      filtersEl.hidden = true;
    }
  }

  if (!listEl) return;
  listEl.innerHTML = '';

  const filtered = effectiveFilter === 'all'
    ? safeItems
    : safeItems.filter((it) => (it.kind || 'object') === effectiveFilter);

  if (!filtered.length) {
    const empty = document.createElement('div');
    empty.className = 'template-mythings-empty';
    empty.innerHTML = safeItems.length === 0
      ? `<strong>Aún no tienes modelos aquí</strong><span>En el estudio, selecciona un objeto, grupo o personaje y usa <em>Guardar en Mis Cosas</em> para tenerlo siempre a mano como plantilla.</span>`
      : `<strong>Sin elementos en este filtro</strong><span>Prueba con otra categoría de filtro arriba.</span>`;
    listEl.appendChild(empty);
    return;
  }

  const frag = document.createDocumentFragment();
  for (const item of filtered) {
    const tplKey = makeMyThingTemplateKey(item.id);
    const isActive = selectedTemplate === tplKey;
    const kind = item.kind || 'object';
    const kindMeta = MY_THING_KIND_META[kind] || MY_THING_KIND_META.object;

    const card = document.createElement('div');
    card.className = `template-option template-option--mything${isActive ? ' is-active' : ''}`;
    card.dataset.template = tplKey;
    card.dataset.mythingId = item.id;
    card.setAttribute('role', 'radio');
    card.setAttribute('tabindex', '0');
    card.setAttribute('aria-checked', isActive ? 'true' : 'false');

    const preview = document.createElement('span');
    preview.className = 'template-preview';
    preview.setAttribute('aria-hidden', 'true');
    if (item.previewDataUrl && /^data:image\//i.test(item.previewDataUrl)) {
      preview.classList.add('has-preview');
      const img = document.createElement('img');
      img.className = 'template-preview-img';
      img.src = item.previewDataUrl;
      img.alt = '';
      img.decoding = 'async';
      img.draggable = false;
      img.onerror = () => {
        preview.classList.remove('has-preview');
        img.remove();
        preview.insertAdjacentHTML('afterbegin', createFallbackSvg(kind));
      };
      preview.appendChild(img);
    } else {
      preview.insertAdjacentHTML('afterbegin', createFallbackSvg(kind));
    }

    const kindChip = document.createElement('span');
    kindChip.className = 'template-kind-chip';
    kindChip.textContent = kindMeta.label;
    kindChip.style.setProperty('--chip-color', kindMeta.color);
    preview.appendChild(kindChip);

    const check = document.createElement('span');
    check.className = 'template-check';
    check.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12" /></svg>`;
    preview.appendChild(check);

    const body = document.createElement('span');
    body.className = 'template-body';

    if (editingId && editingId === item.id) {
      const inp = document.createElement('input');
      inp.type = 'text';
      inp.className = 'template-inline-rename';
      inp.value = item.name || '';
      inp.maxLength = 80;
      let done = false;
      const commit = (save) => {
        if (done) return;
        done = true;
        onRename?.(item, save ? inp.value.trim() : null);
      };
      inp.addEventListener('click', (e) => e.stopPropagation());
      inp.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Enter') {
          e.preventDefault();
          commit(true);
        } else if (e.key === 'Escape') {
          e.preventDefault();
          commit(false);
        }
      });
      inp.addEventListener('blur', () => commit(true));
      body.appendChild(inp);
      requestAnimationFrame(() => {
        inp.focus();
        inp.select();
      });
    } else {
      const strong = document.createElement('strong');
      strong.textContent = item.name || 'Elemento';
      strong.title = item.name || '';
      body.appendChild(strong);
    }

    const small = document.createElement('small');
    small.textContent = item.summary || kindMeta.label;
    body.appendChild(small);

    const actions = document.createElement('div');
    actions.className = 'template-mything-actions';

    const btnRen = document.createElement('button');
    btnRen.type = 'button';
    btnRen.className = 'template-mything-btn';
    btnRen.title = 'Renombrar';
    btnRen.setAttribute('aria-label', `Renombrar ${item.name || 'elemento'}`);
    btnRen.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>`;
    btnRen.addEventListener('click', (e) => {
      e.stopPropagation();
      onRename?.(item, undefined, true);
    });

    const btnDel = document.createElement('button');
    btnDel.type = 'button';
    btnDel.className = 'template-mything-btn is-danger';
    btnDel.title = 'Eliminar de Mis Cosas';
    btnDel.setAttribute('aria-label', `Eliminar ${item.name || 'elemento'}`);
    btnDel.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>`;
    btnDel.addEventListener('click', (e) => {
      e.stopPropagation();
      onDelete?.(item);
    });

    actions.append(btnRen, btnDel);
    card.append(preview, body, actions);

    card.addEventListener('keydown', (e) => {
      if (e.target !== card) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onSelectTemplate?.(tplKey, card);
      }
    });

    frag.appendChild(card);
  }
  listEl.appendChild(frag);
}

export { renameMyThing, deleteMyThing };
