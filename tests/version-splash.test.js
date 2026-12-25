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
      'Audacity la mejoró',
      'Hice cambios',
      'Hice arreglos',
      '¡Un gran cambio!',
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
