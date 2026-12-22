import { nextId } from '../../helpers.js';

export default function renderHat() {
  const hg = nextId('santa_hat');
  const fg = nextId('santa_fur');
  const pg = nextId('santa_pom');
  return `<g class="pet-acc-hat">
    <defs>
      <linearGradient id="${hg}" x1="30" y1="6" x2="88" y2="40" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#f43f5e" />
        <stop offset="42%" stop-color="#dc2626" />
        <stop offset="100%" stop-color="#991b1b" />
      </linearGradient>
      <linearGradient id="${fg}" x1="60" y1="28" x2="60" y2="46" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#ffffff" />
        <stop offset="68%" stop-color="#f1f5f9" />
        <stop offset="100%" stop-color="#cbd5e1" />
      </linearGradient>
      <radialGradient id="${pg}" cx="35%" cy="32%" r="68%">
        <stop offset="0%" stop-color="#ffffff" />
        <stop offset="70%" stop-color="#f1f5f9" />
        <stop offset="100%" stop-color="#cbd5e1" />
      </radialGradient>
    </defs>
    <path d="M74 14 C88 16 97 22 99 30 C92 31 85 28 80 22 Z" fill="#7f1d1d" stroke="#7f1d1d" stroke-width="1.2" stroke-linejoin="round" />
    <path d="M27 38 C28 15 47 4 65 7 C79 9 91 17 97 29 L83 31 C78 24 73 20 69 20 C75 24 81 30 85 38 Z" fill="url(#${hg})" stroke="#7f1d1d" stroke-width="2" stroke-linejoin="round" />
    <path d="M58 17 C67 16 74 20 79 28" fill="none" stroke="#7f1d1d" stroke-width="2.2" stroke-linecap="round" opacity="0.45" />
    <path d="M62 22 C69 21 75 25 80 33" fill="none" stroke="#450a0a" stroke-width="1.2" stroke-linecap="round" opacity="0.28" />
    <path d="M35 30 C39 16 50 11 61 12" fill="none" stroke="#fda4af" stroke-width="3" stroke-linecap="round" opacity="0.5" />
    <path d="M40 21 C44 15 51 12 57 12.5" fill="none" stroke="#fff1f2" stroke-width="1.3" stroke-linecap="round" opacity="0.65" />
    <path d="M24 39 Q56 34 88 39 Q56 47 24 39 Z" fill="rgba(15,23,42,0.22)" />
    <path d="M23 39 C20 35 23 30 29 31 C33 27 40 28 44 30 C50 26 60 26 66 30 C72 28 79 28 83 31 C89 31 92 36 89 40 C89 44 82 46 77 44 C71 46 64 45 60 43 C54 46 46 46 41 43 C35 46 27 45 25 42 C22 41 22 40 23 39 Z" fill="url(#${fg})" stroke="#94a3b8" stroke-width="1.5" stroke-linejoin="round" />
    <path d="M31 33 Q40 31 48 32 M62 32 Q71 31 79 33" fill="none" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" opacity="0.92" />
    <path d="M37 40 Q40 42 43 40 M55 39 Q58 41 61 39 M71 40 Q74 42 77 40" fill="none" stroke="#cbd5e1" stroke-width="1.1" stroke-linecap="round" />
    <path d="M97 22 C101 21 105 24 104 28 C107 31 105 36 101 36 C99 39 94 39 92 36 C88 35 87 30 90 27 C90 23 94 21 97 22 Z" fill="url(#${pg})" stroke="#94a3b8" stroke-width="1.5" stroke-linejoin="round" />
    <circle cx="95" cy="27" r="2.2" fill="#ffffff" opacity="0.9" />
  </g>`;
}
