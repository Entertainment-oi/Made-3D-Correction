import { Vec3 } from '../../../../math/Vec3.js';
import { _vC, _vD, clamp, computeModelSymmetryCenter, getMirrorCenterThreshold, mirrorWorldPoint, worldToRootLocal } from '../../rigMath.js';
import { applyWeightBrushAt, pruneMeshSkinWeights, sampleVertexBoneWeight, updateMeshWeightHeatmap } from '../../skinWeights.js';

export const riggerWeightBrushMethods = {
  getWeightBrushBounds(context = null) {
    const meshes = context?.skinnedMeshes?.length
      ? context.skinnedMeshes
      : context?.meshes?.length
      ? context.meshes
      : [];
    if (!meshes.length) {
      return { min: 0.04, max: 3.0, step: 0.02, recommended: 0.4 };
    }
    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    const pt = new Vec3();
    for (const m of meshes) {
      const bb = m?.geometry?.getBoundingBox?.();
      if (!bb || !bb.min || !bb.max || !Number.isFinite(bb.min.x)) continue;
      m.updateWorldMatrix?.(true, false);
      for (let ix = 0; ix < 2; ix++) {
        const x = ix ? bb.max.x : bb.min.x;
        for (let iy = 0; iy < 2; iy++) {
          const y = iy ? bb.max.y : bb.min.y;
          for (let iz = 0; iz < 2; iz++) {
            const z = iz ? bb.max.z : bb.min.z;
            pt.set(x, y, z).applyMatrix4(m.matrixWorld);
            if (pt.x < minX) minX = pt.x;
            if (pt.y < minY) minY = pt.y;
            if (pt.z < minZ) minZ = pt.z;
            if (pt.x > maxX) maxX = pt.x;
            if (pt.y > maxY) maxY = pt.y;
            if (pt.z > maxZ) maxZ = pt.z;
          }
        }
      }
    }
    if (!Number.isFinite(minX)) {
      return { min: 0.04, max: 3.0, step: 0.02, recommended: 0.4 };
    }
    const worldRadius = Math.max(0.05, Math.hypot(maxX - minX, maxY - minY, maxZ - minZ) * 0.5);
    const min = Number(Math.max(0.005, Math.min(0.08, worldRadius * 0.025)).toFixed(3));
    const max = Number(Math.max(1.5, worldRadius * 1.45).toFixed(2));
    const step = Number(Math.max(0.002, (max - min) / 140).toFixed(3));
    const recommended = Number(clamp(worldRadius * 0.24, min, max).toFixed(2));
    return { min, max, step, recommended };
  },
  setBrushSize(v, context = null) {
    const num = Number(v);
    if (!Number.isFinite(num)) return this.brushSize;
    const { min, max } = context ? this.getWeightBrushBounds(context) : { min: 0.005, max: 25.0 };
    this.brushSize = clamp(num, min, max);
    return this.brushSize;
  },
  setBrushStrength(v) {
    const num = Number(v);
    if (!Number.isFinite(num)) return this.brushStrength;
    this.brushStrength = clamp(num, 0.001, 1.0);
    return this.brushStrength;
  },
  setMirror(on) {
    this.mirror = Boolean(on);
    return this.mirror;
  },
  setMirrorAxis(axis) {
    this.mirrorAxis = axis === 'y' || axis === 'z' ? axis : 'x';
    return this.mirrorAxis;
  },
  setMagnet(on) {
    this.magnet = Boolean(on);
    return this.magnet;
  },
  setWeightBrushMode(mode) {
    this.weightBrushMode =
      mode === 'erase' || mode === 'smooth' || mode === 'fill' || mode === 'eyedropper'
        ? mode
        : 'paint';
    return this.weightBrushMode;
  },
  setEraser(on) {
    this.setWeightBrushMode(on ? 'erase' : 'paint');
    return this.eraser;
  },
  isBoneLocked(bone) {
    return Boolean(bone && this.lockedBones.has(bone));
  },
  setBoneLocked(bone, on) {
    if (!bone || !bone.isBone) return false;
    if (on) this.lockedBones.add(bone);
    else this.lockedBones.delete(bone);
    return this.lockedBones.has(bone);
  },
  toggleLockBone(bone = this.selectedBone) {
    if (!bone || !bone.isBone) return false;
    return this.setBoneLocked(bone, !this.lockedBones.has(bone));
  },
  sampleWeightAt(skMesh, hitPoint, bone = this.selectedBone) {
    const sampled = sampleVertexBoneWeight(skMesh, hitPoint, bone);
    this.sampledWeight = sampled;
    return sampled;
  },
  pruneWeights(context, { threshold = 0.02, allBones = true } = {}) {
    const meshes = context?.skinnedMeshes;
    if (!meshes || !meshes.length) {
      return { ok: false, prunedVertices: 0, command: null };
    }
    const meshRecords = [];
    let totalPruned = 0;
    for (const sm of meshes) {
      const res = pruneMeshSkinWeights(sm, {
        threshold,
        bone: allBones ? null : this.selectedBone,
        lockedBones: this.lockedBones,
      });
      if (res.changed) {
        totalPruned += res.prunedVertices;
        meshRecords.push({
          skMesh: sm,
          beforeIdx: res.beforeIdx,
          beforeWt: res.beforeWt,
          afterIdx: res.afterIdx,
          afterWt: res.afterWt,
        });
      }
    }
    if (!meshRecords.length) {
      return { ok: false, prunedVertices: 0, command: null };
    }
    this.refreshHeatmaps(context);
    const applyRecords = (useAfter) => {
      for (const rec of meshRecords) {
        const si = rec.skMesh.geometry?.attributes?.skinIndex;
        const sw = rec.skMesh.geometry?.attributes?.skinWeight;
        if (!si || !sw) continue;
        si.array.set(useAfter ? rec.afterIdx : rec.beforeIdx);
        sw.array.set(useAfter ? rec.afterWt : rec.beforeWt);
        si.needsUpdate = true;
        sw.needsUpdate = true;
        rec.skMesh.refreshSkinning();
        if (this.weightPaint) updateMeshWeightHeatmap(rec.skMesh, this.selectedBone);
      }
    };
    return {
      ok: true,
      prunedVertices: totalPruned,
      command: {
        type: 'weightPaint',
        label: 'Limpiar pesos bajos',
        undo: () => applyRecords(false),
        redo: () => applyRecords(true),
      },
    };
  },
  resolveMirrorBone(bone, bones = [], root = null, primaryMesh = null) {
    if (!bone || !bones || !bones.length) return null;
    const boneSet = new Set(bones);
    const axis = this.mirrorAxis;

    if (axis === 'x') {
      const paired = this._mirrorPairs.get(bone);
      if (paired && boneSet.has(paired) && this._isNodeAlive(paired)) {
        return paired;
      }

      const name = typeof bone.name === 'string' ? bone.name : '';
      if (name) {
        const candidates = new Set();
        const suffixMatch = name.match(/^(.*)([._:\-\s])([LlRr])$/);
        if (suffixMatch) {
          const opp = suffixMatch[3] === 'L' ? 'R' : suffixMatch[3] === 'R' ? 'L' : suffixMatch[3] === 'l' ? 'r' : 'l';
          candidates.add(`${suffixMatch[1]}${suffixMatch[2]}${opp}`);
        }
        const prefixMatch = name.match(/^([LlRr])([._:\-\s])(.*)$/);
        if (prefixMatch) {
          const opp = prefixMatch[1] === 'L' ? 'R' : prefixMatch[1] === 'R' ? 'L' : prefixMatch[1] === 'l' ? 'r' : 'l';
          candidates.add(`${opp}${prefixMatch[2]}${prefixMatch[3]}`);
        }
        const wordMatch = name.replace(/(Left|Right|LEFT|RIGHT|left|right|Izq|Der|IZQ|DER|izq|der)/g, (tok) => {
          if (tok === 'Left') return 'Right';
          if (tok === 'Right') return 'Left';
          if (tok === 'LEFT') return 'RIGHT';
          if (tok === 'RIGHT') return 'LEFT';
          if (tok === 'left') return 'right';
          if (tok === 'right') return 'left';
          if (tok === 'Izq') return 'Der';
          if (tok === 'Der') return 'Izq';
          if (tok === 'IZQ') return 'DER';
          if (tok === 'DER') return 'IZQ';
          if (tok === 'izq') return 'der';
          return 'izq';
        });
        if (wordMatch !== name) candidates.add(wordMatch);

        if (candidates.size > 0) {
          for (const cand of bones) {
            if (cand && cand !== bone && candidates.has(cand.name)) {
              return cand;
            }
          }
        }
      }
    }

    const refRoot = root || primaryMesh;
    if (refRoot) {
      const symCenter = computeModelSymmetryCenter(refRoot, primaryMesh);
      const pivot = symCenter[axis];
      bone.updateWorldMatrix(true, false);
      const boneWorld = bone.getWorldPosition(new Vec3());
      const localBone = worldToRootLocal(refRoot, boneWorld, new Vec3());
      const centerThresh = getMirrorCenterThreshold(refRoot, primaryMesh, { axis });
      if (Math.abs(localBone[axis] - pivot) <= centerThresh) {
        return bone;
      }

      const targetLocal = localBone.clone();
      targetLocal[axis] = 2 * pivot - localBone[axis];
      const maxTolerance = Math.max(0.15, Math.abs(localBone[axis] - pivot) * 0.65);
      let bestBone = null;
      let bestDist = Infinity;

      for (const cand of bones) {
        if (!cand || cand === bone || !cand.isBone) continue;
        cand.updateWorldMatrix(true, false);
        const candLocal = worldToRootLocal(refRoot, cand.getWorldPosition(_vD), _vC);
        const dist = Math.hypot(
          candLocal.x - targetLocal.x,
          candLocal.y - targetLocal.y,
          candLocal.z - targetLocal.z
        );
        if (dist <= maxTolerance && dist < bestDist) {
          bestDist = dist;
          bestBone = cand;
        }
      }
      if (bestBone) return bestBone;
    }

    return null;
  },
  _cancelPendingWeightMove() {
    if (this._weightMoveRaf && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this._weightMoveRaf);
    }
    this._weightMoveRaf = 0;
    this._pendingWeightMoves.length = 0;
  },
  _releasePointerCapture(pointerId = this._activePointerId) {
    if (this._captureEl && pointerId !== null && pointerId !== undefined) {
      try {
        if (this._captureEl.hasPointerCapture?.(pointerId)) {
          this._captureEl.releasePointerCapture(pointerId);
        }
      } catch (_) {}
    }
    this._captureEl = null;
  },
  _filterWeightStrokePoint(ndcX, ndcY, nowMs) {
    const f = this._smoothFilter;
    if (!f) {
      this._smoothFilter = { x: ndcX, y: ndcY, t: nowMs };
      return { x: ndcX, y: ndcY };
    }
    const dtSec = Math.max(1 / 240, Math.min(0.1, (nowMs - f.t) * 0.001));
    const dist = Math.hypot(ndcX - f.x, ndcY - f.y);
    const speed = dist / dtSec;
    const tFast = Math.max(0, Math.min(1, (speed - 0.1) / 1.65));
    const alpha = this._isMobile
      ? (0.34 + 0.58 * tFast)
      : (0.44 + 0.5 * tFast);
    f.x += (ndcX - f.x) * alpha;
    f.y += (ndcY - f.y) * alpha;
    f.t = nowMs;
    return { x: f.x, y: f.y };
  },
  _mirrorHitInfo(hit, root = null, worldPos = null) {
    if (!hit || !hit.point || !hit.normal) return null;
    const mirrorRoot = root || hit.mesh;
    const mirrorOpts = { axis: this.mirrorAxis, primaryMesh: hit.mesh };
    const mirrorPoint = mirrorWorldPoint(mirrorRoot, hit.point, new Vec3(), mirrorOpts);
    const tipWorld = hit.point.clone().add(hit.normal);
    const mirrorTip = mirrorWorldPoint(mirrorRoot, tipWorld, new Vec3(), mirrorOpts);
    const mirrorNormal = mirrorTip.sub(mirrorPoint);
    if (mirrorNormal.lengthSq() > 1e-8) mirrorNormal.normalize();
    else mirrorNormal.copy(hit.normal);
    const weight = this.weightPaint && this.selectedBone && hit.mesh?.isSkinnedMesh
      ? sampleVertexBoneWeight(hit.mesh, hit.point, this.selectedBone, worldPos ? { worldPos } : {})
      : null;
    return {
      point: hit.point,
      normal: hit.normal,
      mesh: hit.mesh,
      mirrorPoint,
      mirrorNormal,
      weight,
    };
  },
  applyWeightBrushStrokeAt(skMesh, hitPoint, bone, root = null, stroke = null, explicitStartPoint = null, hitNormal = null, cameraPos = null) {
    if (!skMesh || !hitPoint) return false;
    const mode = this.weightBrushMode;
    if (mode === 'eyedropper') return false;
    if (mode !== 'smooth' && !bone) return false;
    if (mode !== 'smooth' && this.isBoneLocked(bone)) {
      this._emitStatus(`Hueso "${bone.name || 'Hueso'}" bloqueado: desbloquéalo para editar sus pesos.`, true);
      return false;
    }

    const activeStroke = stroke && stroke.skMesh === skMesh ? stroke : null;
    const segStart = explicitStartPoint || activeStroke?.lastPoint || null;
    const useStrokeMask = Boolean(activeStroke && mode !== 'smooth');
    const deferSkinRefresh = Boolean(activeStroke && !this.posePreview);
    const deferPrimaryHeatmap = Boolean(this.mirror);
    const viewDir = cameraPos
      ? new Vec3().subVectors(cameraPos, hitPoint)
      : null;
    if (viewDir && viewDir.lengthSq() > 1e-10) viewDir.normalize();

    let anyChanged = applyWeightBrushAt(
      skMesh,
      hitPoint,
      bone,
      this.brushSize,
      this.brushStrength,
      mode,
      {
        refreshHeatmap: !deferPrimaryHeatmap,
        deferSkinRefresh,
        lockedBones: this.lockedBones,
        segmentEnd: segStart,
        hitNormal,
        viewDir: viewDir && viewDir.lengthSq() > 1e-10 ? viewDir : null,
        worldPos: activeStroke?.worldPos || null,
        worldNormals: activeStroke?.worldNormals || null,
        strokeMask: useStrokeMask ? activeStroke.mask : null,
        startSi: useStrokeMask ? activeStroke.beforeIdx : null,
        startSw: useStrokeMask ? activeStroke.beforeWt : null,
      }
    );

    let mirrorRefreshedBoneHeatmap = false;
    if (this.mirror) {
      const mirrorRoot = root || skMesh;
      const mirrorOpts = {
        axis: this.mirrorAxis,
        primaryMesh: skMesh,
      };
      const mirrorPt = mirrorWorldPoint(mirrorRoot, hitPoint, new Vec3(), mirrorOpts);
      const mirrorSegStart = segStart
        ? mirrorWorldPoint(mirrorRoot, segStart, new Vec3(), mirrorOpts)
        : null;
      let mirrorNormal = null;
      if (hitNormal && Number.isFinite(hitNormal.x) && Number.isFinite(hitNormal.y) && Number.isFinite(hitNormal.z)) {
        const tipN = new Vec3().copy(hitPoint).add(hitNormal);
        mirrorNormal = mirrorWorldPoint(mirrorRoot, tipN, new Vec3(), mirrorOpts).sub(mirrorPt);
        if (mirrorNormal.lengthSq() > 1e-8) mirrorNormal.normalize();
        else mirrorNormal = null;
      }
      let mirrorViewDir = null;
      if (viewDir && viewDir.lengthSq() > 1e-10) {
        const tipV = new Vec3().copy(hitPoint).add(viewDir);
        mirrorViewDir = mirrorWorldPoint(mirrorRoot, tipV, new Vec3(), mirrorOpts).sub(mirrorPt);
        if (mirrorViewDir.lengthSq() > 1e-8) mirrorViewDir.normalize();
        else mirrorViewDir = null;
      }
      const overlapCenter = hitPoint.distanceTo(mirrorPt) < this.brushSize * 0.35 &&
        (!segStart || !mirrorSegStart || segStart.distanceTo(mirrorSegStart) < this.brushSize * 0.35);
      const bones = skMesh.skeleton?.bones || [];

      if (mode === 'smooth') {
        if (!overlapCenter) {
          const mirrorChanged = applyWeightBrushAt(
            skMesh,
            mirrorPt,
            bone,
            this.brushSize,
            this.brushStrength,
            'smooth',
            {
              refreshHeatmap: false,
              deferSkinRefresh,
              lockedBones: this.lockedBones,
              segmentEnd: mirrorSegStart,
              hitNormal: mirrorNormal,
              viewDir: mirrorViewDir,
              worldPos: activeStroke?.worldPos || null,
              worldNormals: activeStroke?.worldNormals || null,
            }
          );
          if (mirrorChanged) anyChanged = true;
        }
      } else {
        const mirrorBone = this.resolveMirrorBone(bone, bones, mirrorRoot, skMesh);
        if (mirrorBone && !this.isBoneLocked(mirrorBone) && !(mirrorBone === bone && overlapCenter)) {
          const mirrorMask = useStrokeMask
            ? (mirrorBone === bone ? activeStroke.mask : activeStroke.mirrorMask)
            : null;
          const mirrorChanged = applyWeightBrushAt(
            skMesh,
            mirrorPt,
            mirrorBone,
            this.brushSize,
            this.brushStrength,
            mode,
            {
              refreshHeatmap: anyChanged && mirrorBone === bone,
              deferSkinRefresh,
              lockedBones: this.lockedBones,
              segmentEnd: mirrorSegStart,
              hitNormal: mirrorNormal,
              viewDir: mirrorViewDir,
              worldPos: activeStroke?.worldPos || null,
              worldNormals: activeStroke?.worldNormals || null,
              strokeMask: mirrorMask,
              startSi: useStrokeMask ? activeStroke.beforeIdx : null,
              startSw: useStrokeMask ? activeStroke.beforeWt : null,
            }
          );
          if (mirrorChanged) {
            anyChanged = true;
            if (mirrorBone === bone) mirrorRefreshedBoneHeatmap = true;
          }
        }
      }

      if (anyChanged && !mirrorRefreshedBoneHeatmap && bone) {
        updateMeshWeightHeatmap(skMesh, bone);
      }
    }

    if (anyChanged) {
      const saved = this._savedWeightState.get(skMesh);
      if (saved) saved.lastHeatmapBone = this.selectedBone;
    }

    if (activeStroke) {
      activeStroke.lastPoint = hitPoint.clone();
      if (anyChanged && deferSkinRefresh) {
        activeStroke.needsSkinRefresh = true;
      }
    }

    return anyChanged;
  },
  flushActiveWeightStroke(opts = {}) {
    this._cancelPendingWeightMove();
    this._smoothFilter = null;
    const stroke = this._pointerState?.weightStroke || null;
    if (!stroke || !stroke.changed) return null;
    const getContext = typeof opts.getContext === 'function' ? opts.getContext : this._attached?.getContext;
    const cmd = this.endWeightStroke(stroke, { getContext });
    stroke.changed = false;
    if (cmd && opts.emitHistory !== false) {
      const onHistory = typeof opts.onHistoryCommand === 'function' ? opts.onHistoryCommand : this._attached?.onHistoryCommand;
      onHistory?.(cmd);
    }
    return cmd;
  },
};
