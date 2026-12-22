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
  const dark = isOff ? '#374151' : hasColor ? p : '#365314';
  const leaf1 = isOff ? '#64748b' : '#4ade80';
  const leaf2 = isOff ? '#94a3b8' : '#a3e635';
  return {
    faceY: 71,
    defs: `
      <radialGradient id="${g1}" cx="38%" cy="32%" r="68%">
        <stop offset="0%" stop-color="${c}" />
        <stop offset="52%" stop-color="${s}" />
        <stop offset="100%" stop-color="${p}" />
      </radialGradient>
    `,
    body: `
      <path d="M60 40 C60 28 58 23 56 19" fill="none" stroke="${dark}" stroke-width="4" stroke-linecap="round" />
      <path d="M58 26 C44 12 30 16 32 26 C35 34 49 32 58 26 Z" fill="${leaf1}" stroke="${dark}" stroke-width="1.5" stroke-linejoin="round" />
      <path d="M38 23 Q47 22 54 25" fill="none" stroke="${c}" stroke-width="1.2" stroke-linecap="round" opacity="0.65" />
      <path d="M59 24 C73 10 88 15 86 25 C83 33 68 31 59 24 Z" fill="${leaf2}" stroke="${dark}" stroke-width="1.5" stroke-linejoin="round" />
      <path d="M80 22 Q71 21 63 23" fill="none" stroke="#fff" stroke-width="1.2" stroke-linecap="round" opacity="0.65" />
      <path d="M29 74 Q19 67 21 59 Q28 62 32 69 Z" fill="${leaf1}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" />
      <path d="M91 74 Q101 67 99 59 Q92 62 88 69 Z" fill="${leaf1}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" />
      <ellipse cx="44" cy="100" rx="8" ry="4.5" fill="${isOff ? '#525866' : '#78350f'}" />
      <ellipse cx="76" cy="100" rx="8" ry="4.5" fill="${isOff ? '#525866' : '#78350f'}" />
      <path d="M35 83 H85 L79 103 H41 Z" fill="${isOff ? '#64748b' : '#c2410c'}" stroke="${isOff ? '#334155' : '#7c2d12'}" stroke-width="1.7" stroke-linejoin="round" />
      <rect x="31" y="79" width="58" height="8" rx="4" fill="${isOff ? '#94a3b8' : '#ea580c'}" stroke="${isOff ? '#334155' : '#7c2d12'}" stroke-width="1.6" />
      <circle cx="60" cy="64" r="27" fill="url(#${g1})" stroke="${dark}" stroke-width="1.8" />
      <ellipse cx="48" cy="49" rx="8.5" ry="4.2" transform="rotate(-24 48 49)" fill="#fff" opacity="0.38" />
      ${isOff ? '' : `<circle cx="91" cy="36" r="2.2" fill="#d9f99d" opacity="0.9" /><circle cx="24" cy="42" r="1.9" fill="#bbf7d0" opacity="0.85" />`}
    `,
  };
}
