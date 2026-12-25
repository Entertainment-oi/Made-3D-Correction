import { Geometry } from '../geometry/Geometry.js';
import { Mesh } from '../objects/Mesh.js';
import { InstancedMesh } from '../objects/InstancedMesh.js';
import { Vec3 } from '../math/Vec3.js';
import { Mat4 } from '../math/Mat4.js';

const _localMat = new Mat4();
const _tmpVec = new Vec3();

function getMeshTriangles(geo) {
  const pos = geo?.attributes?.position;
  if (!pos || !pos.array) return 0;
  return geo.index?.array ? ((geo.index.array.length / 3) | 0) : (((pos.count || (pos.array.length / 3)) / 3) | 0);
}

function hasMorphs(geo) {
  const ma = geo?.morphAttributes;
  if (!ma) return false;
  return Object.values(ma).some((arr) => Array.isArray(arr) && arr.length > 0);
}

function isStaticEligible(node, excludeObjects) {
  if (!node || !node.isMesh || !node.geometry || !node.material || !node.parent) return false;
  if (excludeObjects && excludeObjects.has(node)) return false;
  if (node.isInstancedMesh || node.isSkinnedMesh || node.skeleton) return false;
  if (node.isFloor || node.isGizmo || node.isTransformGizmo || node.isParticleMesh) return false;
  if (typeof node.isHelper === 'function' && node.isHelper()) return false;
  if (node.children && node.children.length > 0) return false;
  const ud = node.userData;
  if (ud?.isSpatialChunk || ud?.isOccluder || ud?.occluderBox || ud?.autoInstanced || ud?.staticBatched) return false;
  if (hasMorphs(node.geometry)) return false;
  const mat = node.material;
  if (Array.isArray(mat) || mat.transparent || mat.wireframe || mat.frustumCulled === false) return false;
  if (node.drawMode && node.drawMode !== 'triangles') return false;
  if (!node.geometry.attributes?.position?.array) return false;
  return true;
}

function getLayoutSignature(geo) {
  const attrs = geo?.attributes;
  if (!attrs) return '';
  const keys = Object.keys(attrs).sort();
  const parts = [];
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    const a = attrs[k];
    if (!a || !a.array || !a.itemSize) continue;
    parts.push(`${k}:${a.itemSize}:${a.array.constructor.name}`);
  }
  return parts.join('|');
}

function computeUnionBoundingSphere(geo, matrices, count) {
  const bs = typeof geo.getBoundingSphere === 'function' ? geo.getBoundingSphere() : geo.boundingSphere;
  if (!bs || count <= 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;
  const cx = bs.center.x;
  const cy = bs.center.y;
  const cz = bs.center.z;
  const r = bs.radius || 0;

  for (let i = 0; i < count; i++) {
    const o = i * 16;
    const e0 = matrices[o], e1 = matrices[o + 1], e2 = matrices[o + 2];
    const e4 = matrices[o + 4], e5 = matrices[o + 5], e6 = matrices[o + 6];
    const e8 = matrices[o + 8], e9 = matrices[o + 9], e10 = matrices[o + 10];
    const wx = e0 * cx + e4 * cy + e8 * cz + matrices[o + 12];
    const wy = e1 * cx + e5 * cy + e9 * cz + matrices[o + 13];
    const wz = e2 * cx + e6 * cy + e10 * cz + matrices[o + 14];
    const sx = Math.hypot(e0, e1, e2);
    const sy = Math.hypot(e4, e5, e6);
    const sz = Math.hypot(e8, e9, e10);
    const wr = r * Math.max(sx, sy, sz);
    if (wx - wr < minX) minX = wx - wr;
    if (wx + wr > maxX) maxX = wx + wr;
    if (wy - wr < minY) minY = wy - wr;
    if (wy + wr > maxY) maxY = wy + wr;
    if (wz - wr < minZ) minZ = wz - wr;
    if (wz + wr > maxZ) maxZ = wz + wr;
  }

  const center = new Vec3((minX + maxX) * 0.5, (minY + maxY) * 0.5, (minZ + maxZ) * 0.5);
  const radius = Math.hypot(maxX - center.x, maxY - center.y, maxZ - center.z);
  return { center, radius };
}

/**
 * Detects repeated static meshes sharing the exact same (parent, geometry, material, flags)
 * and folds them into a single GPU InstancedMesh — dramatically cutting draw calls without
 * modifying any source geometry, material, or UVs.
 */
export function autoInstanceScene(root, options = {}) {
  if (!root || typeof root.traverse !== 'function') {
    return { instancedGroups: 0, collapsedMeshes: 0 };
  }

  const minInstances = Math.max(2, (options.minInstances | 0) || 3);
  const excludeObjects = options.excludeObjects || null;

  // Nested Map: parent -> Map<geo, Map<mat, Map<flagKey, Mesh[]>>>
  const groups = [];
  const lookup = new Map();

  root.traverse((node) => {
    if (!isStaticEligible(node, excludeObjects)) return;
    if (node.userData?.noAutoInstance) return;
    const parent = node.parent;
    const geo = node.geometry;
    const mat = node.material;
    const flagKey = `${node.castShadow ? 1 : 0}:${node.receiveShadow ? 1 : 0}:${node.pickable === false ? 0 : 1}:${node.renderOrder || 0}:${node.visible ? 1 : 0}`;

    let byGeo = lookup.get(parent);
    if (!byGeo) { byGeo = new Map(); lookup.set(parent, byGeo); }
    let byMat = byGeo.get(geo);
    if (!byMat) { byMat = new Map(); byGeo.set(geo, byMat); }
    let byFlag = byMat.get(mat);
    if (!byFlag) { byFlag = new Map(); byMat.set(mat, byFlag); }
    let list = byFlag.get(flagKey);
    if (!list) {
      list = [];
      byFlag.set(flagKey, list);
      groups.push(list);
    }
    list.push(node);
  });

  let instancedGroups = 0;
  let collapsedMeshes = 0;

  for (let gi = 0; gi < groups.length; gi++) {
    const list = groups[gi];
    if (list.length < minInstances) continue;
    const first = list[0];
    const parent = first.parent;
    if (!parent) continue;

    const count = list.length;
    const matrices = new Float32Array(count * 16);
    for (let i = 0; i < count; i++) {
      const m = list[i];
      _localMat.compose(m.position, m.quaternion, m.scale);
      matrices.set(_localMat.elements, i * 16);
    }

    const inst = new InstancedMesh(first.geometry, first.material, count, matrices);
    inst.name = `${first.name || 'Instanced'} (×${count})`;
    inst.castShadow = Boolean(first.castShadow);
    inst.receiveShadow = Boolean(first.receiveShadow);
    inst.pickable = first.pickable !== false;
    inst.renderOrder = first.renderOrder || 0;
    inst.visible = first.visible !== false;
    inst.frustumCulled = true;
    inst.cullInstances = true;
    inst.boundingSphere = computeUnionBoundingSphere(first.geometry, matrices, count);
    inst.userData = {
      ...(first.userData || {}),
      autoInstanced: true,
      instanceSourceCount: count,
    };

    const insertIdx = parent.children.indexOf(first);
    for (let i = 0; i < count; i++) {
      parent.remove(list[i]);
    }
    parent.add(inst);
    const curIdx = parent.children.indexOf(inst);
    if (insertIdx >= 0 && curIdx >= 0 && curIdx !== insertIdx) {
      parent.children.splice(curIdx, 1);
      parent.children.splice(Math.min(insertIdx, parent.children.length), 0, inst);
    }

    instancedGroups++;
    collapsedMeshes += count;
  }

  return { instancedGroups, collapsedMeshes };
}

/**
 * Merges groups of small static meshes sharing the exact same (parent, material, flags,
 * vertex attribute layout) into a single static draw call by baking each mesh's local
 * transform into a brand-new Geometry (source geometries are never mutated).
 */
export function batchStaticScene(root, options = {}) {
  if (!root || typeof root.traverse !== 'function') {
    return { batchedGroups: 0, mergedMeshes: 0, disposedGeometries: 0 };
  }

  const minBatchSize = Math.max(2, (options.minBatchSize | 0) || 4);
  const maxMeshTriangles = Math.max(100, (options.maxMeshTriangles | 0) || 1200);
  const maxBatchVertices = Math.max(3000, (options.maxBatchVertices | 0) || 65535);
  const excludeObjects = options.excludeObjects || null;

  const geoRefCount = new Map();
  const buckets = [];
  const lookup = new Map();

  root.traverse((node) => {
    if (!node || !node.isMesh || !node.geometry) return;
    geoRefCount.set(node.geometry, (geoRefCount.get(node.geometry) || 0) + 1);
    if (!isStaticEligible(node, excludeObjects)) return;
    if (node.userData?.noStaticBatch) return;

    const tris = getMeshTriangles(node.geometry);
    if (tris <= 0 || tris > maxMeshTriangles) return;
    const vCount = node.geometry.attributes.position.count || ((node.geometry.attributes.position.array.length / 3) | 0);
    if (vCount <= 0 || vCount > maxBatchVertices) return;

    const sig = getLayoutSignature(node.geometry);
    if (!sig) return;
    const parent = node.parent;
    const mat = node.material;
    const flagKey = `${sig}::${node.castShadow ? 1 : 0}:${node.receiveShadow ? 1 : 0}:${node.pickable === false ? 0 : 1}:${node.renderOrder || 0}:${node.visible ? 1 : 0}`;

    let byMat = lookup.get(parent);
    if (!byMat) { byMat = new Map(); lookup.set(parent, byMat); }
    let byFlag = byMat.get(mat);
    if (!byFlag) { byFlag = new Map(); byMat.set(mat, byFlag); }
    let list = byFlag.get(flagKey);
    if (!list) {
      list = [];
      byFlag.set(flagKey, list);
      buckets.push(list);
    }
    list.push({ mesh: node, tris, vCount });
  });

  let batchedGroups = 0;
  let mergedMeshes = 0;
  let disposedGeometries = 0;

  for (let bi = 0; bi < buckets.length; bi++) {
    const raw = buckets[bi];
    if (raw.length < minBatchSize) continue;

    // Split into vertex-budgeted chunks (<= maxBatchVertices so Uint16Array indices work on mobile)
    const chunks = [];
    let cur = [];
    let curVerts = 0;
    for (let i = 0; i < raw.length; i++) {
      const entry = raw[i];
      if (cur.length > 0 && curVerts + entry.vCount > maxBatchVertices) {
        if (cur.length >= minBatchSize) chunks.push(cur);
        cur = [];
        curVerts = 0;
      }
      cur.push(entry);
      curVerts += entry.vCount;
    }
    if (cur.length >= minBatchSize) chunks.push(cur);

    for (let ci = 0; ci < chunks.length; ci++) {
      const group = chunks[ci];
      const first = group[0].mesh;
      const parent = first.parent;
      if (!parent) continue;

      let totalVerts = 0;
      let totalIndices = 0;
      for (let i = 0; i < group.length; i++) {
        totalVerts += group[i].vCount;
        totalIndices += group[i].tris * 3;
      }

      const attrNames = Object.keys(first.geometry.attributes).filter((k) => {
        const a = first.geometry.attributes[k];
        return a && a.array && a.itemSize;
      });
      const mergedGeo = new Geometry();
      const dstAttrs = {};
      for (let a = 0; a < attrNames.length; a++) {
        const name = attrNames[a];
        const src0 = first.geometry.attributes[name];
        const arr = new src0.array.constructor(totalVerts * src0.itemSize);
        dstAttrs[name] = { arr, itemSize: src0.itemSize };
      }
      const dstIndex = totalVerts <= 65535 ? new Uint16Array(totalIndices) : new Uint32Array(totalIndices);

      let vOff = 0;
      let iOff = 0;
      for (let i = 0; i < group.length; i++) {
        const { mesh, tris, vCount } = group[i];
        const geo = mesh.geometry;
        _localMat.compose(mesh.position, mesh.quaternion, mesh.scale);
        const e = _localMat.elements;

        // Compute inverse-transpose upper 3×3 for correct non-uniform normal scaling
        const nMat = _localMat.getNormalMatrix ? _localMat.getNormalMatrix() : null;
        const ne = nMat ? nMat.elements : null;

        for (let a = 0; a < attrNames.length; a++) {
          const name = attrNames[a];
          const src = geo.attributes[name].array;
          const { arr: dst, itemSize } = dstAttrs[name];
          const dstStart = vOff * itemSize;

          if (name === 'position' && itemSize === 3) {
            for (let v = 0; v < vCount; v++) {
              const s = v * 3;
              const d = dstStart + s;
              const x = src[s], y = src[s + 1], z = src[s + 2];
              dst[d] = e[0] * x + e[4] * y + e[8] * z + e[12];
              dst[d + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
              dst[d + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
            }
          } else if (name === 'normal' && itemSize === 3) {
            for (let v = 0; v < vCount; v++) {
              const s = v * 3;
              const d = dstStart + s;
              const x = src[s], y = src[s + 1], z = src[s + 2];
              if (ne) {
                _tmpVec.set(
                  ne[0] * x + ne[3] * y + ne[6] * z,
                  ne[1] * x + ne[4] * y + ne[7] * z,
                  ne[2] * x + ne[5] * y + ne[8] * z
                );
              } else {
                _tmpVec.set(
                  e[0] * x + e[4] * y + e[8] * z,
                  e[1] * x + e[5] * y + e[9] * z,
                  e[2] * x + e[6] * y + e[10] * z
                );
              }
              const len = Math.hypot(_tmpVec.x, _tmpVec.y, _tmpVec.z) || 1;
              dst[d] = _tmpVec.x / len;
              dst[d + 1] = _tmpVec.y / len;
              dst[d + 2] = _tmpVec.z / len;
            }
          } else {
            dst.set(src, dstStart);
          }
        }

        const idxArr = geo.index?.array;
        const triIndices = tris * 3;
        if (idxArr) {
          for (let k = 0; k < triIndices; k++) dstIndex[iOff + k] = idxArr[k] + vOff;
        } else {
          for (let k = 0; k < triIndices; k++) dstIndex[iOff + k] = k + vOff;
        }

        vOff += vCount;
        iOff += triIndices;
      }

      for (let a = 0; a < attrNames.length; a++) {
        const name = attrNames[a];
        mergedGeo.setAttribute(name, dstAttrs[name].arr, dstAttrs[name].itemSize);
      }
      mergedGeo.setIndex(dstIndex);
      mergedGeo.computeBoundingBox();
      mergedGeo.computeBoundingSphere();

      const batched = new Mesh(mergedGeo, first.material);
      batched.name = `${first.name || 'Batch'} (Lote ×${group.length})`;
      batched.castShadow = Boolean(first.castShadow);
      batched.receiveShadow = Boolean(first.receiveShadow);
      batched.pickable = first.pickable !== false;
      batched.renderOrder = first.renderOrder || 0;
      batched.visible = first.visible !== false;
      batched.frustumCulled = true;
      batched.userData = {
        ...(first.userData || {}),
        staticBatched: true,
        batchedSourceCount: group.length,
      };

      const insertIdx = parent.children.indexOf(first);
      for (let i = 0; i < group.length; i++) {
        const m = group[i].mesh;
        parent.remove(m);
        const refs = (geoRefCount.get(m.geometry) || 1) - 1;
        geoRefCount.set(m.geometry, refs);
        if (refs <= 0) {
          try {
            m.geometry.dispose?.();
            disposedGeometries++;
          } catch (_) {}
        }
      }
      parent.add(batched);
      const curIdx = parent.children.indexOf(batched);
      if (insertIdx >= 0 && curIdx >= 0 && curIdx !== insertIdx) {
        parent.children.splice(curIdx, 1);
        parent.children.splice(Math.min(insertIdx, parent.children.length), 0, batched);
      }

      batchedGroups++;
      mergedMeshes += group.length;
    }
  }

  return { batchedGroups, mergedMeshes, disposedGeometries };
}
