import { nextId } from '../../helpers.js';
import { snowflake } from '../effectHelpers.js';

export default function renderEffect(isStatic = false) {
  const xg = nextId('xsn_g');
  return {
    back: `<g class="pet-acc-effect pet-eff-xmas-snow" opacity="0.82">
      <defs>
        <radialGradient id="${xg}" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#ffffff" stop-opacity="0.72" />
          <stop offset="100%" stop-color="#bae6fd" stop-opacity="0" />
        </radialGradient>
      </defs>
      <circle class="pet-snow-flake" cx="44" cy="14" r="5" fill="url(#${xg})" />
      <circle class="pet-snow-flake" cx="44" cy="14" r="2.3" fill="#bae6fd" />
      <circle class="pet-snow-flake is-3" cx="78" cy="14" r="2.6" fill="#ffffff" />
      <circle class="pet-snow-flake is-2" cx="12" cy="54" r="2.5" fill="#ffffff" />
      <circle class="pet-snow-flake" cx="108" cy="54" r="2.3" fill="#bae6fd" />
      <g class="pet-snow-flake is-2" stroke="#bae6fd">${snowflake(60, 12, 4.6, 1.15)}</g>
    </g>`,
    front: `<g class="pet-acc-effect pet-eff-xmas-snow">
      <g class="pet-snow-flake" stroke="#f0f9ff">${snowflake(19, 25, 8.2, 1.65)}</g>
      <g class="pet-snow-flake is-2" stroke="#e0f2fe">${snowflake(100, 32, 7.0, 1.5)}</g>
      <g class="pet-snow-flake is-3" stroke="#bae6fd">${snowflake(23, 83, 6.4, 1.4)}</g>
      <g class="pet-snow-flake is-2" stroke="#ffffff">${snowflake(97, 81, 5.4, 1.3)}</g>
      <circle class="pet-snow-flake is-2" cx="84" cy="96" r="2.6" fill="#e0f2fe" />
      <circle class="pet-snow-flake is-3" cx="38" cy="98" r="2.1" fill="#ffffff" />
      <circle class="pet-snow-flake" cx="107" cy="68" r="1.9" fill="#f0f9ff" />
    </g>`,
  };
}
