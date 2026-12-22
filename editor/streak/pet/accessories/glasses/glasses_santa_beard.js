import { nextId } from '../../helpers.js';

export default function renderGlasses(cy = 68) {
  const bg = nextId('sbrd_g');
  return `<g class="pet-acc-glasses">
    <defs>
      <linearGradient id="${bg}" x1="60" y1="${cy + 4}" x2="60" y2="${cy + 36}" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#ffffff" />
        <stop offset="68%" stop-color="#f1f5f9" />
        <stop offset="100%" stop-color="#cbd5e1" />
      </linearGradient>
    </defs>
    <path d="M32 ${cy + 8} C31 ${cy + 22} 39 ${cy + 30} 48 ${cy + 30} C52 ${cy + 36} 68 ${cy + 36} 72 ${cy + 30} C81 ${cy + 30} 89 ${cy + 22} 88 ${cy + 8} Q74 ${cy + 14} 60 ${cy + 11} Q46 ${cy + 14} 32 ${cy + 8} Z" fill="url(#${bg})" stroke="#94a3b8" stroke-width="1.7" stroke-linejoin="round" />
    <path d="M44 ${cy + 21} Q48 ${cy + 25} 52 ${cy + 22} M68 ${cy + 22} Q72 ${cy + 25} 76 ${cy + 21}" fill="none" stroke="#cbd5e1" stroke-width="1.3" stroke-linecap="round" />
    <path d="M37 ${cy + 11} C44 ${cy + 2} 55 ${cy + 4} 60 ${cy + 9} C65 ${cy + 4} 76 ${cy + 2} 83 ${cy + 11} C76 ${cy + 18} 66 ${cy + 17} 60 ${cy + 12.5} C54 ${cy + 17} 44 ${cy + 18} 37 ${cy + 11} Z" fill="#ffffff" stroke="#94a3b8" stroke-width="1.5" stroke-linejoin="round" />
    <circle cx="60" cy="${cy + 6.5}" r="4.6" fill="#ef4444" stroke="#7f1d1d" stroke-width="1.2" />
    <ellipse cx="58.4" cy="${cy + 5}" rx="1.6" ry="1" fill="#fecaca" opacity="0.88" />
  </g>`;
}
