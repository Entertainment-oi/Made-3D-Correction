import {
  SHOP_ACCESSORIES,
  ACCESSORY_CATEGORIES,
  SHOP_PET_ANIMATIONS,
  MAX_EQUIPPED_ANIMATIONS_PER_STATE,
  ANIMATION_STATE_TABS,
  PROFILE_BANNERS,
  PROFILE_AVATAR_ITEMS,
  getProfileBannerDef,
  isChristmasPassExpired,
  getAccessoryDef,
  getPetAnimationDef,
  getRarityMeta } from '../catalog.js';
import { computePetMood,
  getEquippedAnimationIdsForState,
  getActivePet } from '../streakState.js';
import { renderPetSvg,
  renderAccessoryPreviewSvg,
  renderAnimationPreviewSvg,
  renderProfileAvatarSvg,
  renderProfileSlotSvg,
  renderBannerDecorSvg } from '../petRenderer.js';
import { MAX_PROFILES,
  getProfileSlotPrice,
  loadProfilesRegistry,
  getActiveProfileMeta } from '../encryptedVault.js';
import {
  escapeHtml,
  SVG_SHUFFLE,
  SVG_SNOWFLAKE,
  SVG_CHECK,
} from './helpers.js';

export function createShopTab(hub) {
  const renderShopAnimActionHtml = (def, en) => {
    const { state, activeShopCat, activeShopAnimState, shopPreviewEquipped, shopPreviewAnimId, shopProfilePreview, profilePurchaseBusy, getAnimTriggerLabel, getStageIdleAnimClasses, getShopDisplayedEquipped, hasShopPreview, hasShopProfilePreview } = hub;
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
    const { state, activeShopCat, activeShopAnimState, shopPreviewEquipped, shopPreviewAnimId, shopProfilePreview, profilePurchaseBusy, getAnimTriggerLabel, getStageIdleAnimClasses, getShopDisplayedEquipped, hasShopPreview, hasShopProfilePreview } = hub;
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
    const { state, activeShopCat, activeShopAnimState, shopPreviewEquipped, shopPreviewAnimId, shopProfilePreview, profilePurchaseBusy, getAnimTriggerLabel, getStageIdleAnimClasses, getShopDisplayedEquipped, hasShopPreview, hasShopProfilePreview } = hub;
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
    const { state, activeShopCat, activeShopAnimState, shopPreviewEquipped, shopPreviewAnimId, shopProfilePreview, profilePurchaseBusy, getAnimTriggerLabel, getStageIdleAnimClasses, getShopDisplayedEquipped, hasShopPreview, hasShopProfilePreview } = hub;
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
    const { state, activeShopCat, activeShopAnimState, shopPreviewEquipped, shopPreviewAnimId, shopProfilePreview, profilePurchaseBusy, getAnimTriggerLabel, getStageIdleAnimClasses, getShopDisplayedEquipped, hasShopPreview, hasShopProfilePreview } = hub;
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
    const { state, activeShopCat, activeShopAnimState, shopPreviewEquipped, shopPreviewAnimId, shopProfilePreview, profilePurchaseBusy, getAnimTriggerLabel, getStageIdleAnimClasses, getShopDisplayedEquipped, hasShopPreview, hasShopProfilePreview } = hub;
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

  const renderShopProfilesHtml = (en) => {
    const { state, activeShopCat, activeShopAnimState, shopPreviewEquipped, shopPreviewAnimId, shopProfilePreview, profilePurchaseBusy, getAnimTriggerLabel, getStageIdleAnimClasses, getShopDisplayedEquipped, hasShopPreview, hasShopProfilePreview } = hub;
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
    const { state, activeShopCat, activeShopAnimState, shopPreviewEquipped, shopPreviewAnimId, shopProfilePreview, profilePurchaseBusy, getAnimTriggerLabel, getStageIdleAnimClasses, getShopDisplayedEquipped, hasShopPreview, hasShopProfilePreview } = hub;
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

  return {
    renderShopAnimActionHtml,
    renderShopAnimCardHtml,
    renderAnimStateTabsHtml,
    renderAnimSlotsBarHtml,
    renderShopAccActionHtml,
    renderShopAccCardHtml,
    renderShopProfilesHtml,
    renderShopTab,
  };
}
