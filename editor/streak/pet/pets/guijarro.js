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
  const dark = isOff ? '#374151' : hasColor ? p : '#44403c';
  const moss = isOff ? '#64748b' : '#4ade80';
  const mossDark = isOff ? '#475569' : '#15803d';
  return {
    faceY: 73,
    defs: `
      <linearGradient id="${g1}" x1="28" y1="34" x2="92" y2="104" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="${c}" />
        <stop offset="48%" stop-color="${s}" />
        <stop offset="100%" stop-color="${p}" />
      </linearGradient>
    `,
    body: `
      <ellipse cx="42" cy="102" rx="8.5" ry="4.5" fill="${dark}" />
      <ellipse cx="78" cy="102" rx="8.5" ry="4.5" fill="${dark}" />
      <path d="M22 79 C21 51 39 36 60 36 C81 36 99 51 98 79 C97 96 84 103 60 103 C36 103 23 96 22 79 Z" fill="url(#${g1})" stroke="${dark}" stroke-width="2" />
      <path d="M27 65 C30 46 44 37 60 37 C72 37 82 42 88 51 C76 47 64 46 52 50 C40 54 32 59 27 65 Z" fill="#fff" opacity="0.26" />
      <path d="M28 54 C33 43 44 38 56 38 C53 45 45 50 37 52 C33 53 30 53 28 54 Z" fill="${moss}" stroke="${mossDark}" stroke-width="1.2" opacity="0.92" />
      <circle cx="82" cy="83" r="3.4" fill="${dark}" opacity="0.24" />
      <circle cx="76" cy="91" r="2" fill="${dark}" opacity="0.22" />
      <circle cx="36" cy="88" r="2.6" fill="${dark}" opacity="0.22" />
      <g transform="translate(60, 32)">
        <path d="M0 6 V-4" stroke="${mossDark}" stroke-width="2.4" stroke-linecap="round" />
        <ellipse cx="-8" cy="2" rx="7.5" ry="4" transform="rotate(-22 -8 2)" fill="${moss}" stroke="${mossDark}" stroke-width="1.2" />
        <ellipse cx="8" cy="1" rx="7" ry="3.8" transform="rotate(20 8 1)" fill="${isOff ? '#94a3b8' : '#86efac'}" stroke="${mossDark}" stroke-width="1.2" />
        <circle cx="-3.5" cy="-6" r="3.2" fill="${isOff ? '#cbd5e1' : '#f9a8d4'}" />
        <circle cx="3.5" cy="-6" r="3.2" fill="${isOff ? '#cbd5e1' : '#f9a8d4'}" />
        <circle cx="0" cy="-9.5" r="3.2" fill="${isOff ? '#e2e8f0' : '#fbcfe8'}" />
        <circle cx="0" cy="-5.8" r="2.4" fill="${isOff ? '#94a3b8' : '#fde047'}" />
      </g>
    `,
  };
}
