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
  const dark = isOff ? '#3d424d' : hasColor ? p : '#9a3412';
  return {
    faceY: 71,
    defs: `
      <radialGradient id="${g1}" cx="46%" cy="38%" r="64%">
        <stop offset="0%" stop-color="${c}" />
        <stop offset="52%" stop-color="${s}" />
        <stop offset="100%" stop-color="${p}" />
      </radialGradient>
    `,
    body: `
      <ellipse cx="44" cy="101" rx="7" ry="4" fill="${dark}" />
      <ellipse cx="76" cy="101" rx="7" ry="4" fill="${dark}" />
      <path d="M27 72 Q15 65 20 55 Q27 60 32 66 Z" fill="${p}" stroke="${dark}" stroke-width="1.2" stroke-linejoin="round" />
      <path d="M93 72 Q105 65 100 55 Q93 60 88 66 Z" fill="${p}" stroke="${dark}" stroke-width="1.2" stroke-linejoin="round" />
      <path class="pet-flame-outer" d="M60 12 Q67 27 76 34 Q82 28 84 34 Q86 44 96 52 Q87 62 92 75 Q85 83 84 94 Q72 95 60 103 Q48 95 36 94 Q35 83 28 75 Q33 62 24 52 Q34 44 36 34 Q38 28 44 34 Q53 27 60 12 Z" fill="url(#${g1})" stroke="${dark}" stroke-width="1.8" stroke-linejoin="round" />
      <ellipse cx="60" cy="73" rx="22" ry="19" fill="${c}" opacity="0.62" />
      <ellipse cx="48" cy="54" rx="6" ry="3.2" transform="rotate(-24 48 54)" fill="#fff" opacity="0.52" />
      ${isOff ? '' : `<circle class="pet-aura-mote" cx="24" cy="28" r="2.6" fill="${s}" /><circle class="pet-aura-mote is-delay" cx="96" cy="26" r="2.4" fill="${c}" /><path d="M88 14 l1.4 -3.4 l1.4 3.4 l3.4 1.4 l-3.4 1.4 l-1.4 3.4 l-1.4 -3.4 l-3.4 -1.4 z" fill="${s}" />`}
    `,
  };
}
