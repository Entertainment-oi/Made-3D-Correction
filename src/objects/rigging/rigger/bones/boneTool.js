import { Vec3 } from '../../../../math/Vec3.js';
import { Bone } from '../../../Bone.js';
import { isPointOnMirrorCenter, mirrorWorldPoint, pickRigSurface, setBoneWorldPosition } from '../../rigMath.js';
import { bindMeshesToSkeleton } from '../../skinWeights.js';
import { pickEndpoint2D } from '../../rigOverlay.js';

export const riggerBoneToolMethods = {
  tapBoneTool(localX, localY, W, H, camera, context, opts = {}) {
    const touch = Boolean(opts.touch);
    if (!context || !context.mesh) {
      return { action: 'noMesh', isWarn: true, message: 'Agrega o selecciona una malla primero para crear huesos.' };
    }

    const activeTip = this.activeTipBone && this._isNodeAlive(this.activeTipBone) ? this.activeTipBone : null;

    const ep = pickEndpoint2D(localX, localY, W, H, camera, context.allBones, { touch });
    if (ep) {
      if (activeTip && ep.bone === activeTip && (!ep.isTail || this.activeTipAttach === 'tail')) {
        this.activeTipBone = null;
        this.activeTipAttach = 'head';
        return {
          action: 'deselectTip',
          message: 'Hueso deseleccionado. Toca la malla para crear un hueso independiente o toca otro hueso.',
        };
      }

      if (
        activeTip &&
        ep.bone !== activeTip &&
        !(ep.bone.parent && ep.bone.parent.isBone) &&
        !(activeTip._isAncestor && activeTip._isAncestor(ep.bone))
      ) {
        const connectSingle = (parentBone, targetBone) => {
          targetBone.updateWorldMatrix(true, false);
          const worldPos = targetBone.getWorldPosition(new Vec3());
          const beforeParent = targetBone.parent;
          const beforeIndex = beforeParent ? beforeParent.children.indexOf(targetBone) : -1;
          const beforePos = targetBone.position.clone();
          const beforeQuat = targetBone.quaternion.clone();
          const beforeScale = targetBone.scale.clone();

          parentBone.add(targetBone);
          setBoneWorldPosition(targetBone, worldPos, true);

          return {
            bone: targetBone,
            beforeParent,
            beforeIndex,
            beforePos,
            beforeQuat,
            beforeScale,
            afterParent: parentBone,
            afterIndex: parentBone.children.indexOf(targetBone),
            afterPos: targetBone.position.clone(),
            afterQuat: targetBone.quaternion.clone(),
            afterScale: targetBone.scale.clone(),
          };
        };

        const recs = [connectSingle(activeTip, ep.bone)];

        if (this.mirror) {
          activeTip.updateWorldMatrix(true, false);
          const activeW = activeTip.getWorldPosition(new Vec3());
          const mirrorOpts = { axis: this.mirrorAxis, primaryMesh: context.mesh };
          let mParent = this.mirrorAxis === 'x' ? this._mirrorPairs.get(activeTip) : null;
          if (!mParent) {
            if (isPointOnMirrorCenter(context.root, activeW, context.mesh, mirrorOpts)) {
              mParent = activeTip;
            } else {
              mParent = this.resolveMirrorBone(activeTip, context.allBones, context.root, context.mesh);
            }
          }
          let mTarget = this.mirrorAxis === 'x' ? this._mirrorPairs.get(ep.bone) : null;
          if (!mTarget) {
            mTarget = this.resolveMirrorBone(ep.bone, context.allBones, context.root, context.mesh);
          }
          if (
            mParent &&
            mTarget &&
            this._isNodeAlive(mParent) &&
            this._isNodeAlive(mTarget) &&
            mParent !== mTarget &&
            mTarget !== ep.bone &&
            !(mTarget.parent && mTarget.parent.isBone) &&
            !(mParent._isAncestor && mParent._isAncestor(mTarget))
          ) {
            recs.push(connectSingle(mParent, mTarget));
          }
        }

        this.activeTipBone = ep.bone;
        this.activeTipAttach = 'head';
        this.selectedBone = ep.bone;
        this._invalidateScene(opts);

        const applyRec = (r, useAfter) => {
          const p = useAfter ? r.afterParent : r.beforeParent;
          const idx = useAfter ? r.afterIndex : r.beforeIndex;
          r.bone.removeFromParent();
          if (p) {
            const at = idx >= 0 ? Math.min(idx, p.children.length) : p.children.length;
            p.children.splice(at, 0, r.bone);
            r.bone.parent = p;
          }
          r.bone.position.copy(useAfter ? r.afterPos : r.beforePos);
          r.bone.quaternion.copy(useAfter ? r.afterQuat : r.beforeQuat);
          r.bone.scale.copy(useAfter ? r.afterScale : r.beforeScale);
          r.bone.updateMatrixWorld(true, true);
        };

        const command = {
          type: 'rigBoneConnect',
          label: 'Conectar huesos',
          undo: () => {
            for (let i = recs.length - 1; i >= 0; i--) applyRec(recs[i], false);
            this._invalidateScene(opts);
          },
          redo: () => {
            for (let i = 0; i < recs.length; i++) applyRec(recs[i], true);
            this._invalidateScene(opts);
          },
        };

        return {
          action: 'connectBones',
          bone: ep.bone,
          parentBone: activeTip,
          mirrorBone: recs[1]?.bone || null,
          command,
          message: `${activeTip.name} conectado con ${ep.bone.name}.`,
        };
      }

      this.activeTipBone = ep.bone;
      this.activeTipAttach = ep.attach || 'head';
      this.selectedBone = ep.bone;
      return {
        action: 'selectTip',
        bone: ep.bone,
        attach: this.activeTipAttach,
        message: `Hueso seleccionado (${ep.bone.name || 'Hueso'}). Toca la malla o un hueso libre para conectar.`,
      };
    }

    const ndcX = (localX / Math.max(1, W)) * 2 - 1;
    const ndcY = -(localY / Math.max(1, H)) * 2 + 1;
    const hit = pickRigSurface(camera, ndcX, ndcY, context.meshes, { magnet: this.magnet });
    if (!hit) {
      if (this.activeTipBone) {
        this.activeTipBone = null;
        this.activeTipAttach = 'head';
        return {
          action: 'deselectTip',
          message: 'Hueso deseleccionado. Toca la malla o un hueso para seguir editando.',
        };
      }
      return {
        action: 'miss',
        message: 'Toca sobre la malla (no el vacío) para colocar un hueso.',
      };
    }

    const worldPt = hit.point;
    const parentContainer = context.meshes.length === 1 && context.mesh ? context.mesh : context.root;
    if (!parentContainer) return { action: 'noContainer' };

    if (!activeTip) {
      const mirrorOpts = { axis: this.mirrorAxis, primaryMesh: context.mesh };
      const useMirror = this.mirror && !isPointOnMirrorCenter(context.root, worldPt, context.mesh, mirrorOpts);
      const b0 = new Bone();
      b0.name = this._nextBoneName(context.allBones, useMirror && this.mirrorAxis === 'x' ? '_L' : '');
      parentContainer.add(b0);
      setBoneWorldPosition(b0, worldPt);

      const added = [{ obj: b0, parent: parentContainer, index: parentContainer.children.indexOf(b0) }];
      let bm = null;

      if (useMirror) {
        const mPt = mirrorWorldPoint(context.root, worldPt, new Vec3(), mirrorOpts);
        bm = new Bone();
        bm.name = this.mirrorAxis === 'x'
          ? b0.name.replace(/_L$/, '_R')
          : `${b0.name}_Sym`;
        parentContainer.add(bm);
        setBoneWorldPosition(bm, mPt);
        if (this.mirrorAxis === 'x') {
          this._mirrorPairs.set(b0, bm);
          this._mirrorPairs.set(bm, b0);
        }
        added.push({ obj: bm, parent: parentContainer, index: parentContainer.children.indexOf(bm) });
      }

      this.activeTipBone = b0;
      this.activeTipAttach = 'head';
      this.selectedBone = b0;
      this._invalidateScene(opts);

      const command = {
        type: 'rigBoneAdd',
        label: 'Crear hueso',
        added,
        undo: () => {
          for (let i = added.length - 1; i >= 0; i--) {
            const { obj } = added[i];
            obj.removeFromParent();
          }
          this._invalidateScene(opts);
        },
        redo: () => {
          for (const { obj, parent, index } of added) {
            if (!parent.children.includes(obj)) {
              const at = index >= 0 ? Math.min(index, parent.children.length) : parent.children.length;
              parent.children.splice(at, 0, obj);
            }
            obj.parent = parent;
            obj.updateWorldMatrix(true, true);
          }
          this._invalidateScene(opts);
        },
      };

      return {
        action: 'startRoot',
        bone: b0,
        mirrorBone: bm,
        added,
        command,
        message: `${b0.name} colocado. Toca otro punto de la malla para crear y conectar el siguiente hueso.`,
      };
    }

    activeTip.updateWorldMatrix(true, false);
    const activeW = activeTip.getWorldPosition(new Vec3());
    const mirrorOpts = { axis: this.mirrorAxis, primaryMesh: context.mesh };
    const isSymmetricTarget = this.mirror && !isPointOnMirrorCenter(context.root, worldPt, context.mesh, mirrorOpts);

    let mirrorParent = null;
    if (isSymmetricTarget) {
      const twin = (this.mirrorAxis === 'x' ? this._mirrorPairs.get(activeTip) : null)
        || this.resolveMirrorBone(activeTip, context.allBones, context.root, context.mesh);
      if (twin && this._isNodeAlive(twin)) {
        mirrorParent = twin;
      } else if (isPointOnMirrorCenter(context.root, activeW, context.mesh, mirrorOpts)) {
        mirrorParent = activeTip;
      }
    }

    const bChild = new Bone();
    bChild.name = this._nextBoneName(context.allBones, mirrorParent && this.mirrorAxis === 'x' ? '_L' : '');
    activeTip.add(bChild);
    setBoneWorldPosition(bChild, worldPt);

    const added = [{ obj: bChild, parent: activeTip, index: activeTip.children.indexOf(bChild) }];
    let bMirror = null;

    if (mirrorParent) {
      const mPt = mirrorWorldPoint(context.root, worldPt, new Vec3(), mirrorOpts);
      bMirror = new Bone();
      bMirror.name = this.mirrorAxis === 'x'
        ? bChild.name.replace(/_L$/, '_R')
        : `${bChild.name}_Sym`;
      mirrorParent.add(bMirror);
      setBoneWorldPosition(bMirror, mPt);
      if (this.mirrorAxis === 'x') {
        this._mirrorPairs.set(bChild, bMirror);
        this._mirrorPairs.set(bMirror, bChild);
      }
      added.push({ obj: bMirror, parent: mirrorParent, index: mirrorParent.children.indexOf(bMirror) });
    }

    this.activeTipBone = bChild;
    this.activeTipAttach = 'head';
    this.selectedBone = bChild;
    this._invalidateScene(opts);

    const command = {
      type: 'rigBoneAdd',
      label: 'Crear hueso conectado',
      added,
      undo: () => {
        for (let i = added.length - 1; i >= 0; i--) {
          added[i].obj.removeFromParent();
        }
        this._invalidateScene(opts);
      },
      redo: () => {
        for (const { obj, parent, index } of added) {
          if (!parent.children.includes(obj)) {
            const at = index >= 0 ? Math.min(index, parent.children.length) : parent.children.length;
            parent.children.splice(at, 0, obj);
          }
          obj.parent = parent;
          obj.updateWorldMatrix(true, true);
        }
        this._invalidateScene(opts);
      },
    };

    return {
      action: 'chainChild',
      bone: bChild,
      mirrorBone: bMirror,
      added,
      command,
      message: `${bChild.name} conectado a ${activeTip.name}.`,
    };
  },
  bindRig(context, options = {}) {
    this.restoreWeightPaint(options.scene || context?.skinnedMeshes);

    if (!context || !context.meshes || !context.meshes.length) {
      return { ok: false, isWarn: true, message: 'No hay una malla válida en la escena para fijar el esqueleto.' };
    }
    if (!context.allBones || !context.allBones.length) {
      return { ok: false, isWarn: true, message: 'Crea primero al menos un hueso con la herramienta "Hueso".' };
    }

    const res = bindMeshesToSkeleton(context.meshes, context.allBones, options);
    if (!res.ok) {
      return { ok: false, isWarn: true, message: 'No se pudo fijar el esqueleto.' };
    }

    this.boneTool = false;
    this.activeTipBone = null;
    this._invalidateScene(options);

    const undo = () => {
      this.restoreWeightPaint(options.scene || context?.skinnedMeshes);
      const undoMap = res.undo();
      this._invalidateScene(options);
      return undoMap;
    };

    const redo = () => {
      this.restoreWeightPaint(options.scene || context?.skinnedMeshes);
      const redoMap = res.redo();
      this._invalidateScene(options);
      return redoMap;
    };

    return {
      ...res,
      undo,
      redo,
      message: `Esqueleto fijado con pesos automáticos (${res.bones.length} huesos). Listo para posar en General o editar Pesos.`,
    };
  },
};
