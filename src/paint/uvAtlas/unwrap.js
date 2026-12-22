import { _triCache } from './constants.js';
import { edgeKeyPair, buildWeldedTopology, jacobiSymmetric3x3, makeTangentBasis } from './topology.js';

export function commitUnwrappedUVs(geo, posAttr, idx, tris, triChart, triVertexUv) {
  const vCount = posAttr.count;
  const vertFirstChart = new Int32Array(vCount).fill(-1);
  let needsSplit = false;

  for (let t = 0; t < tris; t++) {
    const c = triChart[t];
    const t3 = t * 3;
    for (let k = 0; k < 3; k++) {
      const vi = idx ? idx[t3 + k] : t3 + k;
      if (vertFirstChart[vi] === -1) vertFirstChart[vi] = c;
      else if (vertFirstChart[vi] !== c) { needsSplit = true; break; }
    }
    if (needsSplit) break;
  }

  if (!needsSplit) {
    const uvArr = new Float32Array(vCount * 2);
    for (let t = 0; t < tris; t++) {
      const t3 = t * 3;
      for (let k = 0; k < 3; k++) {
        const vi = idx ? idx[t3 + k] : t3 + k;
        const uvOff = (t3 + k) * 2;
        uvArr[vi * 2] = triVertexUv[uvOff];
        uvArr[vi * 2 + 1] = triVertexUv[uvOff + 1];
      }
    }
    geo.setAttribute('uv', uvArr, 2);
    geo._customUnwrappedUvs = true;
    _triCache.delete(geo);
    return true;
  }

  const pairToNewVert = new Map();
  const newIndices = new Uint32Array(tris * 3);
  const srcOrigList = [];
  const newUvList = [];

  for (let t = 0; t < tris; t++) {
    const c = triChart[t];
    const t3 = t * 3;
    for (let k = 0; k < 3; k++) {
      const vi = idx ? idx[t3 + k] : t3 + k;
      const key = `${vi}_${c}`;
      let nvi = pairToNewVert.get(key);
      if (nvi === undefined) {
        nvi = srcOrigList.length;
        pairToNewVert.set(key, nvi);
        srcOrigList.push(vi);
        const uvOff = (t3 + k) * 2;
        newUvList.push(triVertexUv[uvOff], triVertexUv[uvOff + 1]);
      }
      newIndices[t3 + k] = nvi;
    }
  }

  const newVCount = srcOrigList.length;
  const copyAttr = (attr) => {
    if (!attr || !attr.array) return null;
    const s = attr.itemSize || 3;
    const src = attr.array;
    const dst = new Float32Array(newVCount * s);
    for (let i = 0; i < newVCount; i++) {
      const si = srcOrigList[i] * s;
      const di = i * s;
      for (let j = 0; j < s; j++) dst[di + j] = src[si + j];
    }
    return dst;
  };

  const posNew = copyAttr(geo.attributes.position);
  const norNew = copyAttr(geo.attributes.normal);
  const colNew = copyAttr(geo.attributes.color);
  const uv1New = copyAttr(geo.attributes.uv1);
  const skinIdxNew = copyAttr(geo.attributes.skinIndex);
  const skinWtNew = copyAttr(geo.attributes.skinWeight);

  if (posNew) geo.setAttribute('position', posNew, 3);
  if (norNew) geo.setAttribute('normal', norNew, 3);
  geo.setAttribute('uv', new Float32Array(newUvList), 2);
  if (uv1New) geo.setAttribute('uv1', uv1New, 2);
  if (colNew) geo.setAttribute('color', colNew, geo.attributes.color.itemSize);
  if (skinIdxNew) geo.setAttribute('skinIndex', skinIdxNew, 4);
  if (skinWtNew) geo.setAttribute('skinWeight', skinWtNew, 4);
  geo.setIndex(newVCount <= 65535 ? new Uint16Array(newIndices) : newIndices);
  geo.boundingBox = null;
  geo.boundingSphere = null;
  geo._customUnwrappedUvs = true;
  _triCache.delete(geo);
  return true;
}

/**
 * Estrategia A: Atlas bi-hemisférico Lambert de áreas iguales para superficies suaves y cerradas
 * (p. ej. cubo alisado convertido en esfera, esferas esculpidas, icosaedros) sin trazos del cubo original.
 */
export function tryDualHemisphereSmoothAtlas(topo, tris) {
  if (tris < 12) return null;
  const { wVerts, wCount, triWeld, triNormals, triAreas, edges } = topo;

  // Requiere malla cerrada sin bordes abiertos ni pliegues agudos
  for (let ei = 0; ei < edges.length; ei++) {
    const e = edges[ei];
    if (e.tris.length !== 2) return null;
    const a3 = e.tris[0] * 3;
    const b3 = e.tris[1] * 3;
    const dot =
      triNormals[a3] * triNormals[b3] +
      triNormals[a3 + 1] * triNormals[b3 + 1] +
      triNormals[a3 + 2] * triNormals[b3 + 2];
    if (dot < 0.35) return null;
  }

  // Centroide ponderado por área y comprobación de forma estrellada convexa
  let cx = 0, cy = 0, cz = 0, totalArea = 0;
  for (let t = 0; t < tris; t++) {
    const a = triAreas[t];
    if (a <= 1e-12) return null;
    const t3 = t * 3;
    const wa = triWeld[t3] * 3, wb = triWeld[t3 + 1] * 3, wc = triWeld[t3 + 2] * 3;
    const mx = (wVerts[wa] + wVerts[wb] + wVerts[wc]) / 3;
    const my = (wVerts[wa + 1] + wVerts[wb + 1] + wVerts[wc + 1]) / 3;
    const mz = (wVerts[wa + 2] + wVerts[wb + 2] + wVerts[wc + 2]) / 3;
    cx += mx * a; cy += my * a; cz += mz * a;
    totalArea += a;
  }
  if (totalArea <= 1e-12) return null;
  cx /= totalArea; cy /= totalArea; cz /= totalArea;

  let cxx = 0, cyy = 0, czz = 0, cxy = 0, cxz = 0, cyz = 0;
  for (let t = 0; t < tris; t++) {
    const a = triAreas[t];
    const t3 = t * 3;
    const wa = triWeld[t3] * 3, wb = triWeld[t3 + 1] * 3, wc = triWeld[t3 + 2] * 3;
    const rx = (wVerts[wa] + wVerts[wb] + wVerts[wc]) / 3 - cx;
    const ry = (wVerts[wa + 1] + wVerts[wb + 1] + wVerts[wc + 1]) / 3 - cy;
    const rz = (wVerts[wa + 2] + wVerts[wb + 2] + wVerts[wc + 2]) / 3 - cz;
    const rl = Math.hypot(rx, ry, rz);
    if (rl <= 1e-10) return null;
    const dotN = rx * triNormals[t3] + ry * triNormals[t3 + 1] + rz * triNormals[t3 + 2];
    if (dotN <= rl * 0.15) return null;

    cxx += rx * rx * a; cyy += ry * ry * a; czz += rz * rz * a;
    cxy += rx * ry * a; cxz += rx * rz * a; cyz += ry * rz * a;
  }

  const eigen = jacobiSymmetric3x3(cxx / totalArea, cyy / totalArea, czz / totalArea, cxy / totalArea, cxz / totalArea, cyz / totalArea);
  const ratio = eigen[2].val / Math.max(1e-10, eigen[0].val);
  let axis = eigen[0].vec;
  if (ratio < 1.35) {
    axis = [0, 1, 0];
  } else {
    const al = Math.hypot(axis[0], axis[1], axis[2]) || 1;
    axis = [axis[0] / al, axis[1] / al, axis[2] / al];
  }

  // Escala elipsoidal por ejes PCA para mapear formas ovaladas con densidad de texels uniforme
  const e0 = eigen[0].vec, e1 = eigen[1].vec, e2 = eigen[2].vec;
  const s0 = Math.sqrt(Math.max(1e-8, eigen[0].val));
  const s1 = Math.sqrt(Math.max(1e-8, eigen[1].val));
  const s2 = Math.sqrt(Math.max(1e-8, eigen[2].val));
  const useEllipsoidNorm = ratio >= 1.25;

  const vertDir = new Float64Array(wCount * 3);
  for (let wi = 0; wi < wCount; wi++) {
    const o = wi * 3;
    const dx = wVerts[o] - cx;
    const dy = wVerts[o + 1] - cy;
    const dz = wVerts[o + 2] - cz;
    let nx, ny, nz;
    if (useEllipsoidNorm) {
      const p0 = (dx * e0[0] + dy * e0[1] + dz * e0[2]) / s0;
      const p1 = (dx * e1[0] + dy * e1[1] + dz * e1[2]) / s1;
      const p2 = (dx * e2[0] + dy * e2[1] + dz * e2[2]) / s2;
      nx = p0 * e0[0] + p1 * e1[0] + p2 * e2[0];
      ny = p0 * e0[1] + p1 * e1[1] + p2 * e2[1];
      nz = p0 * e0[2] + p1 * e1[2] + p2 * e2[2];
    } else {
      nx = dx; ny = dy; nz = dz;
    }
    const nl = Math.hypot(nx, ny, nz) || 1;
    vertDir[o] = nx / nl;
    vertDir[o + 1] = ny / nl;
    vertDir[o + 2] = nz / nl;
  }

  const triChart = new Int32Array(tris);
  let count0 = 0, count1 = 0;
  for (let t = 0; t < tris; t++) {
    const t3 = t * 3;
    const wa = triWeld[t3] * 3, wb = triWeld[t3 + 1] * 3, wc = triWeld[t3 + 2] * 3;
    const mx = (wVerts[wa] + wVerts[wb] + wVerts[wc]) / 3 - cx;
    const my = (wVerts[wa + 1] + wVerts[wb + 1] + wVerts[wc + 1]) / 3 - cy;
    const mz = (wVerts[wa + 2] + wVerts[wb + 2] + wVerts[wc + 2]) / 3 - cz;
    const side = mx * axis[0] + my * axis[1] + mz * axis[2];
    if (side >= 0) { triChart[t] = 0; count0++; }
    else { triChart[t] = 1; count1++; }
  }
  if (!count0 || !count1) return null;

  const base = makeTangentBasis(axis[0], axis[1], axis[2]);
  const basisFor = [
    { u: base.u, v: base.v, w: base.n },
    { u: [-base.u[0], -base.u[1], -base.u[2]], v: base.v, w: [-base.n[0], -base.n[1], -base.n[2]] },
  ];

  const rawUv = new Float64Array(tris * 6);
  const maxR = [0, 0];

  for (let t = 0; t < tris; t++) {
    const c = triChart[t];
    const b = basisFor[c];
    const t3 = t * 3;
    for (let k = 0; k < 3; k++) {
      const wo = triWeld[t3 + k] * 3;
      const dx = vertDir[wo], dy = vertDir[wo + 1], dz = vertDir[wo + 2];
      const x = dx * b.u[0] + dy * b.u[1] + dz * b.u[2];
      const y = dx * b.v[0] + dy * b.v[1] + dz * b.v[2];
      const z = Math.max(-0.999, Math.min(1, dx * b.w[0] + dy * b.w[1] + dz * b.w[2]));
      if (z < -0.65) return null;

      const rHoriz = Math.hypot(x, y);
      const rDisk = Math.sqrt(Math.max(0, 1 - z));
      const lu = rHoriz > 1e-8 ? (x / rHoriz) * rDisk : 0;
      const lv = rHoriz > 1e-8 ? (y / rHoriz) * rDisk : 0;
      const outOff = (t3 + k) * 2;
      rawUv[outOff] = lu;
      rawUv[outOff + 1] = lv;
      const rMag = Math.hypot(lu, lv);
      if (rMag > maxR[c]) maxR[c] = rMag;
    }

    // Verificar orientación CCW positiva en 2D para evitar pliegues cerca del ecuador
    const u0 = rawUv[t3 * 2], v0 = rawUv[t3 * 2 + 1];
    const u1 = rawUv[(t3 + 1) * 2], v1 = rawUv[(t3 + 1) * 2 + 1];
    const u2 = rawUv[(t3 + 2) * 2], v2 = rawUv[(t3 + 2) * 2 + 1];
    const det = (u1 - u0) * (v2 - v0) - (u2 - u0) * (v1 - v0);
    if (det <= 1e-9) return null;
  }

  // Empacar ambos discos en diagonal en [0.025..0.975] maximizando la resolución de texels
  // Distancia entre centros (0.28, 0.72) y (0.72, 0.28) es 0.6222 -> radio 0.255 deja ~0.112 de margen
  const diskRadius = 0.255;
  const centers = [
    [0.28, 0.72],
    [0.72, 0.28],
  ];
  const triVertexUv = new Float32Array(tris * 6);
  const sharedR = Math.max(1e-4, maxR[0], maxR[1]);
  const scale = diskRadius / sharedR;

  for (let t = 0; t < tris; t++) {
    const c = triChart[t];
    const [cxUv, cyUv] = centers[c];
    const t3 = t * 3;
    for (let k = 0; k < 3; k++) {
      const o = (t3 + k) * 2;
      triVertexUv[o] = cxUv + rawUv[o] * scale;
      triVertexUv[o + 1] = cyUv + rawUv[o + 1] * scale;
    }
  }

  return { triChart, triVertexUv };
}

function segmentsIntersect2D(ax, ay, bx, by, cx, cy, dx, dy) {
  const d1 = (dx - cx) * (ay - cy) - (dy - cy) * (ax - cx);
  const d2 = (dx - cx) * (by - cy) - (dy - cy) * (bx - cx);
  if ((d1 > 1e-10 && d2 > 1e-10) || (d1 < -1e-10 && d2 < -1e-10)) return false;
  const d3 = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  const d4 = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax);
  if ((d3 > 1e-10 && d4 > 1e-10) || (d3 < -1e-10 && d4 < -1e-10)) return false;
  return (d1 * d2 < -1e-14) && (d3 * d4 < -1e-14);
}

function pointStrictlyInTri2D(px, py, ax, ay, bx, by, cx, cy) {
  const c0 = (bx - ax) * (py - ay) - (by - ay) * (px - ax);
  const c1 = (cx - bx) * (py - by) - (cy - by) * (px - bx);
  const c2 = (ax - cx) * (py - cy) - (ay - cy) * (px - cx);
  return c0 > 1e-10 && c1 > 1e-10 && c2 > 1e-10;
}

function trianglesOverlap2D(a0x, a0y, a1x, a1y, a2x, a2y, b0x, b0y, b1x, b1y, b2x, b2y) {
  const aMinX = Math.min(a0x, a1x, a2x), aMaxX = Math.max(a0x, a1x, a2x);
  const bMinX = Math.min(b0x, b1x, b2x), bMaxX = Math.max(b0x, b1x, b2x);
  if (aMaxX <= bMinX || bMaxX <= aMinX) return false;
  const aMinY = Math.min(a0y, a1y, a2y), aMaxY = Math.max(a0y, a1y, a2y);
  const bMinY = Math.min(b0y, b1y, b2y), bMaxY = Math.max(b0y, b1y, b2y);
  if (aMaxY <= bMinY || bMaxY <= aMinY) return false;

  const amx = (a0x + a1x + a2x) / 3, amy = (a0y + a1y + a2y) / 3;
  if (pointStrictlyInTri2D(amx, amy, b0x, b0y, b1x, b1y, b2x, b2y)) return true;
  const bmx = (b0x + b1x + b2x) / 3, bmy = (b0y + b1y + b2y) / 3;
  if (pointStrictlyInTri2D(bmx, bmy, a0x, a0y, a1x, a1y, a2x, a2y)) return true;

  const ae = [[a0x, a0y, a1x, a1y], [a1x, a1y, a2x, a2y], [a2x, a2y, a0x, a0y]];
  const be = [[b0x, b0y, b1x, b1y], [b1x, b1y, b2x, b2y], [b2x, b2y, b0x, b0y]];
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      if (segmentsIntersect2D(
        ae[i][0], ae[i][1], ae[i][2], ae[i][3],
        be[j][0], be[j][1], be[j][2], be[j][3]
      )) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Estrategia B: Segmentación por islas conectadas de normales, proyección tangente PCA que conserva
 * proporciones reales, relajación laplaciana segura contra pliegues y empaquetado óptimo por estantes.
 */
export function buildChartedAtlas(topo, tris) {
  const { wVerts, triWeld, triNormals, triAreas, edges, triEdges } = topo;

  const triOrder = Array.from({ length: tris }, (_, i) => i);
  triOrder.sort((a, b) => triAreas[b] - triAreas[a]);

  const triChart = new Int32Array(tris).fill(-1);
  const charts = [];

  for (let oi = 0; oi < triOrder.length; oi++) {
    const seed = triOrder[oi];
    if (triChart[seed] !== -1) continue;

    const cid = charts.length;
    const s3 = seed * 3;
    const snx = triNormals[s3], sny = triNormals[s3 + 1], snz = triNormals[s3 + 2];
    const basis = makeTangentBasis(snx, sny, snz);
    const seedArea = Math.max(1e-12, triAreas[seed]);

    let sumNx = snx * seedArea, sumNy = sny * seedArea, sumNz = snz * seedArea;
    const projCache = new Map();
    const getProj = (wi) => {
      let uv = projCache.get(wi);
      if (!uv) {
        const o = wi * 3;
        const px = wVerts[o], py = wVerts[o + 1], pz = wVerts[o + 2];
        uv = [
          px * basis.u[0] + py * basis.u[1] + pz * basis.u[2],
          px * basis.v[0] + py * basis.v[1] + pz * basis.v[2],
        ];
        projCache.set(wi, uv);
      }
      return uv;
    };

    const chartTris = [seed];
    triChart[seed] = cid;
    const sVerts = [triWeld[s3], triWeld[s3 + 1], triWeld[s3 + 2]];
    const s0 = getProj(sVerts[0]), s1 = getProj(sVerts[1]), s2 = getProj(sVerts[2]);
    const chartTriCoords = [[s0[0], s0[1], s1[0], s1[1], s2[0], s2[1]]];

    const queue = [seed];
    let qHead = 0;

    while (qHead < queue.length && chartTris.length < 384) {
      const curT = queue[qHead++];
      const cur3 = curT * 3;
      const cnx = triNormals[cur3], cny = triNormals[cur3 + 1], cnz = triNormals[cur3 + 2];
      const nLen = Math.hypot(sumNx, sumNy, sumNz) || 1;
      const avgNx = sumNx / nLen, avgNy = sumNy / nLen, avgNz = sumNz / nLen;

      for (let k = 0; k < 3; k++) {
        const ei = triEdges[cur3 + k];
        if (ei < 0) continue;
        const e = edges[ei];
        for (let ni = 0; ni < e.tris.length; ni++) {
          const nt = e.tris[ni];
          if (triChart[nt] !== -1) continue;
          const nt3 = nt * 3;
          const nnx = triNormals[nt3], nny = triNormals[nt3 + 1], nnz = triNormals[nt3 + 2];

          // Quebrar en aristas duras (> ~73°) y evitar que la isla se doble sobre sí misma (> ~77°)
          if (cnx * nnx + cny * nny + cnz * nnz < 0.28) continue;
          if (avgNx * nnx + avgNy * nny + avgNz * nnz < 0.22) continue;

          const wa = triWeld[nt3], wb = triWeld[nt3 + 1], wc = triWeld[nt3 + 2];
          const p0 = getProj(wa), p1 = getProj(wb), p2 = getProj(wc);
          const det2 = (p1[0] - p0[0]) * (p2[1] - p0[1]) - (p2[0] - p0[0]) * (p1[1] - p0[1]);
          const areaN = Math.max(1e-12, triAreas[nt]);
          if (det2 <= areaN * 0.28) continue;

          // Evitar auto-solapamiento dentro de la misma isla curva
          let overlaps = false;
          for (let ci = 0; ci < chartTriCoords.length; ci++) {
            const ct = chartTriCoords[ci];
            if (trianglesOverlap2D(
              p0[0], p0[1], p1[0], p1[1], p2[0], p2[1],
              ct[0], ct[1], ct[2], ct[3], ct[4], ct[5]
            )) {
              overlaps = true;
              break;
            }
          }
          if (overlaps) continue;

          triChart[nt] = cid;
          chartTris.push(nt);
          chartTriCoords.push([p0[0], p0[1], p1[0], p1[1], p2[0], p2[1]]);
          sumNx += nnx * areaN;
          sumNy += nny * areaN;
          sumNz += nnz * areaN;
          queue.push(nt);
        }
      }
    }

    charts.push({
      cid,
      tris: chartTris,
      seedBasis: basis,
      avgNormal: [sumNx, sumNy, sumNz],
    });
  }

  // Proyectar cada isla en su mejor marco tangente + relajación laplaciana interior + rotación OBB mínima
  const chartLayouts = new Array(charts.length);

  for (let c = 0; c < charts.length; c++) {
    const ch = charts[c];
    const cTris = ch.tris;
    const nLen = Math.hypot(ch.avgNormal[0], ch.avgNormal[1], ch.avgNormal[2]);
    const avgBasis = nLen > 1e-10
      ? makeTangentBasis(ch.avgNormal[0] / nLen, ch.avgNormal[1] / nLen, ch.avgNormal[2] / nLen)
      : ch.seedBasis;

    const projectWithBasis = (basis) => {
      const uvMap = new Map();
      let minDet = Infinity;
      for (let ti = 0; ti < cTris.length; ti++) {
        const t = cTris[ti];
        const t3 = t * 3;
        const pts = [];
        for (let k = 0; k < 3; k++) {
          const wi = triWeld[t3 + k];
          let uv = uvMap.get(wi);
          if (!uv) {
            const o = wi * 3;
            const px = wVerts[o], py = wVerts[o + 1], pz = wVerts[o + 2];
            uv = [
              px * basis.u[0] + py * basis.u[1] + pz * basis.u[2],
              px * basis.v[0] + py * basis.v[1] + pz * basis.v[2],
            ];
            uvMap.set(wi, uv);
          }
          pts.push(uv);
        }
        const det = (pts[1][0] - pts[0][0]) * (pts[2][1] - pts[0][1]) - (pts[2][0] - pts[0][0]) * (pts[1][1] - pts[0][1]);
        if (det < minDet) minDet = det;
      }
      return { uvMap, minDet };
    };

    let proj = projectWithBasis(avgBasis);
    if (proj.minDet <= 1e-10) {
      proj = projectWithBasis(ch.seedBasis);
    }
    const uvMap = proj.uvMap;

    // Relajación laplaciana segura en vértices estrictamente interiores (congela frontera)
    if (cTris.length >= 6) {
      const chartEdgeCount = new Map();
      const vertTris = new Map();
      const vertNbrs = new Map();
      for (let ti = 0; ti < cTris.length; ti++) {
        const t = cTris[ti];
        const t3 = t * 3;
        const vs = [triWeld[t3], triWeld[t3 + 1], triWeld[t3 + 2]];
        for (let k = 0; k < 3; k++) {
          const va = vs[k], vb = vs[(k + 1) % 3];
          const ek = edgeKeyPair(va, vb);
          chartEdgeCount.set(ek, (chartEdgeCount.get(ek) || 0) + 1);
          if (!vertTris.has(va)) vertTris.set(va, []);
          vertTris.get(va).push(t);
          if (!vertNbrs.has(va)) vertNbrs.set(va, new Set());
          if (!vertNbrs.has(vb)) vertNbrs.set(vb, new Set());
          vertNbrs.get(va).add(vb);
          vertNbrs.get(vb).add(va);
        }
      }
      const boundaryVerts = new Set();
      for (let ti = 0; ti < cTris.length; ti++) {
        const t3 = cTris[ti] * 3;
        const vs = [triWeld[t3], triWeld[t3 + 1], triWeld[t3 + 2]];
        for (let k = 0; k < 3; k++) {
          const va = vs[k], vb = vs[(k + 1) % 3];
          if (chartEdgeCount.get(edgeKeyPair(va, vb)) !== 2) {
            boundaryVerts.add(va);
            boundaryVerts.add(vb);
          }
        }
      }

      const interiorVerts = [];
      for (const wi of uvMap.keys()) {
        if (!boundaryVerts.has(wi)) interiorVerts.push(wi);
      }

      if (interiorVerts.length > 0) {
        const minSafeDet = Math.max(1e-10, proj.minDet * 0.45);
        for (let iter = 0; iter < 4; iter++) {
          for (let ii = 0; ii < interiorVerts.length; ii++) {
            const wi = interiorVerts[ii];
            const nbrs = vertNbrs.get(wi);
            if (!nbrs || nbrs.size < 3) continue;
            let sx = 0, sy = 0;
            for (const nb of nbrs) {
              const nuv = uvMap.get(nb);
              sx += nuv[0]; sy += nuv[1];
            }
            const cur = uvMap.get(wi);
            const invN = 1 / nbrs.size;
            const nx = cur[0] + (sx * invN - cur[0]) * 0.35;
            const ny = cur[1] + (sy * invN - cur[1]) * 0.35;

            const prevX = cur[0], prevY = cur[1];
            cur[0] = nx; cur[1] = ny;
            let ok = true;
            const inc = vertTris.get(wi);
            for (let ti = 0; ti < inc.length; ti++) {
              const t3 = inc[ti] * 3;
              const p0 = uvMap.get(triWeld[t3]);
              const p1 = uvMap.get(triWeld[t3 + 1]);
              const p2 = uvMap.get(triWeld[t3 + 2]);
              const det = (p1[0] - p0[0]) * (p2[1] - p0[1]) - (p2[0] - p0[0]) * (p1[1] - p0[1]);
              if (det < minSafeDet) { ok = false; break; }
            }
            if (!ok) { cur[0] = prevX; cur[1] = prevY; }
          }
        }
      }
    }

    // Orientar caja delimitadora mínima en 2D manteniendo ejes 0° cuando el ajuste es equivalente
    const coords = Array.from(uvMap.values());
    let bestAngle = 0;
    let bestArea = Infinity;
    let zeroArea = Infinity;
    let bestBounds = null;

    const evalAngle = (ang) => {
      const ca = Math.cos(ang), sa = Math.sin(ang);
      let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
      for (let i = 0; i < coords.length; i++) {
        const u = coords[i][0] * ca - coords[i][1] * sa;
        const v = coords[i][0] * sa + coords[i][1] * ca;
        if (u < minU) minU = u; if (u > maxU) maxU = u;
        if (v < minV) minV = v; if (v > maxV) maxV = v;
      }
      const w = Math.max(1e-5, maxU - minU);
      const h = Math.max(1e-5, maxV - minV);
      return { w, h, area: w * h, minU, minV, ca, sa };
    };

    const zeroB = evalAngle(0);
    zeroArea = zeroB.area;
    bestArea = zeroArea;
    bestBounds = zeroB;

    const steps = 15;
    for (let s = 1; s < steps; s++) {
      const ang = (s / steps) * (Math.PI * 0.5);
      const b = evalAngle(ang);
      if (b.area < bestArea) {
        bestArea = b.area;
        bestAngle = ang;
        bestBounds = b;
      }
    }
    if (bestAngle !== 0 && bestArea > zeroArea * 0.96) {
      bestBounds = zeroB;
    }

    let width = bestBounds.w;
    let height = bestBounds.h;
    const { ca, sa, minU, minV } = bestBounds;
    const localUvs = new Map();
    const rotExtra90 = height > width * 1.15;
    for (const [wi, uv] of uvMap.entries()) {
      const rx = uv[0] * ca - uv[1] * sa - minU;
      const ry = uv[0] * sa + uv[1] * ca - minV;
      if (rotExtra90) {
        // Girar 90° antihorario manteniendo orientación CCW (x' = height - ry, y' = rx)
        localUvs.set(wi, [height - ry, rx]);
      } else {
        localUvs.set(wi, [rx, ry]);
      }
    }
    if (rotExtra90) {
      const tmp = width; width = height; height = tmp;
    }

    chartLayouts[c] = { cid: c, tris: cTris, localUvs, width, height };
  }

  // Empaquetado por estantes (shelf packing) conservando escala uniforme 3D -> UV
  const packOrder = chartLayouts.slice().sort((a, b) => b.height - a.height || b.width - a.width);
  let totalBoxArea = 0;
  let maxItemW = 0;
  let maxItemH = 0;
  for (let i = 0; i < packOrder.length; i++) {
    const it = packOrder[i];
    totalBoxArea += it.width * it.height;
    if (it.width > maxItemW) maxItemW = it.width;
    if (it.height > maxItemH) maxItemH = it.height;
  }
  const baseSide = Math.max(1e-4, maxItemW, maxItemH, Math.sqrt(totalBoxArea));
  const gap = baseSide * 0.024;

  const tryShelfPack = (targetW) => {
    let x = 0, y = 0, shelfH = 0;
    let maxUsedW = 0;
    const placements = new Array(packOrder.length);
    for (let i = 0; i < packOrder.length; i++) {
      const it = packOrder[i];
      if (x > 0 && x + it.width > targetW) {
        x = 0;
        y += shelfH + gap;
        shelfH = 0;
      }
      placements[it.cid] = { x, y };
      if (x + it.width > maxUsedW) maxUsedW = x + it.width;
      if (it.height > shelfH) shelfH = it.height;
      x += it.width + gap;
    }
    const totalH = y + shelfH;
    const span = Math.max(1e-4, maxUsedW, totalH);
    return { span, usedW: maxUsedW, usedH: totalH, placements };
  };

  const candFactors = [0.95, 1.1, 1.25, 1.45, 1.7, 2.0];
  let bestPack = null;
  for (let i = 0; i < candFactors.length; i++) {
    const wCand = Math.max(maxItemW, baseSide * candFactors[i]);
    const res = tryShelfPack(wCand);
    if (!bestPack || res.span < bestPack.span) bestPack = res;
  }

  const outerPad = 0.02;
  const usable = 1 - outerPad * 2;
  const normScale = usable / bestPack.span;
  const offX = outerPad + (usable - bestPack.usedW * normScale) * 0.5;
  const offY = outerPad + (usable - bestPack.usedH * normScale) * 0.5;

  const triVertexUv = new Float32Array(tris * 6);
  for (let c = 0; c < chartLayouts.length; c++) {
    const ch = chartLayouts[c];
    const pl = bestPack.placements[c];
    for (let ti = 0; ti < ch.tris.length; ti++) {
      const t = ch.tris[ti];
      const t3 = t * 3;
      for (let k = 0; k < 3; k++) {
        const wi = triWeld[t3 + k];
        const luv = ch.localUvs.get(wi);
        const o = (t3 + k) * 2;
        triVertexUv[o] = offX + (pl.x + luv[0]) * normScale;
        triVertexUv[o + 1] = offY + (pl.y + luv[1]) * normScale;
      }
    }
  }

  return { triChart, triVertexUv };
}

/**
 * Desenvuelve una geometría de forma inteligente sin solapamientos ni sangrado entre islas:
 * - Usa mapeo bi-hemisférico Lambert de áreas iguales en superficies suaves cerradas (sin líneas de cubo).
 * - Usa segmentación por normales conectadas + proyección tangente + empaquetado uniforme en el resto.
 */
export function unwrapSmartAtlas(geo) {
  if (!geo || !geo.attributes || !geo.attributes.position) return false;
  const posAttr = geo.attributes.position;
  const pos = posAttr.array;
  const vCount = posAttr.count;
  const idxAttr = geo.index || null;
  const idx = idxAttr ? idxAttr.array : null;
  const tris = idx ? (idx.length / 3) | 0 : (vCount / 3) | 0;
  if (!tris) return false;

  const topo = buildWeldedTopology(geo, pos, vCount, idx, tris);
  const result = tryDualHemisphereSmoothAtlas(topo, tris) || buildChartedAtlas(topo, tris);
  if (!result) return false;

  return commitUnwrappedUVs(geo, posAttr, idx, tris, result.triChart, result.triVertexUv);
}

export function unwrapBoxAtlas(geo) {
  return unwrapSmartAtlas(geo);
}

/**
 * Construye o reutiliza el mapa de propiedad de píxeles por triángulo y el índice de dilatación de bordes.
 */
