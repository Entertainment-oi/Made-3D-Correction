import { Vec3 } from '../../../../math/Vec3.js';
import { clientToLocalPoint } from '../../../../core/viewportCoords.js';
import { isPointOnMirrorCenter, isRigMesh, mirrorWorldPoint, pickRigSurface, projectScreenToWorldPlane, setBoneWorldPosition } from '../../rigMath.js';
import { RIG_STRENGTH_MIN } from '../../skinWeights.js';
import { pickBoneSegment2D, pickEndpoint2D } from '../../rigOverlay.js';

export const riggerAttachMethods = {
  attach(opts = {}) {
    this.detach();
    const domElement = opts.domElement;
    if (!domElement || typeof domElement.addEventListener !== 'function') return this;

    this._attached = opts;

    const resolveTarget = () =>
      typeof opts.pointerDownTarget === 'function'
        ? opts.pointerDownTarget()
        : (opts.pointerDownTarget || domElement);
    const resolveCamera = () => (typeof opts.getCamera === 'function' ? opts.getCamera() : opts.camera);
    const resolveControls = () => (typeof opts.getControls === 'function' ? opts.getControls() : opts.controls);
    const resolveControlsEnabled = () =>
      typeof opts.getControlsEnabled === 'function' ? Boolean(opts.getControlsEnabled()) : true;
    const resolveContext = () => (typeof opts.getContext === 'function' ? opts.getContext() : null);
    const getDims = () => ({
      W: Math.max(1, (opts.referenceElement || domElement).clientWidth || 1),
      H: Math.max(1, (opts.referenceElement || domElement).clientHeight || 1),
    });

    const resolveScene = () => (typeof opts.getScene === 'function' ? opts.getScene() : opts.scene);
    const resolveCameraPos = (cam) => {
      if (!cam) return null;
      cam.updateMatrixWorld?.(true, false);
      const ce = cam.matrixWorld?.elements;
      return ce ? new Vec3(ce[12], ce[13], ce[14]) : (cam.position ? cam.position.clone() : null);
    };
    const resolveWeightOccluders = (ctx, targetMeshes) => {
      const targetSet = new Set(targetMeshes || []);
      const out = [];
      const seen = new Set();
      const pushIfOccluder = (m) => {
        if (!m || seen.has(m) || targetSet.has(m)) return;
        if (!isRigMesh(m) || m.isGizmo || m.isTransformGizmo || m.isParticleMesh) return;
        seen.add(m);
        out.push(m);
      };
      if (ctx?.meshes) {
        for (let i = 0; i < ctx.meshes.length; i++) pushIfOccluder(ctx.meshes[i]);
      }
      const scene = resolveScene();
      if (scene && typeof scene.traverse === 'function') {
        scene.traverse(pushIfOccluder);
      }
      return out;
    };

    const stepWeightMove = (cam, ctx, st, ndcX, ndcY) => {
      const targets = st.weightStroke?.skMesh
        ? [st.weightStroke.skMesh]
        : (ctx?.skinnedMeshes || []);
      const occluders = targets.length ? resolveWeightOccluders(ctx, targets) : null;
      const hit = targets.length
        ? pickRigSurface(cam, ndcX, ndcY, targets, { magnet: false, occluders })
        : null;
      if (hit) {
        if (st.eyedropper && this.selectedBone) {
          const sampled = this.sampleWeightAt(hit.mesh, hit.point, this.selectedBone);
          this.setBrushStrength(Math.max(RIG_STRENGTH_MIN, sampled));
          this._emitStateChange();
          this.hover = this._mirrorHitInfo(hit, ctx?.root);
          return hit;
        }
        if (!st.weightStroke) {
          st.weightStroke = this.beginWeightStroke(hit.mesh);
        }
        const ctrl = resolveControls();
        if (ctrl && ctrl.enabled) {
          if (typeof ctrl.cancelPointer === 'function') ctrl.cancelPointer(st.id);
          ctrl.enabled = false;
          st.controlsPaused = true;
        }
        this.isPainting = true;
        const pendingStart =
          st.pendingStartPoint &&
          (!st.pendingStartMesh || st.pendingStartMesh === hit.mesh)
            ? st.pendingStartPoint
            : null;
        st.pendingStartPoint = null;
        st.pendingStartMesh = null;

        const camPos = resolveCameraPos(cam);
        if (st.weightStroke && (this.selectedBone || this.weightBrushMode === 'smooth')) {
          if (this.applyWeightBrushStrokeAt(hit.mesh, hit.point, this.selectedBone, ctx?.root, st.weightStroke, pendingStart, hit.normal, camPos)) {
            st.weightStroke.changed = true;
          }
        }
        this.hover = this._mirrorHitInfo(hit, ctx?.root, st.weightStroke?.worldPos || null);
      } else {
        if (st.weightStroke) st.weightStroke.lastPoint = null;
        st.pendingStartPoint = null;
        st.pendingStartMesh = null;
        this.hover = null;
      }
      return hit;
    };

    const flushPendingWeightMoves = () => {
      this._weightMoveRaf = 0;
      const st = this._pointerState;
      if (!this.enabled || !st || st.mode !== 'weights' || !this._pendingWeightMoves.length) {
        this._pendingWeightMoves.length = 0;
        return;
      }
      const cam = resolveCamera();
      const ctx = resolveContext();
      if (!cam || !ctx?.hasSkinnedWeights) {
        this._pendingWeightMoves.length = 0;
        return;
      }
      const pts = this._pendingWeightMoves;
      for (let i = 0; i < pts.length; i++) {
        stepWeightMove(cam, ctx, st, pts[i].x, pts[i].y);
      }
      pts.length = 0;
    };

    const scheduleWeightMoveFlush = () => {
      if (this._weightMoveRaf) return;
      if (typeof requestAnimationFrame === 'function') {
        this._weightMoveRaf = requestAnimationFrame(flushPendingWeightMoves);
      } else {
        flushPendingWeightMoves();
      }
    };

    const onPointerDown = (e) => {
      if (!this.enabled) return;
      const targetEl = resolveTarget();
      if (targetEl && e.target !== targetEl) return;
      this._pointers.add(e.pointerId);

      const ctrl = resolveControls();
      if (this._pointers.size > 1) {
        this._cancelPendingWeightMove();
        this._smoothFilter = null;
        this._releasePointerCapture();
        this._activePointerId = null;
        if (this._pointerState?.controlsPaused && ctrl) {
          ctrl.enabled = resolveControlsEnabled();
        }
        if (this._pointerState?.mode === 'weights' && this._pointerState.weightStroke) {
          if (!this._pointerState.moved) {
            this.cancelWeightStroke(this._pointerState.weightStroke, { getContext: resolveContext });
          } else if (this._pointerState.weightStroke.changed) {
            const cmd = this.endWeightStroke(this._pointerState.weightStroke, { getContext: resolveContext });
            if (cmd) opts.onHistoryCommand?.(cmd);
          }
        }
        this._pointerState = null;
        this.isPainting = false;
        this._pointerScreen = null;
        return;
      }

      if (e.pointerType === 'mouse' && e.button !== 0) return;

      const [lx, ly] = clientToLocalPoint(opts.referenceElement || domElement, e);
      const isTouch = e.pointerType !== 'mouse';

      if (this.boneTool) {
        const ctx = resolveContext();
        const cam = resolveCamera();
        let drag = null;
        let controlsPaused = false;
        const controlsWereEnabled = ctrl ? ctrl.enabled : true;

        if (ctx && cam && ctx.allBones?.length) {
          const { W, H } = getDims();
          const ep = pickEndpoint2D(lx, ly, W, H, cam, ctx.allBones, { touch: isTouch });
          if (ep && !ep.isTail && ep.bone) {
            const bone = ep.bone;
            bone.updateWorldMatrix(true, false);
            const startWorld = bone.getWorldPosition(new Vec3());
            const captureChildren = (parentBone) => {
              const list = [];
              if (!parentBone.children) return list;
              for (const ch of parentBone.children) {
                if (!ch || !ch.isBone) continue;
                ch.updateWorldMatrix(true, false);
                list.push({
                  bone: ch,
                  startWorld: ch.getWorldPosition(new Vec3()),
                  beforePos: ch.position.clone(),
                  beforeQuat: ch.quaternion.clone(),
                  beforeScale: ch.scale.clone(),
                });
              }
              return list;
            };

            let mirrorBone = null;
            if (this.mirror && !isPointOnMirrorCenter(ctx.root, startWorld, ctx.mesh, { axis: this.mirrorAxis })) {
              const resolved = this.resolveMirrorBone(bone, ctx.allBones, ctx.root, ctx.mesh);
              if (resolved && resolved !== bone && this._isNodeAlive(resolved)) {
                mirrorBone = resolved;
                mirrorBone.updateWorldMatrix(true, false);
              }
            }

            drag = {
              bone,
              startWorld,
              beforePos: bone.position.clone(),
              beforeQuat: bone.quaternion.clone(),
              beforeScale: bone.scale.clone(),
              children: captureChildren(bone),
              mirrorBone,
              mirrorStartWorld: mirrorBone ? mirrorBone.getWorldPosition(new Vec3()) : null,
              beforeMirrorPos: mirrorBone ? mirrorBone.position.clone() : null,
              beforeMirrorQuat: mirrorBone ? mirrorBone.quaternion.clone() : null,
              beforeMirrorScale: mirrorBone ? mirrorBone.scale.clone() : null,
              mirrorChildren: mirrorBone ? captureChildren(mirrorBone) : [],
              didApply: false,
            };

            if (ctrl) {
              if (typeof ctrl.cancelPointer === 'function') ctrl.cancelPointer(e.pointerId);
              ctrl.enabled = false;
              controlsPaused = true;
            }
          }
        }

        this._pointerState = {
          mode: 'bone',
          id: e.pointerId,
          startX: lx,
          startY: ly,
          moved: false,
          isTouch,
          drag,
          controlsPaused,
          controlsWereEnabled,
        };
        return;
      }

      if (this.weightPaint) {
        const gizmo = typeof opts.getGizmo === 'function' ? opts.getGizmo() : opts.gizmo;
        if (this.posePreview && gizmo && gizmo.enabled && (gizmo.drag || gizmo.pick?.(lx, ly))) {
          return;
        }
        const ctx = resolveContext();
        const cam = resolveCamera();
        if (!ctx?.hasSkinnedWeights || !cam) return;

        const { W, H } = getDims();
        const ndcX = (lx / W) * 2 - 1;
        const ndcY = -(ly / H) * 2 + 1;
        const occluders = resolveWeightOccluders(ctx, ctx.skinnedMeshes);
        const hit = pickRigSurface(cam, ndcX, ndcY, ctx.skinnedMeshes, { magnet: false, occluders });
        const boneEp = pickEndpoint2D(lx, ly, W, H, cam, ctx.allBones, { touch: isTouch });
        const boneSeg = boneEp
          ? boneEp.displayBone
          : pickBoneSegment2D(lx, ly, W, H, cam, ctx.allBones, { touch: isTouch });

        this._pointerScreen = { x: lx, y: ly };
        if (!hit && !boneSeg) {
          this.hover = null;
          return;
        }

        const controlsWereEnabled = ctrl ? ctrl.enabled : true;
        if (ctrl) {
          if (typeof ctrl.cancelPointer === 'function') ctrl.cancelPointer(e.pointerId);
          ctrl.enabled = false;
        }

        this._cancelPendingWeightMove();
        const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
        this._smoothFilter = { x: ndcX, y: ndcY, t: nowMs };

        const isEyedropper = this.weightBrushMode === 'eyedropper';
        const startedOnMesh = Boolean(hit);
        const deferPaintForBone = Boolean(startedOnMesh && boneSeg && !isEyedropper);
        const stroke = startedOnMesh && !isEyedropper && !deferPaintForBone ? this.beginWeightStroke(hit.mesh) : null;
        let paintedNow = false;
        const camPos = resolveCameraPos(cam);
        if (isEyedropper && startedOnMesh && this.selectedBone && !boneSeg) {
          const sampled = this.sampleWeightAt(hit.mesh, hit.point, this.selectedBone, stroke?.worldPos ? { worldPos: stroke.worldPos } : {});
          this.setBrushStrength(Math.max(RIG_STRENGTH_MIN, sampled));
          this._emitStatus(`Peso muestreado (${this.selectedBone.name || 'Hueso'}): ${sampled.toFixed(2)}`);
          this._emitStateChange();
        } else if (startedOnMesh && stroke && (this.selectedBone || this.weightBrushMode === 'smooth')) {
          if (this.applyWeightBrushStrokeAt(hit.mesh, hit.point, this.selectedBone, ctx.root, stroke, null, hit.normal, camPos)) {
            stroke.changed = true;
            paintedNow = true;
          }
        }

        if (startedOnMesh) {
          this._activePointerId = e.pointerId;
          this._captureEl = targetEl || domElement;
          try {
            this._captureEl.setPointerCapture?.(e.pointerId);
          } catch (_) {}
        }

        this.isPainting = Boolean(startedOnMesh && !isEyedropper && !deferPaintForBone);
        this.hover = hit ? this._mirrorHitInfo(hit, ctx.root, stroke?.worldPos || null) : null;

        this._pointerState = {
          mode: 'weights',
          id: e.pointerId,
          startX: lx,
          startY: ly,
          moved: false,
          startedOnMesh,
          deferPaintForBone,
          isTouch,
          boneCandidate: boneSeg,
          pendingStartPoint: deferPaintForBone && hit.point ? hit.point.clone() : null,
          pendingStartMesh: deferPaintForBone ? hit.mesh : null,
          weightStroke: stroke,
          paintedNow,
          eyedropper: isEyedropper && startedOnMesh && !boneSeg,
          controlsPaused: Boolean(ctrl),
          controlsWereEnabled,
        };
      }
    };

    const onPointerMove = (e) => {
      if (!this.enabled) return;
      const cam = resolveCamera();
      if (!cam) return;
      const refEl = opts.referenceElement || domElement;
      const [lx, ly] = clientToLocalPoint(refEl, e);
      const { W, H } = getDims();
      const ndcX = (lx / W) * 2 - 1;
      const ndcY = -(ly / H) * 2 + 1;

      if (this.weightPaint && !this._pointerState && e.pointerType === 'mouse') {
        this._pointerScreen = { x: lx, y: ly };
        const ctx = resolveContext();
        if (ctx?.hasSkinnedWeights) {
          const occluders = resolveWeightOccluders(ctx, ctx.skinnedMeshes);
          const hit = pickRigSurface(cam, ndcX, ndcY, ctx.skinnedMeshes, { magnet: false, occluders });
          this.hover = hit ? this._mirrorHitInfo(hit, ctx.root) : null;
        }
      }

      if (!this._pointerState || this._pointerState.id !== e.pointerId) return;

      const dist = Math.hypot(lx - this._pointerState.startX, ly - this._pointerState.startY);
      if (dist > 6) this._pointerState.moved = true;

      if (this._pointerState.mode === 'bone' && this._pointerState.moved && this._pointerState.drag) {
        const drag = this._pointerState.drag;
        const ctx = resolveContext();
        let targetWorld = null;
        if (this.magnet && ctx?.meshes?.length) {
          const hit = pickRigSurface(cam, ndcX, ndcY, ctx.meshes, { magnet: true });
          if (hit) targetWorld = hit.point;
        }
        if (!targetWorld) {
          targetWorld = projectScreenToWorldPlane(cam, ndcX, ndcY, drag.startWorld, new Vec3());
        }

        setBoneWorldPosition(drag.bone, targetWorld, true);
        for (const c of drag.children) {
          setBoneWorldPosition(c.bone, c.startWorld, true);
        }

        if (drag.mirrorBone) {
          const mRoot = ctx?.root || ctx?.mesh || drag.bone;
          const mWorld = mirrorWorldPoint(mRoot, targetWorld, new Vec3(), {
            axis: this.mirrorAxis,
            primaryMesh: ctx?.mesh,
          });
          setBoneWorldPosition(drag.mirrorBone, mWorld, true);
          for (const c of drag.mirrorChildren) {
            setBoneWorldPosition(c.bone, c.startWorld, true);
          }
        }

        if (ctx?.skinnedMeshes?.length) {
          for (const sm of ctx.skinnedMeshes) {
            if (sm?.skeleton) {
              sm.skeleton.update();
              sm.refreshSkinning();
            }
          }
        }

        drag.didApply = true;
        this.activeTipBone = drag.bone;
        this.activeTipAttach = 'head';
        this.selectedBone = drag.bone;
        this._invalidateScene();
        return;
      }

      if (this._pointerState.mode === 'weights') {
        const events = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : null;
        const list = events && events.length ? events : [e];
        const evLast = list[list.length - 1];
        const [sx, sy] = clientToLocalPoint(refEl, evLast);
        this._pointerScreen = { x: sx, y: sy };

        if ((!this._pointerState.startedOnMesh || this._pointerState.deferPaintForBone) && !this._pointerState.moved) {
          return;
        }

        const nowBase = typeof performance !== 'undefined' ? performance.now() : Date.now();
        if (list.length >= 2) {
          const midEv = list[list.length >> 1];
          const [mx, my] = clientToLocalPoint(refEl, midEv);
          const midSm = this._filterWeightStrokePoint((mx / W) * 2 - 1, -(my / H) * 2 + 1, nowBase - 4);
          const endSm = this._filterWeightStrokePoint((sx / W) * 2 - 1, -(sy / H) * 2 + 1, nowBase);
          this._pendingWeightMoves[0] = midSm;
          this._pendingWeightMoves[1] = endSm;
          this._pendingWeightMoves.length = 2;
        } else {
          const endSm = this._filterWeightStrokePoint((sx / W) * 2 - 1, -(sy / H) * 2 + 1, nowBase);
          this._pendingWeightMoves[0] = endSm;
          this._pendingWeightMoves.length = 1;
        }
        scheduleWeightMoveFlush();
      }
    };

    const endPointer = (e) => {
      this._pointers.delete(e.pointerId);
      if (!this._pointerState || this._pointerState.id !== e.pointerId) return;

      const st = this._pointerState;
      if (st.mode === 'weights' && ((st.startedOnMesh && !st.deferPaintForBone) || st.moved) && !st.eyedropper) {
        const [lx, ly] = clientToLocalPoint(opts.referenceElement || domElement, e);
        const { W, H } = getDims();
        const endNdcX = (lx / W) * 2 - 1;
        const endNdcY = -(ly / H) * 2 + 1;
        const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
        const f = this._smoothFilter;
        const tail = f
          ? { x: f.x + (endNdcX - f.x) * 0.72, y: f.y + (endNdcY - f.y) * 0.72 }
          : this._filterWeightStrokePoint(endNdcX, endNdcY, nowMs);
        if (!this._pendingWeightMoves.length) {
          this._pendingWeightMoves.push(tail);
        } else {
          this._pendingWeightMoves[this._pendingWeightMoves.length - 1] = tail;
        }
        flushPendingWeightMoves();
      } else {
        this._cancelPendingWeightMove();
      }

      this._smoothFilter = null;
      this._releasePointerCapture(e.pointerId);
      this._activePointerId = null;
      this._pointerState = null;
      this.isPainting = false;
      if (st.isTouch) this._pointerScreen = null;

      if (st.controlsPaused) {
        const ctrl = resolveControls();
        if (ctrl) ctrl.enabled = st.controlsWereEnabled && resolveControlsEnabled();
      }

      if (st.mode === 'bone') {
        if (!st.moved) {
          const [lx, ly] = clientToLocalPoint(opts.referenceElement || domElement, e);
          const { W, H } = getDims();
          const cam = resolveCamera();
          const ctx = resolveContext();
          const res = this.tapBoneTool(lx, ly, W, H, cam, ctx, { touch: st.isTouch });
          if (res.command) opts.onHistoryCommand?.(res.command);
          if (res.message) this._emitStatus(res.message, Boolean(res.isWarn));
          this._emitStateChange();
          return;
        }
        if (st.drag?.didApply) {
          const drag = st.drag;
          const snapshots = [
            {
              bone: drag.bone,
              beforePos: drag.beforePos,
              beforeQuat: drag.beforeQuat,
              beforeScale: drag.beforeScale,
              afterPos: drag.bone.position.clone(),
              afterQuat: drag.bone.quaternion.clone(),
              afterScale: drag.bone.scale.clone(),
            },
            ...drag.children.map((c) => ({
              bone: c.bone,
              beforePos: c.beforePos,
              beforeQuat: c.beforeQuat,
              beforeScale: c.beforeScale,
              afterPos: c.bone.position.clone(),
              afterQuat: c.bone.quaternion.clone(),
              afterScale: c.bone.scale.clone(),
            })),
          ];
          if (drag.mirrorBone) {
            snapshots.push({
              bone: drag.mirrorBone,
              beforePos: drag.beforeMirrorPos,
              beforeQuat: drag.beforeMirrorQuat,
              beforeScale: drag.beforeMirrorScale,
              afterPos: drag.mirrorBone.position.clone(),
              afterQuat: drag.mirrorBone.quaternion.clone(),
              afterScale: drag.mirrorBone.scale.clone(),
            });
            for (const c of drag.mirrorChildren) {
              snapshots.push({
                bone: c.bone,
                beforePos: c.beforePos,
                beforeQuat: c.beforeQuat,
                beforeScale: c.beforeScale,
                afterPos: c.bone.position.clone(),
                afterQuat: c.bone.quaternion.clone(),
                afterScale: c.bone.scale.clone(),
              });
            }
          }

          const applySnapshots = (useAfter) => {
            for (const s of snapshots) {
              s.bone.position.copy(useAfter ? s.afterPos : s.beforePos);
              s.bone.quaternion.copy(useAfter ? s.afterQuat : s.beforeQuat);
              s.bone.scale.copy(useAfter ? s.afterScale : s.beforeScale);
              s.bone.updateMatrixWorld(true, true);
            }
            const ctx = resolveContext();
            if (ctx?.skinnedMeshes?.length) {
              for (const sm of ctx.skinnedMeshes) {
                if (sm?.skeleton) {
                  sm.skeleton.update();
                  sm.refreshSkinning();
                }
              }
            }
            this._invalidateScene();
          };

          opts.onHistoryCommand?.({
            type: 'rigBoneMove',
            label: 'Mover articulación',
            undo: () => applySnapshots(false),
            redo: () => applySnapshots(true),
          });
          this._emitStatus(`Articulación reposicionada (${drag.bone.name || 'Hueso'}).`);
          this._emitStateChange();
        }
        return;
      }

      if (st.mode === 'weights') {
        if (st.eyedropper) {
          this.setWeightBrushMode('fill');
          this._emitStatus(`Rellenar activado con peso ${(this.brushStrength).toFixed(2)}.`);
          this._emitStateChange();
          return;
        }
        if (!st.moved && st.boneCandidate) {
          const ctx = resolveContext();
          this.selectWeightBone(st.boneCandidate, ctx);
          opts.onSelectBone?.(st.boneCandidate);
          this._emitStatus(`Pesos del hueso: ${st.boneCandidate.name || `Hueso #${st.boneCandidate.id}`}`);
          this._emitStateChange();
        } else if (st.weightStroke?.changed) {
          const cmd = this.endWeightStroke(st.weightStroke, { getContext: resolveContext });
          if (cmd) opts.onHistoryCommand?.(cmd);
        }
      }
    };

    const onBlur = () => {
      this._cancelPendingWeightMove();
      this._smoothFilter = null;
      this._releasePointerCapture();
      this._activePointerId = null;
      this._pointers.clear();
      if (this._pointerState?.controlsPaused) {
        const ctrl = resolveControls();
        if (ctrl) ctrl.enabled = resolveControlsEnabled();
      }
      if (this._pointerState?.weightStroke?.changed) {
        const cmd = this.endWeightStroke(this._pointerState.weightStroke, { getContext: resolveContext });
        if (cmd) opts.onHistoryCommand?.(cmd);
      }
      this._pointerState = null;
      this.isPainting = false;
    };

    const onPointerLeave = () => {
      if (!this._pointerState) {
        this.hover = null;
        this._pointerScreen = null;
      }
    };

    domElement.addEventListener('pointerdown', onPointerDown);
    domElement.addEventListener('pointerleave', onPointerLeave);
    if (typeof window !== 'undefined') {
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', endPointer);
      window.addEventListener('pointercancel', endPointer);
      window.addEventListener('blur', onBlur);
    }

    this._cleanup = () => {
      this._cancelPendingWeightMove();
      this._releasePointerCapture();
      domElement.removeEventListener('pointerdown', onPointerDown);
      domElement.removeEventListener('pointerleave', onPointerLeave);
      if (typeof window !== 'undefined') {
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', endPointer);
        window.removeEventListener('pointercancel', endPointer);
        window.removeEventListener('blur', onBlur);
      }
    };
    return this;
  },
};
