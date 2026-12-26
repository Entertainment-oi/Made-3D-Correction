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

test('createBlankProjectSceneData("made_biker") builds NINE shared-skeleton SkinnedMeshes, 0.22m 50° Y cube head, no neck mesh/rings, 5 fingers per hand, bare pink hands, removable gloves, and 140-bone FK + jacket rig', () => {
  const t0 = Date.now();
  const data = createBlankProjectSceneData('made_biker');
  const elapsed = Date.now() - t0;
  assert.ok(data);
  assert.ok(elapsed < 4500, `Expected fast build, took ${elapsed}ms`);

  const all = collectNodes(data.nodes);
  const names = all.map((n) => n.name);
  const bones = all.filter((n) => n.kind === 'bone');
  const skinned = all.filter((n) => n.kind === 'skinnedMesh');

  // Removed neck & pink neon rings per user request
  for (const removed of ['Anillo Flotante Cuello', 'Borde Neón Cabeza', 'Aro Neón Base', 'Cuerpo Piel']) {
    assert.ok(!names.includes(removed), `Expected removed node/bone absent: ${removed}`);
  }

  // THREE unified SkinnedMeshes sharing the exact same 140-bone rig so Chamarra & Guantes are removable!
  assert.equal(skinned.length, 9);
  const bodyNode = skinned.find((n) => n.name === 'Made Cuerpo');
  const jacketNode = skinned.find((n) => n.name === 'Chamarra Made3D');
  const glovesNode = skinned.find((n) => n.name === 'Guantes Made3D');
  assert.ok(bodyNode, 'Missing Made Cuerpo SkinnedMesh');
  assert.ok(jacketNode, 'Missing removable Chamarra Made3D SkinnedMesh');
  assert.ok(glovesNode, 'Missing removable Guantes Made3D SkinnedMesh');
  for (const sm of [bodyNode, jacketNode, glovesNode]) {
    assert.equal(sm.skeleton.boneUids.length, 140);
    assert.equal(sm.geometry.attributes.color?.itemSize, 3);
    assert.equal(sm.geometry.attributes.skinIndex?.data?.__m3dTyped, 'Float32Array');
    assert.equal(sm.geometry.attributes.skinWeight?.data?.__m3dTyped, 'Float32Array');
    assert.equal(data.materials[sm.material]?.vertexColors, true);
  }
  assert.deepEqual(jacketNode.skeleton.boneUids, bodyNode.skeleton.boneUids);
  assert.deepEqual(glovesNode.skeleton.boneUids, bodyNode.skeleton.boneUids);

  // 140 FK bones: 18 core/limb bones + 8 animatable jacket drape bones + 30 articulated finger bones
  assert.equal(bones.length, 140);
  for (const jb of ['JacketFront.L', 'JacketFrontLow.L', 'JacketFront.R', 'JacketFrontLow.R', 'JacketSide.L', 'JacketSide.R', 'JacketBack', 'JacketBackLow']) {
    assert.ok(names.includes(jb), `Missing jacket bone ${jb}`);
  }
  for (const side of ['L', 'R']) {
    for (const f of ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky']) {
      assert.ok(names.includes(`${f}.${side}`), `Missing finger bone ${f}.${side}`);
      assert.ok(names.includes(`${f}Mid.${side}`), `Missing finger mid bone ${f}Mid.${side}`);
      assert.ok(names.includes(`${f}Tip.${side}`), `Missing finger tip bone ${f}Tip.${side}`);
    }
  }

  // Head bone stays neutral (identity rotation); 50° Y yaw is on child Cabeza Cubo Made3D object!
  assert.equal(MADE_HEAD_SIZE, 0.22);
  const headBone = findNode(data.nodes, 'Head');
  const [hqx, hqy, hqz] = headBone.quaternion;
  assert.ok(Math.abs(hqx) < 1e-6 && Math.abs(hqy) < 1e-6 && Math.abs(hqz) < 1e-6, 'Head bone must be neutral');
  const headObj = findNode(headBone.children, 'Cabeza Cubo Made3D');
  assert.ok(headObj);
  const [qx, qy, qz, qw] = headObj.quaternion;
  const yawRad = 2 * Math.atan2(qy, qw);
  const yawDeg = (yawRad * 180) / Math.PI;
  assert.ok(Math.abs(qx) < 1e-6 && Math.abs(qz) < 1e-6);
  assert.ok(Math.abs(yawDeg - MADE_HEAD_YAW_DEG) < 0.05);
  assert.ok(Math.abs(yawRad - MADE_HEAD_YAW_RAD) < 0.001);
});

test('made_biker connected body has Float32 skinIndex, vertex colors, straight-draping jacket, clean weights, and smooth FK poses', () => {
  const scene = new Scene();
  const base = { stage: {}, viewportCamera: {} };
  const userObjects = [];
  const res = buildMadeBikerTemplate({ scene, base, userObjects, doc: null });
  assert.equal(res.boneCount, 140);

  const root = userObjects[0];
  const meshes = [];
  root.traverse((o) => { if (o.isSkinnedMesh) meshes.push(o); });
  assert.equal(meshes.length, 9);

  const body = meshes.find((m) => m.name === 'Made Cuerpo');
  const jacket = meshes.find((m) => m.name === 'Chamarra Made3D');
  const gloves = meshes.find((m) => m.name === 'Guantes Made3D');
  assert.ok(body && jacket && gloves);
  assert.equal(body.skeleton, jacket.skeleton);
  assert.equal(body.skeleton, gloves.skeleton);
  for (const m of [body, jacket, gloves]) {
    assert.equal(m.material.vertexColors, true);
    assert.ok(m.geometry.attributes.color.array instanceof Float32Array);
    assert.ok(m.geometry.attributes.skinIndex.array instanceof Float32Array);
    assert.ok(m.geometry.attributes.skinWeight.array instanceof Float32Array);
  }

  const boneNames = body.skeleton.bones.map((b) => b.name);
  const headIdx = boneNames.indexOf('Head');
  assert.ok(headIdx >= 0);

  const pos = body.geometry.attributes.position.array;
  const col = body.geometry.attributes.color.array;
  const si = body.geometry.attributes.skinIndex.array;
  const sw = body.geometry.attributes.skinWeight.array;
  const idx = body.geometry.index.array;
  const vCount = body.geometry.attributes.position.count;

  // Verify torso + arms + legs form ONE large connected manifold component
  const parent = new Int32Array(vCount);
  for (let i = 0; i < vCount; i++) parent[i] = i;
  const find = (x) => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
  for (let t = 0; t < idx.length; t += 3) {
    const a = find(idx[t]), b = find(idx[t + 1]), c = find(idx[t + 2]);
    if (a !== b) parent[a] = b;
    const d = find(idx[t + 1]);
    if (c !== d) parent[c] = d;
  }
  const compSizes = new Map();
  for (let i = 0; i < vCount; i++) {
    const r = find(i);
    compSizes.set(r, (compSizes.get(r) || 0) + 1);
  }
  const largestComp = Math.max(...compSizes.values());
  assert.ok(largestComp > 5000, `Expected connected torso+arms+legs shell (>5000 verts), got ${largestComp}`);

  let teeWaist = 0, bodyHipMaxX = 0;
  // la playera manga larga ahora es una prenda aparte
  const sp = meshes.find((m) => m.name === 'Playera Manga Larga').geometry.attributes.position.array;
  for (let i = 0; i < sp.length; i += 3) {
    if (Math.abs(sp[i + 1] - 1.05) < 0.02 && Math.abs(sp[i]) < 0.22) teeWaist = Math.max(teeWaist, Math.abs(sp[i]));
  }
  for (let i = 0; i < vCount; i++) {
    const x = Math.abs(pos[i * 3]);
    const y = pos[i * 3 + 1];
    const r = col[i * 3], g = col[i * 3 + 1], b = col[i * 3 + 2];
    if (Math.abs(y - 0.86) < 0.02 && x < 0.24) bodyHipMaxX = Math.max(bodyHipMaxX, x);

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

  // Verify fuller athletic hips/upper thighs (0.165m - 0.195m half-width, still slimmer than chest/shoulders)
  assert.ok(bodyHipMaxX > 0.165 && bodyHipMaxX < 0.195, `Expected fuller athletic hips (0.165-0.195m half-width), got ${bodyHipMaxX.toFixed(3)}`);

  // Verify Chamarra Made3D straight-draping silhouette, full shoulder sleeves & clean weights
  const jPos = jacket.geometry.attributes.position.array;
  const jCol = jacket.geometry.attributes.color.array;
  const jSi = jacket.geometry.attributes.skinIndex.array;
  const jSw = jacket.geometry.attributes.skinWeight.array;
  const jCount = jacket.geometry.attributes.position.count;
  let jkChest = 0, jkWaist = 0, jkHem = 0, jkSleeveMaxX = 0;
  for (let i = 0; i < jCount; i++) {
    const x = Math.abs(jPos[i * 3]);
    const y = jPos[i * 3 + 1];
    const r = jCol[i * 3], g = jCol[i * 3 + 1];
    const isPink = r > 0.5 && r > g * 1.4 && x < 0.24;
    if (isPink && Math.abs(y - 1.34) < 0.02) jkChest = Math.max(jkChest, x);
    if (isPink && Math.abs(y - 1.05) < 0.02) jkWaist = Math.max(jkWaist, x);
    if (isPink && Math.abs(y - 0.96) < 0.02) jkHem = Math.max(jkHem, x);
    jkSleeveMaxX = Math.max(jkSleeveMaxX, x);

    let sum = 0;
    for (let k = 0; k < 4; k++) {
      const bi = jSi[i * 4 + k];
      const w = jSw[i * 4 + k];
      if (w <= 1e-5) continue;
      sum += w;
      assert.notEqual(bi, headIdx);
    }
    assert.ok(Math.abs(sum - 1.0) < 0.002, `Jacket vertex ${i} weight sum=${sum}`);
  }
  assert.ok(jkSleeveMaxX > 0.42, `Expected full-length jacket sleeves (>0.42m), got ${jkSleeveMaxX.toFixed(3)}`);
  assert.ok(jkWaist > jkChest * 0.72, `Expected tailored jacket waist (${jkWaist}) proportionate to chest (${jkChest})`);
  assert.ok(jkWaist > teeWaist * 1.15 && jkWaist < teeWaist * 1.48, `Expected tailored jacket drape (${jkWaist}) snugly over shirt waist (${teeWaist})`);
  assert.ok(Math.abs(jkHem - jkWaist) < 0.03, `Expected relaxed hem (${jkHem}) aligned with jacket waist (${jkWaist})`);

  // Verify bare pink hand skin exists on Made Cuerpo underneath removable gloves
  let pinkHandVerts = 0;
  for (let i = 0; i < vCount; i++) {
    const x = Math.abs(pos[i * 3]);
    const y = pos[i * 3 + 1];
    const r = col[i * 3], g = col[i * 3 + 1], b = col[i * 3 + 2];
    if (x > 0.44 && y < 1.04 && r > 0.72 && r > g * 1.15 && b > g * 0.95) {
      pinkHandVerts++;
    }
  }
  assert.ok(pinkHandVerts > 100, `Expected sculpted bare pink hand vertices on Made Cuerpo, got ${pinkHandVerts}`);

  // Verify removable Guantes Made3D weights (sum ≈ 1, no Head, no L/R bleed)
  const gSi = gloves.geometry.attributes.skinIndex.array;
  const gSw = gloves.geometry.attributes.skinWeight.array;
  const gCount = gloves.geometry.attributes.position.count;
  assert.ok(gCount > 200, `Expected detailed removable glove geometry, got ${gCount} verts`);
  for (let i = 0; i < gCount; i++) {
    let sum = 0;
    let hasL = false, hasR = false;
    for (let k = 0; k < 4; k++) {
      const bi = gSi[i * 4 + k];
      const w = gSw[i * 4 + k];
      if (w <= 1e-5) continue;
      sum += w;
      assert.notEqual(bi, headIdx, `Glove vertex ${i} should not be weighted to Head`);
      const bn = boneNames[bi];
      if (bn.endsWith('.L')) hasL = true;
      if (bn.endsWith('.R')) hasR = true;
    }
    assert.ok(Math.abs(sum - 1.0) < 0.002, `Glove vertex ${i} weight sum=${sum}`);
    assert.ok(!(hasL && hasR), `Glove vertex ${i} bleeds L and R bones!`);
  }

  // Verify outward triangle winding (prevents invisible backface-culled patches!)
  for (const sm of [body, jacket, gloves]) {
    const pArr = sm.geometry.attributes.position.array;
    const nArr = sm.geometry.attributes.normal.array;
    const iArr = sm.geometry.index.array;
    let mismatch = 0, total = 0;
    let frontBad = 0, frontTot = 0, backBad = 0, backTot = 0;
    for (let t = 0; t < iArr.length; t += 3) {
      const a = iArr[t], b = iArr[t + 1], c = iArr[t + 2];
      const ax = pArr[b * 3] - pArr[a * 3], ay = pArr[b * 3 + 1] - pArr[a * 3 + 1], az = pArr[b * 3 + 2] - pArr[a * 3 + 2];
      const bx = pArr[c * 3] - pArr[a * 3], by = pArr[c * 3 + 1] - pArr[a * 3 + 1], bz = pArr[c * 3 + 2] - pArr[a * 3 + 2];
      const fx = ay * bz - az * by, fy = az * bx - ax * bz, fz = ax * by - ay * bx;
      if (Math.hypot(fx, fy, fz) < 1e-9) continue;
      const nx = nArr[a * 3] + nArr[b * 3] + nArr[c * 3];
      const ny = nArr[a * 3 + 1] + nArr[b * 3 + 1] + nArr[c * 3 + 1];
      const nz = nArr[a * 3 + 2] + nArr[b * 3 + 2] + nArr[c * 3 + 2];
      if (fx * nx + fy * ny + fz * nz < 0) mismatch++;
      total++;
      if (sm === body) {
        const mx = (pArr[a * 3] + pArr[b * 3] + pArr[c * 3]) / 3;
        const my = (pArr[a * 3 + 1] + pArr[b * 3 + 1] + pArr[c * 3 + 1]) / 3;
        const mz = (pArr[a * 3 + 2] + pArr[b * 3 + 2] + pArr[c * 3 + 2]) / 3;
        if (my > 1.05 && my < 1.38 && Math.abs(mx) < 0.10) {
          if (mz > 0.06) { frontTot++; if (fz < 0) frontBad++; }
          if (mz < -0.06) { backTot++; if (fz > 0) backBad++; }
        }
      }
    }
    assert.ok(mismatch / total < 0.02, `${sm.name} has too many inverted face normals: ${mismatch}/${total}`);
    if (sm === body) {
      assert.equal(frontBad, 0, `Body front chest has ${frontBad}/${frontTot} flipped faces`);
      assert.equal(backBad, 0, `Body back chest has ${backBad}/${backTot} flipped faces`);
    }
  }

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
  // Verify forearm tapers cleanly to a slimmer wrist (no bulky wrist!)
  let forearmMaxR = 0, wristMaxR = 0;
  for (let i = 0; i < vCount; i++) {
    const x = Math.abs(pos[i * 3]);
    const y = pos[i * 3 + 1];
    const z = pos[i * 3 + 2];
    if (x > 0.36 && x < 0.43 && y > 1.12 && y < 1.24) {
      forearmMaxR = Math.max(forearmMaxR, Math.hypot(x - 0.39, y - 1.18, z));
    }
    if (x > 0.49 && x < 0.54 && y > 0.96 && y < 1.02) {
      wristMaxR = Math.max(wristMaxR, Math.hypot(x - 0.516, y - 0.992, z - 0.014));
    }
  }
  assert.ok(wristMaxR > 0.025 && forearmMaxR > wristMaxR * 1.15, `Expected wrist (${wristMaxR.toFixed(3)}m) visibly slimmer than upper forearm (${forearmMaxR.toFixed(3)}m)`);

  for (const [label, rots] of [
    ['Arm.L -55Z', { 'UpperArm.L': [0, 0, 1, -55] }],
    ['Arm.L -90Z', { 'UpperArm.L': [0, 0, 1, -90] }],
    ['Arm.L -110Z', { 'UpperArm.L': [0, 0, 1, -110] }],
    ['Forearm.L -75X', { 'Forearm.L': [1, 0, 0, -75] }],
    ['Hand.L +45Z', { 'Hand.L': [0, 0, 1, 45] }],
    ['Thumb.L +50X', { 'Thumb.L': [1, 0, 0, 50] }],
    ['Index.L +70Z', { 'Index.L': [0, 0, 1, 70] }],
    ['Spine +30Z', { 'Spine': [0, 0, 1, 30] }],
    ['JacketFront.L +25Z', { 'JacketFront.L': [0, 0, 1, 25] }],
    ['JacketFrontLow.L +25Z', { 'JacketFrontLow.L': [0, 0, 1, 25] }],
    ['JacketSide.L +20Z', { 'JacketSide.L': [0, 0, 1, 20] }],
    ['JacketBack +25X', { 'JacketBack': [1, 0, 0, 25] }],
    ['JacketBackLow +25X', { 'JacketBackLow': [1, 0, 0, 25] }],
    ['Thigh.L -60X', { 'Thigh.L': [1, 0, 0, -60] }],
    ['Shin.L +70X', { 'Shin.L': [1, 0, 0, 70] }],
    ['Shin.L +90X', { 'Shin.L': [1, 0, 0, 90] }],
    ['Foot.L +35X', { 'Foot.L': [1, 0, 0, 35] }],
    ['Foot.L -35X', { 'Foot.L': [1, 0, 0, -35] }],
  ]) {
    const def = deform(rots);
    const exts = [];
    for (let t = 0; t < idx.length; t += 3) {
      for (const [u, v] of [[idx[t], idx[t+1]], [idx[t+1], idx[t+2]], [idx[t+2], idx[t]]]) {
        const rl = eLen(rest, u, v);
        if (rl < 1e-4) continue;
        exts.push(eLen(def, u, v) / rl);
      }
    }
    exts.sort((a, b) => a - b);
    const p99 = exts[Math.floor(exts.length * 0.99)];
    const p999 = exts[Math.floor(exts.length * 0.999)];
    const maxExt = exts[exts.length - 1];
    const p999Limit = label === 'Arm.L -110Z' ? 1.95 : 1.8;
    assert.ok(p99 < 1.35, `${label} p99 stretched too much: ${p99.toFixed(2)}x`);
    assert.ok(p999 < p999Limit, `${label} p99.9 stretched too much: ${p999.toFixed(2)}x`);
    // Hinges (elbow/wrist/fingers/spine/jacket/knee/ankle) must have ZERO edges above 1.8x
    if (!label.startsWith('Arm.L') && !label.startsWith('Thigh.L')) {
      assert.ok(maxExt < 1.8, `${label} stretched too much: ${maxExt.toFixed(2)}x`);
    }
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
  assert.equal(tex.flipY, true);
  assert.ok(ops.filter((o) => o[0] === 'stroke').length >= 4);
});
