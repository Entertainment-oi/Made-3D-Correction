import { nextId } from '../../helpers.js';

export default function renderHat() {
  const cg = nextId('cap_g');
  const bg = nextId('cap_brim');
  return `<g class="pet-acc-hat">
    <defs>
      <linearGradient id="${cg}" x1="30" y1="20" x2="88" y2="44" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#818cf8" />
        <stop offset="48%" stop-color="#4f6cb5" />
        <stop offset="100%" stop-color="#2e4480" />
      </linearGradient>
      <linearGradient id="${bg}" x1="60" y1="40" x2="100" y2="48" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#3b5394" />
        <stop offset="100%" stop-color="#1e2d5c" />
      </linearGradient>
    </defs>
    <path d="M29 43 Q60 36 90 43 Q60 49 29 43 Z" fill="rgba(15,23,42,0.22)" />
    <path d="M31 42 C32 20 88 20 89 42 Z" fill="url(#${cg})" stroke="#18233d" stroke-width="1.9" stroke-linejoin="round" />
    <path d="M60 22 C50 25 44 33 44 41 M60 22 C70 25 76 33 76 41" fill="none" stroke="#18233d" stroke-opacity="0.28" stroke-width="1.3" />
    <path d="M34 38 Q60 33 86 38" fill="none" stroke="#c7d2f2" stroke-opacity="0.45" stroke-width="1.2" stroke-dasharray="3 3" />
    <path d="M37 31 C42 24 50 22 57 23" fill="none" stroke="#e0e7ff" stroke-width="2.4" stroke-linecap="round" opacity="0.52" />
    <rect x="52" y="29" width="16" height="8" rx="3.5" fill="#fbbf24" stroke="#78350f" stroke-width="1.1" />
    <path d="M56 33 L60 30 L64 33 L60 35.5 Z" fill="#fef3c7" opacity="0.9" />
    <path d="M58 41 C72 39 91 40 99 44 C97 49 82 51 56 46 Z" fill="url(#${bg})" stroke="#18233d" stroke-width="1.7" stroke-linejoin="round" />
    <path d="M66 43 Q82 43 93 45" fill="none" stroke="#93c5fd" stroke-width="1.2" stroke-linecap="round" opacity="0.45" />
    <circle cx="60" cy="22" r="3.4" fill="#c7d2f2" stroke="#18233d" stroke-width="1.4" />
  </g>`;
}
