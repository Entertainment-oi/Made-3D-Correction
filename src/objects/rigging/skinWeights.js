import { BufferAttribute } from '../../geometry/BufferAttribute.js';
import { prepareSculptGeometry } from '../../sculpt/Sculptor.js';
import { Skeleton } from '../Skeleton.js';
import { SkinnedMesh } from '../SkinnedMesh.js';
import {
  _vA,
  clamp,
  getBoneTipWorld,
  hasChildBone,
  isRigMesh,
  pointSegmentDistanceSq3D,
  replaceObjectInHierarchy,
} from './rigMath.js';

function getBoneSideTag(bone) {
  if (!bone) return '';
  const uSide = bone.userData?.side;
  if (uSide === 'L' || uSide === 'R') return uSide;
  const name = typeof bone.name === 'string' ? bone.name : '';
  if (!name) return '';
  if (/(?:^|[._:\-\s])(L|Left|Izq)(?:$|[._:\-\s])/i.test(name) || /^left(?=[A-Z0-9_.\-\s]|$)/i.test(name)) {
    return 'L';
  }
  if (/(?:^|[._:\-\s])(R|Right|Der)(?:$|[._:\-\s])/i.test(name) || /^right(?=[A-Z0-9_.\-\s]|$)/i.test(name)) {
    return 'R';
  }
  return '';
}

function buildBoneHopMatrix(bones) {
  const n = bones.length;
  const indexMap = new Map();
  const adj = new Array(n);
  for (let i = 0; i < n; i++) {
    indexMap.set(bones[i], i);
    adj[i] = [];
  }
  for (let i = 0; i < n; i++) {
    const p = bones[i]?.parent;
    if (p && p.isBone) {
      const pi = indexMap.get(p);
      if (pi !== undefined && pi !== i) {
        adj[i].push(pi);
        adj[pi].push(i);
      }
    }
  }
  const dist = new Uint16Array(n * n);
  dist.fill(0xffff);
  const queue = new Int32Array(n);
  for (let src = 0; src < n; src++) {
    let head = 0;
    let tail = 0;
    dist[src * n + src] = 0;
    queue[tail++] = src;
    while (head < tail) {
      const u = queue[head++];
      const dNext = dist[src * n + u] + 1;
      const neighbors = adj[u];
      for (let k = 0; k < neighbors.length; k++) {
        const v = neighbors[k];
        if (dist[src * n + v] === 0xffff) {
          dist[src * n + v] = dNext;
          queue[tail++] = v;
        }
      }
    }
  }
  return dist;
}

/**
 * Calcula pesos automáticos (`skinIndex`, `skinWeight` de 4 componentes) para una geometría
 * a partir de una lista de huesos usando margen Voronoi en distancia al cuadrado adaptativo a escala,
 * afinidad jerárquica/lateral (evita fugas entre extremidades opuestas o torso/brazos) y suavizado topológico.
 */
export function computeAutoSkinWeights(geo, meshWorldMatrix, bones, options = {}) {
  const posAttr = geo?.attributes?.position;
  const count = posAttr ? posAttr.count : 0;
  const pos = posAttr ? posAttr.array : null;
  const skinIndex = new Float32Array(count * 4);
  const skinWeight = new Float32Array(count * 4);

  if (!pos || !count || !bones || !bones.length) return { skinIndex, skinWeight };

  const sigmaRatio = options.sigmaRatio ?? 0.16;
  const cutoff = options.cutoff ?? 0.015;
  const useTopoAffinity = options.topologyPenalty !== false && bones.length > 2;

  const segs = [];
  const positiveLens = [];
  for (let bi = 0; bi < bones.length; bi++) {
    const b = bones[bi];
    b.updateWorldMatrix(true, false);
    const e = b.matrixWorld.elements;
    const ax = e[12], ay = e[13], az = e[14];
    const hasChild = hasChildBone(b);
    const subSegs = [];
    let maxLen = 0;

    if (b.length > 1e-5) {
      const tail = getBoneTipWorld(b, 'tail', _vA);
      const len = Math.hypot(tail.x - ax, tail.y - ay, tail.z - az);
      subSegs.push({ ax, ay, az, bx: tail.x, by: tail.y, bz: tail.z, len });
      if (len > maxLen) maxLen = len;
    } else if (hasChild) {
      const bIsIkSpine = b.userData?.rigType === 'ik' && b.userData?.ikRole === 'spine';
      const spineChildren = bIsIkSpine
        ? b.children.filter((c) => c && c.isBone && c.visible !== false && (c.userData?.ikRole === 'spine' || c.userData?.ikRole === 'head'))
        : null;
      const iterChildren = spineChildren && spineChildren.length ? spineChildren : b.children;
      for (const c of iterChildren) {
        if (!c || !c.isBone || c.visible === false) continue;
        c.updateWorldMatrix(true, false);
        const ce = c.matrixWorld.elements;
        const cIsLeaf = !hasChildBone(c) && c.length <= 1e-5;
        const tEnd = cIsLeaf ? 0.58 : 0.9;
        const bx = ax + (ce[12] - ax) * tEnd;
        const by = ay + (ce[13] - ay) * tEnd;
        const bz = az + (ce[14] - az) * tEnd;
        const len = Math.hypot(bx - ax, by - ay, bz - az);
        subSegs.push({ ax, ay, az, bx, by, bz, len });
        if (len > maxLen) maxLen = len;
      }
      if (!subSegs.length) {
        subSegs.push({ ax, ay, az, bx: ax, by: ay, bz: az, len: 0 });
      }
    } else {
      subSegs.push({ ax, ay, az, bx: ax, by: ay, bz: az, len: 0 });
    }

    const skip = maxLen <= 1e-5 && hasChild && bones.length > 1;
    if (!skip && maxLen > 1e-5) positiveLens.push(maxLen);
    segs.push({ subSegs, len: maxLen, skip });
  }

  let medianLen = 0.5;
  if (positiveLens.length > 0) {
    positiveLens.sort((a, b) => a - b);
    medianLen = positiveLens[positiveLens.length >> 1];
  }
  const minSigma = options.minSigma ?? clamp(medianLen * 0.06, 0.002, 0.03);
  const maxSigma = options.maxSigma ?? Math.max(0.24, medianLen * 0.48);

  const activeSegs = [];
  for (let bi = 0; bi < segs.length; bi++) {
    if (!segs[bi].skip) activeSegs.push(bi);
  }
  if (!activeSegs.length) activeSegs.push(0);

  const boneSides = useTopoAffinity ? bones.map(getBoneSideTag) : null;
  const boneHops = useTopoAffinity ? buildBoneHopMatrix(bones) : null;
  const boneChains = useTopoAffinity ? bones.map((b) => (b?.userData?.rigType === 'ik' ? (b.userData.ikChainId || '') : '')) : null;
  const boneIsIk = useTopoAffinity ? bones.map((b) => Boolean(b?.userData?.rigType === 'ik')) : null;
  const nBones = bones.length;

  const we = meshWorldMatrix.elements;
  const d2Arr = new Float64Array(segs.length);
  const segLens = new Float64Array(segs.length);
  const topIdx = new Int32Array(4);
  const topScore = new Float32Array(4);

  for (let v = 0; v < count; v++) {
    const o = v * 3;
    const lx = pos[o], ly = pos[o + 1], lz = pos[o + 2];
    const wx = we[0] * lx + we[4] * ly + we[8] * lz + we[12];
    const wy = we[1] * lx + we[5] * ly + we[9] * lz + we[13];
    const wz = we[2] * lx + we[6] * ly + we[10] * lz + we[14];

    let minIdx = activeSegs[0];
    let minD2 = Infinity;
    for (let k = 0; k < activeSegs.length; k++) {
      const bi = activeSegs[k];
      const subSegs = segs[bi].subSegs;
      let bestSubD2 = Infinity;
      let bestSubLen = segs[bi].len;
      for (let si = 0; si < subSegs.length; si++) {
        const s = subSegs[si];
        const d2 = pointSegmentDistanceSq3D(wx, wy, wz, s.ax, s.ay, s.az, s.bx, s.by, s.bz);
        if (d2 < bestSubD2) {
          bestSubD2 = d2;
          bestSubLen = s.len;
        }
      }
      d2Arr[bi] = bestSubD2;
      segLens[bi] = bestSubLen;
      if (bestSubD2 < minD2) {
        minD2 = bestSubD2;
        minIdx = bi;
      }
    }

    const minLen = segLens[minIdx];
    const minSide = boneSides ? boneSides[minIdx] : '';
    const minChain = boneChains ? boneChains[minIdx] : '';
    const minIsIk = boneIsIk ? boneIsIk[minIdx] : false;
    const minHopRow = boneHops ? minIdx * nBones : 0;
    topIdx.fill(0);
    topScore.fill(0);

    for (let k = 0; k < activeSegs.length; k++) {
      const bi = activeSegs[k];
      const diff = Math.max(0, d2Arr[bi] - minD2);
      let score = 1;
      if (bi !== minIdx) {
        const sLen = segLens[bi];
        const baseLen = minLen > 1e-4 && sLen > 1e-4
          ? Math.min(minLen, sLen)
          : Math.max(minLen, sLen, medianLen * 0.24, 0.04);
        let sigma = clamp(baseLen * sigmaRatio, minSigma, maxSigma);
        let penalty = 1;
        if (useTopoAffinity) {
          const bSide = boneSides[bi];
          const bChain = boneChains[bi];
          const bIsIk = boneIsIk[bi];
          const hop = boneHops[minHopRow + bi];
          if (minChain && bChain && minChain !== bChain) {
            penalty = 14.0;
          } else if (minSide && bSide && minSide !== bSide) {
            penalty = 4.2;
          } else if (minIsIk && bIsIk && Boolean(minChain) !== Boolean(bChain)) {
            // Frontera entre torso y extremidad IK: transición suave solo en la articulación directa (hop=1)
            if (hop <= 1) {
              penalty = 1.65;
              sigma *= 0.78;
            } else {
              penalty = 7.5;
            }
          } else {
            if (hop <= 1) penalty = 1;
            else if (hop === 2) penalty = 1.3;
            else penalty = 2.4;
          }
        }
        score = Math.exp(-(diff * penalty) / (2 * sigma * sigma));
        if (score < cutoff) continue;
      }

      if (score > topScore[3]) {
        let posSlot = 3;
        while (posSlot > 0 && score > topScore[posSlot - 1]) {
          topScore[posSlot] = topScore[posSlot - 1];
          topIdx[posSlot] = topIdx[posSlot - 1];
          posSlot--;
        }
        topScore[posSlot] = score;
        topIdx[posSlot] = bi;
      }
    }

    const sum = topScore[0] + topScore[1] + topScore[2] + topScore[3];
    const b4 = v * 4;
    if (sum > 1e-12) {
      for (let k = 0; k < 4; k++) {
        skinIndex[b4 + k] = topScore[k] > 0 ? topIdx[k] : 0;
        skinWeight[b4 + k] = topScore[k] / sum;
      }
    } else {
      skinIndex[b4] = minIdx;
      skinWeight[b4] = 1;
    }
  }

  const smoothPasses = bones.length > 2 ? Math.max(0, Math.min(3, options.smoothPasses ?? 1)) : 0;
  if (smoothPasses > 0 && count >= 3) {
    const topo = prepareSculptGeometry(geo);
    if (topo && topo.W > 0) {
      const { W, weldOffsets, weldMembers, adjOffsets, adjNeighbors } = topo;
      const smoothAlpha = clamp(options.smoothAlpha ?? 0.24, 0, 0.85);
      const bIds = [];
      const bCur = [];
      const bAvg = [];
      const bBlend = [];
      const addEntry = (id, curAdd, avgAdd) => {
        for (let i = 0; i < bIds.length; i++) {
          if (bIds[i] === id) {
            bCur[i] += curAdd;
            bAvg[i] += avgAdd;
            return;
          }
        }
        bIds.push(id);
        bCur.push(curAdd);
        bAvg.push(avgAdd);
      };

      for (let pass = 0; pass < smoothPasses; pass++) {
        const prevIdx = skinIndex.slice();
        const prevWt = skinWeight.slice();
        for (let w = 0; w < W; w++) {
          const rep = weldMembers[weldOffsets[w]];
          const adjStart = adjOffsets[w];
          const adjEnd = adjOffsets[w + 1];
          const deg = adjEnd - adjStart;
          if (deg <= 0) continue;

          bIds.length = 0;
          bCur.length = 0;
          bAvg.length = 0;

          const rb4 = rep * 4;
          for (let j = 0; j < 4; j++) {
            const cw = prevWt[rb4 + j];
            if (!(cw > 1e-6)) continue;
            const bi = Math.round(prevIdx[rb4 + j]) | 0;
            if (bi >= 0 && bi < nBones) addEntry(bi, cw, 0);
          }

          let avgSum = 0;
          const invDeg = 1 / deg;
          for (let a = adjStart; a < adjEnd; a++) {
            const nRep = weldMembers[weldOffsets[adjNeighbors[a]]];
            const nb4 = nRep * 4;
            for (let j = 0; j < 4; j++) {
              const nwVal = prevWt[nb4 + j];
              if (!(nwVal > 1e-6)) continue;
              const bi = Math.round(prevIdx[nb4 + j]) | 0;
              if (bi >= 0 && bi < nBones) {
                const c = nwVal * invDeg;
                addEntry(bi, 0, c);
                avgSum += c;
              }
            }
          }
          if (avgSum <= 1e-6) continue;
          const normAvg = 1 / avgSum;

          bBlend.length = bIds.length;
          for (let i = 0; i < bIds.length; i++) {
            bBlend[i] = bCur[i] * (1 - smoothAlpha) + (bAvg[i] * normAvg) * smoothAlpha;
          }
          for (let i = 0; i < bIds.length - 1; i++) {
            for (let j = i + 1; j < bIds.length; j++) {
              if (bBlend[j] > bBlend[i]) {
                const tb = bBlend[i]; bBlend[i] = bBlend[j]; bBlend[j] = tb;
                const ti = bIds[i]; bIds[i] = bIds[j]; bIds[j] = ti;
              }
            }
          }

          const keep = Math.min(4, bIds.length);
          let keepSum = 0;
          for (let i = 0; i < keep; i++) {
            if (bBlend[i] > 1e-5) keepSum += bBlend[i];
          }
          if (keepSum <= 1e-6) continue;

          const start = weldOffsets[w];
          const end = weldOffsets[w + 1];
          for (let k = start; k < end; k++) {
            const b4 = weldMembers[k] * 4;
            for (let j = 0; j < 4; j++) {
              if (j < keep && bBlend[j] > 1e-5) {
                skinIndex[b4 + j] = bIds[j];
                skinWeight[b4 + j] = bBlend[j] / keepSum;
              } else {
                skinIndex[b4 + j] = 0;
                skinWeight[b4 + j] = 0;
              }
            }
          }
        }
      }
    }
  }

  return { skinIndex, skinWeight };
}

/**
 * Convierte un peso `[0..1]` a color RGB del mapa de calor (sin influencia = gris).
 */
export function weightToHeatRgb(w, out, offset = 0) {
  if (!(w > 0.001)) {
    out[offset] = 0.14;
    out[offset + 1] = 0.16;
    out[offset + 2] = 0.20;
    return out;
  }
  const t = clamp(w, 0, 1);
  let r, g, b;
  if (t < 0.25) {
    const k = t / 0.25;
    r = 0.1 + (0.06 - 0.1) * k;
    g = 0.28 + (0.8 - 0.28) * k;
    b = 0.94;
  } else if (t < 0.5) {
    const k = (t - 0.25) / 0.25;
    r = 0.06 + (0.16 - 0.06) * k;
    g = 0.8 + (0.86 - 0.8) * k;
    b = 0.94 + (0.32 - 0.94) * k;
  } else if (t < 0.75) {
    const k = (t - 0.5) / 0.25;
    r = 0.16 + (0.98 - 0.16) * k;
    g = 0.86 + (0.84 - 0.86) * k;
    b = 0.32 + (0.12 - 0.32) * k;
  } else {
    const k = (t - 0.75) / 0.25;
    r = 0.98 + (0.96 - 0.98) * k;
    g = 0.84 + (0.16 - 0.84) * k;
    b = 0.12 + (0.14 - 0.12) * k;
  }
  out[offset] = r;
  out[offset + 1] = g;
  out[offset + 2] = b;
  return out;
}

function getBoneWeightForVertex(si, sw, vertexIndex, boneIndex) {
  const b4 = vertexIndex * 4;
  let total = 0;
  for (let j = 0; j < 4; j++) {
    const w = sw[b4 + j];
    const bi = Math.round(si[b4 + j]) | 0;
    if (Number.isFinite(w) && w > 0 && bi === boneIndex) {
      total += w;
    }
  }
  return total;
}

/**
 * Actualiza el atributo `color` de la geometría de un `SkinnedMesh` para mostrar el mapa
 * de calor de influencias del hueso indicado.
 */
export function updateMeshWeightHeatmap(skMesh, bone, options = {}) {
  if (!skMesh || !skMesh.geometry || !skMesh.skeleton) return false;
  const geo = skMesh.geometry;
  const pos = geo.attributes.position;
  const si = geo.attributes.skinIndex?.array;
  const sw = geo.attributes.skinWeight?.array;
  if (!pos || !si || !sw) return false;

  const boneIndex = skMesh.skeleton.bones.indexOf(bone);
  const vCount = pos.count;
  let colorAttr = geo.attributes.color;
  let created = false;
  if (!colorAttr || colorAttr.itemSize !== 3 || colorAttr.count !== vCount) {
    colorAttr = new BufferAttribute(new Float32Array(vCount * 3), 3);
    geo.attributes.color = colorAttr;
    created = true;
  }
  const arr = colorAttr.array;
  let dirty = created || Boolean(options.force);

  for (let v = 0; v < vCount; v++) {
    const o = v * 3;
    const r0 = arr[o], g0 = arr[o + 1], b0 = arr[o + 2];
    const w = boneIndex >= 0 ? getBoneWeightForVertex(si, sw, v, boneIndex) : 0;
    weightToHeatRgb(w, arr, o);
    if (!dirty && (Math.abs(arr[o] - r0) > 1e-6 || Math.abs(arr[o + 1] - g0) > 1e-6 || Math.abs(arr[o + 2] - b0) > 1e-6)) {
      dirty = true;
    }
  }
  if (dirty) colorAttr.needsUpdate = true;
  return true;
}

function boneHasWeights(sm, bone) {
  const bones = sm?.skeleton?.bones;
  const geo = sm?.geometry;
  const pos = geo?.attributes?.position;
  const si = geo?.attributes?.skinIndex?.array;
  const sw = geo?.attributes?.skinWeight?.array;
  if (!bones || !pos || !si || !sw) return false;
  const boneIndex = bones.indexOf(bone);
  if (boneIndex < 0) return false;
  for (let v = 0; v < pos.count; v++) {
    if (getBoneWeightForVertex(si, sw, v, boneIndex) > 1e-5) return true;
  }
  return false;
}

/**
 * Devuelve el primer hueso con influencias reales (> 0) en las mallas con skinning.
 * Si `preferredBone` ya tiene pesos, lo respeta.
 */
export function findFirstWeightedBone(skinnedMeshes = [], preferredBone = null) {
  const meshes = Array.isArray(skinnedMeshes) ? skinnedMeshes : (skinnedMeshes ? [skinnedMeshes] : []);
  if (preferredBone && meshes.some((sm) => boneHasWeights(sm, preferredBone))) {
    return preferredBone;
  }
  for (const sm of meshes) {
    const bones = sm?.skeleton?.bones;
    const geo = sm?.geometry;
    const pos = geo?.attributes?.position;
    const si = geo?.attributes?.skinIndex?.array;
    const sw = geo?.attributes?.skinWeight?.array;
    if (!bones?.length || !pos || !si || !sw) continue;
    const totals = new Float64Array(bones.length);
    const vCount = pos.count;
    for (let v = 0; v < vCount; v++) {
      const b4 = v * 4;
      for (let j = 0; j < 4; j++) {
        const w = sw[b4 + j];
        const bi = Math.round(si[b4 + j]) | 0;
        if (Number.isFinite(w) && w > 1e-5 && bi >= 0 && bi < bones.length) {
          totals[bi] += w;
        }
      }
    }
    for (let i = 0; i < bones.length; i++) {
      if (bones[i] && totals[i] > 1e-5) return bones[i];
    }
  }
  return (preferredBone && meshes.some((sm) => sm?.skeleton?.bones?.includes(preferredBone)) ? preferredBone : null)
    || meshes[0]?.skeleton?.bones?.[0]
    || null;
}

export const RIG_STRENGTH_MIN = 0.005;
export const RIG_STRENGTH_MAX = 1.0;

export function rigSliderToStrength(sliderValue) {
  const num = Number(sliderValue);
  const t = Number.isFinite(num) ? Math.max(0, Math.min(1, num)) : 0;
  const raw = RIG_STRENGTH_MIN + (RIG_STRENGTH_MAX - RIG_STRENGTH_MIN) * (t * t);
  return Math.round(raw * 1000) / 1000;
}

export function rigStrengthToSlider(strength) {
  const num = Number(strength);
  if (!Number.isFinite(num)) return 0.443;
  const clamped = Math.max(RIG_STRENGTH_MIN, Math.min(RIG_STRENGTH_MAX, num));
  const norm = (clamped - RIG_STRENGTH_MIN) / (RIG_STRENGTH_MAX - RIG_STRENGTH_MIN);
  return Math.sqrt(norm);
}

export function formatRigStrength(strength) {
  const num = Number(strength);
  const clamped = Number.isFinite(num)
    ? Math.max(0.001, Math.min(RIG_STRENGTH_MAX, num))
    : RIG_STRENGTH_MIN;
  return clamped < 0.1 ? clamped.toFixed(3) : clamped.toFixed(2);
}

function buildLockedBoneIndexSet(bones, lockedBones) {
  const lockedIdxSet = new Set();
  if (!lockedBones || !bones?.length) return lockedIdxSet;
  for (const item of lockedBones) {
    if (typeof item === 'number' && Number.isInteger(item) && item >= 0 && item < bones.length) {
      lockedIdxSet.add(item);
    } else if (item && bones.includes(item)) {
      const idx = bones.indexOf(item);
      if (idx >= 0) lockedIdxSet.add(idx);
    }
  }
  return lockedIdxSet;
}

/**
 * Muestra el peso del hueso indicado en el vértice más cercano a `hitPoint`.
 */
export function sampleVertexBoneWeight(skMesh, hitPoint, bone, options = {}) {
  if (!skMesh || !skMesh.geometry || !skMesh.skeleton || !hitPoint || !bone) return 0;
  const bones = skMesh.skeleton.bones || [];
  const boneIndex = bones.indexOf(bone);
  if (boneIndex < 0) return 0;

  const geo = skMesh.geometry;
  const posAttr = geo.attributes.position;
  const siAttr = geo.attributes.skinIndex;
  const swAttr = geo.attributes.skinWeight;
  if (!posAttr || !siAttr || !swAttr || !posAttr.count) return 0;

  const vCount = posAttr.count;
  let worldPos;
  if (options.worldPos && options.worldPos.length >= vCount * 3) {
    worldPos = options.worldPos;
  } else {
    for (let i = 0; i < bones.length; i++) {
      bones[i]?.updateWorldMatrix(true, false);
    }
    skMesh.skeleton.update();
    if (!skMesh._world || skMesh._world.length < vCount * 3) {
      skMesh._world = new Float32Array(vCount * 3);
    }
    const sk = skMesh.skeleton;
    const bm = sk.boneMatrices;
    const bmLen = bm ? bm.length : 0;
    const be = skMesh.bindMatrix.elements;
    let dirty = skMesh._worldSkeleton !== sk || skMesh._worldCount !== vCount || skMesh._worldPosAttr !== posAttr || skMesh._worldPosVer !== posAttr.version || !skMesh._worldBindMat || !skMesh._worldBoneMats || skMesh._worldBoneMats.length !== bmLen;
    if (!dirty) {
      for (let i = 0; i < 16; i++) {
        if (skMesh._worldBindMat[i] !== be[i]) { dirty = true; break; }
      }
    }
    if (!dirty && bmLen > 0) {
      for (let i = 0; i < bmLen; i++) {
        if (skMesh._worldBoneMats[i] !== bm[i]) { dirty = true; break; }
      }
    }
    if (dirty) {
      skMesh.computeSkinnedWorld(skMesh._world, vCount);
      skMesh._worldSkeleton = sk;
      skMesh._worldCount = vCount;
      skMesh._worldPosAttr = posAttr;
      skMesh._worldPosVer = posAttr.version;
      skMesh._worldVersion = sk.version;
      if (!skMesh._worldBindMat) skMesh._worldBindMat = new Float32Array(16);
      skMesh._worldBindMat.set(be);
      if (bmLen > 0) {
        if (!skMesh._worldBoneMats || skMesh._worldBoneMats.length !== bmLen) {
          skMesh._worldBoneMats = new Float32Array(bmLen);
        }
        skMesh._worldBoneMats.set(bm);
      }
    }
    worldPos = skMesh._world;
  }

  let bestV = 0;
  let bestD2 = Infinity;
  const hx = hitPoint.x, hy = hitPoint.y, hz = hitPoint.z;
  for (let v = 0; v < vCount; v++) {
    const o = v * 3;
    const dx = worldPos[o] - hx;
    const dy = worldPos[o + 1] - hy;
    const dz = worldPos[o + 2] - hz;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 < bestD2) {
      bestD2 = d2;
      bestV = v;
    }
  }
  return clamp(getBoneWeightForVertex(siAttr.array, swAttr.array, bestV, boneIndex), 0, 1);
}

/**
 * Elimina influencias débiles debajo de `threshold` respetando huesos bloqueados y manteniendo
 * al menos una influencia por vértice.
 */
export function pruneMeshSkinWeights(skMesh, { threshold = 0.02, bone = null, lockedBones = null } = {}) {
  if (!skMesh || !skMesh.geometry || !skMesh.skeleton) {
    return { changed: false, prunedVertices: 0, beforeIdx: null, beforeWt: null, afterIdx: null, afterWt: null };
  }
  const geo = skMesh.geometry;
  const posAttr = geo.attributes.position;
  const siAttr = geo.attributes.skinIndex;
  const swAttr = geo.attributes.skinWeight;
  const bones = skMesh.skeleton.bones || [];
  if (!posAttr || !siAttr || !swAttr || !bones.length) {
    return { changed: false, prunedVertices: 0, beforeIdx: null, beforeWt: null, afterIdx: null, afterWt: null };
  }

  const si = siAttr.array;
  const sw = swAttr.array;
  const vCount = posAttr.count;
  const beforeIdx = si.slice();
  const beforeWt = sw.slice();
  const targetBoneIdx = bone ? bones.indexOf(bone) : -1;
  const lockedIdxSet = buildLockedBoneIndexSet(bones, lockedBones);
  const cutoff = clamp(Number(threshold) || 0.02, 0.001, 0.49);

  let prunedVertices = 0;

  for (let v = 0; v < vCount; v++) {
    const b4 = v * 4;
    const keptLockedIdx = [];
    const keptLockedWt = [];
    const unlockedIdx = [];
    const unlockedWt = [];
    let lockedSum = 0;
    let totalEntries = 0;

    for (let j = 0; j < 4; j++) {
      const w = sw[b4 + j];
      const bi = Math.round(si[b4 + j]) | 0;
      if (!Number.isFinite(w) || w <= 1e-6 || bi < 0 || bi >= bones.length) continue;
      totalEntries++;
      if (lockedIdxSet.has(bi)) {
        keptLockedIdx.push(bi);
        keptLockedWt.push(w);
        lockedSum += w;
      } else {
        unlockedIdx.push(bi);
        unlockedWt.push(w);
      }
    }

    if (totalEntries <= 1 || !unlockedIdx.length) continue;

    const keptUnlockedIdx = [];
    const keptUnlockedWt = [];
    let droppedAny = false;
    let maxUnlockedIdx = -1;
    let maxUnlockedWt = -1;

    for (let k = 0; k < unlockedIdx.length; k++) {
      if (unlockedWt[k] > maxUnlockedWt) {
        maxUnlockedWt = unlockedWt[k];
        maxUnlockedIdx = k;
      }
      const matchesBoneFilter = targetBoneIdx < 0 || unlockedIdx[k] === targetBoneIdx;
      if (matchesBoneFilter && unlockedWt[k] < cutoff) {
        droppedAny = true;
      } else {
        keptUnlockedIdx.push(unlockedIdx[k]);
        keptUnlockedWt.push(unlockedWt[k]);
      }
    }

    if (!droppedAny) continue;

    if (keptLockedIdx.length === 0 && keptUnlockedIdx.length === 0 && maxUnlockedIdx >= 0) {
      keptUnlockedIdx.push(unlockedIdx[maxUnlockedIdx]);
      keptUnlockedWt.push(unlockedWt[maxUnlockedIdx]);
    }
    if (keptLockedIdx.length + keptUnlockedIdx.length === totalEntries) continue;

    const availableBudget = Math.max(0, 1 - lockedSum);
    let keptUnlockedSum = 0;
    for (let k = 0; k < keptUnlockedWt.length; k++) keptUnlockedSum += keptUnlockedWt[k];
    if (keptUnlockedIdx.length > 0 && keptUnlockedSum <= 1e-6) continue;

    const outIdx = [...keptLockedIdx];
    const outWt = [...keptLockedWt];
    if (keptUnlockedIdx.length > 0 && availableBudget > 1e-6) {
      const scale = availableBudget / keptUnlockedSum;
      for (let k = 0; k < keptUnlockedIdx.length; k++) {
        outIdx.push(keptUnlockedIdx[k]);
        outWt.push(keptUnlockedWt[k] * scale);
      }
    }

    for (let j = 0; j < 4; j++) {
      if (j < outIdx.length) {
        si[b4 + j] = outIdx[j];
        sw[b4 + j] = outWt[j];
      } else {
        si[b4 + j] = 0;
        sw[b4 + j] = 0;
      }
    }
    prunedVertices++;
  }

  const changed = prunedVertices > 0;
  if (changed) {
    siAttr.needsUpdate = true;
    swAttr.needsUpdate = true;
    skMesh.refreshSkinning();
  }
  return {
    changed,
    prunedVertices,
    beforeIdx,
    beforeWt,
    afterIdx: changed ? si.slice() : beforeIdx,
    afterWt: changed ? sw.slice() : beforeWt,
  };
}

function evalWeightFalloff(t) {
  if (t >= 1) return 0;
  if (t <= 0) return 1;
  const inner = 0.12;
  if (t <= inner) return 1;
  const u = (1 - t) / (1 - inner);
  return u * u * u * (u * (u * 6 - 15) + 10);
}

/**
 * Pinta, rellena, suaviza o borra pesos de un hueso sobre los vértices dentro de un radio
 * esférico o cápsula `[hitPoint -> segmentEnd]`.
 */
export function applyWeightBrushAt(skMesh, hitPoint, bone, radius, strength = 0.42, modeOrErase = false, options = {}) {
  if (!skMesh || !skMesh.geometry || !skMesh.skeleton || !hitPoint) return false;
  if (!(radius > 1e-6)) return false;
  const mode = typeof modeOrErase === 'string'
    ? (modeOrErase === 'erase' || modeOrErase === 'smooth' || modeOrErase === 'fill' ? modeOrErase : 'paint')
    : (modeOrErase ? 'erase' : 'paint');

  const bones = skMesh.skeleton.bones || [];
  const boneIndex = bone ? bones.indexOf(bone) : -1;
  if (mode !== 'smooth' && boneIndex < 0) return false;
  if (mode === 'smooth' && !bones.length) return false;

  const lockedIdxSet = buildLockedBoneIndexSet(bones, options.lockedBones);
  if (mode !== 'smooth' && lockedIdxSet.has(boneIndex)) return false;

  const geo = skMesh.geometry;
  const posAttr = geo.attributes.position;
  const siAttr = geo.attributes.skinIndex;
  const swAttr = geo.attributes.skinWeight;
  if (!posAttr || !siAttr || !swAttr) return false;

  const vCount = posAttr.count;
  const si = siAttr.array;
  const sw = swAttr.array;

  let worldPos;
  if (options.worldPos && options.worldPos.length >= vCount * 3) {
    worldPos = options.worldPos;
  } else {
    for (let i = 0; i < bones.length; i++) {
      bones[i]?.updateWorldMatrix(true, false);
    }
    skMesh.skeleton.update();
    if (!skMesh._world || skMesh._world.length < vCount * 3) {
      skMesh._world = new Float32Array(vCount * 3);
    }
    skMesh.computeSkinnedWorld(skMesh._world, vCount);
    worldPos = skMesh._world;
  }

  const topo = prepareSculptGeometry(geo);
  const r2 = radius * radius;
  const ax = hitPoint.x, ay = hitPoint.y, az = hitPoint.z;
  const segEnd = options.segmentEnd;
  const hasSeg = Boolean(
    segEnd &&
    Number.isFinite(segEnd.x) &&
    Number.isFinite(segEnd.y) &&
    Number.isFinite(segEnd.z) &&
    ((segEnd.x - ax) ** 2 + (segEnd.y - ay) ** 2 + (segEnd.z - az) ** 2) > 1e-10
  );
  const bx = hasSeg ? segEnd.x : ax;
  const by = hasSeg ? segEnd.y : ay;
  const bz = hasSeg ? segEnd.z : az;
  const segMinX = (ax < bx ? ax : bx) - radius;
  const segMaxX = (ax > bx ? ax : bx) + radius;
  const segMinY = (ay < by ? ay : by) - radius;
  const segMaxY = (ay > by ? ay : by) + radius;
  const segMinZ = (az < bz ? az : bz) - radius;
  const segMaxZ = (az > bz ? az : bz) + radius;

  const hitNorm = options.hitNormal;
  let hasHitNormal = false;
  let hnx = 0, hny = 0, hnz = 0;
  if (hitNorm && Number.isFinite(hitNorm.x) && Number.isFinite(hitNorm.y) && Number.isFinite(hitNorm.z)) {
    const hLen = Math.hypot(hitNorm.x, hitNorm.y, hitNorm.z);
    if (hLen > 1e-6) {
      hnx = hitNorm.x / hLen;
      hny = hitNorm.y / hLen;
      hnz = hitNorm.z / hLen;
      hasHitNormal = true;
    }
  }
  const vDir = options.viewDir;
  let hasViewDir = false;
  let vx = 0, vy = 0, vz = 0;
  if (vDir && Number.isFinite(vDir.x) && Number.isFinite(vDir.y) && Number.isFinite(vDir.z)) {
    const vLen = Math.hypot(vDir.x, vDir.y, vDir.z);
    if (vLen > 1e-6) {
      vx = vDir.x / vLen;
      vy = vDir.y / vLen;
      vz = vDir.z / vLen;
      hasViewDir = true;
    }
  }
  const checkView = hasViewDir && (!hasHitNormal || (hnx * vx + hny * vy + hnz * vz) > 0.02);
  let worldNormals = null;
  if ((hasHitNormal || checkView) && geo.attributes.normal) {
    if (options.worldNormals && options.worldNormals.length >= vCount * 3) {
      worldNormals = options.worldNormals;
    } else {
      if (options.worldPos && options.worldPos.length >= vCount * 3) {
        for (let i = 0; i < bones.length; i++) bones[i]?.updateWorldMatrix(true, false);
        skMesh.skeleton.update();
      }
      if (!skMesh._worldNormals || skMesh._worldNormals.length < vCount * 3) {
        skMesh._worldNormals = new Float32Array(vCount * 3);
      }
      skMesh.computeSkinnedWorldNormals(skMesh._worldNormals, vCount);
      worldNormals = skMesh._worldNormals;
    }
  }

  const vertexFacesBrush = (vi) => {
    if (!worldNormals) return true;
    const no = vi * 3;
    const nx = worldNormals[no], ny = worldNormals[no + 1], nz = worldNormals[no + 2];
    if (!Number.isFinite(nx) || !Number.isFinite(ny) || !Number.isFinite(nz)) return true;
    if (nx * nx + ny * ny + nz * nz <= 1e-8) return true;
    if (hasHitNormal && (nx * hnx + ny * hny + nz * hnz) < -0.05) return false;
    if (checkView && (nx * vx + ny * vy + nz * vz) <= 0.01) return false;
    return true;
  };
  const groupFacesBrush = (start, end, weldMembers) => {
    if (!worldNormals) return true;
    for (let k = start; k < end; k++) {
      if (vertexFacesBrush(weldMembers[k])) return true;
    }
    return false;
  };

  const strokeMask = options.strokeMask && options.strokeMask.length >= vCount ? options.strokeMask : null;
  const startSi = strokeMask && options.startSi && options.startSi.length >= vCount * 4 ? options.startSi : null;
  const startSw = strokeMask && options.startSw && options.startSw.length >= vCount * 4 ? options.startSw : null;

  let changed = false;

  if (mode === 'smooth') {
    if (!topo) return false;
    const { W, weldOffsets, weldMembers, adjOffsets, adjNeighbors } = topo;
    const prevSi = si.slice();
    const prevSw = sw.slice();
    const bIds = [];
    const bCur = [];
    const bAvg = [];
    const bBlend = [];
    const lockedIds = [];
    const lockedWts = [];

    const addWeightEntry = (id, curAdd, avgAdd) => {
      for (let i = 0; i < bIds.length; i++) {
        if (bIds[i] === id) {
          bCur[i] += curAdd;
          bAvg[i] += avgAdd;
          return;
        }
      }
      bIds.push(id);
      bCur.push(curAdd);
      bAvg.push(avgAdd);
    };

    for (let w = 0; w < W; w++) {
      const rep = weldMembers[weldOffsets[w]];
      const o = rep * 3;
      const wx = worldPos[o], wy = worldPos[o + 1], wz = worldPos[o + 2];
      if (wx < segMinX || wx > segMaxX || wy < segMinY || wy > segMaxY || wz < segMinZ || wz > segMaxZ) continue;
      const d2 = hasSeg
        ? pointSegmentDistanceSq3D(wx, wy, wz, ax, ay, az, bx, by, bz)
        : ((wx - ax) * (wx - ax) + (wy - ay) * (wy - ay) + (wz - az) * (wz - az));
      if (d2 >= r2) continue;
      if (!groupFacesBrush(weldOffsets[w], weldOffsets[w + 1], weldMembers)) continue;

      const adjStart = adjOffsets[w];
      const adjEnd = adjOffsets[w + 1];
      const deg = adjEnd - adjStart;
      if (deg <= 0) continue;

      const t = Math.sqrt(d2) / radius;
      const falloff = evalWeightFalloff(t);
      const alpha = clamp(strength * falloff, 0, 1);
      if (alpha <= 1e-5) continue;

      bIds.length = 0;
      bCur.length = 0;
      bAvg.length = 0;
      lockedIds.length = 0;
      lockedWts.length = 0;
      let lockedSum = 0;

      const rb4 = rep * 4;
      for (let j = 0; j < 4; j++) {
        const cw = prevSw[rb4 + j];
        if (!Number.isFinite(cw) || cw <= 1e-6) continue;
        const bi = Math.round(prevSi[rb4 + j]) | 0;
        if (bi < 0 || bi >= bones.length) continue;
        if (lockedIdxSet.has(bi)) {
          lockedIds.push(bi);
          lockedWts.push(cw);
          lockedSum += cw;
        } else {
          addWeightEntry(bi, cw, 0);
        }
      }

      const availableBudget = Math.max(0, 1 - lockedSum);
      if (availableBudget <= 1e-5) continue;

      let avgSum = 0;
      const invDeg = 1 / deg;
      for (let a = adjStart; a < adjEnd; a++) {
        const nw = adjNeighbors[a];
        const nRep = weldMembers[weldOffsets[nw]];
        const nb4 = nRep * 4;
        for (let j = 0; j < 4; j++) {
          const nwVal = prevSw[nb4 + j];
          if (!Number.isFinite(nwVal) || nwVal <= 1e-6) continue;
          const bi = Math.round(prevSi[nb4 + j]) | 0;
          if (bi < 0 || bi >= bones.length || lockedIdxSet.has(bi)) continue;
          const contrib = nwVal * invDeg;
          addWeightEntry(bi, 0, contrib);
          avgSum += contrib;
        }
      }

      if (avgSum <= 1e-6 || !bIds.length) continue;
      const normAvg = availableBudget / avgSum;

      bBlend.length = bIds.length;
      for (let i = 0; i < bIds.length; i++) {
        bBlend[i] = bCur[i] * (1 - alpha) + (bAvg[i] * normAvg) * alpha;
      }

      for (let i = 0; i < bIds.length - 1; i++) {
        for (let j = i + 1; j < bIds.length; j++) {
          if (bBlend[j] > bBlend[i]) {
            const tb = bBlend[i]; bBlend[i] = bBlend[j]; bBlend[j] = tb;
            const ti = bIds[i]; bIds[i] = bIds[j]; bIds[j] = ti;
          }
        }
      }

      const maxUnlocked = Math.max(0, 4 - lockedIds.length);
      const keep = Math.min(maxUnlocked, bIds.length);
      let keepSum = 0;
      for (let i = 0; i < keep; i++) {
        if (bBlend[i] > 1e-5) keepSum += bBlend[i];
      }
      if (keepSum <= 1e-6) continue;

      const outIdx = [];
      const outWt = [];
      for (let i = 0; i < lockedIds.length && outIdx.length < 4; i++) {
        outIdx.push(lockedIds[i]);
        outWt.push(lockedWts[i]);
      }
      const unlockedScale = availableBudget / keepSum;
      for (let i = 0; i < keep && outIdx.length < 4; i++) {
        if (bBlend[i] > 1e-5) {
          outIdx.push(bIds[i]);
          outWt.push(bBlend[i] * unlockedScale);
        }
      }

      const start = weldOffsets[w];
      const end = weldOffsets[w + 1];
      let vertChanged = false;
      for (let j = 0; j < 4; j++) {
        const nextIdx = j < outIdx.length ? outIdx[j] : 0;
        const nextWt = j < outWt.length ? outWt[j] : 0;
        if (
          Math.abs(nextWt - prevSw[rb4 + j]) > 1e-5 ||
          (nextWt > 1e-5 && (Math.round(prevSi[rb4 + j]) | 0) !== nextIdx)
        ) {
          vertChanged = true;
          break;
        }
      }
      if (!vertChanged) continue;

      for (let k = start; k < end; k++) {
        const b4 = weldMembers[k] * 4;
        for (let j = 0; j < 4; j++) {
          if (j < outIdx.length) {
            si[b4 + j] = outIdx[j];
            sw[b4 + j] = outWt[j];
          } else {
            si[b4 + j] = 0;
            sw[b4 + j] = 0;
          }
        }
      }
      changed = true;
    }
  } else {
    let fallbackBoneIndex = -1;
    if ((mode === 'erase' || mode === 'fill') && bones.length > 1) {
      if (bone.parent && bone.parent.isBone) {
        const pi = bones.indexOf(bone.parent);
        if (pi >= 0 && !lockedIdxSet.has(pi)) fallbackBoneIndex = pi;
      }
      if (fallbackBoneIndex < 0 && bone.children) {
        for (const ch of bone.children) {
          if (ch && ch.isBone) {
            const ci = bones.indexOf(ch);
            if (ci >= 0 && ci !== boneIndex && !lockedIdxSet.has(ci)) {
              fallbackBoneIndex = ci;
              break;
            }
          }
        }
      }
      if (fallbackBoneIndex < 0) {
        fallbackBoneIndex = bones.findIndex((b, idx) => idx !== boneIndex && Boolean(b) && !lockedIdxSet.has(idx));
      }
    }

    const idxs = new Int32Array(4);
    const wts = new Float32Array(4);
    const lockedIdxs = new Int32Array(4);
    const lockedWts = new Float32Array(4);

    // Pesos de reemplazo tomados de los vértices vecinos (sin el hueso editado ni huesos
    // bloqueados). Evita volcar el peso borrado a un hueso padre/arbitrario, que provoca
    // vértices que "se despegan" del resto de la malla al deformar.
    const loadNeighborInfluences = (weldIdx, excludeBone) => {
      if (!topo || weldIdx === undefined || weldIdx < 0) return 0;
      const { weldOffsets: wOff, weldMembers: wMem, adjOffsets: aOff, adjNeighbors: aNb } = topo;
      const aStart = aOff[weldIdx];
      const aEnd = aOff[weldIdx + 1];
      if (aEnd <= aStart) return 0;
      const nIds = [];
      const nWts = [];
      for (let a = aStart; a < aEnd; a++) {
        const nRep = wMem[wOff[aNb[a]]];
        const nb4 = nRep * 4;
        for (let j = 0; j < 4; j++) {
          const nw = sw[nb4 + j];
          if (!Number.isFinite(nw) || nw <= 1e-6) continue;
          const bi = Math.round(si[nb4 + j]) | 0;
          if (bi < 0 || bi >= bones.length || bi === excludeBone || lockedIdxSet.has(bi)) continue;
          const at = nIds.indexOf(bi);
          if (at >= 0) nWts[at] += nw;
          else { nIds.push(bi); nWts.push(nw); }
        }
      }
      if (!nIds.length) return 0;
      for (let a = 0; a < nIds.length - 1; a++) {
        for (let b = a + 1; b < nIds.length; b++) {
          if (nWts[b] > nWts[a]) {
            const tw = nWts[a]; nWts[a] = nWts[b]; nWts[b] = tw;
            const ti = nIds[a]; nIds[a] = nIds[b]; nIds[b] = ti;
          }
        }
      }
      const n = Math.min(4, nIds.length);
      for (let k = 0; k < n; k++) {
        idxs[k] = nIds[k];
        wts[k] = nWts[k];
      }
      return n;
    };

    const editVertex = (v, falloff, weldIdx) => {
      if (strokeMask) {
        const prevMask = strokeMask[v];
        if (falloff <= prevMask + 1e-5) return false;
        strokeMask[v] = falloff;
      }

      const b4 = v * 4;
      let curW = 0;
      let sumOther = 0;
      let count = 0;
      let lockedCount = 0;
      let lockedSum = 0;

      for (let j = 0; j < 4; j++) {
        const w = sw[b4 + j];
        const bi = Math.round(si[b4 + j]) | 0;
        if (!Number.isFinite(w) || w <= 1e-6 || bi < 0 || bi >= bones.length) continue;
        if (bi === boneIndex) {
          curW += w;
        } else if (lockedIdxSet.has(bi)) {
          let merged = false;
          for (let k = 0; k < lockedCount; k++) {
            if (lockedIdxs[k] === bi) {
              lockedWts[k] += w;
              merged = true;
              break;
            }
          }
          if (!merged && lockedCount < 4) {
            lockedIdxs[lockedCount] = bi;
            lockedWts[lockedCount] = w;
            lockedCount++;
          }
          lockedSum += w;
        } else {
          let merged = false;
          for (let k = 0; k < count; k++) {
            if (idxs[k] === bi) {
              wts[k] += w;
              merged = true;
              break;
            }
          }
          if (!merged && count < 4) {
            idxs[count] = bi;
            wts[count] = w;
            count++;
          }
          sumOther += w;
        }
      }

      const availableBudget = Math.max(0, 1 - lockedSum);
      if (availableBudget <= 1e-5) return false;

      const baseW = startSi && startSw ? getBoneWeightForVertex(startSi, startSw, v, boneIndex) : curW;
      const amount = strength * falloff;
      let nextW;
      if (mode === 'erase') {
        if (baseW <= 1e-6) return false;
        if (sumOther > 1e-5) {
          nextW = Math.max(0, baseW - amount);
          if (nextW < 0.015) nextW = 0;
        } else {
          nextW = Math.max(0, baseW - amount);
          if (nextW < 0.015) nextW = 0;
          const nCount = loadNeighborInfluences(weldIdx, boneIndex);
          if (nCount > 0) {
            count = nCount;
            sumOther = 0;
            for (let k = 0; k < count; k++) sumOther += wts[k];
          } else if (fallbackBoneIndex >= 0) {
            idxs[0] = fallbackBoneIndex;
            wts[0] = Math.max(0, availableBudget - nextW);
            count = 1;
            sumOther = wts[0];
          } else {
            return false;
          }
        }
      } else if (mode === 'fill') {
        const targetW = clamp(strength, 0, availableBudget);
        const blend = clamp(falloff, 0, 1);
        nextW = clamp(baseW + (targetW - baseW) * blend, 0, availableBudget);
        if (targetW <= 0.005 && nextW < 0.015) nextW = 0;
        if (nextW < availableBudget - 1e-5 && sumOther <= 1e-5) {
          const nCount = loadNeighborInfluences(weldIdx, boneIndex);
          if (nCount > 0) {
            count = nCount;
            sumOther = 0;
            for (let k = 0; k < count; k++) sumOther += wts[k];
          } else if (fallbackBoneIndex >= 0) {
            idxs[0] = fallbackBoneIndex;
            wts[0] = Math.max(0, availableBudget - nextW);
            count = 1;
            sumOther = wts[0];
          } else {
            nextW = availableBudget;
          }
        }
      } else {
        nextW = Math.min(availableBudget, baseW + amount);
        if (sumOther <= 1e-5) nextW = availableBudget;
      }

      if (Math.abs(nextW - curW) <= 1e-5) return false;

      const outIdx = [];
      const outWt = [];

      for (let k = 0; k < lockedCount && outIdx.length < 4; k++) {
        outIdx.push(lockedIdxs[k]);
        outWt.push(lockedWts[k]);
      }

      if (nextW > 1e-5 && outIdx.length < 4) {
        outIdx.push(boneIndex);
        outWt.push(nextW);
      }

      if (count > 0 && outIdx.length < 4) {
        const remainingTarget = nextW > 1e-5 ? Math.max(0, availableBudget - nextW) : availableBudget;
        if (remainingTarget > 1e-5 && sumOther > 1e-6) {
          const maxOther = 4 - outIdx.length;
          if (count > maxOther) {
            for (let a = 0; a < count - 1; a++) {
              for (let b = a + 1; b < count; b++) {
                if (wts[b] > wts[a]) {
                  const tw = wts[a]; wts[a] = wts[b]; wts[b] = tw;
                  const ti = idxs[a]; idxs[a] = idxs[b]; idxs[b] = ti;
                }
              }
            }
            count = maxOther;
            sumOther = 0;
            for (let k = 0; k < count; k++) sumOther += wts[k];
          }
          const scale = sumOther > 1e-6 ? remainingTarget / sumOther : 0;
          for (let k = 0; k < count; k++) {
            const wScaled = wts[k] * scale;
            if (wScaled > 1e-5) {
              outIdx.push(idxs[k]);
              outWt.push(wScaled);
            }
          }
        }
      }

      if (outIdx.length === 0) {
        const safeBone = fallbackBoneIndex >= 0 ? fallbackBoneIndex : boneIndex;
        if (safeBone >= 0 && safeBone < bones.length) {
          outIdx.push(safeBone);
          outWt.push(1);
        }
      }

      for (let j = 0; j < 4; j++) {
        if (j < outIdx.length) {
          si[b4 + j] = outIdx[j];
          sw[b4 + j] = outWt[j];
        } else {
          si[b4 + j] = 0;
          sw[b4 + j] = 0;
        }
      }
      return true;
    };

    if (topo) {
      const { W, weldOffsets, weldMembers } = topo;
      for (let w = 0; w < W; w++) {
        const rep = weldMembers[weldOffsets[w]];
        const o = rep * 3;
        const wx = worldPos[o], wy = worldPos[o + 1], wz = worldPos[o + 2];
        if (wx < segMinX || wx > segMaxX || wy < segMinY || wy > segMaxY || wz < segMinZ || wz > segMaxZ) continue;
        const d2 = hasSeg
          ? pointSegmentDistanceSq3D(wx, wy, wz, ax, ay, az, bx, by, bz)
          : ((wx - ax) * (wx - ax) + (wy - ay) * (wy - ay) + (wz - az) * (wz - az));
        if (d2 >= r2) continue;
        const start = weldOffsets[w];
        const end = weldOffsets[w + 1];
        if (!groupFacesBrush(start, end, weldMembers)) continue;
        const t = Math.sqrt(d2) / radius;
        const falloff = evalWeightFalloff(t);
        if (falloff <= 1e-5) continue;
        for (let k = start; k < end; k++) {
          if (editVertex(weldMembers[k], falloff, w)) changed = true;
        }
      }
    } else {
      for (let v = 0; v < vCount; v++) {
        const o = v * 3;
        const wx = worldPos[o], wy = worldPos[o + 1], wz = worldPos[o + 2];
        if (wx < segMinX || wx > segMaxX || wy < segMinY || wy > segMaxY || wz < segMinZ || wz > segMaxZ) continue;
        const d2 = hasSeg
          ? pointSegmentDistanceSq3D(wx, wy, wz, ax, ay, az, bx, by, bz)
          : ((wx - ax) * (wx - ax) + (wy - ay) * (wy - ay) + (wz - az) * (wz - az));
        if (d2 >= r2) continue;
        if (!vertexFacesBrush(v)) continue;
        const t = Math.sqrt(d2) / radius;
        const falloff = evalWeightFalloff(t);
        if (falloff <= 1e-5) continue;
        if (editVertex(v, falloff)) changed = true;
      }
    }
  }

  if (changed) {
    siAttr.needsUpdate = true;
    swAttr.needsUpdate = true;
    if (!options.deferSkinRefresh) {
      skMesh.refreshSkinning();
    }
    if (options.refreshHeatmap !== false && bone) {
      updateMeshWeightHeatmap(skMesh, bone);
    }
  }
  return changed;
}

/**
 * Fija una lista de mallas (`Mesh` o `SkinnedMesh`) a un esqueleto de huesos calculando
 * sus pesos automáticos. Convierte mallas estáticas en `SkinnedMesh` y devuelve funciones
 * `undo()` / `redo()` listas para historial.
 */
export function bindMeshesToSkeleton(meshes, bones, options = {}) {
  const meshList = Array.isArray(meshes) ? meshes.filter(isRigMesh) : [];
  const orderedBones = Array.isArray(bones) ? bones.filter((b) => b && b.isBone) : [];
  if (!meshList.length || !orderedBones.length) {
    return { ok: false, records: [], bones: [], primarySkinned: null, replaceMap: new Map() };
  }

  for (const b of orderedBones) b.updateWorldMatrix(true, false);

  const scene = options.scene || null;
  const onReplaceMesh = typeof options.onReplaceMesh === 'function' ? options.onReplaceMesh : null;
  const records = [];
  const replaceMap = new Map();

  for (const srcMesh of meshList) {
    const parent = srcMesh.parent;
    const isAlreadySkinned = Boolean(srcMesh.isSkinnedMesh);

    const prevGeo = srcMesh.geometry;
    let uniqueGeo = prevGeo;
    if (scene && typeof scene.traverse === 'function') {
      let shareCount = 0;
      scene.traverse((n) => {
        if (n !== srcMesh && n.isMesh && n.geometry === prevGeo) shareCount++;
      });
      if (shareCount > 0 && typeof prevGeo.clone === 'function') {
        uniqueGeo = prevGeo.clone();
        if (typeof srcMesh.setGeometry === 'function') srcMesh.setGeometry(uniqueGeo);
        else srcMesh.geometry = uniqueGeo;
      }
    }

    srcMesh.updateWorldMatrix(true, false);

    const prevSkinIdx = uniqueGeo.attributes.skinIndex ? uniqueGeo.attributes.skinIndex.array.slice() : null;
    const prevSkinWt = uniqueGeo.attributes.skinWeight ? uniqueGeo.attributes.skinWeight.array.slice() : null;
    const prevSkeleton = isAlreadySkinned ? srcMesh.skeleton : null;
    const prevBindMatrix = isAlreadySkinned ? srcMesh.bindMatrix.clone() : null;

    const { skinIndex, skinWeight } = computeAutoSkinWeights(
      uniqueGeo,
      srcMesh.matrixWorld,
      orderedBones,
      options.weightOptions
    );
    uniqueGeo.setAttribute('skinIndex', skinIndex, 4);
    uniqueGeo.setAttribute('skinWeight', skinWeight, 4);

    let targetSkinned = srcMesh;
    if (!isAlreadySkinned) {
      targetSkinned = new SkinnedMesh(uniqueGeo, srcMesh.material);
      targetSkinned.name = srcMesh.name;
      targetSkinned.position.copy(srcMesh.position);
      targetSkinned.quaternion.copy(srcMesh.quaternion);
      targetSkinned.scale.copy(srcMesh.scale);
      if (srcMesh.pivot && targetSkinned.pivot) targetSkinned.pivot.copy(srcMesh.pivot);
      targetSkinned.castShadow = srcMesh.castShadow;
      targetSkinned.receiveShadow = srcMesh.receiveShadow;
      targetSkinned.visible = srcMesh.visible;
      targetSkinned.frustumCulled = srcMesh.frustumCulled;
      targetSkinned.renderOrder = srcMesh.renderOrder;
      if (srcMesh.userData) targetSkinned.userData = { ...srcMesh.userData };
      replaceObjectInHierarchy(srcMesh, targetSkinned, onReplaceMesh);
      replaceMap.set(srcMesh, targetSkinned);
    }

    const skeleton = new Skeleton(orderedBones);
    targetSkinned.bind(skeleton, targetSkinned.matrixWorld.clone());
    targetSkinned.refreshSkinning();

    records.push({
      srcMesh,
      targetSkinned,
      parent,
      replaced: !isAlreadySkinned,
      prevGeo,
      uniqueGeo,
      prevSkinIdx,
      prevSkinWt,
      afterSkinIdx: skinIndex.slice(),
      afterSkinWt: skinWeight.slice(),
      prevSkeleton,
      prevBindMatrix,
      afterSkeleton: skeleton,
      afterBindMatrix: targetSkinned.bindMatrix.clone(),
    });
  }

  const undo = () => {
    const undoMap = new Map();
    for (const rec of records) {
      if (rec.replaced) {
        replaceObjectInHierarchy(rec.targetSkinned, rec.srcMesh, onReplaceMesh);
        undoMap.set(rec.targetSkinned, rec.srcMesh);
      }
      const geo = rec.srcMesh.geometry;
      if (rec.srcMesh.geometry !== rec.prevGeo) {
        if (typeof rec.srcMesh.setGeometry === 'function') rec.srcMesh.setGeometry(rec.prevGeo);
        else rec.srcMesh.geometry = rec.prevGeo;
      }
      if (geo === rec.uniqueGeo) {
        if (rec.prevSkinIdx) geo.setAttribute('skinIndex', rec.prevSkinIdx.slice(), 4);
        else delete geo.attributes.skinIndex;
        if (rec.prevSkinWt) geo.setAttribute('skinWeight', rec.prevSkinWt.slice(), 4);
        else delete geo.attributes.skinWeight;
      }
      if (!rec.replaced && rec.srcMesh.isSkinnedMesh) {
        if (rec.prevSkeleton) rec.srcMesh.bind(rec.prevSkeleton, rec.prevBindMatrix);
        else rec.srcMesh.skeleton = null;
        rec.srcMesh.refreshSkinning();
      }
    }
    return undoMap;
  };

  const redo = () => {
    for (const rec of records) {
      if (rec.replaced) {
        replaceObjectInHierarchy(rec.srcMesh, rec.targetSkinned, onReplaceMesh);
      }
      const mesh = rec.targetSkinned;
      if (mesh.geometry !== rec.uniqueGeo) {
        if (typeof mesh.setGeometry === 'function') mesh.setGeometry(rec.uniqueGeo);
        else mesh.geometry = rec.uniqueGeo;
      }
      rec.uniqueGeo.setAttribute('skinIndex', rec.afterSkinIdx.slice(), 4);
      rec.uniqueGeo.setAttribute('skinWeight', rec.afterSkinWt.slice(), 4);
      for (const b of rec.afterSkeleton.bones) b.updateWorldMatrix(true, false);
      mesh.bind(rec.afterSkeleton, rec.afterBindMatrix);
      mesh.refreshSkinning();
    }
    return replaceMap;
  };

  return {
    ok: true,
    records,
    bones: orderedBones,
    primarySkinned: records[0]?.targetSkinned || null,
    replaceMap,
    undo,
    redo,
  };
}
