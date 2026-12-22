import { nextId } from '../../helpers.js';

export default function renderEffect(isStatic = false) {
  const b1 = nextId('bub_g1');
  const b2 = nextId('bub_g2');
  const drawBubble = (cx, cy, r, gid, sw = 1.35) => `
    <g>
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${gid})" stroke="rgba(186,230,253,0.92)" stroke-width="${sw}" />
      <path d="M${(cx - r * 0.62).toFixed(1)} ${(cy - r * 0.16).toFixed(1)} A${(r * 0.64).toFixed(1)} ${(r * 0.64).toFixed(1)} 0 0 1 ${(cx - r * 0.12).toFixed(1)} ${(cy - r * 0.62).toFixed(1)}" fill="none" stroke="#ffffff" stroke-width="${Math.max(1, r * 0.18).toFixed(2)}" stroke-linecap="round" opacity="0.88" />
      <circle cx="${(cx - r * 0.34).toFixed(1)}" cy="${(cy - r * 0.36).toFixed(1)}" r="${Math.max(0.8, r * 0.14).toFixed(2)}" fill="#ffffff" opacity="0.92" />
      <path d="M${(cx + r * 0.14).toFixed(1)} ${(cy + r * 0.64).toFixed(1)} A${(r * 0.66).toFixed(1)} ${(r * 0.66).toFixed(1)} 0 0 0 ${(cx + r * 0.62).toFixed(1)} ${(cy + r * 0.14).toFixed(1)}" fill="none" stroke="#f0abfc" stroke-width="${Math.max(0.7, r * 0.12).toFixed(2)}" stroke-linecap="round" opacity="0.65" />
    </g>`;
  return {
    back: `<g class="pet-acc-effect pet-eff-sparks" opacity="0.86">
      <defs>
        <radialGradient id="${b1}" cx="32%" cy="28%" r="72%">
          <stop offset="0%" stop-color="#f0f9ff" stop-opacity="0.58" />
          <stop offset="52%" stop-color="#38bdf8" stop-opacity="0.16" />
          <stop offset="82%" stop-color="#a78bfa" stop-opacity="0.22" />
          <stop offset="100%" stop-color="#67e8f9" stop-opacity="0.46" />
        </radialGradient>
      </defs>
      ${drawBubble(14, 62, 5.4, b1, 1.2)}
      ${drawBubble(105, 56, 4.4, b1, 1.15)}
      ${drawBubble(76, 16, 3.6, b1, 1.05)}
      ${drawBubble(42, 19, 2.8, b1, 0.95)}
    </g>`,
    front: `<g class="pet-acc-effect pet-eff-sparks">
      <defs>
        <radialGradient id="${b2}" cx="30%" cy="26%" r="74%">
          <stop offset="0%" stop-color="#ffffff" stop-opacity="0.68" />
          <stop offset="44%" stop-color="#7dd3fc" stop-opacity="0.16" />
          <stop offset="78%" stop-color="#e879f9" stop-opacity="0.22" />
          <stop offset="100%" stop-color="#bae6fd" stop-opacity="0.58" />
        </radialGradient>
      </defs>
      ${drawBubble(20, 34, 7.6, b2, 1.45)}
      ${drawBubble(98, 30, 5.8, b2, 1.35)}
      ${drawBubble(94, 83, 8.2, b2, 1.5)}
      ${drawBubble(27, 89, 5.1, b2, 1.25)}
      ${drawBubble(108, 70, 2.9, b2, 1)}
      <circle cx="31" cy="21" r="1.4" fill="#e0f2fe" opacity="0.92" />
      <circle cx="81" cy="95" r="1.5" fill="#f5d0fe" opacity="0.88" />
    </g>`,
  };
}
