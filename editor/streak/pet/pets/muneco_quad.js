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
  const snowGrad = `${uid}_mq_snow`;
  const scarfGrad = `${uid}_mq_scarf`;
  return {
    faceY: 54,
    defs: `
      <radialGradient id="${snowGrad}" cx="36%" cy="28%" r="74%">
        <stop offset="0%" stop-color="#ffffff" />
        <stop offset="58%" stop-color="${hasColor ? c : '#f0f9ff'}" />
        <stop offset="100%" stop-color="${hasColor ? s : '#bae6fd'}" />
      </radialGradient>
      <linearGradient id="${scarfGrad}" x1="28" y1="68" x2="92" y2="92" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#ef4444" />
        <stop offset="55%" stop-color="#dc2626" />
        <stop offset="100%" stop-color="#991b1b" />
      </linearGradient>
    `,
    body: `
      <g class="pet-snowman-quad">
        <!-- Cute twig arms with red mitten tips -->
        <path d="M31 79 L15 67 M18 70 L16 61" fill="none" stroke="#78350f" stroke-width="3.2" stroke-linecap="round" />
        <circle cx="14" cy="66" r="4.5" fill="#dc2626" stroke="#7f1d1d" stroke-width="1.2" />
        <path d="M89 79 L105 67 M102 70 L104 61" fill="none" stroke="#78350f" stroke-width="3.2" stroke-linecap="round" />
        <circle cx="106" cy="66" r="4.5" fill="#dc2626" stroke="#7f1d1d" stroke-width="1.2" />

        <!-- Plump bottom snowball -->
        <ellipse cx="60" cy="84" rx="30" ry="21.5" fill="url(#${snowGrad})" stroke="#38bdf8" stroke-width="1.8" />
        <ellipse cx="46" cy="76" rx="8" ry="4" transform="rotate(-18 46 76)" fill="#fff" opacity="0.82" />
        <!-- Glossy coal buttons -->
        <circle cx="60" cy="83" r="3.4" fill="#1e293b" />
        <circle cx="58.9" cy="81.9" r="1" fill="#94a3b8" />
        <circle cx="60" cy="94" r="3.4" fill="#1e293b" />
        <circle cx="58.9" cy="92.9" r="1" fill="#94a3b8" />

        <!-- Cozy striped scarf -->
        <path d="M74 68 L84 91 L73 93 L65 70 Z" fill="url(#${scarfGrad})" stroke="#7f1d1d" stroke-width="1.4" stroke-linejoin="round" />
        <line x1="71" y1="84" x2="80" y2="82" stroke="#fef3c7" stroke-width="2.4" stroke-linecap="round" opacity="0.85" />
        <line x1="74" y1="90" x2="82" y2="89" stroke="#fef3c7" stroke-width="2" stroke-linecap="round" opacity="0.7" />
        <path d="M35 66 Q60 76 85 66 Q87 72 83 75 Q60 83 37 75 Q33 72 35 66 Z" fill="url(#${scarfGrad})" stroke="#7f1d1d" stroke-width="1.5" stroke-linejoin="round" />
        <path d="M40 69 Q60 77 80 69" fill="none" stroke="#fef3c7" stroke-width="1.8" stroke-dasharray="6 6" opacity="0.8" />

        <!-- Sweet round head snowball -->
        <circle cx="60" cy="52" r="24.5" fill="url(#${snowGrad})" stroke="#38bdf8" stroke-width="1.8" />
        <ellipse cx="48" cy="39" rx="8" ry="4" transform="rotate(-24 48 39)" fill="#fff" opacity="0.9" />
        <!-- Soft floating snowflakes -->
        ${
          isOff
            ? ''
            : `<circle cx="24" cy="35" r="2" fill="#e0f2fe" opacity="0.9" />
               <circle cx="96" cy="30" r="2.4" fill="#bae6fd" opacity="0.85" />`
        }
      </g>
    `,
    overlay: `
      <g class="pet-carrot-nose">
        <polygon points="58,56.5 74,59.5 58,62.5" fill="#fb923c" stroke="#9a3412" stroke-width="1.2" stroke-linejoin="round" />
        <line x1="62" y1="58" x2="62.5" y2="60.8" stroke="#c2410c" stroke-width="1" stroke-linecap="round" opacity="0.7" />
        <line x1="67" y1="58.7" x2="67.2" y2="60.5" stroke="#c2410c" stroke-width="0.9" stroke-linecap="round" opacity="0.7" />
      </g>
    `,
  };
}
