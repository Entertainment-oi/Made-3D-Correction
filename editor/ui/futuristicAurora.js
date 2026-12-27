/**
 * Smooth, high-clarity, ultra-lightweight aurora borealis renderer for Futuristic mode.
 *
 * Uses aspect-ratio-matched vector ribbons (smooth clipped curves + soft feathered
 * vertical ray beam sprites + luminous rim strokes) with zero filter:blur(),
 * zero shadowBlur, and zero upscaled low-res pixelation — crisp on 4K displays
 * and smooth on low-end mobile phones.
 *
 * Mounts inside .hub-shell, .settings-shell, .app-shell, and #app-boot-loader; never overlays the 3D viewport.
 */

const CANVAS_CLASS = 'm3d-aurora-canvas';
const LIVE_ATTR = 'data-aurora-live';

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

/**
 * Creates a silky feathered vertical aurora ray sprite (64x192) once at startup.
 * Soft bell-curve horizontal falloff eliminates hard edges and pixelation.
 */
function createBeamSprite(verticalStops) {
  const bw = 64;
  const bh = 192;
  const c = document.createElement('canvas');
  c.width = bw;
  c.height = bh;
  const gctx = c.getContext('2d');
  if (!gctx) return c;

  // Vertical aurora emission gradient: transparent top -> violet -> cobalt -> bright lower rim
  const vGrad = gctx.createLinearGradient(0, 0, 0, bh);
  for (let i = 0; i < verticalStops.length; i++) {
    vGrad.addColorStop(verticalStops[i][0], verticalStops[i][1]);
  }
  gctx.fillStyle = vGrad;
  gctx.fillRect(0, 0, bw, bh);

  // Soft Gaussian-like horizontal feather mask via destination-in
  gctx.globalCompositeOperation = 'destination-in';
  const hGrad = gctx.createLinearGradient(0, 0, bw, 0);
  hGrad.addColorStop(0.0, 'rgba(255,255,255,0)');
  hGrad.addColorStop(0.18, 'rgba(255,255,255,0.16)');
  hGrad.addColorStop(0.36, 'rgba(255,255,255,0.62)');
  hGrad.addColorStop(0.5, 'rgba(255,255,255,1)');
  hGrad.addColorStop(0.64, 'rgba(255,255,255,0.62)');
  hGrad.addColorStop(0.82, 'rgba(255,255,255,0.16)');
  hGrad.addColorStop(1.0, 'rgba(255,255,255,0)');
  gctx.fillStyle = hGrad;
  gctx.fillRect(0, 0, bw, bh);
  gctx.globalCompositeOperation = 'source-over';

  return c;
}

function createPalettes() {
  return {
    dark: {
      bgTop: '#030207',
      bgMid: '#060312',
      bgBottom: '#080412',
      horizonStops: [
        [0.0, 'rgba(3, 2, 7, 0)'],
        [0.34, 'rgba(67, 24, 128, 0.14)'],
        [0.64, 'rgba(156, 32, 178, 0.20)'],
        [0.85, 'rgba(198, 46, 86, 0.22)'],
        [0.95, 'rgba(176, 38, 76, 0.12)'],
        [1.0, 'rgba(8, 3, 12, 0)'],
      ],
      mainBaseStops: [
        [0.0, 'rgba(147, 51, 234, 0)'],
        [0.32, 'rgba(109, 40, 217, 0.08)'],
        [0.66, 'rgba(59, 130, 246, 0.14)'],
        [0.92, 'rgba(125, 178, 245, 0.18)'],
        [1.0, 'rgba(186, 218, 250, 0.20)'],
      ],
      mainRimGlow: 'rgba(96, 165, 250, 0.18)',
      mainRimCore: 'rgba(196, 224, 255, 0.42)',
      mainBeam: createBeamSprite([
        [0.0, 'rgba(147, 51, 234, 0)'],
        [0.24, 'rgba(124, 58, 237, 0.10)'],
        [0.50, 'rgba(79, 86, 229, 0.24)'],
        [0.76, 'rgba(59, 130, 246, 0.44)'],
        [0.92, 'rgba(147, 197, 253, 0.62)'],
        [0.975, 'rgba(210, 232, 255, 0.68)'],
        [1.0, 'rgba(147, 197, 253, 0)'],
      ]),
      rearBaseStops: [
        [0.0, 'rgba(162, 28, 175, 0)'],
        [0.42, 'rgba(109, 40, 217, 0.08)'],
        [0.82, 'rgba(67, 56, 202, 0.12)'],
        [1.0, 'rgba(125, 170, 245, 0.14)'],
      ],
      rearRimGlow: 'rgba(124, 58, 237, 0.13)',
      rearRimCore: 'rgba(176, 162, 245, 0.24)',
      rearBeam: createBeamSprite([
        [0.0, 'rgba(162, 28, 175, 0)'],
        [0.34, 'rgba(109, 40, 217, 0.14)'],
        [0.68, 'rgba(67, 56, 202, 0.28)'],
        [0.91, 'rgba(96, 152, 242, 0.38)'],
        [0.97, 'rgba(190, 182, 246, 0.44)'],
        [1.0, 'rgba(109, 40, 217, 0)'],
      ]),
      lowBeam: createBeamSprite([
        [0.0, 'rgba(124, 58, 237, 0)'],
        [0.38, 'rgba(162, 28, 175, 0.14)'],
        [0.74, 'rgba(192, 54, 214, 0.26)'],
        [0.93, 'rgba(212, 50, 88, 0.34)'],
        [1.0, 'rgba(212, 50, 88, 0)'],
      ]),
      leftWash: [
        [0, 'rgba(212, 46, 86, 0.18)'],
        [0.48, 'rgba(156, 36, 180, 0.09)'],
        [1, 'rgba(3, 2, 7, 0)'],
      ],
      compositeOp: 'screen',
      stars: true,
    },
    light: {
      bgTop: '#0b0816',
      bgMid: '#100b21',
      bgBottom: '#120b1e',
      horizonStops: [
        [0.0, 'rgba(11, 8, 22, 0)'],
        [0.36, 'rgba(79, 44, 148, 0.14)'],
        [0.68, 'rgba(148, 42, 174, 0.16)'],
        [0.88, 'rgba(186, 56, 98, 0.16)'],
        [1.0, 'rgba(18, 11, 30, 0)'],
      ],
      mainBaseStops: [
        [0.0, 'rgba(139, 92, 246, 0)'],
        [0.36, 'rgba(99, 102, 241, 0.08)'],
        [0.72, 'rgba(59, 130, 246, 0.12)'],
        [0.94, 'rgba(125, 178, 245, 0.16)'],
        [1.0, 'rgba(186, 218, 250, 0.18)'],
      ],
      mainRimGlow: 'rgba(96, 165, 250, 0.14)',
      mainRimCore: 'rgba(186, 214, 252, 0.30)',
      mainBeam: createBeamSprite([
        [0.0, 'rgba(139, 92, 246, 0)'],
        [0.26, 'rgba(124, 58, 237, 0.10)'],
        [0.54, 'rgba(79, 86, 229, 0.20)'],
        [0.78, 'rgba(59, 130, 246, 0.34)'],
        [0.92, 'rgba(147, 197, 253, 0.46)'],
        [0.975, 'rgba(204, 226, 255, 0.50)'],
        [1.0, 'rgba(147, 197, 253, 0)'],
      ]),
      rearBaseStops: [
        [0.0, 'rgba(162, 28, 175, 0)'],
        [0.44, 'rgba(109, 40, 217, 0.07)'],
        [0.84, 'rgba(67, 56, 202, 0.11)'],
        [1.0, 'rgba(125, 170, 245, 0.12)'],
      ],
      rearRimGlow: 'rgba(124, 58, 237, 0.11)',
      rearRimCore: 'rgba(176, 162, 245, 0.20)',
      rearBeam: createBeamSprite([
        [0.0, 'rgba(162, 28, 175, 0)'],
        [0.36, 'rgba(109, 40, 217, 0.12)'],
        [0.70, 'rgba(67, 56, 202, 0.22)'],
        [0.92, 'rgba(96, 152, 242, 0.30)'],
        [0.97, 'rgba(186, 176, 244, 0.34)'],
        [1.0, 'rgba(109, 40, 217, 0)'],
      ]),
      lowBeam: createBeamSprite([
        [0.0, 'rgba(124, 58, 237, 0)'],
        [0.40, 'rgba(162, 28, 175, 0.12)'],
        [0.76, 'rgba(192, 54, 214, 0.20)'],
        [0.94, 'rgba(212, 68, 108, 0.24)'],
        [1.0, 'rgba(212, 68, 108, 0)'],
      ]),
      leftWash: [
        [0, 'rgba(198, 64, 102, 0.14)'],
        [0.48, 'rgba(148, 48, 176, 0.08)'],
        [1, 'rgba(11, 8, 22, 0)'],
      ],
      compositeOp: 'screen',
      stars: true,
    },
  };
}

/**
 * Deterministic faint crisp circular starfield (baked into offscreen sky layer).
 */
const STAR_POINTS = [
  [0.07, 0.09, 0.85, 0.24], [0.15, 0.05, 0.65, 0.16], [0.23, 0.15, 0.8, 0.20],
  [0.31, 0.07, 0.95, 0.26], [0.40, 0.04, 0.65, 0.15], [0.49, 0.11, 0.8, 0.19],
  [0.57, 0.06, 0.6, 0.14], [0.66, 0.13, 0.9, 0.24], [0.75, 0.05, 0.75, 0.18],
  [0.84, 0.12, 0.85, 0.21], [0.91, 0.08, 0.7, 0.16], [0.12, 0.21, 0.55, 0.12],
  [0.27, 0.23, 0.55, 0.11], [0.46, 0.18, 0.6, 0.14], [0.72, 0.20, 0.65, 0.15],
  [0.88, 0.22, 0.55, 0.12], [0.36, 0.14, 0.55, 0.13], [0.61, 0.17, 0.6, 0.14],
];

/**
 * Pure curtain geometry helpers exported for lightweight unit testing.
 */
export function computeMainArcY(u, t) {
  // Dramatic sweeping arc across the upper-mid sky curving down on the right like the photo
  const baseArch =
    0.42 +
    0.055 * Math.sin(u * 4.2 + 0.55) +
    0.03 * Math.sin(u * 8.0 - 1.2) +
    0.072 * Math.pow(clamp((u - 0.62) / 0.38, 0, 1), 1.8);
  const wave =
    0.022 * Math.sin(u * 6.2 - t * 0.40) +
    0.013 * Math.sin(u * 11.4 + t * 0.62) +
    0.007 * Math.cos(u * 17.0 - t * 0.86);
  return baseArch + wave;
}

export function computeRayEnergy(u, t, phaseOffset = 0) {
  // Layered travelling harmonics create distinct vertical light pillars that shimmer & dance
  const p = u * 34.0 + phaseOffset;
  const r1 = 0.5 + 0.5 * Math.sin(p - t * 0.82 + 1.3 * Math.sin(u * 9.0 + t * 0.25));
  const r2 = 0.5 + 0.5 * Math.sin(u * 57.0 + t * 1.15 + phaseOffset * 1.7);
  const r3 = 0.5 + 0.5 * Math.sin(u * 16.5 - t * 0.50 + phaseOffset * 0.6);
  const pillar = Math.pow(r1 * 0.58 + r2 * 0.42, 2.0);
  return (0.14 + 0.86 * pillar) * (0.62 + 0.38 * r3);
}

/**
 * Precomputed beam anchor positions along [0, 1] for crisp smooth vertical ray shafts.
 */
const MAIN_BEAM_SPECS = [
  { u: 0.08, w: 0.07, h: 0.30, p: 0.4 },
  { u: 0.13, w: 0.055, h: 0.34, p: 1.1 },
  { u: 0.21, w: 0.08, h: 0.28, p: 2.0 },
  { u: 0.28, w: 0.06, h: 0.36, p: 2.8 },
  { u: 0.34, w: 0.075, h: 0.38, p: 3.5 },
  { u: 0.40, w: 0.05, h: 0.33, p: 4.3 },
  { u: 0.46, w: 0.085, h: 0.36, p: 5.0 },
  { u: 0.53, w: 0.065, h: 0.32, p: 0.8 },
  { u: 0.60, w: 0.08, h: 0.30, p: 1.7 },
  { u: 0.67, w: 0.06, h: 0.29, p: 2.6 },
  { u: 0.74, w: 0.075, h: 0.32, p: 3.4 },
  { u: 0.79, w: 0.055, h: 0.36, p: 4.1 },
  { u: 0.85, w: 0.07, h: 0.26, p: 5.2 },
];

const REAR_BEAM_SPECS = [
  { u: 0.10, w: 0.11, h: 0.34, p: 1.2 },
  { u: 0.24, w: 0.12, h: 0.38, p: 2.4 },
  { u: 0.39, w: 0.11, h: 0.40, p: 3.7 },
  { u: 0.54, w: 0.13, h: 0.36, p: 4.9 },
  { u: 0.69, w: 0.11, h: 0.34, p: 0.6 },
  { u: 0.83, w: 0.12, h: 0.32, p: 1.9 },
];

const LOW_BEAM_SPECS = [
  { u: 0.06, w: 0.16, h: 0.34, p: 0.3 },
  { u: 0.20, w: 0.18, h: 0.36, p: 1.6 },
  { u: 0.36, w: 0.17, h: 0.32, p: 2.9 },
  { u: 0.52, w: 0.18, h: 0.30, p: 4.2 },
  { u: 0.68, w: 0.16, h: 0.28, p: 5.4 },
];

/**
 * Mount the smooth animated aurora background onto a shell element.
 * Returns a cleanup function.
 */
export function initFuturisticAurora(hostSelector = '.hub-shell, .settings-shell, .app-shell') {
  if (typeof window === 'undefined' || typeof document === 'undefined' || typeof document.querySelector !== 'function') return () => {};
  const host = document.querySelector(hostSelector);
  if (!host) return () => {};
  if (host.querySelector(`:scope > .${CANVAS_CLASS}`)) return () => {};

  const docEl = document.documentElement;
  const coarseMedia = window.matchMedia?.('(pointer: coarse)');
  const lightMedia = window.matchMedia?.('(prefers-color-scheme: light)');
  const reduceMedia = window.matchMedia?.('(prefers-reduced-motion: reduce)');

  const canvas = document.createElement('canvas');
  canvas.className = CANVAS_CLASS;
  canvas.setAttribute('aria-hidden', 'true');

  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) return () => {};

  host.prepend(canvas);

  const palettes = createPalettes();
  const skyCache = document.createElement('canvas');
  const skyCtx = skyCache.getContext('2d', { alpha: false });

  // Reusable point array to avoid per-frame allocations
  const CURVE_SAMPLES = 36;
  const curvePts = new Float32Array((CURVE_SAMPLES + 1) * 2);

  let width = 0;
  let height = 0;
  let activePaletteKey = '';
  let rafId = 0;
  let lastDrawTs = 0;
  let startTs = performance.now();
  let paused = false;

  function isFuturistic() {
    return docEl.dataset.interfaceMode === 'futuristic';
  }

  function getMotionMode() {
    if (reduceMedia?.matches || docEl.dataset.motionLevel === 'none') return 'none';
    if (docEl.dataset.motionLevel === 'subtle') return 'subtle';
    return 'full';
  }

  function getPaletteKey() {
    return lightMedia?.matches ? 'light' : 'dark';
  }

  function rebuildSizeAndSky() {
    const rect = host.getBoundingClientRect();
    const cssW = Math.max(1, rect.width || window.innerWidth || 390);
    const cssH = Math.max(1, rect.height || window.innerHeight || 844);
    const isCoarse = Boolean(coarseMedia?.matches);

    // Match aspect ratio crisply without inflating GPU pixel fill (zero pixelation!)
    const maxDim = isCoarse ? 720 : 1280;
    const scale = Math.min(1, maxDim / Math.max(cssW, cssH));
    const nextW = Math.max(240, Math.round(cssW * scale));
    const nextH = Math.max(240, Math.round(cssH * scale));
    const paletteKey = getPaletteKey();

    if (width === nextW && height === nextH && activePaletteKey === paletteKey) return;

    width = nextW;
    height = nextH;
    activePaletteKey = paletteKey;
    canvas.width = width;
    canvas.height = height;
    skyCache.width = width;
    skyCache.height = height;

    if (!skyCtx) return;
    const pal = palettes[paletteKey];

    // Bake static sky gradient, horizon haze, and crisp anti-aliased stars once
    const bg = skyCtx.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0.0, pal.bgTop);
    bg.addColorStop(0.55, pal.bgMid);
    bg.addColorStop(1.0, pal.bgBottom);
    skyCtx.fillStyle = bg;
    skyCtx.fillRect(0, 0, width, height);

    const hg = skyCtx.createLinearGradient(0, height * 0.34, 0, height * 0.99);
    for (let i = 0; i < pal.horizonStops.length; i++) {
      hg.addColorStop(pal.horizonStops[i][0], pal.horizonStops[i][1]);
    }
    skyCtx.fillStyle = hg;
    skyCtx.fillRect(0, height * 0.34, width, height * 0.66);

    if (pal.stars) {
      const unitScale = Math.max(0.75, Math.min(width, height) / 600);
      skyCtx.fillStyle = 'rgb(235, 242, 255)';
      for (let i = 0; i < STAR_POINTS.length; i++) {
        const [sx, sy, sr, sa] = STAR_POINTS[i];
        skyCtx.globalAlpha = sa;
        skyCtx.beginPath();
        skyCtx.arc(sx * width, sy * height, sr * unitScale, 0, Math.PI * 2);
        skyCtx.fill();
      }
      skyCtx.globalAlpha = 1;
    }
  }

  function sampleCurve(yFn, t) {
    let minY = height;
    let maxY = 0;
    for (let i = 0; i <= CURVE_SAMPLES; i++) {
      const u = i / CURVE_SAMPLES;
      const x = -width * 0.04 + u * width * 1.08;
      const y = yFn(u, t) * height;
      curvePts[i * 2] = x;
      curvePts[i * 2 + 1] = y;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    return { minY, maxY };
  }

  function traceSmoothArcPath() {
    ctx.moveTo(curvePts[0], curvePts[1]);
    for (let i = 1; i < CURVE_SAMPLES; i++) {
      const x = curvePts[i * 2];
      const y = curvePts[i * 2 + 1];
      const nx = curvePts[(i + 1) * 2];
      const ny = curvePts[(i + 1) * 2 + 1];
      ctx.quadraticCurveTo(x, y, (x + nx) * 0.5, (y + ny) * 0.5);
    }
    const last = CURVE_SAMPLES * 2;
    ctx.lineTo(curvePts[last], curvePts[last + 1]);
  }

  function drawRibbonLayer({
    t,
    yFn,
    baseStops,
    rimGlow,
    rimCore,
    beamSprite,
    beamSpecs,
    ribbonHeightFactor,
    baseAlpha,
    compositeOp,
    showRim,
  }) {
    const { minY, maxY } = sampleCurve(yFn, t);
    const ribbonH = height * ribbonHeightFactor;
    const topBound = Math.max(-height * 0.1, minY - ribbonH);

    // 1. Smoothly clip everything above the undulating lower edge (signature aurora cutoff)
    ctx.save();
    ctx.beginPath();
    traceSmoothArcPath();
    ctx.lineTo(width * 1.06, topBound);
    ctx.lineTo(-width * 0.06, topBound);
    ctx.closePath();
    ctx.clip();

    ctx.globalCompositeOperation = compositeOp;

    // 2. Soft continuous silk base curtain gradient inside the clip
    if (baseStops) {
      const grad = ctx.createLinearGradient(0, topBound, 0, maxY + 4);
      for (let i = 0; i < baseStops.length; i++) {
        grad.addColorStop(baseStops[i][0], baseStops[i][1]);
      }
      ctx.globalAlpha = baseAlpha * 0.72;
      ctx.fillStyle = grad;
      ctx.fillRect(-width * 0.06, topBound, width * 1.12, maxY - topBound + 8);
    }

    // 3. Soft feathered vertical ray beams drifting and flaring along the smooth curve
    for (let i = 0; i < beamSpecs.length; i++) {
      const spec = beamSpecs[i];
      const uDrift = spec.u + 0.042 * Math.sin(t * 0.24 + spec.p);
      const yNorm = yFn(uDrift, t);
      const yRight = yFn(uDrift + 0.015, t);
      const slope = (yRight - yNorm) / 0.015;
      const energy = computeRayEnergy(uDrift, t, spec.p);

      const drawW = spec.w * width * (0.9 + 0.34 * Math.sin(t * 0.55 + spec.p * 1.7));
      const drawH = spec.h * height * (0.76 + 0.52 * energy);
      const cx = uDrift * width;
      const by = yNorm * height + height * 0.02;

      // Slight tilt along magnetic field line curve for natural 3D curtain fold look
      const tilt = clamp(-slope * 0.14, -0.14, 0.14);
      ctx.save();
      ctx.translate(cx, by);
      if (Math.abs(tilt) > 0.004) ctx.rotate(tilt);
      ctx.globalAlpha = clamp(baseAlpha * (0.28 + 0.68 * energy), 0, 1);
      ctx.drawImage(beamSprite, -drawW * 0.5, -drawH, drawW, drawH);
      ctx.restore();
    }

    ctx.restore();

    // 4. Crisp anti-aliased glowing lower arc rim (subtle atmospheric sheen, never harsh white)
    if (showRim) {
      ctx.save();
      ctx.globalCompositeOperation = compositeOp;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      ctx.beginPath();
      traceSmoothArcPath();
      ctx.strokeStyle = rimGlow;
      ctx.lineWidth = Math.max(4, height * 0.015);
      ctx.globalAlpha = 0.44;
      ctx.stroke();

      ctx.beginPath();
      traceSmoothArcPath();
      ctx.strokeStyle = rimCore;
      ctx.lineWidth = Math.max(1.1, height * 0.0032);
      ctx.globalAlpha = 0.48;
      ctx.stroke();
      ctx.restore();
    }
  }

  function renderFrame(elapsedSec) {
    rebuildSizeAndSky();
    const palKey = getPaletteKey();
    const pal = palettes[palKey];

    // 1. Pre-baked crisp sky + horizon haze + anti-aliased stars
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(skyCache, 0, 0);

    // 2. Gently breathing left-horizon rose-magenta glow
    const shiftX = (0.28 + 0.05 * Math.sin(elapsedSec * 0.22)) * width;
    const rad = ctx.createRadialGradient(
      shiftX, height * 0.82, 0,
      shiftX, height * 0.82, Math.max(width, height) * 0.56
    );
    for (let i = 0; i < pal.leftWash.length; i++) {
      rad.addColorStop(pal.leftWash[i][0], pal.leftWash[i][1]);
    }
    ctx.fillStyle = rad;
    ctx.fillRect(0, height * 0.28, width, height * 0.72);

    // 3. Low sweeping rose-magenta horizon curtain
    drawRibbonLayer({
      t: elapsedSec * 0.7,
      yFn: (u, t) =>
        0.74 +
        0.048 * Math.sin(u * 3.5 + 0.9) +
        0.022 * Math.sin(u * 7.6 - t * 0.36) +
        0.010 * Math.cos(u * 13.0 + t * 0.52),
      baseStops: null,
      rimGlow: null,
      rimCore: null,
      beamSprite: pal.lowBeam,
      beamSpecs: LOW_BEAM_SPECS,
      ribbonHeightFactor: 0.36,
      baseAlpha: palKey === 'light' ? 0.36 : 0.42,
      compositeOp: pal.compositeOp,
      showRim: false,
    });

    // 4. Rear deeper violet-blue veil
    drawRibbonLayer({
      t: elapsedSec * 0.58,
      yFn: (u, t) =>
        0.55 -
        0.042 * Math.sin(u * 4.4 + 0.4) +
        0.024 * Math.sin(u * 6.8 + t * 0.32) +
        0.012 * Math.sin(u * 12.8 - t * 0.5),
      baseStops: pal.rearBaseStops,
      rimGlow: pal.rearRimGlow,
      rimCore: pal.rearRimCore,
      beamSprite: pal.rearBeam,
      beamSpecs: REAR_BEAM_SPECS,
      ribbonHeightFactor: 0.38,
      baseAlpha: palKey === 'light' ? 0.40 : 0.44,
      compositeOp: pal.compositeOp,
      showRim: true,
    });

    // 5. Hero main ice-blue / cobalt / violet aurora arc
    drawRibbonLayer({
      t: elapsedSec,
      yFn: computeMainArcY,
      baseStops: pal.mainBaseStops,
      rimGlow: pal.mainRimGlow,
      rimCore: pal.mainRimCore,
      beamSprite: pal.mainBeam,
      beamSpecs: MAIN_BEAM_SPECS,
      ribbonHeightFactor: 0.38,
      baseAlpha: palKey === 'light' ? 0.48 : 0.58,
      compositeOp: pal.compositeOp,
      showRim: true,
    });

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  function stopLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function isHostVisible() {
    if (host.hidden || host.style.display === 'none') return false;
    if (host.id !== 'app-boot-loader' && docEl.classList?.contains?.('is-booting')) return false;
    return true;
  }

  function tick(now) {
    if (paused || !isFuturistic() || !isHostVisible()) {
      stopLoop();
      return;
    }
    const motionMode = getMotionMode();
    if (motionMode === 'none') {
      stopLoop();
      return;
    }
    const minInterval = motionMode === 'subtle' ? 50 : 33;
    if (now - lastDrawTs >= minInterval) {
      lastDrawTs = now;
      const speed = motionMode === 'subtle' ? 0.35 : 0.92;
      renderFrame(((now - startTs) * 0.001) * speed);
    }
    rafId = requestAnimationFrame(tick);
  }

  function syncState() {
    if (!isFuturistic()) {
      stopLoop();
      canvas.style.display = 'none';
      host.removeAttribute(LIVE_ATTR);
      return;
    }

    canvas.style.display = 'block';
    host.setAttribute(LIVE_ATTR, '1');
    paused = Boolean(document.hidden) || !isHostVisible();

    if (paused) {
      stopLoop();
      return;
    }

    const now = performance.now();
    const speed = getMotionMode() === 'subtle' ? 0.35 : 0.92;
    renderFrame(((now - startTs) * 0.001) * speed);

    if (getMotionMode() === 'none') {
      stopLoop();
    } else if (!rafId) {
      lastDrawTs = now;
      rafId = requestAnimationFrame(tick);
    }
  }

  const onVisibilityChange = () => syncState();
  const onMediaChange = () => syncState();
  const onResize = () => {
    if (!isFuturistic()) return;
    const now = performance.now();
    const speed = getMotionMode() === 'subtle' ? 0.35 : 0.92;
    renderFrame(((now - startTs) * 0.001) * speed);
  };

  const observer = new MutationObserver((mutations) => {
    for (let i = 0; i < mutations.length; i++) {
      const attr = mutations[i].attributeName;
      if (attr === 'data-interface-mode' || attr === 'data-motion-level') {
        syncState();
        break;
      }
      if (attr === 'class' && host.id !== 'app-boot-loader') {
        syncState();
        break;
      }
    }
  });

  observer.observe(docEl, {
    attributes: true,
    attributeFilter: ['data-interface-mode', 'data-motion-level', 'class'],
  });

  const hostObserver = new MutationObserver(() => syncState());
  hostObserver.observe(host, {
    attributes: true,
    attributeFilter: ['hidden'],
  });

  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('resize', onResize, { passive: true });
  coarseMedia?.addEventListener?.('change', onMediaChange);
  lightMedia?.addEventListener?.('change', onMediaChange);
  reduceMedia?.addEventListener?.('change', onMediaChange);

  syncState();

  return () => {
    stopLoop();
    observer.disconnect();
    hostObserver.disconnect();
    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('resize', onResize);
    coarseMedia?.removeEventListener?.('change', onMediaChange);
    lightMedia?.removeEventListener?.('change', onMediaChange);
    reduceMedia?.removeEventListener?.('change', onMediaChange);
    host.removeAttribute(LIVE_ATTR);
    canvas.remove();
  };
}
