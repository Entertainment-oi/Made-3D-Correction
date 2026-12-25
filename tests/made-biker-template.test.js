import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createBlankProjectSceneData } from '../editor/projectSerializer.js';
import { createMadeLogoCubeTexture, MADE_HEAD_YAW_DEG, MADE_HEAD_YAW_RAD } from '../editor/project/serializer/madeBikerTemplate.js';

function collectNodes(nodes, out = []) {
  for (const n of nodes || []) {
    out.push(n);
    if (n.children) collectNodes(n.children, out);
  }
  return out;
}

function findNode(nodes, name) {
  for (const n of nodes || []) {
    if (n.name === name) return n;
    const hit = findNode(n.children, name);
    if (hit) return hit;
  }
  return null;
}

test('index.html exposes the made_biker template option', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  assert.match(html, /data-template="made_biker"/);
  assert.match(html, /Made \(Biker 3D\)/);
});

test('createBlankProjectSceneData("made_biker") builds unified modern biker meshes, 50° Y logo cube, and 19-bone FK rig', () => {
  const t0 = Date.now();
  const data = createBlankProjectSceneData('made_biker');
  const elapsed = Date.now() - t0;
  assert.ok(data);
  assert.ok(elapsed < 4000, `Expected fast build, took ${elapsed}ms`);

  const all = collectNodes(data.nodes);
  const names = all.map((n) => n.name);
  const bones = all.filter((n) => n.kind === 'bone');
  const skinned = all.filter((n) => n.kind === 'skinnedMesh');

  // Verify unified modern biker SkinnedMeshes exist
  for (const expectedMesh of [
    'Cuerpo Piel',
    'Camiseta Técnica',
    'Chaqueta Moto Rosa',
    'Guantes y Paneles',
    'Franjas Racing',
    'Pantalón Moto',
    'Botas Moto',
    'Herrajes Cromo',
    'Detalles Neón',
  ]) {
    const node = findNode(data.nodes, expectedMesh);
    assert.ok(node, `Missing unified mesh: ${expectedMesh}`);
    assert.equal(node.kind, 'skinnedMesh', `Expected ${expectedMesh} to be a rigged SkinnedMesh`);
    assert.ok(node.skeleton && Array.isArray(node.skeleton.boneUids) && node.skeleton.boneUids.length === 18);
  }
  assert.equal(skinned.length, 9);

  // Verify 19-bone humanoid FK hierarchy
  assert.equal(bones.length, 19);
  for (const boneName of [
    'Hips', 'Spine', 'Chest', 'Neck', 'Head',
    'Shoulder.L', 'UpperArm.L', 'Forearm.L', 'Hand.L',
    'Shoulder.R', 'UpperArm.R', 'Forearm.R', 'Hand.R',
    'Thigh.L', 'Shin.L', 'Foot.L',
    'Thigh.R', 'Shin.R', 'Foot.R',
  ]) {
    assert.ok(names.includes(boneName), `Missing FK bone: ${boneName}`);
  }

  // Head FK bone is rotated 50° on the Y axis and carries the floating Made3D logo cube rigidly
  const headBone = findNode(data.nodes, 'Head');
  assert.ok(headBone);
  const [qx, qy, qz, qw] = headBone.quaternion;
  const yawRad = 2 * Math.atan2(qy, qw);
  const yawDeg = (yawRad * 180) / Math.PI;
  assert.ok(Math.abs(qx) < 1e-6 && Math.abs(qz) < 1e-6, 'Head should rotate purely around Y at rest');
  assert.ok(Math.abs(yawDeg - MADE_HEAD_YAW_DEG) < 0.05, `Expected Head yaw=50°, got ${yawDeg}°`);
  assert.ok(Math.abs(yawRad - MADE_HEAD_YAW_RAD) < 0.001);
  assert.ok(findNode(headBone.children, 'Cabeza Cubo Made3D'));
  assert.ok(findNode(headBone.children, 'Cubo Logo Made3D'));
  assert.ok(findNode(data.nodes, 'Anillo Flotante Cuello'));
  assert.ok(findNode(data.nodes, 'Base Exhibición'));
  assert.ok(findNode(data.nodes, 'Luz Rosa Biker'));

  // Idle clip preserved
  assert.ok(Array.isArray(data.clips) && data.clips.length >= 1);
  assert.equal(data.clips[0].name, 'Made Idle');

  // Modern PBR materials
  const matNames = (data.materials || []).map((m) => m.name);
  assert.ok(matNames.some((n) => n && n.includes('Chaqueta Moto Rosa')));
  assert.ok(matNames.some((n) => n && n.includes('Camiseta Técnica')));
  assert.ok(matNames.some((n) => n && n.includes('Cabeza Logo 3D')));
  assert.ok(matNames.some((n) => n && n.includes('Cromo Cepillado')));
});

test('createMadeLogoCubeTexture draws the black-backed Made3D logo onto a 512x512 canvas', () => {
  const ops = [];
  const mockCtx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 0,
    lineCap: '',
    lineJoin: '',
    shadowColor: '',
    shadowBlur: 0,
    fillRect: (...a) => ops.push(['fillRect', ...a]),
    strokeRect: (...a) => ops.push(['strokeRect', ...a]),
    beginPath: () => ops.push(['beginPath']),
    moveTo: (...a) => ops.push(['moveTo', ...a]),
    lineTo: (...a) => ops.push(['lineTo', ...a]),
    closePath: () => ops.push(['closePath']),
    stroke: () => ops.push(['stroke']),
    save: () => ops.push(['save']),
    restore: () => ops.push(['restore']),
    translate: (...a) => ops.push(['translate', ...a]),
    scale: (...a) => ops.push(['scale', ...a]),
    createRadialGradient: () => ({ addColorStop: () => {} }),
    createLinearGradient: () => ({ addColorStop: () => {} }),
  };
  const mockDoc = {
    createElement: (tag) => {
      assert.equal(tag, 'canvas');
      return { width: 0, height: 0, getContext: () => mockCtx };
    },
  };
  const tex = createMadeLogoCubeTexture(mockDoc);
  assert.ok(tex);
  assert.equal(tex.image.width, 512);
  assert.equal(tex.image.height, 512);
  assert.equal(tex.flipY, false);
  assert.ok(ops.filter((o) => o[0] === 'stroke').length >= 4);
});
