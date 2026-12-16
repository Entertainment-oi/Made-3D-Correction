import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  BoxGeometry,
  StandardMaterial,
  BufferAttribute,
  Mesh,
  Renderer,
  Vec3,
  Quat,
  PerspectiveCamera,
} from '../made3d.module.js';
import {
  Rigger,
  SkinnedMesh,
  Bone,
  Skeleton,
  weightToHeatRgb,
  sampleVertexBoneWeight,
  pruneMeshSkinWeights,
  computeAutoSkinWeights,
} from '../src/modules/rigging.js';
import {
  computeModelSymmetryCenter,
  mirrorWorldPoint,
  isPointOnMirrorCenter,
  worldToRootLocal,
} from '../src/objects/rigging/rigMath.js';
import { Sculptor } from '../src/modules/sculpt.js';
import { Painter } from '../src/modules/paint.js';
import { createShapeKey, startShapeKeyEdit, saveShapeKeyEdit, mirrorShapeKeyX } from '../editor/ui/inspector/shapeKeys.js';
import { buildSource } from '../src/shaders/GLSL/prelude.js';
import { preprocessWgsl } from '../src/shaders/WGSL/prelude.js';
import { GL2Backend } from '../src/render/WebGL2/GL2Backend.js';

function createOffsetSkinnedBox(offsetX = 10, offsetY = 0, offsetZ = 0) {
  const geo = new BoxGeometry(4, 2, 2, 4, 2, 2);
  const pos = geo.attributes.position.array;
  const vCount = geo.attributes.position.count;
  for (let i = 0; i < vCount; i++) {
    pos[i * 3] += offsetX;
    pos[i * 3 + 1] += offsetY;
    pos[i * 3 + 2] += offsetZ;
  }
  geo.computeBoundingBox();
  geo.computeBoundingSphere();

  const root = new Bone('Hips');
  root.position.set(offsetX, offsetY, offsetZ);
  const boneL = new Bone('Arm_L');
  boneL.position.set(1.2, 0, 0);
  const boneR = new Bone('Arm_R');
  boneR.position.set(-1.2, 0, 0);
  root.add(boneL);
  root.add(boneR);

  const skeleton = new Skeleton([root, boneL, boneR]);
  const mesh = new SkinnedMesh(geo, new StandardMaterial({ color: 0xffffff }));
  mesh.add(root);
  mesh.bind(skeleton);
  mesh.updateMatrixWorld(true);
  const { skinIndex, skinWeight } = computeAutoSkinWeights(geo, mesh.matrixWorld, skeleton.bones);
  geo.setAttribute('skinIndex', new BufferAttribute(skinIndex, 4));
  geo.setAttribute('skinWeight', new BufferAttribute(skinWeight, 4));
  mesh.bind(skeleton);
  return { mesh, skeleton, rootBone: root, boneL, boneR };
}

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

  // Confirmar que hay vértices coloreados (no todo pizarra uniforme 0.14, 0.16, 0.20)
  let hasWarmOrCoolInfluence = false;
  for (let i = 0; i < colorAttr.array.length; i += 3) {
    const r = colorAttr.array[i], g = colorAttr.array[i + 1], b = colorAttr.array[i + 2];
    if (Math.abs(r - 0.14) > 0.05 || Math.abs(g - 0.16) > 0.05 || Math.abs(b - 0.20) > 0.05) {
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

  // Deshacer restaura pesos y mapa de calor (vuelve a gris pizarra para rootBone)
  cmd.undo();
  assert.ok(Math.abs(colorAttr.array[0] - 0.14) < 1e-4);
  assert.ok(Math.abs(colorAttr.array[1] - 0.16) < 1e-4);
  assert.ok(Math.abs(colorAttr.array[2] - 0.20) < 1e-4);

  // Rehacer reaplica pesos pintados y mapa de calor
  cmd.redo();
  assert.ok(Math.abs(colorAttr.array[0] - paintedColorSnapshot[0]) < 1e-4);

  // Cerrar editor de pesos restaura material original y elimina atributo color temporal
  rigger.setWeightPaint(false, ctxFromRootBone, root);
  assert.equal(skinnedMesh.material, baseMat);
  assert.equal(skinnedMesh.geometry.attributes.color, undefined);
});

test('Weight Paint: Fill, Eyedropper, bloqueo de huesos, limpieza de pesos bajos y radio adaptativo', () => {
  assert.deepEqual(weightToHeatRgb(0, [0, 0, 0]), [0.14, 0.16, 0.20]);

  const { mesh, boneL, boneR } = createOffsetSkinnedBox(0, 0, 0);
  const ctx = Rigger.collectContext(mesh, boneL);
  const rigger = new Rigger();
  assert.equal(rigger.setWeightPaint(true, ctx).ok, true);

  // Radio adaptativo escala según el tamaño del modelo
  const boundsSmall = rigger.getWeightBrushBounds(ctx);
  assert.ok(boundsSmall.min > 0 && boundsSmall.max > boundsSmall.min);
  const bigGeo = new BoxGeometry(20, 20, 20);
  const bigMesh = new SkinnedMesh(bigGeo, new StandardMaterial());
  const boundsBig = rigger.getWeightBrushBounds({ skinnedMeshes: [bigMesh] });
  assert.ok(boundsBig.max > boundsSmall.max * 4);
  rigger.setBrushSize(boundsBig.max * 5, { skinnedMeshes: [bigMesh] });
  assert.equal(rigger.brushSize, boundsBig.max);
  rigger.setBrushSize(0.8, ctx);

  // Seleccionar un vértice cercano a boneL
  const posArr = mesh.geometry.attributes.position.array;
  let targetVi = 0;
  let bestX = -Infinity;
  for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
    if (posArr[i * 3] > bestX) {
      bestX = posArr[i * 3];
      targetVi = i;
    }
  }
  const hitPt = new Vec3(posArr[targetVi * 3], posArr[targetVi * 3 + 1], posArr[targetVi * 3 + 2]);

  // Modo fill converge hacia el strength exacto
  rigger.setWeightBrushMode('fill');
  rigger.setBrushStrength(0.65);
  rigger.applyWeightBrushStrokeAt(mesh, hitPt, boneL, mesh);
  const sampled = rigger.sampleWeightAt(mesh, hitPt, boneL);
  assert.ok(sampled > 0.3 && sampled <= 1.0);
  assert.equal(rigger.sampledWeight, sampled);

  // Bloqueo de hueso impide modificaciones directas sobre ese hueso
  rigger.setBoneLocked(boneL, true);
  assert.equal(rigger.isBoneLocked(boneL), true);
  const beforeLockWeight = sampleVertexBoneWeight(mesh, hitPt, boneL);
  rigger.setWeightBrushMode('erase');
  assert.equal(rigger.applyWeightBrushStrokeAt(mesh, hitPt, boneL, mesh), false);
  assert.ok(Math.abs(sampleVertexBoneWeight(mesh, hitPt, boneL) - beforeLockWeight) < 1e-6);

  // Pintar otro hueso también respeta el peso del hueso bloqueado
  rigger.setWeightBrushMode('paint');
  rigger.applyWeightBrushStrokeAt(mesh, hitPt, boneR, mesh);
  assert.ok(Math.abs(sampleVertexBoneWeight(mesh, hitPt, boneL) - beforeLockWeight) < 1e-5);
  rigger.setBoneLocked(boneL, false);

  // Limpiar pesos residuales < 0.02 + Undo/Redo
  const si = mesh.geometry.attributes.skinIndex.array;
  const sw = mesh.geometry.attributes.skinWeight.array;
  si[0] = 1; sw[0] = 0.99;
  si[1] = 2; sw[1] = 0.01;
  si[2] = 0; sw[2] = 0;
  si[3] = 0; sw[3] = 0;
  const pruneRes = rigger.pruneWeights(ctx, { threshold: 0.02, allBones: true });
  assert.equal(pruneRes.ok, true);
  assert.ok(pruneRes.prunedVertices >= 1);
  assert.equal(sw[1], 0);
  assert.ok(Math.abs(sw[0] - 1) < 1e-5);

  pruneRes.command.undo();
  assert.ok(Math.abs(sw[1] - 0.01) < 1e-5);
  pruneRes.command.redo();
  assert.equal(sw[1], 0);

  rigger.setWeightPaint(false, ctx, mesh);
});

test('Weight Paint: Probar pose y Pose neutra conservan la pose previa al entrar', () => {
  const { mesh, boneL } = createOffsetSkinnedBox(0, 0, 0);
  const initialRotZ = 0.55;
  boneL.rotation.z = initialRotZ;
  mesh.updateMatrixWorld(true);

  const ctx = Rigger.collectContext(mesh, boneL);
  const rigger = new Rigger();
  assert.equal(rigger.setWeightPaint(true, ctx).ok, true);
  // Al entrar a Weight Paint debe haber pasado a pose neutra temporalmente
  assert.ok(Math.abs(boneL.rotation.z) < 1e-4);

  // Activar Probar pose permite rotar el hueso sin salir de Pintar pesos
  assert.equal(rigger.setPosePreview(true, ctx), true);
  assert.equal(rigger.weightPaint, true);
  assert.equal(rigger.posePreview, true);
  boneL.rotation.z = -0.4;

  // Pose neutra resetea durante Probar pose sin borrar _savedBonePoses original
  assert.equal(rigger.resetBindPoseInWeightPaint(ctx), true);
  assert.ok(Math.abs(boneL.rotation.z) < 1e-4);

  // Salir de Weight Paint restaura la pose previa del usuario (initialRotZ)
  rigger.setWeightPaint(false, ctx, mesh);
  assert.equal(rigger.posePreview, false);
  assert.ok(Math.abs(boneL.rotation.z - initialRotZ) < 1e-4);
});

test('Simetría centrada en el modelo: Sculptor, Painter, Rigger (X/Y/Z y huesos) y Shape Keys funcionan fuera del origen 0', () => {
  // 1) Sculptor con malla desplazada al centro X=10 (no en 0)
  const sculptGeo = new BoxGeometry(4, 2, 2, 4, 2, 2);
  const sPos = sculptGeo.attributes.position.array;
  for (let i = 0; i < sculptGeo.attributes.position.count; i++) sPos[i * 3] += 10;
  sculptGeo.computeBoundingBox();
  const sculptMesh = new Mesh(sculptGeo, new StandardMaterial());
  sculptMesh.updateMatrixWorld(true);

  const sculptor = new Sculptor({ tool: 'draw', symmetry: 'x', radius: 0.75, strength: 0.8 });
  const symCenterS = sculptor._getSymmetryCenter(sculptMesh);
  assert.ok(Math.abs(symCenterS.x - 10) < 1e-4);

  const cam = new PerspectiveCamera(50, 1, 0.1, 100);
  cam.position.set(11, 0, 6);
  cam.lookAt(11, 0, 0);
  cam.updateMatrixWorld(true);
  const camHit = sculptor.pickSurface(cam, 0, 0, sculptMesh);
  assert.ok(camHit);
  assert.ok(camHit.mirrorPoint);
  assert.ok(Math.abs(camHit.mirrorPoint.x - 9) < 0.15, `mirrorPoint.x esperado ~9, obtenido ${camHit.mirrorPoint.x}`);

  const beforeSculpt = sPos.slice();
  assert.equal(sculptor.beginStroke(sculptMesh, { point: new Vec3(12, 0, 0), normal: new Vec3(1, 0, 0) }), true);
  // Debe haber deformado tanto x=12 como su espejo en x=8
  let movedPlus = false;
  let movedMinus = false;
  for (let i = 0; i < sculptGeo.attributes.position.count; i++) {
    const x0 = beforeSculpt[i * 3];
    const delta = Math.abs(sPos[i * 3] - x0);
    if (delta > 1e-4 && Math.abs(x0 - 12) < 0.1) movedPlus = true;
    if (delta > 1e-4 && Math.abs(x0 - 8) < 0.1) movedMinus = true;
  }
  assert.equal(movedPlus, true);
  assert.equal(movedMinus, true);

  // 2) Painter en modo vértice con malla desplazada al centro (10, -4, 6) en X, Y y Z
  const paintGeo = new BoxGeometry(4, 4, 4, 2, 2, 2);
  const pPos = paintGeo.attributes.position.array;
  for (let i = 0; i < paintGeo.attributes.position.count; i++) {
    pPos[i * 3] += 10;
    pPos[i * 3 + 1] -= 4;
    pPos[i * 3 + 2] += 6;
  }
  paintGeo.computeBoundingBox();
  const paintMesh = new Mesh(paintGeo, new StandardMaterial({ color: 0xffffff }));
  paintMesh.updateMatrixWorld(true);

  const painter = new Painter({ paintMode: 'vertex', symmetry: 'x', radius: 0.9, strength: 1, color: '#ff0000' });
  const pCenter = painter.getSymmetryCenter(paintMesh);
  assert.ok(Math.abs(pCenter.x - 10) < 1e-4);
  assert.ok(Math.abs(pCenter.y - -4) < 1e-4);
  assert.ok(Math.abs(pCenter.z - 6) < 1e-4);

  assert.equal(
    painter.beginStroke(paintMesh, { localPoint: new Vec3(12, -4, 6), localNormal: new Vec3(1, 0, 0) }),
    true
  );
  const colArr = paintGeo.attributes.color.array;
  const colStride = paintGeo.attributes.color.itemSize;
  let paintedPlusX = false;
  let paintedMinusX = false;
  for (let i = 0; i < paintGeo.attributes.position.count; i++) {
    const x = pPos[i * 3];
    const r = colArr[i * colStride];
    const g = colArr[i * colStride + 1];
    if (r > 0.8 && g < 0.3 && Math.abs(x - 12) < 0.1) paintedPlusX = true;
    if (r > 0.8 && g < 0.3 && Math.abs(x - 8) < 0.1) paintedMinusX = true;
  }
  assert.equal(paintedPlusX, true);
  assert.equal(paintedMinusX, true);

  // 3) Rigger (huesos + pesos) con SkinnedMesh desplazado y rotado fuera de 0
  const { mesh: rigMesh, skeleton, boneL, boneR } = createOffsetSkinnedBox(10, 0, 0);
  rigMesh.position.set(3, -2, 5);
  rigMesh.rotation.y = Math.PI * 0.25;
  rigMesh.updateMatrixWorld(true);

  const centerLocal = computeModelSymmetryCenter(rigMesh, rigMesh);
  assert.ok(Math.abs(centerLocal.x - 10) < 1e-4);

  const worldCenter = centerLocal.clone().applyMatrix4(rigMesh.matrixWorld);
  assert.equal(isPointOnMirrorCenter(rigMesh, worldCenter, rigMesh, { axis: 'x' }), true);

  const worldRightOfCenter = new Vec3(11.4, 0, 0).applyMatrix4(rigMesh.matrixWorld);
  assert.equal(isPointOnMirrorCenter(rigMesh, worldRightOfCenter, rigMesh, { axis: 'x' }), false);
  const worldMirrored = mirrorWorldPoint(rigMesh, worldRightOfCenter, new Vec3(), { axis: 'x', primaryMesh: rigMesh });
  const localMirrored = worldToRootLocal(rigMesh, worldMirrored, new Vec3());
  assert.ok(Math.abs(localMirrored.x - 8.6) < 1e-4);

  // Creación de hueso en espejo centrada en el modelo usando cámara y tapBoneTool(x, y, W, H, cam, ctx)
  const rigger = new Rigger();
  rigger.mirror = true;
  rigger.mirrorAxis = 'x';
  const tapCam = new PerspectiveCamera(50, 1, 0.1, 100);
  const lookTarget = worldCenter.clone();
  const rigFwdZ = new Vec3(0, 0, 1).applyQuaternion(rigMesh.quaternion);
  tapCam.position.copy(lookTarget).add(rigFwdZ.clone().multiplyScalar(8));
  tapCam.lookAt(lookTarget);
  tapCam.updateMatrixWorld(true);

  const W = 400, H = 400;
  const projectToScreen = (wp) => {
    const p = wp.clone().project(tapCam);
    return { x: (p.x * 0.5 + 0.5) * W, y: (-p.y * 0.5 + 0.5) * H };
  };
  const tapCtx = Rigger.collectContext(rigMesh, rigMesh);
  const tapStartWorld = new Vec3(11.3, 0.6, 1.0).applyMatrix4(rigMesh.matrixWorld);
  const tapEndWorld = new Vec3(11.8, 0.85, 1.0).applyMatrix4(rigMesh.matrixWorld);
  const pStart = projectToScreen(tapStartWorld);
  const tapRes = rigger.tapBoneTool(pStart.x, pStart.y, W, H, tapCam, tapCtx);
  assert.equal(tapRes.action, 'startRoot');
  assert.ok(tapRes.bone);
  assert.ok(tapRes.mirrorBone);

  const tapCtx2 = Rigger.collectContext(rigMesh, tapRes.bone);
  const pEnd = projectToScreen(tapEndWorld);
  const mirTapEnd = rigger.tapBoneTool(pEnd.x, pEnd.y, W, H, tapCam, tapCtx2);
  assert.equal(mirTapEnd.action, 'chainChild');
  assert.ok(mirTapEnd.mirrorBone);
  const mLocalPos = worldToRootLocal(rigMesh, mirTapEnd.mirrorBone.getWorldPosition(new Vec3()), new Vec3());
  const origLocalPos = worldToRootLocal(rigMesh, mirTapEnd.bone.getWorldPosition(new Vec3()), new Vec3());
  assert.ok(Math.abs((mLocalPos.x + origLocalPos.x) * 0.5 - 10) < 0.05, `Centro X esperado ~10, obtenido ${(mLocalPos.x + origLocalPos.x) * 0.5}`);

  // Eje Y también refleja respecto al centro del modelo (centerLocal.y === 0, centro X sigue siendo 10)
  const worldUpperRight = new Vec3(11.4, 0.7, 0).applyMatrix4(rigMesh.matrixWorld);
  const mirrorYWorld = mirrorWorldPoint(rigMesh, worldUpperRight, new Vec3(), { axis: 'y', primaryMesh: rigMesh });
  const mirrorYLocal = worldToRootLocal(rigMesh, mirrorYWorld, new Vec3());
  assert.ok(Math.abs(mirrorYLocal.x - 11.4) < 1e-4);
  assert.ok(Math.abs(mirrorYLocal.y - -0.7) < 1e-4);

  // Pintura de pesos en espejo centrada en el modelo (Arm_L <-> Arm_R)
  const rigCtx = Rigger.collectContext(rigMesh, boneL);
  assert.equal(rigger.setWeightPaint(true, rigCtx).ok, true);
  rigger.mirror = true;
  rigger.mirrorAxis = 'x';
  rigger.setBrushSize(0.75, rigCtx);
  rigger.setBrushStrength(0.4);
  rigger.setWeightBrushMode('fill');

  const hitWorldL = new Vec3(12, 0, 0).applyMatrix4(rigMesh.matrixWorld);
  const hitWorldR = new Vec3(8, 0, 0).applyMatrix4(rigMesh.matrixWorld);
  const beforeL = sampleVertexBoneWeight(rigMesh, hitWorldL, boneL);
  const beforeR = sampleVertexBoneWeight(rigMesh, hitWorldR, boneR);
  assert.equal(rigger.applyWeightBrushStrokeAt(rigMesh, hitWorldL, boneL, rigMesh), true);
  const afterL = sampleVertexBoneWeight(rigMesh, hitWorldL, boneL);
  const afterR = sampleVertexBoneWeight(rigMesh, hitWorldR, boneR);
  assert.ok(afterL < beforeL && afterR < beforeR, `Esperado descenso simétrico: L ${beforeL}->${afterL}, R ${beforeR}->${afterR}`);
  rigger.setWeightPaint(false, rigCtx, rigMesh);

  // 4) Shape Keys: mirrorShapeKeyX centrada en la geometría fuera del 0
  const skGeo = new BoxGeometry(4, 2, 2);
  const skPos = skGeo.attributes.position.array;
  for (let i = 0; i < skGeo.attributes.position.count; i++) skPos[i * 3] += 10;
  skGeo.computeBoundingBox();
  const skMesh = new Mesh(skGeo, new StandardMaterial({ color: 0xffffff }));
  const sk = createShapeKey(skMesh, 'Asimetrica');
  assert.equal(startShapeKeyEdit(skMesh, sk.index), true);
  let viRight = -1;
  let viLeft = -1;
  for (let i = 0; i < skGeo.attributes.position.count; i++) {
    if (Math.abs(skPos[i * 3] - 12) < 1e-4 && Math.abs(skPos[i * 3 + 1] - 1) < 1e-4 && Math.abs(skPos[i * 3 + 2] - 1) < 1e-4) {
      if (viRight < 0) viRight = i;
      skPos[i * 3] += 0.35;
      skPos[i * 3 + 1] += 0.5;
    }
    if (viLeft < 0 && Math.abs(skPos[i * 3] - 8) < 1e-4 && Math.abs(skPos[i * 3 + 1] - 1) < 1e-4 && Math.abs(skPos[i * 3 + 2] - 1) < 1e-4) {
      viLeft = i;
    }
  }
  assert.ok(viRight >= 0 && viLeft >= 0);
  assert.equal(saveShapeKeyEdit(), true);
  assert.equal(mirrorShapeKeyX(skMesh, sk.index).ok, true);
  const deltaArr = skGeo.morphAttributes.position[sk.index].array;
  assert.ok(Math.abs(deltaArr[viLeft * 3] - -0.35) < 1e-4);
  assert.ok(Math.abs(deltaArr[viLeft * 3 + 1] - 0.5) < 1e-4);
});

test('selectObject en viewport.js, UI de pesos en rigModeTemplate/dom/layoutConfig/i18n y shortcuts mantienen todo sincronizado', () => {
  const viewportSrc = fs.readFileSync(new URL('../editor/viewport.js', import.meta.url), 'utf8');
  const rigCtrlSrc = fs.readFileSync(new URL('../editor/rigController.js', import.meta.url), 'utf8');
  const templateSrc = fs.readFileSync(new URL('../editor/ui/templates/rigModeTemplate.js', import.meta.url), 'utf8');
  const domSrc = fs.readFileSync(new URL('../editor/dom.js', import.meta.url), 'utf8');
  const layoutSrc = fs.readFileSync(new URL('../editor/ui/layoutConfig.js', import.meta.url), 'utf8');
  const i18nSrc = fs.readFileSync(new URL('../editor/ui/i18nDictionary.js', import.meta.url), 'utf8');
  const shortcutsSrc = fs.readFileSync(new URL('../editor/ui/shortcuts.js', import.meta.url), 'utf8');

  assert.match(viewportSrc, /rig\.active\s*&&\s*rig\.rigger\.weightPaint\s*&&\s*obj\?\.isBone[\s\S]*rig\.rigger\.selectWeightBone\(obj\)/);
  assert.match(viewportSrc, /rig\.rigger\.weightPaint\s*&&\s*!rig\.rigger\.posePreview/);
  assert.match(rigCtrlSrc, /onSelectBone:\s*\(bone\)\s*=>/);
  assert.match(rigCtrlSrc, /export function closeRigWeightFlyouts\(/);
  assert.match(shortcutsSrc, /closeRigWeightFlyouts/);

  for (const id of [
    'btn-rig-weights-more',
    'pop-rig-weights-more',
    'btn-rig-prev-bone',
    'rig-weight-bone-select',
    'btn-rig-next-bone',
    'btn-rig-mode-fill',
    'btn-rig-mode-eyedropper',
    'btn-rig-lock-bone',
    'btn-rig-prune-weights',
    'btn-rig-pose-preview',
    'btn-rig-pose-reset',
    'btn-rig-weights-mirror',
    'rig-mirror-axis',
  ]) {
    assert.ok(templateSrc.includes(id), `Falta ${id} en rigModeTemplate.js`);
  }

  for (const key of [
    'btnRigWeightsMore',
    'popRigWeightsMore',
    'rigWeightBoneSelect',
    'btnRigLockBone',
    'btnRigPruneWeights',
    'btnRigPosePreview',
    'btnRigPoseReset',
    'btnRigWeightsMirror',
    'rigMirrorAxis',
  ]) {
    assert.ok(domSrc.includes(key), `Falta ${key} en dom.js`);
  }

  assert.ok(layoutSrc.includes("'btn-rig-weights-more'"));
  assert.ok(i18nSrc.includes("'Probar pose'"));
  assert.ok(i18nSrc.includes("'Gotero'"));
});

test('Weight Paint continuo estilo pintura: barrido en cápsula, envolvente sin manchas y cancelWeightStroke', () => {
  const { mesh, rootBone, boneL } = createOffsetSkinnedBox(0, 0, 0);
  const posAttr = mesh.geometry.attributes.position;
  const posArr = posAttr.array;

  // Buscar un vértice cercano al centro superior (x ≈ 0, y ≈ 1, z ≈ 1) y verificar que inicialmente tiene peso 0 en boneL
  // mejor aún, usar rootBone limpiando primero sus pesos a 0 para medir incremento exacto
  const si = mesh.geometry.attributes.skinIndex.array;
  const sw = mesh.geometry.attributes.skinWeight.array;
  const boneLIdx = mesh.skeleton.bones.indexOf(boneL);
  const rootIdx = mesh.skeleton.bones.indexOf(rootBone);
  for (let i = 0; i < posAttr.count; i++) {
    si[i * 4] = boneLIdx; sw[i * 4] = 1.0;
    si[i * 4 + 1] = rootIdx; sw[i * 4 + 1] = 0.0;
    si[i * 4 + 2] = 0; sw[i * 4 + 2] = 0.0;
    si[i * 4 + 3] = 0; sw[i * 4 + 3] = 0.0;
  }
  mesh.geometry.attributes.skinIndex.needsUpdate = true;
  mesh.geometry.attributes.skinWeight.needsUpdate = true;
  mesh.refreshSkinning();

  const ctx = Rigger.collectContext(mesh, rootBone);
  const rigger = new Rigger();
  assert.equal(rigger.setWeightPaint(true, ctx).ok, true);
  assert.equal(rigger.selectWeightBone(rootBone, ctx), true);

  // 1) Barrido continuo en cápsula: pintar un segmento de (-1.8, 1, 1) a (1.8, 1, 1) con radio pequeño (0.45)
  // El vértice central (0, 1, 1) está a distancia 1.8 > 0.45 de ambos extremos, pero a distancia 0 del segmento
  rigger.setWeightBrushMode('paint');
  rigger.setBrushSize(0.45, ctx);
  rigger.setBrushStrength(0.35);

  const stroke1 = rigger.beginWeightStroke(mesh);
  const ptStart = new Vec3(-1.8, 1, 1);
  const ptEnd = new Vec3(1.8, 1, 1);
  assert.equal(rigger.applyWeightBrushStrokeAt(mesh, ptStart, rootBone, mesh, stroke1), true);
  assert.equal(rigger.applyWeightBrushStrokeAt(mesh, ptEnd, rootBone, mesh, stroke1), true);
  stroke1.changed = true;

  const midWeight = sampleVertexBoneWeight(mesh, new Vec3(0, 1, 1), rootBone);
  assert.ok(
    Math.abs(midWeight - 0.35) < 0.02,
    `Esperado peso ~0.35 en vértice intermedio de la cápsula, obtenido ${midWeight}`
  );

  // 2) Envolvente sin manchas dentro del mismo trazo: pasar repetidamente por el mismo punto NO acumula N * fuerza
  const stationaryPt = new Vec3(0, 1, 1);
  for (let k = 0; k < 6; k++) {
    rigger.applyWeightBrushStrokeAt(mesh, stationaryPt, rootBone, mesh, stroke1);
  }
  const afterRepeatedSameStroke = sampleVertexBoneWeight(mesh, stationaryPt, rootBone);
  assert.ok(
    Math.abs(afterRepeatedSameStroke - 0.35) < 0.02,
    `Esperado tope limpio ~0.35 en mismo trazo sin acumular manchas, obtenido ${afterRepeatedSameStroke}`
  );
  rigger.endWeightStroke(stroke1, { getContext: () => ctx });

  // Un segundo trazo separado sí acumula limpiamente sobre el resultado del primero (0.35 -> 0.70)
  const stroke2 = rigger.beginWeightStroke(mesh);
  assert.equal(rigger.applyWeightBrushStrokeAt(mesh, stationaryPt, rootBone, mesh, stroke2), true);
  stroke2.changed = true;
  const afterSecondStroke = sampleVertexBoneWeight(mesh, stationaryPt, rootBone);
  assert.ok(
    Math.abs(afterSecondStroke - 0.70) < 0.02,
    `Esperado ~0.70 en segundo trazo, obtenido ${afterSecondStroke}`
  );

  // 3) cancelWeightStroke revierte el trazo inconcluso (ej. gesto multi-touch) al estado previo
  assert.equal(rigger.cancelWeightStroke(stroke2, { getContext: () => ctx }), true);
  assert.equal(stroke2.changed, false);
  const afterCancel = sampleVertexBoneWeight(mesh, stationaryPt, rootBone);
  assert.ok(
    Math.abs(afterCancel - 0.35) < 0.02,
    `Esperado ~0.35 tras cancelWeightStroke, obtenido ${afterCancel}`
  );

  rigger.setWeightPaint(false, ctx, mesh);
});

test('Weight Paint mantiene caché espacial de raycast durante el trazo y refresca al finalizar', () => {
  const { mesh, boneL } = createOffsetSkinnedBox(0, 0, 0);
  const ctx = Rigger.collectContext(mesh, boneL);
  const rigger = new Rigger();
  assert.equal(rigger.setWeightPaint(true, ctx).ok, true);
  assert.equal(rigger.selectWeightBone(boneL, ctx), true);

  rigger.setWeightBrushMode('paint');
  rigger.setBrushSize(0.65, ctx);
  rigger.setBrushStrength(0.4);
  rigger.setMirror(true);

  const fakeRayGrid = { version: 1, tris: 12 };
  const fakeWorldBB = { ver: 1 };
  mesh._worldRayGrid = fakeRayGrid;
  mesh._worldBB = fakeWorldBB;

  const stroke = rigger.beginWeightStroke(mesh);
  const changed = rigger.applyWeightBrushStrokeAt(mesh, new Vec3(-0.9, 0.2, 0.5), boneL, mesh, stroke);
  assert.equal(changed, true);
  stroke.changed = true;

  assert.equal(mesh._worldRayGrid, fakeRayGrid);
  assert.equal(mesh._worldBB, fakeWorldBB);
  assert.equal(stroke.needsSkinRefresh, true);

  const hover = rigger._mirrorHitInfo({
    mesh,
    point: new Vec3(-0.9, 0.2, 0.5),
    normal: new Vec3(0, 0, 1),
  }, mesh);
  assert.ok(Number.isFinite(hover.weight) && hover.weight >= 0 && hover.weight <= 1);

  const cmd = rigger.endWeightStroke(stroke, { getContext: () => ctx });
  assert.ok(cmd);
  assert.equal(stroke.needsSkinRefresh, false);
  assert.equal(mesh._worldRayGrid, null);

  rigger.setWeightPaint(false, ctx, mesh);
});



