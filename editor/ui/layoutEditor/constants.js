import { clientToLocalPoint, clientToViewportPoint } from '../../../made3d.module.js';

export const LONG_PRESS_MS = 420;
export const DRAG_THRESHOLD_PX = 8;

export const SNAP_GRID_CELLS = [
  { pos: 'top-left', label: 'Arriba Izq', arrow: '↖' },
  { pos: 'top-center', label: 'Arriba Centro', arrow: '↑' },
  { pos: 'top-right', label: 'Arriba Der', arrow: '↗' },
  { pos: 'left', label: 'Izquierda', arrow: '←' },
  { pos: null, label: 'Visor', arrow: '◇' },
  { pos: 'right', label: 'Derecha', arrow: '→' },
  { pos: 'bottom-left', label: 'Abajo Izq', arrow: '↙' },
  { pos: 'bottom-center', label: 'Abajo Centro', arrow: '↓' },
  { pos: 'bottom-right', label: 'Abajo Der', arrow: '↘' },
];

export const WORKSPACE_SHORT_LABELS = {
  pose: 'Modo Objeto',
  modelar: 'Esculpido',
  edicion: 'Edición',
  pintar: 'Pintar',
  esqueleto: 'Esqueleto',
  animacion: 'Línea de tiempo',
};

export const RIG_SUB_SHORT_LABELS = {
  fk: 'FK',
  weights: 'Pesos',
  ik: 'IK 2D',
};

export function getLayoutEditorParams() {
  if (typeof window === 'undefined') return { mode: '', profileId: '' };
  try {
    const sp = new URLSearchParams(window.location.search);
    const val = sp.get('layoutEditor');
    const mode = val === 'horizontal' || val === 'vertical' ? val : '';
    const profileId = mode ? sp.get('profileId') || '' : '';
    return { mode, profileId };
  } catch (_) {
    return { mode: '', profileId: '' };
  }
}

export function getLayoutEditorMode() {
  return getLayoutEditorParams().mode;
}

export function getLogicalPointInContainer(container, clientEvent) {
  const [lx, ly] = clientToLocalPoint(container, clientEvent);
  return { x: lx, y: ly };
}

export function measureLogicalRect(el) {
  const rect = el.getBoundingClientRect();
  const tl = clientToViewportPoint({ clientX: rect.left, clientY: rect.top });
  const br = clientToViewportPoint({ clientX: rect.right, clientY: rect.bottom });
  const left = Math.min(tl.x, br.x);
  const right = Math.max(tl.x, br.x);
  const top = Math.min(tl.y, br.y);
  const bottom = Math.max(tl.y, br.y);
  return {
    left,
    top,
    right,
    bottom,
    width: Math.max(1, right - left),
    height: Math.max(1, bottom - top),
    cx: (left + right) * 0.5,
    cy: (top + bottom) * 0.5,
  };
}
