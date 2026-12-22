import { nextId } from '../../helpers.js';

export default function renderGlasses(cy = 68) {
  const sg = nextId('stgl_g');
  return `<g class="pet-acc-glasses">
    <defs>
      <linearGradient id="${sg}" x1="36" y1="${cy - 12}" x2="84" y2="${cy + 10}" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="rgba(254,240,138,0.88)" />
        <stop offset="52%" stop-color="rgba(250,204,21,0.72)" />
        <stop offset="100%" stop-color="rgba(245,158,11,0.78)" />
      </linearGradient>
    </defs>
    <path d="M46 ${cy - 12} l3.4 6.8 l7.5 1.1 l-5.4 5.3 l1.3 7.5 l-6.8 -3.6 l-6.8 3.6 l1.3 -7.5 l-5.4 -5.3 l7.5 -1.1 z" fill="url(#${sg})" stroke="#fef9c3" stroke-width="1.6" stroke-linejoin="round" />
    <path d="M74 ${cy - 12} l3.4 6.8 l7.5 1.1 l-5.4 5.3 l1.3 7.5 l-6.8 -3.6 l-6.8 3.6 l1.3 -7.5 l-5.4 -5.3 l7.5 -1.1 z" fill="url(#${sg})" stroke="#fef9c3" stroke-width="1.6" stroke-linejoin="round" />
    <line x1="56" y1="${cy - 3}" x2="64" y2="${cy - 3}" stroke="#fde047" stroke-width="2.2" stroke-linecap="round" />
    <circle cx="43" cy="${cy - 4}" r="1.5" fill="#fff" opacity="0.85" />
    <circle cx="71" cy="${cy - 4}" r="1.5" fill="#fff" opacity="0.85" />
  </g>`;
}
