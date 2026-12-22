import {
  getPetSpecies,
  getEggDef,
  getAccessoryDef,
  getRarityMeta,
} from './catalog.js';
import { nextId, renderFaceMarkup, renderRarityAura } from './pet/helpers.js';
import { renderBodyMarkup } from './pet/bodies.js';
import {
  renderAccessoryHat,
  renderAccessoryGlasses,
  renderAccessoryEffectLayers,
} from './pet/accessories.js';

export { renderAnimationPreviewSvg, renderChestSvg } from './pet/previews.js';
export { renderProfileSlotSvg, renderProfileAvatarSvg, renderBannerDecorSvg } from './pet/profiles.js';

export function renderPetSvg(speciesOrId, options = {}) {
  const species = typeof speciesOrId === 'string' ? getPetSpecies(speciesOrId) : speciesOrId || getPetSpecies('llamita');
  const mood = options.mood || 'normal';
  const equipped = options.equipped || {};
  const size = Number(options.size) || 96;
  const uid = nextId('pet');
  const colorDef = equipped.color ? getAccessoryDef(equipped.color) : null;
  const colorPalette = colorDef?.palette || null;
  const isStatic = Boolean(options.static);

  const { defs, body, faceY, overlay = '' } = renderBodyMarkup(species, mood, uid, colorPalette, isStatic);
  const face = renderFaceMarkup(mood, 60, faceY, species.id === 'made3d_icon');
  const hat = equipped.hat ? renderAccessoryHat(equipped.hat) : '';
  const glasses = equipped.glasses ? renderAccessoryGlasses(equipped.glasses, faceY) : '';
  const effectLayers = equipped.effect ? renderAccessoryEffectLayers(equipped.effect, isStatic) : { back: '', front: '' };
  const rar = getRarityMeta(species.rarity);
  const aura = options.hideAura ? '' : renderRarityAura(rar.id, mood);

  const inlineFilter = mood === 'off' ? 'filter:grayscale(0.78) brightness(0.78);' : '';

  return `
    <svg
      class="m3d-pet-svg is-mood-${mood} is-rarity-${rar.id} is-species-${species.id}${isStatic ? ' is-static' : ''}"
      viewBox="-10 -10 140 140"
      width="${size}"
      height="${size}"
      role="img"
      aria-label="${species.name}"
      xmlns="http://www.w3.org/2000/svg"
      ${inlineFilter ? `style="${inlineFilter}"` : ''}
    >
      <defs>${defs}</defs>
      <ellipse class="pet-shadow" cx="60" cy="108" rx="26" ry="5.5" fill="rgba(0,0,0,0.34)" />
      ${aura}
      ${effectLayers.back}
      <g class="pet-actor">
        ${body}
        ${face}
        ${overlay}
        ${glasses}
        ${hat}
      </g>
      ${effectLayers.front}
    </svg>
  `;
}

export function renderEggSvg(eggId, { progress = 0, size = 76, ready = false } = {}) {
  const egg = getEggDef(eggId) || getEggDef('egg_ember');
  const uid = nextId('egg');
  const p = Math.max(0, Math.min(1, Number(progress) || 0));

  const crackMarkup =
    p >= 0.45
      ? `<path d="M44 58 L54 66 L48 76 L62 84" fill="none" stroke="${egg.secondary}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" opacity="${p >= 0.75 ? '0.95' : '0.65'}" />`
      : '';
  const crack2 =
    p >= 0.8 || ready
      ? `<path d="M76 52 L66 64 L74 74" fill="none" stroke="#fffef2" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" />`
      : '';

  return `
    <svg
      class="m3d-egg-svg ${ready ? 'is-ready' : p > 0 ? 'is-incubating' : ''}"
      viewBox="0 0 120 120"
      width="${size}"
      height="${size}"
      aria-hidden="true"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <radialGradient id="${uid}_bg" cx="38%" cy="32%" r="68%">
          <stop offset="0%" stop-color="${egg.secondary}" />
          <stop offset="58%" stop-color="${egg.primary}" />
          <stop offset="100%" stop-color="${egg.shell}" />
        </radialGradient>
      </defs>
      <ellipse cx="60" cy="108" rx="26" ry="6" fill="rgba(0,0,0,0.34)" />
      <g class="egg-actor">
        <path d="M60 16 C82 16 96 50 96 76 C96 96 80 106 60 106 C40 106 24 96 24 76 C24 50 38 16 60 16 Z" fill="url(#${uid}_bg)" stroke="rgba(255,255,255,0.22)" stroke-width="2" />
        <ellipse cx="44" cy="48" rx="7" ry="12" transform="rotate(18 44 48)" fill="#fff" opacity="0.28" />
        <circle cx="72" cy="70" r="8" fill="${egg.secondary}" opacity="0.45" />
        <circle cx="48" cy="84" r="6" fill="${egg.secondary}" opacity="0.35" />
        ${crackMarkup}
        ${crack2}
      </g>
    </svg>
  `;
}

export function renderAccessoryPreviewSvg(accId, size = 44, options = {}) {
  const def = getAccessoryDef(accId);
  if (!def) return '';
  const targetSpecies = options.speciesId || 'llamita';
  if (def.category === 'color') {
    const equipped = { ...(options.equipped || {}), color: def.id };
    return `<div class="acc-color-swatch" style="width:${size}px;height:${size}px;">${renderPetSvg(targetSpecies, { size, mood: 'happy', equipped, hideAura: true, static: true })}</div>`;
  }
  const inner =
    def.category === 'hat'
      ? renderAccessoryHat(def.id)
      : def.category === 'glasses'
        ? renderAccessoryGlasses(def.id, 62)
        : def.category === 'effect'
          ? (() => {
              const eff = renderAccessoryEffectLayers(def.id, true);
              return `${eff.back}${eff.front}`;
            })()
          : '';
  return `
    <svg viewBox="-8 -8 136 136" width="${size}" height="${size}" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" style="overflow:visible;">
      ${inner || renderPetSvg(targetSpecies, { size, equipped: { [def.category]: def.id }, hideAura: true, static: true })}
    </svg>
  `;
}
