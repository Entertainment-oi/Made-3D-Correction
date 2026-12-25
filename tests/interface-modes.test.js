import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  INTERFACE_MODE_STORAGE_KEY,
  INTERFACE_MODE_CHOSEN_KEY,
  VALID_INTERFACE_MODES,
  DEFAULT_INTERFACE_MODE,
  INTERFACE_MODES,
  normalizeInterfaceMode,
  getInterfaceModeLabel,
  getInterfaceModeShortLabel,
  readInterfaceModePreference,
  writeInterfaceModePreference,
  hasChosenInterfaceMode,
  markInterfaceModeChosen,
  applyInterfaceModeToDocument,
} from '../editor/ui/interfaceModePreferences.js';
import { DEFAULT_THEME_CONFIG, THEME_PRESETS } from '../editor/ui/themePreferences.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    _map: map,
  };
}

test('interfaceModePreferences normaliza los 3 modos, persiste y aplica data-interface-mode', () => {
  assert.deepEqual(VALID_INTERFACE_MODES, ['classic', 'intermediate', 'futuristic']);
  assert.equal(DEFAULT_INTERFACE_MODE, 'classic');
  assert.equal(INTERFACE_MODES.length, 3);

  assert.equal(normalizeInterfaceMode(null), 'classic');
  assert.equal(normalizeInterfaceMode('blender'), 'classic');
  assert.equal(normalizeInterfaceMode('Clásico'), 'classic');
  assert.equal(normalizeInterfaceMode('intermedio'), 'intermediate');
  assert.equal(normalizeInterfaceMode('moderno'), 'intermediate');
  assert.equal(normalizeInterfaceMode('futurista'), 'futuristic');
  assert.equal(normalizeInterfaceMode('sci-fi'), 'futuristic');
  assert.equal(normalizeInterfaceMode('desconocido'), 'classic');

  assert.equal(getInterfaceModeLabel('classic'), 'Clásico');
  assert.doesNotMatch(INTERFACE_MODES[0].label, /blender/i);
  assert.doesNotMatch(INTERFACE_MODES[0].description, /blender/i);
  assert.equal(getInterfaceModeShortLabel('intermediate'), 'Intermedio');
  assert.equal(getInterfaceModeShortLabel('futuristic'), 'Futurista');

  assert.equal(DEFAULT_THEME_CONFIG.presetId, 'blender');
  const defaultPreset = THEME_PRESETS.find((p) => p.id === 'blender');
  assert.equal(defaultPreset.name, 'Clásico');
  assert.doesNotMatch(defaultPreset.description, /blender/i);

  const storage = createMemoryStorage();
  assert.equal(readInterfaceModePreference(storage), 'classic');
  assert.equal(hasChosenInterfaceMode(storage), false);

  assert.equal(markInterfaceModeChosen('futurista', storage), 'futuristic');
  assert.equal(storage.getItem(INTERFACE_MODE_STORAGE_KEY), 'futuristic');
  assert.equal(storage.getItem(INTERFACE_MODE_CHOSEN_KEY), '1');
  assert.equal(hasChosenInterfaceMode(storage), true);
  assert.equal(readInterfaceModePreference(storage), 'futuristic');

  assert.equal(writeInterfaceModePreference('intermedio', storage), 'intermediate');
  assert.equal(readInterfaceModePreference(storage), 'intermediate');

  const mockDoc = { documentElement: { dataset: {} } };
  assert.equal(applyInterfaceModeToDocument('intermedio', mockDoc), 'intermediate');
  assert.equal(mockDoc.documentElement.dataset.interfaceMode, 'intermediate');
});

test('los 3 modos están importados en Studio, Proyectos y Configuración con selector en Settings', () => {
  const styleCss = fs.readFileSync('pages/style.css', 'utf8');
  const projectsCss = fs.readFileSync('pages/projects.css', 'utf8');
  const settingsCss = fs.readFileSync('pages/settings.css', 'utf8');
  const modesCss = fs.readFileSync('styles/interface-modes.css', 'utf8');
  const settingsHtml = fs.readFileSync('settings.html', 'utf8');

  assert.match(styleCss, /interface-modes\.css/);
  assert.match(projectsCss, /interface-modes\.css/);
  assert.match(settingsCss, /interface-modes\.css/);

  assert.match(modesCss, /html\[data-interface-mode='classic'\]/);
  assert.match(modesCss, /html\[data-interface-mode='intermediate'\]/);
  assert.match(modesCss, /html\[data-interface-mode='futuristic'\]/);

  assert.match(settingsHtml, /data-interface-mode-option="classic"/);
  assert.match(settingsHtml, /data-interface-mode-option="intermediate"/);
  assert.match(settingsHtml, /data-interface-mode-option="futuristic"/);
});

test('Studio incluye selector rápido de 3 modos y cobertura completa sobre blender-theme.css', () => {
  const studioHtml = fs.readFileSync('studio.html', 'utf8');
  const appJs = fs.readFileSync('pages/app.js', 'utf8');
  const modesCss = fs.readFileSync('styles/interface-modes.css', 'utf8');

  assert.match(studioHtml, /id="studio-ifmode-switch"/);
  assert.match(studioHtml, /data-studio-ifmode="classic"/);
  assert.match(studioHtml, /data-studio-ifmode="intermediate"/);
  assert.match(studioHtml, /data-studio-ifmode="futuristic"/);

  assert.match(appJs, /syncStudioInterfaceModeUI/);
  assert.match(appJs, /writeInterfaceModePreference/);
  assert.match(appJs, /studio-ifmode-switch/);

  assert.match(modesCss, /html\[data-interface-mode='classic'\]\[data-theme-preset\]/);
  assert.match(modesCss, /html\[data-interface-mode='intermediate'\]\[data-theme-preset\]/);
  assert.match(modesCss, /html\[data-interface-mode='futuristic'\]\[data-theme-preset\]/);

  for (const selector of [
    '.studio-modal-card',
    '.hub-modal-card',
    '.action-btn',
    '.chip-tab',
    '.pref-subnav-btn',
    '.theme-preset-card',
    '.theme-icon-card',
    '.theme-preview-box',
    '.hub-folder-bar',
    '.hub-add-tile',
    '.hub-organize-banner',
    '.hub-select-banner',
    '.sn-node',
    '.studio-ifmode-switch',
    '.is-studio-horizontal',
    '.is-mobile-landscape-90',
    "#bottom-dock[data-dock-pos='left']",
    '.sub-edit-btn',
    '.subbar-sep',
    '.dock-sep',
    '.mode-dock-skeleton',
    '.mode-subbar-popover',
    '.snap-popover',
    '.vp-context-menu',
    '.vf-res-panel',
  ]) {
    assert.ok(modesCss.includes(selector), `Falta cobertura CSS para ${selector}`);
  }
});

test('selector de bienvenida pide tema la primera vez sin mencionar Blender', () => {
  const promptSrc = fs.readFileSync('editor/ui/interfaceModePrompt.js', 'utf8');
  const projectsSrc = fs.readFileSync('pages/projects.js', 'utf8');
  const appSrc = fs.readFileSync('pages/app.js', 'utf8');
  const resetSrc = fs.readFileSync('editor/settings/resetEditor.js', 'utf8');
  const settingsHtml = fs.readFileSync('settings.html', 'utf8');
  const swSrc = fs.readFileSync('sw.js', 'utf8');

  assert.match(promptSrc, /ensureInitialInterfaceModePrompt/);
  assert.match(promptSrc, /markInterfaceModeChosen/);
  assert.doesNotMatch(promptSrc, /blender/i);
  assert.doesNotMatch(settingsHtml, /Clásico \(Blender\)/i);

  assert.match(projectsSrc, /ensureInitialInterfaceModePrompt/);
  assert.match(appSrc, /ensureInitialInterfaceModePrompt/);
  assert.match(resetSrc, /INTERFACE_MODE_CHOSEN_KEY/);
  assert.match(swSrc, /\.\/editor\/ui\/interfaceModePrompt\.js/);
});

test('compositor de texto se adapta al tema/modo y Futurista incluye auroras con respeto a movimiento reducido', () => {
  const typingSrc = fs.readFileSync('editor/ui/typingPreview.js', 'utf8');
  const modesCss = fs.readFileSync('styles/interface-modes.css', 'utf8');

  for (const token of [
    'var(--accent-border',
    'var(--panel-solid',
    'var(--text',
    'var(--accent-ink',
    'var(--accent-contrast',
    'var(--accent-soft',
    'var(--bl-input',
    'var(--radius-sm',
    'var(--radius-md',
    'var(--font',
  ]) {
    assert.ok(typingSrc.includes(token), `typingPreview.js debe usar ${token}`);
  }
  assert.doesNotMatch(typingSrc, /background:\s*#f59e0b/i);
  assert.doesNotMatch(typingSrc, /caret-color:\s*#fbbf24/i);

  assert.match(modesCss, /html\[data-interface-mode='classic'\]\[data-theme-preset\] #m3d-kb-composer/);
  assert.match(modesCss, /html\[data-interface-mode='intermediate'\]\[data-theme-preset\] #m3d-kb-composer/);
  assert.match(modesCss, /html\[data-interface-mode='futuristic'\]\[data-theme-preset\] #m3d-kb-composer/);

  assert.match(modesCss, /@keyframes m3dFuturisticAuroraDriftA/);
  assert.match(modesCss, /@keyframes m3dFuturisticAuroraDriftB/);
  assert.match(modesCss, /--ft-aurora-blue:/);
  assert.match(modesCss, /--ft-aurora-violet:/);
  assert.match(modesCss, /--ft-aurora-magenta:/);
  assert.match(modesCss, /--ft-aurora-rose:/);
  assert.match(modesCss, /@media \(prefers-color-scheme: light\)/);
  assert.match(modesCss, /--ft-bg:\s*#030207;/);
  assert.match(modesCss, /contain:\s*strict;/);
  assert.match(modesCss, /backface-visibility:\s*hidden;/);
  assert.match(modesCss, /@media \(hover: hover\) and \(pointer: fine\)[\s\S]*backdrop-filter:\s*blur\(8px\) !important;/);
  assert.match(modesCss, /@media \(pointer: coarse\)[\s\S]*backdrop-filter:\s*none !important;/);
  assert.match(modesCss, /\[data-motion-level='none'\][\s\S]*animation:\s*none !important/);
  assert.match(
    modesCss,
    /prefers-reduced-motion: reduce[\s\S]*app-boot-loader\)::before[\s\S]*animation:\s*none !important/
  );
  assert.match(modesCss, /\.m3d-aurora-canvas/);
  assert.match(modesCss, /data-aurora-live='1'/);
  assert.match(modesCss, /data:image\/svg\+xml/);
});

test('futuristicAurora modela cortinas reales con rayos verticales y se integra en Hub, Settings y sw.js', async () => {
  const { computeMainArcY, computeRayEnergy } = await import('../editor/ui/futuristicAurora.js');
  const projectsSrc = fs.readFileSync('pages/projects.js', 'utf8');
  const settingsSrc = fs.readFileSync('pages/settings.js', 'utf8');
  const swSrc = fs.readFileSync('sw.js', 'utf8');
  const studioHtml = fs.readFileSync('studio.html', 'utf8');

  // El arco principal permanece en el cielo superior-medio y oscila con el tiempo
  const y0 = computeMainArcY(0.5, 0);
  const y1 = computeMainArcY(0.5, 4);
  assert.ok(y0 > 0.2 && y0 < 0.75, `y0 fuera de rango: ${y0}`);
  assert.notEqual(y0, y1, 'El arco debe ondular con el tiempo');

  // La energía de rayos genera variaciones de pilares (oscuros y brillantes)
  const samples = Array.from({ length: 16 }, (_, i) => computeRayEnergy(i / 15, 0.5));
  const minE = Math.min(...samples);
  const maxE = Math.max(...samples);
  assert.ok(minE >= 0 && maxE <= 1.2, `energía fuera de rango: [${minE}, ${maxE}]`);
  assert.ok(maxE - minE > 0.25, 'Los rayos deben tener contraste real entre pilares');

  assert.match(projectsSrc, /initFuturisticAurora\('\.hub-shell'\)/);
  assert.match(settingsSrc, /initFuturisticAurora\('\.settings-shell'\)/);
  assert.match(swSrc, /\.\/editor\/ui\/futuristicAurora\.js/);
  assert.doesNotMatch(studioHtml, /futuristicAurora/);

  const auroraSrc = fs.readFileSync('editor/ui/futuristicAurora.js', 'utf8');
  const transitionSrc = fs.readFileSync('editor/ui/pageTransition.js', 'utf8');
  const modesCss = fs.readFileSync('styles/interface-modes.css', 'utf8');
  assert.match(auroraSrc, /createBeamSprite/);
  assert.match(auroraSrc, /quadraticCurveTo/);
  assert.match(auroraSrc, /hostObserver/);
  assert.match(transitionSrc, /initFuturisticAurora\('#app-boot-loader'\)/);
  assert.match(modesCss, /\.app-boot-loader\)\[data-aurora-live='1'\]::before/);
  assert.doesNotMatch(auroraSrc, /const nextW = isCoarse \? 160 : 240/);
});

test('botones activos del dock se reflejan al instante en todos los modos y orientaciones táctiles', () => {
  const modesCss = fs.readFileSync('styles/interface-modes.css', 'utf8');
  const dockCss = fs.readFileSync('styles/dock/gizmo-and-popovers.css', 'utf8');
  const blenderCss = fs.readFileSync('styles/blender-theme.css', 'utf8');
  const motionCss = fs.readFileSync('styles/redesign/motion.css', 'utf8');
  const viewportSrc = fs.readFileSync('editor/viewport.js', 'utf8');

  for (const mode of ['classic', 'intermediate', 'futuristic']) {
    const pattern = new RegExp(
      `html\\[data-interface-mode='${mode}'\\][^\\n]*\\.is-mobile-landscape-90\\.is-studio-horizontal:not\\(\\.is-layout-editor\\) \\.viewport-wrap:not\\(\\.is-camera-view\\) #bottom-dock\\[data-dock-pos='left'\\] > :is\\(\\.dock-btn\\.is-active, \\.dock-btn\\.active, \\.dock-btn\\[aria-pressed='true'\\]\\)`
    );
    assert.match(modesCss, pattern, `Falta especificidad activa mobile-landscape-90 en modo ${mode}`);
  }

  assert.match(dockCss, /@media \(hover: hover\) and \(pointer: fine\)[\s\S]*\.dock-btn:hover:not\(:disabled\)/);
  assert.match(blenderCss, /@media \(hover: hover\) and \(pointer: fine\)[\s\S]*\.dock-btn,/);
  assert.match(motionCss, /@media \(pointer: coarse\)[\s\S]*transition:\s*transform 90ms/);
  assert.match(viewportSrc, /btn\.setAttribute\('aria-pressed', active \? 'true' : 'false'\)/);
});
