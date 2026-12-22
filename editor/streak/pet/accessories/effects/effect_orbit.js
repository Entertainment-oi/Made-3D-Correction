import { nextId } from '../../helpers.js';
import { star4 } from '../effectHelpers.js';

export default function renderEffect(isStatic = false) {
  const orbPath = 'M12,67 A48,14 0 1,1 108,67 A48,14 0 1,1 12,67';
  const orbGrad = nextId('orb_mg');
  const satGrad = nextId('orb_sg');
  return {
    back: `<g class="pet-acc-effect pet-eff-orbit">
      <defs>
        <radialGradient id="${orbGrad}" cx="35%" cy="32%" r="68%">
          <stop offset="0%" stop-color="#f0f9ff" />
          <stop offset="50%" stop-color="#38bdf8" />
          <stop offset="100%" stop-color="#0369a1" />
        </radialGradient>
      </defs>
      <g transform="rotate(-13 60 67)">
        <path d="M12,67 A48,14 0 0,1 108,67" fill="none" stroke="#0284c7" stroke-width="4.2" stroke-linecap="round" opacity="0.24" />
        <path class="pet-aura-orbit-flow" d="M12,67 A48,14 0 0,1 108,67" fill="none" stroke="#38bdf8" stroke-width="2" stroke-dasharray="10 7" stroke-linecap="round" opacity="0.72" />
        <path d="M18,67 A42,10.5 0 0,1 102,67" fill="none" stroke="#bae6fd" stroke-width="1" stroke-dasharray="2 7" stroke-linecap="round" opacity="0.5" />
        ${
          isStatic
            ? `<circle cx="34" cy="55" r="3.4" fill="url(#${orbGrad})" stroke="#e0f2fe" stroke-width="0.9" opacity="0.88" />`
            : `<g><animateMotion dur="4.6s" repeatCount="indefinite" rotate="0" path="${orbPath}" /><animate attributeName="opacity" values="0.92;0.92;0;0" keyTimes="0;0.495;0.5;1" dur="4.6s" repeatCount="indefinite" /><circle r="6.4" fill="#38bdf8" opacity="0.28" /><circle r="4" fill="url(#${orbGrad})" stroke="#e0f2fe" stroke-width="0.9" /></g>`
        }
      </g>
    </g>`,
    front: `<g class="pet-acc-effect pet-eff-orbit">
      <defs>
        <radialGradient id="${satGrad}" cx="32%" cy="28%" r="70%">
          <stop offset="0%" stop-color="#ffffff" />
          <stop offset="46%" stop-color="#7dd3fc" />
          <stop offset="100%" stop-color="#6366f1" />
        </radialGradient>
      </defs>
      <g transform="rotate(-13 60 67)">
        <path d="M108,67 A48,14 0 0,1 12,67" fill="none" stroke="#38bdf8" stroke-width="4.8" stroke-linecap="round" opacity="0.24" />
        <path class="pet-aura-orbit-flow" d="M108,67 A48,14 0 0,1 12,67" fill="none" stroke="#bae6fd" stroke-width="2.2" stroke-dasharray="10 7" stroke-linecap="round" opacity="0.94" />
        ${
          isStatic
            ? `<g transform="translate(86 78)">
                <ellipse cx="0" cy="0" rx="8.8" ry="2.8" transform="rotate(-18)" fill="none" stroke="#e0f2fe" stroke-width="1.2" opacity="0.88" />
                <circle r="4.8" fill="url(#${satGrad})" stroke="#f0f9ff" stroke-width="1" />
                <circle cx="-1.5" cy="-1.6" r="1.4" fill="#ffffff" opacity="0.85" />
              </g>`
            : `<g><animateMotion dur="4.6s" repeatCount="indefinite" rotate="0" path="${orbPath}" /><animate attributeName="opacity" values="0;0;1;1" keyTimes="0;0.495;0.5;1" dur="4.6s" repeatCount="indefinite" /><circle r="8.2" fill="#7dd3fc" opacity="0.26" /><ellipse cx="0" cy="0" rx="8.8" ry="2.7" transform="rotate(-16)" fill="none" stroke="#e0f2fe" stroke-width="1.2" opacity="0.9" /><circle r="4.8" fill="url(#${satGrad})" stroke="#f0f9ff" stroke-width="1" /><circle cx="-1.5" cy="-1.6" r="1.3" fill="#ffffff" opacity="0.88" /></g>`
        }
      </g>
      <path d="${star4(22, 46, 3.8, 1.0)}" fill="#e0f2fe" opacity="0.9" />
      <path d="${star4(101, 44, 3.2, 0.85)}" fill="#a5b4fc" opacity="0.86" />
    </g>`,
  };
}
