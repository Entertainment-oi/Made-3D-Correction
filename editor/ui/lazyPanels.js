import { viewport } from '../store.js';
import { syncAllRanges } from './rangeControls.js';
import { bindScrollbars } from './scrollbars.js';
import {
  applyLayoutConfigToDom,
  readLayoutConfig,
  getEffectiveStudioLayoutMode,
} from './layoutConfig.js';
import { readLanguagePreference, translateSubtree } from './languagePreferences.js';
import { syncModeDockUI } from './modeDockBar.js';

const _mountedPanels = new Set();
const _pendingPanels = new Map();
const _moduleCache = new Map();
const _prefetchPromises = new Map();
const _binders = new Map();
let _modePrefetchStarted = false;

/**
 * Registers a one-time initializer/binder callback for a lazy UI panel.
 * If the panel was already mounted before registration, the binder runs immediately.
 */
export function registerLazyPanelBinder(panelName, bindFn) {
  if (!panelName || typeof bindFn !== 'function') return;
  const list = _binders.get(panelName) || [];
  list.push(bindFn);
  _binders.set(panelName, list);
  if (_mountedPanels.has(panelName)) {
    try {
      bindFn();
    } catch (err) {
      console.error(`[lazyPanels] Error binding already-mounted panel "${panelName}":`, err);
    }
  }
}

export function isLazyPanelMounted(panelName) {
  if (_mountedPanels.has(panelName)) return true;
  const def = PANEL_DEFS[panelName];
  if (!def || typeof document === 'undefined') return false;
  return Boolean(def.sentinelId && document.getElementById(def.sentinelId));
}

function insertHtmlNodes(parent, html, { before = null } = {}) {
  if (!parent || !html || typeof document === 'undefined') return [];
  const tpl = document.createElement('template');
  tpl.innerHTML = html.trim();
  const nodes = Array.from(tpl.content.childNodes);
  const frag = tpl.content;
  if (before && before.parentNode === parent) {
    parent.insertBefore(frag, before);
  } else {
    parent.appendChild(frag);
  }
  return nodes.filter((n) => n && n.nodeType === 1);
}

function getViewportMountTarget() {
  const vp = typeof document !== 'undefined' ? document.getElementById('viewport-wrap') : null;
  if (!vp) return { parent: null, before: null };
  const before =
    document.getElementById('gizmo-xyz-panel') ||
    document.getElementById('undo-redo-bar') ||
    document.getElementById('bottom-dock') ||
    null;
  return { parent: vp, before };
}

function getMainMountTarget(beforeId = null) {
  if (typeof document === 'undefined') return { parent: null, before: null };
  const main =
    document.querySelector('main.workspace') ||
    document.querySelector('.workspace') ||
    document.querySelector('main');
  if (!main) return { parent: null, before: null };
  const before = beforeId ? document.getElementById(beforeId) : null;
  return { parent: main, before };
}

function getModalMountTarget() {
  if (typeof document === 'undefined') return { parent: null, before: null };
  const before = document.getElementById('drop-overlay') || document.getElementById('webgl-fallback') || null;
  return { parent: document.body, before };
}

const PANEL_DEFS = {
  edit: {
    sentinelId: 'edit-tool-bar',
    applyLayout: true,
    scrollbars: [{ selectors: '#edit-tool-bar', options: { axis: 'x', showRail: false, touchPanAlways: true } }],
    load: () => import('./templates/editModeTemplate.js'),
    mount: (mod) => {
      const vp = getViewportMountTarget();
      return insertHtmlNodes(vp.parent, mod.EDIT_MODE_HTML, { before: vp.before });
    },
  },
  sculpt: {
    sentinelId: 'sculpt-brush-bar',
    applyLayout: true,
    scrollbars: [{ selectors: '#sculpt-brush-bar', options: { axis: 'x', showRail: false, touchPanAlways: true } }],
    load: () => import('./templates/sculptModeTemplate.js'),
    mount: (mod) => {
      const vp = getViewportMountTarget();
      return insertHtmlNodes(vp.parent, mod.SCULPT_MODE_HTML, { before: vp.before });
    },
  },
  paint: {
    sentinelId: 'paint-brush-bar',
    applyLayout: true,
    scrollbars: [{ selectors: '#paint-brush-bar', options: { axis: 'x', showRail: false, touchPanAlways: true } }],
    load: () => import('./templates/paintModeTemplate.js'),
    mount: (mod) => {
      const roots = [];
      const vp = getViewportMountTarget();
      roots.push(...insertHtmlNodes(vp.parent, mod.PAINT_MODE_HTML, { before: vp.before }));
      const modals = getModalMountTarget();
      roots.push(...insertHtmlNodes(modals.parent, mod.PAINT_MODALS_HTML, { before: modals.before }));
      return roots;
    },
  },
  uv: {
    sentinelId: 'uv-editor-panel',
    applyLayout: false,
    load: () => import('./templates/uvEditorTemplate.js'),
    mount: (mod) => {
      const roots = [];
      const vp = typeof document !== 'undefined' ? document.getElementById('viewport-wrap') : null;
      roots.push(...insertHtmlNodes(vp, mod.UV_RESTORE_PILL_HTML));
      const main = getMainMountTarget('shader-split-resizer');
      roots.push(...insertHtmlNodes(main.parent, mod.UV_EDITOR_HTML, { before: main.before }));
      const modals = getModalMountTarget();
      roots.push(...insertHtmlNodes(modals.parent, mod.UV_MODALS_HTML, { before: modals.before }));
      return roots;
    },
  },
  rig: {
    sentinelId: 'rig-tool-bar',
    applyLayout: true,
    scrollbars: [
      { selectors: '#rig-tool-bar', options: { axis: 'x', showRail: false, touchPanAlways: true } },
      { selectors: '#rig-weights-bar', options: { axis: 'x', showRail: false, touchPanAlways: true } },
    ],
    load: () => import('./templates/rigModeTemplate.js'),
    mount: (mod) => {
      const roots = [];
      const vp = getViewportMountTarget();
      roots.push(...insertHtmlNodes(vp.parent, mod.RIG_MODE_HTML, { before: vp.before }));
      const modals = getModalMountTarget();
      roots.push(...insertHtmlNodes(modals.parent, mod.RIG_MODALS_HTML, { before: modals.before }));
      return roots;
    },
  },
  animation: {
    sentinelId: 'anim-timeline',
    applyLayout: true,
    scrollbars: [{ selectors: '#anim-video-tools', options: { axis: 'x', showRail: false, touchPanAlways: true } }],
    load: () => import('./templates/animationModeTemplate.js'),
    mount: (mod) => {
      const roots = [];
      const vp = typeof document !== 'undefined' ? document.getElementById('viewport-wrap') : null;
      const beforeTop = document.getElementById('btn-view-camera-quick') || null;
      roots.push(...insertHtmlNodes(vp, mod.ANIM_TOP_LEFT_HTML, { before: beforeTop }));
      const beforeTimeline =
        document.getElementById('undo-redo-bar') ||
        document.getElementById('bottom-dock') ||
        null;
      roots.push(...insertHtmlNodes(vp, mod.ANIM_TIMELINE_HTML, { before: beforeTimeline }));
      return roots;
    },
  },
  shader: {
    sentinelId: 'shader-editor-panel',
    applyLayout: false,
    load: () => import('./templates/shaderEditorTemplate.js'),
    mount: (mod) => {
      const roots = [];
      const vp = typeof document !== 'undefined' ? document.getElementById('viewport-wrap') : null;
      roots.push(...insertHtmlNodes(vp, mod.SHADER_RESTORE_PILL_HTML));
      const main = getMainMountTarget();
      roots.push(...insertHtmlNodes(main.parent, mod.SHADER_EDITOR_HTML, { before: main.before }));
      const modals = getModalMountTarget();
      roots.push(...insertHtmlNodes(modals.parent, mod.SHADER_MODALS_HTML, { before: modals.before }));
      return roots;
    },
  },
  compositor: {
    sentinelId: 'comp-editor-panel',
    applyLayout: false,
    load: () => import('./templates/compositorEditorTemplate.js'),
    mount: (mod) => {
      const roots = [];
      const vp = typeof document !== 'undefined' ? document.getElementById('viewport-wrap') : null;
      roots.push(...insertHtmlNodes(vp, mod.COMPOSITOR_RESTORE_PILL_HTML));
      const main = getMainMountTarget();
      roots.push(...insertHtmlNodes(main.parent, mod.COMPOSITOR_EDITOR_HTML, { before: main.before }));
      return roots;
    },
  },
  renderPreviewModal: {
    sentinelId: 'render-preview-modal',
    applyLayout: false,
    load: () => import('./templates/renderPreviewModalTemplate.js'),
    mount: (mod) => {
      const modals = getModalMountTarget();
      return insertHtmlNodes(modals.parent, mod.RENDER_PREVIEW_MODAL_HTML, { before: modals.before });
    },
  },
  exportModal: {
    sentinelId: 'export-options-modal',
    applyLayout: false,
    scrollbars: [
      { selectors: ['#export-options-modal .studio-modal-card', '#export-opt-anim-list'], options: { axis: 'y' } },
    ],
    load: () => import('./templates/exportModalTemplate.js'),
    mount: (mod) => {
      const modals = getModalMountTarget();
      return insertHtmlNodes(modals.parent, mod.EXPORT_MODAL_HTML, { before: modals.before });
    },
  },
  mediaModal: {
    sentinelId: 'media-editor-modal',
    applyLayout: false,
    scrollbars: [{ selectors: '#media-editor-modal .studio-modal-card', options: { axis: 'y' } }],
    load: () => import('./templates/mediaModalTemplate.js'),
    mount: (mod) => {
      const modals = getModalMountTarget();
      return insertHtmlNodes(modals.parent, mod.MEDIA_MODAL_HTML, { before: modals.before });
    },
  },
  saveMyThingModal: {
    sentinelId: 'save-my-thing-modal',
    applyLayout: false,
    scrollbars: [{ selectors: '#save-my-thing-modal .studio-modal-card', options: { axis: 'y' } }],
    load: () => import('./templates/saveMyThingModalTemplate.js'),
    mount: (mod) => {
      const modals = getModalMountTarget();
      return insertHtmlNodes(modals.parent, mod.SAVE_MY_THING_MODAL_HTML, { before: modals.before });
    },
  },
};

function runPanelPostMount(panelName, def, roots) {
  const activeLang = readLanguagePreference();
  for (const root of roots) {
    if (root) {
      syncAllRanges(root);
      if (activeLang === 'en') translateSubtree(root, activeLang);
    }
  }
  if (Array.isArray(def.scrollbars)) {
    for (const sb of def.scrollbars) {
      bindScrollbars(sb.selectors, sb.options);
    }
  }
  if (roots.some((r) => r?.classList?.contains('studio-modal'))) {
    bindScrollbars('.studio-modal-card', { axis: 'y' });
  }
  if (def.applyLayout) {
    applyLayoutConfigToDom(readLayoutConfig(getEffectiveStudioLayoutMode()), document, {
      isLayoutEditor: Boolean(viewport.isLayoutEditor),
    });
    syncModeDockUI(viewport.appMode || 'pose');
  }
  _mountedPanels.add(panelName);
  const list = _binders.get(panelName);
  if (list && list.length) {
    for (const fn of list) {
      try {
        fn();
      } catch (err) {
        console.error(`[lazyPanels] Error binding panel "${panelName}":`, err);
      }
    }
  }
}

function loadPanelModule(panelName, def) {
  if (_moduleCache.has(panelName)) {
    return Promise.resolve(_moduleCache.get(panelName));
  }
  if (_prefetchPromises.has(panelName)) {
    return _prefetchPromises.get(panelName);
  }
  const p = def
    .load()
    .then((mod) => {
      _moduleCache.set(panelName, mod);
      return mod;
    })
    .finally(() => {
      _prefetchPromises.delete(panelName);
    });
  _prefetchPromises.set(panelName, p);
  return p;
}

/**
 * Silently fetches and caches a lazy panel JS module without touching the DOM.
 */
export function prefetchLazyPanel(panelName) {
  const def = PANEL_DEFS[panelName];
  if (!def || _mountedPanels.has(panelName) || _moduleCache.has(panelName)) {
    return Promise.resolve(true);
  }
  if (typeof document !== 'undefined' && def.sentinelId && document.getElementById(def.sentinelId)) {
    return Promise.resolve(true);
  }
  return loadPanelModule(panelName, def)
    .then(() => true)
    .catch(() => false);
}

/**
 * Quietly prefetches the 4 editing mode templates in the background so switching
 * modes is instant while preserving the first-visit staggered entrance animation.
 */
export function prefetchModePanels({ immediate = false } = {}) {
  if (_modePrefetchStarted && !immediate) return;
  _modePrefetchStarted = true;
  const names = ['edit', 'sculpt', 'paint', 'rig'];
  const startFetch = () => {
    for (const name of names) {
      void prefetchLazyPanel(name);
    }
  };
  if (immediate) {
    startFetch();
    return;
  }
  if (typeof requestIdleCallback === 'function') {
    requestIdleCallback(startFetch, { timeout: 900 });
  } else if (typeof setTimeout === 'function') {
    const t = setTimeout(startFetch, 260);
    t?.unref?.();
  } else {
    startFetch();
  }
}

/**
 * Ensures a lazy UI panel is loaded via dynamic import(), injected into the DOM,
 * synced with range/scrollbar/layout systems, and bound exactly once.
 * When the module is already prefetched in cache, mounts synchronously with zero flicker.
 */
export function ensureLazyPanel(panelName) {
  const def = PANEL_DEFS[panelName];
  if (!def) return Promise.resolve(false);
  if (_mountedPanels.has(panelName)) return Promise.resolve(true);
  if (typeof document === 'undefined') return Promise.resolve(false);
  if (def.sentinelId && document.getElementById(def.sentinelId)) {
    _mountedPanels.add(panelName);
    const list = _binders.get(panelName);
    if (list && list.length) {
      for (const fn of list) {
        try {
          fn();
        } catch (err) {
          console.error(`[lazyPanels] Error binding pre-existing panel "${panelName}":`, err);
        }
      }
    }
    return Promise.resolve(true);
  }
  if (_moduleCache.has(panelName)) {
    try {
      const mod = _moduleCache.get(panelName);
      const roots = def.sentinelId && document.getElementById(def.sentinelId) ? [] : def.mount(mod);
      runPanelPostMount(panelName, def, roots);
      return Promise.resolve(true);
    } catch (err) {
      console.error(`[lazyPanels] Failed to mount cached panel "${panelName}":`, err);
      return Promise.resolve(false);
    }
  }
  if (_pendingPanels.has(panelName)) {
    return _pendingPanels.get(panelName);
  }
  const promise = loadPanelModule(panelName, def)
    .then((mod) => {
      if (_mountedPanels.has(panelName)) return true;
      const roots = def.sentinelId && document.getElementById(def.sentinelId) ? [] : def.mount(mod);
      runPanelPostMount(panelName, def, roots);
      return true;
    })
    .catch((err) => {
      console.error(`[lazyPanels] Failed to load panel "${panelName}":`, err);
      return false;
    })
    .finally(() => {
      _pendingPanels.delete(panelName);
    });
  _pendingPanels.set(panelName, promise);
  return promise;
}

export const MODE_LAYOUT_PANELS = Object.freeze([
  'edit',
  'sculpt',
  'paint',
  'rig',
  'animation',
]);

export function ensureAllModePanels() {
  return Promise.all(MODE_LAYOUT_PANELS.map((name) => ensureLazyPanel(name)));
}

export const LAZY_PANEL_NAMES = Object.freeze(Object.keys(PANEL_DEFS));
