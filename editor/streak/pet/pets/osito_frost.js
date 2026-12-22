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
  const earGrad = `${uid}_of_ear`;
  const frostGrad = `${uid}_of_grad`;
  return {
    faceY: 60,
    defs: `
      <radialGradient id="${frostGrad}" cx="36%" cy="28%" r="74%">
        <stop offset="0%" stop-color="#ffffff" />
        <stop offset="48%" stop-color="${hasColor ? c : '#e0f2fe'}" />
        <stop offset="82%" stop-color="${hasColor ? s : '#7dd3fc'}" />
        <stop offset="100%" stop-color="${hasColor ? p : '#0284c7'}" />
      </radialGradient>
      <linearGradient id="${earGrad}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#a5f3fc" />
        <stop offset="100%" stop-color="#c4b5fd" />
      </linearGradient>
    `,
    body: `
      <g class="pet-frost-bear">
        <!-- Soft floating ice crystals -->
        ${
          isOff
            ? ''
            : `<polygon points="18,34 21,28 24,34 21,40" fill="#bae6fd" stroke="#fff" stroke-width="0.8" opacity="0.9" />
               <polygon points="100,40 103,33 106,40 103,47" fill="#c4b5fd" stroke="#fff" stroke-width="0.8" opacity="0.85" />
               <circle cx="94" cy="22" r="2.2" fill="#e0f2fe" opacity="0.9" />
               <circle cx="26" cy="22" r="1.8" fill="#a5f3fc" opacity="0.85" />`
        }

        <!-- Fluffy round bear ears with aurora sheen -->
        <circle cx="35" cy="39" r="11" fill="url(#${frostGrad})" stroke="#0369a1" stroke-width="1.6" />
        <circle cx="35" cy="39" r="6" fill="url(#${earGrad})" opacity="0.82" />
        <circle cx="85" cy="39" r="11" fill="url(#${frostGrad})" stroke="#0369a1" stroke-width="1.6" />
        <circle cx="85" cy="39" r="6" fill="url(#${earGrad})" opacity="0.82" />

        <!-- Chubby seated cub body -->
        <ellipse cx="60" cy="84" rx="28" ry="20" fill="url(#${frostGrad})" stroke="#0369a1" stroke-width="1.7" />
        <ellipse cx="60" cy="87" rx="16.5" ry="12" fill="#ffffff" opacity="0.72" />
        <!-- Faceted crystal shimmer on belly -->
        <polygon points="60,77 65,83 60,91 55,83" fill="#bae6fd" opacity="0.48" />

        <!-- Cozy ice-blue scarf -->
        <path d="M36 73 Q60 83 84 73" fill="none" stroke="#0284c7" stroke-width="5.5" stroke-linecap="round" />
        <path d="M38 72.5 Q60 82 82 72.5" fill="none" stroke="#bae6fd" stroke-width="1.8" stroke-linecap="round" stroke-dasharray="5 5" opacity="0.85" />
        <path d="M72 76 L79 92 L71 91 L67 78 Z" fill="#0369a1" stroke="#e0f2fe" stroke-width="1" stroke-linejoin="round" />

        <!-- Little paws -->
        <ellipse cx="38" cy="96" rx="8.5" ry="5.5" fill="url(#${frostGrad})" stroke="#0369a1" stroke-width="1.5" />
        <ellipse cx="82" cy="96" rx="8.5" ry="5.5" fill="url(#${frostGrad})" stroke="#0369a1" stroke-width="1.5" />

        <!-- Big adorable polar bear head -->
        <ellipse cx="60" cy="58" rx="30" ry="24.5" fill="url(#${frostGrad})" stroke="#0369a1" stroke-width="1.8" />
        <ellipse cx="46" cy="43" rx="10" ry="5" transform="rotate(-22 46 43)" fill="#ffffff" opacity="0.65" />
        <ellipse cx="60" cy="68" rx="14" ry="9" fill="#ffffff" opacity="0.86" />
      </g>
    `,
    overlay: `
      <ellipse cx="60" cy="65" rx="4.4" ry="3.2" fill="#0f172a" />
      <ellipse cx="58.6" cy="63.9" rx="1.4" ry="0.9" fill="#bae6fd" opacity="0.85" />
    `,
  };
}
