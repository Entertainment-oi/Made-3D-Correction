let _svgUidCounter = 0;

export function nextId(prefix = 'm3dp') {
  _svgUidCounter = (_svgUidCounter + 1) % 1000000;
  return `${prefix}_${_svgUidCounter}`;
}

export function renderFaceMarkup(mood, cx = 60, cy = 70, darkBg = false) {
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

export function renderRarityAura(rarity, mood) {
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
