export default function renderGlasses(cy = 68) {
  return `<g class="pet-acc-glasses">
    <path d="M35 ${cy - 8} H85 V${cy + 6} H67 Q60 ${cy + 1} 53 ${cy + 6} H35 Z" fill="#f8fafc" stroke="#1e293b" stroke-width="1.9" stroke-linejoin="round" />
    <path d="M35 ${cy - 8} H43 V${cy - 4} H35 Z M77 ${cy - 8} H85 V${cy - 4} H77 Z" fill="#e2e8f0" opacity="0.8" />
    <rect x="38.5" y="${cy - 5}" width="18" height="8" rx="1.6" fill="rgba(239,68,68,0.88)" stroke="#7f1d1d" stroke-width="1" />
    <rect x="63.5" y="${cy - 5}" width="18" height="8" rx="1.6" fill="rgba(6,182,212,0.88)" stroke="#155e75" stroke-width="1" />
    <path d="M41 ${cy - 3.5} L45 ${cy + 1.5} M66 ${cy - 3.5} L70 ${cy + 1.5}" stroke="#fff" stroke-width="1.5" stroke-linecap="round" opacity="0.65" />
  </g>`;
}
