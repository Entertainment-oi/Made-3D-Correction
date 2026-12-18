// Pestañas Audio / Vídeo / Imagen de la línea de tiempo.
// Funcionan igual que Filtros: una pestaña por tipo, una barra flotante con las
// acciones (Editar, Dividir, Borrar...) y una ventana para ajustar volumen,
// velocidad, opacidad, etc.
import { sceneStore, timeline, animState } from '../store.js';
import { dom, setStatus } from '../dom.js';
import { history } from '../history.js';
import {
  getActiveTimelineMediaNodes,
  getActiveMediaTrackKind,
  setActiveMediaTrackKind,
  getVideoTimelineLayout,
  drawTimelineCanvas,
  syncAnimationHeader,
} from '../animation/timelineCanvas.js';
import {
  cloneVideoSegments,
  getSegmentSpeed,
  getVideoMediaTotalEnd,
  setVideoSegmentSpeed,
  MIN_SEGMENT_SPEED,
  MAX_SEGMENT_SPEED,
} from './videoSegments.js';
import { syncAllVideoMediaFrames, updateVideoMediaPlane, updateImageMediaPlane } from './videoRuntime.js';
import { syncAllAudioMediaPlayback, updateAudioMediaNode } from './audioRuntime.js';

const KINDS = {
  video: { label: 'Vídeo', color: '#38bdf8' },
  audio: { label: 'Audio', color: '#34d399' },
  image: { label: 'Imagen', color: '#f0abfc' },
};
const ORDER = ['video', 'audio', 'image'];

const $ = (id) => document.getElementById(id);
const make = (tag, props = {}) => Object.assign(document.createElement(tag), props);

function findImageNode() {
  let cur = sceneStore.selected;
  while (cur) {
    if (cur.userData?.imageMedia) return cur;
    cur = cur.parent;
  }
  return null;
}

// Qué hay disponible ahora mismo según lo que está seleccionado.
function available() {
  const { videoNode, audioNode } = getActiveTimelineMediaNodes();
  return {
    video: videoNode?.userData?.videoMedia ? videoNode : null,
    audio: audioNode?.userData?.audioMedia ? audioNode : null,
    image: findImageNode(),
  };
}

const metaOf = (kind, node) =>
  kind === 'audio' ? node?.userData?.audioMedia : kind === 'video' ? node?.userData?.videoMedia : node?.userData?.imageMedia;

function selectedSegment(meta) {
  const segs = Array.isArray(meta?.segments) ? meta.segments : [];
  return segs.find((s) => s.id === meta.selectedSegmentId) || segs[0] || null;
}

// Vuelve a calcular todo lo que depende de los tramos (duración, sonido, cuadro, dibujo).
function refreshAfterSegments(kind, node) {
  const { videoNode, audioNode } = getActiveTimelineMediaNodes();
  timeline.defaultDuration = Math.max(
    0.2,
    getVideoMediaTotalEnd(videoNode?.userData?.videoMedia),
    getVideoMediaTotalEnd(audioNode?.userData?.audioMedia)
  );
  if (kind === 'audio') {
    syncAllAudioMediaPlayback(sceneStore.userObjects, timeline.currentTime, timeline.playing, timeline.speed || 1);
  } else {
    syncAllVideoMediaFrames(node, timeline.currentTime, false);
  }
  syncAnimationHeader();
  drawTimelineCanvas();
}

function setSegments(kind, node, segments, selectedId) {
  const meta = metaOf(kind, node);
  if (!meta) return;
  meta.segments = cloneVideoSegments(segments);
  if (selectedId) meta.selectedSegmentId = selectedId;
  refreshAfterSegments(kind, node);
}

let started = false;
export function initMediaTabs() {
  if (started || typeof requestAnimationFrame !== 'function') return;
  started = true;

  let seen = { video: false, audio: false, image: false };
  let lastKind = null;
  let lastTab = null;
  let signature = '';

  // ---------- Ventana de edición ----------
  const closeWindow = () => $('media-edit-window')?.remove();
  const openWindow = (title) => {
    closeWindow();
    const box = make('div', { id: 'media-edit-window' });
    const head = make('header', { textContent: title });
    head.appendChild(make('button', { type: 'button', textContent: '×', onclick: closeWindow }));
    box.appendChild(head);
    $('viewport-wrap').appendChild(box);
    return box;
  };

  // Control deslizante. `apply(v)` se llama mientras arrastras; `commit(v)` al soltar.
  const slider = (box, label, { min, max, step, value, format }, apply, commit) => {
    const row = make('label');
    const text = make('span', { textContent: label });
    const out = make('b', { textContent: format(value) });
    text.appendChild(out);
    const input = make('input', { type: 'range', min, max, step, value });
    input.oninput = () => {
      const v = Number(input.value);
      out.textContent = format(v);
      apply(v);
    };
    input.onchange = () => commit?.(Number(input.value));
    row.append(text, input);
    box.appendChild(row);
    return input;
  };

  const speedControl = (box, kind, node) => {
    const meta = metaOf(kind, node);
    const seg = selectedSegment(meta);
    if (!seg) return;
    let before = null;
    slider(
      box,
      'Velocidad del tramo',
      { min: MIN_SEGMENT_SPEED, max: MAX_SEGMENT_SPEED, step: 0.05, value: getSegmentSpeed(seg), format: (v) => `${v.toFixed(2)}×` },
      (v) => {
        if (!before) before = { segs: cloneVideoSegments(meta.segments), sel: meta.selectedSegmentId };
        setSegments(kind, node, setVideoSegmentSpeed(meta.segments, seg.id, v), seg.id);
      },
      () => {
        if (!before) return;
        const b = before;
        const after = { segs: cloneVideoSegments(meta.segments), sel: meta.selectedSegmentId };
        before = null;
        history.push({
          type: 'mediaSegments',
          label: kind === 'audio' ? 'Velocidad del audio' : 'Velocidad del vídeo',
          undo: () => setSegments(kind, node, b.segs, b.sel),
          redo: () => setSegments(kind, node, after.segs, after.sel),
        });
      }
    );
    const reset = make('button', { type: 'button', className: 'media-win-btn', textContent: 'Velocidad normal (1×)' });
    reset.onclick = () => {
      const b = { segs: cloneVideoSegments(meta.segments), sel: meta.selectedSegmentId };
      setSegments(kind, node, setVideoSegmentSpeed(meta.segments, seg.id, 1), seg.id);
      const a = { segs: cloneVideoSegments(meta.segments), sel: meta.selectedSegmentId };
      history.push({
        type: 'mediaSegments',
        label: 'Velocidad normal',
        undo: () => setSegments(kind, node, b.segs, b.sel),
        redo: () => setSegments(kind, node, a.segs, a.sel),
      });
      openEditor(kind, node);
    };
    box.appendChild(reset);
  };

  const opacityControl = (box, kind, node) => {
    const meta = metaOf(kind, node);
    let before = null;
    const patch = (v) => (kind === 'image' ? updateImageMediaPlane(node, { opacity: v }) : updateVideoMediaPlane(node, { opacity: v }));
    slider(
      box,
      'Opacidad',
      { min: 0, max: 1, step: 0.01, value: meta.opacity ?? 1, format: (v) => `${Math.round(v * 100)}%` },
      (v) => {
        if (before === null) before = meta.opacity ?? 1;
        patch(v);
      },
      (v) => {
        if (before === null) return;
        const b = before;
        before = null;
        history.push({
          type: 'mediaOpacity',
          label: 'Opacidad',
          undo: () => patch(b),
          redo: () => patch(v),
        });
      }
    );
  };

  const backgroundButton = (box, node) => {
    const b = make('button', { type: 'button', className: 'media-win-btn', textContent: 'Quitar / cambiar fondo (chroma)…' });
    b.onclick = async () => {
      closeWindow();
      const { openMediaEditorForNode } = await import('../ioActions.js');
      void openMediaEditorForNode(node);
    };
    box.appendChild(b);
  };

  const openEditor = (kind, node) => {
    const meta = metaOf(kind, node);
    if (!meta) return;
    const box = openWindow(`Editar ${KINDS[kind].label.toLowerCase()}`);
    if (kind === 'audio') {
      slider(
        box,
        'Volumen',
        { min: 0, max: 1.5, step: 0.01, value: meta.volume ?? 1, format: (v) => `${Math.round(v * 100)}%` },
        (v) => updateAudioMediaNode(node, { volume: v }),
        null
      );
      speedControl(box, kind, node);
      const mute = make('button', { type: 'button', className: 'media-win-btn', textContent: meta.muted ? 'Activar audio' : 'Silenciar' });
      mute.onclick = () => { dom.btnVideoMute?.click(); openEditor(kind, node); };
      box.appendChild(mute);
    } else if (kind === 'video') {
      speedControl(box, kind, node);
      opacityControl(box, kind, node);
      backgroundButton(box, node);
    } else {
      opacityControl(box, kind, node);
      backgroundButton(box, node);
    }
  };

  // ---------- Barra flotante ----------
  const actionsFor = (kind) => {
    const A = {
      edit: ['Editar', (node) => openEditor(kind, node)],
      split: ['Dividir', () => dom.btnVideoSplit?.click(), () => dom.btnVideoSplit?.disabled],
      del: ['Borrar', (node, meta) => {
        if ((meta.segments?.length || 0) > 1) return dom.btnVideoCut?.click();
        void import('../scene/objects.js').then((m) => { closeWindow(); m.deleteSelected(node); });
      }],
      join: ['Juntar', () => dom.btnVideoCloseGaps?.click(), () => dom.btnVideoCloseGaps?.disabled],
      bg: ['Fondo', (node) => backgroundButtonRun(node)],
    };
    if (kind === 'audio') return [A.edit, A.split, A.del, A.join];
    if (kind === 'video') return [A.edit, A.split, A.del, A.join, A.bg];
    return [A.edit, A.bg, A.del];
  };
  const backgroundButtonRun = async (node) => {
    const { openMediaEditorForNode } = await import('../ioActions.js');
    void openMediaEditorForNode(node);
  };

  const mountBar = () => {
    if ($('media-tools')) return;
    const section = $('anim-timeline');
    if (!section) return;
    const bar = make('div', { id: 'media-tools', hidden: true });
    section.parentElement.appendChild(bar);
  };

  const fillBar = (kind, node) => {
    const bar = $('media-tools');
    const key = `${kind}|${node?.id}`;
    if (bar.dataset.key !== key) {
      bar.dataset.key = key;
      bar.replaceChildren(
        ...actionsFor(kind).map(([name, run, isOff], i) => {
          const b = make('button', { type: 'button', textContent: name, className: name === 'Borrar' ? 'is-danger' : '' });
          b.dataset.i = i;
          b.onclick = () => {
            const meta = metaOf(kind, node);
            if (meta) run(node, meta);
          };
          b._off = isOff;
          return b;
        })
      );
    }
    for (const b of bar.children) b.disabled = Boolean(b._off?.());
  };

  // ---------- Pestañas y panel inferior ----------
  const mountTabs = () => {
    const tabs = $('tl-tabs');
    const track = $('anim-tl-track-wrap');
    if (!tabs || !track || $('anim-tl-media')) return Boolean(tabs);
    const lane = make('div', { id: 'anim-tl-media', hidden: true });
    track.append(lane);
    for (const kind of ORDER) {
      const b = make('button', { type: 'button', textContent: KINDS[kind].label, hidden: true });
      b.dataset.tab = kind;
      b.id = `tl-tab-${kind}`;
      b.onclick = () => { animState.tlTab = kind; signature = ''; };
      tabs.appendChild(b);
    }
    return true;
  };

  const info = (kind, node) => {
    const meta = metaOf(kind, node);
    const chips = [];
    const chip = (t) => chips.push(make('span', { textContent: t }));
    chip(node?.name || KINDS[kind].label);
    if (kind === 'audio') {
      chip(`Volumen ${Math.round((meta.volume ?? 1) * 100)}%`);
      if (meta.muted) chip('Silenciado');
    }
    if (kind !== 'image') {
      const seg = selectedSegment(meta);
      if (seg) chip(`Velocidad ${getSegmentSpeed(seg).toFixed(2)}×`);
      chip(`${meta.segments?.length || 0} tramo${(meta.segments?.length || 0) === 1 ? '' : 's'}`);
    }
    if (kind !== 'audio') chip(`Opacidad ${Math.round((meta.opacity ?? 1) * 100)}%`);
    const hint = make('p', {
      textContent: kind === 'image' ? 'Usa Editar para opacidad y fondo' : 'Toca un tramo arriba · usa la barra para editarlo',
    });
    return [...chips, hint];
  };

  const tick = () => {
    requestAnimationFrame(tick);
    mountBar();
    if (!mountTabs()) return;
    const have = available();
    const both = Boolean(have.video && have.audio);

    // Pestañas visibles + saltar a la nueva pestaña cuando aparece un tipo de medio.
    let jumped = false;
    for (const kind of ORDER) {
      const btn = $(`tl-tab-${kind}`);
      if (btn) btn.hidden = !have[kind];
      // Si aparecen varios a la vez (un vídeo con su audio) gana el primero: Vídeo.
      if (have[kind] && !seen[kind] && !jumped) {
        animState.tlTab = kind;
        jumped = true;
      }
      seen[kind] = Boolean(have[kind]);
    }
    let tab = animState.tlTab || 'keys';
    if (ORDER.includes(tab) && !have[tab]) {
      animState.tlTab = tab = 'keys';
      closeWindow();
    }

    // Pista activa del canvas <-> pestaña (en los dos sentidos).
    if (both) {
      const active = getActiveMediaTrackKind();
      if (active !== lastKind && lastKind !== null && ORDER.includes(active) && tab !== active && (tab === 'audio' || tab === 'video')) {
        animState.tlTab = tab = active;
      } else if ((tab === 'audio' || tab === 'video') && tab !== active) {
        setActiveMediaTrackKind(tab);
        syncAnimationHeader();
        drawTimelineCanvas();
      }
      lastKind = getActiveMediaTrackKind();
    } else {
      lastKind = null;
    }
    if (!both && (tab === 'audio' || tab === 'video') && have[tab]) setActiveMediaTrackKind(tab);

    const lane = $('anim-tl-media');
    const scroll = $('anim-tl-scroll');
    const bar = $('media-tools');
    const section = $('anim-timeline');
    const inMedia = ORDER.includes(tab) && have[tab];

    if (lane && scroll) {
      const top = getVideoTimelineLayout(scroll.firstElementChild.clientHeight).kfTop;
      const node = inMedia ? have[tab] : null;
      const meta = node ? metaOf(tab, node) : null;
      const next = `${tab}|${node?.id}|${top}|${JSON.stringify(meta && { v: meta.volume, m: meta.muted, o: meta.opacity, s: meta.segments, sel: meta.selectedSegmentId })}`;
      if (next !== signature || lastTab !== tab) {
        signature = next;
        lastTab = tab;
        lane.hidden = !inMedia;
        lane.style.top = `${top}px`;
        lane.style.setProperty('--fx', KINDS[tab]?.color || '#888');
        if (inMedia) lane.replaceChildren(...info(tab, node));
        for (const b of $('tl-tabs').children) b.classList.toggle('is-active', b.dataset.tab === tab);
        drawTimelineCanvas();
      }
    }

    // La barra va por encima de toda la línea de tiempo, centrada, como la de filtros.
    if (bar) {
      bar.hidden = !inMedia || !section || section.hidden;
      if (!bar.hidden) {
        fillBar(tab, have[tab]);
        bar.style.setProperty('--fx', KINDS[tab].color);
        bar.style.left = `${section.offsetLeft + section.offsetWidth / 2}px`;
        bar.style.top = `${section.offsetTop - bar.offsetHeight - 6}px`;
      } else {
        bar.dataset.key = '';
      }
    }
    if (!inMedia && $('media-edit-window')) closeWindow();
  };
  requestAnimationFrame(tick);
}
