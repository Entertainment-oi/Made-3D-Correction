// Web Worker que genera mallas proxy QEM en segundo plano usando `made_optimize.wasm`.
// No bloquea el hilo principal y solo devuelve resultados cuando WASM está disponible
// y la reducción preserva la silueta dentro del umbral de error.
import { simplifyMesh } from '../libs/made-optimize/made_optimize.js';

function remapAttribute(src, itemSize, vertexRemap, numPoints) {
  if (!src || !itemSize) return null;
  const Ctor = src.constructor && src.constructor.BYTES_PER_ELEMENT ? src.constructor : Float32Array;
  const dst = new Ctor(numPoints * itemSize);
  for (let i = 0; i < numPoints; i++) {
    const srcOff = vertexRemap[i] * itemSize;
    const dstOff = i * itemSize;
    for (let c = 0; c < itemSize; c++) {
      dst[dstOff + c] = src[srcOff + c] ?? 0;
    }
  }
  return dst;
}

self.onmessage = async (event) => {
  const msg = event && event.data;
  if (!msg || typeof msg.id !== 'number') return;
  const {
    id,
    positions,
    indices,
    normals,
    normalSize,
    uvs,
    uvSize,
    colors,
    colorSize,
    targetTriangles,
    maxError,
    maxErrorAllowed,
    origTriangles,
    preserveBorders = true,
  } = msg;

  try {
    const res = await simplifyMesh(positions, indices || null, {
      targetTriangles,
      maxError: maxError > 0 ? maxError : 0,
      preserveBorders,
    });

    if (!res || res.backend !== 'wasm' || !res.numPoints || !res.indices || !res.indices.length) {
      self.postMessage({ id, ok: false, reason: 'unavailable' });
      return;
    }

    const outTris = (res.indices.length / 3) | 0;
    if (outTris < 4 || outTris >= origTriangles * 0.85) {
      self.postMessage({ id, ok: false, reason: 'no-gain' });
      return;
    }

    if (maxErrorAllowed > 0 && res.maxErrorReached > maxErrorAllowed) {
      self.postMessage({ id, ok: false, reason: 'error-limit', error: res.maxErrorReached });
      return;
    }

    const outPos = res.positions instanceof Float32Array ? res.positions : new Float32Array(res.positions);
    const outIdx = res.numPoints <= 65535
      ? Uint16Array.from(res.indices)
      : (res.indices instanceof Uint32Array ? res.indices : Uint32Array.from(res.indices));
    const remap = res.vertexRemap;

    const outNormals = remapAttribute(normals, normalSize, remap, res.numPoints);
    const outUvs = remapAttribute(uvs, uvSize, remap, res.numPoints);
    const outColors = remapAttribute(colors, colorSize, remap, res.numPoints);

    const transfers = [outPos.buffer, outIdx.buffer];
    if (outNormals) transfers.push(outNormals.buffer);
    if (outUvs) transfers.push(outUvs.buffer);
    if (outColors) transfers.push(outColors.buffer);

    self.postMessage({
      id,
      ok: true,
      positions: outPos,
      indices: outIdx,
      normals: outNormals,
      normalSize: outNormals ? normalSize : 0,
      uvs: outUvs,
      uvSize: outUvs ? uvSize : 0,
      colors: outColors,
      colorSize: outColors ? colorSize : 0,
      origTriangles,
      outTriangles: outTris,
      maxErrorReached: res.maxErrorReached,
    }, transfers);
  } catch (err) {
    self.postMessage({
      id,
      ok: false,
      reason: 'exception',
      error: err && err.message ? err.message : String(err),
    });
  }
};
