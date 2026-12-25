import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createBlankProjectSceneData } from '../editor/project/serializer/templates.js';

function collectNodes(nodes, out = []) {
  for (const n of nodes || []) {
    out.push(n);
    if (Array.isArray(n.children)) collectNodes(n.children, out);
  }
  return out;
}

test('index.html exposes the cinematic_026 template option', () => {
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /data-template="cinematic_026"/);
  assert.match(html, /Cinematográfica 0\.2\.6/);
});

test('createBlankProjectSceneData("cinematic_026") builds an editable alpine scene with smooth camera clip', () => {
  const data = createBlankProjectSceneData('cinematic_026');
  assert.ok(data, 'sceneData should be defined');
  assert.equal(data.stage.gridVisible, false);
  assert.equal(data.stage.floorVisible, false);
  assert.equal(data.stage.neutralMode, false);

  const allNodes = collectNodes(data.nodes);
  const byName = new Map(allNodes.map((n) => [n.name, n]));

  // Active camera
  const cam = byName.get('Cámara Cinematográfica');
  assert.ok(cam, 'Cámara Cinematográfica should exist');
  assert.equal(cam.kind, 'camera');
  assert.equal(data.viewportCamera.activeSceneCameraUid, cam.uid);

  // Editable 3D text nodes preserved with kind: 'text'
  const expectedTexts = [
    'Desde el nacimiento de Made',
    'Era solo una biblioteca 3D',
    '¡Hoy es todo un editor!',
    'Un pequeño paso para nosotros',
    'Un gran salto para Made3D',
    'Audacity presenta',
    'Con total orgullo',
    'Made3dStudio',
    'BETA 0.2.6',
  ];
  for (const txt of expectedTexts) {
    const node = byName.get(`Texto: ${txt}`);
    assert.ok(node, `3D text node "Texto: ${txt}" should exist`);
    assert.equal(node.geometry?.kind, 'text');
    assert.equal(node.geometry?.textOptions?.text, txt);
  }

  // Terrain, lake, forest, sky, moon, lights
  for (const requiredName of [
    'Montañas (Terreno)',
    'Lago Alpino',
    'Bosque de pinos',
    'Follaje Pinos',
    'Troncos Pinos',
    'Cielo Nocturno',
    'Luna',
    'Luz Luna',
    'Luz Borde',
    'Brillo Paso',
  ]) {
    assert.ok(byName.has(requiredName), `Node "${requiredName}" should exist`);
  }

  // Smooth jump-free camera animation clip
  assert.equal(data.clips.length, 1);
  const clip = data.clips[0];
  assert.equal(clip.name, 'Cinematográfica 0.2.6');
  assert.equal(clip.duration, 62.0);
  assert.equal(clip.ownerUid, cam.uid);

  const posTrack = clip.tracks.find((t) => t.property === 'position');
  const quatTrack = clip.tracks.find((t) => t.property === 'quaternion');
  const fovTrack = clip.tracks.find((t) => t.property === 'fov');
  assert.ok(posTrack && quatTrack && fovTrack, 'position, quaternion, and fov tracks must exist');
  assert.equal(posTrack.targetUid, cam.uid);
  assert.equal(quatTrack.targetUid, cam.uid);
  assert.equal(fovTrack.targetUid, cam.uid);
  assert.equal(posTrack.interpolation, 'smooth');
  assert.equal(quatTrack.interpolation, 'smooth');
  assert.equal(fovTrack.interpolation, 'smooth');

  // Monotonic keyframe times and high valley clearance
  for (let i = 1; i < posTrack.times.length; i++) {
    assert.ok(posTrack.times[i] > posTrack.times[i - 1], 'keyframe times must be strictly increasing');
  }
  for (let i = 0; i < posTrack.times.length; i++) {
    const y = posTrack.values[i * 3 + 1];
    const z = posTrack.values[i * 3 + 2];
    if (z >= 300) {
      assert.ok(Number.isFinite(y) && y > -16, `camera height at keyframe ${i} (z=${z}) should stay well above forest river`);
    } else {
      assert.ok(Number.isFinite(y) && y > 9.5, `camera height at keyframe ${i} (z=${z}) should stay well above lake`);
    }
  }

  // Verify quaternion hemisphere continuity (no sudden 360-degree flips)
  for (let i = 1; i < quatTrack.times.length; i++) {
    const a = (i - 1) * 4;
    const b = i * 4;
    const dot =
      quatTrack.values[a] * quatTrack.values[b] +
      quatTrack.values[a + 1] * quatTrack.values[b + 1] +
      quatTrack.values[a + 2] * quatTrack.values[b + 2] +
      quatTrack.values[a + 3] * quatTrack.values[b + 3];
    assert.ok(dot >= 0, `quaternion continuity broken between keyframes ${i - 1} and ${i} (dot=${dot})`);
  }

  // Native reveal/fade keyframe tracks for each 3D text
  for (const txt of expectedTexts) {
    const node = byName.get(`Texto: ${txt}`);
    assert.equal(node.visible, false, `${node.name} should start hidden at t=0`);

    const visTrack = clip.tracks.find((t) => t.targetUid === node.uid && t.property === 'visible');
    const opTrack = clip.tracks.find((t) => t.targetUid === node.uid && t.property === 'material.opacity');
    const textPosTrack = clip.tracks.find((t) => t.targetUid === node.uid && t.property === 'position');
    const textScaleTrack = clip.tracks.find((t) => t.targetUid === node.uid && t.property === 'scale');

    assert.ok(visTrack, `${node.name} should have a visible track`);
    assert.equal(visTrack.trackType, 'boolean');
    assert.equal(visTrack.interpolation, 'step');
    assert.deepEqual(visTrack.values, [0, 1, 0]);

    assert.ok(opTrack, `${node.name} should have a material.opacity track`);
    assert.equal(opTrack.trackType, 'number');
    assert.equal(opTrack.interpolation, 'smooth');
    assert.equal(opTrack.values[0], 0);
    assert.ok(opTrack.values.includes(1), `${node.name} opacity track should reach 1`);

    assert.ok(textPosTrack, `${node.name} should have a position reveal track`);
    assert.ok(textScaleTrack, `${node.name} should have a scale reveal track`);
    for (const tr of [visTrack, opTrack, textPosTrack, textScaleTrack]) {
      for (let i = 1; i < tr.times.length; i++) {
        assert.ok(tr.times[i] > tr.times[i - 1], `${tr.name} times must be strictly increasing`);
      }
      assert.ok(tr.times[tr.times.length - 1] <= clip.duration, `${tr.name} must stay within clip duration`);
    }
  }

  // Real 3D volumetric water (no flat planar MirrorMaterial planes)
  const lake = byName.get('Lago Alpino');
  assert.ok(lake, 'Lago Alpino should exist');
  const lakeMat = data.materials?.[lake.material];
  assert.equal(lakeMat?.type, 'standard', 'Lago Alpino should use volumetric StandardMaterial');
  assert.equal(lakeMat?.vertexColors, true, 'Lago Alpino should use depth/foam vertex colors');
  assert.equal(lakeMat?.transparent, true, 'Lago Alpino should be translucent water');
  assert.equal(byName.has('Cascada (Agua Superior)'), false, 'No static waterfall filler mesh should exist');

  // Hidden alpine exploration landmarks & lights
  for (const hiddenName of [
    'Detalles Ocultos',
    'Estructuras y Rocas',
    'Ventanas y Fogata',
    'Cristal Lunar',
    'Luz Cabaña',
    'Luz Fogata',
    'Luz Mirador',
    'Brillo Ruina',
  ]) {
    assert.ok(byName.has(hiddenName), `Hidden landmark node "${hiddenName}" should exist`);
  }

  // Act I forest river canyon & waterfall prelude
  for (const preludeName of [
    'Bosque del Río y Cascada',
    'Bosque del Río',
    'Río del Bosque',
    'Nacimiento Río (Inflow)',
    'Corriente Río',
    'Dominio Cascada',
    'Pinos del Río',
    'Rocas y Puente del Río',
    'Brillo Cascada',
    'Luz Río',
  ]) {
    assert.ok(byName.has(preludeName), `Prelude node "${preludeName}" should exist`);
  }
});

