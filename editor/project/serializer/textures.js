import { Texture } from '../../../made3d.module.js';
import { isInternalHelperNode } from './buffers.js';

const _texDataUrlCache = new WeakMap();

export function canvasToDataUrlAsync(cv, mime = 'image/png', quality, timeoutMs = 1500) {
  return new Promise((resolve) => {
    if (!cv) {
      resolve(null);
      return;
    }
    let settled = false;
    let timer = null;
    const finish = (val) => {
      if (settled) return;
      settled = true;
      if (timer && typeof clearTimeout === 'function') {
        clearTimeout(timer);
        timer = null;
      }
      resolve(val ?? null);
    };
    const fallbackSync = () => {
      try {
        finish(cv.toDataURL(mime, quality));
      } catch (_) {
        finish(null);
      }
    };
    if (typeof cv.toBlob === 'function' && typeof FileReader !== 'undefined') {
      if (typeof setTimeout === 'function' && timeoutMs > 0) {
        timer = setTimeout(fallbackSync, timeoutMs);
        timer?.unref?.();
      }
      try {
        cv.toBlob((blob) => {
          if (settled) return;
          if (!blob) {
            fallbackSync();
            return;
          }
          try {
            const reader = new FileReader();
            reader.onload = () => finish(typeof reader.result === 'string' ? reader.result : null);
            reader.onerror = () => fallbackSync();
            reader.readAsDataURL(blob);
          } catch (_) {
            fallbackSync();
          }
        }, mime, quality);
        return;
      } catch (_) {
        /* fallback sync */
      }
    }
    fallbackSync();
  });
}

export function textureToCanvas(tex) {
  if (!tex || typeof document === 'undefined') return null;
  try {
    if (tex.image) {
      const img = tex.image;
      const w = img.naturalWidth || img.videoWidth || img.width || tex.width || 0;
      const h = img.naturalHeight || img.videoHeight || img.height || tex.height || 0;
      if (w > 0 && h > 0) {
        if (typeof HTMLCanvasElement !== 'undefined' && img instanceof HTMLCanvasElement) {
          return img;
        }
        const cv = document.createElement('canvas');
        cv.width = w;
        cv.height = h;
        const ctx = cv.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, w, h);
          return cv;
        }
      }
    }
    const mip = tex.mipmaps?.[0];
    if (!tex.compressed && mip && mip.data && mip.width > 0 && mip.height > 0 && mip.data.length >= mip.width * mip.height * 4) {
      const cv = document.createElement('canvas');
      cv.width = mip.width;
      cv.height = mip.height;
      const ctx = cv.getContext('2d');
      if (ctx) {
        const clamped = new Uint8ClampedArray(mip.width * mip.height * 4);
        clamped.set(mip.data.subarray(0, mip.width * mip.height * 4));
        ctx.putImageData(new ImageData(clamped, mip.width, mip.height), 0, 0);
        return cv;
      }
    }
  } catch (_) {
    return null;
  }
  return null;
}

export function mip0ToCanvas(mip0, flipY = false) {
  if (!mip0 || !mip0.data || !(mip0.width > 0) || !(mip0.height > 0) || typeof document === 'undefined') {
    return null;
  }
  const w = mip0.width | 0;
  const h = mip0.height | 0;
  const src = mip0.data;
  if (src.length < w * h * 4) return null;
  try {
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    const ctx = cv.getContext('2d');
    if (!ctx) return null;
    const rgba = new Uint8ClampedArray(w * h * 4);
    const rowBytes = w * 4;
    if (flipY) {
      for (let y = 0; y < h; y++) {
        const srcOff = (h - 1 - y) * rowBytes;
        rgba.set(src.subarray(srcOff, srcOff + rowBytes), y * rowBytes);
      }
    } else {
      rgba.set(src.subarray(0, w * h * 4));
    }
    ctx.putImageData(new ImageData(rgba, w, h), 0, 0);
    return cv;
  } catch (_) {
    return null;
  }
}

export function getDirectImageDataUrl(tex) {
  const img = tex?.image;
  if (typeof HTMLImageElement !== 'undefined' && img instanceof HTMLImageElement && typeof img.src === 'string' && img.src.startsWith('data:')) {
    return img.src;
  }
  return null;
}

export function textureImageToDataUrl(tex) {
  if (!tex || typeof document === 'undefined') return null;
  const cached = _texDataUrlCache.get(tex);
  if (cached && cached.version === tex.version) return cached.dataUrl;

  const direct = getDirectImageDataUrl(tex);
  if (direct) {
    _texDataUrlCache.set(tex, { version: tex.version, dataUrl: direct });
    return direct;
  }

  const cv = textureToCanvas(tex);
  if (!cv) return null;
  try {
    const dataUrl = cv.toDataURL('image/png');
    _texDataUrlCache.set(tex, { version: tex.version, dataUrl });
    return dataUrl;
  } catch (_) {
    return null;
  }
}

let _sampleCanvas = null;
let _sampleCtx = null;

function canvasLooksOpaque(cv) {
  try {
    if (!_sampleCanvas) {
      _sampleCanvas = document.createElement('canvas');
      _sampleCanvas.width = 16;
      _sampleCanvas.height = 16;
      _sampleCtx = _sampleCanvas.getContext('2d', { willReadFrequently: true });
    }
    if (!_sampleCtx) return false;
    _sampleCtx.clearRect(0, 0, 16, 16);
    _sampleCtx.drawImage(cv, 0, 0, 16, 16);
    const data = _sampleCtx.getImageData(0, 0, 16, 16).data;
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] < 250) return false;
    }
    return true;
  } catch (_) {
    return false;
  }
}

async function encodeTextureCanvasOptimal(cv, tex) {
  const w = cv?.width || 0;
  const h = cv?.height || 0;
  const isLinear = tex?.colorSpace === 'linear';
  const isLargeColor = !isLinear && (w * h >= 256 * 256);
  if (isLargeColor && canvasLooksOpaque(cv)) {
    const webp = await canvasToDataUrlAsync(cv, 'image/webp', 0.86, 2500);
    if (webp && webp.startsWith('data:image/webp')) return webp;
    const jpg = await canvasToDataUrlAsync(cv, 'image/jpeg', 0.88, 2500);
    if (jpg && jpg.startsWith('data:image/jpeg')) return jpg;
  }
  return canvasToDataUrlAsync(cv, 'image/png', undefined, 3000);
}

export async function prewarmSceneTextureCache({ sceneStore, timeline, viewport, onProgress = null } = {}) {
  const tasks = [];
  const seen = new Set();

  const queueTex = (tex) => {
    if (!tex || !tex.isTexture || seen.has(tex)) return;
    seen.add(tex);
    if (tex.userData?.presetId) return;
    const cached = _texDataUrlCache.get(tex);
    if (cached && cached.version === tex.version) return;
    const direct = getDirectImageDataUrl(tex);
    if (direct) {
      _texDataUrlCache.set(tex, { version: tex.version, dataUrl: direct });
      return;
    }
    tasks.push(tex);
  };

  for (const root of sceneStore?.userObjects || []) {
    if (!root || isInternalHelperNode(root)) continue;
    root.traverse?.((node) => {
      if (isInternalHelperNode(node)) return;
      const mats = Array.isArray(node.material) ? node.material : node.material ? [node.material] : [];
      for (const m of mats) {
        if (!m) continue;
        queueTex(m.map);
        queueTex(m.normalMap);
        queueTex(m.roughnessMap);
        queueTex(m.metalnessMap);
        queueTex(m.metallicRoughnessMap);
        queueTex(m.aoMap);
        queueTex(m.emissiveMap);
        queueTex(m.matcap);
      }
    });
  }

  const allClips = timeline ? timeline.getAllClips(sceneStore?.animations) : (sceneStore?.animations || []);
  for (const clip of allClips) {
    for (const tr of clip?.tracks || []) {
      if (tr?.isObjectTrack && Array.isArray(tr.values)) {
        for (const v of tr.values) {
          if (v?.isTexture) queueTex(v);
        }
      }
    }
  }

  if (viewport?.scene?.environmentPreset === 'custom' && viewport.scene.environment) {
    queueTex(viewport.scene.environment);
  }

  const total = tasks.length;
  if (!total) return;

  const nowMs = () =>
    typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now()
      : Date.now();
  let lastYield = nowMs();

  // Procesar secuencialmente evita crear decenas de canvas 4K simultáneos; cede solo cada ~36ms.
  for (let i = 0; i < total; i++) {
    const tex = tasks[i];
    const ver = tex.version;
    try {
      const cv = textureToCanvas(tex);
      if (cv) {
        const dataUrl = await encodeTextureCanvasOptimal(cv, tex);
        if (dataUrl) _texDataUrlCache.set(tex, { version: ver, dataUrl });
        if (cv !== tex.image) {
          cv.width = 0;
          cv.height = 0;
        }
      } else if (typeof tex._decodeRgbaLevel0 === 'function') {
        const mip0 = await tex._decodeRgbaLevel0();
        const decodedCv = mip0ToCanvas(mip0, tex.flipY === true);
        if (decodedCv) {
          const dataUrl = await encodeTextureCanvasOptimal(decodedCv, tex);
          if (dataUrl) _texDataUrlCache.set(tex, { version: ver, dataUrl });
          decodedCv.width = 0;
          decodedCv.height = 0;
        }
      }
    } catch (_) {
      /* ignore failed texture */
    }
    const t = nowMs();
    if (typeof onProgress === 'function') {
      onProgress((i + 1) / total, `Procesando textura ${i + 1}/${total}${tex.name ? `: ${tex.name}` : ''}…`);
    }
    if (t - lastYield >= 36 && typeof setTimeout === 'function' && i < total - 1) {
      await new Promise((r) => setTimeout(r, 0));
      lastYield = nowMs();
    }
  }
}

export function loadImageAsync(dataUrl, timeoutMs = 3000) {
  return new Promise((resolve) => {
    if (!dataUrl || typeof Image === 'undefined') {
      resolve(null);
      return;
    }
    const img = new Image();
    let settled = false;
    let timer = null;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      img.onload = null;
      img.onerror = null;
      if (timer && typeof clearTimeout === 'function') {
        clearTimeout(timer);
        timer = null;
      }
      resolve(result);
    };
    if (typeof setTimeout === 'function' && timeoutMs > 0) {
      timer = setTimeout(() => finish(null), timeoutMs);
      timer?.unref?.();
    }
    img.onload = () => finish(img);
    img.onerror = () => finish(null);
    img.src = dataUrl;
    if (img.complete && img.naturalWidth > 0) {
      finish(img);
    }
  });
}

export function serializeTexturePool(pool, texMap, tex) {
  if (!tex || !tex.isTexture) return null;
  if (texMap.has(tex)) return texMap.get(tex);
  const idx = pool.length;
  texMap.set(tex, idx);

  const presetId = tex.userData?.presetId || null;
  const dataUrl = presetId ? null : textureImageToDataUrl(tex);
  let cleanUserData = {};
  if (tex.userData) {
    cleanUserData = { ...tex.userData };
    delete cleanUserData.basePixels;
  }
  pool.push({
    name: tex.name || '',
    presetId,
    dataUrl,
    width: tex.width || 0,
    height: tex.height || 0,
    colorSpace: tex.colorSpace || 'srgb',
    wrapS: tex.wrapS || 'repeat',
    wrapT: tex.wrapT || 'repeat',
    minFilter: tex.minFilter || 'linear-mipmap',
    magFilter: tex.magFilter || 'linear',
    flipY: tex.flipY !== false,
    texCoord: tex.texCoord || 0,
    rotation: tex.rotation || 0,
    repeat: [tex.repeat?.x ?? 1, tex.repeat?.y ?? 1],
    offset: [tex.offset?.x ?? 0, tex.offset?.y ?? 0],
    center: [tex.center?.x ?? 0, tex.center?.y ?? 0],
    userData: cleanUserData,
  });
  return idx;
}

export async function deserializeTextureEntry(entry) {
  if (!entry) return null;
  const opts = {
    name: entry.name || '',
    colorSpace: entry.colorSpace || 'srgb',
    wrapS: entry.wrapS || 'repeat',
    wrapT: entry.wrapT || 'repeat',
    minFilter: entry.minFilter || 'linear-mipmap',
    magFilter: entry.magFilter || 'linear',
    flipY: entry.flipY !== false,
    texCoord: entry.texCoord || 0,
    rotation: entry.rotation || 0,
    repeat: { x: entry.repeat?.[0] ?? 1, y: entry.repeat?.[1] ?? 1 },
    offset: { x: entry.offset?.[0] ?? 0, y: entry.offset?.[1] ?? 0 },
    center: { x: entry.center?.[0] ?? 0, y: entry.center?.[1] ?? 0 },
    userData: entry.userData ? { ...entry.userData } : {},
  };

  let tex = null;
  if (entry.presetId && typeof Texture.createPreset === 'function') {
    tex = Texture.createPreset(entry.presetId, opts);
  } else if (entry.dataUrl) {
    const img = await loadImageAsync(entry.dataUrl);
    if (img) {
      tex = new Texture(img, {
        ...opts,
        width: img.naturalWidth || img.width || entry.width || 0,
        height: img.naturalHeight || img.height || entry.height || 0,
      });
    }
  }
  if (tex) {
    if (entry.userData && typeof entry.userData === 'object') {
      tex.userData = { ...(tex.userData || {}), ...entry.userData };
    }
    tex.name = entry.name || tex.name || '';
    tex.needsUpdate = true;
  }
  return tex;
}
