export const PROJECT_FORMAT_VERSION = 1;

export function isInternalHelperNode(node) {
  if (!node) return true;
  if (typeof node.isHelper === 'function' && node.isHelper()) return true;
  return Boolean(
    node.isGizmo ||
      node.isTransformGizmo ||
      node.isSelectionOutline ||
      node.isSkeletonHelper ||
      node.isCameraHelper ||
      node.isLightOverlay ||
      node.isCameraOverlay ||
      node.isParticleMesh ||
      node.isGridHelper ||
      node.isFloor
  );
}

export function uint8ToBase64(bytes) {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

export function base64ToUint8(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function encodeTypedArray(arr, { binary = false } = {}) {
  if (!arr) return null;
  let typed = arr;
  if (Array.isArray(arr)) typed = new Float32Array(arr);
  const typeName = typed.constructor?.name || 'Float32Array';
  if (binary) {
    return { __m3dTyped: typeName, data: typed };
  }
  const bytes = new Uint8Array(typed.buffer, typed.byteOffset, typed.byteLength);
  return { __m3dTyped: typeName, b64: uint8ToBase64(bytes) };
}

export function decodeTypedArray(enc) {
  if (!enc) return null;
  if (ArrayBuffer.isView(enc)) return enc;
  if (Array.isArray(enc)) return new Float32Array(enc);
  if (enc.__m3dTyped && ArrayBuffer.isView(enc.data)) return enc.data;
  if (enc.__m3dTyped && typeof enc.b64 === 'string') {
    const bytes = base64ToUint8(enc.b64);
    const buf = bytes.buffer;
    switch (enc.__m3dTyped) {
      case 'Uint32Array':
        return new Uint32Array(buf);
      case 'Uint16Array':
        return new Uint16Array(buf);
      case 'Int32Array':
        return new Int32Array(buf);
      case 'Uint8Array':
        return bytes;
      case 'Float32Array':
      default:
        return new Float32Array(buf);
    }
  }
  return null;
}

function convertTypedEncodingsToJson(val) {
  if (!val || typeof val !== 'object') return val;
  if (val.__m3dTyped && ArrayBuffer.isView(val.data)) {
    return encodeTypedArray(val.data, { binary: false });
  }
  if (Array.isArray(val)) {
    return val.map(convertTypedEncodingsToJson);
  }
  const out = {};
  for (const [k, v] of Object.entries(val)) {
    out[k] = convertTypedEncodingsToJson(v);
  }
  return out;
}

export function ensureJsonSerializableSceneData(sceneData) {
  if (!sceneData || typeof sceneData !== 'object') return sceneData;
  return convertTypedEncodingsToJson(sceneData);
}

/**
 * Serializa un objeto proyecto completo (incluidos typed arrays de 60MB+) en un Blob JSON
 * por fragmentos sin construir jamás un único string gigantesco en memoria.
 */
export async function buildProjectJsonBlob(payload, { onProgress = null } = {}) {
  const parts = [];
  let totalNodes = 0;
  let doneNodes = 0;

  // Conteo rápido para estimar progreso real.
  const countTyped = (val, depth = 0) => {
    if (!val || typeof val !== 'object' || depth > 24) return;
    if (val.__m3dTyped && ArrayBuffer.isView(val.data)) {
      totalNodes++;
      return;
    }
    if (ArrayBuffer.isView(val)) {
      totalNodes++;
      return;
    }
    if (Array.isArray(val)) {
      for (let i = 0; i < val.length; i++) countTyped(val[i], depth + 1);
      return;
    }
    for (const k of Object.keys(val)) countTyped(val[k], depth + 1);
  };
  if (onProgress) countTyped(payload);
  const denom = Math.max(1, totalNodes);

  const emitTypedBase64 = async (typeName, typed) => {
    parts.push(`{"__m3dTyped":${JSON.stringify(typeName)},"b64":"`);
    const bytes = new Uint8Array(typed.buffer, typed.byteOffset, typed.byteLength);
    // Múltiplo de 3 para que cada trozo Base64 sea válido y concatenable.
    const step = 3 * 65536; // 192 KB
    for (let off = 0; off < bytes.byteLength; off += step) {
      const end = Math.min(off + step, bytes.byteLength);
      parts.push(uint8ToBase64(bytes.subarray(off, end)));
      if (bytes.byteLength > 512 * 1024 && off + step < bytes.byteLength) {
        await new Promise((r) => setTimeout(r, 0));
      }
    }
    parts.push('"}');
    doneNodes++;
    if (onProgress) {
      onProgress(Math.min(0.98, doneNodes / denom), `Empaquetando geometría ${doneNodes}/${denom}…`);
    }
  };

  const emit = async (val, depth = 0) => {
    if (val === undefined) {
      parts.push('null');
      return;
    }
    if (val === null || typeof val === 'boolean') {
      parts.push(String(val));
      return;
    }
    if (typeof val === 'number') {
      parts.push(Number.isFinite(val) ? String(val) : 'null');
      return;
    }
    if (typeof val === 'string') {
      parts.push(JSON.stringify(val));
      return;
    }
    if (depth > 48) {
      parts.push('null');
      return;
    }
    if (val.__m3dTyped && ArrayBuffer.isView(val.data)) {
      await emitTypedBase64(val.__m3dTyped, val.data);
      return;
    }
    if (ArrayBuffer.isView(val)) {
      await emitTypedBase64(val.constructor?.name || 'Float32Array', val);
      return;
    }
    if (Array.isArray(val)) {
      parts.push('[');
      for (let i = 0; i < val.length; i++) {
        if (i > 0) parts.push(',');
        await emit(val[i], depth + 1);
      }
      parts.push(']');
      return;
    }
    if (typeof val === 'object') {
      const keys = Object.keys(val);
      parts.push('{');
      let wrote = 0;
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        const v = val[k];
        if (v === undefined || typeof v === 'function') continue;
        if (wrote > 0) parts.push(',');
        parts.push(JSON.stringify(k) + ':');
        await emit(v, depth + 1);
        wrote++;
      }
      parts.push('}');
      return;
    }
    parts.push('null');
  };

  await emit(payload, 0);
  onProgress?.(1, 'Archivo listo');
  return new Blob(parts, { type: 'application/json' });
}
