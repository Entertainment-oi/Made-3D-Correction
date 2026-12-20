import { Object3D } from '../core/Object3D.js';
import { Mesh } from '../objects/Mesh.js';
import { Geometry } from '../geometry/Geometry.js';
import { StandardMaterial } from '../materials/BuiltinMaterials.js';
import { Texture } from '../textures/Texture.js';
import { computeBounds, autoScaleObject } from '../core/autoScale.js';

export const OBJ_STREAM_THRESHOLD_BYTES = 16 * 1024 * 1024; // 16 MB

class Float32Grow {
  constructor(cap = 4096) {
    this.buf = new Float32Array(cap);
    this.length = 0;
  }
  push(a) {
    if (this.length >= this.buf.length) this._grow(this.length + 1);
    this.buf[this.length++] = a;
  }
  push2(a, b) {
    if (this.length + 2 > this.buf.length) this._grow(this.length + 2);
    this.buf[this.length++] = a;
    this.buf[this.length++] = b;
  }
  push3(a, b, c) {
    if (this.length + 3 > this.buf.length) this._grow(this.length + 3);
    this.buf[this.length++] = a;
    this.buf[this.length++] = b;
    this.buf[this.length++] = c;
  }
  _grow(minCap) {
    let next = this.buf.length * 2;
    while (next < minCap) next *= 2;
    const out = new Float32Array(next);
    out.set(this.buf.subarray(0, this.length));
    this.buf = out;
  }
  toArray() {
    return this.buf.slice(0, this.length);
  }
}

class Uint32Grow {
  constructor(cap = 4096) {
    this.buf = new Uint32Array(cap);
    this.length = 0;
  }
  push(a) {
    if (this.length >= this.buf.length) this._grow(this.length + 1);
    this.buf[this.length++] = a;
  }
  push3(a, b, c) {
    if (this.length + 3 > this.buf.length) this._grow(this.length + 3);
    this.buf[this.length++] = a;
    this.buf[this.length++] = b;
    this.buf[this.length++] = c;
  }
  _grow(minCap) {
    let next = this.buf.length * 2;
    while (next < minCap) next *= 2;
    const out = new Uint32Array(next);
    out.set(this.buf.subarray(0, this.length));
    this.buf = out;
  }
  toArray() {
    return this.buf.slice(0, this.length);
  }
}

class Uint8Grow {
  constructor(cap = 2048) {
    this.buf = new Uint8Array(cap);
    this.length = 0;
  }
  push(a) {
    if (this.length >= this.buf.length) {
      const out = new Uint8Array(this.buf.length * 2);
      out.set(this.buf.subarray(0, this.length));
      this.buf = out;
    }
    this.buf[this.length++] = a;
  }
}

// Flat open-addressing hash map for (vi, ti, ni) -> output vertex index.
// Uses ~6x less RAM and zero boxed JS arrays compared to Map<vi, number[]>.
class CornerHashTable {
  constructor(initialCap = 4096) {
    let cap = 16;
    while (cap < initialCap) cap <<= 1;
    this.mask = cap - 1;
    this.buckets = new Int32Array(cap);
    this.buckets.fill(-1);
    this.count = 0;
    this.keysV = new Int32Array(initialCap);
    this.keysT = new Int32Array(initialCap);
    this.keysN = new Int32Array(initialCap);
  }
  _hash(vi, ti, ni) {
    let h = Math.imul(vi, 73856093) ^ Math.imul(ti + 1, 19349663) ^ Math.imul(ni + 1, 83492791);
    h ^= h >>> 16;
    return h & this.mask;
  }
  _rehash() {
    const newCap = (this.mask + 1) * 2;
    this.mask = newCap - 1;
    const next = new Int32Array(newCap);
    next.fill(-1);
    for (let i = 0; i < this.count; i++) {
      let slot = this._hash(this.keysV[i], this.keysT[i], this.keysN[i]);
      while (next[slot] !== -1) slot = (slot + 1) & this.mask;
      next[slot] = i;
    }
    this.buckets = next;
  }
  _growKeys() {
    const nextCap = this.keysV.length * 2;
    const nv = new Int32Array(nextCap); nv.set(this.keysV); this.keysV = nv;
    const nt = new Int32Array(nextCap); nt.set(this.keysT); this.keysT = nt;
    const nn = new Int32Array(nextCap); nn.set(this.keysN); this.keysN = nn;
  }
  get(vi, ti, ni) {
    let slot = this._hash(vi, ti, ni);
    const b = this.buckets;
    while (true) {
      const idx = b[slot];
      if (idx === -1) return -1;
      if (this.keysV[idx] === vi && this.keysT[idx] === ti && this.keysN[idx] === ni) return idx;
      slot = (slot + 1) & this.mask;
    }
  }
  insert(vi, ti, ni) {
    if ((this.count + 1) * 10 >= (this.mask + 1) * 7) this._rehash();
    if (this.count >= this.keysV.length) this._growKeys();
    const id = this.count++;
    this.keysV[id] = vi;
    this.keysT[id] = ti;
    this.keysN[id] = ni;
    let slot = this._hash(vi, ti, ni);
    while (this.buckets[slot] !== -1) slot = (slot + 1) & this.mask;
    this.buckets[slot] = id;
    return id;
  }
}

/**
 * Importador de Wavefront OBJ (+ MTL), sin huesos ni animación.
 *   const obj = await new OBJLoader().load('modelo.obj');   // carga también el .mtl y sus texturas
 *   scene.add(obj);
 *
 * Soporta v / vt / vn / f (polígonos de cualquier tamaño, índices negativos), o / g / usemtl / mtllib.
 * Cada combinación objeto + material es un Mesh (hijo del grupo devuelto). Si el archivo no trae normales
 * se calculan. MTL: Kd (color), map_Kd (textura), d / Tr (opacidad), Ns + Ks (brillo), Ke / map_Ke (emisivo),
 * map_Bump / bump / norm (mapa de normales, con -bm), Pr / Pm / map_Pr / map_Pm (PBR) y map_d (recorte por alfa).
 * Si el material trae normales u otros mapas PBR se crea ya en modo PBR.
 * Ignorados: líneas (l), puntos (p), suavizado (s), curvas y superficies.
 *
 * `parse(texto, { mtl, basePath, textureLoader })`: `mtl` es el texto del .mtl (opcional) y `textureLoader`
 * una función `(ruta, { colorSpace }) => Texture` (por defecto Texture.load).
 */
export class OBJLoader {
  constructor(opts = {}) {
    this.autoScale = typeof opts.autoScale === 'object' ? opts.autoScale.enabled !== false : !!opts.autoScale;
    this.autoScaleOptions = {
      ...(typeof opts.autoScale === 'object' && opts.autoScale ? opts.autoScale : {}),
      ...(opts.autoScaleOptions || {}),
      ...(opts.scene ? { scene: opts.scene } : {}),
      ...(opts.targetSize !== undefined ? { targetSize: opts.targetSize } : {}),
    };
  }

  async load(url, opts = {}) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`OBJLoader: no se pudo cargar ${url} (${res.status})`);
    const text = await res.text();
    const base = url.includes('/') ? url.slice(0, url.lastIndexOf('/') + 1) : '';
    let mtl = '';
    for (const lib of findMtllibs(text)) {
      try { const r = await fetch(base + lib); if (r.ok) mtl += '\n' + (await r.text()); else console.warn(`OBJLoader: no se encontró ${lib}`); }
      catch (e) { console.warn(`OBJLoader: no se pudo leer ${lib}: ${e.message}`); }
    }
    return this.parse(text, { ...opts, mtl, basePath: base });
  }

  // File (selector de archivos / ZIP / carpeta). Pasa en `extraFiles` el .mtl y las imágenes.
  async loadFile(file, extraFiles = [], opts = {}) {
    const norm = (p) => String(p || '').replace(/\\/g, '/').replace(/^\.\//, '').replace(/^\/+/, '');
    const safeDecode = (p) => { try { return decodeURIComponent(p || ''); } catch (_) { return String(p || ''); } };
    const allFiles = [file, ...extraFiles];
    const filesByPath = {};
    const filesByName = {};
    const filesByPathLc = {};
    const filesByNameLc = {};
    for (const f of allFiles) {
      const rp = norm(f.relativePath || f.webkitRelativePath || '');
      if (rp) { filesByPath[rp] = f; filesByPathLc[rp.toLowerCase()] = f; }
      if (f.name) {
        if (!filesByName[f.name]) filesByName[f.name] = f;
        const lc = f.name.toLowerCase();
        if (!filesByNameLc[lc]) filesByNameLc[lc] = f;
      }
    }
    const baseDir = (() => {
      const rp = norm(file.relativePath || file.webkitRelativePath || '');
      const idx = rp.lastIndexOf('/');
      return idx >= 0 ? rp.slice(0, idx + 1) : '';
    })();
    const findFile = (rawPath) => {
      const clean = norm(safeDecode(rawPath));
      const joined = baseDir && !clean.startsWith(baseDir) ? norm(baseDir + clean) : clean;
      const base = clean.split('/').pop();
      return (
        filesByPath[joined] ||
        filesByPath[clean] ||
        filesByName[clean] ||
        filesByName[base] ||
        filesByPathLc[joined.toLowerCase()] ||
        filesByPathLc[clean.toLowerCase()] ||
        filesByNameLc[clean.toLowerCase()] ||
        filesByNameLc[String(base || '').toLowerCase()] ||
        null
      );
    };

    const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : null;
    const total = Number(file?.size) || 0;
    const texCache = new Map();
    const textureLoader = (path, texOpts = {}) => {
      const f = findFile(path);
      if (!f) { console.warn(`OBJLoader: falta la imagen ${path}`); return null; }
      const colorSpace = texOpts.colorSpace || 'srgb';
      const cacheKey = f.name + '|' + (f.size ?? '') + '|' + colorSpace + '|' + (f.relativePath || f.webkitRelativePath || '');
      if (texCache.has(cacheKey)) return texCache.get(cacheKey);
      const u = URL.createObjectURL(f);
      const tex = Texture.load(u, { colorSpace });
      tex.name = f.name || String(path || '').split('/').pop() || 'Textura';
      tex.userData = { ...(tex.userData || {}), customName: tex.name };
      const img = tex.image;
      if (img && typeof img.addEventListener === 'function') {
        const revoke = () => URL.revokeObjectURL(u);
        img.addEventListener('load', revoke, { once: true });
        img.addEventListener('error', revoke, { once: true });
      } else if (img) {
        const prevLoad = img.onload;
        const prevErr = img.onerror;
        img.onload = () => { if (prevLoad) prevLoad(); URL.revokeObjectURL(u); };
        img.onerror = () => { if (prevErr) prevErr(); URL.revokeObjectURL(u); };
      }
      texCache.set(cacheKey, tex);
      return tex;
    };

    const shouldStream =
      opts.streaming === true ||
      (opts.streaming !== false && total >= OBJ_STREAM_THRESHOLD_BYTES);
    if (shouldStream && typeof file?.stream === 'function') {
      return this.loadFileStream(file, findFile, { ...opts, textureLoader, onProgress, total });
    }

    onProgress?.(0.15, `Leyendo ${file?.name || 'modelo .obj'}…`, 0, total);
    const text = await file.text();
    onProgress?.(0.55, `Analizando materiales de ${file?.name || 'modelo .obj'}…`, total, total);
    let mtl = '';
    for (const lib of findMtllibs(text)) {
      const f = findFile(lib);
      if (f) mtl += '\n' + (await f.text());
      else console.warn(`OBJLoader: falta el archivo de materiales ${lib}`);
    }
    onProgress?.(0.75, 'Construyendo geometría OBJ…', total, total);
    const parsed = this.parse(text, { ...opts, mtl, textureLoader });
    onProgress?.(1, 'Modelo OBJ listo', total, total);
    return parsed;
  }

  /**
   * Streams a large .obj File via ReadableStream + typed-array grow buffers + flat
   * open-addressing corner hash map. Never calls file.text() or text.split('\n'),
   * preventing V8 max-string-length crashes on 200 MB - 1 GB+ OBJ files.
   */
  async loadFileStream(file, findFile, opts = {}) {
    const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : null;
    const total = Number(opts.total ?? file?.size) || 0;
    const loadTex = opts.textureLoader || (() => null);

    onProgress?.(0.05, `Modo MegaStream activo para ${file?.name || 'modelo .obj'}…`, 0, total);

    const V = new Float32Grow(65536);
    const VT = new Float32Grow(32768);
    const VN = new Float32Grow(65536);
    const groups = new Map();
    const mtlLibs = [];
    let obj = '', grp = '', mat = '';

    const builder = () => {
      const key = obj + '\u0001' + grp + '\u0001' + mat;
      let b = groups.get(key);
      if (!b) {
        b = {
          name: obj || grp || mat,
          mat,
          pos: new Float32Grow(16384),
          nor: new Float32Grow(16384),
          vertHasN: new Uint8Grow(4096),
          uv: new Float32Grow(8192),
          idx: new Uint32Grow(16384),
          lookup: new CornerHashTable(4096),
          hasN: false,
          missN: false,
          hasT: false,
        };
        groups.set(key, b);
      }
      return b;
    };

    const parseCornerToken = (tok) => {
      const s1 = tok.indexOf('/');
      const rawV = parseInt(s1 === -1 ? tok : tok.slice(0, s1), 10) || 0;
      let rawT = 0, rawN = 0;
      if (s1 !== -1) {
        const s2 = tok.indexOf('/', s1 + 1);
        if (s2 === -1) {
          if (s1 + 1 < tok.length) rawT = parseInt(tok.slice(s1 + 1), 10) || 0;
        } else {
          if (s2 > s1 + 1) rawT = parseInt(tok.slice(s1 + 1, s2), 10) || 0;
          if (s2 + 1 < tok.length) rawN = parseInt(tok.slice(s2 + 1), 10) || 0;
        }
      }
      const vCount = (V.length / 3) | 0;
      const vtCount = (VT.length / 2) | 0;
      const vnCount = (VN.length / 3) | 0;
      const vi = rawV < 0 ? vCount + rawV : rawV - 1;
      const ti = rawT ? (rawT < 0 ? vtCount + rawT : rawT - 1) : -1;
      const ni = rawN ? (rawN < 0 ? vnCount + rawN : rawN - 1) : -1;
      return [vi, ti, ni];
    };

    const corner = (b, tok) => {
      const [vi, ti, ni] = parseCornerToken(tok);
      const existing = b.lookup.get(vi, ti, ni);
      if (existing !== -1) return existing;
      const out = b.lookup.insert(vi, ti, ni);
      const vo = vi * 3;
      if (vi >= 0 && vo + 2 < V.length) b.pos.push3(V.buf[vo], V.buf[vo + 1], V.buf[vo + 2]);
      else b.pos.push3(0, 0, 0);
      const no = ni * 3;
      if (ni >= 0 && no + 2 < VN.length) {
        b.nor.push3(VN.buf[no], VN.buf[no + 1], VN.buf[no + 2]);
        b.vertHasN.push(1);
        b.hasN = true;
      } else {
        b.nor.push3(0, 0, 0);
        b.vertHasN.push(0);
        b.missN = true;
      }
      const to = ti * 2;
      if (ti >= 0 && to + 1 < VT.length) {
        b.uv.push2(VT.buf[to], VT.buf[to + 1]);
        b.hasT = true;
      } else {
        b.uv.push2(0, 0);
      }
      return out;
    };

    const processLine = (rawLine) => {
      const line = rawLine.trim();
      if (!line || line.charCodeAt(0) === 35) return;
      const sp = line.search(/\s/);
      const k = sp === -1 ? line : line.slice(0, sp);
      if (k === 'v') {
        const t = line.split(/\s+/);
        V.push3(+t[1] || 0, +t[2] || 0, +t[3] || 0);
      } else if (k === 'vt') {
        const t = line.split(/\s+/);
        VT.push2(+t[1] || 0, +t[2] || 0);
      } else if (k === 'vn') {
        const t = line.split(/\s+/);
        VN.push3(+t[1] || 0, +t[2] || 0, +t[3] || 0);
      } else if (k === 'f') {
        const t = line.split(/\s+/);
        const n = t.length - 1;
        if (n < 3) return;
        const b = builder();
        const c0 = corner(b, t[1]);
        for (let i = 2; i < n; i++) {
          b.idx.push3(c0, corner(b, t[i]), corner(b, t[i + 1]));
        }
      } else if (k === 'o') {
        obj = sp === -1 ? '' : line.slice(sp + 1).trim();
      } else if (k === 'g') {
        grp = sp === -1 ? '' : line.slice(sp + 1).trim();
      } else if (k === 'usemtl') {
        mat = sp === -1 ? '' : line.slice(sp + 1).trim();
      } else if (k === 'mtllib') {
        const lib = sp === -1 ? '' : line.slice(sp + 1).trim();
        if (lib) mtlLibs.push(lib);
      }
    };

    const reader = file.stream().getReader();
    const decoder = new TextDecoder('utf-8');
    let carry = '';
    let readBytes = 0;
    const now = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
    let lastYield = now();

    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      readBytes += value.byteLength;
      const chunk = carry + decoder.decode(value, { stream: true });
      let start = 0;
      let nl = chunk.indexOf('\n', start);
      while (nl !== -1) {
        processLine(chunk.slice(start, nl));
        start = nl + 1;
        nl = chunk.indexOf('\n', start);
      }
      carry = chunk.slice(start);
      const t = now();
      if (t - lastYield >= 12) {
        const pct = total > 0 ? Math.min(0.85, (readBytes / total) * 0.85) : 0.45;
        onProgress?.(pct, `Procesando ${file?.name || 'OBJ'} (MegaStream)…`, readBytes, total);
        await new Promise((r) => setTimeout(r, 0));
        lastYield = now();
      }
    }
    carry += decoder.decode();
    if (carry.length) processLine(carry);

    // Load referenced MTL files now that streaming finished
    let mtl = '';
    if (typeof findFile === 'function') {
      for (const lib of mtlLibs) {
        const f = findFile(lib);
        if (f) mtl += '\n' + (await f.text());
        else console.warn(`OBJLoader: falta el archivo de materiales ${lib}`);
      }
    }
    const mats = mtl ? parseMTL(mtl, loadTex) : {};
    const made = {};
    const matsLc = {};
    for (const key of Object.keys(mats)) matsLc[key.trim().toLowerCase()] = mats[key];
    const materialFor = (name) => {
      if (!(name in made)) {
        const found = mats[name] || matsLc[String(name || '').trim().toLowerCase()];
        if (found) {
          made[name] = found;
        } else {
          const fallback = new StandardMaterial({ color: 0xcccccc });
          fallback.userData = { isLoaderDefault: true };
          made[name] = fallback;
        }
      }
      return made[name];
    };

    onProgress?.(0.9, 'Construyendo mallas OBJ…', total, total);
    const root = new Object3D();
    let n = 0;
    for (const b of groups.values()) {
      if (!b.idx.length) continue;
      const g = new Geometry();
      const posArr = b.pos.toArray();
      const idxArr = b.idx.toArray();
      g.setAttribute('position', posArr, 3);
      if (b.hasN) {
        const norArr = b.nor.toArray();
        if (b.missN) {
          for (let t = 0; t + 2 < idxArr.length; t += 3) {
            const ia = idxArr[t], ib = idxArr[t + 1], ic = idxArr[t + 2];
            const ax = posArr[ia * 3], ay = posArr[ia * 3 + 1], az = posArr[ia * 3 + 2];
            const e1x = posArr[ib * 3] - ax, e1y = posArr[ib * 3 + 1] - ay, e1z = posArr[ib * 3 + 2] - az;
            const e2x = posArr[ic * 3] - ax, e2y = posArr[ic * 3 + 1] - ay, e2z = posArr[ic * 3 + 2] - az;
            const nx = e1y * e2z - e1z * e2y;
            const ny = e1z * e2x - e1x * e2z;
            const nz = e1x * e2y - e1y * e2x;
            if (!b.vertHasN.buf[ia]) { norArr[ia * 3] += nx; norArr[ia * 3 + 1] += ny; norArr[ia * 3 + 2] += nz; }
            if (!b.vertHasN.buf[ib]) { norArr[ib * 3] += nx; norArr[ib * 3 + 1] += ny; norArr[ib * 3 + 2] += nz; }
            if (!b.vertHasN.buf[ic]) { norArr[ic * 3] += nx; norArr[ic * 3 + 1] += ny; norArr[ic * 3 + 2] += nz; }
          }
          for (let vi = 0; vi < b.vertHasN.length; vi++) {
            if (!b.vertHasN.buf[vi]) {
              const o = vi * 3;
              const l = Math.hypot(norArr[o], norArr[o + 1], norArr[o + 2]) || 1;
              norArr[o] /= l; norArr[o + 1] /= l; norArr[o + 2] /= l;
            }
          }
        }
        g.setAttribute('normal', norArr, 3);
      }
      if (b.hasT) g.setAttribute('uv', b.uv.toArray(), 2);
      g.setIndex(idxArr);
      if (!g.attributes.normal) g.computeNormals();
      g.ensureOutwardWinding({ hadExplicitNormals: b.hasN && !b.missN });
      // Release builder memory immediately per group
      b.pos = b.nor = b.uv = b.idx = b.vertHasN = b.lookup = null;

      const mesh = new Mesh(g, materialFor(b.mat));
      mesh.name = b.name || 'obj' + n++;
      mesh.castShadow = true;
      root.add(mesh);
    }

    root.userData.materials = made;
    root.userData.megaStats = { streamed: true, fileSizeBytes: total };
    root.userData.bounds = computeBounds(root);
    const scaleOpt = opts.autoScale !== undefined ? opts.autoScale : this.autoScale;
    const scaleEnabled = typeof scaleOpt === 'object' ? scaleOpt.enabled !== false : !!scaleOpt;
    if (scaleEnabled) {
      const merged = {
        ...this.autoScaleOptions,
        ...(typeof scaleOpt === 'object' && scaleOpt ? scaleOpt : {}),
        ...opts,
      };
      root.userData.autoScale = autoScaleObject(root, merged);
      root.userData.bounds = computeBounds(root);
    }
    onProgress?.(1, 'Modelo OBJ listo (MegaStream)', total, total);
    return root;
  }

  parse(text, opts = {}) {
    const base = opts.basePath || '';
    const loadTex = opts.textureLoader || ((p, o) => (typeof Image === 'undefined' ? null : Texture.load(base + p, o)));
    const mats = opts.mtl ? parseMTL(opts.mtl, loadTex) : {};
    const V = [], VT = [], VN = [];
    const groups = new Map();
    let obj = '', grp = '', mat = '';
    const builder = () => {
      const key = obj + '\u0001' + grp + '\u0001' + mat;
      let b = groups.get(key);
      if (!b) { b = { name: obj || grp || mat, mat, pos: [], nor: [], vertHasN: [], uv: [], idx: [], lookup: new Map(), hasN: false, missN: false, hasT: false }; groups.set(key, b); }
      return b;
    };
    const corner = (b, tok) => {
      const parts = tok.split('/');
      let vi = parseInt(parts[0], 10), ti = parts.length > 1 && parts[1] !== '' ? parseInt(parts[1], 10) : 0, ni = parts.length > 2 && parts[2] !== '' ? parseInt(parts[2], 10) : 0;
      vi = vi < 0 ? V.length / 3 + vi : vi - 1;
      ti = ti ? (ti < 0 ? VT.length / 2 + ti : ti - 1) : -1;
      ni = ni ? (ni < 0 ? VN.length / 3 + ni : ni - 1) : -1;
      let list = b.lookup.get(vi);
      if (list) for (let k = 0; k < list.length; k += 3) if (list[k] === ti && list[k + 1] === ni) return list[k + 2];
      const out = b.pos.length / 3;
      const vx = vi >= 0 && vi * 3 + 2 < V.length ? V[vi * 3] : 0;
      const vy = vi >= 0 && vi * 3 + 2 < V.length ? V[vi * 3 + 1] : 0;
      const vz = vi >= 0 && vi * 3 + 2 < V.length ? V[vi * 3 + 2] : 0;
      b.pos.push(vx, vy, vz);
      if (ni >= 0 && ni * 3 + 2 < VN.length) { b.nor.push(VN[ni * 3], VN[ni * 3 + 1], VN[ni * 3 + 2]); b.vertHasN.push(1); b.hasN = true; }
      else { b.nor.push(0, 0, 0); b.vertHasN.push(0); b.missN = true; }
      if (ti >= 0 && ti * 2 + 1 < VT.length) { b.uv.push(VT[ti * 2], VT[ti * 2 + 1]); b.hasT = true; }
      else b.uv.push(0, 0);
      if (!list) { list = []; b.lookup.set(vi, list); }
      list.push(ti, ni, out);
      return out;
    };

    const lines = text.split('\n');
    for (let li = 0; li < lines.length; li++) {
      const line = lines[li].trim();
      if (!line || line.charCodeAt(0) === 35) continue;   // vacía o comentario (#)
      const t = line.split(/\s+/), k = t[0];
      if (k === 'v') V.push(+t[1] || 0, +t[2] || 0, +t[3] || 0);
      else if (k === 'vt') VT.push(+t[1] || 0, +t[2] || 0);
      else if (k === 'vn') VN.push(+t[1] || 0, +t[2] || 0, +t[3] || 0);
      else if (k === 'f') {
        const b = builder(), n = t.length - 1;
        if (n < 3) continue;
        const c0 = corner(b, t[1]);
        for (let i = 2; i < n; i++) b.idx.push(c0, corner(b, t[i]), corner(b, t[i + 1]));   // abanico de triángulos
      } else if (k === 'o') obj = line.slice(k.length).trim();
      else if (k === 'g') grp = line.slice(k.length).trim();
      else if (k === 'usemtl') mat = line.slice(k.length).trim();
    }

    const root = new Object3D();
    const made = {};
    const matsLc = {};
    for (const key of Object.keys(mats)) matsLc[key.trim().toLowerCase()] = mats[key];
    const materialFor = (name) => {
      if (!(name in made)) {
        const found = mats[name] || matsLc[String(name || '').trim().toLowerCase()];
        if (found) {
          made[name] = found;
        } else {
          const fallback = new StandardMaterial({ color: 0xcccccc });
          fallback.userData = { isLoaderDefault: true };
          made[name] = fallback;
        }
      }
      return made[name];
    };
    let n = 0;
    for (const b of groups.values()) {
      if (!b.idx.length) continue;
      const g = new Geometry();
      g.setAttribute('position', Float32Array.from(b.pos), 3);
      if (b.hasN) {
        if (b.missN) {
          for (let t = 0; t + 2 < b.idx.length; t += 3) {
            const ia = b.idx[t], ib = b.idx[t + 1], ic = b.idx[t + 2];
            const ax = b.pos[ia * 3], ay = b.pos[ia * 3 + 1], az = b.pos[ia * 3 + 2];
            const e1x = b.pos[ib * 3] - ax, e1y = b.pos[ib * 3 + 1] - ay, e1z = b.pos[ib * 3 + 2] - az;
            const e2x = b.pos[ic * 3] - ax, e2y = b.pos[ic * 3 + 1] - ay, e2z = b.pos[ic * 3 + 2] - az;
            const nx = e1y * e2z - e1z * e2y;
            const ny = e1z * e2x - e1x * e2z;
            const nz = e1x * e2y - e1y * e2x;
            if (!b.vertHasN[ia]) { b.nor[ia * 3] += nx; b.nor[ia * 3 + 1] += ny; b.nor[ia * 3 + 2] += nz; }
            if (!b.vertHasN[ib]) { b.nor[ib * 3] += nx; b.nor[ib * 3 + 1] += ny; b.nor[ib * 3 + 2] += nz; }
            if (!b.vertHasN[ic]) { b.nor[ic * 3] += nx; b.nor[ic * 3 + 1] += ny; b.nor[ic * 3 + 2] += nz; }
          }
          for (let vi = 0; vi < b.vertHasN.length; vi++) {
            if (!b.vertHasN[vi]) {
              const o = vi * 3;
              const l = Math.hypot(b.nor[o], b.nor[o + 1], b.nor[o + 2]) || 1;
              b.nor[o] /= l; b.nor[o + 1] /= l; b.nor[o + 2] /= l;
            }
          }
        }
        g.setAttribute('normal', Float32Array.from(b.nor), 3);
      }
      if (b.hasT) g.setAttribute('uv', Float32Array.from(b.uv), 2);
      g.setIndex(b.idx);
      if (!g.attributes.normal) g.computeNormals();
      g.ensureOutwardWinding({ hadExplicitNormals: b.hasN && !b.missN });
      const mesh = new Mesh(g, materialFor(b.mat));
      mesh.name = b.name || 'obj' + n++;
      mesh.castShadow = true;
      root.add(mesh);
    }
    root.userData.materials = made;
    root.userData.bounds = computeBounds(root);
    const scaleOpt = opts.autoScale !== undefined ? opts.autoScale : this.autoScale;
    const scaleEnabled = typeof scaleOpt === 'object' ? scaleOpt.enabled !== false : !!scaleOpt;
    if (scaleEnabled) {
      const merged = {
        ...this.autoScaleOptions,
        ...(typeof scaleOpt === 'object' && scaleOpt ? scaleOpt : {}),
        ...opts,
      };
      root.userData.autoScale = autoScaleObject(root, merged);
      root.userData.bounds = computeBounds(root);
    }
    return root;
  }
}

function findMtllibs(text) {
  const out = [];
  for (const l of text.split('\n')) { const m = /^\s*mtllib\s+(.+?)\s*$/.exec(l); if (m) out.push(m[1]); }
  return out;
}

function parseMTL(text, loadTex) {
  const mats = {};
  let cur = null, rec = null;
  const num = (v, d = 0) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  const rgb = (t, d = 0) => {
    const r = num(t[1], d), g = t[2] !== undefined ? num(t[2], r) : r, b = t[3] !== undefined ? num(t[3], r) : r;
    return [r, g, b];
  };
  const isBlack = (c) => !c || (c.r === 0 && c.g === 0 && c.b === 0);

  const finish = () => {
    if (!cur) return;
    // Mapa de normales / PBR => el material usa la sección PBR (rugosidad y metalicidad).
    const needsPbr =
      Boolean(cur.normalMap || cur.aoMap || cur.roughnessMap || cur.metalnessMap) ||
      rec.pr !== undefined || rec.pm !== undefined;
    if (needsPbr) {
      cur.setHasPbr(true);
      if (rec.pr !== undefined) cur.roughness = clamp01(rec.pr);
      else if (cur.roughnessMap) cur.roughness = 1;
      else if (rec.ns > 128) cur.roughness = Math.max(0.04, 1 - Math.sqrt(Math.min(rec.ns, 1000) / 1000)); // Ns de Blender (0-1000)
      else if (rec.ns > 0) cur.shininess = rec.ns;                                                           // en modo PBR el setter lo pasa a rugosidad
      else cur.roughness = 1;
      if (rec.pm !== undefined) cur.metalness = clamp01(rec.pm);
      else cur.metalness = cur.metalnessMap ? 1 : 0;
    } else {
      cur.shininess = Math.max(0, Math.min(128, rec.ns || 0));
      if (rec.ks > 0.02 && cur.shininess > 0) cur.specular = Math.min(1, rec.ks);
      else cur.shininess = 0;
    }
    if (cur.map && isBlack(cur.color)) cur.color.set(1, 1, 1);
    if (cur.emissiveMap && isBlack(cur.emissive)) cur.emissive.set(1, 1, 1);
    if (rec.mapD && cur.map) {            // map_d: la opacidad sale del canal alfa de la textura (hojas, rejas...)
      cur.alphaTest = 0.5;
      cur.side = 'double';
    }
  };

  const loadMap = (tokens, colorSpace) => {
    const { file, bm } = parseMapStatement(tokens);
    if (!file) return { file: '', tex: null, bm };
    const tex = loadTex(file, { colorSpace });
    return { file, tex: tex || null, bm };
  };

  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line || line.charCodeAt(0) === 35) continue;
    const t = line.split(/\s+/), k = t[0], kl = k.toLowerCase();
    if (kl === 'newmtl') {
      finish();
      cur = new StandardMaterial({ color: 0xcccccc });
      cur.name = line.slice(7).trim();
      mats[cur.name] = cur;
      rec = { ns: 0, ks: 0, pr: undefined, pm: undefined, mapD: false };
    } else if (!cur) continue;
    else if (kl === 'kd') {
      const [r, g, b] = rgb(t, 1);
      cur.color.set(r, g, b);
    } else if (kl === 'ke') {
      const [r, g, b] = rgb(t, 0);
      cur.emissive.set(r, g, b);
    } else if (kl === 'ks') {
      const [r, g, b] = rgb(t, 0);
      rec.ks = (r + g + b) / 3;
    } else if (kl === 'ns') rec.ns = num(t[1], 0);
    else if (kl === 'pr') rec.pr = num(t[1], 1);
    else if (kl === 'pm') rec.pm = num(t[1], 0);
    else if (kl === 'd' || kl === 'tr') {
      const a = kl === 'd' ? num(t[1], 1) : 1 - num(t[1], 0);
      if (a < 1) { cur.opacity = Math.max(0, Math.min(1, a)); cur.transparent = true; }
    } else if (kl === 'map_kd') {
      const { tex } = loadMap(t.slice(1), 'srgb');
      if (tex) cur.map = tex;
    } else if (kl === 'map_ke') {
      const { tex } = loadMap(t.slice(1), 'srgb');
      if (tex) cur.emissiveMap = tex;
    } else if (kl === 'map_bump' || kl === 'bump' || kl === 'norm' || kl === 'map_kn' || kl === 'map_normal') {
      const { file, bm } = parseMapStatement(t.slice(1));
      if (file && !isHeightMapName(file, kl)) {
        const tex = loadTex(file, { colorSpace: 'linear' });
        if (tex) {
          cur.normalMap = tex;
          if (bm !== undefined && Number.isFinite(bm) && bm !== 1) cur.normalScale.set(bm, bm);
        }
      } else if (file) {
        console.warn(`OBJLoader: \"${file}\" parece un mapa de altura (bump), no un mapa de normales; se ignora.`);
      }
    } else if (kl === 'map_pr') {
      const { tex } = loadMap(t.slice(1), 'linear');
      if (tex) cur.roughnessMap = tex;
    } else if (kl === 'map_pm') {
      const { tex } = loadMap(t.slice(1), 'linear');
      if (tex) cur.metalnessMap = tex;
    } else if (kl === 'map_ka') {
      const { file, tex } = parseAoCandidate(t.slice(1), loadTex);
      if (file && tex) cur.aoMap = tex;
    } else if (kl === 'map_d') {
      rec.mapD = true;
    }
  }
  finish();
  return mats;
}

// map_Ka rara vez es ambiente real: solo se usa como oclusión si el nombre lo indica (AO / occlusion).
function parseAoCandidate(tokens, loadTex) {
  const { file } = parseMapStatement(tokens);
  if (!file || !/(^|[^a-z])ao([^a-z]|$)|occlusion/i.test(file)) return { file: '', tex: null };
  return { file, tex: loadTex(file, { colorSpace: 'linear' }) || null };
}

// Un "bump" de altura (escala de grises) no es un mapa de normales: no se puede usar como tal.
function isHeightMapName(file, key) {
  const name = String(file).split(/[\\/]/).pop();
  if (/(height|displace|disp(?![a-z]))/i.test(name)) return true;
  if ((key === 'bump' || key === 'map_bump') && /bump/i.test(name) && !/(normal|nrm|(^|[^a-z])nor([^a-z]|$))/i.test(name)) return true;
  return false;
}

// Opciones de los mapas del MTL (-s 1 1 1, -o 0 0 0, -bm 1...): cuántos valores lleva cada una.
const MAP_OPT = { '-s': 3, '-o': 3, '-t': 3, '-mm': 2, '-bm': 1, '-blendu': 1, '-blendv': 1, '-cc': 1, '-clamp': 1, '-imfchan': 1, '-texres': 1, '-type': 1 };
function parseMapStatement(tokens) {
  let i = 0, bm;
  while (i < tokens.length && tokens[i].startsWith('-') && tokens[i] in MAP_OPT) {
    if (tokens[i] === '-bm') bm = Number(tokens[i + 1]);
    i += 1 + MAP_OPT[tokens[i]];
  }
  return { file: tokens.slice(i).join(' '), bm };   // el nombre puede llevar espacios
}
