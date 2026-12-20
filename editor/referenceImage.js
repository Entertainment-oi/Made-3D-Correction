import { dom, setStatus } from './dom.js';
import { viewport, sceneStore } from './store.js';
import { history } from './history.js';
import { registerUserObject } from './sceneActions.js';
import { selectObject, focusOnObject, markViewportDirty } from './viewport.js';
import {
  createImageMediaPlane,
  readFileAsDataUrl,
  loadImageElement,
} from './media/videoRuntime.js';
import { markFilePickerOpen, setFileImportBusy } from './ui/pwa.js';

const REF_IMAGE_ACCEPT = 'image/png,image/jpeg,image/webp,image/gif,image/bmp,.png,.jpg,.jpeg,.webp,.gif,.bmp';
const REF_BG_EL_ID = 'viewport-ref-bg';

let _refFileInput = null;

function ensureRefFileInput() {
  if (typeof document === 'undefined') return null;
  if (_refFileInput && _refFileInput.isConnected) return _refFileInput;
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = REF_IMAGE_ACCEPT;
  input.hidden = true;
  input.setAttribute('aria-hidden', 'true');
  document.body?.appendChild(input);
  _refFileInput = input;
  return input;
}

function pickImageFile(onFile) {
  const input = ensureRefFileInput();
  if (!input) return;
  input.value = '';
  input.onchange = async () => {
    const file = input.files?.[0] || null;
    input.value = '';
    if (!file) return;
    setFileImportBusy(true);
    try {
      await onFile(file);
    } finally {
      setFileImportBusy(false);
    }
  };
  markFilePickerOpen();
  input.click();
}

function ensureRefBackgroundElement() {
  if (typeof document === 'undefined') return null;
  const wrap = dom.viewportWrap || document.getElementById('viewport-wrap');
  if (!wrap) return null;
  let el = document.getElementById(REF_BG_EL_ID);
  if (!el) {
    el = document.createElement('img');
    el.id = REF_BG_EL_ID;
    el.className = 'viewport-ref-bg';
    el.alt = '';
    el.hidden = true;
    el.draggable = false;
    wrap.prepend(el);
  }
  return el;
}

export function getReferenceBackground() {
  return sceneStore.referenceBackground || null;
}

export function hasReferenceBackground() {
  return Boolean(sceneStore.referenceBackground?.dataUrl);
}

export function syncReferenceBackgroundDOM() {
  const ref = sceneStore.referenceBackground;
  const active = Boolean(ref?.dataUrl);
  if (viewport.scene) {
    viewport.scene.transparentBackground = active;
  }
  const wrap = dom.viewportWrap || (typeof document !== 'undefined' ? document.getElementById('viewport-wrap') : null);
  wrap?.classList.toggle('has-ref-bg', active);
  const el = ensureRefBackgroundElement();
  if (el) {
    if (active) {
      if (el.getAttribute('src') !== ref.dataUrl) {
        el.src = ref.dataUrl;
      }
      el.hidden = false;
    } else {
      el.hidden = true;
      el.removeAttribute('src');
    }
  }
  markViewportDirty(4);
  return active;
}

export function setReferenceBackground(
  dataUrl,
  {
    name = 'Fondo de referencia',
    prevFloorVisible = undefined,
    hideFloor = false,
    markDirty = true,
    silent = false,
  } = {}
) {
  if (!dataUrl || typeof dataUrl !== 'string') {
    return clearReferenceBackground({ restoreFloor: true, markDirty, silent });
  }
  const existing = sceneStore.referenceBackground;
  let storedPrevFloor = prevFloorVisible !== undefined ? prevFloorVisible : existing?.prevFloorVisible;
  if (hideFloor && sceneStore.floor && sceneStore.floor.visible !== false) {
    if (storedPrevFloor === undefined) storedPrevFloor = true;
    sceneStore.floor.visible = false;
    if (dom.floorVisible) dom.floorVisible.checked = false;
  }
  sceneStore.referenceBackground = {
    dataUrl,
    name: String(name || 'Fondo de referencia'),
    prevFloorVisible: storedPrevFloor !== undefined ? Boolean(storedPrevFloor) : null,
  };
  syncReferenceBackgroundDOM();
  if (markDirty) history._hooks.onProjectDirty?.();
  if (!silent) {
    setStatus(`Fondo de referencia cargado: ${sceneStore.referenceBackground.name}`);
  }
  return sceneStore.referenceBackground;
}

export function clearReferenceBackground({
  restoreFloor = true,
  markDirty = true,
  silent = false,
} = {}) {
  const prev = sceneStore.referenceBackground;
  sceneStore.referenceBackground = null;
  if (restoreFloor && prev?.prevFloorVisible === true && sceneStore.floor) {
    sceneStore.floor.visible = true;
    if (dom.floorVisible) dom.floorVisible.checked = true;
  }
  syncReferenceBackgroundDOM();
  if (markDirty) history._hooks.onProjectDirty?.();
  if (!silent && prev) {
    setStatus('Fondo de referencia quitado.');
  }
}

export async function importReferenceImagePlane(file) {
  if (!file) return null;
  setStatus(`Importando imagen de referencia: ${file.name}...`);
  try {
    const dataUrl = await readFileAsDataUrl(file);
    const img = await loadImageElement(dataUrl);
    const prevSelected = sceneStore.selected;
    const plane = createImageMediaPlane({
      image: img,
      name: file.name,
      dataUrl,
      chroma: { preset: 'none' },
      opacity: 1,
    });
    const reg = registerUserObject(plane, plane.name, true);
    if (reg?.cmd) reg.cmd.prevSelected = prevSelected;
    selectObject(plane);
    focusOnObject(plane);
    history._hooks.onProjectDirty?.();
    setStatus(`Imagen de referencia importada: ${plane.name}`);
    return plane;
  } catch (err) {
    setStatus(err?.message || `Error al cargar imagen "${file.name}".`, true);
    return null;
  }
}

export async function importReferenceBackgroundFile(file) {
  if (!file) return null;
  setStatus(`Cargando fondo de referencia: ${file.name}...`);
  try {
    const dataUrl = await readFileAsDataUrl(file);
    await loadImageElement(dataUrl);
    return setReferenceBackground(dataUrl, {
      name: file.name,
      hideFloor: true,
      markDirty: true,
      silent: false,
    });
  } catch (err) {
    setStatus(err?.message || `Error al cargar fondo "${file.name}".`, true);
    return null;
  }
}

export function pickAndImportReferenceImage() {
  pickImageFile((file) => importReferenceImagePlane(file));
}

export function pickAndImportReferenceBackground() {
  pickImageFile((file) => importReferenceBackgroundFile(file));
}
