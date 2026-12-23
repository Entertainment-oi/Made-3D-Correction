import { Geometry } from '../geometry/Geometry.js';
import { Object3D } from '../core/Object3D.js';
import { Mesh } from '../objects/Mesh.js';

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

  const axis = options.axis === 'xy' || options.axis === 'yz' ? options.axis : 'xz';
  const aIdx = axis === 'yz' ? 1 : 0;
  const bIdx = axis === 'xy' ? 1 : 2;
  const namePrefix = options.namePrefix ? String(options.namePrefix) : 'Chunk';
  const minTrianglesPerChunk = Math.max(1, (options.minTrianglesPerChunk | 0) || 1);

  const bb = typeof geometry.getBoundingBox === 'function' ? geometry.getBoundingBox() : geometry.boundingBox;
  const minA = aIdx === 0 ? bb.min.x : bb.min.y;
  const maxA = aIdx === 0 ? bb.max.x : bb.max.y;
  const minB = bIdx === 1 ? bb.min.y : bb.min.z;
  const maxB = bIdx === 1 ? bb.max.y : bb.max.z;
  const spanA = Math.max(1e-4, maxA - minA);
  const spanB = Math.max(1e-4, maxB - minB);

  let cellsA = Math.max(0, options.cellsX | 0);
  let cellsB = Math.max(0, (axis === 'xy' ? options.cellsY : options.cellsZ) | 0);
  const chunkSize = Number(options.chunkSize) || 0;
  const maxCellsPerAxis = Math.max(1, (options.maxCellsPerAxis | 0) || 16);

  if (cellsA <= 0) {
    cellsA = chunkSize > 0 ? Math.max(1, Math.min(maxCellsPerAxis, Math.ceil(spanA / chunkSize))) : 4;
  }
  if (cellsB <= 0) {
    cellsB = chunkSize > 0 ? Math.max(1, Math.min(maxCellsPerAxis, Math.ceil(spanB / chunkSize))) : 4;
  }

  // If the requested grid resolves to a single cell, return the geometry as a single chunk.
  if (cellsA === 1 && cellsB === 1) {
    if (typeof geometry.computeBoundingBox === 'function') geometry.computeBoundingBox();
    if (typeof geometry.computeBoundingSphere === 'function') geometry.computeBoundingSphere();
    return {
      chunks: [{
        geometry,
        key: '0:0',
        cellX: 0,
        cellZ: 0,
        bounds: geometry.boundingBox,
        triangleCount: triCount,
        vertexCount: vCount,
        name: `${namePrefix} [0,0]`,
      }],
      grid: { cellsX: 1, cellsZ: 1, minA, minB, spanA, spanB, sizeA: spanA, sizeB: spanB, axis },
      totalTriangles: triCount,
      chunkCount: 1,
    };
  }

  const invSizeA = cellsA / spanA;
  const invSizeB = cellsB / spanB;
  const cellCount = cellsA * cellsB;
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

    const cid = cz * cellsA + cx;
    triCell[t] = cid;
    cellTriCounts[cid]++;
  }

  // Merge tiny outlier cells into the nearest populated cell when minTrianglesPerChunk > 1
  if (minTrianglesPerChunk > 1) {
    const cellRemap = new Int32Array(cellCount);
    for (let c = 0; c < cellCount; c++) cellRemap[c] = c;
    for (let c = 0; c < cellCount; c++) {
      if (cellTriCounts[c] <= 0 || cellTriCounts[c] >= minTrianglesPerChunk) continue;
      const cx = c % cellsA;
      const cz = (c / cellsA) | 0;
      let best = c;
      let bestDist = Infinity;
      for (let o = 0; o < cellCount; o++) {
        if (o === c || cellTriCounts[o] < minTrianglesPerChunk) continue;
        const ox = o % cellsA;
        const oz = (o / cellsA) | 0;
        const d = (ox - cx) * (ox - cx) + (oz - cz) * (oz - cz);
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

    const cellX = cid % cellsA;
    const cellZ = (cid / cellsA) | 0;
    chunks.push({
      geometry: chunkGeo,
      key: `${cellX}:${cellZ}`,
      cellX,
      cellZ,
      bounds: chunkGeo.boundingBox,
      triangleCount: cTriCount,
      vertexCount: localVertCount,
      name: `${namePrefix} [${cellX},${cellZ}]`,
    });
  }

  return {
    chunks,
    grid: {
      cellsX: cellsA,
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
    mesh.userData = {
      ...(mesh.userData || {}),
      isSpatialChunk: true,
      useAabbCulling: true,
      chunkKey: c.key,
      chunkCell: [c.cellX, c.cellZ],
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
    cellsZ: options.cellsZ,
    axis: options.axis,
    minTrianglesPerChunk: options.minTrianglesPerChunk,
    maxCellsPerAxis: options.maxCellsPerAxis,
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
