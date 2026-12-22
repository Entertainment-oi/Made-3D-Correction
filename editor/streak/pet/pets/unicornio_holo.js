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
