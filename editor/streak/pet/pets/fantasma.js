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
