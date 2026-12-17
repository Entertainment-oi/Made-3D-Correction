// Malla ligera que se dibuja solo mientras la cámara se mueve.
// Agrupa vértices por celdas y genera otro índice sobre los MISMOS vértices:
// conserva UV, pesos y morphs, y la geometría original no se toca.

export const LOD_MIN_TRIANGLES = 200000;
const TARGET_RATIO = 0.1;

export function buildClusterIndex(positions, index, ratio = TARGET_RATIO) {
  const vCount = positions.length / 3;
  const total = index ? index.length : vCount;
  if (!total) return null;
  let minX = Infinity, minY = Infinity, minZ = Infinity, max = -Infinity;
  for (let i = 0; i < positions.length; i += 3) {
    if (positions[i] < minX) minX = positions[i];
    if (positions[i + 1] < minY) minY = positions[i + 1];
    if (positions[i + 2] < minZ) minZ = positions[i + 2];
  }
  for (let i = 0; i < positions.length; i += 3) {
    max = Math.max(max, positions[i] - minX, positions[i + 1] - minY, positions[i + 2] - minZ);
  }
  if (!(max > 0) || !Number.isFinite(max)) return null;

  const wanted = total / 3 * ratio;
  let res = Math.max(8, Math.min(1024, Math.round(Math.sqrt(wanted / 3))));
  const rep = new Uint32Array(vCount);
  const out = new Uint32Array(total);
  let n = 0;
  for (let attempt = 0; attempt < 3; attempt++) {
    const cells = new Map();
    const s = (res - 1) / max;
    for (let v = 0; v < vCount; v++) {
      const i = v * 3;
      const key = (((positions[i] - minX) * s) | 0)
        + res * ((((positions[i + 1] - minY) * s) | 0) + res * (((positions[i + 2] - minZ) * s) | 0));
      const r = cells.get(key);
      if (r === undefined) { cells.set(key, v); rep[v] = v; } else rep[v] = r;
    }
    n = 0;
    for (let t = 0; t + 2 < total; t += 3) {
      const a = rep[index ? index[t] : t];
      const b = rep[index ? index[t + 1] : t + 1];
      const c = rep[index ? index[t + 2] : t + 2];
      if (a !== b && b !== c && a !== c) { out[n++] = a; out[n++] = b; out[n++] = c; }
    }
    if (n / 3 <= wanted * 1.5 || res <= 8) break;
    res = Math.max(8, Math.round(res * Math.sqrt(wanted / (n / 3))));
  }
  // Si casi no reduce, no merece la pena.
  return n > 0 && n < total * 0.6 ? out.slice(0, n) : null;
}

const cache = new WeakMap();

/** Devuelve el índice ligero, o null mientras no exista (se calcula en diferido). */
export function getLodIndex(geo) {
  const pos = geo?.attributes?.position;
  if (!pos) return null;
  const idx = geo.index || null;
  const tris = (idx ? idx.array.length : pos.count) / 3;
  if (tris < LOD_MIN_TRIANGLES) return null;
  const key = `${pos.array.length}|${idx ? `${idx.array.length}:${idx.version}` : 'n'}`;
  let e = cache.get(geo);
  if (!e || e.key !== key || e.idx !== idx) {
    e = { key, idx, data: null };
    cache.set(geo, e);
    const entry = e;
    setTimeout(() => {
      if (cache.get(geo) === entry) entry.data = buildClusterIndex(pos.array, idx ? idx.array : null);
    }, 300);
  }
  return e.data;
}
