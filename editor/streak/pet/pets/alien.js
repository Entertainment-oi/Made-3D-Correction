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
  const dark = isOff ? '#373c46' : hasColor ? p : '#064e3b';
  const suit = isOff ? '#475569' : '#334155';
  const badge = isOff ? '#94a3b8' : '#fde047';
  return {
    faceY: 63,
    defs: `
      <radialGradient id="${g1}" cx="40%" cy="30%" r="72%">
        <stop offset="0%" stop-color="${c}" />
        <stop offset="48%" stop-color="${s}" />
        <stop offset="100%" stop-color="${p}" />
      </radialGradient>
    `,
    body: `
      <g class="pet-alien">
        <!-- Wavy glowing antennae with aurora orbs -->
        <path d="M43 34 Q36 20 27 17" fill="none" stroke="${dark}" stroke-width="3.2" stroke-linecap="round" />
        <circle cx="26" cy="17" r="6" fill="${s}" stroke="${dark}" stroke-width="1.4" />
        <circle cx="24.2" cy="15" r="2" fill="#fff" opacity="0.82" />
        <path d="M77 34 Q84 20 93 17" fill="none" stroke="${dark}" stroke-width="3.2" stroke-linecap="round" />
        <circle cx="94" cy="17" r="6" fill="${s}" stroke="${dark}" stroke-width="1.4" />
        <circle cx="92.2" cy="15" r="2" fill="#fff" opacity="0.82" />
        <!-- Cute side ear nubs -->
        <ellipse cx="22" cy="60" rx="6.5" ry="11" transform="rotate(-14 22 60)" fill="${p}" stroke="${dark}" stroke-width="1.5" />
        <ellipse cx="98" cy="60" rx="6.5" ry="11" transform="rotate(14 98 60)" fill="${p}" stroke="${dark}" stroke-width="1.5" />
        <!-- Little floating alien arms -->
        <ellipse cx="27" cy="91" rx="7" ry="5" transform="rotate(-24 27 91)" fill="${s}" stroke="${dark}" stroke-width="1.4" />
        <ellipse cx="93" cy="91" rx="7" ry="5" transform="rotate(24 93 91)" fill="${s}" stroke="${dark}" stroke-width="1.4" />
        <!-- Smooth pear-shaped cosmic head & body -->
        <path d="M60 27 C81 27 95 41 95 62 C95 79 84 90 78 98 C73 104 47 104 42 98 C36 90 25 79 25 62 C25 41 39 27 60 27 Z" fill="url(#${g1})" stroke="${dark}" stroke-width="1.8" stroke-linejoin="round" />
        <!-- Forehead cosmic star speckles -->
        <circle cx="60" cy="39" r="2.6" fill="#fff" opacity="0.72" />
        <circle cx="52" cy="43" r="1.6" fill="${c}" opacity="0.8" />
        <circle cx="68" cy="43" r="1.6" fill="${c}" opacity="0.8" />
        <!-- Mini spacesuit collar with golden planet badge -->
        <path d="M36 88 Q60 99 84 88 L81 101 Q60 107 39 101 Z" fill="${suit}" stroke="${dark}" stroke-width="1.5" stroke-linejoin="round" />
        <path d="M38 89 Q60 98 82 89" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" opacity="0.7" />
        <circle cx="60" cy="97" r="4.2" fill="${badge}" stroke="${dark}" stroke-width="1.1" />
        <ellipse cx="60" cy="97" rx="7" ry="1.8" transform="rotate(-18 60 97)" fill="none" stroke="#fff" stroke-width="1.1" opacity="0.9" />
        <ellipse cx="44" cy="45" rx="9" ry="4.5" transform="rotate(-24 44 45)" fill="#fff" opacity="0.38" />
        ${
          isOff
            ? ''
            : `<path d="M14 40 L15.5 35 L17 40 L22 41.5 L17 43 L15.5 48 L14 43 L9 41.5 Z" fill="#fef08a" opacity="0.85" />
               <circle cx="105" cy="40" r="2.2" fill="${c}" opacity="0.9" />`
        }
      </g>
    `,
  };
}
