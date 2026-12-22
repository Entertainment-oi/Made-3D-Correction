export function renderBodyMarkup(species, mood, uid, colorPalette = null, isStatic = false) {
  const isOff = mood === 'off';
  const disableMotion = isOff || isStatic;
  const hasColor = !isOff && colorPalette && colorPalette.primary;
  const p = isOff ? '#525866' : hasColor ? colorPalette.primary : species.primary;
  const s = isOff ? '#757d8c' : hasColor ? colorPalette.secondary : species.secondary;
  const c = isOff ? '#9aa2b0' : hasColor ? colorPalette.core : species.core;
  const g1 = `${uid}_g1`;
  const g2 = `${uid}_g2`;

  switch (species.id) {
    // ── COMMON ─────────────────────────────────────────────────────────────
    case 'llamita': {
      const fBase = isOff ? '#3d424d' : hasColor ? p : '#b91c00';
      return {
        faceY: 74,
        defs: `
          <linearGradient id="${g1}" x1="60" y1="108" x2="60" y2="10" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${fBase}" />
            <stop offset="45%" stop-color="${p}" />
            <stop offset="100%" stop-color="${s}" />
          </linearGradient>
          <linearGradient id="${g2}" x1="60" y1="104" x2="60" y2="34" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${p}" />
            <stop offset="52%" stop-color="${s}" />
            <stop offset="100%" stop-color="${c}" />
          </linearGradient>
        `,
        body: `
          <g class="pet-flame-body">
            <ellipse cx="60" cy="100" rx="28" ry="8" fill="${s}" opacity="${isOff ? '0.08' : '0.24'}" />
            <path class="pet-flame-outer" d="M60 11 C68 26 78 35 84 44 C85 37 87 34 89 36 C93 46 96 56 95 69 C94 92 81 106 60 107 C39 106 25 92 25 69 C25 54 31 44 37 35 C38 41 42 44 45 45 C42 35 45 25 51 19 C52 27 55 31 56 32 C55 23 57 16 60 11 Z" fill="url(#${g1})" stroke="${fBase}" stroke-width="1.4" stroke-linejoin="round" />
            <path class="pet-flame-inner" d="M61 36 C68 50 82 61 83 78 C84 96 73 103 60 104 C47 103 36 95 38 77 C40 61 52 49 61 36 Z" fill="url(#${g2})" />
            <ellipse cx="60" cy="86" rx="14" ry="12" fill="${c}" opacity="${isOff ? '0.22' : '0.52'}" />
            <ellipse cx="47" cy="63" rx="5" ry="9.5" transform="rotate(18 47 63)" fill="#fff" opacity="0.28" />
            <circle cx="43" cy="79" r="2.2" fill="#fff" opacity="0.24" />
            ${isOff ? `<path class="pet-smoke" d="M56 26 Q48 16 58 8 Q66 2 58 -6" fill="none" stroke="rgba(180,190,210,0.55)" stroke-width="3" stroke-linecap="round" />` : `<circle class="pet-aura-mote" cx="27" cy="36" r="2.8" fill="${s}" /><circle class="pet-aura-mote is-delay" cx="93" cy="30" r="2.4" fill="${c}" /><path class="pet-aura-mote" d="M84 17 l1.2 -3 l1.2 3 l3 1.2 l-3 1.2 l-1.2 3 l-1.2 -3 l-3 -1.2 z" fill="${s}" opacity="0.88" />`}
          </g>
        `,
      };
    }

    case 'cubito': {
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

    case 'chispa': {
      const dark = isOff ? '#3d424d' : hasColor ? p : '#9a3412';
      return {
        faceY: 71,
        defs: `
          <radialGradient id="${g1}" cx="46%" cy="38%" r="64%">
            <stop offset="0%" stop-color="${c}" />
            <stop offset="52%" stop-color="${s}" />
            <stop offset="100%" stop-color="${p}" />
          </radialGradient>
        `,
        body: `
          <ellipse cx="44" cy="101" rx="7" ry="4" fill="${dark}" />
          <ellipse cx="76" cy="101" rx="7" ry="4" fill="${dark}" />
          <path d="M27 72 Q15 65 20 55 Q27 60 32 66 Z" fill="${p}" stroke="${dark}" stroke-width="1.2" stroke-linejoin="round" />
          <path d="M93 72 Q105 65 100 55 Q93 60 88 66 Z" fill="${p}" stroke="${dark}" stroke-width="1.2" stroke-linejoin="round" />
          <path class="pet-flame-outer" d="M60 12 Q67 27 76 34 Q82 28 84 34 Q86 44 96 52 Q87 62 92 75 Q85 83 84 94 Q72 95 60 103 Q48 95 36 94 Q35 83 28 75 Q33 62 24 52 Q34 44 36 34 Q38 28 44 34 Q53 27 60 12 Z" fill="url(#${g1})" stroke="${dark}" stroke-width="1.8" stroke-linejoin="round" />
          <ellipse cx="60" cy="73" rx="22" ry="19" fill="${c}" opacity="0.62" />
          <ellipse cx="48" cy="54" rx="6" ry="3.2" transform="rotate(-24 48 54)" fill="#fff" opacity="0.52" />
          ${isOff ? '' : `<circle class="pet-aura-mote" cx="24" cy="28" r="2.6" fill="${s}" /><circle class="pet-aura-mote is-delay" cx="96" cy="26" r="2.4" fill="${c}" /><path d="M88 14 l1.4 -3.4 l1.4 3.4 l3.4 1.4 l-3.4 1.4 l-1.4 3.4 l-1.4 -3.4 l-3.4 -1.4 z" fill="${s}" />`}
        `,
      };
    }

    case 'guijarro': {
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

    case 'brotesito': {
      const dark = isOff ? '#374151' : hasColor ? p : '#365314';
      const leaf1 = isOff ? '#64748b' : '#4ade80';
      const leaf2 = isOff ? '#94a3b8' : '#a3e635';
      return {
        faceY: 71,
        defs: `
          <radialGradient id="${g1}" cx="38%" cy="32%" r="68%">
            <stop offset="0%" stop-color="${c}" />
            <stop offset="52%" stop-color="${s}" />
            <stop offset="100%" stop-color="${p}" />
          </radialGradient>
        `,
        body: `
          <path d="M60 40 C60 28 58 23 56 19" fill="none" stroke="${dark}" stroke-width="4" stroke-linecap="round" />
          <path d="M58 26 C44 12 30 16 32 26 C35 34 49 32 58 26 Z" fill="${leaf1}" stroke="${dark}" stroke-width="1.5" stroke-linejoin="round" />
          <path d="M38 23 Q47 22 54 25" fill="none" stroke="${c}" stroke-width="1.2" stroke-linecap="round" opacity="0.65" />
          <path d="M59 24 C73 10 88 15 86 25 C83 33 68 31 59 24 Z" fill="${leaf2}" stroke="${dark}" stroke-width="1.5" stroke-linejoin="round" />
          <path d="M80 22 Q71 21 63 23" fill="none" stroke="#fff" stroke-width="1.2" stroke-linecap="round" opacity="0.65" />
          <path d="M29 74 Q19 67 21 59 Q28 62 32 69 Z" fill="${leaf1}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" />
          <path d="M91 74 Q101 67 99 59 Q92 62 88 69 Z" fill="${leaf1}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" />
          <ellipse cx="44" cy="100" rx="8" ry="4.5" fill="${isOff ? '#525866' : '#78350f'}" />
          <ellipse cx="76" cy="100" rx="8" ry="4.5" fill="${isOff ? '#525866' : '#78350f'}" />
          <path d="M35 83 H85 L79 103 H41 Z" fill="${isOff ? '#64748b' : '#c2410c'}" stroke="${isOff ? '#334155' : '#7c2d12'}" stroke-width="1.7" stroke-linejoin="round" />
          <rect x="31" y="79" width="58" height="8" rx="4" fill="${isOff ? '#94a3b8' : '#ea580c'}" stroke="${isOff ? '#334155' : '#7c2d12'}" stroke-width="1.6" />
          <circle cx="60" cy="64" r="27" fill="url(#${g1})" stroke="${dark}" stroke-width="1.8" />
          <ellipse cx="48" cy="49" rx="8.5" ry="4.2" transform="rotate(-24 48 49)" fill="#fff" opacity="0.38" />
          ${isOff ? '' : `<circle cx="91" cy="36" r="2.2" fill="#d9f99d" opacity="0.9" /><circle cx="24" cy="42" r="1.9" fill="#bbf7d0" opacity="0.85" />`}
        `,
      };
    }

    case 'pingui': {
      const dark = isOff ? '#1f2937' : hasColor ? p : '#1e293b';
      const beak = isOff ? '#94a3b8' : '#f59e0b';
      const beakEdge = isOff ? '#475569' : '#b45309';
      return {
        faceY: 61,
        defs: `
          <linearGradient id="${g1}" x1="60" y1="22" x2="60" y2="104" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${s}" />
            <stop offset="68%" stop-color="${p}" />
            <stop offset="100%" stop-color="${dark}" />
          </linearGradient>
        `,
        body: `
          <ellipse cx="44" cy="101" rx="10" ry="5" fill="${beak}" stroke="${beakEdge}" stroke-width="1.4" />
          <ellipse cx="76" cy="101" rx="10" ry="5" fill="${beak}" stroke="${beakEdge}" stroke-width="1.4" />
          <path d="M29 63 C16 68 14 84 25 91 C32 85 34 74 34 67 Z" fill="${p}" stroke="${dark}" stroke-width="1.6" stroke-linejoin="round" />
          <path d="M91 63 C104 68 106 84 95 91 C88 85 86 74 86 67 Z" fill="${p}" stroke="${dark}" stroke-width="1.6" stroke-linejoin="round" />
          <path d="M53 31 Q57 18 62 27 Q66 20 69 31 Z" fill="${p}" stroke="${dark}" stroke-width="1.4" stroke-linejoin="round" />
          <ellipse cx="60" cy="66" rx="31" ry="36" fill="url(#${g1})" stroke="${dark}" stroke-width="1.9" />
          <path d="M60 44 C49 38 36 46 37 64 C37 85 46 99 60 100 C74 99 83 85 83 64 C84 46 71 38 60 44 Z" fill="${c}" />
          <ellipse cx="46" cy="39" rx="7.5" ry="3.8" transform="rotate(-24 46 39)" fill="#fff" opacity="0.28" />
          <path d="M35 79 Q60 89 85 79 Q87 84 82 87 Q60 94 38 87 Q33 84 35 79 Z" fill="${isOff ? '#64748b' : '#38bdf8'}" stroke="${isOff ? '#334155' : '#0369a1'}" stroke-width="1.3" stroke-linejoin="round" />
          <path d="M72 82 L79 97 L70 98 L65 84 Z" fill="${isOff ? '#475569' : '#0284c7'}" stroke="${isOff ? '#334155' : '#075985'}" stroke-width="1.2" stroke-linejoin="round" />
        `,
        overlay: `
          <path d="M53.5 66 Q60 62 66.5 66 Q60 73.5 53.5 66 Z" fill="${beak}" stroke="${beakEdge}" stroke-width="1.3" stroke-linejoin="round" />
          <ellipse cx="58" cy="65.6" rx="2" ry="0.9" fill="#fef3c7" opacity="0.72" />
        `,
      };
    }

    case 'slime_azul': {
      const dark = isOff ? '#334155' : hasColor ? p : '#1d4ed8';
      return {
        faceY: 73,
        defs: `
          <radialGradient id="${g1}" cx="38%" cy="30%" r="72%">
            <stop offset="0%" stop-color="${c}" />
            <stop offset="44%" stop-color="${s}" />
            <stop offset="100%" stop-color="${p}" />
          </radialGradient>
        `,
        body: `
          <ellipse cx="60" cy="102" rx="40" ry="6.5" fill="${p}" opacity="0.34" />
          <path d="M18 85 C18 47 37 31 60 31 C83 31 102 47 102 85 C103 97 93 103 83 101 Q72 106 60 101 Q48 106 37 101 C27 103 17 97 18 85 Z" fill="url(#${g1})" stroke="${dark}" stroke-width="1.9" />
          <path d="M27 89 C38 98 82 98 93 89 C90 96 76 101 60 100 C44 101 30 96 27 89 Z" fill="#fff" opacity="0.22" />
          <ellipse cx="42" cy="50" rx="11.5" ry="5.5" transform="rotate(-24 42 50)" fill="#fff" opacity="0.54" />
          <circle cx="32" cy="63" r="3" fill="#fff" opacity="0.44" />
          <circle cx="85" cy="84" r="5" fill="${c}" opacity="0.36" stroke="#fff" stroke-width="0.9" stroke-opacity="0.48" />
          <circle cx="78" cy="93" r="2.8" fill="#fff" opacity="0.34" />
          <circle cx="33" cy="88" r="2.4" fill="#fff" opacity="0.28" />
          ${isOff ? '' : `<circle class="pet-aura-mote" cx="22" cy="36" r="4.2" fill="${s}" opacity="0.82" stroke="#fff" stroke-width="1" stroke-opacity="0.55" /><circle class="pet-aura-mote is-delay" cx="98" cy="44" r="3.2" fill="${c}" opacity="0.86" />`}
        `,
      };
    }

    case 'gatito_box': {
      const catDark = isOff ? '#373c46' : hasColor ? p : '#7c2d12';
      const catFur = isOff ? '#646b78' : hasColor ? s : '#fdba74';
      const catDeep = isOff ? '#4a505c' : hasColor ? p : '#ea580c';
      const catCream = isOff ? '#cbd5e1' : hasColor ? c : '#fff7ed';
      const innerEar = isOff ? '#94a3b8' : '#fda4af';
      const collarCol = isOff ? '#64748b' : '#0ea5e9';
      const gTail = `${uid}_cat_tail`;
      return {
        faceY: 66,
        defs: `
          <linearGradient id="${g1}" x1="60" y1="28" x2="60" y2="96" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${catFur}" />
            <stop offset="58%" stop-color="${p}" />
            <stop offset="100%" stop-color="${catDeep}" />
          </linearGradient>
          <linearGradient id="${g2}" x1="60" y1="62" x2="60" y2="105" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${catCream}" />
            <stop offset="100%" stop-color="${isOff ? '#9aa2b0' : '#ffedd5'}" />
          </linearGradient>
          <linearGradient id="${gTail}" x1="78" y1="92" x2="112" y2="38" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${catDeep}" />
            <stop offset="55%" stop-color="${catFur}" />
            <stop offset="100%" stop-color="${catCream}" />
          </linearGradient>
        `,
        body: `
          <g class="pet-cat">
            <g class="pet-cat-tail">
              <path d="M77 91 C97 95 113 79 110 56 C109 47 103 42 98 46 C94 49 95 56 97 64 C98 73 91 81 74 82 Z" fill="url(#${gTail})" stroke="${catDark}" stroke-width="1.4" stroke-linejoin="round" />
              <path d="M97 60 Q103 57 109 61 M96 71 Q102 69 107 74" fill="none" stroke="${catDark}" stroke-width="2.1" stroke-linecap="round" opacity="0.46" />
              <path d="M98 46 C103 42 109 47 110 56 C105 56 101 53 96 54 C95 50 96 47 98 46 Z" fill="${catCream}" />
            </g>

            <path d="M30 56 C23 41 21 23 26 17 C33 15 45 25 52 38 Z" fill="url(#${g1})" stroke="${catDark}" stroke-width="1.4" stroke-linejoin="round" />
            <path d="M32 49 C29 38 29 30 32 27 C36 29 42 35 46 41 Z" fill="${innerEar}" opacity="0.92" />
            <path d="M32 46 Q36 42 35 37 Q40 40 42 44 Z" fill="${catCream}" opacity="0.58" />

            <path d="M90 56 C97 41 99 23 94 17 C87 15 75 25 68 38 Z" fill="url(#${g1})" stroke="${catDark}" stroke-width="1.4" stroke-linejoin="round" />
            <path d="M88 49 C91 38 91 30 88 27 C84 29 78 35 74 41 Z" fill="${innerEar}" opacity="0.92" />
            <path d="M88 46 Q84 42 85 37 Q80 40 78 44 Z" fill="${catCream}" opacity="0.58" />

            <path d="M36 96 C36 85 45 78 60 78 C75 78 84 85 84 96 C84 103 74 105 60 105 C46 105 36 103 36 96 Z" fill="${catDeep}" stroke="${catDark}" stroke-width="1.3" />
            <ellipse cx="60" cy="96" rx="14.5" ry="8.5" fill="${catCream}" opacity="0.95" />
            <ellipse cx="44" cy="101.5" rx="7.5" ry="4.4" fill="${catCream}" stroke="${catDark}" stroke-width="1.3" />
            <ellipse cx="76" cy="101.5" rx="7.5" ry="4.4" fill="${catCream}" stroke="${catDark}" stroke-width="1.3" />
            <path d="M41.5 101.5 V103.5 M46.5 101.5 V103.5 M73.5 101.5 V103.5 M78.5 101.5 V103.5" stroke="${catDark}" stroke-width="1" stroke-linecap="round" opacity="0.5" />

            <path d="M40 82 Q60 91 80 82" fill="none" stroke="${collarCol}" stroke-width="4.5" stroke-linecap="round" />
            <circle cx="60" cy="87.5" r="4.4" fill="${isOff ? '#94a3b8' : '#fbbf24'}" stroke="${isOff ? '#334155' : '#92400e'}" stroke-width="1.2" />
            <circle cx="60" cy="88.8" r="1.1" fill="#78350f" />

            <path d="M60 32 C78 32 90 42 93 56 C99 63 99 72 92 78 C84 88 72 93 60 93 C48 93 36 88 28 78 C21 72 21 63 27 56 C30 42 42 32 60 32 Z" fill="url(#${g1})" stroke="${catDark}" stroke-width="1.4" stroke-linejoin="round" />

            <path d="M53 34 L57 27 L61 33 L65 28 L67 34 Z" fill="${catFur}" stroke="${catDark}" stroke-width="1" stroke-linejoin="round" />
            <path d="M51 37 Q52 44 54 47 M60 35 V48 M69 37 Q68 44 66 47" stroke="${catDark}" stroke-width="2.5" stroke-linecap="round" opacity="0.48" />
            <ellipse cx="45" cy="47" rx="8.5" ry="4.2" transform="rotate(-22 45 47)" fill="#fff" opacity="0.26" />

            <path d="M27 69 C36 69 44 74 50 74 C55 74 57 69 60 69 C63 69 65 74 70 74 C76 74 84 69 93 69 C92 78 82 90 60 91 C38 90 28 78 27 69 Z" fill="url(#${g2})" opacity="0.96" />

            <path d="M18 67 L32 69 M17 73 L31 73 M102 67 L88 69 M103 73 L89 73" stroke="${catDark}" stroke-width="1.5" stroke-linecap="round" opacity="0.62" />
          </g>
        `,
        overlay: `
          <path d="M56.2 70.4 Q60 68.5 63.8 70.4 Q60 74.8 56.2 70.4 Z" fill="${innerEar}" stroke="${catDark}" stroke-width="0.9" stroke-linejoin="round" />
          <ellipse cx="59" cy="70.3" rx="1.2" ry="0.6" fill="#fff" opacity="0.72" />
        `,
      };
    }

    // ── UNCOMMON ───────────────────────────────────────────────────────────
    case 'esferin': {
      const dark = isOff ? '#373c46' : hasColor ? p : '#1e3a5f';
      return {
        faceY: 66,
        defs: `
          <radialGradient id="${g1}" cx="35%" cy="28%" r="74%">
            <stop offset="0%" stop-color="${c}" />
            <stop offset="46%" stop-color="${s}" />
            <stop offset="100%" stop-color="${p}" />
          </radialGradient>
          <linearGradient id="${g2}" x1="16" y1="66" x2="104" y2="66" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${c}" stop-opacity="0.2" />
            <stop offset="50%" stop-color="#fff" stop-opacity="0.9" />
            <stop offset="100%" stop-color="${s}" stop-opacity="0.25" />
          </linearGradient>
        `,
        body: `
          <g class="pet-sphere">
            ${
              isOff
                ? ''
                : `<g transform="rotate(-16 60 66)">
                     <path d="M16 66 A44 12 0 0 1 104 66" fill="none" stroke="url(#${g2})" stroke-width="2.4" stroke-linecap="round" opacity="0.6" />
                   </g>`
            }
            <!-- Cute little rounded clay feet / stabilizers -->
            <ellipse cx="45" cy="99" rx="7.5" ry="4.5" fill="${p}" stroke="${dark}" stroke-width="1.4" />
            <ellipse cx="75" cy="99" rx="7.5" ry="4.5" fill="${p}" stroke="${dark}" stroke-width="1.4" />
            <!-- Soft floating side gizmo nubs -->
            <circle cx="19" cy="64" r="4.5" fill="${c}" stroke="${dark}" stroke-width="1.3" />
            <circle cx="101" cy="68" r="3.8" fill="${s}" stroke="${dark}" stroke-width="1.3" />
            <!-- Main sculpted sphere body -->
            <circle cx="60" cy="65" r="35" fill="url(#${g1})" stroke="${dark}" stroke-width="1.7" />
            <!-- Latitude & longitude wireframe shimmer -->
            <ellipse cx="60" cy="65" rx="35" ry="11.5" fill="none" stroke="#fff" stroke-opacity="0.2" stroke-width="1.3" stroke-dasharray="4 4" />
            <ellipse cx="60" cy="65" rx="14" ry="35" fill="none" stroke="#fff" stroke-opacity="0.16" stroke-width="1.2" />
            <circle cx="60" cy="30" r="2.8" fill="#fff" stroke="${dark}" stroke-width="1" opacity="0.9" />
            <!-- Soft under-rim light & glossy highlights -->
            <path d="M36 86 Q60 96 84 86" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" opacity="0.34" />
            <ellipse cx="45" cy="44" rx="11.5" ry="5.5" transform="rotate(-24 45 44)" fill="#fff" opacity="0.46" />
            <circle cx="34" cy="54" r="2.6" fill="#fff" opacity="0.38" />
            ${
              isOff
                ? ''
                : `<g transform="rotate(-16 60 66)">
                     <path d="M16 66 A44 12 0 0 0 104 66" fill="none" stroke="url(#${g2})" stroke-width="2.6" stroke-linecap="round" opacity="0.82" />
                     <circle cx="96" cy="73" r="3" fill="${c}" stroke="${dark}" stroke-width="1" />
                   </g>
                   <path d="M97 34 L99 28 L101 34 L107 36 L101 38 L99 44 L97 38 L91 36 Z" fill="#fff" opacity="0.82" />`
            }
          </g>
        `,
      };
    }

    case 'prismita': {
      const dark = isOff ? '#373c46' : hasColor ? p : '#4c1d95';
      return {
        faceY: 68,
        defs: `
          <linearGradient id="${g1}" x1="24" y1="16" x2="96" y2="104" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${c}" />
            <stop offset="44%" stop-color="${s}" />
            <stop offset="100%" stop-color="${p}" />
          </linearGradient>
          <radialGradient id="${g2}" cx="50%" cy="56%" r="54%">
            <stop offset="0%" stop-color="#fff" stop-opacity="0.72" />
            <stop offset="100%" stop-color="${c}" stop-opacity="0" />
          </radialGradient>
        `,
        body: `
          <g class="pet-prism">
            <!-- Small flanking crystal cluster shards -->
            <polygon points="28,96 14,76 23,58 34,74" fill="${p}" stroke="${dark}" stroke-width="1.4" stroke-linejoin="round" />
            <polygon points="23,58 28,96 20,76" fill="#fff" opacity="0.22" />
            <polygon points="92,96 106,76 97,58 86,74" fill="${s}" stroke="${dark}" stroke-width="1.4" stroke-linejoin="round" />
            <polygon points="97,58 92,96 100,76" fill="#fff" opacity="0.26" />
            <!-- Main faceted crystal body -->
            <polygon points="60,12 95,43 85,99 60,106 35,99 25,43" fill="url(#${g1})" stroke="${dark}" stroke-width="1.8" stroke-linejoin="round" />
            <!-- Crisp internal refraction planes -->
            <polygon points="60,12 95,43 75,49 60,34" fill="#fff" opacity="0.28" />
            <polygon points="60,12 25,43 45,49 60,34" fill="#fff" opacity="0.16" />
            <polygon points="60,34 75,49 85,99 60,106" fill="${p}" opacity="0.22" />
            <polygon points="45,49 75,49 72,88 60,96 48,88" fill="#fff" opacity="0.2" />
            <circle cx="60" cy="64" r="24" fill="url(#${g2})" />
            <!-- Edge highlights & facets -->
            <path d="M60 14 L60 34 M45 49 L25 43 M75 49 L95 43 M45 49 L35 99 M75 49 L85 99" fill="none" stroke="#fff" stroke-opacity="0.34" stroke-width="1.2" stroke-linejoin="round" />
            <ellipse cx="47" cy="36" rx="7" ry="3.2" transform="rotate(-32 47 36)" fill="#fff" opacity="0.58" />
            ${
              isOff
                ? ''
                : `<path d="M20 34 L22 28 L24 34 L30 36 L24 38 L22 44 L20 38 L14 36 Z" fill="#fff" opacity="0.88" />
                   <path d="M98 28 L99.5 23 L101 28 L106 29.5 L101 31 L99.5 36 L98 31 L93 29.5 Z" fill="${c}" opacity="0.92" />`
            }
          </g>
        `,
      };
    }

    case 'gota': {
      const dark = isOff ? '#373c46' : hasColor ? p : '#0369a1';
      return {
        faceY: 72,
        defs: `
          <radialGradient id="${g1}" cx="38%" cy="34%" r="72%">
            <stop offset="0%" stop-color="#fff" stop-opacity="0.96" />
            <stop offset="28%" stop-color="${c}" />
            <stop offset="68%" stop-color="${s}" />
            <stop offset="100%" stop-color="${p}" />
          </radialGradient>
        `,
        body: `
          <g class="pet-drop">
            <!-- Ground ripple shadow -->
            <ellipse cx="60" cy="103" rx="28" ry="4.5" fill="${s}" opacity="0.26" />
            <!-- Floating micro droplets -->
            <circle cx="24" cy="58" r="4.8" fill="${c}" stroke="${dark}" stroke-width="1.2" />
            <circle cx="22.8" cy="56.6" r="1.4" fill="#fff" opacity="0.75" />
            <circle cx="96" cy="52" r="3.6" fill="${s}" stroke="${dark}" stroke-width="1.1" />
            <circle cx="94" cy="70" r="2.6" fill="${c}" stroke="${dark}" stroke-width="1" opacity="0.9" />
            <!-- Sculpted teardrop with playful top wave curl -->
            <path d="M62 12 C60 22 72 36 84 52 C92 62 96 70 95 79 C94 96 79 104 60 104 C41 104 26 96 25 79 C24 68 30 58 38 48 C48 35 55 24 62 12 Z" fill="url(#${g1})" stroke="${dark}" stroke-width="1.7" stroke-linejoin="round" />
            <!-- Inner translucent swirl & specular refraction -->
            <path d="M35 84 Q58 98 84 84" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" opacity="0.34" />
            <ellipse cx="43" cy="66" rx="5.8" ry="12.5" transform="rotate(18 43 66)" fill="#fff" opacity="0.48" />
            <circle cx="49" cy="48" r="3.2" fill="#fff" opacity="0.62" />
            <circle cx="77" cy="86" r="3.8" fill="${c}" opacity="0.48" />
            <circle cx="72" cy="91" r="2.2" fill="#fff" opacity="0.45" />
          </g>
        `,
      };
    }

    case 'zorrito': {
      const foxTip = isOff ? '#373c46' : hasColor ? p : '#4a1c0a';
      const foxFur = isOff ? '#646b78' : hasColor ? s : '#fb923c';
      const foxDeep = isOff ? '#4a505c' : hasColor ? p : '#c2410c';
      const foxCream = isOff ? '#b6bdc9' : hasColor ? c : '#fff7ed';
      const foxNose = isOff ? '#1f2937' : '#231510';
      const gTail = `${uid}_fox_tail`;
      return {
        faceY: 67,
        defs: `
          <linearGradient id="${g1}" x1="60" y1="30" x2="60" y2="96" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${foxFur}" />
            <stop offset="62%" stop-color="${p}" />
            <stop offset="100%" stop-color="${foxDeep}" />
          </linearGradient>
          <linearGradient id="${g2}" x1="60" y1="62" x2="60" y2="105" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${foxCream}" />
            <stop offset="100%" stop-color="${isOff ? '#9aa2b0' : '#ffedd5'}" />
          </linearGradient>
          <linearGradient id="${gTail}" x1="82" y1="94" x2="112" y2="44" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${foxDeep}" />
            <stop offset="56%" stop-color="${foxFur}" />
            <stop offset="100%" stop-color="${foxFur}" />
          </linearGradient>
        `,
        body: `
          <g class="pet-fox">
            <!-- Fluffy curling tail behind body -->
            <g class="pet-fox-tail">
              <path d="M78 90 C98 94 114 78 112 56 C111 45 103 38 96 42 C90 46 89 56 91 66 C87 72 80 78 72 80 Z" fill="url(#${gTail})" stroke="${foxTip}" stroke-width="1.4" stroke-linejoin="round" />
              <path d="M96 42 C103 38 111 45 112 56 C106 58 102 54 98 58 C94 53 91 55 91 49 C92 45 94 43 96 42 Z" fill="${foxCream}" />
              <path d="M96 76 Q104 71 106 62" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity="0.28" />
            </g>

            <!-- Big expressive pointed fox ears with dark tips & cream inner fur -->
            <path d="M29 56 C22 40 19 21 24 14 C31 12 45 24 53 38 Z" fill="url(#${g1})" stroke="${foxTip}" stroke-width="1.4" stroke-linejoin="round" />
            <path d="M22 25 C21 19 22 15 24 14 C27 13 33 17 38 22 Q29 22 22 25 Z" fill="${foxTip}" />
            <path d="M31 49 C28 38 28 29 31 26 C35 28 42 35 46 41 Z" fill="${foxCream}" opacity="0.95" />
            <path d="M31 46 Q35 41 34 36 Q39 39 42 44 Z" fill="${foxFur}" opacity="0.35" />

            <path d="M91 56 C98 40 101 21 96 14 C89 12 75 24 67 38 Z" fill="url(#${g1})" stroke="${foxTip}" stroke-width="1.4" stroke-linejoin="round" />
            <path d="M98 25 C99 19 98 15 96 14 C93 13 87 17 82 22 Q91 22 98 25 Z" fill="${foxTip}" />
            <path d="M89 49 C92 38 92 29 89 26 C85 28 78 35 74 41 Z" fill="${foxCream}" opacity="0.95" />
            <path d="M89 46 Q85 41 86 36 Q81 39 78 44 Z" fill="${foxFur}" opacity="0.35" />

            <!-- Cozy little fox body & tucked dark-tipped paws -->
            <path d="M36 96 C36 86 46 80 60 80 C74 80 84 86 84 96 C84 103 74 105 60 105 C46 105 36 103 36 96 Z" fill="${foxDeep}" stroke="${foxTip}" stroke-width="1.2" />
            <ellipse cx="60" cy="97" rx="14" ry="8" fill="${foxCream}" opacity="0.95" />
            <ellipse cx="43" cy="102" rx="7.5" ry="4.2" fill="${foxTip}" />
            <ellipse cx="77" cy="102" rx="7.5" ry="4.2" fill="${foxTip}" />

            <!-- Fluffy fox head with cheek tufts -->
            <path d="M60 32 C78 32 90 43 93 58 L100 66 L93 70 L98 76 L87 82 C78 90 68 95 60 95 C52 95 42 90 33 82 L22 76 L27 70 L20 66 L27 58 C30 43 42 32 60 32 Z" fill="url(#${g1})" stroke="${foxTip}" stroke-width="1.4" stroke-linejoin="round" />

            <!-- Cute crown fur tuft -->
            <path d="M52 34 L56 26 L61 32 L65 27 L67 34 Z" fill="${foxFur}" stroke="${foxTip}" stroke-width="1" stroke-linejoin="round" />

            <!-- Soft glossy forehead highlight -->
            <ellipse cx="46" cy="48" rx="9" ry="4.5" transform="rotate(-22 46 48)" fill="#fff" opacity="0.26" />

            <!-- Classic cream fox cheek & muzzle mask -->
            <path d="M22 66 L27 70 L22 76 L33 82 C42 90 52 95 60 95 C68 95 78 90 87 82 L98 76 L93 70 L98 66 C87 68 78 73 71 74 C65 75 63 70 60 70 C57 70 55 75 49 74 C42 73 33 68 22 66 Z" fill="url(#${g2})" />

            <!-- Subtle cheek fluff accent lines -->
            <path d="M28 73 Q34 75 37 78 M92 73 Q86 75 83 78" stroke="${foxFur}" stroke-width="1.2" stroke-linecap="round" opacity="0.28" fill="none" />

            <!-- Adorable glossy dark fox nose -->
            <path d="M56.2 71.2 C58.6 70 61.4 70 63.8 71.2 C64.2 72.5 61.8 75.1 60 75.2 C58.2 75.1 55.8 72.5 56.2 71.2 Z" fill="${foxNose}" />
            <ellipse cx="59" cy="71.6" rx="1.5" ry="0.8" fill="#fff" opacity="0.65" />
            ${
              isOff
                ? ''
                : `<circle cx="19" cy="44" r="2.2" fill="#fef08a" opacity="0.8" />
                   <path d="M103 28 L104.5 24 L106 28 L110 29.5 L106 31 L104.5 35 L103 31 L99 29.5 Z" fill="#fef08a" opacity="0.82" />`
            }
          </g>
        `,
      };
    }

    case 'ranita': {
      const dark = isOff ? '#373c46' : hasColor ? p : '#14532d';
      const belly = isOff ? '#b6bdc9' : hasColor ? c : '#fef9c3';
      return {
        faceY: 69,
        defs: `
          <linearGradient id="${g1}" x1="60" y1="30" x2="60" y2="104" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${s}" />
            <stop offset="68%" stop-color="${p}" />
            <stop offset="100%" stop-color="${dark}" />
          </linearGradient>
        `,
        body: `
          <g class="pet-frog">
            <!-- Webbed back feet -->
            <path d="M24 98 C16 96 15 103 24 104 L40 103 C42 98 34 94 24 98 Z" fill="${p}" stroke="${dark}" stroke-width="1.4" stroke-linejoin="round" />
            <path d="M96 98 C104 96 105 103 96 104 L80 103 C78 98 86 94 96 98 Z" fill="${p}" stroke="${dark}" stroke-width="1.4" stroke-linejoin="round" />
            <!-- Raised cute eye domes with inner glossy tint -->
            <circle cx="38" cy="40" r="14.5" fill="${s}" stroke="${dark}" stroke-width="1.7" />
            <circle cx="38" cy="40" r="8.5" fill="${c}" opacity="0.52" />
            <circle cx="38" cy="40" r="4" fill="${dark}" opacity="0.22" />
            <ellipse cx="33" cy="34" rx="4.5" ry="2.6" transform="rotate(-24 33 34)" fill="#fff" opacity="0.48" />
            <circle cx="82" cy="40" r="14.5" fill="${s}" stroke="${dark}" stroke-width="1.7" />
            <circle cx="82" cy="40" r="8.5" fill="${c}" opacity="0.52" />
            <circle cx="82" cy="40" r="4" fill="${dark}" opacity="0.22" />
            <ellipse cx="77" cy="34" rx="4.5" ry="2.6" transform="rotate(-24 77 34)" fill="#fff" opacity="0.48" />
            <!-- Plump frog body -->
            <path d="M22 72 C22 49 38 38 60 38 C82 38 98 49 98 72 C98 94 82 103 60 103 C38 103 22 94 22 72 Z" fill="url(#${g1})" stroke="${dark}" stroke-width="1.7" />
            <!-- Cute side spots -->
            <ellipse cx="32" cy="60" rx="4.5" ry="3.2" transform="rotate(-20 32 60)" fill="${dark}" opacity="0.2" />
            <ellipse cx="88" cy="60" rx="4.5" ry="3.2" transform="rotate(20 88 60)" fill="${dark}" opacity="0.2" />
            <circle cx="28" cy="70" r="2.2" fill="${dark}" opacity="0.18" />
            <circle cx="92" cy="70" r="2.2" fill="${dark}" opacity="0.18" />
            <!-- Cream belly patch -->
            <ellipse cx="60" cy="87" rx="23" ry="13" fill="${belly}" opacity="0.88" />
            <!-- Cute tucked front paws -->
            <path d="M40 94 Q43 102 49 100 Q52 96 47 91 Z" fill="${s}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" />
            <path d="M80 94 Q77 102 71 100 Q68 96 73 91 Z" fill="${s}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" />
            <!-- Tiny decorative leaf crown accent -->
            <g transform="translate(60, 35)">
              <path d="M0 2 C-6 -8 -14 -4 -8 4 Z" fill="${isOff ? '#64748b' : '#4ade80'}" stroke="${dark}" stroke-width="1.1" stroke-linejoin="round" />
              <path d="M0 2 C6 -8 14 -4 8 4 Z" fill="${isOff ? '#4b5563' : '#22c55e'}" stroke="${dark}" stroke-width="1.1" stroke-linejoin="round" />
            </g>
            <ellipse cx="48" cy="52" rx="8" ry="3.8" transform="rotate(-16 48 52)" fill="#fff" opacity="0.28" />
          </g>
        `,
      };
    }

    case 'cactus': {
      const dark = isOff ? '#373c46' : hasColor ? p : '#14532d';
      const potBase = isOff ? '#525866' : '#c2410c';
      const potRim = isOff ? '#64748b' : '#ea580c';
      const potDark = isOff ? '#334155' : '#7c2d12';
      return {
        faceY: 64,
        defs: `
          <linearGradient id="${g1}" x1="34" y1="24" x2="86" y2="90" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${c}" />
            <stop offset="28%" stop-color="${s}" />
            <stop offset="100%" stop-color="${p}" />
          </linearGradient>
          <linearGradient id="${g2}" x1="36" y1="84" x2="84" y2="106" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${potRim}" />
            <stop offset="100%" stop-color="${potBase}" />
          </linearGradient>
        `,
        body: `
          <g class="pet-cactus">
            <!-- Asymmetrical cute waving cactus arms -->
            <path d="M36 67 H23 C17 67 16 58 20 48" fill="none" stroke="${dark}" stroke-width="14.5" stroke-linecap="round" />
            <path d="M36 67 H23 C17 67 16 58 20 48" fill="none" stroke="${p}" stroke-width="11" stroke-linecap="round" />
            <path d="M21 53 C20 58 21 63 26 64" fill="none" stroke="#fff" stroke-opacity="0.22" stroke-width="2" stroke-linecap="round" />

            <path d="M84 59 H96 C102 59 103 50 99 40" fill="none" stroke="${dark}" stroke-width="14.5" stroke-linecap="round" />
            <path d="M84 59 H96 C102 59 103 50 99 40" fill="none" stroke="${s}" stroke-width="11" stroke-linecap="round" />
            <path d="M97 45 C98 50 97 55 92 56" fill="none" stroke="#fff" stroke-opacity="0.22" stroke-width="2" stroke-linecap="round" />

            <!-- Main ribbed cactus body -->
            <rect x="33" y="27" width="54" height="63" rx="27" fill="url(#${g1})" stroke="${dark}" stroke-width="1.8" />
            <path d="M45 34 Q42 58 45 81 M75 34 Q78 58 75 81 M60 28 V82" stroke="${dark}" stroke-opacity="0.22" stroke-width="1.6" stroke-linecap="round" fill="none" />
            <path d="M38 40 L34 38 M36 56 L31 55 M82 40 L86 38 M84 56 L89 55 M46 35 L45 31 M74 35 L75 31" stroke="${c}" stroke-width="1.5" stroke-linecap="round" opacity="0.88" />
            <ellipse cx="47" cy="40" rx="6.5" ry="3.5" transform="rotate(-24 47 40)" fill="#fff" opacity="0.3" />

            <!-- Terracotta pot with rim & stripe -->
            <path d="M37 86 H83 L76 105 H44 Z" fill="url(#${g2})" stroke="${potDark}" stroke-width="1.6" stroke-linejoin="round" />
            <path d="M41 95 H79" stroke="#fed7aa" stroke-width="2.2" opacity="0.48" />
            <rect x="33" y="81" width="54" height="8" rx="4" fill="${potRim}" stroke="${potDark}" stroke-width="1.5" />
            <path d="M39 83.8 H64" stroke="#fff" stroke-width="1.5" stroke-linecap="round" opacity="0.32" />

            <!-- Lush multi-petal cactus blossom -->
            <g transform="translate(60, 23)">
              <circle cx="-7" cy="1" r="4.6" fill="${isOff ? '#757d8c' : '#ec4899'}" stroke="${isOff ? '#475569' : '#9d174d'}" stroke-width="1" />
              <circle cx="7" cy="1" r="4.6" fill="${isOff ? '#757d8c' : '#ec4899'}" stroke="${isOff ? '#475569' : '#9d174d'}" stroke-width="1" />
              <circle cx="-4" cy="-5" r="4.8" fill="${isOff ? '#94a3b8' : '#f472b6'}" stroke="${isOff ? '#475569' : '#9d174d'}" stroke-width="1" />
              <circle cx="4" cy="-5" r="4.8" fill="${isOff ? '#94a3b8' : '#f472b6'}" stroke="${isOff ? '#475569' : '#9d174d'}" stroke-width="1" />
              <circle cx="0" cy="-7" r="4.5" fill="${isOff ? '#94a3b8' : '#fb7185'}" />
              <circle cx="0" cy="-1" r="3.8" fill="${isOff ? '#cbd5e1' : '#fef08a'}" stroke="${isOff ? '#64748b' : '#d97706'}" stroke-width="1" />
            </g>
          </g>
        `,
      };
    }

    case 'abejita': {
      const dark = isOff ? '#373c46' : '#1f2937';
      const wingFill = isOff ? '#94a3b8' : '#e0f2fe';
      const wingEdge = isOff ? '#64748b' : '#7dd3fc';
      return {
        faceY: 66,
        defs: `
          <linearGradient id="${g1}" x1="60" y1="30" x2="60" y2="104" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${c}" />
            <stop offset="30%" stop-color="${s}" />
            <stop offset="100%" stop-color="${p}" />
          </linearGradient>
        `,
        body: `
          <g class="pet-bee">
            <!-- Curled antennae with glowing pollen tips -->
            <path d="M48 39 Q40 22 31 24" fill="none" stroke="${dark}" stroke-width="2.6" stroke-linecap="round" />
            <circle cx="30" cy="24" r="4" fill="${s}" stroke="${dark}" stroke-width="1.3" />
            <path d="M72 39 Q80 22 89 24" fill="none" stroke="${dark}" stroke-width="2.6" stroke-linecap="round" />
            <circle cx="90" cy="24" r="4" fill="${s}" stroke="${dark}" stroke-width="1.3" />
            <!-- Layered translucent veined wings -->
            <g class="pet-wing-l">
              <ellipse cx="26" cy="50" rx="18" ry="10.5" transform="rotate(-24 26 50)" fill="${wingFill}" stroke="${wingEdge}" stroke-width="1.5" opacity="0.92" />
              <path d="M38 54 Q26 49 16 46 M34 56 Q26 54 20 54" stroke="${wingEdge}" stroke-width="1" fill="none" opacity="0.7" />
              <ellipse cx="29" cy="61" rx="10" ry="6" transform="rotate(-8 29 61)" fill="${wingFill}" stroke="${wingEdge}" stroke-width="1.2" opacity="0.78" />
            </g>
            <g class="pet-wing-r">
              <ellipse cx="94" cy="50" rx="18" ry="10.5" transform="rotate(24 94 50)" fill="${wingFill}" stroke="${wingEdge}" stroke-width="1.5" opacity="0.92" />
              <path d="M82 54 Q94 49 104 46 M86 56 Q94 54 100 54" stroke="${wingEdge}" stroke-width="1" fill="none" opacity="0.7" />
              <ellipse cx="91" cy="61" rx="10" ry="6" transform="rotate(8 91 61)" fill="${wingFill}" stroke="${wingEdge}" stroke-width="1.2" opacity="0.78" />
            </g>
            <!-- Cute tiny stinger -->
            <polygon points="56,97 64,97 60,108" fill="${dark}" stroke="${dark}" stroke-width="1" stroke-linejoin="round" />
            <!-- Plump fuzzy bee body -->
            <ellipse cx="60" cy="68" rx="34" ry="30" fill="url(#${g1})" stroke="${dark}" stroke-width="1.7" />
            <!-- Curved bee stripes -->
            <path d="M27 77 Q60 85 93 77 Q92 84 89 86 Q60 93 31 86 Q28 84 27 77 Z" fill="${dark}" opacity="0.86" />
            <path d="M35 89 Q60 96 85 89 Q82 95 75 97 Q60 101 45 97 Q38 95 35 89 Z" fill="${dark}" opacity="0.86" />
            <!-- Fluffy cream collar / neck ruff -->
            <path d="M37 42 Q44 37 50 41 Q55 36 60 40 Q65 36 70 41 Q76 37 83 42 Q76 47 68 45 Q60 48 52 45 Q44 47 37 42 Z" fill="${c}" opacity="0.72" />
            <ellipse cx="46" cy="50" rx="9.5" ry="4.4" transform="rotate(-22 46 50)" fill="#fff" opacity="0.38" />
            ${
              isOff
                ? ''
                : `<circle cx="16" cy="36" r="2.2" fill="#fef08a" opacity="0.9" />
                   <circle cx="104" cy="38" r="1.9" fill="#fde047" opacity="0.85" />`
            }
          </g>
        `,
      };
    }

    case 'estrella_mar': {
      const dark = isOff ? '#373c46' : hasColor ? p : '#9a3412';
      return {
        faceY: 66,
        defs: `
          <radialGradient id="${g1}" cx="46%" cy="40%" r="64%">
            <stop offset="0%" stop-color="${c}" />
            <stop offset="52%" stop-color="${s}" />
            <stop offset="100%" stop-color="${p}" />
          </radialGradient>
        `,
        body: `
          <g class="pet-starfish">
            <!-- Smooth chubby rounded starfish silhouette -->
            <path d="M60 13 C66 13 70 34 74 41 C80 43 103 40 105 47 C107 53 87 64 84 71 C85 78 96 99 90 103 C84 107 67 91 60 90 C53 91 36 107 30 103 C24 99 35 78 36 71 C33 64 13 53 15 47 C17 40 40 43 46 41 C50 34 54 13 60 13 Z" fill="url(#${g1})" stroke="${dark}" stroke-width="1.8" stroke-linejoin="round" />
            <!-- Soft luminous inner star sheen -->
            <path d="M60 28 C64 28 66 42 69 47 C73 49 88 47 89 51 C90 55 77 63 75 68 C76 73 83 86 79 88 C75 91 64 80 60 80 C56 80 45 91 41 88 C37 86 44 73 45 68 C43 63 30 55 31 51 C32 47 47 49 51 47 C54 42 56 28 60 28 Z" fill="#fff" opacity="0.18" />
            <!-- Decorative coral texture dots along each arm -->
            <circle cx="60" cy="24" r="2.6" fill="${c}" opacity="0.88" />
            <circle cx="60" cy="34" r="1.9" fill="${c}" opacity="0.72" />
            <circle cx="27" cy="49" r="2.4" fill="${c}" opacity="0.85" />
            <circle cx="36" cy="52" r="1.8" fill="${c}" opacity="0.7" />
            <circle cx="93" cy="49" r="2.4" fill="${c}" opacity="0.85" />
            <circle cx="84" cy="52" r="1.8" fill="${c}" opacity="0.7" />
            <circle cx="36" cy="94" r="2.3" fill="${c}" opacity="0.85" />
            <circle cx="43" cy="86" r="1.8" fill="${c}" opacity="0.7" />
            <circle cx="84" cy="94" r="2.3" fill="${c}" opacity="0.85" />
            <circle cx="77" cy="86" r="1.8" fill="${c}" opacity="0.7" />
            <!-- Tiny pearl shell accent near top-right arm -->
            <circle cx="76" cy="40" r="4" fill="#fff" stroke="${dark}" stroke-width="1" opacity="0.92" />
            <circle cx="74.8" cy="38.8" r="1.2" fill="#e0f2fe" />
            ${
              isOff
                ? ''
                : `<circle cx="22" cy="28" r="3" fill="#e0f2fe" opacity="0.7" stroke="${c}" stroke-width="0.9" />
                   <circle cx="98" cy="26" r="2.2" fill="#fff" opacity="0.78" />`
            }
          </g>
        `,
      };
    }

    // ── RARE ───────────────────────────────────────────────────────────────
    case 'octa': {
      const dark = isOff ? '#373c46' : hasColor ? p : '#0c4a6e';
      return {
        faceY: 66,
        defs: `
          <linearGradient id="${g1}" x1="20" y1="14" x2="100" y2="108" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${c}" />
            <stop offset="48%" stop-color="${s}" />
            <stop offset="100%" stop-color="${p}" />
          </linearGradient>
          <radialGradient id="${g2}" cx="50%" cy="50%" r="55%">
            <stop offset="0%" stop-color="#fff" stop-opacity="0.95" />
            <stop offset="100%" stop-color="${c}" stop-opacity="0.72" />
          </radialGradient>
        `,
        body: `
          <g class="pet-octa">
            <!-- Hovering satellite crystal shards -->
            <polygon points="15,44 21,36 24,47 18,54" fill="${s}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" />
            <polygon points="105,44 99,36 96,47 102,54" fill="${c}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" />
            <polygon points="19,86 24,80 26,89 21,93" fill="${c}" stroke="${dark}" stroke-width="1.1" stroke-linejoin="round" opacity="0.88" />
            <polygon points="101,86 96,80 94,89 99,93" fill="${s}" stroke="${dark}" stroke-width="1.1" stroke-linejoin="round" opacity="0.88" />
            <!-- Main beveled octahedron shell -->
            <polygon points="60,12 98,64 60,108 22,64" fill="url(#${g1})" stroke="${dark}" stroke-width="2" stroke-linejoin="round" />
            <!-- 3D facet shading -->
            <polygon points="60,12 98,64 60,64" fill="#fff" opacity="0.22" />
            <polygon points="60,12 22,64 60,64" fill="#fff" opacity="0.08" />
            <polygon points="60,108 98,64 60,64" fill="${dark}" opacity="0.24" />
            <polygon points="60,108 22,64 60,64" fill="${dark}" opacity="0.1" />
            <!-- Wireframe facet ribs -->
            <path d="M60 12 L60 108 M22 64 L98 64 M41 38 L79 38 M41 90 L79 90" fill="none" stroke="#fff" stroke-opacity="0.28" stroke-width="1.2" />
            <!-- Clean bright central visor plate for sharp face contrast -->
            <path d="M40 50 Q60 44 80 50 Q86 64 80 78 Q60 84 40 78 Q34 64 40 50 Z" fill="url(#${g2})" stroke="${dark}" stroke-width="1.4" opacity="0.96" />
            <path d="M45 53 Q60 49 74 53" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity="0.65" />
            <!-- Glowing vertex nodes -->
            <circle cx="60" cy="12" r="3" fill="#fff" stroke="${dark}" stroke-width="1.1" />
            <circle cx="22" cy="64" r="2.8" fill="${c}" stroke="${dark}" stroke-width="1.1" />
            <circle cx="98" cy="64" r="2.8" fill="${c}" stroke="${dark}" stroke-width="1.1" />
            <circle cx="60" cy="108" r="2.8" fill="${s}" stroke="${dark}" stroke-width="1.1" />
          </g>
        `,
      };
    }

    case 'buho': {
      const dark = isOff ? '#373c46' : hasColor ? p : '#312e81';
      const beak = isOff ? '#94a3b8' : '#f59e0b';
      const beakDark = isOff ? '#475569' : '#b45309';
      return {
        faceY: 61,
        defs: `
          <linearGradient id="${g1}" x1="60" y1="22" x2="60" y2="104" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${s}" />
            <stop offset="56%" stop-color="${p}" />
            <stop offset="100%" stop-color="${dark}" />
          </linearGradient>
        `,
        body: `
          <g class="pet-owl">
            <!-- Little perched orange talons -->
            <g fill="${beak}" stroke="${beakDark}" stroke-width="1.1">
              <ellipse cx="43" cy="102" rx="4.2" ry="3.2" />
              <ellipse cx="49" cy="102" rx="4.2" ry="3.2" />
              <ellipse cx="71" cy="102" rx="4.2" ry="3.2" />
              <ellipse cx="77" cy="102" rx="4.2" ry="3.2" />
            </g>
            <!-- Folded feathered wings -->
            <path d="M30 62 C15 69 14 88 28 94 C34 86 36 74 34 62 Z" fill="${p}" stroke="${dark}" stroke-width="1.5" stroke-linejoin="round" />
            <path d="M22 76 Q26 80 30 77 M21 84 Q25 88 29 85" fill="none" stroke="${c}" stroke-opacity="0.45" stroke-width="1.4" stroke-linecap="round" />
            <path d="M90 62 C105 69 106 88 92 94 C86 86 84 74 86 62 Z" fill="${p}" stroke="${dark}" stroke-width="1.5" stroke-linejoin="round" />
            <path d="M98 76 Q94 80 90 77 M99 84 Q95 88 91 85" fill="none" stroke="${c}" stroke-opacity="0.45" stroke-width="1.4" stroke-linecap="round" />
            <!-- Plush feathered ear tufts -->
            <path d="M33 44 C24 34 21 20 26 15 C34 18 45 27 52 36 Z" fill="${p}" stroke="${dark}" stroke-width="1.5" stroke-linejoin="round" />
            <path d="M34 38 C30 30 29 24 31 21 C35 23 41 29 45 34 Z" fill="${s}" opacity="0.72" />
            <path d="M87 44 C96 34 99 20 94 15 C86 18 75 27 68 36 Z" fill="${p}" stroke="${dark}" stroke-width="1.5" stroke-linejoin="round" />
            <path d="M86 38 C90 30 91 24 89 21 C85 23 79 29 75 34 Z" fill="${s}" opacity="0.72" />
            <!-- Round plump owl body -->
            <rect x="26" y="30" width="68" height="71" rx="32" fill="url(#${g1})" stroke="${dark}" stroke-width="1.8" />
            <!-- Soft heart-shaped facial disc -->
            <path d="M60 44 C70 36 86 42 86 58 C86 73 73 77 60 76 C47 77 34 73 34 58 C34 42 50 36 60 44 Z" fill="${c}" opacity="0.95" stroke="${s}" stroke-width="1.2" />
            <!-- Forehead feather diamond tuft -->
            <path d="M55 34 L60 42 L65 34 L60 31 Z" fill="${c}" opacity="0.78" />
            <!-- Soft scalloped belly feathers -->
            <ellipse cx="60" cy="86" rx="22" ry="13.5" fill="${c}" opacity="0.9" />
            <path d="M47 83 Q51 87 55 83 M56 83 Q60 87 64 83 M65 83 Q69 87 73 83 M51 91 Q55.5 95 60 91 M60 91 Q64.5 95 69 91" fill="none" stroke="${p}" stroke-width="1.6" stroke-linecap="round" opacity="0.45" />
            <ellipse cx="43" cy="40" rx="7" ry="3.2" transform="rotate(-24 43 40)" fill="#fff" opacity="0.28" />
          </g>
        `,
        overlay: `
          <path d="M55.5 64.5 Q60 62.5 64.5 64.5 Q62.5 70 60 72 Q57.5 70 55.5 64.5 Z" fill="${beak}" stroke="${beakDark}" stroke-width="1.2" stroke-linejoin="round" />
          <ellipse cx="58.6" cy="65.2" rx="1.3" ry="0.6" fill="#fff" opacity="0.7" />
        `,
      };
    }

    case 'nube': {
      const dark = isOff ? '#475569' : hasColor ? p : '#0284c7';
      const moonFill = isOff ? '#94a3b8' : '#fde047';
      const moonDark = isOff ? '#475569' : '#d97706';
      return {
        faceY: 67,
        defs: `
          <linearGradient id="${g1}" x1="60" y1="24" x2="60" y2="96" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#ffffff" />
            <stop offset="60%" stop-color="${c}" />
            <stop offset="100%" stop-color="${s}" />
          </linearGradient>
        `,
        body: `
          <g class="pet-cloud">
            <!-- Dangling golden crescent charm & floating mini puffs -->
            <circle cx="20" cy="44" r="5" fill="${c}" stroke="${dark}" stroke-width="1.2" opacity="0.88" />
            <circle cx="99" cy="40" r="6" fill="#fff" stroke="${dark}" stroke-width="1.2" opacity="0.92" />
            <circle cx="97" cy="38" r="1.8" fill="#fff" />
            <g transform="translate(88, 22)">
              <path d="M4 -8 A8 8 0 1 0 11 4 A6.2 6.2 0 1 1 4 -8 Z" fill="${moonFill}" stroke="${moonDark}" stroke-width="1.1" stroke-linejoin="round" />
            </g>
            <!-- Fluffy multi-lobe volumetric cloud outline -->
            <g fill="${dark}">
              <circle cx="32" cy="70" r="22.8" />
              <circle cx="88" cy="70" r="22.8" />
              <circle cx="46" cy="48" r="24.5" />
              <circle cx="72" cy="49" r="22.5" />
              <circle cx="60" cy="42" r="19" />
              <rect x="30" y="62" width="60" height="31" rx="15.5" />
            </g>
            <!-- Soft white inner cloud body -->
            <g fill="url(#${g1})">
              <circle cx="32" cy="70" r="21" />
              <circle cx="88" cy="70" r="21" />
              <circle cx="46" cy="48" r="22.7" />
              <circle cx="72" cy="49" r="20.7" />
              <circle cx="60" cy="42" r="17.2" />
              <rect x="30" y="62" width="60" height="29.2" rx="14.6" />
            </g>
            <!-- Fluffy top billow highlights -->
            <path d="M35 42 Q44 33 56 37" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" opacity="0.88" />
            <path d="M68 41 Q76 35 83 42" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" opacity="0.72" />
            <!-- Soft sky-blue under-belly shadow -->
            <path d="M24 81 Q42 90 60 87 Q78 90 96 81 Q88 92 60 92 Q32 92 24 81 Z" fill="${s}" opacity="0.34" />
            <!-- Tiny cute floating rain droplets below -->
            <path d="M40 96 Q36 102 40 105 Q44 102 40 96 Z" fill="${s}" stroke="${dark}" stroke-width="1" />
            <path d="M60 99 Q56.5 104.5 60 107.5 Q63.5 104.5 60 99 Z" fill="${c}" stroke="${dark}" stroke-width="1" />
            <path d="M80 96 Q76 102 80 105 Q84 102 80 96 Z" fill="${s}" stroke="${dark}" stroke-width="1" />
          </g>
        `,
      };
    }

    case 'toroide': {
      const dark = isOff ? '#373c46' : hasColor ? p : '#4c1d95';
      const glaze = isOff ? '#9ca3af' : hasColor ? s : '#f472b6';
      return {
        faceY: 66,
        defs: `
          <radialGradient id="${g1}" cx="38%" cy="30%" r="72%">
            <stop offset="0%" stop-color="${c}" />
            <stop offset="48%" stop-color="${s}" />
            <stop offset="100%" stop-color="${p}" />
          </radialGradient>
          <radialGradient id="${g2}" cx="50%" cy="42%" r="58%">
            <stop offset="0%" stop-color="#fff" />
            <stop offset="72%" stop-color="${c}" />
            <stop offset="100%" stop-color="${s}" />
          </radialGradient>
        `,
        body: `
          <g class="pet-torus">
            ${
              isOff
                ? ''
                : `<g transform="rotate(-14 60 65)">
                     <ellipse class="pet-aura-orbit-flow" cx="60" cy="65" rx="48" ry="15" fill="none" stroke="${c}" stroke-width="1.8" stroke-dasharray="7 10" stroke-linecap="round" opacity="0.6" />
                   </g>`
            }
            <!-- Outer sculpted 3D torus cushion -->
            <circle cx="60" cy="64" r="39" fill="url(#${g1})" stroke="${dark}" stroke-width="1.9" />
            <!-- Subtle torus shading rings -->
            <circle cx="60" cy="64" r="30.5" fill="none" stroke="#fff" stroke-opacity="0.18" stroke-width="3.2" />
            <!-- Scalloped neon glaze drip across upper rim -->
            <path d="M24 55 C28 36 44 25 60 25 C76 25 92 36 96 55 C90 49 84 54 78 48 C72 54 66 46 60 51 C54 46 48 54 42 48 C36 54 30 49 24 55 Z" fill="${glaze}" opacity="0.62" />
            <!-- Floating sprinkle motes on glaze -->
            <rect x="38" y="34" width="6.5" height="2.6" rx="1.3" transform="rotate(-24 38 34)" fill="#fef08a" opacity="0.92" />
            <rect x="74" y="31" width="6.5" height="2.6" rx="1.3" transform="rotate(28 74 31)" fill="#a5f3fc" opacity="0.92" />
            <rect x="57" y="29" width="5.5" height="2.4" rx="1.2" transform="rotate(6 57 29)" fill="#fff" opacity="0.9" />
            <rect x="86" y="42" width="5.5" height="2.4" rx="1.2" transform="rotate(52 86 42)" fill="#fde047" opacity="0.88" />
            <!-- Inner glossy ring rim + bright floating core pearl for crystal-clear eyes -->
            <circle cx="60" cy="64" r="24" fill="${dark}" opacity="0.22" />
            <circle cx="60" cy="64" r="21" fill="url(#${g2})" stroke="${dark}" stroke-width="1.4" />
            <ellipse cx="44" cy="40" rx="11" ry="4.5" transform="rotate(-26 44 40)" fill="#fff" opacity="0.44" />
            <ellipse cx="52" cy="52" rx="6.5" ry="2.8" transform="rotate(-22 52 52)" fill="#fff" opacity="0.58" />
          </g>
        `,
      };
    }

    case 'delfin': {
      const dark = isOff ? '#373c46' : hasColor ? p : '#0c4a6e';
      const belly = isOff ? '#cbd5e1' : hasColor ? c : '#f0f9ff';
      return {
        faceY: 64,
        defs: `
          <radialGradient id="${g1}" cx="38%" cy="32%" r="72%">
            <stop offset="0%" stop-color="${c}" />
            <stop offset="34%" stop-color="${s}" />
            <stop offset="100%" stop-color="${p}" />
          </radialGradient>
        `,
        body: `
          <g class="pet-dolphin">
            <!-- Playful tail fluke sweeping behind right side -->
            <path d="M84 82 C98 84 109 78 112 68 C104 71 99 72 95 75 C101 64 98 55 92 52 C92 61 88 69 78 74 Z" fill="${p}" stroke="${dark}" stroke-width="1.5" stroke-linejoin="round" />
            <!-- Curved dorsal fin -->
            <path d="M49 38 C54 16 68 12 76 26 C68 30 66 36 65 42 Z" fill="${s}" stroke="${dark}" stroke-width="1.5" stroke-linejoin="round" />
            <path d="M56 31 Q62 21 69 24" fill="none" stroke="#fff" stroke-opacity="0.34" stroke-width="1.8" stroke-linecap="round" />
            <!-- Water spout puff above forehead -->
            ${
              isOff
                ? ''
                : `<path d="M46 31 Q42 20 35 20 M46 31 Q49 19 55 18" fill="none" stroke="#e0f2fe" stroke-width="2" stroke-linecap="round" opacity="0.88" />
                   <circle cx="33" cy="20" r="2.2" fill="#fff" opacity="0.9" />
                   <circle cx="57" cy="18" r="1.9" fill="#e0f2fe" opacity="0.85" />`
            }
            <!-- Cute rounded side flippers -->
            <path d="M29 70 C14 76 11 88 22 93 C30 90 34 83 37 77 Z" fill="${p}" stroke="${dark}" stroke-width="1.5" stroke-linejoin="round" />
            <path d="M90 70 C104 76 106 88 95 92 C88 89 84 82 82 77 Z" fill="${p}" stroke="${dark}" stroke-width="1.5" stroke-linejoin="round" />
            <!-- Plump sculpted dolphin body -->
            <ellipse cx="59" cy="67" rx="36" ry="30" fill="url(#${g1})" stroke="${dark}" stroke-width="1.8" />
            <!-- Soft sweeping cream belly -->
            <path d="M28 74 C36 68 48 73 59 73 C70 73 82 68 90 74 C86 89 74 96 59 96 C44 96 32 89 28 74 Z" fill="${belly}" opacity="0.94" />
            <!-- Cute rounded snout hint -->
            <ellipse cx="59" cy="74" rx="12" ry="6.5" fill="${belly}" stroke="${dark}" stroke-width="1.1" opacity="0.9" />
            <ellipse cx="42" cy="48" rx="9.5" ry="4.5" transform="rotate(-24 42 48)" fill="#fff" opacity="0.42" />
            ${
              isOff
                ? ''
                : `<circle cx="19" cy="44" r="3" fill="#e0f2fe" stroke="${c}" stroke-width="1" opacity="0.82" />
                   <circle cx="15" cy="54" r="1.8" fill="#fff" opacity="0.72" />`
            }
          </g>
        `,
      };
    }

    case 'medusa': {
      const dark = isOff ? '#373c46' : hasColor ? p : '#4c1d95';
      return {
        faceY: 55,
        defs: `
          <radialGradient id="${g1}" cx="42%" cy="30%" r="74%">
            <stop offset="0%" stop-color="#fff" stop-opacity="0.92" />
            <stop offset="28%" stop-color="${c}" stop-opacity="0.95" />
            <stop offset="68%" stop-color="${s}" stop-opacity="0.92" />
            <stop offset="100%" stop-color="${p}" stop-opacity="0.96" />
          </radialGradient>
        `,
        body: `
          <g class="pet-jelly">
            <!-- Flowing bioluminescent wavy ribbon tentacles -->
            <g class="pet-tentacles" fill="none" stroke-linecap="round">
              <path d="M35 72 Q26 86 36 102" stroke="${s}" stroke-width="4.4" opacity="0.9" />
              <path d="M47 74 Q39 90 48 106" stroke="${c}" stroke-width="3.6" opacity="0.85" />
              <path d="M60 74 Q56 91 63 107" stroke="${s}" stroke-width="4.8" opacity="0.92" />
              <path d="M73 74 Q81 90 72 106" stroke="${c}" stroke-width="3.6" opacity="0.85" />
              <path d="M85 72 Q94 86 84 102" stroke="${s}" stroke-width="4.4" opacity="0.9" />
              <circle cx="36" cy="102" r="2.6" fill="${c}" />
              <circle cx="48" cy="106" r="2.1" fill="#fff" />
              <circle cx="63" cy="107" r="2.6" fill="${c}" />
              <circle cx="72" cy="106" r="2.1" fill="#fff" />
              <circle cx="84" cy="102" r="2.6" fill="${c}" />
            </g>
            <!-- Translucent under-skirt frill -->
            <path d="M24 68 Q34 79 44 72 Q52 80 60 72 Q68 80 76 72 Q86 79 96 68 Q84 64 60 66 Q36 64 24 68 Z" fill="${c}" stroke="${dark}" stroke-width="1.2" opacity="0.88" />
            <!-- Sculpted glass dome -->
            <path d="M21 66 C21 30 39 16 60 16 C81 16 99 30 99 66 Q86 75 74 68 Q60 76 46 68 Q34 75 21 66 Z" fill="url(#${g1})" stroke="${dark}" stroke-width="1.7" stroke-linejoin="round" />
            <!-- Inner glowing petal ribs -->
            <path d="M60 18 Q48 40 44 65 M60 18 Q72 40 76 65 M60 18 V67" fill="none" stroke="#fff" stroke-opacity="0.26" stroke-width="1.6" stroke-linecap="round" />
            <!-- Glossy dome sheen & bioluminescent spots -->
            <ellipse cx="42" cy="34" rx="10" ry="4.8" transform="rotate(-26 42 34)" fill="#fff" opacity="0.54" />
            <circle cx="78" cy="36" r="4.2" fill="#fff" opacity="0.45" />
            <circle cx="85" cy="46" r="2.5" fill="${c}" opacity="0.72" />
            ${
              isOff
                ? ''
                : `<circle cx="16" cy="40" r="2.8" fill="${c}" opacity="0.72" />
                   <circle cx="104" cy="32" r="2.4" fill="#fff" opacity="0.78" />`
            }
          </g>
        `,
      };
    }

    case 'cristal_loto': {
      const dark = isOff ? '#373c46' : hasColor ? p : '#831843';
      return {
        faceY: 66,
        defs: `
          <linearGradient id="${g1}" x1="60" y1="16" x2="60" y2="104" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#fff" stop-opacity="0.96" />
            <stop offset="32%" stop-color="${c}" />
            <stop offset="76%" stop-color="${s}" />
            <stop offset="100%" stop-color="${p}" />
          </linearGradient>
          <linearGradient id="${g2}" x1="20" y1="42" x2="100" y2="98" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${s}" />
            <stop offset="100%" stop-color="${p}" />
          </linearGradient>
        `,
        body: `
          <g class="pet-lotus">
            <!-- Soft lily-pad water ripple ring -->
            <ellipse cx="60" cy="100" rx="34" ry="5.5" fill="${s}" opacity="0.24" />
            <!-- Back crown petal tips -->
            <path d="M60 88 C36 62 32 34 40 24 C50 30 56 46 60 88 Z" fill="${s}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" opacity="0.88" />
            <path d="M60 88 C84 62 88 34 80 24 C70 30 64 46 60 88 Z" fill="${s}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" opacity="0.88" />
            <!-- Outer wide lotus petals -->
            <path d="M60 98 C24 98 10 74 18 52 C34 54 48 68 60 98 Z" fill="url(#${g2})" stroke="${dark}" stroke-width="1.5" stroke-linejoin="round" />
            <path d="M60 98 C96 98 110 74 102 52 C86 54 72 68 60 98 Z" fill="url(#${g2})" stroke="${dark}" stroke-width="1.5" stroke-linejoin="round" />
            <path d="M60 98 C30 96 18 68 28 38 C42 46 52 64 60 98 Z" fill="${s}" stroke="${dark}" stroke-width="1.4" stroke-linejoin="round" opacity="0.92" />
            <path d="M60 98 C90 96 102 68 92 38 C78 46 68 64 60 98 Z" fill="${s}" stroke="${dark}" stroke-width="1.4" stroke-linejoin="round" opacity="0.92" />
            <!-- Luminous center crystal lotus bud cradling the face -->
            <path d="M60 14 C82 36 88 70 60 100 C32 70 38 36 60 14 Z" fill="url(#${g1})" stroke="${dark}" stroke-width="1.7" stroke-linejoin="round" />
            <!-- Crisp inner crystal facet lines -->
            <path d="M60 14 L60 36 M60 14 L46 46 M60 14 L74 46" fill="none" stroke="#fff" stroke-opacity="0.45" stroke-width="1.2" stroke-linecap="round" />
            <ellipse cx="51" cy="40" rx="5.5" ry="9" transform="rotate(14 51 40)" fill="#fff" opacity="0.45" />
            ${
              isOff
                ? ''
                : `<circle cx="34" cy="24" r="2.2" fill="#fef08a" opacity="0.92" />
                   <circle cx="86" cy="26" r="2" fill="#fef08a" opacity="0.88" />
                   <path d="M60 8 L61.5 4 L63 8 L67 9.5 L63 11 L61.5 15 L60 11 L56 9.5 Z" fill="#fef08a" opacity="0.95" />`
            }
          </g>
        `,
      };
    }

    case 'robotin': {
      const dark = isOff ? '#373c46' : hasColor ? p : '#1e293b';
      const screen = isOff ? '#94a3b8' : hasColor ? c : '#e0f2fe';
      const accent = isOff ? '#64748b' : '#38bdf8';
      return {
        faceY: 64,
        defs: `
          <linearGradient id="${g1}" x1="24" y1="26" x2="96" y2="104" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${s}" />
            <stop offset="56%" stop-color="${p}" />
            <stop offset="100%" stop-color="${dark}" />
          </linearGradient>
          <linearGradient id="${g2}" x1="33" y1="45" x2="87" y2="82" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#ffffff" />
            <stop offset="100%" stop-color="${screen}" />
          </linearGradient>
        `,
        body: `
          <g class="pet-robot">
            <!-- Bouncy coil spring antenna + glowing orb -->
            <path d="M60 33 C55 29 65 26 60 22 C56 19 62 17 60 15" fill="none" stroke="${dark}" stroke-width="3" stroke-linecap="round" />
            <circle cx="60" cy="13" r="5.5" fill="${c}" stroke="${dark}" stroke-width="1.5" />
            <circle cx="58" cy="11.4" r="1.8" fill="#fff" opacity="0.9" />
            <!-- Cute rounded little hovering feet -->
            <ellipse cx="44" cy="101" rx="8.5" ry="4.5" fill="${dark}" stroke="${c}" stroke-width="1.2" />
            <ellipse cx="76" cy="101" rx="8.5" ry="4.5" fill="${dark}" stroke="${c}" stroke-width="1.2" />
            <!-- Headphone ear pods -->
            <rect x="14" y="51" width="13" height="26" rx="6.5" fill="${p}" stroke="${dark}" stroke-width="1.6" />
            <rect x="18" y="57" width="4" height="14" rx="2" fill="${accent}" opacity="0.85" />
            <rect x="93" y="51" width="13" height="26" rx="6.5" fill="${p}" stroke="${dark}" stroke-width="1.6" />
            <rect x="98" y="57" width="4" height="14" rx="2" fill="${accent}" opacity="0.85" />
            <!-- Rounded chibi robot shell -->
            <rect x="25" y="32" width="70" height="68" rx="20" fill="url(#${g1})" stroke="${dark}" stroke-width="1.9" />
            <!-- Glossy helmet highlight -->
            <path d="M36 37 H78" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity="0.34" />
            <!-- Bright recessed glass visor panel -->
            <rect x="33" y="45" width="54" height="36" rx="13" fill="url(#${g2})" stroke="${dark}" stroke-width="1.6" />
            <path d="M40 50 H68" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity="0.72" />
            <!-- Cute chest control panel & status dots -->
            <rect x="44" y="86" width="32" height="9" rx="4.5" fill="${dark}" opacity="0.45" />
            <circle cx="52" cy="90.5" r="2.6" fill="${isOff ? '#64748b' : '#4ade80'}" />
            <circle cx="60" cy="90.5" r="2.6" fill="${isOff ? '#64748b' : '#fde047'}" />
            <circle cx="68" cy="90.5" r="2.6" fill="${isOff ? '#64748b' : '#f472b6'}" />
          </g>
        `,
      };
    }

    // ── STRANGE ────────────────────────────────────────────────────────────
    case 'glitchy': {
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

    case 'alien': {
      const dark = isOff ? '#373c46' : hasColor ? p : '#064e3b';
      const suit = isOff ? '#475569' : '#334155';
      const badge = isOff ? '#94a3b8' : '#fde047';
      return {
        faceY: 63,
        defs: `
          <radialGradient id="${g1}" cx="40%" cy="30%" r="72%">
            <stop offset="0%" stop-color="${c}" />
            <stop offset="48%" stop-color="${s}" />
            <stop offset="100%" stop-color="${p}" />
          </radialGradient>
        `,
        body: `
          <g class="pet-alien">
            <!-- Wavy glowing antennae with aurora orbs -->
            <path d="M43 34 Q36 20 27 17" fill="none" stroke="${dark}" stroke-width="3.2" stroke-linecap="round" />
            <circle cx="26" cy="17" r="6" fill="${s}" stroke="${dark}" stroke-width="1.4" />
            <circle cx="24.2" cy="15" r="2" fill="#fff" opacity="0.82" />
            <path d="M77 34 Q84 20 93 17" fill="none" stroke="${dark}" stroke-width="3.2" stroke-linecap="round" />
            <circle cx="94" cy="17" r="6" fill="${s}" stroke="${dark}" stroke-width="1.4" />
            <circle cx="92.2" cy="15" r="2" fill="#fff" opacity="0.82" />
            <!-- Cute side ear nubs -->
            <ellipse cx="22" cy="60" rx="6.5" ry="11" transform="rotate(-14 22 60)" fill="${p}" stroke="${dark}" stroke-width="1.5" />
            <ellipse cx="98" cy="60" rx="6.5" ry="11" transform="rotate(14 98 60)" fill="${p}" stroke="${dark}" stroke-width="1.5" />
            <!-- Little floating alien arms -->
            <ellipse cx="27" cy="91" rx="7" ry="5" transform="rotate(-24 27 91)" fill="${s}" stroke="${dark}" stroke-width="1.4" />
            <ellipse cx="93" cy="91" rx="7" ry="5" transform="rotate(24 93 91)" fill="${s}" stroke="${dark}" stroke-width="1.4" />
            <!-- Smooth pear-shaped cosmic head & body -->
            <path d="M60 27 C81 27 95 41 95 62 C95 79 84 90 78 98 C73 104 47 104 42 98 C36 90 25 79 25 62 C25 41 39 27 60 27 Z" fill="url(#${g1})" stroke="${dark}" stroke-width="1.8" stroke-linejoin="round" />
            <!-- Forehead cosmic star speckles -->
            <circle cx="60" cy="39" r="2.6" fill="#fff" opacity="0.72" />
            <circle cx="52" cy="43" r="1.6" fill="${c}" opacity="0.8" />
            <circle cx="68" cy="43" r="1.6" fill="${c}" opacity="0.8" />
            <!-- Mini spacesuit collar with golden planet badge -->
            <path d="M36 88 Q60 99 84 88 L81 101 Q60 107 39 101 Z" fill="${suit}" stroke="${dark}" stroke-width="1.5" stroke-linejoin="round" />
            <path d="M38 89 Q60 98 82 89" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" opacity="0.7" />
            <circle cx="60" cy="97" r="4.2" fill="${badge}" stroke="${dark}" stroke-width="1.1" />
            <ellipse cx="60" cy="97" rx="7" ry="1.8" transform="rotate(-18 60 97)" fill="none" stroke="#fff" stroke-width="1.1" opacity="0.9" />
            <ellipse cx="44" cy="45" rx="9" ry="4.5" transform="rotate(-24 44 45)" fill="#fff" opacity="0.38" />
            ${
              isOff
                ? ''
                : `<path d="M14 40 L15.5 35 L17 40 L22 41.5 L17 43 L15.5 48 L14 43 L9 41.5 Z" fill="#fef08a" opacity="0.85" />
                   <circle cx="105" cy="40" r="2.2" fill="${c}" opacity="0.9" />`
            }
          </g>
        `,
      };
    }

    case 'fantasma': {
      const dark = isOff ? '#475569' : hasColor ? p : '#4338ca';
      return {
        faceY: 62,
        defs: `
          <linearGradient id="${g1}" x1="60" y1="16" x2="60" y2="106" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#ffffff" stop-opacity="0.98" />
            <stop offset="48%" stop-color="${c}" stop-opacity="0.95" />
            <stop offset="100%" stop-color="${p}" stop-opacity="0.86" />
          </linearGradient>
        `,
        body: `
          <g class="pet-ghost">
            ${
              isOff
                ? ''
                : `<ellipse cx="60" cy="14" rx="18" ry="4.8" fill="none" stroke="${c}" stroke-width="2" opacity="0.85" />
                   <g transform="translate(100, 34)">
                     <path d="M0 -8 C4 -2 6 2 3 6 C1 9 -3 9 -5 6 C-7 3 -4 -2 0 -8 Z" fill="${s}" stroke="${c}" stroke-width="1" />
                     <circle cx="-1" cy="3" r="2" fill="#fff" opacity="0.9" />
                   </g>`
            }
            <!-- Cute waving ghost arms -->
            <ellipse cx="20" cy="66" rx="10" ry="6" transform="rotate(-32 20 66)" fill="${c}" stroke="${dark}" stroke-width="1.6" />
            <ellipse cx="100" cy="66" rx="10" ry="6" transform="rotate(32 100 66)" fill="${c}" stroke="${dark}" stroke-width="1.6" />
            <!-- Flowing scalloped ethereal body -->
            <path d="M24 61 C24 29 40 19 60 19 C80 19 96 29 96 61 L96 95 C90 88 84 90 79 98 C72 89 66 89 60 99 C54 89 48 89 41 98 C36 90 30 88 24 95 Z" fill="url(#${g1})" stroke="${dark}" stroke-width="1.9" stroke-linejoin="round" />
            <!-- Subtle wireframe contour curves -->
            <path d="M36 33 Q60 41 84 33 M27 52 Q60 60 93 52 M27 79 Q60 88 93 79" fill="none" stroke="${s}" stroke-opacity="0.32" stroke-width="1.3" stroke-dasharray="4 3" />
            <path d="M60 19 Q46 58 43 96 M60 19 Q74 58 77 96" fill="none" stroke="${s}" stroke-opacity="0.22" stroke-width="1.2" />
            <!-- Soft inner forehead gloss -->
            <ellipse cx="44" cy="38" rx="8" ry="4.2" transform="rotate(-24 44 38)" fill="#fff" opacity="0.65" />
            <circle cx="37" cy="48" r="2.2" fill="#fff" opacity="0.55" />
          </g>
        `,
      };
    }

    case 'ojo_astral': {
      const dark = isOff ? '#373c46' : hasColor ? p : '#3b0764';
      const gold = isOff ? '#94a3b8' : '#fde047';
      return {
        faceY: 64,
        defs: `
          <radialGradient id="${g1}" cx="45%" cy="38%" r="68%">
            <stop offset="0%" stop-color="${c}" />
            <stop offset="52%" stop-color="${s}" />
            <stop offset="100%" stop-color="${p}" />
          </radialGradient>
          <radialGradient id="${g2}" cx="50%" cy="44%" r="54%">
            <stop offset="0%" stop-color="#ffffff" />
            <stop offset="76%" stop-color="${c}" />
            <stop offset="100%" stop-color="${s}" />
          </radialGradient>
        `,
        body: `
          <g class="pet-astral-eye">
            <!-- Celestial halo & radiating astro-lashes -->
            ${
              isOff
                ? ''
                : `<g stroke="${gold}" stroke-width="2" stroke-linecap="round" opacity="0.88">
                     <line x1="60" y1="12" x2="60" y2="23" />
                     <line x1="38" y1="20" x2="43" y2="28" />
                     <line x1="82" y1="20" x2="77" y2="28" />
                     <line x1="38" y1="108" x2="43" y2="100" />
                     <line x1="82" y1="108" x2="77" y2="100" />
                     <line x1="60" y1="114" x2="60" y2="105" />
                   </g>
                   <ellipse class="pet-aura-orbit-flow" cx="60" cy="64" rx="49" ry="18" transform="rotate(-14 60 64)" fill="none" stroke="${gold}" stroke-width="1.4" stroke-dasharray="6 10" opacity="0.58" />`
            }
            <!-- Sweeping winged golden crescent brackets -->
            <path d="M12 64 Q24 38 42 36 Q26 49 26 64 Q26 79 42 92 Q24 90 12 64 Z" fill="${gold}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" opacity="0.9" />
            <path d="M108 64 Q96 38 78 36 Q94 49 94 64 Q94 79 78 92 Q96 90 108 64 Z" fill="${gold}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" opacity="0.9" />
            <!-- Almond cosmic eye body -->
            <path d="M17 64 Q60 15 103 64 Q60 113 17 64 Z" fill="url(#${g1})" stroke="${dark}" stroke-width="2" stroke-linejoin="round" />
            <!-- Outer iris ring with starlight marks -->
            <circle cx="60" cy="64" r="30" fill="${p}" stroke="${gold}" stroke-width="1.6" opacity="0.82" />
            <!-- Bright pearl central window for cute clear eyes -->
            <circle cx="60" cy="64" r="24" fill="url(#${g2})" stroke="${dark}" stroke-width="1.4" />
            <ellipse cx="50" cy="48" rx="7.5" ry="3.2" transform="rotate(-24 50 48)" fill="#fff" opacity="0.72" />
            ${
              isOff
                ? ''
                : `<path d="M22 30 L23.5 25 L25 30 L30 31.5 L25 33 L23.5 38 L22 33 L17 31.5 Z" fill="#fef08a" opacity="0.9" />
                   <path d="M98 94 L99.5 89 L101 94 L106 95.5 L101 97 L99.5 102 L98 97 L93 95.5 Z" fill="#fef08a" opacity="0.86" />`
            }
          </g>
        `,
      };
    }

    case 'reloj_warp': {
      const dark = isOff ? '#373c46' : hasColor ? p : '#1e1b4b';
      const brass = isOff ? '#94a3b8' : '#fbbf24';
      const brassDark = isOff ? '#475569' : '#b45309';
      return {
        faceY: 66,
        defs: `
          <linearGradient id="${g1}" x1="20" y1="22" x2="100" y2="104" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${s}" />
            <stop offset="60%" stop-color="${p}" />
            <stop offset="100%" stop-color="${dark}" />
          </linearGradient>
          <radialGradient id="${g2}" cx="50%" cy="40%" r="60%">
            <stop offset="0%" stop-color="#ffffff" />
            <stop offset="80%" stop-color="${c}" />
            <stop offset="100%" stop-color="${s}" />
          </radialGradient>
        `,
        body: `
          <g class="pet-clock">
            <!-- Cute curved alarm-clock feet -->
            <path d="M39 94 L32 104" stroke="${brassDark}" stroke-width="6.5" stroke-linecap="round" />
            <path d="M39 94 L32 104" stroke="${brass}" stroke-width="3.6" stroke-linecap="round" />
            <path d="M81 94 L88 104" stroke="${brassDark}" stroke-width="6.5" stroke-linecap="round" />
            <path d="M81 94 L88 104" stroke="${brass}" stroke-width="3.6" stroke-linecap="round" />
            <!-- Winding crown loop & striker hammer -->
            <rect x="57" y="18" width="6" height="12" rx="3" fill="${brassDark}" />
            <circle cx="60" cy="17" r="6" fill="none" stroke="${brass}" stroke-width="3.2" />
            <!-- Twin retro alarm bells -->
            <path d="M22 36 A13 13 0 0 1 43 21 Z" fill="${brass}" stroke="${brassDark}" stroke-width="1.6" stroke-linejoin="round" />
            <path d="M98 36 A13 13 0 0 0 77 21 Z" fill="${brass}" stroke="${brassDark}" stroke-width="1.6" stroke-linejoin="round" />
            <circle cx="29" cy="24" r="2.2" fill="#fff" opacity="0.7" />
            <circle cx="91" cy="24" r="2.2" fill="#fff" opacity="0.7" />
            <!-- Main clock bezel shell -->
            <circle cx="60" cy="64" r="35.5" fill="url(#${g1})" stroke="${brass}" stroke-width="3.2" />
            <circle cx="60" cy="64" r="36.5" fill="none" stroke="${dark}" stroke-width="1.5" />
            <!-- Bright pearl dial face -->
            <circle cx="60" cy="64" r="28" fill="url(#${g2})" stroke="${dark}" stroke-width="1.4" />
            <!-- Stylized dial tick marks (12, 3, 6, 9 + intermediates) -->
            <g stroke="${dark}" stroke-linecap="round" opacity="0.48">
              <line x1="60" y1="39" x2="60" y2="44" stroke-width="2.2" />
              <line x1="60" y1="84" x2="60" y2="89" stroke-width="2.2" />
              <line x1="35" y1="64" x2="40" y2="64" stroke-width="2.2" />
              <line x1="80" y1="64" x2="85" y2="64" stroke-width="2.2" />
              <line x1="42" y1="46" x2="45" y2="49" stroke-width="1.5" />
              <line x1="78" y1="46" x2="75" y2="49" stroke-width="1.5" />
              <line x1="42" y1="82" x2="45" y2="79" stroke-width="1.5" />
              <line x1="78" y1="82" x2="75" y2="79" stroke-width="1.5" />
            </g>
            <!-- Faint decorative clock hands behind the top-center dial -->
            <line x1="60" y1="64" x2="60" y2="47" stroke="${p}" stroke-width="2.4" stroke-linecap="round" opacity="0.28" />
            <line x1="60" y1="64" x2="73" y2="55" stroke="${s}" stroke-width="2" stroke-linecap="round" opacity="0.32" />
            <ellipse cx="47" cy="48" rx="8" ry="3.8" transform="rotate(-32 47 48)" fill="#fff" opacity="0.58" />
          </g>
        `,
      };
    }

    case 'espora_neon': {
      const dark = isOff ? '#373c46' : hasColor ? p : '#4a044e';
      const stem = isOff ? '#cbd5e1' : hasColor ? c : '#fff7ed';
      const spot = isOff ? '#94a3b8' : '#fef08a';
      return {
        faceY: 79,
        defs: `
          <radialGradient id="${g1}" cx="40%" cy="28%" r="74%">
            <stop offset="0%" stop-color="${c}" />
            <stop offset="46%" stop-color="${s}" />
            <stop offset="100%" stop-color="${p}" />
          </radialGradient>
        `,
        body: `
          <g class="pet-mushroom">
            <!-- Cute little floating bioluminescent spores -->
            ${
              isOff
                ? ''
                : `<circle cx="18" cy="46" r="3.4" fill="${c}" opacity="0.82" />
                   <circle cx="13" cy="60" r="2.2" fill="${spot}" opacity="0.78" />
                   <circle cx="102" cy="44" r="3.6" fill="${spot}" opacity="0.86" />
                   <circle cx="106" cy="58" r="2.2" fill="${c}" opacity="0.75" />`
            }
            <!-- Cute little mossy root feet -->
            <ellipse cx="48" cy="102" rx="7.5" ry="4" fill="${p}" stroke="${dark}" stroke-width="1.3" />
            <ellipse cx="72" cy="102" rx="7.5" ry="4" fill="${p}" stroke="${dark}" stroke-width="1.3" />
            <!-- Plump sculpted mushroom stem -->
            <path d="M40 58 C38 78 38 96 44 102 C50 106 70 106 76 102 C82 96 82 78 80 58 Z" fill="${stem}" stroke="${dark}" stroke-width="1.7" stroke-linejoin="round" />
            <!-- Cute ruffled neck gill collar -->
            <path d="M36 62 Q43 70 50 64 Q60 72 70 64 Q77 70 84 62 Q60 56 36 62 Z" fill="${s}" stroke="${dark}" stroke-width="1.2" opacity="0.82" />
            <!-- Glowing under-cap shadow -->
            <ellipse cx="60" cy="60" rx="38" ry="9" fill="${dark}" opacity="0.32" />
            <!-- Flared enchanted bell cap -->
            <path d="M16 61 C17 28 36 14 60 14 C84 14 103 28 104 61 Q82 68 60 63 Q38 68 16 61 Z" fill="url(#${g1})" stroke="${dark}" stroke-width="1.9" stroke-linejoin="round" />
            <!-- Haloed glowing neon cap spots -->
            <circle cx="41" cy="40" r="8.5" fill="${spot}" opacity="0.28" />
            <circle cx="41" cy="40" r="5.5" fill="${c}" stroke="#fff" stroke-width="1" opacity="0.92" />
            <circle cx="74" cy="32" r="7.5" fill="${spot}" opacity="0.28" />
            <circle cx="74" cy="32" r="4.8" fill="${spot}" stroke="#fff" stroke-width="1" opacity="0.92" />
            <circle cx="85" cy="48" r="4.2" fill="${c}" opacity="0.88" />
            <circle cx="57" cy="24" r="3.4" fill="#fff" opacity="0.72" />
            <ellipse cx="38" cy="28" rx="9" ry="4" transform="rotate(-26 38 28)" fill="#fff" opacity="0.4" />
          </g>
        `,
      };
    }

    // ── LEGENDARY ──────────────────────────────────────────────────────────
    case 'made3d_icon':
      return {
        faceY: 66,
        defs: `
          <linearGradient id="${g1}" x1="20" y1="14" x2="100" y2="108" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${isOff ? '#6b7280' : hasColor ? c : '#e0e7ff'}" />
            <stop offset="48%" stop-color="${isOff ? '#4b5563' : hasColor ? s : '#818cf8'}" />
            <stop offset="100%" stop-color="${isOff ? '#374151' : hasColor ? p : '#fbbf24'}" />
          </linearGradient>
          <linearGradient id="${g2}" x1="28" y1="32" x2="92" y2="90" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${isOff ? '#9ca3af' : hasColor ? c : '#fffbeb'}" />
            <stop offset="50%" stop-color="${isOff ? '#6b7280' : hasColor ? p : '#fbbf24'}" />
            <stop offset="100%" stop-color="${isOff ? '#4b5563' : hasColor ? s : '#d97706'}" />
          </linearGradient>
          <linearGradient id="${g1}_shell" x1="26" y1="16" x2="94" y2="104" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${isOff ? '#374151' : '#283562'}" />
            <stop offset="55%" stop-color="${isOff ? '#1f2937' : '#14192d'}" />
            <stop offset="100%" stop-color="${isOff ? '#111827' : '#0b0e18'}" />
          </linearGradient>
        `,
        body: `
          <g class="pet-legend-icon">
            ${
              isOff
                ? ''
                : `<g transform="rotate(-18 60 62)">
                     <ellipse class="pet-aura-orbit-flow" cx="60" cy="62" rx="48" ry="15" fill="none" stroke="${hasColor ? p : '#fbbf24'}" stroke-width="2" stroke-dasharray="10 7" stroke-linecap="round" opacity="0.65" />
                   </g>`
            }
            <path d="M55 15 Q60 12 65 15 L99 35 Q104 38 104 44 L104 80 Q104 86 99 89 L65 109 Q60 112 55 109 L21 89 Q16 86 16 80 L16 44 Q16 38 21 35 Z" fill="url(#${g1}_shell)" stroke="url(#${g1})" stroke-width="4.4" stroke-linejoin="round" />
            <path d="M24 41 Q60 21 96 41" fill="none" stroke="#fff" stroke-opacity="0.18" stroke-width="2.6" stroke-linecap="round" />
            <path d="M57 29 Q60 27.3 63 29 L85 41.8 Q88 43.5 85 45.2 L63 58 Q60 59.7 57 58 L35 45.2 Q32 43.5 35 41.8 Z" fill="url(#${g2})" stroke="${isOff ? '#9ca3af' : '#fef9c3'}" stroke-width="1.2" stroke-linejoin="round" />
            <path d="M33 45.2 L59.2 60.4 L59.2 88 Q59.2 90.2 56.8 88.8 L35 76.2 Q33 74.8 33 71.8 Z" fill="${isOff ? '#6b7280' : hasColor ? p : '#f59e0b'}" stroke="${isOff ? '#4b5563' : '#fbbf24'}" stroke-width="1" stroke-linejoin="round" />
            <path d="M87 45.2 L60.8 60.4 L60.8 88 Q60.8 90.2 63.2 88.8 L85 76.2 Q87 74.8 87 71.8 Z" fill="${isOff ? '#4b5563' : hasColor ? s : '#d97706'}" stroke="${isOff ? '#374151' : '#b45309'}" stroke-width="1" stroke-linejoin="round" />
            <ellipse cx="52" cy="38.5" rx="10" ry="3.8" transform="rotate(-14 52 38.5)" fill="#fff" opacity="0.54" />
            <rect x="36" y="51" width="48" height="31" rx="15.5" fill="${isOff ? '#9ca3af' : hasColor ? c : '#fff8dc'}" stroke="${isOff ? '#4b5563' : '#f59e0b'}" stroke-width="1.6" />
            <path d="M44 55.2 H70" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity="0.72" />
            ${
              isOff
                ? ''
                : `<path d="M18 24 L19.5 19 L21 24 L26 25.5 L21 27 L19.5 32 L18 27 L13 25.5 Z" fill="#fef08a" opacity="0.92" />
                   <path d="M101 94 L102.5 89 L104 94 L109 95.5 L104 97 L102.5 102 L101 97 L96 95.5 Z" fill="#e0e7ff" opacity="0.88" />`
            }
          </g>
        `,
      };

    case 'fenix_beta': {
      const dark = isOff ? '#373c46' : hasColor ? p : '#881337';
      const gold = isOff ? '#cbd5e1' : '#fde047';
      const beak = isOff ? '#94a3b8' : '#f59e0b';
      const gWing = `${uid}_phx_wing`;
      return {
        faceY: 63,
        defs: `
          <linearGradient id="${g1}" x1="60" y1="106" x2="60" y2="14" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${isOff ? '#3f4552' : hasColor ? p : '#be123c'}" />
            <stop offset="48%" stop-color="${p}" />
            <stop offset="100%" stop-color="${s}" />
          </linearGradient>
          <linearGradient id="${gWing}" x1="12" y1="22" x2="108" y2="82" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${c}" />
            <stop offset="52%" stop-color="${s}" />
            <stop offset="100%" stop-color="${isOff ? '#475569' : hasColor ? p : '#be123c'}" />
          </linearGradient>
        `,
        body: `
          <g class="pet-phoenix">
            <!-- Flowing twin ribbon tail feathers -->
            <path d="M52 86 C38 96 34 108 42 110 C47 104 51 98 56 91 Z" fill="${p}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" />
            <path d="M68 86 C82 96 86 108 78 110 C73 104 69 98 64 91 Z" fill="${p}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" />
            <path d="M56 88 C52 100 55 110 60 112 C65 110 68 100 64 88 Z" fill="${gold}" stroke="${dark}" stroke-width="1.2" stroke-linejoin="round" />
            <!-- Layered sweeping phoenix flame wings -->
            <g class="pet-wing-l">
              <path d="M38 66 C12 52 2 32 10 20 C22 28 32 34 42 46 Z" fill="url(#${gWing})" stroke="${dark}" stroke-width="1.5" stroke-linejoin="round" />
              <path d="M38 72 C14 68 8 54 14 44 C24 52 32 54 40 60 Z" fill="${s}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" />
              <path d="M40 78 C22 80 18 72 22 64 C29 68 34 70 42 71 Z" fill="${gold}" stroke="${dark}" stroke-width="1.1" stroke-linejoin="round" />
            </g>
            <g class="pet-wing-r">
              <path d="M82 66 C108 52 118 32 110 20 C98 28 88 34 78 46 Z" fill="url(#${gWing})" stroke="${dark}" stroke-width="1.5" stroke-linejoin="round" />
              <path d="M82 72 C106 68 112 54 106 44 C96 52 88 54 80 60 Z" fill="${s}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" />
              <path d="M80 78 C98 80 102 72 98 64 C91 68 86 70 78 71 Z" fill="${gold}" stroke="${dark}" stroke-width="1.1" stroke-linejoin="round" />
            </g>
            <!-- Royal triple-plume flame crest -->
            <path d="M51 36 C43 24 41 14 47 13 C52 18 54 25 56 33 Z" fill="${s}" stroke="${dark}" stroke-width="1.2" stroke-linejoin="round" />
            <path d="M69 36 C77 24 79 14 73 13 C68 18 66 25 64 33 Z" fill="${s}" stroke="${dark}" stroke-width="1.2" stroke-linejoin="round" />
            <path d="M60 6 C68 18 70 28 60 36 C50 28 52 18 60 6 Z" fill="${gold}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" />
            <circle cx="60" cy="18" r="2.6" fill="#fff" opacity="0.88" />
            <!-- Little golden talons -->
            <ellipse cx="48" cy="96" rx="6" ry="3.6" fill="${beak}" stroke="${dark}" stroke-width="1.1" />
            <ellipse cx="72" cy="96" rx="6" ry="3.6" fill="${beak}" stroke="${dark}" stroke-width="1.1" />
            <!-- Plump royal phoenix body -->
            <ellipse cx="60" cy="65" rx="29" ry="31" fill="url(#${g1})" stroke="${dark}" stroke-width="1.8" />
            <!-- Bright glowing chest disc for sharp eyes -->
            <ellipse cx="60" cy="68" rx="22" ry="23" fill="${c}" opacity="0.94" stroke="${gold}" stroke-width="1.2" />
            <path d="M52 82 L60 88 L68 82 L60 77 Z" fill="${gold}" opacity="0.8" />
            <ellipse cx="47" cy="48" rx="7" ry="4" transform="rotate(-24 47 48)" fill="#fff" opacity="0.34" />
            ${
              isOff
                ? ''
                : `<circle cx="24" cy="16" r="2.4" fill="${gold}" opacity="0.9" />
                   <circle cx="96" cy="18" r="2.1" fill="#fff" opacity="0.88" />`
            }
          </g>
        `,
        overlay: `
          <path d="M55.8 66.5 Q60 64.5 64.2 66.5 Q62 71.8 60 73.2 Q58 71.8 55.8 66.5 Z" fill="${beak}" stroke="${dark}" stroke-width="1.1" stroke-linejoin="round" />
          <ellipse cx="58.7" cy="67" rx="1.2" ry="0.6" fill="#fff" opacity="0.72" />
        `,
      };
    }

    case 'dragon_mesh': {
      const dark = isOff ? '#373c46' : hasColor ? p : '#14532d';
      const horn = isOff ? '#cbd5e1' : '#fef3c7';
      const hornDark = isOff ? '#64748b' : '#b45309';
      const belly = isOff ? '#cbd5e1' : hasColor ? c : '#fef9c3';
      return {
        faceY: 66,
        defs: `
          <linearGradient id="${g1}" x1="60" y1="22" x2="60" y2="104" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${s}" />
            <stop offset="60%" stop-color="${p}" />
            <stop offset="100%" stop-color="${dark}" />
          </linearGradient>
        `,
        body: `
          <g class="pet-dragon">
            <!-- Curving spiked tail with glowing diamond tip -->
            <path d="M80 91 C98 95 109 86 111 72 C104 75 98 81 84 80 Z" fill="${p}" stroke="${dark}" stroke-width="1.5" stroke-linejoin="round" />
            <polygon points="111,60 117,70 111,78 104,70" fill="${isOff ? '#94a3b8' : '#fbbf24'}" stroke="${dark}" stroke-width="1.2" stroke-linejoin="round" />
            <!-- Layered veined bat wings -->
            <g class="pet-wing-l">
              <path d="M36 61 L5 31 C15 41 18 52 12 67 L24 65 L18 81 L38 78 Z" fill="${s}" stroke="${dark}" stroke-width="1.6" stroke-linejoin="round" />
              <path d="M34 62 L13 42 M33 66 L19 65 M34 72 L24 76" fill="none" stroke="${dark}" stroke-opacity="0.3" stroke-width="1.2" stroke-linecap="round" />
            </g>
            <g class="pet-wing-r">
              <path d="M84 61 L115 31 C105 41 102 52 108 67 L96 65 L102 81 L82 78 Z" fill="${s}" stroke="${dark}" stroke-width="1.6" stroke-linejoin="round" />
              <path d="M86 62 L107 42 M87 66 L101 65 M86 72 L96 76" fill="none" stroke="${dark}" stroke-opacity="0.3" stroke-width="1.2" stroke-linecap="round" />
            </g>
            <!-- Swept ridged ivory/gold dragon horns -->
            <path d="M39 39 C26 24 23 12 32 10 C39 14 46 23 51 35 Z" fill="${horn}" stroke="${hornDark}" stroke-width="1.5" stroke-linejoin="round" />
            <path d="M31 21 L40 19 M34 28 L44 26" stroke="${hornDark}" stroke-width="1.2" stroke-linecap="round" opacity="0.55" />
            <path d="M81 39 C94 24 97 12 88 10 C81 14 74 23 69 35 Z" fill="${horn}" stroke="${hornDark}" stroke-width="1.5" stroke-linejoin="round" />
            <path d="M89 21 L80 19 M86 28 L76 26" stroke="${hornDark}" stroke-width="1.2" stroke-linecap="round" opacity="0.55" />
            <!-- Cute forehead dragon crest spikes -->
            <path d="M51 33 L56 22 L60 28 L64 22 L69 33 Z" fill="${horn}" stroke="${dark}" stroke-width="1.2" stroke-linejoin="round" />
            <!-- Cheek fin crests -->
            <path d="M27 65 L18 62 L24 72 Z" fill="${s}" stroke="${dark}" stroke-width="1.2" stroke-linejoin="round" />
            <path d="M93 65 L102 62 L96 72 Z" fill="${s}" stroke="${dark}" stroke-width="1.2" stroke-linejoin="round" />
            <!-- Stubby cute claws / feet -->
            <ellipse cx="43" cy="101" rx="8.5" ry="4.5" fill="${p}" stroke="${dark}" stroke-width="1.3" />
            <ellipse cx="77" cy="101" rx="8.5" ry="4.5" fill="${p}" stroke="${dark}" stroke-width="1.3" />
            <!-- Main dragon body -->
            <rect x="27" y="32" width="66" height="69" rx="27" fill="url(#${g1})" stroke="${dark}" stroke-width="1.9" />
            <!-- Plated cream belly scales -->
            <ellipse cx="60" cy="86" rx="21" ry="14" fill="${belly}" opacity="0.94" stroke="${dark}" stroke-width="1.1" />
            <path d="M44 83 Q60 88 76 83 M47 90 Q60 94 73 90" fill="none" stroke="${hornDark}" stroke-width="1.4" stroke-linecap="round" opacity="0.38" />
            <!-- Light forehead highlight -->
            <ellipse cx="44" cy="45" rx="8.5" ry="4.2" transform="rotate(-18 44 45)" fill="#fff" opacity="0.3" />
            <circle cx="80" cy="44" r="2.6" fill="${c}" opacity="0.52" />
            <circle cx="86" cy="50" r="1.8" fill="${c}" opacity="0.4" />
          </g>
        `,
        overlay: `
          <g fill="${dark}" opacity="0.65">
            <ellipse cx="56.5" cy="70.8" rx="1.4" ry="1" transform="rotate(-18 56.5 70.8)" />
            <ellipse cx="63.5" cy="70.8" rx="1.4" ry="1" transform="rotate(18 63.5 70.8)" />
          </g>
        `,
      };
    }

    case 'unicornio_holo': {
      const dark = isOff ? '#373c46' : hasColor ? p : '#6b21a8';
      const maneA = isOff ? '#94a3b8' : '#f472b6';
      const maneB = isOff ? '#cbd5e1' : '#38bdf8';
      const maneC = isOff ? '#64748b' : '#c084fc';
      const horn = isOff ? '#cbd5e1' : '#fde047';
      const hornDark = isOff ? '#64748b' : '#d97706';
      return {
        faceY: 67,
        defs: `
          <radialGradient id="${g1}" cx="40%" cy="32%" r="72%">
            <stop offset="0%" stop-color="#ffffff" />
            <stop offset="42%" stop-color="${c}" />
            <stop offset="80%" stop-color="${s}" />
            <stop offset="100%" stop-color="${p}" />
          </radialGradient>
        `,
        body: `
          <g class="pet-unicorn">
            <!-- Fluffy rainbow flowing tail -->
            <path d="M84 86 C100 92 112 82 112 66 C106 70 100 72 95 69 C99 61 95 54 88 58 C88 68 85 76 78 82 Z" fill="${maneA}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" />
            <path d="M88 85 C100 88 107 80 108 70 C102 74 96 76 90 74 Z" fill="${maneB}" opacity="0.88" />
            <!-- Flowing holographic mane locks behind ears -->
            <path d="M35 44 C18 40 12 56 20 68 C26 62 32 58 38 56 Z" fill="${maneC}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" />
            <path d="M32 54 C16 56 12 72 22 80 C28 74 34 70 38 66 Z" fill="${maneA}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" />
            <path d="M85 44 C102 40 108 56 100 68 C94 62 88 58 82 56 Z" fill="${maneB}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" />
            <!-- Plush pointed unicorn ears -->
            <path d="M37 46 C26 32 23 20 29 17 C37 19 46 28 52 38 Z" fill="${c}" stroke="${dark}" stroke-width="1.6" stroke-linejoin="round" />
            <path d="M37 41 C31 31 30 25 32 23 C36 25 42 30 45 36 Z" fill="${maneA}" opacity="0.72" />
            <path d="M83 46 C94 32 97 20 91 17 C83 19 74 28 68 38 Z" fill="${c}" stroke="${dark}" stroke-width="1.6" stroke-linejoin="round" />
            <path d="M83 41 C89 31 90 25 88 23 C84 25 78 30 75 36 Z" fill="${maneB}" opacity="0.72" />
            <!-- Spiraled golden crystal horn -->
            <polygon points="60,5 68,38 52,38" fill="${horn}" stroke="${hornDark}" stroke-width="1.6" stroke-linejoin="round" />
            <path d="M55 29 L66 25 M56.5 21 L64 18 M58 14 L62 12.5" stroke="${hornDark}" stroke-width="1.5" stroke-linecap="round" opacity="0.72" />
            <!-- Forelock holographic mane curl -->
            <path d="M47 38 C49 28 64 25 72 37 C66 43 54 45 47 38 Z" fill="${maneA}" stroke="${dark}" stroke-width="1.2" stroke-linejoin="round" />
            <path d="M54 36 C56 30 64 29 67 35 C62 39 56 39 54 36 Z" fill="${maneB}" opacity="0.88" />
            <!-- Tucked pearly hooves -->
            <ellipse cx="44" cy="100" rx="7.5" ry="4.5" fill="${horn}" stroke="${hornDark}" stroke-width="1.2" />
            <ellipse cx="76" cy="100" rx="7.5" ry="4.5" fill="${horn}" stroke="${hornDark}" stroke-width="1.2" />
            <!-- Round sculpted unicorn body -->
            <ellipse cx="60" cy="69" rx="34" ry="31" fill="url(#${g1})" stroke="${dark}" stroke-width="1.8" />
            <!-- Soft pearl muzzle patch -->
            <ellipse cx="60" cy="76" rx="16" ry="11" fill="#fff" opacity="0.65" />
            <!-- Cute star freckles -->
            <circle cx="38" cy="69" r="2.2" fill="${maneA}" opacity="0.6" />
            <circle cx="82" cy="69" r="2.2" fill="${maneB}" opacity="0.6" />
            <ellipse cx="45" cy="49" rx="9" ry="4.5" transform="rotate(-22 45 49)" fill="#fff" opacity="0.52" />
            ${
              isOff
                ? ''
                : `<path d="M60 1 L61.5 -3 L63 1 L67 2.5 L63 4 L61.5 8 L60 4 L56 2.5 Z" fill="#fef08a" opacity="0.92" />
                   <path d="M18 28 L19.5 23 L21 28 L26 29.5 L21 31 L19.5 36 L18 31 L13 29.5 Z" fill="${maneB}" opacity="0.9" />
                   <circle cx="102" cy="30" r="2.4" fill="${maneA}" opacity="0.9" />`
            }
          </g>
        `,
        overlay: `
          <g fill="${dark}" opacity="0.48">
            <ellipse cx="56.8" cy="71.2" rx="1.2" ry="0.9" />
            <ellipse cx="63.2" cy="71.2" rx="1.2" ry="0.9" />
          </g>
        `,
      };
    }

    case 'saturno_vivo': {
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

    case 'leviatan_luz': {
      const dark = isOff ? '#373c46' : hasColor ? p : '#1e3a8a';
      const gold = isOff ? '#cbd5e1' : '#fde047';
      return {
        faceY: 63,
        defs: `
          <radialGradient id="${g1}" cx="50%" cy="40%" r="68%">
            <stop offset="0%" stop-color="#ffffff" />
            <stop offset="46%" stop-color="${c}" />
            <stop offset="82%" stop-color="${s}" />
            <stop offset="100%" stop-color="${p}" />
          </radialGradient>
        `,
        body: `
          <g class="pet-phoenix">
            <!-- Golden celestial halo & floating diamond crown -->
            ${
              isOff
                ? ''
                : `<ellipse cx="60" cy="22" rx="22" ry="6" fill="none" stroke="${gold}" stroke-width="2.4" opacity="0.92" />
                   <polygon points="60,4 65,13 60,20 55,13" fill="${gold}" stroke="#fff" stroke-width="1" stroke-linejoin="round" />`
            }
            <!-- Six layered radiating seraph wings (3 pairs) -->
            <g class="pet-wing-l">
              <path d="M40 50 C14 36 4 22 10 14 C24 22 36 30 46 42 Z" fill="${c}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" opacity="0.95" />
              <path d="M38 62 C10 56 2 44 8 34 C22 42 32 48 42 54 Z" fill="${s}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" opacity="0.92" />
              <path d="M42 74 C16 80 8 76 12 64 C24 68 32 68 42 66 Z" fill="${c}" stroke="${dark}" stroke-width="1.2" stroke-linejoin="round" opacity="0.88" />
            </g>
            <g class="pet-wing-r">
              <path d="M80 50 C106 36 116 22 110 14 C96 22 84 30 74 42 Z" fill="${c}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" opacity="0.95" />
              <path d="M82 62 C110 56 118 44 112 34 C98 42 88 48 78 54 Z" fill="${s}" stroke="${dark}" stroke-width="1.3" stroke-linejoin="round" opacity="0.92" />
              <path d="M78 74 C104 80 112 76 108 64 C96 68 88 68 78 66 Z" fill="${c}" stroke="${dark}" stroke-width="1.2" stroke-linejoin="round" opacity="0.88" />
            </g>
            <!-- Radiant star mantle -->
            <polygon points="60,18 71,40 94,45 78,64 84,92 60,80 36,92 42,64 26,45 49,40" fill="url(#${g1})" stroke="${gold}" stroke-width="1.8" stroke-linejoin="round" />
            <!-- Flowing lower light ribbon -->
            <path d="M48 82 Q60 102 60 110 Q60 102 72 82 Z" fill="${gold}" stroke="${dark}" stroke-width="1.1" stroke-linejoin="round" opacity="0.9" />
            <!-- Luminous pearl core behind the face -->
            <circle cx="60" cy="63" r="26" fill="${c}" stroke="#fff" stroke-width="2" opacity="0.96" />
            <ellipse cx="48" cy="48" rx="7.5" ry="3.8" transform="rotate(-24 48 48)" fill="#fff" opacity="0.65" />
            <!-- Small floating starlight orb below -->
            <circle cx="60" cy="103" r="4.2" fill="#fff" stroke="${gold}" stroke-width="1.4" />
          </g>
        `,
      };
    }

    // ── CHRISTMAS PASS 2026 EXCLUSIVE ──────────────────────────────────────
    case 'reno_vertex': {
      const noseGlow = `${uid}_rn_glow`;
      const bodyGrad = `${uid}_rn_body`;
      const antlerGrad = `${uid}_rn_ant`;
      return {
        faceY: 60,
        defs: `
          <radialGradient id="${bodyGrad}" cx="40%" cy="32%" r="72%">
            <stop offset="0%" stop-color="${hasColor ? s : '#ea8c3e'}" />
            <stop offset="56%" stop-color="${hasColor ? p : '#b45309'}" />
            <stop offset="100%" stop-color="${isOff ? '#3d424d' : hasColor ? p : '#78350f'}" />
          </radialGradient>
          <linearGradient id="${antlerGrad}" x1="20" y1="6" x2="100" y2="42" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#fef08a" />
            <stop offset="55%" stop-color="#f59e0b" />
            <stop offset="100%" stop-color="#b45309" />
          </linearGradient>
          <radialGradient id="${noseGlow}" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#ff4d6d" stop-opacity="0.95" />
            <stop offset="48%" stop-color="#ef4444" stop-opacity="0.52" />
            <stop offset="100%" stop-color="#ef4444" stop-opacity="0" />
          </radialGradient>
        `,
        body: `
          <g class="pet-reno-group">
            <!-- Low-poly golden geometric antlers -->
            <path d="M44 40 L33 22 L20 20 L31 15 L29 6 L39 14 L44 7 L44 19 L50 36 Z" fill="url(#${antlerGrad})" stroke="#78350f" stroke-width="1.5" stroke-linejoin="round" />
            <path d="M76 40 L87 22 L100 20 L89 15 L91 6 L81 14 L76 7 L76 19 L70 36 Z" fill="url(#${antlerGrad})" stroke="#78350f" stroke-width="1.5" stroke-linejoin="round" />
            <path d="M33 22 L44 19 L46 34" fill="none" stroke="#fffbeb" stroke-width="1" opacity="0.55" stroke-linejoin="round" />
            <path d="M87 22 L76 19 L74 34" fill="none" stroke="#fffbeb" stroke-width="1" opacity="0.55" stroke-linejoin="round" />
            <circle cx="20" cy="20" r="2.2" fill="#fffbeb" stroke="#d97706" stroke-width="1" />
            <circle cx="29" cy="6" r="2.1" fill="#fffbeb" stroke="#d97706" stroke-width="1" />
            <circle cx="100" cy="20" r="2.2" fill="#fffbeb" stroke="#d97706" stroke-width="1" />
            <circle cx="91" cy="6" r="2.1" fill="#fffbeb" stroke="#d97706" stroke-width="1" />

            <!-- Cozy little ears -->
            <path d="M34 49 Q18 40 16 51 Q20 60 35 58 Z" fill="url(#${bodyGrad})" stroke="#451a03" stroke-width="1.6" stroke-linejoin="round" />
            <path d="M31 51 Q22 46 21 51 Q24 56 32 55 Z" fill="#fed7aa" opacity="0.88" />
            <path d="M86 49 Q102 40 104 51 Q100 60 85 58 Z" fill="url(#${bodyGrad})" stroke="#451a03" stroke-width="1.6" stroke-linejoin="round" />
            <path d="M89 51 Q98 46 99 51 Q96 56 88 55 Z" fill="#fed7aa" opacity="0.88" />

            <!-- Little hooves / lower body -->
            <ellipse cx="44" cy="101" rx="8" ry="5" fill="#451a03" />
            <ellipse cx="76" cy="101" rx="8" ry="5" fill="#451a03" />
            <path d="M34 78 C32 95 41 103 60 103 C79 103 88 95 86 78 Z" fill="url(#${bodyGrad})" stroke="#451a03" stroke-width="1.7" />
            <ellipse cx="60" cy="91" rx="14" ry="10" fill="${c}" opacity="0.92" />

            <!-- Red festive collar + golden jingle bell -->
            <path d="M36 79 Q60 90 84 79" fill="none" stroke="#dc2626" stroke-width="6.5" stroke-linecap="round" />
            <path d="M37 78.5 Q60 89 83 78.5" fill="none" stroke="#fca5a5" stroke-width="1.2" stroke-linecap="round" opacity="0.65" />
            <circle cx="60" cy="87" r="5.5" fill="#fbbf24" stroke="#78350f" stroke-width="1.4" />
            <circle cx="60" cy="88.5" r="1.3" fill="#78350f" />
            <line x1="56.5" y1="88" x2="63.5" y2="88" stroke="#78350f" stroke-width="0.9" opacity="0.55" />

            <!-- Head with soft cream muzzle patch -->
            <ellipse cx="60" cy="59" rx="29" ry="24.5" fill="url(#${bodyGrad})" stroke="#451a03" stroke-width="1.8" />
            <ellipse cx="48" cy="44" rx="10" ry="5" transform="rotate(-18 48 44)" fill="#fff" opacity="0.22" />
            <ellipse cx="60" cy="68.5" rx="16.5" ry="10.5" fill="${c}" opacity="0.92" />

            <!-- Holly accent beside right antler -->
            <g transform="translate(71,36) rotate(16)">
              <ellipse cx="-4" cy="2" rx="5.5" ry="2.8" transform="rotate(-24 -4 2)" fill="#16a34a" stroke="#14532d" stroke-width="1" />
              <ellipse cx="5" cy="1" rx="5.2" ry="2.7" transform="rotate(22 5 1)" fill="#22c55e" stroke="#14532d" stroke-width="1" />
              <circle cx="0" cy="3" r="2.6" fill="#ef4444" stroke="#7f1d1d" stroke-width="0.8" />
              <circle cx="-0.7" cy="2.1" r="0.8" fill="#fecaca" />
            </g>
          </g>
        `,
        overlay: `
          <g class="pet-reno-nose">
            ${isOff ? '' : `<circle cx="60" cy="65.5" r="11" fill="url(#${noseGlow})" opacity="0.72" />`}
            <ellipse cx="60" cy="65.5" rx="5.6" ry="4.4" fill="${isOff ? '#64748b' : '#ef4444'}" stroke="${isOff ? '#334155' : '#7f1d1d'}" stroke-width="1.3" />
            <ellipse cx="58" cy="63.9" rx="2.1" ry="1.2" fill="#fff" opacity="0.8" />
          </g>
        `,
      };
    }

    case 'osito_frost': {
      const earGrad = `${uid}_of_ear`;
      const frostGrad = `${uid}_of_grad`;
      return {
        faceY: 60,
        defs: `
          <radialGradient id="${frostGrad}" cx="36%" cy="28%" r="74%">
            <stop offset="0%" stop-color="#ffffff" />
            <stop offset="48%" stop-color="${hasColor ? c : '#e0f2fe'}" />
            <stop offset="82%" stop-color="${hasColor ? s : '#7dd3fc'}" />
            <stop offset="100%" stop-color="${hasColor ? p : '#0284c7'}" />
          </radialGradient>
          <linearGradient id="${earGrad}" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#a5f3fc" />
            <stop offset="100%" stop-color="#c4b5fd" />
          </linearGradient>
        `,
        body: `
          <g class="pet-frost-bear">
            <!-- Soft floating ice crystals -->
            ${
              isOff
                ? ''
                : `<polygon points="18,34 21,28 24,34 21,40" fill="#bae6fd" stroke="#fff" stroke-width="0.8" opacity="0.9" />
                   <polygon points="100,40 103,33 106,40 103,47" fill="#c4b5fd" stroke="#fff" stroke-width="0.8" opacity="0.85" />
                   <circle cx="94" cy="22" r="2.2" fill="#e0f2fe" opacity="0.9" />
                   <circle cx="26" cy="22" r="1.8" fill="#a5f3fc" opacity="0.85" />`
            }

            <!-- Fluffy round bear ears with aurora sheen -->
            <circle cx="35" cy="39" r="11" fill="url(#${frostGrad})" stroke="#0369a1" stroke-width="1.6" />
            <circle cx="35" cy="39" r="6" fill="url(#${earGrad})" opacity="0.82" />
            <circle cx="85" cy="39" r="11" fill="url(#${frostGrad})" stroke="#0369a1" stroke-width="1.6" />
            <circle cx="85" cy="39" r="6" fill="url(#${earGrad})" opacity="0.82" />

            <!-- Chubby seated cub body -->
            <ellipse cx="60" cy="84" rx="28" ry="20" fill="url(#${frostGrad})" stroke="#0369a1" stroke-width="1.7" />
            <ellipse cx="60" cy="87" rx="16.5" ry="12" fill="#ffffff" opacity="0.72" />
            <!-- Faceted crystal shimmer on belly -->
            <polygon points="60,77 65,83 60,91 55,83" fill="#bae6fd" opacity="0.48" />

            <!-- Cozy ice-blue scarf -->
            <path d="M36 73 Q60 83 84 73" fill="none" stroke="#0284c7" stroke-width="5.5" stroke-linecap="round" />
            <path d="M38 72.5 Q60 82 82 72.5" fill="none" stroke="#bae6fd" stroke-width="1.8" stroke-linecap="round" stroke-dasharray="5 5" opacity="0.85" />
            <path d="M72 76 L79 92 L71 91 L67 78 Z" fill="#0369a1" stroke="#e0f2fe" stroke-width="1" stroke-linejoin="round" />

            <!-- Little paws -->
            <ellipse cx="38" cy="96" rx="8.5" ry="5.5" fill="url(#${frostGrad})" stroke="#0369a1" stroke-width="1.5" />
            <ellipse cx="82" cy="96" rx="8.5" ry="5.5" fill="url(#${frostGrad})" stroke="#0369a1" stroke-width="1.5" />

            <!-- Big adorable polar bear head -->
            <ellipse cx="60" cy="58" rx="30" ry="24.5" fill="url(#${frostGrad})" stroke="#0369a1" stroke-width="1.8" />
            <ellipse cx="46" cy="43" rx="10" ry="5" transform="rotate(-22 46 43)" fill="#ffffff" opacity="0.65" />
            <ellipse cx="60" cy="68" rx="14" ry="9" fill="#ffffff" opacity="0.86" />
          </g>
        `,
        overlay: `
          <ellipse cx="60" cy="65" rx="4.4" ry="3.2" fill="#0f172a" />
          <ellipse cx="58.6" cy="63.9" rx="1.4" ry="0.9" fill="#bae6fd" opacity="0.85" />
        `,
      };
    }

    case 'muneco_quad': {
      const snowGrad = `${uid}_mq_snow`;
      const scarfGrad = `${uid}_mq_scarf`;
      return {
        faceY: 54,
        defs: `
          <radialGradient id="${snowGrad}" cx="36%" cy="28%" r="74%">
            <stop offset="0%" stop-color="#ffffff" />
            <stop offset="58%" stop-color="${hasColor ? c : '#f0f9ff'}" />
            <stop offset="100%" stop-color="${hasColor ? s : '#bae6fd'}" />
          </radialGradient>
          <linearGradient id="${scarfGrad}" x1="28" y1="68" x2="92" y2="92" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#ef4444" />
            <stop offset="55%" stop-color="#dc2626" />
            <stop offset="100%" stop-color="#991b1b" />
          </linearGradient>
        `,
        body: `
          <g class="pet-snowman-quad">
            <!-- Cute twig arms with red mitten tips -->
            <path d="M31 79 L15 67 M18 70 L16 61" fill="none" stroke="#78350f" stroke-width="3.2" stroke-linecap="round" />
            <circle cx="14" cy="66" r="4.5" fill="#dc2626" stroke="#7f1d1d" stroke-width="1.2" />
            <path d="M89 79 L105 67 M102 70 L104 61" fill="none" stroke="#78350f" stroke-width="3.2" stroke-linecap="round" />
            <circle cx="106" cy="66" r="4.5" fill="#dc2626" stroke="#7f1d1d" stroke-width="1.2" />

            <!-- Plump bottom snowball -->
            <ellipse cx="60" cy="84" rx="30" ry="21.5" fill="url(#${snowGrad})" stroke="#38bdf8" stroke-width="1.8" />
            <ellipse cx="46" cy="76" rx="8" ry="4" transform="rotate(-18 46 76)" fill="#fff" opacity="0.82" />
            <!-- Glossy coal buttons -->
            <circle cx="60" cy="83" r="3.4" fill="#1e293b" />
            <circle cx="58.9" cy="81.9" r="1" fill="#94a3b8" />
            <circle cx="60" cy="94" r="3.4" fill="#1e293b" />
            <circle cx="58.9" cy="92.9" r="1" fill="#94a3b8" />

            <!-- Cozy striped scarf -->
            <path d="M74 68 L84 91 L73 93 L65 70 Z" fill="url(#${scarfGrad})" stroke="#7f1d1d" stroke-width="1.4" stroke-linejoin="round" />
            <line x1="71" y1="84" x2="80" y2="82" stroke="#fef3c7" stroke-width="2.4" stroke-linecap="round" opacity="0.85" />
            <line x1="74" y1="90" x2="82" y2="89" stroke="#fef3c7" stroke-width="2" stroke-linecap="round" opacity="0.7" />
            <path d="M35 66 Q60 76 85 66 Q87 72 83 75 Q60 83 37 75 Q33 72 35 66 Z" fill="url(#${scarfGrad})" stroke="#7f1d1d" stroke-width="1.5" stroke-linejoin="round" />
            <path d="M40 69 Q60 77 80 69" fill="none" stroke="#fef3c7" stroke-width="1.8" stroke-dasharray="6 6" opacity="0.8" />

            <!-- Sweet round head snowball -->
            <circle cx="60" cy="52" r="24.5" fill="url(#${snowGrad})" stroke="#38bdf8" stroke-width="1.8" />
            <ellipse cx="48" cy="39" rx="8" ry="4" transform="rotate(-24 48 39)" fill="#fff" opacity="0.9" />
            <!-- Soft floating snowflakes -->
            ${
              isOff
                ? ''
                : `<circle cx="24" cy="35" r="2" fill="#e0f2fe" opacity="0.9" />
                   <circle cx="96" cy="30" r="2.4" fill="#bae6fd" opacity="0.85" />`
            }
          </g>
        `,
        overlay: `
          <g class="pet-carrot-nose">
            <polygon points="58,56.5 74,59.5 58,62.5" fill="#fb923c" stroke="#9a3412" stroke-width="1.2" stroke-linejoin="round" />
            <line x1="62" y1="58" x2="62.5" y2="60.8" stroke="#c2410c" stroke-width="1" stroke-linecap="round" opacity="0.7" />
            <line x1="67" y1="58.7" x2="67.2" y2="60.5" stroke="#c2410c" stroke-width="0.9" stroke-linecap="round" opacity="0.7" />
          </g>
        `,
      };
    }

    case 'galletita_bevel': {
      const doughGrad = `${uid}_gb_dough`;
      return {
        faceY: 54,
        defs: `
          <radialGradient id="${doughGrad}" cx="40%" cy="30%" r="72%">
            <stop offset="0%" stop-color="${hasColor ? s : '#e09a5c'}" />
            <stop offset="60%" stop-color="${hasColor ? p : '#b8682f'}" />
            <stop offset="100%" stop-color="${isOff ? '#475569' : '#7c3a14'}" />
          </radialGradient>
        `,
        body: `
          <g class="pet-gingerbread-bevel">
            <!-- Chubby gingerbread cookie silhouette with toasted bevel rim -->
            <path d="M40 73 C28 73 20 67 22 59 C24 53 33 54 41 59 L40 50 C39 36 48 28 60 28 C72 28 81 36 80 50 L79 59 C87 54 96 53 98 59 C100 67 92 73 80 73 L79 84 C84 91 86 101 77 104 C69 107 64 99 60 95 C56 99 51 107 43 104 C34 101 36 91 41 84 Z"
              fill="url(#${doughGrad})" stroke="#5c280a" stroke-width="2.6" stroke-linejoin="round" />
            <!-- Soft inner baked bevel highlight -->
            <path d="M44 70 C35 70 28 66 28 61 M80 70 C89 70 93 66 93 61" fill="none" stroke="#fde68a" stroke-width="1.6" opacity="0.28" stroke-linecap="round" />

            <!-- Scalloped vanilla icing wave on top of head -->
            <path d="M42 40 Q48 31 60 31 Q72 31 78 40 Q74 44 70 39 Q65 44 60 39 Q55 44 50 39 Q46 44 42 40 Z"
              fill="#fffbeb" stroke="#f59e0b" stroke-width="0.9" opacity="0.95" />

            <!-- Zig-zag icing cuffs on chubby arms & little feet -->
            <path d="M27 60 Q31 66 34 62 Q36 67 39 63" fill="none" stroke="#fffbeb" stroke-width="2.5" stroke-linecap="round" />
            <path d="M93 60 Q89 66 86 62 Q84 67 81 63" fill="none" stroke="#fffbeb" stroke-width="2.5" stroke-linecap="round" />
            <path d="M39 95 Q44 91 48 96 Q51 93 53 97" fill="none" stroke="#fffbeb" stroke-width="2.4" stroke-linecap="round" />
            <path d="M81 95 Q76 91 72 96 Q69 93 67 97" fill="none" stroke="#fffbeb" stroke-width="2.4" stroke-linecap="round" />

            <!-- Sweet crimson icing bowtie -->
            <path d="M60 73 L49 67 Q46 73 49 79 Z" fill="#ef4444" stroke="#7f1d1d" stroke-width="1.2" stroke-linejoin="round" />
            <path d="M60 73 L71 67 Q74 73 71 79 Z" fill="#ef4444" stroke="#7f1d1d" stroke-width="1.2" stroke-linejoin="round" />
            <circle cx="60" cy="73" r="3.2" fill="#fca5a5" stroke="#7f1d1d" stroke-width="1.1" />

            <!-- Glossy candy gumdrop buttons -->
            <circle cx="60" cy="83" r="4" fill="#34d399" stroke="#065f46" stroke-width="1.1" />
            <circle cx="58.7" cy="81.8" r="1.2" fill="#fff" opacity="0.82" />
            <circle cx="60" cy="92.5" r="4" fill="#fb7185" stroke="#9f1239" stroke-width="1.1" />
            <circle cx="58.7" cy="91.3" r="1.2" fill="#fff" opacity="0.82" />
          </g>
        `,
      };
    }

    default:
      return {
        faceY: 68,
        defs: `<radialGradient id="${g1}" cx="40%" cy="35%" r="65%"><stop offset="0%" stop-color="${c}"/><stop offset="100%" stop-color="${p}"/></radialGradient>`,
        body: `<circle cx="60" cy="66" r="34" fill="url(#${g1})" />`,
      };
  }
}
