import { nextId } from '../../helpers.js';

export default function renderHat() {
  const eg = nextId('elf_g');
  return `<g class="pet-acc-hat">
    <defs>
      <linearGradient id="${eg}" x1="28" y1="6" x2="94" y2="42" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#4ade80" />
        <stop offset="50%" stop-color="#16a34a" />
        <stop offset="100%" stop-color="#14532d" />
      </linearGradient>
    </defs>
    <path d="M27 42 Q60 36 93 42 Q60 48 27 42 Z" fill="rgba(15,23,42,0.2)" />
    <path d="M28 40 C34 15 68 6 95 14 C84 22 81 30 89 40 Z" fill="url(#${eg})" stroke="#14532d" stroke-width="1.9" stroke-linejoin="round" />
    <path d="M38 30 C44 19 56 14 70 13" fill="none" stroke="#bbf7d0" stroke-width="2.4" stroke-linecap="round" opacity="0.48" />
    <path d="M26 36 L34 27 L42 36 L51 27 L60 36 L69 27 L78 36 L86 27 L94 36 L89 44 L31 44 Z" fill="#dc2626" stroke="#7f1d1d" stroke-width="1.6" stroke-linejoin="round" />
    <circle cx="34" cy="27" r="2.2" fill="#fde047" stroke="#b45309" stroke-width="0.9" />
    <circle cx="51" cy="27" r="2.2" fill="#fde047" stroke="#b45309" stroke-width="0.9" />
    <circle cx="69" cy="27" r="2.2" fill="#fde047" stroke="#b45309" stroke-width="0.9" />
    <circle cx="86" cy="27" r="2.2" fill="#fde047" stroke="#b45309" stroke-width="0.9" />
    <circle cx="95" cy="14" r="6" fill="#fde047" stroke="#b45309" stroke-width="1.5" />
    <circle cx="93.2" cy="12.2" r="1.8" fill="#fffbeb" opacity="0.9" />
  </g>`;
}
