import test from 'node:test';
import assert from 'node:assert/strict';

import { Quat } from '../src/math/Quat.js';
import { Vec3 } from '../src/math/Vec3.js';
import { Object3D } from '../src/core/Object3D.js';
import { QuaternionKeyframeTrack } from '../src/animation/KeyframeTracks.js';
import { AnimationClip } from '../src/animation/AnimationClip.js';
import { AnimationTimeline } from '../src/animation/AnimationTimeline.js';

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;

function quatAxisAngle(ax, ay, az, deg) {
  return new Quat().setFromAxisAngle(new Vec3(ax, ay, az).normalize(), deg * DEG);
}

function signedAngleAroundX(q) {
  // Exact signed angle for pure X rotations
  return 2 * Math.atan2(q.x, q.w) * RAD;
}

function approxEq(a, b, tol = 0.25, msg = '') {
  assert.ok(Math.abs(a - b) <= tol, `${msg} (expected ${b}, got ${a})`);
}

test('QuaternionKeyframeTrack preserva el sentido al superar 180° y al volver a negativo', () => {
  const tr = new QuaternionKeyframeTrack('Arm.quaternion', [], []);
  const q0 = quatAxisAngle(1, 0, 0, 0);
  const q150 = quatAxisAngle(1, 0, 0, 150);
  const q200 = quatAxisAngle(1, 0, 0, 200);
  const q330 = quatAxisAngle(1, 0, 0, 330);
  const q360 = quatAxisAngle(1, 0, 0, 360);
  const q50 = quatAxisAngle(1, 0, 0, 50);
  const qNeg30 = quatAxisAngle(1, 0, 0, -30);

  tr.setKeyframe(0, [q0.x, q0.y, q0.z, q0.w]);
  tr.setKeyframe(1, [q150.x, q150.y, q150.z, q150.w]);
  assert.equal(tr.preserveSign, true);

  const out = new Quat();
  tr.evaluate(0.5, out);
  approxEq(signedAngleAroundX(out), 75, 0.25, '0° -> 150° midpoint');

  // Retoque de +50° en la misma dirección (150° -> 200°): antes saltaba a -80°
  tr.setKeyframe(1, [q200.x, q200.y, q200.z, q200.w]);
  tr.evaluate(0.5, out);
  approxEq(signedAngleAroundX(out), 100, 0.25, '0° -> 200° midpoint debe seguir positivo');

  // Continúa hasta 330°
  tr.setKeyframe(1, [q330.x, q330.y, q330.z, q330.w]);
  tr.evaluate(0.5, out);
  approxEq(signedAngleAroundX(out), 165, 0.25, '0° -> 330° midpoint');

  // Exactamente 360° (antipodal -q0): usa axisHints [1,0,0] sin NaN ni salto a 0°
  tr.setKeyframe(1, [q360.x, q360.y, q360.z, q360.w]);
  tr.evaluate(0.5, out);
  assert.ok(Number.isFinite(out.x) && Number.isFinite(out.w));
  approxEq(Math.abs(out.x), 1, 0.02, '0° -> 360° midpoint debe rotar 180° en X');
  approxEq(out.w, 0, 0.02, '0° -> 360° midpoint w ≈ 0');

  // Regresar suavemente cruzando 0° hasta -30°
  tr.setKeyframe(1, [q200.x, q200.y, q200.z, q200.w]);
  tr.setKeyframe(1, [q50.x, q50.y, q50.z, q50.w]);
  tr.evaluate(0.5, out);
  approxEq(signedAngleAroundX(out), 25, 0.25, '0° -> 50° midpoint');

  tr.setKeyframe(1, [qNeg30.x, qNeg30.y, qNeg30.z, qNeg30.w]);
  tr.evaluate(0.5, out);
  approxEq(signedAngleAroundX(out), -15, 0.25, '0° -> -30° midpoint');
});

test('Rotación combinada Z=60° luego X=150° -> X=200° no invierte el recorrido', () => {
  const tr = new QuaternionKeyframeTrack('Bone.quaternion', [], []);
  const qZ60 = quatAxisAngle(0, 0, 1, 60);
  const q150 = qZ60.clone().multiply(quatAxisAngle(1, 0, 0, 150));
  const q200 = qZ60.clone().multiply(quatAxisAngle(1, 0, 0, 200));

  tr.setKeyframe(0, [qZ60.x, qZ60.y, qZ60.z, qZ60.w]);
  tr.setKeyframe(1, [q150.x, q150.y, q150.z, q150.w]);

  const out = new Quat();
  tr.evaluate(0.5, out);
  const relMidBefore = qZ60.clone().invert().multiply(out);
  approxEq(signedAngleAroundX(relMidBefore), 75, 0.3, 'Z=60° + X=150° midpoint');

  tr.setKeyframe(1, [q200.x, q200.y, q200.z, q200.w]);
  tr.evaluate(0.5, out);
  const relMidAfter = qZ60.clone().invert().multiply(out);
  approxEq(signedAngleAroundX(relMidAfter), 100, 0.3, 'Z=60° + X=200° midpoint debe seguir positivo');
});

test('Arrastre único > 180° usando rotDelta conserva el arco arrastrado', () => {
  const obj = new Object3D();
  obj.name = 'Arm';
  const tl = new AnimationTimeline();
  tl.autoKeyframe = true;
  tl.defaultDuration = 2;

  tl.insertKeyframe(obj, 0, { properties: ['quaternion'] });

  const q210 = quatAxisAngle(1, 0, 0, 210);
  obj.quaternion.copy(q210);
  tl.recordAutoKeyframe([obj], {
    properties: ['quaternion'],
    unified: false,
    time: 1,
    rotDelta: { angle: 210 * DEG },
  });

  const clip = tl.currentClip;
  const tr = clip.tracks.find((t) => t.isQuaternionTrack);
  assert.ok(tr, 'debe existir pista de cuaterniones');
  assert.equal(tr.preserveSign, true);

  const out = new Quat();
  tr.evaluate(0.5, out);
  approxEq(signedAngleAroundX(out), 105, 0.3, 'drag único de +210° debe interpolar por +105°');
});

test('Undo/Redo snapshot, clone y moveKeyframe preservan preserveSign y axisHints', () => {
  const tr = new QuaternionKeyframeTrack('Cube.quaternion', [], []);
  const q0 = quatAxisAngle(0, 1, 0, 0);
  const q150 = quatAxisAngle(0, 1, 0, 150);
  const q200 = quatAxisAngle(0, 1, 0, 200);
  const q360 = quatAxisAngle(0, 1, 0, 360);

  tr.setKeyframe(0, [q0.x, q0.y, q0.z, q0.w]);
  tr.setKeyframe(1, [q150.x, q150.y, q150.z, q150.w]);
  tr.setKeyframe(1, [q200.x, q200.y, q200.z, q200.w]);
  const snap200 = tr.captureSnapshot();

  tr.setKeyframe(1, [q360.x, q360.y, q360.z, q360.w]);
  const cloned = tr.clone();
  assert.equal(cloned.preserveSign, true);
  assert.ok(Array.isArray(cloned.axisHints) && cloned.axisHints[1]);
  approxEq(cloned.axisHints[1][1], 1, 0.01, 'axisHint debe apuntar en Y');

  const out = new Quat();
  cloned.moveKeyframe(1, 2);
  cloned.evaluate(1, out);
  approxEq(Math.abs(out.y), 1, 0.02, 'moveKeyframe conserva axisHint para 360° en Y');

  tr.restoreSnapshot(snap200);
  assert.equal(tr.preserveSign, true);
  tr.evaluate(0.5, out);
  const angY = 2 * Math.atan2(out.y, out.w) * RAD;
  approxEq(angY, 100, 0.3, 'restoreSnapshot restaura el recorrido continuo de 200°');
});

test('Pistas importadas sin editar (preserveSign=false) mantienen ruta más corta', () => {
  const q0 = quatAxisAngle(1, 0, 0, 0);
  const q200 = quatAxisAngle(1, 0, 0, 200); // w < 0
  const tr = new QuaternionKeyframeTrack(
    'Imported.quaternion',
    [0, 1],
    [q0.x, q0.y, q0.z, q0.w, q200.x, q200.y, q200.z, q200.w]
  );
  assert.equal(tr.preserveSign, false);

  const out = new Quat();
  tr.evaluate(0.5, out);
  approxEq(signedAngleAroundX(out), -80, 0.3, 'pista importada sin editar conserva shortest path (-80°)');

  // Al editarla por primera vez, fija el signo actual antes de aplicar el cambio
  const q210 = quatAxisAngle(1, 0, 0, 210);
  tr.setKeyframe(1, [q210.x, q210.y, q210.z, q210.w]);
  assert.equal(tr.preserveSign, true);
  tr.evaluate(0.5, out);
  approxEq(signedAngleAroundX(out), -75, 0.3, 'primera edición mantiene continuidad con la pose anterior');
});

test('Quat.slerp sin shortestPath=false es idéntico al comportamiento previo', () => {
  const a = quatAxisAngle(0, 0, 1, 0);
  const b = quatAxisAngle(0, 0, 1, 200);
  const out = a.clone().slerp(b, 0.5);
  const ang = 2 * Math.atan2(out.z, out.w) * RAD;
  approxEq(ang, -80, 0.3, 'slerp por defecto usa ruta más corta');
});
