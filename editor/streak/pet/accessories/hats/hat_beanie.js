import { nextId } from '../../helpers.js';

export default function renderHat() {
  const bg = nextId('bean_g');
  const cg = nextId('bean_cuff');
  const pg = nextId('bean_pom');
  return `<g class="pet-acc-hat">
    <defs>
      <linearGradient id="${bg}" x1="28" y1="16" x2="90" y2="42" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#fdba74" />
        <stop offset="48%" stop-color="#f97316" />
        <stop offset="100%" stop-color="#c2410c" />
      </linearGradient>
      <linearGradient id="${cg}" x1="26" y1="34" x2="94" y2="48" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#fed7aa" />
        <stop offset="46%" stop-color="#fb923c" />
        <stop offset="100%" stop-color="#ea580c" />
      </linearGradient>
      <radialGradient id="${pg}" cx="35%" cy="32%" r="70%">
        <stop offset="0%" stop-color="#fff7ed" />
        <stop offset="72%" stop-color="#fed7aa" />
        <stop offset="100%" stop-color="#fb923c" />
      </radialGradient>
    </defs>
    <path d="M26 42 Q60 36 94 42 Q60 49 26 42 Z" fill="rgba(15,23,42,0.2)" />
    <path d="M30 41 C30 16 90 16 90 41 Z" fill="url(#${bg})" stroke="#7c2d12" stroke-width="1.9" stroke-linejoin="round" />
    <path d="M44 25 V37 M54 22 V37 M66 22 V37 M76 25 V37" stroke="#7c2d12" stroke-opacity="0.24" stroke-width="1.4" stroke-linecap="round" />
    <path d="M37 31 C40 24 47 21 54 21" fill="none" stroke="#ffedd5" stroke-width="2.4" stroke-linecap="round" opacity="0.5" />
    <rect x="26" y="34" width="68" height="11.5" rx="5.7" fill="url(#${cg})" stroke="#7c2d12" stroke-width="1.8" />
    <path d="M36 36.5 V43 M46 36.5 V43 M56 36.5 V43 M66 36.5 V43 M76 36.5 V43 M84 36.5 V43" stroke="#9a3412" stroke-opacity="0.32" stroke-width="1.3" stroke-linecap="round" />
    <path d="M33 36.5 H68" stroke="#fff7ed" stroke-width="1.6" stroke-linecap="round" opacity="0.52" />
    <path d="M60 9 C64 9 67 12 66 15 C69 18 67 22 63 22 C61 24 58 24 56 22 C52 22 51 18 54 15 C53 12 56 9 60 9 Z" fill="url(#${pg})" stroke="#7c2d12" stroke-width="1.5" stroke-linejoin="round" />
    <circle cx="58" cy="14" r="2" fill="#fff" opacity="0.88" />
  </g>`;
}
