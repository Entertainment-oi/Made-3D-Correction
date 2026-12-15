// Menús "Archivo" y "Agregar" estilo Blender. Reutilizan los botones que ya existen.
import { openPopover, closeAllPopovers } from './popovers.js';

const $ = (id) => document.getElementById(id);
const tap = (selector) => () => document.querySelector(selector)?.click();
const add = (label, kind) => [label, tap(`[data-add="${kind}"]`)];

function pickFile(accept) {
  const input = $('model-file-input');
  if (!input) return;
  const all = input.getAttribute('accept');
  input.setAttribute('accept', accept);
  input.click();
  setTimeout(() => input.setAttribute('accept', all), 500);
}

// Botones rápidos dentro de la ventana de exportación.
function addPresets(tries = 30) {
  const scope = $('export-opt-scope');
  if (!scope) { if (tries) setTimeout(() => addPresets(tries - 1), 100); return; }
  if ($('bm-presets')) return;
  const row = Object.assign(document.createElement('div'), { id: 'bm-presets' });
  for (const [label, rig, tex, anim] of [['Todo', true, true, true], ['Rig + textura', true, true, false], ['Solo geometría', false, false, false]]) {
    const b = Object.assign(document.createElement('button'), { type: 'button', textContent: label });
    b.onclick = () => {
      for (const [id, on] of [['export-opt-rigging', rig], ['export-opt-textures', tex], ['export-opt-animations', anim]]) {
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

const exportAs = (kind) => () => { $(`btn-export-${kind}`)?.click(); addPresets(); };

async function exportMade() {
  const [{ saveCurrentProject }, { handleExportMade3d }, { state }] = await Promise.all([
    import('../projectController.js'), import('../hub/modals.js'), import('../hub/state.js'),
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
    ['Importar', [
      ['Modelo 3D', () => pickFile('.glb,.gltf,.fbx,.obj,.mtl,.bin,.drc,.ktx2,.prisma,.prisma3d')],
      ['Imagen', () => pickFile('.png,.jpg,.jpeg,.webp,.gif,.bmp')],
      ['Video', () => pickFile('.mp4,.webm,.mov,.m4v,.ogv')],
      ['Audio', () => pickFile('.mp3,.wav,.ogg,.m4a,.aac,.flac,.weba,.opus')],
      ['Paquete .zip u otro', () => $('model-file-input')?.click()],
    ]],
    ['Exportar', [
      ['Proyecto Made (.made3d)', exportMade],
      ...['glb', 'gltf', 'obj', 'mtl'].map((k) => [`.${k}`, exportAs(k)]),
    ]],
    ['Mis cosas', () => { openPopover('menu-scene', false); document.querySelector('[data-scene-sec="mis-cosas"]')?.click(); }],
    ['Escena demo', tap('#btn-load-demo-scene')],
  ],
  add: [
    ['Geometría', [
      ...[['Cubo', 'box'], ['Esfera', 'sphere'], ['Cilindro', 'cylinder'], ['Cono', 'cone'], ['Cápsula', 'capsule'], ['Toroide', 'torus'], ['Nudo', 'torusKnot'], ['Pirámide', 'pyramid'], ['Plano', 'plane'], ['Círculo', 'circle'], ['Anillo', 'ring'], ['Tetraedro', 'tetrahedron'], ['Octaedro', 'octahedron'], ['Dodecaedro', 'dodecahedron'], ['Icosaedro', 'icosahedron'], ['Arcilla', 'clay'], ['Texto 3D', 'text']].map(([l, k]) => add(l, k)),
    ]],
    ['Escena', [add('Sol', 'dirLight'), add('Luz direccional', 'spotLight'), add('Luz puntual', 'pointLight'), add('Cámara', 'camera'), add('Personaje IK', 'rig'), add('Carpeta', 'folder')]],
    ['Efectos', [add('Partículas', 'particles')]],
  ],
};

export function initBlenderMenus() {
  const file = $('btn-nav-scene');
  const host = $('menu-scene')?.parentElement;
  if (!file || !host || !document.addEventListener || $('bm-menu')) return;

  const plus = file.cloneNode(true);
  plus.id = 'btn-nav-add';
  plus.title = 'Agregar';
  plus.setAttribute('aria-label', 'Agregar');
  plus.replaceChildren(Object.assign(document.createElement('span'), { textContent: 'Agregar' }));
  file.after(plus);

  const menu = Object.assign(document.createElement('div'), { id: 'bm-menu', className: 'top-popover', hidden: true });
  host.append(menu);
  let open = null;
  const close = () => { menu.hidden = true; open = null; };

  const build = (items) => items.map(([label, action]) => {
    const b = Object.assign(document.createElement('button'), { type: 'button', textContent: label });
    if (!Array.isArray(action)) {
      b.onclick = () => { close(); action(); };
      return b;
    }
    const sub = Object.assign(document.createElement('div'), { className: 'bm-sub', hidden: true });
    sub.append(...build(action));
    b.classList.add('bm-has-sub');
    b.onclick = () => {
      const show = sub.hidden;
      for (const other of menu.querySelectorAll('.bm-sub')) other.hidden = true;
      sub.hidden = !show;
    };
    const group = document.createElement('div');
    group.append(b, sub);
    return group;
  });

  // En captura, para ganarle al menú anterior.
  document.addEventListener('click', (e) => {
    const trigger = e.target.closest?.('#btn-nav-scene, #btn-nav-add');
    if (!trigger) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    const key = trigger.id === 'btn-nav-add' ? 'add' : 'file';
    if (open === key) return close();
    closeAllPopovers();
    open = key;
    menu.replaceChildren(...build(MENUS[key]));
    menu.hidden = false;
    menu.style.marginLeft = key === 'add' ? `${trigger.offsetLeft - file.offsetLeft}px` : '0';
  }, true);
  document.addEventListener('pointerdown', (e) => {
    if (open && !e.target.closest?.('#bm-menu, #btn-nav-scene, #btn-nav-add')) close();
  }, true);
}
