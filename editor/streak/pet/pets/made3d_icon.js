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
  return {
    faceY: 66,
    defs: `
      <linearGradient id="${g1}" x1="20" y1="14" x2="100" y2="108" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="${isOff ? '#6b7280' : hasColor ? c : '#e0e7ff'}" />
        <stop offset="48%" stop-color="${isOff ? '#4b5563' : hasColor ? s : '#818cf8'}" />
        <stop offset="100%" stop-color="${isOff ? '#374151' : hasColor ? p : '#fbbf24'}" />
      </linearGradient>
      <linearGradient id="${g2}" x1="28" y1="32" x2="92" y2="90" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="${isOff ? '#9ca3af' : hasColor ? c : '#fffbeb'}" />
        <stop offset="50%" stop-color="${isOff ? '#6b7280' : hasColor ? p : '#fbbf24'}" />
        <stop offset="100%" stop-color="${isOff ? '#4b5563' : hasColor ? s : '#d97706'}" />
      </linearGradient>
      <linearGradient id="${g1}_shell" x1="26" y1="16" x2="94" y2="104" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="${isOff ? '#374151' : '#283562'}" />
        <stop offset="55%" stop-color="${isOff ? '#1f2937' : '#14192d'}" />
        <stop offset="100%" stop-color="${isOff ? '#111827' : '#0b0e18'}" />
      </linearGradient>
    `,
    body: `
      <g class="pet-legend-icon">
        ${
          isOff
            ? ''
            : `<g transform="rotate(-18 60 62)">
                 <ellipse class="pet-aura-orbit-flow" cx="60" cy="62" rx="48" ry="15" fill="none" stroke="${hasColor ? p : '#fbbf24'}" stroke-width="2" stroke-dasharray="10 7" stroke-linecap="round" opacity="0.65" />
               </g>`
        }
        <path d="M55 15 Q60 12 65 15 L99 35 Q104 38 104 44 L104 80 Q104 86 99 89 L65 109 Q60 112 55 109 L21 89 Q16 86 16 80 L16 44 Q16 38 21 35 Z" fill="url(#${g1}_shell)" stroke="url(#${g1})" stroke-width="4.4" stroke-linejoin="round" />
        <path d="M24 41 Q60 21 96 41" fill="none" stroke="#fff" stroke-opacity="0.18" stroke-width="2.6" stroke-linecap="round" />
        <path d="M57 29 Q60 27.3 63 29 L85 41.8 Q88 43.5 85 45.2 L63 58 Q60 59.7 57 58 L35 45.2 Q32 43.5 35 41.8 Z" fill="url(#${g2})" stroke="${isOff ? '#9ca3af' : '#fef9c3'}" stroke-width="1.2" stroke-linejoin="round" />
        <path d="M33 45.2 L59.2 60.4 L59.2 88 Q59.2 90.2 56.8 88.8 L35 76.2 Q33 74.8 33 71.8 Z" fill="${isOff ? '#6b7280' : hasColor ? p : '#f59e0b'}" stroke="${isOff ? '#4b5563' : '#fbbf24'}" stroke-width="1" stroke-linejoin="round" />
        <path d="M87 45.2 L60.8 60.4 L60.8 88 Q60.8 90.2 63.2 88.8 L85 76.2 Q87 74.8 87 71.8 Z" fill="${isOff ? '#4b5563' : hasColor ? s : '#d97706'}" stroke="${isOff ? '#374151' : '#b45309'}" stroke-width="1" stroke-linejoin="round" />
        <ellipse cx="52" cy="38.5" rx="10" ry="3.8" transform="rotate(-14 52 38.5)" fill="#fff" opacity="0.54" />
        <rect x="36" y="51" width="48" height="31" rx="15.5" fill="${isOff ? '#9ca3af' : hasColor ? c : '#fff8dc'}" stroke="${isOff ? '#4b5563' : '#f59e0b'}" stroke-width="1.6" />
        <path d="M44 55.2 H70" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity="0.72" />
        ${
          isOff
            ? ''
            : `<path d="M18 24 L19.5 19 L21 24 L26 25.5 L21 27 L19.5 32 L18 27 L13 25.5 Z" fill="#fef08a" opacity="0.92" />
               <path d="M101 94 L102.5 89 L104 94 L109 95.5 L104 97 L102.5 102 L101 97 L96 95.5 Z" fill="#e0e7ff" opacity="0.88" />`
        }
      </g>
    `,
  };
}
