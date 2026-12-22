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
  const dark = isOff ? '#373c46' : hasColor ? p : '#881337';
  const gold = isOff ? '#cbd5e1' : '#fde047';
  const beak = isOff ? '#94a3b8' : '#f59e0b';
  const gWing = `${uid}_phx_wing`;
  return {
    faceY: 63,
    defs: `
      <linearGradient id="${g1}" x1="60" y1="106" x2="60" y2="14" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="${isOff ? '#3f4552' : hasColor ? p : '#be123c'}" />
        <stop offset="48%" stop-color="${p}" />
        <stop offset="100%" stop-color="${s}" />
      </linearGradient>
      <linearGradient id="${gWing}" x1="12" y1="22" x2="108" y2="82" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="${c}" />
        <stop offset="52%" stop-color="${s}" />
        <stop offset="100%" stop-color="${isOff ? '#475569' : hasColor ? p : '#be123c'}" />
      </linearGradient>
    `,
    body: `
      <g class="pet-phoenix">
        <!-- Flowing twin ribbon tail feathers -->
        <path d="M52 86 C38 96 34 108 42 110 C47 104 51 98 56 91 Z" fill="${p}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" />
        <path d="M68 86 C82 96 86 108 78 110 C73 104 69 98 64 91 Z" fill="${p}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" />
        <path d="M56 88 C52 100 55 110 60 112 C65 110 68 100 64 88 Z" fill="${gold}" stroke="${dark}" stroke-width="1.2" stroke-linejoin="round" />
        <!-- Layered sweeping phoenix flame wings -->
        <g class="pet-wing-l">
          <path d="M38 66 C12 52 2 32 10 20 C22 28 32 34 42 46 Z" fill="url(#${gWing})" stroke="${dark}" stroke-width="1.5" stroke-linejoin="round" />
          <path d="M38 72 C14 68 8 54 14 44 C24 52 32 54 40 60 Z" fill="${s}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" />
          <path d="M40 78 C22 80 18 72 22 64 C29 68 34 70 42 71 Z" fill="${gold}" stroke="${dark}" stroke-width="1.1" stroke-linejoin="round" />
        </g>
        <g class="pet-wing-r">
          <path d="M82 66 C108 52 118 32 110 20 C98 28 88 34 78 46 Z" fill="url(#${gWing})" stroke="${dark}" stroke-width="1.5" stroke-linejoin="round" />
          <path d="M82 72 C106 68 112 54 106 44 C96 52 88 54 80 60 Z" fill="${s}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" />
          <path d="M80 78 C98 80 102 72 98 64 C91 68 86 70 78 71 Z" fill="${gold}" stroke="${dark}" stroke-width="1.1" stroke-linejoin="round" />
        </g>
        <!-- Royal triple-plume flame crest -->
        <path d="M51 36 C43 24 41 14 47 13 C52 18 54 25 56 33 Z" fill="${s}" stroke="${dark}" stroke-width="1.2" stroke-linejoin="round" />
        <path d="M69 36 C77 24 79 14 73 13 C68 18 66 25 64 33 Z" fill="${s}" stroke="${dark}" stroke-width="1.2" stroke-linejoin="round" />
        <path d="M60 6 C68 18 70 28 60 36 C50 28 52 18 60 6 Z" fill="${gold}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" />
        <circle cx="60" cy="18" r="2.6" fill="#fff" opacity="0.88" />
        <!-- Little golden talons -->
        <ellipse cx="48" cy="96" rx="6" ry="3.6" fill="${beak}" stroke="${dark}" stroke-width="1.1" />
        <ellipse cx="72" cy="96" rx="6" ry="3.6" fill="${beak}" stroke="${dark}" stroke-width="1.1" />
        <!-- Plump royal phoenix body -->
        <ellipse cx="60" cy="65" rx="29" ry="31" fill="url(#${g1})" stroke="${dark}" stroke-width="1.8" />
        <!-- Bright glowing chest disc for sharp eyes -->
        <ellipse cx="60" cy="68" rx="22" ry="23" fill="${c}" opacity="0.94" stroke="${gold}" stroke-width="1.2" />
        <path d="M52 82 L60 88 L68 82 L60 77 Z" fill="${gold}" opacity="0.8" />
        <ellipse cx="47" cy="48" rx="7" ry="4" transform="rotate(-24 47 48)" fill="#fff" opacity="0.34" />
        ${
          isOff
            ? ''
            : `<circle cx="24" cy="16" r="2.4" fill="${gold}" opacity="0.9" />
               <circle cx="96" cy="18" r="2.1" fill="#fff" opacity="0.88" />`
        }
      </g>
    `,
    overlay: `
      <path d="M55.8 66.5 Q60 64.5 64.2 66.5 Q62 71.8 60 73.2 Q58 71.8 55.8 66.5 Z" fill="${beak}" stroke="${dark}" stroke-width="1.1" stroke-linejoin="round" />
      <ellipse cx="58.7" cy="67" rx="1.2" ry="0.6" fill="#fff" opacity="0.72" />
    `,
  };
}
