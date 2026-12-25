/**
 * Non-destructive GPU-direct vertex & index buffer packing for WebGL2.
 *
 * Encodes eligible static mesh attributes into compact integer formats decoded
 * directly by GPU hardware (SNORM/UNORM normalized vertexAttribPointer) or in a
 * single fused multiply-add (FMA) inside the vertex shader for positions:
 *
 *   - position: Float32x3 (12 B) -> Uint16x3 UNORM (6 B, -50%) + 1 FMA decode
 *   - normal:   Float32x3 (12 B) -> Int16x3 SNORM  (6 B, -50%) or Int8x3 SNORM (3 B, -75%)
 *   - color:    Float32xN (12-16 B) -> Uint8xN UNORM (3-4 B, -75%)
 *   - uv/uv1:   Float32x2 (8 B)  -> Uint16x2 UNORM (4 B, -50%) when inside [0, 1]
 *   - index:    Uint32    (4 B)  -> Uint16         (2 B, -50%) when vertexCount <= 65535
 *
 * Source CPU Geometry arrays are NEVER mutated, preserving full precision for
 * editing, sculpting, raycasting, physics, saving, and exporting.
 */

// WebGL2 numeric constants (kept standalone so module works cleanly in Node tests)
export const GL_BYTE = 0x1400;
export const GL_UNSIGNED_BYTE = 0x1401;
export const GL_SHORT = 0x1402;
export const GL_UNSIGNED_SHORT = 0x1403;
export const GL_UNSIGNED_INT = 0x1405;
export const GL_FLOAT = 0x1406;

const INV_U16 = 65535;
const INV_I16 = 32767;
const INV_I8 = 127;
const INV_U8 = 255;

export function glTypeForTypedArray(arr) {
  if (arr instanceof Int8Array) return GL_BYTE;
  if (arr instanceof Uint8Array || arr instanceof Uint8ClampedArray) return GL_UNSIGNED_BYTE;
  if (arr instanceof Int16Array) return GL_SHORT;
  if (arr instanceof Uint16Array) return GL_UNSIGNED_SHORT;
  if (arr instanceof Uint32Array) return GL_UNSIGNED_INT;
  return GL_FLOAT;
}

export function isGeometryPackable(geo, opts = {}) {
  if (!geo || !geo.attributes || !geo.attributes.position) return false;
  if (geo.userData && geo.userData.noGpuPack) return false;
  // Morph targets read raw positions & deltas relative to aPosition in the vertex shader
  const morphs = geo.morphAttributes;
  if (morphs && Object.values(morphs).some((arr) => Array.isArray(arr) && arr.length > 0)) {
    return false;
  }
  const pos = geo.attributes.position;
  if (!pos || !pos.array || !(pos.array instanceof Float32Array) || pos.itemSize !== 3) {
    return false;
  }
  // Skinning still works with packed positions/normals since m3dPos feeds MODEL_MATRIX,
  // but skip tiny meshes where quantization setup costs more than the saved bytes.
  const minVerts = opts.minVertices !== undefined ? (opts.minVertices | 0) : 256;
  const vCount = pos.count || ((pos.array.length / 3) | 0);
  return vCount >= minVerts;
}

/**
 * Packs Float32x3 positions into Uint16x3 UNORM within [min, max].
 * Vertex shader decodes in 1 FMA instruction:
 *   pos = aPosition * uPosQuantScale + uPosQuantOffset
 * Returns null if any coordinate is non-finite or bounding box is empty.
 */
export function packPositionUint16(src, bb = null) {
  if (!(src instanceof Float32Array) || src.length < 3 || src.length % 3 !== 0) return null;
  let minX, minY, minZ, maxX, maxY, maxZ;
  if (bb && bb.min && bb.max &&
      Number.isFinite(bb.min.x) && Number.isFinite(bb.min.y) && Number.isFinite(bb.min.z) &&
      Number.isFinite(bb.max.x) && Number.isFinite(bb.max.y) && Number.isFinite(bb.max.z)) {
    minX = bb.min.x; minY = bb.min.y; minZ = bb.min.z;
    maxX = bb.max.x; maxY = bb.max.y; maxZ = bb.max.z;
  } else {
    minX = Infinity; minY = Infinity; minZ = Infinity;
    maxX = -Infinity; maxY = -Infinity; maxZ = -Infinity;
    for (let i = 0; i < src.length; i += 3) {
      const x = src[i], y = src[i + 1], z = src[i + 2];
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return null;
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
      if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
    }
  }
  const spanX = maxX - minX;
  const spanY = maxY - minY;
  const spanZ = maxZ - minZ;
  if (!Number.isFinite(spanX) || !Number.isFinite(spanY) || !Number.isFinite(spanZ)) return null;
  if (spanX === 0 && spanY === 0 && spanZ === 0) return null;

  const invX = spanX > 1e-8 ? INV_U16 / spanX : 0;
  const invY = spanY > 1e-8 ? INV_U16 / spanY : 0;
  const invZ = spanZ > 1e-8 ? INV_U16 / spanZ : 0;
  const out = new Uint16Array(src.length);
  for (let i = 0; i < src.length; i += 3) {
    const x = src[i], y = src[i + 1], z = src[i + 2];
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return null;
    let qx = invX > 0 ? Math.round((x - minX) * invX) : 0;
    let qy = invY > 0 ? Math.round((y - minY) * invY) : 0;
    let qz = invZ > 0 ? Math.round((z - minZ) * invZ) : 0;
    if (qx < 0) qx = 0; else if (qx > INV_U16) qx = INV_U16;
    if (qy < 0) qy = 0; else if (qy > INV_U16) qy = INV_U16;
    if (qz < 0) qz = 0; else if (qz > INV_U16) qz = INV_U16;
    out[i] = qx;
    out[i + 1] = qy;
    out[i + 2] = qz;
  }

  return {
    array: out,
    glType: GL_UNSIGNED_SHORT,
    normalized: true,
    scale: new Float32Array([spanX > 1e-8 ? spanX : 0, spanY > 1e-8 ? spanY : 0, spanZ > 1e-8 ? spanZ : 0]),
    offset: new Float32Array([minX, minY, minZ]),
  };
}

/**
 * Packs Float32x3 normals into Int16x3 SNORM (6 B/vert, -50%) or Int8x3 SNORM
 * (3 B/vert, -75% for ultra-low mobile tiers). Decoded in hardware by WebGL2.
 */
export function packNormalSnorm(src, useInt8 = false) {
  if (!(src instanceof Float32Array) || src.length < 3) return null;
  if (useInt8) {
    const out = new Int8Array(src.length);
    for (let i = 0; i < src.length; i++) {
      const v = src[i];
      if (!Number.isFinite(v)) return null;
      let q = Math.round(v * INV_I8);
      if (q < -INV_I8) q = -INV_I8;
      else if (q > INV_I8) q = INV_I8;
      out[i] = q;
    }
    return { array: out, glType: GL_BYTE, normalized: true };
  }
  const out = new Int16Array(src.length);
  for (let i = 0; i < src.length; i++) {
    const v = src[i];
    if (!Number.isFinite(v)) return null;
    let q = Math.round(v * INV_I16);
    if (q < -INV_I16) q = -INV_I16;
    else if (q > INV_I16) q = INV_I16;
    out[i] = q;
  }
  return { array: out, glType: GL_SHORT, normalized: true };
}

/**
 * Packs Float32 vertex colors (RGB or RGBA in [0, 1]) into Uint8 UNORM (-75%).
 * Returns null if any value exceeds [0, 1] (e.g. HDR vertex colors).
 */
export function packColorUint8(src) {
  if (!(src instanceof Float32Array) || src.length < 3) return null;
  const out = new Uint8Array(src.length);
  for (let i = 0; i < src.length; i++) {
    const v = src[i];
    if (!Number.isFinite(v) || v < -0.001 || v > 1.001) return null;
    let q = Math.round(v * INV_U8);
    if (q < 0) q = 0;
    else if (q > INV_U8) q = INV_U8;
    out[i] = q;
  }
  return { array: out, glType: GL_UNSIGNED_BYTE, normalized: true };
}

/**
 * Packs Float32x2 UVs into Uint16x2 UNORM (-50%) when all coordinates fit in [0, 1].
 * Returns null for tiled UVs outside [0, 1] so wrapping/tiling stays exact.
 */
export function packUvUint16(src) {
  if (!(src instanceof Float32Array) || src.length < 2) return null;
  for (let i = 0; i < src.length; i++) {
    const v = src[i];
    if (!Number.isFinite(v) || v < -1e-4 || v > 1.0 + 1e-4) return null;
  }
  const out = new Uint16Array(src.length);
  for (let i = 0; i < src.length; i++) {
    let q = Math.round(src[i] * INV_U16);
    if (q < 0) q = 0;
    else if (q > INV_U16) q = INV_U16;
    out[i] = q;
  }
  return { array: out, glType: GL_UNSIGNED_SHORT, normalized: true };
}

/**
 * Packs a Uint32Array index buffer into Uint16Array (-50%) when all vertices fit in 16 bits.
 */
export function packIndexUint16(src, vertexCount) {
  if (!(src instanceof Uint32Array) || vertexCount > 65535) return null;
  const out = new Uint16Array(src.length);
  for (let i = 0; i < src.length; i++) {
    const v = src[i];
    if (v > 65535) return null;
    out[i] = v;
  }
  return { array: out, glType: GL_UNSIGNED_SHORT };
}

/**
 * Packs a single attribute for GPU upload without mutating the source BufferAttribute.
 */
export function packAttributeForGpu(name, attr, geo, opts = {}) {
  const arr = attr?.array;
  if (!arr) return null;
  // Already packed/normalized by user or binary loader -> upload straight through!
  if (!(arr instanceof Float32Array)) {
    return {
      array: arr,
      glType: glTypeForTypedArray(arr),
      normalized: Boolean(attr.normalized),
      scale: null,
      offset: null,
    };
  }
  if (!opts.enabled) {
    return { array: arr, glType: GL_FLOAT, normalized: false, scale: null, offset: null };
  }
  if (name === 'position' && attr.itemSize === 3) {
    const bb = typeof geo.getBoundingBox === 'function' ? geo.getBoundingBox() : geo.boundingBox;
    const packed = packPositionUint16(arr, bb);
    if (packed) return packed;
  } else if (name === 'normal' && attr.itemSize === 3) {
    const packed = packNormalSnorm(arr, Boolean(opts.ultraLow));
    if (packed) return packed;
  } else if (name === 'color' && (attr.itemSize === 3 || attr.itemSize === 4)) {
    const packed = packColorUint8(arr);
    if (packed) return packed;
  } else if ((name === 'uv' || name === 'uv1') && attr.itemSize === 2) {
    const packed = packUvUint16(arr);
    if (packed) return packed;
  }
  return { array: arr, glType: GL_FLOAT, normalized: false, scale: null, offset: null };
}
