import { nextId } from '../../helpers.js';

export default function renderGlasses(cy = 68) {
  const lg = nextId('sun_l');
  return `<g class="pet-acc-glasses">
    <defs>
      <linearGradient id="${lg}" x1="36" y1="${cy - 9}" x2="84" y2="${cy + 6}" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#334155" />
        <stop offset="48%" stop-color="#0f172a" />
        <stop offset="100%" stop-color="#020617" />
      </linearGradient>
    </defs>
    <path d="M32 ${cy - 4} H37 M83 ${cy - 4} H88" stroke="#e2e8f0" stroke-width="2.2" stroke-linecap="round" />
    <path d="M36 ${cy - 8} H57 Q58 ${cy - 8} 58 ${cy - 6} L56 ${cy + 2} Q54 ${cy + 6} 47 ${cy + 6} Q38 ${cy + 6} 36 ${cy - 1} Z" fill="url(#${lg})" stroke="#f1f5f9" stroke-width="1.8" stroke-linejoin="round" />
    <path d="M63 ${cy - 8} H84 V${cy - 1} Q82 ${cy + 6} 73 ${cy + 6} Q66 ${cy + 6} 64 ${cy + 2} L62 ${cy - 6} Q62 ${cy - 8} 63 ${cy - 8} Z" fill="url(#${lg})" stroke="#f1f5f9" stroke-width="1.8" stroke-linejoin="round" />
    <path d="M56 ${cy - 4} Q60 ${cy - 7} 64 ${cy - 4}" fill="none" stroke="#f1f5f9" stroke-width="2.2" stroke-linecap="round" />
    <path d="M40 ${cy - 6} L46 ${cy + 3} M45 ${cy - 6} L49 ${cy} M66 ${cy - 6} L72 ${cy + 3} M71 ${cy - 6} L75 ${cy}" stroke="rgba(255,255,255,0.44)" stroke-width="1.8" stroke-linecap="round" />
    <circle cx="38" cy="${cy - 5}" r="1.2" fill="#fbbf24" />
    <circle cx="82" cy="${cy - 5}" r="1.2" fill="#fbbf24" />
  </g>`;
}
