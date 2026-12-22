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
