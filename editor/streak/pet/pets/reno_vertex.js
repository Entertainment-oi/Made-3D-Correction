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
  const noseGlow = `${uid}_rn_glow`;
  const bodyGrad = `${uid}_rn_body`;
  const antlerGrad = `${uid}_rn_ant`;
  return {
    faceY: 60,
    defs: `
      <radialGradient id="${bodyGrad}" cx="40%" cy="32%" r="72%">
        <stop offset="0%" stop-color="${hasColor ? s : '#ea8c3e'}" />
        <stop offset="56%" stop-color="${hasColor ? p : '#b45309'}" />
        <stop offset="100%" stop-color="${isOff ? '#3d424d' : hasColor ? p : '#78350f'}" />
      </radialGradient>
      <linearGradient id="${antlerGrad}" x1="20" y1="6" x2="100" y2="42" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#fef08a" />
        <stop offset="55%" stop-color="#f59e0b" />
        <stop offset="100%" stop-color="#b45309" />
      </linearGradient>
      <radialGradient id="${noseGlow}" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#ff4d6d" stop-opacity="0.95" />
        <stop offset="48%" stop-color="#ef4444" stop-opacity="0.52" />
        <stop offset="100%" stop-color="#ef4444" stop-opacity="0" />
      </radialGradient>
    `,
    body: `
      <g class="pet-reno-group">
        <!-- Low-poly golden geometric antlers -->
        <path d="M44 40 L33 22 L20 20 L31 15 L29 6 L39 14 L44 7 L44 19 L50 36 Z" fill="url(#${antlerGrad})" stroke="#78350f" stroke-width="1.5" stroke-linejoin="round" />
        <path d="M76 40 L87 22 L100 20 L89 15 L91 6 L81 14 L76 7 L76 19 L70 36 Z" fill="url(#${antlerGrad})" stroke="#78350f" stroke-width="1.5" stroke-linejoin="round" />
        <path d="M33 22 L44 19 L46 34" fill="none" stroke="#fffbeb" stroke-width="1" opacity="0.55" stroke-linejoin="round" />
        <path d="M87 22 L76 19 L74 34" fill="none" stroke="#fffbeb" stroke-width="1" opacity="0.55" stroke-linejoin="round" />
        <circle cx="20" cy="20" r="2.2" fill="#fffbeb" stroke="#d97706" stroke-width="1" />
        <circle cx="29" cy="6" r="2.1" fill="#fffbeb" stroke="#d97706" stroke-width="1" />
        <circle cx="100" cy="20" r="2.2" fill="#fffbeb" stroke="#d97706" stroke-width="1" />
        <circle cx="91" cy="6" r="2.1" fill="#fffbeb" stroke="#d97706" stroke-width="1" />

        <!-- Cozy little ears -->
        <path d="M34 49 Q18 40 16 51 Q20 60 35 58 Z" fill="url(#${bodyGrad})" stroke="#451a03" stroke-width="1.6" stroke-linejoin="round" />
        <path d="M31 51 Q22 46 21 51 Q24 56 32 55 Z" fill="#fed7aa" opacity="0.88" />
        <path d="M86 49 Q102 40 104 51 Q100 60 85 58 Z" fill="url(#${bodyGrad})" stroke="#451a03" stroke-width="1.6" stroke-linejoin="round" />
        <path d="M89 51 Q98 46 99 51 Q96 56 88 55 Z" fill="#fed7aa" opacity="0.88" />

        <!-- Little hooves / lower body -->
        <ellipse cx="44" cy="101" rx="8" ry="5" fill="#451a03" />
        <ellipse cx="76" cy="101" rx="8" ry="5" fill="#451a03" />
        <path d="M34 78 C32 95 41 103 60 103 C79 103 88 95 86 78 Z" fill="url(#${bodyGrad})" stroke="#451a03" stroke-width="1.7" />
        <ellipse cx="60" cy="91" rx="14" ry="10" fill="${c}" opacity="0.92" />

        <!-- Red festive collar + golden jingle bell -->
        <path d="M36 79 Q60 90 84 79" fill="none" stroke="#dc2626" stroke-width="6.5" stroke-linecap="round" />
        <path d="M37 78.5 Q60 89 83 78.5" fill="none" stroke="#fca5a5" stroke-width="1.2" stroke-linecap="round" opacity="0.65" />
        <circle cx="60" cy="87" r="5.5" fill="#fbbf24" stroke="#78350f" stroke-width="1.4" />
        <circle cx="60" cy="88.5" r="1.3" fill="#78350f" />
        <line x1="56.5" y1="88" x2="63.5" y2="88" stroke="#78350f" stroke-width="0.9" opacity="0.55" />

        <!-- Head with soft cream muzzle patch -->
        <ellipse cx="60" cy="59" rx="29" ry="24.5" fill="url(#${bodyGrad})" stroke="#451a03" stroke-width="1.8" />
        <ellipse cx="48" cy="44" rx="10" ry="5" transform="rotate(-18 48 44)" fill="#fff" opacity="0.22" />
        <ellipse cx="60" cy="68.5" rx="16.5" ry="10.5" fill="${c}" opacity="0.92" />

        <!-- Holly accent beside right antler -->
        <g transform="translate(71,36) rotate(16)">
          <ellipse cx="-4" cy="2" rx="5.5" ry="2.8" transform="rotate(-24 -4 2)" fill="#16a34a" stroke="#14532d" stroke-width="1" />
          <ellipse cx="5" cy="1" rx="5.2" ry="2.7" transform="rotate(22 5 1)" fill="#22c55e" stroke="#14532d" stroke-width="1" />
          <circle cx="0" cy="3" r="2.6" fill="#ef4444" stroke="#7f1d1d" stroke-width="0.8" />
          <circle cx="-0.7" cy="2.1" r="0.8" fill="#fecaca" />
        </g>
      </g>
    `,
    overlay: `
      <g class="pet-reno-nose">
        ${isOff ? '' : `<circle cx="60" cy="65.5" r="11" fill="url(#${noseGlow})" opacity="0.72" />`}
        <ellipse cx="60" cy="65.5" rx="5.6" ry="4.4" fill="${isOff ? '#64748b' : '#ef4444'}" stroke="${isOff ? '#334155' : '#7f1d1d'}" stroke-width="1.3" />
        <ellipse cx="58" cy="63.9" rx="2.1" ry="1.2" fill="#fff" opacity="0.8" />
      </g>
    `,
  };
}
