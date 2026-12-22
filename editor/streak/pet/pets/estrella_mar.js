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
  const dark = isOff ? '#373c46' : hasColor ? p : '#9a3412';
  return {
    faceY: 66,
    defs: `
      <radialGradient id="${g1}" cx="46%" cy="40%" r="64%">
        <stop offset="0%" stop-color="${c}" />
        <stop offset="52%" stop-color="${s}" />
        <stop offset="100%" stop-color="${p}" />
      </radialGradient>
    `,
    body: `
      <g class="pet-starfish">
        <!-- Smooth chubby rounded starfish silhouette -->
        <path d="M60 13 C66 13 70 34 74 41 C80 43 103 40 105 47 C107 53 87 64 84 71 C85 78 96 99 90 103 C84 107 67 91 60 90 C53 91 36 107 30 103 C24 99 35 78 36 71 C33 64 13 53 15 47 C17 40 40 43 46 41 C50 34 54 13 60 13 Z" fill="url(#${g1})" stroke="${dark}" stroke-width="1.8" stroke-linejoin="round" />
        <!-- Soft luminous inner star sheen -->
        <path d="M60 28 C64 28 66 42 69 47 C73 49 88 47 89 51 C90 55 77 63 75 68 C76 73 83 86 79 88 C75 91 64 80 60 80 C56 80 45 91 41 88 C37 86 44 73 45 68 C43 63 30 55 31 51 C32 47 47 49 51 47 C54 42 56 28 60 28 Z" fill="#fff" opacity="0.18" />
        <!-- Decorative coral texture dots along each arm -->
        <circle cx="60" cy="24" r="2.6" fill="${c}" opacity="0.88" />
        <circle cx="60" cy="34" r="1.9" fill="${c}" opacity="0.72" />
        <circle cx="27" cy="49" r="2.4" fill="${c}" opacity="0.85" />
        <circle cx="36" cy="52" r="1.8" fill="${c}" opacity="0.7" />
        <circle cx="93" cy="49" r="2.4" fill="${c}" opacity="0.85" />
        <circle cx="84" cy="52" r="1.8" fill="${c}" opacity="0.7" />
        <circle cx="36" cy="94" r="2.3" fill="${c}" opacity="0.85" />
        <circle cx="43" cy="86" r="1.8" fill="${c}" opacity="0.7" />
        <circle cx="84" cy="94" r="2.3" fill="${c}" opacity="0.85" />
        <circle cx="77" cy="86" r="1.8" fill="${c}" opacity="0.7" />
        <!-- Tiny pearl shell accent near top-right arm -->
        <circle cx="76" cy="40" r="4" fill="#fff" stroke="${dark}" stroke-width="1" opacity="0.92" />
        <circle cx="74.8" cy="38.8" r="1.2" fill="#e0f2fe" />
        ${
          isOff
            ? ''
            : `<circle cx="22" cy="28" r="3" fill="#e0f2fe" opacity="0.7" stroke="${c}" stroke-width="0.9" />
               <circle cx="98" cy="26" r="2.2" fill="#fff" opacity="0.78" />`
        }
      </g>
    `,
  };
}
