import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function readRoot(relPath) {
  return fs.readFileSync(path.join(ROOT_DIR, relPath), 'utf8');
}

test('computeSnappedSplitRatio snaps cleanly to exact 0.50 and allows wide up/down travel', async () => {
  const {
    SPLIT_MIN,
    SPLIT_MAX,
    SPLIT_CENTER,
    isSplitRatioCentered,
    computeSnappedSplitRatio,
  } = await import('../editor/ui/rightDock.js');

  assert.equal(SPLIT_CENTER, 0.5);
  assert.ok(SPLIT_MIN <= 0.15, 'should allow dragging high up');
  assert.ok(SPLIT_MAX >= 0.85, 'should allow dragging far down');

  // Short phone-landscape dock (~280px panes height): ±14px band = ±0.05
  const nearLowLandscape = computeSnappedSplitRatio(0.46, 280);
  assert.equal(nearLowLandscape.ratio, 0.5);
  assert.equal(nearLowLandscape.snappedCenter, true);

  const nearHighLandscape = computeSnappedSplitRatio(0.54, 280);
  assert.equal(nearHighLandscape.ratio, 0.5);
  assert.equal(nearHighLandscape.snappedCenter, true);

  // Past the snap band: free smooth movement above and below
  const above = computeSnappedSplitRatio(0.28, 280);
  assert.equal(above.ratio, 0.28);
  assert.equal(above.snappedCenter, false);

  const below = computeSnappedSplitRatio(0.76, 280);
  assert.equal(below.ratio, 0.76);
  assert.equal(below.snappedCenter, false);

  // Clamping at extremes
  const clampedLow = computeSnappedSplitRatio(0.02, 280);
  assert.equal(clampedLow.ratio, SPLIT_MIN);
  assert.equal(clampedLow.snappedCenter, false);

  const clampedHigh = computeSnappedSplitRatio(0.99, 280);
  assert.equal(clampedHigh.ratio, SPLIT_MAX);
  assert.equal(clampedHigh.snappedCenter, false);

  // Desktop tall dock (~680px panes height): uses min 3.5% band
  const desktopSnap = computeSnappedSplitRatio(0.475, 680);
  assert.equal(desktopSnap.ratio, 0.5);
  assert.equal(desktopSnap.snappedCenter, true);

  const desktopFree = computeSnappedSplitRatio(0.44, 680);
  assert.equal(desktopFree.ratio, 0.44);
  assert.equal(desktopFree.snappedCenter, false);

  // Center check helper
  assert.equal(isSplitRatioCentered(0.5), true);
  assert.equal(isSplitRatioCentered(0.502), true);
  assert.equal(isSplitRatioCentered(0.38), false);
});

test('CSS supports pixel-exact 50/50 split and compact phone-landscape split layout', () => {
  const dockCss = readRoot('styles/redesign/dock-and-workspace.css');
  const mobileCss = readRoot('styles/redesign/timeline-and-mobile.css');

  // Exact pixel-compensated split basis & visual snap state
  assert.match(dockCss, /calc\(var\(--right-dock-split,\s*38%\)\s*-\s*var\(--right-dock-splitter-half,\s*4\.5px\)\)/);
  assert.match(dockCss, /\.right-dock-splitter\.is-snapped-center/);

  // Both native phone landscape AND CSS 90° rotated landscape covered
  assert.match(mobileCss, /@media\s*\(max-height:\s*540px\)\s*and\s*\(orientation:\s*landscape\)/);
  assert.match(mobileCss, /html\.is-mobile-landscape-90:not\(\.is-layout-editor\)\s+#studio-right-dock\s+#right-dock-panes\[data-dock-view="split"\]/);

  // Subtabs stay single-row scrollable so they don't eat vertical space
  assert.match(mobileCss, /#object-subtabs\s*\{[\s\S]*?flex-wrap:\s*nowrap;[\s\S]*?overflow-x:\s*auto;/);

  // Narrow-dock container query prevents overlap when resized down
  assert.match(mobileCss, /@container\s*\(max-width:\s*215px\)/);

  // Both panes allow tight dragging down to 44px on short landscape screens
  assert.match(mobileCss, /\.right-dock-top\s*\{\s*min-height:\s*44px;\s*max-height:\s*calc\(100%\s*-\s*54px\);/);
  assert.match(mobileCss, /\.right-dock-bottom\s*\{\s*min-height:\s*44px;[\s\S]*?container-type:\s*inline-size;/);
});

test('computeSnappedDockWidth snaps uniquely to initial open width (DEFAULT_WIDTH)', async () => {
  const { computeSnappedDockWidth } = await import('../editor/ui/rightDock.js');

  // Initial open width 274px subtle detent (±14px)
  const nearLow = computeSnappedDockWidth(262, { min: 240, max: 530, defaultWidth: 274 });
  assert.equal(nearLow.width, 274);
  assert.equal(nearLow.snappedKind, 'default');

  const nearHigh = computeSnappedDockWidth(286, { min: 240, max: 530, defaultWidth: 274 });
  assert.equal(nearHigh.width, 274);
  assert.equal(nearHigh.snappedKind, 'default');

  // Free drag past the detent (no surprise mid-screen lock)
  const free = computeSnappedDockWidth(422, { min: 240, max: 530, defaultWidth: 274 });
  assert.equal(free.width, 422);
  assert.equal(free.snappedKind, '');

  // Respects bounds cleanly
  const clampedLow = computeSnappedDockWidth(180, { min: 240, max: 530, defaultWidth: 274 });
  assert.equal(clampedLow.width, 240);
  const clampedHigh = computeSnappedDockWidth(620, { min: 240, max: 530, defaultWidth: 274 });
  assert.equal(clampedHigh.width, 530);

  // All 6 vertical dock rail sections wired cleanly
  const floatingJs = readRoot('editor/ui/floatingUI.js');
  for (const key of ['object', 'view', 'sun', 'world', 'camera', 'perf']) {
    assert.match(floatingJs, new RegExp(`\\['${key}',`));
  }
  assert.match(floatingJs, /'dir-enabled'/);
  assert.match(floatingJs, /'bg-mode'/);
  assert.match(floatingJs, /'camera-type'/);
  assert.match(floatingJs, /'render-quality'/);
  assert.match(floatingJs, /'render-backend'/);

  const mobileCss = readRoot('styles/redesign/timeline-and-mobile.css');
  assert.match(mobileCss, /\.studio-right-dock\.is-snapped-width/);
  assert.match(mobileCss, /\.studio-right-dock\.is-close-ready/);
});
