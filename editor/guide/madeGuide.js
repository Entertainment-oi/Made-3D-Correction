/**
 * Made, la mascota guía de la plantilla "Hidráulicos".
 * Se puede arrastrar y no se cierra: al tocarla crece y abre su menú.
 * Independiente de la mascota de racha (floatingPet.js).
 */
import { BoxGeometry, CylinderGeometry, SphereGeometry, StandardMaterial, Mesh, Object3D } from '../../made3d.module.js';
import { collectHydraulicAssemblies, applyHydraulicAssembly } from '../../src/modules/rigging.js';
import { viewport, sceneStore, markUserNode, isInScene } from '../store.js';
import { selectObject, focusOnObject, markViewportDirty } from '../viewport.js';
import { renderObjectList } from '../ui/outliner.js';
import { openRightDock } from '../ui/rightDock.js';
import { markProjectDirty, projectState } from '../projectController.js';
import { rectToLogicalTutorialRect } from '../ui/tutorial.js';

const POS_KEY = 'made3d:guide-pos';

const FACE = `<svg viewBox="0 0 64 64" aria-hidden="true">
<polygon points="32,3 57,17.5 57,46.5 32,61 7,46.5 7,17.5" fill="#0d0e12" stroke="#8ea4e0" stroke-width="3.5" stroke-linejoin="round"/>
<polygon points="32,11 49,21 32,31 15,21" fill="#fde68a"/>
<polygon points="15,21 32,31 32,52 15,42" fill="#f59e0b"/>
<polygon points="32,31 49,21 49,42 32,52" fill="#d97706"/>
<g class="mg-eyes" fill="#0d0e12"><ellipse cx="24" cy="34" rx="3" ry="4.5"/><ellipse cx="40" cy="34" rx="3" ry="4.5"/></g>
<path d="M27 43 Q32 48 37 43" fill="none" stroke="#0d0e12" stroke-width="2.6" stroke-linecap="round"/>
</svg>`;

/* n = número de la estación en la plantilla */
const VARIANTS = [
  ['R + R', 7, 'Bisagra en las dos puntas. Cada R gira en un solo plano, como una puerta. Sirve para compuertas y brazos que no deben ladearse.'],
  ['R + R2', 5, 'Una punta es bisagra (R) y la otra gira libre (R2). Es la combinación del pistón listo.'],
  ['R2 + R2', 6, 'Las dos puntas giran libres, como rótulas. Úsala si las piezas se mueven en cualquier dirección.'],
  ['Nada + Nada', 9, 'Sin juntas verdes: el pistón solo se desliza, se estira y se encoge.'],
  ['R2 + Nada', 10, 'Solo una punta gira libre. La otra sigue a su pieza padre.'],
  ['R + Nada', 11, 'Solo una punta hace de bisagra. La otra sigue a su pieza padre.'],
  ['Telescópico', 8, 'Tiene varios tubos intermedios, así alcanza más largo. En el asistente agrega un "Intermedio" por cada tubo.'],
  ['Dos pistones', 12, 'Dos pistones sostienen la misma pieza y se detiene cuando cualquiera llega a su tope.'],
  ['Motor', 13, 'Cuatro cilindros movidos por un cigüeñal. Dale Play en la línea de tiempo para verlo.'],
];

const EXAMPLES = [
  ['Brazo grúa', 1, 'La viga amarilla gira en su bisagra R. Selecciónala y usa Rotar.'],
  ['Excavadora', 2, 'Dos pistones en cadena: uno mueve la pluma y otro el brazo.'],
  ['Compuerta', 3, 'Una tapa con bisagra que el pistón abre y cierra.'],
  ['Elevador', 4, 'Sube y baja en línea recta, sin girar.'],
];

export function initMadeGuide() {
  if (typeof document === 'undefined' || document.getElementById('made-guide')) return;
  let tries = 0;
  const wait = setInterval(() => {
    tries += 1;
    const isTemplate =
      projectState.currentProject?.template === 'hydraulic' ||
      (viewport.scene && collectHydraulicAssemblies(viewport.scene).some((r) => String(r.rigId).startsWith('tpl_hyd_')));
    if (isTemplate) {
      clearInterval(wait);
      mountGuide();
    } else if (tries > 60) clearInterval(wait);
  }, 500);
}

function mountGuide() {
  const layer = el('div', 'mg-layer');
  layer.id = 'made-guide';
  const ring = el('div', 'mg-ring');
  ring.hidden = true;
  const bubble = el('div', 'mg-bubble');
  bubble.hidden = true;
  bubble.setAttribute('aria-live', 'polite');
  const mascot = el('button', 'mg-mascot');
  mascot.type = 'button';
  mascot.setAttribute('aria-label', 'Made, tu guía de hidráulicos');
  mascot.innerHTML = FACE;
  layer.append(ring, bubble, mascot);
  document.body.appendChild(layer);
  layer.addEventListener('pointerdown', (e) => e.stopPropagation());

  let pos = { x: 0.14, y: 0.6 };
  try { pos = JSON.parse(localStorage.getItem(POS_KEY)) || pos; } catch (_) {}

  let lesson = null; // {parts, baseline, wizardSeen}
  let lastTarget = null;
  let lastHtml = '';

  /* ---------- Posición y arrastre ---------- */
  const logical = (rect) => rectToLogicalTutorialRect(rect);
  const size = () => ({ w: layer.clientWidth || innerWidth, h: layer.clientHeight || innerHeight });
  const clamp = (v, a, b) => Math.max(a, Math.min(Math.max(a, b), v));

  function place() {
    const { w, h } = size();
    const s = mascot.offsetWidth || 64;
    let x = clamp(pos.x * w - s / 2, 6, w - s - 6);
    const y = clamp(pos.y * h - s / 2, 6, h - s - 6);
    // Cuánto tapa un rectángulo {x,y,w,h} a un elemento de la app.
    const boxOf = (node) => {
      if (!node?.isConnected || !node.getClientRects().length) return null;
      const r = logical(node.getBoundingClientRect());
      return { x: r.left - 6, y: r.top - 6, w: r.width + 12, h: r.height + 12 };
    };
    const over = (p, q) => q ? Math.max(0, Math.min(p.x + p.w, q.x + q.w) - Math.max(p.x, q.x))
      * Math.max(0, Math.min(p.y + p.h, q.y + q.h) - Math.max(p.y, q.y)) : 0;
    const target = boxOf(lastTarget);
    const wizard = boxOf(document.querySelector('#hydraulic-wizard-panel:not([hidden])'));
    // Ni la mascota puede quedar encima del botón señalado: se hace a un lado.
    if (target && over({ x, y, w: s, h: s }, target)) {
      x = target.x > s + 12 ? target.x - s - 6 : clamp(target.x + target.w + 6, 6, w - s - 6);
    }
    mascot.style.left = `${x}px`;
    mascot.style.top = `${y}px`;
    if (bubble.hidden) return;
    const bw = bubble.offsetWidth;
    const bh = bubble.offsetHeight;
    const me = { x, y, w: s, h: s };
    const mid = clamp(y + s / 2 - bh / 2, 6, h - bh - 6);
    const spots = [[x + s + 8, mid], [x - bw - 8, mid], [6, 6], [6, h - bh - 6], [w - bw - 6, 6], [w - bw - 6, h - bh - 6]];
    let best = null;
    for (const [sx, sy] of spots) {
      const p = { x: clamp(sx, 6, w - bw - 6), y: clamp(sy, 6, h - bh - 6), w: bw, h: bh };
      // El botón señalado pesa más que todo; luego el asistente, la mascota y la distancia.
      const cost = over(p, target) * 1000 + over(p, wizard) * 4 + over(p, me) * 8 + Math.hypot(p.x - x, p.y - y);
      if (!best || cost < best.cost) best = { ...p, cost };
    }
    bubble.style.left = `${best.x}px`;
    bubble.style.top = `${best.y}px`;
  }

  const point = (e) => {
    const r = logical({ left: e.clientX, top: e.clientY, width: 0, height: 0 });
    return { x: r.left, y: r.top };
  };
  let drag = null;
  mascot.addEventListener('pointerdown', (e) => {
    const p = point(e);
    drag = { id: e.pointerId, p, x: pos.x, y: pos.y, moved: false };
    mascot.setPointerCapture?.(e.pointerId);
  });
  mascot.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const p = point(e);
    const dx = p.x - drag.p.x;
    const dy = p.y - drag.p.y;
    if (Math.hypot(dx, dy) > 8) drag.moved = true;
    if (!drag.moved) return;
    const { w, h } = size();
    pos = { x: clamp(drag.x + dx / w, 0, 1), y: clamp(drag.y + dy / h, 0, 1) };
    place();
  });
  const endDrag = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const { moved } = drag;
    drag = null;
    if (moved) {
      try { localStorage.setItem(POS_KEY, JSON.stringify(pos)); } catch (_) {}
    } else if (e.type === 'pointerup') toggle();
  };
  mascot.addEventListener('pointerup', endDrag);
  mascot.addEventListener('pointercancel', endDrag);
  // Teclado (Enter / espacio). Los toques ya se manejan arriba.
  mascot.addEventListener('click', (e) => { if (e.detail === 0) toggle(); });

  /* ---------- Globo ---------- */
  function toggle() {
    if (!bubble.hidden) return hide();
    mascot.classList.add('is-big');
    if (lesson) { bubble.hidden = false; lastHtml = ''; tick(); }
    else menu();
    setTimeout(place, 220);
  }
  function hide() {
    bubble.hidden = true;
    mascot.classList.remove('is-big');
    setTarget(null);
    setTimeout(place, 220);
  }

  function say(text, options = []) {
    const key = text + options.map((o) => o[0]).join('|');
    if (key !== lastHtml) {
      lastHtml = key;
      bubble.innerHTML = '';
      const p = el('p');
      p.textContent = text;
      const box = el('div', 'mg-options');
      for (const [label, fn] of options) {
        const b = el('button', 'mg-option');
        b.type = 'button';
        b.textContent = label;
        b.addEventListener('click', fn);
        box.appendChild(b);
      }
      bubble.append(p, box);
      bubble.scrollTop = 0;
    }
    bubble.hidden = false;
    place();
  }

  const stop = () => { lesson = null; setTarget(null); };
  const back = ['Volver al menú', () => menu()];

  function menu() {
    stop();
    say('¡Hola! Soy Made. Bienvenido a la plantilla de hidráulicos: aquí aprendes a crear pistones y a hacer que muevan tus piezas. ¿Qué quieres hacer?', [
      ['¿Qué es un hidráulico?', basics],
      ['Crear uno paso a paso', startLesson],
      ['Para qué sirve cada botón', () => buttonTour(0)],
      ['Conocer las variantes', () => list('Cada variante cambia cómo giran las puntas. Elige una:', VARIANTS)],
      ['Ver los ejemplos', () => list('Estos son mecanismos ya armados:', EXAMPLES)],
      ['Ocultar el texto', hide],
    ]);
  }

  function basics() {
    say('Es un pistón que une dos piezas. Punto A es donde empieza y punto B donde termina. Entre ellos van los tubos (Intermedios), que se deslizan uno dentro de otro. Las juntas verdes R y R2 dicen cómo pueden girar las puntas, y los topes Mín y Máx, cuánto puede encogerse o estirarse.', [
      ['Crear uno paso a paso', startLesson],
      back,
    ]);
  }

  function list(text, items) {
    stop();
    say(text, [...items.map((item) => [item[0], () => show(item, text, items)]), back]);
  }

  function show([label, n, info], text, items) {
    const station = sceneStore.userObjects.find((o) => String(o.name).startsWith(`${n}. `) && isInScene(o));
    if (station) { selectObject(station); focusOnObject(station); }
    say(
      station ? `${label} (estación ${n}). ${info}` : `${label}. ${info} No encontré la estación ${n}; quizá la borraste o le cambiaste el nombre.`,
      [['Ver otra', () => list(text, items)], ['Crear uno paso a paso', startLesson], back]
    );
  }

  /* ---------- Recorrido de botones ---------- */
  const TOUR = [
    ['[data-mode="select"]', 'Cursor: toca una pieza para seleccionarla.'],
    ['[data-mode="translate"]', 'Mover: arrastra las flechas para cambiar de lugar la pieza. Úsalo para estirar un pistón.'],
    ['[data-mode="rotate"]', 'Rotar: gira la pieza. Úsalo en las piezas con bisagra R.'],
    ['[data-mode="scale"]', 'Escalar: cambia el tamaño de la pieza.'],
    ['#btn-right-dock-edge, #btn-right-dock-collapse', 'Panel derecho: ahí están la lista de piezas y las propiedades. En Objeto, la pestaña Restricciones tiene el modo Rápido para crear hidráulicos.'],
  ];
  function buttonTour(i) {
    stop();
    const [sel, text] = TOUR[i];
    setTarget(firstVisible(sel));
    say(text, [
      i < TOUR.length - 1 ? ['Siguiente botón', () => buttonTour(i + 1)] : ['Crear uno paso a paso', startLesson],
      back,
    ]);
  }

  /* ---------- Lección ---------- */
  function startLesson() {
    stop();
    lesson = { parts: null, baseline: null };
    mascot.classList.remove('is-big');
    lastHtml = '';
    tick();
  }

  function tick() {
    if (!lesson || bubble.hidden) return;
    const { parts } = lesson;
    const quit = ['Salir de la lección', menu];

    if (!parts || !Object.values(parts).every(isInScene)) {
      setTarget(null);
      return say('Vamos a crear uno juntos. Primero te pongo una mini grúa sin armar: base, viga amarilla, bola naranja (A), bola azul (B) y dos tubos.', [
        ['Poner la grúa', () => { lesson.parts = createPracticeParts(); tick(); }],
        quit,
      ]);
    }

    const wiz = document.getElementById('hydraulic-wizard-panel');
    const open = Boolean(wiz && !wiz.hidden);
    const count = collectHydraulicAssemblies(viewport.scene).length;

    if (!open) {
      if (lesson.baseline !== null && lesson.wizardSeen && count > lesson.baseline) return finished();
      lesson.baseline = count;
      return guideToWizard(quit);
    }
    lesson.wizardSeen = true;

    if (wiz.classList.contains('is-minimized')) {
      setTarget(wiz.querySelector('.hyd-icon-btn'));
      return say('El asistente está minimizado. Toca ▢ para abrirlo.', [quit]);
    }

    const rows = [...wiz.querySelectorAll('.hyd-chain-list .hyd-row-card')];
    const rowsOf = (cls) => rows.filter((r) => r.querySelector(`.hyd-slot-badge.${cls}`));
    const empty = (r) => r.querySelector('.hyd-slot-name.is-empty');

    const bind = (row, part, text) => {
      if (sceneStore.selected === part) {
        setTarget(row.querySelector('.hyd-bind-btn'));
        return say(`${text} Ya está seleccionada: toca Vincular.`, [quit]);
      }
      setTarget(null);
      return say(`${text} Tócala en la escena, o pide que te la seleccione.`, [
        ['Selecciónala por mí', () => { selectObject(part); tick(); }],
        quit,
      ]);
    };
    const addFromPlus = (label, text, shown = label) => {
      const item = [...wiz.querySelectorAll('.hyd-dropdown-item')].find((b) => b.textContent.startsWith(label));
      setTarget(item || wiz.querySelector('.hyd-plus-btn'));
      say(item ? `${text} Ahora elige "${shown}".` : `${text} Toca el + de "Cadena de piezas".`, [quit]);
    };

    const a = rowsOf('is-a')[0];
    const b = rowsOf('is-b')[0];
    if (a && empty(a)) return bind(a, parts.a, 'El punto A es el inicio: usa la bola naranja.');
    if (b && empty(b)) return bind(b, parts.b, 'El punto B es el final: usa la bola azul.');

    const mids = rowsOf('is-m');
    const blank = mids.findIndex(empty);
    if (blank >= 0) return bind(mids[blank], blank === 0 ? parts.barrel : parts.rod, blank === 0 ? 'Este intermedio es el tubo grueso.' : 'Este intermedio es el tubo delgado.');
    if (mids.length < 2) return addFromPlus('Intermedio', mids.length ? 'Falta el tubo delgado.' : 'Ahora los tubos.');
    const hinge = rowsOf('is-r')[0];
    if (!hinge) return addFromPlus('R (', 'Ahora la bisagra para que la viga amarilla pueda girar.', 'R (1 eje)');
    const slot = hinge.querySelector('.hyd-slot-name');
    // Lista cuando está unida a un modelo (no a un punto A/B).
    if (empty(hinge) || slot.textContent.startsWith('En ')) {
      const model = [...hinge.querySelectorAll('.hyd-mode-btn')].find((x) => x.textContent === 'Modelo');
      if (!model) {
        setTarget(hinge.querySelector('.hyd-menu-btn'));
        return say('Abre las opciones de la bisagra con el botón ≡.', [quit]);
      }
      if (!model.classList.contains('is-on')) {
        setTarget(model);
        return say('Toca "Modelo": la bisagra irá en una pieza, no en la bola.', [quit]);
      }
      return bind(hinge, parts.arm, 'La bisagra va en la viga amarilla.');
    }

    const save = document.querySelector('#hyd-save-pill .hyd-save-go, #hyd-save-pill .hyd-save-open');
    setTarget(save);
    say('¡Ya está completo! Toca "Guardar", abajo a la izquierda.', [quit]);
  }

  function guideToWizard(quit) {
    const step = (target, text, extra = []) => {
      setTarget(target);
      say(text, [...extra, quit]);
    };
    const button = firstVisible('#btn-constraint-open-wizard');
    if (button) return step(button, 'Toca "Crear nuevo hidráulico (Asistente)".');
    const quick = firstVisible('#btn-constraints-mode-quick');
    if (quick) return step(quick, 'Toca "Rápido": es la forma guiada.');
    const tab = document.getElementById('tab-btn-obj-constraints');
    const docked = /has-right-dock-(open|overlay)/.test(document.documentElement.className);
    if (!docked) {
      // La línea de tiempo puede tapar la pestaña del borde: se ofrece abrirlo directo.
      return step(firstVisible('#btn-right-dock-edge'), 'Abre el panel derecho (la pestañita de la orilla).', [
        ['Ábrelo por mí', () => { openRightDock({ view: 'object' }); tick(); }],
      ]);
    }
    if (!sceneStore.selected) {
      return step(null, 'Toca una pieza de la grúa de práctica para seleccionarla.', [
        ['Selecciónala por mí', () => { selectObject(lesson.parts.a); tick(); }],
      ]);
    }
    if (tab?.getClientRects().length) return step(tab, 'Abre la pestaña "Restricciones".');
    return step(firstVisible('#btn-dock-view-object'), 'Toca "Objeto" para ver las propiedades.');
  }

  function finished() {
    const { parts } = lesson;
    lesson = null;
    finishCrane(parts);
    const rotate = () => {
      selectObject(parts.arm);
      focusOnObject(parts.arm);
      setTarget(firstVisible('[data-mode="rotate"]'));
    };
    setTarget(firstVisible('[data-mode="rotate"]'));
    say('¡Armaste tu primera grúa! Selecciona la viga amarilla, toca Rotar y gírala: el pistón se estira y se encoge con ella. Le puse topes como a la grúa de la estación 1.', [
      ['Selecciona la viga', rotate],
      ['Conocer las variantes', () => list('Elige una variante:', VARIANTS)],
      back,
    ]);
  }

  /* ---------- Aro que señala el botón ---------- */
  function setTarget(node) {
    if (node && node !== lastTarget) scrollInside(node);
    lastTarget = node || null;
    place();
    drawRing();
  }
  function drawRing() {
    const rect = lastTarget?.isConnected && !bubble.hidden ? lastTarget.getBoundingClientRect() : null;
    ring.hidden = !rect || !rect.width;
    if (ring.hidden) return;
    const r = logical(rect);
    Object.assign(ring.style, {
      left: `${r.left - 5}px`, top: `${r.top - 5}px`, width: `${r.width + 10}px`, height: `${r.height + 10}px`,
    });
  }

  const timer = setInterval(() => {
    if (!layer.isConnected) return clearInterval(timer);
    if (drag) return;
    if (lesson) tick();
    place();
    drawRing();
  }, 300);
  addEventListener('resize', () => { place(); drawRing(); });

  mascot.classList.add('is-big');
  menu();
  setTimeout(place, 220);
}

function el(tag, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
}

function firstVisible(selector) {
  return [...document.querySelectorAll(selector)].find((n) => {
    const r = n.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight
      && getComputedStyle(n).visibility !== 'hidden' && reachable(n, r);
  }) || null;
}

/* Falso si otra parte de la app tapa el botón (la guía no cuenta). */
function reachable(n, r) {
  const stack = document.elementsFromPoint?.(r.left + r.width / 2, r.top + r.height / 2) || [n];
  const top = stack.find((x) => !x.closest('#made-guide, #m3d-floating-pet'));
  return !top || n.contains(top);
}

/* Desplaza solo el contenedor del botón, nunca la página. */
function scrollInside(node) {
  for (let p = node.parentElement; p && p !== document.body; p = p.parentElement) {
    if (p.scrollHeight > p.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(p).overflowY)) {
      const n = node.getBoundingClientRect();
      const box = p.getBoundingClientRect();
      if (n.top < box.top || n.bottom > box.bottom) p.scrollTop += n.top - box.top - box.height / 3;
      return;
    }
  }
}

/* Deja la grúa como las de la plantilla: cada tubo pegado a su bola y con topes Mín / Máx. */
function finishCrane(parts) {
  const rig = collectHydraulicAssemblies(viewport.scene).find((r) => r.anchorA === parts.a && r.anchorB === parts.b);
  if (!rig) return;
  applyHydraulicAssembly(
    {
      rigId: rig.rigId,
      name: rig.name,
      anchorA: parts.a,
      intermediates: [parts.barrel, parts.rod],
      anchorB: parts.b,
      joints: rig.joints.map((j) => ({ ...j })),
      useMinDist: true,
      minDist: 0.78,
      useMaxDist: true,
      maxDist: 1.44,
      enforceStroke: true,
      axis: '+y',
    },
    viewport.scene
  );
  markProjectDirty();
  markViewportDirty(6);
}

function createPracticeParts() {
  const mat = (color, metalness = 0.6, roughness = 0.35) => new StandardMaterial({ color, metalness, roughness });
  const shift = (geo, axis, d) => {
    const arr = geo.attributes.position.array;
    for (let i = axis; i < arr.length; i += 3) arr[i] += d;
    geo.computeBoundingBox?.();
    geo.computeBoundingSphere?.();
    return geo;
  };
  const make = (name, geo, material, x, y, z = 0) => {
    const m = new Mesh(geo, material);
    m.name = name;
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };
  // El asistente respeta a qué altura (entre A y B) está cada tubo: ya salen a la altura correcta, solo al frente.
  const tube = (name, r, color, x, y, z) => make(name, shift(new CylinderGeometry(r, r, 0.74, 18), 1, 0.37), mat(color, 0.8, 0.26), x, y, z);
  const ball = (name, color, x, y) => make(name, new SphereGeometry(0.088, 14, 10), mat(color, 0.28, 0.42), x, y);

  const group = new Object3D();
  group.name = 'Práctica con Made';
  group.isFolder = true;
  group.selectChildrenAsGroup = false;
  group.userData = { isFolder: true };
  group.position.set(0, 0, 5.6);

  const plinth = make('Plataforma de práctica', new BoxGeometry(3.0, 0.08, 2.1), mat(0x1e293b, 0.18, 0.78), 0, -0.04);
  const base = make('Base de la grúa', new BoxGeometry(1.15, 0.36, 0.85), mat(0x334155, 0.5, 0.48), 0, 0.18);
  const arm = make('Viga amarilla', shift(new BoxGeometry(2.3, 0.22, 0.26), 0, 1.15), mat(0xf59e0b, 0.35, 0.4), -0.32, 0.48);
  arm.rotation.z = 0.58;
  const a = ball('Bola A (naranja)', 0xf97316, 0.48, 0.02);
  const b = ball('Bola B (azul)', 0x38bdf8, 1.38, -0.05);
  base.add(a);
  arm.add(b);
  const barrel = tube('Tubo grueso', 0.095, 0x64748b, 0.48, 0.2, 0.65);
  const rod = tube('Tubo delgado', 0.054, 0xe2e8f0, 0.595, 0.5, 1.0);
  group.add(plinth, base, arm, barrel, rod);
  [group, plinth, base, arm, a, b, barrel, rod].forEach((n) => markUserNode(n));

  viewport.scene.add(group);
  sceneStore.userObjects.push(group);
  renderObjectList();
  markProjectDirty();
  selectObject(a);
  focusOnObject(group);
  markViewportDirty(6);
  return { a, b, barrel, rod, arm };
}
