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

test('VERSION is bumped to 0.2.5 and settings.html displays v0.2.5 Beta without replay intro test button', () => {
  assert.equal(VERSION, '0.2.5');

  const settingsHtml = fs.readFileSync(path.resolve('settings.html'), 'utf8');
  assert.ok(settingsHtml.includes('id="info-app-version" class="settings-badge">v0.2.5 Beta<'));
  assert.ok(settingsHtml.includes('id="info-detail-version" class="info-meta-value is-mono">v0.2.5 Beta<'));
  assert.ok(!settingsHtml.includes('id="btn-info-replay-splash"'));

  const indexHtml = fs.readFileSync(path.resolve('index.html'), 'utf8');
  assert.ok(indexHtml.includes('v0.2.5'));

  const swJs = fs.readFileSync(path.resolve('sw.js'), 'utf8');
  assert.ok(swJs.includes('./editor/ui/versionSplash.js'));
});

test('versionSplash storage persistence and progressive timeline for 0.2.5', () => {
  const storage = createMemoryStorage();
  assert.equal(shouldShowVersionSplash('0.2.5', storage), true);
  assert.equal(hasSeenVersionSplash('0.2.5', storage), false);

  markVersionSplashSeen('0.2.5', storage);
  assert.equal(storage.getItem(VERSION_SPLASH_SEEN_KEY), '0.2.5');
  assert.equal(shouldShowVersionSplash('0.2.5', storage), false);
  // Future version triggers splash again automatically
  assert.equal(shouldShowVersionSplash('0.2.6', storage), true);

  const tl = buildSplashTimeline('0.2.5');
  assert.deepEqual(tl.chars, ['0', '.', '2', '.', '5']);
  assert.equal(tl.charLockTimesMs.length, 5);
  assert.ok(tl.betaInMs < tl.cascadeStartMs);
  assert.ok(tl.cascadeStartMs < tl.typeStartMs);
  for (let i = 1; i < tl.charLockTimesMs.length; i++) {
    assert.ok(tl.charLockTimesMs[i] > tl.charLockTimesMs[i - 1]);
  }
  assert.ok(tl.typeEndMs < tl.flameStartMs);
  assert.ok(tl.flameStartMs < tl.closeStartMs);
  assert.ok(tl.closeStartMs - tl.flameStartMs >= 3000);
  assert.ok(tl.closeStartMs < tl.totalMs);

  const reduced = buildSplashTimeline('0.2.5', { reducedMotion: true });
  assert.equal(reduced.reducedMotion, true);
  assert.ok(reduced.closeStartMs < tl.closeStartMs);
});

test('playVersionSplash renders BETA, 0.2.5 slots, animated flame, top-left skip button, and saves seen version', async () => {
  const storage = createMemoryStorage();
  const { doc, win } = createMockDom();
  let doneCalls = 0;

  const handle = playVersionSplash({
    version: '0.2.5',
    storage,
    doc,
    win,
    onDone: () => { doneCalls++; },
  });

  assert.equal(handle.skipped, false);

  const style = doc.getElementById('m3d-version-splash-styles');
  assert.ok(style);
  assert.ok(style.textContent.includes('top: calc(max(var(--safe-bar-top, 0px), var(--safe-top, 0px)) + 16px);'));
  assert.ok(style.textContent.includes('left: calc(var(--safe-left, 0px) + 16px);'));
  assert.ok(style.textContent.includes('@keyframes m3dFlameOuter'));

  const overlay = doc.getElementById('m3d-version-splash');
  assert.ok(overlay);
  assert.ok(overlay.children.some((c) => c.className === 'm3d-vs-burst-canvas'));
  assert.ok(overlay.children.some((c) => c.className === 'm3d-vs-shockwave is-secondary'));

  const skipBtn = doc.getElementById('m3d-version-splash-skip');
  assert.ok(skipBtn);
  assert.equal(skipBtn.textContent, 'Saltar');

  const stage = overlay.children.find((c) => c.className === 'm3d-vs-stage');
  assert.ok(stage);
  const flame = stage.children.find((c) => c.className === 'm3d-vs-flame-wrap');
  assert.ok(flame && flame.innerHTML.includes('m3d-vs-flame-svg'));
  assert.ok(flame.children.some((c) => c.className === 'm3d-vs-flame-canvas'));

  const lockup = stage.children.find((c) => c.className === 'm3d-vs-lockup');
  assert.equal(lockup.children[0].textContent, 'BETA');
  assert.equal(lockup.children[1].className, 'm3d-vs-divider');
  assert.equal(lockup.children[2].children.length, 6); // 5 chars + cursor

  // Clicking top-left Skip closes overlay, marks version seen, and calls onDone
  skipBtn.dispatchEvent({ type: 'click' });
  assert.equal(overlay.classList.contains('is-closing'), true);
  assert.equal(hasSeenVersionSplash('0.2.5', storage), true);

  await handle.finished;
  assert.equal(doneCalls, 1);
  assert.equal(doc.getElementById('m3d-version-splash'), null);

  // Second launch skips automatically
  const second = playVersionSplash({
    version: '0.2.5',
    storage,
    doc,
    win,
  });
  assert.equal(second.skipped, true);
  assert.equal(doc.getElementById('m3d-version-splash'), null);

  // Force replay still works from Settings
  const forced = playVersionSplash({
    version: '0.2.5',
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
