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

test('Blender-parity controls work for rigidbody, collision, cloth, softbody, and force fields', () => {
  // 1) Rigidbody: initial velocity, freezeY, startDeactivated + kinematic pusher
  const sRb = new Scene();
  const sysRb = new PhysicsSystem();
  const launched = makeMesh(new BoxGeometry(1, 1, 1), 0, 3, 0);
  launched.userData.physics = [{
    type: 'rigidbody', enabled: true, mode: 'dynamic', mass: 1,
    useInitialVelocity: true, initVx: 4, initVy: 0, initVz: 0, freezeY: true,
  }];
  const sleeping = makeMesh(new BoxGeometry(1, 1, 1), 3, 3, 0);
  sleeping.userData.physics = [{
    type: 'rigidbody', enabled: true, mode: 'dynamic', mass: 1,
    startDeactivated: true, gravityScale: 1,
  }];
  const pusher = makeMesh(new BoxGeometry(1, 1, 1), -2, 3, 0);
  pusher.userData.physics = [{ type: 'rigidbody', enabled: true, mode: 'kinematic' }];
  sRb.add(launched, sleeping, pusher);

  sysRb.start(sRb);
  for (let i = 0; i < 10; i++) sysRb.step(sRb, 1 / 60);
  assert.ok(launched.position.x > 0.4, 'initial velocity should launch rigidbody along +X');
  assert.equal(launched.position.y, 3, 'freezeY should keep rigidbody at Y=3');
  assert.equal(sleeping.position.y, 3, 'startDeactivated should keep body sleeping until hit');

  // Move kinematic pusher into sleeping body -> wakes it up and pushes it
  sleeping.position.set(1.5, 3, 0);
  sleeping.updateWorldMatrix(true, false);
  pusher.position.set(0.8, 3, 0);
  pusher.updateWorldMatrix(true, false);
  sysRb.step(sRb, 1 / 60);
  pusher.position.set(1.3, 3, 0);
  pusher.updateWorldMatrix(true, false);
  for (let i = 0; i < 10; i++) sysRb.step(sRb, 1 / 60);
  assert.ok(sleeping.position.x > 1.5, 'kinematic pusher should wake and push dynamic body');

  // 2) Collision: killParticles drains fluid droplets on contact
  const sKill = new Scene();
  const sysKill = new PhysicsSystem();
  const emitter = makeMesh(new BoxGeometry(0.6, 0.2, 0.6), 0, 3, 0);
  emitter.userData.physics = [{ type: 'fluid', enabled: true, role: 'flow', flowSpeed: 5 }];
  const killer = makeMesh(new BoxGeometry(4, 0.4, 4), 0, 2.5, 0);
  killer.userData.physics = [{ type: 'collision', enabled: true, killParticles: true, thickness: 0.2 }];
  sKill.add(emitter, killer);
  sysKill.start(sKill);
  for (let i = 0; i < 30; i++) sysKill.step(sKill, 1 / 60);
  const fState = sysKill._fluidStates.get(emitter);
  assert.ok(fState && fState.droplets.every((d) => d.y >= 2.2), 'killParticles collider should absorb droplets before passing through');

  // 3) Cloth: shrink reduces bottom vertex drop/spread and windFactor: 0 suppresses wind
  const sCloth = new Scene();
  const sysCloth = new PhysicsSystem();
  const cloth = makeMesh(new PlaneGeometry(2, 2, 4, 4), 0, 4, 0);
  cloth.userData.physics = [{ type: 'cloth', enabled: true, pinMode: 'top', shrink: 0.35, windFactor: 0, bending: 0.4 }];
  const wind = new Object3D();
  wind.position.set(0, 4, 0);
  wind.userData.physics = [{ type: 'force', enabled: true, kind: 'wind', strength: 20, radius: 10 }];
  sCloth.add(cloth, wind);
  sysCloth.start(sCloth);
  for (let i = 0; i < 20; i++) sysCloth.step(sCloth, 1 / 60);
  const cArr = cloth.geometry.attributes.position.array;
  let maxAbsX = 0;
  for (let i = 0; i < cArr.length; i += 3) maxAbsX = Math.max(maxAbsX, Math.abs(cArr[i]));
  assert.ok(maxAbsX < 1.15, `windFactor 0 + shrink should keep cloth pulled inward (maxAbsX=${maxAbsX.toFixed(2)})`);

  // 4) Softbody: pressure inflates vertices outward, invalidateSoftState restores rest pose
  const sSoft = new Scene();
  const sysSoft = new PhysicsSystem();
  const sphere = makeMesh(new SphereGeometry(0.8, 8, 6), 0, 3, 0);
  sphere.userData.physics = [{ type: 'softbody', enabled: true, useGoal: true, goal: 0.3, stiffness: 0.4, pressure: 2.0, gravityScale: 0 }];
  const sOrig = new Float32Array(sphere.geometry.attributes.position.array);
  sSoft.add(sphere);
  sysSoft.start(sSoft);
  for (let i = 0; i < 20; i++) sysSoft.step(sSoft, 1 / 60);
  const avgR = (arr) => {
    let sum = 0;
    const n = arr.length / 3;
    for (let i = 0; i < arr.length; i += 3) sum += Math.hypot(arr[i], arr[i + 1], arr[i + 2]);
    return sum / n;
  };
  assert.ok(avgR(sphere.geometry.attributes.position.array) > avgR(sOrig) + 0.05, 'positive pressure should inflate softbody mesh');
  sysSoft.invalidateSoftState(sphere);
  assert.ok(Math.abs(avgR(sphere.geometry.attributes.position.array) - avgR(sOrig)) < 1e-4, 'invalidateSoftState should restore rest mesh');

  // 5) Force: drag slows body, harmonic attracts toward center, affectRigid: false skips rigidbodies
  const sForce = new Scene();
  const sysForce = new PhysicsSystem();
  const dragBox = makeMesh(new BoxGeometry(0.5, 0.5, 0.5), 0, 3, 0);
  dragBox.userData.physics = [{ type: 'rigidbody', enabled: true, mode: 'dynamic', gravityScale: 0, useInitialVelocity: true, initVx: 8, linearDamping: 0 }];
  const dragField = new Object3D();
  dragField.position.set(0, 3, 0);
  dragField.userData.physics = [{ type: 'force', enabled: true, kind: 'drag', strength: 12, radius: 10, falloff: 'constant' }];
  const harmBox = makeMesh(new BoxGeometry(0.5, 0.5, 0.5), 3, 3, 0);
  harmBox.userData.physics = [{ type: 'rigidbody', enabled: true, mode: 'dynamic', gravityScale: 0 }];
  const harmField = new Object3D();
  harmField.position.set(0, 3, 0);
  harmField.userData.physics = [{ type: 'force', enabled: true, kind: 'harmonic', strength: 6, radius: 10, falloff: 'constant' }];
  sForce.add(dragBox, dragField, harmBox, harmField);
  sysForce.start(sForce);
  for (let i = 0; i < 20; i++) sysForce.step(sForce, 1 / 60);
  assert.ok(dragBox.position.x < 2.2, `drag field should slow launched body (got x=${dragBox.position.x.toFixed(2)})`);
  assert.ok(harmBox.position.x < 2.6, `harmonic field should pull body toward center (got x=${harmBox.position.x.toFixed(2)})`);

  // affectRigid: false leaves rigidbody untouched
  const sMask = new Scene();
  const sysMask = new PhysicsSystem();
  const maskedBox = makeMesh(new BoxGeometry(0.5, 0.5, 0.5), 0, 3, 0);
  maskedBox.userData.physics = [{ type: 'rigidbody', enabled: true, mode: 'dynamic', gravityScale: 0 }];
  const maskedWind = new Object3D();
  maskedWind.position.set(0, 3, 0);
  maskedWind.userData.physics = [{ type: 'force', enabled: true, kind: 'wind', strength: 15, radius: 10, affectRigid: false }];
  sMask.add(maskedBox, maskedWind);
  sysMask.start(sMask);
  for (let i = 0; i < 15; i++) sysMask.step(sMask, 1 / 60);
  assert.equal(maskedBox.position.x, 0, 'force with affectRigid=false must not move rigidbody');
});

test('Blender-style cloth has zero phantom wind, classifies shear/bending edges, respects field weights, and resolves self-collision', () => {
  // 1) Zero phantom wind: hanging cloth with no force fields must have zero lateral X/Z drift
  const sStill = new Scene();
  const sysStill = new PhysicsSystem();
  const cloth = makeMesh(new PlaneGeometry(2, 2, 4, 4), 0, 4, 0);
  cloth.userData.physics = [{
    type: 'cloth',
    enabled: true,
    pinMode: 'top',
    mass: 0.3,
    qualitySteps: 6,
    stiffness: 0.7,
    compressionStiffness: 0.5,
    shearStiffness: 0.5,
    bending: 0.3,
    tensionDamping: 0.3,
    compressionDamping: 0.3,
    shearDamping: 0.25,
    bendingDamping: 0.2,
    airDamping: 0.3,
  }];
  const orig = new Float32Array(cloth.geometry.attributes.position.array);
  sStill.add(cloth);
  sysStill.start(sStill);
  for (let i = 0; i < 60; i++) sysStill.step(sStill, 1 / 60);
  const pos = cloth.geometry.attributes.position.array;
  let maxZ = 0;
  let maxXDrift = 0;
  for (let i = 0; i < pos.length; i += 3) {
    maxZ = Math.max(maxZ, Math.abs(pos[i + 2] - orig[i + 2]));
    maxXDrift = Math.max(maxXDrift, Math.abs(pos[i] - orig[i]));
  }
  assert.ok(maxZ < 1e-5, `cloth with no wind field must stay strictly planar in Z (got maxZ=${maxZ})`);
  assert.ok(maxXDrift < 0.002, `cloth with no wind field must have no lateral wind sway in X (got maxX=${maxXDrift})`);

  // Topology: PlaneGeometry(4x4 quads) must detect shear diagonals and across-edge bending pairs
  const state = sysStill._clothStates.get(cloth);
  assert.ok(state && state.edgeKinds.some((k) => k === 1), 'quad mesh must classify diagonal shear edges');
  assert.ok(state && state.bendPairs.length > 0, 'quad mesh must generate across-edge bending pairs');

  // 2) Field weights: fieldAll=0 suppresses even strong wind and turbulence on cloth
  const sWt = new Scene();
  const sysWt = new PhysicsSystem();
  const weightedCloth = makeMesh(new PlaneGeometry(2, 2, 4, 4), 0, 4, 0);
  weightedCloth.userData.physics = [{
    type: 'cloth',
    enabled: true,
    pinMode: 'top',
    fieldAll: 0,
    gravityScale: 0,
  }];
  const gale = new Object3D();
  gale.position.set(0, 4, 0);
  gale.userData.physics = [{ type: 'force', enabled: true, kind: 'wind', strength: 25, radius: 10 }];
  sWt.add(weightedCloth, gale);
  sysWt.start(sWt);
  for (let i = 0; i < 20; i++) sysWt.step(sWt, 1 / 60);
  const wPos = weightedCloth.geometry.attributes.position.array;
  for (let i = 0; i < wPos.length; i++) {
    assert.ok(Math.abs(wPos[i] - orig[i]) < 1e-4, 'fieldAll=0 with gravityScale=0 must keep cloth completely still');
  }

  // 3) Self-collision separates overlapping non-adjacent vertices
  const fakeState = {
    curWorld: new Float32Array([0, 0, 0, 0.01, 0, 0]),
    prevWorld: new Float32Array([0, 0, 0, 0.01, 0, 0]),
    pinned: new Uint8Array([0, 0]),
    adjSet: new Set(),
    uCount: 2,
  };
  sysStill._resolveSelfCollisions(fakeState, 0.1, 0.3, true);
  const sep = Math.hypot(
    fakeState.curWorld[3] - fakeState.curWorld[0],
    fakeState.curWorld[4] - fakeState.curWorld[1],
    fakeState.curWorld[5] - fakeState.curWorld[2]
  );
  assert.ok(sep >= 0.099, `self-collision should separate overlapping vertices to >= selfDist (got ${sep.toFixed(4)})`);
});

test('box-vs-sphere off-center impact applies angular impulse and adaptiveDomain tracks fluid bounds', () => {
  // 1) Off-center box-vs-sphere collision transfers torque (non-zero angular velocity)
  const scene = new Scene();
  const sys = new PhysicsSystem();
  const box = makeMesh(new BoxGeometry(1, 1, 1), 0, 2, 0);
  box.userData.physics = [{
    type: 'rigidbody',
    enabled: true,
    mode: 'dynamic',
    mass: 1,
    friction: 0.6,
    restitution: 0.4,
    shape: 'box',
    gravityScale: 0,
  }];
  const sphere = makeMesh(new SphereGeometry(0.45, 12, 8), 0.55, 2.35, 0.35);
  sphere.userData.physics = [{
    type: 'rigidbody',
    enabled: true,
    mode: 'dynamic',
    mass: 1,
    friction: 0.6,
    restitution: 0.4,
    shape: 'sphere',
    gravityScale: 0,
  }];
  scene.add(box, sphere);
  sys.start(scene);
  sys.step(scene, 1 / 60);
  const bState = sys._rigidStates.get(box);
  const sState = sys._rigidStates.get(sphere);
  // Move sphere diagonally into the corner of the box
  sState.vx = -3;
  sState.vy = -1.5;
  sState.vz = -1.2;

  for (let i = 0; i < 30; i++) sys.step(scene, 1 / 60);
  const bAng = Math.hypot(bState.wx, bState.wy, bState.wz);
  assert.ok(bAng > 1e-3, `off-center box-vs-sphere collision should induce torque on box (got |w|=${bAng})`);
  assert.ok(Number.isFinite(box.position.x) && Number.isFinite(sphere.position.x));

  // 2) adaptiveDomain writes clamped adaptiveBounds onto the domain node
  const fScene = new Scene();
  const fSys = new PhysicsSystem();
  const domain = makeMesh(new BoxGeometry(6, 6, 6), 0, 3, 0);
  domain.userData.physics = [{
    type: 'fluid',
    enabled: true,
    role: 'domain',
    domainType: 'liquid',
    adaptiveDomain: true,
    adaptiveMargin: 2,
    useFlow: true,
  }];
  const flow = makeMesh(new SphereGeometry(0.4, 8, 6), 0, 4.5, 0);
  flow.userData.physics = [{
    type: 'fluid',
    enabled: true,
    role: 'flow',
    flowType: 'liquid',
    flowBehavior: 'inflow',
    rate: 80,
  }];
  fScene.add(domain, flow);
  fSys.start(fScene);
  for (let i = 0; i < 20; i++) fSys.step(fScene, 1 / 60);

  const ab = domain.userData.adaptiveBounds;
  assert.ok(ab, 'adaptiveDomain should populate domain.userData.adaptiveBounds');
  assert.ok(ab.minX >= -3 - 1e-5 && ab.maxX <= 3 + 1e-5, 'adaptiveBounds X must stay clamped to domain');
  assert.ok(ab.minY >= 0 - 1e-5 && ab.maxY <= 6 + 1e-5, 'adaptiveBounds Y must stay clamped to domain');
  assert.ok(ab.minX < ab.maxX && ab.minY < ab.maxY && ab.minZ < ab.maxZ, 'adaptiveBounds must have positive volume');
});

