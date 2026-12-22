import { PET_SPECIES } from './catalog.js';
import { renderPetSvg } from './petRenderer.js';
import { getActivePet, MAX_STREAK_HEARTS } from './streakState.js';
import { readLanguagePreference } from '../ui/languagePreferences.js';

function isEn() {
  try {
    return String(document?.documentElement?.lang || readLanguagePreference() || 'es')
      .toLowerCase()
      .startsWith('en');
  } catch (_) {
    return false;
  }
}

function escapeHtml(raw) {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function isReducedMotion() {
  try {
    return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch (_) {
    return false;
  }
}

let _cinHeartUid = 0;

function buildHeartSvg(className = '', size = 34) {
  const gradId = `m3dCinHeartG_${++_cinHeartUid}`;
  return `<svg class="m3d-cin-heart-svg ${className}" viewBox="0 0 32 30" width="${size}" height="${size}" aria-hidden="true">
    <defs>
      <radialGradient id="${gradId}" cx="38%" cy="30%" r="72%">
        <stop offset="0%" stop-color="#fff1f2" />
        <stop offset="32%" stop-color="#fb7185" />
        <stop offset="82%" stop-color="#e11d48" />
        <stop offset="100%" stop-color="#9f1239" />
      </radialGradient>
    </defs>
    <path d="M16 27.6C16 27.6 3.2 19.6 2 10.6C1.2 4.8 6 1.2 10.8 2.4C13.4 3 15 4.8 16 6.8C17 4.8 18.6 3 21.2 2.4C26 1.2 30.8 4.8 30 10.6C28.8 19.6 16 27.6 16 27.6Z" fill="url(#${gradId})" stroke="#ffe4e6" stroke-width="1.6" stroke-linejoin="round" />
    <ellipse cx="10.4" cy="9.2" rx="3.1" ry="1.8" transform="rotate(-28 10.4 9.2)" fill="#fff" opacity="0.62" />
  </svg>`;
}

function buildBrokenHeartSvg(className = '', size = 34) {
  const uid = ++_cinHeartUid;
  const gLeft = `m3dCinBrkL_${uid}`;
  const gRight = `m3dCinBrkR_${uid}`;
  return `<svg class="m3d-cin-broken-heart-svg ${className}" viewBox="0 0 36 32" width="${size}" height="${size}" aria-hidden="true">
    <defs>
      <radialGradient id="${gLeft}" cx="40%" cy="32%" r="72%">
        <stop offset="0%" stop-color="#fda4af" />
        <stop offset="55%" stop-color="#9f1239" />
        <stop offset="100%" stop-color="#4c0519" />
      </radialGradient>
      <radialGradient id="${gRight}" cx="60%" cy="32%" r="72%">
        <stop offset="0%" stop-color="#fda4af" />
        <stop offset="55%" stop-color="#881337" />
        <stop offset="100%" stop-color="#4c0519" />
      </radialGradient>
    </defs>
    <g class="m3d-brk-half is-left">
      <path d="M17.2 28.4C17.2 28.4 3.6 20 2.4 11C1.6 5.2 6.4 1.6 11.2 2.8C13.8 3.4 15.6 5.4 16.8 7.6L14.6 12.2L18.4 16.2L14.8 21.4L17.2 28.4Z" fill="url(#${gLeft})" stroke="#fecdd3" stroke-width="1.3" stroke-linejoin="round" opacity="0.88" />
    </g>
    <g class="m3d-brk-half is-right">
      <path d="M18.8 28.4L16.8 21.4L20.4 16.2L16.6 12.2L19.2 7.6C20.4 5.4 22.2 3.4 24.8 2.8C29.6 1.6 34.4 5.2 33.6 11C32.4 20 18.8 28.4 18.8 28.4Z" fill="url(#${gRight})" stroke="#fecdd3" stroke-width="1.3" stroke-linejoin="round" opacity="0.88" />
    </g>
  </svg>`;
}

/**
 * Made, the official Made3D mascot (rounded golden cube inside the sleek hexagon shell),
 * with 2 cute floating gray dot hands so she can wave, play, reach behind her back,
 * and hand out 3 glowing hearts cleanly without arm stems.
 */
export function renderMadeMascotSvg({ prefix = 'm3dcin', size = 148, showHands = true } = {}) {
  const auraId = `${prefix}_aura`;
  const shellId = `${prefix}_shell`;
  const rimId = `${prefix}_rim`;
  const topId = `${prefix}_top`;
  const leftId = `${prefix}_left`;
  const rightId = `${prefix}_right`;
  const visorId = `${prefix}_visor`;
  const pawId = `${prefix}_paw`;
  const pawBackId = `${prefix}_paw_back`;

  const backHandsHtml = showHands
    ? `<!-- Cute gray floating dot hands (back layer when reaching behind back) -->
    <g class="m3d-made-arms-back" aria-hidden="true">
      <g class="m3d-made-arm-back is-left">
        <circle class="m3d-made-hand-dot" cx="12" cy="64" r="6.4" fill="url(#${pawBackId})" stroke="#1e293b" stroke-width="1.3"/>
      </g>
      <g class="m3d-made-arm-back is-right">
        <circle class="m3d-made-hand-dot" cx="76" cy="64" r="6.4" fill="url(#${pawBackId})" stroke="#1e293b" stroke-width="1.3"/>
      </g>
    </g>`
    : '';

  const frontHandsHtml = showHands
    ? `<!-- Cute gray floating dot hands (front layer for waving, giving & celebrating) -->
    <g class="m3d-made-arms-front" aria-hidden="true">
      <g class="m3d-made-arm-front is-left">
        <circle class="m3d-made-hand-dot" cx="3" cy="49" r="7.2" fill="url(#${pawId})" stroke="#334155" stroke-width="1.4"/>
        <circle cx="0.6" cy="46.6" r="2.1" fill="#fff" opacity="0.58"/>
      </g>
      <g class="m3d-made-arm-front is-right">
        <circle class="m3d-made-hand-dot" cx="85" cy="49" r="7.2" fill="url(#${pawId})" stroke="#334155" stroke-width="1.4"/>
        <circle cx="82.6" cy="46.6" r="2.1" fill="#fff" opacity="0.58"/>
      </g>
    </g>`
    : '';

  return `<svg class="m3d-made-cin-svg" viewBox="-14 -6 116 102" width="${size}" height="${size}" aria-hidden="true">
    <defs>
      <radialGradient id="${auraId}" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#fbbf24" stop-opacity="0.44"/>
        <stop offset="58%" stop-color="#6366f1" stop-opacity="0.22"/>
        <stop offset="100%" stop-color="#6366f1" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="${shellId}" x1="20" y1="14" x2="68" y2="78" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#283562"/>
        <stop offset="55%" stop-color="#14192d"/>
        <stop offset="100%" stop-color="#0b0e18"/>
      </linearGradient>
      <linearGradient id="${rimId}" x1="16" y1="14" x2="72" y2="76" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#e0e7ff"/>
        <stop offset="48%" stop-color="#818cf8"/>
        <stop offset="100%" stop-color="#fbbf24"/>
      </linearGradient>
      <linearGradient id="${topId}" x1="26" y1="22" x2="62" y2="42" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#fffbeb"/>
        <stop offset="55%" stop-color="#fde68a"/>
        <stop offset="100%" stop-color="#fbbf24"/>
      </linearGradient>
      <linearGradient id="${leftId}" x1="22" y1="32" x2="44" y2="68" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#fbbf24"/>
        <stop offset="100%" stop-color="#ea580c"/>
      </linearGradient>
      <linearGradient id="${rightId}" x1="44" y1="32" x2="66" y2="68" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#f59e0b"/>
        <stop offset="100%" stop-color="#b45309"/>
      </linearGradient>
      <linearGradient id="${visorId}" x1="44" y1="38" x2="44" y2="62" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#fffef5"/>
        <stop offset="100%" stop-color="#fde68a"/>
      </linearGradient>
      <radialGradient id="${pawId}" cx="36%" cy="30%" r="68%">
        <stop offset="0%" stop-color="#f1f5f9"/>
        <stop offset="48%" stop-color="#94a3b8"/>
        <stop offset="100%" stop-color="#475569"/>
      </radialGradient>
      <radialGradient id="${pawBackId}" cx="40%" cy="34%" r="68%">
        <stop offset="0%" stop-color="#cbd5e1"/>
        <stop offset="55%" stop-color="#64748b"/>
        <stop offset="100%" stop-color="#334155"/>
      </radialGradient>
    </defs>

    <circle class="m3d-made-halo" cx="44" cy="46" r="40" fill="url(#${auraId})"/>

    ${backHandsHtml}

    <g class="m3d-made-body">
      <path d="M40.5 14.5 Q44 12.5 47.5 14.5 L71 28 Q74.5 30 74.5 34 L74.5 60 Q74.5 64 71 66 L47.5 79.5 Q44 81.5 40.5 79.5 L17 66 Q13.5 64 13.5 60 L13.5 34 Q13.5 30 17 28 Z" fill="url(#${shellId})" stroke="url(#${rimId})" stroke-width="3.6" stroke-linejoin="round"/>
      <path d="M19 32 Q44 18 69 32" fill="none" stroke="#fff" stroke-opacity="0.18" stroke-width="2.2" stroke-linecap="round"/>

      <g class="m3d-made-cube">
        <path d="M41.8 23.6 Q44 22.4 46.2 23.6 L62.2 32.8 Q64.2 34 62.2 35.2 L46.2 44.4 Q44 45.6 41.8 44.4 L25.8 35.2 Q23.8 34 25.8 32.8 Z" fill="url(#${topId})" stroke="#fef9c3" stroke-width="1" stroke-linejoin="round"/>
        <path d="M24.2 35.2 L43.4 46.2 L43.4 66 Q43.4 67.6 41.6 66.6 L25.8 57.6 Q24.2 56.6 24.2 54.4 Z" fill="url(#${leftId})" stroke="#f59e0b" stroke-width="0.8" stroke-linejoin="round"/>
        <path d="M63.8 35.2 L44.6 46.2 L44.6 66 Q44.6 67.6 46.4 66.6 L62.2 57.6 Q63.8 56.6 63.8 54.4 Z" fill="url(#${rightId})" stroke="#d97706" stroke-width="0.8" stroke-linejoin="round"/>
        <ellipse cx="38" cy="30.5" rx="7.5" ry="2.8" transform="rotate(-14 38 30.5)" fill="#fff" opacity="0.6"/>

        <rect x="27" y="40" width="34" height="22" rx="11" fill="url(#${visorId})" stroke="#f59e0b" stroke-width="1.35"/>
        <path d="M33 43.2 H52" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity="0.72"/>

        <g class="m3d-made-cheeks">
          <ellipse cx="32.4" cy="54.2" rx="3.5" ry="2.1" fill="#fb7185" opacity="0.64"/>
          <ellipse cx="55.6" cy="54.2" rx="3.5" ry="2.1" fill="#fb7185" opacity="0.64"/>
        </g>

        <g class="m3d-made-face-normal">
          <ellipse cx="37.2" cy="49.5" rx="3.6" ry="4.4" fill="#171b2d"/>
          <circle cx="35.9" cy="47.8" r="1.45" fill="#fff"/>
          <circle cx="38.2" cy="51.2" r="0.7" fill="#bae6fd" opacity="0.9"/>
          <ellipse cx="50.8" cy="49.5" rx="3.6" ry="4.4" fill="#171b2d"/>
          <circle cx="49.5" cy="47.8" r="1.45" fill="#fff"/>
          <circle cx="51.8" cy="51.2" r="0.7" fill="#bae6fd" opacity="0.9"/>
          <path d="M40.6 54.6 Q44 58.2 47.4 54.6" fill="none" stroke="#171b2d" stroke-width="2.1" stroke-linecap="round"/>
        </g>

        <g class="m3d-made-face-happy">
          <path d="M33.6 50.2 Q37.2 44.6 40.8 50.2" fill="none" stroke="#171b2d" stroke-width="2.7" stroke-linecap="round"/>
          <path d="M47.2 50.2 Q50.8 44.6 54.4 50.2" fill="none" stroke="#171b2d" stroke-width="2.7" stroke-linecap="round"/>
          <path d="M40 53.6 Q44 59.4 48 53.6 Z" fill="#fb7185" stroke="#171b2d" stroke-width="1.5" stroke-linejoin="round"/>
        </g>

        <g class="m3d-made-face-excited">
          <path d="M37.2 45.2 l1.3 3.1 l3.1 1.3 l-3.1 1.3 l-1.3 3.1 l-1.3 -3.1 l-3.1 -1.3 l3.1 -1.3 z" fill="#f59e0b" stroke="#171b2d" stroke-width="1" stroke-linejoin="round"/>
          <path d="M50.8 45.2 l1.3 3.1 l3.1 1.3 l-3.1 1.3 l-1.3 3.1 l-1.3 -3.1 l-3.1 -1.3 l3.1 -1.3 z" fill="#f59e0b" stroke="#171b2d" stroke-width="1" stroke-linejoin="round"/>
          <path d="M39.4 53.6 Q44 60.4 48.6 53.6 Z" fill="#fb7185" stroke="#171b2d" stroke-width="1.5" stroke-linejoin="round"/>
        </g>
      </g>
    </g>

    ${frontHandsHtml}
  </svg>`;
}

/**
 * Picks a random mascot species from the catalog (excluding given IDs),
 * used whenever the user's active pet is already `made3d_icon` so Made is never duplicated.
 */
export function pickRandomPresenterSpecies(excludeIds = ['made3d_icon'], rng = Math.random) {
  const excluded = new Set(excludeIds.filter(Boolean));
  const pool = PET_SPECIES.filter((sp) => sp && !excluded.has(sp.id));
  if (pool.length === 0) {
    return PET_SPECIES.find((sp) => sp.id === 'saturno_vivo') || PET_SPECIES[0];
  }
  const idx = Math.floor(Math.max(0, Math.min(0.99999, rng())) * pool.length);
  return pool[idx] || pool[0];
}

/**
 * Renders either Made (default) or a random substitute mascot wrapped with the
 * same cute floating gray dot hands layers so every delivery choreography works seamlessly.
 */
export function renderPresenterMascotSvg({
  species = null,
  prefix = 'm3dcin',
  size = 148,
  showHands = true,
  mood = 'happy',
} = {}) {
  if (!species || species.id === 'made3d_icon') {
    return renderMadeMascotSvg({ prefix, size, showHands });
  }
  const pawId = `${prefix}_paw`;
  const pawBackId = `${prefix}_paw_back`;
  const handHighlight = species.core || '#f1f5f9';
  const handMid = species.secondary || species.primary || '#94a3b8';
  const handBase = species.primary || '#475569';
  const backHands = showHands
    ? `<svg class="m3d-presenter-hands-svg is-back" viewBox="-14 -6 116 102" width="${size}" height="${size}" aria-hidden="true">
         <defs>
           <radialGradient id="${pawBackId}" cx="40%" cy="34%" r="68%">
             <stop offset="0%" stop-color="${handMid}"/>
             <stop offset="55%" stop-color="${handBase}"/>
             <stop offset="100%" stop-color="#0f172a"/>
           </radialGradient>
         </defs>
         <g class="m3d-made-arms-back">
           <g class="m3d-made-arm-back is-left">
             <circle class="m3d-made-hand-dot" cx="12" cy="64" r="6.4" fill="url(#${pawBackId})" stroke="${handBase}" stroke-width="1.2"/>
           </g>
           <g class="m3d-made-arm-back is-right">
             <circle class="m3d-made-hand-dot" cx="76" cy="64" r="6.4" fill="url(#${pawBackId})" stroke="${handBase}" stroke-width="1.2"/>
           </g>
         </g>
       </svg>`
    : '';
  const frontHands = showHands
    ? `<svg class="m3d-presenter-hands-svg is-front" viewBox="-14 -6 116 102" width="${size}" height="${size}" aria-hidden="true">
         <defs>
           <radialGradient id="${pawId}" cx="36%" cy="30%" r="68%">
             <stop offset="0%" stop-color="${handHighlight}"/>
             <stop offset="48%" stop-color="${handMid}"/>
             <stop offset="100%" stop-color="${handBase}"/>
           </radialGradient>
         </defs>
         <g class="m3d-made-arms-front">
           <g class="m3d-made-arm-front is-left">
             <circle class="m3d-made-hand-dot" cx="3" cy="49" r="7.2" fill="url(#${pawId})" stroke="${handBase}" stroke-width="1.4"/>
             <circle cx="0.6" cy="46.6" r="2.1" fill="#fff" opacity="0.62"/>
           </g>
           <g class="m3d-made-arm-front is-right">
             <circle class="m3d-made-hand-dot" cx="85" cy="49" r="7.2" fill="url(#${pawId})" stroke="${handBase}" stroke-width="1.4"/>
             <circle cx="82.6" cy="46.6" r="2.1" fill="#fff" opacity="0.62"/>
           </g>
         </g>
       </svg>`
    : '';
  return `<div class="m3d-made-cin-svg m3d-presenter-wrap" style="width:${size}px;height:${size}px">
    ${backHands}
    ${renderPetSvg(species.id, { size: Math.round(size * 0.88), mood, hideAura: false })}
    ${frontHands}
  </div>`;
}

function startCelebrationCanvas(
  canvas,
  { palette = ['#fbbf24', '#fb7185', '#38bdf8', '#c084fc', '#34d399'], hearts = false, lightweight = false } = {}
) {
  let rafId = 0;
  let burstTimer = 0;
  try {
    const ctx = canvas?.getContext?.('2d');
    if (!ctx) return () => {};
    const resize = () => {
      const scale = lightweight ? 0.75 : 1;
      canvas.width = Math.max(320, Math.round((window.innerWidth || 800) * scale));
      canvas.height = Math.max(240, Math.round((window.innerHeight || 600) * scale));
    };
    resize();
    window.addEventListener('resize', resize);

    const maxParticles = lightweight ? 48 : 110;
    const particles = [];
    const spawnBurst = (cx, cy, count = 26, force = 260) => {
      const allowed = Math.min(count, maxParticles - particles.length);
      if (allowed <= 0) return;
      for (let i = 0; i < allowed; i++) {
        const ang = (Math.PI * 2 * i) / allowed + (Math.random() - 0.5) * 0.4;
        const spd = force * (0.4 + Math.random() * 0.85);
        particles.push({
          x: cx,
          y: cy,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 65,
          r: 2.5 + Math.random() * 4.2,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 9,
          life: 0,
          max: 1.4 + Math.random() * 1.4,
          color: palette[i % palette.length],
          kind: hearts && Math.random() < 0.35 ? 'heart' : Math.random() < 0.55 ? 'confetti' : 'dot',
        });
      }
    };

    const drawMiniHeart = (x, y, s, color, alpha) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, s * 0.35);
      ctx.bezierCurveTo(-s, -s * 0.3, -s * 0.5, -s * 1.15, 0, -s * 0.45);
      ctx.bezierCurveTo(s * 0.5, -s * 1.15, s, -s * 0.3, 0, s * 0.35);
      ctx.fill();
      ctx.restore();
    };

    // Ambient floating sparkles
    const moteCount = lightweight ? 18 : 42;
    const motes = Array.from({ length: moteCount }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      vy: -(16 + Math.random() * 34),
      vx: (Math.random() - 0.5) * 18,
      r: 1.2 + Math.random() * 2.6,
      color: palette[Math.floor(Math.random() * palette.length)],
      phase: Math.random() * Math.PI * 2,
    }));

    const startAt = performance.now();
    let last = startAt;
    const step = (now) => {
      if (!canvas.isConnected) return;
      if (document.hidden) {
        last = now;
        rafId = requestAnimationFrame(step);
        return;
      }
      const dt = Math.min(0.05, Math.max(0.004, (now - last) / 1000));
      const elapsed = (now - startAt) / 1000;
      last = now;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      for (const m of motes) {
        m.x += m.vx * dt + Math.sin(elapsed * 1.6 + m.phase) * 12 * dt;
        m.y += m.vy * dt;
        if (m.y < -12) {
          m.y = canvas.height + 10;
          m.x = Math.random() * canvas.width;
        }
        const a = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(elapsed * 3.1 + m.phase));
        ctx.fillStyle = m.color;
        ctx.globalAlpha = a;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life += dt;
        if (p.life >= p.max) {
          particles.splice(i, 1);
          continue;
        }
        p.vy += 170 * dt;
        p.vx *= 0.992;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vrot * dt;
        const a = Math.max(0, 1 - p.life / p.max);
        if (p.kind === 'heart') {
          drawMiniHeart(p.x, p.y, p.r * 2.2, p.color, a);
        } else if (p.kind === 'confetti') {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.globalAlpha = a;
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.r, -p.r * 0.45, p.r * 2, p.r * 0.9);
          ctx.restore();
        } else {
          ctx.save();
          ctx.globalAlpha = a;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r * 0.72, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
      ctx.globalAlpha = 1;
      rafId = requestAnimationFrame(step);
    };

    if (!isReducedMotion()) {
      spawnBurst(canvas.width * 0.5, canvas.height * 0.42, lightweight ? 16 : 32, lightweight ? 210 : 270);
      burstTimer = setInterval(() => {
        if (!canvas.isConnected) {
          clearInterval(burstTimer);
          return;
        }
        if (document.hidden) return;
        spawnBurst(
          canvas.width * (0.22 + Math.random() * 0.56),
          canvas.height * (0.24 + Math.random() * 0.34),
          lightweight ? 10 : 18,
          lightweight ? 160 : 190
        );
      }, lightweight ? 2200 : 1700);
    }

    rafId = requestAnimationFrame(step);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      if (burstTimer) clearInterval(burstTimer);
      window.removeEventListener('resize', resize);
    };
  } catch (_) {
    return () => {};
  }
}

/**
 * Day 10 Special Cinematic:
 * 1) Made rushes straight at the camera with bounce & sparkles
 * 2) Moves playfully around in front of the camera
 * 3) Approaches the user's pet
 * 4) Reaches behind her back with her little paws and pulls out 3 glowing hearts
 * 5) Hands the 3 hearts to the user's pet
 * 6) Waves goodbye and zooms off-screen
 * 7) Your pet gazes at the 3 hearts in wonder
 * 8) Your pet turns forward and proudly shows the 3 hearts to you -> unlocks them visually!
 */
export function showDay10HeartsCinematic({ state, onDone } = {}) {
  const existing = document.getElementById('m3d-milestone-cinematic');
  if (existing) existing.remove();

  const en = isEn();
  const { pet, species } = state
    ? getActivePet(state)
    : { pet: { nickname: 'Llamita' }, species: { id: 'llamita' } };
  const petName = pet?.nickname || 'Llamita';
  const equipped = state?.equippedAccessories || {};
  const isMadeActive = species.id === 'made3d_icon';
  const presenterSpecies = isMadeActive ? pickRandomPresenterSpecies(['made3d_icon']) : null;
  const giverName = presenterSpecies ? (en ? presenterSpecies.nameEn || presenterSpecies.name : presenterSpecies.name) : 'Made';

  const overlay = document.createElement('div');
  overlay.id = 'm3d-milestone-cinematic';
  overlay.className = 'm3d-cin-overlay is-day10-hearts phase-zoom';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', en ? `Day 10 — Gift from ${giverName}` : `Día 10 — Regalo de ${giverName}`);

  overlay.innerHTML = `
    <canvas class="m3d-cin-canvas" aria-hidden="true"></canvas>
    <div class="m3d-cin-vignette" aria-hidden="true"></div>
    <div class="m3d-cin-speedlines" aria-hidden="true"></div>
    <div class="m3d-cin-spotlight" aria-hidden="true"></div>

    <div class="m3d-cin-topbar">
      <span class="m3d-cin-day-pill">🔥 ${en ? 'DAY 10' : 'DÍA 10'}</span>
      <button type="button" class="m3d-anim-skip-btn" id="m3d-cin-skip-btn">${en ? 'Skip' : 'Saltar'}</button>
    </div>

    <div class="m3d-cin-stage" id="m3d-cin-stage">
      <div class="m3d-cin-floor-glow" aria-hidden="true"></div>

      <!-- Presenter actor (Made, or a random mascot when Made is active) -->
      <div class="m3d-cin-made-actor" id="m3d-cin-made-actor">
        <div class="m3d-cin-made-bubble" id="m3d-cin-made-bubble">${en ? 'Hey! Wait!' : '¡Ey! ¡Espera!'}</div>
        ${renderPresenterMascotSvg({ species: presenterSpecies, prefix: 'm3dmade10', size: 158, showHands: true, mood: 'excited' })}
      </div>

      <!-- 3 magical hearts pulled from behind Made's back -->
      <div class="m3d-cin-hearts-trio" id="m3d-cin-hearts-trio" aria-hidden="true">
        <span class="m3d-cin-heart-item is-h1">${buildHeartSvg('is-glow-1', 36)}</span>
        <span class="m3d-cin-heart-item is-h2">${buildHeartSvg('is-glow-2', 42)}</span>
        <span class="m3d-cin-heart-item is-h3">${buildHeartSvg('is-glow-3', 36)}</span>
      </div>

      <!-- User's pet actor -->
      <div class="m3d-cin-pet-actor" id="m3d-cin-pet-actor">
        <div class="m3d-cin-pet-slot" id="m3d-cin-pet-slot">
          ${renderPetSvg(species.id, { size: 152, mood: 'normal', equipped })}
        </div>
        <span class="m3d-cin-pet-name">${escapeHtml(petName)}</span>
      </div>
    </div>

    <div class="m3d-cin-caption-bar">
      <p class="m3d-cin-caption" id="m3d-cin-caption"></p>
      <div class="m3d-cin-final-card" id="m3d-cin-final-card" hidden>
        <div class="m3d-cin-final-hearts" aria-hidden="true">
          ${buildHeartSvg('is-final-1', 28)}
          ${buildHeartSvg('is-final-2', 34)}
          ${buildHeartSvg('is-final-3', 28)}
        </div>
        <h2 class="m3d-cin-final-title">
          ${en ? '3 Streak Hearts Unlocked!' : '¡3 Corazones de Racha desbloqueados!'}
        </h2>
        <p class="m3d-cin-final-desc">
          ${
            en
              ? `${escapeHtml(petName)} now keeps these 3 hearts safe for you. If you miss a day, one heart protects your streak — and they refill every 10 days!`
              : `${escapeHtml(petName)} guardará estos 3 corazones por ti. Si algún día faltas, uno salvará tu racha… ¡y se restablecen cada 10 días!`
          }
        </p>
        <button type="button" class="m3d-action-btn is-primary m3d-cin-cta" id="m3d-cin-done-btn">
          ${en ? 'Awesome! See my 3 hearts' : '¡Genial! Ver mis 3 corazones'}
        </button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);

  const stopCanvas = startCelebrationCanvas(overlay.querySelector('.m3d-cin-canvas'), {
    palette: ['#fb7185', '#fda4af', '#fbbf24', '#fde047', '#c084fc'],
    hearts: true,
  });

  const captionEl = overlay.querySelector('#m3d-cin-caption');
  const bubbleEl = overlay.querySelector('#m3d-cin-made-bubble');
  const petSlotEl = overlay.querySelector('#m3d-cin-pet-slot');
  const finalCardEl = overlay.querySelector('#m3d-cin-final-card');

  const setPetMood = (mood) => {
    if (!petSlotEl) return;
    petSlotEl.innerHTML = renderPetSvg(species.id, { size: 152, mood, equipped });
  };

  const setCaption = (text) => {
    if (!captionEl) return;
    captionEl.classList.remove('is-swap');
    void captionEl.offsetWidth;
    captionEl.textContent = text;
    captionEl.classList.add('is-swap');
  };

  const setBubble = (text, show = true) => {
    if (!bubbleEl) return;
    bubbleEl.textContent = text;
    bubbleEl.classList.toggle('is-visible', show);
  };

  const timers = [];
  const allPhases = [
    'phase-zoom',
    'phase-play',
    'phase-approach',
    'phase-reach',
    'phase-give',
    'phase-bye',
    'phase-admire',
    'phase-show',
  ];

  const setPhase = (phase) => {
    overlay.classList.remove(...allPhases);
    overlay.classList.add(phase);
  };

  const schedule = (ms, fn) => {
    const id = setTimeout(() => {
      if (overlay.isConnected && !finished) fn();
    }, ms);
    timers.push(id);
  };

  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    for (const id of timers) clearTimeout(id);
    stopCanvas();
    overlay.classList.add('is-closing');
    setTimeout(() => {
      overlay.remove();
      onDone?.({ revealHearts: true });
    }, 260);
  };

  if (isReducedMotion()) {
    setPhase('phase-show');
    setPetMood('excited');
    setBubble('', false);
    if (captionEl) captionEl.hidden = true;
    if (finalCardEl) finalCardEl.hidden = false;
  } else {
    // Beat 1: Presenter bursts right up to the camera!
    setCaption(en ? `Whoa! ${giverName} zooms straight to the camera!` : `¡Ey! ¡${giverName} llega de un solo a la cámara!`);
    setBubble(en ? 'Hey!! Day 10!' : '¡Ey!! ¡Día 10!', true);

    // Beat 2: Presenter plays around excitedly
    schedule(1650, () => {
      setPhase('phase-play');
      setBubble(en ? 'I got something!' : '¡Traigo una sorpresa!', true);
      setCaption(en ? `${giverName} bounces around super excited…` : `${giverName} se mueve frente a ti con emoción…`);
    });

    // Beat 3: Presenter glides closer to your pet
    schedule(3350, () => {
      setPhase('phase-approach');
      setBubble(en ? `Hi, ${petName}!` : `¡Hola, ${petName}!`, true);
      setPetMood('happy');
      setCaption(
        en
          ? `${giverName} floats right over to ${petName}…`
          : `Se acerca despacito a ${petName}…`
      );
    });

    // Beat 4: Presenter reaches behind back & pulls out 3 hearts!
    schedule(5050, () => {
      setPhase('phase-reach');
      setBubble(en ? 'Wait… ta-da!' : '¡A ver… tachán!', true);
      setCaption(
        en
          ? 'With little paws behind the back, 3 glowing hearts appear!'
          : '¡Con sus manitas de atrás saca 3 corazones brillantes!'
      );
    });

    // Beat 5: Presenter hands the 3 hearts to your pet
    schedule(7150, () => {
      setPhase('phase-give');
      setBubble(en ? 'For you two! ♥' : '¡Para ustedes! ♥', true);
      setPetMood('excited');
      setCaption(
        en
          ? `${giverName} gives the 3 hearts to ${petName}!`
          : `¡${giverName} le entrega los 3 corazones a ${petName}!`
      );
    });

    // Beat 6: Presenter waves goodbye and leaves
    schedule(8950, () => {
      setPhase('phase-bye');
      setBubble(en ? 'Bye-bye! Keep going!' : '¡Adiós! ¡Sigan así!', true);
      setCaption(
        en
          ? `${giverName} waves goodbye and zooms away!`
          : `¡${giverName} se despide feliz y se va!`
      );
    });

    // Beat 7: Your pet gazes fondly at the 3 hearts
    schedule(10650, () => {
      setPhase('phase-admire');
      setBubble('', false);
      setPetMood('happy');
      setCaption(
        en
          ? `${petName} gazes at the 3 hearts in wonder…`
          : `${petName} se queda viendo los 3 corazones con ternura…`
      );
    });

    // Beat 8: Your pet proudly shows them to you!
    schedule(12250, () => {
      setPhase('phase-show');
      setPetMood('excited');
      if (captionEl) captionEl.hidden = true;
      if (finalCardEl) finalCardEl.hidden = false;
    });
  }

  overlay.querySelector('#m3d-cin-skip-btn')?.addEventListener('click', finish);
  overlay.querySelector('#m3d-cin-done-btn')?.addEventListener('click', finish);
  return { overlay, finish };
}

function getMotivatingCopy(day, { kind, heartsRefilled, en }) {
  if (kind === 'day5') {
    return {
      eyebrow: en ? 'FIRST BIG MILESTONE' : 'PRIMER GRAN LOGRO',
      title: en ? '5 Days in a Row!' : '¡5 días seguidos!',
      subtitle: en
        ? 'You’re building an amazing creative habit! Every day you model, sculpt, or check in makes your studio come alive.'
        : '¡Ya estás creando un gran hábito! Cada día que vuelves hace que tu estudio cobre más vida.',
      cheer: en
        ? 'Every 5 days we’ll celebrate with you — and keep an eye out for Day 10… Made is preparing a special surprise!'
        : 'Cada 5 días vendremos a celebrar contigo… ¡y atento al Día 10, porque Made te tiene una sorpresa muy especial!',
      cta: en ? 'Let’s keep going!' : '¡A por más días!',
      madeLine: en ? 'So proud of you!' : '¡Qué orgullo!',
      leftLine: en ? 'Keep the spark alive!' : '¡No pares ahora!',
      rightLine: en ? '5 awesome days!' : '¡5 días increíbles!',
    };
  }

  const esLines = [
    '¡Tu constancia brilla más fuerte cada día! Sigue creando cosas geniales.',
    '¡Imparable! Las grandes escenas nacen de pequeños pasos todos los días.',
    '¡Qué gran ritmo llevas! Tu estudio y tus mascotas celebran contigo hoy.',
    '¡Eres pura inspiración! Cada día sumas más magia a tu colección 3D.',
  ];
  const enLines = [
    'Your consistency shines brighter every day! Keep crafting awesome worlds.',
    'Unstoppable! Great scenes are born from small daily steps.',
    'What a streak! Your studio and mascots are cheering for you today.',
    'Pure inspiration! Every day adds more magic to your 3D journey.',
  ];
  const pickIdx = Math.floor(day / 5) % esLines.length;
  const refillNote = heartsRefilled
    ? en
      ? ` Plus, your ${MAX_STREAK_HEARTS} streak hearts are fully recharged!`
      : ` Además, ¡tus ${MAX_STREAK_HEARTS} corazones de racha se recargaron al máximo!`
    : '';

  return {
    eyebrow: en ? `STREAK CELEBRATION · DAY ${day}` : `CELEBRACIÓN DE RACHA · DÍA ${day}`,
    title: en ? `Happy Day ${day}!` : `¡Feliz Día ${day}!`,
    subtitle: (en ? enLines[pickIdx] : esLines[pickIdx]) + refillNote,
    cheer: en
      ? `Thank you for coming back ${day} days straight! See you at Day ${day + 5}!`
      : `¡Gracias por volver ${day} días seguidos! ¡Nos vemos en la fiesta del Día ${day + 5}!`,
    cta: en ? 'Keep my streak glowing!' : '¡Seguir con la racha!',
    madeLine: en ? `Yay, Day ${day}!` : `¡Vamos, Día ${day}!`,
    leftLine: en ? 'Party time!' : '¡A celebrar!',
    rightLine: en ? 'You rock!' : '¡Eres genial!',
  };
}

function pickSquadBuddies(activeSpeciesId, extraExclude = []) {
  // Never duplicate the user's active pet, Made, or a random substitute presenter
  const blocked = new Set([activeSpeciesId, 'made3d_icon', ...extraExclude].filter(Boolean));
  const leftPool = ['llamita', 'fenix_beta', 'zorrito', 'saturno_vivo'];
  const rightPool = ['cubito', 'esferin', 'gatito_box', 'octa'];
  const left = leftPool.find((id) => !blocked.has(id)) || 'fenix_beta';
  blocked.add(left);
  const right = rightPool.find((id) => !blocked.has(id)) || 'esferin';
  return { leftSpeciesId: left, rightSpeciesId: right };
}

/**
 * Every-10-Days Hearts Refill Cinematic (Day 20, 30, 40, ...):
 *  - Case A (heartsBefore < 3): Made arrives, says she'll prepare 3 new hearts,
 *    your pet tosses away the old hearts (showing broken/cracked hearts if any were used),
 *    Made pulls out 3 sparkling new hearts with her gray dot hands, hands them over,
 *    and then everyone celebrates the Day {day} streak!
 *  - Case B (heartsBefore >= 3): Made arrives ready to prepare hearts, notices your pet
 *    already has all 3 hearts intact, congratulates you both, and celebrates Day {day}!
 */
export function showHeartsRefillCinematic({ state, day = 20, heartsBefore = 1, onDone } = {}) {
  const existing = document.getElementById('m3d-milestone-cinematic');
  if (existing) existing.remove();

  const en = isEn();
  const safeDay = Math.max(10, Math.floor(Number(day) || 20));
  const safeBefore = Math.min(MAX_STREAK_HEARTS, Math.max(0, Math.floor(Number(heartsBefore) || 0)));
  const allIntact = safeBefore >= MAX_STREAK_HEARTS;
  const brokenCount = Math.max(0, MAX_STREAK_HEARTS - safeBefore);

  const { pet, species } = state
    ? getActivePet(state)
    : { pet: { nickname: 'Llamita' }, species: { id: 'llamita' } };
  const petName = pet?.nickname || 'Llamita';
  const equipped = state?.equippedAccessories || {};
  const isMadeActive = species.id === 'made3d_icon';
  const presenterSpecies = isMadeActive ? pickRandomPresenterSpecies(['made3d_icon']) : null;
  const giverName = presenterSpecies ? (en ? presenterSpecies.nameEn || presenterSpecies.name : presenterSpecies.name) : 'Made';
  const { leftSpeciesId, rightSpeciesId } = pickSquadBuddies(species.id, presenterSpecies ? [presenterSpecies.id] : []);

  // Old hearts row (mix of intact + cracked/broken hearts)
  const oldHeartsHtml = Array.from({ length: MAX_STREAK_HEARTS }, (_, idx) => {
    const isIntact = idx < safeBefore;
    return `<span class="m3d-cin-old-heart is-oh${idx + 1} ${isIntact ? 'is-intact' : 'is-broken'}">
      ${isIntact ? buildHeartSvg('is-old-ok', 34) : buildBrokenHeartSvg('is-old-brk', 38)}
    </span>`;
  }).join('');

  const overlay = document.createElement('div');
  overlay.id = 'm3d-milestone-cinematic';
  overlay.className = `m3d-cin-overlay is-refill ${allIntact ? 'is-all-intact' : 'is-repair'} phase-zoom`;
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute(
    'aria-label',
    allIntact
      ? en
        ? `Day ${safeDay} — All 3 hearts intact`
        : `Día ${safeDay} — Los 3 corazones intactos`
      : en
        ? `Day ${safeDay} — ${giverName} repairs your hearts`
        : `Día ${safeDay} — ${giverName} repara tus corazones`
  );

  const titleTxt = allIntact
    ? en
      ? `Day ${safeDay} · Perfect 3/3!`
      : `¡Día ${safeDay} · 3/3 impecables!`
    : en
      ? `Day ${safeDay} · Hearts Renewed!`
      : `¡Día ${safeDay} · Corazones nuevos!`;
  const descTxt = allIntact
    ? en
      ? `${giverName} came ready to prepare new hearts, saw all 3 were untouched, and is cheering your unstoppable ${safeDay}-day streak!`
      : `${giverName} vino con ganas de preparar corazones nuevos, vio que conservaste los 3 intactos… ¡y celebra contigo tus ${safeDay} días!`
    : en
      ? `${escapeHtml(petName)} tossed the old hearts and ${giverName} crafted 3 sparkling new ones. Your ${safeDay}-day streak keeps shining!`
      : `${escapeHtml(petName)} tiró los corazones viejos y ${giverName} preparó 3 nuevos brillantes. ¡Tu racha de ${safeDay} días sigue imparable!`;
  const cheerTxt = en
    ? `See you at the next celebration on Day ${safeDay + 5}!`
    : `¡Nos vemos en la fiesta del Día ${safeDay + 5}!`;
  const ctaTxt = en ? `Celebrate Day ${safeDay}!` : `¡Celebrar Día ${safeDay}!`;

  overlay.innerHTML = `
    <canvas class="m3d-cin-canvas" aria-hidden="true"></canvas>
    <div class="m3d-cin-vignette" aria-hidden="true"></div>
    <div class="m3d-cin-speedlines" aria-hidden="true"></div>
    <div class="m3d-cin-rays" aria-hidden="true"></div>
    <div class="m3d-cin-spotlight" aria-hidden="true"></div>

    <div class="m3d-cin-topbar">
      <span class="m3d-cin-day-pill">💖 ${en ? `DAY ${safeDay}` : `DÍA ${safeDay}`}</span>
      <button type="button" class="m3d-anim-skip-btn" id="m3d-cin-skip-btn">${en ? 'Skip' : 'Saltar'}</button>
    </div>

    <div class="m3d-cin-stage" id="m3d-cin-stage">
      <div class="m3d-cin-floor-glow" aria-hidden="true"></div>

      <!-- Supporting buddies join during final celebration -->
      <div class="m3d-cin-refill-buddy is-left" aria-hidden="true">
        ${renderPetSvg(leftSpeciesId, { size: 92, mood: 'excited', hideAura: true })}
      </div>
      <div class="m3d-cin-refill-buddy is-right" aria-hidden="true">
        ${renderPetSvg(rightSpeciesId, { size: 92, mood: 'excited', hideAura: true })}
      </div>

      <!-- Presenter actor (Made, or random mascot when Made is active) -->
      <div class="m3d-cin-made-actor" id="m3d-cin-made-actor">
        <div class="m3d-cin-made-bubble" id="m3d-cin-made-bubble">${en ? `Day ${safeDay}!` : `¡Día ${safeDay}!`}</div>
        ${renderPresenterMascotSvg({ species: presenterSpecies, prefix: `m3drefill${safeDay}`, size: 148, showHands: !allIntact, mood: 'excited' })}
      </div>

      <!-- Old hearts (intact + broken/cracked) tossed away by pet in repair mode, or admired intact -->
      <div class="m3d-cin-old-hearts" id="m3d-cin-old-hearts" aria-hidden="true">
        ${oldHeartsHtml}
      </div>

      <!-- 3 brand-new hearts pulled from behind Made's back -->
      <div class="m3d-cin-hearts-trio" id="m3d-cin-hearts-trio" aria-hidden="true">
        <span class="m3d-cin-heart-item is-h1">${buildHeartSvg('is-glow-1', 36)}</span>
        <span class="m3d-cin-heart-item is-h2">${buildHeartSvg('is-glow-2', 42)}</span>
        <span class="m3d-cin-heart-item is-h3">${buildHeartSvg('is-glow-3', 36)}</span>
      </div>

      <!-- User's pet actor -->
      <div class="m3d-cin-pet-actor" id="m3d-cin-pet-actor">
        <div class="m3d-cin-pet-slot" id="m3d-cin-pet-slot">
          ${renderPetSvg(species.id, { size: 142, mood: allIntact ? 'happy' : 'normal', equipped })}
        </div>
        <span class="m3d-cin-pet-name">${escapeHtml(petName)}</span>
      </div>
    </div>

    <div class="m3d-cin-caption-bar">
      <p class="m3d-cin-caption" id="m3d-cin-caption"></p>
      <div class="m3d-cin-final-card" id="m3d-cin-final-card" hidden>
        <div class="m3d-cin-refill-row">
          ${buildHeartSvg('is-refill-1', 20)}
          ${buildHeartSvg('is-refill-2', 24)}
          ${buildHeartSvg('is-refill-3', 20)}
          <span>${allIntact ? (en ? '3/3 Hearts Intact!' : '¡3/3 Intactos!') : (en ? '3/3 New Hearts!' : '¡3/3 Nuevos!')}</span>
        </div>
        <h2 class="m3d-cin-final-title">${titleTxt}</h2>
        <p class="m3d-cin-final-desc">${descTxt}</p>
        <p class="m3d-cin-cheer-note">${escapeHtml(cheerTxt)}</p>
        <button type="button" class="m3d-action-btn is-primary m3d-cin-cta" id="m3d-cin-done-btn">
          ${ctaTxt}
        </button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);

  const stopCanvas = startCelebrationCanvas(overlay.querySelector('.m3d-cin-canvas'), {
    palette: ['#fb7185', '#fde047', '#38bdf8', '#c084fc', '#34d399'],
    hearts: true,
  });

  const captionEl = overlay.querySelector('#m3d-cin-caption');
  const bubbleEl = overlay.querySelector('#m3d-cin-made-bubble');
  const petSlotEl = overlay.querySelector('#m3d-cin-pet-slot');
  const finalCardEl = overlay.querySelector('#m3d-cin-final-card');

  const setPetMood = (mood) => {
    if (!petSlotEl) return;
    petSlotEl.innerHTML = renderPetSvg(species.id, { size: 142, mood, equipped });
  };

  const setCaption = (text) => {
    if (!captionEl) return;
    captionEl.classList.remove('is-swap');
    void captionEl.offsetWidth;
    captionEl.textContent = text;
    captionEl.classList.add('is-swap');
  };

  const setBubble = (text, show = true) => {
    if (!bubbleEl) return;
    bubbleEl.textContent = text;
    bubbleEl.classList.toggle('is-visible', show);
  };

  const timers = [];
  const allPhases = [
    'phase-zoom',
    'phase-approach',
    'phase-toss',
    'phase-reach',
    'phase-give',
    'phase-notice',
    'phase-congrats',
    'phase-celebrate',
  ];

  const setPhase = (phase) => {
    overlay.classList.remove(...allPhases);
    overlay.classList.add(phase);
  };

  const schedule = (ms, fn) => {
    const id = setTimeout(() => {
      if (overlay.isConnected && !finished) fn();
    }, ms);
    timers.push(id);
  };

  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    for (const id of timers) clearTimeout(id);
    stopCanvas();
    overlay.classList.add('is-closing');
    setTimeout(() => {
      overlay.remove();
      onDone?.({ revealHearts: false });
    }, 240);
  };

  if (isReducedMotion()) {
    setPhase('phase-celebrate');
    setPetMood('excited');
    setBubble('', false);
    if (captionEl) captionEl.hidden = true;
    if (finalCardEl) finalCardEl.hidden = false;
  } else if (allIntact) {
    // Case B: All 3 hearts still intact!
    setCaption(en ? `${giverName} zips in ready to prepare new hearts!` : `¡${giverName} llega con ganas de preparar corazones!`);
    setBubble(en ? `Day ${safeDay}! Check-in!` : `¡Día ${safeDay}! ¡A revisar!`, true);

    schedule(1600, () => {
      setPhase('phase-approach');
      setBubble(en ? `Let me see them, ${petName}!` : `¡Déjame verlos, ${petName}!`, true);
      setCaption(
        en
          ? `${petName} shows all 3 hearts still glowing…`
          : `${petName} le muestra sus 3 corazones…`
      );
    });

    schedule(3300, () => {
      setPhase('phase-notice');
      setBubble(en ? `Whoa! All 3 intact!` : `¡Espera… están los 3 intactos!`, true);
      setPetMood('excited');
      setCaption(
        en
          ? `${giverName} realizes you didn’t lose a single heart!`
          : `¡${giverName} se da cuenta de que no perdiste ni uno!`
      );
    });

    schedule(5150, () => {
      setPhase('phase-congrats');
      setBubble(en ? `So proud of you!!` : `¡Qué crack! ¡Felicidades!`, true);
      setCaption(
        en
          ? `${giverName} cheers and congratulates you both!`
          : `¡${giverName} te felicita por tu increíble constancia!`
      );
    });

    schedule(6900, () => {
      setPhase('phase-celebrate');
      setBubble(en ? `Happy Day ${safeDay}!` : `¡Feliz Día ${safeDay}!`, true);
      setPetMood('excited');
      if (captionEl) captionEl.hidden = true;
      if (finalCardEl) finalCardEl.hidden = false;
    });
  } else {
    // Case A: Repairing hearts (show broken/cracked hearts tossed away!)
    setCaption(en ? `${giverName} arrives for your Day ${safeDay} heart check!` : `¡${giverName} llega para reparar tus corazones!`);
    setBubble(en ? `Hi!! I'll prep new ones!` : `¡Hola! ¡Te preparo nuevos!`, true);

    schedule(1650, () => {
      setPhase('phase-approach');
      setBubble(
        en
          ? brokenCount > 1
            ? `${brokenCount} broken… I've got you!`
            : `1 broken… I've got you!`
          : brokenCount > 1
            ? `¡${brokenCount} rotos… ahora te los cambio!`
            : `¡1 roto… ahora te lo cambio!`,
        true
      );
      setCaption(
        en
          ? `${giverName} sees you used ${brokenCount} heart${brokenCount === 1 ? '' : 's'} and gets ready!`
          : `${giverName} ve tus corazones gastados y se prepara para renovarlos…`
      );
    });

    schedule(3400, () => {
      setPhase('phase-toss');
      setBubble(en ? `Toss the old ones!` : `¡Tira los viejos!`, true);
      setPetMood('normal');
      setCaption(
        en
          ? `${petName} tosses away the old broken hearts…`
          : `${petName} tira los corazones viejos y rotos…`
      );
    });

    schedule(5400, () => {
      setPhase('phase-reach');
      setBubble(en ? `Fresh batch… ta-da!` : `¡Unos nuevos… tachán!`, true);
      setPetMood('happy');
      setCaption(
        en
          ? `${giverName} pulls 3 brand-new glowing hearts from behind the back!`
          : `¡${giverName} saca 3 corazones nuevos y brillantes!`
      );
    });

    schedule(7350, () => {
      setPhase('phase-give');
      setBubble(en ? `All shiny & new! ♥` : `¡Listos para ti! ♥`, true);
      setPetMood('excited');
      setCaption(
        en
          ? `${giverName} gives the 3 new hearts to ${petName}!`
          : `¡${giverName} le entrega los 3 nuevos corazones a ${petName}!`
      );
    });

    schedule(9200, () => {
      setPhase('phase-celebrate');
      setBubble(en ? `Happy Day ${safeDay}!` : `¡Feliz Día ${safeDay}!`, true);
      setPetMood('excited');
      if (captionEl) captionEl.hidden = true;
      if (finalCardEl) finalCardEl.hidden = false;
    });
  }

  overlay.querySelector('#m3d-cin-skip-btn')?.addEventListener('click', finish);
  overlay.querySelector('#m3d-cin-done-btn')?.addEventListener('click', finish);
  return { overlay, finish };
}

/**
 * Motivating celebration cinematic for Day 5 and every 5 days (15, 25, 35, ...).
 * Brings out Made (only once, without hands), your active pet, and ALL pet species
 * in the catalog cheering and celebrating your milestone day together!
 */
export function showMilestoneCelebrationCinematic({
  state,
  day = 5,
  kind = 'every5',
  heartsRefilled = false,
  onDone,
} = {}) {
  const existing = document.getElementById('m3d-milestone-cinematic');
  if (existing) existing.remove();

  const en = isEn();
  const safeDay = Math.max(5, Math.floor(Number(day) || 5));
  const { pet, species } = state
    ? getActivePet(state)
    : { pet: { nickname: 'Llamita' }, species: { id: 'llamita' } };
  const petName = pet?.nickname || 'Llamita';
  const equipped = state?.equippedAccessories || {};

  const copy = getMotivatingCopy(safeDay, { kind, heartsRefilled, en });

  const palettes = [
    ['#fbbf24', '#ff7a18', '#fde047', '#38bdf8', '#fb7185'],
    ['#38bdf8', '#818cf8', '#fde047', '#34d399', '#e879f9'],
    ['#f472b6', '#c084fc', '#fbbf24', '#2dd4bf', '#fffbeb'],
    ['#34d399', '#fbbf24', '#38bdf8', '#fde047', '#fb7185'],
  ];
  const palette = kind === 'day5' ? palettes[0] : palettes[Math.floor(safeDay / 5) % palettes.length];

  const overlay = document.createElement('div');
  overlay.id = 'm3d-milestone-cinematic';
  overlay.className = `m3d-cin-overlay is-celebration ${kind === 'day5' ? 'is-day5' : 'is-every5'}`;
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', copy.title);

  const refillBadgeHtml = heartsRefilled
    ? `<div class="m3d-cin-refill-row">
         ${buildHeartSvg('is-refill-1', 20)}
         ${buildHeartSvg('is-refill-2', 24)}
         ${buildHeartSvg('is-refill-3', 20)}
         <span>${en ? '3/3 Hearts Recharged!' : '¡3/3 Corazones recargados!'}</span>
       </div>`
    : '';

  // Place active pet prominently right beside the hero day badge;
  // when Made is active, invite a random co-host mascot so Made is never duplicated.
  const activeSpeciesIsMade = species.id === 'made3d_icon';
  const coHostSpecies = activeSpeciesIsMade ? pickRandomPresenterSpecies(['made3d_icon']) : null;
  const rawOtherSpecies = PET_SPECIES.filter(
    (sp) => sp && sp.id !== species.id && sp.id !== 'made3d_icon' && sp.id !== coHostSpecies?.id
  );

  // Deterministic pseudo-random helper so layout is lively & disordered yet stable on resize
  const hash01 = (seed) => {
    const x = Math.sin(seed * 12.9898 + safeDay * 78.233) * 43758.5453;
    return x - Math.floor(x);
  };

  // Shuffle order playfully by day seed so the crowd feels mixed & natural
  const otherSpecies = [...rawOtherSpecies]
    .map((sp, i) => ({ sp, r: hash01(i + 1) }))
    .sort((a, b) => a.r - b.r)
    .map((entry) => entry.sp);

  const moodCycle = ['excited', 'happy', 'excited', 'normal', 'happy', 'excited', 'sleepy', 'happy'];
  const edgeCommentsEs = ['¡Wuju!', '¡Vamos!', '¡Genial!', '¡Bravo!', '♥', '¡Yay!', '¡Sigue así!', '✨'];
  const edgeCommentsEn = ['Woohoo!', 'Let’s go!', 'Awesome!', 'Bravo!', '♥', 'Yay!', 'Keep going!', '✨'];
  const edgeComments = en ? edgeCommentsEn : edgeCommentsEs;

  const waveBuckets = [[], [], [], []];

  otherSpecies.forEach((sp, idx) => {
    const mood = moodCycle[idx % moodCycle.length];
    const tilt = (hash01(idx * 3 + 17) * 2 - 1) * 14; // playful -14° .. +14°
    const petScale = 0.86 + hash01(idx * 5 + 31) * 0.26; // organic depth 0.86 .. 1.12
    const waveIdx = idx % 4;
    waveBuckets[waveIdx].push(
      `<div class="m3d-cin-border-pet" data-species="${escapeHtml(sp.id)}" data-idx="${idx}" style="--tilt:${tilt.toFixed(1)}deg;--pet-scale:${petScale.toFixed(2)}">
         ${renderPetSvg(sp.id, {
           size: 56,
           mood,
           equipped: {},
           hideAura: true,
           static: true,
         })}
       </div>`
    );
  });

  const borderWavesHtml = waveBuckets
    .map(
      (items, wIdx) =>
        `<div class="m3d-cin-wave is-w${wIdx}" aria-hidden="true">${items.join('')}</div>`
    )
    .join('');

  overlay.innerHTML = `
    <canvas class="m3d-cin-canvas" aria-hidden="true"></canvas>
    <div class="m3d-cin-vignette" aria-hidden="true"></div>
    <div class="m3d-cin-rays" aria-hidden="true"></div>

    <!-- All remaining catalog pets arranged cleanly around the full screen perimeter -->
    <div class="m3d-cin-border-ring" id="m3d-cin-border-ring" aria-hidden="true">
      ${borderWavesHtml}
    </div>

    <div class="m3d-cin-topbar">
      <span class="m3d-cin-day-pill">🎉 ${escapeHtml(copy.eyebrow)}</span>
      <button type="button" class="m3d-anim-skip-btn" id="m3d-cin-skip-btn">${en ? 'Skip' : 'Saltar'}</button>
    </div>

    <div class="m3d-cin-party-stage is-ring-layout">
      <div class="m3d-cin-hero-row">
        <div class="m3d-cin-squad-member is-user-pet">
          <span class="m3d-cin-mini-bubble">${escapeHtml(copy.leftLine)}</span>
          ${renderPetSvg(species.id, {
            size: 92,
            mood: 'excited',
            equipped,
            hideAura: false,
          })}
          <span class="m3d-cin-pet-name">${escapeHtml(petName)}</span>
        </div>

        <div class="m3d-cin-hero-num" aria-hidden="true">
          <span class="m3d-cin-hero-num-val">${safeDay}</span>
          <span class="m3d-cin-hero-num-lbl">${en ? 'DAYS' : 'DÍAS'}</span>
        </div>

        <div class="m3d-cin-squad-member is-made-center">
          <span class="m3d-cin-mini-bubble is-gold">${escapeHtml(copy.madeLine)}</span>
          ${renderPresenterMascotSvg({
            species: coHostSpecies,
            prefix: `m3dmade${safeDay}`,
            size: 90,
            showHands: false,
            mood: 'excited',
          })}
        </div>
      </div>

      <div class="m3d-cin-message-card">
        ${refillBadgeHtml}
        <h2 class="m3d-cin-final-title">${escapeHtml(copy.title)}</h2>
        <p class="m3d-cin-final-desc">${escapeHtml(copy.subtitle)}</p>
        <p class="m3d-cin-cheer-note">${escapeHtml(copy.cheer)}</p>
        <button type="button" class="m3d-action-btn is-primary m3d-cin-cta" id="m3d-cin-done-btn">
          ${escapeHtml(copy.cta)}
        </button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);

  // Position all border pets proportionally around all 4 viewport edges
  const ringEl = overlay.querySelector('#m3d-cin-border-ring');
  const topbarEl = overlay.querySelector('.m3d-cin-topbar');
  const borderPetEls = Array.from(overlay.querySelectorAll('.m3d-cin-border-pet'));
  const totalRing = borderPetEls.length;
  let layoutRaf = 0;

  const layoutBorderPets = () => {
    if (!ringEl || totalRing === 0) return;
    const vw = overlay.clientWidth || window.innerWidth || 800;
    const vh = overlay.clientHeight || window.innerHeight || 600;
    const isLandscape = vw >= vh;
    const overlayRect = overlay.getBoundingClientRect?.() || { top: 0 };
    const topbarBottom = topbarEl
      ? Math.max(52, (topbarEl.getBoundingClientRect?.().bottom || 56) - overlayRect.top)
      : 58;

    // Distribute counts along the 4 edges proportional to usable span
    const padX = Math.max(22, Math.min(44, vw * 0.055));
    const topY = Math.round(topbarBottom + (isLandscape ? 16 : 36));
    const botY = vh - Math.max(26, Math.min(38, vh * (isLandscape ? 0.064 : 0.048)));
    const usableW = Math.max(160, vw - padX * 2);
    const usableH = Math.max(120, botY - topY);

    const perim = usableW * 2 + usableH * 2;
    let nTop = Math.max(4, Math.round((usableW / perim) * totalRing));
    let nBot = Math.max(4, Math.round((usableW / perim) * totalRing));
    const sideTotal = Math.max(4, totalRing - nTop - nBot);
    let nLeft = Math.ceil(sideTotal / 2);
    let nRight = sideTotal - nLeft;

    // Rebalance if rounding drifted
    while (nTop + nBot + nLeft + nRight > totalRing) {
      if (nTop >= nBot && nTop > 4) nTop--;
      else if (nBot > 4) nBot--;
      else if (nLeft >= nRight && nLeft > 2) nLeft--;
      else nRight--;
    }
    while (nTop + nBot + nLeft + nRight < totalRing) {
      if (isLandscape) {
        if (nTop <= nBot) nTop++;
        else nBot++;
      } else {
        if (nLeft <= nRight) nLeft++;
        else nRight++;
      }
    }

    const horizStep = usableW / Math.max(1, Math.max(nTop, nBot));
    const vertStep = (usableH * 0.84) / Math.max(1, Math.max(nLeft, nRight));
    const petSize = Math.round(Math.max(40, Math.min(64, Math.min(horizStep, vertStep) * 0.88)));
    const sideTop = topY + Math.max(42, petSize * 1.02);
    const sideBot = botY - Math.max(38, petSize * 0.94);

    const coords = [];
    const jitterIn = (idx, amp) => (hash01(idx * 7 + 101) * 2 - 1) * amp;
    const jitterTan = (idx, amp) => (hash01(idx * 11 + 211) * 2 - 1) * amp;
    const edgeAmpX = Math.max(6, Math.min(16, horizStep * 0.22));
    const edgeAmpY = Math.max(6, Math.min(15, vertStep * 0.22));
    const sideDepthAmp = isLandscape ? 12 : 16;
    const horizDepthAmp = isLandscape ? 6 : 12; // tight on top/bottom so hero bubbles & yellow CTA never overlap
    let cursor = 0;

    // Pick balanced bubble slots on EVERY edge (including left & right!) away from center CTA & hero row
    const pickTwo = (n, lo = 0.2, hi = 0.8) => {
      if (n <= 0) return [];
      if (n <= 2) return [0];
      const a = Math.max(0, Math.min(n - 1, Math.floor((n - 1) * lo)));
      const b = Math.max(0, Math.min(n - 1, Math.round((n - 1) * hi)));
      return a === b ? [a] : [a, b];
    };
    const topBubbleSet = new Set(pickTwo(nTop, 0.12, 0.88));
    const rightBubbleSet = new Set(pickTwo(nRight, 0.22, 0.76));
    const botBubbleSet = new Set(pickTwo(nBot, 0.12, 0.88));
    const leftBubbleSet = new Set(pickTwo(nLeft, 0.22, 0.76));

    // Top edge (left -> right) with playful scatter
    for (let i = 0; i < nTop; i++, cursor++) {
      const t = nTop === 1 ? 0.5 : (i + 0.5) / nTop;
      const x = Math.max(padX, Math.min(vw - padX, padX + usableW * t + jitterTan(cursor, edgeAmpX)));
      const y = Math.max(topY - 6, Math.min(topY + horizDepthAmp, topY + jitterIn(cursor, horizDepthAmp)));
      coords.push({ x, y, edge: 'top', hasBubble: topBubbleSet.has(i) });
    }
    // Right edge (top -> bottom) with playful scatter
    for (let i = 0; i < nRight; i++, cursor++) {
      const t = nRight === 1 ? 0.5 : (i + 0.5) / nRight;
      const x = Math.max(vw - padX - sideDepthAmp, Math.min(vw - padX + 8, vw - padX + jitterIn(cursor, sideDepthAmp)));
      const y = Math.max(sideTop - 8, Math.min(sideBot + 8, sideTop + (sideBot - sideTop) * t + jitterTan(cursor, edgeAmpY)));
      coords.push({ x, y, edge: 'right', hasBubble: rightBubbleSet.has(i) });
    }
    // Bottom edge (right -> left) with playful scatter
    for (let i = 0; i < nBot; i++, cursor++) {
      const t = nBot === 1 ? 0.5 : (i + 0.5) / nBot;
      const x = Math.max(padX, Math.min(vw - padX, vw - padX - usableW * t + jitterTan(cursor, edgeAmpX)));
      const y = Math.max(botY - horizDepthAmp, Math.min(botY + 6, botY + jitterIn(cursor, horizDepthAmp)));
      coords.push({ x, y, edge: 'bottom', hasBubble: botBubbleSet.has(i) });
    }
    // Left edge (bottom -> top) with playful scatter
    for (let i = 0; i < nLeft; i++, cursor++) {
      const t = nLeft === 1 ? 0.5 : (i + 0.5) / nLeft;
      const x = Math.max(padX - 8, Math.min(padX + sideDepthAmp, padX + jitterIn(cursor, sideDepthAmp)));
      const y = Math.max(sideTop - 8, Math.min(sideBot + 8, sideBot - (sideBot - sideTop) * t + jitterTan(cursor, edgeAmpY)));
      coords.push({ x, y, edge: 'left', hasBubble: leftBubbleSet.has(i) });
    }

    ringEl.style.setProperty('--ring-pet-size', `${petSize}px`);
    let bubbleCounter = 0;
    for (let i = 0; i < totalRing; i++) {
      const el = borderPetEls[i];
      const pos = coords[i];
      if (!el || !pos) continue;
      el.style.left = `${pos.x.toFixed(1)}px`;
      el.style.top = `${pos.y.toFixed(1)}px`;
      el.classList.remove('is-edge-top', 'is-edge-right', 'is-edge-bottom', 'is-edge-left', 'has-bubble');
      el.classList.add(`is-edge-${pos.edge}`);

      const oldBubble = el.querySelector('.m3d-cin-edge-bubble');
      if (pos.hasBubble) {
        const text = edgeComments[bubbleCounter % edgeComments.length];
        const bp = `bp-${bubbleCounter % 3}`;
        bubbleCounter++;
        el.classList.add('has-bubble');
        if (oldBubble) {
          oldBubble.textContent = text;
          oldBubble.className = `m3d-cin-edge-bubble ${bp}`;
        } else {
          const span = document.createElement('span');
          span.className = `m3d-cin-edge-bubble ${bp}`;
          span.textContent = text;
          el.insertBefore(span, el.firstChild);
        }
      } else if (oldBubble) {
        oldBubble.remove();
      }
    }
  };

  layoutBorderPets();
  const onResize = () => {
    if (layoutRaf) return;
    layoutRaf = requestAnimationFrame(() => {
      layoutRaf = 0;
      if (overlay.isConnected) layoutBorderPets();
    });
  };
  window.addEventListener('resize', onResize);

  const stopCanvas = startCelebrationCanvas(overlay.querySelector('.m3d-cin-canvas'), {
    palette,
    hearts: heartsRefilled,
    lightweight: true,
  });

  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    if (layoutRaf) cancelAnimationFrame(layoutRaf);
    window.removeEventListener('resize', onResize);
    stopCanvas();
    overlay.classList.add('is-closing');
    setTimeout(() => {
      overlay.remove();
      onDone?.({ revealHearts: false });
    }, 240);
  };

  overlay.querySelector('#m3d-cin-skip-btn')?.addEventListener('click', finish);
  overlay.querySelector('#m3d-cin-done-btn')?.addEventListener('click', finish);
  return { overlay, finish };
}

/**
 * Dispatches the right milestone cinematic for a pendingMilestone object.
 */
export function showStreakMilestoneCinematic({ state, milestone, onDone } = {}) {
  if (!milestone || !milestone.kind) {
    onDone?.({ revealHearts: false });
    return null;
  }
  if (milestone.kind === 'day10_hearts') {
    return showDay10HeartsCinematic({ state, onDone });
  }
  if (milestone.heartsRefilled) {
    return showHeartsRefillCinematic({
      state,
      day: milestone.day,
      heartsBefore: Number.isFinite(Number(milestone.heartsBefore)) ? Number(milestone.heartsBefore) : 1,
      onDone,
    });
  }
  return showMilestoneCelebrationCinematic({
    state,
    day: milestone.day,
    kind: milestone.kind,
    heartsRefilled: false,
    onDone,
  });
}
