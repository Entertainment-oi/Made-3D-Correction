import {
  PROFILE_BANNERS,
  PROFILE_AVATAR_ITEMS,
  getProfileBannerDef } from '../catalog.js';
import { renderProfileAvatarSvg,
  renderBannerDecorSvg } from '../petRenderer.js';
import { VAULT_FOLDER_NAME,
  PROFILE_COLORS,
  MAX_PROFILES,
  getProfileSlotPrice,
  loadProfilesRegistry,
  createProfile,
  switchProfile,
  renameProfile,
  deleteProfile,
  isNativeVaultAvailable,
  isOutdatedNativeApk,
  isNativeVaultAccessGranted,
  requestNativeVaultAccess } from '../encryptedVault.js';
import {
  isEn,
  escapeHtml,
  SVG_LOCK,
  SVG_UNLOCK,
  SVG_SNOWFLAKE,
  SVG_CHECK,
  SVG_EDIT,
  SVG_TRASH,
  SVG_FLAME,
  SVG_PAW,
  SVG_SHIRT,
  SVG_FOLDER,
  SVG_WARN,
  SVG_STAR_SM,
} from './helpers.js';

export function openProfilesOverlay(hub) {
    const { syncModalChrome, syncTriggerButton, renderActiveTab, modal, clearShopPreview, clearShopProfilePreview, clearPassPreview, goToProfileShop } = hub;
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
              <span class="m3d-stat-chip is-coins">✦ ${hub.state.coins}</span>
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
            hub.setState(res.state);
            hub.setDisplayedCoinsValue(hub.state.coins);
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
            if (hub.activeTab === 'shop' && hub.activeShopCat === 'profile') renderActiveTab();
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
            hub.setState(res.state);
            hub.setDisplayedCoinsValue(hub.state.coins);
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
            hub.setState(res.state);
            hub.setDisplayedCoinsValue(hub.state.coins);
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
}
