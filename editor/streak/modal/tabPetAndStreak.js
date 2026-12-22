import {
  PET_SPECIES,
  EGG_SHOP,
  ACCESSORIES,
  ACCESSORY_CATEGORIES,
  PET_ANIMATIONS,
  PROFILE_BANNERS,
  PROFILE_AVATAR_ITEMS,
  getProfileBannerDef,
  MOOD_META,
  getPetSpecies,
  getEggDef,
  getChestDef,
  getRarityMeta,
  RARITY_ORDER } from '../catalog.js';
import { MAX_INCUBATOR_SLOTS,
  MAX_STREAK_HEARTS,
  STREAK_HEARTS_RESET_EVERY_DAYS,
  evaluateDailyStatus,
  computePetMood,
  getIncubatorSpeedupCost,
  getEquippedAnimationIdsForState,
  getActivePet,
  getNextRewardSlot,
  formatRemainingMs } from '../streakState.js';
import { renderPetSvg,
  renderEggSvg,
  renderChestSvg,
  renderAccessoryPreviewSvg,
  renderAnimationPreviewSvg,
  renderProfileAvatarSvg,
  renderBannerDecorSvg } from '../petRenderer.js';
import { areStreakNotificationsEnabled } from '../notifications.js';
import { PROFILE_COLORS,
  MAX_PROFILES,
  getProfileSlotPrice,
  loadProfilesRegistry,
  getActiveProfileMeta } from '../encryptedVault.js';
import {
  escapeHtml,
  SVG_CHEVRON_LEFT,
  SVG_CHEVRON_RIGHT,
  SVG_SHUFFLE,
  SVG_GRID,
  SVG_LOCK,
  SVG_UNLOCK,
  SVG_SNOWFLAKE,
  SVG_EDIT,
  SVG_FLAME,
  SVG_PAW,
  SVG_STAR_SM,
} from './helpers.js';

export function createPetAndStreakTabs(hub) {
  const renderWardrobeClothesGridHtml = (speciesId, en) => {
    const { state, activeWardrobePane, activeWardrobeCat, activeWardrobeAnimState, getAnimTriggerLabel, getStageIdleAnimClasses, renderAnimStateTabsHtml, renderAnimSlotsBarHtml, heartsJustRevealed } = hub;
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
    const { state, activeWardrobePane, activeWardrobeCat, activeWardrobeAnimState, getAnimTriggerLabel, getStageIdleAnimClasses, renderAnimStateTabsHtml, renderAnimSlotsBarHtml, heartsJustRevealed } = hub;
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
    const { state, activeWardrobePane, activeWardrobeCat, activeWardrobeAnimState, getAnimTriggerLabel, getStageIdleAnimClasses, renderAnimStateTabsHtml, renderAnimSlotsBarHtml, heartsJustRevealed } = hub;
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

    const heartsCount = Math.min(MAX_STREAK_HEARTS, Math.max(0, Math.floor(Number(state.streakHearts) || 0)));
    const showHeartsBadge = Boolean(state.heartsRevealed);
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
    const { state, activeWardrobePane, activeWardrobeCat, activeWardrobeAnimState, getAnimTriggerLabel, getStageIdleAnimClasses, renderAnimStateTabsHtml, renderAnimSlotsBarHtml, heartsJustRevealed } = hub;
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

  return {
    renderWardrobeClothesGridHtml,
    renderPetTab,
    renderStreakTab,
    renderEggsTab,
  };
}
