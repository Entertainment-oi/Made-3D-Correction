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
  const dark = isOff ? '#373c46' : hasColor ? p : '#1e3a8a';
  const gold = isOff ? '#cbd5e1' : '#fde047';
  return {
    faceY: 63,
    defs: `
      <radialGradient id="${g1}" cx="50%" cy="40%" r="68%">
        <stop offset="0%" stop-color="#ffffff" />
        <stop offset="46%" stop-color="${c}" />
        <stop offset="82%" stop-color="${s}" />
        <stop offset="100%" stop-color="${p}" />
      </radialGradient>
    `,
    body: `
      <g class="pet-phoenix">
        <!-- Golden celestial halo & floating diamond crown -->
        ${
          isOff
            ? ''
            : `<ellipse cx="60" cy="22" rx="22" ry="6" fill="none" stroke="${gold}" stroke-width="2.4" opacity="0.92" />
               <polygon points="60,4 65,13 60,20 55,13" fill="${gold}" stroke="#fff" stroke-width="1" stroke-linejoin="round" />`
        }
        <!-- Six layered radiating seraph wings (3 pairs) -->
        <g class="pet-wing-l">
          <path d="M40 50 C14 36 4 22 10 14 C24 22 36 30 46 42 Z" fill="${c}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" opacity="0.95" />
          <path d="M38 62 C10 56 2 44 8 34 C22 42 32 48 42 54 Z" fill="${s}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" opacity="0.92" />
          <path d="M42 74 C16 80 8 76 12 64 C24 68 32 68 42 66 Z" fill="${c}" stroke="${dark}" stroke-width="1.2" stroke-linejoin="round" opacity="0.88" />
        </g>
        <g class="pet-wing-r">
          <path d="M80 50 C106 36 116 22 110 14 C96 22 84 30 74 42 Z" fill="${c}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" opacity="0.95" />
          <path d="M82 62 C110 56 118 44 112 34 C98 42 88 48 78 54 Z" fill="${s}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" opacity="0.92" />
          <path d="M78 74 C104 80 112 76 108 64 C96 68 88 68 78 66 Z" fill="${c}" stroke="${dark}" stroke-width="1.2" stroke-linejoin="round" opacity="0.88" />
        </g>
        <!-- Radiant star mantle -->
        <polygon points="60,18 71,40 94,45 78,64 84,92 60,80 36,92 42,64 26,45 49,40" fill="url(#${g1})" stroke="${gold}" stroke-width="1.8" stroke-linejoin="round" />
        <!-- Flowing lower light ribbon -->
        <path d="M48 82 Q60 102 60 110 Q60 102 72 82 Z" fill="${gold}" stroke="${dark}" stroke-width="1.1" stroke-linejoin="round" opacity="0.9" />
        <!-- Luminous pearl core behind the face -->
        <circle cx="60" cy="63" r="26" fill="${c}" stroke="#fff" stroke-width="2" opacity="0.96" />
        <ellipse cx="48" cy="48" rx="7.5" ry="3.8" transform="rotate(-24 48 48)" fill="#fff" opacity="0.65" />
        <!-- Small floating starlight orb below -->
        <circle cx="60" cy="103" r="4.2" fill="#fff" stroke="${gold}" stroke-width="1.4" />
      </g>
    `,
  };
}
