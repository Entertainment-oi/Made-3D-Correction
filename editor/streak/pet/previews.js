import { getChestDef, getPetAnimationDef, getRarityMeta } from '../catalog.js';
import { nextId } from './helpers.js';

export function renderAnimationPreviewSvg(animId, size = 56) {
  const def = getPetAnimationDef(animId);
  if (!def) return '';
  const uid = nextId('anim');
  const col = def.color || '#38bdf8';
  const rar = getRarityMeta(def.rarity);
  const rim = rar.color || col;
  const key = def.iconKey || 'bounce';

  let glyph = '';
  switch (key) {
    case 'bounce':
      glyph = `
        <path d="M16 46 Q32 52 48 46" fill="none" stroke="${col}" stroke-width="2.2" stroke-linecap="round" opacity="0.55"/>
        <ellipse cx="32" cy="39" rx="13" ry="6.5" fill="${col}" opacity="0.26"/>
        <circle cx="32" cy="24" r="10.5" fill="url(#${uid}_g)" stroke="#ffffff" stroke-opacity="0.35" stroke-width="1.4"/>
        <path d="M22 19 L17 13 M42 19 L47 13" stroke="${col}" stroke-width="2.2" stroke-linecap="round"/>
        <path d="M28 24.5 L30.5 22 L33.5 25 L36 22.5" fill="none" stroke="#0f172a" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
      `;
      break;
    case 'wiggle':
      glyph = `
        <path d="M14 25 C11 30 11 36 14 41" fill="none" stroke="${col}" stroke-width="2.4" stroke-linecap="round" opacity="0.7"/>
        <path d="M50 25 C53 30 53 36 50 41" fill="none" stroke="${col}" stroke-width="2.4" stroke-linecap="round" opacity="0.7"/>
        <path d="M32 45 C22 39 19 32 19 26.5 C19 22 22.8 19 26.8 19 C29.2 19 31.1 20.4 32 22.2 C32.9 20.4 34.8 19 37.2 19 C41.2 19 45 22 45 26.5 C45 32 42 39 32 45 Z" fill="url(#${uid}_g)" stroke="#fff" stroke-opacity="0.4" stroke-width="1.4"/>
      `;
      break;
    case 'breathe':
      glyph = `
        <circle cx="32" cy="32" r="20" fill="none" stroke="${col}" stroke-width="1.8" stroke-dasharray="4 4" opacity="0.6"/>
        <circle cx="32" cy="32" r="14" fill="${col}" opacity="0.24"/>
        <circle cx="32" cy="32" r="8.5" fill="url(#${uid}_g)" stroke="#fff" stroke-opacity="0.45" stroke-width="1.2"/>
        <circle cx="32" cy="32" r="3" fill="#ffffff" opacity="0.9"/>
      `;
      break;
    case 'spin':
      glyph = `
        <path d="M18 22 A18 18 0 0 1 48 25" fill="none" stroke="${col}" stroke-width="3" stroke-linecap="round"/>
        <polyline points="43,19 49,25 41,28" fill="none" stroke="${col}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M46 42 A18 18 0 0 1 16 39" fill="none" stroke="${col}" stroke-width="3" stroke-linecap="round" opacity="0.72"/>
        <polyline points="21,45 15,39 23,36" fill="none" stroke="${col}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" opacity="0.72"/>
        <circle cx="32" cy="32" r="6.5" fill="url(#${uid}_g)"/>
      `;
      break;
    case 'sway':
      glyph = `
        <path d="M32 48 L32 38" stroke="${col}" stroke-width="2.4" stroke-linecap="round" opacity="0.6"/>
        <g transform="rotate(-14 32 36)">
          <rect x="20" y="18" width="24" height="22" rx="9" fill="url(#${uid}_g)" stroke="#fff" stroke-opacity="0.38" stroke-width="1.4"/>
          <circle cx="28" cy="28" r="2.2" fill="#0f172a"/>
          <circle cx="36" cy="28" r="2.2" fill="#0f172a"/>
        </g>
        <path d="M48 16 L51 12 M51 22 L55 21" stroke="${col}" stroke-width="2.2" stroke-linecap="round"/>
      `;
      break;
    case 'drift':
      glyph = `
        <path d="M14 32 C14 21 27 21 32 32 C37 43 50 43 50 32 C50 21 37 21 32 32 C27 43 14 43 14 32 Z" fill="none" stroke="${col}" stroke-width="3" stroke-linecap="round" opacity="0.88"/>
        <circle cx="21" cy="26" r="4.8" fill="url(#${uid}_g)"/>
        <circle cx="44" cy="36" r="3.4" fill="#fff" opacity="0.85"/>
      `;
      break;
    case 'stars':
      glyph = `
        <polygon points="32,12 36.2,23.2 48,24 38.8,31.6 41.8,43.2 32,36.8 22.2,43.2 25.2,31.6 16,24 27.8,23.2" fill="url(#${uid}_g)" stroke="#fff" stroke-opacity="0.48" stroke-width="1.2" stroke-linejoin="round"/>
        <circle cx="15" cy="15" r="2.3" fill="${col}"/>
        <circle cx="50" cy="18" r="1.9" fill="#fde047"/>
        <circle cx="48" cy="46" r="2.6" fill="${col}"/>
      `;
      break;
    case 'music':
      glyph = `
        <path d="M25 40 V19 L45 14 V35" fill="none" stroke="${col}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M25 25 L45 20" stroke="${col}" stroke-width="2.4" stroke-linecap="round" opacity="0.7"/>
        <ellipse cx="20.5" cy="41.5" rx="6" ry="4.5" fill="url(#${uid}_g)"/>
        <ellipse cx="40.5" cy="36.5" rx="6" ry="4.5" fill="url(#${uid}_g)"/>
        <circle cx="50" cy="24" r="2" fill="#fff" opacity="0.85"/>
      `;
      break;
    case 'elastic':
      glyph = `
        <path d="M12 32 L19 25 L25 39 L31 23 L37 41 L43 26 L49 35 L53 32" fill="none" stroke="${col}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="12" cy="32" r="4" fill="#fff" opacity="0.9"/>
        <circle cx="53" cy="32" r="4" fill="url(#${uid}_g)"/>
      `;
      break;
    case 'quantum':
      glyph = `
        <polygon points="32,12 49,22 49,42 32,52 15,42 15,22" fill="none" stroke="${col}" stroke-width="2.4" stroke-dasharray="5 3"/>
        <polygon points="32,19 42,32 32,45 22,32" fill="url(#${uid}_g)" stroke="#fff" stroke-opacity="0.5" stroke-width="1.2"/>
        <circle cx="32" cy="32" r="3.4" fill="#ffffff"/>
      `;
      break;
    case 'levitate':
      glyph = `
        <ellipse cx="32" cy="47" rx="14" ry="4" fill="none" stroke="${col}" stroke-width="2.2" opacity="0.78"/>
        <ellipse cx="32" cy="47" rx="8" ry="2.2" fill="${col}" opacity="0.45"/>
        <circle cx="32" cy="26" r="11" fill="url(#${uid}_g)" stroke="#fff" stroke-opacity="0.42" stroke-width="1.4"/>
        <path d="M16 20 Q32 8 48 20" fill="none" stroke="#e9d5ff" stroke-width="2" stroke-linecap="round" opacity="0.7"/>
      `;
      break;
    case 'zoomies':
      glyph = `
        <path d="M12 24 H24 M10 32 H21 M14 40 H26" stroke="${col}" stroke-width="2.4" stroke-linecap="round" opacity="0.78"/>
        <polygon points="38,12 25,34 34,34 29,52 46,27 36,27" fill="url(#${uid}_g)" stroke="#fff" stroke-opacity="0.5" stroke-width="1.2" stroke-linejoin="round"/>
      `;
      break;
    case 'supernova':
      glyph = `
        <circle cx="32" cy="32" r="20" fill="${col}" opacity="0.2"/>
        <path d="M32 8 L35.8 25.2 L52 16 L39.5 29.8 L56 32 L39.5 34.2 L52 48 L35.8 38.8 L32 56 L28.2 38.8 L12 48 L24.5 34.2 L8 32 L24.5 29.8 L12 16 L28.2 25.2 Z" fill="url(#${uid}_g)" stroke="#fff" stroke-opacity="0.55" stroke-width="1"/>
        <circle cx="32" cy="32" r="5" fill="#fffbeb"/>
      `;
      break;
    case 'disco':
      glyph = `
        <circle cx="32" cy="32" r="17" fill="url(#${uid}_prism)" stroke="#fff" stroke-opacity="0.55" stroke-width="1.4"/>
        <path d="M15 32 H49 M32 15 V49 M20 20 L44 44 M44 20 L20 44" stroke="#ffffff" stroke-opacity="0.35" stroke-width="1.2"/>
        <polygon points="15,14 17,19 22,20 17,22 15,27 13,22 8,20 13,19" fill="#fde047"/>
        <polygon points="50,38 51.5,42 55.5,43 51.5,44.5 50,48.5 48.5,44.5 44.5,43 48.5,42" fill="#38bdf8"/>
      `;
      break;
    case 'comet':
      glyph = `
        <path d="M12 48 Q24 38 38 22" fill="none" stroke="${col}" stroke-width="7" stroke-linecap="round" opacity="0.28"/>
        <path d="M15 45 Q26 36 39 23" fill="none" stroke="#fde047" stroke-width="3.2" stroke-linecap="round" opacity="0.82"/>
        <polygon points="43,12 46.5,20 55,21 48.5,26.8 50.5,35 43,30.5 35.5,35 37.5,26.8 31,21 39.5,20" fill="url(#${uid}_g)" stroke="#fff" stroke-opacity="0.5" stroke-width="1.1"/>
      `;
      break;
    case 'jingle':
      glyph = `
        <path d="M32 14 C23 14 19 21 19 30 V39 L14 43 H50 L45 39 V30 C45 21 41 14 32 14 Z" fill="url(#${uid}_g)" stroke="#fde047" stroke-width="1.6" stroke-linejoin="round"/>
        <circle cx="32" cy="46.5" r="4" fill="#fde047"/>
        <path d="M26 16 Q32 10 38 16" fill="none" stroke="#4ade80" stroke-width="2.6" stroke-linecap="round"/>
        <path d="M12 24 L9 20 M52 24 L55 20" stroke="#fde047" stroke-width="2.2" stroke-linecap="round"/>
      `;
      break;
    case 'snowdance':
      glyph = `
        <g stroke="${col}" stroke-width="2.8" stroke-linecap="round">
          <line x1="32" y1="11" x2="32" y2="53"/>
          <line x1="13" y1="22" x2="51" y2="42"/>
          <line x1="51" y1="22" x2="13" y2="42"/>
        </g>
        <g stroke="#e0f2fe" stroke-width="1.9" stroke-linecap="round">
          <polyline points="27,16 32,21 37,16"/>
          <polyline points="27,48 32,43 37,48"/>
        </g>
        <circle cx="32" cy="32" r="5.5" fill="url(#${uid}_g)" stroke="#fff" stroke-width="1.2"/>
      `;
      break;
    case 'sleigh':
      glyph = `
        <path d="M12 42 Q26 42 36 33 L46 21" fill="none" stroke="${col}" stroke-width="4" stroke-linecap="round" opacity="0.5"/>
        <path d="M14 40 H41 Q49 40 50 32" fill="none" stroke="#fde047" stroke-width="3.2" stroke-linecap="round"/>
        <rect x="20" y="25" width="22" height="12" rx="4" fill="url(#${uid}_g)" stroke="#fde047" stroke-width="1.4"/>
        <polygon points="48,13 50,18 55,19 50,21 48,26 46,21 41,19 46,18" fill="#fef08a"/>
      `;
      break;
    case 'swing':
      glyph = `
        <path d="M14 14 Q32 22 50 14" fill="none" stroke="${col}" stroke-width="2" stroke-dasharray="3 3" opacity="0.55"/>
        <line x1="32" y1="12" x2="40" y2="38" stroke="${rim}" stroke-width="2.6" stroke-linecap="round"/>
        <circle cx="40" cy="41" r="8" fill="url(#${uid}_g)" stroke="#fff" stroke-opacity="0.45" stroke-width="1.2"/>
        <path d="M22 44 Q18 39 18 32" fill="none" stroke="${col}" stroke-width="2.2" stroke-linecap="round" opacity="0.65"/>
      `;
      break;
    case 'panic':
      glyph = `
        <path d="M18 18 L12 12 M46 18 L52 12 M15 32 H9 M55 32 H49" stroke="${col}" stroke-width="2.4" stroke-linecap="round"/>
        <rect x="28" y="16" width="8" height="22" rx="4" fill="url(#${uid}_g)" stroke="#fff" stroke-opacity="0.4" stroke-width="1.1"/>
        <circle cx="32" cy="46" r="4.5" fill="url(#${uid}_g)" stroke="#fff" stroke-opacity="0.4" stroke-width="1.1"/>
      `;
      break;
    case 'jetpack':
      glyph = `
        <path d="M16 48 Q22 38 30 34" fill="none" stroke="#fde047" stroke-width="6" stroke-linecap="round" opacity="0.6"/>
        <path d="M13 51 Q19 43 26 39" fill="none" stroke="${col}" stroke-width="3" stroke-linecap="round"/>
        <path d="M46 16 C38 18 29 25 26 34 L34 42 C43 39 50 30 52 22 Z" fill="url(#${uid}_g)" stroke="#fff" stroke-opacity="0.5" stroke-width="1.2"/>
        <circle cx="40" cy="27" r="3.4" fill="#e0f2fe"/>
      `;
      break;
    case 'faint':
      glyph = `
        <ellipse cx="32" cy="45" rx="19" ry="7" fill="${col}" opacity="0.22"/>
        <path d="M18 38 C22 24 42 24 46 38 Z" fill="url(#${uid}_g)" stroke="#fff" stroke-opacity="0.35" stroke-width="1.2"/>
        <path d="M23 19 L29 25 M29 19 L23 25 M37 19 L43 25 M43 19 L37 25" stroke="#f8fafc" stroke-width="2.4" stroke-linecap="round"/>
      `;
      break;
    case 'sob':
      glyph = `
        <path d="M16 26 Q24 22 30 26 M34 26 Q40 22 48 26" fill="none" stroke="#e2e8f0" stroke-width="2.6" stroke-linecap="round"/>
        <path d="M22 31 C22 31 16 41 16 45 A6 6 0 0 0 28 45 C28 41 22 31 22 31 Z" fill="url(#${uid}_g)"/>
        <path d="M42 33 C42 33 36 42 36 46 A6 6 0 0 0 48 46 C48 42 42 33 42 33 Z" fill="url(#${uid}_g)" opacity="0.86"/>
      `;
      break;
    case 'shatter':
      glyph = `
        <polygon points="32,10 50,24 42,50 18,48 14,22" fill="${col}" fill-opacity="0.2" stroke="${col}" stroke-width="2"/>
        <polyline points="32,10 28,27 38,34 31,49" fill="none" stroke="#ecfeff" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
        <polygon points="20,16 24,20 18,22" fill="#e0f2fe"/>
        <polygon points="46,34 52,32 48,40" fill="#a5f3fc"/>
      `;
      break;
    case 'ghost':
      glyph = `
        <path d="M18 46 V30 A14 14 0 0 1 46 30 V46 L40 41 L32 47 L24 41 Z" fill="url(#${uid}_g)" stroke="#fff" stroke-opacity="0.5" stroke-width="1.3" stroke-linejoin="round"/>
        <circle cx="27" cy="29" r="3" fill="#1e1b4b"/>
        <circle cx="37" cy="29" r="3" fill="#1e1b4b"/>
        <ellipse cx="32" cy="36" rx="3" ry="2.2" fill="#1e1b4b" opacity="0.72"/>
      `;
      break;
    case 'eclipse':
      glyph = `
        <circle cx="32" cy="32" r="20" fill="${col}" opacity="0.28"/>
        <circle cx="32" cy="32" r="15" fill="#0f172a" stroke="url(#${uid}_g)" stroke-width="4.2"/>
        <polygon points="48,14 50,19 55,20 50,22 48,27 46,22 41,20 46,19" fill="#fde047"/>
      `;
      break;
    default:
      glyph = `<circle cx="32" cy="32" r="14" fill="url(#${uid}_g)"/>`;
  }

  return `
    <svg class="m3d-anim-preview-svg is-trigger-${def.trigger} is-rarity-${def.rarity}" data-anim-key="${def.iconKey}" viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="${uid}_g" x1="15%" y1="10%" x2="85%" y2="90%">
          <stop offset="0%" stop-color="#ffffff" stop-opacity="0.92"/>
          <stop offset="35%" stop-color="${col}"/>
          <stop offset="100%" stop-color="${rim}"/>
        </linearGradient>
        <linearGradient id="${uid}_prism" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#ec4899"/>
          <stop offset="35%" stop-color="#fbbf24"/>
          <stop offset="70%" stop-color="#38bdf8"/>
          <stop offset="100%" stop-color="#a855f7"/>
        </linearGradient>
      </defs>
      <rect x="4" y="4" width="56" height="56" rx="16" fill="${col}" fill-opacity="0.11" stroke="${rim}" stroke-opacity="0.34" stroke-width="1.4"/>
      <g class="m3d-anim-preview-glyph">${glyph}</g>
    </svg>
  `;
}

export function renderChestSvg(chestId, { size = 64, open = false, idle = false } = {}) {
  const chest = getChestDef(chestId) || getChestDef('chest_normal');
  const id = chest?.id || 'chest_normal';
  const uid = nextId('chest');
  const tierClass =
    id === 'chest_legendary'
      ? 'is-chest-legendary'
      : id === 'chest_rare'
        ? 'is-chest-rare'
        : 'is-chest-normal';

  const raysMarkup = open
    ? id === 'chest_legendary'
      ? `<g class="chest-open-rays">
          <polygon points="60,54 12,2 42,-2" fill="url(#${uid}_beam)" opacity="0.72" />
          <polygon points="60,54 46,-6 74,-6" fill="url(#${uid}_beam)" opacity="0.9" />
          <polygon points="60,54 78,-2 108,2" fill="url(#${uid}_beam)" opacity="0.72" />
          <circle cx="60" cy="48" r="22" fill="#fef08a" opacity="0.55" />
          <path d="M26 24 l2 -6 l2 6 l6 2 l-6 2 l-2 6 l-2 -6 l-6 -2 z" fill="#fde047" />
          <path d="M94 22 l1.8 -5 l1.8 5 l5 1.8 l-5 1.8 l-1.8 5 l-1.8 -5 l-5 -1.8 z" fill="#f0abfc" />
        </g>`
      : id === 'chest_rare'
        ? `<g class="chest-open-rays">
            <polygon points="60,54 22,6 50,2" fill="url(#${uid}_beam)" opacity="0.6" />
            <polygon points="60,54 50,0 70,0" fill="url(#${uid}_beam)" opacity="0.82" />
            <polygon points="60,54 70,2 98,6" fill="url(#${uid}_beam)" opacity="0.6" />
            <circle cx="60" cy="50" r="18" fill="#bae6fd" opacity="0.5" />
            <path d="M30 28 l1.8 -5 l1.8 5 l5 1.8 l-5 1.8 l-1.8 5 l-1.8 -5 l-5 -1.8 z" fill="#7dd3fc" />
          </g>`
        : `<g class="chest-open-rays">
            <polygon points="60,56 32,14 60,10 88,14" fill="url(#${uid}_beam)" opacity="0.55" />
            <circle cx="60" cy="52" r="14" fill="#fef3c7" opacity="0.45" />
          </g>`
    : '';

  if (id === 'chest_legendary') {
    const lidTransform = open ? 'translate(0,-14) rotate(-18 22 50)' : '';
    return `
      <svg class="m3d-chest-svg ${tierClass} ${open ? 'is-open' : ''} ${idle ? 'is-idle' : ''}" viewBox="-8 -10 136 134" width="${size}" height="${size}" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" style="overflow:visible;">
        <defs>
          <radialGradient id="${uid}_aura" cx="50%" cy="54%" r="54%">
            <stop offset="0%" stop-color="#f59e0b" stop-opacity="0.52" />
            <stop offset="55%" stop-color="#a855f7" stop-opacity="0.22" />
            <stop offset="100%" stop-color="#a855f7" stop-opacity="0" />
          </radialGradient>
          <linearGradient id="${uid}_body" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#6b1d45" />
            <stop offset="55%" stop-color="#3b1133" />
            <stop offset="100%" stop-color="#1e0b20" />
          </linearGradient>
          <linearGradient id="${uid}_lid" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#9d174d" />
            <stop offset="60%" stop-color="#581c4f" />
            <stop offset="100%" stop-color="#3b1133" />
          </linearGradient>
          <linearGradient id="${uid}_gold" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#fef08a" />
            <stop offset="42%" stop-color="#f59e0b" />
            <stop offset="85%" stop-color="#b45309" />
            <stop offset="100%" stop-color="#fde047" />
          </linearGradient>
          <radialGradient id="${uid}_gem" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stop-color="#fffbeb" />
            <stop offset="35%" stop-color="#fde047" />
            <stop offset="75%" stop-color="#f97316" />
            <stop offset="100%" stop-color="#ec4899" />
          </radialGradient>
          <linearGradient id="${uid}_beam" x1="0%" y1="100%" x2="0%" y2="0%">
            <stop offset="0%" stop-color="#fef08a" stop-opacity="0.95" />
            <stop offset="55%" stop-color="#f59e0b" stop-opacity="0.38" />
            <stop offset="100%" stop-color="#c084fc" stop-opacity="0" />
          </linearGradient>
        </defs>
        <circle class="chest-aura-pulse" cx="60" cy="60" r="56" fill="url(#${uid}_aura)" />
        <ellipse class="chest-orbit-ring" cx="60" cy="64" rx="52" ry="15" transform="rotate(-12 60 64)" fill="none" stroke="url(#${uid}_gold)" stroke-width="1.6" stroke-dasharray="10 8" opacity="0.7" />
        <ellipse cx="60" cy="108" rx="40" ry="7.5" fill="rgba(0,0,0,0.46)" />
        <g class="chest-actor">
          ${raysMarkup}
          <!-- Base chest body -->
          <path d="M18 58 L102 58 L98 99 C97.5 103 94 106 90 106 L30 106 C26 106 22.5 103 22 99 Z" fill="url(#${uid}_body)" stroke="url(#${uid}_gold)" stroke-width="3.2" stroke-linejoin="round" />
          <!-- Ornate gold corner wings -->
          <path d="M18 62 L10 56 L14 70 L20 74 Z" fill="url(#${uid}_gold)" stroke="#78350f" stroke-width="1.2" />
          <path d="M102 62 L110 56 L106 70 L100 74 Z" fill="url(#${uid}_gold)" stroke="#78350f" stroke-width="1.2" />
          <!-- Vertical golden ribs -->
          <rect x="31" y="58" width="9" height="48" rx="2" fill="url(#${uid}_gold)" stroke="#78350f" stroke-width="1" />
          <rect x="80" y="58" width="9" height="48" rx="2" fill="url(#${uid}_gold)" stroke="#78350f" stroke-width="1" />
          <!-- Inner trim glow line -->
          <line x1="20" y1="62" x2="100" y2="62" stroke="#fef08a" stroke-width="1.5" opacity="0.75" />
          <!-- Side purple jewels -->
          <circle cx="35.5" cy="86" r="2.6" fill="#e879f9" stroke="#fef08a" stroke-width="1" />
          <circle cx="84.5" cy="86" r="2.6" fill="#e879f9" stroke="#fef08a" stroke-width="1" />
          <!-- Bottom base molding -->
          <rect x="20" y="96" width="80" height="8" rx="4" fill="url(#${uid}_gold)" stroke="#78350f" stroke-width="1.2" />
          ${
            open
              ? `<path d="M22 57 L98 57 L94 65 L26 65 Z" fill="#fef08a" opacity="0.88" />`
              : ''
          }
          <!-- Lid -->
          <g class="chest-lid" transform="${lidTransform}">
            <path d="M15 58 C15 31 32 22 60 22 C88 22 105 31 105 58 Z" fill="url(#${uid}_lid)" stroke="url(#${uid}_gold)" stroke-width="3.4" stroke-linejoin="round" />
            <!-- Gold arched bands -->
            <path d="M31 58 C31 36 37 25 41 24 L48 23 C44 26 40 37 40 58 Z" fill="url(#${uid}_gold)" stroke="#78350f" stroke-width="1" />
            <path d="M89 58 C89 36 83 25 79 24 L72 23 C76 26 80 37 80 58 Z" fill="url(#${uid}_gold)" stroke="#78350f" stroke-width="1" />
            <!-- Imperial crown crest -->
            <path d="M46 25 L43 10 L53 18 L60 4 L67 18 L77 10 L74 25 Z" fill="url(#${uid}_gold)" stroke="#78350f" stroke-width="1.6" stroke-linejoin="round" />
            <circle cx="60" cy="11" r="2.6" fill="#fef08a" />
            <circle cx="45" cy="15" r="2" fill="#f0abfc" />
            <circle cx="75" cy="15" r="2" fill="#f0abfc" />
            <!-- Lid gloss -->
            <path d="M28 40 C36 30 48 28 56 28" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" opacity="0.28" />
            <!-- Front golden rim -->
            <rect x="14" y="52" width="92" height="8" rx="3.5" fill="url(#${uid}_gold)" stroke="#78350f" stroke-width="1.3" />
          </g>
          <!-- Center radiant prism lock -->
          <polygon points="60,44 74,58 60,76 46,58" fill="url(#${uid}_gold)" stroke="#78350f" stroke-width="1.8" stroke-linejoin="round" />
          <polygon points="60,49 69,58 60,70 51,58" fill="url(#${uid}_gem)" stroke="#fef9c3" stroke-width="1.2" />
          <polygon points="60,51 64,56 60,60 56,56" fill="#ffffff" opacity="0.7" />
        </g>
        <!-- Floating sparkles -->
        <g class="chest-sparkles">
          <path d="M12 28 l2 -5 l2 5 l5 2 l-5 2 l-2 5 l-2 -5 l-5 -2 z" fill="#fde047" />
          <path d="M106 34 l1.6 -4 l1.6 4 l4 1.6 l-4 1.6 l-1.6 4 l-1.6 -4 l-4 -1.6 z" fill="#f0abfc" />
          <circle cx="18" cy="86" r="2.5" fill="#fef08a" />
          <circle cx="104" cy="82" r="2.2" fill="#fbbf24" />
        </g>
      </svg>
    `;
  }

  if (id === 'chest_rare') {
    const lidTransform = open ? 'translate(0,-12) rotate(-15 24 52)' : '';
    return `
      <svg class="m3d-chest-svg ${tierClass} ${open ? 'is-open' : ''} ${idle ? 'is-idle' : ''}" viewBox="-6 -8 132 132" width="${size}" height="${size}" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" style="overflow:visible;">
        <defs>
          <radialGradient id="${uid}_aura" cx="50%" cy="56%" r="50%">
            <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.42" />
            <stop offset="100%" stop-color="#38bdf8" stop-opacity="0" />
          </radialGradient>
          <linearGradient id="${uid}_body" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#1d4ed8" />
            <stop offset="55%" stop-color="#1e3a8a" />
            <stop offset="100%" stop-color="#0f1f4d" />
          </linearGradient>
          <linearGradient id="${uid}_lid" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#3b82f6" />
            <stop offset="55%" stop-color="#1d4ed8" />
            <stop offset="100%" stop-color="#1e3a8a" />
          </linearGradient>
          <linearGradient id="${uid}_silver" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#f0f9ff" />
            <stop offset="45%" stop-color="#7dd3fc" />
            <stop offset="100%" stop-color="#0284c7" />
          </linearGradient>
          <radialGradient id="${uid}_gem" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stop-color="#f0f9ff" />
            <stop offset="45%" stop-color="#38bdf8" />
            <stop offset="100%" stop-color="#0369a1" />
          </radialGradient>
          <linearGradient id="${uid}_beam" x1="0%" y1="100%" x2="0%" y2="0%">
            <stop offset="0%" stop-color="#e0f2fe" stop-opacity="0.92" />
            <stop offset="100%" stop-color="#38bdf8" stop-opacity="0" />
          </linearGradient>
        </defs>
        <circle class="chest-aura-pulse" cx="60" cy="62" r="50" fill="url(#${uid}_aura)" />
        <ellipse cx="60" cy="108" rx="38" ry="7" fill="rgba(0,0,0,0.42)" />
        <g class="chest-actor">
          ${raysMarkup}
          <!-- Body -->
          <path d="M20 58 L100 58 L96 99 C95.5 103 92.5 106 88 106 L32 106 C27.5 106 24.5 103 24 99 Z" fill="url(#${uid}_body)" stroke="url(#${uid}_silver)" stroke-width="2.8" stroke-linejoin="round" />
          <!-- Silver bands -->
          <rect x="31" y="58" width="8.5" height="48" rx="2" fill="url(#${uid}_silver)" stroke="#0c4a6e" stroke-width="0.9" />
          <rect x="80.5" y="58" width="8.5" height="48" rx="2" fill="url(#${uid}_silver)" stroke="#0c4a6e" stroke-width="0.9" />
          <!-- Rivets -->
          <circle cx="35.2" cy="70" r="1.5" fill="#e0f2fe" />
          <circle cx="35.2" cy="92" r="1.5" fill="#e0f2fe" />
          <circle cx="84.8" cy="70" r="1.5" fill="#e0f2fe" />
          <circle cx="84.8" cy="92" r="1.5" fill="#e0f2fe" />
          <!-- Bottom molding -->
          <rect x="22" y="98" width="76" height="6" rx="3" fill="url(#${uid}_silver)" opacity="0.85" />
          ${open ? `<path d="M24 57 L96 57 L92 64 L28 64 Z" fill="#bae6fd" opacity="0.82" />` : ''}
          <!-- Lid -->
          <g class="chest-lid" transform="${lidTransform}">
            <path d="M18 58 C18 34 34 25 60 25 C86 25 102 34 102 58 Z" fill="url(#${uid}_lid)" stroke="url(#${uid}_silver)" stroke-width="3" stroke-linejoin="round" />
            <path d="M31 58 C31 38 36 28 40 27 L46 26 C42 30 39 39 39 58 Z" fill="url(#${uid}_silver)" stroke="#0c4a6e" stroke-width="0.8" />
            <path d="M89 58 C89 38 84 28 80 27 L74 26 C78 30 81 39 81 58 Z" fill="url(#${uid}_silver)" stroke="#0c4a6e" stroke-width="0.8" />
            <!-- Sapphire top crest -->
            <polygon points="60,14 68,26 60,30 52,26" fill="url(#${uid}_gem)" stroke="#e0f2fe" stroke-width="1.3" />
            <path d="M30 42 C38 33 48 31 54 31" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity="0.28" />
            <rect x="16" y="53" width="88" height="7" rx="3" fill="url(#${uid}_silver)" stroke="#0c4a6e" stroke-width="1.1" />
          </g>
          <!-- Sapphire diamond lock -->
          <polygon points="60,46 72,58 60,72 48,58" fill="url(#${uid}_silver)" stroke="#0c4a6e" stroke-width="1.5" />
          <polygon points="60,50 68,58 60,67 52,58" fill="url(#${uid}_gem)" stroke="#e0f2fe" stroke-width="1" />
          <circle cx="58" cy="56" r="2" fill="#ffffff" opacity="0.72" />
        </g>
        <g class="chest-sparkles">
          <path d="M14 34 l1.6 -4 l1.6 4 l4 1.6 l-4 1.6 l-1.6 4 l-1.6 -4 l-4 -1.6 z" fill="#7dd3fc" />
          <circle cx="105" cy="36" r="2.2" fill="#bae6fd" />
        </g>
      </svg>
    `;
  }

  // Default: chest_normal (warm wood, dark iron bands, simple brass clasp)
  const lidTransform = open ? 'translate(0,-10) rotate(-13 24 54)' : '';
  return `
    <svg class="m3d-chest-svg ${tierClass} ${open ? 'is-open' : ''} ${idle ? 'is-idle' : ''}" viewBox="-4 -4 128 124" width="${size}" height="${size}" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" style="overflow:visible;">
      <defs>
        <linearGradient id="${uid}_wood" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#b46934" />
          <stop offset="55%" stop-color="#8b4519" />
          <stop offset="100%" stop-color="#5c2b0e" />
        </linearGradient>
        <linearGradient id="${uid}_lid" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#c97d42" />
          <stop offset="65%" stop-color="#8b4519" />
          <stop offset="100%" stop-color="#6b3413" />
        </linearGradient>
        <linearGradient id="${uid}_iron" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#64748b" />
          <stop offset="55%" stop-color="#334155" />
          <stop offset="100%" stop-color="#1e293b" />
        </linearGradient>
        <linearGradient id="${uid}_beam" x1="0%" y1="100%" x2="0%" y2="0%">
          <stop offset="0%" stop-color="#fde68a" stop-opacity="0.88" />
          <stop offset="100%" stop-color="#fbbf24" stop-opacity="0" />
        </linearGradient>
      </defs>
      <ellipse cx="60" cy="107" rx="36" ry="6.5" fill="rgba(0,0,0,0.38)" />
      <g class="chest-actor">
        ${raysMarkup}
        <!-- Wood body -->
        <path d="M22 60 L98 60 L95 99 C94.6 102.5 92 105 88 105 L32 105 C28 105 25.4 102.5 25 99 Z" fill="url(#${uid}_wood)" stroke="#3f1e0a" stroke-width="2.4" stroke-linejoin="round" />
        <!-- Plank lines -->
        <line x1="23" y1="74" x2="97" y2="74" stroke="#5a290d" stroke-width="1.4" opacity="0.72" />
        <line x1="24" y1="89" x2="96" y2="89" stroke="#5a290d" stroke-width="1.4" opacity="0.72" />
        <!-- Iron straps -->
        <rect x="31" y="60" width="8" height="45" fill="url(#${uid}_iron)" stroke="#0f172a" stroke-width="1" />
        <rect x="81" y="60" width="8" height="45" fill="url(#${uid}_iron)" stroke="#0f172a" stroke-width="1" />
        <!-- Rivets -->
        <circle cx="35" cy="68" r="1.4" fill="#94a3b8" />
        <circle cx="35" cy="96" r="1.4" fill="#94a3b8" />
        <circle cx="85" cy="68" r="1.4" fill="#94a3b8" />
        <circle cx="85" cy="96" r="1.4" fill="#94a3b8" />
        ${open ? `<path d="M25 59 L95 59 L92 65 L28 65 Z" fill="#fef3c7" opacity="0.75" />` : ''}
        <!-- Lid -->
        <g class="chest-lid" transform="${lidTransform}">
          <path d="M20 60 C20 38 35 31 60 31 C85 31 100 38 100 60 Z" fill="url(#${uid}_lid)" stroke="#3f1e0a" stroke-width="2.4" stroke-linejoin="round" />
          <path d="M31 60 C31 42 36 33 39 32 L45 31.5 C42 34 39 43 39 60 Z" fill="url(#${uid}_iron)" stroke="#0f172a" stroke-width="0.9" />
          <path d="M89 60 C89 42 84 33 81 32 L75 31.5 C78 34 81 43 81 60 Z" fill="url(#${uid}_iron)" stroke="#0f172a" stroke-width="0.9" />
          <path d="M32 45 C40 37 50 36 56 36" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" opacity="0.22" />
          <rect x="19" y="55" width="82" height="6.5" rx="2.5" fill="url(#${uid}_iron)" stroke="#0f172a" stroke-width="1" />
        </g>
        <!-- Simple brass lock -->
        <rect x="52" y="52" width="16" height="17" rx="3.5" fill="#d97706" stroke="#78350f" stroke-width="1.6" />
        <rect x="54.5" y="54.5" width="11" height="5" rx="1.5" fill="#fde68a" opacity="0.5" />
        <circle cx="60" cy="60.5" r="2.1" fill="#451a03" />
        <rect x="59" y="61" width="2" height="4.5" rx="0.8" fill="#451a03" />
      </g>
    </svg>
  `;
}

/**
 * Renders a sleek illustrated SVG emblem for Profile Slots (zero emojis).
 */
