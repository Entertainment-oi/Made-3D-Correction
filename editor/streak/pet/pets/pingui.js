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
  const dark = isOff ? '#1f2937' : hasColor ? p : '#1e293b';
  const beak = isOff ? '#94a3b8' : '#f59e0b';
  const beakEdge = isOff ? '#475569' : '#b45309';
  return {
    faceY: 61,
    defs: `
      <linearGradient id="${g1}" x1="60" y1="22" x2="60" y2="104" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="${s}" />
        <stop offset="68%" stop-color="${p}" />
        <stop offset="100%" stop-color="${dark}" />
      </linearGradient>
    `,
    body: `
      <ellipse cx="44" cy="101" rx="10" ry="5" fill="${beak}" stroke="${beakEdge}" stroke-width="1.4" />
      <ellipse cx="76" cy="101" rx="10" ry="5" fill="${beak}" stroke="${beakEdge}" stroke-width="1.4" />
      <path d="M29 63 C16 68 14 84 25 91 C32 85 34 74 34 67 Z" fill="${p}" stroke="${dark}" stroke-width="1.6" stroke-linejoin="round" />
      <path d="M91 63 C104 68 106 84 95 91 C88 85 86 74 86 67 Z" fill="${p}" stroke="${dark}" stroke-width="1.6" stroke-linejoin="round" />
      <path d="M53 31 Q57 18 62 27 Q66 20 69 31 Z" fill="${p}" stroke="${dark}" stroke-width="1.4" stroke-linejoin="round" />
      <ellipse cx="60" cy="66" rx="31" ry="36" fill="url(#${g1})" stroke="${dark}" stroke-width="1.9" />
      <path d="M60 44 C49 38 36 46 37 64 C37 85 46 99 60 100 C74 99 83 85 83 64 C84 46 71 38 60 44 Z" fill="${c}" />
      <ellipse cx="46" cy="39" rx="7.5" ry="3.8" transform="rotate(-24 46 39)" fill="#fff" opacity="0.28" />
      <path d="M35 79 Q60 89 85 79 Q87 84 82 87 Q60 94 38 87 Q33 84 35 79 Z" fill="${isOff ? '#64748b' : '#38bdf8'}" stroke="${isOff ? '#334155' : '#0369a1'}" stroke-width="1.3" stroke-linejoin="round" />
      <path d="M72 82 L79 97 L70 98 L65 84 Z" fill="${isOff ? '#475569' : '#0284c7'}" stroke="${isOff ? '#334155' : '#075985'}" stroke-width="1.2" stroke-linejoin="round" />
    `,
    overlay: `
      <path d="M53.5 66 Q60 62 66.5 66 Q60 73.5 53.5 66 Z" fill="${beak}" stroke="${beakEdge}" stroke-width="1.3" stroke-linejoin="round" />
      <ellipse cx="58" cy="65.6" rx="2" ry="0.9" fill="#fef3c7" opacity="0.72" />
    `,
  };
}
