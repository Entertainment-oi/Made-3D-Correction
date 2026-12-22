import { nextId } from '../../helpers.js';
import { star4 } from '../effectHelpers.js';

export default function renderEffect(isStatic = false) {
  const rbg = nextId('rbw_g');
  return {
    back: `<g class="pet-acc-effect pet-eff-rainbow">
      <defs>
        <linearGradient id="${rbg}" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#f472b6" />
          <stop offset="25%" stop-color="#fbbf24" />
          <stop offset="52%" stop-color="#34d399" />
          <stop offset="76%" stop-color="#38bdf8" />
          <stop offset="100%" stop-color="#a78bfa" />
        </linearGradient>
      </defs>
      <circle cx="60" cy="64" r="49" fill="none" stroke="url(#${rbg})" stroke-width="3.6" stroke-dasharray="22 8" stroke-linecap="round" opacity="0.76" />
      <circle cx="60" cy="64" r="42.5" fill="none" stroke="url(#${rbg})" stroke-width="2.1" stroke-dasharray="10 10 3 10" stroke-linecap="round" opacity="0.9" />
      <circle cx="60" cy="64" r="36.5" fill="none" stroke="#fef08a" stroke-width="1" stroke-dasharray="3 11" stroke-linecap="round" opacity="0.65" />
    </g>`,
    front: `<g class="pet-acc-effect pet-eff-sparks">
      <path d="${star4(19, 31, 7.6, 2.0)}" fill="#fde047" stroke="#fefce8" stroke-width="0.6" />
      <path d="${star4(100, 77, 6.8, 1.8)}" fill="#f472b6" stroke="#fdf2f8" stroke-width="0.6" />
      <path d="${star4(94, 24, 5.2, 1.4)}" fill="#38bdf8" stroke="#f0f9ff" stroke-width="0.5" />
      <path d="${star4(26, 91, 5.0, 1.3)}" fill="#34d399" stroke="#ecfdf5" stroke-width="0.5" />
      <circle cx="13" cy="62" r="2.2" fill="#a78bfa" />
      <circle cx="107" cy="50" r="2.0" fill="#fbbf24" />
      <circle cx="76" cy="14" r="1.7" fill="#fda4af" />
      <circle cx="44" cy="102" r="1.8" fill="#7dd3fc" />
    </g>`,
  };
}
