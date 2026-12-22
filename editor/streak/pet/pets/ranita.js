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
