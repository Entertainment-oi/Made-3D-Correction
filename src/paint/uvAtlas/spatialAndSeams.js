import { Mat4 } from '../../math/Mat4.js';
import { _triCache, GUTTER_RADIUS, getMeshPrimaryMaterial, getMeshUvAttribute, hasNonIdentityUvTransform, getUvSourceSignature } from './constants.js';
import { edgeKeyPair } from './topology.js';

const _invMat = new Mat4();

export function ensurePixelTriOwner(entry, texW, texH) {
  if (!entry || !entry.uvArr || texW <= 0 || texH <= 0) return null;
  if (entry.pixelTriOwner && entry.ownerW === texW && entry.ownerH === texH) {
    return entry.pixelTriOwner;
  }
  const { tris, idx, uvArr } = entry;
  const totalPx = texW * texH;
  const pixelTriOwner = new Int32Array(totalPx).fill(-1);

  for (let t = 0; t < tris; t++) {
    const t3 = t * 3;
    const ia = (idx ? idx[t3] : t3) * 2;
    const ib = (idx ? idx[t3 + 1] : t3 + 1) * 2;
    const ic = (idx ? idx[t3 + 2] : t3 + 2) * 2;
    const ua = uvArr[ia], va = uvArr[ia + 1];
    const ub = uvArr[ib], vb = uvArr[ib + 1];
    const uc = uvArr[ic], vc = uvArr[ic + 1];
    const u0x = ub - ua, u0y = vb - va;
    const u1x = uc - ua, u1y = vc - va;
    const det = u0x * u1y - u1x * u0y;
    if (Math.abs(det) < 1e-10) continue;
    const invDet = 1 / det;

    const minU = Math.min(ua, ub, uc);
    const maxU = Math.max(ua, ub, uc);
    const minV = Math.min(va, vb, vc);
    const maxV = Math.max(va, vb, vc);

    const triUvSpanPx = Math.max(1, Math.max((maxU - minU) * texW, (maxV - minV) * texH));
    const ownerPad = -Math.min(0.035, 0.75 / triUvSpanPx);

    let tx0 = Math.floor(minU);
    let tx1 = Math.floor(maxU);
    let ty0 = Math.floor(minV);
    let ty1 = Math.floor(maxV);
    if (tx1 - tx0 > 6 || ty1 - ty0 > 6) {
      const cuTile = Math.floor((ua + ub + uc) / 3);
      const cvTile = Math.floor((va + vb + vc) / 3);
      tx0 = cuTile; tx1 = cuTile;
      ty0 = cvTile; ty1 = cvTile;
    }

    let hitAny = false;
    for (let ty = ty0; ty <= ty1; ty++) {
      const vaS = va - ty;
      const y0 = Math.max(0, Math.floor((minV - ty) * texH) - 1);
      const y1 = Math.min(texH - 1, Math.ceil((maxV - ty) * texH) + 1);
      if (y0 > y1) continue;
      for (let tx = tx0; tx <= tx1; tx++) {
        const uaS = ua - tx;
        const x0 = Math.max(0, Math.floor((minU - tx) * texW) - 1);
        const x1 = Math.min(texW - 1, Math.ceil((maxU - tx) * texW) + 1);
        if (x0 > x1) continue;
        for (let py = y0; py <= y1; py++) {
          const pv = (py + 0.5) / texH;
          const rowOff = py * texW;
          const dy = pv - vaS;
          for (let px = x0; px <= x1; px++) {
            const pu = (px + 0.5) / texW;
            const dx = pu - uaS;
            const w1 = (dx * u1y - u1x * dy) * invDet;
            const w2 = (u0x * dy - dx * u0y) * invDet;
            const w0 = 1 - w1 - w2;
            if (w0 >= 0 && w1 >= 0 && w2 >= 0) {
              pixelTriOwner[rowOff + px] = t;
              hitAny = true;
            } else if (w0 >= ownerPad && w1 >= ownerPad && w2 >= ownerPad) {
              if (pixelTriOwner[rowOff + px] === -1) {
                pixelTriOwner[rowOff + px] = t;
              }
              hitAny = true;
            }
          }
        }
      }
    }
    if (!hitAny) {
      const cu = wrapUnit((ua + ub + uc) / 3);
      const cv = wrapUnit((va + vb + vc) / 3);
      const cx = Math.max(0, Math.min(texW - 1, Math.floor(cu * texW)));
      const cy = Math.max(0, Math.min(texH - 1, Math.floor(cv * texH)));
      const ci = cy * texW + cx;
      if (pixelTriOwner[ci] === -1) pixelTriOwner[ci] = t;
    }
  }

  // Precalcular mapa de dilatación de márgenes (gutter) de hasta GUTTER_RADIUS px para evitar sangrado de mipmaps en costuras
  const gutterSource = new Int32Array(totalPx).fill(-1);
  const gutterDist = new Uint8Array(totalPx);
  const queue = [];

  for (let py = 0; py < texH; py++) {
    const rowOff = py * texW;
    for (let px = 0; px < texW; px++) {
      const idxP = rowOff + px;
      if (pixelTriOwner[idxP] !== -1) continue;
      let bestNb = -1;
      for (let oy = -1; oy <= 1 && bestNb === -1; oy++) {
        const ny = py + oy;
        if (ny < 0 || ny >= texH) continue;
        const nRow = ny * texW;
        for (let ox = -1; ox <= 1; ox++) {
          if (ox === 0 && oy === 0) continue;
          const nx = px + ox;
          if (nx < 0 || nx >= texW) continue;
          const nIdx = nRow + nx;
          if (pixelTriOwner[nIdx] !== -1) {
            bestNb = nIdx;
            break;
          }
        }
      }
      if (bestNb !== -1) {
        gutterSource[idxP] = bestNb;
        gutterDist[idxP] = 1;
        queue.push(idxP);
      }
    }
  }

  let qHead = 0;
  while (qHead < queue.length) {
    const cur = queue[qHead++];
    const dist = gutterDist[cur];
    if (dist >= GUTTER_RADIUS) continue;
    const src = gutterSource[cur];
    const cx = cur % texW;
    const cy = (cur - cx) / texW;
    const nextDist = dist + 1;
    for (let oy = -1; oy <= 1; oy++) {
      const ny = cy + oy;
      if (ny < 0 || ny >= texH) continue;
      const nRow = ny * texW;
      for (let ox = -1; ox <= 1; ox++) {
        if (ox === 0 && oy === 0) continue;
        const nx = cx + ox;
        if (nx < 0 || nx >= texW) continue;
        const nb = nRow + nx;
        if (pixelTriOwner[nb] === -1 && gutterSource[nb] === -1) {
          gutterSource[nb] = src;
          gutterDist[nb] = nextDist;
          queue.push(nb);
        }
      }
    }
  }

  entry.pixelTriOwner = pixelTriOwner;
  entry.gutterSource = gutterSource;
  entry.ownerW = texW;
  entry.ownerH = texH;
  entry.seamLinks = null;
  entry.seamW = 0;
  entry.seamH = 0;
  return pixelTriOwner;
}

/**
 * Construye enlaces bidireccionales entre texels enfrentados a través de costuras UV en aristas 3D compartidas
 * para permitir que el bote de pintura cruce costuras sin detenerse.
 */
export function ensurePaintSeamLinks(entry, texW, texH) {
  if (!entry || !entry.uvArr || !entry.posArr || texW <= 0 || texH <= 0) return null;
  ensurePixelTriOwner(entry, texW, texH);
  if (entry.seamLinks && entry.seamW === texW && entry.seamH === texH) {
    return entry.seamLinks;
  }

  const { tris, idx, posArr, uvArr, pixelTriOwner } = entry;
  const posCount = (posArr.length / 3) | 0;
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < posCount; i++) {
    const o = i * 3;
    const x = posArr[o], y = posArr[o + 1], z = posArr[o + 2];
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }
  const diag = Math.hypot(maxX - minX, maxY - minY, maxZ - minZ) || 1;
  const eps = Math.max(1e-6, diag * 1e-5);
  const invEps = 1 / eps;

  const wMap = new Map();
  const weldOf = new Int32Array(posCount);
  let nextW = 0;
  for (let i = 0; i < posCount; i++) {
    const o = i * 3;
    const key = `${Math.round(posArr[o] * invEps)},${Math.round(posArr[o + 1] * invEps)},${Math.round(posArr[o + 2] * invEps)}`;
    let w = wMap.get(key);
    if (w === undefined) {
      w = nextW++;
      wMap.set(key, w);
    }
    weldOf[i] = w;
  }

  const edgeOcc = new Map();
  for (let t = 0; t < tris; t++) {
    const t3 = t * 3;
    const orig = [
      idx ? idx[t3] : t3,
      idx ? idx[t3 + 1] : t3 + 1,
      idx ? idx[t3 + 2] : t3 + 2,
    ];
    const wv = [weldOf[orig[0]], weldOf[orig[1]], weldOf[orig[2]]];
    for (let k = 0; k < 3; k++) {
      const a = wv[k], b = wv[(k + 1) % 3];
      if (a === b) continue;
      const ek = edgeKeyPair(a, b);
      let list = edgeOcc.get(ek);
      if (!list) {
        list = [];
        edgeOcc.set(ek, list);
      }
      list.push({
        t,
        wa: a,
        wb: b,
        ia: orig[k],
        ib: orig[(k + 1) % 3],
        ic: orig[(k + 2) % 3],
      });
    }
  }

  const seamLinks = new Map();
  const addLink = (a, b) => {
    if (a < 0 || b < 0 || a === b) return;
    let arrA = seamLinks.get(a);
    if (!arrA) { arrA = [b]; seamLinks.set(a, arrA); }
    else if (!arrA.includes(b)) arrA.push(b);
    let arrB = seamLinks.get(b);
    if (!arrB) { arrB = [a]; seamLinks.set(b, arrB); }
    else if (!arrB.includes(a)) arrB.push(a);
  };

  const sampleTriPixel = (rec, sParam) => {
    const uA = uvArr[rec.ia * 2], vA = uvArr[rec.ia * 2 + 1];
    const uB = uvArr[rec.ib * 2], vB = uvArr[rec.ib * 2 + 1];
    const uC = uvArr[rec.ic * 2], vC = uvArr[rec.ic * 2 + 1];
    const eu = uA + (uB - uA) * sParam;
    const ev = vA + (vB - vA) * sParam;
    const inU = uC - eu, inV = vC - ev;
    const inLen = Math.hypot(inU * texW, inV * texH) || 1;
    const nudge = Math.min(0.35, 0.85 / inLen);
    const pu = eu + inU * nudge;
    const pv = ev + inV * nudge;
    const px = Math.max(0, Math.min(texW - 1, Math.floor(pu * texW)));
    const py = Math.max(0, Math.min(texH - 1, Math.floor(pv * texH)));
    const pIdx = py * texW + px;
    if (pixelTriOwner[pIdx] !== -1) return pIdx;
    // Respaldo al centroide del triángulo si el nudging cae fuera por borde muy fino
    const cx = Math.max(0, Math.min(texW - 1, Math.floor(((uA + uB + uC) / 3) * texW)));
    const cy = Math.max(0, Math.min(texH - 1, Math.floor(((vA + vB + vC) / 3) * texH)));
    const cIdx = cy * texW + cx;
    return pixelTriOwner[cIdx] !== -1 ? cIdx : -1;
  };

  for (const list of edgeOcc.values()) {
    if (list.length !== 2) continue;
    const A = list[0];
    const B = list[1];
    const aStartU = uvArr[A.ia * 2], aStartV = uvArr[A.ia * 2 + 1];
    const aEndU = uvArr[A.ib * 2], aEndV = uvArr[A.ib * 2 + 1];
    const sameDir = A.wa === B.wa;
    const bMatchStartU = uvArr[(sameDir ? B.ia : B.ib) * 2];
    const bMatchStartV = uvArr[(sameDir ? B.ia : B.ib) * 2 + 1];
    const bMatchEndU = uvArr[(sameDir ? B.ib : B.ia) * 2];
    const bMatchEndV = uvArr[(sameDir ? B.ib : B.ia) * 2 + 1];

    if (
      Math.abs(aStartU - bMatchStartU) < 1e-4 &&
      Math.abs(aStartV - bMatchStartV) < 1e-4 &&
      Math.abs(aEndU - bMatchEndU) < 1e-4 &&
      Math.abs(aEndV - bMatchEndV) < 1e-4
    ) {
      continue;
    }

    const lenPxA = Math.hypot((aEndU - aStartU) * texW, (aEndV - aStartV) * texH);
    const lenPxB = Math.hypot((bMatchEndU - bMatchStartU) * texW, (bMatchEndV - bMatchStartV) * texH);
    const steps = Math.max(3, Math.min(512, Math.ceil(Math.max(lenPxA, lenPxB) * 1.35)));
    for (let s = 0; s <= steps; s++) {
      const tA = s / steps;
      const tB = sameDir ? tA : (1 - tA);
      const pA = sampleTriPixel(A, tA);
      const pB = sampleTriPixel(B, tB);
      addLink(pA, pB);
    }
  }

  entry.seamLinks = seamLinks;
  entry.seamW = texW;
  entry.seamH = texH;
  return seamLinks;
}

export function buildSpatialGrid(tris, triAabb, minX, minY, minZ, maxX, maxY, maxZ) {
  if (tris <= 24) return null;
  const g = tris >= 2000 ? 16 : tris >= 64 ? 10 : 4;
  const pad = 1e-4;
  const gx0 = minX - pad, gy0 = minY - pad, gz0 = minZ - pad;
  const sx = Math.max(1e-4, (maxX + pad) - gx0);
  const sy = Math.max(1e-4, (maxY + pad) - gy0);
  const sz = Math.max(1e-4, (maxZ + pad) - gz0);
  const invX = g / sx, invY = g / sy, invZ = g / sz;
  const g2 = g * g;
  const totalCells = g * g2;
  const counts = new Int32Array(totalCells);
  let totalRefs = 0;

  for (let t = 0; t < tris; t++) {
    const b6 = t * 6;
    let cx0 = Math.floor((triAabb[b6] - gx0) * invX);
    let cy0 = Math.floor((triAabb[b6 + 1] - gy0) * invY);
    let cz0 = Math.floor((triAabb[b6 + 2] - gz0) * invZ);
    let cx1 = Math.floor((triAabb[b6 + 3] - gx0) * invX);
    let cy1 = Math.floor((triAabb[b6 + 4] - gy0) * invY);
    let cz1 = Math.floor((triAabb[b6 + 5] - gz0) * invZ);
    if (cx0 < 0) cx0 = 0; else if (cx0 >= g) cx0 = g - 1;
    if (cy0 < 0) cy0 = 0; else if (cy0 >= g) cy0 = g - 1;
    if (cz0 < 0) cz0 = 0; else if (cz0 >= g) cz0 = g - 1;
    if (cx1 < 0) cx1 = 0; else if (cx1 >= g) cx1 = g - 1;
    if (cy1 < 0) cy1 = 0; else if (cy1 >= g) cy1 = g - 1;
    if (cz1 < 0) cz1 = 0; else if (cz1 >= g) cz1 = g - 1;

    for (let z = cz0; z <= cz1; z++) {
      const zOff = z * g2;
      for (let y = cy0; y <= cy1; y++) {
        const yOff = zOff + y * g;
        for (let x = cx0; x <= cx1; x++) {
          counts[yOff + x]++;
          totalRefs++;
        }
      }
    }
  }

  const cellStarts = new Int32Array(totalCells + 1);
  for (let i = 0; i < totalCells; i++) {
    cellStarts[i + 1] = cellStarts[i] + counts[i];
  }
  const writeCursor = cellStarts.slice(0, totalCells);
  const cellTris = new Int32Array(totalRefs);

  for (let t = 0; t < tris; t++) {
    const b6 = t * 6;
    let cx0 = Math.floor((triAabb[b6] - gx0) * invX);
    let cy0 = Math.floor((triAabb[b6 + 1] - gy0) * invY);
    let cz0 = Math.floor((triAabb[b6 + 2] - gz0) * invZ);
    let cx1 = Math.floor((triAabb[b6 + 3] - gx0) * invX);
    let cy1 = Math.floor((triAabb[b6 + 4] - gy0) * invY);
    let cz1 = Math.floor((triAabb[b6 + 5] - gz0) * invZ);
    if (cx0 < 0) cx0 = 0; else if (cx0 >= g) cx0 = g - 1;
    if (cy0 < 0) cy0 = 0; else if (cy0 >= g) cy0 = g - 1;
    if (cz0 < 0) cz0 = 0; else if (cz0 >= g) cz0 = g - 1;
    if (cx1 < 0) cx1 = 0; else if (cx1 >= g) cx1 = g - 1;
    if (cy1 < 0) cy1 = 0; else if (cy1 >= g) cy1 = g - 1;
    if (cz1 < 0) cz1 = 0; else if (cz1 >= g) cz1 = g - 1;

    for (let z = cz0; z <= cz1; z++) {
      const zOff = z * g2;
      for (let y = cy0; y <= cy1; y++) {
        const yOff = zOff + y * g;
        for (let x = cx0; x <= cx1; x++) {
          const ci = yOff + x;
          cellTris[writeCursor[ci]++] = t;
        }
      }
    }
  }

  return {
    g,
    g2,
    minX: gx0,
    minY: gy0,
    minZ: gz0,
    maxX: gx0 + sx,
    maxY: gy0 + sy,
    maxZ: gz0 + sz,
    cellX: sx / g,
    cellY: sy / g,
    cellZ: sz / g,
    invX,
    invY,
    invZ,
    cellStarts,
    cellTris,
  };
}

/**
 * Construye o reutiliza el mapa de caché geométrico/UV de triángulos y cuadrícula espacial 3D.
 */
export function getPaintTriData(mesh, texW = 0, texH = 0, needOwner = false) {
  const geo = mesh?.geometry;
  if (!geo || !geo.attributes || !geo.attributes.position) return null;
  const mat = getMeshPrimaryMaterial(mesh);
  const tex = mat?.map || null;
  const posAttr = geo.attributes.position;
  const norAttr = geo.attributes.normal || null;
  const uvAttr = getMeshUvAttribute(mesh, geo);
  const idxAttr = geo.index || null;

  const posVer = posAttr.version ?? 0;
  const uvVer = uvAttr ? (uvAttr.version ?? 0) : -1;
  const idxVer = idxAttr ? (idxAttr.version ?? 0) : -1;
  const uvSig = getUvSourceSignature(tex, uvAttr);

  // Para mallas con esqueleto deformables, calculamos posiciones locales deformadas al vuelo
  const isDynamicSkin = Boolean(mesh.isSkinnedMesh && mesh.skeleton);
  let entry = !isDynamicSkin ? _triCache.get(geo) : null;

  if (
    entry &&
    entry.posVer === posVer &&
    entry.uvVer === uvVer &&
    entry.idxVer === idxVer &&
    entry.uvSig === uvSig
  ) {
    if (needOwner && texW > 0 && texH > 0) {
      ensurePixelTriOwner(entry, texW, texH);
    }
    return entry;
  }

  const posCount = posAttr.count;
  let posArr = posAttr.array;
  const norArr = norAttr ? norAttr.array : null;

  if (isDynamicSkin) {
    const deformedWorld = new Float32Array(posCount * 3);
    mesh.computeSkinnedWorld(deformedWorld, posCount);
    _invMat.copyInverse(mesh.matrixWorld);
    const inv = _invMat.elements;
    const localDef = new Float32Array(posCount * 3);
    for (let i = 0; i < posCount; i++) {
      const o = i * 3;
      const wx = deformedWorld[o], wy = deformedWorld[o + 1], wz = deformedWorld[o + 2];
      localDef[o] = inv[0] * wx + inv[4] * wy + inv[8] * wz + inv[12];
      localDef[o + 1] = inv[1] * wx + inv[5] * wy + inv[9] * wz + inv[13];
      localDef[o + 2] = inv[2] * wx + inv[6] * wy + inv[10] * wz + inv[14];
    }
    posArr = localDef;
  }

  const idx = idxAttr ? idxAttr.array : null;
  const tris = idx ? (idx.length / 3) | 0 : (posCount / 3) | 0;
  let uvArr = uvAttr ? uvAttr.array : null;
  if (uvArr && tex && hasNonIdentityUvTransform(tex) && typeof tex.getUvMatrix === 'function') {
    const m = tex.getUvMatrix();
    const xformed = new Float32Array(uvArr.length);
    for (let i = 0; i < uvArr.length; i += 2) {
      const u = uvArr[i];
      const v = uvArr[i + 1];
      xformed[i] = m[0] * u + m[3] * v + m[6];
      xformed[i + 1] = m[1] * u + m[4] * v + m[7];
    }
    uvArr = xformed;
  }

  const triAabb = new Float32Array(tris * 6);
  const triFaceNormal = new Float32Array(tris * 3);
  const triUvData = uvArr ? new Float32Array(tris * 11) : null;
  const triUvValid = uvArr ? new Uint8Array(tris) : null;

  let gMinX = Infinity, gMinY = Infinity, gMinZ = Infinity;
  let gMaxX = -Infinity, gMaxY = -Infinity, gMaxZ = -Infinity;

  for (let t = 0; t < tris; t++) {
    const t3 = t * 3;
    const ia = idx ? idx[t3] : t3;
    const ib = idx ? idx[t3 + 1] : t3 + 1;
    const ic = idx ? idx[t3 + 2] : t3 + 2;
    const pa = ia * 3, pb = ib * 3, pc = ic * 3;
    const ax = posArr[pa], ay = posArr[pa + 1], az = posArr[pa + 2];
    const bx = posArr[pb], by = posArr[pb + 1], bz = posArr[pb + 2];
    const cx = posArr[pc], cy = posArr[pc + 1], cz = posArr[pc + 2];

    const tMinX = ax < bx ? (ax < cx ? ax : cx) : (bx < cx ? bx : cx);
    const tMinY = ay < by ? (ay < cy ? ay : cy) : (by < cy ? by : cy);
    const tMinZ = az < bz ? (az < cz ? az : cz) : (bz < cz ? bz : cz);
    const tMaxX = ax > bx ? (ax > cx ? ax : cx) : (bx > cx ? bx : cx);
    const tMaxY = ay > by ? (ay > cy ? ay : cy) : (by > cy ? by : cy);
    const tMaxZ = az > bz ? (az > cz ? az : cz) : (bz > cz ? bz : cz);

    const b6 = t * 6;
    triAabb[b6] = tMinX;
    triAabb[b6 + 1] = tMinY;
    triAabb[b6 + 2] = tMinZ;
    triAabb[b6 + 3] = tMaxX;
    triAabb[b6 + 4] = tMaxY;
    triAabb[b6 + 5] = tMaxZ;

    if (tMinX < gMinX) gMinX = tMinX;
    if (tMinY < gMinY) gMinY = tMinY;
    if (tMinZ < gMinZ) gMinZ = tMinZ;
    if (tMaxX > gMaxX) gMaxX = tMaxX;
    if (tMaxY > gMaxY) gMaxY = tMaxY;
    if (tMaxZ > gMaxZ) gMaxZ = tMaxZ;

    const e1x = bx - ax, e1y = by - ay, e1z = bz - az;
    const e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
    let fnx = e1y * e2z - e1z * e2y;
    let fny = e1z * e2x - e1x * e2z;
    let fnz = e1x * e2y - e1y * e2x;
    const len = Math.hypot(fnx, fny, fnz) || 1;
    fnx /= len; fny /= len; fnz /= len;
    triFaceNormal[t3] = fnx;
    triFaceNormal[t3 + 1] = fny;
    triFaceNormal[t3 + 2] = fnz;

    if (uvArr) {
      const uva = ia * 2, uvb = ib * 2, uvc = ic * 2;
      const ua = uvArr[uva], va = uvArr[uva + 1];
      const ub = uvArr[uvb], vb = uvArr[uvb + 1];
      const uc = uvArr[uvc], vc = uvArr[uvc + 1];
      const u0x = ub - ua, u0y = vb - va;
      const u1x = uc - ua, u1y = vc - va;
      const det = u0x * u1y - u1x * u0y;
      if (Math.abs(det) >= 1e-10) {
        triUvValid[t] = 1;
        const uo = t * 11;
        triUvData[uo] = ua;
        triUvData[uo + 1] = va;
        triUvData[uo + 2] = u0x;
        triUvData[uo + 3] = u0y;
        triUvData[uo + 4] = u1x;
        triUvData[uo + 5] = u1y;
        triUvData[uo + 6] = 1 / det;
        triUvData[uo + 7] = ua < ub ? (ua < uc ? ua : uc) : (ub < uc ? ub : uc);
        triUvData[uo + 8] = ua > ub ? (ua > uc ? ua : uc) : (ub > uc ? ub : uc);
        triUvData[uo + 9] = va < vb ? (va < vc ? va : vc) : (vb < vc ? vb : vc);
        triUvData[uo + 10] = va > vb ? (va > vc ? va : vc) : (vb > vc ? vb : vc);
      }
    }
  }

  const grid = tris > 0 && Number.isFinite(gMinX)
    ? buildSpatialGrid(tris, triAabb, gMinX, gMinY, gMinZ, gMaxX, gMaxY, gMaxZ)
    : null;

  entry = {
    posVer,
    uvVer,
    idxVer,
    uvSig,
    tris,
    idx,
    posArr,
    norArr,
    uvArr,
    triAabb,
    triFaceNormal,
    triUvData,
    triUvValid,
    grid,
    pixelTriOwner: null,
    gutterSource: null,
    ownerW: 0,
    ownerH: 0,
    seamLinks: null,
    seamW: 0,
    seamH: 0,
  };
  if (needOwner && uvArr && texW > 0 && texH > 0) {
    ensurePixelTriOwner(entry, texW, texH);
  }
  if (!isDynamicSkin) _triCache.set(geo, entry);
  return entry;
}
