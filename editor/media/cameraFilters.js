import { Renderer } from '../../src/render/Renderer.js';
import { renderWithDof } from '../../src/render/dofBlur.js';
import { drawMade3dWatermark } from '../../src/render/watermark.js';
import { viewport, cameraView, timeline, animState, setTimelineTab } from '../store.js';
import { getEffectiveClipContext } from '../animation/constants.js';
import { timeToX, drawTimelineCanvas, getVideoTimelineLayout } from '../animation/timelineCanvas.js';
import { setTimelineTime } from '../animation/playback.js';
import { bindScrollbar } from '../ui/scrollbars.js';
import { syncRangeVisual } from '../ui/rangeControls.js';
import { clientToViewportPoint } from '../../made3d.module.js';

const TYPES = {
  blur: ['Desenfoque', (k) => `blur(${8 * k}px)`],
  focus: ['Enfoque cercano', (k) => `blur(${4 * k}px)`],
  bw: ['Blanco y negro', (k) => `grayscale(${k})`],
  sepia: ['Sepia', (k) => `sepia(${k})`],
  vignette: ['Viñeta', () => ''],
  black: ['Fundido a negro', () => ''],
};

// Fuerza 0..1 según la entrada y la salida del bloque.
function amount(f, t) {
  if (t < f.start || t > f.end) return 0;
  return (f.power ?? 1) * Math.min(1, f.in > 0 ? (t - f.start) / f.in : 1, f.out > 0 ? (f.end - t) / f.out : 1);
}
const active = (cam, t) => (cam?.userData?.filters || []).map((f) => [f.type, amount(f, t)]).filter(([, k]) => k > 0.001);
const css = (list) => list.map(([type, k]) => (type === 'focus' ? '' : TYPES[type][1](k))).join(' ').trim();

function shade(ctx, w, h, type, k) {
  let fill = `rgba(0,0,0,${k})`;
  if (type === 'vignette') {
    fill = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.hypot(w, h) / 2);
    fill.addColorStop(0, 'rgba(0,0,0,0)');
    fill.addColorStop(1, `rgba(0,0,0,${0.85 * k})`);
  }
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, w, h);
}

function renderFiltered(scene, camera, width = 1920, height = 1080, opts = {}) {
  const list = active(camera, timeline.currentTime);
  camera.userData._fxBusy = true;
  try {
    if (!list.length) return this.renderToCanvas(scene, camera, width, height, opts);
    const { onFrameReady, watermark, _watermarkState, ...inner } = opts;
    const focus = list.find(([type]) => type === 'focus');
    if (focus) camera.userData.dof = { auto: true, strength: 0.6 * focus[1] };
    const frame = focus
      ? renderWithDof(this, scene, camera, width, height, inner)
      : this.renderToCanvas(scene, camera, width, height, inner);
    if (!frame) return null;
    const out = document.createElement('canvas');
    out.width = width;
    out.height = height;
    const ctx = out.getContext('2d');
    ctx.filter = css(list) || 'none';
    ctx.drawImage(frame, 0, 0, width, height);
    ctx.filter = 'none';
    for (const [type, k] of list) if (type === 'vignette' || type === 'black') shade(ctx, width, height, type, k);
    if (watermark === true && opts._deferWatermarkToCaller !== true && opts.skipTargetCopy !== true) {
      drawMade3dWatermark(ctx, width, height);
      if (_watermarkState) _watermarkState.applied = true;
    }
    if (opts.targetCanvas && opts.targetCanvas !== out && opts.skipTargetCopy !== true) {
      if (opts.targetCanvas.width !== width) opts.targetCanvas.width = width;
      if (opts.targetCanvas.height !== height) opts.targetCanvas.height = height;
      const tCtx = opts.targetCanvas._m3dCtx2d || (opts.targetCanvas._m3dCtx2d = opts.targetCanvas.getContext('2d'));
      if (tCtx) {
        if (typeof tCtx.setTransform === 'function') tCtx.setTransform(1, 0, 0, 1, 0, 0);
        tCtx.globalAlpha = 1;
        tCtx.globalCompositeOperation = 'source-over';
        if ('filter' in tCtx) tCtx.filter = 'none';
        tCtx.drawImage(out, 0, 0, width, height);
      }
      onFrameReady?.(opts.targetCanvas, width, height);
      return opts.targetCanvas;
    }
    onFrameReady?.(out, width, height);
    return out;
  } finally {
    camera.userData._fxBusy = false;
  }
}

const LOOK = { blur: '#7dd3fc', focus: '#a78bfa', bw: '#d4d4d8', sepia: '#d6a35c', vignette: '#64748b', black: '#111827' };
const ROW = 38;

// Primera fila libre (desde la preferida) para que los efectos no se encimen.
function freeLane(list, f, from = 0) {
  let lane = from;
  while (list.some((o) => o !== f && (o.lane || 0) === lane && o.start < f.end && o.end > f.start)) lane++;
  return lane;
}

let started = false;
export function initCameraFilters() {
  if (started || typeof requestAnimationFrame !== 'function') return;
  started = true;
  Renderer.prototype.cameraFilter = renderFiltered;

  const $ = (id) => document.getElementById(id);
  const make = (tag, props = {}) => Object.assign(document.createElement(tag), props);
  const camera = () => {
    const owner = getEffectiveClipContext().owner;
    return owner?.isCamera ? owner : null;
  };
  let selected = null;
  let dragging = false;
  let signature = '';

  const closeWindow = () => $('cam-filter-window')?.remove();
  const openWindow = (title) => {
    closeWindow();
    const box = make('div', { id: 'cam-filter-window' });
    const head = make('header', { textContent: title });
    head.appendChild(make('button', { type: 'button', textContent: '×', onclick: closeWindow }));
    box.appendChild(head);
    $('viewport-wrap').appendChild(box);
    return box;
  };
  const picker = (title, pick) => {
    const box = openWindow(title);
    const grid = make('div', { className: 'fx-grid' });
    for (const [type, [name]] of Object.entries(TYPES)) {
      const item = make('button', { type: 'button', textContent: name });
      item.style.setProperty('--fx', LOOK[type]);
      item.onclick = () => { pick(type); closeWindow(); };
      grid.appendChild(item);
    }
    box.appendChild(grid);
  };
  const editor = (f) => {
    const box = openWindow(TYPES[f.type][0]);
    const len = f.end - f.start;
    for (const [key, label, min, max, value] of [
      ['power', 'Intensidad', 0, 1, f.power ?? 1],
      ['in', 'Entrada (s)', 0, len, f.in],
      ['out', 'Salida (s)', 0, len, f.out],
      ['len', 'Duración (s)', 0.2, Math.max(10, len), len],
    ]) {
      const row = make('label', { textContent: label });
      const input = make('input', { type: 'range', min, max, step: 0.05, value });
      syncRangeVisual(input);
      input.oninput = () => {
        const v = Number(input.value);
        if (key === 'len') f.end = f.start + v;
        else f[key] = v;
        const total = f.end - f.start;
        f.in = Math.min(f.in, total);
        f.out = Math.min(f.out, total - f.in);
      };
      row.appendChild(input);
      box.appendChild(row);
    }
  };

  const actions = {
    Editar: (cam, f) => editor(f),
    Dividir: (cam, f) => {
      const t = timeline.currentTime;
      if (t <= f.start + 0.05 || t >= f.end - 0.05) return;
      const list = cam.userData.filters;
      list.push({ ...f, start: t, in: 0, out: Math.min(f.out, f.end - t) });
      f.end = t;
      f.out = 0;
      f.in = Math.min(f.in, t - f.start);
    },
    Reemplazar: (cam, f) => picker('Reemplazar efecto', (type) => { f.type = type; }),
    Borrar: (cam, f) => {
      cam.userData.filters = cam.userData.filters.filter((o) => o !== f);
      selected = null;
      closeWindow();
    },
  };

  document.addEventListener('click', (e) => {
    if (e.target.closest('#btn-tl-anims')) {
      e.stopPropagation();
      const menu = $('anim-manager-popover');
      if (menu && menu.parentElement !== $('viewport-wrap')) $('viewport-wrap').appendChild(menu);
      $('btn-anim-menu')?.click();
    }
    if (e.target.closest('#btn-tl-filter')) {
      if ($('cam-filter-window')) return closeWindow();
      picker('Efectos de cámara', (type) => {
        const cam = camera();
        if (!cam) return;
        const list = (cam.userData.filters ||= []);
        const start = timeline.currentTime;
        const f = { type, start, end: start + 2, in: 0.5, out: 0.5, power: 1 };
        f.lane = freeLane(list, f);
        list.push(f);
        selected = f;
        setTimelineTab('filters');
      });
    }
  });

  const bar = (cam, f) => {
    const el = make('div', { className: `fx-bar${f === selected ? ' is-selected' : ''}` });
    el.dataset.noTouchScroll = '1';
    el.innerHTML = `<svg preserveAspectRatio="none"><polyline/></svg><span>${TYPES[f.type][0]}</span><i data-d="start"></i><i data-d="end"></i><b data-d="in"></b><b data-d="out"></b>`;
    el.style.setProperty('--fx', LOOK[f.type]);
    const place = () => {
      const x = timeToX(f.start);
      const w = Math.max(56, timeToX(f.end) - x);
      el.style.left = `${x}px`;
      el.style.width = `${w}px`;
      el.style.top = `${(f.lane || 0) * ROW + 2}px`;
      // Los puntos nunca entran en las agarraderas de los extremos.
      const inX = Math.max(22, Math.min(w - 34, timeToX(f.start + f.in) - x));
      const outX = Math.max(inX + 12, Math.min(w - 22, timeToX(f.end - f.out) - x));
      el.querySelector('[data-d=in]').style.left = `${inX}px`;
      el.querySelector('[data-d=out]').style.left = `${outX}px`;
      const svg = el.querySelector('svg');
      svg.setAttribute('viewBox', `0 0 ${w} 34`);
      svg.querySelector('polyline').setAttribute('points', `14,32 ${inX},8 ${outX},8 ${w - 14},32`);
    };
    place();
    let start = null;
    el.onpointerdown = (e) => {
      el.setPointerCapture(e.pointerId);
      dragging = true;
      const mode = e.target.dataset.d || 'move';
      start = { ...f, x: e.clientX, y: e.clientY, mode, lane: f.lane || 0, moved: false };
      if (mode === 'start') el.classList.add('is-trimming', 'is-trim-start');
      else if (mode === 'end') el.classList.add('is-trimming', 'is-trim-end');
      else if (mode === 'move') el.classList.add('is-dragging');
    };
    el.onpointermove = (e) => {
      if (!start) return;
      let dx = e.clientX - start.x;
      let dy = e.clientY - start.y;
      // Teléfono con la interfaz girada 90°.
      if (document.documentElement.classList.contains('is-mobile-landscape-90')) [dx, dy] = [dy, -dx];
      if (!start.moved && Math.hypot(dx, dy) < 5) return;
      start.moved = true;
      const d = dx / (timeToX(1) - timeToX(0));
      const len = start.end - start.start;
      const limit = (v, max) => Math.max(0, Math.min(max, v));
      if (start.mode === 'move') {
        f.start = Math.max(0, start.start + d);
        f.end = f.start + len;
        f.lane = Math.max(0, Math.min(cam.userData.filters.length - 1, start.lane + Math.round(dy / ROW)));
      }
      if (start.mode === 'start') f.start = limit(start.start + d, f.end - 0.2);
      if (start.mode === 'end') f.end = Math.max(f.start + 0.2, start.end + d);
      const total = f.end - f.start;
      if (start.mode === 'in') f.in = limit(start.in + d, total - f.out);
      if (start.mode === 'out') f.out = limit(start.out - d, total - f.in);
      f.in = Math.min(f.in, total);
      f.out = Math.min(f.out, total - f.in);
      place();
      el.scrollIntoView({ block: 'nearest' }); // que no se esconda al bajarlo
    };
    el.onpointerup = el.onpointercancel = () => {
      if (!start) return;
      el.classList.remove('is-trimming', 'is-trim-start', 'is-trim-end', 'is-dragging');
      if (!start.moved) selected = selected === f ? null : f;
      else f.lane = freeLane(cam.userData.filters, f, f.lane || 0);
      start = null;
      dragging = false;
      signature = '';
    };
    return el;
  };

  let fxScrollHandle = null;

  // Mini barra, cabecera plegable y zona con desplazamiento, dentro de la línea de tiempo.
  const mount = () => {
    const lane = $('anim-tl-filters');
    const track = $('anim-tl-track-wrap');
    if (!lane || !track || $('anim-tl-scroll')) return;
    const tools = make('div', { id: 'fx-tools', hidden: true });
    for (const [name, run] of Object.entries(actions)) {
      tools.appendChild(make('button', { type: 'button', textContent: name, onclick: () => {
        const cam = camera();
        if (cam && selected) run(cam, selected);
        signature = '';
      } }));
    }
    const tabs = make('div', { id: 'tl-tabs' });
    for (const [key, label] of [['filters', 'Filtros'], ['keys', 'Keyframes']]) {
      const b = make('button', { type: 'button', textContent: label, onclick: () => { setTimelineTab(key); signature = ''; } });
      b.dataset.tab = key;
      tabs.appendChild(b);
    }
    const scroll = make('div', { id: 'anim-tl-scroll' });
    track.before(scroll);
    scroll.append(track);
    track.append(lane, tabs);
    fxScrollHandle = bindScrollbar(lane, { axis: 'y', touchPanAlways: true, inset: 4, edgeOffset: 2 });

    // En el fondo vacío del panel de filtros:
    // - Un toque (sin mover) deselecciona el filtro.
    // - Arrastre horizontal navega por el tiempo.
    // - Arrastre vertical desplaza el panel (bindScrollbar / rueda) cuando hay más de 4 filtros.
    let bgGesture = null;
    lane.addEventListener('pointerdown', (e) => {
      if (e.target !== lane || e.button === 2) return;
      bgGesture = {
        pointerId: e.pointerId,
        startPt: clientToViewportPoint(e),
        startTime: timeline.currentTime,
        mode: null,
        moved: false,
      };
    });
    lane.addEventListener('pointermove', (e) => {
      if (!bgGesture || e.pointerId !== bgGesture.pointerId) return;
      const pt = clientToViewportPoint(e);
      const dx = pt.x - bgGesture.startPt.x;
      const dy = pt.y - bgGesture.startPt.y;
      if (!bgGesture.mode) {
        if (Math.hypot(dx, dy) < 7) return;
        bgGesture.moved = true;
        if (Math.abs(dx) > Math.abs(dy) * 1.15) {
          bgGesture.mode = 'scrub';
          try { lane.setPointerCapture(e.pointerId); } catch {}
        } else {
          bgGesture.mode = 'scroll';
          return;
        }
      }
      if (bgGesture.mode === 'scrub') {
        e.preventDefault();
        e.stopPropagation();
        const pxPerSec = Math.max(1, timeToX(1) - timeToX(0));
        setTimelineTime(Math.max(0, bgGesture.startTime - dx / pxPerSec));
      }
    });
    const endBgGesture = (e) => {
      if (!bgGesture || e.pointerId !== bgGesture.pointerId) return;
      const finished = bgGesture;
      bgGesture = null;
      if (finished.mode === 'scrub') {
        try {
          if (lane.hasPointerCapture?.(e.pointerId)) lane.releasePointerCapture(e.pointerId);
        } catch {}
      } else if (!finished.moved && e.type === 'pointerup') {
        animState.mediaBarHidden = true;
        document.dispatchEvent(new CustomEvent('tl-deselect'));
      }
    };
    lane.addEventListener('pointerup', endBgGesture);
    lane.addEventListener('pointercancel', endBgGesture);
    lane.addEventListener('wheel', (e) => {
      if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        e.preventDefault();
        const pxPerSec = Math.max(1, timeToX(1) - timeToX(0));
        setTimelineTime(Math.max(0, timeline.currentTime + (e.deltaX || e.deltaY) / pxPerSec));
      } else if (lane.scrollHeight <= lane.clientHeight + 2) {
        // Sin desbordamiento vertical: dejar que el evento pase no aplica, mantenemos sin saltos
        e.stopPropagation();
      } else {
        // Con desbordamiento vertical: scroll nativo del panel de filtros
        e.stopPropagation();
      }
    }, { passive: false });

    // Un toque en un espacio vacío de la línea de tiempo deselecciona.
    document.addEventListener('tl-deselect', () => { selected = null; signature = ''; });
    $('anim-timeline').parentElement.appendChild(tools);
  };

  const tick = () => {
    requestAnimationFrame(tick);
    mount();
    const tab = animState.tlTab || 'keys'; // pestaña compartida: Keyframes, Filtros, Audio, Vídeo, Imagen
    const cam = camera();
    const button = $('btn-tl-filter');
    if (button) button.hidden = !cam;
    const lane = $('anim-tl-filters');
    const scroll = $('anim-tl-scroll');
    if (lane && scroll) {
      const filters = cam?.userData.filters || [];
      if (selected && !filters.includes(selected)) selected = null;
      // Sin filas vacías: un efecto solo baja si hay otro que ocupe la de arriba.
      if (!dragging) {
        const used = [...new Set(filters.map((f) => f.lane || 0))].sort((m, n) => m - n);
        for (const f of filters) f.lane = used.indexOf(f.lane || 0);
      }
      const inFilters = tab === 'filters';
      const top = getVideoTimelineLayout(scroll.firstElementChild.clientHeight).kfTop;
      const next = `${cam?.id}|${timeToX(0)}|${timeToX(1)}|${top}|${tab}|${filters.indexOf(selected)}|${JSON.stringify(filters)}`;
      if (!dragging && next !== signature) {
        signature = next;
        animState.fxHeight = 0;
        lane.hidden = !inFilters;
        lane.style.top = `${top}px`;
        const maxLane = filters.length ? Math.max(...filters.map((f) => f.lane || 0)) : -1;
        let spacer = null;
        if (maxLane >= 0) {
          spacer = make('div', { className: 'fx-scroll-spacer' });
          spacer.style.cssText = `position:absolute;left:0;top:${(maxLane + 1) * ROW + 12}px;width:1px;height:1px;pointer-events:none;`;
        }
        const empty = make('p', { textContent: cam ? 'Toca el embudo para añadir un filtro' : 'Selecciona una cámara para usar filtros' });
        lane.replaceChildren(...(filters.length ? filters.map((f) => bar(cam, f)) : [empty]), ...(spacer ? [spacer] : []), make('em', { className: 'fx-head' }));
        for (const b of $('tl-tabs').children) b.classList.toggle('is-active', b.dataset.tab === tab);
        // La altura depende de cuántos filtros hay (hasta 4 visibles); a partir del 5.º se desplaza con el dedo y barra.
        const extra = inFilters ? Math.min(filters.length, 4) * ROW : 0;
        const section = $('anim-timeline');
        if (extra) section.style.setProperty('height', `min(calc(var(--anim-tl-height, 150px) + ${extra}px), calc(var(--app-vh, 100vh) * 0.7))`, 'important');
        else section.style.removeProperty('height');
        fxScrollHandle?.sync();
        drawTimelineCanvas();
      }
      const head = lane.querySelector('.fx-head');
      if (head) head.style.left = `${timeToX(timeline.currentTime)}px`;
      // La mini barra va por encima de toda la línea de tiempo y la sigue.
      const section = $('anim-timeline');
      const tools = $('fx-tools');
      tools.hidden = !selected || tab !== 'filters' || section.hidden;
      if (!tools.hidden) {
        tools.style.left = `${section.offsetLeft + section.offsetWidth / 2}px`;
        tools.style.top = `${section.offsetTop - tools.offsetHeight - 6}px`;
      }
    }
    // Vista previa en el visor mientras se mira desde la cámara.
    const view = viewport.renderer?.domElement || viewport.renderer?.canvas;
    if (!view?.style) return;
    const list = active(cameraView.activeSceneCam, timeline.currentTime);
    view.style.filter = css(list) || (list.some(([type]) => type === 'focus') ? 'blur(3px)' : '');
    let veil = $('cam-veil');
    if (!veil) {
      veil = document.createElement('div');
      veil.id = 'cam-veil';
      view.after(veil);
    }
    veil.style.background = list
      .map(([type, k]) => type === 'black' ? `linear-gradient(rgba(0,0,0,${k}),rgba(0,0,0,${k}))`
        : type === 'vignette' ? `radial-gradient(transparent 40%, rgba(0,0,0,${0.85 * k}))` : '')
      .filter(Boolean).join(',');
  };
  requestAnimationFrame(tick);
}
