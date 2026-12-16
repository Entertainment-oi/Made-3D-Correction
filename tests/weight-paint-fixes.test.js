import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  StandardMaterial,
  Renderer,
  Vec3,
} from '../made3d.module.js';
import { Rigger, SkinnedMesh } from '../src/modules/rigging.js';
import { buildSource } from '../src/shaders/GLSL/prelude.js';
import { preprocessWgsl } from '../src/shaders/WGSL/prelude.js';
import { GL2Backend } from '../src/render/WebGL2/GL2Backend.js';

test('StandardMaterial con isWeightHeatmap activa USE_WEIGHT_HEATMAP, clave única y compilación GLSL/WGSL sin apagar el heatmap', () => {
  const normalMat = new StandardMaterial({ color: 0xffffff, vertexColors: true });
  const hmMat = new StandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    shininess: 0,
    fog: false,
    receiveShadow: false,
    side: 'double',
    isWeightHeatmap: true,
  });

  const defs = hmMat.getDefines();
  assert.equal(defs.USE_WEIGHT_HEATMAP, 1);
  assert.equal(defs.USE_COLOR, 1);
  assert.notEqual(hmMat.programKey, normalMat.programKey);
  assert.ok(hmMat.programKey.includes(':whm'));

  const cloned = hmMat.clone();
  assert.equal(cloned.isWeightHeatmap, true);
  assert.equal(cloned.side, 'double');
  assert.equal(cloned.getDefines().USE_WEIGHT_HEATMAP, 1);

  const glsl = buildSource('fragment', hmMat.fragmentShader, defs, false, true);
  assert.ok(glsl.includes('float hmKey'));
  assert.ok(glsl.includes('vColor.rgb'));

  const wgsl = preprocessWgsl(hmMat.wgslShader, defs);
  assert.ok(wgsl.includes('let hmKey'));
  assert.ok(wgsl.includes('in.vColor.rgb'));
});

test('Renderer y GL2Backend no reemplazan isWeightHeatmap en modos wireframe/solid ni aplican niebla/sombras/neutralLighting', () => {
  const skinnedMesh = Rigger.createSampleRig();
  const rigger = new Rigger();
  const ctx = Rigger.collectContext(skinnedMesh, skinnedMesh);
  assert.equal(rigger.enterWeightPaint(ctx), true);
  assert.equal(skinnedMesh.material.isWeightHeatmap, true);

  const fakeRenderer = {
    _shadingMode: 'wireframe',
    _reflectionExcludeMesh: null,
    _fogOn: true,
    _shadowOn: true,
    _colorSpace: 'srgb',
    _rt: null,
    _detailMapsOn: true,
    neutralLighting: true,
    _epoch: 1,
    _frame: 1,
    _ve: new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]),
    _frustum: { intersectsSphere: () => true },
    _opaque: [],
    _transparent: [],
    _casters: [],
    _afterRender: [],
    _pool: [],
    _poolN: 0,
    info: { culled: 0, memory: { programs: 0 } },
    _isShadingSubject: Renderer.prototype._isShadingSubject,
    _isGpuSkin: () => false,
    _hasMorph: () => false,
    _addMesh: Renderer.prototype._addMesh,
    _collect: Renderer.prototype._collect,
  };

  fakeRenderer._collect(skinnedMesh);
  assert.equal(fakeRenderer._opaque.length, 1);
  assert.equal(fakeRenderer._transparent.length, 0);
  assert.equal(fakeRenderer._casters.length, 0);

  fakeRenderer._shadingMode = 'solid';
  fakeRenderer._opaque.length = 0;
  fakeRenderer._transparent.length = 0;
  fakeRenderer._poolN = 0;
  fakeRenderer._collect(skinnedMesh);
  assert.equal(fakeRenderer._opaque.length, 1);
  assert.equal(fakeRenderer._transparent.length, 0);

  // Verificar defines efectivos generados por GL2Backend._getProgram cuando isWeightHeatmap está activo
  let capturedFrag = '';
  const fakeBackend = {
    renderer: fakeRenderer,
    gl: {
      ACTIVE_UNIFORMS: 0x8B86,
      createProgram: () => ({}),
      createShader: () => ({}),
      shaderSource: (_s, src) => { if (src.includes('fragColor')) capturedFrag = src; },
      compileShader: () => {},
      getShaderParameter: () => true,
      attachShader: () => {},
      linkProgram: () => {},
      useProgram: () => {},
      getProgramParameter: (_p, pname) => (pname === 0x8B86 ? 0 : true),
      deleteShader: () => {},
      getUniformLocation: () => null,
      getActiveUniform: () => null,
      getProgramInfoLog: () => '',
    },
    _programs: new Map(),
    _cur: null,
  };
  GL2Backend.prototype._getProgram.call(fakeBackend, skinnedMesh.material, false, false, true, false, 'all', false, false);
  assert.ok(capturedFrag.includes('#define USE_WEIGHT_HEATMAP 1'));
  assert.equal(capturedFrag.includes('#define USE_FOG 1'), false);
  assert.equal(capturedFrag.includes('#define USE_SHADOW 1'), false);
  assert.equal(capturedFrag.includes('#define USE_NEUTRAL 1'), false);
});

test('enterWeightPaint omite huesos raíz sin pesos, conserva colores y permite seleccionar/editar/deshacer pesos', () => {
  const skinnedMesh = Rigger.createSampleRig();
  const root = skinnedMesh;
  const bones = skinnedMesh.skeleton.bones;
  const baseMat = skinnedMesh.material;
  baseMat.side = 'double';

  const rigger = new Rigger();
  // Aunque el hueso seleccionado por defecto en la escena sea Raíz (peso 0), debe elegir el primer hueso con pesos reales
  const rootBone = bones[0];
  assert.equal(rootBone.name, 'Raiz');
  const ctxFromRootBone = Rigger.collectContext(root, rootBone);

  const res = rigger.setWeightPaint(true, ctxFromRootBone);
  assert.equal(res.ok, true);
  assert.ok(rigger.selectedBone);
  assert.notEqual(rigger.selectedBone, rootBone);
  assert.equal(rigger.selectedBone.name, 'Base_FK');

  assert.equal(skinnedMesh.material.isWeightHeatmap, true);
  assert.equal(skinnedMesh.material.side, 'double');
  const colorAttr = skinnedMesh.geometry.attributes.color;
  assert.ok(colorAttr);
  assert.equal(colorAttr.itemSize, 3);

  // Confirmar que hay vértices coloreados (no todo gris uniforme 0.45, 0.45, 0.48)
  let hasWarmOrCoolInfluence = false;
  for (let i = 0; i < colorAttr.array.length; i += 3) {
    const r = colorAttr.array[i], g = colorAttr.array[i + 1], b = colorAttr.array[i + 2];
    if (Math.abs(r - 0.45) > 0.05 || Math.abs(g - 0.45) > 0.05 || Math.abs(b - 0.48) > 0.05) {
      hasWarmOrCoolInfluence = true;
      break;
    }
  }
  assert.equal(hasWarmOrCoolInfluence, true);

  // Re-entrar con material externamente modificado debe re-aplicar heatmapMaterial
  skinnedMesh.material = baseMat;
  assert.equal(rigger.enterWeightPaint(ctxFromRootBone), true);
  assert.equal(skinnedMesh.material.isWeightHeatmap, true);

  // Seleccionar intencionalmente un hueso sin pesos mientras ya se está en Weight Paint debe respetarse para poder pintarlo
  assert.equal(rigger.selectWeightBone(rootBone, ctxFromRootBone), true);
  assert.equal(rigger.selectedBone, rootBone);

  // Pintar peso sobre un vértice real usando beginWeightStroke -> applyWeightBrushStrokeAt -> endWeightStroke + undo/redo
  const posArr = skinnedMesh.geometry.attributes.position.array;
  const hitPoint = new Vec3(posArr[0], posArr[1], posArr[2]);
  const swAttr = skinnedMesh.geometry.attributes.skinWeight;
  const prevSwVer = swAttr.version;
  const prevColVer = colorAttr.version;

  const stroke = rigger.beginWeightStroke(skinnedMesh);
  rigger.setBrushSize(0.8);
  rigger.setBrushStrength(0.8);
  rigger.setWeightBrushMode('paint');
  const painted = rigger.applyWeightBrushStrokeAt(skinnedMesh, hitPoint, rootBone, root);
  assert.equal(painted, true);
  stroke.changed = true;

  assert.ok(swAttr.version > prevSwVer);
  assert.ok(colorAttr.version > prevColVer);
  const paintedColorSnapshot = colorAttr.array.slice();

  const cmd = rigger.endWeightStroke(stroke, { getContext: () => ctxFromRootBone });
  assert.ok(cmd);

  // Deshacer restaura pesos y mapa de calor (vuelve a gris para rootBone)
  cmd.undo();
  assert.ok(Math.abs(colorAttr.array[0] - 0.45) < 1e-4);

  // Rehacer reaplica pesos pintados y mapa de calor
  cmd.redo();
  assert.ok(Math.abs(colorAttr.array[0] - paintedColorSnapshot[0]) < 1e-4);

  // Cerrar editor de pesos restaura material original y elimina atributo color temporal
  rigger.setWeightPaint(false, ctxFromRootBone, root);
  assert.equal(skinnedMesh.material, baseMat);
  assert.equal(skinnedMesh.geometry.attributes.color, undefined);
});

test('selectObject en viewport.js y onSelectBone en rigController.js mantienen sincronizado el hueso en Pintar pesos', () => {
  const viewportSrc = fs.readFileSync(new URL('../editor/viewport.js', import.meta.url), 'utf8');
  const rigCtrlSrc = fs.readFileSync(new URL('../editor/rigController.js', import.meta.url), 'utf8');

  assert.match(viewportSrc, /rig\.active\s*&&\s*rig\.rigger\.weightPaint\s*&&\s*obj\?\.isBone[\s\S]*rig\.rigger\.selectWeightBone\(obj\)/);
  assert.match(rigCtrlSrc, /onSelectBone:\s*\(bone\)\s*=>/);
});
