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
  const clipId = `${uid}_sat_clip`;
  const ringGrad = `${uid}_sat_ring`;
  const orbitPathId = `${uid}_sat_orb`;
  return {
    faceY: 64,
    defs: `
      <radialGradient id="${g1}" cx="36%" cy="30%" r="72%">
        <stop offset="0%" stop-color="${c}" />
        <stop offset="48%" stop-color="${s}" />
        <stop offset="100%" stop-color="${p}" />
      </radialGradient>
      <linearGradient id="${ringGrad}" x1="10" y1="64" x2="110" y2="64" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="${p}" />
        <stop offset="30%" stop-color="${c}" />
        <stop offset="55%" stop-color="#fffef2" />
        <stop offset="78%" stop-color="${s}" />
        <stop offset="100%" stop-color="${p}" />
      </linearGradient>
      <clipPath id="${clipId}">
        <circle cx="60" cy="64" r="28" />
      </clipPath>
      <path id="${orbitPathId}" d="M12,64 A48,13 0 1,1 108,64 A48,13 0 1,1 12,64" fill="none" />
    `,
    body: `
      <g class="pet-saturn-group">
        <g class="pet-saturn-ring-rig">
          <g transform="rotate(-15 60 64)">
            <!-- Back half of Saturn rings (strictly behind planet sphere) -->
            <path d="M12 64 A48 13 0 0 1 108 64" fill="none" stroke="url(#${ringGrad})" stroke-width="7.5" stroke-linecap="round" opacity="0.52" />
            <path d="M19 64 A41 10.5 0 0 1 101 64" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" opacity="0.46" />
            ${isOff ? '' : `<path class="pet-aura-orbit-flow" d="M12 64 A48 13 0 0 1 108 64" fill="none" stroke="#fffef2" stroke-width="1.6" stroke-dasharray="6 14" stroke-linecap="round" opacity="0.6" />`}
          </g>
        </g>

        <!-- Planet sphere with clipped atmospheric cloud bands & rim light -->
        <circle cx="60" cy="64" r="28.5" fill="url(#${g1})" stroke="${c}" stroke-width="1.6" />
        <g clip-path="url(#${clipId})" opacity="${isOff ? '0.28' : '0.42'}">
          <ellipse cx="60" cy="49" rx="34" ry="5.5" transform="rotate(-12 60 49)" fill="${c}" />
          <ellipse cx="60" cy="61" rx="36" ry="4.5" transform="rotate(-12 60 61)" fill="${p}" opacity="0.55" />
          <ellipse cx="60" cy="75" rx="34" ry="6" transform="rotate(-12 60 75)" fill="${p}" opacity="0.72" />
          <ellipse cx="60" cy="85" rx="30" ry="5" transform="rotate(-12 60 85)" fill="${s}" opacity="0.5" />
        </g>
        <ellipse cx="48" cy="49" rx="9" ry="5" transform="rotate(-26 48 49)" fill="#fff" opacity="0.34" />
        <circle cx="60" cy="64" r="28.5" fill="none" stroke="#fff" stroke-opacity="0.18" stroke-width="1" />

        <!-- Front half of Saturn rings (smoothly arches across the front) -->
        <g class="pet-saturn-ring-rig">
          <g transform="rotate(-15 60 64)">
            <path d="M12 64 A48 13 0 0 0 108 64" fill="none" stroke="url(#${ringGrad})" stroke-width="8" stroke-linecap="round" opacity="0.92" />
            <path d="M18 64 A42 11 0 0 0 102 64" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" opacity="0.88" />
            <path d="M24 64 A36 8.5 0 0 0 96 64" fill="none" stroke="${p}" stroke-width="1.3" opacity="0.45" />
            ${
              disableMotion
                ? ''
                : `<path class="pet-aura-orbit-flow" d="M12 64 A48 13 0 0 0 108 64" fill="none" stroke="#fffef2" stroke-width="1.8" stroke-dasharray="8 16" stroke-linecap="round" opacity="0.78" />
                   <circle r="4" fill="#fffbeb" stroke="${p}" stroke-width="1.2">
                     <animateMotion dur="5.8s" repeatCount="indefinite" rotate="0">
                       <mpath href="#${orbitPathId}" />
                     </animateMotion>
                   </circle>
                   <circle r="2.2" fill="#fde047" opacity="0.92">
                     <animateMotion dur="8.4s" begin="-4.2s" repeatCount="indefinite" rotate="0">
                       <mpath href="#${orbitPathId}" />
                     </animateMotion>
                   </circle>`
            }
          </g>
        </g>
        ${
          isOff
            ? ''
            : `<path d="M22 26 L23.5 21 L25 26 L30 27.5 L25 29 L23.5 34 L22 29 L17 27.5 Z" fill="#fef08a" opacity="0.88" />
               <circle cx="96" cy="24" r="2.2" fill="#fff" opacity="0.82" />`
        }
      </g>
    `,
  };
}
