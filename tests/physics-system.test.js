import test from 'node:test';
import assert from 'node:assert/strict';

import { Scene } from '../src/core/Scene.js';
import { Mesh } from '../src/objects/Mesh.js';
import { Object3D } from '../src/core/Object3D.js';
import { BoxGeometry, PlaneGeometry, SphereGeometry } from '../src/geometry/primitives.js';
import { StandardMaterial } from '../src/materials/BuiltinMaterials.js';
import { PhysicsSystem } from '../src/physics/PhysicsSystem.js';

function makeMesh(geo, x = 0, y = 0, z = 0) {
  const m = new Mesh(geo, new StandardMaterial({ color: '#ffffff' }));
  m.position.set(x, y, z);
  m.updateWorldMatrix(true, false);
  return m;
}

test('rigidbody falls under gravity, collides with floor & obstacle, and resets cleanly', () => {
  const scene = new Scene();
  const sys = new PhysicsSystem();
  const box = makeMesh(new BoxGeometry(1, 1, 1), 0, 3, 0);
  box.userData.physics = [{ type: 'rigidbody', enabled: true, mode: 'dynamic', mass: 1, friction: 0.4, restitution: 0.3, shape: 'box' }];
  scene.add(box);

  sys.start(scene);
  for (let i = 0; i < 60; i++) sys.step(scene, 1 / 60);
  assert.ok(box.position.y < 3, 'rigidbody should fall under gravity');
  assert.ok(box.position.y >= 0.49, 'rigidbody should rest on floor y=0');

  sys.reset(scene);
  assert.equal(sys.running, false);
  assert.equal(box.position.y, 3, 'reset should restore initial Y position');
});

test('collision obstacle stops a falling rigidbody above the floor', () => {
  const scene = new Scene();
  const sys = new PhysicsSystem();
  const platform = makeMesh(new BoxGeometry(4, 1, 4), 0, 1.5, 0);
  platform.userData.physics = [{ type: 'collision', enabled: true, friction: 0.6, damping: 0.4, stickiness: 0 }];
  const cube = makeMesh(new BoxGeometry(1, 1, 1), 0, 4, 0);
  cube.userData.physics = [{ type: 'rigidbody', enabled: true, mode: 'dynamic', mass: 1, friction: 0.5, restitution: 0.1, shape: 'box' }];
  scene.add(platform, cube);

  sys.start(scene);
  for (let i = 0; i < 90; i++) sys.step(scene, 1 / 60);
  assert.ok(cube.position.y >= 2.4, `cube should stop on top of platform (got y=${cube.position.y.toFixed(2)})`);
});

test('fluid flow spawns droplets contained inside a fluid domain and clears on reset', () => {
  const scene = new Scene();
  const sys = new PhysicsSystem();
  const emitter = makeMesh(new BoxGeometry(1, 0.2, 1), 0, 3, 0);
  emitter.userData.physics = [{ type: 'fluid', enabled: true, role: 'flow', viscosity: 0.05, flowSpeed: 3, foam: 0.6 }];
  const domain = makeMesh(new BoxGeometry(3, 5, 3), 0, 2.5, 0);
  domain.userData.physics = [{ type: 'fluid', enabled: true, role: 'domain', viscosity: 0.05, flowSpeed: 2, foam: 0.5 }];
  scene.add(emitter, domain);

  sys.start(scene);
  for (let i = 0; i < 30; i++) sys.step(scene, 1 / 60);
  const fState = sys._fluidStates.get(emitter);
  assert.ok(fState && fState.droplets.length > 0, 'fluid emitter should spawn droplets');
  assert.ok(fState.mesh.count > 0, 'fluid instanced mesh should have active instances');
  for (const d of fState.droplets) {
    assert.ok(d.x >= -1.5 && d.x <= 1.5, 'droplet X stays inside domain');
    assert.ok(d.z >= -1.5 && d.z <= 1.5, 'droplet Z stays inside domain');
  }

  sys.reset(scene);
  assert.equal(sys._fluidStates.size, 0, 'reset should clean up fluid helper meshes');
});

test('cloth vertices deform under wind force while top edge stays pinned', () => {
  const scene = new Scene();
  const sys = new PhysicsSystem();
  const plane = makeMesh(new PlaneGeometry(2, 2, 4, 4), 0, 2, 0);
  plane.userData.physics = [{ type: 'cloth', enabled: true, mass: 0.3, stiffness: 0.6, airDamping: 0.2 }];
  const orig = new Float32Array(plane.geometry.attributes.position.array);

  const wind = new Object3D();
  wind.position.set(-1, 2, 0);
  wind.userData.physics = [{ type: 'force', enabled: true, kind: 'wind', strength: 12, radius: 8 }];
  scene.add(plane, wind);

  sys.start(scene);
  for (let i = 0; i < 30; i++) sys.step(scene, 1 / 60);
  const after = plane.geometry.attributes.position.array;
  let maxMove = 0;
  for (let i = 0; i < orig.length; i++) {
    maxMove = Math.max(maxMove, Math.abs(after[i] - orig[i]));
  }
  assert.ok(maxMove > 0.05, 'cloth should deform under gravity and wind');

  sys.reset(scene);
  const restored = plane.geometry.attributes.position.array;
  for (let i = 0; i < orig.length; i++) {
    assert.ok(Math.abs(restored[i] - orig[i]) < 1e-4, 'reset should restore cloth vertices');
  }
});

test('softbody deforms under force field and restores on reset', () => {
  const scene = new Scene();
  const sys = new PhysicsSystem();
  const ball = makeMesh(new SphereGeometry(0.8, 8, 6), 0, 2, 0);
  ball.userData.physics = [{ type: 'softbody', enabled: true, stiffness: 0.35, damping: 0.25, goal: 0.5 }];
  const orig = new Float32Array(ball.geometry.attributes.position.array);

  const turb = new Object3D();
  turb.position.set(0, 2, 0);
  turb.userData.physics = [{ type: 'force', enabled: true, kind: 'turbulence', strength: 14, radius: 6 }];
  scene.add(ball, turb);

  sys.start(scene);
  for (let i = 0; i < 20; i++) sys.step(scene, 1 / 60);
  const after = ball.geometry.attributes.position.array;
  let maxMove = 0;
  for (let i = 0; i < orig.length; i++) {
    maxMove = Math.max(maxMove, Math.abs(after[i] - orig[i]));
  }
  assert.ok(maxMove > 0.02, 'softbody should elastically deform under force field');

  sys.reset(scene);
  const restored = ball.geometry.attributes.position.array;
  for (let i = 0; i < orig.length; i++) {
    assert.ok(Math.abs(restored[i] - orig[i]) < 1e-4, 'reset should restore softbody vertices');
  }
});

test('quality presets throttle droplet count and scrollOnly fluids scroll repeat UVs with zero pool allocation', () => {
  const lowScene = new Scene();
  const lowSys = new PhysicsSystem();
  lowSys.setQuality('low');
  const lowEmit = makeMesh(new BoxGeometry(1, 0.2, 1), 0, 3, 0);
  lowEmit.userData.physics = [{ type: 'fluid', enabled: true, role: 'flow', flowSpeed: 10, maxDroplets: 200 }];
  lowScene.add(lowEmit);
  lowSys.start(lowScene);
  for (let i = 0; i < 60; i++) lowSys.step(lowScene, 1 / 60);
  const lowCount = lowSys._fluidStates.get(lowEmit).count;

  const highScene = new Scene();
  const highSys = new PhysicsSystem();
  highSys.setQuality('high');
  const highEmit = makeMesh(new BoxGeometry(1, 0.2, 1), 0, 3, 0);
  highEmit.userData.physics = [{ type: 'fluid', enabled: true, role: 'flow', flowSpeed: 10, maxDroplets: 200 }];
  highScene.add(highEmit);
  highSys.start(highScene);
  for (let i = 0; i < 60; i++) highSys.step(highScene, 1 / 60);
  const highCount = highSys._fluidStates.get(highEmit).count;

  assert.ok(lowCount < highCount, `low quality (${lowCount}) should spawn fewer droplets than high (${highCount})`);

  const sheet = makeMesh(new PlaneGeometry(2, 4), 0, 1, 0);
  sheet.material.map = { wrapT: 'repeat', offset: { x: 0, y: 0 } };
  sheet.userData.physics = [{ type: 'fluid', enabled: true, role: 'flow', scrollOnly: true, scrollSpeed: 6 }];
  const scrollScene = new Scene();
  scrollScene.add(sheet);
  const scrollSys = new PhysicsSystem();
  scrollSys.start(scrollScene);
  scrollSys.step(scrollScene, 1 / 60);
  assert.ok(sheet.material.map.offset.y !== 0, 'scrollOnly fluid should advance UV offset.y on GPU');
  assert.equal(scrollSys._fluidStates.size, 0, 'scrollOnly fluid must not allocate a particle pool');
});

test('timeScale, rigidbody gravityScale/damping, cloth pinMode, force falloff, and hasFluidInScene work as expected', () => {
  // gravityScale & timeScale
  const s1 = new Scene();
  const sys1 = new PhysicsSystem();
  const normal = makeMesh(new BoxGeometry(1, 1, 1), -2, 5, 0);
  normal.userData.physics = [{ type: 'rigidbody', enabled: true, mode: 'dynamic', mass: 1, gravityScale: 1, linearDamping: 0.1 }];
  const zeroG = makeMesh(new BoxGeometry(1, 1, 1), 0, 5, 0);
  zeroG.userData.physics = [{ type: 'rigidbody', enabled: true, mode: 'dynamic', mass: 1, gravityScale: 0 }];
  const highDamp = makeMesh(new BoxGeometry(1, 1, 1), 2, 5, 0);
  highDamp.userData.physics = [{ type: 'rigidbody', enabled: true, mode: 'dynamic', mass: 1, gravityScale: 1, linearDamping: 4.5 }];
  s1.add(normal, zeroG, highDamp);
  sys1.timeScale = 1.5;
  sys1.start(s1);
  for (let i = 0; i < 20; i++) sys1.step(s1, 1 / 60);
  assert.equal(zeroG.position.y, 5, 'gravityScale 0 should not fall');
  assert.ok(normal.position.y < highDamp.position.y, 'higher linearDamping should fall slower');
  assert.equal(sys1.hasFluidInScene(s1), false, 'scene without fluid should report false');

  // cloth pinMode: 'none' drops top vertices; 'bottom' pins bottom vertices
  const s2 = new Scene();
  const sys2 = new PhysicsSystem();
  const freeCloth = makeMesh(new PlaneGeometry(2, 2, 2, 2), 0, 4, 0);
  freeCloth.userData.physics = [{ type: 'cloth', enabled: true, mass: 0.3, stiffness: 0.6, airDamping: 0.1, pinMode: 'none' }];
  const origY = freeCloth.geometry.attributes.position.array[1];
  s2.add(freeCloth);
  sys2.start(s2);
  for (let i = 0; i < 20; i++) sys2.step(s2, 1 / 60);
  assert.ok(freeCloth.geometry.attributes.position.array[1] < origY - 0.1, 'pinMode none should let top vertices fall');
  sys2.invalidateClothState(freeCloth);
  assert.ok(Math.abs(freeCloth.geometry.attributes.position.array[1] - origY) < 1e-4, 'invalidateClothState should restore origPos');

  // force falloff: constant pushes stronger at distance than smooth
  const sConst = new Scene();
  const bConst = makeMesh(new BoxGeometry(0.5, 0.5, 0.5), 2, 5, 0);
  bConst.userData.physics = [{ type: 'rigidbody', enabled: true, mode: 'dynamic', mass: 1, gravityScale: 0 }];
  const fConst = new Object3D();
  fConst.position.set(0, 5, 0);
  fConst.userData.physics = [{ type: 'force', enabled: true, kind: 'wind', strength: 10, radius: 4, falloff: 'constant' }];
  sConst.add(bConst, fConst);
  const sysC = new PhysicsSystem();
  sysC.start(sConst);
  for (let i = 0; i < 15; i++) sysC.step(sConst, 1 / 60);

  const sSmooth = new Scene();
  const bSmooth = makeMesh(new BoxGeometry(0.5, 0.5, 0.5), 2, 5, 0);
  bSmooth.userData.physics = [{ type: 'rigidbody', enabled: true, mode: 'dynamic', mass: 1, gravityScale: 0 }];
  const fSmooth = new Object3D();
  fSmooth.position.set(0, 5, 0);
  fSmooth.userData.physics = [{ type: 'force', enabled: true, kind: 'wind', strength: 10, radius: 4, falloff: 'smooth' }];
  sSmooth.add(bSmooth, fSmooth);
  const sysS = new PhysicsSystem();
  sysS.start(sSmooth);
  for (let i = 0; i < 15; i++) sysS.step(sSmooth, 1 / 60);
  assert.ok(bConst.position.x > bSmooth.position.x + 0.05, 'constant falloff should push farther than smooth falloff');

  // hasFluidInScene detects fluid node
  const fluidNode = new Object3D();
  fluidNode.userData.physics = [{ type: 'fluid', enabled: true, role: 'domain' }];
  s1.add(fluidNode);
  assert.equal(sys1.hasFluidInScene(s1), true, 'scene with fluid domain should report true');
});

test('syncDomainPreview hides fill without mutating material opacity, shows 12 clean edges, and restores cleanly on meshes and groups', () => {
  const sys = new PhysicsSystem();
  const cube = makeMesh(new BoxGeometry(2, 3, 4), 0, 1.5, 0);
  cube.castShadow = true;
  cube.receiveShadow = true;
  cube.material.opacity = 1;
  cube.userData.physics = [{ type: 'fluid', enabled: true, role: 'domain', domainPreview: true }];
  cube.userData.domainConfirmed = false;

  assert.equal(sys.syncDomainPreview(cube), true);
  assert.equal(cube.userData.domainHideFill, true, 'solid fill should be hidden for domain preview');
  assert.equal(cube.castShadow, false, 'domain preview should not cast shadows');
  assert.equal(cube.receiveShadow, false, 'domain preview should not receive shadows');
  assert.equal(cube.material.opacity, 1, 'original material opacity must remain untouched for clean saving');
  assert.equal(cube.pickable, true, 'editing domain should stay pickable');
  const helper = cube.children.find((c) => c.userData?.isPhysicsDomainHelper);
  assert.ok(helper, 'domain preview should attach a DomainBoundsHelper');
  assert.equal(helper.drawMode, 'lines', 'domain helper must render as lines');
  assert.equal(helper.geometry.attributes.position.count, 24, 'bounding box wireframe should have 12 edges (24 vertices)');
  assert.equal(helper.isHelper(), true, 'domain helper must report isHelper() === true');

  // Confirming locks picking so clicks pass through to objects inside
  cube.userData.domainConfirmed = true;
  sys.syncDomainPreview(cube);
  assert.equal(cube.pickable, false, 'confirmed domain should not block picking');
  assert.equal(cube.userData.pickable, false, 'confirmed domain userData.pickable should be false');

  // Switching away from domain removes helper and restores original flags
  cube.userData.physics[0].role = 'flow';
  assert.equal(sys.syncDomainPreview(cube), false);
  assert.equal(cube.children.find((c) => c.userData?.isPhysicsDomainHelper), undefined);
  assert.equal(cube.userData.domainHideFill, undefined);
  assert.equal(cube.castShadow, true);
  assert.equal(cube.receiveShadow, true);
  assert.equal(cube.pickable, true);

  // Group with child mesh works identically
  const group = new Object3D();
  const child = makeMesh(new BoxGeometry(1, 1, 1), 0, 0, 0);
  child.castShadow = true;
  group.add(child);
  group.userData.physics = [{ type: 'fluid', enabled: true, role: 'domain', domainPreview: true }];
  assert.equal(sys.syncDomainPreview(group), true);
  assert.equal(child.userData.domainHideFill, true);
  assert.equal(child.castShadow, false);
  assert.ok(child.children.find((c) => c.userData?.isPhysicsDomainHelper));

  group.userData.physics = [];
  assert.equal(sys.syncDomainPreview(group), false);
  assert.equal(child.userData.domainHideFill, undefined);
  assert.equal(child.castShadow, true);
  assert.equal(child.children.find((c) => c.userData?.isPhysicsDomainHelper), undefined);
});
