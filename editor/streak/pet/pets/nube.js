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
