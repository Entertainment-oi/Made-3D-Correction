import { nextId } from '../../helpers.js';

export default function renderGlasses(cy = 68) {
  const hg = nextId('hrt_g');
  return `<g class="pet-acc-glasses">
    <defs>
      <linearGradient id="${hg}" x1="36" y1="${cy - 12}" x2="84" y2="${cy + 8}" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="rgba(253,164,175,0.88)" />
        <stop offset="52%" stop-color="rgba(244,63,94,0.72)" />
        <stop offset="100%" stop-color="rgba(190,18,60,0.76)" />
      </linearGradient>
    </defs>
    <path d="M47 ${cy + 8} C34 ${cy - 1} 34 ${cy - 12} 42 ${cy - 11} C45 ${cy - 11} 47 ${cy - 8} 47 ${cy - 6} C47 ${cy - 8} 49 ${cy - 11} 52 ${cy - 11} C60 ${cy - 12} 60 ${cy - 1} 47 ${cy + 8} Z" fill="url(#${hg})" stroke="#fff1f2" stroke-width="2" stroke-linejoin="round" />
    <path d="M73 ${cy + 8} C60 ${cy - 1} 60 ${cy - 12} 68 ${cy - 11} C71 ${cy - 11} 73 ${cy - 8} 73 ${cy - 6} C73 ${cy - 8} 75 ${cy - 11} 78 ${cy - 11} C86 ${cy - 12} 86 ${cy - 1} 73 ${cy + 8} Z" fill="url(#${hg})" stroke="#fff1f2" stroke-width="2" stroke-linejoin="round" />
    <path d="M57 ${cy - 3} Q60 ${cy - 6} 63 ${cy - 3}" fill="none" stroke="#fff1f2" stroke-width="2.2" stroke-linecap="round" />
    <circle cx="42" cy="${cy - 6}" r="1.8" fill="#fff" opacity="0.72" />
    <circle cx="68" cy="${cy - 6}" r="1.8" fill="#fff" opacity="0.72" />
  </g>`;
}
