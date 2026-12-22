import { nextId } from '../../helpers.js';

export default function renderGlasses(cy = 68) {
  const gg = nextId('gal_g');
  return `<g class="pet-acc-glasses">
    <defs>
      <linearGradient id="${gg}" x1="32" y1="${cy - 10}" x2="88" y2="${cy + 8}" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="rgba(76,29,149,0.88)" />
        <stop offset="50%" stop-color="rgba(168,85,247,0.72)" />
        <stop offset="100%" stop-color="rgba(236,72,153,0.78)" />
      </linearGradient>
    </defs>
    <rect x="32" y="${cy - 9.5}" width="56" height="16" rx="8" fill="url(#${gg})" stroke="#f5d0fe" stroke-width="2.1" />
    <path d="M36 ${cy - 4} Q54 ${cy - 8} 76 ${cy - 3}" fill="none" stroke="rgba(255,255,255,0.48)" stroke-width="2" stroke-linecap="round" />
    <path d="M44 ${cy - 2} l1 -2.5 l1 2.5 l2.5 1 l-2.5 1 l-1 2.5 l-1 -2.5 l-2.5 -1 z" fill="#fde047" />
    <circle cx="62" cy="${cy - 3}" r="1.8" fill="#7dd3fc" />
    <circle cx="76" cy="${cy}" r="2" fill="#fff" />
    <circle cx="53" cy="${cy + 3}" r="1.2" fill="#f9a8d4" />
    <circle cx="69" cy="${cy + 2.5}" r="1.1" fill="#fde047" />
  </g>`;
}
