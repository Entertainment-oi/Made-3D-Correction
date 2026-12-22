import { nextId } from '../../helpers.js';
import { snowflake } from '../effectHelpers.js';

export default function renderEffect(isStatic = false) {
  const sg = nextId('snw_g');
  return {
    back: `<g class="pet-acc-effect pet-eff-sparks" opacity="0.82">
      <defs>
        <radialGradient id="${sg}" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#e0f2fe" stop-opacity="0.65" />
          <stop offset="100%" stop-color="#7dd3fc" stop-opacity="0" />
        </radialGradient>
      </defs>
      <circle cx="42" cy="18" r="5" fill="url(#${sg})" />
      <circle cx="42" cy="18" r="2.2" fill="#f0f9ff" />
      <circle cx="80" cy="19" r="4.4" fill="url(#${sg})" />
      <circle cx="80" cy="19" r="1.9" fill="#bae6fd" />
      <g stroke="#bae6fd">${snowflake(14, 58, 5.2, 1.2)}</g>
      <g stroke="#e0f2fe">${snowflake(104, 54, 4.8, 1.2)}</g>
      <circle cx="94" cy="84" r="2.2" fill="#e0f2fe" />
    </g>`,
    front: `<g class="pet-acc-effect pet-eff-sparks">
      <g stroke="#f0f9ff">${snowflake(22, 30, 8.2, 1.65)}</g>
      <circle cx="22" cy="30" r="1.7" fill="#ffffff" />
      <g stroke="#bae6fd">${snowflake(98, 37, 6.8, 1.5)}</g>
      <circle cx="98" cy="37" r="1.4" fill="#f0f9ff" />
      <g stroke="#e0f2fe">${snowflake(30, 91, 6.0, 1.35)}</g>
      <circle cx="92" cy="79" r="2.8" fill="#ffffff" />
      <circle cx="16" cy="78" r="1.8" fill="#bae6fd" />
      <circle cx="106" cy="24" r="1.6" fill="#e0f2fe" />
      <circle cx="78" cy="96" r="1.9" fill="#f0f9ff" />
    </g>`,
  };
}
