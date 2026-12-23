import {
  normalizeArchivePath,
  isJunkArchiveEntry,
  guessMimeType,
} from './zipModelIndex.js';

// Lector ZIP puro en JavaScript para descomprimir paquetes de modelos (.gltf/.bin/.obj/.mtl/texturas/.ktx2).

const SIG_LOCAL = 0x04034b50;
const SIG_CENTRAL = 0x02014b50;
const SIG_EOCD = 0x06054b50;
const SIG_ZIP64_LOCATOR = 0x07064b50;
const SIG_ZIP64_EOCD = 0x06064b50;

const utf8Decoder = new TextDecoder('utf-8');
let latin1Decoder = null;

function decodeZipString(bytes, useUtf8) {
  if (useUtf8) return utf8Decoder.decode(bytes);
  // Intentar UTF-8 estricto primero; si falla, caer a latin1 para zips antiguos de Windows.
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    if (!latin1Decoder) {
      try { latin1Decoder = new TextDecoder('windows-1252'); } catch { latin1Decoder = utf8Decoder; }
    }
    return latin1Decoder.decode(bytes);
  }
}

async function inflateRawBytes(compressedBytes) {
  if (typeof DecompressionStream === 'function') {
    const copy = compressedBytes.slice();
    if (typeof Blob === 'function' && typeof Blob.prototype.stream === 'function') {
      const ds = new DecompressionStream('deflate-raw');
      const stream = new Blob([copy]).stream().pipeThrough(ds);
      const res = new Response(stream);
      return new Uint8Array(await res.arrayBuffer());
    }
    const ds = new DecompressionStream('deflate-raw');
    const writer = ds.writable.getWriter();
    const readPromise = new Response(ds.readable).arrayBuffer();
    await writer.write(copy);
    await writer.close();
    return new Uint8Array(await readPromise);
  }
  throw new Error('ZipLoader: este navegador no soporta DecompressionStream("deflate-raw").');
}

function findEOCD(dv, len) {
  const minOffset = Math.max(0, len - 65557);
  for (let off = len - 22; off >= minOffset; off--) {
    if (dv.getUint32(off, true) === SIG_EOCD) return off;
  }
  return -1;
}

function readUint64AsNumber(dv, offset) {
  const lo = dv.getUint32(offset, true);
  const hi = dv.getUint32(offset + 4, true);
  return hi * 4294967296 + lo;
}

function parseZip64Extra(dv, extraStart, extraLen, needUncomp, needComp, needLocalOff) {
  const out = {};
  let p = extraStart;
  const end = extraStart + extraLen;
  while (p + 4 <= end) {
    const id = dv.getUint16(p, true);
    const size = dv.getUint16(p + 2, true);
    p += 4;
    if (p + size > end) break;
    if (id === 0x0001) {
      let cur = p;
      if (needUncomp && cur + 8 <= p + size) {
        out.uncompSize = readUint64AsNumber(dv, cur);
        cur += 8;
      }
      if (needComp && cur + 8 <= p + size) {
        out.compSize = readUint64AsNumber(dv, cur);
        cur += 8;
      }
      if (needLocalOff && cur + 8 <= p + size) {
        out.localOff = readUint64AsNumber(dv, cur);
      }
      break;
    }
    p += size;
  }
  return out;
}

function normalizeZipPath(p) {
  return normalizeArchivePath(p);
}

function stripCommonRootFolder(entries) {
  const dirs = entries
    .map((e) => {
      const parts = e.path.split('/');
      return parts.length > 1 ? parts[0] : '';
    });
  if (!dirs.length || dirs.some((d) => !d)) return entries;
  const first = dirs[0];
  if (!dirs.every((d) => d === first)) return entries;
  const prefix = first + '/';
  return entries.map((e) => ({
    ...e,
    path: e.path.startsWith(prefix) ? e.path.slice(prefix.length) : e.path,
  }));
}

function makeVirtualFile(bytes, relPath) {
  const baseName = relPath.split('/').pop() || 'archivo';
  const mime = guessMimeType(baseName);
  if (typeof File === 'function') {
    const f = new File([bytes], baseName, mime ? { type: mime } : undefined);
    try {
      Object.defineProperty(f, 'relativePath', { value: relPath, configurable: true });
    } catch (_) {
      f.relativePath = relPath;
    }
    return f;
  }
  return {
    name: baseName,
    type: mime,
    relativePath: relPath,
    size: bytes.byteLength,
    async arrayBuffer() {
      return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    },
    async text() {
      return utf8Decoder.decode(bytes);
    },
  };
}

function attachRelativePath(file, relPath) {
  if (!relPath) return file;
  try {
    Object.defineProperty(file, 'relativePath', { value: relPath, configurable: true });
  } catch (_) {
    file.relativePath = relPath;
  }
  return file;
}

function stripCommonDropRoot(files) {
  const dirs = files.map((f) => {
    const rp = String(f.relativePath || f.webkitRelativePath || '').replace(/^\/+/, '');
    const parts = rp.split('/');
    return parts.length > 1 ? parts[0] : '';
  });
  if (!dirs.length || dirs.some((d) => !d)) return files;
  const first = dirs[0];
  if (!dirs.every((d) => d === first)) return files;
  const prefix = first + '/';
  return files.map((f) => {
    const rp = String(f.relativePath || f.webkitRelativePath || '').replace(/^\/+/, '');
    return attachRelativePath(f, rp.startsWith(prefix) ? rp.slice(prefix.length) : rp);
  });
}

async function readEntryFiles(entry, out) {
  if (!entry) return;
  if (entry.isFile) {
    const file = await new Promise((resolve, reject) => entry.file(resolve, reject));
    const rel = normalizeArchivePath(entry.fullPath || file.name);
    if (rel && !isJunkArchiveEntry(rel)) {
      attachRelativePath(file, rel);
      out.push(file);
    }
    return;
  }
  if (entry.isDirectory) {
    const reader = entry.createReader();
    const readBatch = () => new Promise((resolve, reject) => reader.readEntries(resolve, reject));
    for (;;) {
      const entries = await readBatch();
      if (!entries || !entries.length) break;
      for (const child of entries) {
        await readEntryFiles(child, out);
      }
    }
  }
}

export async function extractFilesFromDataTransfer(dataTransfer) {
  const items = dataTransfer && dataTransfer.items;
  if (items && items.length && typeof items[0].webkitGetAsEntry === 'function') {
    const collected = [];
    for (const item of items) {
      if (item.kind !== 'file') continue;
      const entry = item.webkitGetAsEntry();
      if (entry) await readEntryFiles(entry, collected);
    }
    if (collected.length) return stripCommonDropRoot(collected);
  }
  return Array.from((dataTransfer && dataTransfer.files) || []);
}

/**
 * Extrae todos los archivos de un `.zip` (ArrayBuffer, Uint8Array o File/Blob)
 * devolviendo un arreglo de `File` con `relativePath` normalizada.
 */
export class ZipLoader {
  static fromDataTransfer(dataTransfer) {
    return extractFilesFromDataTransfer(dataTransfer);
  }

  async load(url, opts = {}) {
    const onProgress = typeof opts === 'function' ? opts : opts?.onProgress;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`ZipLoader: no se pudo cargar ${url} (${res.status})`);
    let buffer;
    const total = Number(res.headers?.get?.('content-length')) || 0;
    if (onProgress && res.body && typeof res.body.getReader === 'function' && total > 0) {
      const reader = res.body.getReader();
      const chunks = [];
      let got = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        got += value.byteLength;
        onProgress(got / total * 0.25, 'Descargando paquete .zip…', got, total);
      }
      const all = new Uint8Array(got);
      let o = 0;
      for (const c of chunks) { all.set(c, o); o += c.byteLength; }
      buffer = all.buffer;
    } else {
      buffer = await res.arrayBuffer();
    }
    return this.parse(buffer, typeof opts === 'object' ? opts : { onProgress });
  }

  async loadFile(file, opts = {}) {
    const onProgress = typeof opts === 'function' ? opts : opts?.onProgress;
    const total = Number(file?.size) || 0;
    let buffer;
    if (onProgress && total > 2 * 1024 * 1024 && typeof file.stream === 'function') {
      const reader = file.stream().getReader();
      const chunks = [];
      let got = 0;
      const now = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
      let lastYield = now();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        got += value.byteLength;
        const t = now();
        if (t - lastYield >= 40 || got >= total) {
          onProgress((got / total) * 0.25, `Leyendo ${file.name}…`, got, total);
          if (got < total) {
            await new Promise((r) => setTimeout(r, 0));
            lastYield = now();
          }
        }
      }
      const all = new Uint8Array(got);
      let o = 0;
      for (const c of chunks) { all.set(c, o); o += c.byteLength; }
      buffer = all.buffer;
    } else {
      buffer = await file.arrayBuffer();
      onProgress?.(0.25, `Leyendo ${file?.name || 'archivo .zip'}…`, total, total);
    }
    return this.parse(buffer, { ...(typeof opts === 'object' ? opts : {}), onProgress, _readBase: 0.25 });
  }

  async parse(data, opts = {}) {
    const onProgress = typeof opts === 'function' ? opts : opts?.onProgress;
    const tolerateBadEntries = Boolean(opts?.tolerateBadEntries);
    const warnings = Array.isArray(opts?.warnings) ? opts.warnings : null;
    const readBase = Number(opts?._readBase) || 0;
    const span = 1 - readBase;

    let bytes =
      data instanceof Uint8Array
        ? data
        : data instanceof ArrayBuffer
        ? new Uint8Array(data)
        : new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    // Los archivos .prisma de Prisma 3D reemplazan el primer byte 'P' (0x50) del primer header ZIP por 0x60.
    if (bytes.byteLength >= 4 && bytes[0] === 0x60 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) {
      const normalizedZip = bytes.slice();
      normalizedZip[0] = 0x50;
      bytes = normalizedZip;
    }
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

    const eocdOff = findEOCD(dv, bytes.byteLength);
    if (eocdOff < 0) throw new Error('ZipLoader: el archivo no es un ZIP válido.');

    let totalEntries = dv.getUint16(eocdOff + 10, true);
    let cdOffset = dv.getUint32(eocdOff + 16, true);

    // Soporte ZIP64 (archivos grandes o creados por herramientas modernas de Windows/macOS/Blender).
    if ((totalEntries === 0xffff || cdOffset === 0xffffffff) && eocdOff >= 20) {
      const locOff = eocdOff - 20;
      if (dv.getUint32(locOff, true) === SIG_ZIP64_LOCATOR) {
        const z64EocdOff = readUint64AsNumber(dv, locOff + 8);
        if (z64EocdOff >= 0 && z64EocdOff + 56 <= bytes.byteLength && dv.getUint32(z64EocdOff, true) === SIG_ZIP64_EOCD) {
          totalEntries = readUint64AsNumber(dv, z64EocdOff + 32);
          cdOffset = readUint64AsNumber(dv, z64EocdOff + 48);
        }
      }
    }

    if (cdOffset + 4 > bytes.byteLength) throw new Error('ZipLoader: directorio central ZIP corrupto.');

    const rawEntries = [];
    let ptr = cdOffset;
    const entryCount = Math.max(1, totalEntries);
    const handleEntryError = (msg) => {
      if (!tolerateBadEntries) throw new Error(msg);
      console.warn(msg);
      warnings?.push(msg);
    };

    for (let i = 0; i < totalEntries && ptr + 46 <= bytes.byteLength; i++) {
      if (dv.getUint32(ptr, true) !== SIG_CENTRAL) break;
      const flags = dv.getUint16(ptr + 8, true);
      const method = dv.getUint16(ptr + 10, true);
      let compSize = dv.getUint32(ptr + 20, true);
      let uncompSize = dv.getUint32(ptr + 24, true);
      const nameLen = dv.getUint16(ptr + 28, true);
      const extraLen = dv.getUint16(ptr + 30, true);
      const commentLen = dv.getUint16(ptr + 32, true);
      let localOff = dv.getUint32(ptr + 42, true);

      const nameBytes = bytes.subarray(ptr + 46, ptr + 46 + nameLen);
      const rawName = decodeZipString(nameBytes, (flags & 0x0800) !== 0);
      const extraStart = ptr + 46 + nameLen;
      if (compSize === 0xffffffff || uncompSize === 0xffffffff || localOff === 0xffffffff) {
        const z64 = parseZip64Extra(
          dv,
          extraStart,
          extraLen,
          uncompSize === 0xffffffff,
          compSize === 0xffffffff,
          localOff === 0xffffffff
        );
        if (z64.uncompSize !== undefined) uncompSize = z64.uncompSize;
        if (z64.compSize !== undefined) compSize = z64.compSize;
        if (z64.localOff !== undefined) localOff = z64.localOff;
      }

      const rawPath = normalizeZipPath(rawName);
      ptr += 46 + nameLen + extraLen + commentLen;

      if (!rawPath || rawName.replace(/\\/g, '/').endsWith('/') || isJunkArchiveEntry(rawPath)) continue;
      if (flags & 1) {
        handleEntryError(`ZipLoader: archivo cifrado no soportado (${rawPath}).`);
        continue;
      }

      if (localOff + 30 > bytes.byteLength || dv.getUint32(localOff, true) !== SIG_LOCAL) {
        handleEntryError(`ZipLoader: cabecera local inválida en ${rawPath}.`);
        continue;
      }
      const lNameLen = dv.getUint16(localOff + 26, true);
      const lExtraLen = dv.getUint16(localOff + 28, true);
      const dataStart = localOff + 30 + lNameLen + lExtraLen;
      if (dataStart + compSize > bytes.byteLength) {
        handleEntryError(`ZipLoader: datos truncados en ${rawPath}.`);
        continue;
      }
      const compSlice = bytes.subarray(dataStart, dataStart + compSize);

      let outBytes;
      try {
        if (method === 0) {
          // Sin copiar si luego se empaqueta directamente en File/Blob.
          outBytes = compSlice;
        } else if (method === 8) {
          outBytes = await inflateRawBytes(compSlice);
        } else {
          handleEntryError(`ZipLoader: método de compresión ${method} no soportado (${rawPath}).`);
          continue;
        }
      } catch (err) {
        handleEntryError(`ZipLoader: error al extraer ${rawPath} (${err?.message || err}).`);
        continue;
      }

      rawEntries.push({ path: rawPath, bytes: outBytes });
      if (onProgress) {
        const nowZ = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
        if (!this._lastZipYield) this._lastZipYield = nowZ;
        if (i === 0 || i + 1 === entryCount || nowZ - this._lastZipYield >= 40) {
          const shortName = rawPath.split('/').pop() || rawPath;
          onProgress(readBase + span * ((i + 1) / entryCount), `Extrayendo ${shortName} (${i + 1}/${entryCount})…`);
          if (i + 1 < entryCount) {
            await new Promise((r) => setTimeout(r, 0));
            this._lastZipYield = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
          }
        }
      }
    }

    const normalized = stripCommonRootFolder(rawEntries);
    return normalized.map((e) => makeVirtualFile(e.bytes, e.path));
  }
}
