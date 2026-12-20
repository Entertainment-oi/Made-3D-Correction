import { isCssLandscape90, isMobilePhoneDevice, getVisibleViewportSize } from '../../../src/core/viewportCoords.js';
import {
  LAYOUT_CONTAINERS,
  LAYOUT_ITEM_META,
  ALL_LAYOUT_ITEM_IDS,
  MODE_LAYOUT_BAR_META,
  ALL_MODE_BAR_IDS,
  MODE_LAYOUT_ITEM_META,
  ALL_MODE_ITEM_IDS,
} from './constants.js';
import {
  createDefaultItemStyle,
  createDefaultContainerStyle,
  createDefaultModeBarConfig,
  normalizeLayoutConfig,
  isBarCollapsible,
} from './model.js';

export function getEffectiveStudioLayoutMode() {
  if (!isMobilePhoneDevice()) return 'horizontal';
  if (typeof window === 'undefined') return 'vertical';
  if (isCssLandscape90()) return 'horizontal';
  const vp = getVisibleViewportSize(window, typeof document !== 'undefined' ? document : null);
  const isLandscape =
    vp.width > 0 && vp.height > 0 ? !vp.isPortrait : window.innerWidth > window.innerHeight;
  return isLandscape ? 'horizontal' : 'vertical';
}

export function ensureLayoutIdsOnDom(doc = typeof document !== 'undefined' ? document : null) {
  if (!doc) return;
  const dock = doc.getElementById('bottom-dock');
  if (dock) {
    const map = {
      select: 'dock-mode-select',
      translate: 'dock-mode-translate',
      rotate: 'dock-mode-rotate',
      scale: 'dock-mode-scale',
    };
    dock.querySelectorAll('.seg-btn[data-mode]').forEach((btn) => {
      const mode = btn.dataset?.mode;
      if (mode && map[mode] && !btn.dataset.layoutId) {
        btn.dataset.layoutId = map[mode];
      }
    });
  }
  for (const id of ALL_LAYOUT_ITEM_IDS) {
    if (id.startsWith('dock-mode-')) continue;
    const el = doc.getElementById(id);
    if (el && !el.dataset.layoutId) {
      el.dataset.layoutId = id;
    }
  }
}

export function getLayoutItemElement(itemId, doc = typeof document !== 'undefined' ? document : null) {
  if (!doc || !itemId) return null;
  return (
    doc.querySelector(`[data-layout-id="${itemId}"]`) ||
    doc.getElementById(itemId) ||
    null
  );
}

export function applyLayoutConfigToDom(
  config,
  doc = typeof document !== 'undefined' ? document : null,
  { unifyHorizontalUndoRedo = true, unifyMobileLandscapeUndoRedo = true, isLayoutEditor = false } = {}
) {
  if (!doc) return normalizeLayoutConfig(config);
  ensureLayoutIdsOnDom(doc);
  const cfg = normalizeLayoutConfig(config, config?.mode);

  const topbarLeft = doc.getElementById('topbar-left') || doc.querySelector('.topbar-left');
  const topbarRight = doc.getElementById('topbar-right') || doc.querySelector('.topbar-right');
  const bottomDock = doc.getElementById('bottom-dock');
  const undoRedoBar = doc.getElementById('undo-redo-bar');
  const dockUndoSep = doc.getElementById('dock-undo-sep');

  const containerMap = {
    'topbar-left': topbarLeft,
    'topbar-right': topbarRight,
    'bottom-dock': bottomDock,
    'undo-redo-bar': undoRedoBar,
  };

  // Ensure undoRedoBar sits directly in workspace (not nested inside bottomDock) before arranging
  if (
    undoRedoBar &&
    bottomDock &&
    undoRedoBar.parentElement === bottomDock &&
    bottomDock.parentElement
  ) {
    bottomDock.parentElement.insertBefore(undoRedoBar, bottomDock);
  }
  if (dockUndoSep) dockUndoSep.hidden = true;

  if (bottomDock) {
    bottomDock.dataset.dockPos = cfg.gizmoDockPosition;
    bottomDock.querySelectorAll(':scope > .dock-group, :scope > .dock-sep').forEach((el) => {
      el.hidden = true;
    });
  }

  const isHorizontalLayout = cfg.mode === 'horizontal';

  const shouldUnifyUndo =
    unifyHorizontalUndoRedo &&
    unifyMobileLandscapeUndoRedo &&
    isHorizontalLayout;

  const isDockVertical =
    cfg.gizmoDockPosition === 'left' || cfg.gizmoDockPosition === 'right';

  const dockBarScale = cfg.containerStyles?.['bottom-dock']?.scale ?? 1;

  for (const cid of LAYOUT_CONTAINERS) {
    const container = containerMap[cid];
    if (!container) continue;
    const isTopbar = cid === 'topbar-left' || cid === 'topbar-right';
    const anchorSep = cid === 'bottom-dock' ? dockUndoSep : null;
    const rawBarScale = cfg.containerStyles?.[cid]?.scale ?? 1;
    const effectiveBarScale =
      cid === 'undo-redo-bar' && shouldUnifyUndo && rawBarScale === 1
        ? dockBarScale
        : rawBarScale;
    const isVerticalBar =
      (cid === 'bottom-dock' && isDockVertical) ||
      (cid === 'undo-redo-bar' && shouldUnifyUndo && isDockVertical);

    container.style?.setProperty('--le-bar-scale', String(effectiveBarScale));
    if (container.dataset) {
      container.dataset.leOrientation = isVerticalBar ? 'vertical' : 'horizontal';
    }

    for (const itemId of cfg.containers[cid]) {
      const el = getLayoutItemElement(itemId, doc);
      if (!el) continue;

      el.classList.toggle('is-in-topbar', isTopbar);
      el.classList.toggle('is-in-dock', !isTopbar);
      el.dataset.layoutContainer = cid;

      const itemCfg = cfg.items[itemId] || createDefaultItemStyle();
      el.style?.setProperty('--le-scale', String(itemCfg.scale));
      el.style?.setProperty('--le-btn-len', String(itemCfg.length ?? 1));
      el.style?.setProperty('--le-opacity', String(itemCfg.opacity));
      el.dataset.leAxis = isVerticalBar ? 'vertical' : 'horizontal';
      el.dataset.leLabel = itemCfg.labelMode;
      el.dataset.leHidden = itemCfg.hidden ? 'true' : 'false';

      if (typeof doc.createElement === 'function' && typeof el.querySelector === 'function') {
        const nativeLabel = el.querySelector(
          '.dock-label:not(.le-auto-label), .projects-nav-label, :scope > span:not(.chev-icon):not(.le-auto-label)'
        );
        const existingAuto = el.querySelector(':scope > .le-auto-label');
        if (!nativeLabel) {
          if (itemCfg.labelMode === 'show') {
            if (!existingAuto) {
              const span = doc.createElement('span');
              span.className = 'dock-label le-auto-label';
              span.textContent = LAYOUT_ITEM_META[itemId]?.label || itemId;
              el.appendChild(span);
            } else {
              existingAuto.textContent = LAYOUT_ITEM_META[itemId]?.label || itemId;
              existingAuto.hidden = false;
            }
          } else if (existingAuto) {
            existingAuto.remove();
          }
        }
      }

      if (anchorSep && anchorSep.parentElement === container) {
        container.insertBefore(el, anchorSep);
      } else {
        container.appendChild(el);
      }
    }
  }

  // Deshacer/Rehacer viven dentro de la barra vertical del gizmo.
  if (isDockVertical && undoRedoBar && bottomDock?.appendChild) {
    queueMicrotask(() => {
      undoRedoBar.classList.remove('is-top-left');
      bottomDock.appendChild(undoRedoBar);
    });
  }

  queueMicrotask(() => {
    const plus = doc.getElementById?.('btn-nav-add');
    if (plus) doc.getElementById('btn-nav-scene')?.after(plus);
  });

  const undoCount = cfg.containers['undo-redo-bar'].filter((id) => {
    const el = getLayoutItemElement(id, doc);
    return el && el.dataset.leHidden !== 'true';
  }).length;

  const visibleDockItems = cfg.containers['bottom-dock'].filter((id) => {
    const el = getLayoutItemElement(id, doc);
    return el && el.dataset.leHidden !== 'true';
  }).length;

  const editorUndoCount = isLayoutEditor
    ? cfg.containers['undo-redo-bar'].filter((id) => Boolean(getLayoutItemElement(id, doc))).length
    : undoCount;

  const editorDockCount = isLayoutEditor
    ? cfg.containers['bottom-dock'].filter((id) => Boolean(getLayoutItemElement(id, doc))).length
    : visibleDockItems;

  if (undoRedoBar && bottomDock) {
    if (shouldUnifyUndo && (isLayoutEditor || undoCount > 0)) {
      if (dockUndoSep) {
        dockUndoSep.hidden = editorDockCount === 0 || editorUndoCount === 0;
      }
      bottomDock.appendChild(undoRedoBar);
      undoRedoBar.classList.remove('is-empty');
    } else {
      undoRedoBar.classList.toggle('is-empty', !isLayoutEditor && undoCount === 0);
    }
  }

  if (bottomDock) {
    const hasUnifiedUndo = Boolean(undoRedoBar && shouldUnifyUndo && undoCount > 0);
    bottomDock.classList.toggle('is-dock-empty', !isLayoutEditor && visibleDockItems === 0 && !hasUnifiedUndo);
    const dockStyle = cfg.containerStyles?.['bottom-dock'] || createDefaultContainerStyle();
    syncCollapsibleBarDom(
      bottomDock,
      {
        barId: 'bottom-dock',
        shortLabel: 'Gizmo',
        collapsible: isBarCollapsible('bottom-dock', cfg),
        defaultCollapsed: Boolean(dockStyle.collapsed),
        isRightSide: String(cfg.gizmoDockPosition || '').endsWith('-right') || cfg.gizmoDockPosition === 'right',
        isVertical: isDockVertical,
        isTimeline: false,
      },
      doc
    );
  }

  applyModeLayoutsToDom(cfg, doc, { isLayoutEditor });

  return cfg;
}

function syncCollapsibleBarDom(
  barEl,
  { barId, shortLabel, collapsible, defaultCollapsed, isRightSide, isVertical, isTimeline },
  doc
) {
  if (!barEl) return;
  const canQuery = typeof barEl.querySelector === 'function';
  const canCreate = typeof doc?.createElement === 'function';
  let btn = canQuery
    ? barEl.querySelector(':scope > .le-bar-collapse-btn, .anim-tl-right > .le-bar-collapse-btn')
    : null;

  if (!collapsible) {
    if (btn && typeof btn.remove === 'function') btn.remove();
    if (barEl.dataset) {
      delete barEl.dataset.leCollapsible;
      delete barEl.dataset.leCollapsed;
      delete barEl.dataset.leDefaultCollapsed;
    }
    barEl.classList?.remove('is-bar-collapsed');
    return;
  }

  if (barEl.dataset) {
    barEl.dataset.leCollapsible = 'true';
    const defStr = defaultCollapsed ? 'true' : 'false';
    if (
      barEl.dataset.leDefaultCollapsed !== defStr ||
      barEl.dataset.leCollapsed === undefined
    ) {
      barEl.dataset.leDefaultCollapsed = defStr;
      barEl.dataset.leCollapsed = defStr;
    }
  }
  const isCollapsed = barEl.dataset?.leCollapsed === 'true';
  barEl.classList?.toggle('is-bar-collapsed', isCollapsed);

  if (!canCreate || !canQuery) return;

  if (!btn) {
    btn = doc.createElement('button');
    btn.type = 'button';
    btn.className = 'le-bar-collapse-btn';
    btn.innerHTML =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M6 9l6 6 6-6"/>' +
      '</svg>' +
      '<span class="le-bar-collapse-label"></span>';
  }
  if (btn.dataset) {
    btn.dataset.leCollapseTarget = barId;
  }
  const labelSpan = typeof btn.querySelector === 'function' ? btn.querySelector('.le-bar-collapse-label') : null;
  if (labelSpan) labelSpan.textContent = shortLabel || 'Menú';

  const actionText = isCollapsed ? `Expandir ${shortLabel || 'menú'}` : `Contraer ${shortLabel || 'menú'}`;
  btn.setAttribute?.('aria-expanded', isCollapsed ? 'false' : 'true');
  btn.title = actionText;
  btn.setAttribute?.('aria-label', actionText);

  if (isTimeline) {
    const rightZone = barEl.querySelector('.anim-tl-header .anim-tl-right');
    if (rightZone && typeof rightZone.appendChild === 'function') {
      if (btn.parentElement !== rightZone || rightZone.lastElementChild !== btn) {
        rightZone.appendChild(btn);
      }
    }
  } else if (isRightSide && !isVertical) {
    if (typeof barEl.appendChild === 'function') {
      barEl.appendChild(btn);
    }
  } else {
    const handle = barEl.querySelector(':scope > .le-dock-handle, :scope > .le-mode-bar-handle');
    const afterHandle = handle ? handle.nextElementSibling : barEl.firstElementChild;
    if (afterHandle && afterHandle !== btn && typeof barEl.insertBefore === 'function') {
      barEl.insertBefore(btn, afterHandle);
    } else if (!afterHandle && typeof barEl.appendChild === 'function') {
      barEl.appendChild(btn);
    }
  }

  if (btn.dataset && !btn.dataset.leCollapseBound && typeof btn.addEventListener === 'function') {
    btn.dataset.leCollapseBound = '1';
    btn.addEventListener('click', (e) => {
      e.preventDefault?.();
      e.stopPropagation?.();
      const nextCollapsed = barEl.dataset.leCollapsed !== 'true';
      barEl.dataset.leCollapsed = nextCollapsed ? 'true' : 'false';
      barEl.classList?.toggle('is-bar-collapsed', nextCollapsed);
      const nextText = nextCollapsed ? `Expandir ${shortLabel || 'menú'}` : `Contraer ${shortLabel || 'menú'}`;
      btn.setAttribute?.('aria-expanded', nextCollapsed ? 'false' : 'true');
      btn.title = nextText;
      btn.setAttribute?.('aria-label', nextText);
      if (nextCollapsed && typeof barEl.querySelectorAll === 'function') {
        barEl.querySelectorAll('.side-flyout, .cut-subbar, .tl-popover').forEach((pop) => {
          pop.hidden = true;
        });
      }
      if (!nextCollapsed && barId === 'anim-timeline' && typeof window !== 'undefined') {
        window.dispatchEvent(new Event('resize'));
      }
    });
  }
}

export function getModeBarElement(barId, doc = typeof document !== 'undefined' ? document : null) {
  if (!doc || !barId) return null;
  return (
    doc.querySelector?.(`[data-mode-bar-id="${barId}"]`) ||
    doc.getElementById?.(barId) ||
    null
  );
}

export function getModeItemElement(itemId, doc = typeof document !== 'undefined' ? document : null) {
  if (!doc || !itemId) return null;
  return (
    doc.querySelector?.(`[data-mode-item-id="${itemId}"]`) ||
    doc.getElementById?.(itemId) ||
    null
  );
}

export function getModeItemSlotElement(itemEl) {
  if (!itemEl) return null;
  if (typeof itemEl.closest === 'function') {
    const slot = itemEl.closest('.tool-slot, .tl-pop-anchor');
    if (slot) return slot;
  }
  return itemEl;
}

export function ensureModeLayoutIdsOnDom(doc = typeof document !== 'undefined' ? document : null) {
  if (!doc || typeof doc.querySelector !== 'function') return;

  for (const barId of ALL_MODE_BAR_IDS) {
    const barEl = doc.getElementById?.(barId);
    if (barEl && barEl.dataset && !barEl.dataset.modeBarId) {
      barEl.dataset.modeBarId = barId;
    }
  }

  const tagSelector = (sel, itemId) => {
    const el = doc.querySelector(sel);
    if (el && el.dataset && !el.dataset.modeItemId) {
      el.dataset.modeItemId = itemId;
    }
  };

  const sculptBar = doc.getElementById?.('sculpt-brush-bar');
  sculptBar?.querySelectorAll?.('[data-sculpt-tool]')?.forEach((btn) => {
    const tool = btn.dataset?.sculptTool;
    if (tool && !btn.dataset.modeItemId) {
      btn.dataset.modeItemId = `sculpt-tool-${tool}`;
    }
  });

  const paintBar = doc.getElementById?.('paint-brush-bar');
  paintBar?.querySelectorAll?.('[data-paint-tool]')?.forEach((btn) => {
    const tool = btn.dataset?.paintTool;
    if (tool && !btn.dataset.modeItemId) {
      btn.dataset.modeItemId = `paint-tool-${tool}`;
    }
  });

  const editSelBar = doc.getElementById?.('edit-sel-bar');
  editSelBar?.querySelectorAll?.('[data-edit-sel]')?.forEach((btn) => {
    const sel = btn.dataset?.editSel;
    if (sel && !btn.dataset.modeItemId) {
      btn.dataset.modeItemId = `edit-sel-${sel}`;
    }
  });

  const tagSliderGroup = (inputId, itemId) => {
    const input = doc.getElementById?.(inputId);
    const group = typeof input?.closest === 'function' ? input.closest('.vslider-group') : null;
    if (group && group.dataset && !group.dataset.modeItemId) {
      group.dataset.modeItemId = itemId;
    }
  };

  tagSliderGroup('sculpt-radius', 'sculpt-param-radius');
  tagSliderGroup('sculpt-strength', 'sculpt-param-strength');
  tagSliderGroup('paint-radius', 'paint-param-radius');
  tagSliderGroup('paint-strength', 'paint-param-strength');
  tagSliderGroup('rig-brush-size', 'rig-param-size');
  tagSliderGroup('rig-brush-strength', 'rig-param-strength');

  for (const itemId of ALL_MODE_ITEM_IDS) {
    if (
      itemId.startsWith('sculpt-tool-') ||
      itemId.startsWith('paint-tool-') ||
      itemId.startsWith('edit-sel-') ||
      itemId.includes('-param-')
    ) {
      continue;
    }
    tagSelector(`#${itemId}`, itemId);
  }
}

export function applyModeLayoutsToDom(
  config,
  doc = typeof document !== 'undefined' ? document : null,
  { isLayoutEditor = false } = {}
) {
  if (!doc) return;
  ensureModeLayoutIdsOnDom(doc);
  const cfg = normalizeLayoutConfig(config, config?.mode);

  for (const barId of ALL_MODE_BAR_IDS) {
    const meta = MODE_LAYOUT_BAR_META[barId];
    const barEl = getModeBarElement(barId, doc);
    if (!barEl || !meta) continue;

    const barCfg = cfg.modeBars[barId] || createDefaultModeBarConfig(barId);
    const def = createDefaultModeBarConfig(barId);

    if (barEl.dataset) {
      barEl.dataset.modeBarId = barId;
      barEl.dataset.leBarHidden = barCfg.hidden ? 'true' : 'false';
    }

    barEl.style?.setProperty('--le-bar-scale', String(barCfg.scale));
    barEl.style?.setProperty('--le-bar-opacity', String(barCfg.opacity));
    barEl.style?.setProperty('--le-bar-ox', `${barCfg.offsetX}px`);
    barEl.style?.setProperty('--le-bar-oy', `${barCfg.offsetY}px`);

    const isDefaultPos =
      barCfg.anchor === def.anchor &&
      barCfg.orientation === def.orientation &&
      barCfg.offsetX === 0 &&
      barCfg.offsetY === 0;

    if (barEl.dataset) {
      // Las barras acopladas usan siempre las reglas de anclaje, también en su posición de fábrica.
      if (isDefaultPos && !meta.docked) {
        delete barEl.dataset.leBarPos;
        delete barEl.dataset.leBarOrient;
      } else {
        barEl.dataset.leBarPos = barCfg.anchor;
        // Los widgets (☰, textura UV) conservan su propio tamaño: solo necesitan el anclaje.
        if (meta.isWidget && meta.docked) delete barEl.dataset.leBarOrient;
        else barEl.dataset.leBarOrient = barCfg.orientation;
      }
      if (barCfg.scale !== 1) {
        barEl.dataset.leBarScaled = 'true';
      } else {
        delete barEl.dataset.leBarScaled;
      }
    }

    const isTimeline = Boolean(meta.isTimeline);
    const listTarget = isTimeline
      ? (typeof barEl.querySelector === 'function' ? barEl.querySelector('.anim-tl-controls-left') : null) || barEl
      : barEl;
    const tlSep = isTimeline && typeof listTarget.querySelector === 'function'
      ? listTarget.querySelector('.tl-sep')
      : null;

    const effectiveAxis = !isDefaultPos ? barCfg.orientation : meta.defaultOrient;
    const isVertAxis = effectiveAxis === 'vertical';

    for (const itemId of barCfg.items) {
      const itemEl = getModeItemElement(itemId, doc);
      if (!itemEl) continue;

      const itemCfg = cfg.modeItems[itemId] || createDefaultItemStyle();
      const itemMeta = MODE_LAYOUT_ITEM_META[itemId];
      const slotEl = getModeItemSlotElement(itemEl);

      itemEl.style?.setProperty('--le-scale', String(itemCfg.scale));
      itemEl.style?.setProperty('--le-btn-len', String(itemCfg.length ?? 1));
      itemEl.style?.setProperty('--le-opacity', String(itemCfg.opacity));

      if (itemEl.dataset) {
        itemEl.dataset.modeItemId = itemId;
        itemEl.dataset.leAxis = isVertAxis ? 'vertical' : 'horizontal';
        itemEl.dataset.leLabel = itemCfg.labelMode;
        itemEl.dataset.leHidden = itemCfg.hidden ? 'true' : 'false';
      }
      if (slotEl && slotEl !== itemEl && slotEl.dataset) {
        slotEl.dataset.leSlotHidden = itemCfg.hidden ? 'true' : 'false';
      }

      if (
        !itemMeta?.isSlider &&
        typeof doc.createElement === 'function' &&
        typeof itemEl.querySelector === 'function'
      ) {
        const nativeLabel = itemEl.querySelector(
          '.tool-mini-label, :scope > span:not(.le-auto-label):not(.brush-sub-corner):not(.paint-color-preview), .paint-uv-card-badge'
        );
        const existingAuto = itemEl.querySelector(':scope > .le-auto-label');
        if (!nativeLabel) {
          if (itemCfg.labelMode === 'show') {
            if (!existingAuto) {
              const span = doc.createElement('span');
              span.className = 'le-auto-label le-mode-auto-label';
              span.textContent = itemMeta?.label || itemId;
              itemEl.appendChild(span);
            } else {
              existingAuto.textContent = itemMeta?.label || itemId;
              existingAuto.hidden = false;
            }
          } else if (existingAuto) {
            existingAuto.remove();
          }
        }
      }

      if (itemMeta?.fixedOrder) continue;
      if (slotEl && typeof listTarget.appendChild === 'function') {
        listTarget.appendChild(slotEl);
      }
    }

    if (isTimeline && tlSep && typeof listTarget.insertBefore === 'function') {
      const zeroEl = getModeItemElement('btn-tl-zero', doc);
      const zeroSlot = getModeItemSlotElement(zeroEl);
      if (zeroSlot && zeroSlot.parentElement === listTarget && listTarget.firstElementChild !== zeroSlot) {
        listTarget.insertBefore(tlSep, zeroSlot);
        tlSep.hidden = false;
      } else {
        tlSep.hidden = true;
      }
    }

    if (isLayoutEditor && barEl.dataset && barCfg.hidden) {
      barEl.dataset.leBarEditorHidden = 'true';
    } else if (barEl.dataset) {
      delete barEl.dataset.leBarEditorHidden;
    }

    if (!meta.isWidget) {
      const anchor = barCfg.anchor || meta.defaultAnchor;
      syncCollapsibleBarDom(
        barEl,
        {
          barId,
          shortLabel: meta.shortLabel || meta.label,
          collapsible: isBarCollapsible(barId, cfg),
          defaultCollapsed: Boolean(barCfg.collapsed),
          isRightSide: anchor.endsWith('-right') || anchor === 'right',
          isVertical: isVertAxis,
          isTimeline,
        },
        doc
      );
    }
  }
}
