import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene, Object3D, Mesh, CylinderGeometry, StandardMaterial } from '../made3d.module.js';
import {
  applyHydraulicAssembly,
  collectHydraulicAssemblies,
  evaluateSceneConstraints,
  addNodeConstraint,
  serializeConstraintsData,
  deserializeConstraintsData,
} from '../src/modules/rigging.js';
import { createBlankProjectSceneData } from '../editor/project/serializer/templates.js';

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

test('mover un Punto separador (P) amplía su límite y arrastra el resto', () => {
  const scene = new Scene();
  const a = node(scene, 0, 0, 0);
  const p = node(scene, 0, 1, 0);
  const b = node(scene, 0, 2, 0);
  const wp = { role: 'P', node: p, axisDir: [0, 0, 1], lockAxes: false };
  applyHydraulicAssembly(
    {
      rigId: 'rig_wp_p',
      name: 'Con Punto',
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

  // Inicializar estado de seguimiento
  evaluateSceneConstraints(scene);
  // Separar P hacia arriba (+0.6 en Y)
  p.position.set(0, 1.6, 0);
  evaluateSceneConstraints(scene, { selected: p });

  const cWp = p.userData.constraints.find((c) => c.type === 'waypoint');
  assert.ok(cWp, 'el nodo P debe tener restricción waypoint');
  assert.ok(Math.abs(cWp.maxDist - 1.6) < 1e-4, `maxDist esperado ~1.6, obtenido ${cWp.maxDist}`);
  assert.ok(Math.abs(worldPos(b)[1] - 2.6) < 1e-4, `B debe moverse a ~2.6, obtenido ${worldPos(b)[1]}`);

  // Si B intenta pasar más allá del tope recto desde P, se recorta al segmento
  b.position.set(0, 4.0, 0);
  evaluateSceneConstraints(scene, { selected: b });
  assert.ok(dist(p, b) <= cWp.maxDist + 0.02, `B no debe exceder el máximo desde P (${dist(p, b)} > ${cWp.maxDist})`);
});

test('INT (1 eje) mantiene línea recta antes del tope y se dobla solo en su eje al estirarse al máximo', () => {
  const scene = new Scene();
  const a = node(scene, 0, 0, 0);
  const intNode = node(scene, 0, 1, 0);
  const b = node(scene, 0, 2, 0);
  const wp = { role: 'INT', node: intNode, axisDir: [0, 0, 1], lockAxes: true };
  applyHydraulicAssembly(
    {
      rigId: 'rig_wp_int',
      name: 'Con INT',
      anchorA: a,
      anchorB: b,
      intermediates: [],
      waypoints: [wp],
      chainOrder: [
        { kind: 'A', node: a },
        { kind: 'INT', node: intNode, wp },
        { kind: 'B', node: b },
      ],
      joints: [],
      useMinDist: false,
      useMaxDist: false,
    },
    scene
  );

  // Estado inicial (sin estirar al máximo porque A->INT se acerca)
  evaluateSceneConstraints(scene);
  intNode.position.set(0, 0.8, 0);
  evaluateSceneConstraints(scene, { selected: intNode });
  const cWp = intNode.userData.constraints.find((c) => c.type === 'waypoint');
  assert.ok(cWp, 'debe existir restricción waypoint en INT');

  // Al intentar rotar INT directamente en 3 ejes, queda restringido al eje Z
  intNode.rotation.set(0.5, 0.4, 0.3);
  evaluateSceneConstraints(scene, { selected: intNode });
  assert.ok(Math.abs(intNode.rotation.x) < 1e-3, `rotation.x debe bloquearse en 0, obtenido ${intNode.rotation.x}`);
  assert.ok(Math.abs(intNode.rotation.y) < 1e-3, `rotation.y debe bloquearse en 0, obtenido ${intNode.rotation.y}`);
  assert.ok(Math.abs(intNode.rotation.z) > 0.2, `rotation.z debe conservar el giro proyectado en Z, obtenido ${intNode.rotation.z}`);

  // Estirar al máximo (1.0) y jalar B hacia un lado + en Z
  intNode.position.set(0, 1.0, 0);
  evaluateSceneConstraints(scene, { selected: intNode });
  b.position.set(0.7, 1.7, 0.6);
  evaluateSceneConstraints(scene, { selected: b });
  assert.equal(cWp._isExtended, true, 'INT debe marcarse como estirado al máximo');
  const posB = worldPos(b);
  assert.ok(Math.abs(posB[2]) < 1e-3, `INT en eje Z debe impedir doblarse en Z, obtenido z=${posB[2]}`);
  assert.ok(Math.abs(posB[0]) > 0.2, `INT en eje Z debe permitir doblarse en el plano XY, obtenido x=${posB[0]}`);
});

test('INT2 (libre) permite doblarse libremente en 3D al estirarse al máximo', () => {
  const scene = new Scene();
  const a = node(scene, 0, 0, 0);
  const int2 = node(scene, 0, 1, 0);
  const b = node(scene, 0, 2, 0);
  const wp = { role: 'INT2', node: int2, axisDir: [0, 0, 1], lockAxes: false };
  applyHydraulicAssembly(
    {
      rigId: 'rig_wp_int2',
      name: 'Con INT2',
      anchorA: a,
      anchorB: b,
      intermediates: [],
      waypoints: [wp],
      chainOrder: [
        { kind: 'A', node: a },
        { kind: 'INT2', node: int2, wp },
        { kind: 'B', node: b },
      ],
      joints: [],
      useMinDist: false,
      useMaxDist: false,
    },
    scene
  );

  evaluateSceneConstraints(scene);
  int2.position.set(0, 1.0, 0);
  evaluateSceneConstraints(scene, { selected: int2 });
  b.position.set(0.6, 1.6, 0.5);
  evaluateSceneConstraints(scene, { selected: b });

  const cWp = int2.userData.constraints.find((c) => c.type === 'waypoint');
  assert.equal(cWp._isExtended, true, 'INT2 debe marcarse como estirado al máximo');
  const posB = worldPos(b);
  assert.ok(Math.abs(posB[0]) > 0.2 && Math.abs(posB[2]) > 0.2, `INT2 debe doblarse libremente en X y Z, obtenido ${posB}`);
});

test('cadena multi-segmento [A, M1, INT, M2, B] sobrevive collectHydraulicAssemblies y serialización', () => {
  const scene = new Scene();
  const a = node(scene, 0, 0, 0);
  const m1 = node(scene, 0, 0.5, 0);
  const wpNode = node(scene, 0, 1, 0);
  const m2 = node(scene, 0, 1.5, 0);
  const b = node(scene, 0, 2, 0);
  a.name = 'Base A';
  m1.name = 'Tubo 1';
  wpNode.name = 'INT 1';
  m2.name = 'Tubo 2';
  b.name = 'Punta B';

  const wp = { role: 'INT', node: wpNode, axisDir: [1, 0, 0], lockAxes: true };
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
        { kind: 'INT', node: wpNode, wp },
        { kind: 'M', node: m2 },
        { kind: 'B', node: b },
      ],
      joints: [],
      useMinDist: false,
      useMaxDist: false,
    },
    scene
  );

  // Verificar que M1 apunta a (A, INT) y M2 apunta a (INT, B)
  const m1Piston = m1.userData.constraints.find((c) => c.type === 'piston');
  const m2Piston = m2.userData.constraints.find((c) => c.type === 'piston');
  assert.equal(m1Piston.target, a);
  assert.equal(m1Piston.anchorB, wpNode);
  assert.equal(m2Piston.target, wpNode);
  assert.equal(m2Piston.anchorB, b);

  // Roundtrip collectHydraulicAssemblies
  const rigs = collectHydraulicAssemblies(scene);
  assert.equal(rigs.length, 1);
  assert.equal(rigs[0].anchorA, a);
  assert.equal(rigs[0].anchorB, b);
  assert.equal(rigs[0].waypoints.length, 1);
  assert.equal(rigs[0].waypoints[0].role, 'INT');
  assert.equal(rigs[0].waypoints[0].node, wpNode);
  assert.equal(rigs[0].intermediates.length, 2);

  // Roundtrip serialización / deserialización por nodo
  const nodeToUid = new Map([
    [a, 'u_a'],
    [m1, 'u_m1'],
    [wpNode, 'u_wp'],
    [m2, 'u_m2'],
    [b, 'u_b'],
  ]);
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
  const m22 = node(scene2, 0, 1.5, 0);
  const b2 = node(scene2, 0, 2, 0);
  const uidToNode2 = new Map([
    ['u_a', a2],
    ['u_m1', m12],
    ['u_wp', wp2],
    ['u_m2', m22],
    ['u_b', b2],
  ]);
  for (const [uid, raw] of serializedByUid.entries()) {
    const targetNode = uidToNode2.get(uid);
    const list = deserializeConstraintsData(raw, uidToNode2);
    if (targetNode && list) targetNode.userData.constraints = list;
  }
  const rigs2 = collectHydraulicAssemblies(scene2);
  assert.equal(rigs2.length, 1);
  assert.equal(rigs2[0].waypoints.length, 1);
  assert.equal(rigs2[0].waypoints[0].role, 'INT');
  assert.equal(rigs2[0].waypoints[0].node, wp2);
  assert.equal(rigs2[0].anchorA, a2);
  assert.equal(rigs2[0].anchorB, b2);
  assert.equal(rigs2[0].intermediates.length, 2);
});
