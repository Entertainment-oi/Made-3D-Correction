import { Texture } from '../../textures/Texture.js';
import { parseHexColor, rgbToHex, wrapUnit } from '../colorUtils.js';
import { _triCache, GUTTER_RADIUS, getMeshPrimaryMaterial, hasNonIdentityUvTransform, hasOverlappingOrMissingUVs } from './constants.js';
import { unwrapSmartAtlas } from './unwrap.js';
import { getPaintTriData } from './spatialAndSeams.js';

export function readTextureRgbaBytes(tex) {
  if (!tex) return null;
  if (!tex.compressed && Array.isArray(tex.mipmaps) && tex.mipmaps[0]?.data) {
    const m = tex.mipmaps[0];
    const copy = new Uint8Array(m.data);
    if (tex.flipY !== false && m.width > 0 && m.height > 1 && copy.length >= m.width * m.height * 4) {
      const rowBytes = m.width * 4;
      const tmp = new Uint8Array(rowBytes);
      for (let y = 0; y < (m.height >> 1); y++) {
        const topOff = y * rowBytes;
        const botOff = (m.height - 1 - y) * rowBytes;
        tmp.set(copy.subarray(topOff, topOff + rowBytes));
        copy.set(copy.subarray(botOff, botOff + rowBytes), topOff);
        copy.set(tmp, botOff);
      }
    }
    return { width: m.width, height: m.height, data: copy };
  }
  const img = tex.image;
  if (!img || typeof document === 'undefined') return null;
  const w = img.naturalWidth || img.videoWidth || img.width || 0;
  const h = img.naturalHeight || img.videoHeight || img.height || 0;
  if (!w || !h) return null;
  try {
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    const ctx = cv.getContext('2d');
    if (!ctx) return null;
    if (tex.flipY !== false) {
      ctx.translate(0, h);
      ctx.scale(1, -1);
    }
    ctx.drawImage(img, 0, 0, w, h);
    const id = ctx.getImageData(0, 0, w, h);
    return { width: w, height: h, data: new Uint8Array(id.data.buffer.slice(0)) };
  } catch (_) {
    return null;
  }
}

function clampDim(val, fallback) {
  return Math.max(64, Math.min(4096, Math.round(Number(val) || fallback)));
}

function computeMeshWorldSurfaceArea(mesh) {
  const geo = mesh?.geometry;
  const posAttr = geo?.attributes?.position;
  if (!posAttr || !posAttr.array) return 1;
  if (typeof mesh.updateWorldMatrix === 'function') {
    mesh.updateWorldMatrix(true, false);
  }
  const wm = mesh.matrixWorld?.elements;
  const pos = posAttr.array;
  const idx = geo.index ? geo.index.array : null;
  const tris = idx ? (idx.length / 3) | 0 : (posAttr.count / 3) | 0;
  if (!tris) return 1;

  let sx = 1, sy = 1, sz = 1;
  if (wm) {
    sx = Math.hypot(wm[0], wm[1], wm[2]) || 1;
    sy = Math.hypot(wm[4], wm[5], wm[6]) || 1;
    sz = Math.hypot(wm[8], wm[9], wm[10]) || 1;
  }

  let area = 0;
  for (let t = 0; t < tris; t++) {
    const t3 = t * 3;
    const ia = (idx ? idx[t3] : t3) * 3;
    const ib = (idx ? idx[t3 + 1] : t3 + 1) * 3;
    const ic = (idx ? idx[t3 + 2] : t3 + 2) * 3;
    const ax = pos[ia] * sx, ay = pos[ia + 1] * sy, az = pos[ia + 2] * sz;
    const e1x = pos[ib] * sx - ax, e1y = pos[ib + 1] * sy - ay, e1z = pos[ib + 2] * sz - az;
    const e2x = pos[ic] * sx - ax, e2y = pos[ic + 1] * sy - ay, e2z = pos[ic + 2] * sz - az;
    const cx = e1y * e2z - e1z * e2y;
    const cy = e1z * e2x - e1x * e2z;
    const cz = e1x * e2y - e1y * e2x;
    area += Math.hypot(cx, cy, cz) * 0.5;
  }
  return Math.max(1e-4, area);
}

function isolateFolderMeshes(meshes, scene = null) {
  const groupSet = new Set(meshes);
  const usedGeos = new Set();
  const usedMats = new Set();

  if (scene && typeof scene.traverse === 'function') {
    scene.traverse((n) => {
      if (groupSet.has(n)) return;
      if (n.geometry) usedGeos.add(n.geometry);
      if (Array.isArray(n.material)) {
        for (const m of n.material) if (m) usedMats.add(m);
      } else if (n.material) {
        usedMats.add(n.material);
      }
    });
  }

  const seenGeos = new Set();
  const seenMats = new Set();
  for (const mesh of meshes) {
    if (!mesh || !mesh.geometry) continue;
    if (usedGeos.has(mesh.geometry) || seenGeos.has(mesh.geometry)) {
      const cloned = mesh.geometry.clone();
      if (typeof mesh.setGeometry === 'function') mesh.setGeometry(cloned);
      else mesh.geometry = cloned;
    }
    seenGeos.add(mesh.geometry);

    let mat = getMeshPrimaryMaterial(mesh);
    if (!mat) continue;
    if (Array.isArray(mesh.material)) {
      mat = typeof mat.clone === 'function' ? mat.clone() : mat;
      mesh.material = mat;
    } else if (usedMats.has(mat) || seenMats.has(mat)) {
      if (typeof mat.clone === 'function') {
        mat = mat.clone();
        mesh.material = mat;
      }
    }
    seenMats.add(mat);
  }
}

export function computeUvBounds(uvAttr, idxAttr) {
  const arr = uvAttr?.array;
  if (!arr || arr.length < 2) {
    return { minU: 0, maxU: 1, minV: 0, maxV: 1, spanU: 1, spanV: 1 };
  }
  let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
  const idx = idxAttr?.array || null;
  const len = idx ? idx.length : ((arr.length / 2) | 0);
  for (let i = 0; i < len; i++) {
    const vi = (idx ? idx[i] : i) * 2;
    const u = arr[vi], v = arr[vi + 1];
    if (!Number.isFinite(u) || !Number.isFinite(v)) continue;
    if (u < minU) minU = u;
    if (u > maxU) maxU = u;
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
  }
  if (!Number.isFinite(minU) || !Number.isFinite(minV)) {
    return { minU: 0, maxU: 1, minV: 0, maxV: 1, spanU: 1, spanV: 1 };
  }
  const spanU = Math.max(1e-4, maxU - minU);
  const spanV = Math.max(1e-4, maxV - minV);
  return { minU, maxU, minV, maxV, spanU, spanV };
}

export function packDisjointMeshRects(items, width, height) {
  // items: [{ index, weight, aspect }]
  const n = items.length;
  if (!n) return [];
  const weights = items.map((it) => it.weight).slice().sort((a, b) => a - b);
  const medianW = weights[weights.length >> 1] || 1;
  const minW = medianW * 0.35;
  const maxW = medianW * 3.0;

  const boxes = items.map((it, idx) => {
    const wClamped = Math.max(minW, Math.min(maxW, it.weight || medianW));
    const asp = Math.max(0.35, Math.min(2.8, it.aspect || 1));
    const bw = wClamped * Math.sqrt(asp);
    const bh = wClamped / Math.sqrt(asp);
    return { cid: idx, width: bw, height: bh };
  });

  const order = boxes.slice().sort((a, b) => b.height - a.height || b.width - a.width);
  let totalArea = 0;
  let maxWItem = 0;
  let maxHItem = 0;
  for (const b of order) {
    totalArea += b.width * b.height;
    if (b.width > maxWItem) maxWItem = b.width;
    if (b.height > maxHItem) maxHItem = b.height;
  }
  const baseSide = Math.max(1e-4, maxWItem, maxHItem, Math.sqrt(totalArea));
  const minDim = Math.max(64, Math.min(width, height));
  const desiredGapFrac = Math.max(0.012, (GUTTER_RADIUS * 2 + 2) / minDim);
  const gap = baseSide * desiredGapFrac;

  const tryShelf = (targetW) => {
    let x = 0, y = 0, shelfH = 0, maxUsedW = 0;
    const placements = new Array(n);
    for (let i = 0; i < order.length; i++) {
      const it = order[i];
      if (x > 0 && x + it.width > targetW) {
        x = 0;
        y += shelfH + gap;
        shelfH = 0;
      }
      placements[it.cid] = { x, y, w: it.width, h: it.height };
      if (x + it.width > maxUsedW) maxUsedW = x + it.width;
      if (it.height > shelfH) shelfH = it.height;
      x += it.width + gap;
    }
    const totalH = y + shelfH;
    const span = Math.max(1e-4, maxUsedW, totalH);
    return { span, usedW: maxUsedW, usedH: totalH, placements };
  };

  const candFactors = [0.9, 1.05, 1.2, 1.4, 1.65, 1.95];
  let best = null;
  for (const f of candFactors) {
    const res = tryShelf(Math.max(maxWItem, baseSide * f));
    if (!best || res.span < best.span) best = res;
  }

  const outerPad = Math.max(0.015, (GUTTER_RADIUS + 2) / minDim);
  const usable = 1 - outerPad * 2;
  const scale = usable / best.span;
  const offX = outerPad + (usable - best.usedW * scale) * 0.5;
  const offY = outerPad + (usable - best.usedH * scale) * 0.5;

  return best.placements.map((p) => {
    const x0 = offX + p.x * scale;
    const y0 = offY + p.y * scale;
    const x1 = x0 + p.w * scale;
    const y1 = y0 + p.h * scale;
    return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
  });
}

function remapGeometryUvIntoRect(geo, rect, srcBounds = null) {
  const uvAttr = geo?.attributes?.uv;
  if (!uvAttr || !uvAttr.array) return false;
  const bounds = srcBounds || computeUvBounds(uvAttr, geo.index);
  const src = uvAttr.array;
  const out = new Float32Array(src.length);
  const rectW = Math.max(1e-5, rect.x1 - rect.x0);
  const rectH = Math.max(1e-5, rect.y1 - rect.y0);
  for (let i = 0; i < src.length; i += 2) {
    const nu = Math.max(0, Math.min(1, (src[i] - bounds.minU) / bounds.spanU));
    const nv = Math.max(0, Math.min(1, (src[i + 1] - bounds.minV) / bounds.spanV));
    out[i] = rect.x0 + nu * rectW;
    out[i + 1] = rect.y0 + nv * rectH;
  }
  geo.setAttribute('uv', out, 2);
  geo._customUnwrappedUvs = true;
  _triCache.delete(geo);
  return true;
}

export function sampleRgbaBilinear(srcData, sw, sh, u, v, wrapS = 'repeat', wrapT = 'repeat') {
  const applyWrap = (val, mode) => {
    if (mode === 'clamp') return Math.max(0, Math.min(0.999999, val));
    if (mode === 'mirror') {
      const m = ((val % 2) + 2) % 2;
      return m <= 1 ? m : 2 - m;
    }
    return wrapUnit(val);
  };
  const wu = applyWrap(u, wrapS);
  const wv = applyWrap(v, wrapT);
  const fx = wu * sw - 0.5;
  const fy = wv * sh - 0.5;
  const x0 = Math.max(0, Math.min(sw - 1, Math.floor(fx)));
  const y0 = Math.max(0, Math.min(sh - 1, Math.floor(fy)));
  const x1 = Math.max(0, Math.min(sw - 1, x0 + 1));
  const y1 = Math.max(0, Math.min(sh - 1, y0 + 1));
  const tx = Math.max(0, Math.min(1, fx - x0));
  const ty = Math.max(0, Math.min(1, fy - y0));
  const wx0 = 1 - tx, wy0 = 1 - ty;

  const i00 = (y0 * sw + x0) * 4;
  const i10 = (y0 * sw + x1) * 4;
  const i01 = (y1 * sw + x0) * 4;
  const i11 = (y1 * sw + x1) * 4;

  const w00 = wx0 * wy0;
  const w10 = tx * wy0;
  const w01 = wx0 * ty;
  const w11 = tx * ty;

  return [
    Math.round(srcData[i00] * w00 + srcData[i10] * w10 + srcData[i01] * w01 + srcData[i11] * w11),
    Math.round(srcData[i00 + 1] * w00 + srcData[i10 + 1] * w10 + srcData[i01 + 1] * w01 + srcData[i11 + 1] * w11),
    Math.round(srcData[i00 + 2] * w00 + srcData[i10 + 2] * w10 + srcData[i01 + 2] * w01 + srcData[i11 + 2] * w11),
    Math.round(srcData[i00 + 3] * w00 + srcData[i10 + 3] * w10 + srcData[i01 + 3] * w01 + srcData[i11 + 3] * w11),
  ];
}

function bakeMeshSnapshotIntoAtlas(data, baseData, W, H, mesh, snap, rect, backgroundMode, defaultBaseRgb, preserveExisting) {
  const td = getPaintTriData(mesh, W, H, true);
  if (!td || !td.pixelTriOwner) return false;
  const owner = td.pixelTriOwner;
  const gutter = td.gutterSource;
  const idx = td.idx;
  const preUv = snap.preUv;
  const oldBytes = snap.oldTexBytes;
  const matRgb = snap.oldMatColor;
  const hasTex = Boolean(preserveExisting && oldBytes && preUv && oldBytes.data && oldBytes.width > 0 && oldBytes.height > 0);
  const isCustomColor = preserveExisting && (matRgb[0] < 252 || matRgb[1] < 252 || matRgb[2] < 252);

  const px0 = Math.max(0, Math.floor(rect.x0 * W) - GUTTER_RADIUS - 2);
  const px1 = Math.min(W - 1, Math.ceil(rect.x1 * W) + GUTTER_RADIUS + 2);
  const py0 = Math.max(0, Math.floor(rect.y0 * H) - GUTTER_RADIUS - 2);
  const py1 = Math.min(H - 1, Math.ceil(rect.y1 * H) + GUTTER_RADIUS + 2);

  const writePixel = (dstOff, r, g, b, a) => {
    data[dstOff] = r;
    data[dstOff + 1] = g;
    data[dstOff + 2] = b;
    data[dstOff + 3] = a;
    if (baseData) {
      baseData[dstOff] = r;
      baseData[dstOff + 1] = g;
      baseData[dstOff + 2] = b;
      baseData[dstOff + 3] = a;
    }
  };

  if (hasTex) {
    const sw = oldBytes.width;
    const sh = oldBytes.height;
    const sData = oldBytes.data;
    const m = snap.oldTexMatrix;
    const mr = matRgb[0] / 255;
    const mg = matRgb[1] / 255;
    const mb = matRgb[2] / 255;
    const triData = td.triUvData;

    for (let py = py0; py <= py1; py++) {
      const pv = (py + 0.5) / H;
      const row = py * W;
      for (let px = px0; px <= px1; px++) {
        const pIdx = row + px;
        const t = owner[pIdx];
        if (t < 0) continue;
        const t3 = t * 3;
        const ia = idx ? idx[t3] : t3;
        const ib = idx ? idx[t3 + 1] : t3 + 1;
        const ic = idx ? idx[t3 + 2] : t3 + 2;

        let uOld, vOld;
        if (triData && td.triUvValid?.[t]) {
          const uo = t * 11;
          const pu = (px + 0.5) / W;
          const du = pu - triData[uo];
          const dv = pv - triData[uo + 1];
          const w1 = Math.max(0, Math.min(1, (du * triData[uo + 5] - triData[uo + 4] * dv) * triData[uo + 6]));
          const w2 = Math.max(0, Math.min(1, (triData[uo + 2] * dv - du * triData[uo + 3]) * triData[uo + 6]));
          const w0 = Math.max(0, 1 - w1 - w2);
          const ws = w0 + w1 + w2 || 1;
          const bw0 = w0 / ws, bw1 = w1 / ws, bw2 = w2 / ws;
          uOld = preUv[ia * 2] * bw0 + preUv[ib * 2] * bw1 + preUv[ic * 2] * bw2;
          vOld = preUv[ia * 2 + 1] * bw0 + preUv[ib * 2 + 1] * bw1 + preUv[ic * 2 + 1] * bw2;
        } else {
          uOld = preUv[ia * 2];
          vOld = preUv[ia * 2 + 1];
        }
        if (m) {
          const uu = m[0] * uOld + m[3] * vOld + m[6];
          const vv = m[1] * uOld + m[4] * vOld + m[7];
          uOld = uu;
          vOld = vv;
        }
        const rgba = sampleRgbaBilinear(sData, sw, sh, uOld, vOld, snap.oldWrapS, snap.oldWrapT);
        const po = pIdx * 4;
        writePixel(
          po,
          Math.min(255, Math.round(rgba[0] * mr)),
          Math.min(255, Math.round(rgba[1] * mg)),
          Math.min(255, Math.round(rgba[2] * mb)),
          rgba[3]
        );
      }
    }
    if (gutter) {
      for (let py = py0; py <= py1; py++) {
        const row = py * W;
        for (let px = px0; px <= px1; px++) {
          const pIdx = row + px;
          const srcIdx = gutter[pIdx];
          if (owner[pIdx] !== -1 || srcIdx < 0) continue;
          const so = srcIdx * 4;
          writePixel(pIdx * 4, data[so], data[so + 1], data[so + 2], data[so + 3]);
        }
      }
    }
    return true;
  }

  let fillR, fillG, fillB, fillA;
  if (isCustomColor) {
    fillR = matRgb[0]; fillG = matRgb[1]; fillB = matRgb[2]; fillA = 255;
  } else if (backgroundMode === 'transparent') {
    fillR = 0; fillG = 0; fillB = 0; fillA = 0;
  } else {
    fillR = defaultBaseRgb[0]; fillG = defaultBaseRgb[1]; fillB = defaultBaseRgb[2]; fillA = 255;
  }

  for (let py = py0; py <= py1; py++) {
    const row = py * W;
    for (let px = px0; px <= px1; px++) {
      const pIdx = row + px;
      if (owner[pIdx] === -1 && (!gutter || gutter[pIdx] < 0)) continue;
      writePixel(pIdx * 4, fillR, fillG, fillB, fillA);
    }
  }
  return fillA < 255;
}

/**
 * Empaqueta múltiples mallas (por ejemplo todas las piezas de una carpeta/modelo de Prisma 3D)
 * en una única textura compartida, recalculando y separando sus UVs sin solapamientos
 * y conservando texturas o colores existentes cuando se solicita.
 */
export function packSharedFolderUvAtlas(meshes, opts = {}) {
  const targets = [];
  const seen = new Set();
  for (const m of (Array.isArray(meshes) ? meshes : [])) {
    if (!m || !m.isMesh || !m.geometry?.attributes?.position || seen.has(m)) continue;
    if (!getMeshPrimaryMaterial(m)) continue;
    seen.add(m);
    targets.push(m);
  }
  if (!targets.length) return null;

  const fallbackRes = clampDim(opts.resolution, 1024);
  const W = clampDim(opts.width, fallbackRes);
  const H = clampDim(opts.height, fallbackRes);
  const backgroundMode = opts.backgroundMode === 'transparent'
    ? 'transparent'
    : (opts.backgroundMode === 'uv-only' ? 'uv-only' : 'solid');
  const preserveExisting = opts.preserveExisting !== false;

  isolateFolderMeshes(targets, opts.scene || null);

  let defaultBaseRgb = parseHexColor(opts.baseColor || '#ffffff');
  if (!opts.baseColor) {
    const firstMat = getMeshPrimaryMaterial(targets[0]);
    if (firstMat?.color) {
      defaultBaseRgb = [
        Math.max(0, Math.min(255, Math.round(firstMat.color.r * 255))),
        Math.max(0, Math.min(255, Math.round(firstMat.color.g * 255))),
        Math.max(0, Math.min(255, Math.round(firstMat.color.b * 255))),
      ];
    }
  }
  const baseColorHex = rgbToHex(defaultBaseRgb[0], defaultBaseRgb[1], defaultBaseRgb[2]);

  const snapshots = [];
  const packItems = [];
  let hadAnyExternal = false;

  for (let i = 0; i < targets.length; i++) {
    const mesh = targets[i];
    const geo = mesh.geometry;
    const mat = getMeshPrimaryMaterial(mesh);
    const oldMap = mat?.map || null;
    const oldTexCoord = oldMap?.texCoord === 1 ? 1 : 0;
    const oldTexBytes = preserveExisting && oldMap ? readTextureRgbaBytes(oldMap) : null;
    if (oldTexBytes) hadAnyExternal = true;
    const oldTexMatrix = (oldTexBytes && oldMap && hasNonIdentityUvTransform(oldMap))
      ? oldMap.getUvMatrix()
      : null;
    const oldMatColor = mat?.color
      ? [
          Math.max(0, Math.min(255, Math.round(mat.color.r * 255))),
          Math.max(0, Math.min(255, Math.round(mat.color.g * 255))),
          Math.max(0, Math.min(255, Math.round(mat.color.b * 255))),
        ]
      : [255, 255, 255];

    const area = computeMeshWorldSurfaceArea(mesh);
    const needsUnwrap = hasOverlappingOrMissingUVs(geo, oldTexCoord);
    let preUv = null;

    if (oldTexBytes) {
      const srcUvAttr = (oldTexCoord === 1 && geo.attributes.uv1) ? geo.attributes.uv1 : geo.attributes.uv;
      if (needsUnwrap && srcUvAttr?.array) {
        if (oldTexCoord === 1 && geo.attributes.uv1) {
          unwrapSmartAtlas(geo);
          preUv = geo.attributes.uv1?.array ? new Float32Array(geo.attributes.uv1.array) : null;
        } else {
          const origUv1 = geo.attributes.uv1 || null;
          geo.setAttribute('uv1', new Float32Array(srcUvAttr.array), 2);
          unwrapSmartAtlas(geo);
          preUv = geo.attributes.uv1?.array ? new Float32Array(geo.attributes.uv1.array) : null;
          if (origUv1) geo.attributes.uv1 = origUv1;
          else delete geo.attributes.uv1;
        }
      } else {
        if (needsUnwrap) unwrapSmartAtlas(geo);
        const curUvAttr = (oldTexCoord === 1 && geo.attributes.uv1) ? geo.attributes.uv1 : geo.attributes.uv;
        preUv = curUvAttr?.array ? new Float32Array(curUvAttr.array) : null;
        if (oldTexCoord === 1 && preUv && !needsUnwrap) {
          geo.setAttribute('uv', new Float32Array(preUv), 2);
        }
      }
    } else if (needsUnwrap) {
      unwrapSmartAtlas(geo);
    }

    const uvBounds = computeUvBounds(geo.attributes.uv, geo.index);
    const aspect = uvBounds.spanU / uvBounds.spanV;
    packItems.push({ index: i, weight: Math.sqrt(area), aspect });
    snapshots.push({
      uvBounds,
      preUv,
      oldTexBytes,
      oldTexMatrix,
      oldWrapS: oldMap?.wrapS || 'repeat',
      oldWrapT: oldMap?.wrapT || 'repeat',
      oldMatColor,
    });
  }

  const rects = packDisjointMeshRects(packItems, W, H);
  const totalPx = W * H;
  const data = new Uint8Array(totalPx * 4);
  const basePixels = new Uint8Array(totalPx * 4);

  if (backgroundMode === 'solid') {
    for (let i = 0; i < totalPx; i++) {
      const o = i * 4;
      data[o] = defaultBaseRgb[0]; data[o + 1] = defaultBaseRgb[1]; data[o + 2] = defaultBaseRgb[2]; data[o + 3] = 255;
      basePixels[o] = defaultBaseRgb[0]; basePixels[o + 1] = defaultBaseRgb[1]; basePixels[o + 2] = defaultBaseRgb[2]; basePixels[o + 3] = 255;
    }
  }

  let hasTransparentPixels = backgroundMode !== 'solid';
  for (let i = 0; i < targets.length; i++) {
    const mesh = targets[i];
    remapGeometryUvIntoRect(mesh.geometry, rects[i], snapshots[i].uvBounds);
    const meshTrans = bakeMeshSnapshotIntoAtlas(
      data,
      basePixels,
      W,
      H,
      mesh,
      snapshots[i],
      rects[i],
      backgroundMode,
      defaultBaseRgb,
      preserveExisting
    );
    if (meshTrans) hasTransparentPixels = true;
  }

  const atlasMeta = {
    version: 1,
    folderName: opts.folderName || '',
    meshUuids: targets.map((m) => m.uuid),
    rects: targets.map((m, idx) => ({
      uuid: m.uuid,
      name: m.name || '',
      x0: rects[idx].x0,
      y0: rects[idx].y0,
      x1: rects[idx].x1,
      y1: rects[idx].y1,
    })),
  };

  const sharedTex = new Texture(null, {
    mipmaps: [{ data, width: W, height: H }],
    width: W,
    height: H,
    wrapS: 'clamp',
    wrapT: 'clamp',
    minFilter: 'linear-mipmap',
    magFilter: 'linear',
    flipY: false,
    colorSpace: 'srgb',
    userData: {
      isPaintTexture: true,
      customName: opts.name || (opts.folderName ? `Atlas · ${opts.folderName}` : 'Atlas compartido'),
      paintGroupId: opts.groupId || 'default',
      backgroundMode,
      baseColorHex,
      basePixels,
      hadExternalMap: hadAnyExternal,
      sharedFolderAtlas: atlasMeta,
    },
  });
  sharedTex.needsUpdate = true;

  for (const mesh of targets) {
    const mat = getMeshPrimaryMaterial(mesh);
    if (!mat) continue;
    mat.map = sharedTex;
    if (mat.color && typeof mat.color.setHex === 'function') mat.color.setHex(0xffffff);
    if (hasTransparentPixels) {
      mat.transparent = true;
    } else if (!(typeof mat.opacity === 'number' && mat.opacity < 1)) {
      mat.transparent = false;
    }
    mat.needsUpdate = true;
    if (typeof mat.invalidate === 'function') mat.invalidate();
  }

  return sharedTex;
}

/**
 * Integra piezas nuevas agregadas dentro de una carpeta/modelo a una textura compartida existente,
 * reempacando los rectángulos UV sin solapamientos y conservando los trazos previos.
 */
export function syncNewMeshesIntoSharedAtlas(sharedTex, allFolderMeshes, opts = {}) {
  if (!sharedTex || !sharedTex.mipmaps?.[0]?.data) return null;
  const targets = [];
  const seen = new Set();
  for (const m of (Array.isArray(allFolderMeshes) ? allFolderMeshes : [])) {
    if (!m || !m.isMesh || !m.geometry?.attributes?.position || seen.has(m)) continue;
    if (!getMeshPrimaryMaterial(m)) continue;
    seen.add(m);
    targets.push(m);
  }
  if (!targets.length) return sharedTex;

  const existingMeshes = [];
  const addedMeshes = [];
  for (const m of targets) {
    const mat = getMeshPrimaryMaterial(m);
    if (mat?.map === sharedTex) existingMeshes.push(m);
    else addedMeshes.push(m);
  }
  if (!addedMeshes.length) return sharedTex;

  const oldMip = sharedTex.mipmaps[0];
  const oldW = oldMip.width;
  const oldH = oldMip.height;
  const oldData = new Uint8Array(oldMip.data);
  const oldBase = sharedTex.userData?.basePixels && sharedTex.userData.basePixels.length === oldData.length
    ? new Uint8Array(sharedTex.userData.basePixels)
    : new Uint8Array(oldData);

  const W = clampDim(opts.width, oldW);
  const H = clampDim(opts.height, oldH);
  const backgroundMode = sharedTex.userData?.backgroundMode === 'transparent'
    ? 'transparent'
    : (sharedTex.userData?.backgroundMode === 'uv-only' ? 'uv-only' : 'solid');
  const defaultBaseRgb = parseHexColor(sharedTex.userData?.baseColorHex || '#ffffff');
  const preserveExisting = opts.preserveExisting !== false;

  isolateFolderMeshes(targets, opts.scene || null);

  const ordered = [];
  const existingSet = new Set(existingMeshes);
  const packItems = [];
  const metaList = [];

  for (let i = 0; i < targets.length; i++) {
    const mesh = targets[i];
    const geo = mesh.geometry;
    const mat = getMeshPrimaryMaterial(mesh);
    const area = computeMeshWorldSurfaceArea(mesh);
    const isExisting = existingSet.has(mesh);

    if (isExisting) {
      const oldBounds = computeUvBounds(geo.attributes.uv, geo.index);
      const oldUvCopy = geo.attributes.uv?.array ? new Float32Array(geo.attributes.uv.array) : null;
      const aspect = oldBounds.spanU / oldBounds.spanV;
      packItems.push({ index: i, weight: Math.sqrt(area), aspect });
      metaList.push({ isExisting: true, oldBounds, oldUvCopy });
    } else {
      const oldMap = mat?.map || null;
      const oldTexCoord = oldMap?.texCoord === 1 ? 1 : 0;
      const oldTexBytes = preserveExisting && oldMap ? readTextureRgbaBytes(oldMap) : null;
      const oldTexMatrix = (oldTexBytes && oldMap && hasNonIdentityUvTransform(oldMap))
        ? oldMap.getUvMatrix()
        : null;
      const oldMatColor = mat?.color
        ? [
            Math.max(0, Math.min(255, Math.round(mat.color.r * 255))),
            Math.max(0, Math.min(255, Math.round(mat.color.g * 255))),
            Math.max(0, Math.min(255, Math.round(mat.color.b * 255))),
          ]
        : [255, 255, 255];

      const needsUnwrap = hasOverlappingOrMissingUVs(geo, oldTexCoord);
      let preUv = null;
      if (oldTexBytes) {
        const srcUvAttr = (oldTexCoord === 1 && geo.attributes.uv1) ? geo.attributes.uv1 : geo.attributes.uv;
        if (needsUnwrap && srcUvAttr?.array) {
          if (oldTexCoord === 1 && geo.attributes.uv1) {
            unwrapSmartAtlas(geo);
            preUv = geo.attributes.uv1?.array ? new Float32Array(geo.attributes.uv1.array) : null;
          } else {
            const origUv1 = geo.attributes.uv1 || null;
            geo.setAttribute('uv1', new Float32Array(srcUvAttr.array), 2);
            unwrapSmartAtlas(geo);
            preUv = geo.attributes.uv1?.array ? new Float32Array(geo.attributes.uv1.array) : null;
            if (origUv1) geo.attributes.uv1 = origUv1;
            else delete geo.attributes.uv1;
          }
        } else {
          if (needsUnwrap) unwrapSmartAtlas(geo);
          const curUvAttr = (oldTexCoord === 1 && geo.attributes.uv1) ? geo.attributes.uv1 : geo.attributes.uv;
          preUv = curUvAttr?.array ? new Float32Array(curUvAttr.array) : null;
          if (oldTexCoord === 1 && preUv && !needsUnwrap) {
            geo.setAttribute('uv', new Float32Array(preUv), 2);
          }
        }
      } else if (needsUnwrap) {
        unwrapSmartAtlas(geo);
      }

      const uvBounds = computeUvBounds(geo.attributes.uv, geo.index);
      const aspect = uvBounds.spanU / uvBounds.spanV;
      packItems.push({ index: i, weight: Math.sqrt(area), aspect });
      metaList.push({
        isExisting: false,
        uvBounds,
        preUv,
        oldTexBytes,
        oldTexMatrix,
        oldWrapS: oldMap?.wrapS || 'repeat',
        oldWrapT: oldMap?.wrapT || 'repeat',
        oldMatColor,
      });
    }
    ordered.push(mesh);
  }

  const newRects = packDisjointMeshRects(packItems, W, H);
  const totalPx = W * H;
  const newData = new Uint8Array(totalPx * 4);
  const newBase = new Uint8Array(totalPx * 4);

  if (backgroundMode === 'solid') {
    for (let i = 0; i < totalPx; i++) {
      const o = i * 4;
      newData[o] = defaultBaseRgb[0]; newData[o + 1] = defaultBaseRgb[1]; newData[o + 2] = defaultBaseRgb[2]; newData[o + 3] = 255;
      newBase[o] = defaultBaseRgb[0]; newBase[o + 1] = defaultBaseRgb[1]; newBase[o + 2] = defaultBaseRgb[2]; newBase[o + 3] = 255;
    }
  }

  for (let i = 0; i < ordered.length; i++) {
    const mesh = ordered[i];
    const meta = metaList[i];
    const rect = newRects[i];
    if (meta.isExisting) {
      remapGeometryUvIntoRect(mesh.geometry, rect, meta.oldBounds);
      const td = getPaintTriData(mesh, W, H, true);
      if (td && td.pixelTriOwner && meta.oldUvCopy) {
        const owner = td.pixelTriOwner;
        const gutter = td.gutterSource;
        const idx = td.idx;
        const triData = td.triUvData;
        const px0 = Math.max(0, Math.floor(rect.x0 * W) - GUTTER_RADIUS - 2);
        const px1 = Math.min(W - 1, Math.ceil(rect.x1 * W) + GUTTER_RADIUS + 2);
        const py0 = Math.max(0, Math.floor(rect.y0 * H) - GUTTER_RADIUS - 2);
        const py1 = Math.min(H - 1, Math.ceil(rect.y1 * H) + GUTTER_RADIUS + 2);
        for (let py = py0; py <= py1; py++) {
          const pv = (py + 0.5) / H;
          const row = py * W;
          for (let px = px0; px <= px1; px++) {
            const pIdx = row + px;
            const t = owner[pIdx];
            if (t < 0) continue;
            const t3 = t * 3;
            const ia = idx ? idx[t3] : t3;
            const ib = idx ? idx[t3 + 1] : t3 + 1;
            const ic = idx ? idx[t3 + 2] : t3 + 2;
            let uOld, vOld;
            if (triData && td.triUvValid?.[t]) {
              const uo = t * 11;
              const pu = (px + 0.5) / W;
              const du = pu - triData[uo];
              const dv = pv - triData[uo + 1];
              const w1 = Math.max(0, Math.min(1, (du * triData[uo + 5] - triData[uo + 4] * dv) * triData[uo + 6]));
              const w2 = Math.max(0, Math.min(1, (triData[uo + 2] * dv - du * triData[uo + 3]) * triData[uo + 6]));
              const w0 = Math.max(0, 1 - w1 - w2);
              const ws = w0 + w1 + w2 || 1;
              const bw0 = w0 / ws, bw1 = w1 / ws, bw2 = w2 / ws;
              uOld = meta.oldUvCopy[ia * 2] * bw0 + meta.oldUvCopy[ib * 2] * bw1 + meta.oldUvCopy[ic * 2] * bw2;
              vOld = meta.oldUvCopy[ia * 2 + 1] * bw0 + meta.oldUvCopy[ib * 2 + 1] * bw1 + meta.oldUvCopy[ic * 2 + 1] * bw2;
            } else {
              uOld = meta.oldUvCopy[ia * 2];
              vOld = meta.oldUvCopy[ia * 2 + 1];
            }
            const cCur = sampleRgbaBilinear(oldData, oldW, oldH, uOld, vOld, 'clamp', 'clamp');
            const cBase = sampleRgbaBilinear(oldBase, oldW, oldH, uOld, vOld, 'clamp', 'clamp');
            const po = pIdx * 4;
            newData[po] = cCur[0]; newData[po + 1] = cCur[1]; newData[po + 2] = cCur[2]; newData[po + 3] = cCur[3];
            newBase[po] = cBase[0]; newBase[po + 1] = cBase[1]; newBase[po + 2] = cBase[2]; newBase[po + 3] = cBase[3];
          }
        }
        if (gutter) {
          for (let py = py0; py <= py1; py++) {
            const row = py * W;
            for (let px = px0; px <= px1; px++) {
              const pIdx = row + px;
              const srcIdx = gutter[pIdx];
              if (owner[pIdx] !== -1 || srcIdx < 0) continue;
              const po = pIdx * 4;
              const so = srcIdx * 4;
              newData[po] = newData[so]; newData[po + 1] = newData[so + 1]; newData[po + 2] = newData[so + 2]; newData[po + 3] = newData[so + 3];
              newBase[po] = newBase[so]; newBase[po + 1] = newBase[so + 1]; newBase[po + 2] = newBase[so + 2]; newBase[po + 3] = newBase[so + 3];
            }
          }
        }
      }
    } else {
      remapGeometryUvIntoRect(mesh.geometry, rect, meta.uvBounds);
      bakeMeshSnapshotIntoAtlas(newData, newBase, W, H, mesh, meta, rect, backgroundMode, defaultBaseRgb, preserveExisting);
      const mat = getMeshPrimaryMaterial(mesh);
      if (mat) {
        mat.map = sharedTex;
        if (mat.color && typeof mat.color.setHex === 'function') mat.color.setHex(0xffffff);
        if (backgroundMode !== 'solid') mat.transparent = true;
        mat.needsUpdate = true;
        if (typeof mat.invalidate === 'function') mat.invalidate();
      }
    }
  }

  sharedTex.mipmaps = [{ data: newData, width: W, height: H }];
  sharedTex.width = W;
  sharedTex.height = H;
  sharedTex.userData = {
    ...(sharedTex.userData || {}),
    isPaintTexture: true,
    basePixels: newBase,
    sharedFolderAtlas: {
      ...(sharedTex.userData?.sharedFolderAtlas || { version: 1 }),
      meshUuids: ordered.map((m) => m.uuid),
      rects: ordered.map((m, idx) => ({
        uuid: m.uuid,
        name: m.name || '',
        x0: newRects[idx].x0,
        y0: newRects[idx].y0,
        x1: newRects[idx].x1,
        y1: newRects[idx].y1,
      })),
    },
  };
  sharedTex.needsUpdate = true;
  return sharedTex;
}
