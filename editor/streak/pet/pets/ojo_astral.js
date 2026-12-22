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
  const dark = isOff ? '#373c46' : hasColor ? p : '#3b0764';
  const gold = isOff ? '#94a3b8' : '#fde047';
  return {
    faceY: 64,
    defs: `
      <radialGradient id="${g1}" cx="45%" cy="38%" r="68%">
        <stop offset="0%" stop-color="${c}" />
        <stop offset="52%" stop-color="${s}" />
        <stop offset="100%" stop-color="${p}" />
      </radialGradient>
      <radialGradient id="${g2}" cx="50%" cy="44%" r="54%">
        <stop offset="0%" stop-color="#ffffff" />
        <stop offset="76%" stop-color="${c}" />
        <stop offset="100%" stop-color="${s}" />
      </radialGradient>
    `,
    body: `
      <g class="pet-astral-eye">
        <!-- Celestial halo & radiating astro-lashes -->
        ${
          isOff
            ? ''
            : `<g stroke="${gold}" stroke-width="2" stroke-linecap="round" opacity="0.88">
                 <line x1="60" y1="12" x2="60" y2="23" />
                 <line x1="38" y1="20" x2="43" y2="28" />
                 <line x1="82" y1="20" x2="77" y2="28" />
                 <line x1="38" y1="108" x2="43" y2="100" />
                 <line x1="82" y1="108" x2="77" y2="100" />
                 <line x1="60" y1="114" x2="60" y2="105" />
               </g>
               <ellipse class="pet-aura-orbit-flow" cx="60" cy="64" rx="49" ry="18" transform="rotate(-14 60 64)" fill="none" stroke="${gold}" stroke-width="1.4" stroke-dasharray="6 10" opacity="0.58" />`
        }
        <!-- Sweeping winged golden crescent brackets -->
        <path d="M12 64 Q24 38 42 36 Q26 49 26 64 Q26 79 42 92 Q24 90 12 64 Z" fill="${gold}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" opacity="0.9" />
        <path d="M108 64 Q96 38 78 36 Q94 49 94 64 Q94 79 78 92 Q96 90 108 64 Z" fill="${gold}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" opacity="0.9" />
        <!-- Almond cosmic eye body -->
        <path d="M17 64 Q60 15 103 64 Q60 113 17 64 Z" fill="url(#${g1})" stroke="${dark}" stroke-width="2" stroke-linejoin="round" />
        <!-- Outer iris ring with starlight marks -->
        <circle cx="60" cy="64" r="30" fill="${p}" stroke="${gold}" stroke-width="1.6" opacity="0.82" />
        <!-- Bright pearl central window for cute clear eyes -->
        <circle cx="60" cy="64" r="24" fill="url(#${g2})" stroke="${dark}" stroke-width="1.4" />
        <ellipse cx="50" cy="48" rx="7.5" ry="3.2" transform="rotate(-24 50 48)" fill="#fff" opacity="0.72" />
        ${
          isOff
            ? ''
            : `<path d="M22 30 L23.5 25 L25 30 L30 31.5 L25 33 L23.5 38 L22 33 L17 31.5 Z" fill="#fef08a" opacity="0.9" />
               <path d="M98 94 L99.5 89 L101 94 L106 95.5 L101 97 L99.5 102 L98 97 L93 95.5 Z" fill="#fef08a" opacity="0.86" />`
        }
      </g>
    `,
  };
}
