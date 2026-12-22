import { Mat4 } from '../../../../math/Mat4.js';
import { BufferAttribute } from '../../../../geometry/BufferAttribute.js';
import { StandardMaterial } from '../../../../materials/BuiltinMaterials.js';
import { findFirstWeightedBone, updateMeshWeightHeatmap } from '../../skinWeights.js';

export const riggerWeightSessionMethods = {
  setBoneTool(on, sceneForRestore = null) {
    const next = Boolean(on);
    this.boneTool = next;
    if (next && this.weightPaint) {
      this.flushActiveWeightStroke();
      this.weightPaint = false;
      this.posePreview = false;
      this.hover = null;
      this.restoreWeightPaint(sceneForRestore);
    }
    return this.boneTool;
  },
  setWeightPaint(on, context = null, sceneForRestore = null) {
    const next = Boolean(on);
    if (next) {
      if (!context || !context.hasSkinnedWeights) {
        return { ok: false, message: 'Fija primero un esqueleto a la malla para editar sus pesos.' };
      }
      this.boneTool = false;
      this.weightPaint = true;
      this.posePreview = false;
      this.enterWeightPaint(context);
      return {
        ok: true,
        message: `Pesos activo (${this.selectedBone?.name || 'Hueso'}). Pinta en la malla o toca otro hueso.`,
      };
    }
    this.flushActiveWeightStroke({
      getContext: context ? () => context : this._attached?.getContext,
    });
    this._releasePointerCapture();
    this._activePointerId = null;
    this.isPainting = false;
    this.weightPaint = false;
    this.posePreview = false;
    this.hover = null;
    this.restoreWeightPaint(sceneForRestore || context?.skinnedMeshes);
    return { ok: true, message: 'Editor de pesos cerrado.' };
  },
  setPosePreview(on, context = null) {
    if (!this.weightPaint) {
      this.posePreview = false;
      return false;
    }
    const next = Boolean(on);
    this.posePreview = next;
    if (!next && context) {
      this._snapToBindPose(context);
    }
    return this.posePreview;
  },
  resetBindPoseInWeightPaint(context = null) {
    if (!context) return false;
    return this._snapToBindPose(context);
  },
  _getNodeDepth(node) {
    let depth = 0;
    let p = node?.parent || null;
    while (p) {
      depth++;
      p = p.parent;
    }
    return depth;
  },
  _computeBindPoseTargets(meshes) {
    const meshWorld = new Mat4();
    const bindInv = new Mat4();
    const invBoneInv = new Mat4();
    const curSkin = new Mat4();
    const boneTargets = new Map();
    let needsReset = false;

    for (const sm of meshes) {
      const sk = sm?.skeleton;
      if (!sk || !Array.isArray(sk.bones) || !sk.bones.length) continue;
      this._weightPaintMeshes.add(sm);

      sm.updateWorldMatrix(true, false);
      meshWorld.copy(sm.matrixWorld);
      bindInv.copyInverse(sm.bindMatrix);

      for (let i = 0; i < sk.bones.length; i++) {
        const bone = sk.bones[i];
        const inv = sk.boneInverses?.[i];
        if (!bone || !inv) continue;

        const ie = inv.elements;
        const det3 =
          ie[0] * (ie[5] * ie[10] - ie[9] * ie[6]) -
          ie[4] * (ie[1] * ie[10] - ie[9] * ie[2]) +
          ie[8] * (ie[1] * ie[6] - ie[5] * ie[2]);
        if (!Number.isFinite(det3) || Math.abs(det3) <= 1e-12) continue;

        bone.updateWorldMatrix(true, false);
        curSkin.multiplyMatrices(bone.matrixWorld, inv).multiply(sm.bindMatrix);

        let maxDiff = 0;
        const ce = curSkin.elements;
        const me = meshWorld.elements;
        for (let k = 0; k < 16; k++) {
          const d = Math.abs(ce[k] - me[k]);
          if (d > maxDiff) maxDiff = d;
        }
        if (maxDiff > 1e-3) needsReset = true;

        if (!boneTargets.has(bone)) {
          invBoneInv.copyInverse(inv);
          const tw = new Mat4().multiplyMatrices(meshWorld, bindInv).multiply(invBoneInv);
          boneTargets.set(bone, tw);
        }
      }
    }
    return { boneTargets, needsReset };
  },
  _applyBindPoseTargets(meshes, boneTargets) {
    const targetWorld = new Mat4();
    const parentInv = new Mat4();
    const localMat = new Mat4();
    const sortedBones = Array.from(boneTargets.keys()).sort(
      (a, b) => this._getNodeDepth(a) - this._getNodeDepth(b)
    );

    for (const bone of sortedBones) {
      targetWorld.copy(boneTargets.get(bone));
      if (bone.parent) {
        bone.parent.updateWorldMatrix(true, false);
        parentInv.copyInverse(bone.parent.matrixWorld);
        localMat.multiplyMatrices(parentInv, targetWorld);
      } else {
        localMat.copy(targetWorld);
      }
      localMat.decompose(bone.position, bone.quaternion, bone.scale);
      bone.updateMatrixWorld(true, false);
    }

    for (const sm of meshes) {
      if (sm?.skeleton) {
        sm.skeleton.update();
        sm.refreshSkinning();
      }
    }
  },
  _snapToBindPose(context) {
    const meshes = context?.skinnedMeshes;
    if (!meshes || !meshes.length) return false;
    const { boneTargets, needsReset } = this._computeBindPoseTargets(meshes);
    if (!needsReset || !boneTargets.size) return false;
    this._applyBindPoseTargets(meshes, boneTargets);
    return true;
  },
  _captureAndResetBindPose(context) {
    const meshes = context?.skinnedMeshes;
    if (!meshes || !meshes.length) return false;
    const { boneTargets, needsReset } = this._computeBindPoseTargets(meshes);
    if (!needsReset || !boneTargets.size) return false;

    for (const bone of boneTargets.keys()) {
      if (!this._savedBonePoses.has(bone)) {
        this._savedBonePoses.set(bone, {
          position: bone.position.clone(),
          quaternion: bone.quaternion.clone(),
          scale: bone.scale.clone(),
        });
      }
    }

    this._applyBindPoseTargets(meshes, boneTargets);
    return true;
  },
  _restoreBonePoses(target = null) {
    if (!this._savedBonePoses.size) {
      this._weightPaintMeshes.clear();
      return false;
    }

    const sortedBones = Array.from(this._savedBonePoses.keys()).sort(
      (a, b) => this._getNodeDepth(a) - this._getNodeDepth(b)
    );

    for (const bone of sortedBones) {
      const pose = this._savedBonePoses.get(bone);
      if (!bone || !pose) continue;
      bone.position.copy(pose.position);
      bone.quaternion.copy(pose.quaternion);
      bone.scale.copy(pose.scale);
      bone.updateMatrixWorld(true, false);
    }
    this._savedBonePoses.clear();

    const refreshed = new Set();
    const refreshMesh = (sm) => {
      if (!sm || !sm.isSkinnedMesh || !sm.skeleton || refreshed.has(sm)) return;
      refreshed.add(sm);
      sm.skeleton.update();
      sm.refreshSkinning();
    };

    for (const sm of this._weightPaintMeshes) {
      refreshMesh(sm);
    }
    this._weightPaintMeshes.clear();

    if (Array.isArray(target)) {
      for (const m of target) refreshMesh(m);
    } else if (target && typeof target.traverse === 'function') {
      target.traverse(refreshMesh);
    } else if (target) {
      refreshMesh(target);
    }
    return true;
  },
  enterWeightPaint(context) {
    if (!context || !context.hasSkinnedWeights) return false;

    if (!this.posePreview) {
      this._captureAndResetBindPose(context);
    }

    if (!this.selectedBone || !context.skinnedMeshes.some((sm) => sm.skeleton.bones.includes(this.selectedBone))) {
      this.selectedBone = findFirstWeightedBone(context.skinnedMeshes, context.selectedBone)
        || context.skinnedMeshes[0]?.skeleton?.bones?.[0]
        || null;
    }

    for (const sm of context.skinnedMeshes) {
      const vCount = sm.geometry?.attributes?.position?.count || 0;
      let saved = this._savedWeightState.get(sm);
      const origMat = saved ? saved.material : sm.material;
      const baseMat = Array.isArray(origMat) ? origMat.find(Boolean) : origMat;
      const side = baseMat?.side || 'front';
      if (!saved) {
        const origColorAttr = sm.geometry?.attributes?.color || null;
        const heatmapAttr = new BufferAttribute(new Float32Array(vCount * 3), 3);
        const heatmapMaterial = new StandardMaterial({
          color: 0xffffff,
          vertexColors: true,
          shininess: 0,
          fog: false,
          receiveShadow: false,
          side,
          isWeightHeatmap: true,
        });
        saved = {
          material: sm.material,
          colorAttr: origColorAttr,
          heatmapAttr,
          heatmapMaterial,
        };
        this._savedWeightState.set(sm, saved);
      } else {
        if (!saved.heatmapAttr || saved.heatmapAttr.count !== vCount) {
          saved.heatmapAttr = new BufferAttribute(new Float32Array(vCount * 3), 3);
        }
        if (!saved.heatmapMaterial) {
          saved.heatmapMaterial = new StandardMaterial({
            color: 0xffffff,
            vertexColors: true,
            shininess: 0,
            fog: false,
            receiveShadow: false,
            side,
            isWeightHeatmap: true,
          });
        }
      }
      const alreadyBound =
        sm.material === saved.heatmapMaterial &&
        sm.geometry?.attributes?.color === saved.heatmapAttr;
      const siVer = sm.geometry?.attributes?.skinIndex?.version ?? -1;
      const swVer = sm.geometry?.attributes?.skinWeight?.version ?? -1;
      sm.material = saved.heatmapMaterial;
      if (sm.geometry) {
        sm.geometry.attributes.color = saved.heatmapAttr;
      }
      if (
        !alreadyBound ||
        saved.lastHeatmapBone !== this.selectedBone ||
        saved.lastSiVer !== siVer ||
        saved.lastSwVer !== swVer
      ) {
        updateMeshWeightHeatmap(sm, this.selectedBone);
        saved.lastHeatmapBone = this.selectedBone;
        saved.lastSiVer = siVer;
        saved.lastSwVer = swVer;
      }
    }
    return true;
  },
  restoreWeightPaint(sceneOrMeshes = null, opts = {}) {
    if (!opts.preservePosePreview) {
      this.posePreview = false;
    }
    const restoreNode = (n) => {
      if (!n) return;
      const saved = this._savedWeightState.get(n);
      if (!saved) return;
      n.material = saved.material;
      if (n.geometry) {
        if (saved.colorAttr) {
          n.geometry.attributes.color = saved.colorAttr;
          saved.colorAttr.needsUpdate = true;
        } else {
          delete n.geometry.attributes.color;
        }
      }
      this._savedWeightState.delete(n);
    };

    const target = sceneOrMeshes
      || (this._attached && (typeof this._attached.getScene === 'function' ? this._attached.getScene() : this._attached.scene));
    if (target) {
      if (Array.isArray(target)) {
        for (const m of target) restoreNode(m);
      } else if (typeof target.traverse === 'function') {
        target.traverse(restoreNode);
      } else {
        restoreNode(target);
      }
    }
    if (!opts.preservePose) {
      this._restoreBonePoses(target);
    }
  },
  refreshHeatmaps(context) {
    if (!this.weightPaint || !context) return false;
    for (const sm of context.skinnedMeshes) {
      const saved = this._savedWeightState.get(sm);
      if (saved) {
        updateMeshWeightHeatmap(sm, this.selectedBone);
        saved.lastHeatmapBone = this.selectedBone;
        saved.lastSiVer = sm.geometry?.attributes?.skinIndex?.version ?? -1;
        saved.lastSwVer = sm.geometry?.attributes?.skinWeight?.version ?? -1;
      }
    }
    return true;
  },
  selectWeightBone(bone, context = null) {
    if (!bone || !bone.isBone) return false;
    this.selectedBone = bone;
    if (context) this.refreshHeatmaps(context);
    return true;
  },
  beginWeightStroke(skMesh) {
    if (!skMesh || !skMesh.geometry) return null;
    const geo = skMesh.geometry;
    const si = geo.attributes.skinIndex;
    const sw = geo.attributes.skinWeight;
    const pos = geo.attributes.position;
    if (!si || !sw || !pos) return null;

    const vCount = pos.count;
    const bones = skMesh.skeleton?.bones || [];
    for (let i = 0; i < bones.length; i++) {
      bones[i]?.updateWorldMatrix(true, false);
    }
    skMesh.skeleton?.update?.();
    if (!skMesh._world || skMesh._world.length < vCount * 3) {
      skMesh._world = new Float32Array(vCount * 3);
    }
    skMesh.computeSkinnedWorld(skMesh._world, vCount);

    let worldNormals = null;
    if (geo.attributes.normal) {
      if (!skMesh._worldNormals || skMesh._worldNormals.length < vCount * 3) {
        skMesh._worldNormals = new Float32Array(vCount * 3);
      }
      skMesh.computeSkinnedWorldNormals(skMesh._worldNormals, vCount);
      worldNormals = skMesh._worldNormals.slice();
    }

    return {
      skMesh,
      beforeIdx: si.array.slice(),
      beforeWt: sw.array.slice(),
      worldPos: skMesh._world.slice(),
      worldNormals,
      mask: new Float32Array(vCount),
      mirrorMask: new Float32Array(vCount),
      lastPoint: null,
      changed: false,
      needsSkinRefresh: false,
    };
  },
  cancelWeightStroke(stroke, opts = {}) {
    if (!stroke || !stroke.skMesh || !stroke.skMesh.geometry) return false;
    const skMesh = stroke.skMesh;
    const geo = skMesh.geometry;
    const si = geo.attributes.skinIndex;
    const sw = geo.attributes.skinWeight;
    if (!si || !sw) return false;
    if (stroke.changed) {
      si.array.set(stroke.beforeIdx);
      sw.array.set(stroke.beforeWt);
      si.needsUpdate = true;
      sw.needsUpdate = true;
      skMesh.refreshSkinning();
      const ctx = typeof opts.getContext === 'function' ? opts.getContext() : null;
      if (ctx) this.refreshHeatmaps(ctx);
      else if (this.weightPaint) updateMeshWeightHeatmap(skMesh, this.selectedBone);
      stroke.changed = false;
      stroke.needsSkinRefresh = false;
    }
    stroke.lastPoint = null;
    return true;
  },
  endWeightStroke(stroke, opts = {}) {
    if (!stroke || !stroke.changed) return null;
    const skMesh = stroke.skMesh;
    if (stroke.needsSkinRefresh) {
      skMesh.refreshSkinning();
      stroke.needsSkinRefresh = false;
    }
    const geo = skMesh.geometry;
    const afterIdx = geo.attributes.skinIndex.array.slice();
    const afterWt = geo.attributes.skinWeight.array.slice();
    const beforeIdx = stroke.beforeIdx;
    const beforeWt = stroke.beforeWt;
    const getContext = typeof opts.getContext === 'function' ? opts.getContext : null;

    const applyArrays = (idxArr, wtArr) => {
      const si = geo.attributes.skinIndex;
      const sw = geo.attributes.skinWeight;
      if (!si || !sw) return;
      si.array.set(idxArr);
      sw.array.set(wtArr);
      si.needsUpdate = true;
      sw.needsUpdate = true;
      skMesh.refreshSkinning();
      const ctx = getContext ? getContext() : null;
      if (ctx) this.refreshHeatmaps(ctx);
      else if (this.weightPaint) updateMeshWeightHeatmap(skMesh, this.selectedBone);
    };

    const label = this.weightBrushMode === 'erase'
      ? 'Borrar pesos'
      : this.weightBrushMode === 'smooth'
      ? 'Suavizar pesos'
      : this.weightBrushMode === 'fill'
      ? 'Rellenar pesos'
      : 'Pintar pesos';

    return {
      type: 'weightPaint',
      label,
      undo: () => applyArrays(beforeIdx, beforeWt),
      redo: () => applyArrays(afterIdx, afterWt),
    };
  },
};
