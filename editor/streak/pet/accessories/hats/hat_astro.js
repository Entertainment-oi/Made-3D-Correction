import { nextId } from '../../helpers.js';

export default function renderHat() {
  const ag = nextId('astro_g');
  return `<g class="pet-acc-hat">
    <defs>
      <radialGradient id="${ag}" cx="34%" cy="28%" r="72%">
        <stop offset="0%" stop-color="rgba(255,255,255,0.42)" />
        <stop offset="48%" stop-color="rgba(125,211,252,0.14)" />
        <stop offset="100%" stop-color="rgba(14,165,233,0.28)" />
      </radialGradient>
    </defs>
    <circle cx="60" cy="64" r="46.5" fill="url(#${ag})" stroke="#e0f2fe" stroke-width="2.6" opacity="0.92" />
    <circle cx="60" cy="64" r="48.5" fill="none" stroke="#38bdf8" stroke-width="1.4" opacity="0.62" />
    <path d="M27 43 Q39 23 63 22" fill="none" stroke="rgba(255,255,255,0.72)" stroke-width="3.6" stroke-linecap="round" />
    <circle cx="24" cy="50" r="2.6" fill="#fff" opacity="0.68" />
    <path d="M31 99 Q60 109 89 99 Q91 106 85 109 Q60 117 35 109 Q29 106 31 99 Z" fill="#e2e8f0" stroke="#334155" stroke-width="1.6" stroke-linejoin="round" />
    <rect x="47" y="102" width="26" height="5" rx="2.5" fill="#f97316" stroke="#7c2d12" stroke-width="1" />
  </g>`;
}
