import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  BoxGeometry,
  PlaneGeometry,
  SphereGeometry,
  Scene,
  Mesh,
  StandardMaterial,
} from '../made3d.module.js';
import {
  EditableMesh,
  MODIFIER_DEFS,
  MAX_MODIFIER_TRIS,
  evaluateModifierStack,
  applyWeightedNormalsToGeometry,
  syncMeshSubsurf,
  syncObjectDependentModifiers,
  registerModifierObjectResolver,
  evaluateSceneModifiersForRender,
  restoreSceneModifiersAfterRender,
  syncAnimatedModifiers,
  getMeshModifiers,
  addMeshModifier,
  removeMeshModifier,
  moveMeshModifier,
  moveMeshModifierTo,
  renameMeshModifier,
  resetMeshModifier,
  setMeshModifierFlag,
  duplicateMeshModifier,
  updateMeshModifier,
  toggleMeshModifier,
  applyMeshModifier,
  applyAllMeshModifiers,
  cutMeshHalfForMirror,
  buildMirrorEditOverlay,
  applyMirrorSideToPoint,
  applyMirrorSideInverseToPoint,
  applyMirrorSideToVector,
  getActiveMirrorSideSteps,
  enforceMirrorClippingOnVerts,
  snapshotMeshModelingState,
  restoreMeshModelingState,
  cloneSubsurfState,
  hasModelingStateChanged,
  serializeModifiersArray,
  deserializeModifiersArray,
} from '../src/modules/modeling.js';
import { APP_MODE_LABELS } from '../editor/ui/popovers.js';

function makeBoxMesh() {
  return new Mesh(new BoxGeometry(1, 1, 1), new StandardMaterial());
}

test('Modo General renombrado a Objeto manteniendo clave interna pose', () => {
  assert.equal(APP_MODE_LABELS.pose, 'Objeto');
  const html = fs.readFileSync('studio.html', 'utf8');
  assert.match(html, /id="mode-btn-label">Objeto</);
  assert.match(html, /data-app-mode="pose">\s*<span>Objeto<\/span>/);
  assert.match(html, /id="tab-btn-obj-subsurf">Modificadores</);
  assert.match(html, /id="btn-modifier-add-toggle"/);
  assert.match(html, /id="modifiers-list"/);
});

test('evaluateModifierStack ejecuta los 24 modificadores estilo Blender sin errores ni NaN', () => {
  const boxEm = EditableMesh.fromGeometry(new BoxGeometry(1, 1, 1), { reconstructQuads: true });
  const planeEm = EditableMesh.fromGeometry(new PlaneGeometry(2, 2, 4, 4), { reconstructQuads: true });
  const types = Object.keys(MODIFIER_DEFS);
  assert.equal(types.length, 24);

  for (const type of types) {
    const base = type === 'solidify' || type === 'screw' || type === 'wave' ? planeEm : boxEm;
    const mod = {
      id: `t_${type}`,
      type,
      name: MODIFIER_DEFS[type].label,
      enabled: true,
      renderEnabled: true,
      params: { ...MODIFIER_DEFS[type].defaults },
    };
    const res = evaluateModifierStack(base, [mod]);
    assert.ok(res.mesh.verts.length > 0, `${type} debe generar vértices`);
    assert.ok(res.mesh.faces.length > 0, `${type} debe generar caras`);
    assert.ok(mod._stats && mod._stats.tris > 0, `${type} debe reportar estadísticas`);
    for (const v of res.mesh.verts) {
      assert.ok(Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z), `${type} generó NaN`);
    }
  }
});

test('Opciones avanzadas estilo Blender: Mirror flip/UV, Subsurf simple, Array fitLength/rotación, Solidify creases, Remesh, Skin, Lattice, Shrinkwrap, Smooth correctivo', () => {
  const boxEm = EditableMesh.fromGeometry(new BoxGeometry(1, 1, 1), { reconstructQuads: true });
  const planeEm = EditableMesh.fromGeometry(new PlaneGeometry(2, 2, 1, 1), { reconstructQuads: true });

  // Mirror X con flipX e inversión UV
  const mirrorRes = evaluateModifierStack(boxEm, [
    { id: 'm', type: 'mirror', enabled: true, params: { axisX: true, bisectX: true, flipX: true, mirrorU: true, merge: true, mergeDistance: 0.01 } },
  ]);
  assert.ok(mirrorRes.mesh.verts.some((v) => v.x < -0.1));
  assert.ok(mirrorRes.mesh.verts.some((v) => v.x > 0.1));

  // Subsurf Simple mantiene vértices de esquina sin redondear
  const simpleSub = evaluateModifierStack(boxEm, [
    { id: 'ss', type: 'subsurf', enabled: true, params: { algorithm: 'simple', level: 1 } },
  ]);
  assert.equal(simpleSub.mesh.faces.length, 6 * 4);
  assert.ok(simpleSub.mesh.verts.some((v) => Math.abs(Math.abs(v.x) - 0.5) < 1e-4 && Math.abs(Math.abs(v.y) - 0.5) < 1e-4));

  // Subsurf isRender usa renderLevel
  const renderSub = evaluateModifierStack(
    boxEm,
    [{ id: 'sr', type: 'subsurf', enabled: true, renderEnabled: true, params: { algorithm: 'catmullClark', level: 0, renderLevel: 2 } }],
    { isRender: true }
  );
  assert.equal(renderSub.mesh.faces.length, 6 * 16);

  // Solidify con creases reales en los bordes
  const solidRes = evaluateModifierStack(planeEm, [
    { id: 's', type: 'solidify', enabled: true, params: { thickness: 0.2, offset: -1, fillRim: true, evenThickness: true, creaseRim: 1.0 } },
  ]);
  assert.equal(solidRes.mesh.faces.length, 6);
  assert.ok(solidRes.mesh.creases.size > 0);

  // Array fitLength + rotación incremental + merge
  const arrFit = evaluateModifierStack(boxEm, [
    { id: 'af', type: 'array', enabled: true, params: { fitType: 'fitLength', fitLength: 3.5, useRelative: true, relativeX: 1.2, useRotationOffset: true, rotOffsetY: 15, scaleOffset: 0.95 } },
  ]);
  assert.ok(arrFit.triangleCount >= 12 * 3);

  // Array respeta límite seguro móvil
  const hugeBase = EditableMesh.fromGeometry(new PlaneGeometry(1, 1, 40, 40), { reconstructQuads: false });
  const clampedRes = evaluateModifierStack(hugeBase, [
    { id: 'ac', type: 'array', enabled: true, params: { count: 24, useRelative: true, relativeX: 1.1 } },
  ]);
  assert.ok(clampedRes.triangleCount <= MAX_MODIFIER_TRIS);
  assert.ok(clampedRes.warnings.length > 0);

  // Decimate modes: collapse, unsubdivide, planar
  const densePlane = EditableMesh.fromGeometry(new PlaneGeometry(2, 2, 6, 6), { reconstructQuads: false });
  const planarRes = evaluateModifierStack(densePlane, [
    { id: 'dp', type: 'decimate', enabled: true, params: { mode: 'planar', angleLimit: 10 } },
  ]);
  assert.ok(planarRes.mesh.faces.length < densePlane.faces.length);

  // Remesh blocks genera geometría cúbica
  const remRes = evaluateModifierStack(boxEm, [
    { id: 'rm', type: 'remesh', enabled: true, params: { mode: 'blocks', voxelSize: 0.25 } },
  ]);
  assert.ok(remRes.mesh.faces.length > 12);

  // Displace marble + voronoi + rgb
  const dispRes = evaluateModifierStack(densePlane, [
    { id: 'dv', type: 'displace', enabled: true, params: { direction: 'rgb', pattern: 'voronoi', strength: 0.2 } },
  ]);
  assert.ok(dispRes.mesh.verts.length === densePlane.verts.length);

  // Smooth corrective (Taubin)
  const smRes = evaluateModifierStack(boxEm, [
    { id: 'sm', type: 'smooth', enabled: true, params: { mode: 'corrective', factor: 0.5, repeat: 3 } },
  ]);
  assert.equal(smRes.mesh.verts.length, boxEm.verts.length);

  // Wireframe
  const wfRes = evaluateModifierStack(boxEm, [
    { id: 'w', type: 'wireframe', enabled: true, params: { thickness: 0.04, replaceOriginal: true } },
  ]);
  assert.equal(wfRes.mesh.faces.length, 12 * 4);
});

test('Pila completa estilo Blender: agregar, mover inicio/fin, renombrar, flags visor/render/edición/jaula, restablecer, duplicar, aplicar, undo/redo y serializar', () => {
  const mesh = makeBoxMesh();
  const beforeAdd = snapshotMeshModelingState(mesh);
  const arr = addMeshModifier(mesh, 'array', { count: 3, relativeX: 1.2 });
  assert.equal(getMeshModifiers(mesh).length, 1);
  assert.equal(mesh.geometry.triangleCount, 36);

  const sub = addMeshModifier(mesh, 'subsurf', { level: 1 });
  assert.equal(getMeshModifiers(mesh).length, 2);

  // Flags Blender
  setMeshModifierFlag(mesh, sub.id, 'showOnCage', true);
  setMeshModifierFlag(mesh, sub.id, 'showInEdit', false);
  setMeshModifierFlag(mesh, sub.id, 'renderEnabled', false);
  assert.equal(sub.showOnCage, true);
  assert.equal(sub.showInEdit, false);
  assert.equal(sub.renderEnabled, false);

  // Renombrar
  assert.equal(renameMeshModifier(mesh, sub.id, 'Suavizado Pro'), true);
  assert.equal(sub.name, 'Suavizado Pro');

  // Ocultar en visor vuelve a 36 tris
  toggleMeshModifier(mesh, sub.id, false);
  assert.equal(mesh.geometry.triangleCount, 36);
  toggleMeshModifier(mesh, sub.id, true);

  // Mover al inicio / fin / paso
  assert.equal(moveMeshModifierTo(mesh, sub.id, 0), true);
  assert.equal(getMeshModifiers(mesh)[0].id, sub.id);
  assert.equal(moveMeshModifierTo(mesh, sub.id, 1), true);
  assert.equal(getMeshModifiers(mesh)[1].id, sub.id);
  assert.equal(moveMeshModifier(mesh, sub.id, -1), true);
  assert.equal(getMeshModifiers(mesh)[0].id, sub.id);

  // Restablecer valores
  updateMeshModifier(mesh, arr.id, { count: 5 });
  assert.equal(resetMeshModifier(mesh, arr.id), true);
  assert.equal(getMeshModifiers(mesh)[1].params.count, MODIFIER_DEFS.array.defaults.count);

  // Undo / Redo con snapshot
  const beforeUpdate = snapshotMeshModelingState(mesh);
  updateMeshModifier(mesh, arr.id, { count: 2 });
  const afterUpdate = snapshotMeshModelingState(mesh);
  assert.equal(hasModelingStateChanged(beforeUpdate, afterUpdate), true);

  restoreMeshModelingState(mesh, beforeUpdate);
  assert.equal(getMeshModifiers(mesh)[1].params.count, MODIFIER_DEFS.array.defaults.count);
  restoreMeshModelingState(mesh, beforeAdd);
  assert.equal(getMeshModifiers(mesh).length, 0);
  restoreMeshModelingState(mesh, afterUpdate);
  assert.equal(getMeshModifiers(mesh).length, 2);

  // Duplicar y eliminar
  const dup = duplicateMeshModifier(mesh, arr.id);
  assert.ok(dup);
  assert.equal(removeMeshModifier(mesh, dup.id), true);

  // Clonar y serializar conservando flags Blender
  const copy = makeBoxMesh();
  cloneSubsurfState(mesh, copy);
  assert.equal(getMeshModifiers(copy)[0].showOnCage, true);
  assert.equal(getMeshModifiers(copy)[0].renderEnabled, false);
  const raw = serializeModifiersArray(mesh._modifiers);
  const restored = deserializeModifiersArray(JSON.parse(JSON.stringify(raw)));
  assert.equal(restored[0].name, 'Suavizado Pro');
  assert.equal(restored[0].showOnCage, true);
  assert.equal(restored[0].showInEdit, false);
  assert.equal(restored[0].renderEnabled, false);

  // Aplicar parcial y total
  assert.equal(applyMeshModifier(mesh, sub.id), true);
  assert.equal(getMeshModifiers(mesh).length, 1);
  assert.equal(applyAllMeshModifiers(mesh), true);
  assert.equal(getMeshModifiers(mesh).length, 0);
});

test('Funciones avanzadas reales: weightedNormal, earClip cóncavo, dissolve planar, remesh modos, shrinkwrap malla, boolean, mask, build, wave timeline, objectOffset, render swap y showInEdit', () => {
  const boxEm = EditableMesh.fromGeometry(new BoxGeometry(1, 1, 1), { reconstructQuads: true });
  const planeEm = EditableMesh.fromGeometry(new PlaneGeometry(2, 2, 4, 4), { reconstructQuads: true });

  // 1. weightedNormal modifica normales reales de la geometría
  const wnMesh = makeBoxMesh();
  addMeshModifier(wnMesh, 'bevel', { amount: 0.1, segments: 1 });
  syncMeshSubsurf(wnMesh);
  const norBefore = wnMesh.geometry.attributes.normal.array.slice();
  addMeshModifier(wnMesh, 'weightedNormal', { mode: 'faceArea', weight: 80, keepSharp: false });
  const norAfter = wnMesh.geometry.attributes.normal.array;
  let diffSum = 0;
  for (let i = 0; i < norBefore.length; i++) diffSum += Math.abs(norAfter[i] - norBefore[i]);
  assert.ok(diffSum > 0.01, 'weightedNormal debe alterar las normales reales de la geometría');
  // Direct helper safety
  applyWeightedNormalsToGeometry(wnMesh.geometry, { mode: 'cornerAngle', weight: 50 });

  // 2. triangulate earClip soporta polígono cóncavo en L
  const lShape = new EditableMesh(
    [
      { x: 0, y: 0, z: 0 },
      { x: 2, y: 0, z: 0 },
      { x: 2, y: 0, z: 1 },
      { x: 1, y: 0, z: 1 },
      { x: 1, y: 0, z: 2 },
      { x: 0, y: 0, z: 2 },
    ],
    [[0, 1, 2, 3, 4, 5]],
    [[[0, 0], [1, 0], [1, 0.5], [0.5, 0.5], [0.5, 1], [0, 1]]],
    [],
    null
  );
  const ecRes = evaluateModifierStack(lShape, [
    { id: 'tri', type: 'triangulate', enabled: true, params: { ngonMethod: 'earClip', minVertices: 4 } },
  ]);
  assert.equal(ecRes.mesh.faces.length, 4);
  for (const f of ecRes.mesh.faces) assert.equal(f.length, 3);

  // 3. decimate planar disuelve múltiples caras coplanares en N-gon
  const planarDis = evaluateModifierStack(planeEm, [
    { id: 'dp', type: 'decimate', enabled: true, params: { mode: 'planar', angleLimit: 5 } },
  ]);
  assert.ok(planarDis.mesh.faces.length < planeEm.faces.length);

  // 4. remesh smooth / sharp + removeDisconnected
  const rmSmooth = evaluateModifierStack(boxEm, [
    { id: 'rms', type: 'remesh', enabled: true, params: { mode: 'smooth', voxelSize: 0.3, removeDisconnected: true } },
  ]);
  assert.ok(rmSmooth.mesh.faces.length > 0);
  const rmSharp = evaluateModifierStack(boxEm, [
    { id: 'rmh', type: 'remesh', enabled: true, params: { mode: 'sharp', voxelSize: 0.3 } },
  ]);
  assert.ok(rmSharp.mesh.autoSmoothCos !== null);

  // 5. shrinkwrap proyecta sobre un Mesh real de la escena
  const targetSphere = new Mesh(new SphereGeometry(1.5, 12, 8), new StandardMaterial());
  targetSphere.id = 'sphere_target';
  const swRes = evaluateModifierStack(
    boxEm,
    [{ id: 'sw', type: 'shrinkwrap', enabled: true, params: { targetObject: 'sphere_target', factor: 1, offset: 0 } }],
    { resolveObject: (id) => (id === 'sphere_target' ? targetSphere : null) }
  );
  const avgDist = swRes.mesh.verts.reduce((s, v) => s + Math.hypot(v.x, v.y, v.z), 0) / swRes.mesh.verts.length;
  assert.ok(avgDist > 1.25 && avgDist < 1.75, `shrinkwrap debe ajustar cerca de radio 1.5, obtuvo ${avgDist}`);

  // 6. boolean union/difference/intersect
  for (const op of ['union', 'difference', 'intersect']) {
    const bRes = evaluateModifierStack(boxEm, [
      { id: `b_${op}`, type: 'boolean', enabled: true, params: { operation: op, cutterSize: 1.0, offsetX: 0.3, offsetY: 0.2, offsetZ: 0 } },
    ]);
    assert.ok(bRes.mesh.faces.length > 0, `boolean ${op} debe devolver caras`);
  }

  // 7. mask eje / radio / tablero
  const maskRes = evaluateModifierStack(planeEm, [
    { id: 'mk', type: 'mask', enabled: true, params: { mode: 'checker', threshold: 0.5, invert: false } },
  ]);
  assert.ok(maskRes.mesh.faces.length > 0 && maskRes.mesh.faces.length < planeEm.faces.length);

  // 8. build progresivo por tiempo
  const b0 = evaluateModifierStack(
    planeEm,
    [{ id: 'bd', type: 'build', enabled: true, params: { useTimeline: true, startSec: 0, durationSec: 2 } }],
    { time: 0.5 }
  );
  const b1 = evaluateModifierStack(
    planeEm,
    [{ id: 'bd', type: 'build', enabled: true, params: { useTimeline: true, startSec: 0, durationSec: 2 } }],
    { time: 2.0 }
  );
  assert.ok(b0.mesh.faces.length < b1.mesh.faces.length);

  // 9. wave timeline anima vértices al avanzar el tiempo
  const w0 = evaluateModifierStack(
    planeEm,
    [{ id: 'wv', type: 'wave', enabled: true, params: { useTimeline: true, speed: 2, height: 0.3, motionX: true, motionY: true } }],
    { time: 0 }
  );
  const w1 = evaluateModifierStack(
    planeEm,
    [{ id: 'wv', type: 'wave', enabled: true, params: { useTimeline: true, speed: 2, height: 0.3, motionX: true, motionY: true } }],
    { time: 1.0 }
  );
  const moved = w0.mesh.verts.some((v, i) => Math.abs(v.y - w1.mesh.verts[i].y) > 1e-4 || Math.abs(v.x - w1.mesh.verts[i].x) > 1e-4);
  assert.ok(moved, 'wave con useTimeline debe mover vértices entre t=0 y t=1');

  // 10. array objectOffset + mirror mirrorObject vía resolveObject
  const refObj = { id: 'ref_1', position: { x: 2, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } };
  const arrObjRes = evaluateModifierStack(
    boxEm,
    [{ id: 'ao', type: 'array', enabled: true, params: { count: 2, useRelative: false, objectOffset: 'ref_1' } }],
    { resolveObject: (id) => (id === 'ref_1' ? refObj : null) }
  );
  assert.ok(arrObjRes.mesh.verts.some((v) => v.x > 1.8));

  const mirObjRes = evaluateModifierStack(
    boxEm,
    [{ id: 'mo', type: 'mirror', enabled: true, params: { axisX: true, bisectX: false, mirrorObject: 'ref_1' } }],
    { resolveObject: (id) => (id === 'ref_1' ? refObj : null) }
  );
  assert.ok(mirObjRes.mesh.verts.some((v) => v.x > 3.5));

  // 11. subsurf keepCorners aplica pliegue en esquinas de borde abierto
  const scRes = evaluateModifierStack(planeEm, [
    { id: 'kc', type: 'subsurf', enabled: true, params: { algorithm: 'catmullClark', level: 1, boundarySmooth: 'keepCorners' } },
  ]);
  assert.ok(scRes.mesh.faces.length === planeEm.faces.length * 4);

  // 12. Render-time swap (evaluateSceneModifiersForRender / restoreSceneModifiersAfterRender) + syncAnimatedModifiers
  const scene = new Scene();
  const rMesh = makeBoxMesh();
  scene.add(rMesh);
  addMeshModifier(rMesh, 'subsurf', { level: 0, renderLevel: 2 });
  const vpTris = rMesh.geometry.triangleCount;
  const saved = evaluateSceneModifiersForRender(scene);
  assert.equal(saved.length, 1);
  assert.ok(rMesh.geometry.triangleCount > vpTris);
  restoreSceneModifiersAfterRender(saved);
  assert.equal(rMesh.geometry.triangleCount, vpTris);

  // 13. isEditMode respeta showInEdit === false
  const editMesh = makeBoxMesh();
  const eArr = addMeshModifier(editMesh, 'array', { count: 3, relativeX: 1.2 });
  setMeshModifierFlag(editMesh, eArr.id, 'showInEdit', false);
  syncMeshSubsurf(editMesh, { isEditMode: true });
  assert.equal(editMesh.geometry.triangleCount, 12);
  syncMeshSubsurf(editMesh, { isEditMode: false });
  assert.equal(editMesh.geometry.triangleCount, 36);

  // 14. syncAnimatedModifiers actualiza mallas con wave/build timeline
  const aMesh = new Mesh(new PlaneGeometry(2, 2, 4, 4), new StandardMaterial());
  scene.add(aMesh);
  addMeshModifier(aMesh, 'wave', { useTimeline: true, speed: 2, height: 0.4 });
  assert.equal(syncAnimatedModifiers(scene, 0.75), 1);
});

test('Mirror flujo Blender: defaults sin bisect destructivo ni clipping forzado, borrar mitad, editar en vivo con Clipping y aplicar geometría', () => {
  assert.equal(MODIFIER_DEFS.mirror.defaults.bisectX, false);
  assert.equal(MODIFIER_DEFS.mirror.defaults.clipping, false);

  const mesh = makeBoxMesh();
  const mir = addMeshModifier(mesh, 'mirror', { axisX: true });
  assert.equal(mesh.geometry.triangleCount, 24);

  // Borrar mitad negativa (−X) en el pivote para editar solo +X (sin forzar clipping)
  assert.equal(cutMeshHalfForMirror(mesh, mir.id, 'x', false), true);
  assert.equal(mir.params.clipping, false, 'Al cortar mitad el clipping debe permanecer desactivado por defecto como en Blender');
  assert.ok(mesh._subsurf.baseMesh.verts.every((v) => v.x >= -1e-4), 'La malla base solo debe conservar la mitad +X');
  assert.ok(mesh.geometry.attributes.position.array.length > 0);
  // El espejo sigue reconstruyendo ambos lados (+X y −X)
  const posArr = mesh.geometry.attributes.position.array;
  let hasNeg = false, hasPos = false;
  for (let i = 0; i < posArr.length; i += 3) {
    if (posArr[i] < -0.2) hasNeg = true;
    if (posArr[i] > 0.2) hasPos = true;
  }
  assert.ok(hasNeg && hasPos, 'El espejo debe mostrar ambas mitades tras borrar la mitad base');

  // Con clipping desactivado los vértices del centro pueden separarse libremente
  const base = mesh._subsurf.baseMesh;
  const centerIdx = base.verts.findIndex((v) => Math.abs(v.x) < 1e-4);
  const outerIdx = base.verts.findIndex((v) => v.x > 0.2);
  assert.ok(centerIdx >= 0 && outerIdx >= 0);
  const startLocal = new Map([
    [centerIdx, { x: base.verts[centerIdx].x, y: base.verts[centerIdx].y, z: base.verts[centerIdx].z }],
    [outerIdx, { x: base.verts[outerIdx].x, y: base.verts[outerIdx].y, z: base.verts[outerIdx].z }],
  ]);
  base.verts[centerIdx].x = 0.25;
  base.verts[outerIdx].x = -0.3;
  assert.equal(enforceMirrorClippingOnVerts(base, mesh._modifiers, new Set([centerIdx, outerIdx]), startLocal), false);
  assert.equal(base.verts[centerIdx].x, 0.25, 'Sin clipping el vértice central puede separarse');

  // Clipping real: al activarlo bloquea vértices en el centro y frena los que intentan cruzar a −X
  updateMeshModifier(mesh, mir.id, { clipping: true }, { sync: false });
  assert.equal(enforceMirrorClippingOnVerts(base, mesh._modifiers, new Set([centerIdx, outerIdx]), startLocal), true);
  assert.equal(base.verts[centerIdx].x, 0, 'El vértice central debe quedarse pegado en 0');
  assert.equal(base.verts[outerIdx].x, 0, 'El vértice exterior no debe cruzar al otro lado del eje');

  // Aplicar convierte el espejo en geometría real
  assert.equal(applyMeshModifier(mesh, mir.id), true);
  assert.equal(getMeshModifiers(mesh).length, 0);
  assert.ok(mesh._subsurf.baseMesh.verts.some((v) => v.x < -0.2));
  assert.ok(mesh._subsurf.baseMesh.verts.some((v) => v.x > 0.2));
});

test('Mirror regresiones reales: sin aplastar −X con clipping, costura soldada en corte, aviso de solape y detección de Undo', () => {
  // 1. Con clipping=true y bisectX=false no debe aplastar la mitad negativa a x=0
  const fullBox = makeBoxMesh();
  const mir = addMeshModifier(fullBox, 'mirror', { axisX: true, bisectX: false, clipping: true });
  assert.ok(mir._warning && mir._warning.includes('ambos lados'), 'Debe avisar cuando la malla ya ocupa ambos lados sin Bisect');
  const baseFull = fullBox._subsurf.baseMesh;
  const negIdx = baseFull.verts.findIndex((v) => v.x < -0.2);
  assert.ok(negIdx >= 0);
  baseFull.verts[negIdx].x = -1.5;
  syncMeshSubsurf(fullBox);
  const posArr = fullBox.geometry.attributes.position.array;
  let minX = Infinity, maxX = -Infinity;
  for (let i = 0; i < posArr.length; i += 3) {
    if (posArr[i] < minX) minX = posArr[i];
    if (posArr[i] > maxX) maxX = posArr[i];
  }
  assert.ok(minX <= -1.49 && maxX >= 1.49, 'Mover un vértice en −X debe reflejarse hacia +X en vez de colapsar a 0');

  // 2. Borrar mitad debe soldar la costura central (cubo -> 5 caras, 8 vértices, no 12) y activar Undo
  const beforeCut = snapshotMeshModelingState(fullBox);
  assert.equal(cutMeshHalfForMirror(fullBox, mir.id, 'x', false), true);
  assert.equal(fullBox._subsurf.baseMesh.faces.length, 5);
  assert.equal(fullBox._subsurf.baseMesh.verts.length, 8, 'La costura del corte debe quedar soldada sin vértices duplicados');
  const afterCut = snapshotMeshModelingState(fullBox);
  assert.equal(hasModelingStateChanged(beforeCut, afterCut), true, 'hasModelingStateChanged debe detectar el corte para Undo/Redo');
  assert.equal(mir._warning, '', 'Tras cortar una mitad ya no debe mostrar aviso de solape');

  // 3. Mover un vértice en +X actualiza en vivo el lado −X sin vértices aplastados
  const halfBase = fullBox._subsurf.baseMesh;
  const rightIdx = halfBase.verts.findIndex((v) => v.x > 0.2);
  halfBase.verts[rightIdx].x = 1.8;
  syncMeshSubsurf(fullBox);
  const posAfter = fullBox.geometry.attributes.position.array;
  let minAfter = Infinity, maxAfter = -Infinity;
  for (let i = 0; i < posAfter.length; i += 3) {
    if (posAfter[i] < minAfter) minAfter = posAfter[i];
    if (posAfter[i] > maxAfter) maxAfter = posAfter[i];
  }
  assert.ok(minAfter <= -1.79 && maxAfter >= 1.79, 'Editar +X debe mover el espejo en −X en vivo');
});

test('Mirror en Modo Objeto: actualización en vivo con useWorldOrigin y mirrorObject al mover objetos', () => {
  const scene = new Scene();
  const host = makeBoxMesh();
  host.position.set(2, 0, 0);
  const ref = new Mesh(new BoxGeometry(0.2, 0.2, 0.2), new StandardMaterial());
  ref.id = 'mirror_ref_live';
  ref.position.set(0, 0, 0);
  scene.add(host);
  scene.add(ref);
  registerModifierObjectResolver((id) => (id === ref.id ? ref : null));

  const getWorldBoundsX = (mesh) => {
    mesh.updateWorldMatrix(true, false);
    const e = mesh.matrixWorld.elements;
    const arr = mesh.geometry.attributes.position.array;
    let minX = Infinity, maxX = -Infinity;
    for (let i = 0; i < arr.length; i += 3) {
      const x = arr[i], y = arr[i + 1], z = arr[i + 2];
      const wx = e[0] * x + e[4] * y + e[8] * z + e[12];
      if (wx < minX) minX = wx;
      if (wx > maxX) maxX = wx;
    }
    return { minX, maxX };
  };

  // 1. useWorldOrigin: mover host de x=2 a x=4 debe reflejarse en vivo hacia x=-4
  const mir = addMeshModifier(host, 'mirror', { axisX: true, useWorldOrigin: true, bisectX: false });
  assert.equal(mir._warning, '', 'Cubo en x=2 con Mundo (0,0,0) no debe advertir solape');
  let bb = getWorldBoundsX(host);
  assert.ok(Math.abs(bb.minX - -2.5) < 1e-3 && Math.abs(bb.maxX - 2.5) < 1e-3, `Esperado [-2.5, 2.5], obtuvo [${bb.minX}, ${bb.maxX}]`);

  host.position.set(4, 0, 0);
  assert.equal(syncObjectDependentModifiers(scene), 1);
  bb = getWorldBoundsX(host);
  assert.ok(Math.abs(bb.minX - -4.5) < 1e-3 && Math.abs(bb.maxX - 4.5) < 1e-3, `Tras mover a x=4 esperado [-4.5, 4.5], obtuvo [${bb.minX}, ${bb.maxX}]`);

  // Sin cambios de transform no debe recalcular
  assert.equal(syncObjectDependentModifiers(scene), 0);

  // Rotar el host en Y con useWorldOrigin sigue reflejando en el origen mundial (0,0,0)
  host.rotation.set(0, Math.PI / 2, 0);
  assert.equal(syncObjectDependentModifiers(scene), 1);
  bb = getWorldBoundsX(host);
  assert.ok(Math.abs(bb.minX - -4.5) < 1e-3 && Math.abs(bb.maxX - 4.5) < 1e-3, `Tras rotar en Y esperado [-4.5, 4.5], obtuvo [${bb.minX}, ${bb.maxX}]`);
  host.rotation.set(0, 0, 0);
  assert.equal(syncObjectDependentModifiers(scene), 1);

  // 2. mirrorObject: mover la referencia actualiza el espejo en vivo
  updateMeshModifier(host, mir.id, { useWorldOrigin: false, mirrorObject: ref.id });
  ref.position.set(1, 0, 0);
  assert.equal(syncObjectDependentModifiers(scene), 1);
  bb = getWorldBoundsX(host);
  // Host centered at 4 reflected across 1 => center at -2 (bounds [-2.5, 4.5])
  assert.ok(Math.abs(bb.minX - -2.5) < 1e-3 && Math.abs(bb.maxX - 4.5) < 1e-3, `Ref en x=1 esperado [-2.5, 4.5], obtuvo [${bb.minX}, ${bb.maxX}]`);

  // 3. cutMeshHalfForMirror respeta useWorldOrigin
  const worldCutMesh = makeBoxMesh();
  worldCutMesh.position.set(0.25, 0, 0);
  const mir2 = addMeshModifier(worldCutMesh, 'mirror', { axisX: true, useWorldOrigin: true });
  assert.equal(cutMeshHalfForMirror(worldCutMesh, mir2.id, 'x', false), true);
  assert.ok(worldCutMesh._subsurf.baseMesh.verts.every((v) => v.x + 0.25 >= -1e-3));
});

test('Mirror opciones de visor: ocultar recuadro (showMirrorPlane) y mostrar toda la malla editable (showFullMesh)', () => {
  assert.equal(MODIFIER_DEFS.mirror.defaults.showMirrorPlane, true);
  assert.equal(MODIFIER_DEFS.mirror.defaults.showFullMesh, false);

  const mesh = makeBoxMesh();
  const mir = addMeshModifier(mesh, 'mirror', { axisX: true });
  assert.equal(cutMeshHalfForMirror(mesh, mir.id, 'x', false), true);
  const base = mesh._subsurf.baseMesh;
  assert.equal(base.verts.length, 8);
  assert.equal(base.faces.length, 5);

  // Con showFullMesh desactivado no se genera overlay expandido
  assert.equal(buildMirrorEditOverlay(base, mesh._modifiers, mesh), null);

  // Con showFullMesh activado se expande la mitad reflejada sin duplicar vértices de la costura central
  updateMeshModifier(mesh, mir.id, { showMirrorPlane: false, showFullMesh: true }, { sync: false });
  const overlay = buildMirrorEditOverlay(base, mesh._modifiers, mesh);
  assert.ok(overlay, 'Debe devolver el overlay expandido cuando showFullMesh está activo');
  assert.equal(overlay.realVertCount, 8);
  assert.equal(overlay.verts.length, 12, 'Los 4 vértices en x=0 no deben duplicarse');
  assert.equal(overlay.faces.length, 10, '5 caras reales + 5 caras reflejadas');
  assert.ok(overlay.verts.some((v) => v.x < -0.2), 'Debe incluir vértices en −X');
  assert.ok(overlay.verts.some((v) => v.x > 0.2), 'Debe incluir vértices en +X');
  for (let i = overlay.realVertCount; i < overlay.verts.length; i++) {
    const srcVi = overlay.vertSrc[i];
    assert.ok(srcVi >= 0 && srcVi < overlay.realVertCount);
    assert.ok(Math.abs(overlay.verts[i].x + base.verts[srcVi].x) < 1e-5);
  }
  for (let fi = overlay.realFaceCount; fi < overlay.faces.length; fi++) {
    const srcFi = overlay.faces[fi].srcFace;
    assert.ok(srcFi >= 0 && srcFi < overlay.realFaceCount);
  }
  for (let ei = overlay.realEdgeCount; ei < overlay.edges.length; ei++) {
    const srcEi = overlay.edges[ei].srcEdge;
    assert.ok(srcEi >= 0 && srcEi < overlay.realEdgeCount);
  }

  // Serialización y deserialización conservan ambas opciones
  const raw = serializeModifiersArray(mesh._modifiers);
  const restored = deserializeModifiersArray(raw);
  assert.equal(restored[0].params.showMirrorPlane, false);
  assert.equal(restored[0].params.showFullMesh, true);

  // Multi-eje (X + Y) produce 4 copias de caras
  updateMeshModifier(mesh, mir.id, { axisY: true }, { sync: false });
  const overlayXY = buildMirrorEditOverlay(base, mesh._modifiers, mesh);
  assert.equal(overlayXY.faces.length, 20, 'X + Y debe reflejar a los 4 cuadrantes (5 * 4)');
  assert.ok(overlayXY.verts.some((v) => v.x < -0.2 && v.y < -0.2));

  // Con showInEdit=false no debe construir el overlay en Modo Edición
  setMeshModifierFlag(mesh, mir.id, 'showInEdit', false);
  assert.equal(buildMirrorEditOverlay(base, mesh._modifiers, mesh), null);
  setMeshModifierFlag(mesh, mir.id, 'showInEdit', true);

  // Con useWorldOrigin respeta la posición del objeto en el mundo
  const worldMesh = makeBoxMesh();
  worldMesh.position.set(2, 0, 0);
  addMeshModifier(worldMesh, 'mirror', { axisX: true, useWorldOrigin: true, showFullMesh: true });
  const worldOverlay = buildMirrorEditOverlay(worldMesh._subsurf.baseMesh, worldMesh._modifiers, worldMesh);
  assert.ok(worldOverlay.verts.some((v) => v.x + 2 < -1.4), 'El reflejo en Modo Mundo debe aparecer en x < -1.4');

  // Round-trip de sideSteps para colocar el Gizmo y editar exactamente sobre el lado reflejado clicado
  const mirFaceIdx = worldOverlay.faces.findIndex((_, i) => i >= worldOverlay.realFaceCount);
  assert.ok(mirFaceIdx >= worldOverlay.realFaceCount);
  const mirSideId = worldOverlay.faceSide[mirFaceIdx];
  assert.ok(mirSideId > 0, 'Las caras reflejadas deben tener un sideId > 0');
  const steps = getActiveMirrorSideSteps(worldMesh, worldMesh._subsurf.baseMesh, mirSideId);
  assert.ok(steps && steps.length === 1);
  const realPt = { x: 0.5, y: 0.2, z: -0.3 }; // en mundo es (2.5, 0.2, -0.3)
  const mirPt = applyMirrorSideToPoint(realPt, steps); // en mundo debe ser (-2.5, 0.2, -0.3) => local -4.5
  assert.ok(Math.abs(mirPt.x - -4.5) < 1e-5, `Esperado local -4.5, obtuvo ${mirPt.x}`);
  const backPt = applyMirrorSideInverseToPoint(mirPt, steps);
  assert.ok(Math.abs(backPt.x - realPt.x) < 1e-5 && Math.abs(backPt.y - realPt.y) < 1e-5 && Math.abs(backPt.z - realPt.z) < 1e-5);
  const mirVec = applyMirrorSideToVector({ x: 1, y: 0, z: 0 }, steps);
  assert.ok(Math.abs(mirVec.x - -1) < 1e-5 && Math.abs(mirVec.y) < 1e-5 && Math.abs(mirVec.z) < 1e-5);
  assert.equal(getActiveMirrorSideSteps(worldMesh, worldMesh._subsurf.baseMesh, 0), null);
});

test('Paridad Blender: originObject/axisObject en vivo, Array mergeFirstLast, Boolean CSG y Bevel profile local', () => {
  // 1) simpleDeform (originObject) y screw (axisObject) reaccionan al mover el objeto referencia
  const scene = new Scene();
  const originObj = new Mesh(new BoxGeometry(0.1, 0.1, 0.1), new StandardMaterial());
  originObj.name = 'OriginRef';
  originObj.position.set(0, 0, 0);
  originObj.updateWorldMatrix(true, false);

  const axisObj = new Mesh(new BoxGeometry(0.1, 0.1, 0.1), new StandardMaterial());
  axisObj.name = 'AxisRef';
  axisObj.position.set(1, 0, 0);
  axisObj.updateWorldMatrix(true, false);

  const deformMesh = makeBoxMesh();
  deformMesh.position.set(0, 0, 0);
  deformMesh.updateWorldMatrix(true, false);
  addMeshModifier(deformMesh, 'simpleDeform', {
    mode: 'twist',
    angle: 90,
    axis: 'y',
    originObject: originObj.name,
  });

  const screwMesh = new Mesh(new PlaneGeometry(0.5, 0.5, 1, 1), new StandardMaterial());
  screwMesh.updateWorldMatrix(true, false);
  addMeshModifier(screwMesh, 'screw', {
    axis: 'y',
    angle: 180,
    steps: 6,
    offset: 0.4,
    axisObject: axisObj.name,
  });

  scene.add(originObj, axisObj, deformMesh, screwMesh);
  registerModifierObjectResolver((id) => [originObj, axisObj, deformMesh, screwMesh].find((o) => o.id === id || o.name === id) || null);
  try {
    syncObjectDependentModifiers(scene);
    const beforeDeform = Array.from(deformMesh.geometry.attributes.position.array);
    const beforeScrew = Array.from(screwMesh.geometry.attributes.position.array);

    originObj.position.set(1.5, 0.4, 0);
    originObj.updateWorldMatrix(true, false);
    axisObj.position.set(2.5, 0, 0);
    axisObj.updateWorldMatrix(true, false);

    const updated = syncObjectDependentModifiers(scene);
    assert.ok(updated >= 2, `Deben actualizarse ambos modificadores dependientes (obtuvo ${updated})`);
    const afterDeform = deformMesh.geometry.attributes.position.array;
    const afterScrew = screwMesh.geometry.attributes.position.array;
    assert.ok(beforeDeform.some((v, i) => Math.abs(v - afterDeform[i]) > 1e-4), 'simpleDeform debe actualizarse al mover originObject');
    assert.ok(beforeScrew.some((v, i) => Math.abs(v - afterScrew[i]) > 1e-4), 'screw debe actualizarse al mover axisObject');

    // 2) Array mergeFirstLast sin merge general suelda únicamente la copia 0 con la última
    const baseBox = EditableMesh.fromGeometry(new BoxGeometry(1, 1, 1));
    const closedArr = evaluateModifierStack(baseBox, [{
      id: 'arr1',
      type: 'array',
      enabled: true,
      params: {
        count: 4,
        useRelative: false,
        useConstant: true,
        constantOffset: [0, 0, 0],
        useObjectOffset: false,
        merge: false,
        mergeFirstLast: true,
        mergeDistance: 0.05,
        rotationDeg: [0, 90, 0],
      },
    }]);
    const rawCount = baseBox.verts.length * 4;
    assert.ok(closedArr.mesh.verts.length < rawCount, 'mergeFirstLast debe soldar al menos la costura entre copia 0 y la última');
    assert.ok(closedArr.mesh.verts.length > baseBox.verts.length * 2, 'mergeFirstLast no debe soldar todas las copias intermedias entre sí');

    // 3) Boolean difference / intersect con objeto cortador desplazado
    const host = makeBoxMesh();
    host.position.set(0, 0, 0);
    host.updateWorldMatrix(true, false);
    const cutter = new Mesh(new BoxGeometry(1, 1, 1), new StandardMaterial());
    cutter.name = 'CutterBox';
    cutter.position.set(0.45, 0.05, 0);
    cutter.rotation.set(0, 0.25, 0);
    cutter.updateWorldMatrix(true, false);

    registerModifierObjectResolver((id) => (id === cutter.id || id === cutter.name ? cutter : null));
    const hostEm = EditableMesh.fromGeometry(host.geometry);
    const diffRes = evaluateModifierStack(hostEm, [{
      id: 'bool_diff',
      type: 'boolean',
      enabled: true,
      params: { operation: 'difference', targetObject: cutter.name },
    }], { hostObject: host });
    assert.ok(diffRes.mesh.verts.length > 0 && diffRes.mesh.faces.length > 0, 'Boolean difference debe devolver geometría no vacía');
    assert.ok(!diffRes.mesh.verts.some((v) => !Number.isFinite(v.x) || !Number.isFinite(v.y) || !Number.isFinite(v.z)));

    const intRes = evaluateModifierStack(hostEm, [{
      id: 'bool_int',
      type: 'boolean',
      enabled: true,
      params: { operation: 'intersect', targetObject: cutter.name },
    }], { hostObject: host });
    assert.ok(intRes.mesh.verts.length > 0 && intRes.mesh.faces.length > 0, 'Boolean intersect debe devolver geometría no vacía');
    assert.ok(!intRes.mesh.verts.some((v) => !Number.isFinite(v.x) || !Number.isFinite(v.y) || !Number.isFinite(v.z)));

    // 4) Bevel profile desplaza localmente hacia afuera (> 0.5) vs hacia adentro (< 0.5)
    const bevelBase = EditableMesh.fromGeometry(new BoxGeometry(1, 1, 1));
    const profMid = evaluateModifierStack(bevelBase, [{
      id: 'bev_mid', type: 'bevel', enabled: true, params: { width: 0.15, segments: 2, profile: 0.5 },
    }]).mesh;
    const profHigh = evaluateModifierStack(bevelBase, [{
      id: 'bev_hi', type: 'bevel', enabled: true, params: { width: 0.15, segments: 2, profile: 0.9 },
    }]).mesh;
    const profLow = evaluateModifierStack(bevelBase, [{
      id: 'bev_lo', type: 'bevel', enabled: true, params: { width: 0.15, segments: 2, profile: 0.1 },
    }]).mesh;
    const avgRadius = (m) => m.verts.reduce((s, v) => s + Math.hypot(v.x, v.y, v.z), 0) / m.verts.length;
    assert.ok(avgRadius(profHigh) > avgRadius(profMid), 'Bevel profile > 0.5 debe abombar hacia afuera');
    assert.ok(avgRadius(profLow) < avgRadius(profMid), 'Bevel profile < 0.5 debe ahuecar hacia adentro');
  } finally {
    registerModifierObjectResolver(null);
  }
});


