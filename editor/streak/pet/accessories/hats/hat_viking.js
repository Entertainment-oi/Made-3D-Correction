import { nextId } from '../../helpers.js';

export default function renderHat() {
  const vg = nextId('vik_g');
  const hg = nextId('vik_horn');
  return `<g class="pet-acc-hat">
    <defs>
      <linearGradient id="${vg}" x1="28" y1="18" x2="92" y2="44" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#e2e8f0" />
        <stop offset="48%" stop-color="#94a3b8" />
        <stop offset="100%" stop-color="#475569" />
      </linearGradient>
      <linearGradient id="${hg}" x1="10" y1="10" x2="36" y2="36" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#fffbeb" />
        <stop offset="65%" stop-color="#fde68a" />
        <stop offset="100%" stop-color="#d97706" />
      </linearGradient>
    </defs>
    <path d="M31 35 C16 32 10 20 18 8 C20 19 25 26 36 27 Z" fill="url(#${hg})" stroke="#78350f" stroke-width="1.6" stroke-linejoin="round" />
    <path d="M89 35 C104 32 110 20 102 8 C100 19 95 26 84 27 Z" fill="url(#${hg})" stroke="#78350f" stroke-width="1.6" stroke-linejoin="round" />
    <path d="M29 40 C29 19 91 19 91 40 Z" fill="url(#${vg})" stroke="#1e293b" stroke-width="1.9" stroke-linejoin="round" />
    <rect x="57" y="21" width="6" height="19" rx="2.5" fill="#fbbf24" stroke="#78350f" stroke-width="1.2" />
    <rect x="27" y="36" width="66" height="6.5" rx="3.2" fill="#f59e0b" stroke="#78350f" stroke-width="1.5" />
    <circle cx="35" cy="39.2" r="1.4" fill="#fef3c7" />
    <circle cx="46" cy="39.2" r="1.4" fill="#fef3c7" />
    <circle cx="74" cy="39.2" r="1.4" fill="#fef3c7" />
    <circle cx="85" cy="39.2" r="1.4" fill="#fef3c7" />
    <ellipse cx="45" cy="27" rx="8" ry="2.8" transform="rotate(-18 45 27)" fill="#fff" opacity="0.45" />
  </g>`;
}
