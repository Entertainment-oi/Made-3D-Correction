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
  const dark = isOff ? '#373c46' : hasColor ? p : '#14532d';
  const potBase = isOff ? '#525866' : '#c2410c';
  const potRim = isOff ? '#64748b' : '#ea580c';
  const potDark = isOff ? '#334155' : '#7c2d12';
  return {
    faceY: 64,
    defs: `
      <linearGradient id="${g1}" x1="34" y1="24" x2="86" y2="90" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="${c}" />
        <stop offset="28%" stop-color="${s}" />
        <stop offset="100%" stop-color="${p}" />
      </linearGradient>
      <linearGradient id="${g2}" x1="36" y1="84" x2="84" y2="106" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="${potRim}" />
        <stop offset="100%" stop-color="${potBase}" />
      </linearGradient>
    `,
    body: `
      <g class="pet-cactus">
        <!-- Asymmetrical cute waving cactus arms -->
        <path d="M36 67 H23 C17 67 16 58 20 48" fill="none" stroke="${dark}" stroke-width="14.5" stroke-linecap="round" />
        <path d="M36 67 H23 C17 67 16 58 20 48" fill="none" stroke="${p}" stroke-width="11" stroke-linecap="round" />
        <path d="M21 53 C20 58 21 63 26 64" fill="none" stroke="#fff" stroke-opacity="0.22" stroke-width="2" stroke-linecap="round" />

        <path d="M84 59 H96 C102 59 103 50 99 40" fill="none" stroke="${dark}" stroke-width="14.5" stroke-linecap="round" />
        <path d="M84 59 H96 C102 59 103 50 99 40" fill="none" stroke="${s}" stroke-width="11" stroke-linecap="round" />
        <path d="M97 45 C98 50 97 55 92 56" fill="none" stroke="#fff" stroke-opacity="0.22" stroke-width="2" stroke-linecap="round" />

        <!-- Main ribbed cactus body -->
        <rect x="33" y="27" width="54" height="63" rx="27" fill="url(#${g1})" stroke="${dark}" stroke-width="1.8" />
        <path d="M45 34 Q42 58 45 81 M75 34 Q78 58 75 81 M60 28 V82" stroke="${dark}" stroke-opacity="0.22" stroke-width="1.6" stroke-linecap="round" fill="none" />
        <path d="M38 40 L34 38 M36 56 L31 55 M82 40 L86 38 M84 56 L89 55 M46 35 L45 31 M74 35 L75 31" stroke="${c}" stroke-width="1.5" stroke-linecap="round" opacity="0.88" />
        <ellipse cx="47" cy="40" rx="6.5" ry="3.5" transform="rotate(-24 47 40)" fill="#fff" opacity="0.3" />

        <!-- Terracotta pot with rim & stripe -->
        <path d="M37 86 H83 L76 105 H44 Z" fill="url(#${g2})" stroke="${potDark}" stroke-width="1.6" stroke-linejoin="round" />
        <path d="M41 95 H79" stroke="#fed7aa" stroke-width="2.2" opacity="0.48" />
        <rect x="33" y="81" width="54" height="8" rx="4" fill="${potRim}" stroke="${potDark}" stroke-width="1.5" />
        <path d="M39 83.8 H64" stroke="#fff" stroke-width="1.5" stroke-linecap="round" opacity="0.32" />

        <!-- Lush multi-petal cactus blossom -->
        <g transform="translate(60, 23)">
          <circle cx="-7" cy="1" r="4.6" fill="${isOff ? '#757d8c' : '#ec4899'}" stroke="${isOff ? '#475569' : '#9d174d'}" stroke-width="1" />
          <circle cx="7" cy="1" r="4.6" fill="${isOff ? '#757d8c' : '#ec4899'}" stroke="${isOff ? '#475569' : '#9d174d'}" stroke-width="1" />
          <circle cx="-4" cy="-5" r="4.8" fill="${isOff ? '#94a3b8' : '#f472b6'}" stroke="${isOff ? '#475569' : '#9d174d'}" stroke-width="1" />
          <circle cx="4" cy="-5" r="4.8" fill="${isOff ? '#94a3b8' : '#f472b6'}" stroke="${isOff ? '#475569' : '#9d174d'}" stroke-width="1" />
          <circle cx="0" cy="-7" r="4.5" fill="${isOff ? '#94a3b8' : '#fb7185'}" />
          <circle cx="0" cy="-1" r="3.8" fill="${isOff ? '#cbd5e1' : '#fef08a'}" stroke="${isOff ? '#64748b' : '#d97706'}" stroke-width="1" />
        </g>
      </g>
    `,
  };
}
