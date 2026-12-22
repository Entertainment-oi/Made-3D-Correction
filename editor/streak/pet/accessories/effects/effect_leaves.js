import { nextId } from '../../helpers.js';

export default function renderEffect(isStatic = false) {
  const l1 = nextId('lef_g1');
  const l2 = nextId('lef_g2');
  const drawLeaf = (cx, cy, s, rot, gid, vein = '#dcfce7') => `
    <g transform="translate(${cx} ${cy}) rotate(${rot}) scale(${s})">
      <path d="M-11 0 C-7 -6 4 -7 11 0 C4 7 -7 6 -11 0 Z" fill="url(#${gid})" stroke="#14532d" stroke-width="0.85" stroke-linejoin="round" />
      <path d="M-13 0.2 L9.5 0 M-3.5 -0.1 L-0.5 -2.8 M-2.5 0.1 L0.5 2.7 M2.5 0 L4.8 -2.1 M3.5 0 L5.6 2.1" fill="none" stroke="${vein}" stroke-width="0.9" stroke-linecap="round" opacity="0.82" />
      <path d="M-6 -2.4 C-2.5 -4 2.5 -4 6 -1.9" fill="none" stroke="#ffffff" stroke-width="0.8" stroke-linecap="round" opacity="0.34" />
    </g>`;
  return {
    back: `<g class="pet-acc-effect pet-eff-sparks" opacity="0.88">
      <defs>
        <linearGradient id="${l1}" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#4ade80" />
          <stop offset="100%" stop-color="#15803d" />
        </linearGradient>
      </defs>
      ${drawLeaf(15, 59, 0.78, -28, l1, '#bbf7d0')}
      ${drawLeaf(104, 66, 0.72, 34, l1, '#bbf7d0')}
      <circle cx="80" cy="18" r="1.8" fill="#fef08a" opacity="0.82" />
      <circle cx="38" cy="20" r="1.6" fill="#bef264" opacity="0.78" />
    </g>`,
    front: `<g class="pet-acc-effect pet-eff-sparks">
      <defs>
        <linearGradient id="${l2}" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#bef264" />
          <stop offset="48%" stop-color="#4ade80" />
          <stop offset="100%" stop-color="#16a34a" />
        </linearGradient>
      </defs>
      ${drawLeaf(22, 33, 0.98, -36, l2)}
      ${drawLeaf(98, 37, 0.88, 26, l2)}
      ${drawLeaf(29, 89, 0.86, 18, l2)}
      ${drawLeaf(92, 85, 0.74, -22, l2)}
      <g transform="translate(88 22)">
        <circle cx="0" cy="-2.2" r="1.8" fill="#fef08a" />
        <circle cx="2.1" cy="-0.7" r="1.8" fill="#fef9c3" />
        <circle cx="1.3" cy="1.8" r="1.8" fill="#fef08a" />
        <circle cx="-1.3" cy="1.8" r="1.8" fill="#fef9c3" />
        <circle cx="-2.1" cy="-0.7" r="1.8" fill="#fef08a" />
        <circle cx="0" cy="0" r="1.3" fill="#f59e0b" />
      </g>
      <circle cx="106" cy="50" r="1.6" fill="#d9f99d" opacity="0.9" />
      <circle cx="18" cy="76" r="1.5" fill="#fde68a" opacity="0.88" />
    </g>`,
  };
}
