import {
  PET_SPECIES,
  CHRISTMAS_PASS_PETS,
  isChristmasPassExpired,
  getRarityMeta,
  RARITY_ORDER } from '../catalog.js';
import { computePetMood } from '../streakState.js';
import { renderPetSvg } from '../petRenderer.js';
import {
  isEn,
  escapeHtml,
  SVG_SNOWFLAKE,
} from './helpers.js';

export function openPetCatalogOverlay({ state, mode = 'owned', onSelectPet }) {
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
