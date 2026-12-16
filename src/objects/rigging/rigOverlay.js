import { pointSegment2D } from '../../core/raycast.js';
import {
  _vB,
  _vC,
  _vD,
  clamp,
  getBoneTipWorld,
  hasChildBone,
  isNodeChainVisible,
  projectPoint,
  projectSegment,
} from './rigMath.js';
import { isIkBone, getIkBoneColor } from './ikSolver.js';

export function getScreenEndpoints(bones, camera, W, H) {
  const endpoints = [];
  const p = { x: 0, y: 0, w: 0 };
  if (!bones || !bones.length || !camera) return endpoints;
  for (const b of bones) {
    if (!b || !isNodeChainVisible(b)) continue;
    b.updateWorldMatrix(true, false);
    const headPos = _vB.setFromMatrixPosition(b.matrixWorld);
    projectPoint(headPos, camera, W, H, p);
    const parentIsBone = Boolean(b.parent && b.parent.isBone);
    const isLeaf = !hasChildBone(b);
    if (p.w > 0.01) {
      endpoints.push({
        bone: b,
        attach: 'head',
        displayBone: b,
        x: p.x,
        y: p.y,
        isTip: isLeaf,
        isRootHead: !parentIsBone,
        isTail: false,
      });
    }
    if (isLeaf && b.length > 1e-5 && !isIkBone(b)) {
      const tailPos = getBoneTipWorld(b, 'tail', _vB);
      projectPoint(tailPos, camera, W, H, p);
      if (p.w > 0.01) {
        endpoints.push({
          bone: b,
          attach: 'tail',
          displayBone: b,
          x: p.x,
          y: p.y,
          isTip: true,
          isRootHead: false,
          isTail: true,
        });
      }
    }
  }
  return endpoints;
}

export function pickEndpoint2D(localX, localY, W, H, camera, bones, { touch = false } = {}) {
  if (!camera || !bones || !bones.length) return null;
  const endpoints = getScreenEndpoints(bones, camera, W, H);
  const tol = touch ? 22 : 13;

  let best = null;
  let bestScore = Infinity;
  for (const ep of endpoints) {
    const d = Math.hypot(localX - ep.x, localY - ep.y);
    if (d > tol) continue;
    const score = d - (ep.isTip ? 2.5 : 0);
    if (score < bestScore) {
      bestScore = score;
      best = ep;
    }
  }
  return best;
}

export function pickBoneSegment2D(localX, localY, W, H, camera, bones, { touch = false } = {}) {
  if (!camera || !bones || !bones.length) return null;
  const boneSet = new Set(bones);
  const tol = touch ? 18 : 11;
  const pA = { x: 0, y: 0, w: 0 };
  const pB = { x: 0, y: 0, w: 0 };

  let bestBone = null;
  let bestDist = Infinity;

  for (const b of bones) {
    if (!b || !isNodeChainVisible(b)) continue;
    b.updateWorldMatrix(true, false);
    const hb = _vC.setFromMatrixPosition(b.matrixWorld);

    if (b.parent && b.parent.isBone && boneSet.has(b.parent) && isNodeChainVisible(b.parent) && !(isIkBone(b) && isIkBone(b.parent))) {
      b.parent.updateWorldMatrix(true, false);
      const hp = _vD.setFromMatrixPosition(b.parent.matrixWorld);
      if (projectSegment(hp.x, hp.y, hp.z, hb.x, hb.y, hb.z, camera, W, H, pA, pB)) {
        const { d } = pointSegment2D(localX, localY, pA.x, pA.y, pB.x, pB.y);
        if (d <= tol && d < bestDist) {
          bestDist = d;
          bestBone = b.parent;
        }
      }
    }

    if (!hasChildBone(b) && b.length > 1e-5 && !isIkBone(b)) {
      const tb = getBoneTipWorld(b, 'tail', _vD);
      if (projectSegment(hb.x, hb.y, hb.z, tb.x, tb.y, tb.z, camera, W, H, pA, pB)) {
        const { d } = pointSegment2D(localX, localY, pA.x, pA.y, pB.x, pB.y);
        if (d <= tol && d < bestDist) {
          bestDist = d;
          bestBone = b;
        }
      }
    }
  }
  return bestBone;
}

function projectBrushLoop(c, camera, W, H, center, ux, uy, uz, vx, vy, vz, radius, steps = 32) {
  const p = { x: 0, y: 0, w: 0 };
  c.beginPath();
  let started = false;
  for (let i = 0; i <= steps; i++) {
    const th = (i / steps) * Math.PI * 2;
    const cs = Math.cos(th) * radius;
    const sn = Math.sin(th) * radius;
    _vC.set(
      center.x + ux * cs + vx * sn,
      center.y + uy * cs + vy * sn,
      center.z + uz * cs + vz * sn
    );
    projectPoint(_vC, camera, W, H, p);
    if (p.w <= 0.01) continue;
    if (!started) {
      c.moveTo(p.x, p.y);
      started = true;
    } else {
      c.lineTo(p.x, p.y);
    }
  }
  if (started) c.closePath();
  return started;
}

function getWeightCursorColor(mode) {
  return mode === 'erase'
    ? 'rgba(248, 113, 113, 0.96)'
    : mode === 'smooth'
    ? 'rgba(56, 189, 248, 0.96)'
    : mode === 'fill'
    ? 'rgba(52, 211, 153, 0.96)'
    : mode === 'eyedropper'
    ? 'rgba(192, 132, 252, 0.96)'
    : 'rgba(250, 204, 21, 0.96)';
}

export function drawBrushCircle2D(c, camera, W, H, center, normal, radius, modeOrErase = false, opts = {}) {
  let ax = 1, ay = 0, az = 0;
  if (Math.abs(normal.x) > 0.85) {
    ax = 0; ay = 1; az = 0;
  }
  let ux = ay * normal.z - az * normal.y;
  let uy = az * normal.x - ax * normal.z;
  let uz = ax * normal.y - ay * normal.x;
  const ul = Math.hypot(ux, uy, uz) || 1;
  ux /= ul; uy /= ul; uz /= ul;
  const vx = normal.y * uz - normal.z * uy;
  const vy = normal.z * ux - normal.x * uz;
  const vz = normal.x * uy - normal.y * ux;

  const mode = typeof modeOrErase === 'string' ? modeOrErase : (modeOrErase ? 'erase' : 'paint');
  const strokeCol = getWeightCursorColor(mode);
  const isDashed = Boolean(opts.dashed || mode === 'erase' || mode === 'fill');

  c.save();
  if (isDashed) c.setLineDash([5, 4]);
  if (projectBrushLoop(c, camera, W, H, center, ux, uy, uz, vx, vy, vz, radius, 40)) {
    c.lineWidth = opts.dashed ? 2.6 : 3.4;
    c.strokeStyle = 'rgba(8, 10, 16, 0.78)';
    c.stroke();

    c.lineWidth = opts.dashed ? 1.5 : 2.0;
    c.strokeStyle = strokeCol;
    c.stroke();
  }

  if (!opts.dashed && mode !== 'eyedropper') {
    const strength = clamp(Number(opts.strength ?? 0.2), 0, 1);
    const innerR = radius * clamp(0.16 + 0.68 * strength, 0.14, 0.88);
    c.setLineDash([]);
    if (projectBrushLoop(c, camera, W, H, center, ux, uy, uz, vx, vy, vz, innerR, 30)) {
      c.lineWidth = 1.1;
      c.globalAlpha = 0.52;
      c.strokeStyle = '#ffffff';
      c.stroke();
    }
  }

  const centerP = { x: 0, y: 0, w: 0 };
  projectPoint(center, camera, W, H, centerP);
  if (centerP.w > 0.01) {
    c.setLineDash([]);
    c.globalAlpha = opts.dashed ? 0.65 : 0.96;
    c.beginPath();
    c.arc(centerP.x, centerP.y, opts.dashed ? 2.6 : 3.4, 0, Math.PI * 2);
    c.fillStyle = 'rgba(8, 10, 16, 0.72)';
    c.fill();

    c.beginPath();
    c.arc(centerP.x, centerP.y, opts.dashed ? 1.8 : 2.2, 0, Math.PI * 2);
    c.fillStyle = strokeCol;
    c.fill();
  }
  c.restore();
}

export function drawBoneDiamond(c, ax, ay, bx, by, active) {
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy);
  const strokeCol = active ? '#ffaa40' : '#5eead4';
  const fillCol = active ? 'rgba(255, 170, 64, 0.28)' : 'rgba(94, 234, 212, 0.18)';

  if (len >= 10) {
    const ux = dx / len;
    const uy = dy / len;
    const nx = -uy;
    const ny = ux;
    const k = clamp(len * 0.08, 2.5, active ? 5.6 : 4.2);
    const mx = ax + dx * 0.22;
    const my = ay + dy * 0.22;

    c.beginPath();
    c.moveTo(ax, ay);
    c.lineTo(mx + nx * k, my + ny * k);
    c.lineTo(bx, by);
    c.lineTo(mx - nx * k, my - ny * k);
    c.closePath();
    c.fillStyle = fillCol;
    c.fill();
    c.lineWidth = active ? 3.8 : 3.0;
    c.strokeStyle = 'rgba(10, 14, 20, 0.75)';
    c.stroke();
    c.lineWidth = active ? 2.1 : 1.5;
    c.strokeStyle = strokeCol;
    c.stroke();
  } else {
    c.beginPath();
    c.moveTo(ax, ay);
    c.lineTo(bx, by);
    c.lineWidth = 3.2;
    c.strokeStyle = 'rgba(10, 14, 20, 0.75)';
    c.stroke();
    c.lineWidth = 1.6;
    c.strokeStyle = strokeCol;
    c.stroke();
  }
}

export function drawRigOverlay(rigger, c, camera, W, H, bones = []) {
  if (!rigger.enabled || !camera || !(rigger.boneTool || rigger.weightPaint)) return false;

  if (bones && bones.length) {
    const boneSet = new Set(bones);
    const pA = { x: 0, y: 0, w: 0 };
    const pB = { x: 0, y: 0, w: 0 };
    const diaNormal = [];
    const diaActive = [];
    const linNormal = [];
    const linActive = [];
    const ikGuideSegs = [];

    c.save();
    c.lineCap = 'round';
    c.lineJoin = 'round';

    for (let i = 0; i < bones.length; i++) {
      const b = bones[i];
      if (!b || !isNodeChainVisible(b)) continue;
      b.updateWorldMatrix(true, false);
      const hb = _vC.setFromMatrixPosition(b.matrixWorld);

      if (b.parent && b.parent.isBone && boneSet.has(b.parent) && isNodeChainVisible(b.parent)) {
        b.parent.updateWorldMatrix(true, false);
        const hp = _vD.setFromMatrixPosition(b.parent.matrixWorld);
        if (projectSegment(hp.x, hp.y, hp.z, hb.x, hb.y, hb.z, camera, W, H, pA, pB)) {
          const isSel = rigger.weightPaint
            ? rigger.selectedBone === b.parent || rigger.selectedBone === b
            : rigger.activeTipBone === b.parent || rigger.selectedBone === b.parent;
          const dx = pB.x - pA.x, dy = pB.y - pA.y;
          const len = Math.hypot(dx, dy);
          const seg = { ax: pA.x, ay: pA.y, bx: pB.x, by: pB.y, dx, dy, len, active: isSel, col: getIkBoneColor(b) || '#38bdf8' };
          if (isIkBone(b) && isIkBone(b.parent)) {
            ikGuideSegs.push(seg);
          } else {
            if (len >= 10) (isSel ? diaActive : diaNormal).push(seg);
            else (isSel ? linActive : linNormal).push(seg);
          }
        }
      }

      if (!hasChildBone(b) && b.length > 1e-5 && !isIkBone(b)) {
        const tb = getBoneTipWorld(b, 'tail', _vD);
        if (projectSegment(hb.x, hb.y, hb.z, tb.x, tb.y, tb.z, camera, W, H, pA, pB)) {
          const isSel = rigger.weightPaint
            ? rigger.selectedBone === b
            : rigger.activeTipBone === b || rigger.selectedBone === b;
          const dx = pB.x - pA.x, dy = pB.y - pA.y;
          const len = Math.hypot(dx, dy);
          const seg = { ax: pA.x, ay: pA.y, bx: pB.x, by: pB.y, dx, dy, len };
          if (len >= 10) (isSel ? diaActive : diaNormal).push(seg);
          else (isSel ? linActive : linNormal).push(seg);
        }
      }
    }

    if (ikGuideSegs.length) {
      for (let i = 0; i < ikGuideSegs.length; i++) {
        const s = ikGuideSegs[i];
        c.beginPath();
        c.moveTo(s.ax, s.ay);
        c.lineTo(s.bx, s.by);
        c.lineWidth = s.active ? 3.4 : 2.6;
        c.strokeStyle = 'rgba(10, 14, 20, 0.72)';
        c.stroke();
        c.lineWidth = s.active ? 2.0 : 1.35;
        c.strokeStyle = s.active ? '#ffaa40' : s.col;
        c.stroke();
      }
    }

    const drawDiaBatch = (list, active) => {
      if (!list.length) return;
      c.beginPath();
      const maxK = active ? 5.6 : 4.2;
      for (let i = 0; i < list.length; i++) {
        const s = list[i];
        const nx = -s.dy / s.len, ny = s.dx / s.len;
        const k = clamp(s.len * 0.08, 2.5, maxK);
        const mx = s.ax + s.dx * 0.22, my = s.ay + s.dy * 0.22;
        c.moveTo(s.ax, s.ay);
        c.lineTo(mx + nx * k, my + ny * k);
        c.lineTo(s.bx, s.by);
        c.lineTo(mx - nx * k, my - ny * k);
        c.closePath();
      }
      c.fillStyle = active ? 'rgba(255, 170, 64, 0.28)' : 'rgba(94, 234, 212, 0.18)';
      c.fill();
      c.lineWidth = active ? 3.8 : 3.0;
      c.strokeStyle = 'rgba(10, 14, 20, 0.75)';
      c.stroke();
      c.lineWidth = active ? 2.1 : 1.5;
      c.strokeStyle = active ? '#ffaa40' : '#5eead4';
      c.stroke();
    };
    const drawLinBatch = (list, active) => {
      if (!list.length) return;
      c.beginPath();
      for (let i = 0; i < list.length; i++) {
        const s = list[i];
        c.moveTo(s.ax, s.ay);
        c.lineTo(s.bx, s.by);
      }
      c.lineWidth = 3.2;
      c.strokeStyle = 'rgba(10, 14, 20, 0.75)';
      c.stroke();
      c.lineWidth = 1.6;
      c.strokeStyle = active ? '#ffaa40' : '#5eead4';
      c.stroke();
    };

    c.save();
    if (rigger.weightPaint) {
      c.globalAlpha = rigger.isPainting ? 0.2 : 0.45;
    }
    drawDiaBatch(diaNormal, false);
    drawLinBatch(linNormal, false);
    if (rigger.weightPaint) {
      c.globalAlpha = rigger.isPainting ? 0.48 : 0.88;
    }
    drawDiaBatch(diaActive, true);
    drawLinBatch(linActive, true);

    const endpoints = getScreenEndpoints(bones, camera, W, H);
    const epBase = [], epTips = [], epIk = new Map(), epSelected = [];
    for (let i = 0; i < endpoints.length; i++) {
      const ep = endpoints[i];
      const isSelectedTip =
        rigger.boneTool &&
        rigger.activeTipBone === ep.bone &&
        (!ep.isTail || rigger.activeTipAttach === 'tail');
      const isSelectedWeight =
        rigger.weightPaint &&
        rigger.selectedBone === ep.displayBone;
      const ikHex = getIkBoneColor(ep.bone);
      if (isSelectedTip || isSelectedWeight) {
        epSelected.push({ ep, isSelectedTip, ikHex });
      } else if (ikHex) {
        let arr = epIk.get(ikHex);
        if (!arr) { arr = []; epIk.set(ikHex, arr); }
        arr.push(ep);
      } else if (ep.isTip) {
        epTips.push(ep);
      } else {
        epBase.push(ep);
      }
    }
    const drawCircleBatch = (list, radius, fillCol) => {
      if (!list.length) return;
      c.beginPath();
      for (let i = 0; i < list.length; i++) {
        const ep = list[i];
        c.moveTo(ep.x + radius, ep.y);
        c.arc(ep.x, ep.y, radius, 0, Math.PI * 2);
      }
      c.fillStyle = fillCol;
      c.strokeStyle = 'rgba(10, 14, 20, 0.9)';
      c.lineWidth = 1.6;
      c.fill();
      c.stroke();
    };
    if (rigger.weightPaint) {
      c.globalAlpha = rigger.isPainting ? 0.22 : 0.5;
    }
    const jointR = rigger.weightPaint ? 3.2 : 4.2;
    const tipR = rigger.weightPaint ? 3.6 : 4.6;
    drawCircleBatch(epBase, jointR, '#38bdf8');
    drawCircleBatch(epTips, tipR, '#5eead4');
    for (const [ikHex, list] of epIk) drawCircleBatch(list, rigger.weightPaint ? 4.0 : 5.2, ikHex);
    if (rigger.weightPaint) {
      c.globalAlpha = rigger.isPainting ? 0.55 : 0.92;
    }
    for (let i = 0; i < epSelected.length; i++) {
      const { ep, isSelectedTip, ikHex } = epSelected[i];
      const r = isSelectedTip ? 6.5 : ikHex ? (rigger.weightPaint ? 4.6 : 5.2) : ep.isTip ? tipR : jointR;
      c.beginPath();
      c.arc(ep.x, ep.y, r, 0, Math.PI * 2);
      c.fillStyle = ikHex || '#ffaa40';
      c.strokeStyle = 'rgba(10, 14, 20, 0.9)';
      c.lineWidth = 1.6;
      c.fill();
      c.stroke();
      c.beginPath();
      c.arc(ep.x, ep.y, rigger.weightPaint ? 8.5 : 10, 0, Math.PI * 2);
      c.strokeStyle = 'rgba(255, 170, 64, 0.85)';
      c.lineWidth = 1.4;
      c.stroke();
    }
    c.restore();
    c.restore();
  }

  if (rigger.weightPaint && rigger.hover && rigger.hover.point && rigger.hover.normal) {
    drawBrushCircle2D(c, camera, W, H, rigger.hover.point, rigger.hover.normal, rigger.brushSize, rigger.weightBrushMode, {
      strength: rigger.brushStrength,
    });
    if (rigger.mirror && rigger.hover.mirrorPoint && rigger.hover.mirrorNormal && rigger.weightBrushMode !== 'eyedropper') {
      drawBrushCircle2D(c, camera, W, H, rigger.hover.mirrorPoint, rigger.hover.mirrorNormal, rigger.brushSize, rigger.weightBrushMode, {
        strength: rigger.brushStrength,
        dashed: true,
      });
    }
    if (Number.isFinite(rigger.hover.weight)) {
      const cp = { x: 0, y: 0, w: 0 };
      projectPoint(rigger.hover.point, camera, W, H, cp);
      if (cp.w > 0.01 && cp.x >= 0 && cp.x <= W && cp.y >= 0 && cp.y <= H) {
        const pct = Math.round(clamp(rigger.hover.weight, 0, 1) * 100);
        const label = `${pct}%`;
        const col = getWeightCursorColor(rigger.weightBrushMode);
        const tx = clamp(cp.x + 14, 18, Math.max(18, W - 44));
        const ty = clamp(cp.y - 16, 18, Math.max(18, H - 10));
        c.save();
        c.font = '600 11px "JetBrains Mono", ui-monospace, monospace';
        c.textBaseline = 'middle';
        c.lineJoin = 'round';
        c.lineWidth = 3.5;
        c.strokeStyle = 'rgba(8, 10, 16, 0.88)';
        c.strokeText(label, tx, ty);
        c.fillStyle = col;
        c.fillText(label, tx, ty);
        c.restore();
      }
    }
  } else if (rigger.weightPaint && rigger._pointerScreen) {
    const pt = rigger._pointerScreen;
    if (Number.isFinite(pt.x) && Number.isFinite(pt.y) && pt.x >= 0 && pt.y >= 0 && pt.x <= W && pt.y <= H) {
      const col = getWeightCursorColor(rigger.weightBrushMode);
      const rPx = rigger.weightBrushMode === 'eyedropper'
        ? 10
        : Math.max(10, Math.min(64, rigger.brushSize * Math.min(W, H) * 0.08));
      c.save();
      c.setLineDash([4, 4]);
      c.strokeStyle = 'rgba(8, 10, 16, 0.72)';
      c.lineWidth = 3;
      c.beginPath();
      c.arc(pt.x, pt.y, rPx, 0, Math.PI * 2);
      c.stroke();

      c.strokeStyle = col;
      c.lineWidth = 1.75;
      c.globalAlpha = 0.85;
      c.beginPath();
      c.arc(pt.x, pt.y, rPx, 0, Math.PI * 2);
      c.stroke();

      c.setLineDash([]);
      c.fillStyle = col;
      c.beginPath();
      c.arc(pt.x, pt.y, 2.3, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }
  }
  return true;
}

export function renderRigOverlay(rigger, canvas, camera, bones, opts = {}) {
  if (!canvas || !camera || !rigger.enabled) return false;
  const refEl = opts.referenceElement || canvas;
  const cssW = Math.max(1, opts.width || refEl.clientWidth || canvas.clientWidth || 1);
  const cssH = Math.max(1, opts.height || refEl.clientHeight || canvas.clientHeight || 1);
  const dpr = Math.min((typeof window !== 'undefined' ? window.devicePixelRatio : 1) || 1, opts.maxDpr ?? 2);
  const pw = Math.round(cssW * dpr);
  const ph = Math.round(cssH * dpr);
  if (canvas.width !== pw || canvas.height !== ph) {
    canvas.width = pw;
    canvas.height = ph;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);
  drawRigOverlay(rigger, ctx, camera, cssW, cssH, bones);
  return true;
}
