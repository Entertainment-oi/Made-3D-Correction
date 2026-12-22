import { LAYOUT_DOCK_POSITIONS } from '../layoutConfig.js';
import { getLogicalPointInContainer, measureLogicalRect } from './constants.js';

export function resolveSnapZoneAtPoint(workspace, e, allowedAnchors = LAYOUT_DOCK_POSITIONS) {
    const wsRect = workspace ? measureLogicalRect(workspace) : null;
    if (!wsRect) return allowedAnchors[0] || 'bottom-center';
    const pt = getLogicalPointInContainer(workspace, e);
    const rx = Math.max(0, Math.min(1, pt.x / Math.max(1, wsRect.width)));
    const ry = Math.max(0, Math.min(1, pt.y / Math.max(1, wsRect.height)));

    let candidate = 'bottom-center';
    if (ry < 0.28) {
      candidate = rx < 0.34 ? 'top-left' : rx > 0.66 ? 'top-right' : 'top-center';
    } else if (ry > 0.66) {
      candidate = rx < 0.34 ? 'bottom-left' : rx > 0.66 ? 'bottom-right' : 'bottom-center';
    } else if (allowedAnchors.includes('left') || allowedAnchors.includes('right')) {
      candidate = rx < 0.5 ? 'left' : 'right';
    } else {
      const row = ry < 0.5 ? 'top' : 'bottom';
      candidate = rx < 0.34 ? `${row}-left` : rx > 0.66 ? `${row}-right` : `${row}-center`;
    }

    if (!allowedAnchors.includes(candidate)) {
      const row = candidate.startsWith('top-') ? 'top' : 'bottom';
      return `${row}-center`;
    }
    return candidate;
  }

