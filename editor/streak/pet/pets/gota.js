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
  const dark = isOff ? '#373c46' : hasColor ? p : '#0369a1';
  return {
    faceY: 72,
    defs: `
      <radialGradient id="${g1}" cx="38%" cy="34%" r="72%">
        <stop offset="0%" stop-color="#fff" stop-opacity="0.96" />
        <stop offset="28%" stop-color="${c}" />
        <stop offset="68%" stop-color="${s}" />
        <stop offset="100%" stop-color="${p}" />
      </radialGradient>
    `,
    body: `
      <g class="pet-drop">
        <!-- Ground ripple shadow -->
        <ellipse cx="60" cy="103" rx="28" ry="4.5" fill="${s}" opacity="0.26" />
        <!-- Floating micro droplets -->
        <circle cx="24" cy="58" r="4.8" fill="${c}" stroke="${dark}" stroke-width="1.2" />
        <circle cx="22.8" cy="56.6" r="1.4" fill="#fff" opacity="0.75" />
        <circle cx="96" cy="52" r="3.6" fill="${s}" stroke="${dark}" stroke-width="1.1" />
        <circle cx="94" cy="70" r="2.6" fill="${c}" stroke="${dark}" stroke-width="1" opacity="0.9" />
        <!-- Sculpted teardrop with playful top wave curl -->
        <path d="M62 12 C60 22 72 36 84 52 C92 62 96 70 95 79 C94 96 79 104 60 104 C41 104 26 96 25 79 C24 68 30 58 38 48 C48 35 55 24 62 12 Z" fill="url(#${g1})" stroke="${dark}" stroke-width="1.7" stroke-linejoin="round" />
        <!-- Inner translucent swirl & specular refraction -->
        <path d="M35 84 Q58 98 84 84" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" opacity="0.34" />
        <ellipse cx="43" cy="66" rx="5.8" ry="12.5" transform="rotate(18 43 66)" fill="#fff" opacity="0.48" />
        <circle cx="49" cy="48" r="3.2" fill="#fff" opacity="0.62" />
        <circle cx="77" cy="86" r="3.8" fill="${c}" opacity="0.48" />
        <circle cx="72" cy="91" r="2.2" fill="#fff" opacity="0.45" />
      </g>
    `,
  };
}
