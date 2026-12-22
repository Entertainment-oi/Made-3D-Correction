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
