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
  const fBase = isOff ? '#3d424d' : hasColor ? p : '#b91c00';
  return {
    faceY: 74,
    defs: `
      <linearGradient id="${g1}" x1="60" y1="108" x2="60" y2="10" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="${fBase}" />
        <stop offset="45%" stop-color="${p}" />
        <stop offset="100%" stop-color="${s}" />
      </linearGradient>
      <linearGradient id="${g2}" x1="60" y1="104" x2="60" y2="34" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="${p}" />
        <stop offset="52%" stop-color="${s}" />
        <stop offset="100%" stop-color="${c}" />
      </linearGradient>
    `,
    body: `
      <g class="pet-flame-body">
        <ellipse cx="60" cy="100" rx="28" ry="8" fill="${s}" opacity="${isOff ? '0.08' : '0.24'}" />
        <path class="pet-flame-outer" d="M60 11 C68 26 78 35 84 44 C85 37 87 34 89 36 C93 46 96 56 95 69 C94 92 81 106 60 107 C39 106 25 92 25 69 C25 54 31 44 37 35 C38 41 42 44 45 45 C42 35 45 25 51 19 C52 27 55 31 56 32 C55 23 57 16 60 11 Z" fill="url(#${g1})" stroke="${fBase}" stroke-width="1.4" stroke-linejoin="round" />
        <path class="pet-flame-inner" d="M61 36 C68 50 82 61 83 78 C84 96 73 103 60 104 C47 103 36 95 38 77 C40 61 52 49 61 36 Z" fill="url(#${g2})" />
        <ellipse cx="60" cy="86" rx="14" ry="12" fill="${c}" opacity="${isOff ? '0.22' : '0.52'}" />
        <ellipse cx="47" cy="63" rx="5" ry="9.5" transform="rotate(18 47 63)" fill="#fff" opacity="0.28" />
        <circle cx="43" cy="79" r="2.2" fill="#fff" opacity="0.24" />
        ${isOff ? `<path class="pet-smoke" d="M56 26 Q48 16 58 8 Q66 2 58 -6" fill="none" stroke="rgba(180,190,210,0.55)" stroke-width="3" stroke-linecap="round" />` : `<circle class="pet-aura-mote" cx="27" cy="36" r="2.8" fill="${s}" /><circle class="pet-aura-mote is-delay" cx="93" cy="30" r="2.4" fill="${c}" /><path class="pet-aura-mote" d="M84 17 l1.2 -3 l1.2 3 l3 1.2 l-3 1.2 l-1.2 3 l-1.2 -3 l-3 -1.2 z" fill="${s}" opacity="0.88" />`}
      </g>
    `,
  };
}
