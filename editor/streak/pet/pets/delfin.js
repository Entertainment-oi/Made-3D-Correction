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
  const dark = isOff ? '#373c46' : hasColor ? p : '#0c4a6e';
  const belly = isOff ? '#cbd5e1' : hasColor ? c : '#f0f9ff';
  return {
    faceY: 64,
    defs: `
      <radialGradient id="${g1}" cx="38%" cy="32%" r="72%">
        <stop offset="0%" stop-color="${c}" />
        <stop offset="34%" stop-color="${s}" />
        <stop offset="100%" stop-color="${p}" />
      </radialGradient>
    `,
    body: `
      <g class="pet-dolphin">
        <!-- Playful tail fluke sweeping behind right side -->
        <path d="M84 82 C98 84 109 78 112 68 C104 71 99 72 95 75 C101 64 98 55 92 52 C92 61 88 69 78 74 Z" fill="${p}" stroke="${dark}" stroke-width="1.5" stroke-linejoin="round" />
        <!-- Curved dorsal fin -->
        <path d="M49 38 C54 16 68 12 76 26 C68 30 66 36 65 42 Z" fill="${s}" stroke="${dark}" stroke-width="1.5" stroke-linejoin="round" />
        <path d="M56 31 Q62 21 69 24" fill="none" stroke="#fff" stroke-opacity="0.34" stroke-width="1.8" stroke-linecap="round" />
        <!-- Water spout puff above forehead -->
        ${
          isOff
            ? ''
            : `<path d="M46 31 Q42 20 35 20 M46 31 Q49 19 55 18" fill="none" stroke="#e0f2fe" stroke-width="2" stroke-linecap="round" opacity="0.88" />
               <circle cx="33" cy="20" r="2.2" fill="#fff" opacity="0.9" />
               <circle cx="57" cy="18" r="1.9" fill="#e0f2fe" opacity="0.85" />`
        }
        <!-- Cute rounded side flippers -->
        <path d="M29 70 C14 76 11 88 22 93 C30 90 34 83 37 77 Z" fill="${p}" stroke="${dark}" stroke-width="1.5" stroke-linejoin="round" />
        <path d="M90 70 C104 76 106 88 95 92 C88 89 84 82 82 77 Z" fill="${p}" stroke="${dark}" stroke-width="1.5" stroke-linejoin="round" />
        <!-- Plump sculpted dolphin body -->
        <ellipse cx="59" cy="67" rx="36" ry="30" fill="url(#${g1})" stroke="${dark}" stroke-width="1.8" />
        <!-- Soft sweeping cream belly -->
        <path d="M28 74 C36 68 48 73 59 73 C70 73 82 68 90 74 C86 89 74 96 59 96 C44 96 32 89 28 74 Z" fill="${belly}" opacity="0.94" />
        <!-- Cute rounded snout hint -->
        <ellipse cx="59" cy="74" rx="12" ry="6.5" fill="${belly}" stroke="${dark}" stroke-width="1.1" opacity="0.9" />
        <ellipse cx="42" cy="48" rx="9.5" ry="4.5" transform="rotate(-24 42 48)" fill="#fff" opacity="0.42" />
        ${
          isOff
            ? ''
            : `<circle cx="19" cy="44" r="3" fill="#e0f2fe" stroke="${c}" stroke-width="1" opacity="0.82" />
               <circle cx="15" cy="54" r="1.8" fill="#fff" opacity="0.72" />`
        }
      </g>
    `,
  };
}
