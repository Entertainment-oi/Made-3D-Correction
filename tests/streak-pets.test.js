import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  RARITY_ORDER,
  PET_SPECIES,
  EGG_SHOP,
  CHEST_SHOP,
  ACCESSORIES,
  getPetSpecies,
  getSpeciesByRarity,
  getAccessoriesByRarity,
  CHRISTMAS_PASS_PETS,
  CHRISTMAS_PASS_ITEMS,
  CHRISTMAS_PASS_BONUS_COINS,
  MAX_EQUIPPED_ANIMATIONS,
  MAX_EQUIPPED_ANIMATIONS_PER_STATE,
  ANIMATION_STATES,
  PET_ANIMATIONS,
  SHOP_PET_ANIMATIONS,
  CHRISTMAS_PASS_ANIMATIONS,
  getPetAnimationDef,
  getPetAnimationsByRarity,
} from '../editor/streak/catalog.js';
import { readCssWithImports, readModuleBundle } from './helpers/readSource.js';
import {
  STREAK_STORAGE_KEY,
  MAX_INCUBATOR_SLOTS,
  MAX_STREAK_HEARTS,
  createDefaultStreakState,
  loadStreakState,
  saveStreakState,
  generateCycleRewards,
  evaluateDailyStatus,
  claimDailyReward,
  rollChestRarity,
  openChest,
  openBonusChest,
  acknowledgeStreakLoss,
  acknowledgeHeartSaved,
  acknowledgeStreakMilestone,
  getStreakMilestoneKind,
  computePetMood,
  petCompanion,
  buyEgg,
  getIncubatorSpeedupCost,
  speedUpIncubator,
  rollEggPet,
  hatchIncubatorEgg,
  buyAccessory,
  equipAccessory,
  buyPetAnimation,
  toggleEquipPetAnimation,
  clearEquippedPetAnimations,
  getEquippedAnimationIdsForState,
  getEquippedAnimationsByTrigger,
  randomizeOwnedLook,
  setFloatingPetEnabled,
  setFloatingPetPosition,
  redeemGiftCode,
  claimChristmasPass,
  getLocalDayKey,
} from '../editor/streak/streakState.js';
import { renderPetSvg, renderEggSvg, renderChestSvg, renderAccessoryPreviewSvg, renderAnimationPreviewSvg } from '../editor/streak/petRenderer.js';
import { renderMadeMascotSvg, renderPresenterMascotSvg, pickRandomPresenterSpecies } from '../editor/streak/streakCinematics.js';
import {
  VAULT_FOLDER_NAME,
  VAULT_FILE_NAME,
  STREAK_SIG_STORAGE_KEY,
  computeStateSignature,
  encryptVaultPayload,
  decryptVaultPayload,
  persistStreakVault,
  restoreStreakFromVault,
  createProfile,
  switchProfile,
  renameProfile,
  deleteProfile,
  buyProfileSlot,
  buyProfileBanner,
  buyProfileAvatar,
  grantChristmasPassProfileRewards,
  isOutdatedNativeApk,
} from '../editor/streak/encryptedVault.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

test('catalog includes free starter Llamita, all 5 rarities, and legendary Made3D Icon', () => {
  assert.deepEqual(RARITY_ORDER, ['common', 'uncommon', 'rare', 'strange', 'legendary']);

  const starter = getPetSpecies('llamita');
  assert.equal(starter.id, 'llamita');
  assert.equal(starter.starter, true);

  const iconPet = getPetSpecies('made3d_icon');
  assert.equal(iconPet.id, 'made3d_icon');
  assert.equal(iconPet.rarity, 'legendary');

  for (const rarity of RARITY_ORDER) {
    assert.ok(PET_SPECIES.some((p) => p.rarity === rarity), `Missing pets for rarity ${rarity}`);
    assert.ok(ACCESSORIES.some((a) => a.rarity === rarity), `Missing accessories for rarity ${rarity}`);
  }
  assert.ok(PET_SPECIES.length >= 30, `Expected expanded pet catalog, got ${PET_SPECIES.length}`);
  assert.ok(EGG_SHOP.length >= 6, `Expected expanded egg shop, got ${EGG_SHOP.length}`);
  assert.ok(ACCESSORIES.length >= 40, `Expected expanded accessories, got ${ACCESSORIES.length}`);

  for (const egg of EGG_SHOP) {
    const sum = RARITY_ORDER.reduce((acc, r) => acc + (egg.odds[r] || 0), 0);
    assert.equal(sum, 100, `Egg ${egg.id} odds must sum to 100 (got ${sum})`);
  }

  assert.ok(ACCESSORIES.some((a) => a.category === 'hat'));
  assert.ok(ACCESSORIES.some((a) => a.category === 'glasses'));
  assert.ok(ACCESSORIES.some((a) => a.category === 'color' && a.palette?.primary));
  assert.ok(ACCESSORIES.some((a) => a.category === 'effect'));
});

test('default state starts with free Llamita and persists in localStorage', () => {
  const storage = createMemoryStorage();
  const now = Date.UTC(2026, 5, 10, 14, 0, 0);
  const state = createDefaultStreakState(now);
  assert.equal(state.pets.length, 1);
  assert.equal(state.pets[0].speciesId, 'llamita');
  assert.equal(state.floatingEnabled, true);

  saveStreakState(state, { storage, now, skipBackup: true });
  assert.ok(storage.getItem(STREAK_STORAGE_KEY));

  const reloaded = loadStreakState({ storage, now });
  assert.equal(reloaded.pets[0].speciesId, 'llamita');
  assert.equal(reloaded.coins, state.coins);
});

test('rolling 7-day reward cycle varies across cycles and gives special rewards every 3 days', () => {
  const c1 = generateCycleRewards(1, 1);
  const c2 = generateCycleRewards(2, 8);
  assert.equal(c1.length, 7);
  assert.equal(c2.length, 7);

  // Day 3 & Day 6 in cycle 1 are multiples of 3 -> special
  assert.equal(c1[2].streakDay, 3);
  assert.equal(c1[2].special, true);
  assert.equal(c1[5].streakDay, 6);
  assert.equal(c1[5].special, true);

  // Cycle 2 starts at day 8 -> day 9 & day 12 are multiples of 3 -> special
  assert.equal(c2[1].streakDay, 9);
  assert.equal(c2[1].special, true);
  assert.equal(c2[4].streakDay, 12);
  assert.equal(c2[4].special, true);

  // Rewards differ between cycles
  const sig1 = c1.map((r) => `${r.kind}:${r.coins}`).join('|');
  const sig2 = c2.map((r) => `${r.kind}:${r.coins}`).join('|');
  assert.notEqual(sig1, sig2);
});

test('daily streak claim advances consecutively and missing a day triggers loss & Day 1 reset', () => {
  const day1 = new Date(2026, 4, 1, 12, 0, 0).getTime();
  const day2 = new Date(2026, 4, 2, 12, 0, 0).getTime();
  const day3 = new Date(2026, 4, 3, 12, 0, 0).getTime();
  const day6 = new Date(2026, 4, 6, 12, 0, 0).getTime(); // skipped days 4 & 5

  let state = createDefaultStreakState(day1);

  const claim1 = claimDailyReward(state, day1);
  assert.equal(claim1.ok, true);
  state = claim1.state;
  assert.equal(state.totalStreak, 1);
  assert.equal(state.lastClaimDay, getLocalDayKey(day1));

  // Duplicate claim same day rejected
  const dup = claimDailyReward(state, day1 + 3600000);
  assert.equal(dup.ok, false);
  assert.equal(dup.reason, 'already_claimed');

  const claim2 = claimDailyReward(state, day2);
  assert.equal(claim2.ok, true);
  state = claim2.state;
  assert.equal(state.totalStreak, 2);

  const claim3 = claimDailyReward(state, day3);
  assert.equal(claim3.ok, true);
  state = claim3.state;
  assert.equal(state.totalStreak, 3);
  assert.equal(claim3.reward.special, true);

  // Skip days 4 & 5 -> check on day 6 -> streak lost!
  const evalLost = evaluateDailyStatus(state, day6);
  assert.equal(evalLost.status, 'streak_lost');
  assert.equal(evalLost.lostDays, 3);
  assert.equal(evalLost.state.totalStreak, 0);
  assert.ok(evalLost.state.streakLostPending);
  assert.equal(computePetMood(evalLost.state, day6), 'off');

  // Acknowledge loss restores mood
  const ack = acknowledgeStreakLoss(evalLost.state);
  assert.equal(ack.streakLostPending, null);

  // Re-claim restarts at Day 1
  const restartClaim = claimDailyReward(ack, day6);
  assert.equal(restartClaim.ok, true);
  assert.equal(restartClaim.state.totalStreak, 1);
});

test('petting reacts happily, incubator speeds up & hatches eggs, accessories buy & equip', () => {
  const now = new Date(2026, 4, 10, 15, 0, 0).getTime();
  let state = { ...createDefaultStreakState(now), coins: 2000 };

  // Petting gives excited mood + small daily coin tip
  const petted = petCompanion(state, now);
  assert.equal(petted.coinsAwarded, 3);
  assert.equal(computePetMood(petted.state, now + 500), 'excited');
  state = petted.state;

  // Buy egg -> placed automatically in incubator
  const bought = buyEgg(state, 'egg_legend', now);
  assert.equal(bought.ok, true);
  assert.equal(bought.placedInIncubator, true);
  assert.equal(bought.state.incubator.length, 1);
  assert.ok(bought.state.incubator.length <= MAX_INCUBATOR_SLOTS);
  state = bought.state;

  const slot = state.incubator[0];
  assert.equal(hatchIncubatorEgg(state, slot.uid, { now }).ok, false);

  // Speedup with coins
  const cost = getIncubatorSpeedupCost(slot, now);
  assert.ok(cost > 0);
  const sped = speedUpIncubator(state, slot.uid, { now });
  assert.equal(sped.ok, true);
  assert.equal(sped.readyNow, true);
  state = sped.state;

  // Hatch deterministically (0.99 hits legendary in egg_legend)
  const rolled = rollEggPet('egg_legend', () => 0.99);
  assert.equal(rolled.rarity, 'legendary');

  const hatched = hatchIncubatorEgg(state, slot.uid, { now, rngFn: () => 0.7 });
  assert.equal(hatched.ok, true);
  assert.equal(hatched.state.incubator.length, 0);
  state = hatched.state;

  // Buy & equip accessory
  const accRes = buyAccessory(state, 'hat_crown');
  assert.equal(accRes.ok, true);
  assert.equal(accRes.state.equippedAccessories.hat, 'hat_crown');
  const unequipped = equipAccessory(accRes.state, 'hat', 'hat_crown');
  assert.equal(unequipped.equippedAccessories.hat, null);

  // Floating pet toggle & position clamping
  let fp = setFloatingPetEnabled(unequipped, false);
  assert.equal(fp.floatingEnabled, false);
  fp = setFloatingPetPosition(fp, 1.5, -0.2);
  assert.equal(fp.floatingPos.xPct, 0.96);
  assert.equal(fp.floatingPos.yPct, 0.08);
});

test('SVG renderer renders Llamita, Legendary Made3D Icon, moods, accessories, and eggs', () => {
  const flameSvg = renderPetSvg('llamita', { mood: 'happy', equipped: { hat: 'hat_crown', glasses: 'glasses_sun', effect: 'effect_sparks' } });
  assert.match(flameSvg, /is-species-llamita/);
  assert.match(flameSvg, /is-mood-happy/);
  assert.match(flameSvg, /pet-acc-hat/);
  assert.match(flameSvg, /pet-acc-glasses/);
  assert.match(flameSvg, /pet-acc-effect/);

  const iconSvg = renderPetSvg('made3d_icon', { mood: 'happy' });
  assert.match(iconSvg, /is-species-made3d_icon/);
  assert.match(iconSvg, /is-rarity-legendary/);
  assert.match(iconSvg, /pet-rarity-aura is-legendary/);

  const rareSvg = renderPetSvg('octa', { mood: 'happy' });
  assert.match(rareSvg, /pet-rarity-aura is-rare/);

  const strangeSvg = renderPetSvg('glitchy', { mood: 'happy' });
  assert.match(strangeSvg, /pet-rarity-aura is-strange/);

  const colorPreview = renderAccessoryPreviewSvg('color_gold', 52, { speciesId: 'cubito' });
  assert.match(colorPreview, /is-species-cubito/);
  assert.match(colorPreview, /#d97706/);

  const iconOffSvg = renderPetSvg('made3d_icon', { mood: 'off' });
  assert.match(iconOffSvg, /is-mood-off/);

  const eggSvg = renderEggSvg('egg_crystal', { progress: 0.85, ready: true });
  assert.match(eggSvg, /m3d-egg-svg/);
  assert.match(eggSvg, /is-ready/);
});

test('hatchIncubatorEgg gives egg-tier accessory when all pets of rolled rarity are owned', () => {
  const now = new Date(2026, 4, 12, 12, 0, 0).getTime();
  const allLegendaryPets = getSpeciesByRarity('legendary').map((sp, i) => ({
    uid: `pet_leg_${i}`,
    speciesId: sp.id,
    nickname: sp.name,
    hatchedAt: now,
    rarity: 'legendary',
  }));
  let state = {
    ...createDefaultStreakState(now),
    coins: 5000,
    pets: [...createDefaultStreakState(now).pets, ...allLegendaryPets],
    incubator: [
      { uid: 'inc_leg_1', eggId: 'egg_legend', startedAt: now - 1000, finishAt: now - 1 },
    ],
  };

  // rngFn = 0.99 rolls legendary in egg_legend -> all legendary pets owned -> must drop legendary accessory!
  const res = hatchIncubatorEgg(state, 'inc_leg_1', { now, rngFn: () => 0.99 });
  assert.equal(res.ok, true);
  assert.equal(res.rewardType, 'accessory');
  assert.equal(res.accessory.rarity, 'legendary');
  assert.ok(res.state.ownedAccessories.includes(res.accessory.id));

  // If ALL pets and ALL accessories across every rarity in egg_legend are owned -> coins bonus
  const allPets = PET_SPECIES.map((sp, i) => ({
    uid: `pet_all_${i}`,
    speciesId: sp.id,
    nickname: sp.name,
    hatchedAt: now,
    rarity: sp.rarity,
  }));
  const allAccs = ACCESSORIES.map((a) => a.id);
  const fullState = {
    ...state,
    pets: allPets,
    ownedAccessories: allAccs,
    incubator: [
      { uid: 'inc_leg_2', eggId: 'egg_legend', startedAt: now - 1000, finishAt: now - 1 },
    ],
  };
  const coinsRes = hatchIncubatorEgg(fullState, 'inc_leg_2', { now, rngFn: () => 0.99 });
  assert.equal(coinsRes.ok, true);
  assert.equal(coinsRes.rewardType, 'coins');
  assert.ok(coinsRes.bonusCoins >= 400);
  assert.ok(getAccessoriesByRarity('legendary').length >= 4);
});

test('sw.js caches all new streak modules and index.html/studio.html wire styles cleanly', () => {
  const sw = fs.readFileSync(path.resolve('sw.js'), 'utf8');
  const cacheMatch = sw.match(/const CACHE_NAME = 'made3d-studio-static-v(\d+)';/);
  assert.ok(cacheMatch && Number(cacheMatch[1]) >= 78, 'sw.js cache version should be bumped >= v78');

  for (const rel of [
    './styles/streak-pets.css',
    './editor/streak/catalog.js',
    './editor/streak/streakState.js',
    './editor/streak/petRenderer.js',
    './editor/streak/streakModal.js',
    './editor/streak/floatingPet.js',
    './editor/streak/encryptedVault.js',
  ]) {
    assert.ok(sw.includes(`'${rel}'`), `sw.js must precache ${rel}`);
    assert.equal(fs.existsSync(path.resolve(rel.slice(2))), true, `Missing file ${rel}`);
  }

  const indexHtml = fs.readFileSync(path.resolve('index.html'), 'utf8');
  assert.ok(indexHtml.includes('id="btn-hub-streak"'));
  assert.ok(indexHtml.includes('./styles/streak-pets.css'));

  const studioHtml = fs.readFileSync(path.resolve('studio.html'), 'utf8');
  assert.ok(studioHtml.includes('./styles/streak-pets.css'));

  const settingsHtml = fs.readFileSync(path.resolve('settings.html'), 'utf8');
  assert.ok(settingsHtml.includes('./styles/streak-pets.css'));
  assert.ok(settingsHtml.includes('id="btn-pref-sub-codigo"'));
  assert.ok(settingsHtml.includes('id="pref-pane-codigo"'));
  assert.ok(settingsHtml.includes('id="gift-code-input"'));

  const projectsJs = fs.readFileSync(path.resolve('pages/projects.js'), 'utf8');
  assert.ok(projectsJs.includes('initFloatingPet()'));

  const settingsJs = fs.readFileSync(path.resolve('pages/settings.js'), 'utf8');
  assert.ok(settingsJs.includes('initFloatingPet()'));
  assert.ok(settingsJs.includes('redeemGiftCode'));
});

test('gift code A1B2C3 grants 1000 coins once per user and rejects repeat or invalid codes', () => {
  const storage = createMemoryStorage();
  const now = new Date(2026, 4, 10, 15, 0, 0).getTime();
  let state = createDefaultStreakState(now);
  const startCoins = state.coins;

  assert.equal(redeemGiftCode(state, '', now).reason, 'empty_code');
  assert.equal(redeemGiftCode(state, 'ZZ9999', now).reason, 'invalid_code');

  // Case-insensitive & ignores spaces
  const ok = redeemGiftCode(state, ' a1b2c3 ', now);
  assert.equal(ok.ok, true);
  assert.equal(ok.repeatable, false);
  assert.equal(ok.reward.coins, 1000);
  assert.equal(ok.state.coins, startCoins + 1000);
  assert.ok(ok.state.redeemedCodes.includes('A1B2C3'));

  // Persist & reload preserves coins and redeemed code
  saveStreakState(ok.state, { storage, now, skipBackup: true });
  state = loadStreakState({ storage, now });
  assert.equal(state.coins, startCoins + 1000);

  // Second attempt is strictly rejected for single-use code
  const again = redeemGiftCode(state, 'A1B2C3', now);
  assert.equal(again.ok, false);
  assert.equal(again.reason, 'already_redeemed');
  assert.equal(state.redeemedCodes.filter((c) => c === 'A1B2C3').length, 1);
});

test('randomizeOwnedLook only uses owned accessories and shell transitions clean up floating pet', () => {
  const now = new Date(2026, 4, 15, 12, 0, 0).getTime();
  let state = createDefaultStreakState(now);
  assert.equal(randomizeOwnedLook(state).ok, false);

  state = {
    ...state,
    ownedAccessories: ['hat_cap', 'glasses_sun', 'color_ice', 'effect_sparks'],
  };
  const randRes = randomizeOwnedLook(state, () => 0.25);
  assert.equal(randRes.ok, true);
  const ownedSet = new Set(state.ownedAccessories);
  for (const val of Object.values(randRes.state.equippedAccessories)) {
    if (val) assert.ok(ownedSet.has(val), `Equipped unowned accessory: ${val}`);
  }

  const transitionJs = fs.readFileSync(path.resolve('editor/ui/pageTransition.js'), 'utf8');
  assert.ok(transitionJs.includes('__made3dFloatingPetInstance'));
  assert.ok(transitionJs.includes('.m3d-floating-pet'));

  const modalJs = readModuleBundle('editor/streak/streakModal.js', 'editor/streak/modal');
  assert.ok(modalJs.includes('m3d-pet-prev-btn'));
  assert.ok(modalJs.includes('m3d-pet-next-btn'));
  assert.ok(modalJs.includes('m3d-open-my-pets-btn'));
  assert.ok(modalJs.includes('m3d-open-full-catalog-btn'));
  assert.ok(modalJs.includes('m3d-shop-randomize-btn'));
  assert.ok(modalJs.includes('m3d-shop-viewer-pane'));
  assert.ok(modalJs.includes('m3d-shop-items-pane'));
  assert.ok(modalJs.includes('m3d-shop-scroll-area'));
  assert.ok(modalJs.includes('isSelfSaving'));
  assert.ok(modalJs.includes('showFirstPetWelcomeAnimation'));
  assert.ok(modalJs.includes('FIRST_PET_WELCOME_SEEN_KEY'));
  assert.ok(!modalJs.includes('m3d-first-pet-skip-btn'));
  assert.ok(modalJs.includes('m3d-fp-step-2'));
  assert.ok(modalJs.includes('m3d-toggle-streak-notifs'));
  assert.ok(modalJs.includes('lostDays = 14'));
  assert.ok(modalJs.includes('m3d-lost-crack-svg'));
  assert.ok(modalJs.includes('m3d-lost-smoke'));

  const swJs = fs.readFileSync(path.resolve('sw.js'), 'utf8');
  assert.ok(swJs.includes('./editor/streak/notifications.js'));
});

test('scared mood triggers near 24h without claim/petting and renders darting eyes SVG', () => {
  const day1 = new Date(2026, 4, 10, 12, 0, 0).getTime();
  const day2Late = new Date(2026, 4, 11, 21, 30, 0).getTime(); // gap=1, hour>=20
  let state = createDefaultStreakState(day1);
  const claimed = claimDailyReward(state, day1);
  state = { ...claimed.state, lastPetAt: day1 };

  assert.equal(computePetMood(state, day2Late), 'scared');

  const scaredSvg = renderPetSvg('llamita', { mood: 'scared' });
  assert.match(scaredSvg, /is-mood-scared/);
  assert.match(scaredSvg, /pet-eyes-dart/);
  assert.match(scaredSvg, /pet-sweat-drop/);
});

test('secret streak chests grant 3/4/4 mixed rewards with correct odds and clean SVG rendering', () => {
  assert.equal(CHEST_SHOP.length, 3);
  for (const chest of CHEST_SHOP) {
    const sum = RARITY_ORDER.reduce((acc, r) => acc + (chest.odds[r] || 0), 0);
    assert.equal(sum, 100, `Chest ${chest.id} odds must sum to 100`);
  }

  const normal = CHEST_SHOP.find((c) => c.id === 'chest_normal');
  const rare = CHEST_SHOP.find((c) => c.id === 'chest_rare');
  const legend = CHEST_SHOP.find((c) => c.id === 'chest_legendary');
  assert.equal(normal.giftCount, 3);
  assert.equal(rare.giftCount, 4);
  assert.equal(legend.giftCount, 4);
  assert.equal(rollChestRarity('chest_normal', () => 0.1), 'common');
  assert.equal(rollChestRarity('chest_normal', () => 0.9), 'uncommon');
  assert.equal(rollChestRarity('chest_rare', () => 0.1), 'uncommon');
  assert.equal(rollChestRarity('chest_rare', () => 0.9), 'rare');
  assert.equal(rollChestRarity('chest_legendary', () => 0.99), 'legendary');

  // Every 3rd day grants a chest
  const c1 = generateCycleRewards(1, 1);
  assert.equal(c1[2].kind, 'chest');
  assert.ok(c1[2].chestId);
  assert.equal(c1[5].kind, 'chest');
  assert.ok(c1[5].chestId);

  // Claiming day 3 puts chest into state.chests and persists cleanly
  const d1 = new Date(2026, 6, 1, 12, 0, 0).getTime();
  const d2 = new Date(2026, 6, 2, 12, 0, 0).getTime();
  const d3 = new Date(2026, 6, 3, 12, 0, 0).getTime();
  let state = createDefaultStreakState(d1);
  state = claimDailyReward(state, d1).state;
  state = claimDailyReward(state, d2).state;
  const claim3 = claimDailyReward(state, d3);
  assert.equal(claim3.ok, true);
  assert.ok(claim3.reward.grantedChest);
  assert.equal(claim3.state.chests.length, 1);

  const storage = createMemoryStorage();
  saveStreakState(claim3.state, { storage, now: d3, skipBackup: true });
  const reloaded = loadStreakState({ storage, now: d3 });
  assert.equal(reloaded.chests.length, 1);

  // Opening normal chest yields 3 gifts; opening legendary chest yields 4 gifts
  let seq = [0.2, 0.2, 0.1, 0.8, 0.8, 0.2, 0.1, 0.1, 0.3];
  let idx = 0;
  const seqRng = () => seq[idx++ % seq.length];
  const openNormal = openChest(
    { ...reloaded, chests: [{ uid: 'c_norm', chestId: 'chest_normal', obtainedAt: d3 }] },
    'c_norm',
    { now: d3, rngFn: seqRng }
  );
  assert.equal(openNormal.ok, true);
  assert.equal(openNormal.rewards.length, 3);
  assert.equal(openNormal.state.chests.length, 0);
  for (const r of openNormal.rewards) {
    assert.ok(['common', 'uncommon'].includes(r.rarity));
    assert.ok(['pet', 'accessory', 'animation', 'coins'].includes(r.rewardType));
  }

  const openLeg = openChest(
    { ...openNormal.state, chests: [{ uid: 'c_leg', chestId: 'chest_legendary', obtainedAt: d3 }] },
    'c_leg',
    { now: d3, rngFn: () => 0.99 }
  );
  assert.equal(openLeg.ok, true);
  assert.equal(openLeg.rewards.length, 4);
  for (const r of openLeg.rewards) {
    assert.equal(r.rarity, 'legendary');
    assert.ok(['pet', 'accessory', 'animation', 'coins'].includes(r.rewardType));
  }

  // Across multiple legendary openings, chests grant pets, accessories, animations, and coin bundles (never >1 direct coin bundle per chest)
  const seenTypes = new Set();
  let curState = createDefaultStreakState(d3);
  let seed = 1337;
  const detRng = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let n = 0; n < 12; n++) {
    const uid = `c_var_${n}`;
    const res = openChest({ ...curState, chests: [{ uid, chestId: 'chest_legendary', obtainedAt: d3 }] }, uid, {
      now: d3,
      rngFn: detRng,
    });
    assert.equal(res.ok, true);
    const directCoins = res.rewards.filter((r) => r.rewardType === 'coins' && !r.isDuplicate).length;
    assert.ok(directCoins <= 1, 'At most 1 direct coin bundle per chest');
    for (const r of res.rewards) {
      seenTypes.add(r.rewardType);
      if (r.rewardType === 'animation' && !r.isDuplicate) {
        assert.ok(res.state.ownedAnimations.includes(r.animation.id));
      }
    }
    curState = res.state;
  }
  assert.ok(seenTypes.has('pet'), 'Chests should grant pets');
  assert.ok(seenTypes.has('accessory'), 'Chests should grant accessories');
  assert.ok(seenTypes.has('animation'), 'Chests should grant animation packs');
  assert.ok(seenTypes.has('coins'), 'Chests should grant bonus coins');

  // All chest SVGs render cleanly in both closed and open states
  for (const id of ['chest_normal', 'chest_rare', 'chest_legendary']) {
    for (const open of [false, true]) {
      const svg = renderChestSvg(id, { size: 64, open, idle: !open });
      assert.match(svg, new RegExp(`is-${id.replace('_', '-')}`));
      assert.ok(!/undefined|NaN/.test(svg), `Chest SVG ${id} (open=${open}) contains invalid value`);
    }
  }

  // Modal wires chest opening overlay, animation equip action, and non-persisted shop try-on preview
  const modalJs = readModuleBundle('editor/streak/streakModal.js', 'editor/streak/modal');
  assert.ok(modalJs.includes('showChestOpeningOverlay'));
  assert.ok(modalJs.includes('renderChestRewardCardsHtml'));
  assert.ok(modalJs.includes('onEquipAnimation'));
  assert.ok(modalJs.includes('data-chest-equip-anim'));
  assert.ok(modalJs.includes('shopPreviewEquipped'));
  assert.ok(modalJs.includes('clearShopPreview'));
  assert.ok(modalJs.includes('data-try-acc'));
  assert.ok(modalJs.includes('m3d-shop-preview-bar'));
});

test('encryptedVault encrypts with AES-256-GCM, rejects tampering, and restores wiped or edited profiles', async () => {
  const now = new Date(2026, 11, 25, 10, 0, 0).getTime();
  const sample = {
    ...createDefaultStreakState(now),
    coins: 777,
    ownedAccessories: ['hat_santa', 'color_santa_suit'],
    christmasPassClaimed: true,
    updatedAt: now,
  };

  // Envelope is opaque and never exposes plaintext JSON
  const env1 = await encryptVaultPayload(sample, { now });
  const env2 = await encryptVaultPayload(sample, { now });
  assert.ok(env1.startsWith('M3DV1.'));
  assert.notEqual(env1, env2, 'Random salt/IV should make each save unique');
  assert.ok(!env1.includes('777') && !env1.includes('hat_santa'));

  const decoded = await decryptVaultPayload(env1, { now });
  assert.ok(decoded);
  assert.equal(decoded.state.coins, 777);
  assert.deepEqual(decoded.state.ownedAccessories, ['hat_santa', 'color_santa_suit']);
  assert.equal(decoded.state.christmasPassClaimed, true);

  // Flipping a single character inside the ciphertext fails GCM authentication
  const lastIdx = env1.length - 2;
  const tamperedChar = env1[lastIdx] === 'A' ? 'B' : 'A';
  const tamperedEnv = env1.slice(0, lastIdx) + tamperedChar + env1.slice(lastIdx + 1);
  assert.equal(await decryptVaultPayload(tamperedEnv, { now }), null);

  // Native bridge targeting "Made3D No borrar/profile.m3dvault"
  const disk = new Map();
  const nativeBridge = {
    vaultSave: (folder, file, data) => {
      assert.equal(folder, VAULT_FOLDER_NAME);
      assert.equal(file, VAULT_FILE_NAME);
      disk.set(`${folder}/${file}`, data);
    },
    vaultLoad: (folder, file) => disk.get(`${folder}/${file}`) || null,
  };

  const storage = createMemoryStorage();
  await persistStreakVault(sample, { storage, nativeBridge, now });
  assert.ok(disk.has('Made3D No borrar/profile.m3dvault'));

  // Wiped localStorage recovers full profile automatically from native folder
  const wipedStorage = createMemoryStorage();
  const recoveredWiped = await restoreStreakFromVault({ storage: wipedStorage, nativeBridge, now: now + 5000 });
  assert.equal(recoveredWiped.restored, true);
  assert.equal(recoveredWiped.reason, 'missing');
  assert.equal(recoveredWiped.source, 'native');
  assert.equal(recoveredWiped.state.coins, 777);
  assert.equal(recoveredWiped.state.christmasPassClaimed, true);

  // Tampered localStorage JSON (manual coin edit) fails signature and rolls back from vault
  const validRaw = JSON.stringify(sample);
  const editedStorage = createMemoryStorage();
  editedStorage.setItem(STREAK_STORAGE_KEY, JSON.stringify({ ...sample, coins: 999999, updatedAt: now + 99999 }));
  editedStorage.setItem(STREAK_SIG_STORAGE_KEY, computeStateSignature(validRaw));
  const recoveredTampered = await restoreStreakFromVault({ storage: editedStorage, nativeBridge, now: now + 100000 });
  assert.equal(recoveredTampered.restored, true);
  assert.equal(recoveredTampered.reason, 'tampered');
  assert.equal(recoveredTampered.state.coins, 777);

  // Outdated APK detection: Made3DNative exists without vaultSave/vaultLoad
  assert.equal(isOutdatedNativeApk({ checkForUpdates: () => {} }), true);
  assert.equal(isOutdatedNativeApk(nativeBridge), false);
  assert.equal(isOutdatedNativeApk(null), false);

  // Creating 2nd profile is locked until slot is purchased or granted by Christmas Pass
  const lockedP2 = await createProfile({
    name: 'Nuevo',
    avatar: '🦊',
    color: '#f59e0b',
    storage: editedStorage,
    nativeBridge,
    now: now + 100500,
  });
  assert.equal(lockedP2.ok, false);
  assert.equal(lockedP2.reason, 'slot_locked');

  // Buy slot + banner + avatar with coins
  const slotRes = await buyProfileSlot({ storage: editedStorage, nativeBridge, now: now + 100600 });
  assert.equal(slotRes.ok, true);
  assert.equal(slotRes.account.unlockedSlots, 2);

  const banRes = await buyProfileBanner('banner_neon', { storage: editedStorage, nativeBridge, now: now + 100700 });
  assert.equal(banRes.ok, true);
  assert.ok(banRes.account.ownedBanners.includes('banner_neon'));

  const avRes = await buyProfileAvatar('av_dragon', { storage: editedStorage, nativeBridge, now: now + 100800 });
  assert.equal(avRes.ok, true);
  assert.ok(avRes.account.ownedAvatars.includes('av_dragon'));

  const expectedCoins = 777 - 150 - 220 - 180;
  assert.equal(avRes.state.coins, expectedCoins);

  // Christmas Pass grants +1 extra slot, festive banners & festive emoji avatars (idempotently)
  const passRes = await grantChristmasPassProfileRewards({ storage: editedStorage, nativeBridge, now: now + 100900 });
  assert.equal(passRes.ok, true);
  assert.equal(passRes.bonusSlot, 1);
  assert.equal(passRes.account.unlockedSlots, 3);
  assert.ok(passRes.account.ownedBanners.includes('banner_xmas_aurora'));
  assert.ok(passRes.account.ownedAvatars.includes('av_santa'));

  const passResAgain = await grantChristmasPassProfileRewards({ storage: editedStorage, nativeBridge, now: now + 100950 });
  assert.equal(passResAgain.bonusSlot, 0, 'Pass bonus slot must only grant once');

  // Multi-profile create, switch, rename, delete inside encrypted vault
  const p2 = await createProfile({
    name: 'Nuevo',
    avatar: '🎅',
    banner: 'banner_xmas_aurora',
    color: '#f59e0b',
    storage: editedStorage,
    nativeBridge,
    now: now + 101000,
  });
  assert.equal(p2.ok, true);
  assert.equal(p2.profiles.length, 2);
  assert.equal(p2.profile.banner, 'banner_xmas_aurora');
  assert.equal(p2.profile.avatar, '🎅');
  assert.equal(p2.state.ownedAccessories.length, 0, 'New profile starts fresh');

  const backToP1 = await switchProfile(p2.profiles[0].id, {
    storage: editedStorage,
    nativeBridge,
    now: now + 102000,
  });
  assert.equal(backToP1.ok, true);
  assert.equal(backToP1.state.coins, expectedCoins);
  assert.equal(backToP1.state.christmasPassClaimed, true);

  const renamed = await renameProfile(p2.profile.id, 'Ismael', {
    storage: editedStorage,
    nativeBridge,
    now: now + 103000,
  });
  assert.equal(renamed.ok, true);
  assert.equal(renamed.profile.name, 'Ismael');

  const deleted = await deleteProfile(p2.profile.id, {
    storage: editedStorage,
    nativeBridge,
    now: now + 104000,
  });
  assert.equal(deleted.ok, true);
  assert.equal(deleted.profiles.length, 1);

  const denyLast = await deleteProfile(deleted.profiles[0].id, {
    storage: editedStorage,
    nativeBridge,
    now: now + 105000,
  });
  assert.equal(denyLast.ok, false);
  assert.equal(denyLast.reason, 'last_profile');
});

test('Christmas Pass includes 4 exclusive holiday pets rendered cleanly and excluded from egg pools', () => {
  const expectedIds = ['reno_vertex', 'osito_frost', 'muneco_quad', 'galletita_bevel'];
  assert.equal(CHRISTMAS_PASS_PETS.length, 4);
  for (const id of expectedIds) {
    const sp = CHRISTMAS_PASS_PETS.find((p) => p.id === id);
    assert.ok(sp, `Missing pass pet ${id}`);
    assert.equal(sp.passOnly, true);
    assert.equal(sp.event, 'christmas_2026');

    const defaultPool = getSpeciesByRarity(sp.rarity);
    assert.ok(!defaultPool.some((p) => p.id === id), `${id} must not drop from random eggs/chests`);
    const fullPool = getSpeciesByRarity(sp.rarity, { includePassOnly: true });
    assert.ok(fullPool.some((p) => p.id === id), `${id} should appear when includePassOnly is true`);

    const svg = renderPetSvg(id, { size: 120, mood: 'happy' });
    assert.ok(svg.includes(`is-species-${id}`), `SVG missing class for ${id}`);
    assert.ok(!svg.includes('undefined'), `SVG contains undefined for ${id}`);
    assert.ok(!svg.includes('NaN'), `SVG contains NaN for ${id}`);
  }

  assert.ok(renderPetSvg('reno_vertex', { mood: 'normal' }).includes('pet-reno-nose'));
  assert.ok(renderPetSvg('osito_frost', { mood: 'normal' }).includes('pet-frost-bear'));
  assert.ok(renderPetSvg('muneco_quad', { mood: 'normal' }).includes('pet-carrot-nose'));
  assert.ok(renderPetSvg('galletita_bevel', { mood: 'normal' }).includes('pet-gingerbread-bevel'));

  const base = createDefaultStreakState(Date.UTC(2026, 11, 20, 12, 0, 0));
  const locked = claimChristmasPass(base, Date.UTC(2026, 11, 20, 12, 0, 0));
  assert.equal(locked.ok, false);
  assert.equal(locked.reason, 'locked');

  const dec24 = new Date(2026, 11, 24, 12, 0, 0).getTime();
  const claimed = claimChristmasPass(base, dec24);
  assert.equal(claimed.ok, true);
  assert.equal(claimed.pets.length, 4);
  assert.equal(claimed.items.length, CHRISTMAS_PASS_ITEMS.length);
  assert.equal(claimed.coinsAwarded, CHRISTMAS_PASS_BONUS_COINS);
  for (const id of expectedIds) {
    assert.ok(claimed.state.pets.some((p) => p.speciesId === id), `Claimed state missing ${id}`);
  }
  const second = claimChristmasPass(claimed.state, dec24 + 5000);
  assert.equal(second.ok, false);
  assert.equal(second.reason, 'already_claimed');

  const jan1 = new Date(2027, 0, 1, 0, 0, 0).getTime();
  const expired = claimChristmasPass(base, jan1);
  assert.equal(expired.ok, false);
  assert.equal(expired.reason, 'expired');
});

test('pet animation packs cover 4 states with up to 3 slots per state, migrate legacy saves, and grant pass exclusives', () => {
  assert.equal(MAX_EQUIPPED_ANIMATIONS, 3);
  assert.equal(MAX_EQUIPPED_ANIMATIONS_PER_STATE, 3);
  assert.deepEqual(ANIMATION_STATES, ['idle', 'drag', 'pet', 'streak_lost']);
  assert.equal(PET_ANIMATIONS.length, 26);
  assert.equal(SHOP_PET_ANIMATIONS.length, 23);
  assert.equal(CHRISTMAS_PASS_ANIMATIONS.length, 3);

  const ids = new Set();
  const cssClasses = new Set();
  const validTriggers = new Set(ANIMATION_STATES);

  for (const rarity of RARITY_ORDER) {
    assert.ok(SHOP_PET_ANIMATIONS.some((a) => a.rarity === rarity), `Missing shop animation for rarity ${rarity}`);
    assert.ok(getPetAnimationsByRarity(rarity).every((a) => !a.passOnly));
  }

  for (const st of ANIMATION_STATES) {
    assert.ok(SHOP_PET_ANIMATIONS.filter((a) => a.trigger === st).length >= 5, `Expected at least 5 shop packs for ${st}`);
  }

  for (const anim of PET_ANIMATIONS) {
    assert.ok(!ids.has(anim.id), `Duplicate animation id: ${anim.id}`);
    assert.ok(!cssClasses.has(anim.cssClass), `Duplicate animation cssClass: ${anim.cssClass}`);
    assert.ok(validTriggers.has(anim.trigger), `Invalid trigger for ${anim.id}: ${anim.trigger}`);
    assert.equal(getPetAnimationDef(anim.id)?.id, anim.id);
    ids.add(anim.id);
    cssClasses.add(anim.cssClass);

    const svg = renderAnimationPreviewSvg(anim.id, 56);
    assert.ok(svg.includes('<svg'), `Preview SVG missing root tag for ${anim.id}`);
    assert.ok(svg.includes('m3d-anim-preview-svg'), `Preview SVG missing class for ${anim.id}`);
    assert.ok(!svg.includes('undefined'), `Preview SVG contains undefined for ${anim.id}`);
    assert.ok(!svg.includes('NaN'), `Preview SVG contains NaN for ${anim.id}`);
  }

  for (const passAnim of CHRISTMAS_PASS_ANIMATIONS) {
    assert.equal(passAnim.passOnly, true);
    assert.equal(passAnim.event, 'christmas_2026');
    assert.ok(!getPetAnimationsByRarity(passAnim.rarity).some((a) => a.id === passAnim.id));
    assert.ok(getPetAnimationsByRarity(passAnim.rarity, { includePassOnly: true }).some((a) => a.id === passAnim.id));
  }

  // Shop purchase + auto-equip up to 3 PER state independently
  const now = Date.UTC(2026, 11, 20, 12, 0, 0);
  let state = { ...createDefaultStreakState(now), coins: 5000 };

  assert.equal(buyPetAnimation(state, 'nonexistent').reason, 'invalid_animation');
  assert.equal(buyPetAnimation(state, 'anim_xmas_jingle').reason, 'pass_only');
  assert.equal(buyPetAnimation({ ...state, coins: 10 }, 'anim_boing').reason, 'insufficient_coins');

  // Fill all 3 `pet` slots
  state = buyPetAnimation(state, 'anim_boing').state;
  state = buyPetAnimation(state, 'anim_wiggle').state;
  state = buyPetAnimation(state, 'anim_spin').state;
  assert.equal(buyPetAnimation(state, 'anim_boing').reason, 'already_owned');
  assert.equal(getEquippedAnimationIdsForState(state, 'pet').length, 3);

  // 4th `pet` pack stays unequipped because `pet` bucket is full
  const buy4Pet = buyPetAnimation(state, 'anim_confetti');
  assert.equal(buy4Pet.ok, true);
  assert.equal(buy4Pet.autoEquipped, false);
  state = buy4Pet.state;
  assert.equal(toggleEquipPetAnimation(state, 'anim_confetti').reason, 'slots_full');

  // Equip `idle`, `drag`, and `streak_lost` independently even though `pet` is already 3/3!
  const buyIdle = buyPetAnimation(state, 'anim_breathe');
  assert.equal(buyIdle.autoEquipped, true);
  state = buyIdle.state;

  state = buyPetAnimation(state, 'anim_elastic').state;
  state = buyPetAnimation(state, 'anim_drag_swing').state;
  state = buyPetAnimation(state, 'anim_drag_panic').state;
  assert.equal(getEquippedAnimationIdsForState(state, 'drag').length, 3);
  assert.equal(buyPetAnimation(state, 'anim_drag_jetpack').autoEquipped, false);

  state = buyPetAnimation(state, 'anim_lost_dramatic').state;
  state = buyPetAnimation(state, 'anim_lost_cry').state;
  state = buyPetAnimation(state, 'anim_lost_ghost').state;
  assert.equal(getEquippedAnimationIdsForState(state, 'streak_lost').length, 3);

  assert.equal(getEquippedAnimationsByTrigger(state, 'pet').length, 3);
  assert.equal(getEquippedAnimationsByTrigger(state, 'idle').length, 1);
  assert.equal(getEquippedAnimationsByTrigger(state, 'drag').length, 3);
  assert.equal(getEquippedAnimationsByTrigger(state, 'streak_lost').length, 3);
  assert.equal(getEquippedAnimationsByTrigger(state).length, 10);

  // Unequip one `pet` pack and equip the 4th
  assert.equal(toggleEquipPetAnimation(state, 'anim_zoomies').reason, 'not_owned');
  const unequipped = toggleEquipPetAnimation(state, 'anim_boing');
  assert.equal(unequipped.ok, true);
  assert.equal(unequipped.equipped, false);
  const reequipped = toggleEquipPetAnimation(unequipped.state, 'anim_confetti');
  assert.equal(reequipped.ok, true);
  assert.equal(reequipped.equipped, true);
  assert.ok(getEquippedAnimationIdsForState(reequipped.state, 'pet').includes('anim_confetti'));

  // Clear only one state leaves other states untouched
  const clearedDrag = clearEquippedPetAnimations(reequipped.state, 'drag');
  assert.deepEqual(getEquippedAnimationIdsForState(clearedDrag, 'drag'), []);
  assert.equal(getEquippedAnimationIdsForState(clearedDrag, 'pet').length, 3);
  assert.equal(getEquippedAnimationIdsForState(clearedDrag, 'streak_lost').length, 3);

  // Persistence & legacy migration + sanitization
  const storage = createMemoryStorage();
  const legacyState = {
    ...createDefaultStreakState(now),
    ownedAnimations: ['anim_boing', 'anim_wiggle', 'anim_spin', 'anim_confetti', 'anim_breathe', 'anim_lost_cry'],
    equippedAnimations: ['anim_boing', 'anim_wiggle', 'anim_spin', 'anim_confetti', 'anim_breathe', 'anim_lost_cry', 'bogus'],
  };
  delete legacyState.equippedAnimationsByState;
  saveStreakState(legacyState, { storage, now, skipBackup: true });
  const reloaded = loadStreakState({ storage, now });
  assert.deepEqual(reloaded.equippedAnimationsByState.pet, ['anim_boing', 'anim_wiggle', 'anim_spin']);
  assert.deepEqual(reloaded.equippedAnimationsByState.idle, ['anim_breathe']);
  assert.deepEqual(reloaded.equippedAnimationsByState.streak_lost, ['anim_lost_cry']);
  assert.deepEqual(reloaded.equippedAnimationsByState.drag, []);

  // Clear all states at once
  const clearedAll = clearEquippedPetAnimations(reloaded);
  assert.deepEqual(clearedAll.equippedAnimations, []);

  // Christmas Pass grants all 3 exclusive animation packs
  const dec24 = new Date(2026, 11, 24, 12, 0, 0).getTime();
  const passLocked = claimChristmasPass(createDefaultStreakState(now), now);
  assert.deepEqual(passLocked.animations, []);

  const passClaimed = claimChristmasPass(createDefaultStreakState(now), dec24);
  assert.equal(passClaimed.ok, true);
  assert.equal(passClaimed.animations.length, 3);
  for (const passAnim of CHRISTMAS_PASS_ANIMATIONS) {
    assert.ok(passClaimed.state.ownedAnimations.includes(passAnim.id), `Claimed pass missing ${passAnim.id}`);
  }
});

test('gift code COFRE3 unlocks a 3 legendary chests picker once and openBonusChest awards valid rewards', () => {
  const storage = createMemoryStorage();
  const now = new Date(2026, 6, 1, 12, 0, 0).getTime();
  let state = createDefaultStreakState(now);
  const existingChest = { uid: 'chest_existing_1', chestId: 'chest_normal', obtainedAt: now };
  state = { ...state, chests: [existingChest] };

  // Case-insensitive & whitespace-tolerant redemption
  const res = redeemGiftCode(state, ' cofre3 ', now);
  assert.equal(res.ok, true);
  assert.equal(res.kind, 'chest_pick');
  assert.equal(res.repeatable, false);
  assert.equal(res.reward.chestId, 'chest_legendary');
  assert.equal(res.reward.chestCount, 3);
  assert.equal(res.reward.coins, 0);
  assert.ok(res.state.redeemedCodes.includes('COFRE3'));

  // Persist & reject repeat redemption
  saveStreakState(res.state, { storage, now, skipBackup: true });
  const reloaded = loadStreakState({ storage, now });
  const again = redeemGiftCode(reloaded, 'COFRE3', now);
  assert.equal(again.ok, false);
  assert.equal(again.reason, 'already_redeemed');

  // Opening the chosen legendary chest awards 4 valid rewards without touching existing inventory chests
  const picked = openBonusChest(reloaded, res.reward.chestId, { now, rngFn: () => 0.42 });
  assert.equal(picked.ok, true);
  assert.equal(picked.chest.id, 'chest_legendary');
  assert.equal(picked.rewards.length, 4);
  assert.deepEqual(picked.state.chests, [existingChest]);
  assert.ok(
    picked.state.pets.length > reloaded.pets.length ||
      picked.state.ownedAccessories.length > reloaded.ownedAccessories.length ||
      picked.totalBonusCoins > 0,
    'Legendary chest must grant pets, accessories, or bonus coins'
  );

  // Verify settings UI & modal wiring
  const settingsJs = fs.readFileSync(path.resolve('pages/settings.js'), 'utf8');
  assert.ok(settingsJs.includes('showGiftChestPickerOverlay'));
  assert.ok(settingsJs.includes('openBonusChest'));
  const modalJs = readModuleBundle('editor/streak/streakModal.js', 'editor/streak/modal');
  assert.ok(modalJs.includes('export function showGiftChestPickerOverlay'));
  assert.ok(modalJs.includes('m3d-gift-chest-grid'));
});

test('streak hearts unlock at Day 10, save up to 3 misses, refill every 10 days, and break at 0 hearts', () => {
  const dayMs = (n) => new Date(2026, 4, 1 + n, 12, 0, 0).getTime();
  let state = createDefaultStreakState(dayMs(0));
  assert.equal(state.streakHearts, 0);

  // Days 1..9 keep hearts locked at 0
  for (let i = 0; i < 9; i++) {
    const res = claimDailyReward(state, dayMs(i));
    assert.equal(res.ok, true);
    state = res.state;
    assert.equal(state.totalStreak, i + 1);
    assert.equal(state.streakHearts, 0);
    assert.equal(res.heartsRestored, false);
  }

  // Day 10 unlocks all 3 hearts!
  const day10 = claimDailyReward(state, dayMs(9));
  assert.equal(day10.ok, true);
  assert.equal(day10.state.totalStreak, 10);
  assert.equal(day10.state.streakHearts, MAX_STREAK_HEARTS);
  assert.equal(day10.heartsRestored, true);
  assert.equal(day10.heartsUnlocked, true);
  state = day10.state;

  // Miss a day -> 1st heart saves the streak (3 -> 2)
  const save1 = evaluateDailyStatus(state, dayMs(12));
  assert.equal(save1.status, 'heart_saved');
  assert.equal(save1.state.totalStreak, 10);
  assert.equal(save1.state.streakHearts, 2);
  assert.equal(save1.state.streakLostPending, null);
  assert.ok(save1.state.streakHeartSavedPending);
  state = acknowledgeHeartSaved(save1.state);
  assert.equal(state.streakHeartSavedPending, null);

  // Claim day 11 right after save
  const claim11 = claimDailyReward(state, dayMs(12));
  assert.equal(claim11.ok, true);
  assert.equal(claim11.state.totalStreak, 11);
  assert.equal(claim11.state.streakHearts, 2);
  state = claim11.state;

  // Miss again -> 2nd heart saves (2 -> 1), claim day 12
  const save2 = evaluateDailyStatus(state, dayMs(15));
  assert.equal(save2.status, 'heart_saved');
  assert.equal(save2.state.streakHearts, 1);
  state = claimDailyReward(save2.state, dayMs(15)).state;
  assert.equal(state.totalStreak, 12);

  // Miss again -> 3rd heart saves (1 -> 0), claim day 13
  const save3 = evaluateDailyStatus(state, dayMs(18));
  assert.equal(save3.status, 'heart_saved');
  assert.equal(save3.state.streakHearts, 0);
  state = claimDailyReward(save3.state, dayMs(18)).state;
  assert.equal(state.totalStreak, 13);

  // Reach Day 20 -> all 3 hearts refill!
  let cursor = 19;
  while (state.totalStreak < 19) {
    state = claimDailyReward(state, dayMs(cursor++)).state;
  }
  const day20 = claimDailyReward(state, dayMs(cursor));
  assert.equal(day20.ok, true);
  assert.equal(day20.state.totalStreak, 20);
  assert.equal(day20.state.streakHearts, MAX_STREAK_HEARTS);
  assert.equal(day20.heartsRestored, true);
  assert.equal(day20.heartsUnlocked, false);

  // With 0 hearts and a missed day, streak genuinely breaks back to Day 1
  const emptyState = { ...day20.state, streakHearts: 0 };
  const broken = evaluateDailyStatus(emptyState, dayMs(cursor + 3));
  assert.equal(broken.status, 'streak_lost');
  assert.equal(broken.state.totalStreak, 0);
  assert.equal(broken.state.streakHearts, 0);
  assert.equal(broken.state.heartsRevealed, false);
  assert.equal(broken.state.pendingMilestone, null);
});

test('milestone cinematics trigger at Day 5, Day 10 (hearts reveal), and every 5 days with hidden hearts before Day 10', () => {
  const dayMs = (n) => new Date(2026, 6, 1 + n, 12, 0, 0).getTime();
  assert.equal(getStreakMilestoneKind(4), null);
  assert.equal(getStreakMilestoneKind(5), 'day5');
  assert.equal(getStreakMilestoneKind(9), null);
  assert.equal(getStreakMilestoneKind(10), 'day10_hearts');
  assert.equal(getStreakMilestoneKind(15), 'every5');
  assert.equal(getStreakMilestoneKind(20), 'every5');

  let state = createDefaultStreakState(dayMs(0));
  assert.equal(state.heartsRevealed, false);
  assert.equal(state.pendingMilestone, null);

  // Days 1..4: no milestone, hearts stay hidden
  for (let i = 0; i < 4; i++) {
    const res = claimDailyReward(state, dayMs(i));
    state = res.state;
    assert.equal(res.milestone, null);
    assert.equal(state.heartsRevealed, false);
  }

  // Day 5: motivating cinematic milestone, hearts still hidden
  const day5 = claimDailyReward(state, dayMs(4));
  assert.equal(day5.milestone?.kind, 'day5');
  assert.equal(day5.milestone?.day, 5);
  assert.equal(day5.state.heartsRevealed, false);
  assert.deepEqual(day5.state.pendingMilestone, day5.milestone);
  state = acknowledgeStreakMilestone(day5.state);
  assert.equal(state.pendingMilestone, null);
  assert.equal(state.heartsRevealed, false);

  // Days 6..9: no milestone
  for (let i = 5; i < 9; i++) {
    const res = claimDailyReward(state, dayMs(i));
    state = res.state;
    assert.equal(res.milestone, null);
    assert.equal(state.heartsRevealed, false);
  }

  // Day 10: special Made 3-hearts gift cinematic; hearts stay hidden until cinematic acknowledges!
  const day10 = claimDailyReward(state, dayMs(9));
  assert.equal(day10.milestone?.kind, 'day10_hearts');
  assert.equal(day10.milestone?.day, 10);
  assert.equal(day10.state.streakHearts, MAX_STREAK_HEARTS);
  assert.equal(day10.state.heartsRevealed, false);
  assert.equal(day10.state.pendingMilestone?.kind, 'day10_hearts');
  state = acknowledgeStreakMilestone(day10.state, { revealHearts: true });
  assert.equal(state.pendingMilestone, null);
  assert.equal(state.heartsRevealed, true);

  // Day 15: every-5-days mascot celebration (no refill)
  for (let i = 10; i < 14; i++) state = claimDailyReward(state, dayMs(i)).state;
  const day15 = claimDailyReward(state, dayMs(14));
  assert.equal(day15.milestone?.kind, 'every5');
  assert.equal(day15.milestone?.day, 15);
  assert.equal(day15.milestone?.heartsRefilled, false);
  state = acknowledgeStreakMilestone(day15.state);

  // Day 20: every-5-days celebration WITH hearts refill flag & heartsBefore snapshot
  for (let i = 15; i < 19; i++) state = claimDailyReward(state, dayMs(i)).state;
  const day20 = claimDailyReward(state, dayMs(19));
  assert.equal(day20.milestone?.kind, 'every5');
  assert.equal(day20.milestone?.day, 20);
  assert.equal(day20.milestone?.heartsRefilled, true);
  assert.equal(day20.milestone?.heartsBefore, MAX_STREAK_HEARTS);
  assert.equal(day20.state.heartsRevealed, true);

  // Made mascot SVG renders both front and back cute gray dot hands (no orange noodle arms)
  const madeSvg = renderMadeMascotSvg({ prefix: 'testmade', size: 120 });
  assert.ok(madeSvg.includes('m3d-made-arms-back'));
  assert.ok(madeSvg.includes('m3d-made-arms-front'));
  assert.ok(madeSvg.includes('m3d-made-hand-dot'));
  assert.ok(madeSvg.includes('m3d-made-cube'));
  assert.ok(!madeSvg.includes('M16 54 Q4 52'));

  // Made hands are omitted when showHands: false (used in non-delivery cinematics)
  const madeNoHands = renderMadeMascotSvg({ prefix: 'testmade_nh', size: 120, showHands: false });
  assert.ok(!madeNoHands.includes('m3d-made-arms-back'));
  assert.ok(!madeNoHands.includes('m3d-made-arms-front'));
  assert.ok(!madeNoHands.includes('m3d-made-hand-dot'));

  // No duplicate made3d_icon in celebration squad; Day 20 refill cinematic supports repair & intact
  const cinJs = fs.readFileSync(path.resolve('editor/streak/streakCinematics.js'), 'utf8');
  assert.ok(!cinJs.includes("'made3d_icon'") || cinJs.includes("species.id === 'made3d_icon'"));
  assert.ok(cinJs.includes("import { PET_SPECIES } from './catalog.js';"));
  assert.ok(cinJs.includes('const rawOtherSpecies = PET_SPECIES.filter'));
  assert.ok(cinJs.includes('export function pickRandomPresenterSpecies'));
  assert.ok(cinJs.includes('export function renderPresenterMascotSvg'));
  assert.ok(cinJs.includes('showHands: false'));
  assert.ok(cinJs.includes('showHands: !allIntact'));
  assert.ok(cinJs.includes('m3d-cin-border-ring'));
  assert.ok(cinJs.includes('m3d-cin-border-pet'));
  assert.ok(cinJs.includes('m3d-cin-edge-bubble'));
  assert.ok(cinJs.includes('m3d-cin-hero-row'));
  assert.ok(cinJs.includes('static: true'));
  assert.ok(cinJs.includes('lightweight: true'));
  assert.ok(cinJs.includes('export function showHeartsRefillCinematic'));
  assert.ok(cinJs.includes('buildBrokenHeartSvg'));
  assert.ok(cinJs.includes('phase-toss'));
  assert.ok(cinJs.includes('phase-notice'));

  // Refill celebration bounces inner SVG/slot so outer horizontal separation never collapses
  const streakCss = readCssWithImports('styles/streak-pets.css');
  assert.ok(streakCss.includes('.m3d-cin-overlay.is-refill.phase-celebrate .m3d-cin-made-actor .m3d-made-cin-svg'));
  assert.ok(streakCss.includes('.m3d-cin-overlay.is-refill.phase-celebrate .m3d-cin-pet-actor .m3d-cin-pet-slot'));
  assert.ok(streakCss.includes('.m3d-cin-border-ring'));
  assert.ok(streakCss.includes('contain: layout style;'));
  assert.ok(streakCss.includes('.m3d-cin-wave.is-w0'));
  assert.ok(streakCss.includes('.m3d-presenter-wrap'));

  // Random substitute presenter gets species-colored dot hands (and never duplicates made3d_icon)
  const sub = pickRandomPresenterSpecies(['made3d_icon'], () => 0);
  assert.notEqual(sub.id, 'made3d_icon');
  const subHandsSvg = renderPresenterMascotSvg({ species: sub, prefix: 'testsub', size: 120, showHands: true });
  assert.ok(subHandsSvg.includes('m3d-presenter-wrap'));
  assert.ok(subHandsSvg.includes(sub.primary));
  assert.ok(subHandsSvg.includes('m3d-made-hand-dot'));
  const subNoHandsSvg = renderPresenterMascotSvg({ species: sub, prefix: 'testsub_nh', size: 120, showHands: false });
  assert.ok(!subNoHandsSvg.includes('m3d-made-hand-dot'));

  // Service worker & modal wiring check
  const swJs = fs.readFileSync(path.resolve('sw.js'), 'utf8');
  assert.ok(swJs.includes('./editor/streak/streakCinematics.js'));
  const modalJs = readModuleBundle('editor/streak/streakModal.js', 'editor/streak/modal');
  assert.ok(modalJs.includes('state.heartsRevealed'));
  assert.ok(modalJs.includes('m3d-streak-footnote'));
  assert.ok(modalJs.includes('maybeShowPendingMilestone'));
  assert.ok(modalJs.includes('showHeartsRefillCinematic'));
  assert.ok(!modalJs.includes('id="m3d-cin-menu-btn"'));
  assert.ok(!modalJs.includes('id="m3d-cin-as-made-toggle"'));
  assert.ok(!modalJs.includes('data-preview-cin='));

  const viteCfg = fs.readFileSync(path.resolve('vite.config.js'), 'utf8');
  assert.ok(viteCfg.includes('__MADE3D_ACTIVE_CACHES__'));
  assert.ok(viteCfg.includes("made3d-pages-cache-${buildId}"));
  assert.ok(viteCfg.includes("url.pathname.endsWith('/app-files.json')"));
});

