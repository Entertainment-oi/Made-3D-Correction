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
