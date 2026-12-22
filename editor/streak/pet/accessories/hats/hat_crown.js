import { nextId } from '../../helpers.js';

export default function renderHat() {
  const cg = nextId('crn_g');
  return `<g class="pet-acc-hat">
    <defs>
      <linearGradient id="${cg}" x1="34" y1="10" x2="86" y2="40" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#fef08a" />
        <stop offset="46%" stop-color="#f59e0b" />
        <stop offset="100%" stop-color="#b45309" />
      </linearGradient>
    </defs>
    <path d="M36 39 Q60 34 84 39 Q60 46 36 39 Z" fill="rgba(15,23,42,0.24)" />
    <path d="M40 36 C44 19 76 19 80 36 Z" fill="#dc2626" stroke="#7f1d1d" stroke-width="1.4" />
    <path d="M35 39 L37 15 L50 26 L60 10 L70 26 L83 15 L85 39 Q60 43 35 39 Z" fill="url(#${cg})" stroke="#78350f" stroke-width="1.9" stroke-linejoin="round" />
    <circle cx="37" cy="14" r="3" fill="#fef08a" stroke="#78350f" stroke-width="1.2" />
    <circle cx="60" cy="9" r="3.4" fill="#fffbeb" stroke="#78350f" stroke-width="1.2" />
    <circle cx="83" cy="14" r="3" fill="#fef08a" stroke="#78350f" stroke-width="1.2" />
    <path d="M36 34 Q60 38 84 34 L85 39 Q60 43 35 39 Z" fill="#d97706" stroke="#78350f" stroke-width="1.4" />
    <polygon points="60,21 64.5,27 60,33 55.5,27" fill="#ef4444" stroke="#7f1d1d" stroke-width="1.1" />
    <circle cx="58.7" cy="25.2" r="1.2" fill="#fecaca" />
    <circle cx="44" cy="31" r="2.8" fill="#38bdf8" stroke="#0c4a6e" stroke-width="1" />
    <circle cx="76" cy="31" r="2.8" fill="#34d399" stroke="#065f46" stroke-width="1" />
    <path d="M40 36 Q60 39 78 36" fill="none" stroke="#fef9c3" stroke-width="1.2" stroke-linecap="round" opacity="0.65" />
  </g>`;
}
