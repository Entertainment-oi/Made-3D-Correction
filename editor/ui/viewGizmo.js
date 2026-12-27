import { clientToLocalPoint } from '../../src/core/viewportCoords.js';
import { dom, setStatus } from '../dom.js';
import { viewport, cameraView, rig } from '../store.js';
import { markViewportDirty } from '../viewport.js';

export const VIEW_GIZMO_AXES = [
  { id: '+x', label: '+X', dir: [1, 0, 0], color: '#ef4444', theta: Math.PI * 0.5, phi: Math.PI * 0.5 },
  { id: '-x', label: '-X', dir: [-1, 0, 0], color: '#b91c1c', theta: -Math.PI * 0.5, phi: Math.PI * 0.5 },
  { id: '+y', label: '+Y', dir: [0, 1, 0], color: '#22c55e', theta: 0, phi: 0.02 },
  { id: '-y', label: '-Y', dir: [0, -1, 0], color: '#15803d', theta: 0, phi: Math.PI - 0.02 },
  { id: '+z', label: '+Z', dir: [0, 0, 1], color: '#38bdf8', theta: 0, phi: Math.PI * 0.5 },
  { id: '-z', label: '-Z', dir: [0, 0, -1], color: '#0369a1', theta: Math.PI, phi: Math.PI * 0.5 },
];

const _state = {
  bound: false,
  ptrId: null,
  startX: 0,
  startY: 0,
  lastX: 0,
  lastY: 0,
  moved: false,
  hoverId: null,
  snap: null,
  lastDrawSig: '',
  themeCache: null,
  themeCacheAt: 0,
};

function clamp(v, a, b) {
  return v < a ? a : v > b ? b : v;
}

function normalizeAngleDelta(from, to) {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function parseRgb(str) {
  if (!str) return null;
  const s = String(str).trim();
  if (s.startsWith('#')) {
    const hex = s.slice(1);
    if (hex.length === 3) {
      return [
        parseInt(hex[0] + hex[0], 16),
        parseInt(hex[1] + hex[1], 16),
        parseInt(hex[2] + hex[2], 16),
      ];
    }
    if (hex.length >= 6) {
      return [
        parseInt(hex.slice(0, 2), 16),
        parseInt(hex.slice(2, 4), 16),
        parseInt(hex.slice(4, 6), 16),
      ];
    }
  }
  const m = s.match(/rgba?\(([^)]+)\)/i);
  if (m) {
    const parts = m[1].split(/[,\s/]+/).filter(Boolean).map(Number);
    if (parts.length >= 3 && parts.slice(0, 3).every((n) => Number.isFinite(n))) {
      return [parts[0], parts[1], parts[2]];
    }
  }
  return null;
}

function getGizmoTheme() {
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (_state.themeCache && now - _state.themeCacheAt < 400) {
    return _state.themeCache;
  }
  const fallback = {
    bg: 'rgba(16, 18, 25, 0.72)',
    negFill: 'rgba(20, 23, 31, 0.94)',
    border: 'rgba(255, 255, 255, 0.16)',
    text: '#e2e8f0',
    posText: '#0b0e14',
    dot: 'rgba(255, 255, 255, 0.72)',
    hoverStroke: '#ffffff',
    mono: '"JetBrains Mono", monospace',
    sig: 'default',
  };
  if (typeof document === 'undefined' || typeof getComputedStyle !== 'function') {
    return fallback;
  }
  const root = document.documentElement;
  const cs = getComputedStyle(root);
  const panelSolid = cs.getPropertyValue('--panel-solid').trim();
  const bgRaw = cs.getPropertyValue('--bg').trim();
  const borderRaw = cs.getPropertyValue('--border-strong').trim();
  const textRaw = cs.getPropertyValue('--text').trim();
  const monoRaw = cs.getPropertyValue('--mono').trim();
  const rgbPanel = parseRgb(panelSolid) || parseRgb(bgRaw);
  const rgbBg = parseRgb(bgRaw) || rgbPanel;
  const rgbText = parseRgb(textRaw);

  const bg = rgbPanel
    ? `rgba(${rgbPanel[0]}, ${rgbPanel[1]}, ${rgbPanel[2]}, 0.76)`
    : fallback.bg;
  const negFill = rgbBg
    ? `rgba(${rgbBg[0]}, ${rgbBg[1]}, ${rgbBg[2]}, 0.94)`
    : fallback.negFill;
  const dot = rgbText
    ? `rgba(${rgbText[0]}, ${rgbText[1]}, ${rgbText[2]}, 0.75)`
    : fallback.dot;

  const theme = {
    bg,
    negFill,
    border: borderRaw || fallback.border,
    text: textRaw || fallback.text,
    posText: fallback.posText,
    dot,
    hoverStroke: textRaw || fallback.hoverStroke,
    mono: monoRaw || fallback.mono,
    sig: `${root.dataset.interfaceMode || ''}|${root.dataset.themePreset || ''}|${panelSolid}|${bgRaw}|${borderRaw}|${textRaw}`,
  };
  _state.themeCache = theme;
  _state.themeCacheAt = now;
  return theme;
}

export function drawViewGizmoCanvas(canvas, cam, hoverId = null) {
  if (!canvas || canvas.hidden || !cam || !cam.matrixWorldInverse) return false;

  const size = Math.max(64, canvas.clientWidth || Number(canvas.getAttribute('width')) || 104);
  const dpr = Math.min(2, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
  const pxW = Math.round(size * dpr);
  if (canvas.width !== pxW || canvas.height !== pxW) {
    canvas.width = pxW;
    canvas.height = pxW;
  }

  const c = canvas.getContext('2d');
  if (!c) return false;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, size, size);

  const theme = getGizmoTheme();
  const half = size * 0.5;
  const radius = size * 0.34;
  cam.updateMatrixWorld(true, false);
  const e = cam.matrixWorldInverse.elements;
  const scale = size / 104;

  // Fondo circular sutil adaptado al tema activo
  c.save();
  c.beginPath();
  c.arc(half, half, half - 3.5, 0, Math.PI * 2);
  c.fillStyle = theme.bg;
  c.fill();
  c.lineWidth = 1.2;
  c.strokeStyle = theme.border;
  c.stroke();
  c.restore();

  const projected = VIEW_GIZMO_AXES.map((ax) => {
    const vx = ax.dir[0];
    const vy = ax.dir[1];
    const vz = ax.dir[2];
    const cx = e[0] * vx + e[4] * vy + e[8] * vz;
    const cy = e[1] * vx + e[5] * vy + e[9] * vz;
    const cz = e[2] * vx + e[6] * vy + e[10] * vz;
    return {
      ...ax,
      cx,
      cy,
      cz,
      sx: half + cx * radius,
      sy: half - cy * radius,
    };
  }).sort((a, b) => a.cz - b.cz);

  for (const ax of projected) {
    const isPos = ax.id.startsWith('+');
    const isHover = hoverId === ax.id;
    const alpha = ax.cz >= -0.15 ? 1 : 0.55;
    const dx = ax.sx - half;
    const dy = ax.sy - half;
    const len = Math.hypot(dx, dy);

    c.save();
    c.globalAlpha = alpha;

    // Tallo de la flecha
    if (len > 4) {
      const ux = dx / len;
      const uy = dy / len;
      const tipInset = Math.max(0, len - 8 * scale);
      c.beginPath();
      c.moveTo(half, half);
      c.lineTo(half + ux * tipInset, half + uy * tipInset);
      c.lineWidth = (isPos ? 2.3 : 1.6) * scale;
      c.strokeStyle = ax.color;
      if (!isPos) c.setLineDash([3 * scale, 3 * scale]);
      c.stroke();
      c.setLineDash([]);

      // Punta cónica 3D cuando sobresale del centro
      if (len > 14 * scale) {
        const px = -uy;
        const py = ux;
        const baseD = Math.max(2, len - 13 * scale);
        c.beginPath();
        c.moveTo(half + ux * (len - 2 * scale), half + uy * (len - 2 * scale));
        c.lineTo(half + ux * baseD + px * 4.2 * scale, half + uy * baseD + py * 4.2 * scale);
        c.lineTo(half + ux * baseD - px * 4.2 * scale, half + uy * baseD - py * 4.2 * scale);
        c.closePath();
        c.fillStyle = ax.color;
        c.fill();
      }
    }

    // Esfera/etiqueta clicable en la punta de cada flecha
    const nodeR = (isHover ? 11.5 : isPos ? 10 : 8.5) * Math.max(0.84, scale);
    c.beginPath();
    c.arc(ax.sx, ax.sy, nodeR, 0, Math.PI * 2);
    c.fillStyle = isPos ? ax.color : theme.negFill;
    c.fill();
    c.lineWidth = isHover ? 2 : 1.4;
    c.strokeStyle = isHover ? theme.hoverStroke : ax.color;
    c.stroke();

    const fontSize = Math.max(7.5, (isPos ? 9.5 : 8.5) * Math.max(0.84, scale));
    c.fillStyle = isPos ? theme.posText : theme.text;
    c.font = `${isPos ? 700 : 600} ${fontSize.toFixed(1)}px ${theme.mono}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(ax.label, ax.sx, ax.sy + 0.5);
    c.restore();
  }

  // Punto central
  c.beginPath();
  c.arc(half, half, Math.max(2.2, 3 * scale), 0, Math.PI * 2);
  c.fillStyle = theme.dot;
  c.fill();
  return true;
}

export function hitTestViewGizmoCanvas(canvas, cam, lx, ly) {
  if (!canvas || !cam || !cam.matrixWorldInverse) return null;
  const size = Math.max(64, canvas.clientWidth || Number(canvas.getAttribute('width')) || 104);
  const half = size * 0.5;
  const radius = size * 0.34;
  const hitRadius = Math.max(13, 15 * (size / 104));
  cam.updateMatrixWorld(true, false);
  const e = cam.matrixWorldInverse.elements;

  let best = null;
  let bestCz = -Infinity;
  for (const ax of VIEW_GIZMO_AXES) {
    const vx = ax.dir[0];
    const vy = ax.dir[1];
    const vz = ax.dir[2];
    const cx = e[0] * vx + e[4] * vy + e[8] * vz;
    const cy = e[1] * vx + e[5] * vy + e[9] * vz;
    const cz = e[2] * vx + e[6] * vy + e[10] * vz;
    const sx = half + cx * radius;
    const sy = half - cy * radius;
    const dist = Math.hypot(sx - lx, sy - ly);
    if (dist <= hitRadius && cz > bestCz) {
      bestCz = cz;
      best = ax;
    }
  }
  return best;
}

function shouldShowViewportViewGizmo() {
  if (viewport.isLayoutEditor) return false;
  if (cameraView.activeSceneCam) return false;
  if (rig.active && dom.ikViewGizmo && !dom.ikViewGizmo.hidden) return false;
  if (typeof document !== 'undefined' && document.querySelector('.app-shell.is-ik-setup')) {
    return false;
  }
  return true;
}

function isReducedMotion() {
  if (typeof document === 'undefined') return false;
  const level = document.documentElement?.dataset?.motionLevel;
  if (level === 'none') return true;
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  return false;
}

function startViewSnap(ax) {
  const ctrl = viewport.controls;
  if (!ctrl || !ax) return;
  const targetTheta = ax.theta;
  const targetPhi = clamp(ax.phi, 0.02, Math.PI - 0.02);

  if (isReducedMotion()) {
    _state.snap = null;
    ctrl.theta = targetTheta;
    ctrl.phi = targetPhi;
    ctrl._dTheta = 0;
    ctrl._dPhi = 0;
    ctrl.update();
    markViewportDirty(4);
    setStatus(`Vista ajustada (${ax.label}).`);
    return;
  }

  _state.snap = {
    startTheta: ctrl.theta,
    startPhi: ctrl.phi,
    dTheta: normalizeAngleDelta(ctrl.theta, targetTheta),
    dPhi: targetPhi - ctrl.phi,
    targetTheta,
    targetPhi,
    elapsed: 0,
    duration: 0.24,
  };
  ctrl._dTheta = 0;
  ctrl._dPhi = 0;
  markViewportDirty(6);
  setStatus(`Vista ajustada (${ax.label}).`);
}

function stepViewSnap(dt) {
  const s = _state.snap;
  const ctrl = viewport.controls;
  if (!s || !ctrl) {
    _state.snap = null;
    return false;
  }
  s.elapsed += Math.min(0.05, Math.max(0.008, Number(dt) || 0.016));
  const t = clamp(s.elapsed / s.duration, 0, 1);
  // Ease-out cubic for crisp camera settle
  const ease = 1 - Math.pow(1 - t, 3);
  if (t >= 1) {
    ctrl.theta = s.targetTheta;
    ctrl.phi = s.targetPhi;
    _state.snap = null;
  } else {
    ctrl.theta = s.startTheta + s.dTheta * ease;
    ctrl.phi = clamp(s.startPhi + s.dPhi * ease, 0.02, Math.PI - 0.02);
    markViewportDirty(3);
  }
  ctrl._dTheta = 0;
  ctrl._dPhi = 0;
  ctrl.update();
  return true;
}

export function renderViewportViewGizmo(camera, dt = 0.016) {
  const canvas = dom.viewportViewGizmo;
  if (!canvas) return false;

  const show = shouldShowViewportViewGizmo() && Boolean(camera);
  if (canvas.hidden === show) {
    canvas.hidden = !show;
    if (show) _state.lastDrawSig = '';
  }
  if (!show) {
    _state.snap = null;
    return false;
  }

  const snapping = stepViewSnap(dt);
  const cam = camera || viewport.camera;
  if (!cam || !cam.matrixWorldInverse) return false;
  cam.updateMatrixWorld(true, false);
  const e = cam.matrixWorldInverse.elements;
  const size = Math.max(64, canvas.clientWidth || Number(canvas.getAttribute('width')) || 104);
  const theme = getGizmoTheme();
  const sig = `${size}|${_state.hoverId || ''}|${theme.sig}|${e[0].toFixed(3)},${e[1].toFixed(3)},${e[2].toFixed(3)},${e[4].toFixed(3)},${e[5].toFixed(3)},${e[6].toFixed(3)},${e[8].toFixed(3)},${e[9].toFixed(3)},${e[10].toFixed(3)}`;

  if (!snapping && sig === _state.lastDrawSig) return false;
  _state.lastDrawSig = sig;
  return drawViewGizmoCanvas(canvas, cam, _state.hoverId);
}

export function initViewportViewGizmo() {
  const canvas = dom.viewportViewGizmo;
  if (!canvas || _state.bound) return;
  _state.bound = true;

  canvas.addEventListener('pointerdown', (e) => {
    if (canvas.hidden || !viewport.controls) return;
    e.stopPropagation();
    e.preventDefault();
    _state.snap = null;
    const [lx, ly] = clientToLocalPoint(canvas, e);
    _state.ptrId = e.pointerId;
    _state.startX = lx;
    _state.startY = ly;
    _state.lastX = lx;
    _state.lastY = ly;
    _state.moved = false;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch (_) {}
  });

  canvas.addEventListener('pointermove', (e) => {
    if (canvas.hidden) return;
    const [lx, ly] = clientToLocalPoint(canvas, e);
    if (_state.ptrId !== e.pointerId) {
      const hit = hitTestViewGizmoCanvas(canvas, viewport.camera, lx, ly);
      const nextHover = hit ? hit.id : null;
      if (nextHover !== _state.hoverId) {
        _state.hoverId = nextHover;
        _state.lastDrawSig = '';
        renderViewportViewGizmo(viewport.camera, 0);
      }
      return;
    }

    const totalDist = Math.hypot(lx - _state.startX, ly - _state.startY);
    if (totalDist > 4) _state.moved = true;

    const dx = lx - _state.lastX;
    const dy = ly - _state.lastY;
    _state.lastX = lx;
    _state.lastY = ly;

    const ctrl = viewport.controls;
    if (_state.moved && ctrl) {
      ctrl.theta -= dx * 0.015;
      ctrl.phi = clamp(ctrl.phi - dy * 0.015, 0.02, Math.PI - 0.02);
      ctrl._dTheta = 0;
      ctrl._dPhi = 0;
      ctrl.update();
      markViewportDirty(4);
    }
  });

  const onUp = (e) => {
    if (_state.ptrId !== e.pointerId) return;
    const [lx, ly] = clientToLocalPoint(canvas, e);
    const wasMoved = _state.moved;
    _state.ptrId = null;
    _state.moved = false;
    try {
      if (canvas.hasPointerCapture?.(e.pointerId)) {
        canvas.releasePointerCapture(e.pointerId);
      }
    } catch (_) {}

    if (!wasMoved) {
      const hit = hitTestViewGizmoCanvas(canvas, viewport.camera, lx, ly);
      if (hit) {
        startViewSnap(hit);
      }
    }
  };

  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('pointerleave', () => {
    if (_state.hoverId !== null) {
      _state.hoverId = null;
      _state.lastDrawSig = '';
      renderViewportViewGizmo(viewport.camera, 0);
    }
  });
}
