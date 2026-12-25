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

test('createBlankProjectSceneData("made_biker") builds ONE unified SkinnedMesh, 0.22m 50° Y cube head, no neck/rings, 5 fingers per hand, and 38-bone FK rig', () => {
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

  // ONE single unified SkinnedMesh for the entire biker body & outfit
  assert.equal(skinned.length, 1);
  const bodyNode = skinned[0];
  assert.equal(bodyNode.name, 'Made Cuerpo');
  assert.equal(bodyNode.skeleton.boneUids.length, 38);
  assert.equal(bodyNode.geometry.attributes.color?.itemSize, 3);
  assert.equal(bodyNode.geometry.attributes.skinIndex?.data?.__m3dTyped, 'Float32Array');
  assert.equal(bodyNode.geometry.attributes.skinWeight?.data?.__m3dTyped, 'Float32Array');
  assert.equal(data.materials[bodyNode.material]?.vertexColors, true);

  // 38 FK bones: 18 core/limb bones + 20 articulated finger bones (5 fingers x 2 joints x 2 hands)
  assert.equal(bones.length, 38);
  for (const side of ['L', 'R']) {
    for (const f of ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky']) {
      assert.ok(names.includes(`${f}.${side}`), `Missing finger bone ${f}.${side}`);
      assert.ok(names.includes(`${f}Tip.${side}`), `Missing finger tip bone ${f}Tip.${side}`);
    }
  }

  // Smaller floating cube head (0.22 m) rotated 50° Y
  assert.equal(MADE_HEAD_SIZE, 0.22);
  const headBone = findNode(data.nodes, 'Head');
  const [qx, qy, qz, qw] = headBone.quaternion;
  const yawRad = 2 * Math.atan2(qy, qw);
  const yawDeg = (yawRad * 180) / Math.PI;
  assert.ok(Math.abs(qx) < 1e-6 && Math.abs(qz) < 1e-6);
  assert.ok(Math.abs(yawDeg - MADE_HEAD_YAW_DEG) < 0.05);
  assert.ok(Math.abs(yawRad - MADE_HEAD_YAW_RAD) < 0.001);
  assert.ok(findNode(headBone.children, 'Cabeza Cubo Made3D'));
});

test('made_biker unified mesh has Float32 skinIndex, vertex colors, snatched waist silhouette, clean weights, and smooth FK poses', () => {
  const scene = new Scene();
  const base = { stage: {}, viewportCamera: {} };
  const userObjects = [];
  const res = buildMadeBikerTemplate({ scene, base, userObjects, doc: null });
  assert.equal(res.boneCount, 38);

  const root = userObjects[0];
  const meshes = [];
  root.traverse((o) => { if (o.isSkinnedMesh) meshes.push(o); });
  assert.equal(meshes.length, 1);

  const body = meshes[0];
  assert.equal(body.name, 'Made Cuerpo');
  assert.equal(body.material.vertexColors, true);
  assert.ok(body.geometry.attributes.color.array instanceof Float32Array);
  assert.ok(body.geometry.attributes.skinIndex.array instanceof Float32Array);
  assert.ok(body.geometry.attributes.skinWeight.array instanceof Float32Array);

  const boneNames = body.skeleton.bones.map((b) => b.name);
  const headIdx = boneNames.indexOf('Head');
  assert.ok(headIdx >= 0);

  const pos = body.geometry.attributes.position.array;
  const col = body.geometry.attributes.color.array;
  const si = body.geometry.attributes.skinIndex.array;
  const sw = body.geometry.attributes.skinWeight.array;
  const idx = body.geometry.index.array;
  const vCount = body.geometry.attributes.position.count;

  let waistMaxX = 0, chestMaxX = 0, hipMaxX = 0;
  for (let i = 0; i < vCount; i++) {
    const x = Math.abs(pos[i * 3]);
    const y = pos[i * 3 + 1];
    if (Math.abs(y - 1.05) < 0.01 && x < 0.24) waistMaxX = Math.max(waistMaxX, x);
    if (Math.abs(y - 1.36) < 0.01 && x < 0.24) chestMaxX = Math.max(chestMaxX, x);
    if (Math.abs(y - 0.87) < 0.01 && x < 0.24) hipMaxX = Math.max(hipMaxX, x);

    for (let c = 0; c < 3; c++) {
      const ch = col[i * 3 + c];
      assert.ok(Number.isFinite(ch) && ch >= 0 && ch <= 1, `Invalid color channel ${ch} at vertex ${i}`);
    }

    let sum = 0;
    let hasL = false, hasR = false;
    for (let k = 0; k < 4; k++) {
      const bi = si[i * 4 + k];
      const w = sw[i * 4 + k];
      if (w <= 1e-5) continue;
      sum += w;
      assert.notEqual(bi, headIdx, `Vertex ${i} should not be weighted to floating Head bone`);
      const bn = boneNames[bi];
      if (bn.endsWith('.L')) hasL = true;
      if (bn.endsWith('.R')) hasR = true;
    }
    assert.ok(Math.abs(sum - 1.0) < 0.002, `Vertex ${i} weight sum=${sum}`);
    assert.ok(!(hasL && hasR), `Vertex ${i} bleeds L and R bones!`);
  }

  // Dramatic snatched telenovela hourglass waist narrower than both chest & hips
  assert.ok(waistMaxX < chestMaxX * 0.72, `Expected snatched waist (${waistMaxX}) << chest (${chestMaxX})`);
  assert.ok(waistMaxX < hipMaxX * 0.80, `Expected snatched waist (${waistMaxX}) << hips (${hipMaxX})`);

  // Verify no extreme edge stretching (>1.8x) under real FK joint bends
  const applyMat4 = (e, x, y, z, out) => {
    const w = 1 / (e[3] * x + e[7] * y + e[11] * z + e[15]);
    out[0] = (e[0] * x + e[4] * y + e[8] * z + e[12]) * w;
    out[1] = (e[1] * x + e[5] * y + e[9] * z + e[13]) * w;
    out[2] = (e[2] * x + e[6] * y + e[10] * z + e[14]) * w;
  };
  const deform = (rots) => {
    const saved = [];
    const sk = body.skeleton;
    for (const [bName, [ax, ay, az, deg]] of Object.entries(rots)) {
      const b = sk.bones.find((bn) => bn.name === bName);
      saved.push([b, b.rotation.x, b.rotation.y, b.rotation.z]);
      const rad = (deg * Math.PI) / 180;
      if (ax) b.rotation.x += rad * ax;
      if (ay) b.rotation.y += rad * ay;
      if (az) b.rotation.z += rad * az;
    }
    root.updateWorldMatrix(true, true);
    sk.update();
    const bm = sk.boneMatrices;
    for (let i = 0; i < bm.length; i++) assert.ok(Number.isFinite(bm[i]));
    const be = body.bindMatrix.elements;
    const bie = body.bindMatrixInverse.elements;
    const out = new Float32Array(vCount * 3);
    const bv = [0, 0, 0], tv = [0, 0, 0], av = [0, 0, 0];
    for (let i = 0; i < vCount; i++) {
      applyMat4(be, pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], bv);
      let sx = 0, sy = 0, sz = 0;
      for (let k = 0; k < 4; k++) {
        const w = sw[i * 4 + k];
        if (w <= 0) continue;
        const bi = si[i * 4 + k];
        applyMat4(bm.subarray(bi * 16, bi * 16 + 16), bv[0], bv[1], bv[2], tv);
        sx += tv[0] * w; sy += tv[1] * w; sz += tv[2] * w;
      }
      applyMat4(bie, sx, sy, sz, av);
      out[i * 3] = av[0]; out[i * 3 + 1] = av[1]; out[i * 3 + 2] = av[2];
    }
    for (const [b, rx, ry, rz] of saved) b.rotation.set(rx, ry, rz);
    root.updateWorldMatrix(true, true);
    sk.update();
    return out;
  };
  const rest = deform({});
  const eLen = (a, u, v) => Math.hypot(a[u*3]-a[v*3], a[u*3+1]-a[v*3+1], a[u*3+2]-a[v*3+2]);
  for (const [label, rots] of [
    ['Arm.L -55Z', { 'UpperArm.L': [0, 0, 1, -55] }],
    ['Forearm.L -75X', { 'Forearm.L': [1, 0, 0, -75] }],
    ['Thigh.L -60X', { 'Thigh.L': [1, 0, 0, -60] }],
    ['Shin.L +70X', { 'Shin.L': [1, 0, 0, 70] }],
    ['Spine +30Z', { 'Spine': [0, 0, 1, 30] }],
    ['Index.L +70Z', { 'Index.L': [0, 0, 1, 70] }],
  ]) {
    const def = deform(rots);
    let maxExt = 1;
    for (let t = 0; t < idx.length; t += 3) {
      for (const [u, v] of [[idx[t], idx[t+1]], [idx[t+1], idx[t+2]], [idx[t+2], idx[t]]]) {
        const rl = eLen(rest, u, v);
        if (rl < 1e-4) continue;
        maxExt = Math.max(maxExt, eLen(def, u, v) / rl);
      }
    }
    assert.ok(maxExt < 1.8, `${label} stretched too much: ${maxExt.toFixed(2)}x`);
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
