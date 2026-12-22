import { HAT_RENDERERS } from './accessories/hats/index.js';
import { GLASSES_RENDERERS } from './accessories/glasses/index.js';
import { EFFECT_RENDERERS } from './accessories/effects/index.js';

export function renderAccessoryHat(hatId) {
  const fn = HAT_RENDERERS[hatId];
  return fn ? fn() : '';
}

export function renderAccessoryGlasses(glassesId, cy = 68) {
  const fn = GLASSES_RENDERERS[glassesId];
  return fn ? fn(cy) : '';
}

export function renderAccessoryEffectLayers(effectId, isStatic = false) {
  const fn = EFFECT_RENDERERS[effectId];
  return fn ? fn(isStatic) : { back: '', front: '' };
}
