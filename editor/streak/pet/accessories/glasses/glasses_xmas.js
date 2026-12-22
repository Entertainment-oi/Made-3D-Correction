export default function renderGlasses(cy = 68) {
  return `<g class="pet-acc-glasses">
    <rect x="34" y="${cy - 9.5}" width="22" height="15" rx="5.5" fill="rgba(220,38,38,0.62)" stroke="#f8fafc" stroke-width="2.3" />
    <rect x="64" y="${cy - 9.5}" width="22" height="15" rx="5.5" fill="rgba(22,163,74,0.62)" stroke="#f8fafc" stroke-width="2.3" />
    <path d="M56 ${cy - 2} Q60 ${cy - 5} 64 ${cy - 2}" fill="none" stroke="#f8fafc" stroke-width="2.6" stroke-linecap="round" />
    <path d="M37 ${cy - 6} L44 ${cy + 2.5} M77 ${cy - 6} L71 ${cy + 2.5}" stroke="#fff" stroke-width="1.9" stroke-linecap="round" opacity="0.68" />
    <circle cx="34" cy="${cy - 9.5}" r="3.2" fill="#dc2626" stroke="#7f1d1d" stroke-width="1" />
    <circle cx="86" cy="${cy - 9.5}" r="3.2" fill="#16a34a" stroke="#14532d" stroke-width="1" />
    <circle cx="60" cy="${cy - 4}" r="2" fill="#fde047" stroke="#b45309" stroke-width="0.9" />
  </g>`;
}
