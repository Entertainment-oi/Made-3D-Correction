// Malla ligera que se dibuja solo mientras la cámara se mueve.
// Agrupa vértices por celdas y genera otro índice sobre los MISMOS vértices:
// conserva UV, pesos y morphs, y la geometría original no se toca.

export const LOD_MIN_TRIANGLES = 200000;
const TARGET_RATIO = 0.1;

function nextPow2(v) {
  let p = 64;
  while (p < v) p <<= 1;
  return p;
}

function hashCell30(key) {
  let x = (key ^ (key >>> 16)) | 0;
  x = Math.imul(x, 0x45d9f3b);
  x = (x ^ (x >>> 16)) | 0;
  x = Math.imul(x, 0x45d9f3b);
  return (x ^ (x >>> 16)) >>> 0;
}

function computeBounds(positions) {
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i];
    const y = positions[i + 1];
    const z = positions[i + 2];
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  const span = Math.max(maxX - minX, maxY - minY, maxZ - minZ);
  return { minX, minY, minZ, span };
}

function resolveTarget(tris, ratioOrOpts) {
  let ratio = TARGET_RATIO;
  let targetTriangles = 0;
  if (typeof ratioOrOpts === 'number' && Number.isFinite(ratioOrOpts)) {
    ratio = ratioOrOpts;
  } else if (ratioOrOpts && typeof ratioOrOpts === 'object') {
    if (typeof ratioOrOpts.ratio === 'number' && Number.isFinite(ratioOrOpts.ratio)) {
      ratio = ratioOrOpts.ratio;
    }
    if (typeof ratioOrOpts.targetTriangles === 'number' && ratioOrOpts.targetTriangles > 0) {
      targetTriangles = ratioOrOpts.targetTriangles;
    }
  }
  let wanted = tris * ratio;
  if (targetTriangles > 0) {
    wanted = Math.min(wanted, targetTriangles);
  }
  return Math.max(180, Math.min(tris * 0.55, wanted));
}

class SpatialCellTable {
  constructor(initialCap = 4096) {
    this.cap = nextPow2(Math.max(1024, initialCap));
    this.mask = this.cap - 1;
    this.keys = new Int32Array(this.cap);
    this.vals = new Int32Array(this.cap);
    this.keys.fill(-1);
    this.count = 0;
  }

  reset(neededCap = 0) {
    if (neededCap > this.cap) {
      this.cap = nextPow2(neededCap);
      this.mask = this.cap - 1;
      this.keys = new Int32Array(this.cap);
      this.vals = new Int32Array(this.cap);
    }
    this.keys.fill(-1);
    this.count = 0;
  }

  _grow() {
    const oldKeys = this.keys;
    const oldVals = this.vals;
    const oldCap = this.cap;
    this.cap = oldCap << 1;
    this.mask = this.cap - 1;
    this.keys = new Int32Array(this.cap);
    this.vals = new Int32Array(this.cap);
    this.keys.fill(-1);
    const mask = this.mask;
    for (let i = 0; i < oldCap; i++) {
      const k = oldKeys[i];
      if (k === -1) continue;
      let slot = hashCell30(k) & mask;
      while (this.keys[slot] !== -1) {
        slot = (slot + 1) & mask;
      }
      this.keys[slot] = k;
      this.vals[slot] = oldVals[i];
    }
  }

  insertOrGet(key, v) {
    if (this.count * 10 >= this.cap * 7) {
      this._grow();
    }
    const mask = this.mask;
    let slot = hashCell30(key) & mask;
    while (true) {
      const cur = this.keys[slot];
      if (cur === -1) {
        this.keys[slot] = key;
        this.vals[slot] = v;
        this.count++;
        return v;
      }
      if (cur === key) {
        return this.vals[slot];
      }
      slot = (slot + 1) & mask;
    }
  }
}

function finalizeClusterOutput(out, n, total, maxUsedIdx) {
  if (!(n > 0 && n < total * 0.65)) return null;
  if (maxUsedIdx <= 65535) {
    const u16 = new Uint16Array(n);
    for (let i = 0; i < n; i++) u16[i] = out[i];
    return u16;
  }
  return out.slice(0, n);
}

export function buildClusterIndex(positions, index, ratioOrOpts = TARGET_RATIO) {
  if (!positions || !positions.length) return null;
  const vCount = (positions.length / 3) | 0;
  const total = index ? index.length : vCount;
  const tris = (total / 3) | 0;
  if (!tris) return null;

  const { minX, minY, minZ, span } = computeBounds(positions);
  if (!(span > 0) || !Number.isFinite(span)) return null;

  const wanted = resolveTarget(tris, ratioOrOpts);
  let res = Math.max(8, Math.min(1024, Math.round(Math.sqrt(wanted / 3))));
  const rep = new Uint32Array(vCount);
  let out = new Uint32Array(Math.min(total, Math.max(4096, Math.ceil(wanted * 3 * 2.4) + 3)));
  const cells = new SpatialCellTable(Math.min(262144, Math.max(4096, Math.ceil(wanted * 4))));

  let n = 0;
  let maxUsedIdx = 0;

  for (let attempt = 0; attempt < 3; attempt++) {
    cells.reset();
    const s = (res - 1) / span;
    const shift10 = res <= 1024;
    for (let v = 0; v < vCount; v++) {
      const i = v * 3;
      const ix = ((positions[i] - minX) * s) | 0;
      const iy = ((positions[i + 1] - minY) * s) | 0;
      const iz = ((positions[i + 2] - minZ) * s) | 0;
      const key = shift10 ? (ix + (iy << 10) + (iz << 20)) : (ix + res * (iy + res * iz));
      rep[v] = cells.insertOrGet(key, v);
    }

    n = 0;
    maxUsedIdx = 0;
    for (let t = 0; t + 2 < total; t += 3) {
      const a = rep[index ? index[t] : t];
      const b = rep[index ? index[t + 1] : t + 1];
      const c = rep[index ? index[t + 2] : t + 2];
      if (a !== b && b !== c && a !== c) {
        if (n + 3 > out.length) {
          if (attempt < 2 && (n / 3) > wanted * 1.5 && res > 8) {
            n += 3;
            continue;
          }
          const nextOut = new Uint32Array(Math.min(total, out.length * 2));
          nextOut.set(out);
          out = nextOut;
        }
        out[n++] = a;
        out[n++] = b;
        out[n++] = c;
        if (a > maxUsedIdx) maxUsedIdx = a;
        if (b > maxUsedIdx) maxUsedIdx = b;
        if (c > maxUsedIdx) maxUsedIdx = c;
      }
    }
    if (n / 3 <= wanted * 1.5 || res <= 8) break;
    res = Math.max(8, Math.round(res * Math.sqrt(wanted / Math.max(1, n / 3))));
  }

  return finalizeClusterOutput(out, n, total, maxUsedIdx);
}

/**
 * Construye el índice LOD en porciones cortas (~7 ms) para mallas enormes,
 * manteniendo fluida la interfaz en dispositivos móviles de bajos recursos.
 */
export function buildClusterIndexSliced(positions, index, ratioOrOpts, { isCancelled, onDone, sliceMs = 4, allowSync = true } = {}) {
  if (!positions || !positions.length) {
    onDone?.(null);
    return;
  }
  const vCount = (positions.length / 3) | 0;
  const total = index ? index.length : vCount;
  const tris = (total / 3) | 0;
  if (!tris) {
    onDone?.(null);
    return;
  }

  const scheduleNext = (fn) => {
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(fn);
    } else {
      setTimeout(fn, 0);
    }
  };

  if (allowSync && tris <= 120000) {
    if (isCancelled?.()) return;
    onDone?.(buildClusterIndex(positions, index, ratioOrOpts));
    return;
  }

  let phase = 'bounds';
  let bi = 0;
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  let span = 0;
  let wanted = 0;
  let res = 16;
  let attempt = 0;
  let rep = null;
  let out = null;
  let cells = null;
  let vi = 0;
  let ti = 0;
  let n = 0;
  let maxUsedIdx = 0;
  let s = 1;

  const step = () => {
    if (isCancelled?.()) return;
    const deadline = (typeof performance !== 'undefined' ? performance.now() : Date.now()) + sliceMs;
    const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

    while (true) {
      if (phase === 'bounds') {
        const len = positions.length;
        const end = Math.min(len, bi + 24000);
        for (; bi < end; bi += 3) {
          const x = positions[bi];
          const y = positions[bi + 1];
          const z = positions[bi + 2];
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
          if (z < minZ) minZ = z;
          if (z > maxZ) maxZ = z;
        }
        if (bi < len) {
          if (now() >= deadline) { scheduleNext(step); return; }
          continue;
        }
        span = Math.max(maxX - minX, maxY - minY, maxZ - minZ);
        if (!(span > 0) || !Number.isFinite(span)) {
          onDone?.(null);
          return;
        }
        wanted = resolveTarget(tris, ratioOrOpts);
        res = Math.max(8, Math.min(1024, Math.round(Math.sqrt(wanted / 3))));
        rep = new Uint32Array(vCount);
        out = new Uint32Array(Math.min(total, Math.max(4096, Math.ceil(wanted * 3 * 2.4) + 3)));
        cells = new SpatialCellTable(Math.min(262144, Math.max(4096, Math.ceil(wanted * 4))));
        s = (res - 1) / span;
        vi = 0;
        phase = 'cluster';
      }

      if (phase === 'cluster') {
        const end = Math.min(vCount, vi + 16384);
        for (; vi < end; vi++) {
          const i = vi * 3;
          const ix = ((positions[i] - minX) * s) | 0;
          const iy = ((positions[i + 1] - minY) * s) | 0;
          const iz = ((positions[i + 2] - minZ) * s) | 0;
          const key = ix + (iy << 10) + (iz << 20);
          rep[vi] = cells.insertOrGet(key, vi);
        }
        if (vi < vCount) {
          if (now() >= deadline) { scheduleNext(step); return; }
          continue;
        }
        ti = 0;
        n = 0;
        maxUsedIdx = 0;
        phase = 'emit';
      }

      if (phase === 'emit') {
        const triTotal = total - (total % 3);
        const end = Math.min(triTotal, ti + 24000);
        for (; ti < end; ti += 3) {
          const a = rep[index ? index[ti] : ti];
          const b = rep[index ? index[ti + 1] : ti + 1];
          const c = rep[index ? index[ti + 2] : ti + 2];
          if (a !== b && b !== c && a !== c) {
            if (n + 3 > out.length) {
              if (attempt < 2 && (n / 3) > wanted * 1.5 && res > 8) {
                n += 3;
                continue;
              }
              const nextOut = new Uint32Array(Math.min(total, out.length * 2));
              nextOut.set(out);
              out = nextOut;
            }
            out[n++] = a;
            out[n++] = b;
            out[n++] = c;
            if (a > maxUsedIdx) maxUsedIdx = a;
            if (b > maxUsedIdx) maxUsedIdx = b;
            if (c > maxUsedIdx) maxUsedIdx = c;
          }
        }
        if (ti < triTotal) {
          if (now() >= deadline) { scheduleNext(step); return; }
          continue;
        }
        if ((n / 3 <= wanted * 1.5) || res <= 8 || attempt >= 2) {
          onDone?.(finalizeClusterOutput(out, n, total, maxUsedIdx));
          return;
        }
        attempt++;
        res = Math.max(8, Math.round(res * Math.sqrt(wanted / Math.max(1, n / 3))));
        s = (res - 1) / span;
        cells.reset();
        vi = 0;
        phase = 'cluster';
        if (now() >= deadline) { scheduleNext(step); return; }
      }
    }
  };

  step();
}

const cache = new WeakMap();
// Global serial queue so multiple huge meshes NEVER fight for the same mobile frame budget.
const _lodQueue = [];
let _lodJobActive = false;

function _pumpLodQueue() {
  if (_lodJobActive || _lodQueue.length === 0) return;
  const job = _lodQueue.shift();
  const { geo, entry, posArr, idxArr, ratioArg, onReady, sliceMs, isBusy } = job;
  if (cache.get(geo) !== entry) {
    _pumpLodQueue();
    return;
  }
  _lodJobActive = true;

  const start = () => {
    if (cache.get(geo) !== entry) {
      _lodJobActive = false;
      _pumpLodQueue();
      return;
    }
    buildClusterIndexSliced(posArr, idxArr, ratioArg, {
      sliceMs,
      allowSync: sliceMs >= 4 && ((idxArr ? idxArr.length : posArr.length / 3) / 3) <= 45000,
      isCancelled: () => cache.get(geo) !== entry,
      onDone: (result) => {
        if (cache.get(geo) === entry) {
          entry.data = result;
          entry.ready = true;
          if (onReady && result) onReady(geo, result);
        }
        _lodJobActive = false;
        if (_lodQueue.length > 0) {
          const nextTimer = setTimeout(_pumpLodQueue, isBusy && isBusy() ? 24 : 8);
          nextTimer?.unref?.();
        }
      },
    });
  };

  const delay = isBusy && isBusy() ? 48 : 16;
  const timer = setTimeout(start, delay);
  timer?.unref?.();
}

/** Devuelve el índice ligero, o null mientras no exista (se calcula en diferido y en serie). */
export function getLodIndex(geo, opts = null) {
  if (!geo || geo.userData?.isQemLodProxy) return null;
  const pos = geo.attributes?.position;
  if (!pos || !pos.array) return null;
  const idx = geo.index || null;
  const idxLen = idx && idx.array ? idx.array.length : 0;
  const idxVer = idx ? idx.version : -1;
  const posLen = pos.array.length;
  const posVer = pos.version;
  const tris = (idx ? idxLen : pos.count) / 3;
  const minTriangles = opts && opts.minTriangles > 0 ? opts.minTriangles : LOD_MIN_TRIANGLES;
  if (tris < minTriangles) return null;

  const targetTriangles = opts && opts.targetTriangles > 0 ? opts.targetTriangles : 0;
  let e = cache.get(geo);
  if (
    !e ||
    e.posLen !== posLen ||
    e.posVer !== posVer ||
    e.idx !== idx ||
    e.idxLen !== idxLen ||
    e.idxVer !== idxVer ||
    e.targetTriangles !== targetTriangles
  ) {
    e = {
      posLen,
      posVer,
      idx,
      idxLen,
      idxVer,
      targetTriangles,
      data: null,
      ready: false,
    };
    cache.set(geo, e);
    const ratioArg = targetTriangles > 0 ? { ratio: TARGET_RATIO, targetTriangles } : TARGET_RATIO;
    const onReady = opts && typeof opts.onReady === 'function' ? opts.onReady : null;
    const sliceMs = opts && opts.sliceMs > 0 ? opts.sliceMs : 4;
    const isBusy = opts && typeof opts.isBusy === 'function' ? opts.isBusy : null;
    _lodQueue.push({
      geo,
      entry: e,
      posArr: pos.array,
      idxArr: idx && idx.array ? idx.array : null,
      ratioArg,
      onReady,
      sliceMs,
      isBusy,
    });
    _pumpLodQueue();
  }
  return e.data;
}
