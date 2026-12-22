import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_STUDIO_PREFERENCES,
  normalizeStudioPreferences,
} from '../editor/ui/studioPreferences.js';
import { readCssWithImports, readModuleBundle } from './helpers/readSource.js';
import {
  MADE3D_WATERMARK_TEXT,
  getWatermarkLayout,
  drawMade3dWatermark,
} from '../src/render/watermark.js';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function createMockCtx() {
  const state = {
    globalAlpha: 1,
    font: '',
    textBaseline: 'alphabetic',
    textAlign: 'start',
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    lineJoin: 'miter',
    lineCap: 'butt',
    shadowColor: 'transparent',
    shadowBlur: 0,
    shadowOffsetX: 0,
    shadowOffsetY: 0,
  };
  const stack = [];
  const drawnChars = [];
  const fills = [];
  const strokes = [];
  const alphas = [];
  let tx = 0;
  let ty = 0;
  let sx = 1;
  let sy = 1;

  return {
    drawnChars,
    fills,
    strokes,
    alphas,
    get globalAlpha() { return state.globalAlpha; },
    set globalAlpha(v) { state.globalAlpha = v; alphas.push(v); },
    get font() { return state.font; },
    set font(v) { state.font = v; },
    get textBaseline() { return state.textBaseline; },
    set textBaseline(v) { state.textBaseline = v; },
    get textAlign() { return state.textAlign; },
    set textAlign(v) { state.textAlign = v; },
    get fillStyle() { return state.fillStyle; },
    set fillStyle(v) { state.fillStyle = v; },
    get strokeStyle() { return state.strokeStyle; },
    set strokeStyle(v) { state.strokeStyle = v; },
    get lineWidth() { return state.lineWidth; },
    set lineWidth(v) { state.lineWidth = v; },
    get lineJoin() { return state.lineJoin; },
    set lineJoin(v) { state.lineJoin = v; },
    get lineCap() { return state.lineCap; },
    set lineCap(v) { state.lineCap = v; },
    get shadowColor() { return state.shadowColor; },
    set shadowColor(v) { state.shadowColor = v; },
    get shadowBlur() { return state.shadowBlur; },
    set shadowBlur(v) { state.shadowBlur = v; },
    get shadowOffsetX() { return state.shadowOffsetX; },
    set shadowOffsetX(v) { state.shadowOffsetX = v; },
    get shadowOffsetY() { return state.shadowOffsetY; },
    set shadowOffsetY(v) { state.shadowOffsetY = v; },
    save() { stack.push({ ...state, tx, ty, sx, sy }); },
    restore() {
      const prev = stack.pop();
      if (!prev) return;
      tx = prev.tx;
      ty = prev.ty;
      sx = prev.sx;
      sy = prev.sy;
      delete prev.tx; delete prev.ty; delete prev.sx; delete prev.sy;
      Object.assign(state, prev);
    },
    translate(x, y) { tx += x * sx; ty += y * sy; },
    scale(x, y) { sx *= x; sy *= y; },
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() {},
    roundRect() {},
    createLinearGradient() {
      return { stops: [], addColorStop(o, c) { this.stops.push([o, c]); } };
    },
    measureText(str) { return { width: String(str).length * 10 }; },
    fill() { fills.push({ x: tx, y: ty, alpha: state.globalAlpha, fillStyle: state.fillStyle }); },
    stroke() { strokes.push({ x: tx, y: ty, alpha: state.globalAlpha, strokeStyle: state.strokeStyle }); },
    fillText(ch, x, y) {
      drawnChars.push({ ch, x: tx + x * sx, y: ty + y * sy, alpha: state.globalAlpha });
    },
  };
}

test('cameraWatermark defaults to true and normalizes booleans cleanly', () => {
  assert.equal(DEFAULT_STUDIO_PREFERENCES.cameraWatermark, true);
  assert.equal(normalizeStudioPreferences({}).cameraWatermark, true);
  assert.equal(normalizeStudioPreferences({ cameraWatermark: false }).cameraWatermark, false);
  assert.equal(normalizeStudioPreferences({ cameraWatermark: 0 }).cameraWatermark, false);
  assert.equal(normalizeStudioPreferences({ cameraWatermark: true }).cameraWatermark, true);
});

test('drawMade3dWatermark renders semi-transparent icon and MADE 3D text in bottom-right corner', () => {
  const ctx = createMockCtx();
  const ok = drawMade3dWatermark(ctx, 1920, 1080);
  assert.equal(ok, true);

  // Restores globalAlpha back to 1
  assert.equal(ctx.globalAlpha, 1);

  // Used semi-transparent alpha while drawing
  assert.ok(ctx.alphas.some((a) => a > 0.3 && a < 0.7));

  // Rendered icon badge + outer hexagon + 3 cube faces (1 border + 4 polygons = 5 strokes)
  assert.equal(ctx.fills.length, 1);
  assert.equal(ctx.strokes.length, 5);
  assert.ok(ctx.fills[0].x > 1920 * 0.65);
  assert.ok(ctx.fills[0].y > 1080 * 0.8);

  // Rendered "MADE 3D" in bottom-right corner
  const joined = ctx.drawnChars.map((c) => c.ch).join('');
  assert.equal(joined, MADE3D_WATERMARK_TEXT);
  for (const ch of ctx.drawnChars) {
    assert.ok(ch.x > 1920 * 0.7 && ch.x < 1920);
    assert.ok(ch.y > 1080 * 0.8 && ch.y < 1080);
    assert.ok(ch.alpha > 0.3 && ch.alpha < 0.7);
  }
});

test('getWatermarkLayout scales proportionally across frame resolutions', () => {
  const hd = getWatermarkLayout(1280, 720);
  const fhd = getWatermarkLayout(1920, 1080);
  const uhd = getWatermarkLayout(3840, 2160);
  assert.ok(hd.iconSize < fhd.iconSize);
  assert.ok(fhd.iconSize < uhd.iconSize);
  assert.ok(hd.fontSize < fhd.fontSize);
  assert.ok(fhd.fontSize < uhd.fontSize);
});

test('studio.html places Marca de agua toggle active by default directly below resolution button', () => {
  const html = fs.readFileSync(path.join(ROOT_DIR, 'studio.html'), 'utf8');
  const vfResStart = html.indexOf('id="vf-res"');
  const vfLabelIdx = html.indexOf('id="vf-label"', vfResStart);
  const vfWmIdx = html.indexOf('id="vf-watermark"', vfResStart);
  assert.ok(vfResStart > 0 && vfLabelIdx > vfResStart && vfWmIdx > vfLabelIdx);

  assert.match(html, /<input type="checkbox" id="vf-watermark" checked/);
  assert.match(html, /<input type="checkbox" id="scene-cam-watermark" checked/);
  assert.match(html, /id="vf-watermark-badge"[\s\S]*MADE 3D/);
  assert.match(html, /Marca de agua/);
});

test('Renderer, VideoRecorder, cameraFilters, dofBlur, and cameraView wire watermark into image and video export', () => {
  const renderer = readModuleBundle(path.join(ROOT_DIR, 'src/render/Renderer.js')) + '\n' + readModuleBundle(path.join(ROOT_DIR, 'src/render/rendererCapture.js'));
  const recorder = fs.readFileSync(path.join(ROOT_DIR, 'src/render/VideoRecorder.js'), 'utf8');
  const cameraFilters = fs.readFileSync(path.join(ROOT_DIR, 'editor/media/cameraFilters.js'), 'utf8');
  const dofBlur = fs.readFileSync(path.join(ROOT_DIR, 'src/render/dofBlur.js'), 'utf8');
  const cameraView = fs.readFileSync(path.join(ROOT_DIR, 'editor/cameraView.js'), 'utf8');
  const sw = fs.readFileSync(path.join(ROOT_DIR, 'sw.js'), 'utf8');

  assert.match(renderer, /drawMade3dWatermark/);
  assert.match(renderer, /_applyCaptureWatermark/);
  assert.match(renderer, /_watermarkState/);
  assert.match(recorder, /this\.watermark = opts\.watermark === true/);
  assert.match(recorder, /drawMade3dWatermark/);
  assert.match(cameraFilters, /drawMade3dWatermark/);
  assert.match(dofBlur, /drawMade3dWatermark/);
  assert.match(cameraView, /watermark:\s*prefs\.cameraWatermark\s*!==\s*false/);
  assert.match(cameraView, /rec\.watermark\s*=\s*readStudioPreferences\(\)\.cameraWatermark\s*!==\s*false/);
  assert.ok(sw.includes("'./src/render/watermark.js'"));
});

test('drawMade3dWatermark resets dirty transform, composite op, and filter before drawing', () => {
  const base = createMockCtx();
  let resetArgs = null;
  base.globalCompositeOperation = 'multiply';
  base.filter = 'blur(8px)';
  base.setTransform = (...args) => { resetArgs = args; };

  assert.equal(drawMade3dWatermark(base, 1280, 720), true);
  assert.deepEqual(resetArgs, [1, 0, 0, 1, 0, 0]);
  assert.ok(base.drawnChars.length === MADE3D_WATERMARK_TEXT.length);
  assert.equal(base.globalAlpha, 1);
});

test('Renderer.captureBlob guarantees watermark is applied exactly once before encoding', async () => {
  const { Renderer } = await import('../src/render/Renderer.js');
  const ctx = createMockCtx();
  let capturedBlob = null;
  const fakeCanvas = {
    width: 1280,
    height: 720,
    getContext: () => ctx,
    toBlob(cb, mime) {
      capturedBlob = { size: 123, type: mime };
      cb(capturedBlob);
    },
  };
  const fakeRenderer = Object.create(Renderer.prototype);
  fakeRenderer.shadowScale = 1;
  fakeRenderer.renderToCanvasAsync = async () => fakeCanvas;

  const blob = await fakeRenderer.captureBlob({}, {}, 1280, 720, { watermark: true, mimeType: 'image/png' });
  assert.equal(blob, capturedBlob);
  assert.equal(ctx.drawnChars.map((c) => c.ch).join(''), MADE3D_WATERMARK_TEXT);
  assert.equal(ctx.fills.length, 1);
});

test('Renderer.captureBlob does not double-draw watermark when renderToCanvasAsync already applied it', async () => {
  const { Renderer } = await import('../src/render/Renderer.js');
  const ctx = createMockCtx();
  const fakeCanvas = {
    width: 1280,
    height: 720,
    getContext: () => ctx,
    toBlob(cb) { cb({ size: 100 }); },
  };
  const fakeRenderer = Object.create(Renderer.prototype);
  fakeRenderer.shadowScale = 1;
  fakeRenderer.renderToCanvasAsync = async (_s, _c, w, h, opts) => {
    fakeRenderer._applyCaptureWatermark(fakeCanvas, w, h, opts);
    return fakeCanvas;
  };

  await fakeRenderer.captureBlob({}, {}, 1280, 720, { watermark: true });
  assert.equal(ctx.fills.length, 1);
  assert.equal(ctx.drawnChars.length, MADE3D_WATERMARK_TEXT.length);
});

test('Renderer.captureBlob skips watermark when opts.watermark is false', async () => {
  const { Renderer } = await import('../src/render/Renderer.js');
  const ctx = createMockCtx();
  const fakeCanvas = {
    width: 1280,
    height: 720,
    getContext: () => ctx,
    toBlob(cb) { cb({ size: 100 }); },
  };
  const fakeRenderer = Object.create(Renderer.prototype);
  fakeRenderer.shadowScale = 1;
  fakeRenderer.renderToCanvasAsync = async () => fakeCanvas;

  await fakeRenderer.captureBlob({}, {}, 1280, 720, { watermark: false });
  assert.equal(ctx.fills.length, 0);
  assert.equal(ctx.drawnChars.length, 0);
});

test('Renderer.captureBlob copies to a fresh 2D canvas when rendered canvas has no 2D context', async () => {
  const { Renderer } = await import('../src/render/Renderer.js');
  const prevDocument = globalThis.document;
  const ctx = createMockCtx();
  let drawnSource = null;
  let capturedBlob = null;
  ctx.drawImage = (src) => { drawnSource = src; };
  const webglLikeCanvas = {
    width: 1280,
    height: 720,
    getContext: () => null,
    toBlob(cb) { cb({ size: 50, fromFallback: false }); },
  };
  const fallbackCanvas = {
    width: 0,
    height: 0,
    getContext: (type) => (type === '2d' ? ctx : null),
    toBlob(cb, mime) {
      capturedBlob = { size: 200, type: mime, fromFallback: true };
      cb(capturedBlob);
    },
  };
  globalThis.document = { createElement: () => fallbackCanvas };
  try {
    const fakeRenderer = Object.create(Renderer.prototype);
    fakeRenderer.shadowScale = 1;
    fakeRenderer.renderToCanvasAsync = async () => webglLikeCanvas;

    const blob = await fakeRenderer.captureBlob({}, {}, 1280, 720, { watermark: true, mimeType: 'image/png' });
    assert.equal(blob, capturedBlob);
    assert.equal(drawnSource, webglLikeCanvas);
    assert.equal(fallbackCanvas.width, 1280);
    assert.equal(fallbackCanvas.height, 720);
    assert.equal(ctx.drawnChars.map((c) => c.ch).join(''), MADE3D_WATERMARK_TEXT);
    assert.equal(ctx.fills.length, 1);
  } finally {
    globalThis.document = prevDocument;
  }
});

test('studioPreferences preserves cameraWatermark toggle in memory when storage.setItem fails', async () => {
  const {
    readStudioPreferences,
    updateStudioPreferences,
    resetStudioPreferences,
  } = await import('../editor/ui/studioPreferences.js');
  const staleStorage = {
    getItem: () => JSON.stringify({ cameraWatermark: false }),
    setItem: () => { throw new Error('QuotaExceededError'); },
    removeItem: () => {},
  };
  assert.equal(readStudioPreferences(staleStorage).cameraWatermark, false);
  const updated = updateStudioPreferences({ cameraWatermark: true }, staleStorage);
  assert.equal(updated.cameraWatermark, true);
  assert.equal(readStudioPreferences(staleStorage).cameraWatermark, true);
  resetStudioPreferences(staleStorage);
  assert.equal(readStudioPreferences(staleStorage).cameraWatermark, false);
});

test('stampWatermarkOnImageBlob decodes finished render onto a fresh 2D canvas, stamps watermark on top, and re-encodes', async () => {
  const { stampWatermarkOnImageBlob } = await import('../src/render/watermark.js');
  const prevDocument = globalThis.document;
  const prevCreateImageBitmap = globalThis.createImageBitmap;
  const ctx = createMockCtx();
  const drawOps = [];
  let closed = false;
  let encodedArgs = null;
  ctx.setTransform = (...args) => { drawOps.push(['setTransform', args]); };
  ctx.clearRect = (...args) => { drawOps.push(['clearRect', args]); };
  ctx.fillRect = (...args) => { drawOps.push(['fillRect', args]); };
  ctx.drawImage = (src, x, y, w, h) => { drawOps.push(['drawImage', src, x, y, w, h]); };
  const origFill = ctx.fill.bind(ctx);
  ctx.fill = () => { drawOps.push(['watermarkFill']); origFill(); };

  const fakeBitmap = { width: 1280, height: 720, close() { closed = true; } };
  const outBlob = { size: 4321, type: 'image/png', watermarked: true };
  const freshCanvas = {
    width: 0,
    height: 0,
    getContext: (type) => (type === '2d' ? ctx : null),
    toBlob(cb, mime, quality) {
      encodedArgs = { mime, quality };
      cb(outBlob);
    },
  };

  globalThis.createImageBitmap = async () => fakeBitmap;
  globalThis.document = { createElement: () => freshCanvas };
  try {
    const inputBlob = { size: 1234, type: 'image/png' };
    const result = await stampWatermarkOnImageBlob(inputBlob, { mimeType: 'image/png', quality: 0.94 });
    assert.equal(result, outBlob);
    assert.equal(freshCanvas.width, 1280);
    assert.equal(freshCanvas.height, 720);
    assert.equal(closed, true);
    assert.deepEqual(encodedArgs, { mime: 'image/png', quality: 0.94 });
    const imgIdx = drawOps.findIndex((op) => op[0] === 'drawImage' && op[1] === fakeBitmap);
    const wmIdx = drawOps.findIndex((op) => op[0] === 'watermarkFill');
    assert.ok(imgIdx >= 0 && wmIdx > imgIdx, 'watermark must be drawn strictly after the rendered image');
    assert.equal(ctx.drawnChars.map((c) => c.ch).join(''), MADE3D_WATERMARK_TEXT);
  } finally {
    globalThis.document = prevDocument;
    globalThis.createImageBitmap = prevCreateImageBitmap;
  }
});

test('stampWatermarkOnImageBlob fills black background before drawing JPEG renders', async () => {
  const { stampWatermarkOnImageBlob } = await import('../src/render/watermark.js');
  const prevDocument = globalThis.document;
  const prevCreateImageBitmap = globalThis.createImageBitmap;
  const ctx = createMockCtx();
  const ops = [];
  ctx.fillRect = (...args) => { ops.push(['fillRect', ctx.fillStyle, ...args]); };
  ctx.drawImage = () => { ops.push(['drawImage']); };
  const origFill = ctx.fill.bind(ctx);
  ctx.fill = () => { ops.push(['wm']); origFill(); };

  const fakeCanvas = {
    width: 0,
    height: 0,
    getContext: () => ctx,
    toBlob(cb, mime) { cb({ size: 222, type: mime }); },
  };
  globalThis.createImageBitmap = async () => ({ width: 640, height: 360, close() {} });
  globalThis.document = { createElement: () => fakeCanvas };
  try {
    const out = await stampWatermarkOnImageBlob({ size: 100, type: 'image/jpeg' }, { mimeType: 'image/jpeg', quality: 0.92 });
    assert.equal(out.type, 'image/jpeg');
    assert.deepEqual(ops[0], ['fillRect', '#000000', 0, 0, 640, 360]);
    assert.equal(ops[1][0], 'drawImage');
    assert.equal(ops[2][0], 'wm');
  } finally {
    globalThis.document = prevDocument;
    globalThis.createImageBitmap = prevCreateImageBitmap;
  }
});

test('Renderer.captureBlob skips inline watermark when _deferWatermarkToCaller is true', async () => {
  const { Renderer } = await import('../src/render/Renderer.js');
  const ctx = createMockCtx();
  const fakeCanvas = {
    width: 1280,
    height: 720,
    getContext: () => ctx,
    toBlob(cb) { cb({ size: 100 }); },
  };
  const fakeRenderer = Object.create(Renderer.prototype);
  fakeRenderer.shadowScale = 1;
  fakeRenderer.renderToCanvasAsync = async (_s, _c, w, h, opts) => {
    fakeRenderer._applyCaptureWatermark(fakeCanvas, w, h, opts);
    return fakeCanvas;
  };

  await fakeRenderer.captureBlob({}, {}, 1280, 720, { watermark: true, _deferWatermarkToCaller: true });
  assert.equal(ctx.fills.length, 0);
  assert.equal(ctx.drawnChars.length, 0);
});

test('drawMade3dWatermark falls back to manual rounded rect when ctx.roundRect throws', () => {
  const ctx = createMockCtx();
  let lines = 0;
  ctx.roundRect = () => { throw new Error('roundRect unsupported'); };
  ctx.lineTo = () => { lines++; };
  assert.equal(drawMade3dWatermark(ctx, 1280, 720), true);
  assert.ok(lines >= 8);
  assert.equal(ctx.drawnChars.map((c) => c.ch).join(''), MADE3D_WATERMARK_TEXT);
});

test('cameraView stamps watermark on the render canvas and falls back to stamping the exported blob', () => {
  const cameraView = fs.readFileSync(path.join(ROOT_DIR, 'editor/cameraView.js'), 'utf8');
  const sw = fs.readFileSync(path.join(ROOT_DIR, 'sw.js'), 'utf8');
  assert.match(cameraView, /stampWatermarkOnImageBlob/);
  assert.match(cameraView, /_watermarkState:\s*watermarkState/);
  assert.doesNotMatch(cameraView, /closeRenderPreview\(\{ afterDownload: true \}\)/);
  assert.match(cameraView, /if \(stamped\) blob = stamped;/);
  assert.match(sw, /made3d-studio-static-v\d+/);
});


