import {
  getPetSpecies,
  getEggDef,
  getChestDef,
  getAccessoryDef,
  getPetAnimationDef,
  getRarityMeta,
  getProfileAvatarDef,
} from './catalog.js';

let _svgUidCounter = 0;

function nextId(prefix = 'm3dp') {
  _svgUidCounter = (_svgUidCounter + 1) % 1000000;
  return `${prefix}_${_svgUidCounter}`;
}

function renderFaceMarkup(mood, cx = 60, cy = 70, darkBg = false) {
  const stroke = darkBg ? '#0d101a' : '#18131d';
  const cheek = '#ff7b89';

  if (mood === 'excited') {
    return `
      <g class="pet-face pet-face-excited">
        <ellipse cx="${cx - 17}" cy="${cy + 7}" rx="5" ry="3.2" fill="${cheek}" opacity="0.72" />
        <ellipse cx="${cx + 17}" cy="${cy + 7}" rx="5" ry="3.2" fill="${cheek}" opacity="0.72" />
        <path d="M${cx - 11} ${cy - 4} l2 -5 l2 5 l5 2 l-5 2 l-2 5 l-2 -5 l-5 -2 z" fill="#fffdf2" stroke="${stroke}" stroke-width="1.2" stroke-linejoin="round" />
        <path d="M${cx + 11} ${cy - 4} l2 -5 l2 5 l5 2 l-5 2 l-2 5 l-2 -5 l-5 -2 z" fill="#fffdf2" stroke="${stroke}" stroke-width="1.2" stroke-linejoin="round" />
        <path d="M${cx - 8} ${cy + 9} Q${cx} ${cy + 20} ${cx + 8} ${cy + 9} Z" fill="#fffdf2" stroke="${stroke}" stroke-width="2" stroke-linejoin="round" />
      </g>
    `;
  }

  if (mood === 'happy') {
    return `
      <g class="pet-face pet-face-happy">
        <ellipse cx="${cx - 16}" cy="${cy + 6}" rx="4.6" ry="2.8" fill="${cheek}" opacity="0.58" />
        <ellipse cx="${cx + 16}" cy="${cy + 6}" rx="4.6" ry="2.8" fill="${cheek}" opacity="0.58" />
        <path d="M${cx - 16} ${cy + 1} Q${cx - 11} ${cy - 7} ${cx - 6} ${cy + 1}" fill="none" stroke="${stroke}" stroke-width="3.2" stroke-linecap="round" />
        <path d="M${cx + 6} ${cy + 1} Q${cx + 11} ${cy - 7} ${cx + 16} ${cy + 1}" fill="none" stroke="${stroke}" stroke-width="3.2" stroke-linecap="round" />
        <path d="M${cx - 7} ${cy + 8} Q${cx} ${cy + 16} ${cx + 7} ${cy + 8}" fill="none" stroke="${stroke}" stroke-width="2.8" stroke-linecap="round" />
      </g>
    `;
  }

  if (mood === 'sleepy') {
    return `
      <g class="pet-face pet-face-sleepy">
        <path d="M${cx - 16} ${cy + 1} Q${cx - 11} ${cy + 5} ${cx - 6} ${cy + 1}" fill="none" stroke="${stroke}" stroke-width="2.8" stroke-linecap="round" />
        <path d="M${cx + 6} ${cy + 1} Q${cx + 11} ${cy + 5} ${cx + 16} ${cy + 1}" fill="none" stroke="${stroke}" stroke-width="2.8" stroke-linecap="round" />
        <ellipse cx="${cx}" cy="${cy + 11}" rx="3.4" ry="2.8" fill="${stroke}" opacity="0.82" />
        <g class="pet-zzz" fill="#c4b5fd" font-family="JetBrains Mono, monospace" font-weight="700">
          <text x="${cx + 22}" y="${cy - 22}" font-size="11">z</text>
          <text x="${cx + 30}" y="${cy - 33}" font-size="14" opacity="0.85">Z</text>
        </g>
      </g>
    `;
  }

  if (mood === 'sad') {
    return `
      <g class="pet-face pet-face-sad">
        <path d="M${cx - 17} ${cy - 7} L${cx - 8} ${cy - 10}" stroke="${stroke}" stroke-width="2.2" stroke-linecap="round" opacity="0.7" />
        <path d="M${cx + 17} ${cy - 7} L${cx + 8} ${cy - 10}" stroke="${stroke}" stroke-width="2.2" stroke-linecap="round" opacity="0.7" />
        <circle cx="${cx - 11}" cy="${cy}" r="4.2" fill="${stroke}" />
        <circle cx="${cx - 12.2}" cy="${cy - 1.4}" r="1.4" fill="#e0f2fe" />
        <circle cx="${cx + 11}" cy="${cy}" r="4.2" fill="${stroke}" />
        <circle cx="${cx + 9.8}" cy="${cy - 1.4}" r="1.4" fill="#e0f2fe" />
        <path d="M${cx - 7} ${cy + 13} Q${cx} ${cy + 6} ${cx + 7} ${cy + 13}" fill="none" stroke="${stroke}" stroke-width="2.8" stroke-linecap="round" />
        <path class="pet-tear" d="M${cx + 17} ${cy + 2} Q${cx + 21} ${cy + 10} ${cx + 17} ${cy + 13} Q${cx + 13} ${cy + 10} ${cx + 17} ${cy + 2} Z" fill="#38bdf8" />
      </g>
    `;
  }

  if (mood === 'scared') {
    return `
      <g class="pet-face pet-face-scared">
        <path d="M${cx - 18} ${cy - 8} Q${cx - 12} ${cy - 13} ${cx - 6} ${cy - 9}" fill="none" stroke="${stroke}" stroke-width="2.2" stroke-linecap="round" />
        <path d="M${cx + 6} ${cy - 9} Q${cx + 12} ${cy - 13} ${cx + 18} ${cy - 8}" fill="none" stroke="${stroke}" stroke-width="2.2" stroke-linecap="round" />
        <ellipse cx="${cx - 11}" cy="${cy}" rx="6.2" ry="6.8" fill="#fffdf5" stroke="${stroke}" stroke-width="2" />
        <ellipse cx="${cx + 11}" cy="${cy}" rx="6.2" ry="6.8" fill="#fffdf5" stroke="${stroke}" stroke-width="2" />
        <g class="pet-eyes-dart">
          <circle cx="${cx - 11}" cy="${cy}" r="3.1" fill="${stroke}" />
          <circle cx="${cx - 12.1}" cy="${cy - 1.2}" r="1.1" fill="#fff" />
          <circle cx="${cx + 11}" cy="${cy}" r="3.1" fill="${stroke}" />
          <circle cx="${cx + 9.9}" cy="${cy - 1.2}" r="1.1" fill="#fff" />
        </g>
        <path d="M${cx - 7} ${cy + 12} Q${cx - 3.5} ${cy + 9} ${cx} ${cy + 12} Q${cx + 3.5} ${cy + 15} ${cx + 7} ${cy + 12}" fill="none" stroke="${stroke}" stroke-width="2.4" stroke-linecap="round" />
        <path class="pet-sweat-drop" d="M${cx + 21} ${cy - 10} Q${cx + 25} ${cy - 2} ${cx + 21} ${cy + 1} Q${cx + 17} ${cy - 2} ${cx + 21} ${cy - 10} Z" fill="#38bdf8" stroke="#e0f2fe" stroke-width="0.9" />
      </g>
    `;
  }

  if (mood === 'off') {
    return `
      <g class="pet-face pet-face-off" opacity="0.72">
        <path d="M${cx - 15} ${cy - 3} L${cx - 7} ${cy + 5} M${cx - 7} ${cy - 3} L${cx - 15} ${cy + 5}" stroke="#1f2937" stroke-width="2.6" stroke-linecap="round" />
        <path d="M${cx + 7} ${cy - 3} L${cx + 15} ${cy + 5} M${cx + 15} ${cy - 3} L${cx + 7} ${cy + 5}" stroke="#1f2937" stroke-width="2.6" stroke-linecap="round" />
        <line x1="${cx - 7}" y1="${cy + 12}" x2="${cx + 7}" y2="${cy + 12}" stroke="#1f2937" stroke-width="2.4" stroke-linecap="round" />
      </g>
    `;
  }

  return `
    <g class="pet-face pet-face-normal">
      <ellipse cx="${cx - 16}" cy="${cy + 6}" rx="4" ry="2.4" fill="${cheek}" opacity="0.34" />
      <ellipse cx="${cx + 16}" cy="${cy + 6}" rx="4" ry="2.4" fill="${cheek}" opacity="0.34" />
      <g class="pet-eyes-blink">
        <circle cx="${cx - 11}" cy="${cy}" r="4.4" fill="${stroke}" />
        <circle cx="${cx - 12.4}" cy="${cy - 1.5}" r="1.5" fill="#fffef5" />
        <circle cx="${cx + 11}" cy="${cy}" r="4.4" fill="${stroke}" />
        <circle cx="${cx + 9.6}" cy="${cy - 1.5}" r="1.5" fill="#fffef5" />
      </g>
      <path d="M${cx - 6} ${cy + 9} Q${cx} ${cy + 14} ${cx + 6} ${cy + 9}" fill="none" stroke="${stroke}" stroke-width="2.5" stroke-linecap="round" />
    </g>
  `;
}

/**
 * Built-in ambient aura animations for Rare, Strange, and Legendary pets.
 */
function renderRarityAura(rarity, mood) {
  if (mood === 'off') return '';
  if (rarity === 'rare') {
    return `
      <g class="pet-rarity-aura is-rare" aria-hidden="true">
        <circle class="pet-aura-pulse-soft" cx="60" cy="64" r="42" fill="rgba(56,189,248,0.08)" />
        <circle class="pet-aura-ring-slow" cx="60" cy="64" r="46" fill="none" stroke="#38bdf8" stroke-width="1.6" stroke-dasharray="10 10" stroke-linecap="round" opacity="0.58" />
        <path class="pet-aura-star-1" d="M18 30 l2 -5 l2 5 l5 2 l-5 2 l-2 5 l-2 -5 l-5 -2 z" fill="#7dd3fc" />
        <path class="pet-aura-star-2" d="M100 36 l1.6 -4 l1.6 4 l4 1.6 l-4 1.6 l-1.6 4 l-1.6 -4 l-4 -1.6 z" fill="#bae6fd" />
        <circle class="pet-aura-mote" cx="22" cy="84" r="2.2" fill="#38bdf8" />
        <circle class="pet-aura-mote is-delay" cx="98" cy="82" r="2" fill="#7dd3fc" />
      </g>
    `;
  }
  if (rarity === 'strange') {
    return `
      <g class="pet-rarity-aura is-strange" aria-hidden="true">
        <circle class="pet-aura-pulse-soft" cx="60" cy="64" r="42" fill="rgba(168,85,247,0.09)" />
        <g transform="rotate(-22 60 64)">
          <ellipse class="pet-aura-orbit-flow" cx="60" cy="64" rx="48" ry="18" fill="none" stroke="#c084fc" stroke-width="1.8" stroke-dasharray="8 8" stroke-linecap="round" opacity="0.72" />
        </g>
        <g transform="rotate(24 60 64)">
          <ellipse class="pet-aura-orbit-flow is-rev" cx="60" cy="64" rx="45" ry="16" fill="none" stroke="#2dd4bf" stroke-width="1.5" stroke-dasharray="6 10" stroke-linecap="round" opacity="0.62" />
        </g>
        <circle class="pet-aura-mote" cx="16" cy="48" r="2.6" fill="#e879f9" />
        <circle class="pet-aura-mote is-delay" cx="104" cy="76" r="2.4" fill="#2dd4bf" />
      </g>
    `;
  }
  if (rarity === 'legendary') {
    return `
      <g class="pet-rarity-aura is-legendary" aria-hidden="true">
        <circle class="pet-aura-pulse" cx="60" cy="64" r="42" fill="rgba(245,158,11,0.12)" stroke="rgba(253,224,71,0.42)" stroke-width="1.4" />
        <circle class="pet-aura-ring-slow" cx="60" cy="64" r="48" fill="none" stroke="#fbbf24" stroke-width="1.8" stroke-dasharray="14 8 4 8" stroke-linecap="round" opacity="0.78" />
        <circle class="pet-aura-ring-rev" cx="60" cy="64" r="41" fill="none" stroke="#a855f7" stroke-width="1.5" stroke-dasharray="8 10" stroke-linecap="round" opacity="0.62" />
        <g class="pet-aura-crown-stars">
          <path d="M16 24 l2.4 -6 l2.4 6 l6 2.4 l-6 2.4 l-2.4 6 l-2.4 -6 l-6 -2.4 z" fill="#fde047" />
          <path d="M102 22 l2 -5 l2 5 l5 2 l-5 2 l-2 5 l-2 -5 l-5 -2 z" fill="#fffbeb" />
          <path d="M98 92 l1.8 -4.5 l1.8 4.5 l4.5 1.8 l-4.5 1.8 l-1.8 4.5 l-1.8 -4.5 l-4.5 -1.8 z" fill="#fbbf24" />
          <circle cx="20" cy="90" r="2.4" fill="#c084fc" />
        </g>
      </g>
    `;
  }
  return '';
}

function renderBodyMarkup(species, mood, uid, colorPalette = null, isStatic = false) {
  const isOff = mood === 'off';
  const disableMotion = isOff || isStatic;
  const hasColor = !isOff && colorPalette && colorPalette.primary;
  const p = isOff ? '#525866' : hasColor ? colorPalette.primary : species.primary;
  const s = isOff ? '#757d8c' : hasColor ? colorPalette.secondary : species.secondary;
  const c = isOff ? '#9aa2b0' : hasColor ? colorPalette.core : species.core;
  const g1 = `${uid}_g1`;
  const g2 = `${uid}_g2`;

  switch (species.id) {
    // ── COMMON ─────────────────────────────────────────────────────────────
    case 'llamita':
      return {
        faceY: 74,
        defs: `
          <linearGradient id="${g1}" x1="60" y1="108" x2="60" y2="14" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${isOff ? '#3d424d' : hasColor ? p : '#c92a00'}" />
            <stop offset="48%" stop-color="${p}" />
            <stop offset="100%" stop-color="${s}" />
          </linearGradient>
          <linearGradient id="${g2}" x1="60" y1="104" x2="60" y2="38" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${p}" />
            <stop offset="56%" stop-color="${s}" />
            <stop offset="100%" stop-color="${c}" />
          </linearGradient>
        `,
        body: `
          <g class="pet-flame-body">
            <path class="pet-flame-outer" d="M60 12 C69 30 89 40 94 64 C100 90 85 106 60 107 C35 106 20 89 26 64 C30 48 40 38 45 27 C46 37 51 42 53 44 C50 31 53 20 60 12 Z" fill="url(#${g1})" />
            <path class="pet-flame-inner" d="M61 36 C68 50 82 61 83 78 C84 96 73 103 60 104 C47 103 36 95 38 77 C40 61 52 49 61 36 Z" fill="url(#${g2})" />
            <ellipse cx="48" cy="64" rx="5.5" ry="10" transform="rotate(16 48 64)" fill="#fff" opacity="0.22" />
            ${isOff ? `<path class="pet-smoke" d="M56 26 Q48 16 58 8 Q66 2 58 -6" fill="none" stroke="rgba(180,190,210,0.55)" stroke-width="3" stroke-linecap="round" />` : `<circle class="pet-aura-mote" cx="28" cy="36" r="2.6" fill="${s}" /><circle class="pet-aura-mote is-delay" cx="92" cy="32" r="2.2" fill="${c}" />`}
          </g>
        `,
      };

    case 'cubito':
      return {
        faceY: 70,
        defs: `
          <linearGradient id="${g1}" x1="28" y1="36" x2="92" y2="104" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${s}" />
            <stop offset="100%" stop-color="${p}" />
          </linearGradient>
          <linearGradient id="${g2}" x1="60" y1="24" x2="60" y2="44" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${c}" />
            <stop offset="100%" stop-color="${s}" />
          </linearGradient>
        `,
        body: `
          <ellipse cx="42" cy="102" rx="9" ry="4.5" fill="${p}" opacity="0.9" />
          <ellipse cx="78" cy="102" rx="9" ry="4.5" fill="${p}" opacity="0.9" />
          <path d="M24 44 L36 30 H84 L96 44 Z" fill="url(#${g2})" stroke="${c}" stroke-width="1.6" stroke-linejoin="round" />
          <rect x="24" y="42" width="72" height="58" rx="14" fill="url(#${g1})" stroke="${c}" stroke-width="2.2" />
          <rect x="29" y="46" width="62" height="10" rx="5" fill="#fff" opacity="0.22" />
          <circle cx="30" cy="48" r="2.2" fill="${c}" opacity="0.85" />
          <circle cx="90" cy="48" r="2.2" fill="${c}" opacity="0.85" />
          <circle cx="30" cy="94" r="2.2" fill="${c}" opacity="0.65" />
          <circle cx="90" cy="94" r="2.2" fill="${c}" opacity="0.65" />
        `,
      };

    case 'chispa':
      return {
        faceY: 70,
        defs: `<radialGradient id="${g1}" cx="50%" cy="42%" r="60%"><stop offset="0%" stop-color="${c}"/><stop offset="60%" stop-color="${s}"/><stop offset="100%" stop-color="${p}"/></radialGradient>`,
        body: `<polygon points="60,18 74,40 96,46 82,68 90,94 64,88 60,104 52,88 28,94 38,68 24,46 46,40" fill="url(#${g1})" stroke="${p}" stroke-width="2" stroke-linejoin="round" />`,
      };

    case 'guijarro':
      return {
        faceY: 73,
        defs: `<linearGradient id="${g1}" x1="30" y1="36" x2="90" y2="104" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="${c}"/><stop offset="44%" stop-color="${s}"/><stop offset="100%" stop-color="${p}"/></linearGradient>`,
        body: `
          <path d="M22 80 C22 50 40 36 62 36 C82 36 98 54 98 78 C98 97 85 104 60 104 C35 104 22 97 22 80 Z" fill="url(#${g1})" stroke="${p}" stroke-width="2.2" />
          <path d="M32 54 C42 42 62 38 78 44 C70 48 56 48 44 56 Z" fill="#fff" opacity="0.24" />
          <circle cx="80" cy="84" r="3" fill="${p}" opacity="0.32" />
          <circle cx="38" cy="88" r="2.2" fill="${p}" opacity="0.28" />
          <g transform="translate(52, 31)">
            <ellipse cx="4" cy="4" rx="7" ry="4" transform="rotate(-18 4 4)" fill="${isOff ? '#64748b' : '#4ade80'}" />
            <ellipse cx="14" cy="5" rx="6" ry="3.5" transform="rotate(14 14 5)" fill="${isOff ? '#94a3b8' : '#86efac'}" />
            <circle cx="9" cy="6" r="3.4" fill="${isOff ? '#475569' : '#22c55e'}" />
          </g>
        `,
      };

    case 'brotesito':
      return {
        faceY: 74,
        defs: `<radialGradient id="${g1}" cx="40%" cy="35%" r="65%"><stop offset="0%" stop-color="${c}"/><stop offset="55%" stop-color="${s}"/><stop offset="100%" stop-color="${p}"/></radialGradient>`,
        body: `
          <path d="M60 44 V24" stroke="${isOff ? '#525866' : '#65a30d'}" stroke-width="4" stroke-linecap="round" />
          <ellipse cx="49" cy="24" rx="11" ry="6" transform="rotate(-24 49 24)" fill="${isOff ? '#757d8c' : '#84cc16'}" />
          <ellipse cx="71" cy="24" rx="11" ry="6" transform="rotate(24 71 24)" fill="${isOff ? '#757d8c' : '#a3e635'}" />
          <circle cx="60" cy="72" r="32" fill="url(#${g1})" />
        `,
      };

    case 'pingui':
      return {
        faceY: 64,
        defs: `<linearGradient id="${g1}" x1="60" y1="24" x2="60" y2="104" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="${s}"/><stop offset="100%" stop-color="${p}"/></linearGradient>`,
        body: `
          <ellipse cx="45" cy="102" rx="9" ry="4.5" fill="${isOff ? '#64748b' : '#f59e0b'}" />
          <ellipse cx="75" cy="102" rx="9" ry="4.5" fill="${isOff ? '#64748b' : '#f59e0b'}" />
          <path d="M29 66 C18 72 17 86 27 92 C33 84 34 74 34 68 Z" fill="${p}" />
          <path d="M91 66 C102 72 103 86 93 92 C87 84 86 74 86 68 Z" fill="${p}" />
          <path d="M56 32 Q60 22 65 30 Q68 25 69 32 Z" fill="${p}" />
          <ellipse cx="60" cy="68" rx="32" ry="36" fill="url(#${g1})" />
          <path d="M60 44 C48 40 36 48 36 66 C36 86 46 101 60 102 C74 101 84 86 84 66 C84 48 72 40 60 44 Z" fill="${c}" opacity="0.96" />
          <ellipse cx="48" cy="40" rx="8" ry="4" transform="rotate(-24 48 40)" fill="#fff" opacity="0.2" />
          <path d="M54 70 Q60 66 66 70 Q60 76 54 70 Z" fill="${isOff ? '#94a3b8' : '#f59e0b'}" stroke="${isOff ? '#475569' : '#c2410c'}" stroke-width="1.2" stroke-linejoin="round" />
        `,
      };

    case 'slime_azul':
      return {
        faceY: 74,
        defs: `<radialGradient id="${g1}" cx="40%" cy="32%" r="70%"><stop offset="0%" stop-color="${c}"/><stop offset="48%" stop-color="${s}"/><stop offset="100%" stop-color="${p}"/></radialGradient>`,
        body: `
          <path d="M19 86 C20 48 38 33 60 33 C82 33 100 48 101 86 C102 98 92 103 82 102 Q72 106 60 102 Q48 106 38 102 C28 103 18 98 19 86 Z" fill="url(#${g1})" />
          <ellipse cx="43" cy="52" rx="11" ry="5.2" transform="rotate(-24 43 52)" fill="#fff" opacity="0.44" />
          <circle cx="34" cy="64" r="2.8" fill="#fff" opacity="0.34" />
          <circle cx="84" cy="86" r="4.5" fill="#fff" opacity="0.2" />
          <circle cx="77" cy="94" r="2.4" fill="#fff" opacity="0.26" />
        `,
      };

    case 'gatito_box': {
      const catDark = isOff ? '#3d424d' : hasColor ? p : '#9a3412';
      const innerEar = isOff ? '#9ca3af' : '#fda4af';
      return {
        faceY: 69,
        defs: `<linearGradient id="${g1}" x1="26" y1="30" x2="94" y2="104" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="${s}"/><stop offset="100%" stop-color="${p}"/></linearGradient>`,
        body: `
          <path class="pet-cat-tail" d="M88 88 C108 86 112 64 102 52 C98 48 92 52 96 58 C102 66 98 78 86 80 Z" fill="${p}" stroke="${catDark}" stroke-width="1.2" stroke-linejoin="round" />
          <path d="M29 50 Q24 22 32 18 Q40 16 51 36 Z" fill="${p}" stroke="${catDark}" stroke-width="1.4" stroke-linejoin="round" />
          <path d="M91 50 Q96 22 88 18 Q80 16 69 36 Z" fill="${p}" stroke="${catDark}" stroke-width="1.4" stroke-linejoin="round" />
          <path d="M33 44 Q30 28 35 25 Q40 24 46 37 Z" fill="${innerEar}" opacity="0.88" />
          <path d="M87 44 Q90 28 85 25 Q80 24 74 37 Z" fill="${innerEar}" opacity="0.88" />
          <rect x="24" y="38" width="72" height="64" rx="22" fill="url(#${g1})" stroke="${c}" stroke-width="2" />
          <ellipse cx="60" cy="84" rx="22" ry="15" fill="${c}" opacity="0.58" />
          <path d="M52 40 L54 48 M60 39 L60 50 M68 40 L66 48" stroke="${catDark}" stroke-width="3" stroke-linecap="round" opacity="0.48" />
          <path d="M20 71 L33 73 M20 78 L32 77 M100 71 L87 73 M100 78 L88 77" stroke="${catDark}" stroke-width="1.8" stroke-linecap="round" opacity="0.55" />
          <path d="M57 73 Q60 71 63 73 L60 76.5 Z" fill="${innerEar}" />
          <ellipse cx="43" cy="101" rx="8" ry="4" fill="${c}" />
          <ellipse cx="77" cy="101" rx="8" ry="4" fill="${c}" />
        `,
      };
    }

    // ── UNCOMMON ───────────────────────────────────────────────────────────
    case 'esferin':
      return {
        faceY: 67,
        defs: `<radialGradient id="${g1}" cx="36%" cy="30%" r="70%"><stop offset="0%" stop-color="${c}"/><stop offset="48%" stop-color="${s}"/><stop offset="100%" stop-color="${p}"/></radialGradient>`,
        body: `
          <circle cx="60" cy="66" r="35" fill="url(#${g1})" />
          <ellipse cx="60" cy="66" rx="35" ry="12" fill="none" stroke="#fff" stroke-opacity="0.16" stroke-width="1.4" />
          <ellipse cx="60" cy="66" rx="14" ry="35" fill="none" stroke="#fff" stroke-opacity="0.12" stroke-width="1.2" />
          <ellipse cx="46" cy="45" rx="11" ry="5.5" transform="rotate(-24 46 45)" fill="#fff" opacity="0.38" />
        `,
      };

    case 'prismita':
      return {
        faceY: 69,
        defs: `<linearGradient id="${g1}" x1="26" y1="22" x2="94" y2="104" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="${c}"/><stop offset="48%" stop-color="${s}"/><stop offset="100%" stop-color="${p}"/></linearGradient>`,
        body: `
          <polygon points="60,15 96,47 83,100 37,100 24,47" fill="url(#${g1})" stroke="${c}" stroke-width="2.4" stroke-linejoin="round" />
          <polygon points="60,15 96,47 75,52" fill="#fff" opacity="0.24" />
          <polygon points="60,15 24,47 45,52" fill="#fff" opacity="0.14" />
          <polygon points="60,15 75,52 60,100 45,52" fill="#fff" opacity="0.12" />
          <polygon points="83,100 96,47 75,52 60,100" fill="${p}" opacity="0.22" />
          <path d="M40 34 L46 42" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity="0.55" />
        `,
      };

    case 'gota':
      return {
        faceY: 73,
        defs: `<radialGradient id="${g1}" cx="42%" cy="38%" r="66%"><stop offset="0%" stop-color="${c}"/><stop offset="52%" stop-color="${s}"/><stop offset="100%" stop-color="${p}"/></radialGradient>`,
        body: `
          <path d="M60 18 C74 42 94 58 94 76 C94 94 79 104 60 104 C41 104 26 94 26 76 C26 58 46 42 60 18 Z" fill="url(#${g1})" />
          <ellipse cx="46" cy="64" rx="6" ry="11" transform="rotate(20 46 64)" fill="#fff" opacity="0.32" />
        `,
      };

    case 'zorrito': {
      const foxTip = isOff ? '#373c46' : hasColor ? p : '#4a1c0a';
      const foxFur = isOff ? '#646b78' : hasColor ? s : '#fb923c';
      const foxDeep = isOff ? '#4a505c' : hasColor ? p : '#c2410c';
      const foxCream = isOff ? '#b6bdc9' : hasColor ? c : '#fff7ed';
      const foxNose = isOff ? '#1f2937' : '#231510';
      const gTail = `${uid}_fox_tail`;
      return {
        faceY: 67,
        defs: `
          <linearGradient id="${g1}" x1="60" y1="30" x2="60" y2="96" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${foxFur}" />
            <stop offset="62%" stop-color="${p}" />
            <stop offset="100%" stop-color="${foxDeep}" />
          </linearGradient>
          <linearGradient id="${g2}" x1="60" y1="62" x2="60" y2="105" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${foxCream}" />
            <stop offset="100%" stop-color="${isOff ? '#9aa2b0' : '#ffedd5'}" />
          </linearGradient>
          <linearGradient id="${gTail}" x1="82" y1="94" x2="112" y2="44" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${foxDeep}" />
            <stop offset="56%" stop-color="${foxFur}" />
            <stop offset="100%" stop-color="${foxFur}" />
          </linearGradient>
        `,
        body: `
          <g class="pet-fox">
            <!-- Fluffy curling tail behind body -->
            <g class="pet-fox-tail">
              <path d="M78 90 C98 94 114 78 112 56 C111 45 103 38 96 42 C90 46 89 56 91 66 C87 72 80 78 72 80 Z" fill="url(#${gTail})" stroke="${foxTip}" stroke-width="1.4" stroke-linejoin="round" />
              <path d="M96 42 C103 38 111 45 112 56 C106 58 102 54 98 58 C94 53 91 55 91 49 C92 45 94 43 96 42 Z" fill="${foxCream}" />
            </g>

            <!-- Big expressive pointed fox ears with dark tips & cream inner fur -->
            <path d="M29 56 C22 40 19 21 24 14 C31 12 45 24 53 38 Z" fill="url(#${g1})" stroke="${foxTip}" stroke-width="1.4" stroke-linejoin="round" />
            <path d="M22 25 C21 19 22 15 24 14 C27 13 33 17 38 22 Q29 22 22 25 Z" fill="${foxTip}" />
            <path d="M31 49 C28 38 28 29 31 26 C35 28 42 35 46 41 Z" fill="${foxCream}" opacity="0.95" />
            <path d="M31 46 Q35 41 34 36 Q39 39 42 44 Z" fill="${foxFur}" opacity="0.35" />

            <path d="M91 56 C98 40 101 21 96 14 C89 12 75 24 67 38 Z" fill="url(#${g1})" stroke="${foxTip}" stroke-width="1.4" stroke-linejoin="round" />
            <path d="M98 25 C99 19 98 15 96 14 C93 13 87 17 82 22 Q91 22 98 25 Z" fill="${foxTip}" />
            <path d="M89 49 C92 38 92 29 89 26 C85 28 78 35 74 41 Z" fill="${foxCream}" opacity="0.95" />
            <path d="M89 46 Q85 41 86 36 Q81 39 78 44 Z" fill="${foxFur}" opacity="0.35" />

            <!-- Cozy little fox body & tucked dark-tipped paws -->
            <path d="M36 96 C36 86 46 80 60 80 C74 80 84 86 84 96 C84 103 74 105 60 105 C46 105 36 103 36 96 Z" fill="${foxDeep}" />
            <ellipse cx="60" cy="97" rx="14" ry="8" fill="${foxCream}" opacity="0.95" />
            <ellipse cx="43" cy="102" rx="7.5" ry="4.2" fill="${foxTip}" />
            <ellipse cx="77" cy="102" rx="7.5" ry="4.2" fill="${foxTip}" />

            <!-- Fluffy fox head with cheek tufts -->
            <path d="M60 32 C78 32 90 43 93 58 L100 66 L93 70 L98 76 L87 82 C78 90 68 95 60 95 C52 95 42 90 33 82 L22 76 L27 70 L20 66 L27 58 C30 43 42 32 60 32 Z" fill="url(#${g1})" stroke="${foxTip}" stroke-width="1.4" stroke-linejoin="round" />

            <!-- Cute crown fur tuft -->
            <path d="M52 34 L56 26 L61 32 L65 27 L67 34 Z" fill="${foxFur}" stroke="${foxTip}" stroke-width="1" stroke-linejoin="round" />

            <!-- Soft glossy forehead highlight -->
            <ellipse cx="46" cy="48" rx="9" ry="4.5" transform="rotate(-22 46 48)" fill="#fff" opacity="0.24" />

            <!-- Classic cream fox cheek & muzzle mask (leaves eyes cleanly on orange fur!) -->
            <path d="M22 66 L27 70 L22 76 L33 82 C42 90 52 95 60 95 C68 95 78 90 87 82 L98 76 L93 70 L98 66 C87 68 78 73 71 74 C65 75 63 70 60 70 C57 70 55 75 49 74 C42 73 33 68 22 66 Z" fill="url(#${g2})" />

            <!-- Subtle cheek fluff accent lines -->
            <path d="M28 73 Q34 75 37 78 M92 73 Q86 75 83 78" stroke="${foxFur}" stroke-width="1.2" stroke-linecap="round" opacity="0.28" fill="none" />

            <!-- Adorable glossy dark fox nose -->
            <path d="M56.2 71.2 C58.6 70 61.4 70 63.8 71.2 C64.2 72.5 61.8 75.1 60 75.2 C58.2 75.1 55.8 72.5 56.2 71.2 Z" fill="${foxNose}" />
            <ellipse cx="59" cy="71.6" rx="1.5" ry="0.8" fill="#fff" opacity="0.65" />
          </g>
        `,
      };
    }

    case 'ranita':
      return {
        faceY: 70,
        defs: `<linearGradient id="${g1}" x1="60" y1="32" x2="60" y2="104" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="${s}"/><stop offset="100%" stop-color="${p}"/></linearGradient>`,
        body: `
          <ellipse cx="38" cy="100" rx="11" ry="5" fill="${p}" />
          <ellipse cx="82" cy="100" rx="11" ry="5" fill="${p}" />
          <circle cx="38" cy="41" r="14" fill="${s}" stroke="${p}" stroke-width="2" />
          <circle cx="82" cy="41" r="14" fill="${s}" stroke="${p}" stroke-width="2" />
          <ellipse cx="34" cy="36" rx="5" ry="3" transform="rotate(-24 34 36)" fill="#fff" opacity="0.34" />
          <ellipse cx="78" cy="36" rx="5" ry="3" transform="rotate(-24 78 36)" fill="#fff" opacity="0.34" />
          <ellipse cx="60" cy="73" rx="39" ry="29" fill="url(#${g1})" />
          <ellipse cx="60" cy="86" rx="24" ry="12" fill="${c}" opacity="0.72" />
        `,
      };

    case 'cactus':
      return {
        faceY: 66,
        defs: `<linearGradient id="${g1}" x1="36" y1="24" x2="84" y2="96" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="${s}"/><stop offset="100%" stop-color="${p}"/></linearGradient>`,
        body: `
          <path d="M35 66 H23 C18 66 17 58 21 50" fill="none" stroke="${p}" stroke-width="11" stroke-linecap="round" />
          <path d="M85 60 H97 C102 60 103 52 99 44" fill="none" stroke="${p}" stroke-width="11" stroke-linecap="round" />
          <rect x="34" y="28" width="52" height="68" rx="26" fill="url(#${g1})" />
          <path d="M46 34 V86 M74 34 V86" stroke="#fff" stroke-opacity="0.16" stroke-width="2" stroke-linecap="round" />
          <path d="M38 86 H82 L76 105 H44 Z" fill="${isOff ? '#525866' : '#c2410c'}" stroke="${isOff ? '#3f4552' : '#7c2d12'}" stroke-width="1.6" stroke-linejoin="round" />
          <rect x="34" y="83" width="52" height="7" rx="3.5" fill="${isOff ? '#64748b' : '#ea580c'}" />
          <g transform="translate(60, 23)">
            <circle cx="-5" cy="1" r="4.5" fill="${isOff ? '#757d8c' : '#f472b6'}" />
            <circle cx="5" cy="1" r="4.5" fill="${isOff ? '#757d8c' : '#f472b6'}" />
            <circle cx="0" cy="-4" r="4.5" fill="${isOff ? '#757d8c' : '#fb7185'}" />
            <circle cx="0" cy="0" r="3.4" fill="${isOff ? '#cbd5e1' : '#fef08a'}" />
          </g>
        `,
      };

    case 'abejita':
      return {
        faceY: 69,
        defs: `<linearGradient id="${g1}" x1="60" y1="30" x2="60" y2="104" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="${s}"/><stop offset="100%" stop-color="${p}"/></linearGradient>`,
        body: `
          <path d="M48 39 Q40 24 34 24" fill="none" stroke="#1f2937" stroke-width="3" stroke-linecap="round" />
          <circle cx="33" cy="24" r="3.5" fill="${s}" />
          <path d="M72 39 Q80 24 86 24" fill="none" stroke="#1f2937" stroke-width="3" stroke-linecap="round" />
          <circle cx="87" cy="24" r="3.5" fill="${s}" />
          <ellipse class="pet-wing-l" cx="29" cy="48" rx="16" ry="9.5" transform="rotate(-24 29 48)" fill="#e0f2fe" stroke="#bae6fd" stroke-width="1.5" opacity="0.88" />
          <ellipse class="pet-wing-r" cx="91" cy="48" rx="16" ry="9.5" transform="rotate(24 91 48)" fill="#e0f2fe" stroke="#bae6fd" stroke-width="1.5" opacity="0.88" />
          <polygon points="56,99 64,99 60,108" fill="#1f2937" />
          <ellipse cx="60" cy="70" rx="35" ry="30" fill="url(#${g1})" />
          <rect x="27" y="77" width="66" height="7" rx="3.5" fill="#1f2937" opacity="0.78" />
          <rect x="33" y="88" width="54" height="6" rx="3" fill="#1f2937" opacity="0.78" />
          <ellipse cx="46" cy="50" rx="10" ry="4.5" transform="rotate(-20 46 50)" fill="#fff" opacity="0.34" />
        `,
      };

    case 'estrella_mar':
      return {
        faceY: 69,
        defs: `<radialGradient id="${g1}" cx="50%" cy="46%" r="58%"><stop offset="0%" stop-color="${c}"/><stop offset="56%" stop-color="${s}"/><stop offset="100%" stop-color="${p}"/></radialGradient>`,
        body: `<path d="M60 14 L73 45 L106 49 L81 71 L88 104 L60 87 L32 104 L39 71 L14 49 L47 45 Z" fill="url(#${g1})" stroke="${p}" stroke-width="2" stroke-linejoin="round" />`,
      };

    // ── RARE ───────────────────────────────────────────────────────────────
    case 'octa':
      return {
        faceY: 67,
        defs: `<linearGradient id="${g1}" x1="24" y1="18" x2="96" y2="104" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="${c}"/><stop offset="50%" stop-color="${s}"/><stop offset="100%" stop-color="${p}"/></linearGradient>`,
        body: `
          <polygon points="60,14 98,64 60,106 22,64" fill="url(#${g1})" stroke="${c}" stroke-width="2.6" stroke-linejoin="round" />
          <polygon points="60,14 78,64 60,106" fill="#0c4a6e" opacity="0.18" />
          <line x1="22" y1="64" x2="98" y2="64" stroke="#fff" stroke-opacity="0.3" stroke-width="2" />
        `,
      };

    case 'buho':
      return {
        faceY: 64,
        defs: `<linearGradient id="${g1}" x1="60" y1="24" x2="60" y2="106" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="${s}"/><stop offset="100%" stop-color="${p}"/></linearGradient>`,
        body: `
          <ellipse cx="47" cy="102" rx="7" ry="4" fill="${isOff ? '#64748b' : '#f59e0b'}" />
          <ellipse cx="73" cy="102" rx="7" ry="4" fill="${isOff ? '#64748b' : '#f59e0b'}" />
          <path d="M29 66 C18 72 18 88 30 92 C34 84 35 76 34 68 Z" fill="${p}" />
          <path d="M91 66 C102 72 102 88 90 92 C86 84 85 76 86 68 Z" fill="${p}" />
          <path d="M33 44 L23 18 L50 32 Z" fill="${p}" stroke="${c}" stroke-width="1.2" stroke-linejoin="round" />
          <path d="M87 44 L97 18 L70 32 Z" fill="${p}" stroke="${c}" stroke-width="1.2" stroke-linejoin="round" />
          <rect x="27" y="32" width="66" height="70" rx="30" fill="url(#${g1})" />
          <ellipse cx="48" cy="64" rx="14" ry="13" fill="${c}" opacity="0.92" />
          <ellipse cx="72" cy="64" rx="14" ry="13" fill="${c}" opacity="0.92" />
          <ellipse cx="60" cy="84" rx="22" ry="15" fill="${c}" opacity="0.88" />
          <path d="M51 84 Q55 88 59 84 M61 84 Q65 88 69 84 M56 91 Q60 95 64 91" fill="none" stroke="${p}" stroke-width="1.8" stroke-linecap="round" opacity="0.45" />
          <path d="M55 68 L60 75 L65 68 Q60 65 55 68 Z" fill="${isOff ? '#94a3b8' : '#f59e0b'}" stroke="${isOff ? '#475569' : '#c2410c'}" stroke-width="1.2" stroke-linejoin="round" />
        `,
      };

    case 'nube':
      return {
        faceY: 70,
        defs: `<linearGradient id="${g1}" x1="60" y1="28" x2="60" y2="98" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="${c}"/><stop offset="100%" stop-color="${s}"/></linearGradient>`,
        body: `
          <g fill="url(#${g1})" stroke="${p}" stroke-width="1.6">
            <circle cx="34" cy="72" r="21" />
            <circle cx="86" cy="72" r="21" />
            <circle cx="48" cy="52" r="23" />
            <circle cx="72" cy="52" r="21" />
            <rect x="33" y="64" width="54" height="29" rx="14" stroke="none" />
          </g>
          <ellipse cx="46" cy="40" rx="10" ry="4.5" transform="rotate(-18 46 40)" fill="#fff" opacity="0.52" />
          <circle cx="96" cy="36" r="5" fill="${c}" opacity="0.7" />
        `,
      };

    case 'toroide':
      return {
        faceY: 67,
        defs: `<linearGradient id="${g1}" x1="20" y1="24" x2="100" y2="104" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="${c}"/><stop offset="50%" stop-color="${s}"/><stop offset="100%" stop-color="${p}"/></linearGradient>`,
        body: `
          <circle cx="60" cy="64" r="39" fill="url(#${g1})" stroke="${c}" stroke-width="2" />
          <circle cx="60" cy="64" r="17" fill="#0f172a" opacity="0.32" />
          <ellipse cx="44" cy="40" rx="12" ry="5" transform="rotate(-24 44 40)" fill="#fff" opacity="0.32" />
        `,
      };

    case 'delfin':
      return {
        faceY: 66,
        defs: `<linearGradient id="${g1}" x1="24" y1="26" x2="96" y2="104" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="${s}"/><stop offset="100%" stop-color="${p}"/></linearGradient>`,
        body: `
          <path d="M56 36 Q66 10 80 26 Q72 34 70 42 Z" fill="${p}" />
          <path d="M27 72 Q12 80 24 90 Q31 86 35 78 Z" fill="${p}" />
          <path d="M93 72 Q108 80 96 90 Q89 86 85 78 Z" fill="${p}" />
          <ellipse cx="60" cy="68" rx="37" ry="30" fill="url(#${g1})" />
          <ellipse cx="60" cy="82" rx="25" ry="15" fill="${c}" opacity="0.92" />
          <ellipse cx="44" cy="50" rx="10" ry="4.5" transform="rotate(-22 44 50)" fill="#fff" opacity="0.34" />
        `,
      };

    case 'medusa':
      return {
        faceY: 58,
        defs: `<linearGradient id="${g1}" x1="60" y1="18" x2="60" y2="86" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="${c}"/><stop offset="55%" stop-color="${s}"/><stop offset="100%" stop-color="${p}"/></linearGradient>`,
        body: `
          <g class="pet-tentacles" stroke="${s}" stroke-width="4.2" stroke-linecap="round" fill="none">
            <path d="M38 74 Q31 90 41 105" />
            <path d="M52 76 Q46 92 55 107" />
            <path d="M68 76 Q74 92 65 107" />
            <path d="M82 74 Q89 90 79 105" />
          </g>
          <path d="M22 68 C22 33 39 19 60 19 C81 19 98 33 98 68 Q80 80 60 72 Q40 80 22 68 Z" fill="url(#${g1})" />
          <ellipse cx="44" cy="36" rx="10" ry="5" transform="rotate(-24 44 36)" fill="#fff" opacity="0.4" />
          <circle cx="80" cy="40" r="4.5" fill="${c}" opacity="0.55" />
          <circle cx="72" cy="31" r="2.8" fill="#fff" opacity="0.45" />
        `,
      };

    case 'cristal_loto':
      return {
        faceY: 68,
        defs: `<linearGradient id="${g1}" x1="60" y1="18" x2="60" y2="104" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="${c}"/><stop offset="55%" stop-color="${s}"/><stop offset="100%" stop-color="${p}"/></linearGradient>`,
        body: `
          <path d="M60 98 C30 98 14 70 24 44 C40 50 52 62 60 98 Z" fill="${p}" opacity="0.82" />
          <path d="M60 98 C90 98 106 70 96 44 C80 50 68 62 60 98 Z" fill="${p}" opacity="0.82" />
          <path d="M60 18 C78 38 84 68 60 100 C36 68 42 38 60 18 Z" fill="url(#${g1})" stroke="${c}" stroke-width="2" />
        `,
      };

    case 'robotin':
      return {
        faceY: 67,
        defs: `<linearGradient id="${g1}" x1="26" y1="30" x2="94" y2="104" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="${s}"/><stop offset="100%" stop-color="${p}"/></linearGradient>`,
        body: `
          <line x1="60" y1="34" x2="60" y2="18" stroke="${s}" stroke-width="4" stroke-linecap="round" />
          <circle cx="60" cy="15" r="5.5" fill="${c}" stroke="${p}" stroke-width="1.5" />
          <circle cx="58" cy="13.5" r="1.8" fill="#fff" opacity="0.8" />
          <rect x="17" y="56" width="11" height="22" rx="5" fill="${p}" stroke="${c}" stroke-width="1.4" />
          <rect x="92" y="56" width="11" height="22" rx="5" fill="${p}" stroke="${c}" stroke-width="1.4" />
          <rect x="26" y="34" width="68" height="66" rx="18" fill="url(#${g1})" stroke="${c}" stroke-width="2" />
          <rect x="33" y="48" width="54" height="36" rx="11" fill="${c}" opacity="0.94" stroke="${p}" stroke-width="1.4" />
          <path d="M38 53 H72" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity="0.45" />
          <circle cx="60" cy="92" r="3" fill="${c}" opacity="0.85" />
        `,
      };

    // ── STRANGE ────────────────────────────────────────────────────────────
    case 'glitchy':
      return {
        faceY: 68,
        defs: `<linearGradient id="${g1}" x1="20" y1="20" x2="100" y2="100" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="${s}"/><stop offset="100%" stop-color="${p}"/></linearGradient>`,
        body: `
          <rect x="24" y="34" width="66" height="62" rx="12" fill="url(#${g1})" />
          <rect x="30" y="38" width="66" height="62" rx="12" fill="none" stroke="${c}" stroke-width="2" stroke-dasharray="10 6" opacity="0.76" />
          <rect x="16" y="48" width="16" height="6" rx="2" fill="${s}" />
          <rect x="86" y="72" width="18" height="6" rx="2" fill="${c}" />
        `,
      };

    case 'alien':
      return {
        faceY: 67,
        defs: `<linearGradient id="${g1}" x1="60" y1="26" x2="60" y2="104" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="${c}"/><stop offset="55%" stop-color="${s}"/><stop offset="100%" stop-color="${p}"/></linearGradient>`,
        body: `
          <line x1="42" y1="36" x2="32" y2="18" stroke="${p}" stroke-width="4" stroke-linecap="round" />
          <circle cx="32" cy="17" r="5" fill="${s}" />
          <line x1="78" y1="36" x2="88" y2="18" stroke="${p}" stroke-width="4" stroke-linecap="round" />
          <circle cx="88" cy="17" r="5" fill="${s}" />
          <rect x="26" y="34" width="68" height="68" rx="26" fill="url(#${g1})" />
        `,
      };

    case 'fantasma':
      return {
        faceY: 64,
        defs: `<linearGradient id="${g1}" x1="60" y1="18" x2="60" y2="106" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="${c}" stop-opacity="0.96"/><stop offset="100%" stop-color="${p}" stop-opacity="0.82"/></linearGradient>`,
        body: `
          <ellipse cx="22" cy="70" rx="9" ry="5.5" transform="rotate(-24 22 70)" fill="${c}" stroke="${s}" stroke-width="1.6" />
          <ellipse cx="98" cy="70" rx="9" ry="5.5" transform="rotate(24 98 70)" fill="${c}" stroke="${s}" stroke-width="1.6" />
          <path d="M25 62 C25 30 41 18 60 18 C79 18 95 30 95 62 L95 97 C89 91 83 91 78 98 C72 91 66 91 60 98 C54 91 48 91 42 98 C37 91 31 91 25 97 Z" fill="url(#${g1})" stroke="${s}" stroke-width="2" stroke-linejoin="round" />
          <path d="M36 32 Q60 40 84 32 M28 52 Q60 60 92 52 M27 80 Q60 88 93 80" fill="none" stroke="${s}" stroke-opacity="0.28" stroke-width="1.2" />
          <ellipse cx="44" cy="38" rx="7" ry="4" transform="rotate(-24 44 38)" fill="#fff" opacity="0.45" />
        `,
      };

    case 'ojo_astral':
      return {
        faceY: 66,
        defs: `<radialGradient id="${g1}" cx="45%" cy="40%" r="65%"><stop offset="0%" stop-color="${c}"/><stop offset="56%" stop-color="${s}"/><stop offset="100%" stop-color="${p}"/></radialGradient>`,
        body: `
          <path d="M16 64 Q60 16 104 64 Q60 112 16 64 Z" fill="url(#${g1})" stroke="${c}" stroke-width="2.2" />
          <circle cx="60" cy="64" r="24" fill="${c}" opacity="0.9" />
        `,
      };

    case 'reloj_warp':
      return {
        faceY: 68,
        defs: `<linearGradient id="${g1}" x1="22" y1="22" x2="98" y2="104" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="${s}"/><stop offset="100%" stop-color="${p}"/></linearGradient>`,
        body: `
          <circle cx="34" cy="30" r="10" fill="${s}" stroke="${c}" stroke-width="2" />
          <circle cx="86" cy="30" r="10" fill="${s}" stroke="${c}" stroke-width="2" />
          <circle cx="60" cy="66" r="35" fill="url(#${g1})" stroke="${c}" stroke-width="3" />
          <circle cx="60" cy="66" r="27" fill="${c}" opacity="0.88" />
        `,
      };

    case 'espora_neon':
      return {
        faceY: 79,
        defs: `<linearGradient id="${g1}" x1="60" y1="18" x2="60" y2="66" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="${s}"/><stop offset="100%" stop-color="${p}"/></linearGradient>`,
        body: `
          <rect x="40" y="56" width="40" height="48" rx="18" fill="${c}" stroke="${s}" stroke-width="1.8" />
          <path d="M18 62 C18 28 36 16 60 16 C84 16 102 28 102 62 Z" fill="url(#${g1})" />
          <circle cx="42" cy="40" r="6" fill="${c}" opacity="0.72" />
          <circle cx="72" cy="34" r="5" fill="${s}" opacity="0.85" />
          <circle cx="82" cy="48" r="4" fill="${c}" opacity="0.72" />
        `,
      };

    // ── LEGENDARY ──────────────────────────────────────────────────────────
    case 'made3d_icon':
      return {
        faceY: 66,
        defs: `
          <linearGradient id="${g1}" x1="20" y1="14" x2="100" y2="108" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${isOff ? '#6b7280' : hasColor ? c : '#e0e7ff'}" />
            <stop offset="48%" stop-color="${isOff ? '#4b5563' : hasColor ? s : '#818cf8'}" />
            <stop offset="100%" stop-color="${isOff ? '#374151' : hasColor ? p : '#fbbf24'}" />
          </linearGradient>
          <linearGradient id="${g2}" x1="28" y1="32" x2="92" y2="90" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${isOff ? '#9ca3af' : hasColor ? c : '#fffbeb'}" />
            <stop offset="50%" stop-color="${isOff ? '#6b7280' : hasColor ? p : '#fbbf24'}" />
            <stop offset="100%" stop-color="${isOff ? '#4b5563' : hasColor ? s : '#d97706'}" />
          </linearGradient>
          <linearGradient id="${g1}_shell" x1="26" y1="16" x2="94" y2="104" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${isOff ? '#374151' : '#283562'}" />
            <stop offset="55%" stop-color="${isOff ? '#1f2937' : '#14192d'}" />
            <stop offset="100%" stop-color="${isOff ? '#111827' : '#0b0e18'}" />
          </linearGradient>
        `,
        body: `
          <g class="pet-legend-icon">
            ${
              isOff
                ? ''
                : `<g transform="rotate(-18 60 62)">
                     <ellipse class="pet-aura-orbit-flow" cx="60" cy="62" rx="48" ry="15" fill="none" stroke="${hasColor ? p : '#fbbf24'}" stroke-width="2" stroke-dasharray="10 7" stroke-linecap="round" opacity="0.65" />
                   </g>`
            }
            <path d="M55 15 Q60 12 65 15 L99 35 Q104 38 104 44 L104 80 Q104 86 99 89 L65 109 Q60 112 55 109 L21 89 Q16 86 16 80 L16 44 Q16 38 21 35 Z" fill="url(#${g1}_shell)" stroke="url(#${g1})" stroke-width="4.4" stroke-linejoin="round" />
            <path d="M24 41 Q60 21 96 41" fill="none" stroke="#fff" stroke-opacity="0.16" stroke-width="2.6" stroke-linecap="round" />
            <path d="M57 29 Q60 27.3 63 29 L85 41.8 Q88 43.5 85 45.2 L63 58 Q60 59.7 57 58 L35 45.2 Q32 43.5 35 41.8 Z" fill="url(#${g2})" stroke="${isOff ? '#9ca3af' : '#fef9c3'}" stroke-width="1.2" stroke-linejoin="round" />
            <path d="M33 45.2 L59.2 60.4 L59.2 88 Q59.2 90.2 56.8 88.8 L35 76.2 Q33 74.8 33 71.8 Z" fill="${isOff ? '#6b7280' : hasColor ? p : '#f59e0b'}" stroke="${isOff ? '#4b5563' : '#fbbf24'}" stroke-width="1" stroke-linejoin="round" />
            <path d="M87 45.2 L60.8 60.4 L60.8 88 Q60.8 90.2 63.2 88.8 L85 76.2 Q87 74.8 87 71.8 Z" fill="${isOff ? '#4b5563' : hasColor ? s : '#d97706'}" stroke="${isOff ? '#374151' : '#b45309'}" stroke-width="1" stroke-linejoin="round" />
            <ellipse cx="52" cy="38.5" rx="10" ry="3.8" transform="rotate(-14 52 38.5)" fill="#fff" opacity="0.52" />
            <rect x="36" y="51" width="48" height="31" rx="15.5" fill="${isOff ? '#9ca3af' : hasColor ? c : '#fff8dc'}" stroke="${isOff ? '#4b5563' : '#f59e0b'}" stroke-width="1.6" />
            <path d="M44 55.2 H70" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity="0.72" />
          </g>
        `,
      };

    case 'fenix_beta':
      return {
        faceY: 66,
        defs: `
          <linearGradient id="${g1}" x1="60" y1="106" x2="60" y2="16" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${isOff ? '#3f4552' : hasColor ? p : '#be123c'}" />
            <stop offset="50%" stop-color="${p}" />
            <stop offset="100%" stop-color="${s}" />
          </linearGradient>
        `,
        body: `
          <g class="pet-phoenix">
            <path class="pet-wing-l" d="M36 66 C14 52 8 34 18 28 C28 38 38 42 44 50 Z" fill="url(#${g1})" />
            <path class="pet-wing-r" d="M84 66 C106 52 112 34 102 28 C92 38 82 42 76 50 Z" fill="url(#${g1})" />
            <path d="M60 12 L68 28 L60 24 L52 28 Z" fill="${c}" />
            <ellipse cx="60" cy="68" rx="28" ry="31" fill="url(#${g1})" />
            <ellipse cx="60" cy="72" rx="20" ry="22" fill="${c}" opacity="0.88" />
            <ellipse cx="48" cy="54" rx="6" ry="10" transform="rotate(20 48 54)" fill="#fff" opacity="0.22" />
          </g>
        `,
      };

    case 'dragon_mesh':
      return {
        faceY: 68,
        defs: `<linearGradient id="${g1}" x1="60" y1="20" x2="60" y2="104" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="${s}"/><stop offset="100%" stop-color="${p}"/></linearGradient>`,
        body: `
          <g class="pet-dragon">
            <path class="pet-wing-l" d="M36 62 L8 34 C16 44 18 54 14 66 L26 66 L20 80 L38 78 Z" fill="${s}" stroke="${p}" stroke-width="2" stroke-linejoin="round" />
            <path class="pet-wing-r" d="M84 62 L112 34 C104 44 102 54 106 66 L94 66 L100 80 L82 78 Z" fill="${s}" stroke="${p}" stroke-width="2" stroke-linejoin="round" />
            <path d="M38 38 C28 24 26 14 34 12 C40 16 46 24 50 34 Z" fill="${c}" stroke="${p}" stroke-width="1.4" stroke-linejoin="round" />
            <path d="M82 38 C92 24 94 14 86 12 C80 16 74 24 70 34 Z" fill="${c}" stroke="${p}" stroke-width="1.4" stroke-linejoin="round" />
            <path d="M56 32 L60 22 L64 32 Z" fill="${c}" />
            <rect x="27" y="34" width="66" height="68" rx="26" fill="url(#${g1})" stroke="${c}" stroke-width="2.2" />
            <ellipse cx="60" cy="84" rx="20" ry="15" fill="${c}" opacity="0.9" />
            <path d="M46 84 H74 M49 91 H71" stroke="${p}" stroke-width="1.5" stroke-linecap="round" opacity="0.35" />
            <ellipse cx="44" cy="46" rx="8" ry="4" transform="rotate(-18 44 46)" fill="#fff" opacity="0.28" />
          </g>
        `,
      };

    case 'unicornio_holo':
      return {
        faceY: 69,
        defs: `<linearGradient id="${g1}" x1="26" y1="28" x2="94" y2="104" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="${c}"/><stop offset="48%" stop-color="${s}"/><stop offset="100%" stop-color="${p}"/></linearGradient>`,
        body: `
          <path d="M36 44 C26 42 22 52 28 60 C34 52 40 48 44 48 Z" fill="${s}" opacity="0.88" />
          <path d="M84 44 C94 42 98 52 92 60 C86 52 80 48 76 48 Z" fill="${p}" opacity="0.82" />
          <path d="M50 38 C52 28 64 26 70 38 C64 42 54 44 50 38 Z" fill="${s}" stroke="${c}" stroke-width="1.2" />
          <polygon points="60,7 68,38 52,38" fill="#fde047" stroke="#f59e0b" stroke-width="1.6" stroke-linejoin="round" />
          <line x1="55" y1="28" x2="65" y2="25" stroke="#f59e0b" stroke-width="1.6" stroke-linecap="round" opacity="0.72" />
          <line x1="57" y1="20" x2="63" y2="18" stroke="#f59e0b" stroke-width="1.5" stroke-linecap="round" opacity="0.72" />
          <path d="M36 46 Q24 26 30 22 Q40 26 50 38 Z" fill="${c}" stroke="${p}" stroke-width="1.5" stroke-linejoin="round" />
          <path d="M84 46 Q96 26 90 22 Q80 26 70 38 Z" fill="${c}" stroke="${p}" stroke-width="1.5" stroke-linejoin="round" />
          <ellipse cx="60" cy="70" rx="34" ry="31" fill="url(#${g1})" stroke="#fff" stroke-width="1.8" />
          <ellipse cx="60" cy="84" rx="18" ry="11" fill="${c}" opacity="0.45" />
          <ellipse cx="46" cy="51" rx="9" ry="5" transform="rotate(-22 46 51)" fill="#fff" opacity="0.38" />
        `,
      };

    case 'saturno_vivo': {
      const clipId = `${uid}_sat_clip`;
      const ringGrad = `${uid}_sat_ring`;
      const orbitPathId = `${uid}_sat_orb`;
      return {
        faceY: 64,
        defs: `
          <radialGradient id="${g1}" cx="36%" cy="30%" r="72%">
            <stop offset="0%" stop-color="${c}" />
            <stop offset="48%" stop-color="${s}" />
            <stop offset="100%" stop-color="${p}" />
          </radialGradient>
          <linearGradient id="${ringGrad}" x1="10" y1="64" x2="110" y2="64" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${p}" />
            <stop offset="30%" stop-color="${c}" />
            <stop offset="55%" stop-color="#fffef2" />
            <stop offset="78%" stop-color="${s}" />
            <stop offset="100%" stop-color="${p}" />
          </linearGradient>
          <clipPath id="${clipId}">
            <circle cx="60" cy="64" r="28" />
          </clipPath>
          <path id="${orbitPathId}" d="M12,64 A48,13 0 1,1 108,64 A48,13 0 1,1 12,64" fill="none" />
        `,
        body: `
          <g class="pet-saturn-group">
            <g class="pet-saturn-ring-rig">
              <g transform="rotate(-15 60 64)">
                <!-- Back half of Saturn rings (strictly behind planet sphere) -->
                <path d="M12 64 A48 13 0 0 1 108 64" fill="none" stroke="url(#${ringGrad})" stroke-width="7.5" stroke-linecap="round" opacity="0.52" />
                <path d="M19 64 A41 10.5 0 0 1 101 64" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" opacity="0.46" />
                ${isOff ? '' : `<path class="pet-aura-orbit-flow" d="M12 64 A48 13 0 0 1 108 64" fill="none" stroke="#fffef2" stroke-width="1.6" stroke-dasharray="6 14" stroke-linecap="round" opacity="0.6" />`}
              </g>
            </g>

            <!-- Planet sphere with clipped atmospheric cloud bands & rim light -->
            <circle cx="60" cy="64" r="28.5" fill="url(#${g1})" stroke="${c}" stroke-width="1.6" />
            <g clip-path="url(#${clipId})" opacity="${isOff ? '0.28' : '0.42'}">
              <ellipse cx="60" cy="49" rx="34" ry="5.5" transform="rotate(-12 60 49)" fill="${c}" />
              <ellipse cx="60" cy="61" rx="36" ry="4.5" transform="rotate(-12 60 61)" fill="${p}" opacity="0.55" />
              <ellipse cx="60" cy="75" rx="34" ry="6" transform="rotate(-12 60 75)" fill="${p}" opacity="0.72" />
              <ellipse cx="60" cy="85" rx="30" ry="5" transform="rotate(-12 60 85)" fill="${s}" opacity="0.5" />
            </g>
            <ellipse cx="48" cy="49" rx="9" ry="5" transform="rotate(-26 48 49)" fill="#fff" opacity="0.34" />
            <circle cx="60" cy="64" r="28.5" fill="none" stroke="#fff" stroke-opacity="0.16" stroke-width="1" />

            <!-- Front half of Saturn rings (smoothly arches across the front) -->
            <g class="pet-saturn-ring-rig">
              <g transform="rotate(-15 60 64)">
                <path d="M12 64 A48 13 0 0 0 108 64" fill="none" stroke="url(#${ringGrad})" stroke-width="8" stroke-linecap="round" opacity="0.92" />
                <path d="M18 64 A42 11 0 0 0 102 64" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" opacity="0.88" />
                <path d="M24 64 A36 8.5 0 0 0 96 64" fill="none" stroke="${p}" stroke-width="1.3" opacity="0.45" />
                ${
                  disableMotion
                    ? ''
                    : `<path class="pet-aura-orbit-flow" d="M12 64 A48 13 0 0 0 108 64" fill="none" stroke="#fffef2" stroke-width="1.8" stroke-dasharray="8 16" stroke-linecap="round" opacity="0.78" />
                       <circle r="4" fill="#fffbeb" stroke="${p}" stroke-width="1.2">
                         <animateMotion dur="5.8s" repeatCount="indefinite" rotate="0">
                           <mpath href="#${orbitPathId}" />
                         </animateMotion>
                       </circle>
                       <circle r="2.2" fill="#fde047" opacity="0.92">
                         <animateMotion dur="8.4s" begin="-4.2s" repeatCount="indefinite" rotate="0">
                           <mpath href="#${orbitPathId}" />
                         </animateMotion>
                       </circle>`
                }
              </g>
            </g>
          </g>
        `,
      };
    }

    case 'leviatan_luz':
      return {
        faceY: 64,
        defs: `<radialGradient id="${g1}" cx="50%" cy="42%" r="62%"><stop offset="0%" stop-color="${c}"/><stop offset="52%" stop-color="${s}"/><stop offset="100%" stop-color="${p}"/></radialGradient>`,
        body: `
          <g class="pet-phoenix">
            <path class="pet-wing-l" d="M36 56 L8 32 L24 62 L10 80 L38 72 Z" fill="${c}" opacity="0.9" stroke="${p}" stroke-width="1.5" />
            <path class="pet-wing-r" d="M84 56 L112 32 L96 62 L110 80 L82 72 Z" fill="${c}" opacity="0.9" stroke="${p}" stroke-width="1.5" />
            <polygon points="60,12 72,38 96,42 78,62 84,90 60,78 36,90 42,62 24,42 48,38" fill="url(#${g1})" stroke="#fff" stroke-width="1.6" stroke-linejoin="round" />
            <circle cx="60" cy="64" r="26" fill="${c}" opacity="0.92" />
          </g>
        `,
      };

    // ── CHRISTMAS PASS 2026 EXCLUSIVE ──────────────────────────────────────
    case 'reno_vertex': {
      const noseGlow = `${uid}_rn_glow`;
      const bodyGrad = `${uid}_rn_body`;
      const antlerGrad = `${uid}_rn_ant`;
      return {
        faceY: 60,
        defs: `
          <radialGradient id="${bodyGrad}" cx="40%" cy="32%" r="72%">
            <stop offset="0%" stop-color="${hasColor ? s : '#ea8c3e'}" />
            <stop offset="56%" stop-color="${hasColor ? p : '#b45309'}" />
            <stop offset="100%" stop-color="${isOff ? '#3d424d' : hasColor ? p : '#78350f'}" />
          </radialGradient>
          <linearGradient id="${antlerGrad}" x1="20" y1="6" x2="100" y2="42" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#fef08a" />
            <stop offset="55%" stop-color="#f59e0b" />
            <stop offset="100%" stop-color="#b45309" />
          </linearGradient>
          <radialGradient id="${noseGlow}" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#ff4d6d" stop-opacity="0.95" />
            <stop offset="48%" stop-color="#ef4444" stop-opacity="0.52" />
            <stop offset="100%" stop-color="#ef4444" stop-opacity="0" />
          </radialGradient>
        `,
        body: `
          <g class="pet-reno-group">
            <!-- Low-poly golden geometric antlers -->
            <path d="M44 40 L33 22 L20 20 L31 15 L29 6 L39 14 L44 7 L44 19 L50 36 Z" fill="url(#${antlerGrad})" stroke="#78350f" stroke-width="1.5" stroke-linejoin="round" />
            <path d="M76 40 L87 22 L100 20 L89 15 L91 6 L81 14 L76 7 L76 19 L70 36 Z" fill="url(#${antlerGrad})" stroke="#78350f" stroke-width="1.5" stroke-linejoin="round" />
            <path d="M33 22 L44 19 L46 34" fill="none" stroke="#fffbeb" stroke-width="1" opacity="0.55" stroke-linejoin="round" />
            <path d="M87 22 L76 19 L74 34" fill="none" stroke="#fffbeb" stroke-width="1" opacity="0.55" stroke-linejoin="round" />
            <circle cx="20" cy="20" r="2.2" fill="#fffbeb" stroke="#d97706" stroke-width="1" />
            <circle cx="29" cy="6" r="2.1" fill="#fffbeb" stroke="#d97706" stroke-width="1" />
            <circle cx="100" cy="20" r="2.2" fill="#fffbeb" stroke="#d97706" stroke-width="1" />
            <circle cx="91" cy="6" r="2.1" fill="#fffbeb" stroke="#d97706" stroke-width="1" />

            <!-- Cozy little ears -->
            <path d="M34 49 Q18 40 16 51 Q20 60 35 58 Z" fill="url(#${bodyGrad})" stroke="#451a03" stroke-width="1.6" stroke-linejoin="round" />
            <path d="M31 51 Q22 46 21 51 Q24 56 32 55 Z" fill="#fed7aa" opacity="0.88" />
            <path d="M86 49 Q102 40 104 51 Q100 60 85 58 Z" fill="url(#${bodyGrad})" stroke="#451a03" stroke-width="1.6" stroke-linejoin="round" />
            <path d="M89 51 Q98 46 99 51 Q96 56 88 55 Z" fill="#fed7aa" opacity="0.88" />

            <!-- Little hooves / lower body -->
            <ellipse cx="44" cy="101" rx="8" ry="5" fill="#451a03" />
            <ellipse cx="76" cy="101" rx="8" ry="5" fill="#451a03" />
            <path d="M34 78 C32 95 41 103 60 103 C79 103 88 95 86 78 Z" fill="url(#${bodyGrad})" stroke="#451a03" stroke-width="1.7" />
            <ellipse cx="60" cy="91" rx="14" ry="10" fill="${c}" opacity="0.92" />

            <!-- Red festive collar + golden jingle bell -->
            <path d="M36 79 Q60 90 84 79" fill="none" stroke="#dc2626" stroke-width="6.5" stroke-linecap="round" />
            <path d="M37 78.5 Q60 89 83 78.5" fill="none" stroke="#fca5a5" stroke-width="1.2" stroke-linecap="round" opacity="0.65" />
            <circle cx="60" cy="87" r="5.5" fill="#fbbf24" stroke="#78350f" stroke-width="1.4" />
            <circle cx="60" cy="88.5" r="1.3" fill="#78350f" />
            <line x1="56.5" y1="88" x2="63.5" y2="88" stroke="#78350f" stroke-width="0.9" opacity="0.55" />

            <!-- Head with soft cream muzzle patch -->
            <ellipse cx="60" cy="59" rx="29" ry="24.5" fill="url(#${bodyGrad})" stroke="#451a03" stroke-width="1.8" />
            <ellipse cx="48" cy="44" rx="10" ry="5" transform="rotate(-18 48 44)" fill="#fff" opacity="0.22" />
            <ellipse cx="60" cy="68.5" rx="16.5" ry="10.5" fill="${c}" opacity="0.92" />

            <!-- Holly accent beside right antler -->
            <g transform="translate(71,36) rotate(16)">
              <ellipse cx="-4" cy="2" rx="5.5" ry="2.8" transform="rotate(-24 -4 2)" fill="#16a34a" stroke="#14532d" stroke-width="1" />
              <ellipse cx="5" cy="1" rx="5.2" ry="2.7" transform="rotate(22 5 1)" fill="#22c55e" stroke="#14532d" stroke-width="1" />
              <circle cx="0" cy="3" r="2.6" fill="#ef4444" stroke="#7f1d1d" stroke-width="0.8" />
              <circle cx="-0.7" cy="2.1" r="0.8" fill="#fecaca" />
            </g>
          </g>
        `,
        overlay: `
          <g class="pet-reno-nose">
            ${isOff ? '' : `<circle cx="60" cy="65.5" r="11" fill="url(#${noseGlow})" opacity="0.72" />`}
            <ellipse cx="60" cy="65.5" rx="5.6" ry="4.4" fill="${isOff ? '#64748b' : '#ef4444'}" stroke="${isOff ? '#334155' : '#7f1d1d'}" stroke-width="1.3" />
            <ellipse cx="58" cy="63.9" rx="2.1" ry="1.2" fill="#fff" opacity="0.8" />
          </g>
        `,
      };
    }

    case 'osito_frost': {
      const earGrad = `${uid}_of_ear`;
      const frostGrad = `${uid}_of_grad`;
      return {
        faceY: 60,
        defs: `
          <radialGradient id="${frostGrad}" cx="36%" cy="28%" r="74%">
            <stop offset="0%" stop-color="#ffffff" />
            <stop offset="48%" stop-color="${hasColor ? c : '#e0f2fe'}" />
            <stop offset="82%" stop-color="${hasColor ? s : '#7dd3fc'}" />
            <stop offset="100%" stop-color="${hasColor ? p : '#0284c7'}" />
          </radialGradient>
          <linearGradient id="${earGrad}" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#a5f3fc" />
            <stop offset="100%" stop-color="#c4b5fd" />
          </linearGradient>
        `,
        body: `
          <g class="pet-frost-bear">
            <!-- Soft floating ice crystals -->
            ${
              isOff
                ? ''
                : `<polygon points="18,34 21,28 24,34 21,40" fill="#bae6fd" stroke="#fff" stroke-width="0.8" opacity="0.9" />
                   <polygon points="100,40 103,33 106,40 103,47" fill="#c4b5fd" stroke="#fff" stroke-width="0.8" opacity="0.85" />
                   <circle cx="94" cy="22" r="2.2" fill="#e0f2fe" opacity="0.9" />
                   <circle cx="26" cy="22" r="1.8" fill="#a5f3fc" opacity="0.85" />`
            }

            <!-- Fluffy round bear ears with aurora sheen -->
            <circle cx="35" cy="39" r="11" fill="url(#${frostGrad})" stroke="#0369a1" stroke-width="1.6" />
            <circle cx="35" cy="39" r="6" fill="url(#${earGrad})" opacity="0.82" />
            <circle cx="85" cy="39" r="11" fill="url(#${frostGrad})" stroke="#0369a1" stroke-width="1.6" />
            <circle cx="85" cy="39" r="6" fill="url(#${earGrad})" opacity="0.82" />

            <!-- Chubby seated cub body -->
            <ellipse cx="60" cy="84" rx="28" ry="20" fill="url(#${frostGrad})" stroke="#0369a1" stroke-width="1.7" />
            <ellipse cx="60" cy="87" rx="16.5" ry="12" fill="#ffffff" opacity="0.72" />
            <!-- Faceted crystal shimmer on belly -->
            <polygon points="60,77 65,83 60,91 55,83" fill="#bae6fd" opacity="0.48" />

            <!-- Cozy ice-blue scarf -->
            <path d="M36 73 Q60 83 84 73" fill="none" stroke="#0284c7" stroke-width="5.5" stroke-linecap="round" />
            <path d="M38 72.5 Q60 82 82 72.5" fill="none" stroke="#bae6fd" stroke-width="1.8" stroke-linecap="round" stroke-dasharray="5 5" opacity="0.85" />
            <path d="M72 76 L79 92 L71 91 L67 78 Z" fill="#0369a1" stroke="#e0f2fe" stroke-width="1" stroke-linejoin="round" />

            <!-- Little paws -->
            <ellipse cx="38" cy="96" rx="8.5" ry="5.5" fill="url(#${frostGrad})" stroke="#0369a1" stroke-width="1.5" />
            <ellipse cx="82" cy="96" rx="8.5" ry="5.5" fill="url(#${frostGrad})" stroke="#0369a1" stroke-width="1.5" />

            <!-- Big adorable polar bear head -->
            <ellipse cx="60" cy="58" rx="30" ry="24.5" fill="url(#${frostGrad})" stroke="#0369a1" stroke-width="1.8" />
            <ellipse cx="46" cy="43" rx="10" ry="5" transform="rotate(-22 46 43)" fill="#ffffff" opacity="0.65" />
            <ellipse cx="60" cy="68" rx="14" ry="9" fill="#ffffff" opacity="0.86" />
          </g>
        `,
        overlay: `
          <ellipse cx="60" cy="65" rx="4.4" ry="3.2" fill="#0f172a" />
          <ellipse cx="58.6" cy="63.9" rx="1.4" ry="0.9" fill="#bae6fd" opacity="0.85" />
        `,
      };
    }

    case 'muneco_quad': {
      const snowGrad = `${uid}_mq_snow`;
      const scarfGrad = `${uid}_mq_scarf`;
      return {
        faceY: 54,
        defs: `
          <radialGradient id="${snowGrad}" cx="36%" cy="28%" r="74%">
            <stop offset="0%" stop-color="#ffffff" />
            <stop offset="58%" stop-color="${hasColor ? c : '#f0f9ff'}" />
            <stop offset="100%" stop-color="${hasColor ? s : '#bae6fd'}" />
          </radialGradient>
          <linearGradient id="${scarfGrad}" x1="28" y1="68" x2="92" y2="92" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#ef4444" />
            <stop offset="55%" stop-color="#dc2626" />
            <stop offset="100%" stop-color="#991b1b" />
          </linearGradient>
        `,
        body: `
          <g class="pet-snowman-quad">
            <!-- Cute twig arms with red mitten tips -->
            <path d="M31 79 L15 67 M18 70 L16 61" fill="none" stroke="#78350f" stroke-width="3.2" stroke-linecap="round" />
            <circle cx="14" cy="66" r="4.5" fill="#dc2626" stroke="#7f1d1d" stroke-width="1.2" />
            <path d="M89 79 L105 67 M102 70 L104 61" fill="none" stroke="#78350f" stroke-width="3.2" stroke-linecap="round" />
            <circle cx="106" cy="66" r="4.5" fill="#dc2626" stroke="#7f1d1d" stroke-width="1.2" />

            <!-- Plump bottom snowball -->
            <ellipse cx="60" cy="84" rx="30" ry="21.5" fill="url(#${snowGrad})" stroke="#38bdf8" stroke-width="1.8" />
            <ellipse cx="46" cy="76" rx="8" ry="4" transform="rotate(-18 46 76)" fill="#fff" opacity="0.82" />
            <!-- Glossy coal buttons -->
            <circle cx="60" cy="83" r="3.4" fill="#1e293b" />
            <circle cx="58.9" cy="81.9" r="1" fill="#94a3b8" />
            <circle cx="60" cy="94" r="3.4" fill="#1e293b" />
            <circle cx="58.9" cy="92.9" r="1" fill="#94a3b8" />

            <!-- Cozy striped scarf -->
            <path d="M74 68 L84 91 L73 93 L65 70 Z" fill="url(#${scarfGrad})" stroke="#7f1d1d" stroke-width="1.4" stroke-linejoin="round" />
            <line x1="71" y1="84" x2="80" y2="82" stroke="#fef3c7" stroke-width="2.4" stroke-linecap="round" opacity="0.85" />
            <line x1="74" y1="90" x2="82" y2="89" stroke="#fef3c7" stroke-width="2" stroke-linecap="round" opacity="0.7" />
            <path d="M35 66 Q60 76 85 66 Q87 72 83 75 Q60 83 37 75 Q33 72 35 66 Z" fill="url(#${scarfGrad})" stroke="#7f1d1d" stroke-width="1.5" stroke-linejoin="round" />
            <path d="M40 69 Q60 77 80 69" fill="none" stroke="#fef3c7" stroke-width="1.8" stroke-dasharray="6 6" opacity="0.8" />

            <!-- Sweet round head snowball -->
            <circle cx="60" cy="52" r="24.5" fill="url(#${snowGrad})" stroke="#38bdf8" stroke-width="1.8" />
            <ellipse cx="48" cy="39" rx="8" ry="4" transform="rotate(-24 48 39)" fill="#fff" opacity="0.9" />
            <!-- Soft floating snowflakes -->
            ${
              isOff
                ? ''
                : `<circle cx="24" cy="35" r="2" fill="#e0f2fe" opacity="0.9" />
                   <circle cx="96" cy="30" r="2.4" fill="#bae6fd" opacity="0.85" />`
            }
          </g>
        `,
        overlay: `
          <g class="pet-carrot-nose">
            <polygon points="58,56.5 74,59.5 58,62.5" fill="#fb923c" stroke="#9a3412" stroke-width="1.2" stroke-linejoin="round" />
            <line x1="62" y1="58" x2="62.5" y2="60.8" stroke="#c2410c" stroke-width="1" stroke-linecap="round" opacity="0.7" />
            <line x1="67" y1="58.7" x2="67.2" y2="60.5" stroke="#c2410c" stroke-width="0.9" stroke-linecap="round" opacity="0.7" />
          </g>
        `,
      };
    }

    case 'galletita_bevel': {
      const doughGrad = `${uid}_gb_dough`;
      return {
        faceY: 54,
        defs: `
          <radialGradient id="${doughGrad}" cx="40%" cy="30%" r="72%">
            <stop offset="0%" stop-color="${hasColor ? s : '#e09a5c'}" />
            <stop offset="60%" stop-color="${hasColor ? p : '#b8682f'}" />
            <stop offset="100%" stop-color="${isOff ? '#475569' : '#7c3a14'}" />
          </radialGradient>
        `,
        body: `
          <g class="pet-gingerbread-bevel">
            <!-- Chubby gingerbread cookie silhouette with toasted bevel rim -->
            <path d="M40 73 C28 73 20 67 22 59 C24 53 33 54 41 59 L40 50 C39 36 48 28 60 28 C72 28 81 36 80 50 L79 59 C87 54 96 53 98 59 C100 67 92 73 80 73 L79 84 C84 91 86 101 77 104 C69 107 64 99 60 95 C56 99 51 107 43 104 C34 101 36 91 41 84 Z"
              fill="url(#${doughGrad})" stroke="#5c280a" stroke-width="2.6" stroke-linejoin="round" />
            <!-- Soft inner baked bevel highlight -->
            <path d="M44 70 C35 70 28 66 28 61 M80 70 C89 70 93 66 93 61" fill="none" stroke="#fde68a" stroke-width="1.6" opacity="0.28" stroke-linecap="round" />

            <!-- Scalloped vanilla icing wave on top of head -->
            <path d="M42 40 Q48 31 60 31 Q72 31 78 40 Q74 44 70 39 Q65 44 60 39 Q55 44 50 39 Q46 44 42 40 Z"
              fill="#fffbeb" stroke="#f59e0b" stroke-width="0.9" opacity="0.95" />

            <!-- Zig-zag icing cuffs on chubby arms & little feet -->
            <path d="M27 60 Q31 66 34 62 Q36 67 39 63" fill="none" stroke="#fffbeb" stroke-width="2.5" stroke-linecap="round" />
            <path d="M93 60 Q89 66 86 62 Q84 67 81 63" fill="none" stroke="#fffbeb" stroke-width="2.5" stroke-linecap="round" />
            <path d="M39 95 Q44 91 48 96 Q51 93 53 97" fill="none" stroke="#fffbeb" stroke-width="2.4" stroke-linecap="round" />
            <path d="M81 95 Q76 91 72 96 Q69 93 67 97" fill="none" stroke="#fffbeb" stroke-width="2.4" stroke-linecap="round" />

            <!-- Sweet crimson icing bowtie -->
            <path d="M60 73 L49 67 Q46 73 49 79 Z" fill="#ef4444" stroke="#7f1d1d" stroke-width="1.2" stroke-linejoin="round" />
            <path d="M60 73 L71 67 Q74 73 71 79 Z" fill="#ef4444" stroke="#7f1d1d" stroke-width="1.2" stroke-linejoin="round" />
            <circle cx="60" cy="73" r="3.2" fill="#fca5a5" stroke="#7f1d1d" stroke-width="1.1" />

            <!-- Glossy candy gumdrop buttons -->
            <circle cx="60" cy="83" r="4" fill="#34d399" stroke="#065f46" stroke-width="1.1" />
            <circle cx="58.7" cy="81.8" r="1.2" fill="#fff" opacity="0.82" />
            <circle cx="60" cy="92.5" r="4" fill="#fb7185" stroke="#9f1239" stroke-width="1.1" />
            <circle cx="58.7" cy="91.3" r="1.2" fill="#fff" opacity="0.82" />
          </g>
        `,
      };
    }

    default:
      return {
        faceY: 68,
        defs: `<radialGradient id="${g1}" cx="40%" cy="35%" r="65%"><stop offset="0%" stop-color="${c}"/><stop offset="100%" stop-color="${p}"/></radialGradient>`,
        body: `<circle cx="60" cy="66" r="34" fill="url(#${g1})" />`,
      };
  }
}

function renderAccessoryHat(hatId) {
  switch (hatId) {
    case 'hat_cap':
      return `<g class="pet-acc-hat"><path d="M32 42 C34 22 86 22 88 42 Z" fill="#5b78bd" stroke="#18233d" stroke-width="2" /><path d="M62 42 L98 44 Q94 49 60 47 Z" fill="#3a518d" stroke="#18233d" stroke-width="1.6" /><circle cx="60" cy="24" r="3" fill="#c7d2f2" /></g>`;
    case 'hat_leaf':
      return `<g class="pet-acc-hat"><path d="M60 36 V22" stroke="#166534" stroke-width="3.5" stroke-linecap="round" /><path d="M60 22 C44 10 38 22 48 28 C54 31 60 28 60 22 Z" fill="#4ade80" stroke="#166534" stroke-width="1.5" /><path d="M60 24 C74 14 82 22 72 28 C66 31 60 28 60 24 Z" fill="#86efac" stroke="#166534" stroke-width="1.5" /></g>`;
    case 'hat_beanie':
      return `<g class="pet-acc-hat"><path d="M30 42 C30 18 90 18 90 42 Z" fill="#f97316" stroke="#7c2d12" stroke-width="2" /><rect x="28" y="36" width="64" height="10" rx="5" fill="#fb923c" stroke="#7c2d12" stroke-width="1.8" /><circle cx="60" cy="17" r="6" fill="#fed7aa" stroke="#7c2d12" stroke-width="1.6" /></g>`;
    case 'hat_beret':
      return `<g class="pet-acc-hat"><ellipse cx="56" cy="34" rx="28" ry="12" transform="rotate(-10 56 34)" fill="#e11d48" stroke="#4c0519" stroke-width="2" /><path d="M52 22 Q54 14 58 18" stroke="#4c0519" stroke-width="3" stroke-linecap="round" fill="none" /></g>`;
    case 'hat_frog':
      return `<g class="pet-acc-hat"><ellipse cx="60" cy="38" rx="30" ry="12" fill="#22c55e" stroke="#14532d" stroke-width="2" /><circle cx="44" cy="24" r="8" fill="#4ade80" stroke="#14532d" stroke-width="1.8" /><circle cx="76" cy="24" r="8" fill="#4ade80" stroke="#14532d" stroke-width="1.8" /><circle cx="44" cy="24" r="3.2" fill="#0f172a" /><circle cx="76" cy="24" r="3.2" fill="#0f172a" /></g>`;
    case 'hat_cat_ears':
      return `<g class="pet-acc-hat"><polygon points="30,42 26,16 50,34" fill="#f472b6" stroke="#831843" stroke-width="2" /><polygon points="90,42 94,16 70,34" fill="#f472b6" stroke="#831843" stroke-width="2" /><polygon points="34,38 32,24 44,34" fill="#fbcfe8" /><polygon points="86,38 88,24 76,34" fill="#fbcfe8" /></g>`;
    case 'hat_wizard':
      return `<g class="pet-acc-hat"><ellipse cx="60" cy="40" rx="34" ry="8" fill="#5b21b6" stroke="#2e1065" stroke-width="2" /><polygon points="36,39 62,4 84,39" fill="#7c3aed" stroke="#2e1065" stroke-width="2" stroke-linejoin="round" /><path d="M44 33 L76 33" stroke="#fbbf24" stroke-width="4" /><circle cx="60" cy="22" r="3" fill="#fde68a" /></g>`;
    case 'hat_viking':
      return `<g class="pet-acc-hat"><path d="M30 40 C30 22 90 22 90 40 Z" fill="#94a3b8" stroke="#334155" stroke-width="2" /><path d="M30 34 Q14 26 20 12 Q26 24 36 28 Z" fill="#fef3c7" stroke="#78350f" stroke-width="1.6" /><path d="M90 34 Q106 26 100 12 Q94 24 84 28 Z" fill="#fef3c7" stroke="#78350f" stroke-width="1.6" /></g>`;
    case 'hat_stars_band':
      return `<g class="pet-acc-hat"><path d="M32 36 Q60 20 88 36" fill="none" stroke="#38bdf8" stroke-width="4" stroke-linecap="round" /><path d="M40 24 l2 -5 l2 5 l5 2 l-5 2 l-2 5 l-2 -5 l-5 -2 z" fill="#fde047" /><path d="M74 24 l2 -5 l2 5 l5 2 l-5 2 l-2 5 l-2 -5 l-5 -2 z" fill="#7dd3fc" /></g>`;
    case 'hat_astro':
      return `<g class="pet-acc-hat"><circle cx="60" cy="64" r="46" fill="rgba(56, 189, 248, 0.1)" stroke="rgba(186, 230, 253, 0.65)" stroke-width="3" /><path d="M28 42 Q40 24 62 24" fill="none" stroke="rgba(255,255,255,0.55)" stroke-width="3" stroke-linecap="round" /></g>`;
    case 'hat_halo':
      return `<g class="pet-acc-hat pet-halo-float"><ellipse cx="60" cy="14" rx="24" ry="6" fill="none" stroke="#fde047" stroke-width="4.5" /><ellipse cx="60" cy="14" rx="24" ry="6" fill="none" stroke="#fffef2" stroke-width="1.5" /></g>`;
    case 'hat_horns_neon':
      return `<g class="pet-acc-hat"><path d="M38 38 Q22 22 30 8 Q40 22 48 34 Z" fill="#e879f9" stroke="#701a75" stroke-width="1.8" /><path d="M82 38 Q98 22 90 8 Q80 22 72 34 Z" fill="#22d3ee" stroke="#155e75" stroke-width="1.8" /></g>`;
    case 'hat_crown':
      return `<g class="pet-acc-hat"><polygon points="36,38 38,16 50,27 60,12 70,27 82,16 84,38" fill="#f59e0b" stroke="#78350f" stroke-width="2" stroke-linejoin="round" /><circle cx="60" cy="24" r="3" fill="#ef4444" /><circle cx="44" cy="30" r="2.2" fill="#38bdf8" /><circle cx="76" cy="30" r="2.2" fill="#34d399" /></g>`;
    case 'hat_cosmic_tiara':
      return `<g class="pet-acc-hat pet-halo-float"><path d="M34 38 L44 20 L60 8 L76 20 L86 38 Q60 30 34 38 Z" fill="#a855f7" stroke="#f5d0fe" stroke-width="2" stroke-linejoin="round" /><path d="M60 15 l2.2 -5 l2.2 5 l5 2.2 l-5 2.2 l-2.2 5 l-2.2 -5 l-5 -2.2 z" fill="#fde047" /></g>`;
    case 'hat_santa': {
      const hg = nextId('santa_hat');
      const fg = nextId('santa_fur');
      const pg = nextId('santa_pom');
      return `<g class="pet-acc-hat">
        <defs>
          <linearGradient id="${hg}" x1="30" y1="6" x2="88" y2="40" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#f43f5e" />
            <stop offset="42%" stop-color="#dc2626" />
            <stop offset="100%" stop-color="#991b1b" />
          </linearGradient>
          <linearGradient id="${fg}" x1="60" y1="28" x2="60" y2="46" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#ffffff" />
            <stop offset="68%" stop-color="#f1f5f9" />
            <stop offset="100%" stop-color="#cbd5e1" />
          </linearGradient>
          <radialGradient id="${pg}" cx="35%" cy="32%" r="68%">
            <stop offset="0%" stop-color="#ffffff" />
            <stop offset="70%" stop-color="#f1f5f9" />
            <stop offset="100%" stop-color="#cbd5e1" />
          </radialGradient>
        </defs>
        <!-- Back drooping tail shadow -->
        <path d="M74 14 C88 16 97 22 99 30 C92 31 85 28 80 22 Z" fill="#7f1d1d" stroke="#7f1d1d" stroke-width="1.2" stroke-linejoin="round" />
        <!-- Main plush red cone with soft curve & droop -->
        <path d="M27 38 C28 15 47 4 65 7 C79 9 91 17 97 29 L83 31 C78 24 73 20 69 20 C75 24 81 30 85 38 Z" fill="url(#${hg})" stroke="#7f1d1d" stroke-width="2" stroke-linejoin="round" />
        <!-- Deep fold crease for 3D velvet depth -->
        <path d="M58 17 C67 16 74 20 79 28" fill="none" stroke="#7f1d1d" stroke-width="2.2" stroke-linecap="round" opacity="0.45" />
        <path d="M62 22 C69 21 75 25 80 33" fill="none" stroke="#450a0a" stroke-width="1.2" stroke-linecap="round" opacity="0.28" />
        <!-- Cozy velvet highlight & sheen -->
        <path d="M35 30 C39 16 50 11 61 12" fill="none" stroke="#fda4af" stroke-width="3" stroke-linecap="round" opacity="0.5" />
        <path d="M40 21 C44 15 51 12 57 12.5" fill="none" stroke="#fff1f2" stroke-width="1.3" stroke-linecap="round" opacity="0.65" />
        <!-- Fluffy drop shadow under cuff -->
        <path d="M24 39 Q56 34 88 39 Q56 47 24 39 Z" fill="rgba(15,23,42,0.22)" />
        <!-- Scalloped cloud-like fur cuff curving gently around head -->
        <path d="M23 39 C20 35 23 30 29 31 C33 27 40 28 44 30 C50 26 60 26 66 30 C72 28 79 28 83 31 C89 31 92 36 89 40 C89 44 82 46 77 44 C71 46 64 45 60 43 C54 46 46 46 41 43 C35 46 27 45 25 42 C22 41 22 40 23 39 Z" fill="url(#${fg})" stroke="#94a3b8" stroke-width="1.5" stroke-linejoin="round" />
        <!-- Subtle top highlight & fluffy tuft ticks on cuff -->
        <path d="M31 33 Q40 31 48 32 M62 32 Q71 31 79 33" fill="none" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" opacity="0.92" />
        <path d="M37 40 Q40 42 43 40 M55 39 Q58 41 61 39 M71 40 Q74 42 77 40" fill="none" stroke="#cbd5e1" stroke-width="1.1" stroke-linecap="round" />
        <!-- Fluffy scalloped pom-pom -->
        <path d="M97 22 C101 21 105 24 104 28 C107 31 105 36 101 36 C99 39 94 39 92 36 C88 35 87 30 90 27 C90 23 94 21 97 22 Z" fill="url(#${pg})" stroke="#94a3b8" stroke-width="1.5" stroke-linejoin="round" />
        <circle cx="95" cy="27" r="2.2" fill="#ffffff" opacity="0.9" />
      </g>`;
    }
    case 'hat_reindeer':
      return `<g class="pet-acc-hat"><path d="M44 36 C34 26 24 22 22 10 M28 24 L18 22 M32 18 L34 8" fill="none" stroke="#92400e" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round" /><path d="M76 36 C86 26 96 22 98 10 M92 24 L102 22 M88 18 L86 8" fill="none" stroke="#92400e" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round" /><ellipse cx="38" cy="34" rx="7" ry="4.5" transform="rotate(-24 38 34)" fill="#b45309" stroke="#78350f" stroke-width="1.5" /><ellipse cx="82" cy="34" rx="7" ry="4.5" transform="rotate(24 82 34)" fill="#b45309" stroke="#78350f" stroke-width="1.5" /><path d="M48 34 Q60 28 72 34" fill="none" stroke="#dc2626" stroke-width="3.5" stroke-linecap="round" /><circle cx="60" cy="30" r="4" fill="#ef4444" stroke="#991b1b" stroke-width="1.2" /></g>`;
    case 'hat_elf':
      return `<g class="pet-acc-hat"><path d="M30 40 C36 16 68 8 92 14 C82 22 80 30 88 40 Z" fill="#16a34a" stroke="#14532d" stroke-width="2" stroke-linejoin="round" /><path d="M27 36 L34 28 L42 36 L51 28 L60 36 L69 28 L78 36 L86 28 L93 36 L89 44 L31 44 Z" fill="#dc2626" stroke="#7f1d1d" stroke-width="1.5" stroke-linejoin="round" /><circle cx="93" cy="14" r="5.5" fill="#fde047" stroke="#b45309" stroke-width="1.5" /><circle cx="92" cy="13" r="1.5" fill="#fff" opacity="0.8" /></g>`;
    case 'hat_holly':
      return `<g class="pet-acc-hat pet-halo-float"><ellipse cx="60" cy="24" rx="26" ry="9" fill="none" stroke="#15803d" stroke-width="7" stroke-dasharray="10 5" stroke-linecap="round" /><ellipse cx="60" cy="24" rx="26" ry="9" fill="none" stroke="#22c55e" stroke-width="3" stroke-dasharray="7 8" stroke-linecap="round" /><path d="M51 31 Q60 22 69 31 Q60 37 51 31 Z" fill="#dc2626" stroke="#7f1d1d" stroke-width="1.2" /><circle cx="56" cy="20" r="3" fill="#ef4444" /><circle cx="64" cy="20" r="3" fill="#ef4444" /><circle cx="60" cy="15" r="3.2" fill="#dc2626" /><circle cx="59" cy="14" r="1" fill="#fecaca" /></g>`;
    default:
      return '';
  }
}

function renderAccessoryGlasses(glassesId, cy = 68) {
  switch (glassesId) {
    case 'glasses_sun':
      return `<g class="pet-acc-glasses"><rect x="38" y="${cy - 8}" width="18" height="12" rx="4" fill="#0f172a" stroke="#e2e8f0" stroke-width="1.5" /><rect x="64" y="${cy - 8}" width="18" height="12" rx="4" fill="#0f172a" stroke="#e2e8f0" stroke-width="1.5" /><line x1="56" y1="${cy - 3}" x2="64" y2="${cy - 3}" stroke="#e2e8f0" stroke-width="2" /><line x1="41" y1="${cy - 5}" x2="47" y2="${cy - 1}" stroke="rgba(255,255,255,0.45)" stroke-width="1.8" stroke-linecap="round" /></g>`;
    case 'glasses_round':
      return `<g class="pet-acc-glasses"><circle cx="49" cy="${cy - 1}" r="9" fill="rgba(226,232,240,0.16)" stroke="#cbd5e1" stroke-width="2.2" /><circle cx="71" cy="${cy - 1}" r="9" fill="rgba(226,232,240,0.16)" stroke="#cbd5e1" stroke-width="2.2" /><line x1="58" y1="${cy - 1}" x2="62" y2="${cy - 1}" stroke="#cbd5e1" stroke-width="2.2" /></g>`;
    case 'glasses_heart':
      return `<g class="pet-acc-glasses"><path d="M48 ${cy + 6} C36 ${cy - 2} 36 ${cy - 12} 48 ${cy - 4} C60 ${cy - 12} 60 ${cy - 2} 48 ${cy + 6} Z" fill="rgba(251,113,133,0.65)" stroke="#fb7185" stroke-width="1.8" /><path d="M72 ${cy + 6} C60 ${cy - 2} 60 ${cy - 12} 72 ${cy - 4} C84 ${cy - 12} 84 ${cy - 2} 72 ${cy + 6} Z" fill="rgba(251,113,133,0.65)" stroke="#fb7185" stroke-width="1.8" /><line x1="58" y1="${cy - 3}" x2="62" y2="${cy - 3}" stroke="#fb7185" stroke-width="2" /></g>`;
    case 'glasses_3d':
      return `<g class="pet-acc-glasses"><rect x="36" y="${cy - 8}" width="48" height="14" rx="3" fill="#f8fafc" stroke="#1e293b" stroke-width="1.6" /><rect x="39" y="${cy - 5}" width="18" height="8" rx="1.5" fill="rgba(239,68,68,0.82)" /><rect x="63" y="${cy - 5}" width="18" height="8" rx="1.5" fill="rgba(6,182,212,0.82)" /></g>`;
    case 'glasses_pixel':
      return `<g class="pet-acc-glasses"><path d="M36 ${cy - 7} H58 V${cy - 1} H55 V${cy + 3} H41 V${cy - 1} H36 Z" fill="#09090b" /><path d="M62 ${cy - 7} H84 V${cy - 1} H79 V${cy + 3} H65 V${cy - 1} H62 Z" fill="#09090b" /><rect x="57" y="${cy - 6}" width="6" height="3" fill="#09090b" /><rect x="40" y="${cy - 5}" width="4" height="2" fill="#e2e8f0" /><rect x="66" y="${cy - 5}" width="4" height="2" fill="#e2e8f0" /></g>`;
    case 'glasses_mask':
      return `<g class="pet-acc-glasses"><path d="M32 ${cy - 2} Q46 ${cy - 12} 60 ${cy - 4} Q74 ${cy - 12} 88 ${cy - 2} Q76 ${cy + 10} 60 ${cy + 4} Q44 ${cy + 10} 32 ${cy - 2} Z" fill="#312e81" stroke="#a5b4fc" stroke-width="1.8" /><ellipse cx="47" cy="${cy - 1}" rx="6" ry="3.5" fill="#e0e7ff" /><ellipse cx="73" cy="${cy - 1}" rx="6" ry="3.5" fill="#e0e7ff" /></g>`;
    case 'glasses_visor':
      return `<g class="pet-acc-glasses"><rect x="35" y="${cy - 8}" width="50" height="12" rx="6" fill="rgba(34,211,238,0.45)" stroke="#22d3ee" stroke-width="2" /><line x1="42" y1="${cy - 4}" x2="72" y2="${cy - 4}" stroke="#cffafe" stroke-width="2" stroke-linecap="round" opacity="0.7" /></g>`;
    case 'glasses_star':
      return `<g class="pet-acc-glasses"><path d="M47 ${cy - 11} l3 6 l7 1 l-5 5 l1 7 l-6 -3 l-6 3 l1 -7 l-5 -5 l7 -1 z" fill="rgba(253,224,71,0.58)" stroke="#facc15" stroke-width="1.6" /><path d="M73 ${cy - 11} l3 6 l7 1 l-5 5 l1 7 l-6 -3 l-6 3 l1 -7 l-5 -5 l7 -1 z" fill="rgba(253,224,71,0.58)" stroke="#facc15" stroke-width="1.6" /></g>`;
    case 'glasses_monocle':
      return `<g class="pet-acc-glasses"><circle cx="71" cy="${cy - 1}" r="10" fill="rgba(253,230,138,0.14)" stroke="#f59e0b" stroke-width="2.4" /><path d="M81 ${cy + 2} Q86 ${cy + 14} 80 ${cy + 26}" fill="none" stroke="#f59e0b" stroke-width="1.6" /></g>`;
    case 'glasses_galaxy':
      return `<g class="pet-acc-glasses"><rect x="33" y="${cy - 9}" width="54" height="15" rx="7" fill="rgba(168,85,247,0.45)" stroke="#f0abfc" stroke-width="2" /><circle cx="46" cy="${cy - 2}" r="2" fill="#fde047" /><circle cx="66" cy="${cy - 4}" r="1.6" fill="#7dd3fc" /><circle cx="77" cy="${cy}" r="1.8" fill="#fff" /></g>`;
    case 'glasses_xmas':
      return `<g class="pet-acc-glasses"><rect x="35" y="${cy - 9}" width="21" height="14" rx="5" fill="rgba(220,38,38,0.48)" stroke="#f8fafc" stroke-width="2.2" /><rect x="64" y="${cy - 9}" width="21" height="14" rx="5" fill="rgba(22,163,74,0.48)" stroke="#f8fafc" stroke-width="2.2" /><line x1="56" y1="${cy - 2}" x2="64" y2="${cy - 2}" stroke="#dc2626" stroke-width="2.8" /><path d="M38 ${cy - 6} L44 ${cy + 2} M78 ${cy - 6} L72 ${cy + 2}" stroke="#fff" stroke-width="1.8" stroke-linecap="round" opacity="0.65" /><circle cx="35" cy="${cy - 9}" r="2.6" fill="#dc2626" /><circle cx="85" cy="${cy - 9}" r="2.6" fill="#16a34a" /></g>`;
    case 'glasses_santa_beard':
      return `<g class="pet-acc-glasses"><path d="M34 ${cy + 8} Q36 ${cy + 28} 48 ${cy + 29} Q60 ${cy + 36} 72 ${cy + 29} Q84 ${cy + 28} 86 ${cy + 8} Q74 ${cy + 14} 60 ${cy + 11} Q46 ${cy + 14} 34 ${cy + 8} Z" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.8" stroke-linejoin="round" /><path d="M40 ${cy + 10} Q50 ${cy + 4} 60 ${cy + 9} Q70 ${cy + 4} 80 ${cy + 10} Q70 ${cy + 16} 60 ${cy + 12} Q50 ${cy + 16} 40 ${cy + 10} Z" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.4" /><circle cx="60" cy="${cy + 6}" r="4.2" fill="#ef4444" stroke="#991b1b" stroke-width="1" /><circle cx="58.6" cy="${cy + 4.8}" r="1.2" fill="#fecaca" /></g>`;
    default:
      return '';
  }
}

function renderAccessoryEffectLayers(effectId, isStatic = false) {
  switch (effectId) {
    case 'effect_sparks':
      return {
        back: `<g class="pet-acc-effect pet-eff-sparks" opacity="0.72"><circle cx="24" cy="86" r="2.6" fill="#fef08a" /><circle cx="96" cy="88" r="2.2" fill="#fde68a" /><path d="M88 22 l1.4 -3.5 l1.4 3.5 l3.5 1.4 l-3.5 1.4 l-1.4 3.5 l-1.4 -3.5 l-3.5 -1.4 z" fill="#fde047" /></g>`,
        front: `<g class="pet-acc-effect pet-eff-sparks"><path d="M18 32 l2 -5 l2 5 l5 2 l-5 2 l-2 5 l-2 -5 l-5 -2 z" fill="#fde047" /><path d="M100 44 l1.6 -4 l1.6 4 l4 1.6 l-4 1.6 l-1.6 4 l-1.6 -4 l-4 -1.6 z" fill="#fb923c" /><path d="M30 92 l1.5 -3.6 l1.5 3.6 l3.6 1.5 l-3.6 1.5 l-1.5 3.6 l-1.5 -3.6 l-3.6 -1.5 z" fill="#fef08a" /><circle cx="92" cy="78" r="2" fill="#fffbeb" /></g>`,
      };
    case 'effect_bubbles':
      return {
        back: `<g class="pet-acc-effect pet-eff-sparks" opacity="0.68"><circle cx="14" cy="64" r="4.5" fill="rgba(125,211,252,0.2)" stroke="#bae6fd" stroke-width="1.3" /><circle cx="102" cy="58" r="3.6" fill="rgba(125,211,252,0.18)" stroke="#7dd3fc" stroke-width="1.2" /></g>`,
        front: `<g class="pet-acc-effect pet-eff-sparks"><circle cx="20" cy="36" r="6" fill="rgba(125,211,252,0.24)" stroke="#bae6fd" stroke-width="1.6" /><circle cx="18" cy="34" r="1.4" fill="#f0f9ff" opacity="0.9" /><circle cx="98" cy="32" r="4.8" fill="rgba(125,211,252,0.24)" stroke="#bae6fd" stroke-width="1.5" /><circle cx="96.5" cy="30.5" r="1.1" fill="#f0f9ff" opacity="0.9" /><circle cx="92" cy="84" r="6.8" fill="rgba(125,211,252,0.22)" stroke="#7dd3fc" stroke-width="1.6" /><circle cx="89.8" cy="81.6" r="1.5" fill="#f0f9ff" opacity="0.9" /><circle cx="28" cy="88" r="4" fill="rgba(125,211,252,0.2)" stroke="#bae6fd" stroke-width="1.3" /></g>`,
      };
    case 'effect_hearts':
      return {
        back: `<g class="pet-acc-effect pet-eff-hearts" opacity="0.65" fill="#f472b6"><path d="M16 74 c0 -2.6 3.4 -3.4 4.2 -0.8 c0.8 -2.6 4.2 -1.8 4.2 0.8 c0 2.8 -4.2 5.4 -4.2 5.4 s-4.2 -2.6 -4.2 -5.4 z" /></g>`,
        front: `<g class="pet-acc-effect pet-eff-hearts" fill="#fb7185"><path d="M18 36 c0 -4 5 -5 6 -1 c1 -4 6 -3 6 1 c0 4 -6 8 -6 8 s-6 -4 -6 -8 z" /><path d="M92 26 c0 -3 4 -4 5 -1 c1 -3 5 -2 5 1 c0 3 -5 6 -5 6 s-5 -3 -5 -6 z" fill="#fda4af" /><path d="M88 82 c0 -2.8 3.6 -3.6 4.4 -0.9 c0.8 -2.7 4.4 -1.9 4.4 0.9 c0 2.9 -4.4 5.7 -4.4 5.7 s-4.4 -2.8 -4.4 -5.7 z" fill="#fb7185" /></g>`,
      };
    case 'effect_leaves':
      return {
        back: `<g class="pet-acc-effect pet-eff-sparks" opacity="0.68"><ellipse cx="16" cy="58" rx="5.5" ry="2.8" transform="rotate(-22 16 58)" fill="#16a34a" /><ellipse cx="102" cy="68" rx="5" ry="2.5" transform="rotate(34 102 68)" fill="#4ade80" /></g>`,
        front: `<g class="pet-acc-effect pet-eff-sparks"><ellipse cx="20" cy="34" rx="7" ry="3.5" transform="rotate(-35 20 34)" fill="#4ade80" /><ellipse cx="98" cy="40" rx="6" ry="3" transform="rotate(28 98 40)" fill="#86efac" /><ellipse cx="28" cy="88" rx="6.2" ry="3.1" transform="rotate(18 28 88)" fill="#22c55e" /></g>`,
      };
    case 'effect_lightning':
      return {
        back: `<g class="pet-acc-effect pet-eff-sparks" opacity="0.6"><polygon points="60,8 55,22 61,22 57,34 69,18 62,18" fill="#7dd3fc" stroke="#e0f2fe" stroke-width="0.9" /></g>`,
        front: `<g class="pet-acc-effect pet-eff-sparks"><polygon points="24,18 16,38 23,38 18,54 32,32 24,32" fill="#38bdf8" stroke="#e0f2fe" stroke-width="1" /><polygon points="98,28 92,44 98,44 94,58 106,38 99,38" fill="#fde047" stroke="#fef9c3" stroke-width="1" /><polygon points="28,76 23,88 28,88 25,98 35,84 29,84" fill="#38bdf8" stroke="#e0f2fe" stroke-width="0.9" /></g>`,
      };
    case 'effect_orbit': {
      const orbPath = 'M14,68 A46,13 0 1,1 106,68 A46,13 0 1,1 14,68';
      return {
        back: `<g class="pet-acc-effect pet-eff-orbit"><g transform="rotate(-12 60 68)"><path class="pet-aura-orbit-flow" d="M14,68 A46,13 0 0,1 106,68" fill="none" stroke="#38bdf8" stroke-width="2" stroke-dasharray="7 7" stroke-linecap="round" opacity="0.6" />${
          isStatic
            ? ''
            : `<circle r="3.6" fill="#38bdf8" stroke="#bae6fd" stroke-width="0.9"><animateMotion dur="4.6s" repeatCount="indefinite" rotate="0" path="${orbPath}" /><animate attributeName="opacity" values="0.9;0.9;0;0" keyTimes="0;0.495;0.5;1" dur="4.6s" repeatCount="indefinite" /></circle>`
        }</g></g>`,
        front: `<g class="pet-acc-effect pet-eff-orbit"><g transform="rotate(-12 60 68)"><path class="pet-aura-orbit-flow" d="M106,68 A46,13 0 0,1 14,68" fill="none" stroke="#7dd3fc" stroke-width="2.3" stroke-dasharray="7 7" stroke-linecap="round" opacity="0.92" />${
          isStatic
            ? `<circle cx="82" cy="79" r="4.2" fill="#7dd3fc" stroke="#f0f9ff" stroke-width="1.1" />`
            : `<circle r="4.4" fill="#7dd3fc" stroke="#f0f9ff" stroke-width="1.1"><animateMotion dur="4.6s" repeatCount="indefinite" rotate="0" path="${orbPath}" /><animate attributeName="opacity" values="0;0;1;1" keyTimes="0;0.495;0.5;1" dur="4.6s" repeatCount="indefinite" /></circle>`
        }</g></g>`,
      };
    }
    case 'effect_snow':
      return {
        back: `<g class="pet-acc-effect pet-eff-sparks" opacity="0.65" stroke="#bae6fd" stroke-width="1.5" stroke-linecap="round"><circle cx="42" cy="18" r="2" fill="#e0f2fe" stroke="none" /><circle cx="80" cy="20" r="1.8" fill="#bae6fd" stroke="none" /><circle cx="94" cy="84" r="2.1" fill="#e0f2fe" stroke="none" /></g>`,
        front: `<g class="pet-acc-effect pet-eff-sparks" stroke="#e0f2fe" stroke-width="1.8" stroke-linecap="round"><path d="M22 24 v12 M16 30 h12 M18 26 l8 8 M26 26 l-8 8" /><path d="M98 34 v10 M93 39 h10 M95 36 l6 6 M101 36 l-6 6" /><circle cx="24" cy="86" r="2.5" fill="#f0f9ff" stroke="none" /><circle cx="92" cy="76" r="2.2" fill="#bae6fd" stroke="none" /></g>`,
      };
    case 'effect_runes':
      return {
        back: `<g class="pet-acc-effect pet-eff-rainbow"><circle cx="60" cy="64" r="46" fill="none" stroke="#c084fc" stroke-width="1.8" stroke-dasharray="6 9" stroke-linecap="round" opacity="0.82" /><polygon points="60,16 102,64 60,112 18,64" fill="none" stroke="#2dd4bf" stroke-width="1.4" opacity="0.52" /></g>`,
        front: `<g class="pet-acc-effect pet-eff-sparks"><path d="M20 78 l1.8 -4.4 l1.8 4.4 l4.4 1.8 l-4.4 1.8 l-1.8 4.4 l-1.8 -4.4 l-4.4 -1.8 z" fill="#c084fc" opacity="0.9" /><circle cx="98" cy="36" r="2.2" fill="#2dd4bf" /><circle cx="92" cy="90" r="2" fill="#e9d5ff" /></g>`,
      };
    case 'effect_rainbow':
      return {
        back: `<g class="pet-acc-effect pet-eff-rainbow"><circle cx="60" cy="64" r="46" fill="none" stroke="#f59e0b" stroke-width="2" stroke-dasharray="14 8" stroke-linecap="round" opacity="0.78" /><circle cx="60" cy="64" r="40" fill="none" stroke="#c084fc" stroke-width="1.6" stroke-dasharray="9 11" stroke-linecap="round" opacity="0.68" /></g>`,
        front: `<g class="pet-acc-effect pet-eff-sparks"><path d="M18 32 l2 -4.8 l2 4.8 l4.8 2 l-4.8 2 l-2 4.8 l-2 -4.8 l-4.8 -2 z" fill="#fde047" /><path d="M98 78 l1.7 -4 l1.7 4 l4 1.7 l-4 1.7 l-1.7 4 l-1.7 -4 l-4 -1.7 z" fill="#f472b6" /><circle cx="92" cy="24" r="2.2" fill="#38bdf8" /></g>`,
      };
    case 'effect_vortex':
      return {
        back: `<g class="pet-acc-effect pet-eff-vortex"><circle cx="60" cy="64" r="47" fill="none" stroke="#ec4899" stroke-width="2" stroke-dasharray="16 8 5 8" stroke-linecap="round" opacity="0.82" /><circle cx="60" cy="64" r="40" fill="none" stroke="#38bdf8" stroke-width="1.7" stroke-dasharray="10 10" stroke-linecap="round" opacity="0.74" /></g>`,
        front: `<g class="pet-acc-effect pet-eff-orbit"><path class="pet-aura-orbit-flow is-rev" d="M104,76 A45,14 0 0,1 16,76" fill="none" stroke="#f472b6" stroke-width="1.9" stroke-dasharray="9 8" stroke-linecap="round" opacity="0.78" /><circle cx="22" cy="40" r="2.3" fill="#38bdf8" /><circle cx="100" cy="54" r="2.2" fill="#f472b6" /></g>`,
      };
    case 'effect_xmas_snow':
      return {
        back: `<g class="pet-acc-effect pet-eff-xmas-snow" opacity="0.66" stroke="#bae6fd" stroke-width="1.6" stroke-linecap="round"><circle class="pet-snow-flake" cx="44" cy="14" r="2.2" fill="#bae6fd" stroke="none" /><circle class="pet-snow-flake is-3" cx="78" cy="14" r="2.4" fill="#fff" stroke="none" /><circle class="pet-snow-flake is-2" cx="12" cy="54" r="2.3" fill="#fff" stroke="none" /><circle class="pet-snow-flake" cx="108" cy="54" r="2.1" fill="#bae6fd" stroke="none" /></g>`,
        front: `<g class="pet-acc-effect pet-eff-xmas-snow" stroke="#f0f9ff" stroke-width="1.9" stroke-linecap="round"><path class="pet-snow-flake" d="M18 18 v12 M12 24 h12 M14 20 l8 8 M22 20 l-8 8" /><path class="pet-snow-flake is-2" d="M100 26 v10 M95 31 h10 M97 28 l6 6 M103 28 l-6 6" /><path class="pet-snow-flake is-3" d="M22 78 v10 M17 83 h10 M19 80 l6 6 M25 80 l-6 6" /><circle class="pet-snow-flake is-2" cx="98" cy="80" r="3" fill="#ffffff" stroke="none" /><circle class="pet-snow-flake is-3" cx="84" cy="96" r="2.2" fill="#e0f2fe" stroke="none" /></g>`,
      };
    case 'effect_xmas_lights':
      return {
        back: `<g class="pet-acc-effect pet-eff-xmas-lights"><path d="M8 38 Q60 10 112 38" fill="none" stroke="#15803d" stroke-width="2.6" stroke-linecap="round" opacity="0.92" /><circle class="pet-xmas-bulb is-r" cx="22" cy="31" r="4" fill="#ef4444" /><circle class="pet-xmas-bulb is-y" cx="42" cy="24" r="4" fill="#fde047" /><circle class="pet-xmas-bulb is-g" cx="60" cy="22" r="4" fill="#22c55e" /><circle class="pet-xmas-bulb is-b" cx="78" cy="24" r="4" fill="#38bdf8" /><circle class="pet-xmas-bulb is-r" cx="98" cy="31" r="4" fill="#f472b6" /></g>`,
        front: `<g class="pet-acc-effect pet-eff-xmas-lights"><path d="M8 82 Q60 114 112 82" fill="none" stroke="#166534" stroke-width="3" stroke-linecap="round" /><path d="M8 82 Q60 114 112 82" fill="none" stroke="#22c55e" stroke-width="1.2" stroke-linecap="round" opacity="0.55" /><circle class="pet-xmas-bulb is-y" cx="22" cy="90" r="4.2" fill="#fde047" stroke="rgba(15,23,42,0.45)" stroke-width="0.8" /><circle class="pet-xmas-bulb is-b" cx="42" cy="96" r="4.2" fill="#38bdf8" stroke="rgba(15,23,42,0.45)" stroke-width="0.8" /><circle class="pet-xmas-bulb is-r" cx="60" cy="98" r="4.2" fill="#ef4444" stroke="rgba(15,23,42,0.45)" stroke-width="0.8" /><circle class="pet-xmas-bulb is-g" cx="78" cy="96" r="4.2" fill="#22c55e" stroke="rgba(15,23,42,0.45)" stroke-width="0.8" /><circle class="pet-xmas-bulb is-y" cx="98" cy="90" r="4.2" fill="#f472b6" stroke="rgba(15,23,42,0.45)" stroke-width="0.8" /></g>`,
      };
    default:
      return { back: '', front: '' };
  }
}

export function renderPetSvg(speciesOrId, options = {}) {
  const species = typeof speciesOrId === 'string' ? getPetSpecies(speciesOrId) : speciesOrId || getPetSpecies('llamita');
  const mood = options.mood || 'normal';
  const equipped = options.equipped || {};
  const size = Number(options.size) || 96;
  const uid = nextId('pet');
  const colorDef = equipped.color ? getAccessoryDef(equipped.color) : null;
  const colorPalette = colorDef?.palette || null;
  const isStatic = Boolean(options.static);

  const { defs, body, faceY, overlay = '' } = renderBodyMarkup(species, mood, uid, colorPalette, isStatic);
  const face = renderFaceMarkup(mood, 60, faceY, species.id === 'made3d_icon');
  const hat = equipped.hat ? renderAccessoryHat(equipped.hat) : '';
  const glasses = equipped.glasses ? renderAccessoryGlasses(equipped.glasses, faceY) : '';
  const effectLayers = equipped.effect ? renderAccessoryEffectLayers(equipped.effect, isStatic) : { back: '', front: '' };
  const rar = getRarityMeta(species.rarity);
  const aura = options.hideAura ? '' : renderRarityAura(rar.id, mood);

  const inlineFilter = mood === 'off' ? 'filter:grayscale(0.78) brightness(0.78);' : '';

  return `
    <svg
      class="m3d-pet-svg is-mood-${mood} is-rarity-${rar.id} is-species-${species.id}${isStatic ? ' is-static' : ''}"
      viewBox="-10 -10 140 140"
      width="${size}"
      height="${size}"
      role="img"
      aria-label="${species.name}"
      xmlns="http://www.w3.org/2000/svg"
      ${inlineFilter ? `style="${inlineFilter}"` : ''}
    >
      <defs>${defs}</defs>
      <ellipse class="pet-shadow" cx="60" cy="108" rx="26" ry="5.5" fill="rgba(0,0,0,0.34)" />
      ${aura}
      ${effectLayers.back}
      <g class="pet-actor">
        ${body}
        ${face}
        ${overlay}
        ${glasses}
        ${hat}
      </g>
      ${effectLayers.front}
    </svg>
  `;
}

export function renderEggSvg(eggId, { progress = 0, size = 76, ready = false } = {}) {
  const egg = getEggDef(eggId) || getEggDef('egg_ember');
  const uid = nextId('egg');
  const p = Math.max(0, Math.min(1, Number(progress) || 0));

  const crackMarkup =
    p >= 0.45
      ? `<path d="M44 58 L54 66 L48 76 L62 84" fill="none" stroke="${egg.secondary}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" opacity="${p >= 0.75 ? '0.95' : '0.65'}" />`
      : '';
  const crack2 =
    p >= 0.8 || ready
      ? `<path d="M76 52 L66 64 L74 74" fill="none" stroke="#fffef2" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" />`
      : '';

  return `
    <svg
      class="m3d-egg-svg ${ready ? 'is-ready' : p > 0 ? 'is-incubating' : ''}"
      viewBox="0 0 120 120"
      width="${size}"
      height="${size}"
      aria-hidden="true"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <radialGradient id="${uid}_bg" cx="38%" cy="32%" r="68%">
          <stop offset="0%" stop-color="${egg.secondary}" />
          <stop offset="58%" stop-color="${egg.primary}" />
          <stop offset="100%" stop-color="${egg.shell}" />
        </radialGradient>
      </defs>
      <ellipse cx="60" cy="108" rx="26" ry="6" fill="rgba(0,0,0,0.34)" />
      <g class="egg-actor">
        <path d="M60 16 C82 16 96 50 96 76 C96 96 80 106 60 106 C40 106 24 96 24 76 C24 50 38 16 60 16 Z" fill="url(#${uid}_bg)" stroke="rgba(255,255,255,0.22)" stroke-width="2" />
        <ellipse cx="44" cy="48" rx="7" ry="12" transform="rotate(18 44 48)" fill="#fff" opacity="0.28" />
        <circle cx="72" cy="70" r="8" fill="${egg.secondary}" opacity="0.45" />
        <circle cx="48" cy="84" r="6" fill="${egg.secondary}" opacity="0.35" />
        ${crackMarkup}
        ${crack2}
      </g>
    </svg>
  `;
}

export function renderAccessoryPreviewSvg(accId, size = 44, options = {}) {
  const def = getAccessoryDef(accId);
  if (!def) return '';
  const targetSpecies = options.speciesId || 'llamita';
  if (def.category === 'color') {
    const equipped = { ...(options.equipped || {}), color: def.id };
    return `<div class="acc-color-swatch" style="width:${size}px;height:${size}px;">${renderPetSvg(targetSpecies, { size, mood: 'happy', equipped, hideAura: true, static: true })}</div>`;
  }
  const inner =
    def.category === 'hat'
      ? renderAccessoryHat(def.id)
      : def.category === 'glasses'
        ? renderAccessoryGlasses(def.id, 62)
        : def.category === 'effect'
          ? (() => {
              const eff = renderAccessoryEffectLayers(def.id, true);
              return `${eff.back}${eff.front}`;
            })()
          : '';
  return `
    <svg viewBox="-8 -8 136 136" width="${size}" height="${size}" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" style="overflow:visible;">
      ${inner || renderPetSvg(targetSpecies, { size, equipped: { [def.category]: def.id }, hideAura: true, static: true })}
    </svg>
  `;
}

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
export function renderProfileSlotSvg(size = 52) {
  const uid = nextId('m3dps');
  return `
    <svg class="m3d-profile-slot-svg" viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="${uid}_card" x1="8" y1="12" x2="56" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#34d399" />
          <stop offset="55%" stop-color="#059669" />
          <stop offset="100%" stop-color="#065f46" />
        </linearGradient>
        <linearGradient id="${uid}_shine" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#ffffff" stop-opacity="0.34" />
          <stop offset="100%" stop-color="#ffffff" stop-opacity="0" />
        </linearGradient>
      </defs>
      <rect x="6" y="13" width="52" height="38" rx="9" fill="url(#${uid}_card)" stroke="#a7f3d0" stroke-width="2" />
      <rect x="8" y="15" width="48" height="14" rx="7" fill="url(#${uid}_shine)" />
      <circle cx="22" cy="30" r="6" fill="#ecfdf5" />
      <path d="M13.5 43.5 C13.5 37.5 17.5 35.5 22 35.5 C26.5 35.5 30.5 37.5 30.5 43.5 Z" fill="#ecfdf5" />
      <rect x="35" y="25" width="16" height="4" rx="2" fill="#d1fae5" opacity="0.92" />
      <rect x="35" y="33" width="12" height="3.5" rx="1.75" fill="#a7f3d0" opacity="0.72" />
      <circle cx="51" cy="44" r="9.5" fill="#0f172a" stroke="#6ee7b7" stroke-width="2" />
      <path d="M51 39.5 V48.5 M46.5 44 H55.5" stroke="#6ee7b7" stroke-width="2.6" stroke-linecap="round" />
    </svg>
  `;
}

/**
 * Renders adorable, custom illustrated SVG profile avatars for every item in
 * `PROFILE_AVATAR_ITEMS` (zero unicode emojis).
 */
export function renderProfileAvatarSvg(idOrEmoji, size = 36) {
  const def = getProfileAvatarDef(idOrEmoji);
  const id = def?.id || 'av_smile';
  const uid = nextId('m3dav');
  let defs = '';
  let art = '';

  switch (id) {
    case 'av_smile':
      defs = `
        <radialGradient id="${uid}_bg" cx="36%" cy="28%" r="74%">
          <stop offset="0%" stop-color="#fef9c3" />
          <stop offset="48%" stop-color="#fcd34d" />
          <stop offset="86%" stop-color="#f59e0b" />
          <stop offset="100%" stop-color="#d97706" />
        </radialGradient>
        <radialGradient id="${uid}_bl" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#fb7185" stop-opacity="0.88" />
          <stop offset="100%" stop-color="#fb7185" stop-opacity="0" />
        </radialGradient>
      `;
      art = `
        <ellipse cx="32" cy="56" rx="16" ry="3.5" fill="#0f172a" opacity="0.22" />
        <circle cx="32" cy="32" r="24" fill="url(#${uid}_bg)" stroke="#fffbeb" stroke-width="2.2" />
        <ellipse cx="22.5" cy="18" rx="9" ry="4.4" transform="rotate(-24 22.5 18)" fill="#fff" opacity="0.52" />
        <circle cx="15" cy="24" r="2.2" fill="#fff" opacity="0.45" />
        <ellipse cx="18" cy="37" rx="7" ry="4.5" fill="url(#${uid}_bl)" />
        <ellipse cx="46" cy="37" rx="7" ry="4.5" fill="url(#${uid}_bl)" />
        <path d="M19 29.5 Q23 22 27.5 29.5" fill="none" stroke="#451a03" stroke-width="3.2" stroke-linecap="round" />
        <path d="M36.5 29.5 Q41 22 45 29.5" fill="none" stroke="#451a03" stroke-width="3.2" stroke-linecap="round" />
        <path d="M22.5 36.5 Q32 48.5 41.5 36.5 Z" fill="#fffdf7" stroke="#451a03" stroke-width="2.2" stroke-linejoin="round" />
        <path d="M27.5 41.6 Q32 44.8 36.5 41.6 Q32 47 27.5 41.6 Z" fill="#fb7185" opacity="0.9" />
        <path d="M48 13 l1.3 -3.5 l1.3 3.5 l3.5 1.3 l-3.5 1.3 l-1.3 3.5 l-1.3 -3.5 l-3.5 -1.3 z" fill="#fef08a" stroke="#fff" stroke-width="0.6" />
      `;
      break;

    case 'av_cool':
      defs = `
        <radialGradient id="${uid}_bg" cx="35%" cy="26%" r="74%">
          <stop offset="0%" stop-color="#fef08a" />
          <stop offset="52%" stop-color="#fbbf24" />
          <stop offset="100%" stop-color="#c2410c" />
        </radialGradient>
        <linearGradient id="${uid}_gl" x1="12" y1="22" x2="52" y2="37" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#38bdf8" />
          <stop offset="38%" stop-color="#1e293b" />
          <stop offset="100%" stop-color="#090d16" />
        </linearGradient>
      `;
      art = `
        <ellipse cx="32" cy="56" rx="16" ry="3.5" fill="#0f172a" opacity="0.22" />
        <circle cx="32" cy="32" r="24" fill="url(#${uid}_bg)" stroke="#fef9c3" stroke-width="2.2" />
        <ellipse cx="22" cy="17.5" rx="8.5" ry="3.8" transform="rotate(-22 22 17.5)" fill="#fff" opacity="0.48" />
        <path d="M10.5 26 H53.5" stroke="#0f172a" stroke-width="3" stroke-linecap="round" />
        <path d="M12.5 23.5 H29.5 Q30.5 36 21 36.5 Q11.5 36 12.5 23.5 Z" fill="url(#${uid}_gl)" stroke="#f8fafc" stroke-width="1.5" stroke-linejoin="round" />
        <path d="M34.5 23.5 H51.5 Q52.5 36 43 36.5 Q33.5 36 34.5 23.5 Z" fill="url(#${uid}_gl)" stroke="#f8fafc" stroke-width="1.5" stroke-linejoin="round" />
        <path d="M16 26 L20.5 32.5 M21.5 26 L23.5 29 M38 26 L42.5 32.5 M43.5 26 L45.5 29" stroke="#bae6fd" stroke-width="1.9" stroke-linecap="round" opacity="0.88" />
        <path d="M24.5 42.5 Q34 48 41.5 39" fill="none" stroke="#451a03" stroke-width="2.9" stroke-linecap="round" />
        <path d="M51 11 l1.1 -3 l1.1 3 l3 1.1 l-3 1.1 l-1.1 3 l-1.1 -3 l-3 -1.1 z" fill="#fff" />
      `;
      break;

    case 'av_cat':
      defs = `
        <linearGradient id="${uid}_fur" x1="18" y1="14" x2="46" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#fff7ed" />
          <stop offset="46%" stop-color="#fed7aa" />
          <stop offset="100%" stop-color="#fb923c" />
        </linearGradient>
        <radialGradient id="${uid}_bl" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#fb7185" stop-opacity="0.82" />
          <stop offset="100%" stop-color="#fb7185" stop-opacity="0" />
        </radialGradient>
      `;
      art = `
        <ellipse cx="32" cy="56" rx="17" ry="3.5" fill="#0f172a" opacity="0.2" />
        <path d="M13 31 L9.5 9.5 C15 11.5 23 16 27 21 Z" fill="#fb923c" stroke="#7c2d12" stroke-width="1.8" stroke-linejoin="round" />
        <path d="M51 31 L54.5 9.5 C49 11.5 41 16 37 21 Z" fill="#fb923c" stroke="#7c2d12" stroke-width="1.8" stroke-linejoin="round" />
        <path d="M15 26 L13.5 14.5 L23 20.5 Z" fill="#fda4af" />
        <path d="M49 26 L50.5 14.5 L41 20.5 Z" fill="#fda4af" />
        <ellipse cx="32" cy="36.5" rx="22.5" ry="19" fill="url(#${uid}_fur)" stroke="#9a3412" stroke-width="1.9" />
        <ellipse cx="32" cy="43" rx="12" ry="8.5" fill="#fffaf5" opacity="0.72" />
        <path d="M27.5 18.5 Q28 24 29 25 M32 17.5 V25.5 M36.5 18.5 Q36 24 35 25" stroke="#c2410c" stroke-width="2.4" stroke-linecap="round" opacity="0.58" />
        <ellipse cx="17.5" cy="40.5" rx="6.5" ry="4" fill="url(#${uid}_bl)" />
        <ellipse cx="46.5" cy="40.5" rx="6.5" ry="4" fill="url(#${uid}_bl)" />
        <circle cx="23.5" cy="34" r="4.6" fill="#231208" />
        <circle cx="22" cy="32.2" r="1.9" fill="#fff" />
        <circle cx="25.2" cy="35.6" r="0.9" fill="#fde68a" />
        <circle cx="40.5" cy="34" r="4.6" fill="#231208" />
        <circle cx="39" cy="32.2" r="1.9" fill="#fff" />
        <circle cx="42.2" cy="35.6" r="0.9" fill="#fde68a" />
        <path d="M29.2 39.2 Q32 37.3 34.8 39.2 L32 42.3 Z" fill="#fb7185" />
        <path d="M26.5 44.5 Q29.4 47.6 32 43.2 Q34.6 47.6 37.5 44.5" fill="none" stroke="#431407" stroke-width="2" stroke-linecap="round" />
        <path d="M10.5 37.5 L18 38.5 M10 42.5 L17.8 41.2 M53.5 37.5 L46 38.5 M54 42.5 L46.2 41.2" stroke="#7c2d12" stroke-width="1.5" stroke-linecap="round" opacity="0.55" />
      `;
      break;

    case 'av_fox':
      defs = `
        <linearGradient id="${uid}_fur" x1="32" y1="14" x2="32" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#fdba74" />
          <stop offset="45%" stop-color="#f97316" />
          <stop offset="100%" stop-color="#c2410c" />
        </linearGradient>
        <radialGradient id="${uid}_bl" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#fb7185" stop-opacity="0.72" />
          <stop offset="100%" stop-color="#fb7185" stop-opacity="0" />
        </radialGradient>
      `;
      art = `
        <ellipse cx="32" cy="56" rx="17" ry="3.5" fill="#0f172a" opacity="0.2" />
        <path d="M13 30 L10 7.5 C16 10 23.5 14.5 28 19.5 Z" fill="#f97316" stroke="#431407" stroke-width="1.8" stroke-linejoin="round" />
        <path d="M10 7.5 L18 12.2 L11.8 18 Z" fill="#431407" />
        <path d="M15.2 25 L14.5 15 L23 20.5 Z" fill="#fff7ed" />
        <path d="M51 30 L54 7.5 C48 10 40.5 14.5 36 19.5 Z" fill="#f97316" stroke="#431407" stroke-width="1.8" stroke-linejoin="round" />
        <path d="M54 7.5 L46 12.2 L52.2 18 Z" fill="#431407" />
        <path d="M48.8 25 L49.5 15 L41 20.5 Z" fill="#fff7ed" />
        <path d="M32 17 C45 17 52 25.5 54 34.5 L58.5 39 L51.5 42.5 L53.5 46.5 L42 51 C36 53.5 28 53.5 22 51 L10.5 46.5 L12.5 42.5 L5.5 39 L10 34.5 C12 25.5 19 17 32 17 Z" fill="url(#${uid}_fur)" stroke="#431407" stroke-width="1.8" stroke-linejoin="round" />
        <path d="M5.5 39 L12.5 42.5 L10.5 46.5 L22 51 C28 53.5 36 53.5 42 51 L53.5 46.5 L51.5 42.5 L58.5 39 C49 40 43.5 42.8 38.5 42.8 C35.2 42.8 33.8 38.5 32 38.5 C30.2 38.5 28.8 42.8 25.5 42.8 C20.5 42.8 15 40 5.5 39 Z" fill="#fffaf5" />
        <ellipse cx="23" cy="24.5" rx="7" ry="3.2" transform="rotate(-22 23 24.5)" fill="#fff" opacity="0.34" />
        <ellipse cx="18" cy="40.5" rx="5.5" ry="3.2" fill="url(#${uid}_bl)" />
        <ellipse cx="46" cy="40.5" rx="5.5" ry="3.2" fill="url(#${uid}_bl)" />
        <circle cx="23.5" cy="34" r="4.3" fill="#231208" />
        <circle cx="22.1" cy="32.2" r="1.8" fill="#fff" />
        <circle cx="25" cy="35.4" r="0.85" fill="#fde68a" />
        <circle cx="40.5" cy="34" r="4.3" fill="#231208" />
        <circle cx="39.1" cy="32.2" r="1.8" fill="#fff" />
        <circle cx="42" cy="35.4" r="0.85" fill="#fde68a" />
        <path d="M28.6 39.8 Q32 38 35.4 39.8 Q32 45 28.6 39.8 Z" fill="#231208" />
        <ellipse cx="31" cy="40.1" rx="1.2" ry="0.65" fill="#fff" opacity="0.72" />
        <path d="M28.5 45.8 Q32 48.2 35.5 45.8" fill="none" stroke="#7c2d12" stroke-width="1.6" stroke-linecap="round" />
      `;
      break;

    case 'av_panda':
      defs = `
        <radialGradient id="${uid}_face" cx="40%" cy="30%" r="74%">
          <stop offset="0%" stop-color="#ffffff" />
          <stop offset="72%" stop-color="#f1f5f9" />
          <stop offset="100%" stop-color="#cbd5e1" />
        </radialGradient>
        <radialGradient id="${uid}_bl" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#fb7185" stop-opacity="0.78" />
          <stop offset="100%" stop-color="#fb7185" stop-opacity="0" />
        </radialGradient>
      `;
      art = `
        <ellipse cx="32" cy="56" rx="17" ry="3.5" fill="#0f172a" opacity="0.22" />
        <circle cx="14.5" cy="17" r="9" fill="#1e293b" stroke="#0f172a" stroke-width="1.8" />
        <circle cx="49.5" cy="17" r="9" fill="#1e293b" stroke="#0f172a" stroke-width="1.8" />
        <circle cx="14.5" cy="17" r="4.2" fill="#475569" opacity="0.65" />
        <circle cx="49.5" cy="17" r="4.2" fill="#475569" opacity="0.65" />
        <ellipse cx="32" cy="36" rx="23.5" ry="20" fill="url(#${uid}_face)" stroke="#334155" stroke-width="2" />
        <ellipse cx="22" cy="33.5" rx="7.2" ry="6" transform="rotate(-18 22 33.5)" fill="#1e293b" />
        <ellipse cx="42" cy="33.5" rx="7.2" ry="6" transform="rotate(18 42 33.5)" fill="#1e293b" />
        <circle cx="23.5" cy="33" r="3.4" fill="#0f172a" stroke="#f8fafc" stroke-width="1.1" />
        <circle cx="22.3" cy="31.7" r="1.4" fill="#fff" />
        <circle cx="24.8" cy="34.2" r="0.65" fill="#bae6fd" />
        <circle cx="40.5" cy="33" r="3.4" fill="#0f172a" stroke="#f8fafc" stroke-width="1.1" />
        <circle cx="39.3" cy="31.7" r="1.4" fill="#fff" />
        <circle cx="41.8" cy="34.2" r="0.65" fill="#bae6fd" />
        <ellipse cx="16.5" cy="41.5" rx="5.8" ry="3.4" fill="url(#${uid}_bl)" />
        <ellipse cx="47.5" cy="41.5" rx="5.8" ry="3.4" fill="url(#${uid}_bl)" />
        <path d="M28.2 39.8 Q32 37.8 35.8 39.8 Q32 43.8 28.2 39.8 Z" fill="#0f172a" />
        <ellipse cx="31" cy="40" rx="1.1" ry="0.55" fill="#fff" opacity="0.65" />
        <path d="M27.2 45.2 Q29.7 48 32 44.2 Q34.3 48 36.8 45.2" fill="none" stroke="#1e293b" stroke-width="2" stroke-linecap="round" />
        <path d="M29 19 C32 13 35 13 36.5 18.5 C34.5 17 31.5 17.5 29 19 Z" fill="#4ade80" stroke="#15803d" stroke-width="1" />
      `;
      break;

    case 'av_star':
      defs = `
        <radialGradient id="${uid}_st" cx="42%" cy="32%" r="68%">
          <stop offset="0%" stop-color="#fef9c3" />
          <stop offset="46%" stop-color="#fde047" />
          <stop offset="88%" stop-color="#f59e0b" />
          <stop offset="100%" stop-color="#ea580c" />
        </radialGradient>
        <radialGradient id="${uid}_bl" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#fb7185" stop-opacity="0.82" />
          <stop offset="100%" stop-color="#fb7185" stop-opacity="0" />
        </radialGradient>
      `;
      art = `
        <path d="M32 5 C35 5 38.5 18 40.5 21.5 C44 22.5 57.5 23 58 26 C58.5 29 47 36.5 45.2 38.8 C45 42 49.5 54 46.8 55.8 C44.2 57.5 34.5 48.5 32 48.5 C29.5 48.5 19.8 57.5 17.2 55.8 C14.5 54 19 42 18.8 38.8 C17 36.5 5.5 29 6 26 C6.5 23 20 22.5 23.5 21.5 C25.5 18 29 5 32 5 Z" fill="url(#${uid}_st)" stroke="#fffbeb" stroke-width="2" stroke-linejoin="round" />
        <ellipse cx="27" cy="20" rx="4.5" ry="2.2" transform="rotate(-35 27 20)" fill="#fff" opacity="0.58" />
        <ellipse cx="21" cy="36.5" rx="4.4" ry="2.8" fill="url(#${uid}_bl)" />
        <ellipse cx="43" cy="36.5" rx="4.4" ry="2.8" fill="url(#${uid}_bl)" />
        <circle cx="26" cy="31.5" r="3.6" fill="#451a03" />
        <circle cx="24.8" cy="30" r="1.4" fill="#fff" />
        <circle cx="27.2" cy="32.6" r="0.65" fill="#fef08a" />
        <circle cx="38" cy="31.5" r="3.6" fill="#451a03" />
        <circle cx="36.8" cy="30" r="1.4" fill="#fff" />
        <circle cx="39.2" cy="32.6" r="0.65" fill="#fef08a" />
        <path d="M28.5 37.5 Q32 41.2 35.5 37.5" fill="none" stroke="#451a03" stroke-width="2.1" stroke-linecap="round" />
        <path d="M12 12 l1.3 -3.5 l1.3 3.5 l3.5 1.3 l-3.5 1.3 l-1.3 3.5 l-1.3 -3.5 l-3.5 -1.3 z" fill="#fef08a" />
        <circle cx="53" cy="14" r="2.2" fill="#fff" />
      `;
      break;

    case 'av_art':
      defs = `
        <linearGradient id="${uid}_pal" x1="10" y1="12" x2="54" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#fef3c7" />
          <stop offset="52%" stop-color="#fbbf24" />
          <stop offset="100%" stop-color="#b45309" />
        </linearGradient>
      `;
      art = `
        <ellipse cx="32" cy="56" rx="18" ry="3.4" fill="#0f172a" opacity="0.22" />
        <path d="M32 10 C17 10 7 20 7 33.5 C7 46.5 17.5 54 30 54 C36.5 54 39.5 49.5 38.2 44.5 C37 40.5 40 38 44.5 38 H48.5 C53.5 38 56.5 34 56.5 29 C56.5 18 45.5 10 32 10 Z" fill="url(#${uid}_pal)" stroke="#fffbeb" stroke-width="2" />
        <circle cx="43.5" cy="44.5" r="4.6" fill="#0f172a" stroke="#fef3c7" stroke-width="1.2" opacity="0.72" />
        <circle cx="19.5" cy="27.5" r="5" fill="#fb7185" stroke="#fff" stroke-width="1.4" />
        <circle cx="18" cy="26" r="1.4" fill="#fff" opacity="0.75" />
        <circle cx="28" cy="18.5" r="4.8" fill="#38bdf8" stroke="#fff" stroke-width="1.4" />
        <circle cx="26.5" cy="17" r="1.3" fill="#fff" opacity="0.75" />
        <circle cx="40.5" cy="19.5" r="4.8" fill="#34d399" stroke="#fff" stroke-width="1.4" />
        <circle cx="39" cy="18" r="1.3" fill="#fff" opacity="0.75" />
        <circle cx="47.5" cy="29" r="4.5" fill="#c084fc" stroke="#fff" stroke-width="1.4" />
        <circle cx="46" cy="27.6" r="1.2" fill="#fff" opacity="0.75" />
        <circle cx="20.5" cy="40" r="4.6" fill="#fde047" stroke="#fff" stroke-width="1.4" />
        <ellipse cx="16.5" cy="17" rx="5.5" ry="2.4" transform="rotate(-32 16.5 17)" fill="#fff" opacity="0.45" />
        <g transform="rotate(34 45 19)">
          <rect x="43" y="6" width="4.4" height="22" rx="2" fill="#7c2d12" stroke="#fef3c7" stroke-width="0.9" />
          <rect x="42.5" y="25" width="5.4" height="4.5" rx="1" fill="#e2e8f0" />
          <path d="M42.5 29.5 Q45.2 38 47.9 29.5 Z" fill="#ec4899" />
        </g>
      `;
      break;

    case 'av_rocket':
      defs = `
        <linearGradient id="${uid}_hull" x1="18" y1="8" x2="46" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#ffffff" />
          <stop offset="52%" stop-color="#e2e8f0" />
          <stop offset="100%" stop-color="#94a3b8" />
        </linearGradient>
        <linearGradient id="${uid}_fl" x1="32" y1="42" x2="32" y2="62" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#fef9c3" />
          <stop offset="48%" stop-color="#fb923c" />
          <stop offset="100%" stop-color="#ef4444" />
        </linearGradient>
        <radialGradient id="${uid}_win" cx="38%" cy="32%" r="70%">
          <stop offset="0%" stop-color="#bae6fd" />
          <stop offset="60%" stop-color="#0ea5e9" />
          <stop offset="100%" stop-color="#1e40af" />
        </radialGradient>
      `;
      art = `
        <circle cx="14" cy="14" r="2.2" fill="#fef08a" />
        <path d="M51 14 l1.2 -3 l1.2 3 l3 1.2 l-3 1.2 l-1.2 3 l-1.2 -3 l-3 -1.2 z" fill="#bae6fd" />
        <g transform="rotate(34 32 32)">
          <path d="M25.5 43 Q32 63 38.5 43 Z" fill="url(#${uid}_fl)" />
          <path d="M28.5 43 Q32 54 35.5 43 Z" fill="#fef9c3" />
          <path d="M20.5 33 L10.5 46 L24.5 43.5 Z" fill="#f43f5e" stroke="#881337" stroke-width="1.4" stroke-linejoin="round" />
          <path d="M43.5 33 L53.5 46 L39.5 43.5 Z" fill="#f43f5e" stroke="#881337" stroke-width="1.4" stroke-linejoin="round" />
          <path d="M32 6 C44 16 47 31 42.5 44 H21.5 C17 31 20 16 32 6 Z" fill="url(#${uid}_hull)" stroke="#334155" stroke-width="1.8" stroke-linejoin="round" />
          <path d="M32 6 C37 10.5 40.2 16 41.2 20.5 H22.8 C23.8 16 27 10.5 32 6 Z" fill="#f43f5e" />
          <rect x="21.5" y="38.5" width="21" height="4" rx="2" fill="#fbbf24" />
          <circle cx="32" cy="29" r="7" fill="url(#${uid}_win)" stroke="#f8fafc" stroke-width="2.2" />
          <circle cx="29.6" cy="26.8" r="2.2" fill="#fff" opacity="0.86" />
          <circle cx="34.5" cy="31.5" r="1" fill="#fff" opacity="0.55" />
        </g>
        <circle cx="15" cy="49" r="4" fill="#f8fafc" opacity="0.72" />
        <circle cx="20" cy="53" r="3" fill="#e2e8f0" opacity="0.65" />
      `;
      break;

    case 'av_alien':
      defs = `
        <linearGradient id="${uid}_al" x1="14" y1="14" x2="50" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#e879f9" />
          <stop offset="52%" stop-color="#8b5cf6" />
          <stop offset="100%" stop-color="#4c1d95" />
        </linearGradient>
      `;
      art = `
        <ellipse cx="32" cy="57" rx="16" ry="3" fill="#0f172a" opacity="0.24" />
        <rect x="19" y="10" width="5.5" height="10" rx="2.5" fill="#34d399" stroke="#064e3b" stroke-width="1.2" />
        <rect x="39.5" y="10" width="5.5" height="10" rx="2.5" fill="#34d399" stroke="#064e3b" stroke-width="1.2" />
        <circle cx="21.8" cy="9.5" r="3.6" fill="#6ee7b7" stroke="#ecfdf5" stroke-width="1" />
        <circle cx="42.2" cy="9.5" r="3.6" fill="#6ee7b7" stroke="#ecfdf5" stroke-width="1" />
        <rect x="9.5" y="18" width="45" height="32" rx="11" fill="url(#${uid}_al)" stroke="#f5d0fe" stroke-width="2" />
        <ellipse cx="22" cy="23.5" rx="9" ry="2.8" fill="#fff" opacity="0.28" />
        <rect x="5" y="28.5" width="6.5" height="13" rx="3" fill="#c084fc" stroke="#f5d0fe" stroke-width="1.2" />
        <rect x="52.5" y="28.5" width="6.5" height="13" rx="3" fill="#c084fc" stroke="#f5d0fe" stroke-width="1.2" />
        <rect x="17" y="27.5" width="10.5" height="10.5" rx="3.2" fill="#0f172a" />
        <rect x="36.5" y="27.5" width="10.5" height="10.5" rx="3.2" fill="#0f172a" />
        <rect x="18.6" y="29" width="7.2" height="7.2" rx="2" fill="#34d399" />
        <rect x="38.2" y="29" width="7.2" height="7.2" rx="2" fill="#34d399" />
        <rect x="19.6" y="30" width="3" height="3" rx="0.8" fill="#fff" />
        <rect x="39.2" y="30" width="3" height="3" rx="0.8" fill="#fff" />
        <ellipse cx="15.5" cy="40.5" rx="3.6" ry="1.9" fill="#f9a8d4" opacity="0.72" />
        <ellipse cx="48.5" cy="40.5" rx="3.6" ry="1.9" fill="#f9a8d4" opacity="0.72" />
        <path d="M27 42.5 Q32 46 37 42.5" fill="none" stroke="#fef08a" stroke-width="2.4" stroke-linecap="round" />
        <rect x="21" y="50" width="6.5" height="6.5" rx="2.6" fill="#6d28d9" stroke="#e9d5ff" stroke-width="1.2" />
        <rect x="36.5" y="50" width="6.5" height="6.5" rx="2.6" fill="#6d28d9" stroke="#e9d5ff" stroke-width="1.2" />
      `;
      break;

    case 'av_dragon':
      defs = `
        <linearGradient id="${uid}_dr" x1="16" y1="12" x2="48" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#6ee7b7" />
          <stop offset="52%" stop-color="#10b981" />
          <stop offset="100%" stop-color="#065f46" />
        </linearGradient>
        <radialGradient id="${uid}_bl" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#fb7185" stop-opacity="0.7" />
          <stop offset="100%" stop-color="#fb7185" stop-opacity="0" />
        </radialGradient>
      `;
      art = `
        <ellipse cx="32" cy="56" rx="17" ry="3.5" fill="#0f172a" opacity="0.22" />
        <path d="M18 22 L10.5 7 L26.5 16 Z" fill="#fde047" stroke="#92400e" stroke-width="1.6" stroke-linejoin="round" />
        <path d="M46 22 L53.5 7 L37.5 16 Z" fill="#fde047" stroke="#92400e" stroke-width="1.6" stroke-linejoin="round" />
        <path d="M15 30 C4 24 3 40 15 41 Z" fill="#f43f5e" stroke="#881337" stroke-width="1.4" stroke-linejoin="round" />
        <path d="M49 30 C60 24 61 40 49 41 Z" fill="#f43f5e" stroke="#881337" stroke-width="1.4" stroke-linejoin="round" />
        <rect x="13" y="17" width="38" height="37" rx="17" fill="url(#${uid}_dr)" stroke="#d1fae5" stroke-width="1.9" />
        <path d="M29 18 L32 10 L35 18 Z" fill="#f43f5e" stroke="#881337" stroke-width="1.2" stroke-linejoin="round" />
        <ellipse cx="32" cy="45" rx="13.5" ry="7.8" fill="#fef08a" opacity="0.92" />
        <ellipse cx="18" cy="40" rx="5" ry="3" fill="url(#${uid}_bl)" />
        <ellipse cx="46" cy="40" rx="5" ry="3" fill="url(#${uid}_bl)" />
        <circle cx="24" cy="33.5" r="4.8" fill="#fef08a" stroke="#064e3b" stroke-width="1.4" />
        <ellipse cx="24" cy="33.5" rx="2.1" ry="3.6" fill="#064e3b" />
        <circle cx="22.8" cy="31.8" r="1.4" fill="#fff" />
        <circle cx="40" cy="33.5" r="4.8" fill="#fef08a" stroke="#064e3b" stroke-width="1.4" />
        <ellipse cx="40" cy="33.5" rx="2.1" ry="3.6" fill="#064e3b" />
        <circle cx="38.8" cy="31.8" r="1.4" fill="#fff" />
        <circle cx="27.5" cy="42.5" r="1.8" fill="#065f46" />
        <circle cx="36.5" cy="42.5" r="1.8" fill="#065f46" />
        <path d="M25.5 47.5 Q32 51.5 38.5 47.5" fill="none" stroke="#92400e" stroke-width="2" stroke-linecap="round" />
      `;
      break;

    case 'av_fire':
      defs = `
        <linearGradient id="${uid}_f1" x1="32" y1="57" x2="32" y2="5" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#be123c" />
          <stop offset="46%" stop-color="#f97316" />
          <stop offset="100%" stop-color="#fef08a" />
        </linearGradient>
        <linearGradient id="${uid}_f2" x1="32" y1="54" x2="32" y2="23" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#fb923c" />
          <stop offset="56%" stop-color="#fde047" />
          <stop offset="100%" stop-color="#fffbeb" />
        </linearGradient>
      `;
      art = `
        <circle cx="14" cy="21" r="2.2" fill="#fde047" opacity="0.88" />
        <circle cx="51" cy="18" r="2" fill="#fb923c" opacity="0.9" />
        <ellipse cx="32" cy="57" rx="15" ry="3" fill="#0f172a" opacity="0.2" />
        <path d="M32 5 C39 17 52 24 52.5 39 C53 50.5 44 57 32 57 C20 57 11 50.5 11.5 39 C12 28 19 22 22 15 C23.5 21 26.5 24.5 28.5 25.5 C26.5 17 28 10 32 5 Z" fill="url(#${uid}_f1)" stroke="#fff7ed" stroke-width="1.6" stroke-linejoin="round" />
        <path d="M32 23 C37.5 31 44.5 37 44.5 45.5 C44.5 52 39 55 32 55 C25 55 19.5 52 19.5 45.5 C19.5 37 26.5 31 32 23 Z" fill="url(#${uid}_f2)" />
        <ellipse cx="21" cy="45" rx="3.4" ry="2" fill="#fb7185" opacity="0.72" />
        <ellipse cx="43" cy="45" rx="3.4" ry="2" fill="#fb7185" opacity="0.72" />
        <circle cx="26.5" cy="41.5" r="3.6" fill="#431407" />
        <circle cx="25.3" cy="40" r="1.4" fill="#fff" />
        <circle cx="37.5" cy="41.5" r="3.6" fill="#431407" />
        <circle cx="36.3" cy="40" r="1.4" fill="#fff" />
        <path d="M28.5 46.8 Q32 50.8 35.5 46.8" fill="none" stroke="#431407" stroke-width="2.1" stroke-linecap="round" />
      `;
      break;

    case 'av_unicorn':
      defs = `
        <linearGradient id="${uid}_horn" x1="32" y1="4" x2="32" y2="23" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#fef08a" />
          <stop offset="50%" stop-color="#f472b6" />
          <stop offset="100%" stop-color="#38bdf8" />
        </linearGradient>
        <linearGradient id="${uid}_mane" x1="12" y1="16" x2="50" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#f472b6" />
          <stop offset="48%" stop-color="#a855f7" />
          <stop offset="100%" stop-color="#38bdf8" />
        </linearGradient>
        <radialGradient id="${uid}_bl" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#f472b6" stop-opacity="0.78" />
          <stop offset="100%" stop-color="#f472b6" stop-opacity="0" />
        </radialGradient>
      `;
      art = `
        <ellipse cx="32" cy="57" rx="16" ry="3.2" fill="#0f172a" opacity="0.18" />
        <path d="M32 4 L38 23 H26 Z" fill="url(#${uid}_horn)" stroke="#fff" stroke-width="1.5" stroke-linejoin="round" />
        <path d="M29 14 L35.5 12 M27.5 18.5 L36.5 16.5" stroke="#fff" stroke-width="1.3" stroke-linecap="round" opacity="0.82" />
        <path d="M18 28 L10.5 13 L26.5 21 Z" fill="#fdf2f8" stroke="#f472b6" stroke-width="1.6" stroke-linejoin="round" />
        <path d="M46 28 L53.5 13 L37.5 21 Z" fill="#fdf2f8" stroke="#f472b6" stroke-width="1.6" stroke-linejoin="round" />
        <path d="M17.5 25 L13.5 16.5 L23 21.5 Z" fill="#fbcfe8" />
        <path d="M46.5 25 L50.5 16.5 L41 21.5 Z" fill="#fbcfe8" />
        <ellipse cx="32" cy="39.5" rx="20.5" ry="17.8" fill="#ffffff" stroke="#e9d5ff" stroke-width="2" />
        <path d="M12.5 30 C15 16 28 13.5 36.5 21.5 C44 17 52.5 21.5 51.5 32.5 C46 27 38.5 24.5 32 28 C25 24.5 17 27 12.5 30 Z" fill="url(#${uid}_mane)" stroke="#fff" stroke-width="1.2" />
        <ellipse cx="19.5" cy="43.5" rx="6" ry="3.6" fill="url(#${uid}_bl)" />
        <ellipse cx="44.5" cy="43.5" rx="6" ry="3.6" fill="url(#${uid}_bl)" />
        <path d="M20.5 38 Q24.5 32 28.5 38" fill="none" stroke="#4c1d95" stroke-width="2.6" stroke-linecap="round" />
        <path d="M35.5 38 Q39.5 32 43.5 38" fill="none" stroke="#4c1d95" stroke-width="2.6" stroke-linecap="round" />
        <path d="M28.5 45.5 Q32 49 35.5 45.5" fill="none" stroke="#9333ea" stroke-width="2.1" stroke-linecap="round" />
        <path d="M51 11 l1.1 -3 l1.1 3 l3 1.1 l-3 1.1 l-1.1 3 l-1.1 -3 l-3 -1.1 z" fill="#fef08a" />
      `;
      break;

    case 'av_diamond':
      defs = `
        <linearGradient id="${uid}_dm" x1="12" y1="10" x2="52" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#f0f9ff" />
          <stop offset="45%" stop-color="#38bdf8" />
          <stop offset="100%" stop-color="#7c3aed" />
        </linearGradient>
      `;
      art = `
        <ellipse cx="32" cy="57" rx="14" ry="3" fill="#0f172a" opacity="0.22" />
        <polygon points="17,12 47,12 57,26.5 32,54.5 7,26.5" fill="url(#${uid}_dm)" stroke="#f0f9ff" stroke-width="2" stroke-linejoin="round" />
        <polygon points="17,12 32,26.5 7,26.5" fill="#fff" opacity="0.42" />
        <polygon points="47,12 57,26.5 32,26.5" fill="#38bdf8" opacity="0.48" />
        <polygon points="24,12 40,12 32,26.5" fill="#fff" opacity="0.62" />
        <polygon points="32,26.5 57,26.5 32,54.5" fill="#4f46e5" opacity="0.34" />
        <polygon points="24,26.5 40,26.5 32,54.5" fill="#e0f2fe" opacity="0.28" />
        <circle cx="26.5" cy="31" r="2.7" fill="#1e1b4b" />
        <circle cx="25.6" cy="30" r="1.1" fill="#fff" />
        <circle cx="37.5" cy="31" r="2.7" fill="#1e1b4b" />
        <circle cx="36.6" cy="30" r="1.1" fill="#fff" />
        <path d="M29 35.5 Q32 38 35 35.5" fill="none" stroke="#1e1b4b" stroke-width="1.9" stroke-linecap="round" />
        <path d="M51 11 l1.5 -4.2 l1.5 4.2 l4.2 1.5 l-4.2 1.5 l-1.5 4.2 l-1.5 -4.2 l-4.2 -1.5 z" fill="#ffffff" />
        <circle cx="11" cy="14" r="2" fill="#bae6fd" />
      `;
      break;

    case 'av_crown':
      defs = `
        <linearGradient id="${uid}_cr" x1="12" y1="14" x2="52" y2="52" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#fef9c3" />
          <stop offset="48%" stop-color="#fbbf24" />
          <stop offset="100%" stop-color="#b45309" />
        </linearGradient>
      `;
      art = `
        <ellipse cx="32" cy="56" rx="18" ry="3.2" fill="#0f172a" opacity="0.24" />
        <path d="M10 47 L7.5 20 L21 31.5 L32 12.5 L43 31.5 L56.5 20 L54 47 Z" fill="url(#${uid}_cr)" stroke="#fffbeb" stroke-width="2" stroke-linejoin="round" />
        <path d="M15 44 L13 28 L22 35 L32 19 L42 35 L51 28 L49 44 Z" fill="#fef08a" opacity="0.3" />
        <rect x="10.5" y="45" width="43" height="8" rx="3.5" fill="#92400e" stroke="#fef08a" stroke-width="1.6" />
        <circle cx="7.5" cy="19" r="3.8" fill="#fef08a" stroke="#b45309" stroke-width="1.4" />
        <circle cx="32" cy="11.5" r="4.4" fill="#fef08a" stroke="#b45309" stroke-width="1.4" />
        <circle cx="56.5" cy="19" r="3.8" fill="#fef08a" stroke="#b45309" stroke-width="1.4" />
        <circle cx="32" cy="36.5" r="5" fill="#ef4444" stroke="#fffbeb" stroke-width="1.4" />
        <circle cx="30.6" cy="35" r="1.4" fill="#fecaca" />
        <circle cx="19.5" cy="39.5" r="3.2" fill="#38bdf8" stroke="#fffbeb" stroke-width="1.2" />
        <circle cx="44.5" cy="39.5" r="3.2" fill="#34d399" stroke="#fffbeb" stroke-width="1.2" />
        <path d="M49 9 l1.2 -3.2 l1.2 3.2 l3.2 1.2 l-3.2 1.2 l-1.2 3.2 l-1.2 -3.2 l-3.2 -1.2 z" fill="#fff" />
      `;
      break;

    case 'av_santa':
      defs = `
        <linearGradient id="${uid}_sh" x1="16" y1="6" x2="50" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#f87171" />
          <stop offset="52%" stop-color="#dc2626" />
          <stop offset="100%" stop-color="#991b1b" />
        </linearGradient>
        <radialGradient id="${uid}_bl" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#fb7185" stop-opacity="0.72" />
          <stop offset="100%" stop-color="#fb7185" stop-opacity="0" />
        </radialGradient>
      `;
      art = `
        <ellipse cx="32" cy="57" rx="17" ry="3.2" fill="#0f172a" opacity="0.22" />
        <circle cx="32" cy="36" r="18.5" fill="#fed7aa" stroke="#ea580c" stroke-width="1.6" />
        <path d="M12 37 C12 55 21.5 58.5 32 58.5 C42.5 58.5 52 55 52 37 Q42 42.5 32 41 Q22 42.5 12 37 Z" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.6" />
        <path d="M14 27 C17.5 10 38 5 52.5 15.5 L46 27 Z" fill="url(#${uid}_sh)" stroke="#7f1d1d" stroke-width="1.5" stroke-linejoin="round" />
        <circle cx="53" cy="17.5" r="5.5" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.4" />
        <rect x="11.5" y="22.5" width="41" height="9" rx="4.5" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.4" />
        <ellipse cx="19" cy="37.5" rx="4.8" ry="2.8" fill="url(#${uid}_bl)" />
        <ellipse cx="45" cy="37.5" rx="4.8" ry="2.8" fill="url(#${uid}_bl)" />
        <circle cx="25.5" cy="34" r="3.4" fill="#1e293b" />
        <circle cx="24.4" cy="32.7" r="1.3" fill="#fff" />
        <circle cx="38.5" cy="34" r="3.4" fill="#1e293b" />
        <circle cx="37.4" cy="32.7" r="1.3" fill="#fff" />
        <circle cx="32" cy="38.8" r="3.4" fill="#f87171" stroke="#dc2626" stroke-width="1" />
        <ellipse cx="30.8" cy="37.6" rx="1.1" ry="0.7" fill="#fff" opacity="0.75" />
        <path d="M21 42.5 Q26.5 47.5 32 41.5 Q37.5 47.5 43 42.5" fill="#fff" stroke="#cbd5e1" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
      `;
      break;

    case 'av_snowman':
      defs = `
        <radialGradient id="${uid}_sn" cx="36%" cy="30%" r="74%">
          <stop offset="0%" stop-color="#ffffff" />
          <stop offset="68%" stop-color="#e0f2fe" />
          <stop offset="100%" stop-color="#93c5fd" />
        </radialGradient>
        <radialGradient id="${uid}_bl" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#fb7185" stop-opacity="0.72" />
          <stop offset="100%" stop-color="#fb7185" stop-opacity="0" />
        </radialGradient>
      `;
      art = `
        <ellipse cx="32" cy="57" rx="16" ry="3.2" fill="#0f172a" opacity="0.2" />
        <rect x="17" y="15.5" width="30" height="5" rx="2.5" fill="#1e293b" stroke="#475569" stroke-width="1" />
        <rect x="21.5" y="5" width="21" height="12.5" rx="3" fill="#0f172a" stroke="#475569" stroke-width="1" />
        <rect x="21.5" y="13" width="21" height="3.6" fill="#ef4444" />
        <circle cx="38.5" cy="14.5" r="2.2" fill="#4ade80" />
        <circle cx="41.5" cy="14.5" r="1.6" fill="#ef4444" />
        <circle cx="32" cy="36.5" r="18.5" fill="url(#${uid}_sn)" stroke="#bae6fd" stroke-width="1.9" />
        <path d="M15.5 49.5 C22 45.5 42 45.5 48.5 49.5 L46.5 56.5 H17.5 Z" fill="#dc2626" stroke="#991b1b" stroke-width="1.4" />
        <rect x="37" y="48.5" width="6.8" height="10.5" rx="2.5" fill="#ef4444" stroke="#991b1b" stroke-width="1.2" />
        <ellipse cx="19.5" cy="37.5" rx="4.6" ry="2.8" fill="url(#${uid}_bl)" />
        <ellipse cx="44.5" cy="37.5" rx="4.6" ry="2.8" fill="url(#${uid}_bl)" />
        <circle cx="25" cy="32.5" r="3.4" fill="#0f172a" />
        <circle cx="23.9" cy="31.2" r="1.3" fill="#fff" />
        <circle cx="39" cy="32.5" r="3.4" fill="#0f172a" />
        <circle cx="37.9" cy="31.2" r="1.3" fill="#fff" />
        <polygon points="31.5,34 46.5,38 31.5,40.5" fill="#f97316" stroke="#c2410c" stroke-width="1.1" stroke-linejoin="round" />
        <path d="M24.5 43.2 Q32 47 39.5 43.2" fill="none" stroke="#1e293b" stroke-width="2.1" stroke-linecap="round" stroke-dasharray="1.6 3.5" />
      `;
      break;

    case 'av_tree':
      defs = `
        <linearGradient id="${uid}_tr" x1="32" y1="8" x2="32" y2="50" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#4ade80" />
          <stop offset="52%" stop-color="#16a34a" />
          <stop offset="100%" stop-color="#14532d" />
        </linearGradient>
      `;
      art = `
        <ellipse cx="32" cy="56" rx="15" ry="3" fill="#0f172a" opacity="0.22" />
        <rect x="26.5" y="46" width="11" height="10" rx="2.5" fill="#92400e" stroke="#451a03" stroke-width="1.4" />
        <polygon points="32,21 54.5,48.5 9.5,48.5" fill="url(#${uid}_tr)" stroke="#dcfce7" stroke-width="1.5" stroke-linejoin="round" />
        <polygon points="32,14.5 49,36.5 15,36.5" fill="url(#${uid}_tr)" stroke="#dcfce7" stroke-width="1.5" stroke-linejoin="round" />
        <polygon points="32,8.5 43.5,24.5 20.5,24.5" fill="url(#${uid}_tr)" stroke="#dcfce7" stroke-width="1.5" stroke-linejoin="round" />
        <path d="M32 2 l2.2 4.8 l5.2 0.4 l-3.9 3.4 l1.2 5 l-4.7 -2.7 l-4.7 2.7 l1.2 -5 l-3.9 -3.4 l5.2 -0.4 z" fill="#fef08a" stroke="#ca8a04" stroke-width="1" stroke-linejoin="round" />
        <circle cx="24.5" cy="30.5" r="3.1" fill="#ef4444" stroke="#fff" stroke-width="0.9" />
        <circle cx="38.5" cy="27.5" r="2.9" fill="#38bdf8" stroke="#fff" stroke-width="0.9" />
        <circle cx="21" cy="43" r="3.3" fill="#fde047" stroke="#fff" stroke-width="0.9" />
        <circle cx="33" cy="38.5" r="3" fill="#ec4899" stroke="#fff" stroke-width="0.9" />
        <circle cx="43.5" cy="43.5" r="3.1" fill="#38bdf8" stroke="#fff" stroke-width="0.9" />
        <circle cx="13" cy="18" r="1.8" fill="#fff" opacity="0.85" />
        <circle cx="51" cy="22" r="1.6" fill="#fef08a" opacity="0.88" />
      `;
      break;

    case 'av_gift':
      defs = `
        <linearGradient id="${uid}_gf" x1="12" y1="20" x2="52" y2="55" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#f87171" />
          <stop offset="52%" stop-color="#dc2626" />
          <stop offset="100%" stop-color="#991b1b" />
        </linearGradient>
        <linearGradient id="${uid}_rb" x1="20" y1="8" x2="44" y2="55" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#fef9c3" />
          <stop offset="100%" stop-color="#f59e0b" />
        </linearGradient>
      `;
      art = `
        <ellipse cx="32" cy="57" rx="17" ry="3.2" fill="#0f172a" opacity="0.22" />
        <path d="M32 22 C22.5 8 11 12 15.5 21 C18 25 26 23.5 32 22 Z" fill="url(#${uid}_rb)" stroke="#b45309" stroke-width="1.4" stroke-linejoin="round" />
        <path d="M32 22 C41.5 8 53 12 48.5 21 C46 25 38 23.5 32 22 Z" fill="url(#${uid}_rb)" stroke="#b45309" stroke-width="1.4" stroke-linejoin="round" />
        <rect x="12.5" y="29" width="39" height="26.5" rx="6" fill="url(#${uid}_gf)" stroke="#fecaca" stroke-width="1.6" />
        <rect x="9.5" y="21" width="45" height="10.5" rx="4" fill="#ef4444" stroke="#fecaca" stroke-width="1.6" />
        <rect x="27" y="21" width="10" height="34.5" fill="url(#${uid}_rb)" />
        <rect x="12.5" y="38.5" width="39" height="6.5" fill="url(#${uid}_rb)" opacity="0.94" />
        <circle cx="32" cy="21" r="4.6" fill="#fef08a" stroke="#b45309" stroke-width="1.4" />
        <path d="M51 12 l1.1 -3 l1.1 3 l3 1.1 l-3 1.1 l-1.1 3 l-1.1 -3 l-3 -1.1 z" fill="#fef08a" />
      `;
      break;

    default:
      art = `
        <circle cx="32" cy="32" r="24" fill="#fbbf24" stroke="#fef3c7" stroke-width="2" />
        <circle cx="24" cy="28" r="3.4" fill="#3f2108" />
        <circle cx="22.8" cy="26.8" r="1.2" fill="#fff" />
        <circle cx="40" cy="28" r="3.4" fill="#3f2108" />
        <circle cx="38.8" cy="26.8" r="1.2" fill="#fff" />
        <path d="M24 38 Q32 45 40 38" fill="none" stroke="#3f2108" stroke-width="2.6" stroke-linecap="round" />
      `;
  }

  return `
    <svg class="m3d-avatar-svg is-avatar-${id}" viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
      <defs>${defs}</defs>
      ${art}
    </svg>
  `;
}

/**
 * Renders decorative SVG overlays (snowflakes, aurora waves, twinkling lights,
 * sakura petals, stars, geometric glints) inside profile banners.
 */
export function renderBannerDecorSvg(bannerId) {
  const id = String(bannerId || 'banner_night');
  const snowflake = (cx, cy, r = 5, op = 0.72) => `
    <g transform="translate(${cx} ${cy})" stroke="#f0f9ff" stroke-width="${Math.max(0.9, r * 0.16).toFixed(2)}" stroke-linecap="round" opacity="${op}">
      <line x1="0" y1="${-r}" x2="0" y2="${r}" />
      <line x1="${-r * 0.86}" y1="${-r * 0.5}" x2="${r * 0.86}" y2="${r * 0.5}" />
      <line x1="${-r * 0.86}" y1="${r * 0.5}" x2="${r * 0.86}" y2="${-r * 0.5}" />
      <circle cx="0" cy="0" r="${(r * 0.22).toFixed(2)}" fill="#fff" stroke="none" />
    </g>
  `;
  const sparkle = (cx, cy, r = 4, color = '#fef08a', op = 0.85) => `
    <path d="M${cx} ${cy - r} L${cx + r * 0.26} ${cy - r * 0.26} L${cx + r} ${cy} L${cx + r * 0.26} ${cy + r * 0.26} L${cx} ${cy + r} L${cx - r * 0.26} ${cy + r * 0.26} L${cx - r} ${cy} L${cx - r * 0.26} ${cy - r * 0.26} Z" fill="${color}" opacity="${op}" />
  `;

  let body = '';
  switch (id) {
    case 'banner_xmas_aurora':
      body = `
        <path d="M-10 18 Q48 2 112 22 T230 14 L230 44 Q165 30 96 42 T-10 34 Z" fill="#4ade80" opacity="0.2" />
        <path d="M10 12 Q82 32 146 8 T250 22 L250 40 Q180 24 115 36 T10 28 Z" fill="#fde047" opacity="0.12" />
        <path d="M0 70 L18 48 L36 70 Z M26 70 L46 42 L66 70 Z M184 70 L204 44 L224 70 Z M208 70 L226 50 L244 70 Z" fill="#052e16" opacity="0.48" />
        ${snowflake(28, 20, 6.2, 0.86)}
        ${snowflake(116, 16, 4.6, 0.72)}
        ${snowflake(178, 24, 7.2, 0.84)}
        ${snowflake(212, 48, 4.5, 0.68)}
        ${snowflake(72, 46, 5, 0.66)}
        ${sparkle(148, 18, 4.8, '#fef08a', 0.9)}
        ${sparkle(56, 16, 3.6, '#fff', 0.82)}
        <circle cx="96" cy="34" r="1.6" fill="#fff" opacity="0.72" />
        <circle cx="152" cy="48" r="1.8" fill="#fef08a" opacity="0.75" />
        <circle cx="194" cy="14" r="1.4" fill="#fff" opacity="0.7" />
        <circle cx="42" cy="30" r="1.3" fill="#fff" opacity="0.65" />
      `;
      break;

    case 'banner_xmas_cozy':
      body = `
        <path d="M-8 14 Q45 34 120 12 T248 22" fill="none" stroke="#fef3c7" stroke-width="1.2" opacity="0.48" />
        <circle cx="24" cy="21" r="3.3" fill="#fef08a" opacity="0.92" />
        <circle cx="66" cy="23" r="3.2" fill="#4ade80" opacity="0.88" />
        <circle cx="114" cy="16" r="3.4" fill="#fb7185" opacity="0.92" />
        <circle cx="164" cy="19" r="3.2" fill="#fef08a" opacity="0.92" />
        <circle cx="212" cy="24" r="3.3" fill="#38bdf8" opacity="0.88" />
        <circle cx="44" cy="54" r="9" fill="#fbbf24" opacity="0.16" />
        <circle cx="144" cy="50" r="12" fill="#fb923c" opacity="0.16" />
        <circle cx="204" cy="48" r="8" fill="#fde047" opacity="0.14" />
        ${snowflake(88, 44, 5.8, 0.72)}
        ${snowflake(190, 38, 6.4, 0.78)}
        ${snowflake(26, 48, 4.4, 0.65)}
        ${sparkle(136, 36, 4.2, '#fef08a', 0.85)}
        <g transform="translate(220 56)" opacity="0.82">
          <ellipse cx="-5" cy="0" rx="6" ry="3.2" transform="rotate(-24 -5 0)" fill="#16a34a" />
          <ellipse cx="5" cy="0" rx="6" ry="3.2" transform="rotate(24 5 0)" fill="#15803d" />
          <circle cx="0" cy="-1" r="2.6" fill="#ef4444" />
        </g>
      `;
      break;

    case 'banner_night':
      body = `
        <path d="M204 14 A11 11 0 1 0 218 29 A8.5 8.5 0 1 1 204 14 Z" fill="#fef08a" opacity="0.65" />
        ${sparkle(164, 18, 4, '#fff', 0.78)}
        ${sparkle(72, 22, 3.2, '#bae6fd', 0.68)}
        <circle cx="38" cy="18" r="1.4" fill="#fff" opacity="0.55" />
        <circle cx="122" cy="48" r="1.3" fill="#fde68a" opacity="0.58" />
        <circle cx="184" cy="44" r="1.2" fill="#fff" opacity="0.48" />
      `;
      break;

    case 'banner_sakura':
      body = `
        <g fill="#fce7f3" opacity="0.72">
          <ellipse cx="176" cy="18" rx="5.5" ry="2.8" transform="rotate(-26 176 18)" />
          <ellipse cx="212" cy="34" rx="5" ry="2.6" transform="rotate(22 212 34)" />
          <ellipse cx="142" cy="48" rx="4.5" ry="2.3" transform="rotate(-14 142 48)" />
          <ellipse cx="58" cy="16" rx="4.2" ry="2.2" transform="rotate(34 58 16)" />
          <ellipse cx="26" cy="46" rx="4" ry="2.1" transform="rotate(-38 26 46)" />
        </g>
        ${sparkle(194, 16, 3.8, '#fff', 0.76)}
      `;
      break;

    case 'banner_galaxy':
      body = `
        <ellipse cx="176" cy="34" rx="34" ry="12" transform="rotate(-18 176 34)" fill="none" stroke="#e879f9" stroke-width="2" opacity="0.32" />
        <circle cx="176" cy="34" r="8" fill="#c084fc" opacity="0.35" />
        ${sparkle(42, 18, 3.8, '#fff', 0.78)}
        ${sparkle(128, 16, 4.4, '#fde047', 0.72)}
        ${sparkle(216, 48, 3.6, '#bae6fd', 0.78)}
        <circle cx="92" cy="46" r="1.5" fill="#fff" opacity="0.65" />
        <circle cx="198" cy="14" r="1.4" fill="#fff" opacity="0.62" />
      `;
      break;

    case 'banner_gold':
      body = `
        <path d="M18 0 L68 70 L92 70 L42 0 Z M130 0 L180 70 L198 70 L148 0 Z" fill="#fef08a" opacity="0.14" />
        ${sparkle(194, 18, 5, '#fef9c3', 0.88)}
        ${sparkle(118, 48, 3.8, '#fff', 0.76)}
        ${sparkle(48, 24, 3.4, '#fef08a', 0.72)}
      `;
      break;

    case 'banner_neon':
      body = `
        <path d="M150 70 L206 0 M184 70 L240 0 M116 70 L172 0" stroke="#7dd3fc" stroke-width="1.5" opacity="0.26" />
        <circle cx="204" cy="24" r="16" fill="#38bdf8" opacity="0.18" />
        ${sparkle(196, 20, 4.2, '#e0f2fe', 0.82)}
        ${sparkle(82, 18, 3.2, '#f0abfc', 0.7)}
      `;
      break;

    case 'banner_sunset':
      body = `
        <circle cx="194" cy="36" r="16" fill="#fde68a" opacity="0.34" />
        <circle cx="194" cy="36" r="10" fill="#fff7ed" opacity="0.28" />
        <path d="M126 50 Q144 42 162 50 T216 48 L240 52 L240 70 L120 70 Z" fill="#431407" opacity="0.22" />
      `;
      break;

    case 'banner_mint':
      body = `
        <circle cx="188" cy="22" r="11" fill="#a7f3d0" opacity="0.18" />
        <circle cx="216" cy="48" r="7" fill="#67e8f9" opacity="0.22" />
        <circle cx="136" cy="52" r="5" fill="#fff" opacity="0.16" />
        ${sparkle(164, 18, 3.6, '#ecfdf5', 0.72)}
      `;
      break;

    default:
      return '';
  }

  return `<svg class="m3d-banner-decor" viewBox="0 0 240 70" preserveAspectRatio="xMidYMid slice" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">${body}</svg>`;
}

