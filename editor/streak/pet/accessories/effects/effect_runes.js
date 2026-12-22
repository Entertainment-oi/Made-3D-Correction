import { nextId } from '../../helpers.js';
import { star4 } from '../effectHelpers.js';

export default function renderEffect(isStatic = false) {
  const rg = nextId('run_g');
  return {
    back: `<g class="pet-acc-effect pet-eff-rainbow">
      <defs>
        <radialGradient id="${rg}" cx="50%" cy="50%" r="50%">
          <stop offset="68%" stop-color="#a855f7" stop-opacity="0" />
          <stop offset="88%" stop-color="#c084fc" stop-opacity="0.24" />
          <stop offset="100%" stop-color="#2dd4bf" stop-opacity="0" />
        </radialGradient>
      </defs>
      <circle cx="60" cy="64" r="52" fill="url(#${rg})" />
      <circle cx="60" cy="64" r="47" fill="none" stroke="#c084fc" stroke-width="1.9" stroke-dasharray="10 5 2 5" stroke-linecap="round" opacity="0.88" />
      <circle cx="60" cy="64" r="41" fill="none" stroke="#2dd4bf" stroke-width="1.2" opacity="0.62" />
      <polygon points="60,17 107,64 60,111 13,64" fill="none" stroke="#2dd4bf" stroke-width="1.3" stroke-linejoin="round" opacity="0.58" />
      <polygon points="27,31 93,31 93,97 27,97" fill="none" stroke="#d8b4fe" stroke-width="1.2" stroke-linejoin="round" opacity="0.54" />
      <circle cx="60" cy="17" r="3" fill="#2dd4bf" stroke="#f0fdfa" stroke-width="0.9" />
      <circle cx="107" cy="64" r="3" fill="#c084fc" stroke="#faf5ff" stroke-width="0.9" />
      <circle cx="60" cy="111" r="3" fill="#2dd4bf" stroke="#f0fdfa" stroke-width="0.9" />
      <circle cx="13" cy="64" r="3" fill="#c084fc" stroke="#faf5ff" stroke-width="0.9" />
      <circle cx="27" cy="31" r="2" fill="#e9d5ff" />
      <circle cx="93" cy="31" r="2" fill="#99f6e4" />
      <circle cx="93" cy="97" r="2" fill="#e9d5ff" />
      <circle cx="27" cy="97" r="2" fill="#99f6e4" />
    </g>`,
    front: `<g class="pet-acc-effect pet-eff-sparks">
      <path d="${star4(20, 78, 6.2, 1.7)}" fill="#c084fc" stroke="#faf5ff" stroke-width="0.6" />
      <path d="${star4(99, 34, 5.4, 1.5)}" fill="#2dd4bf" stroke="#f0fdfa" stroke-width="0.6" />
      <path d="M90 91 l3 -4 l3 4 l-3 4 z" fill="#d8b4fe" opacity="0.92" />
      <path d="M26 24 l2.4 -3.2 l2.4 3.2 l-2.4 3.2 z" fill="#5eead4" opacity="0.9" />
      <circle cx="104" cy="76" r="1.6" fill="#e9d5ff" />
      <circle cx="16" cy="46" r="1.5" fill="#99f6e4" />
    </g>`,
  };
}
