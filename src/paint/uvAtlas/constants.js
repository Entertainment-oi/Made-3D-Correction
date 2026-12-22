export const _triCache = new WeakMap();

export const GUTTER_RADIUS = 6;

export function getMeshPrimaryMaterial(mesh) {
  if (!mesh || !mesh.material) return null;
  return Array.isArray(mesh.material) ? (mesh.material.find(Boolean) || null) : mesh.material;
}

export function getMeshUvAttribute(mesh, geo = mesh?.geometry) {
  if (!geo || !geo.attributes) return null;
  const mat = getMeshPrimaryMaterial(mesh);
  if (mat?.map?.texCoord === 1 && geo.attributes.uv1) {
    return geo.attributes.uv1;
  }
  return geo.attributes.uv || null;
}

export function hasNonIdentityUvTransform(tex) {
  if (!tex) return false;
  const rx = tex.repeat?.x ?? 1;
  const ry = tex.repeat?.y ?? 1;
  const ox = tex.offset?.x ?? 0;
  const oy = tex.offset?.y ?? 0;
  const rot = tex.rotation || 0;
  return Math.abs(rx - 1) > 1e-5 || Math.abs(ry - 1) > 1e-5 ||
    Math.abs(ox) > 1e-5 || Math.abs(oy) > 1e-5 || Math.abs(rot) > 1e-5;
}

export function getUvSourceSignature(tex, uvAttr) {
  const tc = tex?.texCoord === 1 ? 1 : 0;
  const name = uvAttr === null ? 'none' : (tc === 1 ? 'uv1' : 'uv');
  if (!tex || !hasNonIdentityUvTransform(tex)) return `${name}|id`;
  const rx = (tex.repeat?.x ?? 1).toFixed(5);
  const ry = (tex.repeat?.y ?? 1).toFixed(5);
  const ox = (tex.offset?.x ?? 0).toFixed(5);
  const oy = (tex.offset?.y ?? 0).toFixed(5);
  const cx = (tex.center?.x ?? 0).toFixed(5);
  const cy = (tex.center?.y ?? 0).toFixed(5);
  const rot = (tex.rotation || 0).toFixed(5);
  return `${name}|${rx},${ry},${ox},${oy},${cx},${cy},${rot}`;
}

/**
 * Detecta si la geometría carece de UVs válidas, salen de rango o tienen solapamientos reales.
 */
export function hasOverlappingOrMissingUVs(geo, texCoord = 0) {
  if (!geo || !geo.attributes || !geo.attributes.position) return false;
  const uvAttr = (texCoord === 1 && geo.attributes.uv1) ? geo.attributes.uv1 : geo.attributes.uv;
  if (!uvAttr || uvAttr.count < 3) return true;

  const posAttr = geo.attributes.position;
  const pos = posAttr.array;
  const idx = geo.index ? geo.index.array : null;
  const tris = idx ? (idx.length / 3) | 0 : (posAttr.count / 3) | 0;
  if (!tris) return true;

  const uv = uvAttr.array;
  let totalArea = 0;
  let collapsedUvTris = 0;

  for (let t = 0; t < tris; t++) {
    const t3 = t * 3;
    const ia = idx ? idx[t3] : t3;
    const ib = idx ? idx[t3 + 1] : t3 + 1;
    const ic = idx ? idx[t3 + 2] : t3 + 2;
    const ua = uv[ia * 2], va = uv[ia * 2 + 1];
    const ub = uv[ib * 2], vb = uv[ib * 2 + 1];
    const uc = uv[ic * 2], vc = uv[ic * 2 + 1];

    if (
      !Number.isFinite(ua) || !Number.isFinite(va) ||
      !Number.isFinite(ub) || !Number.isFinite(vb) ||
      !Number.isFinite(uc) || !Number.isFinite(vc)
    ) {
      return true;
    }
    if (
      ua < -0.02 || ua > 1.02 || va < -0.02 || va > 1.02 ||
      ub < -0.02 || ub > 1.02 || vb < -0.02 || vb > 1.02 ||
      uc < -0.02 || uc > 1.02 || vc < -0.02 || vc > 1.02
    ) {
      return true;
    }

    const areaUv = Math.abs((ub - ua) * (vc - va) - (uc - ua) * (vb - va)) * 0.5;
    totalArea += areaUv;

    if (areaUv < 1e-9) {
      const pa = ia * 3, pb = ib * 3, pc = ic * 3;
      const e1x = pos[pb] - pos[pa], e1y = pos[pb + 1] - pos[pa + 1], e1z = pos[pb + 2] - pos[pa + 2];
      const e2x = pos[pc] - pos[pa], e2y = pos[pc + 1] - pos[pa + 1], e2z = pos[pc + 2] - pos[pa + 2];
      const cx = e1y * e2z - e1z * e2y;
      const cy = e1z * e2x - e1x * e2z;
      const cz = e1x * e2y - e1y * e2x;
      if (cx * cx + cy * cy + cz * cz > 1e-16) {
        collapsedUvTris++;
      }
    }
  }

  if (totalArea < 1e-5) return true;
  if (totalArea > 1.08) return true;
  if (collapsedUvTris > Math.max(2, Math.floor(tris * 0.05))) return true;

  // Comprobación rápida de solapamiento interior estricto en cuadrícula 128x128
  const gridN = 128;
  const occ = new Int32Array(gridN * gridN).fill(-1);
  let overlapCount = 0;

  for (let t = 0; t < tris; t++) {
    const t3 = t * 3;
    const ia = (idx ? idx[t3] : t3) * 2;
    const ib = (idx ? idx[t3 + 1] : t3 + 1) * 2;
    const ic = (idx ? idx[t3 + 2] : t3 + 2) * 2;
    const ua = uv[ia], va = uv[ia + 1];
    const ub = uv[ib], vb = uv[ib + 1];
    const uc = uv[ic], vc = uv[ic + 1];
    const u0x = ub - ua, u0y = vb - va;
    const u1x = uc - ua, u1y = vc - va;
    const det = u0x * u1y - u1x * u0y;
    if (Math.abs(det) < 1e-8) continue;
    const invDet = 1 / det;

    const minU = Math.min(ua, ub, uc), maxU = Math.max(ua, ub, uc);
    const minV = Math.min(va, vb, vc), maxV = Math.max(va, vb, vc);
    const x0 = Math.max(0, Math.floor(minU * gridN));
    const x1 = Math.min(gridN - 1, Math.floor(maxU * gridN));
    const y0 = Math.max(0, Math.floor(minV * gridN));
    const y1 = Math.min(gridN - 1, Math.floor(maxV * gridN));

    for (let py = y0; py <= y1; py++) {
      const pv = (py + 0.5) / gridN;
      const dy = pv - va;
      const row = py * gridN;
      for (let px = x0; px <= x1; px++) {
        const pu = (px + 0.5) / gridN;
        const dx = pu - ua;
        const w1 = (dx * u1y - u1x * dy) * invDet;
        const w2 = (u0x * dy - dx * u0y) * invDet;
        const w0 = 1 - w1 - w2;
        if (w0 > 0.06 && w1 > 0.06 && w2 > 0.06) {
          const cell = row + px;
          const prev = occ[cell];
          if (prev !== -1 && prev !== t) {
            overlapCount++;
            if (overlapCount > 2) return true;
          } else {
            occ[cell] = t;
          }
        }
      }
    }
  }

  return false;
}
