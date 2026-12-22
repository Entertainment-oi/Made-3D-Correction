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
  const dark = isOff ? '#373c46' : hasColor ? p : '#4a044e';
  const stem = isOff ? '#cbd5e1' : hasColor ? c : '#fff7ed';
  const spot = isOff ? '#94a3b8' : '#fef08a';
  return {
    faceY: 79,
    defs: `
      <radialGradient id="${g1}" cx="40%" cy="28%" r="74%">
        <stop offset="0%" stop-color="${c}" />
        <stop offset="46%" stop-color="${s}" />
        <stop offset="100%" stop-color="${p}" />
      </radialGradient>
    `,
    body: `
      <g class="pet-mushroom">
        <!-- Cute little floating bioluminescent spores -->
        ${
          isOff
            ? ''
            : `<circle cx="18" cy="46" r="3.4" fill="${c}" opacity="0.82" />
               <circle cx="13" cy="60" r="2.2" fill="${spot}" opacity="0.78" />
               <circle cx="102" cy="44" r="3.6" fill="${spot}" opacity="0.86" />
               <circle cx="106" cy="58" r="2.2" fill="${c}" opacity="0.75" />`
        }
        <!-- Cute little mossy root feet -->
        <ellipse cx="48" cy="102" rx="7.5" ry="4" fill="${p}" stroke="${dark}" stroke-width="1.3" />
        <ellipse cx="72" cy="102" rx="7.5" ry="4" fill="${p}" stroke="${dark}" stroke-width="1.3" />
        <!-- Plump sculpted mushroom stem -->
        <path d="M40 58 C38 78 38 96 44 102 C50 106 70 106 76 102 C82 96 82 78 80 58 Z" fill="${stem}" stroke="${dark}" stroke-width="1.7" stroke-linejoin="round" />
        <!-- Cute ruffled neck gill collar -->
        <path d="M36 62 Q43 70 50 64 Q60 72 70 64 Q77 70 84 62 Q60 56 36 62 Z" fill="${s}" stroke="${dark}" stroke-width="1.2" opacity="0.82" />
        <!-- Glowing under-cap shadow -->
        <ellipse cx="60" cy="60" rx="38" ry="9" fill="${dark}" opacity="0.32" />
        <!-- Flared enchanted bell cap -->
        <path d="M16 61 C17 28 36 14 60 14 C84 14 103 28 104 61 Q82 68 60 63 Q38 68 16 61 Z" fill="url(#${g1})" stroke="${dark}" stroke-width="1.9" stroke-linejoin="round" />
        <!-- Haloed glowing neon cap spots -->
        <circle cx="41" cy="40" r="8.5" fill="${spot}" opacity="0.28" />
        <circle cx="41" cy="40" r="5.5" fill="${c}" stroke="#fff" stroke-width="1" opacity="0.92" />
        <circle cx="74" cy="32" r="7.5" fill="${spot}" opacity="0.28" />
        <circle cx="74" cy="32" r="4.8" fill="${spot}" stroke="#fff" stroke-width="1" opacity="0.92" />
        <circle cx="85" cy="48" r="4.2" fill="${c}" opacity="0.88" />
        <circle cx="57" cy="24" r="3.4" fill="#fff" opacity="0.72" />
        <ellipse cx="38" cy="28" rx="9" ry="4" transform="rotate(-26 38 28)" fill="#fff" opacity="0.4" />
      </g>
    `,
  };
}
