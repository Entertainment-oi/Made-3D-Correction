export default function renderEffect(isStatic = false) {
  const drawBulb = (cx, cy, color, cls, glow, angle = 0) => `
    <g transform="translate(${cx} ${cy}) rotate(${angle})">
      <circle class="pet-xmas-bulb ${cls}" cx="0" cy="4.2" r="7.5" fill="${glow}" opacity="0.28" />
      <rect x="-2.2" y="-2.2" width="4.4" height="3.2" rx="0.9" fill="#1e293b" stroke="#475569" stroke-width="0.6" />
      <path class="pet-xmas-bulb ${cls}" d="M-2.4 0.8 C-4.2 3.2 -4.0 7.4 0 8.6 C4.0 7.4 4.2 3.2 2.4 0.8 Z" fill="${color}" stroke="rgba(15,23,42,0.42)" stroke-width="0.7" stroke-linejoin="round" />
      <ellipse cx="-1.3" cy="3.6" rx="0.9" ry="1.8" transform="rotate(-14 -1.3 3.6)" fill="#ffffff" opacity="0.78" />
    </g>`;
  return {
    back: `<g class="pet-acc-effect pet-eff-xmas-lights">
      <path d="M6 39 Q60 9 114 39" fill="none" stroke="#14532d" stroke-width="3.2" stroke-linecap="round" />
      <path d="M6 39 Q60 9 114 39" fill="none" stroke="#22c55e" stroke-width="1.2" stroke-dasharray="4 5" stroke-linecap="round" opacity="0.7" />
      ${drawBulb(21, 31, '#ef4444', 'is-r', '#f87171', -18)}
      ${drawBulb(41, 23, '#fde047', 'is-y', '#fef08a', -8)}
      ${drawBulb(60, 21, '#22c55e', 'is-g', '#4ade80', 0)}
      ${drawBulb(79, 23, '#38bdf8', 'is-b', '#7dd3fc', 8)}
      ${drawBulb(99, 31, '#f472b6', 'is-r', '#f9a8d4', 18)}
    </g>`,
    front: `<g class="pet-acc-effect pet-eff-xmas-lights">
      <path d="M6 81 Q60 115 114 81" fill="none" stroke="#14532d" stroke-width="3.8" stroke-linecap="round" />
      <path d="M6 81 Q60 115 114 81" fill="none" stroke="#22c55e" stroke-width="1.4" stroke-dasharray="5 5" stroke-linecap="round" opacity="0.78" />
      <path d="M16 86 l-3 -3.5 M26 91 l-1.5 -4 M48 97 l-1 -4 M72 97 l1 -4 M94 91 l1.5 -4 M104 86 l3 -3.5" fill="none" stroke="#16a34a" stroke-width="1.6" stroke-linecap="round" />
      ${drawBulb(21, 89, '#fde047', 'is-y', '#fef08a', 14)}
      ${drawBulb(41, 96, '#38bdf8', 'is-b', '#7dd3fc', 6)}
      ${drawBulb(60, 99, '#ef4444', 'is-r', '#f87171', 0)}
      ${drawBulb(79, 96, '#22c55e', 'is-g', '#4ade80', -6)}
      ${drawBulb(99, 89, '#f472b6', 'is-y', '#f9a8d4', -14)}
    </g>`,
  };
}
