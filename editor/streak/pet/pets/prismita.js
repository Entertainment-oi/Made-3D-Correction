export default function renderPetBody({
  species,
  mood,
  uid,
  colorPalette,
  isStatic,
  isOff,
  disableMotion,
  hasColor,
  p,
  s,
  c,
  g1,
  g2,
}) {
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
