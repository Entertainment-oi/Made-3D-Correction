// Made3D MegaStream — memory budgets, progressive GPU upload throttling,
// screen-space LOD selection (including >750K-vert meshes where QEM bails out),
// wireframe OOM protection, shadow caster throttling, and optional OPFS backing.

export const MEGA_MODEL_TRIS_THRESHOLD = 400_000;
export const MEGA_MODEL_BYTES_THRESHOLD = 32 * 1024 * 1024; // 32 MB
export const MEGA_WIREFRAME_CAP_MOBILE = 450_000;
export const MEGA_WIREFRAME_CAP_DESKTOP = 1_250_000;

/**
 * Estimates CPU typed-array byte size for a Geometry instance.
 */
export function estimateGeometryBytes(geo) {
  if (!geo) return 0;
  let bytes = 0;
  const attrs = geo.attributes;
  if (attrs) {
    for (const k in attrs) {
      const a = attrs[k];
      if (a && a.array && typeof a.array.byteLength === 'number') {
        bytes += a.array.byteLength;
      }
    }
  }
  if (geo.index && geo.index.array && typeof geo.index.array.byteLength === 'number') {
    bytes += geo.index.array.byteLength;
  }
  const morphs = geo.morphAttributes;
  if (morphs) {
    for (const k in morphs) {
      const list = morphs[k];
      if (Array.isArray(list)) {
        for (let i = 0; i < list.length; i++) {
          const m = list[i];
          if (m && m.array && typeof m.array.byteLength === 'number') bytes += m.array.byteLength;
        }
      }
    }
  }
  return bytes;
}

/**
 * Traverses a loaded scene subtree and computes geometry & triangle stats.
 * Deduplicates shared geometries so instanced/shared meshes aren't double-counted.
 */
export function estimateSceneStats(root) {
  const seenGeo = new Set();
  const seenTex = new Set();
  let meshCount = 0;
  let totalVertices = 0;
  let totalTriangles = 0;
  let uniqueTriangles = 0;
  let geometryBytes = 0;
  let maxMeshTriangles = 0;

  if (root && typeof root.traverse === 'function') {
    root.traverse((node) => {
      if (!node || !node.isMesh || !node.geometry) return;
      meshCount++;
      const g = node.geometry;
      const pos = g.attributes && g.attributes.position;
      const verts = pos ? (pos.count || ((pos.array?.length || 0) / 3) | 0) : 0;
      const tris = g.index && g.index.array
        ? ((g.index.array.length / 3) | 0)
        : ((verts / 3) | 0);
      totalTriangles += tris;
      if (tris > maxMeshTriangles) maxMeshTriangles = tris;
      if (!seenGeo.has(g)) {
        seenGeo.add(g);
        totalVertices += verts;
        uniqueTriangles += tris;
        geometryBytes += estimateGeometryBytes(g);
      }
      const mats = Array.isArray(node.material) ? node.material : node.material ? [node.material] : [];
      for (let i = 0; i < mats.length; i++) {
        const m = mats[i];
        if (!m) continue;
        for (const slot of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'metallicRoughnessMap', 'aoMap', 'emissiveMap']) {
          if (m[slot]) seenTex.add(m[slot]);
        }
      }
    });
  }

  return {
    meshCount,
    uniqueGeometries: seenGeo.size,
    textureCount: seenTex.size,
    totalVertices,
    totalTriangles,
    uniqueTriangles,
    maxMeshTriangles,
    geometryBytes,
  };
}

/**
 * Returns true if the scene stats or source file size should activate MegaStream mode.
 */
export function isMegaModel(stats, fileSizeBytes = 0) {
  if ((Number(fileSizeBytes) || 0) >= MEGA_MODEL_BYTES_THRESHOLD) return true;
  if (!stats) return false;
  return (stats.totalTriangles || 0) >= MEGA_MODEL_TRIS_THRESHOLD
    || (stats.geometryBytes || 0) >= MEGA_MODEL_BYTES_THRESHOLD;
}

/**
 * Computes tier-aware memory, upload, LOD, shadow, and wireframe budgets.
 */
export function computeMegaBudgets({
  deviceTier = 'medium',
  isMobile = false,
  backendType = 'webgl2',
  deviceMemoryGB = 0,
} = {}) {
  const memGB = Number(deviceMemoryGB)
    || (typeof navigator !== 'undefined' && Number(navigator.deviceMemory))
    || (isMobile ? 4 : 8);

  const isWebGPU = String(backendType || '').toLowerCase() === 'webgpu';
  const lowMem = memGB <= 3 || deviceTier === 'ultra-low';
  const midMem = !lowMem && (memGB <= 6 || isMobile || deviceTier === 'low' || deviceTier === 'medium');

  if (lowMem) {
    return {
      tier: 'constrained',
      vramBudgetMB: 160,
      cpuBudgetMB: 192,
      maxUploadBytesPerFrame: 6 * 1024 * 1024,
      maxUploadsPerFrame: 3,
      maxLodUploadsPerFrame: 1,
      maxClusterSliceMs: 2.0,
      maxTextureDim: 1024,
      // Reserve main-thread cluster LOD for meshes too huge for QEM Worker!
      lodMinTris: 120_000,
      lodTargetTris: 18_000,
      distantLodScreenPx: 120,
      shadowMaxCasterTris: 140_000,
      shadowMinScreenPx: 14,
      wireframeMaxTris: 250_000,
      autoEnableClusterLod: true,
    };
  }

  if (midMem) {
    return {
      tier: 'balanced',
      vramBudgetMB: isWebGPU ? 420 : 320,
      cpuBudgetMB: 384,
      maxUploadBytesPerFrame: 12 * 1024 * 1024,
      maxUploadsPerFrame: 6,
      maxLodUploadsPerFrame: 1,
      maxClusterSliceMs: 2.8,
      maxTextureDim: 2048,
      lodMinTris: isMobile ? 120_000 : 80_000,
      lodTargetTris: 28_000,
      distantLodScreenPx: 100,
      shadowMaxCasterTris: 350_000,
      shadowMinScreenPx: 10,
      wireframeMaxTris: isMobile ? MEGA_WIREFRAME_CAP_MOBILE : 800_000,
      autoEnableClusterLod: true,
    };
  }

  return {
    tier: 'high',
    vramBudgetMB: isWebGPU ? 1024 : 768,
    cpuBudgetMB: 1024,
    maxUploadBytesPerFrame: 32 * 1024 * 1024,
    maxUploadsPerFrame: 16,
    maxLodUploadsPerFrame: 3,
    maxClusterSliceMs: 4.5,
    maxTextureDim: 4096,
    lodMinTris: 90_000,
    lodTargetTris: 56_000,
    distantLodScreenPx: 80,
    shadowMaxCasterTris: 900_000,
    shadowMinScreenPx: 6,
    wireframeMaxTris: MEGA_WIREFRAME_CAP_DESKTOP,
    autoEnableClusterLod: true,
  };
}

/**
 * Checks whether OPFS (Origin Private File System) is available in this runtime.
 */
export function isOpfsAvailable() {
  return typeof navigator !== 'undefined'
    && navigator.storage != null
    && typeof navigator.storage.getDirectory === 'function';
}

/**
 * Safely returns the wireframe triangle cap for a renderer/device context.
 */
export function getWireframeMaxTriangles(renderer = null) {
  if (renderer?.megaManager?.budgets?.wireframeMaxTris > 0) {
    return renderer.megaManager.budgets.wireframeMaxTris;
  }
  if (renderer?.deviceTier === 'ultra-low') return 250_000;
  if (renderer?.isMobile) return MEGA_WIREFRAME_CAP_MOBILE;
  return MEGA_WIREFRAME_CAP_DESKTOP;
}

/**
 * Manages progressive uploads, LOD routing, shadow throttling, and optional
 * OPFS CPU-buffer eviction/rehydration for 200 MB+ scenes.
 */
export class MegaModelManager {
  constructor(opts = {}) {
    this.budgets = opts.budgets || computeMegaBudgets(opts);
    this.active = Boolean(opts.active);
    this.frameUploadBytes = 0;
    this.frameUploadCount = 0;
    this.frameLodUploads = 0;
    this.totalUploadedBytes = 0;
    this.pendingUploads = new Set();
    this.culledShadowCasters = 0;
    this.evictedCount = 0;
    this.evictedBytes = 0;
    this._shadowOut = [];
    this._opfsDirPromise = null;
    this._opfsFiles = new Map(); // geo -> { fileName, meta }
    this._opfsSeq = 0;
    this._sessionTag = `m3d_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  updateBudgets(opts = {}) {
    this.budgets = computeMegaBudgets(opts);
    return this.budgets;
  }

  beginFrame() {
    this.frameUploadBytes = 0;
    this.frameUploadCount = 0;
    this.frameLodUploads = 0;
    this.culledShadowCasters = 0;
    this.pendingUploads.clear();
  }

  canUploadLod() {
    if (!this.active) return true;
    const max = this.budgets.maxLodUploadsPerFrame || 1;
    return this.frameLodUploads < max;
  }

  recordLodUpload() {
    this.frameLodUploads++;
  }

  /**
   * Decides whether a GPU buffer upload may run in the current frame without
   * exceeding the per-frame byte/count budget. Always permits the very first
   * upload of a frame so giant single meshes are never starved indefinitely.
   */
  canUpload(key, byteLength = 0) {
    if (!this.active) return true;
    const b = this.budgets;
    if (this.frameUploadCount === 0) return true;
    if (this.frameUploadCount >= b.maxUploadsPerFrame) {
      if (key) this.pendingUploads.add(key);
      return false;
    }
    if (this.frameUploadBytes + byteLength > b.maxUploadBytesPerFrame) {
      if (key) this.pendingUploads.add(key);
      return false;
    }
    return true;
  }

  recordUpload(key, byteLength = 0) {
    this.frameUploadCount++;
    this.frameUploadBytes += Math.max(0, byteLength);
    this.totalUploadedBytes += Math.max(0, byteLength);
    if (key) this.pendingUploads.delete(key);
  }

  getPendingCount() {
    return this.pendingUploads.size;
  }

  canBuildWireframe(triangleCount) {
    return triangleCount <= (this.budgets.wireframeMaxTris || MEGA_WIREFRAME_CAP_DESKTOP);
  }

  /**
   * Selects the best LOD path for a mesh given interaction state and screen size.
   * Crucially returns 'cluster' for giant meshes (>750K verts) where QEM bails out.
   */
  selectLodMode(mesh, { interacting = false, screenPx = Infinity, isMobile = false } = {}) {
    if (!mesh || !mesh.geometry) return 'full';
    if (mesh.isInstancedMesh || mesh.isSkinnedMesh || mesh.skeleton) return 'full';
    if (mesh.isFloor || mesh.isGizmo || mesh.isTransformGizmo) return 'full';
    if (typeof mesh.isHelper === 'function' && mesh.isHelper()) return 'full';

    const g = mesh.geometry;
    const pos = g.attributes && g.attributes.position;
    if (!pos || !pos.array) return 'full';
    const verts = pos.count || ((pos.array.length / 3) | 0);
    const tris = g.index && g.index.array ? ((g.index.array.length / 3) | 0) : ((verts / 3) | 0);

    if (tris < this.budgets.lodMinTris) return 'full';

    const qemMaxVerts = isMobile ? 400_000 : 750_000;
    const needsLod = interacting || (this.active && screenPx < this.budgets.distantLodScreenPx);
    if (!needsLod) return 'full';

    if (verts > qemMaxVerts) return 'cluster';
    return 'qem';
  }

  /**
   * Returns true only when megaMode should engage main-thread cluster LOD for a geometry.
   * Avoids fighting the async QEM Worker on meshes that QEM already simplifies off-thread.
   */
  shouldUseClusterLodGeo(g, { isMobile = false } = {}) {
    if (!g) return false;
    if (g.userData?.isQemLodProxy) return false;
    const pos = g.attributes?.position;
    if (!pos || !pos.array) return false;
    const verts = pos.count || ((pos.array.length / 3) | 0);
    const tris = g.index?.array ? ((g.index.array.length / 3) | 0) : ((verts / 3) | 0);
    if (tris < this.budgets.lodMinTris) return false;
    const qemMaxVerts = isMobile ? 400_000 : 750_000;
    return verts > qemMaxVerts;
  }

  shouldUseClusterLod(mesh, opts = undefined) {
    return Boolean(mesh && this.shouldUseClusterLodGeo(mesh.geometry, opts));
  }

  /**
   * Returns cluster LOD options tailored to the current mega-model budget.
   */
  getClusterLodOptions(onReady = null, isBusy = null) {
    return {
      minTriangles: this.budgets.lodMinTris,
      targetTriangles: this.budgets.lodTargetTris,
      sliceMs: this.budgets.maxClusterSliceMs || 2.5,
      onReady: typeof onReady === 'function' ? onReady : null,
      isBusy: typeof isBusy === 'function' ? isBusy : null,
    };
  }

  /**
   * Filters shadow casters on mega scenes during interaction so shadows don't
   * choke the GPU with millions of invisible or sub-pixel caster triangles.
   * Reuses an internal array to prevent per-frame GC spikes on mobile.
   */
  filterShadowCasters(casters, { interacting = false, camera = null, viewportHeight = 600 } = {}) {
    if (!this.active || !Array.isArray(casters) || !casters.length) return casters;
    const b = this.budgets;
    const projY = camera?.projectionMatrix?.elements?.[5] || 0;
    const viewE = camera?.viewMatrix?.elements || null;

    let totalTris = 0;
    const out = this._shadowOut;
    out.length = 0;
    const maxTris = interacting ? b.shadowMaxCasterTris : b.shadowMaxCasterTris * 2;

    for (let i = 0; i < casters.length; i++) {
      const m = casters[i];
      const g = m?.geometry;
      if (!g) continue;
      const pos = g.attributes?.position;
      const tris = g.index?.array ? ((g.index.array.length / 3) | 0) : (((pos?.count || 0) / 3) | 0);

      // Cull tiny distant shadow casters when interacting on a mega scene
      if (interacting && viewE && projY > 0) {
        const bs = m.boundingSphere || (typeof g.getBoundingSphere === 'function' ? g.getBoundingSphere() : null);
        if (bs) {
          const e = m.matrixWorld?.elements;
          const cx = e ? e[0] * bs.center.x + e[4] * bs.center.y + e[8] * bs.center.z + e[12] : bs.center.x;
          const cy = e ? e[1] * bs.center.x + e[5] * bs.center.y + e[9] * bs.center.z + e[13] : bs.center.y;
          const cz = e ? e[2] * bs.center.x + e[6] * bs.center.y + e[10] * bs.center.z + e[14] : bs.center.z;
          const depth = -(viewE[2] * cx + viewE[6] * cy + viewE[10] * cz + viewE[14]);
          const scale = m.matrixWorld?.getMaxScale ? m.matrixWorld.getMaxScale() : 1;
          const wr = bs.radius * scale;
          if (depth > wr * 1.2) {
            const screenPx = (wr * projY * 0.5 * viewportHeight) / depth;
            if (screenPx < b.shadowMinScreenPx) {
              this.culledShadowCasters++;
              continue;
            }
          }
        }
      }

      if (totalTris > 0 && totalTris + tris > maxTris && interacting) {
        this.culledShadowCasters++;
        continue;
      }

      totalTris += tris;
      out.push(m);
    }

    return out;
  }

  async _getOpfsDir() {
    if (!isOpfsAvailable()) return null;
    if (!this._opfsDirPromise) {
      this._opfsDirPromise = (async () => {
        const root = await navigator.storage.getDirectory();
        return root.getDirectoryHandle(`made3d-mega-${this._sessionTag}`, { create: true });
      })().catch(() => null);
    }
    return this._opfsDirPromise;
  }

  /**
   * Serializes a geometry's raw CPU attribute + index buffers to OPFS and drops
   * the JS-heap typed arrays so huge static models can stay GPU-resident without
   * keeping duplicate hundreds of MB in JS RAM.
   */
  async evictGeometryToOpfs(geo, opts = {}) {
    if (!geo || !geo.attributes || !geo.attributes.position) return false;
    if (this._opfsFiles.has(geo)) return true;

    const dir = opts.opfsDir || (await this._getOpfsDir());
    if (!dir) return false;

    const chunks = [];
    const manifest = { attributes: [], index: null };
    let byteOffset = 0;

    for (const name of Object.keys(geo.attributes)) {
      const attr = geo.attributes[name];
      if (!attr || !attr.array || !ArrayBuffer.isView(attr.array)) continue;
      const arr = attr.array;
      const view = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
      chunks.push(view);
      manifest.attributes.push({
        name,
        itemSize: attr.itemSize,
        normalized: Boolean(attr.normalized),
        ctor: arr.constructor.name,
        byteOffset,
        byteLength: view.byteLength,
        count: attr.count,
        version: attr.version,
      });
      byteOffset += view.byteLength;
    }

    if (geo.index && geo.index.array && ArrayBuffer.isView(geo.index.array)) {
      const arr = geo.index.array;
      const view = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
      chunks.push(view);
      manifest.index = {
        ctor: arr.constructor.name,
        byteOffset,
        byteLength: view.byteLength,
        count: geo.index.count,
        version: geo.index.version,
      };
      byteOffset += view.byteLength;
    }

    if (byteOffset === 0) return false;

    const fileName = `geo_${++this._opfsSeq}.bin`;
    const handle = await dir.getFileHandle(fileName, { create: true });
    const writable = await handle.createWritable();
    for (let i = 0; i < chunks.length; i++) {
      await writable.write(chunks[i]);
    }
    await writable.close();

    // Ensure bounds are cached before dropping CPU position array
    if (typeof geo.getBoundingBox === 'function') geo.getBoundingBox();
    if (typeof geo.getBoundingSphere === 'function') geo.getBoundingSphere();

    this._opfsFiles.set(geo, { fileName, handle, manifest, byteLength: byteOffset });
    this.evictedCount++;
    this.evictedBytes += byteOffset;

    if (!geo.userData) geo.userData = {};
    geo.userData._cpuEvictedToOpfs = true;

    // Release JS-heap TypedArrays while preserving attribute metadata (count/itemSize/version)
    for (const meta of manifest.attributes) {
      const attr = geo.attributes[meta.name];
      if (attr) attr.array = null;
    }
    if (manifest.index && geo.index) {
      geo.index.array = null;
    }

    return true;
  }

  /**
   * Restores a geometry's CPU TypedArrays from OPFS (for editing, picking, or export).
   */
  async hydrateGeometryFromOpfs(geo) {
    const entry = this._opfsFiles.get(geo);
    if (!entry) return false;

    const file = await entry.handle.getFile();
    const ab = await file.arrayBuffer();
    const CTORS = {
      Float32Array,
      Uint32Array,
      Uint16Array,
      Uint8Array,
      Int16Array,
      Int8Array,
      Int32Array,
      Float64Array,
    };

    for (const meta of entry.manifest.attributes) {
      const Ctor = CTORS[meta.ctor] || Float32Array;
      const sliced = ab.slice(meta.byteOffset, meta.byteOffset + meta.byteLength);
      const attr = geo.attributes[meta.name];
      if (attr) {
        attr.array = new Ctor(sliced);
      }
    }

    if (entry.manifest.index && geo.index) {
      const idxMeta = entry.manifest.index;
      const Ctor = CTORS[idxMeta.ctor] || Uint32Array;
      const sliced = ab.slice(idxMeta.byteOffset, idxMeta.byteOffset + idxMeta.byteLength);
      geo.index.array = new Ctor(sliced);
    }

    if (geo.userData) delete geo.userData._cpuEvictedToOpfs;
    this.evictedCount = Math.max(0, this.evictedCount - 1);
    this.evictedBytes = Math.max(0, this.evictedBytes - entry.byteLength);
    this._opfsFiles.delete(geo);

    try {
      const dir = await this._getOpfsDir();
      if (dir && typeof dir.removeEntry === 'function') await dir.removeEntry(entry.fileName);
    } catch { /* ignore cleanup error */ }

    return true;
  }

  getStats() {
    return {
      active: this.active,
      tier: this.budgets.tier,
      frameUploadBytes: this.frameUploadBytes,
      frameUploadCount: this.frameUploadCount,
      totalUploadedBytes: this.totalUploadedBytes,
      pendingUploads: this.pendingUploads.size,
      culledShadowCasters: this.culledShadowCasters,
      evictedCount: this.evictedCount,
      evictedBytes: this.evictedBytes,
    };
  }

  async dispose() {
    this._opfsFiles.clear();
    this.pendingUploads.clear();
    this.evictedCount = 0;
    this.evictedBytes = 0;
    if (this._opfsDirPromise && isOpfsAvailable()) {
      try {
        const root = await navigator.storage.getDirectory();
        if (typeof root.removeEntry === 'function') {
          await root.removeEntry(`made3d-mega-${this._sessionTag}`, { recursive: true });
        }
      } catch { /* ignore */ }
    }
    this._opfsDirPromise = null;
  }
}
