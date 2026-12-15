import { initBlenderMenus } from './blenderMenus.js';
import { clientToViewportPoint } from '../../made3d.module.js';
import { initCameraFilters } from '../media/cameraFilters.js';

// Ajustes rápidos: cada control maneja el original, así se reutiliza su lógica.
const SETTINGS = {
  view: ['Visualización', [['grid-visible', 'Rejilla'], ['btn-ctx-shadows', 'Sombras'], ['camera-fov', 'Campo de visión']]],
  world: ['Mundo', [['fog-enabled', 'Niebla'], ['fog-far', 'Distancia de niebla'], ['dir-shadow-soft', 'Suavizado de sombra']]],
};
const ICONS = {
  object: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9"/>',
  view: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  world: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
};

function initDockTabs() {
  const dock = document.getElementById('studio-right-dock');
  const bottom = document.getElementById('right-dock-bottom');
  if (!dock || !bottom) return;
  const rail = document.createElement('nav');
  rail.id = 'dock-rail';
  const panel = document.createElement('div');
  panel.id = 'dock-settings';
  panel.hidden = true;

  const show = (key) => {
    for (const b of rail.children) b.classList.toggle('is-active', b.dataset.key === key);
    panel.hidden = key === 'object';
    bottom.classList.toggle('is-settings', !panel.hidden);
    panel.replaceChildren();
    // Los ajustes usan la ventana de Objeto: si estaba oculta, se muestra.
    if (bottom.hidden) document.getElementById('btn-dock-view-split')?.click();
    if (panel.hidden) return;
    const [title, items] = SETTINGS[key];
    panel.append(Object.assign(document.createElement('h3'), { textContent: title }));
    for (const [id, label] of items) {
      const real = document.getElementById(id);
      if (!real) continue;
      const row = document.createElement('label');
      const input = document.createElement('input');
      if (real.type === 'range') {
        Object.assign(input, { type: 'range', min: real.min, max: real.max, step: real.step, value: real.value });
        input.oninput = () => {
          real.value = input.value;
          real.dispatchEvent(new Event('input', { bubbles: true }));
          real.dispatchEvent(new Event('change', { bubbles: true }));
        };
      } else {
        input.type = 'checkbox';
        const isButton = real.tagName === 'BUTTON';
        input.checked = isButton ? real.getAttribute('aria-checked') === 'true' : real.checked;
        input.onchange = () => {
          if (isButton) return real.click();
          real.checked = input.checked;
          real.dispatchEvent(new Event('change', { bubbles: true }));
        };
      }
      row.append(label, input);
      panel.append(row);
    }
    const reset = Object.assign(document.createElement('button'), { type: 'button', className: 'dock-reset', textContent: 'Restablecer' });
    reset.onclick = () => {
      items.forEach(([id]) => {
        const real = document.getElementById(id);
        if (!real) return;
        if (real.tagName === 'BUTTON') {
          if (real.getAttribute('aria-checked') === 'true') real.click(); // sombras: apagadas de fábrica
          return;
        }
        if (real.type === 'checkbox') real.checked = real.defaultChecked;
        else real.value = real.defaultValue;
        real.dispatchEvent(new Event('input', { bubbles: true }));
        real.dispatchEvent(new Event('change', { bubbles: true }));
      });
      show(key);
    };
    panel.append(reset);
  };

  for (const [key, title] of [['object', 'Objeto'], ['view', 'Visualización'], ['world', 'Mundo']]) {
    const b = document.createElement('button');
    b.type = 'button';
    b.title = title;
    b.setAttribute('aria-label', title);
    b.dataset.key = key;
    b.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">${ICONS[key]}</svg>`;
    b.onclick = () => show(key);
    rail.append(b);
  }
  dock.append(rail);
  for (const id of ['btn-nav-object', 'btn-dock-view-object']) {
    document.getElementById(id)?.addEventListener('click', () => show('object'));
  }
  bottom.append(panel);
  for (const b of rail.children) b.classList.toggle('is-active', b.dataset.key === 'object');
}

// Panel lateral: el agarradero de la orilla cambia el ancho; por debajo del mínimo lo mete.
export function initDrawer(dock, close, setWidth) {
  if (typeof document === 'undefined') return;
  initCameraFilters();
  initDockTabs();
  initBlenderMenus();
  const head = document.getElementById('right-dock-head');
  const hide = document.getElementById('btn-right-dock-collapse');
  if (head && hide) head.prepend(hide);
  const handle = document.getElementById('right-dock-resizer');
  if (!dock?.style || !handle) return;
  const MIN = 240;
  let shift = 0;
  let start = null;
  const slide = (v) => { shift = v; dock.style.setProperty('--dock-shift', `${v}px`); };
  handle.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    handle.setPointerCapture(e.pointerId);
    start = { x: clientToViewportPoint(e).x, width: dock.offsetWidth - shift, wanted: dock.offsetWidth };
    dock.style.transition = 'none';
  });
  handle.addEventListener('pointermove', (e) => {
    if (!start) return;
    const wanted = start.width - (clientToViewportPoint(e).x - start.x);
    start.wanted = Math.max(MIN, wanted);
    dock.style.setProperty('--right-dock-w', `${start.wanted}px`);
    slide(Math.max(0, Math.min(dock.offsetWidth, MIN - wanted)));
  });
  const end = () => {
    if (!start) return;
    setWidth?.(start.wanted);
    start = null;
    dock.style.transition = '';
    if (shift > dock.offsetWidth * 0.55) {
      slide(0);
      close();
    }
  };
  handle.addEventListener('pointerup', end);
  handle.addEventListener('pointercancel', end);
}
