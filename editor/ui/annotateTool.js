import {
  BasicMaterial,
  Geometry,
  Mat4,
  Mesh,
  Object3D,
  Raycaster,
  Vec3,
} from '../../made3d.module.js';
import { dom } from '../dom.js';
import { viewport, sceneStore } from '../store.js';
import { syncRangeVisual } from './rangeControls.js';
import { closeShadingPopover } from './shadingBar.js';

export const ANNOTATE_PREFS_STORAGE_KEY = 'made3d_annotate_prefs_v1';

export const ANNOTATE_SWATCHES = [
  { color: '#ff4d6d', label: 'Coral' },
  { color: '#facc15', label: 'Amarillo' },
  { color: '#38bdf8', label: 'Cian' },
  { color: '#4ade80', label: 'Verde' },
  { color: '#f97316', label: 'Naranja' },
  { color: '#c084fc', label: 'Violeta' },
  { color: '#ffffff', label: 'Blanco' },
  { color: '#111827', label: 'Negro' },
];

const DEFAULT_PREFS = {
  color: '#ff4d6d',
  size: 4,
  opacity: 0.95,
  placement: 'collide', // 'collide' | 'surface' | 'plane' | 'screen'
};

const VALID_PLACEMENTS = new Set(['collide', 'surface', 'plane', 'screen']);

const _raycaster = new Raycaster();
const _viewProj = new Mat4();
const _camPos = new Vec3();
const _camFwd = new Vec3();
const _planeOrigin = new Vec3();
const _diff = new Vec3();
const _hitPt = new Vec3();
const _norm = new Vec3();

const state = {
  mode: 'off', // 'off' | 'draw' | 'eraser'
  color: DEFAULT_PREFS.color,
  size: DEFAULT_PREFS.size,
  opacity: DEFAULT_PREFS.opacity,
  placement: DEFAULT_PREFS.placement,
  visible: true,
  toolbarExpanded: false,
  popoverOpen: false,
  strokes: [],
};

const DOUBLE_TAP_MS = 340;
let _lastBtnTapAt = 0;
let _activeStroke = null;
let _activePointerId = null;
let _lastPlaneAnchor = null;
let _lastScreenPt = null;
let _lastCollideMissed = false;
let _activePointers = new Set();
let _hoverPos = null;
let _erasing = false;
let _bound = false;
let _nextStrokeId = 1;
let _collideLayerCounter = 0;
let _collideGroup = null;
let _lastW = 0;
let _lastH = 0;
let _lastDpr = 1;

function bumpViewport(frames = 3) {
  viewport._dirtyFrames = Math.max(viewport._dirtyFrames || 0, frames);
}

function clamp(v, min, max, fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function loadPrefs() {
  if (typeof localStorage === 'undefined') return;
  try {
    const raw = localStorage.getItem(ANNOTATE_PREFS_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return;
    if (typeof parsed.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(parsed.color)) {
      state.color = parsed.color.toLowerCase();
    }
    state.size = Math.round(clamp(parsed.size, 1, 24, DEFAULT_PREFS.size));
    state.opacity = clamp(parsed.opacity, 0.1, 1, DEFAULT_PREFS.opacity);
    if (VALID_PLACEMENTS.has(parsed.placement)) {
      state.placement = parsed.placement;
    }
  } catch (_) {
    /* ignore storage read errors */
  }
}

function savePrefs() {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(
      ANNOTATE_PREFS_STORAGE_KEY,
      JSON.stringify({
        color: state.color,
        size: state.size,
        opacity: state.opacity,
        placement: state.placement,
      })
    );
  } catch (_) {
    /* ignore storage write errors */
  }
}

function getActiveCamera() {
  return viewport.gizmo?.camera || viewport.camera || null;
}

function getCanvasRect() {
  const overlay = dom.annotateOverlay;
  if (!overlay) return null;
  const r = overlay.getBoundingClientRect();
  return r && r.width > 0 && r.height > 0 ? r : null;
}

// ============================================================
// GRUPO Y MALLAS 3D PARA EL MODO "TOPAR EN OBJETOS"
// ============================================================
function ensureCollideGroup() {
  if (!viewport.scene) return null;
  if (!_collideGroup) {
    _collideGroup = new Object3D();
    _collideGroup.name = '__annotate_3d_group__';
    _collideGroup.exportable = false;
    _collideGroup.isHelper = () => true;
    _collideGroup.isPickable = () => false;
    _collideGroup.userData = { pickable: false, isAnnotateGroup: true };
  }
  _collideGroup.visible = state.visible;
  if (_collideGroup.parent !== viewport.scene) {
    viewport.scene.add(_collideGroup);
  }
  return _collideGroup;
}

function disposeStrokeMesh(stroke) {
  if (!stroke || !stroke.mesh) return;
  const mesh = stroke.mesh;
  if (mesh.parent) mesh.parent.remove(mesh);
  mesh.geometry?.dispose?.();
  if (mesh.material) {
    if (Array.isArray(mesh.material)) {
      mesh.material.forEach((m) => m?.dispose?.());
    } else {
      mesh.material.dispose?.();
    }
  }
  stroke.mesh = null;
}

function pushOrthoBasis(nx, ny, nz) {
  let ux, uy, uz;
  if (Math.abs(nx) < 0.85) {
    // cross((1,0,0), N)
    ux = 0;
    uy = -nz;
    uz = ny;
  } else {
    // cross((0,1,0), N)
    ux = nz;
    uy = 0;
    uz = -nx;
  }
  const ul = Math.hypot(ux, uy, uz) || 1;
  ux /= ul;
  uy /= ul;
  uz /= ul;
  // v = cross(N, u)
  const vx = ny * uz - nz * uy;
  const vy = nz * ux - nx * uz;
  const vz = nx * uy - ny * ux;
  return [ux, uy, uz, vx, vy, vz];
}

function appendDisc(positions, normals, indices, cx, cy, cz, nx, ny, nz, radius, segs = 10) {
  const base = positions.length / 3;
  const [ux, uy, uz, vx, vy, vz] = pushOrthoBasis(nx, ny, nz);
  positions.push(cx, cy, cz);
  normals.push(nx, ny, nz);
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const ca = Math.cos(a) * radius;
    const sa = Math.sin(a) * radius;
    positions.push(cx + ux * ca + vx * sa, cy + uy * ca + vy * sa, cz + uz * ca + vz * sa);
    normals.push(nx, ny, nz);
  }
  for (let i = 1; i <= segs; i++) {
    indices.push(base, base + i, base + i + 1);
  }
}

function appendSemiCap(
  positions,
  normals,
  indices,
  cx,
  cy,
  cz,
  nx,
  ny,
  nz,
  sx,
  sy,
  sz,
  dirX,
  dirY,
  dirZ,
  radius,
  segs = 5
) {
  const base = positions.length / 3;
  positions.push(cx, cy, cz);
  normals.push(nx, ny, nz);
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI;
    const cs = Math.cos(a) * radius;
    const sn = Math.sin(a) * radius;
    positions.push(
      cx + sx * cs + dirX * sn,
      cy + sy * cs + dirY * sn,
      cz + sz * cs + dirZ * sn
    );
    normals.push(nx, ny, nz);
  }
  for (let i = 1; i <= segs; i++) {
    indices.push(base, base + i, base + i + 1);
  }
}

function buildCollideGeometry(stroke) {
  const runs = stroke.runs || [];
  const positions = [];
  const normals = [];
  const indices = [];

  for (let r = 0; r < runs.length; r++) {
    const pts = runs[r];
    const n = pts.length;
    if (n === 0) continue;

    if (n === 1) {
      const p = pts[0];
      appendDisc(positions, normals, indices, p.x, p.y, p.z, p.nx, p.ny, p.nz, p.w, 10);
      continue;
    }

    const base = positions.length / 3;
    let prevSx = 0;
    let prevSy = 0;
    let prevSz = 0;
    let firstSx = 0;
    let firstSy = 0;
    let firstSz = 0;
    let firstTx = 0;
    let firstTy = 0;
    let firstTz = 0;
    let lastSx = 0;
    let lastSy = 0;
    let lastSz = 0;
    let lastTx = 0;
    let lastTy = 0;
    let lastTz = 0;

    for (let i = 0; i < n; i++) {
      const p = pts[i];
      const pPrev = pts[i > 0 ? i - 1 : i];
      const pNext = pts[i < n - 1 ? i + 1 : i];
      let tx = pNext.x - pPrev.x;
      let ty = pNext.y - pPrev.y;
      let tz = pNext.z - pPrev.z;
      const tl = Math.hypot(tx, ty, tz);
      if (tl > 1e-6) {
        tx /= tl;
        ty /= tl;
        tz /= tl;
      } else {
        tx = 1;
        ty = 0;
        tz = 0;
      }

      // side = cross(normal, tangent)
      let sx = p.ny * tz - p.nz * ty;
      let sy = p.nz * tx - p.nx * tz;
      let sz = p.nx * ty - p.ny * tx;
      let sl = Math.hypot(sx, sy, sz);
      if (sl < 1e-4) {
        if (i > 0) {
          sx = prevSx;
          sy = prevSy;
          sz = prevSz;
          sl = 1;
        } else {
          const b = pushOrthoBasis(p.nx, p.ny, p.nz);
          sx = b[0];
          sy = b[1];
          sz = b[2];
          sl = 1;
        }
      } else {
        sx /= sl;
        sy /= sl;
        sz /= sl;
      }

      if (i > 0 && sx * prevSx + sy * prevSy + sz * prevSz < 0) {
        sx = -sx;
        sy = -sy;
        sz = -sz;
      }
      prevSx = sx;
      prevSy = sy;
      prevSz = sz;

      if (i === 0) {
        firstSx = sx;
        firstSy = sy;
        firstSz = sz;
        firstTx = tx;
        firstTy = ty;
        firstTz = tz;
      }
      if (i === n - 1) {
        lastSx = sx;
        lastSy = sy;
        lastSz = sz;
        lastTx = tx;
        lastTy = ty;
        lastTz = tz;
      }

      const hw = p.w;
      positions.push(p.x - sx * hw, p.y - sy * hw, p.z - sz * hw);
      normals.push(p.nx, p.ny, p.nz);
      positions.push(p.x + sx * hw, p.y + sy * hw, p.z + sz * hw);
      normals.push(p.nx, p.ny, p.nz);
    }

    for (let i = 0; i < n - 1; i++) {
      const a = base + i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }

    // Tapas redondeadas en los extremos del trazo
    const p0 = pts[0];
    appendSemiCap(
      positions,
      normals,
      indices,
      p0.x,
      p0.y,
      p0.z,
      p0.nx,
      p0.ny,
      p0.nz,
      firstSx,
      firstSy,
      firstSz,
      -firstTx,
      -firstTy,
      -firstTz,
      p0.w,
      5
    );
    const pL = pts[n - 1];
    appendSemiCap(
      positions,
      normals,
      indices,
      pL.x,
      pL.y,
      pL.z,
      pL.nx,
      pL.ny,
      pL.nz,
      lastSx,
      lastSy,
      lastSz,
      lastTx,
      lastTy,
      lastTz,
      pL.w,
      5
    );
  }

  if (!positions.length) return null;
  const geom = new Geometry();
  geom.setAttribute('position', new Float32Array(positions), 3);
  geom.setAttribute('normal', new Float32Array(normals), 3);
  geom.setIndex(indices);
  return geom;
}

function rebuildCollideStrokeMesh(stroke) {
  if (!stroke || stroke.kind !== 'collide') return;
  const group = ensureCollideGroup();
  if (!group) return;

  const geom = buildCollideGeometry(stroke);
  if (!geom) {
    disposeStrokeMesh(stroke);
    return;
  }

  if (!stroke.mesh) {
    const mat = new BasicMaterial({
      color: stroke.color,
      opacity: stroke.opacity,
      transparent: stroke.opacity < 0.999,
      depthTest: true,
      depthWrite: false,
      side: 'double',
      twoPass: false,
    });
    const mesh = new Mesh(geom, mat);
    mesh.name = `__annotate_stroke_${stroke.id}__`;
    mesh.exportable = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.frustumCulled = false;
    mesh.renderOrder = 25;
    mesh.isHelper = () => true;
    mesh.isPickable = () => false;
    mesh.userData = { pickable: false, isAnnotateStroke: true, noSmallCull: true };
    stroke.mesh = mesh;
    group.add(mesh);
  } else {
    const oldGeom = stroke.mesh.geometry;
    stroke.mesh.geometry = geom;
    oldGeom?.dispose?.();
  }
}

function computeWorldHalfWidth(dist, cam, strokeSizePx) {
  const ref = dom.canvas || dom.viewportWrap || dom.annotateOverlay;
  const H = Math.max(120, ref?.clientHeight || 600);
  if (cam && cam.fov !== undefined) {
    const fovRad = (Number(cam.fov) || 50) * (Math.PI / 180);
    const worldPerPx = (2 * Math.max(0.05, dist) * Math.tan(fovRad * 0.5)) / H;
    return Math.max(0.0018, strokeSizePx * 0.5 * worldPerPx);
  }
  return Math.max(0.0018, strokeSizePx * 0.0016 * Math.max(1, dist * 0.15));
}

// ============================================================
// UI DE BOTONES Y POPOVER
// ============================================================
function syncOverlayPointerState() {
  const overlay = dom.annotateOverlay;
  if (!overlay) return;
  const interactive = state.mode === 'draw' || state.mode === 'eraser';
  overlay.classList.toggle('is-drawing', state.mode === 'draw');
  overlay.classList.toggle('is-erasing', state.mode === 'eraser');
  overlay.setAttribute('aria-hidden', interactive || state.strokes.length > 0 ? 'false' : 'true');
}

function syncButtonUI() {
  const btn = dom.btnAnnotate;
  const tools = dom.annotateTools;
  const eraserBtn = dom.btnAnnotateEraser;
  const navBtn = dom.btnAnnotateNav;
  const dot = dom.annotateColorDot;

  if (btn) {
    const isPencilActive = state.popoverOpen || state.mode === 'draw';
    btn.classList.toggle('is-active', isPencilActive);
    btn.classList.toggle('is-drawing', state.mode === 'draw');
    btn.classList.toggle('is-erasing', false);
    btn.setAttribute('aria-expanded', state.popoverOpen ? 'true' : 'false');
    btn.title = state.toolbarExpanded
      ? 'Lápiz: 1 toque pinta · 2 toques abre ajustes'
      : 'Anotar: 1 toque abre barra y pinta · 2 toques abre ajustes';
  }
  if (tools) {
    tools.hidden = !state.toolbarExpanded;
  }
  if (eraserBtn) {
    const active = state.mode === 'eraser';
    eraserBtn.classList.toggle('is-active', active);
    eraserBtn.setAttribute('aria-pressed', active ? 'true' : 'false');
  }
  if (navBtn) {
    const active = state.toolbarExpanded && state.mode === 'off';
    navBtn.classList.toggle('is-active', active);
    navBtn.setAttribute('aria-pressed', active ? 'true' : 'false');
  }
  if (dot) {
    dot.style.backgroundColor = state.color;
    dot.classList.toggle('is-hidden', !state.visible);
  }
  if (_collideGroup) {
    _collideGroup.visible = state.visible;
  }
  syncOverlayPointerState();
}

function el(tag, className, text = null) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== null) node.textContent = text;
  return node;
}

function makeSection(title) {
  const sec = el('div', 'sh-pop-sec');
  if (title) sec.appendChild(el('div', 'sh-pop-label', title));
  return sec;
}

function renderAnnotatePopover() {
  const pop = dom.annotatePopover;
  if (!pop) return;
  pop.textContent = '';

  const count = state.strokes.length;
  const countLabel =
    count === 0 ? 'Sin trazos' : count === 1 ? '1 trazo' : `${count} trazos`;

  const head = el('div', 'sh-pop-head');
  head.appendChild(el('span', 'sh-pop-title', 'Anotar (Lápiz)'));
  head.appendChild(el('span', 'sh-pop-mode', countLabel));
  pop.appendChild(head);

  // Ubicación del trazo (grid 2x2 limpio)
  const placeSec = makeSection('Ubicación');
  const placeGrid = el('div', 'ann-place-grid');
  const placeOptions = [
    {
      id: 'collide',
      label: 'Topar en objetos',
      title: 'Pinta encima de la malla 3D sin traspasar los objetos',
    },
    {
      id: 'surface',
      label: 'Superficie (guía)',
      title: 'Se pega al modelo y se ve a través de los objetos',
    },
    {
      id: 'plane',
      label: 'Plano 3D',
      title: 'Flota en un plano frente a la cámara',
    },
    {
      id: 'screen',
      label: 'Pantalla (2D)',
      title: 'Fijo sobre el visor',
    },
  ];
  for (const item of placeOptions) {
    const b = el('button', 'sh-seg-btn ann-place-btn', item.label);
    b.type = 'button';
    b.title = item.title;
    const isAct = item.id === state.placement;
    b.classList.toggle('is-active', isAct);
    b.setAttribute('aria-pressed', isAct ? 'true' : 'false');
    b.addEventListener('click', () => {
      state.placement = item.id;
      savePrefs();
      renderAnnotatePopover();
    });
    placeGrid.appendChild(b);
  }
  placeSec.appendChild(placeGrid);
  pop.appendChild(placeSec);

  // Color
  const colorSec = makeSection('Color');
  const swatchGrid = el('div', 'ann-swatch-grid');
  for (const sw of ANNOTATE_SWATCHES) {
    const b = el('button', 'ann-swatch-btn');
    b.type = 'button';
    b.title = sw.label;
    b.setAttribute('aria-label', `Color ${sw.label}`);
    b.style.backgroundColor = sw.color;
    const isSel = state.color.toLowerCase() === sw.color.toLowerCase();
    b.classList.toggle('is-active', isSel);
    b.setAttribute('aria-pressed', isSel ? 'true' : 'false');
    b.addEventListener('click', () => {
      state.color = sw.color.toLowerCase();
      if (state.mode === 'off') state.mode = 'draw';
      savePrefs();
      syncButtonUI();
      renderAnnotatePopover();
      bumpViewport(2);
    });
    swatchGrid.appendChild(b);
  }
  colorSec.appendChild(swatchGrid);

  const customRow = el('div', 'sh-color-row');
  customRow.appendChild(el('span', '', 'Personalizado'));
  const picker = el('input', 'sh-color-input');
  picker.type = 'color';
  picker.value = state.color;
  picker.setAttribute('aria-label', 'Color personalizado de anotaciones');
  picker.addEventListener('input', () => {
    state.color = picker.value.toLowerCase();
    savePrefs();
    syncButtonUI();
    pop.querySelectorAll('.ann-swatch-btn').forEach((sb, idx) => {
      const sw = ANNOTATE_SWATCHES[idx];
      const isMatch = Boolean(sw && sw.color.toLowerCase() === state.color);
      sb.classList.toggle('is-active', isMatch);
      sb.setAttribute('aria-pressed', isMatch ? 'true' : 'false');
    });
    const dotPreview = pop.querySelector('.ann-size-preview');
    if (dotPreview) dotPreview.style.backgroundColor = state.color;
    bumpViewport(2);
  });
  picker.addEventListener('change', () => renderAnnotatePopover());
  customRow.appendChild(picker);
  colorSec.appendChild(customRow);
  pop.appendChild(colorSec);

  // Grosor / Tamaño
  const styleSec = makeSection('Trazo');
  const sizeRow = el('div', 'sh-slider-row');
  const sizeHead = el('div', 'sh-slider-head');
  const sizeLabelWrap = el('span', 'ann-size-label');
  sizeLabelWrap.appendChild(el('span', '', 'Grosor'));
  const sizePreview = el('span', 'ann-size-preview');
  const previewPx = Math.max(3, Math.min(18, state.size));
  sizePreview.style.width = `${previewPx}px`;
  sizePreview.style.height = `${previewPx}px`;
  sizePreview.style.backgroundColor = state.color;
  sizePreview.style.opacity = String(state.opacity);
  sizeLabelWrap.appendChild(sizePreview);
  const sizeVal = el('span', 'sh-slider-val', `${state.size} px`);
  sizeHead.appendChild(sizeLabelWrap);
  sizeHead.appendChild(sizeVal);
  const sizeInput = document.createElement('input');
  sizeInput.type = 'range';
  sizeInput.min = '1';
  sizeInput.max = '24';
  sizeInput.step = '1';
  sizeInput.value = String(state.size);
  sizeInput.setAttribute('aria-label', 'Grosor del lápiz');
  sizeInput.addEventListener('input', () => {
    state.size = Math.round(clamp(sizeInput.value, 1, 24, DEFAULT_PREFS.size));
    sizeVal.textContent = `${state.size} px`;
    const px = Math.max(3, Math.min(18, state.size));
    sizePreview.style.width = `${px}px`;
    sizePreview.style.height = `${px}px`;
    syncRangeVisual(sizeInput);
    savePrefs();
    bumpViewport(2);
  });
  sizeRow.appendChild(sizeHead);
  sizeRow.appendChild(sizeInput);
  syncRangeVisual(sizeInput);
  styleSec.appendChild(sizeRow);

  // Opacidad
  const opRow = el('div', 'sh-slider-row');
  const opHead = el('div', 'sh-slider-head');
  opHead.appendChild(el('span', '', 'Opacidad'));
  const opVal = el('span', 'sh-slider-val', `${Math.round(state.opacity * 100)}%`);
  opHead.appendChild(opVal);
  const opInput = document.createElement('input');
  opInput.type = 'range';
  opInput.min = '0.1';
  opInput.max = '1';
  opInput.step = '0.05';
  opInput.value = String(state.opacity);
  opInput.setAttribute('aria-label', 'Opacidad del lápiz');
  opInput.addEventListener('input', () => {
    state.opacity = clamp(opInput.value, 0.1, 1, DEFAULT_PREFS.opacity);
    opVal.textContent = `${Math.round(state.opacity * 100)}%`;
    sizePreview.style.opacity = String(state.opacity);
    syncRangeVisual(opInput);
    savePrefs();
    bumpViewport(2);
  });
  opRow.appendChild(opHead);
  opRow.appendChild(opInput);
  syncRangeVisual(opInput);
  styleSec.appendChild(opRow);
  pop.appendChild(styleSec);

  // Acciones
  const actSec = makeSection('Acciones');
  const actRow = el('div', 'ann-actions-row');

  const undoBtn = el('button', 'sh-action-btn is-muted', 'Deshacer');
  undoBtn.type = 'button';
  undoBtn.disabled = count === 0;
  undoBtn.addEventListener('click', () => {
    undoAnnotateStroke();
    renderAnnotatePopover();
  });

  const visBtn = el(
    'button',
    `sh-action-btn${state.visible ? ' is-muted' : ''}`,
    state.visible ? 'Ocultar' : 'Mostrar'
  );
  visBtn.type = 'button';
  visBtn.addEventListener('click', () => {
    state.visible = !state.visible;
    syncButtonUI();
    renderAnnotatePopover();
    bumpViewport(2);
  });

  const clearBtn = el('button', 'sh-action-btn ann-danger-btn', 'Limpiar');
  clearBtn.type = 'button';
  clearBtn.title = 'Eliminar todos los trazos';
  clearBtn.disabled = count === 0;
  clearBtn.addEventListener('click', () => {
    clearAnnotateStrokes();
    renderAnnotatePopover();
  });

  actRow.appendChild(undoBtn);
  actRow.appendChild(visBtn);
  actRow.appendChild(clearBtn);
  actSec.appendChild(actRow);
  pop.appendChild(actSec);
}

// ============================================================
// API DE CONTROL
// ============================================================
export function setAnnotateMode(mode, { rerender = false } = {}) {
  const next = mode === 'draw' || mode === 'eraser' ? mode : 'off';
  if (next !== 'off' && !state.visible) {
    state.visible = true;
  }
  state.mode = next;
  if (next === 'off') {
    cancelActiveStroke();
    _hoverPos = null;
    _erasing = false;
  }
  syncButtonUI();
  if (rerender && state.popoverOpen) renderAnnotatePopover();
  bumpViewport(2);
}

export function undoAnnotateStroke() {
  if (!state.strokes.length) return false;
  const removed = state.strokes.pop();
  if (removed?.kind === 'collide') disposeStrokeMesh(removed);
  syncButtonUI();
  bumpViewport(2);
  return true;
}

export function clearAnnotateStrokes() {
  if (!state.strokes.length) return false;
  for (let i = 0; i < state.strokes.length; i++) {
    if (state.strokes[i]?.kind === 'collide') disposeStrokeMesh(state.strokes[i]);
  }
  state.strokes.length = 0;
  syncButtonUI();
  bumpViewport(2);
  return true;
}

export function closeAnnotatePopover() {
  state.popoverOpen = false;
  if (dom.annotatePopover) dom.annotatePopover.hidden = true;
  syncButtonUI();
}

export function openAnnotatePopover() {
  if (!dom.annotatePopover) return;
  closeShadingPopover();
  state.toolbarExpanded = true;
  state.popoverOpen = true;
  if (state.mode === 'off') {
    state.mode = 'draw';
    if (!state.visible) state.visible = true;
  }
  renderAnnotatePopover();
  dom.annotatePopover.hidden = false;
  syncButtonUI();
  bumpViewport(2);
}

export function exitAnnotateTool() {
  state.toolbarExpanded = false;
  state.popoverOpen = false;
  _lastBtnTapAt = 0;
  if (dom.annotatePopover) dom.annotatePopover.hidden = true;
  setAnnotateMode('off');
}

export function toggleAnnotatePopover() {
  if (state.popoverOpen) closeAnnotatePopover();
  else openAnnotatePopover();
}

// ============================================================
// RAYCASTING Y PROYECCIÓN
// ============================================================
function getPlaneAnchor(cam) {
  if (_lastPlaneAnchor) return _lastPlaneAnchor;
  const t = viewport.controls?.target;
  if (t && Number.isFinite(t.x) && Number.isFinite(t.y) && Number.isFinite(t.z)) {
    return _planeOrigin.set(t.x, t.y, t.z);
  }
  cam.getWorldPosition(_camPos);
  cam.getWorldForward(_camFwd);
  return _planeOrigin.copy(_camPos).addScaledVector(_camFwd, 6);
}

function raycastUserSurface(ndcX, ndcY, cam) {
  _raycaster.setFromCamera({ x: ndcX, y: ndcY }, cam);
  const objs = sceneStore.userObjects || [];
  if (!objs.length) return null;
  const hits = _raycaster.intersectObjects(objs, true);
  for (let i = 0; i < hits.length; i++) {
    const hit = hits[i];
    const obj = hit?.object;
    if (!obj || !obj.isMesh || obj.visible === false) continue;
    if (obj.isHelper && obj.isHelper()) continue;
    if (obj.isCameraHelper || obj.isLightHelper) continue;
    if (obj.userData?.isAnnotateStroke) continue;
    const dist = Number(hit.distance);
    if (!Number.isFinite(dist) || dist <= 0.01) continue;
    return hit;
  }
  return null;
}

function pickCollidePoint(clientX, clientY, strokeSizePx, layerIdx) {
  const rect = getCanvasRect();
  const cam = getActiveCamera();
  if (!rect || !cam) return null;
  const lx = clientX - rect.left;
  const ly = clientY - rect.top;
  const ndcX = (lx / rect.width) * 2 - 1;
  const ndcY = 1 - (ly / rect.height) * 2;
  cam.updateWorldMatrix?.(true, false);

  const hit = raycastUserSurface(ndcX, ndcY, cam);
  if (!hit) return null;

  if (hit.normal) {
    _norm.copy(hit.normal).normalize();
    // Aseguramos que la normal apunte hacia el lado visible de la cámara
    const rd = _raycaster.ray.direction;
    if (_norm.x * rd.x + _norm.y * rd.y + _norm.z * rd.z > 0) {
      _norm.multiplyScalar(-1);
    }
  } else {
    _norm.copy(_raycaster.ray.direction).multiplyScalar(-1);
  }

  const dist = hit.distance;
  const lift = Math.min(0.025, Math.max(0.005, dist * 0.0035)) + (layerIdx % 12) * 0.00045;
  _hitPt.copy(hit.point).addScaledVector(_norm, lift);
  const w = computeWorldHalfWidth(dist, cam, strokeSizePx);

  return {
    pt: {
      x: _hitPt.x,
      y: _hitPt.y,
      z: _hitPt.z,
      nx: _norm.x,
      ny: _norm.y,
      nz: _norm.z,
      w,
    },
    lx,
    ly,
  };
}

function pickWorldOrScreenPoint(clientX, clientY, { isStart = false } = {}) {
  const rect = getCanvasRect();
  if (!rect) return null;
  const lx = clientX - rect.left;
  const ly = clientY - rect.top;
  const nx = lx / rect.width;
  const ny = ly / rect.height;

  if (state.placement === 'screen') {
    return { pt: { nx, ny }, lx, ly };
  }

  const cam = getActiveCamera();
  if (!cam) return null;
  cam.updateWorldMatrix?.(true, false);

  const ndcX = nx * 2 - 1;
  const ndcY = 1 - ny * 2;
  _raycaster.setFromCamera({ x: ndcX, y: ndcY }, cam);

  if (state.placement === 'surface') {
    const hit = raycastUserSurface(ndcX, ndcY, cam);
    if (hit) {
      const dist = hit.distance;
      const lift = Math.min(0.02, Math.max(0.0025, dist * 0.0028));
      _hitPt.copy(hit.point).addScaledVector(_raycaster.ray.direction, -lift);
      _lastPlaneAnchor = { x: _hitPt.x, y: _hitPt.y, z: _hitPt.z };
      return { pt: { x: _hitPt.x, y: _hitPt.y, z: _hitPt.z }, lx, ly };
    }
  }

  const anchor = isStart ? null : _lastPlaneAnchor;
  const planePt = anchor
    ? _planeOrigin.set(anchor.x, anchor.y, anchor.z)
    : getPlaneAnchor(cam);
  cam.getWorldForward(_camFwd);
  const denom =
    _raycaster.ray.direction.x * _camFwd.x +
    _raycaster.ray.direction.y * _camFwd.y +
    _raycaster.ray.direction.z * _camFwd.z;
  if (Math.abs(denom) > 1e-4) {
    _diff.copy(planePt).sub(_raycaster.ray.origin);
    const t =
      (_diff.x * _camFwd.x + _diff.y * _camFwd.y + _diff.z * _camFwd.z) / denom;
    if (Number.isFinite(t) && t > 0.05 && t < 5000) {
      _raycaster.at(t, _hitPt);
      if (isStart) _lastPlaneAnchor = { x: _hitPt.x, y: _hitPt.y, z: _hitPt.z };
      return { pt: { x: _hitPt.x, y: _hitPt.y, z: _hitPt.z }, lx, ly };
    }
  }

  cam.getWorldPosition(_camPos);
  const fallbackDist = Math.max(1, Math.min(50, _diff.copy(planePt).sub(_camPos).length() || 6));
  _raycaster.at(fallbackDist, _hitPt);
  return { pt: { x: _hitPt.x, y: _hitPt.y, z: _hitPt.z }, lx, ly };
}

function projectPoint(pt, kind, vpElems, W, H) {
  if (kind === 'screen') {
    return { x: pt.nx * W, y: pt.ny * H, visible: true };
  }
  const x = pt.x;
  const y = pt.y;
  const z = pt.z;
  const w = vpElems[3] * x + vpElems[7] * y + vpElems[11] * z + vpElems[15];
  if (!Number.isFinite(w) || w <= 0.001) {
    return { x: 0, y: 0, visible: false };
  }
  const invW = 1 / w;
  const ndcX = (vpElems[0] * x + vpElems[4] * y + vpElems[8] * z + vpElems[12]) * invW;
  const ndcY = (vpElems[1] * x + vpElems[5] * y + vpElems[9] * z + vpElems[13]) * invW;
  return {
    x: (ndcX * 0.5 + 0.5) * W,
    y: (0.5 - ndcY * 0.5) * H,
    visible: true,
  };
}

function distToSegmentSq(px, py, ax, ay, bx, by) {
  const abx = bx - ax;
  const aby = by - ay;
  const apx = px - ax;
  const apy = py - ay;
  const abLenSq = abx * abx + aby * aby;
  if (abLenSq <= 1e-6) return apx * apx + apy * apy;
  let t = (apx * abx + apy * aby) / abLenSq;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  const dx = ax + abx * t - px;
  const dy = ay + aby * t - py;
  return dx * dx + dy * dy;
}

function hitTestPointList(pts, kind, vpElems, W, H, lx, ly, hitRadiusSq) {
  if (!pts || !pts.length) return false;
  if (pts.length === 1) {
    const p = projectPoint(pts[0], kind, vpElems, W, H);
    if (!p.visible) return false;
    const dx = p.x - lx;
    const dy = p.y - ly;
    return dx * dx + dy * dy <= hitRadiusSq;
  }
  let prev = null;
  for (let j = 0; j < pts.length; j++) {
    const curr = projectPoint(pts[j], kind, vpElems, W, H);
    if (!curr.visible) {
      prev = null;
      continue;
    }
    if (prev && distToSegmentSq(lx, ly, prev.x, prev.y, curr.x, curr.y) <= hitRadiusSq) {
      return true;
    }
    prev = curr;
  }
  return false;
}

function eraseAtClientPos(clientX, clientY) {
  if (!state.strokes.length) return false;
  const rect = getCanvasRect();
  const cam = getActiveCamera();
  if (!rect || !cam) return false;

  const lx = clientX - rect.left;
  const ly = clientY - rect.top;
  const radius = Math.max(10, state.size * 1.6);
  const rSq = radius * radius;
  const W = rect.width;
  const H = rect.height;

  cam.updateWorldMatrix?.(true, false);
  cam.updateViewMatrix?.();
  _viewProj.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  const vpElems = _viewProj.elements;

  let removed = false;
  for (let i = state.strokes.length - 1; i >= 0; i--) {
    const stroke = state.strokes[i];
    const hitRadiusSq = rSq + Math.max(0, stroke.size * 0.5) ** 2;
    let hit = false;
    if (stroke.kind === 'collide') {
      const runs = stroke.runs || [];
      for (let r = 0; r < runs.length && !hit; r++) {
        hit = hitTestPointList(runs[r], 'world', vpElems, W, H, lx, ly, hitRadiusSq);
      }
    } else {
      hit = hitTestPointList(stroke.points, stroke.kind, vpElems, W, H, lx, ly, hitRadiusSq);
    }
    if (hit) {
      if (stroke.kind === 'collide') disposeStrokeMesh(stroke);
      state.strokes.splice(i, 1);
      removed = true;
    }
  }
  if (removed) {
    if (state.popoverOpen) renderAnnotatePopover();
    bumpViewport(2);
  }
  return removed;
}

// ============================================================
// EVENTOS DE PUNTERO
// ============================================================
function cancelActiveStroke() {
  if (_activeStroke) {
    if (_activeStroke.kind === 'collide') disposeStrokeMesh(_activeStroke);
    const idx = state.strokes.indexOf(_activeStroke);
    if (idx !== -1) state.strokes.splice(idx, 1);
    _activeStroke = null;
  }
  _activePointerId = null;
  _lastPlaneAnchor = null;
  _lastScreenPt = null;
  _lastCollideMissed = false;
  _erasing = false;
  bumpViewport(2);
}

function onPointerDown(e) {
  if (state.mode !== 'draw' && state.mode !== 'eraser') return;
  if (e.pointerType === 'mouse' && e.button !== 0) return;

  _activePointers.add(e.pointerId);
  if (_activePointers.size > 1) {
    cancelActiveStroke();
    return;
  }

  if (state.popoverOpen) {
    closeAnnotatePopover();
  }

  e.preventDefault();
  e.stopPropagation();

  const overlay = dom.annotateOverlay;
  try {
    overlay?.setPointerCapture?.(e.pointerId);
  } catch (_) {}

  _activePointerId = e.pointerId;
  const rect = getCanvasRect();
  if (rect) {
    _hoverPos = { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  if (state.mode === 'eraser') {
    _erasing = true;
    eraseAtClientPos(e.clientX, e.clientY);
    return;
  }

  if (state.placement === 'collide') {
    _lastCollideMissed = false;
    const layerIdx = _collideLayerCounter++;
    const res = pickCollidePoint(e.clientX, e.clientY, state.size, layerIdx);
    if (!res) {
      _activeStroke = null;
      _lastCollideMissed = true;
      return;
    }
    const stroke = {
      id: _nextStrokeId++,
      kind: 'collide',
      color: state.color,
      size: state.size,
      opacity: state.opacity,
      layerIdx,
      runs: [[res.pt]],
      mesh: null,
    };
    state.strokes.push(stroke);
    _activeStroke = stroke;
    _lastScreenPt = { x: res.lx, y: res.ly };
    rebuildCollideStrokeMesh(stroke);
    bumpViewport(3);
    return;
  }

  _lastPlaneAnchor = null;
  const res = pickWorldOrScreenPoint(e.clientX, e.clientY, { isStart: true });
  if (!res) return;

  const stroke = {
    id: _nextStrokeId++,
    kind: state.placement === 'screen' ? 'screen' : 'world',
    color: state.color,
    size: state.size,
    opacity: state.opacity,
    points: [res.pt],
  };
  state.strokes.push(stroke);
  _activeStroke = stroke;
  _lastScreenPt = { x: res.lx, y: res.ly };
  bumpViewport(3);
}

function onPointerMove(e) {
  if (state.mode !== 'draw' && state.mode !== 'eraser') return;
  const rect = getCanvasRect();
  if (rect) {
    _hoverPos = { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }
  if (_activePointerId !== e.pointerId) {
    bumpViewport(1);
    return;
  }
  if (_activePointers.size > 1) return;

  e.preventDefault();
  e.stopPropagation();

  if (state.mode === 'eraser' && _erasing) {
    eraseAtClientPos(e.clientX, e.clientY);
    return;
  }

  if (state.placement === 'collide') {
    const layerIdx = _activeStroke ? _activeStroke.layerIdx : _collideLayerCounter++;
    const res = pickCollidePoint(e.clientX, e.clientY, _activeStroke?.size ?? state.size, layerIdx);
    if (!res) {
      _lastCollideMissed = true;
      return;
    }
    if (!_activeStroke) {
      const stroke = {
        id: _nextStrokeId++,
        kind: 'collide',
        color: state.color,
        size: state.size,
        opacity: state.opacity,
        layerIdx,
        runs: [[res.pt]],
        mesh: null,
      };
      state.strokes.push(stroke);
      _activeStroke = stroke;
      _lastScreenPt = { x: res.lx, y: res.ly };
      _lastCollideMissed = false;
      rebuildCollideStrokeMesh(stroke);
      bumpViewport(3);
      return;
    }
    if (!_lastCollideMissed && _lastScreenPt) {
      const dx = res.lx - _lastScreenPt.x;
      const dy = res.ly - _lastScreenPt.y;
      if (dx * dx + dy * dy < 9) return; // ~3 px mínimo para cintas 3D fluidas
    }
    if (_lastCollideMissed) {
      // Si se salió de la malla y volvió a entrar, abrimos nuevo segmento sin cruzar el aire
      _activeStroke.runs.push([res.pt]);
      _lastCollideMissed = false;
    } else {
      _activeStroke.runs[_activeStroke.runs.length - 1].push(res.pt);
    }
    _lastScreenPt = { x: res.lx, y: res.ly };
    rebuildCollideStrokeMesh(_activeStroke);
    bumpViewport(3);
    return;
  }

  if (!_activeStroke) return;
  const res = pickWorldOrScreenPoint(e.clientX, e.clientY, { isStart: false });
  if (!res) return;

  if (_lastScreenPt) {
    const dx = res.lx - _lastScreenPt.x;
    const dy = res.ly - _lastScreenPt.y;
    if (dx * dx + dy * dy < 6.25) return;
  }
  _activeStroke.points.push(res.pt);
  _lastScreenPt = { x: res.lx, y: res.ly };
  bumpViewport(2);
}

function onPointerUpOrCancel(e) {
  _activePointers.delete(e.pointerId);
  const overlay = dom.annotateOverlay;
  if (overlay?.hasPointerCapture?.(e.pointerId)) {
    try {
      overlay.releasePointerCapture(e.pointerId);
    } catch (_) {}
  }
  if (_activePointerId === e.pointerId) {
    _activeStroke = null;
    _activePointerId = null;
    _lastPlaneAnchor = null;
    _lastScreenPt = null;
    _lastCollideMissed = false;
    _erasing = false;
    syncButtonUI();
    bumpViewport(2);
  }
}

function onPointerLeave() {
  if (_activePointerId === null) {
    _hoverPos = null;
    bumpViewport(1);
  }
}

// ============================================================
// RENDER OVERLAY 2D
// ============================================================
function drawSmoothRun(ctx, run) {
  const n = run.length;
  if (n === 0) return;
  if (n === 1) {
    ctx.beginPath();
    ctx.arc(run[0].x, run[0].y, ctx.lineWidth * 0.5, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  ctx.beginPath();
  ctx.moveTo(run[0].x, run[0].y);
  if (n === 2) {
    ctx.lineTo(run[1].x, run[1].y);
  } else {
    for (let i = 1; i < n - 1; i++) {
      const midX = (run[i].x + run[i + 1].x) * 0.5;
      const midY = (run[i].y + run[i + 1].y) * 0.5;
      ctx.quadraticCurveTo(run[i].x, run[i].y, midX, midY);
    }
    const last = run[n - 1];
    ctx.lineTo(last.x, last.y);
  }
  ctx.stroke();
}

export function renderAnnotateOverlay(camera) {
  if (_collideGroup && viewport.scene && _collideGroup.parent !== viewport.scene) {
    ensureCollideGroup();
  }

  const overlay = dom.annotateOverlay;
  if (!overlay) return;

  const ref = dom.canvas || dom.viewportWrap || overlay;
  const W = Math.max(0, Math.floor(ref.clientWidth || overlay.clientWidth || 0));
  const H = Math.max(0, Math.floor(ref.clientHeight || overlay.clientHeight || 0));
  if (W <= 0 || H <= 0) return;

  const dpr = Math.max(
    1,
    Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2)
  );
  if (W !== _lastW || H !== _lastH || dpr !== _lastDpr) {
    overlay.width = Math.round(W * dpr);
    overlay.height = Math.round(H * dpr);
    _lastW = W;
    _lastH = H;
    _lastDpr = dpr;
  }

  const ctx = overlay.getContext('2d');
  if (!ctx) return;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);

  let has2dStrokes = false;
  if (state.visible && state.strokes.length) {
    for (let i = 0; i < state.strokes.length; i++) {
      if (state.strokes[i].kind !== 'collide') {
        has2dStrokes = true;
        break;
      }
    }
  }
  const showCursor = Boolean(_hoverPos && (state.mode === 'draw' || state.mode === 'eraser'));
  if (!has2dStrokes && !showCursor) return;

  if (has2dStrokes && camera) {
    camera.updateWorldMatrix?.(true, false);
    camera.updateViewMatrix?.();
    _viewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const vpElems = _viewProj.elements;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let i = 0; i < state.strokes.length; i++) {
      const stroke = state.strokes[i];
      if (stroke.kind === 'collide') continue;
      const pts = stroke.points;
      if (!pts || !pts.length) continue;

      ctx.strokeStyle = stroke.color;
      ctx.fillStyle = stroke.color;
      ctx.globalAlpha = stroke.opacity;
      ctx.lineWidth = stroke.size;

      let run = [];
      for (let j = 0; j < pts.length; j++) {
        const p = projectPoint(pts[j], stroke.kind, vpElems, W, H);
        if (p.visible) {
          run.push(p);
        } else if (run.length) {
          drawSmoothRun(ctx, run);
          run = [];
        }
      }
      if (run.length) drawSmoothRun(ctx, run);
    }
    ctx.restore();
  }

  if (showCursor && _hoverPos) {
    ctx.save();
    if (state.mode === 'eraser') {
      const r = Math.max(10, state.size * 1.6);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(_hoverPos.x, _hoverPos.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.7)';
      ctx.lineDashOffset = 3.5;
      ctx.beginPath();
      ctx.arc(_hoverPos.x, _hoverPos.y, r, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      const r = Math.max(2, state.size * 0.5);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.arc(_hoverPos.x, _hoverPos.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = state.color;
      ctx.globalAlpha = Math.min(0.45, state.opacity);
      ctx.fill();
    }
    ctx.restore();
  }
}

export function initAnnotateTool() {
  loadPrefs();
  ensureCollideGroup();
  syncButtonUI();

  if (_bound) return;
  _bound = true;

  if (dom.btnAnnotate) {
    dom.btnAnnotate.addEventListener('click', (e) => {
      e.stopPropagation();
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const isDoubleTap = _lastBtnTapAt > 0 && now - _lastBtnTapAt <= DOUBLE_TAP_MS;
      if (isDoubleTap) {
        _lastBtnTapAt = 0;
        toggleAnnotatePopover();
        return;
      }
      _lastBtnTapAt = now;
      if (!state.toolbarExpanded) {
        state.toolbarExpanded = true;
        setAnnotateMode('draw');
      } else {
        if (state.popoverOpen) closeAnnotatePopover();
        setAnnotateMode('draw');
      }
    });
  }

  if (dom.btnAnnotateEraser) {
    dom.btnAnnotateEraser.addEventListener('click', (e) => {
      e.stopPropagation();
      _lastBtnTapAt = 0;
      closeAnnotatePopover();
      setAnnotateMode('eraser');
    });
  }

  if (dom.btnAnnotateNav) {
    dom.btnAnnotateNav.addEventListener('click', (e) => {
      e.stopPropagation();
      _lastBtnTapAt = 0;
      closeAnnotatePopover();
      state.toolbarExpanded = true;
      setAnnotateMode('off');
    });
  }

  if (dom.btnAnnotateStop) {
    dom.btnAnnotateStop.addEventListener('click', (e) => {
      e.stopPropagation();
      exitAnnotateTool();
    });
  }

  const overlay = dom.annotateOverlay;
  if (overlay) {
    overlay.addEventListener('pointerdown', onPointerDown);
    overlay.addEventListener('pointermove', onPointerMove);
    overlay.addEventListener('pointerup', onPointerUpOrCancel);
    overlay.addEventListener('pointercancel', onPointerUpOrCancel);
    overlay.addEventListener('pointerleave', onPointerLeave);
    overlay.addEventListener('contextmenu', (e) => {
      if (state.mode === 'draw' || state.mode === 'eraser') e.preventDefault();
    });
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('pointerdown', (e) => {
      if (!state.popoverOpen) return;
      const t = e.target;
      if (dom.annotatePopover?.contains?.(t)) return;
      if (dom.btnAnnotate?.contains?.(t)) return;
      if (dom.annotateTools?.contains?.(t)) return;
      closeAnnotatePopover();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (state.popoverOpen) {
        closeAnnotatePopover();
      } else if (state.toolbarExpanded || state.mode === 'draw' || state.mode === 'eraser') {
        exitAnnotateTool();
      }
    });
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('made3d:app-mode-change', () => {
      closeAnnotatePopover();
    });
    window.addEventListener('made3d:shading-popover-open', () => {
      closeAnnotatePopover();
    });
  }
}
