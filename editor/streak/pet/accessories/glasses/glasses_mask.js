import { nextId } from '../../helpers.js';

export default function renderGlasses(cy = 68) {
  const mg = nextId('mask_g');
  return `<g class="pet-acc-glasses">
    <defs>
      <linearGradient id="${mg}" x1="30" y1="${cy - 12}" x2="90" y2="${cy + 10}" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#4f46e5" />
        <stop offset="48%" stop-color="#312e81" />
        <stop offset="100%" stop-color="#1e1b4b" />
      </linearGradient>
    </defs>
    <path d="M29 ${cy - 4} Q45 ${cy - 14} 60 ${cy - 4} Q75 ${cy - 14} 91 ${cy - 4} Q85 ${cy + 4} 75 ${cy + 7} Q66 ${cy + 9} 60 ${cy + 3} Q54 ${cy + 9} 45 ${cy + 7} Q35 ${cy + 4} 29 ${cy - 4} Z" fill="url(#${mg})" stroke="#c7d2fe" stroke-width="1.9" stroke-linejoin="round" />
    <path d="M40 ${cy - 1} Q47 ${cy - 6} 54 ${cy - 1} Q47 ${cy + 4} 40 ${cy - 1} Z" fill="#e0e7ff" stroke="#818cf8" stroke-width="1" />
    <path d="M66 ${cy - 1} Q73 ${cy - 6} 80 ${cy - 1} Q73 ${cy + 4} 66 ${cy - 1} Z" fill="#e0e7ff" stroke="#818cf8" stroke-width="1" />
    <path d="M60 ${cy - 4} L62 ${cy - 1} L60 ${cy + 2} L58 ${cy - 1} Z" fill="#fde047" />
  </g>`;
}
