import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_THEME_CONFIG,
  DEFAULT_APP_ICON_CONFIG,
  HUB_GRADIENT_STORAGE_KEY,
  THEME_PRESETS,
  normalizeHexColor,
  normalizeThemeConfig,
  normalizeAppIconConfig,
  buildThemeCssVars,
  resolveAppIconPalette,
  buildAppIconSvg,
  applyAppIconToDocument,
  applyThemeToDocument,
} from '../editor/ui/themePreferences.js';
import { readCssWithImports, readModuleBundle } from './helpers/readSource.js';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function extractHeadBootScript(htmlFileName) {
  const html = fs.readFileSync(path.join(ROOT_DIR, htmlFileName), 'utf8');
  const match = html.match(/<head>[\s\S]*?<script>([\s\S]*?)<\/script>/);
  assert.ok(match, `Expected inline boot script in <head> of ${htmlFileName}`);
  return match[1];
}

function runHeadBootScript(scriptCode, savedThemeConfig) {
  const props = {};
  const classes = new Set();
  const dataset = {};
  const fakeDoc = {
    documentElement: {
      dataset,
      classList: {
        add: (c) => classes.add(c),
        remove: (c) => classes.delete(c),
        contains: (c) => classes.has(c),
      },
      style: {
        setProperty: (k, v) => {
          props[k] = v;
        },
      },
    },
  };
  const storageMap = new Map();
  if (savedThemeConfig !== null) {
    storageMap.set('made3d_theme_config_v1', JSON.stringify(savedThemeConfig));
  }
  const context = {
    document: fakeDoc,
    navigator: { userAgent: 'Mozilla/5.0 (X11; Linux x86_64)', maxTouchPoints: 0 },
    window: {
      innerWidth: 1280,
      innerHeight: 800,
      location: { search: '' },
      matchMedia: () => ({ matches: false }),
    },
    localStorage: {
      getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
      setItem: (k, v) => storageMap.set(k, String(v)),
      removeItem: (k) => storageMap.delete(k),
    },
  };
  vm.runInNewContext(scriptCode, context);
  return { props, dataset, classes };
}

test('normalizeHexColor validates and normalizes 3/6 digit hex colors', () => {
  assert.equal(normalizeHexColor('#ABC'), '#aabbcc');
  assert.equal(normalizeHexColor('38bdf8'), '#38bdf8');
  assert.equal(normalizeHexColor('invalid', '#f59e0b'), '#f59e0b');
});

test('normalizeThemeConfig falls back cleanly on invalid or removed preset inputs', () => {
  assert.deepEqual(normalizeThemeConfig(null), DEFAULT_THEME_CONFIG);
  assert.deepEqual(normalizeThemeConfig({ presetId: 'unknown' }), DEFAULT_THEME_CONFIG);
  assert.deepEqual(normalizeThemeConfig({ presetId: 'ocean', customHex: '#123456' }), DEFAULT_THEME_CONFIG);
  assert.deepEqual(normalizeThemeConfig({ presetId: 'violet', customHex: '#a78bfa' }), DEFAULT_THEME_CONFIG);
  assert.deepEqual(
    normalizeThemeConfig({ presetId: 'custom', customHex: '#4f46e5' }),
    { presetId: 'custom', customHex: '#4f46e5' }
  );
});

test('buildThemeCssVars produces preset variables for all built-in themes', () => {
  for (const preset of THEME_PRESETS) {
    const built = buildThemeCssVars({ presetId: preset.id });
    assert.equal(built.presetId, preset.id);
    assert.equal(built.accentHex, preset.accent);
    assert.equal(built.vars['--accent'], preset.accent);
    assert.equal(built.vars['--accent-strong'], preset.accentStrong);
    assert.equal(built.vars['--bg'], preset.bg);
    assert.ok(built.vars['--accent-soft'].startsWith('rgba('));
  }
});

test('buildThemeCssVars derives harmonious surface and accent tokens for custom hex color', () => {
  const built = buildThemeCssVars({ presetId: 'custom', customHex: '#22d3ee' });
  assert.equal(built.presetId, 'custom');
  assert.equal(built.accentHex, '#22d3ee');
  assert.equal(built.vars['--accent'], '#22d3ee');
  assert.match(built.vars['--accent-strong'], /^#[0-9a-f]{6}$/);
  assert.match(built.vars['--bg'], /^#[0-9a-f]{6}$/);
  assert.match(built.vars['--panel-solid'], /^#[0-9a-f]{6}$/);
  assert.equal(built.vars['--accent-soft'], 'rgba(34, 211, 238, 0.16)');
});

test('applyThemeToDocument writes CSS variables to documentElement.style', () => {
  const props = new Map();
  const fakeDoc = {
    documentElement: {
      dataset: {},
      style: {
        setProperty: (k, v) => props.set(k, v),
      },
    },
  };

  const res = applyThemeToDocument({ presetId: 'custom', customHex: '#a78bfa' }, fakeDoc);
  assert.equal(res.presetId, 'custom');
  assert.equal(fakeDoc.documentElement.dataset.themePreset, 'custom');
  assert.equal(props.get('--accent'), '#a78bfa');
  assert.match(props.get('--accent-strong'), /^#[0-9a-f]{6}$/);
});

test('inline <head> theme bootstrap in index.html, studio.html, and settings.html matches buildThemeCssVars', () => {
  const configs = [
    ...THEME_PRESETS.map((p) => ({ presetId: p.id })),
    { presetId: 'custom', customHex: '#2de' },
    { presetId: 'custom', customHex: '#4f46e5' },
    { presetId: 'custom', customHex: '#fde047' },
  ];

  for (const htmlFile of ['index.html', 'studio.html', 'settings.html']) {
    const scriptCode = extractHeadBootScript(htmlFile);
    for (const cfg of configs) {
      const expected = buildThemeCssVars(cfg);
      const actual = runHeadBootScript(scriptCode, cfg);
      assert.equal(
        actual.dataset.themePreset,
        expected.presetId,
        `${htmlFile} dataset.themePreset mismatch for ${JSON.stringify(cfg)}`
      );
      assert.deepEqual(
        actual.props,
        expected.vars,
        `${htmlFile} CSS vars mismatch for ${JSON.stringify(cfg)}`
      );
    }
  }
});

test('boot loader styles use theme variables instead of hardcoded amber or dark background', () => {
  const files = ['pages/projects.css', 'pages/settings.css', 'styles/mobile-landscape.css'];
  for (const relPath of files) {
    const css = readCssWithImports(path.join(ROOT_DIR, relPath));
    const blockMatch = css.match(/\.app-boot-loader\s*\{([^}]*)\}/);
    assert.ok(blockMatch, `Missing .app-boot-loader rule in ${relPath}`);
    const block = blockMatch[1];
    assert.match(block, /var\(--accent-soft\)/, `${relPath} .app-boot-loader should use var(--accent-soft)`);
    assert.match(block, /var\(--bg\)/, `${relPath} .app-boot-loader should use var(--bg)`);
    assert.ok(!block.includes('#0d0e12'), `${relPath} .app-boot-loader must not hardcode #0d0e12`);
    assert.ok(!block.includes('rgba(245, 158, 11,'), `${relPath} .app-boot-loader must not hardcode amber rgba`);
  }
});

test('stylesheets do not hardcode amber tint or #fde68a outside :root token defaults', () => {
  const cssFiles = [
    'styles/base.css',
    'styles/dock-and-popovers.css',
    'styles/tools-bars.css',
    'styles/animation-and-modals.css',
    'styles/mobile-landscape.css',
    'styles/web-controls.css',
    'styles/layout-editor.css',
    'pages/projects.css',
    'pages/settings.css',
  ];
  for (const relPath of cssFiles) {
    const css = fs.readFileSync(path.join(ROOT_DIR, relPath), 'utf8');
    const withoutRoot = css.replace(/:root\s*\{[^}]*\}/g, '');
    assert.ok(
      !withoutRoot.includes('#fde68a'),
      `${relPath} should use var(--accent-ink) instead of #fde68a outside :root`
    );
    assert.ok(
      !/rgba\(\s*245\s*,\s*158\s*,\s*11\s*,/.test(withoutRoot),
      `${relPath} should use theme accent tokens instead of rgba(245, 158, 11, ...) outside :root`
    );
  }
});

test('app icon adapts SVG 4 to active theme or blender preset and updates icon/logo DOM nodes', () => {
  assert.deepEqual(normalizeAppIconConfig(null), DEFAULT_APP_ICON_CONFIG);
  assert.deepEqual(
    normalizeAppIconConfig({ mode: 'preset', presetId: 'blender' }),
    { mode: 'preset', presetId: 'blender' }
  );
  assert.deepEqual(
    normalizeAppIconConfig({ mode: 'preset', presetId: 'invalid' }),
    DEFAULT_APP_ICON_CONFIG
  );
  assert.deepEqual(
    normalizeAppIconConfig({ mode: 'preset', presetId: 'ocean' }),
    DEFAULT_APP_ICON_CONFIG
  );

  const customTheme = buildThemeCssVars({ presetId: 'custom', customHex: '#22d3ee' });
  const autoPalette = resolveAppIconPalette(customTheme, { mode: 'theme' });
  assert.equal(autoPalette.mode, 'theme');
  assert.equal(autoPalette.accent, '#22d3ee');
  assert.equal(autoPalette.bg, customTheme.vars['--bg']);

  const presetPalette = resolveAppIconPalette(customTheme, { mode: 'preset', presetId: 'blender' });
  assert.equal(presetPalette.mode, 'preset');
  assert.equal(presetPalette.presetId, 'blender');
  assert.equal(presetPalette.accent, '#4772b3');

  const themePalette = {
    bg: customTheme.vars['--bg'],
    ink: customTheme.vars['--accent-ink'],
    accent: customTheme.vars['--accent'],
    accentStrong: customTheme.vars['--accent-strong'],
  };
  const svg = buildAppIconSvg(presetPalette, { themePalette });
  assert.ok(svg.includes('points="32,7 53.65,19.5 53.65,44.5 32,57 10.35,44.5 10.35,19.5"'));
  assert.ok(svg.includes('points="21.61,26 32,32 32,44 21.61,38"'));
  assert.ok(svg.includes('stop-color="#22d3ee"')); // outer hexagon = active theme
  assert.ok(svg.includes('stop-color="#4772b3"')); // inner cube = selected icon color
  assert.ok(svg.includes(`fill="${customTheme.vars['--bg']}"`));

  const iconLink = { href: './public/icon.svg', setAttribute: (k, v) => { if (k === 'href') iconLink.href = v; } };
  const logoImg = { src: './public/icon.svg', setAttribute: (k, v) => { if (k === 'src') logoImg.src = v; } };
  const themeMeta = { content: '#0d0e12', setAttribute: (k, v) => { if (k === 'content') themeMeta.content = v; } };
  const fakeDoc = {
    documentElement: { dataset: {} },
    querySelectorAll: (sel) => {
      if (sel === 'link[rel="icon"]') return [iconLink];
      if (sel.includes('hub-logo')) return [logoImg];
      return [];
    },
    querySelector: (sel) => (sel === 'meta[name="theme-color"]' ? themeMeta : null),
  };

  const applied = applyAppIconToDocument(customTheme, { mode: 'preset', presetId: 'blender' }, fakeDoc);
  assert.equal(fakeDoc.documentElement.dataset.appIconMode, 'preset');
  assert.equal(fakeDoc.documentElement.dataset.appIconPreset, 'blender');
  assert.ok(iconLink.href.startsWith('data:image/svg+xml;charset=utf-8,'));
  const decodedHref = decodeURIComponent(iconLink.href);
  assert.ok(decodedHref.includes('#22d3ee'));
  assert.ok(decodedHref.includes('#4772b3'));
  assert.equal(logoImg.src, applied.dataUri);
  assert.equal(themeMeta.content, customTheme.vars['--bg']);
});

test('THEME_PRESETS keeps only the base blender preset and configures default UI fonts', () => {
  assert.deepEqual(THEME_PRESETS.map((p) => p.id), ['blender']);
  const blender = buildThemeCssVars({ presetId: 'blender' });
  assert.equal(blender.presetId, 'blender');
  assert.match(blender.vars['--font'], /Plus Jakarta Sans/);
  assert.match(blender.vars['--font-display'], /Plus Jakarta Sans/);
});

test('applying blender or custom clears legacy glassmorphism hub gradient overrides', () => {
  assert.equal(THEME_PRESETS.some((p) => p.id === 'sueno-cyber'), false);
  assert.equal(THEME_PRESETS.some((p) => p.id === 'glassmorphism'), false);
  assert.equal(normalizeThemeConfig({ presetId: 'sueno-cyber' }).presetId, 'blender');
  assert.equal(normalizeThemeConfig({ presetId: 'glassmorphism' }).presetId, 'blender');

  const props = new Map([['--hub-bg-gradient', 'linear-gradient(135deg, #2b4570, #58427a)']]);
  const fakeDoc = {
    documentElement: {
      dataset: { hubGradient: 'on' },
      style: {
        setProperty: (k, v) => props.set(k, v),
        removeProperty: (k) => props.delete(k),
        getPropertyValue: (k) => props.get(k) || '',
      },
    },
    querySelectorAll: () => [],
    querySelector: () => null,
  };

  const prevLocalStorage = globalThis.localStorage;
  const store = new Map([
    [
      HUB_GRADIENT_STORAGE_KEY,
      JSON.stringify({
        enabled: true,
        presetId: 'glassmorphism',
        colors: ['#2b4570', '#3f477d', '#58427a'],
      }),
    ],
  ]);
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };

  try {
    for (const nextCfg of [
      { presetId: 'blender' },
      { presetId: 'custom', customHex: '#22c55e' },
    ]) {
      applyThemeToDocument(nextCfg, fakeDoc);
      assert.equal(fakeDoc.documentElement.dataset.themePreset, nextCfg.presetId);
      assert.equal(fakeDoc.documentElement.dataset.hubGradient, undefined);
      assert.equal(props.has('--hub-bg-gradient'), false);
      assert.equal(props.get('--bg'), buildThemeCssVars(nextCfg).vars['--bg']);
    }
  } finally {
    if (prevLocalStorage === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prevLocalStorage;
  }

  const projectsCss = readCssWithImports(path.join(ROOT_DIR, 'pages/projects.css'));
  const hubShellMatch = projectsCss.match(/^\.hub-shell\s*\{([^}]*--hub-bg-gradient[^}]*)\}/m);
  assert.ok(hubShellMatch, 'Missing .hub-shell background rule in pages/projects.css');
  assert.match(hubShellMatch[1], /var\(--accent-soft\)/);
  assert.ok(!hubShellMatch[1].includes('rgba(22, 78, 99'), '.hub-shell fallback must not hardcode old mesh');
});
