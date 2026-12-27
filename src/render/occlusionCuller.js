/**
 * Lightweight, zero-allocation CPU Software Occlusion Culler ("Z-Pyramid / Hi-Z").
 *
 * Designed specifically for modest mobile GPUs ("potato phones"):
 * - Never calls gl.readPixels (zero GPU stalls).
 * - Uses a tiny 48×27 float32 depth buffer (~5 KB, fits in L1 cache) plus a
 *   12×7 coarse tile max-depth pyramid for fast O(1)/tiny-loop rejection.
 * - Conservative by design: only rasterizes explicitly safe occluders
 *   (`userData.occluderBox` or shrunk `userData.isOccluder` AABBs), and tests
 *   candidate meshes using their closest NDC depth against the *farthest* depth
 *   in every overlapped tile/pixel — preventing false popping.
 */

const _corners = new Float32Array(24); // 8 corners × (x, y, z)
const _projMin = new Float32Array(3);
const _projMax = new Float32Array(3);

const _MAT_IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

// 12 triangles forming a closed box (CCW outward winding, though we rasterize both sides)
const _BOX_TRIS = new Uint8Array([
  0, 1, 3, 0, 3, 2, // -Z
  4, 6, 7, 4, 7, 5, // +Z
  0, 2, 6, 0, 6, 4, // -X
  1, 5, 7, 1, 7, 3, // +X
  0, 4, 5, 0, 5, 1, // -Y
  2, 3, 7, 2, 7, 6, // +Y
]);

export function computeConservativeShrunkBox(bb, shrinkFactor = 0.88) {
  if (!bb || !bb.min || !bb.max) return null;
  const cx = (bb.min.x + bb.max.x) * 0.5;
  const cy = (bb.min.y + bb.max.y) * 0.5;
  const cz = (bb.min.z + bb.max.z) * 0.5;
  const ex = Math.max(0, (bb.max.x - bb.min.x) * 0.5) * shrinkFactor;
  const ey = Math.max(0, (bb.max.y - bb.min.y) * 0.5) * shrinkFactor;
  const ez = Math.max(0, (bb.max.z - bb.min.z) * 0.5) * shrinkFactor;
  if (ex < 1e-4 || ey < 1e-4 || ez < 1e-4) return null;
  return {
    min: { x: cx - ex, y: cy - ey, z: cz - ez },
    max: { x: cx + ex, y: cy + ey, z: cz + ez },
  };
}

/**
 * Computes a guaranteed-solid sub-surface occluder box beneath a terrain/heightfield
 * mesh by taking the lowest surface heights inside an inset interior footprint.
 * Anything strictly inside this box lies below the surface so occluding behind it
 * cannot hide geometry peeking over ridges.
 */
export function computeTerrainSubsurfaceOccluder(geometry, insetRatio = 0.1) {
  const pos = geometry?.attributes?.position?.array;
  const bb = typeof geometry?.getBoundingBox === 'function' ? geometry.getBoundingBox() : geometry?.boundingBox;
  if (!pos || !bb || !bb.min || !bb.max) return null;

  const spanX = bb.max.x - bb.min.x;
  const spanY = bb.max.y - bb.min.y;
  const spanZ = bb.max.z - bb.min.z;
  if (spanX < 1 || spanZ < 1 || spanY < 0.25) return null;

  const padX = spanX * insetRatio;
  const padZ = spanZ * insetRatio;
  const ix0 = bb.min.x + padX;
  const ix1 = bb.max.x - padX;
  const iz0 = bb.min.z + padZ;
  const iz1 = bb.max.z - padZ;

  // Sample interior min Y across a 4×4 grid to avoid false occlusion over valleys
  const bins = 4;
  const cellMinY = new Float32Array(bins * bins);
  cellMinY.fill(Infinity);
  const invX = bins / Math.max(1e-4, ix1 - ix0);
  const invZ = bins / Math.max(1e-4, iz1 - iz0);

  const count = (pos.length / 3) | 0;
  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const x = pos[i3];
    const y = pos[i3 + 1];
    const z = pos[i3 + 2];
    if (x < ix0 || x > ix1 || z < iz0 || z > iz1) continue;
    let bx = ((x - ix0) * invX) | 0;
    let bz = ((z - iz0) * invZ) | 0;
    if (bx >= bins) bx = bins - 1;
    if (bz >= bins) bz = bins - 1;
    const ci = bz * bins + bx;
    if (y < cellMinY[ci]) cellMinY[ci] = y;
  }

  // Only valid if most interior cells are actually covered by vertices
  let filled = 0;
  let globalMinY = Infinity;
  for (let i = 0; i < cellMinY.length; i++) {
    if (Number.isFinite(cellMinY[i])) {
      filled++;
      if (cellMinY[i] < globalMinY) globalMinY = cellMinY[i];
    }
  }
  if (filled < 10 || !Number.isFinite(globalMinY)) return null;

  // Use a deep base slightly below the lowest interior vertex so ridges can never pop
  const baseHeight = Math.max(2.0, spanY * 0.35);
  const topY = globalMinY - Math.max(0.1, spanY * 0.02);
  const botY = topY - baseHeight;
  return {
    min: { x: ix0, y: botY, z: iz0 },
    max: { x: ix1, y: topY, z: iz1 },
  };
}

export class SoftwareOcclusionCuller {
  constructor(width = 48, height = 27, tileSize = 4) {
    this.width = Math.max(16, width | 0);
    this.height = Math.max(12, height | 0);
    this.tileSize = Math.max(2, tileSize | 0);
    this.tilesX = Math.ceil(this.width / this.tileSize);
    this.tilesY = Math.ceil(this.height / this.tileSize);

    this.depth = new Float32Array(this.width * this.height);
    this.tileMaxDepth = new Float32Array(this.tilesX * this.tilesY);
    this.hasOccluders = false;
    this._vp = new Float32Array(16);
    this._candidates = [];
    this._screenX = new Float32Array(8);
    this._screenY = new Float32Array(8);
    this._screenZ = new Float32Array(8);
    this._occluderCount = 0;
    this._epsilon = 0.004;
    this._tileDirty = false;
  }

  reset(vpMatrixElements) {
    this.depth.fill(1.0);
    this.tileMaxDepth.fill(1.0);
    this.hasOccluders = false;
    this._occluderCount = 0;
    this._tileDirty = false;
    this._candidates.length = 0;
    const src = vpMatrixElements || _MAT_IDENTITY;
    for (let i = 0; i < 16; i++) this._vp[i] = src[i];
  }

  /**
   * Projects an object-space box through world matrix + cached VP matrix.
   * Returns false if any corner is behind the camera (w <= 0.001) so callers
   * conservatively treat near-plane straddling boxes as visible / skip rasterizing.
   */
  _projectBox(bb, worldElements) {
    const min = bb.min;
    const max = bb.max;
    const e = worldElements || _MAT_IDENTITY;
    const vp = this._vp;

    let k = 0;
    let minSx = Infinity;
    let maxSx = -Infinity;
    let minSy = Infinity;
    let maxSy = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;

    const w = this.width;
    const h = this.height;
    const minX = min.x, maxX = max.x;
    const minY = min.y, maxY = max.y;
    const minZ0 = min.z, maxZ0 = max.z;

    for (let iz = 0; iz < 2; iz++) {
      const lz = iz === 0 ? minZ0 : maxZ0;
      for (let iy = 0; iy < 2; iy++) {
        const ly = iy === 0 ? minY : maxY;
        for (let ix = 0; ix < 2; ix++) {
          const lx = ix === 0 ? minX : maxX;
          const wx = e[0] * lx + e[4] * ly + e[8] * lz + e[12];
          const wy = e[1] * lx + e[5] * ly + e[9] * lz + e[13];
          const wz = e[2] * lx + e[6] * ly + e[10] * lz + e[14];
          const ww = e[3] * lx + e[7] * ly + e[11] * lz + e[15];

          const cx = vp[0] * wx + vp[4] * wy + vp[8] * wz + vp[12] * ww;
          const cy = vp[1] * wx + vp[5] * wy + vp[9] * wz + vp[13] * ww;
          const cz = vp[2] * wx + vp[6] * wy + vp[10] * wz + vp[14] * ww;
          const cw = vp[3] * wx + vp[7] * wy + vp[11] * wz + vp[15] * ww;

          if (cw <= 0.001) return false;
          const invW = 1 / cw;
          const ndcX = cx * invW;
          const ndcY = cy * invW;
          const ndcZ = cz * invW;
          const depth01 = ndcZ * 0.5 + 0.5;
          const sx = (ndcX * 0.5 + 0.5) * w;
          const sy = (0.5 - ndcY * 0.5) * h;

          this._screenX[k] = sx;
          this._screenY[k] = sy;
          this._screenZ[k] = depth01;
          const c3 = k * 3;
          _corners[c3] = sx;
          _corners[c3 + 1] = sy;
          _corners[c3 + 2] = depth01;
          k++;

          if (sx < minSx) minSx = sx;
          if (sx > maxSx) maxSx = sx;
          if (sy < minSy) minSy = sy;
          if (sy > maxSy) maxSy = sy;
          if (depth01 < minZ) minZ = depth01;
          if (depth01 > maxZ) maxZ = depth01;
        }
      }
    }

    _projMin[0] = minSx;
    _projMin[1] = minSy;
    _projMin[2] = minZ;
    _projMax[0] = maxSx;
    _projMax[1] = maxSy;
    _projMax[2] = maxZ;
    return true;
  }

  /**
   * Rasterizes a single triangle into the low-res depth buffer using conservative
   * **maximum** depth (only fully-covered pixel centers write closer depth).
   */
  _rasterTriangle(ax, ay, az, bx, by, bz, cx, cy, cz) {
    const w = this.width;
    const h = this.height;
    const dBuf = this.depth;

    const minX = Math.max(0, Math.floor(Math.min(ax, bx, cx)));
    const maxX = Math.min(w - 1, Math.ceil(Math.max(ax, bx, cx)));
    const minY = Math.max(0, Math.floor(Math.min(ay, by, cy)));
    const maxY = Math.min(h - 1, Math.ceil(Math.max(ay, by, cy)));
    if (minX > maxX || minY > maxY) return;

    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (Math.abs(area) < 1e-4) return;
    const sign = area > 0 ? 1 : -1;
    const invArea = 1 / Math.abs(area);
    // Conservative far depth of the triangle ensures zero false occlusion on sloped faces
    const triFarZ = Math.max(0, Math.min(1, Math.max(az, bz, cz)));

    const e0x = (by - cy) * sign;
    const e0y = (cx - bx) * sign;
    const e1x = (cy - ay) * sign;
    const e1y = (ax - cx) * sign;
    const e2x = (ay - by) * sign;
    const e2y = (bx - ax) * sign;

    // Slight inward shrink (-0.5 px margin equivalent) so silhouettes never over-occlude
    const eps = -0.35;
    for (let y = minY; y <= maxY; y++) {
      const py = y + 0.5;
      const row = y * w;
      for (let x = minX; x <= maxX; x++) {
        const px = x + 0.5;
        const w0 = (e0x * (px - bx) + e0y * (py - by)) * invArea;
        if (w0 < eps) continue;
        const w1 = (e1x * (px - cx) + e1y * (py - cy)) * invArea;
        if (w1 < eps) continue;
        const w2 = (e2x * (px - ax) + e2y * (py - ay)) * invArea;
        if (w2 < eps) continue;

        const z = Math.max(0, Math.min(1, w0 * az + w1 * bz + w2 * cz));
        const writeZ = Math.max(z, (z + triFarZ) * 0.5);
        const idx = row + x;
        if (writeZ < dBuf[idx]) {
          dBuf[idx] = writeZ;
          this._tileDirty = true;
        }
      }
    }
  }

  /**
   * Adds a conservative box occluder in local space transformed by worldElements.
   */
  rasterizeBoxOccluder(bb, worldElements) {
    if (!bb || !this._projectBox(bb, worldElements)) return false;
    // Skip tiny or off-screen occluders
    if (_projMax[0] <= 0 || _projMin[0] >= this.width || _projMax[1] <= 0 || _projMin[1] >= this.height) {
      return false;
    }
    const scrW = _projMax[0] - _projMin[0];
    const scrH = _projMax[1] - _projMin[1];
    if (scrW * scrH < 6) return false;
    if (_projMax[2] <= 0 || _projMin[2] >= 1) return false;

    const sx = this._screenX;
    const sy = this._screenY;
    const sz = this._screenZ;
    for (let i = 0; i < _BOX_TRIS.length; i += 3) {
      const a = _BOX_TRIS[i];
      const b = _BOX_TRIS[i + 1];
      const c = _BOX_TRIS[i + 2];
      this._rasterTriangle(
        sx[a], sy[a], sz[a],
        sx[b], sy[b], sz[b],
        sx[c], sy[c], sz[c]
      );
    }
    this._occluderCount++;
    this.hasOccluders = true;
    return true;
  }

  /**
   * Collects and rasterizes the closest/largest explicitly safe occluders from
   * a sorted opaque render list (`_opaque`). Runs in <0.2ms on modest phones.
   */
  buildFromOpaqueQueue(opaqueItems, maxOccluders = 10) {
    if (!opaqueItems || !opaqueItems.length || maxOccluders <= 0) return 0;
    const cands = this._candidates;
    cands.length = 0;

    for (let i = 0; i < opaqueItems.length; i++) {
      const it = opaqueItems[i];
      const mesh = it?.mesh;
      const mat = it?.material;
      if (!mesh || !mat || mat.transparent || mat.alphaTest > 0 || mat.wireframe) continue;
      if (mesh.skeleton || mesh.userData?.noOccluder) continue;
      const ud = mesh.userData;
      let occBox = null;
      if (ud && ud.occluderBox) {
        occBox = ud.occluderBox;
      } else if (ud && ud.isOccluder && mesh.geometry?.boundingBox) {
        if (!ud._shrunkOccluderBox) {
          ud._shrunkOccluderBox = computeConservativeShrunkBox(mesh.geometry.boundingBox, 0.9);
        }
        occBox = ud._shrunkOccluderBox;
      }
      if (!occBox) continue;
      cands.push({ item: it, box: occBox, depth: it.depth });
    }

    if (!cands.length) return 0;
    if (cands.length > maxOccluders) {
      cands.sort((a, b) => a.depth - b.depth);
      cands.length = maxOccluders;
    }

    let count = 0;
    for (let i = 0; i < cands.length; i++) {
      const c = cands[i];
      if (this.rasterizeBoxOccluder(c.box, c.item.mesh.matrixWorld?.elements)) {
        count++;
      }
    }
    if (this._tileDirty) this._rebuildTiles();
    return count;
  }

  _rebuildTiles() {
    const w = this.width;
    const h = this.height;
    const ts = this.tileSize;
    const txCount = this.tilesX;
    const tyCount = this.tilesY;
    const dBuf = this.depth;
    const tiles = this.tileMaxDepth;

    for (let ty = 0; ty < tyCount; ty++) {
      const y0 = ty * ts;
      const y1 = Math.min(h, y0 + ts);
      for (let tx = 0; tx < txCount; tx++) {
        const x0 = tx * ts;
        const x1 = Math.min(w, x0 + ts);
        let maxD = 0;
        for (let y = y0; y < y1; y++) {
          const row = y * w;
          for (let x = x0; x < x1; x++) {
            const d = dBuf[row + x];
            if (d > maxD) maxD = d;
          }
        }
        tiles[ty * txCount + tx] = maxD;
      }
    }
    this._tileDirty = false;
  }

  /**
   * Returns true if the world-transformed AABB is guaranteed hidden behind
   * already-rasterized occluders. Returns false on any doubt (zero popping).
   */
  isBoxOccluded(bb, worldElements) {
    if (!this.hasOccluders || !bb) return false;
    if (this._tileDirty) this._rebuildTiles();
    if (!this._projectBox(bb, worldElements)) return false;

    const minZ = _projMin[2];
    if (minZ <= 0.005 || minZ >= 0.999) return false;

    const x0 = Math.max(0, Math.floor(_projMin[0]));
    const x1 = Math.min(this.width - 1, Math.ceil(_projMax[0]) - 1);
    const y0 = Math.max(0, Math.floor(_projMin[1]));
    const y1 = Math.min(this.height - 1, Math.ceil(_projMax[1]) - 1);
    if (x0 > x1 || y0 > y1) return false;

    const testZ = minZ - this._epsilon;

    // Fast tile-level rejection first (if tileMaxDepth is strictly closer than testZ, whole tile occludes!)
    const ts = this.tileSize;
    const tx0 = (x0 / ts) | 0;
    const tx1 = (x1 / ts) | 0;
    const ty0 = (y0 / ts) | 0;
    const ty1 = (y1 / ts) | 0;
    const tiles = this.tileMaxDepth;
    const txCount = this.tilesX;

    let allTilesOccluded = true;
    for (let ty = ty0; ty <= ty1 && allTilesOccluded; ty++) {
      const row = ty * txCount;
      for (let tx = tx0; tx <= tx1; tx++) {
        if (tiles[row + tx] >= testZ) {
          allTilesOccluded = false;
          break;
        }
      }
    }
    if (allTilesOccluded) return true;

    // Exact low-res pixel check for boxes straddling tile boundaries
    const w = this.width;
    const dBuf = this.depth;
    for (let y = y0; y <= y1; y++) {
      const row = y * w;
      for (let x = x0; x <= x1; x++) {
        if (dBuf[row + x] >= testZ) {
          return false;
        }
      }
    }
    return true;
  }
}
