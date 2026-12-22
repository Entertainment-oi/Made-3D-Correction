import { nextId } from '../../helpers.js';

export default function renderGlasses(cy = 68) {
  const rg = nextId('rnd_l');
  return `<g class="pet-acc-glasses">
    <defs>
      <radialGradient id="${rg}" cx="35%" cy="30%" r="72%">
        <stop offset="0%" stop-color="rgba(255,255,255,0.42)" />
        <stop offset="100%" stop-color="rgba(186,230,253,0.16)" />
      </radialGradient>
    </defs>
    <path d="M35 ${cy - 1} H39 M81 ${cy - 1} H85" stroke="#94a3b8" stroke-width="2" stroke-linecap="round" />
    <circle cx="48.5" cy="${cy - 1}" r="10" fill="url(#${rg})" stroke="#475569" stroke-width="3.2" />
    <circle cx="48.5" cy="${cy - 1}" r="10" fill="none" stroke="#fde68a" stroke-width="1.6" />
    <circle cx="71.5" cy="${cy - 1}" r="10" fill="url(#${rg})" stroke="#475569" stroke-width="3.2" />
    <circle cx="71.5" cy="${cy - 1}" r="10" fill="none" stroke="#fde68a" stroke-width="1.6" />
    <path d="M58 ${cy - 2} Q60 ${cy - 6} 62 ${cy - 2}" fill="none" stroke="#fde68a" stroke-width="2" stroke-linecap="round" />
    <path d="M42 ${cy - 6} Q45 ${cy - 9} 49 ${cy - 8} M65 ${cy - 6} Q68 ${cy - 9} 72 ${cy - 8}" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity="0.72" />
  </g>`;
}
