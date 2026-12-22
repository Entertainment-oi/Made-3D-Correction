import { PET_BODY_RENDERERS, renderDefaultPetBody } from './pets/index.js';

export function renderBodyMarkup(species, mood, uid, colorPalette = null, isStatic = false) {
  const isOff = mood === 'off';
  const disableMotion = isOff || isStatic;
  const hasColor = !isOff && colorPalette && colorPalette.primary;
  const p = isOff ? '#525866' : hasColor ? colorPalette.primary : species.primary;
  const s = isOff ? '#757d8c' : hasColor ? colorPalette.secondary : species.secondary;
  const c = isOff ? '#9aa2b0' : hasColor ? colorPalette.core : species.core;
  const g1 = `${uid}_g1`;
  const g2 = `${uid}_g2`;
  const ctx = { species, mood, uid, colorPalette, isStatic, isOff, disableMotion, hasColor, p, s, c, g1, g2 };
  const renderFn = PET_BODY_RENDERERS[species.id];
  if (renderFn) return renderFn(ctx);
  return renderDefaultPetBody(ctx);
}
