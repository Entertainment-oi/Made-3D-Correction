import { nextId } from '../../helpers.js';

export default function renderEffect(isStatic = false) {
  const boltC = nextId('ltn_gc');
  const boltY = nextId('ltn_gy');
  return {
    back: `<g class="pet-acc-effect pet-eff-sparks" opacity="0.82">
      <defs>
        <linearGradient id="${boltC}" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#e0f2fe" />
          <stop offset="50%" stop-color="#38bdf8" />
          <stop offset="100%" stop-color="#0284c7" />
        </linearGradient>
      </defs>
      <polygon points="62,6 54,23 61,23 56,37 70,18 62,18" fill="#38bdf8" opacity="0.32" transform="translate(-1.5 -1) scale(1.04)" />
      <polygon points="62,6 54,23 61,23 56,37 70,18 62,18" fill="url(#${boltC})" stroke="#f0f9ff" stroke-width="0.9" stroke-linejoin="round" />
      <path d="M12 68 L18 63 L16 69 L22 66 M106 60 L100 66 L103 70 L97 75" fill="none" stroke="#7dd3fc" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" />
    </g>`,
    front: `<g class="pet-acc-effect pet-eff-sparks">
      <defs>
        <linearGradient id="${boltY}" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#fef9c3" />
          <stop offset="52%" stop-color="#fde047" />
          <stop offset="100%" stop-color="#f59e0b" />
        </linearGradient>
      </defs>
      <polygon points="24,15 14,38 22,38 17,57 34,31 25,31" fill="#38bdf8" opacity="0.28" stroke="#38bdf8" stroke-width="3.2" stroke-linejoin="round" />
      <polygon points="24,15 14,38 22,38 17,57 34,31 25,31" fill="#38bdf8" stroke="#f0f9ff" stroke-width="1.15" stroke-linejoin="round" />
      <polygon points="99,24 91,42 98,42 93,59 109,36 100,36" fill="#fde047" opacity="0.28" stroke="#f59e0b" stroke-width="3" stroke-linejoin="round" />
      <polygon points="99,24 91,42 98,42 93,59 109,36 100,36" fill="url(#${boltY})" stroke="#fefce8" stroke-width="1.1" stroke-linejoin="round" />
      <polygon points="28,74 21,88 27,88 24,101 37,83 29,83" fill="#0ea5e9" stroke="#e0f2fe" stroke-width="1" stroke-linejoin="round" />
      <path d="M88 86 L94 81 L92 87 L98 84" fill="none" stroke="#fde047" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
      <circle cx="33" cy="22" r="1.6" fill="#e0f2fe" />
      <circle cx="89" cy="52" r="1.5" fill="#fef08a" />
      <circle cx="15" cy="84" r="1.3" fill="#7dd3fc" />
    </g>`,
  };
}
