import test from 'node:test';
import assert from 'node:assert/strict';
import { Mesh, BoxGeometry, StandardMaterial, Scene } from '../made3d.module.js';
import { AnimationTimeline } from '../src/modules/animation.js';

function setup() {
  const obj = new Mesh(new BoxGeometry(1, 1, 1), new StandardMaterial());
  obj.name = 'Cubo';
  const scene = new Scene();
  scene.add(obj);
  const tl = new AnimationTimeline();
  obj.position.set(0, 0, 0);
  tl.insertKeyframe(obj, 0);
  obj.position.set(2, 0, 0);
  tl.insertKeyframe(obj, 1);
  tl.insertKeyframe(obj, 0, { properties: ['visible'] });
  return { obj, scene, tl };
}

test('Animación: un objeto ocultado a mano (editorHidden) no reaparece al reproducir', () => {
  const { obj, scene, tl } = setup();
  obj.visible = false;
  tl.evaluateAt(0.5, [obj], scene);
  assert.equal(obj.visible, true, 'sin marca, la pista visible=1 lo vuelve a mostrar');

  obj.visible = false;
  obj.userData = obj.userData || {};
  obj.userData.editorHidden = true;
  tl.evaluateAt(0.5, [obj], scene);
  assert.equal(obj.visible, false, 'con editorHidden se mantiene oculto');

  delete obj.userData.editorHidden;
  obj.visible = true;
  tl.evaluateAt(0.5, [obj], scene);
  assert.equal(obj.visible, true);
});
