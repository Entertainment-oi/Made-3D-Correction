import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  DEFAULT_SHADING_OPTIONS,
  normalizeShadingOptions,
  HDRI_PRESETS,
  MATCAP_PRESETS,
  RENDER_PASSES,
} from '../editor/ui/shadingBar.js';
import {
  Scene,
  Mesh,
  BoxGeometry,
  PlaneGeometry,
  StandardMaterial,
  DirectionalLight,
  PerspectiveCamera,
  Renderer,
} from '../made3d.module.js';

function createHeadlessRenderer() {
  const r = Object.create(Renderer.prototype);
  const drawn = [];
  let shadowCalls = 0;
  let outlineCalls = 0;
  const fakeBackend = {
    type: 'webgl2',
    isContextLost() { return false; },
    beginMainPass() {},
    drawSky() {},
    drawItem(it) { drawn.push(it); },
    endMainPass() {},
    renderShadowMap(_l, _c, m) {
      shadowCalls++;
      return { texture: { id: 'sm' }, size: 512, matrix: m };
    },
    renderOutline() { outlineCalls++; },
    _stats() { return { drawn, shadowCalls, outlineCalls }; },
  };
  r.backend = fakeBackend;
  r.domElement = { width: 640, height: 360, clientWidth: 640, clientHeight: 360 };
  r.contextLost = false;
  r._colorSpace = 'srgb';
  r.clearColor = [0, 0, 0];
  r.info = { calls: 0, triangles: 0, lines: 0, drawn: 0, culled: 0, instances: 0, shadowMapSize: 0 };
  r._frustum = { setFromMatrix() {}, intersectsSphere() { return true; } };
  r._viewProj = { multiplyMatrices() {} };
  r._pool = [];
  r._poolN = 0;
  r._opaque = [];
  r._transparent = [];
  r._casters = [];
  r._afterRender = [];
  r._outlineMeshes = [];
  r._frame = 0;
  r._t0 = 0;
  r._rt = null;
  r._globals = {
    uView: null,
    uProjection: null,
    uTime: 0,
    uCameraPos: new Float32Array(3),
    uAmbient: new Float32Array(3),
    uDirColor: new Float32Array(12),
    uDirDir: new Float32Array(12),
    uDirCount: 0,
    uPointPos: new Float32Array(12),
    uPointColor: new Float32Array(12),
    uPointDist: new Float32Array(4),
    uPointDecay: new Float32Array(4),
    uPointCount: 0,
    uSpotPos: new Float32Array(12),
    uSpotDir: new Float32Array(12),
    uSpotColor: new Float32Array(12),
    uSpotDist: new Float32Array(4),
    uSpotDecay: new Float32Array(4),
    uSpotCosOuter: new Float32Array(4),
    uSpotCosInner: new Float32Array(4),
    uSpotCount: 0,
    uFogColor: new Float32Array(3),
    uFogNear: 0,
    uFogFar: 0,
    uFogDensity: 0,
    uShadowMap: null,
    uShadowMatrix: { identity() {}, copy() {} },
    uShadowBias: 0,
    uShadowRadius: 1.25,
    uShadowStrength: 1,
    uShadowLight: -1,
    uShadowNear: 0.15,
    uShadowFar: 35,
    uEnvMap: null,
    uEnvIntensity: 1,
    uEnvHasMap: 0,
    uEnvMaxMip: 0,
    uEnvGain: 1,
    uEnvSH: new Float32Array(27),
    uShadeParams0: new Float32Array([0, 0, 0, 1]),
    uShadeParams1: new Float32Array([0, 0, 0, 0]),
    uShadeParams2: new Float32Array([0.75, 0.75, 0, 0]),
    uShadeObjColor: new Float32Array([0.72, 0.75, 0.80, 1]),
  };
  r._envShVec4 = new Float32Array(36);
  r._shadowRange = { near: 0.15, far: 35 };
  r._dummyBlackTex = { id: 'dummy' };
  r.shadowsEnabled = true;
  r.detailMapsEnabled = true;
  r._detailMapsOn = true;
  r._previewEnvs = new Map();
  r._studioEnv = null;
  r.pixelRatio = 1;
  return r;
}

test('Shading popover defaults match Blender behavior for Material Preview and Rendered', () => {
  assert.equal(DEFAULT_SHADING_OPTIONS.mpSceneLights, false);
  assert.equal(DEFAULT_SHADING_OPTIONS.mpSceneWorld, false);
  assert.equal(DEFAULT_SHADING_OPTIONS.rdSceneLights, true);
  assert.equal(DEFAULT_SHADING_OPTIONS.rdSceneWorld, true);
  assert.ok(HDRI_PRESETS.length >= 6);
  assert.equal(MATCAP_PRESETS.length, 8);
  assert.equal(RENDER_PASSES.length, 8);

  const norm = normalizeShadingOptions({
    solidLighting: 'invalid',
    solidColor: 'random',
    background: 'viewport',
    viewportBgHex: 'bad-hex',
    mpHdriPreset: 'custom',
    mpHdriRotation: 720,
    mpWorldOpacity: -2,
    mpWorldBlur: 5,
    cavityRidge: 5,
    cavityValley: -1,
    compExposure: 3,
    compContrast: 0.1,
    compSaturation: 4,
    compWarmth: -99,
    compVignette: 2,
    xray: 1,
    cavity: true,
    outline: true,
  });
  assert.equal(norm.solidLighting, 'studio');
  assert.equal(norm.solidColor, 'random');
  assert.equal(norm.background, 'viewport');
  assert.equal(norm.viewportBgHex, '#2f343f');
  assert.equal(norm.mpHdriPreset, 'custom');
  assert.equal(norm.mpHdriRotation, 360);
  assert.equal(norm.mpWorldOpacity, 0);
  assert.equal(norm.mpWorldBlur, 1);
  assert.equal(norm.cavityRidge, 2);
  assert.equal(norm.cavityValley, 0);
  assert.equal(norm.compExposure, 1.6);
  assert.equal(norm.compContrast, 0.6);
  assert.equal(norm.compSaturation, 2);
  assert.equal(norm.compWarmth, -1);
  assert.equal(norm.compVignette, 1);
  assert.equal(norm.xray, true);
  assert.equal(norm.cavity, true);
  assert.equal(norm.outline, true);
});

test('Renderer applies shadingOptions uniforms, shadows, outline, X-Ray, and HDRI world toggles', () => {
  const r = createHeadlessRenderer();
  const scene = new Scene();
  scene.backgroundMode = 'sky';
  const sun = new DirectionalLight(0xffffff, 1.5);
  sun.position.set(4, 7, 5);
  sun.castShadow = true;
  scene.add(sun);

  const floor = new Mesh(new PlaneGeometry(10, 10), new StandardMaterial({ color: 0x222222 }));
  floor.isFloor = true;
  scene.add(floor);

  const cube = new Mesh(new BoxGeometry(1, 1, 1), new StandardMaterial({ color: 0x3399ff }));
  cube.castShadow = true;
  scene.add(cube);

  const cam = new PerspectiveCamera(50, 16 / 9, 0.1, 100);
  cam.position.set(0, 2, 5);
  cam.lookAt(0, 0, 0);

  // Solid with MatCap, Random color, Theme bg, X-Ray, Shadow, Cavity, Outline
  r.shadingOptions = normalizeShadingOptions({
    solidLighting: 'matcap',
    matcapPreset: 'gold',
    solidColor: 'random',
    background: 'theme',
    xray: true,
    shadow: true,
    cavity: true,
    outline: true,
    backfaceCulling: true,
  });
  r.render(scene, cam, { skipAdapt: true, shadingMode: 'solid' });
  assert.equal(r._skyOn, false);
  assert.equal(r._globals.uShadeParams0[0], 1); // matcap
  assert.equal(r._globals.uShadeParams0[1], 2); // random
  assert.equal(r._globals.uShadeParams0[2], 2); // gold
  assert.ok(r._globals.uShadeParams0[3] < 0.6); // xray opacity
  assert.equal(r._globals.uShadeParams1[0], 1); // cavity
  assert.equal(r._activeShade.backfaceCulling, true);
  assert.equal(r.backend._stats().shadowCalls, 1);
  assert.equal(r.backend._stats().outlineCalls, 1);

  // Material Preview with Scene World OFF uses preview HDRI & rotation/blur/pass
  r.shadingOptions = normalizeShadingOptions({
    mpSceneLights: false,
    mpSceneWorld: false,
    mpHdriPreset: 'sunset',
    mpHdriRotation: 90,
    mpWorldOpacity: 0.75,
    mpWorldBlur: 0.5,
    mpRenderPass: 'normal',
  });
  r.render(scene, cam, { skipAdapt: true, shadingMode: 'material' });
  assert.equal(r._skyOn, true);
  assert.equal(r._skyPreset, 'sunset');
  assert.equal(r._globals.uDirCount, 2); // studio lights
  assert.equal(r._globals.uShadeParams1[2], 2); // normal pass
  assert.ok(Math.abs(r._globals.uShadeParams1[1] - Math.PI / 2) < 1e-4);

  // Rendered with Scene Lights ON uses scene sun & shadows
  r.shadingOptions = normalizeShadingOptions({
    rdSceneLights: true,
    rdSceneWorld: true,
    rdWorldOpacity: 1,
  });
  r.render(scene, cam, { skipAdapt: true, shadingMode: 'rendered' });
  assert.equal(r._shadowOn, true);
  assert.equal(r._globals.uDirCount, 1);

  // Expanded MatCap presets, Cavity Ridge/Valley, and Render Passes
  r.shadingOptions = normalizeShadingOptions({
    solidLighting: 'matcap',
    matcapPreset: 'obsidian',
    cavity: true,
    cavityRidge: 1.4,
    cavityValley: 0.3,
  });
  r.render(scene, cam, { skipAdapt: true, shadingMode: 'solid' });
  assert.equal(r._globals.uShadeParams0[2], 6); // obsidian
  assert.ok(Math.abs(r._globals.uShadeParams2[0] - 1.4) < 1e-4);
  assert.ok(Math.abs(r._globals.uShadeParams2[1] - 0.3) < 1e-4);

  r.shadingOptions = normalizeShadingOptions({
    solidLighting: 'matcap',
    matcapPreset: 'normal',
  });
  r.render(scene, cam, { skipAdapt: true, shadingMode: 'solid' });
  assert.equal(r._globals.uShadeParams0[2], 7); // normal

  for (const [pass, idx] of [['roughness', 5], ['metalness', 6], ['depth', 7]]) {
    r.shadingOptions = normalizeShadingOptions({ mpRenderPass: pass });
    r.render(scene, cam, { skipAdapt: true, shadingMode: 'material' });
    assert.equal(r._globals.uShadeParams1[2], idx);
  }

  // Custom uploaded HDRI works in Material Preview even with Scene World OFF
  const fakeEnv = { id: 'custom-hdri', isTexture: true };
  scene.environment = fakeEnv;
  scene.environmentIntensity = 1.6;
  r.shadingOptions = normalizeShadingOptions({
    mpSceneLights: false,
    mpSceneWorld: false,
    mpHdriPreset: 'custom',
    rdWorldBlur: 0.4,
  });
  r.render(scene, cam, { skipAdapt: true, shadingMode: 'material' });
  assert.equal(r._globals.uEnvMap, fakeEnv);
  assert.equal(r._globals.uEnvHasMap, 1);
  assert.ok(Math.abs(r._globals.uEnvIntensity - 1.6) < 1e-4);

  // Rendered mode with Scene World OFF also applies rdWorldBlur
  r.shadingOptions = normalizeShadingOptions({
    rdSceneLights: true,
    rdSceneWorld: false,
    rdHdriPreset: 'studio',
    rdWorldBlur: 0.6,
  });
  r.render(scene, cam, { skipAdapt: true, shadingMode: 'rendered' });
  assert.ok(Math.abs(r._globals.uShadeParams1[3] - 0.24) < 1e-4);
});

test('studio.html exposes the shading popover chevron button and removes duplicate Settings HDRI tab', () => {
  const html = fs.readFileSync(path.resolve('studio.html'), 'utf8');
  assert.match(html, /id="studio-subbar"/);
  assert.match(html, /id="btn-shading-popover"/);
  assert.match(html, /id="shading-popover"/);
  assert.doesNotMatch(html, /data-set-sub="hdri"/);
  assert.doesNotMatch(html, /data-set-panel="hdri"/);
});
