import { nextId } from '../../helpers.js';

export default function renderGlasses(cy = 68) {
  const vg = nextId('vis_g');
  return `<g class="pet-acc-glasses">
    <defs>
      <linearGradient id="${vg}" x1="33" y1="${cy - 9}" x2="87" y2="${cy + 6}" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="rgba(56,189,248,0.72)" />
        <stop offset="50%" stop-color="rgba(34,211,238,0.52)" />
        <stop offset="100%" stop-color="rgba(168,85,247,0.68)" />
      </linearGradient>
    </defs>
    <path d="M32 ${cy - 8} H88 L85 ${cy + 2} Q72 ${cy + 7} 60 ${cy + 3} Q48 ${cy + 7} 35 ${cy + 2} Z" fill="url(#${vg})" stroke="#cffafe" stroke-width="2" stroke-linejoin="round" />
    <path d="M37 ${cy - 4.5} H68" stroke="#ecfeff" stroke-width="2.2" stroke-linecap="round" opacity="0.82" />
    <path d="M72 ${cy - 4.5} H79" stroke="#f0abfc" stroke-width="2" stroke-linecap="round" opacity="0.72" />
    <rect x="30" y="${cy - 6}" width="4" height="7" rx="2" fill="#22d3ee" stroke="#083344" stroke-width="1" />
    <rect x="86" y="${cy - 6}" width="4" height="7" rx="2" fill="#e879f9" stroke="#4a044e" stroke-width="1" />
  </g>`;
}
