import { nextId } from './helpers.js';

export function renderAccessoryHat(hatId) {
  switch (hatId) {
    case 'hat_cap': {
      const cg = nextId('cap_g');
      const bg = nextId('cap_brim');
      return `<g class="pet-acc-hat">
        <defs>
          <linearGradient id="${cg}" x1="30" y1="20" x2="88" y2="44" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#818cf8" />
            <stop offset="48%" stop-color="#4f6cb5" />
            <stop offset="100%" stop-color="#2e4480" />
          </linearGradient>
          <linearGradient id="${bg}" x1="60" y1="40" x2="100" y2="48" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#3b5394" />
            <stop offset="100%" stop-color="#1e2d5c" />
          </linearGradient>
        </defs>
        <path d="M29 43 Q60 36 90 43 Q60 49 29 43 Z" fill="rgba(15,23,42,0.22)" />
        <path d="M31 42 C32 20 88 20 89 42 Z" fill="url(#${cg})" stroke="#18233d" stroke-width="1.9" stroke-linejoin="round" />
        <path d="M60 22 C50 25 44 33 44 41 M60 22 C70 25 76 33 76 41" fill="none" stroke="#18233d" stroke-opacity="0.28" stroke-width="1.3" />
        <path d="M34 38 Q60 33 86 38" fill="none" stroke="#c7d2f2" stroke-opacity="0.45" stroke-width="1.2" stroke-dasharray="3 3" />
        <path d="M37 31 C42 24 50 22 57 23" fill="none" stroke="#e0e7ff" stroke-width="2.4" stroke-linecap="round" opacity="0.52" />
        <rect x="52" y="29" width="16" height="8" rx="3.5" fill="#fbbf24" stroke="#78350f" stroke-width="1.1" />
        <path d="M56 33 L60 30 L64 33 L60 35.5 Z" fill="#fef3c7" opacity="0.9" />
        <path d="M58 41 C72 39 91 40 99 44 C97 49 82 51 56 46 Z" fill="url(#${bg})" stroke="#18233d" stroke-width="1.7" stroke-linejoin="round" />
        <path d="M66 43 Q82 43 93 45" fill="none" stroke="#93c5fd" stroke-width="1.2" stroke-linecap="round" opacity="0.45" />
        <circle cx="60" cy="22" r="3.4" fill="#c7d2f2" stroke="#18233d" stroke-width="1.4" />
      </g>`;
    }
    case 'hat_leaf': {
      const l1 = nextId('leaf_a');
      const l2 = nextId('leaf_b');
      return `<g class="pet-acc-hat">
        <defs>
          <linearGradient id="${l1}" x1="36" y1="12" x2="60" y2="30" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#86efac" />
            <stop offset="55%" stop-color="#22c55e" />
            <stop offset="100%" stop-color="#15803d" />
          </linearGradient>
          <linearGradient id="${l2}" x1="60" y1="16" x2="84" y2="32" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#bbf7d0" />
            <stop offset="55%" stop-color="#4ade80" />
            <stop offset="100%" stop-color="#16a34a" />
          </linearGradient>
        </defs>
        <ellipse cx="60" cy="36" rx="8" ry="2.6" fill="rgba(20,83,45,0.28)" />
        <path d="M60 36 Q59 27 60 20" fill="none" stroke="#14532d" stroke-width="3.6" stroke-linecap="round" />
        <path d="M60 22 C46 7 32 16 42 26 C49 32 57 29 60 22 Z" fill="url(#${l1})" stroke="#14532d" stroke-width="1.6" stroke-linejoin="round" />
        <path d="M58 22 Q48 18 41 21" fill="none" stroke="#dcfce7" stroke-width="1.2" stroke-linecap="round" opacity="0.82" />
        <path d="M60 24 C73 10 88 18 78 27 C72 33 63 30 60 24 Z" fill="url(#${l2})" stroke="#14532d" stroke-width="1.6" stroke-linejoin="round" />
        <path d="M62 24 Q72 19 79 22" fill="none" stroke="#f0fdf4" stroke-width="1.2" stroke-linecap="round" opacity="0.85" />
        <circle cx="48" cy="18" r="2.1" fill="#e0f2fe" stroke="#38bdf8" stroke-width="0.8" opacity="0.92" />
        <circle cx="47.3" cy="17.3" r="0.8" fill="#ffffff" />
      </g>`;
    }
    case 'hat_beanie': {
      const bg = nextId('bean_g');
      const cg = nextId('bean_cuff');
      const pg = nextId('bean_pom');
      return `<g class="pet-acc-hat">
        <defs>
          <linearGradient id="${bg}" x1="28" y1="16" x2="90" y2="42" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#fdba74" />
            <stop offset="48%" stop-color="#f97316" />
            <stop offset="100%" stop-color="#c2410c" />
          </linearGradient>
          <linearGradient id="${cg}" x1="26" y1="34" x2="94" y2="48" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#fed7aa" />
            <stop offset="46%" stop-color="#fb923c" />
            <stop offset="100%" stop-color="#ea580c" />
          </linearGradient>
          <radialGradient id="${pg}" cx="35%" cy="32%" r="70%">
            <stop offset="0%" stop-color="#fff7ed" />
            <stop offset="72%" stop-color="#fed7aa" />
            <stop offset="100%" stop-color="#fb923c" />
          </radialGradient>
        </defs>
        <path d="M26 42 Q60 36 94 42 Q60 49 26 42 Z" fill="rgba(15,23,42,0.2)" />
        <path d="M30 41 C30 16 90 16 90 41 Z" fill="url(#${bg})" stroke="#7c2d12" stroke-width="1.9" stroke-linejoin="round" />
        <path d="M44 25 V37 M54 22 V37 M66 22 V37 M76 25 V37" stroke="#7c2d12" stroke-opacity="0.24" stroke-width="1.4" stroke-linecap="round" />
        <path d="M37 31 C40 24 47 21 54 21" fill="none" stroke="#ffedd5" stroke-width="2.4" stroke-linecap="round" opacity="0.5" />
        <rect x="26" y="34" width="68" height="11.5" rx="5.7" fill="url(#${cg})" stroke="#7c2d12" stroke-width="1.8" />
        <path d="M36 36.5 V43 M46 36.5 V43 M56 36.5 V43 M66 36.5 V43 M76 36.5 V43 M84 36.5 V43" stroke="#9a3412" stroke-opacity="0.32" stroke-width="1.3" stroke-linecap="round" />
        <path d="M33 36.5 H68" stroke="#fff7ed" stroke-width="1.6" stroke-linecap="round" opacity="0.52" />
        <path d="M60 9 C64 9 67 12 66 15 C69 18 67 22 63 22 C61 24 58 24 56 22 C52 22 51 18 54 15 C53 12 56 9 60 9 Z" fill="url(#${pg})" stroke="#7c2d12" stroke-width="1.5" stroke-linejoin="round" />
        <circle cx="58" cy="14" r="2" fill="#fff" opacity="0.88" />
      </g>`;
    }
    case 'hat_beret': {
      const bg = nextId('beret_g');
      return `<g class="pet-acc-hat">
        <defs>
          <radialGradient id="${bg}" cx="36%" cy="28%" r="74%">
            <stop offset="0%" stop-color="#fb7185" />
            <stop offset="48%" stop-color="#e11d48" />
            <stop offset="100%" stop-color="#881337" />
          </radialGradient>
        </defs>
        <path d="M34 40 Q58 34 80 39 Q56 46 34 40 Z" fill="rgba(15,23,42,0.2)" />
        <path d="M32 39 C36 33 76 28 80 34 L79 39 Q56 44 33 42 Z" fill="#4c0519" stroke="#310310" stroke-width="1.2" stroke-linejoin="round" />
        <path d="M51 20 Q53 12 57 17" stroke="#4c0519" stroke-width="3.2" stroke-linecap="round" fill="none" />
        <ellipse cx="56" cy="30" rx="30" ry="12.5" transform="rotate(-11 56 30)" fill="url(#${bg})" stroke="#4c0519" stroke-width="1.9" />
        <path d="M34 27 C40 19 52 17 65 19" fill="none" stroke="#fecdd3" stroke-width="2.6" stroke-linecap="round" opacity="0.56" />
        <ellipse cx="44" cy="24" rx="7" ry="2.8" transform="rotate(-16 44 24)" fill="#fff1f2" opacity="0.38" />
      </g>`;
    }
    case 'hat_frog': {
      const fg = nextId('frg_hat');
      return `<g class="pet-acc-hat">
        <defs>
          <linearGradient id="${fg}" x1="28" y1="16" x2="92" y2="44" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#86efac" />
            <stop offset="48%" stop-color="#22c55e" />
            <stop offset="100%" stop-color="#15803d" />
          </linearGradient>
        </defs>
        <path d="M27 41 Q60 36 93 41 Q60 48 27 41 Z" fill="rgba(15,23,42,0.22)" />
        <circle cx="42" cy="24" r="9.5" fill="url(#${fg})" stroke="#14532d" stroke-width="1.8" />
        <circle cx="42" cy="24" r="5.6" fill="#fff" stroke="#14532d" stroke-width="1" />
        <circle cx="42.5" cy="24" r="3" fill="#0f172a" />
        <circle cx="41" cy="22.4" r="1.2" fill="#fff" />
        <circle cx="78" cy="24" r="9.5" fill="url(#${fg})" stroke="#14532d" stroke-width="1.8" />
        <circle cx="78" cy="24" r="5.6" fill="#fff" stroke="#14532d" stroke-width="1" />
        <circle cx="77.5" cy="24" r="3" fill="#0f172a" />
        <circle cx="76" cy="22.4" r="1.2" fill="#fff" />
        <path d="M26 42 C26 26 94 26 94 42 Q60 46 26 42 Z" fill="url(#${fg})" stroke="#14532d" stroke-width="1.9" stroke-linejoin="round" />
        <ellipse cx="40" cy="37" rx="4.5" ry="2.4" fill="#fb7185" opacity="0.58" />
        <ellipse cx="80" cy="37" rx="4.5" ry="2.4" fill="#fb7185" opacity="0.58" />
        <path d="M55 37 Q60 40 65 37" fill="none" stroke="#14532d" stroke-width="1.4" stroke-linecap="round" />
        <ellipse cx="60" cy="31" rx="8" ry="2.6" fill="#dcfce7" opacity="0.48" />
      </g>`;
    }
    case 'hat_cat_ears': {
      const eg = nextId('cear_g');
      return `<g class="pet-acc-hat">
        <defs>
          <linearGradient id="${eg}" x1="26" y1="12" x2="94" y2="42" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#f9a8d4" />
            <stop offset="52%" stop-color="#ec4899" />
            <stop offset="100%" stop-color="#9d174d" />
          </linearGradient>
        </defs>
        <path d="M31 39 Q60 28 89 39" fill="none" stroke="#831843" stroke-width="4.6" stroke-linecap="round" />
        <path d="M31 38 Q60 27 89 38" fill="none" stroke="#f9a8d4" stroke-width="1.8" stroke-linecap="round" />
        <path d="M29 41 C24 30 22 17 26 13 C33 14 44 25 51 34 Z" fill="url(#${eg})" stroke="#831843" stroke-width="1.8" stroke-linejoin="round" />
        <path d="M32 36 C30 29 29 22 31 20 C35 22 41 28 45 33 Z" fill="#fce7f3" />
        <path d="M33 34 Q36 30 35 26" fill="none" stroke="#f472b6" stroke-width="1.4" stroke-linecap="round" opacity="0.7" />
        <path d="M91 41 C96 30 98 17 94 13 C87 14 76 25 69 34 Z" fill="url(#${eg})" stroke="#831843" stroke-width="1.8" stroke-linejoin="round" />
        <path d="M88 36 C90 29 91 22 89 20 C85 22 79 28 75 33 Z" fill="#fce7f3" />
        <path d="M87 34 Q84 30 85 26" fill="none" stroke="#f472b6" stroke-width="1.4" stroke-linecap="round" opacity="0.7" />
        <circle cx="48" cy="31" r="2.2" fill="#fde047" stroke="#b45309" stroke-width="0.9" />
        <circle cx="72" cy="31" r="2.2" fill="#fde047" stroke="#b45309" stroke-width="0.9" />
      </g>`;
    }
    case 'hat_wizard': {
      const wg = nextId('wiz_g');
      const bg = nextId('wiz_brim');
      return `<g class="pet-acc-hat">
        <defs>
          <linearGradient id="${wg}" x1="36" y1="2" x2="88" y2="40" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#c084fc" />
            <stop offset="46%" stop-color="#7c3aed" />
            <stop offset="100%" stop-color="#3b0764" />
          </linearGradient>
          <linearGradient id="${bg}" x1="20" y1="34" x2="100" y2="46" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#6d28d9" />
            <stop offset="50%" stop-color="#5b21b6" />
            <stop offset="100%" stop-color="#2e1065" />
          </linearGradient>
        </defs>
        <ellipse cx="60" cy="40" rx="37" ry="9" fill="rgba(15,23,42,0.26)" />
        <ellipse cx="60" cy="39" rx="36" ry="8.5" fill="url(#${bg})" stroke="#2e1065" stroke-width="1.9" />
        <path d="M35 38 C39 20 49 10 66 2 C63 10 74 16 78 24 C81 30 82 35 85 38 Z" fill="url(#${wg})" stroke="#2e1065" stroke-width="1.9" stroke-linejoin="round" />
        <path d="M38 33 Q60 28 82 33 L84 37 Q60 32 36 37 Z" fill="#f59e0b" stroke="#78350f" stroke-width="1.2" stroke-linejoin="round" />
        <rect x="55" y="29" width="10" height="7" rx="2" fill="#fef08a" stroke="#78350f" stroke-width="1.2" />
        <path d="M56 17 l1.6 -4 l1.6 4 l4 1.6 l-4 1.6 l-1.6 4 l-1.6 -4 l-4 -1.6 z" fill="#fde047" />
        <circle cx="48" cy="24" r="1.9" fill="#fef08a" opacity="0.9" />
        <circle cx="68" cy="11" r="1.7" fill="#e9d5ff" opacity="0.92" />
        <path d="M41 30 C44 21 50 15 57 10" fill="none" stroke="#e9d5ff" stroke-width="2" stroke-linecap="round" opacity="0.45" />
      </g>`;
    }
    case 'hat_viking': {
      const vg = nextId('vik_g');
      const hg = nextId('vik_horn');
      return `<g class="pet-acc-hat">
        <defs>
          <linearGradient id="${vg}" x1="28" y1="18" x2="92" y2="44" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#e2e8f0" />
            <stop offset="48%" stop-color="#94a3b8" />
            <stop offset="100%" stop-color="#475569" />
          </linearGradient>
          <linearGradient id="${hg}" x1="10" y1="10" x2="36" y2="36" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#fffbeb" />
            <stop offset="65%" stop-color="#fde68a" />
            <stop offset="100%" stop-color="#d97706" />
          </linearGradient>
        </defs>
        <path d="M31 35 C16 32 10 20 18 8 C20 19 25 26 36 27 Z" fill="url(#${hg})" stroke="#78350f" stroke-width="1.6" stroke-linejoin="round" />
        <path d="M89 35 C104 32 110 20 102 8 C100 19 95 26 84 27 Z" fill="url(#${hg})" stroke="#78350f" stroke-width="1.6" stroke-linejoin="round" />
        <path d="M29 40 C29 19 91 19 91 40 Z" fill="url(#${vg})" stroke="#1e293b" stroke-width="1.9" stroke-linejoin="round" />
        <rect x="57" y="21" width="6" height="19" rx="2.5" fill="#fbbf24" stroke="#78350f" stroke-width="1.2" />
        <rect x="27" y="36" width="66" height="6.5" rx="3.2" fill="#f59e0b" stroke="#78350f" stroke-width="1.5" />
        <circle cx="35" cy="39.2" r="1.4" fill="#fef3c7" />
        <circle cx="46" cy="39.2" r="1.4" fill="#fef3c7" />
        <circle cx="74" cy="39.2" r="1.4" fill="#fef3c7" />
        <circle cx="85" cy="39.2" r="1.4" fill="#fef3c7" />
        <ellipse cx="45" cy="27" rx="8" ry="2.8" transform="rotate(-18 45 27)" fill="#fff" opacity="0.45" />
      </g>`;
    }
    case 'hat_stars_band': {
      const sg = nextId('sband_g');
      return `<g class="pet-acc-hat">
        <defs>
          <linearGradient id="${sg}" x1="28" y1="36" x2="92" y2="26" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#38bdf8" />
            <stop offset="50%" stop-color="#a855f7" />
            <stop offset="100%" stop-color="#f472b6" />
          </linearGradient>
        </defs>
        <path d="M30 39 Q60 22 90 39" fill="none" stroke="#1e1b4b" stroke-width="6.4" stroke-linecap="round" />
        <path d="M30 39 Q60 22 90 39" fill="none" stroke="url(#${sg})" stroke-width="3.6" stroke-linecap="round" />
        <line x1="42" y1="29" x2="36" y2="16" stroke="#bae6fd" stroke-width="2" stroke-linecap="round" />
        <line x1="78" y1="29" x2="84" y2="16" stroke="#f5d0fe" stroke-width="2" stroke-linecap="round" />
        <path d="M35 8 l2.4 5.5 l5.8 0.8 l-4.2 4 l1 5.8 l-5 -2.7 l-5 2.7 l1 -5.8 l-4.2 -4 l5.8 -0.8 z" fill="#fde047" stroke="#b45309" stroke-width="1.1" stroke-linejoin="round" />
        <path d="M85 8 l2.4 5.5 l5.8 0.8 l-4.2 4 l1 5.8 l-5 -2.7 l-5 2.7 l1 -5.8 l-4.2 -4 l5.8 -0.8 z" fill="#7dd3fc" stroke="#0369a1" stroke-width="1.1" stroke-linejoin="round" />
        <path d="M60 18 l1.8 -4.4 l1.8 4.4 l4.4 1.8 l-4.4 1.8 l-1.8 4.4 l-1.8 -4.4 l-4.4 -1.8 z" fill="#fff" stroke="#a855f7" stroke-width="1" />
      </g>`;
    }
    case 'hat_astro': {
      const ag = nextId('astro_g');
      return `<g class="pet-acc-hat">
        <defs>
          <radialGradient id="${ag}" cx="34%" cy="28%" r="72%">
            <stop offset="0%" stop-color="rgba(255,255,255,0.42)" />
            <stop offset="48%" stop-color="rgba(125,211,252,0.14)" />
            <stop offset="100%" stop-color="rgba(14,165,233,0.28)" />
          </radialGradient>
        </defs>
        <circle cx="60" cy="64" r="46.5" fill="url(#${ag})" stroke="#e0f2fe" stroke-width="2.6" opacity="0.92" />
        <circle cx="60" cy="64" r="48.5" fill="none" stroke="#38bdf8" stroke-width="1.4" opacity="0.62" />
        <path d="M27 43 Q39 23 63 22" fill="none" stroke="rgba(255,255,255,0.72)" stroke-width="3.6" stroke-linecap="round" />
        <circle cx="24" cy="50" r="2.6" fill="#fff" opacity="0.68" />
        <path d="M31 99 Q60 109 89 99 Q91 106 85 109 Q60 117 35 109 Q29 106 31 99 Z" fill="#e2e8f0" stroke="#334155" stroke-width="1.6" stroke-linejoin="round" />
        <rect x="47" y="102" width="26" height="5" rx="2.5" fill="#f97316" stroke="#7c2d12" stroke-width="1" />
      </g>`;
    }
    case 'hat_halo': {
      const hg = nextId('halo_g');
      return `<g class="pet-acc-hat pet-halo-float">
        <defs>
          <linearGradient id="${hg}" x1="32" y1="14" x2="88" y2="14" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#f59e0b" />
            <stop offset="48%" stop-color="#fef08a" />
            <stop offset="100%" stop-color="#f59e0b" />
          </linearGradient>
        </defs>
        <ellipse cx="60" cy="14" rx="27" ry="8" fill="none" stroke="#fef08a" stroke-width="8" opacity="0.26" />
        <ellipse cx="60" cy="14" rx="25" ry="6.4" fill="none" stroke="#b45309" stroke-width="6.4" />
        <ellipse cx="60" cy="14" rx="25" ry="6.4" fill="none" stroke="url(#${hg})" stroke-width="4.2" />
        <ellipse cx="60" cy="13.4" rx="24.5" ry="5.6" fill="none" stroke="#fffef2" stroke-width="1.4" opacity="0.92" />
        <path d="M32 8 l1.3 -3.4 l1.3 3.4 l3.4 1.3 l-3.4 1.3 l-1.3 3.4 l-1.3 -3.4 l-3.4 -1.3 z" fill="#fffbeb" />
        <path d="M88 18 l1.1 -2.8 l1.1 2.8 l2.8 1.1 l-2.8 1.1 l-1.1 2.8 l-1.1 -2.8 l-2.8 -1.1 z" fill="#fde047" />
      </g>`;
    }
    case 'hat_horns_neon': {
      const h1 = nextId('nh_l');
      const h2 = nextId('nh_r');
      return `<g class="pet-acc-hat">
        <defs>
          <linearGradient id="${h1}" x1="20" y1="6" x2="48" y2="38" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#fdf4ff" />
            <stop offset="35%" stop-color="#e879f9" />
            <stop offset="100%" stop-color="#a21caf" />
          </linearGradient>
          <linearGradient id="${h2}" x1="100" y1="6" x2="72" y2="38" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#ecfeff" />
            <stop offset="35%" stop-color="#22d3ee" />
            <stop offset="100%" stop-color="#0e7490" />
          </linearGradient>
        </defs>
        <path d="M38 39 C20 26 18 12 29 5 C36 16 41 25 49 34 Z" fill="url(#${h1})" stroke="#701a75" stroke-width="1.8" stroke-linejoin="round" />
        <path d="M29 15 Q35 18 39 20 M33 24 Q39 26 43 27" fill="none" stroke="#fdf4ff" stroke-width="1.3" stroke-linecap="round" opacity="0.78" />
        <path d="M82 39 C100 26 102 12 91 5 C84 16 79 25 71 34 Z" fill="url(#${h2})" stroke="#155e75" stroke-width="1.8" stroke-linejoin="round" />
        <path d="M91 15 Q85 18 81 20 M87 24 Q81 26 77 27" fill="none" stroke="#ecfeff" stroke-width="1.3" stroke-linecap="round" opacity="0.78" />
      </g>`;
    }
    case 'hat_crown': {
      const cg = nextId('crn_g');
      return `<g class="pet-acc-hat">
        <defs>
          <linearGradient id="${cg}" x1="34" y1="10" x2="86" y2="40" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#fef08a" />
            <stop offset="46%" stop-color="#f59e0b" />
            <stop offset="100%" stop-color="#b45309" />
          </linearGradient>
        </defs>
        <path d="M36 39 Q60 34 84 39 Q60 46 36 39 Z" fill="rgba(15,23,42,0.24)" />
        <path d="M40 36 C44 19 76 19 80 36 Z" fill="#dc2626" stroke="#7f1d1d" stroke-width="1.4" />
        <path d="M35 39 L37 15 L50 26 L60 10 L70 26 L83 15 L85 39 Q60 43 35 39 Z" fill="url(#${cg})" stroke="#78350f" stroke-width="1.9" stroke-linejoin="round" />
        <circle cx="37" cy="14" r="3" fill="#fef08a" stroke="#78350f" stroke-width="1.2" />
        <circle cx="60" cy="9" r="3.4" fill="#fffbeb" stroke="#78350f" stroke-width="1.2" />
        <circle cx="83" cy="14" r="3" fill="#fef08a" stroke="#78350f" stroke-width="1.2" />
        <path d="M36 34 Q60 38 84 34 L85 39 Q60 43 35 39 Z" fill="#d97706" stroke="#78350f" stroke-width="1.4" />
        <polygon points="60,21 64.5,27 60,33 55.5,27" fill="#ef4444" stroke="#7f1d1d" stroke-width="1.1" />
        <circle cx="58.7" cy="25.2" r="1.2" fill="#fecaca" />
        <circle cx="44" cy="31" r="2.8" fill="#38bdf8" stroke="#0c4a6e" stroke-width="1" />
        <circle cx="76" cy="31" r="2.8" fill="#34d399" stroke="#065f46" stroke-width="1" />
        <path d="M40 36 Q60 39 78 36" fill="none" stroke="#fef9c3" stroke-width="1.2" stroke-linecap="round" opacity="0.65" />
      </g>`;
    }
    case 'hat_cosmic_tiara': {
      const tg = nextId('tiara_g');
      return `<g class="pet-acc-hat pet-halo-float">
        <defs>
          <linearGradient id="${tg}" x1="30" y1="6" x2="90" y2="38" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#f5d0fe" />
            <stop offset="48%" stop-color="#a855f7" />
            <stop offset="100%" stop-color="#4c1d95" />
          </linearGradient>
        </defs>
        <path d="M32 39 L40 21 L50 28 L60 6 L70 28 L80 21 L88 39 Q60 30 32 39 Z" fill="url(#${tg})" stroke="#f5d0fe" stroke-width="1.7" stroke-linejoin="round" />
        <path d="M36 37 Q60 28 84 37" fill="none" stroke="#e9d5ff" stroke-width="1.6" stroke-linecap="round" opacity="0.82" />
        <path d="M60 13 l2.2 -5 l2.2 5 l5 2.2 l-5 2.2 l-2.2 5 l-2.2 -5 l-5 -2.2 z" fill="#fde047" stroke="#b45309" stroke-width="0.9" />
        <circle cx="44" cy="27" r="2.4" fill="#7dd3fc" stroke="#fff" stroke-width="0.9" />
        <circle cx="76" cy="27" r="2.4" fill="#f9a8d4" stroke="#fff" stroke-width="0.9" />
        <circle cx="60" cy="29" r="3" fill="#fff" stroke="#7c3aed" stroke-width="1.1" />
      </g>`;
    }
    case 'hat_santa': {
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
    case 'hat_reindeer': {
      const ag = nextId('rant_g');
      return `<g class="pet-acc-hat">
        <defs>
          <linearGradient id="${ag}" x1="18" y1="6" x2="102" y2="38" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#fde68a" />
            <stop offset="45%" stop-color="#b45309" />
            <stop offset="100%" stop-color="#78350f" />
          </linearGradient>
        </defs>
        <path d="M44 37 L32 22 L17 20 L29 14 L27 5 L37 14 L42 7 L43 20 L50 35 Z" fill="url(#${ag})" stroke="#451a03" stroke-width="1.5" stroke-linejoin="round" />
        <path d="M76 37 L88 22 L103 20 L91 14 L93 5 L83 14 L78 7 L77 20 L70 35 Z" fill="url(#${ag})" stroke="#451a03" stroke-width="1.5" stroke-linejoin="round" />
        <path d="M44 36 Q60 27 76 36" fill="none" stroke="#991b1b" stroke-width="5.2" stroke-linecap="round" />
        <path d="M44 35.5 Q60 26.5 76 35.5" fill="none" stroke="#ef4444" stroke-width="2.8" stroke-linecap="round" />
        <path d="M35 39 C26 33 22 28 24 25 C30 25 37 29 42 35 Z" fill="#b45309" stroke="#451a03" stroke-width="1.4" stroke-linejoin="round" />
        <path d="M34 36 C29 33 27 30 28 29 C32 29 35 31 38 35 Z" fill="#fed7aa" opacity="0.88" />
        <path d="M85 39 C94 33 98 28 96 25 C90 25 83 29 78 35 Z" fill="#b45309" stroke="#451a03" stroke-width="1.4" stroke-linejoin="round" />
        <path d="M86 36 C91 33 93 30 92 29 C88 29 85 31 82 35 Z" fill="#fed7aa" opacity="0.88" />
        <circle cx="60" cy="30" r="4.8" fill="#fbbf24" stroke="#78350f" stroke-width="1.3" />
        <circle cx="58.7" cy="28.7" r="1.3" fill="#fffbeb" opacity="0.88" />
        <circle cx="60" cy="31.5" r="1" fill="#78350f" />
      </g>`;
    }
    case 'hat_elf': {
      const eg = nextId('elf_g');
      return `<g class="pet-acc-hat">
        <defs>
          <linearGradient id="${eg}" x1="28" y1="6" x2="94" y2="42" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#4ade80" />
            <stop offset="50%" stop-color="#16a34a" />
            <stop offset="100%" stop-color="#14532d" />
          </linearGradient>
        </defs>
        <path d="M27 42 Q60 36 93 42 Q60 48 27 42 Z" fill="rgba(15,23,42,0.2)" />
        <path d="M28 40 C34 15 68 6 95 14 C84 22 81 30 89 40 Z" fill="url(#${eg})" stroke="#14532d" stroke-width="1.9" stroke-linejoin="round" />
        <path d="M38 30 C44 19 56 14 70 13" fill="none" stroke="#bbf7d0" stroke-width="2.4" stroke-linecap="round" opacity="0.48" />
        <path d="M26 36 L34 27 L42 36 L51 27 L60 36 L69 27 L78 36 L86 27 L94 36 L89 44 L31 44 Z" fill="#dc2626" stroke="#7f1d1d" stroke-width="1.6" stroke-linejoin="round" />
        <circle cx="34" cy="27" r="2.2" fill="#fde047" stroke="#b45309" stroke-width="0.9" />
        <circle cx="51" cy="27" r="2.2" fill="#fde047" stroke="#b45309" stroke-width="0.9" />
        <circle cx="69" cy="27" r="2.2" fill="#fde047" stroke="#b45309" stroke-width="0.9" />
        <circle cx="86" cy="27" r="2.2" fill="#fde047" stroke="#b45309" stroke-width="0.9" />
        <circle cx="95" cy="14" r="6" fill="#fde047" stroke="#b45309" stroke-width="1.5" />
        <circle cx="93.2" cy="12.2" r="1.8" fill="#fffbeb" opacity="0.9" />
      </g>`;
    }
    case 'hat_holly': {
      const wg = nextId('holly_g');
      return `<g class="pet-acc-hat pet-halo-float">
        <defs>
          <linearGradient id="${wg}" x1="30" y1="14" x2="90" y2="32" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#4ade80" />
            <stop offset="50%" stop-color="#16a34a" />
            <stop offset="100%" stop-color="#14532d" />
          </linearGradient>
        </defs>
        <ellipse cx="60" cy="23" rx="27" ry="9.5" fill="none" stroke="#14532d" stroke-width="8.5" stroke-dasharray="11 5" stroke-linecap="round" />
        <ellipse cx="60" cy="23" rx="27" ry="9.5" fill="none" stroke="url(#${wg})" stroke-width="5.2" stroke-dasharray="9 6" stroke-linecap="round" />
        <ellipse cx="60" cy="22.5" rx="26.5" ry="8.8" fill="none" stroke="#bbf7d0" stroke-width="1.5" stroke-dasharray="4 11" stroke-linecap="round" opacity="0.7" />
        <path d="M51 32 L46 39 L53 36 L55 41 L58 33 Z" fill="#dc2626" stroke="#7f1d1d" stroke-width="1.1" stroke-linejoin="round" />
        <path d="M69 32 L74 39 L67 36 L65 41 L62 33 Z" fill="#dc2626" stroke="#7f1d1d" stroke-width="1.1" stroke-linejoin="round" />
        <path d="M60 30 L48 25 Q46 31 49 36 Z" fill="#ef4444" stroke="#7f1d1d" stroke-width="1.3" stroke-linejoin="round" />
        <path d="M60 30 L72 25 Q74 31 71 36 Z" fill="#ef4444" stroke="#7f1d1d" stroke-width="1.3" stroke-linejoin="round" />
        <circle cx="60" cy="30" r="3.4" fill="#fca5a5" stroke="#7f1d1d" stroke-width="1.1" />
        <circle cx="55.5" cy="18" r="3.2" fill="#ef4444" stroke="#7f1d1d" stroke-width="0.9" />
        <circle cx="64.5" cy="18" r="3.2" fill="#ef4444" stroke="#7f1d1d" stroke-width="0.9" />
        <circle cx="60" cy="13.5" r="3.4" fill="#dc2626" stroke="#7f1d1d" stroke-width="0.9" />
        <circle cx="58.9" cy="12.4" r="1.1" fill="#fecaca" />
      </g>`;
    }
    default:
      return '';
  }
}

export function renderAccessoryGlasses(glassesId, cy = 68) {
  switch (glassesId) {
    case 'glasses_sun': {
      const lg = nextId('sun_l');
      return `<g class="pet-acc-glasses">
        <defs>
          <linearGradient id="${lg}" x1="36" y1="${cy - 9}" x2="84" y2="${cy + 6}" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#334155" />
            <stop offset="48%" stop-color="#0f172a" />
            <stop offset="100%" stop-color="#020617" />
          </linearGradient>
        </defs>
        <path d="M32 ${cy - 4} H37 M83 ${cy - 4} H88" stroke="#e2e8f0" stroke-width="2.2" stroke-linecap="round" />
        <path d="M36 ${cy - 8} H57 Q58 ${cy - 8} 58 ${cy - 6} L56 ${cy + 2} Q54 ${cy + 6} 47 ${cy + 6} Q38 ${cy + 6} 36 ${cy - 1} Z" fill="url(#${lg})" stroke="#f1f5f9" stroke-width="1.8" stroke-linejoin="round" />
        <path d="M63 ${cy - 8} H84 V${cy - 1} Q82 ${cy + 6} 73 ${cy + 6} Q66 ${cy + 6} 64 ${cy + 2} L62 ${cy - 6} Q62 ${cy - 8} 63 ${cy - 8} Z" fill="url(#${lg})" stroke="#f1f5f9" stroke-width="1.8" stroke-linejoin="round" />
        <path d="M56 ${cy - 4} Q60 ${cy - 7} 64 ${cy - 4}" fill="none" stroke="#f1f5f9" stroke-width="2.2" stroke-linecap="round" />
        <path d="M40 ${cy - 6} L46 ${cy + 3} M45 ${cy - 6} L49 ${cy} M66 ${cy - 6} L72 ${cy + 3} M71 ${cy - 6} L75 ${cy}" stroke="rgba(255,255,255,0.44)" stroke-width="1.8" stroke-linecap="round" />
        <circle cx="38" cy="${cy - 5}" r="1.2" fill="#fbbf24" />
        <circle cx="82" cy="${cy - 5}" r="1.2" fill="#fbbf24" />
      </g>`;
    }
    case 'glasses_round': {
      const rg = nextId('rnd_l');
      return `<g class="pet-acc-glasses">
        <defs>
          <radialGradient id="${rg}" cx="35%" cy="30%" r="72%">
            <stop offset="0%" stop-color="rgba(255,255,255,0.42)" />
            <stop offset="100%" stop-color="rgba(186,230,253,0.16)" />
          </radialGradient>
        </defs>
        <path d="M35 ${cy - 1} H39 M81 ${cy - 1} H85" stroke="#94a3b8" stroke-width="2" stroke-linecap="round" />
        <circle cx="48.5" cy="${cy - 1}" r="10" fill="url(#${rg})" stroke="#475569" stroke-width="3.2" />
        <circle cx="48.5" cy="${cy - 1}" r="10" fill="none" stroke="#fde68a" stroke-width="1.6" />
        <circle cx="71.5" cy="${cy - 1}" r="10" fill="url(#${rg})" stroke="#475569" stroke-width="3.2" />
        <circle cx="71.5" cy="${cy - 1}" r="10" fill="none" stroke="#fde68a" stroke-width="1.6" />
        <path d="M58 ${cy - 2} Q60 ${cy - 6} 62 ${cy - 2}" fill="none" stroke="#fde68a" stroke-width="2" stroke-linecap="round" />
        <path d="M42 ${cy - 6} Q45 ${cy - 9} 49 ${cy - 8} M65 ${cy - 6} Q68 ${cy - 9} 72 ${cy - 8}" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity="0.72" />
      </g>`;
    }
    case 'glasses_heart': {
      const hg = nextId('hrt_g');
      return `<g class="pet-acc-glasses">
        <defs>
          <linearGradient id="${hg}" x1="36" y1="${cy - 12}" x2="84" y2="${cy + 8}" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="rgba(253,164,175,0.88)" />
            <stop offset="52%" stop-color="rgba(244,63,94,0.72)" />
            <stop offset="100%" stop-color="rgba(190,18,60,0.76)" />
          </linearGradient>
        </defs>
        <path d="M47 ${cy + 8} C34 ${cy - 1} 34 ${cy - 12} 42 ${cy - 11} C45 ${cy - 11} 47 ${cy - 8} 47 ${cy - 6} C47 ${cy - 8} 49 ${cy - 11} 52 ${cy - 11} C60 ${cy - 12} 60 ${cy - 1} 47 ${cy + 8} Z" fill="url(#${hg})" stroke="#fff1f2" stroke-width="2" stroke-linejoin="round" />
        <path d="M73 ${cy + 8} C60 ${cy - 1} 60 ${cy - 12} 68 ${cy - 11} C71 ${cy - 11} 73 ${cy - 8} 73 ${cy - 6} C73 ${cy - 8} 75 ${cy - 11} 78 ${cy - 11} C86 ${cy - 12} 86 ${cy - 1} 73 ${cy + 8} Z" fill="url(#${hg})" stroke="#fff1f2" stroke-width="2" stroke-linejoin="round" />
        <path d="M57 ${cy - 3} Q60 ${cy - 6} 63 ${cy - 3}" fill="none" stroke="#fff1f2" stroke-width="2.2" stroke-linecap="round" />
        <circle cx="42" cy="${cy - 6}" r="1.8" fill="#fff" opacity="0.72" />
        <circle cx="68" cy="${cy - 6}" r="1.8" fill="#fff" opacity="0.72" />
      </g>`;
    }
    case 'glasses_3d':
      return `<g class="pet-acc-glasses">
        <path d="M35 ${cy - 8} H85 V${cy + 6} H67 Q60 ${cy + 1} 53 ${cy + 6} H35 Z" fill="#f8fafc" stroke="#1e293b" stroke-width="1.9" stroke-linejoin="round" />
        <path d="M35 ${cy - 8} H43 V${cy - 4} H35 Z M77 ${cy - 8} H85 V${cy - 4} H77 Z" fill="#e2e8f0" opacity="0.8" />
        <rect x="38.5" y="${cy - 5}" width="18" height="8" rx="1.6" fill="rgba(239,68,68,0.88)" stroke="#7f1d1d" stroke-width="1" />
        <rect x="63.5" y="${cy - 5}" width="18" height="8" rx="1.6" fill="rgba(6,182,212,0.88)" stroke="#155e75" stroke-width="1" />
        <path d="M41 ${cy - 3.5} L45 ${cy + 1.5} M66 ${cy - 3.5} L70 ${cy + 1.5}" stroke="#fff" stroke-width="1.5" stroke-linecap="round" opacity="0.65" />
      </g>`;
    case 'glasses_pixel':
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
    case 'glasses_mask': {
      const mg = nextId('mask_g');
      return `<g class="pet-acc-glasses">
        <defs>
          <linearGradient id="${mg}" x1="30" y1="${cy - 12}" x2="90" y2="${cy + 10}" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#4f46e5" />
            <stop offset="48%" stop-color="#312e81" />
            <stop offset="100%" stop-color="#1e1b4b" />
          </linearGradient>
        </defs>
        <path d="M29 ${cy - 4} Q45 ${cy - 14} 60 ${cy - 4} Q75 ${cy - 14} 91 ${cy - 4} Q85 ${cy + 4} 75 ${cy + 7} Q66 ${cy + 9} 60 ${cy + 3} Q54 ${cy + 9} 45 ${cy + 7} Q35 ${cy + 4} 29 ${cy - 4} Z" fill="url(#${mg})" stroke="#c7d2fe" stroke-width="1.9" stroke-linejoin="round" />
        <path d="M40 ${cy - 1} Q47 ${cy - 6} 54 ${cy - 1} Q47 ${cy + 4} 40 ${cy - 1} Z" fill="#e0e7ff" stroke="#818cf8" stroke-width="1" />
        <path d="M66 ${cy - 1} Q73 ${cy - 6} 80 ${cy - 1} Q73 ${cy + 4} 66 ${cy - 1} Z" fill="#e0e7ff" stroke="#818cf8" stroke-width="1" />
        <path d="M60 ${cy - 4} L62 ${cy - 1} L60 ${cy + 2} L58 ${cy - 1} Z" fill="#fde047" />
      </g>`;
    }
    case 'glasses_visor': {
      const vg = nextId('vis_g');
      return `<g class="pet-acc-glasses">
        <defs>
          <linearGradient id="${vg}" x1="33" y1="${cy - 9}" x2="87" y2="${cy + 6}" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="rgba(56,189,248,0.72)" />
            <stop offset="50%" stop-color="rgba(34,211,238,0.52)" />
            <stop offset="100%" stop-color="rgba(168,85,247,0.68)" />
          </linearGradient>
        </defs>
        <path d="M32 ${cy - 8} H88 L85 ${cy + 2} Q72 ${cy + 7} 60 ${cy + 3} Q48 ${cy + 7} 35 ${cy + 2} Z" fill="url(#${vg})" stroke="#cffafe" stroke-width="2" stroke-linejoin="round" />
        <path d="M37 ${cy - 4.5} H68" stroke="#ecfeff" stroke-width="2.2" stroke-linecap="round" opacity="0.82" />
        <path d="M72 ${cy - 4.5} H79" stroke="#f0abfc" stroke-width="2" stroke-linecap="round" opacity="0.72" />
        <rect x="30" y="${cy - 6}" width="4" height="7" rx="2" fill="#22d3ee" stroke="#083344" stroke-width="1" />
        <rect x="86" y="${cy - 6}" width="4" height="7" rx="2" fill="#e879f9" stroke="#4a044e" stroke-width="1" />
      </g>`;
    }
    case 'glasses_star': {
      const sg = nextId('stgl_g');
      return `<g class="pet-acc-glasses">
        <defs>
          <linearGradient id="${sg}" x1="36" y1="${cy - 12}" x2="84" y2="${cy + 10}" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="rgba(254,240,138,0.88)" />
            <stop offset="52%" stop-color="rgba(250,204,21,0.72)" />
            <stop offset="100%" stop-color="rgba(245,158,11,0.78)" />
          </linearGradient>
        </defs>
        <path d="M46 ${cy - 12} l3.4 6.8 l7.5 1.1 l-5.4 5.3 l1.3 7.5 l-6.8 -3.6 l-6.8 3.6 l1.3 -7.5 l-5.4 -5.3 l7.5 -1.1 z" fill="url(#${sg})" stroke="#fef9c3" stroke-width="1.6" stroke-linejoin="round" />
        <path d="M74 ${cy - 12} l3.4 6.8 l7.5 1.1 l-5.4 5.3 l1.3 7.5 l-6.8 -3.6 l-6.8 3.6 l1.3 -7.5 l-5.4 -5.3 l7.5 -1.1 z" fill="url(#${sg})" stroke="#fef9c3" stroke-width="1.6" stroke-linejoin="round" />
        <line x1="56" y1="${cy - 3}" x2="64" y2="${cy - 3}" stroke="#fde047" stroke-width="2.2" stroke-linecap="round" />
        <circle cx="43" cy="${cy - 4}" r="1.5" fill="#fff" opacity="0.85" />
        <circle cx="71" cy="${cy - 4}" r="1.5" fill="#fff" opacity="0.85" />
      </g>`;
    }
    case 'glasses_monocle': {
      const mg = nextId('mon_g');
      return `<g class="pet-acc-glasses">
        <defs>
          <radialGradient id="${mg}" cx="35%" cy="30%" r="72%">
            <stop offset="0%" stop-color="rgba(255,255,255,0.45)" />
            <stop offset="100%" stop-color="rgba(253,230,138,0.16)" />
          </radialGradient>
        </defs>
        <path d="M81 ${cy + 2} Q88 ${cy + 15} 80 ${cy + 27}" fill="none" stroke="#f59e0b" stroke-width="1.8" stroke-dasharray="2.4 1.8" stroke-linecap="round" />
        <circle cx="80" cy="${cy + 27.5}" r="2.2" fill="#fde047" stroke="#92400e" stroke-width="0.9" />
        <circle cx="71.5" cy="${cy - 1}" r="10.8" fill="url(#${mg})" stroke="#78350f" stroke-width="3.6" />
        <circle cx="71.5" cy="${cy - 1}" r="10.8" fill="none" stroke="#fbbf24" stroke-width="2.1" />
        <path d="M65 ${cy - 6} Q68.5 ${cy - 9} 73 ${cy - 8}" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity="0.78" />
      </g>`;
    }
    case 'glasses_galaxy': {
      const gg = nextId('gal_g');
      return `<g class="pet-acc-glasses">
        <defs>
          <linearGradient id="${gg}" x1="32" y1="${cy - 10}" x2="88" y2="${cy + 8}" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="rgba(76,29,149,0.88)" />
            <stop offset="50%" stop-color="rgba(168,85,247,0.72)" />
            <stop offset="100%" stop-color="rgba(236,72,153,0.78)" />
          </linearGradient>
        </defs>
        <rect x="32" y="${cy - 9.5}" width="56" height="16" rx="8" fill="url(#${gg})" stroke="#f5d0fe" stroke-width="2.1" />
        <path d="M36 ${cy - 4} Q54 ${cy - 8} 76 ${cy - 3}" fill="none" stroke="rgba(255,255,255,0.48)" stroke-width="2" stroke-linecap="round" />
        <path d="M44 ${cy - 2} l1 -2.5 l1 2.5 l2.5 1 l-2.5 1 l-1 2.5 l-1 -2.5 l-2.5 -1 z" fill="#fde047" />
        <circle cx="62" cy="${cy - 3}" r="1.8" fill="#7dd3fc" />
        <circle cx="76" cy="${cy}" r="2" fill="#fff" />
        <circle cx="53" cy="${cy + 3}" r="1.2" fill="#f9a8d4" />
        <circle cx="69" cy="${cy + 2.5}" r="1.1" fill="#fde047" />
      </g>`;
    }
    case 'glasses_xmas':
      return `<g class="pet-acc-glasses">
        <rect x="34" y="${cy - 9.5}" width="22" height="15" rx="5.5" fill="rgba(220,38,38,0.62)" stroke="#f8fafc" stroke-width="2.3" />
        <rect x="64" y="${cy - 9.5}" width="22" height="15" rx="5.5" fill="rgba(22,163,74,0.62)" stroke="#f8fafc" stroke-width="2.3" />
        <path d="M56 ${cy - 2} Q60 ${cy - 5} 64 ${cy - 2}" fill="none" stroke="#f8fafc" stroke-width="2.6" stroke-linecap="round" />
        <path d="M37 ${cy - 6} L44 ${cy + 2.5} M77 ${cy - 6} L71 ${cy + 2.5}" stroke="#fff" stroke-width="1.9" stroke-linecap="round" opacity="0.68" />
        <circle cx="34" cy="${cy - 9.5}" r="3.2" fill="#dc2626" stroke="#7f1d1d" stroke-width="1" />
        <circle cx="86" cy="${cy - 9.5}" r="3.2" fill="#16a34a" stroke="#14532d" stroke-width="1" />
        <circle cx="60" cy="${cy - 4}" r="2" fill="#fde047" stroke="#b45309" stroke-width="0.9" />
      </g>`;
    case 'glasses_santa_beard': {
      const bg = nextId('sbrd_g');
      return `<g class="pet-acc-glasses">
        <defs>
          <linearGradient id="${bg}" x1="60" y1="${cy + 4}" x2="60" y2="${cy + 36}" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#ffffff" />
            <stop offset="68%" stop-color="#f1f5f9" />
            <stop offset="100%" stop-color="#cbd5e1" />
          </linearGradient>
        </defs>
        <path d="M32 ${cy + 8} C31 ${cy + 22} 39 ${cy + 30} 48 ${cy + 30} C52 ${cy + 36} 68 ${cy + 36} 72 ${cy + 30} C81 ${cy + 30} 89 ${cy + 22} 88 ${cy + 8} Q74 ${cy + 14} 60 ${cy + 11} Q46 ${cy + 14} 32 ${cy + 8} Z" fill="url(#${bg})" stroke="#94a3b8" stroke-width="1.7" stroke-linejoin="round" />
        <path d="M44 ${cy + 21} Q48 ${cy + 25} 52 ${cy + 22} M68 ${cy + 22} Q72 ${cy + 25} 76 ${cy + 21}" fill="none" stroke="#cbd5e1" stroke-width="1.3" stroke-linecap="round" />
        <path d="M37 ${cy + 11} C44 ${cy + 2} 55 ${cy + 4} 60 ${cy + 9} C65 ${cy + 4} 76 ${cy + 2} 83 ${cy + 11} C76 ${cy + 18} 66 ${cy + 17} 60 ${cy + 12.5} C54 ${cy + 17} 44 ${cy + 18} 37 ${cy + 11} Z" fill="#ffffff" stroke="#94a3b8" stroke-width="1.5" stroke-linejoin="round" />
        <circle cx="60" cy="${cy + 6.5}" r="4.6" fill="#ef4444" stroke="#7f1d1d" stroke-width="1.2" />
        <ellipse cx="58.4" cy="${cy + 5}" rx="1.6" ry="1" fill="#fecaca" opacity="0.88" />
      </g>`;
    }
    default:
      return '';
  }
}

export function renderAccessoryEffectLayers(effectId, isStatic = false) {
  const star4 = (cx, cy, outer, inner) =>
    `M${cx} ${cy - outer} Q${cx + inner * 0.65} ${cy - inner * 0.65} ${cx + outer} ${cy} Q${cx + inner * 0.65} ${cy + inner * 0.65} ${cx} ${cy + outer} Q${cx - inner * 0.65} ${cy + inner * 0.65} ${cx - outer} ${cy} Q${cx - inner * 0.65} ${cy - inner * 0.65} ${cx} ${cy - outer} Z`;

  const snowflake = (cx, cy, r, sw = 1.6) => {
    const d = r * 0.707;
    const t = r * 0.52;
    const w = r * 0.28;
    return `<g stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">
      <path d="M${cx} ${cy - r} V${cy + r} M${cx - r} ${cy} H${cx + r} M${cx - d} ${cy - d} L${cx + d} ${cy + d} M${cx + d} ${cy - d} L${cx - d} ${cy + d}" />
      <path d="M${cx - w} ${cy - t - w * 0.6} L${cx} ${cy - t} L${cx + w} ${cy - t - w * 0.6} M${cx - w} ${cy + t + w * 0.6} L${cx} ${cy + t} L${cx + w} ${cy + t + w * 0.6} M${cx - t - w * 0.6} ${cy - w} L${cx - t} ${cy} L${cx - t - w * 0.6} ${cy + w} M${cx + t + w * 0.6} ${cy - w} L${cx + t} ${cy} L${cx + t + w * 0.6} ${cy + w}" stroke-width="${(sw * 0.72).toFixed(2)}" />
    </g>`;
  };

  switch (effectId) {
    case 'effect_sparks': {
      const g1 = nextId('spk_g1');
      const g2 = nextId('spk_g2');
      return {
        back: `<g class="pet-acc-effect pet-eff-sparks">
          <defs>
            <radialGradient id="${g1}" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stop-color="#fef9c3" stop-opacity="0.72" />
              <stop offset="55%" stop-color="#f59e0b" stop-opacity="0.22" />
              <stop offset="100%" stop-color="#f59e0b" stop-opacity="0" />
            </radialGradient>
          </defs>
          <circle cx="88" cy="24" r="11" fill="url(#${g1})" />
          <circle cx="24" cy="84" r="9.5" fill="url(#${g1})" />
          <circle cx="98" cy="82" r="8" fill="url(#${g1})" />
          <path d="${star4(88, 24, 6.8, 1.9)}" fill="#fde047" />
          <circle cx="88" cy="24" r="1.4" fill="#fffbeb" />
          <path d="${star4(24, 84, 5.2, 1.5)}" fill="#fbbf24" opacity="0.88" />
          <circle cx="98" cy="82" r="2.2" fill="#fef08a" opacity="0.9" />
          <circle cx="14" cy="54" r="1.7" fill="#fde68a" opacity="0.82" />
          <circle cx="105" cy="62" r="1.5" fill="#fdba74" opacity="0.78" />
        </g>`,
        front: `<g class="pet-acc-effect pet-eff-sparks">
          <defs>
            <radialGradient id="${g2}" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stop-color="#fffbeb" stop-opacity="0.92" />
              <stop offset="48%" stop-color="#fbbf24" stop-opacity="0.34" />
              <stop offset="100%" stop-color="#fb923c" stop-opacity="0" />
            </radialGradient>
          </defs>
          <circle cx="19" cy="31" r="12" fill="url(#${g2})" />
          <path d="${star4(19, 31, 9.2, 2.4)}" fill="#fde047" stroke="#fef9c3" stroke-width="0.6" />
          <circle cx="19" cy="31" r="1.9" fill="#ffffff" />
          <circle cx="101" cy="43" r="10.5" fill="url(#${g2})" />
          <path d="${star4(101, 43, 7.6, 2.0)}" fill="#fb923c" stroke="#ffedd5" stroke-width="0.6" />
          <circle cx="101" cy="43" r="1.5" fill="#fff7ed" />
          <circle cx="31" cy="94" r="9.5" fill="url(#${g2})" />
          <path d="${star4(31, 94, 6.8, 1.8)}" fill="#fef08a" />
          <circle cx="31" cy="94" r="1.3" fill="#ffffff" />
          <path d="M40 16 l1.4 -1.4 l1.4 1.4 l-1.4 1.4 z" fill="#fde047" opacity="0.92" />
          <path d="M90 78 l1.6 -1.6 l1.6 1.6 l-1.6 1.6 z" fill="#fffbeb" opacity="0.9" />
          <circle cx="12" cy="42" r="1.3" fill="#fef08a" />
          <circle cx="108" cy="31" r="1.4" fill="#fde68a" />
          <circle cx="76" cy="100" r="1.6" fill="#fbbf24" opacity="0.88" />
        </g>`,
      };
    }
    case 'effect_bubbles': {
      const b1 = nextId('bub_g1');
      const b2 = nextId('bub_g2');
      const drawBubble = (cx, cy, r, gid, sw = 1.35) => `
        <g>
          <circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${gid})" stroke="rgba(186,230,253,0.92)" stroke-width="${sw}" />
          <path d="M${(cx - r * 0.62).toFixed(1)} ${(cy - r * 0.16).toFixed(1)} A${(r * 0.64).toFixed(1)} ${(r * 0.64).toFixed(1)} 0 0 1 ${(cx - r * 0.12).toFixed(1)} ${(cy - r * 0.62).toFixed(1)}" fill="none" stroke="#ffffff" stroke-width="${Math.max(1, r * 0.18).toFixed(2)}" stroke-linecap="round" opacity="0.88" />
          <circle cx="${(cx - r * 0.34).toFixed(1)}" cy="${(cy - r * 0.36).toFixed(1)}" r="${Math.max(0.8, r * 0.14).toFixed(2)}" fill="#ffffff" opacity="0.92" />
          <path d="M${(cx + r * 0.14).toFixed(1)} ${(cy + r * 0.64).toFixed(1)} A${(r * 0.66).toFixed(1)} ${(r * 0.66).toFixed(1)} 0 0 0 ${(cx + r * 0.62).toFixed(1)} ${(cy + r * 0.14).toFixed(1)}" fill="none" stroke="#f0abfc" stroke-width="${Math.max(0.7, r * 0.12).toFixed(2)}" stroke-linecap="round" opacity="0.65" />
        </g>`;
      return {
        back: `<g class="pet-acc-effect pet-eff-sparks" opacity="0.86">
          <defs>
            <radialGradient id="${b1}" cx="32%" cy="28%" r="72%">
              <stop offset="0%" stop-color="#f0f9ff" stop-opacity="0.58" />
              <stop offset="52%" stop-color="#38bdf8" stop-opacity="0.16" />
              <stop offset="82%" stop-color="#a78bfa" stop-opacity="0.22" />
              <stop offset="100%" stop-color="#67e8f9" stop-opacity="0.46" />
            </radialGradient>
          </defs>
          ${drawBubble(14, 62, 5.4, b1, 1.2)}
          ${drawBubble(105, 56, 4.4, b1, 1.15)}
          ${drawBubble(76, 16, 3.6, b1, 1.05)}
          ${drawBubble(42, 19, 2.8, b1, 0.95)}
        </g>`,
        front: `<g class="pet-acc-effect pet-eff-sparks">
          <defs>
            <radialGradient id="${b2}" cx="30%" cy="26%" r="74%">
              <stop offset="0%" stop-color="#ffffff" stop-opacity="0.68" />
              <stop offset="44%" stop-color="#7dd3fc" stop-opacity="0.16" />
              <stop offset="78%" stop-color="#e879f9" stop-opacity="0.22" />
              <stop offset="100%" stop-color="#bae6fd" stop-opacity="0.58" />
            </radialGradient>
          </defs>
          ${drawBubble(20, 34, 7.6, b2, 1.45)}
          ${drawBubble(98, 30, 5.8, b2, 1.35)}
          ${drawBubble(94, 83, 8.2, b2, 1.5)}
          ${drawBubble(27, 89, 5.1, b2, 1.25)}
          ${drawBubble(108, 70, 2.9, b2, 1)}
          <circle cx="31" cy="21" r="1.4" fill="#e0f2fe" opacity="0.92" />
          <circle cx="81" cy="95" r="1.5" fill="#f5d0fe" opacity="0.88" />
        </g>`,
      };
    }
    case 'effect_hearts': {
      const h1 = nextId('hrt_g1');
      const h2 = nextId('hrt_g2');
      const drawHeart = (cx, cy, s, gid, rim = '#ffe4e6', glowCol = '#fb7185') => `
        <g transform="translate(${cx} ${cy}) scale(${s})">
          <path d="M0 7 C-8 1.5 -10 -4 -6.5 -7.5 C-3.8 -10 -1 -8.5 0 -6 C1 -8.5 3.8 -10 6.5 -7.5 C10 -4 8 1.5 0 7 Z" fill="${glowCol}" opacity="0.28" transform="scale(1.24)" />
          <path d="M0 7 C-8 1.5 -10 -4 -6.5 -7.5 C-3.8 -10 -1 -8.5 0 -6 C1 -8.5 3.8 -10 6.5 -7.5 C10 -4 8 1.5 0 7 Z" fill="url(#${gid})" stroke="${rim}" stroke-width="0.95" stroke-linejoin="round" />
          <ellipse cx="-3.8" cy="-4.6" rx="1.9" ry="1.15" transform="rotate(-32 -3.8 -4.6)" fill="#ffffff" opacity="0.72" />
        </g>`;
      return {
        back: `<g class="pet-acc-effect pet-eff-hearts" opacity="0.88">
          <defs>
            <linearGradient id="${h1}" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#f9a8d4" />
              <stop offset="52%" stop-color="#ec4899" />
              <stop offset="100%" stop-color="#be185d" />
            </linearGradient>
          </defs>
          ${drawHeart(15, 68, 0.72, h1, '#fbcfe8', '#ec4899')}
          ${drawHeart(105, 64, 0.62, h1, '#fbcfe8', '#f472b6')}
          <circle cx="42" cy="18" r="1.7" fill="#fbcfe8" opacity="0.86" />
          <circle cx="78" cy="15" r="1.5" fill="#fda4af" opacity="0.82" />
        </g>`,
        front: `<g class="pet-acc-effect pet-eff-hearts">
          <defs>
            <linearGradient id="${h2}" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#fecdd3" />
              <stop offset="48%" stop-color="#fb7185" />
              <stop offset="100%" stop-color="#e11d48" />
            </linearGradient>
          </defs>
          ${drawHeart(22, 34, 1.05, h2)}
          ${drawHeart(96, 28, 0.88, h2)}
          ${drawHeart(93, 84, 0.82, h2)}
          ${drawHeart(28, 91, 0.68, h2, '#fbcfe8', '#f472b6')}
          <path d="${star4(83, 19, 3.6, 1.0)}" fill="#ffe4e6" opacity="0.92" />
          <path d="${star4(13, 48, 3.1, 0.9)}" fill="#fbcfe8" opacity="0.88" />
          <circle cx="104" cy="48" r="1.5" fill="#fda4af" />
        </g>`,
      };
    }
    case 'effect_leaves': {
      const l1 = nextId('lef_g1');
      const l2 = nextId('lef_g2');
      const drawLeaf = (cx, cy, s, rot, gid, vein = '#dcfce7') => `
        <g transform="translate(${cx} ${cy}) rotate(${rot}) scale(${s})">
          <path d="M-11 0 C-7 -6 4 -7 11 0 C4 7 -7 6 -11 0 Z" fill="url(#${gid})" stroke="#14532d" stroke-width="0.85" stroke-linejoin="round" />
          <path d="M-13 0.2 L9.5 0 M-3.5 -0.1 L-0.5 -2.8 M-2.5 0.1 L0.5 2.7 M2.5 0 L4.8 -2.1 M3.5 0 L5.6 2.1" fill="none" stroke="${vein}" stroke-width="0.9" stroke-linecap="round" opacity="0.82" />
          <path d="M-6 -2.4 C-2.5 -4 2.5 -4 6 -1.9" fill="none" stroke="#ffffff" stroke-width="0.8" stroke-linecap="round" opacity="0.34" />
        </g>`;
      return {
        back: `<g class="pet-acc-effect pet-eff-sparks" opacity="0.88">
          <defs>
            <linearGradient id="${l1}" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#4ade80" />
              <stop offset="100%" stop-color="#15803d" />
            </linearGradient>
          </defs>
          ${drawLeaf(15, 59, 0.78, -28, l1, '#bbf7d0')}
          ${drawLeaf(104, 66, 0.72, 34, l1, '#bbf7d0')}
          <circle cx="80" cy="18" r="1.8" fill="#fef08a" opacity="0.82" />
          <circle cx="38" cy="20" r="1.6" fill="#bef264" opacity="0.78" />
        </g>`,
        front: `<g class="pet-acc-effect pet-eff-sparks">
          <defs>
            <linearGradient id="${l2}" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#bef264" />
              <stop offset="48%" stop-color="#4ade80" />
              <stop offset="100%" stop-color="#16a34a" />
            </linearGradient>
          </defs>
          ${drawLeaf(22, 33, 0.98, -36, l2)}
          ${drawLeaf(98, 37, 0.88, 26, l2)}
          ${drawLeaf(29, 89, 0.86, 18, l2)}
          ${drawLeaf(92, 85, 0.74, -22, l2)}
          <g transform="translate(88 22)">
            <circle cx="0" cy="-2.2" r="1.8" fill="#fef08a" />
            <circle cx="2.1" cy="-0.7" r="1.8" fill="#fef9c3" />
            <circle cx="1.3" cy="1.8" r="1.8" fill="#fef08a" />
            <circle cx="-1.3" cy="1.8" r="1.8" fill="#fef9c3" />
            <circle cx="-2.1" cy="-0.7" r="1.8" fill="#fef08a" />
            <circle cx="0" cy="0" r="1.3" fill="#f59e0b" />
          </g>
          <circle cx="106" cy="50" r="1.6" fill="#d9f99d" opacity="0.9" />
          <circle cx="18" cy="76" r="1.5" fill="#fde68a" opacity="0.88" />
        </g>`,
      };
    }
    case 'effect_lightning': {
      const boltC = nextId('ltn_gc');
      const boltY = nextId('ltn_gy');
      return {
        back: `<g class="pet-acc-effect pet-eff-sparks" opacity="0.82">
          <defs>
            <linearGradient id="${boltC}" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="#e0f2fe" />
              <stop offset="50%" stop-color="#38bdf8" />
              <stop offset="100%" stop-color="#0284c7" />
            </linearGradient>
          </defs>
          <polygon points="62,6 54,23 61,23 56,37 70,18 62,18" fill="#38bdf8" opacity="0.32" transform="translate(-1.5 -1) scale(1.04)" />
          <polygon points="62,6 54,23 61,23 56,37 70,18 62,18" fill="url(#${boltC})" stroke="#f0f9ff" stroke-width="0.9" stroke-linejoin="round" />
          <path d="M12 68 L18 63 L16 69 L22 66 M106 60 L100 66 L103 70 L97 75" fill="none" stroke="#7dd3fc" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" />
        </g>`,
        front: `<g class="pet-acc-effect pet-eff-sparks">
          <defs>
            <linearGradient id="${boltY}" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="#fef9c3" />
              <stop offset="52%" stop-color="#fde047" />
              <stop offset="100%" stop-color="#f59e0b" />
            </linearGradient>
          </defs>
          <polygon points="24,15 14,38 22,38 17,57 34,31 25,31" fill="#38bdf8" opacity="0.28" stroke="#38bdf8" stroke-width="3.2" stroke-linejoin="round" />
          <polygon points="24,15 14,38 22,38 17,57 34,31 25,31" fill="#38bdf8" stroke="#f0f9ff" stroke-width="1.15" stroke-linejoin="round" />
          <polygon points="99,24 91,42 98,42 93,59 109,36 100,36" fill="#fde047" opacity="0.28" stroke="#f59e0b" stroke-width="3" stroke-linejoin="round" />
          <polygon points="99,24 91,42 98,42 93,59 109,36 100,36" fill="url(#${boltY})" stroke="#fefce8" stroke-width="1.1" stroke-linejoin="round" />
          <polygon points="28,74 21,88 27,88 24,101 37,83 29,83" fill="#0ea5e9" stroke="#e0f2fe" stroke-width="1" stroke-linejoin="round" />
          <path d="M88 86 L94 81 L92 87 L98 84" fill="none" stroke="#fde047" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
          <circle cx="33" cy="22" r="1.6" fill="#e0f2fe" />
          <circle cx="89" cy="52" r="1.5" fill="#fef08a" />
          <circle cx="15" cy="84" r="1.3" fill="#7dd3fc" />
        </g>`,
      };
    }
    case 'effect_orbit': {
      const orbPath = 'M12,67 A48,14 0 1,1 108,67 A48,14 0 1,1 12,67';
      const orbGrad = nextId('orb_mg');
      const satGrad = nextId('orb_sg');
      return {
        back: `<g class="pet-acc-effect pet-eff-orbit">
          <defs>
            <radialGradient id="${orbGrad}" cx="35%" cy="32%" r="68%">
              <stop offset="0%" stop-color="#f0f9ff" />
              <stop offset="50%" stop-color="#38bdf8" />
              <stop offset="100%" stop-color="#0369a1" />
            </radialGradient>
          </defs>
          <g transform="rotate(-13 60 67)">
            <path d="M12,67 A48,14 0 0,1 108,67" fill="none" stroke="#0284c7" stroke-width="4.2" stroke-linecap="round" opacity="0.24" />
            <path class="pet-aura-orbit-flow" d="M12,67 A48,14 0 0,1 108,67" fill="none" stroke="#38bdf8" stroke-width="2" stroke-dasharray="10 7" stroke-linecap="round" opacity="0.72" />
            <path d="M18,67 A42,10.5 0 0,1 102,67" fill="none" stroke="#bae6fd" stroke-width="1" stroke-dasharray="2 7" stroke-linecap="round" opacity="0.5" />
            ${
              isStatic
                ? `<circle cx="34" cy="55" r="3.4" fill="url(#${orbGrad})" stroke="#e0f2fe" stroke-width="0.9" opacity="0.88" />`
                : `<g><animateMotion dur="4.6s" repeatCount="indefinite" rotate="0" path="${orbPath}" /><animate attributeName="opacity" values="0.92;0.92;0;0" keyTimes="0;0.495;0.5;1" dur="4.6s" repeatCount="indefinite" /><circle r="6.4" fill="#38bdf8" opacity="0.28" /><circle r="4" fill="url(#${orbGrad})" stroke="#e0f2fe" stroke-width="0.9" /></g>`
            }
          </g>
        </g>`,
        front: `<g class="pet-acc-effect pet-eff-orbit">
          <defs>
            <radialGradient id="${satGrad}" cx="32%" cy="28%" r="70%">
              <stop offset="0%" stop-color="#ffffff" />
              <stop offset="46%" stop-color="#7dd3fc" />
              <stop offset="100%" stop-color="#6366f1" />
            </radialGradient>
          </defs>
          <g transform="rotate(-13 60 67)">
            <path d="M108,67 A48,14 0 0,1 12,67" fill="none" stroke="#38bdf8" stroke-width="4.8" stroke-linecap="round" opacity="0.24" />
            <path class="pet-aura-orbit-flow" d="M108,67 A48,14 0 0,1 12,67" fill="none" stroke="#bae6fd" stroke-width="2.2" stroke-dasharray="10 7" stroke-linecap="round" opacity="0.94" />
            ${
              isStatic
                ? `<g transform="translate(86 78)">
                    <ellipse cx="0" cy="0" rx="8.8" ry="2.8" transform="rotate(-18)" fill="none" stroke="#e0f2fe" stroke-width="1.2" opacity="0.88" />
                    <circle r="4.8" fill="url(#${satGrad})" stroke="#f0f9ff" stroke-width="1" />
                    <circle cx="-1.5" cy="-1.6" r="1.4" fill="#ffffff" opacity="0.85" />
                  </g>`
                : `<g><animateMotion dur="4.6s" repeatCount="indefinite" rotate="0" path="${orbPath}" /><animate attributeName="opacity" values="0;0;1;1" keyTimes="0;0.495;0.5;1" dur="4.6s" repeatCount="indefinite" /><circle r="8.2" fill="#7dd3fc" opacity="0.26" /><ellipse cx="0" cy="0" rx="8.8" ry="2.7" transform="rotate(-16)" fill="none" stroke="#e0f2fe" stroke-width="1.2" opacity="0.9" /><circle r="4.8" fill="url(#${satGrad})" stroke="#f0f9ff" stroke-width="1" /><circle cx="-1.5" cy="-1.6" r="1.3" fill="#ffffff" opacity="0.88" /></g>`
            }
          </g>
          <path d="${star4(22, 46, 3.8, 1.0)}" fill="#e0f2fe" opacity="0.9" />
          <path d="${star4(101, 44, 3.2, 0.85)}" fill="#a5b4fc" opacity="0.86" />
        </g>`,
      };
    }
    case 'effect_snow': {
      const sg = nextId('snw_g');
      return {
        back: `<g class="pet-acc-effect pet-eff-sparks" opacity="0.82">
          <defs>
            <radialGradient id="${sg}" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stop-color="#e0f2fe" stop-opacity="0.65" />
              <stop offset="100%" stop-color="#7dd3fc" stop-opacity="0" />
            </radialGradient>
          </defs>
          <circle cx="42" cy="18" r="5" fill="url(#${sg})" />
          <circle cx="42" cy="18" r="2.2" fill="#f0f9ff" />
          <circle cx="80" cy="19" r="4.4" fill="url(#${sg})" />
          <circle cx="80" cy="19" r="1.9" fill="#bae6fd" />
          <g stroke="#bae6fd">${snowflake(14, 58, 5.2, 1.2)}</g>
          <g stroke="#e0f2fe">${snowflake(104, 54, 4.8, 1.2)}</g>
          <circle cx="94" cy="84" r="2.2" fill="#e0f2fe" />
        </g>`,
        front: `<g class="pet-acc-effect pet-eff-sparks">
          <g stroke="#f0f9ff">${snowflake(22, 30, 8.2, 1.65)}</g>
          <circle cx="22" cy="30" r="1.7" fill="#ffffff" />
          <g stroke="#bae6fd">${snowflake(98, 37, 6.8, 1.5)}</g>
          <circle cx="98" cy="37" r="1.4" fill="#f0f9ff" />
          <g stroke="#e0f2fe">${snowflake(30, 91, 6.0, 1.35)}</g>
          <circle cx="92" cy="79" r="2.8" fill="#ffffff" />
          <circle cx="16" cy="78" r="1.8" fill="#bae6fd" />
          <circle cx="106" cy="24" r="1.6" fill="#e0f2fe" />
          <circle cx="78" cy="96" r="1.9" fill="#f0f9ff" />
        </g>`,
      };
    }
    case 'effect_runes': {
      const rg = nextId('run_g');
      return {
        back: `<g class="pet-acc-effect pet-eff-rainbow">
          <defs>
            <radialGradient id="${rg}" cx="50%" cy="50%" r="50%">
              <stop offset="68%" stop-color="#a855f7" stop-opacity="0" />
              <stop offset="88%" stop-color="#c084fc" stop-opacity="0.24" />
              <stop offset="100%" stop-color="#2dd4bf" stop-opacity="0" />
            </radialGradient>
          </defs>
          <circle cx="60" cy="64" r="52" fill="url(#${rg})" />
          <circle cx="60" cy="64" r="47" fill="none" stroke="#c084fc" stroke-width="1.9" stroke-dasharray="10 5 2 5" stroke-linecap="round" opacity="0.88" />
          <circle cx="60" cy="64" r="41" fill="none" stroke="#2dd4bf" stroke-width="1.2" opacity="0.62" />
          <polygon points="60,17 107,64 60,111 13,64" fill="none" stroke="#2dd4bf" stroke-width="1.3" stroke-linejoin="round" opacity="0.58" />
          <polygon points="27,31 93,31 93,97 27,97" fill="none" stroke="#d8b4fe" stroke-width="1.2" stroke-linejoin="round" opacity="0.54" />
          <circle cx="60" cy="17" r="3" fill="#2dd4bf" stroke="#f0fdfa" stroke-width="0.9" />
          <circle cx="107" cy="64" r="3" fill="#c084fc" stroke="#faf5ff" stroke-width="0.9" />
          <circle cx="60" cy="111" r="3" fill="#2dd4bf" stroke="#f0fdfa" stroke-width="0.9" />
          <circle cx="13" cy="64" r="3" fill="#c084fc" stroke="#faf5ff" stroke-width="0.9" />
          <circle cx="27" cy="31" r="2" fill="#e9d5ff" />
          <circle cx="93" cy="31" r="2" fill="#99f6e4" />
          <circle cx="93" cy="97" r="2" fill="#e9d5ff" />
          <circle cx="27" cy="97" r="2" fill="#99f6e4" />
        </g>`,
        front: `<g class="pet-acc-effect pet-eff-sparks">
          <path d="${star4(20, 78, 6.2, 1.7)}" fill="#c084fc" stroke="#faf5ff" stroke-width="0.6" />
          <path d="${star4(99, 34, 5.4, 1.5)}" fill="#2dd4bf" stroke="#f0fdfa" stroke-width="0.6" />
          <path d="M90 91 l3 -4 l3 4 l-3 4 z" fill="#d8b4fe" opacity="0.92" />
          <path d="M26 24 l2.4 -3.2 l2.4 3.2 l-2.4 3.2 z" fill="#5eead4" opacity="0.9" />
          <circle cx="104" cy="76" r="1.6" fill="#e9d5ff" />
          <circle cx="16" cy="46" r="1.5" fill="#99f6e4" />
        </g>`,
      };
    }
    case 'effect_rainbow': {
      const rbg = nextId('rbw_g');
      return {
        back: `<g class="pet-acc-effect pet-eff-rainbow">
          <defs>
            <linearGradient id="${rbg}" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#f472b6" />
              <stop offset="25%" stop-color="#fbbf24" />
              <stop offset="52%" stop-color="#34d399" />
              <stop offset="76%" stop-color="#38bdf8" />
              <stop offset="100%" stop-color="#a78bfa" />
            </linearGradient>
          </defs>
          <circle cx="60" cy="64" r="49" fill="none" stroke="url(#${rbg})" stroke-width="3.6" stroke-dasharray="22 8" stroke-linecap="round" opacity="0.76" />
          <circle cx="60" cy="64" r="42.5" fill="none" stroke="url(#${rbg})" stroke-width="2.1" stroke-dasharray="10 10 3 10" stroke-linecap="round" opacity="0.9" />
          <circle cx="60" cy="64" r="36.5" fill="none" stroke="#fef08a" stroke-width="1" stroke-dasharray="3 11" stroke-linecap="round" opacity="0.65" />
        </g>`,
        front: `<g class="pet-acc-effect pet-eff-sparks">
          <path d="${star4(19, 31, 7.6, 2.0)}" fill="#fde047" stroke="#fefce8" stroke-width="0.6" />
          <path d="${star4(100, 77, 6.8, 1.8)}" fill="#f472b6" stroke="#fdf2f8" stroke-width="0.6" />
          <path d="${star4(94, 24, 5.2, 1.4)}" fill="#38bdf8" stroke="#f0f9ff" stroke-width="0.5" />
          <path d="${star4(26, 91, 5.0, 1.3)}" fill="#34d399" stroke="#ecfdf5" stroke-width="0.5" />
          <circle cx="13" cy="62" r="2.2" fill="#a78bfa" />
          <circle cx="107" cy="50" r="2.0" fill="#fbbf24" />
          <circle cx="76" cy="14" r="1.7" fill="#fda4af" />
          <circle cx="44" cy="102" r="1.8" fill="#7dd3fc" />
        </g>`,
      };
    }
    case 'effect_vortex': {
      const vg = nextId('vtx_g');
      return {
        back: `<g class="pet-acc-effect pet-eff-vortex">
          <defs>
            <linearGradient id="${vg}" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#f472b6" />
              <stop offset="50%" stop-color="#a855f7" />
              <stop offset="100%" stop-color="#38bdf8" />
            </linearGradient>
          </defs>
          <circle cx="60" cy="64" r="49" fill="none" stroke="url(#${vg})" stroke-width="3.2" stroke-dasharray="22 10 8 10" stroke-linecap="round" opacity="0.82" />
          <circle cx="60" cy="64" r="42" fill="none" stroke="#38bdf8" stroke-width="2" stroke-dasharray="14 10" stroke-linecap="round" opacity="0.78" />
          <circle cx="60" cy="64" r="35.5" fill="none" stroke="#f472b6" stroke-width="1.3" stroke-dasharray="6 9" stroke-linecap="round" opacity="0.64" />
          <path d="M18 52 C26 24 62 12 88 26" fill="none" stroke="#e879f9" stroke-width="1.8" stroke-linecap="round" opacity="0.72" />
          <path d="M102 76 C94 104 58 116 32 102" fill="none" stroke="#7dd3fc" stroke-width="1.8" stroke-linecap="round" opacity="0.72" />
        </g>`,
        front: `<g class="pet-acc-effect pet-eff-orbit">
          <path class="pet-aura-orbit-flow is-rev" d="M106,75 A47,14.5 0 0,1 14,75" fill="none" stroke="#ec4899" stroke-width="4.2" stroke-linecap="round" opacity="0.24" />
          <path class="pet-aura-orbit-flow is-rev" d="M106,75 A47,14.5 0 0,1 14,75" fill="none" stroke="#f472b6" stroke-width="2.1" stroke-dasharray="12 7" stroke-linecap="round" opacity="0.9" />
          <path class="pet-aura-orbit-flow" d="M16,52 A44,12 0 0,1 104,52" fill="none" stroke="#7dd3fc" stroke-width="1.5" stroke-dasharray="8 8" stroke-linecap="round" opacity="0.72" />
          <path d="${star4(22, 38, 5.2, 1.4)}" fill="#38bdf8" stroke="#e0f2fe" stroke-width="0.5" />
          <path d="${star4(100, 56, 4.8, 1.3)}" fill="#f472b6" stroke="#fdf2f8" stroke-width="0.5" />
          <circle cx="88" cy="24" r="2.2" fill="#e879f9" />
          <circle cx="30" cy="96" r="2.1" fill="#7dd3fc" />
        </g>`,
      };
    }
    case 'effect_xmas_snow': {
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
    case 'effect_xmas_lights': {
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
    default:
      return { back: '', front: '' };
  }
}
