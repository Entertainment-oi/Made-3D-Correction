import { nextId } from '../../helpers.js';

export default function renderHat() {
  const hg = nextId('halo_g');
  return `<g class="pet-acc-hat pet-halo-float">
    <defs>
      <linearGradient id="${hg}" x1="32" y1="14" x2="88" y2="14" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#f59e0b" />
        <stop offset="48%" stop-color="#fef08a" />
        <stop offset="100%" stop-color="#f59e0b" />
      </linearGradient>
    </defs>
    <ellipse cx="60" cy="14" rx="27" ry="8" fill="none" stroke="#fef08a" stroke-width="8" opacity="0.26" />
    <ellipse cx="60" cy="14" rx="25" ry="6.4" fill="none" stroke="#b45309" stroke-width="6.4" />
    <ellipse cx="60" cy="14" rx="25" ry="6.4" fill="none" stroke="url(#${hg})" stroke-width="4.2" />
    <ellipse cx="60" cy="13.4" rx="24.5" ry="5.6" fill="none" stroke="#fffef2" stroke-width="1.4" opacity="0.92" />
    <path d="M32 8 l1.3 -3.4 l1.3 3.4 l3.4 1.3 l-3.4 1.3 l-1.3 3.4 l-1.3 -3.4 l-3.4 -1.3 z" fill="#fffbeb" />
    <path d="M88 18 l1.1 -2.8 l1.1 2.8 l2.8 1.1 l-2.8 1.1 l-1.1 2.8 l-1.1 -2.8 l-2.8 -1.1 z" fill="#fde047" />
  </g>`;
}
