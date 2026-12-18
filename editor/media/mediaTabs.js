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
  getTimelineAudioNodes,
  setActiveAudioNode,
  getAllMediaTimelineEnd,
  drawTimelineCanvas,
  syncAnimationHeader,
} from '../animation/timelineCanvas.js';
import {
  cloneVideoSegments,
  getSegmentSpeed,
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
  // La duración cuenta TODOS los audios (varios pueden sonar a la vez).
  timeline.defaultDuration = Math.max(0.2, getAllMediaTimelineEnd());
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
  let lastSelKey = '';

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

  // ---------- Nombres ----------
  // `node.name` es el nombre que tú ves y organizas (Outliner, línea de tiempo).
  // `meta.name` es el archivo original y NO se toca: así el audio de un vídeo sigue enlazado.
  const refreshNames = async () => {
    signature = '';
    try {
      const [{ renderObjectList }, { syncSelectedUI }, { syncAnimationUI }] = await Promise.all([
        import('../ui/outliner.js'),
        import('../ui/objectInspector.js'),
        import('../animationController.js'),
      ]);
      renderObjectList();
      syncSelectedUI();
      syncAnimationUI();
    } catch {
      // la interfaz se refresca sola en el siguiente cuadro
    }
    syncAnimationHeader();
    drawTimelineCanvas();
  };

  const renameMedia = (kind, node, raw) => {
    const next = String(raw ?? '').trim().slice(0, 80);
    const prev = node.name;
    if (!next || next === prev) return false;
    node.name = next;
    history.push({
      type: 'mediaRename',
      label: `Renombrar ${KINDS[kind].label.toLowerCase()}`,
      undo: () => { node.name = prev; void refreshNames(); },
      redo: () => { node.name = next; void refreshNames(); },
    });
    void refreshNames();
    setStatus(`${KINDS[kind].label} renombrado a "${next}".`);
    return true;
  };

  const nameControl = (box, kind, node, { focus = false } = {}) => {
    const meta = metaOf(kind, node);
    const row = make('label');
    row.appendChild(make('span', { textContent: 'Nombre' }));
    const input = make('input', { type: 'text', value: node.name || '', maxLength: 80, className: 'media-name-input' });
    input.autocomplete = 'off';
    input.onchange = () => {
      renameMedia(kind, node, input.value);
      input.value = node.name || '';
      file.textContent = fileLine();
    };
    // Que las teclas de escribir no disparen atajos del editor.
    input.onkeydown = (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') { e.preventDefault(); input.blur(); }
    };
    input.onkeyup = (e) => e.stopPropagation();
    row.appendChild(input);
    box.appendChild(row);
    const fileLine = () => `Archivo: ${meta?.name || node.name || '—'}`;
    const file = make('p', { className: 'media-file-name', textContent: fileLine() });
    box.appendChild(file);
    if (focus) setTimeout(() => { input.focus(); input.select(); }, 30);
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
    nameControl(box, kind, node);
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

  const openRename = (kind, node) => {
    const box = openWindow(`Renombrar ${KINDS[kind].label.toLowerCase()}`);
    nameControl(box, kind, node, { focus: true });
  };

  // ---------- Barra flotante ----------
  const actionsFor = (kind) => {
    const A = {
      edit: ['Editar', (node) => openEditor(kind, node)],
      name: ['Nombre', (node) => openRename(kind, node)],
      split: ['Dividir', () => dom.btnVideoSplit?.click(), () => dom.btnVideoSplit?.disabled],
      del: ['Borrar', (node, meta) => {
        if ((meta.segments?.length || 0) > 1) return dom.btnVideoCut?.click();
        void import('../scene/objects.js').then((m) => { closeWindow(); m.deleteSelected(node); });
      }],
      join: ['Juntar', () => dom.btnVideoCloseGaps?.click(), () => dom.btnVideoCloseGaps?.disabled],
      bg: ['Fondo', (node) => backgroundButtonRun(node)],
    };
    if (kind === 'audio') return [A.edit, A.name, A.split, A.del, A.join];
    if (kind === 'video') return [A.edit, A.name, A.split, A.del, A.join, A.bg];
    return [A.edit, A.name, A.bg, A.del];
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
    const chip = (t, cls) => chips.push(make('span', { textContent: t, className: cls || '' }));

    // Varios audios: una ficha por pista para elegir cuál editar (todas suenan a la vez).
    if (kind === 'audio') {
      const all = getTimelineAudioNodes();
      if (all.length > 1) {
        const picker = make('div', { className: 'media-track-picker' });
        for (const n of all) {
          const b = make('button', { type: 'button', textContent: n.name || 'Audio', title: n.userData?.audioMedia?.name || '' });
          b.classList.toggle('is-active', n === node);
          b.onclick = () => {
            setActiveAudioNode(n);
            setActiveMediaTrackKind('audio');
            signature = '';
            closeWindow();
            syncAnimationHeader();
            drawTimelineCanvas();
          };
          picker.appendChild(b);
        }
        chips.push(picker);
      }
    }

    chip(node?.name || KINDS[kind].label, 'media-chip-name');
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
      textContent:
        kind === 'image'
          ? 'Usa Editar para opacidad y fondo · Nombre para organizar'
          : kind === 'audio' && getTimelineAudioNodes().length > 1
          ? 'Todas las pistas suenan a la vez · toca un tramo para elegir la pista · Nombre para renombrar'
          : 'Toca un tramo arriba · usa la barra para editarlo · Nombre para renombrar',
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

    // Al cambiar de pestaña o de elemento vuelve a quedar seleccionado (barra visible).
    const selKey = inMedia ? `${tab}|${have[tab]?.id}` : '';
    if (selKey !== lastSelKey) {
      lastSelKey = selKey;
      animState.mediaBarHidden = false;
    }
    // Tocar el fondo del panel selecciona / deselecciona (como en Filtros).
    if (lane && !lane._tapBound) {
      lane._tapBound = true;
      lane.addEventListener('pointerdown', (e) => {
        if (e.target !== lane && e.target.tagName !== 'P') return;
        animState.mediaBarHidden = !animState.mediaBarHidden;
        if (animState.mediaBarHidden) closeWindow();
      });
    }

    if (lane && scroll) {
      const top = getVideoTimelineLayout(scroll.firstElementChild.clientHeight).kfTop;
      const node = inMedia ? have[tab] : null;
      const meta = node ? metaOf(tab, node) : null;
      const names = tab === 'audio' ? getTimelineAudioNodes().map((n) => `${n.id}:${n.name}`).join(',') : '';
      const next = `${tab}|${node?.id}|${node?.name}|${names}|${top}|${JSON.stringify(meta && { v: meta.volume, m: meta.muted, o: meta.opacity, s: meta.segments, sel: meta.selectedSegmentId })}`;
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
      bar.hidden = !inMedia || !section || section.hidden || Boolean(animState.mediaBarHidden);
      if (!bar.hidden) {
        fillBar(tab, have[tab]);
        bar.style.setProperty('--fx', KINDS[tab].color);
        bar.style.left = `${section.offsetLeft + section.offsetWidth / 2}px`;
        bar.style.top = `${section.offsetTop - bar.offsetHeight - 6}px`;
      } else {
        bar.dataset.key = '';
      }
    }
    if ((!inMedia || animState.mediaBarHidden) && $('media-edit-window')) closeWindow();
  };
  requestAnimationFrame(tick);
}
