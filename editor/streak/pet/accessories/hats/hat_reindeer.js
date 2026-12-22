import { nextId } from '../../helpers.js';

export default function renderHat() {
  const ag = nextId('rant_g');
  return `<g class="pet-acc-hat">
    <defs>
      <linearGradient id="${ag}" x1="18" y1="6" x2="102" y2="38" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#fde68a" />
        <stop offset="45%" stop-color="#b45309" />
        <stop offset="100%" stop-color="#78350f" />
      </linearGradient>
    </defs>
    <path d="M44 37 L32 22 L17 20 L29 14 L27 5 L37 14 L42 7 L43 20 L50 35 Z" fill="url(#${ag})" stroke="#451a03" stroke-width="1.5" stroke-linejoin="round" />
    <path d="M76 37 L88 22 L103 20 L91 14 L93 5 L83 14 L78 7 L77 20 L70 35 Z" fill="url(#${ag})" stroke="#451a03" stroke-width="1.5" stroke-linejoin="round" />
    <path d="M44 36 Q60 27 76 36" fill="none" stroke="#991b1b" stroke-width="5.2" stroke-linecap="round" />
    <path d="M44 35.5 Q60 26.5 76 35.5" fill="none" stroke="#ef4444" stroke-width="2.8" stroke-linecap="round" />
    <path d="M35 39 C26 33 22 28 24 25 C30 25 37 29 42 35 Z" fill="#b45309" stroke="#451a03" stroke-width="1.4" stroke-linejoin="round" />
    <path d="M34 36 C29 33 27 30 28 29 C32 29 35 31 38 35 Z" fill="#fed7aa" opacity="0.88" />
    <path d="M85 39 C94 33 98 28 96 25 C90 25 83 29 78 35 Z" fill="#b45309" stroke="#451a03" stroke-width="1.4" stroke-linejoin="round" />
    <path d="M86 36 C91 33 93 30 92 29 C88 29 85 31 82 35 Z" fill="#fed7aa" opacity="0.88" />
    <circle cx="60" cy="30" r="4.8" fill="#fbbf24" stroke="#78350f" stroke-width="1.3" />
    <circle cx="58.7" cy="28.7" r="1.3" fill="#fffbeb" opacity="0.88" />
    <circle cx="60" cy="31.5" r="1" fill="#78350f" />
  </g>`;
}
