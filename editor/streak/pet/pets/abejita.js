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
  const dark = isOff ? '#373c46' : '#1f2937';
  const wingFill = isOff ? '#94a3b8' : '#e0f2fe';
  const wingEdge = isOff ? '#64748b' : '#7dd3fc';
  return {
    faceY: 66,
    defs: `
      <linearGradient id="${g1}" x1="60" y1="30" x2="60" y2="104" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="${c}" />
        <stop offset="30%" stop-color="${s}" />
        <stop offset="100%" stop-color="${p}" />
      </linearGradient>
    `,
    body: `
      <g class="pet-bee">
        <!-- Curled antennae with glowing pollen tips -->
        <path d="M48 39 Q40 22 31 24" fill="none" stroke="${dark}" stroke-width="2.6" stroke-linecap="round" />
        <circle cx="30" cy="24" r="4" fill="${s}" stroke="${dark}" stroke-width="1.3" />
        <path d="M72 39 Q80 22 89 24" fill="none" stroke="${dark}" stroke-width="2.6" stroke-linecap="round" />
        <circle cx="90" cy="24" r="4" fill="${s}" stroke="${dark}" stroke-width="1.3" />
        <!-- Layered translucent veined wings -->
        <g class="pet-wing-l">
          <ellipse cx="26" cy="50" rx="18" ry="10.5" transform="rotate(-24 26 50)" fill="${wingFill}" stroke="${wingEdge}" stroke-width="1.5" opacity="0.92" />
          <path d="M38 54 Q26 49 16 46 M34 56 Q26 54 20 54" stroke="${wingEdge}" stroke-width="1" fill="none" opacity="0.7" />
          <ellipse cx="29" cy="61" rx="10" ry="6" transform="rotate(-8 29 61)" fill="${wingFill}" stroke="${wingEdge}" stroke-width="1.2" opacity="0.78" />
        </g>
        <g class="pet-wing-r">
          <ellipse cx="94" cy="50" rx="18" ry="10.5" transform="rotate(24 94 50)" fill="${wingFill}" stroke="${wingEdge}" stroke-width="1.5" opacity="0.92" />
          <path d="M82 54 Q94 49 104 46 M86 56 Q94 54 100 54" stroke="${wingEdge}" stroke-width="1" fill="none" opacity="0.7" />
          <ellipse cx="91" cy="61" rx="10" ry="6" transform="rotate(8 91 61)" fill="${wingFill}" stroke="${wingEdge}" stroke-width="1.2" opacity="0.78" />
        </g>
        <!-- Cute tiny stinger -->
        <polygon points="56,97 64,97 60,108" fill="${dark}" stroke="${dark}" stroke-width="1" stroke-linejoin="round" />
        <!-- Plump fuzzy bee body -->
        <ellipse cx="60" cy="68" rx="34" ry="30" fill="url(#${g1})" stroke="${dark}" stroke-width="1.7" />
        <!-- Curved bee stripes -->
        <path d="M27 77 Q60 85 93 77 Q92 84 89 86 Q60 93 31 86 Q28 84 27 77 Z" fill="${dark}" opacity="0.86" />
        <path d="M35 89 Q60 96 85 89 Q82 95 75 97 Q60 101 45 97 Q38 95 35 89 Z" fill="${dark}" opacity="0.86" />
        <!-- Fluffy cream collar / neck ruff -->
        <path d="M37 42 Q44 37 50 41 Q55 36 60 40 Q65 36 70 41 Q76 37 83 42 Q76 47 68 45 Q60 48 52 45 Q44 47 37 42 Z" fill="${c}" opacity="0.72" />
        <ellipse cx="46" cy="50" rx="9.5" ry="4.4" transform="rotate(-22 46 50)" fill="#fff" opacity="0.38" />
        ${
          isOff
            ? ''
            : `<circle cx="16" cy="36" r="2.2" fill="#fef08a" opacity="0.9" />
               <circle cx="104" cy="38" r="1.9" fill="#fde047" opacity="0.85" />`
        }
      </g>
    `,
  };
}
