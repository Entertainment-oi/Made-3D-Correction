import { nextId } from '../../helpers.js';

export default function renderHat() {
  const wg = nextId('holly_g');
  return `<g class="pet-acc-hat pet-halo-float">
    <defs>
      <linearGradient id="${wg}" x1="30" y1="14" x2="90" y2="32" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#4ade80" />
        <stop offset="50%" stop-color="#16a34a" />
        <stop offset="100%" stop-color="#14532d" />
      </linearGradient>
    </defs>
    <ellipse cx="60" cy="23" rx="27" ry="9.5" fill="none" stroke="#14532d" stroke-width="8.5" stroke-dasharray="11 5" stroke-linecap="round" />
    <ellipse cx="60" cy="23" rx="27" ry="9.5" fill="none" stroke="url(#${wg})" stroke-width="5.2" stroke-dasharray="9 6" stroke-linecap="round" />
    <ellipse cx="60" cy="22.5" rx="26.5" ry="8.8" fill="none" stroke="#bbf7d0" stroke-width="1.5" stroke-dasharray="4 11" stroke-linecap="round" opacity="0.7" />
    <path d="M51 32 L46 39 L53 36 L55 41 L58 33 Z" fill="#dc2626" stroke="#7f1d1d" stroke-width="1.1" stroke-linejoin="round" />
    <path d="M69 32 L74 39 L67 36 L65 41 L62 33 Z" fill="#dc2626" stroke="#7f1d1d" stroke-width="1.1" stroke-linejoin="round" />
    <path d="M60 30 L48 25 Q46 31 49 36 Z" fill="#ef4444" stroke="#7f1d1d" stroke-width="1.3" stroke-linejoin="round" />
    <path d="M60 30 L72 25 Q74 31 71 36 Z" fill="#ef4444" stroke="#7f1d1d" stroke-width="1.3" stroke-linejoin="round" />
    <circle cx="60" cy="30" r="3.4" fill="#fca5a5" stroke="#7f1d1d" stroke-width="1.1" />
    <circle cx="55.5" cy="18" r="3.2" fill="#ef4444" stroke="#7f1d1d" stroke-width="0.9" />
    <circle cx="64.5" cy="18" r="3.2" fill="#ef4444" stroke="#7f1d1d" stroke-width="0.9" />
    <circle cx="60" cy="13.5" r="3.4" fill="#dc2626" stroke="#7f1d1d" stroke-width="0.9" />
    <circle cx="58.9" cy="12.4" r="1.1" fill="#fecaca" />
  </g>`;
}
