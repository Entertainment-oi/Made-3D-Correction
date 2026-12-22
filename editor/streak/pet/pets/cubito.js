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
  const dark = isOff ? '#334155' : hasColor ? p : '#334155';
  const panel = isOff ? '#94a3b8' : hasColor ? c : '#f1f5f9';
  return {
    faceY: 72,
    defs: `
      <linearGradient id="${g1}" x1="24" y1="36" x2="96" y2="104" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="${s}" />
        <stop offset="55%" stop-color="${p}" />
        <stop offset="100%" stop-color="${dark}" />
      </linearGradient>
      <linearGradient id="${g2}" x1="60" y1="22" x2="60" y2="46" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="${c}" />
        <stop offset="100%" stop-color="${s}" />
      </linearGradient>
    `,
    body: `
      <line x1="60" y1="29" x2="60" y2="16" stroke="${s}" stroke-width="3.2" stroke-linecap="round" />
      <circle cx="60" cy="14" r="4.5" fill="${isOff ? '#64748b' : '#38bdf8'}" stroke="${dark}" stroke-width="1.3" />
      <circle cx="58.6" cy="12.6" r="1.4" fill="#fff" opacity="0.85" />
      <rect x="33" y="95" width="16" height="9" rx="4.5" fill="${dark}" stroke="${c}" stroke-width="1.2" />
      <rect x="71" y="95" width="16" height="9" rx="4.5" fill="${dark}" stroke="${c}" stroke-width="1.2" />
      <path d="M26 43 L38 28 Q41 25 46 25 H74 Q79 25 82 28 L94 43 Z" fill="url(#${g2})" stroke="${dark}" stroke-width="1.8" stroke-linejoin="round" />
      <path d="M38 35 H82" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity="0.45" />
      <rect x="24" y="41" width="72" height="58" rx="15" fill="url(#${g1})" stroke="${dark}" stroke-width="2" />
      <rect x="30" y="46" width="60" height="8" rx="4" fill="#fff" opacity="0.22" />
      <rect x="34" y="53" width="52" height="36" rx="12" fill="${panel}" opacity="0.92" stroke="${p}" stroke-width="1.4" />
      <line x1="34" y1="45" x2="34" y2="45" stroke="#fff" stroke-width="3" stroke-linecap="round" />
      <circle cx="31" cy="48" r="2.1" fill="${c}" opacity="0.88" />
      <circle cx="89" cy="48" r="2.1" fill="${c}" opacity="0.88" />
      <circle cx="31" cy="92" r="2.1" fill="${c}" opacity="0.72" />
      <circle cx="89" cy="92" r="2.1" fill="${c}" opacity="0.72" />
      <circle cx="20" cy="68" r="3.4" fill="${isOff ? '#64748b' : '#f43f5e'}" stroke="${dark}" stroke-width="1.1" />
      <circle cx="100" cy="68" r="3.4" fill="${isOff ? '#64748b' : '#34d399'}" stroke="${dark}" stroke-width="1.1" />
    `,
  };
}
