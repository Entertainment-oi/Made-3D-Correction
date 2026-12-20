import {
  PET_SPECIES,
  EGG_SHOP,
  ACCESSORIES,
  ACCESSORY_CATEGORIES,
  MOOD_META,
  getEggDef,
  getAccessoryDef,
  getRarityMeta,
  RARITY_ORDER,
} from './catalog.js';
import {
  MAX_INCUBATOR_SLOTS,
  loadStreakState,
  saveStreakState,
  syncStreakAcrossTabs,
  evaluateDailyStatus,
  acknowledgeStreakLoss,
  claimDailyReward,
  computePetMood,
  petCompanion,
  buyEgg,
  placeInventoryEggInIncubator,
  getIncubatorSpeedupCost,
  speedUpIncubator,
  hatchIncubatorEgg,
  buyAccessory,
  equipAccessory,
  setActivePet,
  renamePet,
  setFloatingPetEnabled,
  getActivePet,
  getNextRewardSlot,
  formatRemainingMs,
} from './streakState.js';
import {
  renderPetSvg,
  renderEggSvg,
  renderAccessoryPreviewSvg,
} from './petRenderer.js';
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

function spawnHeartPop(container, label = '♥', isCoin = false) {
  if (!container) return;
  const el = document.createElement('span');
  el.className = 'm3d-pet-heart-pop' + (isCoin ? ' is-coin' : '');
  el.textContent = label;
  const left = 36 + Math.random() * 28;
  const top = 32 + Math.random() * 20;
  const dx = (Math.random() - 0.5) * 44;
  el.style.left = `${left}%`;
  el.style.top = `${top}%`;
  el.style.setProperty('--dx', `${dx.toFixed(1)}px`);
  container.appendChild(el);
  setTimeout(() => el.remove(), 860);
}

/**
 * Dramatic streak loss overlay: pet suddenly extinguishes, counter cracks & shatters,
 * Canvas 2D ash & ember particles drift outward, then resets to Day 1.
 */
export function showStreakLostAnimation({ state, lostDays, onDone }) {
  const existing = document.getElementById('m3d-streak-lost-overlay');
  if (existing) existing.remove();

  const en = isEn();
  const { pet, species } = getActivePet(state);
  const overlay = document.createElement('div');
  overlay.id = 'm3d-streak-lost-overlay';
  overlay.className = 'm3d-streak-lost-overlay';
  overlay.setAttribute('role', 'alertdialog');
  overlay.setAttribute('aria-modal', 'true');

  const safeDays = Math.max(1, Number(lostDays) || 1);
  const leftPart = String(safeDays).slice(0, Math.ceil(String(safeDays).length / 2)) || String(safeDays);
  const rightPart = String(safeDays).slice(Math.ceil(String(safeDays).length / 2)) || 'd';

  overlay.innerHTML = `
    <canvas class="m3d-lost-canvas" aria-hidden="true"></canvas>
    <div class="m3d-lost-pet-wrap">
      ${renderPetSvg(species.id, { size: 132, mood: 'off', equipped: state.equippedAccessories })}
    </div>
    <div class="m3d-lost-counter-wrap">
      <div class="m3d-lost-counter" aria-label="${safeDays} días">
        <span>${safeDays}</span>
        <span style="font-size:22px">${en ? (safeDays === 1 ? 'day' : 'days') : (safeDays === 1 ? 'día' : 'días')}</span>
      </div>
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

  // Canvas 2D ash + dying spark burst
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
      const parts = Array.from({ length: 48 }, () => {
        const ang = Math.random() * Math.PI * 2;
        const spd = 40 + Math.random() * 190;
        return {
          x: cx,
          y: cy,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 40,
          r: 2 + Math.random() * 4.5,
          life: 0,
          max: 1.2 + Math.random() * 1.4,
          hot: Math.random() < 0.35,
        };
      });
      let last = performance.now();
      const step = (now) => {
        const dt = Math.min(0.05, Math.max(0.004, (now - last) / 1000));
        last = now;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        let alive = 0;
        for (const p of parts) {
          p.life += dt;
          if (p.life >= p.max) continue;
          alive++;
          p.vy += 120 * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          const a = 1 - p.life / p.max;
          ctx.fillStyle = p.hot
            ? `rgba(255, 118, 52, ${(a * 0.85).toFixed(3)})`
            : `rgba(148, 163, 184, ${(a * 0.55).toFixed(3)})`;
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
  } catch (_) {
    /* ignore canvas errors */
  }

  overlay.querySelector('#m3d-lost-ack-btn')?.addEventListener('click', () => {
    if (rafId) cancelAnimationFrame(rafId);
    overlay.remove();
    onDone?.();
  });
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
            size: 128,
            mood: 'excited',
            equipped: previewEquipped,
          })
        : renderAccessoryPreviewSvg(accessory.id, 108, {
            speciesId: activeSpeciesId || 'llamita',
            equipped: activeEquipped,
          });
    titleText = en ? accessory.nameEn : accessory.name;
    descText = en
      ? `You already own all pets of this rarity, so this egg unlocked a matching-tier accessory!`
      : `¡Ya tenías las mascotas de esta rareza, así que este huevo te dio un accesorio acorde a su nivel!`;
    extraBtnHtml = `<button type="button" class="m3d-action-btn" id="m3d-hatch-equip-btn">${en ? 'Equip now' : 'Equipar ahora'}</button>`;
  } else if (rewardType === 'coins') {
    visualHtml = `<div style="font-size:64px;line-height:1.1;filter:drop-shadow(0 0 18px rgba(251,191,36,0.65));">✦</div>`;
    titleText = `+${bonusCoins} ${en ? 'coins' : 'monedas'}`;
    descText = en
      ? 'You own every pet and accessory from this egg! Enjoy bonus coins.'
      : '¡Ya tienes todas las mascotas y accesorios de este huevo! Recibes monedas extra.';
  } else {
    visualHtml = renderPetSvg(species.id, { size: 128, mood: 'excited' });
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
    <div class="m3d-hatch-card is-rarity-${rar.id}" style="border-color:${rar.border}; box-shadow:0 0 54px ${rar.glow};">
      <span class="m3d-rarity-tag" style="color:${rar.color}; background:${rar.bg}; border-color:${rar.border};">
        ${escapeHtml(en ? rar.labelEn : rar.label)}${rewardType === 'accessory' ? (en ? ' · Accessory' : ' · Accesorio') : ''}
      </span>
      <div>${visualHtml}</div>
      <h3 style="margin:0; font-size:20px;">${escapeHtml(titleText)}</h3>
      <p style="margin:0; font-size:12.5px; color:#cbd5e1;">${escapeHtml(descText)}</p>
      <div style="display:flex; gap:8px; flex-wrap:wrap; justify-content:center;">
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

export function initStreakHub({ triggerBtn, onToast } = {}) {
  const toast = (msg, isError = false) => {
    if (typeof onToast === 'function') onToast(msg, isError);
  };

  let activeTab = 'pet'; // 'pet' | 'streak' | 'eggs' | 'shop'
  let activeShopCat = 'hat';
  let timerId = 0;

  let state = loadStreakState();
  const initialEval = evaluateDailyStatus(state);
  state = saveStreakState(initialEval.state, { skipBackup: initialEval.status !== 'streak_lost' });

  const modal = document.createElement('div');
  modal.id = 'modal-streak-hub';
  modal.className = 'm3d-streak-modal';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-label', isEn() ? 'Streak and Pets' : 'Racha y Mascotas');
  modal.hidden = true;
  document.body.appendChild(modal);

  const canClaimNow = () => evaluateDailyStatus(state).status !== 'claimed';

  const syncTriggerButton = () => {
    if (!triggerBtn) return;
    const countEl = triggerBtn.querySelector('.streak-count-num');
    if (countEl) countEl.textContent = String(state.totalStreak);
    triggerBtn.classList.toggle('has-claim', canClaimNow());
    triggerBtn.classList.toggle('is-extinguished', Boolean(state.streakLostPending) || state.totalStreak === 0);
  };

  const commit = (nextState) => {
    state = saveStreakState(nextState);
    syncTriggerButton();
    if (!modal.hidden) renderModal();
  };

  const maybeShowPendingLoss = () => {
    if (!state.streakLostPending) return;
    showStreakLostAnimation({
      state,
      lostDays: state.streakLostPending.lostDays,
      onDone: () => {
        commit(acknowledgeStreakLoss(state));
      },
    });
  };

  const handlePetTap = (burstContainer, stageEl) => {
    const res = petCompanion(state);
    commit(res.state);
    if (stageEl) {
      stageEl.classList.remove('is-petted');
      void stageEl.offsetWidth;
      stageEl.classList.add('is-petted');
    }
    const targetBurst = modal.querySelector('.m3d-pet-burst-layer') || burstContainer;
    spawnHeartPop(targetBurst, '♥', false);
    if (res.coinsAwarded > 0) {
      setTimeout(() => spawnHeartPop(modal.querySelector('.m3d-pet-burst-layer'), `+${res.coinsAwarded}`, true), 110);
    }
  };

  const renderPetTab = (en) => {
    const { pet, species } = getActivePet(state);
    const rar = getRarityMeta(species.rarity);
    const mood = computePetMood(state);
    const moodInfo = MOOD_META[mood] || MOOD_META.normal;
    const ownedSpeciesSet = new Set(state.pets.map((p) => p.speciesId));

    const cardsHtml = PET_SPECIES.map((sp) => {
      const owned = state.pets.find((p) => p.speciesId === sp.id);
      const spRar = getRarityMeta(sp.rarity);
      const isActive = owned && owned.uid === state.activePetUid;
      return `
        <button
          type="button"
          class="m3d-pet-card ${isActive ? 'is-active' : ''} ${owned ? '' : 'is-locked'}"
          data-select-pet="${owned ? escapeHtml(owned.uid) : ''}"
          ${owned ? '' : 'disabled'}
          title="${escapeHtml(en ? sp.descEn : sp.desc)}"
        >
          ${renderPetSvg(sp.id, { size: 58, mood: owned ? (isActive ? mood : 'normal') : 'off', equipped: isActive ? state.equippedAccessories : {} })}
          <span class="m3d-pet-card-name">${escapeHtml(owned ? owned.nickname : (en ? '???' : '???'))}</span>
          <span class="m3d-rarity-tag" style="color:${spRar.color}; background:${spRar.bg}; border-color:${spRar.border}; font-size:9px; padding:1px 5px;">
            ${escapeHtml(en ? spRar.labelEn : spRar.label)}
          </span>
        </button>
      `;
    }).join('');

    return `
      <div class="m3d-pet-hero">
        <div class="m3d-pet-stage" id="m3d-pet-stage" role="button" tabindex="0" aria-label="${en ? 'Pet your companion' : 'Acariciar mascota'}">
          <div class="m3d-pet-burst-layer"></div>
          ${renderPetSvg(species.id, { size: 122, mood, equipped: state.equippedAccessories })}
          <span class="m3d-pet-stage-hint">${en ? 'Tap or swipe to pet' : 'Toca o desliza para acariciar'}</span>
        </div>
        <div class="m3d-pet-info">
          <div class="m3d-pet-name-row">
            <h3 class="m3d-pet-name">${escapeHtml(pet.nickname)}</h3>
            <span class="m3d-rarity-tag" style="color:${rar.color}; background:${rar.bg}; border-color:${rar.border};">
              ${escapeHtml(en ? rar.labelEn : rar.label)}
            </span>
          </div>
          <div class="m3d-mood-line">
            <span class="m3d-mood-dot" style="background:${moodInfo.color};"></span>
            <span>${en ? 'Mood' : 'Ánimo'}: <strong>${escapeHtml(en ? moodInfo.labelEn : moodInfo.label)}</strong> · ${Math.round(state.happiness)}%</span>
          </div>
          <div class="m3d-happiness-bar"><div class="m3d-happiness-fill" style="width:${Math.round(state.happiness)}%;"></div></div>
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
          <div class="m3d-pet-controls-row">
            <label class="m3d-toggle-row">
              <input type="checkbox" id="m3d-toggle-floating-pet" ${state.floatingEnabled ? 'checked' : ''} />
              <span>${en ? 'Show floating pet in editor' : 'Mostrar mascota flotante en el editor'}</span>
            </label>
          </div>
        </div>
      </div>

      <h4 class="m3d-section-title">
        <span>${en ? 'Your Pets' : 'Colección de mascotas'}</span>
        <span class="m3d-section-sub">${ownedSpeciesSet.size} / ${PET_SPECIES.length}</span>
      </h4>
      <div class="m3d-pets-grid">${cardsHtml}</div>
    `;
  };

  const renderStreakTab = (en) => {
    const evalRes = evaluateDailyStatus(state);
    const claimable = evalRes.status !== 'claimed';
    const nextSlot = getNextRewardSlot(state);
    const claimedSet = new Set(state.cycleClaimedSlots || []);

    const daysHtml = state.cycleRewards
      .map((r) => {
        const isClaimed = claimedSet.has(r.slot);
        const isToday = claimable && r.slot === nextSlot;
        const badgeText = isClaimed
          ? en ? 'Claimed' : 'Listo'
          : isToday
            ? en ? 'Today' : 'Hoy'
            : r.streakDay % 3 === 0
              ? en ? 'Special x3' : 'Especial ×3'
              : r.special
                ? en ? 'Bonus' : 'Bonus'
                : en ? 'Daily' : 'Diario';

        const iconHtml =
          r.eggId
            ? renderEggSvg(r.eggId, { size: 42 })
            : r.accessoryId
              ? renderAccessoryPreviewSvg(r.accessoryId, 42, { speciesId: getActivePet(state).species.id })
              : `<div style="height:42px;display:flex;align-items:center;justify-content:center;font-size:22px;color:#fbbf24;">✦</div>`;

        return `
          <div class="m3d-day-node ${r.special ? 'is-special' : ''} ${isClaimed ? 'is-claimed' : ''} ${isToday ? 'is-today' : ''}">
            <span class="m3d-day-num">${en ? 'Day' : 'Día'} ${r.streakDay}</span>
            ${iconHtml}
            <span class="m3d-day-reward-label">${escapeHtml(en ? r.labelEn : r.label)}</span>
            <span class="m3d-day-badge">${escapeHtml(badgeText)}</span>
          </div>
        `;
      })
      .join('');

    return `
      <div class="m3d-streak-banner">
        <div>
          <div class="m3d-streak-big">🔥 ${state.totalStreak} ${en ? (state.totalStreak === 1 ? 'day' : 'days') : (state.totalStreak === 1 ? 'día' : 'días')}</div>
          <div class="m3d-streak-meta">
            ${en ? `Cycle #${state.cycleIndex} (rolling 7 days) · Best: ${state.bestStreak}d` : `Ciclo #${state.cycleIndex} (ruta móvil de 7 días) · Récord: ${state.bestStreak}d`}
          </div>
        </div>
        <button type="button" class="m3d-action-btn is-primary" id="m3d-claim-daily-btn" ${claimable ? '' : 'disabled'}>
          ${claimable ? (en ? 'Claim today’s reward' : 'Reclamar recompensa de hoy') : (en ? 'Claimed today' : 'Ya reclamaste hoy')}
        </button>
      </div>
      <h4 class="m3d-section-title">
        <span>${en ? '7-Day Rolling Rewards' : 'Ruta de recompensas (7 días)'}</span>
        <span class="m3d-section-sub">${en ? 'Special reward every 3 days' : 'Especial cada 3 días'}</span>
      </h4>
      <div class="m3d-days-track">${daysHtml}</div>
      <p style="margin:0;font-size:11.5px;color:#94a3b8;">
        ${
          en
            ? 'Rewards shift each 7-day cycle. Every 3rd day grants a stronger prize (extra coins, accessories, or eggs). Missing a full day resets the streak.'
            : 'Las recompensas cambian en cada ciclo de 7 días. Cada 3 días obtienes un premio especial mejor (más monedas, accesorios o huevos). Si dejas pasar un día completo, la racha se reinicia.'
        }
      </p>
    `;
  };

  const renderEggsTab = (en) => {
    const now = Date.now();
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
          ${renderEggSvg(def.id, { size: 68, progress, ready })}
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
                  ${renderEggSvg(def.id, { size: 54 })}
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
        <div class="m3d-shop-card">
          ${renderEggSvg(egg.id, { size: 64 })}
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
      <h4 class="m3d-section-title">
        <span>${en ? 'Incubator' : 'Incubadora'}</span>
        <span class="m3d-section-sub">${state.incubator.length} / ${MAX_INCUBATOR_SLOTS}</span>
      </h4>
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

  const renderShopTab = (en) => {
    const { pet: activePet, species: activeSpecies } = getActivePet(state);
    const activeMood = computePetMood(state);
    const activeColorDef = state.equippedAccessories.color
      ? getAccessoryDef(state.equippedAccessories.color)
      : null;

    const catsHtml = ACCESSORY_CATEGORIES.map(
      (c) => `
        <button type="button" class="m3d-cat-btn ${activeShopCat === c.id ? 'is-active' : ''}" data-shop-cat="${escapeHtml(c.id)}">
          ${escapeHtml(en ? c.labelEn : c.label)}
        </button>
      `
    ).join('');

    const itemsHtml = ACCESSORIES.filter((a) => a.category === activeShopCat)
      .map((acc) => {
        const owned = state.ownedAccessories.includes(acc.id);
        const equipped = state.equippedAccessories[acc.category] === acc.id;
        const rar = getRarityMeta(acc.rarity);
        return `
          <div class="m3d-shop-card ${equipped ? 'is-equipped' : ''}">
            ${renderAccessoryPreviewSvg(acc.id, 56, { speciesId: activeSpecies.id })}
            <strong style="font-size:12.5px;">${escapeHtml(en ? acc.nameEn : acc.name)}</strong>
            <span class="m3d-rarity-tag" style="color:${rar.color}; background:${rar.bg}; border-color:${rar.border}; font-size:9px; padding:1px 5px;">
              ${escapeHtml(en ? rar.labelEn : rar.label)}
            </span>
            ${
              owned
                ? `<button type="button" class="m3d-action-btn ${equipped ? '' : 'is-primary'}" data-equip-acc="${escapeHtml(acc.id)}" data-acc-cat="${escapeHtml(acc.category)}">${equipped ? (en ? 'Remove' : 'Quitar') : (en ? 'Equip' : 'Equipar')}</button>`
                : `<button type="button" class="m3d-action-btn is-primary" data-buy-acc="${escapeHtml(acc.id)}" ${state.coins < acc.price ? 'disabled' : ''}>✦ ${acc.price}</button>`
            }
          </div>
        `;
      })
      .join('');

    return `
      <div class="m3d-shop-preview-bar">
        ${renderPetSvg(activeSpecies.id, { size: 76, mood: activeMood, equipped: state.equippedAccessories })}
        <div class="m3d-shop-preview-meta">
          <strong>${escapeHtml(activePet.nickname)}</strong>
          <span>
            ${
              activeColorDef
                ? `${en ? 'Color' : 'Color'}: ${escapeHtml(en ? activeColorDef.nameEn : activeColorDef.name)}`
                : en
                  ? 'Default color'
                  : 'Color original'
            }
          </span>
          <small>${en ? 'Previews adapt to your active pet' : 'Las vistas previas usan tu mascota activa'}</small>
        </div>
      </div>
      <div class="m3d-cat-pills">${catsHtml}</div>
      <div class="m3d-shop-grid">${itemsHtml}</div>
    `;
  };

  const renderModal = () => {
    const en = isEn();
    const claimable = canClaimNow();
    const bodyContent =
      activeTab === 'pet'
        ? renderPetTab(en)
        : activeTab === 'streak'
          ? renderStreakTab(en)
          : activeTab === 'eggs'
            ? renderEggsTab(en)
            : renderShopTab(en);

    modal.innerHTML = `
      <div class="m3d-streak-card">
        <div class="m3d-streak-head">
          <div class="m3d-streak-head-left">
            <h2 class="m3d-streak-title">${en ? 'Streak & Pets' : 'Racha y Mascotas'}</h2>
          </div>
          <div class="m3d-streak-stats-row">
            <span class="m3d-stat-chip is-streak" title="${en ? 'Daily streak' : 'Racha diaria'}">🔥 ${state.totalStreak}</span>
            <span class="m3d-stat-chip is-coins" title="${en ? 'Coins' : 'Monedas'}">✦ ${state.coins}</span>
            <button type="button" class="m3d-streak-close" id="m3d-streak-close-btn" aria-label="${en ? 'Close' : 'Cerrar'}">&times;</button>
          </div>
        </div>
        <nav class="m3d-streak-tabs" role="tablist">
          <button type="button" class="m3d-streak-tab ${activeTab === 'pet' ? 'is-active' : ''}" data-tab="pet">${en ? 'Pet' : 'Mascota'}</button>
          <button type="button" class="m3d-streak-tab ${activeTab === 'streak' ? 'is-active' : ''}" data-tab="streak">
            ${en ? 'Streak' : 'Racha'}
            ${claimable ? '<span class="m3d-tab-dot" aria-hidden="true"></span>' : ''}
          </button>
          <button type="button" class="m3d-streak-tab ${activeTab === 'eggs' ? 'is-active' : ''}" data-tab="eggs">
            ${en ? 'Eggs' : 'Huevos'}
            ${state.incubator.some((s) => Date.now() >= s.finishAt) ? '<span class="m3d-tab-dot" aria-hidden="true"></span>' : ''}
          </button>
          <button type="button" class="m3d-streak-tab ${activeTab === 'shop' ? 'is-active' : ''}" data-tab="shop">${en ? 'Shop' : 'Tienda'}</button>
        </nav>
        <div class="m3d-streak-body">${bodyContent}</div>
      </div>
    `;

    bindModalEvents();
  };

  const bindModalEvents = () => {
    const en = isEn();
    modal.querySelector('#m3d-streak-close-btn')?.addEventListener('click', close);

    for (const tabBtn of modal.querySelectorAll('[data-tab]')) {
      tabBtn.addEventListener('click', () => {
        activeTab = tabBtn.dataset.tab || 'pet';
        renderModal();
      });
    }

    const stage = modal.querySelector('#m3d-pet-stage');
    if (stage) {
      let lastSwipeAt = 0;
      stage.addEventListener('click', () => handlePetTap(stage.querySelector('.m3d-pet-burst-layer'), stage));
      stage.addEventListener('pointermove', (e) => {
        if (e.buttons || e.pointerType === 'touch') {
          const now = Date.now();
          if (now - lastSwipeAt > 480) {
            lastSwipeAt = now;
            handlePetTap(stage.querySelector('.m3d-pet-burst-layer'), stage);
          }
        }
      });
    }

    modal.querySelector('#m3d-pet-rename-btn')?.addEventListener('click', () => {
      const inp = modal.querySelector('#m3d-pet-rename-input');
      const val = inp?.value || '';
      if (val.trim()) {
        commit(renamePet(state, state.activePetUid, val));
        toast(en ? 'Pet renamed!' : '¡Mascota renombrada!');
      }
    });

    modal.querySelector('#m3d-toggle-floating-pet')?.addEventListener('change', (e) => {
      const checked = Boolean(e.target?.checked);
      commit(setFloatingPetEnabled(state, checked));
      toast(
        checked
          ? en ? 'Floating pet enabled in the editor.' : 'Mascota flotante activada en el editor.'
          : en ? 'Floating pet hidden.' : 'Mascota flotante oculta.'
      );
    });

    for (const petBtn of modal.querySelectorAll('[data-select-pet]')) {
      petBtn.addEventListener('click', () => {
        const uid = petBtn.dataset.selectPet;
        if (uid) commit(setActivePet(state, uid));
      });
    }

    modal.querySelector('#m3d-claim-daily-btn')?.addEventListener('click', () => {
      const res = claimDailyReward(state);
      if (!res.ok) return;
      commit(res.state);
      const r = res.reward;
      const msg = en
        ? `Day ${state.totalStreak} claimed: ${r.labelEn}`
        : `¡Día ${state.totalStreak} reclamado! ${r.label}`;
      toast(msg);
    });

    for (const buyBtn of modal.querySelectorAll('[data-buy-egg]')) {
      buyBtn.addEventListener('click', () => {
        const res = buyEgg(state, buyBtn.dataset.buyEgg);
        if (!res.ok) {
          toast(en ? 'Not enough coins.' : 'No tienes suficientes monedas.', true);
          return;
        }
        commit(res.state);
        toast(
          res.placedInIncubator
            ? en ? 'Egg placed in incubator!' : '¡Huevo colocado en la incubadora!'
            : en ? 'Egg saved in your bag!' : '¡Huevo guardado en tu bolsa!'
        );
      });
    }

    for (const placeBtn of modal.querySelectorAll('[data-place-egg]')) {
      placeBtn.addEventListener('click', () => {
        const res = placeInventoryEggInIncubator(state, placeBtn.dataset.placeEgg);
        if (!res.ok) {
          toast(en ? 'Incubator is full.' : 'La incubadora está llena.', true);
          return;
        }
        commit(res.state);
      });
    }

    for (const spdBtn of modal.querySelectorAll('[data-speedup-slot]')) {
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

    for (const hatchBtn of modal.querySelectorAll('[data-hatch-slot]')) {
      hatchBtn.addEventListener('click', () => {
        const activeBefore = getActivePet(state);
        const res = hatchIncubatorEgg(state, hatchBtn.dataset.hatchSlot);
        if (!res.ok) return;
        commit(res.state);
        showHatchReveal({
          rewardType: res.rewardType,
          rolledRarity: res.rolledRarity,
          species: res.species,
          accessory: res.accessory,
          activeSpeciesId: activeBefore.species.id,
          activeEquipped: state.equippedAccessories,
          isDuplicate: res.isDuplicate,
          bonusCoins: res.bonusCoins || res.duplicateBonusCoins || 0,
          onEquipAccessory: (acc) => {
            if (!acc) return;
            commit(equipAccessory(state, acc.category, acc.id));
            toast(en ? 'Accessory equipped!' : '¡Accesorio equipado!');
          },
        });
      });
    }

    for (const catBtn of modal.querySelectorAll('[data-shop-cat]')) {
      catBtn.addEventListener('click', () => {
        activeShopCat = catBtn.dataset.shopCat || 'hat';
        renderModal();
      });
    }

    for (const buyAccBtn of modal.querySelectorAll('[data-buy-acc]')) {
      buyAccBtn.addEventListener('click', () => {
        const res = buyAccessory(state, buyAccBtn.dataset.buyAcc);
        if (!res.ok) {
          toast(en ? 'Not enough coins.' : 'No tienes suficientes monedas.', true);
          return;
        }
        commit(res.state);
        toast(en ? 'Accessory unlocked & equipped!' : '¡Accesorio comprado y equipado!');
      });
    }

    for (const eqBtn of modal.querySelectorAll('[data-equip-acc]')) {
      eqBtn.addEventListener('click', () => {
        commit(equipAccessory(state, eqBtn.dataset.accCat, eqBtn.dataset.equipAcc));
      });
    }
  };

  const startCountdownTick = () => {
    stopCountdownTick();
    timerId = setInterval(() => {
      if (modal.hidden || activeTab !== 'eggs') return;
      const now = Date.now();
      let newlyReady = false;
      for (const slot of state.incubator) {
        const el = modal.querySelector(`[data-inc-countdown="${slot.uid}"]`);
        const rem = Math.max(0, slot.finishAt - now);
        if (el) {
          el.textContent = rem <= 0 ? (isEn() ? 'Ready to hatch!' : '¡Listo para eclosionar!') : formatRemainingMs(rem);
        }
        if (rem <= 0 && !el?.closest('.is-ready')) {
          newlyReady = true;
        }
      }
      if (newlyReady) renderModal();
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
    if (ev.status === 'streak_lost') {
      state = saveStreakState(ev.state);
    } else {
      state = ev.state;
    }
    modal.hidden = false;
    renderModal();
    startCountdownTick();
    if (state.streakLostPending) {
      maybeShowPendingLoss();
    }
  };

  const close = () => {
    modal.hidden = true;
    stopCountdownTick();
  };

  modal.addEventListener('click', (e) => {
    if (e.target === modal) close();
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.hidden) close();
  });

  triggerBtn?.addEventListener('click', () => open());

  syncStreakAcrossTabs((next) => {
    state = next;
    syncTriggerButton();
    if (!modal.hidden) renderModal();
  });

  syncTriggerButton();

  return {
    open,
    close,
    getState: () => state,
    maybeShowPendingLoss,
  };
}
