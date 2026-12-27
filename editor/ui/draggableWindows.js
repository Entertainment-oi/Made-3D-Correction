import { getLogicalSafeAreaInsets, getLogicalViewportSize } from '../../src/core/viewportCoords.js';

const DRAG_SPECS = [
  { handle: '.m3d-color-head', panel: '.m3d-color-panel' },
  { handle: '.flyout-header', panel: '.side-flyout' },
  { handle: '.tl-pop-title', panel: '.tl-popover' },
  { handle: '.anim-mgr-head', panel: '.paint-manager-popover, #anim-manager-popover' },
  { handle: '.studio-modal-head', panel: '.studio-modal-card' },
  { handle: '.m3d-window-drag-handle', panel: '[data-drag-window]' },
];

const HANDLE_SELECTOR = DRAG_SPECS.map((s) => s.handle).join(', ');
const IGNORE_TARGET_SELECTOR = [
  'button',
  'a',
  'input',
  'select',
  'textarea',
  'label',
  '[role="button"]',
  '[contenteditable="true"]',
  '[data-close-flyout]',
  '.flyout-close-btn',
  '.m3d-mini-close',
  '.xyz-panel-close',
  '.mini-accent-btn',
  '.paint-mgr-icon-btn',
].join(', ');

const _draggedPanels = new Set();
let _bound = false;
let _activeDrag = null;
let _lastOrientation = '';
let _lastTap = { panel: null, time: 0 };

function findDragPair(target) {
  if (!target || typeof target.closest !== 'function') return null;
  if (target.closest(IGNORE_TARGET_SELECTOR)) return null;
  const handle = target.closest(HANDLE_SELECTOR);
  if (!handle) return null;

  for (const spec of DRAG_SPECS) {
    if (!handle.matches(spec.handle)) continue;
    const panel = handle.closest(spec.panel);
    if (!panel || panel.hidden) return null;
    if (panel.hasAttribute('data-no-drag') || panel.closest?.('[data-no-drag]') || handle.closest?.('[data-no-drag]')) {
      return null;
    }
    if (spec.panel === '.studio-modal-card') {
      const rect = panel.getBoundingClientRect();
      const { width: vpW, height: vpH } = getLogicalViewportSize();
      if (vpW > 0 && vpH > 0 && rect.width >= vpW * 0.94 && rect.height >= vpH * 0.94) {
        return null;
      }
    }
    return { handle, panel };
  }
  return null;
}

function readDragOffset(panel) {
  const x = parseFloat(panel.dataset.dragX || '0');
  const y = parseFloat(panel.dataset.dragY || '0');
  return {
    x: Number.isFinite(x) ? x : 0,
    y: Number.isFinite(y) ? y : 0,
  };
}

function writeDragOffset(panel, x, y) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  panel.dataset.dragX = String(rx);
  panel.dataset.dragY = String(ry);
  panel.style.setProperty('--m3d-drag-x', `${rx}px`);
  panel.style.setProperty('--m3d-drag-y', `${ry}px`);
  if (rx !== 0 || ry !== 0) {
    panel.classList.add('is-user-dragged');
    _draggedPanels.add(panel);
  } else {
    panel.classList.remove('is-user-dragged');
    _draggedPanels.delete(panel);
  }
}

function getSafeBounds() {
  const { width: vpW, height: vpH } = getLogicalViewportSize();
  const safe = getLogicalSafeAreaInsets();
  const pad = 4;
  return {
    minX: Math.max(pad, (safe.left || 0) + pad),
    maxX: Math.max(pad + 60, vpW - Math.max(pad, (safe.right || 0) + pad)),
    minY: Math.max(pad, (safe.topbarH ? Math.min(safe.topbarH, 48) : 0) * 0 + (safe.barTop || 0) + pad),
    maxY: Math.max(pad + 60, vpH - Math.max(pad, (safe.bottom || 0) + pad)),
    vpW,
    vpH,
  };
}

function clampDelta(baseRect, handleHeight, rawDx, rawDy) {
  const b = getSafeBounds();
  const w = Math.max(40, baseRect.width || 0);
  const h = Math.max(36, baseRect.height || 0);
  const hh = Math.max(24, Math.min(48, handleHeight || 32));

  let minDx;
  let maxDx;
  if (w <= b.maxX - b.minX) {
    minDx = b.minX - baseRect.left;
    maxDx = b.maxX - baseRect.right;
  } else {
    const keepVisible = 96;
    minDx = b.minX + keepVisible - baseRect.right;
    maxDx = b.maxX - keepVisible - baseRect.left;
  }

  let minDy;
  let maxDy;
  if (h <= b.maxY - b.minY) {
    minDy = b.minY - baseRect.top;
    maxDy = b.maxY - baseRect.bottom;
  } else {
    minDy = b.minY - baseRect.top;
    maxDy = b.maxY - hh - baseRect.top;
  }

  if (minDx > maxDx) {
    const mid = (minDx + maxDx) * 0.5;
    minDx = mid;
    maxDx = mid;
  }
  if (minDy > maxDy) {
    const mid = (minDy + maxDy) * 0.5;
    minDy = mid;
    maxDy = mid;
  }

  return {
    dx: Math.min(maxDx, Math.max(minDx, rawDx)),
    dy: Math.min(maxDy, Math.max(minDy, rawDy)),
  };
}

export function resetWindowDrag(panel, { animate = true } = {}) {
  if (!panel) return;
  if (animate) {
    panel.classList.add('is-drag-resetting');
    setTimeout(() => panel.classList.remove('is-drag-resetting'), 220);
  }
  writeDragOffset(panel, 0, 0);
}

export function clampDraggedWindow(panel) {
  if (!panel || !panel.isConnected || panel.hidden) return;
  const cur = readDragOffset(panel);
  if (cur.x === 0 && cur.y === 0) return;
  const rect = panel.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const baseRect = {
    left: rect.left - cur.x,
    right: rect.right - cur.x,
    top: rect.top - cur.y,
    bottom: rect.bottom - cur.y,
    width: rect.width,
    height: rect.height,
  };
  const next = clampDelta(baseRect, 34, cur.x, cur.y);
  if (Math.round(next.dx) !== Math.round(cur.x) || Math.round(next.dy) !== Math.round(cur.y)) {
    writeDragOffset(panel, next.dx, next.dy);
  }
}

export function resetAllDraggedWindows() {
  for (const panel of Array.from(_draggedPanels)) {
    if (!panel.isConnected) {
      _draggedPanels.delete(panel);
      continue;
    }
    writeDragOffset(panel, 0, 0);
  }
}

export function bindDraggableWindows() {
  if (_bound || typeof document === 'undefined') return;
  _bound = true;

  const getOrient = () => {
    const { width, height } = getLogicalViewportSize();
    return width >= height ? 'h' : 'v';
  };
  _lastOrientation = getOrient();

  const onPointerDown = (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (_activeDrag) return;
    const pair = findDragPair(e.target);
    if (!pair) return;

    const { handle, panel } = pair;
    const cur = readDragOffset(panel);
    const rect = panel.getBoundingClientRect();
    const hRect = handle.getBoundingClientRect();

    _activeDrag = {
      pointerId: e.pointerId,
      handle,
      panel,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startDx: cur.x,
      startDy: cur.y,
      handleHeight: hRect.height || 32,
      baseRect: {
        left: rect.left - cur.x,
        right: rect.right - cur.x,
        top: rect.top - cur.y,
        bottom: rect.bottom - cur.y,
        width: rect.width,
        height: rect.height,
      },
      moved: false,
    };

    try {
      handle.setPointerCapture?.(e.pointerId);
    } catch (_) {}
  };

  const onPointerMove = (e) => {
    const drag = _activeDrag;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const deltaX = e.clientX - drag.startClientX;
    const deltaY = e.clientY - drag.startClientY;

    if (!drag.moved) {
      if (Math.hypot(deltaX, deltaY) < 3) return;
      drag.moved = true;
      drag.panel.classList.remove('is-drag-resetting');
      drag.panel.classList.add('is-dragging-window');
      document.body?.classList.add('is-window-dragging');
    }

    e.preventDefault();
    const next = clampDelta(
      drag.baseRect,
      drag.handleHeight,
      drag.startDx + deltaX,
      drag.startDy + deltaY
    );
    writeDragOffset(drag.panel, next.dx, next.dy);
  };

  const endDrag = (e) => {
    const drag = _activeDrag;
    if (!drag || drag.pointerId !== e.pointerId) return;
    _activeDrag = null;
    try {
      if (drag.handle.hasPointerCapture?.(e.pointerId)) {
        drag.handle.releasePointerCapture(e.pointerId);
      }
    } catch (_) {}
    if (drag.moved) {
      drag.panel.classList.remove('is-dragging-window');
      document.body?.classList.remove('is-window-dragging');
      _lastTap = { panel: null, time: 0 };
    } else if (e.pointerType === 'touch' && e.type === 'pointerup') {
      const now = Date.now();
      const cur = readDragOffset(drag.panel);
      if (_lastTap.panel === drag.panel && now - _lastTap.time < 320 && (cur.x !== 0 || cur.y !== 0)) {
        resetWindowDrag(drag.panel, { animate: true });
        _lastTap = { panel: null, time: 0 };
      } else {
        _lastTap = { panel: drag.panel, time: now };
      }
    }
  };

  const onDoubleClick = (e) => {
    const pair = findDragPair(e.target);
    if (!pair) return;
    const cur = readDragOffset(pair.panel);
    if (cur.x === 0 && cur.y === 0) return;
    e.preventDefault();
    resetWindowDrag(pair.panel, { animate: true });
  };

  const onViewportChange = () => {
    const nextOrient = getOrient();
    if (nextOrient !== _lastOrientation) {
      _lastOrientation = nextOrient;
      resetAllDraggedWindows();
      return;
    }
    for (const panel of Array.from(_draggedPanels)) {
      if (!panel.isConnected) {
        _draggedPanels.delete(panel);
        continue;
      }
      clampDraggedWindow(panel);
    }
  };

  document.addEventListener('pointerdown', onPointerDown, true);
  window.addEventListener('pointermove', onPointerMove, { passive: false });
  window.addEventListener('pointerup', endDrag);
  window.addEventListener('pointercancel', endDrag);
  document.addEventListener('dblclick', onDoubleClick);
  window.addEventListener('resize', onViewportChange);
  window.addEventListener('orientationchange', onViewportChange);
}
