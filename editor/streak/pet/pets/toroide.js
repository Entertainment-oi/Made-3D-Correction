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
  const dark = isOff ? '#373c46' : hasColor ? p : '#4c1d95';
  const glaze = isOff ? '#9ca3af' : hasColor ? s : '#f472b6';
  return {
    faceY: 66,
    defs: `
      <radialGradient id="${g1}" cx="38%" cy="30%" r="72%">
        <stop offset="0%" stop-color="${c}" />
        <stop offset="48%" stop-color="${s}" />
        <stop offset="100%" stop-color="${p}" />
      </radialGradient>
      <radialGradient id="${g2}" cx="50%" cy="42%" r="58%">
        <stop offset="0%" stop-color="#fff" />
        <stop offset="72%" stop-color="${c}" />
        <stop offset="100%" stop-color="${s}" />
      </radialGradient>
    `,
    body: `
      <g class="pet-torus">
        ${
          isOff
            ? ''
            : `<g transform="rotate(-14 60 65)">
                 <ellipse class="pet-aura-orbit-flow" cx="60" cy="65" rx="48" ry="15" fill="none" stroke="${c}" stroke-width="1.8" stroke-dasharray="7 10" stroke-linecap="round" opacity="0.6" />
               </g>`
        }
        <!-- Outer sculpted 3D torus cushion -->
        <circle cx="60" cy="64" r="39" fill="url(#${g1})" stroke="${dark}" stroke-width="1.9" />
        <!-- Subtle torus shading rings -->
        <circle cx="60" cy="64" r="30.5" fill="none" stroke="#fff" stroke-opacity="0.18" stroke-width="3.2" />
        <!-- Scalloped neon glaze drip across upper rim -->
        <path d="M24 55 C28 36 44 25 60 25 C76 25 92 36 96 55 C90 49 84 54 78 48 C72 54 66 46 60 51 C54 46 48 54 42 48 C36 54 30 49 24 55 Z" fill="${glaze}" opacity="0.62" />
        <!-- Floating sprinkle motes on glaze -->
        <rect x="38" y="34" width="6.5" height="2.6" rx="1.3" transform="rotate(-24 38 34)" fill="#fef08a" opacity="0.92" />
        <rect x="74" y="31" width="6.5" height="2.6" rx="1.3" transform="rotate(28 74 31)" fill="#a5f3fc" opacity="0.92" />
        <rect x="57" y="29" width="5.5" height="2.4" rx="1.2" transform="rotate(6 57 29)" fill="#fff" opacity="0.9" />
        <rect x="86" y="42" width="5.5" height="2.4" rx="1.2" transform="rotate(52 86 42)" fill="#fde047" opacity="0.88" />
        <!-- Inner glossy ring rim + bright floating core pearl for crystal-clear eyes -->
        <circle cx="60" cy="64" r="24" fill="${dark}" opacity="0.22" />
        <circle cx="60" cy="64" r="21" fill="url(#${g2})" stroke="${dark}" stroke-width="1.4" />
        <ellipse cx="44" cy="40" rx="11" ry="4.5" transform="rotate(-26 44 40)" fill="#fff" opacity="0.44" />
        <ellipse cx="52" cy="52" rx="6.5" ry="2.8" transform="rotate(-22 52 52)" fill="#fff" opacity="0.58" />
      </g>
    `,
  };
}
