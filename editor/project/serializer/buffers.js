export const PROJECT_FORMAT_VERSION = 1;

function nowMs() {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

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
      node.isHydraulicJointHandle ||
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
  if (typeof b64 !== 'string' || !b64.length) return new Uint8Array(0);
  const clean = /\s/.test(b64) ? b64.replace(/\s+/g, '') : b64;
  const len = clean.length;
  const CHUNK_CHARS = 1048576; // múltiplo de 4 (768 KB binarios por bloque)
  if (len <= CHUNK_CHARS) {
    const bin = atob(clean);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  const pad = (clean.charCodeAt(len - 1) === 61 ? 1 : 0) + (clean.charCodeAt(len - 2) === 61 ? 1 : 0);
  const out = new Uint8Array(Math.max(0, (len >>> 2) * 3 - pad));
  let outOff = 0;
  for (let off = 0; off < len; off += CHUNK_CHARS) {
    const slice = clean.slice(off, Math.min(off + CHUNK_CHARS, len));
    const bin = atob(slice);
    const binLen = bin.length;
    for (let i = 0; i < binLen; i++) {
      out[outOff++] = bin.charCodeAt(i);
    }
  }
  return outOff === out.length ? out : out.subarray(0, outOff).slice();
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
    const len = bytes.byteLength;
    switch (enc.__m3dTyped) {
      case 'Uint32Array':
        return new Uint32Array(buf, 0, Math.floor(len / 4));
      case 'Int32Array':
        return new Int32Array(buf, 0, Math.floor(len / 4));
      case 'Uint16Array':
        return new Uint16Array(buf, 0, Math.floor(len / 2));
      case 'Int16Array':
        return new Int16Array(buf, 0, Math.floor(len / 2));
      case 'Float64Array':
        return new Float64Array(buf, 0, Math.floor(len / 8));
      case 'Uint8ClampedArray':
        return new Uint8ClampedArray(buf, 0, len);
      case 'Int8Array':
        return new Int8Array(buf, 0, len);
      case 'Uint8Array':
        return bytes;
      case 'Float32Array':
      default:
        return new Float32Array(buf, 0, Math.floor(len / 4));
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
 * ultra rápido: emite la estructura JSON de forma SÍNCRONA (sin crear cientos de miles de Promesas)
 * y solo codifica/cede el hilo en bloques grandes de Base64 cada ~36ms, reportando MB reales.
 */
export async function buildProjectJsonBlob(payload, { onProgress = null } = {}) {
  // 1) Recorrido síncrono: arma segmentos de texto + marcadores de typed arrays en memoria mínima.
  const segments = [];
  const typedJobs = [];
  let textBuf = '';
  let totalBytes = 0;

  const flushText = () => {
    if (textBuf) {
      segments.push(textBuf);
      textBuf = '';
    }
  };

  const activeStack = new WeakSet();

  const emitSync = (val, depth = 0) => {
    if (val === undefined) {
      textBuf += 'null';
      return;
    }
    if (val === null || typeof val === 'boolean') {
      textBuf += String(val);
      return;
    }
    if (typeof val === 'number') {
      textBuf += Number.isFinite(val) ? String(val) : 'null';
      return;
    }
    if (typeof val === 'string') {
      const jsonStr = JSON.stringify(val);
      if (jsonStr.length > 65536) {
        flushText();
        segments.push(jsonStr);
        totalBytes += jsonStr.length;
      } else {
        textBuf += jsonStr;
      }
      return;
    }
    if (depth > 1024 || activeStack.has(val)) {
      textBuf += 'null';
      return;
    }
    if (val.__m3dTyped && ArrayBuffer.isView(val.data)) {
      textBuf += `{"__m3dTyped":${JSON.stringify(val.__m3dTyped)},"b64":"`;
      flushText();
      const idx = segments.length;
      segments.push('');
      const bytes = new Uint8Array(val.data.buffer, val.data.byteOffset, val.data.byteLength);
      typedJobs.push({ idx, bytes });
      totalBytes += Math.ceil((bytes.byteLength * 4) / 3);
      textBuf += '"}';
      return;
    }
    if (ArrayBuffer.isView(val)) {
      const typeName = val.constructor?.name || 'Float32Array';
      textBuf += `{"__m3dTyped":${JSON.stringify(typeName)},"b64":"`;
      flushText();
      const idx = segments.length;
      segments.push('');
      const bytes = new Uint8Array(val.buffer, val.byteOffset, val.byteLength);
      typedJobs.push({ idx, bytes });
      totalBytes += Math.ceil((bytes.byteLength * 4) / 3);
      textBuf += '"}';
      return;
    }
    activeStack.add(val);
    try {
      if (Array.isArray(val)) {
        textBuf += '[';
        for (let i = 0; i < val.length; i++) {
          if (i > 0) textBuf += ',';
          emitSync(val[i], depth + 1);
        }
        textBuf += ']';
        return;
      }
      if (typeof val === 'object') {
        const keys = Object.keys(val);
        textBuf += '{';
        let wrote = 0;
        for (let i = 0; i < keys.length; i++) {
          const k = keys[i];
          const v = val[k];
          if (v === undefined || typeof v === 'function') continue;
          if (wrote > 0) textBuf += ',';
          textBuf += JSON.stringify(k) + ':';
          emitSync(v, depth + 1);
          wrote++;
        }
        textBuf += '}';
        return;
      }
      textBuf += 'null';
    } finally {
      activeStack.delete(val);
    }
  };

  emitSync(payload, 0);
  flushText();

  // Contar bytes exactos de texto ya emitido + Base64 estimado para que MB/MB sean 100% reales.
  let doneBytes = 0;
  for (let i = 0; i < segments.length; i++) {
    const s = segments[i];
    if (s) doneBytes += s.length;
  }
  let exactTotal = doneBytes;
  for (let i = 0; i < typedJobs.length; i++) {
    exactTotal += Math.ceil((typedJobs[i].bytes.byteLength * 4) / 3);
  }
  const totalOut = Math.max(exactTotal, 1);

  if (onProgress) {
    onProgress(doneBytes / totalOut, 'Empaquetando datos del proyecto…', doneBytes, totalOut);
  }

  // 2) Codificar los typed arrays en bloques grandes (384 KB, múltiplo de 3) cediendo solo cada ~36ms.
  const STEP = 3 * 131072; // 384 KB
  let lastYield = nowMs();

  for (let j = 0; j < typedJobs.length; j++) {
    const { idx, bytes } = typedJobs[j];
    const len = bytes.byteLength;
    if (len <= STEP) {
      const b64 = uint8ToBase64(bytes);
      segments[idx] = b64;
      doneBytes += b64.length;
    } else {
      const chunks = [];
      for (let off = 0; off < len; off += STEP) {
        const end = Math.min(off + STEP, len);
        const b64 = uint8ToBase64(bytes.subarray(off, end));
        chunks.push(b64);
        doneBytes += b64.length;
        const t = nowMs();
        if (t - lastYield >= 36) {
          if (onProgress) {
            onProgress(
              Math.min(0.99, doneBytes / totalOut),
              `Empaquetando geometría (${j + 1}/${typedJobs.length})…`,
              doneBytes,
              totalOut
            );
          }
          await new Promise((r) => setTimeout(r, 0));
          lastYield = nowMs();
        }
      }
      segments[idx] = chunks;
    }

    const t = nowMs();
    if (t - lastYield >= 36 || j === typedJobs.length - 1) {
      if (onProgress) {
        onProgress(
          Math.min(0.99, doneBytes / totalOut),
          `Empaquetando geometría (${j + 1}/${typedJobs.length})…`,
          doneBytes,
          totalOut
        );
      }
      if (j < typedJobs.length - 1) {
        await new Promise((r) => setTimeout(r, 0));
        lastYield = nowMs();
      }
    }
  }

  // Aplanar bloques sin concatenar strings gigantes de 40MB+ en memoria (reduce picos RAM en Android).
  const blobParts = [];
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    if (Array.isArray(seg)) {
      for (let k = 0; k < seg.length; k++) {
        if (seg[k]) blobParts.push(seg[k]);
      }
    } else if (seg) {
      blobParts.push(seg);
    }
  }

  const blob = new Blob(blobParts, { type: 'application/json' });
  onProgress?.(1, 'Archivo listo', blob.size, blob.size);
  return blob;
}
