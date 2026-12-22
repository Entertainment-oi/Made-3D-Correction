import { nextId } from '../../helpers.js';

export default function renderHat() {
  const l1 = nextId('leaf_a');
  const l2 = nextId('leaf_b');
  return `<g class="pet-acc-hat">
    <defs>
      <linearGradient id="${l1}" x1="36" y1="12" x2="60" y2="30" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#86efac" />
        <stop offset="55%" stop-color="#22c55e" />
        <stop offset="100%" stop-color="#15803d" />
      </linearGradient>
      <linearGradient id="${l2}" x1="60" y1="16" x2="84" y2="32" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#bbf7d0" />
        <stop offset="55%" stop-color="#4ade80" />
        <stop offset="100%" stop-color="#16a34a" />
      </linearGradient>
    </defs>
    <ellipse cx="60" cy="36" rx="8" ry="2.6" fill="rgba(20,83,45,0.28)" />
    <path d="M60 36 Q59 27 60 20" fill="none" stroke="#14532d" stroke-width="3.6" stroke-linecap="round" />
    <path d="M60 22 C46 7 32 16 42 26 C49 32 57 29 60 22 Z" fill="url(#${l1})" stroke="#14532d" stroke-width="1.6" stroke-linejoin="round" />
    <path d="M58 22 Q48 18 41 21" fill="none" stroke="#dcfce7" stroke-width="1.2" stroke-linecap="round" opacity="0.82" />
    <path d="M60 24 C73 10 88 18 78 27 C72 33 63 30 60 24 Z" fill="url(#${l2})" stroke="#14532d" stroke-width="1.6" stroke-linejoin="round" />
    <path d="M62 24 Q72 19 79 22" fill="none" stroke="#f0fdf4" stroke-width="1.2" stroke-linecap="round" opacity="0.85" />
    <circle cx="48" cy="18" r="2.1" fill="#e0f2fe" stroke="#38bdf8" stroke-width="0.8" opacity="0.92" />
    <circle cx="47.3" cy="17.3" r="0.8" fill="#ffffff" />
  </g>`;
}
