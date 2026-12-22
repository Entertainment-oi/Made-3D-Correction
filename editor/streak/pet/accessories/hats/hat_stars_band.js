import { nextId } from '../../helpers.js';

export default function renderHat() {
  const sg = nextId('sband_g');
  return `<g class="pet-acc-hat">
    <defs>
      <linearGradient id="${sg}" x1="28" y1="36" x2="92" y2="26" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#38bdf8" />
        <stop offset="50%" stop-color="#a855f7" />
        <stop offset="100%" stop-color="#f472b6" />
      </linearGradient>
    </defs>
    <path d="M30 39 Q60 22 90 39" fill="none" stroke="#1e1b4b" stroke-width="6.4" stroke-linecap="round" />
    <path d="M30 39 Q60 22 90 39" fill="none" stroke="url(#${sg})" stroke-width="3.6" stroke-linecap="round" />
    <line x1="42" y1="29" x2="36" y2="16" stroke="#bae6fd" stroke-width="2" stroke-linecap="round" />
    <line x1="78" y1="29" x2="84" y2="16" stroke="#f5d0fe" stroke-width="2" stroke-linecap="round" />
    <path d="M35 8 l2.4 5.5 l5.8 0.8 l-4.2 4 l1 5.8 l-5 -2.7 l-5 2.7 l1 -5.8 l-4.2 -4 l5.8 -0.8 z" fill="#fde047" stroke="#b45309" stroke-width="1.1" stroke-linejoin="round" />
    <path d="M85 8 l2.4 5.5 l5.8 0.8 l-4.2 4 l1 5.8 l-5 -2.7 l-5 2.7 l1 -5.8 l-4.2 -4 l5.8 -0.8 z" fill="#7dd3fc" stroke="#0369a1" stroke-width="1.1" stroke-linejoin="round" />
    <path d="M60 18 l1.8 -4.4 l1.8 4.4 l4.4 1.8 l-4.4 1.8 l-1.8 4.4 l-1.8 -4.4 l-4.4 -1.8 z" fill="#fff" stroke="#a855f7" stroke-width="1" />
  </g>`;
}
