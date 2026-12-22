import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene, Object3D, Mesh, CylinderGeometry, StandardMaterial } from '../made3d.module.js';
import {
  applyHydraulicAssembly,
  collectHydraulicAssemblies,
  evaluateSceneConstraints,
  resetWaypointTracking,
  captureConstraintUndoSnapshot,
  applyConstraintUndoSnapshot,
  addNodeConstraint,
  normalizeWaypointRole,
  serializeConstraintsData,
  deserializeConstraintsData,
  getPickableConstraintMarkers,
  drawConstraintsOverlay,
  getOrCreateJointHandle,
  syncConstraintFromJointHandle,
  clearJointHandles,
} from '../src/modules/rigging.js';
import { PerspectiveCamera } from '../made3d.module.js';
import { createBlankProjectSceneData } from '../editor/project/serializer/templates.js';
import { restoreProjectSceneData } from '../editor/project/serializer/sceneGraph.js';

const node = (parent, x = 0, y = 0, z = 0) => {
  const n = new Object3D();
  n.position.set(x, y, z);
  parent.add(n);
  return n;
};
const worldPos = (n) => {
  n.updateMatrixWorld(true);
  const e = n.matrixWorld.elements;
  return [e[12], e[13], e[14]];
};
const dist = (a, b) => Math.hypot(...worldPos(a).map((v, i) => v - worldPos(b)[i]));
const joint = (type, n) => ({ type, node: n, axisDir: [0, 0, 1] });
const rig = (scene, a, b, joints = [], stages = []) =>
  applyHydraulicAssembly(
    { anchorA: a, anchorB: b, intermediates: stages, joints, useMinDist: true, minDist: 1, useMaxDist: true, maxDist: 2.5 },
    scene
  );

test('seleccionar el R2 no reacomoda un extremo que se dejó fuera de línea', () => {
  const scene = new Scene();
  const a = node(scene);
  const b = node(scene, 0, 1.7, 0);
  rig(scene, a, b, [joint('R', a), joint('R2', b)]);
  a.position.set(0.3, 0.1, 0.4);
  evaluateSceneConstraints(scene, { selected: a });
  const before = worldPos(b);
  evaluateSceneConstraints(scene, { selected: b });
  assert.deepEqual(worldPos(b), before);
  assert.deepEqual(worldPos(a).map((v) => +v.toFixed(5)), [0.3, 0.1, 0.4]);
});

for (const mode of ['mover', 'rotar']) {
  test(`objeto con 2 pistones se detiene en el tope al ${mode}`, () => {
    const scene = new Scene();
    const a1 = node(scene, -1, 0, 0);
    const a2 = node(scene, 1, 0, 0);
    const platform = node(scene, 0, 1.7, 0);
    const b1 = node(platform, -1, 0, 0);
    const b2 = node(platform, 1, 0, 0);
    rig(scene, a1, b1, [joint('R2', a1), joint('R2', b1)]);
    rig(scene, a2, b2, [joint('R2', a2), joint('R2', b2)]);
    evaluateSceneConstraints(scene, { selected: platform });
    for (let k = 1; k <= 40; k++) {
      if (mode === 'mover') platform.position.set(0, 1.7 + k * 0.1, 0);
      else platform.rotation.z = k * 0.08;
      evaluateSceneConstraints(scene, { selected: platform });
      for (const [a, b] of [[a1, b1], [a2, b2]]) {
        const d = dist(a, b);
        assert.ok(d >= 0.99 && d <= 2.51, `paso ${k}: ${d}`);
      }
    }
  });
}

test('el máximo se limita al largo real de las piezas', () => {
  const scene = new Scene();
  const a = node(scene);
  const b = node(scene, 0, 1.2, 0);
  const tube = () => {
    const geo = new CylinderGeometry(0.1, 0.1, 0.8, 8);
    const pos = geo.attributes.position.array;
    for (let i = 1; i < pos.length; i += 3) pos[i] += 0.4;
    const m = new Mesh(geo, new StandardMaterial({}));
    scene.add(m);
    return m;
  };
  const stages = [tube(), tube()];
  rig(scene, a, b, [], stages);
  assert.ok(stages[0].userData.constraints[0].maxDist <= 1.56);
});

test('la plantilla hidráulica trae el motor animado', () => {
  const data = createBlankProjectSceneData('hydraulic');
  assert.equal(data.clips.length, 1);
  assert.equal(data.clips[0].tracks.length, 1);
});

test('girar el cigüeñal mueve el pistón', () => {
  const scene = new Scene();
  const crank = node(scene);
  const piston = node(scene);
  addNodeConstraint(piston, 'crank', { target: crank, crankRadius: 0.2, rodLength: 0.7, rigRole: 'piston' });
  evaluateSceneConstraints(scene);
  assert.ok(Math.abs(piston.position.y - 0.9) < 1e-5);
  crank.rotation.set(Math.PI, 0, 0);
  evaluateSceneConstraints(scene);
  assert.ok(Math.abs(piston.position.y - 0.5) < 1e-5);
});

test('Punto (P) en modo Estirar resto amplía el límite y arrastra B una sola vez', () => {
  const scene = new Scene();
  const a = node(scene, 0, 0, 0);
  const p = node(scene, 0, 1, 0);
  p.isHydraulicWaypoint = true;
  const b = node(scene, 0, 2, 0);
  const wp = { role: 'P', node: p, moveMode: 'stretch', linkedTargets: [b], axisDir: [0, 0, 1], lockAxes: false };
  applyHydraulicAssembly(
    {
      rigId: 'rig_wp_p_stretch',
      name: 'Con Punto Estirar',
      anchorA: a,
      anchorB: b,
      intermediates: [],
      waypoints: [wp],
      chainOrder: [
        { kind: 'A', node: a },
        { kind: 'P', node: p, wp },
        { kind: 'B', node: b },
      ],
      joints: [],
      useMinDist: false,
      useMaxDist: false,
    },
    scene
  );

  evaluateSceneConstraints(scene);
  p.position.set(0, 1.6, 0);
  evaluateSceneConstraints(scene, { selected: p });

  const cWp = p.userData.constraints.find((c) => c.type === 'waypoint');
  assert.ok(cWp);
  assert.ok(Math.abs(cWp.maxDist - 1.6) < 1e-4, `maxDist esperado ~1.6, obtenido ${cWp.maxDist}`);
  assert.ok(Math.abs(worldPos(b)[1] - 2.6) < 1e-4, `B debe moverse exactamente una vez a ~2.6, obtenido ${worldPos(b)[1]}`);

  b.position.set(0, 4.5, 0);
  evaluateSceneConstraints(scene, { selected: b });
  assert.ok(dist(p, b) <= cWp.maxDist + 0.02, `B no debe exceder el máximo desde P (${dist(p, b)} > ${cWp.maxDist})`);
});

test('Punto (P) en modo Congelar resto solo mueve sus objetos vinculados y deja libre lo demás', () => {
  const scene = new Scene();
  const a = node(scene, 0, 0, 0);
  const mFree = node(scene, 0, 0.5, 0);
  const mLinked = node(scene, 0, 1.2, 0);
  const p = node(scene, 0, 1.0, 0);
  p.isHydraulicWaypoint = true;
  const b = node(scene, 0, 2.0, 0);
  const wp = { role: 'P', node: p, moveMode: 'freeze', linkedTargets: [mLinked], axisDir: [0, 0, 1], lockAxes: false };
  applyHydraulicAssembly(
    {
      rigId: 'rig_wp_p_freeze',
      name: 'Con Punto Congelar',
      anchorA: a,
      anchorB: b,
      intermediates: [mFree, mLinked],
      waypoints: [wp],
      chainOrder: [
        { kind: 'A', node: a },
        { kind: 'M', node: mFree },
        { kind: 'P', node: p, wp },
        { kind: 'M', node: mLinked },
        { kind: 'B', node: b },
      ],
      joints: [],
      useMinDist: false,
      useMaxDist: false,
    },
    scene
  );

  // El intermedio vinculado a P NO debe recibir un pistón que pelee con P
  assert.equal((mLinked.userData?.constraints || []).filter((c) => c.type === 'piston').length, 0);

  evaluateSceneConstraints(scene);
  const freeBefore = worldPos(mFree)[1];
  const bBefore = worldPos(b)[1];

  // Subir P +0.5 -> solo P y mLinked suben; B queda congelado y maxDist se actualiza a 1.5
  p.position.set(0, 1.5, 0);
  evaluateSceneConstraints(scene, { selected: p });

  const cWp = p.userData.constraints.find((c) => c.type === 'waypoint');
  assert.ok(Math.abs(cWp.maxDist - 1.5) < 1e-4);
  assert.ok(Math.abs(worldPos(mLinked)[1] - 1.7) < 1e-4, `mLinked debe subir con P a ~1.7, obtenido ${worldPos(mLinked)[1]}`);
  assert.ok(Math.abs(worldPos(b)[1] - bBefore) < 1e-4, `B no debe moverse en modo freeze, obtenido ${worldPos(b)[1]}`);
  assert.ok(Math.abs(worldPos(mFree)[1] - freeBefore) > 0.1 || Math.abs(worldPos(mFree)[1] - freeBefore) < 1.0);

  // Ahora B sí puede jalarse hasta el nuevo límite ampliado desde P
  b.position.set(0, 2.9, 0);
  evaluateSceneConstraints(scene, { selected: b });
  assert.ok(Math.abs(worldPos(b)[1] - 2.9) < 0.02, `B debe alcanzar el nuevo máximo, obtenido ${worldPos(b)[1]}`);
});

test('RINT (1 eje) normaliza legado INT y se dobla solo en su eje al estirarse al máximo', () => {
  assert.equal(normalizeWaypointRole('INT'), 'RINT');
  assert.equal(normalizeWaypointRole('INT2'), 'RINT2');
  assert.equal(normalizeWaypointRole('P'), 'P');

  const scene = new Scene();
  const a = node(scene, 0, 0, 0);
  const rintNode = node(scene, 0, 1, 0);
  rintNode.isHydraulicWaypoint = true;
  const b = node(scene, 0, 2, 0);
  const wp = { role: 'RINT', node: rintNode, axisDir: [0, 0, 1], lockAxes: true };
  applyHydraulicAssembly(
    {
      rigId: 'rig_wp_rint',
      name: 'Con RINT',
      anchorA: a,
      anchorB: b,
      intermediates: [],
      waypoints: [wp],
      chainOrder: [
        { kind: 'A', node: a },
        { kind: 'RINT', node: rintNode, wp },
        { kind: 'B', node: b },
      ],
      joints: [],
      useMinDist: false,
      useMaxDist: false,
    },
    scene
  );

  evaluateSceneConstraints(scene);
  rintNode.position.set(0, 0.8, 0);
  evaluateSceneConstraints(scene, { selected: rintNode });
  const cWp = rintNode.userData.constraints.find((c) => c.type === 'waypoint');
  assert.equal(cWp.rigRole, 'RINT');

  rintNode.rotation.set(0.5, 0.4, 0.3);
  evaluateSceneConstraints(scene, { selected: rintNode });
  assert.ok(Math.abs(rintNode.rotation.x) < 1e-3);
  assert.ok(Math.abs(rintNode.rotation.y) < 1e-3);
  assert.ok(Math.abs(rintNode.rotation.z) > 0.2);

  rintNode.position.set(0, 1.0, 0);
  evaluateSceneConstraints(scene, { selected: rintNode });
  b.position.set(0.7, 1.7, 0.6);
  evaluateSceneConstraints(scene, { selected: b });
  assert.equal(cWp._isExtended, true);
  const posB = worldPos(b);
  assert.ok(Math.abs(posB[2]) < 1e-3);
  assert.ok(Math.abs(posB[0]) > 0.2);
});

test('RINT2 (libre) permite doblarse libremente en 3D al estirarse al máximo', () => {
  const scene = new Scene();
  const a = node(scene, 0, 0, 0);
  const rint2 = node(scene, 0, 1, 0);
  rint2.isHydraulicWaypoint = true;
  const b = node(scene, 0, 2, 0);
  const wp = { role: 'RINT2', node: rint2, axisDir: [0, 0, 1], lockAxes: false };
  applyHydraulicAssembly(
    {
      rigId: 'rig_wp_rint2',
      name: 'Con RINT2',
      anchorA: a,
      anchorB: b,
      intermediates: [],
      waypoints: [wp],
      chainOrder: [
        { kind: 'A', node: a },
        { kind: 'RINT2', node: rint2, wp },
        { kind: 'B', node: b },
      ],
      joints: [],
      useMinDist: false,
      useMaxDist: false,
    },
    scene
  );

  evaluateSceneConstraints(scene);
  rint2.position.set(0, 1.0, 0);
  evaluateSceneConstraints(scene, { selected: rint2 });
  b.position.set(0.6, 1.6, 0.5);
  evaluateSceneConstraints(scene, { selected: b });

  const cWp = rint2.userData.constraints.find((c) => c.type === 'waypoint');
  assert.equal(cWp._isExtended, true);
  const posB = worldPos(b);
  assert.ok(Math.abs(posB[0]) > 0.2 && Math.abs(posB[2]) > 0.2);
});

test('cadena multi-segmento [A, M1, RINT, M2, B] sobrevive collectHydraulicAssemblies y serialización con linkedTargets', () => {
  const scene = new Scene();
  const a = node(scene, 0, 0, 0);
  const m1 = node(scene, 0, 0.5, 0);
  const wpNode = node(scene, 0, 1, 0);
  wpNode.isHydraulicWaypoint = true;
  const m2 = node(scene, 0, 1.5, 0);
  const b = node(scene, 0, 2, 0);

  const wp = { role: 'RINT', node: wpNode, moveMode: 'stretch', linkedTargets: [b], axisDir: [1, 0, 0], lockAxes: true };
  applyHydraulicAssembly(
    {
      rigId: 'rig_multi',
      name: 'Multi Seg',
      anchorA: a,
      anchorB: b,
      intermediates: [m1, m2],
      waypoints: [wp],
      chainOrder: [
        { kind: 'A', node: a },
        { kind: 'M', node: m1 },
        { kind: 'RINT', node: wpNode, wp },
        { kind: 'M', node: m2 },
        { kind: 'B', node: b },
      ],
      joints: [],
      useMinDist: false,
      useMaxDist: false,
    },
    scene
  );

  const rigs = collectHydraulicAssemblies(scene);
  assert.equal(rigs.length, 1);
  assert.equal(rigs[0].waypoints[0].role, 'RINT');
  assert.equal(rigs[0].waypoints[0].moveMode, 'stretch');
  assert.equal(rigs[0].waypoints[0].linkedTargets[0], b);

  const nodeToUid = new Map([[a, 'u_a'], [m1, 'u_m1'], [wpNode, 'u_wp'], [m2, 'u_m2'], [b, 'u_b']]);
  const getUid = (n) => nodeToUid.get(n) || null;
  const serializedByUid = new Map();
  for (const [n, uid] of nodeToUid.entries()) {
    const raw = serializeConstraintsData(n.userData.constraints, getUid);
    if (raw) serializedByUid.set(uid, raw);
  }

  const scene2 = new Scene();
  const a2 = node(scene2, 0, 0, 0);
  const m12 = node(scene2, 0, 0.5, 0);
  const wp2 = node(scene2, 0, 1, 0);
  wp2.isHydraulicWaypoint = true;
  const m22 = node(scene2, 0, 1.5, 0);
  const b2 = node(scene2, 0, 2, 0);
  const uidToNode2 = new Map([['u_a', a2], ['u_m1', m12], ['u_wp', wp2], ['u_m2', m22], ['u_b', b2]]);
  for (const [uid, raw] of serializedByUid.entries()) {
    const list = deserializeConstraintsData(raw, uidToNode2);
    if (list) uidToNode2.get(uid).userData.constraints = list;
  }
  const rigs2 = collectHydraulicAssemblies(scene2);
  assert.equal(rigs2.length, 1);
  assert.equal(rigs2[0].waypoints[0].role, 'RINT');
  assert.equal(rigs2[0].waypoints[0].moveMode, 'stretch');
  assert.equal(rigs2[0].waypoints[0].linkedTargets[0], b2);
});

test('marcadores P / RINT / R / R2 están ocultos hasta seleccionarlos y se mueven con proxy handle', () => {
  const scene = new Scene();
  const cam = new PerspectiveCamera(50, 1, 0.1, 100);
  cam.position.set(0, 1, 6);
  cam.lookAt(0, 1, 0);
  cam.updateMatrixWorld(true);
  cam.updateViewMatrix();

  const a = node(scene, 0, 0, 0);
  const b = node(scene, 0, 2, 0);
  const p = node(scene, 0, 1, 0);
  p.isHydraulicWaypoint = true;
  rig(scene, a, b, [joint('R', a)]);

  // Sin selección: ocultos (limpio en el visor)
  const hiddenMarkers = getPickableConstraintMarkers(cam, scene, 800, 600);
  assert.equal(hiddenMarkers.length, 0);

  // Al seleccionar el punto p: aparece p
  const wpMarkers = getPickableConstraintMarkers(cam, scene, 800, 600, { selected: p });
  assert.ok(wpMarkers.some((m) => m.kind === 'waypoint' && m.node === p));

  // Al seleccionar a: aparece el marcador R de su hidráulico
  const rigMarkers = getPickableConstraintMarkers(cam, scene, 800, 600, { selected: a });
  const rMarker = rigMarkers.find((m) => m.kind === 'joint' && m.owner === a);
  assert.ok(rMarker, 'el marcador R debe ser seleccionable al seleccionar su rig');

  const handle = getOrCreateJointHandle(a, rMarker.jointRef, scene);
  assert.equal(handle.isHydraulicJointHandle, true);
  assert.equal(handle.isMesh, undefined);
  handle.position.set(0.35, 0.4, 0.1);
  syncConstraintFromJointHandle(handle);
  assert.ok(Math.abs(rMarker.jointRef.localOffset[0] - 0.35) < 1e-3);
  assert.ok(Math.abs(rMarker.jointRef.localOffset[1] - 0.4) < 1e-3);
  clearJointHandles(scene);
});

test('mover A hacia arriba contrae suavemente y nunca traspasa el punto P ni los modelos', () => {
  const scene = new Scene();
  const a = node(scene, 0, 0, 0);
  const m1 = new Mesh(new CylinderGeometry(0.1, 0.1, 0.8, 12), new StandardMaterial({ color: 0xffffff }));
  m1.position.set(0, 0.5, 0);
  scene.add(m1);
  const p = node(scene, 0, 1.5, 0);
  p.isHydraulicWaypoint = true;
  const b = node(scene, 0, 3.0, 0);

  applyHydraulicAssembly(
    {
      rigId: 'rig_antipass',
      name: 'Anti traspaso',
      anchorA: a,
      anchorB: b,
      intermediates: [m1],
      waypoints: [{ role: 'P', node: p, moveMode: 'freeze', useMinDist: true, minDist: 0.6, useMaxDist: true, maxDist: 2.0 }],
      chainOrder: [
        { kind: 'A', node: a },
        { kind: 'M', node: m1 },
        { kind: 'P', node: p },
        { kind: 'B', node: b },
      ],
      joints: [],
      useMinDist: true,
      minDist: 1.2,
      useMaxDist: true,
      maxDist: 4.0,
    },
    scene,
    { preservePositions: true }
  );

  // Contracción válida: A sube de 0 a 0.5 (distancia 1.0 >= 0.6)
  a.position.set(0, 0.5, 0);
  evaluateSceneConstraints(scene, { selected: a });
  assert.ok(Math.abs(worldPos(a)[1] - 0.5) < 1e-3);
  assert.ok(Math.abs(worldPos(p)[1] - 1.5) < 1e-3);

  // Intento de traspasar P: A sube a 2.8 (> P en 1.5) -> frenado estrictamente en 1.5 - 0.6 = 0.9
  a.position.set(0, 2.8, 0);
  evaluateSceneConstraints(scene, { selected: a });
  assert.ok(worldPos(a)[1] <= 0.9 + 1e-3, `A traspasó P: y=${worldPos(a)[1]}`);
  assert.ok(Math.abs(worldPos(a)[1] - 0.9) < 1e-3);
});

test('deshacer/rehacer de hidráulicos restaura piezas vinculadas y límite máximo dinámico', () => {
  const scene = new Scene();
  const a = node(scene, 0, 0, 0);
  const p = node(scene, 0, 1.0, 0);
  p.isHydraulicWaypoint = true;
  const collar = node(scene, 0, 1.0, 0);
  const b = node(scene, 0, 2.0, 0);

  applyHydraulicAssembly(
    {
      rigId: 'rig_undo',
      name: 'Undo test',
      anchorA: a,
      anchorB: b,
      intermediates: [],
      waypoints: [{ role: 'P', node: p, moveMode: 'freeze', linkedTargets: [collar], useMaxDist: true, maxDist: 1.0 }],
      chainOrder: [
        { kind: 'A', node: a },
        { kind: 'P', node: p },
        { kind: 'B', node: b },
      ],
      joints: [],
      useMinDist: false,
      useMaxDist: true,
      maxDist: 2.0,
    },
    scene,
    { preservePositions: true }
  );

  const before = captureConstraintUndoSnapshot(scene);
  const cWp = p.userData.constraints.find((c) => c.type === 'waypoint');

  p.position.set(0, 2.2, 0);
  evaluateSceneConstraints(scene, { selected: p });
  assert.ok(Math.abs(worldPos(collar)[1] - 2.2) < 1e-3);
  assert.ok(cWp.maxDist >= 2.19);
  const after = captureConstraintUndoSnapshot(scene);

  // Deshacer
  applyConstraintUndoSnapshot(before, scene);
  assert.ok(Math.abs(worldPos(p)[1] - 1.0) < 1e-3);
  assert.ok(Math.abs(worldPos(collar)[1] - 1.0) < 1e-3);
  assert.ok(cWp.maxDist <= 1.05);

  // Rehacer
  applyConstraintUndoSnapshot(after, scene);
  assert.ok(Math.abs(worldPos(p)[1] - 2.2) < 1e-3);
  assert.ok(Math.abs(worldPos(collar)[1] - 2.2) < 1e-3);
  assert.ok(cWp.maxDist >= 2.19);
  assert.ok(resetWaypointTracking(scene) >= 1);
});

test('la plantilla hidráulica actualizada incluye estaciones P, RINT y RINT2 funcionales', () => {
  const data = createBlankProjectSceneData('hydraulic');
  const roles = new Set();
  const wpPistons = new Map();
  const plainPistons = new Map();
  const jointsByRig = new Map();
  const wpCountByRig = new Map();
  const walk = (nodes) => {
    for (const n of nodes || []) {
      if (n.isHydraulicWaypoint) roles.add(n.waypointRole);
      for (const c of n.constraints || []) {
        if (c.type === 'waypoint') {
          roles.add(c.rigRole);
          wpCountByRig.set(c.rigId, (wpCountByRig.get(c.rigId) || 0) + 1);
        }
        if (c.type === 'piston' && c.rigRole === 'segment_intermediate') {
          const arr = wpPistons.get(c.rigId) || [];
          arr.push(c);
          wpPistons.set(c.rigId, arr);
        }
        if (c.type === 'piston' && c.rigRole === 'intermediate') {
          const arr = plainPistons.get(c.rigId) || [];
          arr.push(c);
          plainPistons.set(c.rigId, arr);
        }
        if (c.rigRole === 'joint' && c.rigId) {
          const arr = jointsByRig.get(c.rigId) || [];
          arr.push(c.type === 'hinge' ? 'R' : c.type === 'ball' ? 'R2' : c.type);
          jointsByRig.set(c.rigId, arr);
        }
      }
      walk(n.children);
    }
  };
  walk(data.nodes || data.scene?.nodes || []);
  assert.ok(roles.has('P'), 'falta estación P');
  assert.ok(roles.has('RINT'), 'falta estación RINT');
  assert.ok(roles.has('RINT2'), 'falta estación RINT2');
  const endPairs = [
    { id: 'none', count: 0 },
    { id: 'r', count: 1 },
    { id: 'r2', count: 1 },
    { id: 'rr', count: 2 },
    { id: 'r2r2', count: 2 },
    { id: 'rr2', count: 2 },
  ];
  const wpCombos = [
    { id: '0', count: 0 },
    { id: 'p', count: 1 },
    { id: 'rint', count: 1 },
    { id: 'rint2', count: 1 },
    { id: 'print', count: 2 },
    { id: 'print2', count: 2 },
    { id: 'rr12', count: 2 },
    { id: 'all', count: 3 },
  ];
  for (const ep of endPairs) {
    for (const wc of wpCombos) {
      const rigId = `tpl_hyd_mx_${ep.id}_${wc.id}`;
      assert.equal(wpCountByRig.get(rigId) || 0, wc.count, `${rigId} debe tener ${wc.count} puntos intermedios`);
      const stages = wc.count === 0 ? plainPistons.get(rigId) || [] : wpPistons.get(rigId) || [];
      assert.equal(stages.length, 3 * (wc.count + 1), `${rigId} debe tener ${3 * (wc.count + 1)} etapas`);
      assert.equal((jointsByRig.get(rigId) || []).length, ep.count, `${rigId} debe tener ${ep.count} articulaciones R/R2`);
    }
  }
  assert.equal(wpCountByRig.get('tpl_hyd_multi_dbl_rint'), 2, 'Estación 53 debe tener 2 RINT en 1 sola restricción');
  assert.equal(wpCountByRig.get('tpl_hyd_multi_dbl_rint2'), 2, 'Estación 54 debe tener 2 RINT2 en 1 sola restricción');
  assert.equal(wpCountByRig.get('tpl_hyd_multi_triple'), 3, 'Estación 55 debe tener 3 puntos en 1 sola restricción');
  assert.equal(wpCountByRig.get('tpl_hyd_sep_combo'), 1, 'Estación 56 debe tener 1 separador P');
  assert.equal(wpCountByRig.get('tpl_hyd_rint_cross'), 2, 'Estación 57 debe tener RINT Z + X');
  assert.equal(wpCountByRig.get('tpl_hyd_multi_quad'), 4, 'Estación 58 debe tener 4 puntos en 1 sola restricción');
  for (const [rigId, list] of wpPistons.entries()) {
    if (rigId === 'tpl_hyd_sep_combo') {
      assert.equal(list.length, 2, 'Estación 56 debe tener M1 inferior y M3 superior');
      assert.ok(list.some((c) => c.stayPutBelowSeparator && !c.rideWithSeparator), 'M1 debe quedar sujeto al tope inferior');
      assert.ok(list.some((c) => c.rideWithSeparator), 'M3 debe subir/bajar con el separador P');
      continue;
    }
    const wpCount = wpCountByRig.get(rigId) || 0;
    const expectedStages = 3 * (wpCount + 1);
    assert.equal(list.length, expectedStages, `${rigId} debe tener ${expectedStages} etapas telescópicas continuas (3 por segmento)`);
    assert.ok(list.some((c) => c.slide === 0 && !c.flip), `${rigId} debe tener base en slide 0`);
    assert.ok(list.some((c) => c.slide === 0.5 && !c.flip), `${rigId} debe tener camisa intermedia en slide 0.5`);
    assert.ok(list.some((c) => c.slide === 1 && c.flip), `${rigId} debe tener vástago en slide 1 flip`);
  }
  assert.equal(data.clips.length, 1, 'debe conservar el motor animado');
});

test('RINT y RINT2 se doblan sin trabarse al máximo y no se devuelven al soltar', () => {
  for (const role of ['RINT', 'RINT2']) {
    const scene = new Scene();
    const a = node(scene, 0, 0.22, 0);
    const wpNode = node(scene, 0, 1.32, 0);
    wpNode.isHydraulicWaypoint = true;
    const b = node(scene, 0, 2.42, 0);
    applyHydraulicAssembly(
      {
        rigId: `rig_bend_${role}`,
        name: `Bend ${role}`,
        anchorA: a,
        anchorB: b,
        intermediates: [],
        waypoints: [{ role, node: wpNode, axisDir: [0, 0, 1], moveMode: 'freeze', useMinDist: true, minDist: 0.82, useMaxDist: true, maxDist: 1.38 }],
        chainOrder: [
          { kind: 'A', node: a },
          { kind: role, node: wpNode },
          { kind: 'B', node: b },
        ],
        joints: [],
        useMinDist: true,
        minDist: 1.64,
        useMaxDist: true,
        maxDist: 2.76,
      },
      scene,
      { preservePositions: false }
    );

    const cWp = wpNode.userData.constraints.find((c) => c.type === 'waypoint');

    // 1) Estirar B al máximo (distancia Segmento 2 = 1.38, aunque Segmento 1 siga en 1.10)
    b.position.set(0, 2.70, 0);
    evaluateSceneConstraints(scene, { selected: b });
    assert.equal(cWp._isExtended, true, `${role} debe habilitar doblez al llegar al máximo del segmento`);

    // 2) Doblar B lateralmente ~60° (baja totalDist respecto a la recta)
    b.position.set(1.15, 1.95, 0);
    evaluateSceneConstraints(scene, { selected: b });
    const bentX = worldPos(b)[0];
    assert.ok(bentX > 0.9, `${role} no debe devolverse a la línea recta al doblar (x=${bentX})`);

    // 3) Para RINT2, doblar incluso más allá de 90° (hacia abajo respecto al punto)
    if (role === 'RINT2') {
      b.position.set(0.95, 0.85, 0.5);
      evaluateSceneConstraints(scene, { selected: b });
      assert.ok(worldPos(b)[0] > 0.7 && worldPos(b)[1] < 1.0, 'RINT2 debe girar libremente más allá de 90°');
      assert.ok(worldPos(b)[2] > 0.25, 'RINT2 debe girar libremente en Z');
    }

    // 4) Soltar selección y re-evaluar varios frames: no debe reacomodarse ni devolverse
    const beforeRelease = worldPos(b);
    for (let i = 0; i < 4; i++) {
      evaluateSceneConstraints(scene, { selected: null });
    }
    const afterRelease = worldPos(b);
    assert.ok(Math.abs(afterRelease[0] - beforeRelease[0]) < 1e-3, `${role} se movió en X al soltar`);
    assert.ok(Math.abs(afterRelease[1] - beforeRelease[1]) < 1e-3, `${role} se movió en Y al soltar`);
    assert.ok(Math.abs(afterRelease[2] - beforeRelease[2]) < 1e-3, `${role} se movió en Z al soltar`);
  }
});

test('pistón telescópico con RINT/RINT2 se encoge todo (incluido el punto) y solo rota al salir al máximo', () => {
  for (const role of ['RINT', 'RINT2']) {
    const scene = new Scene();
    const a = node(scene, 0, 0.22, 0);
    const wpNode = node(scene, 0, 1.32, 0);
    wpNode.isHydraulicWaypoint = true;
    const collar = node(scene, 0, 1.32, 0);
    const b = node(scene, 0, 2.42, 0);

    const makeTube = (len, centered = false) => {
      const geo = new CylinderGeometry(0.1, 0.1, len, 8);
      if (!centered) {
        const pos = geo.attributes.position.array;
        for (let i = 1; i < pos.length; i += 3) pos[i] += len * 0.5;
      }
      geo.computeBoundingBox();
      const m = new Mesh(geo, new StandardMaterial({}));
      scene.add(m);
      return m;
    };

    const s1 = makeTube(0.78, false);
    const s2 = makeTube(0.78, true);
    const s3 = makeTube(0.78, false);
    const s4 = makeTube(0.78, false);
    const s5 = makeTube(0.78, true);
    const s6 = makeTube(0.78, false);

    applyHydraulicAssembly(
      {
        rigId: `rig_tele_single_${role}`,
        name: `Tele ${role}`,
        anchorA: a,
        anchorB: b,
        intermediates: [s1, s2, s3, s4, s5, s6],
        waypoints: [
          {
            role,
            node: wpNode,
            linkedTargets: [collar],
            axisDir: [0, 0, 1],
            moveMode: 'freeze',
            telescoping: true,
            useMinDist: true,
            minDist: 0.05,
            minNextDist: 0.05,
            useMaxDist: true,
            maxDist: 1.38,
            maxNextDist: 1.38,
          },
        ],
        chainOrder: [
          { kind: 'A', node: a },
          { kind: 'M', node: s1 },
          { kind: 'M', node: s2 },
          { kind: 'M', node: s3 },
          { kind: role, node: wpNode },
          { kind: 'M', node: s4 },
          { kind: 'M', node: s5 },
          { kind: 'M', node: s6 },
          { kind: 'B', node: b },
        ],
        telescoping: true,
        joints: [],
        useMinDist: true,
        minDist: 0.78,
        useMaxDist: true,
        maxDist: 2.76,
      },
      scene,
      { preservePositions: false }
    );

    const cWp = wpNode.userData.constraints.find((c) => c.type === 'waypoint');

    // 1) Empujar B hacia abajo: encoge TODO como un solo pistón (B baja hasta el borde del barril y RINT + collar se meten adentro)
    b.position.set(0, 0.50, 0);
    evaluateSceneConstraints(scene, { selected: b });
    assert.ok(worldPos(b)[1] <= 1.02 && worldPos(b)[1] >= 0.99, `${role}: B debe quedar al ras del barril (y=${worldPos(b)[1]})`);
    assert.ok(worldPos(wpNode)[1] <= 1.00, `${role}: el punto debe meterse adentro del barril (y=${worldPos(wpNode)[1]})`);
    assert.ok(Math.abs(worldPos(collar)[1] - worldPos(wpNode)[1]) < 1e-2, `${role}: el collar vinculado debe bajar junto con el punto`);
    for (const [idx, m] of [s1, s2, s3, s4, s5, s6].entries()) {
      const my = worldPos(m)[1];
      const bb = m.geometry.boundingBox;
      const bottom = my + bb.min.y;
      assert.ok(bottom >= 0.21, `${role}: etapa ${idx + 1} traspasó el piso (bottom=${bottom})`);
    }
    assert.equal(cWp._isExtended, false, `${role}: encogido NO debe poder rotar`);
    wpNode.rotation.set(0.3, 0.2, 0.5);
    evaluateSceneConstraints(scene, { selected: wpNode });
    assert.ok(Math.abs(wpNode.rotation.z) < 1e-3, `${role}: no debe rotar mientras está encogido`);

    // 2) Sacarlo parcialmente (aún NO llega al máximo 1.38): sigue bloqueado
    b.position.set(0, 1.35, 0);
    evaluateSceneConstraints(scene, { selected: b });
    assert.ok(worldPos(wpNode)[1] - 0.22 < 1.35, `${role}: aún no debe llegar al máximo`);
    assert.equal(cWp._isExtended, false, `${role}: no debe rotar antes de salir al máximo`);
    b.position.set(0.5, 1.35, 0.3);
    evaluateSceneConstraints(scene, { selected: b });
    assert.ok(Math.abs(worldPos(b)[0]) < 1e-3, `${role}: no debe doblarse antes del máximo`);

    // 3) Aunque el punto (y su collar) ya llegó a 1.60, si el modelo superior (s4 len=0.78) aún NO sale todo, NO debe doblarse
    b.position.set(0, 1.80, 0);
    evaluateSceneConstraints(scene, { selected: b });
    assert.ok(Math.abs(worldPos(wpNode)[1] - 1.60) < 0.02, `${role}: el punto debe salir primero hasta su máximo (y=${worldPos(wpNode)[1]})`);
    assert.ok(Math.abs(worldPos(collar)[1] - worldPos(wpNode)[1]) < 1e-2, `${role}: el collar debe salir junto al punto`);
    assert.equal(cWp._isExtended, false, `${role}: NO debe doblarse mientras s4 sigue parcialmente adentro`);
    b.position.set(0.8, 1.80, role === 'RINT2' ? 0.3 : 0);
    evaluateSceneConstraints(scene, { selected: b });
    assert.ok(Math.abs(worldPos(b)[0]) < 1e-3, `${role}: no debe doblarse trampeando de lado dentro del barril`);
    wpNode.rotation.set(0, 0, 0.4);
    evaluateSceneConstraints(scene, { selected: wpNode });
    assert.ok(Math.abs(wpNode.rotation.z) < 1e-3, `${role}: no debe rotar manualmente mientras s4 no ha salido completo`);

    // 4) Estirar hasta que TODO el modelo superior salga (y >= 1.60 + 0.78 = 2.38): AHORA SÍ pivota en RINT/RINT2
    b.position.set(0, 2.42, 0);
    evaluateSceneConstraints(scene, { selected: b });
    assert.equal(cWp._isExtended, true, `${role}: debe desbloquear rotación cuando TODO el modelo salió`);
    assert.equal(cWp._isAligned, true, `${role}: recto debe marcarse alineado (línea verde)`);

    // Doblar lateralmente y comprobar que RINT/RINT2 es el pivote exacto (base de s4 pegada a wp)
    b.position.set(0.7, 2.1, role === 'RINT2' ? 0.4 : 0);
    evaluateSceneConstraints(scene, { selected: b });
    assert.ok(worldPos(b)[0] > 0.5, `${role}: debe doblarse una vez que salió todo el modelo`);
    assert.equal(cWp._isAligned, false, `${role}: doblado debe marcarse desalineado (línea naranja)`);
    const wpBent = worldPos(wpNode);
    const s4Pos = worldPos(s4);
    const s4Dist = Math.hypot(s4Pos[0] - wpBent[0], s4Pos[1] - wpBent[1], s4Pos[2] - wpBent[2]);
    assert.ok(s4Dist < 1e-2, `${role}: la base de s4 debe pivotar exactamente en ${role} (dist=${s4Dist})`);
    if (role === 'RINT2') {
      assert.ok(worldPos(b)[2] > 0.2, 'RINT2 debe doblarse también en Z');
    }

    // 5) Mini-imán más corto: ~4.4° NO debe atraparse, pero ~2.0° sí encaja perfectamente recto y pone _isAligned=true
    b.position.set(0.06, 2.42, role === 'RINT2' ? 0.02 : 0);
    evaluateSceneConstraints(scene, { selected: b });
    assert.ok(Math.abs(worldPos(b)[0]) > 0.03, `${role}: con el imán corto, ~4.4° debe seguir libre`);
    b.position.set(0.025, 2.42, role === 'RINT2' ? 0.01 : 0);
    evaluateSceneConstraints(scene, { selected: b });
    assert.ok(Math.abs(worldPos(b)[0]) < 1e-3, `${role}: mini-imán debe alinear X a 0`);
    assert.ok(Math.abs(worldPos(b)[2]) < 1e-3, `${role}: mini-imán debe alinear Z a 0`);
    assert.equal(cWp._isAligned, true, `${role}: tras el imán debe marcarse alineado (verde)`);

    // 6) Rotar wpNode directamente usa wpNode como pivote exacto para un vinculado con offset y para B
    collar.position.set(0.3, worldPos(wpNode)[1], 0);
    evaluateSceneConstraints(scene, { selected: null });
    const collarBefore = worldPos(collar);
    const wpCenter = worldPos(wpNode);
    const distBefore = Math.hypot(collarBefore[0] - wpCenter[0], collarBefore[1] - wpCenter[1], collarBefore[2] - wpCenter[2]);
    wpNode.rotation.set(0, 0, 0.5);
    evaluateSceneConstraints(scene, { selected: wpNode });
    const collarAfter = worldPos(collar);
    const distAfter = Math.hypot(collarAfter[0] - wpCenter[0], collarAfter[1] - wpCenter[1], collarAfter[2] - wpCenter[2]);
    assert.ok(Math.abs(distAfter - distBefore) < 1e-2, `${role}: vinculado debe conservar radio respecto al pivote`);
    assert.ok(Math.abs(collarAfter[1] - collarBefore[1]) > 0.1, `${role}: vinculado debe rotar alrededor del pivote ${role}`);
    assert.ok(Math.abs(worldPos(b)[0]) > 0.25, `${role}: B también debe pivotar alrededor de ${role}`);
  }
});

test('1 sola restricción soporta 2 o 3 RINT/RINT2 encadenados (encoger todo, salir en orden, pivotar y mini-imán)', () => {
  const scene = new Scene();
  const a = node(scene, 0, 0.22, 0);
  const wp1 = node(scene, 0, 1.27, 0);
  wp1.isHydraulicWaypoint = true;
  const wp2 = node(scene, 0, 2.27, 0);
  wp2.isHydraulicWaypoint = true;
  const collar1 = node(scene, 0, 1.27, 0);
  const collar2 = node(scene, 0, 2.27, 0);
  const b = node(scene, 0, 3.22, 0);

  const makeTube = (len, centered = false) => {
    const geo = new CylinderGeometry(0.1, 0.1, len, 8);
    if (!centered) {
      const pos = geo.attributes.position.array;
      for (let i = 1; i < pos.length; i += 3) pos[i] += len * 0.5;
    }
    geo.computeBoundingBox();
    const m = new Mesh(geo, new StandardMaterial({}));
    scene.add(m);
    return m;
  };

  const stages = [
    makeTube(0.78, false), makeTube(0.78, true), makeTube(0.78, false),
    makeTube(0.74, false), makeTube(0.74, true), makeTube(0.74, false),
    makeTube(0.7, false), makeTube(0.7, true), makeTube(0.7, false),
  ];

  applyHydraulicAssembly(
    {
      rigId: 'rig_multi_rint_2',
      name: 'Multi 2 RINT',
      anchorA: a,
      anchorB: b,
      intermediates: stages,
      waypoints: [
        { role: 'RINT', node: wp1, linkedTargets: [collar1], axisDir: [0, 0, 1], moveMode: 'freeze', telescoping: true, useMinDist: true, minDist: 0.05, minNextDist: 0.05, useMaxDist: true, maxDist: 1.38, maxNextDist: 1.32 },
        { role: 'RINT2', node: wp2, linkedTargets: [collar2], moveMode: 'freeze', telescoping: true, useMinDist: true, minDist: 0.05, minNextDist: 0.05, useMaxDist: true, maxDist: 1.32, maxNextDist: 1.24 },
      ],
      chainOrder: [
        { kind: 'A', node: a },
        { kind: 'M', node: stages[0] }, { kind: 'M', node: stages[1] }, { kind: 'M', node: stages[2] },
        { kind: 'RINT', node: wp1 },
        { kind: 'M', node: stages[3] }, { kind: 'M', node: stages[4] }, { kind: 'M', node: stages[5] },
        { kind: 'RINT2', node: wp2 },
        { kind: 'M', node: stages[6] }, { kind: 'M', node: stages[7] }, { kind: 'M', node: stages[8] },
        { kind: 'B', node: b },
      ],
      telescoping: true,
      useMinDist: true,
      minDist: 0.78,
      useMaxDist: true,
      maxDist: 3.94,
    },
    scene,
    { preservePositions: false }
  );

  const c1 = wp1.userData.constraints.find((c) => c.type === 'waypoint');
  const c2 = wp2.userData.constraints.find((c) => c.type === 'waypoint');

  // 1) Empujar B hacia abajo: encoge TODO (B, wp2, wp1, collares y 9 etapas) adentro del barril sin traspasar el piso
  b.position.set(0, 0.5, 0);
  evaluateSceneConstraints(scene, { selected: b });
  assert.ok(worldPos(wp1)[1] <= 1.01, `wp1 debe meterse en el barril (y=${worldPos(wp1)[1]})`);
  assert.ok(worldPos(wp2)[1] <= 1.08, `wp2 debe bajar junto al barril (y=${worldPos(wp2)[1]})`);
  assert.ok(Math.abs(worldPos(collar1)[1] - worldPos(wp1)[1]) < 1e-2);
  assert.ok(Math.abs(worldPos(collar2)[1] - worldPos(wp2)[1]) < 1e-2);
  assert.equal(c1._isExtended, false);
  assert.equal(c2._isExtended, false);
  for (const [idx, m] of stages.entries()) {
    const bottom = worldPos(m)[1] + m.geometry.boundingBox.min.y;
    assert.ok(bottom >= 0.21, `etapa ${idx + 1} traspasó el piso (bottom=${bottom})`);
  }

  // 2) Estirar parcialmente: wp1 sale primero al máximo (1.38 -> y=1.60), wp2 aún no sale -> ambos bloqueados
  b.position.set(0, 2.0, 0);
  evaluateSceneConstraints(scene, { selected: b });
  assert.ok(Math.abs(worldPos(wp1)[1] - 1.60) < 0.02, `wp1 debe salir primero a 1.60 (y=${worldPos(wp1)[1]})`);
  assert.equal(c2._isExtended, false, 'wp2 NO debe doblarse antes de salir todo');

  // 3) Estirar hasta que wp1 (1.60), wp2 (2.92) y el tramo final (0.70 -> y=3.62) salgan completos
  b.position.set(0, 3.66, 0);
  evaluateSceneConstraints(scene, { selected: b });
  assert.ok(Math.abs(worldPos(wp1)[1] - 1.60) < 0.02);
  assert.ok(Math.abs(worldPos(wp2)[1] - 2.92) < 0.02);
  assert.equal(c2._isExtended, true, 'wp2 debe desbloquear rotación cuando todo salió');
  assert.equal(c2._isAligned, true);

  // 4) Doblar B en 3D: AMBOS puntos (wp1 RINT y wp2 RINT2) se doblan aplicando sus propias reglas (IK CCD)
  const r1BeforeBend = Math.hypot(worldPos(wp2)[0] - worldPos(wp1)[0], worldPos(wp2)[1] - worldPos(wp1)[1], worldPos(wp2)[2] - worldPos(wp1)[2]);
  const r2BeforeBend = Math.hypot(worldPos(b)[0] - worldPos(wp2)[0], worldPos(b)[1] - worldPos(wp2)[1], worldPos(b)[2] - worldPos(wp2)[2]);
  b.position.set(1.45, 2.75, 0.35);
  evaluateSceneConstraints(scene, { selected: b });
  assert.ok(worldPos(b)[0] > 0.8 && worldPos(b)[2] > 0.15, `B debe doblarse en 3D (pos=${worldPos(b)})`);
  assert.ok(Math.abs(worldPos(wp2)[0]) > 0.15, `wp1 (RINT) también debe doblarse al mover B (wp2.x=${worldPos(wp2)[0]})`);
  assert.ok(Math.abs(worldPos(wp2)[2]) < 1e-3, `wp1 (RINT) debe respetar su eje Z y no salirse en Z (wp2.z=${worldPos(wp2)[2]})`);
  assert.equal(c1._isAligned, false, 'wp1 debe marcarse doblado (naranja)');
  assert.equal(c2._isAligned, false, 'wp2 debe marcarse doblado (naranja)');
  const r1AfterBend = Math.hypot(worldPos(wp2)[0] - worldPos(wp1)[0], worldPos(wp2)[1] - worldPos(wp1)[1], worldPos(wp2)[2] - worldPos(wp1)[2]);
  const r2AfterBend = Math.hypot(worldPos(b)[0] - worldPos(wp2)[0], worldPos(b)[1] - worldPos(wp2)[1], worldPos(b)[2] - worldPos(wp2)[2]);
  assert.ok(Math.abs(r1AfterBend - r1BeforeBend) < 1e-2, 'wp1->wp2 debe conservar su largo exacto en el pivote');
  assert.ok(Math.abs(r2AfterBend - r2BeforeBend) < 1e-2, 'wp2->B debe conservar su largo exacto en el pivote');

  // 5) Mini-imán: acercar B a la recta alinea toda la cadena en X y Z (verde)
  b.position.set(0.05, 3.66, 0.02);
  evaluateSceneConstraints(scene, { selected: b });
  assert.ok(Math.abs(worldPos(b)[0]) < 1e-3, 'mini-imán multi debe alinear X');
  assert.ok(Math.abs(worldPos(b)[2]) < 1e-3, 'mini-imán multi debe alinear Z');
  assert.equal(c1._isAligned, true);
  assert.equal(c2._isAligned, true);

  // 6) Rotar wp1 directamente pivota wp2, collar2 y B alrededor de wp1
  const wp1C = worldPos(wp1);
  const wp2Before = worldPos(wp2);
  const rBefore = Math.hypot(wp2Before[0] - wp1C[0], wp2Before[1] - wp1C[1], wp2Before[2] - wp1C[2]);
  wp1.rotation.set(0, 0, 0.5);
  evaluateSceneConstraints(scene, { selected: wp1 });
  const wp2After = worldPos(wp2);
  const rAfter = Math.hypot(wp2After[0] - wp1C[0], wp2After[1] - wp1C[1], wp2After[2] - wp1C[2]);
  assert.ok(Math.abs(rAfter - rBefore) < 1e-2, 'wp2 debe conservar su radio al pivotar en wp1');
  assert.ok(Math.abs(wp2After[0] - wp2Before[0]) > 0.3, 'wp2 debe girar alrededor de wp1');
  assert.ok(Math.abs(worldPos(b)[0]) > 0.5, 'B debe girar junto con toda la cadena alrededor de wp1');

  // 7) Los puntos guardados RINT/RINT2 solo se muestran/seleccionan cuando el modelo (o una pieza del rig) está seleccionado
  const cam = new PerspectiveCamera(50, 1, 0.1, 100);
  cam.position.set(0, 2, 10);
  cam.lookAt(0, 2, 0);
  cam.updateMatrixWorld(true);
  cam.updateViewMatrix();
  const unselectedMarkers = getPickableConstraintMarkers(cam, scene, 800, 600, { selected: null });
  assert.equal(unselectedMarkers.some((m) => m.kind === 'waypoint' && (m.node === wp1 || m.node === wp2)), false, 'RINT/RINT2 deben permanecer ocultos si el modelo no está seleccionado');
  const modelSelectedMarkers = getPickableConstraintMarkers(cam, scene, 800, 600, { selected: stages[0] });
  assert.ok(modelSelectedMarkers.some((m) => m.kind === 'waypoint' && m.node === wp1), 'wp1 (RINT) debe mostrarse/seleccionarse al elegir el modelo');
  assert.ok(modelSelectedMarkers.some((m) => m.kind === 'waypoint' && m.node === wp2), 'wp2 (RINT2) debe mostrarse/seleccionarse al elegir el modelo');

  // 8) Mover wp2 solo cuando wp1 está libre gira wp1 (y su collar) como pivote exacto
  const collar1Before = worldPos(collar1);
  const wp2Cur = worldPos(wp2);
  wp2.position.set(wp2Cur[0] + 0.35, wp2Cur[1] - 0.15, wp2Cur[2]);
  evaluateSceneConstraints(scene, { selected: wp2 });
  assert.ok(Math.abs(worldPos(wp2)[0] - wp2Cur[0]) > 0.1, 'wp2 debe poder moverse solo');
  const collar1After = worldPos(collar1);
  assert.ok(
    Math.hypot(collar1After[0] - collar1Before[0], collar1After[1] - collar1Before[1]) < 1e-2,
    'el pivote wp1/collar1 debe mantenerse centrado en wp1'
  );
  assert.ok(Math.abs(wp1.rotation.z - 0.5) > 0.05, 'mover wp2 solo debe rotar wp1 (el pivote padre) de forma coherente');
  // 9) Mover wp1 solo (deslizar en eje de A) arrastra collar1, wp2 y B sin soltarlos
  const wp1YBefore = worldPos(wp1)[1];
  const wp2YBefore = worldPos(wp2)[1];
  wp1.position.set(wp1C[0], wp1YBefore - 0.4, wp1C[2]);
  evaluateSceneConstraints(scene, { selected: wp1 });
  assert.ok(Math.abs(worldPos(wp1)[1] - (wp1YBefore - 0.4)) < 1e-2, 'wp1 debe deslizar solo por el eje de A');
  assert.ok(worldPos(wp2)[1] < wp2YBefore - 0.25, 'al bajar wp1 solo debe bajar wp2 junto con él');
});

test('arrastrar B cruzando cerca del eje vertical no aplana bruscamente un brazo doblado', () => {
  const scene = new Scene();
  const a = node(scene, 0, 0.22, 0);
  const wp1 = node(scene, 0, 1.27, 0);
  wp1.isHydraulicWaypoint = true;
  const wp2 = node(scene, 0, 2.27, 0);
  wp2.isHydraulicWaypoint = true;
  const b = node(scene, 0, 3.22, 0);

  const makeTube = (len, centered = false) => {
    const geo = new CylinderGeometry(0.1, 0.1, len, 8);
    if (!centered) {
      const pos = geo.attributes.position.array;
      for (let i = 1; i < pos.length; i += 3) pos[i] += len * 0.5;
    }
    geo.computeBoundingBox();
    const m = new Mesh(geo, new StandardMaterial({}));
    scene.add(m);
    return m;
  };
  const stages = [
    makeTube(0.78, false), makeTube(0.78, true), makeTube(0.78, false),
    makeTube(0.74, false), makeTube(0.74, true), makeTube(0.74, false),
    makeTube(0.7, false), makeTube(0.7, true), makeTube(0.7, false),
  ];

  applyHydraulicAssembly(
    {
      rigId: 'rig_multi_smooth',
      name: 'Multi Smooth',
      anchorA: a,
      anchorB: b,
      intermediates: stages,
      waypoints: [
        { role: 'RINT', node: wp1, axisDir: [0, 0, 1], moveMode: 'freeze', telescoping: true, useMinDist: true, minDist: 0.05, minNextDist: 0.05, useMaxDist: true, maxDist: 1.38, maxNextDist: 1.32 },
        { role: 'RINT2', node: wp2, moveMode: 'freeze', telescoping: true, useMinDist: true, minDist: 0.05, minNextDist: 0.05, useMaxDist: true, maxDist: 1.32, maxNextDist: 1.24 },
      ],
      chainOrder: [
        { kind: 'A', node: a },
        { kind: 'M', node: stages[0] }, { kind: 'M', node: stages[1] }, { kind: 'M', node: stages[2] },
        { kind: 'RINT', node: wp1 },
        { kind: 'M', node: stages[3] }, { kind: 'M', node: stages[4] }, { kind: 'M', node: stages[5] },
        { kind: 'RINT2', node: wp2 },
        { kind: 'M', node: stages[6] }, { kind: 'M', node: stages[7] }, { kind: 'M', node: stages[8] },
        { kind: 'B', node: b },
      ],
      telescoping: true,
      useMinDist: true,
      minDist: 0.78,
      useMaxDist: true,
      maxDist: 3.94,
    },
    scene,
    { preservePositions: false }
  );

  const c1 = wp1.userData.constraints.find((c) => c.type === 'waypoint');
  const c2 = wp2.userData.constraints.find((c) => c.type === 'waypoint');

  // Extender completamente (0.22 + 1.38 + 1.32 + 1.24 = 4.16) y doblar bastante
  b.position.set(0, 4.16, 0);
  evaluateSceneConstraints(scene, { selected: b });
  b.position.set(1.2, 2.5, 0);
  evaluateSceneConstraints(scene, { selected: b });
  assert.equal(c1._isAligned, false);
  assert.equal(c2._isAligned, false);

  // Acercar B sobre el eje vertical pero todavía doblado (altura 2.4 < alcance ~3.4) -> NO debe aplastarse de golpe a recto
  b.position.set(0.05, 2.4, 0);
  evaluateSceneConstraints(scene, { selected: b });
  assert.ok(Math.abs(worldPos(wp2)[0]) > 0.2, `no debe enderezar bruscamente al cruzar cerca de X=0 estando doblado (wp2.x=${worldPos(wp2)[0]})`);
});

test('el gizmo Mover en hidráulicos alinea Y al eje del pistón (incluso a 45°) y estabiliza X/Z sin voltear derecha/izquierda', async () => {
  const { GizmoRenderer2D } = await import('../src/gizmo/GizmoRenderer2D.js');
  const scene = new Scene();
  const a = node(scene, 0, 0, 0);
  const wp = node(scene, 0, 1, 0);
  wp.isHydraulicWaypoint = true;
  const b = node(scene, 0, 2, 0);
  applyHydraulicAssembly(
    {
      rigId: 'rig_gizmo_smart',
      name: 'Gizmo smart',
      anchorA: a,
      anchorB: b,
      intermediates: [],
      waypoints: [{ role: 'RINT', node: wp, axisDir: [0, 0, 1], moveMode: 'freeze' }],
      chainOrder: [{ kind: 'A', node: a }, { kind: 'RINT', node: wp }, { kind: 'B', node: b }],
      joints: [],
    },
    scene,
    { preservePositions: true }
  );

  const cam = new PerspectiveCamera(50, 1, 0.1, 100);
  cam.position.set(0, 1, 6);
  cam.lookAt(0, 1, 0);
  cam.updateMatrixWorld(true);
  cam.updateViewMatrix();

  const renderer2d = new GizmoRenderer2D();
  const makeGizmo = (obj, mode, space = 'local') => ({
    objects: [obj],
    _space: space,
    _mode: mode,
    editPivot: false,
    camera: cam,
    W: 800,
    H: 600,
    size: 120,
    selectionRoot: scene,
    _sceneRoot: () => scene,
  });

  // 1) Torre inclinada a 45°: Y debe apuntar exacto a lo largo del pistón (para poder meterlo con -Y) y +X sigue a la derecha
  wp.position.set(Math.SQRT1_2, Math.SQRT1_2, 0);
  b.position.set(Math.SQRT2, Math.SQRT2, 0);
  wp.rotation.z = -Math.PI / 4;
  b.rotation.z = -Math.PI / 4;
  const f45B = renderer2d.computeFrame(makeGizmo(b, 'translate', 'local'));
  assert.ok(Math.abs(f45B.ax.p.x - Math.SQRT1_2) < 1e-3 && Math.abs(f45B.ax.p.y - Math.SQRT1_2) < 1e-3, 'Pistón en B a 45° debe seguir el eje del pistón');
  assert.ok(f45B.ax.x.x > 0.5, 'X de mundo queda fija');
  const f45Wp = renderer2d.computeFrame(makeGizmo(wp, 'translate', 'local'));
  assert.ok(Math.abs(f45Wp.ax.p.x - Math.SQRT1_2) < 1e-3 && Math.abs(f45Wp.ax.p.y - Math.SQRT1_2) < 1e-3, 'Pistón en RINT a 45° debe seguir el eje del pistón');

  // 2) Brazo doblado ~155° (antes X+ se invertía hacia la izquierda): Y sigue el tramo real y +X se mantiene hacia la derecha
  const ang155 = (155 * Math.PI) / 180;
  b.position.set(wp.position.x - Math.sin(ang155), wp.position.y + Math.cos(ang155), 0);
  b.rotation.z = ang155;
  wp.rotation.z = ang155;
  const f155B = renderer2d.computeFrame(makeGizmo(b, 'translate', 'local'));
  assert.ok(f155B.ax.p.y < -0.8, 'Pistón en B doblado a 155° debe seguir la dirección real de la barra');
  assert.ok(f155B.ax.x.x > 0.5, '+X en B doblado a 155° NO debe invertirse hacia la izquierda');

  // 3) Si el usuario elige explícitamente modo Mundo: respeta ejes puros del mundo
  assert.ok(Math.abs(f155B.ax.y.y - 1) < 1e-6 && Math.abs(f155B.ax.x.x - 1) < 1e-6, 'las flechas de mundo no rotan con la barra');
  const fWorld = renderer2d.computeFrame(makeGizmo(b, 'translate', 'world'));
  assert.ok(fWorld.ax.x.x > 0.999 && Math.abs(fWorld.ax.y.y - 1) < 1e-4, 'modo Mundo debe respetar ejes globales');

  // 4) En modo Rotar sobre RINT y en objetos normales: conserva espacio local puro
  const fWpRot = renderer2d.computeFrame(makeGizmo(wp, 'rotate', 'local'));
  assert.ok(fWpRot.ax.x.x < -0.8, 'Rotar RINT debe conservar sus ejes locales');
  const normalCube = node(scene, 2, 1, 0);
  normalCube.rotation.z = ang155;
  const fNormal = renderer2d.computeFrame(makeGizmo(normalCube, 'translate', 'local'));
  assert.ok(fNormal.ax.x.x < -0.8, 'un objeto normal debe conservar el espacio local');
});

test('tocar el cubo superior (Cabezal) de una torre hidráulica selecciona el punto B incluso sin pickTarget serializado', async () => {
  const { Picker } = await import('../src/picking/Picker.js');
  const { BoxGeometry } = await import('../made3d.module.js');
  const scene = new Scene();
  const a = node(scene, 0, 0, 0);
  const wp = node(scene, 0, 1, 0);
  wp.isHydraulicWaypoint = true;
  const b = node(scene, 0, 2, 0);
  const head = new Mesh(new BoxGeometry(0.4, 0.3, 0.4), new StandardMaterial({}));
  head.name = 'Cabezal (RINT)';
  head.position.set(0, 0.15, 0);
  // Sin pickTarget (simula proyecto recargado desde JSON)
  b.add(head);

  applyHydraulicAssembly(
    {
      rigId: 'rig_head_pick',
      name: 'Head pick',
      anchorA: a,
      anchorB: b,
      intermediates: [],
      waypoints: [{ role: 'RINT', node: wp, axisDir: [0, 0, 1], moveMode: 'freeze' }],
      chainOrder: [{ kind: 'A', node: a }, { kind: 'RINT', node: wp }, { kind: 'B', node: b }],
      joints: [],
    },
    scene,
    { preservePositions: true }
  );

  const cam = new PerspectiveCamera(50, 1, 0.1, 100);
  cam.position.set(0, 2.15, 5);
  cam.lookAt(0, 2.15, 0);
  cam.updateMatrixWorld(true);
  cam.updateViewMatrix();

  const picker = new Picker();
  picker.setSize(800, 600);
  const hit = picker.pickAt(400, 300, cam, scene);
  assert.ok(hit, 'debe detectar el cubo superior');
  assert.equal(hit.object, b, 'tocar el cubo superior (Cabezal) debe seleccionar el anclaje B padre');
});

test('en cadena de 2 RINT, el tramo alineado cercano a B se mete hasta el doblado de abajo y solo termina de encoger al alinear el último', () => {
  const scene = new Scene();
  const a = node(scene, 0, 0.22, 0);
  const wp1 = node(scene, 0, 1.27, 0);
  wp1.isHydraulicWaypoint = true;
  const wp2 = node(scene, 0, 2.27, 0);
  wp2.isHydraulicWaypoint = true;
  const b = node(scene, 0, 3.22, 0);

  const makeTube = (len, centered = false) => {
    const geo = new CylinderGeometry(0.1, 0.1, len, 8);
    if (!centered) {
      const pos = geo.attributes.position.array;
      for (let i = 1; i < pos.length; i += 3) pos[i] += len * 0.5;
    }
    geo.computeBoundingBox();
    const m = new Mesh(geo, new StandardMaterial({}));
    scene.add(m);
    return m;
  };
  const stages = [
    makeTube(0.78, false), makeTube(0.78, true), makeTube(0.78, false),
    makeTube(0.74, false), makeTube(0.74, true), makeTube(0.74, false),
    makeTube(0.7, false), makeTube(0.7, true), makeTube(0.7, false),
  ];

  applyHydraulicAssembly(
    {
      rigId: 'rig_prog_retract',
      name: 'Progressive Retract',
      anchorA: a,
      anchorB: b,
      intermediates: stages,
      waypoints: [
        { role: 'RINT', node: wp1, axisDir: [0, 0, 1], moveMode: 'freeze', telescoping: true, useMinDist: true, minDist: 0.05, minNextDist: 0.05, useMaxDist: true, maxDist: 1.38, maxNextDist: 1.32 },
        { role: 'RINT', node: wp2, axisDir: [0, 0, 1], moveMode: 'freeze', telescoping: true, useMinDist: true, minDist: 0.05, minNextDist: 0.05, useMaxDist: true, maxDist: 1.32, maxNextDist: 1.24 },
      ],
      chainOrder: [
        { kind: 'A', node: a },
        { kind: 'M', node: stages[0] }, { kind: 'M', node: stages[1] }, { kind: 'M', node: stages[2] },
        { kind: 'RINT', node: wp1 },
        { kind: 'M', node: stages[3] }, { kind: 'M', node: stages[4] }, { kind: 'M', node: stages[5] },
        { kind: 'RINT', node: wp2 },
        { kind: 'M', node: stages[6] }, { kind: 'M', node: stages[7] }, { kind: 'M', node: stages[8] },
        { kind: 'B', node: b },
      ],
      telescoping: true,
      useMinDist: true,
      minDist: 0.78,
      useMaxDist: true,
      maxDist: 3.94,
    },
    scene,
    { preservePositions: false }
  );

  // 1) Extender todo (0.22 + 1.38 + 1.32 + 1.24 = 4.16)
  b.position.set(0, 4.16, 0);
  evaluateSceneConstraints(scene, { selected: b });
  assert.ok(Math.abs(worldPos(wp1)[1] - 1.60) < 0.02);
  assert.ok(Math.abs(worldPos(wp2)[1] - 2.92) < 0.02);

  // 2) Doblar wp1 (el de abajo, más cerca de A) ~45° mientras wp2 (el de arriba) sigue alineado
  wp1.rotation.set(0, 0, Math.PI / 4);
  evaluateSceneConstraints(scene, { selected: wp1 });
  const c1 = wp1.userData.constraints.find((c) => c.type === 'waypoint');
  const c2 = wp2.userData.constraints.find((c) => c.type === 'waypoint');
  assert.equal(c1._isAligned, false, 'wp1 debe estar doblado');
  assert.equal(c2._isAligned, true, 'wp2 debe seguir alineado');

  // 3) Empujar B hacia wp1 por el eje inclinado (debe meterse wp2 y B hasta el tope de wp1, SIN bloquearse ni meter wp1 en A)
  const pWp1 = worldPos(wp1);
  const pWp2 = worldPos(wp2);
  const axX = pWp2[0] - pWp1[0];
  const axY = pWp2[1] - pWp1[1];
  const axL = Math.hypot(axX, axY);
  const uX = axX / axL;
  const uY = axY / axL;
  const beforeSubDist = Math.hypot(worldPos(b)[0] - pWp1[0], worldPos(b)[1] - pWp1[1]);

  b.position.set(pWp1[0] + uX * 0.4, pWp1[1] + uY * 0.4, 0);
  evaluateSceneConstraints(scene, { selected: b });
  const afterSubDist = Math.hypot(worldPos(b)[0] - worldPos(wp1)[0], worldPos(b)[1] - worldPos(wp1)[1]);
  assert.ok(afterSubDist < beforeSubDist - 0.8, `wp2/B deben meterse hasta wp1 aunque wp1 siga doblado (antes=${beforeSubDist}, después=${afterSubDist})`);
  assert.ok(Math.abs(afterSubDist - 0.79) < 0.05, `B debe frenar justo al ras de wp1 (dist=${afterSubDist})`);
  assert.ok(Math.abs(worldPos(wp1)[1] - 1.60) < 0.02, 'wp1 doblado NO debe meterse dentro de A todavía');
  assert.equal(c1._isAligned, false, 'wp1 debe conservar su doblez');

  // 3b) Rotar/mover B de lado mientras wp2+B siguen metidos NO debe expulsar B hacia afuera
  const bRet = worldPos(b);
  b.position.set(bRet[0] - 0.2, bRet[1] - 0.1, 0);
  evaluateSceneConstraints(scene, { selected: b });
  const d2bAfterSwing = Math.hypot(worldPos(b)[0] - worldPos(wp2)[0], worldPos(b)[1] - worldPos(wp2)[1]);
  assert.ok(d2bAfterSwing < 0.1, `wp2/B no deben salir disparados al rotar metidos (d2b=${d2bAfterSwing})`);

  // 4) Ahora alinear wp1 (el más cercano a A) y empujar B hacia abajo -> ahora SÍ se encoge TODO adentro de A
  wp1.rotation.set(0, 0, 0);
  evaluateSceneConstraints(scene, { selected: wp1 });
  assert.equal(c1._isAligned, true, 'wp1 ya está alineado');

  b.position.set(0, 0.5, 0);
  evaluateSceneConstraints(scene, { selected: b });
  assert.ok(worldPos(wp1)[1] <= 1.01, `con wp1 alineado, ahora sí debe meterse adentro de A (wp1.y=${worldPos(wp1)[1]})`);
  assert.ok(worldPos(b)[1] <= 1.15, `B debe terminar de encogerse hasta A (b.y=${worldPos(b)[1]})`);
});

test('arrastrar B lateralmente en cadena triple o doble no invierte dirección y arrastrar metido no se sale poco a poco', () => {
  const makeTube = (scene, len, centered = false) => {
    const geo = new CylinderGeometry(0.1, 0.1, len, 8);
    if (!centered) {
      const pos = geo.attributes.position.array;
      for (let i = 1; i < pos.length; i += 3) pos[i] += len * 0.5;
    }
    geo.computeBoundingBox();
    const m = new Mesh(geo, new StandardMaterial({}));
    scene.add(m);
    return m;
  };
  const makeChain = (rigId, roles, lens, extra = 0.6) => {
    const scene = new Scene();
    const a = node(scene, 0, 0.22, 0);
    const wps = [];
    const stages = [];
    const chainOrder = [{ kind: 'A', node: a }];
    const waypoints = [];
    let y = 0.22;
    for (let i = 0; i < roles.length; i++) {
      const s0 = makeTube(scene, lens[i], false);
      const s1 = makeTube(scene, lens[i], true);
      const s2 = makeTube(scene, lens[i], false);
      stages.push(s0, s1, s2);
      chainOrder.push({ kind: 'M', node: s0 }, { kind: 'M', node: s1 }, { kind: 'M', node: s2 });
      y += lens[i] + 0.2;
      const w = node(scene, 0, y, 0);
      w.isHydraulicWaypoint = true;
      wps.push(w);
      chainOrder.push({ kind: roles[i], node: w });
      waypoints.push({
        role: roles[i],
        node: w,
        axisDir: [0, 0, 1],
        moveMode: 'freeze',
        telescoping: true,
        useMinDist: true,
        minDist: 0.05,
        minNextDist: 0.05,
        useMaxDist: true,
        maxDist: lens[i] + extra,
        maxNextDist: lens[i + 1] + extra,
      });
    }
    const lastL = lens[lens.length - 1];
    const l0 = makeTube(scene, lastL, false);
    const l1 = makeTube(scene, lastL, true);
    const l2 = makeTube(scene, lastL, false);
    stages.push(l0, l1, l2);
    chainOrder.push({ kind: 'M', node: l0 }, { kind: 'M', node: l1 }, { kind: 'M', node: l2 });
    y += lastL + 0.2;
    const b = node(scene, 0, y, 0);
    chainOrder.push({ kind: 'B', node: b });
    const maxDist = waypoints.reduce((s, w) => s + w.maxDist, 0) + waypoints[waypoints.length - 1].maxNextDist;
    applyHydraulicAssembly(
      { rigId, name: rigId, anchorA: a, anchorB: b, intermediates: stages, waypoints, chainOrder, telescoping: true, useMinDist: true, minDist: lens[0], useMaxDist: true, maxDist },
      scene,
      { preservePositions: false }
    );
    return { scene, a, wps, b, cs: wps.map((w) => w.userData.constraints.find((c) => c.type === 'waypoint')) };
  };

  // 1) Triple estirado arrastrado en +X y -X no debe retroceder en ningún paso
  for (const dir of [1, -1]) {
    const r = makeChain(`reg_tri_${dir}`, ['RINT', 'RINT2', 'RINT'], [0.76, 0.70, 0.64, 0.58], 0.56);
    r.b.position.set(0, 10, 0);
    evaluateSceneConstraints(r.scene, { selected: r.b });
    const p0 = worldPos(r.b);
    let prevProj = p0[0] * dir;
    for (let s = 1; s <= 40; s++) {
      r.b.position.set(p0[0] + dir * (s / 40) * 2.2, p0[1], p0[2]);
      evaluateSceneConstraints(r.scene, { selected: r.b });
      const proj = worldPos(r.b)[0] * dir;
      assert.ok(proj >= prevProj - 0.005, `Triple no debe invertir dirección en ${dir > 0 ? '+X' : '-X'} (step=${s}, delta=${proj - prevProj})`);
      prevProj = proj;
    }
  }

  // 2) Doble RINT doblado 15° con tramo superior metido: arrastrar +X no debe ir sacando el tramo poco a poco ni colapsarlo al cruzar X=0
  {
    const r = makeChain('reg_dbl_creep', ['RINT', 'RINT'], [0.78, 0.74, 0.70], 0.60);
    r.b.position.set(0, 10, 0);
    evaluateSceneConstraints(r.scene, { selected: r.b });
    r.wps[0].rotation.set(0, 0, (15 * Math.PI) / 180);
    evaluateSceneConstraints(r.scene, { selected: r.wps[0] });
    const p0 = worldPos(r.wps[0]);
    const p1 = worldPos(r.wps[1]);
    const axL = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
    r.b.position.set(p0[0] + ((p1[0] - p0[0]) / axL) * 0.4, p0[1] + ((p1[1] - p0[1]) / axL) * 0.4, 0);
    evaluateSceneConstraints(r.scene, { selected: r.b });
    const b0 = worldPos(r.b);
    const dInit = Math.hypot(b0[0] - p0[0], b0[1] - p0[1], b0[2] - p0[2]);
    let prevX = b0[0];
    for (let s = 1; s <= 25; s++) {
      r.b.position.set(b0[0] + (s / 50) * 1.5, b0[1], b0[2]);
      evaluateSceneConstraints(r.scene, { selected: r.b });
      const bn = worldPos(r.b);
      const dCur = Math.hypot(bn[0] - worldPos(r.wps[0])[0], bn[1] - worldPos(r.wps[0])[1], bn[2] - worldPos(r.wps[0])[2]);
      assert.ok(Math.abs(dCur - dInit) < 0.015, `no debe salirse ni encogerse al arrastrar +X metido (step=${s}, d=${dCur}, init=${dInit})`);
      assert.ok(bn[0] >= prevX - 0.005, `no debe retroceder al cruzar X=0 (step=${s})`);
      prevX = bn[0];
    }
  }

  // 3) Single RINT/RINT2: empuje rápido recto hacia abajo encoge sin quedarse trabado abajo y wp0 metido no se sale de su eje
  for (const role of ['RINT', 'RINT2']) {
    const r = makeChain(`reg_single_${role}`, [role], [0.84, 0.84], 0.64);
    r.b.position.set(0, 10, 0);
    evaluateSceneConstraints(r.scene, { selected: r.b });
    r.b.position.set(0, 0.5, 0);
    evaluateSceneConstraints(r.scene, { selected: r.b });
    assert.equal(r.cs[0]._isExtended, false, `${role}: empuje rápido recto abajo debe bloquear extensión`);
    assert.ok(worldPos(r.b)[1] >= worldPos(r.wps[0])[1] - 1e-3, `${role}: B no debe quedar atrapado debajo de wp0`);

    const d0 = Math.hypot(worldPos(r.wps[0])[0] - worldPos(r.a)[0], worldPos(r.wps[0])[1] - worldPos(r.a)[1]);
    r.wps[0].position.set(0.8, worldPos(r.wps[0])[1], 0);
    evaluateSceneConstraints(r.scene, { selected: r.wps[0] });
    const d1 = Math.hypot(worldPos(r.wps[0])[0] - worldPos(r.a)[0], worldPos(r.wps[0])[1] - worldPos(r.a)[1]);
    assert.ok(Math.abs(d1 - d0) < 0.01 && Math.abs(worldPos(r.wps[0])[0]) < 1e-3, `${role}: wp0 telescópico debe permanecer sobre su eje al arrastrar de lado`);
  }
});

test('el gizmo Mover hidráulico es continuo al doblar en YZ (sin salto de 90° entre X y Z)', async () => {
  const { GizmoRenderer2D } = await import('../src/gizmo/GizmoRenderer2D.js');
  const scene = new Scene();
  const a = node(scene, 0, 0, 0);
  const wp = node(scene, 0, 1, 0);
  wp.isHydraulicWaypoint = true;
  const b = node(scene, 0, 2, 0);
  applyHydraulicAssembly(
    {
      rigId: 'reg_gizmo_yz',
      name: 'Gizmo YZ',
      anchorA: a,
      anchorB: b,
      intermediates: [],
      waypoints: [{ role: 'RINT2', node: wp, moveMode: 'freeze' }],
      chainOrder: [{ kind: 'A', node: a }, { kind: 'RINT2', node: wp }, { kind: 'B', node: b }],
      joints: [],
    },
    scene,
    { preservePositions: true }
  );

  const cam = new PerspectiveCamera(50, 1, 0.1, 100);
  cam.position.set(4, 2, 6);
  cam.lookAt(0, 2, 0);
  cam.updateMatrixWorld(true);
  cam.updateViewMatrix();
  const renderer2d = new GizmoRenderer2D();

  let prevX = null;
  let prevZ = null;
  for (let deg = 0; deg <= 170; deg += 5) {
    const rad = (deg * Math.PI) / 180;
    b.position.set(0, 1 + Math.cos(rad), Math.sin(rad));
    wp.rotation.set(rad, 0, 0);
    const f = renderer2d.computeFrame({
      objects: [b],
      _space: 'local',
      _mode: 'translate',
      editPivot: false,
      camera: cam,
      W: 800,
      H: 600,
      size: 120,
      selectionRoot: scene,
      _sceneRoot: () => scene,
    });
    if (prevX) {
      assert.ok(prevX.dot(f.ax.x) > 0.9, `X del gizmo no debe saltar al doblar en YZ (deg=${deg})`);
      assert.ok(prevZ.dot(f.ax.z) > 0.9, `Z del gizmo no debe saltar ni invertirse al doblar en YZ (deg=${deg})`);
    }
    prevX = f.ax.x.clone();
    prevZ = f.ax.z.clone();
  }
});

test('RINT/RINT2 con frames rAF intermedios: sin inversión, sin salirse al arrastrar de lado y sin saltar con el imán', () => {
  const makeTube = (scene, len, centered = false) => {
    const geo = new CylinderGeometry(0.1, 0.1, len, 8);
    if (!centered) {
      const pos = geo.attributes.position.array;
      for (let i = 1; i < pos.length; i += 3) pos[i] += len / 2;
    }
    const m = new Mesh(geo, new StandardMaterial({}));
    scene.add(m);
    return m;
  };
  const makeChain = (rigId, roles, lens, extra = 0.58) => {
    const scene = new Scene();
    const a = node(scene, 0, 0.22, 0);
    const stages = [];
    const waypoints = [];
    const chainOrder = [{ kind: 'A', node: a }];
    const wps = [];
    let y = 0.22;
    for (let i = 0; i < roles.length; i++) {
      const L = lens[i];
      const t0 = makeTube(scene, L, false);
      const t1 = makeTube(scene, L, true);
      const t2 = makeTube(scene, L, false);
      stages.push(t0, t1, t2);
      chainOrder.push({ kind: 'M', node: t0 }, { kind: 'M', node: t1 }, { kind: 'M', node: t2 });
      y += L + 0.2;
      const wp = node(scene, 0, y, 0);
      wp.isHydraulicWaypoint = true;
      wps.push(wp);
      chainOrder.push({ kind: roles[i], node: wp });
      waypoints.push({
        id: `${rigId}_wp_${i + 1}`,
        role: roles[i],
        node: wp,
        ...(roles[i] === 'RINT' ? { axisDir: [0, 0, 1] } : {}),
        moveMode: 'freeze',
        telescoping: true,
        useMinDist: true,
        minDist: 0.05,
        minNextDist: 0.05,
        useMaxDist: true,
        maxDist: L + extra,
        maxNextDist: lens[i + 1] + extra,
      });
    }
    const lastL = lens[lens.length - 1];
    const l0 = makeTube(scene, lastL, false);
    const l1 = makeTube(scene, lastL, true);
    const l2 = makeTube(scene, lastL, false);
    stages.push(l0, l1, l2);
    chainOrder.push({ kind: 'M', node: l0 }, { kind: 'M', node: l1 }, { kind: 'M', node: l2 });
    y += lastL + 0.2;
    const b = node(scene, 0, y, 0);
    chainOrder.push({ kind: 'B', node: b });
    const maxDist = waypoints.reduce((s, w) => s + w.maxDist, 0) + waypoints[waypoints.length - 1].maxNextDist;
    applyHydraulicAssembly(
      { rigId, name: rigId, anchorA: a, anchorB: b, intermediates: stages, waypoints, chainOrder, telescoping: true, useMinDist: true, minDist: lens[0], useMaxDist: true, maxDist },
      scene,
      { preservePositions: true }
    );
    scene.updateMatrixWorld(true, true);
    evaluateSceneConstraints(scene, { selected: b, selectedList: [b], gizmoDragging: false });
    return { scene, a, wps, b, maxDist, baseY: 0.22 };
  };
  const segLenSum = (r) => {
    let s = dist(r.a, r.wps[0]);
    for (let i = 1; i < r.wps.length; i++) s += dist(r.wps[i - 1], r.wps[i]);
    s += dist(r.wps[r.wps.length - 1], r.b);
    return s;
  };

  const configs = [
    ['raf_dbl_rint', ['RINT', 'RINT'], [0.78, 0.74, 0.70], 0.58],
    ['raf_dbl_rint2', ['RINT2', 'RINT2'], [0.78, 0.74, 0.70], 0.58],
    ['raf_triple', ['RINT', 'RINT2', 'RINT'], [0.76, 0.70, 0.64, 0.58], 0.56],
  ];

  // 1) Estirado +X/-X con 2 frames rAF ociosos por cada pointermove: cero retrocesos
  for (const [id, roles, lens, extra] of configs) {
    for (const dir of [1, -1]) {
      const r = makeChain(`${id}_${dir}`, roles, lens, extra);
      r.b.position.set(0, r.baseY + r.maxDist, 0);
      evaluateSceneConstraints(r.scene, { selected: r.b, selectedList: [r.b], gizmoDragging: false });
      const p0 = worldPos(r.b);
      let prev = p0[0] * dir;
      for (let s = 1; s <= 25; s++) {
        r.b.position.set(p0[0] + dir * s * 0.06, p0[1], p0[2]);
        for (let f = 0; f < 3; f++) {
          evaluateSceneConstraints(r.scene, {
            selected: r.b,
            selectedList: [r.b],
            gizmoDragging: true,
            gizmoDragAxis: [dir, 0, 0],
          });
          const cur = worldPos(r.b)[0] * dir;
          assert.ok(cur >= prev - 0.005, `${id} dir=${dir} s=${s} f=${f}: no debe retroceder (${cur - prev})`);
          prev = cur;
        }
      }
    }
  }

  // 2) Metido recto a mitad y doblado 20°: arrastrar +X/-X/+Z/-Z con rAF ociosos no debe ir sacando los tramos
  for (const [id, roles, lens, extra] of configs) {
    for (const [axLabel, ax] of [['+X', [1, 0, 0]], ['-X', [-1, 0, 0]], ['+Z', [0, 0, 1]], ['-Z', [0, 0, -1]]]) {
      const r = makeChain(`${id}_bent_${axLabel}`, roles, lens, extra);
      r.b.position.set(0, r.baseY + r.maxDist, 0);
      evaluateSceneConstraints(r.scene, { selected: r.b, selectedList: [r.b], gizmoDragging: false });
      r.wps[0].rotation.set(0, 0, (-20 * Math.PI) / 180);
      evaluateSceneConstraints(r.scene, { selected: r.wps[0], selectedList: [r.wps[0]], gizmoDragging: true });
      evaluateSceneConstraints(r.scene, { selected: r.wps[0], selectedList: [r.wps[0]], gizmoDragging: false });
      const p0 = worldPos(r.wps[0]);
      const bStart = worldPos(r.b);
      const vLen = Math.hypot(bStart[0] - p0[0], bStart[1] - p0[1], bStart[2] - p0[2]);
      const dUnit = [(bStart[0] - p0[0]) / vLen, (bStart[1] - p0[1]) / vLen, (bStart[2] - p0[2]) / vLen];
      for (let s = 1; s <= 20; s++) {
        r.b.position.set(bStart[0] - dUnit[0] * s * 0.1, bStart[1] - dUnit[1] * s * 0.1, bStart[2] - dUnit[2] * s * 0.1);
        evaluateSceneConstraints(r.scene, { selected: r.b, selectedList: [r.b], gizmoDragging: true });
      }
      evaluateSceneConstraints(r.scene, { selected: r.b, selectedList: [r.b], gizmoDragging: false });
      const sP = worldPos(r.b);
      const sumInit = segLenSum(r);
      for (let s = 1; s <= 20; s++) {
        const k = s * 0.05;
        r.b.position.set(sP[0] + ax[0] * k, sP[1], sP[2] + ax[2] * k);
        for (let f = 0; f < 3; f++) {
          evaluateSceneConstraints(r.scene, {
            selected: r.b,
            selectedList: [r.b],
            gizmoDragging: true,
            gizmoDragAxis: ax,
          });
          const sumCur = segLenSum(r);
          assert.ok(sumCur <= sumInit + 0.015, `${id} ${axLabel} s=${s} f=${f}: no debe salirse (${sumCur} vs ${sumInit})`);
        }
      }
    }
  }

  // 3) Imán al alinear una cadena doblada y retraída: no debe disparar la longitud hacia afuera
  for (const [id, roles, lens, extra] of configs) {
    const r = makeChain(`${id}_mag`, roles, lens, extra);
    r.b.position.set(0, r.baseY + r.maxDist, 0);
    evaluateSceneConstraints(r.scene, { selected: r.b, selectedList: [r.b], gizmoDragging: false });
    r.wps[0].rotation.set(0, 0, (-3 * Math.PI) / 180);
    evaluateSceneConstraints(r.scene, { selected: r.wps[0], selectedList: [r.wps[0]], gizmoDragging: true });
    const p0 = worldPos(r.wps[0]);
    const bStart = worldPos(r.b);
    const vLen = Math.hypot(bStart[0] - p0[0], bStart[1] - p0[1], bStart[2] - p0[2]);
    const dUnit = [(bStart[0] - p0[0]) / vLen, (bStart[1] - p0[1]) / vLen, (bStart[2] - p0[2]) / vLen];
    for (let s = 1; s <= 20; s++) {
      r.b.position.set(bStart[0] - dUnit[0] * s * 0.1, bStart[1] - dUnit[1] * s * 0.1, bStart[2] - dUnit[2] * s * 0.1);
      evaluateSceneConstraints(r.scene, { selected: r.b, selectedList: [r.b], gizmoDragging: true });
    }
    evaluateSceneConstraints(r.scene, { selected: r.b, selectedList: [r.b], gizmoDragging: false });
    const lenBefore = dist(r.a, r.b);
    r.b.position.set(0, worldPos(r.b)[1] + 0.5, 0);
    evaluateSceneConstraints(r.scene, {
      selected: r.b,
      selectedList: [r.b],
      gizmoDragging: true,
      gizmoDragAxis: [-1, 0, 0],
    });
    const lenAfter = dist(r.a, r.b);
    assert.ok(lenAfter <= lenBefore + 0.02, `${id}: el imán horizontal no debe estirar la cadena (${lenBefore} -> ${lenAfter})`);
  }

  // 4) Soltar y volver a agarrar + empuje rápido recto abajo en cadena múltiple
  {
    const r = makeChain('raf_fast_down', ['RINT', 'RINT'], [0.78, 0.74, 0.70], 0.58);
    r.b.position.set(0, r.baseY + r.maxDist, 0);
    evaluateSceneConstraints(r.scene, { selected: r.b, selectedList: [r.b], gizmoDragging: false });
    for (let s = 1; s <= 12; s++) {
      r.b.position.set(s * 0.06, r.baseY + r.maxDist - s * 0.01, 0);
      evaluateSceneConstraints(r.scene, { selected: r.b, selectedList: [r.b], gizmoDragging: true });
    }
    r.b.position.set(0, 0.5, 0);
    evaluateSceneConstraints(r.scene, { selected: r.b, selectedList: [r.b], gizmoDragging: true });
    assert.ok(worldPos(r.b)[1] >= worldPos(r.wps[r.wps.length - 1])[1] - 1e-3, 'B no debe quedar atrapado debajo de wp');
    for (let f = 0; f < 3; f++) evaluateSceneConstraints(r.scene, { selected: r.b, selectedList: [r.b], gizmoDragging: false });
    const s2 = worldPos(r.b);
    const sum2 = segLenSum(r);
    for (let s = 1; s <= 8; s++) {
      r.b.position.set(s2[0], s2[1], s2[2] + s * 0.05);
      evaluateSceneConstraints(r.scene, { selected: r.b, selectedList: [r.b], gizmoDragging: true, gizmoDragAxis: [0, 0, 1] });
    }
    assert.ok(segLenSum(r) <= sum2 + 0.015, 'tras soltar y agarrar en +Z no debe dispararse');
  }
});

test('meter todo dejando solo el último intermedio fuera no expulsa el resto al moverlo ni al bajar wp0 al barril', () => {
  const makeTube = (scene, len) => {
    const geo = new CylinderGeometry(0.1, 0.1, len, 8);
    const pos = geo.attributes.position.array;
    for (let i = 1; i < pos.length; i += 3) pos[i] += len * 0.5;
    geo.computeBoundingBox();
    const m = new Mesh(geo, new StandardMaterial({}));
    scene.add(m);
    return m;
  };
  const makeMulti = (rigId, roles, lens, extra = 0.6) => {
    const scene = new Scene();
    const a = node(scene, 0, 0.22, 0);
    const wps = [];
    const stages = [];
    const chainOrder = [{ kind: 'A', node: a }];
    let y = 0.22;
    for (let s = 0; s < roles.length + 1; s++) {
      const m0 = makeTube(scene, lens[s]);
      const m1 = makeTube(scene, lens[s]);
      const m2 = makeTube(scene, lens[s]);
      stages.push(m0, m1, m2);
      chainOrder.push({ kind: 'M', node: m0 }, { kind: 'M', node: m1 }, { kind: 'M', node: m2 });
      y += lens[s];
      if (s < roles.length) {
        const wp = node(scene, 0, y, 0);
        wp.isHydraulicWaypoint = true;
        wps.push({ role: roles[s], node: wp, axisDir: [0, 0, 1], moveMode: 'freeze', telescoping: true, useMinDist: true, minDist: 0.05, minNextDist: 0.05, useMaxDist: true, maxDist: lens[s] + extra, maxNextDist: lens[s + 1] + extra });
        chainOrder.push({ kind: roles[s], node: wp });
      }
    }
    const b = node(scene, 0, y, 0);
    chainOrder.push({ kind: 'B', node: b });
    applyHydraulicAssembly(
      {
        rigId,
        name: rigId,
        anchorA: a,
        anchorB: b,
        intermediates: stages,
        waypoints: wps,
        chainOrder,
        telescoping: true,
        useMinDist: true,
        minDist: lens[0],
        useMaxDist: true,
        maxDist: lens.reduce((acc, v) => acc + v + extra, 0),
      },
      scene,
      { preservePositions: false }
    );
    return { scene, a, b, wps: wps.map((w) => w.node), barrelMin: lens[0] };
  };
  const dist = (p, q) => {
    const a = worldPos(p);
    const b = worldPos(q);
    return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  };
  const segs = (r) => {
    const pts = [r.a, ...r.wps, r.b];
    return pts.slice(0, -1).map((p, i) => dist(p, pts[i + 1]));
  };

  // 1) Doble RINT: todo metido dejando solo el último intermedio fuera + pequeños movimientos de B
  {
    const r = makeMulti('pop_dr', ['RINT', 'RINT'], [0.78, 0.72, 0.64], 0.6);
    for (let i = 1; i <= 30; i++) {
      r.b.position.set(0, Math.max(0.4, 3.2 - i * 0.1), 0);
      evaluateSceneConstraints(r.scene, { selected: r.b, selectedList: [r.b], gizmoDragging: true, gizmoDragAxis: [0, 1, 0] });
    }
    const lastWp = r.wps[r.wps.length - 1];
    const lp0 = worldPos(lastWp);
    for (let i = 1; i <= 17; i++) {
      lastWp.position.set(lp0[0], lp0[1] + i * 0.05, lp0[2]);
      evaluateSceneConstraints(r.scene, { selected: lastWp, selectedList: [lastWp], gizmoDragging: true, gizmoDragAxis: [0, 1, 0] });
    }
    const sInit = segs(r);
    assert.ok(Math.abs(sInit[0] - 0.78) < 0.02, `seg0 debe seguir metido al barril (${sInit})`);
    assert.ok(sInit[1] > 0.8 && sInit[2] < 0.08, `solo el último intermedio debe sobresalir (${sInit})`);

    for (const [nm, dx, dy, dz, ax] of [
      ['+Y', 0, 0.01, 0, [0, 1, 0]],
      ['-Y', 0, -0.01, 0, [0, 1, 0]],
      ['+X', 0.01, 0, 0, [1, 0, 0]],
    ]) {
      const bef = segs(r);
      const bp = worldPos(r.b);
      r.b.position.set(bp[0] + dx, bp[1] + dy, bp[2] + dz);
      evaluateSceneConstraints(r.scene, { selected: r.b, selectedList: [r.b], gizmoDragging: true, gizmoDragAxis: ax });
      const aft = segs(r);
      const maxDelta = Math.max(...aft.map((v, i) => Math.abs(v - bef[i])));
      assert.ok(maxDelta <= 0.025, `DR ${nm}: no debe empujar hacia afuera (${bef} -> ${aft})`);
    }
  }

  // 2) Triple: todo metido dejando solo wp2 fuera + mover B -Y
  {
    const r = makeMulti('pop_tri', ['RINT', 'RINT', 'RINT'], [0.76, 0.70, 0.64, 0.58], 0.56);
    for (let i = 1; i <= 35; i++) {
      r.b.position.set(0, Math.max(0.4, 3.8 - i * 0.1), 0);
      evaluateSceneConstraints(r.scene, { selected: r.b, selectedList: [r.b], gizmoDragging: true, gizmoDragAxis: [0, 1, 0] });
    }
    const lastWp = r.wps[r.wps.length - 1];
    const lp0 = worldPos(lastWp);
    for (let i = 1; i <= 17; i++) {
      lastWp.position.set(lp0[0], lp0[1] + i * 0.05, lp0[2]);
      evaluateSceneConstraints(r.scene, { selected: lastWp, selectedList: [lastWp], gizmoDragging: true, gizmoDragAxis: [0, 1, 0] });
    }
    const bef = segs(r);
    const bp = worldPos(r.b);
    r.b.position.set(bp[0], bp[1] - 0.01, bp[2]);
    evaluateSceneConstraints(r.scene, { selected: r.b, selectedList: [r.b], gizmoDragging: true, gizmoDragAxis: [0, 1, 0] });
    const aft = segs(r);
    assert.ok(aft[0] <= bef[0] + 0.015 && aft[1] <= bef[1] + 0.015, `TRI -Y: no debe expulsar wp0/wp1 (${bef} -> ${aft})`);
  }

  // 3) DR: bajar wp0 directamente debe frenar en el piso del barril (0.78) y no bajar a 0.05
  {
    const r = makeMulti('pop_dr_wp0', ['RINT', 'RINT'], [0.78, 0.72, 0.64], 0.6);
    r.wps[0].position.set(0, 0.22 + 0.05, 0);
    evaluateSceneConstraints(r.scene, { selected: r.wps[0], selectedList: [r.wps[0]], gizmoDragging: true, gizmoDragAxis: [0, 1, 0] });
    assert.ok(segs(r)[0] >= r.barrelMin - 0.01, `wp0 no debe hundirse dentro del barril (${segs(r)[0]} < ${r.barrelMin})`);
    const bef = segs(r);
    const bp = worldPos(r.b);
    r.b.position.set(bp[0], bp[1] + 0.01, bp[2]);
    evaluateSceneConstraints(r.scene, { selected: r.b, selectedList: [r.b], gizmoDragging: true, gizmoDragAxis: [0, 1, 0] });
    const aft = segs(r);
    assert.ok(Math.abs(aft[0] - bef[0]) <= 0.02, `B +0.01 no debe disparar wp0 (${bef} -> ${aft})`);
  }

  // 4) Individual P / RINT / RINT2: bajar wp0 frena en el barril y si se abre con [0.05, 1.15] avanza gradual
  for (const role of ['P', 'RINT', 'RINT2']) {
    const scene = new Scene();
    const a = node(scene, 0, 0.22, 0);
    const wp = node(scene, 0, 1.37, 0);
    wp.isHydraulicWaypoint = true;
    const b = node(scene, 0, 2.52, 0);
    const m0 = makeTube(scene, 0.79);
    const m1 = makeTube(scene, 0.79);
    const m2 = makeTube(scene, 0.79);
    applyHydraulicAssembly(
      {
        rigId: `pop_single_${role}`,
        name: `Single ${role}`,
        anchorA: a,
        anchorB: b,
        intermediates: [m0, m1, m2],
        waypoints: [{ role, node: wp, axisDir: [0, 0, 1], moveMode: 'freeze', telescoping: true, useMinDist: true, minDist: 0.05, minNextDist: 0.05, useMaxDist: true, maxDist: 1.48, maxNextDist: 1.48 }],
        chainOrder: [
          { kind: 'A', node: a },
          { kind: 'M', node: m0 }, { kind: 'M', node: m1 }, { kind: 'M', node: m2 },
          { kind: role, node: wp },
          { kind: 'B', node: b },
        ],
        telescoping: true,
        useMinDist: true,
        minDist: 0.79,
        useMaxDist: true,
        maxDist: 2.96,
      },
      scene,
      { preservePositions: false }
    );
    evaluateSceneConstraints(scene, { selected: null });
    wp.position.set(0, 0.27, 0);
    evaluateSceneConstraints(scene, { selected: wp, selectedList: [wp], gizmoDragging: true, gizmoDragAxis: [0, 1, 0] });
    const dBarrel = dist(a, wp);
    assert.ok(dBarrel >= 0.73, `${role}: bajar wp0 debe frenar en el barril (${dBarrel})`);

    const bp1 = worldPos(b);
    const d0Before = dist(a, wp);
    b.position.set(bp1[0], bp1[1] + 0.01, bp1[2]);
    evaluateSceneConstraints(scene, { selected: b, selectedList: [b], gizmoDragging: true, gizmoDragAxis: [0, 1, 0] });
    const d0After = dist(a, wp);
    assert.ok(Math.abs(d0After - d0Before) <= 0.025, `${role}: B +0.01 no debe disparar wp0 (${d0Before} -> ${d0After})`);
  }

  // 5) Estado legado/guardado donde wp0 está en 0.05 y B sobresale 1.15: mover B no debe lanzar wp0 a 1.16
  for (const role of ['P', 'RINT', 'RINT2']) {
    const scene = new Scene();
    const a = node(scene, 0, 0.22, 0);
    const wp = node(scene, 0, 0.27, 0);
    wp.isHydraulicWaypoint = true;
    const b = node(scene, 0, 1.42, 0);
    const m0 = makeTube(scene, 0.79);
    applyHydraulicAssembly(
      {
        rigId: `pop_saved_${role}`,
        name: `Saved ${role}`,
        anchorA: a,
        anchorB: b,
        intermediates: [m0],
        waypoints: [{ role, node: wp, axisDir: [0, 0, 1], moveMode: 'freeze', telescoping: true, useMinDist: true, minDist: 0.05, minNextDist: 0.05, useMaxDist: true, maxDist: 1.48, maxNextDist: 1.48 }],
        chainOrder: [
          { kind: 'A', node: a },
          { kind: 'M', node: m0 },
          { kind: role, node: wp },
          { kind: 'B', node: b },
        ],
        telescoping: true,
        useMinDist: true,
        minDist: 0.79,
        useMaxDist: true,
        maxDist: 2.96,
      },
      scene,
      { preservePositions: true }
    );
    evaluateSceneConstraints(scene, { selected: null });
    const d0Before = dist(a, wp);
    const bp1 = worldPos(b);
    b.position.set(bp1[0], bp1[1] + 0.01, bp1[2]);
    evaluateSceneConstraints(scene, { selected: b, selectedList: [b], gizmoDragging: true, gizmoDragAxis: [0, 1, 0] });
    const d0After = dist(a, wp);
    assert.ok(Math.abs(d0After - d0Before) <= 0.025, `${role} guardado: B +0.01 no debe disparar wp0 (${d0Before} -> ${d0After})`);
    const bp2 = worldPos(b);
    b.position.set(bp2[0], bp2[1] - 0.02, bp2[2]);
    evaluateSceneConstraints(scene, { selected: b, selectedList: [b], gizmoDragging: true, gizmoDragAxis: [0, 1, 0] });
    const d0AfterDown = dist(a, wp);
    assert.ok(Math.abs(d0AfterDown - d0After) <= 0.025, `${role} guardado: B -0.02 no debe disparar wp0 (${d0After} -> ${d0AfterDown})`);
  }
});


test('arrastrar B poco a poco no hace brincar el codo al lado contrario', () => {
  const scene = new Scene();
  const a = node(scene, 0, 0, 0);
  const wp1 = node(scene, 0, 1, 0);
  const wp2 = node(scene, 0, 2, 0);
  wp1.isHydraulicWaypoint = wp2.isHydraulicWaypoint = true;
  const b = node(scene, 0, 3, 0);
  applyHydraulicAssembly(
    {
      rigId: 'rig_side', anchorA: a, anchorB: b, intermediates: [],
      waypoints: [{ role: 'RINT', node: wp1, axisDir: [0, 0, 1] }, { role: 'RINT2', node: wp2 }],
      chainOrder: [{ kind: 'A', node: a }, { kind: 'RINT', node: wp1 }, { kind: 'RINT2', node: wp2 }, { kind: 'B', node: b }],
      useMinDist: true, minDist: 0.05, useMaxDist: true, maxDist: 1,
    },
    scene,
    { preservePositions: false }
  );
  const drag = (x, y) => {
    b.position.set(x, y, 0);
    evaluateSceneConstraints(scene, { selected: b, gizmoDragging: true });
    evaluateSceneConstraints(scene, { selected: b, gizmoDragging: true });
    assert.ok(worldPos(wp2)[0] > -0.02, `codo al lado contrario (x=${worldPos(wp2)[0]}) en B=${x},${y}`);
  };
  drag(0, 3);
  for (let i = 1; i <= 30; i++) drag(0.6 * i / 30, 3 - 0.4 * i / 30);
  for (let i = 1; i <= 30; i++) drag(0.6 + 0.9 * i / 30, 2.6 - 2.4 * i / 30);
});

test('seguir jalando B hacia abajo lo deja quieto en el fondo, sin retroceder', () => {
  const scene = new Scene();
  const a = node(scene, 0, 0, 0);
  const wp1 = node(scene, 0, 1, 0);
  const wp2 = node(scene, 0, 2, 0);
  wp1.isHydraulicWaypoint = wp2.isHydraulicWaypoint = true;
  const b = node(scene, 0, 3, 0);
  applyHydraulicAssembly(
    {
      rigId: 'rig_floor', anchorA: a, anchorB: b, intermediates: [],
      waypoints: [{ role: 'RINT', node: wp1, axisDir: [0, 0, 1] }, { role: 'RINT2', node: wp2 }],
      chainOrder: [{ kind: 'A', node: a }, { kind: 'RINT', node: wp1 }, { kind: 'RINT2', node: wp2 }, { kind: 'B', node: b }],
      useMinDist: true, minDist: 0.05, useMaxDist: true, maxDist: 1,
    },
    scene,
    { preservePositions: false }
  );
  const drag = (x, y) => {
    b.position.set(x, y, 0);
    evaluateSceneConstraints(scene, { selected: b, gizmoDragging: true });
    evaluateSceneConstraints(scene, { selected: b, gizmoDragging: true });
    return worldPos(b);
  };
  drag(0, 3);
  for (let i = 1; i <= 30; i++) drag(1.2 * i / 30, 3 - 0.4 * i / 30);
  for (let y = 2.6; y > 0; y -= 0.05) drag(1.2, y);
  const bottom = drag(1.2, 0);
  for (let y = -0.1; y >= -3; y -= 0.1) {
    const p = drag(1.2, y);
    assert.ok(Math.hypot(p[0] - bottom[0], p[1] - bottom[1]) < 0.03, `B se movió al seguir jalando: ${p}`);
  }
});

test('girado y en línea, la flecha de pistón mete el tramo sin deshacer el doblez de abajo', () => {
  const scene = new Scene();
  const a = node(scene, 0, 0, 0);
  const wp1 = node(scene, 0, 1, 0);
  const wp2 = node(scene, 0, 2, 0);
  wp1.isHydraulicWaypoint = wp2.isHydraulicWaypoint = true;
  const b = node(scene, 0, 3, 0);
  applyHydraulicAssembly(
    {
      rigId: 'rig_p', anchorA: a, anchorB: b, intermediates: [],
      waypoints: [{ role: 'RINT', node: wp1, axisDir: [0, 0, 1] }, { role: 'RINT2', node: wp2 }],
      chainOrder: [{ kind: 'A', node: a }, { kind: 'RINT', node: wp1 }, { kind: 'RINT2', node: wp2 }, { kind: 'B', node: b }],
      useMinDist: true, minDist: 0.05, useMaxDist: true, maxDist: 1,
    },
    scene,
    { preservePositions: false }
  );
  const solve = () => evaluateSceneConstraints(scene, { selected: b, gizmoDragging: true });
  const drag = (x, y) => { b.position.set(x, y, 0); solve(); solve(); };
  drag(0, 3);
  wp1.rotation.set(0, 0, -0.9);
  evaluateSceneConstraints(scene, { selected: wp1 });
  const elbow = worldPos(wp1);
  const tip = worldPos(wp2);
  const start = worldPos(b);
  const len = dist(wp1, b);
  const dir = start.map((v, i) => (v - tip[i]) / dist(wp2, b));
  for (let i = 1; i <= 10; i++) drag(start[0] - dir[0] * 0.05 * i, start[1] - dir[1] * 0.05 * i);
  assert.ok(dist(wp1, b) < len - 0.4, `el último tramo debe meterse (${len} -> ${dist(wp1, b)})`);
  assert.ok(Math.abs(worldPos(b)[0]) > 0.5, 'debe seguir inclinado');
  assert.ok(Math.hypot(worldPos(wp1)[0] - elbow[0], worldPos(wp1)[1] - elbow[1]) < 0.05, 'el codo no debe moverse');
});

test('doblez muy cerrado con el tramo metido: mover apenas B no lo empuja hacia afuera', () => {
  const scene = new Scene();
  const a = node(scene, 0, 0, 0);
  const wp1 = node(scene, 0, 1, 0);
  const wp2 = node(scene, 0, 2, 0);
  wp1.isHydraulicWaypoint = wp2.isHydraulicWaypoint = true;
  const b = node(scene, 0, 3, 0);
  const stages = [0, 1, 2].map((y) => {
    const geo = new CylinderGeometry(0.1, 0.1, 0.8, 8);
    const pos = geo.attributes.position.array;
    for (let i = 1; i < pos.length; i += 3) pos[i] += 0.4;
    geo.computeBoundingBox();
    const m = new Mesh(geo, new StandardMaterial({}));
    m.position.set(0, y, 0);
    scene.add(m);
    return m;
  });
  const wpData = (n) => ({ role: 'RINT', node: n, axisDir: [0, 0, 1], telescoping: true, useMaxDist: true, maxDist: 1.4, maxNextDist: 1.4 });
  applyHydraulicAssembly(
    {
      rigId: 'rig_closed', anchorA: a, anchorB: b, intermediates: stages, telescoping: true,
      waypoints: [wpData(wp1), wpData(wp2)],
      chainOrder: [
        { kind: 'A', node: a }, { kind: 'M', node: stages[0] }, { kind: 'RINT', node: wp1 },
        { kind: 'M', node: stages[1] }, { kind: 'RINT', node: wp2 }, { kind: 'M', node: stages[2] }, { kind: 'B', node: b },
      ],
      useMinDist: true, minDist: 0.05, useMaxDist: true, maxDist: 4,
    },
    scene,
    { preservePositions: false }
  );
  const drag = (x, y) => {
    b.position.set(x, y, 0);
    const o = { selected: b, selectedList: [b], gizmoDragging: true };
    evaluateSceneConstraints(scene, o);
    evaluateSceneConstraints(scene, o);
    return worldPos(b);
  };
  drag(0, 3);
  for (let y = 3; y <= 4.4; y += 0.1) drag(0, y);
  wp1.rotation.set(0, 0, -2.3);
  evaluateSceneConstraints(scene, { selected: wp1 });
  let p = worldPos(b);
  const tip = worldPos(wp2);
  const len = dist(wp2, b);
  const start = p;
  const dir = p.map((v, i) => (v - tip[i]) / len);
  for (let i = 1; i <= 30; i++) p = drag(start[0] - dir[0] * 0.05 * i, start[1] - dir[1] * 0.05 * i);
  evaluateSceneConstraints(scene, { selected: b, gizmoDragging: false });
  p = worldPos(b);
  const q = drag(p[0] + 0.01, p[1]);
  assert.ok(Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.07, `B saltó: ${p} -> ${q}`);
});

test('doblez en el RINT de arriba: meter hasta el tope y mover no empuja hacia afuera', () => {
  const scene = new Scene();
  const a = node(scene, 0, 0, 0);
  const wp1 = node(scene, 0, 1, 0);
  const wp2 = node(scene, 0, 2, 0);
  wp1.isHydraulicWaypoint = wp2.isHydraulicWaypoint = true;
  const b = node(scene, 0, 3, 0);
  const stages = [0, 1, 2].map((y) => {
    const geo = new CylinderGeometry(0.1, 0.1, 0.8, 8);
    const pos = geo.attributes.position.array;
    for (let i = 1; i < pos.length; i += 3) pos[i] += 0.4;
    geo.computeBoundingBox();
    const m = new Mesh(geo, new StandardMaterial({}));
    m.position.set(0, y, 0);
    scene.add(m);
    return m;
  });
  const wpData = (n) => ({ role: 'RINT', node: n, axisDir: [0, 0, 1], telescoping: true, useMaxDist: true, maxDist: 1.4, maxNextDist: 1.4 });
  applyHydraulicAssembly(
    {
      rigId: 'rig_top', anchorA: a, anchorB: b, intermediates: stages, telescoping: true,
      waypoints: [wpData(wp1), wpData(wp2)],
      chainOrder: [
        { kind: 'A', node: a }, { kind: 'M', node: stages[0] }, { kind: 'RINT', node: wp1 },
        { kind: 'M', node: stages[1] }, { kind: 'RINT', node: wp2 }, { kind: 'M', node: stages[2] }, { kind: 'B', node: b },
      ],
      useMinDist: true, minDist: 0.05, useMaxDist: true, maxDist: 4,
    },
    scene,
    { preservePositions: false }
  );
  const drag = (x, y) => {
    b.position.set(x, y, 0);
    const o = { selected: b, selectedList: [b], gizmoDragging: true };
    evaluateSceneConstraints(scene, o);
    evaluateSceneConstraints(scene, o);
    return worldPos(b);
  };
  drag(0, 3);
  for (let y = 3; y <= 4.4; y += 0.1) drag(0, y);
  wp2.rotation.set(0, 0, -0.5);
  evaluateSceneConstraints(scene, { selected: wp2 });
  const elbow = worldPos(wp2);
  const stroke = (dir, total, steps) => {
    const start = worldPos(b);
    for (let i = 1; i <= steps; i++) {
      b.position.set(start[0] + (dir[0] * total * i) / steps, start[1] + (dir[1] * total * i) / steps, 0);
      evaluateSceneConstraints(scene, { selected: b, gizmoDragging: true, gizmoDragAxis: dir });
    }
    evaluateSceneConstraints(scene, { selected: b, gizmoDragging: false });
  };
  const len = dist(wp2, b);
  const u = worldPos(b).map((v, i) => (v - elbow[i]) / len);
  stroke(u.map((v) => -v), 2.5, 30);
  assert.ok(dist(wp2, b) > 0.75 && dist(wp2, b) < 0.85, `debe quedar en el tope (${dist(wp2, b)})`);
  assert.ok(Math.hypot(worldPos(wp2)[0] - elbow[0], worldPos(wp2)[1] - elbow[1]) < 0.05, 'el codo no debe moverse');
  const p = worldPos(b);
  stroke([0, 1, 0], 0.02, 1);
  const q = worldPos(b);
  assert.ok(Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.1, `B saltó: ${p} -> ${q}`);
});

{
const W = worldPos;
const d3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
function build(){ // estación 19
 const s=new Scene(),g=new Object3D();g.position.set(5.2,0,9.8);s.add(g);
 const nd=(y)=>{const n=new Object3D();n.position.set(0,y,0);g.add(n);return n};
 const tube=(len,c)=>{const q=new CylinderGeometry(.1,.1,len,8);const p=q.attributes.position.array;if(!c)for(let i=1;i<p.length;i+=3)p[i]+=len/2;q.computeBoundingBox();const m=new Mesh(q,new StandardMaterial({}));g.add(m);return m};
 const segs=[{span:1.05,len:.78,max:1.38},{span:1,len:.74,max:1.32},{span:.95,len:.7,max:1.24}];
 const a=nd(.22),ms=[],wps=[],order=[{kind:'A',node:a}],ws=[];let y=.22,tot=0;
 segs.forEach((sg,i)=>{for(let k=0;k<3;k++){const m=tube(sg.len,k===1);ms.push(m);order.push({kind:'M',node:m})}y+=sg.span;tot+=sg.max;
  if(i<2){const w=nd(y);w.isHydraulicWaypoint=true;ws.push(w);const col=tube(.13,true);col.position.set(0,y,0);wps.push({role:'RINT2',node:w,linkedTargets:[col],moveMode:'freeze',telescoping:true,useMinDist:true,minDist:.05,minNextDist:.05,useMaxDist:true,maxDist:sg.max,maxNextDist:segs[i+1].max});order.push({kind:'RINT2',node:w})}});
 const b=nd(y);order.push({kind:'B',node:b});
 applyHydraulicAssembly({rigId:'dr2',anchorA:a,anchorB:b,intermediates:ms,waypoints:wps,chainOrder:order,telescoping:true,useMinDist:true,minDist:.78,useMaxDist:true,maxDist:tot,enforceStroke:true,axis:'+y'},s,{isPreview:false});
 const ev=(drag,axis)=>evaluateSceneConstraints(s,{selected:b,selectedList:[b],gizmoDragging:drag,gizmoDragAxis:axis});
 ev(false,null);
 return {s,g,a,b,w:ws,ev};
}
function pAxis(r){const p=W(r.b);let best=null,bd=1e9;for(const w of r.w){const d=d3(W(w),p);if(d>1e-3&&d<bd){bd=d;best=w}}const q=W(best);return p.map((v,i)=>(v-q[i])/bd)}

test('doble RINT2 de ejemplo: arrastrar B nunca lo hace saltar', () => {
  const r = build();
  for (const [kind, total] of [['y', 1.02], ['p', -0.73], ['x', 0.35], ['p', -2.32]]) {
    const axis = kind === 'x' ? [1, 0, 0] : kind === 'y' ? [0, 1, 0] : pAxis(r);
    const start = [r.b.position.x, r.b.position.y, r.b.position.z];
    const steps = Math.ceil(Math.abs(total) / 0.04);
    for (let i = 1; i <= steps; i++) {
      const before = W(r.b);
      r.b.position.set(...start.map((v, j) => v + (axis[j] * total * i) / steps));
      r.ev(true, axis);
      r.ev(true, axis);
      r.ev(true, axis);
      assert.ok(d3(before, W(r.b)) < 0.25, `B saltó en ${kind}${total}: ${before} -> ${W(r.b)}`);
    }
    r.ev(false, null);
  }
});
}

test('Punto separador (P) es seleccionable, mueve vinculado + superiores + B + R/R2, deja fijos los de abajo y amplía el estiramiento', () => {
  const scene = new Scene();
  const a = node(scene, 0, 0, 0);
  const m1 = node(scene, 0, 0.5, 0); // abajo (cerca de A)
  const m2 = node(scene, 0, 1.0, 0); // vinculado a P
  const m3 = node(scene, 0, 1.5, 0); // encima de M2
  const p = node(scene, 0, 1.0, 0);
  p.isHydraulicWaypoint = true;
  const b = node(scene, 0, 2.0, 0);

  const wp = { role: 'P', node: p, moveMode: 'stretch', telescoping: false, linkedTargets: [m2], axisDir: [0, 0, 1], lockAxes: false };
  applyHydraulicAssembly(
    {
      rigId: 'rig_sep_user_case',
      name: 'Separador P usuario',
      anchorA: a,
      anchorB: b,
      intermediates: [m1, m2, m3],
      waypoints: [wp],
      chainOrder: [
        { kind: 'A', node: a },
        { kind: 'M', node: m1 },
        { kind: 'M', node: m2 },
        { kind: 'M', node: m3 },
        { kind: 'P', node: p, wp },
        { kind: 'B', node: b },
      ],
      joints: [joint('R', m2), joint('R2', b)],
      telescoping: false,
      useMinDist: false,
      useMaxDist: false,
    },
    scene,
    { preservePositions: true }
  );

  // P separador solo debe ser visible/seleccionable al seleccionar una pieza del modelo (o el propio P)
  const cam = new PerspectiveCamera(50, 1, 0.1, 100);
  cam.position.set(0, 1.5, 8);
  cam.lookAt(0, 1.5, 0);
  cam.updateMatrixWorld(true);
  cam.updateViewMatrix();
  const markersNoSel = getPickableConstraintMarkers(cam, scene, 800, 600, { selected: null });
  assert.ok(!markersNoSel.some((m) => m.kind === 'waypoint' && m.node === p), 'P separador debe estar oculto sin seleccionar el modelo');
  const markersModelSel = getPickableConstraintMarkers(cam, scene, 800, 600, { selected: m2 });
  assert.ok(markersModelSel.some((m) => m.kind === 'waypoint' && m.node === p), 'P separador debe ser seleccionable al seleccionar el modelo');

  evaluateSceneConstraints(scene);

  // Mover P hacia arriba +1.0 (de 1.0 a 2.0)
  p.position.set(0, 2.0, 0);
  evaluateSceneConstraints(scene, { selected: p });

  const cWp = p.userData.constraints.find((c) => c.type === 'waypoint');
  assert.ok(Math.abs(cWp.maxDist - 2.0) < 1e-3, `maxDist debe ampliarse a 2.0, obtenido ${cWp.maxDist}`);
  assert.ok(Math.abs(worldPos(m1)[1] - 0.5) < 1e-3, `M1 abajo no debe moverse (esperado 0.5, obtenido ${worldPos(m1)[1]})`);
  assert.ok(Math.abs(worldPos(m2)[1] - 2.0) < 1e-3, `M2 vinculado debe subir a 2.0, obtenido ${worldPos(m2)[1]}`);
  assert.ok(Math.abs(worldPos(m3)[1] - 2.5) < 1e-3, `M3 encima de M2 debe subir a 2.5, obtenido ${worldPos(m3)[1]}`);
  assert.ok(Math.abs(worldPos(b)[1] - 3.0) < 1e-3, `B debe subir a 3.0, obtenido ${worldPos(b)[1]}`);

  // Las articulaciones R/R2 siguen pegadas a sus dueños movidos (M2 y B)
  const markersSelP = getPickableConstraintMarkers(cam, scene, 800, 600, { selected: p });
  const rM2 = markersSelP.find((m) => m.kind === 'joint' && m.owner === m2);
  const r2B = markersSelP.find((m) => m.kind === 'joint' && m.owner === b);
  assert.ok(rM2 && Math.abs(rM2.worldPos.y - 2.0) < 1e-3, 'R en M2 debe moverse con M2');
  assert.ok(r2B && Math.abs(r2B.worldPos.y - 3.0) < 1e-3, 'R2 en B debe moverse con B');

  // Empujar B de regreso a su reposo (2.0): P regresa exactamente a 1.0 (NO se superpone con B) y M1 sigue en 0.5
  b.position.set(0, 2.0, 0);
  evaluateSceneConstraints(scene, { selected: b });
  assert.ok(Math.abs(worldPos(p)[1] - 1.0) < 1e-3, `P debe volver a su lugar abajo (1.0), obtenido ${worldPos(p)[1]}`);
  assert.ok(Math.abs(worldPos(m2)[1] - 1.0) < 1e-3, `M2 debe volver a 1.0, obtenido ${worldPos(m2)[1]}`);
  assert.ok(Math.abs(worldPos(m3)[1] - 1.5) < 1e-3, `M3 debe volver a 1.5, obtenido ${worldPos(m3)[1]}`);
  assert.ok(Math.abs(worldPos(m1)[1] - 0.5) < 1e-3, `M1 debe seguir en 0.5, obtenido ${worldPos(m1)[1]}`);
  assert.ok(Math.abs(worldPos(b)[1] - worldPos(p)[1] - 1.0) < 1e-3, 'P y B nunca deben superponerse');

  // Empujar B por debajo del reposo (1.5) -> P y M1 bajan juntos como pistón normal manteniendo P debajo de B
  b.position.set(0, 1.5, 0);
  evaluateSceneConstraints(scene, { selected: b });
  const pMid = worldPos(p)[1];
  const m1Mid = worldPos(m1)[1];
  assert.ok(Math.abs(pMid - 0.5) < 1e-3, `P debe bajar con B a 0.5, obtenido ${pMid}`);
  assert.ok(Math.abs(m1Mid - 0.25) < 1e-3, `M1 debe bajar normalmente con P a 0.25, obtenido ${m1Mid}`);
  assert.ok(Math.abs(worldPos(b)[1] - pMid - 1.0) < 1e-3, 'P y B deben conservar su separación al comprimir');

  // Meter totalmente (B=0.2): P llega al fondo (0.08), M1 baja con él (0.04) y B no se superpone con P
  b.position.set(0, 0.2, 0);
  evaluateSceneConstraints(scene, { selected: b });
  const pBot = worldPos(p)[1];
  const m1Bot = worldPos(m1)[1];
  assert.ok(Math.abs(pBot - 0.08) < 1e-3, `P debe llegar al fondo (0.08), obtenido ${pBot}`);
  assert.ok(Math.abs(m1Bot - 0.04) < 1e-3, `M1 debe bajar hasta el fondo con P (0.04), obtenido ${m1Bot}`);
  assert.ok(Math.abs(worldPos(b)[1] - pBot - 1.0) < 1e-3, `B debe frenar sin superponerse con P, B=${worldPos(b)[1]}, P=${pBot}`);

  // Volver a jalar B hasta donde P dejó el conjunto (3.0): M1 sube normal hasta 0.5 y ahí topa
  b.position.set(0, 3.0, 0);
  evaluateSceneConstraints(scene, { selected: b });
  assert.ok(Math.abs(worldPos(m1)[1] - 0.5) < 1e-3, `M1 debe volver a 0.5 y topar ahí al estirar B, obtenido ${worldPos(m1)[1]}`);
  assert.ok(Math.abs(worldPos(p)[1] - 2.0) < 0.02, `P debe volver a 2.0, obtenido ${worldPos(p)[1]}`);
  assert.ok(Math.abs(worldPos(m2)[1] - 2.0) < 0.02, `M2 debe volver a 2.0, obtenido ${worldPos(m2)[1]}`);
  assert.ok(Math.abs(worldPos(m3)[1] - 2.5) < 0.02, `M3 debe volver a 2.5, obtenido ${worldPos(m3)[1]}`);
  assert.ok(Math.abs(worldPos(b)[1] - 3.0) < 0.02, `B debe alcanzar 3.0, obtenido ${worldPos(b)[1]}`);

  // Verificar serialización de rideWithSeparator, stayPutBelowSeparator y restSegDist
  const nodeToUid = new Map([[a, 'a'], [m1, 'm1'], [m2, 'm2'], [m3, 'm3'], [p, 'p'], [b, 'b']]);
  const getUid = (n) => nodeToUid.get(n) || null;
  const rawM1 = serializeConstraintsData(m1.userData.constraints, getUid);
  const rawM3 = serializeConstraintsData(m3.userData.constraints, getUid);
  assert.equal(rawM1[0].stayPutBelowSeparator, true);
  assert.equal(rawM1[0].rideWithSeparator, false);
  assert.ok(Math.abs(rawM1[0].restSegDist - 1.0) < 1e-3, `restSegDist debe guardarse en 1.0, obtenido ${rawM1[0].restSegDist}`);
  assert.equal(rawM3[0].stayPutBelowSeparator, true);
  assert.equal(rawM3[0].rideWithSeparator, true);
  assert.equal(rawM3[0].restSegDist, null);
});

test('Punto P guardado previamente como telescópico (o en Estación 14) sí permite subir más allá de maxDist', () => {
  const scene = new Scene();
  const a = node(scene, 0, 0.22, 0);
  const mLow1 = node(scene, 0, 0.52, 0);
  const mLow2 = node(scene, 0, 0.92, 0);
  const p = node(scene, 0, 1.37, 0);
  p.isHydraulicWaypoint = true;
  const collar = node(scene, 0, 1.37, 0);
  const b = node(scene, 0, 2.52, 0);

  applyHydraulicAssembly(
    {
      rigId: 'rig_old_saved_p',
      name: 'P antiguo telescópico',
      anchorA: a,
      anchorB: b,
      intermediates: [mLow1, mLow2],
      waypoints: [
        {
          role: 'P',
          node: p,
          moveMode: 'freeze',
          telescoping: true,
          linkedTargets: [collar],
          useMinDist: true,
          minDist: 0.05,
          minNextDist: 0.05,
          useMaxDist: true,
          maxDist: 1.48,
          maxNextDist: 1.48,
        },
      ],
      chainOrder: [
        { kind: 'A', node: a },
        { kind: 'M', node: mLow1 },
        { kind: 'M', node: mLow2 },
        { kind: 'P', node: p },
        { kind: 'B', node: b },
      ],
      telescoping: true,
      useMinDist: true,
      minDist: 0.84,
      useMaxDist: true,
      maxDist: 2.96,
    },
    scene,
    { preservePositions: true }
  );

  // Oculto sin selección; visible y seleccionable al seleccionar cualquier pieza del modelo
  const cam = new PerspectiveCamera(50, 1, 0.1, 100);
  cam.position.set(0, 1.5, 8);
  cam.lookAt(0, 1.5, 0);
  cam.updateMatrixWorld(true);
  cam.updateViewMatrix();
  assert.ok(
    !getPickableConstraintMarkers(cam, scene, 800, 600, { selected: null }).some((m) => m.kind === 'waypoint' && m.node === p),
    'P telescópico guardado debe estar oculto sin selección'
  );
  assert.ok(
    getPickableConstraintMarkers(cam, scene, 800, 600, { selected: b }).some((m) => m.kind === 'waypoint' && m.node === p),
    'P telescópico guardado debe ser seleccionable al seleccionar el modelo'
  );

  evaluateSceneConstraints(scene);
  const mLow1Before = worldPos(mLow1)[1];
  const mLow2Before = worldPos(mLow2)[1];

  // Subir P muy por encima de 0.22 + 1.48 = 1.70
  p.position.set(0, 2.42, 0);
  evaluateSceneConstraints(scene, { selected: p, selectedList: [p], gizmoDragging: true, gizmoDragAxis: [0, 1, 0] });

  const cWp = p.userData.constraints.find((c) => c.type === 'waypoint');
  assert.ok(Math.abs(worldPos(p)[1] - 2.42) < 1e-2, `P debe subir a 2.42, obtenido ${worldPos(p)[1]}`);
  assert.ok(Math.abs(cWp.maxDist - 2.2) < 1e-2, `maxDist debe ampliarse a 2.2, obtenido ${cWp.maxDist}`);
  assert.ok(Math.abs(worldPos(collar)[1] - 2.42) < 1e-2, 'collar vinculado debe subir con P');
  assert.ok(Math.abs(worldPos(b)[1] - 3.57) < 1e-2, 'B debe subir con P');
  assert.ok(Math.abs(worldPos(mLow1)[1] - mLow1Before) < 1e-3, `mLow1 abajo no debe separarse (${mLow1Before} -> ${worldPos(mLow1)[1]})`);
  assert.ok(Math.abs(worldPos(mLow2)[1] - mLow2Before) < 1e-3, `mLow2 abajo no debe separarse (${mLow2Before} -> ${worldPos(mLow2)[1]})`);

  // Regresar B a su reposo (2.52): P vuelve a 1.37 sin superponerse con B
  b.position.set(0, 2.52, 0);
  evaluateSceneConstraints(scene, { selected: b });
  assert.ok(Math.abs(worldPos(p)[1] - 1.37) < 1e-2, `P debe regresar a 1.37, obtenido ${worldPos(p)[1]}`);
  assert.ok(Math.abs(worldPos(collar)[1] - 1.37) < 1e-2, 'collar debe regresar a 1.37');
  assert.ok(Math.abs(worldPos(mLow1)[1] - mLow1Before) < 1e-3, 'mLow1 sigue en su reposo exacto');

  // Bajar B hasta el fondo (0.62 -> P baja a 0.27, B frena sin superponerse en 1.42): los de abajo bajan normal
  b.position.set(0, 0.62, 0);
  evaluateSceneConstraints(scene, { selected: b });
  assert.ok(worldPos(mLow1)[1] < mLow1Before - 0.1, `mLow1 debe bajar con P y B (${mLow1Before} -> ${worldPos(mLow1)[1]})`);
  assert.ok(worldPos(mLow2)[1] < mLow2Before - 0.2, `mLow2 debe bajar con P y B (${mLow2Before} -> ${worldPos(mLow2)[1]})`);
  assert.ok(Math.abs(worldPos(b)[1] - worldPos(p)[1] - 1.15) < 1e-2, 'P y B nunca deben superponerse');

  // Volver a subir B al máximo ampliado: los de abajo topan en su reposo exacto
  b.position.set(0, 3.57, 0);
  evaluateSceneConstraints(scene, { selected: b });
  assert.ok(Math.abs(worldPos(mLow1)[1] - mLow1Before) < 1e-3, `mLow1 debe topar en reposo (${mLow1Before} -> ${worldPos(mLow1)[1]})`);
  assert.ok(Math.abs(worldPos(mLow2)[1] - mLow2Before) < 1e-3, `mLow2 debe topar en reposo (${mLow2Before} -> ${worldPos(mLow2)[1]})`);

  // Con ignoreRigId (asistente abierto), P se mueve libre incluso sin afectar B
  p.position.set(0, 4.0, 0);
  evaluateSceneConstraints(scene, { selected: p, ignoreRigId: 'rig_old_saved_p' });
  assert.ok(Math.abs(worldPos(p)[1] - 4.0) < 1e-3, 'ignoreRigId debe pausar el rig mientras se edita en el asistente');
});

test('RINT se dibuja al seleccionar y mientras no ha salido la parte rotatable de RINT, R/R2 en la base puede rotar', () => {
  const makeMockCtx = () => {
    const texts = [];
    const noop = () => {};
    return {
      texts,
      save: noop, restore: noop, beginPath: noop, moveTo: noop, lineTo: noop,
      arc: noop, stroke: noop, fill: noop, setLineDash: noop, closePath: noop,
      ellipse: noop, translate: noop, rotate: noop, scale: noop,
      strokeText(t) { texts.push(String(t)); },
      fillText(t) { texts.push(String(t)); },
      set strokeStyle(_) {}, set fillStyle(_) {}, set lineWidth(_) {},
      set font(_) {}, set textAlign(_) {}, set textBaseline(_) {},
      set globalAlpha(_) {}, set lineCap(_) {}, set lineJoin(_) {},
    };
  };

  // 1) R + RINT (1 eje Z)
  const scene = new Scene();
  const a = node(scene, 0, 0.22, 0);
  const wp = node(scene, 0, 1.0, 0);
  wp.isHydraulicWaypoint = true;
  wp.userData = { isHydraulicWaypoint: true, waypointRole: 'RINT' };
  const collar = node(scene, 0, 1.0, 0);
  const b = node(scene, 0, 1.7, 0);
  const m1 = new Mesh(new CylinderGeometry(0.1, 0.1, 0.7), new StandardMaterial());
  const m2 = new Mesh(new CylinderGeometry(0.08, 0.08, 0.7), new StandardMaterial());
  scene.add(m1, m2);
  applyHydraulicAssembly(
    {
      rigId: 'rig_r_rint',
      name: 'R + RINT',
      anchorA: a,
      anchorB: b,
      intermediates: [m1, m2],
      waypoints: [{
        role: 'RINT',
        node: wp,
        linkedTargets: [collar],
        axisDir: [0, 0, 1],
        moveMode: 'freeze',
        telescoping: true,
        useMinDist: true,
        minDist: 0.4,
        minNextDist: 0.4,
        useMaxDist: true,
        maxDist: 1.4,
        maxNextDist: 1.2,
      }],
      chainOrder: [
        { kind: 'A', node: a },
        { kind: 'M', node: m1 },
        { kind: 'RINT', node: wp },
        { kind: 'M', node: m2 },
        { kind: 'B', node: b },
      ],
      joints: [{ id: 'ja_r', type: 'R', node: a, localOffset: [0, 0, 0], axisDir: [0, 0, 1], lockAxes: true }],
      telescoping: true,
      useMinDist: true,
      minDist: 0.8,
      useMaxDist: true,
      maxDist: 2.6,
    },
    scene,
    { preservePositions: true }
  );

  // Verificar que drawConstraintsOverlay no lanza ReferenceError y sí dibuja RINT y R
  const cam = new PerspectiveCamera(50, 1, 0.1, 100);
  cam.position.set(0, 1.5, 6);
  cam.lookAt(0, 1.2, 0);
  cam.updateMatrixWorld(true);
  cam.updateViewMatrix();
  const ctx = makeMockCtx();
  drawConstraintsOverlay(ctx, cam, scene, 800, 600, { selected: b });
  assert.ok(ctx.texts.includes('RINT'), `drawConstraintsOverlay debe dibujar RINT, textos: ${ctx.texts.join(', ')}`);
  assert.ok(ctx.texts.includes('R'), `drawConstraintsOverlay debe dibujar R, textos: ${ctx.texts.join(', ')}`);

  evaluateSceneConstraints(scene, { selected: b });
  const cWp = wp.userData.constraints.find((c) => c.type === 'waypoint');
  assert.equal(cWp._isExtended, false, 'RINT empieza retraído');

  // Arrastrar B en X y Z mientras RINT NO ha salido: R debe rotar en XY y bloquear Z
  b.position.set(0.9, 1.35, 0.5);
  evaluateSceneConstraints(scene, { selected: b, selectedList: [b], gizmoDragging: true, gizmoDragAxis: [1, 0, 0] });
  const wpPos1 = worldPos(wp);
  const bPos1 = worldPos(b);
  assert.ok(wpPos1[0] > 0.35, `R debe inclinar wp en X cuando RINT no ha salido, wp.x=${wpPos1[0]}`);
  assert.ok(bPos1[0] > 0.7, `B debe poder moverse en X con la rotación de R, b.x=${bPos1[0]}`);
  assert.ok(Math.abs(bPos1[2]) < 1e-3, `R (eje Z) debe mantener a B en el plano XY, b.z=${bPos1[2]}`);
  assert.ok(Math.abs(worldPos(collar)[0] - wpPos1[0]) < 1e-3, 'collar vinculado debe rotar junto con RINT');
  assert.equal(cWp._isExtended, false, 'RINT sigue bloqueado porque no ha salido');

  // Verificar que A -> wp -> B sigue completamente alineado (recto)
  const v1 = [wpPos1[0] - worldPos(a)[0], wpPos1[1] - worldPos(a)[1]];
  const v2 = [bPos1[0] - wpPos1[0], bPos1[1] - wpPos1[1]];
  const l1 = Math.hypot(v1[0], v1[1]);
  const l2 = Math.hypot(v2[0], v2[1]);
  const dot = (v1[0] * v2[0] + v1[1] * v2[1]) / (l1 * l2);
  assert.ok(dot > 0.999, `el pistón retraído debe seguir recto al rotar R, dot=${dot}`);

  // 2) R2 + RINT (libre 3D)
  const s2 = new Scene();
  const a2 = node(s2, 0, 0.22, 0);
  const wp2 = node(s2, 0, 1.0, 0);
  wp2.isHydraulicWaypoint = true;
  const b2 = node(s2, 0, 1.7, 0);
  applyHydraulicAssembly(
    {
      rigId: 'rig_r2_rint',
      name: 'R2 + RINT',
      anchorA: a2,
      anchorB: b2,
      intermediates: [],
      waypoints: [{
        role: 'RINT',
        node: wp2,
        axisDir: [0, 0, 1],
        moveMode: 'freeze',
        telescoping: true,
        useMinDist: true,
        minDist: 0.4,
        minNextDist: 0.4,
        useMaxDist: true,
        maxDist: 1.4,
        maxNextDist: 1.2,
      }],
      chainOrder: [{ kind: 'A', node: a2 }, { kind: 'RINT', node: wp2 }, { kind: 'B', node: b2 }],
      joints: [{ id: 'ja_r2', type: 'R2', node: a2, localOffset: [0, 0, 0], axisDir: [0, 0, 1], lockAxes: true }],
      telescoping: true,
      useMinDist: true,
      minDist: 0.8,
      useMaxDist: true,
      maxDist: 2.6,
    },
    s2,
    { preservePositions: true }
  );
  evaluateSceneConstraints(s2, { selected: b2 });
  b2.position.set(0.6, 1.3, 0.6);
  evaluateSceneConstraints(s2, { selected: b2, selectedList: [b2], gizmoDragging: true, gizmoDragAxis: [1, 0, 1] });
  assert.ok(worldPos(wp2)[0] > 0.2 && worldPos(wp2)[2] > 0.2, `R2 debe rotar en 3D (X y Z) mientras RINT no ha salido: ${worldPos(wp2)}`);

  // 3) Cadena multi-punto R + P + RINT: mientras ninguno ha salido, R en la base rota toda la cadena recta
  const s3 = new Scene();
  const a3 = node(s3, 0, 0.22, 0);
  const p3 = node(s3, 0, 0.9, 0);
  p3.isHydraulicWaypoint = true;
  const r3 = node(s3, 0, 1.6, 0);
  r3.isHydraulicWaypoint = true;
  const b3 = node(s3, 0, 2.3, 0);
  applyHydraulicAssembly(
    {
      rigId: 'rig_chain_r_p_rint',
      name: 'R + P + RINT',
      anchorA: a3,
      anchorB: b3,
      intermediates: [],
      waypoints: [
        { role: 'P', node: p3, moveMode: 'stretch', telescoping: true, useMinDist: true, minDist: 0.3, minNextDist: 0.3, useMaxDist: true, maxDist: 1.2, maxNextDist: 1.2 },
        { role: 'RINT', node: r3, axisDir: [0, 0, 1], moveMode: 'freeze', telescoping: true, useMinDist: true, minDist: 0.3, minNextDist: 0.3, useMaxDist: true, maxDist: 1.2, maxNextDist: 1.2 },
      ],
      chainOrder: [{ kind: 'A', node: a3 }, { kind: 'P', node: p3 }, { kind: 'RINT', node: r3 }, { kind: 'B', node: b3 }],
      joints: [{ id: 'ja_ch_r', type: 'R', node: a3, localOffset: [0, 0, 0], axisDir: [0, 0, 1], lockAxes: true }],
      telescoping: true,
      useMinDist: true,
      minDist: 0.9,
      useMaxDist: true,
      maxDist: 3.6,
    },
    s3,
    { preservePositions: true }
  );
  evaluateSceneConstraints(s3, { selected: b3 });
  b3.position.set(1.0, 1.9, 0.4);
  evaluateSceneConstraints(s3, { selected: b3, selectedList: [b3], gizmoDragging: true, gizmoDragAxis: [1, 0, 0] });
  assert.ok(worldPos(p3)[0] > 0.25 && worldPos(r3)[0] > 0.5, `R en cadena multi-punto debe inclinar P y RINT: P=${worldPos(p3)[0]}, RINT=${worldPos(r3)[0]}`);
  assert.ok(Math.abs(worldPos(b3)[2]) < 1e-3, `R en cadena multi-punto debe mantener B en el plano XY: b.z=${worldPos(b3)[2]}`);
});

test('motor interactivo bidireccional: mover pistón o árbol de levas mueve cigüeñal, engranajes, válvulas y resortes', async () => {
  const scene = new Scene();
  const motor = node(scene, 0, 0, 0);
  const crank = node(motor, 0, 0.5, 0);
  const p1 = node(motor, -0.9, 0, 0);
  const p2 = node(motor, -0.3, 0, 0);
  const r1 = node(motor, -0.9, 0, 0);
  const cam = node(motor, 0, 1.87, 0);
  const fan = node(motor, -1.5, 1.0, 0.5);
  const vIn = node(motor, -0.9, 1.69, -0.11);
  const spIn = node(motor, -0.9, 1.69, -0.11);

  addNodeConstraint(p1, 'crank', { target: crank, crankRadius: 0.22, rodLength: 0.72, phase: 0, localOffset: [-0.9, 0, 0], rigRole: 'piston' });
  addNodeConstraint(p2, 'crank', { target: crank, crankRadius: 0.22, rodLength: 0.72, phase: Math.PI, localOffset: [-0.3, 0, 0], rigRole: 'piston' });
  addNodeConstraint(r1, 'crank', { target: crank, crankRadius: 0.22, rodLength: 0.72, phase: 0, localOffset: [-0.9, 0, 0], rigRole: 'rod' });
  addNodeConstraint(cam, 'crank', { target: crank, rigRole: 'gear', gearRatio: 0.5, phase: 0, axisDir: [1, 0, 0] });
  addNodeConstraint(fan, 'crank', { target: crank, rigRole: 'gear', gearRatio: 2.0, phase: 0, axisDir: [1, 0, 0] });
  addNodeConstraint(vIn, 'crank', { target: crank, rigRole: 'valve', gearRatio: 0.5, crankRadius: 0.088, rodLength: 0.2, phase: 0, localOffset: [-0.9, 1.19, -0.11] });
  addNodeConstraint(spIn, 'crank', { target: crank, rigRole: 'spring', gearRatio: 0.5, crankRadius: 0.088, rodLength: 0.2, phase: 0, localOffset: [-0.9, 1.19, -0.11] });

  // Estado inicial (crank = 0°): P1 arriba (1.44), P2 abajo (1.00), válvula abierta (1.602) y resorte comprimido
  evaluateSceneConstraints(scene);
  assert.ok(Math.abs(p1.position.y - 1.44) < 1e-4, `P1 en TDC: ${p1.position.y}`);
  assert.ok(Math.abs(p2.position.y - 1.00) < 1e-4, `P2 en BDC: ${p2.position.y}`);
  assert.ok(Math.abs(vIn.position.y - (1.69 - 0.088)) < 1e-4, `válvula abierta en phase 0: ${vIn.position.y}`);
  assert.ok(spIn.scale.y < 0.6, `resorte comprimido al abrir válvula: ${spIn.scale.y}`);

  // 1) Arrastrar P1 hacia abajo -> gira el cigüeñal, sube P2, gira árbol de levas y ventilador
  p1.position.y = 1.05;
  evaluateSceneConstraints(scene, { selected: p1, selectedList: [p1] });
  const crankA1 = 2 * Math.atan2(crank.quaternion.x, crank.quaternion.w);
  assert.ok(Math.abs(crankA1) > 1.8, `mover P1 debe girar el cigüeñal: ${crankA1}`);
  assert.ok(p2.position.y > 1.35, `P2 debe subir al bajar P1: ${p2.position.y}`);
  const camA1 = 2 * Math.atan2(cam.quaternion.x, cam.quaternion.w);
  const fanA1 = 2 * Math.atan2(fan.quaternion.x, fan.quaternion.w);
  assert.ok(Math.abs(camA1 - crankA1 * 0.5) < 1e-3, `levas a 0.5x: cam=${camA1}, expected=${crankA1 * 0.5}`);
  assert.ok(Math.abs(Math.sin(fanA1) - Math.sin(crankA1 * 2.0)) < 1e-3, `ventilador a 2x`);

  // 2) Girar el árbol de levas -> mueve el cigüeñal a 2x y cierra/abre la válvula
  const prevCamA = camA1;
  const nextCamA = prevCamA + 0.8;
  cam.quaternion.set(Math.sin(nextCamA / 2), 0, 0, Math.cos(nextCamA / 2));
  evaluateSceneConstraints(scene, { selected: cam, selectedList: [cam] });
  const crankA2 = 2 * Math.atan2(crank.quaternion.x, crank.quaternion.w);
  assert.ok(Math.abs(Math.sin(crankA2 - crankA1) - Math.sin(1.6)) < 1e-2, `girar levas 0.8 rad debe girar cigüeñal ~1.6 rad`);
  assert.ok(vIn.position.y > 1.68, `válvula cerrada fuera de lóbulo: ${vIn.position.y}`);
  assert.ok(Math.abs(spIn.scale.y - 1.0) < 1e-3, `resorte extendido con válvula cerrada: ${spIn.scale.y}`);

  // 3) Verificar que la plantilla trae el motor completo usando hidráulicos REALES para pistones y bielas
  const data = createBlankProjectSceneData('hydraulic');
  const motorNode = data.nodes.find((n) => n.name.includes('Motor 4 Cilindros'));
  assert.ok(motorNode, 'falta estación 52 del motor');
  const roleCounts = new Map();
  const cylRigs = new Set();
  const rodRigs = new Map();
  const rodHingeCount = new Map();
  const walk = (arr) => {
    for (const n of arr || []) {
      for (const c of n.constraints || []) {
        if (c.type === 'crank') roleCounts.set(c.rigRole, (roleCounts.get(c.rigRole) || 0) + 1);
        if (c.rigId?.startsWith('tpl_hyd_motor_cyl_')) cylRigs.add(c.rigId);
        if (c.rigId?.startsWith('tpl_hyd_motor_rod_')) {
          if (c.type === 'piston') rodRigs.set(c.rigId, c);
          if (c.type === 'hinge') rodHingeCount.set(c.rigId, (rodHingeCount.get(c.rigId) || 0) + 1);
        }
      }
      walk(n.children);
    }
  };
  walk([motorNode]);
  assert.equal(cylRigs.size, 4, '4 guías hidráulicas lineales de cilindro');
  assert.equal(rodRigs.size, 4, '4 bielas hidráulicas rígidas');
  for (const [rigId, c] of rodRigs.entries()) {
    assert.ok(Math.abs(Number(c.minDist) - 0.72) < 1e-4 && Math.abs(Number(c.maxDist) - 0.72) < 1e-4, `${rigId} debe tener largo fijo 0.72`);
    assert.equal(rodHingeCount.get(rigId), 2, `${rigId} debe tener articulaciones R + R`);
  }
  assert.equal(roleCounts.get('gear'), 4, '4 ejes engranados (intermedio, levas, ventilador, alternador)');
  assert.equal(roleCounts.get('valve'), 8, '8 válvulas');
  assert.equal(roleCounts.get('spring'), 8, '8 resortes');

  // 4) Restaurar la escena real y validar movimiento bidireccional + marcadores R en el motor hidráulico
  const liveScene = new Scene();
  await restoreProjectSceneData(data, { viewport: { scene: liveScene }, sceneStore: { userObjects: [] }, lighting: {} });
  liveScene.updateMatrixWorld(true, true);
  const findByName = (r, name) => (r?.name === name ? r : (r?.children || []).map((ch) => findByName(ch, name)).find(Boolean));
  const liveMotor = liveScene.children.find((n) => (n.name || '').includes('Motor 4 Cilindros'));
  const liveCrank = findByName(liveMotor, 'Cigüeñal');
  const liveCam = findByName(liveMotor, 'Árbol de Levas');
  const livePistons = [1, 2, 3, 4].map((i) => findByName(liveMotor, `Pistón ${i}`));
  const liveCrankPins = [1, 2, 3, 4].map((i) => findByName(liveMotor, `Anclaje A Cil ${i} (R)`));
  const livePistonPins = [1, 2, 3, 4].map((i) => findByName(liveMotor, `Anclaje B Cil ${i} (R)`));
  const wp = (o) => [o.matrixWorld.elements[12], o.matrixWorld.elements[13], o.matrixWorld.elements[14]];
  const dist3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const angleX = (o) => 2 * Math.atan2(o.quaternion.x, o.quaternion.w);

  evaluateSceneConstraints(liveScene);
  for (let s = 0; s <= 16; s++) {
    const a = (s / 16) * Math.PI * 4;
    liveCrank.quaternion.set(Math.sin(a / 2), 0, 0, Math.cos(a / 2));
    evaluateSceneConstraints(liveScene, { selected: liveCrank, selectedList: [liveCrank] });
    liveScene.updateMatrixWorld(true, true);
    for (let i = 0; i < 4; i++) {
      assert.ok(Math.abs(dist3(wp(liveCrankPins[i]), wp(livePistonPins[i])) - 0.72) < 1e-3, `biela ${i + 1} debe conservar largo 0.72`);
    }
  }

  // Arrastrar Pistón 1 de golpe hacia abajo -> gira cigüeñal, sube Pistón 2 y conserva largos de biela
  liveCrank.quaternion.set(0, 0, 0, 1);
  evaluateSceneConstraints(liveScene, { selected: liveCrank, selectedList: [liveCrank] });
  livePistons[0].position.y = 1.05;
  evaluateSceneConstraints(liveScene, { selected: livePistons[0], selectedList: [livePistons[0]] });
  assert.ok(Math.abs(angleX(liveCrank)) > 1.8, `arrastrar Pistón 1 debe girar cigüeñal: ${angleX(liveCrank)}`);
  assert.ok(livePistons[1].position.y > 1.30, `Pistón 2 debe subir: ${livePistons[1].position.y}`);

  // Arrastrar Pistón 1 fuera de carrera (pasado PMI y PMS) y lateralmente -> queda dentro de su camisa
  livePistons[0].position.y = 0.7;
  evaluateSceneConstraints(liveScene, { selected: livePistons[0], selectedList: [livePistons[0]] });
  assert.ok(Math.abs(livePistons[0].position.y - 1.0) < 1e-3, `Pistón 1 frenado en PMI: ${livePistons[0].position.y}`);
  livePistons[0].position.y = 1.9;
  livePistons[0].position.x += 0.5;
  evaluateSceneConstraints(liveScene, { selected: livePistons[0], selectedList: [livePistons[0]] });
  assert.ok(Math.abs(livePistons[0].position.y - 1.44) < 1e-3, `Pistón 1 frenado en PMS: ${livePistons[0].position.y}`);
  assert.ok(Math.abs(livePistons[0].position.x - (-0.9)) < 1e-3, `Pistón 1 bloqueado en su eje X: ${livePistons[0].position.x}`);

  // Girar Árbol de Levas -> mueve cigüeñal y actualiza los 4 pistones hidráulicos en el mismo cuadro
  const nextLiveCam = angleX(liveCam) + 0.8;
  liveCam.quaternion.set(Math.sin(nextLiveCam / 2), 0, 0, Math.cos(nextLiveCam / 2));
  evaluateSceneConstraints(liveScene, { selected: liveCam, selectedList: [liveCam] });
  assert.ok(livePistons[0].position.y < 1.35 && livePistons[1].position.y > 1.10, 'girar levas debe mover pistones hidráulicos');

  // Marcadores R reales visibles al seleccionar Pistón 1 o Cigüeñal
  const vCam = new PerspectiveCamera(50, 1.6, 0.1, 100);
  vCam.position.set(0.6, 1.2, -9.5);
  vCam.lookAt(0.6, 1.0, -13.4);
  vCam.updateMatrixWorld(true, true);
  assert.equal(getPickableConstraintMarkers(vCam, liveScene, 800, 500, { selected: livePistons[0] }).filter((m) => m.role === 'R').length, 2, 'Pistón 1 muestra marcadores R de su biela');
  assert.equal(getPickableConstraintMarkers(vCam, liveScene, 800, 500, { selected: liveCrank }).filter((m) => m.role === 'R').length, 9, 'Cigüeñal muestra su R y los 8 R de las 4 bielas');
});




