// Caché y cola serial para mallas proxy QEM generadas UNA sola vez en segundo plano
// mediante `made_optimize.wasm` (sin deformar la silueta ni bloquear la UI).
// La geometría original nunca se modifica y se restaura al instante al soltar la cámara/gizmo.
import { Geometry } from '../geometry/Geometry.js';
import { BufferAttribute } from '../geometry/BufferAttribute.js';

export const QEM_MIN_TRIANGLES_MOBILE = 24000;
export const QEM_MIN_TRIANGLES_DESKTOP = 48000;
export const QEM_MAX_VERTS_MOBILE = 400000;
export const QEM_MAX_VERTS_DESKTOP = 750000;

const _cache = new WeakMap();
const _queue = [];
const _pendingJobs = new Map();
let _worker = null;
let _workerFailed = false;
let _activeJobId = 0;
let _nextJobId = 1;

function hasMorphTargets(geo) {
  const ma = geo && geo.morphAttributes;
  if (!ma) return false;
  if (Array.isArray(ma.position) && ma.position.length > 0) return true;
  if (Array.isArray(ma.normal) && ma.normal.length > 0) return true;
  return false;
}

function getTriangleCount(geo) {
  const pos = geo && geo.attributes && geo.attributes.position;
  if (!pos) return 0;
  return geo.index ? ((geo.index.array.length / 3) | 0) : ((pos.count / 3) | 0);
}

function getVertexCount(geo) {
  const pos = geo && geo.attributes && geo.attributes.position;
  if (!pos || !pos.array) return 0;
  return pos.count || ((pos.array.length / 3) | 0);
}

export function canUseQemLod(mesh, opts = null) {
  if (!mesh || !mesh.geometry) return false;
  if (mesh.isInstancedMesh || mesh.isSkinnedMesh || mesh.skeleton) return false;
  if (mesh.isFloor || mesh.isGizmo || mesh.isTransformGizmo) return false;
  if (mesh.isGridHelper || mesh.isSkeletonHelper || mesh.isCameraHelper || mesh.isParticleMesh) return false;
  if (typeof mesh.isHelper === 'function' && mesh.isHelper()) return false;
  if (mesh.userData && mesh.userData.noQemLod) return false;
  if (mesh.drawMode && mesh.drawMode !== 'triangles') return false;
  const mat = mesh.material;
  if (mat && (mat.wireframe || mat.isWeightHeatmap)) return false;

  const geo = mesh.geometry;
  const pos = geo.attributes && geo.attributes.position;
  if (!pos || !pos.array || pos.itemSize !== 3) return false;
  if (hasMorphTargets(geo)) return false;

  const isMobile = Boolean(opts && opts.isMobile);
  const minTris = opts && opts.minTriangles > 0
    ? opts.minTriangles
    : (isMobile ? QEM_MIN_TRIANGLES_MOBILE : QEM_MIN_TRIANGLES_DESKTOP);
  const maxVerts = opts && opts.maxVertices > 0
    ? opts.maxVertices
    : (isMobile ? QEM_MAX_VERTS_MOBILE : QEM_MAX_VERTS_DESKTOP);

  const tris = getTriangleCount(geo);
  const verts = getVertexCount(geo);
  if (tris < minTris || verts > maxVerts) return false;
  return true;
}

function ensureWorker() {
  if (_workerFailed) return null;
  if (_worker) return _worker;
  if (typeof Worker !== 'function') {
    _workerFailed = true;
    return null;
  }
  try {
    const worker = new Worker(new URL('./qemLodWorker.js', import.meta.url), { type: 'module' });
    worker.onmessage = handleWorkerMessage;
    worker.onerror = () => {
      const pending = _pendingJobs.get(_activeJobId);
      if (pending) {
        _pendingJobs.delete(_activeJobId);
        const cur = _cache.get(pending.geo);
        if (cur && cur.version === pending.version) {
          _cache.set(pending.geo, { status: 'skipped', version: pending.version, geometry: null });
        }
      }
      _activeJobId = 0;
      _workerFailed = true;
      try { worker.terminate(); } catch { /* noop */ }
      _worker = null;
      _queue.length = 0;
    };
    _worker = worker;
    return _worker;
  } catch {
    _workerFailed = true;
    return null;
  }
}

function cloneTypedArray(arr) {
  if (!arr) return null;
  if (ArrayBuffer.isView(arr) && typeof arr.slice === 'function') return arr.slice();
  return new Float32Array(arr);
}

function buildProxyGeometry(msg, srcGeo) {
  const proxy = new Geometry();
  proxy.setAttribute('position', msg.positions, 3);
  if (msg.normals && msg.normalSize) {
    proxy.setAttribute('normal', new BufferAttribute(msg.normals, msg.normalSize));
  }
  if (msg.uvs && msg.uvSize) {
    proxy.setAttribute('uv', new BufferAttribute(msg.uvs, msg.uvSize));
  }
  if (msg.colors && msg.colorSize) {
    proxy.setAttribute('color', new BufferAttribute(msg.colors, msg.colorSize));
  }
  proxy.setIndex(msg.indices);
  if (srcGeo.boundingSphere) {
    proxy.boundingSphere = srcGeo.boundingSphere;
    proxy._bsVersion = proxy.attributes.position.version;
  }
  if (srcGeo.boundingBox) {
    proxy.boundingBox = srcGeo.boundingBox;
    proxy._bbVersion = proxy.attributes.position.version;
  }
  proxy.userData = { isQemLodProxy: true, sourceTriangles: msg.origTriangles, proxyTriangles: msg.outTriangles };
  return proxy;
}

function pumpQueue() {
  if (_activeJobId || _queue.length === 0) return;
  const worker = ensureWorker();
  if (!worker) {
    _queue.length = 0;
    return;
  }

  const job = _queue.shift();
  const { geo, version } = job;
  const cur = _cache.get(geo);
  if (!cur || cur.version !== version || cur.status !== 'pending') {
    pumpQueue();
    return;
  }
  if (geo.version !== version) {
    _cache.delete(geo);
    pumpQueue();
    return;
  }

  const posAttr = geo.attributes && geo.attributes.position;
  if (!posAttr || !posAttr.array) {
    _cache.set(geo, { status: 'skipped', version, geometry: null });
    pumpQueue();
    return;
  }

  const bs = typeof geo.getBoundingSphere === 'function' ? geo.getBoundingSphere() : geo.boundingSphere;
  const radius = bs && bs.radius > 0 && Number.isFinite(bs.radius) ? bs.radius : 1;
  const origTriangles = getTriangleCount(geo);
  const ratio = job.ratio > 0 ? Math.max(0.12, Math.min(0.65, job.ratio)) : 0.3;
  const targetTriangles = Math.max(
    1000,
    Math.min(Math.floor(origTriangles * 0.65), job.targetTriangles > 0 ? Math.min(job.targetTriangles, Math.round(origTriangles * ratio)) : Math.round(origTriangles * ratio))
  );

  const nAttr = geo.attributes.normal;
  const uvAttr = geo.attributes.uv;
  const cAttr = geo.attributes.color;
  const estBytes =
    (posAttr.array.byteLength || 0) +
    (geo.index && geo.index.array ? geo.index.array.byteLength : 0) +
    (nAttr && nAttr.array ? nAttr.array.byteLength : 0) +
    (uvAttr && uvAttr.array ? uvAttr.array.byteLength : 0) +
    (cAttr && cAttr.array ? cAttr.array.byteLength : 0);
  const maxCloneBytes = job.maxCloneBytes > 0 ? job.maxCloneBytes : 32 * 1024 * 1024;
  if (estBytes > maxCloneBytes) {
    _cache.set(geo, { status: 'skipped', version, geometry: null });
    pumpQueue();
    return;
  }

  const positions = posAttr.array instanceof Float32Array ? posAttr.array.slice() : Float32Array.from(posAttr.array);
  const indices = geo.index && geo.index.array
    ? (geo.index.array instanceof Uint32Array ? geo.index.array.slice() : Uint32Array.from(geo.index.array))
    : null;
  const normals = nAttr && nAttr.array ? cloneTypedArray(nAttr.array) : null;
  const uvs = uvAttr && uvAttr.array ? cloneTypedArray(uvAttr.array) : null;
  const colors = cAttr && cAttr.array ? cloneTypedArray(cAttr.array) : null;

  const transfers = [positions.buffer];
  if (indices) transfers.push(indices.buffer);
  if (normals) transfers.push(normals.buffer);
  if (uvs) transfers.push(uvs.buffer);
  if (colors) transfers.push(colors.buffer);

  const id = _nextJobId++;
  _activeJobId = id;
  _pendingJobs.set(id, job);

  // lod.rs evalúa error cuadrático ponderado por área (sqrt(area) * dist ≈ radius²):
  // dejamos maxError=0 para que QEM colapse aristas de menor costo primero (con bloqueo
  // de bordes y chequeo de inversión de normales dot < 0.2) y validamos el error final aquí.
  const maxError = 0;
  const maxErrorAllowed = radius * radius * 0.02;

  try {
    worker.postMessage({
      id,
      positions,
      indices,
      normals,
      normalSize: normals ? (nAttr.itemSize || 3) : 0,
      uvs,
      uvSize: uvs ? (uvAttr.itemSize || 2) : 0,
      colors,
      colorSize: colors ? (cAttr.itemSize || 3) : 0,
      targetTriangles,
      maxError,
      maxErrorAllowed,
      origTriangles,
      preserveBorders: true,
    }, transfers);
  } catch {
    _pendingJobs.delete(id);
    _activeJobId = 0;
    _cache.set(geo, { status: 'skipped', version, geometry: null });
    pumpQueue();
  }
}

function handleWorkerMessage(event) {
  const msg = event && event.data;
  if (!msg || typeof msg.id !== 'number') return;
  const job = _pendingJobs.get(msg.id);
  _pendingJobs.delete(msg.id);
  if (_activeJobId === msg.id) _activeJobId = 0;

  if (job) {
    const { geo, version, onReady } = job;
    if (geo.version === version) {
      if (msg.ok && msg.positions && msg.indices) {
        const proxyGeo = buildProxyGeometry(msg, geo);
        _cache.set(geo, { status: 'ready', version, geometry: proxyGeo });
        if (typeof onReady === 'function') onReady();
      } else {
        _cache.set(geo, { status: 'skipped', version, geometry: null });
      }
    }
  }
  if (_queue.length > 0) {
    const t = setTimeout(pumpQueue, 16);
    t?.unref?.();
  }
}

/**
 * Devuelve la geometría proxy QEM si ya está lista para esta malla.
 * Si no existe aún, la encola en segundo plano sin bloquear el cuadro actual y devuelve `null`.
 */
export function getQemLodGeometry(mesh, opts = null) {
  if (!canUseQemLod(mesh, opts)) return null;
  const geo = mesh.geometry;
  const version = geo.version;
  const entry = _cache.get(geo);
  if (entry && entry.version === version) {
    return entry.status === 'ready' ? entry.geometry : null;
  }
  if (_workerFailed || typeof Worker !== 'function') return null;

  _cache.set(geo, { status: 'pending', version, geometry: null });
  _queue.push({
    geo,
    version,
    ratio: opts && opts.ratio ? opts.ratio : 0.3,
    targetTriangles: opts && opts.targetTriangles ? opts.targetTriangles : 0,
    maxCloneBytes: opts && opts.maxCloneBytes > 0 ? opts.maxCloneBytes : 0,
    onReady: opts && typeof opts.onReady === 'function' ? opts.onReady : null,
  });
  pumpQueue();
  return null;
}

export function clearQemLodForGeometry(geo) {
  if (geo) _cache.delete(geo);
}
