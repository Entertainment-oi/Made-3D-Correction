import { nextId } from '../../helpers.js';

export default function renderHat() {
  const eg = nextId('cear_g');
  return `<g class="pet-acc-hat">
    <defs>
      <linearGradient id="${eg}" x1="26" y1="12" x2="94" y2="42" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#f9a8d4" />
        <stop offset="52%" stop-color="#ec4899" />
        <stop offset="100%" stop-color="#9d174d" />
      </linearGradient>
    </defs>
    <path d="M31 39 Q60 28 89 39" fill="none" stroke="#831843" stroke-width="4.6" stroke-linecap="round" />
    <path d="M31 38 Q60 27 89 38" fill="none" stroke="#f9a8d4" stroke-width="1.8" stroke-linecap="round" />
    <path d="M29 41 C24 30 22 17 26 13 C33 14 44 25 51 34 Z" fill="url(#${eg})" stroke="#831843" stroke-width="1.8" stroke-linejoin="round" />
    <path d="M32 36 C30 29 29 22 31 20 C35 22 41 28 45 33 Z" fill="#fce7f3" />
    <path d="M33 34 Q36 30 35 26" fill="none" stroke="#f472b6" stroke-width="1.4" stroke-linecap="round" opacity="0.7" />
    <path d="M91 41 C96 30 98 17 94 13 C87 14 76 25 69 34 Z" fill="url(#${eg})" stroke="#831843" stroke-width="1.8" stroke-linejoin="round" />
    <path d="M88 36 C90 29 91 22 89 20 C85 22 79 28 75 33 Z" fill="#fce7f3" />
    <path d="M87 34 Q84 30 85 26" fill="none" stroke="#f472b6" stroke-width="1.4" stroke-linecap="round" opacity="0.7" />
    <circle cx="48" cy="31" r="2.2" fill="#fde047" stroke="#b45309" stroke-width="0.9" />
    <circle cx="72" cy="31" r="2.2" fill="#fde047" stroke="#b45309" stroke-width="0.9" />
  </g>`;
}
