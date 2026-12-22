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
    case 'llamita': {
      const fBase = isOff ? '#3d424d' : hasColor ? p : '#b91c00';
      return {
        faceY: 74,
        defs: `
          <linearGradient id="${g1}" x1="60" y1="108" x2="60" y2="10" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${fBase}" />
            <stop offset="45%" stop-color="${p}" />
            <stop offset="100%" stop-color="${s}" />
          </linearGradient>
          <linearGradient id="${g2}" x1="60" y1="104" x2="60" y2="34" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${p}" />
            <stop offset="52%" stop-color="${s}" />
            <stop offset="100%" stop-color="${c}" />
          </linearGradient>
        `,
        body: `
          <g class="pet-flame-body">
            <ellipse cx="60" cy="100" rx="28" ry="8" fill="${s}" opacity="${isOff ? '0.08' : '0.24'}" />
            <path class="pet-flame-outer" d="M60 11 C68 26 78 35 84 44 C85 37 87 34 89 36 C93 46 96 56 95 69 C94 92 81 106 60 107 C39 106 25 92 25 69 C25 54 31 44 37 35 C38 41 42 44 45 45 C42 35 45 25 51 19 C52 27 55 31 56 32 C55 23 57 16 60 11 Z" fill="url(#${g1})" stroke="${fBase}" stroke-width="1.4" stroke-linejoin="round" />
            <path class="pet-flame-inner" d="M61 36 C68 50 82 61 83 78 C84 96 73 103 60 104 C47 103 36 95 38 77 C40 61 52 49 61 36 Z" fill="url(#${g2})" />
            <ellipse cx="60" cy="86" rx="14" ry="12" fill="${c}" opacity="${isOff ? '0.22' : '0.52'}" />
            <ellipse cx="47" cy="63" rx="5" ry="9.5" transform="rotate(18 47 63)" fill="#fff" opacity="0.28" />
            <circle cx="43" cy="79" r="2.2" fill="#fff" opacity="0.24" />
            ${isOff ? `<path class="pet-smoke" d="M56 26 Q48 16 58 8 Q66 2 58 -6" fill="none" stroke="rgba(180,190,210,0.55)" stroke-width="3" stroke-linecap="round" />` : `<circle class="pet-aura-mote" cx="27" cy="36" r="2.8" fill="${s}" /><circle class="pet-aura-mote is-delay" cx="93" cy="30" r="2.4" fill="${c}" /><path class="pet-aura-mote" d="M84 17 l1.2 -3 l1.2 3 l3 1.2 l-3 1.2 l-1.2 3 l-1.2 -3 l-3 -1.2 z" fill="${s}" opacity="0.88" />`}
          </g>
        `,
      };
    }

    case 'cubito': {
      const dark = isOff ? '#334155' : hasColor ? p : '#334155';
      const panel = isOff ? '#94a3b8' : hasColor ? c : '#f1f5f9';
      return {
        faceY: 72,
        defs: `
          <linearGradient id="${g1}" x1="24" y1="36" x2="96" y2="104" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${s}" />
            <stop offset="55%" stop-color="${p}" />
            <stop offset="100%" stop-color="${dark}" />
          </linearGradient>
          <linearGradient id="${g2}" x1="60" y1="22" x2="60" y2="46" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${c}" />
            <stop offset="100%" stop-color="${s}" />
          </linearGradient>
        `,
        body: `
          <line x1="60" y1="29" x2="60" y2="16" stroke="${s}" stroke-width="3.2" stroke-linecap="round" />
          <circle cx="60" cy="14" r="4.5" fill="${isOff ? '#64748b' : '#38bdf8'}" stroke="${dark}" stroke-width="1.3" />
          <circle cx="58.6" cy="12.6" r="1.4" fill="#fff" opacity="0.85" />
          <rect x="33" y="95" width="16" height="9" rx="4.5" fill="${dark}" stroke="${c}" stroke-width="1.2" />
          <rect x="71" y="95" width="16" height="9" rx="4.5" fill="${dark}" stroke="${c}" stroke-width="1.2" />
          <path d="M26 43 L38 28 Q41 25 46 25 H74 Q79 25 82 28 L94 43 Z" fill="url(#${g2})" stroke="${dark}" stroke-width="1.8" stroke-linejoin="round" />
          <path d="M38 35 H82" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity="0.45" />
          <rect x="24" y="41" width="72" height="58" rx="15" fill="url(#${g1})" stroke="${dark}" stroke-width="2" />
          <rect x="30" y="46" width="60" height="8" rx="4" fill="#fff" opacity="0.22" />
          <rect x="34" y="53" width="52" height="36" rx="12" fill="${panel}" opacity="0.92" stroke="${p}" stroke-width="1.4" />
          <line x1="34" y1="45" x2="34" y2="45" stroke="#fff" stroke-width="3" stroke-linecap="round" />
          <circle cx="31" cy="48" r="2.1" fill="${c}" opacity="0.88" />
          <circle cx="89" cy="48" r="2.1" fill="${c}" opacity="0.88" />
          <circle cx="31" cy="92" r="2.1" fill="${c}" opacity="0.72" />
          <circle cx="89" cy="92" r="2.1" fill="${c}" opacity="0.72" />
          <circle cx="20" cy="68" r="3.4" fill="${isOff ? '#64748b' : '#f43f5e'}" stroke="${dark}" stroke-width="1.1" />
          <circle cx="100" cy="68" r="3.4" fill="${isOff ? '#64748b' : '#34d399'}" stroke="${dark}" stroke-width="1.1" />
        `,
      };
    }

    case 'chispa': {
      const dark = isOff ? '#3d424d' : hasColor ? p : '#9a3412';
      return {
        faceY: 71,
        defs: `
          <radialGradient id="${g1}" cx="46%" cy="38%" r="64%">
            <stop offset="0%" stop-color="${c}" />
            <stop offset="52%" stop-color="${s}" />
            <stop offset="100%" stop-color="${p}" />
          </radialGradient>
        `,
        body: `
          <ellipse cx="44" cy="101" rx="7" ry="4" fill="${dark}" />
          <ellipse cx="76" cy="101" rx="7" ry="4" fill="${dark}" />
          <path d="M27 72 Q15 65 20 55 Q27 60 32 66 Z" fill="${p}" stroke="${dark}" stroke-width="1.2" stroke-linejoin="round" />
          <path d="M93 72 Q105 65 100 55 Q93 60 88 66 Z" fill="${p}" stroke="${dark}" stroke-width="1.2" stroke-linejoin="round" />
          <path class="pet-flame-outer" d="M60 12 Q67 27 76 34 Q82 28 84 34 Q86 44 96 52 Q87 62 92 75 Q85 83 84 94 Q72 95 60 103 Q48 95 36 94 Q35 83 28 75 Q33 62 24 52 Q34 44 36 34 Q38 28 44 34 Q53 27 60 12 Z" fill="url(#${g1})" stroke="${dark}" stroke-width="1.8" stroke-linejoin="round" />
          <ellipse cx="60" cy="73" rx="22" ry="19" fill="${c}" opacity="0.62" />
          <ellipse cx="48" cy="54" rx="6" ry="3.2" transform="rotate(-24 48 54)" fill="#fff" opacity="0.52" />
          ${isOff ? '' : `<circle class="pet-aura-mote" cx="24" cy="28" r="2.6" fill="${s}" /><circle class="pet-aura-mote is-delay" cx="96" cy="26" r="2.4" fill="${c}" /><path d="M88 14 l1.4 -3.4 l1.4 3.4 l3.4 1.4 l-3.4 1.4 l-1.4 3.4 l-1.4 -3.4 l-3.4 -1.4 z" fill="${s}" />`}
        `,
      };
    }

    case 'guijarro': {
      const dark = isOff ? '#374151' : hasColor ? p : '#44403c';
      const moss = isOff ? '#64748b' : '#4ade80';
      const mossDark = isOff ? '#475569' : '#15803d';
      return {
        faceY: 73,
        defs: `
          <linearGradient id="${g1}" x1="28" y1="34" x2="92" y2="104" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${c}" />
            <stop offset="48%" stop-color="${s}" />
            <stop offset="100%" stop-color="${p}" />
          </linearGradient>
        `,
        body: `
          <ellipse cx="42" cy="102" rx="8.5" ry="4.5" fill="${dark}" />
          <ellipse cx="78" cy="102" rx="8.5" ry="4.5" fill="${dark}" />
          <path d="M22 79 C21 51 39 36 60 36 C81 36 99 51 98 79 C97 96 84 103 60 103 C36 103 23 96 22 79 Z" fill="url(#${g1})" stroke="${dark}" stroke-width="2" />
          <path d="M27 65 C30 46 44 37 60 37 C72 37 82 42 88 51 C76 47 64 46 52 50 C40 54 32 59 27 65 Z" fill="#fff" opacity="0.26" />
          <path d="M28 54 C33 43 44 38 56 38 C53 45 45 50 37 52 C33 53 30 53 28 54 Z" fill="${moss}" stroke="${mossDark}" stroke-width="1.2" opacity="0.92" />
          <circle cx="82" cy="83" r="3.4" fill="${dark}" opacity="0.24" />
          <circle cx="76" cy="91" r="2" fill="${dark}" opacity="0.22" />
          <circle cx="36" cy="88" r="2.6" fill="${dark}" opacity="0.22" />
          <g transform="translate(60, 32)">
            <path d="M0 6 V-4" stroke="${mossDark}" stroke-width="2.4" stroke-linecap="round" />
            <ellipse cx="-8" cy="2" rx="7.5" ry="4" transform="rotate(-22 -8 2)" fill="${moss}" stroke="${mossDark}" stroke-width="1.2" />
            <ellipse cx="8" cy="1" rx="7" ry="3.8" transform="rotate(20 8 1)" fill="${isOff ? '#94a3b8' : '#86efac'}" stroke="${mossDark}" stroke-width="1.2" />
            <circle cx="-3.5" cy="-6" r="3.2" fill="${isOff ? '#cbd5e1' : '#f9a8d4'}" />
            <circle cx="3.5" cy="-6" r="3.2" fill="${isOff ? '#cbd5e1' : '#f9a8d4'}" />
            <circle cx="0" cy="-9.5" r="3.2" fill="${isOff ? '#e2e8f0' : '#fbcfe8'}" />
            <circle cx="0" cy="-5.8" r="2.4" fill="${isOff ? '#94a3b8' : '#fde047'}" />
          </g>
        `,
      };
    }

    case 'brotesito': {
      const dark = isOff ? '#374151' : hasColor ? p : '#365314';
      const leaf1 = isOff ? '#64748b' : '#4ade80';
      const leaf2 = isOff ? '#94a3b8' : '#a3e635';
      return {
        faceY: 71,
        defs: `
          <radialGradient id="${g1}" cx="38%" cy="32%" r="68%">
            <stop offset="0%" stop-color="${c}" />
            <stop offset="52%" stop-color="${s}" />
            <stop offset="100%" stop-color="${p}" />
          </radialGradient>
        `,
        body: `
          <path d="M60 40 C60 28 58 23 56 19" fill="none" stroke="${dark}" stroke-width="4" stroke-linecap="round" />
          <path d="M58 26 C44 12 30 16 32 26 C35 34 49 32 58 26 Z" fill="${leaf1}" stroke="${dark}" stroke-width="1.5" stroke-linejoin="round" />
          <path d="M38 23 Q47 22 54 25" fill="none" stroke="${c}" stroke-width="1.2" stroke-linecap="round" opacity="0.65" />
          <path d="M59 24 C73 10 88 15 86 25 C83 33 68 31 59 24 Z" fill="${leaf2}" stroke="${dark}" stroke-width="1.5" stroke-linejoin="round" />
          <path d="M80 22 Q71 21 63 23" fill="none" stroke="#fff" stroke-width="1.2" stroke-linecap="round" opacity="0.65" />
          <path d="M29 74 Q19 67 21 59 Q28 62 32 69 Z" fill="${leaf1}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" />
          <path d="M91 74 Q101 67 99 59 Q92 62 88 69 Z" fill="${leaf1}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" />
          <ellipse cx="44" cy="100" rx="8" ry="4.5" fill="${isOff ? '#525866' : '#78350f'}" />
          <ellipse cx="76" cy="100" rx="8" ry="4.5" fill="${isOff ? '#525866' : '#78350f'}" />
          <path d="M35 83 H85 L79 103 H41 Z" fill="${isOff ? '#64748b' : '#c2410c'}" stroke="${isOff ? '#334155' : '#7c2d12'}" stroke-width="1.7" stroke-linejoin="round" />
          <rect x="31" y="79" width="58" height="8" rx="4" fill="${isOff ? '#94a3b8' : '#ea580c'}" stroke="${isOff ? '#334155' : '#7c2d12'}" stroke-width="1.6" />
          <circle cx="60" cy="64" r="27" fill="url(#${g1})" stroke="${dark}" stroke-width="1.8" />
          <ellipse cx="48" cy="49" rx="8.5" ry="4.2" transform="rotate(-24 48 49)" fill="#fff" opacity="0.38" />
          ${isOff ? '' : `<circle cx="91" cy="36" r="2.2" fill="#d9f99d" opacity="0.9" /><circle cx="24" cy="42" r="1.9" fill="#bbf7d0" opacity="0.85" />`}
        `,
      };
    }

    case 'pingui': {
      const dark = isOff ? '#1f2937' : hasColor ? p : '#1e293b';
      const beak = isOff ? '#94a3b8' : '#f59e0b';
      const beakEdge = isOff ? '#475569' : '#b45309';
      return {
        faceY: 61,
        defs: `
          <linearGradient id="${g1}" x1="60" y1="22" x2="60" y2="104" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${s}" />
            <stop offset="68%" stop-color="${p}" />
            <stop offset="100%" stop-color="${dark}" />
          </linearGradient>
        `,
        body: `
          <ellipse cx="44" cy="101" rx="10" ry="5" fill="${beak}" stroke="${beakEdge}" stroke-width="1.4" />
          <ellipse cx="76" cy="101" rx="10" ry="5" fill="${beak}" stroke="${beakEdge}" stroke-width="1.4" />
          <path d="M29 63 C16 68 14 84 25 91 C32 85 34 74 34 67 Z" fill="${p}" stroke="${dark}" stroke-width="1.6" stroke-linejoin="round" />
          <path d="M91 63 C104 68 106 84 95 91 C88 85 86 74 86 67 Z" fill="${p}" stroke="${dark}" stroke-width="1.6" stroke-linejoin="round" />
          <path d="M53 31 Q57 18 62 27 Q66 20 69 31 Z" fill="${p}" stroke="${dark}" stroke-width="1.4" stroke-linejoin="round" />
          <ellipse cx="60" cy="66" rx="31" ry="36" fill="url(#${g1})" stroke="${dark}" stroke-width="1.9" />
          <path d="M60 44 C49 38 36 46 37 64 C37 85 46 99 60 100 C74 99 83 85 83 64 C84 46 71 38 60 44 Z" fill="${c}" />
          <ellipse cx="46" cy="39" rx="7.5" ry="3.8" transform="rotate(-24 46 39)" fill="#fff" opacity="0.28" />
          <path d="M35 79 Q60 89 85 79 Q87 84 82 87 Q60 94 38 87 Q33 84 35 79 Z" fill="${isOff ? '#64748b' : '#38bdf8'}" stroke="${isOff ? '#334155' : '#0369a1'}" stroke-width="1.3" stroke-linejoin="round" />
          <path d="M72 82 L79 97 L70 98 L65 84 Z" fill="${isOff ? '#475569' : '#0284c7'}" stroke="${isOff ? '#334155' : '#075985'}" stroke-width="1.2" stroke-linejoin="round" />
        `,
        overlay: `
          <path d="M53.5 66 Q60 62 66.5 66 Q60 73.5 53.5 66 Z" fill="${beak}" stroke="${beakEdge}" stroke-width="1.3" stroke-linejoin="round" />
          <ellipse cx="58" cy="65.6" rx="2" ry="0.9" fill="#fef3c7" opacity="0.72" />
        `,
      };
    }

    case 'slime_azul': {
      const dark = isOff ? '#334155' : hasColor ? p : '#1d4ed8';
      return {
        faceY: 73,
        defs: `
          <radialGradient id="${g1}" cx="38%" cy="30%" r="72%">
            <stop offset="0%" stop-color="${c}" />
            <stop offset="44%" stop-color="${s}" />
            <stop offset="100%" stop-color="${p}" />
          </radialGradient>
        `,
        body: `
          <ellipse cx="60" cy="102" rx="40" ry="6.5" fill="${p}" opacity="0.34" />
          <path d="M18 85 C18 47 37 31 60 31 C83 31 102 47 102 85 C103 97 93 103 83 101 Q72 106 60 101 Q48 106 37 101 C27 103 17 97 18 85 Z" fill="url(#${g1})" stroke="${dark}" stroke-width="1.9" />
          <path d="M27 89 C38 98 82 98 93 89 C90 96 76 101 60 100 C44 101 30 96 27 89 Z" fill="#fff" opacity="0.22" />
          <ellipse cx="42" cy="50" rx="11.5" ry="5.5" transform="rotate(-24 42 50)" fill="#fff" opacity="0.54" />
          <circle cx="32" cy="63" r="3" fill="#fff" opacity="0.44" />
          <circle cx="85" cy="84" r="5" fill="${c}" opacity="0.36" stroke="#fff" stroke-width="0.9" stroke-opacity="0.48" />
          <circle cx="78" cy="93" r="2.8" fill="#fff" opacity="0.34" />
          <circle cx="33" cy="88" r="2.4" fill="#fff" opacity="0.28" />
          ${isOff ? '' : `<circle class="pet-aura-mote" cx="22" cy="36" r="4.2" fill="${s}" opacity="0.82" stroke="#fff" stroke-width="1" stroke-opacity="0.55" /><circle class="pet-aura-mote is-delay" cx="98" cy="44" r="3.2" fill="${c}" opacity="0.86" />`}
        `,
      };
    }

    case 'gatito_box': {
      const catDark = isOff ? '#373c46' : hasColor ? p : '#7c2d12';
      const catFur = isOff ? '#646b78' : hasColor ? s : '#fdba74';
      const catDeep = isOff ? '#4a505c' : hasColor ? p : '#ea580c';
      const catCream = isOff ? '#cbd5e1' : hasColor ? c : '#fff7ed';
      const innerEar = isOff ? '#94a3b8' : '#fda4af';
      const collarCol = isOff ? '#64748b' : '#0ea5e9';
      const gTail = `${uid}_cat_tail`;
      return {
        faceY: 66,
        defs: `
          <linearGradient id="${g1}" x1="60" y1="28" x2="60" y2="96" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${catFur}" />
            <stop offset="58%" stop-color="${p}" />
            <stop offset="100%" stop-color="${catDeep}" />
          </linearGradient>
          <linearGradient id="${g2}" x1="60" y1="62" x2="60" y2="105" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${catCream}" />
            <stop offset="100%" stop-color="${isOff ? '#9aa2b0' : '#ffedd5'}" />
          </linearGradient>
          <linearGradient id="${gTail}" x1="78" y1="92" x2="112" y2="38" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${catDeep}" />
            <stop offset="55%" stop-color="${catFur}" />
            <stop offset="100%" stop-color="${catCream}" />
          </linearGradient>
        `,
        body: `
          <g class="pet-cat">
            <g class="pet-cat-tail">
              <path d="M77 91 C97 95 113 79 110 56 C109 47 103 42 98 46 C94 49 95 56 97 64 C98 73 91 81 74 82 Z" fill="url(#${gTail})" stroke="${catDark}" stroke-width="1.4" stroke-linejoin="round" />
              <path d="M97 60 Q103 57 109 61 M96 71 Q102 69 107 74" fill="none" stroke="${catDark}" stroke-width="2.1" stroke-linecap="round" opacity="0.46" />
              <path d="M98 46 C103 42 109 47 110 56 C105 56 101 53 96 54 C95 50 96 47 98 46 Z" fill="${catCream}" />
            </g>

            <path d="M30 56 C23 41 21 23 26 17 C33 15 45 25 52 38 Z" fill="url(#${g1})" stroke="${catDark}" stroke-width="1.4" stroke-linejoin="round" />
            <path d="M32 49 C29 38 29 30 32 27 C36 29 42 35 46 41 Z" fill="${innerEar}" opacity="0.92" />
            <path d="M32 46 Q36 42 35 37 Q40 40 42 44 Z" fill="${catCream}" opacity="0.58" />

            <path d="M90 56 C97 41 99 23 94 17 C87 15 75 25 68 38 Z" fill="url(#${g1})" stroke="${catDark}" stroke-width="1.4" stroke-linejoin="round" />
            <path d="M88 49 C91 38 91 30 88 27 C84 29 78 35 74 41 Z" fill="${innerEar}" opacity="0.92" />
            <path d="M88 46 Q84 42 85 37 Q80 40 78 44 Z" fill="${catCream}" opacity="0.58" />

            <path d="M36 96 C36 85 45 78 60 78 C75 78 84 85 84 96 C84 103 74 105 60 105 C46 105 36 103 36 96 Z" fill="${catDeep}" stroke="${catDark}" stroke-width="1.3" />
            <ellipse cx="60" cy="96" rx="14.5" ry="8.5" fill="${catCream}" opacity="0.95" />
            <ellipse cx="44" cy="101.5" rx="7.5" ry="4.4" fill="${catCream}" stroke="${catDark}" stroke-width="1.3" />
            <ellipse cx="76" cy="101.5" rx="7.5" ry="4.4" fill="${catCream}" stroke="${catDark}" stroke-width="1.3" />
            <path d="M41.5 101.5 V103.5 M46.5 101.5 V103.5 M73.5 101.5 V103.5 M78.5 101.5 V103.5" stroke="${catDark}" stroke-width="1" stroke-linecap="round" opacity="0.5" />

            <path d="M40 82 Q60 91 80 82" fill="none" stroke="${collarCol}" stroke-width="4.5" stroke-linecap="round" />
            <circle cx="60" cy="87.5" r="4.4" fill="${isOff ? '#94a3b8' : '#fbbf24'}" stroke="${isOff ? '#334155' : '#92400e'}" stroke-width="1.2" />
            <circle cx="60" cy="88.8" r="1.1" fill="#78350f" />

            <path d="M60 32 C78 32 90 42 93 56 C99 63 99 72 92 78 C84 88 72 93 60 93 C48 93 36 88 28 78 C21 72 21 63 27 56 C30 42 42 32 60 32 Z" fill="url(#${g1})" stroke="${catDark}" stroke-width="1.4" stroke-linejoin="round" />

            <path d="M53 34 L57 27 L61 33 L65 28 L67 34 Z" fill="${catFur}" stroke="${catDark}" stroke-width="1" stroke-linejoin="round" />
            <path d="M51 37 Q52 44 54 47 M60 35 V48 M69 37 Q68 44 66 47" stroke="${catDark}" stroke-width="2.5" stroke-linecap="round" opacity="0.48" />
            <ellipse cx="45" cy="47" rx="8.5" ry="4.2" transform="rotate(-22 45 47)" fill="#fff" opacity="0.26" />

            <path d="M27 69 C36 69 44 74 50 74 C55 74 57 69 60 69 C63 69 65 74 70 74 C76 74 84 69 93 69 C92 78 82 90 60 91 C38 90 28 78 27 69 Z" fill="url(#${g2})" opacity="0.96" />

            <path d="M18 67 L32 69 M17 73 L31 73 M102 67 L88 69 M103 73 L89 73" stroke="${catDark}" stroke-width="1.5" stroke-linecap="round" opacity="0.62" />
          </g>
        `,
        overlay: `
          <path d="M56.2 70.4 Q60 68.5 63.8 70.4 Q60 74.8 56.2 70.4 Z" fill="${innerEar}" stroke="${catDark}" stroke-width="0.9" stroke-linejoin="round" />
          <ellipse cx="59" cy="70.3" rx="1.2" ry="0.6" fill="#fff" opacity="0.72" />
        `,
      };
    }

    // ── UNCOMMON ───────────────────────────────────────────────────────────
    case 'esferin': {
      const dark = isOff ? '#373c46' : hasColor ? p : '#1e3a5f';
      return {
        faceY: 66,
        defs: `
          <radialGradient id="${g1}" cx="35%" cy="28%" r="74%">
            <stop offset="0%" stop-color="${c}" />
            <stop offset="46%" stop-color="${s}" />
            <stop offset="100%" stop-color="${p}" />
          </radialGradient>
          <linearGradient id="${g2}" x1="16" y1="66" x2="104" y2="66" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${c}" stop-opacity="0.2" />
            <stop offset="50%" stop-color="#fff" stop-opacity="0.9" />
            <stop offset="100%" stop-color="${s}" stop-opacity="0.25" />
          </linearGradient>
        `,
        body: `
          <g class="pet-sphere">
            ${
              isOff
                ? ''
                : `<g transform="rotate(-16 60 66)">
                     <path d="M16 66 A44 12 0 0 1 104 66" fill="none" stroke="url(#${g2})" stroke-width="2.4" stroke-linecap="round" opacity="0.6" />
                   </g>`
            }
            <!-- Cute little rounded clay feet / stabilizers -->
            <ellipse cx="45" cy="99" rx="7.5" ry="4.5" fill="${p}" stroke="${dark}" stroke-width="1.4" />
            <ellipse cx="75" cy="99" rx="7.5" ry="4.5" fill="${p}" stroke="${dark}" stroke-width="1.4" />
            <!-- Soft floating side gizmo nubs -->
            <circle cx="19" cy="64" r="4.5" fill="${c}" stroke="${dark}" stroke-width="1.3" />
            <circle cx="101" cy="68" r="3.8" fill="${s}" stroke="${dark}" stroke-width="1.3" />
            <!-- Main sculpted sphere body -->
            <circle cx="60" cy="65" r="35" fill="url(#${g1})" stroke="${dark}" stroke-width="1.7" />
            <!-- Latitude & longitude wireframe shimmer -->
            <ellipse cx="60" cy="65" rx="35" ry="11.5" fill="none" stroke="#fff" stroke-opacity="0.2" stroke-width="1.3" stroke-dasharray="4 4" />
            <ellipse cx="60" cy="65" rx="14" ry="35" fill="none" stroke="#fff" stroke-opacity="0.16" stroke-width="1.2" />
            <circle cx="60" cy="30" r="2.8" fill="#fff" stroke="${dark}" stroke-width="1" opacity="0.9" />
            <!-- Soft under-rim light & glossy highlights -->
            <path d="M36 86 Q60 96 84 86" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" opacity="0.34" />
            <ellipse cx="45" cy="44" rx="11.5" ry="5.5" transform="rotate(-24 45 44)" fill="#fff" opacity="0.46" />
            <circle cx="34" cy="54" r="2.6" fill="#fff" opacity="0.38" />
            ${
              isOff
                ? ''
                : `<g transform="rotate(-16 60 66)">
                     <path d="M16 66 A44 12 0 0 0 104 66" fill="none" stroke="url(#${g2})" stroke-width="2.6" stroke-linecap="round" opacity="0.82" />
                     <circle cx="96" cy="73" r="3" fill="${c}" stroke="${dark}" stroke-width="1" />
                   </g>
                   <path d="M97 34 L99 28 L101 34 L107 36 L101 38 L99 44 L97 38 L91 36 Z" fill="#fff" opacity="0.82" />`
            }
          </g>
        `,
      };
    }

    case 'prismita': {
      const dark = isOff ? '#373c46' : hasColor ? p : '#4c1d95';
      return {
        faceY: 68,
        defs: `
          <linearGradient id="${g1}" x1="24" y1="16" x2="96" y2="104" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${c}" />
            <stop offset="44%" stop-color="${s}" />
            <stop offset="100%" stop-color="${p}" />
          </linearGradient>
          <radialGradient id="${g2}" cx="50%" cy="56%" r="54%">
            <stop offset="0%" stop-color="#fff" stop-opacity="0.72" />
            <stop offset="100%" stop-color="${c}" stop-opacity="0" />
          </radialGradient>
        `,
        body: `
          <g class="pet-prism">
            <!-- Small flanking crystal cluster shards -->
            <polygon points="28,96 14,76 23,58 34,74" fill="${p}" stroke="${dark}" stroke-width="1.4" stroke-linejoin="round" />
            <polygon points="23,58 28,96 20,76" fill="#fff" opacity="0.22" />
            <polygon points="92,96 106,76 97,58 86,74" fill="${s}" stroke="${dark}" stroke-width="1.4" stroke-linejoin="round" />
            <polygon points="97,58 92,96 100,76" fill="#fff" opacity="0.26" />
            <!-- Main faceted crystal body -->
            <polygon points="60,12 95,43 85,99 60,106 35,99 25,43" fill="url(#${g1})" stroke="${dark}" stroke-width="1.8" stroke-linejoin="round" />
            <!-- Crisp internal refraction planes -->
            <polygon points="60,12 95,43 75,49 60,34" fill="#fff" opacity="0.28" />
            <polygon points="60,12 25,43 45,49 60,34" fill="#fff" opacity="0.16" />
            <polygon points="60,34 75,49 85,99 60,106" fill="${p}" opacity="0.22" />
            <polygon points="45,49 75,49 72,88 60,96 48,88" fill="#fff" opacity="0.2" />
            <circle cx="60" cy="64" r="24" fill="url(#${g2})" />
            <!-- Edge highlights & facets -->
            <path d="M60 14 L60 34 M45 49 L25 43 M75 49 L95 43 M45 49 L35 99 M75 49 L85 99" fill="none" stroke="#fff" stroke-opacity="0.34" stroke-width="1.2" stroke-linejoin="round" />
            <ellipse cx="47" cy="36" rx="7" ry="3.2" transform="rotate(-32 47 36)" fill="#fff" opacity="0.58" />
            ${
              isOff
                ? ''
                : `<path d="M20 34 L22 28 L24 34 L30 36 L24 38 L22 44 L20 38 L14 36 Z" fill="#fff" opacity="0.88" />
                   <path d="M98 28 L99.5 23 L101 28 L106 29.5 L101 31 L99.5 36 L98 31 L93 29.5 Z" fill="${c}" opacity="0.92" />`
            }
          </g>
        `,
      };
    }

    case 'gota': {
      const dark = isOff ? '#373c46' : hasColor ? p : '#0369a1';
      return {
        faceY: 72,
        defs: `
          <radialGradient id="${g1}" cx="38%" cy="34%" r="72%">
            <stop offset="0%" stop-color="#fff" stop-opacity="0.96" />
            <stop offset="28%" stop-color="${c}" />
            <stop offset="68%" stop-color="${s}" />
            <stop offset="100%" stop-color="${p}" />
          </radialGradient>
        `,
        body: `
          <g class="pet-drop">
            <!-- Ground ripple shadow -->
            <ellipse cx="60" cy="103" rx="28" ry="4.5" fill="${s}" opacity="0.26" />
            <!-- Floating micro droplets -->
            <circle cx="24" cy="58" r="4.8" fill="${c}" stroke="${dark}" stroke-width="1.2" />
            <circle cx="22.8" cy="56.6" r="1.4" fill="#fff" opacity="0.75" />
            <circle cx="96" cy="52" r="3.6" fill="${s}" stroke="${dark}" stroke-width="1.1" />
            <circle cx="94" cy="70" r="2.6" fill="${c}" stroke="${dark}" stroke-width="1" opacity="0.9" />
            <!-- Sculpted teardrop with playful top wave curl -->
            <path d="M62 12 C60 22 72 36 84 52 C92 62 96 70 95 79 C94 96 79 104 60 104 C41 104 26 96 25 79 C24 68 30 58 38 48 C48 35 55 24 62 12 Z" fill="url(#${g1})" stroke="${dark}" stroke-width="1.7" stroke-linejoin="round" />
            <!-- Inner translucent swirl & specular refraction -->
            <path d="M35 84 Q58 98 84 84" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" opacity="0.34" />
            <ellipse cx="43" cy="66" rx="5.8" ry="12.5" transform="rotate(18 43 66)" fill="#fff" opacity="0.48" />
            <circle cx="49" cy="48" r="3.2" fill="#fff" opacity="0.62" />
            <circle cx="77" cy="86" r="3.8" fill="${c}" opacity="0.48" />
            <circle cx="72" cy="91" r="2.2" fill="#fff" opacity="0.45" />
          </g>
        `,
      };
    }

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
              <path d="M96 76 Q104 71 106 62" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity="0.28" />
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
            <path d="M36 96 C36 86 46 80 60 80 C74 80 84 86 84 96 C84 103 74 105 60 105 C46 105 36 103 36 96 Z" fill="${foxDeep}" stroke="${foxTip}" stroke-width="1.2" />
            <ellipse cx="60" cy="97" rx="14" ry="8" fill="${foxCream}" opacity="0.95" />
            <ellipse cx="43" cy="102" rx="7.5" ry="4.2" fill="${foxTip}" />
            <ellipse cx="77" cy="102" rx="7.5" ry="4.2" fill="${foxTip}" />

            <!-- Fluffy fox head with cheek tufts -->
            <path d="M60 32 C78 32 90 43 93 58 L100 66 L93 70 L98 76 L87 82 C78 90 68 95 60 95 C52 95 42 90 33 82 L22 76 L27 70 L20 66 L27 58 C30 43 42 32 60 32 Z" fill="url(#${g1})" stroke="${foxTip}" stroke-width="1.4" stroke-linejoin="round" />

            <!-- Cute crown fur tuft -->
            <path d="M52 34 L56 26 L61 32 L65 27 L67 34 Z" fill="${foxFur}" stroke="${foxTip}" stroke-width="1" stroke-linejoin="round" />

            <!-- Soft glossy forehead highlight -->
            <ellipse cx="46" cy="48" rx="9" ry="4.5" transform="rotate(-22 46 48)" fill="#fff" opacity="0.26" />

            <!-- Classic cream fox cheek & muzzle mask -->
            <path d="M22 66 L27 70 L22 76 L33 82 C42 90 52 95 60 95 C68 95 78 90 87 82 L98 76 L93 70 L98 66 C87 68 78 73 71 74 C65 75 63 70 60 70 C57 70 55 75 49 74 C42 73 33 68 22 66 Z" fill="url(#${g2})" />

            <!-- Subtle cheek fluff accent lines -->
            <path d="M28 73 Q34 75 37 78 M92 73 Q86 75 83 78" stroke="${foxFur}" stroke-width="1.2" stroke-linecap="round" opacity="0.28" fill="none" />

            <!-- Adorable glossy dark fox nose -->
            <path d="M56.2 71.2 C58.6 70 61.4 70 63.8 71.2 C64.2 72.5 61.8 75.1 60 75.2 C58.2 75.1 55.8 72.5 56.2 71.2 Z" fill="${foxNose}" />
            <ellipse cx="59" cy="71.6" rx="1.5" ry="0.8" fill="#fff" opacity="0.65" />
            ${
              isOff
                ? ''
                : `<circle cx="19" cy="44" r="2.2" fill="#fef08a" opacity="0.8" />
                   <path d="M103 28 L104.5 24 L106 28 L110 29.5 L106 31 L104.5 35 L103 31 L99 29.5 Z" fill="#fef08a" opacity="0.82" />`
            }
          </g>
        `,
      };
    }

    case 'ranita': {
      const dark = isOff ? '#373c46' : hasColor ? p : '#14532d';
      const belly = isOff ? '#b6bdc9' : hasColor ? c : '#fef9c3';
      return {
        faceY: 69,
        defs: `
          <linearGradient id="${g1}" x1="60" y1="30" x2="60" y2="104" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${s}" />
            <stop offset="68%" stop-color="${p}" />
            <stop offset="100%" stop-color="${dark}" />
          </linearGradient>
        `,
        body: `
          <g class="pet-frog">
            <!-- Webbed back feet -->
            <path d="M24 98 C16 96 15 103 24 104 L40 103 C42 98 34 94 24 98 Z" fill="${p}" stroke="${dark}" stroke-width="1.4" stroke-linejoin="round" />
            <path d="M96 98 C104 96 105 103 96 104 L80 103 C78 98 86 94 96 98 Z" fill="${p}" stroke="${dark}" stroke-width="1.4" stroke-linejoin="round" />
            <!-- Raised cute eye domes with inner glossy tint -->
            <circle cx="38" cy="40" r="14.5" fill="${s}" stroke="${dark}" stroke-width="1.7" />
            <circle cx="38" cy="40" r="8.5" fill="${c}" opacity="0.52" />
            <circle cx="38" cy="40" r="4" fill="${dark}" opacity="0.22" />
            <ellipse cx="33" cy="34" rx="4.5" ry="2.6" transform="rotate(-24 33 34)" fill="#fff" opacity="0.48" />
            <circle cx="82" cy="40" r="14.5" fill="${s}" stroke="${dark}" stroke-width="1.7" />
            <circle cx="82" cy="40" r="8.5" fill="${c}" opacity="0.52" />
            <circle cx="82" cy="40" r="4" fill="${dark}" opacity="0.22" />
            <ellipse cx="77" cy="34" rx="4.5" ry="2.6" transform="rotate(-24 77 34)" fill="#fff" opacity="0.48" />
            <!-- Plump frog body -->
            <path d="M22 72 C22 49 38 38 60 38 C82 38 98 49 98 72 C98 94 82 103 60 103 C38 103 22 94 22 72 Z" fill="url(#${g1})" stroke="${dark}" stroke-width="1.7" />
            <!-- Cute side spots -->
            <ellipse cx="32" cy="60" rx="4.5" ry="3.2" transform="rotate(-20 32 60)" fill="${dark}" opacity="0.2" />
            <ellipse cx="88" cy="60" rx="4.5" ry="3.2" transform="rotate(20 88 60)" fill="${dark}" opacity="0.2" />
            <circle cx="28" cy="70" r="2.2" fill="${dark}" opacity="0.18" />
            <circle cx="92" cy="70" r="2.2" fill="${dark}" opacity="0.18" />
            <!-- Cream belly patch -->
            <ellipse cx="60" cy="87" rx="23" ry="13" fill="${belly}" opacity="0.88" />
            <!-- Cute tucked front paws -->
            <path d="M40 94 Q43 102 49 100 Q52 96 47 91 Z" fill="${s}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" />
            <path d="M80 94 Q77 102 71 100 Q68 96 73 91 Z" fill="${s}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" />
            <!-- Tiny decorative leaf crown accent -->
            <g transform="translate(60, 35)">
              <path d="M0 2 C-6 -8 -14 -4 -8 4 Z" fill="${isOff ? '#64748b' : '#4ade80'}" stroke="${dark}" stroke-width="1.1" stroke-linejoin="round" />
              <path d="M0 2 C6 -8 14 -4 8 4 Z" fill="${isOff ? '#4b5563' : '#22c55e'}" stroke="${dark}" stroke-width="1.1" stroke-linejoin="round" />
            </g>
            <ellipse cx="48" cy="52" rx="8" ry="3.8" transform="rotate(-16 48 52)" fill="#fff" opacity="0.28" />
          </g>
        `,
      };
    }

    case 'cactus': {
      const dark = isOff ? '#373c46' : hasColor ? p : '#14532d';
      const potBase = isOff ? '#525866' : '#c2410c';
      const potRim = isOff ? '#64748b' : '#ea580c';
      const potDark = isOff ? '#334155' : '#7c2d12';
      return {
        faceY: 64,
        defs: `
          <linearGradient id="${g1}" x1="34" y1="24" x2="86" y2="90" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${c}" />
            <stop offset="28%" stop-color="${s}" />
            <stop offset="100%" stop-color="${p}" />
          </linearGradient>
          <linearGradient id="${g2}" x1="36" y1="84" x2="84" y2="106" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${potRim}" />
            <stop offset="100%" stop-color="${potBase}" />
          </linearGradient>
        `,
        body: `
          <g class="pet-cactus">
            <!-- Asymmetrical cute waving cactus arms -->
            <path d="M36 67 H23 C17 67 16 58 20 48" fill="none" stroke="${dark}" stroke-width="14.5" stroke-linecap="round" />
            <path d="M36 67 H23 C17 67 16 58 20 48" fill="none" stroke="${p}" stroke-width="11" stroke-linecap="round" />
            <path d="M21 53 C20 58 21 63 26 64" fill="none" stroke="#fff" stroke-opacity="0.22" stroke-width="2" stroke-linecap="round" />

            <path d="M84 59 H96 C102 59 103 50 99 40" fill="none" stroke="${dark}" stroke-width="14.5" stroke-linecap="round" />
            <path d="M84 59 H96 C102 59 103 50 99 40" fill="none" stroke="${s}" stroke-width="11" stroke-linecap="round" />
            <path d="M97 45 C98 50 97 55 92 56" fill="none" stroke="#fff" stroke-opacity="0.22" stroke-width="2" stroke-linecap="round" />

            <!-- Main ribbed cactus body -->
            <rect x="33" y="27" width="54" height="63" rx="27" fill="url(#${g1})" stroke="${dark}" stroke-width="1.8" />
            <path d="M45 34 Q42 58 45 81 M75 34 Q78 58 75 81 M60 28 V82" stroke="${dark}" stroke-opacity="0.22" stroke-width="1.6" stroke-linecap="round" fill="none" />
            <path d="M38 40 L34 38 M36 56 L31 55 M82 40 L86 38 M84 56 L89 55 M46 35 L45 31 M74 35 L75 31" stroke="${c}" stroke-width="1.5" stroke-linecap="round" opacity="0.88" />
            <ellipse cx="47" cy="40" rx="6.5" ry="3.5" transform="rotate(-24 47 40)" fill="#fff" opacity="0.3" />

            <!-- Terracotta pot with rim & stripe -->
            <path d="M37 86 H83 L76 105 H44 Z" fill="url(#${g2})" stroke="${potDark}" stroke-width="1.6" stroke-linejoin="round" />
            <path d="M41 95 H79" stroke="#fed7aa" stroke-width="2.2" opacity="0.48" />
            <rect x="33" y="81" width="54" height="8" rx="4" fill="${potRim}" stroke="${potDark}" stroke-width="1.5" />
            <path d="M39 83.8 H64" stroke="#fff" stroke-width="1.5" stroke-linecap="round" opacity="0.32" />

            <!-- Lush multi-petal cactus blossom -->
            <g transform="translate(60, 23)">
              <circle cx="-7" cy="1" r="4.6" fill="${isOff ? '#757d8c' : '#ec4899'}" stroke="${isOff ? '#475569' : '#9d174d'}" stroke-width="1" />
              <circle cx="7" cy="1" r="4.6" fill="${isOff ? '#757d8c' : '#ec4899'}" stroke="${isOff ? '#475569' : '#9d174d'}" stroke-width="1" />
              <circle cx="-4" cy="-5" r="4.8" fill="${isOff ? '#94a3b8' : '#f472b6'}" stroke="${isOff ? '#475569' : '#9d174d'}" stroke-width="1" />
              <circle cx="4" cy="-5" r="4.8" fill="${isOff ? '#94a3b8' : '#f472b6'}" stroke="${isOff ? '#475569' : '#9d174d'}" stroke-width="1" />
              <circle cx="0" cy="-7" r="4.5" fill="${isOff ? '#94a3b8' : '#fb7185'}" />
              <circle cx="0" cy="-1" r="3.8" fill="${isOff ? '#cbd5e1' : '#fef08a'}" stroke="${isOff ? '#64748b' : '#d97706'}" stroke-width="1" />
            </g>
          </g>
        `,
      };
    }

    case 'abejita': {
      const dark = isOff ? '#373c46' : '#1f2937';
      const wingFill = isOff ? '#94a3b8' : '#e0f2fe';
      const wingEdge = isOff ? '#64748b' : '#7dd3fc';
      return {
        faceY: 66,
        defs: `
          <linearGradient id="${g1}" x1="60" y1="30" x2="60" y2="104" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${c}" />
            <stop offset="30%" stop-color="${s}" />
            <stop offset="100%" stop-color="${p}" />
          </linearGradient>
        `,
        body: `
          <g class="pet-bee">
            <!-- Curled antennae with glowing pollen tips -->
            <path d="M48 39 Q40 22 31 24" fill="none" stroke="${dark}" stroke-width="2.6" stroke-linecap="round" />
            <circle cx="30" cy="24" r="4" fill="${s}" stroke="${dark}" stroke-width="1.3" />
            <path d="M72 39 Q80 22 89 24" fill="none" stroke="${dark}" stroke-width="2.6" stroke-linecap="round" />
            <circle cx="90" cy="24" r="4" fill="${s}" stroke="${dark}" stroke-width="1.3" />
            <!-- Layered translucent veined wings -->
            <g class="pet-wing-l">
              <ellipse cx="26" cy="50" rx="18" ry="10.5" transform="rotate(-24 26 50)" fill="${wingFill}" stroke="${wingEdge}" stroke-width="1.5" opacity="0.92" />
              <path d="M38 54 Q26 49 16 46 M34 56 Q26 54 20 54" stroke="${wingEdge}" stroke-width="1" fill="none" opacity="0.7" />
              <ellipse cx="29" cy="61" rx="10" ry="6" transform="rotate(-8 29 61)" fill="${wingFill}" stroke="${wingEdge}" stroke-width="1.2" opacity="0.78" />
            </g>
            <g class="pet-wing-r">
              <ellipse cx="94" cy="50" rx="18" ry="10.5" transform="rotate(24 94 50)" fill="${wingFill}" stroke="${wingEdge}" stroke-width="1.5" opacity="0.92" />
              <path d="M82 54 Q94 49 104 46 M86 56 Q94 54 100 54" stroke="${wingEdge}" stroke-width="1" fill="none" opacity="0.7" />
              <ellipse cx="91" cy="61" rx="10" ry="6" transform="rotate(8 91 61)" fill="${wingFill}" stroke="${wingEdge}" stroke-width="1.2" opacity="0.78" />
            </g>
            <!-- Cute tiny stinger -->
            <polygon points="56,97 64,97 60,108" fill="${dark}" stroke="${dark}" stroke-width="1" stroke-linejoin="round" />
            <!-- Plump fuzzy bee body -->
            <ellipse cx="60" cy="68" rx="34" ry="30" fill="url(#${g1})" stroke="${dark}" stroke-width="1.7" />
            <!-- Curved bee stripes -->
            <path d="M27 77 Q60 85 93 77 Q92 84 89 86 Q60 93 31 86 Q28 84 27 77 Z" fill="${dark}" opacity="0.86" />
            <path d="M35 89 Q60 96 85 89 Q82 95 75 97 Q60 101 45 97 Q38 95 35 89 Z" fill="${dark}" opacity="0.86" />
            <!-- Fluffy cream collar / neck ruff -->
            <path d="M37 42 Q44 37 50 41 Q55 36 60 40 Q65 36 70 41 Q76 37 83 42 Q76 47 68 45 Q60 48 52 45 Q44 47 37 42 Z" fill="${c}" opacity="0.72" />
            <ellipse cx="46" cy="50" rx="9.5" ry="4.4" transform="rotate(-22 46 50)" fill="#fff" opacity="0.38" />
            ${
              isOff
                ? ''
                : `<circle cx="16" cy="36" r="2.2" fill="#fef08a" opacity="0.9" />
                   <circle cx="104" cy="38" r="1.9" fill="#fde047" opacity="0.85" />`
            }
          </g>
        `,
      };
    }

    case 'estrella_mar': {
      const dark = isOff ? '#373c46' : hasColor ? p : '#9a3412';
      return {
        faceY: 66,
        defs: `
          <radialGradient id="${g1}" cx="46%" cy="40%" r="64%">
            <stop offset="0%" stop-color="${c}" />
            <stop offset="52%" stop-color="${s}" />
            <stop offset="100%" stop-color="${p}" />
          </radialGradient>
        `,
        body: `
          <g class="pet-starfish">
            <!-- Smooth chubby rounded starfish silhouette -->
            <path d="M60 13 C66 13 70 34 74 41 C80 43 103 40 105 47 C107 53 87 64 84 71 C85 78 96 99 90 103 C84 107 67 91 60 90 C53 91 36 107 30 103 C24 99 35 78 36 71 C33 64 13 53 15 47 C17 40 40 43 46 41 C50 34 54 13 60 13 Z" fill="url(#${g1})" stroke="${dark}" stroke-width="1.8" stroke-linejoin="round" />
            <!-- Soft luminous inner star sheen -->
            <path d="M60 28 C64 28 66 42 69 47 C73 49 88 47 89 51 C90 55 77 63 75 68 C76 73 83 86 79 88 C75 91 64 80 60 80 C56 80 45 91 41 88 C37 86 44 73 45 68 C43 63 30 55 31 51 C32 47 47 49 51 47 C54 42 56 28 60 28 Z" fill="#fff" opacity="0.18" />
            <!-- Decorative coral texture dots along each arm -->
            <circle cx="60" cy="24" r="2.6" fill="${c}" opacity="0.88" />
            <circle cx="60" cy="34" r="1.9" fill="${c}" opacity="0.72" />
            <circle cx="27" cy="49" r="2.4" fill="${c}" opacity="0.85" />
            <circle cx="36" cy="52" r="1.8" fill="${c}" opacity="0.7" />
            <circle cx="93" cy="49" r="2.4" fill="${c}" opacity="0.85" />
            <circle cx="84" cy="52" r="1.8" fill="${c}" opacity="0.7" />
            <circle cx="36" cy="94" r="2.3" fill="${c}" opacity="0.85" />
            <circle cx="43" cy="86" r="1.8" fill="${c}" opacity="0.7" />
            <circle cx="84" cy="94" r="2.3" fill="${c}" opacity="0.85" />
            <circle cx="77" cy="86" r="1.8" fill="${c}" opacity="0.7" />
            <!-- Tiny pearl shell accent near top-right arm -->
            <circle cx="76" cy="40" r="4" fill="#fff" stroke="${dark}" stroke-width="1" opacity="0.92" />
            <circle cx="74.8" cy="38.8" r="1.2" fill="#e0f2fe" />
            ${
              isOff
                ? ''
                : `<circle cx="22" cy="28" r="3" fill="#e0f2fe" opacity="0.7" stroke="${c}" stroke-width="0.9" />
                   <circle cx="98" cy="26" r="2.2" fill="#fff" opacity="0.78" />`
            }
          </g>
        `,
      };
    }

    // ── RARE ───────────────────────────────────────────────────────────────
    case 'octa': {
      const dark = isOff ? '#373c46' : hasColor ? p : '#0c4a6e';
      return {
        faceY: 66,
        defs: `
          <linearGradient id="${g1}" x1="20" y1="14" x2="100" y2="108" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${c}" />
            <stop offset="48%" stop-color="${s}" />
            <stop offset="100%" stop-color="${p}" />
          </linearGradient>
          <radialGradient id="${g2}" cx="50%" cy="50%" r="55%">
            <stop offset="0%" stop-color="#fff" stop-opacity="0.95" />
            <stop offset="100%" stop-color="${c}" stop-opacity="0.72" />
          </radialGradient>
        `,
        body: `
          <g class="pet-octa">
            <!-- Hovering satellite crystal shards -->
            <polygon points="15,44 21,36 24,47 18,54" fill="${s}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" />
            <polygon points="105,44 99,36 96,47 102,54" fill="${c}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" />
            <polygon points="19,86 24,80 26,89 21,93" fill="${c}" stroke="${dark}" stroke-width="1.1" stroke-linejoin="round" opacity="0.88" />
            <polygon points="101,86 96,80 94,89 99,93" fill="${s}" stroke="${dark}" stroke-width="1.1" stroke-linejoin="round" opacity="0.88" />
            <!-- Main beveled octahedron shell -->
            <polygon points="60,12 98,64 60,108 22,64" fill="url(#${g1})" stroke="${dark}" stroke-width="2" stroke-linejoin="round" />
            <!-- 3D facet shading -->
            <polygon points="60,12 98,64 60,64" fill="#fff" opacity="0.22" />
            <polygon points="60,12 22,64 60,64" fill="#fff" opacity="0.08" />
            <polygon points="60,108 98,64 60,64" fill="${dark}" opacity="0.24" />
            <polygon points="60,108 22,64 60,64" fill="${dark}" opacity="0.1" />
            <!-- Wireframe facet ribs -->
            <path d="M60 12 L60 108 M22 64 L98 64 M41 38 L79 38 M41 90 L79 90" fill="none" stroke="#fff" stroke-opacity="0.28" stroke-width="1.2" />
            <!-- Clean bright central visor plate for sharp face contrast -->
            <path d="M40 50 Q60 44 80 50 Q86 64 80 78 Q60 84 40 78 Q34 64 40 50 Z" fill="url(#${g2})" stroke="${dark}" stroke-width="1.4" opacity="0.96" />
            <path d="M45 53 Q60 49 74 53" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity="0.65" />
            <!-- Glowing vertex nodes -->
            <circle cx="60" cy="12" r="3" fill="#fff" stroke="${dark}" stroke-width="1.1" />
            <circle cx="22" cy="64" r="2.8" fill="${c}" stroke="${dark}" stroke-width="1.1" />
            <circle cx="98" cy="64" r="2.8" fill="${c}" stroke="${dark}" stroke-width="1.1" />
            <circle cx="60" cy="108" r="2.8" fill="${s}" stroke="${dark}" stroke-width="1.1" />
          </g>
        `,
      };
    }

    case 'buho': {
      const dark = isOff ? '#373c46' : hasColor ? p : '#312e81';
      const beak = isOff ? '#94a3b8' : '#f59e0b';
      const beakDark = isOff ? '#475569' : '#b45309';
      return {
        faceY: 61,
        defs: `
          <linearGradient id="${g1}" x1="60" y1="22" x2="60" y2="104" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${s}" />
            <stop offset="56%" stop-color="${p}" />
            <stop offset="100%" stop-color="${dark}" />
          </linearGradient>
        `,
        body: `
          <g class="pet-owl">
            <!-- Little perched orange talons -->
            <g fill="${beak}" stroke="${beakDark}" stroke-width="1.1">
              <ellipse cx="43" cy="102" rx="4.2" ry="3.2" />
              <ellipse cx="49" cy="102" rx="4.2" ry="3.2" />
              <ellipse cx="71" cy="102" rx="4.2" ry="3.2" />
              <ellipse cx="77" cy="102" rx="4.2" ry="3.2" />
            </g>
            <!-- Folded feathered wings -->
            <path d="M30 62 C15 69 14 88 28 94 C34 86 36 74 34 62 Z" fill="${p}" stroke="${dark}" stroke-width="1.5" stroke-linejoin="round" />
            <path d="M22 76 Q26 80 30 77 M21 84 Q25 88 29 85" fill="none" stroke="${c}" stroke-opacity="0.45" stroke-width="1.4" stroke-linecap="round" />
            <path d="M90 62 C105 69 106 88 92 94 C86 86 84 74 86 62 Z" fill="${p}" stroke="${dark}" stroke-width="1.5" stroke-linejoin="round" />
            <path d="M98 76 Q94 80 90 77 M99 84 Q95 88 91 85" fill="none" stroke="${c}" stroke-opacity="0.45" stroke-width="1.4" stroke-linecap="round" />
            <!-- Plush feathered ear tufts -->
            <path d="M33 44 C24 34 21 20 26 15 C34 18 45 27 52 36 Z" fill="${p}" stroke="${dark}" stroke-width="1.5" stroke-linejoin="round" />
            <path d="M34 38 C30 30 29 24 31 21 C35 23 41 29 45 34 Z" fill="${s}" opacity="0.72" />
            <path d="M87 44 C96 34 99 20 94 15 C86 18 75 27 68 36 Z" fill="${p}" stroke="${dark}" stroke-width="1.5" stroke-linejoin="round" />
            <path d="M86 38 C90 30 91 24 89 21 C85 23 79 29 75 34 Z" fill="${s}" opacity="0.72" />
            <!-- Round plump owl body -->
            <rect x="26" y="30" width="68" height="71" rx="32" fill="url(#${g1})" stroke="${dark}" stroke-width="1.8" />
            <!-- Soft heart-shaped facial disc -->
            <path d="M60 44 C70 36 86 42 86 58 C86 73 73 77 60 76 C47 77 34 73 34 58 C34 42 50 36 60 44 Z" fill="${c}" opacity="0.95" stroke="${s}" stroke-width="1.2" />
            <!-- Forehead feather diamond tuft -->
            <path d="M55 34 L60 42 L65 34 L60 31 Z" fill="${c}" opacity="0.78" />
            <!-- Soft scalloped belly feathers -->
            <ellipse cx="60" cy="86" rx="22" ry="13.5" fill="${c}" opacity="0.9" />
            <path d="M47 83 Q51 87 55 83 M56 83 Q60 87 64 83 M65 83 Q69 87 73 83 M51 91 Q55.5 95 60 91 M60 91 Q64.5 95 69 91" fill="none" stroke="${p}" stroke-width="1.6" stroke-linecap="round" opacity="0.45" />
            <ellipse cx="43" cy="40" rx="7" ry="3.2" transform="rotate(-24 43 40)" fill="#fff" opacity="0.28" />
          </g>
        `,
        overlay: `
          <path d="M55.5 64.5 Q60 62.5 64.5 64.5 Q62.5 70 60 72 Q57.5 70 55.5 64.5 Z" fill="${beak}" stroke="${beakDark}" stroke-width="1.2" stroke-linejoin="round" />
          <ellipse cx="58.6" cy="65.2" rx="1.3" ry="0.6" fill="#fff" opacity="0.7" />
        `,
      };
    }

    case 'nube': {
      const dark = isOff ? '#475569' : hasColor ? p : '#0284c7';
      const moonFill = isOff ? '#94a3b8' : '#fde047';
      const moonDark = isOff ? '#475569' : '#d97706';
      return {
        faceY: 67,
        defs: `
          <linearGradient id="${g1}" x1="60" y1="24" x2="60" y2="96" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#ffffff" />
            <stop offset="60%" stop-color="${c}" />
            <stop offset="100%" stop-color="${s}" />
          </linearGradient>
        `,
        body: `
          <g class="pet-cloud">
            <!-- Dangling golden crescent charm & floating mini puffs -->
            <circle cx="20" cy="44" r="5" fill="${c}" stroke="${dark}" stroke-width="1.2" opacity="0.88" />
            <circle cx="99" cy="40" r="6" fill="#fff" stroke="${dark}" stroke-width="1.2" opacity="0.92" />
            <circle cx="97" cy="38" r="1.8" fill="#fff" />
            <g transform="translate(88, 22)">
              <path d="M4 -8 A8 8 0 1 0 11 4 A6.2 6.2 0 1 1 4 -8 Z" fill="${moonFill}" stroke="${moonDark}" stroke-width="1.1" stroke-linejoin="round" />
            </g>
            <!-- Fluffy multi-lobe volumetric cloud outline -->
            <g fill="${dark}">
              <circle cx="32" cy="70" r="22.8" />
              <circle cx="88" cy="70" r="22.8" />
              <circle cx="46" cy="48" r="24.5" />
              <circle cx="72" cy="49" r="22.5" />
              <circle cx="60" cy="42" r="19" />
              <rect x="30" y="62" width="60" height="31" rx="15.5" />
            </g>
            <!-- Soft white inner cloud body -->
            <g fill="url(#${g1})">
              <circle cx="32" cy="70" r="21" />
              <circle cx="88" cy="70" r="21" />
              <circle cx="46" cy="48" r="22.7" />
              <circle cx="72" cy="49" r="20.7" />
              <circle cx="60" cy="42" r="17.2" />
              <rect x="30" y="62" width="60" height="29.2" rx="14.6" />
            </g>
            <!-- Fluffy top billow highlights -->
            <path d="M35 42 Q44 33 56 37" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" opacity="0.88" />
            <path d="M68 41 Q76 35 83 42" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" opacity="0.72" />
            <!-- Soft sky-blue under-belly shadow -->
            <path d="M24 81 Q42 90 60 87 Q78 90 96 81 Q88 92 60 92 Q32 92 24 81 Z" fill="${s}" opacity="0.34" />
            <!-- Tiny cute floating rain droplets below -->
            <path d="M40 96 Q36 102 40 105 Q44 102 40 96 Z" fill="${s}" stroke="${dark}" stroke-width="1" />
            <path d="M60 99 Q56.5 104.5 60 107.5 Q63.5 104.5 60 99 Z" fill="${c}" stroke="${dark}" stroke-width="1" />
            <path d="M80 96 Q76 102 80 105 Q84 102 80 96 Z" fill="${s}" stroke="${dark}" stroke-width="1" />
          </g>
        `,
      };
    }

    case 'toroide': {
      const dark = isOff ? '#373c46' : hasColor ? p : '#4c1d95';
      const glaze = isOff ? '#9ca3af' : hasColor ? s : '#f472b6';
      return {
        faceY: 66,
        defs: `
          <radialGradient id="${g1}" cx="38%" cy="30%" r="72%">
            <stop offset="0%" stop-color="${c}" />
            <stop offset="48%" stop-color="${s}" />
            <stop offset="100%" stop-color="${p}" />
          </radialGradient>
          <radialGradient id="${g2}" cx="50%" cy="42%" r="58%">
            <stop offset="0%" stop-color="#fff" />
            <stop offset="72%" stop-color="${c}" />
            <stop offset="100%" stop-color="${s}" />
          </radialGradient>
        `,
        body: `
          <g class="pet-torus">
            ${
              isOff
                ? ''
                : `<g transform="rotate(-14 60 65)">
                     <ellipse class="pet-aura-orbit-flow" cx="60" cy="65" rx="48" ry="15" fill="none" stroke="${c}" stroke-width="1.8" stroke-dasharray="7 10" stroke-linecap="round" opacity="0.6" />
                   </g>`
            }
            <!-- Outer sculpted 3D torus cushion -->
            <circle cx="60" cy="64" r="39" fill="url(#${g1})" stroke="${dark}" stroke-width="1.9" />
            <!-- Subtle torus shading rings -->
            <circle cx="60" cy="64" r="30.5" fill="none" stroke="#fff" stroke-opacity="0.18" stroke-width="3.2" />
            <!-- Scalloped neon glaze drip across upper rim -->
            <path d="M24 55 C28 36 44 25 60 25 C76 25 92 36 96 55 C90 49 84 54 78 48 C72 54 66 46 60 51 C54 46 48 54 42 48 C36 54 30 49 24 55 Z" fill="${glaze}" opacity="0.62" />
            <!-- Floating sprinkle motes on glaze -->
            <rect x="38" y="34" width="6.5" height="2.6" rx="1.3" transform="rotate(-24 38 34)" fill="#fef08a" opacity="0.92" />
            <rect x="74" y="31" width="6.5" height="2.6" rx="1.3" transform="rotate(28 74 31)" fill="#a5f3fc" opacity="0.92" />
            <rect x="57" y="29" width="5.5" height="2.4" rx="1.2" transform="rotate(6 57 29)" fill="#fff" opacity="0.9" />
            <rect x="86" y="42" width="5.5" height="2.4" rx="1.2" transform="rotate(52 86 42)" fill="#fde047" opacity="0.88" />
            <!-- Inner glossy ring rim + bright floating core pearl for crystal-clear eyes -->
            <circle cx="60" cy="64" r="24" fill="${dark}" opacity="0.22" />
            <circle cx="60" cy="64" r="21" fill="url(#${g2})" stroke="${dark}" stroke-width="1.4" />
            <ellipse cx="44" cy="40" rx="11" ry="4.5" transform="rotate(-26 44 40)" fill="#fff" opacity="0.44" />
            <ellipse cx="52" cy="52" rx="6.5" ry="2.8" transform="rotate(-22 52 52)" fill="#fff" opacity="0.58" />
          </g>
        `,
      };
    }

    case 'delfin': {
      const dark = isOff ? '#373c46' : hasColor ? p : '#0c4a6e';
      const belly = isOff ? '#cbd5e1' : hasColor ? c : '#f0f9ff';
      return {
        faceY: 64,
        defs: `
          <radialGradient id="${g1}" cx="38%" cy="32%" r="72%">
            <stop offset="0%" stop-color="${c}" />
            <stop offset="34%" stop-color="${s}" />
            <stop offset="100%" stop-color="${p}" />
          </radialGradient>
        `,
        body: `
          <g class="pet-dolphin">
            <!-- Playful tail fluke sweeping behind right side -->
            <path d="M84 82 C98 84 109 78 112 68 C104 71 99 72 95 75 C101 64 98 55 92 52 C92 61 88 69 78 74 Z" fill="${p}" stroke="${dark}" stroke-width="1.5" stroke-linejoin="round" />
            <!-- Curved dorsal fin -->
            <path d="M49 38 C54 16 68 12 76 26 C68 30 66 36 65 42 Z" fill="${s}" stroke="${dark}" stroke-width="1.5" stroke-linejoin="round" />
            <path d="M56 31 Q62 21 69 24" fill="none" stroke="#fff" stroke-opacity="0.34" stroke-width="1.8" stroke-linecap="round" />
            <!-- Water spout puff above forehead -->
            ${
              isOff
                ? ''
                : `<path d="M46 31 Q42 20 35 20 M46 31 Q49 19 55 18" fill="none" stroke="#e0f2fe" stroke-width="2" stroke-linecap="round" opacity="0.88" />
                   <circle cx="33" cy="20" r="2.2" fill="#fff" opacity="0.9" />
                   <circle cx="57" cy="18" r="1.9" fill="#e0f2fe" opacity="0.85" />`
            }
            <!-- Cute rounded side flippers -->
            <path d="M29 70 C14 76 11 88 22 93 C30 90 34 83 37 77 Z" fill="${p}" stroke="${dark}" stroke-width="1.5" stroke-linejoin="round" />
            <path d="M90 70 C104 76 106 88 95 92 C88 89 84 82 82 77 Z" fill="${p}" stroke="${dark}" stroke-width="1.5" stroke-linejoin="round" />
            <!-- Plump sculpted dolphin body -->
            <ellipse cx="59" cy="67" rx="36" ry="30" fill="url(#${g1})" stroke="${dark}" stroke-width="1.8" />
            <!-- Soft sweeping cream belly -->
            <path d="M28 74 C36 68 48 73 59 73 C70 73 82 68 90 74 C86 89 74 96 59 96 C44 96 32 89 28 74 Z" fill="${belly}" opacity="0.94" />
            <!-- Cute rounded snout hint -->
            <ellipse cx="59" cy="74" rx="12" ry="6.5" fill="${belly}" stroke="${dark}" stroke-width="1.1" opacity="0.9" />
            <ellipse cx="42" cy="48" rx="9.5" ry="4.5" transform="rotate(-24 42 48)" fill="#fff" opacity="0.42" />
            ${
              isOff
                ? ''
                : `<circle cx="19" cy="44" r="3" fill="#e0f2fe" stroke="${c}" stroke-width="1" opacity="0.82" />
                   <circle cx="15" cy="54" r="1.8" fill="#fff" opacity="0.72" />`
            }
          </g>
        `,
      };
    }

    case 'medusa': {
      const dark = isOff ? '#373c46' : hasColor ? p : '#4c1d95';
      return {
        faceY: 55,
        defs: `
          <radialGradient id="${g1}" cx="42%" cy="30%" r="74%">
            <stop offset="0%" stop-color="#fff" stop-opacity="0.92" />
            <stop offset="28%" stop-color="${c}" stop-opacity="0.95" />
            <stop offset="68%" stop-color="${s}" stop-opacity="0.92" />
            <stop offset="100%" stop-color="${p}" stop-opacity="0.96" />
          </radialGradient>
        `,
        body: `
          <g class="pet-jelly">
            <!-- Flowing bioluminescent wavy ribbon tentacles -->
            <g class="pet-tentacles" fill="none" stroke-linecap="round">
              <path d="M35 72 Q26 86 36 102" stroke="${s}" stroke-width="4.4" opacity="0.9" />
              <path d="M47 74 Q39 90 48 106" stroke="${c}" stroke-width="3.6" opacity="0.85" />
              <path d="M60 74 Q56 91 63 107" stroke="${s}" stroke-width="4.8" opacity="0.92" />
              <path d="M73 74 Q81 90 72 106" stroke="${c}" stroke-width="3.6" opacity="0.85" />
              <path d="M85 72 Q94 86 84 102" stroke="${s}" stroke-width="4.4" opacity="0.9" />
              <circle cx="36" cy="102" r="2.6" fill="${c}" />
              <circle cx="48" cy="106" r="2.1" fill="#fff" />
              <circle cx="63" cy="107" r="2.6" fill="${c}" />
              <circle cx="72" cy="106" r="2.1" fill="#fff" />
              <circle cx="84" cy="102" r="2.6" fill="${c}" />
            </g>
            <!-- Translucent under-skirt frill -->
            <path d="M24 68 Q34 79 44 72 Q52 80 60 72 Q68 80 76 72 Q86 79 96 68 Q84 64 60 66 Q36 64 24 68 Z" fill="${c}" stroke="${dark}" stroke-width="1.2" opacity="0.88" />
            <!-- Sculpted glass dome -->
            <path d="M21 66 C21 30 39 16 60 16 C81 16 99 30 99 66 Q86 75 74 68 Q60 76 46 68 Q34 75 21 66 Z" fill="url(#${g1})" stroke="${dark}" stroke-width="1.7" stroke-linejoin="round" />
            <!-- Inner glowing petal ribs -->
            <path d="M60 18 Q48 40 44 65 M60 18 Q72 40 76 65 M60 18 V67" fill="none" stroke="#fff" stroke-opacity="0.26" stroke-width="1.6" stroke-linecap="round" />
            <!-- Glossy dome sheen & bioluminescent spots -->
            <ellipse cx="42" cy="34" rx="10" ry="4.8" transform="rotate(-26 42 34)" fill="#fff" opacity="0.54" />
            <circle cx="78" cy="36" r="4.2" fill="#fff" opacity="0.45" />
            <circle cx="85" cy="46" r="2.5" fill="${c}" opacity="0.72" />
            ${
              isOff
                ? ''
                : `<circle cx="16" cy="40" r="2.8" fill="${c}" opacity="0.72" />
                   <circle cx="104" cy="32" r="2.4" fill="#fff" opacity="0.78" />`
            }
          </g>
        `,
      };
    }

    case 'cristal_loto': {
      const dark = isOff ? '#373c46' : hasColor ? p : '#831843';
      return {
        faceY: 66,
        defs: `
          <linearGradient id="${g1}" x1="60" y1="16" x2="60" y2="104" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#fff" stop-opacity="0.96" />
            <stop offset="32%" stop-color="${c}" />
            <stop offset="76%" stop-color="${s}" />
            <stop offset="100%" stop-color="${p}" />
          </linearGradient>
          <linearGradient id="${g2}" x1="20" y1="42" x2="100" y2="98" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${s}" />
            <stop offset="100%" stop-color="${p}" />
          </linearGradient>
        `,
        body: `
          <g class="pet-lotus">
            <!-- Soft lily-pad water ripple ring -->
            <ellipse cx="60" cy="100" rx="34" ry="5.5" fill="${s}" opacity="0.24" />
            <!-- Back crown petal tips -->
            <path d="M60 88 C36 62 32 34 40 24 C50 30 56 46 60 88 Z" fill="${s}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" opacity="0.88" />
            <path d="M60 88 C84 62 88 34 80 24 C70 30 64 46 60 88 Z" fill="${s}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" opacity="0.88" />
            <!-- Outer wide lotus petals -->
            <path d="M60 98 C24 98 10 74 18 52 C34 54 48 68 60 98 Z" fill="url(#${g2})" stroke="${dark}" stroke-width="1.5" stroke-linejoin="round" />
            <path d="M60 98 C96 98 110 74 102 52 C86 54 72 68 60 98 Z" fill="url(#${g2})" stroke="${dark}" stroke-width="1.5" stroke-linejoin="round" />
            <path d="M60 98 C30 96 18 68 28 38 C42 46 52 64 60 98 Z" fill="${s}" stroke="${dark}" stroke-width="1.4" stroke-linejoin="round" opacity="0.92" />
            <path d="M60 98 C90 96 102 68 92 38 C78 46 68 64 60 98 Z" fill="${s}" stroke="${dark}" stroke-width="1.4" stroke-linejoin="round" opacity="0.92" />
            <!-- Luminous center crystal lotus bud cradling the face -->
            <path d="M60 14 C82 36 88 70 60 100 C32 70 38 36 60 14 Z" fill="url(#${g1})" stroke="${dark}" stroke-width="1.7" stroke-linejoin="round" />
            <!-- Crisp inner crystal facet lines -->
            <path d="M60 14 L60 36 M60 14 L46 46 M60 14 L74 46" fill="none" stroke="#fff" stroke-opacity="0.45" stroke-width="1.2" stroke-linecap="round" />
            <ellipse cx="51" cy="40" rx="5.5" ry="9" transform="rotate(14 51 40)" fill="#fff" opacity="0.45" />
            ${
              isOff
                ? ''
                : `<circle cx="34" cy="24" r="2.2" fill="#fef08a" opacity="0.92" />
                   <circle cx="86" cy="26" r="2" fill="#fef08a" opacity="0.88" />
                   <path d="M60 8 L61.5 4 L63 8 L67 9.5 L63 11 L61.5 15 L60 11 L56 9.5 Z" fill="#fef08a" opacity="0.95" />`
            }
          </g>
        `,
      };
    }

    case 'robotin': {
      const dark = isOff ? '#373c46' : hasColor ? p : '#1e293b';
      const screen = isOff ? '#94a3b8' : hasColor ? c : '#e0f2fe';
      const accent = isOff ? '#64748b' : '#38bdf8';
      return {
        faceY: 64,
        defs: `
          <linearGradient id="${g1}" x1="24" y1="26" x2="96" y2="104" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${s}" />
            <stop offset="56%" stop-color="${p}" />
            <stop offset="100%" stop-color="${dark}" />
          </linearGradient>
          <linearGradient id="${g2}" x1="33" y1="45" x2="87" y2="82" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#ffffff" />
            <stop offset="100%" stop-color="${screen}" />
          </linearGradient>
        `,
        body: `
          <g class="pet-robot">
            <!-- Bouncy coil spring antenna + glowing orb -->
            <path d="M60 33 C55 29 65 26 60 22 C56 19 62 17 60 15" fill="none" stroke="${dark}" stroke-width="3" stroke-linecap="round" />
            <circle cx="60" cy="13" r="5.5" fill="${c}" stroke="${dark}" stroke-width="1.5" />
            <circle cx="58" cy="11.4" r="1.8" fill="#fff" opacity="0.9" />
            <!-- Cute rounded little hovering feet -->
            <ellipse cx="44" cy="101" rx="8.5" ry="4.5" fill="${dark}" stroke="${c}" stroke-width="1.2" />
            <ellipse cx="76" cy="101" rx="8.5" ry="4.5" fill="${dark}" stroke="${c}" stroke-width="1.2" />
            <!-- Headphone ear pods -->
            <rect x="14" y="51" width="13" height="26" rx="6.5" fill="${p}" stroke="${dark}" stroke-width="1.6" />
            <rect x="18" y="57" width="4" height="14" rx="2" fill="${accent}" opacity="0.85" />
            <rect x="93" y="51" width="13" height="26" rx="6.5" fill="${p}" stroke="${dark}" stroke-width="1.6" />
            <rect x="98" y="57" width="4" height="14" rx="2" fill="${accent}" opacity="0.85" />
            <!-- Rounded chibi robot shell -->
            <rect x="25" y="32" width="70" height="68" rx="20" fill="url(#${g1})" stroke="${dark}" stroke-width="1.9" />
            <!-- Glossy helmet highlight -->
            <path d="M36 37 H78" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity="0.34" />
            <!-- Bright recessed glass visor panel -->
            <rect x="33" y="45" width="54" height="36" rx="13" fill="url(#${g2})" stroke="${dark}" stroke-width="1.6" />
            <path d="M40 50 H68" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity="0.72" />
            <!-- Cute chest control panel & status dots -->
            <rect x="44" y="86" width="32" height="9" rx="4.5" fill="${dark}" opacity="0.45" />
            <circle cx="52" cy="90.5" r="2.6" fill="${isOff ? '#64748b' : '#4ade80'}" />
            <circle cx="60" cy="90.5" r="2.6" fill="${isOff ? '#64748b' : '#fde047'}" />
            <circle cx="68" cy="90.5" r="2.6" fill="${isOff ? '#64748b' : '#f472b6'}" />
          </g>
        `,
      };
    }

    // ── STRANGE ────────────────────────────────────────────────────────────
    case 'glitchy': {
      const dark = isOff ? '#373c46' : hasColor ? p : '#1e1b4b';
      const ghostA = isOff ? '#64748b' : '#22d3ee';
      const ghostB = isOff ? '#4b5563' : '#f43f5e';
      return {
        faceY: 66,
        defs: `
          <linearGradient id="${g1}" x1="20" y1="26" x2="96" y2="100" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${s}" />
            <stop offset="56%" stop-color="${p}" />
            <stop offset="100%" stop-color="${dark}" />
          </linearGradient>
        `,
        body: `
          <g class="pet-glitch">
            <!-- Chromatic aberration ghost frames -->
            <rect x="20" y="31" width="66" height="62" rx="14" fill="none" stroke="${ghostA}" stroke-width="2" opacity="0.62" stroke-dasharray="12 5" />
            <rect x="34" y="37" width="66" height="62" rx="14" fill="none" stroke="${ghostB}" stroke-width="2" opacity="0.58" stroke-dasharray="8 6" />
            <!-- Floating detached voxel fragments -->
            <rect x="11" y="42" width="14" height="6" rx="2" fill="${ghostA}" stroke="${dark}" stroke-width="1" />
            <rect x="14" y="54" width="7" height="7" rx="2" fill="${c}" stroke="${dark}" stroke-width="1" />
            <rect x="94" y="66" width="16" height="6" rx="2" fill="${ghostB}" stroke="${dark}" stroke-width="1" />
            <rect x="97" y="46" width="8" height="8" rx="2" fill="${s}" stroke="${dark}" stroke-width="1" />
            <rect x="44" y="18" width="9" height="9" rx="2" fill="${ghostA}" stroke="${dark}" stroke-width="1" />
            <rect x="70" y="23" width="6" height="6" rx="1.5" fill="${c}" />
            <!-- Little hovering pixel feet -->
            <rect x="39" y="99" width="13" height="6" rx="3" fill="${ghostA}" stroke="${dark}" stroke-width="1.2" />
            <rect x="68" y="99" width="13" height="6" rx="3" fill="${ghostB}" stroke="${dark}" stroke-width="1.2" />
            <!-- Main cube shell -->
            <rect x="26" y="33" width="68" height="63" rx="15" fill="url(#${g1})" stroke="${dark}" stroke-width="1.9" />
            <!-- Subtle horizontal glitch slice bars -->
            <rect x="26" y="42" width="22" height="3.5" fill="${ghostA}" opacity="0.55" />
            <rect x="76" y="84" width="18" height="3.5" fill="${ghostB}" opacity="0.55" />
            <!-- Clean bright inner CRT screen behind face -->
            <rect x="34" y="47" width="52" height="37" rx="10" fill="${c}" stroke="${dark}" stroke-width="1.4" opacity="0.96" />
            <path d="M36 55 H84 M36 63 H84 M36 71 H84 M36 79 H84" stroke="${s}" stroke-opacity="0.14" stroke-width="1" />
            <path d="M40 51 H68" stroke="#fff" stroke-width="2.2" stroke-linecap="round" opacity="0.65" />
            <!-- Corner status indicator pixels -->
            <rect x="34" y="38" width="5" height="5" rx="1" fill="${ghostA}" />
            <rect x="42" y="38" width="5" height="5" rx="1" fill="${ghostB}" />
            <rect x="79" y="89" width="6" height="4" rx="1" fill="${c}" opacity="0.7" />
          </g>
        `,
      };
    }

    case 'alien': {
      const dark = isOff ? '#373c46' : hasColor ? p : '#064e3b';
      const suit = isOff ? '#475569' : '#334155';
      const badge = isOff ? '#94a3b8' : '#fde047';
      return {
        faceY: 63,
        defs: `
          <radialGradient id="${g1}" cx="40%" cy="30%" r="72%">
            <stop offset="0%" stop-color="${c}" />
            <stop offset="48%" stop-color="${s}" />
            <stop offset="100%" stop-color="${p}" />
          </radialGradient>
        `,
        body: `
          <g class="pet-alien">
            <!-- Wavy glowing antennae with aurora orbs -->
            <path d="M43 34 Q36 20 27 17" fill="none" stroke="${dark}" stroke-width="3.2" stroke-linecap="round" />
            <circle cx="26" cy="17" r="6" fill="${s}" stroke="${dark}" stroke-width="1.4" />
            <circle cx="24.2" cy="15" r="2" fill="#fff" opacity="0.82" />
            <path d="M77 34 Q84 20 93 17" fill="none" stroke="${dark}" stroke-width="3.2" stroke-linecap="round" />
            <circle cx="94" cy="17" r="6" fill="${s}" stroke="${dark}" stroke-width="1.4" />
            <circle cx="92.2" cy="15" r="2" fill="#fff" opacity="0.82" />
            <!-- Cute side ear nubs -->
            <ellipse cx="22" cy="60" rx="6.5" ry="11" transform="rotate(-14 22 60)" fill="${p}" stroke="${dark}" stroke-width="1.5" />
            <ellipse cx="98" cy="60" rx="6.5" ry="11" transform="rotate(14 98 60)" fill="${p}" stroke="${dark}" stroke-width="1.5" />
            <!-- Little floating alien arms -->
            <ellipse cx="27" cy="91" rx="7" ry="5" transform="rotate(-24 27 91)" fill="${s}" stroke="${dark}" stroke-width="1.4" />
            <ellipse cx="93" cy="91" rx="7" ry="5" transform="rotate(24 93 91)" fill="${s}" stroke="${dark}" stroke-width="1.4" />
            <!-- Smooth pear-shaped cosmic head & body -->
            <path d="M60 27 C81 27 95 41 95 62 C95 79 84 90 78 98 C73 104 47 104 42 98 C36 90 25 79 25 62 C25 41 39 27 60 27 Z" fill="url(#${g1})" stroke="${dark}" stroke-width="1.8" stroke-linejoin="round" />
            <!-- Forehead cosmic star speckles -->
            <circle cx="60" cy="39" r="2.6" fill="#fff" opacity="0.72" />
            <circle cx="52" cy="43" r="1.6" fill="${c}" opacity="0.8" />
            <circle cx="68" cy="43" r="1.6" fill="${c}" opacity="0.8" />
            <!-- Mini spacesuit collar with golden planet badge -->
            <path d="M36 88 Q60 99 84 88 L81 101 Q60 107 39 101 Z" fill="${suit}" stroke="${dark}" stroke-width="1.5" stroke-linejoin="round" />
            <path d="M38 89 Q60 98 82 89" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" opacity="0.7" />
            <circle cx="60" cy="97" r="4.2" fill="${badge}" stroke="${dark}" stroke-width="1.1" />
            <ellipse cx="60" cy="97" rx="7" ry="1.8" transform="rotate(-18 60 97)" fill="none" stroke="#fff" stroke-width="1.1" opacity="0.9" />
            <ellipse cx="44" cy="45" rx="9" ry="4.5" transform="rotate(-24 44 45)" fill="#fff" opacity="0.38" />
            ${
              isOff
                ? ''
                : `<path d="M14 40 L15.5 35 L17 40 L22 41.5 L17 43 L15.5 48 L14 43 L9 41.5 Z" fill="#fef08a" opacity="0.85" />
                   <circle cx="105" cy="40" r="2.2" fill="${c}" opacity="0.9" />`
            }
          </g>
        `,
      };
    }

    case 'fantasma': {
      const dark = isOff ? '#475569' : hasColor ? p : '#4338ca';
      return {
        faceY: 62,
        defs: `
          <linearGradient id="${g1}" x1="60" y1="16" x2="60" y2="106" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#ffffff" stop-opacity="0.98" />
            <stop offset="48%" stop-color="${c}" stop-opacity="0.95" />
            <stop offset="100%" stop-color="${p}" stop-opacity="0.86" />
          </linearGradient>
        `,
        body: `
          <g class="pet-ghost">
            ${
              isOff
                ? ''
                : `<ellipse cx="60" cy="14" rx="18" ry="4.8" fill="none" stroke="${c}" stroke-width="2" opacity="0.85" />
                   <g transform="translate(100, 34)">
                     <path d="M0 -8 C4 -2 6 2 3 6 C1 9 -3 9 -5 6 C-7 3 -4 -2 0 -8 Z" fill="${s}" stroke="${c}" stroke-width="1" />
                     <circle cx="-1" cy="3" r="2" fill="#fff" opacity="0.9" />
                   </g>`
            }
            <!-- Cute waving ghost arms -->
            <ellipse cx="20" cy="66" rx="10" ry="6" transform="rotate(-32 20 66)" fill="${c}" stroke="${dark}" stroke-width="1.6" />
            <ellipse cx="100" cy="66" rx="10" ry="6" transform="rotate(32 100 66)" fill="${c}" stroke="${dark}" stroke-width="1.6" />
            <!-- Flowing scalloped ethereal body -->
            <path d="M24 61 C24 29 40 19 60 19 C80 19 96 29 96 61 L96 95 C90 88 84 90 79 98 C72 89 66 89 60 99 C54 89 48 89 41 98 C36 90 30 88 24 95 Z" fill="url(#${g1})" stroke="${dark}" stroke-width="1.9" stroke-linejoin="round" />
            <!-- Subtle wireframe contour curves -->
            <path d="M36 33 Q60 41 84 33 M27 52 Q60 60 93 52 M27 79 Q60 88 93 79" fill="none" stroke="${s}" stroke-opacity="0.32" stroke-width="1.3" stroke-dasharray="4 3" />
            <path d="M60 19 Q46 58 43 96 M60 19 Q74 58 77 96" fill="none" stroke="${s}" stroke-opacity="0.22" stroke-width="1.2" />
            <!-- Soft inner forehead gloss -->
            <ellipse cx="44" cy="38" rx="8" ry="4.2" transform="rotate(-24 44 38)" fill="#fff" opacity="0.65" />
            <circle cx="37" cy="48" r="2.2" fill="#fff" opacity="0.55" />
          </g>
        `,
      };
    }

    case 'ojo_astral': {
      const dark = isOff ? '#373c46' : hasColor ? p : '#3b0764';
      const gold = isOff ? '#94a3b8' : '#fde047';
      return {
        faceY: 64,
        defs: `
          <radialGradient id="${g1}" cx="45%" cy="38%" r="68%">
            <stop offset="0%" stop-color="${c}" />
            <stop offset="52%" stop-color="${s}" />
            <stop offset="100%" stop-color="${p}" />
          </radialGradient>
          <radialGradient id="${g2}" cx="50%" cy="44%" r="54%">
            <stop offset="0%" stop-color="#ffffff" />
            <stop offset="76%" stop-color="${c}" />
            <stop offset="100%" stop-color="${s}" />
          </radialGradient>
        `,
        body: `
          <g class="pet-astral-eye">
            <!-- Celestial halo & radiating astro-lashes -->
            ${
              isOff
                ? ''
                : `<g stroke="${gold}" stroke-width="2" stroke-linecap="round" opacity="0.88">
                     <line x1="60" y1="12" x2="60" y2="23" />
                     <line x1="38" y1="20" x2="43" y2="28" />
                     <line x1="82" y1="20" x2="77" y2="28" />
                     <line x1="38" y1="108" x2="43" y2="100" />
                     <line x1="82" y1="108" x2="77" y2="100" />
                     <line x1="60" y1="114" x2="60" y2="105" />
                   </g>
                   <ellipse class="pet-aura-orbit-flow" cx="60" cy="64" rx="49" ry="18" transform="rotate(-14 60 64)" fill="none" stroke="${gold}" stroke-width="1.4" stroke-dasharray="6 10" opacity="0.58" />`
            }
            <!-- Sweeping winged golden crescent brackets -->
            <path d="M12 64 Q24 38 42 36 Q26 49 26 64 Q26 79 42 92 Q24 90 12 64 Z" fill="${gold}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" opacity="0.9" />
            <path d="M108 64 Q96 38 78 36 Q94 49 94 64 Q94 79 78 92 Q96 90 108 64 Z" fill="${gold}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" opacity="0.9" />
            <!-- Almond cosmic eye body -->
            <path d="M17 64 Q60 15 103 64 Q60 113 17 64 Z" fill="url(#${g1})" stroke="${dark}" stroke-width="2" stroke-linejoin="round" />
            <!-- Outer iris ring with starlight marks -->
            <circle cx="60" cy="64" r="30" fill="${p}" stroke="${gold}" stroke-width="1.6" opacity="0.82" />
            <!-- Bright pearl central window for cute clear eyes -->
            <circle cx="60" cy="64" r="24" fill="url(#${g2})" stroke="${dark}" stroke-width="1.4" />
            <ellipse cx="50" cy="48" rx="7.5" ry="3.2" transform="rotate(-24 50 48)" fill="#fff" opacity="0.72" />
            ${
              isOff
                ? ''
                : `<path d="M22 30 L23.5 25 L25 30 L30 31.5 L25 33 L23.5 38 L22 33 L17 31.5 Z" fill="#fef08a" opacity="0.9" />
                   <path d="M98 94 L99.5 89 L101 94 L106 95.5 L101 97 L99.5 102 L98 97 L93 95.5 Z" fill="#fef08a" opacity="0.86" />`
            }
          </g>
        `,
      };
    }

    case 'reloj_warp': {
      const dark = isOff ? '#373c46' : hasColor ? p : '#1e1b4b';
      const brass = isOff ? '#94a3b8' : '#fbbf24';
      const brassDark = isOff ? '#475569' : '#b45309';
      return {
        faceY: 66,
        defs: `
          <linearGradient id="${g1}" x1="20" y1="22" x2="100" y2="104" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${s}" />
            <stop offset="60%" stop-color="${p}" />
            <stop offset="100%" stop-color="${dark}" />
          </linearGradient>
          <radialGradient id="${g2}" cx="50%" cy="40%" r="60%">
            <stop offset="0%" stop-color="#ffffff" />
            <stop offset="80%" stop-color="${c}" />
            <stop offset="100%" stop-color="${s}" />
          </radialGradient>
        `,
        body: `
          <g class="pet-clock">
            <!-- Cute curved alarm-clock feet -->
            <path d="M39 94 L32 104" stroke="${brassDark}" stroke-width="6.5" stroke-linecap="round" />
            <path d="M39 94 L32 104" stroke="${brass}" stroke-width="3.6" stroke-linecap="round" />
            <path d="M81 94 L88 104" stroke="${brassDark}" stroke-width="6.5" stroke-linecap="round" />
            <path d="M81 94 L88 104" stroke="${brass}" stroke-width="3.6" stroke-linecap="round" />
            <!-- Winding crown loop & striker hammer -->
            <rect x="57" y="18" width="6" height="12" rx="3" fill="${brassDark}" />
            <circle cx="60" cy="17" r="6" fill="none" stroke="${brass}" stroke-width="3.2" />
            <!-- Twin retro alarm bells -->
            <path d="M22 36 A13 13 0 0 1 43 21 Z" fill="${brass}" stroke="${brassDark}" stroke-width="1.6" stroke-linejoin="round" />
            <path d="M98 36 A13 13 0 0 0 77 21 Z" fill="${brass}" stroke="${brassDark}" stroke-width="1.6" stroke-linejoin="round" />
            <circle cx="29" cy="24" r="2.2" fill="#fff" opacity="0.7" />
            <circle cx="91" cy="24" r="2.2" fill="#fff" opacity="0.7" />
            <!-- Main clock bezel shell -->
            <circle cx="60" cy="64" r="35.5" fill="url(#${g1})" stroke="${brass}" stroke-width="3.2" />
            <circle cx="60" cy="64" r="36.5" fill="none" stroke="${dark}" stroke-width="1.5" />
            <!-- Bright pearl dial face -->
            <circle cx="60" cy="64" r="28" fill="url(#${g2})" stroke="${dark}" stroke-width="1.4" />
            <!-- Stylized dial tick marks (12, 3, 6, 9 + intermediates) -->
            <g stroke="${dark}" stroke-linecap="round" opacity="0.48">
              <line x1="60" y1="39" x2="60" y2="44" stroke-width="2.2" />
              <line x1="60" y1="84" x2="60" y2="89" stroke-width="2.2" />
              <line x1="35" y1="64" x2="40" y2="64" stroke-width="2.2" />
              <line x1="80" y1="64" x2="85" y2="64" stroke-width="2.2" />
              <line x1="42" y1="46" x2="45" y2="49" stroke-width="1.5" />
              <line x1="78" y1="46" x2="75" y2="49" stroke-width="1.5" />
              <line x1="42" y1="82" x2="45" y2="79" stroke-width="1.5" />
              <line x1="78" y1="82" x2="75" y2="79" stroke-width="1.5" />
            </g>
            <!-- Faint decorative clock hands behind the top-center dial -->
            <line x1="60" y1="64" x2="60" y2="47" stroke="${p}" stroke-width="2.4" stroke-linecap="round" opacity="0.28" />
            <line x1="60" y1="64" x2="73" y2="55" stroke="${s}" stroke-width="2" stroke-linecap="round" opacity="0.32" />
            <ellipse cx="47" cy="48" rx="8" ry="3.8" transform="rotate(-32 47 48)" fill="#fff" opacity="0.58" />
          </g>
        `,
      };
    }

    case 'espora_neon': {
      const dark = isOff ? '#373c46' : hasColor ? p : '#4a044e';
      const stem = isOff ? '#cbd5e1' : hasColor ? c : '#fff7ed';
      const spot = isOff ? '#94a3b8' : '#fef08a';
      return {
        faceY: 79,
        defs: `
          <radialGradient id="${g1}" cx="40%" cy="28%" r="74%">
            <stop offset="0%" stop-color="${c}" />
            <stop offset="46%" stop-color="${s}" />
            <stop offset="100%" stop-color="${p}" />
          </radialGradient>
        `,
        body: `
          <g class="pet-mushroom">
            <!-- Cute little floating bioluminescent spores -->
            ${
              isOff
                ? ''
                : `<circle cx="18" cy="46" r="3.4" fill="${c}" opacity="0.82" />
                   <circle cx="13" cy="60" r="2.2" fill="${spot}" opacity="0.78" />
                   <circle cx="102" cy="44" r="3.6" fill="${spot}" opacity="0.86" />
                   <circle cx="106" cy="58" r="2.2" fill="${c}" opacity="0.75" />`
            }
            <!-- Cute little mossy root feet -->
            <ellipse cx="48" cy="102" rx="7.5" ry="4" fill="${p}" stroke="${dark}" stroke-width="1.3" />
            <ellipse cx="72" cy="102" rx="7.5" ry="4" fill="${p}" stroke="${dark}" stroke-width="1.3" />
            <!-- Plump sculpted mushroom stem -->
            <path d="M40 58 C38 78 38 96 44 102 C50 106 70 106 76 102 C82 96 82 78 80 58 Z" fill="${stem}" stroke="${dark}" stroke-width="1.7" stroke-linejoin="round" />
            <!-- Cute ruffled neck gill collar -->
            <path d="M36 62 Q43 70 50 64 Q60 72 70 64 Q77 70 84 62 Q60 56 36 62 Z" fill="${s}" stroke="${dark}" stroke-width="1.2" opacity="0.82" />
            <!-- Glowing under-cap shadow -->
            <ellipse cx="60" cy="60" rx="38" ry="9" fill="${dark}" opacity="0.32" />
            <!-- Flared enchanted bell cap -->
            <path d="M16 61 C17 28 36 14 60 14 C84 14 103 28 104 61 Q82 68 60 63 Q38 68 16 61 Z" fill="url(#${g1})" stroke="${dark}" stroke-width="1.9" stroke-linejoin="round" />
            <!-- Haloed glowing neon cap spots -->
            <circle cx="41" cy="40" r="8.5" fill="${spot}" opacity="0.28" />
            <circle cx="41" cy="40" r="5.5" fill="${c}" stroke="#fff" stroke-width="1" opacity="0.92" />
            <circle cx="74" cy="32" r="7.5" fill="${spot}" opacity="0.28" />
            <circle cx="74" cy="32" r="4.8" fill="${spot}" stroke="#fff" stroke-width="1" opacity="0.92" />
            <circle cx="85" cy="48" r="4.2" fill="${c}" opacity="0.88" />
            <circle cx="57" cy="24" r="3.4" fill="#fff" opacity="0.72" />
            <ellipse cx="38" cy="28" rx="9" ry="4" transform="rotate(-26 38 28)" fill="#fff" opacity="0.4" />
          </g>
        `,
      };
    }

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
            <path d="M24 41 Q60 21 96 41" fill="none" stroke="#fff" stroke-opacity="0.18" stroke-width="2.6" stroke-linecap="round" />
            <path d="M57 29 Q60 27.3 63 29 L85 41.8 Q88 43.5 85 45.2 L63 58 Q60 59.7 57 58 L35 45.2 Q32 43.5 35 41.8 Z" fill="url(#${g2})" stroke="${isOff ? '#9ca3af' : '#fef9c3'}" stroke-width="1.2" stroke-linejoin="round" />
            <path d="M33 45.2 L59.2 60.4 L59.2 88 Q59.2 90.2 56.8 88.8 L35 76.2 Q33 74.8 33 71.8 Z" fill="${isOff ? '#6b7280' : hasColor ? p : '#f59e0b'}" stroke="${isOff ? '#4b5563' : '#fbbf24'}" stroke-width="1" stroke-linejoin="round" />
            <path d="M87 45.2 L60.8 60.4 L60.8 88 Q60.8 90.2 63.2 88.8 L85 76.2 Q87 74.8 87 71.8 Z" fill="${isOff ? '#4b5563' : hasColor ? s : '#d97706'}" stroke="${isOff ? '#374151' : '#b45309'}" stroke-width="1" stroke-linejoin="round" />
            <ellipse cx="52" cy="38.5" rx="10" ry="3.8" transform="rotate(-14 52 38.5)" fill="#fff" opacity="0.54" />
            <rect x="36" y="51" width="48" height="31" rx="15.5" fill="${isOff ? '#9ca3af' : hasColor ? c : '#fff8dc'}" stroke="${isOff ? '#4b5563' : '#f59e0b'}" stroke-width="1.6" />
            <path d="M44 55.2 H70" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity="0.72" />
            ${
              isOff
                ? ''
                : `<path d="M18 24 L19.5 19 L21 24 L26 25.5 L21 27 L19.5 32 L18 27 L13 25.5 Z" fill="#fef08a" opacity="0.92" />
                   <path d="M101 94 L102.5 89 L104 94 L109 95.5 L104 97 L102.5 102 L101 97 L96 95.5 Z" fill="#e0e7ff" opacity="0.88" />`
            }
          </g>
        `,
      };

    case 'fenix_beta': {
      const dark = isOff ? '#373c46' : hasColor ? p : '#881337';
      const gold = isOff ? '#cbd5e1' : '#fde047';
      const beak = isOff ? '#94a3b8' : '#f59e0b';
      const gWing = `${uid}_phx_wing`;
      return {
        faceY: 63,
        defs: `
          <linearGradient id="${g1}" x1="60" y1="106" x2="60" y2="14" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${isOff ? '#3f4552' : hasColor ? p : '#be123c'}" />
            <stop offset="48%" stop-color="${p}" />
            <stop offset="100%" stop-color="${s}" />
          </linearGradient>
          <linearGradient id="${gWing}" x1="12" y1="22" x2="108" y2="82" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${c}" />
            <stop offset="52%" stop-color="${s}" />
            <stop offset="100%" stop-color="${isOff ? '#475569' : hasColor ? p : '#be123c'}" />
          </linearGradient>
        `,
        body: `
          <g class="pet-phoenix">
            <!-- Flowing twin ribbon tail feathers -->
            <path d="M52 86 C38 96 34 108 42 110 C47 104 51 98 56 91 Z" fill="${p}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" />
            <path d="M68 86 C82 96 86 108 78 110 C73 104 69 98 64 91 Z" fill="${p}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" />
            <path d="M56 88 C52 100 55 110 60 112 C65 110 68 100 64 88 Z" fill="${gold}" stroke="${dark}" stroke-width="1.2" stroke-linejoin="round" />
            <!-- Layered sweeping phoenix flame wings -->
            <g class="pet-wing-l">
              <path d="M38 66 C12 52 2 32 10 20 C22 28 32 34 42 46 Z" fill="url(#${gWing})" stroke="${dark}" stroke-width="1.5" stroke-linejoin="round" />
              <path d="M38 72 C14 68 8 54 14 44 C24 52 32 54 40 60 Z" fill="${s}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" />
              <path d="M40 78 C22 80 18 72 22 64 C29 68 34 70 42 71 Z" fill="${gold}" stroke="${dark}" stroke-width="1.1" stroke-linejoin="round" />
            </g>
            <g class="pet-wing-r">
              <path d="M82 66 C108 52 118 32 110 20 C98 28 88 34 78 46 Z" fill="url(#${gWing})" stroke="${dark}" stroke-width="1.5" stroke-linejoin="round" />
              <path d="M82 72 C106 68 112 54 106 44 C96 52 88 54 80 60 Z" fill="${s}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" />
              <path d="M80 78 C98 80 102 72 98 64 C91 68 86 70 78 71 Z" fill="${gold}" stroke="${dark}" stroke-width="1.1" stroke-linejoin="round" />
            </g>
            <!-- Royal triple-plume flame crest -->
            <path d="M51 36 C43 24 41 14 47 13 C52 18 54 25 56 33 Z" fill="${s}" stroke="${dark}" stroke-width="1.2" stroke-linejoin="round" />
            <path d="M69 36 C77 24 79 14 73 13 C68 18 66 25 64 33 Z" fill="${s}" stroke="${dark}" stroke-width="1.2" stroke-linejoin="round" />
            <path d="M60 6 C68 18 70 28 60 36 C50 28 52 18 60 6 Z" fill="${gold}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" />
            <circle cx="60" cy="18" r="2.6" fill="#fff" opacity="0.88" />
            <!-- Little golden talons -->
            <ellipse cx="48" cy="96" rx="6" ry="3.6" fill="${beak}" stroke="${dark}" stroke-width="1.1" />
            <ellipse cx="72" cy="96" rx="6" ry="3.6" fill="${beak}" stroke="${dark}" stroke-width="1.1" />
            <!-- Plump royal phoenix body -->
            <ellipse cx="60" cy="65" rx="29" ry="31" fill="url(#${g1})" stroke="${dark}" stroke-width="1.8" />
            <!-- Bright glowing chest disc for sharp eyes -->
            <ellipse cx="60" cy="68" rx="22" ry="23" fill="${c}" opacity="0.94" stroke="${gold}" stroke-width="1.2" />
            <path d="M52 82 L60 88 L68 82 L60 77 Z" fill="${gold}" opacity="0.8" />
            <ellipse cx="47" cy="48" rx="7" ry="4" transform="rotate(-24 47 48)" fill="#fff" opacity="0.34" />
            ${
              isOff
                ? ''
                : `<circle cx="24" cy="16" r="2.4" fill="${gold}" opacity="0.9" />
                   <circle cx="96" cy="18" r="2.1" fill="#fff" opacity="0.88" />`
            }
          </g>
        `,
        overlay: `
          <path d="M55.8 66.5 Q60 64.5 64.2 66.5 Q62 71.8 60 73.2 Q58 71.8 55.8 66.5 Z" fill="${beak}" stroke="${dark}" stroke-width="1.1" stroke-linejoin="round" />
          <ellipse cx="58.7" cy="67" rx="1.2" ry="0.6" fill="#fff" opacity="0.72" />
        `,
      };
    }

    case 'dragon_mesh': {
      const dark = isOff ? '#373c46' : hasColor ? p : '#14532d';
      const horn = isOff ? '#cbd5e1' : '#fef3c7';
      const hornDark = isOff ? '#64748b' : '#b45309';
      const belly = isOff ? '#cbd5e1' : hasColor ? c : '#fef9c3';
      return {
        faceY: 66,
        defs: `
          <linearGradient id="${g1}" x1="60" y1="22" x2="60" y2="104" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${s}" />
            <stop offset="60%" stop-color="${p}" />
            <stop offset="100%" stop-color="${dark}" />
          </linearGradient>
        `,
        body: `
          <g class="pet-dragon">
            <!-- Curving spiked tail with glowing diamond tip -->
            <path d="M80 91 C98 95 109 86 111 72 C104 75 98 81 84 80 Z" fill="${p}" stroke="${dark}" stroke-width="1.5" stroke-linejoin="round" />
            <polygon points="111,60 117,70 111,78 104,70" fill="${isOff ? '#94a3b8' : '#fbbf24'}" stroke="${dark}" stroke-width="1.2" stroke-linejoin="round" />
            <!-- Layered veined bat wings -->
            <g class="pet-wing-l">
              <path d="M36 61 L5 31 C15 41 18 52 12 67 L24 65 L18 81 L38 78 Z" fill="${s}" stroke="${dark}" stroke-width="1.6" stroke-linejoin="round" />
              <path d="M34 62 L13 42 M33 66 L19 65 M34 72 L24 76" fill="none" stroke="${dark}" stroke-opacity="0.3" stroke-width="1.2" stroke-linecap="round" />
            </g>
            <g class="pet-wing-r">
              <path d="M84 61 L115 31 C105 41 102 52 108 67 L96 65 L102 81 L82 78 Z" fill="${s}" stroke="${dark}" stroke-width="1.6" stroke-linejoin="round" />
              <path d="M86 62 L107 42 M87 66 L101 65 M86 72 L96 76" fill="none" stroke="${dark}" stroke-opacity="0.3" stroke-width="1.2" stroke-linecap="round" />
            </g>
            <!-- Swept ridged ivory/gold dragon horns -->
            <path d="M39 39 C26 24 23 12 32 10 C39 14 46 23 51 35 Z" fill="${horn}" stroke="${hornDark}" stroke-width="1.5" stroke-linejoin="round" />
            <path d="M31 21 L40 19 M34 28 L44 26" stroke="${hornDark}" stroke-width="1.2" stroke-linecap="round" opacity="0.55" />
            <path d="M81 39 C94 24 97 12 88 10 C81 14 74 23 69 35 Z" fill="${horn}" stroke="${hornDark}" stroke-width="1.5" stroke-linejoin="round" />
            <path d="M89 21 L80 19 M86 28 L76 26" stroke="${hornDark}" stroke-width="1.2" stroke-linecap="round" opacity="0.55" />
            <!-- Cute forehead dragon crest spikes -->
            <path d="M51 33 L56 22 L60 28 L64 22 L69 33 Z" fill="${horn}" stroke="${dark}" stroke-width="1.2" stroke-linejoin="round" />
            <!-- Cheek fin crests -->
            <path d="M27 65 L18 62 L24 72 Z" fill="${s}" stroke="${dark}" stroke-width="1.2" stroke-linejoin="round" />
            <path d="M93 65 L102 62 L96 72 Z" fill="${s}" stroke="${dark}" stroke-width="1.2" stroke-linejoin="round" />
            <!-- Stubby cute claws / feet -->
            <ellipse cx="43" cy="101" rx="8.5" ry="4.5" fill="${p}" stroke="${dark}" stroke-width="1.3" />
            <ellipse cx="77" cy="101" rx="8.5" ry="4.5" fill="${p}" stroke="${dark}" stroke-width="1.3" />
            <!-- Main dragon body -->
            <rect x="27" y="32" width="66" height="69" rx="27" fill="url(#${g1})" stroke="${dark}" stroke-width="1.9" />
            <!-- Plated cream belly scales -->
            <ellipse cx="60" cy="86" rx="21" ry="14" fill="${belly}" opacity="0.94" stroke="${dark}" stroke-width="1.1" />
            <path d="M44 83 Q60 88 76 83 M47 90 Q60 94 73 90" fill="none" stroke="${hornDark}" stroke-width="1.4" stroke-linecap="round" opacity="0.38" />
            <!-- Light forehead highlight -->
            <ellipse cx="44" cy="45" rx="8.5" ry="4.2" transform="rotate(-18 44 45)" fill="#fff" opacity="0.3" />
            <circle cx="80" cy="44" r="2.6" fill="${c}" opacity="0.52" />
            <circle cx="86" cy="50" r="1.8" fill="${c}" opacity="0.4" />
          </g>
        `,
        overlay: `
          <g fill="${dark}" opacity="0.65">
            <ellipse cx="56.5" cy="70.8" rx="1.4" ry="1" transform="rotate(-18 56.5 70.8)" />
            <ellipse cx="63.5" cy="70.8" rx="1.4" ry="1" transform="rotate(18 63.5 70.8)" />
          </g>
        `,
      };
    }

    case 'unicornio_holo': {
      const dark = isOff ? '#373c46' : hasColor ? p : '#6b21a8';
      const maneA = isOff ? '#94a3b8' : '#f472b6';
      const maneB = isOff ? '#cbd5e1' : '#38bdf8';
      const maneC = isOff ? '#64748b' : '#c084fc';
      const horn = isOff ? '#cbd5e1' : '#fde047';
      const hornDark = isOff ? '#64748b' : '#d97706';
      return {
        faceY: 67,
        defs: `
          <radialGradient id="${g1}" cx="40%" cy="32%" r="72%">
            <stop offset="0%" stop-color="#ffffff" />
            <stop offset="42%" stop-color="${c}" />
            <stop offset="80%" stop-color="${s}" />
            <stop offset="100%" stop-color="${p}" />
          </radialGradient>
        `,
        body: `
          <g class="pet-unicorn">
            <!-- Fluffy rainbow flowing tail -->
            <path d="M84 86 C100 92 112 82 112 66 C106 70 100 72 95 69 C99 61 95 54 88 58 C88 68 85 76 78 82 Z" fill="${maneA}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" />
            <path d="M88 85 C100 88 107 80 108 70 C102 74 96 76 90 74 Z" fill="${maneB}" opacity="0.88" />
            <!-- Flowing holographic mane locks behind ears -->
            <path d="M35 44 C18 40 12 56 20 68 C26 62 32 58 38 56 Z" fill="${maneC}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" />
            <path d="M32 54 C16 56 12 72 22 80 C28 74 34 70 38 66 Z" fill="${maneA}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" />
            <path d="M85 44 C102 40 108 56 100 68 C94 62 88 58 82 56 Z" fill="${maneB}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" />
            <!-- Plush pointed unicorn ears -->
            <path d="M37 46 C26 32 23 20 29 17 C37 19 46 28 52 38 Z" fill="${c}" stroke="${dark}" stroke-width="1.6" stroke-linejoin="round" />
            <path d="M37 41 C31 31 30 25 32 23 C36 25 42 30 45 36 Z" fill="${maneA}" opacity="0.72" />
            <path d="M83 46 C94 32 97 20 91 17 C83 19 74 28 68 38 Z" fill="${c}" stroke="${dark}" stroke-width="1.6" stroke-linejoin="round" />
            <path d="M83 41 C89 31 90 25 88 23 C84 25 78 30 75 36 Z" fill="${maneB}" opacity="0.72" />
            <!-- Spiraled golden crystal horn -->
            <polygon points="60,5 68,38 52,38" fill="${horn}" stroke="${hornDark}" stroke-width="1.6" stroke-linejoin="round" />
            <path d="M55 29 L66 25 M56.5 21 L64 18 M58 14 L62 12.5" stroke="${hornDark}" stroke-width="1.5" stroke-linecap="round" opacity="0.72" />
            <!-- Forelock holographic mane curl -->
            <path d="M47 38 C49 28 64 25 72 37 C66 43 54 45 47 38 Z" fill="${maneA}" stroke="${dark}" stroke-width="1.2" stroke-linejoin="round" />
            <path d="M54 36 C56 30 64 29 67 35 C62 39 56 39 54 36 Z" fill="${maneB}" opacity="0.88" />
            <!-- Tucked pearly hooves -->
            <ellipse cx="44" cy="100" rx="7.5" ry="4.5" fill="${horn}" stroke="${hornDark}" stroke-width="1.2" />
            <ellipse cx="76" cy="100" rx="7.5" ry="4.5" fill="${horn}" stroke="${hornDark}" stroke-width="1.2" />
            <!-- Round sculpted unicorn body -->
            <ellipse cx="60" cy="69" rx="34" ry="31" fill="url(#${g1})" stroke="${dark}" stroke-width="1.8" />
            <!-- Soft pearl muzzle patch -->
            <ellipse cx="60" cy="76" rx="16" ry="11" fill="#fff" opacity="0.65" />
            <!-- Cute star freckles -->
            <circle cx="38" cy="69" r="2.2" fill="${maneA}" opacity="0.6" />
            <circle cx="82" cy="69" r="2.2" fill="${maneB}" opacity="0.6" />
            <ellipse cx="45" cy="49" rx="9" ry="4.5" transform="rotate(-22 45 49)" fill="#fff" opacity="0.52" />
            ${
              isOff
                ? ''
                : `<path d="M60 1 L61.5 -3 L63 1 L67 2.5 L63 4 L61.5 8 L60 4 L56 2.5 Z" fill="#fef08a" opacity="0.92" />
                   <path d="M18 28 L19.5 23 L21 28 L26 29.5 L21 31 L19.5 36 L18 31 L13 29.5 Z" fill="${maneB}" opacity="0.9" />
                   <circle cx="102" cy="30" r="2.4" fill="${maneA}" opacity="0.9" />`
            }
          </g>
        `,
        overlay: `
          <g fill="${dark}" opacity="0.48">
            <ellipse cx="56.8" cy="71.2" rx="1.2" ry="0.9" />
            <ellipse cx="63.2" cy="71.2" rx="1.2" ry="0.9" />
          </g>
        `,
      };
    }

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
            <circle cx="60" cy="64" r="28.5" fill="none" stroke="#fff" stroke-opacity="0.18" stroke-width="1" />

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
            ${
              isOff
                ? ''
                : `<path d="M22 26 L23.5 21 L25 26 L30 27.5 L25 29 L23.5 34 L22 29 L17 27.5 Z" fill="#fef08a" opacity="0.88" />
                   <circle cx="96" cy="24" r="2.2" fill="#fff" opacity="0.82" />`
            }
          </g>
        `,
      };
    }

    case 'leviatan_luz': {
      const dark = isOff ? '#373c46' : hasColor ? p : '#1e3a8a';
      const gold = isOff ? '#cbd5e1' : '#fde047';
      return {
        faceY: 63,
        defs: `
          <radialGradient id="${g1}" cx="50%" cy="40%" r="68%">
            <stop offset="0%" stop-color="#ffffff" />
            <stop offset="46%" stop-color="${c}" />
            <stop offset="82%" stop-color="${s}" />
            <stop offset="100%" stop-color="${p}" />
          </radialGradient>
        `,
        body: `
          <g class="pet-phoenix">
            <!-- Golden celestial halo & floating diamond crown -->
            ${
              isOff
                ? ''
                : `<ellipse cx="60" cy="22" rx="22" ry="6" fill="none" stroke="${gold}" stroke-width="2.4" opacity="0.92" />
                   <polygon points="60,4 65,13 60,20 55,13" fill="${gold}" stroke="#fff" stroke-width="1" stroke-linejoin="round" />`
            }
            <!-- Six layered radiating seraph wings (3 pairs) -->
            <g class="pet-wing-l">
              <path d="M40 50 C14 36 4 22 10 14 C24 22 36 30 46 42 Z" fill="${c}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" opacity="0.95" />
              <path d="M38 62 C10 56 2 44 8 34 C22 42 32 48 42 54 Z" fill="${s}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" opacity="0.92" />
              <path d="M42 74 C16 80 8 76 12 64 C24 68 32 68 42 66 Z" fill="${c}" stroke="${dark}" stroke-width="1.2" stroke-linejoin="round" opacity="0.88" />
            </g>
            <g class="pet-wing-r">
              <path d="M80 50 C106 36 116 22 110 14 C96 22 84 30 74 42 Z" fill="${c}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" opacity="0.95" />
              <path d="M82 62 C110 56 118 44 112 34 C98 42 88 48 78 54 Z" fill="${s}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" opacity="0.92" />
              <path d="M78 74 C104 80 112 76 108 64 C96 68 88 68 78 66 Z" fill="${c}" stroke="${dark}" stroke-width="1.2" stroke-linejoin="round" opacity="0.88" />
            </g>
            <!-- Radiant star mantle -->
            <polygon points="60,18 71,40 94,45 78,64 84,92 60,80 36,92 42,64 26,45 49,40" fill="url(#${g1})" stroke="${gold}" stroke-width="1.8" stroke-linejoin="round" />
            <!-- Flowing lower light ribbon -->
            <path d="M48 82 Q60 102 60 110 Q60 102 72 82 Z" fill="${gold}" stroke="${dark}" stroke-width="1.1" stroke-linejoin="round" opacity="0.9" />
            <!-- Luminous pearl core behind the face -->
            <circle cx="60" cy="63" r="26" fill="${c}" stroke="#fff" stroke-width="2" opacity="0.96" />
            <ellipse cx="48" cy="48" rx="7.5" ry="3.8" transform="rotate(-24 48 48)" fill="#fff" opacity="0.65" />
            <!-- Small floating starlight orb below -->
            <circle cx="60" cy="103" r="4.2" fill="#fff" stroke="${gold}" stroke-width="1.4" />
          </g>
        `,
      };
    }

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
    case 'hat_cap': {
      const cg = nextId('cap_g');
      const bg = nextId('cap_brim');
      return `<g class="pet-acc-hat">
        <defs>
          <linearGradient id="${cg}" x1="30" y1="20" x2="88" y2="44" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#818cf8" />
            <stop offset="48%" stop-color="#4f6cb5" />
            <stop offset="100%" stop-color="#2e4480" />
          </linearGradient>
          <linearGradient id="${bg}" x1="60" y1="40" x2="100" y2="48" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#3b5394" />
            <stop offset="100%" stop-color="#1e2d5c" />
          </linearGradient>
        </defs>
        <path d="M29 43 Q60 36 90 43 Q60 49 29 43 Z" fill="rgba(15,23,42,0.22)" />
        <path d="M31 42 C32 20 88 20 89 42 Z" fill="url(#${cg})" stroke="#18233d" stroke-width="1.9" stroke-linejoin="round" />
        <path d="M60 22 C50 25 44 33 44 41 M60 22 C70 25 76 33 76 41" fill="none" stroke="#18233d" stroke-opacity="0.28" stroke-width="1.3" />
        <path d="M34 38 Q60 33 86 38" fill="none" stroke="#c7d2f2" stroke-opacity="0.45" stroke-width="1.2" stroke-dasharray="3 3" />
        <path d="M37 31 C42 24 50 22 57 23" fill="none" stroke="#e0e7ff" stroke-width="2.4" stroke-linecap="round" opacity="0.52" />
        <rect x="52" y="29" width="16" height="8" rx="3.5" fill="#fbbf24" stroke="#78350f" stroke-width="1.1" />
        <path d="M56 33 L60 30 L64 33 L60 35.5 Z" fill="#fef3c7" opacity="0.9" />
        <path d="M58 41 C72 39 91 40 99 44 C97 49 82 51 56 46 Z" fill="url(#${bg})" stroke="#18233d" stroke-width="1.7" stroke-linejoin="round" />
        <path d="M66 43 Q82 43 93 45" fill="none" stroke="#93c5fd" stroke-width="1.2" stroke-linecap="round" opacity="0.45" />
        <circle cx="60" cy="22" r="3.4" fill="#c7d2f2" stroke="#18233d" stroke-width="1.4" />
      </g>`;
    }
    case 'hat_leaf': {
      const l1 = nextId('leaf_a');
      const l2 = nextId('leaf_b');
      return `<g class="pet-acc-hat">
        <defs>
          <linearGradient id="${l1}" x1="36" y1="12" x2="60" y2="30" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#86efac" />
            <stop offset="55%" stop-color="#22c55e" />
            <stop offset="100%" stop-color="#15803d" />
          </linearGradient>
          <linearGradient id="${l2}" x1="60" y1="16" x2="84" y2="32" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#bbf7d0" />
            <stop offset="55%" stop-color="#4ade80" />
            <stop offset="100%" stop-color="#16a34a" />
          </linearGradient>
        </defs>
        <ellipse cx="60" cy="36" rx="8" ry="2.6" fill="rgba(20,83,45,0.28)" />
        <path d="M60 36 Q59 27 60 20" fill="none" stroke="#14532d" stroke-width="3.6" stroke-linecap="round" />
        <path d="M60 22 C46 7 32 16 42 26 C49 32 57 29 60 22 Z" fill="url(#${l1})" stroke="#14532d" stroke-width="1.6" stroke-linejoin="round" />
        <path d="M58 22 Q48 18 41 21" fill="none" stroke="#dcfce7" stroke-width="1.2" stroke-linecap="round" opacity="0.82" />
        <path d="M60 24 C73 10 88 18 78 27 C72 33 63 30 60 24 Z" fill="url(#${l2})" stroke="#14532d" stroke-width="1.6" stroke-linejoin="round" />
        <path d="M62 24 Q72 19 79 22" fill="none" stroke="#f0fdf4" stroke-width="1.2" stroke-linecap="round" opacity="0.85" />
        <circle cx="48" cy="18" r="2.1" fill="#e0f2fe" stroke="#38bdf8" stroke-width="0.8" opacity="0.92" />
        <circle cx="47.3" cy="17.3" r="0.8" fill="#ffffff" />
      </g>`;
    }
    case 'hat_beanie': {
      const bg = nextId('bean_g');
      const cg = nextId('bean_cuff');
      const pg = nextId('bean_pom');
      return `<g class="pet-acc-hat">
        <defs>
          <linearGradient id="${bg}" x1="28" y1="16" x2="90" y2="42" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#fdba74" />
            <stop offset="48%" stop-color="#f97316" />
            <stop offset="100%" stop-color="#c2410c" />
          </linearGradient>
          <linearGradient id="${cg}" x1="26" y1="34" x2="94" y2="48" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#fed7aa" />
            <stop offset="46%" stop-color="#fb923c" />
            <stop offset="100%" stop-color="#ea580c" />
          </linearGradient>
          <radialGradient id="${pg}" cx="35%" cy="32%" r="70%">
            <stop offset="0%" stop-color="#fff7ed" />
            <stop offset="72%" stop-color="#fed7aa" />
            <stop offset="100%" stop-color="#fb923c" />
          </radialGradient>
        </defs>
        <path d="M26 42 Q60 36 94 42 Q60 49 26 42 Z" fill="rgba(15,23,42,0.2)" />
        <path d="M30 41 C30 16 90 16 90 41 Z" fill="url(#${bg})" stroke="#7c2d12" stroke-width="1.9" stroke-linejoin="round" />
        <path d="M44 25 V37 M54 22 V37 M66 22 V37 M76 25 V37" stroke="#7c2d12" stroke-opacity="0.24" stroke-width="1.4" stroke-linecap="round" />
        <path d="M37 31 C40 24 47 21 54 21" fill="none" stroke="#ffedd5" stroke-width="2.4" stroke-linecap="round" opacity="0.5" />
        <rect x="26" y="34" width="68" height="11.5" rx="5.7" fill="url(#${cg})" stroke="#7c2d12" stroke-width="1.8" />
        <path d="M36 36.5 V43 M46 36.5 V43 M56 36.5 V43 M66 36.5 V43 M76 36.5 V43 M84 36.5 V43" stroke="#9a3412" stroke-opacity="0.32" stroke-width="1.3" stroke-linecap="round" />
        <path d="M33 36.5 H68" stroke="#fff7ed" stroke-width="1.6" stroke-linecap="round" opacity="0.52" />
        <path d="M60 9 C64 9 67 12 66 15 C69 18 67 22 63 22 C61 24 58 24 56 22 C52 22 51 18 54 15 C53 12 56 9 60 9 Z" fill="url(#${pg})" stroke="#7c2d12" stroke-width="1.5" stroke-linejoin="round" />
        <circle cx="58" cy="14" r="2" fill="#fff" opacity="0.88" />
      </g>`;
    }
    case 'hat_beret': {
      const bg = nextId('beret_g');
      return `<g class="pet-acc-hat">
        <defs>
          <radialGradient id="${bg}" cx="36%" cy="28%" r="74%">
            <stop offset="0%" stop-color="#fb7185" />
            <stop offset="48%" stop-color="#e11d48" />
            <stop offset="100%" stop-color="#881337" />
          </radialGradient>
        </defs>
        <path d="M34 40 Q58 34 80 39 Q56 46 34 40 Z" fill="rgba(15,23,42,0.2)" />
        <path d="M32 39 C36 33 76 28 80 34 L79 39 Q56 44 33 42 Z" fill="#4c0519" stroke="#310310" stroke-width="1.2" stroke-linejoin="round" />
        <path d="M51 20 Q53 12 57 17" stroke="#4c0519" stroke-width="3.2" stroke-linecap="round" fill="none" />
        <ellipse cx="56" cy="30" rx="30" ry="12.5" transform="rotate(-11 56 30)" fill="url(#${bg})" stroke="#4c0519" stroke-width="1.9" />
        <path d="M34 27 C40 19 52 17 65 19" fill="none" stroke="#fecdd3" stroke-width="2.6" stroke-linecap="round" opacity="0.56" />
        <ellipse cx="44" cy="24" rx="7" ry="2.8" transform="rotate(-16 44 24)" fill="#fff1f2" opacity="0.38" />
      </g>`;
    }
    case 'hat_frog': {
      const fg = nextId('frg_hat');
      return `<g class="pet-acc-hat">
        <defs>
          <linearGradient id="${fg}" x1="28" y1="16" x2="92" y2="44" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#86efac" />
            <stop offset="48%" stop-color="#22c55e" />
            <stop offset="100%" stop-color="#15803d" />
          </linearGradient>
        </defs>
        <path d="M27 41 Q60 36 93 41 Q60 48 27 41 Z" fill="rgba(15,23,42,0.22)" />
        <circle cx="42" cy="24" r="9.5" fill="url(#${fg})" stroke="#14532d" stroke-width="1.8" />
        <circle cx="42" cy="24" r="5.6" fill="#fff" stroke="#14532d" stroke-width="1" />
        <circle cx="42.5" cy="24" r="3" fill="#0f172a" />
        <circle cx="41" cy="22.4" r="1.2" fill="#fff" />
        <circle cx="78" cy="24" r="9.5" fill="url(#${fg})" stroke="#14532d" stroke-width="1.8" />
        <circle cx="78" cy="24" r="5.6" fill="#fff" stroke="#14532d" stroke-width="1" />
        <circle cx="77.5" cy="24" r="3" fill="#0f172a" />
        <circle cx="76" cy="22.4" r="1.2" fill="#fff" />
        <path d="M26 42 C26 26 94 26 94 42 Q60 46 26 42 Z" fill="url(#${fg})" stroke="#14532d" stroke-width="1.9" stroke-linejoin="round" />
        <ellipse cx="40" cy="37" rx="4.5" ry="2.4" fill="#fb7185" opacity="0.58" />
        <ellipse cx="80" cy="37" rx="4.5" ry="2.4" fill="#fb7185" opacity="0.58" />
        <path d="M55 37 Q60 40 65 37" fill="none" stroke="#14532d" stroke-width="1.4" stroke-linecap="round" />
        <ellipse cx="60" cy="31" rx="8" ry="2.6" fill="#dcfce7" opacity="0.48" />
      </g>`;
    }
    case 'hat_cat_ears': {
      const eg = nextId('cear_g');
      return `<g class="pet-acc-hat">
        <defs>
          <linearGradient id="${eg}" x1="26" y1="12" x2="94" y2="42" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#f9a8d4" />
            <stop offset="52%" stop-color="#ec4899" />
            <stop offset="100%" stop-color="#9d174d" />
          </linearGradient>
        </defs>
        <path d="M31 39 Q60 28 89 39" fill="none" stroke="#831843" stroke-width="4.6" stroke-linecap="round" />
        <path d="M31 38 Q60 27 89 38" fill="none" stroke="#f9a8d4" stroke-width="1.8" stroke-linecap="round" />
        <path d="M29 41 C24 30 22 17 26 13 C33 14 44 25 51 34 Z" fill="url(#${eg})" stroke="#831843" stroke-width="1.8" stroke-linejoin="round" />
        <path d="M32 36 C30 29 29 22 31 20 C35 22 41 28 45 33 Z" fill="#fce7f3" />
        <path d="M33 34 Q36 30 35 26" fill="none" stroke="#f472b6" stroke-width="1.4" stroke-linecap="round" opacity="0.7" />
        <path d="M91 41 C96 30 98 17 94 13 C87 14 76 25 69 34 Z" fill="url(#${eg})" stroke="#831843" stroke-width="1.8" stroke-linejoin="round" />
        <path d="M88 36 C90 29 91 22 89 20 C85 22 79 28 75 33 Z" fill="#fce7f3" />
        <path d="M87 34 Q84 30 85 26" fill="none" stroke="#f472b6" stroke-width="1.4" stroke-linecap="round" opacity="0.7" />
        <circle cx="48" cy="31" r="2.2" fill="#fde047" stroke="#b45309" stroke-width="0.9" />
        <circle cx="72" cy="31" r="2.2" fill="#fde047" stroke="#b45309" stroke-width="0.9" />
      </g>`;
    }
    case 'hat_wizard': {
      const wg = nextId('wiz_g');
      const bg = nextId('wiz_brim');
      return `<g class="pet-acc-hat">
        <defs>
          <linearGradient id="${wg}" x1="36" y1="2" x2="88" y2="40" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#c084fc" />
            <stop offset="46%" stop-color="#7c3aed" />
            <stop offset="100%" stop-color="#3b0764" />
          </linearGradient>
          <linearGradient id="${bg}" x1="20" y1="34" x2="100" y2="46" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#6d28d9" />
            <stop offset="50%" stop-color="#5b21b6" />
            <stop offset="100%" stop-color="#2e1065" />
          </linearGradient>
        </defs>
        <ellipse cx="60" cy="40" rx="37" ry="9" fill="rgba(15,23,42,0.26)" />
        <ellipse cx="60" cy="39" rx="36" ry="8.5" fill="url(#${bg})" stroke="#2e1065" stroke-width="1.9" />
        <path d="M35 38 C39 20 49 10 66 2 C63 10 74 16 78 24 C81 30 82 35 85 38 Z" fill="url(#${wg})" stroke="#2e1065" stroke-width="1.9" stroke-linejoin="round" />
        <path d="M38 33 Q60 28 82 33 L84 37 Q60 32 36 37 Z" fill="#f59e0b" stroke="#78350f" stroke-width="1.2" stroke-linejoin="round" />
        <rect x="55" y="29" width="10" height="7" rx="2" fill="#fef08a" stroke="#78350f" stroke-width="1.2" />
        <path d="M56 17 l1.6 -4 l1.6 4 l4 1.6 l-4 1.6 l-1.6 4 l-1.6 -4 l-4 -1.6 z" fill="#fde047" />
        <circle cx="48" cy="24" r="1.9" fill="#fef08a" opacity="0.9" />
        <circle cx="68" cy="11" r="1.7" fill="#e9d5ff" opacity="0.92" />
        <path d="M41 30 C44 21 50 15 57 10" fill="none" stroke="#e9d5ff" stroke-width="2" stroke-linecap="round" opacity="0.45" />
      </g>`;
    }
    case 'hat_viking': {
      const vg = nextId('vik_g');
      const hg = nextId('vik_horn');
      return `<g class="pet-acc-hat">
        <defs>
          <linearGradient id="${vg}" x1="28" y1="18" x2="92" y2="44" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#e2e8f0" />
            <stop offset="48%" stop-color="#94a3b8" />
            <stop offset="100%" stop-color="#475569" />
          </linearGradient>
          <linearGradient id="${hg}" x1="10" y1="10" x2="36" y2="36" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#fffbeb" />
            <stop offset="65%" stop-color="#fde68a" />
            <stop offset="100%" stop-color="#d97706" />
          </linearGradient>
        </defs>
        <path d="M31 35 C16 32 10 20 18 8 C20 19 25 26 36 27 Z" fill="url(#${hg})" stroke="#78350f" stroke-width="1.6" stroke-linejoin="round" />
        <path d="M89 35 C104 32 110 20 102 8 C100 19 95 26 84 27 Z" fill="url(#${hg})" stroke="#78350f" stroke-width="1.6" stroke-linejoin="round" />
        <path d="M29 40 C29 19 91 19 91 40 Z" fill="url(#${vg})" stroke="#1e293b" stroke-width="1.9" stroke-linejoin="round" />
        <rect x="57" y="21" width="6" height="19" rx="2.5" fill="#fbbf24" stroke="#78350f" stroke-width="1.2" />
        <rect x="27" y="36" width="66" height="6.5" rx="3.2" fill="#f59e0b" stroke="#78350f" stroke-width="1.5" />
        <circle cx="35" cy="39.2" r="1.4" fill="#fef3c7" />
        <circle cx="46" cy="39.2" r="1.4" fill="#fef3c7" />
        <circle cx="74" cy="39.2" r="1.4" fill="#fef3c7" />
        <circle cx="85" cy="39.2" r="1.4" fill="#fef3c7" />
        <ellipse cx="45" cy="27" rx="8" ry="2.8" transform="rotate(-18 45 27)" fill="#fff" opacity="0.45" />
      </g>`;
    }
    case 'hat_stars_band': {
      const sg = nextId('sband_g');
      return `<g class="pet-acc-hat">
        <defs>
          <linearGradient id="${sg}" x1="28" y1="36" x2="92" y2="26" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#38bdf8" />
            <stop offset="50%" stop-color="#a855f7" />
            <stop offset="100%" stop-color="#f472b6" />
          </linearGradient>
        </defs>
        <path d="M30 39 Q60 22 90 39" fill="none" stroke="#1e1b4b" stroke-width="6.4" stroke-linecap="round" />
        <path d="M30 39 Q60 22 90 39" fill="none" stroke="url(#${sg})" stroke-width="3.6" stroke-linecap="round" />
        <line x1="42" y1="29" x2="36" y2="16" stroke="#bae6fd" stroke-width="2" stroke-linecap="round" />
        <line x1="78" y1="29" x2="84" y2="16" stroke="#f5d0fe" stroke-width="2" stroke-linecap="round" />
        <path d="M35 8 l2.4 5.5 l5.8 0.8 l-4.2 4 l1 5.8 l-5 -2.7 l-5 2.7 l1 -5.8 l-4.2 -4 l5.8 -0.8 z" fill="#fde047" stroke="#b45309" stroke-width="1.1" stroke-linejoin="round" />
        <path d="M85 8 l2.4 5.5 l5.8 0.8 l-4.2 4 l1 5.8 l-5 -2.7 l-5 2.7 l1 -5.8 l-4.2 -4 l5.8 -0.8 z" fill="#7dd3fc" stroke="#0369a1" stroke-width="1.1" stroke-linejoin="round" />
        <path d="M60 18 l1.8 -4.4 l1.8 4.4 l4.4 1.8 l-4.4 1.8 l-1.8 4.4 l-1.8 -4.4 l-4.4 -1.8 z" fill="#fff" stroke="#a855f7" stroke-width="1" />
      </g>`;
    }
    case 'hat_astro': {
      const ag = nextId('astro_g');
      return `<g class="pet-acc-hat">
        <defs>
          <radialGradient id="${ag}" cx="34%" cy="28%" r="72%">
            <stop offset="0%" stop-color="rgba(255,255,255,0.42)" />
            <stop offset="48%" stop-color="rgba(125,211,252,0.14)" />
            <stop offset="100%" stop-color="rgba(14,165,233,0.28)" />
          </radialGradient>
        </defs>
        <circle cx="60" cy="64" r="46.5" fill="url(#${ag})" stroke="#e0f2fe" stroke-width="2.6" opacity="0.92" />
        <circle cx="60" cy="64" r="48.5" fill="none" stroke="#38bdf8" stroke-width="1.4" opacity="0.62" />
        <path d="M27 43 Q39 23 63 22" fill="none" stroke="rgba(255,255,255,0.72)" stroke-width="3.6" stroke-linecap="round" />
        <circle cx="24" cy="50" r="2.6" fill="#fff" opacity="0.68" />
        <path d="M31 99 Q60 109 89 99 Q91 106 85 109 Q60 117 35 109 Q29 106 31 99 Z" fill="#e2e8f0" stroke="#334155" stroke-width="1.6" stroke-linejoin="round" />
        <rect x="47" y="102" width="26" height="5" rx="2.5" fill="#f97316" stroke="#7c2d12" stroke-width="1" />
      </g>`;
    }
    case 'hat_halo': {
      const hg = nextId('halo_g');
      return `<g class="pet-acc-hat pet-halo-float">
        <defs>
          <linearGradient id="${hg}" x1="32" y1="14" x2="88" y2="14" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#f59e0b" />
            <stop offset="48%" stop-color="#fef08a" />
            <stop offset="100%" stop-color="#f59e0b" />
          </linearGradient>
        </defs>
        <ellipse cx="60" cy="14" rx="27" ry="8" fill="none" stroke="#fef08a" stroke-width="8" opacity="0.26" />
        <ellipse cx="60" cy="14" rx="25" ry="6.4" fill="none" stroke="#b45309" stroke-width="6.4" />
        <ellipse cx="60" cy="14" rx="25" ry="6.4" fill="none" stroke="url(#${hg})" stroke-width="4.2" />
        <ellipse cx="60" cy="13.4" rx="24.5" ry="5.6" fill="none" stroke="#fffef2" stroke-width="1.4" opacity="0.92" />
        <path d="M32 8 l1.3 -3.4 l1.3 3.4 l3.4 1.3 l-3.4 1.3 l-1.3 3.4 l-1.3 -3.4 l-3.4 -1.3 z" fill="#fffbeb" />
        <path d="M88 18 l1.1 -2.8 l1.1 2.8 l2.8 1.1 l-2.8 1.1 l-1.1 2.8 l-1.1 -2.8 l-2.8 -1.1 z" fill="#fde047" />
      </g>`;
    }
    case 'hat_horns_neon': {
      const h1 = nextId('nh_l');
      const h2 = nextId('nh_r');
      return `<g class="pet-acc-hat">
        <defs>
          <linearGradient id="${h1}" x1="20" y1="6" x2="48" y2="38" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#fdf4ff" />
            <stop offset="35%" stop-color="#e879f9" />
            <stop offset="100%" stop-color="#a21caf" />
          </linearGradient>
          <linearGradient id="${h2}" x1="100" y1="6" x2="72" y2="38" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#ecfeff" />
            <stop offset="35%" stop-color="#22d3ee" />
            <stop offset="100%" stop-color="#0e7490" />
          </linearGradient>
        </defs>
        <path d="M38 39 C20 26 18 12 29 5 C36 16 41 25 49 34 Z" fill="url(#${h1})" stroke="#701a75" stroke-width="1.8" stroke-linejoin="round" />
        <path d="M29 15 Q35 18 39 20 M33 24 Q39 26 43 27" fill="none" stroke="#fdf4ff" stroke-width="1.3" stroke-linecap="round" opacity="0.78" />
        <path d="M82 39 C100 26 102 12 91 5 C84 16 79 25 71 34 Z" fill="url(#${h2})" stroke="#155e75" stroke-width="1.8" stroke-linejoin="round" />
        <path d="M91 15 Q85 18 81 20 M87 24 Q81 26 77 27" fill="none" stroke="#ecfeff" stroke-width="1.3" stroke-linecap="round" opacity="0.78" />
      </g>`;
    }
    case 'hat_crown': {
      const cg = nextId('crn_g');
      return `<g class="pet-acc-hat">
        <defs>
          <linearGradient id="${cg}" x1="34" y1="10" x2="86" y2="40" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#fef08a" />
            <stop offset="46%" stop-color="#f59e0b" />
            <stop offset="100%" stop-color="#b45309" />
          </linearGradient>
        </defs>
        <path d="M36 39 Q60 34 84 39 Q60 46 36 39 Z" fill="rgba(15,23,42,0.24)" />
        <path d="M40 36 C44 19 76 19 80 36 Z" fill="#dc2626" stroke="#7f1d1d" stroke-width="1.4" />
        <path d="M35 39 L37 15 L50 26 L60 10 L70 26 L83 15 L85 39 Q60 43 35 39 Z" fill="url(#${cg})" stroke="#78350f" stroke-width="1.9" stroke-linejoin="round" />
        <circle cx="37" cy="14" r="3" fill="#fef08a" stroke="#78350f" stroke-width="1.2" />
        <circle cx="60" cy="9" r="3.4" fill="#fffbeb" stroke="#78350f" stroke-width="1.2" />
        <circle cx="83" cy="14" r="3" fill="#fef08a" stroke="#78350f" stroke-width="1.2" />
        <path d="M36 34 Q60 38 84 34 L85 39 Q60 43 35 39 Z" fill="#d97706" stroke="#78350f" stroke-width="1.4" />
        <polygon points="60,21 64.5,27 60,33 55.5,27" fill="#ef4444" stroke="#7f1d1d" stroke-width="1.1" />
        <circle cx="58.7" cy="25.2" r="1.2" fill="#fecaca" />
        <circle cx="44" cy="31" r="2.8" fill="#38bdf8" stroke="#0c4a6e" stroke-width="1" />
        <circle cx="76" cy="31" r="2.8" fill="#34d399" stroke="#065f46" stroke-width="1" />
        <path d="M40 36 Q60 39 78 36" fill="none" stroke="#fef9c3" stroke-width="1.2" stroke-linecap="round" opacity="0.65" />
      </g>`;
    }
    case 'hat_cosmic_tiara': {
      const tg = nextId('tiara_g');
      return `<g class="pet-acc-hat pet-halo-float">
        <defs>
          <linearGradient id="${tg}" x1="30" y1="6" x2="90" y2="38" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#f5d0fe" />
            <stop offset="48%" stop-color="#a855f7" />
            <stop offset="100%" stop-color="#4c1d95" />
          </linearGradient>
        </defs>
        <path d="M32 39 L40 21 L50 28 L60 6 L70 28 L80 21 L88 39 Q60 30 32 39 Z" fill="url(#${tg})" stroke="#f5d0fe" stroke-width="1.7" stroke-linejoin="round" />
        <path d="M36 37 Q60 28 84 37" fill="none" stroke="#e9d5ff" stroke-width="1.6" stroke-linecap="round" opacity="0.82" />
        <path d="M60 13 l2.2 -5 l2.2 5 l5 2.2 l-5 2.2 l-2.2 5 l-2.2 -5 l-5 -2.2 z" fill="#fde047" stroke="#b45309" stroke-width="0.9" />
        <circle cx="44" cy="27" r="2.4" fill="#7dd3fc" stroke="#fff" stroke-width="0.9" />
        <circle cx="76" cy="27" r="2.4" fill="#f9a8d4" stroke="#fff" stroke-width="0.9" />
        <circle cx="60" cy="29" r="3" fill="#fff" stroke="#7c3aed" stroke-width="1.1" />
      </g>`;
    }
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
        <path d="M74 14 C88 16 97 22 99 30 C92 31 85 28 80 22 Z" fill="#7f1d1d" stroke="#7f1d1d" stroke-width="1.2" stroke-linejoin="round" />
        <path d="M27 38 C28 15 47 4 65 7 C79 9 91 17 97 29 L83 31 C78 24 73 20 69 20 C75 24 81 30 85 38 Z" fill="url(#${hg})" stroke="#7f1d1d" stroke-width="2" stroke-linejoin="round" />
        <path d="M58 17 C67 16 74 20 79 28" fill="none" stroke="#7f1d1d" stroke-width="2.2" stroke-linecap="round" opacity="0.45" />
        <path d="M62 22 C69 21 75 25 80 33" fill="none" stroke="#450a0a" stroke-width="1.2" stroke-linecap="round" opacity="0.28" />
        <path d="M35 30 C39 16 50 11 61 12" fill="none" stroke="#fda4af" stroke-width="3" stroke-linecap="round" opacity="0.5" />
        <path d="M40 21 C44 15 51 12 57 12.5" fill="none" stroke="#fff1f2" stroke-width="1.3" stroke-linecap="round" opacity="0.65" />
        <path d="M24 39 Q56 34 88 39 Q56 47 24 39 Z" fill="rgba(15,23,42,0.22)" />
        <path d="M23 39 C20 35 23 30 29 31 C33 27 40 28 44 30 C50 26 60 26 66 30 C72 28 79 28 83 31 C89 31 92 36 89 40 C89 44 82 46 77 44 C71 46 64 45 60 43 C54 46 46 46 41 43 C35 46 27 45 25 42 C22 41 22 40 23 39 Z" fill="url(#${fg})" stroke="#94a3b8" stroke-width="1.5" stroke-linejoin="round" />
        <path d="M31 33 Q40 31 48 32 M62 32 Q71 31 79 33" fill="none" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" opacity="0.92" />
        <path d="M37 40 Q40 42 43 40 M55 39 Q58 41 61 39 M71 40 Q74 42 77 40" fill="none" stroke="#cbd5e1" stroke-width="1.1" stroke-linecap="round" />
        <path d="M97 22 C101 21 105 24 104 28 C107 31 105 36 101 36 C99 39 94 39 92 36 C88 35 87 30 90 27 C90 23 94 21 97 22 Z" fill="url(#${pg})" stroke="#94a3b8" stroke-width="1.5" stroke-linejoin="round" />
        <circle cx="95" cy="27" r="2.2" fill="#ffffff" opacity="0.9" />
      </g>`;
    }
    case 'hat_reindeer': {
      const ag = nextId('rant_g');
      return `<g class="pet-acc-hat">
        <defs>
          <linearGradient id="${ag}" x1="18" y1="6" x2="102" y2="38" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#fde68a" />
            <stop offset="45%" stop-color="#b45309" />
            <stop offset="100%" stop-color="#78350f" />
          </linearGradient>
        </defs>
        <path d="M44 37 L32 22 L17 20 L29 14 L27 5 L37 14 L42 7 L43 20 L50 35 Z" fill="url(#${ag})" stroke="#451a03" stroke-width="1.5" stroke-linejoin="round" />
        <path d="M76 37 L88 22 L103 20 L91 14 L93 5 L83 14 L78 7 L77 20 L70 35 Z" fill="url(#${ag})" stroke="#451a03" stroke-width="1.5" stroke-linejoin="round" />
        <path d="M44 36 Q60 27 76 36" fill="none" stroke="#991b1b" stroke-width="5.2" stroke-linecap="round" />
        <path d="M44 35.5 Q60 26.5 76 35.5" fill="none" stroke="#ef4444" stroke-width="2.8" stroke-linecap="round" />
        <path d="M35 39 C26 33 22 28 24 25 C30 25 37 29 42 35 Z" fill="#b45309" stroke="#451a03" stroke-width="1.4" stroke-linejoin="round" />
        <path d="M34 36 C29 33 27 30 28 29 C32 29 35 31 38 35 Z" fill="#fed7aa" opacity="0.88" />
        <path d="M85 39 C94 33 98 28 96 25 C90 25 83 29 78 35 Z" fill="#b45309" stroke="#451a03" stroke-width="1.4" stroke-linejoin="round" />
        <path d="M86 36 C91 33 93 30 92 29 C88 29 85 31 82 35 Z" fill="#fed7aa" opacity="0.88" />
        <circle cx="60" cy="30" r="4.8" fill="#fbbf24" stroke="#78350f" stroke-width="1.3" />
        <circle cx="58.7" cy="28.7" r="1.3" fill="#fffbeb" opacity="0.88" />
        <circle cx="60" cy="31.5" r="1" fill="#78350f" />
      </g>`;
    }
    case 'hat_elf': {
      const eg = nextId('elf_g');
      return `<g class="pet-acc-hat">
        <defs>
          <linearGradient id="${eg}" x1="28" y1="6" x2="94" y2="42" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#4ade80" />
            <stop offset="50%" stop-color="#16a34a" />
            <stop offset="100%" stop-color="#14532d" />
          </linearGradient>
        </defs>
        <path d="M27 42 Q60 36 93 42 Q60 48 27 42 Z" fill="rgba(15,23,42,0.2)" />
        <path d="M28 40 C34 15 68 6 95 14 C84 22 81 30 89 40 Z" fill="url(#${eg})" stroke="#14532d" stroke-width="1.9" stroke-linejoin="round" />
        <path d="M38 30 C44 19 56 14 70 13" fill="none" stroke="#bbf7d0" stroke-width="2.4" stroke-linecap="round" opacity="0.48" />
        <path d="M26 36 L34 27 L42 36 L51 27 L60 36 L69 27 L78 36 L86 27 L94 36 L89 44 L31 44 Z" fill="#dc2626" stroke="#7f1d1d" stroke-width="1.6" stroke-linejoin="round" />
        <circle cx="34" cy="27" r="2.2" fill="#fde047" stroke="#b45309" stroke-width="0.9" />
        <circle cx="51" cy="27" r="2.2" fill="#fde047" stroke="#b45309" stroke-width="0.9" />
        <circle cx="69" cy="27" r="2.2" fill="#fde047" stroke="#b45309" stroke-width="0.9" />
        <circle cx="86" cy="27" r="2.2" fill="#fde047" stroke="#b45309" stroke-width="0.9" />
        <circle cx="95" cy="14" r="6" fill="#fde047" stroke="#b45309" stroke-width="1.5" />
        <circle cx="93.2" cy="12.2" r="1.8" fill="#fffbeb" opacity="0.9" />
      </g>`;
    }
    case 'hat_holly': {
      const wg = nextId('holly_g');
      return `<g class="pet-acc-hat pet-halo-float">
        <defs>
          <linearGradient id="${wg}" x1="30" y1="14" x2="90" y2="32" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#4ade80" />
            <stop offset="50%" stop-color="#16a34a" />
            <stop offset="100%" stop-color="#14532d" />
          </linearGradient>
        </defs>
        <ellipse cx="60" cy="23" rx="27" ry="9.5" fill="none" stroke="#14532d" stroke-width="8.5" stroke-dasharray="11 5" stroke-linecap="round" />
        <ellipse cx="60" cy="23" rx="27" ry="9.5" fill="none" stroke="url(#${wg})" stroke-width="5.2" stroke-dasharray="9 6" stroke-linecap="round" />
        <ellipse cx="60" cy="22.5" rx="26.5" ry="8.8" fill="none" stroke="#bbf7d0" stroke-width="1.5" stroke-dasharray="4 11" stroke-linecap="round" opacity="0.7" />
        <path d="M51 32 L46 39 L53 36 L55 41 L58 33 Z" fill="#dc2626" stroke="#7f1d1d" stroke-width="1.1" stroke-linejoin="round" />
        <path d="M69 32 L74 39 L67 36 L65 41 L62 33 Z" fill="#dc2626" stroke="#7f1d1d" stroke-width="1.1" stroke-linejoin="round" />
        <path d="M60 30 L48 25 Q46 31 49 36 Z" fill="#ef4444" stroke="#7f1d1d" stroke-width="1.3" stroke-linejoin="round" />
        <path d="M60 30 L72 25 Q74 31 71 36 Z" fill="#ef4444" stroke="#7f1d1d" stroke-width="1.3" stroke-linejoin="round" />
        <circle cx="60" cy="30" r="3.4" fill="#fca5a5" stroke="#7f1d1d" stroke-width="1.1" />
        <circle cx="55.5" cy="18" r="3.2" fill="#ef4444" stroke="#7f1d1d" stroke-width="0.9" />
        <circle cx="64.5" cy="18" r="3.2" fill="#ef4444" stroke="#7f1d1d" stroke-width="0.9" />
        <circle cx="60" cy="13.5" r="3.4" fill="#dc2626" stroke="#7f1d1d" stroke-width="0.9" />
        <circle cx="58.9" cy="12.4" r="1.1" fill="#fecaca" />
      </g>`;
    }
    default:
      return '';
  }
}

function renderAccessoryGlasses(glassesId, cy = 68) {
  switch (glassesId) {
    case 'glasses_sun': {
      const lg = nextId('sun_l');
      return `<g class="pet-acc-glasses">
        <defs>
          <linearGradient id="${lg}" x1="36" y1="${cy - 9}" x2="84" y2="${cy + 6}" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#334155" />
            <stop offset="48%" stop-color="#0f172a" />
            <stop offset="100%" stop-color="#020617" />
          </linearGradient>
        </defs>
        <path d="M32 ${cy - 4} H37 M83 ${cy - 4} H88" stroke="#e2e8f0" stroke-width="2.2" stroke-linecap="round" />
        <path d="M36 ${cy - 8} H57 Q58 ${cy - 8} 58 ${cy - 6} L56 ${cy + 2} Q54 ${cy + 6} 47 ${cy + 6} Q38 ${cy + 6} 36 ${cy - 1} Z" fill="url(#${lg})" stroke="#f1f5f9" stroke-width="1.8" stroke-linejoin="round" />
        <path d="M63 ${cy - 8} H84 V${cy - 1} Q82 ${cy + 6} 73 ${cy + 6} Q66 ${cy + 6} 64 ${cy + 2} L62 ${cy - 6} Q62 ${cy - 8} 63 ${cy - 8} Z" fill="url(#${lg})" stroke="#f1f5f9" stroke-width="1.8" stroke-linejoin="round" />
        <path d="M56 ${cy - 4} Q60 ${cy - 7} 64 ${cy - 4}" fill="none" stroke="#f1f5f9" stroke-width="2.2" stroke-linecap="round" />
        <path d="M40 ${cy - 6} L46 ${cy + 3} M45 ${cy - 6} L49 ${cy} M66 ${cy - 6} L72 ${cy + 3} M71 ${cy - 6} L75 ${cy}" stroke="rgba(255,255,255,0.44)" stroke-width="1.8" stroke-linecap="round" />
        <circle cx="38" cy="${cy - 5}" r="1.2" fill="#fbbf24" />
        <circle cx="82" cy="${cy - 5}" r="1.2" fill="#fbbf24" />
      </g>`;
    }
    case 'glasses_round': {
      const rg = nextId('rnd_l');
      return `<g class="pet-acc-glasses">
        <defs>
          <radialGradient id="${rg}" cx="35%" cy="30%" r="72%">
            <stop offset="0%" stop-color="rgba(255,255,255,0.42)" />
            <stop offset="100%" stop-color="rgba(186,230,253,0.16)" />
          </radialGradient>
        </defs>
        <path d="M35 ${cy - 1} H39 M81 ${cy - 1} H85" stroke="#94a3b8" stroke-width="2" stroke-linecap="round" />
        <circle cx="48.5" cy="${cy - 1}" r="10" fill="url(#${rg})" stroke="#475569" stroke-width="3.2" />
        <circle cx="48.5" cy="${cy - 1}" r="10" fill="none" stroke="#fde68a" stroke-width="1.6" />
        <circle cx="71.5" cy="${cy - 1}" r="10" fill="url(#${rg})" stroke="#475569" stroke-width="3.2" />
        <circle cx="71.5" cy="${cy - 1}" r="10" fill="none" stroke="#fde68a" stroke-width="1.6" />
        <path d="M58 ${cy - 2} Q60 ${cy - 6} 62 ${cy - 2}" fill="none" stroke="#fde68a" stroke-width="2" stroke-linecap="round" />
        <path d="M42 ${cy - 6} Q45 ${cy - 9} 49 ${cy - 8} M65 ${cy - 6} Q68 ${cy - 9} 72 ${cy - 8}" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity="0.72" />
      </g>`;
    }
    case 'glasses_heart': {
      const hg = nextId('hrt_g');
      return `<g class="pet-acc-glasses">
        <defs>
          <linearGradient id="${hg}" x1="36" y1="${cy - 12}" x2="84" y2="${cy + 8}" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="rgba(253,164,175,0.88)" />
            <stop offset="52%" stop-color="rgba(244,63,94,0.72)" />
            <stop offset="100%" stop-color="rgba(190,18,60,0.76)" />
          </linearGradient>
        </defs>
        <path d="M47 ${cy + 8} C34 ${cy - 1} 34 ${cy - 12} 42 ${cy - 11} C45 ${cy - 11} 47 ${cy - 8} 47 ${cy - 6} C47 ${cy - 8} 49 ${cy - 11} 52 ${cy - 11} C60 ${cy - 12} 60 ${cy - 1} 47 ${cy + 8} Z" fill="url(#${hg})" stroke="#fff1f2" stroke-width="2" stroke-linejoin="round" />
        <path d="M73 ${cy + 8} C60 ${cy - 1} 60 ${cy - 12} 68 ${cy - 11} C71 ${cy - 11} 73 ${cy - 8} 73 ${cy - 6} C73 ${cy - 8} 75 ${cy - 11} 78 ${cy - 11} C86 ${cy - 12} 86 ${cy - 1} 73 ${cy + 8} Z" fill="url(#${hg})" stroke="#fff1f2" stroke-width="2" stroke-linejoin="round" />
        <path d="M57 ${cy - 3} Q60 ${cy - 6} 63 ${cy - 3}" fill="none" stroke="#fff1f2" stroke-width="2.2" stroke-linecap="round" />
        <circle cx="42" cy="${cy - 6}" r="1.8" fill="#fff" opacity="0.72" />
        <circle cx="68" cy="${cy - 6}" r="1.8" fill="#fff" opacity="0.72" />
      </g>`;
    }
    case 'glasses_3d':
      return `<g class="pet-acc-glasses">
        <path d="M35 ${cy - 8} H85 V${cy + 6} H67 Q60 ${cy + 1} 53 ${cy + 6} H35 Z" fill="#f8fafc" stroke="#1e293b" stroke-width="1.9" stroke-linejoin="round" />
        <path d="M35 ${cy - 8} H43 V${cy - 4} H35 Z M77 ${cy - 8} H85 V${cy - 4} H77 Z" fill="#e2e8f0" opacity="0.8" />
        <rect x="38.5" y="${cy - 5}" width="18" height="8" rx="1.6" fill="rgba(239,68,68,0.88)" stroke="#7f1d1d" stroke-width="1" />
        <rect x="63.5" y="${cy - 5}" width="18" height="8" rx="1.6" fill="rgba(6,182,212,0.88)" stroke="#155e75" stroke-width="1" />
        <path d="M41 ${cy - 3.5} L45 ${cy + 1.5} M66 ${cy - 3.5} L70 ${cy + 1.5}" stroke="#fff" stroke-width="1.5" stroke-linecap="round" opacity="0.65" />
      </g>`;
    case 'glasses_pixel':
      return `<g class="pet-acc-glasses">
        <rect x="33" y="${cy - 8}" width="25" height="4" fill="#09090b" />
        <rect x="62" y="${cy - 8}" width="25" height="4" fill="#09090b" />
        <rect x="57" y="${cy - 7}" width="6" height="3.5" fill="#09090b" />
        <rect x="36" y="${cy - 4}" width="20" height="4" fill="#09090b" />
        <rect x="64" y="${cy - 4}" width="20" height="4" fill="#09090b" />
        <rect x="39" y="${cy}" width="14" height="4" fill="#09090b" />
        <rect x="67" y="${cy}" width="14" height="4" fill="#09090b" />
        <rect x="39" y="${cy - 6}" width="3.5" height="3" fill="#fff" />
        <rect x="43" y="${cy - 3}" width="3.5" height="3" fill="#94a3b8" />
        <rect x="67" y="${cy - 6}" width="3.5" height="3" fill="#fff" />
        <rect x="71" y="${cy - 3}" width="3.5" height="3" fill="#94a3b8" />
        <rect x="33" y="${cy - 8}" width="3" height="3" fill="#22d3ee" />
        <rect x="84" y="${cy - 8}" width="3" height="3" fill="#f472b6" />
      </g>`;
    case 'glasses_mask': {
      const mg = nextId('mask_g');
      return `<g class="pet-acc-glasses">
        <defs>
          <linearGradient id="${mg}" x1="30" y1="${cy - 12}" x2="90" y2="${cy + 10}" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#4f46e5" />
            <stop offset="48%" stop-color="#312e81" />
            <stop offset="100%" stop-color="#1e1b4b" />
          </linearGradient>
        </defs>
        <path d="M29 ${cy - 4} Q45 ${cy - 14} 60 ${cy - 4} Q75 ${cy - 14} 91 ${cy - 4} Q85 ${cy + 4} 75 ${cy + 7} Q66 ${cy + 9} 60 ${cy + 3} Q54 ${cy + 9} 45 ${cy + 7} Q35 ${cy + 4} 29 ${cy - 4} Z" fill="url(#${mg})" stroke="#c7d2fe" stroke-width="1.9" stroke-linejoin="round" />
        <path d="M40 ${cy - 1} Q47 ${cy - 6} 54 ${cy - 1} Q47 ${cy + 4} 40 ${cy - 1} Z" fill="#e0e7ff" stroke="#818cf8" stroke-width="1" />
        <path d="M66 ${cy - 1} Q73 ${cy - 6} 80 ${cy - 1} Q73 ${cy + 4} 66 ${cy - 1} Z" fill="#e0e7ff" stroke="#818cf8" stroke-width="1" />
        <path d="M60 ${cy - 4} L62 ${cy - 1} L60 ${cy + 2} L58 ${cy - 1} Z" fill="#fde047" />
      </g>`;
    }
    case 'glasses_visor': {
      const vg = nextId('vis_g');
      return `<g class="pet-acc-glasses">
        <defs>
          <linearGradient id="${vg}" x1="33" y1="${cy - 9}" x2="87" y2="${cy + 6}" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="rgba(56,189,248,0.72)" />
            <stop offset="50%" stop-color="rgba(34,211,238,0.52)" />
            <stop offset="100%" stop-color="rgba(168,85,247,0.68)" />
          </linearGradient>
        </defs>
        <path d="M32 ${cy - 8} H88 L85 ${cy + 2} Q72 ${cy + 7} 60 ${cy + 3} Q48 ${cy + 7} 35 ${cy + 2} Z" fill="url(#${vg})" stroke="#cffafe" stroke-width="2" stroke-linejoin="round" />
        <path d="M37 ${cy - 4.5} H68" stroke="#ecfeff" stroke-width="2.2" stroke-linecap="round" opacity="0.82" />
        <path d="M72 ${cy - 4.5} H79" stroke="#f0abfc" stroke-width="2" stroke-linecap="round" opacity="0.72" />
        <rect x="30" y="${cy - 6}" width="4" height="7" rx="2" fill="#22d3ee" stroke="#083344" stroke-width="1" />
        <rect x="86" y="${cy - 6}" width="4" height="7" rx="2" fill="#e879f9" stroke="#4a044e" stroke-width="1" />
      </g>`;
    }
    case 'glasses_star': {
      const sg = nextId('stgl_g');
      return `<g class="pet-acc-glasses">
        <defs>
          <linearGradient id="${sg}" x1="36" y1="${cy - 12}" x2="84" y2="${cy + 10}" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="rgba(254,240,138,0.88)" />
            <stop offset="52%" stop-color="rgba(250,204,21,0.72)" />
            <stop offset="100%" stop-color="rgba(245,158,11,0.78)" />
          </linearGradient>
        </defs>
        <path d="M46 ${cy - 12} l3.4 6.8 l7.5 1.1 l-5.4 5.3 l1.3 7.5 l-6.8 -3.6 l-6.8 3.6 l1.3 -7.5 l-5.4 -5.3 l7.5 -1.1 z" fill="url(#${sg})" stroke="#fef9c3" stroke-width="1.6" stroke-linejoin="round" />
        <path d="M74 ${cy - 12} l3.4 6.8 l7.5 1.1 l-5.4 5.3 l1.3 7.5 l-6.8 -3.6 l-6.8 3.6 l1.3 -7.5 l-5.4 -5.3 l7.5 -1.1 z" fill="url(#${sg})" stroke="#fef9c3" stroke-width="1.6" stroke-linejoin="round" />
        <line x1="56" y1="${cy - 3}" x2="64" y2="${cy - 3}" stroke="#fde047" stroke-width="2.2" stroke-linecap="round" />
        <circle cx="43" cy="${cy - 4}" r="1.5" fill="#fff" opacity="0.85" />
        <circle cx="71" cy="${cy - 4}" r="1.5" fill="#fff" opacity="0.85" />
      </g>`;
    }
    case 'glasses_monocle': {
      const mg = nextId('mon_g');
      return `<g class="pet-acc-glasses">
        <defs>
          <radialGradient id="${mg}" cx="35%" cy="30%" r="72%">
            <stop offset="0%" stop-color="rgba(255,255,255,0.45)" />
            <stop offset="100%" stop-color="rgba(253,230,138,0.16)" />
          </radialGradient>
        </defs>
        <path d="M81 ${cy + 2} Q88 ${cy + 15} 80 ${cy + 27}" fill="none" stroke="#f59e0b" stroke-width="1.8" stroke-dasharray="2.4 1.8" stroke-linecap="round" />
        <circle cx="80" cy="${cy + 27.5}" r="2.2" fill="#fde047" stroke="#92400e" stroke-width="0.9" />
        <circle cx="71.5" cy="${cy - 1}" r="10.8" fill="url(#${mg})" stroke="#78350f" stroke-width="3.6" />
        <circle cx="71.5" cy="${cy - 1}" r="10.8" fill="none" stroke="#fbbf24" stroke-width="2.1" />
        <path d="M65 ${cy - 6} Q68.5 ${cy - 9} 73 ${cy - 8}" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity="0.78" />
      </g>`;
    }
    case 'glasses_galaxy': {
      const gg = nextId('gal_g');
      return `<g class="pet-acc-glasses">
        <defs>
          <linearGradient id="${gg}" x1="32" y1="${cy - 10}" x2="88" y2="${cy + 8}" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="rgba(76,29,149,0.88)" />
            <stop offset="50%" stop-color="rgba(168,85,247,0.72)" />
            <stop offset="100%" stop-color="rgba(236,72,153,0.78)" />
          </linearGradient>
        </defs>
        <rect x="32" y="${cy - 9.5}" width="56" height="16" rx="8" fill="url(#${gg})" stroke="#f5d0fe" stroke-width="2.1" />
        <path d="M36 ${cy - 4} Q54 ${cy - 8} 76 ${cy - 3}" fill="none" stroke="rgba(255,255,255,0.48)" stroke-width="2" stroke-linecap="round" />
        <path d="M44 ${cy - 2} l1 -2.5 l1 2.5 l2.5 1 l-2.5 1 l-1 2.5 l-1 -2.5 l-2.5 -1 z" fill="#fde047" />
        <circle cx="62" cy="${cy - 3}" r="1.8" fill="#7dd3fc" />
        <circle cx="76" cy="${cy}" r="2" fill="#fff" />
        <circle cx="53" cy="${cy + 3}" r="1.2" fill="#f9a8d4" />
        <circle cx="69" cy="${cy + 2.5}" r="1.1" fill="#fde047" />
      </g>`;
    }
    case 'glasses_xmas':
      return `<g class="pet-acc-glasses">
        <rect x="34" y="${cy - 9.5}" width="22" height="15" rx="5.5" fill="rgba(220,38,38,0.62)" stroke="#f8fafc" stroke-width="2.3" />
        <rect x="64" y="${cy - 9.5}" width="22" height="15" rx="5.5" fill="rgba(22,163,74,0.62)" stroke="#f8fafc" stroke-width="2.3" />
        <path d="M56 ${cy - 2} Q60 ${cy - 5} 64 ${cy - 2}" fill="none" stroke="#f8fafc" stroke-width="2.6" stroke-linecap="round" />
        <path d="M37 ${cy - 6} L44 ${cy + 2.5} M77 ${cy - 6} L71 ${cy + 2.5}" stroke="#fff" stroke-width="1.9" stroke-linecap="round" opacity="0.68" />
        <circle cx="34" cy="${cy - 9.5}" r="3.2" fill="#dc2626" stroke="#7f1d1d" stroke-width="1" />
        <circle cx="86" cy="${cy - 9.5}" r="3.2" fill="#16a34a" stroke="#14532d" stroke-width="1" />
        <circle cx="60" cy="${cy - 4}" r="2" fill="#fde047" stroke="#b45309" stroke-width="0.9" />
      </g>`;
    case 'glasses_santa_beard': {
      const bg = nextId('sbrd_g');
      return `<g class="pet-acc-glasses">
        <defs>
          <linearGradient id="${bg}" x1="60" y1="${cy + 4}" x2="60" y2="${cy + 36}" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#ffffff" />
            <stop offset="68%" stop-color="#f1f5f9" />
            <stop offset="100%" stop-color="#cbd5e1" />
          </linearGradient>
        </defs>
        <path d="M32 ${cy + 8} C31 ${cy + 22} 39 ${cy + 30} 48 ${cy + 30} C52 ${cy + 36} 68 ${cy + 36} 72 ${cy + 30} C81 ${cy + 30} 89 ${cy + 22} 88 ${cy + 8} Q74 ${cy + 14} 60 ${cy + 11} Q46 ${cy + 14} 32 ${cy + 8} Z" fill="url(#${bg})" stroke="#94a3b8" stroke-width="1.7" stroke-linejoin="round" />
        <path d="M44 ${cy + 21} Q48 ${cy + 25} 52 ${cy + 22} M68 ${cy + 22} Q72 ${cy + 25} 76 ${cy + 21}" fill="none" stroke="#cbd5e1" stroke-width="1.3" stroke-linecap="round" />
        <path d="M37 ${cy + 11} C44 ${cy + 2} 55 ${cy + 4} 60 ${cy + 9} C65 ${cy + 4} 76 ${cy + 2} 83 ${cy + 11} C76 ${cy + 18} 66 ${cy + 17} 60 ${cy + 12.5} C54 ${cy + 17} 44 ${cy + 18} 37 ${cy + 11} Z" fill="#ffffff" stroke="#94a3b8" stroke-width="1.5" stroke-linejoin="round" />
        <circle cx="60" cy="${cy + 6.5}" r="4.6" fill="#ef4444" stroke="#7f1d1d" stroke-width="1.2" />
        <ellipse cx="58.4" cy="${cy + 5}" rx="1.6" ry="1" fill="#fecaca" opacity="0.88" />
      </g>`;
    }
    default:
      return '';
  }
}

function renderAccessoryEffectLayers(effectId, isStatic = false) {
  const star4 = (cx, cy, outer, inner) =>
    `M${cx} ${cy - outer} Q${cx + inner * 0.65} ${cy - inner * 0.65} ${cx + outer} ${cy} Q${cx + inner * 0.65} ${cy + inner * 0.65} ${cx} ${cy + outer} Q${cx - inner * 0.65} ${cy + inner * 0.65} ${cx - outer} ${cy} Q${cx - inner * 0.65} ${cy - inner * 0.65} ${cx} ${cy - outer} Z`;

  const snowflake = (cx, cy, r, sw = 1.6) => {
    const d = r * 0.707;
    const t = r * 0.52;
    const w = r * 0.28;
    return `<g stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">
      <path d="M${cx} ${cy - r} V${cy + r} M${cx - r} ${cy} H${cx + r} M${cx - d} ${cy - d} L${cx + d} ${cy + d} M${cx + d} ${cy - d} L${cx - d} ${cy + d}" />
      <path d="M${cx - w} ${cy - t - w * 0.6} L${cx} ${cy - t} L${cx + w} ${cy - t - w * 0.6} M${cx - w} ${cy + t + w * 0.6} L${cx} ${cy + t} L${cx + w} ${cy + t + w * 0.6} M${cx - t - w * 0.6} ${cy - w} L${cx - t} ${cy} L${cx - t - w * 0.6} ${cy + w} M${cx + t + w * 0.6} ${cy - w} L${cx + t} ${cy} L${cx + t + w * 0.6} ${cy + w}" stroke-width="${(sw * 0.72).toFixed(2)}" />
    </g>`;
  };

  switch (effectId) {
    case 'effect_sparks': {
      const g1 = nextId('spk_g1');
      const g2 = nextId('spk_g2');
      return {
        back: `<g class="pet-acc-effect pet-eff-sparks">
          <defs>
            <radialGradient id="${g1}" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stop-color="#fef9c3" stop-opacity="0.72" />
              <stop offset="55%" stop-color="#f59e0b" stop-opacity="0.22" />
              <stop offset="100%" stop-color="#f59e0b" stop-opacity="0" />
            </radialGradient>
          </defs>
          <circle cx="88" cy="24" r="11" fill="url(#${g1})" />
          <circle cx="24" cy="84" r="9.5" fill="url(#${g1})" />
          <circle cx="98" cy="82" r="8" fill="url(#${g1})" />
          <path d="${star4(88, 24, 6.8, 1.9)}" fill="#fde047" />
          <circle cx="88" cy="24" r="1.4" fill="#fffbeb" />
          <path d="${star4(24, 84, 5.2, 1.5)}" fill="#fbbf24" opacity="0.88" />
          <circle cx="98" cy="82" r="2.2" fill="#fef08a" opacity="0.9" />
          <circle cx="14" cy="54" r="1.7" fill="#fde68a" opacity="0.82" />
          <circle cx="105" cy="62" r="1.5" fill="#fdba74" opacity="0.78" />
        </g>`,
        front: `<g class="pet-acc-effect pet-eff-sparks">
          <defs>
            <radialGradient id="${g2}" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stop-color="#fffbeb" stop-opacity="0.92" />
              <stop offset="48%" stop-color="#fbbf24" stop-opacity="0.34" />
              <stop offset="100%" stop-color="#fb923c" stop-opacity="0" />
            </radialGradient>
          </defs>
          <circle cx="19" cy="31" r="12" fill="url(#${g2})" />
          <path d="${star4(19, 31, 9.2, 2.4)}" fill="#fde047" stroke="#fef9c3" stroke-width="0.6" />
          <circle cx="19" cy="31" r="1.9" fill="#ffffff" />
          <circle cx="101" cy="43" r="10.5" fill="url(#${g2})" />
          <path d="${star4(101, 43, 7.6, 2.0)}" fill="#fb923c" stroke="#ffedd5" stroke-width="0.6" />
          <circle cx="101" cy="43" r="1.5" fill="#fff7ed" />
          <circle cx="31" cy="94" r="9.5" fill="url(#${g2})" />
          <path d="${star4(31, 94, 6.8, 1.8)}" fill="#fef08a" />
          <circle cx="31" cy="94" r="1.3" fill="#ffffff" />
          <path d="M40 16 l1.4 -1.4 l1.4 1.4 l-1.4 1.4 z" fill="#fde047" opacity="0.92" />
          <path d="M90 78 l1.6 -1.6 l1.6 1.6 l-1.6 1.6 z" fill="#fffbeb" opacity="0.9" />
          <circle cx="12" cy="42" r="1.3" fill="#fef08a" />
          <circle cx="108" cy="31" r="1.4" fill="#fde68a" />
          <circle cx="76" cy="100" r="1.6" fill="#fbbf24" opacity="0.88" />
        </g>`,
      };
    }
    case 'effect_bubbles': {
      const b1 = nextId('bub_g1');
      const b2 = nextId('bub_g2');
      const drawBubble = (cx, cy, r, gid, sw = 1.35) => `
        <g>
          <circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${gid})" stroke="rgba(186,230,253,0.92)" stroke-width="${sw}" />
          <path d="M${(cx - r * 0.62).toFixed(1)} ${(cy - r * 0.16).toFixed(1)} A${(r * 0.64).toFixed(1)} ${(r * 0.64).toFixed(1)} 0 0 1 ${(cx - r * 0.12).toFixed(1)} ${(cy - r * 0.62).toFixed(1)}" fill="none" stroke="#ffffff" stroke-width="${Math.max(1, r * 0.18).toFixed(2)}" stroke-linecap="round" opacity="0.88" />
          <circle cx="${(cx - r * 0.34).toFixed(1)}" cy="${(cy - r * 0.36).toFixed(1)}" r="${Math.max(0.8, r * 0.14).toFixed(2)}" fill="#ffffff" opacity="0.92" />
          <path d="M${(cx + r * 0.14).toFixed(1)} ${(cy + r * 0.64).toFixed(1)} A${(r * 0.66).toFixed(1)} ${(r * 0.66).toFixed(1)} 0 0 0 ${(cx + r * 0.62).toFixed(1)} ${(cy + r * 0.14).toFixed(1)}" fill="none" stroke="#f0abfc" stroke-width="${Math.max(0.7, r * 0.12).toFixed(2)}" stroke-linecap="round" opacity="0.65" />
        </g>`;
      return {
        back: `<g class="pet-acc-effect pet-eff-sparks" opacity="0.86">
          <defs>
            <radialGradient id="${b1}" cx="32%" cy="28%" r="72%">
              <stop offset="0%" stop-color="#f0f9ff" stop-opacity="0.58" />
              <stop offset="52%" stop-color="#38bdf8" stop-opacity="0.16" />
              <stop offset="82%" stop-color="#a78bfa" stop-opacity="0.22" />
              <stop offset="100%" stop-color="#67e8f9" stop-opacity="0.46" />
            </radialGradient>
          </defs>
          ${drawBubble(14, 62, 5.4, b1, 1.2)}
          ${drawBubble(105, 56, 4.4, b1, 1.15)}
          ${drawBubble(76, 16, 3.6, b1, 1.05)}
          ${drawBubble(42, 19, 2.8, b1, 0.95)}
        </g>`,
        front: `<g class="pet-acc-effect pet-eff-sparks">
          <defs>
            <radialGradient id="${b2}" cx="30%" cy="26%" r="74%">
              <stop offset="0%" stop-color="#ffffff" stop-opacity="0.68" />
              <stop offset="44%" stop-color="#7dd3fc" stop-opacity="0.16" />
              <stop offset="78%" stop-color="#e879f9" stop-opacity="0.22" />
              <stop offset="100%" stop-color="#bae6fd" stop-opacity="0.58" />
            </radialGradient>
          </defs>
          ${drawBubble(20, 34, 7.6, b2, 1.45)}
          ${drawBubble(98, 30, 5.8, b2, 1.35)}
          ${drawBubble(94, 83, 8.2, b2, 1.5)}
          ${drawBubble(27, 89, 5.1, b2, 1.25)}
          ${drawBubble(108, 70, 2.9, b2, 1)}
          <circle cx="31" cy="21" r="1.4" fill="#e0f2fe" opacity="0.92" />
          <circle cx="81" cy="95" r="1.5" fill="#f5d0fe" opacity="0.88" />
        </g>`,
      };
    }
    case 'effect_hearts': {
      const h1 = nextId('hrt_g1');
      const h2 = nextId('hrt_g2');
      const drawHeart = (cx, cy, s, gid, rim = '#ffe4e6', glowCol = '#fb7185') => `
        <g transform="translate(${cx} ${cy}) scale(${s})">
          <path d="M0 7 C-8 1.5 -10 -4 -6.5 -7.5 C-3.8 -10 -1 -8.5 0 -6 C1 -8.5 3.8 -10 6.5 -7.5 C10 -4 8 1.5 0 7 Z" fill="${glowCol}" opacity="0.28" transform="scale(1.24)" />
          <path d="M0 7 C-8 1.5 -10 -4 -6.5 -7.5 C-3.8 -10 -1 -8.5 0 -6 C1 -8.5 3.8 -10 6.5 -7.5 C10 -4 8 1.5 0 7 Z" fill="url(#${gid})" stroke="${rim}" stroke-width="0.95" stroke-linejoin="round" />
          <ellipse cx="-3.8" cy="-4.6" rx="1.9" ry="1.15" transform="rotate(-32 -3.8 -4.6)" fill="#ffffff" opacity="0.72" />
        </g>`;
      return {
        back: `<g class="pet-acc-effect pet-eff-hearts" opacity="0.88">
          <defs>
            <linearGradient id="${h1}" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#f9a8d4" />
              <stop offset="52%" stop-color="#ec4899" />
              <stop offset="100%" stop-color="#be185d" />
            </linearGradient>
          </defs>
          ${drawHeart(15, 68, 0.72, h1, '#fbcfe8', '#ec4899')}
          ${drawHeart(105, 64, 0.62, h1, '#fbcfe8', '#f472b6')}
          <circle cx="42" cy="18" r="1.7" fill="#fbcfe8" opacity="0.86" />
          <circle cx="78" cy="15" r="1.5" fill="#fda4af" opacity="0.82" />
        </g>`,
        front: `<g class="pet-acc-effect pet-eff-hearts">
          <defs>
            <linearGradient id="${h2}" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#fecdd3" />
              <stop offset="48%" stop-color="#fb7185" />
              <stop offset="100%" stop-color="#e11d48" />
            </linearGradient>
          </defs>
          ${drawHeart(22, 34, 1.05, h2)}
          ${drawHeart(96, 28, 0.88, h2)}
          ${drawHeart(93, 84, 0.82, h2)}
          ${drawHeart(28, 91, 0.68, h2, '#fbcfe8', '#f472b6')}
          <path d="${star4(83, 19, 3.6, 1.0)}" fill="#ffe4e6" opacity="0.92" />
          <path d="${star4(13, 48, 3.1, 0.9)}" fill="#fbcfe8" opacity="0.88" />
          <circle cx="104" cy="48" r="1.5" fill="#fda4af" />
        </g>`,
      };
    }
    case 'effect_leaves': {
      const l1 = nextId('lef_g1');
      const l2 = nextId('lef_g2');
      const drawLeaf = (cx, cy, s, rot, gid, vein = '#dcfce7') => `
        <g transform="translate(${cx} ${cy}) rotate(${rot}) scale(${s})">
          <path d="M-11 0 C-7 -6 4 -7 11 0 C4 7 -7 6 -11 0 Z" fill="url(#${gid})" stroke="#14532d" stroke-width="0.85" stroke-linejoin="round" />
          <path d="M-13 0.2 L9.5 0 M-3.5 -0.1 L-0.5 -2.8 M-2.5 0.1 L0.5 2.7 M2.5 0 L4.8 -2.1 M3.5 0 L5.6 2.1" fill="none" stroke="${vein}" stroke-width="0.9" stroke-linecap="round" opacity="0.82" />
          <path d="M-6 -2.4 C-2.5 -4 2.5 -4 6 -1.9" fill="none" stroke="#ffffff" stroke-width="0.8" stroke-linecap="round" opacity="0.34" />
        </g>`;
      return {
        back: `<g class="pet-acc-effect pet-eff-sparks" opacity="0.88">
          <defs>
            <linearGradient id="${l1}" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#4ade80" />
              <stop offset="100%" stop-color="#15803d" />
            </linearGradient>
          </defs>
          ${drawLeaf(15, 59, 0.78, -28, l1, '#bbf7d0')}
          ${drawLeaf(104, 66, 0.72, 34, l1, '#bbf7d0')}
          <circle cx="80" cy="18" r="1.8" fill="#fef08a" opacity="0.82" />
          <circle cx="38" cy="20" r="1.6" fill="#bef264" opacity="0.78" />
        </g>`,
        front: `<g class="pet-acc-effect pet-eff-sparks">
          <defs>
            <linearGradient id="${l2}" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#bef264" />
              <stop offset="48%" stop-color="#4ade80" />
              <stop offset="100%" stop-color="#16a34a" />
            </linearGradient>
          </defs>
          ${drawLeaf(22, 33, 0.98, -36, l2)}
          ${drawLeaf(98, 37, 0.88, 26, l2)}
          ${drawLeaf(29, 89, 0.86, 18, l2)}
          ${drawLeaf(92, 85, 0.74, -22, l2)}
          <g transform="translate(88 22)">
            <circle cx="0" cy="-2.2" r="1.8" fill="#fef08a" />
            <circle cx="2.1" cy="-0.7" r="1.8" fill="#fef9c3" />
            <circle cx="1.3" cy="1.8" r="1.8" fill="#fef08a" />
            <circle cx="-1.3" cy="1.8" r="1.8" fill="#fef9c3" />
            <circle cx="-2.1" cy="-0.7" r="1.8" fill="#fef08a" />
            <circle cx="0" cy="0" r="1.3" fill="#f59e0b" />
          </g>
          <circle cx="106" cy="50" r="1.6" fill="#d9f99d" opacity="0.9" />
          <circle cx="18" cy="76" r="1.5" fill="#fde68a" opacity="0.88" />
        </g>`,
      };
    }
    case 'effect_lightning': {
      const boltC = nextId('ltn_gc');
      const boltY = nextId('ltn_gy');
      return {
        back: `<g class="pet-acc-effect pet-eff-sparks" opacity="0.82">
          <defs>
            <linearGradient id="${boltC}" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="#e0f2fe" />
              <stop offset="50%" stop-color="#38bdf8" />
              <stop offset="100%" stop-color="#0284c7" />
            </linearGradient>
          </defs>
          <polygon points="62,6 54,23 61,23 56,37 70,18 62,18" fill="#38bdf8" opacity="0.32" transform="translate(-1.5 -1) scale(1.04)" />
          <polygon points="62,6 54,23 61,23 56,37 70,18 62,18" fill="url(#${boltC})" stroke="#f0f9ff" stroke-width="0.9" stroke-linejoin="round" />
          <path d="M12 68 L18 63 L16 69 L22 66 M106 60 L100 66 L103 70 L97 75" fill="none" stroke="#7dd3fc" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" />
        </g>`,
        front: `<g class="pet-acc-effect pet-eff-sparks">
          <defs>
            <linearGradient id="${boltY}" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="#fef9c3" />
              <stop offset="52%" stop-color="#fde047" />
              <stop offset="100%" stop-color="#f59e0b" />
            </linearGradient>
          </defs>
          <polygon points="24,15 14,38 22,38 17,57 34,31 25,31" fill="#38bdf8" opacity="0.28" stroke="#38bdf8" stroke-width="3.2" stroke-linejoin="round" />
          <polygon points="24,15 14,38 22,38 17,57 34,31 25,31" fill="#38bdf8" stroke="#f0f9ff" stroke-width="1.15" stroke-linejoin="round" />
          <polygon points="99,24 91,42 98,42 93,59 109,36 100,36" fill="#fde047" opacity="0.28" stroke="#f59e0b" stroke-width="3" stroke-linejoin="round" />
          <polygon points="99,24 91,42 98,42 93,59 109,36 100,36" fill="url(#${boltY})" stroke="#fefce8" stroke-width="1.1" stroke-linejoin="round" />
          <polygon points="28,74 21,88 27,88 24,101 37,83 29,83" fill="#0ea5e9" stroke="#e0f2fe" stroke-width="1" stroke-linejoin="round" />
          <path d="M88 86 L94 81 L92 87 L98 84" fill="none" stroke="#fde047" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
          <circle cx="33" cy="22" r="1.6" fill="#e0f2fe" />
          <circle cx="89" cy="52" r="1.5" fill="#fef08a" />
          <circle cx="15" cy="84" r="1.3" fill="#7dd3fc" />
        </g>`,
      };
    }
    case 'effect_orbit': {
      const orbPath = 'M12,67 A48,14 0 1,1 108,67 A48,14 0 1,1 12,67';
      const orbGrad = nextId('orb_mg');
      const satGrad = nextId('orb_sg');
      return {
        back: `<g class="pet-acc-effect pet-eff-orbit">
          <defs>
            <radialGradient id="${orbGrad}" cx="35%" cy="32%" r="68%">
              <stop offset="0%" stop-color="#f0f9ff" />
              <stop offset="50%" stop-color="#38bdf8" />
              <stop offset="100%" stop-color="#0369a1" />
            </radialGradient>
          </defs>
          <g transform="rotate(-13 60 67)">
            <path d="M12,67 A48,14 0 0,1 108,67" fill="none" stroke="#0284c7" stroke-width="4.2" stroke-linecap="round" opacity="0.24" />
            <path class="pet-aura-orbit-flow" d="M12,67 A48,14 0 0,1 108,67" fill="none" stroke="#38bdf8" stroke-width="2" stroke-dasharray="10 7" stroke-linecap="round" opacity="0.72" />
            <path d="M18,67 A42,10.5 0 0,1 102,67" fill="none" stroke="#bae6fd" stroke-width="1" stroke-dasharray="2 7" stroke-linecap="round" opacity="0.5" />
            ${
              isStatic
                ? `<circle cx="34" cy="55" r="3.4" fill="url(#${orbGrad})" stroke="#e0f2fe" stroke-width="0.9" opacity="0.88" />`
                : `<g><animateMotion dur="4.6s" repeatCount="indefinite" rotate="0" path="${orbPath}" /><animate attributeName="opacity" values="0.92;0.92;0;0" keyTimes="0;0.495;0.5;1" dur="4.6s" repeatCount="indefinite" /><circle r="6.4" fill="#38bdf8" opacity="0.28" /><circle r="4" fill="url(#${orbGrad})" stroke="#e0f2fe" stroke-width="0.9" /></g>`
            }
          </g>
        </g>`,
        front: `<g class="pet-acc-effect pet-eff-orbit">
          <defs>
            <radialGradient id="${satGrad}" cx="32%" cy="28%" r="70%">
              <stop offset="0%" stop-color="#ffffff" />
              <stop offset="46%" stop-color="#7dd3fc" />
              <stop offset="100%" stop-color="#6366f1" />
            </radialGradient>
          </defs>
          <g transform="rotate(-13 60 67)">
            <path d="M108,67 A48,14 0 0,1 12,67" fill="none" stroke="#38bdf8" stroke-width="4.8" stroke-linecap="round" opacity="0.24" />
            <path class="pet-aura-orbit-flow" d="M108,67 A48,14 0 0,1 12,67" fill="none" stroke="#bae6fd" stroke-width="2.2" stroke-dasharray="10 7" stroke-linecap="round" opacity="0.94" />
            ${
              isStatic
                ? `<g transform="translate(86 78)">
                    <ellipse cx="0" cy="0" rx="8.8" ry="2.8" transform="rotate(-18)" fill="none" stroke="#e0f2fe" stroke-width="1.2" opacity="0.88" />
                    <circle r="4.8" fill="url(#${satGrad})" stroke="#f0f9ff" stroke-width="1" />
                    <circle cx="-1.5" cy="-1.6" r="1.4" fill="#ffffff" opacity="0.85" />
                  </g>`
                : `<g><animateMotion dur="4.6s" repeatCount="indefinite" rotate="0" path="${orbPath}" /><animate attributeName="opacity" values="0;0;1;1" keyTimes="0;0.495;0.5;1" dur="4.6s" repeatCount="indefinite" /><circle r="8.2" fill="#7dd3fc" opacity="0.26" /><ellipse cx="0" cy="0" rx="8.8" ry="2.7" transform="rotate(-16)" fill="none" stroke="#e0f2fe" stroke-width="1.2" opacity="0.9" /><circle r="4.8" fill="url(#${satGrad})" stroke="#f0f9ff" stroke-width="1" /><circle cx="-1.5" cy="-1.6" r="1.3" fill="#ffffff" opacity="0.88" /></g>`
            }
          </g>
          <path d="${star4(22, 46, 3.8, 1.0)}" fill="#e0f2fe" opacity="0.9" />
          <path d="${star4(101, 44, 3.2, 0.85)}" fill="#a5b4fc" opacity="0.86" />
        </g>`,
      };
    }
    case 'effect_snow': {
      const sg = nextId('snw_g');
      return {
        back: `<g class="pet-acc-effect pet-eff-sparks" opacity="0.82">
          <defs>
            <radialGradient id="${sg}" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stop-color="#e0f2fe" stop-opacity="0.65" />
              <stop offset="100%" stop-color="#7dd3fc" stop-opacity="0" />
            </radialGradient>
          </defs>
          <circle cx="42" cy="18" r="5" fill="url(#${sg})" />
          <circle cx="42" cy="18" r="2.2" fill="#f0f9ff" />
          <circle cx="80" cy="19" r="4.4" fill="url(#${sg})" />
          <circle cx="80" cy="19" r="1.9" fill="#bae6fd" />
          <g stroke="#bae6fd">${snowflake(14, 58, 5.2, 1.2)}</g>
          <g stroke="#e0f2fe">${snowflake(104, 54, 4.8, 1.2)}</g>
          <circle cx="94" cy="84" r="2.2" fill="#e0f2fe" />
        </g>`,
        front: `<g class="pet-acc-effect pet-eff-sparks">
          <g stroke="#f0f9ff">${snowflake(22, 30, 8.2, 1.65)}</g>
          <circle cx="22" cy="30" r="1.7" fill="#ffffff" />
          <g stroke="#bae6fd">${snowflake(98, 37, 6.8, 1.5)}</g>
          <circle cx="98" cy="37" r="1.4" fill="#f0f9ff" />
          <g stroke="#e0f2fe">${snowflake(30, 91, 6.0, 1.35)}</g>
          <circle cx="92" cy="79" r="2.8" fill="#ffffff" />
          <circle cx="16" cy="78" r="1.8" fill="#bae6fd" />
          <circle cx="106" cy="24" r="1.6" fill="#e0f2fe" />
          <circle cx="78" cy="96" r="1.9" fill="#f0f9ff" />
        </g>`,
      };
    }
    case 'effect_runes': {
      const rg = nextId('run_g');
      return {
        back: `<g class="pet-acc-effect pet-eff-rainbow">
          <defs>
            <radialGradient id="${rg}" cx="50%" cy="50%" r="50%">
              <stop offset="68%" stop-color="#a855f7" stop-opacity="0" />
              <stop offset="88%" stop-color="#c084fc" stop-opacity="0.24" />
              <stop offset="100%" stop-color="#2dd4bf" stop-opacity="0" />
            </radialGradient>
          </defs>
          <circle cx="60" cy="64" r="52" fill="url(#${rg})" />
          <circle cx="60" cy="64" r="47" fill="none" stroke="#c084fc" stroke-width="1.9" stroke-dasharray="10 5 2 5" stroke-linecap="round" opacity="0.88" />
          <circle cx="60" cy="64" r="41" fill="none" stroke="#2dd4bf" stroke-width="1.2" opacity="0.62" />
          <polygon points="60,17 107,64 60,111 13,64" fill="none" stroke="#2dd4bf" stroke-width="1.3" stroke-linejoin="round" opacity="0.58" />
          <polygon points="27,31 93,31 93,97 27,97" fill="none" stroke="#d8b4fe" stroke-width="1.2" stroke-linejoin="round" opacity="0.54" />
          <circle cx="60" cy="17" r="3" fill="#2dd4bf" stroke="#f0fdfa" stroke-width="0.9" />
          <circle cx="107" cy="64" r="3" fill="#c084fc" stroke="#faf5ff" stroke-width="0.9" />
          <circle cx="60" cy="111" r="3" fill="#2dd4bf" stroke="#f0fdfa" stroke-width="0.9" />
          <circle cx="13" cy="64" r="3" fill="#c084fc" stroke="#faf5ff" stroke-width="0.9" />
          <circle cx="27" cy="31" r="2" fill="#e9d5ff" />
          <circle cx="93" cy="31" r="2" fill="#99f6e4" />
          <circle cx="93" cy="97" r="2" fill="#e9d5ff" />
          <circle cx="27" cy="97" r="2" fill="#99f6e4" />
        </g>`,
        front: `<g class="pet-acc-effect pet-eff-sparks">
          <path d="${star4(20, 78, 6.2, 1.7)}" fill="#c084fc" stroke="#faf5ff" stroke-width="0.6" />
          <path d="${star4(99, 34, 5.4, 1.5)}" fill="#2dd4bf" stroke="#f0fdfa" stroke-width="0.6" />
          <path d="M90 91 l3 -4 l3 4 l-3 4 z" fill="#d8b4fe" opacity="0.92" />
          <path d="M26 24 l2.4 -3.2 l2.4 3.2 l-2.4 3.2 z" fill="#5eead4" opacity="0.9" />
          <circle cx="104" cy="76" r="1.6" fill="#e9d5ff" />
          <circle cx="16" cy="46" r="1.5" fill="#99f6e4" />
        </g>`,
      };
    }
    case 'effect_rainbow': {
      const rbg = nextId('rbw_g');
      return {
        back: `<g class="pet-acc-effect pet-eff-rainbow">
          <defs>
            <linearGradient id="${rbg}" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#f472b6" />
              <stop offset="25%" stop-color="#fbbf24" />
              <stop offset="52%" stop-color="#34d399" />
              <stop offset="76%" stop-color="#38bdf8" />
              <stop offset="100%" stop-color="#a78bfa" />
            </linearGradient>
          </defs>
          <circle cx="60" cy="64" r="49" fill="none" stroke="url(#${rbg})" stroke-width="3.6" stroke-dasharray="22 8" stroke-linecap="round" opacity="0.76" />
          <circle cx="60" cy="64" r="42.5" fill="none" stroke="url(#${rbg})" stroke-width="2.1" stroke-dasharray="10 10 3 10" stroke-linecap="round" opacity="0.9" />
          <circle cx="60" cy="64" r="36.5" fill="none" stroke="#fef08a" stroke-width="1" stroke-dasharray="3 11" stroke-linecap="round" opacity="0.65" />
        </g>`,
        front: `<g class="pet-acc-effect pet-eff-sparks">
          <path d="${star4(19, 31, 7.6, 2.0)}" fill="#fde047" stroke="#fefce8" stroke-width="0.6" />
          <path d="${star4(100, 77, 6.8, 1.8)}" fill="#f472b6" stroke="#fdf2f8" stroke-width="0.6" />
          <path d="${star4(94, 24, 5.2, 1.4)}" fill="#38bdf8" stroke="#f0f9ff" stroke-width="0.5" />
          <path d="${star4(26, 91, 5.0, 1.3)}" fill="#34d399" stroke="#ecfdf5" stroke-width="0.5" />
          <circle cx="13" cy="62" r="2.2" fill="#a78bfa" />
          <circle cx="107" cy="50" r="2.0" fill="#fbbf24" />
          <circle cx="76" cy="14" r="1.7" fill="#fda4af" />
          <circle cx="44" cy="102" r="1.8" fill="#7dd3fc" />
        </g>`,
      };
    }
    case 'effect_vortex': {
      const vg = nextId('vtx_g');
      return {
        back: `<g class="pet-acc-effect pet-eff-vortex">
          <defs>
            <linearGradient id="${vg}" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#f472b6" />
              <stop offset="50%" stop-color="#a855f7" />
              <stop offset="100%" stop-color="#38bdf8" />
            </linearGradient>
          </defs>
          <circle cx="60" cy="64" r="49" fill="none" stroke="url(#${vg})" stroke-width="3.2" stroke-dasharray="22 10 8 10" stroke-linecap="round" opacity="0.82" />
          <circle cx="60" cy="64" r="42" fill="none" stroke="#38bdf8" stroke-width="2" stroke-dasharray="14 10" stroke-linecap="round" opacity="0.78" />
          <circle cx="60" cy="64" r="35.5" fill="none" stroke="#f472b6" stroke-width="1.3" stroke-dasharray="6 9" stroke-linecap="round" opacity="0.64" />
          <path d="M18 52 C26 24 62 12 88 26" fill="none" stroke="#e879f9" stroke-width="1.8" stroke-linecap="round" opacity="0.72" />
          <path d="M102 76 C94 104 58 116 32 102" fill="none" stroke="#7dd3fc" stroke-width="1.8" stroke-linecap="round" opacity="0.72" />
        </g>`,
        front: `<g class="pet-acc-effect pet-eff-orbit">
          <path class="pet-aura-orbit-flow is-rev" d="M106,75 A47,14.5 0 0,1 14,75" fill="none" stroke="#ec4899" stroke-width="4.2" stroke-linecap="round" opacity="0.24" />
          <path class="pet-aura-orbit-flow is-rev" d="M106,75 A47,14.5 0 0,1 14,75" fill="none" stroke="#f472b6" stroke-width="2.1" stroke-dasharray="12 7" stroke-linecap="round" opacity="0.9" />
          <path class="pet-aura-orbit-flow" d="M16,52 A44,12 0 0,1 104,52" fill="none" stroke="#7dd3fc" stroke-width="1.5" stroke-dasharray="8 8" stroke-linecap="round" opacity="0.72" />
          <path d="${star4(22, 38, 5.2, 1.4)}" fill="#38bdf8" stroke="#e0f2fe" stroke-width="0.5" />
          <path d="${star4(100, 56, 4.8, 1.3)}" fill="#f472b6" stroke="#fdf2f8" stroke-width="0.5" />
          <circle cx="88" cy="24" r="2.2" fill="#e879f9" />
          <circle cx="30" cy="96" r="2.1" fill="#7dd3fc" />
        </g>`,
      };
    }
    case 'effect_xmas_snow': {
      const xg = nextId('xsn_g');
      return {
        back: `<g class="pet-acc-effect pet-eff-xmas-snow" opacity="0.82">
          <defs>
            <radialGradient id="${xg}" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stop-color="#ffffff" stop-opacity="0.72" />
              <stop offset="100%" stop-color="#bae6fd" stop-opacity="0" />
            </radialGradient>
          </defs>
          <circle class="pet-snow-flake" cx="44" cy="14" r="5" fill="url(#${xg})" />
          <circle class="pet-snow-flake" cx="44" cy="14" r="2.3" fill="#bae6fd" />
          <circle class="pet-snow-flake is-3" cx="78" cy="14" r="2.6" fill="#ffffff" />
          <circle class="pet-snow-flake is-2" cx="12" cy="54" r="2.5" fill="#ffffff" />
          <circle class="pet-snow-flake" cx="108" cy="54" r="2.3" fill="#bae6fd" />
          <g class="pet-snow-flake is-2" stroke="#bae6fd">${snowflake(60, 12, 4.6, 1.15)}</g>
        </g>`,
        front: `<g class="pet-acc-effect pet-eff-xmas-snow">
          <g class="pet-snow-flake" stroke="#f0f9ff">${snowflake(19, 25, 8.2, 1.65)}</g>
          <g class="pet-snow-flake is-2" stroke="#e0f2fe">${snowflake(100, 32, 7.0, 1.5)}</g>
          <g class="pet-snow-flake is-3" stroke="#bae6fd">${snowflake(23, 83, 6.4, 1.4)}</g>
          <g class="pet-snow-flake is-2" stroke="#ffffff">${snowflake(97, 81, 5.4, 1.3)}</g>
          <circle class="pet-snow-flake is-2" cx="84" cy="96" r="2.6" fill="#e0f2fe" />
          <circle class="pet-snow-flake is-3" cx="38" cy="98" r="2.1" fill="#ffffff" />
          <circle class="pet-snow-flake" cx="107" cy="68" r="1.9" fill="#f0f9ff" />
        </g>`,
      };
    }
    case 'effect_xmas_lights': {
      const drawBulb = (cx, cy, color, cls, glow, angle = 0) => `
        <g transform="translate(${cx} ${cy}) rotate(${angle})">
          <circle class="pet-xmas-bulb ${cls}" cx="0" cy="4.2" r="7.5" fill="${glow}" opacity="0.28" />
          <rect x="-2.2" y="-2.2" width="4.4" height="3.2" rx="0.9" fill="#1e293b" stroke="#475569" stroke-width="0.6" />
          <path class="pet-xmas-bulb ${cls}" d="M-2.4 0.8 C-4.2 3.2 -4.0 7.4 0 8.6 C4.0 7.4 4.2 3.2 2.4 0.8 Z" fill="${color}" stroke="rgba(15,23,42,0.42)" stroke-width="0.7" stroke-linejoin="round" />
          <ellipse cx="-1.3" cy="3.6" rx="0.9" ry="1.8" transform="rotate(-14 -1.3 3.6)" fill="#ffffff" opacity="0.78" />
        </g>`;
      return {
        back: `<g class="pet-acc-effect pet-eff-xmas-lights">
          <path d="M6 39 Q60 9 114 39" fill="none" stroke="#14532d" stroke-width="3.2" stroke-linecap="round" />
          <path d="M6 39 Q60 9 114 39" fill="none" stroke="#22c55e" stroke-width="1.2" stroke-dasharray="4 5" stroke-linecap="round" opacity="0.7" />
          ${drawBulb(21, 31, '#ef4444', 'is-r', '#f87171', -18)}
          ${drawBulb(41, 23, '#fde047', 'is-y', '#fef08a', -8)}
          ${drawBulb(60, 21, '#22c55e', 'is-g', '#4ade80', 0)}
          ${drawBulb(79, 23, '#38bdf8', 'is-b', '#7dd3fc', 8)}
          ${drawBulb(99, 31, '#f472b6', 'is-r', '#f9a8d4', 18)}
        </g>`,
        front: `<g class="pet-acc-effect pet-eff-xmas-lights">
          <path d="M6 81 Q60 115 114 81" fill="none" stroke="#14532d" stroke-width="3.8" stroke-linecap="round" />
          <path d="M6 81 Q60 115 114 81" fill="none" stroke="#22c55e" stroke-width="1.4" stroke-dasharray="5 5" stroke-linecap="round" opacity="0.78" />
          <path d="M16 86 l-3 -3.5 M26 91 l-1.5 -4 M48 97 l-1 -4 M72 97 l1 -4 M94 91 l1.5 -4 M104 86 l3 -3.5" fill="none" stroke="#16a34a" stroke-width="1.6" stroke-linecap="round" />
          ${drawBulb(21, 89, '#fde047', 'is-y', '#fef08a', 14)}
          ${drawBulb(41, 96, '#38bdf8', 'is-b', '#7dd3fc', 6)}
          ${drawBulb(60, 99, '#ef4444', 'is-r', '#f87171', 0)}
          ${drawBulb(79, 96, '#22c55e', 'is-g', '#4ade80', -6)}
          ${drawBulb(99, 89, '#f472b6', 'is-y', '#f9a8d4', -14)}
        </g>`,
      };
    }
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

