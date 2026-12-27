import { Vec3 } from '../math/Vec3.js';
import { evalFalloff, markDirtyWeld } from './sculptGeometry.js';

const _v1 = new Vec3();
const _tan = new Vec3();
const _bitan = new Vec3();
const _proj = new Vec3();

export const TOOL_COLORS = {
  draw: '#60a5fa',
  carve: '#f87171',
  clay: '#f59e0b',
  crease: '#fb7185',
  grab: '#fbbf24',
  smooth: '#34d399',
  inflate: '#a78bfa',
  deflate: '#c084fc',
  flatten: '#38bdf8',
  pinch: '#f472b6',
};

const FALLOFF_INNER_RATIO = {
  flat: 0.56,
  sphere: 0.46,
  smooth: 0.34,
  tip: 0.20,
};

function clampToSymmetryPlane(vx, vy, vz, ox, oy, oz, symAxis, symVal, onSymPlane) {
  if (symAxis < 0) return [vx, vy, vz];
  const eps = 1e-4;
  if (symAxis === 0) {
    if (onSymPlane && Math.abs(ox - symVal) <= eps) vx = symVal;
    else if (ox > symVal + eps && vx < symVal) vx = symVal;
    else if (ox < symVal - eps && vx > symVal) vx = symVal;
  } else if (symAxis === 1) {
    if (onSymPlane && Math.abs(oy - symVal) <= eps) vy = symVal;
    else if (oy > symVal + eps && vy < symVal) vy = symVal;
    else if (oy < symVal - eps && vy > symVal) vy = symVal;
  } else {
    if (onSymPlane && Math.abs(oz - symVal) <= eps) vz = symVal;
    else if (oz > symVal + eps && vz < symVal) vz = symVal;
    else if (oz < symVal - eps && vz > symVal) vz = symVal;
  }
  return [vx, vy, vz];
}

export function applySculptBrushAt(sculptor, geo, topo, tool, cx, cy, cz, lnx, lny, lnz, r, invert, isMirrorPass, symCenter = null, extra = null) {
  const pos = geo.attributes.position.array;
  const nor = geo.attributes.normal.array;
  const {
    W, weldOffsets, weldMembers, weldRep,
    adjOffsets, adjNeighbors, smoothBuf,
    activeWelds, activeWeights,
  } = topo;

  const r2 = r * r;
  const symAxis = sculptor._getSymmetryAxisIndex();
  const scx = symCenter?.x || 0;
  const scy = symCenter?.y || 0;
  const scz = symCenter?.z || 0;
  const symVal = symAxis === 0 ? scx : symAxis === 1 ? scy : symAxis === 2 ? scz : 0;
  const onSymPlane = Boolean(extra && extra.onSymPlane);
  const pxOther = symAxis === 0 ? 2 * scx - cx : cx;
  const pyOther = symAxis === 1 ? 2 * scy - cy : cy;
  const pzOther = symAxis === 2 ? 2 * scz - cz : cz;
  let activeCount = 0;

  let avgNx = 0, avgNy = 0, avgNz = 0;
  let avgPx = 0, avgPy = 0, avgPz = 0;
  let wSum = 0;

  for (let w = 0; w < W; w++) {
    const rep3 = weldRep ? weldRep[w] : weldMembers[weldOffsets[w]] * 3;
    const vx = pos[rep3];
    const dx = vx - cx;
    if (dx >= r || dx <= -r) continue;
    const vy = pos[rep3 + 1];
    const dy = vy - cy;
    if (dy >= r || dy <= -r) continue;
    const vz = pos[rep3 + 2];
    const dz = vz - cz;
    if (dz >= r || dz <= -r) continue;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 >= r2) continue;

    if (isMirrorPass && symAxis >= 0) {
      const mx = vx - pxOther;
      const my = vy - pyOther;
      const mz = vz - pzOther;
      const d2Other = mx * mx + my * my + mz * mz;
      if (d2Other < d2) continue;
    }

    const vnx = nor[rep3], vny = nor[rep3 + 1], vnz = nor[rep3 + 2];
    if (sculptor.frontFacesOnly && (vnx * lnx + vny * lny + vnz * lnz) <= -0.15) continue;

    const weight = evalFalloff(Math.sqrt(d2) / r, sculptor.falloff);
    if (weight <= 0) continue;

    activeWelds[activeCount] = w;
    activeWeights[activeCount] = weight;
    activeCount++;

    avgNx += vnx * weight; avgNy += vny * weight; avgNz += vnz * weight;
    avgPx += vx * weight; avgPy += vy * weight; avgPz += vz * weight;
    wSum += weight;
  }

  if (!activeCount || wSum <= 1e-8) return;

  const avgLen = Math.hypot(avgNx, avgNy, avgNz);
  if (avgLen > 1e-6) {
    avgNx /= avgLen; avgNy /= avgLen; avgNz /= avgLen;
  } else {
    avgNx = lnx; avgNy = lny; avgNz = lnz;
  }
  avgPx /= wSum; avgPy /= wSum; avgPz /= wSum;

  // Para Aplanar y Arcilla, estabiliza ligeramente el plano con la normal suavizada del trazo
  if (extra && extra.planeN && (tool === 'flatten' || tool === 'clay')) {
    const pBlend = tool === 'flatten' ? 0.52 : 0.25;
    let snx = avgNx * (1 - pBlend) + extra.planeN.x * pBlend;
    let sny = avgNy * (1 - pBlend) + extra.planeN.y * pBlend;
    let snz = avgNz * (1 - pBlend) + extra.planeN.z * pBlend;
    const sl = Math.hypot(snx, sny, snz);
    if (sl > 1e-6) {
      avgNx = snx / sl;
      avgNy = sny / sl;
      avgNz = snz / sl;
    }
  }

  // En el plano de simetría (sin pase espejo), evita desviar el eje de costura
  if (onSymPlane && symAxis >= 0) {
    if (symAxis === 0) avgNx = 0;
    else if (symAxis === 1) avgNy = 0;
    else avgNz = 0;
    const al = Math.hypot(avgNx, avgNy, avgNz);
    if (al > 1e-6) {
      avgNx /= al; avgNy /= al; avgNz /= al;
    }
  }

  const str = sculptor.strength;
  const sign = invert ? -1 : 1;

  if (tool === 'smooth') {
    // Suavizado Taubin (λ positivo + μ negativo suave) para preservar volumen y evitar encoger la malla
    const lambda = Math.min(0.82, str * 0.62);
    const mu = -0.38 * lambda;

    for (let i = 0; i < activeCount; i++) {
      const w = activeWelds[i];
      const weight = activeWeights[i];
      const aStart = adjOffsets[w], aEnd = adjOffsets[w + 1];
      const nbCount = aEnd - aStart;
      const rep3 = weldRep ? weldRep[w] : weldMembers[weldOffsets[w]] * 3;
      const vx = pos[rep3], vy = pos[rep3 + 1], vz = pos[rep3 + 2];
      const w3 = w * 3;
      if (!nbCount) {
        smoothBuf[w3] = vx; smoothBuf[w3 + 1] = vy; smoothBuf[w3 + 2] = vz;
        continue;
      }
      let sx = 0, sy = 0, sz = 0;
      for (let k = aStart; k < aEnd; k++) {
        const nb = adjNeighbors[k];
        const nb3 = weldRep ? weldRep[nb] : weldMembers[weldOffsets[nb]] * 3;
        sx += pos[nb3]; sy += pos[nb3 + 1]; sz += pos[nb3 + 2];
      }
      const invN = 1 / nbCount;
      const blend = lambda * weight;
      smoothBuf[w3] = vx + (sx * invN - vx) * blend;
      smoothBuf[w3 + 1] = vy + (sy * invN - vy) * blend;
      smoothBuf[w3 + 2] = vz + (sz * invN - vz) * blend;
    }

    for (let i = 0; i < activeCount; i++) {
      const w = activeWelds[i];
      const w3 = w * 3;
      const nx = smoothBuf[w3], ny = smoothBuf[w3 + 1], nz = smoothBuf[w3 + 2];
      const start = weldOffsets[w], end = weldOffsets[w + 1];
      for (let k = start; k < end; k++) {
        const m3 = weldMembers[k] * 3;
        pos[m3] = nx; pos[m3 + 1] = ny; pos[m3 + 2] = nz;
      }
    }

    // Paso de recuperación de volumen (solo en vértices con vecindad cerrada >= 3)
    for (let i = 0; i < activeCount; i++) {
      const w = activeWelds[i];
      const weight = activeWeights[i];
      const aStart = adjOffsets[w], aEnd = adjOffsets[w + 1];
      const nbCount = aEnd - aStart;
      const rep3 = weldRep ? weldRep[w] : weldMembers[weldOffsets[w]] * 3;
      const vx = pos[rep3], vy = pos[rep3 + 1], vz = pos[rep3 + 2];
      const w3 = w * 3;
      if (nbCount < 3) {
        smoothBuf[w3] = vx; smoothBuf[w3 + 1] = vy; smoothBuf[w3 + 2] = vz;
        continue;
      }
      let sx = 0, sy = 0, sz = 0;
      for (let k = aStart; k < aEnd; k++) {
        const nb = adjNeighbors[k];
        const nb3 = weldRep ? weldRep[nb] : weldMembers[weldOffsets[nb]] * 3;
        sx += pos[nb3]; sy += pos[nb3 + 1]; sz += pos[nb3 + 2];
      }
      const invN = 1 / nbCount;
      const blend = mu * weight;
      smoothBuf[w3] = vx + (sx * invN - vx) * blend;
      smoothBuf[w3 + 1] = vy + (sy * invN - vy) * blend;
      smoothBuf[w3 + 2] = vz + (sz * invN - vz) * blend;
    }

    for (let i = 0; i < activeCount; i++) {
      const w = activeWelds[i];
      const w3 = w * 3;
      let nx = smoothBuf[w3], ny = smoothBuf[w3 + 1], nz = smoothBuf[w3 + 2];
      if (onSymPlane && symAxis >= 0) {
        const rep3 = weldRep ? weldRep[w] : weldMembers[weldOffsets[w]] * 3;
        [nx, ny, nz] = clampToSymmetryPlane(nx, ny, nz, pos[rep3], pos[rep3 + 1], pos[rep3 + 2], symAxis, symVal, true);
      }
      const start = weldOffsets[w], end = weldOffsets[w + 1];
      for (let k = start; k < end; k++) {
        const m3 = weldMembers[k] * 3;
        pos[m3] = nx; pos[m3 + 1] = ny; pos[m3 + 2] = nz;
      }
      markDirtyWeld(topo, w);
    }
    return;
  }

  const baseAmp = r * str * 0.14;
  const maxClayStep = baseAmp * 1.15;
  for (let i = 0; i < activeCount; i++) {
    const w = activeWelds[i];
    const weight = activeWeights[i];
    const rep3 = weldRep ? weldRep[w] : weldMembers[weldOffsets[w]] * 3;
    const ox = pos[rep3], oy = pos[rep3 + 1], oz = pos[rep3 + 2];
    let vx = ox, vy = oy, vz = oz;
    let dx = 0, dy = 0, dz = 0;

    if (tool === 'draw') {
      const amt = sign * baseAmp * weight;
      dx = avgNx * amt; dy = avgNy * amt; dz = avgNz * amt;
    } else if (tool === 'carve') {
      const amt = -sign * baseAmp * 1.1 * weight;
      dx = avgNx * amt; dy = avgNy * amt; dz = avgNz * amt;
    } else if (tool === 'clay') {
      const proj = (vx - avgPx) * avgNx + (vy - avgPy) * avgNy + (vz - avgPz) * avgNz;
      let lift = sign * baseAmp - proj * 0.42 * str;
      if (lift > maxClayStep) lift = maxClayStep;
      else if (lift < -maxClayStep) lift = -maxClayStep;
      const amt = lift * weight;
      dx = avgNx * amt; dy = avgNy * amt; dz = avgNz * amt;
    } else if (tool === 'crease') {
      const indent = -sign * baseAmp * 0.95 * weight;
      const pull = sign * Math.min(0.45, str * 0.18) * weight;
      dx = avgNx * indent + (cx - vx) * pull;
      dy = avgNy * indent + (cy - vy) * pull;
      dz = avgNz * indent + (cz - vz) * pull;
    } else if (tool === 'inflate') {
      const vnx = nor[rep3], vny = nor[rep3 + 1], vnz = nor[rep3 + 2];
      const amt = sign * baseAmp * weight;
      dx = vnx * amt; dy = vny * amt; dz = vnz * amt;
    } else if (tool === 'deflate') {
      const vnx = nor[rep3], vny = nor[rep3 + 1], vnz = nor[rep3 + 2];
      const amt = -sign * baseAmp * weight;
      dx = vnx * amt; dy = vny * amt; dz = vnz * amt;
    } else if (tool === 'flatten') {
      const proj = (vx - avgPx) * avgNx + (vy - avgPy) * avgNy + (vz - avgPz) * avgNz;
      const amt = -proj * sign * Math.min(0.85, str * 0.58) * weight;
      dx = avgNx * amt; dy = avgNy * amt; dz = avgNz * amt;
    } else if (tool === 'pinch') {
      const pull = sign * Math.min(0.55, str * 0.22) * weight;
      dx = (cx - vx) * pull;
      dy = (cy - vy) * pull;
      dz = (cz - vz) * pull;
    }

    vx += dx; vy += dy; vz += dz;
    if (symAxis >= 0 && (isMirrorPass || !onSymPlane || Math.abs((symAxis === 0 ? ox : symAxis === 1 ? oy : oz) - symVal) < r * 0.12)) {
      [vx, vy, vz] = clampToSymmetryPlane(vx, vy, vz, ox, oy, oz, symAxis, symVal, onSymPlane);
    }

    const start = weldOffsets[w], end = weldOffsets[w + 1];
    for (let k = start; k < end; k++) {
      const m3 = weldMembers[k] * 3;
      pos[m3] = vx; pos[m3 + 1] = vy; pos[m3 + 2] = vz;
    }
    markDirtyWeld(topo, w);
  }
}

export function drawSculptCursor(sculptor, ctx, camera, width, height, hover, opts = {}) {
  if (!ctx || !camera || !hover || !hover.point || !hover.normal) return;
  const tool = opts.shift ? 'smooth' : sculptor.tool;
  const isInvert = Boolean(opts.invert);
  const color = isInvert ? '#f87171' : (TOOL_COLORS[tool] || '#60a5fa');

  const drawRing = (center, normal, dashed = false, alpha = 1) => {
    const ref = Math.abs(normal.y) < 0.9 ? _v1.set(0, 1, 0) : _v1.set(1, 0, 0);
    _tan.crossVectors(ref, normal).normalize();
    _bitan.crossVectors(normal, _tan).normalize();

    const steps = 40;
    const r = sculptor.radius;
    ctx.save();
    if (dashed) ctx.setLineDash([5, 4]);

    const traceCircle = (radius, segs) => {
      ctx.beginPath();
      let started = false;
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        const ca = Math.cos(a) * radius, sa = Math.sin(a) * radius;
        _proj.set(
          center.x + _tan.x * ca + _bitan.x * sa,
          center.y + _tan.y * ca + _bitan.y * sa,
          center.z + _tan.z * ca + _bitan.z * sa
        ).project(camera);
        if (_proj.z < -1 || _proj.z > 1) { started = false; continue; }
        const sx = (_proj.x * 0.5 + 0.5) * width;
        const sy = (-_proj.y * 0.5 + 0.5) * height;
        if (!started) { ctx.moveTo(sx, sy); started = true; }
        else ctx.lineTo(sx, sy);
      }
      ctx.stroke();
    };

    // Contorno sutil oscuro para contraste sobre sombras y brillos de arcilla/matcap
    ctx.globalAlpha = alpha * 0.48;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = dashed ? 2.6 : 3.4;
    traceCircle(r, steps);

    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = dashed ? 1.4 : 1.9;
    traceCircle(r, steps);

    if (!dashed) {
      const fRatio = FALLOFF_INNER_RATIO[sculptor.falloff] ?? 0.34;
      const ir = r * Math.max(0.12, Math.min(0.9, fRatio * (0.45 + 0.55 * sculptor.strength)));
      ctx.globalAlpha = 0.52;
      ctx.lineWidth = 1.15;
      if (opts.shift) ctx.setLineDash([3, 3]);
      traceCircle(ir, 28);
      ctx.setLineDash([]);

      _proj.copy(center).project(camera);
      if (_proj.z >= -1 && _proj.z <= 1) {
        const cx2 = (_proj.x * 0.5 + 0.5) * width;
        const cy2 = (-_proj.y * 0.5 + 0.5) * height;
        ctx.globalAlpha = 0.95;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(cx2, cy2, isInvert ? 2.0 : 2.8, 0, Math.PI * 2);
        ctx.fill();

        if (isInvert) {
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 3.0;
          ctx.beginPath();
          ctx.moveTo(cx2 + 6, cy2 - 8);
          ctx.lineTo(cx2 + 14, cy2 - 8);
          ctx.stroke();
          ctx.strokeStyle = color;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(cx2 + 6, cy2 - 8);
          ctx.lineTo(cx2 + 14, cy2 - 8);
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  };

  drawRing(hover.point, hover.normal, false, 0.95);
  if (hover.mirrorPoint && hover.mirrorNormal && hover.point.distanceTo(hover.mirrorPoint) > 1e-3) {
    drawRing(hover.mirrorPoint, hover.mirrorNormal, true, 0.62);
  }
}

export function renderSculptOverlay(sculptor, canvas, camera, hover, opts = {}) {
  if (!canvas || canvas.hidden || !camera) return false;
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
  if (hover) {
    drawSculptCursor(sculptor, ctx, camera, cssW, cssH, hover, opts);
  }
  return true;
}
