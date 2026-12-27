import { getLogicalSafeAreaInsets } from '../../made3d.module.js';
import { dom, setStatus } from '../dom.js';
import { viewport, cameraView, lighting } from '../store.js';
import { syncRangeVisual } from './rangeControls.js';
import { applyEnvironmentPreset, loadEnvironmentFile } from '../scene/environment.js';
import { setNeutralLightingMode } from '../scene/lighting.js';
import { markFilePickerOpen, setFileImportBusy } from './pwa.js';
import { history } from '../history.js';
import { syncViewportContextMenu } from './viewportMenu.js';
import { getEvaluatedCompositor, openCompositorEditor } from '../compositorController.js';
import { hexToRgba } from '../../src/compositor/compositorGraph.js';

export const SHADING_MODE_STORAGE_KEY = 'made3d_viewport_shading_mode_v1';
export const SHADING_OPTIONS_STORAGE_KEY = 'made3d_viewport_shading_opts_v1';
export const SHADING_MODES = ['wireframe', 'solid', 'material', 'rendered'];

export const SHADING_LABELS = {
  wireframe: 'Estructura de alambre',
  solid: 'Sólido',
  material: 'Previsualización de material',
  rendered: 'Procesado',
};

const SHADING_STATUS_TEXT = {
  wireframe: 'Modo Wireframe: estructura de alambre transparente.',
  solid: 'Modo Sólido: sombreado rápido para modelar.',
  material: 'Modo Material Preview: texturas y reflejos con entorno HDRI.',
  rendered: 'Modo Procesado: luces reales, sombras y texturas en tiempo real.',
};

export const MATCAP_PRESETS = [
  { id: 'clay', label: 'Arcilla', bg: 'radial-gradient(circle at 34% 30%, #f5c3aa 0%, #c47455 52%, #4a2318 100%)' },
  { id: 'silver', label: 'Plata', bg: 'radial-gradient(circle at 32% 28%, #ffffff 0%, #cbd5e1 44%, #334155 100%)' },
  { id: 'gold', label: 'Oro', bg: 'radial-gradient(circle at 32% 28%, #fef08a 0%, #eab308 46%, #5c3a06 100%)' },
  { id: 'emerald', label: 'Esmeralda', bg: 'radial-gradient(circle at 32% 28%, #a7f3d0 0%, #10b981 48%, #064e3b 100%)' },
  { id: 'ceramic', label: 'Cerámica', bg: 'radial-gradient(circle at 30% 24%, #ffffff 0%, #e5e7eb 48%, #9ca3af 82%, #4b5563 100%)' },
  { id: 'redwax', label: 'Cera roja', bg: 'radial-gradient(circle at 35% 30%, #fca5a5 0%, #b91c1c 50%, #450a0a 100%)' },
  { id: 'obsidian', label: 'Obsidiana', bg: 'radial-gradient(circle at 30% 24%, #94a3b8 0%, #1f2937 26%, #05070c 80%)' },
  { id: 'normal', label: 'Normales', bg: 'radial-gradient(circle at 50% 45%, #8080ff 0%, #6ee7b7 45%, #f472b6 100%)' },
];

export const HDRI_PRESETS = [
  { id: 'studio', label: 'Estudio', bg: 'radial-gradient(circle at 30% 24%, #ffffff 0%, #cbd5e1 16%, #64748b 44%, #1e293b 80%, #0f172a 100%)' },
  { id: 'sunset', label: 'Atardecer', bg: 'radial-gradient(circle at 66% 58%, #fef08a 0%, #fb923c 26%, #c026d3 54%, #312e81 82%, #11132e 100%)' },
  { id: 'golden', label: 'Hora dorada', bg: 'radial-gradient(circle at 62% 36%, #fef9c3 0%, #fbbf24 28%, #60a5fa 62%, #4a3f28 96%)' },
  { id: 'overcast', label: 'Nublado', bg: 'radial-gradient(circle at 38% 22%, #f1f5f9 0%, #cbd5e1 30%, #7f8ea3 62%, #3d4654 100%)' },
  { id: 'night', label: 'Noche', bg: 'radial-gradient(circle at 66% 24%, #e2e8f0 0%, #64748b 14%, #1e3a5f 36%, #070b18 82%)' },
  { id: 'aurora', label: 'Aurora', bg: 'radial-gradient(circle at 34% 28%, #6ee7b7 0%, #0d9488 26%, #5b21b6 56%, #091326 88%)' },
  { id: 'outdoor', label: 'Exterior', bg: 'radial-gradient(circle at 34% 22%, #fef9c3 0%, #7dd3fc 32%, #2563eb 62%, #4d7c0f 88%, #2e3b1f 100%)' },
  { id: 'warehouse', label: 'Bodega', bg: 'radial-gradient(circle at 50% 16%, #e0f2fe 0%, #94a3b8 24%, #475569 50%, #3b2f28 76%, #141418 100%)' },
  { id: 'neon', label: 'Neón', bg: 'linear-gradient(125deg, #22d3ee 0%, #1e1b4b 42%, #0f172a 58%, #e879f9 100%)' },
];

export const RENDER_PASSES = [
  { id: 'combined', label: 'Combinado' },
  { id: 'diffuse', label: 'Difuso' },
  { id: 'normal', label: 'Normales' },
  { id: 'emission', label: 'Emisión' },
  { id: 'ao', label: 'Oclusión ambiental (AO)' },
  { id: 'roughness', label: 'Rugosidad (Roughness)' },
  { id: 'metalness', label: 'Metalicidad (Metalness)' },
  { id: 'depth', label: 'Profundidad (Mist)' },
];

export const DEFAULT_SHADING_OPTIONS = Object.freeze({
  solidLighting: 'studio',     // 'studio' | 'matcap' | 'flat'
  matcapPreset: 'clay',        // 'clay' | 'silver' | 'gold' | 'emerald' | 'ceramic' | 'redwax' | 'obsidian' | 'normal'
  solidColor: 'material',      // 'material' | 'object' | 'random' | 'texture'
  background: 'world',         // 'theme' | 'world' | 'viewport'
  viewportBgHex: '#2f343f',
  backfaceCulling: false,
  xray: false,
  shadow: false,
  cavity: false,
  cavityRidge: 0.75,
  cavityValley: 0.75,
  outline: false,

  // Material Preview defaults (Scene Lights & Scene World OFF)
  mpSceneLights: false,
  mpSceneWorld: false,
  mpHdriPreset: 'none',
  mpHdriRotation: 0,
  mpWorldOpacity: 1,
  mpWorldBlur: 0.45,
  mpRenderPass: 'combined',
  mpCompositor: 'disabled',

  // Rendered defaults (Scene Lights & Scene World ON)
  rdSceneLights: true,
  rdSceneWorld: true,
  rdHdriPreset: 'studio',
  rdHdriRotation: 0,
  rdWorldOpacity: 1,
  rdWorldBlur: 0,
  rdRenderPass: 'combined',
  rdCompositor: 'camera',

  // Lightweight real-time compositor stack
  compExposure: 1.02,
  compContrast: 1.06,
  compSaturation: 1.08,
  compVignette: 0.35,
  compWarmth: 0,
});

const OBSTACLE_SELECTORS = [
  '#bottom-dock',
  '#undo-redo-bar',
  '#paint-uv-card',
  '#paint-top-left',
  '#edit-sel-bar',
  '#anim-top-left',
  '#sculpt-params-bar',
  '#paint-params-bar',
  '#rig-weights-bar',
  '#rig-ik-bar',
  '#ik-view-gizmo',
  '#viewport-view-gizmo',
  '#gizmo-xyz-panel',
  '#vf-res',
  '.vf-top-hud',
  '#rec-indicator',
  '#render-progress',
  '[data-mode-bar-id]',
];

function clamp01(v, fallback = 0) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(1, n));
}

function clampDeg(v, fallback = 0) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(360, Math.round(n)));
}

function validIn(val, list, fallback) {
  return list.includes(val) ? val : fallback;
}

export function normalizeShadingMode(mode) {
  return SHADING_MODES.includes(mode) ? mode : 'rendered';
}

function clampRange(v, min, max, fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function normalizeShadingOptions(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const hex = /^#[0-9a-f]{6}$/i.test(String(src.viewportBgHex || ''))
    ? String(src.viewportBgHex)
    : DEFAULT_SHADING_OPTIONS.viewportBgHex;
  const hdriIds = ['none', ...HDRI_PRESETS.map((p) => p.id), 'custom'];
  const mcIds = MATCAP_PRESETS.map((p) => p.id);
  const passIds = RENDER_PASSES.map((p) => p.id);
  return {
    solidLighting: validIn(src.solidLighting, ['studio', 'matcap', 'flat'], DEFAULT_SHADING_OPTIONS.solidLighting),
    matcapPreset: validIn(src.matcapPreset, mcIds, DEFAULT_SHADING_OPTIONS.matcapPreset),
    solidColor: validIn(src.solidColor, ['material', 'object', 'random', 'texture'], DEFAULT_SHADING_OPTIONS.solidColor),
    background: validIn(src.background, ['theme', 'world', 'viewport'], DEFAULT_SHADING_OPTIONS.background),
    viewportBgHex: hex,
    backfaceCulling: Boolean(src.backfaceCulling),
    xray: Boolean(src.xray),
    shadow: Boolean(src.shadow),
    cavity: Boolean(src.cavity),
    cavityRidge: clampRange(src.cavityRidge, 0, 2, DEFAULT_SHADING_OPTIONS.cavityRidge),
    cavityValley: clampRange(src.cavityValley, 0, 2, DEFAULT_SHADING_OPTIONS.cavityValley),
    outline: Boolean(src.outline),

    mpSceneLights: Boolean(src.mpSceneLights ?? DEFAULT_SHADING_OPTIONS.mpSceneLights),
    mpSceneWorld: Boolean(src.mpSceneWorld ?? DEFAULT_SHADING_OPTIONS.mpSceneWorld),
    mpHdriPreset: validIn(src.mpHdriPreset, hdriIds, DEFAULT_SHADING_OPTIONS.mpHdriPreset),
    mpHdriRotation: clampDeg(src.mpHdriRotation, DEFAULT_SHADING_OPTIONS.mpHdriRotation),
    mpWorldOpacity: clamp01(src.mpWorldOpacity, DEFAULT_SHADING_OPTIONS.mpWorldOpacity),
    mpWorldBlur: clamp01(src.mpWorldBlur, DEFAULT_SHADING_OPTIONS.mpWorldBlur),
    mpRenderPass: validIn(src.mpRenderPass, passIds, DEFAULT_SHADING_OPTIONS.mpRenderPass),
    mpCompositor: validIn(src.mpCompositor, ['disabled', 'camera', 'always'], DEFAULT_SHADING_OPTIONS.mpCompositor),

    rdSceneLights: src.rdSceneLights !== undefined ? Boolean(src.rdSceneLights) : DEFAULT_SHADING_OPTIONS.rdSceneLights,
    rdSceneWorld: src.rdSceneWorld !== undefined ? Boolean(src.rdSceneWorld) : DEFAULT_SHADING_OPTIONS.rdSceneWorld,
    rdHdriPreset: validIn(src.rdHdriPreset, hdriIds, DEFAULT_SHADING_OPTIONS.rdHdriPreset),
    rdHdriRotation: clampDeg(src.rdHdriRotation, DEFAULT_SHADING_OPTIONS.rdHdriRotation),
    rdWorldOpacity: clamp01(src.rdWorldOpacity, DEFAULT_SHADING_OPTIONS.rdWorldOpacity),
    rdWorldBlur: clamp01(src.rdWorldBlur, DEFAULT_SHADING_OPTIONS.rdWorldBlur),
    rdRenderPass: validIn(src.rdRenderPass, passIds, DEFAULT_SHADING_OPTIONS.rdRenderPass),
    rdCompositor: validIn(src.rdCompositor, ['disabled', 'camera', 'always'], DEFAULT_SHADING_OPTIONS.rdCompositor),

    compExposure: clampRange(src.compExposure, 0.5, 1.6, DEFAULT_SHADING_OPTIONS.compExposure),
    compContrast: clampRange(src.compContrast, 0.6, 1.6, DEFAULT_SHADING_OPTIONS.compContrast),
    compSaturation: clampRange(src.compSaturation, 0, 2, DEFAULT_SHADING_OPTIONS.compSaturation),
    compVignette: clamp01(src.compVignette, DEFAULT_SHADING_OPTIONS.compVignette),
    compWarmth: clampRange(src.compWarmth, -1, 1, DEFAULT_SHADING_OPTIONS.compWarmth),
  };
}

export function readStoredShadingMode() {
  if (typeof localStorage === 'undefined') return 'rendered';
  try {
    return normalizeShadingMode(localStorage.getItem(SHADING_MODE_STORAGE_KEY));
  } catch (_) {
    return 'rendered';
  }
}

export function saveStoredShadingMode(mode) {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(SHADING_MODE_STORAGE_KEY, normalizeShadingMode(mode));
  } catch (_) {}
}

const MP_CLEAN_SKY_MIGRATED_KEY = 'made3d_mp_clean_sky_v3';

export function readStoredShadingOptions() {
  if (typeof localStorage === 'undefined') return normalizeShadingOptions();
  try {
    const raw = localStorage.getItem(SHADING_OPTIONS_STORAGE_KEY);
    if (!raw) return normalizeShadingOptions();
    const parsed = JSON.parse(raw);
    const migrated = localStorage.getItem(MP_CLEAN_SKY_MIGRATED_KEY) === '1';
    if (!migrated) {
      localStorage.setItem(MP_CLEAN_SKY_MIGRATED_KEY, '1');
      if (parsed && typeof parsed === 'object') {
        let changed = false;
        if (Number(parsed.mpWorldOpacity) === 0) {
          parsed.mpWorldOpacity = 1;
          changed = true;
        }
        if (parsed.mpHdriPreset === 'studio' && !parsed.mpSceneWorld) {
          parsed.mpHdriPreset = 'none';
          changed = true;
        }
        if (changed) {
          const next = normalizeShadingOptions(parsed);
          localStorage.setItem(SHADING_OPTIONS_STORAGE_KEY, JSON.stringify(next));
          return next;
        }
      }
    }
    return normalizeShadingOptions(parsed);
  } catch (_) {
    return normalizeShadingOptions();
  }
}

export function saveStoredShadingOptions(opts) {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(SHADING_OPTIONS_STORAGE_KEY, JSON.stringify(normalizeShadingOptions(opts)));
  } catch (_) {}
}

export function getViewportShadingMode() {
  return normalizeShadingMode(viewport.shadingMode);
}

export function getViewportShadingOptions() {
  if (!viewport.shadingOptions) {
    viewport.shadingOptions = readStoredShadingOptions();
  }
  return viewport.shadingOptions;
}

function ensureCompositorOverlay(wrap) {
  if (!wrap || typeof document === 'undefined') return null;
  let root = wrap.querySelector('#compositor-overlay-root');
  if (!root) {
    root = document.createElement('div');
    root.id = 'compositor-overlay-root';
    root.className = 'comp-overlay-root';
    for (const cls of ['comp-ov-glare', 'comp-ov-tint', 'comp-ov-chromatic', 'comp-ov-grain', 'comp-ov-vignette', 'comp-ov-bar-top', 'comp-ov-bar-bottom']) {
      const layer = document.createElement('div');
      layer.className = cls.startsWith('comp-ov-bar-') ? cls : `comp-ov-layer ${cls}`;
      root.appendChild(layer);
    }
    wrap.appendChild(root);
  }
  return root;
}

export function applyCompositorPreview() {
  const wrap = dom.viewportWrap;
  const mode = getViewportShadingMode();
  const opts = getViewportShadingOptions();
  const compMode = mode === 'material' ? opts.mpCompositor : (mode === 'rendered' ? opts.rdCompositor : 'disabled');
  const active = compMode === 'always' || (compMode === 'camera' && Boolean(cameraView?.camViewLocked));
  const evalRes = active ? getEvaluatedCompositor() : null;
  const enabled = Boolean(active && evalRes?.connected);

  const isWebGL2 = viewport.renderer?.backend?.type === 'webgl2';
  if (viewport.renderer) {
    viewport.renderer.compositorParams = enabled && evalRes?.gpu ? evalRes.gpu : { enabled: false };
    viewport._dirtyFrames = Math.max(viewport._dirtyFrames || 0, 3);
  }

  if (!wrap) return;
  wrap.classList.toggle('has-compositor', enabled);
  if (wrap.dataset) {
    wrap.dataset.compBackend = isWebGL2 ? 'webgl2' : 'css';
  }

  if (isWebGL2) {
    if (wrap.style) wrap.style.removeProperty('--comp-filter');
    const existingOv = wrap.querySelector?.('#compositor-overlay-root');
    if (existingOv) existingOv.hidden = true;
    return;
  }

  if (wrap.style) {
    if (enabled && evalRes.filter && evalRes.filter !== 'none') {
      wrap.style.setProperty('--comp-filter', evalRes.filter);
    } else {
      wrap.style.removeProperty('--comp-filter');
    }
  }

  const ov = ensureCompositorOverlay(wrap);
  if (!ov) return;
  ov.hidden = !enabled;
  if (!enabled) return;

  const glareEl = ov.querySelector('.comp-ov-glare');
  if (glareEl) {
    if (evalRes.glare && evalRes.glare.strength > 0.01) {
      const gAlpha = Math.min(0.45, evalRes.glare.strength * 0.28);
      if (evalRes.glare.mode === 'streaks') {
        glareEl.style.background = `linear-gradient(90deg, transparent 8%, ${hexToRgba(evalRes.glare.tint, gAlpha * 0.65)} 50%, transparent 92%), radial-gradient(ellipse at 50% 42%, ${hexToRgba(evalRes.glare.tint, gAlpha)} 0%, transparent 64%)`;
      } else {
        glareEl.style.background = `radial-gradient(ellipse at 50% 45%, ${hexToRgba(evalRes.glare.tint, gAlpha)} 0%, ${hexToRgba(evalRes.glare.tint, gAlpha * 0.35)} 36%, transparent 74%)`;
      }
      glareEl.style.mixBlendMode = 'screen';
    } else {
      glareEl.style.background = 'none';
    }
  }

  const tintEl = ov.querySelector('.comp-ov-tint');
  if (tintEl) {
    if (evalRes.tint && evalRes.tint.strength > 0.01) {
      tintEl.style.background = hexToRgba(evalRes.tint.color, evalRes.tint.strength * 0.55);
      tintEl.style.mixBlendMode = 'soft-light';
    } else {
      tintEl.style.background = 'none';
    }
  }

  const chromEl = ov.querySelector('.comp-ov-chromatic');
  if (chromEl) {
    if (evalRes.chromatic > 0.01) {
      const a = Math.min(0.32, evalRes.chromatic * 0.28);
      const px = Math.round(6 + evalRes.chromatic * 18);
      chromEl.style.boxShadow = `inset ${px}px 0 ${px * 2}px ${hexToRgba('#ff2a5f', a)}, inset -${px}px 0 ${px * 2}px ${hexToRgba('#00e5ff', a)}`;
      chromEl.style.mixBlendMode = 'screen';
    } else {
      chromEl.style.boxShadow = 'none';
    }
  }

  const grainEl = ov.querySelector('.comp-ov-grain');
  if (grainEl) {
    grainEl.style.opacity = evalRes.grain > 0.01 ? (evalRes.grain * 0.34).toFixed(3) : '0';
  }

  const vigEl = ov.querySelector('.comp-ov-vignette');
  if (vigEl) {
    if (evalRes.vignette && evalRes.vignette.amount > 0.01) {
      const stop = Math.round(Math.max(18, (1 - evalRes.vignette.softness) * 72));
      vigEl.style.background = `radial-gradient(ellipse at center, transparent ${stop}%, ${hexToRgba(evalRes.vignette.color, evalRes.vignette.amount * 0.92)} 100%)`;
    } else {
      vigEl.style.background = 'none';
    }
  }

  const barTop = ov.querySelector('.comp-ov-bar-top');
  const barBot = ov.querySelector('.comp-ov-bar-bottom');
  if (barTop && barBot) {
    if (evalRes.letterbox && evalRes.letterbox.ratio > 0.005) {
      const pct = `${(evalRes.letterbox.ratio * 100).toFixed(1)}%`;
      barTop.style.height = pct;
      barTop.style.background = evalRes.letterbox.color;
      barBot.style.height = pct;
      barBot.style.background = evalRes.letterbox.color;
    } else {
      barTop.style.height = '0';
      barBot.style.height = '0';
    }
  }
}

function requestViewportRepaint() {
  viewport._dirtyFrames = Math.max(viewport._dirtyFrames || 0, 6);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('made3d:shading-changed'));
  }
}

export function updateShadingOptions(patch = {}, { persist = true, rerenderPopover = false } = {}) {
  const cur = getViewportShadingOptions();
  const next = normalizeShadingOptions({ ...cur, ...patch });
  viewport.shadingOptions = next;
  if (viewport.renderer) {
    viewport.renderer.shadingOptions = next;
  }
  if (persist) {
    saveStoredShadingOptions(next);
  }
  applyCompositorPreview();
  if (rerenderPopover && _popoverOpen) {
    renderShadingPopover();
  }
  requestViewportRepaint();
  return next;
}

/**
 * Computes non-overlapping placement for the 4 horizontal shading circles.
 * Priority: 'right' -> 'left' -> 'center'.
 */
export function chooseShadingBarPosition(containerRect, barSize, obstacles = [], insets = {}) {
  const cw = Math.max(0, Number(containerRect?.width) || 0);
  const ch = Math.max(0, Number(containerRect?.height) || 0);
  const bw = Math.max(1, Number(barSize?.width) || 140);
  const bh = Math.max(1, Number(barSize?.height) || 38);
  const padLeft = Math.max(0, Number(insets.left ?? 12) || 0);
  const padRight = Math.max(0, Number(insets.right ?? 12) || 0);
  const padTop = Math.max(0, Number(insets.top ?? 12) || 0);
  const padBottom = Math.max(0, Number(insets.bottom ?? 12) || 0);
  const gap = Math.max(0, Number(insets.gap ?? 8) || 0);

  const minX = padLeft;
  const maxX = Math.max(minX, cw - padRight - bw);
  const maxY = Math.max(padTop, ch - padBottom - bh);

  const normObs = Array.isArray(obstacles)
    ? obstacles.filter(
        (o) =>
          o &&
          Number.isFinite(o.left) &&
          Number.isFinite(o.top) &&
          Number.isFinite(o.right) &&
          Number.isFinite(o.bottom) &&
          o.right > o.left &&
          o.bottom > o.top
      )
    : [];

  const collides = (x, y) => {
    const rLeft = x - gap;
    const rTop = y - gap;
    const rRight = x + bw + gap;
    const rBottom = y + bh + gap;
    for (let i = 0; i < normObs.length; i++) {
      const o = normObs[i];
      if (rLeft < o.right && rRight > o.left && rTop < o.bottom && rBottom > o.top) {
        return o;
      }
    }
    return null;
  };

  const rightX = cw - padRight - bw;
  if (rightX >= minX && cw - padRight >= minX + bw && !collides(rightX, padTop)) {
    return { placement: 'right', left: Math.round(rightX), top: Math.round(padTop) };
  }

  const leftX = minX;
  if (leftX + bw <= cw - padRight && !collides(leftX, padTop)) {
    return { placement: 'left', left: Math.round(leftX), top: Math.round(padTop) };
  }

  const availRight = Math.max(minX + bw, cw - padRight);
  const centerX = Math.max(minX, Math.min(maxX, Math.round((minX + availRight - bw) * 0.5)));
  let centerY = padTop;
  for (let step = 0; step < 6; step++) {
    const hit = collides(centerX, centerY);
    if (!hit) break;
    const nextY = Math.round(hit.bottom + gap);
    if (nextY <= maxY && nextY > centerY) {
      centerY = nextY;
    } else {
      break;
    }
  }

  return {
    placement: 'center',
    left: Math.round(centerX),
    top: Math.round(Math.min(maxY, centerY)),
  };
}

function isElementVisibleInWrap(el, barEl) {
  if (!el || el === barEl || el.hidden) return false;
  if (el.classList?.contains('is-dock-empty')) return false;
  if (typeof getComputedStyle === 'function') {
    try {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') return false;
    } catch (_) {}
  }
  const rect = el.getBoundingClientRect?.();
  if (!rect || rect.width <= 0 || rect.height <= 0) return false;
  return true;
}

function isDockedInSubbar(bar) {
  return Boolean(bar?.closest?.('#studio-subbar'));
}

export function placeViewportShadingBar() {
  const bar = dom.shadingBar;
  if (!bar) return null;
  if (isDockedInSubbar(bar)) {
    bar.dataset.shadingPos = 'subbar';
    if (bar.style.left) bar.style.left = '';
    if (bar.style.top) bar.style.top = '';
    if (bar.style.right) bar.style.right = '';
    return null;
  }
  const wrap = dom.viewportWrap;
  if (!wrap) return null;
  if (typeof getComputedStyle === 'function') {
    try {
      if (getComputedStyle(bar).display === 'none') return null;
    } catch (_) {}
  }

  const wrapRect = wrap.getBoundingClientRect?.();
  const cw = wrap.clientWidth || wrapRect?.width || 0;
  const ch = wrap.clientHeight || wrapRect?.height || 0;
  if (!cw || !ch || !wrapRect) return null;

  const barRect = bar.getBoundingClientRect?.();
  const bw = Math.max(bar.offsetWidth || barRect?.width || 136, 120);
  const bh = Math.max(bar.offsetHeight || barRect?.height || 36, 30);

  const safe = getLogicalSafeAreaInsets?.() || { left: 0, right: 0, top: 0, bottom: 0 };
  let rightInset = 12 + (safe.right || 0);
  const leftInset = 12 + (safe.left || 0);
  const topInset = 12 + (safe.top || 0);
  const bottomInset = 12 + (safe.bottom || 0);

  const obstacles = [];
  const seen = new Set();

  const dock = dom.studioRightDock;
  if (dock && !dock.classList.contains('is-collapsed') && isElementVisibleInWrap(dock, bar)) {
    const dRect = dock.getBoundingClientRect();
    const overlapW = Math.max(0, wrapRect.right - dRect.left);
    if (overlapW > 0) {
      if (cw - overlapW - leftInset >= bw + 24) {
        rightInset = Math.max(rightInset, overlapW + 12);
      } else {
        obstacles.push({
          left: Math.max(0, dRect.left - wrapRect.left),
          top: Math.max(0, dRect.top - wrapRect.top),
          right: Math.min(cw, dRect.right - wrapRect.left),
          bottom: Math.min(ch, dRect.bottom - wrapRect.top),
        });
      }
    }
  }

  for (let i = 0; i < OBSTACLE_SELECTORS.length; i++) {
    const nodes = wrap.querySelectorAll(OBSTACLE_SELECTORS[i]);
    for (let j = 0; j < nodes.length; j++) {
      const node = nodes[j];
      if (!node || seen.has(node)) continue;
      seen.add(node);
      if (!isElementVisibleInWrap(node, bar)) continue;
      if (node.id === 'undo-redo-bar' && node.parentElement?.id === 'bottom-dock') continue;
      const r = node.getBoundingClientRect();
      const left = r.left - wrapRect.left;
      const top = r.top - wrapRect.top;
      const right = r.right - wrapRect.left;
      const bottom = r.bottom - wrapRect.top;
      if (right <= 0 || left >= cw || bottom <= 0 || top >= ch) continue;
      obstacles.push({ left, top, right, bottom });
    }
  }

  const pos = chooseShadingBarPosition(
    { width: cw, height: ch },
    { width: bw, height: bh },
    obstacles,
    { left: leftInset, right: rightInset, top: topInset, bottom: bottomInset, gap: 8 }
  );

  bar.dataset.shadingPos = pos.placement;
  bar.style.left = `${pos.left}px`;
  bar.style.top = `${pos.top}px`;
  bar.style.right = 'auto';
  return pos;
}

let _placeRaf = 0;
export function scheduleShadingBarPlacement() {
  if (typeof requestAnimationFrame !== 'function') {
    placeViewportShadingBar();
    return;
  }
  if (_placeRaf) return;
  _placeRaf = requestAnimationFrame(() => {
    _placeRaf = 0;
    placeViewportShadingBar();
  });
}

// ============================================================
// POPOVER CONTEXTUAL (FLECHA 'v' DE BLENDER)
// ============================================================
let _popoverOpen = false;
let _hdriPickerOpen = false;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
}

function makeSection(label) {
  const sec = el('div', 'sh-pop-sec');
  if (label) sec.appendChild(el('div', 'sh-pop-label', label));
  return sec;
}

function makeSegRow(items, activeValue, onSelect) {
  const row = el('div', 'sh-seg-row');
  for (const item of items) {
    const btn = el('button', 'sh-seg-btn' + (item.id === activeValue ? ' is-active' : ''), item.label);
    btn.type = 'button';
    btn.addEventListener('click', () => onSelect(item.id));
    row.appendChild(btn);
  }
  return row;
}

function makeCheckbox(label, checked, onChange) {
  const row = el('label', 'sh-check-row');
  const inp = document.createElement('input');
  inp.type = 'checkbox';
  inp.checked = Boolean(checked);
  inp.addEventListener('change', () => onChange(inp.checked));
  row.appendChild(inp);
  row.appendChild(el('span', '', label));
  return row;
}

function makeSlider(label, value, { min = 0, max = 1, step = 0.01, format, onInput }) {
  const wrap = el('div', 'sh-slider-row');
  const head = el('div', 'sh-slider-head');
  head.appendChild(el('span', '', label));
  const valSpan = el('span', 'sh-slider-val', format ? format(value) : String(value));
  head.appendChild(valSpan);
  wrap.appendChild(head);

  const inp = document.createElement('input');
  inp.type = 'range';
  inp.min = String(min);
  inp.max = String(max);
  inp.step = String(step);
  inp.value = String(value);
  syncRangeVisual(inp);
  inp.addEventListener('input', () => {
    const v = Number(inp.value);
    valSpan.textContent = format ? format(v) : String(v);
    syncRangeVisual(inp);
    onInput(v);
  });
  wrap.appendChild(inp);
  return wrap;
}

export function renderShadingPopover() {
  const pop = dom.shadingPopover;
  if (!pop) return;
  const mode = getViewportShadingMode();
  const opts = getViewportShadingOptions();

  pop.innerHTML = '';

  const head = el('div', 'sh-pop-head');
  head.appendChild(el('span', 'sh-pop-title', 'Sombreado del visor'));
  head.appendChild(el('span', 'sh-pop-mode', SHADING_LABELS[mode] || mode));
  pop.appendChild(head);

  if (mode === 'wireframe' || mode === 'solid') {
    if (mode === 'solid') {
      const lSec = makeSection('Iluminación');
      lSec.appendChild(
        makeSegRow(
          [
            { id: 'studio', label: 'Studio' },
            { id: 'matcap', label: 'MatCap' },
            { id: 'flat', label: 'Plano' },
          ],
          opts.solidLighting,
          (v) => updateShadingOptions({ solidLighting: v }, { rerenderPopover: true })
        )
      );
      if (opts.solidLighting === 'matcap') {
        const grid = el('div', 'sh-sphere-grid');
        for (const preset of MATCAP_PRESETS) {
          const btn = el('button', 'sh-sphere-btn' + (opts.matcapPreset === preset.id ? ' is-active' : ''));
          btn.type = 'button';
          btn.title = preset.label;
          const orb = el('span', 'sh-sphere-orb');
          orb.style.background = preset.bg;
          btn.appendChild(orb);
          btn.appendChild(el('span', '', preset.label));
          btn.addEventListener('click', () => updateShadingOptions({ matcapPreset: preset.id }, { rerenderPopover: true }));
          grid.appendChild(btn);
        }
        lSec.appendChild(grid);
      }
      pop.appendChild(lSec);
    }

    const cSec = makeSection('Color');
    cSec.appendChild(
      makeSegRow(
        [
          { id: 'material', label: 'Material' },
          { id: 'object', label: 'Objeto' },
          { id: 'random', label: 'Azar' },
          { id: 'texture', label: 'Textura' },
        ],
        opts.solidColor,
        (v) => updateShadingOptions({ solidColor: v }, { rerenderPopover: true })
      )
    );
    pop.appendChild(cSec);

    const bSec = makeSection('Fondo');
    bSec.appendChild(
      makeSegRow(
        [
          { id: 'theme', label: 'Tema' },
          { id: 'world', label: 'Mundo' },
          { id: 'viewport', label: 'Visor' },
        ],
        opts.background,
        (v) => updateShadingOptions({ background: v }, { rerenderPopover: true })
      )
    );
    if (opts.background === 'viewport') {
      const cRow = el('div', 'sh-color-row');
      cRow.appendChild(el('span', '', 'Color del visor'));
      const cInp = document.createElement('input');
      cInp.type = 'color';
      cInp.className = 'sh-color-input';
      cInp.value = opts.viewportBgHex;
      cInp.addEventListener('input', () => updateShadingOptions({ viewportBgHex: cInp.value }));
      cRow.appendChild(cInp);
      bSec.appendChild(cRow);
    }
    pop.appendChild(bSec);

    const oSec = makeSection('Opciones');
    oSec.appendChild(
      makeCheckbox('Ocultar caras traseras', opts.backfaceCulling, (checked) =>
        updateShadingOptions({ backfaceCulling: checked })
      )
    );
    oSec.appendChild(
      makeCheckbox('Rayos X (X-Ray)', opts.xray, (checked) =>
        updateShadingOptions({ xray: checked })
      )
    );
    if (mode === 'solid') {
      oSec.appendChild(
        makeCheckbox('Sombras (Shadow)', opts.shadow, (checked) =>
          updateShadingOptions({ shadow: checked })
        )
      );
      oSec.appendChild(
        makeCheckbox('Cavidad (Cavity)', opts.cavity, (checked) =>
          updateShadingOptions({ cavity: checked }, { rerenderPopover: true })
        )
      );
      if (opts.cavity) {
        oSec.appendChild(
          makeSlider('Cresta (Ridge)', opts.cavityRidge, {
            min: 0,
            max: 2,
            step: 0.05,
            format: (v) => v.toFixed(2),
            onInput: (v) => updateShadingOptions({ cavityRidge: v }),
          })
        );
        oSec.appendChild(
          makeSlider('Valle (Valley)', opts.cavityValley, {
            min: 0,
            max: 2,
            step: 0.05,
            format: (v) => v.toFixed(2),
            onInput: (v) => updateShadingOptions({ cavityValley: v }),
          })
        );
      }
    }
    oSec.appendChild(
      makeCheckbox('Contorno (Outline)', opts.outline, (checked) =>
        updateShadingOptions({ outline: checked })
      )
    );
    pop.appendChild(oSec);
    return;
  }

  // Material Preview & Rendered
  const isMat = mode === 'material';
  const kLights = isMat ? 'mpSceneLights' : 'rdSceneLights';
  const kWorld = isMat ? 'mpSceneWorld' : 'rdSceneWorld';
  const kPreset = isMat ? 'mpHdriPreset' : 'rdHdriPreset';
  const kRot = isMat ? 'mpHdriRotation' : 'rdHdriRotation';
  const kOp = isMat ? 'mpWorldOpacity' : 'rdWorldOpacity';
  const kBlur = isMat ? 'mpWorldBlur' : 'rdWorldBlur';
  const kPass = isMat ? 'mpRenderPass' : 'rdRenderPass';
  const kComp = isMat ? 'mpCompositor' : 'rdCompositor';

  const lSec = makeSection('Iluminación');
  lSec.appendChild(
    makeCheckbox('Luces de escena (Scene Lights)', opts[kLights], (checked) =>
      updateShadingOptions({ [kLights]: checked })
    )
  );
  lSec.appendChild(
    makeCheckbox('Mundo de escena (Scene World)', opts[kWorld], (checked) =>
      updateShadingOptions({ [kWorld]: checked }, { rerenderPopover: true })
    )
  );

  const scene = viewport.scene;
  const scenePreset = scene?.environmentPreset || 'none';
  const hasCustomEnv = Boolean(scene?.environment && scenePreset === 'custom');
  const customName = scene?.environment?.userData?.customName || scene?.environment?.name || 'HDRI personalizado';
  const usingSceneWorld = Boolean(opts[kWorld]);
  const currentHdriId = usingSceneWorld ? scenePreset : opts[kPreset];
  const hasHdriOn = usingSceneWorld
    ? Boolean(scene?.environment)
    : opts[kPreset] !== 'none';

  lSec.appendChild(
    makeCheckbox('HDRI / Entorno (IBL)', hasHdriOn, (checked) => {
      if (checked) {
        if (lighting.neutralMode) {
          setNeutralLightingMode(false, { silent: true });
        }
        const preset =
          opts[kPreset] && opts[kPreset] !== 'none' && opts[kPreset] !== 'custom'
            ? opts[kPreset]
            : (lighting.lastEnvPreset && lighting.lastEnvPreset !== 'none' ? lighting.lastEnvPreset : 'studio');
        if (usingSceneWorld) {
          applyEnvironmentPreset(preset);
        } else {
          updateShadingOptions(
            { [kPreset]: preset, [kOp]: Number(opts[kOp]) > 0.001 ? opts[kOp] : 1 },
            { rerenderPopover: true }
          );
        }
      } else {
        if (usingSceneWorld) {
          applyEnvironmentPreset('none');
        } else {
          updateShadingOptions({ [kPreset]: 'none' }, { rerenderPopover: true });
        }
      }
      syncViewportContextMenu();
      history._hooks.onProjectDirty?.();
      if (usingSceneWorld) renderShadingPopover();
      setStatus(checked ? 'HDRI activado.' : 'HDRI desactivado (cielo limpio).');
    })
  );

  const CUSTOM_ORB_BG = 'conic-gradient(from 40deg, #38bdf8, #a855f7, #f97316, #facc15, #38bdf8)';
  const CLEAN_SKY_ORB_BG = 'linear-gradient(180deg, #2b6cb0 0%, #63a4e8 60%, #243044 100%)';
  const getHdriMeta = (id) => {
    if (id === 'custom') return { id: 'custom', label: customName.slice(0, 22), bg: CUSTOM_ORB_BG };
    if (id === 'none') return { id: 'none', label: 'Sin HDRI (cielo limpio)', bg: CLEAN_SKY_ORB_BG };
    return HDRI_PRESETS.find((p) => p.id === id) || HDRI_PRESETS[0];
  };

  const activeHdri = getHdriMeta(currentHdriId);
  const trig = el('button', 'sh-hdri-trigger');
  trig.type = 'button';
  const orb = el('span', 'sh-sphere-orb');
  orb.style.background = activeHdri.bg;
  trig.appendChild(orb);
  const meta = el('div', 'sh-hdri-meta');
  meta.appendChild(el('span', 'sh-hdri-name', activeHdri.label));
  meta.appendChild(
    el(
      'span',
      'sh-hdri-hint',
      _hdriPickerOpen
        ? 'Ocultar entornos HDRI'
        : usingSceneWorld
          ? 'HDRI de la escena · clic para cambiar o subir'
          : 'Clic para cambiar o subir tu HDRI'
    )
  );
  trig.appendChild(meta);
  trig.addEventListener('click', () => {
    _hdriPickerOpen = !_hdriPickerOpen;
    renderShadingPopover();
  });
  lSec.appendChild(trig);

  if (_hdriPickerOpen) {
    const grid = el('div', 'sh-hdri-grid');
    const noneBtn = el('button', 'sh-sphere-btn' + (currentHdriId === 'none' ? ' is-active' : ''));
    noneBtn.type = 'button';
    const noneOrb = el('span', 'sh-sphere-orb');
    noneOrb.style.background = CLEAN_SKY_ORB_BG;
    noneBtn.appendChild(noneOrb);
    noneBtn.appendChild(el('span', '', 'Sin HDRI'));
    noneBtn.addEventListener('click', () => {
      if (usingSceneWorld) {
        applyEnvironmentPreset('none');
        syncViewportContextMenu();
        history._hooks.onProjectDirty?.();
        renderShadingPopover();
      } else {
        updateShadingOptions({ [kPreset]: 'none' }, { rerenderPopover: true });
      }
      setStatus('HDRI desactivado (cielo limpio).');
    });
    grid.appendChild(noneBtn);

    for (const preset of HDRI_PRESETS) {
      const btn = el('button', 'sh-sphere-btn' + (preset.id === currentHdriId ? ' is-active' : ''));
      btn.type = 'button';
      const pOrb = el('span', 'sh-sphere-orb');
      pOrb.style.background = preset.bg;
      btn.appendChild(pOrb);
      btn.appendChild(el('span', '', preset.label));
      btn.addEventListener('click', () => {
        if (usingSceneWorld) {
          applyEnvironmentPreset(preset.id);
          syncViewportContextMenu();
          history._hooks.onProjectDirty?.();
          updateShadingOptions({ [kPreset]: preset.id }, { rerenderPopover: true });
        } else {
          updateShadingOptions({ [kPreset]: preset.id }, { rerenderPopover: true });
        }
      });
      grid.appendChild(btn);
    }
    if (hasCustomEnv) {
      const cBtn = el('button', 'sh-sphere-btn' + (currentHdriId === 'custom' ? ' is-active' : ''));
      cBtn.type = 'button';
      cBtn.title = customName;
      const cOrb = el('span', 'sh-sphere-orb');
      cOrb.style.background = CUSTOM_ORB_BG;
      cBtn.appendChild(cOrb);
      cBtn.appendChild(el('span', '', 'Propio'));
      cBtn.addEventListener('click', () => {
        updateShadingOptions({ [kPreset]: 'custom' }, { rerenderPopover: true });
      });
      grid.appendChild(cBtn);
    }
    lSec.appendChild(grid);

    const actions = el('div', 'sh-hdri-actions');
    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = '.hdr,.png,.jpg,.jpeg,.webp';
    fileInput.className = 'sr-only';
    fileInput.addEventListener('change', async (e) => {
      const file = e.target?.files?.[0];
      if (!file) return;
      setFileImportBusy(true);
      try {
        await loadEnvironmentFile(file);
        syncViewportContextMenu();
        history._hooks.onProjectDirty?.();
        updateShadingOptions({ [kPreset]: 'custom' }, { rerenderPopover: true });
      } catch (err) {
        setStatus(`Error cargando HDRI: ${err?.message || err}`, true);
      } finally {
        setFileImportBusy(false);
        fileInput.value = '';
      }
    });

    const uploadBtn = el('button', 'sh-action-btn', 'Subir HDRI (.hdr / img)');
    uploadBtn.type = 'button';
    uploadBtn.addEventListener('click', () => {
      markFilePickerOpen();
      fileInput.click();
    });
    actions.appendChild(uploadBtn);

    if (hasHdriOn) {
      const clearBtn = el('button', 'sh-action-btn is-muted', 'Quitar');
      clearBtn.type = 'button';
      clearBtn.addEventListener('click', () => {
        if (usingSceneWorld) {
          applyEnvironmentPreset('none');
          syncViewportContextMenu();
          history._hooks.onProjectDirty?.();
          updateShadingOptions({ [kPreset]: 'none' }, { rerenderPopover: true });
        } else {
          updateShadingOptions({ [kPreset]: 'none' }, { rerenderPopover: true });
        }
        setStatus('HDRI desactivado (cielo limpio).');
      });
      actions.appendChild(clearBtn);
    }
    actions.appendChild(fileInput);
    lSec.appendChild(actions);
  }

  if (hasHdriOn && (usingSceneWorld || currentHdriId === 'custom')) {
    const envInt = Number(scene?.environmentIntensity ?? 1.0);
    lSec.appendChild(
      makeSlider('Intensidad HDRI', envInt, {
        min: 0,
        max: 2.5,
        step: 0.05,
        format: (v) => v.toFixed(2),
        onInput: (v) => {
          if (viewport.scene) viewport.scene.environmentIntensity = v;
          history._hooks.onProjectDirty?.();
          requestViewportRepaint();
        },
      })
    );
  }

  lSec.appendChild(
    makeSlider('Rotación', opts[kRot], {
      min: 0,
      max: 360,
      step: 1,
      format: (v) => `${Math.round(v)}°`,
      onInput: (v) => updateShadingOptions({ [kRot]: v }),
    })
  );
  lSec.appendChild(
    makeSlider('Opacidad del mundo', opts[kOp], {
      min: 0,
      max: 1,
      step: 0.01,
      format: (v) => v.toFixed(2),
      onInput: (v) => updateShadingOptions({ [kOp]: v }),
    })
  );
  lSec.appendChild(
    makeSlider('Desenfoque (Blur)', opts[kBlur], {
      min: 0,
      max: 1,
      step: 0.01,
      format: (v) => v.toFixed(2),
      onInput: (v) => updateShadingOptions({ [kBlur]: v }),
    })
  );
  pop.appendChild(lSec);

  const pSec = makeSection('Pase de render');
  const sel = document.createElement('select');
  sel.className = 'sh-select';
  sel.setAttribute('aria-label', 'Pase de render');
  for (const pass of RENDER_PASSES) {
    const opt = document.createElement('option');
    opt.value = pass.id;
    opt.textContent = pass.label;
    opt.selected = pass.id === opts[kPass];
    sel.appendChild(opt);
  }
  sel.addEventListener('change', () => updateShadingOptions({ [kPass]: sel.value }));
  pSec.appendChild(sel);
  pop.appendChild(pSec);

  const compSec = makeSection('Compositor (Nodos)');
  compSec.appendChild(
    makeSegRow(
      [
        { id: 'disabled', label: 'Off' },
        { id: 'camera', label: 'Cámara' },
        { id: 'always', label: 'Siempre' },
      ],
      opts[kComp],
      (v) => updateShadingOptions({ [kComp]: v }, { rerenderPopover: true })
    )
  );
  const compEval = getEvaluatedCompositor();
  const nodeHint = el(
    'div',
    'sh-hdri-hint',
    compEval.warnings.length
      ? compEval.warnings[0]
      : `${compEval.activeCount} efecto${compEval.activeCount === 1 ? '' : 's'} conectado${compEval.activeCount === 1 ? '' : 's'} a Composite`
  );
  compSec.appendChild(nodeHint);
  const openNodesBtn = el('button', 'sh-action-btn', 'Abrir editor de nodos');
  openNodesBtn.type = 'button';
  openNodesBtn.addEventListener('click', () => {
    closeShadingPopover();
    if (opts[kComp] === 'disabled') {
      updateShadingOptions({ [kComp]: 'always' });
    }
    openCompositorEditor();
  });
  compSec.appendChild(openNodesBtn);
  pop.appendChild(compSec);
}

export function closeShadingPopover() {
  _popoverOpen = false;
  if (dom.shadingPopover) dom.shadingPopover.hidden = true;
  if (dom.btnShadingPopover) {
    dom.btnShadingPopover.classList.remove('is-active');
    dom.btnShadingPopover.setAttribute('aria-expanded', 'false');
  }
}

export function openShadingPopover() {
  if (!dom.shadingPopover) return;
  if (typeof window !== 'undefined' && typeof CustomEvent === 'function') {
    window.dispatchEvent(new CustomEvent('made3d:shading-popover-open'));
  }
  _popoverOpen = true;
  renderShadingPopover();
  dom.shadingPopover.hidden = false;
  if (dom.btnShadingPopover) {
    dom.btnShadingPopover.classList.add('is-active');
    dom.btnShadingPopover.setAttribute('aria-expanded', 'true');
  }
}

export function toggleShadingPopover() {
  if (_popoverOpen) closeShadingPopover();
  else openShadingPopover();
}

export function syncShadingBarUI(mode = getViewportShadingMode()) {
  const bar = dom.shadingBar;
  if (!bar) return;
  const active = normalizeShadingMode(mode);
  const btns = bar.querySelectorAll('[data-shading]');
  for (let i = 0; i < btns.length; i++) {
    const btn = btns[i];
    const isCurrent = btn.dataset.shading === active;
    btn.classList.toggle('is-active', isCurrent);
    btn.setAttribute('aria-pressed', isCurrent ? 'true' : 'false');
  }
  applyCompositorPreview();
  if (_popoverOpen) renderShadingPopover();
}

let _prevModeBeforeXray = null;

export function isViewportXrayActive() {
  const mode = getViewportShadingMode();
  const opts = getViewportShadingOptions();
  return Boolean(opts.xray && (mode === 'solid' || mode === 'wireframe'));
}

export function toggleViewportXray() {
  const mode = getViewportShadingMode();
  const turningOn = !isViewportXrayActive();
  if (turningOn) {
    if (mode !== 'solid' && mode !== 'wireframe') {
      _prevModeBeforeXray = mode;
      setViewportShadingMode('solid', { silent: true });
    }
    updateShadingOptions({ xray: true }, { rerenderPopover: true });
    setStatus('Rayos X activado (Alt+Z).');
  } else {
    updateShadingOptions({ xray: false }, { rerenderPopover: true });
    if (_prevModeBeforeXray && mode === 'solid') {
      const restore = _prevModeBeforeXray;
      _prevModeBeforeXray = null;
      setViewportShadingMode(restore, { silent: true });
    }
    setStatus('Rayos X desactivado.');
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('made3d:mode-subbar-sync'));
  }
  return turningOn;
}

export function setViewportShadingMode(mode, { persist = true, silent = false } = {}) {
  const next = normalizeShadingMode(mode);
  viewport.shadingMode = next;
  if (viewport.renderer) {
    viewport.renderer.shadingMode = next;
    viewport.renderer.shadingOptions = getViewportShadingOptions();
  }
  if (persist) {
    saveStoredShadingMode(next);
  }
  syncShadingBarUI(next);
  scheduleShadingBarPlacement();
  requestViewportRepaint();
  if (!silent) {
    setStatus(SHADING_STATUS_TEXT[next] || SHADING_LABELS[next] || next);
  }
  return next;
}

let _bound = false;
export function initShadingBar() {
  const initialOpts = readStoredShadingOptions();
  viewport.shadingOptions = initialOpts;
  if (viewport.renderer) {
    viewport.renderer.shadingOptions = initialOpts;
  }
  const initial = readStoredShadingMode();
  setViewportShadingMode(initial, { persist: false, silent: true });

  const bar = dom.shadingBar;
  if (!bar || _bound) {
    scheduleShadingBarPlacement();
    return;
  }
  _bound = true;

  bar.addEventListener('click', (e) => {
    const btn = e.target?.closest?.('[data-shading]');
    if (!btn) return;
    setViewportShadingMode(btn.dataset.shading);
  });

  if (dom.btnShadingPopover) {
    dom.btnShadingPopover.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleShadingPopover();
    });
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('pointerdown', (e) => {
      if (!_popoverOpen) return;
      const t = e.target;
      if (dom.shadingPopover?.contains?.(t)) return;
      if (dom.btnShadingPopover?.contains?.(t)) return;
      closeShadingPopover();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && _popoverOpen) {
        closeShadingPopover();
      }
    });
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('made3d:app-mode-change', () => {
      closeShadingPopover();
      applyCompositorPreview();
    });
    window.addEventListener('made3d:env-changed', () => {
      if (_popoverOpen) renderShadingPopover();
      requestViewportRepaint();
    });
    window.addEventListener('made3d:compositor-changed', () => {
      applyCompositorPreview();
      if (_popoverOpen) renderShadingPopover();
    });
  }

  if (isDockedInSubbar(bar)) {
    placeViewportShadingBar();
    return;
  }

  if (typeof ResizeObserver === 'function') {
    const ro = new ResizeObserver(() => scheduleShadingBarPlacement());
    if (dom.viewportWrap) ro.observe(dom.viewportWrap);
    if (dom.studioRightDock) ro.observe(dom.studioRightDock);
    if (dom.bottomDock) ro.observe(dom.bottomDock);
    ro.observe(bar);
  }

  if (typeof MutationObserver === 'function') {
    const mo = new MutationObserver(() => scheduleShadingBarPlacement());
    if (dom.viewportWrap) {
      mo.observe(dom.viewportWrap, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['hidden', 'class', 'style', 'data-dock-pos', 'data-le-bar-pos'],
      });
    }
    if (dom.studioRightDock) {
      mo.observe(dom.studioRightDock, {
        attributes: true,
        attributeFilter: ['class', 'style', 'aria-hidden'],
      });
    }
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('resize', scheduleShadingBarPlacement);
    window.addEventListener('orientationchange', scheduleShadingBarPlacement);
    window.addEventListener('made3d:layout-updated', scheduleShadingBarPlacement);
  }

  scheduleShadingBarPlacement();
}
