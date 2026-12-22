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
  const dark = isOff ? '#334155' : hasColor ? p : '#1d4ed8';
  return {
    faceY: 73,
    defs: `
      <radialGradient id="${g1}" cx="38%" cy="30%" r="72%">
        <stop offset="0%" stop-color="${c}" />
        <stop offset="44%" stop-color="${s}" />
        <stop offset="100%" stop-color="${p}" />
      </radialGradient>
    `,
    body: `
      <ellipse cx="60" cy="102" rx="40" ry="6.5" fill="${p}" opacity="0.34" />
      <path d="M18 85 C18 47 37 31 60 31 C83 31 102 47 102 85 C103 97 93 103 83 101 Q72 106 60 101 Q48 106 37 101 C27 103 17 97 18 85 Z" fill="url(#${g1})" stroke="${dark}" stroke-width="1.9" />
      <path d="M27 89 C38 98 82 98 93 89 C90 96 76 101 60 100 C44 101 30 96 27 89 Z" fill="#fff" opacity="0.22" />
      <ellipse cx="42" cy="50" rx="11.5" ry="5.5" transform="rotate(-24 42 50)" fill="#fff" opacity="0.54" />
      <circle cx="32" cy="63" r="3" fill="#fff" opacity="0.44" />
      <circle cx="85" cy="84" r="5" fill="${c}" opacity="0.36" stroke="#fff" stroke-width="0.9" stroke-opacity="0.48" />
      <circle cx="78" cy="93" r="2.8" fill="#fff" opacity="0.34" />
      <circle cx="33" cy="88" r="2.4" fill="#fff" opacity="0.28" />
      ${isOff ? '' : `<circle class="pet-aura-mote" cx="22" cy="36" r="4.2" fill="${s}" opacity="0.82" stroke="#fff" stroke-width="1" stroke-opacity="0.55" /><circle class="pet-aura-mote is-delay" cx="98" cy="44" r="3.2" fill="${c}" opacity="0.86" />`}
    `,
  };
}
