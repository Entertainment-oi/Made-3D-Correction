// Zero-full-load GLB range-slice reader & memory-capped image decoder.
// Allows Made3D to open 200 MB - 1 GB+ .glb files by reading only the tiny
// JSON header up front and slicing individual bufferView / accessor byte ranges
// on demand from the File/Blob without duplicating the whole archive in RAM.

export const GLB_MAGIC = 0x46546c67; // 'glTF'
export const GLB_CHUNK_JSON = 0x4e4f534a; // 'JSON'
export const GLB_CHUNK_BIN = 0x004e4942; // 'BIN\0'

export const GLB_STREAM_THRESHOLD_BYTES = 24 * 1024 * 1024; // 24 MB

function pad4(n) {
  return (4 - (n % 4)) % 4;
}

/**
 * Checks if a File/Blob starts with the binary GLB magic header.
 * Reads only 4 bytes.
 */
export async function isGlbFile(file) {
  if (!file || typeof file.slice !== 'function') return false;
  const size = Number(file.size) || 0;
  if (size < 12) return false;
  const head = new DataView(await file.slice(0, 4).arrayBuffer());
  return head.getUint32(0, true) === GLB_MAGIC;
}

/**
 * Opens a streaming range reader over a GLB File/Blob.
 * Only reads the 12-byte header, 8-byte chunk headers, and the JSON chunk.
 * Returns null if the file is not a valid GLB.
 */
export async function openGlbRangeReader(file) {
  if (!file || typeof file.slice !== 'function') return null;
  const fileSize = Number(file.size) || 0;
  if (fileSize < 12) return null;

  const headerBuf = await file.slice(0, 12).arrayBuffer();
  const header = new DataView(headerBuf);
  if (header.getUint32(0, true) !== GLB_MAGIC) return null;

  const version = header.getUint32(4, true);
  const declaredLength = header.getUint32(8, true);
  const totalLength = Math.min(declaredLength > 0 ? declaredLength : fileSize, fileSize);

  let json = null;
  let binOffset = 0;
  let binLength = 0;
  let off = 12;

  while (off + 8 <= totalLength) {
    const chunkHeadBuf = await file.slice(off, off + 8).arrayBuffer();
    const chunkHead = new DataView(chunkHeadBuf);
    const len = chunkHead.getUint32(0, true);
    const type = chunkHead.getUint32(4, true);
    off += 8;
    const safeLen = Math.min(len, Math.max(0, totalLength - off));

    if (type === GLB_CHUNK_JSON && !json) {
      const jsonBytes = await file.slice(off, off + safeLen).arrayBuffer();
      const text = new TextDecoder().decode(new Uint8Array(jsonBytes)).replace(/^\uFEFF/, '').replace(/[\0\s]+$/g, '').trim();
      json = JSON.parse(text);
    } else if (type === GLB_CHUNK_BIN && binLength === 0) {
      binOffset = off;
      binLength = safeLen;
      // Once we have both JSON and BIN range, stop scanning immediately.
      if (json) break;
    }

    off += len + pad4(len);
  }

  if (!json) {
    throw new Error('GLTFLoader: el GLB no contiene JSON.');
  }

  let bytesRead = 12;
  let readCalls = 1;
  // Coalescing read-ahead buffer (256 KB) avoids hundreds of tiny mobile IPC
  // file.slice() calls when reading sequential small accessors.
  const READ_AHEAD_BYTES = 256 * 1024;
  let cacheStart = 0;
  let cacheEnd = 0;
  let cacheBuf = null;

  return {
    file,
    version,
    fileSize,
    totalLength,
    json,
    binOffset,
    binLength,
    hasBin: binLength > 0,

    /**
     * Reads a byte slice from the GLB BIN chunk as a Uint8Array.
     */
    async readRange(offset = 0, length = 0) {
      const start = Math.max(0, Math.floor(offset));
      const end = Math.min(binLength, start + Math.max(0, Math.floor(length)));
      if (end <= start) return new Uint8Array(0);
      const reqLen = end - start;

      // Serve from sliding read-ahead cache when covered
      if (cacheBuf && start >= cacheStart && end <= cacheEnd) {
        return cacheBuf.slice(start - cacheStart, end - cacheStart);
      }

      // Small sequential reads populate the read-ahead window
      if (reqLen <= READ_AHEAD_BYTES / 2) {
        const winEnd = Math.min(binLength, start + READ_AHEAD_BYTES);
        const ab = await file.slice(binOffset + start, binOffset + winEnd).arrayBuffer();
        const u8 = new Uint8Array(ab);
        bytesRead += u8.byteLength;
        readCalls++;
        cacheStart = start;
        cacheEnd = start + u8.byteLength;
        cacheBuf = u8;
        return u8.slice(0, Math.min(reqLen, u8.byteLength));
      }

      const absStart = binOffset + start;
      const absEnd = binOffset + end;
      const ab = await file.slice(absStart, absEnd).arrayBuffer();
      const u8 = new Uint8Array(ab);
      bytesRead += u8.byteLength;
      readCalls++;
      return u8;
    },

    /**
     * Drops the read-ahead cache immediately once loading completes.
     */
    releaseCache() {
      cacheBuf = null;
      cacheStart = 0;
      cacheEnd = 0;
    },

    /**
     * Returns a lightweight Blob view over a BIN range without copying into JS heap.
     */
    sliceBlob(offset = 0, length = 0, type = 'application/octet-stream') {
      const start = Math.max(0, Math.floor(offset));
      const end = Math.min(binLength, start + Math.max(0, Math.floor(length)));
      return file.slice(binOffset + start, binOffset + end, type);
    },

    getStats() {
      return { fileSize, binOffset, binLength, bytesRead, readCalls };
    },
  };
}

/**
 * Counts how many times each bufferView and image is referenced in a glTF JSON,
 * so streaming parsers can evict cache entries as soon as the last consumer reads them.
 */
export function buildGltfRefCounts(json) {
  const bvRefs = new Int32Array((json?.bufferViews || []).length);
  const imgRefs = new Int32Array((json?.images || []).length);

  for (const acc of json?.accessors || []) {
    if (!acc) continue;
    if (acc.bufferView !== undefined && acc.bufferView < bvRefs.length) {
      bvRefs[acc.bufferView]++;
    }
    if (acc.sparse) {
      const siv = acc.sparse.indices?.bufferView;
      const svv = acc.sparse.values?.bufferView;
      if (siv !== undefined && siv < bvRefs.length) bvRefs[siv]++;
      if (svv !== undefined && svv < bvRefs.length) bvRefs[svv]++;
    }
  }

  for (const img of json?.images || []) {
    if (img && img.bufferView !== undefined && img.bufferView < bvRefs.length) {
      bvRefs[img.bufferView]++;
    }
  }

  for (const mesh of json?.meshes || []) {
    for (const prim of mesh?.primitives || []) {
      const draco = prim?.extensions?.KHR_draco_mesh_compression;
      if (draco && draco.bufferView !== undefined && draco.bufferView < bvRefs.length) {
        bvRefs[draco.bufferView]++;
      }
    }
  }

  for (const tex of json?.textures || []) {
    if (!tex) continue;
    const src = tex.source;
    if (src !== undefined && src < imgRefs.length) imgRefs[src]++;
    const basisu = tex.extensions?.KHR_texture_basisu?.source;
    if (basisu !== undefined && basisu < imgRefs.length) imgRefs[basisu]++;
    const webp = tex.extensions?.EXT_texture_webp?.source;
    if (webp !== undefined && webp < imgRefs.length) imgRefs[webp]++;
  }

  return { bvRefs, imgRefs };
}

/**
 * Reads image dimensions from the first few KB of PNG/JPEG/WebP header bytes
 * so createImageBitmap can resize in a single pass instead of decoding twice.
 */
async function probeImageSize(blob) {
  if (!blob || typeof blob.slice !== 'function') return null;
  const headLen = Math.min(64 * 1024, Number(blob.size) || 0);
  if (headLen < 24) return null;
  let bytes;
  try {
    bytes = new Uint8Array(await blob.slice(0, headLen).arrayBuffer());
  } catch (_) {
    return null;
  }
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  // PNG: 8-byte signature + IHDR length + 'IHDR' + width(u32be) + height(u32be)
  if (bytes.length >= 24 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    const w = dv.getUint32(16, false);
    const h = dv.getUint32(20, false);
    if (w > 0 && h > 0) return { width: w, height: h };
  }

  // WebP: 'RIFF' ... 'WEBP'
  if (bytes.length >= 30 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46
    && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) {
    const c0 = bytes[12], c1 = bytes[13], c2 = bytes[14], c3 = bytes[15];
    // 'VP8X'
    if (c0 === 0x56 && c1 === 0x50 && c2 === 0x38 && c3 === 0x58 && bytes.length >= 30) {
      const w = 1 + (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16));
      const h = 1 + (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16));
      if (w > 0 && h > 0) return { width: w, height: h };
    }
    // 'VP8 '
    if (c0 === 0x56 && c1 === 0x50 && c2 === 0x38 && c3 === 0x20 && bytes.length >= 30) {
      const w = dv.getUint16(26, true) & 0x3fff;
      const h = dv.getUint16(28, true) & 0x3fff;
      if (w > 0 && h > 0) return { width: w, height: h };
    }
    // 'VP8L'
    if (c0 === 0x56 && c1 === 0x50 && c2 === 0x38 && c3 === 0x4c && bytes.length >= 25) {
      const bits = dv.getUint32(21, true);
      const w = (bits & 0x3fff) + 1;
      const h = ((bits >> 14) & 0x3fff) + 1;
      if (w > 0 && h > 0) return { width: w, height: h };
    }
  }

  // JPEG: scan SOF markers
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let i = 2;
    while (i + 9 < bytes.length) {
      if (bytes[i] !== 0xff) { i++; continue; }
      const marker = bytes[i + 1];
      if (marker === 0xd9 || marker === 0xda) break;
      if ((marker >= 0xc0 && marker <= 0xc3) || (marker >= 0xc5 && marker <= 0xc7)
        || (marker >= 0xc9 && marker <= 0xcb) || (marker >= 0xcd && marker <= 0xcf)) {
        const h = dv.getUint16(i + 5, false);
        const w = dv.getUint16(i + 7, false);
        if (w > 0 && h > 0) return { width: w, height: h };
        break;
      }
      if (i + 3 >= bytes.length) break;
      const segLen = dv.getUint16(i + 2, false);
      if (segLen < 2) break;
      i += 2 + segLen;
    }
  }

  return null;
}

/**
 * Decodes an image Blob in a SINGLE pass while capping its max dimension
 * (probes header bytes first so large 4K/8K textures are never decoded twice).
 */
export async function createImageBitmapCapped(blob, maxDim = 0) {
  if (typeof createImageBitmap !== 'function') return null;

  const baseOpts = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
  const cap = Number(maxDim) || 0;

  if (cap > 0) {
    const probed = await probeImageSize(blob);
    if (probed && (probed.width > cap || probed.height > cap)) {
      const scale = Math.min(cap / probed.width, cap / probed.height);
      const tw = Math.max(1, Math.round(probed.width * scale));
      const th = Math.max(1, Math.round(probed.height * scale));
      try {
        return await createImageBitmap(blob, {
          ...baseOpts,
          resizeWidth: tw,
          resizeHeight: th,
          resizeQuality: 'medium',
        });
      } catch (_) {
        // Fall through to standard decode + canvas downscale
      }
    } else if (probed) {
      // Already fits within cap: single normal decode!
      try {
        return await createImageBitmap(blob, baseOpts);
      } catch (_) {
        try { return await createImageBitmap(blob); } catch (_) { return null; }
      }
    }
  }

  let bmp = null;
  try {
    bmp = await createImageBitmap(blob, baseOpts);
  } catch (_) {
    try { bmp = await createImageBitmap(blob); } catch (_) { return null; }
  }

  if (!bmp || cap <= 0) return bmp;
  const w = bmp.width || 0;
  const h = bmp.height || 0;
  if (w <= cap && h <= cap) return bmp;

  const scale = Math.min(cap / w, cap / h);
  const tw = Math.max(1, Math.round(w * scale));
  const th = Math.max(1, Math.round(h * scale));

  // Downscale via canvas from the already-decoded bitmap (avoids second decode!)
  try {
    let cv = null;
    if (typeof OffscreenCanvas === 'function') {
      cv = new OffscreenCanvas(tw, th);
    } else if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
      cv = document.createElement('canvas');
      cv.width = tw;
      cv.height = th;
    }
    if (cv) {
      const ctx = cv.getContext('2d');
      if (ctx) {
        ctx.drawImage(bmp, 0, 0, tw, th);
        if (typeof bmp.close === 'function') bmp.close();
        return cv;
      }
    }
  } catch (_) {
    /* keep original bitmap */
  }
  return bmp;
}
