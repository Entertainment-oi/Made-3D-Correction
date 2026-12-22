export const renderPassCoinsCrestSvg = (size = 86) => `
    <svg width="${size}" height="${size}" viewBox="0 0 96 96" aria-hidden="true">
      <defs>
        <radialGradient id="m3dPassCoinGlow" cx="50%" cy="46%" r="52%">
          <stop offset="0%" stop-color="#fef08a" stop-opacity="0.95"/>
          <stop offset="52%" stop-color="#f59e0b" stop-opacity="0.38"/>
          <stop offset="100%" stop-color="#f59e0b" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="m3dPassCoinRim" x1="15%" y1="10%" x2="85%" y2="90%">
          <stop offset="0%" stop-color="#fef9c3"/>
          <stop offset="48%" stop-color="#fbbf24"/>
          <stop offset="100%" stop-color="#b45309"/>
        </linearGradient>
        <linearGradient id="m3dPassCoinFace" x1="20%" y1="14%" x2="82%" y2="86%">
          <stop offset="0%" stop-color="#fde047"/>
          <stop offset="65%" stop-color="#f59e0b"/>
          <stop offset="100%" stop-color="#d97706"/>
        </linearGradient>
      </defs>
      <circle cx="48" cy="48" r="46" fill="url(#m3dPassCoinGlow)"/>
      <circle cx="28" cy="56" r="17" fill="#b45309" stroke="#fef08a" stroke-width="2" opacity="0.92"/>
      <circle cx="68" cy="56" r="17" fill="#b45309" stroke="#fef08a" stroke-width="2" opacity="0.92"/>
      <circle cx="48" cy="46" r="28" fill="url(#m3dPassCoinRim)" stroke="#fef9c3" stroke-width="2"/>
      <circle cx="48" cy="46" r="22" fill="url(#m3dPassCoinFace)" stroke="#fef08a" stroke-width="1.2" stroke-opacity="0.65"/>
      <path d="M48 28 L52.4 40.2 L64.5 44.5 L52.4 48.8 L48 61 L43.6 48.8 L31.5 44.5 L43.6 40.2 Z" fill="#fef9c3"/>
      <circle cx="40" cy="34" r="3" fill="#ffffff" opacity="0.6"/>
      <path d="M74 22 L75.6 26.4 L80 28 L75.6 29.6 L74 34 L72.4 29.6 L68 28 L72.4 26.4 Z" fill="#fef08a"/>
      <path d="M22 28 L23.2 31.2 L26.4 32.4 L23.2 33.6 L22 36.8 L20.8 33.6 L17.6 32.4 L20.8 31.2 Z" fill="#fef9c3" opacity="0.9"/>
    </svg>
  `;

export const renderPassClaimedLandscapeSvg = () => `
    <svg class="m3d-pass-scene-svg" viewBox="0 0 800 420" preserveAspectRatio="xMidYMid slice" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="m3d-xp-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#050d24" />
          <stop offset="38%" stop-color="#0d234a" />
          <stop offset="70%" stop-color="#144462" />
          <stop offset="100%" stop-color="#236478" />
        </linearGradient>
        <radialGradient id="m3d-xp-moon-halo" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#fef9c3" stop-opacity="0.62" />
          <stop offset="35%" stop-color="#e0f2fe" stop-opacity="0.24" />
          <stop offset="70%" stop-color="#93c5fd" stop-opacity="0.08" />
          <stop offset="100%" stop-color="#bae6fd" stop-opacity="0" />
        </radialGradient>
        <radialGradient id="m3d-xp-moon-disk" cx="38%" cy="35%" r="65%">
          <stop offset="0%" stop-color="#fffef5" />
          <stop offset="68%" stop-color="#fef3c7" />
          <stop offset="100%" stop-color="#fde68a" />
        </radialGradient>
        <linearGradient id="m3d-xp-aurora-1" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#34d399" stop-opacity="0" />
          <stop offset="28%" stop-color="#34d399" stop-opacity="0.42" />
          <stop offset="62%" stop-color="#38bdf8" stop-opacity="0.32" />
          <stop offset="100%" stop-color="#a78bfa" stop-opacity="0" />
        </linearGradient>
        <linearGradient id="m3d-xp-aurora-2" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#818cf8" stop-opacity="0" />
          <stop offset="35%" stop-color="#6ee7b7" stop-opacity="0.3" />
          <stop offset="74%" stop-color="#38bdf8" stop-opacity="0.26" />
          <stop offset="100%" stop-color="#c084fc" stop-opacity="0" />
        </linearGradient>
        <linearGradient id="m3d-xp-mist" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#bae6fd" stop-opacity="0" />
          <stop offset="55%" stop-color="#bae6fd" stop-opacity="0.2" />
          <stop offset="100%" stop-color="#e0f2fe" stop-opacity="0.32" />
        </linearGradient>
        <linearGradient id="m3d-xp-mtn-far" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#1e3c62" />
          <stop offset="100%" stop-color="#0f233e" />
        </linearGradient>
        <linearGradient id="m3d-xp-mtn-mid" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#2a527a" />
          <stop offset="100%" stop-color="#163252" />
        </linearGradient>
        <linearGradient id="m3d-xp-snow-1" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#dbeafe" />
          <stop offset="100%" stop-color="#93c5fd" />
        </linearGradient>
        <linearGradient id="m3d-xp-snow-2" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#f8fafc" />
          <stop offset="100%" stop-color="#cbd5e1" />
        </linearGradient>
        <radialGradient id="m3d-xp-window-pool" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#fde047" stop-opacity="0.48" />
          <stop offset="60%" stop-color="#f59e0b" stop-opacity="0.16" />
          <stop offset="100%" stop-color="#f59e0b" stop-opacity="0" />
        </radialGradient>
        <radialGradient id="m3d-xp-rudolph-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#ff6b6b" stop-opacity="1" />
          <stop offset="45%" stop-color="#ef4444" stop-opacity="0.48" />
          <stop offset="100%" stop-color="#ef4444" stop-opacity="0" />
        </radialGradient>
        <radialGradient id="m3d-xp-lantern-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#fef08a" stop-opacity="0.95" />
          <stop offset="50%" stop-color="#f59e0b" stop-opacity="0.34" />
          <stop offset="100%" stop-color="#f59e0b" stop-opacity="0" />
        </radialGradient>
        <linearGradient id="m3d-xp-trail" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#fde047" stop-opacity="0" />
          <stop offset="55%" stop-color="#fde68a" stop-opacity="0.42" />
          <stop offset="100%" stop-color="#fef9c3" stop-opacity="0.95" />
        </linearGradient>
        <filter id="m3d-xp-soft-glow" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="8" />
        </filter>
        <linearGradient id="m3d-xp-santa-coat" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#f87171" />
          <stop offset="32%" stop-color="#dc2626" />
          <stop offset="100%" stop-color="#991b1b" />
        </linearGradient>
        <radialGradient id="m3d-xp-santa-skin" cx="62%" cy="38%" r="65%">
          <stop offset="0%" stop-color="#ffedd5" />
          <stop offset="65%" stop-color="#fed7aa" />
          <stop offset="100%" stop-color="#fdba74" />
        </radialGradient>
        <linearGradient id="m3d-xp-sleigh-body" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#ef4444" />
          <stop offset="48%" stop-color="#dc2626" />
          <stop offset="100%" stop-color="#7f1d1d" />
        </linearGradient>
      </defs>

      <!-- Polar Night Sky -->
      <rect width="800" height="420" fill="url(#m3d-xp-sky)" />

      <!-- Aurora Curtains -->
      <g class="m3d-xp-aurora">
        <path d="M-30 142 Q150 48 330 116 T710 72 L840 46 L840 162 Q640 194 420 138 T-30 198 Z" fill="url(#m3d-xp-aurora-1)" filter="url(#m3d-xp-soft-glow)" />
        <path d="M30 88 Q230 18 455 88 T840 46 L840 124 Q625 148 410 108 T30 144 Z" fill="url(#m3d-xp-aurora-2)" filter="url(#m3d-xp-soft-glow)" />
      </g>

      <!-- Starfield & 4-Point Sparkles -->
      <g class="m3d-xp-stars" fill="#fef9c3">
        <circle cx="44" cy="42" r="1.4" opacity="0.8" />
        <circle cx="96" cy="96" r="1.1" opacity="0.6" />
        <circle cx="152" cy="30" r="1.8" opacity="0.92" />
        <circle cx="212" cy="68" r="1.2" opacity="0.68" />
        <circle cx="272" cy="36" r="1.5" opacity="0.8" />
        <circle cx="338" cy="72" r="1.2" opacity="0.62" />
        <circle cx="412" cy="28" r="1.7" opacity="0.88" />
        <circle cx="476" cy="58" r="1.3" opacity="0.72" />
        <circle cx="534" cy="32" r="1.6" opacity="0.84" />
        <circle cx="696" cy="38" r="1.5" opacity="0.8" />
        <circle cx="758" cy="86" r="1.3" opacity="0.68" />
        <circle cx="74" cy="158" r="1.3" opacity="0.58" />
        <circle cx="196" cy="138" r="1.1" opacity="0.52" />
        <circle cx="556" cy="144" r="1.3" opacity="0.6" />
        <circle cx="742" cy="156" r="1.6" opacity="0.74" />
        <path d="M152 21 L153.8 28.2 L161 30 L153.8 31.8 L152 39 L150.2 31.8 L143 30 L150.2 28.2 Z" fill="#fffbeb" opacity="0.94" />
        <path d="M412 18 L413.6 25.4 L421 27 L413.6 28.6 L412 36 L410.4 28.6 L403 27 L410.4 25.4 Z" fill="#fffbeb" opacity="0.9" />
        <path d="M534 25 L535.2 30.8 L541 32 L535.2 33.2 L534 39 L532.8 33.2 L527 32 L532.8 30.8 Z" fill="#fef9c3" opacity="0.85" />
      </g>

      <!-- Luminous Full Moon -->
      <circle cx="646" cy="96" r="102" fill="url(#m3d-xp-moon-halo)" />
      <circle cx="646" cy="96" r="44" fill="url(#m3d-xp-moon-disk)" />
      <circle cx="634" cy="83" r="8" fill="#fcd34d" opacity="0.28" />
      <circle cx="660" cy="108" r="10.5" fill="#fcd34d" opacity="0.24" />
      <circle cx="652" cy="75" r="4.5" fill="#fcd34d" opacity="0.26" />

      <!-- Santa Claus & 3 Reindeer Team gliding across the moonlight -->
      <g class="m3d-xp-sleigh-group" transform="translate(230, 108) rotate(-4)">
        <!-- Sweeping Golden Magic Trail -->
        <path d="M-165 78 Q-78 62 12 46" fill="none" stroke="url(#m3d-xp-trail)" stroke-width="5" stroke-linecap="round" opacity="0.88" />
        <path d="M-142 64 Q-68 50 8 38" fill="none" stroke="url(#m3d-xp-trail)" stroke-width="2" stroke-linecap="round" opacity="0.58" />
        <circle cx="-130" cy="68" r="2.3" fill="#fef08a" opacity="0.7" />
        <circle cx="-94" cy="58" r="2" fill="#fffbeb" opacity="0.88" />
        <circle cx="-58" cy="62" r="2.7" fill="#fde047" opacity="0.72" />
        <circle cx="-30" cy="48" r="1.8" fill="#fef9c3" opacity="0.92" />
        <path d="M-76 47 L-74.8 51.2 L-70.5 52.5 L-74.8 53.8 L-76 58 L-77.2 53.8 L-81.5 52.5 L-77.2 51.2 Z" fill="#fef9c3" opacity="0.85" />

        <!-- Reins attached directly to Santa's gloved hand -->
        <path d="M76 21 Q120 43 157 37 Q192 33 216 32 Q252 29 282 24" fill="none" stroke="#fde68a" stroke-width="1.45" stroke-linecap="round" opacity="0.95" />
        <path d="M75 23 Q122 46 161 39 Q195 36 220 34 Q256 32 284 26.5" fill="none" stroke="#f59e0b" stroke-width="1.15" stroke-linecap="round" opacity="0.82" />

        <!-- Gift Sack + Candy Cane + Wrapped Gifts (tucked neatly behind Santa) -->
        <path d="M12 33 Q-1 9 19 3 Q38 -2 46 15 L50 35 Z" fill="#92400e" stroke="#78350f" stroke-width="1.2" />
        <path d="M14 14 Q26 17 38 13" fill="none" stroke="#fde68a" stroke-width="1.4" stroke-linecap="round" opacity="0.72" />
        <path d="M17 6 L17 -4 Q17 -10 23 -10 Q28 -10 28 -5" fill="none" stroke="#f8fafc" stroke-width="3.2" stroke-linecap="round" />
        <path d="M17 4 L17 -3 Q17 -9 23 -9" fill="none" stroke="#ef4444" stroke-width="1.7" stroke-dasharray="2.6 2.8" stroke-linecap="round" />
        <rect x="14" y="12" width="13" height="13" rx="2" fill="#10b981" transform="rotate(-14 20 18)" />
        <rect x="19.3" y="12" width="2.6" height="13" fill="#fde047" transform="rotate(-14 20 18)" />
        <path d="M17 11.5 Q20 8.5 23 11.5" fill="none" stroke="#fde047" stroke-width="1.4" stroke-linecap="round" transform="rotate(-14 20 18)" />
        <rect x="26" y="13" width="12" height="12" rx="2" fill="#38bdf8" transform="rotate(10 32 19)" />
        <rect x="30.8" y="13" width="2.4" height="12" fill="#f8fafc" transform="rotate(10 32 19)" />
        <path d="M29 12.5 Q32 9.5 35 12.5" fill="none" stroke="#f8fafc" stroke-width="1.3" stroke-linecap="round" transform="rotate(10 32 19)" />

        <!-- Plush Sleigh Seat Backrest -->
        <path d="M40 34 Q38 19 46 17 Q50 17 50 24 L50 34 Z" fill="#991b1b" stroke="#fbbf24" stroke-width="1.1" />

        <!-- Jolly Santa Claus (detailed 3/4 profile, waving high & holding reins) -->
        <g transform="translate(44, -9)">
          <!-- Far/Back Arm waving joyfully high in the night sky -->
          <path d="M23 26 Q32 20 35 9" fill="none" stroke="#b91c1c" stroke-width="6.8" stroke-linecap="round" />
          <path d="M23 25 Q31.5 19.5 34.5 9.5" fill="none" stroke="#ef4444" stroke-width="2.2" stroke-linecap="round" opacity="0.65" />
          <!-- Waving Cuff & Cozy Mitten with Thumb -->
          <ellipse cx="35" cy="10.2" rx="4.2" ry="2.6" transform="rotate(16 35 10.2)" fill="#f8fafc" />
          <ellipse cx="36.2" cy="5.6" rx="3.5" ry="4" transform="rotate(14 36.2 5.6)" fill="#991b1b" stroke="#7f1d1d" stroke-width="0.7" />
          <ellipse cx="33" cy="6.6" rx="1.7" ry="2.5" transform="rotate(-24 33 6.6)" fill="#b91c1c" />
          <circle cx="37" cy="4.4" r="0.9" fill="#fca5a5" opacity="0.45" />

          <!-- (Hat is drawn as one continuous curved cone above the brim below) -->

          <!-- Rounded Velvet Coat Torso -->
          <path d="M0 43 C-0.5 29 5 22.5 14.5 22.5 C23.5 22.5 28.5 28.5 29 43 Z" fill="url(#m3d-xp-santa-coat)" stroke="#7f1d1d" stroke-width="0.75" />
          <!-- Center Fur Placket & Hem Trim -->
          <path d="M16 24 L17.6 42.5" stroke="#f8fafc" stroke-width="3.6" stroke-linecap="round" />
          <path d="M0 41.2 H29" stroke="#ffffff" stroke-width="3.2" stroke-linecap="round" />
          <!-- Broad Leather Belt & Gleaming Gold Buckle -->
          <path d="M0.3 34.8 Q14.5 37 28.3 34.6 L28.5 38.6 Q14.5 41 0.2 38.8 Z" fill="#1e293b" />
          <rect x="12.4" y="34.1" width="8.6" height="6.6" rx="1.6" fill="#fde047" stroke="#b45309" stroke-width="0.9" />
          <rect x="14.5" y="35.7" width="4.4" height="3.3" rx="0.6" fill="#1e293b" />
          <path d="M13.6 35.2 H16" stroke="#fef9c3" stroke-width="0.9" stroke-linecap="round" />

          <!-- Fluffy Fur Shoulder Capelet -->
          <path d="M2.5 25 Q7 20.5 14.5 21 Q22 20.5 25.5 24.5 Q22 27.6 17.5 26.2 Q13.5 28.2 9.5 26.4 Q5.5 27.4 2.5 25 Z" fill="#ffffff" />
          <path d="M4.5 25.6 Q9 27.6 14 26.2 Q19 27.4 24 25" fill="none" stroke="#cbd5e1" stroke-width="0.9" stroke-linecap="round" opacity="0.8" />

          <!-- Near/Foreground Arm holding the golden reins (drawn behind beard tip) -->
          <path d="M6.5 26.6 Q16.5 31.8 28.8 30.4" fill="none" stroke="url(#m3d-xp-santa-coat)" stroke-width="6.4" stroke-linecap="round" />
          <ellipse cx="28.8" cy="30.2" rx="2.8" ry="4.1" transform="rotate(-12 28.8 30.2)" fill="#ffffff" />
          <ellipse cx="32.4" cy="30.2" rx="3.4" ry="3.2" fill="#78350f" stroke="#451a03" stroke-width="0.7" />
          <ellipse cx="31.2" cy="27.8" rx="1.6" ry="1.8" fill="#92400e" />
          <circle cx="33.2" cy="29.4" r="0.8" fill="#fcd34d" opacity="0.45" />

          <!-- Ear & Warm Peachy Head -->
          <circle cx="8" cy="14.8" r="2.6" fill="#fdba74" />
          <circle cx="8.1" cy="14.9" r="1.2" fill="#f9a8d4" opacity="0.55" />
          <ellipse cx="16.4" cy="14" rx="8.4" ry="7.8" fill="url(#m3d-xp-santa-skin)" />
          <!-- Hair Puff behind ear -->
          <circle cx="7.4" cy="11.6" r="2.4" fill="#f8fafc" />

          <!-- Lush Layered Beard with Soft Shading -->
          <path d="M8.2 15.2 C7.2 22.8 13.4 28.6 19.6 27.4 C24.8 26.2 27.4 21.4 25.4 16.2 C24 14.8 21.6 15.4 18.8 15.8 C15 16.2 10.6 14 8.2 15.2 Z" fill="#e2e8f0" />
          <path d="M8.7 15 C7.8 21.6 13.6 27 19.4 25.8 C24.4 24.8 26.6 20.6 24.8 15.8 C23.2 14.4 20.6 15.2 18 15.6 C14.6 16 10.8 13.8 8.7 15 Z" fill="#ffffff" />

          <!-- Rosy Cheeks, Cheerful Smile & Round Nose -->
          <circle cx="15.4" cy="15.6" r="2" fill="#fda4af" opacity="0.72" />
          <circle cx="24" cy="15.2" r="1.6" fill="#fda4af" opacity="0.62" />
          <path d="M18 18.4 Q20.4 20.4 22.6 18.2" fill="none" stroke="#b91c1c" stroke-width="1.25" stroke-linecap="round" />

          <!-- Curled Classic Mustache -->
          <path d="M20.4 16.4 C17.6 15.2 14.2 16 12.6 18.2 C14.8 18.8 17.8 18.4 20.4 17.2 C22.4 18.2 24.8 18.2 26.6 17 C25.2 15.4 22.6 15.2 20.4 16.4 Z" fill="#f8fafc" stroke="#cbd5e1" stroke-width="0.65" stroke-linejoin="round" />
          <!-- Round Jolly Nose -->
          <ellipse cx="21.4" cy="14.4" rx="2.5" ry="1.95" fill="#fb7185" />
          <circle cx="20.8" cy="13.7" r="0.7" fill="#ffe4e6" opacity="0.9" />

          <!-- Twinkling Eyes, Gold Spectacles & Bushy Brows -->
          <circle cx="18.2" cy="12" r="1.15" fill="#0f172a" />
          <circle cx="18.6" cy="11.6" r="0.4" fill="#ffffff" />
          <circle cx="22.8" cy="11.8" r="0.95" fill="#0f172a" />
          <circle cx="23.1" cy="11.45" r="0.32" fill="#ffffff" />
          <circle cx="18.2" cy="12" r="2.2" fill="#e0f2fe" fill-opacity="0.18" stroke="#fde047" stroke-width="0.75" />
          <path d="M16 12 L9.4 13.4" stroke="#fde047" stroke-width="0.65" />
          <path d="M15.4 9.6 Q17.9 8.2 20.2 9.4" fill="none" stroke="#ffffff" stroke-width="1.9" stroke-linecap="round" />
          <path d="M21.4 9.3 Q23.2 8.2 24.8 9.2" fill="none" stroke="#ffffff" stroke-width="1.65" stroke-linecap="round" />

          <!-- Continuous Floppy Conical Santa Hat & Fluffy Scalloped Brim -->
          <path d="M23.8 6.8 C23.2 -0.6 15.6 -4.6 7.4 -1.6 C1.4 0.5 -3.4 2.8 -6.6 5.2 L-5.8 6.6 C-1.8 4.4 2.6 4.2 6.8 6.8 Z" fill="url(#m3d-xp-santa-coat)" stroke="#7f1d1d" stroke-width="0.6" stroke-linejoin="round" />
          <!-- Soft velvet highlight along the top curve & gentle fold crease -->
          <path d="M20.8 2.4 C16.6 -1.6 10.6 -2.2 5.4 -0.1 C1.2 1.5 -2.2 3.1 -4.6 4.6" fill="none" stroke="#fca5a5" stroke-width="1.15" stroke-linecap="round" opacity="0.48" />
          <path d="M10.4 4.8 Q7.2 2.6 4 3.4" fill="none" stroke="#7f1d1d" stroke-width="0.85" stroke-linecap="round" opacity="0.42" />
          <!-- Fluffy Pom-Pom at Hat Tip -->
          <circle cx="-7.2" cy="6.4" r="3.45" fill="#cbd5e1" />
          <circle cx="-7.5" cy="5.8" r="3.2" fill="#ffffff" />
          <!-- Fluffy Scalloped Fur Brim -->
          <path d="M5.6 7.6 C5.4 5.2 8 4.2 10 5 C12 3.8 15.4 3.8 17.8 5 C20.2 4 23.4 4.6 24.4 6.8 C24.8 8.6 23.2 9.6 21 9.3 C17 8.6 11.4 8.8 7.6 9.4 C6.1 9.6 5.6 8.8 5.6 7.6 Z" fill="#ffffff" />
          <path d="M7.4 8.9 Q15 8 22.6 8.8" fill="none" stroke="#cbd5e1" stroke-width="0.7" opacity="0.85" />
        </g>

        <!-- Crimson & Gold Ornate Sleigh + Glowing Prow Lantern -->
        <path d="M7 27 Q5 42 22 44 L78 44 Q91 44 93 29 Q94 21 84 21 Q78 21 78 27 Q78 33 70 33 L24 33 Q14 33 13 23 Z" fill="url(#m3d-xp-sleigh-body)" stroke="#7f1d1d" stroke-width="1.4" />
        <!-- Gold Top Rail Trim & Curved Side Filigree -->
        <path d="M13 23 Q14 33 24 33 L70 33 Q78 33 78 27 Q78 21 84 21 Q94 21 93 29" fill="none" stroke="#fde047" stroke-width="1.8" stroke-linecap="round" opacity="0.92" />
        <path d="M14 36.2 L76 36.2" stroke="#fbbf24" stroke-width="2" stroke-linecap="round" />
        <path d="M20 40.5 Q29 37.5 38 40.5 Q47 37.5 56 40.5 Q65 37.5 74 40.5" fill="none" stroke="#fde68a" stroke-width="1.15" opacity="0.88" />
        <path d="M81 36 Q87 35 88 29" fill="none" stroke="#fde68a" stroke-width="1.2" stroke-linecap="round" opacity="0.72" />
        <path d="M3 51.5 L84 51.5 Q97 51.5 101 40.5 Q103 34 96 32" fill="none" stroke="#fbbf24" stroke-width="3.5" stroke-linecap="round" />
        <path d="M6 50.6 L84 50.6 Q95.5 50.6 99.6 40" fill="none" stroke="#fef9c3" stroke-width="0.9" stroke-linecap="round" opacity="0.75" />
        <path d="M24 44 L22 51.5 M63 44 L65 51.5" stroke="#f59e0b" stroke-width="2.6" stroke-linecap="round" />
        <!-- Prow Lantern -->
        <circle cx="94" cy="24" r="14" fill="url(#m3d-xp-lantern-glow)" />
        <path d="M91.5 21 H96.5 L95.8 27 H92.2 Z" fill="#fef08a" stroke="#b45309" stroke-width="0.9" stroke-linejoin="round" />
        <path d="M91 21 L94 18.8 L97 21 Z" fill="#b45309" />

        <!-- Reindeer 1 (Back) -->
        <g transform="translate(128, 19) scale(0.92)">
          <path d="M6 25 L-3 36 M12 26 L8 37 M26 25 L32 35 M31 24 L40 31" stroke="#78350f" stroke-width="3.2" stroke-linecap="round" />
          <ellipse cx="19" cy="21" rx="16" ry="8.5" fill="#7c2d12" />
          <circle cx="2" cy="18" r="2.8" fill="#fef3c7" />
          <path d="M30 18 L36 6 L43 9 L36 22 Z" fill="#7c2d12" />
          <ellipse cx="42" cy="7" rx="7.5" ry="4.5" transform="rotate(-10 42 7)" fill="#92400e" />
          <path d="M38 3 L35 -7 M36 -2 L31 -4 M41 2 L44 -8 M42.5 -3 L48 -4" stroke="#fef3c7" stroke-width="1.8" stroke-linecap="round" fill="none" />
          <path d="M29 14 L34 25" stroke="#dc2626" stroke-width="3" stroke-linecap="round" />
          <circle cx="32" cy="20" r="2" fill="#fde047" />
          <circle cx="43.5" cy="5.5" r="1.1" fill="#0f172a" />
          <circle cx="49" cy="6.8" r="1.5" fill="#451a03" />
        </g>

        <!-- Reindeer 2 (Middle) -->
        <g transform="translate(186, 13) scale(0.96)">
          <path d="M6 25 L-3 36 M12 26 L8 37 M26 25 L32 35 M31 24 L40 31" stroke="#78350f" stroke-width="3.2" stroke-linecap="round" />
          <ellipse cx="19" cy="21" rx="16" ry="8.5" fill="#92400e" />
          <circle cx="2" cy="18" r="2.8" fill="#fef3c7" />
          <path d="M30 18 L36 6 L43 9 L36 22 Z" fill="#92400e" />
          <ellipse cx="42" cy="7" rx="7.5" ry="4.5" transform="rotate(-10 42 7)" fill="#a16207" />
          <path d="M38 3 L35 -7 M36 -2 L31 -4 M41 2 L44 -8 M42.5 -3 L48 -4" stroke="#fef3c7" stroke-width="1.8" stroke-linecap="round" fill="none" />
          <path d="M29 14 L34 25" stroke="#dc2626" stroke-width="3" stroke-linecap="round" />
          <circle cx="32" cy="20" r="2" fill="#fde047" />
          <circle cx="43.5" cy="5.5" r="1.1" fill="#0f172a" />
          <circle cx="49" cy="6.8" r="1.5" fill="#451a03" />
        </g>

        <!-- Reindeer 3 (Lead - Rudolph!) -->
        <g transform="translate(248, 5)">
          <path d="M6 26 L-4 37 M13 27 L9 38 M28 25 L35 35 M33 23 L43 30" stroke="#78350f" stroke-width="3.4" stroke-linecap="round" />
          <ellipse cx="20" cy="21.5" rx="17" ry="9" fill="#a16207" />
          <ellipse cx="20" cy="25" rx="10" ry="3.5" fill="#fde68a" opacity="0.38" />
          <circle cx="2" cy="18" r="3" fill="#fef3c7" />
          <path d="M32 18 L39 5 L47 8 L39 22 Z" fill="#a16207" />
          <ellipse cx="45" cy="6.5" rx="8.2" ry="4.8" transform="rotate(-12 45 6.5)" fill="#b45309" />
          <path d="M40 2 L36 -9 M38 -3 L32 -6 M43 1 L46 -10 M44.5 -4 L51 -5" stroke="#fef3c7" stroke-width="2" stroke-linecap="round" fill="none" />
          <path d="M31 13.5 L36 25" stroke="#dc2626" stroke-width="3.2" stroke-linecap="round" />
          <circle cx="34" cy="20" r="2.2" fill="#fde047" />
          <circle cx="46" cy="5" r="1.2" fill="#0f172a" />
          <circle cx="53.5" cy="6" r="12" fill="url(#m3d-xp-rudolph-glow)" />
          <circle cx="53.5" cy="6" r="2.8" fill="#ff3b3f" />
          <circle cx="52.6" cy="5.1" r="0.9" fill="#ffe4e6" />
        </g>
      </g>

      <!-- Far Mountain Range -->
      <path d="M0 300 L95 210 L215 280 L345 186 L478 272 L615 196 L740 264 L800 232 L800 420 L0 420 Z" fill="url(#m3d-xp-mtn-far)" />
      <!-- Moonlight Snow Facets -->
      <path d="M95 210 L132 242 L108 236 L95 248 L80 236 L64 240 Z" fill="#dbeafe" opacity="0.62" />
      <path d="M345 186 L396 226 L368 218 L345 234 L322 218 L300 226 Z" fill="#e0f2fe" opacity="0.72" />
      <path d="M615 196 L660 228 L636 222 L615 236 L594 222 L572 230 Z" fill="#fef9c3" opacity="0.54" />

      <!-- Mid Mountain Ridge + Valley Mist -->
      <path d="M0 318 L145 256 L285 304 L435 248 L595 296 L745 254 L800 282 L800 420 L0 420 Z" fill="url(#m3d-xp-mtn-mid)" opacity="0.86" />
      <rect x="0" y="255" width="800" height="72" fill="url(#m3d-xp-mist)" />

      <!-- Mid Snow Slope -->
      <path d="M0 322 Q190 272 390 312 T800 290 L800 420 L0 420 Z" fill="url(#m3d-xp-snow-1)" />

      <!-- Background Pine Forest -->
      <g fill="#0c3638">
        <path d="M58 290 L38 332 L78 332 Z" />
        <path d="M58 270 L42 306 L74 306 Z" />
        <path d="M104 282 L78 336 L130 336 Z" />
        <path d="M104 256 L84 304 L124 304 Z" />
        <path d="M150 292 L130 332 L170 332 Z" />
        <path d="M674 284 L648 334 L700 334 Z" />
        <path d="M674 258 L654 304 L694 304 Z" />
        <path d="M726 270 L696 334 L756 334 Z" />
        <path d="M726 244 L702 298 L750 298 Z" />
      </g>
      <g fill="#e0f2fe" opacity="0.88">
        <path d="M104 256 L93 280 L104 275 L115 280 Z" />
        <path d="M674 258 L663 282 L674 277 L685 282 Z" />
        <path d="M726 244 L714 270 L726 264 L738 270 Z" />
      </g>

      <!-- Warm Light Pools on Snow outside the Cabin -->
      <ellipse cx="590" cy="336" rx="44" ry="14" fill="url(#m3d-xp-window-pool)" />
      <ellipse cx="630" cy="336" rx="40" ry="14" fill="url(#m3d-xp-window-pool)" />

      <!-- Cozy North Pole Cabin -->
      <g transform="translate(556, 260)">
        <!-- Chimney & Drifting Smoke -->
        <rect x="65" y="0" width="13" height="26" rx="1.5" fill="#7c2d12" />
        <rect x="63" y="-2" width="17" height="5" rx="2" fill="#f8fafc" />
        <g class="m3d-xp-smoke" fill="#e2e8f0">
          <circle cx="72" cy="-10" r="5" opacity="0.45" />
          <circle cx="79" cy="-21" r="7" opacity="0.32" />
          <circle cx="88" cy="-34" r="9" opacity="0.2" />
        </g>
        <!-- Timber Walls & Trim -->
        <rect x="11" y="28" width="78" height="46" rx="3" fill="#78350f" />
        <rect x="11" y="28" width="78" height="4" fill="#451a03" opacity="0.45" />
        <path d="M11 40 H89 M11 52 H89 M11 64 H89" stroke="#451a03" stroke-width="1" opacity="0.35" />
        <!-- Thick Snowy Gable Roof -->
        <path d="M-2 32 L50 0 L102 32 L93 38 L50 11 L7 38 Z" fill="#f8fafc" />
        <path d="M6 34 L50 7 L94 34" fill="none" stroke="#93c5fd" stroke-width="1.8" opacity="0.65" />
        <!-- Glowing Multipane Windows -->
        <rect x="19" y="38" width="20" height="17" rx="2" fill="#fde047" />
        <path d="M29 38 V55 M19 46.5 H39" stroke="#78350f" stroke-width="1.8" />
        <rect x="61" y="38" width="20" height="17" rx="2" fill="#fde047" />
        <path d="M71 38 V55 M61 46.5 H81" stroke="#78350f" stroke-width="1.8" />
        <!-- Window Halo -->
        <rect x="14" y="33" width="30" height="27" rx="7" fill="#fbbf24" opacity="0.28" filter="url(#m3d-xp-soft-glow)" />
        <rect x="56" y="33" width="30" height="27" rx="7" fill="#fbbf24" opacity="0.28" filter="url(#m3d-xp-soft-glow)" />
        <!-- Door, Wreath & Steps -->
        <rect x="44" y="47" width="12" height="27" rx="2" fill="#451a03" />
        <circle cx="53" cy="61" r="1.2" fill="#fde047" />
        <circle cx="50" cy="54" r="3.4" fill="none" stroke="#16a34a" stroke-width="1.9" />
        <circle cx="50" cy="50.8" r="1.2" fill="#ef4444" />
        <rect x="40" y="72" width="20" height="4" rx="1.5" fill="#92400e" />
      </g>

      <!-- Tiny North Pole Lamppost -->
      <g transform="translate(534, 294)">
        <rect x="-1.5" y="6" width="3" height="38" fill="#1e293b" />
        <circle cx="0" cy="5" r="16" fill="url(#m3d-xp-lantern-glow)" class="m3d-xp-lamp" />
        <circle cx="0" cy="5" r="3.4" fill="#fef08a" />
      </g>

      <!-- Foreground Snow Drifts -->
      <path d="M0 356 Q220 314 465 352 T800 334 L800 420 L0 420 Z" fill="url(#m3d-xp-snow-2)" />

      <!-- Foreground Decorated Christmas Spruce -->
      <g transform="translate(86, 246)">
        <rect x="-6" y="106" width="12" height="20" rx="2" fill="#78350f" />
        <path d="M0 44 L-40 110 L40 110 Z" fill="#115e59" />
        <path d="M0 22 L-30 78 L30 78 Z" fill="#0f766e" />
        <path d="M0 0 L-22 46 L22 46 Z" fill="#0d9488" />
        <path d="M0 0 L-11 23 L0 18 L11 23 Z" fill="#f8fafc" />
        <path d="M-21 58 L-10 53 L-2 58 L9 52 L21 58 L13 46 L0 51 L-13 46 Z" fill="#f8fafc" opacity="0.9" />
        <!-- Star Topper & String Lights -->
        <path d="M0 -11 L2.8 -3 L10.5 -3 L4.2 1.6 L6.4 9 L0 4.5 L-6.4 9 L-4.2 1.6 L-10.5 -3 L-2.8 -3 Z" fill="#fde047" />
        <circle cx="-8" cy="34" r="2.8" fill="#ef4444" />
        <circle cx="11" cy="40" r="2.6" fill="#fde047" />
        <circle cx="-17" cy="68" r="2.9" fill="#38bdf8" />
        <circle cx="4" cy="70" r="2.8" fill="#fde047" />
        <circle cx="19" cy="94" r="2.9" fill="#ef4444" />
        <circle cx="-13" cy="96" r="2.8" fill="#fde047" />
        <circle cx="6" cy="98" r="2.6" fill="#38bdf8" />
      </g>

      <!-- Multi-depth Falling Snow -->
      <g class="m3d-xp-snowfall" fill="#ffffff">
        <circle cx="48" cy="30" r="2.6" opacity="0.8" />
        <circle cx="132" cy="112" r="1.9" opacity="0.58" />
        <circle cx="222" cy="52" r="2.8" opacity="0.74" />
        <circle cx="322" cy="146" r="2" opacity="0.56" />
        <circle cx="406" cy="54" r="2.5" opacity="0.7" />
        <circle cx="514" cy="106" r="2.7" opacity="0.76" />
        <circle cx="604" cy="176" r="2" opacity="0.58" />
        <circle cx="712" cy="116" r="2.6" opacity="0.72" />
        <circle cx="188" cy="212" r="2.2" opacity="0.56" />
        <circle cx="364" cy="238" r="2.5" opacity="0.6" />
        <circle cx="496" cy="218" r="1.9" opacity="0.58" />
        <circle cx="766" cy="204" r="2.8" opacity="0.72" />
        <circle cx="28" cy="242" r="2.3" opacity="0.64" />
        <circle cx="456" cy="166" r="1.6" opacity="0.5" />
      </g>
    </svg>
  `;

export const renderJanuaryPassLandscapeSvg = () => `
    <svg class="m3d-pass-scene-svg" viewBox="0 0 800 420" preserveAspectRatio="xMidYMid slice" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="m3d-jan-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#06051c" />
          <stop offset="44%" stop-color="#151346" />
          <stop offset="76%" stop-color="#272469" />
          <stop offset="100%" stop-color="#2b3d74" />
        </linearGradient>
        <linearGradient id="m3d-jan-horizon" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#6366f1" stop-opacity="0" />
          <stop offset="35%" stop-color="#8b5cf6" stop-opacity="0.26" />
          <stop offset="62%" stop-color="#f59e0b" stop-opacity="0.2" />
          <stop offset="100%" stop-color="#38bdf8" stop-opacity="0" />
        </linearGradient>
        <radialGradient id="m3d-jan-fw-gold" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#fef9c3" stop-opacity="0.78" />
          <stop offset="40%" stop-color="#fbbf24" stop-opacity="0.28" />
          <stop offset="100%" stop-color="#f59e0b" stop-opacity="0" />
        </radialGradient>
        <radialGradient id="m3d-jan-fw-cyan" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#cffafe" stop-opacity="0.7" />
          <stop offset="44%" stop-color="#38bdf8" stop-opacity="0.24" />
          <stop offset="100%" stop-color="#0ea5e9" stop-opacity="0" />
        </radialGradient>
        <radialGradient id="m3d-jan-fw-pink" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#fce7f3" stop-opacity="0.64" />
          <stop offset="44%" stop-color="#f472b6" stop-opacity="0.22" />
          <stop offset="100%" stop-color="#ec4899" stop-opacity="0" />
        </radialGradient>
        <linearGradient id="m3d-jan-comet" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#fde047" stop-opacity="0" />
          <stop offset="62%" stop-color="#fde68a" stop-opacity="0.34" />
          <stop offset="100%" stop-color="#fef9c3" stop-opacity="0.88" />
        </linearGradient>
        <linearGradient id="m3d-jan-mtn" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#2c316b" />
          <stop offset="100%" stop-color="#14183b" />
        </linearGradient>
        <linearGradient id="m3d-jan-ridge" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#1c1f4a" />
          <stop offset="100%" stop-color="#0f122e" />
        </linearGradient>
        <linearGradient id="m3d-jan-lake" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#1e2a5a" />
          <stop offset="100%" stop-color="#0b1026" />
        </linearGradient>
        <filter id="m3d-jan-blur" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="7" />
        </filter>
      </defs>

      <!-- Royal Midnight Sky -->
      <rect width="800" height="420" fill="url(#m3d-jan-sky)" />
      <ellipse cx="400" cy="238" rx="460" ry="96" fill="url(#m3d-jan-horizon)" filter="url(#m3d-jan-blur)" />

      <!-- Stars & Constellations -->
      <g class="m3d-xp-stars" fill="#fef3c7">
        <circle cx="48" cy="48" r="1.4" opacity="0.82" />
        <circle cx="108" cy="118" r="1.2" opacity="0.6" />
        <circle cx="196" cy="36" r="1.8" opacity="0.88" />
        <circle cx="288" cy="84" r="1.3" opacity="0.68" />
        <circle cx="344" cy="38" r="1.6" opacity="0.82" />
        <circle cx="476" cy="44" r="1.4" opacity="0.72" />
        <circle cx="536" cy="116" r="1.2" opacity="0.62" />
        <circle cx="692" cy="42" r="1.7" opacity="0.86" />
        <circle cx="754" cy="108" r="1.3" opacity="0.68" />
        <circle cx="88" cy="196" r="1.2" opacity="0.54" />
        <circle cx="728" cy="186" r="1.4" opacity="0.58" />
        <path d="M524 58 L525.2 63.2 L530.5 64.5 L525.2 65.8 L524 71 L522.8 65.8 L517.5 64.5 L522.8 63.2 Z" fill="#fefce8" opacity="0.85" />
      </g>

      <!-- Sweeping Golden Comet Tail of the Star of Bethlehem / Three Kings -->
      <path d="M128 192 Q265 130 402 98" fill="none" stroke="url(#m3d-jan-comet)" stroke-width="14" stroke-linecap="round" opacity="0.5" filter="url(#m3d-jan-blur)" />
      <path d="M168 174 Q286 122 402 98" fill="none" stroke="url(#m3d-jan-comet)" stroke-width="3.5" stroke-linecap="round" opacity="0.82" />

      <!-- Radiant Golden Star of the Three Kings -->
      <g class="m3d-jan-star" transform="translate(402, 98)">
        <circle cx="0" cy="0" r="62" fill="url(#m3d-jan-fw-gold)" opacity="0.88" />
        <path d="M0 -42 L5.5 -6.5 L42 0 L5.5 6.5 L0 48 L-5.5 6.5 L-42 0 L-5.5 -6.5 Z" fill="#fef9c3" />
        <path d="M-19 -19 L-3.5 -3.5 L0 -15 L3.5 -3.5 L19 -19 L6.5 -2 L19 19 L2.5 5.5 L0 16 L-2.5 5.5 L-19 19 L-6.5 -2 Z" fill="#fde047" opacity="0.78" />
        <circle cx="0" cy="0" r="6" fill="#ffffff" />
      </g>

      <!-- New Year Chrysanthemum Fireworks (Gold Left) -->
      <g class="m3d-jan-fw-a" transform="translate(172, 118)">
        <circle cx="0" cy="0" r="84" fill="url(#m3d-jan-fw-gold)" />
        <g stroke="#fde047" stroke-width="2.4" stroke-linecap="round">
          <line x1="0" y1="-16" x2="0" y2="-58" />
          <line x1="0" y1="16" x2="0" y2="58" />
          <line x1="-16" y1="0" x2="-58" y2="0" />
          <line x1="16" y1="0" x2="58" y2="0" />
          <line x1="12" y1="-12" x2="42" y2="-42" />
          <line x1="-12" y1="-12" x2="-42" y2="-42" />
          <line x1="12" y1="12" x2="42" y2="42" />
          <line x1="-12" y1="12" x2="-42" y2="42" />
        </g>
        <g stroke="#fef9c3" stroke-width="1.5" stroke-linecap="round" opacity="0.9">
          <line x1="6" y1="-18" x2="20" y2="-50" />
          <line x1="-6" y1="-18" x2="-20" y2="-50" />
          <line x1="18" y1="-6" x2="50" y2="-20" />
          <line x1="-18" y1="-6" x2="-50" y2="-20" />
          <line x1="18" y1="6" x2="50" y2="20" />
          <line x1="-18" y1="6" x2="-50" y2="20" />
          <line x1="6" y1="18" x2="20" y2="50" />
          <line x1="-6" y1="18" x2="-20" y2="50" />
        </g>
        <g fill="#fef9c3">
          <circle cx="0" cy="-64" r="2.6" />
          <circle cx="46" cy="-46" r="2.4" />
          <circle cx="-46" cy="-46" r="2.4" />
          <circle cx="64" cy="0" r="2.2" />
          <circle cx="-64" cy="0" r="2.2" />
          <circle cx="46" cy="46" r="2" />
          <circle cx="-46" cy="46" r="2" />
        </g>
      </g>

      <!-- Cyan & Sapphire Burst (Right) -->
      <g class="m3d-jan-fw-b" transform="translate(626, 110)">
        <circle cx="0" cy="0" r="78" fill="url(#m3d-jan-fw-cyan)" />
        <g stroke="#38bdf8" stroke-width="2.2" stroke-linecap="round">
          <line x1="0" y1="-14" x2="0" y2="-54" />
          <line x1="0" y1="14" x2="0" y2="54" />
          <line x1="-14" y1="0" x2="-54" y2="0" />
          <line x1="14" y1="0" x2="54" y2="0" />
          <line x1="10" y1="-10" x2="38" y2="-38" />
          <line x1="-10" y1="-10" x2="-38" y2="-38" />
          <line x1="10" y1="10" x2="38" y2="38" />
          <line x1="-10" y1="10" x2="-38" y2="38" />
        </g>
        <g stroke="#cffafe" stroke-width="1.4" stroke-linecap="round" opacity="0.88">
          <line x1="5" y1="-16" x2="17" y2="-44" />
          <line x1="-5" y1="-16" x2="-17" y2="-44" />
          <line x1="16" y1="5" x2="44" y2="17" />
          <line x1="-16" y1="5" x2="-44" y2="17" />
        </g>
        <circle cx="0" cy="-60" r="2.5" fill="#e0f2fe" />
        <circle cx="43" cy="-43" r="2.4" fill="#7dd3fc" />
        <circle cx="-43" cy="-43" r="2.4" fill="#7dd3fc" />
      </g>

      <!-- Rose-Magenta Burst -->
      <g class="m3d-jan-fw-a" transform="translate(284, 184) scale(0.6)">
        <circle cx="0" cy="0" r="68" fill="url(#m3d-jan-fw-pink)" />
        <g stroke="#f472b6" stroke-width="2.6" stroke-linecap="round">
          <line x1="0" y1="-14" x2="0" y2="-46" />
          <line x1="0" y1="14" x2="0" y2="46" />
          <line x1="-14" y1="0" x2="-46" y2="0" />
          <line x1="14" y1="0" x2="46" y2="0" />
          <line x1="10" y1="-10" x2="32" y2="-32" />
          <line x1="-10" y1="-10" x2="-32" y2="-32" />
          <line x1="10" y1="10" x2="32" y2="32" />
          <line x1="-10" y1="10" x2="-32" y2="32" />
        </g>
      </g>

      <!-- Distant Alpine Peaks reflecting starlight -->
      <path d="M0 302 L120 208 L260 288 L408 200 L560 278 L688 210 L800 276 L800 420 L0 420 Z" fill="url(#m3d-jan-mtn)" />
      <path d="M120 208 L156 234 L134 229 L120 241 L104 229 L86 236 Z" fill="#fef9c3" opacity="0.58" />
      <path d="M408 200 L446 226 L426 222 L408 234 L390 222 L370 228 Z" fill="#fef3c7" opacity="0.72" />
      <path d="M688 210 L722 234 L702 229 L688 240 L672 229 L654 236 Z" fill="#bae6fd" opacity="0.62" />

      <!-- Frozen Mirror Lake reflecting starlight -->
      <rect x="0" y="316" width="800" height="104" fill="url(#m3d-jan-lake)" />
      <g opacity="0.46">
        <rect x="386" y="324" width="32" height="2.4" rx="1.2" fill="#fef08a" />
        <rect x="372" y="334" width="60" height="2" rx="1" fill="#fde68a" />
        <rect x="394" y="344" width="24" height="1.8" rx="0.9" fill="#fef9c3" />
        <rect x="164" y="328" width="18" height="2" rx="1" fill="#fde047" />
        <rect x="616" y="328" width="20" height="2" rx="1" fill="#38bdf8" />
      </g>

      <!-- Mid Ridge with Silhouetted Three Kings Caravan heading toward the Star -->
      <path d="M0 324 Q190 268 380 310 Q560 342 800 286 L800 420 L0 420 Z" fill="url(#m3d-jan-ridge)" />

      <!-- Three Kings Silhouettes with Golden Crowns & Glowing Lantern -->
      <g transform="translate(198, 250)" fill="#0f122e">
        <!-- King 1 -->
        <path d="M0 44 L4 22 Q10 17 16 22 L20 44 Z" />
        <circle cx="10" cy="14" r="4.5" />
        <path d="M5.5 11 L7 6 L10 9.5 L13 6 L14.5 11 Z" fill="#fde047" />
        <path d="M16 27 L24 22" stroke="#0f122e" stroke-width="2" stroke-linecap="round" />
        <circle cx="24.5" cy="24" r="6" fill="url(#m3d-jan-fw-gold)" opacity="0.9" />
        <circle cx="24.5" cy="24" r="1.8" fill="#fef08a" />

        <!-- King 2 -->
        <g transform="translate(28, 3)">
          <path d="M0 44 L4 22 Q10 17 16 22 L20 44 Z" />
          <circle cx="10" cy="14" r="4.4" />
          <path d="M5.6 11 L7 6.5 L10 9.5 L13 6.5 L14.4 11 Z" fill="#f59e0b" />
        </g>

        <!-- King 3 -->
        <g transform="translate(56, 7)">
          <path d="M0 42 L4 21 Q10 16 16 21 L20 42 Z" />
          <circle cx="10" cy="13" r="4.3" />
          <path d="M5.7 10 L7 5.5 L10 8.5 L13 5.5 L14.3 10 Z" fill="#fde047" />
        </g>
      </g>

      <!-- Glowing Village Silhouette on Right -->
      <g fill="#0c1028">
        <rect x="610" y="286" width="24" height="34" rx="1" />
        <path d="M606 286 L622 272 L638 286 Z" />
        <rect x="640" y="276" width="20" height="44" rx="1" />
        <rect x="666" y="290" width="28" height="30" rx="1" />
        <path d="M663 290 L680 278 L697 290 Z" />
      </g>
      <g fill="#fde047">
        <rect x="616" y="294" width="4" height="6" />
        <rect x="625" y="294" width="4" height="6" />
        <rect x="646" y="285" width="4" height="6" />
        <rect x="652" y="298" width="4" height="6" />
        <rect x="674" y="298" width="5" height="6" />
        <rect x="683" y="298" width="4" height="6" />
      </g>

      <!-- Golden Stardust & Snowflakes -->
      <g class="m3d-xp-snowfall">
        <circle cx="88" cy="148" r="2.2" fill="#fef08a" opacity="0.78" />
        <circle cx="242" cy="72" r="2" fill="#ffffff" opacity="0.72" />
        <circle cx="330" cy="128" r="2.1" fill="#7dd3fc" opacity="0.74" />
        <circle cx="496" cy="96" r="2.4" fill="#fef08a" opacity="0.78" />
        <circle cx="566" cy="176" r="2" fill="#f9a8d4" opacity="0.7" />
        <circle cx="712" cy="148" r="2.2" fill="#ffffff" opacity="0.68" />
        <circle cx="426" cy="236" r="2" fill="#fef9c3" opacity="0.64" />
        <circle cx="152" cy="238" r="2.2" fill="#bae6fd" opacity="0.64" />
      </g>
    </svg>
  `;
