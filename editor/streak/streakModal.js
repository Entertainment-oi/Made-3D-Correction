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

import {
  isEn,
  escapeHtml,
  spawnHeartPop,
  getAnimDurationMs,
  spawnAnimationFxBurst,
  replayClass,
  isReducedMotion,
  pulseElement,
  launchFlyingTokens,
  formatPassCountdown,
} from './modal/helpers.js';
import {
  FIRST_PET_WELCOME_SEEN_KEY,
  shouldShowFirstPetWelcome,
  markFirstPetWelcomeSeen,
  showFirstPetWelcomeAnimation,
  showStreakLostAnimation,
} from './modal/ceremonies.js';
import {
  showHatchReveal,
  renderChestRewardCardsHtml,
  bindChestRewardActions,
  showChestOpeningOverlay,
  showGiftChestPickerOverlay,
} from './modal/chestsAndHatch.js';
import { openPetCatalogOverlay } from './modal/catalogOverlay.js';
import {
  renderPassCoinsCrestSvg,
  renderPassClaimedLandscapeSvg,
  renderJanuaryPassLandscapeSvg,
} from './modal/passSvgs.js';
import { openProfilesOverlay as openProfilesOverlayImpl } from './modal/profilesOverlay.js';
import { createShopTab } from './modal/tabShop.js';
import { createPetAndStreakTabs } from './modal/tabPetAndStreak.js';
import { createPassTab } from './modal/tabPass.js';
export {
  FIRST_PET_WELCOME_SEEN_KEY,
  shouldShowFirstPetWelcome,
  markFirstPetWelcomeSeen,
  showFirstPetWelcomeAnimation,
  showStreakLostAnimation,
  showGiftChestPickerOverlay,
};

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

  const hubCtx = {
    get state() { return state; },
    setState(next) { state = next; },
    setDisplayedCoinsValue(next) { displayedCoinsValue = next; },
    get modal() { return modal; },
    get activeTab() { return activeTab; },
    get activeShopCat() { return activeShopCat; },
    get activeShopAnimState() { return activeShopAnimState; },
    get activeWardrobePane() { return activeWardrobePane; },
    get activeWardrobeCat() { return activeWardrobeCat; },
    get activeWardrobeAnimState() { return activeWardrobeAnimState; },
    get activePassCat() { return activePassCat; },
    get activePassSeason() { return activePassSeason; },
    setActivePassSeason(next) { activePassSeason = next; },
    get shopPreviewEquipped() { return shopPreviewEquipped; },
    get shopPreviewAnimId() { return shopPreviewAnimId; },
    get shopProfilePreview() { return shopProfilePreview; },
    get profilePurchaseBusy() { return profilePurchaseBusy; },
    get passPreviewSpeciesId() { return passPreviewSpeciesId; },
    get passPreviewEquipped() { return passPreviewEquipped; },
    get passPreviewAnimId() { return passPreviewAnimId; },
    get passPreviewItem() { return passPreviewItem; },
    getAnimTriggerLabel: (...a) => getAnimTriggerLabel(...a),
    getStageIdleAnimClasses: (...a) => getStageIdleAnimClasses(...a),
    getShopDisplayedEquipped: (...a) => getShopDisplayedEquipped(...a),
    getPassGiftKey: (...a) => getPassGiftKey(...a),
    syncModalChrome: (...a) => syncModalChrome(...a),
    syncTriggerButton: (...a) => syncTriggerButton(...a),
    renderActiveTab: (...a) => renderActiveTab(...a),
    renderAnimStateTabsHtml: (...a) => renderAnimStateTabsHtml(...a),
    renderAnimSlotsBarHtml: (...a) => renderAnimSlotsBarHtml(...a),
    clearShopPreview: (...a) => clearShopPreview(...a),
    clearShopProfilePreview: (...a) => clearShopProfilePreview(...a),
    clearPassPreview: (...a) => clearPassPreview(...a),
    hasShopPreview: (...a) => hasShopPreview(...a),
    hasShopProfilePreview: (...a) => hasShopProfilePreview(...a),
    hasPassPreview: (...a) => hasPassPreview(...a),
    isPassCustomPreview: (...a) => isPassCustomPreview(...a),
    goToProfileShop: (...a) => goToProfileShop(...a),
    get profileBtnEl() { return profileBtnEl; },
    get heartsJustRevealed() { return heartsJustRevealed; },
  };
  const {
    renderShopAnimActionHtml, renderShopAnimCardHtml, renderAnimStateTabsHtml,
    renderAnimSlotsBarHtml, renderShopAccActionHtml, renderShopAccCardHtml,
    renderShopProfilesHtml, renderShopTab,
  } = createShopTab(hubCtx);
  const {
    renderWardrobeClothesGridHtml, renderPetTab, renderStreakTab, renderEggsTab,
  } = createPetAndStreakTabs(hubCtx);
  const {
    renderPassStageTopRightHtml, renderPassStageInnerHtml,
    renderPassCardActionHtml, renderPassAnimActionHtml, renderPassTab,
  } = createPassTab(hubCtx);
  const openProfilesOverlay = () => openProfilesOverlayImpl(hubCtx);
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
  let milestoneActive = false;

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

  const close = () => {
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
  profileBtnEl?.addEventListener('click', () => {
    openProfilesOverlay();
  });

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

