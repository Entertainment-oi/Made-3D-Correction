import { nextId } from '../../helpers.js';
import { star4 } from '../effectHelpers.js';

export default function renderEffect(isStatic = false) {
  const vg = nextId('vtx_g');
  return {
    back: `<g class="pet-acc-effect pet-eff-vortex">
      <defs>
        <linearGradient id="${vg}" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#f472b6" />
          <stop offset="50%" stop-color="#a855f7" />
          <stop offset="100%" stop-color="#38bdf8" />
        </linearGradient>
      </defs>
      <circle cx="60" cy="64" r="49" fill="none" stroke="url(#${vg})" stroke-width="3.2" stroke-dasharray="22 10 8 10" stroke-linecap="round" opacity="0.82" />
      <circle cx="60" cy="64" r="42" fill="none" stroke="#38bdf8" stroke-width="2" stroke-dasharray="14 10" stroke-linecap="round" opacity="0.78" />
      <circle cx="60" cy="64" r="35.5" fill="none" stroke="#f472b6" stroke-width="1.3" stroke-dasharray="6 9" stroke-linecap="round" opacity="0.64" />
      <path d="M18 52 C26 24 62 12 88 26" fill="none" stroke="#e879f9" stroke-width="1.8" stroke-linecap="round" opacity="0.72" />
      <path d="M102 76 C94 104 58 116 32 102" fill="none" stroke="#7dd3fc" stroke-width="1.8" stroke-linecap="round" opacity="0.72" />
    </g>`,
    front: `<g class="pet-acc-effect pet-eff-orbit">
      <path class="pet-aura-orbit-flow is-rev" d="M106,75 A47,14.5 0 0,1 14,75" fill="none" stroke="#ec4899" stroke-width="4.2" stroke-linecap="round" opacity="0.24" />
      <path class="pet-aura-orbit-flow is-rev" d="M106,75 A47,14.5 0 0,1 14,75" fill="none" stroke="#f472b6" stroke-width="2.1" stroke-dasharray="12 7" stroke-linecap="round" opacity="0.9" />
      <path class="pet-aura-orbit-flow" d="M16,52 A44,12 0 0,1 104,52" fill="none" stroke="#7dd3fc" stroke-width="1.5" stroke-dasharray="8 8" stroke-linecap="round" opacity="0.72" />
      <path d="${star4(22, 38, 5.2, 1.4)}" fill="#38bdf8" stroke="#e0f2fe" stroke-width="0.5" />
      <path d="${star4(100, 56, 4.8, 1.3)}" fill="#f472b6" stroke="#fdf2f8" stroke-width="0.5" />
      <circle cx="88" cy="24" r="2.2" fill="#e879f9" />
      <circle cx="30" cy="96" r="2.1" fill="#7dd3fc" />
    </g>`,
  };
}
