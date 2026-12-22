import {
  CHRISTMAS_PASS_ANIMATIONS,
  CHRISTMAS_PASS_ITEMS,
  CHRISTMAS_PASS_PETS,
  CHRISTMAS_PASS_BONUS_COINS,
  CHRISTMAS_PASS_BANNERS,
  CHRISTMAS_PASS_AVATARS,
  getProfileBannerDef,
  isChristmasPassUnlocked,
  isChristmasPassExpired,
  getChristmasPassCountdown,
  getAccessoryDef,
  getPetAnimationDef,
  getRarityMeta } from '../catalog.js';
import { renderPetSvg,
  renderAccessoryPreviewSvg,
  renderAnimationPreviewSvg,
  renderProfileAvatarSvg,
  renderProfileSlotSvg,
  renderBannerDecorSvg } from '../petRenderer.js';
import { MAX_PROFILES,
  loadProfilesRegistry,
  getActiveProfileMeta } from '../encryptedVault.js';
import {
  escapeHtml,
  formatPassCountdown,
  SVG_LOCK,
  SVG_SNOWFLAKE,
  SVG_GIFT,
  SVG_CHECK,
} from './helpers.js';
import { renderPassCoinsCrestSvg, renderPassClaimedLandscapeSvg, renderJanuaryPassLandscapeSvg } from './passSvgs.js';

export function createPassTab(hub) {
  const renderPassStageTopRightHtml = (en, previewingAny) => {
    const { state, activePassCat, activePassSeason, passPreviewSpeciesId, passPreviewEquipped, passPreviewAnimId, passPreviewItem, getAnimTriggerLabel, getStageIdleAnimClasses, getPassGiftKey, hasPassPreview, isPassCustomPreview } = hub;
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
    const { state, activePassCat, activePassSeason, passPreviewSpeciesId, passPreviewEquipped, passPreviewAnimId, passPreviewItem, getAnimTriggerLabel, getStageIdleAnimClasses, getPassGiftKey, hasPassPreview, isPassCustomPreview } = hub;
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

  const renderPassCardActionHtml = (def, { unlocked, expired, claimed, owned, equipped, previewing, en }) => {
    const { state, activePassCat, activePassSeason, passPreviewSpeciesId, passPreviewEquipped, passPreviewAnimId, passPreviewItem, getAnimTriggerLabel, getStageIdleAnimClasses, getPassGiftKey, hasPassPreview, isPassCustomPreview } = hub;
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
    const { state, activePassCat, activePassSeason, passPreviewSpeciesId, passPreviewEquipped, passPreviewAnimId, passPreviewItem, getAnimTriggerLabel, getStageIdleAnimClasses, getPassGiftKey, hasPassPreview, isPassCustomPreview } = hub;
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



  /**
   * Pase tab (Christmas Event Pass + January Pass teaser):
   * - Season selector ("Navidad" / "Enero") unfolds in the top tab bar to the right of "Pase".
   * - Starting Jan 1 (or expired preview), "Navidad" hides cleanly and "Enero" is shown with "6 de enero".
   * - Once Christmas is claimed, hides reward cards and shows the full-bleed Santa Claus & reindeer winter landscape.
   */
  const renderPassTab = (en) => {
    const { state, activePassCat, passPreviewSpeciesId, passPreviewEquipped, passPreviewAnimId, passPreviewItem, getAnimTriggerLabel, getStageIdleAnimClasses, getPassGiftKey, hasPassPreview, isPassCustomPreview } = hub;
    let activePassSeason = hub.activePassSeason;
    const xmasHidden = isChristmasPassExpired();
    if (xmasHidden && activePassSeason === 'christmas') {
      activePassSeason = 'january';
      hub.setActivePassSeason?.('january');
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

  return {
    renderPassStageTopRightHtml,
    renderPassStageInnerHtml,
    renderPassCardActionHtml,
    renderPassAnimActionHtml,
    renderPassTab,
  };
}
