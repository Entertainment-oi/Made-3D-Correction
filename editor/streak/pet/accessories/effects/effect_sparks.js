import { nextId } from '../../helpers.js';
import { star4 } from '../effectHelpers.js';

export default function renderEffect(isStatic = false) {
  const g1 = nextId('spk_g1');
  const g2 = nextId('spk_g2');
  return {
    back: `<g class="pet-acc-effect pet-eff-sparks">
      <defs>
        <radialGradient id="${g1}" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#fef9c3" stop-opacity="0.72" />
          <stop offset="55%" stop-color="#f59e0b" stop-opacity="0.22" />
          <stop offset="100%" stop-color="#f59e0b" stop-opacity="0" />
        </radialGradient>
      </defs>
      <circle cx="88" cy="24" r="11" fill="url(#${g1})" />
      <circle cx="24" cy="84" r="9.5" fill="url(#${g1})" />
      <circle cx="98" cy="82" r="8" fill="url(#${g1})" />
      <path d="${star4(88, 24, 6.8, 1.9)}" fill="#fde047" />
      <circle cx="88" cy="24" r="1.4" fill="#fffbeb" />
      <path d="${star4(24, 84, 5.2, 1.5)}" fill="#fbbf24" opacity="0.88" />
      <circle cx="98" cy="82" r="2.2" fill="#fef08a" opacity="0.9" />
      <circle cx="14" cy="54" r="1.7" fill="#fde68a" opacity="0.82" />
      <circle cx="105" cy="62" r="1.5" fill="#fdba74" opacity="0.78" />
    </g>`,
    front: `<g class="pet-acc-effect pet-eff-sparks">
      <defs>
        <radialGradient id="${g2}" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#fffbeb" stop-opacity="0.92" />
          <stop offset="48%" stop-color="#fbbf24" stop-opacity="0.34" />
          <stop offset="100%" stop-color="#fb923c" stop-opacity="0" />
        </radialGradient>
      </defs>
      <circle cx="19" cy="31" r="12" fill="url(#${g2})" />
      <path d="${star4(19, 31, 9.2, 2.4)}" fill="#fde047" stroke="#fef9c3" stroke-width="0.6" />
      <circle cx="19" cy="31" r="1.9" fill="#ffffff" />
      <circle cx="101" cy="43" r="10.5" fill="url(#${g2})" />
      <path d="${star4(101, 43, 7.6, 2.0)}" fill="#fb923c" stroke="#ffedd5" stroke-width="0.6" />
      <circle cx="101" cy="43" r="1.5" fill="#fff7ed" />
      <circle cx="31" cy="94" r="9.5" fill="url(#${g2})" />
      <path d="${star4(31, 94, 6.8, 1.8)}" fill="#fef08a" />
      <circle cx="31" cy="94" r="1.3" fill="#ffffff" />
      <path d="M40 16 l1.4 -1.4 l1.4 1.4 l-1.4 1.4 z" fill="#fde047" opacity="0.92" />
      <path d="M90 78 l1.6 -1.6 l1.6 1.6 l-1.6 1.6 z" fill="#fffbeb" opacity="0.9" />
      <circle cx="12" cy="42" r="1.3" fill="#fef08a" />
      <circle cx="108" cy="31" r="1.4" fill="#fde68a" />
      <circle cx="76" cy="100" r="1.6" fill="#fbbf24" opacity="0.88" />
    </g>`,
  };
}
