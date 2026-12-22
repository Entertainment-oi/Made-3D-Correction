/**
 * Made, la mascota guía de la plantilla "Hidráulicos".
 * Se puede arrastrar, se acopla semi-transparente a la orilla al cerrarla,
 * y nunca reinicia la lección al minimizar su menú.
 * Independiente de la mascota de racha (floatingPet.js).
 */
import { BoxGeometry, CylinderGeometry, SphereGeometry, StandardMaterial, Mesh, Object3D, Vec3 } from '../../made3d.module.js';
import { collectHydraulicAssemblies, applyHydraulicAssembly } from '../../src/modules/rigging.js';
import { viewport, sceneStore, markUserNode, isInScene } from '../store.js';
import { selectObject, focusOnObject, markViewportDirty } from '../viewport.js';
import { renderObjectList } from '../ui/outliner.js';
import { openRightDock } from '../ui/rightDock.js';
import { markProjectDirty, projectState } from '../projectController.js';
import { rectToLogicalTutorialRect } from '../ui/tutorial.js';
import { HYDRAULIC_PRESETS } from '../ui/inspector/hydraulicWizard.js';

const POS_KEY = 'made3d:guide-pos';

function buildMadeSvg(prefix = 'mgm', mini = false) {
  const auraId = `${prefix}_aura`;
  const shellId = `${prefix}_shell`;
  const rimId = `${prefix}_rim`;
  const topId = `${prefix}_top`;
  const leftId = `${prefix}_left`;
  const rightId = `${prefix}_right`;
  const visorId = `${prefix}_visor`;

  return `<svg class="mg-svg${mini ? ' is-mini' : ''}" viewBox="0 0 88 88" aria-hidden="true">
    <defs>
      <radialGradient id="${auraId}" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#fbbf24" stop-opacity="0.34"/>
        <stop offset="60%" stop-color="#6366f1" stop-opacity="0.16"/>
        <stop offset="100%" stop-color="#6366f1" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="${shellId}" x1="20" y1="14" x2="68" y2="78" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#253159"/>
        <stop offset="55%" stop-color="#14192d"/>
        <stop offset="100%" stop-color="#0b0e18"/>
      </linearGradient>
      <linearGradient id="${rimId}" x1="16" y1="14" x2="72" y2="76" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#e0e7ff"/>
        <stop offset="48%" stop-color="#818cf8"/>
        <stop offset="100%" stop-color="#fbbf24"/>
      </linearGradient>
      <linearGradient id="${topId}" x1="26" y1="22" x2="62" y2="42" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#fffbeb"/>
        <stop offset="55%" stop-color="#fde68a"/>
        <stop offset="100%" stop-color="#fbbf24"/>
      </linearGradient>
      <linearGradient id="${leftId}" x1="22" y1="32" x2="44" y2="68" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#fbbf24"/>
        <stop offset="100%" stop-color="#ea580c"/>
      </linearGradient>
      <linearGradient id="${rightId}" x1="44" y1="32" x2="66" y2="68" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#f59e0b"/>
        <stop offset="100%" stop-color="#b45309"/>
      </linearGradient>
      <linearGradient id="${visorId}" x1="44" y1="38" x2="44" y2="62" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#fffef5"/>
        <stop offset="100%" stop-color="#fde68a"/>
      </linearGradient>
    </defs>

    ${mini ? '' : `<circle class="mg-halo" cx="44" cy="46" r="36" fill="url(#${auraId})"/>`}

    <g class="mg-actor">
      <!-- Sleek rounded hexagon shell -->
      <path class="mg-shell" d="M40.5 14.5 Q44 12.5 47.5 14.5 L71 28 Q74.5 30 74.5 34 L74.5 60 Q74.5 64 71 66 L47.5 79.5 Q44 81.5 40.5 79.5 L17 66 Q13.5 64 13.5 60 L13.5 34 Q13.5 30 17 28 Z" fill="url(#${shellId})" stroke="url(#${rimId})" stroke-width="3.4" stroke-linejoin="round"/>
      <path d="M19 32 Q44 18 69 32" fill="none" stroke="#fff" stroke-opacity="0.16" stroke-width="2.2" stroke-linecap="round"/>

      <!-- Cute rounded golden 3D cube character -->
      <g class="mg-cube">
        <!-- Top face -->
        <path d="M41.8 23.6 Q44 22.4 46.2 23.6 L62.2 32.8 Q64.2 34 62.2 35.2 L46.2 44.4 Q44 45.6 41.8 44.4 L25.8 35.2 Q23.8 34 25.8 32.8 Z" fill="url(#${topId})" stroke="#fef9c3" stroke-width="1" stroke-linejoin="round"/>
        <!-- Left face -->
        <path d="M24.2 35.2 L43.4 46.2 L43.4 66 Q43.4 67.6 41.6 66.6 L25.8 57.6 Q24.2 56.6 24.2 54.4 Z" fill="url(#${leftId})" stroke="#f59e0b" stroke-width="0.8" stroke-linejoin="round"/>
        <!-- Right face -->
        <path d="M63.8 35.2 L44.6 46.2 L44.6 66 Q44.6 67.6 46.4 66.6 L62.2 57.6 Q63.8 56.6 63.8 54.4 Z" fill="url(#${rightId})" stroke="#d97706" stroke-width="0.8" stroke-linejoin="round"/>
        <!-- Soft top shine -->
        <ellipse cx="38" cy="30.5" rx="7.5" ry="2.8" transform="rotate(-14 38 30.5)" fill="#fff" opacity="0.58"/>

        <!-- Smooth rounded visor/face plate -->
        <rect x="27" y="40" width="34" height="22" rx="11" fill="url(#${visorId})" stroke="#f59e0b" stroke-width="1.35"/>
        <path d="M33 43.2 H52" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity="0.72"/>

        <!-- Soft blush cheeks -->
        <g class="mg-cheeks">
          <ellipse cx="32.4" cy="54.2" rx="3.4" ry="2" fill="#fb7185" opacity="0.58"/>
          <ellipse cx="55.6" cy="54.2" rx="3.4" ry="2" fill="#fb7185" opacity="0.58"/>
        </g>

        <!-- Normal blinking eyes -->
        <g class="mg-face-normal">
          <g class="mg-eyes">
            <ellipse cx="37.2" cy="49.5" rx="3.6" ry="4.4" fill="#171b2d"/>
            <circle cx="35.9" cy="47.8" r="1.45" fill="#fff"/>
            <circle cx="38.2" cy="51.2" r="0.7" fill="#bae6fd" opacity="0.85"/>
            <ellipse cx="50.8" cy="49.5" rx="3.6" ry="4.4" fill="#171b2d"/>
            <circle cx="49.5" cy="47.8" r="1.45" fill="#fff"/>
            <circle cx="51.8" cy="51.2" r="0.7" fill="#bae6fd" opacity="0.85"/>
          </g>
          <path d="M40.6 54.6 Q44 58 47.4 54.6" fill="none" stroke="#171b2d" stroke-width="2.1" stroke-linecap="round"/>
        </g>

        <!-- Happy ^ ^ face (greeting / talking / hover) -->
        <g class="mg-face-happy">
          <path d="M33.6 50.2 Q37.2 44.8 40.8 50.2" fill="none" stroke="#171b2d" stroke-width="2.6" stroke-linecap="round"/>
          <path d="M47.2 50.2 Q50.8 44.8 54.4 50.2" fill="none" stroke="#171b2d" stroke-width="2.6" stroke-linecap="round"/>
          <path d="M40 53.8 Q44 59.2 48 53.8 Z" fill="#fb7185" stroke="#171b2d" stroke-width="1.5" stroke-linejoin="round"/>
        </g>

        <!-- Starry excited face (celebration!) -->
        <g class="mg-face-excited">
          <path d="M37.2 45.2 l1.3 3.1 l3.1 1.3 l-3.1 1.3 l-1.3 3.1 l-1.3 -3.1 l-3.1 -1.3 l3.1 -1.3 z" fill="#f59e0b" stroke="#171b2d" stroke-width="1" stroke-linejoin="round"/>
          <path d="M50.8 45.2 l1.3 3.1 l3.1 1.3 l-3.1 1.3 l-1.3 3.1 l-1.3 -3.1 l-3.1 -1.3 l3.1 -1.3 z" fill="#f59e0b" stroke="#171b2d" stroke-width="1" stroke-linejoin="round"/>
          <path d="M39.4 53.6 Q44 60.4 48.6 53.6 Z" fill="#fb7185" stroke="#171b2d" stroke-width="1.5" stroke-linejoin="round"/>
        </g>
      </g>
    </g>
  </svg>`;
}

/* n = número de la estación en la plantilla */
const VARIANTS = [
  ['Sin R / R2', 1, 'Solo pistón deslizante: se estira y encoge entre A y B sin juntas que giren en las puntas.'],
  ['R + Nada', 9, 'Solo bisagra R (1 eje) en la base A. La otra punta sigue a su pieza padre sin rotar aparte.'],
  ['R2 + Nada', 17, 'Solo rótula libre R2 en la base A. Permite girar en 3D desde la base mientras B se desliza.'],
  ['R + R', 25, 'Bisagra de 1 eje en A y B. Cada R gira en un solo plano, ideal para compuertas y brazos que no deben ladearse.'],
  ['R2 + R2', 33, 'Rótula libre en las dos puntas. Úsala cuando A y B se mueven en cualquier dirección 3D.'],
  ['R + R2', 41, 'Bisagra R en la base A y rótula libre R2 en la punta B. La combinación clásica de pistón telescópico.'],
  ['Punto (P)', 2, 'Separador interno sin malla 3D. Divide tramos del pistón y al moverlo arrastra lo que vincules a él (collarines, tubos o etapas).'],
  ['RINT (1 eje)', 3, 'Bisagra interna dentro del pistón. Se encoge con los tubos al cerrarse y gira en 1 solo eje (Z, X o Y) cuando su tramo sale al máximo.'],
  ['RINT2 (libre)', 4, 'Rótula interna libre en 3D dentro del pistón. Se encoge con los tubos y gira en cualquier dirección al extenderse su tramo.'],
  ['P + RINT', 5, 'Combina un separador P (para dividir y arrastrar) con una bisagra interna RINT de 1 eje.'],
  ['P + RINT2', 6, 'Combina un separador P con una rótula interna libre RINT2 para articular el brazo en 3D.'],
  ['RINT + RINT2', 7, 'Dos puntos internos: una bisagra RINT de 1 eje y una rótula libre RINT2 en la misma cadena.'],
  ['P + RINT + RINT2', 8, 'Los tres tipos de puntos internos juntos en un mismo hidráulico (separador, bisagra y rótula).'],
  ['Doble RINT', 53, 'Una sola restricción con 2 bisagras internas RINT seguidas para crear un brazo articulado en el mismo plano.'],
  ['Doble RINT2', 54, 'Una sola restricción con 2 rótulas internas libres RINT2 para flexión 3D tipo serpiente o cuello.'],
  ['Brazo Triple', 55, 'Tres articulaciones internas (RINT + RINT2 + RINT) en una sola cadena.'],
  ['Separador P (R+R2)', 56, 'Separador P no telescópico: M1 abajo topa normal, M2 vinculado al separador, M3 encima y juntas R y R2.'],
  ['RINT Z + X', 57, 'Dos bisagras RINT con ejes cruzados a 90° (Z y X), funcionando como una unión tipo cardán.'],
  ['Súper Brazo (4 pts)', 58, 'Cuatro puntos en una sola cadena: P + RINT Z + RINT2 + RINT X.'],
];

const EXAMPLES = [
  ['Brazo grúa', 49, 'La viga amarilla gira en su bisagra R. Selecciónala y usa Rotar.'],
  ['Excavadora', 50, 'Dos pistones en cadena: uno mueve la pluma y otro el brazo.'],
  ['Compuerta', 51, 'Una tapa con bisagra R que el pistón abre y cierra.'],
  ['Motor 4 cilindros', 52, 'Cuatro cilindros movidos por un cigüeñal. Dale Play en la línea de tiempo para verlo.'],
  ['Doble RINT', 53, 'Dos bisagras internas RINT dentro de una sola restricción.'],
  ['Doble RINT2', 54, 'Dos rótulas internas libres RINT2 en una sola restricción.'],
  ['Brazo Triple', 55, 'Cadena RINT + RINT2 + RINT en un mismo hidráulico.'],
  ['Separador P completo', 56, 'Etapa inferior fija, collarín M2 pegado al separador P y juntas R + R2.'],
  ['RINT Z + X (90°)', 57, 'Ejes cruzados 90° con dos bisagras RINT.'],
  ['Súper Brazo 4 puntos', 58, 'El ejemplo más completo: P + RINT Z + RINT2 + RINT X.'],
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
  const beacon = el('div', 'mg-3d-beacon');
  beacon.hidden = true;
  beacon.setAttribute('aria-hidden', 'true');
  const beaconPill = el('span', 'mg-3d-beacon-pill');
  const beaconArrow = el('span', 'mg-3d-beacon-arrow');
  beacon.append(beaconPill, beaconArrow);
  const bubble = el('div', 'mg-bubble');
  bubble.hidden = true;
  bubble.setAttribute('aria-live', 'polite');
  const mascot = el('button', 'mg-mascot');
  mascot.type = 'button';
  mascot.setAttribute('aria-label', 'Made, tu guía de hidráulicos');
  const burstLayer = el('span', 'mg-burst-layer');
  burstLayer.setAttribute('aria-hidden', 'true');
  mascot.innerHTML = buildMadeSvg('mgm');
  mascot.appendChild(burstLayer);
  layer.append(ring, beacon, bubble, mascot);
  document.body.appendChild(layer);
  layer.addEventListener('pointerdown', (e) => e.stopPropagation());

  let pos = { x: 0.14, y: 0.6 };
  try { pos = JSON.parse(localStorage.getItem(POS_KEY)) || pos; } catch (_) {}
  let bubblePos = null; // {x, y} normalizado si el usuario arrastra la ventana abierta

  let lesson = null; // {parts, baseline, wizardSeen, preset}
  let lastTarget = null;
  let beaconPart = null;
  let beaconOrigEmissive = null;
  let beaconRaf = 0;
  let lastHtml = '';
  let waveTimer = null;
  let celebrateTimer = null;
  let drag = null;
  let winDrag = null;

  // Estructura fija de la ventana para que el retrato de Made parpadee y anime sin reiniciarse
  const head = el('div', 'mg-bubble-head');
  const portraitBtn = el('button', 'mg-portrait-btn');
  portraitBtn.type = 'button';
  portraitBtn.title = 'Toca a Made para cerrar su menú y pegarla a la orilla';
  portraitBtn.setAttribute('aria-label', portraitBtn.title);
  portraitBtn.innerHTML = buildMadeSvg('mgwin', true);
  const portraitBurstLayer = el('span', 'mg-burst-layer');
  portraitBurstLayer.setAttribute('aria-hidden', 'true');
  portraitBtn.appendChild(portraitBurstLayer);

  const headMeta = el('div', 'mg-head-meta');
  const nameEl = el('span', 'mg-bubble-name');
  nameEl.textContent = 'Made';
  const badgeEl = el('span', 'mg-bubble-badge');
  badgeEl.textContent = 'Menú';
  headMeta.append(nameEl, badgeEl);

  const winControls = el('div', 'mg-win-controls');
  const minBtn = el('button', 'mg-win-btn is-min');
  minBtn.type = 'button';
  minBtn.textContent = '–';
  minBtn.title = 'Minimizar (conserva la lección)';
  minBtn.setAttribute('aria-label', minBtn.title);

  const closeBtn = el('button', 'mg-win-btn is-close');
  closeBtn.type = 'button';
  closeBtn.textContent = '×';
  closeBtn.title = 'Cerrar ventana';
  closeBtn.setAttribute('aria-label', closeBtn.title);

  winControls.append(minBtn, closeBtn);
  head.append(portraitBtn, headMeta, winControls);

  const bubbleBody = el('div', 'mg-bubble-body');
  const bodyText = el('p');
  const searchWrap = el('div', 'mg-search-wrap');
  searchWrap.hidden = true;
  const searchInputBox = el('div', 'mg-search-input-box');
  const searchInput = el('input', 'mg-search-input');
  searchInput.type = 'search';
  searchInput.placeholder = 'Buscar: R + RINT2, P + RINT, Doble…';
  searchInput.setAttribute('aria-label', 'Buscar combinación hidráulica');
  searchInput.setAttribute('autocomplete', 'off');
  searchInput.setAttribute('autocorrect', 'off');
  searchInput.setAttribute('autocapitalize', 'off');
  searchInput.spellcheck = false;
  const searchClear = el('button', 'mg-search-clear');
  searchClear.type = 'button';
  searchClear.textContent = '×';
  searchClear.title = 'Limpiar búsqueda';
  searchClear.setAttribute('aria-label', 'Limpiar búsqueda');
  searchClear.hidden = true;
  searchInputBox.append(searchInput, searchClear);
  const searchMeta = el('span', 'mg-search-meta');
  searchWrap.append(searchInputBox, searchMeta);

  const optionsBox = el('div', 'mg-options');
  bubbleBody.append(bodyText, searchWrap, optionsBox);
  bubble.append(head, bubbleBody);

  let activeSearchHandler = null;
  let lastSearchQuery = '';
  const stopKeyLeak = (e) => e.stopPropagation();
  searchInput.addEventListener('keydown', stopKeyLeak);
  searchInput.addEventListener('keyup', stopKeyLeak);
  searchInput.addEventListener('keypress', stopKeyLeak);
  searchInput.addEventListener('input', () => {
    lastSearchQuery = searchInput.value;
    searchClear.hidden = !lastSearchQuery.trim();
    if (activeSearchHandler) activeSearchHandler(lastSearchQuery);
  });
  searchClear.addEventListener('click', (e) => {
    e.stopPropagation();
    searchInput.value = '';
    lastSearchQuery = '';
    searchClear.hidden = true;
    if (activeSearchHandler) activeSearchHandler('');
    searchInput.focus();
  });

  portraitBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    hide();
  });
  minBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    hide();
  });
  closeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    closeWindow();
  });

  function triggerWave(ms = 1100) {
    mascot.classList.remove('is-wave');
    bubble.classList.remove('is-wave');
    void mascot.offsetWidth;
    void bubble.offsetWidth;
    mascot.classList.add('is-wave');
    bubble.classList.add('is-wave');
    clearTimeout(waveTimer);
    waveTimer = setTimeout(() => {
      mascot.classList.remove('is-wave');
      bubble.classList.remove('is-wave');
    }, ms);
  }

  function spawnSparkles(count = 8) {
    const targetLayer = bubble.hidden ? burstLayer : portraitBurstLayer;
    const glyphs = ['✦', '★', '✧'];
    for (let i = 0; i < count; i++) {
      const s = el('span', 'mg-burst-particle');
      s.textContent = glyphs[i % glyphs.length];
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const dist = (bubble.hidden ? 34 : 26) + Math.random() * 18;
      s.style.setProperty('--mg-dx', `${Math.round(Math.cos(angle) * dist)}px`);
      s.style.setProperty('--mg-dy', `${Math.round(Math.sin(angle) * dist - 6)}px`);
      s.style.animationDelay = `${i * 35}ms`;
      targetLayer.appendChild(s);
      setTimeout(() => s.remove(), 920);
    }
  }

  function triggerCelebrate(ms = 2400) {
    mascot.classList.remove('is-celebrate', 'is-docked', 'is-dock-left', 'is-dock-right');
    bubble.classList.remove('is-celebrate');
    void mascot.offsetWidth;
    void bubble.offsetWidth;
    mascot.classList.add('is-celebrate');
    bubble.classList.add('is-celebrate');
    spawnSparkles(10);
    clearTimeout(celebrateTimer);
    celebrateTimer = setTimeout(() => {
      mascot.classList.remove('is-celebrate');
      bubble.classList.remove('is-celebrate');
    }, ms);
  }

  /* ---------- Posición, orilla y arrastre ---------- */
  const logical = (rect) => rectToLogicalTutorialRect(rect);
  const size = () => ({ w: layer.clientWidth || innerWidth, h: layer.clientHeight || innerHeight });
  const clamp = (v, a, b) => Math.max(a, Math.min(Math.max(a, b), v));

  function syncDockState() {
    const windowOpen = !bubble.hidden;
    const shouldDock = !windowOpen && !drag;
    const dockLeft = pos.x < 0.5;
    mascot.classList.toggle('is-in-window', windowOpen);
    mascot.classList.toggle('is-docked', shouldDock);
    mascot.classList.toggle('is-dock-left', shouldDock && dockLeft);
    mascot.classList.toggle('is-dock-right', shouldDock && !dockLeft);
    return shouldDock;
  }

  function place() {
    const { w, h } = size();
    const docked = syncDockState();
    const s = docked ? 52 : (mascot.offsetWidth || 72);
    const y = clamp(pos.y * h - s / 2, 10, h - s - 10);

    if (docked) {
      const dockX = pos.x < 0.5 ? -10 : w - s + 10;
      mascot.style.left = `${dockX}px`;
      mascot.style.top = `${y}px`;
      return;
    }

    let x = clamp(pos.x * w - s / 2, 6, w - s - 6);
    const boxOf = (node) => {
      if (!node?.isConnected || !node.getClientRects().length) return null;
      const r = logical(node.getBoundingClientRect());
      return { x: r.left - 6, y: r.top - 6, w: r.width + 12, h: r.height + 12 };
    };
    const over = (p, q) => q ? Math.max(0, Math.min(p.x + p.w, q.x + q.w) - Math.max(p.x, q.x))
      * Math.max(0, Math.min(p.y + p.h, q.y + q.h) - Math.max(p.y, q.y)) : 0;
    const target = boxOf(lastTarget);
    const wizard = boxOf(document.querySelector('#hydraulic-wizard-panel:not([hidden])'));
    if (target && over({ x, y, w: s, h: s }, target)) {
      x = target.x > s + 12 ? target.x - s - 6 : clamp(target.x + target.w + 6, 6, w - s - 6);
    }
    mascot.style.left = `${x}px`;
    mascot.style.top = `${y}px`;
    if (bubble.hidden) return;
    const bw = bubble.offsetWidth || 296;
    const bh = bubble.offsetHeight || 200;
    if (bubblePos) {
      bubble.style.left = `${clamp(bubblePos.x * w, 6, w - bw - 6)}px`;
      bubble.style.top = `${clamp(bubblePos.y * h, 6, h - bh - 6)}px`;
      return;
    }
    const mid = clamp(y + s / 2 - bh / 2, 6, h - bh - 6);
    const spots = [[x, mid], [6, 6], [6, h - bh - 6], [w - bw - 6, 6], [w - bw - 6, h - bh - 6]];
    let best = null;
    for (const [sx, sy] of spots) {
      const p = { x: clamp(sx, 6, w - bw - 6), y: clamp(sy, 6, h - bh - 6), w: bw, h: bh };
      const cost = over(p, target) * 1000 + over(p, wizard) * 6 + Math.hypot(p.x - x, p.y - y);
      if (!best || cost < best.cost) best = { ...p, cost };
    }
    bubble.style.left = `${best.x}px`;
    bubble.style.top = `${best.y}px`;
  }

  const point = (e) => {
    const r = logical({ left: e.clientX, top: e.clientY, width: 0, height: 0 });
    return { x: r.left, y: r.top };
  };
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
    if (Math.hypot(dx, dy) > 8) {
      drag.moved = true;
      mascot.classList.add('is-dragging');
      mascot.classList.remove('is-docked', 'is-dock-left', 'is-dock-right');
    }
    if (!drag.moved) return;
    const { w, h } = size();
    pos = { x: clamp(drag.x + dx / w, 0.04, 0.96), y: clamp(drag.y + dy / h, 0.06, 0.94) };
    place();
  });
  const endDrag = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const { moved } = drag;
    drag = null;
    mascot.classList.remove('is-dragging');
    if (moved) {
      try { localStorage.setItem(POS_KEY, JSON.stringify(pos)); } catch (_) {}
      place();
    } else if (e.type === 'pointerup') {
      toggle();
    }
  };
  mascot.addEventListener('pointerup', endDrag);
  mascot.addEventListener('pointercancel', endDrag);
  mascot.addEventListener('click', (e) => { if (e.detail === 0) toggle(); });

  // Arrastre de la ventana abierta desde su cabecera
  head.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    const p = point(e);
    const r = logical(bubble.getBoundingClientRect());
    winDrag = { id: e.pointerId, p, left: r.left, top: r.top };
    bubble.classList.add('is-dragging');
    head.setPointerCapture?.(e.pointerId);
  });
  head.addEventListener('pointermove', (e) => {
    if (!winDrag || e.pointerId !== winDrag.id) return;
    const p = point(e);
    const { w, h } = size();
    const bw = bubble.offsetWidth || 296;
    const bh = bubble.offsetHeight || 200;
    const nx = clamp(winDrag.left + (p.x - winDrag.p.x), 6, w - bw - 6);
    const ny = clamp(winDrag.top + (p.y - winDrag.p.y), 6, h - bh - 6);
    bubblePos = { x: nx / Math.max(1, w), y: ny / Math.max(1, h) };
    bubble.style.left = `${nx}px`;
    bubble.style.top = `${ny}px`;
  });
  const endWinDrag = (e) => {
    if (!winDrag || e.pointerId !== winDrag.id) return;
    winDrag = null;
    bubble.classList.remove('is-dragging');
  };
  head.addEventListener('pointerup', endWinDrag);
  head.addEventListener('pointercancel', endWinDrag);

  /* ---------- Ventana ---------- */
  function toggle() {
    if (!bubble.hidden) return hide();
    mascot.classList.remove('is-docked', 'is-dock-left', 'is-dock-right');
    mascot.classList.add('is-in-window');
    if (lesson) {
      bubble.hidden = false;
      lastHtml = '';
      mascot.classList.add('is-thinking');
      tick();
    } else {
      menu();
    }
    triggerWave();
    setTimeout(place, 220);
  }
  function hide() {
    bubble.hidden = true;
    mascot.classList.remove('is-big', 'is-in-window');
    // IMPORTANTE: no borramos "lesson" al ocultar/minimizar para que puedas seguir luego sin reiniciar.
    setTarget(null);
    setBeaconPart(null);
    place();
    setTimeout(place, 220);
  }
  function closeWindow() {
    stop();
    hide();
  }

  function renderOptions(options = []) {
    optionsBox.innerHTML = '';
    for (const opt of options) {
      const [label, fn, meta = ''] = opt;
      const b = el('button', meta ? 'mg-option has-meta' : 'mg-option');
      b.type = 'button';
      if (meta) {
        const titleSpan = el('span', 'mg-option-label');
        titleSpan.textContent = label;
        const metaSpan = el('span', 'mg-option-meta');
        metaSpan.textContent = meta;
        b.append(titleSpan, metaSpan);
      } else {
        b.textContent = label;
      }
      b.addEventListener('click', fn);
      optionsBox.appendChild(b);
    }
  }

  function say(text, options = [], badgeLabel = 'Guía', extra = null) {
    const searchCfg = extra?.search || null;
    const key = `${badgeLabel}|${text}|${searchCfg ? 'search:' + (searchCfg.id || 'default') : options.map((o) => o[0]).join('|')}`;
    if (key !== lastHtml) {
      lastHtml = key;
      badgeEl.textContent = badgeLabel;
      const minTitle = lesson ? 'Minimizar (sin reiniciar la lección)' : 'Minimizar y pegar a la orilla';
      minBtn.title = minTitle;
      minBtn.setAttribute('aria-label', minTitle);
      bodyText.textContent = text;
      if (searchCfg) {
        activeSearchHandler = (q) => {
          const { items, metaText, emptyText } = searchCfg.render(q);
          searchMeta.textContent = metaText || '';
          renderOptions(items);
          if (emptyText && items.length === 0) {
            const emptyEl = el('div', 'mg-search-empty');
            emptyEl.textContent = emptyText;
            optionsBox.prepend(emptyEl);
          }
        };
        searchWrap.hidden = false;
        searchInput.placeholder = searchCfg.placeholder || 'Buscar: R + RINT2, P + RINT…';
        searchInput.value = searchCfg.keepQuery ? lastSearchQuery : '';
        lastSearchQuery = searchInput.value;
        searchClear.hidden = !lastSearchQuery.trim();
        activeSearchHandler(lastSearchQuery);
      } else {
        activeSearchHandler = null;
        searchWrap.hidden = true;
        searchMeta.textContent = '';
        renderOptions(options);
      }
      bubbleBody.scrollTop = 0;
      bubble.classList.remove('is-pop');
      void bubble.offsetWidth;
      bubble.classList.add('is-pop');
    }
    bubble.hidden = false;
    mascot.classList.remove('is-docked', 'is-dock-left', 'is-dock-right');
    mascot.classList.add('is-in-window');
    place();
  }

  const stop = () => {
    lesson = null;
    mascot.classList.remove('is-thinking');
    setTarget(null);
    setBeaconPart(null);
  };
  const back = ['Volver al menú', () => menu()];

  const HELP_SECTIONS = [
    [
      'Piezas (A, B y M)',
      'Ayuda · Piezas',
      'Punto A es la base fija o inicial, y Punto B es la punta que se mueve. Los Intermedios (M1, M2, M3...) son los tubos que se deslizan uno dentro de otro. Puedes arrastrar las filas con ⋮⋮ para cambiar su orden, usar ≡ para añadir o quitar objetos vinculados y tocar "Acomodar" para alinear y repartir tubos desordenados entre A y B sin mover A ni B.',
    ],
    [
      'Juntas (R y R2)',
      'Ayuda · Juntas',
      'R es una bisagra de 1 eje: solo gira en un plano, como una puerta o una grúa. R2 es una rótula libre: permite girar en cualquier dirección. Si no pones R ni R2 en una punta, esa punta solo se desliza sin rotar. Toca la fila de R o R2 para elegir si va en Punto A, Punto B o en un modelo específico.',
    ],
    [
      'Punto separador (P)',
      'Ayuda · Punto P',
      'El Punto (P) es un marcador invisible (sin malla 3D) que colocas en medio de la cadena para separar tramos. Al moverlo, arrastra los objetos que le hayas vinculado (como un collarín M2 o una plataforma), además de lo de arriba y B, dejando abajo las piezas fijas. En el asistente puedes añadirlo en "+" → "Punto (separador)" y luego vincularle un modelo (nunca el marcador mismo). Mira la Estación 2 y la Estación 56.',
    ],
    [
      'RINT (1 eje)',
      'Ayuda · RINT',
      'RINT es una bisagra interna de 1 eje que vive DENTRO del pistón o brazo (no en las puntas A o B). Cuando cierras el pistón, se encoge adentro junto con los tubos; cuando su tramo se estira al máximo, gira alrededor del eje que elijas (Z, X o Y) como un codo mecánico. Para cambiar su eje, abre la flechita (▾) de su fila y elige "Eje RINT". Prueba la Estación 3, Doble RINT (53) o Ejes cruzados Z + X (57).',
    ],
    [
      'RINT2 (libre 3D)',
      'Ayuda · RINT2',
      'RINT2 es una rótula interna libre en 3D que también vive dentro de la cadena. Igual que RINT, se encoge dentro del pistón al comprimirse, pero al salir al máximo puede girar en CUALQUIER ángulo (izquierda/derecha, adelante/atrás e inclinarse). Es ideal para brazos robóticos, cuellos articulados o suspensiones. Prueba la Estación 4 y Doble RINT2 (54).',
    ],
    [
      'R vs RINT · R2 vs RINT2',
      'Ayuda · Diferencias',
      'R y R2 van en los EXTREMOS (Punto A o Punto B) o sobre un modelo concreto; controlan cómo gira toda la punta del pistón. En cambio, RINT y RINT2 son PUNTOS INTERNOS (entre A y B): dividen la cadena en tramos telescópicos y permiten doblar el hidráulico por la mitad. La diferencia entre R/RINT y R2/RINT2 es siempre la misma: sin "2" = 1 eje (bisagra plana); con "2" = libre en 3D (rótula).',
    ],
    [
      'Congelar vs Estirar',
      'Ayuda · Modos',
      'En el mini panel (▾) de cada Punto (P, RINT o RINT2) puedes elegir cómo reacciona al moverlo con el gizmo: "Congelar resto" (por defecto en RINT/RINT2) mueve solo ese punto y lo vinculado a él, dejando libres los tubos no vinculados. "Estirar resto" (por defecto en P) empuja o jala el resto de la cadena contigo y puede ampliar el límite máximo.',
    ],
    [
      'Ejes Z, X e Y',
      'Ayuda · Ejes',
      'En una bisagra R o RINT el eje define hacia dónde se dobla: Z gira de izquierda a derecha (como la vista frontal), X gira de arriba a abajo / adelante-atrás, y Y gira en horizontal (como una puerta de armario). Si combinas un RINT en Z con otro RINT en X (Estación 57), logras una articulación tipo cardán de 90°.',
    ],
    [
      'Límites y Automático',
      'Ayuda · Límites',
      'Mín evita que los tubos se metan demasiado y Máx evita que se separen al estirarse. El botón "Automático" calcula ambos topes de forma segura usando el largo real de los tubos. Si prefieres fijarlos a mano, usa "+" → Mínimo o Máximo, mueve la bola azul (B) y toca "Vincular" (el asistente avisa y ajusta si te pasas del rango seguro).',
    ],
    [
      'Paneles y botones',
      'Ayuda · Paneles',
      'En horizontal, el asistente mantiene una sola columna compacta: usa las pestañas "Piezas" y "Límites" (o el botón de intercambio en la cabecera) para alternar sin estirar la ventana. El botón "–" minimiza sin perder tu progreso, "Guardar" aplica el hidráulico y "Cancelar" descarta los cambios. En Made, tocar su retrato o "–" la pega a la orilla sin reiniciar tu lección.',
    ],
    [
      'Cómo probar y animar',
      'Ayuda · Pruebas',
      'Después de guardar, selecciona la bola azul (B), un punto P/RINT/RINT2 o una pieza con bisagra R y usa Mover o Rotar para probar los topes reales. Si tienes un mecanismo con animación (como el motor de la estación 52), dale Play en la línea de tiempo para verlo funcionar.',
    ],
    [
      'Trucos rápidos',
      'Ayuda · Trucos',
      '¿Tubos regados? Usa "Acomodar" dentro de Piezas. En "Crear uno paso a paso" tienes las 54 combinaciones (R, R2, P, RINT, RINT2 y especiales) con barra de búsqueda: escribe por ejemplo "R + RINT2". ¿Te perdiste o necesitas mover la cámara? Minimiza a Made con "–" y al volver seguirás exactamente en el mismo paso.',
    ],
  ];

  function pointsGuide() {
    stop();
    const pointSections = HELP_SECTIONS.filter((sec) =>
      ['Punto separador (P)', 'RINT (1 eje)', 'RINT2 (libre 3D)', 'R vs RINT · R2 vs RINT2', 'Congelar vs Estirar', 'Ejes Z, X e Y'].includes(sec[0])
    );
    say(
      'P, RINT y RINT2 son los puntos internos que van entre A y B para dividir, arrastrar o doblar un hidráulico. Elige qué quieres aprender:',
      [
        ...pointSections.map((sec) => [sec[0], () => showHelpSection(sec)]),
        ['Ver ejemplos en escena', () => list('Estos ejemplos muestran P, RINT y RINT2 en acción:', EXAMPLES.slice(4))],
        ['Crear uno paso a paso', startLesson],
        back,
      ],
      'Puntos internos'
    );
  }

  function helpMenu() {
    stop();
    say(
      'Aquí tienes toda la ayuda por secciones. Elige un tema para ver para qué sirve y cómo funciona:',
      [
        ...HELP_SECTIONS.map((sec) => [sec[0], () => showHelpSection(sec)]),
        ['Recorrido de botones', () => buttonTour(0)],
        back,
      ],
      'Ayuda'
    );
  }

  function showHelpSection([, badge, text]) {
    say(
      text,
      [
        ['Puntos (P / RINT / RINT2)', pointsGuide],
        ['Otras secciones', helpMenu],
        ['Crear uno paso a paso', startLesson],
        back,
      ],
      badge
    );
  }

  function menu() {
    stop();
    triggerWave(900);
    say('¡Hola! Soy Made. Te enseño a crear hidráulicos con tubos, juntas R/R2 y puntos internos (P, RINT, RINT2). ¿Qué quieres hacer?', [
      ['¿Qué es un hidráulico?', basics],
      ['Puntos (P, RINT y RINT2)', pointsGuide],
      ['Crear uno paso a paso', startLesson],
      ['Ayuda', helpMenu],
      ['Para qué sirve cada botón', () => buttonTour(0)],
      ['Conocer las variantes', () => list('Cada variante cambia las juntas y puntos internos. Elige una:', VARIANTS)],
      ['Ver los ejemplos', () => list('Estos son mecanismos ya armados:', EXAMPLES)],
      ['Ocultar', hide],
    ], 'Menú');
  }

  function basics() {
    say('Es un pistón que une dos piezas: Punto A es la base y Punto B es la punta. Entre ellos van los tubos (Intermedios M), que se deslizan uno dentro de otro. En las puntas puedes poner juntas R (1 eje) o R2 (libre 3D). Y dentro de la cadena puedes añadir Punto separador (P), bisagra interna RINT (1 eje) o rótula interna RINT2 (libre 3D), con límites Mín y Máx.', [
      ['Puntos (P, RINT y RINT2)', pointsGuide],
      ['Crear uno paso a paso', startLesson],
      ['Ver ayuda completa', helpMenu],
      back,
    ], 'Básico');
  }

  function list(text, items) {
    stop();
    say(text, [...items.map((item) => [item[0], () => show(item, text, items)]), back], 'Escena');
  }

  function show([label, n, info], text, items) {
    const station = sceneStore.userObjects.find((o) => String(o.name).startsWith(`${n}. `) && isInScene(o));
    if (station) { selectObject(station); focusOnObject(station); }
    say(
      station ? `${label} (estación ${n}). ${info}` : `${label}. ${info} No encontré la estación ${n}; quizá la borraste o le cambiaste el nombre.`,
      [['Ver otra', () => list(text, items)], ['Crear uno paso a paso', startLesson], back],
      `Estación ${n}`
    );
  }

  /* ---------- Recorrido de botones ---------- */
  const TOUR = [
    ['[data-mode="select"]', 'Cursor: toca una pieza para seleccionarla.'],
    ['[data-mode="translate"]', 'Mover: arrastra las flechas para mover la pieza o estirar un pistón.'],
    ['[data-mode="rotate"]', 'Rotar: gira la pieza. Úsalo en las piezas con bisagra R.'],
    ['[data-mode="scale"]', 'Escalar: cambia el tamaño de la pieza.'],
    ['#btn-right-dock-edge, #btn-right-dock-collapse', 'Panel derecho: ahí están las piezas y propiedades. En Objeto → Restricciones → Rápido creas hidráulicos.'],
  ];
  function buttonTour(i) {
    stop();
    const [sel, text] = TOUR[i];
    setTarget(firstVisible(sel));
    say(text, [
      i < TOUR.length - 1 ? ['Siguiente botón', () => buttonTour(i + 1)] : ['Crear uno paso a paso', startLesson],
      back,
    ], `Botón ${i + 1}/${TOUR.length}`);
  }

  /* ---------- Lección: elegir cualquiera de las 54 combinaciones con buscador ---------- */
  function startLesson(presetId = null) {
    const id = typeof presetId === 'string' ? presetId : null;
    if (!id) {
      stop();
      const choices = HYDRAULIC_PRESETS.filter((p) => p.id !== 'empty');
      return say(
        `Elige cualquiera de las ${choices.length} combinaciones o escribe en el buscador (ej. R + RINT2, P + RINT, Doble):`,
        [],
        'Elegir tipo',
        {
          search: {
            id: 'hyd-presets',
            placeholder: 'Buscar: R + RINT2, P + RINT, 53…',
            keepQuery: true,
            render: (query) => {
              const matched = filterHydraulicPresets(choices, query);
              const q = String(query || '').trim();
              const items = matched.map((p) => [
                p.label,
                () => startLesson(p.id),
                p.stationNum ? `Est. ${p.stationNum}` : p.badge || '',
              ]);
              items.push([back[0], back[1], '']);
              return {
                items,
                metaText: q ? `${matched.length} de ${choices.length}` : `${choices.length} combinaciones`,
                emptyText: q && matched.length === 0 ? `Sin combinaciones para "${q}". Prueba con R, R2, P, RINT o RINT2.` : '',
              };
            },
          },
        }
      );
    }
    const preset = HYDRAULIC_PRESETS.find((p) => p.id === id) || HYDRAULIC_PRESETS.find((p) => p.id === 'r_r2');
    stop();
    lesson = { parts: null, baseline: null, wizardSeen: false, preset };
    mascot.classList.remove('is-big');
    mascot.classList.add('is-thinking');
    lastHtml = '';
    tick();
  }

  function observeLessonProgress() {
    if (!lesson || !lesson.parts || !viewport.scene) return;
    const wiz = document.getElementById('hydraulic-wizard-panel');
    const open = Boolean(wiz && !wiz.hidden);
    const count = collectHydraulicAssemblies(viewport.scene).length;
    if (open) {
      lesson.wizardSeen = true;
    } else if (lesson.baseline === null) {
      lesson.baseline = count;
    } else if (lesson.wizardSeen && count > lesson.baseline) {
      // Si el usuario guardó el hidráulico mientras Made estaba minimizada, celebramos igual.
      finished();
    }
  }

  function tick() {
    if (!lesson) return;
    observeLessonProgress();
    if (!lesson || bubble.hidden) return;
    const { parts, preset } = lesson;
    const variantLabel = preset?.label || 'R + R2';
    const hideBtn = ['Minimizar', hide];
    const quit = ['Salir', menu];

    if (!parts || !Object.values(parts).every(isInScene)) {
      setTarget(null);
      return say(
        `Vamos a armar un pistón con 3 tubos y topes Mín/Máx (${variantLabel}). Primero te llevo a una zona despejada lejos del resto.`,
        [
          ['Ir a zona libre y empezar', () => {
            lesson.parts = createPracticeParts();
            triggerWave(900);
            tick();
          }],
          ['Cambiar tipo', () => startLesson()],
          hideBtn,
          quit,
        ],
        `Paso 1 · ${variantLabel}`
      );
    }

    const wiz = document.getElementById('hydraulic-wizard-panel');
    const open = Boolean(wiz && !wiz.hidden);
    const count = collectHydraulicAssemblies(viewport.scene).length;

    if (!open) {
      if (lesson.baseline !== null && lesson.wizardSeen && count > lesson.baseline) return finished();
      lesson.baseline = count;
      return guideToWizard(hideBtn, quit);
    }
    lesson.wizardSeen = true;

    if (wiz.classList.contains('is-minimized')) {
      setTarget(wiz.querySelector('.hyd-icon-btn'));
      return say('El asistente está minimizado. Toca ▢ para abrirlo.', [hideBtn, quit], 'Asistente');
    }

    const rows = [...wiz.querySelectorAll('.hyd-chain-list .hyd-row-card')];
    const rowsOf = (cls) => rows.filter((r) => r.querySelector(`.hyd-slot-badge.${cls}`));
    const jointRowByType = (type) =>
      rows.find((r) => r.querySelector('.hyd-slot-badge.is-r')?.textContent.trim() === type) || null;
    const empty = (r) => r.querySelector('.hyd-slot-name.is-empty');

    const bind = (row, part, text, badgeLabel) => {
      if (sceneStore.selected === part) {
        setBeaconPart(null);
        setTarget(row.querySelector('.hyd-bind-btn'));
        return say(`${text} Ya está seleccionada: toca Vincular.`, [hideBtn, quit], badgeLabel);
      }
      setTarget(null);
      say(`${text} Ya te la marqué con brillo y flecha en el visor.`, [
        ['Selecciónala por mí', () => { selectObject(part); setBeaconPart(null); tick(); }],
        hideBtn,
        quit,
      ], badgeLabel);
      setBeaconPart(part, `Toca: ${part?.name || 'esta pieza'}`);
    };
    const addFromPlus = (label, text, shown = label, badgeLabel = 'Asistente') => {
      setBeaconPart(null);
      const chainSec = wiz.querySelector('.hyd-chain-sec') || wiz;
      const item = [...chainSec.querySelectorAll('.hyd-dropdown-item')].find((b) => b.textContent.startsWith(label));
      setTarget(item || chainSec.querySelector('.hyd-plus-btn'));
      say(item ? `${text} Ahora elige "${shown}".` : `${text} Toca el + de "Cadena de piezas".`, [hideBtn, quit], badgeLabel);
    };

    // 1. Punto A (naranja) y Punto B (azul)
    const a = rowsOf('is-a')[0];
    const b = rowsOf('is-b')[0];
    if (a && empty(a)) return bind(a, parts.a, 'Punto A es la base del pistón: usa la bola naranja.', 'Paso 2 · A');
    if (b && empty(b)) return bind(b, parts.b, 'Punto B es la punta que se mueve: usa la bola azul.', 'Paso 3 · B');

    // 2. Tres tubos intermedios (Cilindro, Tubo medio, Vástago)
    const mids = rowsOf('is-m');
    const tubeSpecs = [
      [parts.barrel, 'M1 es el tubo grueso (Cilindro exterior).'],
      [parts.sleeve, 'M2 es el tubo medio (la camisa que desliza en el centro).'],
      [parts.rod, 'M3 es el tubo delgado cromado (Vástago).'],
    ];
    const blank = mids.findIndex(empty);
    if (blank >= 0) {
      const spec = tubeSpecs[blank] || tubeSpecs[tubeSpecs.length - 1];
      return bind(mids[blank], spec[0], spec[1], `Paso 4 · M${blank + 1}`);
    }
    if (mids.length < 3) {
      const hints = [
        'Ahora añade el tubo grueso exterior (Cilindro).',
        '¡Bien! Ahora añade el tubo medio (camisa).',
        '¡Casi listo! Falta el tubo delgado cromado (Vástago).',
      ];
      return addFromPlus('Intermedio', hints[mids.length], 'Intermedio', `Tubos ${mids.length}/3`);
    }
    setBeaconPart(null);

    // 2.5 Puntos internos (P, RINT, RINT2) según la combinación elegida
    const requiredWaypoints = Array.isArray(preset?.waypoints) ? preset.waypoints : [];
    if (requiredWaypoints.length > 0) {
      const wpBadgeClass = (role) => (role === 'P' ? 'is-p' : role === 'RINT2' ? 'is-rint2' : 'is-rint');
      const wpMenuLabel = (role) =>
        role === 'P' ? 'Punto (separador)' : role === 'RINT2' ? 'RINT2 (libre)' : 'RINT (1 eje)';
      const wpDesc = (role) =>
        role === 'P'
          ? 'un Punto separador (P) para dividir o arrastrar tramos'
          : role === 'RINT2'
          ? 'una rótula interna libre (RINT2) que gira en 3D'
          : 'una bisagra interna de 1 eje (RINT)';

      const usedWpRows = new Set();
      for (let wi = 0; wi < requiredWaypoints.length; wi++) {
        const req = requiredWaypoints[wi];
        const role = req.role;
        const cls = wpBadgeClass(role);
        const candidates = rowsOf(cls).filter((r) => !usedWpRows.has(r));
        let match = null;
        if (role === 'RINT' && req.axisPreset) {
          match =
            candidates.find((r) => r.querySelector('.hyd-axis-select')?.value === req.axisPreset) ||
            candidates[0] ||
            null;
        } else {
          match = candidates[0] || null;
        }
        if (!match) {
          const ddTxt = wpMenuLabel(role);
          return addFromPlus(
            ddTxt,
            `Ahora añadimos ${wpDesc(role)} (${wi + 1}/${requiredWaypoints.length}).`,
            ddTxt,
            `Punto ${wi + 1}/${requiredWaypoints.length}`
          );
        }
        usedWpRows.add(match);
        if (role === 'RINT' && req.axisPreset) {
          const axisSel = match.querySelector('.hyd-axis-select');
          if (!axisSel) {
            const expBtn = match.querySelector('.hyd-expand-btn') || match;
            setTarget(expBtn);
            return say(
              `Abre las opciones (▾) de esta fila RINT para fijar el eje ${req.axisPreset.toUpperCase()}.`,
              [hideBtn, quit],
              `Eje ${req.axisPreset.toUpperCase()}`
            );
          }
          if (axisSel.value !== req.axisPreset) {
            setTarget(axisSel);
            return say(
              `Cambia el eje de este RINT a ${req.axisPreset.toUpperCase()} para armar "${variantLabel}".`,
              [hideBtn, quit],
              `Eje ${req.axisPreset.toUpperCase()}`
            );
          }
        }
      }
    }

    // 3 y 4. Juntas según la variante elegida en el menú de Made
    const requiredJoints = Array.isArray(preset?.joints)
      ? preset.joints
      : [
          { kind: 'R', targetPoint: 'A' },
          { kind: 'R2', targetPoint: 'B' },
        ];
    const allJointRows = rows.filter((r) => {
      const t = r.querySelector('.hyd-slot-badge.is-r')?.textContent.trim();
      return t === 'R' || t === 'R2';
    });
    const usedRows = new Set();
    for (let ji = 0; ji < requiredJoints.length; ji++) {
      const req = requiredJoints[ji];
      const pointLabel = req.targetPoint === 'A' ? 'Punto A' : 'Punto B';
      const ballDesc = req.targetPoint === 'A' ? 'bola naranja (base)' : 'bola azul (punta)';
      const prefix = `En ${req.targetPoint}:`;
      let match = allJointRows.find(
        (r) =>
          !usedRows.has(r) &&
          r.querySelector('.hyd-slot-badge.is-r')?.textContent.trim() === req.kind &&
          (r.querySelector('.hyd-slot-name')?.textContent || '').startsWith(prefix)
      );
      if (!match) {
        match = allJointRows.find(
          (r) =>
            !usedRows.has(r) &&
            r.querySelector('.hyd-slot-badge.is-r')?.textContent.trim() === req.kind
        );
      }
      if (!match) {
        const ddLabel = req.kind === 'R' ? 'R (' : 'R2';
        const shown = req.kind === 'R' ? 'R (1 eje)' : 'R2 (libre)';
        const desc = req.kind === 'R'
          ? `Ahora agregamos la bisagra R (1 eje) para la ${ballDesc}.`
          : `Ahora agregamos la rótula libre R2 para la ${ballDesc}.`;
        return addFromPlus(ddLabel, desc, shown, `Paso ${5 + ji} · ${req.kind}`);
      }
      usedRows.add(match);
      const nameTxt = match.querySelector('.hyd-slot-name')?.textContent || '';
      if (empty(match) || !nameTxt.startsWith(prefix)) {
        const ptBtn = [...match.querySelectorAll('.hyd-snap-btn')].find((btn) => btn.textContent.trim() === pointLabel);
        if (!ptBtn) {
          setTarget(match);
          return say(`Toca la fila "${req.kind}" para abrir sus opciones y anclarla en ${pointLabel}.`, [hideBtn, quit], `Paso ${5 + ji} · ${req.kind}`);
        }
        setTarget(ptBtn);
        return say(`Toca "${pointLabel}" para que ${req.kind} quede en la ${ballDesc}.`, [hideBtn, quit], `Paso ${5 + ji} · ${req.kind}`);
      }
    }

    // 5. Límites de recorrido: Automático o Mínimo y Máximo manual
    const limSec = wiz.querySelector('.hyd-limits-sec');
    if (limSec) {
      const limHiddenInLandscape =
        wiz.classList.contains('is-pane-chain') &&
        getComputedStyle(limSec).display === 'none';
      if (limHiddenInLandscape) {
        const tabLimits = wiz.querySelector('.hyd-pane-tab[data-pane="limits"]') || wiz.querySelector('.hyd-side-toggle');
        setTarget(tabLimits);
        return say(
          'Ahora toca "Límites" para cambiar de panel (sin estirar la ventana) y configurar Mínimo y Máximo.',
          [hideBtn, quit],
          'Paso 7 · Topes'
        );
      }

      const limRows = [...limSec.querySelectorAll('.hyd-row-main')];
      const findLimRow = (cls) => limRows.find((r) => r.querySelector(`.hyd-slot-badge.${cls}`)) || null;
      const isLimSet = (row) => Boolean(row && row.querySelector('.hyd-lim-num-inline'));
      const limDdItem = (label) =>
        [...limSec.querySelectorAll('.hyd-dropdown-item')].find((btn) => btn.textContent.startsWith(label)) || null;

      const minRow = findLimRow('is-lim-min');
      const maxRow = findLimRow('is-lim-max');
      if (!minRow && !maxRow) {
        const item = limDdItem('Mínimo');
        if (item) {
          setTarget(item);
          return say(
            'Ahora elige "Mínimo" para marcar cuánto se puede encoger el pistón.',
            [hideBtn, quit],
            'Paso 7 · Mín'
          );
        }
        setTarget(limSec.querySelector('.hyd-auto-btn') || limSec.querySelector('.hyd-plus-btn'));
        return say(
          '¡Ahora los topes Mín y Máx! Toca "Automático" para calcularlos seguros según el largo de los tubos, o toca "+" si prefieres fijarlos a mano.',
          [hideBtn, quit],
          'Paso 7 · Topes'
        );
      }
      if (!minRow) {
        const item = limDdItem('Mínimo');
        setTarget(item || limSec.querySelector('.hyd-plus-btn'));
        return say(
          item
            ? 'Elige "Mínimo" para completar el par de topes.'
            : 'Falta el límite "Mínimo": tócalo en "+" o pulsa "Automático".',
          [hideBtn, quit],
          'Paso 7 · Mín'
        );
      }
      if (!isLimSet(minRow)) {
        const moveMin = () => {
          parts.b.position.y = (parts.a.position?.y ?? 0.27) + 0.92;
          parts.b.updateMatrixWorld?.(true, true);
          markViewportDirty(4);
          tick();
        };
        setTarget(minRow.querySelector('.hyd-bind-btn'));
        return say(
          'Acerca la bola azul (B) hasta lo más corto que quieras y toca "Vincular" en Mín.',
          [['Acercar bola B por mí', moveMin], hideBtn, quit],
          'Paso 7 · Mín'
        );
      }

      if (!maxRow) {
        const item = limDdItem('Máximo');
        setTarget(item || limSec.querySelector('.hyd-plus-btn'));
        return say(
          item
            ? 'Ahora elige "Máximo" para marcar hasta dónde se puede estirar.'
            : '¡Genial! Ahora toca otra vez el + de "Límites de recorrido" para agregar el Máximo.',
          [hideBtn, quit],
          'Paso 8 · Máx'
        );
      }
      if (!isLimSet(maxRow)) {
        const moveMax = () => {
          parts.b.position.y = (parts.a.position?.y ?? 0.27) + 2.22;
          parts.b.updateMatrixWorld?.(true, true);
          markViewportDirty(4);
          tick();
        };
        setTarget(maxRow.querySelector('.hyd-bind-btn'));
        return say(
          'Ahora estira la bola azul (B) hasta lo más largo que quieras y toca "Vincular" en Máx.',
          [['Estirar bola B por mí', moveMax], hideBtn, quit],
          'Paso 8 · Máx'
        );
      }
    }

    // 6. Guardar
    const save = document.querySelector('#hydraulic-wizard-panel .hyd-save-btn');
    setTarget(save);
    say('¡Completo! Toca "Guardar" en la parte de abajo de la ventana para armar los 3 tubos con tus topes Mín y Máx.', [hideBtn, quit], '¡Guardar!');
  }

  function guideToWizard(hideBtn, quit) {
    const step = (target, text, extra = [], beaconNode = null, beaconLabel = '') => {
      setTarget(target);
      say(text, [...extra, hideBtn, quit], 'Asistente');
      setBeaconPart(beaconNode, beaconLabel);
    };
    const button = firstVisible('#btn-constraint-open-wizard');
    if (button) return step(button, 'Toca "Crear nuevo hidráulico (Asistente)".');
    const quick = firstVisible('#btn-constraints-mode-quick');
    if (quick) return step(quick, 'Toca "Rápido": es la forma guiada.');
    const tab = document.getElementById('tab-btn-obj-constraints');
    const docked = /has-right-dock-(open|overlay)/.test(document.documentElement.className);
    if (!docked) {
      return step(firstVisible('#btn-right-dock-edge'), 'Abre el panel derecho (la pestañita de la orilla).', [
        ['Ábrelo por mí', () => { openRightDock({ view: 'object' }); tick(); }],
      ]);
    }
    if (!sceneStore.selected) {
      return step(
        null,
        'Toca la bola naranja (A) del área de práctica para empezar. Ya te la marqué con brillo y flecha.',
        [['Selecciónala por mí', () => { selectObject(lesson.parts.a); setBeaconPart(null); tick(); }]],
        lesson.parts.a,
        'Toca: Bola A (naranja)'
      );
    }
    if (tab?.getClientRects().length) return step(tab, 'Abre la pestaña "Restricciones".');
    return step(firstVisible('#btn-dock-view-object'), 'Toca "Objeto" para ver las propiedades.');
  }

  function finished() {
    const { parts, preset } = lesson;
    const label = preset?.label || 'R + R2';
    lesson = null;
    mascot.classList.remove('is-thinking');
    setBeaconPart(null);
    finishTubularPiston(parts, preset);
    const moveTip = () => {
      selectObject(parts.b);
      framePracticeArea(parts.group);
      setTarget(firstVisible('[data-mode="translate"]'));
    };
    setTarget(firstVisible('[data-mode="translate"]'));
    const hasWp = Array.isArray(preset?.waypoints) && preset.waypoints.length > 0;
    const summaryText = hasWp
      ? `¡Lo lograste! Ya tienes tu hidráulico "${label}" con sus puntos internos, 3 tubos y topes Mín/Máx. Selecciona la bola azul (B), toca Mover y pruébalo.`
      : `¡Lo lograste! Ya tienes tu hidráulico (${label}) de 3 tubos telescópicos con topes Mín y Máx. Selecciona la bola azul (B), toca Mover y pruébalo.`;
    say(
      summaryText,
      [
        ['Mover la bola azul (B)', moveTip],
        ['Armar otro tipo', () => startLesson()],
        back,
      ],
      '¡Listo!'
    );
    triggerCelebrate();
  }

  /* ---------- Señal directa sobre el botón (0 desfase) + señal 3D sobre la pieza ---------- */
  const _proj = new Vec3();

  function setTarget(node) {
    const next = node && node.isConnected && !bubble.hidden ? node : null;
    if (lastTarget && lastTarget !== next) {
      lastTarget.classList.remove('mg-target-highlight');
    }
    if (next && next !== lastTarget) {
      scrollInside(next);
    }
    lastTarget = next;
    ring.hidden = true;
    if (lastTarget) {
      lastTarget.classList.add('mg-target-highlight');
    }
    place();
  }

  function restoreBeaconEmissive() {
    if (beaconPart?.material?.emissive && beaconOrigEmissive !== null) {
      beaconPart.material.emissive.setHex(beaconOrigEmissive);
      markViewportDirty(2);
    }
    beaconOrigEmissive = null;
  }

  function setBeaconPart(part, label = '') {
    const valid = part && isInScene(part) && !bubble.hidden ? part : null;
    if (valid === beaconPart) {
      if (valid && label) beaconPill.textContent = label;
      return;
    }
    restoreBeaconEmissive();
    beaconPart = valid;
    if (!beaconPart) {
      beacon.hidden = true;
      if (beaconRaf) {
        cancelAnimationFrame(beaconRaf);
        beaconRaf = 0;
      }
      return;
    }
    if (beaconPart.material?.emissive) {
      beaconOrigEmissive = beaconPart.material.emissive.getHex();
    }
    beaconPill.textContent = label || `Toca: ${beaconPart.name || 'esta pieza'}`;
    beacon.hidden = false;
    updateBeaconFrame();
    ensureBeaconLoop();
  }

  function updateBeaconFrame() {
    if (!beaconPart || !isInScene(beaconPart) || bubble.hidden || !viewport.camera) {
      beacon.hidden = true;
      return;
    }
    // Pulso dorado suave en el propio modelo 3D
    if (beaconPart.material?.emissive) {
      const pulse = 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(performance.now() * 0.008));
      beaconPart.material.emissive.setRGB(pulse * 1.0, pulse * 0.66, pulse * 0.08);
      markViewportDirty(1);
    }
    // Actualizar toda la cadena de padres (el grupo de práctica está en x >= 13.5) y la cámara
    beaconPart.updateWorldMatrix?.(true, false);
    viewport.camera.updateWorldMatrix?.(true, false);

    const e = beaconPart.matrixWorld?.elements;
    const bb = beaconPart.geometry?.boundingBox || (beaconPart.geometry?.computeBoundingBox?.(), beaconPart.geometry?.boundingBox);
    let wx = e ? e[12] : (beaconPart.position?.x || 0);
    let wy = e ? e[13] : (beaconPart.position?.y || 0);
    let wz = e ? e[14] : (beaconPart.position?.z || 0);

    if (e && bb?.min && bb?.max) {
      const xs = [bb.min.x, bb.max.x];
      const ys = [bb.min.y, bb.max.y];
      const zs = [bb.min.z, bb.max.z];
      let sumX = 0;
      let sumZ = 0;
      let maxY = -Infinity;
      for (let ix = 0; ix < 2; ix++) {
        for (let iy = 0; iy < 2; iy++) {
          for (let iz = 0; iz < 2; iz++) {
            const lx = xs[ix];
            const ly = ys[iy];
            const lz = zs[iz];
            sumX += e[0] * lx + e[4] * ly + e[8] * lz + e[12];
            const cy = e[1] * lx + e[5] * ly + e[9] * lz + e[13];
            sumZ += e[2] * lx + e[6] * ly + e[10] * lz + e[14];
            if (cy > maxY) maxY = cy;
          }
        }
      }
      wx = sumX / 8;
      wz = sumZ / 8;
      wy = maxY + 0.14;
    } else {
      wy += 0.36;
    }

    _proj.set(wx, wy, wz).project(viewport.camera);
    if (_proj.z < -1 || _proj.z > 1 || !Number.isFinite(_proj.x) || !Number.isFinite(_proj.y)) {
      beacon.hidden = true;
      return;
    }

    // Proyectar sobre el rectángulo REAL del canvas 3D (#viewport), no sobre toda la ventana
    const canvasEl = document.getElementById('viewport');
    const cRect = canvasEl ? logical(canvasEl.getBoundingClientRect()) : null;
    const baseLeft = cRect && cRect.width > 20 ? cRect.left : 0;
    const baseTop = cRect && cRect.height > 20 ? cRect.top : 0;
    const baseW = cRect && cRect.width > 20 ? cRect.width : size().w;
    const baseH = cRect && cRect.height > 20 ? cRect.height : size().h;
    const sx = baseLeft + (_proj.x * 0.5 + 0.5) * baseW;
    const sy = baseTop + (-_proj.y * 0.5 + 0.5) * baseH;

    if (
      sx < baseLeft - 48 ||
      sx > baseLeft + baseW + 48 ||
      sy < baseTop - 48 ||
      sy > baseTop + baseH + 48
    ) {
      beacon.hidden = true;
      return;
    }

    beacon.hidden = false;
    beacon.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
  }

  function ensureBeaconLoop() {
    if (beaconRaf) return;
    const step = () => {
      if (!layer.isConnected || !beaconPart || bubble.hidden) {
        beaconRaf = 0;
        if (!beaconPart || bubble.hidden) restoreBeaconEmissive();
        beacon.hidden = true;
        return;
      }
      updateBeaconFrame();
      beaconRaf = requestAnimationFrame(step);
    };
    beaconRaf = requestAnimationFrame(step);
  }

  function drawRing() {
    ring.hidden = true;
    if (lastTarget && (!lastTarget.isConnected || bubble.hidden)) {
      lastTarget.classList.remove('mg-target-highlight');
      lastTarget = null;
    }
  }

  const timer = setInterval(() => {
    if (!layer.isConnected) {
      restoreBeaconEmissive();
      if (beaconRaf) cancelAnimationFrame(beaconRaf);
      if (lastTarget) lastTarget.classList.remove('mg-target-highlight');
      return clearInterval(timer);
    }
    if (drag || winDrag) return;
    if (lesson) tick();
    place();
    drawRing();
  }, 300);
  addEventListener('resize', () => { place(); if (beaconPart) updateBeaconFrame(); });

  menu();
  triggerWave(1200);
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

/* Normaliza texto para el buscador de combinaciones de Made. */
function normalizeSearchText(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[+/·,;|()\-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const CANONICAL_PART_TOKENS = new Set(['r', 'r2', 'p', 'rint', 'rint2', 'nada', 'z', 'x']);

export function filterHydraulicPresets(presets, query) {
  const list = Array.isArray(presets) ? presets : [];
  const norm = normalizeSearchText(query);
  if (!norm) return list;

  const qTokens = norm.split(' ').filter(Boolean);
  const qCounts = new Map();
  for (const t of qTokens) {
    if (CANONICAL_PART_TOKENS.has(t)) {
      qCounts.set(t, (qCounts.get(t) || 0) + 1);
    }
  }

  const scored = [];
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    const pTokens = Array.isArray(p.tokens) ? p.tokens.map((t) => String(t).toLowerCase()) : [];
    const pCounts = new Map();
    for (const t of pTokens) {
      pCounts.set(t, (pCounts.get(t) || 0) + 1);
    }
    const haystack = normalizeSearchText(
      `${p.label || ''} ${p.badge || ''} ${p.desc || ''} ${p.stationNum ? `estacion ${p.stationNum} est ${p.stationNum}` : ''}`
    );

    let allMatch = true;
    for (const qt of qTokens) {
      if (CANONICAL_PART_TOKENS.has(qt)) {
        const needed = qCounts.get(qt) || 1;
        if ((pCounts.get(qt) || 0) < needed) {
          allMatch = false;
          break;
        }
      } else if (!haystack.includes(qt)) {
        allMatch = false;
        break;
      }
    }
    if (!allMatch) continue;

    // Ranking: coincidencia exacta de piezas > menos piezas extra > orden original
    const pCore = pTokens.filter((t) => ['r', 'r2', 'p', 'rint', 'rint2', 'nada'].includes(t));
    const qCore = qTokens.filter((t) => ['r', 'r2', 'p', 'rint', 'rint2', 'nada'].includes(t));
    const extraCount = Math.max(0, pCore.length - qCore.length);
    const labelExact = normalizeSearchText(p.label) === norm ? 0 : 1;
    const coreExact = qCore.length > 0 && extraCount === 0 ? 0 : 1;
    const axisPenalty = qTokens.some((t) => t === 'z' || t === 'x') && extraCount > 0 ? 1 : 0;
    const score = labelExact * 1000 + coreExact * 500 + axisPenalty * 100 + extraCount * 10 + i * 0.001;
    scored.push({ p, score });
  }

  scored.sort((a, b) => a.score - b.score);
  return scored.map((entry) => entry.p);
}

/* Alinea los 3 tubos telescópicos entre A y B respetando la variante, puntos internos y topes Mín/Máx. */
function finishTubularPiston(parts, preset = null) {
  const rig = collectHydraulicAssemblies(viewport.scene).find((r) => r.anchorA === parts.a && r.anchorB === parts.b);
  if (!rig) return;
  const fallbackSpecs = Array.isArray(preset?.joints)
    ? preset.joints
    : [
        { kind: 'R', targetPoint: 'A' },
        { kind: 'R2', targetPoint: 'B' },
      ];
  const joints = rig.joints.length
    ? rig.joints.map((j) => ({ ...j }))
    : fallbackSpecs.map((spec, idx) => ({
        id: `${rig.rigId}_j${idx}`,
        type: spec.kind,
        node: spec.targetPoint === 'A' ? parts.a : parts.b,
        localOffset: [0, 0, 0],
        axisDir: [0, 0, 1],
        snapMode: 'center',
        markerRadius: 0.22,
        lockAxes: true,
      }));
  const hasWaypoints = Array.isArray(rig.waypoints) && rig.waypoints.length > 0;
  const hasMin = Boolean(rig.useMinDist && Number.isFinite(Number(rig.minDist)));
  const hasMax = Boolean(rig.useMaxDist && Number.isFinite(Number(rig.maxDist)));
  let minDist = hasMin ? Math.max(0.2, Number(rig.minDist)) : 0.88;
  let maxDist = hasMax ? Math.max(0.3, Number(rig.maxDist)) : 2.25;
  if (minDist > maxDist) [minDist, maxDist] = [maxDist, minDist];
  if (maxDist - minDist < 0.1) maxDist = minDist + 0.1;

  applyHydraulicAssembly(
    {
      rigId: rig.rigId,
      name: rig.name || `Pistón Práctica (${preset?.label || 'R + R2'})`,
      anchorA: parts.a,
      intermediates: hasWaypoints && rig.intermediates?.length ? rig.intermediates : [parts.barrel, parts.sleeve, parts.rod],
      waypoints: hasWaypoints ? rig.waypoints : [],
      chainOrder: hasWaypoints && Array.isArray(rig.chainOrder) ? rig.chainOrder : [],
      telescoping: hasWaypoints ? rig.waypoints.some((w) => w.role !== 'P') : false,
      anchorB: parts.b,
      joints,
      useMinDist: true,
      minDist,
      useMaxDist: true,
      maxDist,
      enforceStroke: true,
      axis: '+y',
    },
    viewport.scene,
    { isPreview: false, preservePositions: hasWaypoints }
  );
  markProjectDirty();
  markViewportDirty(6);
}

/* Busca una zona completamente despejada a un lado de todas las estaciones existentes. */
function findEmptyPracticeSpot() {
  let maxX = 6.5;
  for (const obj of sceneStore.userObjects || []) {
    if (!obj || !isInScene(obj) || obj.name === 'Práctica con Made') continue;
    const x = Number(obj.position?.x) || 0;
    if (x > maxX) maxX = x;
  }
  return { x: Math.max(13.5, Math.ceil(maxX + 6.5)), y: 0, z: 0 };
}

function framePracticeArea(group) {
  if (!group) return;
  focusOnObject(group);
  const ctrl = viewport.controls;
  if (ctrl && ctrl.camera && ctrl.target) {
    const gx = Number(group.position?.x) || 0;
    const gy = Number(group.position?.y) || 0;
    const gz = Number(group.position?.z) || 0;
    ctrl.target.set(gx + 0.55, gy + 1.05, gz);
    ctrl.camera.position.set(gx + 0.9, gy + 2.1, gz + 5.2);
    ctrl.syncFromCamera?.();
  }
  markViewportDirty(6);
}

function createPracticeParts() {
  const prev = sceneStore.userObjects.filter((o) => o && o.name === 'Práctica con Made');
  for (const old of prev) {
    old.parent?.remove?.(old);
    const idx = sceneStore.userObjects.indexOf(old);
    if (idx >= 0) sceneStore.userObjects.splice(idx, 1);
  }

  const mat = (color, metalness = 0.6, roughness = 0.35) => new StandardMaterial({ color, metalness, roughness });
  const shiftY = (geo, dy) => {
    const pos = geo?.attributes?.position;
    if (!pos?.array) return geo;
    for (let i = 1; i < pos.array.length; i += 3) pos.array[i] += dy;
    pos.needsUpdate = true;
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
  const tube = (name, r, len, color, centered, metalness, roughness, x, y, z) =>
    make(
      name,
      centered ? new CylinderGeometry(r, r, len, 20) : shiftY(new CylinderGeometry(r, r, len, 20), len * 0.5),
      mat(color, metalness, roughness),
      x,
      y,
      z
    );

  const spot = findEmptyPracticeSpot();
  const group = new Object3D();
  group.name = 'Práctica con Made';
  group.isFolder = true;
  group.selectChildrenAsGroup = false;
  group.userData = { isFolder: true };
  group.position.set(spot.x, spot.y, spot.z);

  const plinth = make('Plataforma de práctica', new BoxGeometry(3.4, 0.08, 2.2), mat(0x1e293b, 0.18, 0.78), 0.55, -0.04, 0);
  const trim = make('Marco zona libre', new BoxGeometry(3.52, 0.025, 2.32), mat(0x38bdf8, 0.45, 0.38), 0.55, -0.075, 0);
  trim.castShadow = false;
  const pedestal = make('Base de apoyo', new CylinderGeometry(0.28, 0.34, 0.16, 20), mat(0x334155, 0.55, 0.44), 0, 0.08, 0);

  const a = make('Bola A (naranja)', new SphereGeometry(0.115, 16, 12), mat(0xf97316, 0.25, 0.42), 0, 0.27, 0);
  const b = make('Bola B (azul)', new SphereGeometry(0.115, 16, 12), mat(0x38bdf8, 0.25, 0.42), 0, 1.75, 0);

  // Tres tubos separados y bien visibles (como Estación 5: Pistón R + R2)
  const barrel = tube('Tubo 1: Cilindro', 0.12, 0.85, 0x64748b, false, 0.74, 0.32, 0.68, 0.27, 0.14);
  const sleeve = tube('Tubo 2: Tubo medio', 0.088, 0.8, 0x94a3b8, true, 0.8, 0.24, 1.12, 1.12, 0.14);
  const rod = tube('Tubo 3: Vástago', 0.058, 0.85, 0xe2e8f0, false, 0.94, 0.15, 1.52, 1.1, 0.14);

  group.add(trim, plinth, pedestal, a, b, barrel, sleeve, rod);
  [group, trim, plinth, pedestal, a, b, barrel, sleeve, rod].forEach((n) => markUserNode(n));

  viewport.scene.add(group);
  sceneStore.userObjects.push(group);
  renderObjectList();
  markProjectDirty();
  selectObject(a);
  framePracticeArea(group);
  return { group, a, b, barrel, sleeve, rod };
}
