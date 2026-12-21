import { getPetSpecies, getEggDef, getChestDef, getAccessoryDef, getRarityMeta } from './catalog.js';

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

function renderBodyMarkup(species, mood, uid, colorPalette = null) {
  const isOff = mood === 'off';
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
          <linearGradient id="${g1}" x1="18" y1="18" x2="102" y2="106" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${isOff ? '#6b7280' : hasColor ? c : '#c7d2f2'}" />
            <stop offset="52%" stop-color="${isOff ? '#4b5563' : hasColor ? s : '#5b78bd'}" />
            <stop offset="100%" stop-color="${isOff ? '#374151' : hasColor ? p : '#745ca3'}" />
          </linearGradient>
          <linearGradient id="${g2}" x1="34" y1="32" x2="86" y2="90" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${c}" />
            <stop offset="55%" stop-color="${p}" />
            <stop offset="100%" stop-color="${isOff ? '#4b5563' : hasColor ? s : '#d97706'}" />
          </linearGradient>
        `,
        body: `
          <g class="pet-legend-icon">
            ${
              isOff
                ? ''
                : `<g transform="rotate(-18 60 62)">
                     <ellipse class="pet-aura-orbit-flow" cx="60" cy="62" rx="48" ry="16" fill="none" stroke="${p}" stroke-width="2" stroke-dasharray="10 7" stroke-linecap="round" opacity="0.72" />
                   </g>`
            }
            <polygon points="60,12 102,36 102,86 60,110 18,86 18,36" fill="${isOff ? '#1b1f27' : '#0f1320'}" stroke="url(#${g1})" stroke-width="4.8" stroke-linejoin="round" />
            <polygon points="60,16 98,38 98,84 60,106 22,84 22,38" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="1.2" stroke-linejoin="round" />
            <polygon points="34,47 60,62 60,92 34,77" fill="url(#${g2})" opacity="0.28" stroke="url(#${g2})" stroke-width="3" stroke-linejoin="round" />
            <polygon points="60,62 86,47 86,77 60,92" fill="url(#${g2})" opacity="0.18" stroke="url(#${g2})" stroke-width="3" stroke-linejoin="round" />
            <polygon points="60,32 86,47 60,62 34,47" fill="url(#${g2})" opacity="0.38" stroke="url(#${g2})" stroke-width="3" stroke-linejoin="round" />
            <rect x="36" y="49" width="48" height="32" rx="14" fill="${isOff ? '#6b7280' : hasColor ? c : '#f5d79b'}" opacity="0.96" />
            <rect x="38" y="51" width="44" height="10" rx="5" fill="#fff" opacity="0.2" />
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
                  isOff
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

function renderAccessoryEffect(effectId) {
  switch (effectId) {
    case 'effect_sparks':
      return `<g class="pet-acc-effect pet-eff-sparks"><path d="M18 32 l2 -5 l2 5 l5 2 l-5 2 l-2 5 l-2 -5 l-5 -2 z" fill="#fde047" /><path d="M100 44 l1.6 -4 l1.6 4 l4 1.6 l-4 1.6 l-1.6 4 l-1.6 -4 l-4 -1.6 z" fill="#fb923c" /><circle cx="24" cy="86" r="2.6" fill="#fef08a" /><circle cx="96" cy="88" r="2.2" fill="#fde68a" /></g>`;
    case 'effect_bubbles':
      return `<g class="pet-acc-effect pet-eff-sparks"><circle cx="20" cy="36" r="6" fill="rgba(125,211,252,0.22)" stroke="#bae6fd" stroke-width="1.6" /><circle cx="98" cy="32" r="4.5" fill="rgba(125,211,252,0.22)" stroke="#bae6fd" stroke-width="1.5" /><circle cx="94" cy="82" r="7" fill="rgba(125,211,252,0.18)" stroke="#7dd3fc" stroke-width="1.6" /></g>`;
    case 'effect_hearts':
      return `<g class="pet-acc-effect pet-eff-hearts" fill="#fb7185"><path d="M18 36 c0 -4 5 -5 6 -1 c1 -4 6 -3 6 1 c0 4 -6 8 -6 8 s-6 -4 -6 -8 z" /><path d="M92 26 c0 -3 4 -4 5 -1 c1 -3 5 -2 5 1 c0 3 -5 6 -5 6 s-5 -3 -5 -6 z" fill="#fda4af" /></g>`;
    case 'effect_leaves':
      return `<g class="pet-acc-effect pet-eff-sparks"><ellipse cx="20" cy="34" rx="7" ry="3.5" transform="rotate(-35 20 34)" fill="#4ade80" /><ellipse cx="98" cy="40" rx="6" ry="3" transform="rotate(28 98 40)" fill="#86efac" /><ellipse cx="26" cy="86" rx="6" ry="3" transform="rotate(18 26 86)" fill="#22c55e" /></g>`;
    case 'effect_lightning':
      return `<g class="pet-acc-effect pet-eff-sparks"><polygon points="24,18 16,38 23,38 18,54 32,32 24,32" fill="#38bdf8" stroke="#e0f2fe" stroke-width="1" /><polygon points="98,28 92,44 98,44 94,58 106,38 99,38" fill="#fde047" stroke="#fef9c3" stroke-width="1" /></g>`;
    case 'effect_orbit': {
      const effOrbId = nextId('efforb');
      return `<g class="pet-acc-effect pet-eff-orbit"><defs><path id="${effOrbId}" d="M14,68 A46,13 0 1,1 106,68 A46,13 0 1,1 14,68" fill="none" /></defs><g transform="rotate(-12 60 68)"><ellipse class="pet-aura-orbit-flow" cx="60" cy="68" rx="46" ry="13" fill="none" stroke="#38bdf8" stroke-width="2" stroke-dasharray="7 7" stroke-linecap="round" opacity="0.78" /><circle r="4.2" fill="#7dd3fc" stroke="#e0f2fe" stroke-width="1"><animateMotion dur="4.6s" repeatCount="indefinite" rotate="0"><mpath href="#${effOrbId}" /></animateMotion></circle></g></g>`;
    }
    case 'effect_snow':
      return `<g class="pet-acc-effect pet-eff-sparks" stroke="#e0f2fe" stroke-width="1.8" stroke-linecap="round"><path d="M22 24 v12 M16 30 h12 M18 26 l8 8 M26 26 l-8 8" /><path d="M98 34 v10 M93 39 h10 M95 36 l6 6 M101 36 l-6 6" /><circle cx="24" cy="86" r="2.2" fill="#e0f2fe" stroke="none" /></g>`;
    case 'effect_runes':
      return `<g class="pet-acc-effect pet-eff-rainbow"><circle cx="60" cy="64" r="46" fill="none" stroke="#c084fc" stroke-width="1.8" stroke-dasharray="6 9" stroke-linecap="round" opacity="0.82" /><polygon points="60,16 102,64 60,112 18,64" fill="none" stroke="#2dd4bf" stroke-width="1.4" opacity="0.48" /></g>`;
    case 'effect_rainbow':
      return `<g class="pet-acc-effect pet-eff-rainbow"><circle cx="60" cy="64" r="46" fill="none" stroke="#f59e0b" stroke-width="2" stroke-dasharray="14 8" stroke-linecap="round" opacity="0.76" /><circle cx="60" cy="64" r="40" fill="none" stroke="#c084fc" stroke-width="1.6" stroke-dasharray="9 11" stroke-linecap="round" opacity="0.65" /></g>`;
    case 'effect_vortex':
      return `<g class="pet-acc-effect pet-eff-vortex"><circle cx="60" cy="64" r="47" fill="none" stroke="#ec4899" stroke-width="2" stroke-dasharray="16 8 5 8" stroke-linecap="round" opacity="0.82" /><circle cx="60" cy="64" r="40" fill="none" stroke="#38bdf8" stroke-width="1.7" stroke-dasharray="10 10" stroke-linecap="round" opacity="0.74" /></g>`;
    case 'effect_xmas_snow':
      return `<g class="pet-acc-effect pet-eff-xmas-snow" stroke="#e0f2fe" stroke-width="1.8" stroke-linecap="round"><path class="pet-snow-flake" d="M18 18 v12 M12 24 h12 M14 20 l8 8 M22 20 l-8 8" /><path class="pet-snow-flake is-2" d="M100 26 v10 M95 31 h10 M97 28 l6 6 M103 28 l-6 6" /><path class="pet-snow-flake is-3" d="M22 76 v10 M17 81 h10 M19 78 l6 6 M25 78 l-6 6" /><circle class="pet-snow-flake is-2" cx="98" cy="78" r="3" fill="#fff" stroke="none" /><circle class="pet-snow-flake" cx="44" cy="14" r="2.2" fill="#bae6fd" stroke="none" /><circle class="pet-snow-flake is-3" cx="78" cy="14" r="2.4" fill="#fff" stroke="none" /><circle class="pet-snow-flake is-2" cx="12" cy="54" r="2.3" fill="#fff" stroke="none" /><circle class="pet-snow-flake" cx="108" cy="54" r="2.1" fill="#bae6fd" stroke="none" /></g>`;
    case 'effect_xmas_lights':
      return `<g class="pet-acc-effect pet-eff-xmas-lights"><path d="M10 34 Q60 12 110 34" fill="none" stroke="#15803d" stroke-width="2.6" stroke-linecap="round" /><path d="M12 88 Q60 112 108 88" fill="none" stroke="#15803d" stroke-width="2.4" stroke-linecap="round" opacity="0.85" /><circle class="pet-xmas-bulb is-r" cx="22" cy="29" r="4.2" fill="#ef4444" /><circle class="pet-xmas-bulb is-y" cx="42" cy="22" r="4.2" fill="#fde047" /><circle class="pet-xmas-bulb is-g" cx="62" cy="20" r="4.2" fill="#22c55e" /><circle class="pet-xmas-bulb is-b" cx="82" cy="23" r="4.2" fill="#38bdf8" /><circle class="pet-xmas-bulb is-r" cx="100" cy="30" r="4.2" fill="#f472b6" /><circle class="pet-xmas-bulb is-y" cx="24" cy="94" r="3.8" fill="#fde047" /><circle class="pet-xmas-bulb is-b" cx="46" cy="100" r="3.8" fill="#38bdf8" /><circle class="pet-xmas-bulb is-r" cx="74" cy="100" r="3.8" fill="#ef4444" /><circle class="pet-xmas-bulb is-g" cx="96" cy="94" r="3.8" fill="#22c55e" /></g>`;
    default:
      return '';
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

  const { defs, body, faceY } = renderBodyMarkup(species, mood, uid, colorPalette);
  const face = renderFaceMarkup(mood, 60, faceY, species.id === 'made3d_icon');
  const hat = equipped.hat ? renderAccessoryHat(equipped.hat) : '';
  const glasses = equipped.glasses ? renderAccessoryGlasses(equipped.glasses, faceY) : '';
  const effect = equipped.effect ? renderAccessoryEffect(equipped.effect) : '';
  const rar = getRarityMeta(species.rarity);
  const aura = options.hideAura ? '' : renderRarityAura(rar.id, mood);

  const inlineFilter = mood === 'off' ? 'filter:grayscale(0.78) brightness(0.78);' : '';

  return `
    <svg
      class="m3d-pet-svg is-mood-${mood} is-rarity-${rar.id} is-species-${species.id}"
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
      ${effect}
      <g class="pet-actor">
        ${body}
        ${face}
        ${glasses}
        ${hat}
      </g>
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
    return `<div class="acc-color-swatch" style="width:${size}px;height:${size}px;">${renderPetSvg(targetSpecies, { size, mood: 'happy', equipped, hideAura: true })}</div>`;
  }
  const inner =
    def.category === 'hat'
      ? renderAccessoryHat(def.id)
      : def.category === 'glasses'
        ? renderAccessoryGlasses(def.id, 62)
        : def.category === 'effect'
          ? renderAccessoryEffect(def.id)
          : '';
  return `
    <svg viewBox="-8 -8 136 136" width="${size}" height="${size}" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" style="overflow:visible;">
      ${inner || renderPetSvg(targetSpecies, { size, equipped: { [def.category]: def.id }, hideAura: true })}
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
