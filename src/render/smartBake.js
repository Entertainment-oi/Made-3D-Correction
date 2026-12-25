import { BufferAttribute } from '../geometry/BufferAttribute.js';

const DEFAULT_MAX_VERTICES = 65000;
const ULTRA_LOW_MAX_VERTICES = 35000;
const DEFAULT_FLOOR_Y = 0;

function hashMatrixWorld(mat) {
  const e = mat && mat.elements;
  if (!e) return '0';
  let h = 2166136261;
  for (let i = 0; i < 16; i++) {
    const n = Math.round((Number(e[i]) || 0) * 1000) | 0;
    h = Math.imul(h ^ n, 16777619) >>> 0;
  }
  return h.toString(16);
}

function getMeshWorldBounds(mesh, outCenter) {
  const geo = mesh && mesh.geometry;
  const bs = mesh?.boundingSphere || geo?.getBoundingSphere?.();
  if (!bs) return 0;
  const e = mesh.matrixWorld?.elements;
  if (!e) {
    outCenter[0] = bs.center.x;
    outCenter[1] = bs.center.y;
    outCenter[2] = bs.center.z;
    return bs.radius || 0;
  }
  const c = bs.center;
  outCenter[0] = e[0] * c.x + e[4] * c.y + e[8] * c.z + e[12];
  outCenter[1] = e[1] * c.x + e[5] * c.y + e[9] * c.z + e[13];
  outCenter[2] = e[2] * c.x + e[6] * c.y + e[10] * c.z + e[14];
  const sx = Math.hypot(e[0], e[1], e[2]);
  const sy = Math.hypot(e[4], e[5], e[6]);
  const sz = Math.hypot(e[8], e[9], e[10]);
  return (bs.radius || 0) * Math.max(sx, sy, sz, 1e-4);
}

function isBakeableMesh(obj) {
  if (!obj || !obj.isMesh || !obj.visible) return false;
  if (obj.isFloor || obj.isGizmo || obj.isTransformGizmo || obj.isGridHelper) return false;
  if (obj.isSkeletonHelper || obj.isCameraHelper || obj.isParticleMesh) return false;
  if (obj.isSkinnedMesh || obj.skeleton || obj.isInstancedMesh) return false;
  if (obj.isHelper && obj.isHelper()) return false;
  if (obj.userData && (obj.userData.noSmartBake || obj.userData.isWater || obj.userData.domainHideFill)) return false;
  if (obj.morphTargetInfluences && obj.morphTargetInfluences.length > 0) return false;
  const geo = obj.geometry;
  const mat = obj.material;
  if (!geo || !mat || Array.isArray(mat) || mat.visible === false) return false;
  if (mat.isWeightHeatmap || mat.transparent || mat.wireframe || mat.isNodeShaderMaterial) return false;
  if (mat.type !== 'standard' && mat.type !== 'basic') return false;
  if (!geo.attributes || !geo.attributes.position || !geo.attributes.position.array) return false;
  if (geo.attributes.position.count < 3) return false;
  if (obj.drawMode && obj.drawMode !== 'triangles') return false;
  return true;
}

function getGeometrySignature(geo) {
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const idx = geo.index;
  return {
    geometryId: geo.id || 0,
    posVersion: pos ? pos.version : 0,
    idxVersion: idx ? idx.version : 0,
    uvVersion: uv ? uv.version : 0,
    vertexCount: pos ? pos.count : 0,
    triCount: geo.triangleCount || 0,
  };
}

/**
 * Computes fast per-vertex analytical ambient occlusion combining:
 * 1. Hemispherical sky/ground orientation
 * 2. Local concave crease / edge occlusion from triangle adjacency
 * 3. Floor contact darkening
 * 4. Nearby static neighbor bounding-sphere contact occlusion
 */
export function computeBakedVertexAo(mesh, neighbors = [], opts = {}) {
  const geo = mesh.geometry;
  const posAttr = geo.attributes.position;
  const normAttr = geo.attributes.normal;
  const pos = posAttr.array;
  const norm = normAttr && normAttr.count === posAttr.count ? normAttr.array : null;
  const vCount = posAttr.count;
  const idx = geo.index ? geo.index.array : null;
  const ao = new Float32Array(vCount);
  ao.fill(1);

  const strength = Math.max(0, Math.min(1, Number(opts.strength ?? 0.55)));
  const floorY = Number.isFinite(Number(opts.floorY)) ? Number(opts.floorY) : DEFAULT_FLOOR_Y;
  const hasFloor = opts.hasFloor !== false;
  if (strength <= 0.001 || vCount === 0) return ao;

  // Estimate per-vertex local normal divergence (concave creases get darker, convex edges stay bright)
  const creaseSum = new Float32Array(vCount);
  const creaseCnt = new Uint16Array(vCount);
  const e = mesh.matrixWorld?.elements;
  const hasMat = Boolean(e && e.length >= 16);

  const triCount = idx ? (idx.length / 3) | 0 : (vCount / 3) | 0;
  // Cap crease sampling step on very large meshes to stay within tiny mobile frame budgets
  const step = triCount > 18000 ? Math.ceil(triCount / 18000) : 1;

  for (let t = 0; t < triCount; t += step) {
    const i0 = idx ? idx[t * 3] : t * 3;
    const i1 = idx ? idx[t * 3 + 1] : t * 3 + 1;
    const i2 = idx ? idx[t * 3 + 2] : t * 3 + 2;
    if (i0 >= vCount || i1 >= vCount || i2 >= vCount) continue;

    const ax = pos[i0 * 3], ay = pos[i0 * 3 + 1], az = pos[i0 * 3 + 2];
    const bx = pos[i1 * 3], by = pos[i1 * 3 + 1], bz = pos[i1 * 3 + 2];
    const cx = pos[i2 * 3], cy = pos[i2 * 3 + 1], cz = pos[i2 * 3 + 2];

    const abx = bx - ax, aby = by - ay, abz = bz - az;
    const acx = cx - ax, acy = cy - ay, acz = cz - az;
    let fnx = aby * acz - abz * acy;
    let fny = abz * acx - abx * acz;
    let fnz = abx * acy - aby * acx;
    const flen = Math.hypot(fnx, fny, fnz);
    if (flen < 1e-6) continue;
    fnx /= flen; fny /= flen; fnz /= flen;

    const accumulate = (vi, ox, oy, oz) => {
      if (!norm) return;
      const nx = norm[vi * 3], ny = norm[vi * 3 + 1], nz = norm[vi * 3 + 2];
      // Positive dot with edge vector toward opposite vertices indicates concavity relative to vertex normal
      const ex = ox - pos[vi * 3], ey = oy - pos[vi * 3 + 1], ez = oz - pos[vi * 3 + 2];
      const elen = Math.hypot(ex, ey, ez);
      if (elen > 1e-5) {
        const conc = (nx * ex + ny * ey + nz * ez) / elen;
        const align = Math.max(0, 1 - Math.abs(nx * fnx + ny * fny + nz * fnz));
        creaseSum[vi] += (conc > 0 ? conc * 0.85 : 0) + align * 0.22;
        creaseCnt[vi]++;
      }
    };

    accumulate(i0, (bx + cx) * 0.5, (by + cy) * 0.5, (bz + cz) * 0.5);
    accumulate(i1, (ax + cx) * 0.5, (ay + cy) * 0.5, (az + cz) * 0.5);
    accumulate(i2, (ax + bx) * 0.5, (ay + by) * 0.5, (az + bz) * 0.5);
  }

  // Transform inverse-scale normal approx (good enough for soft hemisphere/contact AO)
  const nLen = neighbors ? neighbors.length : 0;

  for (let i = 0; i < vCount; i++) {
    const o = i * 3;
    const lx = pos[o], ly = pos[o + 1], lz = pos[o + 2];
    let wx = lx, wy = ly, wz = lz;
    if (hasMat) {
      wx = e[0] * lx + e[4] * ly + e[8] * lz + e[12];
      wy = e[1] * lx + e[5] * ly + e[9] * lz + e[13];
      wz = e[2] * lx + e[6] * ly + e[10] * lz + e[14];
    }

    let wnx = 0, wny = 1, wnz = 0;
    if (norm) {
      const nx = norm[o], ny = norm[o + 1], nz = norm[o + 2];
      if (hasMat) {
        wnx = e[0] * nx + e[4] * ny + e[8] * nz;
        wny = e[1] * nx + e[5] * ny + e[9] * nz;
        wnz = e[2] * nx + e[6] * ny + e[10] * nz;
        const wl = Math.hypot(wnx, wny, wnz) || 1;
        wnx /= wl; wny /= wl; wnz /= wl;
      } else {
        wnx = nx; wny = ny; wnz = nz;
      }
    }

    // 1. Hemispherical ambient factor (sky brighter than ground bounce)
    const hemi = 0.72 + 0.28 * (wny * 0.5 + 0.5);

    // 2. Concave crease darkening
    const crease = creaseCnt[i] > 0 ? Math.min(1, creaseSum[i] / creaseCnt[i]) : 0;
    const creaseFactor = 1.0 - crease * 0.48;

    // 3. Soft contact darkening against scene floor
    let contact = 1.0;
    if (hasFloor) {
      const h = wy - floorY;
      if (h >= -0.05 && h < 0.85) {
        const downBias = Math.max(0.25, 0.75 - wny * 0.45);
        const proximity = 1.0 - Math.max(0, h) / 0.85;
        contact -= proximity * proximity * downBias * 0.34;
      }
    }

    // 4. Neighbor object proximity contact occlusion
    if (nLen > 0) {
      for (let j = 0; j < nLen; j++) {
        const nb = neighbors[j];
        const dx = nb.cx - wx;
        const dy = nb.cy - wy;
        const dz = nb.cz - wz;
        const distSq = dx * dx + dy * dy + dz * dz;
        const r = nb.radius;
        const maxD = r * 1.9;
        if (distSq < maxD * maxD && distSq > 1e-6) {
          const dist = Math.sqrt(distSq);
          const facing = (wnx * dx + wny * dy + wnz * dz) / dist;
          if (facing > -0.15) {
            const fall = 1.0 - Math.min(1, dist / maxD);
            contact *= 1.0 - fall * fall * Math.min(1, facing + 0.15) * 0.28;
          }
        }
      }
    }

    const rawAo = Math.max(0.28, Math.min(1.0, hemi * creaseFactor * contact));
    ao[i] = 1.0 - (1.0 - rawAo) * strength;
  }

  return ao;
}

/**
 * Smart partial auto-bake manager with edit classification:
 * - transform-only edits keep the mesh's own baked AO intact and flag shadows dirty
 * - deform edits mark only that object for background re-bake when editing ends
 * - topology/UV edits immediately restore unbaked state and schedule full re-bake
 * - actively edited objects stay in live shading while the rest of the scene stays baked
 */
export class SmartBakeManager {
  constructor(opts = {}) {
    this.enabled = opts.enabled !== undefined ? Boolean(opts.enabled) : true;
    this.aoStrength = typeof opts.aoStrength === 'number' ? opts.aoStrength : 0.52;
    this.maxVertices = Number(opts.maxVertices) || DEFAULT_MAX_VERTICES;
    this.floorY = Number.isFinite(Number(opts.floorY)) ? Number(opts.floorY) : DEFAULT_FLOOR_Y;
    this.onShadowDirty = typeof opts.onShadowDirty === 'function' ? opts.onShadowDirty : null;
    this.onMeshBaked = typeof opts.onMeshBaked === 'function' ? opts.onMeshBaked : null;

    this._records = new WeakMap();
    this._tracked = new Set();
    this._editing = new Set();
    this._queue = [];
    this._queuedSet = new Set();
    this._shadowDirtyCount = 0;
    this._lastBakeMs = 0;
    this._neighborsBuf = [];
    this._tmpCenter = [0, 0, 0];
  }

  setEnabled(enabled, scene = null) {
    const next = Boolean(enabled);
    if (next === this.enabled) return this.enabled;
    this.enabled = next;
    if (!next) {
      this.restoreAll();
      this._queue.length = 0;
      this._queuedSet.clear();
    } else if (scene) {
      this.syncScene(scene);
    }
    return this.enabled;
  }

  setDeviceTier(tier) {
    this.maxVertices = tier === 'ultra-low' ? ULTRA_LOW_MAX_VERTICES : DEFAULT_MAX_VERTICES;
  }

  getRecord(mesh) {
    return mesh ? (this._records.get(mesh) || null) : null;
  }

  _createRecord(mesh) {
    const geo = mesh.geometry;
    const sig = getGeometrySignature(geo);
    const rec = {
      mesh,
      state: 'dirty-topology',
      ...sig,
      matrixSig: hashMatrixWorld(mesh.matrixWorld),
      hasBakedAo: false,
      originalColorAttr: null,
      originalVertexColors: null,
      bakeCostMs: 0,
      bakedAt: 0,
      modifiedMaterial: false,
    };
    this._records.set(mesh, rec);
    this._tracked.add(mesh);
    return rec;
  }

  _enqueue(mesh) {
    if (!mesh || this._queuedSet.has(mesh) || this._editing.has(mesh)) return;
    this._queuedSet.add(mesh);
    this._queue.push(mesh);
  }

  classifyChange(mesh, rec = this._records.get(mesh)) {
    if (!mesh || !mesh.geometry || !mesh.geometry.attributes?.position) return 'dirty-topology';
    if (!rec) return 'dirty-topology';
    const sig = getGeometrySignature(mesh.geometry);
    if (
      sig.geometryId !== rec.geometryId ||
      sig.vertexCount !== rec.vertexCount ||
      sig.triCount !== rec.triCount ||
      sig.idxVersion !== rec.idxVersion ||
      sig.uvVersion !== rec.uvVersion
    ) {
      return 'dirty-topology';
    }
    if (sig.posVersion !== rec.posVersion) {
      return 'dirty-deform';
    }
    const nextMatSig = hashMatrixWorld(mesh.matrixWorld);
    if (nextMatSig !== rec.matrixSig) {
      return 'dirty-transform';
    }
    return 'clean';
  }

  beginEdit(mesh) {
    if (!mesh) return;
    this._editing.add(mesh);
    const rec = this._records.get(mesh);
    if (rec) {
      if (rec.hasBakedAo) this._restoreMeshVisual(mesh, rec);
      rec.state = 'live-editing';
    }
    const qIdx = this._queue.indexOf(mesh);
    if (qIdx >= 0) this._queue.splice(qIdx, 1);
    this._queuedSet.delete(mesh);
  }

  endEdit(mesh) {
    if (!mesh || !this._editing.has(mesh)) return;
    this._editing.delete(mesh);
    if (!this.enabled || !isBakeableMesh(mesh)) return;
    const rec = this._records.get(mesh) || this._createRecord(mesh);
    const change = this.classifyChange(mesh, rec);
    if (change === 'dirty-transform') {
      rec.matrixSig = hashMatrixWorld(mesh.matrixWorld);
      rec.state = rec.hasBakedAo ? 'clean' : 'dirty-topology';
      this._shadowDirtyCount++;
      this.onShadowDirty?.(mesh, 'transform');
      if (!rec.hasBakedAo) this._enqueue(mesh);
    } else if (change === 'dirty-deform' || change === 'dirty-topology') {
      rec.state = change;
      this._shadowDirtyCount++;
      this.onShadowDirty?.(mesh, change);
      this._enqueue(mesh);
    } else {
      rec.state = rec.hasBakedAo ? 'clean' : 'dirty-topology';
      if (!rec.hasBakedAo) this._enqueue(mesh);
    }
  }

  setEditingObjects(objects) {
    const nextSet = new Set();
    if (objects) {
      for (const obj of objects) {
        if (!obj) continue;
        if (obj.traverse) {
          obj.traverse((child) => {
            if (child && child.isMesh) nextSet.add(child);
          });
        } else if (obj.isMesh) {
          nextSet.add(obj);
        }
      }
    }
    for (const prev of Array.from(this._editing)) {
      if (!nextSet.has(prev)) this.endEdit(prev);
    }
    for (const next of nextSet) {
      if (!this._editing.has(next)) this.beginEdit(next);
    }
  }

  _restoreMeshVisual(mesh, rec) {
    if (!mesh || !rec) return;
    const geo = mesh.geometry;
    if (geo && geo.attributes && rec.hasBakedAo) {
      if (rec.originalColorAttr) {
        geo.attributes.color = rec.originalColorAttr;
        rec.originalColorAttr.needsUpdate = true;
      } else if (geo.attributes.color) {
        delete geo.attributes.color;
      }
    }
    if (rec.modifiedMaterial && mesh.material && rec.originalVertexColors !== null) {
      mesh.material.vertexColors = rec.originalVertexColors;
      rec.modifiedMaterial = false;
    }
    rec.hasBakedAo = false;
    rec.originalColorAttr = null;
    rec.originalVertexColors = null;
  }

  restoreMesh(mesh) {
    const rec = this._records.get(mesh);
    if (!rec) return;
    this._restoreMeshVisual(mesh, rec);
    rec.state = 'dirty-topology';
  }

  restoreAll() {
    for (const mesh of this._tracked) {
      const rec = this._records.get(mesh);
      if (rec) {
        this._restoreMeshVisual(mesh, rec);
        rec.state = 'dirty-topology';
      }
    }
  }

  _collectSceneMeshes(scene) {
    const meshes = [];
    const matCounts = new Map();
    if (!scene || !scene.traverse) return { meshes, matCounts, hasFloor: false };
    let hasFloor = false;
    scene.traverse((obj) => {
      if (!obj || !obj.isMesh || !obj.visible) return;
      if (obj.isFloor) {
        hasFloor = true;
        this.floorY = Number(obj.position?.y) || 0;
        return;
      }
      if (obj.material && !Array.isArray(obj.material)) {
        matCounts.set(obj.material, (matCounts.get(obj.material) || 0) + 1);
      }
      if (isBakeableMesh(obj) && obj.geometry.attributes.position.count <= this.maxVertices) {
        meshes.push(obj);
      }
    });
    return { meshes, matCounts, hasFloor };
  }

  syncScene(scene) {
    if (!this.enabled || !scene) return { queued: 0, shadowDirty: false };
    const { meshes, matCounts } = this._collectSceneMeshes(scene);
    const alive = new Set(meshes);
    let shadowDirty = false;
    let queued = 0;

    // Clean up deleted meshes
    for (const prev of Array.from(this._tracked)) {
      if (!alive.has(prev)) {
        this._tracked.delete(prev);
        this._editing.delete(prev);
        this._queuedSet.delete(prev);
      }
    }

    for (let i = 0; i < meshes.length; i++) {
      const mesh = meshes[i];
      const matUsers = matCounts.get(mesh.material) || 1;
      // Avoid mutating vertexColors on shared materials unless already enabled
      if (matUsers > 1 && !mesh.material.vertexColors) continue;

      let rec = this._records.get(mesh);
      if (!rec) {
        rec = this._createRecord(mesh);
        if (!this._editing.has(mesh)) {
          this._enqueue(mesh);
          queued++;
        }
        continue;
      }

      if (this._editing.has(mesh)) {
        rec.state = 'live-editing';
        continue;
      }

      const change = this.classifyChange(mesh, rec);
      if (change === 'dirty-transform') {
        // Key editor behavior: transform-only edits preserve the object's baked AO
        // and only flag the scene shadow cache dirty!
        rec.matrixSig = hashMatrixWorld(mesh.matrixWorld);
        this._shadowDirtyCount++;
        shadowDirty = true;
        this.onShadowDirty?.(mesh, 'transform');
        if (!rec.hasBakedAo) {
          this._enqueue(mesh);
          queued++;
        } else {
          rec.state = 'clean';
        }
      } else if (change === 'dirty-deform') {
        rec.state = 'dirty-deform';
        this._shadowDirtyCount++;
        shadowDirty = true;
        this.onShadowDirty?.(mesh, 'deform');
        this._enqueue(mesh);
        queued++;
      } else if (change === 'dirty-topology') {
        if (rec.hasBakedAo) this._restoreMeshVisual(mesh, rec);
        rec.state = 'dirty-topology';
        this._shadowDirtyCount++;
        shadowDirty = true;
        this.onShadowDirty?.(mesh, 'topology');
        this._enqueue(mesh);
        queued++;
      } else if (!rec.hasBakedAo) {
        this._enqueue(mesh);
        queued++;
      }
    }

    return { queued, shadowDirty };
  }

  _bakeSingleMesh(mesh, allMeshes, matCounts, hasFloor) {
    if (!isBakeableMesh(mesh)) return false;
    const mat = mesh.material;
    const geo = mesh.geometry;
    const vCount = geo.attributes.position.count;
    if (vCount > this.maxVertices) return false;
    const matUsers = matCounts.get(mat) || 1;
    if (matUsers > 1 && !mat.vertexColors) return false;

    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    let rec = this._records.get(mesh);
    if (!rec) rec = this._createRecord(mesh);

    // Gather neighbor bounding spheres for soft contact occlusion
    const nbList = this._neighborsBuf;
    nbList.length = 0;
    const selfCenter = [0, 0, 0];
    const selfRadius = getMeshWorldBounds(mesh, selfCenter);
    for (let i = 0; i < allMeshes.length; i++) {
      const other = allMeshes[i];
      if (other === mesh) continue;
      const oc = [0, 0, 0];
      const orad = getMeshWorldBounds(other, oc);
      if (orad <= 0) continue;
      const d = Math.hypot(oc[0] - selfCenter[0], oc[1] - selfCenter[1], oc[2] - selfCenter[2]);
      if (d < (selfRadius + orad) * 2.2) {
        nbList.push({ cx: oc[0], cy: oc[1], cz: oc[2], radius: orad });
      }
    }

    const ao = computeBakedVertexAo(mesh, nbList, {
      strength: this.aoStrength,
      floorY: this.floorY,
      hasFloor,
    });

    // Save lossless backup before applying baked AO
    if (!rec.hasBakedAo) {
      rec.originalColorAttr = geo.attributes.color || null;
      rec.originalVertexColors = Boolean(mat.vertexColors);
    }

    const baseAttr = rec.originalColorAttr;
    const itemSize = baseAttr ? Math.max(3, baseAttr.itemSize || 4) : 4;
    const out = new Float32Array(vCount * itemSize);
    for (let i = 0; i < vCount; i++) {
      const a = ao[i];
      const dst = i * itemSize;
      if (baseAttr && i < baseAttr.count) {
        const src = i * baseAttr.itemSize;
        out[dst] = baseAttr.array[src] * a;
        out[dst + 1] = baseAttr.array[src + 1] * a;
        out[dst + 2] = baseAttr.array[src + 2] * a;
        if (itemSize === 4) {
          out[dst + 3] = baseAttr.itemSize >= 4 ? baseAttr.array[src + 3] : 1;
        }
      } else {
        out[dst] = a;
        out[dst + 1] = a;
        out[dst + 2] = a;
        if (itemSize === 4) out[dst + 3] = 1;
      }
    }

    const bakedAttr = new BufferAttribute(out, itemSize);
    bakedAttr.needsUpdate = true;
    geo.attributes.color = bakedAttr;
    if (!mat.vertexColors && matUsers <= 1) {
      mat.vertexColors = true;
      rec.modifiedMaterial = true;
    }

    const sig = getGeometrySignature(geo);
    rec.geometryId = sig.geometryId;
    rec.posVersion = sig.posVersion;
    rec.idxVersion = sig.idxVersion;
    rec.uvVersion = sig.uvVersion;
    rec.vertexCount = sig.vertexCount;
    rec.triCount = sig.triCount;
    rec.matrixSig = hashMatrixWorld(mesh.matrixWorld);
    rec.hasBakedAo = true;
    rec.state = 'clean';
    rec.bakeCostMs = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;
    rec.bakedAt = Date.now();
    this._lastBakeMs = rec.bakeCostMs;
    this.onMeshBaked?.(mesh, rec);
    return true;
  }

  /**
   * Incrementally processes pending bake tasks within a strict frame budget (ms)
   * so background re-baking never causes frame drops on ultra-low-end phones.
   */
  stepQueue(scene, budgetMs = 3.0) {
    if (!this.enabled || !scene || this._queue.length === 0) return 0;
    const { meshes, matCounts, hasFloor } = this._collectSceneMeshes(scene);
    const start = typeof performance !== 'undefined' ? performance.now() : Date.now();
    let baked = 0;

    while (this._queue.length > 0) {
      const mesh = this._queue.shift();
      this._queuedSet.delete(mesh);
      if (!mesh || this._editing.has(mesh)) continue;
      if (this._bakeSingleMesh(mesh, meshes, matCounts, hasFloor)) {
        baked++;
      }
      const elapsed = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - start;
      if (elapsed >= budgetMs) break;
    }
    return baked;
  }

  bakeAllNow(scene) {
    if (!this.enabled || !scene) return 0;
    const { meshes, matCounts, hasFloor } = this._collectSceneMeshes(scene);
    this._queue.length = 0;
    this._queuedSet.clear();
    let baked = 0;
    for (let i = 0; i < meshes.length; i++) {
      const mesh = meshes[i];
      if (this._editing.has(mesh)) continue;
      if (this._bakeSingleMesh(mesh, meshes, matCounts, hasFloor)) {
        baked++;
      }
    }
    return baked;
  }

  getStats() {
    let bakedCount = 0;
    let dirtyCount = 0;
    for (const mesh of this._tracked) {
      const rec = this._records.get(mesh);
      if (!rec) continue;
      if (rec.hasBakedAo) bakedCount++;
      else if (rec.state !== 'live-editing') dirtyCount++;
    }
    return {
      enabled: this.enabled,
      bakedCount,
      dirtyCount,
      liveEditingCount: this._editing.size,
      pendingCount: this._queue.length,
      shadowDirtyCount: this._shadowDirtyCount,
      lastBakeMs: this._lastBakeMs,
    };
  }
}
