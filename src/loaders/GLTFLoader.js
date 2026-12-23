import { Object3D } from '../core/Object3D.js';
import { Mesh } from '../objects/Mesh.js';
import { InstancedMesh } from '../objects/InstancedMesh.js';
import { Geometry } from '../geometry/Geometry.js';
import { StandardMaterial, BasicMaterial } from '../materials/BuiltinMaterials.js';
import { convertMaterial } from '../materials/convertMaterial.js';
import { Texture } from '../textures/Texture.js';
import { Mat4 } from '../math/Mat4.js';
import { Vec3 } from '../math/Vec3.js';
import { Quat } from '../math/Quat.js';
import { Bone } from '../objects/Bone.js';
import { Skeleton } from '../objects/Skeleton.js';
import { SkinnedMesh } from '../objects/SkinnedMesh.js';
import { BufferAttribute } from '../geometry/BufferAttribute.js';
import { DirectionalLight, PointLight, SpotLight } from '../lights/Lights.js';
import {
  AnimationClip,
  VectorKeyframeTrack,
  QuaternionKeyframeTrack,
  NumberArrayKeyframeTrack,
} from '../animation/AnimationClip.js';
import { computeBounds as computeExactBounds, autoScaleObject } from '../core/autoScale.js';
import {
  GLB_STREAM_THRESHOLD_BYTES,
  openGlbRangeReader,
  buildGltfRefCounts,
  createImageBitmapCapped,
} from './stream/glbStream.js';
import {
  normalizeArchivePath,
  buildSmartResourceIndex,
  lookupArchiveResource,
  pickBestModelFile,
  extractZipFilesRecursive,
  isZipFileLike,
} from './zipModelIndex.js';

const GLB_MAGIC = 0x46546c67, CHUNK_JSON = 0x4e4f534a, CHUNK_BIN = 0x004e4942;
const COMPONENT = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const NUM = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };
const WRAP = { 33071: 'clamp', 33648: 'mirror', 10497: 'repeat' };
const SUPPORTED = [
  'KHR_materials_pbrSpecularGlossiness',
  'KHR_materials_emissive_strength',
  'KHR_materials_unlit',
  'KHR_lights_punctual',
  'EXT_texture_webp',
  'KHR_texture_transform',
  'KHR_texture_basisu',
  'KHR_draco_mesh_compression',
  'EXT_meshopt_compression',
  'EXT_mesh_gpu_instancing',
];
const PROP = { translation: 'position', rotation: 'quaternion', scale: 'scale' };

// Los colores de glTF son lineales; el motor guarda los colores en sRGB (y los pasa a lineal al dibujar).
const srgb = (c) => { c = Math.min(1, Math.max(0, c)); return c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055; };

function normalizePath(p) {
  return normalizeArchivePath(p);
}

function buildResourceIndex(files, mainFile = null) {
  return buildSmartResourceIndex(files, mainFile);
}

function detectImageMime(bytes, fallback = 'image/png') {
  if (bytes && bytes.length >= 4) {
    if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png';
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
    if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) return 'image/gif';
    if (bytes[0] === 0x42 && bytes[1] === 0x4d) return 'image/bmp';
    if (bytes.length >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[8] === 0x57 && bytes[9] === 0x45) return 'image/webp';
  }
  return fallback;
}

function decodeDataUriToArrayBuffer(uri) {
  const commaIdx = uri.indexOf(',');
  if (commaIdx < 0) throw new Error('GLTFLoader: data URI inválido.');
  const meta = uri.slice(5, commaIdx);
  const body = uri.slice(commaIdx + 1);
  if (/;base64/i.test(meta)) {
    const clean = body.replace(/\s+/g, '');
    if (typeof atob === 'function') {
      const bin = atob(clean);
      const out = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return out.buffer;
    }
    if (typeof Buffer !== 'undefined') {
      const buf = Buffer.from(clean, 'base64');
      return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    }
  }
  const decoded = decodeURIComponent(body);
  const out = new Uint8Array(decoded.length);
  for (let i = 0; i < decoded.length; i++) out[i] = decoded.charCodeAt(i) & 0xff;
  return out.buffer;
}

function parseJsonClean(rawText) {
  return JSON.parse(String(rawText || '').replace(/^\uFEFF/, '').replace(/[\0\s]+$/g, '').trim());
}

/**
 * Importador de glTF 2.0 / GLB completo para Made3D.
 * Soporta: jerarquía de nodos, mallas, instanciación GPU (`EXT_mesh_gpu_instancing`),
 * compresión Draco (`KHR_draco_mesh_compression`) y Meshopt (`EXT_meshopt_compression`),
 * texturas KTX2 (`KHR_texture_basisu`) y WebP (`EXT_texture_webp`),
 * mapas PBR (albedo, normalMap, emissiveMap, aoMap, metallicRoughnessMap),
 * transformaciones UV completas (`KHR_texture_transform` con rotación) y `TEXCOORD_1`,
 * esqueletos con GPU skinning, Morph Targets y animaciones (`translation`, `rotation`, `scale`, `weights`).
 */
export class GLTFLoader {
  constructor(opts = {}) {
    this.ktx2Loader = opts.ktx2Loader || null;
    this.dracoLoader = opts.dracoLoader || null;
    this.renderer = opts.renderer || null;
    this.autoScale = typeof opts.autoScale === 'object' ? opts.autoScale.enabled !== false : !!opts.autoScale;
    this.autoScaleOptions = {
      ...(typeof opts.autoScale === 'object' && opts.autoScale ? opts.autoScale : {}),
      ...(opts.autoScaleOptions || {}),
      ...(opts.scene ? { scene: opts.scene } : {}),
      ...(opts.targetSize !== undefined ? { targetSize: opts.targetSize } : {}),
    };
  }

  setKTX2Loader(loader) {
    this.ktx2Loader = loader || null;
    return this;
  }

  setDRACOLoader(loader) {
    this.dracoLoader = loader || null;
    return this;
  }

  // URL -> gltf (segundo argumento admite callback onProgress o un objeto de opciones)
  async load(url, onProgressOrOpts) {
    const opts = typeof onProgressOrOpts === 'object' && onProgressOrOpts ? onProgressOrOpts : {};
    const onProgress = typeof onProgressOrOpts === 'function' ? onProgressOrOpts : opts.onProgress;
    if (/\.zip(\?|#|$)/i.test(url)) {
      const { ZipLoader } = await import('./ZipLoader.js');
      const files = await new ZipLoader().load(url, { tolerateBadEntries: true });
      const main = pickBestModelFile(files, ['glb', 'gltf']);
      if (!main) throw new Error('GLTFLoader: el ZIP no contiene ningún archivo .glb o .gltf.');
      return this.loadFile(main, files.filter((f) => f !== main), opts);
    }
    const res = await fetch(url);
    if (!res.ok) throw new Error(`GLTFLoader: no se pudo cargar ${url} (${res.status})`);
    let buffer;
    if (onProgress && res.body && res.headers.get('content-length')) {
      const total = +res.headers.get('content-length'), reader = res.body.getReader(), chunks = []; let got = 0;
      for (;;) { const { done, value } = await reader.read(); if (done) break; chunks.push(value); got += value.length; onProgress(got / total); }
      const all = new Uint8Array(got); let o = 0; for (const c of chunks) { all.set(c, o); o += c.length; }
      buffer = all.buffer;
    } else buffer = await res.arrayBuffer();
    const base = url.includes('/') ? url.slice(0, url.lastIndexOf('/') + 1) : '';
    return this.parse(buffer, base, null, opts);
  }

  // Carga directa desde un archivo `.zip`
  async loadZip(fileOrBuffer, opts = {}) {
    const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : null;
    const { ZipLoader } = await import('./ZipLoader.js');
    const zl = new ZipLoader();
    const zipOpts = {
      tolerateBadEntries: true,
      ...(onProgress ? { onProgress: (r, msg, d, t) => onProgress(r * 0.4, msg, d, t) } : {}),
    };
    const files =
      fileOrBuffer instanceof ArrayBuffer || ArrayBuffer.isView(fileOrBuffer)
        ? await zl.parse(fileOrBuffer, zipOpts)
        : await extractZipFilesRecursive([fileOrBuffer], ZipLoader, zipOpts);
    const main = pickBestModelFile(files, ['glb', 'gltf']);
    if (!main) throw new Error('GLTFLoader: el ZIP no contiene ningún archivo .glb o .gltf.');
    const nextOpts = onProgress
      ? { ...opts, onProgress: (r, msg, d, t) => onProgress(0.4 + r * 0.6, msg, d, t) }
      : opts;
    return this.loadFile(main, files.filter((f) => f !== main), nextOpts);
  }

  // File/Blob (selector de archivos). Para .gltf con archivos externos pasa los demás en `extraFiles`.
  async loadFile(file, extraFiles = [], opts = {}) {
    if (await isZipFileLike(file)) {
      return this.loadZip(file, opts);
    }
    const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : null;
    const total = Number(file?.size) || 0;
    const resources = buildResourceIndex([file, ...extraFiles], file);
    const shouldTryStream =
      opts.streaming === true ||
      (opts.streaming !== false && total >= GLB_STREAM_THRESHOLD_BYTES && /\.glb$/i.test(file?.name || ''));

    // Zero-full-load streaming path for large GLB files: reads only the tiny JSON header
    // and slices individual bufferView/accessor byte ranges on demand from the File/Blob.
    if (shouldTryStream && typeof file?.slice === 'function') {
      let glbReader = null;
      try {
        glbReader = await openGlbRangeReader(file);
      } catch (err) {
        console.warn('GLTFLoader: fallback desde MegaStream a lectura completa:', err?.message || err);
        glbReader = null;
      }
      if (glbReader) {
        onProgress?.(0.06, `Modo MegaStream activo para ${file.name}…`, 0, total);
        const parseOpts = onProgress
          ? {
              ...opts,
              streaming: true,
              glbReader,
              fileSizeBytes: total,
              onProgress: (r, msg, doneB, totalB) => onProgress(0.06 + Math.max(0, Math.min(1, r)) * 0.94, msg, doneB, totalB),
            }
          : { ...opts, streaming: true, glbReader, fileSizeBytes: total };
        return this.parse(glbReader.json, '', resources, parseOpts);
      }
    }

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
          onProgress((got / total) * 0.35, `Leyendo ${file.name}…`, got, total);
          if (got < total) {
            await new Promise((r) => setTimeout(r, 0));
            lastYield = now();
          }
        }
      }
      const all = new Uint8Array(got);
      let o = 0;
      for (const c of chunks) {
        all.set(c, o);
        o += c.byteLength;
      }
      buffer = all.buffer;
    } else {
      buffer = await file.arrayBuffer();
      onProgress?.(0.35, `Leyendo ${file?.name || 'modelo'}…`, total, total);
    }
    const parseOpts = onProgress
      ? {
          ...opts,
          fileSizeBytes: total,
          onProgress: (r, msg, doneB, totalB) => onProgress(0.35 + Math.max(0, Math.min(1, r)) * 0.65, msg, doneB, totalB),
        }
      : { ...opts, fileSizeBytes: total };
    return this.parse(buffer, '', resources, parseOpts);
  }

  // data: ArrayBuffer (glb o json en bytes) | string (json) | objeto json ya parseado
  async parse(data, basePath = '', resources = null, opts = {}) {
    const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : null;
    let json, glbBin = null;
    if (data instanceof ArrayBuffer || ArrayBuffer.isView(data)) {
      const view =
        data instanceof ArrayBuffer
          ? new Uint8Array(data)
          : new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
      const dv = new DataView(view.buffer, view.byteOffset, view.byteLength);
      if (view.byteLength >= 12 && dv.getUint32(0, true) === GLB_MAGIC) {
        const declared = dv.getUint32(8, true);
        const total = Math.min(declared > 0 ? declared : view.byteLength, view.byteLength);
        let off = 12;
        while (off + 8 <= total) {
          const len = dv.getUint32(off, true), type = dv.getUint32(off + 4, true); off += 8;
          const safeLen = Math.min(len, Math.max(0, total - off));
          if (type === CHUNK_JSON && !json) json = parseJsonClean(new TextDecoder().decode(view.subarray(off, off + safeLen)));
          // Zero-copy view sobre el buffer original: evita duplicar 60MB+ en memoria.
          else if (type === CHUNK_BIN && !glbBin) glbBin = view.subarray(off, off + safeLen);
          off += len + ((4 - (len % 4)) % 4);
        }
        if (!json) throw new Error('GLTFLoader: el GLB no contiene JSON.');
      } else json = parseJsonClean(new TextDecoder().decode(view));
    } else json = typeof data === 'string' ? parseJsonClean(data) : data;

    if (!json || typeof json !== 'object' || !json.asset || String(json.asset.version).split('.')[0] !== '2') throw new Error('GLTFLoader: solo se admite glTF 2.0.');
    for (const e of json.extensionsRequired || []) if (!SUPPORTED.includes(e)) console.warn(`GLTFLoader: extensión requerida no soportada (${e}); el modelo puede verse mal o incompleto.`);
    onProgress?.(0.08, 'Analizando estructura del modelo…');
    const result = await new GLTFParser(
      json,
      glbBin,
      basePath,
      resources,
      opts.ktx2Loader || this.ktx2Loader,
      opts.dracoLoader || this.dracoLoader,
      opts.renderer || this.renderer,
      onProgress,
      {
        glbReader: opts.glbReader || null,
        streaming: Boolean(opts.streaming || opts.glbReader),
        maxTextureDim: Number(opts.maxTextureDim) || (opts.renderer && typeof opts.renderer._getMaxTextureDim === 'function' ? opts.renderer._getMaxTextureDim() : 0),
        fileSizeBytes: Number(opts.fileSizeBytes) || 0,
        preserveSourceBlobs: Boolean(opts.preserveSourceBlobs),
      }
    ).build();
    const scaleOpt = opts.autoScale !== undefined ? opts.autoScale : this.autoScale;
    const scaleEnabled = typeof scaleOpt === 'object' ? scaleOpt.enabled !== false : !!scaleOpt;
    if (scaleEnabled) {
      const merged = {
        ...this.autoScaleOptions,
        ...(typeof scaleOpt === 'object' && scaleOpt ? scaleOpt : {}),
        ...opts,
      };
      result.autoScale = autoScaleObject(result.scene, merged);
      result.bounds = computeExactBounds(result.scene);
    }
    onProgress?.(1, 'Modelo listo');
    return result;
  }
}

class GLTFParser {
  constructor(json, glbBin, basePath, resources, ktx2Loader = null, dracoLoader = null, renderer = null, onProgress = null, streamOpts = null) {
    this.json = json;
    this.glbBin = glbBin;
    this.glbReader = streamOpts?.glbReader || null;
    this.streaming = Boolean(streamOpts?.streaming || this.glbReader);
    this.maxTextureDim = Number(streamOpts?.maxTextureDim) || 0;
    this.fileSizeBytes = Number(streamOpts?.fileSizeBytes) || 0;
    this.preserveSourceBlobs = Boolean(streamOpts?.preserveSourceBlobs);
    this.base = basePath;
    this.resources = resources;
    this.ktx2Loader = ktx2Loader;
    this.dracoLoader = dracoLoader;
    this.renderer = renderer;
    this.onProgress = typeof onProgress === 'function' ? onProgress : null;
    this.cache = { buffers: {}, bufferViews: {}, images: {}, sourceBlobs: {}, textures: {}, materials: {}, geometries: {} };
    this.warned = new Set();
    const refs = this.streaming ? buildGltfRefCounts(json) : null;
    this._bvRefs = refs ? refs.bvRefs : null;
    this._imgRefs = refs ? refs.imgRefs : null;
    this._releasedBvBytes = 0;
  }

  _releaseBufferView(i) {
    if (!this._bvRefs || i === undefined || i < 0 || i >= this._bvRefs.length) return;
    this._bvRefs[i]--;
    if (this._bvRefs[i] <= 0 && this.cache.bufferViews[i]) {
      const bv = this.json.bufferViews?.[i];
      if (bv) this._releasedBvBytes += Number(bv.byteLength) || 0;
      delete this.cache.bufferViews[i];
    }
  }

  _releaseImage(i) {
    if (!this._imgRefs || i === undefined || i < 0 || i >= this._imgRefs.length) return;
    this._imgRefs[i]--;
    if (this._imgRefs[i] <= 0) {
      if (this.cache.images[i]) delete this.cache.images[i];
      if (this.cache.sourceBlobs[i]) delete this.cache.sourceBlobs[i];
    }
  }

  _isStreamedGlbBuffer(bufferIndex) {
    if (!this.glbReader) return false;
    const b = this.json.buffers?.[bufferIndex];
    return Boolean(b && b.uri === undefined);
  }

  async getKTX2Loader() {
    if (!this.ktx2Loader) {
      const { KTX2Loader } = await import('./KTX2Loader.js');
      const loader = new KTX2Loader();
      if (this.renderer) {
        try { loader.detectSupport(this.renderer); } catch (_) { /* keep default caps */ }
      }
      this.ktx2Loader = loader;
    }
    return this.ktx2Loader;
  }

  async getDRACOLoader() {
    if (!this.dracoLoader) {
      const { DRACOLoader } = await import('./DRACOLoader.js');
      this.dracoLoader = new DRACOLoader();
    }
    return this.dracoLoader;
  }

  warn(msg) { if (!this.warned.has(msg)) { this.warned.add(msg); console.warn('GLTFLoader: ' + msg); } }

  // ---------- recursos ----------
  async fetchUri(uri, opts = {}) {
    if (/^data:/i.test(uri)) return decodeDataUriToArrayBuffer(uri);
    if (this.resources) {
      const f = lookupArchiveResource(this.resources, uri, {
        allowStemFallback: Boolean(opts.preferTexture),
        preferTexture: Boolean(opts.preferTexture),
      });
      if (f) return f.arrayBuffer();
      if (!/^(https?:|blob:)/i.test(uri)) {
        throw new Error(`GLTFLoader: falta el archivo "${uri}" dentro del paquete. Verifica que el .zip incluya sus .bin y texturas.`);
      }
    }
    const res = await fetch(/^(https?:|blob:)/.test(uri) ? uri : this.base + uri);
    if (!res.ok) throw new Error(`GLTFLoader: falta el archivo "${uri}" (${res.status}). Si cargas un .gltf desde el selector, elige también sus .bin e imágenes (o comprímelo en .zip).`);
    return res.arrayBuffer();
  }

  buffer(i) {
    return (this.cache.buffers[i] ||= (async () => {
      const b = this.json.buffers[i];
      if (b.uri === undefined) { if (!this.glbBin) throw new Error('GLTFLoader: buffer sin datos.'); return this.glbBin; }
      return new Uint8Array(await this.fetchUri(b.uri));
    })());
  }

  _asU8(bufOrView) {
    if (bufOrView instanceof Uint8Array) return bufOrView;
    if (bufOrView instanceof ArrayBuffer) return new Uint8Array(bufOrView);
    return new Uint8Array(bufOrView.buffer, bufOrView.byteOffset, bufOrView.byteLength);
  }

  bufferViewBytes(i) {
    const load = async () => {
      const bv = this.json.bufferViews?.[i];
      if (!bv) throw new Error(`GLTFLoader: bufferView ${i} no existe.`);
      const mc = bv.extensions && bv.extensions.EXT_meshopt_compression;
      if (mc) {
        const { decodeMeshopt } = await import('../libs/made-optimize/made_optimize.js');
        const mcOff = mc.byteOffset || 0;
        const mcLen = mc.byteLength || 0;
        let src;
        if (this._isStreamedGlbBuffer(mc.buffer)) {
          src = await this.glbReader.readRange(mcOff, mcLen);
        } else {
          const bufU8 = this._asU8(await this.buffer(mc.buffer));
          src = bufU8.subarray(mcOff, mcLen > 0 ? mcOff + mcLen : bufU8.byteLength);
        }
        const decoded = await decodeMeshopt(src, mc.count, mc.byteStride, mc.mode, mc.filter || 'NONE');
        return decoded instanceof Uint8Array ? decoded : new Uint8Array(decoded);
      }
      if (this._isStreamedGlbBuffer(bv.buffer)) {
        const off = bv.byteOffset || 0;
        const len = bv.byteLength !== undefined ? bv.byteLength : Math.max(0, this.glbReader.binLength - off);
        return this.glbReader.readRange(off, len);
      }
      const bufU8 = this._asU8(await this.buffer(bv.buffer));
      const off = bv.byteOffset || 0;
      const len = bv.byteLength !== undefined ? bv.byteLength : Math.max(0, bufU8.byteLength - off);
      return bufU8.subarray(off, off + len);
    };
    // Avoid pinning huge single-use slices inside cache during streaming mode
    if (this._bvRefs && this._bvRefs[i] <= 1) {
      return load();
    }
    return (this.cache.bufferViews[i] ||= load());
  }

  // Lee un accessor a un TypedArray propio (resuelve stride/offset y Meshopt).
  async accessor(i) {
    const a = this.json.accessors?.[i];
    const T = a && COMPONENT[a.componentType];
    const n = a && NUM[a.type];
    if (!a || !T || !n) throw new Error(`GLTFLoader: accessor ${i} inválido o incompleto.`);
    let out = null;
    if (a.bufferView !== undefined) {
      const bv = this.json.bufferViews?.[a.bufferView];
      if (!bv) throw new Error(`GLTFLoader: bufferView ${a.bufferView} del accessor ${i} no existe.`);
      const mc = bv.extensions && bv.extensions.EXT_meshopt_compression;
      const elem = n * T.BYTES_PER_ELEMENT;
      if (mc) {
        out = new T(a.count * n);
        const src = this._asU8(await this.bufferViewBytes(a.bufferView));
        const offset = a.byteOffset || 0;
        const stride = mc.byteStride || elem;
        if (stride === elem) {
          new Uint8Array(out.buffer).set(src.subarray(offset, offset + a.count * elem));
        } else {
          const dst = new Uint8Array(out.buffer);
          for (let k = 0; k < a.count; k++) dst.set(src.subarray(offset + k * stride, offset + k * stride + elem), k * elem);
        }
        this._releaseBufferView(a.bufferView);
      } else if (this._isStreamedGlbBuffer(bv.buffer)) {
        const offset = (bv.byteOffset || 0) + (a.byteOffset || 0);
        const stride = bv.byteStride || elem;
        if (stride === elem) {
          const raw = await this.glbReader.readRange(offset, a.count * elem);
          if (raw.byteLength >= a.count * elem && raw.byteOffset % T.BYTES_PER_ELEMENT === 0) {
            out = new T(raw.buffer, raw.byteOffset, a.count * n);
          } else {
            out = new T(a.count * n);
            new Uint8Array(out.buffer).set(raw.subarray(0, Math.min(raw.byteLength, a.count * elem)));
          }
        } else {
          const spanLen = a.count > 0 ? (a.count - 1) * stride + elem : 0;
          const src = await this.glbReader.readRange(offset, spanLen);
          out = new T(a.count * n);
          const dst = new Uint8Array(out.buffer);
          for (let k = 0; k < a.count; k++) dst.set(src.subarray(k * stride, k * stride + elem), k * elem);
        }
        this._releaseBufferView(a.bufferView);
      } else {
        out = new T(a.count * n);
        const src = this._asU8(await this.buffer(bv.buffer));
        const offset = (bv.byteOffset || 0) + (a.byteOffset || 0), stride = bv.byteStride || elem;
        if (stride === elem) new Uint8Array(out.buffer).set(src.subarray(offset, offset + a.count * elem));
        else {
          const dst = new Uint8Array(out.buffer);
          for (let k = 0; k < a.count; k++) dst.set(src.subarray(offset + k * stride, offset + k * stride + elem), k * elem);
        }
        this._releaseBufferView(a.bufferView);
      }
    } else {
      out = new T(a.count * n);
    }
    if (a.sparse) this.warn('accessors dispersos (sparse) no soportados; se ignoran sus cambios.');
    return { array: out, itemSize: n, count: a.count, componentType: a.componentType, normalized: !!a.normalized };
  }

  toFloat({ array, componentType, normalized }) {
    if (componentType === 5126) return array;
    const f = new Float32Array(array.length);
    const div = normalized ? { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535, 5125: 4294967295 }[componentType] : 1;
    const signed = componentType === 5120 || componentType === 5122;
    for (let k = 0; k < array.length; k++) f[k] = normalized && signed ? Math.max(array[k] / div, -1) : array[k] / div;
    return f;
  }

  // ---------- texturas ----------
  async image(i) {
    const load = async () => {
      const d = this.json.images?.[i];
      if (!d) return null;
      let blob;
      if (d.uri !== undefined) {
        try {
          const raw = await this.fetchUri(d.uri, { preferTexture: true });
          const bytes = new Uint8Array(raw);
          const mime = detectImageMime(bytes, d.mimeType || mimeFromName(d.uri));
          blob = new Blob([bytes], { type: mime });
        } catch (err) {
          this.warn(`no se pudo cargar la textura "${d.uri}": ${err?.message || err}`);
          return null;
        }
      } else if (d.bufferView !== undefined && this.json.bufferViews?.[d.bufferView]) {
        const bv = this.json.bufferViews[d.bufferView];
        if (this.glbReader && this._isStreamedGlbBuffer(bv.buffer)) {
          blob = this.glbReader.sliceBlob(bv.byteOffset || 0, bv.byteLength || 0, d.mimeType || 'image/png');
          this._releaseBufferView(d.bufferView);
        } else {
          try {
            const rawBytes = await this.bufferViewBytes(d.bufferView);
            const mime = detectImageMime(rawBytes, d.mimeType || 'image/png');
            blob = new Blob([rawBytes], { type: mime });
          } catch (err) {
            this.warn(`no se pudo leer la textura embebida ${i}: ${err?.message || err}`);
            return null;
          }
          this._releaseBufferView(d.bufferView);
        }
      } else {
        this.warn(`imagen ${i} sin uri ni bufferView válido.`);
        return null;
      }
      if (this.preserveSourceBlobs && blob) {
        this.cache.sourceBlobs[i] = blob;
      }
      if (typeof createImageBitmap === 'function') {
        try {
          if (this.maxTextureDim > 0 && (this.streaming || this.preserveSourceBlobs)) {
            const capped = await createImageBitmapCapped(blob, this.maxTextureDim);
            if (capped) return capped;
          }
          try { return await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); }
          catch (_) { return await createImageBitmap(blob); }
        } catch (err) {
          // Algunos WebViews/formatos fallan en createImageBitmap pero cargan con <img>.
          this.warn(`createImageBitmap falló para textura ${i}, intentando fallback Image: ${err?.message || err}`);
        }
      }
      if (typeof Image === 'function' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
        const url = URL.createObjectURL(blob), img = new Image();
        try {
          await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
          return img;
        } catch (err) {
          this.warn(`no se pudo decodificar la textura ${i}: ${err?.message || err}`);
          return null;
        } finally {
          URL.revokeObjectURL(url);
        }
      }
      this.warn(`no hay decodificador de imagen disponible para textura ${i}.`);
      return null;
    };
    if (this._imgRefs && this._imgRefs[i] <= 1) {
      return load();
    }
    return (this.cache.images[i] ||= load());
  }

  async texture(info, colorSpace = 'srgb') {
    if (!info) return null;
    const baseTexCoord = info.texCoord ?? 0;
    const tt = info.extensions && info.extensions.KHR_texture_transform;
    const base = await this.baseTexture(info.index, colorSpace);
    if (!base) return null;
    const finalTexCoord = tt && tt.texCoord !== undefined ? tt.texCoord : baseTexCoord;
    if (!tt && finalTexCoord === base.texCoord) return base;
    if (finalTexCoord > 1) this.warn('solo se admiten TEXCOORD_0 y TEXCOORD_1.');

    const key = info.index + '|' + colorSpace + '|' + finalTexCoord + '|' + JSON.stringify(tt || null);
    return (this.cache.textures[key] ||= (() => {
      const t = base.clone();
      t.texCoord = finalTexCoord > 0 ? 1 : 0;
      if (tt) {
        if (tt.offset) t.offset.set(tt.offset[0], tt.offset[1]);
        if (tt.scale) t.repeat.set(tt.scale[0], tt.scale[1]);
        if (tt.rotation !== undefined) t.rotation = tt.rotation;
      }
      return t;
    })());
  }

  baseTexture(index, colorSpace) {
    const key = index + ':' + colorSpace;
    return (this.cache.textures[key] ||= (async () => {
      const t = this.json.textures?.[index];
      if (!t) return null;
      const ext = t.extensions || {};
      const basisu = ext.KHR_texture_basisu;
      const src = t.source ?? (ext.EXT_texture_webp && ext.EXT_texture_webp.source);
      const s = (t.sampler !== undefined && this.json.samplers?.[t.sampler]) || {};
      const mipmapMin = s.minFilter === undefined || ![9728, 9729].includes(s.minFilter);
      const wrapS = WRAP[s.wrapS] || 'repeat';
      const wrapT = WRAP[s.wrapT] || 'repeat';
      const magFilter = s.magFilter === 9728 ? 'nearest' : 'linear';
      const minFilter = s.minFilter === 9728 ? 'nearest' : s.minFilter === 9729 ? 'linear' : mipmapMin ? 'linear-mipmap' : 'linear';

      if (src === undefined && basisu && basisu.source !== undefined) {
        const d = this.json.images?.[basisu.source];
        if (!d) { this.warn(`imagen KTX2 ${basisu.source} no existe.`); return null; }
        let bytes;
        try {
          bytes = d.uri !== undefined ? await this.fetchUri(d.uri, { preferTexture: true }) : await this.bufferViewBytes(d.bufferView);
          const ktx2 = await this.getKTX2Loader();
          const tex = await ktx2.parse(bytes, {
            colorSpace,
            wrapS,
            wrapT,
            magFilter,
            minFilter,
          });
          if (tex) {
            tex.name = t.name || d.name || '';
            return tex;
          }
        } catch (err) {
          this.warn(`no se pudo cargar la textura KTX2 "${d.uri || basisu.source}": ${err?.message || err}`);
          return null;
        }
      }

      if (src === undefined) { this.warn('textura sin imagen soportada.'); return null; }
      const img = await this.image(src);
      const srcBlob = this.preserveSourceBlobs ? (this.cache.sourceBlobs[src] || null) : null;
      this._releaseImage(src);
      if (!img) return null;
      const tex = new Texture(img, {
        flipY: false,                       // glTF: el origen de la imagen es arriba-izquierda
        colorSpace,
        wrapS, wrapT, magFilter, minFilter,
      });
      if (srcBlob) {
        tex._sourceBlob = srcBlob;
        if (this.maxTextureDim > 0) tex._sourceBlobMaxDim = this.maxTextureDim;
      }
      tex.name = t.name || '';
      return tex;
    })());
  }

  // ---------- materiales ----------
  async material(i) {
    if (i === undefined || !this.json.materials?.[i]) {
      if (!this.cache.defaultMat) {
        this.cache.defaultMat = new StandardMaterial({ color: 0xcccccc });
        this.cache.defaultMat.userData = { isLoaderDefault: true };
      }
      return this.cache.defaultMat;
    }
    return (this.cache.materials[i] ||= (async () => {
      const d = this.json.materials[i], ext = d.extensions || {};
      // KHR_materials_pbrSpecularGlossiness (modelos antiguos): el color difuso pasa a ser el color base y
      // la glossiness (1 - rugosidad) se aproxima al flujo metálico, para que no se pierda la textura.
      const sg = !d.pbrMetallicRoughness ? ext.KHR_materials_pbrSpecularGlossiness : null;
      const p = d.pbrMetallicRoughness || (sg
        ? {
            baseColorFactor: sg.diffuseFactor,
            baseColorTexture: sg.diffuseTexture,
            metallicFactor: 0,
            roughnessFactor: 1 - (sg.glossinessFactor ?? 1),
          }
        : {});
      const unlit = !!ext.KHR_materials_unlit;
      const hasPbr = !!d.pbrMetallicRoughness || !!sg;
      const m = unlit
        ? new BasicMaterial()
        : new StandardMaterial({
            roughness: p.roughnessFactor ?? 1,
            metalness: hasPbr ? (p.metallicFactor ?? 1) : 0,
          });
      m.name = d.name || '';
      const bc = Array.isArray(p.baseColorFactor) ? p.baseColorFactor : [1, 1, 1, 1];
      m.color.set(srgb(bc[0] ?? 1), srgb(bc[1] ?? 1), srgb(bc[2] ?? 1));
      const mode = d.alphaMode || 'OPAQUE';
      m.opacity = mode === 'OPAQUE' ? 1 : (bc[3] ?? 1);
      m.map = await this.texture(p.baseColorTexture, 'srgb');
      if (d.extras?.made3dSoftCutout) {
        m.softCutout = true;
        m.transparent = false;
        m.alphaTest = d.alphaCutoff ?? 0.5;
      } else if (mode === 'BLEND') m.transparent = true;                   // (no escribe profundidad)
      else if (mode === 'MASK') m.alphaTest = d.alphaCutoff ?? 0.5;
      m.side = d.doubleSided ? 'double' : 'front';

      if (!unlit) {
        const rough = p.roughnessFactor ?? 1;
        if (rough < 0.95 && !m.hasPbr) {
          m.shininess = Math.round((1 - rough) * (1 - rough) * 90) + 4;
          m.specular = 0.6;
        }
        const e = Array.isArray(d.emissiveFactor) ? d.emissiveFactor : [0, 0, 0], k = ext.KHR_materials_emissive_strength ? ext.KHR_materials_emissive_strength.emissiveStrength ?? 1 : 1;
        m.emissive.set(srgb((e[0] ?? 0) * k), srgb((e[1] ?? 0) * k), srgb((e[2] ?? 0) * k));

        if (d.normalTexture) {
          m.normalMap = await this.texture(d.normalTexture, 'linear');
          if (d.normalTexture.scale !== undefined) {
            m.normalScale.set(d.normalTexture.scale, d.normalTexture.scale);
          }
        }
        if (d.emissiveTexture) {
          m.emissiveMap = await this.texture(d.emissiveTexture, 'srgb');
        }
        if (p.metallicRoughnessTexture) {
          m.metallicRoughnessMap = await this.texture(p.metallicRoughnessTexture, 'linear');
        }
        if (d.occlusionTexture) {
          m.aoMap = await this.texture(d.occlusionTexture, 'linear');
          if (d.occlusionTexture.strength !== undefined) {
            m.aoMapIntensity = d.occlusionTexture.strength;
          }
        }
      }
      return m;
    })());
  }

  // ---------- geometría ----------
  async primitive(meshIdx, primIdx) {
    const key = meshIdx + ':' + primIdx;
    return (this.cache.geometries[key] ||= (async () => {
      const prim = this.json.meshes?.[meshIdx]?.primitives?.[primIdx];
      if (!prim) return null;
      const at = prim.attributes || {};
      const dracoExt = prim.extensions && prim.extensions.KHR_draco_mesh_compression;
      const mode = prim.mode ?? 4;
      if (![4, 5, 6].includes(mode)) { this.warn('solo se admiten triángulos (modo ' + mode + ' ignorado).'); return null; }

      let g = null;
      if (dracoExt) {
        const accessorsInfo = {};
        for (const attrName of Object.keys(dracoExt.attributes || {})) {
          if (at[attrName] !== undefined && this.json.accessors?.[at[attrName]]) {
            accessorsInfo[attrName] = this.json.accessors[at[attrName]];
          }
        }
        try {
          const rawDraco = await this.bufferViewBytes(dracoExt.bufferView);
          const draco = await this.getDRACOLoader();
          g = await draco.decodeGeometry(rawDraco, dracoExt.attributes, accessorsInfo);
          this._releaseBufferView(dracoExt.bufferView);
          if (g && g.attributes.color) {
            const c = g.attributes.color;
            const f = c.array;
            for (let k = 0; k < f.length; k += c.itemSize) {
              f[k] = srgb(f[k]); f[k + 1] = srgb(f[k + 1]); f[k + 2] = srgb(f[k + 2]);
            }
            c.needsUpdate = true;
          }
        } catch (err) {
          // Si el GLB incluye accessors sin comprimir como respaldo, intentar leerlos antes de fallar.
          const hasFallbackPos = at.POSITION !== undefined && this.json.accessors?.[at.POSITION]?.bufferView !== undefined;
          if (!hasFallbackPos) throw err;
          this.warn(`falló Draco en malla ${meshIdx}:${primIdx}, usando atributos sin comprimir: ${err?.message || err}`);
          g = null;
        }
      }
      if (!g) {
        if (at.POSITION === undefined) return null;
        g = new Geometry();
        const pos = await this.accessor(at.POSITION);
        g.setAttribute('position', this.toFloat(pos), 3);
        if (at.NORMAL !== undefined) g.setAttribute('normal', this.toFloat(await this.accessor(at.NORMAL)), 3);
        if (at.TEXCOORD_0 !== undefined) g.setAttribute('uv', this.toFloat(await this.accessor(at.TEXCOORD_0)), 2);
        if (at.TEXCOORD_1 !== undefined) g.setAttribute('uv1', this.toFloat(await this.accessor(at.TEXCOORD_1)), 2);
        if (at.COLOR_0 !== undefined) {
          const c = await this.accessor(at.COLOR_0), f = this.toFloat(c).slice();
          for (let k = 0; k < f.length; k += c.itemSize) { f[k] = srgb(f[k]); f[k + 1] = srgb(f[k + 1]); f[k + 2] = srgb(f[k + 2]); }
          g.setAttribute('color', f, c.itemSize);
        }
        if (at.JOINTS_0 !== undefined && at.WEIGHTS_0 !== undefined) {
          const j = await this.accessor(at.JOINTS_0), w = this.toFloat(await this.accessor(at.WEIGHTS_0)).slice();
          const jArr = j.array;
          const pairLen = Math.min(jArr.length, w.length);
          const ji = new Float32Array(pairLen);
          for (let k = 0; k < pairLen; k++) {
            const val = jArr[k];
            ji[k] = Number.isFinite(val) && val >= 0 ? Math.round(val) : 0;
          }
          const ww = w.length === pairLen ? w : w.subarray(0, pairLen);
          for (let k = 0; k + 3 < ww.length; k += 4) {   // los pesos deben sumar 1
            for (let c = 0; c < 4; c++) {
              const v = ww[k + c];
              ww[k + c] = Number.isFinite(v) && v > 0 ? v : 0;
            }
            const sum = ww[k] + ww[k + 1] + ww[k + 2] + ww[k + 3];
            if (sum > 0 && Math.abs(sum - 1) > 1e-4) { ww[k] /= sum; ww[k + 1] /= sum; ww[k + 2] /= sum; ww[k + 3] /= sum; }
          }
          g.setAttribute('skinIndex', ji, 4); g.setAttribute('skinWeight', ww, 4);
          if (at.JOINTS_1 !== undefined) this.warn('solo se usan 4 influencias de hueso por vértice.');
        }
        let idx = prim.indices !== undefined ? (await this.accessor(prim.indices)).array : null;
        if (mode !== 4) {
          const src = idx || Uint32Array.from({ length: pos.count }, (_, k) => k), t = [];
          if (mode === 5) for (let k = 0; k + 2 < src.length; k++) t.push(...(k % 2 ? [src[k + 1], src[k], src[k + 2]] : [src[k], src[k + 1], src[k + 2]]));
          else for (let k = 1; k + 1 < src.length; k++) t.push(src[0], src[k], src[k + 1]);
          idx = t.length >= 3 ? t : null;
        }
        if (idx && idx.length > 0) g.setIndex(idx);  // sin índices se dibuja tal cual (3 vértices = 1 triángulo)
      }

      if (!g || !g.attributes?.position || g.attributes.position.count === 0) return null;

      if (Array.isArray(prim.targets) && prim.targets.length > 0) {
        for (const t of prim.targets) {
          if (t.POSITION !== undefined) {
            const pArr = this.toFloat(await this.accessor(t.POSITION));
            g.morphAttributes.position.push(new BufferAttribute(pArr, 3));
          }
          if (t.NORMAL !== undefined) {
            const nArr = this.toFloat(await this.accessor(t.NORMAL));
            g.morphAttributes.normal.push(new BufferAttribute(nArr, 3));
          }
        }
      }

      if (!g.attributes.normal) g.computeNormals();  // glTF pide sombreado plano si no hay normales
      g.ensureOutwardWinding({ hadExplicitNormals: at.NORMAL !== undefined });
      return g;
    })());
  }

  // ---------- nodos, esqueletos y animaciones ----------
  makeNodes() {
    const nodesDef = this.json.nodes || [], joints = new Set(), used = new Set();
    const punctualLights = this.json.extensions?.KHR_lights_punctual?.lights || [];
    for (const sk of this.json.skins || []) for (const n of sk?.joints || []) joints.add(n);
    const nodes = nodesDef.map((d, i) => {
      const lightExt = d.extensions && d.extensions.KHR_lights_punctual;
      const lightDef = lightExt && lightExt.light !== undefined ? punctualLights[lightExt.light] : null;
      let obj;
      if (joints.has(i)) {
        obj = new Bone();
      } else if (lightDef) {
        const col = Array.isArray(lightDef.color) ? lightDef.color : [1, 1, 1];
        const intensity = lightDef.intensity ?? 1;
        if (lightDef.type === 'directional') {
          obj = new DirectionalLight(0xffffff, intensity);
          obj.position.set(0, 0, 0);
          obj.target.set(0, 0, -1);
        } else if (lightDef.type === 'spot') {
          const outer = lightDef.spot?.outerConeAngle ?? Math.PI / 4;
          const inner = lightDef.spot?.innerConeAngle ?? 0;
          const penumbra = outer > 1e-5 ? Math.max(0, Math.min(1, 1 - inner / outer)) : 0;
          obj = new SpotLight(0xffffff, intensity, lightDef.range ?? 0, outer, penumbra, 2);
          obj.quaternion.set(0, 0, 0, 1);
        } else {
          obj = new PointLight(0xffffff, intensity, lightDef.range ?? 0, 2);
          obj.position.set(0, 0, 0);
        }
        obj.color.set(srgb(col[0] ?? 1), srgb(col[1] ?? 1), srgb(col[2] ?? 1));
      } else {
        obj = new Object3D();
      }
      const orig = d.name || lightDef?.name || 'node' + i;
      let name = orig.replace(/[./]/g, '_');          // el mixer parte los nombres de pista por '.' y '/'
      if (used.has(name)) name += '_' + i;            // nombres únicos: las animaciones se enlazan por nombre
      used.add(name); obj.name = name; obj.userData.gltfName = orig;
      if (d.matrix) { const m = new Mat4(); m.elements.set(d.matrix); m.decompose(obj.position, obj.quaternion, obj.scale); }
      else {
        if (d.translation) obj.position.set(...d.translation);
        if (d.rotation) obj.quaternion.set(...d.rotation);
        if (d.scale) obj.scale.set(...d.scale);
      }
      return obj;
    });
    nodesDef.forEach((d, i) => { for (const c of d.children || []) if (nodes[c]) nodes[i].add(nodes[c]); });
    return nodes;
  }

  async animations(nodes) {
    const clips = [];
    for (const [ai, a] of (this.json.animations || []).entries()) {
      const clip = new AnimationClip(a.name || 'animacion' + ai);
      for (const ch of a.channels || []) {
        if (!ch || !ch.target || ch.target.node === undefined) continue;
        const path = ch.target.path, node = nodes[ch.target.node], s = a.samplers && a.samplers[ch.sampler];
        if (!node || !s) continue;
        if (path === 'weights') {
          const times = this.toFloat(await this.accessor(s.input));
          let values = this.toFloat(await this.accessor(s.output)), t = times, interp = 'linear';
          const nKeys = times.length || 1;
          const mult = s.interpolation === 'CUBICSPLINE' ? 3 : 1;
          const morphCount = Math.max(1, Math.round(values.length / (nKeys * mult)));
          if (s.interpolation === 'STEP') interp = 'step';
          else if (s.interpolation === 'CUBICSPLINE') ({ times: t, values } = bakeCubic(times, values, morphCount, false));

          const morphMeshes = node.children.filter((c) => c.isMesh && c.morphTargetInfluences?.length);
          if (morphMeshes.length) {
            for (const mm of morphMeshes) {
              const track = new NumberArrayKeyframeTrack(mm.name + '.morphTargetInfluences', t, values, morphCount, interp);
              track.target = mm;
              track.property = 'morphTargetInfluences';
              clip.addTrack(track);
            }
          } else {
            clip.addTrack(new NumberArrayKeyframeTrack(node.name + '.weights', t, values, morphCount, interp));
          }
          continue;
        }
        if (!PROP[path]) continue;
        const times = this.toFloat(await this.accessor(s.input));
        let values = this.toFloat(await this.accessor(s.output)), t = times, interp = 'linear';
        const size = path === 'rotation' ? 4 : 3;
        if (s.interpolation === 'STEP') interp = 'step';
        else if (s.interpolation === 'CUBICSPLINE') ({ times: t, values } = bakeCubic(times, values, size, path === 'rotation'));
        const prop = PROP[path], name = node.name + '.' + prop;
        clip.addTrack(path === 'rotation' ? new QuaternionKeyframeTrack(name, t, values, interp) : new VectorKeyframeTrack(name, t, values, interp));
      }
      clips.push(clip);
    }
    return clips;
  }

  async build() {
    const j = this.json, nodes = this.makeNodes();
    const scenes = (j.scenes || []).map((sd) => {
      const root = new Object3D(); root.name = sd.name || 'scene';
      for (const n of sd.nodes || []) if (nodes[n]) root.add(nodes[n]);
      root.updateMatrixWorld();
      return root;
    });
    // esqueletos (necesitan la jerarquía ya armada)
    const skeletons = [];
    for (const sk of j.skins || []) {
      const rawJoints = sk.joints || [];
      const joints = [];
      const validIdx = [];
      for (let k = 0; k < rawJoints.length; k++) {
        const bone = nodes[rawJoints[k]];
        if (bone) {
          joints.push(bone);
          validIdx.push(k);
        }
      }
      let ibm = null;
      if (sk.inverseBindMatrices !== undefined && joints.length) {
        const arr = (await this.accessor(sk.inverseBindMatrices)).array;
        ibm = validIdx.map((k) => {
          const m = new Mat4();
          if ((k + 1) * 16 <= arr.length) m.elements.set(arr.subarray(k * 16, k * 16 + 16));
          return m;
        });
      }
      const s = new Skeleton(joints, ibm); s.name = sk.name || '';
      skeletons.push(s);
    }
    // mallas (incluye EXT_mesh_gpu_instancing y morph targets)
    const matColorUsage = new Map();
    const matVariants = new Map();
    const resolvePrimitiveMat = (baseMat, hasColor) => {
      if (!baseMat) return baseMat;
      if (!matColorUsage.has(baseMat)) {
        matColorUsage.set(baseMat, hasColor);
        if (hasColor) baseMat.vertexColors = true;
        return baseMat;
      }
      if (matColorUsage.get(baseMat) === hasColor) return baseMat;
      let variants = matVariants.get(baseMat);
      if (!variants) {
        variants = new Map();
        matVariants.set(baseMat, variants);
      }
      let cloned = variants.get(hasColor);
      if (!cloned) {
        cloned = typeof baseMat.clone === 'function'
          ? baseMat.clone({ vertexColors: hasColor })
          : convertMaterial(baseMat);
        cloned.vertexColors = hasColor;
        variants.set(hasColor, cloned);
      }
      return cloned;
    };

    const totalMeshNodes = (j.nodes || []).reduce((acc, nd) => acc + (nd && nd.mesh !== undefined ? 1 : 0), 0);
    let doneMeshNodes = 0;
    const nowMesh = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
    let lastMeshYield = nowMesh();
    for (const [i, d] of (j.nodes || []).entries()) {
      if (d.mesh === undefined) continue;
      doneMeshNodes++;
      const md = j.meshes?.[d.mesh];
      if (!md || !Array.isArray(md.primitives)) continue;
      if (this.onProgress && totalMeshNodes > 0) {
        const t = nowMesh();
        if (doneMeshNodes === 1 || doneMeshNodes === totalMeshNodes || t - lastMeshYield >= 40) {
          const r = 0.1 + 0.8 * (doneMeshNodes / totalMeshNodes);
          this.onProgress(r, `Cargando malla ${doneMeshNodes}/${totalMeshNodes}: ${md?.name || ''}`);
          if (doneMeshNodes < totalMeshNodes) {
            await new Promise((res) => setTimeout(res, 0));
            lastMeshYield = nowMesh();
          }
        }
      }
      const instExt = d.extensions && d.extensions.EXT_mesh_gpu_instancing;
      let instData = null;
      if (instExt && instExt.attributes) {
        const ia = instExt.attributes;
        const tr = ia.TRANSLATION !== undefined ? await this.accessor(ia.TRANSLATION) : null;
        const ro = ia.ROTATION !== undefined ? await this.accessor(ia.ROTATION) : null;
        const sc = ia.SCALE !== undefined ? await this.accessor(ia.SCALE) : null;
        const count = tr ? tr.count : ro ? ro.count : sc ? sc.count : 0;
        if (count > 0) {
          instData = {
            count,
            t: tr ? this.toFloat(tr) : null,
            r: ro ? this.toFloat(ro) : null,
            s: sc ? this.toFloat(sc) : null,
          };
        }
      }

      for (let p = 0; p < md.primitives.length; p++) {
        const geo = await this.primitive(d.mesh, p);
        if (!geo) continue;
        const baseMat = await this.material(md.primitives[p].material);
        const mat = resolvePrimitiveMat(baseMat, Boolean(geo.attributes.color));

        let mesh;
        if (instData) {
          mesh = new InstancedMesh(geo, mat, instData.count);
          const pos = new Vec3();
          const quat = new Quat();
          const scl = new Vec3(1, 1, 1);
          for (let k = 0; k < instData.count; k++) {
            if (instData.t) pos.set(instData.t[k * 3], instData.t[k * 3 + 1], instData.t[k * 3 + 2]);
            else pos.set(0, 0, 0);
            if (instData.r) quat.set(instData.r[k * 4], instData.r[k * 4 + 1], instData.r[k * 4 + 2], instData.r[k * 4 + 3]).normalize();
            else quat.set(0, 0, 0, 1);
            if (instData.s) scl.set(instData.s[k * 3], instData.s[k * 3 + 1], instData.s[k * 3 + 2]);
            else scl.set(1, 1, 1);
            mesh.setTransformAt(k, pos, quat, scl);
          }
          mesh.commit();
        } else {
          const skin = d.skin !== undefined ? skeletons[d.skin] : null;
          const skinned = !!(skin && skin.bones.length && geo.attributes.skinIndex && geo.attributes.skinWeight);
          let targetGeo = geo;
          if (skinned) {
            if (targetGeo._boundSkin && targetGeo._boundSkin !== skin && typeof targetGeo.clone === 'function') {
              targetGeo = targetGeo.clone();
            }
            targetGeo._boundSkin = skin;
            const siAttr = targetGeo.attributes.skinIndex;
            const swAttr = targetGeo.attributes.skinWeight;
            const siArr = siAttr.array;
            const swArr = swAttr.array;
            const maxBone = skin.bones.length - 1;
            const nV = Math.min((siArr.length / 4) | 0, (swArr.length / 4) | 0);
            let sanitized = false;
            for (let v = 0; v < nV; v++) {
              const b4 = v * 4;
              let sum = 0;
              for (let c = 0; c < 4; c++) {
                let bi = Math.round(siArr[b4 + c]);
                if (!Number.isFinite(bi) || bi < 0 || bi > maxBone) {
                  bi = Math.max(0, Math.min(maxBone, Number.isFinite(bi) ? bi : 0));
                  siArr[b4 + c] = bi;
                  swArr[b4 + c] = 0;
                  sanitized = true;
                }
                const wt = swArr[b4 + c];
                if (!Number.isFinite(wt) || wt <= 0) {
                  if (wt !== 0) { swArr[b4 + c] = 0; sanitized = true; }
                } else {
                  sum += wt;
                }
              }
              if (sum <= 1e-5) {
                siArr[b4] = 0;
                swArr[b4] = 1;
                siArr[b4 + 1] = siArr[b4 + 2] = siArr[b4 + 3] = 0;
                swArr[b4 + 1] = swArr[b4 + 2] = swArr[b4 + 3] = 0;
                sanitized = true;
              } else if (Math.abs(sum - 1) > 1e-4) {
                const invSum = 1 / sum;
                swArr[b4] *= invSum;
                swArr[b4 + 1] *= invSum;
                swArr[b4 + 2] *= invSum;
                swArr[b4 + 3] *= invSum;
                sanitized = true;
              }
            }
            if (sanitized) {
              siAttr.needsUpdate = true;
              swAttr.needsUpdate = true;
            }
          }
          mesh = skinned ? new SkinnedMesh(targetGeo, mat).bind(skin) : new Mesh(targetGeo, mat);
        }

        const morphCount = geo.morphAttributes.position ? geo.morphAttributes.position.length : 0;
        if (morphCount > 0) {
          const weights = d.weights || md.weights || [];
          mesh.morphTargetInfluences = Array.from({ length: morphCount }, (_, k) => weights[k] ?? 0);
          if (md.extras && Array.isArray(md.extras.targetNames)) {
            md.extras.targetNames.forEach((tn, k) => {
              if (k < morphCount) mesh.morphTargetDictionary[tn] = k;
            });
          }
        }

        mesh.name = (md.name || 'mesh' + d.mesh) + (md.primitives.length > 1 ? '_' + p : '');
        mesh.castShadow = true;
        nodes[i].add(mesh);
      }
    }
    const scene = scenes[j.scene ?? 0] || scenes[0] || new Object3D();
    scene.updateMatrixWorld();
    for (let i = 0; i < nodes.length; i++) {
      const obj = nodes[i];
      if (!obj || !obj.isDirectionalLight) continue;
      const e = obj.matrixWorld.elements;
      const fx = -e[8], fy = -e[9], fz = -e[10];
      const len = Math.hypot(fx, fy, fz) || 1;
      const rawDist = j.nodes?.[i]?.extras?.made3dTargetDistance;
      const dist = Number(rawDist) > 0 ? Number(rawDist) : 1;
      obj.target.set(
        e[12] + (fx / len) * dist,
        e[13] + (fy / len) * dist,
        e[14] + (fz / len) * dist
      );
    }
    const animations = await this.animations(nodes);
    const readerStats = this.glbReader ? this.glbReader.getStats() : null;
    const megaStats = {
      streamed: Boolean(this.streaming),
      fileSizeBytes: this.fileSizeBytes || readerStats?.fileSize || 0,
      bytesReadFromSlices: readerStats?.bytesRead || 0,
      sliceReadCalls: readerStats?.readCalls || 0,
      releasedCacheBytes: this._releasedBvBytes,
    };
    // Release transient loader caches immediately so peak RAM drops as soon as the scene is built.
    this.cache.buffers = {};
    this.cache.bufferViews = {};
    this.cache.images = {};
    this.cache.geometries = {};
    this.glbBin = null;
    if (this.glbReader && typeof this.glbReader.releaseCache === 'function') {
      this.glbReader.releaseCache();
    }
    this.glbReader = null;
    return { scene, scenes, asset: j.asset, json: j, animations, skeletons, nodes, bounds: computeExactBounds(scene), megaStats };
  }
}

// CUBICSPLINE → keyframes lineales densos (el motor interpola en lineal, escalón o suave).
// Los valores vienen como [tangente de entrada, valor, tangente de salida] por keyframe.
function bakeCubic(times, values, size, quat, steps = 4) {
  const n = times.length, stride = size * 3;
  const outT = [], outV = [];
  const val = (k, part) => values.subarray(k * stride + part * size, k * stride + part * size + size);
  for (let k = 0; k < n; k++) {
    outT.push(times[k]); outV.push(...val(k, 1));
    if (k + 1 === n) break;
    const td = times[k + 1] - times[k], p0 = val(k, 1), m0 = val(k, 2), p1 = val(k + 1, 1), m1 = val(k + 1, 0);
    for (let s = 1; s < steps; s++) {
      const u = s / steps, u2 = u * u, u3 = u2 * u;
      const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
      const v = [];
      for (let c = 0; c < size; c++) v.push(h00 * p0[c] + h10 * td * m0[c] + h01 * p1[c] + h11 * td * m1[c]);
      if (quat) { const l = Math.hypot(...v) || 1; for (let c = 0; c < size; c++) v[c] /= l; }
      outT.push(times[k] + td * u); outV.push(...v);
    }
  }
  return { times: Float32Array.from(outT), values: Float32Array.from(outV) };
}

function mimeFromName(n) {
  n = n.toLowerCase();
  return n.endsWith('.jpg') || n.endsWith('.jpeg') ? 'image/jpeg' : n.endsWith('.webp') ? 'image/webp' : 'image/png';
}
