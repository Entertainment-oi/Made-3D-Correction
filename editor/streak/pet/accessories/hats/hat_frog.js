import { nextId } from '../../helpers.js';

export default function renderHat() {
  const fg = nextId('frg_hat');
  return `<g class="pet-acc-hat">
    <defs>
      <linearGradient id="${fg}" x1="28" y1="16" x2="92" y2="44" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#86efac" />
        <stop offset="48%" stop-color="#22c55e" />
        <stop offset="100%" stop-color="#15803d" />
      </linearGradient>
    </defs>
    <path d="M27 41 Q60 36 93 41 Q60 48 27 41 Z" fill="rgba(15,23,42,0.22)" />
    <circle cx="42" cy="24" r="9.5" fill="url(#${fg})" stroke="#14532d" stroke-width="1.8" />
    <circle cx="42" cy="24" r="5.6" fill="#fff" stroke="#14532d" stroke-width="1" />
    <circle cx="42.5" cy="24" r="3" fill="#0f172a" />
    <circle cx="41" cy="22.4" r="1.2" fill="#fff" />
    <circle cx="78" cy="24" r="9.5" fill="url(#${fg})" stroke="#14532d" stroke-width="1.8" />
    <circle cx="78" cy="24" r="5.6" fill="#fff" stroke="#14532d" stroke-width="1" />
    <circle cx="77.5" cy="24" r="3" fill="#0f172a" />
    <circle cx="76" cy="22.4" r="1.2" fill="#fff" />
    <path d="M26 42 C26 26 94 26 94 42 Q60 46 26 42 Z" fill="url(#${fg})" stroke="#14532d" stroke-width="1.9" stroke-linejoin="round" />
    <ellipse cx="40" cy="37" rx="4.5" ry="2.4" fill="#fb7185" opacity="0.58" />
    <ellipse cx="80" cy="37" rx="4.5" ry="2.4" fill="#fb7185" opacity="0.58" />
    <path d="M55 37 Q60 40 65 37" fill="none" stroke="#14532d" stroke-width="1.4" stroke-linecap="round" />
    <ellipse cx="60" cy="31" rx="8" ry="2.6" fill="#dcfce7" opacity="0.48" />
  </g>`;
}
