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
  const dark = isOff ? '#373c46' : hasColor ? p : '#1e3a5f';
  return {
    faceY: 66,
    defs: `
      <radialGradient id="${g1}" cx="35%" cy="28%" r="74%">
        <stop offset="0%" stop-color="${c}" />
        <stop offset="46%" stop-color="${s}" />
        <stop offset="100%" stop-color="${p}" />
      </radialGradient>
      <linearGradient id="${g2}" x1="16" y1="66" x2="104" y2="66" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="${c}" stop-opacity="0.2" />
        <stop offset="50%" stop-color="#fff" stop-opacity="0.9" />
        <stop offset="100%" stop-color="${s}" stop-opacity="0.25" />
      </linearGradient>
    `,
    body: `
      <g class="pet-sphere">
        ${
          isOff
            ? ''
            : `<g transform="rotate(-16 60 66)">
                 <path d="M16 66 A44 12 0 0 1 104 66" fill="none" stroke="url(#${g2})" stroke-width="2.4" stroke-linecap="round" opacity="0.6" />
               </g>`
        }
        <!-- Cute little rounded clay feet / stabilizers -->
        <ellipse cx="45" cy="99" rx="7.5" ry="4.5" fill="${p}" stroke="${dark}" stroke-width="1.4" />
        <ellipse cx="75" cy="99" rx="7.5" ry="4.5" fill="${p}" stroke="${dark}" stroke-width="1.4" />
        <!-- Soft floating side gizmo nubs -->
        <circle cx="19" cy="64" r="4.5" fill="${c}" stroke="${dark}" stroke-width="1.3" />
        <circle cx="101" cy="68" r="3.8" fill="${s}" stroke="${dark}" stroke-width="1.3" />
        <!-- Main sculpted sphere body -->
        <circle cx="60" cy="65" r="35" fill="url(#${g1})" stroke="${dark}" stroke-width="1.7" />
        <!-- Latitude & longitude wireframe shimmer -->
        <ellipse cx="60" cy="65" rx="35" ry="11.5" fill="none" stroke="#fff" stroke-opacity="0.2" stroke-width="1.3" stroke-dasharray="4 4" />
        <ellipse cx="60" cy="65" rx="14" ry="35" fill="none" stroke="#fff" stroke-opacity="0.16" stroke-width="1.2" />
        <circle cx="60" cy="30" r="2.8" fill="#fff" stroke="${dark}" stroke-width="1" opacity="0.9" />
        <!-- Soft under-rim light & glossy highlights -->
        <path d="M36 86 Q60 96 84 86" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" opacity="0.34" />
        <ellipse cx="45" cy="44" rx="11.5" ry="5.5" transform="rotate(-24 45 44)" fill="#fff" opacity="0.46" />
        <circle cx="34" cy="54" r="2.6" fill="#fff" opacity="0.38" />
        ${
          isOff
            ? ''
            : `<g transform="rotate(-16 60 66)">
                 <path d="M16 66 A44 12 0 0 0 104 66" fill="none" stroke="url(#${g2})" stroke-width="2.6" stroke-linecap="round" opacity="0.82" />
                 <circle cx="96" cy="73" r="3" fill="${c}" stroke="${dark}" stroke-width="1" />
               </g>
               <path d="M97 34 L99 28 L101 34 L107 36 L101 38 L99 44 L97 38 L91 36 Z" fill="#fff" opacity="0.82" />`
        }
      </g>
    `,
  };
}
