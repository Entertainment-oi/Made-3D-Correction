import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_CAMERA_2D_PREFERENCES,
  CAMERA_2D_STORAGE_KEY,
  normalizeShortcutKeyInput,
  normalizeCamera2dPreferences,
  formatCamera2dShortcutLabel,
  getReservedShortcutConflict,
  isCamera2dShortcutMatch,
  readCamera2dPreferences,
  writeCamera2dPreferences,
  updateCamera2dPreferences,
  resetCamera2dPreferences,
} from '../editor/ui/camera2dPreferences.js';
import { detectNearest2dSide } from '../editor/camera2dMode.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

test('detectNearest2dSide snaps to the dominant side of the camera relative to target', () => {
  const t = { x: 0, y: 0, z: 0 };

  assert.equal(detectNearest2dSide({ x: 1, y: 1, z: 8 }, t).id, 'front');
  assert.equal(detectNearest2dSide({ x: -1, y: 0, z: -9 }, t).id, 'back');
  assert.equal(detectNearest2dSide({ x: 10, y: 2, z: 1 }, t).id, 'right');
  assert.equal(detectNearest2dSide({ x: -7, y: 1, z: 2 }, t).id, 'left');
  assert.equal(detectNearest2dSide({ x: 1, y: 12, z: 2 }, t, null, 1.4).id, 'top');
  assert.equal(detectNearest2dSide({ x: 0, y: -6, z: 1 }, t).id, 'bottom');
});

test('camera2dPreferences persists shortcut key and 3-finger touch gesture cleanly', () => {
  const storage = createMemoryStorage();
  assert.deepEqual(readCamera2dPreferences(storage), DEFAULT_CAMERA_2D_PREFERENCES);
  assert.equal(formatCamera2dShortcutLabel(DEFAULT_CAMERA_2D_PREFERENCES), 'O');

  assert.equal(normalizeShortcutKeyInput('Shift', 'ShiftLeft'), null);
  assert.equal(normalizeShortcutKeyInput('Escape', 'Escape'), null);
  assert.deepEqual(normalizeShortcutKeyInput('v', 'KeyV'), { key: 'v', code: 'KeyV' });
  assert.deepEqual(normalizeShortcutKeyInput('F2', 'F2'), { key: 'F2', code: 'F2' });

  const saved = writeCamera2dPreferences(
    { shortcutKey: 'v', shortcutCode: 'KeyV', shortcutEnabled: true, touchGestureEnabled: false },
    storage
  );
  assert.equal(saved.shortcutKey, 'v');
  assert.equal(saved.touchGestureEnabled, false);
  assert.ok(isCamera2dShortcutMatch({ key: 'V', code: 'KeyV' }, saved));
  assert.equal(isCamera2dShortcutMatch({ key: 'v', code: 'KeyV', ctrlKey: true }, saved), false);
  assert.equal(getReservedShortcutConflict('w', 'KeyW'), 'Mover');
  assert.equal(getReservedShortcutConflict('o', 'KeyO'), '');

  const updated = updateCamera2dPreferences({ touchGestureEnabled: true }, storage);
  assert.equal(updated.shortcutKey, 'v');
  assert.equal(updated.touchGestureEnabled, true);

  const cleared = normalizeCamera2dPreferences({ shortcutKey: '', shortcutCode: '' });
  assert.equal(cleared.shortcutKey, '');
  assert.equal(formatCamera2dShortcutLabel(cleared), 'Sin tecla');

  const reset = resetCamera2dPreferences(storage);
  assert.deepEqual(reset, DEFAULT_CAMERA_2D_PREFERENCES);
  assert.equal(storage.getItem(CAMERA_2D_STORAGE_KEY), null);
});

test('settings.html and shortcuts.js wire the 3D/2D section, key binding, and 3-finger gesture', () => {
  const settingsHtml = fs.readFileSync(path.resolve('settings.html'), 'utf8');
  assert.ok(settingsHtml.includes('id="tab-3d2d"'));
  assert.ok(settingsHtml.includes('id="section-3d2d"'));
  assert.ok(settingsHtml.includes('id="btn-cam2d-key-capture"'));
  assert.ok(settingsHtml.includes('id="btn-cam2d-touch-on"'));
  assert.ok(settingsHtml.includes('id="btn-cam2d-touch-off"'));

  const shortcutsCode = fs.readFileSync(path.resolve('editor/ui/shortcuts.js'), 'utf8');
  assert.ok(shortcutsCode.includes('bindCamera2dThreeFingerGesture'));
  assert.ok(shortcutsCode.includes('isCamera2dShortcutMatch'));
  assert.ok(shortcutsCode.includes('toggleCamera2dMode'));
});
