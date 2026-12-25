import { Geometry } from '../geometry/Geometry.js';
import { Object3D } from '../core/Object3D.js';
import { Mesh } from '../objects/Mesh.js';
import { computeTerrainSubsurfaceOccluder } from './occlusionCuller.js';

/**
 * Tests a local axis-aligned bounding box transformed by a 4x4 column-major matrix
 * against a Frustum using Arvo's tight world-AABB projection. Zero allocations.
 */
export function isTransformedBoxInFrustum(frustum, bb, matElements, padScale = 1) {
  if (!frustum || !bb || !matElements) return true;
  const min = bb.min;
  const max = bb.max;
  const cx = (min.x + max.x) * 0.5;
  const cy = (min.y + max.y) * 0.5;
  const cz = (min.z + max.z) * 0.5;
  const ex = Math.max(0, (max.x - min.x) * 0.5) * padScale;
  const ey = Math.max(0, (max.y - min.y) * 0.5) * padScale;
  const ez = Math.max(0, (max.z - min.z) * 0.5) * padScale;

  const e = matElements;
  const wcx = e[0] * cx + e[4] * cy + e[8] * cz + e[12];
  const wcy = e[1] * cx + e[5] * cy + e[9] * cz + e[13];
  const wcz = e[2] * cx + e[6] * cy + e[10] * cz + e[14];

  const wex = Math.abs(e[0]) * ex + Math.abs(e[4]) * ey + Math.abs(e[8]) * ez;
  const wey = Math.abs(e[1]) * ex + Math.abs(e[5]) * ey + Math.abs(e[9]) * ez;
  const wez = Math.abs(e[2]) * ex + Math.abs(e[6]) * ey + Math.abs(e[10]) * ez;

  return frustum.intersectsBox(
    wcx - wex, wcy - wey, wcz - wez,
    wcx + wex, wcy + wey, wcz + wez
  );
}

/**
 * Splits a Geometry into spatial grid chunks based on triangle centroids so that
 * only visible regions are submitted to the GPU (main pass, shadows, and reflections).
 *
 * Preserves all vertex attributes (position, normal, color, uv, etc.), compacts
 * vertex buffers per chunk with zero wasted vertices, and uses Uint16Array indices
 * whenever a chunk fits within 65,535 vertices to cut mobile memory & bandwidth.
 */
export function splitGeometryIntoChunks(geometry, options = {}) {
  const posAttr = geometry?.attributes?.position;
  if (!posAttr || !posAttr.array) {
    return { chunks: [], grid: null, totalTriangles: 0, chunkCount: 0 };
  }

  const p = posAttr.array;
  const vCount = posAttr.count || ((p.length / 3) | 0);
  const idx = geometry.index?.array || null;
  const triCount = idx ? ((idx.length / 3) | 0) : ((vCount / 3) | 0);
  if (triCount <= 0) {
    return { chunks: [], grid: null, totalTriangles: 0, chunkCount: 0 };
  }

  const is3D = options.axis === 'xyz';
  const axis = is3D ? 'xyz' : (options.axis === 'xy' || options.axis === 'yz' ? options.axis : 'xz');
  const aIdx = axis === 'yz' ? 1 : 0;
  const bIdx = axis === 'xy' ? 1 : 2;
  const namePrefix = options.namePrefix ? String(options.namePrefix) : 'Chunk';
  const minTrianglesPerChunk = Math.max(1, (options.minTrianglesPerChunk | 0) || 1);

  const bb = typeof geometry.getBoundingBox === 'function' ? geometry.getBoundingBox() : geometry.boundingBox;
  const minX = bb.min.x;
  const maxX = bb.max.x;
  const minY = bb.min.y;
  const maxY = bb.max.y;
  const minZ = bb.min.z;
  const maxZ = bb.max.z;
  const spanX = Math.max(1e-4, maxX - minX);
  const spanY = Math.max(1e-4, maxY - minY);
  const spanZ = Math.max(1e-4, maxZ - minZ);

  const minA = is3D ? minX : (aIdx === 0 ? minX : minY);
  const maxA = is3D ? maxX : (aIdx === 0 ? maxX : maxY);
  const minB = is3D ? minZ : (bIdx === 1 ? minY : minZ);
  const maxB = is3D ? maxZ : (bIdx === 1 ? maxY : maxZ);
  const spanA = Math.max(1e-4, maxA - minA);
  const spanB = Math.max(1e-4, maxB - minB);

  let cellsA = Math.max(0, options.cellsX | 0);
  let cellsB = Math.max(0, (axis === 'xy' ? options.cellsY : options.cellsZ) | 0);
  let cellsY = is3D ? Math.max(0, options.cellsY | 0) : 1;
  const chunkSize = Number(options.chunkSize) || 0;
  const maxCellsPerAxis = Math.max(1, (options.maxCellsPerAxis | 0) || (is3D ? 8 : 16));

  if (cellsA <= 0) {
    cellsA = chunkSize > 0 ? Math.max(1, Math.min(maxCellsPerAxis, Math.ceil(spanA / chunkSize))) : (is3D ? 2 : 4);
  }
  if (cellsB <= 0) {
    cellsB = chunkSize > 0 ? Math.max(1, Math.min(maxCellsPerAxis, Math.ceil(spanB / chunkSize))) : (is3D ? 2 : 4);
  }
  if (is3D && cellsY <= 0) {
    cellsY = chunkSize > 0 ? Math.max(1, Math.min(maxCellsPerAxis, Math.ceil(spanY / chunkSize))) : 2;
  }

  // If the requested grid resolves to a single cell, return the geometry as a single chunk.
  if (cellsA === 1 && cellsB === 1 && cellsY === 1) {
    if (typeof geometry.computeBoundingBox === 'function') geometry.computeBoundingBox();
    if (typeof geometry.computeBoundingSphere === 'function') geometry.computeBoundingSphere();
    return {
      chunks: [{
        geometry,
        key: is3D ? '0:0:0' : '0:0',
        cellX: 0,
        cellY: 0,
        cellZ: 0,
        bounds: geometry.boundingBox,
        triangleCount: triCount,
        vertexCount: vCount,
        name: is3D ? `${namePrefix} [0,0,0]` : `${namePrefix} [0,0]`,
      }],
      grid: {
        cellsX: 1,
        cellsY: 1,
        cellsZ: 1,
        minA,
        minB,
        spanA,
        spanB,
        sizeA: spanA,
        sizeB: spanB,
        axis,
      },
      totalTriangles: triCount,
      chunkCount: 1,
    };
  }

  const invSizeA = cellsA / spanA;
  const invSizeB = cellsB / spanB;
  const invSizeY = is3D ? cellsY / spanY : 0;
  const sliceStride = cellsA * cellsB;
  const cellCount = sliceStride * cellsY;
  const triCell = new Int32Array(triCount);
  const cellTriCounts = new Int32Array(cellCount);

  for (let t = 0; t < triCount; t++) {
    const t3 = t * 3;
    const i0 = (idx ? idx[t3] : t3) * 3;
    const i1 = (idx ? idx[t3 + 1] : t3 + 1) * 3;
    const i2 = (idx ? idx[t3 + 2] : t3 + 2) * 3;

    const ca = (p[i0 + aIdx] + p[i1 + aIdx] + p[i2 + aIdx]) * (1 / 3);
    const cb = (p[i0 + bIdx] + p[i1 + bIdx] + p[i2 + bIdx]) * (1 / 3);

    let cx = ((ca - minA) * invSizeA) | 0;
    let cz = ((cb - minB) * invSizeB) | 0;
    if (cx < 0) cx = 0;
    else if (cx >= cellsA) cx = cellsA - 1;
    if (cz < 0) cz = 0;
    else if (cz >= cellsB) cz = cellsB - 1;

    let cy = 0;
    if (is3D) {
      const cyVal = (p[i0 + 1] + p[i1 + 1] + p[i2 + 1]) * (1 / 3);
      cy = ((cyVal - minY) * invSizeY) | 0;
      if (cy < 0) cy = 0;
      else if (cy >= cellsY) cy = cellsY - 1;
    }

    const cid = cy * sliceStride + cz * cellsA + cx;
    triCell[t] = cid;
    cellTriCounts[cid]++;
  }

  // Merge tiny outlier cells into the nearest populated cell when minTrianglesPerChunk > 1
  if (minTrianglesPerChunk > 1) {
    const cellRemap = new Int32Array(cellCount);
    for (let c = 0; c < cellCount; c++) cellRemap[c] = c;
    for (let c = 0; c < cellCount; c++) {
      if (cellTriCounts[c] <= 0 || cellTriCounts[c] >= minTrianglesPerChunk) continue;
      const cy = is3D ? ((c / sliceStride) | 0) : 0;
      const cre = c - cy * sliceStride;
      const cx = cre % cellsA;
      const cz = (cre / cellsA) | 0;
      let best = c;
      let bestDist = Infinity;
      for (let o = 0; o < cellCount; o++) {
        if (o === c || cellTriCounts[o] < minTrianglesPerChunk) continue;
        const oy = is3D ? ((o / sliceStride) | 0) : 0;
        const ore = o - oy * sliceStride;
        const ox = ore % cellsA;
        const oz = (ore / cellsA) | 0;
        const d = (ox - cx) * (ox - cx) + (oy - cy) * (oy - cy) + (oz - cz) * (oz - cz);
        if (d < bestDist) {
          bestDist = d;
          best = o;
        }
      }
      if (best !== c) {
        cellRemap[c] = best;
        cellTriCounts[best] += cellTriCounts[c];
        cellTriCounts[c] = 0;
      }
    }
    for (let t = 0; t < triCount; t++) {
      triCell[t] = cellRemap[triCell[t]];
    }
  }

  // Group triangle indices per non-empty cell using flat CSR layout (zero per-cell JS push overhead)
  const cellOffsets = new Int32Array(cellCount + 1);
  for (let c = 0; c < cellCount; c++) {
    cellOffsets[c + 1] = cellOffsets[c] + cellTriCounts[c];
  }
  const writeCursor = new Int32Array(cellOffsets.subarray(0, cellCount));
  const sortedTris = new Int32Array(triCount);
  for (let t = 0; t < triCount; t++) {
    const cid = triCell[t];
    sortedTris[writeCursor[cid]++] = t;
  }

  // Collect attribute descriptors once
  const attrNames = Object.keys(geometry.attributes);
  const attrDescs = attrNames
    .map((name) => {
      const attr = geometry.attributes[name];
      if (!attr || !attr.array || !attr.itemSize) return null;
      return { name, src: attr.array, itemSize: attr.itemSize, Ctor: attr.array.constructor };
    })
    .filter(Boolean);

  // Reusable remap buffer (stamp-based so we never clear the full array per chunk!)
  const remap = new Int32Array(vCount);
  const remapStamp = new Int32Array(vCount);
  let stamp = 0;
  const chunks = [];

  for (let cid = 0; cid < cellCount; cid++) {
    const cTriCount = cellTriCounts[cid];
    if (cTriCount <= 0) continue;

    stamp++;
    const start = cellOffsets[cid];
    const end = start + cTriCount;
    const localVerts = [];

    // First pass: assign compact local vertex indices
    const tmpIdx = new Uint32Array(cTriCount * 3);
    let oi = 0;
    for (let k = start; k < end; k++) {
      const t3 = sortedTris[k] * 3;
      for (let corner = 0; corner < 3; corner++) {
        const srcVi = idx ? idx[t3 + corner] : (t3 + corner);
        let dstVi;
        if (remapStamp[srcVi] === stamp) {
          dstVi = remap[srcVi];
        } else {
          dstVi = localVerts.length;
          remapStamp[srcVi] = stamp;
          remap[srcVi] = dstVi;
          localVerts.push(srcVi);
        }
        tmpIdx[oi++] = dstVi;
      }
    }

    const localVertCount = localVerts.length;
    const chunkGeo = new Geometry();
    for (let a = 0; a < attrDescs.length; a++) {
      const desc = attrDescs[a];
      const itemSize = desc.itemSize;
      const src = desc.src;
      const dst = new desc.Ctor(localVertCount * itemSize);
      if (itemSize === 3) {
        for (let lv = 0; lv < localVertCount; lv++) {
          const s = localVerts[lv] * 3;
          const d = lv * 3;
          dst[d] = src[s];
          dst[d + 1] = src[s + 1];
          dst[d + 2] = src[s + 2];
        }
      } else if (itemSize === 2) {
        for (let lv = 0; lv < localVertCount; lv++) {
          const s = localVerts[lv] * 2;
          const d = lv * 2;
          dst[d] = src[s];
          dst[d + 1] = src[s + 1];
        }
      } else {
        for (let lv = 0; lv < localVertCount; lv++) {
          const s = localVerts[lv] * itemSize;
          const d = lv * itemSize;
          for (let j = 0; j < itemSize; j++) dst[d + j] = src[s + j];
        }
      }
      chunkGeo.setAttribute(desc.name, dst, itemSize);
    }

    // Use Uint16Array whenever possible to halve index memory & boost mobile vertex fetch
    const indexArr = localVertCount <= 65535 ? new Uint16Array(tmpIdx) : tmpIdx;
    chunkGeo.setIndex(indexArr);
    chunkGeo.computeBoundingBox();
    chunkGeo.computeBoundingSphere();

    const cellY = is3D ? ((cid / sliceStride) | 0) : 0;
    const rem = cid - cellY * sliceStride;
    const cellX = rem % cellsA;
    const cellZ = (rem / cellsA) | 0;
    chunks.push({
      geometry: chunkGeo,
      key: is3D ? `${cellX}:${cellY}:${cellZ}` : `${cellX}:${cellZ}`,
      cellX,
      cellY,
      cellZ,
      bounds: chunkGeo.boundingBox,
      triangleCount: cTriCount,
      vertexCount: localVertCount,
      name: is3D ? `${namePrefix} [${cellX},${cellY},${cellZ}]` : `${namePrefix} [${cellX},${cellZ}]`,
    });
  }

  return {
    chunks,
    grid: {
      cellsX: cellsA,
      cellsY,
      cellsZ: cellsB,
      minA,
      minB,
      spanA,
      spanB,
      sizeA: spanA / cellsA,
      sizeB: spanB / cellsB,
      axis,
    },
    totalTriangles: triCount,
    chunkCount: chunks.length,
  };
}

/**
 * Splits a geometry into spatial chunks and wraps them in a single Object3D group
 * sharing one material. Every child Mesh has tight AABB + sphere bounds and
 * frustum culling enabled across main, shadow, and reflection passes.
 */
export function createChunkedMeshGroup(geometry, material, options = {}) {
  const name = options.name || 'Chunked Mesh';
  const result = splitGeometryIntoChunks(geometry, {
    chunkSize: options.chunkSize,
    cellsX: options.cellsX,
    cellsY: options.cellsY,
    cellsZ: options.cellsZ,
    axis: options.axis,
    minTrianglesPerChunk: options.minTrianglesPerChunk,
    maxCellsPerAxis: options.maxCellsPerAxis,
    namePrefix: name,
  });

  const group = new Object3D();
  group.name = name;
  if (options.isFolder) {
    group.isFolder = true;
    group.selectChildrenAsGroup = false;
  }

  const castShadow = Boolean(options.castShadow);
  const receiveShadow = Boolean(options.receiveShadow);
  const pickable = options.pickable !== undefined ? Boolean(options.pickable) : true;
  const renderOrder = Number(options.renderOrder) || 0;
  const tagTerrainOccluders = Boolean(options.tagTerrainOccluders);
  const chunkGeos = [];
  const chunkMeshes = [];

  for (let i = 0; i < result.chunks.length; i++) {
    const c = result.chunks[i];
    const mesh = new Mesh(c.geometry, material);
    mesh.name = c.name;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    mesh.frustumCulled = true;
    mesh.pickable = pickable;
    mesh.renderOrder = renderOrder;
    const occluderBox = tagTerrainOccluders ? computeTerrainSubsurfaceOccluder(c.geometry, 0.12) : null;
    mesh.userData = {
      ...(mesh.userData || {}),
      isSpatialChunk: true,
      useAabbCulling: true,
      chunkKey: c.key,
      chunkCell: options.axis === 'xyz' ? [c.cellX, c.cellY, c.cellZ] : [c.cellX, c.cellZ],
      ...(occluderBox ? { occluderBox } : {}),
    };
    group.add(mesh);
    chunkGeos.push(c.geometry);
    chunkMeshes.push(mesh);
  }

  group.userData = {
    ...(group.userData || {}),
    isSpatialChunkGroup: true,
    spatialChunks: {
      chunkCount: result.chunkCount,
      totalTriangles: result.totalTriangles,
      grid: result.grid,
    },
  };

  const dispose = () => {
    for (let i = 0; i < chunkGeos.length; i++) {
      try { chunkGeos[i]?.dispose?.(); } catch (_) {}
    }
    chunkGeos.length = 0;
    chunkMeshes.length = 0;
  };

  return { group, chunks: chunkMeshes, geometries: chunkGeos, stats: result, dispose };
}

/**
 * Replaces a single large Mesh with a chunked Object3D group preserving transform & flags.
 */
export function chunkMesh(mesh, options = {}) {
  if (!mesh || !mesh.geometry || !mesh.material) return null;
  const built = createChunkedMeshGroup(mesh.geometry, mesh.material, {
    name: options.name || mesh.name || 'Chunked Mesh',
    chunkSize: options.chunkSize,
    cellsX: options.cellsX,
    cellsY: options.cellsY,
    cellsZ: options.cellsZ,
    axis: options.axis,
    minTrianglesPerChunk: options.minTrianglesPerChunk,
    maxCellsPerAxis: options.maxCellsPerAxis,
    tagTerrainOccluders: options.tagTerrainOccluders,
    castShadow: options.castShadow !== undefined ? options.castShadow : mesh.castShadow,
    receiveShadow: options.receiveShadow !== undefined ? options.receiveShadow : mesh.receiveShadow,
    pickable: options.pickable !== undefined ? options.pickable : mesh.pickable,
    renderOrder: options.renderOrder !== undefined ? options.renderOrder : mesh.renderOrder,
    isFolder: options.isFolder,
  });
  built.group.position.copy(mesh.position);
  built.group.quaternion.copy(mesh.quaternion);
  built.group.scale.copy(mesh.scale);
  built.group.visible = mesh.visible;
  return built;
}

/**
 * Frees GPU geometries owned by internal render chunks attached to a Mesh.
 */
export function disposeInternalChunks(mesh) {
  const meta = mesh && mesh._internalChunks;
  if (!meta) return false;
  const geos = meta.geometries;
  if (Array.isArray(geos)) {
    for (let i = 0; i < geos.length; i++) {
      try { geos[i]?.dispose?.(); } catch (_) {}
    }
  }
  try {
    Object.defineProperty(mesh, '_internalChunks', {
      value: null,
      writable: true,
      configurable: true,
      enumerable: false,
    });
  } catch (_) {
    mesh._internalChunks = null;
  }
  return true;
}

/**
 * Splits a Mesh's geometry into spatial chunks strictly for internal rendering
 * (stored on a non-enumerable `_internalChunks` property).
 * The Mesh itself stays unified and untouched in the scene graph, outliner,
 * picker, transform gizmo, and serializer/exporter.
 * All chunk proxies share `mesh.matrixWorld` by reference so moving, rotating,
 * or scaling the Mesh automatically moves every chunk together with zero drift.
 * If `mesh.geometry` is later replaced or mutated (bumping `geometry.version`),
 * the renderer ignores stale internal chunks and draws the live geometry cleanly.
 */
export function attachInternalChunks(mesh, options = {}) {
  if (!mesh || !mesh.geometry || !mesh.material) return null;
  const geo = mesh.geometry;
  const result = splitGeometryIntoChunks(geo, {
    chunkSize: options.chunkSize,
    cellsX: options.cellsX,
    cellsY: options.cellsY,
    cellsZ: options.cellsZ,
    axis: options.axis,
    minTrianglesPerChunk: options.minTrianglesPerChunk,
    maxCellsPerAxis: options.maxCellsPerAxis,
    namePrefix: options.name || mesh.name || 'Chunk',
  });
  if (!result.chunks || result.chunks.length < 2) {
    for (let i = 0; i < (result.chunks?.length || 0); i++) {
      if (result.chunks[i].geometry !== geo) {
        try { result.chunks[i].geometry?.dispose?.(); } catch (_) {}
      }
    }
    return null;
  }

  disposeInternalChunks(mesh);

  const tagTerrainOccluders = Boolean(options.tagTerrainOccluders);
  const chunkGeos = [];
  const chunkMeshes = [];
  for (let i = 0; i < result.chunks.length; i++) {
    const c = result.chunks[i];
    const proxy = new Mesh(c.geometry, mesh.material);
    proxy.name = mesh.name || c.name;
    // Share object identity for consistent solid/random shading color
    proxy.uuid = mesh.uuid;
    proxy.id = mesh.id;
    // Share world matrix by reference so transforms move all chunks in lockstep
    proxy.matrixWorld = mesh.matrixWorld;
    proxy.castShadow = Boolean(mesh.castShadow);
    proxy.receiveShadow = mesh.receiveShadow !== false;
    proxy.frustumCulled = true;
    proxy.pickable = false;
    proxy.renderOrder = Number(mesh.renderOrder) || 0;
    const occluderBox = tagTerrainOccluders ? computeTerrainSubsurfaceOccluder(c.geometry, 0.12) : null;
    proxy.userData = {
      ...(mesh.userData || {}),
      isSpatialChunk: true,
      isInternalChunk: true,
      useAabbCulling: true,
      chunkKey: c.key,
      chunkCell: options.axis === 'xyz' ? [c.cellX, c.cellY, c.cellZ] : [c.cellX, c.cellZ],
      ...(occluderBox ? { occluderBox } : {}),
    };
    chunkGeos.push(c.geometry);
    chunkMeshes.push(proxy);
  }

  const meta = {
    sourceGeometry: geo,
    sourceVersion: geo.version,
    chunks: chunkMeshes,
    geometries: chunkGeos,
    stats: result,
    axis: options.axis || 'xz',
  };

  Object.defineProperty(mesh, '_internalChunks', {
    value: meta,
    writable: true,
    configurable: true,
    enumerable: false,
  });

  // Automatically free internal chunk GPU buffers when the source geometry is disposed
  if (typeof geo.once === 'function') {
    geo.once('dispose', () => {
      if (mesh._internalChunks === meta) {
        disposeInternalChunks(mesh);
      }
    });
  } else if (typeof geo.on === 'function' && !geo._chunkDisposeHooked) {
    geo._chunkDisposeHooked = true;
    geo.on('dispose', () => {
      if (mesh._internalChunks && mesh._internalChunks.sourceGeometry === geo) {
        disposeInternalChunks(mesh);
      }
    });
  }

  return meta;
}

/**
 * Automatically splits large static opaque meshes inside a scene subtree into
 * balanced spatial chunks (2D XZ for terrain-like maps, 3D XYZ for tall/multi-story
 * models) so off-screen parts are frustum-culled without exploding draw calls.
 *
 * Defaults to `internal: true`, attaching chunk proxies strictly inside the
 * renderer so the original unified Mesh remains intact in the hierarchy,
 * outliner, picker, transform gizmo, and saved/exported files.
 */
export function autoChunkScene(root, options = {}) {
  if (!root || typeof root.traverse !== 'function') {
    return { chunkedMeshes: 0, totalChunks: 0, disposedGeometries: 0, internalOnly: true };
  }

  const minTriangles = Math.max(4000, (options.minTriangles | 0) || 24_000);
  const maxChunksPerMesh = Math.max(2, Math.min(64, (options.maxChunksPerMesh | 0) || 16));
  const minTrianglesPerChunk = Math.max(500, (options.minTrianglesPerChunk | 0) || 2500);
  const tagTerrainOccluders = options.tagTerrainOccluders !== undefined ? Boolean(options.tagTerrainOccluders) : true;
  const internalOnly = options.internal !== undefined ? Boolean(options.internal) : true;

  // Count geometry reuse so we only dispose replaced geometries when unshared (legacy group mode)
  const geoRefCount = new Map();
  const candidates = [];
  root.traverse((node) => {
    if (!node || !node.isMesh || !node.geometry) return;
    geoRefCount.set(node.geometry, (geoRefCount.get(node.geometry) || 0) + 1);
    if (!node.parent || node.userData?.isSpatialChunk || node.parent?.userData?.isSpatialChunkGroup) return;
    if (node._internalChunks && node._internalChunks.sourceGeometry === node.geometry && node._internalChunks.sourceVersion === node.geometry.version) return;
    if (node.userData?.noAutoChunk || node.skeleton || node.isSkinnedMesh || node.isInstancedMesh) return;
    const morphs = node.geometry.morphAttributes;
    if (morphs && Object.values(morphs).some((arr) => Array.isArray(arr) && arr.length > 0)) return;
    const mat = node.material;
    if (!mat || mat.transparent || mat.wireframe || mat.frustumCulled === false) return;
    if (Array.isArray(mat)) return;

    const pos = node.geometry.attributes?.position;
    if (!pos || !pos.array) return;
    const idx = node.geometry.index?.array;
    const tris = idx ? ((idx.length / 3) | 0) : (((pos.count || (pos.array.length / 3)) / 3) | 0);
    if (tris < minTriangles) return;
    candidates.push({ mesh: node, tris });
  });

  let chunkedMeshes = 0;
  let totalChunks = 0;
  let disposedGeometries = 0;

  for (let i = 0; i < candidates.length; i++) {
    const { mesh, tris } = candidates[i];
    const parent = mesh.parent;
    if (!parent) continue;
    const geo = mesh.geometry;
    const bb = typeof geo.getBoundingBox === 'function' ? geo.getBoundingBox() : geo.boundingBox;
    if (!bb || !bb.min || !bb.max) continue;

    const sx = Math.max(1e-4, bb.max.x - bb.min.x);
    const sy = Math.max(1e-4, bb.max.y - bb.min.y);
    const sz = Math.max(1e-4, bb.max.z - bb.min.z);
    const horizMax = Math.max(sx, sz);

    // Choose 2D XZ for flat/terrain-like maps, 3D XYZ for tall/volumetric models
    const isFlatTerrain = sy < horizMax * 0.45;
    const targetChunks = Math.max(2, Math.min(maxChunksPerMesh, Math.floor(tris / minTrianglesPerChunk)));

    let axis = isFlatTerrain ? 'xz' : 'xyz';
    let cellsX = 1;
    let cellsY = 1;
    let cellsZ = 1;
    if (isFlatTerrain) {
      const side = Math.max(2, Math.round(Math.sqrt(targetChunks)));
      const aspect = sx / sz;
      if (aspect > 1.8) {
        cellsX = Math.min(6, Math.max(2, Math.round(Math.sqrt(targetChunks * aspect))));
        cellsZ = Math.max(1, Math.round(targetChunks / cellsX));
      } else if (aspect < 0.55) {
        cellsZ = Math.min(6, Math.max(2, Math.round(Math.sqrt(targetChunks / aspect))));
        cellsX = Math.max(1, Math.round(targetChunks / cellsZ));
      } else {
        cellsX = Math.min(4, side);
        cellsZ = Math.min(4, side);
      }
    } else {
      const c = Math.max(2, Math.min(3, Math.round(Math.cbrt(targetChunks))));
      cellsX = sx >= horizMax * 0.35 ? c : 1;
      cellsY = sy >= horizMax * 0.35 ? c : 1;
      cellsZ = sz >= horizMax * 0.35 ? c : 1;
      if (cellsX * cellsY * cellsZ < 2) {
        axis = 'xz';
        cellsX = 2;
        cellsY = 1;
        cellsZ = 2;
      }
    }

    if (internalOnly) {
      const meta = attachInternalChunks(mesh, {
        name: mesh.name || 'Mapa (Chunks)',
        axis,
        cellsX,
        cellsY,
        cellsZ,
        minTrianglesPerChunk,
        tagTerrainOccluders: tagTerrainOccluders && isFlatTerrain,
      });
      if (!meta || meta.chunks.length < 2) continue;
      chunkedMeshes++;
      totalChunks += meta.chunks.length;
      continue;
    }

    const built = chunkMesh(mesh, {
      name: mesh.name || 'Mapa (Chunks)',
      axis,
      cellsX,
      cellsY,
      cellsZ,
      minTrianglesPerChunk,
      tagTerrainOccluders: tagTerrainOccluders && isFlatTerrain,
    });
    if (!built || built.chunks.length < 2) {
      built?.dispose?.();
      continue;
    }

    // Preserve child ordering and any custom userData flags (excluding source-only flags)
    built.group.userData = {
      ...(mesh.userData || {}),
      ...(built.group.userData || {}),
      autoChunked: true,
    };

    const childIdx = parent.children.indexOf(mesh);
    if (childIdx >= 0) {
      parent.remove(mesh);
      parent.add(built.group);
      // Put back at roughly the same slot
      const addedIdx = parent.children.indexOf(built.group);
      if (addedIdx >= 0 && addedIdx !== childIdx) {
        parent.children.splice(addedIdx, 1);
        parent.children.splice(Math.min(childIdx, parent.children.length), 0, built.group);
      }
    }

    // Only dispose the original monolithic buffer if nothing else references it
    const refs = (geoRefCount.get(geo) || 1) - 1;
    geoRefCount.set(geo, refs);
    if (refs <= 0) {
      try {
        geo.dispose?.();
        disposedGeometries++;
      } catch (_) {}
    }

    chunkedMeshes++;
    totalChunks += built.chunks.length;
  }

  return { chunkedMeshes, totalChunks, disposedGeometries, internalOnly };
}

