import {
  LAYOUT_CONFIG_VERSION,
  LAYOUT_CONFIG_STORAGE_PREFIX,
  LAYOUT_CONTAINERS,
  LAYOUT_DOCK_POSITIONS,
  DEFAULT_LAYOUT_CONTAINERS,
  LAYOUT_ITEM_META,
  ALL_LAYOUT_ITEM_IDS,
  MODE_LAYOUT_BAR_META,
  ALL_MODE_BAR_IDS,
  MODE_LAYOUT_ITEM_META,
  ALL_MODE_ITEM_IDS,
} from './constants.js';

export function createDefaultItemStyle() {
  return {
    scale: 1,
    length: 1,
    opacity: 1,
    labelMode: 'auto',
    hidden: false,
  };
}

export function createDefaultContainerStyle() {
  return {
    scale: 1,
    collapsible: 'auto',
    collapsed: false,
  };
}

export function createDefaultModeBarConfig(barId) {
  const meta = MODE_LAYOUT_BAR_META[barId];
  return {
    anchor: meta?.defaultAnchor || 'left',
    orientation: meta?.defaultOrient || 'vertical',
    scale: 1,
    opacity: 1,
    offsetX: 0,
    offsetY: 0,
    hidden: false,
    collapsible: 'auto',
    collapsed: false,
    items: meta ? [...meta.defaultItems] : [],
  };
}

function clamp(n, min, max, fallback) {
  const num = Number(n);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

export function normalizeLayoutMode(mode) {
  return mode === 'vertical' ? 'vertical' : 'horizontal';
}

export function getLayoutStorageKey(mode = 'horizontal') {
  return `${LAYOUT_CONFIG_STORAGE_PREFIX}${normalizeLayoutMode(mode)}`;
}

export function createDefaultLayoutConfig(mode = 'horizontal') {
  const containers = {};
  const containerStyles = {};
  for (const cid of LAYOUT_CONTAINERS) {
    containers[cid] = [...DEFAULT_LAYOUT_CONTAINERS[cid]];
    containerStyles[cid] = createDefaultContainerStyle();
  }
  const items = {};
  for (const id of ALL_LAYOUT_ITEM_IDS) {
    items[id] = createDefaultItemStyle();
  }
  const modeBars = {};
  for (const barId of ALL_MODE_BAR_IDS) {
    modeBars[barId] = createDefaultModeBarConfig(barId);
  }
  const modeItems = {};
  for (const itemId of ALL_MODE_ITEM_IDS) {
    modeItems[itemId] = createDefaultItemStyle();
  }
  return {
    version: LAYOUT_CONFIG_VERSION,
    mode: normalizeLayoutMode(mode),
    gizmoDockPosition: 'left',
    containers,
    containerStyles,
    items,
    modeBars,
    modeItems,
  };
}

export function normalizeLayoutItemStyle(raw) {
  if (!raw || typeof raw !== 'object') return createDefaultItemStyle();
  const labelMode =
    raw.labelMode === 'show' || raw.labelMode === 'hide' ? raw.labelMode : 'auto';
  return {
    scale: Number(clamp(raw.scale, 0.65, 1.55, 1).toFixed(2)),
    length: Number(clamp(raw.length, 0.7, 2.2, 1).toFixed(2)),
    opacity: Number(clamp(raw.opacity, 0.25, 1, 1).toFixed(2)),
    labelMode,
    hidden: Boolean(raw.hidden),
  };
}

export function normalizeLayoutContainerStyle(raw) {
  if (!raw || typeof raw !== 'object') return createDefaultContainerStyle();
  const collapsible =
    raw.collapsible === 'on' || raw.collapsible === 'off' ? raw.collapsible : 'auto';
  return {
    scale: Number(clamp(raw.scale, 0.75, 1.35, 1).toFixed(2)),
    collapsible,
    collapsed: Boolean(raw.collapsed),
  };
}

export function normalizeModeBarConfig(barId, raw) {
  const meta = MODE_LAYOUT_BAR_META[barId];
  const def = createDefaultModeBarConfig(barId);
  if (!meta || !raw || typeof raw !== 'object') return def;

  const allowedAnchors = meta.allowedAnchors || LAYOUT_DOCK_POSITIONS;
  const anchor = allowedAnchors.includes(raw.anchor) ? raw.anchor : def.anchor;
  const orientation = meta.supportsOrient
    ? (raw.orientation === 'horizontal' || raw.orientation === 'vertical' ? raw.orientation : def.orientation)
    : def.orientation;

  const validSet = new Set(meta.defaultItems);
  const items = [];
  const seen = new Set();
  if (Array.isArray(raw.items)) {
    for (const id of raw.items) {
      if (typeof id !== 'string' || !validSet.has(id) || seen.has(id)) continue;
      if (MODE_LAYOUT_ITEM_META[id]?.fixedOrder) continue;
      seen.add(id);
      items.push(id);
    }
  }
  for (const id of meta.defaultItems) {
    if (seen.has(id)) continue;
    seen.add(id);
    items.push(id);
  }

  const collapsible =
    !meta.isWidget && (raw.collapsible === 'on' || raw.collapsible === 'off')
      ? raw.collapsible
      : 'auto';
  const collapsed = !meta.isWidget ? Boolean(raw.collapsed) : false;

  return {
    anchor,
    orientation,
    scale: Number(clamp(raw.scale, 0.7, 1.35, 1).toFixed(2)),
    opacity: Number(clamp(raw.opacity, 0.25, 1, 1).toFixed(2)),
    offsetX: Math.round(clamp(raw.offsetX, -140, 140, 0)),
    offsetY: Math.round(clamp(raw.offsetY, -140, 140, 0)),
    hidden: meta.hideable ? Boolean(raw.hidden) : false,
    collapsible,
    collapsed,
    items,
  };
}

// v1 guardaba la posición antigua de fábrica: se pasa a la nueva sin tocar lo que el usuario movió.
function migrateModeBar(barId, bar, version) {
  const meta = MODE_LAYOUT_BAR_META[barId];
  if (version !== 1 || !meta?.docked || !bar) return bar;
  if (bar.anchor !== meta.legacyAnchor || bar.orientation !== meta.legacyOrient) return bar;
  return { ...bar, anchor: meta.defaultAnchor, orientation: meta.defaultOrient };
}

export function normalizeLayoutConfig(raw, fallbackMode = 'horizontal') {
  const base = createDefaultLayoutConfig(fallbackMode);
  if (!raw || typeof raw !== 'object') return base;

  const mode = normalizeLayoutMode(raw.mode || fallbackMode);
  const gizmoDockPosition = LAYOUT_DOCK_POSITIONS.includes(raw.gizmoDockPosition)
    ? raw.gizmoDockPosition
    : base.gizmoDockPosition;

  const containers = {
    'topbar-left': [],
    'topbar-right': [],
    'bottom-dock': [],
    'undo-redo-bar': [],
  };
  const assigned = new Set();

  if (raw.containers && typeof raw.containers === 'object') {
    for (const cid of LAYOUT_CONTAINERS) {
      const list = Array.isArray(raw.containers[cid]) ? raw.containers[cid] : [];
      for (const itemId of list) {
        if (typeof itemId !== 'string') continue;
        if (!LAYOUT_ITEM_META[itemId] || assigned.has(itemId)) continue;
        assigned.add(itemId);
        containers[cid].push(itemId);
      }
    }
  }

  for (const cid of LAYOUT_CONTAINERS) {
    for (const itemId of DEFAULT_LAYOUT_CONTAINERS[cid]) {
      if (!assigned.has(itemId)) {
        assigned.add(itemId);
        containers[cid].push(itemId);
      }
    }
  }

  const containerStyles = {};
  const rawContainerStyles =
    raw.containerStyles && typeof raw.containerStyles === 'object' ? raw.containerStyles : {};
  for (const cid of LAYOUT_CONTAINERS) {
    const st = normalizeLayoutContainerStyle(rawContainerStyles[cid]);
    containerStyles[cid] =
      cid === 'bottom-dock' ? st : { scale: st.scale, collapsible: 'auto', collapsed: false };
  }

  const items = {};
  const rawItems = raw.items && typeof raw.items === 'object' ? raw.items : {};
  for (const id of ALL_LAYOUT_ITEM_IDS) {
    items[id] = normalizeLayoutItemStyle(rawItems[id]);
  }

  const modeBars = {};
  const rawModeBars = raw.modeBars && typeof raw.modeBars === 'object' ? raw.modeBars : {};
  for (const barId of ALL_MODE_BAR_IDS) {
    modeBars[barId] = normalizeModeBarConfig(barId, migrateModeBar(barId, rawModeBars[barId], raw.version));
  }

  const modeItems = {};
  const rawModeItems = raw.modeItems && typeof raw.modeItems === 'object' ? raw.modeItems : {};
  for (const itemId of ALL_MODE_ITEM_IDS) {
    modeItems[itemId] = normalizeLayoutItemStyle(rawModeItems[itemId]);
  }

  return {
    version: LAYOUT_CONFIG_VERSION,
    mode,
    gizmoDockPosition,
    containers,
    containerStyles,
    items,
    modeBars,
    modeItems,
  };
}

export function findItemContainer(config, itemId) {
  const cfg = normalizeLayoutConfig(config);
  for (const cid of LAYOUT_CONTAINERS) {
    const idx = cfg.containers[cid].indexOf(itemId);
    if (idx >= 0) return { containerId: cid, index: idx };
  }
  return null;
}

export function moveLayoutItem(config, itemId, targetContainer, targetIndex = null) {
  const cfg = normalizeLayoutConfig(config, config?.mode);
  if (!LAYOUT_ITEM_META[itemId] || !LAYOUT_CONTAINERS.includes(targetContainer)) {
    return cfg;
  }

  let prevContainer = null;
  let prevIndex = -1;
  for (const cid of LAYOUT_CONTAINERS) {
    const idx = cfg.containers[cid].indexOf(itemId);
    if (idx >= 0) {
      prevContainer = cid;
      prevIndex = idx;
      cfg.containers[cid].splice(idx, 1);
      break;
    }
  }

  const targetList = cfg.containers[targetContainer];
  let insertAt = targetIndex == null ? targetList.length : Number(targetIndex);
  if (!Number.isFinite(insertAt)) insertAt = targetList.length;
  if (prevContainer === targetContainer && prevIndex >= 0 && insertAt > prevIndex) {
    insertAt -= 1;
  }
  insertAt = Math.max(0, Math.min(targetList.length, Math.round(insertAt)));
  targetList.splice(insertAt, 0, itemId);
  return cfg;
}

export function setGizmoDockPosition(config, position) {
  const cfg = normalizeLayoutConfig(config, config?.mode);
  if (LAYOUT_DOCK_POSITIONS.includes(position)) {
    cfg.gizmoDockPosition = position;
  }
  return cfg;
}

export function updateLayoutItemStyle(config, itemId, patch = {}) {
  const cfg = normalizeLayoutConfig(config, config?.mode);
  if (!LAYOUT_ITEM_META[itemId]) return cfg;
  const current = cfg.items[itemId] || createDefaultItemStyle();
  cfg.items[itemId] = normalizeLayoutItemStyle({ ...current, ...patch });
  return cfg;
}

export function updateLayoutContainerStyle(config, containerId, patch = {}) {
  const cfg = normalizeLayoutConfig(config, config?.mode);
  if (!LAYOUT_CONTAINERS.includes(containerId)) return cfg;
  const current = cfg.containerStyles?.[containerId] || createDefaultContainerStyle();
  const nextRaw = { ...current, ...patch };
  if (containerId !== 'bottom-dock') {
    nextRaw.collapsible = 'auto';
    nextRaw.collapsed = false;
  }
  cfg.containerStyles[containerId] = normalizeLayoutContainerStyle(nextRaw);
  return cfg;
}

export function resetLayoutContainer(config, containerId) {
  const cfg = normalizeLayoutConfig(config, config?.mode);
  if (!LAYOUT_CONTAINERS.includes(containerId)) return cfg;
  cfg.containerStyles[containerId] = createDefaultContainerStyle();
  return cfg;
}

export function shiftLayoutItemInContainer(config, itemId, delta = 0) {
  const cfg = normalizeLayoutConfig(config, config?.mode);
  const step = Number(delta) < 0 ? -1 : Number(delta) > 0 ? 1 : 0;
  if (!step) return cfg;
  const loc = findItemContainer(cfg, itemId);
  if (!loc) return cfg;
  const list = cfg.containers[loc.containerId];
  const nextIndex = loc.index + step;
  if (nextIndex < 0 || nextIndex >= list.length) return cfg;
  const tmp = list[loc.index];
  list[loc.index] = list[nextIndex];
  list[nextIndex] = tmp;
  return cfg;
}

export function isLayoutContainerVertical(config, containerId, doc = null) {
  const cfg = normalizeLayoutConfig(config, config?.mode);
  const pos = cfg.gizmoDockPosition;
  const isDockVertical = pos === 'left' || pos === 'right';
  if (containerId === 'bottom-dock') return isDockVertical;
  if (containerId === 'undo-redo-bar') {
    const isHorizLayout = cfg.mode === 'horizontal';
    if (isHorizLayout && isDockVertical) return true;
  }
  return false;
}

export function createLayoutHistory({ maxEntries = 60 } = {}) {
  const undoStack = [];
  const redoStack = [];
  const snapshot = (cfg) => normalizeLayoutConfig(cfg, cfg?.mode);

  return {
    push(prevConfig, nextConfig) {
      const prevSnap = snapshot(prevConfig);
      const nextSnap = snapshot(nextConfig);
      if (JSON.stringify(prevSnap) === JSON.stringify(nextSnap)) return false;
      undoStack.push(prevSnap);
      if (undoStack.length > maxEntries) {
        undoStack.shift();
      }
      redoStack.length = 0;
      return true;
    },
    canUndo() {
      return undoStack.length > 0;
    },
    canRedo() {
      return redoStack.length > 0;
    },
    undo(currentConfig) {
      if (!undoStack.length) return null;
      const prev = undoStack.pop();
      redoStack.push(snapshot(currentConfig));
      return snapshot(prev);
    },
    redo(currentConfig) {
      if (!redoStack.length) return null;
      const next = redoStack.pop();
      undoStack.push(snapshot(currentConfig));
      return snapshot(next);
    },
    clear() {
      undoStack.length = 0;
      redoStack.length = 0;
    },
  };
}

export function resetLayoutItem(config, itemId) {
  const cfg = normalizeLayoutConfig(config, config?.mode);
  if (!LAYOUT_ITEM_META[itemId]) return cfg;
  cfg.items[itemId] = createDefaultItemStyle();
  const defContainer = LAYOUT_ITEM_META[itemId].defaultContainer;
  const defIndex = DEFAULT_LAYOUT_CONTAINERS[defContainer].indexOf(itemId);
  return moveLayoutItem(cfg, itemId, defContainer, defIndex);
}


export function getModeBarsForWorkspace(workspace, rigSubmode = null) {
  return ALL_MODE_BAR_IDS.filter((barId) => {
    const meta = MODE_LAYOUT_BAR_META[barId];
    if (!meta || meta.workspace !== workspace) return false;
    if (workspace === 'esqueleto' && rigSubmode && meta.rigSub) {
      return meta.rigSub === rigSubmode;
    }
    return true;
  });
}

export function getModeItemsForWorkspace(workspace, rigSubmode = null) {
  return ALL_MODE_ITEM_IDS.filter((itemId) => {
    const meta = MODE_LAYOUT_ITEM_META[itemId];
    if (!meta || meta.workspace !== workspace) return false;
    if (workspace === 'esqueleto' && rigSubmode && meta.rigSub) {
      return meta.rigSub === rigSubmode;
    }
    return true;
  });
}

export function findModeItemIndex(config, itemId) {
  const cfg = normalizeLayoutConfig(config, config?.mode);
  const meta = MODE_LAYOUT_ITEM_META[itemId];
  if (!meta) return null;
  const bar = cfg.modeBars?.[meta.barId];
  if (!bar) return null;
  const index = bar.items.indexOf(itemId);
  return index >= 0 ? { barId: meta.barId, index } : null;
}

export function updateModeBarConfig(config, barId, patch = {}) {
  const cfg = normalizeLayoutConfig(config, config?.mode);
  const meta = MODE_LAYOUT_BAR_META[barId];
  if (!meta) return cfg;
  const current = cfg.modeBars[barId] || createDefaultModeBarConfig(barId);
  const nextRaw = { ...current, ...patch };
  if (
    patch.anchor &&
    patch.orientation == null &&
    meta.supportsOrient &&
    patch.anchor !== current.anchor
  ) {
    nextRaw.orientation =
      patch.anchor === 'left' || patch.anchor === 'right' ? 'vertical' : 'horizontal';
  }
  cfg.modeBars[barId] = normalizeModeBarConfig(barId, nextRaw);
  return cfg;
}

export function resetModeBar(config, barId) {
  const cfg = normalizeLayoutConfig(config, config?.mode);
  if (!MODE_LAYOUT_BAR_META[barId]) return cfg;
  cfg.modeBars[barId] = createDefaultModeBarConfig(barId);
  return cfg;
}

const ANCHOR_HORIZONTAL_MIRROR = Object.freeze({
  'top-left': 'top-right',
  'top-right': 'top-left',
  left: 'right',
  right: 'left',
  'bottom-left': 'bottom-right',
  'bottom-right': 'bottom-left',
  'top-center': 'top-center',
  'bottom-center': 'bottom-center',
});

export function flipModeBarsSide(config, workspace, rigSubmode = null) {
  const cfg = normalizeLayoutConfig(config, config?.mode);
  const barIds = getModeBarsForWorkspace(workspace, rigSubmode);
  for (const barId of barIds) {
    const bar = cfg.modeBars[barId];
    if (!bar) continue;
    const nextAnchor = ANCHOR_HORIZONTAL_MIRROR[bar.anchor] || bar.anchor;
    const nextOffsetX = bar.offsetX ? -bar.offsetX : 0;
    cfg.modeBars[barId] = normalizeModeBarConfig(barId, {
      ...bar,
      anchor: nextAnchor,
      offsetX: nextOffsetX,
    });
  }
  return cfg;
}

export function moveModeItemToIndex(config, itemId, targetIndex = null) {
  const cfg = normalizeLayoutConfig(config, config?.mode);
  const meta = MODE_LAYOUT_ITEM_META[itemId];
  if (!meta || meta.fixedOrder) return cfg;
  const bar = cfg.modeBars[meta.barId];
  if (!bar) return cfg;

  const fixedTail = bar.items.filter((id) => MODE_LAYOUT_ITEM_META[id]?.fixedOrder);
  const movable = bar.items.filter((id) => !MODE_LAYOUT_ITEM_META[id]?.fixedOrder);
  const prevIndex = movable.indexOf(itemId);
  if (prevIndex < 0) return cfg;
  movable.splice(prevIndex, 1);

  let insertAt = targetIndex == null ? movable.length : Number(targetIndex);
  if (!Number.isFinite(insertAt)) insertAt = movable.length;
  if (insertAt > prevIndex) insertAt -= 1;
  insertAt = Math.max(0, Math.min(movable.length, Math.round(insertAt)));
  movable.splice(insertAt, 0, itemId);
  bar.items = [...movable, ...fixedTail];
  return cfg;
}

export function shiftModeItem(config, itemId, delta = 0) {
  const cfg = normalizeLayoutConfig(config, config?.mode);
  const meta = MODE_LAYOUT_ITEM_META[itemId];
  if (!meta || meta.fixedOrder) return cfg;
  const step = Number(delta) < 0 ? -1 : Number(delta) > 0 ? 1 : 0;
  if (!step) return cfg;
  const bar = cfg.modeBars[meta.barId];
  if (!bar) return cfg;
  const movableCount = bar.items.filter((id) => !MODE_LAYOUT_ITEM_META[id]?.fixedOrder).length;
  const idx = bar.items.indexOf(itemId);
  const nextIdx = idx + step;
  if (idx < 0 || nextIdx < 0 || nextIdx >= movableCount) return cfg;
  const tmp = bar.items[idx];
  bar.items[idx] = bar.items[nextIdx];
  bar.items[nextIdx] = tmp;
  return cfg;
}

export function updateModeItemStyle(config, itemId, patch = {}) {
  const cfg = normalizeLayoutConfig(config, config?.mode);
  if (!MODE_LAYOUT_ITEM_META[itemId]) return cfg;
  const current = cfg.modeItems[itemId] || createDefaultItemStyle();
  cfg.modeItems[itemId] = normalizeLayoutItemStyle({ ...current, ...patch });
  return cfg;
}

export function resetModeItem(config, itemId) {
  const cfg = normalizeLayoutConfig(config, config?.mode);
  const meta = MODE_LAYOUT_ITEM_META[itemId];
  if (!meta) return cfg;
  cfg.modeItems[itemId] = createDefaultItemStyle();
  if (!meta.fixedOrder) {
    const defIdx = MODE_LAYOUT_BAR_META[meta.barId]?.defaultItems?.indexOf(itemId) ?? -1;
    if (defIdx >= 0) {
      const bar = cfg.modeBars[meta.barId];
      const fixedTail = bar.items.filter((id) => MODE_LAYOUT_ITEM_META[id]?.fixedOrder);
      const movable = bar.items.filter((id) => !MODE_LAYOUT_ITEM_META[id]?.fixedOrder && id !== itemId);
      const insertAt = Math.max(0, Math.min(movable.length, defIdx));
      movable.splice(insertAt, 0, itemId);
      bar.items = [...movable, ...fixedTail];
    }
  }
  return cfg;
}

export function resetWorkspaceModeLayout(config, workspace, rigSubmode = null) {
  const cfg = normalizeLayoutConfig(config, config?.mode);
  if (workspace === 'pose') {
    const def = createDefaultLayoutConfig(cfg.mode);
    cfg.gizmoDockPosition = def.gizmoDockPosition;
    cfg.containers = def.containers;
    cfg.containerStyles = def.containerStyles;
    cfg.items = def.items;
    return cfg;
  }
  for (const barId of getModeBarsForWorkspace(workspace, rigSubmode)) {
    cfg.modeBars[barId] = createDefaultModeBarConfig(barId);
  }
  for (const itemId of getModeItemsForWorkspace(workspace, rigSubmode)) {
    cfg.modeItems[itemId] = createDefaultItemStyle();
  }
  return cfg;
}

export function isBarCollapsible(barId, config) {
  const cfg = normalizeLayoutConfig(config, config?.mode);
  if (barId === 'bottom-dock') {
    const st = cfg.containerStyles?.['bottom-dock'] || createDefaultContainerStyle();
    if (st.collapsible === 'on') return true;
    if (st.collapsible === 'off') return false;
    const pos = cfg.gizmoDockPosition || 'bottom-center';
    return pos.startsWith('top-') || pos === 'bottom-left' || pos === 'bottom-right';
  }
  const meta = MODE_LAYOUT_BAR_META[barId];
  if (!meta || meta.isWidget) return false;
  const barCfg = cfg.modeBars?.[barId] || createDefaultModeBarConfig(barId);
  if (barCfg.collapsible === 'on') return true;
  if (barCfg.collapsible === 'off') return false;
  const anchor = barCfg.anchor || meta.defaultAnchor;
  // En su sitio de fábrica, una barra acoplada no lleva botón de plegar.
  if (meta.docked && anchor === meta.defaultAnchor) return false;
  if (!meta.longMenu) return false;
  return anchor.startsWith('top-') || anchor === 'bottom-left' || anchor === 'bottom-right' || anchor !== meta.defaultAnchor;
}

export function countModeCustomizations(config, workspace = null) {
  const cfg = normalizeLayoutConfig(config, config?.mode);
  let changes = 0;
  for (const barId of ALL_MODE_BAR_IDS) {
    const meta = MODE_LAYOUT_BAR_META[barId];
    if (workspace && meta.workspace !== workspace) continue;
    const actual = cfg.modeBars[barId];
    const def = createDefaultModeBarConfig(barId);
    const itemsChanged =
      actual.items.length !== def.items.length ||
      actual.items.some((id, idx) => id !== def.items[idx]);
    if (
      actual.anchor !== def.anchor ||
      actual.orientation !== def.orientation ||
      actual.scale !== def.scale ||
      actual.opacity !== def.opacity ||
      actual.offsetX !== def.offsetX ||
      actual.offsetY !== def.offsetY ||
      actual.hidden !== def.hidden ||
      actual.collapsible !== def.collapsible ||
      actual.collapsed !== def.collapsed ||
      itemsChanged
    ) {
      changes += 1;
    }
  }
  for (const itemId of ALL_MODE_ITEM_IDS) {
    const meta = MODE_LAYOUT_ITEM_META[itemId];
    if (workspace && meta.workspace !== workspace) continue;
    const st = cfg.modeItems[itemId];
    if (
      st.hidden ||
      st.scale !== 1 ||
      st.length !== 1 ||
      st.opacity !== 1 ||
      st.labelMode !== 'auto'
    ) {
      changes += 1;
    }
  }
  return changes;
}

export function countLayoutCustomizations(config) {
  const cfg = normalizeLayoutConfig(config, config?.mode);
  let changes = 0;
  if (cfg.gizmoDockPosition !== 'left') changes += 1;
  for (const cid of LAYOUT_CONTAINERS) {
    const actual = cfg.containers[cid];
    const expected = DEFAULT_LAYOUT_CONTAINERS[cid];
    if (actual.length !== expected.length || actual.some((id, idx) => id !== expected[idx])) {
      changes += 1;
    }
    const barStyle = cfg.containerStyles?.[cid];
    if (
      (barStyle?.scale ?? 1) !== 1 ||
      (cid === 'bottom-dock' && ((barStyle?.collapsible ?? 'auto') !== 'auto' || Boolean(barStyle?.collapsed)))
    ) {
      changes += 1;
    }
  }
  for (const id of ALL_LAYOUT_ITEM_IDS) {
    const st = cfg.items[id];
    if (
      st.hidden ||
      st.scale !== 1 ||
      st.length !== 1 ||
      st.opacity !== 1 ||
      st.labelMode !== 'auto'
    ) {
      changes += 1;
    }
  }
  changes += countModeCustomizations(cfg);
  return changes;
}

export function isDefaultLayoutStructure(config) {
  const cfg = normalizeLayoutConfig(config, config?.mode);
  if (cfg.gizmoDockPosition !== 'left') return false;
  for (const cid of LAYOUT_CONTAINERS) {
    const actual = cfg.containers[cid];
    const expected = DEFAULT_LAYOUT_CONTAINERS[cid];
    if (actual.length !== expected.length) return false;
    for (let i = 0; i < expected.length; i++) {
      if (actual[i] !== expected[i]) return false;
    }
  }
  return true;
}
