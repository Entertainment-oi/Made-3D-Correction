import { PAINT_DEFAULT_PALETTE, parseHexColor, rgbToHex } from '../../src/modules/paint.js';

export const COLOR_HISTORY_KEY = 'made3d_color_history_v1';
export const COLOR_PALETTES_KEY = 'made3d_color_palettes_v1';
export const MAX_COLOR_HISTORY = 20;

const DEFAULT_CATEGORIES = [
  {
    id: 'cat-favoritos',
    name: 'Favoritos',
    colors: ['#ef4444', '#f59e0b', '#22c55e', '#38bdf8', '#a855f7', '#ffffff'],
  },
  {
    id: 'cat-piel',
    name: 'Piel y tonos',
    colors: ['#fde4cf', '#f5c7a3', '#e0ac69', '#c68642', '#8d5524', '#4a2c17'],
  },
];

let _historyCache = null;
let _palettesCache = null;
const _listeners = new Set();

function makeId(prefix = 'cat') {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function normalizeHex6(raw) {
  const s = String(raw || '').trim();
  if (!s) return null;
  const withHash = s.startsWith('#') ? s : `#${s}`;
  if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(withHash)) return null;
  const [r, g, b] = parseHexColor(withHash);
  return rgbToHex(r, g, b).toLowerCase();
}

function safeReadStorage(key) {
  if (typeof localStorage === 'undefined') return null;
  try {
    return localStorage.getItem(key);
  } catch (_) {
    return null;
  }
}

function safeWriteStorage(key, value) {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(key, value);
  } catch (_) {}
}

function notifyListeners(kind) {
  for (const fn of _listeners) {
    try {
      fn(kind);
    } catch (_) {}
  }
}

export function subscribeColorPaletteChanges(fn) {
  if (typeof fn !== 'function') return () => {};
  _listeners.add(fn);
  return () => _listeners.delete(fn);
}

// ============================================================
// HISTORIAL (últimos 20 colores usados)
// ============================================================
export function getColorHistory() {
  if (_historyCache) return _historyCache.slice();
  const raw = safeReadStorage(COLOR_HISTORY_KEY);
  const list = [];
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          const hex = normalizeHex6(item);
          if (hex && !list.includes(hex)) {
            list.push(hex);
            if (list.length >= MAX_COLOR_HISTORY) break;
          }
        }
      }
    } catch (_) {}
  }
  _historyCache = list;
  return _historyCache.slice();
}

export function recordColorHistory(rawHex) {
  const hex = normalizeHex6(rawHex);
  if (!hex) return false;
  const current = getColorHistory();
  if (current[0] === hex) return false;
  const next = [hex, ...current.filter((c) => c !== hex)].slice(0, MAX_COLOR_HISTORY);
  _historyCache = next;
  safeWriteStorage(COLOR_HISTORY_KEY, JSON.stringify(next));
  notifyListeners('history');
  return true;
}

export function clearColorHistory() {
  _historyCache = [];
  safeWriteStorage(COLOR_HISTORY_KEY, '[]');
  notifyListeners('history');
}

// ============================================================
// PALETAS PERSONALIZADAS POR CATEGORÍA
// ============================================================
function sanitizeCategory(cat, idx = 0) {
  const name = String(cat?.name || `Categoría ${idx + 1}`).trim().slice(0, 36) || `Categoría ${idx + 1}`;
  const rawColors = Array.isArray(cat?.colors) ? cat.colors : [];
  const colors = [];
  for (const item of rawColors) {
    const hex = normalizeHex6(item);
    if (hex && !colors.includes(hex)) colors.push(hex);
  }
  return {
    id: String(cat?.id || makeId('cat')),
    name,
    colors,
  };
}

function clonePaletteData(data) {
  return {
    activeCategoryId: data.activeCategoryId,
    categories: data.categories.map((c) => ({ ...c, colors: c.colors.slice() })),
  };
}

function savePaletteData(data) {
  _palettesCache = data;
  safeWriteStorage(COLOR_PALETTES_KEY, JSON.stringify(data));
  notifyListeners('palettes');
}

export function getPaletteData() {
  if (_palettesCache) return clonePaletteData(_palettesCache);
  const raw = safeReadStorage(COLOR_PALETTES_KEY);
  let categories = null;
  let activeCategoryId = '';
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed?.categories)) {
        categories = parsed.categories.map((c, i) => sanitizeCategory(c, i));
        activeCategoryId = String(parsed.activeCategoryId || '');
      }
    } catch (_) {}
  }
  if (!categories || categories.length === 0) {
    categories = DEFAULT_CATEGORIES.map((c, i) => sanitizeCategory(c, i));
  }
  if (!categories.some((c) => c.id === activeCategoryId)) {
    activeCategoryId = categories[0]?.id || '';
  }
  _palettesCache = { activeCategoryId, categories };
  return clonePaletteData(_palettesCache);
}

export function setActivePaletteCategory(categoryId) {
  const data = getPaletteData();
  if (!data.categories.some((c) => c.id === categoryId)) return data;
  data.activeCategoryId = categoryId;
  savePaletteData(data);
  return clonePaletteData(data);
}

export function addPaletteCategory(name, initialColors = []) {
  const data = getPaletteData();
  const cat = sanitizeCategory({ id: makeId('cat'), name, colors: initialColors }, data.categories.length);
  data.categories.push(cat);
  data.activeCategoryId = cat.id;
  savePaletteData(data);
  return cat;
}

export function renamePaletteCategory(categoryId, nextName) {
  const trimmed = String(nextName || '').trim().slice(0, 36);
  if (!trimmed) return false;
  const data = getPaletteData();
  const cat = data.categories.find((c) => c.id === categoryId);
  if (!cat) return false;
  cat.name = trimmed;
  savePaletteData(data);
  return true;
}

export function deletePaletteCategory(categoryId) {
  const data = getPaletteData();
  if (data.categories.length <= 1) return false;
  const next = data.categories.filter((c) => c.id !== categoryId);
  if (next.length === data.categories.length) return false;
  data.categories = next;
  if (!data.categories.some((c) => c.id === data.activeCategoryId)) {
    data.activeCategoryId = data.categories[0].id;
  }
  savePaletteData(data);
  return true;
}

export function addColorToCategory(categoryId, rawHex) {
  const hex = normalizeHex6(rawHex);
  if (!hex) return false;
  const data = getPaletteData();
  const cat = data.categories.find((c) => c.id === categoryId) || data.categories[0];
  if (!cat) return false;
  if (cat.colors.includes(hex)) return false;
  cat.colors.push(hex);
  savePaletteData(data);
  return true;
}

export function removeColorFromCategory(categoryId, rawHex) {
  const hex = normalizeHex6(rawHex);
  if (!hex) return false;
  const data = getPaletteData();
  const cat = data.categories.find((c) => c.id === categoryId);
  if (!cat) return false;
  const next = cat.colors.filter((c) => c !== hex);
  if (next.length === cat.colors.length) return false;
  cat.colors = next;
  savePaletteData(data);
  return true;
}

// ============================================================
// IMPORTAR / EXPORTAR PALETAS (.json, .hex, .gpl, .pal)
// ============================================================
function baseNameWithoutExt(filename) {
  return String(filename || 'Importada')
    .replace(/^.*[\\/]/, '')
    .replace(/\.[^.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .trim()
    .slice(0, 36) || 'Importada';
}

export function parseImportedPaletteText(rawText, filename = 'palette.json') {
  const text = String(rawText || '').replace(/^\uFEFF/, '').trim();
  if (!text) return [];
  const lowerName = String(filename || '').toLowerCase();
  const fallbackName = baseNameWithoutExt(filename);

  // 1. JSON (.json): soporta { categories: [{ name, colors }] }, { name, colors }, o ["#RRGGBB", ...]
  if (lowerName.endsWith('.json') || text.startsWith('{') || text.startsWith('[')) {
    try {
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed)) {
        const colors = parsed.map(normalizeHex6).filter(Boolean);
        return colors.length ? [{ name: fallbackName, colors: [...new Set(colors)] }] : [];
      }
      if (Array.isArray(parsed?.categories)) {
        return parsed.categories
          .map((c, i) => ({
            name: String(c?.name || `${fallbackName} ${i + 1}`).trim().slice(0, 36) || `${fallbackName} ${i + 1}`,
            colors: [...new Set((Array.isArray(c?.colors) ? c.colors : []).map(normalizeHex6).filter(Boolean))],
          }))
          .filter((c) => c.colors.length > 0);
      }
      if (Array.isArray(parsed?.colors)) {
        const colors = [...new Set(parsed.colors.map(normalizeHex6).filter(Boolean))];
        return colors.length
          ? [{ name: String(parsed.name || fallbackName).trim().slice(0, 36) || fallbackName, colors }]
          : [];
      }
    } catch (_) {
      // continuar con parsers de texto plano si no era JSON válido
    }
  }

  const lines = text.split(/\r?\n/);

  // 2. GIMP / Aseprite / Krita Palette (.gpl)
  if (lowerName.endsWith('.gpl') || /^GIMP Palette/i.test(lines[0] || '')) {
    let palName = fallbackName;
    const colors = [];
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#') || /^GIMP Palette/i.test(line) || /^Columns:/i.test(line)) continue;
      const nameMatch = /^Name:\s*(.+)$/i.exec(line);
      if (nameMatch) {
        palName = nameMatch[1].trim().slice(0, 36) || fallbackName;
        continue;
      }
      const rgbMatch = /^(\d{1,3})\s+(\d{1,3})\s+(\d{1,3})(?:\s|$)/.exec(line);
      if (rgbMatch) {
        const hex = rgbToHex(Number(rgbMatch[1]), Number(rgbMatch[2]), Number(rgbMatch[3])).toLowerCase();
        if (!colors.includes(hex)) colors.push(hex);
      }
    }
    return colors.length ? [{ name: palName, colors }] : [];
  }

  // 3. JASC-PAL (.pal)
  if (lowerName.endsWith('.pal') || /^JASC-PAL/i.test(lines[0] || '')) {
    const colors = [];
    for (const rawLine of lines) {
      const line = rawLine.trim();
      const rgbMatch = /^(\d{1,3})\s+(\d{1,3})\s+(\d{1,3})$/.exec(line);
      if (rgbMatch) {
        const hex = rgbToHex(Number(rgbMatch[1]), Number(rgbMatch[2]), Number(rgbMatch[3])).toLowerCase();
        if (!colors.includes(hex)) colors.push(hex);
      }
    }
    return colors.length ? [{ name: fallbackName, colors }] : [];
  }

  // 4. Lista .hex / .txt (uno o varios códigos #RRGGBB o RRGGBB por línea)
  const colors = [];
  for (const rawLine of lines) {
    const line = rawLine.replace(/[;/].*$/, '').trim();
    if (!line) continue;
    const matches = line.match(/#?[0-9a-f]{6}\b/gi) || [];
    for (const m of matches) {
      const hex = normalizeHex6(m);
      if (hex && !colors.includes(hex)) colors.push(hex);
    }
  }
  return colors.length ? [{ name: fallbackName, colors }] : [];
}

export function importPaletteCategories(categoriesToImport) {
  if (!Array.isArray(categoriesToImport) || categoriesToImport.length === 0) {
    return { addedCategories: 0, addedColors: 0 };
  }
  const data = getPaletteData();
  let addedCategories = 0;
  let addedColors = 0;
  for (const item of categoriesToImport) {
    const cat = sanitizeCategory({ id: makeId('cat'), name: item.name, colors: item.colors }, data.categories.length);
    if (!cat.colors.length) continue;
    data.categories.push(cat);
    data.activeCategoryId = cat.id;
    addedCategories++;
    addedColors += cat.colors.length;
  }
  if (addedCategories > 0) savePaletteData(data);
  return { addedCategories, addedColors };
}

export function buildPaletteExportJson() {
  const data = getPaletteData();
  return JSON.stringify(
    {
      format: 'made3d-palette',
      version: 1,
      categories: data.categories.map((c) => ({ name: c.name, colors: c.colors })),
    },
    null,
    2
  );
}

// ============================================================
// WIDGET REUTILIZABLE DE PESTAÑAS (Rápido / Historial / Paleta)
// ============================================================
export function createColorTabsWidget({
  quickColorsProvider = () => PAINT_DEFAULT_PALETTE,
  getCurrentHex = () => '#ef4444',
  onSelectHex = () => {},
  onLayoutChange = () => {},
  swatchDataAttr = 'data-cp-swatch',
  gridId = '',
} = {}) {
  const root = document.createElement('div');
  root.className = 'm3d-cp-tabs-wrap';

  const tabBar = document.createElement('div');
  tabBar.className = 'm3d-cp-tabbar';
  tabBar.setAttribute('role', 'tablist');

  const tabsDef = [
    { id: 'quick', label: 'Rápido' },
    { id: 'history', label: 'Historial' },
    { id: 'palette', label: 'Paleta' },
  ];

  let activeTab = 'quick';
  let editMode = false;
  let inlineMode = null; // null | 'new-cat' | 'rename-cat'
  let statusMsg = '';
  let statusTimer = 0;

  const tabBtns = new Map();
  for (const def of tabsDef) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'm3d-cp-tab';
    btn.dataset.cpTab = def.id;
    btn.setAttribute('role', 'tab');
    btn.textContent = def.label;
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (activeTab === def.id) return;
      activeTab = def.id;
      inlineMode = null;
      editMode = false;
      render();
      onLayoutChange();
    });
    tabBtns.set(def.id, btn);
    tabBar.appendChild(btn);
  }

  const panel = document.createElement('div');
  panel.className = 'm3d-cp-tabpanel';
  panel.setAttribute('role', 'tabpanel');

  const fileInput = document.createElement('input');
  fileInput.type = 'file';
  fileInput.accept = '.json,.hex,.gpl,.pal,.txt';
  fileInput.className = 'sr-only';
  fileInput.addEventListener('change', async (e) => {
    const file = e.target?.files?.[0];
    fileInput.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseImportedPaletteText(text, file.name);
      if (!parsed.length) {
        showStatus('Formato no válido o sin colores.');
        return;
      }
      const { addedCategories, addedColors } = importPaletteCategories(parsed);
      activeTab = 'palette';
      showStatus(
        addedCategories === 1
          ? `Importados ${addedColors} colores.`
          : `Importadas ${addedCategories} categorías (${addedColors}).`
      );
      render();
      onLayoutChange();
    } catch (_) {
      showStatus('No se pudo leer el archivo.');
    }
  });

  root.append(tabBar, panel, fileInput);

  function showStatus(msg) {
    statusMsg = String(msg || '');
    if (statusTimer) clearTimeout(statusTimer);
    render();
    onLayoutChange();
    if (statusMsg) {
      statusTimer = setTimeout(() => {
        statusMsg = '';
        render();
        onLayoutChange();
      }, 2800);
    }
  }

  function buildSwatchGrid(colors, { removable = false, categoryId = '', useGridId = false } = {}) {
    const grid = document.createElement('div');
    grid.className = 'm3d-cp-grid';
    if (useGridId && gridId) grid.id = gridId;
    const current = normalizeHex6(getCurrentHex()) || '';

    for (const hex of colors) {
      const norm = normalizeHex6(hex);
      if (!norm) continue;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'm3d-cp-swatch';
      if (norm === current) btn.classList.add('is-active');
      btn.setAttribute(swatchDataAttr, norm);
      btn.style.background = norm;
      btn.title = removable ? `Quitar ${norm.toUpperCase()}` : norm.toUpperCase();
      btn.setAttribute('aria-label', removable ? `Quitar color ${norm.toUpperCase()}` : `Color ${norm.toUpperCase()}`);
      if (removable) {
        btn.classList.add('is-removable');
        const badge = document.createElement('span');
        badge.className = 'm3d-cp-swatch-del';
        badge.textContent = '×';
        badge.setAttribute('aria-hidden', 'true');
        btn.appendChild(badge);
      }
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (removable && categoryId) {
          removeColorFromCategory(categoryId, norm);
          return;
        }
        onSelectHex(norm);
        syncActive();
      });
      grid.appendChild(btn);
    }
    return grid;
  }

  function syncActive(explicitHex = null) {
    const current = normalizeHex6(explicitHex ?? getCurrentHex()) || '';
    root.querySelectorAll(`[${swatchDataAttr}]`).forEach((btn) => {
      const val = normalizeHex6(btn.getAttribute(swatchDataAttr)) || '';
      btn.classList.toggle('is-active', Boolean(current && val === current));
    });
  }

  function renderQuickTab() {
    const colors = quickColorsProvider() || PAINT_DEFAULT_PALETTE;
    panel.appendChild(buildSwatchGrid(colors, { useGridId: true }));
  }

  function renderHistoryTab() {
    const history = getColorHistory();
    const metaRow = document.createElement('div');
    metaRow.className = 'm3d-cp-toolbar';

    const countEl = document.createElement('span');
    countEl.className = 'm3d-cp-meta';
    countEl.textContent = `${history.length}/${MAX_COLOR_HISTORY} recientes`;
    metaRow.appendChild(countEl);

    if (history.length > 0) {
      const clearBtn = document.createElement('button');
      clearBtn.type = 'button';
      clearBtn.className = 'm3d-cp-mini-btn';
      clearBtn.textContent = 'Limpiar';
      clearBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        clearColorHistory();
        onLayoutChange();
      });
      metaRow.appendChild(clearBtn);
    }
    panel.appendChild(metaRow);

    if (!history.length) {
      const empty = document.createElement('div');
      empty.className = 'm3d-cp-empty';
      empty.textContent = 'Aquí aparecerán los últimos 20 colores que uses.';
      panel.appendChild(empty);
      return;
    }

    panel.appendChild(buildSwatchGrid(history));
  }

  function renderPaletteTab() {
    const data = getPaletteData();
    const activeCat =
      data.categories.find((c) => c.id === data.activeCategoryId) || data.categories[0];

    // Row 1: selector de categoría + acciones de categoría
    const catRow = document.createElement('div');
    catRow.className = 'm3d-cp-toolbar';

    const sel = document.createElement('select');
    sel.className = 'm3d-cp-select';
    sel.setAttribute('aria-label', 'Categoría de paleta');
    for (const c of data.categories) {
      const opt = document.createElement('option');
      opt.value = c.id;
      opt.textContent = `${c.name} (${c.colors.length})`;
      opt.selected = c.id === activeCat?.id;
      sel.appendChild(opt);
    }
    sel.addEventListener('change', (e) => {
      e.stopPropagation();
      inlineMode = null;
      setActivePaletteCategory(sel.value);
      onLayoutChange();
    });

    const newCatBtn = document.createElement('button');
    newCatBtn.type = 'button';
    newCatBtn.className = 'm3d-cp-mini-btn';
    newCatBtn.title = 'Nueva categoría';
    newCatBtn.textContent = '+ Cat';
    newCatBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      inlineMode = inlineMode === 'new-cat' ? null : 'new-cat';
      render();
      onLayoutChange();
    });

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'm3d-cp-mini-btn';
    if (editMode) editBtn.classList.add('is-active');
    editBtn.title = 'Editar categoría o quitar colores';
    editBtn.textContent = editMode ? 'Listo' : 'Editar';
    editBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      editMode = !editMode;
      if (!editMode && inlineMode === 'rename-cat') inlineMode = null;
      render();
      onLayoutChange();
    });

    catRow.append(sel, newCatBtn, editBtn);
    panel.appendChild(catRow);

    // Inline form: nueva categoría o renombrar
    if (inlineMode === 'new-cat' || inlineMode === 'rename-cat') {
      const form = document.createElement('div');
      form.className = 'm3d-cp-inline-form';
      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'm3d-cp-inline-input';
      input.maxLength = 36;
      input.autocomplete = 'off';
      input.autocapitalize = 'off';
      input.spellcheck = false;
      input.placeholder = inlineMode === 'new-cat' ? 'Nombre de categoría...' : 'Nuevo nombre...';
      input.value = inlineMode === 'rename-cat' ? activeCat?.name || '' : '';

      const submitForm = () => {
        const val = input.value.trim();
        if (!val) return;
        if (inlineMode === 'new-cat') {
          addPaletteCategory(val, []);
        } else if (activeCat) {
          renamePaletteCategory(activeCat.id, val);
        }
        inlineMode = null;
        render();
        onLayoutChange();
      };

      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          submitForm();
        } else if (e.key === 'Escape') {
          inlineMode = null;
          render();
          onLayoutChange();
        }
      });

      const okBtn = document.createElement('button');
      okBtn.type = 'button';
      okBtn.className = 'm3d-cp-mini-btn is-accent';
      okBtn.textContent = 'OK';
      okBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        submitForm();
      });

      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'm3d-cp-mini-btn';
      cancelBtn.textContent = '×';
      cancelBtn.setAttribute('aria-label', 'Cancelar');
      cancelBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        inlineMode = null;
        render();
        onLayoutChange();
      });

      form.append(input, okBtn, cancelBtn);
      panel.appendChild(form);
      queueMicrotask(() => input.focus());
    }

    // Acciones de edición de categoría
    if (editMode && activeCat && inlineMode !== 'rename-cat') {
      const editRow = document.createElement('div');
      editRow.className = 'm3d-cp-toolbar';

      const renameBtn = document.createElement('button');
      renameBtn.type = 'button';
      renameBtn.className = 'm3d-cp-mini-btn';
      renameBtn.textContent = 'Renombrar';
      renameBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        inlineMode = 'rename-cat';
        render();
        onLayoutChange();
      });
      editRow.appendChild(renameBtn);

      if (data.categories.length > 1) {
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'm3d-cp-mini-btn is-danger';
        delBtn.textContent = 'Borrar cat.';
        delBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          deletePaletteCategory(activeCat.id);
          editMode = false;
          onLayoutChange();
        });
        editRow.appendChild(delBtn);
      }

      panel.appendChild(editRow);
    }

    // Cuadrícula de colores de la categoría
    if (activeCat?.colors.length) {
      panel.appendChild(
        buildSwatchGrid(activeCat.colors, {
          removable: editMode,
          categoryId: activeCat.id,
        })
      );
    } else {
      const empty = document.createElement('div');
      empty.className = 'm3d-cp-empty';
      empty.textContent = 'Categoría vacía. Usa "+ Color" para guardar el actual.';
      panel.appendChild(empty);
    }

    // Row inferior: + Color actual | Importar | Exportar
    const actRow = document.createElement('div');
    actRow.className = 'm3d-cp-actions';

    const addColorBtn = document.createElement('button');
    addColorBtn.type = 'button';
    addColorBtn.className = 'm3d-cp-mini-btn is-accent';
    addColorBtn.textContent = '+ Color';
    addColorBtn.title = 'Guardar color actual en esta categoría';
    addColorBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!activeCat) return;
      const cur = getCurrentHex();
      const added = addColorToCategory(activeCat.id, cur);
      recordColorHistory(cur);
      showStatus(added ? 'Guardado en paleta.' : 'Ya está en esta categoría.');
    });

    const importBtn = document.createElement('button');
    importBtn.type = 'button';
    importBtn.className = 'm3d-cp-mini-btn';
    importBtn.textContent = 'Importar';
    importBtn.title = 'Importar paleta (.json, .hex, .gpl, .pal)';
    importBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      fileInput.click();
    });

    const exportBtn = document.createElement('button');
    exportBtn.type = 'button';
    exportBtn.className = 'm3d-cp-mini-btn';
    exportBtn.textContent = 'Exportar';
    exportBtn.title = 'Descargar paletas en formato JSON';
    exportBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (typeof document === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') return;
      const blob = new Blob([buildPaletteExportJson()], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'made3d-paletas.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showStatus('Exportado como JSON.');
    });

    actRow.append(addColorBtn, importBtn, exportBtn);
    panel.appendChild(actRow);

    if (statusMsg) {
      const st = document.createElement('div');
      st.className = 'm3d-cp-status';
      st.textContent = statusMsg;
      panel.appendChild(st);
    }
  }

  function render() {
    for (const [id, btn] of tabBtns.entries()) {
      const isAct = id === activeTab;
      btn.classList.toggle('is-active', isAct);
      btn.setAttribute('aria-selected', String(isAct));
    }
    panel.innerHTML = '';
    if (activeTab === 'quick') renderQuickTab();
    else if (activeTab === 'history') renderHistoryTab();
    else renderPaletteTab();
  }

  const unsub = subscribeColorPaletteChanges((kind) => {
    if ((kind === 'history' && activeTab === 'history') || (kind === 'palettes' && activeTab === 'palette')) {
      render();
      onLayoutChange();
    }
  });

  render();

  return {
    root,
    render,
    syncActive,
    destroy: () => {
      unsub();
      if (statusTimer) clearTimeout(statusTimer);
    },
    setTab: (tabId) => {
      if (!tabBtns.has(tabId)) return;
      activeTab = tabId;
      inlineMode = null;
      render();
      onLayoutChange();
    },
  };
}
