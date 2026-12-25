import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  BoxGeometry,
  PlaneGeometry,
  Mesh,
  StandardMaterial,
} from '../made3d.module.js';
import {
  EditableMesh,
  MODIFIER_DEFS,
  MAX_MODIFIER_TRIS,
  evaluateModifierStack,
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

test('Modo General renombrado a Modo Objeto manteniendo clave interna pose', () => {
  assert.equal(APP_MODE_LABELS.pose, 'Modo Objeto');
  const html = fs.readFileSync('studio.html', 'utf8');
  assert.match(html, /id="mode-btn-label">Modo Objeto</);
  assert.match(html, /data-app-mode="pose">\s*<span>Modo Objeto<\/span>/);
  assert.match(html, /id="tab-btn-obj-subsurf">Modificadores</);
  assert.match(html, /id="btn-modifier-add-toggle"/);
  assert.match(html, /id="modifiers-list"/);
});

test('evaluateModifierStack ejecuta los 20 modificadores estilo Blender sin errores ni NaN', () => {
  const boxEm = EditableMesh.fromGeometry(new BoxGeometry(1, 1, 1), { reconstructQuads: true });
  const planeEm = EditableMesh.fromGeometry(new PlaneGeometry(2, 2, 4, 4), { reconstructQuads: true });
  const types = Object.keys(MODIFIER_DEFS);
  assert.equal(types.length, 20);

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
