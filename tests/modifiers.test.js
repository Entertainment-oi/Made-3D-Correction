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

function makePlaneMesh() {
  return new Mesh(new PlaneGeometry(2, 2, 4, 4), new StandardMaterial());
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

test('evaluateModifierStack ejecuta los 15 modificadores sin errores ni NaN', () => {
  const boxEm = EditableMesh.fromGeometry(new BoxGeometry(1, 1, 1), { reconstructQuads: true });
  const planeEm = EditableMesh.fromGeometry(new PlaneGeometry(2, 2, 4, 4), { reconstructQuads: true });
  const types = Object.keys(MODIFIER_DEFS);
  assert.ok(types.length >= 15);

  for (const type of types) {
    const base = type === 'solidify' || type === 'screw' || type === 'wave' ? planeEm : boxEm;
    const mod = {
      id: `t_${type}`,
      type,
      name: MODIFIER_DEFS[type].label,
      enabled: true,
      params: { ...MODIFIER_DEFS[type].defaults },
    };
    const res = evaluateModifierStack(base, [mod]);
    assert.ok(res.mesh.verts.length > 0, `${type} debe generar vértices`);
    assert.ok(res.mesh.faces.length > 0, `${type} debe generar caras`);
    for (const v of res.mesh.verts) {
      assert.ok(Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z), `${type} generó NaN`);
    }
  }
});

test('Mirror, Solidify, Array y Wireframe generan la topología esperada', () => {
  const boxEm = EditableMesh.fromGeometry(new BoxGeometry(1, 1, 1), { reconstructQuads: true });
  const planeEm = EditableMesh.fromGeometry(new PlaneGeometry(2, 2, 1, 1), { reconstructQuads: true });

  // Mirror X sobre un cubo (bisecta x>=0 y refleja)
  const mirrorRes = evaluateModifierStack(boxEm, [
    { id: 'm', type: 'mirror', enabled: true, params: { axisX: true, bisectX: true, merge: true, mergeDistance: 0.01 } },
  ]);
  assert.ok(mirrorRes.mesh.verts.some((v) => v.x < -0.1));
  assert.ok(mirrorRes.mesh.verts.some((v) => v.x > 0.1));

  // Solidify sobre un plano 1x1 crea 2 caras + 4 bordes = 6 caras
  const solidRes = evaluateModifierStack(planeEm, [
    { id: 's', type: 'solidify', enabled: true, params: { thickness: 0.2, offset: -1, fillRim: true } },
  ]);
  assert.equal(solidRes.mesh.faces.length, 6);

  // Array count=4 cuadruplica triángulos
  const arrayRes = evaluateModifierStack(boxEm, [
    { id: 'a', type: 'array', enabled: true, params: { count: 4, useRelative: true, relativeX: 1.2 } },
  ]);
  assert.equal(arrayRes.triangleCount, 12 * 4);

  // Array respeta límite seguro móvil
  const hugeBase = EditableMesh.fromGeometry(new PlaneGeometry(1, 1, 40, 40), { reconstructQuads: false });
  const clampedRes = evaluateModifierStack(hugeBase, [
    { id: 'ac', type: 'array', enabled: true, params: { count: 24, useRelative: true, relativeX: 1.1 } },
  ]);
  assert.ok(clampedRes.triangleCount <= MAX_MODIFIER_TRIS);
  assert.ok(clampedRes.warnings.length > 0);

  // Wireframe reemplaza caras por tubos de 4 lados por cada arista
  const wfRes = evaluateModifierStack(boxEm, [
    { id: 'w', type: 'wireframe', enabled: true, params: { thickness: 0.04, replaceOriginal: true } },
  ]);
  assert.equal(wfRes.mesh.faces.length, 12 * 4); // cubo tiene 12 aristas * 4 quads
});

test('Pila no destructiva: agregar, mover, duplicar, ocultar, aplicar, undo/redo, clonar y serializar', () => {
  const mesh = makeBoxMesh();
  const baseTris = mesh.geometry.triangleCount;
  assert.equal(baseTris, 12);

  const beforeAdd = snapshotMeshModelingState(mesh);
  const arr = addMeshModifier(mesh, 'array', { count: 3, relativeX: 1.2 });
  assert.equal(getMeshModifiers(mesh).length, 1);
  assert.equal(mesh.geometry.triangleCount, 36);

  const sub = addMeshModifier(mesh, 'subsurf', { level: 1 });
  assert.equal(getMeshModifiers(mesh).length, 2);
  assert.ok(mesh.geometry.triangleCount > 36);

  // Ocultar subsurf vuelve a 36 tris
  toggleMeshModifier(mesh, sub.id, false);
  assert.equal(mesh.geometry.triangleCount, 36);
  toggleMeshModifier(mesh, sub.id, true);

  // Reordenar pila
  assert.equal(moveMeshModifier(mesh, sub.id, -1), true);
  assert.equal(getMeshModifiers(mesh)[0].id, sub.id);

  // Actualizar parámetro
  const beforeUpdate = snapshotMeshModelingState(mesh);
  updateMeshModifier(mesh, arr.id, { count: 2 });
  const afterUpdate = snapshotMeshModelingState(mesh);
  assert.equal(hasModelingStateChanged(beforeUpdate, afterUpdate), true);

  // Undo / Redo con snapshot
  restoreMeshModelingState(mesh, beforeUpdate);
  assert.equal(getMeshModifiers(mesh)[1].params.count, 3);
  restoreMeshModelingState(mesh, beforeAdd);
  assert.equal(getMeshModifiers(mesh).length, 0);
  assert.equal(mesh.geometry.triangleCount, 12);
  restoreMeshModelingState(mesh, afterUpdate);
  assert.equal(getMeshModifiers(mesh).length, 2);

  // Duplicar y eliminar
  const dup = duplicateMeshModifier(mesh, arr.id);
  assert.ok(dup);
  assert.equal(getMeshModifiers(mesh).length, 3);
  assert.equal(removeMeshModifier(mesh, dup.id), true);
  assert.equal(getMeshModifiers(mesh).length, 2);

  // Clonar estado hacia otro Mesh
  const copy = makeBoxMesh();
  cloneSubsurfState(mesh, copy);
  assert.equal(getMeshModifiers(copy).length, 2);
  assert.equal(copy.geometry.triangleCount, mesh.geometry.triangleCount);

  // Serializar / deserializar
  const raw = serializeModifiersArray(mesh._modifiers);
  const restored = deserializeModifiersArray(JSON.parse(JSON.stringify(raw)));
  assert.equal(restored.length, 2);
  assert.equal(restored[0].type, 'subsurf');
  assert.equal(restored[1].type, 'array');

  // Aplicar parcial (solo el primero)
  assert.equal(applyMeshModifier(mesh, sub.id), true);
  assert.equal(getMeshModifiers(mesh).length, 1);
  assert.equal(getMeshModifiers(mesh)[0].type, 'array');

  // Aplicar todo
  const trisBeforeApplyAll = mesh.geometry.triangleCount;
  assert.equal(applyAllMeshModifiers(mesh), true);
  assert.equal(getMeshModifiers(mesh).length, 0);
  assert.equal(mesh.geometry.triangleCount, trisBeforeApplyAll);
});
