import test from 'node:test';
import assert from 'node:assert/strict';

// pwa.js usa window/navigator/document solo dentro de funciones: un window mínimo basta para estas pruebas.
function withWindow(win, fn) {
  const prevWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const prevNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'window', { value: win, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'navigator', { value: win.navigator, configurable: true, writable: true });
  const restore = (key, desc) => {
    if (desc) Object.defineProperty(globalThis, key, desc);
    else delete globalThis[key];
  };
  return Promise.resolve(fn()).finally(() => {
    restore('window', prevWindow);
    restore('navigator', prevNavigator);
  });
}

test('APK nativo: tryLockNativeLandscape usa Made3DNative.setOrientation("landscape") cuando existe', async () => {
  const calls = [];
  const win = {
    Made3DNative: { setOrientation: (m) => calls.push(m) },
    navigator: { userAgent: 'Mozilla/5.0 (Linux; Android 14) Made3DNative/1', maxTouchPoints: 5 },
    screen: { orientation: { lock: () => { throw new Error('no debe usarse'); } } },
    localStorage: { getItem: () => null, setItem() {} },
  };
  const pwa = await import(`../editor/ui/pwa.js?t=${Date.now()}`);
  await withWindow(win, async () => {
    assert.equal(pwa.isNativeApp(), true);
    assert.equal(await pwa.tryLockNativeLandscape({ force: true, origin: 'test' }), true);
    assert.equal(pwa.tryUnlockNativeOrientation(), true);
  });
  assert.deepEqual(calls, ['landscape', 'auto']);
});

test('Sin puente nativo, isNativeApp es false y se mantiene el comportamiento web', async () => {
  const win = {
    navigator: { userAgent: 'Mozilla/5.0 (Linux; Android 14)', maxTouchPoints: 5 },
    localStorage: { getItem: () => null, setItem() {} },
  };
  const pwa = await import(`../editor/ui/pwa.js?t=${Date.now()}`);
  await withWindow(win, async () => {
    assert.equal(pwa.isNativeApp(), false);
  });
});
