import {
  getEquippedAnimationsByTrigger,
  getActivePet } from '../streakState.js';
import { renderPetSvg } from '../petRenderer.js';
import {
  isEn,
  escapeHtml,
  spawnHeartPop,
  spawnAnimationFxBurst,
  replayClass,
} from './helpers.js';

export const FIRST_PET_WELCOME_SEEN_KEY = 'made3d_first_pet_welcome_seen_v1';

export function shouldShowFirstPetWelcome(storage = globalThis?.localStorage) {
  try {
    if (!storage || typeof storage.getItem !== 'function') return false;
    return storage.getItem(FIRST_PET_WELCOME_SEEN_KEY) !== '1';
  } catch (_) {
    return false;
  }
}

export function markFirstPetWelcomeSeen(storage = globalThis?.localStorage) {
  try {
    if (storage && typeof storage.setItem === 'function') {
      storage.setItem(FIRST_PET_WELCOME_SEEN_KEY, '1');
    }
  } catch (_) {}
}

/**
 * First-time cinematic welcome ceremony presenting the player's free starter pet (Llamita).
 * Automatically shown once on first launch after the v0.2.5 welcome splash.
 */
export function showFirstPetWelcomeAnimation({ state, onDone, storage } = {}) {
  const existing = document.getElementById('m3d-first-pet-overlay');
  if (existing) existing.remove();

  const en = isEn();
  const starterSpeciesId = state?.pets?.[0]?.speciesId || 'llamita';
  const starterName = state?.pets?.[0]?.nickname || 'Llamita';

  const overlay = document.createElement('div');
  overlay.id = 'm3d-first-pet-overlay';
  overlay.className = 'm3d-first-pet-overlay';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.innerHTML = `
    <canvas class="m3d-first-pet-canvas" aria-hidden="true"></canvas>
    <div class="m3d-first-pet-rays" aria-hidden="true"></div>
    <div class="m3d-first-pet-card">
      <span class="m3d-first-pet-eyebrow">${en ? 'FIRST COMPANION · v0.2.5' : 'PRIMERA MASCOTA · v0.2.5'}</span>
      <div class="m3d-first-pet-stage" id="m3d-fp-stage">
        <div class="m3d-pet-burst-layer"></div>
        <div class="m3d-first-pet-ring" aria-hidden="true"></div>
        <div class="m3d-first-pet-ring is-outer" aria-hidden="true"></div>
        <div class="m3d-first-pet-figure">
          ${renderPetSvg(starterSpeciesId, { size: 170, mood: 'excited' })}
        </div>
      </div>
      <div class="m3d-first-pet-step" id="m3d-fp-step-1">
        <h2 class="m3d-first-pet-title">${en ? 'Your first companion!' : '¡Tu primera compañera!'}</h2>
        <p class="m3d-first-pet-desc">
          ${
            en
              ? `Meet <strong>${escapeHtml(starterName)}</strong>, your free starter buddy. Tap below to welcome her to your studio.`
              : `Te presentamos a <strong>${escapeHtml(starterName)}</strong>, tu mascota inicial gratuita. Pulsa abajo para recibirla en tu estudio.`
          }
        </p>
        <button type="button" class="m3d-action-btn is-primary m3d-first-pet-cta" id="m3d-first-pet-claim-btn">
          ${en ? `Receive ${escapeHtml(starterName)}` : `¡Recibir a ${escapeHtml(starterName)}!`}
        </button>
      </div>
      <div class="m3d-first-pet-step" id="m3d-fp-step-2" hidden>
        <h2 class="m3d-first-pet-title">${en ? `${escapeHtml(starterName)} is yours!` : `¡${escapeHtml(starterName)} ya es tuya!`}</h2>
        <p class="m3d-first-pet-desc">
          ${
            en
              ? `Remember to come back <strong>every day</strong> and <strong>pet ${escapeHtml(starterName)}</strong> (or claim your daily reward) to keep your streak alive. When almost 24 hours pass, she gets scared and looks around waiting for you!`
              : `Recuerda entrar <strong>cada día</strong> y <strong>acariciar a ${escapeHtml(starterName)}</strong> (o reclamar tu recompensa diaria) para mantener activa tu racha. Si casi pasan 24 horas, ¡se pondrá asustada y mirará hacia todos lados esperándote!`
          }
        </p>
        <p class="m3d-first-pet-tip">${en ? 'Try petting her above before starting!' : '¡Prueba a acariciarla arriba antes de empezar!'}</p>
        <button type="button" class="m3d-action-btn is-primary m3d-first-pet-cta" id="m3d-first-pet-done-btn">
          ${en ? 'Got it, let’s start!' : '¡Entendido, empezar!'}
        </button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);

  const canvas = overlay.querySelector('.m3d-first-pet-canvas');
  let rafId = 0;
  try {
    const ctx = canvas?.getContext?.('2d');
    if (ctx) {
      const resize = () => {
        canvas.width = window.innerWidth || 800;
        canvas.height = window.innerHeight || 600;
      };
      resize();
      const embers = Array.from({ length: 56 }, () => ({
        x: Math.random() * canvas.width,
        y: canvas.height * (0.55 + Math.random() * 0.55),
        vx: (Math.random() - 0.5) * 36,
        vy: -(48 + Math.random() * 120),
        r: 1.6 + Math.random() * 3.8,
        alpha: 0.35 + Math.random() * 0.65,
        hue: 24 + Math.random() * 28,
      }));
      const startAt = performance.now();
      let last = startAt;
      const step = (now) => {
        if (!overlay.isConnected) return;
        const dt = Math.min(0.05, Math.max(0.004, (now - last) / 1000));
        const elapsed = (now - startAt) / 1000;
        last = now;
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        const cx = canvas.width * 0.5;
        const cy = canvas.height * 0.42;

        for (let i = 0; i < 2; i++) {
          const t = ((elapsed - i * 0.6) % 2.4 + 2.4) % 2.4;
          const p = t / 2.4;
          ctx.strokeStyle = `rgba(253, 224, 71, ${((1 - p) * 0.28).toFixed(3)})`;
          ctx.lineWidth = 2.5 - p * 1.5;
          ctx.beginPath();
          ctx.arc(cx, cy, 40 + p * Math.min(canvas.width, canvas.height) * 0.48, 0, Math.PI * 2);
          ctx.stroke();
        }

        for (const e of embers) {
          e.x += e.vx * dt + Math.sin(elapsed * 2 + e.y * 0.02) * 14 * dt;
          e.y += e.vy * dt;
          if (e.y < -12) {
            e.y = canvas.height + 10;
            e.x = Math.random() * canvas.width;
          }
          ctx.fillStyle = `hsla(${e.hue}, 96%, 64%, ${e.alpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
          ctx.fill();
        }

        rafId = requestAnimationFrame(step);
      };
      rafId = requestAnimationFrame(step);
    }
  } catch (_) {}

  const step1 = overlay.querySelector('#m3d-fp-step-1');
  const step2 = overlay.querySelector('#m3d-fp-step-2');
  const fpStage = overlay.querySelector('#m3d-fp-stage');
  const burstLayer = overlay.querySelector('.m3d-pet-burst-layer');

  fpStage?.addEventListener('click', () => {
    replayClass(fpStage, 'is-petted');
    spawnHeartPop(burstLayer, '♥', false);
  });

  overlay.querySelector('#m3d-first-pet-claim-btn')?.addEventListener('click', () => {
    if (step1) step1.hidden = true;
    if (step2) step2.hidden = false;
    replayClass(fpStage, 'is-shuffling');
    spawnHeartPop(burstLayer, '♥', false);
    setTimeout(() => spawnHeartPop(burstLayer, '✦', true), 120);
  });

  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    if (rafId) cancelAnimationFrame(rafId);
    markFirstPetWelcomeSeen(storage || globalThis?.localStorage);
    overlay.classList.add('is-closing');
    setTimeout(() => {
      overlay.remove();
      onDone?.();
    }, 240);
  };

  overlay.querySelector('#m3d-first-pet-done-btn')?.addEventListener('click', finish);
  return { finish, overlay };
}

/**
 * Dramatic streak loss overlay: pet suddenly extinguishes with smoke wisps,
 * dynamic day counter cracks with a lightning split & shatters into shards,
 * Canvas 2D ash & ember particles drift outward, then resets to Day 1.
 * `lostDays` defaults to 14 only as a replaceable example when previewing.
 */
export function showStreakLostAnimation({ state, lostDays = 14, onDone } = {}) {
  const existing = document.getElementById('m3d-streak-lost-overlay');
  if (existing) existing.remove();

  const en = isEn();
  const { pet, species } = state ? getActivePet(state) : { pet: { nickname: 'Llamita' }, species: { id: 'llamita' } };
  const overlay = document.createElement('div');
  overlay.id = 'm3d-streak-lost-overlay';
  overlay.className = 'm3d-streak-lost-overlay';
  overlay.setAttribute('role', 'alertdialog');
  overlay.setAttribute('aria-modal', 'true');

  const safeDays = Math.max(1, Math.floor(Number(lostDays) || 14));
  const daysStr = String(safeDays);
  const mid = Math.max(1, Math.ceil(daysStr.length / 2));
  const leftPart = daysStr.slice(0, mid);
  const rightPart = daysStr.slice(mid) || (en ? 'd' : 'd');

  const lostAnims = state ? getEquippedAnimationsByTrigger(state, 'streak_lost') : [];
  const chosenLostAnim = lostAnims.length ? lostAnims[Math.floor(Math.random() * lostAnims.length)] : null;
  const lostAnimClass = chosenLostAnim?.cssClass ? ` ${chosenLostAnim.cssClass}` : '';

  overlay.innerHTML = `
    <canvas class="m3d-lost-canvas" aria-hidden="true"></canvas>
    <button type="button" class="m3d-anim-skip-btn" id="m3d-lost-skip-btn">${en ? 'Skip' : 'Saltar'}</button>
    <div class="m3d-lost-pet-wrap${escapeHtml(lostAnimClass)}">
      <div class="m3d-pet-burst-layer" aria-hidden="true"></div>
      <svg class="m3d-lost-smoke" viewBox="0 0 80 60" width="80" height="60" aria-hidden="true">
        <path class="m3d-smoke-wisp is-1" d="M28 54 Q18 36 32 22 Q44 10 30 2" fill="none" stroke="rgba(203,213,225,0.52)" stroke-width="4" stroke-linecap="round" />
        <path class="m3d-smoke-wisp is-2" d="M52 54 Q62 38 48 24 Q38 14 52 4" fill="none" stroke="rgba(148,163,184,0.44)" stroke-width="3.5" stroke-linecap="round" />
      </svg>
      ${renderPetSvg(species.id, { size: 140, mood: 'off', equipped: state?.equippedAccessories || {} })}
    </div>
    <div class="m3d-lost-counter-wrap">
      <div class="m3d-lost-counter" aria-label="${safeDays} ${en ? 'days' : 'días'}">
        <span class="m3d-lost-num">${safeDays}</span>
        <span class="m3d-lost-unit">${en ? (safeDays === 1 ? 'day' : 'days') : (safeDays === 1 ? 'día' : 'días')}</span>
      </div>
      <svg class="m3d-lost-crack-svg" viewBox="0 0 60 80" width="60" height="80" aria-hidden="true">
        <polyline points="32,4 24,22 36,36 22,56 31,76" fill="none" stroke="#fff7ed" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
      <span class="m3d-lost-shard is-left" aria-hidden="true">${escapeHtml(leftPart)}</span>
      <span class="m3d-lost-shard is-right" aria-hidden="true">${escapeHtml(rightPart)}</span>
    </div>
    <h2 class="m3d-lost-title">${en ? 'Your streak went out…' : 'Tu racha se apagó…'}</h2>
    <p class="m3d-lost-desc">
      ${
        en
          ? `${escapeHtml(pet.nickname)} missed you and dimmed out. Your ${safeDays}-day counter broke and restarted at Day 1.`
          : `${escapeHtml(pet.nickname)} te echó de menos y se apagó. Tu contador de ${safeDays} ${safeDays === 1 ? 'día' : 'días'} se rompió y volvió al Día 1.`
      }
    </p>
    <div class="m3d-lost-day1">${en ? 'Restarting at Day 1' : 'Reiniciando en el Día 1'}</div>
    <button type="button" class="m3d-action-btn is-primary m3d-lost-btn" id="m3d-lost-ack-btn">
      ${en ? 'Rekindle streak' : 'Reencender racha'}
    </button>
  `;

  document.body.appendChild(overlay);
  if (chosenLostAnim) {
    const lostBurstLayer = overlay.querySelector('.m3d-lost-pet-wrap .m3d-pet-burst-layer');
    setTimeout(() => spawnAnimationFxBurst(lostBurstLayer, chosenLostAnim, { compact: false }), 140);
  }

  const canvas = overlay.querySelector('.m3d-lost-canvas');
  let rafId = 0;
  try {
    const ctx = canvas?.getContext?.('2d');
    if (ctx) {
      const resize = () => {
        canvas.width = window.innerWidth || 800;
        canvas.height = window.innerHeight || 600;
      };
      resize();
      const cx = canvas.width * 0.5;
      const cy = canvas.height * 0.44;
      const parts = Array.from({ length: 64 }, () => {
        const ang = Math.random() * Math.PI * 2;
        const spd = 45 + Math.random() * 230;
        return {
          x: cx,
          y: cy,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 55,
          r: 2 + Math.random() * 4.8,
          life: 0,
          max: 1.4 + Math.random() * 1.5,
          hot: Math.random() < 0.42,
        };
      });
      const startAt = performance.now();
      let last = startAt;
      const step = (now) => {
        const dt = Math.min(0.05, Math.max(0.004, (now - last) / 1000));
        const elapsed = (now - startAt) / 1000;
        last = now;
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        // Extinguish shockwave ring at moment of crack
        if (elapsed >= 0.45 && elapsed <= 1.8) {
          const p = (elapsed - 0.45) / 1.35;
          ctx.strokeStyle = `rgba(248, 113, 113, ${((1 - p) * 0.42).toFixed(3)})`;
          ctx.lineWidth = 3 * (1 - p);
          ctx.beginPath();
          ctx.arc(cx, cy, 24 + p * 220, 0, Math.PI * 2);
          ctx.stroke();
        }

        let alive = elapsed < 1.8 ? 1 : 0;
        for (const p of parts) {
          p.life += dt;
          if (p.life >= p.max) continue;
          alive++;
          p.vy += (p.hot ? 140 : -18) * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          const a = 1 - p.life / p.max;
          ctx.fillStyle = p.hot
            ? `rgba(255, 110, 48, ${(a * 0.85).toFixed(3)})`
            : `rgba(148, 163, 184, ${(a * 0.52).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r * (0.4 + 0.6 * a), 0, Math.PI * 2);
          ctx.fill();
        }
        if (alive > 0 && overlay.isConnected) {
          rafId = requestAnimationFrame(step);
        }
      };
      rafId = requestAnimationFrame(step);
    }
  } catch (_) {}

  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    if (rafId) cancelAnimationFrame(rafId);
    overlay.remove();
    onDone?.();
  };

  overlay.querySelector('#m3d-lost-ack-btn')?.addEventListener('click', finish);
  overlay.querySelector('#m3d-lost-skip-btn')?.addEventListener('click', finish);
  return { finish, overlay, lostDays: safeDays };
}
