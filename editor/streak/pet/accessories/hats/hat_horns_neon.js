import { nextId } from '../../helpers.js';

export default function renderHat() {
  const h1 = nextId('nh_l');
  const h2 = nextId('nh_r');
  return `<g class="pet-acc-hat">
    <defs>
      <linearGradient id="${h1}" x1="20" y1="6" x2="48" y2="38" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#fdf4ff" />
        <stop offset="35%" stop-color="#e879f9" />
        <stop offset="100%" stop-color="#a21caf" />
      </linearGradient>
      <linearGradient id="${h2}" x1="100" y1="6" x2="72" y2="38" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#ecfeff" />
        <stop offset="35%" stop-color="#22d3ee" />
        <stop offset="100%" stop-color="#0e7490" />
      </linearGradient>
    </defs>
    <path d="M38 39 C20 26 18 12 29 5 C36 16 41 25 49 34 Z" fill="url(#${h1})" stroke="#701a75" stroke-width="1.8" stroke-linejoin="round" />
    <path d="M29 15 Q35 18 39 20 M33 24 Q39 26 43 27" fill="none" stroke="#fdf4ff" stroke-width="1.3" stroke-linecap="round" opacity="0.78" />
    <path d="M82 39 C100 26 102 12 91 5 C84 16 79 25 71 34 Z" fill="url(#${h2})" stroke="#155e75" stroke-width="1.8" stroke-linejoin="round" />
    <path d="M91 15 Q85 18 81 20 M87 24 Q81 26 77 27" fill="none" stroke="#ecfeff" stroke-width="1.3" stroke-linecap="round" opacity="0.78" />
  </g>`;
}
