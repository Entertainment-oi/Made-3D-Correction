import { nextId } from '../../helpers.js';

export default function renderHat() {
  const tg = nextId('tiara_g');
  return `<g class="pet-acc-hat pet-halo-float">
    <defs>
      <linearGradient id="${tg}" x1="30" y1="6" x2="90" y2="38" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#f5d0fe" />
        <stop offset="48%" stop-color="#a855f7" />
        <stop offset="100%" stop-color="#4c1d95" />
      </linearGradient>
    </defs>
    <path d="M32 39 L40 21 L50 28 L60 6 L70 28 L80 21 L88 39 Q60 30 32 39 Z" fill="url(#${tg})" stroke="#f5d0fe" stroke-width="1.7" stroke-linejoin="round" />
    <path d="M36 37 Q60 28 84 37" fill="none" stroke="#e9d5ff" stroke-width="1.6" stroke-linecap="round" opacity="0.82" />
    <path d="M60 13 l2.2 -5 l2.2 5 l5 2.2 l-5 2.2 l-2.2 5 l-2.2 -5 l-5 -2.2 z" fill="#fde047" stroke="#b45309" stroke-width="0.9" />
    <circle cx="44" cy="27" r="2.4" fill="#7dd3fc" stroke="#fff" stroke-width="0.9" />
    <circle cx="76" cy="27" r="2.4" fill="#f9a8d4" stroke="#fff" stroke-width="0.9" />
    <circle cx="60" cy="29" r="3" fill="#fff" stroke="#7c3aed" stroke-width="1.1" />
  </g>`;
}
