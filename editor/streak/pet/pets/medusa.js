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
  const dark = isOff ? '#373c46' : hasColor ? p : '#4c1d95';
  return {
    faceY: 55,
    defs: `
      <radialGradient id="${g1}" cx="42%" cy="30%" r="74%">
        <stop offset="0%" stop-color="#fff" stop-opacity="0.92" />
        <stop offset="28%" stop-color="${c}" stop-opacity="0.95" />
        <stop offset="68%" stop-color="${s}" stop-opacity="0.92" />
        <stop offset="100%" stop-color="${p}" stop-opacity="0.96" />
      </radialGradient>
    `,
    body: `
      <g class="pet-jelly">
        <!-- Flowing bioluminescent wavy ribbon tentacles -->
        <g class="pet-tentacles" fill="none" stroke-linecap="round">
          <path d="M35 72 Q26 86 36 102" stroke="${s}" stroke-width="4.4" opacity="0.9" />
          <path d="M47 74 Q39 90 48 106" stroke="${c}" stroke-width="3.6" opacity="0.85" />
          <path d="M60 74 Q56 91 63 107" stroke="${s}" stroke-width="4.8" opacity="0.92" />
          <path d="M73 74 Q81 90 72 106" stroke="${c}" stroke-width="3.6" opacity="0.85" />
          <path d="M85 72 Q94 86 84 102" stroke="${s}" stroke-width="4.4" opacity="0.9" />
          <circle cx="36" cy="102" r="2.6" fill="${c}" />
          <circle cx="48" cy="106" r="2.1" fill="#fff" />
          <circle cx="63" cy="107" r="2.6" fill="${c}" />
          <circle cx="72" cy="106" r="2.1" fill="#fff" />
          <circle cx="84" cy="102" r="2.6" fill="${c}" />
        </g>
        <!-- Translucent under-skirt frill -->
        <path d="M24 68 Q34 79 44 72 Q52 80 60 72 Q68 80 76 72 Q86 79 96 68 Q84 64 60 66 Q36 64 24 68 Z" fill="${c}" stroke="${dark}" stroke-width="1.2" opacity="0.88" />
        <!-- Sculpted glass dome -->
        <path d="M21 66 C21 30 39 16 60 16 C81 16 99 30 99 66 Q86 75 74 68 Q60 76 46 68 Q34 75 21 66 Z" fill="url(#${g1})" stroke="${dark}" stroke-width="1.7" stroke-linejoin="round" />
        <!-- Inner glowing petal ribs -->
        <path d="M60 18 Q48 40 44 65 M60 18 Q72 40 76 65 M60 18 V67" fill="none" stroke="#fff" stroke-opacity="0.26" stroke-width="1.6" stroke-linecap="round" />
        <!-- Glossy dome sheen & bioluminescent spots -->
        <ellipse cx="42" cy="34" rx="10" ry="4.8" transform="rotate(-26 42 34)" fill="#fff" opacity="0.54" />
        <circle cx="78" cy="36" r="4.2" fill="#fff" opacity="0.45" />
        <circle cx="85" cy="46" r="2.5" fill="${c}" opacity="0.72" />
        ${
          isOff
            ? ''
            : `<circle cx="16" cy="40" r="2.8" fill="${c}" opacity="0.72" />
               <circle cx="104" cy="32" r="2.4" fill="#fff" opacity="0.78" />`
        }
      </g>
    `,
  };
}
