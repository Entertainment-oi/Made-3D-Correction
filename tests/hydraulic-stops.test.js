import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene, Object3D, Mesh, CylinderGeometry, StandardMaterial } from '../made3d.module.js';
import { applyHydraulicAssembly, evaluateSceneConstraints, addNodeConstraint } from '../src/modules/rigging.js';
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
