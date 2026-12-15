// Menús "Archivo" y "Agregar" estilo Blender con estética y submenús laterales de Made3D.
import {
  getLogicalViewportSize,
  getLogicalSafeAreaInsets,
  isCssLandscape90,
} from '../../src/core/viewportCoords.js';
import { dom } from '../dom.js';
import { openPopover, closeAllPopovers } from './popovers.js';
import { computePopoverPosition, rectToLogicalRect } from './webControls.js';

const $ = (id) => (typeof document !== 'undefined' ? document.getElementById(id) : null);
const tap = (selector) => () => document.querySelector(selector)?.click();
const add = (label, kind) => [label, tap(`[data-add="${kind}"]`)];

const CHEV_SVG =
  '<svg class="chev-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">' +
  '<path d="M9 6l6 6-6 6" />' +
  '</svg>';

let _closeBlenderMenusFn = null;

export function closeBlenderMenus() {
  _closeBlenderMenusFn?.();
}

function pickFile(accept) {
  const input = $('model-file-input');
  if (!input) return;
  const all = input.getAttribute('accept');
  input.setAttribute('accept', accept);
  input.click();
  setTimeout(() => {
    if (all == null) input.removeAttribute('accept');
    else input.setAttribute('accept', all);
  }, 500);
}

// Botones rápidos dentro de la ventana de exportación.
function addPresets(tries = 30) {
  const scope = $('export-opt-scope');
  if (!scope) {
    if (tries) setTimeout(() => addPresets(tries - 1), 100);
    return;
  }
  if ($('bm-presets')) return;
  const row = Object.assign(document.createElement('div'), {
    id: 'bm-presets',
    className: 'bm-presets',
  });
  for (const [label, rig, tex, anim] of [
    ['Todo', true, true, true],
    ['Rig + textura', true, true, false],
    ['Solo geometría', false, false, false],
  ]) {
    const b = Object.assign(document.createElement('button'), {
      type: 'button',
      className: 'mini-btn bm-preset-btn',
      textContent: label,
    });
    b.onclick = () => {
      for (const [id, on] of [
        ['export-opt-rigging', rig],
        ['export-opt-textures', tex],
        ['export-opt-animations', anim],
      ]) {
        const box = $(id);
        if (!box || box.disabled) continue;
        box.checked = on;
        box.dispatchEvent(new Event('change', { bubbles: true }));
      }
    };
    row.append(b);
  }
  scope.parentElement.after(row);
}

const exportAs = (kind) => () => {
  $(`btn-export-${kind}`)?.click();
  addPresets();
};

async function exportMade() {
  const [{ saveCurrentProject }, { handleExportMade3d }, { state }] = await Promise.all([
    import('../projectController.js'),
    import('../hub/modals.js'),
    import('../hub/state.js'),
  ]);
  await saveCurrentProject({ silent: true });
  const { getActiveProjectId } = await import('../projectStorage.js');
  state.targetProjectId = getActiveProjectId();
  await handleExportMade3d();
}

const MENUS = {
  file: [
    ['Abrir / Nuevo proyecto', tap('#btn-open-projects')],
    ['Guardar', tap('#btn-save-project')],
    ['Guardar como…', tap('#btn-save-project-as')],
    '---',
    [
      'Importar',
      [
        ['Modelo 3D', () => pickFile('.glb,.gltf,.fbx,.obj,.mtl,.bin,.drc,.ktx2,.prisma,.prisma3d')],
        ['Imagen', () => pickFile('.png,.jpg,.jpeg,.webp,.gif,.bmp')],
        ['Video', () => pickFile('.mp4,.webm,.mov,.m4v,.ogv')],
        ['Audio', () => pickFile('.mp3,.wav,.ogg,.m4a,.aac,.flac,.weba,.opus')],
        ['Paquete .zip u otro', () => $('model-file-input')?.click()],
      ],
    ],
    [
      'Exportar',
      [
        ['Proyecto Made (.made3d)', exportMade],
        ...['glb', 'gltf', 'obj', 'mtl'].map((k) => [`.${k}`, exportAs(k)]),
      ],
    ],
    '---',
    [
      'Mis cosas',
      () => {
        openPopover('menu-scene', false);
        document.querySelector('[data-scene-sec="mis-cosas"]')?.click();
      },
    ],
    ['Escena demo', tap('#btn-load-demo-scene'), { accent: true }],
  ],
  add: [
    [
      'Geometría',
      [
        ...[
          ['Cubo', 'box'],
          ['Esfera', 'sphere'],
          ['Cilindro', 'cylinder'],
          ['Cono', 'cone'],
          ['Cápsula', 'capsule'],
          ['Toroide', 'torus'],
          ['Nudo', 'torusKnot'],
          ['Pirámide', 'pyramid'],
          ['Plano', 'plane'],
          ['Círculo', 'circle'],
          ['Anillo', 'ring'],
          ['Tetraedro', 'tetrahedron'],
          ['Octaedro', 'octahedron'],
          ['Dodecaedro', 'dodecahedron'],
          ['Icosaedro', 'icosahedron'],
          ['Arcilla', 'clay'],
          ['Texto 3D', 'text'],
        ].map(([l, k]) => add(l, k)),
      ],
    ],
    [
      'Escena',
      [
        add('Sol', 'dirLight'),
        add('Luz direccional', 'spotLight'),
        add('Luz puntual', 'pointLight'),
        add('Cámara', 'camera'),
        add('Personaje IK', 'rig'),
        add('Carpeta', 'folder'),
      ],
    ],
    ['Efectos', [add('Partículas', 'particles')]],
  ],
};

function getViewportPlacementContext() {
  const vp = getLogicalViewportSize();
  const insets = getLogicalSafeAreaInsets();
  const isRot90 = isCssLandscape90();
  const innerWidth = typeof window !== 'undefined' ? window.innerWidth : vp.width;
  return { vp, insets, isRot90, innerWidth };
}

export function initBlenderMenus() {
  const file = $('btn-nav-scene');
  const host = $('menu-scene')?.parentElement;
  if (!file || !host || typeof document === 'undefined' || !document.addEventListener || $('bm-menu')) return;

  const plus = file.cloneNode(true);
  plus.id = 'btn-nav-add';
  plus.title = 'Agregar';
  plus.setAttribute('aria-label', 'Agregar');
  plus.setAttribute('aria-expanded', 'false');
  plus.classList.remove('is-active');
  plus.replaceChildren(Object.assign(document.createElement('span'), { textContent: 'Agregar' }));
  file.after(plus);

  const menu = Object.assign(document.createElement('section'), {
    id: 'bm-menu',
    className: 'top-popover bm-popover bm-menu',
    hidden: true,
  });
  menu.setAttribute('role', 'menu');
  menu.setAttribute('aria-label', 'Menú del editor');

  const menuBody = Object.assign(document.createElement('div'), { className: 'popover-body bm-scroll' });
  const menuStack = Object.assign(document.createElement('div'), { className: 'menu-stack bm-stack' });
  menuBody.append(menuStack);
  menu.append(menuBody);

  const submenu = Object.assign(document.createElement('section'), {
    id: 'bm-submenu',
    className: 'top-popover bm-popover bm-submenu',
    hidden: true,
  });
  submenu.setAttribute('role', 'menu');
  submenu.setAttribute('aria-label', 'Submenú');

  const subHead = Object.assign(document.createElement('div'), { className: 'bm-submenu-head' });
  const subTitle = Object.assign(document.createElement('span'), { className: 'bm-submenu-title' });
  subHead.append(subTitle);
  const subBody = Object.assign(document.createElement('div'), { className: 'popover-body bm-scroll' });
  const subStack = Object.assign(document.createElement('div'), { className: 'menu-stack bm-stack' });
  subBody.append(subStack);
  submenu.append(subHead, subBody);

  host.append(menu, submenu);

  let openKey = null;
  let activeSubBtn = null;
  let activeTrigger = null;

  const closeSubmenu = () => {
    submenu.hidden = true;
    subStack.replaceChildren();
    if (activeSubBtn) {
      activeSubBtn.classList.remove('is-active');
      activeSubBtn.setAttribute('aria-expanded', 'false');
      activeSubBtn = null;
    }
  };

  const close = ({ hideBackdrop = false } = {}) => {
    closeSubmenu();
    menu.hidden = true;
    menuStack.replaceChildren();
    openKey = null;
    activeTrigger = null;
    file.classList.remove('is-active');
    file.setAttribute('aria-expanded', 'false');
    plus.classList.remove('is-active');
    plus.setAttribute('aria-expanded', 'false');
    if (hideBackdrop && dom.popoverBackdrop) {
      dom.popoverBackdrop.hidden = true;
    }
  };

  _closeBlenderMenusFn = close;

  const positionMainMenu = (trigger) => {
    const { vp, insets, isRot90, innerWidth } = getViewportPlacementContext();
    const anchorRect = rectToLogicalRect(trigger.getBoundingClientRect(), { isRot90, innerWidth });
    const panelW = Math.min(232, Math.max(154, Math.round((vp.width || 360) * 0.46)));
    const panelH = Math.min(400, Math.max(160, (vp.height || 640) - 96));
    const pos = computePopoverPosition({
      anchorLogicalRect: anchorRect,
      panelW,
      panelH,
      viewportW: vp.width,
      viewportH: vp.height,
      margin: 8,
      insets,
      preferSide: 'vertical',
    });
    menu.style.left = `${pos.left}px`;
    menu.style.top = `${pos.top}px`;
    menu.style.width = `${pos.width}px`;
    menu.style.maxHeight = `${pos.maxHeight}px`;
  };

  const positionSubmenu = (parentBtn) => {
    const { vp, insets, isRot90, innerWidth } = getViewportPlacementContext();
    const menuRect = rectToLogicalRect(menu.getBoundingClientRect(), { isRot90, innerWidth });
    const btnRect = rectToLogicalRect(parentBtn.getBoundingClientRect(), { isRot90, innerWidth });
    const subW = Math.min(236, Math.max(154, Math.round((vp.width || 360) * 0.48)));
    const anchorRect = {
      left: menuRect.left,
      right: menuRect.right,
      top: Math.max(menuRect.top, btnRect.top - 6),
      bottom: btnRect.bottom,
      width: menuRect.width,
      height: btnRect.height,
    };
    const pos = computePopoverPosition({
      anchorLogicalRect: anchorRect,
      panelW: subW,
      panelH: Math.min(420, Math.max(160, (vp.height || 640) - 96)),
      viewportW: vp.width,
      viewportH: vp.height,
      margin: 8,
      insets,
      preferSide: 'horizontal',
    });
    submenu.style.left = `${pos.left}px`;
    submenu.style.top = `${pos.top}px`;
    submenu.style.width = `${pos.width}px`;
    submenu.style.maxHeight = `${pos.maxHeight}px`;
  };

  const buildLeafButton = ([label, action, opts = null]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'menu-item-btn';
    if (opts?.accent) b.classList.add('is-accent');
    b.setAttribute('role', 'menuitem');
    const span = document.createElement('span');
    span.textContent = label;
    b.append(span);
    b.onclick = () => {
      close({ hideBackdrop: true });
      action();
    };
    return b;
  };

  const openSubmenuFor = (label, items, parentBtn) => {
    if (activeSubBtn === parentBtn && !submenu.hidden) {
      closeSubmenu();
      return;
    }
    closeSubmenu();
    activeSubBtn = parentBtn;
    parentBtn.classList.add('is-active');
    parentBtn.setAttribute('aria-expanded', 'true');
    subTitle.textContent = label;
    subStack.replaceChildren(...items.map((entry) => buildLeafButton(entry)));
    submenu.hidden = false;
    subBody.scrollTop = 0;
    positionSubmenu(parentBtn);
  };

  const buildMainItems = (items) =>
    items.map((entry) => {
      if (entry === '---') {
        return Object.assign(document.createElement('div'), { className: 'flyout-divider bm-divider' });
      }
      const [label, action, opts] = entry;
      if (!Array.isArray(action)) {
        return buildLeafButton([label, action, opts]);
      }
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'menu-item-btn bm-has-sub';
      b.setAttribute('role', 'menuitem');
      b.setAttribute('aria-haspopup', 'true');
      b.setAttribute('aria-expanded', 'false');
      const span = document.createElement('span');
      span.textContent = label;
      b.append(span);
      b.insertAdjacentHTML('beforeend', CHEV_SVG);
      b.onclick = () => openSubmenuFor(label, action, b);
      return b;
    });

  // En captura, para ganarle al menú anterior.
  document.addEventListener(
    'click',
    (e) => {
      const trigger = e.target.closest?.('#btn-nav-scene, #btn-nav-add');
      if (!trigger) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      const key = trigger.id === 'btn-nav-add' ? 'add' : 'file';
      if (openKey === key) {
        close({ hideBackdrop: true });
        return;
      }
      closeAllPopovers();
      openKey = key;
      activeTrigger = trigger;
      trigger.classList.add('is-active');
      trigger.setAttribute('aria-expanded', 'true');
      menuStack.replaceChildren(...buildMainItems(MENUS[key]));
      menu.hidden = false;
      menuBody.scrollTop = 0;
      positionMainMenu(trigger);
      if (dom.popoverBackdrop) dom.popoverBackdrop.hidden = false;
    },
    true
  );

  document.addEventListener(
    'pointerdown',
    (e) => {
      if (openKey && !e.target.closest?.('#bm-menu, #bm-submenu, #btn-nav-scene, #btn-nav-add')) {
        close({ hideBackdrop: true });
      }
    },
    true
  );

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && openKey) {
      if (!submenu.hidden) {
        closeSubmenu();
      } else {
        close({ hideBackdrop: true });
      }
    }
  });

  if (typeof window !== 'undefined') {
    const repositionIfOpen = () => {
      if (!openKey || !activeTrigger || menu.hidden) return;
      positionMainMenu(activeTrigger);
      if (activeSubBtn && !submenu.hidden) {
        positionSubmenu(activeSubBtn);
      }
    };
    window.addEventListener('resize', repositionIfOpen);
    window.addEventListener('orientationchange', repositionIfOpen);
  }
}
