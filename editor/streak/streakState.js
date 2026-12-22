import {
  RARITY_ORDER,
  PET_SPECIES,
  EGG_SHOP,
  CHEST_SHOP,
  ACCESSORIES,
  getPetSpecies,
  getEggDef,
  getChestDef,
  getAccessoryDef,
  getAccessoriesByRarity,
  getGiftCodeDef,
  getRarityMeta,
  getSpeciesByRarity,
  seededRand,
  CHRISTMAS_PASS_ITEMS,
  CHRISTMAS_PASS_PETS,
  CHRISTMAS_PASS_ANIMATIONS,
  CHRISTMAS_PASS_BONUS_COINS,
  MAX_EQUIPPED_ANIMATIONS,
  MAX_EQUIPPED_ANIMATIONS_PER_STATE,
  ANIMATION_STATES,
  getPetAnimationDef,
  getPetAnimationsByRarity,
  isChristmasPassUnlocked,
  isChristmasPassExpired,
} from './catalog.js';

export const STREAK_STORAGE_KEY = 'made3d_streak_state_v1';
export const MAX_INCUBATOR_SLOTS = 3;
export const DAILY_PET_BONUS_CAP = 5;
export const DAILY_PET_COIN_REWARD = 3;
export const MAX_STREAK_HEARTS = 3;
export const STREAK_HEARTS_RESET_EVERY_DAYS = 10;
export const STREAK_MILESTONE_EVERY_DAYS = 5;

export function getStreakMilestoneKind(streakDay) {
  const day = Math.floor(Number(streakDay) || 0);
  if (day < STREAK_MILESTONE_EVERY_DAYS || day % STREAK_MILESTONE_EVERY_DAYS !== 0) {
    return null;
  }
  if (day === STREAK_MILESTONE_EVERY_DAYS) return 'day5';
  if (day === STREAK_HEARTS_RESET_EVERY_DAYS) return 'day10_hearts';
  return 'every5';
}

const DAY_MS = 24 * 60 * 60 * 1000;

function getYesterdayDayKey(now = Date.now()) {
  const d = new Date(now);
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - 1);
  return getLocalDayKey(d.getTime());
}

function getDefaultStorage() {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch (_) {
    return null;
  }
}

export function getLocalDayKey(ts = Date.now()) {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseDayKeyToUtcMs(key) {
  const match = String(key || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return NaN;
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

export function diffCalendarDays(fromDayKey, toDayKey) {
  const a = parseDayKeyToUtcMs(fromDayKey);
  const b = parseDayKeyToUtcMs(toDayKey);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.round((b - a) / DAY_MS);
}

/**
 * Generates a variable 7-day rolling reward track for a given cycle index.
 * Every day awards coins; every 3rd day (streakDay % 3 === 0) grants a special
 * milestone reward (higher coins, accessory, or egg). Day 7 adds a cycle bonus.
 */
export function generateCycleRewards(cycleIndex = 1, cycleStartStreak = 1) {
  const safeCycle = Math.max(1, Math.floor(Number(cycleIndex) || 1));
  const safeStart = Math.max(1, Math.floor(Number(cycleStartStreak) || 1));
  const rng = seededRand(safeCycle * 2654435761 + 1013904223);

  const days = [];
  for (let slot = 1; slot <= 7; slot++) {
    const streakDay = safeStart + slot - 1;
    const isEveryThird = streakDay % 3 === 0;
    const isCycleEnd = slot === 7;
    const baseCoins = 20 + slot * 5 + Math.floor(rng() * 14) + Math.min(40, (safeCycle - 1) * 6);

    if (isEveryThird) {
      const roll = rng();
      let chestId = 'chest_normal';
      if (streakDay % 9 === 0 || (streakDay >= 6 && roll >= 0.85) || (streakDay === 3 && roll >= 0.94)) {
        chestId = 'chest_legendary';
      } else if (streakDay % 6 === 0 || roll >= 0.62) {
        chestId = 'chest_rare';
      }
      const chest = getChestDef(chestId) || CHEST_SHOP[0];
      const chestCoins = Math.round(baseCoins * 0.8);
      days.push({
        slot,
        streakDay,
        special: true,
        kind: 'chest',
        chestId: chest.id,
        coins: chestCoins,
        label: `${chest.name} + ${chestCoins}`,
        labelEn: `${chest.nameEn} + ${chestCoins}`,
      });
    } else if (isCycleEnd) {
      const bonusCoins = baseCoins + 55 + Math.floor(rng() * 35);
      days.push({
        slot,
        streakDay,
        special: true,
        kind: 'cycle_bonus',
        coins: bonusCoins,
        eggId: rng() < 0.4 ? 'egg_ember' : null,
        label: rng() < 0.4 ? `${bonusCoins} + Huevo Brasa` : `${bonusCoins} monedas`,
        labelEn: rng() < 0.4 ? `${bonusCoins} + Ember Egg` : `${bonusCoins} coins`,
      });
    } else {
      days.push({
        slot,
        streakDay,
        special: false,
        kind: 'coins',
        coins: baseCoins,
        label: `${baseCoins} monedas`,
        labelEn: `${baseCoins} coins`,
      });
    }
  }
  return days;
}

function makeStarterPet(now = Date.now()) {
  return {
    uid: 'pet_starter_llamita',
    speciesId: 'llamita',
    nickname: 'Llamita',
    hatchedAt: now,
    rarity: 'common',
  };
}

export function createDefaultStreakState(now = Date.now()) {
  const starter = makeStarterPet(now);
  return {
    version: 1,
    updatedAt: now,
    coins: 60,
    totalStreak: 0,
    bestStreak: 0,
    streakHearts: 0,
    heartsRevealed: false,
    streakHeartSavedPending: null,
    pendingMilestone: null,
    cycleIndex: 1,
    cycleStartStreak: 1,
    cycleClaimedSlots: [],
    cycleRewards: generateCycleRewards(1, 1),
    lastClaimDay: '',
    lastVisitDay: getLocalDayKey(now),
    dailyPetBonusCount: 0,
    dailyPetBonusDay: getLocalDayKey(now),
    pets: [starter],
    activePetUid: starter.uid,
    ownedAccessories: [],
    equippedAccessories: {
      hat: null,
      glasses: null,
      color: null,
      effect: null,
    },
    ownedAnimations: [],
    equippedAnimations: [],
    equippedAnimationsByState: {
      idle: [],
      drag: [],
      pet: [],
      streak_lost: [],
    },
    eggInventory: [],
    chests: [],
    incubator: [],
    happiness: 82,
    lastPetAt: 0,
    petExcitedUntil: 0,
    streakLostPending: null, // { lostDays, at }
    redeemedCodes: [],
    christmasPassClaimed: false,
    floatingEnabled: true,
    floatingPos: { xPct: 0.88, yPct: 0.72 },
  };
}

function sanitizeAccessorySlot(val, ownedSet) {
  if (typeof val !== 'string' || !val) return null;
  if (!ownedSet.has(val)) return null;
  return getAccessoryDef(val) ? val : null;
}

function createEmptyEquippedAnimationsByState() {
  return {
    idle: [],
    drag: [],
    pet: [],
    streak_lost: [],
  };
}

function flattenEquippedAnimationsByState(byState) {
  const out = [];
  for (const st of ANIMATION_STATES) {
    const list = Array.isArray(byState?.[st]) ? byState[st] : [];
    for (const id of list) {
      if (!out.includes(id)) out.push(id);
    }
  }
  return out;
}

function sanitizeEquippedAnimationsByState(rawByState, legacyFlat, ownedAnimSet) {
  const res = createEmptyEquippedAnimationsByState();
  const hasStructured = rawByState && typeof rawByState === 'object' && !Array.isArray(rawByState);
  if (hasStructured) {
    for (const st of ANIMATION_STATES) {
      const list = Array.isArray(rawByState[st]) ? rawByState[st] : [];
      const clean = [];
      for (const id of list) {
        if (typeof id !== 'string' || !ownedAnimSet.has(id) || clean.includes(id)) continue;
        const def = getPetAnimationDef(id);
        if (!def || def.trigger !== st) continue;
        clean.push(id);
        if (clean.length >= MAX_EQUIPPED_ANIMATIONS_PER_STATE) break;
      }
      res[st] = clean;
    }
    return res;
  }
  if (Array.isArray(legacyFlat)) {
    for (const id of legacyFlat) {
      if (typeof id !== 'string' || !ownedAnimSet.has(id)) continue;
      const def = getPetAnimationDef(id);
      if (!def || !ANIMATION_STATES.includes(def.trigger)) continue;
      const bucket = res[def.trigger];
      if (!bucket.includes(id) && bucket.length < MAX_EQUIPPED_ANIMATIONS_PER_STATE) {
        bucket.push(id);
      }
    }
  }
  return res;
}

export function getEquippedAnimationIdsForState(state, trigger) {
  if (!ANIMATION_STATES.includes(trigger)) return [];
  const byState = state?.equippedAnimationsByState;
  if (byState && typeof byState === 'object' && Array.isArray(byState[trigger])) {
    return byState[trigger].filter((id) => getPetAnimationDef(id)?.trigger === trigger).slice(0, MAX_EQUIPPED_ANIMATIONS_PER_STATE);
  }
  const flat = Array.isArray(state?.equippedAnimations) ? state.equippedAnimations : [];
  return flat.filter((id) => getPetAnimationDef(id)?.trigger === trigger).slice(0, MAX_EQUIPPED_ANIMATIONS_PER_STATE);
}

export function normalizeStreakState(raw, now = Date.now()) {
  const base = createDefaultStreakState(now);
  if (!raw || typeof raw !== 'object') return base;

  const pets = Array.isArray(raw.pets)
    ? raw.pets
        .filter((p) => p && typeof p === 'object' && p.speciesId)
        .map((p, idx) => {
          const species = getPetSpecies(p.speciesId);
          return {
            uid: typeof p.uid === 'string' && p.uid.trim() ? p.uid.trim() : `pet_${idx}_${species.id}`,
            speciesId: species.id,
            nickname: typeof p.nickname === 'string' && p.nickname.trim() ? p.nickname.trim().slice(0, 24) : species.name,
            hatchedAt: Number.isFinite(Number(p.hatchedAt)) ? Math.max(0, Number(p.hatchedAt)) : now,
            rarity: species.rarity,
          };
        })
    : [];
  if (!pets.length) pets.push(makeStarterPet(now));

  const activePetUid = pets.some((p) => p.uid === raw.activePetUid) ? raw.activePetUid : pets[0].uid;

  const ownedAccessories = Array.isArray(raw.ownedAccessories)
    ? Array.from(new Set(raw.ownedAccessories.filter((id) => Boolean(getAccessoryDef(id)))))
    : [];
  const ownedSet = new Set(ownedAccessories);

  const equippedRaw = raw.equippedAccessories && typeof raw.equippedAccessories === 'object' ? raw.equippedAccessories : {};
  const equippedAccessories = {
    hat: sanitizeAccessorySlot(equippedRaw.hat, ownedSet),
    glasses: sanitizeAccessorySlot(equippedRaw.glasses, ownedSet),
    color: sanitizeAccessorySlot(equippedRaw.color, ownedSet),
    effect: sanitizeAccessorySlot(equippedRaw.effect, ownedSet),
  };

  const ownedAnimations = Array.isArray(raw.ownedAnimations)
    ? Array.from(new Set(raw.ownedAnimations.filter((id) => Boolean(getPetAnimationDef(id)))))
    : [];
  const ownedAnimSet = new Set(ownedAnimations);
  const equippedAnimationsByState = sanitizeEquippedAnimationsByState(
    raw.equippedAnimationsByState,
    raw.equippedAnimations,
    ownedAnimSet
  );
  const equippedAnimations = flattenEquippedAnimationsByState(equippedAnimationsByState);

  const eggInventory = Array.isArray(raw.eggInventory)
    ? raw.eggInventory
        .filter((item) => item && getEggDef(item.eggId))
        .map((item, idx) => ({
          uid: typeof item.uid === 'string' && item.uid ? item.uid : `egg_inv_${idx}_${item.eggId}`,
          eggId: item.eggId,
          obtainedAt: Number.isFinite(Number(item.obtainedAt)) ? Number(item.obtainedAt) : now,
        }))
    : [];

  const chests = Array.isArray(raw.chests)
    ? raw.chests
        .filter((item) => item && getChestDef(item.chestId))
        .map((item, idx) => ({
          uid: typeof item.uid === 'string' && item.uid ? item.uid : `chest_inv_${idx}_${item.chestId}`,
          chestId: item.chestId,
          obtainedAt: Number.isFinite(Number(item.obtainedAt)) ? Number(item.obtainedAt) : now,
        }))
    : [];

  const incubator = Array.isArray(raw.incubator)
    ? raw.incubator
        .filter((slot) => slot && getEggDef(slot.eggId))
        .slice(0, MAX_INCUBATOR_SLOTS)
        .map((slot, idx) => {
          const def = getEggDef(slot.eggId);
          const startedAt = Number.isFinite(Number(slot.startedAt)) ? Number(slot.startedAt) : now;
          const finishAt = Number.isFinite(Number(slot.finishAt)) ? Number(slot.finishAt) : startedAt + def.durationMs;
          return {
            uid: typeof slot.uid === 'string' && slot.uid ? slot.uid : `inc_${idx}_${slot.eggId}`,
            eggId: def.id,
            startedAt,
            finishAt,
          };
        })
    : [];

  const cycleIndex = Math.max(1, Math.floor(Number(raw.cycleIndex) || 1));
  const cycleStartStreak = Math.max(1, Math.floor(Number(raw.cycleStartStreak) || 1));
  const cycleClaimedSlots = Array.isArray(raw.cycleClaimedSlots)
    ? Array.from(new Set(raw.cycleClaimedSlots.map((n) => Math.floor(Number(n))).filter((n) => n >= 1 && n <= 7)))
    : [];
  const claimedSlotSet = new Set(cycleClaimedSlots);

  let fallbackGeneratedCycle = null;
  const cycleRewards =
    Array.isArray(raw.cycleRewards) && raw.cycleRewards.length === 7
      ? raw.cycleRewards.map((r, i) => {
          const slot = Number(r.slot) || i + 1;
          const streakDay = Number(r.streakDay) || cycleStartStreak + i;
          const validChestId = r.chestId && getChestDef(r.chestId) ? r.chestId : null;
          if (!claimedSlotSet.has(slot) && streakDay % 3 === 0 && !validChestId) {
            if (!fallbackGeneratedCycle) {
              fallbackGeneratedCycle = generateCycleRewards(cycleIndex, cycleStartStreak);
            }
            const upgraded = fallbackGeneratedCycle[i] || fallbackGeneratedCycle.find((g) => g.slot === slot);
            if (upgraded && upgraded.chestId) {
              return {
                ...upgraded,
                slot,
                streakDay,
                eggId: upgraded.eggId || null,
                chestId: upgraded.chestId,
                accessoryId: upgraded.accessoryId || null,
              };
            }
          }
          return {
            slot,
            streakDay,
            special: Boolean(r.special),
            kind: typeof r.kind === 'string' ? r.kind : 'coins',
            coins: Math.max(0, Math.floor(Number(r.coins) || 20)),
            eggId: r.eggId && getEggDef(r.eggId) ? r.eggId : null,
            chestId: validChestId,
            accessoryId: r.accessoryId && getAccessoryDef(r.accessoryId) ? r.accessoryId : null,
            label: typeof r.label === 'string' ? r.label : `${Math.max(0, Math.floor(Number(r.coins) || 20))} monedas`,
            labelEn: typeof r.labelEn === 'string' ? r.labelEn : `${Math.max(0, Math.floor(Number(r.coins) || 20))} coins`,
          };
        })
      : generateCycleRewards(cycleIndex, cycleStartStreak);

  const fp = raw.floatingPos && typeof raw.floatingPos === 'object' ? raw.floatingPos : {};
  const xPct = Number.isFinite(Number(fp.xPct)) ? Math.min(0.96, Math.max(0.04, Number(fp.xPct))) : 0.88;
  const yPct = Number.isFinite(Number(fp.yPct)) ? Math.min(0.92, Math.max(0.08, Number(fp.yPct))) : 0.72;

  const totalStreak = Math.max(0, Math.floor(Number(raw.totalStreak) || 0));
  const bestStreak = Math.max(totalStreak, Math.floor(Number(raw.bestStreak) || 0));
  const streakHearts = Math.min(
    MAX_STREAK_HEARTS,
    Math.max(0, Math.floor(Number(raw.streakHearts) || 0))
  );
  const heartsRevealed =
    raw.heartsRevealed !== undefined
      ? Boolean(raw.heartsRevealed)
      : totalStreak >= STREAK_HEARTS_RESET_EVERY_DAYS || streakHearts > 0;
  const rawMs = raw.pendingMilestone;
  const validMsKinds = ['day5', 'day10_hearts', 'every5'];
  const pendingMilestone =
    rawMs &&
    typeof rawMs === 'object' &&
    validMsKinds.includes(rawMs.kind) &&
    Number(rawMs.day) >= STREAK_MILESTONE_EVERY_DAYS
      ? {
          day: Math.floor(Number(rawMs.day)),
          kind: rawMs.kind,
          heartsRefilled: Boolean(rawMs.heartsRefilled),
          ...(Number.isFinite(Number(rawMs.heartsBefore))
            ? {
                heartsBefore: Math.min(
                  MAX_STREAK_HEARTS,
                  Math.max(0, Math.floor(Number(rawMs.heartsBefore)))
                ),
              }
            : {}),
          at: Number.isFinite(Number(rawMs.at)) ? Number(rawMs.at) : now,
        }
      : null;
  const heartSavedPending =
    raw.streakHeartSavedPending &&
    typeof raw.streakHeartSavedPending === 'object' &&
    Number(raw.streakHeartSavedPending.streakKept) > 0
      ? {
          streakKept: Math.max(1, Math.floor(Number(raw.streakHeartSavedPending.streakKept))),
          remainingHearts: Math.min(
            MAX_STREAK_HEARTS,
            Math.max(0, Math.floor(Number(raw.streakHeartSavedPending.remainingHearts) || 0))
          ),
          missedDays: Math.max(1, Math.floor(Number(raw.streakHeartSavedPending.missedDays) || 1)),
          at: Number.isFinite(Number(raw.streakHeartSavedPending.at)) ? Number(raw.streakHeartSavedPending.at) : now,
        }
      : null;
  const lostPending =
    raw.streakLostPending &&
    typeof raw.streakLostPending === 'object' &&
    Number(raw.streakLostPending.lostDays) > 0
      ? {
          lostDays: Math.max(1, Math.floor(Number(raw.streakLostPending.lostDays))),
          at: Number.isFinite(Number(raw.streakLostPending.at)) ? Number(raw.streakLostPending.at) : now,
        }
      : null;

  return {
    version: 1,
    updatedAt: Number.isFinite(Number(raw.updatedAt)) ? Number(raw.updatedAt) : now,
    coins: Math.max(0, Math.floor(Number(raw.coins) || 0)),
    totalStreak,
    bestStreak,
    streakHearts,
    heartsRevealed,
    streakHeartSavedPending: heartSavedPending,
    pendingMilestone,
    cycleIndex,
    cycleStartStreak,
    cycleClaimedSlots,
    cycleRewards,
    lastClaimDay: typeof raw.lastClaimDay === 'string' ? raw.lastClaimDay : '',
    lastVisitDay: typeof raw.lastVisitDay === 'string' ? raw.lastVisitDay : getLocalDayKey(now),
    dailyPetBonusCount: Math.max(0, Math.floor(Number(raw.dailyPetBonusCount) || 0)),
    dailyPetBonusDay: typeof raw.dailyPetBonusDay === 'string' ? raw.dailyPetBonusDay : getLocalDayKey(now),
    pets,
    activePetUid,
    ownedAccessories,
    equippedAccessories,
    ownedAnimations,
    equippedAnimations,
    equippedAnimationsByState,
    eggInventory,
    chests,
    incubator,
    happiness: Math.min(100, Math.max(0, Number.isFinite(Number(raw.happiness)) ? Number(raw.happiness) : 82)),
    lastPetAt: Number.isFinite(Number(raw.lastPetAt)) ? Math.max(0, Number(raw.lastPetAt)) : 0,
    petExcitedUntil: Number.isFinite(Number(raw.petExcitedUntil)) ? Math.max(0, Number(raw.petExcitedUntil)) : 0,
    streakLostPending: lostPending,
    redeemedCodes: Array.isArray(raw.redeemedCodes)
      ? Array.from(
          new Set(
            raw.redeemedCodes
              .filter((c) => typeof c === 'string' && c.trim())
              .map((c) => c.trim().toUpperCase())
          )
        )
      : [],
    christmasPassClaimed: Boolean(raw.christmasPassClaimed),
    floatingEnabled: raw.floatingEnabled !== false,
    floatingPos: { xPct, yPct },
  };
}

let _backupScheduler = null;
export function registerStreakBackupScheduler(fn) {
  _backupScheduler = typeof fn === 'function' ? fn : null;
}

let _signatureHook = null;
export function registerStreakSignatureHook(fn) {
  _signatureHook = typeof fn === 'function' ? fn : null;
}

export function loadStreakState({ storage = getDefaultStorage(), now = Date.now() } = {}) {
  if (!storage || typeof storage.getItem !== 'function') {
    return createDefaultStreakState(now);
  }
  try {
    const raw = storage.getItem(STREAK_STORAGE_KEY);
    if (!raw) return createDefaultStreakState(now);
    return normalizeStreakState(JSON.parse(raw), now);
  } catch (_) {
    return createDefaultStreakState(now);
  }
}

export function saveStreakState(state, { storage = getDefaultStorage(), now = Date.now(), skipBackup = false } = {}) {
  const normalized = normalizeStreakState({ ...state, updatedAt: now }, now);
  if (storage && typeof storage.setItem === 'function') {
    try {
      const rawJson = JSON.stringify(normalized);
      storage.setItem(STREAK_STORAGE_KEY, rawJson);
      if (_signatureHook) {
        try {
          _signatureHook(rawJson, storage);
        } catch (_) {
          /* ignore signature errors */
        }
      }
    } catch (_) {
      /* ignore quota errors */
    }
  }
  if (!skipBackup && _backupScheduler) {
    try {
      _backupScheduler(normalized);
    } catch (_) {
      /* ignore backup errors */
    }
  }
  try {
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new CustomEvent('made3d:streak-updated', { detail: { state: normalized } }));
    }
  } catch (_) {
    /* ignore */
  }
  return normalized;
}

export function syncStreakAcrossTabs(onChange) {
  if (typeof window === 'undefined' || typeof onChange !== 'function') {
    return () => {};
  }
  const onStorage = (e) => {
    if (!e || e.key === STREAK_STORAGE_KEY) {
      onChange(loadStreakState());
    }
  };
  const onLocal = (e) => {
    if (e?.detail?.state) onChange(e.detail.state);
  };
  window.addEventListener('storage', onStorage);
  window.addEventListener('made3d:streak-updated', onLocal);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener('made3d:streak-updated', onLocal);
  };
}

/**
 * Evaluates daily streak status:
 * - 'can_claim': ready to claim today's reward (first time or consecutive day)
 * - 'claimed': already claimed today
 * - 'streak_lost': missed >= 2 calendar days since last claim, triggering reset & extinguishing animation
 */
export function evaluateDailyStatus(state, now = Date.now()) {
  const todayKey = getLocalDayKey(now);
  const next = { ...state, lastVisitDay: todayKey };

  if (next.dailyPetBonusDay !== todayKey) {
    next.dailyPetBonusDay = todayKey;
    next.dailyPetBonusCount = 0;
  }

  if (!next.lastClaimDay) {
    return { status: 'can_claim', state: next, missedDays: 0, lostDays: 0, todayKey };
  }

  const gap = diffCalendarDays(next.lastClaimDay, todayKey);
  if (gap <= 0) {
    return { status: 'claimed', state: next, missedDays: 0, lostDays: 0, todayKey };
  }
  if (gap === 1) {
    return { status: 'can_claim', state: next, missedDays: 0, lostDays: 0, todayKey };
  }

  // Missed at least 1 full day (gap >= 2): spend 1 streak heart if available to save the streak!
  const currentHearts = Math.min(MAX_STREAK_HEARTS, Math.max(0, Math.floor(Number(next.streakHearts) || 0)));
  if (currentHearts > 0 && next.totalStreak > 0) {
    const remainingHearts = currentHearts - 1;
    const savedState = {
      ...next,
      streakHearts: remainingHearts,
      lastClaimDay: getYesterdayDayKey(now),
      happiness: Math.max(38, next.happiness - 10),
      streakLostPending: null,
      streakHeartSavedPending: {
        streakKept: next.totalStreak,
        remainingHearts,
        missedDays: gap - 1,
        at: now,
      },
    };
    return {
      status: 'heart_saved',
      state: savedState,
      missedDays: gap - 1,
      lostDays: 0,
      heartsLeft: remainingHearts,
      todayKey,
    };
  }

  // No hearts left -> streak breaks!
  const lostDays = Math.max(1, next.totalStreak);
  const newCycleIndex = next.cycleIndex + 1;
  const resetState = {
    ...next,
    totalStreak: 0,
    streakHearts: 0,
    heartsRevealed: false,
    streakHeartSavedPending: null,
    pendingMilestone: null,
    cycleIndex: newCycleIndex,
    cycleStartStreak: 1,
    cycleClaimedSlots: [],
    cycleRewards: generateCycleRewards(newCycleIndex, 1),
    lastClaimDay: '',
    happiness: 12,
    streakLostPending: lostDays > 0 ? { lostDays, at: now } : null,
  };
  return {
    status: 'streak_lost',
    state: resetState,
    missedDays: gap - 1,
    lostDays,
    heartsLeft: 0,
    todayKey,
  };
}

export function acknowledgeStreakLoss(state) {
  return {
    ...state,
    streakLostPending: null,
    happiness: Math.max(state.happiness, 48),
  };
}

export function acknowledgeHeartSaved(state) {
  return {
    ...state,
    streakHeartSavedPending: null,
  };
}

export function acknowledgeStreakMilestone(state, { revealHearts = false, now = Date.now() } = {}) {
  const shouldReveal = Boolean(revealHearts || state?.pendingMilestone?.kind === 'day10_hearts' || state?.heartsRevealed);
  return {
    ...state,
    heartsRevealed: shouldReveal,
    pendingMilestone: null,
    petExcitedUntil: Math.max(Number(state?.petExcitedUntil) || 0, now + 5000),
  };
}

export function getActivePet(state) {
  const pet = state.pets.find((p) => p.uid === state.activePetUid) || state.pets[0];
  const species = getPetSpecies(pet?.speciesId);
  return { pet, species };
}

export function getNextRewardSlot(state) {
  const claimed = new Set(state.cycleClaimedSlots || []);
  for (let slot = 1; slot <= 7; slot++) {
    if (!claimed.has(slot)) return slot;
  }
  return 1;
}

export function claimDailyReward(state, now = Date.now()) {
  const evaluated = evaluateDailyStatus(state, now);
  if (evaluated.status === 'claimed') {
    return { ok: false, reason: 'already_claimed', state: evaluated.state, reward: null };
  }

  let cur = evaluated.state;
  const todayKey = evaluated.todayKey;

  // If all 7 slots were already claimed in the previous cycle, roll forward to a fresh cycle
  if ((cur.cycleClaimedSlots || []).length >= 7) {
    const nextCycle = cur.cycleIndex + 1;
    const nextStart = cur.totalStreak + 1;
    cur = {
      ...cur,
      cycleIndex: nextCycle,
      cycleStartStreak: nextStart,
      cycleClaimedSlots: [],
      cycleRewards: generateCycleRewards(nextCycle, nextStart),
    };
  }

  const slot = getNextRewardSlot(cur);
  const reward = cur.cycleRewards.find((r) => r.slot === slot) || cur.cycleRewards[0];
  const newStreak = cur.totalStreak + 1;
  const newBest = Math.max(cur.bestStreak, newStreak);

  let coins = cur.coins + (reward?.coins || 20);
  const eggInventory = [...cur.eggInventory];
  const chests = [...(cur.chests || [])];
  const ownedAccessories = [...cur.ownedAccessories];
  let grantedEggId = null;
  let grantedChest = null;
  let grantedAccessoryId = null;
  let duplicateRefund = 0;

  if (reward?.chestId && getChestDef(reward.chestId)) {
    grantedChest = {
      uid: `chest_${now}_${Math.floor(Math.random() * 10000)}`,
      chestId: reward.chestId,
      obtainedAt: now,
    };
    chests.push(grantedChest);
  }

  if (reward?.eggId && getEggDef(reward.eggId)) {
    eggInventory.push({
      uid: `egg_${now}_${Math.floor(Math.random() * 10000)}`,
      eggId: reward.eggId,
      obtainedAt: now,
    });
    grantedEggId = reward.eggId;
  }

  if (reward?.accessoryId && getAccessoryDef(reward.accessoryId)) {
    if (ownedAccessories.includes(reward.accessoryId)) {
      const def = getAccessoryDef(reward.accessoryId);
      duplicateRefund = Math.round((def?.price || 60) * 0.6);
      coins += duplicateRefund;
    } else {
      ownedAccessories.push(reward.accessoryId);
      grantedAccessoryId = reward.accessoryId;
    }
  }

  const claimedSlots = Array.from(new Set([...(cur.cycleClaimedSlots || []), slot])).sort((a, b) => a - b);

  const prevHearts = Math.min(MAX_STREAK_HEARTS, Math.max(0, Math.floor(Number(cur.streakHearts) || 0)));
  const hitHeartsMilestone = newStreak > 0 && newStreak % STREAK_HEARTS_RESET_EVERY_DAYS === 0;
  const nextHearts = hitHeartsMilestone ? MAX_STREAK_HEARTS : prevHearts;
  const milestoneKind = getStreakMilestoneKind(newStreak);
  const isHeartsRefillMilestone = hitHeartsMilestone && milestoneKind === 'every5';
  const milestone = milestoneKind
    ? {
        day: newStreak,
        kind: milestoneKind,
        heartsRefilled: isHeartsRefillMilestone,
        ...(isHeartsRefillMilestone ? { heartsBefore: prevHearts } : {}),
        at: now,
      }
    : null;
  // Keep hearts hidden on Day 10 until the Day 10 Made hearts gift cinematic reveals them!
  const nextHeartsRevealed =
    milestoneKind === 'day10_hearts'
      ? false
      : Boolean(cur.heartsRevealed || (hitHeartsMilestone && newStreak > STREAK_HEARTS_RESET_EVERY_DAYS));

  const nextState = {
    ...cur,
    coins,
    totalStreak: newStreak,
    bestStreak: newBest,
    streakHearts: nextHearts,
    heartsRevealed: nextHeartsRevealed,
    streakHeartSavedPending: null,
    pendingMilestone: milestone || cur.pendingMilestone || null,
    lastClaimDay: todayKey,
    cycleClaimedSlots: claimedSlots,
    eggInventory,
    chests,
    ownedAccessories,
    happiness: Math.min(100, cur.happiness + 24),
    petExcitedUntil: now + 6000,
    streakLostPending: null,
  };

  return {
    ok: true,
    state: nextState,
    reward: {
      ...reward,
      grantedEggId,
      grantedChest,
      grantedAccessoryId,
      duplicateRefund,
    },
    milestone,
    heartsRestored: hitHeartsMilestone,
    heartsUnlocked: hitHeartsMilestone && newStreak === STREAK_HEARTS_RESET_EVERY_DAYS,
    heartSavedBeforeClaim: evaluated.status === 'heart_saved',
    streakLostBeforeClaim: evaluated.status === 'streak_lost',
  };
}

export function computePetMood(state, now = Date.now()) {
  if (state.streakLostPending) return 'off';

  const todayKey = getLocalDayKey(now);
  const gap = state.lastClaimDay ? diffCalendarDays(state.lastClaimDay, todayKey) : 0;
  if (state.lastClaimDay && gap >= 2) return 'off';

  if (state.petExcitedUntil && now < state.petExcitedUntil) return 'excited';

  if (state.lastPetAt && now - state.lastPetAt < 18000) return 'happy';

  const hour = new Date(now).getHours();
  const nearDeadline = state.lastClaimDay && gap === 1;
  const longSincePet = state.lastPetAt ? now - state.lastPetAt >= 18 * 3600 * 1000 : false;
  if (nearDeadline && (hour >= 20 || longSincePet)) return 'scared';

  if (hour >= 23 || hour < 6) return 'sleepy';

  if (state.happiness <= 30) return 'sad';
  if (state.happiness >= 75) return 'happy';
  return 'normal';
}

export function petCompanion(state, now = Date.now()) {
  const todayKey = getLocalDayKey(now);
  const isNewDay = state.dailyPetBonusDay !== todayKey;
  const bonusCount = isNewDay ? 0 : state.dailyPetBonusCount;
  const giveCoins = bonusCount < DAILY_PET_BONUS_CAP;
  const coinsAwarded = giveCoins ? DAILY_PET_COIN_REWARD : 0;

  return {
    state: {
      ...state,
      coins: state.coins + coinsAwarded,
      happiness: Math.min(100, state.happiness + 8),
      lastPetAt: now,
      petExcitedUntil: now + 2600,
      dailyPetBonusDay: todayKey,
      dailyPetBonusCount: giveCoins ? bonusCount + 1 : bonusCount,
    },
    coinsAwarded,
  };
}

export function buyEgg(state, eggId, now = Date.now()) {
  const def = getEggDef(eggId);
  if (!def) return { ok: false, reason: 'invalid_egg', state };
  if (state.coins < def.price) return { ok: false, reason: 'insufficient_coins', state };

  const eggItem = {
    uid: `egg_${now}_${Math.floor(Math.random() * 100000)}`,
    eggId: def.id,
    obtainedAt: now,
  };

  // Auto-place into incubator if there's a free slot for smooth UX
  if (state.incubator.length < MAX_INCUBATOR_SLOTS) {
    return {
      ok: true,
      placedInIncubator: true,
      egg: eggItem,
      state: {
        ...state,
        coins: state.coins - def.price,
        incubator: [
          ...state.incubator,
          {
            uid: eggItem.uid,
            eggId: def.id,
            startedAt: now,
            finishAt: now + def.durationMs,
          },
        ],
      },
    };
  }

  return {
    ok: true,
    placedInIncubator: false,
    egg: eggItem,
    state: {
      ...state,
      coins: state.coins - def.price,
      eggInventory: [...state.eggInventory, eggItem],
    },
  };
}

export function placeInventoryEggInIncubator(state, eggUid, now = Date.now()) {
  if (state.incubator.length >= MAX_INCUBATOR_SLOTS) {
    return { ok: false, reason: 'incubator_full', state };
  }
  const idx = state.eggInventory.findIndex((e) => e.uid === eggUid);
  if (idx < 0) return { ok: false, reason: 'not_found', state };
  const egg = state.eggInventory[idx];
  const def = getEggDef(egg.eggId);
  if (!def) return { ok: false, reason: 'invalid_egg', state };

  const nextInv = state.eggInventory.filter((e) => e.uid !== eggUid);
  return {
    ok: true,
    state: {
      ...state,
      eggInventory: nextInv,
      incubator: [
        ...state.incubator,
        {
          uid: egg.uid,
          eggId: def.id,
          startedAt: now,
          finishAt: now + def.durationMs,
        },
      ],
    },
  };
}

export function getIncubatorSpeedupCost(slot, now = Date.now()) {
  const def = getEggDef(slot?.eggId);
  if (!def) return 0;
  const remainingMs = Math.max(0, Number(slot.finishAt) - now);
  if (remainingMs <= 0) return 0;
  const remainingMin = Math.ceil(remainingMs / 60000);
  return Math.max(def.minSpeedupCost || 10, Math.round(remainingMin * (def.speedupCostPerMin || 2)));
}

export function speedUpIncubator(state, slotUid, { reduceMs = null, now = Date.now() } = {}) {
  const slot = state.incubator.find((s) => s.uid === slotUid);
  if (!slot) return { ok: false, reason: 'not_found', state };
  const remainingMs = Math.max(0, slot.finishAt - now);
  if (remainingMs <= 0) return { ok: false, reason: 'already_ready', state };

  const def = getEggDef(slot.eggId);
  const fullCost = getIncubatorSpeedupCost(slot, now);

  if (reduceMs && reduceMs > 0 && reduceMs < remainingMs) {
    const partialMin = Math.ceil(reduceMs / 60000);
    const partialCost = Math.max(10, Math.min(fullCost, Math.round(partialMin * (def?.speedupCostPerMin || 2))));
    if (state.coins < partialCost) return { ok: false, reason: 'insufficient_coins', cost: partialCost, state };
    return {
      ok: true,
      cost: partialCost,
      readyNow: false,
      state: {
        ...state,
        coins: state.coins - partialCost,
        incubator: state.incubator.map((s) =>
          s.uid === slotUid ? { ...s, finishAt: Math.max(now, s.finishAt - reduceMs) } : s
        ),
      },
    };
  }

  if (state.coins < fullCost) return { ok: false, reason: 'insufficient_coins', cost: fullCost, state };
  return {
    ok: true,
    cost: fullCost,
    readyNow: true,
    state: {
      ...state,
      coins: state.coins - fullCost,
      incubator: state.incubator.map((s) => (s.uid === slotUid ? { ...s, finishAt: now } : s)),
    },
  };
}

function rollEggRarity(eggId, rngFn = Math.random) {
  const def = getEggDef(eggId) || EGG_SHOP[0];
  const r = Math.max(0, Math.min(0.999999, Number(rngFn()) || 0)) * 100;
  let acc = 0;
  for (const rar of RARITY_ORDER) {
    acc += Number(def.odds?.[rar] || 0);
    if (r < acc) return rar;
  }
  return RARITY_ORDER.find((rar) => (def.odds?.[rar] || 0) > 0) || 'common';
}

function pickRandom(list, rngFn = Math.random) {
  if (!list || !list.length) return null;
  const idx = Math.floor(Math.max(0, Math.min(0.999999, Number(rngFn()) || 0)) * list.length);
  return list[idx] || list[0];
}

function sortRaritiesByProximity(targetRarity, allowedRarities) {
  const targetIdx = RARITY_ORDER.indexOf(targetRarity);
  return [...allowedRarities].sort((a, b) => {
    const da = Math.abs(RARITY_ORDER.indexOf(a) - targetIdx);
    const db = Math.abs(RARITY_ORDER.indexOf(b) - targetIdx);
    if (da !== db) return da - db;
    // Tie-break toward higher rarity inside the egg's pool
    return RARITY_ORDER.indexOf(b) - RARITY_ORDER.indexOf(a);
  });
}

export function rollEggPet(eggId, rngFn = Math.random) {
  const chosenRarity = rollEggRarity(eggId, rngFn);
  const pool = getSpeciesByRarity(chosenRarity);
  const list = pool.length ? pool : PET_SPECIES;
  return pickRandom(list, rngFn) || PET_SPECIES[0];
}

export function hatchIncubatorEgg(state, slotUid, { now = Date.now(), rngFn = Math.random } = {}) {
  const slot = state.incubator.find((s) => s.uid === slotUid);
  if (!slot) return { ok: false, reason: 'not_found', state };
  if (now < slot.finishAt) return { ok: false, reason: 'not_ready', state };

  const eggDef = getEggDef(slot.eggId) || EGG_SHOP[0];
  const rolledRarity = rollEggRarity(eggDef.id, rngFn);
  const allowedRarities = RARITY_ORDER.filter((rar) => Number(eggDef.odds?.[rar] || 0) > 0);
  const priorityOrder = sortRaritiesByProximity(
    rolledRarity,
    allowedRarities.length ? allowedRarities : [rolledRarity]
  );

  const ownedSpeciesSet = new Set((state.pets || []).map((p) => p.speciesId));
  const ownedAccSet = new Set(state.ownedAccessories || []);

  const baseIncubator = state.incubator.filter((s) => s.uid !== slotUid);

  // 1) Try an unowned pet of the rolled rarity first
  const unownedPetsAtRolled = getSpeciesByRarity(rolledRarity).filter((p) => !ownedSpeciesSet.has(p.id));
  if (unownedPetsAtRolled.length > 0) {
    const species = pickRandom(unownedPetsAtRolled, rngFn);
    const hatchedPet = {
      uid: `pet_${now}_${Math.floor(rngFn() * 100000)}`,
      speciesId: species.id,
      nickname: species.name,
      hatchedAt: now,
      rarity: species.rarity,
    };
    return {
      ok: true,
      rewardType: 'pet',
      rolledRarity,
      species,
      pet: hatchedPet,
      accessory: null,
      isDuplicate: false,
      bonusCoins: 0,
      duplicateBonusCoins: 0,
      state: {
        ...state,
        pets: [...state.pets, hatchedPet],
        activePetUid: hatchedPet.uid,
        incubator: baseIncubator,
        happiness: Math.min(100, state.happiness + 18),
        petExcitedUntil: now + 7000,
      },
    };
  }

  // 2) No unowned pets left at rolled rarity -> offer an unowned accessory matching this egg's tier!
  const unownedAccsAtRolled = getAccessoriesByRarity(rolledRarity).filter((a) => !ownedAccSet.has(a.id));
  if (unownedAccsAtRolled.length > 0) {
    const acc = pickRandom(unownedAccsAtRolled, rngFn);
    return {
      ok: true,
      rewardType: 'accessory',
      rolledRarity,
      species: null,
      pet: null,
      accessory: acc,
      isDuplicate: false,
      bonusCoins: 0,
      duplicateBonusCoins: 0,
      state: {
        ...state,
        ownedAccessories: [...state.ownedAccessories, acc.id],
        incubator: baseIncubator,
        happiness: Math.min(100, state.happiness + 16),
        petExcitedUntil: now + 6500,
      },
    };
  }

  // 3) Check other unowned pets allowed by this egg
  for (const rar of priorityOrder) {
    const pool = getSpeciesByRarity(rar).filter((p) => !ownedSpeciesSet.has(p.id));
    if (pool.length > 0) {
      const species = pickRandom(pool, rngFn);
      const hatchedPet = {
        uid: `pet_${now}_${Math.floor(rngFn() * 100000)}`,
        speciesId: species.id,
        nickname: species.name,
        hatchedAt: now,
        rarity: species.rarity,
      };
      return {
        ok: true,
        rewardType: 'pet',
        rolledRarity: rar,
        species,
        pet: hatchedPet,
        accessory: null,
        isDuplicate: false,
        bonusCoins: 0,
        duplicateBonusCoins: 0,
        state: {
          ...state,
          pets: [...state.pets, hatchedPet],
          activePetUid: hatchedPet.uid,
          incubator: baseIncubator,
          happiness: Math.min(100, state.happiness + 18),
          petExcitedUntil: now + 7000,
        },
      };
    }
  }

  // 4) Check other unowned accessories matching this egg's allowed rarities
  for (const rar of priorityOrder) {
    const pool = getAccessoriesByRarity(rar).filter((a) => !ownedAccSet.has(a.id));
    if (pool.length > 0) {
      const acc = pickRandom(pool, rngFn);
      return {
        ok: true,
        rewardType: 'accessory',
        rolledRarity: rar,
        species: null,
        pet: null,
        accessory: acc,
        isDuplicate: false,
        bonusCoins: 0,
        duplicateBonusCoins: 0,
        state: {
          ...state,
          ownedAccessories: [...state.ownedAccessories, acc.id],
          incubator: baseIncubator,
          happiness: Math.min(100, state.happiness + 16),
          petExcitedUntil: now + 6500,
        },
      };
    }
  }

  // 5) Everything in this egg's pool is already owned -> generous rarity-scaled coin bonus
  const rarMeta = getRarityMeta(rolledRarity);
  const bonusCoins = rarMeta.duplicateCoins || 80;
  const fallbackSpecies = pickRandom(getSpeciesByRarity(rolledRarity), rngFn) || PET_SPECIES[0];
  const fallbackPet = state.pets.find((p) => p.speciesId === fallbackSpecies.id) || state.pets[0];
  return {
    ok: true,
    rewardType: 'coins',
    rolledRarity,
    species: fallbackSpecies,
    pet: fallbackPet,
    accessory: null,
    isDuplicate: true,
    bonusCoins,
    duplicateBonusCoins: bonusCoins,
    state: {
      ...state,
      coins: state.coins + bonusCoins,
      incubator: baseIncubator,
      happiness: Math.min(100, state.happiness + 12),
      petExcitedUntil: now + 4500,
    },
  };
}

export function rollChestRarity(chestId, rngFn = Math.random) {
  const def = getChestDef(chestId) || CHEST_SHOP[0];
  const r = Math.min(0.999999, Math.max(0, Number(rngFn()) || 0)) * 100;
  let acc = 0;
  for (const rar of RARITY_ORDER) {
    acc += Number(def.odds?.[rar] || 0);
    if (r < acc) return rar;
  }
  return RARITY_ORDER.find((rar) => (def.odds?.[rar] || 0) > 0) || 'common';
}

export function openChest(state, chestUid, { now = Date.now(), rngFn = Math.random } = {}) {
  const chests = Array.isArray(state.chests) ? state.chests : [];
  const idx = chests.findIndex((c) => c.uid === chestUid);
  if (idx < 0) return { ok: false, reason: 'chest_not_found', state };

  const entry = chests[idx];
  const chestDef = getChestDef(entry.chestId) || CHEST_SHOP[0];
  const remainingChests = chests.filter((c) => c.uid !== chestUid);

  const nextPets = [...state.pets];
  const ownedSpeciesIds = new Set(nextPets.map((p) => p.speciesId));
  const nextOwnedAccs = [...state.ownedAccessories];
  const ownedAccSet = new Set(nextOwnedAccs);
  const nextOwnedAnims = Array.isArray(state.ownedAnimations) ? [...state.ownedAnimations] : [];
  const ownedAnimSet = new Set(nextOwnedAnims);
  const pickedSpeciesIds = new Set();
  const pickedAccIds = new Set();
  const pickedAnimIds = new Set();
  const usedRewardTypes = new Set();
  let coinBundlesGranted = 0;
  let coins = state.coins;
  let totalBonusCoins = 0;

  const rewards = [];
  const count = Math.max(1, Number(chestDef.giftCount) || 3);

  const pickIndex = (len) => Math.floor(rngFn() * len) % len;
  const rollBonusCoinAmount = (rarityId) => {
    const meta = getRarityMeta(rarityId);
    const base = Math.max(40, Math.round(((meta.duplicateCoins || 60) * 1.4) / 5) * 5);
    return base;
  };

  for (let i = 0; i < count; i++) {
    const rolledRarity = rollChestRarity(chestDef.id, rngFn);
    const petPool = getSpeciesByRarity(rolledRarity);
    const accPool = getAccessoriesByRarity(rolledRarity);
    const animPool = getPetAnimationsByRarity(rolledRarity);

    const newPets = petPool.filter((sp) => !ownedSpeciesIds.has(sp.id) && !pickedSpeciesIds.has(sp.id));
    const newAccs = accPool.filter((a) => !ownedAccSet.has(a.id) && !pickedAccIds.has(a.id));
    const newAnims = animPool.filter((an) => !ownedAnimSet.has(an.id) && !pickedAnimIds.has(an.id));

    const availableCollectibleTypes = [];
    if (newPets.length > 0) availableCollectibleTypes.push('pet');
    if (newAccs.length > 0) availableCollectibleTypes.push('accessory');
    if (newAnims.length > 0) availableCollectibleTypes.push('animation');

    // Weighted roll: pet 32%, accessory 32%, animation 26%, bonus coins 10% (max 1 direct coin bundle per chest)
    const allowCoinBundle = coinBundlesGranted < 1;
    const roll = rngFn();
    let preferredType = 'pet';
    if (roll < 0.32) preferredType = 'pet';
    else if (roll < 0.64) preferredType = 'accessory';
    else if (roll < 0.90) preferredType = 'animation';
    else preferredType = allowCoinBundle ? 'coins' : 'animation';

    // Favor variety inside a single chest so multi-gift pulls mix categories when possible
    if (
      preferredType !== 'coins' &&
      usedRewardTypes.has(preferredType) &&
      availableCollectibleTypes.some((t) => !usedRewardTypes.has(t))
    ) {
      const freshTypes = availableCollectibleTypes.filter((t) => !usedRewardTypes.has(t));
      preferredType = freshTypes[pickIndex(freshTypes.length)];
    }

    if (preferredType === 'coins' && allowCoinBundle) {
      const bonusCoins = rollBonusCoinAmount(rolledRarity);
      coins += bonusCoins;
      totalBonusCoins += bonusCoins;
      coinBundlesGranted += 1;
      usedRewardTypes.add('coins');
      rewards.push({
        rewardType: 'coins',
        rarity: RARITY_ORDER.includes(rolledRarity) ? rolledRarity : 'common',
        rolledRarity,
        isDuplicate: false,
        bonusCoins,
      });
      continue;
    }

    let chosenType = null;
    if (availableCollectibleTypes.includes(preferredType)) {
      chosenType = preferredType;
    } else if (availableCollectibleTypes.length > 0) {
      const freshTypes = availableCollectibleTypes.filter((t) => !usedRewardTypes.has(t));
      const pool = freshTypes.length > 0 ? freshTypes : availableCollectibleTypes;
      chosenType = pool[pickIndex(pool.length)];
    }

    if (chosenType === 'pet') {
      const sp = newPets[pickIndex(newPets.length)];
      pickedSpeciesIds.add(sp.id);
      ownedSpeciesIds.add(sp.id);
      usedRewardTypes.add('pet');
      const petObj = {
        uid: `pet_${now}_${i}_${sp.id}_${Math.floor(rngFn() * 10000)}`,
        speciesId: sp.id,
        nickname: sp.name,
        hatchedAt: now,
        rarity: sp.rarity,
      };
      nextPets.push(petObj);
      rewards.push({
        rewardType: 'pet',
        rarity: sp.rarity,
        rolledRarity,
        species: sp,
        pet: petObj,
        isDuplicate: false,
        bonusCoins: 0,
      });
      continue;
    }

    if (chosenType === 'accessory') {
      const acc = newAccs[pickIndex(newAccs.length)];
      pickedAccIds.add(acc.id);
      ownedAccSet.add(acc.id);
      nextOwnedAccs.push(acc.id);
      usedRewardTypes.add('accessory');
      rewards.push({
        rewardType: 'accessory',
        rarity: acc.rarity,
        rolledRarity,
        accessory: acc,
        isDuplicate: false,
        bonusCoins: 0,
      });
      continue;
    }

    if (chosenType === 'animation') {
      const anim = newAnims[pickIndex(newAnims.length)];
      pickedAnimIds.add(anim.id);
      ownedAnimSet.add(anim.id);
      nextOwnedAnims.push(anim.id);
      usedRewardTypes.add('animation');
      rewards.push({
        rewardType: 'animation',
        rarity: anim.rarity,
        rolledRarity,
        animation: anim,
        isDuplicate: false,
        bonusCoins: 0,
      });
      continue;
    }

    // All pets, accessories & animations of rolled rarity are already owned -> duplicate coin reward!
    const fallbackRarity = RARITY_ORDER.includes(rolledRarity) ? rolledRarity : 'common';
    const meta = getRarityMeta(fallbackRarity);
    const bonusCoins = meta.duplicateCoins || 60;
    coins += bonusCoins;
    totalBonusCoins += bonusCoins;

    const dupCandidatesPet = petPool.filter((sp) => !pickedSpeciesIds.has(sp.id));
    const dupCandidatesAcc = accPool.filter((a) => !pickedAccIds.has(a.id));
    const dupCandidatesAnim = animPool.filter((an) => !pickedAnimIds.has(an.id));

    if (preferredType === 'animation' && dupCandidatesAnim.length > 0) {
      const anim = dupCandidatesAnim[pickIndex(dupCandidatesAnim.length)];
      pickedAnimIds.add(anim.id);
      rewards.push({
        rewardType: 'animation',
        rarity: anim.rarity,
        rolledRarity,
        animation: anim,
        isDuplicate: true,
        bonusCoins,
      });
    } else if (preferredType === 'pet' && dupCandidatesPet.length > 0) {
      const sp = dupCandidatesPet[pickIndex(dupCandidatesPet.length)];
      pickedSpeciesIds.add(sp.id);
      rewards.push({
        rewardType: 'pet',
        rarity: sp.rarity,
        rolledRarity,
        species: sp,
        isDuplicate: true,
        bonusCoins,
      });
    } else if (dupCandidatesAcc.length > 0) {
      const acc = dupCandidatesAcc[pickIndex(dupCandidatesAcc.length)];
      pickedAccIds.add(acc.id);
      rewards.push({
        rewardType: 'accessory',
        rarity: acc.rarity,
        rolledRarity,
        accessory: acc,
        isDuplicate: true,
        bonusCoins,
      });
    } else if (dupCandidatesAnim.length > 0) {
      const anim = dupCandidatesAnim[pickIndex(dupCandidatesAnim.length)];
      pickedAnimIds.add(anim.id);
      rewards.push({
        rewardType: 'animation',
        rarity: anim.rarity,
        rolledRarity,
        animation: anim,
        isDuplicate: true,
        bonusCoins,
      });
    } else if (dupCandidatesPet.length > 0) {
      const sp = dupCandidatesPet[pickIndex(dupCandidatesPet.length)];
      pickedSpeciesIds.add(sp.id);
      rewards.push({
        rewardType: 'pet',
        rarity: sp.rarity,
        rolledRarity,
        species: sp,
        isDuplicate: true,
        bonusCoins,
      });
    } else {
      rewards.push({
        rewardType: 'coins',
        rarity: fallbackRarity,
        rolledRarity,
        isDuplicate: true,
        bonusCoins,
      });
    }
  }

  return {
    ok: true,
    chest: chestDef,
    rewards,
    totalBonusCoins,
    state: {
      ...state,
      coins,
      pets: nextPets,
      ownedAccessories: nextOwnedAccs,
      ownedAnimations: nextOwnedAnims,
      chests: remainingChests,
      happiness: Math.min(100, state.happiness + 18),
      petExcitedUntil: now + 5000,
    },
  };
}

export function openBonusChest(state, chestId = 'chest_legendary', { now = Date.now(), rngFn = Math.random } = {}) {
  const chestDef = getChestDef(chestId) || CHEST_SHOP[CHEST_SHOP.length - 1] || CHEST_SHOP[0];
  const tempUid = `bonus_chest_${now}_${chestDef.id}_${Math.floor(rngFn() * 100000)}`;
  const existingChests = Array.isArray(state.chests) ? state.chests : [];
  const res = openChest(
    {
      ...state,
      chests: [...existingChests, { uid: tempUid, chestId: chestDef.id, obtainedAt: now }],
    },
    tempUid,
    { now, rngFn }
  );
  if (!res.ok) return res;
  return {
    ...res,
    state: {
      ...res.state,
      chests: existingChests,
    },
  };
}

export function buyAccessory(state, accId) {
  const def = getAccessoryDef(accId);
  if (!def) return { ok: false, reason: 'invalid_accessory', state };
  if (def.passOnly) return { ok: false, reason: 'pass_only', state };
  if (state.ownedAccessories.includes(def.id)) {
    return { ok: false, reason: 'already_owned', state };
  }
  if (state.coins < def.price) {
    return { ok: false, reason: 'insufficient_coins', state };
  }
  return {
    ok: true,
    accessory: def,
    state: {
      ...state,
      coins: state.coins - def.price,
      ownedAccessories: [...state.ownedAccessories, def.id],
      equippedAccessories: {
        ...state.equippedAccessories,
        [def.category]: def.id,
      },
    },
  };
}

export function equipAccessory(state, category, accId) {
  if (!['hat', 'glasses', 'color', 'effect'].includes(category)) {
    return state;
  }
  if (!accId) {
    return {
      ...state,
      equippedAccessories: { ...state.equippedAccessories, [category]: null },
    };
  }
  const def = getAccessoryDef(accId);
  if (!def || def.category !== category || !state.ownedAccessories.includes(def.id)) {
    return state;
  }
  const current = state.equippedAccessories[category];
  return {
    ...state,
    equippedAccessories: {
      ...state.equippedAccessories,
      [category]: current === def.id ? null : def.id,
    },
  };
}

export function buyPetAnimation(state, animId) {
  const def = getPetAnimationDef(animId);
  if (!def) return { ok: false, reason: 'invalid_animation', state };
  if (def.passOnly) return { ok: false, reason: 'pass_only', state };
  const owned = Array.isArray(state.ownedAnimations) ? state.ownedAnimations : [];
  if (owned.includes(def.id)) {
    return { ok: false, reason: 'already_owned', state };
  }
  if (state.coins < def.price) {
    return { ok: false, reason: 'insufficient_coins', state };
  }
  const trigger = def.trigger;
  const byState = {
    idle: getEquippedAnimationIdsForState(state, 'idle'),
    drag: getEquippedAnimationIdsForState(state, 'drag'),
    pet: getEquippedAnimationIdsForState(state, 'pet'),
    streak_lost: getEquippedAnimationIdsForState(state, 'streak_lost'),
  };
  const currentBucket = byState[trigger] || [];
  const canAutoEquip = currentBucket.length < MAX_EQUIPPED_ANIMATIONS_PER_STATE && !currentBucket.includes(def.id);
  if (canAutoEquip) {
    byState[trigger] = [...currentBucket, def.id];
  }
  return {
    ok: true,
    animation: def,
    autoEquipped: canAutoEquip,
    state: {
      ...state,
      coins: state.coins - def.price,
      ownedAnimations: [...owned, def.id],
      equippedAnimationsByState: byState,
      equippedAnimations: flattenEquippedAnimationsByState(byState),
    },
  };
}

export function toggleEquipPetAnimation(state, animId) {
  const def = getPetAnimationDef(animId);
  const owned = Array.isArray(state.ownedAnimations) ? state.ownedAnimations : [];
  if (!def || !owned.includes(def.id)) {
    return { ok: false, reason: 'not_owned', state };
  }
  const trigger = def.trigger;
  const byState = {
    idle: getEquippedAnimationIdsForState(state, 'idle'),
    drag: getEquippedAnimationIdsForState(state, 'drag'),
    pet: getEquippedAnimationIdsForState(state, 'pet'),
    streak_lost: getEquippedAnimationIdsForState(state, 'streak_lost'),
  };
  const bucket = byState[trigger] || [];
  if (bucket.includes(def.id)) {
    byState[trigger] = bucket.filter((id) => id !== def.id);
    return {
      ok: true,
      equipped: false,
      trigger,
      animation: def,
      state: {
        ...state,
        equippedAnimationsByState: byState,
        equippedAnimations: flattenEquippedAnimationsByState(byState),
      },
    };
  }
  if (bucket.length >= MAX_EQUIPPED_ANIMATIONS_PER_STATE) {
    return { ok: false, reason: 'slots_full', trigger, state };
  }
  byState[trigger] = [...bucket, def.id];
  return {
    ok: true,
    equipped: true,
    trigger,
    animation: def,
    state: {
      ...state,
      equippedAnimationsByState: byState,
      equippedAnimations: flattenEquippedAnimationsByState(byState),
    },
  };
}

export function clearEquippedPetAnimations(state, trigger = null) {
  if (trigger && ANIMATION_STATES.includes(trigger)) {
    const byState = {
      idle: getEquippedAnimationIdsForState(state, 'idle'),
      drag: getEquippedAnimationIdsForState(state, 'drag'),
      pet: getEquippedAnimationIdsForState(state, 'pet'),
      streak_lost: getEquippedAnimationIdsForState(state, 'streak_lost'),
    };
    byState[trigger] = [];
    return {
      ...state,
      equippedAnimationsByState: byState,
      equippedAnimations: flattenEquippedAnimationsByState(byState),
    };
  }
  const empty = createEmptyEquippedAnimationsByState();
  return {
    ...state,
    equippedAnimationsByState: empty,
    equippedAnimations: [],
  };
}

export function getEquippedAnimationsByTrigger(state, trigger = null) {
  if (trigger) {
    return getEquippedAnimationIdsForState(state, trigger)
      .map((id) => getPetAnimationDef(id))
      .filter(Boolean);
  }
  const out = [];
  for (const st of ANIMATION_STATES) {
    for (const id of getEquippedAnimationIdsForState(state, st)) {
      const def = getPetAnimationDef(id);
      if (def) out.push(def);
    }
  }
  return out;
}

/**
 * Generates a unique random look using ONLY accessories the player already owns.
 * Tries a few rolls to avoid returning the exact same equipped combination.
 */
export function randomizeOwnedLook(state, rngFn = Math.random) {
  const ownedSet = new Set(state.ownedAccessories || []);
  const categories = ['hat', 'glasses', 'color', 'effect'];
  const pools = {};
  let totalOwned = 0;

  for (const cat of categories) {
    const ownedInCat = ACCESSORIES.filter((a) => a.category === cat && ownedSet.has(a.id)).map((a) => a.id);
    pools[cat] = ownedInCat;
    totalOwned += ownedInCat.length;
  }

  if (totalOwned === 0) {
    return { ok: false, reason: 'no_owned_accessories', state };
  }

  const prev = state.equippedAccessories || {};
  const prevSig = categories.map((c) => prev[c] || '').join('|');

  let best = { ...prev };
  for (let attempt = 0; attempt < 12; attempt++) {
    const candidate = { hat: null, glasses: null, color: null, effect: null };
    let equippedCount = 0;
    for (const cat of categories) {
      const list = pools[cat];
      if (!list.length) continue;
      // 80% chance to wear an item from owned pool (always prefer lively outfits!)
      const pickItem = rngFn() < 0.8 || totalOwned === 1;
      if (pickItem) {
        const idx = Math.floor(Math.max(0, Math.min(0.999999, Number(rngFn()) || 0)) * list.length);
        candidate[cat] = list[idx];
        equippedCount++;
      }
    }
    if (equippedCount === 0) {
      const nonEmptyCats = categories.filter((c) => pools[c].length > 0);
      const chosenCat = nonEmptyCats[Math.floor(Math.max(0, Math.min(0.999999, Number(rngFn()) || 0)) * nonEmptyCats.length)];
      const list = pools[chosenCat];
      candidate[chosenCat] = list[Math.floor(Math.max(0, Math.min(0.999999, Number(rngFn()) || 0)) * list.length)];
    }
    best = candidate;
    const candSig = categories.map((c) => candidate[c] || '').join('|');
    if (candSig !== prevSig) break;
  }

  return {
    ok: true,
    equipped: best,
    state: {
      ...state,
      equippedAccessories: best,
      petExcitedUntil: Date.now() + 2200,
    },
  };
}

export function setActivePet(state, petUid) {
  if (!state.pets.some((p) => p.uid === petUid)) return state;
  return { ...state, activePetUid: petUid };
}

export function renamePet(state, petUid, rawName) {
  const cleaned = String(rawName || '').trim().slice(0, 24);
  if (!cleaned) return state;
  return {
    ...state,
    pets: state.pets.map((p) => (p.uid === petUid ? { ...p, nickname: cleaned } : p)),
  };
}

export function setFloatingPetEnabled(state, enabled) {
  return { ...state, floatingEnabled: Boolean(enabled) };
}

export function setFloatingPetPosition(state, xPct, yPct) {
  return {
    ...state,
    floatingPos: {
      xPct: Math.min(0.96, Math.max(0.04, Number(xPct) || 0.88)),
      yPct: Math.min(0.92, Math.max(0.08, Number(yPct) || 0.72)),
    },
  };
}

export function redeemGiftCode(state, rawCode, now = Date.now()) {
  const normalized = String(rawCode || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
  if (!normalized) {
    return { ok: false, reason: 'empty_code', state, reward: null };
  }
  const def = getGiftCodeDef(normalized);
  if (!def) {
    return { ok: false, reason: 'invalid_code', state, reward: null };
  }
  const already = Array.isArray(state.redeemedCodes) ? state.redeemedCodes : [];
  if (!def.repeatable && already.includes(def.code)) {
    return { ok: false, reason: 'already_redeemed', state, reward: null };
  }
  const coinsAwarded = Math.max(0, Math.floor(Number(def.coins) || 0));
  const kind = def.kind === 'chest_pick' ? 'chest_pick' : 'coins';
  const chestPickMeta =
    kind === 'chest_pick'
      ? {
          chestId: def.chestId || 'chest_legendary',
          chestCount: Math.max(1, Math.min(5, Math.floor(Number(def.chestCount) || 3))),
        }
      : null;
  const nextRedeemed = already.includes(def.code) ? already : [...already, def.code];
  return {
    ok: true,
    reason: null,
    kind,
    repeatable: Boolean(def.repeatable),
    reward: {
      ...def,
      kind,
      coins: coinsAwarded,
      ...(chestPickMeta || {}),
    },
    state: {
      ...state,
      coins: state.coins + coinsAwarded,
      redeemedCodes: nextRedeemed,
      happiness: Math.min(100, (Number(state.happiness) || 80) + 12),
      petExcitedUntil: now + 4500,
    },
  };
}

export function claimChristmasPass(state, now = Date.now()) {
  if (isChristmasPassExpired(now)) {
    return { ok: false, reason: 'expired', state, items: [], pets: [], animations: [], coinsAwarded: 0 };
  }
  if (!isChristmasPassUnlocked(now)) {
    return { ok: false, reason: 'locked', state, items: [], pets: [], animations: [], coinsAwarded: 0 };
  }
  if (state.christmasPassClaimed) {
    return { ok: false, reason: 'already_claimed', state, items: [], pets: [], animations: [], coinsAwarded: 0 };
  }
  const ownedSet = new Set(Array.isArray(state.ownedAccessories) ? state.ownedAccessories : []);
  const grantedItems = [];
  for (const item of CHRISTMAS_PASS_ITEMS) {
    if (!ownedSet.has(item.id)) {
      ownedSet.add(item.id);
      grantedItems.push(item);
    }
  }
  const ownedAnimSet = new Set(Array.isArray(state.ownedAnimations) ? state.ownedAnimations : []);
  const grantedAnimations = [];
  for (const anim of CHRISTMAS_PASS_ANIMATIONS) {
    if (!ownedAnimSet.has(anim.id)) {
      ownedAnimSet.add(anim.id);
      grantedAnimations.push(anim);
    }
  }
  const existingPets = Array.isArray(state.pets) ? state.pets : [];
  const ownedSpeciesSet = new Set(existingPets.map((p) => p.speciesId));
  const grantedPets = [];
  const nextPets = [...existingPets];
  CHRISTMAS_PASS_PETS.forEach((sp, idx) => {
    if (!ownedSpeciesSet.has(sp.id)) {
      ownedSpeciesSet.add(sp.id);
      const petObj = {
        uid: `pet_xmas_${now}_${idx}_${sp.id}`,
        speciesId: sp.id,
        nickname: sp.name,
        hatchedAt: now,
        rarity: sp.rarity,
      };
      nextPets.push(petObj);
      grantedPets.push(sp);
    }
  });
  const coinsAwarded = CHRISTMAS_PASS_BONUS_COINS;
  return {
    ok: true,
    reason: null,
    coinsAwarded,
    items: grantedItems,
    pets: grantedPets,
    animations: grantedAnimations,
    state: {
      ...state,
      coins: state.coins + coinsAwarded,
      pets: nextPets,
      ownedAccessories: Array.from(ownedSet),
      ownedAnimations: Array.from(ownedAnimSet),
      christmasPassClaimed: true,
      happiness: Math.min(100, (Number(state.happiness) || 80) + 15),
      petExcitedUntil: now + 5000,
    },
  };
}

export function formatRemainingMs(ms) {
  const safe = Math.max(0, Math.ceil(Number(ms) / 1000));
  if (safe <= 0) return 'Listo';
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
  if (m > 0) return `${m}m ${String(s).padStart(2, '0')}s`;
  return `${s}s`;
}
