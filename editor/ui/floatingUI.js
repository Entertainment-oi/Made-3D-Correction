import { initBlenderMenus } from './blenderMenus.js';
import { clientToViewportPoint } from '../../made3d.module.js';
import { initCameraFilters } from '../media/cameraFilters.js';
import { initMediaTabs } from '../media/mediaTabs.js';
import { syncRangeVisual } from './rangeControls.js';

// Ajustes rápidos: cada control maneja el original, así se reutiliza su lógica.
const SETTINGS = {
  view: ['Visualización', [
    ['grid-visible', 'Rejilla'],
    ['floor-visible', 'Piso de sombras'],
    ['btn-ctx-shadows', 'Sombras'],
  ]],
  sun: ['Sol / Iluminación', [
    ['neutral-lighting', 'Modo neutro'],
    ['dir-enabled', 'Activar Sol'],
    ['dir-intensity', 'Intensidad'],
    ['dir-color', 'Color del Sol'],
    ['dir-shadows', 'Sombras del Sol'],
    ['dir-shadow-res', 'Resolución sombra'],
    ['dir-shadow-soft', 'Suavizado sombra'],
    ['dir-orbit', 'Orbitar sol'],
  ]],
  world: ['Fondo y Mundo', [
    ['bg-mode', 'Fondo'],
    ['bg-color', 'Color de fondo'],
    ['fog-enabled', 'Niebla'],
    ['fog-far', 'Distancia niebla'],
  ]],
  camera: ['Cámara', [
    ['camera-type', 'Tipo'],
    ['camera-fov', 'Campo de visión'],
  ]],
  perf: ['Rendimiento', [
    ['render-quality', 'Calidad'],
    ['render-backend', 'Motor gráfico'],
    ['pixelate-on-rotate', 'Pixelar al rotar'],
  ]],
  gizmo: ['Visor y Gizmo', [
    ['gizmo-style-select', 'Estilo de gizmo'],
    ['btn-space', 'Espacio Local / Mundo'],
    ['btn-snap', 'Ajuste (Snap)'],
    ['btn-edit-pivot', 'Editar pivote'],
  ]],
};

const PROPERTIES_GROUPS = [
  ['gizmo', 'Visor'],
  ['view', 'Vista'],
  ['sun', 'Sol'],
  ['world', 'Mundo'],
  ['camera', 'Cámara'],
  ['perf', 'Rendimiento'],
];

const TABS = [
  ['object', 'Objeto'],
  ['modifiers', 'Modificadores'],
  ['constraints', 'Restricciones'],
  ['physics', 'Físicas'],
  ['properties', 'Propiedades'],
];

const ICONS = {
  object: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9"/>',
  modifiers: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
  constraints: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  physics: '<circle cx="12" cy="12" r="2.6"/><ellipse cx="12" cy="12" rx="9" ry="3.8" transform="rotate(-35 12 12)"/><ellipse cx="12" cy="12" rx="9" ry="3.8" transform="rotate(35 12 12)"/>',
  properties: '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>',
  gizmo: '<path d="M12 3v18M3 12h18"/><circle cx="12" cy="12" r="4"/>',
  view: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/>',
  world: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
  camera: '<rect x="3" y="6" width="13" height="12" rx="2"/><path d="M16 10l5-3v10l-5-3z"/>',
  perf: '<path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"/>',
};

function formatRangeVal(id, raw) {
  const num = Number(raw);
  if (!Number.isFinite(num)) return String(raw);
  if (id === 'camera-fov') return `${Math.round(num)}°`;
  if (id === 'fog-far') return String(Math.round(num));
  return Number.isInteger(num) ? String(num) : num.toFixed(2).replace(/0$/, '');
}

function buildSettingRow(id, label) {
  const real = document.getElementById(id);
  if (!real) return null;

  const isSelect = real.tagName === 'SELECT';
  const isButton = real.tagName === 'BUTTON';
  const isToggleBtn = isButton && real.hasAttribute('aria-checked');
  const isActionBtn = isButton && !isToggleBtn;

  if (isActionBtn) {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = `dock-set-row is-action${real.classList.contains('is-active') ? ' is-on' : ''}`;
    const textEl = document.createElement('span');
    textEl.className = 'dock-set-label';
    textEl.textContent = label;
    const stateEl = document.createElement('span');
    stateEl.className = 'dock-val-chip';
    const syncBtnText = () => {
      const txt = String(real.textContent || '').trim();
      const parts = txt.split(':');
      stateEl.textContent = parts.length > 1 ? parts.slice(1).join(':').trim() : txt;
      row.classList.toggle('is-on', real.classList.contains('is-active'));
    };
    syncBtnText();
    row.onclick = () => {
      real.click();
      setTimeout(syncBtnText, 0);
    };
    row.append(textEl, stateEl);
    return row;
  }

  const row = document.createElement('label');
  const textEl = document.createElement('span');
  textEl.className = 'dock-set-label';
  textEl.textContent = label;

  if (isSelect) {
    row.className = 'dock-set-row is-select';
    const sel = document.createElement('select');
    sel.className = 'input-select dock-set-select';
    for (const opt of real.options) {
      const clone = document.createElement('option');
      clone.value = opt.value;
      clone.textContent = opt.textContent;
      clone.selected = opt.selected;
      sel.append(clone);
    }
    sel.value = real.value;
    sel.onchange = () => {
      real.value = sel.value;
      real.dispatchEvent(new Event('input', { bubbles: true }));
      real.dispatchEvent(new Event('change', { bubbles: true }));
    };
    row.append(textEl, sel);
  } else if (real.type === 'range') {
    row.className = 'dock-set-row is-range';
    const top = document.createElement('span');
    top.className = 'dock-set-range-head';
    const valEl = document.createElement('span');
    valEl.className = 'dock-val-chip';
    valEl.textContent = formatRangeVal(id, real.value);
    top.append(textEl, valEl);
    const input = document.createElement('input');
    Object.assign(input, { type: 'range', min: real.min, max: real.max, step: real.step, value: real.value });
    syncRangeVisual(input);
    input.oninput = () => {
      real.value = input.value;
      valEl.textContent = formatRangeVal(id, input.value);
      syncRangeVisual(real);
      real.dispatchEvent(new Event('input', { bubbles: true }));
      real.dispatchEvent(new Event('change', { bubbles: true }));
    };
    row.append(top, input);
  } else if (real.type === 'color') {
    row.className = 'dock-set-row is-color';
    const colorWrap = document.createElement('span');
    colorWrap.className = 'dock-color-wrap';
    const hexEl = document.createElement('span');
    hexEl.className = 'dock-hex-chip';
    hexEl.textContent = String(real.value || '#000000').toUpperCase();
    const input = document.createElement('input');
    Object.assign(input, { type: 'color', className: 'input-color dock-set-color', value: real.value });
    input.oninput = () => {
      real.value = input.value;
      hexEl.textContent = String(input.value || '#000000').toUpperCase();
      real.dispatchEvent(new Event('input', { bubbles: true }));
      real.dispatchEvent(new Event('change', { bubbles: true }));
    };
    colorWrap.append(hexEl, input);
    row.append(textEl, colorWrap);
  } else {
    row.className = 'dock-set-row is-check';
    const switchWrap = document.createElement('span');
    switchWrap.className = 'dock-switch';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = isToggleBtn ? real.getAttribute('aria-checked') === 'true' : real.checked;
    row.classList.toggle('is-on', input.checked);
    const thumb = document.createElement('span');
    thumb.className = 'dock-switch-thumb';
    thumb.setAttribute('aria-hidden', 'true');
    input.onchange = () => {
      row.classList.toggle('is-on', input.checked);
      if (isToggleBtn) return real.click();
      real.checked = input.checked;
      real.dispatchEvent(new Event('change', { bubbles: true }));
    };
    switchWrap.append(input, thumb);
    row.append(textEl, switchWrap);
  }
  return row;
}

function initDockTabs() {
  const dock = document.getElementById('studio-right-dock');
  const bottom = document.getElementById('right-dock-bottom');
  if (!dock || !bottom) return;
  const rail = document.createElement('nav');
  rail.id = 'dock-rail';
  rail.setAttribute('aria-label', 'Secciones del panel lateral');
  const panel = document.createElement('div');
  panel.id = 'dock-settings';
  panel.hidden = true;
  let tabAnimTimer = 0;
  let activePropSub = 'gizmo';

  const setActiveRailKey = (activeKey) => {
    for (const el of rail.querySelectorAll('button[data-key]')) {
      const isMatch = el.dataset.key === activeKey;
      el.classList.toggle('is-active', isMatch);
      el.setAttribute('aria-pressed', isMatch ? 'true' : 'false');
    }
  };

  const renderPropSubpanel = (subKey, bodyEl) => {
    activePropSub = SETTINGS[subKey] ? subKey : 'gizmo';
    bodyEl.replaceChildren();
    const [title, items] = SETTINGS[activePropSub];

    const subHead = document.createElement('div');
    subHead.className = 'dock-prop-subhead';
    const subIcon = document.createElement('span');
    subIcon.className = 'dock-set-head-icon';
    subIcon.setAttribute('aria-hidden', 'true');
    subIcon.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${ICONS[activePropSub] || ICONS.properties}</svg>`;
    const subTitle = document.createElement('h4');
    subTitle.textContent = title;
    subHead.append(subIcon, subTitle);
    bodyEl.append(subHead);

    const resetItems = [];
    for (const [id, label] of items) {
      const row = buildSettingRow(id, label);
      if (row) {
        bodyEl.append(row);
        resetItems.push([id, label]);
      }
    }

    const reset = document.createElement('button');
    reset.type = 'button';
    reset.className = 'dock-reset';
    reset.innerHTML =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg><span>Restablecer</span>';
    reset.onclick = () => {
      resetItems.forEach(([id]) => {
        const real = document.getElementById(id);
        if (!real) return;
        if (real.tagName === 'BUTTON') {
          if (real.getAttribute('aria-checked') === 'true') real.click(); // sombras: apagadas de fábrica
          return;
        }
        if (real.tagName === 'SELECT') {
          const defOpt = Array.from(real.options).find((o) => o.defaultSelected) || real.options[0];
          if (defOpt) real.value = defOpt.value;
        } else if (real.type === 'checkbox') {
          real.checked = real.defaultChecked;
        } else {
          real.value = real.defaultValue;
        }
        real.dispatchEvent(new Event('input', { bubbles: true }));
        real.dispatchEvent(new Event('change', { bubbles: true }));
      });
      renderPropSubpanel(activePropSub, bodyEl);
    };
    bodyEl.append(reset);
  };

  const show = (key) => {
    setActiveRailKey(key);
    const isObjectMode = key === 'object' || key === 'modifiers' || key === 'constraints' || key === 'physics';
    panel.hidden = isObjectMode;
    bottom.classList.toggle('is-settings', !panel.hidden);
    panel.replaceChildren();
    // Los ajustes usan la ventana de Objeto: si estaba oculta, se muestra.
    if (bottom.hidden) document.getElementById('btn-dock-view-split')?.click();

    if (key === 'modifiers') {
      const subBtn = document.getElementById('tab-btn-obj-subsurf');
      if (subBtn && !subBtn.hidden) subBtn.click();
      return;
    }
    if (key === 'constraints') {
      document.getElementById('tab-btn-obj-constraints')?.click();
      return;
    }
    if (key === 'physics') {
      document.getElementById('tab-btn-obj-physics')?.click();
      return;
    }
    if (key === 'object') {
      const activeSub = document.querySelector('#object-subtabs [data-obj-sub].is-active')?.dataset?.objSub;
      if (activeSub === 'constraints' || activeSub === 'subsurf' || activeSub === 'physics') {
        const fallbackBtn = Array.from(document.querySelectorAll('#object-subtabs [data-obj-sub]'))
          .find((b) => !b.hidden && b.dataset.objSub !== 'constraints' && b.dataset.objSub !== 'subsurf' && b.dataset.objSub !== 'physics');
        fallbackBtn?.click();
      }
      return;
    }

    const head = document.createElement('div');
    head.className = 'dock-set-head';
    const headIcon = document.createElement('span');
    headIcon.className = 'dock-set-head-icon';
    headIcon.setAttribute('aria-hidden', 'true');
    headIcon.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${ICONS.properties}</svg>`;
    const heading = document.createElement('h3');
    heading.textContent = 'Propiedades';
    head.append(headIcon, heading);
    panel.append(head);

    const tabsBar = document.createElement('div');
    tabsBar.className = 'popover-subtabs dock-prop-tabs';
    tabsBar.setAttribute('role', 'tablist');
    tabsBar.setAttribute('aria-label', 'Pestañas de propiedades');

    const bodyEl = document.createElement('div');
    bodyEl.className = 'dock-prop-body';

    const syncPropTabBtns = (selected) => {
      for (const btn of tabsBar.querySelectorAll('button[data-prop-sub]')) {
        const isOn = btn.dataset.propSub === selected;
        btn.classList.toggle('is-active', isOn);
        btn.setAttribute('aria-selected', isOn ? 'true' : 'false');
      }
    };

    for (const [subKey, subLabel] of PROPERTIES_GROUPS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip-tab';
      btn.dataset.propSub = subKey;
      btn.setAttribute('role', 'tab');
      btn.title = SETTINGS[subKey]?.[0] || subLabel;
      btn.textContent = subLabel;
      btn.onclick = () => {
        syncPropTabBtns(subKey);
        renderPropSubpanel(subKey, bodyEl);
      };
      tabsBar.append(btn);
    }

    const targetSub = SETTINGS[key] ? key : activePropSub;
    syncPropTabBtns(targetSub);
    renderPropSubpanel(targetSub, bodyEl);
    panel.append(tabsBar, bodyEl);

    // Replay staggered entrance animation every time a dock tab opens
    if (tabAnimTimer) clearTimeout(tabAnimTimer);
    panel.classList.remove('is-tab-entering');
    void panel.offsetWidth;
    panel.classList.add('is-tab-entering');
    tabAnimTimer = setTimeout(() => {
      panel.classList.remove('is-tab-entering');
      tabAnimTimer = 0;
    }, 420);
  };

  for (const [key, title] of TABS) {
    if (key === 'properties') {
      const sep = document.createElement('span');
      sep.className = 'dock-rail-sep';
      sep.setAttribute('aria-hidden', 'true');
      rail.append(sep);
    }
    const b = document.createElement('button');
    b.type = 'button';
    b.title = title;
    b.setAttribute('aria-label', title);
    b.setAttribute('aria-pressed', key === 'object' ? 'true' : 'false');
    b.dataset.key = key;
    b.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[key]}</svg>`;
    b.onclick = () => show(key);
    rail.append(b);
  }
  dock.append(rail);
  for (const id of ['btn-nav-object', 'btn-dock-view-object']) {
    document.getElementById(id)?.addEventListener('click', () => show('object'));
  }
  bottom.append(panel);
  setActiveRailKey('object');
}

// Panel lateral: el agarradero de la orilla cambia el ancho y desliza para abrir/cerrar,
// ajustando en vivo la ocupación para que tope con la línea de tiempo.
export function initDrawer(dock, close, setWidth, options = {}) {
  if (typeof document === 'undefined') return;
  initCameraFilters();
  initMediaTabs();
  initDockTabs();
  initBlenderMenus();

  const {
    open = null,
    getStoredWidth = () => 304,
    clampWidth = (w) => Math.max(240, Math.round(w)),
    snapWidth = null,
    onLiveWidthChange = null,
    onDragReveal = null,
  } = options || {};

  const head = document.getElementById('right-dock-head');
  const hide = document.getElementById('btn-right-dock-collapse');
  if (head && hide) head.prepend(hide);

  const handle = document.getElementById('right-dock-resizer');
  const edgeBtn = document.getElementById('btn-right-dock-edge');
  if (!dock?.style || !handle) return;

  const MIN = 240;
  const CLOSE_RATIO = 0.36;
  let shift = 0;
  let start = null;
  let edgeDrag = null;
  let suppressEdgeClickUntil = 0;

  const slide = (v) => {
    shift = v;
    dock.style.setProperty('--dock-shift', `${v}px`);
  };

  const pulseSnap = () => {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try { navigator.vibrate(6); } catch (_) {}
    }
  };

  const setSnapState = (kind = '') => {
    if (dock.dataset) dock.dataset.dockSnap = kind || '';
    dock.classList?.toggle('is-snapped-width', kind === 'default' || kind === 'half');
    dock.classList?.toggle('is-close-ready', kind === 'close');
  };

  const setDraggingClass = (active) => {
    document.documentElement?.classList?.toggle('is-right-dock-dragging', Boolean(active));
  };

  handle.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    handle.setPointerCapture?.(e.pointerId);
    const currentW = dock.offsetWidth || Number.parseFloat(dock.style.getPropertyValue('--right-dock-w')) || getStoredWidth();
    start = {
      pointerId: e.pointerId,
      x: clientToViewportPoint(e).x,
      width: currentW - shift,
      wanted: currentW,
      snapKind: '',
    };
    dock.style.transition = 'none';
    dock.classList.add('is-resizing');
    setSnapState('');
    setDraggingClass(true);
  });

  handle.addEventListener('pointermove', (e) => {
    if (!start || e.pointerId !== start.pointerId) return;
    const rawWanted = start.width - (clientToViewportPoint(e).x - start.x);
    let effectiveW = MIN;
    let nextShift = 0;
    let nextSnap = '';

    if (rawWanted >= MIN) {
      const snapped = typeof snapWidth === 'function'
        ? snapWidth(rawWanted)
        : { width: clampWidth(rawWanted), snappedKind: '' };
      effectiveW = snapped.width;
      nextSnap = snapped.snappedKind || '';
    } else {
      effectiveW = MIN;
      nextShift = Math.max(0, Math.min(effectiveW, MIN - rawWanted));
      const fullW = dock.offsetWidth || effectiveW;
      if (nextShift > fullW * CLOSE_RATIO) nextSnap = 'close';
    }

    if (nextSnap && nextSnap !== start.snapKind) {
      pulseSnap();
    }
    start.snapKind = nextSnap;
    start.wanted = effectiveW;
    dock.style.setProperty('--right-dock-w', `${effectiveW}px`);
    slide(nextShift);
    setSnapState(nextSnap);
    const visualW = Math.max(0, (dock.offsetWidth || effectiveW) - nextShift);
    onLiveWidthChange?.(visualW);
  });

  const endResize = (e) => {
    if (!start || e.pointerId !== start.pointerId) return;
    const finalShift = shift;
    const finalW = start.wanted;
    const fullW = dock.offsetWidth || finalW;
    start = null;
    dock.classList.remove('is-resizing');
    dock.style.transition = '';
    setSnapState('');
    setDraggingClass(false);
    slide(0);
    if (finalShift > fullW * CLOSE_RATIO) {
      setWidth?.(finalW, { skipSync: true });
      close?.();
    } else {
      setWidth?.(finalW);
    }
  };

  handle.addEventListener('pointerup', endResize);
  handle.addEventListener('pointercancel', endResize);

  if (edgeBtn) {
    edgeBtn.addEventListener('click', (e) => {
      if (typeof performance !== 'undefined' && performance.now() < suppressEdgeClickUntil) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    }, true);

    edgeBtn.addEventListener('pointerdown', (e) => {
      const targetW = clampWidth(getStoredWidth());
      edgeDrag = {
        pointerId: e.pointerId,
        startX: clientToViewportPoint(e).x,
        moved: false,
        targetW,
        snappedOpen: false,
      };
      edgeBtn.setPointerCapture?.(e.pointerId);
    });

    edgeBtn.addEventListener('pointermove', (e) => {
      if (!edgeDrag || e.pointerId !== edgeDrag.pointerId) return;
      const dx = edgeDrag.startX - clientToViewportPoint(e).x;
      if (!edgeDrag.moved && dx > 6) {
        edgeDrag.moved = true;
        setDraggingClass(true);
        dock.style.transition = 'none';
        dock.classList.remove('is-collapsed');
        dock.setAttribute('aria-hidden', 'false');
        dock.style.setProperty('--right-dock-w', `${edgeDrag.targetW}px`);
        onDragReveal?.();
      }
      if (!edgeDrag.moved) return;
      const openSnapThreshold = Math.min(72, edgeDrag.targetW * 0.22);
      const isOpenReady = dx >= openSnapThreshold;
      if (isOpenReady && !edgeDrag.snappedOpen) {
        pulseSnap();
      }
      edgeDrag.snappedOpen = isOpenReady;
      setSnapState(isOpenReady ? 'default' : '');
      const exposed = Math.max(0, Math.min(edgeDrag.targetW, dx));
      const nextShift = Math.max(0, edgeDrag.targetW - exposed);
      slide(nextShift);
      onLiveWidthChange?.(exposed);
    });

    const endEdgeDrag = (e) => {
      if (!edgeDrag || e.pointerId !== edgeDrag.pointerId) return;
      const dx = edgeDrag.startX - clientToViewportPoint(e).x;
      const wasMoved = edgeDrag.moved;
      const targetW = edgeDrag.targetW;
      edgeDrag = null;
      if (!wasMoved) return;
      if (typeof performance !== 'undefined') {
        suppressEdgeClickUntil = performance.now() + 260;
      }
      setSnapState('');
      setDraggingClass(false);
      dock.style.transition = '';
      slide(0);
      if (dx >= Math.min(72, targetW * 0.22)) {
        open?.();
      } else {
        close?.();
      }
    };

    edgeBtn.addEventListener('pointerup', endEdgeDrag);
    edgeBtn.addEventListener('pointercancel', endEdgeDrag);
  }
}
