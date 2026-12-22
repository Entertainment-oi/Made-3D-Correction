import { nextId } from '../../helpers.js';

export default function renderHat() {
  const wg = nextId('wiz_g');
  const bg = nextId('wiz_brim');
  return `<g class="pet-acc-hat">
    <defs>
      <linearGradient id="${wg}" x1="36" y1="2" x2="88" y2="40" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#c084fc" />
        <stop offset="46%" stop-color="#7c3aed" />
        <stop offset="100%" stop-color="#3b0764" />
      </linearGradient>
      <linearGradient id="${bg}" x1="20" y1="34" x2="100" y2="46" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#6d28d9" />
        <stop offset="50%" stop-color="#5b21b6" />
        <stop offset="100%" stop-color="#2e1065" />
      </linearGradient>
    </defs>
    <ellipse cx="60" cy="40" rx="37" ry="9" fill="rgba(15,23,42,0.26)" />
    <ellipse cx="60" cy="39" rx="36" ry="8.5" fill="url(#${bg})" stroke="#2e1065" stroke-width="1.9" />
    <path d="M35 38 C39 20 49 10 66 2 C63 10 74 16 78 24 C81 30 82 35 85 38 Z" fill="url(#${wg})" stroke="#2e1065" stroke-width="1.9" stroke-linejoin="round" />
    <path d="M38 33 Q60 28 82 33 L84 37 Q60 32 36 37 Z" fill="#f59e0b" stroke="#78350f" stroke-width="1.2" stroke-linejoin="round" />
    <rect x="55" y="29" width="10" height="7" rx="2" fill="#fef08a" stroke="#78350f" stroke-width="1.2" />
    <path d="M56 17 l1.6 -4 l1.6 4 l4 1.6 l-4 1.6 l-1.6 4 l-1.6 -4 l-4 -1.6 z" fill="#fde047" />
    <circle cx="48" cy="24" r="1.9" fill="#fef08a" opacity="0.9" />
    <circle cx="68" cy="11" r="1.7" fill="#e9d5ff" opacity="0.92" />
    <path d="M41 30 C44 21 50 15 57 10" fill="none" stroke="#e9d5ff" stroke-width="2" stroke-linecap="round" opacity="0.45" />
  </g>`;
}
