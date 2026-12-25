import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Scene } from '../made3d.module.js';
import { createBlankProjectSceneData } from '../editor/projectSerializer.js';
import {
  buildMadeBikerTemplate,
  createMadeLogoCubeTexture,
  MADE_HEAD_SIZE,
  MADE_HEAD_YAW_DEG,
  MADE_HEAD_YAW_RAD,
} from '../editor/project/serializer/madeBikerTemplate.js';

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

test('createBlankProjectSceneData("made_biker") has small 50° Y cube head, no neck/rings, 5 fingers per hand, and clean 38-bone FK rig', () => {
  const t0 = Date.now();
  const data = createBlankProjectSceneData('made_biker');
  const elapsed = Date.now() - t0;
  assert.ok(data);
  assert.ok(elapsed < 3000, `Expected fast build, took ${elapsed}ms`);

  const all = collectNodes(data.nodes);
  const names = all.map((n) => n.name);
  const bones = all.filter((n) => n.kind === 'bone');
  const skinned = all.filter((n) => n.kind === 'skinnedMesh');

  // Removed neck & pink neon rings per user request
  for (const removed of ['Anillo Flotante Cuello', 'Borde Neón Cabeza', 'Aro Neón Base', 'Cuerpo Piel', 'Neck']) {
    assert.ok(!names.includes(removed), `Expected removed node/bone absent: ${removed}`);
  }

  // 8 clean unified SkinnedMeshes
  assert.equal(skinned.length, 8);
  for (const mName of [
    'Chaqueta Moto Rosa', 'Paneles y Cuello', 'Franjas Perla', 'Camiseta Negra',
    'Pantalón Moto', 'Guantes Riding', 'Botas Moto', 'Herrajes Cromo',
  ]) {
    const node = findNode(data.nodes, mName);
    assert.ok(node && node.kind === 'skinnedMesh');
    assert.equal(node.skeleton.boneUids.length, 38);
  }

  // 38 FK bones: 18 core/limb bones + 20 articulated finger bones (5 fingers x 2 joints x 2 hands)
  assert.equal(bones.length, 38);
  for (const side of ['L', 'R']) {
    for (const f of ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky']) {
      assert.ok(names.includes(`${f}.${side}`), `Missing finger bone ${f}.${side}`);
      assert.ok(names.includes(`${f}Tip.${side}`), `Missing finger tip bone ${f}Tip.${side}`);
    }
  }

  // Small floating cube head rotated 50° Y
  assert.ok(MADE_HEAD_SIZE <= 0.28, 'Head cube should be small human-head scale');
  const headBone = findNode(data.nodes, 'Head');
  const [qx, qy, qz, qw] = headBone.quaternion;
  const yawRad = 2 * Math.atan2(qy, qw);
  const yawDeg = (yawRad * 180) / Math.PI;
  assert.ok(Math.abs(qx) < 1e-6 && Math.abs(qz) < 1e-6);
  assert.ok(Math.abs(yawDeg - MADE_HEAD_YAW_DEG) < 0.05);
  assert.ok(Math.abs(yawRad - MADE_HEAD_YAW_RAD) < 0.001);
  assert.ok(findNode(headBone.children, 'Cabeza Cubo Made3D'));
});

test('made_biker skin weights sum to 1.0, never cross-bleed L/R limbs, never pull Head, and pose cleanly', () => {
  const scene = new Scene();
  const base = { stage: {}, viewportCamera: {} };
  const userObjects = [];
  const res = buildMadeBikerTemplate({ scene, base, userObjects, doc: null });
  assert.equal(res.boneCount, 38);

  const root = userObjects[0];
  let headIdx = -1;
  let boneNames = [];
  let meshes = [];
  root.traverse((o) => {
    if (o.isSkinnedMesh) {
      meshes.push(o);
      if (!boneNames.length) {
        boneNames = o.skeleton.bones.map((b) => b.name);
        headIdx = boneNames.indexOf('Head');
      }
    }
  });
  assert.equal(meshes.length, 8);
  assert.ok(headIdx >= 0);

  for (const m of meshes) {
    const si = m.geometry.attributes.skinIndex.array;
    const sw = m.geometry.attributes.skinWeight.array;
    const vCount = m.geometry.attributes.position.count;
    for (let i = 0; i < vCount; i++) {
      let sum = 0;
      let hasL = false, hasR = false;
      for (let k = 0; k < 4; k++) {
        const bi = si[i * 4 + k];
        const w = sw[i * 4 + k];
        if (w <= 1e-5) continue;
        sum += w;
        assert.notEqual(bi, headIdx, `${m.name} vertex ${i} should not be weighted to floating Head bone`);
        const bn = boneNames[bi];
        if (bn.endsWith('.L')) hasL = true;
        if (bn.endsWith('.R')) hasR = true;
      }
      assert.ok(Math.abs(sum - 1.0) < 0.002, `${m.name} vertex ${i} weight sum=${sum}`);
      assert.ok(!(hasL && hasR), `${m.name} vertex ${i} bleeds L and R bones!`);
    }
  }

  // Test real FK pose bends without NaNs
  const boneByName = new Map(meshes[0].skeleton.bones.map((b) => [b.name, b]));
  boneByName.get('UpperArm.L').rotation.z = -0.9;
  boneByName.get('Forearm.R').rotation.x = -1.1;
  boneByName.get('Thigh.L').rotation.x = -0.6;
  boneByName.get('Index.L').rotation.z = 0.8;
  boneByName.get('IndexTip.L').rotation.z = 0.7;
  boneByName.get('Head').rotation.y = MADE_HEAD_YAW_RAD + 0.3;
  root.updateWorldMatrix(true, true);
  meshes[0].skeleton.update();
  const bm = meshes[0].skeleton.boneMatrices;
  for (let i = 0; i < bm.length; i++) {
    assert.ok(Number.isFinite(bm[i]), `Non-finite boneMatrix entry at ${i}`);
  }
});

test('createMadeLogoCubeTexture draws the black-backed Made3D logo onto a 512x512 canvas', () => {
  const ops = [];
  const mockCtx = {
    fillStyle: '', strokeStyle: '', lineWidth: 0, lineCap: '', lineJoin: '', shadowColor: '', shadowBlur: 0,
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
  const mockDoc = { createElement: () => ({ width: 0, height: 0, getContext: () => mockCtx }) };
  const tex = createMadeLogoCubeTexture(mockDoc);
  assert.ok(tex);
  assert.equal(tex.image.width, 512);
  assert.equal(tex.image.height, 512);
  assert.equal(tex.flipY, false);
  assert.ok(ops.filter((o) => o[0] === 'stroke').length >= 4);
});
