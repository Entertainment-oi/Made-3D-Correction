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
    if (depth > 48) {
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
      segments[idx] = chunks.join('');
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

  const blob = new Blob(segments, { type: 'application/json' });
  onProgress?.(1, 'Archivo listo', blob.size, blob.size);
  return blob;
}
