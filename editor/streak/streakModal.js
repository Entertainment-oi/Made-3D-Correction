import {
  PET_SPECIES,
  EGG_SHOP,
  ACCESSORIES,
  SHOP_ACCESSORIES,
  ACCESSORY_CATEGORIES,
  PET_ANIMATIONS,
  SHOP_PET_ANIMATIONS,
  CHRISTMAS_PASS_ANIMATIONS,
  MAX_EQUIPPED_ANIMATIONS,
  MAX_EQUIPPED_ANIMATIONS_PER_STATE,
  ANIMATION_STATE_TABS,
  ANIMATION_TRIGGER_META,
  CHRISTMAS_PASS_ITEMS,
  CHRISTMAS_PASS_PETS,
  CHRISTMAS_PASS_BONUS_COINS,
  CHRISTMAS_PASS_BANNERS,
  CHRISTMAS_PASS_AVATARS,
  PROFILE_BANNERS,
  PROFILE_AVATAR_ITEMS,
  getProfileBannerDef,
  isChristmasPassUnlocked,
  isChristmasPassExpired,
  getChristmasPassCountdown,
  MOOD_META,
  getPetSpecies,
  getEggDef,
  getChestDef,
  getAccessoryDef,
  getPetAnimationDef,
  getRarityMeta,
  RARITY_ORDER,
} from './catalog.js';
import {
  MAX_INCUBATOR_SLOTS,
  MAX_STREAK_HEARTS,
  STREAK_HEARTS_RESET_EVERY_DAYS,
  loadStreakState,
  saveStreakState,
  syncStreakAcrossTabs,
  evaluateDailyStatus,
  acknowledgeStreakLoss,
  acknowledgeHeartSaved,
  acknowledgeStreakMilestone,
  claimDailyReward,
  openChest,
  computePetMood,
  petCompanion,
  buyEgg,
  placeInventoryEggInIncubator,
  getIncubatorSpeedupCost,
  speedUpIncubator,
  hatchIncubatorEgg,
  buyAccessory,
  equipAccessory,
  buyPetAnimation,
  toggleEquipPetAnimation,
  clearEquippedPetAnimations,
  getEquippedAnimationIdsForState,
  getEquippedAnimationsByTrigger,
  randomizeOwnedLook,
  setActivePet,
  renamePet,
  setFloatingPetEnabled,
  getActivePet,
  getNextRewardSlot,
  claimChristmasPass,
  formatRemainingMs,
} from './streakState.js';
import {
  renderPetSvg,
  renderEggSvg,
  renderChestSvg,
  renderAccessoryPreviewSvg,
  renderAnimationPreviewSvg,
  renderProfileAvatarSvg,
  renderProfileSlotSvg,
  renderBannerDecorSvg,
} from './petRenderer.js';
import { readLanguagePreference } from '../ui/languagePreferences.js';
import {
  showDay10HeartsCinematic,
  showHeartsRefillCinematic,
  showMilestoneCelebrationCinematic,
  showStreakMilestoneCinematic,
} from './streakCinematics.js';
export {
  showDay10HeartsCinematic,
  showHeartsRefillCinematic,
  showMilestoneCelebrationCinematic,
  showStreakMilestoneCinematic,
};
import {
  areStreakNotificationsEnabled,
  requestStreakNotificationPermission,
  setStreakNotificationsEnabled,
  checkStreakNotifications,
  sendStreakConfirmationNotification,
} from './notifications.js';
import {
  VAULT_FOLDER_NAME,
  PROFILE_COLORS,
  MAX_PROFILES,
  getProfileSlotPrice,
  initStreakVaultSync,
  loadProfilesRegistry,
  getActiveProfileMeta,
  createProfile,
  switchProfile,
  renameProfile,
  deleteProfile,
  buyProfileSlot,
  buyProfileBanner,
  buyProfileAvatar,
  grantChristmasPassProfileRewards,
  isNativeVaultAvailable,
  isOutdatedNativeApk,
  isNativeVaultAccessGranted,
  requestNativeVaultAccess,
} from './encryptedVault.js';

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

const SVG_CHEVRON_LEFT = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 18 9 12 15 6"/></svg>`;
const SVG_CHEVRON_RIGHT = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6"/></svg>`;
const SVG_SHUFFLE = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/></svg>`;
const SVG_GRID = `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>`;
const SVG_LOCK = `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2.5"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>`;
const SVG_UNLOCK = `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2.5"/><path d="M8 11V7a4 4 0 0 1 7.6-1.7"/></svg>`;
const SVG_SNOWFLAKE = `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="2" x2="12" y2="22"/><line x1="2" y1="12" x2="22" y2="12"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/><line x1="19.07" y1="4.93" x2="4.93" y2="19.07"/></svg>`;
const SVG_GIFT = `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5"/></svg>`;
const SVG_CHECK = `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>`;
const SVG_EDIT = `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>`;
const SVG_TRASH = `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>`;
const SVG_FLAME = `<svg class="m3d-inline-icon" viewBox="0 0 24 24" width="12" height="12" fill="currentColor" aria-hidden="true"><path d="M12 2c.7 3.2 3.2 5.3 4.8 7.9 1.1 1.8 1.7 3.5 1.7 5.2a6.5 6.5 0 0 1-13 0c0-2.6 1.2-4.8 2.8-6.4.1 1.4.8 2.4 1.7 2.8C9.8 7.9 10.6 4.7 12 2z"/></svg>`;
const SVG_PAW = `<svg class="m3d-inline-icon" viewBox="0 0 24 24" width="12" height="12" fill="currentColor" aria-hidden="true"><circle cx="7" cy="9" r="2.2"/><circle cx="12" cy="6.5" r="2.2"/><circle cx="17" cy="9" r="2.2"/><path d="M12 11.2c-3.1 0-5.8 2.4-5.8 5.2 0 2 1.5 3.1 3.3 3.1 1 0 1.8-.4 2.5-.4s1.5.4 2.5.4c1.8 0 3.3-1.1 3.3-3.1 0-2.8-2.7-5.2-5.8-5.2z"/></svg>`;
const SVG_SHIRT = `<svg class="m3d-inline-icon" viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23Z"/></svg>`;
const SVG_FOLDER = `<svg class="m3d-inline-icon" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/></svg>`;
const SVG_WARN = `<svg class="m3d-inline-icon" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`;
const SVG_STAR_SM = `<svg class="m3d-inline-icon" viewBox="0 0 24 24" width="11" height="11" fill="currentColor" aria-hidden="true"><path d="M12 2l2.4 7.2H22l-6.1 4.4 2.3 7.2L12 16.4l-6.2 4.4 2.3-7.2L2 9.2h7.6Z"/></svg>`;

function spawnHeartPop(container, label = '♥', isCoin = false) {
  if (!container) return;
  const el = document.createElement('span');
  el.className = 'm3d-pet-heart-pop' + (isCoin ? ' is-coin' : '');
  el.textContent = label;
  const left = 34 + Math.random() * 32;
  const top = 28 + Math.random() * 22;
  const dx = (Math.random() - 0.5) * 48;
  el.style.left = `${left}%`;
  el.style.top = `${top}%`;
  el.style.setProperty('--dx', `${dx.toFixed(1)}px`);
  container.appendChild(el);
  setTimeout(() => el.remove(), 860);
}

function getAnimDurationMs(animDef) {
  if (!animDef) return 950;
  switch (animDef.iconKey) {
    case 'supernova':
    case 'sleigh':
      return 1250;
    case 'confetti':
    case 'quantum':
    case 'zoomies':
    case 'jingle':
    case 'spin':
      return 1080;
    case 'faint':
    case 'sob':
    case 'shatter':
    case 'ghost':
    case 'eclipse':
      return 1850;
    default:
      return 960;
  }
}

function spawnAnimationFxBurst(layer, animDef, { compact = false } = {}) {
  if (!layer || !animDef || isReducedMotion()) return;
  const color = animDef.color || '#38bdf8';
  const key = animDef.iconKey || '';
  const isLost = animDef.trigger === 'streak_lost';
  const isLegendary = animDef.rarity === 'legendary';
  const isStrange = animDef.rarity === 'strange';

  // Expanding shockwave / energy ring
  const ring = document.createElement('span');
  ring.className = `m3d-anim-fx-ring ${isLost ? 'is-lost' : ''} ${isLegendary ? 'is-double' : ''}`;
  ring.style.setProperty('--fx-color', color);
  layer.appendChild(ring);
  setTimeout(() => ring.remove(), isLost ? 1200 : 880);

  if (isLegendary || key === 'quantum' || key === 'jingle' || key === 'shatter' || key === 'eclipse') {
    const ring2 = document.createElement('span');
    ring2.className = 'm3d-anim-fx-ring is-delayed';
    ring2.style.setProperty('--fx-color', key === 'supernova' || key === 'sleigh' ? '#fef08a' : key === 'shatter' ? '#e0f2fe' : color);
    layer.appendChild(ring2);
    setTimeout(() => ring2.remove(), 1100);
  }

  // Radial particles / streaks / tears / snow depending on pack identity
  const count = compact ? (isLegendary ? 8 : 6) : (isLegendary ? 14 : isStrange ? 11 : 8);
  const spread = compact ? 52 : 84;
  const palette =
    key === 'disco'
      ? ['#ec4899', '#fbbf24', '#38bdf8', '#a855f7', '#34d399']
      : key === 'supernova' || key === 'sleigh'
        ? ['#fef08a', '#fbbf24', '#f59e0b', '#ffffff']
        : key === 'confetti'
          ? ['#fbbf24', '#f472b6', '#38bdf8', '#34d399', '#c084fc']
          : key === 'jingle'
            ? ['#ef4444', '#fde047', '#4ade80', '#ffffff']
            : key === 'snowdance' || key === 'shatter'
              ? ['#e0f2fe', '#7dd3fc', '#67e8f9', '#ffffff']
              : key === 'ghost'
                ? ['#ddd6fe', '#c4b5fd', '#a78bfa', '#ffffff']
                : key === 'sob'
                  ? ['#93c5fd', '#60a5fa', '#38bdf8']
                  : [color, '#ffffff', color];

  for (let i = 0; i < count; i++) {
    const p = document.createElement('span');
    const pColor = palette[i % palette.length];
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
    const dist = spread * (0.68 + Math.random() * 0.45);
    const dx = Math.cos(angle) * dist;
    const dy = key === 'sob'
      ? Math.abs(Math.sin(angle)) * (spread * 0.72) + 22
      : key === 'ghost'
        ? -Math.abs(Math.sin(angle)) * (spread * 0.9) - 14
        : Math.sin(angle) * dist - (key === 'boing' || key === 'sleigh' ? 14 : 4);
    const isStreak = key === 'zoomies' || key === 'comet' || key === 'jetpack' || key === 'quantum';
    const isSnow = key === 'snowdance' || key === 'sleigh' || key === 'jingle' || key === 'shatter';
    const isTear = key === 'sob';
    p.className = `m3d-anim-fx-spark ${isStreak ? 'is-streak' : ''} ${isTear ? 'is-tear' : ''} ${isSnow ? 'is-diamond' : ''}`;
    p.style.setProperty('--fx-x', `${dx.toFixed(1)}px`);
    p.style.setProperty('--fx-y', `${dy.toFixed(1)}px`);
    p.style.setProperty('--fx-color', pColor);
    p.style.setProperty('--fx-rot', `${(angle * 180) / Math.PI}deg`);
    p.style.setProperty('--fx-delay', `${(i * 18)}ms`);
    p.style.setProperty('--fx-size', `${(compact ? 5 : 6.5) + Math.random() * (compact ? 3 : 5)}px`);
    layer.appendChild(p);
    setTimeout(() => p.remove(), isLost ? 1350 : 980);
  }
}

function replayClass(el, className) {
  if (!el || !className) return;
  el.classList.remove('is-petted', 'is-swap-right', 'is-swap-left', 'is-shuffling');
  void el.offsetWidth;
  el.classList.add(className);
}

function isReducedMotion() {
  try {
    return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch (_) {
    return false;
  }
}

function pulseElement(el, className = 'is-bumped', durationMs = 460) {
  if (!el) return;
  el.classList.remove(className);
  void el.offsetWidth;
  el.classList.add(className);
  setTimeout(() => el.classList.remove(className), durationMs);
}

/**
 * Spawns one or more floating tokens that fly along a smooth curved arc from sourceEl to targetEl.
 */
function launchFlyingTokens(sourceEl, targetEl, { count = 1, className = 'm3d-fly-coin', content = '✦', color = '', size = 0, durationMs = 680, staggerMs = 65, onEachArrive, onAllDone } = {}) {
  if (!targetEl) {
    onAllDone?.();
    return;
  }
  const targetRect = targetEl.getBoundingClientRect();
  if (!targetRect.width && !targetRect.height) {
    onAllDone?.();
    return;
  }
  const dstX = targetRect.left + targetRect.width / 2;
  const dstY = targetRect.top + targetRect.height / 2;

  const srcRect = sourceEl?.getBoundingClientRect?.();
  const srcX = srcRect && (srcRect.width || srcRect.height)
    ? srcRect.left + srcRect.width / 2
    : window.innerWidth / 2;
  const srcY = srcRect && (srcRect.width || srcRect.height)
    ? srcRect.top + srcRect.height / 2
    : window.innerHeight / 2;

  if (isReducedMotion() || typeof document === 'undefined' || typeof window.requestAnimationFrame !== 'function') {
    pulseElement(targetEl, className.includes('coin') ? 'is-bumped' : 'is-tab-received');
    onEachArrive?.(count - 1, count);
    onAllDone?.();
    return;
  }

  let finished = 0;
  for (let i = 0; i < count; i++) {
    const token = document.createElement('div');
    token.className = `m3d-fly-token ${className}`;
    if (size > 0) {
      token.style.width = `${size}px`;
      token.style.height = `${size}px`;
    }
    if (color) token.style.setProperty('--fly-color', color);
    const trimmedContent = typeof content === 'string' ? content.trim() : '';
    if (trimmedContent.startsWith('<')) token.innerHTML = trimmedContent;
    else token.textContent = content || '✦';
    token.style.left = `${srcX}px`;
    token.style.top = `${srcY}px`;
    token.style.opacity = '0';
    document.body.appendChild(token);

    const spreadX = (Math.random() - 0.5) * (count > 1 ? 76 : 16);
    const spreadY = (Math.random() - 0.5) * (count > 1 ? 36 : 10);
    const startX = srcX + spreadX;
    const startY = srcY + spreadY;
    const arcLift = 60 + Math.random() * 54;
    const ctrlX = (startX + dstX) / 2 + (Math.random() - 0.5) * 90;
    const ctrlY = Math.min(startY, dstY) - arcLift;
    const delay = i * staggerMs;

    setTimeout(() => {
      const startTime = performance.now();
      token.style.opacity = '1';
      const step = (now) => {
        const rawT = (now - startTime) / durationMs;
        const t = Math.max(0, Math.min(1, rawT));
        // Ease in-out cubic for snappy, joyful landing
        const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        const inv = 1 - e;
        const x = inv * inv * startX + 2 * inv * e * ctrlX + e * e * dstX;
        const y = inv * inv * startY + 2 * inv * e * ctrlY + e * e * dstY;
        const scale = t < 0.2 ? 0.65 + (t / 0.2) * 0.5 : 1.15 - ((t - 0.2) / 0.8) * 0.42;
        token.style.transform = `translate3d(${x - srcX}px, ${y - srcY}px, 0) translate(-50%, -50%) scale(${scale.toFixed(3)})`;
        if (t > 0.82) token.style.opacity = String(Math.max(0, (1 - t) / 0.18));
        if (t < 1) {
          requestAnimationFrame(step);
        } else {
          token.remove();
          onEachArrive?.(i, count);
          finished += 1;
          if (finished >= count) onAllDone?.();
        }
      };
      requestAnimationFrame(step);
    }, delay);
  }
}

function formatPassCountdown(cd, en) {
  const parts = [];
  if (cd.days > 0) parts.push(`${cd.days}d`);
  parts.push(`${String(cd.hours).padStart(2, '0')}h`);
  parts.push(`${String(cd.minutes).padStart(2, '0')}m`);
  parts.push(`${String(cd.seconds).padStart(2, '0')}s`);
  if (cd.expired) {
    return en ? 'Ended' : 'Finalizado';
  }
  if (cd.unlocked) {
    return en ? `Ends in ${parts.join(' ')}` : `Termina en ${parts.join(' ')}`;
  }
  return en ? `Opens in ${parts.join(' ')}` : `Faltan ${parts.join(' ')}`;
}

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

function showHatchReveal({
  rewardType = 'pet',
  rolledRarity,
  species,
  accessory,
  activeSpeciesId,
  activeEquipped,
  isDuplicate,
  bonusCoins,
  onEquipAccessory,
  onClose,
}) {
  const existing = document.getElementById('m3d-hatch-reveal');
  if (existing) existing.remove();
  const en = isEn();
  const rar = getRarityMeta(
    rewardType === 'accessory'
      ? accessory?.rarity || rolledRarity
      : species?.rarity || rolledRarity
  );

  let visualHtml = '';
  let titleText = '';
  let descText = '';
  let extraBtnHtml = '';

  if (rewardType === 'accessory' && accessory) {
    const previewEquipped = {
      ...(activeEquipped || {}),
      [accessory.category]: accessory.id,
    };
    visualHtml =
      accessory.category === 'color'
        ? renderPetSvg(activeSpeciesId || 'llamita', {
            size: 136,
            mood: 'excited',
            equipped: previewEquipped,
          })
        : renderAccessoryPreviewSvg(accessory.id, 112, {
            speciesId: activeSpeciesId || 'llamita',
            equipped: activeEquipped,
          });
    titleText = en ? accessory.nameEn : accessory.name;
    descText = en
      ? 'You already own all pets of this rarity, so this egg unlocked a matching-tier accessory!'
      : '¡Ya tenías las mascotas de esta rareza, así que este huevo te dio un accesorio acorde a su nivel!';
    extraBtnHtml = `<button type="button" class="m3d-action-btn" id="m3d-hatch-equip-btn">${en ? 'Equip now' : 'Equipar ahora'}</button>`;
  } else if (rewardType === 'coins') {
    visualHtml = `<div class="m3d-hatch-coin-burst">✦</div>`;
    titleText = `+${bonusCoins} ${en ? 'coins' : 'monedas'}`;
    descText = en
      ? 'You own every pet and accessory from this egg! Enjoy bonus coins.'
      : '¡Ya tienes todas las mascotas y accesorios de este huevo! Recibes monedas extra.';
  } else {
    visualHtml = renderPetSvg(species.id, { size: 138, mood: 'excited' });
    titleText = en ? species.nameEn : species.name;
    descText = isDuplicate
      ? en
        ? `Already in your collection! You received +${bonusCoins} coins.`
        : `¡Ya la tenías! Recibiste +${bonusCoins} monedas.`
      : en
        ? species.descEn
        : species.desc;
  }

  const overlay = document.createElement('div');
  overlay.id = 'm3d-hatch-reveal';
  overlay.className = 'm3d-hatch-reveal';
  overlay.innerHTML = `
    <div class="m3d-hatch-card is-rarity-${rar.id}" style="--rar-color:${rar.color}; --rar-glow:${rar.glow}; border-color:${rar.border}; box-shadow:0 0 64px ${rar.glow};">
      <div class="m3d-hatch-burst-ring" aria-hidden="true"></div>
      <span class="m3d-rarity-tag" style="color:${rar.color}; background:${rar.bg}; border-color:${rar.border};">
        ${escapeHtml(en ? rar.labelEn : rar.label)}${rewardType === 'accessory' ? (en ? ' · Accessory' : ' · Accesorio') : ''}
      </span>
      <div class="m3d-hatch-visual">${visualHtml}</div>
      <h3 style="margin:0; font-size:21px;">${escapeHtml(titleText)}</h3>
      <p style="margin:0; font-size:12.5px; color:#cbd5e1;">${escapeHtml(descText)}</p>
      <div style="display:flex; gap:8px; flex-wrap:wrap; justify-content:center; margin-top:4px;">
        ${extraBtnHtml}
        <button type="button" class="m3d-action-btn is-primary" id="m3d-hatch-ok-btn">
          ${en ? 'Awesome!' : '¡Genial!'}
        </button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  overlay.querySelector('#m3d-hatch-equip-btn')?.addEventListener('click', () => {
    onEquipAccessory?.(accessory);
    overlay.remove();
    onClose?.();
  });
  overlay.querySelector('#m3d-hatch-ok-btn')?.addEventListener('click', () => {
    overlay.remove();
    onClose?.();
  });
}

function renderChestRewardCardsHtml(rewards, { activeSpeciesId, activeEquipped, en } = {}) {
  return rewards
    .map((item, idx) => {
      const itemRar = getRarityMeta(item.rarity);
      let thumbHtml = '';
      let nameText = '';
      let metaHtml = '';
      let badgeText = '';
      let equipBtn = '';
      const kindClass = `is-kind-${item.rewardType || 'coins'}`;

      if (item.rewardType === 'pet' && item.species) {
        thumbHtml = renderPetSvg(item.species.id, {
          size: 68,
          mood: 'excited',
          hideAura: item.rarity === 'common',
          static: true,
        });
        nameText = en ? item.species.nameEn : item.species.name;
        metaHtml = `<span class="m3d-chest-gift-meta">${en ? 'Pet' : 'Mascota'}</span>`;
        badgeText = item.isDuplicate ? `+${item.bonusCoins} ✦` : en ? 'New pet!' : '¡Nueva mascota!';
      } else if (item.rewardType === 'accessory' && item.accessory) {
        thumbHtml = renderAccessoryPreviewSvg(item.accessory.id, 62, {
          speciesId: activeSpeciesId || 'llamita',
          equipped: activeEquipped,
        });
        nameText = en ? item.accessory.nameEn : item.accessory.name;
        metaHtml = `<span class="m3d-chest-gift-meta">${en ? 'Accessory' : 'Accesorio'}</span>`;
        badgeText = item.isDuplicate ? `+${item.bonusCoins} ✦` : en ? 'New item!' : '¡Nuevo!';
        if (!item.isDuplicate) {
          equipBtn = `<button type="button" class="m3d-chest-equip-btn" data-chest-equip="${escapeHtml(item.accessory.id)}" data-chest-cat="${escapeHtml(item.accessory.category)}">${en ? 'Equip' : 'Equipar'}</button>`;
        }
      } else if (item.rewardType === 'animation' && item.animation) {
        const triggerMeta = ANIMATION_TRIGGER_META[item.animation.trigger] || ANIMATION_TRIGGER_META.pet;
        thumbHtml = renderAnimationPreviewSvg(item.animation.id, 62);
        nameText = en ? item.animation.nameEn : item.animation.name;
        metaHtml = `<span class="m3d-chest-gift-meta">${escapeHtml(en ? triggerMeta.labelEn : triggerMeta.label)}</span>`;
        badgeText = item.isDuplicate ? `+${item.bonusCoins} ✦` : en ? 'New anim!' : '¡Animación!';
        if (!item.isDuplicate) {
          equipBtn = `<button type="button" class="m3d-chest-equip-btn is-anim" data-chest-equip-anim="${escapeHtml(item.animation.id)}">${en ? 'Equip' : 'Equipar'}</button>`;
        }
      } else {
        thumbHtml = `<div class="m3d-chest-coin-icon" aria-hidden="true">✦</div>`;
        nameText = `+${item.bonusCoins} ${en ? 'coins' : 'monedas'}`;
        metaHtml = `<span class="m3d-chest-gift-meta">${en ? 'Coin pouch' : 'Bolsa de monedas'}</span>`;
        badgeText = item.isDuplicate ? (en ? 'Extra' : 'Extra') : en ? 'Bonus!' : '¡Bono!';
      }

      return `
        <div class="m3d-chest-gift-card ${kindClass} is-rarity-${itemRar.id}" style="--rar-color:${itemRar.color}; --rar-glow:${itemRar.glow}; --rar-border:${itemRar.border}; --stagger:${idx * 110}ms;">
          <span class="m3d-rarity-tag" style="color:${itemRar.color}; background:${itemRar.bg}; border-color:${itemRar.border}; font-size:9px; padding:1px 6px;">
            ${escapeHtml(en ? itemRar.labelEn : itemRar.label)}
          </span>
          <div class="m3d-chest-gift-thumb">${thumbHtml}</div>
          <strong class="m3d-chest-gift-name">${escapeHtml(nameText)}</strong>
          ${metaHtml}
          <span class="m3d-chest-gift-badge ${item.isDuplicate ? 'is-dup' : ''}">${escapeHtml(badgeText)}</span>
          ${equipBtn}
        </div>
      `;
    })
    .join('');
}

function bindChestRewardActions(gridEl, { onEquipAccessory, onEquipAnimation, en } = {}) {
  if (!gridEl) return;
  for (const eqBtn of gridEl.querySelectorAll('[data-chest-equip]')) {
    eqBtn.addEventListener('click', () => {
      onEquipAccessory?.(eqBtn.dataset.chestCat, eqBtn.dataset.chestEquip);
      eqBtn.textContent = en ? 'Equipped' : 'Equipado';
      eqBtn.disabled = true;
    });
  }
  for (const animBtn of gridEl.querySelectorAll('[data-chest-equip-anim]')) {
    animBtn.addEventListener('click', () => {
      const res = onEquipAnimation?.(animBtn.dataset.chestEquipAnim);
      if (res && res.ok === false && res.reason === 'slots_full') {
        animBtn.textContent = en ? '3/3 full' : '3/3 lleno';
        animBtn.classList.add('is-full');
        animBtn.disabled = true;
        return;
      }
      if (res && res.ok === false) return;
      animBtn.textContent = en ? 'Equipped' : 'Equipada';
      animBtn.disabled = true;
    });
  }
}

function showChestOpeningOverlay({
  chestEntry,
  activeSpeciesId,
  activeEquipped,
  onOpen,
  onEquipAccessory,
  onEquipAnimation,
  onClose,
}) {
  if (!chestEntry) return;
  const existing = document.getElementById('m3d-chest-overlay');
  if (existing) existing.remove();

  const en = isEn();
  const chestDef = getChestDef(chestEntry.chestId) || getChestDef('chest_normal');
  const rar = getRarityMeta(chestDef.rarity);
  const oddsHtml = RARITY_ORDER.filter((r) => (chestDef.odds?.[r] || 0) > 0)
    .map((r) => {
      const m = getRarityMeta(r);
      return `<span class="m3d-chest-odd" style="color:${m.color}; border-color:${m.border}; background:${m.bg};">${escapeHtml(en ? m.labelEn : m.label)} ${chestDef.odds[r]}%</span>`;
    })
    .join('');

  const overlay = document.createElement('div');
  overlay.id = 'm3d-chest-overlay';
  overlay.className = `m3d-chest-overlay is-tier-${chestDef.id}`;
  overlay.innerHTML = `
    <div class="m3d-chest-card is-rarity-${rar.id}" style="--rar-color:${rar.color}; --rar-glow:${rar.glow}; --rar-border:${rar.border};">
      <div class="m3d-chest-stage">
        <div class="m3d-chest-burst-ring" aria-hidden="true"></div>
        <div class="m3d-chest-visual" id="m3d-chest-visual">
          ${renderChestSvg(chestDef.id, { size: 150, idle: true })}
        </div>
      </div>
      <span class="m3d-rarity-tag" style="color:${rar.color}; background:${rar.bg}; border-color:${rar.border};">
        ${escapeHtml(en ? chestDef.nameEn : chestDef.name)} · ${chestDef.giftCount} ${en ? 'gifts' : 'regalos'}
      </span>
      <h3 class="m3d-chest-title" id="m3d-chest-title">${en ? 'Secret Streak Chest!' : '¡Cofre secreto de racha!'}</h3>
      <p class="m3d-chest-desc" id="m3d-chest-desc">${escapeHtml(en ? chestDef.descEn : chestDef.desc)}</p>
      <div class="m3d-chest-odds" id="m3d-chest-odds">${oddsHtml}</div>
      <div class="m3d-chest-rewards-grid" id="m3d-chest-rewards-grid" hidden></div>
      <div class="m3d-chest-actions" id="m3d-chest-actions">
        <button type="button" class="m3d-action-btn" id="m3d-chest-later-btn">${en ? 'Later' : 'Después'}</button>
        <button type="button" class="m3d-action-btn is-primary" id="m3d-chest-open-btn">${en ? 'Open chest!' : '¡Abrir cofre!'}</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);

  let opened = false;
  let opening = false;

  const finishClose = () => {
    overlay.remove();
    onClose?.();
  };

  overlay.querySelector('#m3d-chest-later-btn')?.addEventListener('click', finishClose);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay && (!opening || opened)) finishClose();
  });

  const triggerOpen = () => {
    if (opened || opening) return;
    opening = true;
    const openBtn = overlay.querySelector('#m3d-chest-open-btn');
    const laterBtn = overlay.querySelector('#m3d-chest-later-btn');
    if (openBtn) openBtn.disabled = true;
    if (laterBtn) laterBtn.hidden = true;

    const visual = overlay.querySelector('#m3d-chest-visual');
    visual?.classList.add('is-shaking');

    const result = onOpen?.(chestEntry.uid);
    if (!result || !result.ok) {
      opening = false;
      finishClose();
      return;
    }

    setTimeout(() => {
      opened = true;
      visual?.classList.remove('is-shaking');
      if (visual) {
        visual.innerHTML = renderChestSvg(chestDef.id, { size: 132, open: true });
      }
      overlay.querySelector('.m3d-chest-card')?.classList.add('is-opened');

      const titleEl = overlay.querySelector('#m3d-chest-title');
      const descEl = overlay.querySelector('#m3d-chest-desc');
      const oddsEl = overlay.querySelector('#m3d-chest-odds');
      const gridEl = overlay.querySelector('#m3d-chest-rewards-grid');
      const actionsEl = overlay.querySelector('#m3d-chest-actions');

      if (titleEl) titleEl.textContent = en ? 'Your rewards!' : '¡Tus regalos!';
      if (descEl) {
        descEl.textContent =
          result.totalBonusCoins > 0
            ? en
              ? `Duplicates converted into +${result.totalBonusCoins} coins.`
              : `Repetidos convertidos en +${result.totalBonusCoins} monedas.`
            : en
              ? 'Everything has been added to your collection.'
              : 'Todo se guardó en tu colección.';
      }
      if (oddsEl) oddsEl.hidden = true;

      if (gridEl) {
        gridEl.hidden = false;
        gridEl.innerHTML = renderChestRewardCardsHtml(result.rewards, {
          activeSpeciesId,
          activeEquipped,
          en,
        });
        bindChestRewardActions(gridEl, { onEquipAccessory, onEquipAnimation, en });
      }

      if (actionsEl) {
        actionsEl.innerHTML = `<button type="button" class="m3d-action-btn is-primary" id="m3d-chest-done-btn">${en ? 'Awesome!' : '¡Genial!'}</button>`;
        actionsEl.querySelector('#m3d-chest-done-btn')?.addEventListener('click', finishClose);
      }
    }, 620);
  };

  overlay.querySelector('#m3d-chest-open-btn')?.addEventListener('click', triggerOpen);
  overlay.querySelector('#m3d-chest-visual')?.addEventListener('click', triggerOpen);
}

/**
 * Celebratory 3-chest picker overlay unlocked by gift codes (e.g. COFRE3).
 * Lets the player pick and open 1 of N legendary chests; the others dim/lock.
 */
export function showGiftChestPickerOverlay({
  chestId = 'chest_legendary',
  chestCount = 3,
  activeSpeciesId,
  activeEquipped,
  onPickChest,
  onDeferChest,
  onEquipAccessory,
  onEquipAnimation,
  onClose,
} = {}) {
  const existing = document.getElementById('m3d-gift-chest-overlay');
  if (existing) existing.remove();

  const en = isEn();
  const count = Math.max(2, Math.min(5, Math.floor(Number(chestCount) || 3)));
  const chestDef = getChestDef(chestId) || getChestDef('chest_legendary');
  const rar = getRarityMeta(chestDef.rarity);

  const oddsHtml = RARITY_ORDER.filter((r) => (chestDef.odds?.[r] || 0) > 0)
    .map((r) => {
      const m = getRarityMeta(r);
      return `<span class="m3d-chest-odd" style="color:${m.color}; border-color:${m.border}; background:${m.bg};">${escapeHtml(en ? m.labelEn : m.label)} ${chestDef.odds[r]}%</span>`;
    })
    .join('');

  const slotsHtml = Array.from({ length: count }, (_, idx) => {
    const label = en ? `Chest ${idx + 1}` : `Cofre ${idx + 1}`;
    const pickHint = en ? 'Pick' : 'Elegir';
    return `
      <button
        type="button"
        class="m3d-gift-chest-slot"
        data-gift-chest-idx="${idx}"
        aria-label="${escapeHtml(`${label} · ${en ? chestDef.nameEn : chestDef.name}`)}"
        style="--slot-delay:${idx * 90}ms;"
      >
        <span class="m3d-gift-chest-burst" aria-hidden="true"></span>
        <span class="m3d-gift-chest-pedestal" aria-hidden="true"></span>
        <span class="m3d-gift-chest-visual">
          ${renderChestSvg(chestDef.id, { size: 108, idle: true })}
        </span>
        <span class="m3d-gift-chest-slot-label">${escapeHtml(label)}</span>
        <span class="m3d-gift-chest-slot-cta">${escapeHtml(pickHint)}</span>
      </button>
    `;
  }).join('');

  const overlay = document.createElement('div');
  overlay.id = 'm3d-gift-chest-overlay';
  overlay.className = `m3d-chest-overlay m3d-gift-chest-overlay is-tier-${chestDef.id}`;
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-labelledby', 'm3d-gift-chest-title');
  overlay.innerHTML = `
    <div class="m3d-chest-card m3d-gift-chest-card is-rarity-${rar.id}" style="--rar-color:${rar.color}; --rar-glow:${rar.glow}; --rar-border:${rar.border};">
      <span class="m3d-rarity-tag" style="color:${rar.color}; background:${rar.bg}; border-color:${rar.border};">
        ${escapeHtml(en ? chestDef.nameEn : chestDef.name)} · ${chestDef.giftCount} ${en ? 'gifts' : 'regalos'}
      </span>
      <h3 class="m3d-chest-title" id="m3d-gift-chest-title">
        ${en ? `Pick 1 of ${count} legendary chests!` : `¡Elige 1 de ${count} cofres legendarios!`}
      </h3>
      <p class="m3d-chest-desc" id="m3d-gift-chest-desc">
        ${en ? 'Tap one chest to reveal its legendary rewards. The other two will disappear.' : 'Toca uno de los cofres para abrirlo y descubrir sus recompensas. Solo puedes elegir uno.'}
      </p>
      <div class="m3d-chest-odds" id="m3d-gift-chest-odds">${oddsHtml}</div>
      <div class="m3d-gift-chest-grid" id="m3d-gift-chest-grid">${slotsHtml}</div>
      <div class="m3d-chest-rewards-grid" id="m3d-gift-chest-rewards" hidden></div>
      <div class="m3d-chest-actions" id="m3d-gift-chest-actions">
        <button type="button" class="m3d-action-btn" id="m3d-gift-chest-later-btn">${en ? 'Save for later' : 'Guardar para después'}</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);

  let opened = false;
  let opening = false;
  let deferred = false;
  let timerId = null;

  const cleanup = () => {
    if (timerId != null) {
      clearTimeout(timerId);
      timerId = null;
    }
    document.removeEventListener('keydown', onKeyDown);
    overlay.remove();
  };

  const finishClose = ({ shouldDefer = false } = {}) => {
    if (shouldDefer && !opened && !opening && !deferred) {
      deferred = true;
      onDeferChest?.();
    }
    cleanup();
    onClose?.({ opened, deferred });
  };

  const onKeyDown = (e) => {
    if (e.key === 'Escape' && (!opening || opened)) {
      finishClose({ shouldDefer: !opened });
    }
  };
  document.addEventListener('keydown', onKeyDown);

  overlay.querySelector('#m3d-gift-chest-later-btn')?.addEventListener('click', () => {
    finishClose({ shouldDefer: true });
  });
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay && (!opening || opened)) {
      finishClose({ shouldDefer: !opened });
    }
  });

  const spawnSparkles = (slotEl) => {
    if (!slotEl || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const colors = ['#fde047', '#f59e0b', '#fef08a', '#f472b6', '#c084fc', '#67e8f9'];
    const total = 14;
    for (let i = 0; i < total; i++) {
      const spark = document.createElement('span');
      spark.className = 'm3d-gift-chest-sparkle';
      spark.setAttribute('aria-hidden', 'true');
      const angle = (Math.PI * 2 * i) / total + (Math.random() - 0.5) * 0.25;
      const dist = 58 + Math.random() * 52;
      spark.style.setProperty('--tx', `${Math.round(Math.cos(angle) * dist)}px`);
      spark.style.setProperty('--ty', `${Math.round(Math.sin(angle) * dist) - 18}px`);
      spark.style.setProperty('--spark-color', colors[i % colors.length]);
      spark.style.setProperty('--spark-size', `${5 + Math.round(Math.random() * 5)}px`);
      slotEl.appendChild(spark);
      setTimeout(() => spark.remove(), 820);
    }
  };

  const slotButtons = Array.from(overlay.querySelectorAll('[data-gift-chest-idx]'));
  for (const btn of slotButtons) {
    btn.addEventListener('click', () => {
      if (opened || opening) return;
      opening = true;

      const pickedIdx = Number(btn.dataset.giftChestIdx);
      const laterBtn = overlay.querySelector('#m3d-gift-chest-later-btn');
      if (laterBtn) laterBtn.hidden = true;

      slotButtons.forEach((slot) => {
        slot.disabled = true;
        if (slot === btn) {
          slot.classList.add('is-chosen', 'is-shaking');
          const cta = slot.querySelector('.m3d-gift-chest-slot-cta');
          if (cta) cta.textContent = en ? 'Opening...' : 'Abriendo...';
        } else {
          slot.classList.add('is-unpicked');
          const cta = slot.querySelector('.m3d-gift-chest-slot-cta');
          if (cta) cta.textContent = en ? 'Not picked' : 'No elegido';
        }
      });

      const result = onPickChest?.(pickedIdx);
      if (!result || !result.ok) {
        opening = false;
        finishClose({ shouldDefer: false });
        return;
      }

      timerId = setTimeout(() => {
        timerId = null;
        opened = true;
        btn.classList.remove('is-shaking');
        btn.classList.add('is-opened');
        overlay.querySelector('.m3d-gift-chest-card')?.classList.add('is-opened');

        const visual = btn.querySelector('.m3d-gift-chest-visual');
        if (visual) {
          visual.innerHTML = renderChestSvg(chestDef.id, { size: 112, open: true });
        }
        const cta = btn.querySelector('.m3d-gift-chest-slot-cta');
        if (cta) cta.textContent = en ? 'Opened!' : '¡Abierto!';
        spawnSparkles(btn);

        const titleEl = overlay.querySelector('#m3d-gift-chest-title');
        const descEl = overlay.querySelector('#m3d-gift-chest-desc');
        const oddsEl = overlay.querySelector('#m3d-gift-chest-odds');
        const rewardsEl = overlay.querySelector('#m3d-gift-chest-rewards');
        const actionsEl = overlay.querySelector('#m3d-gift-chest-actions');

        if (titleEl) {
          titleEl.textContent = en ? 'Your legendary rewards!' : '¡Tus regalos legendarios!';
        }
        if (descEl) {
          descEl.textContent =
            result.totalBonusCoins > 0
              ? en
                ? `Duplicates converted into +${result.totalBonusCoins} coins.`
                : `Repetidos convertidos en +${result.totalBonusCoins} monedas.`
              : en
                ? 'Everything has been added to your collection.'
                : 'Todo se guardó en tu colección.';
        }
        if (oddsEl) oddsEl.hidden = true;

        if (rewardsEl) {
          rewardsEl.hidden = false;
          rewardsEl.innerHTML = renderChestRewardCardsHtml(result.rewards, {
            activeSpeciesId,
            activeEquipped,
            en,
          });
          bindChestRewardActions(rewardsEl, { onEquipAccessory, onEquipAnimation, en });
        }

        if (actionsEl) {
          actionsEl.innerHTML = `<button type="button" class="m3d-action-btn is-primary" id="m3d-gift-chest-done-btn">${en ? 'Awesome!' : '¡Genial!'}</button>`;
          actionsEl.querySelector('#m3d-gift-chest-done-btn')?.addEventListener('click', () => {
            finishClose({ shouldDefer: false });
          });
        }
      }, 680);
    });
  }
}

function openPetCatalogOverlay({ state, mode = 'owned', onSelectPet }) {
  const existing = document.getElementById('m3d-pet-catalog-overlay');
  if (existing) existing.remove();

  const en = isEn();
  let rarityFilter = 'all';

  const overlay = document.createElement('div');
  overlay.id = 'm3d-pet-catalog-overlay';
  overlay.className = 'm3d-pet-catalog-overlay';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  document.body.appendChild(overlay);

  const ownedBySpecies = new Map(state.pets.map((p) => [p.speciesId, p]));
  const regularSpecies = PET_SPECIES.filter((sp) => !sp.passOnly);
  const passSpecies = CHRISTMAS_PASS_PETS;
  const ownedRegularCount = regularSpecies.filter((sp) => ownedBySpecies.has(sp.id)).length;
  const ownedPassCount = passSpecies.filter((sp) => ownedBySpecies.has(sp.id)).length;

  const renderCatalogCard = ({ sp, owned, inPassBox = false }) => {
    const spRar = getRarityMeta(sp.rarity);
    const isActive = owned && owned.uid === state.activePetUid;
    const locked = !owned;
    const displayName = owned ? owned.nickname : inPassBox ? (en ? sp.nameEn : sp.name) : '???';
    const titleText = locked
      ? inPassBox
        ? en
          ? `${sp.nameEn} · Exclusive to Christmas Pass`
          : `${sp.name} · Exclusiva del Pase de Navidad`
        : en
          ? 'Not unlocked yet'
          : 'Aún sin desbloquear'
      : en
        ? sp.descEn
        : sp.desc;
    return `
      <button
        type="button"
        class="m3d-pet-card is-catalog-card is-rarity-${spRar.id} ${inPassBox ? 'is-pass-pet-card' : ''} ${isActive ? 'is-active' : ''} ${locked ? 'is-locked' : ''}"
        style="--rar-color:${spRar.color}; --rar-glow:${spRar.glow};"
        data-catalog-select="${owned ? escapeHtml(owned.uid) : ''}"
        ${locked ? 'disabled' : ''}
        title="${escapeHtml(titleText)}"
      >
        ${
          isActive
            ? `<span class="m3d-card-active-badge">${en ? 'Active' : 'Activa'}</span>`
            : inPassBox
              ? `<span class="m3d-card-pass-badge">${SVG_SNOWFLAKE}<span>${en ? 'Pass' : 'Pase'}</span></span>`
              : ''
        }
        ${locked ? `<span class="m3d-card-lock-dot" aria-hidden="true">🔒</span>` : ''}
        ${renderPetSvg(sp.id, {
          size: 68,
          mood: locked ? 'off' : isActive ? computePetMood(state) : 'happy',
          equipped: isActive ? state.equippedAccessories : {},
          static: true,
        })}
        <span class="m3d-pet-card-name">${escapeHtml(displayName)}</span>
        <span class="m3d-rarity-tag" style="color:${spRar.color}; background:${spRar.bg}; border-color:${spRar.border}; font-size:9px; padding:1px 6px;">
          ${escapeHtml(en ? spRar.labelEn : spRar.label)}
        </span>
      </button>
    `;
  };

  const renderOverlay = () => {
    const passExpired = isChristmasPassExpired();
    const visiblePassSpecies = passExpired
      ? passSpecies.filter((sp) => ownedBySpecies.has(sp.id))
      : passSpecies;

    const filterDefs = [
      { id: 'all', label: en ? 'All' : 'Todas', color: '#fde68a' },
      ...RARITY_ORDER.map((r) => {
        const meta = getRarityMeta(r);
        return { id: r, label: en ? meta.labelEn : meta.label, color: meta.color };
      }),
    ];
    if (mode === 'all' && visiblePassSpecies.length > 0) {
      filterDefs.push({ id: 'pass', label: en ? 'Pass' : 'Pase', color: '#7dd3fc', isPass: true });
    }

    const filterPillsHtml = filterDefs
      .map(
        (f) => `
          <button
            type="button"
            class="m3d-cat-btn ${f.isPass ? 'is-pass-filter' : ''} ${rarityFilter === f.id ? 'is-active' : ''}"
            data-cat-rarity="${escapeHtml(f.id)}"
            style="${rarityFilter === f.id ? `border-color:${f.color}; color:#fff;` : ''}"
          >
            ${f.isPass ? SVG_SNOWFLAKE : ''}${escapeHtml(f.label)}
          </button>
        `
      )
      .join('');

    const showRegularGrid = mode === 'owned' || rarityFilter !== 'pass';
    const showPassBox =
      mode === 'all' && visiblePassSpecies.length > 0 && (rarityFilter === 'all' || rarityFilter === 'pass');

    const list = !showRegularGrid
      ? []
      : mode === 'owned'
        ? state.pets
            .map((owned) => {
              const sp = PET_SPECIES.find((s) => s.id === owned.speciesId) || PET_SPECIES[0];
              return { sp, owned };
            })
            .filter((item) => rarityFilter === 'all' || item.sp.rarity === rarityFilter)
        : regularSpecies
            .filter((sp) => rarityFilter === 'all' || sp.rarity === rarityFilter)
            .map((sp) => ({
              sp,
              owned: ownedBySpecies.get(sp.id) || null,
            }));

    const cardsHtml = list.length
      ? list.map((item) => renderCatalogCard({ ...item, inPassBox: false })).join('')
      : `<div class="m3d-catalog-empty">${en ? 'No pets in this rarity yet.' : 'Aún no tienes mascotas de esta rareza.'}</div>`;

    const passBoxHtml = showPassBox
      ? `
        <section class="m3d-catalog-pass-box" aria-label="${en ? 'Christmas Pass Pets' : 'Mascotas del Pase de Navidad'}">
          <div class="m3d-catalog-pass-head">
            <div class="m3d-catalog-pass-title">
              <span class="m3d-catalog-pass-ico">${SVG_SNOWFLAKE}</span>
              <div>
                <strong>${en ? 'Christmas Pass Pets' : 'Mascotas del Pase'}</strong>
                <small>${en ? 'Pass exclusives · Not from eggs' : 'Exclusivas del pase · No salen en huevos'}</small>
              </div>
            </div>
            <span class="m3d-catalog-pass-count">${ownedPassCount} / ${visiblePassSpecies.length}</span>
          </div>
          <div class="m3d-pets-grid m3d-catalog-pass-grid">
            ${visiblePassSpecies
              .map((sp) => renderCatalogCard({ sp, owned: ownedBySpecies.get(sp.id) || null, inPassBox: true }))
              .join('')}
          </div>
        </section>
      `
      : '';

    overlay.innerHTML = `
      <div class="m3d-catalog-card">
        <div class="m3d-catalog-head">
          <div>
            <h3 class="m3d-streak-title">
              ${
                mode === 'owned'
                  ? en ? 'My Pets' : 'Mis mascotas'
                  : en ? 'Pet Catalog' : 'Catálogo de mascotas'
              }
            </h3>
            <span class="m3d-section-sub">
              ${
                mode === 'owned'
                  ? `${state.pets.length} ${en ? 'unlocked' : 'desbloqueadas'}`
                  : `${ownedRegularCount} / ${regularSpecies.length} ${en ? 'unlocked' : 'desbloqueadas'}${
                      visiblePassSpecies.length > 0 ? ` · ${ownedPassCount}/${visiblePassSpecies.length} ${en ? 'pass' : 'pase'}` : ''
                    }`
              }
            </span>
          </div>
          <button type="button" class="m3d-streak-close" id="m3d-catalog-close-btn" aria-label="${en ? 'Close' : 'Cerrar'}">&times;</button>
        </div>
        <div class="m3d-catalog-filters">${filterPillsHtml}</div>
        <div class="m3d-catalog-scroll">
          ${showRegularGrid ? `<div class="m3d-pets-grid">${cardsHtml}</div>` : ''}
          ${passBoxHtml}
        </div>
      </div>
    `;

    overlay.querySelector('#m3d-catalog-close-btn')?.addEventListener('click', () => overlay.remove());
    for (const pill of overlay.querySelectorAll('[data-cat-rarity]')) {
      pill.addEventListener('click', () => {
        rarityFilter = pill.dataset.catRarity || 'all';
        renderOverlay();
      });
    }
    for (const card of overlay.querySelectorAll('[data-catalog-select]')) {
      card.addEventListener('click', () => {
        const uid = card.dataset.catalogSelect;
        if (!uid) return;
        onSelectPet?.(uid);
        overlay.remove();
      });
    }
  };

  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) overlay.remove();
  });

  renderOverlay();
}

export function initStreakHub({ triggerBtn, onToast } = {}) {
  const toast = (msg, isError = false) => {
    if (typeof onToast === 'function') onToast(msg, isError);
  };

  let activeTab = 'pet'; // 'pet' (Atuendo) | 'streak' | 'eggs' | 'shop' | 'pass'
  let activeShopCat = 'hat';
  let activeShopAnimState = 'idle'; // 'idle' | 'drag' | 'pet' | 'streak_lost'
  let activeWardrobePane = 'clothes'; // 'clothes' | 'pets' | 'settings'
  let activeWardrobeCat = 'hat';
  let activeWardrobeAnimState = 'idle'; // 'idle' | 'drag' | 'pet' | 'streak_lost'
  let activePassCat = 'all'; // 'all' | 'hat' | 'glasses' | 'color' | 'effect'
  let activePassSeason = 'christmas'; // 'christmas' | 'january'
  // Temporary preview-only overrides while inside the Shop tab (never persisted!)
  let shopPreviewEquipped = {};
  let shopPreviewAnimId = null;
  let shopProfilePreview = { banner: null, avatar: null };
  let profilePurchaseBusy = false;
  // Temporary preview-only overrides on the selected Christmas Pass pet or adaptive gift preview inside the Pass tab (never persisted!)
  let passPreviewSpeciesId = CHRISTMAS_PASS_PETS[0]?.id || 'reno_vertex';
  let passPreviewEquipped = {};
  let passPreviewAnimId = null;
  let passPreviewItem = null; // null | { type: 'banner'|'avatar'|'slot'|'coins', id?: string }
  let petReactionCursor = 0;
  let timerId = 0;
  let isSelfSaving = false;
  let coinAnimRaf = 0;
  let displayedCoinsValue = null;
  let coinFlightInProgress = false;
  let lastPassPhase = getChristmasPassCountdown().phase;

  const ALL_PET_ANIM_CLASSES = PET_ANIMATIONS.map((a) => a.cssClass).filter(Boolean);
  const getAnimTriggerLabel = (trigger, en) => {
    const meta = ANIMATION_TRIGGER_META[trigger];
    if (!meta) return '';
    return en ? meta.labelEn : meta.label;
  };
  const getStageIdleAnimClasses = (previewAnimId = null) => {
    if (previewAnimId) {
      const def = getPetAnimationDef(previewAnimId);
      if (def?.trigger === 'idle' && def.cssClass) return [def.cssClass];
    }
    return getEquippedAnimationsByTrigger(state, 'idle')
      .map((a) => a.cssClass)
      .filter(Boolean);
  };
  const applyStageIdleClasses = (stageEl, previewAnimId = null) => {
    const figEl = stageEl?.querySelector?.('.m3d-stage-pet-figure');
    if (!figEl) return;
    const idleClasses = new Set(getStageIdleAnimClasses(previewAnimId));
    for (const def of PET_ANIMATIONS) {
      if (def.trigger !== 'idle' || !def.cssClass) continue;
      figEl.classList.toggle(def.cssClass, idleClasses.has(def.cssClass));
    }
  };
  const playOneShotPetAnimation = (stageEl, animDef, { burst = true } = {}) => {
    if (!stageEl || !animDef) return;
    const figEl = stageEl.querySelector('.m3d-stage-pet-figure');
    const burstLayer = stageEl.querySelector('.m3d-pet-burst-layer');
    const pedestal = stageEl.querySelector('.m3d-stage-pedestal');
    if (figEl) {
      const savedIdle = PET_ANIMATIONS
        .filter((d) => d.trigger === 'idle' && d.cssClass && figEl.classList.contains(d.cssClass))
        .map((d) => d.cssClass);

      if (animDef.trigger === 'idle') {
        for (const def of PET_ANIMATIONS) {
          if (def.cssClass) figEl.classList.remove(def.cssClass);
        }
        delete figEl.dataset.playingAnim;
        void figEl.offsetWidth;
        if (animDef.cssClass) figEl.classList.add(animDef.cssClass);
      } else {
        for (const cls of ALL_PET_ANIM_CLASSES) {
          figEl.classList.remove(cls);
        }
        void figEl.offsetWidth;
        if (animDef.cssClass) {
          const durationMs = getAnimDurationMs(animDef);
          const token = `${animDef.cssClass}_${Date.now()}`;
          figEl.classList.add(animDef.cssClass);
          figEl.dataset.playingAnim = token;
          if (pedestal && (animDef.trigger === 'pet' || animDef.trigger === 'streak_lost')) {
            pedestal.classList.remove('is-anim-pulse');
            void pedestal.offsetWidth;
            pedestal.classList.add('is-anim-pulse');
          }
          setTimeout(() => {
            if (figEl.dataset.playingAnim === token) {
              figEl.classList.remove(animDef.cssClass);
              delete figEl.dataset.playingAnim;
              pedestal?.classList.remove('is-anim-pulse');
              // Restore equipped idle animation smoothly after one-shot finishes
              const activePreview =
                stageEl.id === 'm3d-shop-stage'
                  ? shopPreviewAnimId
                  : stageEl.id === 'm3d-pass-stage'
                    ? passPreviewAnimId
                    : null;
              const restoreClasses = getStageIdleAnimClasses(activePreview);
              const classesToRestore = restoreClasses.length ? restoreClasses : savedIdle;
              for (const cls of classesToRestore) {
                figEl.classList.add(cls);
              }
            }
          }, durationMs);
        }
      }
    }
    if (burst && burstLayer) {
      spawnAnimationFxBurst(burstLayer, animDef, { compact: false });
      if (Array.isArray(animDef.popSymbols) && animDef.popSymbols.length) {
        const count = Math.min(3, animDef.popSymbols.length);
        for (let i = 0; i < count; i++) {
          const sym = animDef.popSymbols[i];
          setTimeout(() => spawnHeartPop(burstLayer, sym, i > 0), 60 + i * 95);
        }
      }
    }
  };

  const hasShopPreview = () => Object.keys(shopPreviewEquipped).length > 0 || Boolean(shopPreviewAnimId);
  const clearShopPreview = () => {
    shopPreviewEquipped = {};
    shopPreviewAnimId = null;
  };
  const hasShopProfilePreview = () => Boolean(shopProfilePreview.banner || shopProfilePreview.avatar);
  const clearShopProfilePreview = () => {
    shopProfilePreview = { banner: null, avatar: null };
  };
  const getShopDisplayedEquipped = () => ({
    ...state.equippedAccessories,
    ...shopPreviewEquipped,
  });
  const toggleShopPreview = (accDef) => {
    if (!accDef || !['hat', 'glasses', 'color', 'effect'].includes(accDef.category)) return;
    if (shopPreviewEquipped[accDef.category] === accDef.id) {
      delete shopPreviewEquipped[accDef.category];
    } else {
      shopPreviewEquipped[accDef.category] = accDef.id;
    }
  };
  const toggleShopAnimPreview = (animDef) => {
    if (!animDef) return false;
    if (shopPreviewAnimId === animDef.id) {
      shopPreviewAnimId = null;
      return false;
    }
    shopPreviewAnimId = animDef.id;
    return true;
  };

  const hasPassPreview = () =>
    Object.keys(passPreviewEquipped).length > 0 || Boolean(passPreviewItem) || Boolean(passPreviewAnimId);
  const isPassCustomPreview = () =>
    Boolean(passPreviewItem) || (activePassCat === 'profile' && Object.keys(passPreviewEquipped).length === 0 && !passPreviewAnimId);
  const clearPassPreview = () => {
    passPreviewEquipped = {};
    passPreviewAnimId = null;
    passPreviewItem = null;
  };
  const selectPassPetSpecies = (speciesId) => {
    if (!CHRISTMAS_PASS_PETS.some((p) => p.id === speciesId)) return;
    passPreviewSpeciesId = speciesId;
    passPreviewItem = null;
  };
  const togglePassPreview = (accDef) => {
    if (!accDef || !['hat', 'glasses', 'color', 'effect'].includes(accDef.category)) return;
    passPreviewItem = null;
    if (passPreviewEquipped[accDef.category] === accDef.id) {
      delete passPreviewEquipped[accDef.category];
    } else {
      passPreviewEquipped[accDef.category] = accDef.id;
    }
  };
  const togglePassAnimPreview = (animDef) => {
    if (!animDef) return false;
    passPreviewItem = null;
    if (passPreviewAnimId === animDef.id) {
      passPreviewAnimId = null;
      return false;
    }
    passPreviewAnimId = animDef.id;
    return true;
  };
  const togglePassGiftPreview = (giftKey) => {
    if (!giftKey) return;
    let type = giftKey;
    let id = null;
    if (giftKey.includes(':')) {
      const idx = giftKey.indexOf(':');
      type = giftKey.slice(0, idx);
      id = giftKey.slice(idx + 1);
    }
    if (type === 'pet' && id) {
      selectPassPetSpecies(id);
      return;
    }
    if (passPreviewItem && passPreviewItem.type === type && (passPreviewItem.id || null) === (id || null)) {
      passPreviewItem = null;
    } else {
      passPreviewEquipped = {};
      passPreviewItem = id ? { type, id } : { type };
    }
  };
  const getPassGiftKey = (item) => {
    if (!item) return '';
    return item.id ? `${item.type}:${item.id}` : item.type;
  };
  const renderPassCoinsCrestSvg = (size = 86) => `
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

  void initStreakVaultSync();
  let state = loadStreakState();
  const initialEval = evaluateDailyStatus(state);
  state = saveStreakState(initialEval.state, {
    skipBackup: initialEval.status !== 'streak_lost' && initialEval.status !== 'heart_saved',
  });
  displayedCoinsValue = state.coins;

  // Build persistent modal shell ONCE so switching pets/tabs/items never replays m3dModalEnter or flickers!
  const modal = document.createElement('div');
  modal.id = 'modal-streak-hub';
  modal.className = 'm3d-streak-modal';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-label', isEn() ? 'Streak and Pets' : 'Racha y Mascotas');
  modal.hidden = true;
  modal.innerHTML = `
    <div class="m3d-streak-card">
      <div class="m3d-streak-head">
        <div class="m3d-streak-head-left">
          <div class="m3d-cin-menu-wrap" id="m3d-cin-menu-wrap">
            <button type="button" class="m3d-streak-menu-btn" id="m3d-cin-menu-btn" aria-haspopup="true" aria-expanded="false" aria-controls="m3d-cin-menu-popover" title="${isEn() ? 'Test animations' : 'Probar animaciones'}" aria-label="${isEn() ? 'Test animations' : 'Probar animaciones'}">
              <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
                <line x1="3.5" y1="5.5" x2="16.5" y2="5.5" />
                <line x1="3.5" y1="10" x2="16.5" y2="10" />
                <line x1="3.5" y1="14.5" x2="16.5" y2="14.5" />
              </svg>
            </button>
            <div class="m3d-cin-menu-popover" id="m3d-cin-menu-popover" role="menu" hidden>
              <div class="m3d-cin-menu-title" id="m3d-cin-menu-title"></div>
              <button type="button" class="m3d-cin-menu-item" role="menuitem" data-preview-cin="day5">
                <span class="m3d-cin-menu-ico" aria-hidden="true">🔥</span>
                <span class="m3d-cin-menu-text">
                  <strong data-cin-label="day5"></strong>
                  <small data-cin-sub="day5"></small>
                </span>
              </button>
              <button type="button" class="m3d-cin-menu-item" role="menuitem" data-preview-cin="day10">
                <span class="m3d-cin-menu-ico" aria-hidden="true">💛</span>
                <span class="m3d-cin-menu-text">
                  <strong data-cin-label="day10"></strong>
                  <small data-cin-sub="day10"></small>
                </span>
              </button>
              <button type="button" class="m3d-cin-menu-item" role="menuitem" data-preview-cin="day15">
                <span class="m3d-cin-menu-ico" aria-hidden="true">🎉</span>
                <span class="m3d-cin-menu-text">
                  <strong data-cin-label="day15"></strong>
                  <small data-cin-sub="day15"></small>
                </span>
              </button>
              <button type="button" class="m3d-cin-menu-item" role="menuitem" data-preview-cin="day20_repair">
                <span class="m3d-cin-menu-ico" aria-hidden="true">💔</span>
                <span class="m3d-cin-menu-text">
                  <strong data-cin-label="day20_repair"></strong>
                  <small data-cin-sub="day20_repair"></small>
                </span>
              </button>
              <button type="button" class="m3d-cin-menu-item" role="menuitem" data-preview-cin="day20_intact">
                <span class="m3d-cin-menu-ico" aria-hidden="true">❤️</span>
                <span class="m3d-cin-menu-text">
                  <strong data-cin-label="day20_intact"></strong>
                  <small data-cin-sub="day20_intact"></small>
                </span>
              </button>
              <div class="m3d-cin-menu-sep" aria-hidden="true"></div>
              <button type="button" class="m3d-cin-menu-item is-toggle" id="m3d-cin-as-made-toggle" role="menuitemcheckbox" aria-checked="false">
                <span class="m3d-cin-menu-ico" aria-hidden="true">✨</span>
                <span class="m3d-cin-menu-text">
                  <strong data-cin-label="as_made"></strong>
                  <small data-cin-sub="as_made"></small>
                </span>
                <span class="m3d-cin-toggle-pill" id="m3d-cin-as-made-pill" aria-hidden="true">OFF</span>
              </button>
              <button type="button" class="m3d-cin-menu-item" role="menuitem" data-preview-cin="hearts_pop">
                <span class="m3d-cin-menu-ico" aria-hidden="true">💖</span>
                <span class="m3d-cin-menu-text">
                  <strong data-cin-label="hearts_pop"></strong>
                  <small data-cin-sub="hearts_pop"></small>
                </span>
              </button>
            </div>
          </div>
          <h2 class="m3d-streak-title" id="m3d-streak-modal-title"></h2>
        </div>
        <div class="m3d-streak-stats-row">
          <button type="button" class="m3d-profile-chip-btn" id="m3d-profile-btn" aria-label="${isEn() ? 'Profiles' : 'Perfiles'}"></button>
          <span class="m3d-stat-chip is-streak" id="m3d-chip-streak"></span>
          <span class="m3d-stat-chip is-coins" id="m3d-chip-coins"></span>
          <button type="button" class="m3d-streak-close" id="m3d-streak-close-btn" aria-label="Cerrar">&times;</button>
        </div>
      </div>
      <nav class="m3d-streak-tabs" role="tablist">
        <button type="button" class="m3d-streak-tab" data-tab="pet"></button>
        <button type="button" class="m3d-streak-tab" data-tab="streak"></button>
        <button type="button" class="m3d-streak-tab" data-tab="eggs"></button>
        <button type="button" class="m3d-streak-tab" data-tab="shop"></button>
        <button type="button" class="m3d-streak-tab is-pass-tab" data-tab="pass"></button>
        <div class="m3d-pass-inline-subtabs" id="m3d-pass-inline-subtabs" role="tablist" hidden>
          <span class="m3d-pass-subtabs-sep" aria-hidden="true"></span>
          <button type="button" class="m3d-streak-tab is-pass-subtab is-xmas" role="tab" data-pass-season-top="christmas"></button>
          <button type="button" class="m3d-streak-tab is-pass-subtab is-jan" role="tab" data-pass-season-top="january"></button>
        </div>
      </nav>
      <div class="m3d-streak-body" id="m3d-streak-body"></div>
    </div>
  `;
  document.body.appendChild(modal);

  const titleEl = modal.querySelector('#m3d-streak-modal-title');
  const cinMenuWrapEl = modal.querySelector('#m3d-cin-menu-wrap');
  const cinMenuBtnEl = modal.querySelector('#m3d-cin-menu-btn');
  const cinMenuPopoverEl = modal.querySelector('#m3d-cin-menu-popover');
  const profileBtnEl = modal.querySelector('#m3d-profile-btn');
  const streakChipEl = modal.querySelector('#m3d-chip-streak');
  const coinsChipEl = modal.querySelector('#m3d-chip-coins');
  const closeBtnEl = modal.querySelector('#m3d-streak-close-btn');
  const bodyEl = modal.querySelector('#m3d-streak-body');
  const tabsBarEl = modal.querySelector('.m3d-streak-tabs');
  const tabBtns = Array.from(modal.querySelectorAll('[data-tab]'));
  const passSubtabsWrapEl = modal.querySelector('#m3d-pass-inline-subtabs');
  const passSubtabBtns = Array.from(modal.querySelectorAll('[data-pass-season-top]'));

  if (tabsBarEl) {
    tabsBarEl.addEventListener(
      'wheel',
      (e) => {
        if (tabsBarEl.scrollWidth <= tabsBarEl.clientWidth) return;
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
          e.preventDefault();
          tabsBarEl.scrollLeft += e.deltaY;
        }
      },
      { passive: false }
    );
  }

  const canClaimNow = () => evaluateDailyStatus(state).status !== 'claimed';
  const canClaimPassNow = () => isChristmasPassUnlocked() && !state.christmasPassClaimed;

  const animateCoinRoll = (fromVal, toVal, durationMs = 460) => {
    if (!coinsChipEl) return;
    if (coinAnimRaf) {
      cancelAnimationFrame(coinAnimRaf);
      coinAnimRaf = 0;
    }
    const startVal = Number.isFinite(fromVal) ? Math.round(fromVal) : Math.round(toVal);
    const endVal = Math.round(toVal);
    if (startVal === endVal || isReducedMotion() || typeof requestAnimationFrame !== 'function') {
      displayedCoinsValue = endVal;
      coinsChipEl.textContent = `✦ ${endVal}`;
      return;
    }
    const startTime = performance.now();
    const tick = (now) => {
      const t = Math.max(0, Math.min(1, (now - startTime) / durationMs));
      const e = 1 - Math.pow(1 - t, 3);
      const cur = Math.round(startVal + (endVal - startVal) * e);
      displayedCoinsValue = cur;
      coinsChipEl.textContent = `✦ ${cur}`;
      if (t < 1) {
        coinAnimRaf = requestAnimationFrame(tick);
      } else {
        coinAnimRaf = 0;
        displayedCoinsValue = endVal;
        coinsChipEl.textContent = `✦ ${endVal}`;
      }
    };
    coinAnimRaf = requestAnimationFrame(tick);
  };

  const flyCoinsToCounter = (sourceEl, amount, fromCoins, toCoins) => {
    if (!coinsChipEl || !amount || amount <= 0) return;
    const count = Math.min(8, Math.max(3, Math.ceil(amount / 18)));
    coinFlightInProgress = true;
    // Keep chip showing old value briefly until coins start arriving
    displayedCoinsValue = fromCoins;
    coinsChipEl.textContent = `✦ ${fromCoins}`;
    let arrived = 0;
    launchFlyingTokens(sourceEl, coinsChipEl, {
      count,
      className: 'm3d-fly-coin',
      content: '✦',
      durationMs: 620,
      staggerMs: 60,
      onEachArrive: () => {
        arrived += 1;
        pulseElement(coinsChipEl, 'is-bumped', 320);
        const partial = Math.round(fromCoins + ((toCoins - fromCoins) * arrived) / count);
        animateCoinRoll(displayedCoinsValue, partial, 180);
      },
      onAllDone: () => {
        coinFlightInProgress = false;
        animateCoinRoll(displayedCoinsValue, toCoins, 220);
      },
    });
  };

  const flyItemToTab = (sourceEl, tabName, { html = '', label = '✦', color = '#fde047', delayMs = 0 } = {}) => {
    const tabBtn = tabBtns.find((b) => b.dataset.tab === tabName);
    if (!tabBtn) return;
    const go = () => {
      launchFlyingTokens(sourceEl, tabBtn, {
        count: 1,
        className: 'm3d-fly-item',
        content: html || label,
        color,
        size: 38,
        durationMs: 640,
        onEachArrive: () => {
          pulseElement(tabBtn, 'is-tab-received', 560);
        },
      });
    };
    if (delayMs > 0) setTimeout(go, delayMs);
    else go();
  };

  const playPassClaimAnimation = (
    sourceEl,
    { pets = [], items = [], animations = [], coinsAwarded = 0, fromCoins = state.coins, toCoins = state.coins } = {}
  ) => {
    if (!sourceEl) return;
    if (coinsAwarded > 0) {
      flyCoinsToCounter(sourceEl, coinsAwarded, fromCoins, toCoins);
    }
    // Fly a cheerful cluster of Christmas pets, gifts & animations toward the Atuendo tab
    pets.slice(0, 2).forEach((sp, idx) => {
      flyItemToTab(sourceEl, 'pet', {
        html: renderPetSvg(sp.id, { size: 30, mood: 'happy', hideAura: true, static: true }),
        color: getRarityMeta(sp.rarity).color,
        delayMs: 80 + idx * 110,
      });
    });
    items.slice(0, 3).forEach((it, idx) => {
      flyItemToTab(sourceEl, 'pet', {
        html: renderAccessoryPreviewSvg(it.id, 30, { speciesId: 'made3d_icon' }),
        color: '#ef4444',
        delayMs: 280 + idx * 110,
      });
    });
    animations.slice(0, 3).forEach((an, idx) => {
      flyItemToTab(sourceEl, 'pet', {
        html: renderAnimationPreviewSvg(an.id, 30),
        color: an.color || '#fde047',
        delayMs: 420 + idx * 110,
      });
    });
  };

  const syncTriggerButton = () => {
    if (!triggerBtn) return;
    const countEl = triggerBtn.querySelector('.streak-count-num');
    if (countEl) countEl.textContent = String(state.totalStreak);
    triggerBtn.classList.toggle('has-claim', canClaimNow());
    triggerBtn.classList.toggle('is-extinguished', Boolean(state.streakLostPending) || state.totalStreak === 0);
  };

  const syncModalChrome = () => {
    const en = isEn();
    const claimable = canClaimNow();
    const pendingChestsCount = (state.chests || []).length;
    const eggReady = state.incubator.some((s) => Date.now() >= s.finishAt);
    const passClaimable = canClaimPassNow();

    if (titleEl) titleEl.textContent = en ? 'Streak & Pets' : 'Racha y Mascotas';
    if (closeBtnEl) closeBtnEl.setAttribute('aria-label', en ? 'Close' : 'Cerrar');
    if (cinMenuBtnEl) {
      const label = en ? 'Test animations' : 'Probar animaciones';
      cinMenuBtnEl.title = label;
      cinMenuBtnEl.setAttribute('aria-label', label);
    }
    if (cinMenuPopoverEl) {
      const menuTitle = cinMenuPopoverEl.querySelector('#m3d-cin-menu-title');
      if (menuTitle) menuTitle.textContent = en ? 'Preview animations' : 'Probar animaciones';
      const labels = {
        day5: en ? ['Day 5 · Motivating', 'First mascot celebration'] : ['Día 5 · Motivacional', 'Primera celebración'],
        day10: en ? ['Day 10 · Made & 3 Hearts', 'Full 8-phase cinematic'] : ['Día 10 · Made y 3 corazones', 'Cinemática completa'],
        day15: en ? ['Day 15 · Every 5 Days', 'Main mascots cheer'] : ['Día 15 · Cada 5 días', 'Celebración de mascotas'],
        day20_repair: en ? ['Day 20 · Repair Hearts', 'Broken tossed → 3 new'] : ['Día 20 · Reparar corazones', 'Rotos → 3 nuevos'],
        day20_intact: en ? ['Day 20 · All 3 Intact', 'Congrats + celebrate'] : ['Día 20 · 3 intactos', 'Felicitación y fiesta'],
        hearts_pop: en ? ['Hearts Reveal (Banner)', 'Temporary preview in Streak'] : ['Aparición de corazones', 'Vista previa en Racha'],
        as_made: en ? ['Preview as Made', 'Random mascot takes Made’s spot'] : ['Probar llevando a Made', 'Otra mascota aleatoria entrega'],
      };
      for (const [k, [titleTxt, subTxt]] of Object.entries(labels)) {
        const lEl = cinMenuPopoverEl.querySelector(`[data-cin-label="${k}"]`);
        const sEl = cinMenuPopoverEl.querySelector(`[data-cin-sub="${k}"]`);
        if (lEl) lEl.textContent = titleTxt;
        if (sEl) sEl.textContent = subTxt;
      }
      const asMadeBtn = cinMenuPopoverEl.querySelector('#m3d-cin-as-made-toggle');
      const asMadePill = cinMenuPopoverEl.querySelector('#m3d-cin-as-made-pill');
      if (asMadeBtn) {
        asMadeBtn.setAttribute('aria-checked', cinPreviewAsMade ? 'true' : 'false');
        asMadeBtn.classList.toggle('is-active', cinPreviewAsMade);
      }
      if (asMadePill) asMadePill.textContent = cinPreviewAsMade ? 'ON' : 'OFF';
    }
    if (profileBtnEl) {
      const activeMeta = getActiveProfileMeta();
      profileBtnEl.innerHTML = `<span class="m3d-profile-chip-dot" style="background:${escapeHtml(activeMeta.color)};">${renderProfileAvatarSvg(activeMeta.avatar, 18)}</span><span class="m3d-profile-chip-name">${escapeHtml(activeMeta.name)}</span>`;
      profileBtnEl.title = en ? 'Profiles' : 'Perfiles';
      profileBtnEl.setAttribute('aria-label', `${en ? 'Profile' : 'Perfil'}: ${activeMeta.name}`);
    }
    if (streakChipEl) {
      streakChipEl.innerHTML = `<span class="m3d-chip-ico is-flame">${SVG_FLAME}</span><span>${state.totalStreak}</span>`;
      streakChipEl.title = en ? 'Daily streak' : 'Racha diaria';
    }
    if (coinsChipEl) {
      if (!coinFlightInProgress) {
        if (displayedCoinsValue !== null && displayedCoinsValue !== state.coins && !modal.hidden) {
          const prev = displayedCoinsValue;
          if (state.coins < prev) pulseElement(coinsChipEl, 'is-spent', 360);
          animateCoinRoll(prev, state.coins, 320);
        } else {
          displayedCoinsValue = state.coins;
          coinsChipEl.textContent = `✦ ${state.coins}`;
        }
      }
      coinsChipEl.title = en ? 'Coins' : 'Monedas';
    }

    for (const btn of tabBtns) {
      const t = btn.dataset.tab;
      btn.classList.toggle('is-active', activeTab === t);
      if (t === 'pet') btn.textContent = en ? 'Outfit' : 'Atuendo';
      else if (t === 'streak') {
        btn.innerHTML = `${en ? 'Streak' : 'Racha'}${claimable || pendingChestsCount > 0 ? '<span class="m3d-tab-dot" aria-hidden="true"></span>' : ''}`;
      } else if (t === 'eggs') {
        btn.innerHTML = `${en ? 'Eggs' : 'Huevos'}${eggReady ? '<span class="m3d-tab-dot" aria-hidden="true"></span>' : ''}`;
      } else if (t === 'shop') {
        btn.textContent = en ? 'Shop' : 'Tienda';
      } else if (t === 'pass') {
        btn.hidden = false;
        btn.innerHTML = `${en ? 'Pass' : 'Pase'}${passClaimable ? '<span class="m3d-tab-dot is-xmas-dot" aria-hidden="true"></span>' : ''}`;
      }
    }

    const xmasHidden = isChristmasPassExpired();
    if (xmasHidden && activePassSeason === 'christmas') {
      activePassSeason = 'january';
    }

    if (passSubtabsWrapEl) {
      const showSubtabs = activeTab === 'pass';
      const wasHidden = passSubtabsWrapEl.hidden;
      passSubtabsWrapEl.hidden = !showSubtabs;
      passSubtabsWrapEl.setAttribute('aria-label', en ? 'Pass seasons' : 'Temporadas del pase');
      if (showSubtabs && wasHidden) {
        passSubtabsWrapEl.classList.remove('is-unfolding');
        void passSubtabsWrapEl.offsetWidth;
        passSubtabsWrapEl.classList.add('is-unfolding');
        if (tabsBarEl) {
          requestAnimationFrame(() => {
            if (tabsBarEl.scrollWidth > tabsBarEl.clientWidth) {
              tabsBarEl.scrollTo({ left: tabsBarEl.scrollWidth, behavior: 'smooth' });
            }
          });
        }
      }
      for (const sbtn of passSubtabBtns) {
        const s = sbtn.dataset.passSeasonTop;
        const hideThis = s === 'christmas' && xmasHidden;
        sbtn.hidden = hideThis;
        const isAct = activePassSeason === s;
        sbtn.classList.toggle('is-active', isAct);
        sbtn.setAttribute('aria-selected', isAct ? 'true' : 'false');
        if (s === 'christmas') {
          sbtn.innerHTML = `<span class="m3d-inline-ico">${SVG_SNOWFLAKE}</span><span>${en ? 'Christmas' : 'Navidad'}</span>`;
        } else {
          sbtn.innerHTML = `<span aria-hidden="true">✦</span><span>${en ? 'January' : 'Enero'}</span><span class="m3d-pass-soon-dot">${en ? 'Jan 6' : '6 ene'}</span>`;
        }
      }
    }

    if (bodyEl) {
      bodyEl.classList.toggle('is-shop-tab', activeTab === 'shop' || activeTab === 'pet' || activeTab === 'pass');
      bodyEl.classList.toggle('is-pass-tab-active', activeTab === 'pass');
    }
    const isPassSceneView =
      activeTab === 'pass' &&
      (activePassSeason === 'january' || Boolean(state.christmasPassClaimed));
    modal.classList.toggle('is-pass-claimed-view', isPassSceneView);
  };

  const saveStateOnly = (nextState) => {
    isSelfSaving = true;
    try {
      state = saveStreakState(nextState);
    } finally {
      isSelfSaving = false;
    }
    syncTriggerButton();
    syncModalChrome();
  };

  // Targeted in-place updater for Atuendo tab (NO DOM teardown, NO jump, NO flicker!)
  const updatePetShowcaseInPlace = (animClass = '') => {
    if (activeWardrobePane === 'profiles') return;
    const en = isEn();
    const { pet, species } = getActivePet(state);
    const rar = getRarityMeta(species.rarity);
    const mood = computePetMood(state);
    const moodInfo = MOOD_META[mood] || MOOD_META.normal;
    const activeIdx = Math.max(0, state.pets.findIndex((p) => p.uid === state.activePetUid));

    const stage = bodyEl.querySelector('#m3d-pet-stage');
    if (!stage) {
      renderActiveTab();
      return;
    }
    stage.className = `m3d-shop-stage m3d-wardrobe-stage is-rarity-${rar.id}`;
    stage.style.setProperty('--rar-color', rar.color);
    stage.style.setProperty('--rar-glow', rar.glow);
    stage.style.setProperty('--rar-border', rar.border);

    const counterEl = stage.querySelector('.m3d-stage-counter');
    if (counterEl) counterEl.textContent = `${activeIdx + 1} / ${state.pets.length}`;

    const figEl = stage.querySelector('.m3d-stage-pet-figure');
    if (figEl) {
      figEl.innerHTML = renderPetSvg(species.id, { size: 136, mood, equipped: state.equippedAccessories });
    }

    const nameEl = bodyEl.querySelector('.m3d-pet-name');
    if (nameEl) nameEl.textContent = pet.nickname;

    const rarEl = bodyEl.querySelector('.m3d-wardrobe-stage-rarity');
    if (rarEl) {
      rarEl.textContent = en ? rar.labelEn : rar.label;
      rarEl.style.color = rar.color;
      rarEl.style.background = rar.bg;
      rarEl.style.borderColor = rar.border;
    }

    const moodDot = bodyEl.querySelector('.m3d-mood-dot');
    if (moodDot) moodDot.style.background = moodInfo.color;

    const moodText = bodyEl.querySelector('.m3d-mood-text');
    if (moodText) {
      moodText.innerHTML = `<strong>${escapeHtml(en ? moodInfo.labelEn : moodInfo.label)}</strong> · ${Math.round(state.happiness)}%`;
    }

    const barFill = bodyEl.querySelector('.m3d-happiness-fill');
    if (barFill) barFill.style.width = `${Math.round(state.happiness)}%`;

    const renameInp = bodyEl.querySelector('#m3d-pet-rename-input');
    if (renameInp && document.activeElement !== renameInp) {
      renameInp.value = pet.nickname;
    }

    const toggleEl = bodyEl.querySelector('#m3d-toggle-floating-pet');
    if (toggleEl) toggleEl.checked = Boolean(state.floatingEnabled);

    const prevBtn = stage.querySelector('#m3d-pet-prev-btn');
    const nextBtn = stage.querySelector('#m3d-pet-next-btn');
    if (prevBtn) prevBtn.disabled = state.pets.length <= 1;
    if (nextBtn) nextBtn.disabled = state.pets.length <= 1;

    const myPetsLabel = bodyEl.querySelector('#m3d-open-my-pets-label');
    if (myPetsLabel) {
      myPetsLabel.textContent = `${en ? 'View my pets' : 'Ver mis mascotas'} (${state.pets.length})`;
    }

    // Refresh equipped state in wardrobe clothes cards in place
    for (const card of bodyEl.querySelectorAll('[data-wardrobe-card-id]')) {
      const accId = card.dataset.wardrobeCardId;
      const def = getAccessoryDef(accId);
      if (!def) continue;
      const equipped = state.equippedAccessories[def.category] === def.id;
      card.classList.toggle('is-equipped', equipped);
      const btn = card.querySelector('[data-wardrobe-equip]');
      if (btn) {
        btn.classList.toggle('is-primary', !equipped);
        btn.textContent = equipped ? (en ? 'Remove' : 'Quitar') : (en ? 'Equip' : 'Equipar');
      }
    }

    // Refresh active badge on quick pet cards
    for (const card of bodyEl.querySelectorAll('[data-quick-pet-uid]')) {
      const isAct = card.dataset.quickPetUid === state.activePetUid;
      card.classList.toggle('is-active', isAct);
      let badge = card.querySelector('.m3d-card-active-badge');
      if (isAct && !badge) {
        badge = document.createElement('span');
        badge.className = 'm3d-card-active-badge';
        badge.textContent = en ? 'Active' : 'Activa';
        card.prepend(badge);
      } else if (!isAct && badge) {
        badge.remove();
      }
    }

    applyStageIdleClasses(stage);
    if (animClass) {
      replayClass(stage, animClass);
    }
  };

  const renderShopAnimActionHtml = (def, en) => {
    const owned = (state.ownedAnimations || []).includes(def.id);
    const equipped = (state.equippedAnimations || []).includes(def.id);
    const previewing = !owned && shopPreviewAnimId === def.id;
    if (owned) {
      return `
        <button type="button" class="m3d-action-btn m3d-try-btn" data-play-anim="${escapeHtml(def.id)}" title="${en ? 'Replay animation' : 'Reproducir animación'}">
          ${en ? 'Play' : 'Ver'}
        </button>
        <button type="button" class="m3d-action-btn ${equipped ? '' : 'is-primary'}" data-equip-anim="${escapeHtml(def.id)}">
          ${equipped ? (en ? 'Remove' : 'Quitar') : (en ? 'Equip' : 'Equipar')}
        </button>
      `;
    }
    return `
      <button type="button" class="m3d-action-btn m3d-try-btn ${previewing ? 'is-trying' : ''}" data-try-anim="${escapeHtml(def.id)}" title="${en ? 'Preview on your pet before buying' : 'Probar en tu mascota antes de comprar'}">
        ${previewing ? (en ? 'Trying' : 'Probando') : (en ? 'Try' : 'Probar')}
      </button>
      <button type="button" class="m3d-action-btn is-primary" data-buy-anim="${escapeHtml(def.id)}" ${state.coins < def.price ? 'disabled' : ''}>✦ ${def.price}</button>
    `;
  };

  const renderShopAnimCardHtml = (anim, en) => {
    const owned = (state.ownedAnimations || []).includes(anim.id);
    const equipped = (state.equippedAnimations || []).includes(anim.id);
    const previewing = !owned && shopPreviewAnimId === anim.id;
    const rar = getRarityMeta(anim.rarity);
    return `
      <div class="m3d-shop-card is-acc-card is-anim-card ${equipped ? 'is-equipped' : ''} ${previewing ? 'is-previewing' : ''}" data-anim-card-id="${escapeHtml(anim.id)}">
        <div class="m3d-acc-preview-tap" data-try-anim-tap="${escapeHtml(anim.id)}" title="${en ? 'Tap to preview animation' : 'Toca para ver la animación'}">
          ${renderAnimationPreviewSvg(anim.id, 60)}
        </div>
        <strong style="font-size:12.5px;">${escapeHtml(en ? anim.nameEn : anim.name)}</strong>
        <div class="m3d-anim-badges-row">
          <span class="m3d-rarity-tag" style="color:${rar.color}; background:${rar.bg}; border-color:${rar.border}; font-size:9px; padding:1px 6px;">
            ${escapeHtml(en ? rar.labelEn : rar.label)}
          </span>
          <span class="m3d-anim-trigger-tag is-trigger-${escapeHtml(anim.trigger)}">${escapeHtml(getAnimTriggerLabel(anim.trigger, en))}</span>
        </div>
        <div class="m3d-acc-card-action has-try">
          ${renderShopAnimActionHtml(anim, en)}
        </div>
      </div>
    `;
  };

  const renderAnimStateTabsHtml = (activeStateId, scope, en) => {
    const attrName = scope === 'shop' ? 'data-shop-anim-state' : 'data-wardrobe-anim-state';
    return `
      <div class="m3d-anim-state-tabs" role="tablist" aria-label="${en ? 'Animation state' : 'Estado de animación'}">
        ${ANIMATION_STATE_TABS.map((tab) => {
          const count = getEquippedAnimationIdsForState(state, tab.id).length;
          return `
            <button type="button" class="m3d-anim-state-tab ${activeStateId === tab.id ? 'is-active' : ''}" ${attrName}="${escapeHtml(tab.id)}" role="tab" aria-selected="${activeStateId === tab.id ? 'true' : 'false'}">
              <span>${escapeHtml(en ? tab.labelEn : tab.label)}</span>
              <span class="m3d-anim-state-count">${count}/${MAX_EQUIPPED_ANIMATIONS_PER_STATE}</span>
            </button>
          `;
        }).join('')}
      </div>
    `;
  };

  const renderAnimSlotsBarHtml = (en, trigger = 'idle') => {
    const tabMeta = ANIMATION_STATE_TABS.find((t) => t.id === trigger) || ANIMATION_STATE_TABS[0];
    const equippedIds = getEquippedAnimationIdsForState(state, tabMeta.id);
    const slots = [];
    for (let i = 0; i < MAX_EQUIPPED_ANIMATIONS_PER_STATE; i++) {
      const id = equippedIds[i];
      const def = id ? getPetAnimationDef(id) : null;
      if (def) {
        const rar = getRarityMeta(def.rarity);
        slots.push(`
          <button type="button" class="m3d-anim-slot-chip is-filled" data-slot-remove-anim="${escapeHtml(def.id)}" style="--slot-color:${rar.color};" title="${en ? 'Tap to unequip' : 'Toca para quitar'}">
            <span class="m3d-anim-slot-dot" style="background:${escapeHtml(def.color)};"></span>
            <span class="m3d-anim-slot-name">${escapeHtml(en ? def.nameEn : def.name)}</span>
            <span class="m3d-anim-slot-x" aria-hidden="true">&times;</span>
          </button>
        `);
      } else {
        slots.push(`
          <div class="m3d-anim-slot-chip is-empty">
            <span class="m3d-anim-slot-plus">+</span>
            <span>${en ? `Slot ${i + 1}` : `Ranura ${i + 1}`}</span>
          </div>
        `);
      }
    }
    return `
      <div class="m3d-anim-slots-bar">
        <div class="m3d-anim-slots-head">
          <strong>${escapeHtml(en ? tabMeta.labelEn : tabMeta.label)} · <span class="m3d-anim-slots-hint">${escapeHtml(en ? tabMeta.hintEn : tabMeta.hint)}</span></strong>
          <span class="m3d-anim-slots-count">${equippedIds.length} / ${MAX_EQUIPPED_ANIMATIONS_PER_STATE}</span>
        </div>
        <div class="m3d-anim-slots-row">${slots.join('')}</div>
      </div>
    `;
  };

  const renderShopAccActionHtml = (def, en) => {
    const owned = state.ownedAccessories.includes(def.id);
    const equipped = state.equippedAccessories[def.category] === def.id;
    const previewing = !owned && shopPreviewEquipped[def.category] === def.id;
    if (owned) {
      return `<button type="button" class="m3d-action-btn ${equipped ? '' : 'is-primary'}" data-equip-acc="${escapeHtml(def.id)}" data-acc-cat="${escapeHtml(def.category)}">${equipped ? (en ? 'Remove' : 'Quitar') : (en ? 'Equip' : 'Equipar')}</button>`;
    }
    return `
      <button type="button" class="m3d-action-btn m3d-try-btn ${previewing ? 'is-trying' : ''}" data-try-acc="${escapeHtml(def.id)}" title="${en ? 'Preview on your pet before buying' : 'Probar en tu mascota antes de comprar'}">
        ${previewing ? (en ? 'Trying' : 'Probando') : (en ? 'Try' : 'Probar')}
      </button>
      <button type="button" class="m3d-action-btn is-primary" data-buy-acc="${escapeHtml(def.id)}" ${state.coins < def.price ? 'disabled' : ''}>✦ ${def.price}</button>
    `;
  };

  const renderShopAccCardHtml = (acc, speciesId, en) => {
    const owned = state.ownedAccessories.includes(acc.id);
    const equipped = state.equippedAccessories[acc.category] === acc.id;
    const previewing = !owned && shopPreviewEquipped[acc.category] === acc.id;
    const accRar = getRarityMeta(acc.rarity);
    return `
      <div class="m3d-shop-card is-acc-card ${equipped ? 'is-equipped' : ''} ${previewing ? 'is-previewing' : ''}" data-acc-card-id="${escapeHtml(acc.id)}">
        <div class="m3d-acc-preview-tap" ${owned ? '' : `data-try-acc-tap="${escapeHtml(acc.id)}" title="${en ? 'Tap to try on' : 'Toca para probar'}"`}>
          ${renderAccessoryPreviewSvg(acc.id, 60, { speciesId })}
        </div>
        <strong style="font-size:12.5px;">${escapeHtml(en ? acc.nameEn : acc.name)}</strong>
        <span class="m3d-rarity-tag" style="color:${accRar.color}; background:${accRar.bg}; border-color:${accRar.border}; font-size:9px; padding:1px 6px;">
          ${escapeHtml(en ? accRar.labelEn : accRar.label)}
        </span>
        <div class="m3d-acc-card-action ${owned ? '' : 'has-try'}">
          ${renderShopAccActionHtml(acc, en)}
        </div>
      </div>
    `;
  };

  // Helper to update the Profile Shop live card preview in-place without losing scroll
  const updateShopProfileInPlace = () => {
    const en = isEn();
    const stage = bodyEl.querySelector('#m3d-shop-stage');
    if (!stage || activeShopCat !== 'profile') {
      renderActiveTab();
      return;
    }
    const activeMeta = getActiveProfileMeta();
    const reg = loadProfilesRegistry();
    const account = reg.account;
    const displayedBannerId = shopProfilePreview.banner || activeMeta.banner || 'banner_night';
    const displayedBannerDef = getProfileBannerDef(displayedBannerId);
    const displayedAvatarKey = shopProfilePreview.avatar || activeMeta.avatar;
    const previewingAny = hasShopProfilePreview();
    stage.classList.toggle('is-previewing', previewingAny);

    const previewBar = stage.querySelector('#m3d-shop-preview-bar');
    if (previewBar) previewBar.hidden = !previewingAny;

    const card = stage.querySelector('.m3d-shop-profile-preview-card');
    if (card) {
      card.style.background = displayedBannerDef.css;
      card.style.borderColor = activeMeta.color;
      const decorSvg = renderBannerDecorSvg(displayedBannerId);
      const oldDecor = card.querySelector('.m3d-banner-decor');
      if (oldDecor) oldDecor.outerHTML = decorSvg;
      else if (decorSvg) card.insertAdjacentHTML('afterbegin', decorSvg);
      const bannerNameEl = card.querySelector('.m3d-shop-profile-preview-info span');
      if (bannerNameEl) bannerNameEl.textContent = en ? displayedBannerDef.nameEn : displayedBannerDef.name;
    }
    const avWrap = stage.querySelector('.m3d-shop-profile-preview-avatar');
    if (avWrap) {
      avWrap.style.background = activeMeta.color;
      avWrap.innerHTML = renderProfileAvatarSvg(displayedAvatarKey, 64);
    }
    const capLabel = stage.querySelector('.m3d-shop-color-label');
    if (capLabel) {
      const avDef = shopProfilePreview.avatar
        ? PROFILE_AVATAR_ITEMS.find((a) => a.id === shopProfilePreview.avatar)
        : null;
      capLabel.textContent = avDef
        ? en ? avDef.nameEn : avDef.name
        : shopProfilePreview.banner
          ? en ? displayedBannerDef.nameEn : displayedBannerDef.name
          : en ? 'Tap any item to preview' : 'Toca para probar';
    }

    for (const bannerCard of bodyEl.querySelectorAll('[data-pf-banner-card]')) {
      const id = bannerCard.dataset.pfBannerCard;
      const isOwned = account.ownedBanners.includes(id);
      const isPrev = !isOwned && shopProfilePreview.banner === id;
      bannerCard.classList.toggle('is-previewing', isPrev);
      const tryBtn = bannerCard.querySelector('[data-try-pf-banner-btn]');
      if (tryBtn) {
        tryBtn.classList.toggle('is-trying', isPrev);
        tryBtn.textContent = isPrev ? (en ? 'Trying' : 'Probando') : (en ? 'Try' : 'Probar');
      }
    }
    for (const avCard of bodyEl.querySelectorAll('[data-pf-avatar-card]')) {
      const id = avCard.dataset.pfAvatarCard;
      const isOwned = account.ownedAvatars.includes(id);
      const isPrev = !isOwned && shopProfilePreview.avatar === id;
      avCard.classList.toggle('is-previewing', isPrev);
      const tryBtn = avCard.querySelector('[data-try-pf-avatar-btn]');
      if (tryBtn) {
        tryBtn.classList.toggle('is-trying', isPrev);
        tryBtn.textContent = isPrev ? (en ? 'Trying' : 'Probando') : (en ? 'Try' : 'Probar');
      }
    }
  };

  const wireSlotRemoveButtons = (scope = bodyEl, mode = 'pet') => {
    for (const rmBtn of scope.querySelectorAll('[data-slot-remove-anim]')) {
      rmBtn.addEventListener('click', () => {
        const animId = rmBtn.dataset.slotRemoveAnim;
        const res = toggleEquipPetAnimation(state, animId);
        if (res.ok) {
          commit(res.state, { inPlace: mode });
          if (mode === 'pet') renderActiveTab();
        }
      });
    }
  };

  const handleEquipAnimToggle = (animId, mode, enNow) => {
    const res = toggleEquipPetAnimation(state, animId);
    if (!res.ok) {
      if (res.reason === 'slots_full') {
        const stLabel = getAnimTriggerLabel(res.trigger || 'idle', enNow);
        toast(
          enNow
            ? `Max ${MAX_EQUIPPED_ANIMATIONS_PER_STATE} animations in "${stLabel}"! Remove one first.`
            : `¡Máximo ${MAX_EQUIPPED_ANIMATIONS_PER_STATE} en "${stLabel}"! Quita una primero.`,
          true
        );
      }
      return;
    }
    if (mode === 'shop' && shopPreviewAnimId === animId) shopPreviewAnimId = null;
    if (mode === 'pass' && passPreviewAnimId === animId) passPreviewAnimId = null;
    commit(res.state, { inPlace: mode });
    if (res.equipped && res.animation) {
      const stageEl = bodyEl.querySelector(
        mode === 'shop' ? '#m3d-shop-stage' : mode === 'pass' ? '#m3d-pass-stage' : '#m3d-pet-stage'
      );
      playOneShotPetAnimation(stageEl, res.animation, { burst: true });
    }
    if (mode === 'pet') renderActiveTab();
  };

  const wireShopAnimActionWrap = (actionWrap, card, def, enNow) => {
    actionWrap.querySelector('[data-play-anim]')?.addEventListener('click', () => {
      const stageEl = bodyEl.querySelector('#m3d-shop-stage');
      playOneShotPetAnimation(stageEl, def, { burst: true });
    });
    actionWrap.querySelector('[data-equip-anim]')?.addEventListener('click', () => {
      handleEquipAnimToggle(def.id, 'shop', enNow);
    });
    actionWrap.querySelector('[data-try-anim]')?.addEventListener('click', () => {
      const active = toggleShopAnimPreview(def);
      updateShopInPlace('');
      if (active) {
        playOneShotPetAnimation(bodyEl.querySelector('#m3d-shop-stage'), def, { burst: true });
      }
    });
    actionWrap.querySelector('[data-buy-anim]')?.addEventListener('click', (e) => {
      const buyBtn = e.currentTarget;
      const prevCoins = state.coins;
      const res = buyPetAnimation(state, def.id);
      if (!res.ok) {
        toast(enNow ? 'Not enough coins.' : 'No tienes suficientes monedas.', true);
        return;
      }
      if (shopPreviewAnimId === def.id) shopPreviewAnimId = null;
      saveStateOnly(res.state);
      flyItemToTab(buyBtn || card, 'pet', {
        html: renderAnimationPreviewSvg(def.id, 30),
        color: getRarityMeta(def.rarity).color,
      });
      if (coinsChipEl && res.state.coins < prevCoins) {
        pulseElement(coinsChipEl, 'is-spent', 360);
      }
      updateShopInPlace('');
      playOneShotPetAnimation(bodyEl.querySelector('#m3d-shop-stage'), def, { burst: true });
      toast(
        res.autoEquipped
          ? enNow
            ? `"${def.nameEn}" unlocked & equipped!`
            : `¡"${def.name}" desbloqueada y equipada!`
          : enNow
            ? `"${def.nameEn}" sent to Outfit → Animations!`
            : `¡"${def.name}" enviada a Atuendo → Animaciones!`
      );
    });
  };

  const wirePassAnimActionWrap = (actionWrap, def, enNow) => {
    actionWrap.querySelector('[data-pass-try-anim]')?.addEventListener('click', () => {
      const active = togglePassAnimPreview(def);
      updatePassInPlace('');
      if (active) {
        playOneShotPetAnimation(bodyEl.querySelector('#m3d-pass-stage'), def, { burst: true });
      }
    });
    actionWrap.querySelector('[data-pass-equip-anim]')?.addEventListener('click', () => {
      handleEquipAnimToggle(def.id, 'pass', enNow);
    });
  };

  // Targeted in-place updater for Tienda tab (preserves scroll, NO jump, NO flicker!)
  const updateShopInPlace = (animClass = '') => {
    if (activeShopCat === 'profile') {
      updateShopProfileInPlace();
      return;
    }
    const en = isEn();
    const { pet: activePet, species: activeSpecies } = getActivePet(state);
    const rar = getRarityMeta(activeSpecies.rarity);
    const activeMood = computePetMood(state);
    const displayedEquipped = getShopDisplayedEquipped();
    const previewingAny = hasShopPreview();
    const activeColorDef = displayedEquipped.color
      ? getAccessoryDef(displayedEquipped.color)
      : null;

    const stage = bodyEl.querySelector('#m3d-shop-stage');
    if (!stage) {
      renderActiveTab();
      return;
    }

    stage.className = `m3d-shop-stage is-rarity-${rar.id}${previewingAny ? ' is-previewing' : ''}`;
    stage.style.setProperty('--rar-color', rar.color);
    stage.style.setProperty('--rar-glow', rar.glow);
    stage.style.setProperty('--rar-border', rar.border);

    const figEl = stage.querySelector('.m3d-stage-pet-figure');
    if (figEl) {
      figEl.innerHTML = renderPetSvg(activeSpecies.id, {
        size: 152,
        mood: activeMood,
        equipped: displayedEquipped,
      });
    }

    const previewPill = stage.querySelector('#m3d-shop-preview-bar');
    if (previewPill) {
      previewPill.hidden = !previewingAny;
    }

    const capName = stage.querySelector('.m3d-shop-stage-caption strong');
    if (capName) capName.textContent = activePet.nickname;

    const capColor = stage.querySelector('.m3d-shop-color-label');
    if (capColor) {
      capColor.textContent = activeColorDef
        ? en ? activeColorDef.nameEn : activeColorDef.name
        : en ? 'Default color' : 'Color original';
    }

    // Update each card's equipped/preview/buy state directly in place
    for (const card of bodyEl.querySelectorAll('[data-acc-card-id]')) {
      const accId = card.dataset.accCardId;
      const def = getAccessoryDef(accId);
      if (!def) continue;
      const owned = state.ownedAccessories.includes(def.id);
      const equipped = state.equippedAccessories[def.category] === def.id;
      const previewing = !owned && shopPreviewEquipped[def.category] === def.id;
      card.classList.toggle('is-equipped', equipped);
      card.classList.toggle('is-previewing', previewing);

      const actionWrap = card.querySelector('.m3d-acc-card-action');
      if (!actionWrap) continue;
      actionWrap.classList.toggle('has-try', !owned);
      actionWrap.innerHTML = renderShopAccActionHtml(def, en);

      const tapPreview = card.querySelector('.m3d-acc-preview-tap');
      if (tapPreview) {
        if (owned) tapPreview.removeAttribute('data-try-acc-tap');
        else tapPreview.setAttribute('data-try-acc-tap', def.id);
      }

      if (owned) {
        actionWrap.querySelector('[data-equip-acc]')?.addEventListener('click', () => {
          delete shopPreviewEquipped[def.category];
          saveStateOnly(equipAccessory(state, def.category, def.id));
          updateShopInPlace('is-petted');
        });
      } else {
        actionWrap.querySelector('[data-try-acc]')?.addEventListener('click', () => {
          toggleShopPreview(def);
          updateShopInPlace('is-petted');
        });
        actionWrap.querySelector('[data-buy-acc]')?.addEventListener('click', (e) => {
          const buyBtn = e.currentTarget;
          const prevCoins = state.coins;
          const res = buyAccessory(state, def.id);
          if (!res.ok) {
            toast(en ? 'Not enough coins.' : 'No tienes suficientes monedas.', true);
            return;
          }
          delete shopPreviewEquipped[def.category];
          saveStateOnly(res.state);
          const speciesId = getActivePet(state).species.id;
          flyItemToTab(buyBtn || card, 'pet', {
            html: renderAccessoryPreviewSvg(def.id, 30, { speciesId }),
            color: getRarityMeta(def.rarity).color,
          });
          if (coinsChipEl && res.state.coins < prevCoins) {
            pulseElement(coinsChipEl, 'is-spent', 360);
          }
          updateShopInPlace('is-shuffling');
          toast(en ? 'Accessory unlocked & sent to Outfit!' : '¡Accesorio comprado y enviado a Atuendo!');
        });
      }
    }

    applyStageIdleClasses(stage, shopPreviewAnimId);

    // Update animation cards in place (if Tienda -> Animaciones is active)
    for (const card of bodyEl.querySelectorAll('[data-anim-card-id]')) {
      const animId = card.dataset.animCardId;
      const def = getPetAnimationDef(animId);
      if (!def) continue;
      const owned = (state.ownedAnimations || []).includes(def.id);
      const equipped = (state.equippedAnimations || []).includes(def.id);
      const previewing = !owned && shopPreviewAnimId === def.id;
      card.classList.toggle('is-equipped', equipped);
      card.classList.toggle('is-previewing', previewing);
      const actionWrap = card.querySelector('.m3d-acc-card-action');
      if (!actionWrap) continue;
      actionWrap.innerHTML = renderShopAnimActionHtml(def, en);
      wireShopAnimActionWrap(actionWrap, card, def, en);
    }

    const animTabsWrap = bodyEl.querySelector('#m3d-shop-anim-state-tabs-wrap');
    if (animTabsWrap) {
      animTabsWrap.innerHTML = renderAnimStateTabsHtml(activeShopAnimState, 'shop', en);
      for (const tabBtn of animTabsWrap.querySelectorAll('[data-shop-anim-state]')) {
        tabBtn.addEventListener('click', () => {
          const nextState = tabBtn.dataset.shopAnimState || 'idle';
          if (nextState === activeShopAnimState) return;
          activeShopAnimState = nextState;
          renderActiveTab();
        });
      }
    }

    const animSlotsWrap = bodyEl.querySelector('#m3d-shop-anim-slots-wrap');
    if (animSlotsWrap) {
      animSlotsWrap.innerHTML = renderAnimSlotsBarHtml(en, activeShopAnimState);
      wireSlotRemoveButtons(animSlotsWrap, 'shop');
    }

    if (animClass) replayClass(stage, animClass);
  };

  // Renders adaptive stage content for the Christmas Pass (Made mannequin OR Profile/Slot/Coins preview)
  const renderPassStageTopRightHtml = (en, previewingAny) => {
    const cd = getChristmasPassCountdown();
    const claimed = Boolean(state.christmasPassClaimed);
    const unlocked = isChristmasPassUnlocked();
    const pillClass = unlocked ? 'is-active' : cd.expired ? 'is-expired' : '';
    const pillText = cd.expired
      ? en
        ? 'Ended'
        : 'Finalizado'
      : formatPassCountdown(cd, en);
    const datesText = cd.expired
      ? claimed
        ? en
          ? 'Rewards saved'
          : 'Premios guardados'
        : en
          ? 'Jan Pass: Jan 6'
          : 'Próximo: 6 de enero'
      : en
        ? 'From Dec 24 to 31'
        : 'Desde el 24 hasta el 31';

    return `
      <div class="m3d-pass-stage-topright">
        <div class="m3d-pass-stage-schedule">
          <span class="m3d-pass-countdown-pill ${pillClass}" id="m3d-pass-countdown">${escapeHtml(pillText)}</span>
          <span class="m3d-pass-stage-dates">${escapeHtml(datesText)}</span>
        </div>
        <div class="m3d-shop-preview-bar m3d-pass-preview-bar" id="m3d-pass-preview-bar" ${previewingAny ? '' : 'hidden'}>
          <span class="m3d-preview-pill">${en ? 'Preview' : 'Probando'}</span>
          <button type="button" class="m3d-preview-clear-btn" id="m3d-pass-clear-preview-btn" title="${en ? 'Clear try-on' : 'Quitar vista previa'}">&times;</button>
        </div>
      </div>
    `;
  };

  const renderPassStageInnerHtml = (en) => {
    const previewingAny = hasPassPreview();
    const customMode = isPassCustomPreview();
    const snowHtml = `
      <div class="m3d-pass-snow" aria-hidden="true">
        <i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i>
      </div>
    `;
    const previewBarHtml = renderPassStageTopRightHtml(en, previewingAny);

    if (customMode) {
      const reg = loadProfilesRegistry();
      const account = reg.account;
      const activeMeta = getActiveProfileMeta();
      const pItem = passPreviewItem;

      if (pItem?.type === 'slot') {
        const nextSlots = Math.min(MAX_PROFILES, account.unlockedSlots + 1);
        return `
          ${snowHtml}
          <span class="m3d-pass-made-tag">${en ? 'Profile Slot' : 'Espacio extra'}</span>
          ${previewBarHtml}
          <div class="m3d-pass-custom-preview-card is-slot-card">
            <div class="m3d-pass-slot-preview">${renderProfileSlotSvg(82)}</div>
            <div class="m3d-pass-custom-copy">
              <strong>${en ? '+1 Profile Slot' : '+1 Espacio de Perfil'}</strong>
              <span>${account.unlockedSlots} &rarr; ${nextSlots} / ${MAX_PROFILES}</span>
            </div>
          </div>
          <div class="m3d-shop-stage-caption">
            <strong>${en ? 'Extra profile space' : 'Más perfiles'}</strong>
            <span class="m3d-shop-color-label m3d-pass-preview-item-label">${en ? 'Dec 24–31 gift' : 'Desde el 24 hasta el 31'}</span>
          </div>
        `;
      }

      if (pItem?.type === 'coins') {
        return `
          ${snowHtml}
          <span class="m3d-pass-made-tag">${en ? 'Bonus Coins' : 'Bono Navidad'}</span>
          ${previewBarHtml}
          <div class="m3d-pass-custom-preview-card is-coins-card">
            <div class="m3d-pass-coins-crest">${renderPassCoinsCrestSvg(84)}</div>
            <div class="m3d-pass-custom-copy">
              <strong>+${CHRISTMAS_PASS_BONUS_COINS} ${en ? 'Coins' : 'Monedas'}</strong>
              <span>${en ? 'Added on claim' : 'Al reclamar el pase'}</span>
            </div>
          </div>
          <div class="m3d-shop-stage-caption">
            <strong>${en ? 'Christmas bonus' : 'Regalo especial'}</strong>
            <span class="m3d-shop-color-label m3d-pass-preview-item-label">${en ? 'Free for everyone' : 'Gratis para todos'}</span>
          </div>
        `;
      }

      const defaultBannerId = CHRISTMAS_PASS_BANNERS[0]?.id || activeMeta.banner || 'banner_xmas_aurora';
      const displayedBannerId =
        pItem?.type === 'banner'
          ? pItem.id
          : pItem?.type === 'avatar'
            ? activeMeta.banner || defaultBannerId
            : defaultBannerId;
      const displayedBannerDef = getProfileBannerDef(displayedBannerId);
      const displayedAvatarKey =
        pItem?.type === 'avatar' ? pItem.id : activeMeta.avatar;
      const avDef =
        pItem?.type === 'avatar'
          ? CHRISTMAS_PASS_AVATARS.find((a) => a.id === pItem.id)
          : null;
      const captionName = avDef
        ? en ? avDef.nameEn : avDef.name
        : pItem?.type === 'banner'
          ? en ? displayedBannerDef.nameEn : displayedBannerDef.name
          : en ? 'Tap any item to preview' : 'Toca un regalo para probar';

      return `
        ${snowHtml}
        <span class="m3d-pass-made-tag">${en ? 'Profile Preview' : 'Vista de Perfil'}</span>
        ${previewBarHtml}
        <div class="m3d-shop-profile-preview-card" style="background:${escapeHtml(displayedBannerDef.css)}; border-color:${escapeHtml(activeMeta.color)};">
          ${renderBannerDecorSvg(displayedBannerId)}
          <div class="m3d-shop-profile-preview-avatar" style="background:${escapeHtml(activeMeta.color)};">
            ${renderProfileAvatarSvg(displayedAvatarKey, 64)}
          </div>
          <div class="m3d-shop-profile-preview-info">
            <strong>${escapeHtml(activeMeta.name)}</strong>
            <span>${escapeHtml(en ? displayedBannerDef.nameEn : displayedBannerDef.name)}</span>
          </div>
        </div>
        <div class="m3d-shop-stage-caption">
          <strong>${en ? 'Your profile' : 'Tu perfil'}</strong>
          <span class="m3d-shop-color-label m3d-pass-preview-item-label">${escapeHtml(captionName)}</span>
        </div>
      `;
    }

    const activePassPet =
      CHRISTMAS_PASS_PETS.find((p) => p.id === passPreviewSpeciesId) ||
      CHRISTMAS_PASS_PETS[0];
    const activePassPetId = activePassPet?.id || 'reno_vertex';
    const previewIds = Object.values(passPreviewEquipped).filter(Boolean);
    const activePreviewDef = previewIds.length ? getAccessoryDef(previewIds[previewIds.length - 1]) : null;
    const activePassAnimDef = passPreviewAnimId ? getPetAnimationDef(passPreviewAnimId) : null;
    const idleClasses = getStageIdleAnimClasses(passPreviewAnimId).join(' ');
    return `
      ${snowHtml}
      <span class="m3d-pass-made-tag">${en ? 'Try-on' : 'Probador'}</span>
      ${previewBarHtml}
      <div class="m3d-pet-burst-layer"></div>
      <div class="m3d-stage-pedestal is-pass-pedestal" aria-hidden="true"></div>
      <div class="m3d-stage-pet-figure ${idleClasses}">
        ${renderPetSvg(activePassPetId, { size: 152, mood: 'happy', equipped: passPreviewEquipped })}
      </div>
      <div class="m3d-shop-stage-caption">
        <strong class="m3d-pass-pet-caption-name">${escapeHtml(activePassPet ? (en ? activePassPet.nameEn : activePassPet.name) : 'Reno Vertex')}</strong>
        <span class="m3d-shop-color-label m3d-pass-preview-item-label">
          ${
            activePassAnimDef
              ? escapeHtml(en ? activePassAnimDef.nameEn : activePassAnimDef.name)
              : activePreviewDef
                ? `${escapeHtml(en ? activePreviewDef.nameEn : activePreviewDef.name)}${previewIds.length > 1 ? ` +${previewIds.length - 1}` : ''}`
                : en
                  ? 'Dress it up!'
                  : '¡Vístela con los regalos!'
          }
        </span>
      </div>
    `;
  };

  // Targeted in-place updater for Christmas Pass tab (preserves scroll, swaps cleanly between chosen Pass pet & custom gift previews!)
  const updatePassInPlace = (animClass = '') => {
    const en = isEn();
    const unlocked = isChristmasPassUnlocked();
    const claimed = Boolean(state.christmasPassClaimed);
    const stage = bodyEl.querySelector('#m3d-pass-stage');
    if (!stage) {
      renderActiveTab();
      return;
    }

    const previewingAny = hasPassPreview();
    const customMode = isPassCustomPreview();
    const wasCustomMode = stage.classList.contains('is-custom-preview');
    stage.classList.toggle('is-previewing', previewingAny);
    stage.classList.toggle('is-custom-preview', customMode);

    const activePassPet =
      CHRISTMAS_PASS_PETS.find((p) => p.id === passPreviewSpeciesId) ||
      CHRISTMAS_PASS_PETS[0];
    const activePassPetId = activePassPet?.id || 'reno_vertex';

    const bindPassStageControls = () => {
      stage.querySelector('#m3d-pass-clear-preview-btn')?.addEventListener('click', (e) => {
        e.stopPropagation();
        clearPassPreview();
        updatePassInPlace('');
      });
    };

    if (customMode || wasCustomMode !== customMode) {
      stage.innerHTML = renderPassStageInnerHtml(en);
      bindPassStageControls();
    } else {
      const figEl = stage.querySelector('.m3d-stage-pet-figure');
      if (figEl) {
        figEl.innerHTML = renderPetSvg(activePassPetId, {
          size: 152,
          mood: 'happy',
          equipped: passPreviewEquipped,
        });
      }

      const petNameEl = stage.querySelector('.m3d-pass-pet-caption-name');
      if (petNameEl && activePassPet) {
        petNameEl.textContent = en ? activePassPet.nameEn : activePassPet.name;
      }

      const previewBar = stage.querySelector('#m3d-pass-preview-bar');
      if (previewBar) previewBar.hidden = !previewingAny;

      const previewItemLabel = stage.querySelector('.m3d-pass-preview-item-label');
      if (previewItemLabel) {
        const ids = Object.values(passPreviewEquipped).filter(Boolean);
        const firstDef = ids.length ? getAccessoryDef(ids[ids.length - 1]) : null;
        previewItemLabel.textContent = firstDef
          ? `${en ? firstDef.nameEn : firstDef.name}${ids.length > 1 ? ` +${ids.length - 1}` : ''}`
          : en
            ? 'Dress it up!'
            : '¡Vístela con los regalos!';
      }
    }

    const activeGiftKey = getPassGiftKey(passPreviewItem);
    for (const giftCard of bodyEl.querySelectorAll('[data-pass-card-gift]')) {
      const key = giftCard.dataset.passCardGift;
      const isPetCard = Boolean(key && key.startsWith('pet:'));
      const isPrev = isPetCard
        ? !passPreviewItem && key === `pet:${activePassPetId}`
        : Boolean(key && activeGiftKey === key);
      giftCard.classList.toggle('is-previewing', isPrev);
      const tryBtn = giftCard.querySelector('[data-pass-try-gift]');
      if (tryBtn) {
        tryBtn.classList.toggle('is-trying', isPrev);
        tryBtn.textContent = isPetCard
          ? isPrev
            ? en ? 'Selected' : 'Puesta'
            : en ? 'Use' : 'Poner'
          : isPrev
            ? en ? 'Trying' : 'Probando'
            : en ? 'Try' : 'Probar';
      }
    }

    for (const card of bodyEl.querySelectorAll('[data-pass-card-id]')) {
      const accId = card.dataset.passCardId;
      const accPreviewTap = card.querySelector('[data-pass-try-tap]');
      if (accPreviewTap && getAccessoryDef(accId)) {
        accPreviewTap.innerHTML = renderAccessoryPreviewSvg(accId, 60, { speciesId: activePassPetId });
      }
    }

    for (const card of bodyEl.querySelectorAll('[data-pass-card-id]')) {
      const accId = card.dataset.passCardId;
      const def = getAccessoryDef(accId);
      if (!def) continue;
      const previewing = passPreviewEquipped[def.category] === def.id;
      const owned = state.ownedAccessories.includes(def.id);
      const equipped = state.equippedAccessories[def.category] === def.id;
      card.classList.toggle('is-previewing', previewing);
      card.classList.toggle('is-equipped', owned && equipped);
      card.classList.toggle('is-pass-locked', !unlocked && !owned);

      const actionWrap = card.querySelector('.m3d-acc-card-action');
      if (actionWrap) {
        actionWrap.innerHTML = renderPassCardActionHtml(def, { unlocked, claimed, owned, equipped, previewing, en });
        actionWrap.querySelector('[data-pass-try]')?.addEventListener('click', () => {
          togglePassPreview(def);
          updatePassInPlace('is-petted');
        });
        actionWrap.querySelector('[data-pass-equip]')?.addEventListener('click', () => {
          if (!owned) return;
          commit(equipAccessory(state, def.category, def.id), {
            inPlace: 'pass',
            animClass: 'is-petted',
          });
        });
      }
    }

    applyStageIdleClasses(stage, passPreviewAnimId);

    for (const card of bodyEl.querySelectorAll('[data-pass-anim-id]')) {
      const animId = card.dataset.passAnimId;
      const def = getPetAnimationDef(animId);
      if (!def) continue;
      const owned = (state.ownedAnimations || []).includes(def.id);
      const equipped = (state.equippedAnimations || []).includes(def.id);
      const previewing = passPreviewAnimId === def.id;
      card.classList.toggle('is-previewing', previewing);
      card.classList.toggle('is-equipped', owned && equipped);
      card.classList.toggle('is-pass-locked', !unlocked && !owned);
      const actionWrap = card.querySelector('.m3d-acc-card-action');
      if (actionWrap) {
        actionWrap.innerHTML = renderPassAnimActionHtml(def, { unlocked, claimed, owned, equipped, previewing, en });
        wirePassAnimActionWrap(actionWrap, def, en);
      }
    }

    if (animClass && !customMode) replayClass(stage, animClass);
  };

  const commit = (nextState, { inPlace = null, animClass = '' } = {}) => {
    saveStateOnly(nextState);
    void checkStreakNotifications(state, { en: isEn() });
    if (modal.hidden) return;
    if (inPlace === 'pet' && activeTab === 'pet') {
      updatePetShowcaseInPlace(animClass);
    } else if (inPlace === 'shop' && activeTab === 'shop') {
      updateShopInPlace(animClass);
    } else if (inPlace === 'pass' && activeTab === 'pass') {
      updatePassInPlace(animClass);
    } else {
      renderActiveTab();
    }
  };

  const maybeShowPendingLoss = () => {
    if (!state.streakLostPending) return false;
    showStreakLostAnimation({
      state,
      lostDays: state.streakLostPending.lostDays,
      onDone: () => commit(acknowledgeStreakLoss(state)),
    });
    return true;
  };

  let heartsJustRevealed = false;
  let heartsPreviewForce = false;
  let heartsPreviewTimer = 0;
  let milestoneActive = false;

  const setCinMenuOpen = (open) => {
    if (!cinMenuPopoverEl || !cinMenuBtnEl) return;
    cinMenuPopoverEl.hidden = !open;
    cinMenuBtnEl.setAttribute('aria-expanded', open ? 'true' : 'false');
    cinMenuBtnEl.classList.toggle('is-open', Boolean(open));
  };

  const triggerHeartsBannerPreview = () => {
    if (heartsPreviewTimer) clearTimeout(heartsPreviewTimer);
    heartsPreviewForce = true;
    heartsJustRevealed = true;
    if (activeTab === 'shop') {
      clearShopPreview();
      clearShopProfilePreview();
    }
    if (activeTab === 'pass') {
      clearPassPreview();
    }
    activeTab = 'streak';
    renderActiveTab();
    toast(
      isEn()
        ? 'Previewing hearts unlock animation (streak unchanged)'
        : 'Vista previa de corazones (tu racha no cambia)'
    );
    heartsPreviewTimer = setTimeout(() => {
      heartsPreviewTimer = 0;
      heartsJustRevealed = false;
      heartsPreviewForce = false;
      if (!modal.hidden && activeTab === 'streak') {
        renderActiveTab();
      }
    }, 3600);
  };

  let cinPreviewAsMade = false;

  const getCinPreviewState = () => {
    if (!cinPreviewAsMade) return state;
    const madeUid = '__preview_made_active__';
    return {
      ...state,
      activePetUid: madeUid,
      pets: [
        { uid: madeUid, speciesId: 'made3d_icon', nickname: 'Made', rarity: 'legendary' },
        ...(Array.isArray(state?.pets) ? state.pets : []),
      ],
    };
  };

  const runCinPreview = (kind) => {
    setCinMenuOpen(false);
    if (kind === 'hearts_pop') {
      triggerHeartsBannerPreview();
      return;
    }
    if (milestoneActive) return;
    milestoneActive = true;
    const previewState = getCinPreviewState();
    const finishPreview = () => {
      milestoneActive = false;
    };
    if (kind === 'day10') {
      showDay10HeartsCinematic({ state: previewState, onDone: finishPreview });
    } else if (kind === 'day5') {
      showMilestoneCelebrationCinematic({
        state: previewState,
        day: 5,
        kind: 'day5',
        heartsRefilled: false,
        onDone: finishPreview,
      });
    } else if (kind === 'day15') {
      showMilestoneCelebrationCinematic({
        state: previewState,
        day: 15,
        kind: 'every5',
        heartsRefilled: false,
        onDone: finishPreview,
      });
    } else if (kind === 'day20_repair') {
      showHeartsRefillCinematic({
        state: previewState,
        day: 20,
        heartsBefore: 1,
        onDone: finishPreview,
      });
    } else if (kind === 'day20_intact') {
      showHeartsRefillCinematic({
        state: previewState,
        day: 20,
        heartsBefore: MAX_STREAK_HEARTS,
        onDone: finishPreview,
      });
    } else {
      milestoneActive = false;
    }
  };

  const maybeShowPendingMilestone = (onDone) => {
    if (!state.pendingMilestone || milestoneActive) return false;
    const ms = state.pendingMilestone;
    milestoneActive = true;
    showStreakMilestoneCinematic({
      state,
      milestone: ms,
      onDone: ({ revealHearts } = {}) => {
        milestoneActive = false;
        const willReveal = Boolean(revealHearts || ms.kind === 'day10_hearts');
        if (willReveal) heartsJustRevealed = true;
        commit(acknowledgeStreakMilestone(state, { revealHearts: willReveal }));
        if (willReveal) {
          toast(
            isEn()
              ? '3 streak hearts unlocked and ready!'
              : '¡3 corazones de racha desbloqueados y visibles!'
          );
          setTimeout(() => {
            heartsJustRevealed = false;
          }, 1200);
        }
        onDone?.();
      },
    });
    return true;
  };

  const maybeShowFirstPetWelcome = (onDone) => {
    if (!shouldShowFirstPetWelcome()) return false;
    showFirstPetWelcomeAnimation({
      state,
      onDone,
    });
    return true;
  };

  const handlePetTap = () => {
    const prevCoins = state.coins;
    const res = petCompanion(state);
    const inPlaceTarget = activeTab === 'shop' ? 'shop' : activeTab === 'pass' ? 'pass' : 'pet';
    commit(res.state, {
      inPlace: inPlaceTarget,
      animClass: 'is-petted',
    });
    const stageEl = bodyEl.querySelector(
      activeTab === 'shop' ? '#m3d-shop-stage' : activeTab === 'pass' ? '#m3d-pass-stage' : '#m3d-pet-stage'
    );
    const overrideAnimId =
      activeTab === 'shop' ? shopPreviewAnimId : activeTab === 'pass' ? passPreviewAnimId : null;
    const overrideDef = overrideAnimId ? getPetAnimationDef(overrideAnimId) : null;
    const petAnims = getEquippedAnimationsByTrigger(state, 'pet');
    const chosenAnim =
      overrideDef && overrideDef.trigger === 'pet'
        ? overrideDef
        : petAnims.length
          ? petAnims[petReactionCursor++ % petAnims.length]
          : null;
    const burst = stageEl?.querySelector('.m3d-pet-burst-layer') || bodyEl.querySelector('.m3d-pet-burst-layer');
    if (chosenAnim) {
      playOneShotPetAnimation(stageEl, chosenAnim, { burst: true });
    } else {
      spawnHeartPop(burst, '♥', false);
    }
    if (res.coinsAwarded > 0) {
      setTimeout(() => spawnHeartPop(burst, `+${res.coinsAwarded}`, true), 110);
      flyCoinsToCounter(stageEl || burst, res.coinsAwarded, prevCoins, res.state.coins);
    }
  };

  const cycleOwnedPet = (dir) => {
    if (!state.pets || state.pets.length <= 1) return;
    const idx = Math.max(0, state.pets.findIndex((p) => p.uid === state.activePetUid));
    const nextIdx = (idx + dir + state.pets.length) % state.pets.length;
    commit(setActivePet(state, state.pets[nextIdx].uid), {
      inPlace: 'pet',
      animClass: dir > 0 ? 'is-swap-right' : 'is-swap-left',
    });
  };

  const handleRandomizeLook = (en) => {
    const res = randomizeOwnedLook(state);
    if (!res.ok) {
      toast(
        en
          ? 'Buy or unlock at least one accessory first to randomize looks!'
          : '¡Compra o desbloquea al menos un accesorio para crear looks al azar!',
        true
      );
      return;
    }
    commit(res.state, {
      inPlace: activeTab === 'shop' ? 'shop' : 'pet',
      animClass: 'is-shuffling',
    });
    spawnHeartPop(bodyEl.querySelector('.m3d-pet-burst-layer'), '✦', true);
  };

  const renderWardrobeClothesGridHtml = (speciesId, en) => {
    if (activeWardrobeCat === 'anim') {
      const ownedAnimSet = new Set(state.ownedAnimations || []);
      const ownedAnims = PET_ANIMATIONS.filter(
        (a) => ownedAnimSet.has(a.id) && a.trigger === activeWardrobeAnimState
      );
      if (!ownedAnims.length) {
        const stLabel = getAnimTriggerLabel(activeWardrobeAnimState, en);
        return `
          <div class="m3d-wardrobe-empty">
            <p>${en ? `No "${escapeHtml(stLabel)}" animations yet. Grab some in the Shop!` : `Aún no tienes animaciones de "${escapeHtml(stLabel)}". ¡Consíguelas en la Tienda!`}</p>
            <button type="button" class="m3d-action-btn is-primary" id="m3d-wardrobe-go-anim-shop-btn">${en ? 'Go to Animations' : 'Ir a Animaciones'}</button>
          </div>
        `;
      }
      const equippedSet = new Set(getEquippedAnimationIdsForState(state, activeWardrobeAnimState));
      return ownedAnims
        .map((anim) => {
          const equipped = equippedSet.has(anim.id);
          const rar = getRarityMeta(anim.rarity);
          return `
            <div class="m3d-shop-card is-acc-card is-anim-card ${equipped ? 'is-equipped' : ''}" data-wardrobe-anim-id="${escapeHtml(anim.id)}">
              <div class="m3d-acc-preview-tap" data-wardrobe-play-anim="${escapeHtml(anim.id)}" title="${en ? 'Tap to preview' : 'Toca para ver'}">
                ${renderAnimationPreviewSvg(anim.id, 58)}
              </div>
              <strong style="font-size:12.5px;">${escapeHtml(en ? anim.nameEn : anim.name)}</strong>
              <div class="m3d-anim-badges-row">
                <span class="m3d-rarity-tag" style="color:${rar.color}; background:${rar.bg}; border-color:${rar.border}; font-size:9px; padding:1px 6px;">
                  ${escapeHtml(en ? rar.labelEn : rar.label)}
                </span>
                <span class="m3d-anim-trigger-tag is-trigger-${escapeHtml(anim.trigger)}">${escapeHtml(getAnimTriggerLabel(anim.trigger, en))}</span>
              </div>
              <div class="m3d-acc-card-action has-try">
                <button type="button" class="m3d-action-btn m3d-try-btn" data-wardrobe-play-anim="${escapeHtml(anim.id)}">${en ? 'Play' : 'Ver'}</button>
                <button type="button" class="m3d-action-btn ${equipped ? '' : 'is-primary'}" data-wardrobe-equip-anim="${escapeHtml(anim.id)}">
                  ${equipped ? (en ? 'Remove' : 'Quitar') : (en ? 'Equip' : 'Equipar')}
                </button>
              </div>
            </div>
          `;
        })
        .join('');
    }

    const ownedSet = new Set(state.ownedAccessories || []);
    const ownedInCat = ACCESSORIES.filter((a) => a.category === activeWardrobeCat && ownedSet.has(a.id));
    if (!ownedInCat.length) {
      return `
        <div class="m3d-wardrobe-empty">
          <p>${en ? 'No owned items in this category yet.' : 'Aún no tienes prendas en esta categoría.'}</p>
          <button type="button" class="m3d-action-btn is-primary" id="m3d-wardrobe-go-shop-btn">${en ? 'Go to Shop' : 'Ir a Tienda'}</button>
        </div>
      `;
    }
    return ownedInCat
      .map((acc) => {
        const equipped = state.equippedAccessories[acc.category] === acc.id;
        const accRar = getRarityMeta(acc.rarity);
        return `
          <div class="m3d-shop-card is-acc-card ${equipped ? 'is-equipped' : ''}" data-wardrobe-card-id="${escapeHtml(acc.id)}">
            ${renderAccessoryPreviewSvg(acc.id, 58, { speciesId })}
            <strong style="font-size:12.5px;">${escapeHtml(en ? acc.nameEn : acc.name)}</strong>
            <span class="m3d-rarity-tag" style="color:${accRar.color}; background:${accRar.bg}; border-color:${accRar.border}; font-size:9px; padding:1px 6px;">
              ${escapeHtml(en ? accRar.labelEn : accRar.label)}
            </span>
            <button type="button" class="m3d-action-btn ${equipped ? '' : 'is-primary'}" data-wardrobe-equip="${escapeHtml(acc.id)}" data-acc-cat="${escapeHtml(acc.category)}">
              ${equipped ? (en ? 'Remove' : 'Quitar') : (en ? 'Equip' : 'Equipar')}
            </button>
          </div>
        `;
      })
      .join('');
  };

  /**
   * Atuendo tab (same split layout as Tienda!):
   * - Portrait: active pet stage on top + sub-tabs & wardrobe below.
   * - Landscape: active pet stage on LEFT + sub-tabs & wardrobe on RIGHT.
   */
  const renderPetTab = (en) => {
    const isProfilesPane = activeWardrobePane === 'profiles';
    const { pet, species } = getActivePet(state);
    const rar = getRarityMeta(species.rarity);
    const mood = computePetMood(state);
    const moodInfo = MOOD_META[mood] || MOOD_META.normal;
    const activeIdx = Math.max(0, state.pets.findIndex((p) => p.uid === state.activePetUid));
    const hasMany = state.pets.length > 1;
    const ownedSet = new Set(state.ownedAccessories || []);
    const hasEquippedAny = Object.values(state.equippedAccessories || {}).some(Boolean);

    const subTabsHtml = `
      <div class="m3d-wardrobe-subtabs" role="tablist">
        <button type="button" class="m3d-cat-btn ${activeWardrobePane === 'clothes' ? 'is-active' : ''}" data-wardrobe-pane="clothes">${en ? 'Clothes' : 'Ropa'} (${state.ownedAccessories.length + (state.ownedAnimations?.length || 0)})</button>
        <button type="button" class="m3d-cat-btn ${activeWardrobePane === 'pets' ? 'is-active' : ''}" data-wardrobe-pane="pets">${en ? 'Pets' : 'Mascotas'} (${state.pets.length})</button>
        <button type="button" class="m3d-cat-btn ${isProfilesPane ? 'is-active' : ''}" data-wardrobe-pane="profiles">${en ? 'Profiles' : 'Perfiles'}</button>
        <button type="button" class="m3d-cat-btn ${activeWardrobePane === 'settings' ? 'is-active' : ''}" data-wardrobe-pane="settings">${en ? 'Settings' : 'Ajustes'}</button>
      </div>
    `;

    let viewerPaneHtml = '';
    let rightPaneContentHtml = '';

    if (isProfilesPane) {
      const reg = loadProfilesRegistry();
      const account = reg.account;
      const activeMeta = getActiveProfileMeta();
      const activeBannerDef = getProfileBannerDef(activeMeta.banner || 'banner_night');
      const canCreateMore = reg.profiles.length < account.unlockedSlots;
      const slotPrice = getProfileSlotPrice(account.unlockedSlots);
      const nameLen = String(activeMeta.name || '').length;

      viewerPaneHtml = `
        <div class="m3d-shop-stage m3d-wardrobe-stage is-profile-mode" id="m3d-pet-stage" aria-label="${en ? 'Active profile preview' : 'Vista previa de tu perfil'}">
          <div class="m3d-shop-profile-preview-card" id="m3d-wardrobe-pf-preview" style="background:${escapeHtml(activeBannerDef.css)}; border-color:${escapeHtml(activeMeta.color)};">
            ${renderBannerDecorSvg(activeMeta.banner || 'banner_night')}
            <div class="m3d-shop-profile-preview-avatar" style="background:${escapeHtml(activeMeta.color)};">
              ${renderProfileAvatarSvg(activeMeta.avatar, 64)}
            </div>
            <div class="m3d-shop-profile-preview-info">
              <strong id="m3d-wardrobe-pf-preview-name">${escapeHtml(activeMeta.name)}</strong>
              <span id="m3d-wardrobe-pf-preview-banner">${escapeHtml(en ? activeBannerDef.nameEn : activeBannerDef.name)}</span>
            </div>
          </div>
          <div class="m3d-shop-stage-caption">
            <strong>${en ? 'Active profile' : 'Perfil activo'}</strong>
            <span class="m3d-shop-color-label">${reg.profiles.length}/${account.unlockedSlots}</span>
          </div>
        </div>

        <div class="m3d-wardrobe-meta-bar is-profile-name-bar">
          <div class="m3d-wardrobe-pf-name-head">
            <label for="m3d-wardrobe-pf-name-input">${en ? 'Your name' : 'Tu nombre'}</label>
            <span class="m3d-wardrobe-pf-char-count" id="m3d-wardrobe-pf-char-count">${nameLen}/25</span>
          </div>
          <div class="m3d-rename-row m3d-wardrobe-pf-name-row">
            <input
              type="text"
              id="m3d-wardrobe-pf-name-input"
              class="m3d-rename-input"
              maxlength="25"
              value="${escapeHtml(activeMeta.name)}"
              placeholder="${en ? 'Your name...' : 'Tu nombre...'}"
              autocomplete="off"
              autocorrect="off"
              spellcheck="false"
            />
            <button type="button" class="m3d-action-btn is-primary" id="m3d-wardrobe-pf-name-save">${en ? 'Save' : 'Guardar'}</button>
          </div>
        </div>
      `;

      const profilesListHtml = reg.profiles
        .map((p) => {
          const isAct = p.id === reg.activeProfileId;
          const bDef = getProfileBannerDef(p.banner);
          return `
            <div class="m3d-profile-item has-banner ${isAct ? 'is-active' : ''}" data-wpf-row="${escapeHtml(p.id)}" style="background:${escapeHtml(bDef.css)};">
              ${renderBannerDecorSvg(p.banner)}
              <div class="m3d-profile-item-avatar" style="background:${escapeHtml(p.color)};">${renderProfileAvatarSvg(p.avatar, 36)}</div>
              <div class="m3d-profile-item-info">
                <div class="m3d-profile-item-top">
                  <strong>${escapeHtml(p.name)}</strong>
                  ${isAct ? `<span class="m3d-profile-active-tag">${en ? 'Active' : 'Activo'}</span>` : ''}
                </div>
                <span class="m3d-profile-item-meta">
                  <span class="m3d-pf-meta-chip">${SVG_FLAME}${p.totalStreak}</span>
                  <span class="m3d-pf-meta-chip">${SVG_STAR_SM}${p.coins}</span>
                  <span class="m3d-pf-meta-chip">${SVG_PAW}${p.petsCount}</span>
                </span>
              </div>
              <div class="m3d-profile-item-actions">
                ${
                  !isAct
                    ? `<button type="button" class="m3d-action-btn is-primary" data-wpf-use="${escapeHtml(p.id)}">${en ? 'Use' : 'Usar'}</button>`
                    : ''
                }
              </div>
            </div>
          `;
        })
        .join('');

      rightPaneContentHtml = `
        <div class="m3d-shop-scroll-area">
          <div class="m3d-wardrobe-profiles-box">
            <div class="m3d-wardrobe-pf-toolbar">
              <span class="m3d-pf-section-label">${en ? 'Switch profile' : 'Cambiar perfil'}</span>
              <div class="m3d-wardrobe-pf-toolbar-actions">
                <button type="button" class="m3d-action-btn" id="m3d-wardrobe-pf-manage-btn">${SVG_EDIT}<span>${canCreateMore ? (en ? 'Manage / New' : 'Gestionar / Nuevo') : (en ? 'Manage' : 'Gestionar')}</span></button>
                ${
                  !canCreateMore && reg.profiles.length < MAX_PROFILES
                    ? `<button type="button" class="m3d-action-btn is-primary" id="m3d-wardrobe-pf-buy-slot-btn">${SVG_UNLOCK}<span>✦ ${slotPrice}</span></button>`
                    : ''
                }
              </div>
            </div>
            <div class="m3d-wardrobe-pf-list">${profilesListHtml}</div>

            <div class="m3d-pf-section-label">${en ? 'Banner' : 'Banner'}</div>
            <div class="m3d-pf-banner-grid">
              ${PROFILE_BANNERS.map((b) => {
                const owned = account.ownedBanners.includes(b.id);
                const selected = (activeMeta.banner || 'banner_night') === b.id;
                return `<button type="button" class="m3d-pf-banner-opt ${selected ? 'is-selected' : ''} ${!owned ? 'is-locked' : ''}" data-wpf-banner="${escapeHtml(b.id)}" data-wpf-owned="${owned ? '1' : '0'}" style="background:${escapeHtml(b.css)};" title="${escapeHtml(en ? b.nameEn : b.name)}">${renderBannerDecorSvg(b.id)}${owned ? '' : `<span class="m3d-pf-lock-badge">${b.passOnly ? SVG_SNOWFLAKE : SVG_LOCK}</span>`}</button>`;
              }).join('')}
            </div>

            <div class="m3d-pf-section-label">${en ? 'Avatar' : 'Avatar'}</div>
            <div class="m3d-profile-picker-row">
              ${PROFILE_AVATAR_ITEMS.map((av) => {
                const owned = account.ownedAvatars.includes(av.id);
                const selected = activeMeta.avatar === av.emoji || activeMeta.avatar === av.id;
                return `<button type="button" class="m3d-pf-avatar-opt ${selected ? 'is-selected' : ''} ${!owned ? 'is-locked' : ''}" data-wpf-avatar="${escapeHtml(av.emoji)}" data-wpf-owned="${owned ? '1' : '0'}" title="${escapeHtml(en ? av.nameEn : av.name)}">${renderProfileAvatarSvg(av.id, 28)}${owned ? '' : `<i class="m3d-pf-mini-lock">${av.passOnly ? SVG_SNOWFLAKE : SVG_LOCK}</i>`}</button>`;
              }).join('')}
            </div>

            <div class="m3d-pf-section-label">${en ? 'Color' : 'Color'}</div>
            <div class="m3d-profile-picker-row is-colors">
              ${PROFILE_COLORS.map(
                (col) => `<button type="button" class="m3d-pf-color-opt ${activeMeta.color === col ? 'is-selected' : ''}" data-wpf-color="${escapeHtml(col)}" style="background:${escapeHtml(col)};" aria-label="${escapeHtml(col)}"></button>`
              ).join('')}
            </div>
          </div>
        </div>
      `;
    } else {
      viewerPaneHtml = `
        <div class="m3d-shop-stage m3d-wardrobe-stage is-rarity-${rar.id}" id="m3d-pet-stage" role="button" tabindex="0" aria-label="${en ? 'Pet your companion' : 'Acariciar mascota'}" style="--rar-color:${rar.color}; --rar-glow:${rar.glow}; --rar-border:${rar.border};">
          <div class="m3d-wardrobe-stage-top">
            <button
              type="button"
              class="m3d-stage-corner-btn m3d-wardrobe-rand-btn"
              id="m3d-pet-randomize-btn"
              title="${en ? 'Random look with owned accessories' : 'Look al azar con tus prendas'}"
              aria-label="${en ? 'Random look' : 'Look al azar'}"
            >
              ${SVG_SHUFFLE}
              <span>${en ? 'Random' : 'Al azar'}</span>
            </button>

            <div class="m3d-wardrobe-stage-hud">
              <div class="m3d-wardrobe-hud-row">
                <strong class="m3d-pet-name">${escapeHtml(pet.nickname)}</strong>
                <span class="m3d-mood-line">
                  <span class="m3d-mood-dot" style="background:${moodInfo.color};"></span>
                  <span class="m3d-mood-text"><strong>${escapeHtml(en ? moodInfo.labelEn : moodInfo.label)}</strong> · ${Math.round(state.happiness)}%</span>
                </span>
              </div>
              <div class="m3d-happiness-bar"><div class="m3d-happiness-fill" style="width:${Math.round(state.happiness)}%;"></div></div>
            </div>

            <span class="m3d-rarity-tag m3d-wardrobe-stage-rarity" style="color:${rar.color}; background:${rar.bg}; border-color:${rar.border};">
              ${escapeHtml(en ? rar.labelEn : rar.label)}
            </span>
          </div>

          <div class="m3d-pet-burst-layer"></div>
          <div class="m3d-stage-pedestal" aria-hidden="true"></div>

          <button
            type="button"
            class="m3d-stage-nav-btn is-prev"
            id="m3d-pet-prev-btn"
            ${hasMany ? '' : 'disabled'}
            aria-label="${en ? 'Previous pet' : 'Mascota anterior'}"
          >
            ${SVG_CHEVRON_LEFT}
          </button>

          <div class="m3d-stage-pet-figure ${getStageIdleAnimClasses().join(' ')}">
            ${renderPetSvg(species.id, { size: 136, mood, equipped: state.equippedAccessories })}
          </div>

          <button
            type="button"
            class="m3d-stage-nav-btn is-next"
            id="m3d-pet-next-btn"
            ${hasMany ? '' : 'disabled'}
            aria-label="${en ? 'Next pet' : 'Siguiente mascota'}"
          >
            ${SVG_CHEVRON_RIGHT}
          </button>

          <div class="m3d-wardrobe-stage-foot">
            <span class="m3d-stage-counter">${activeIdx + 1} / ${state.pets.length}</span>
            <span class="m3d-pet-stage-hint">${en ? 'Tap or swipe to pet' : 'Toca o desliza para acariciar'}</span>
          </div>
        </div>
      `;

      if (activeWardrobePane === 'clothes') {
        const ownedAnimCount = (state.ownedAnimations || []).length;
        const catsHtml = [
          ...ACCESSORY_CATEGORIES.map((c) => {
            const count = ACCESSORIES.filter((a) => a.category === c.id && ownedSet.has(a.id)).length;
            return `
              <button type="button" class="m3d-cat-btn ${activeWardrobeCat === c.id ? 'is-active' : ''}" data-wardrobe-cat="${escapeHtml(c.id)}">
                <span>${escapeHtml(en ? c.labelEn : c.label)}</span>
                <span class="m3d-cat-count">${count}</span>
              </button>
            `;
          }),
          `<button type="button" class="m3d-cat-btn ${activeWardrobeCat === 'anim' ? 'is-active' : ''}" data-wardrobe-cat="anim">
            <span>${en ? 'Animations' : 'Animaciones'}</span>
            <span class="m3d-cat-count">${ownedAnimCount}</span>
          </button>`,
        ].join('');
        const isAnimCat = activeWardrobeCat === 'anim';
        const hasEquippedAnimsInState = getEquippedAnimationIdsForState(state, activeWardrobeAnimState).length > 0;
        const activeStateLabel = getAnimTriggerLabel(activeWardrobeAnimState, en);
        rightPaneContentHtml = `
          <div class="m3d-shop-cat-strip" role="tablist">${catsHtml}</div>
          <div class="m3d-shop-scroll-area">
            ${isAnimCat ? `<div id="m3d-wardrobe-anim-state-tabs-wrap">${renderAnimStateTabsHtml(activeWardrobeAnimState, 'wardrobe', en)}</div>` : ''}
            ${isAnimCat ? `<div id="m3d-wardrobe-anim-slots-wrap">${renderAnimSlotsBarHtml(en, activeWardrobeAnimState)}</div>` : ''}
            ${
              !isAnimCat && hasEquippedAny
                ? `<div class="m3d-wardrobe-clear-row"><button type="button" class="m3d-action-btn" id="m3d-wardrobe-clear-all-btn">${en ? 'Unequip all' : 'Quitar todo'}</button></div>`
                : isAnimCat && hasEquippedAnimsInState
                  ? `<div class="m3d-wardrobe-clear-row"><button type="button" class="m3d-action-btn" id="m3d-wardrobe-clear-anims-btn">${en ? `Clear ${escapeHtml(activeStateLabel)}` : `Quitar de ${escapeHtml(activeStateLabel)}`}</button></div>`
                  : ''
            }
            <div class="m3d-shop-grid" id="m3d-wardrobe-clothes-grid">${renderWardrobeClothesGridHtml(species.id, en)}</div>
          </div>
        `;
      } else if (activeWardrobePane === 'pets') {
        const petCards = state.pets
          .map((p) => {
            const sp = getPetSpecies(p.speciesId);
            const spRar = getRarityMeta(sp.rarity);
            const isAct = p.uid === state.activePetUid;
            return `
              <button
                type="button"
                class="m3d-pet-card is-catalog-card ${isAct ? 'is-active' : ''}"
                data-quick-pet-uid="${escapeHtml(p.uid)}"
                style="--rar-color:${spRar.color}; --rar-glow:${spRar.glow};"
              >
                ${isAct ? `<span class="m3d-card-active-badge">${en ? 'Active' : 'Activa'}</span>` : ''}
                ${renderPetSvg(sp.id, {
                  size: 58,
                  mood: isAct ? mood : 'happy',
                  equipped: isAct ? state.equippedAccessories : {},
                  hideAura: !isAct,
                  static: true,
                })}
                <span class="m3d-pet-card-name">${escapeHtml(p.nickname)}</span>
                <span class="m3d-rarity-tag" style="color:${spRar.color}; background:${spRar.bg}; border-color:${spRar.border}; font-size:9px; padding:1px 6px;">
                  ${escapeHtml(en ? spRar.labelEn : spRar.label)}
                </span>
              </button>
            `;
          })
          .join('');
        rightPaneContentHtml = `
          <div class="m3d-wardrobe-pets-toolbar">
            <button type="button" class="m3d-action-btn is-primary" id="m3d-open-my-pets-btn">
              ${SVG_GRID}
              <span id="m3d-open-my-pets-label">${en ? 'View my pets' : 'Ver mis mascotas'} (${state.pets.length})</span>
            </button>
          </div>
          <div class="m3d-shop-scroll-area">
            <div class="m3d-pets-grid">${petCards}</div>
          </div>
        `;
      } else {
        rightPaneContentHtml = `
          <div class="m3d-shop-scroll-area">
            <div class="m3d-wardrobe-settings-box">
              <p class="m3d-pet-desc">${escapeHtml(en ? species.descEn : species.desc)}</p>
              <div class="m3d-rename-row">
                <input
                  type="text"
                  id="m3d-pet-rename-input"
                  class="m3d-rename-input"
                  maxlength="24"
                  value="${escapeHtml(pet.nickname)}"
                  placeholder="${en ? 'Pet name' : 'Nombre de la mascota'}"
                  autocomplete="off"
                  autocorrect="off"
                  spellcheck="false"
                />
                <button type="button" class="m3d-action-btn" id="m3d-pet-rename-btn">${en ? 'Rename' : 'Renombrar'}</button>
              </div>
              <div class="m3d-pet-toggles-stack">
                <label class="m3d-toggle-row">
                  <input type="checkbox" id="m3d-toggle-floating-pet" ${state.floatingEnabled ? 'checked' : ''} />
                  <span>${en ? 'Show floating pet' : 'Mostrar mascota flotante'}</span>
                </label>
                <label class="m3d-toggle-row">
                  <input type="checkbox" id="m3d-toggle-streak-notifs" ${areStreakNotificationsEnabled() ? 'checked' : ''} />
                  <span>${en ? 'Streak reminders' : 'Recordatorios'}</span>
                </label>
              </div>
              <button type="button" class="m3d-action-btn" id="m3d-open-my-pets-btn">
                ${SVG_GRID}
                <span id="m3d-open-my-pets-label">${en ? 'View my pets' : 'Ver mis mascotas'} (${state.pets.length})</span>
              </button>
            </div>
          </div>
        `;
      }
    }

    return `
      <div class="m3d-shop-layout m3d-wardrobe-layout">
        <div class="m3d-shop-viewer-pane">
          ${viewerPaneHtml}
        </div>

        <div class="m3d-shop-items-pane">
          ${subTabsHtml}
          ${rightPaneContentHtml}
        </div>
      </div>
    `;
  };

  const renderStreakTab = (en) => {
    const evalRes = evaluateDailyStatus(state);
    const claimable = evalRes.status !== 'claimed';
    const nextSlot = getNextRewardSlot(state);
    const claimedSet = new Set(state.cycleClaimedSlots || []);

    const pendingChests = Array.isArray(state.chests) ? state.chests : [];
    const pendingChestsHtml = pendingChests.length
      ? `
        <div class="m3d-pending-chests">
          ${pendingChests
            .map((entry) => {
              const def = getChestDef(entry.chestId) || getChestDef('chest_normal');
              const rar = getRarityMeta(def.rarity);
              return `
                <div class="m3d-pending-chest-card is-${escapeHtml(def.id)}" style="--rar-color:${rar.color}; --rar-border:${rar.border}; --rar-glow:${rar.glow};">
                  ${renderChestSvg(def.id, { size: 54, idle: true })}
                  <div class="m3d-pending-chest-meta">
                    <strong>${escapeHtml(en ? def.nameEn : def.name)}</strong>
                    <span>${def.giftCount} ${en ? 'mystery gifts' : 'regalos misteriosos'}</span>
                  </div>
                  <button type="button" class="m3d-action-btn is-primary" data-open-chest="${escapeHtml(entry.uid)}">
                    ${en ? 'Open!' : '¡Abrir!'}
                  </button>
                </div>
              `;
            })
            .join('')}
        </div>
      `
      : '';

    const daysHtml = state.cycleRewards
      .map((r) => {
        const isClaimed = claimedSet.has(r.slot);
        const isToday = claimable && r.slot === nextSlot;
        const chestClass = r.chestId ? ` is-chest-node is-${r.chestId}` : '';
        const badgeText = isClaimed
          ? en ? 'Claimed' : 'Listo'
          : isToday
            ? en ? 'Today' : 'Hoy'
            : r.chestId
              ? en ? 'Secret chest' : 'Cofre'
              : r.streakDay % 3 === 0
                ? en ? 'Special x3' : 'Especial ×3'
                : r.special
                  ? en ? 'Bonus' : 'Bonus'
                  : en ? 'Daily' : 'Diario';

        const iconHtml =
          r.chestId
            ? renderChestSvg(r.chestId, { size: 48, idle: !isClaimed })
            : r.eggId
              ? renderEggSvg(r.eggId, { size: 42 })
              : r.accessoryId
                ? renderAccessoryPreviewSvg(r.accessoryId, 42, { speciesId: getActivePet(state).species.id })
                : `<div style="height:42px;display:flex;align-items:center;justify-content:center;font-size:22px;color:#fbbf24;">✦</div>`;

        return `
          <div class="m3d-day-node ${r.special ? 'is-special' : ''}${chestClass} ${isClaimed ? 'is-claimed' : ''} ${isToday ? 'is-today' : ''}">
            <span class="m3d-day-num">${en ? 'Day' : 'Día'} ${r.streakDay}</span>
            ${iconHtml}
            <span class="m3d-day-reward-label">${escapeHtml(en ? r.labelEn : r.label)}</span>
            <span class="m3d-day-badge">${escapeHtml(badgeText)}</span>
          </div>
        `;
      })
      .join('');

    const heartsCount = heartsPreviewForce
      ? MAX_STREAK_HEARTS
      : Math.min(MAX_STREAK_HEARTS, Math.max(0, Math.floor(Number(state.streakHearts) || 0)));
    const showHeartsBadge = Boolean(state.heartsRevealed || heartsPreviewForce);
    const nextHeartsResetDay = (Math.floor(state.totalStreak / STREAK_HEARTS_RESET_EVERY_DAYS) + 1) * STREAK_HEARTS_RESET_EVERY_DAYS;
    const heartsIconsHtml = Array.from({ length: MAX_STREAK_HEARTS }, (_, i) => {
      const filled = i < heartsCount;
      return `
        <svg class="m3d-streak-heart ${filled ? 'is-full' : 'is-empty'}" viewBox="0 0 20 20" width="15" height="15" aria-hidden="true">
          <path d="M10 17.2s-6.8-4.2-8.2-8.1C.8 6.2 2.7 3.5 5.6 3.5c1.7 0 3.3.9 4.4 2.4 1.1-1.5 2.7-2.4 4.4-2.4 2.9 0 4.8 2.7 3.8 5.6-1.4 3.9-8.2 8.1-8.2 8.1z" />
        </svg>
      `;
    }).join('');
    const heartsText = en
      ? `${heartsCount}/${MAX_STREAK_HEARTS} · Refill: Day ${nextHeartsResetDay}`
      : `${heartsCount}/${MAX_STREAK_HEARTS} · Se restablecen: Día ${nextHeartsResetDay}`;
    const heartsRowHtml = showHeartsBadge
      ? `
          <div class="m3d-streak-hearts-row${heartsJustRevealed ? ' is-just-revealed' : ''}" title="${en ? 'Save your streak up to 3 times. Refills every 10 days.' : 'Protege tu racha hasta 3 veces. Se restablecen cada 10 días.'}">
            <span class="m3d-streak-hearts-icons">${heartsIconsHtml}</span>
            <span class="m3d-streak-hearts-label">${escapeHtml(heartsText)}</span>
          </div>`
      : '';

    return `
      <div class="m3d-streak-banner">
        <div>
          <div class="m3d-streak-big">🔥 ${state.totalStreak} ${en ? (state.totalStreak === 1 ? 'day' : 'days') : (state.totalStreak === 1 ? 'día' : 'días')}</div>
          <div class="m3d-streak-meta">
            ${en ? `Cycle #${state.cycleIndex} (rolling 7 days) · Best: ${state.bestStreak}d` : `Ciclo #${state.cycleIndex} (ruta móvil de 7 días) · Récord: ${state.bestStreak}d`}
          </div>
          ${heartsRowHtml}
        </div>
        <button type="button" class="m3d-action-btn is-primary" id="m3d-claim-daily-btn" ${claimable ? '' : 'disabled'}>
          ${claimable ? (en ? 'Claim today’s reward' : 'Reclamar recompensa de hoy') : (en ? 'Claimed today' : 'Ya reclamaste hoy')}
        </button>
      </div>
      ${pendingChestsHtml}
      <h4 class="m3d-section-title">
        <span>${en ? '7-Day Rolling Rewards' : 'Ruta de recompensas (7 días)'}</span>
        <span class="m3d-section-sub">${en ? 'Secret chest every 3 days' : 'Cofre secreto cada 3 días'}</span>
      </h4>
      <div class="m3d-days-track">${daysHtml}</div>
      <p class="m3d-streak-footnote">
        ${
          en
            ? 'Every 3rd day unlocks a Normal, Rare, or Legendary chest full of pets and accessories. Every 5 days the main mascots celebrate your streak and cheer you on. Reaching <strong>Day 10 grants 3 hearts</strong> that protect your streak automatically if you miss a day (refilling every 10 days). Missing a full day without hearts resets the streak.'
            : 'Cada 3 días desbloqueas un cofre Normal, Raro o Legendario lleno de mascotas y accesorios. Cada 5 días las mascotas principales celebran tu racha y te animan a seguir. Al llegar al <strong>Día 10 recibes 3 corazones</strong> que protegen tu racha automáticamente si faltas un día (y se restablecen cada 10 días). Si dejas pasar un día completo sin corazones, la racha se reinicia.'
        }
      </p>
    `;
  };

  const renderEggsTab = (en) => {
    const now = Date.now();
    const regularSpeciesIds = new Set(PET_SPECIES.filter((sp) => !sp.passOnly).map((sp) => sp.id));
    const ownedRegularSpeciesCount = new Set(
      state.pets.map((p) => p.speciesId).filter((id) => regularSpeciesIds.has(id))
    ).size;

    const incSlots = [];
    for (let i = 0; i < MAX_INCUBATOR_SLOTS; i++) {
      const slot = state.incubator[i];
      if (!slot) {
        incSlots.push(`
          <div class="m3d-inc-slot is-empty">
            <span>${en ? 'Empty incubator slot' : 'Ranura vacía'}</span>
            <small>${en ? 'Buy or place an egg' : 'Compra o coloca un huevo'}</small>
          </div>
        `);
        continue;
      }
      const def = getEggDef(slot.eggId);
      const total = Math.max(1, slot.finishAt - slot.startedAt);
      const rem = Math.max(0, slot.finishAt - now);
      const progress = Math.max(0, Math.min(1, 1 - rem / total));
      const ready = rem <= 0;
      const speedupCost = getIncubatorSpeedupCost(slot, now);

      incSlots.push(`
        <div class="m3d-inc-slot ${ready ? 'is-ready' : ''}">
          ${renderEggSvg(def.id, { size: 70, progress, ready })}
          <strong style="font-size:13px;">${escapeHtml(en ? def.nameEn : def.name)}</strong>
          <div class="m3d-inc-progress"><div class="m3d-inc-progress-fill" style="width:${Math.round(progress * 100)}%;"></div></div>
          <span class="m3d-section-sub" data-inc-countdown="${escapeHtml(slot.uid)}">${ready ? (en ? 'Ready to hatch!' : '¡Listo para eclosionar!') : formatRemainingMs(rem)}</span>
          <div class="m3d-inc-actions">
            ${
              ready
                ? `<button type="button" class="m3d-action-btn is-primary" data-hatch-slot="${escapeHtml(slot.uid)}">${en ? 'Hatch!' : '¡Eclosionar!'}</button>`
                : `<button type="button" class="m3d-action-btn" data-speedup-slot="${escapeHtml(slot.uid)}" ${state.coins < speedupCost ? 'disabled' : ''}>⚡ ${speedupCost} ${en ? 'now' : 'ya'}</button>`
            }
          </div>
        </div>
      `);
    }

    const invHtml = state.eggInventory.length
      ? `
        <h4 class="m3d-section-title">
          <span>${en ? 'Egg Bag' : 'Huevos guardados'}</span>
          <span class="m3d-section-sub">${state.eggInventory.length}</span>
        </h4>
        <div class="m3d-shop-grid">
          ${state.eggInventory
            .map((item) => {
              const def = getEggDef(item.eggId);
              const full = state.incubator.length >= MAX_INCUBATOR_SLOTS;
              return `
                <div class="m3d-shop-card">
                  ${renderEggSvg(def.id, { size: 56 })}
                  <strong style="font-size:12.5px;">${escapeHtml(en ? def.nameEn : def.name)}</strong>
                  <button type="button" class="m3d-action-btn is-primary" data-place-egg="${escapeHtml(item.uid)}" ${full ? 'disabled' : ''}>
                    ${full ? (en ? 'Full' : 'Llena') : (en ? 'Incubate' : 'Incubar')}
                  </button>
                </div>
              `;
            })
            .join('')}
        </div>
      `
      : '';

    const shopHtml = EGG_SHOP.map((egg) => {
      const oddsHtml = RARITY_ORDER.filter((r) => egg.odds[r] > 0)
        .map((r) => {
          const meta = getRarityMeta(r);
          return `<span style="color:${meta.color};">${escapeHtml((en ? meta.labelEn : meta.label).slice(0, 3))} ${egg.odds[r]}%</span>`;
        })
        .join('');
      const mins = Math.round(egg.durationMs / 60000);
      const timeLabel = mins >= 60 ? `${Math.round((mins / 60) * 10) / 10}h` : `${mins}m`;
      return `
        <div class="m3d-shop-card is-egg-card">
          ${renderEggSvg(egg.id, { size: 68 })}
          <strong style="font-size:13px;">${escapeHtml(en ? egg.nameEn : egg.name)}</strong>
          <small style="font-size:11px;color:#94a3b8;">${en ? 'Hatch time' : 'Incubación'}: ${timeLabel}</small>
          <div class="m3d-egg-odds">${oddsHtml}</div>
          <button type="button" class="m3d-action-btn is-primary" data-buy-egg="${escapeHtml(egg.id)}" ${state.coins < egg.price ? 'disabled' : ''}>
            ✦ ${egg.price}
          </button>
        </div>
      `;
    }).join('');

    return `
      <div class="m3d-eggs-top-bar">
        <div class="m3d-section-title" style="flex:1;">
          <span>${en ? 'Incubator' : 'Incubadora'}</span>
          <span class="m3d-section-sub">${state.incubator.length} / ${MAX_INCUBATOR_SLOTS}</span>
        </div>
        <button type="button" class="m3d-action-btn" id="m3d-open-full-catalog-btn">
          ${SVG_GRID}
          <span>${en ? 'Pet catalog' : 'Catálogo'} (${ownedRegularSpeciesCount}/${regularSpeciesIds.size})</span>
        </button>
      </div>
      <div class="m3d-incubator-slots">${incSlots.join('')}</div>
      ${invHtml}
      <h4 class="m3d-section-title">
        <span>${en ? 'Egg Shop' : 'Tienda de huevos'}</span>
        <span class="m3d-section-sub">${en ? 'Real-time hatch or coin speedup' : 'Tiempo real o acelera con monedas'}</span>
      </h4>
      <div class="m3d-shop-grid">${shopHtml}</div>
      <p style="margin:0;font-size:11.5px;color:#94a3b8;">
        ${
          en
            ? 'Eggs always prefer unowned pets first. If you already own them for that rarity, they drop an unowned accessory matching the egg tier!'
            : 'Los huevos siempre priorizan mascotas nuevas. Si ya tienes las de esa rareza, ¡te dan un accesorio nuevo acorde al nivel del huevo!'
        }
      </p>
    `;
  };

  const renderShopProfilesHtml = (en) => {
    const reg = loadProfilesRegistry();
    const account = reg.account;
    const slotPrice = getProfileSlotPrice(account.unlockedSlots);
    const shopBanners = PROFILE_BANNERS.filter((b) => !b.passOnly && b.price > 0);
    const shopAvatars = PROFILE_AVATAR_ITEMS.filter((a) => !a.passOnly && a.price > 0);

    const slotHtml = `
      <div class="m3d-shop-profile-slot-card">
        <div class="m3d-shop-profile-slot-left">
          <div class="m3d-shop-profile-slot-icon">${renderProfileSlotSvg(46)}</div>
          <div class="m3d-shop-profile-slot-copy">
            <strong>${en ? 'Extra Profile Slot' : 'Espacio de Perfil'}</strong>
            <span>${account.unlockedSlots} / ${MAX_PROFILES} ${en ? 'unlocked' : 'desbloqueados'}</span>
          </div>
        </div>
        ${
          account.unlockedSlots >= MAX_PROFILES
            ? `<span class="m3d-pass-ready-chip is-claimed">${SVG_CHECK} Max</span>`
            : `<button type="button" class="m3d-action-btn is-primary" id="m3d-shop-buy-slot" ${profilePurchaseBusy || state.coins < slotPrice ? 'disabled' : ''}>✦ ${slotPrice}</button>`
        }
      </div>
    `;

    const bannersHtml = shopBanners
      .map((b) => {
        const owned = account.ownedBanners.includes(b.id);
        const previewing = !owned && shopProfilePreview.banner === b.id;
        const bRar = getRarityMeta(b.rarity);
        return `
          <div class="m3d-shop-card is-acc-card is-profile-shop-card ${previewing ? 'is-previewing' : ''} ${owned ? 'is-owned-pf' : ''}" data-pf-banner-card="${escapeHtml(b.id)}">
            <div class="m3d-acc-preview-tap m3d-pf-swatch-tap" ${owned ? '' : `data-try-pf-banner="${escapeHtml(b.id)}"`} title="${en ? 'Tap to preview' : 'Toca para probar'}">
              <div class="m3d-pass-banner-swatch is-shop-swatch" style="background:${escapeHtml(b.css)};">${renderBannerDecorSvg(b.id)}</div>
            </div>
            <strong style="font-size:12px;">${escapeHtml(en ? b.nameEn : b.name)}</strong>
            <span class="m3d-rarity-tag" style="color:${bRar.color}; background:${bRar.bg}; border-color:${bRar.border}; font-size:9px; padding:1px 6px;">
              ${escapeHtml(en ? bRar.labelEn : bRar.label)}
            </span>
            <div class="m3d-acc-card-action ${owned ? '' : 'has-try'}">
              ${
                owned
                  ? `<span class="m3d-pass-ready-chip is-claimed">${SVG_CHECK} ${en ? 'Owned' : 'Tuyo'}</span>`
                  : `
                    <button type="button" class="m3d-action-btn m3d-try-btn ${previewing ? 'is-trying' : ''}" data-try-pf-banner-btn="${escapeHtml(b.id)}">
                      ${previewing ? (en ? 'Trying' : 'Probando') : (en ? 'Try' : 'Probar')}
                    </button>
                    <button type="button" class="m3d-action-btn is-primary" data-pf-buy-banner="${escapeHtml(b.id)}" ${profilePurchaseBusy || state.coins < b.price ? 'disabled' : ''}>✦ ${b.price}</button>
                  `
              }
            </div>
          </div>
        `;
      })
      .join('');

    const avatarsHtml = shopAvatars
      .map((a) => {
        const owned = account.ownedAvatars.includes(a.id);
        const previewing = !owned && shopProfilePreview.avatar === a.id;
        const aRar = getRarityMeta(a.rarity);
        return `
          <div class="m3d-shop-card is-acc-card is-profile-shop-card ${previewing ? 'is-previewing' : ''} ${owned ? 'is-owned-pf' : ''}" data-pf-avatar-card="${escapeHtml(a.id)}">
            <div class="m3d-acc-preview-tap" ${owned ? '' : `data-try-pf-avatar="${escapeHtml(a.id)}"`} title="${en ? 'Tap to preview' : 'Toca para probar'}">
              <div class="m3d-shop-avatar-art">${renderProfileAvatarSvg(a.id, 54)}</div>
            </div>
            <strong style="font-size:12px;">${escapeHtml(en ? a.nameEn : a.name)}</strong>
            <span class="m3d-rarity-tag" style="color:${aRar.color}; background:${aRar.bg}; border-color:${aRar.border}; font-size:9px; padding:1px 6px;">
              ${escapeHtml(en ? aRar.labelEn : aRar.label)}
            </span>
            <div class="m3d-acc-card-action ${owned ? '' : 'has-try'}">
              ${
                owned
                  ? `<span class="m3d-pass-ready-chip is-claimed">${SVG_CHECK} ${en ? 'Owned' : 'Tuyo'}</span>`
                  : `
                    <button type="button" class="m3d-action-btn m3d-try-btn ${previewing ? 'is-trying' : ''}" data-try-pf-avatar-btn="${escapeHtml(a.id)}">
                      ${previewing ? (en ? 'Trying' : 'Probando') : (en ? 'Try' : 'Probar')}
                    </button>
                    <button type="button" class="m3d-action-btn is-primary" data-pf-buy-avatar="${escapeHtml(a.id)}" ${profilePurchaseBusy || state.coins < a.price ? 'disabled' : ''}>✦ ${a.price}</button>
                  `
              }
            </div>
          </div>
        `;
      })
      .join('');

    return `
      <div class="m3d-shop-profile-sections">
        ${slotHtml}
        <div class="m3d-pf-section-label">${en ? 'Banners' : 'Banners'}</div>
        <div class="m3d-shop-grid is-profile-banners">${bannersHtml}</div>
        <div class="m3d-pf-section-label">${en ? 'Avatars' : 'Avatares'}</div>
        <div class="m3d-shop-grid is-profile-avatars">${avatarsHtml}</div>
        <div class="m3d-pf-pass-hint">${SVG_SNOWFLAKE}<span>${isChristmasPassExpired() ? (en ? 'January Pass coming soon with more banners, avatars & rewards!' : '¡Próximamente Pase de enero con más banners, avatares y recompensas!') : (en ? 'More banners, avatars & +1 slot in the Dec 24–31 Pass!' : '¡Más banners, avatares y +1 espacio en el Pase (desde el 24 hasta el 31)!')}</span></div>
      </div>
    `;
  };

  /**
   * Tienda tab:
   * - Portrait: pet viewer (or live profile preview) pinned on top, category tabs & scrolling items below.
   * - Landscape/Wide: viewer pinned on the LEFT, category tabs pinned at top-right + scrolling items on the RIGHT!
   */
  const renderShopTab = (en) => {
    const isProfileMode = activeShopCat === 'profile';
    const { pet: activePet, species: activeSpecies } = getActivePet(state);
    const rar = getRarityMeta(activeSpecies.rarity);
    const activeMood = computePetMood(state);
    const displayedEquipped = getShopDisplayedEquipped();
    const previewingAny = isProfileMode ? hasShopProfilePreview() : hasShopPreview();
    const activeColorDef = displayedEquipped.color
      ? getAccessoryDef(displayedEquipped.color)
      : null;

    const shopBannersCount = PROFILE_BANNERS.filter((b) => !b.passOnly && b.price > 0).length;
    const shopAvatarsCount = PROFILE_AVATAR_ITEMS.filter((a) => !a.passOnly && a.price > 0).length;
    const profileShopTotal = 1 + shopBannersCount + shopAvatarsCount;

    const catsHtml = [
      ...ACCESSORY_CATEGORIES.map((c) => {
        const count = SHOP_ACCESSORIES.filter((a) => a.category === c.id).length;
        return `
          <button type="button" class="m3d-cat-btn ${activeShopCat === c.id ? 'is-active' : ''}" data-shop-cat="${escapeHtml(c.id)}">
            <span>${escapeHtml(en ? c.labelEn : c.label)}</span>
            <span class="m3d-cat-count">${count}</span>
          </button>
        `;
      }),
      `<button type="button" class="m3d-cat-btn ${activeShopCat === 'anim' ? 'is-active' : ''}" data-shop-cat="anim">
        <span>${en ? 'Animations' : 'Animaciones'}</span>
        <span class="m3d-cat-count">${SHOP_PET_ANIMATIONS.length}</span>
      </button>`,
      `<button type="button" class="m3d-cat-btn ${isProfileMode ? 'is-active' : ''}" data-shop-cat="profile">
        <span>${en ? 'Profiles' : 'Perfiles'}</span>
        <span class="m3d-cat-count">${profileShopTotal}</span>
      </button>`,
    ].join('');

    let stageInnerHtml = '';
    let stageClass = `m3d-shop-stage is-rarity-${rar.id}${previewingAny ? ' is-previewing' : ''}`;
    let stageStyle = `--rar-color:${rar.color}; --rar-glow:${rar.glow}; --rar-border:${rar.border};`;
    let scrollContentHtml = '';

    if (isProfileMode) {
      const activeMeta = getActiveProfileMeta();
      const displayedBannerId = shopProfilePreview.banner || activeMeta.banner || 'banner_night';
      const displayedBannerDef = getProfileBannerDef(displayedBannerId);
      const displayedAvatarKey = shopProfilePreview.avatar || activeMeta.avatar;
      const previewAvDef = shopProfilePreview.avatar
        ? PROFILE_AVATAR_ITEMS.find((a) => a.id === shopProfilePreview.avatar)
        : null;
      stageClass = `m3d-shop-stage is-profile-mode${previewingAny ? ' is-previewing' : ''}`;
      stageStyle = '';
      stageInnerHtml = `
        <button type="button" class="m3d-stage-corner-btn" id="m3d-shop-randomize-btn" hidden>${SVG_SHUFFLE}</button>
        <div class="m3d-shop-preview-bar" id="m3d-shop-preview-bar" ${previewingAny ? '' : 'hidden'}>
          <span class="m3d-preview-pill">${en ? 'Preview' : 'Vista previa'}</span>
          <button type="button" class="m3d-preview-clear-btn" id="m3d-shop-clear-preview-btn" title="${en ? 'Remove preview' : 'Quitar vista previa'}">&times;</button>
        </div>
        <div class="m3d-shop-profile-preview-card" style="background:${escapeHtml(displayedBannerDef.css)}; border-color:${escapeHtml(activeMeta.color)};">
          ${renderBannerDecorSvg(displayedBannerId)}
          <div class="m3d-shop-profile-preview-avatar" style="background:${escapeHtml(activeMeta.color)};">
            ${renderProfileAvatarSvg(displayedAvatarKey, 64)}
          </div>
          <div class="m3d-shop-profile-preview-info">
            <strong>${escapeHtml(activeMeta.name)}</strong>
            <span>${escapeHtml(en ? displayedBannerDef.nameEn : displayedBannerDef.name)}</span>
          </div>
        </div>
        <div class="m3d-shop-stage-caption">
          <strong>${en ? 'Your profile' : 'Tu perfil'}</strong>
          <span class="m3d-shop-color-label">
            ${
              previewAvDef
                ? escapeHtml(en ? previewAvDef.nameEn : previewAvDef.name)
                : shopProfilePreview.banner
                  ? escapeHtml(en ? displayedBannerDef.nameEn : displayedBannerDef.name)
                  : en
                    ? 'Tap any item to preview'
                    : 'Toca para probar'
            }
          </span>
        </div>
      `;
      scrollContentHtml = renderShopProfilesHtml(en);
    } else {
      const isAnimShop = activeShopCat === 'anim';
      const itemsHtml = isAnimShop
        ? SHOP_PET_ANIMATIONS.filter((anim) => anim.trigger === activeShopAnimState)
            .map((anim) => renderShopAnimCardHtml(anim, en))
            .join('')
        : SHOP_ACCESSORIES.filter((a) => a.category === activeShopCat)
            .map((acc) => renderShopAccCardHtml(acc, activeSpecies.id, en))
            .join('');
      const idleClasses = getStageIdleAnimClasses(shopPreviewAnimId).join(' ');
      stageInnerHtml = `
        <button
          type="button"
          class="m3d-stage-corner-btn"
          id="m3d-shop-randomize-btn"
          title="${en ? 'Random look with owned accessories' : 'Look al azar con tus prendas'}"
          aria-label="${en ? 'Random look' : 'Look al azar'}"
        >
          ${SVG_SHUFFLE}
          <span>${en ? 'Random' : 'Al azar'}</span>
        </button>

        <div class="m3d-shop-preview-bar" id="m3d-shop-preview-bar" ${previewingAny ? '' : 'hidden'}>
          <span class="m3d-preview-pill">${en ? 'Preview' : 'Vista previa'}</span>
          <button type="button" class="m3d-preview-clear-btn" id="m3d-shop-clear-preview-btn" title="${en ? 'Remove unowned preview items' : 'Quitar vista previa'}">&times;</button>
        </div>

        <div class="m3d-pet-burst-layer"></div>
        <div class="m3d-stage-pedestal" aria-hidden="true"></div>

        <div class="m3d-stage-pet-figure ${idleClasses}">
          ${renderPetSvg(activeSpecies.id, { size: 152, mood: activeMood, equipped: displayedEquipped })}
        </div>

        <div class="m3d-shop-stage-caption">
          <strong>${escapeHtml(activePet.nickname)}</strong>
          <span class="m3d-shop-color-label">
            ${
              activeColorDef
                ? escapeHtml(en ? activeColorDef.nameEn : activeColorDef.name)
                : en
                  ? 'Default color'
                  : 'Color original'
            }
          </span>
        </div>
      `;
      scrollContentHtml = `
        ${isAnimShop ? `<div id="m3d-shop-anim-state-tabs-wrap">${renderAnimStateTabsHtml(activeShopAnimState, 'shop', en)}</div>` : ''}
        ${isAnimShop ? `<div id="m3d-shop-anim-slots-wrap">${renderAnimSlotsBarHtml(en, activeShopAnimState)}</div>` : ''}
        <div class="m3d-shop-grid">${itemsHtml}</div>
      `;
    }

    return `
      <div class="m3d-shop-layout">
        <div class="m3d-shop-viewer-pane">
          <div class="${stageClass}" id="m3d-shop-stage" style="${stageStyle}">
            ${stageInnerHtml}
          </div>
        </div>

        <div class="m3d-shop-items-pane">
          <div class="m3d-shop-cat-strip" role="tablist">${catsHtml}</div>
          <div class="m3d-shop-scroll-area">
            ${scrollContentHtml}
          </div>
        </div>
      </div>
    `;
  };

  const renderPassCardActionHtml = (def, { unlocked, expired, claimed, owned, equipped, previewing, en }) => {
    if (owned && claimed) {
      return `
        <button type="button" class="m3d-action-btn m3d-try-btn ${previewing ? 'is-trying' : ''}" data-pass-try="${escapeHtml(def.id)}" title="${en ? 'Preview on Made' : 'Probar en Made'}">
          ${previewing ? (en ? 'On Made' : 'En Made') : (en ? 'Try' : 'Probar')}
        </button>
        <button type="button" class="m3d-action-btn ${equipped ? '' : 'is-primary'}" data-pass-equip="${escapeHtml(def.id)}" data-acc-cat="${escapeHtml(def.category)}">
          ${equipped ? (en ? 'Remove' : 'Quitar') : (en ? 'Equip' : 'Equipar')}
        </button>
      `;
    }
    return `
      <button type="button" class="m3d-action-btn m3d-try-btn ${previewing ? 'is-trying' : ''}" data-pass-try="${escapeHtml(def.id)}">
        ${previewing ? (en ? 'Trying on Made' : 'Probando en Made') : (en ? 'Try on Made' : 'Probar en Made')}
      </button>
      ${
        !unlocked
          ? `<span class="m3d-pass-lock-chip" aria-label="${expired ? (en ? 'Ended' : 'Finalizado') : (en ? 'Available from Dec 24 to 31' : 'Disponible desde el 24 hasta el 31')}">${SVG_LOCK}<span>${expired ? (en ? 'Ended' : 'Terminado') : '24–31 dic'}</span></span>`
          : `<span class="m3d-pass-ready-chip">${SVG_GIFT}<span>${en ? 'Ready' : 'Listo'}</span></span>`
      }
    `;
  };

  const renderPassAnimActionHtml = (def, { unlocked, expired, claimed, owned, equipped, previewing, en }) => {
    if (owned && claimed) {
      return `
        <button type="button" class="m3d-action-btn m3d-try-btn ${previewing ? 'is-trying' : ''}" data-pass-try-anim="${escapeHtml(def.id)}" title="${en ? 'Preview animation' : 'Probar animación'}">
          ${previewing ? (en ? 'On Made' : 'En Made') : (en ? 'Try' : 'Probar')}
        </button>
        <button type="button" class="m3d-action-btn ${equipped ? '' : 'is-primary'}" data-pass-equip-anim="${escapeHtml(def.id)}">
          ${equipped ? (en ? 'Remove' : 'Quitar') : (en ? 'Equip' : 'Equipar')}
        </button>
      `;
    }
    return `
      <button type="button" class="m3d-action-btn m3d-try-btn ${previewing ? 'is-trying' : ''}" data-pass-try-anim="${escapeHtml(def.id)}">
        ${previewing ? (en ? 'Trying' : 'Probando') : (en ? 'Try' : 'Probar')}
      </button>
      ${
        !unlocked
          ? `<span class="m3d-pass-lock-chip" aria-label="${expired ? (en ? 'Ended' : 'Finalizado') : (en ? 'Available from Dec 24 to 31' : 'Disponible desde el 24 hasta el 31')}">${SVG_LOCK}<span>${expired ? (en ? 'Ended' : 'Terminado') : '24–31 dic'}</span></span>`
          : `<span class="m3d-pass-ready-chip">${SVG_GIFT}<span>${en ? 'Ready' : 'Listo'}</span></span>`
      }
    `;
  };

  const renderPassClaimedLandscapeSvg = () => `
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

  const renderJanuaryPassLandscapeSvg = () => `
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

  /**
   * Pase tab (Christmas Event Pass + January Pass teaser):
   * - Season selector ("Navidad" / "Enero") unfolds in the top tab bar to the right of "Pase".
   * - Starting Jan 1 (or expired preview), "Navidad" hides cleanly and "Enero" is shown with "6 de enero".
   * - Once Christmas is claimed, hides reward cards and shows the full-bleed Santa Claus & reindeer winter landscape.
   */
  const renderPassTab = (en) => {
    const xmasHidden = isChristmasPassExpired();
    if (xmasHidden && activePassSeason === 'christmas') {
      activePassSeason = 'january';
    }

    if (activePassSeason === 'january') {
      return `
        <div class="m3d-pass-claimed-scene is-january-scene">
          ${renderJanuaryPassLandscapeSvg()}
          <div class="m3d-pass-claimed-topbar">
            <span class="m3d-pass-countdown-pill is-jan-pill">${escapeHtml(en ? 'January 6' : '6 de enero')}</span>
          </div>
          <div class="m3d-pass-claimed-overlay">
            <div class="m3d-pass-claimed-info">
              <div class="m3d-pass-claimed-badge is-jan-badge">
                <span aria-hidden="true">✦</span>
                <span>${en ? 'January 2027 · Coming Soon' : 'Enero 2027 · Próximamente'}</span>
              </div>
              <h3 class="m3d-pass-claimed-title">${en ? 'New Year & January Pass' : 'Pase de Año Nuevo y Reyes'}</h3>
              <p class="m3d-pass-claimed-sub">
                ${
                  en
                    ? 'Fireworks, golden crowns, winter magic, and brand-new exclusive pets arrive on January 6.'
                    : 'Fuegos artificiales, coronas doradas, magia de invierno y nuevas mascotas exclusivas llegan el 6 de enero.'
                }
              </p>
              <div class="m3d-pass-claimed-stats">
                <span>${en ? 'New Year' : 'Año Nuevo'}</span>
                <span>${en ? 'Three Kings' : 'Día de Reyes'}</span>
                <span>${en ? 'Winter Magic' : 'Invierno'}</span>
              </div>
            </div>
            ${
              !xmasHidden
                ? `<button type="button" class="m3d-action-btn is-primary m3d-pass-claimed-cta" data-pass-season="christmas">${en ? 'View Christmas Pass' : 'Ver Navidad'}</button>`
                : ''
            }
          </div>
        </div>
      `;
    }

    const cd = getChristmasPassCountdown();
    const unlocked = cd.unlocked;
    const expired = cd.expired;
    const claimed = Boolean(state.christmasPassClaimed);
    const previewingAny = hasPassPreview();
    const customMode = isPassCustomPreview();
    const activeGiftKey = getPassGiftKey(passPreviewItem);

    if (claimed) {
      const totalProfileGifts = CHRISTMAS_PASS_BANNERS.length + CHRISTMAS_PASS_AVATARS.length + 1;
      const pillText = !cd.expired ? formatPassCountdown(cd, en) : en ? 'January 6' : '6 de enero';
      return `
        <div class="m3d-pass-claimed-scene">
          ${renderPassClaimedLandscapeSvg()}
          <div class="m3d-pass-claimed-topbar">
            <span class="m3d-pass-countdown-pill ${!cd.expired ? 'is-active' : 'is-jan-pill'}" id="m3d-pass-countdown">${escapeHtml(pillText)}</span>
          </div>
          <div class="m3d-pass-claimed-overlay">
            <div class="m3d-pass-claimed-info">
              <div class="m3d-pass-claimed-badge">
                <span class="m3d-inline-ico">${SVG_SNOWFLAKE}</span>
                <span>${en ? 'Christmas 2026' : 'Navidad 2026'}</span>
              </div>
              <h3 class="m3d-pass-claimed-title">${en ? 'Pass Claimed!' : '¡Pase Reclamado!'}</h3>
              <p class="m3d-pass-claimed-sub">
                ${
                  en
                    ? 'All your holiday gifts are saved forever in your collection.'
                    : 'Todos tus regalos navideños ya están guardados en tu colección para siempre.'
                }
              </p>
              <div class="m3d-pass-claimed-stats">
                <span>${CHRISTMAS_PASS_PETS.length} ${en ? 'Pets' : 'Mascotas'}</span>
                <span>${CHRISTMAS_PASS_ANIMATIONS.length} ${en ? 'Animations' : 'Animaciones'}</span>
                <span>${CHRISTMAS_PASS_ITEMS.length + totalProfileGifts} ${en ? 'Gifts' : 'Regalos'}</span>
                <span class="is-coins">+${CHRISTMAS_PASS_BONUS_COINS} ✦</span>
              </div>
            </div>
            <button type="button" class="m3d-action-btn is-primary m3d-pass-claimed-cta" id="m3d-pass-go-outfit-btn">
              ${en ? 'Go to Outfit' : 'Ir a Atuendo'}
            </button>
          </div>
        </div>
      `;
    }

    const profileGiftsCount = CHRISTMAS_PASS_BANNERS.length + CHRISTMAS_PASS_AVATARS.length + 1;
    const passCats = [
      { id: 'all', label: 'Todo', labelEn: 'All' },
      { id: 'pets', label: 'Mascotas', labelEn: 'Pets' },
      { id: 'anim', label: 'Animaciones', labelEn: 'Animations' },
      { id: 'hat', label: 'Gorros', labelEn: 'Hats' },
      { id: 'glasses', label: 'Rostro', labelEn: 'Face' },
      { id: 'color', label: 'Trajes', labelEn: 'Suits' },
      { id: 'effect', label: 'Efectos', labelEn: 'Effects' },
      { id: 'profile', label: 'Perfil', labelEn: 'Profile' },
    ];

    const catsHtml = passCats
      .map((c) => {
        const count =
          c.id === 'all'
            ? CHRISTMAS_PASS_ITEMS.length + CHRISTMAS_PASS_PETS.length + CHRISTMAS_PASS_ANIMATIONS.length + profileGiftsCount
            : c.id === 'pets'
              ? CHRISTMAS_PASS_PETS.length
              : c.id === 'anim'
                ? CHRISTMAS_PASS_ANIMATIONS.length
                : c.id === 'profile'
                  ? profileGiftsCount
                  : CHRISTMAS_PASS_ITEMS.filter((a) => a.category === c.id).length;
        return `
          <button type="button" class="m3d-cat-btn ${activePassCat === c.id ? 'is-active' : ''}" data-pass-cat="${escapeHtml(c.id)}">
            <span>${escapeHtml(en ? c.labelEn : c.label)}</span>
            <span class="m3d-cat-count">${count}</span>
          </button>
        `;
      })
      .join('');

    const visibleItems =
      activePassCat === 'all'
        ? CHRISTMAS_PASS_ITEMS
        : activePassCat === 'profile' || activePassCat === 'pets' || activePassCat === 'anim'
          ? []
          : CHRISTMAS_PASS_ITEMS.filter((a) => a.category === activePassCat);

    const passChip = claimed
      ? `<span class="m3d-pass-ready-chip is-claimed">${SVG_CHECK}<span>${en ? 'Claimed' : 'Recibido'}</span></span>`
      : !unlocked
        ? `<span class="m3d-pass-lock-chip">${SVG_LOCK}<span>${cd.expired ? (en ? 'Ended' : 'Terminado') : '24–31 dic'}</span></span>`
        : `<span class="m3d-pass-ready-chip">${SVG_GIFT}<span>${en ? 'Included' : 'Incluido'}</span></span>`;

    const renderGiftTryBtn = (giftKey) => {
      const isPrev = activeGiftKey === giftKey;
      return `<button type="button" class="m3d-action-btn m3d-try-btn ${isPrev ? 'is-trying' : ''}" data-pass-try-gift="${escapeHtml(giftKey)}">${isPrev ? (en ? 'Trying' : 'Probando') : (en ? 'Try' : 'Probar')}</button>`;
    };

    const bonusCoinsCardHtml =
      activePassCat === 'all'
        ? `
          <div class="m3d-shop-card is-acc-card is-pass-card is-pass-coins-card ${activeGiftKey === 'coins' ? 'is-previewing' : ''} ${claimed ? 'is-equipped' : ''}" data-pass-card-gift="coins">
            <div class="m3d-acc-preview-tap" data-pass-try-gift-tap="coins" title="${en ? 'Tap to preview' : 'Toca para probar'}">
              <div class="m3d-pass-coins-visual" aria-hidden="true">${renderPassCoinsCrestSvg(52)}</div>
            </div>
            <strong style="font-size:12.5px;">+${CHRISTMAS_PASS_BONUS_COINS} ${en ? 'Coins' : 'Monedas'}</strong>
            <span class="m3d-rarity-tag" style="color:#fde68a; background:rgba(245,158,11,0.16); border-color:rgba(251,191,36,0.45); font-size:9px; padding:1px 6px;">
              ${en ? 'Bonus Gift' : 'Bono Navidad'}
            </span>
            <div class="m3d-acc-card-action has-try">${renderGiftTryBtn('coins')}${passChip}</div>
          </div>
        `
        : '';

    const petGiftsHtml =
      activePassCat === 'all' || activePassCat === 'pets'
        ? CHRISTMAS_PASS_PETS.map((sp) => {
            const spRar = getRarityMeta(sp.rarity);
            const gKey = `pet:${sp.id}`;
            const ownedPet = (state.pets || []).some((p) => p.speciesId === sp.id);
            const isSelected = !passPreviewItem && passPreviewSpeciesId === sp.id;
            return `
              <div class="m3d-shop-card is-acc-card is-pass-card is-pass-pet-card ${!unlocked && !ownedPet ? 'is-pass-locked' : ''} ${isSelected ? 'is-previewing' : ''} ${claimed && ownedPet ? 'is-equipped' : ''}" data-pass-card-gift="${escapeHtml(gKey)}">
                <div class="m3d-acc-preview-tap" data-pass-try-gift-tap="${escapeHtml(gKey)}" title="${en ? 'Tap to put on stage' : 'Toca para ponerla en el probador'}">
                  <div class="m3d-pass-pet-visual" aria-hidden="true">${renderPetSvg(sp.id, { size: 64, mood: 'happy', hideAura: true, static: true })}</div>
                </div>
                <strong style="font-size:12.5px;">${escapeHtml(en ? sp.nameEn : sp.name)}</strong>
                <span class="m3d-rarity-tag" style="color:${spRar.color}; background:${spRar.bg}; border-color:${spRar.border}; font-size:9px; padding:1px 6px;">
                  ${escapeHtml(en ? spRar.labelEn : spRar.label)}
                </span>
                <div class="m3d-acc-card-action has-try">
                  <button type="button" class="m3d-action-btn m3d-try-btn ${isSelected ? 'is-trying' : ''}" data-pass-try-gift="${escapeHtml(gKey)}">${isSelected ? (en ? 'Selected' : 'Puesta') : (en ? 'Use' : 'Poner')}</button>
                  ${passChip}
                </div>
              </div>
            `;
          }).join('')
        : '';

    const profileGiftsHtml =
      activePassCat === 'all' || activePassCat === 'profile'
        ? `
          <div class="m3d-shop-card is-acc-card is-pass-card is-pass-coins-card ${activeGiftKey === 'slot' ? 'is-previewing' : ''} ${claimed ? 'is-equipped' : ''}" data-pass-card-gift="slot">
            <div class="m3d-acc-preview-tap" data-pass-try-gift-tap="slot" title="${en ? 'Tap to preview' : 'Toca para probar'}">
              <div class="m3d-pass-profile-visual" aria-hidden="true">${renderProfileSlotSvg(50)}</div>
            </div>
            <strong style="font-size:12.5px;">${en ? '+1 Profile Slot' : '+1 Espacio Perfil'}</strong>
            <span class="m3d-rarity-tag" style="color:#a7f3d0; background:rgba(16,185,129,0.16); border-color:rgba(52,211,153,0.45); font-size:9px; padding:1px 6px;">
              ${en ? 'Profile' : 'Perfil'}
            </span>
            <div class="m3d-acc-card-action has-try">${renderGiftTryBtn('slot')}${passChip}</div>
          </div>
          ${CHRISTMAS_PASS_BANNERS.map((b) => {
            const bRar = getRarityMeta(b.rarity);
            const gKey = `banner:${b.id}`;
            return `
              <div class="m3d-shop-card is-acc-card is-pass-card ${!unlocked && !claimed ? 'is-pass-locked' : ''} ${activeGiftKey === gKey ? 'is-previewing' : ''} ${claimed ? 'is-equipped' : ''}" data-pass-card-gift="${escapeHtml(gKey)}">
                <div class="m3d-acc-preview-tap m3d-pf-swatch-tap" data-pass-try-gift-tap="${escapeHtml(gKey)}" title="${en ? 'Tap to preview' : 'Toca para probar'}">
                  <div class="m3d-pass-banner-swatch" style="background:${escapeHtml(b.css)};" aria-hidden="true">${renderBannerDecorSvg(b.id)}</div>
                </div>
                <strong style="font-size:12px;">${escapeHtml(en ? b.nameEn : b.name)}</strong>
                <span class="m3d-rarity-tag" style="color:${bRar.color}; background:${bRar.bg}; border-color:${bRar.border}; font-size:9px; padding:1px 6px;">
                  ${en ? 'Banner' : 'Banner'}
                </span>
                <div class="m3d-acc-card-action has-try">${renderGiftTryBtn(gKey)}${passChip}</div>
              </div>
            `;
          }).join('')}
          ${CHRISTMAS_PASS_AVATARS.map((a) => {
            const aRar = getRarityMeta(a.rarity);
            const gKey = `avatar:${a.id}`;
            return `
              <div class="m3d-shop-card is-acc-card is-pass-card ${!unlocked && !claimed ? 'is-pass-locked' : ''} ${activeGiftKey === gKey ? 'is-previewing' : ''} ${claimed ? 'is-equipped' : ''}" data-pass-card-gift="${escapeHtml(gKey)}">
                <div class="m3d-acc-preview-tap" data-pass-try-gift-tap="${escapeHtml(gKey)}" title="${en ? 'Tap to preview' : 'Toca para probar'}">
                  <div class="m3d-pass-avatar-visual" aria-hidden="true">${renderProfileAvatarSvg(a.id, 52)}</div>
                </div>
                <strong style="font-size:12px;">${escapeHtml(en ? a.nameEn : a.name)}</strong>
                <span class="m3d-rarity-tag" style="color:${aRar.color}; background:${aRar.bg}; border-color:${aRar.border}; font-size:9px; padding:1px 6px;">
                  ${en ? 'Avatar' : 'Avatar'}
                </span>
                <div class="m3d-acc-card-action has-try">${renderGiftTryBtn(gKey)}${passChip}</div>
              </div>
            `;
          }).join('')}
        `
        : '';

    const itemsHtml = visibleItems
      .map((acc) => {
        const owned = state.ownedAccessories.includes(acc.id);
        const equipped = state.equippedAccessories[acc.category] === acc.id;
        const previewing = passPreviewEquipped[acc.category] === acc.id;
        const accRar = getRarityMeta(acc.rarity);
        return `
          <div class="m3d-shop-card is-acc-card is-pass-card ${!unlocked && !owned ? 'is-pass-locked' : ''} ${previewing ? 'is-previewing' : ''} ${owned && equipped ? 'is-equipped' : ''}" data-pass-card-id="${escapeHtml(acc.id)}">
            <div class="m3d-acc-preview-tap" data-pass-try-tap="${escapeHtml(acc.id)}" title="${en ? 'Tap to try on holiday pet' : 'Toca para probar en la mascota'}">
              ${renderAccessoryPreviewSvg(acc.id, 60, { speciesId: passPreviewSpeciesId })}
            </div>
            <strong style="font-size:12.5px;">${escapeHtml(en ? acc.nameEn : acc.name)}</strong>
            <span class="m3d-rarity-tag" style="color:${accRar.color}; background:${accRar.bg}; border-color:${accRar.border}; font-size:9px; padding:1px 6px;">
              ${escapeHtml(en ? accRar.labelEn : accRar.label)}
            </span>
            <div class="m3d-acc-card-action has-try">
              ${renderPassCardActionHtml(acc, { unlocked, expired, claimed, owned, equipped, previewing, en })}
            </div>
          </div>
        `;
      })
      .join('');

    const animGiftsHtml =
      activePassCat === 'all' || activePassCat === 'anim'
        ? CHRISTMAS_PASS_ANIMATIONS.map((anim) => {
            const owned = (state.ownedAnimations || []).includes(anim.id);
            const equipped = (state.equippedAnimations || []).includes(anim.id);
            const previewing = passPreviewAnimId === anim.id;
            const aRar = getRarityMeta(anim.rarity);
            return `
              <div class="m3d-shop-card is-acc-card is-pass-card is-anim-card ${!unlocked && !owned ? 'is-pass-locked' : ''} ${previewing ? 'is-previewing' : ''} ${owned && equipped ? 'is-equipped' : ''}" data-pass-anim-id="${escapeHtml(anim.id)}">
                <div class="m3d-acc-preview-tap" data-pass-try-anim-tap="${escapeHtml(anim.id)}" title="${en ? 'Tap to preview animation' : 'Toca para ver la animación'}">
                  ${renderAnimationPreviewSvg(anim.id, 60)}
                </div>
                <strong style="font-size:12.5px;">${escapeHtml(en ? anim.nameEn : anim.name)}</strong>
                <div class="m3d-anim-badges-row">
                  <span class="m3d-rarity-tag" style="color:${aRar.color}; background:${aRar.bg}; border-color:${aRar.border}; font-size:9px; padding:1px 6px;">
                    ${escapeHtml(en ? aRar.labelEn : aRar.label)}
                  </span>
                  <span class="m3d-anim-trigger-tag is-trigger-${escapeHtml(anim.trigger)}">${escapeHtml(getAnimTriggerLabel(anim.trigger, en))}</span>
                </div>
                <div class="m3d-acc-card-action has-try">
                  ${renderPassAnimActionHtml(anim, { unlocked, expired, claimed, owned, equipped, previewing, en })}
                </div>
              </div>
            `;
          }).join('')
        : '';

    const bannerHtml = unlocked
      ? `
        <div class="m3d-pass-banner is-unlocked">
          <div class="m3d-pass-banner-copy">
            <strong><span class="m3d-inline-ico">${SVG_GIFT}</span>${en ? 'Free Pass!' : '¡Pase gratis!'}</strong>
            <span>${en ? 'All rewards ready to claim' : 'Todos los regalos listos'}</span>
          </div>
          <button type="button" class="m3d-action-btn is-primary is-xmas-claim" id="m3d-claim-pass-btn">${en ? 'Claim' : 'Reclamar'}</button>
        </div>
      `
      : cd.expired
        ? `
          <div class="m3d-pass-banner is-locked is-expired">
            <div class="m3d-pass-banner-copy">
              <strong><span class="m3d-inline-ico">${SVG_SNOWFLAKE}</span>${en ? 'Ended' : 'Finalizado'}</strong>
              <span>${en ? 'Christmas Pass closed' : 'Pase de Navidad cerrado'}</span>
            </div>
          </div>
        `
        : `
          <div class="m3d-pass-banner is-locked">
            <div class="m3d-pass-banner-copy">
              <strong><span class="m3d-inline-ico">${SVG_SNOWFLAKE}</span>${en ? 'Christmas Pass' : 'Pase de Navidad'}</strong>
              <span>${en ? 'Free holiday rewards' : 'Regalos gratis de temporada'}</span>
            </div>
          </div>
        `;

    return `
      <div class="m3d-shop-layout m3d-pass-layout">
        <div class="m3d-shop-viewer-pane">
          <div class="m3d-shop-stage m3d-pass-stage ${previewingAny ? 'is-previewing' : ''} ${customMode ? 'is-custom-preview' : ''}" id="m3d-pass-stage" aria-label="${en ? 'Christmas preview' : 'Vista previa navideña'}">
            ${renderPassStageInnerHtml(en)}
          </div>
        </div>

        <div class="m3d-shop-items-pane">
          ${bannerHtml}
          <div class="m3d-shop-cat-strip m3d-pass-cat-strip" role="tablist">${catsHtml}</div>
          <div class="m3d-shop-scroll-area">
            <div class="m3d-shop-grid">${petGiftsHtml}${animGiftsHtml}${bonusCoinsCardHtml}${profileGiftsHtml}${itemsHtml}</div>
          </div>
        </div>
      </div>
    `;
  };

  const bindStageInteraction = (stageEl) => {
    if (!stageEl) return;
    let lastSwipeAt = 0;
    stageEl.addEventListener('click', (e) => {
      if (stageEl.classList.contains('is-profile-mode') || stageEl.classList.contains('is-custom-preview')) return;
      if (e.target.closest('button')) return;
      handlePetTap();
    });
    stageEl.addEventListener('pointermove', (e) => {
      if (stageEl.classList.contains('is-profile-mode') || stageEl.classList.contains('is-custom-preview')) return;
      if (e.target.closest('button')) return;
      if (e.buttons || e.pointerType === 'touch') {
        const now = Date.now();
        if (now - lastSwipeAt > 500) {
          lastSwipeAt = now;
          handlePetTap();
        }
      }
    });
  };

  const bindBodyEvents = () => {
    const en = isEn();
    if (!(activeTab === 'pet' && activeWardrobePane === 'profiles')) {
      bindStageInteraction(bodyEl.querySelector('#m3d-pet-stage'));
    }
    if (activeShopCat !== 'profile') {
      bindStageInteraction(bodyEl.querySelector('#m3d-shop-stage'));
    }
    bindStageInteraction(bodyEl.querySelector('#m3d-pass-stage'));

    // Desktop mouse-wheel horizontal scrolling for hidden-scrollbar category strips
    for (const strip of bodyEl.querySelectorAll('.m3d-shop-cat-strip, .m3d-wardrobe-subtabs')) {
      strip.addEventListener(
        'wheel',
        (e) => {
          if (strip.scrollWidth <= strip.clientWidth) return;
          if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
            e.preventDefault();
            strip.scrollLeft += e.deltaY;
          }
        },
        { passive: false }
      );
    }

    // Atuendo sub-tabs (Ropa / Mascotas / Perfiles / Ajustes)
    for (const btn of bodyEl.querySelectorAll('[data-wardrobe-pane]')) {
      btn.addEventListener('click', () => {
        const nextPane = btn.dataset.wardrobePane || 'clothes';
        if (nextPane === activeWardrobePane) return;
        activeWardrobePane = nextPane;
        renderActiveTab();
      });
    }

    // Atuendo -> Perfiles: live 25-char name editor, switching & quick customization
    const wpfNameInput = bodyEl.querySelector('#m3d-wardrobe-pf-name-input');
    const wpfNameCount = bodyEl.querySelector('#m3d-wardrobe-pf-char-count');
    const wpfPreviewName = bodyEl.querySelector('#m3d-wardrobe-pf-preview-name');
    const saveWardrobeProfileName = async () => {
      if (!wpfNameInput) return;
      const cleanName = String(wpfNameInput.value || '').trim().slice(0, 25);
      if (!cleanName) {
        toast(en ? 'Enter a profile name.' : 'Escribe un nombre para tu perfil.', true);
        wpfNameInput.focus();
        return;
      }
      const activeMeta = getActiveProfileMeta();
      const res = await renameProfile(activeMeta.id, cleanName, {
        avatar: activeMeta.avatar,
        banner: activeMeta.banner,
        color: activeMeta.color,
      });
      if (res.ok) {
        wpfNameInput.value = res.profile.name;
        if (wpfNameCount) wpfNameCount.textContent = `${res.profile.name.length}/25`;
        if (wpfPreviewName) wpfPreviewName.textContent = res.profile.name;
        const activeRowName = bodyEl.querySelector(`[data-wpf-row="${res.profile.id}"] strong`);
        if (activeRowName) activeRowName.textContent = res.profile.name;
        syncModalChrome();
        toast(en ? 'Name saved!' : '¡Nombre guardado!');
      }
    };
    wpfNameInput?.addEventListener('input', () => {
      const val = wpfNameInput.value.slice(0, 25);
      if (wpfNameInput.value !== val) wpfNameInput.value = val;
      if (wpfNameCount) wpfNameCount.textContent = `${val.length}/25`;
      if (wpfPreviewName) {
        wpfPreviewName.textContent = val.trim() || (en ? 'Your name' : 'Tu nombre');
      }
    });
    wpfNameInput?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        void saveWardrobeProfileName();
      }
    });
    bodyEl.querySelector('#m3d-wardrobe-pf-name-save')?.addEventListener('click', () => {
      void saveWardrobeProfileName();
    });

    bodyEl.querySelector('#m3d-wardrobe-pf-manage-btn')?.addEventListener('click', () => {
      openProfilesOverlay();
    });
    bodyEl.querySelector('#m3d-wardrobe-pf-buy-slot-btn')?.addEventListener('click', () => {
      goToProfileShop();
    });

    for (const useBtn of bodyEl.querySelectorAll('[data-wpf-use]')) {
      useBtn.addEventListener('click', async () => {
        const id = useBtn.dataset.wpfUse;
        if (!id || profilePurchaseBusy) return;
        profilePurchaseBusy = true;
        const res = await switchProfile(id);
        profilePurchaseBusy = false;
        if (res.ok) {
          state = res.state;
          displayedCoinsValue = state.coins;
          clearShopPreview();
          clearShopProfilePreview();
          clearPassPreview();
          syncTriggerButton();
          syncModalChrome();
          renderActiveTab();
          toast(en ? `Switched to "${res.profile.name}"` : `Cambiaste a "${res.profile.name}"`);
        }
      });
    }

    for (const bBtn of bodyEl.querySelectorAll('[data-wpf-banner]')) {
      bBtn.addEventListener('click', async () => {
        if (bBtn.dataset.wpfOwned !== '1') {
          goToProfileShop(
            en
              ? 'Unlock banners in Shop -> Profiles or the Pass.'
              : 'Desbloquea banners en Tienda -> Perfiles o en el Pase.'
          );
          return;
        }
        const activeMeta = getActiveProfileMeta();
        const bannerId = bBtn.dataset.wpfBanner;
        if (!bannerId || bannerId === activeMeta.banner) return;
        const res = await renameProfile(activeMeta.id, activeMeta.name, {
          avatar: activeMeta.avatar,
          banner: bannerId,
          color: activeMeta.color,
        });
        if (res.ok) {
          syncModalChrome();
          renderActiveTab();
        }
      });
    }

    for (const avBtn of bodyEl.querySelectorAll('[data-wpf-avatar]')) {
      avBtn.addEventListener('click', async () => {
        if (avBtn.dataset.wpfOwned !== '1') {
          goToProfileShop(
            en
              ? 'Unlock avatars in Shop -> Profiles or the Pass.'
              : 'Desbloquea avatares en Tienda -> Perfiles o en el Pase.'
          );
          return;
        }
        const activeMeta = getActiveProfileMeta();
        const avatarVal = avBtn.dataset.wpfAvatar;
        if (!avatarVal || avatarVal === activeMeta.avatar) return;
        const res = await renameProfile(activeMeta.id, activeMeta.name, {
          avatar: avatarVal,
          banner: activeMeta.banner,
          color: activeMeta.color,
        });
        if (res.ok) {
          syncModalChrome();
          renderActiveTab();
        }
      });
    }

    for (const colBtn of bodyEl.querySelectorAll('[data-wpf-color]')) {
      colBtn.addEventListener('click', async () => {
        const activeMeta = getActiveProfileMeta();
        const colorVal = colBtn.dataset.wpfColor;
        if (!colorVal || colorVal === activeMeta.color) return;
        const res = await renameProfile(activeMeta.id, activeMeta.name, {
          avatar: activeMeta.avatar,
          banner: activeMeta.banner,
          color: colorVal,
        });
        if (res.ok) {
          syncModalChrome();
          renderActiveTab();
        }
      });
    }

    // Atuendo clothes category pills
    for (const catBtn of bodyEl.querySelectorAll('[data-wardrobe-cat]')) {
      catBtn.addEventListener('click', () => {
        const nextCat = catBtn.dataset.wardrobeCat || 'hat';
        const prevCat = activeWardrobeCat;
        activeWardrobeCat = nextCat;
        if (nextCat === 'anim' || prevCat === 'anim') {
          renderActiveTab();
          return;
        }
        const enNow = isEn();
        for (const p of bodyEl.querySelectorAll('[data-wardrobe-cat]')) {
          p.classList.toggle('is-active', p.dataset.wardrobeCat === activeWardrobeCat);
        }
        const gridEl = bodyEl.querySelector('#m3d-wardrobe-clothes-grid');
        const scroller = bodyEl.querySelector('.m3d-shop-scroll-area');
        if (!gridEl) {
          renderActiveTab();
          return;
        }
        gridEl.innerHTML = renderWardrobeClothesGridHtml(getActivePet(state).species.id, enNow);
        if (scroller) scroller.scrollTop = 0;
        wireWardrobeEquipButtons(gridEl);
      });
    }

    const wireWardrobeEquipButtons = (scope = bodyEl) => {
      for (const eqBtn of scope.querySelectorAll('[data-wardrobe-equip]')) {
        eqBtn.addEventListener('click', () => {
          commit(equipAccessory(state, eqBtn.dataset.accCat, eqBtn.dataset.wardrobeEquip), {
            inPlace: 'pet',
            animClass: 'is-petted',
          });
        });
      }
      for (const playBtn of scope.querySelectorAll('[data-wardrobe-play-anim]')) {
        playBtn.addEventListener('click', () => {
          const def = getPetAnimationDef(playBtn.dataset.wardrobePlayAnim);
          if (!def) return;
          const stageEl = bodyEl.querySelector('#m3d-pet-stage');
          playOneShotPetAnimation(stageEl, def, { burst: true });
        });
      }
      for (const eqAnimBtn of scope.querySelectorAll('[data-wardrobe-equip-anim]')) {
        eqAnimBtn.addEventListener('click', () => {
          handleEquipAnimToggle(eqAnimBtn.dataset.wardrobeEquipAnim, 'pet', isEn());
        });
      }
      wireSlotRemoveButtons(scope, 'pet');
      scope.querySelector('#m3d-wardrobe-go-shop-btn')?.addEventListener('click', () => {
        activeTab = 'shop';
        renderActiveTab();
      });
      scope.querySelector('#m3d-wardrobe-go-anim-shop-btn')?.addEventListener('click', () => {
        activeTab = 'shop';
        activeShopCat = 'anim';
        activeShopAnimState = activeWardrobeAnimState;
        renderActiveTab();
      });
    };
    wireWardrobeEquipButtons(bodyEl);

    bodyEl.querySelector('#m3d-wardrobe-clear-all-btn')?.addEventListener('click', () => {
      commit(
        {
          ...state,
          equippedAccessories: { hat: null, glasses: null, color: null, effect: null },
        },
        { inPlace: 'pet', animClass: 'is-petted' }
      );
      renderActiveTab();
    });
    for (const tabBtn of bodyEl.querySelectorAll('[data-wardrobe-anim-state]')) {
      tabBtn.addEventListener('click', () => {
        const nextState = tabBtn.dataset.wardrobeAnimState || 'idle';
        if (nextState === activeWardrobeAnimState) return;
        activeWardrobeAnimState = nextState;
        renderActiveTab();
      });
    }
    bodyEl.querySelector('#m3d-wardrobe-clear-anims-btn')?.addEventListener('click', () => {
      commit(clearEquippedPetAnimations(state, activeWardrobeAnimState), { inPlace: 'pet' });
      renderActiveTab();
    });

    for (const qCard of bodyEl.querySelectorAll('[data-quick-pet-uid]')) {
      qCard.addEventListener('click', () => {
        const uid = qCard.dataset.quickPetUid;
        if (!uid || uid === state.activePetUid) return;
        commit(setActivePet(state, uid), { inPlace: 'pet', animClass: 'is-swap-right' });
      });
    }

    bodyEl.querySelector('#m3d-pet-prev-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      cycleOwnedPet(-1);
    });
    bodyEl.querySelector('#m3d-pet-next-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      cycleOwnedPet(1);
    });

    bodyEl.querySelector('#m3d-pet-randomize-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      handleRandomizeLook(en);
    });
    bodyEl.querySelector('#m3d-shop-randomize-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      clearShopPreview();
      handleRandomizeLook(en);
    });
    bodyEl.querySelector('#m3d-shop-clear-preview-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (activeShopCat === 'profile') {
        clearShopProfilePreview();
        updateShopProfileInPlace();
      } else {
        clearShopPreview();
        updateShopInPlace('');
      }
    });

    bodyEl.querySelector('#m3d-open-my-pets-btn')?.addEventListener('click', () => {
      openPetCatalogOverlay({
        state,
        mode: 'owned',
        onSelectPet: (uid) => {
          commit(setActivePet(state, uid), { inPlace: 'pet', animClass: 'is-swap-right' });
        },
      });
    });

    bodyEl.querySelector('#m3d-open-full-catalog-btn')?.addEventListener('click', () => {
      openPetCatalogOverlay({
        state,
        mode: 'all',
        onSelectPet: (uid) => {
          commit(setActivePet(state, uid));
          toast(en ? 'Active pet updated!' : '¡Mascota activa actualizada!');
        },
      });
    });

    bodyEl.querySelector('#m3d-pet-rename-btn')?.addEventListener('click', () => {
      const inp = bodyEl.querySelector('#m3d-pet-rename-input');
      const val = inp?.value || '';
      if (val.trim()) {
        commit(renamePet(state, state.activePetUid, val), { inPlace: 'pet' });
        toast(en ? 'Pet renamed!' : '¡Mascota renombrada!');
      }
    });

    bodyEl.querySelector('#m3d-toggle-floating-pet')?.addEventListener('change', (e) => {
      const checked = Boolean(e.target?.checked);
      saveStateOnly(setFloatingPetEnabled(state, checked));
      toast(
        checked
          ? en ? 'Floating pet enabled.' : 'Mascota flotante activada.'
          : en ? 'Floating pet hidden.' : 'Mascota flotante oculta.'
      );
    });

    bodyEl.querySelector('#m3d-toggle-streak-notifs')?.addEventListener('change', async (e) => {
      const input = e.target;
      const checked = Boolean(input?.checked);
      if (!checked) {
        setStreakNotificationsEnabled(false);
        toast(en ? 'Streak reminders turned off.' : 'Recordatorios desactivados.');
        return;
      }
      const res = await requestStreakNotificationPermission();
      if (res.ok) {
        void sendStreakConfirmationNotification({ en });
        void checkStreakNotifications(state, { en });
        toast(en ? 'Reminders enabled!' : '¡Recordatorios activados!');
      } else {
        if (input) input.checked = false;
        const msg =
          res.reason === 'native_unsupported'
            ? en
              ? 'This APK version does not include the native notification bridge yet.'
              : 'Esta versión de la APK aún no incluye el puente nativo de notificaciones.'
            : res.reason === 'unsupported'
              ? en
                ? 'Notifications are not supported in this browser.'
                : 'Tu navegador no soporta notificaciones.'
              : en
                ? 'Allow notifications in your browser settings.'
                : 'Permite las notificaciones en tu navegador.';
        toast(msg, true);
      }
    });

    const openChestByEntry = (chestEntry, sourceEl = null, onAfterClose = null) => {
      if (!chestEntry) return;
      const activeBefore = getActivePet(state);
      let pendingChestCoins = 0;
      let coinsBeforeChest = state.coins;
      showChestOpeningOverlay({
        chestEntry,
        activeSpeciesId: activeBefore.species.id,
        activeEquipped: state.equippedAccessories,
        onOpen: (uid) => {
          coinsBeforeChest = state.coins;
          const res = openChest(state, uid);
          if (res.ok) {
            pendingChestCoins = Number(res.totalBonusCoins) || 0;
            commit(res.state);
          }
          return res;
        },
        onEquipAccessory: (cat, accId) => {
          commit(equipAccessory(state, cat, accId));
          toast(en ? 'Accessory equipped!' : '¡Accesorio equipado!');
        },
        onEquipAnimation: (animId) => {
          const res = toggleEquipPetAnimation(state, animId);
          if (res.ok) {
            commit(res.state);
            toast(en ? 'Animation equipped!' : '¡Animación equipada!');
          } else if (res.reason === 'slots_full') {
            toast(en ? 'All 3 animation slots for that state are full.' : 'Ya tienes 3/3 animaciones en ese estado.');
          }
          return res;
        },
        onClose: () => {
          if (pendingChestCoins > 0) {
            flyCoinsToCounter(sourceEl || bodyEl, pendingChestCoins, coinsBeforeChest, coinsBeforeChest + pendingChestCoins);
          }
          onAfterClose?.();
        },
      });
    };

    bodyEl.querySelector('#m3d-claim-daily-btn')?.addEventListener('click', (e) => {
      const btn = e.currentTarget;
      const prevCoins = state.coins;
      const res = claimDailyReward(state);
      if (!res.ok) return;
      const r = res.reward;
      const gainedCoins = Math.max(0, res.state.coins - prevCoins);
      commit(res.state);
      if (gainedCoins > 0) {
        flyCoinsToCounter(btn, gainedCoins, prevCoins, res.state.coins);
      }
      if (r.eggId) {
        flyItemToTab(btn, 'eggs', {
          html: renderEggSvg(r.eggId, { size: 30 }),
          color: '#38bdf8',
          delayMs: gainedCoins > 0 ? 120 : 0,
        });
      }
      if (r.accessoryId) {
        const def = getAccessoryDef(r.accessoryId);
        flyItemToTab(btn, 'pet', {
          html: renderAccessoryPreviewSvg(r.accessoryId, 30, { speciesId: getActivePet(state).species.id }),
          color: def ? getRarityMeta(def.rarity).color : '#fde047',
          delayMs: gainedCoins > 0 ? 150 : 0,
        });
      }
      const baseMsg = en ? `Day ${state.totalStreak} claimed: ${r.labelEn}` : `¡Día ${state.totalStreak} reclamado! ${r.label}`;
      if (res.milestone?.kind === 'day10_hearts') {
        toast(baseMsg);
      } else if (res.heartsRestored && state.heartsRevealed) {
        toast(
          en
            ? `${baseMsg} · 3 streak hearts refilled!`
            : `${baseMsg} · ¡Tus 3 corazones se restablecieron!`
        );
      } else {
        toast(baseMsg);
      }
      if (r.grantedChest) {
        openChestByEntry(r.grantedChest, btn, () => {
          if (res.milestone) maybeShowPendingMilestone();
        });
      } else if (res.milestone) {
        setTimeout(() => {
          maybeShowPendingMilestone();
        }, 280);
      }
    });

    for (const openChestBtn of bodyEl.querySelectorAll('[data-open-chest]')) {
      openChestBtn.addEventListener('click', () => {
        const uid = openChestBtn.dataset.openChest;
        const entry = (state.chests || []).find((c) => c.uid === uid);
        if (entry) openChestByEntry(entry, openChestBtn);
      });
    }

    for (const buyBtn of bodyEl.querySelectorAll('[data-buy-egg]')) {
      buyBtn.addEventListener('click', () => {
        const eggId = buyBtn.dataset.buyEgg;
        const prevCoins = state.coins;
        const res = buyEgg(state, eggId);
        if (!res.ok) {
          toast(en ? 'Not enough coins.' : 'No tienes suficientes monedas.', true);
          return;
        }
        if (coinsChipEl && res.state.coins < prevCoins) pulseElement(coinsChipEl, 'is-spent', 360);
        flyItemToTab(buyBtn, 'eggs', {
          html: renderEggSvg(eggId, { size: 30 }),
          color: '#38bdf8',
        });
        commit(res.state);
        toast(
          res.placedInIncubator
            ? en ? 'Egg placed in incubator!' : '¡Huevo colocado en la incubadora!'
            : en ? 'Egg saved in your bag!' : '¡Huevo guardado en tu bolsa!'
        );
      });
    }

    for (const placeBtn of bodyEl.querySelectorAll('[data-place-egg]')) {
      placeBtn.addEventListener('click', () => {
        const res = placeInventoryEggInIncubator(state, placeBtn.dataset.placeEgg);
        if (!res.ok) {
          toast(en ? 'Incubator is full.' : 'La incubadora está llena.', true);
          return;
        }
        commit(res.state);
      });
    }

    for (const spdBtn of bodyEl.querySelectorAll('[data-speedup-slot]')) {
      spdBtn.addEventListener('click', () => {
        const res = speedUpIncubator(state, spdBtn.dataset.speedupSlot);
        if (!res.ok) {
          toast(en ? 'Not enough coins.' : 'No tienes suficientes monedas.', true);
          return;
        }
        commit(res.state);
        toast(en ? 'Egg is ready to hatch!' : '¡El huevo está listo para eclosionar!');
      });
    }

    for (const hatchBtn of bodyEl.querySelectorAll('[data-hatch-slot]')) {
      hatchBtn.addEventListener('click', () => {
        const activeBefore = getActivePet(state);
        const prevCoins = state.coins;
        const res = hatchIncubatorEgg(state, hatchBtn.dataset.hatchSlot);
        if (!res.ok) return;
        const bonusCoins = res.bonusCoins || res.duplicateBonusCoins || 0;
        commit(res.state);
        showHatchReveal({
          rewardType: res.rewardType,
          rolledRarity: res.rolledRarity,
          species: res.species,
          accessory: res.accessory,
          activeSpeciesId: activeBefore.species.id,
          activeEquipped: state.equippedAccessories,
          isDuplicate: res.isDuplicate,
          bonusCoins,
          onEquipAccessory: (acc) => {
            if (!acc) return;
            commit(equipAccessory(state, acc.category, acc.id));
            toast(en ? 'Accessory equipped!' : '¡Accesorio equipado!');
          },
          onClose: () => {
            if (bonusCoins > 0) {
              flyCoinsToCounter(hatchBtn, bonusCoins, prevCoins, res.state.coins);
            } else if (res.rewardType === 'accessory' && res.accessory) {
              flyItemToTab(hatchBtn, 'pet', {
                html: renderAccessoryPreviewSvg(res.accessory.id, 30, { speciesId: activeBefore.species.id }),
                color: getRarityMeta(res.accessory.rarity).color,
              });
            }
          },
        });
      });
    }

    for (const catBtn of bodyEl.querySelectorAll('[data-shop-cat]')) {
      catBtn.addEventListener('click', () => {
        const nextCat = catBtn.dataset.shopCat || 'hat';
        const prevCat = activeShopCat;
        if (nextCat === prevCat) return;
        activeShopCat = nextCat;
        if (nextCat === 'profile' || prevCat === 'profile' || nextCat === 'anim' || prevCat === 'anim') {
          renderActiveTab();
          return;
        }
        // Only swap the accessories grid & active pill class — keep the pet viewer completely untouched!
        const enNow = isEn();
        for (const p of bodyEl.querySelectorAll('[data-shop-cat]')) {
          p.classList.toggle('is-active', p.dataset.shopCat === activeShopCat);
        }
        const gridEl = bodyEl.querySelector('.m3d-shop-scroll-area .m3d-shop-grid');
        const scroller = bodyEl.querySelector('.m3d-shop-scroll-area');
        if (!gridEl) {
          renderActiveTab();
          return;
        }
        const activeSpecies = getActivePet(state).species;
        gridEl.innerHTML = SHOP_ACCESSORIES.filter((a) => a.category === activeShopCat)
          .map((acc) => renderShopAccCardHtml(acc, activeSpecies.id, enNow))
          .join('');
        // Wire preview-tap listeners on the newly rendered cards
        for (const tapEl of gridEl.querySelectorAll('[data-try-acc-tap]')) {
          tapEl.addEventListener('click', () => {
            const def = getAccessoryDef(tapEl.dataset.tryAccTap);
            if (!def || state.ownedAccessories.includes(def.id)) return;
            toggleShopPreview(def);
            updateShopInPlace('is-petted');
          });
        }
        if (scroller) scroller.scrollTop = 0;
        updateShopInPlace('');
      });
    }

    for (const card of bodyEl.querySelectorAll('[data-anim-card-id]')) {
      const def = getPetAnimationDef(card.dataset.animCardId);
      if (!def) continue;
      card.querySelector('[data-try-anim-tap]')?.addEventListener('click', () => {
        if ((state.ownedAnimations || []).includes(def.id)) {
          playOneShotPetAnimation(bodyEl.querySelector('#m3d-shop-stage'), def, { burst: true });
          return;
        }
        const active = toggleShopAnimPreview(def);
        updateShopInPlace('');
        if (active) {
          playOneShotPetAnimation(bodyEl.querySelector('#m3d-shop-stage'), def, { burst: true });
        }
      });
      const actionWrap = card.querySelector('.m3d-acc-card-action');
      if (actionWrap) wireShopAnimActionWrap(actionWrap, card, def, en);
    }
    for (const tabBtn of bodyEl.querySelectorAll('[data-shop-anim-state]')) {
      tabBtn.addEventListener('click', () => {
        const nextState = tabBtn.dataset.shopAnimState || 'idle';
        if (nextState === activeShopAnimState) return;
        activeShopAnimState = nextState;
        renderActiveTab();
      });
    }
    const shopAnimSlotsWrap = bodyEl.querySelector('#m3d-shop-anim-slots-wrap');
    if (shopAnimSlotsWrap) wireSlotRemoveButtons(shopAnimSlotsWrap, 'shop');

    // ── Profile shop wiring (inside main Tienda -> Perfiles) ───────────
    for (const el of bodyEl.querySelectorAll('[data-try-pf-banner], [data-try-pf-banner-btn]')) {
      el.addEventListener('click', () => {
        const id = el.dataset.tryPfBanner || el.dataset.tryPfBannerBtn;
        if (!id) return;
        shopProfilePreview.banner = shopProfilePreview.banner === id ? null : id;
        updateShopProfileInPlace();
      });
    }

    for (const el of bodyEl.querySelectorAll('[data-try-pf-avatar], [data-try-pf-avatar-btn]')) {
      el.addEventListener('click', () => {
        const id = el.dataset.tryPfAvatar || el.dataset.tryPfAvatarBtn;
        if (!id) return;
        shopProfilePreview.avatar = shopProfilePreview.avatar === id ? null : id;
        updateShopProfileInPlace();
      });
    }

    bodyEl.querySelector('#m3d-shop-buy-slot')?.addEventListener('click', async () => {
      if (profilePurchaseBusy) return;
      profilePurchaseBusy = true;
      const prevCoins = state.coins;
      const res = await buyProfileSlot();
      profilePurchaseBusy = false;
      if (res.ok) {
        state = res.state;
        displayedCoinsValue = state.coins;
        if (coinsChipEl && state.coins < prevCoins) pulseElement(coinsChipEl, 'is-spent', 360);
        syncModalChrome();
        renderActiveTab();
        toast(en ? 'New profile slot unlocked!' : '¡Nuevo espacio de perfil desbloqueado!');
      } else if (res.reason === 'insufficient_coins') {
        toast(en ? 'Not enough coins.' : 'No tienes suficientes monedas.', true);
      }
    });

    for (const btn of bodyEl.querySelectorAll('[data-pf-buy-banner]')) {
      btn.addEventListener('click', async () => {
        if (profilePurchaseBusy) return;
        const id = btn.dataset.pfBuyBanner;
        if (!id) return;
        profilePurchaseBusy = true;
        const prevCoins = state.coins;
        const res = await buyProfileBanner(id);
        profilePurchaseBusy = false;
        if (res.ok) {
          state = res.state;
          displayedCoinsValue = state.coins;
          if (shopProfilePreview.banner === id) shopProfilePreview.banner = null;
          if (coinsChipEl && state.coins < prevCoins) pulseElement(coinsChipEl, 'is-spent', 360);
          syncModalChrome();
          renderActiveTab();
          toast(en ? `Unlocked "${res.banner.nameEn}"!` : `¡Banner "${res.banner.name}" desbloqueado!`);
        } else if (res.reason === 'insufficient_coins') {
          toast(en ? 'Not enough coins.' : 'No tienes suficientes monedas.', true);
        }
      });
    }

    for (const btn of bodyEl.querySelectorAll('[data-pf-buy-avatar]')) {
      btn.addEventListener('click', async () => {
        if (profilePurchaseBusy) return;
        const id = btn.dataset.pfBuyAvatar;
        if (!id) return;
        profilePurchaseBusy = true;
        const prevCoins = state.coins;
        const res = await buyProfileAvatar(id);
        profilePurchaseBusy = false;
        if (res.ok) {
          state = res.state;
          displayedCoinsValue = state.coins;
          if (shopProfilePreview.avatar === id) shopProfilePreview.avatar = null;
          if (coinsChipEl && state.coins < prevCoins) pulseElement(coinsChipEl, 'is-spent', 360);
          syncModalChrome();
          renderActiveTab();
          toast(en ? `Unlocked "${res.avatar.nameEn}"!` : `¡Avatar "${res.avatar.name}" desbloqueado!`);
        } else if (res.reason === 'insufficient_coins') {
          toast(en ? 'Not enough coins.' : 'No tienes suficientes monedas.', true);
        }
      });
    }

    for (const tapEl of bodyEl.querySelectorAll('[data-try-acc-tap]')) {
      tapEl.addEventListener('click', () => {
        const def = getAccessoryDef(tapEl.dataset.tryAccTap);
        if (!def || state.ownedAccessories.includes(def.id)) return;
        toggleShopPreview(def);
        updateShopInPlace('is-petted');
      });
    }

    for (const tryBtn of bodyEl.querySelectorAll('[data-try-acc]')) {
      tryBtn.addEventListener('click', () => {
        const def = getAccessoryDef(tryBtn.dataset.tryAcc);
        if (!def || state.ownedAccessories.includes(def.id)) return;
        toggleShopPreview(def);
        updateShopInPlace('is-petted');
      });
    }

    for (const buyAccBtn of bodyEl.querySelectorAll('[data-buy-acc]')) {
      buyAccBtn.addEventListener('click', () => {
        const accId = buyAccBtn.dataset.buyAcc;
        const prevCoins = state.coins;
        const res = buyAccessory(state, accId);
        if (!res.ok) {
          toast(en ? 'Not enough coins.' : 'No tienes suficientes monedas.', true);
          return;
        }
        if (res.accessory) {
          delete shopPreviewEquipped[res.accessory.category];
          flyItemToTab(buyAccBtn, 'pet', {
            html: renderAccessoryPreviewSvg(res.accessory.id, 30, { speciesId: getActivePet(state).species.id }),
            color: getRarityMeta(res.accessory.rarity).color,
          });
        }
        if (coinsChipEl && res.state.coins < prevCoins) pulseElement(coinsChipEl, 'is-spent', 360);
        commit(res.state, { inPlace: 'shop', animClass: 'is-shuffling' });
        toast(en ? 'Accessory unlocked & sent to Outfit!' : '¡Accesorio comprado y enviado a Atuendo!');
      });
    }

    for (const eqBtn of bodyEl.querySelectorAll('[data-equip-acc]')) {
      eqBtn.addEventListener('click', () => {
        delete shopPreviewEquipped[eqBtn.dataset.accCat];
        commit(equipAccessory(state, eqBtn.dataset.accCat, eqBtn.dataset.equipAcc), {
          inPlace: 'shop',
          animClass: 'is-petted',
        });
      });
    }

    // ── Christmas Pass (Pase) event wiring ─────────────────────────────
    bodyEl.querySelector('#m3d-pass-clear-preview-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      clearPassPreview();
      updatePassInPlace('');
    });

    bodyEl.querySelector('#m3d-pass-go-outfit-btn')?.addEventListener('click', () => {
      clearPassPreview();
      activeTab = 'pet';
      activeWardrobePane = 'clothes';
      renderActiveTab();
    });

    for (const seasonBtn of bodyEl.querySelectorAll('[data-pass-season]')) {
      seasonBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const nextSeason = seasonBtn.dataset.passSeason === 'january' ? 'january' : 'christmas';
        if (nextSeason === activePassSeason) return;
        activePassSeason = nextSeason;
        renderActiveTab();
      });
    }

    bodyEl.querySelector('#m3d-claim-pass-btn')?.addEventListener('click', (e) => {
      const btn = e.currentTarget;
      const prevCoins = state.coins;
      const res = claimChristmasPass(state);
      if (!res.ok) {
        if (res.reason === 'locked') {
          toast(en ? 'Available from December 24 to 31!' : '¡Disponible desde el 24 hasta el 31 de diciembre!', true);
        } else if (res.reason === 'expired') {
          toast(en ? 'The pass ended on December 31.' : 'El pase estuvo disponible del 24 al 31 de diciembre.', true);
        }
        return;
      }
      saveStateOnly(res.state);
      void grantChristmasPassProfileRewards();
      playPassClaimAnimation(btn, {
        pets: res.pets || [],
        items: res.items || [],
        animations: res.animations || [],
        coinsAwarded: res.coinsAwarded,
        fromCoins: prevCoins,
        toCoins: res.state.coins,
      });
      renderActiveTab();
      toast(
        en
          ? `Merry Christmas! +${(res.pets || []).length} pets, +${(res.animations || []).length} animations, +${res.items.length} gifts & +${res.coinsAwarded} coins!`
          : `¡Feliz Navidad! +${(res.pets || []).length} mascotas, +${(res.animations || []).length} animaciones, +${res.items.length} regalos y +${res.coinsAwarded} monedas.`
      );
    });

    for (const catBtn of bodyEl.querySelectorAll('[data-pass-cat]')) {
      catBtn.addEventListener('click', () => {
        const nextCat = catBtn.dataset.passCat || 'all';
        activePassCat = nextCat;
        if (nextCat === 'profile') {
          passPreviewEquipped = {};
          passPreviewItem = null;
        } else if (nextCat !== 'all') {
          passPreviewItem = null;
        }
        renderActiveTab();
      });
    }

    for (const tapEl of bodyEl.querySelectorAll('[data-pass-try-gift-tap]')) {
      tapEl.addEventListener('click', () => {
        togglePassGiftPreview(tapEl.dataset.passTryGiftTap);
        updatePassInPlace('');
      });
    }

    for (const tryBtn of bodyEl.querySelectorAll('[data-pass-try-gift]')) {
      tryBtn.addEventListener('click', () => {
        togglePassGiftPreview(tryBtn.dataset.passTryGift);
        updatePassInPlace('');
      });
    }

    for (const tapEl of bodyEl.querySelectorAll('[data-pass-try-tap]')) {
      tapEl.addEventListener('click', () => {
        const def = getAccessoryDef(tapEl.dataset.passTryTap);
        if (!def) return;
        togglePassPreview(def);
        updatePassInPlace('is-petted');
      });
    }

    for (const tryBtn of bodyEl.querySelectorAll('[data-pass-try]')) {
      tryBtn.addEventListener('click', () => {
        const def = getAccessoryDef(tryBtn.dataset.passTry);
        if (!def) return;
        togglePassPreview(def);
        updatePassInPlace('is-petted');
      });
    }

    for (const eqBtn of bodyEl.querySelectorAll('[data-pass-equip]')) {
      eqBtn.addEventListener('click', () => {
        const accId = eqBtn.dataset.passEquip;
        if (!state.ownedAccessories.includes(accId)) return;
        commit(equipAccessory(state, eqBtn.dataset.accCat, accId), {
          inPlace: 'pass',
          animClass: 'is-petted',
        });
      });
    }

    for (const card of bodyEl.querySelectorAll('[data-pass-anim-id]')) {
      const def = getPetAnimationDef(card.dataset.passAnimId);
      if (!def) continue;
      card.querySelector('[data-pass-try-anim-tap]')?.addEventListener('click', () => {
        const active = togglePassAnimPreview(def);
        updatePassInPlace('');
        if (active) {
          playOneShotPetAnimation(bodyEl.querySelector('#m3d-pass-stage'), def, { burst: true });
        }
      });
      const actionWrap = card.querySelector('.m3d-acc-card-action');
      if (actionWrap) wirePassAnimActionWrap(actionWrap, def, en);
    }
  };

  const renderActiveTab = () => {
    const en = isEn();
    syncModalChrome();
    bodyEl.innerHTML =
      activeTab === 'pet'
        ? renderPetTab(en)
        : activeTab === 'streak'
          ? renderStreakTab(en)
          : activeTab === 'eggs'
            ? renderEggsTab(en)
            : activeTab === 'pass'
              ? renderPassTab(en)
              : renderShopTab(en);
    bindBodyEvents();
  };

  // Persistent shell event listeners (bound ONCE)
  closeBtnEl?.addEventListener('click', () => close());
  for (const btn of tabBtns) {
    btn.addEventListener('click', () => {
      const nextTab = btn.dataset.tab || 'pet';
      if (nextTab === activeTab) return;
      if (activeTab === 'shop') {
        clearShopPreview();
        clearShopProfilePreview();
      }
      if (activeTab === 'pass') {
        clearPassPreview();
      }
      activeTab = nextTab;
      renderActiveTab();
      if (nextTab === 'pass' && passSubtabsWrapEl && typeof passSubtabsWrapEl.scrollIntoView === 'function') {
        requestAnimationFrame(() => {
          passSubtabsWrapEl.scrollIntoView({ behavior: 'smooth', inline: 'end', block: 'nearest' });
        });
      }
    });
  }
  for (const sbtn of passSubtabBtns) {
    sbtn.addEventListener('click', () => {
      const nextSeason = sbtn.dataset.passSeasonTop === 'january' ? 'january' : 'christmas';
      if (activeTab === 'pass' && nextSeason === activePassSeason) return;
      activePassSeason = nextSeason;
      activeTab = 'pass';
      renderActiveTab();
    });
  }

  const startCountdownTick = () => {
    stopCountdownTick();
    timerId = setInterval(() => {
      if (modal.hidden) return;
      const now = Date.now();
      const realPassCd = getChristmasPassCountdown(now);
      if (realPassCd.phase !== lastPassPhase) {
        lastPassPhase = realPassCd.phase;
        syncModalChrome();
        if (activeTab === 'pass') {
          renderActiveTab();
          return;
        }
      }
      if (activeTab === 'pass') {
        if (activePassSeason === 'january') return;
        if (!realPassCd.expired) {
          const el = bodyEl.querySelector('#m3d-pass-countdown');
          if (el) el.textContent = formatPassCountdown(realPassCd, isEn());
        }
        return;
      }
      if (activeTab !== 'eggs') return;
      let newlyReady = false;
      for (const slot of state.incubator) {
        const el = bodyEl.querySelector(`[data-inc-countdown="${slot.uid}"]`);
        const rem = Math.max(0, slot.finishAt - now);
        if (el) {
          el.textContent = rem <= 0 ? (isEn() ? 'Ready to hatch!' : '¡Listo para eclosionar!') : formatRemainingMs(rem);
        }
        if (rem <= 0 && !el?.closest('.is-ready')) {
          newlyReady = true;
        }
      }
      if (newlyReady) {
        void checkStreakNotifications(state, { en: isEn() });
        renderActiveTab();
      }
    }, 1000);
  };

  const stopCountdownTick = () => {
    if (timerId) {
      clearInterval(timerId);
      timerId = 0;
    }
  };

  const open = (tab = null) => {
    if (tab) activeTab = tab;
    const ev = evaluateDailyStatus(state);
    if (ev.status === 'streak_lost' || ev.status === 'heart_saved') {
      saveStateOnly(ev.state);
    } else {
      state = ev.state;
    }
    modal.hidden = false;
    renderActiveTab();
    startCountdownTick();
    if (state.streakHeartSavedPending) {
      const saved = state.streakHeartSavedPending;
      saveStateOnly(acknowledgeHeartSaved(state));
      const en = isEn();
      toast(
        en
          ? `A heart saved your ${saved.streakKept}-day streak! ${saved.remainingHearts}/${MAX_STREAK_HEARTS} hearts left.`
          : `¡Un corazón salvó tu racha de ${saved.streakKept} ${saved.streakKept === 1 ? 'día' : 'días'}! Te quedan ${saved.remainingHearts}/${MAX_STREAK_HEARTS} corazones.`
      );
    } else if (state.streakLostPending) {
      maybeShowPendingLoss();
    } else if (state.pendingMilestone) {
      maybeShowPendingMilestone();
    }
  };

  const goToProfileShop = (hintMsg = '') => {
    document.getElementById('m3d-profiles-overlay')?.remove();
    clearShopPreview();
    clearShopProfilePreview();
    activeTab = 'shop';
    activeShopCat = 'profile';
    renderActiveTab();
    if (hintMsg) toast(hintMsg);
  };

  const openProfilesOverlay = () => {
    document.getElementById('m3d-profiles-overlay')?.remove();
    const en = isEn();
    let mode = 'list'; // 'list' | 'create' | 'edit'
    let editingId = null;
    let confirmDeleteId = null;
    let draftName = '';
    let draftAvatar = '😊';
    let draftBanner = 'banner_night';
    let draftColor = PROFILE_COLORS[0];
    let statusMsg = '';
    let busy = false;

    const overlay = document.createElement('div');
    overlay.id = 'm3d-profiles-overlay';
    overlay.className = 'm3d-profiles-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', en ? 'Profiles' : 'Perfiles');

    const renderOverlay = () => {
      const reg = loadProfilesRegistry();
      const account = reg.account;
      const nativeOk = isNativeVaultAvailable();
      const outdatedApk = isOutdatedNativeApk();
      const nativeGranted = isNativeVaultAccessGranted();
      const slotPrice = getProfileSlotPrice(account.unlockedSlots);
      const canCreateMore = reg.profiles.length < account.unlockedSlots;

      const vaultNoteHtml = outdatedApk
        ? `<div class="m3d-vault-note is-warn">
             <span class="m3d-vault-copy">${SVG_WARN}<span>${en ? `Update the Made3D APK to back up your profile in <strong>${escapeHtml(VAULT_FOLDER_NAME)}</strong>. Your current data is safe while you don't uninstall.` : `Actualiza la APK de Made3D para guardar respaldo en <strong>${escapeHtml(VAULT_FOLDER_NAME)}</strong>. Tu progreso actual sigue guardado mientras no desinstales.`}</span></span>
           </div>`
        : nativeOk
          ? nativeGranted
            ? `<div class="m3d-vault-note is-ok"><span class="m3d-vault-copy">${SVG_CHECK}<span>${en ? `Backup active in <strong>${escapeHtml(VAULT_FOLDER_NAME)}</strong>` : `Respaldo activo en <strong>${escapeHtml(VAULT_FOLDER_NAME)}</strong>`}</span></span></div>`
            : `<div class="m3d-vault-note is-warn">
                 <span class="m3d-vault-copy">${SVG_FOLDER}<span>${en ? `Enable permission to back up in <strong>${escapeHtml(VAULT_FOLDER_NAME)}</strong>` : `Activa el permiso para guardar en <strong>${escapeHtml(VAULT_FOLDER_NAME)}</strong>`}</span></span>
                 <button type="button" class="m3d-action-btn is-primary" id="m3d-vault-grant-btn">${en ? 'Enable' : 'Activar'}</button>
               </div>`
          : `<div class="m3d-vault-note"><span class="m3d-vault-copy">${SVG_CHECK}<span>${en ? 'Auto-backup active.' : 'Respaldo automático activo.'}</span></span></div>`;

      const draftBannerDef = getProfileBannerDef(draftBanner);
      const formHtml =
        mode === 'create' || mode === 'edit'
          ? `
            <div class="m3d-profile-form">
              <div class="m3d-profile-form-head">
                <strong>${mode === 'create' ? (en ? 'New profile' : 'Nuevo perfil') : (en ? 'Edit profile' : 'Editar perfil')}</strong>
                <button type="button" class="m3d-action-btn" id="m3d-pf-cancel">${en ? 'Cancel' : 'Cancelar'}</button>
              </div>
              <div class="m3d-profile-live-preview" style="background:${escapeHtml(draftBannerDef.css)}; border-color:${escapeHtml(draftColor)};">
                ${renderBannerDecorSvg(draftBanner)}
                <div class="m3d-profile-item-avatar" style="background:${escapeHtml(draftColor)};">${renderProfileAvatarSvg(draftAvatar, 38)}</div>
                <div class="m3d-profile-item-info">
                  <strong>${escapeHtml(draftName.trim() || (en ? 'Your name' : 'Tu nombre'))}</strong>
                  <span class="m3d-profile-preview-sub">${escapeHtml(en ? draftBannerDef.nameEn : draftBannerDef.name)}</span>
                </div>
              </div>
              <input
                type="text"
                id="m3d-pf-name-input"
                class="m3d-profile-input"
                maxlength="25"
                value="${escapeHtml(draftName)}"
                placeholder="${en ? 'Profile name...' : 'Nombre del perfil...'}"
              />
              <div class="m3d-pf-section-label">${en ? 'Banner' : 'Banner'}</div>
              <div class="m3d-pf-banner-grid">
                ${PROFILE_BANNERS.map((b) => {
                  const owned = account.ownedBanners.includes(b.id);
                  const selected = draftBanner === b.id;
                  return `<button type="button" class="m3d-pf-banner-opt ${selected ? 'is-selected' : ''} ${!owned ? 'is-locked' : ''}" data-pf-banner="${escapeHtml(b.id)}" data-pf-banner-owned="${owned ? '1' : '0'}" style="background:${escapeHtml(b.css)};" title="${escapeHtml(en ? b.nameEn : b.name)}">${renderBannerDecorSvg(b.id)}${owned ? '' : `<span class="m3d-pf-lock-badge">${b.passOnly ? SVG_SNOWFLAKE : SVG_LOCK}</span>`}</button>`;
                }).join('')}
              </div>
              <div class="m3d-pf-section-label">${en ? 'Avatar' : 'Avatar'}</div>
              <div class="m3d-profile-picker-row">
                ${PROFILE_AVATAR_ITEMS.map((av) => {
                  const owned = account.ownedAvatars.includes(av.id);
                  const selected = draftAvatar === av.emoji || draftAvatar === av.id;
                  return `<button type="button" class="m3d-pf-avatar-opt ${selected ? 'is-selected' : ''} ${!owned ? 'is-locked' : ''}" data-pf-avatar="${escapeHtml(av.emoji)}" data-pf-avatar-owned="${owned ? '1' : '0'}" title="${escapeHtml(en ? av.nameEn : av.name)}">${renderProfileAvatarSvg(av.id, 28)}${owned ? '' : `<i class="m3d-pf-mini-lock">${av.passOnly ? SVG_SNOWFLAKE : SVG_LOCK}</i>`}</button>`;
                }).join('')}
              </div>
              <div class="m3d-pf-section-label">${en ? 'Color' : 'Color'}</div>
              <div class="m3d-profile-picker-row is-colors">
                ${PROFILE_COLORS.map(
                  (col) => `<button type="button" class="m3d-pf-color-opt ${draftColor === col ? 'is-selected' : ''}" data-pf-color="${escapeHtml(col)}" style="background:${escapeHtml(col)};" aria-label="${escapeHtml(col)}"></button>`
                ).join('')}
              </div>
              <button type="button" class="m3d-action-btn is-primary" id="m3d-pf-submit" ${busy ? 'disabled' : ''}>
                ${mode === 'create' ? (en ? 'Create profile' : 'Crear perfil') : (en ? 'Save changes' : 'Guardar')}
              </button>
            </div>
          `
          : '';

      const listHtml = reg.profiles
        .map((p) => {
          const isActive = p.id === reg.activeProfileId;
          const isConfirmingDel = confirmDeleteId === p.id;
          const bDef = getProfileBannerDef(p.banner);
          return `
            <div class="m3d-profile-item has-banner ${isActive ? 'is-active' : ''}" style="background:${escapeHtml(bDef.css)};">
              ${renderBannerDecorSvg(p.banner)}
              <div class="m3d-profile-item-avatar" style="background:${escapeHtml(p.color)};">${renderProfileAvatarSvg(p.avatar, 38)}</div>
              <div class="m3d-profile-item-info">
                <div class="m3d-profile-item-top">
                  <strong>${escapeHtml(p.name)}</strong>
                  ${isActive ? `<span class="m3d-profile-active-tag">${en ? 'Active' : 'Activo'}</span>` : ''}
                </div>
                <span class="m3d-profile-item-meta">
                  <span class="m3d-pf-meta-chip">${SVG_FLAME}${p.totalStreak}</span>
                  <span class="m3d-pf-meta-chip">${SVG_STAR_SM}${p.coins}</span>
                  <span class="m3d-pf-meta-chip">${SVG_PAW}${p.petsCount}</span>
                  <span class="m3d-pf-meta-chip">${SVG_SHIRT}${p.accCount}</span>
                </span>
              </div>
              <div class="m3d-profile-item-actions">
                ${
                  !isActive
                    ? `<button type="button" class="m3d-action-btn is-primary" data-pf-use="${escapeHtml(p.id)}" ${busy ? 'disabled' : ''}>${en ? 'Use' : 'Usar'}</button>`
                    : ''
                }
                <button type="button" class="m3d-action-btn m3d-icon-action-btn" data-pf-edit="${escapeHtml(p.id)}" ${busy ? 'disabled' : ''} title="${en ? 'Edit profile' : 'Editar perfil'}" aria-label="${en ? 'Edit profile' : 'Editar perfil'}">${SVG_EDIT}</button>
                ${
                  reg.profiles.length > 1
                    ? isConfirmingDel
                      ? `<button type="button" class="m3d-action-btn is-danger" data-pf-del-confirm="${escapeHtml(p.id)}" ${busy ? 'disabled' : ''}>${en ? 'Confirm' : 'Borrar'}</button>`
                      : `<button type="button" class="m3d-action-btn m3d-icon-action-btn" data-pf-del="${escapeHtml(p.id)}" ${busy ? 'disabled' : ''} title="${en ? 'Delete profile' : 'Eliminar perfil'}" aria-label="${en ? 'Delete profile' : 'Eliminar perfil'}">${SVG_TRASH}</button>`
                    : ''
                }
              </div>
            </div>
          `;
        })
        .join('');

      overlay.innerHTML = `
        <div class="m3d-profiles-card">
          <div class="m3d-profiles-head">
            <h3>${en ? 'Profiles' : 'Perfiles'} <span class="m3d-pf-slots-count">${reg.profiles.length}/${account.unlockedSlots}</span></h3>
            <div class="m3d-pf-head-right">
              <span class="m3d-stat-chip is-coins">✦ ${state.coins}</span>
              <button type="button" class="m3d-streak-close" id="m3d-profiles-close" aria-label="${en ? 'Close' : 'Cerrar'}">&times;</button>
            </div>
          </div>
          ${vaultNoteHtml}
          ${statusMsg ? `<div class="m3d-profile-status">${escapeHtml(statusMsg)}</div>` : ''}
          ${formHtml}
          <div class="m3d-profiles-list">${listHtml}</div>
          ${
            mode === 'list'
              ? `<div class="m3d-profiles-foot">
                   ${
                     canCreateMore
                       ? `<button type="button" class="m3d-action-btn is-primary" id="m3d-pf-new-btn">+ ${en ? 'New profile' : 'Nuevo perfil'}</button>`
                       : reg.profiles.length < MAX_PROFILES
                         ? `<button type="button" class="m3d-action-btn is-primary" id="m3d-pf-unlock-slot-btn">${SVG_UNLOCK}<span>${en ? 'Buy slot in Shop' : 'Comprar en Tienda'} (✦ ${slotPrice})</span></button>`
                         : ''
                   }
                 </div>`
              : ''
          }
        </div>
      `;

      overlay.querySelector('#m3d-profiles-close')?.addEventListener('click', () => overlay.remove());

      overlay.querySelector('#m3d-vault-grant-btn')?.addEventListener('click', () => {
        requestNativeVaultAccess();
        statusMsg = en
          ? 'Enable "All files access" and return to Made3D.'
          : 'Activa "Acceso a todos los archivos" y vuelve a Made3D.';
        renderOverlay();
      });

      overlay.querySelector('#m3d-pf-unlock-slot-btn')?.addEventListener('click', () => {
        goToProfileShop();
      });

      overlay.querySelector('#m3d-pf-new-btn')?.addEventListener('click', () => {
        mode = 'create';
        editingId = null;
        confirmDeleteId = null;
        draftName = en ? `Profile ${reg.profiles.length + 1}` : `Perfil ${reg.profiles.length + 1}`;
        const firstAv = PROFILE_AVATAR_ITEMS.find((a) => account.ownedAvatars.includes(a.id));
        draftAvatar = firstAv ? firstAv.emoji : '😊';
        draftBanner = account.ownedBanners[reg.profiles.length % account.ownedBanners.length] || 'banner_night';
        draftColor = PROFILE_COLORS[reg.profiles.length % PROFILE_COLORS.length];
        statusMsg = '';
        renderOverlay();
        overlay.querySelector('#m3d-pf-name-input')?.focus();
      });

      overlay.querySelector('#m3d-pf-cancel')?.addEventListener('click', () => {
        mode = 'list';
        editingId = null;
        statusMsg = '';
        renderOverlay();
      });

      const nameInput = overlay.querySelector('#m3d-pf-name-input');
      nameInput?.addEventListener('input', () => {
        draftName = nameInput.value;
        const previewName = overlay.querySelector('.m3d-profile-live-preview strong');
        if (previewName) previewName.textContent = draftName.trim() || (en ? 'Your name' : 'Tu nombre');
      });

      overlay.querySelectorAll('[data-pf-banner]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (btn.dataset.pfBannerOwned !== '1') {
            goToProfileShop(
              en
                ? 'Unlock banners in Shop -> Profiles or the Pass.'
                : 'Desbloquea banners en Tienda -> Perfiles o en el Pase.'
            );
            return;
          }
          draftBanner = btn.dataset.pfBanner;
          renderOverlay();
        });
      });

      overlay.querySelectorAll('[data-pf-avatar]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (btn.dataset.pfAvatarOwned !== '1') {
            goToProfileShop(
              en
                ? 'Unlock avatars in Shop -> Profiles or the Pass.'
                : 'Desbloquea avatares en Tienda -> Perfiles o en el Pase.'
            );
            return;
          }
          draftAvatar = btn.dataset.pfAvatar;
          renderOverlay();
        });
      });

      overlay.querySelectorAll('[data-pf-color]').forEach((btn) => {
        btn.addEventListener('click', () => {
          draftColor = btn.dataset.pfColor;
          renderOverlay();
        });
      });

      overlay.querySelector('#m3d-pf-submit')?.addEventListener('click', async () => {
        if (busy) return;
        const cleanName = String(draftName || '').trim();
        if (!cleanName) {
          statusMsg = en ? 'Enter a profile name.' : 'Escribe un nombre para el perfil.';
          renderOverlay();
          return;
        }
        busy = true;
        statusMsg = '';
        renderOverlay();
        if (mode === 'create') {
          const res = await createProfile({
            name: cleanName,
            avatar: draftAvatar,
            banner: draftBanner,
            color: draftColor,
          });
          busy = false;
          if (res.ok) {
            state = res.state;
            displayedCoinsValue = state.coins;
            clearShopPreview();
            clearShopProfilePreview();
            clearPassPreview();
            mode = 'list';
            statusMsg = en ? `Created "${res.profile.name}".` : `Perfil "${res.profile.name}" creado.`;
            syncTriggerButton();
            syncModalChrome();
            renderActiveTab();
          } else if (res.reason === 'slot_locked') {
            goToProfileShop(
              en ? 'Unlock an extra slot in Shop -> Profiles.' : 'Desbloquea un espacio extra en Tienda -> Perfiles.'
            );
            return;
          } else {
            statusMsg = en ? 'Maximum number of profiles reached.' : 'Límite máximo de perfiles alcanzado.';
          }
        } else if (mode === 'edit' && editingId) {
          const res = await renameProfile(editingId, cleanName, {
            avatar: draftAvatar,
            banner: draftBanner,
            color: draftColor,
          });
          busy = false;
          if (res.ok) {
            mode = 'list';
            editingId = null;
            statusMsg = en ? 'Profile updated.' : 'Perfil actualizado.';
            syncModalChrome();
            if (activeTab === 'shop' && activeShopCat === 'profile') renderActiveTab();
          }
        }
        renderOverlay();
      });

      overlay.querySelectorAll('[data-pf-use]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          if (busy) return;
          busy = true;
          renderOverlay();
          const res = await switchProfile(btn.dataset.pfUse);
          busy = false;
          if (res.ok) {
            state = res.state;
            displayedCoinsValue = state.coins;
            clearShopPreview();
            clearShopProfilePreview();
            clearPassPreview();
            confirmDeleteId = null;
            statusMsg = en ? `Active: ${res.profile.name}` : `Activo: ${res.profile.name}`;
            syncTriggerButton();
            syncModalChrome();
            renderActiveTab();
          }
          renderOverlay();
        });
      });

      overlay.querySelectorAll('[data-pf-edit]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const target = reg.profiles.find((p) => p.id === btn.dataset.pfEdit);
          if (!target) return;
          mode = 'edit';
          editingId = target.id;
          confirmDeleteId = null;
          draftName = target.name;
          draftAvatar = target.avatar;
          draftBanner = target.banner || 'banner_night';
          draftColor = target.color;
          statusMsg = '';
          renderOverlay();
          overlay.querySelector('#m3d-pf-name-input')?.focus();
        });
      });

      overlay.querySelectorAll('[data-pf-del]').forEach((btn) => {
        btn.addEventListener('click', () => {
          confirmDeleteId = btn.dataset.pfDel;
          renderOverlay();
        });
      });

      overlay.querySelectorAll('[data-pf-del-confirm]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          if (busy) return;
          busy = true;
          renderOverlay();
          const res = await deleteProfile(btn.dataset.pfDelConfirm);
          busy = false;
          confirmDeleteId = null;
          if (res.ok) {
            state = res.state;
            displayedCoinsValue = state.coins;
            clearShopPreview();
            clearShopProfilePreview();
            clearPassPreview();
            statusMsg = en ? 'Profile deleted.' : 'Perfil eliminado.';
            syncTriggerButton();
            syncModalChrome();
            renderActiveTab();
          }
          renderOverlay();
        });
      });
    };

    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) overlay.remove();
    });

    document.body.appendChild(overlay);
    renderOverlay();
  };

  profileBtnEl?.addEventListener('click', () => {
    setCinMenuOpen(false);
    openProfilesOverlay();
  });

  cinMenuBtnEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    const isOpen = Boolean(cinMenuPopoverEl && !cinMenuPopoverEl.hidden);
    setCinMenuOpen(!isOpen);
  });

  cinMenuPopoverEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    const toggleBtn = e.target.closest?.('#m3d-cin-as-made-toggle');
    if (toggleBtn) {
      cinPreviewAsMade = !cinPreviewAsMade;
      syncModalChrome();
      return;
    }
    const btn = e.target.closest?.('[data-preview-cin]');
    if (!btn) return;
    runCinPreview(btn.dataset.previewCin);
  });

  document.addEventListener('click', (e) => {
    if (!cinMenuPopoverEl || cinMenuPopoverEl.hidden) return;
    if (cinMenuWrapEl && cinMenuWrapEl.contains(e.target)) return;
    setCinMenuOpen(false);
  });

  const close = () => {
    setCinMenuOpen(false);
    if (heartsPreviewTimer) {
      clearTimeout(heartsPreviewTimer);
      heartsPreviewTimer = 0;
    }
    heartsPreviewForce = false;
    heartsJustRevealed = false;
    clearShopPreview();
    clearShopProfilePreview();
    clearPassPreview();
    modal.hidden = true;
    stopCountdownTick();
    document.getElementById('m3d-profiles-overlay')?.remove();
    document.getElementById('m3d-pet-catalog-overlay')?.remove();
    document.getElementById('m3d-chest-overlay')?.remove();
  };

  modal.addEventListener('click', (e) => {
    if (e.target === modal) close();
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (document.getElementById('m3d-milestone-cinematic')) {
        return;
      }
      if (cinMenuPopoverEl && !cinMenuPopoverEl.hidden) {
        setCinMenuOpen(false);
        return;
      }
      const pf = document.getElementById('m3d-profiles-overlay');
      if (pf) {
        pf.remove();
        return;
      }
      const chest = document.getElementById('m3d-chest-overlay');
      if (chest) {
        chest.remove();
        return;
      }
      const cat = document.getElementById('m3d-pet-catalog-overlay');
      if (cat) {
        cat.remove();
        return;
      }
      if (!modal.hidden) close();
    }
  });

  triggerBtn?.addEventListener('click', () => open());

  window.addEventListener('made3d:profiles-updated', () => {
    if (!modal.hidden) syncModalChrome();
  });

  syncStreakAcrossTabs((next) => {
    if (isSelfSaving) return;
    state = next;
    syncTriggerButton();
    if (!modal.hidden) {
      syncModalChrome();
      if (activeTab === 'pet') updatePetShowcaseInPlace();
      else if (activeTab === 'shop') updateShopInPlace();
      else if (activeTab === 'pass') updatePassInPlace();
      else renderActiveTab();
    }
  });

  syncTriggerButton();
  void checkStreakNotifications(state, { en: isEn() });

  return {
    open,
    close,
    getState: () => state,
    maybeShowPendingLoss,
    maybeShowPendingMilestone,
    maybeShowFirstPetWelcome,
  };
}
