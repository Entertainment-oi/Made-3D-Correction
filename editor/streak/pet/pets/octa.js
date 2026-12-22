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
  return {
    faceY: 66,
    defs: `
      <linearGradient id="${g1}" x1="20" y1="14" x2="100" y2="108" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="${c}" />
        <stop offset="48%" stop-color="${s}" />
        <stop offset="100%" stop-color="${p}" />
      </linearGradient>
      <radialGradient id="${g2}" cx="50%" cy="50%" r="55%">
        <stop offset="0%" stop-color="#fff" stop-opacity="0.95" />
        <stop offset="100%" stop-color="${c}" stop-opacity="0.72" />
      </radialGradient>
    `,
    body: `
      <g class="pet-octa">
        <!-- Hovering satellite crystal shards -->
        <polygon points="15,44 21,36 24,47 18,54" fill="${s}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" />
        <polygon points="105,44 99,36 96,47 102,54" fill="${c}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" />
        <polygon points="19,86 24,80 26,89 21,93" fill="${c}" stroke="${dark}" stroke-width="1.1" stroke-linejoin="round" opacity="0.88" />
        <polygon points="101,86 96,80 94,89 99,93" fill="${s}" stroke="${dark}" stroke-width="1.1" stroke-linejoin="round" opacity="0.88" />
        <!-- Main beveled octahedron shell -->
        <polygon points="60,12 98,64 60,108 22,64" fill="url(#${g1})" stroke="${dark}" stroke-width="2" stroke-linejoin="round" />
        <!-- 3D facet shading -->
        <polygon points="60,12 98,64 60,64" fill="#fff" opacity="0.22" />
        <polygon points="60,12 22,64 60,64" fill="#fff" opacity="0.08" />
        <polygon points="60,108 98,64 60,64" fill="${dark}" opacity="0.24" />
        <polygon points="60,108 22,64 60,64" fill="${dark}" opacity="0.1" />
        <!-- Wireframe facet ribs -->
        <path d="M60 12 L60 108 M22 64 L98 64 M41 38 L79 38 M41 90 L79 90" fill="none" stroke="#fff" stroke-opacity="0.28" stroke-width="1.2" />
        <!-- Clean bright central visor plate for sharp face contrast -->
        <path d="M40 50 Q60 44 80 50 Q86 64 80 78 Q60 84 40 78 Q34 64 40 50 Z" fill="url(#${g2})" stroke="${dark}" stroke-width="1.4" opacity="0.96" />
        <path d="M45 53 Q60 49 74 53" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity="0.65" />
        <!-- Glowing vertex nodes -->
        <circle cx="60" cy="12" r="3" fill="#fff" stroke="${dark}" stroke-width="1.1" />
        <circle cx="22" cy="64" r="2.8" fill="${c}" stroke="${dark}" stroke-width="1.1" />
        <circle cx="98" cy="64" r="2.8" fill="${c}" stroke="${dark}" stroke-width="1.1" />
        <circle cx="60" cy="108" r="2.8" fill="${s}" stroke="${dark}" stroke-width="1.1" />
      </g>
    `,
  };
}
