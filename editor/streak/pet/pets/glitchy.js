export default function renderPetBody({
  species,
  mood,
  uid,
  colorPalette,
  isStatic,
  isOff,
  disableMotion,
  hasColor,
  p,
  s,
  c,
  g1,
  g2,
}) {
  const dark = isOff ? '#373c46' : hasColor ? p : '#1e1b4b';
  const ghostA = isOff ? '#64748b' : '#22d3ee';
  const ghostB = isOff ? '#4b5563' : '#f43f5e';
  return {
    faceY: 66,
    defs: `
      <linearGradient id="${g1}" x1="20" y1="26" x2="96" y2="100" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="${s}" />
        <stop offset="56%" stop-color="${p}" />
        <stop offset="100%" stop-color="${dark}" />
      </linearGradient>
    `,
    body: `
      <g class="pet-glitch">
        <!-- Chromatic aberration ghost frames -->
        <rect x="20" y="31" width="66" height="62" rx="14" fill="none" stroke="${ghostA}" stroke-width="2" opacity="0.62" stroke-dasharray="12 5" />
        <rect x="34" y="37" width="66" height="62" rx="14" fill="none" stroke="${ghostB}" stroke-width="2" opacity="0.58" stroke-dasharray="8 6" />
        <!-- Floating detached voxel fragments -->
        <rect x="11" y="42" width="14" height="6" rx="2" fill="${ghostA}" stroke="${dark}" stroke-width="1" />
        <rect x="14" y="54" width="7" height="7" rx="2" fill="${c}" stroke="${dark}" stroke-width="1" />
        <rect x="94" y="66" width="16" height="6" rx="2" fill="${ghostB}" stroke="${dark}" stroke-width="1" />
        <rect x="97" y="46" width="8" height="8" rx="2" fill="${s}" stroke="${dark}" stroke-width="1" />
        <rect x="44" y="18" width="9" height="9" rx="2" fill="${ghostA}" stroke="${dark}" stroke-width="1" />
        <rect x="70" y="23" width="6" height="6" rx="1.5" fill="${c}" />
        <!-- Little hovering pixel feet -->
        <rect x="39" y="99" width="13" height="6" rx="3" fill="${ghostA}" stroke="${dark}" stroke-width="1.2" />
        <rect x="68" y="99" width="13" height="6" rx="3" fill="${ghostB}" stroke="${dark}" stroke-width="1.2" />
        <!-- Main cube shell -->
        <rect x="26" y="33" width="68" height="63" rx="15" fill="url(#${g1})" stroke="${dark}" stroke-width="1.9" />
        <!-- Subtle horizontal glitch slice bars -->
        <rect x="26" y="42" width="22" height="3.5" fill="${ghostA}" opacity="0.55" />
        <rect x="76" y="84" width="18" height="3.5" fill="${ghostB}" opacity="0.55" />
        <!-- Clean bright inner CRT screen behind face -->
        <rect x="34" y="47" width="52" height="37" rx="10" fill="${c}" stroke="${dark}" stroke-width="1.4" opacity="0.96" />
        <path d="M36 55 H84 M36 63 H84 M36 71 H84 M36 79 H84" stroke="${s}" stroke-opacity="0.14" stroke-width="1" />
        <path d="M40 51 H68" stroke="#fff" stroke-width="2.2" stroke-linecap="round" opacity="0.65" />
        <!-- Corner status indicator pixels -->
        <rect x="34" y="38" width="5" height="5" rx="1" fill="${ghostA}" />
        <rect x="42" y="38" width="5" height="5" rx="1" fill="${ghostB}" />
        <rect x="79" y="89" width="6" height="4" rx="1" fill="${c}" opacity="0.7" />
      </g>
    `,
  };
}
