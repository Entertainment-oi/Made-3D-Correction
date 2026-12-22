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
  const catDark = isOff ? '#373c46' : hasColor ? p : '#7c2d12';
  const catFur = isOff ? '#646b78' : hasColor ? s : '#fdba74';
  const catDeep = isOff ? '#4a505c' : hasColor ? p : '#ea580c';
  const catCream = isOff ? '#cbd5e1' : hasColor ? c : '#fff7ed';
  const innerEar = isOff ? '#94a3b8' : '#fda4af';
  const collarCol = isOff ? '#64748b' : '#0ea5e9';
  const gTail = `${uid}_cat_tail`;
  return {
    faceY: 66,
    defs: `
      <linearGradient id="${g1}" x1="60" y1="28" x2="60" y2="96" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="${catFur}" />
        <stop offset="58%" stop-color="${p}" />
        <stop offset="100%" stop-color="${catDeep}" />
      </linearGradient>
      <linearGradient id="${g2}" x1="60" y1="62" x2="60" y2="105" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="${catCream}" />
        <stop offset="100%" stop-color="${isOff ? '#9aa2b0' : '#ffedd5'}" />
      </linearGradient>
      <linearGradient id="${gTail}" x1="78" y1="92" x2="112" y2="38" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="${catDeep}" />
        <stop offset="55%" stop-color="${catFur}" />
        <stop offset="100%" stop-color="${catCream}" />
      </linearGradient>
    `,
    body: `
      <g class="pet-cat">
        <g class="pet-cat-tail">
          <path d="M77 91 C97 95 113 79 110 56 C109 47 103 42 98 46 C94 49 95 56 97 64 C98 73 91 81 74 82 Z" fill="url(#${gTail})" stroke="${catDark}" stroke-width="1.4" stroke-linejoin="round" />
          <path d="M97 60 Q103 57 109 61 M96 71 Q102 69 107 74" fill="none" stroke="${catDark}" stroke-width="2.1" stroke-linecap="round" opacity="0.46" />
          <path d="M98 46 C103 42 109 47 110 56 C105 56 101 53 96 54 C95 50 96 47 98 46 Z" fill="${catCream}" />
        </g>

        <path d="M30 56 C23 41 21 23 26 17 C33 15 45 25 52 38 Z" fill="url(#${g1})" stroke="${catDark}" stroke-width="1.4" stroke-linejoin="round" />
        <path d="M32 49 C29 38 29 30 32 27 C36 29 42 35 46 41 Z" fill="${innerEar}" opacity="0.92" />
        <path d="M32 46 Q36 42 35 37 Q40 40 42 44 Z" fill="${catCream}" opacity="0.58" />

        <path d="M90 56 C97 41 99 23 94 17 C87 15 75 25 68 38 Z" fill="url(#${g1})" stroke="${catDark}" stroke-width="1.4" stroke-linejoin="round" />
        <path d="M88 49 C91 38 91 30 88 27 C84 29 78 35 74 41 Z" fill="${innerEar}" opacity="0.92" />
        <path d="M88 46 Q84 42 85 37 Q80 40 78 44 Z" fill="${catCream}" opacity="0.58" />

        <path d="M36 96 C36 85 45 78 60 78 C75 78 84 85 84 96 C84 103 74 105 60 105 C46 105 36 103 36 96 Z" fill="${catDeep}" stroke="${catDark}" stroke-width="1.3" />
        <ellipse cx="60" cy="96" rx="14.5" ry="8.5" fill="${catCream}" opacity="0.95" />
        <ellipse cx="44" cy="101.5" rx="7.5" ry="4.4" fill="${catCream}" stroke="${catDark}" stroke-width="1.3" />
        <ellipse cx="76" cy="101.5" rx="7.5" ry="4.4" fill="${catCream}" stroke="${catDark}" stroke-width="1.3" />
        <path d="M41.5 101.5 V103.5 M46.5 101.5 V103.5 M73.5 101.5 V103.5 M78.5 101.5 V103.5" stroke="${catDark}" stroke-width="1" stroke-linecap="round" opacity="0.5" />

        <path d="M40 82 Q60 91 80 82" fill="none" stroke="${collarCol}" stroke-width="4.5" stroke-linecap="round" />
        <circle cx="60" cy="87.5" r="4.4" fill="${isOff ? '#94a3b8' : '#fbbf24'}" stroke="${isOff ? '#334155' : '#92400e'}" stroke-width="1.2" />
        <circle cx="60" cy="88.8" r="1.1" fill="#78350f" />

        <path d="M60 32 C78 32 90 42 93 56 C99 63 99 72 92 78 C84 88 72 93 60 93 C48 93 36 88 28 78 C21 72 21 63 27 56 C30 42 42 32 60 32 Z" fill="url(#${g1})" stroke="${catDark}" stroke-width="1.4" stroke-linejoin="round" />

        <path d="M53 34 L57 27 L61 33 L65 28 L67 34 Z" fill="${catFur}" stroke="${catDark}" stroke-width="1" stroke-linejoin="round" />
        <path d="M51 37 Q52 44 54 47 M60 35 V48 M69 37 Q68 44 66 47" stroke="${catDark}" stroke-width="2.5" stroke-linecap="round" opacity="0.48" />
        <ellipse cx="45" cy="47" rx="8.5" ry="4.2" transform="rotate(-22 45 47)" fill="#fff" opacity="0.26" />

        <path d="M27 69 C36 69 44 74 50 74 C55 74 57 69 60 69 C63 69 65 74 70 74 C76 74 84 69 93 69 C92 78 82 90 60 91 C38 90 28 78 27 69 Z" fill="url(#${g2})" opacity="0.96" />

        <path d="M18 67 L32 69 M17 73 L31 73 M102 67 L88 69 M103 73 L89 73" stroke="${catDark}" stroke-width="1.5" stroke-linecap="round" opacity="0.62" />
      </g>
    `,
    overlay: `
      <path d="M56.2 70.4 Q60 68.5 63.8 70.4 Q60 74.8 56.2 70.4 Z" fill="${innerEar}" stroke="${catDark}" stroke-width="0.9" stroke-linejoin="round" />
      <ellipse cx="59" cy="70.3" rx="1.2" ry="0.6" fill="#fff" opacity="0.72" />
    `,
  };
}
