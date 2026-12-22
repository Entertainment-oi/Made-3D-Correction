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
