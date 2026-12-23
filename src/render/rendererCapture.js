import { drawMade3dWatermark } from './watermark.js';

const _RGSS_4 = [
  [-0.125, -0.375],
  [0.375, -0.125],
  [-0.375, 0.125],
  [0.125, 0.375],
];

function _halton(index, base) {
  let result = 0;
  let f = 1 / base;
  let i = index;
  while (i > 0) {
    result += f * (i % base);
    i = Math.floor(i / base);
    f /= base;
  }
  return result;
}

export function getSsaaJitterSamples(count) {
  const n = Math.max(1, Math.min(16, Math.round(count || 1)));
  if (n <= 1) return [[0, 0]];
  if (n === 4) return _RGSS_4;
  const pts = new Array(n);
  let sx = 0;
  let sy = 0;
  for (let i = 0; i < n; i++) {
    const x = _halton(i + 1, 2) - 0.5;
    const y = _halton(i + 1, 3) - 0.5;
    pts[i] = [x, y];
    sx += x;
    sy += y;
  }
  const mx = sx / n;
  const my = sy / n;
  for (let i = 0; i < n; i++) {
    pts[i][0] -= mx;
    pts[i][1] -= my;
  }
  return pts;
}

export const captureMethods = {
  _computeTiledCapturePlan(width, height, opts = {}) {
    const reqW = Math.max(1, Math.round(Number(width) || this._w || 1920));
    const reqH = Math.max(1, Math.round(Number(height) || this._h || 1080));
    const maxOpt = opts.maxSize > 0 ? opts.maxSize : 8192;
    const fullW = Math.min(maxOpt, reqW);
    const fullH = Math.min(maxOpt, reqH);
    const caps = this.getCapabilities();
    const gpuCapW = Math.max(256, Math.min(caps.maxTextureSize || 4096, caps.maxRenderbufferSize || 4096, caps.maxViewportWidth || 4096));
    const gpuCapH = Math.max(256, Math.min(caps.maxTextureSize || 4096, caps.maxRenderbufferSize || 4096, caps.maxViewportHeight || 4096));
    const needsTile =
      !opts._isTile &&
      !opts.pixelReadback &&
      !opts.disableTiling &&
      (fullW > gpuCapW || fullH > gpuCapH || fullW > 4096 || fullH > 4096);
    if (!needsTile) return null;

    const safeMemCap = this.isMobile ? 2048 : 3840;
    const tileMaxW = Math.max(256, Math.min(gpuCapW, safeMemCap));
    const tileMaxH = Math.max(256, Math.min(gpuCapH, safeMemCap));
    const cols = Math.max(1, Math.ceil(fullW / tileMaxW));
    const rows = Math.max(1, Math.ceil(fullH / tileMaxH));
    const tiles = [];
    for (let r = 0; r < rows; r++) {
      const y0 = Math.floor((r * fullH) / rows);
      const y1 = Math.floor(((r + 1) * fullH) / rows);
      const th = Math.max(1, y1 - y0);
      for (let c = 0; c < cols; c++) {
        const x0 = Math.floor((c * fullW) / cols);
        const x1 = Math.floor(((c + 1) * fullW) / cols);
        const tw = Math.max(1, x1 - x0);
        tiles.push({ x: x0, y: y0, w: tw, h: th });
      }
    }
    return { fullW, fullH, cols, rows, tiles };
  },

  _beginTiledCaptureSession(scene, camera, plan, opts = {}) {
    const { fullW, fullH } = plan;
    const out = opts.targetCanvas || (typeof document !== 'undefined' ? document.createElement('canvas') : null);
    if (!out) return null;
    if (out.width !== fullW) out.width = fullW;
    if (out.height !== fullH) out.height = fullH;
    const opaque = opts.opaque !== false;
    const outCtx = typeof out.getContext === 'function'
      ? (out._m3dCtx2d || (out._m3dCtx2d = (out.getContext('2d', opaque ? { alpha: false } : undefined) || out.getContext('2d'))))
      : null;
    if (outCtx) {
      if ('imageSmoothingEnabled' in outCtx) outCtx.imageSmoothingEnabled = false;
      if (!opaque) outCtx.clearRect(0, 0, fullW, fullH);
    }

    const tileCanvas = typeof document !== 'undefined'
      ? document.createElement('canvas')
      : { width: 0, height: 0 };

    const hideHelpers = opts.hideHelpers !== false;
    const includeGrid = opts.includeGrid === true;
    const hidden = [];
    if (hideHelpers && scene.traverse) {
      scene.traverse((o) => {
        if (!o) return;
        if (o.isGizmo || o.isTransformGizmo) {
          hidden.push([o, o._vis, true, o.outline]);
          o._vis = false;
          o.outline = false;
        } else if (o.isSkeletonHelper || o.isCameraHelper || (o.isGridHelper && !includeGrid)) {
          hidden.push([o, o.visible, false, undefined]);
          o.visible = false;
        }
      });
    }

    let restoreCapture = null;
    if (typeof opts.onBeforeCapture === 'function') {
      const res = opts.onBeforeCapture(scene, camera);
      if (typeof res === 'function') restoreCapture = res;
    }

    const captureTime = typeof opts.time === 'number' && Number.isFinite(opts.time)
      ? opts.time
      : (performance.now() - this._t0) / 1000;

    return {
      out,
      outCtx,
      tileCanvas,
      hidden,
      restoreCapture,
      captureTime,
    };
  },

  _finishTiledCaptureSession(scene, camera, session, opts = {}) {
    if (typeof opts.onAfterCapture === 'function') {
      try { opts.onAfterCapture(scene, camera); } catch (_) { /* ignore */ }
    }
    if (typeof session.restoreCapture === 'function') {
      try { session.restoreCapture(); } catch (_) { /* ignore */ }
    }
    for (let i = 0; i < session.hidden.length; i++) {
      const [o, vis, isGizmo, prevOutline] = session.hidden[i];
      if (isGizmo) {
        o._vis = vis;
        if (prevOutline !== undefined) o.outline = prevOutline;
      } else {
        o.visible = vis;
      }
    }
    if (opts.viewportCamera && !opts.deferViewportRender) {
      this.render(scene, opts.viewportCamera, { skipAdapt: true, reuseShadowMap: true, time: session.captureTime });
      this._lastRenderToCanvasRenderedViewport = true;
    }
  },

  _buildTileRenderOpts(plan, tile, session, opts = {}) {
    return {
      ...opts,
      _isTile: true,
      targetCanvas: session.tileCanvas,
      time: session.captureTime,
      hideHelpers: false,
      onBeforeCapture: null,
      onAfterCapture: null,
      onFrameReady: null,
      deferViewportRender: true,
      projectionCrop: {
        fullW: plan.fullW,
        fullH: plan.fullH,
        tileX: tile.x,
        tileY: tile.y,
        tileW: tile.w,
        tileH: tile.h,
      },
    };
  },

  _prepareSingleCapture(scene, camera, width = 1920, height = 1080, opts = {}) {
    const clamped = this.clampRenderSize(
      width || this._w || 1920,
      height || this._h || 1080,
      { maxSize: opts.maxSize || 8192, minSize: 1 }
    );
    const w = clamped.width;
    const h = clamped.height;

    const prevW = this._w, prevH = this._h;
    const prevStyle = this._style, prevStyled = this._styled;
    const prevPR = this.pixelRatio, prevAdaptive = this.adaptive, prevRt = this._rt;
    const prevLast = this._last;
    const prevAspect = camera.aspect;
    const prevLeft = camera.left, prevRight = camera.right, prevTop = camera.top, prevBottom = camera.bottom;
    const prevProj = camera.projectionMatrix ? new Float32Array(camera.projectionMatrix.elements) : null;
    const hasNeutralOverride = opts.neutralLighting !== undefined;
    const prevNeutralLighting = this.neutralLighting;
    const hasDetailOverride = opts.detailMapsEnabled !== undefined;
    const prevDetailMaps = this.detailMapsEnabled;
    const hasShadowScaleOverride = opts.shadowScale !== undefined;
    const prevShadowScale = this.shadowScale;
    const hasShadingOverride = opts.shadingMode !== undefined;
    const prevShadingMode = this.shadingMode;

    const out = opts.targetCanvas || (typeof document !== 'undefined' ? document.createElement('canvas') : null);
    if (!out) return null;

    const hideHelpers = opts.hideHelpers !== false;
    const includeGrid = opts.includeGrid === true;
    const hidden = [];
    if (hideHelpers && scene.traverse) {
      scene.traverse((o) => {
        if (!o) return;
        if (o.isGizmo || o.isTransformGizmo) {
          hidden.push([o, o._vis, true, o.outline]);
          o._vis = false;
          o.outline = false;
        } else if (o.isSkeletonHelper || o.isCameraHelper || (o.isGridHelper && !includeGrid)) {
          hidden.push([o, o.visible, false, undefined]);
          o.visible = false;
        }
      });
    }

    const ctx = {
      scene,
      camera,
      opts,
      w,
      h,
      out,
      hidden,
      usedOffscreen: false,
      canvasResized: false,
      restoreCapture: null,
      baseProj: null,
      effectiveSsaa: 1,
      jitters: [[0, 0]],
      captureTime: 0,
      hasNeutralOverride,
      prevNeutralLighting,
      hasDetailOverride,
      prevDetailMaps,
      hasShadowScaleOverride,
      prevShadowScale,
      hasShadingOverride,
      prevShadingMode,
      prevW,
      prevH,
      prevStyle,
      prevStyled,
      prevPR,
      prevAdaptive,
      prevRt,
      prevLast,
      prevAspect,
      prevLeft,
      prevRight,
      prevTop,
      prevBottom,
      prevProj,
    };

    this._lastRenderToCanvasRenderedViewport = false;
    try {
      this._rt = null;
      this.adaptive = false;
      this.pixelRatio = 1;
      this._style = false;
      this._w = w;
      this._h = h;
      if (hasNeutralOverride) {
        this.neutralLighting = Boolean(opts.neutralLighting);
      }
      if (hasDetailOverride) {
        this.detailMapsEnabled = Boolean(opts.detailMapsEnabled);
      }
      if (hasShadowScaleOverride) {
        this.shadowScale = Math.max(0.25, Number(opts.shadowScale) || 1);
      }
      if (hasShadingOverride) {
        this.shadingMode = opts.shadingMode;
      }
      if (typeof opts.onBeforeCapture === 'function') {
        const res = opts.onBeforeCapture(scene, camera);
        if (typeof res === 'function') ctx.restoreCapture = res;
      }

      const wantSsaa = Math.max(1, Math.min(16, Math.round(opts.supersample || 1)));
      const ssaaCapable = Boolean(this.backend && this.backend.supportsNativeSsaa && typeof this.backend.beginOffscreenCapture === 'function');
      const requestedSsaa = ssaaCapable ? wantSsaa : 1;

      const canOffscreen = Boolean(this.backend && typeof this.backend.beginOffscreenCapture === 'function');
      if (canOffscreen && this.backend.supportsOffscreenCapture) {
        ctx.usedOffscreen = this.backend.beginOffscreenCapture(w, h, {
          pixelReadback: Boolean(opts.pixelReadback),
          supersample: requestedSsaa,
          offscreenMsaa: Boolean(opts.offscreenMsaa),
        });
      }
      // Con captura offscreen (SSAA/MSAA o capturas puntuales fuera de grabación directa de canvas)
      // se renderiza en buffers internos y se lee de ahí sin tocar el lienzo visible, evitando estiramiento.
      const wantPreResizeOffscreen =
        requestedSsaa > 1 ||
        Boolean(opts.offscreenMsaa) ||
        (opts.skipTargetCopy !== true && !this._lockedCaptureSize);
      let triedPreResizeOffscreen = false;
      if (!ctx.usedOffscreen && canOffscreen && wantPreResizeOffscreen) {
        triedPreResizeOffscreen = true;
        ctx.usedOffscreen = this.backend.beginOffscreenCapture(w, h, {
          supersample: requestedSsaa,
          offscreenMsaa: Boolean(opts.offscreenMsaa),
          forceResolveRead: true,
        });
      }
      if (!ctx.usedOffscreen) {
        if (this.domElement.width !== w || this.domElement.height !== h) {
          ctx.canvasResized = true;
        }
        if (this.domElement.width !== w) this.domElement.width = w;
        if (this.domElement.height !== h) this.domElement.height = h;
        const gl = this.backend && this.backend.gl;
        const dbMismatch = Boolean(
          gl &&
          ((gl.drawingBufferWidth && gl.drawingBufferWidth !== w) ||
            (gl.drawingBufferHeight && gl.drawingBufferHeight !== h))
        );
        if (
          canOffscreen &&
          ((!triedPreResizeOffscreen && (requestedSsaa > 1 || opts.offscreenMsaa)) || dbMismatch)
        ) {
          ctx.usedOffscreen = this.backend.beginOffscreenCapture(w, h, {
            supersample: requestedSsaa,
            offscreenMsaa: Boolean(opts.offscreenMsaa),
            forceResolveRead: Boolean(opts.offscreenMsaa || requestedSsaa > 1 || dbMismatch),
          });
        }
      }

      const projCrop = opts.projectionCrop;
      const targetAspect = projCrop ? (projCrop.fullW / Math.max(1, projCrop.fullH)) : (w / h);
      if (camera.fov !== undefined) {
        camera.aspect = targetAspect;
        if (camera.updateProjection) camera.updateProjection();
      } else if (camera.left !== undefined) {
        const cx = (prevLeft + prevRight) * 0.5;
        const hh = Math.abs(prevTop - prevBottom) * 0.5 || 1;
        const hw = hh * targetAspect;
        camera.left = cx - hw;
        camera.right = cx + hw;
        if (camera.updateProjection) camera.updateProjection();
      }

      if (projCrop && camera.projectionMatrix) {
        const sx = projCrop.fullW / projCrop.tileW;
        const sy = projCrop.fullH / projCrop.tileH;
        const tx = (projCrop.fullW - 2 * projCrop.tileX - projCrop.tileW) / projCrop.tileW;
        const ty = (2 * projCrop.tileY + projCrop.tileH - projCrop.fullH) / projCrop.tileH;
        const pe = camera.projectionMatrix.elements;
        for (let col = 0; col < 4; col++) {
          const c = col * 4;
          pe[c] = sx * pe[c] + tx * pe[c + 3];
          pe[c + 1] = sy * pe[c + 1] + ty * pe[c + 3];
        }
      }

      ctx.baseProj = camera.projectionMatrix ? new Float32Array(camera.projectionMatrix.elements) : null;
      ctx.effectiveSsaa = (ctx.usedOffscreen && requestedSsaa > 1 && typeof this.backend?.beginSsaaPass === 'function')
        ? requestedSsaa
        : 1;
      ctx.jitters = getSsaaJitterSamples(ctx.effectiveSsaa);
      ctx.captureTime = typeof opts.time === 'number' && Number.isFinite(opts.time)
        ? opts.time
        : (performance.now() - this._t0) / 1000;
      return ctx;
    } catch (err) {
      this._cleanupSingleCapture(ctx);
      throw err;
    }
  },

  _runSingleCapturePass(ctx, p) {
    const { scene, camera, opts, w, h, baseProj, effectiveSsaa, jitters, captureTime, hasDetailOverride, hasShadingOverride } = ctx;
    if (effectiveSsaa > 1) {
      this.backend.beginSsaaPass(p, effectiveSsaa);
    }
    if (baseProj && camera.projectionMatrix) {
      camera.projectionMatrix.elements.set(baseProj);
      const [jx, jy] = jitters[p];
      if (effectiveSsaa > 1 && (jx !== 0 || jy !== 0)) {
        const pe = camera.projectionMatrix.elements;
        const ox = (2 * jx) / w;
        const oy = (2 * jy) / h;
        pe[0] += ox * pe[3];
        pe[4] += ox * pe[7];
        pe[8] += ox * pe[11];
        pe[12] += ox * pe[15];
        pe[1] += oy * pe[3];
        pe[5] += oy * pe[7];
        pe[9] += oy * pe[11];
        pe[13] += oy * pe[15];
      }
    }
    this.render(scene, camera, {
      skipAdapt: true,
      time: captureTime,
      ...(hasDetailOverride ? { detailMapsEnabled: opts.detailMapsEnabled } : {}),
      ...(hasShadingOverride ? { shadingMode: opts.shadingMode } : {}),
      reuseShadowMap: p > 0,
    });
  },

  _applyCaptureWatermark(canvas, w, h, opts) {
    if (!opts || opts.watermark !== true || opts._deferWatermarkToCaller === true || opts._isTile || !canvas) return false;
    if (opts._watermarkState?.applied) return true;
    const cw = canvas.width > 0 ? canvas.width : w;
    const ch = canvas.height > 0 ? canvas.height : h;
    const ctx2d = canvas._m3dCtx2d || (canvas._m3dCtx2d = (
      canvas.getContext?.('2d', opts.opaque ? { alpha: false } : undefined) ||
      canvas.getContext?.('2d')
    ));
    if (ctx2d && drawMade3dWatermark(ctx2d, cw, ch)) {
      if (opts._watermarkState) opts._watermarkState.applied = true;
      return true;
    }
    return false;
  },

  _ensureWatermarkedCanvas(canvas, w, h, opts) {
    if (!opts || opts.watermark !== true || opts._deferWatermarkToCaller === true || opts._isTile || !canvas) return canvas;
    if (opts._watermarkState?.applied) return canvas;
    if (this._applyCaptureWatermark(canvas, w, h, opts)) return canvas;
    if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
      return canvas;
    }
    const cw = Math.max(1, canvas.width > 0 ? canvas.width : Math.round(w || 1));
    const ch = Math.max(1, canvas.height > 0 ? canvas.height : Math.round(h || 1));
    const out = document.createElement('canvas');
    out.width = cw;
    out.height = ch;
    const opaque = opts.opaque !== false;
    const ctx2d = out.getContext?.('2d', opaque ? { alpha: false } : undefined) || out.getContext?.('2d');
    if (!ctx2d || typeof ctx2d.drawImage !== 'function') return canvas;
    out._m3dCtx2d = ctx2d;
    ctx2d.drawImage(canvas, 0, 0, cw, ch);
    if (drawMade3dWatermark(ctx2d, cw, ch)) {
      if (opts._watermarkState) opts._watermarkState.applied = true;
      return out;
    }
    return canvas;
  },

  _completeSingleCapture(ctx) {
    const { opts, usedOffscreen, out, w, h } = ctx;
    if (usedOffscreen && opts.pixelReadback) {
      return out;
    }
    const glIncomplete = Boolean(
      this.backend &&
      this.backend._glCapture &&
      !this.backend._glCapture.blittedToDefault
    );
    const skipTargetCopy = opts.skipTargetCopy === true && !glIncomplete;
    if (!skipTargetCopy) {
      this.backend.copyCanvasTo2D(out, w, h, { opaque: opts.opaque });
      this._applyCaptureWatermark(out, w, h, opts);
    }
    if (typeof opts.onFrameReady === 'function') {
      const capSrc = skipTargetCopy
        ? (usedOffscreen && typeof this.backend.getCaptureCanvas === 'function'
          ? this.backend.getCaptureCanvas()
          : this.domElement)
        : out;
      opts.onFrameReady(capSrc, w, h);
    }
    return out;
  },

  _cleanupSingleCapture(ctx) {
    if (!ctx) return;
    const { scene, camera, opts, hidden } = ctx;
    if (typeof opts.onAfterCapture === 'function') {
      try { opts.onAfterCapture(scene, camera); } catch (_) { /* ignore */ }
    }
    if (typeof ctx.restoreCapture === 'function') {
      try { ctx.restoreCapture(); } catch (_) { /* ignore */ }
    }
    if (ctx.hasNeutralOverride) {
      this.neutralLighting = ctx.prevNeutralLighting;
    }
    if (ctx.hasDetailOverride) {
      this.detailMapsEnabled = ctx.prevDetailMaps;
    }
    if (ctx.hasShadowScaleOverride) {
      this.shadowScale = ctx.prevShadowScale;
    }
    if (ctx.hasShadingOverride) {
      this.shadingMode = ctx.prevShadingMode;
    }
    if (ctx.usedOffscreen && typeof this.backend.endOffscreenCapture === 'function') {
      this.backend.endOffscreenCapture();
    }
    for (let i = 0; i < hidden.length; i++) {
      const [o, vis, isGizmo, prevOutline] = hidden[i];
      if (isGizmo) {
        o._vis = vis;
        if (prevOutline !== undefined) o.outline = prevOutline;
      } else {
        o.visible = vis;
      }
    }
    if (camera.fov !== undefined) {
      camera.aspect = ctx.prevAspect;
      if (camera.updateProjection) camera.updateProjection();
    } else if (camera.left !== undefined) {
      camera.left = ctx.prevLeft;
      camera.right = ctx.prevRight;
      camera.top = ctx.prevTop;
      camera.bottom = ctx.prevBottom;
      if (camera.updateProjection) camera.updateProjection();
    }
    if (ctx.prevProj && camera.projectionMatrix) {
      camera.projectionMatrix.elements.set(ctx.prevProj);
    }
    this._rt = ctx.prevRt;
    this.adaptive = ctx.prevAdaptive;
    this.pixelRatio = ctx.prevPR;
    this._style = ctx.prevStyle;
    this._styled = ctx.prevStyled;
    this._w = ctx.prevW;
    this._h = ctx.prevH;
    this._last = ctx.prevLast;
    // Si el lienzo se redimensionó al tamaño del render, hay que restaurarlo siempre,
    // aunque después se haya usado captura offscreen (p. ej. por dbMismatch); si no, queda estirado.
    if ((!ctx.usedOffscreen || ctx.canvasResized) && !this._lockedCaptureSize) {
      this._resize();
    }
    if (opts.viewportCamera && !opts.deferViewportRender) {
      this.render(scene, opts.viewportCamera, { skipAdapt: true, reuseShadowMap: true, time: opts.time });
      this._lastRenderToCanvasRenderedViewport = true;
    }
  },

  renderToCanvas(scene, camera, width = 1920, height = 1080, opts = {}) {
    if (!scene || !camera || this.isContextLost()) return null;
    if (this.cameraFilter && !camera.userData?._fxBusy) {
      return this.cameraFilter(scene, camera, width, height, opts);
    }

    const tilePlan = this._computeTiledCapturePlan(width, height, opts);
    if (tilePlan) {
      const session = this._beginTiledCaptureSession(scene, camera, tilePlan, opts);
      if (!session) return null;
      try {
        for (let i = 0; i < tilePlan.tiles.length; i++) {
          const tile = tilePlan.tiles[i];
          const cv = this.renderToCanvas(
            scene,
            camera,
            tile.w,
            tile.h,
            this._buildTileRenderOpts(tilePlan, tile, session, opts)
          );
          if (cv && session.outCtx) {
            session.outCtx.drawImage(cv, 0, 0, tile.w, tile.h, tile.x, tile.y, tile.w, tile.h);
          }
          if (typeof opts.onProgress === 'function') {
            opts.onProgress(i + 1, tilePlan.tiles.length);
          }
        }
        this._applyCaptureWatermark(session.out, tilePlan.fullW, tilePlan.fullH, opts);
        if (typeof opts.onFrameReady === 'function') {
          opts.onFrameReady(session.out, tilePlan.fullW, tilePlan.fullH);
        }
        return session.out;
      } finally {
        this._finishTiledCaptureSession(scene, camera, session, opts);
      }
    }

    const ctx = this._prepareSingleCapture(scene, camera, width, height, opts);
    if (!ctx) return null;
    try {
      for (let p = 0; p < ctx.effectiveSsaa; p++) {
        this._runSingleCapturePass(ctx, p);
        if (!opts._isTile && typeof opts.onProgress === 'function') {
          opts.onProgress(p + 1, ctx.effectiveSsaa);
        }
      }
      return this._completeSingleCapture(ctx);
    } finally {
      this._cleanupSingleCapture(ctx);
    }
  },

  _blitRgbaToCanvas(outCanvas, rgba, w, h, opaque = true) {
    if (!outCanvas || !rgba) return false;
    if (outCanvas.width !== w) outCanvas.width = w;
    if (outCanvas.height !== h) outCanvas.height = h;
    const ctx2d = outCanvas._m3dCtx2d || (outCanvas._m3dCtx2d = (
      outCanvas.getContext('2d', opaque ? { alpha: false } : undefined) ||
      outCanvas.getContext('2d')
    ));
    if (!ctx2d || typeof ctx2d.putImageData !== 'function') return false;
    const tightLen = w * h * 4;
    if (rgba.length < tightLen) return false;
    const pixels = new Uint8ClampedArray(tightLen);
    pixels.set(rgba.subarray(0, tightLen));
    if (opaque) {
      for (let i = 3; i < tightLen; i += 4) pixels[i] = 255;
    }
    let imgData;
    if (typeof ImageData === 'function') {
      imgData = new ImageData(pixels, w, h);
    } else if (typeof ctx2d.createImageData === 'function') {
      imgData = ctx2d.createImageData(w, h);
      imgData.data.set(pixels);
    } else {
      return false;
    }
    ctx2d.putImageData(imgData, 0, 0);
    return true;
  },

  async renderToCanvasAsync(scene, camera, width = 1920, height = 1080, opts = {}) {
    if (!scene || !camera || this.isContextLost()) return null;
    const useAutoGpuReadback = Boolean(
      opts.pixelReadback !== true &&
      opts.skipTargetCopy !== true &&
      this.backend?.type === 'webgpu' &&
      typeof this.backend.readOffscreenRgba === 'function'
    );
    const waitTexturesIfPending = async (attempt) => {
      if (
        attempt < 2 &&
        typeof this.backend?.hasPendingTextureUploads === 'function' &&
        this.backend.hasPendingTextureUploads() &&
        typeof this.backend.waitForPendingTextures === 'function'
      ) {
        await this.backend.waitForPendingTextures(5000);
        return true;
      }
      return false;
    };

    const tilePlan = this._computeTiledCapturePlan(width, height, opts);
    if (!tilePlan) {
      const capOpts = useAutoGpuReadback ? { ...opts, pixelReadback: true } : opts;
      const ctx = this._prepareSingleCapture(scene, camera, width, height, capOpts);
      if (!ctx) return null;
      try {
        if (!opts._isTile && typeof opts.onStepProgress === 'function') {
          opts.onStepProgress({ fraction: 0, mode: 'pass', pass: 0, passes: ctx.effectiveSsaa });
        }
        for (let attempt = 0; attempt < 3; attempt++) {
          let restarted = false;
          for (let p = 0; p < ctx.effectiveSsaa; p++) {
            this._runSingleCapturePass(ctx, p);
            if (p === 0 && (await waitTexturesIfPending(attempt))) {
              restarted = true;
              break;
            }
            if (!opts._isTile && typeof opts.onProgress === 'function') {
              opts.onProgress(p + 1, ctx.effectiveSsaa);
            }
            if (!opts._isTile && typeof opts.onStepProgress === 'function') {
              opts.onStepProgress({
                fraction: (p + 1) / ctx.effectiveSsaa,
                mode: 'pass',
                pass: p + 1,
                passes: ctx.effectiveSsaa,
              });
            }
            if (p + 1 < ctx.effectiveSsaa) {
              await new Promise((r) => setTimeout(r, 0));
            }
          }
          if (!restarted) break;
        }
        if (useAutoGpuReadback && ctx.usedOffscreen && ctx.opts.pixelReadback) {
          const img = await this.backend.readOffscreenRgba();
          if (img && img.data) {
            const opaque = opts.opaque !== false && this.backend.alphaMode === 'opaque';
            this._blitRgbaToCanvas(ctx.out, img.data, img.width || ctx.w, img.height || ctx.h, opaque);
          }
          this._applyCaptureWatermark(ctx.out, ctx.w, ctx.h, opts);
          if (typeof opts.onFrameReady === 'function') {
            opts.onFrameReady(ctx.out, ctx.w, ctx.h);
          }
          return ctx.out;
        }
        return this._completeSingleCapture(ctx);
      } finally {
        this._cleanupSingleCapture(ctx);
      }
    }

    const session = this._beginTiledCaptureSession(scene, camera, tilePlan, opts);
    if (!session) return null;
    try {
      const totalTiles = tilePlan.tiles.length;
      if (typeof opts.onStepProgress === 'function') {
        opts.onStepProgress({ fraction: 0, mode: 'tile', tile: 0, tiles: totalTiles, pass: 0, passes: 1 });
      }
      for (let i = 0; i < totalTiles; i++) {
        const tile = tilePlan.tiles[i];
        const baseTileOpts = this._buildTileRenderOpts(tilePlan, tile, session, opts);
        const tileOpts = useAutoGpuReadback ? { ...baseTileOpts, pixelReadback: true } : baseTileOpts;
        const tileCtx = this._prepareSingleCapture(scene, camera, tile.w, tile.h, tileOpts);
        let cv = null;
        if (tileCtx) {
          try {
            for (let attempt = 0; attempt < 3; attempt++) {
              let restarted = false;
              for (let p = 0; p < tileCtx.effectiveSsaa; p++) {
                this._runSingleCapturePass(tileCtx, p);
                if (p === 0 && (await waitTexturesIfPending(attempt))) {
                  restarted = true;
                  break;
                }
                if (typeof opts.onStepProgress === 'function') {
                  opts.onStepProgress({
                    fraction: (i + (p + 1) / tileCtx.effectiveSsaa) / totalTiles,
                    mode: 'tile',
                    tile: i + 1,
                    tiles: totalTiles,
                    pass: p + 1,
                    passes: tileCtx.effectiveSsaa,
                  });
                }
                if (p + 1 < tileCtx.effectiveSsaa) {
                  await new Promise((r) => setTimeout(r, 0));
                }
              }
              if (!restarted) break;
            }
            if (useAutoGpuReadback && tileCtx.usedOffscreen && tileCtx.opts.pixelReadback) {
              const img = await this.backend.readOffscreenRgba();
              if (img && img.data) {
                const opaque = opts.opaque !== false && this.backend.alphaMode === 'opaque';
                this._blitRgbaToCanvas(tileCtx.out, img.data, img.width || tileCtx.w, img.height || tileCtx.h, opaque);
              }
              cv = tileCtx.out;
            } else {
              cv = this._completeSingleCapture(tileCtx);
            }
          } finally {
            this._cleanupSingleCapture(tileCtx);
          }
        }
        if (cv && session.outCtx) {
          session.outCtx.drawImage(cv, 0, 0, tile.w, tile.h, tile.x, tile.y, tile.w, tile.h);
        }
        if (typeof opts.onProgress === 'function') {
          opts.onProgress(i + 1, totalTiles);
        }
        if (i + 1 < totalTiles) {
          await new Promise((r) => setTimeout(r, 0));
        }
      }
      this._applyCaptureWatermark(session.out, tilePlan.fullW, tilePlan.fullH, opts);
      if (typeof opts.onFrameReady === 'function') {
        opts.onFrameReady(session.out, tilePlan.fullW, tilePlan.fullH);
      }
      return session.out;
    } finally {
      this._finishTiledCaptureSession(scene, camera, session, opts);
    }
  },

  async captureBlob(scene, camera, width = 1920, height = 1080, opts = {}) {
    const rw = Math.round(Number(width) || 1920);
    const rh = Math.round(Number(height) || 1080);
    const isHiRes = rw >= 2560 || rh >= 1440;
    const isUltraRes = rw > 4096 || rh > 4096;
    const watermarkState = opts._watermarkState && typeof opts._watermarkState === 'object'
      ? opts._watermarkState
      : { applied: false };
    const capOpts = {
      ...opts,
      _watermarkState: watermarkState,
      detailMapsEnabled: opts.detailMapsEnabled !== undefined ? opts.detailMapsEnabled : true,
      shadowScale: opts.shadowScale !== undefined ? opts.shadowScale : Math.max(this.shadowScale || 1, isUltraRes ? 4 : isHiRes ? 2 : 1.5),
      supersample: opts.supersample !== undefined ? opts.supersample : (isHiRes ? 8 : 4),
      offscreenMsaa: opts.offscreenMsaa !== undefined ? opts.offscreenMsaa : true,
    };
    const cv = await this.renderToCanvasAsync(scene, camera, width, height, capOpts);
    if (!cv) return null;
    let outCv = cv;
    if (capOpts.watermark === true && capOpts._deferWatermarkToCaller !== true && !watermarkState.applied) {
      outCv = this._ensureWatermarkedCanvas(cv, cv.width || rw, cv.height || rh, capOpts);
    }
    if (typeof capOpts.onStepProgress === 'function') {
      capOpts.onStepProgress({ fraction: 1, mode: 'encode' });
    }
    const mime = capOpts.mimeType || 'image/png';
    const quality = capOpts.quality ?? 0.95;
    return await new Promise((resolve) => {
      if (outCv.toBlob) outCv.toBlob((blob) => resolve(blob), mime, quality);
      else resolve(null);
    });
  },

  async createVideoRecorderAsync(scene, camera, width = 1920, height = 1080, opts = {}) {
    const RendererCtor = this.constructor;
    if (!RendererCtor._VideoRecorderClass) {
      const mod = await import('./VideoRecorder.js');
      RendererCtor._VideoRecorderClass = mod.VideoRecorder;
    }
    return new RendererCtor._VideoRecorderClass(this, scene, camera, width, height, opts);
  },

  createVideoRecorder(scene, camera, width = 1920, height = 1080, opts = {}) {
    const RendererCtor = this.constructor;
    const RecorderCtor = opts.VideoRecorder || RendererCtor._VideoRecorderClass;
    if (!RecorderCtor) {
      throw new Error('Made3D: VideoRecorder se carga bajo demanda. Usa `await renderer.createVideoRecorderAsync(...)` o `await loadVideoRecorder()`.');
    }
    return new RecorderCtor(this, scene, camera, width, height, opts);
  },

  async recordVideo(scene, camera, width = 1920, height = 1080, opts = {}) {
    const duration = Math.max(0.2, Number(opts.duration ?? 5));
    const recOpts = opts.mode ? opts : { ...opts, mode: 'fixed' };
    const recorder = await this.createVideoRecorderAsync(scene, camera, width, height, recOpts);
    if (typeof recorder.prepare === 'function') {
      await recorder.prepare();
    }
    if (recorder.mode === 'fixed' && !recorder._useWebCodecs) {
      recorder.mode = 'realtime';
    }
    recorder.start();

    if (recorder.mode === 'fixed' && recorder._useWebCodecs) {
      try {
        return await recorder.runFixedLoop({
          duration,
          viewportCamera: opts.viewportCamera,
          previewIntervalMs: opts.previewIntervalMs ?? 80,
          deferViewportRender: Boolean(opts.viewportCamera),
          signal: opts.signal,
          autoStop: true,
          onStep: typeof opts.onBeforeFrame === 'function'
            ? (fixedDt, simElapsed, frameIdx) => opts.onBeforeFrame(fixedDt, simElapsed, frameIdx)
            : null,
          onFrame: typeof opts.onProgress === 'function'
            ? (info) => opts.onProgress(info.progress, info.elapsed, info.frames)
            : null,
        });
      } catch (err) {
        recorder.cancel();
        throw err;
      }
    }

    return new Promise((resolve, reject) => {
      let lastT = performance.now();
      let stopped = false;

      const finish = () => {
        if (stopped) return;
        stopped = true;
        if (opts.signal) opts.signal.removeEventListener('abort', onAbort);
        recorder.stop().then(resolve, reject);
      };

      const onAbort = () => {
        if (stopped) return;
        stopped = true;
        recorder.cancel();
        reject(new Error('Grabación de video cancelada.'));
      };
      if (opts.signal) {
        if (opts.signal.aborted) {
          onAbort();
          return;
        }
        opts.signal.addEventListener('abort', onAbort, { once: true });
      }

      const step = () => {
        if (stopped || !recorder.recording) return;
        const now = performance.now();
        const dt = Math.min(0.1, (now - lastT) / 1000);
        lastT = now;
        const elapsed = (now - recorder._startTime) / 1000;

        if (typeof opts.onBeforeFrame === 'function') {
          try {
            opts.onBeforeFrame(dt, elapsed, recorder.frames);
          } catch (err) {
            stopped = true;
            recorder.cancel();
            reject(err);
            return;
          }
        }

        recorder.captureFrame(false, { viewportCamera: opts.viewportCamera, time: elapsed });

        if (typeof opts.onProgress === 'function') {
          opts.onProgress(Math.min(1, recorder.elapsed / duration), recorder.elapsed, recorder.frames);
        }

        if (recorder.elapsed >= duration) {
          finish();
          return;
        }
        if (typeof requestAnimationFrame === 'function') requestAnimationFrame(step);
        else setTimeout(step, Math.max(8, Math.round(1000 / recorder.fps)));
      };

      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(step);
      else setTimeout(step, Math.max(8, Math.round(1000 / recorder.fps)));
    });
  },
};
