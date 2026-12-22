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
  const dark = isOff ? '#373c46' : hasColor ? p : '#312e81';
  const beak = isOff ? '#94a3b8' : '#f59e0b';
  const beakDark = isOff ? '#475569' : '#b45309';
  return {
    faceY: 61,
    defs: `
      <linearGradient id="${g1}" x1="60" y1="22" x2="60" y2="104" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="${s}" />
        <stop offset="56%" stop-color="${p}" />
        <stop offset="100%" stop-color="${dark}" />
      </linearGradient>
    `,
    body: `
      <g class="pet-owl">
        <!-- Little perched orange talons -->
        <g fill="${beak}" stroke="${beakDark}" stroke-width="1.1">
          <ellipse cx="43" cy="102" rx="4.2" ry="3.2" />
          <ellipse cx="49" cy="102" rx="4.2" ry="3.2" />
          <ellipse cx="71" cy="102" rx="4.2" ry="3.2" />
          <ellipse cx="77" cy="102" rx="4.2" ry="3.2" />
        </g>
        <!-- Folded feathered wings -->
        <path d="M30 62 C15 69 14 88 28 94 C34 86 36 74 34 62 Z" fill="${p}" stroke="${dark}" stroke-width="1.5" stroke-linejoin="round" />
        <path d="M22 76 Q26 80 30 77 M21 84 Q25 88 29 85" fill="none" stroke="${c}" stroke-opacity="0.45" stroke-width="1.4" stroke-linecap="round" />
        <path d="M90 62 C105 69 106 88 92 94 C86 86 84 74 86 62 Z" fill="${p}" stroke="${dark}" stroke-width="1.5" stroke-linejoin="round" />
        <path d="M98 76 Q94 80 90 77 M99 84 Q95 88 91 85" fill="none" stroke="${c}" stroke-opacity="0.45" stroke-width="1.4" stroke-linecap="round" />
        <!-- Plush feathered ear tufts -->
        <path d="M33 44 C24 34 21 20 26 15 C34 18 45 27 52 36 Z" fill="${p}" stroke="${dark}" stroke-width="1.5" stroke-linejoin="round" />
        <path d="M34 38 C30 30 29 24 31 21 C35 23 41 29 45 34 Z" fill="${s}" opacity="0.72" />
        <path d="M87 44 C96 34 99 20 94 15 C86 18 75 27 68 36 Z" fill="${p}" stroke="${dark}" stroke-width="1.5" stroke-linejoin="round" />
        <path d="M86 38 C90 30 91 24 89 21 C85 23 79 29 75 34 Z" fill="${s}" opacity="0.72" />
        <!-- Round plump owl body -->
        <rect x="26" y="30" width="68" height="71" rx="32" fill="url(#${g1})" stroke="${dark}" stroke-width="1.8" />
        <!-- Soft heart-shaped facial disc -->
        <path d="M60 44 C70 36 86 42 86 58 C86 73 73 77 60 76 C47 77 34 73 34 58 C34 42 50 36 60 44 Z" fill="${c}" opacity="0.95" stroke="${s}" stroke-width="1.2" />
        <!-- Forehead feather diamond tuft -->
        <path d="M55 34 L60 42 L65 34 L60 31 Z" fill="${c}" opacity="0.78" />
        <!-- Soft scalloped belly feathers -->
        <ellipse cx="60" cy="86" rx="22" ry="13.5" fill="${c}" opacity="0.9" />
        <path d="M47 83 Q51 87 55 83 M56 83 Q60 87 64 83 M65 83 Q69 87 73 83 M51 91 Q55.5 95 60 91 M60 91 Q64.5 95 69 91" fill="none" stroke="${p}" stroke-width="1.6" stroke-linecap="round" opacity="0.45" />
        <ellipse cx="43" cy="40" rx="7" ry="3.2" transform="rotate(-24 43 40)" fill="#fff" opacity="0.28" />
      </g>
    `,
    overlay: `
      <path d="M55.5 64.5 Q60 62.5 64.5 64.5 Q62.5 70 60 72 Q57.5 70 55.5 64.5 Z" fill="${beak}" stroke="${beakDark}" stroke-width="1.2" stroke-linejoin="round" />
      <ellipse cx="58.6" cy="65.2" rx="1.3" ry="0.6" fill="#fff" opacity="0.7" />
    `,
  };
}
