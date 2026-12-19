export const MADE3D_WATERMARK_TEXT = 'MADE 3D';

export function getWatermarkLayout(width, height) {
  const w = Math.max(1, Number(width) || 1);
  const h = Math.max(1, Number(height) || 1);
  const base = Math.max(120, Math.min(w, h));
  const iconSize = Math.max(16, Math.round(base * 0.044));
  const fontSize = Math.max(10, Math.round(iconSize * 0.56));
  const gap = Math.max(5, Math.round(iconSize * 0.28));
  const marginX = Math.max(10, Math.round(base * 0.028));
  const marginY = Math.max(10, Math.round(base * 0.026));
  return {
    w,
    h,
    base,
    iconSize,
    fontSize,
    gap,
    marginX,
    marginY,
  };
}

function drawRoundedRectPath(ctx, x, y, w, h, r) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    try {
      ctx.roundRect(x, y, w, h, radius);
      return;
    } catch (_) {
      ctx.beginPath();
    }
  }
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawPolygon(ctx, points) {
  if (!points.length) return;
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    ctx.lineTo(points[i][0], points[i][1]);
  }
  ctx.closePath();
  ctx.stroke();
}

function makeLinearGrad(ctx, x0, y0, x1, y1, stops, fallback) {
  if (typeof ctx.createLinearGradient !== 'function') return fallback;
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [offset, color] of stops) {
    g.addColorStop(offset, color);
  }
  return g;
}

/**
 * Dibuja la marca de agua semi-transparente de Made 3D (icono + texto "MADE 3D")
 * en la esquina inferior derecha de un contexto Canvas 2D.
 */
export function drawMade3dWatermark(ctx, width, height, opts = {}) {
  if (!ctx || width <= 0 || height <= 0) return false;
  const opacity = Number.isFinite(opts.opacity)
    ? Math.max(0.05, Math.min(1, opts.opacity))
    : 0.62;
  const text = typeof opts.text === 'string' && opts.text.trim()
    ? opts.text
    : MADE3D_WATERMARK_TEXT;

  const { iconSize, fontSize, gap, marginX, marginY } = getWatermarkLayout(width, height);
  const font = `700 ${fontSize}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;

  ctx.save();
  try {
    if (typeof ctx.setTransform === 'function') {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
    ctx.globalCompositeOperation = 'source-over';
    if ('filter' in ctx) ctx.filter = 'none';
    ctx.globalAlpha = opacity;
    ctx.font = font;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';

    const measured = typeof ctx.measureText === 'function' ? ctx.measureText(text) : null;
    const textWidth = measured && Number.isFinite(measured.width)
      ? measured.width
      : fontSize * text.length * 0.62;
    const tracking = Math.max(0.5, fontSize * 0.06);
    const trackedWidth = textWidth + Math.max(0, text.length - 1) * tracking;

    const totalWidth = iconSize + gap + trackedWidth;
    const startX = Math.max(0, width - marginX - totalWidth);
    const iconY = Math.max(0, height - marginY - iconSize);
    const centerY = iconY + iconSize * 0.5;

    // Icono Made 3D (mismas proporciones y degradados que public/icon.svg)
    const badgeScale = iconSize / 512;
    ctx.save();
    ctx.translate(startX, iconY);
    ctx.shadowColor = 'rgba(0, 0, 0, 0.38)';
    ctx.shadowBlur = Math.max(3, iconSize * 0.22);
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = Math.max(1, iconSize * 0.05);

    drawRoundedRectPath(ctx, 0, 0, iconSize, iconSize, 116 * badgeScale);
    ctx.fillStyle = '#0d0e12';
    ctx.fill();

    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    drawRoundedRectPath(
      ctx,
      2 * badgeScale,
      2 * badgeScale,
      508 * badgeScale,
      508 * badgeScale,
      114 * badgeScale
    );
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = Math.max(0.75, 6 * badgeScale);
    ctx.stroke();

    // Grupo interior: translate(56 56) scale(6.25) en viewBox 512x512
    const gScale = badgeScale * 6.25;
    const gOffset = 56 * badgeScale;
    ctx.translate(gOffset, gOffset);
    ctx.scale(gScale, gScale);
    ctx.lineWidth = 3.2;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    const outerStroke = makeLinearGrad(
      ctx,
      8.96,
      5.76,
      55.04,
      58.24,
      [
        [0, '#c7d2f2'],
        [0.55, '#5b78bd'],
        [1, '#745ca3'],
      ],
      '#5b78bd'
    );
    ctx.strokeStyle = outerStroke;
    drawPolygon(ctx, [
      [32, 7],
      [53.65, 19.5],
      [53.65, 44.5],
      [32, 57],
      [10.35, 44.5],
      [10.35, 19.5],
    ]);

    const innerStroke = makeLinearGrad(
      ctx,
      19.2,
      17.92,
      44.8,
      46.08,
      [
        [0, '#fde68a'],
        [0.55, '#f59e0b'],
        [1, '#d97706'],
      ],
      '#f59e0b'
    );
    ctx.strokeStyle = innerStroke;
    drawPolygon(ctx, [
      [21.61, 26],
      [32, 32],
      [32, 44],
      [21.61, 38],
    ]);
    drawPolygon(ctx, [
      [32, 32],
      [42.39, 26],
      [42.39, 38],
      [32, 44],
    ]);
    drawPolygon(ctx, [
      [32, 20],
      [42.39, 26],
      [32, 32],
      [21.61, 26],
    ]);
    ctx.restore();

    // Texto "MADE 3D"
    ctx.shadowColor = 'rgba(0, 0, 0, 0.52)';
    ctx.shadowBlur = Math.max(2, fontSize * 0.24);
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = Math.max(1, fontSize * 0.06);
    ctx.fillStyle = '#f8fafc';
    ctx.font = font;

    let cursorX = startX + iconSize + gap;
    if (typeof ctx.fillText === 'function') {
      if (tracking > 0 && typeof ctx.measureText === 'function') {
        for (let i = 0; i < text.length; i++) {
          const ch = text[i];
          ctx.fillText(ch, cursorX, centerY);
          const cw = ctx.measureText(ch)?.width;
          cursorX += (Number.isFinite(cw) ? cw : fontSize * 0.6) + tracking;
        }
      } else {
        ctx.fillText(text, cursorX, centerY);
      }
    }
    return true;
  } finally {
    ctx.restore();
  }
}

async function decodeBlobToImageSource(blob) {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(blob);
      return { source: bitmap, width: bitmap.width, height: bitmap.height, cleanup: () => bitmap.close?.() };
    } catch (_) {
      /* fallback to HTMLImageElement */
    }
  }
  if (typeof Image === 'function' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    const url = URL.createObjectURL(blob);
    try {
      const img = await new Promise((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('No se pudo decodificar la imagen renderizada.'));
        el.src = url;
      });
      return {
        source: img,
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        cleanup: () => URL.revokeObjectURL(url),
      };
    } catch (err) {
      URL.revokeObjectURL(url);
      throw err;
    }
  }
  return null;
}

function encodeCanvasToBlob(canvas, mimeType, quality) {
  if (typeof canvas.toBlob === 'function') {
    return new Promise((resolve) => {
      canvas.toBlob((outBlob) => resolve(outBlob || null), mimeType, quality);
    });
  }
  if (typeof canvas.convertToBlob === 'function') {
    return canvas.convertToBlob({ type: mimeType, quality });
  }
  return Promise.resolve(null);
}

/**
 * Decodifica una imagen ya renderizada (Blob), la dibuja en un lienzo 2D limpio,
 * estampa la marca de agua de Made 3D encima y devuelve el Blob final exportable.
 */
export async function stampWatermarkOnImageBlob(blob, opts = {}) {
  if (!blob) return null;
  const state = opts.state && typeof opts.state === 'object' ? opts.state : null;
  if (state) state.applied = false;
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    return blob;
  }
  let decoded = null;
  try {
    decoded = await decodeBlobToImageSource(blob);
  } catch (err) {
    console.warn('[Made3D] No se pudo decodificar el render para la marca de agua:', err);
    return blob;
  }
  if (!decoded || !decoded.source) return blob;
  try {
    const w = Math.max(1, Math.round(decoded.width || Number(opts.width) || 1));
    const h = Math.max(1, Math.round(decoded.height || Number(opts.height) || 1));
    const mimeType = opts.mimeType || blob.type || 'image/png';
    const quality = opts.quality ?? 0.94;
    const isJpeg = mimeType === 'image/jpeg';

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx =
      canvas.getContext?.('2d', isJpeg ? { alpha: false } : undefined) ||
      canvas.getContext?.('2d');
    if (!ctx || typeof ctx.drawImage !== 'function') {
      console.warn(`[Made3D] El navegador no permite un lienzo de ${w}×${h} para la marca de agua.`);
      return blob;
    }

    if (typeof ctx.setTransform === 'function') ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    if ('filter' in ctx) ctx.filter = 'none';
    if ('imageSmoothingEnabled' in ctx) ctx.imageSmoothingEnabled = true;

    if (isJpeg) {
      ctx.fillStyle = '#000000';
      ctx.fillRect?.(0, 0, w, h);
    } else if (typeof ctx.clearRect === 'function') {
      ctx.clearRect(0, 0, w, h);
    }

    ctx.drawImage(decoded.source, 0, 0, w, h);
    drawMade3dWatermark(ctx, w, h, { opacity: opts.opacity, text: opts.text });

    const outBlob = await encodeCanvasToBlob(canvas, mimeType, quality);
    if (!outBlob) {
      console.warn('[Made3D] No se pudo re-codificar la imagen con la marca de agua.');
      return blob;
    }
    if (state) state.applied = true;
    return outBlob;
  } finally {
    decoded.cleanup?.();
  }
}
