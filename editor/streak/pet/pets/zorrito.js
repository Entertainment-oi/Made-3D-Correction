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
  const foxTip = isOff ? '#373c46' : hasColor ? p : '#4a1c0a';
  const foxFur = isOff ? '#646b78' : hasColor ? s : '#fb923c';
  const foxDeep = isOff ? '#4a505c' : hasColor ? p : '#c2410c';
  const foxCream = isOff ? '#b6bdc9' : hasColor ? c : '#fff7ed';
  const foxNose = isOff ? '#1f2937' : '#231510';
  const gTail = `${uid}_fox_tail`;
  return {
    faceY: 67,
    defs: `
      <linearGradient id="${g1}" x1="60" y1="30" x2="60" y2="96" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="${foxFur}" />
        <stop offset="62%" stop-color="${p}" />
        <stop offset="100%" stop-color="${foxDeep}" />
      </linearGradient>
      <linearGradient id="${g2}" x1="60" y1="62" x2="60" y2="105" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="${foxCream}" />
        <stop offset="100%" stop-color="${isOff ? '#9aa2b0' : '#ffedd5'}" />
      </linearGradient>
      <linearGradient id="${gTail}" x1="82" y1="94" x2="112" y2="44" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="${foxDeep}" />
        <stop offset="56%" stop-color="${foxFur}" />
        <stop offset="100%" stop-color="${foxFur}" />
      </linearGradient>
    `,
    body: `
      <g class="pet-fox">
        <!-- Fluffy curling tail behind body -->
        <g class="pet-fox-tail">
          <path d="M78 90 C98 94 114 78 112 56 C111 45 103 38 96 42 C90 46 89 56 91 66 C87 72 80 78 72 80 Z" fill="url(#${gTail})" stroke="${foxTip}" stroke-width="1.4" stroke-linejoin="round" />
          <path d="M96 42 C103 38 111 45 112 56 C106 58 102 54 98 58 C94 53 91 55 91 49 C92 45 94 43 96 42 Z" fill="${foxCream}" />
          <path d="M96 76 Q104 71 106 62" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity="0.28" />
        </g>

        <!-- Big expressive pointed fox ears with dark tips & cream inner fur -->
        <path d="M29 56 C22 40 19 21 24 14 C31 12 45 24 53 38 Z" fill="url(#${g1})" stroke="${foxTip}" stroke-width="1.4" stroke-linejoin="round" />
        <path d="M22 25 C21 19 22 15 24 14 C27 13 33 17 38 22 Q29 22 22 25 Z" fill="${foxTip}" />
        <path d="M31 49 C28 38 28 29 31 26 C35 28 42 35 46 41 Z" fill="${foxCream}" opacity="0.95" />
        <path d="M31 46 Q35 41 34 36 Q39 39 42 44 Z" fill="${foxFur}" opacity="0.35" />

        <path d="M91 56 C98 40 101 21 96 14 C89 12 75 24 67 38 Z" fill="url(#${g1})" stroke="${foxTip}" stroke-width="1.4" stroke-linejoin="round" />
        <path d="M98 25 C99 19 98 15 96 14 C93 13 87 17 82 22 Q91 22 98 25 Z" fill="${foxTip}" />
        <path d="M89 49 C92 38 92 29 89 26 C85 28 78 35 74 41 Z" fill="${foxCream}" opacity="0.95" />
        <path d="M89 46 Q85 41 86 36 Q81 39 78 44 Z" fill="${foxFur}" opacity="0.35" />

        <!-- Cozy little fox body & tucked dark-tipped paws -->
        <path d="M36 96 C36 86 46 80 60 80 C74 80 84 86 84 96 C84 103 74 105 60 105 C46 105 36 103 36 96 Z" fill="${foxDeep}" stroke="${foxTip}" stroke-width="1.2" />
        <ellipse cx="60" cy="97" rx="14" ry="8" fill="${foxCream}" opacity="0.95" />
        <ellipse cx="43" cy="102" rx="7.5" ry="4.2" fill="${foxTip}" />
        <ellipse cx="77" cy="102" rx="7.5" ry="4.2" fill="${foxTip}" />

        <!-- Fluffy fox head with cheek tufts -->
        <path d="M60 32 C78 32 90 43 93 58 L100 66 L93 70 L98 76 L87 82 C78 90 68 95 60 95 C52 95 42 90 33 82 L22 76 L27 70 L20 66 L27 58 C30 43 42 32 60 32 Z" fill="url(#${g1})" stroke="${foxTip}" stroke-width="1.4" stroke-linejoin="round" />

        <!-- Cute crown fur tuft -->
        <path d="M52 34 L56 26 L61 32 L65 27 L67 34 Z" fill="${foxFur}" stroke="${foxTip}" stroke-width="1" stroke-linejoin="round" />

        <!-- Soft glossy forehead highlight -->
        <ellipse cx="46" cy="48" rx="9" ry="4.5" transform="rotate(-22 46 48)" fill="#fff" opacity="0.26" />

        <!-- Classic cream fox cheek & muzzle mask -->
        <path d="M22 66 L27 70 L22 76 L33 82 C42 90 52 95 60 95 C68 95 78 90 87 82 L98 76 L93 70 L98 66 C87 68 78 73 71 74 C65 75 63 70 60 70 C57 70 55 75 49 74 C42 73 33 68 22 66 Z" fill="url(#${g2})" />

        <!-- Subtle cheek fluff accent lines -->
        <path d="M28 73 Q34 75 37 78 M92 73 Q86 75 83 78" stroke="${foxFur}" stroke-width="1.2" stroke-linecap="round" opacity="0.28" fill="none" />

        <!-- Adorable glossy dark fox nose -->
        <path d="M56.2 71.2 C58.6 70 61.4 70 63.8 71.2 C64.2 72.5 61.8 75.1 60 75.2 C58.2 75.1 55.8 72.5 56.2 71.2 Z" fill="${foxNose}" />
        <ellipse cx="59" cy="71.6" rx="1.5" ry="0.8" fill="#fff" opacity="0.65" />
        ${
          isOff
            ? ''
            : `<circle cx="19" cy="44" r="2.2" fill="#fef08a" opacity="0.8" />
               <path d="M103 28 L104.5 24 L106 28 L110 29.5 L106 31 L104.5 35 L103 31 L99 29.5 Z" fill="#fef08a" opacity="0.82" />`
        }
      </g>
    `,
  };
}
