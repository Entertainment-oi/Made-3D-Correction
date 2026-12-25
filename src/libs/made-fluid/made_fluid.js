// Puente ES Module nativo para MadeFluid (`made_fluid.wasm`) sin Emscripten ni eval.
// Funciona tanto en navegador (fetch) como en Node.js (fs/promises).

const DEFAULT_WASM_URL = new URL('./made_fluid.wasm', import.meta.url).href;
const _bytesCache = new Map();
const _instanceCache = new Map();
const _resolvedExports = new Map();

function isValidWasmBinary(buf) {
  if (!buf || buf.byteLength < 8) return false;
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  return u8[0] === 0x00 && u8[1] === 0x61 && u8[2] === 0x73 && u8[3] === 0x6d;
}

export async function loadMadeFluidWasmBytes(wasmUrl = DEFAULT_WASM_URL) {
  if (_bytesCache.has(wasmUrl)) return _bytesCache.get(wasmUrl);

  const p = (async () => {
    let raw;
    if (
      wasmUrl.startsWith('file://') &&
      typeof process !== 'undefined' &&
      process.versions &&
      process.versions.node
    ) {
      const fs = await import('fs/promises');
      const { fileURLToPath } = await import('url');
      const nodeBuf = await fs.readFile(fileURLToPath(wasmUrl));
      raw = nodeBuf.buffer.slice(nodeBuf.byteOffset, nodeBuf.byteOffset + nodeBuf.byteLength);
    } else if (typeof fetch === 'function') {
      const res = await fetch(wasmUrl);
      if (!res.ok) {
        throw new Error(`MadeFluid: no se pudo cargar ${wasmUrl} (${res.status})`);
      }
      raw = await res.arrayBuffer();
    } else {
      throw new Error('MadeFluid: fetch no disponible para cargar WASM.');
    }

    if (!isValidWasmBinary(raw)) {
      throw new Error(`MadeFluid: el recurso ${wasmUrl} no es un binario WebAssembly válido.`);
    }
    return raw;
  })().catch((err) => {
    _bytesCache.delete(wasmUrl);
    throw err;
  });

  _bytesCache.set(wasmUrl, p);
  return p;
}

export async function loadMadeFluid(wasmUrl = DEFAULT_WASM_URL) {
  if (_instanceCache.has(wasmUrl)) return _instanceCache.get(wasmUrl);

  const p = (async () => {
    const bytes = await loadMadeFluidWasmBytes(wasmUrl);
    const { instance } = await WebAssembly.instantiate(bytes, {});
    _resolvedExports.set(wasmUrl, instance.exports);
    return instance.exports;
  })().catch((err) => {
    _instanceCache.delete(wasmUrl);
    _resolvedExports.delete(wasmUrl);
    throw err;
  });

  _instanceCache.set(wasmUrl, p);
  return p;
}

export function preloadMadeFluid(wasmUrl = DEFAULT_WASM_URL) {
  return loadMadeFluid(wasmUrl);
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
