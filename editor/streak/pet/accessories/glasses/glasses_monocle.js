import { nextId } from '../../helpers.js';

export default function renderGlasses(cy = 68) {
  const mg = nextId('mon_g');
  return `<g class="pet-acc-glasses">
    <defs>
      <radialGradient id="${mg}" cx="35%" cy="30%" r="72%">
        <stop offset="0%" stop-color="rgba(255,255,255,0.45)" />
        <stop offset="100%" stop-color="rgba(253,230,138,0.16)" />
      </radialGradient>
    </defs>
    <path d="M81 ${cy + 2} Q88 ${cy + 15} 80 ${cy + 27}" fill="none" stroke="#f59e0b" stroke-width="1.8" stroke-dasharray="2.4 1.8" stroke-linecap="round" />
    <circle cx="80" cy="${cy + 27.5}" r="2.2" fill="#fde047" stroke="#92400e" stroke-width="0.9" />
    <circle cx="71.5" cy="${cy - 1}" r="10.8" fill="url(#${mg})" stroke="#78350f" stroke-width="3.6" />
    <circle cx="71.5" cy="${cy - 1}" r="10.8" fill="none" stroke="#fbbf24" stroke-width="2.1" />
    <path d="M65 ${cy - 6} Q68.5 ${cy - 9} 73 ${cy - 8}" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity="0.78" />
  </g>`;
}
