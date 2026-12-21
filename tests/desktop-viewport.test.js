import test from 'node:test';
import assert from 'node:assert/strict';
import { isMobilePhoneDevice, getVisibleViewportSize } from '../src/core/viewportCoords.js';

const navigator = { userAgent: 'Mozilla/5.0 (Linux; Android 14) Mobile', maxTouchPoints: 5 };
const fake = (innerWidth, innerHeight) => ({
  innerWidth, innerHeight, navigator, devicePixelRatio: 1,
  screen: { width: 397, height: 880 },
  matchMedia: () => ({ matches: false }),
});

test('un teléfono con vista de computadora usa todo el ancho', () => {
  const win = fake(1080, 2144);
  assert.equal(isMobilePhoneDevice({ window: win, navigator }), false);
  assert.equal(getVisibleViewportSize(win, null).width, 1080);
});

test('un teléfono normal sigue siendo teléfono', () => {
  assert.equal(isMobilePhoneDevice({ window: fake(397, 800), navigator }), true);
  assert.equal(isMobilePhoneDevice({ window: fake(880, 397), navigator }), true);
});
