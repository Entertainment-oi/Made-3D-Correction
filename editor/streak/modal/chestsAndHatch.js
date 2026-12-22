import {
  ANIMATION_TRIGGER_META,
  getChestDef,
  getRarityMeta,
  RARITY_ORDER } from '../catalog.js';
import { renderPetSvg,
  renderChestSvg,
  renderAccessoryPreviewSvg,
  renderAnimationPreviewSvg } from '../petRenderer.js';
import {
  isEn,
  escapeHtml,
} from './helpers.js';

export function showHatchReveal({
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

export function renderChestRewardCardsHtml(rewards, { activeSpeciesId, activeEquipped, en } = {}) {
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

export function bindChestRewardActions(gridEl, { onEquipAccessory, onEquipAnimation, en } = {}) {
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

export function showChestOpeningOverlay({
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
