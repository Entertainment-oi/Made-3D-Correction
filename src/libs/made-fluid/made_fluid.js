// Puente ES Module nativo para MadeFluid (`made_fluid.wasm`) sin Emscripten ni eval.
// Funciona tanto en navegador (fetch) como en Node.js (fs/promises).

const DEFAULT_WASM_URL = new URL('./made_fluid.wasm', import.meta.url).href;
const DEFAULT_WASM_TIMEOUT_MS = 25000;
const DEFAULT_FETCH_PROBE_MS = 4000;
const _bytesCache = new Map();
const _instanceCache = new Map();
const _resolvedExports = new Map();

function isValidWasmBinary(buf) {
  if (!buf || buf.byteLength < 8) return false;
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  return u8[0] === 0x00 && u8[1] === 0x61 && u8[2] === 0x73 && u8[3] === 0x6d;
}

function getSwStatus() {
  try {
    if (typeof navigator === 'undefined' || !navigator.serviceWorker) return 'none';
    return navigator.serviceWorker.controller ? 'controlled' : 'uncontrolled';
  } catch {
    return 'unknown';
  }
}

function formatDiag(diag) {
  const parts = [`paso=${diag.step}`, `ms=${Math.round(Date.now() - diag.startedAt)}`];
  if (diag.status != null) parts.push(`http=${diag.status}`);
  if (diag.contentType) parts.push(`tipo=${diag.contentType}`);
  if (diag.byteLength) parts.push(`bytes=${diag.byteLength}`);
  if (diag.sw) parts.push(`sw=${diag.sw}`);
  if (diag.url) parts.push(`url=${diag.url}`);
  return parts.join(', ');
}

function raceWithSignalAndTimeout(promise, { signal = null, timeoutMs = DEFAULT_WASM_TIMEOUT_MS, label = 'MadeFluid', getDiag = null } = {}) {
  if (signal?.aborted) {
    return Promise.reject(new Error(`${label}: cancelado.`));
  }
  return new Promise((resolve, reject) => {
    let settled = false;
    let timer = null;
    const onAbort = () => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      reject(new Error(`${label}: cancelado.`));
    };
    if (timeoutMs > 0) {
      timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        signal?.removeEventListener?.('abort', onAbort);
        const suffix = typeof getDiag === 'function' ? ` [${getDiag()}]` : '';
        reject(new Error(`${label}: tiempo de espera agotado (${timeoutMs}ms).${suffix}`));
      }, timeoutMs);
    }
    signal?.addEventListener?.('abort', onAbort, { once: true });
    Promise.resolve(promise).then(
      (val) => {
        if (settled) return;
        settled = true;
        if (timer) clearTimeout(timer);
        signal?.removeEventListener?.('abort', onAbort);
        resolve(val);
      },
      (err) => {
        if (settled) return;
        settled = true;
        if (timer) clearTimeout(timer);
        signal?.removeEventListener?.('abort', onAbort);
        reject(err);
      }
    );
  });
}

async function loadEmbeddedMadeFluidBytes() {
  const mod = await import('./made_fluid_embedded.js');
  if (typeof mod?.getEmbeddedMadeFluidBytes !== 'function') {
    throw new Error('MadeFluid: respaldo integrado no disponible.');
  }
  const raw = mod.getEmbeddedMadeFluidBytes();
  if (!isValidWasmBinary(raw)) {
    throw new Error('MadeFluid: el respaldo integrado no es un binario WebAssembly válido.');
  }
  return raw;
}

export async function loadMadeFluidWasmBytes(wasmUrl = DEFAULT_WASM_URL, opts = {}) {
  const timeoutMs = Number.isFinite(Number(opts?.timeoutMs)) ? Math.max(250, Number(opts.timeoutMs)) : DEFAULT_WASM_TIMEOUT_MS;
  const signal = opts?.signal || null;
  if (signal?.aborted) {
    throw new Error('MadeFluid: cancelado.');
  }
  if (_bytesCache.has(wasmUrl)) {
    return raceWithSignalAndTimeout(_bytesCache.get(wasmUrl), { signal, timeoutMs, label: 'MadeFluid' });
  }

  const isDefaultUrl = wasmUrl === DEFAULT_WASM_URL;
  const fetchProbeMs = isDefaultUrl ? Math.min(timeoutMs, DEFAULT_FETCH_PROBE_MS) : timeoutMs;
  const diag = {
    step: 'init',
    startedAt: Date.now(),
    status: null,
    contentType: '',
    byteLength: 0,
    sw: getSwStatus(),
    url: wasmUrl,
  };

  const p = (async () => {
    let raw;
    if (
      wasmUrl.startsWith('file://') &&
      typeof process !== 'undefined' &&
      process.versions &&
      process.versions.node
    ) {
      diag.step = 'fs';
      const fs = await import('fs/promises');
      const { fileURLToPath } = await import('url');
      const nodeBuf = await fs.readFile(fileURLToPath(wasmUrl));
      raw = nodeBuf.buffer.slice(nodeBuf.byteOffset, nodeBuf.byteOffset + nodeBuf.byteLength);
      diag.byteLength = raw.byteLength;
    } else if (typeof fetch === 'function') {
      const fetchCtrl = typeof AbortController === 'function' ? new AbortController() : null;
      const fetchTimer = fetchCtrl ? setTimeout(() => { try { fetchCtrl.abort(); } catch {} }, fetchProbeMs) : null;
      try {
        diag.step = 'fetch';
        const fetchPromise = (async () => {
          const res = await fetch(wasmUrl, {
            credentials: 'same-origin',
            ...(fetchCtrl ? { signal: fetchCtrl.signal } : {}),
          });
          diag.status = res.status;
          diag.contentType = res.headers?.get?.('content-type') || '';
          if (!res.ok) {
            throw new Error(`MadeFluid: HTTP ${res.status} al cargar ${wasmUrl}`);
          }
          diag.step = 'arrayBuffer';
          const buf = await res.arrayBuffer();
          diag.byteLength = buf?.byteLength || 0;
          return buf;
        })();
        raw = await raceWithSignalAndTimeout(fetchPromise, {
          timeoutMs: fetchProbeMs,
          label: 'MadeFluid',
          getDiag: () => formatDiag(diag),
        });
      } finally {
        if (fetchTimer) clearTimeout(fetchTimer);
      }
    } else {
      throw new Error('MadeFluid: fetch no disponible para cargar WASM.');
    }

    if (!isValidWasmBinary(raw)) {
      throw new Error(`MadeFluid: el recurso ${wasmUrl} no es un binario WebAssembly válido. [${formatDiag(diag)}]`);
    }
    return raw;
  })().catch((err) => {
    _bytesCache.delete(wasmUrl);
    throw err;
  });

  p.catch(() => {});
  _bytesCache.set(wasmUrl, p);
  return raceWithSignalAndTimeout(p, {
    signal,
    timeoutMs: isDefaultUrl ? Math.max(timeoutMs, fetchProbeMs + 500) : timeoutMs,
    label: 'MadeFluid',
    getDiag: () => formatDiag(diag),
  });
}

export async function loadMadeFluid(wasmUrl = DEFAULT_WASM_URL, opts = {}) {
  const cached = _resolvedExports.get(wasmUrl);
  if (cached) return cached;

  const timeoutMs = Number.isFinite(Number(opts?.timeoutMs)) ? Math.max(250, Number(opts.timeoutMs)) : DEFAULT_WASM_TIMEOUT_MS;
  const signal = opts?.signal || null;
  if (signal?.aborted) {
    throw new Error('MadeFluid: cancelado.');
  }

  if (_instanceCache.has(wasmUrl)) {
    return raceWithSignalAndTimeout(_instanceCache.get(wasmUrl), { signal, timeoutMs, label: 'MadeFluid' });
  }

  const isDefaultUrl = wasmUrl === DEFAULT_WASM_URL;
  const diag = {
    step: 'init',
    startedAt: Date.now(),
    status: null,
    contentType: '',
    byteLength: 0,
    sw: getSwStatus(),
    url: wasmUrl,
  };

  const p = (async () => {
    let bytes;
    let source = 'network';
    try {
      diag.step = 'loadBytes';
      bytes = await loadMadeFluidWasmBytes(wasmUrl, { timeoutMs });
      diag.byteLength = bytes?.byteLength || 0;
    } catch (firstErr) {
      if (signal?.aborted || !isDefaultUrl) throw firstErr;
      console.warn(
        '[MadeFluid] Falló la carga de made_fluid.wasm por red; usando respaldo integrado:',
        firstErr?.message || firstErr
      );
      diag.step = 'embedded';
      bytes = await loadEmbeddedMadeFluidBytes();
      diag.byteLength = bytes?.byteLength || 0;
      source = 'embedded';
    }
    diag.step = 'instantiate';
    const instPromise = WebAssembly.instantiate(bytes, {});
    const { instance } = await raceWithSignalAndTimeout(instPromise, {
      timeoutMs,
      label: 'MadeFluid',
      getDiag: () => formatDiag(diag),
    });
    _resolvedExports.set(wasmUrl, instance.exports);
    if (source === 'embedded') {
      console.info(`[MadeFluid] made_fluid.wasm activo vía respaldo integrado (${diag.byteLength} bytes).`);
    }
    return instance.exports;
  })().catch((err) => {
    _instanceCache.delete(wasmUrl);
    _resolvedExports.delete(wasmUrl);
    throw err;
  });

  p.catch(() => {});
  _instanceCache.set(wasmUrl, p);
  return raceWithSignalAndTimeout(p, {
    signal,
    timeoutMs,
    label: 'MadeFluid',
    getDiag: () => formatDiag(diag),
  });
}

export function preloadMadeFluid(wasmUrl = DEFAULT_WASM_URL, opts = {}) {
  return loadMadeFluid(wasmUrl, opts);
}

export function getMadeFluidSync(wasmUrl = DEFAULT_WASM_URL) {
  return _resolvedExports.get(wasmUrl) || null;
}

export function getMadeFluidCapabilities(wasmUrl = DEFAULT_WASM_URL) {
  const w = _resolvedExports.get(wasmUrl);
  if (!w) {
    return { loaded: false, version: 0, sph: false, splat: false, surfaceNets: false };
  }
  return {
    loaded: true,
    version: typeof w.mf_version === 'function' ? w.mf_version() : 0,
    sph: typeof w.mf_sph_step === 'function',
    splat: typeof w.mf_splat_and_smooth === 'function',
    surfaceNets: typeof w.mf_extract_surface_nets === 'function',
  };
}

/**
 * Crea una sesión reutilizable de MadeFluid en memoria lineal WASM.
 * Permite ejecutar SPH, splatting/suavizado 3D y Surface Nets con cero copias innecesarias.
 */
export function createMadeFluidSession(wasm, maxParticles, nx, ny, nz) {
  const gridLen = nx * ny * nz;
  const handle = wasm.mf_engine_new(maxParticles, nx, ny, nz);
  if (!handle) {
    throw new Error('MadeFluid: no se pudo reservar el motor WASM.');
  }

  let cachedBuf = null;
  let views = null;
  const syncViews = () => {
    const buf = wasm.memory.buffer;
    if (buf === cachedBuf && views) return views;
    cachedBuf = buf;
    views = {
      px: new Float32Array(buf, wasm.mf_px_ptr(handle), maxParticles),
      py: new Float32Array(buf, wasm.mf_py_ptr(handle), maxParticles),
      pz: new Float32Array(buf, wasm.mf_pz_ptr(handle), maxParticles),
      vx: new Float32Array(buf, wasm.mf_vx_ptr(handle), maxParticles),
      vy: new Float32Array(buf, wasm.mf_vy_ptr(handle), maxParticles),
      vz: new Float32Array(buf, wasm.mf_vz_ptr(handle), maxParticles),
      density: new Float32Array(buf, wasm.mf_density_ptr(handle), maxParticles),
      vis: new Float32Array(buf, wasm.mf_vis_ptr(handle), maxParticles),
      foam: new Float32Array(buf, wasm.mf_foam_ptr(handle), maxParticles),
      life: new Float32Array(buf, wasm.mf_life_ptr(handle), maxParticles),
      maxLife: new Float32Array(buf, wasm.mf_max_life_ptr(handle), maxParticles),
      field: new Float32Array(buf, wasm.mf_field_ptr(handle), gridLen),
      foamField: new Float32Array(buf, wasm.mf_foam_field_ptr(handle), gridLen),
    };
    return views;
  };

  return {
    get views() {
      return syncViews();
    },

    sphStep(pCount, h, dt, stiffness, restDensity, stScale, picBlend, isChSim, isGas, isApic, chDropZ) {
      wasm.mf_sph_step(
        handle,
        pCount,
        h,
        dt,
        stiffness,
        restDensity,
        stScale,
        picBlend,
        isChSim ? 1 : 0,
        isGas ? 1 : 0,
        isApic ? 1 : 0,
        chDropZ
      );
    },

    splatAndSmooth(
      pCount,
      originX,
      originY,
      originZ,
      cellSize,
      splatR,
      dom,
      isChannel,
      dropOffZ,
      edgeMargin,
      smoothPasses,
      extraDiffSmooth,
      isGas,
      adaptiveDomain,
      adaptiveMargin
    ) {
      wasm.mf_splat_and_smooth(
        handle,
        pCount,
        originX,
        originY,
        originZ,
        cellSize,
        splatR,
        dom.minX,
        dom.maxX,
        dom.minY,
        dom.maxY,
        dom.minZ,
        dom.maxZ,
        isChannel ? 1 : 0,
        dropOffZ,
        edgeMargin,
        smoothPasses,
        extraDiffSmooth ? 1 : 0,
        isGas ? 1 : 0,
        adaptiveDomain ? 1 : 0,
        adaptiveMargin
      );
    },

    extractSurfaceNets(iso, originX, originY, originZ, cellSize, clearWater) {
      const vc = wasm.mf_extract_surface_nets(
        handle,
        iso,
        originX,
        originY,
        originZ,
        cellSize,
        clearWater ? 1 : 0
      );
      if (vc === 0) {
        return {
          positions: new Float32Array(0),
          normals: new Float32Array(0),
          colors: new Float32Array(0),
          indices: new Uint16Array(0),
          vertexCount: 0,
          triangleCount: 0,
        };
      }
      const ic = wasm.mf_out_index_count(handle);
      const buf = wasm.memory.buffer;
      const positions = new Float32Array(buf, wasm.mf_out_positions_ptr(handle), vc * 3).slice();
      const normals = new Float32Array(buf, wasm.mf_out_normals_ptr(handle), vc * 3).slice();
      const colors = new Float32Array(buf, wasm.mf_out_colors_ptr(handle), vc * 3).slice();
      const rawIdx = new Uint32Array(buf, wasm.mf_out_indices_ptr(handle), ic);
      const indices = vc > 65535 ? rawIdx.slice() : new Uint16Array(rawIdx);
      return {
        positions,
        normals,
        colors,
        indices,
        vertexCount: vc,
        triangleCount: (ic / 3) | 0,
      };
    },

    dispose() {
      wasm.mf_engine_free(handle);
      cachedBuf = null;
      views = null;
    },
  };
}
