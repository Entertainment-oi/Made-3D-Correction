import { nextId } from '../../helpers.js';

export default function renderHat() {
  const bg = nextId('beret_g');
  return `<g class="pet-acc-hat">
    <defs>
      <radialGradient id="${bg}" cx="36%" cy="28%" r="74%">
        <stop offset="0%" stop-color="#fb7185" />
        <stop offset="48%" stop-color="#e11d48" />
        <stop offset="100%" stop-color="#881337" />
      </radialGradient>
    </defs>
    <path d="M34 40 Q58 34 80 39 Q56 46 34 40 Z" fill="rgba(15,23,42,0.2)" />
    <path d="M32 39 C36 33 76 28 80 34 L79 39 Q56 44 33 42 Z" fill="#4c0519" stroke="#310310" stroke-width="1.2" stroke-linejoin="round" />
    <path d="M51 20 Q53 12 57 17" stroke="#4c0519" stroke-width="3.2" stroke-linecap="round" fill="none" />
    <ellipse cx="56" cy="30" rx="30" ry="12.5" transform="rotate(-11 56 30)" fill="url(#${bg})" stroke="#4c0519" stroke-width="1.9" />
    <path d="M34 27 C40 19 52 17 65 19" fill="none" stroke="#fecdd3" stroke-width="2.6" stroke-linecap="round" opacity="0.56" />
    <ellipse cx="44" cy="24" rx="7" ry="2.8" transform="rotate(-16 44 24)" fill="#fff1f2" opacity="0.38" />
  </g>`;
}
