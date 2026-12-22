export default function renderGlasses(cy = 68) {
  return `<g class="pet-acc-glasses">
    <rect x="33" y="${cy - 8}" width="25" height="4" fill="#09090b" />
    <rect x="62" y="${cy - 8}" width="25" height="4" fill="#09090b" />
    <rect x="57" y="${cy - 7}" width="6" height="3.5" fill="#09090b" />
    <rect x="36" y="${cy - 4}" width="20" height="4" fill="#09090b" />
    <rect x="64" y="${cy - 4}" width="20" height="4" fill="#09090b" />
    <rect x="39" y="${cy}" width="14" height="4" fill="#09090b" />
    <rect x="67" y="${cy}" width="14" height="4" fill="#09090b" />
    <rect x="39" y="${cy - 6}" width="3.5" height="3" fill="#fff" />
    <rect x="43" y="${cy - 3}" width="3.5" height="3" fill="#94a3b8" />
    <rect x="67" y="${cy - 6}" width="3.5" height="3" fill="#fff" />
    <rect x="71" y="${cy - 3}" width="3.5" height="3" fill="#94a3b8" />
    <rect x="33" y="${cy - 8}" width="3" height="3" fill="#22d3ee" />
    <rect x="84" y="${cy - 8}" width="3" height="3" fill="#f472b6" />
  </g>`;
}
