import { nextId } from '../../helpers.js';
import { star4 } from '../effectHelpers.js';

export default function renderEffect(isStatic = false) {
  const h1 = nextId('hrt_g1');
  const h2 = nextId('hrt_g2');
  const drawHeart = (cx, cy, s, gid, rim = '#ffe4e6', glowCol = '#fb7185') => `
    <g transform="translate(${cx} ${cy}) scale(${s})">
      <path d="M0 7 C-8 1.5 -10 -4 -6.5 -7.5 C-3.8 -10 -1 -8.5 0 -6 C1 -8.5 3.8 -10 6.5 -7.5 C10 -4 8 1.5 0 7 Z" fill="${glowCol}" opacity="0.28" transform="scale(1.24)" />
      <path d="M0 7 C-8 1.5 -10 -4 -6.5 -7.5 C-3.8 -10 -1 -8.5 0 -6 C1 -8.5 3.8 -10 6.5 -7.5 C10 -4 8 1.5 0 7 Z" fill="url(#${gid})" stroke="${rim}" stroke-width="0.95" stroke-linejoin="round" />
      <ellipse cx="-3.8" cy="-4.6" rx="1.9" ry="1.15" transform="rotate(-32 -3.8 -4.6)" fill="#ffffff" opacity="0.72" />
    </g>`;
  return {
    back: `<g class="pet-acc-effect pet-eff-hearts" opacity="0.88">
      <defs>
        <linearGradient id="${h1}" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#f9a8d4" />
          <stop offset="52%" stop-color="#ec4899" />
          <stop offset="100%" stop-color="#be185d" />
        </linearGradient>
      </defs>
      ${drawHeart(15, 68, 0.72, h1, '#fbcfe8', '#ec4899')}
      ${drawHeart(105, 64, 0.62, h1, '#fbcfe8', '#f472b6')}
      <circle cx="42" cy="18" r="1.7" fill="#fbcfe8" opacity="0.86" />
      <circle cx="78" cy="15" r="1.5" fill="#fda4af" opacity="0.82" />
    </g>`,
    front: `<g class="pet-acc-effect pet-eff-hearts">
      <defs>
        <linearGradient id="${h2}" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#fecdd3" />
          <stop offset="48%" stop-color="#fb7185" />
          <stop offset="100%" stop-color="#e11d48" />
        </linearGradient>
      </defs>
      ${drawHeart(22, 34, 1.05, h2)}
      ${drawHeart(96, 28, 0.88, h2)}
      ${drawHeart(93, 84, 0.82, h2)}
      ${drawHeart(28, 91, 0.68, h2, '#fbcfe8', '#f472b6')}
      <path d="${star4(83, 19, 3.6, 1.0)}" fill="#ffe4e6" opacity="0.92" />
      <path d="${star4(13, 48, 3.1, 0.9)}" fill="#fbcfe8" opacity="0.88" />
      <circle cx="104" cy="48" r="1.5" fill="#fda4af" />
    </g>`,
  };
}
