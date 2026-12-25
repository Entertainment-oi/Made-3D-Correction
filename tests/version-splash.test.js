import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { VERSION } from '../made3d.module.js';
import {
  VERSION_SPLASH_SEEN_KEY,
  hasSeenVersionSplash,
  markVersionSplashSeen,
  shouldShowVersionSplash,
  buildSplashTimeline,
  computeCinematicFov,
  computeCinematicViewportLayout,
  playVersionSplash,
} from '../editor/ui/versionSplash.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
  };
}

function createMockDom() {
  const makeClassList = () => {
    const s = new Set();
    return {
      add: (...cls) => cls.forEach((c) => s.add(c)),
      remove: (...cls) => cls.forEach((c) => s.delete(c)),
      toggle: (c, force) => {
        const shouldAdd = force === undefined ? !s.has(c) : Boolean(force);
        if (shouldAdd) s.add(c);
        else s.delete(c);
        return shouldAdd;
      },
      contains: (c) => s.has(c),
    };
  };
  const makeEl = (tag) => {
    const attrs = new Map();
    const listeners = new Map();
    const el = {
      nodeType: 1,
      tagName: String(tag).toUpperCase(),
      id: '',
      className: '',
      classList: makeClassList(),
      textContent: '',
      innerHTML: '',
      children: [],
      parentElement: null,
      style: {
        _props: {},
        setProperty(k, v) { this._props[k] = String(v); },
        getPropertyValue(k) { return this._props[k] || ''; },
      },
      setAttribute(k, v) {
        attrs.set(k, String(v));
        if (k === 'id') el.id = String(v);
      },
      getAttribute(k) {
        return attrs.has(k) ? attrs.get(k) : null;
      },
      appendChild(child) {
        child.parentElement = el;
        el.children.push(child);
        return child;
      },
      append(...nodes) {
        for (const n of nodes) el.appendChild(n);
      },
      remove() {
        if (el.parentElement) {
          const i = el.parentElement.children.indexOf(el);
          if (i >= 0) el.parentElement.children.splice(i, 1);
          el.parentElement = null;
        }
      },
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, []);
        listeners.get(type).push(fn);
      },
      removeEventListener(type, fn) {
        const arr = listeners.get(type);
        if (!arr) return;
        const i = arr.indexOf(fn);
        if (i >= 0) arr.splice(i, 1);
      },
      dispatchEvent(ev) {
        for (const fn of [...(listeners.get(ev.type) || [])]) fn(ev);
      },
    };
    return el;
  };

  const head = makeEl('head');
  const body = makeEl('body');
  const html = makeEl('html');
  html.lang = 'es';
  html.dataset = { motionLevel: 'full' };
  html.append(head, body);

  const findById = (node, id) => {
    if (node.id === id) return node;
    for (const c of node.children || []) {
      const hit = findById(c, id);
      if (hit) return hit;
    }
    return null;
  };

  const doc = {
    documentElement: html,
    head,
    body,
    createElement: makeEl,
    getElementById: (id) => findById(html, id),
  };

  const winListeners = new Map();
  let now = 0;
  const win = {
    performance: { now: () => now },
    matchMedia: () => ({ matches: false }),
    addEventListener(t, fn) {
      if (!winListeners.has(t)) winListeners.set(t, []);
      winListeners.get(t).push(fn);
    },
    removeEventListener(t, fn) {
      const arr = winListeners.get(t);
      if (!arr) return;
      const i = arr.indexOf(fn);
      if (i >= 0) arr.splice(i, 1);
    },
    _advance(ms) { now += ms; },
  };

  return { doc, win };
}

test('VERSION is bumped to 0.2.6, settings.html shows v0.2.6 Beta, and projects hub exposes cinematic button', () => {
  assert.equal(VERSION, '0.2.6');

  const settingsHtml = fs.readFileSync(path.resolve('settings.html'), 'utf8');
  assert.ok(settingsHtml.includes('id="info-app-version" class="settings-badge">v0.2.6 Beta<'));
  assert.ok(settingsHtml.includes('id="info-detail-version" class="info-meta-value is-mono">v0.2.6 Beta<'));

  const indexHtml = fs.readFileSync(path.resolve('index.html'), 'utf8');
  assert.ok(indexHtml.includes('v0.2.6'));
  assert.ok(indexHtml.includes('id="btn-hub-cinematic"'));

  const projectsJs = fs.readFileSync(path.resolve('pages/projects.js'), 'utf8');
  assert.ok(projectsJs.includes("getElementById('btn-hub-cinematic')"));

  const swJs = fs.readFileSync(path.resolve('sw.js'), 'utf8');
  assert.ok(swJs.includes('./editor/ui/versionSplash.js'));
});

test('versionSplash persistence triggers automatically for 0.2.6 with extended ~31.5s theatrical timeline', () => {
  const storage = createMemoryStorage();
  assert.equal(shouldShowVersionSplash('0.2.6', storage), true);
  assert.equal(hasSeenVersionSplash('0.2.6', storage), false);

  markVersionSplashSeen('0.2.5', storage);
  assert.equal(shouldShowVersionSplash('0.2.6', storage), true);

  markVersionSplashSeen('0.2.6', storage);
  assert.equal(storage.getItem(VERSION_SPLASH_SEEN_KEY), '0.2.6');
  assert.equal(shouldShowVersionSplash('0.2.6', storage), false);

  const tl = buildSplashTimeline('0.2.6');
  assert.ok(tl.totalMs >= 62000);
  assert.deepEqual(
    tl.preludeTitles.map((t) => t.text),
    [
      'Desde el nacimiento de Made',
      'Era solo una biblioteca 3D',
      '¡Hoy es todo un editor!',
      'Un pequeño paso para nosotros',
      'Un gran salto para Made3D',
    ]
  );
  assert.ok(tl.preludeTitles.at(-1).endMs < tl.titles[0].startMs);
  assert.equal(tl.titles[0].text, 'Audacity presenta');
  assert.equal(tl.titles[1].text, 'Con total orgullo');
  assert.equal(tl.titles[2].text, 'Made3dStudio BETA 0.2.6');
  assert.ok(tl.titles[0].endMs < tl.titles[1].startMs);
  assert.ok(tl.titles[1].endMs < tl.titles[2].startMs);
  assert.ok(tl.holdStartMs < tl.zoomStartMs);
  assert.ok(tl.zoomStartMs < tl.blackoutStartMs);
  assert.ok(tl.blackoutStartMs < tl.closeStartMs);
  assert.ok(tl.closeStartMs < tl.totalMs);

  const reduced = buildSplashTimeline('0.2.6', { reducedMotion: true });
  assert.equal(reduced.reducedMotion, true);
  assert.ok(reduced.closeStartMs < tl.closeStartMs);
});

test('playVersionSplash uses crisp 2D title overlay without skip button or 0.2.5 flame and persists seen version', async () => {
  const storage = createMemoryStorage();
  const { doc, win } = createMockDom();
  let doneCalls = 0;

  const handle = playVersionSplash({
    version: '0.2.6',
    storage,
    doc,
    win,
    onDone: () => { doneCalls++; },
  });

  assert.equal(handle.skipped, false);

  const style = doc.getElementById('m3d-version-splash-styles');
  assert.ok(style);
  assert.ok(!style.textContent.includes('m3dFlameOuter'));

  const overlay = doc.getElementById('m3d-version-splash');
  assert.ok(overlay);
  assert.equal(overlay.getAttribute('data-cine-2d-text'), 'true');
  assert.ok(overlay.children.some((c) => c.className === 'm3d-cine-canvas'));
  assert.ok(overlay.children.some((c) => c.className === 'm3d-cine-fx'));
  assert.ok(overlay.children.some((c) => c.className === 'm3d-cine-titles'));
  assert.ok(overlay.children.some((c) => c.className === 'm3d-cine-blackout'));

  // No skip button rendered anywhere in the cinematic DOM
  assert.equal(doc.getElementById('m3d-version-splash-skip'), null);

  // Programmatic finish persists 0.2.6 seen flag
  handle.skip();
  assert.equal(overlay.classList.contains('is-closing'), true);
  assert.equal(hasSeenVersionSplash('0.2.6', storage), true);

  await handle.finished;
  assert.equal(doneCalls, 1);
  assert.equal(doc.getElementById('m3d-version-splash'), null);

  // Second launch skips automatically
  const second = playVersionSplash({
    version: '0.2.6',
    storage,
    doc,
    win,
  });
  assert.equal(second.skipped, true);
  assert.equal(doc.getElementById('m3d-version-splash'), null);

  // Forced replay from Projects Hub button always works
  const forced = playVersionSplash({
    version: '0.2.6',
    force: true,
    storage,
    doc,
    win,
  });
  assert.equal(forced.skipped, false);
  assert.ok(doc.getElementById('m3d-version-splash'));
  forced.skip();
  await forced.finished;
});

test('portrait cinematography adapts FOV, stage ratio, titles, and orientation class without changing landscape', async () => {
  // Landscape / square keep exact authored FOV and full viewport stage
  assert.equal(computeCinematicFov(52, 16 / 9), 52);
  assert.equal(computeCinematicFov(52, 1), 52);
  const landLayout = computeCinematicViewportLayout(1280, 720);
  assert.equal(landLayout.isPortrait, false);
  assert.equal(landLayout.stageW, 1280);
  assert.equal(landLayout.stageH, 720);
  assert.equal(landLayout.barH, 0);

  // Portrait phone gets balanced cinema stage (0.62 min aspect) and wider horizontal framing
  const phoneLayout = computeCinematicViewportLayout(390, 844);
  assert.equal(phoneLayout.isPortrait, true);
  assert.equal(phoneLayout.stageW, 390);
  assert.ok(phoneLayout.stageH < 844 && phoneLayout.stageH >= 620);
  assert.ok(phoneLayout.barH > 90);
  assert.ok(Math.abs(phoneLayout.offsetY * 2 + phoneLayout.stageH - 844) <= 1);

  const portraitFov = computeCinematicFov(52, phoneLayout.aspect);
  assert.ok(portraitFov > 75 && portraitFov <= 86);
  const finaleZoomFov = computeCinematicFov(23, phoneLayout.aspect);
  assert.ok(finaleZoomFov > 23 && finaleZoomFov < portraitFov);

  // Portrait tablet keeps full height while widening FOV moderately
  const tabletLayout = computeCinematicViewportLayout(768, 1024);
  assert.equal(tabletLayout.isPortrait, true);
  assert.equal(tabletLayout.stageH, 1024);
  const tabletFov = computeCinematicFov(52, tabletLayout.aspect);
  assert.ok(tabletFov > 60 && tabletFov < portraitFov);

  // playVersionSplash tags overlay as portrait on vertical screens and emits portrait CSS vars/rules
  const storage = createMemoryStorage();
  const { doc, win } = createMockDom();
  win.innerWidth = 390;
  win.innerHeight = 844;
  const handle = playVersionSplash({
    version: '0.2.6',
    force: true,
    storage,
    doc,
    win,
  });
  const overlay = doc.getElementById('m3d-version-splash');
  const style = doc.getElementById('m3d-version-splash-styles');
  assert.equal(overlay.classList.contains('is-portrait'), true);
  assert.equal(overlay.getAttribute('data-cine-orientation'), 'portrait');
  assert.equal(overlay.style.getPropertyValue('--m3d-cine-stage-h'), `${phoneLayout.stageH}px`);
  assert.equal(overlay.style.getPropertyValue('--m3d-cine-stage-top'), `${phoneLayout.offsetY}px`);
  assert.ok(style.textContent.includes('is-portrait'));
  assert.ok(style.textContent.includes('@media (orientation: portrait)'));
  assert.ok(style.textContent.includes('safe-area-inset-bottom'));
  handle.skip();
  await handle.finished;
});

test('projects.js ejecuta la cinematográfica antes que los modales y solo si no ha sido vista', async () => {
  const fs = await import('node:fs');
  const projectsSrc = fs.readFileSync('pages/projects.js', 'utf8');

  assert.match(projectsSrc, /function canShowInitialPrompts\(\)/);
  assert.match(projectsSrc, /if \(!canShowInitialPrompts\(\)\) return;/);
  assert.match(projectsSrc, /if \(needsVersionSplash\(APP_VERSION\)\) \{\s*void loadVersionSplashModule\(\)\.catch/);
  assert.match(projectsSrc, /if \(canShowInitialPrompts\(\)\) \{\s*runPostSplashFlow\(\);/);
  assert.match(projectsSrc, /onDone:\s*finishSplashAndContinue/);
  assert.doesNotMatch(projectsSrc, /setTimeout\(startSplash,\s*600\)/);
  assert.match(projectsSrc, /const runPostSplashFlow = \(\) => \{[\s\S]*?ensureInitialInterfaceModePrompt\(\{[\s\S]*?syncInitialPrompts\(\);/);
  assert.match(projectsSrc, /const syncInitialPrompts = \(\) => \{[\s\S]*?ensureScreenCornersPrompt\(\{[\s\S]*?ensureInitialStoragePrompt\(\{[\s\S]*?maybeShowWelcome\(\);/);
  assert.ok(projectsSrc.indexOf('playVersionSplash') > 0);
});

test('la cinematográfica aplica la estética Velvet Twilight Aurora sin alterar el flujo', async () => {
  const fs = await import('node:fs');
  const { buildCinematicSkyDomeGeometry } = await import('../editor/project/serializer/cinematicTemplate.js');
  const splashSrc = fs.readFileSync('editor/ui/versionSplash.js', 'utf8');

  // Sky dome colors should transition from dusty rose-lavender horizon to deep velvet zenith
  const skyGeo = buildCinematicSkyDomeGeometry();
  const pos = skyGeo.attributes.position.array;
  const col = skyGeo.attributes.color.array;
  let horizonR = 0, horizonB = 0, horizonCount = 0;
  let zenithR = 0, zenithB = 0, zenithCount = 0;
  for (let i = 0; i < pos.length; i += 3) {
    const len = Math.hypot(pos[i], pos[i + 1], pos[i + 2]) || 1;
    const ny = pos[i + 1] / len;
    if (ny >= -0.1 && ny <= 0.02) {
      horizonR += col[i];
      horizonB += col[i + 2];
      horizonCount++;
    } else if (ny > 0.9) {
      zenithR += col[i];
      zenithB += col[i + 2];
      zenithCount++;
    }
  }
  assert.ok(horizonCount > 0 && zenithCount > 0);
  assert.ok(horizonR / horizonCount > (zenithR / zenithCount) * 4);
  assert.ok(horizonB / horizonCount > (zenithB / zenithCount) * 3);

  // Source markers for aurora veil, bokeh sprites, shooting star, and pearl-lavender grading
  assert.match(splashSrc, /function createCinematicAuroraVeil\(/);
  assert.doesNotMatch(splashSrc, /computeVertexNormals/);
  assert.match(splashSrc, /geo\.computeNormals\(\);/);
  assert.match(splashSrc, /bokehSprites/);
  assert.match(splashSrc, /bloomTint:\s*\[0\.88,\s*0\.80,\s*1\.0\]/);
  assert.match(splashSrc, /const cycleMs = 9500;/);

  // Overlay renders luminous ornament divider and CSS rules
  const storage = createMemoryStorage();
  const { doc, win } = createMockDom();
  const handle = playVersionSplash({
    version: '0.2.6',
    force: true,
    storage,
    doc,
    win,
  });
  const overlay = doc.getElementById('m3d-version-splash');
  const style = doc.getElementById('m3d-version-splash-styles');
  const hasClass = (node, cls) =>
    node.className === cls || (node.children || []).some((child) => hasClass(child, cls));
  assert.ok(style.textContent.includes('.m3d-cine-ornament'));
  assert.ok(hasClass(overlay, 'm3d-cine-ornament'));
  handle.skip();
  await handle.finished;
});

