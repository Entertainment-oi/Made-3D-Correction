// Botón hamburguesa arrastrable para abrir y leer la consola dentro de la pantalla.

const STORAGE_POS_KEY = 'made3d_debug_console_pos_v1';
const MAX_ENTRIES = 400;
const DRAG_THRESHOLD_PX = 6;
const EDGE_MARGIN_PX = 8;

const state = {
  entries: [],
  filter: 'all',
  open: false,
  unreadErrors: 0,
  unreadWarns: 0,
  nextId: 1,
};

const listeners = new Set();

function formatTime(date) {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  const ms = String(date.getMilliseconds()).padStart(3, '0');
  return `${hh}:${mm}:${ss}.${ms}`;
}

function safeFormatArg(arg) {
  if (arg === undefined) return 'undefined';
  if (arg === null) return 'null';
  if (typeof arg === 'string') return arg;
  if (typeof arg === 'number' || typeof arg === 'boolean' || typeof arg === 'bigint' || typeof arg === 'symbol') {
    return String(arg);
  }
  if (arg instanceof Error) {
    return arg.stack ? String(arg.stack) : `${arg.name || 'Error'}: ${arg.message || ''}`;
  }
  if (typeof arg === 'object') {
    try {
      const seen = new WeakSet();
      return JSON.stringify(arg, (_key, value) => {
        if (typeof value === 'object' && value !== null) {
          if (seen.has(value)) return '[Circular]';
          seen.add(value);
        }
        if (value instanceof Error) {
          return { name: value.name, message: value.message, stack: value.stack };
        }
        return value;
      }, 2);
    } catch {
      try {
        return String(arg);
      } catch {
        return '[Object]';
      }
    }
  }
  try {
    return String(arg);
  } catch {
    return '[Valor]';
  }
}

function pushEntry(level, args) {
  const text = Array.isArray(args) ? args.map(safeFormatArg).join(' ') : safeFormatArg(args);
  const entry = {
    id: state.nextId++,
    level,
    time: formatTime(new Date()),
    text,
  };
  state.entries.push(entry);
  if (state.entries.length > MAX_ENTRIES) {
    state.entries.splice(0, state.entries.length - MAX_ENTRIES);
  }
  if (!state.open) {
    if (level === 'error') state.unreadErrors++;
    else if (level === 'warn') state.unreadWarns++;
  }
  listeners.forEach((fn) => {
    try {
      fn(entry);
    } catch (_) {}
  });
}

function installConsoleCapture() {
  if (typeof window === 'undefined' || window.__made3dDebugConsoleInstalled) return;
  window.__made3dDebugConsoleInstalled = true;

  const levels = ['log', 'info', 'debug', 'warn', 'error'];
  for (const level of levels) {
    const orig = typeof console[level] === 'function' ? console[level].bind(console) : null;
    console[level] = (...args) => {
      try {
        pushEntry(level, args);
      } catch (_) {}
      if (orig) {
        try {
          orig(...args);
        } catch (_) {}
      }
    };
  }

  window.addEventListener('error', (event) => {
    const loc = event?.filename ? ` (${event.filename}:${event.lineno || 0}:${event.colno || 0})` : '';
    const detail = event?.error || event?.message || 'Error desconocido';
    pushEntry('error', [detail, loc].filter(Boolean));
  });

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event?.reason;
    pushEntry('error', ['UnhandledRejection:', reason]);
  });
}

// Captura logs/errores desde el instante en que se importa el módulo.
installConsoleCapture();

function readSavedPos() {
  try {
    const raw = localStorage.getItem(STORAGE_POS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const x = Number(parsed?.x);
    const y = Number(parsed?.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    return { x, y };
  } catch {
    return null;
  }
}

function savePos(x, y) {
  try {
    localStorage.setItem(STORAGE_POS_KEY, JSON.stringify({ x: Math.round(x), y: Math.round(y) }));
  } catch (_) {}
}

function clampPos(x, y, size) {
  const vw = Math.max(120, window.innerWidth || document.documentElement.clientWidth || 360);
  const vh = Math.max(120, window.innerHeight || document.documentElement.clientHeight || 640);
  const maxX = Math.max(EDGE_MARGIN_PX, vw - size - EDGE_MARGIN_PX);
  const maxY = Math.max(EDGE_MARGIN_PX, vh - size - EDGE_MARGIN_PX);
  return {
    x: Math.min(maxX, Math.max(EDGE_MARGIN_PX, x)),
    y: Math.min(maxY, Math.max(EDGE_MARGIN_PX, y)),
  };
}

function createHamburgerSvg() {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2.2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('aria-hidden', 'true');
  for (const y of [6, 12, 18]) {
    const line = document.createElementNS(ns, 'line');
    line.setAttribute('x1', '4');
    line.setAttribute('y1', String(y));
    line.setAttribute('x2', '20');
    line.setAttribute('y2', String(y));
    svg.appendChild(line);
  }
  return svg;
}

function copyTextFallback(text) {
  if (typeof document === 'undefined') return false;
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', 'true');
  ta.style.position = 'fixed';
  ta.style.left = '-9999px';
  ta.style.top = '0';
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  ta.remove();
  return ok;
}

export function initDebugConsole() {
  if (typeof document === 'undefined' || !document.body) return;
  if (document.getElementById('m3d-debug-console-fab')) return;

  installConsoleCapture();

  const fab = document.createElement('button');
  fab.id = 'm3d-debug-console-fab';
  fab.type = 'button';
  fab.className = 'dbg-fab';
  fab.setAttribute('aria-label', 'Abrir consola de depuración (arrastrable)');
  fab.setAttribute('title', 'Consola (arrastra para mover)');
  fab.setAttribute('aria-expanded', 'false');
  fab.appendChild(createHamburgerSvg());

  const badge = document.createElement('span');
  badge.className = 'dbg-fab-badge';
  badge.hidden = true;
  fab.appendChild(badge);

  const panel = document.createElement('section');
  panel.id = 'm3d-debug-console-panel';
  panel.className = 'dbg-panel';
  panel.setAttribute('role', 'region');
  panel.setAttribute('aria-label', 'Consola de depuración');
  panel.hidden = true;

  const header = document.createElement('div');
  header.className = 'dbg-header';

  const title = document.createElement('div');
  title.className = 'dbg-title';
  title.append('Consola');
  const countEl = document.createElement('span');
  countEl.className = 'dbg-count';
  countEl.textContent = '0';
  title.appendChild(countEl);

  const filters = document.createElement('div');
  filters.className = 'dbg-filters';
  const filterDefs = [
    ['all', 'Todo'],
    ['log', 'Log'],
    ['warn', 'Warn'],
    ['error', 'Error'],
  ];
  const filterButtons = new Map();

  const actions = document.createElement('div');
  actions.className = 'dbg-actions';

  const copyBtn = document.createElement('button');
  copyBtn.type = 'button';
  copyBtn.className = 'dbg-btn';
  copyBtn.textContent = 'Copiar';

  const clearBtn = document.createElement('button');
  clearBtn.type = 'button';
  clearBtn.className = 'dbg-btn';
  clearBtn.textContent = 'Limpiar';

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'dbg-btn dbg-btn-close';
  closeBtn.textContent = '✕';
  closeBtn.setAttribute('aria-label', 'Cerrar consola');

  actions.append(copyBtn, clearBtn, closeBtn);
  header.append(title, filters, actions);

  const body = document.createElement('div');
  body.className = 'dbg-body';

  panel.append(header, body);
  document.body.append(fab, panel);

  const FAB_SIZE = 44;
  let pos = readSavedPos();
  if (!pos) {
    pos = {
      x: (window.innerWidth || 360) - FAB_SIZE - 14,
      y: Math.max(64, (window.innerHeight || 640) * 0.42),
    };
  }
  const applyPos = (x, y) => {
    pos = clampPos(x, y, FAB_SIZE);
    fab.style.left = `${Math.round(pos.x)}px`;
    fab.style.top = `${Math.round(pos.y)}px`;
  };
  applyPos(pos.x, pos.y);

  const getFilteredEntries = () => {
    if (state.filter === 'all') return state.entries;
    if (state.filter === 'log') {
      return state.entries.filter((e) => e.level === 'log' || e.level === 'info' || e.level === 'debug');
    }
    return state.entries.filter((e) => e.level === state.filter);
  };

  const syncBadge = () => {
    if (state.open) {
      badge.hidden = true;
      return;
    }
    if (state.unreadErrors > 0) {
      badge.hidden = false;
      badge.className = 'dbg-fab-badge';
      badge.textContent = state.unreadErrors > 99 ? '99+' : String(state.unreadErrors);
    } else if (state.unreadWarns > 0) {
      badge.hidden = false;
      badge.className = 'dbg-fab-badge is-warn';
      badge.textContent = state.unreadWarns > 99 ? '99+' : String(state.unreadWarns);
    } else {
      badge.hidden = true;
    }
  };

  const buildRow = (entry) => {
    const row = document.createElement('div');
    row.className = `dbg-row is-${entry.level}`;

    const meta = document.createElement('span');
    meta.className = 'dbg-meta';
    meta.textContent = entry.time;

    const lvl = document.createElement('span');
    lvl.className = 'dbg-level';
    lvl.textContent = entry.level;

    const msg = document.createElement('span');
    msg.className = 'dbg-msg';
    msg.textContent = entry.text;

    row.append(meta, lvl, msg);
    return row;
  };

  const isNearBottom = () => body.scrollHeight - body.scrollTop - body.clientHeight < 40;

  const renderAll = () => {
    const list = getFilteredEntries();
    countEl.textContent = String(list.length);
    body.textContent = '';
    if (!list.length) {
      const empty = document.createElement('div');
      empty.className = 'dbg-empty';
      empty.textContent = 'Sin mensajes registrados todavía.';
      body.appendChild(empty);
      return;
    }
    const frag = document.createDocumentFragment();
    for (const entry of list) {
      frag.appendChild(buildRow(entry));
    }
    body.appendChild(frag);
    body.scrollTop = body.scrollHeight;
  };

  const setOpen = (nextOpen) => {
    state.open = Boolean(nextOpen);
    panel.hidden = !state.open;
    fab.classList.toggle('is-open', state.open);
    fab.setAttribute('aria-expanded', state.open ? 'true' : 'false');
    if (state.open) {
      state.unreadErrors = 0;
      state.unreadWarns = 0;
      renderAll();
    }
    syncBadge();
  };

  for (const [key, label] of filterDefs) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `dbg-btn${state.filter === key ? ' is-active' : ''}`;
    btn.textContent = label;
    btn.addEventListener('click', () => {
      state.filter = key;
      for (const [k, el] of filterButtons.entries()) {
        el.classList.toggle('is-active', k === key);
      }
      renderAll();
    });
    filterButtons.set(key, btn);
    filters.appendChild(btn);
  }

  let copyResetTimer = 0;
  copyBtn.addEventListener('click', async () => {
    const list = getFilteredEntries();
    const payload = list.map((e) => `[${e.time}] [${e.level.toUpperCase()}] ${e.text}`).join('\n');
    let ok = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(payload);
        ok = true;
      } else {
        ok = copyTextFallback(payload);
      }
    } catch {
      ok = copyTextFallback(payload);
    }
    copyBtn.textContent = ok ? 'Copiado' : 'Error';
    if (copyResetTimer) clearTimeout(copyResetTimer);
    copyResetTimer = setTimeout(() => {
      copyBtn.textContent = 'Copiar';
    }, 1400);
  });

  clearBtn.addEventListener('click', () => {
    state.entries.length = 0;
    state.unreadErrors = 0;
    state.unreadWarns = 0;
    syncBadge();
    renderAll();
  });

  closeBtn.addEventListener('click', () => setOpen(false));

  // Arrastre por pantalla con Pointer Events (mouse + touch)
  let pointerId = null;
  let startClientX = 0;
  let startClientY = 0;
  let startLeft = 0;
  let startTop = 0;
  let dragged = false;

  const endDrag = (ev, cancelled = false) => {
    if (pointerId === null || (ev && ev.pointerId !== pointerId)) return;
    const wasDragged = dragged;
    pointerId = null;
    dragged = false;
    fab.classList.remove('is-dragging');
    try {
      if (ev && fab.hasPointerCapture?.(ev.pointerId)) {
        fab.releasePointerCapture(ev.pointerId);
      }
    } catch (_) {}
    if (wasDragged) {
      savePos(pos.x, pos.y);
    } else if (!cancelled) {
      setOpen(!state.open);
    }
  };

  fab.addEventListener('pointerdown', (ev) => {
    if (ev.button !== undefined && ev.button !== 0 && ev.pointerType === 'mouse') return;
    pointerId = ev.pointerId;
    startClientX = ev.clientX;
    startClientY = ev.clientY;
    startLeft = pos.x;
    startTop = pos.y;
    dragged = false;
    try {
      fab.setPointerCapture?.(ev.pointerId);
    } catch (_) {}
  });

  fab.addEventListener('pointermove', (ev) => {
    if (pointerId === null || ev.pointerId !== pointerId) return;
    const dx = ev.clientX - startClientX;
    const dy = ev.clientY - startClientY;
    if (!dragged && Math.hypot(dx, dy) >= DRAG_THRESHOLD_PX) {
      dragged = true;
      fab.classList.add('is-dragging');
    }
    if (dragged) {
      ev.preventDefault();
      applyPos(startLeft + dx, startTop + dy);
    }
  });

  fab.addEventListener('pointerup', (ev) => endDrag(ev, false));
  fab.addEventListener('pointercancel', (ev) => endDrag(ev, true));

  fab.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter' || ev.key === ' ') {
      ev.preventDefault();
      setOpen(!state.open);
    }
  });

  window.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && state.open) {
      setOpen(false);
    }
  });

  const handleResize = () => applyPos(pos.x, pos.y);
  window.addEventListener('resize', handleResize);
  window.addEventListener('orientationchange', handleResize);

  listeners.add((entry) => {
    syncBadge();
    if (!state.open) return;
    const list = getFilteredEntries();
    countEl.textContent = String(list.length);
    const matches =
      state.filter === 'all' ||
      (state.filter === 'log'
        ? entry.level === 'log' || entry.level === 'info' || entry.level === 'debug'
        : entry.level === state.filter);
    if (!matches) return;
    const stick = isNearBottom();
    const empty = body.querySelector('.dbg-empty');
    if (empty) empty.remove();
    body.appendChild(buildRow(entry));
    while (body.childElementCount > MAX_ENTRIES) {
      body.firstElementChild?.remove();
    }
    if (stick) {
      body.scrollTop = body.scrollHeight;
    }
  });

  syncBadge();
}
