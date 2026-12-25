import { clientToLocalPoint } from '../../../core/viewportCoords.js';
import { screenRay, LABEL } from '../../../gizmo/GizmoTransform.js';
import { syncMeshSubsurf, snapshotMeshModelingState } from '../../SubdivisionSurface.js';

export const meshEditorAttachMethods = {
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

    const toXY = (e) => {
      const rectEl = resolveTarget() || domElement;
      return clientToLocalPoint(rectEl, e, this._W, this._H);
    };

    const onPointerDown = (e) => {
      if (!this.enabled) return;
      const targetEl = resolveTarget();
      if (targetEl && e.target !== targetEl) return;
      const pid = e.pointerId ?? 1;
      const pType = e.pointerType || 'mouse';
      if (pType === 'mouse' && (e.buttons === undefined || (e.buttons & ~1) === 0)) {
        for (const [id, pt] of this._pointerTypes) {
          if (id !== pid && pt === 'mouse') {
            this._pointers.delete(id);
            this._pointerTypes.delete(id);
          }
        }
      } else if (pType === 'touch' && e.isPrimary === true) {
        for (const [id, pt] of this._pointerTypes) {
          if (id !== pid && pt === 'touch') {
            this._pointers.delete(id);
            this._pointerTypes.delete(id);
          }
        }
      }
      if (this.drag && this.drag.type === 'rotate' && pid !== this.drag.id) {
        e.stopImmediatePropagation?.();
        e.preventDefault?.();
        return;
      }
      this._pointers.add(pid);
      this._pointerTypes.set(pid, pType);

      if (this._pointers.size > 1) {
        this._clearLongPress();
        this._tap = null;
        this._holdState = null;
        this._autoMultiSnapshot = null;
        if (this.drag) this.cancelDrag();
        if (this.cutDrag) this.cancelCutDrag();
        if (this.boxDrag) this.cancelBoxDrag();
        const ctrl = resolveControls();
        if (ctrl) ctrl.enabled = true;
        return;
      }

      if (e.pointerType === 'mouse' && e.button !== 0) return;

      const cam = resolveCamera();
      if (!cam || !this.mesh) return;
      const [x, y] = toXY(e);
      const touch = e.pointerType !== 'mouse';

      if (this.cutTool) {
        if (this.cutTool === 'scissors') {
          const snap = this._snapPointOnMesh(cam, x, y, touch);
          if (!snap) {
            return;
          }
          e.stopImmediatePropagation();
          e.preventDefault();
          const ctrl = resolveControls();
          this._tap = null;
          this._holdState = null;
          this._clearLongPress();
          if (!this.pointCut.a) {
            this.cutDrag = {
              mode: 'pointA',
              id: e.pointerId,
              ctrl: ctrl?.enabled ?? true,
            };
            this.pointCut.a = snap;
            this.pointCut.b = null;
            this.pointCut.dragXY = null;
            this.pointCut.hover = null;
            this._attached?.onReadoutChange?.(
              snap.snappedToVertex
                ? 'Punto 1 en vértice (imán) · suelta para fijar'
                : 'Punto 1 en arista · desliza y suelta para fijar'
            );
          } else {
            this.cutDrag = {
              mode: 'pointB',
              id: e.pointerId,
              ctrl: ctrl?.enabled ?? true,
            };
            this.pointCut.b = snap;
            this.pointCut.dragXY = { x, y };
            this.pointCut.hover = null;
            this._attached?.onReadoutChange?.(
              snap.snappedToVertex
                ? 'Punto 2 en vértice (imán) · suelta para cortar'
                : 'Punto 2 · arrastra hasta otra arista y suelta para cortar'
            );
          }
          if (ctrl) ctrl.enabled = false;
          this._captureEl = targetEl || domElement;
          try { this._captureEl.setPointerCapture(e.pointerId); } catch (_) {}
          return;
        }
        if (this.cutTool === 'loop') {
          this.mesh.updateWorldMatrix(true, false);
          const ray = screenRay(cam, this._ray, x, y, this._W, this._H);
          this._cutInvMat.copyInverse(this.mesh.matrixWorld);
          const hitBase = this.baseMesh ? this.baseMesh.raycastFace(ray, this._cutInvMat) : null;
          const hitMesh = hitBase ? null : this._ray.intersectObject(this.mesh, false);
          if (!hitBase && (!hitMesh || !hitMesh.length)) {
            return;
          }
        }
        e.stopImmediatePropagation();
        e.preventDefault();
        const ctrl = resolveControls();
        this.cutDrag = {
          mode: this.cutTool,
          x0: x,
          y0: y,
          x1: x,
          y1: y,
          id: e.pointerId,
          ctrl: ctrl?.enabled ?? true,
          lockedVertical: null,
          preview: null,
        };
        if (ctrl) ctrl.enabled = false;
        this._captureEl = targetEl || domElement;
        try { this._captureEl.setPointerCapture(e.pointerId); } catch (_) {}
        this._attached?.onReadoutChange?.(
          this.cutTool === 'loop'
            ? 'Arrastra → corte vertical · Arrastra ↑↓ corte horizontal'
            : 'Traza una línea sobre las caras para cortar'
        );
        return;
      }

      const gPick = this._pickGizmo(cam, x, y, touch);
      if (gPick) {
        const d = this._beginDrag(gPick, x, y, e);
        if (d) {
          e.stopImmediatePropagation();
          e.preventDefault();
          this.drag = d;
          this._tap = null;
          this._holdState = null;
          this._autoMultiSnapshot = null;
          this._clearLongPress();
          const ctrl = resolveControls();
          if (ctrl) ctrl.enabled = false;
          this._captureEl = targetEl || domElement;
          try { this._captureEl.setPointerCapture(e.pointerId); } catch (_) {}
          this.info = { mode: d.type, key: d.key, text: '' };
          this._attached?.onReadoutChange?.('');
          return;
        }
      }

      const useBoxDrag = this.boxSelectMode;
      if (useBoxDrag) {
        e.stopImmediatePropagation();
        e.preventDefault();
        const ctrl = resolveControls();
        this.boxDrag = {
          x0: x,
          y0: y,
          x1: x,
          y1: y,
          clientX0: e.clientX,
          clientY0: e.clientY,
          id: e.pointerId,
          shift: !!e.shiftKey,
          additive: Boolean(e.shiftKey || this.multiSelectMode),
          touch,
          armed: false,
          started: false,
          vibrated: false,
          ctrl: ctrl?.enabled ?? true,
        };
        if (ctrl) ctrl.enabled = false;
        this._captureEl = targetEl || domElement;
        try { this._captureEl.setPointerCapture(e.pointerId); } catch (_) {}
      }

      this._tap = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId, shift: !!e.shiftKey };
      this._holdState = { id: e.pointerId, x: e.clientX, y: e.clientY, lx: x, ly: y, shift: !!e.shiftKey, touch };
      this._autoMultiSnapshot = null;
      this._clearLongPress();
      const pointerId = e.pointerId;
      const startClientX = e.clientX;
      const startClientY = e.clientY;
      this._longPressTimer = setTimeout(() => {
        this._longPressTimer = null;
        if (!this.enabled || this.drag || this.cutDrag || this.boxDrag?.started) return;
        const activeTap = this._tap;
        if (!activeTap || activeTap.id !== pointerId) return;
        const activeCam = resolveCamera();
        if (!activeCam || !this.mesh) return;
        const rectEl = resolveTarget() || domElement;
        const [px, py] = clientToLocalPoint(
          rectEl,
          { clientX: startClientX, clientY: startClientY },
          this._W,
          this._H
        );
        const hit = this._pickElement(activeCam, px, py, touch);
        if (!hit) return;

        this._autoMultiSnapshot = {
          id: pointerId,
          hadMulti: this.multiSelectMode,
          mode: this.selectionMode,
          prevSet: new Set(this.getActiveSelectionSet()),
        };
        this.multiSelectMode = true;
        this._tap = null;
        if (this.boxDrag && this.boxDrag.id === pointerId && !this.boxDrag.started) {
          this.cancelBoxDrag();
        }
        const ctrl = resolveControls();
        if (ctrl && typeof ctrl.cancelPointer === 'function') {
          ctrl.cancelPointer(pointerId);
        }
        const set = this.getActiveSelectionSet();
        set.add(hit.index);
        this._activeMirrorSideId = hit.mirrorSideId || 0;
        this._attached?.onSelectionChange?.(this.getStats());
        this._attached?.onModeChange?.(this.cutTool || this.transformMode);
        this._attached?.onReadoutChange?.('Selección múltiple activa (amarillo) · Toca más elementos');
      }, this.longPressMs);

      if (!useBoxDrag && this.boxSelectHoldMs > 0) {
        this._boxHoldTimer = setTimeout(() => {
          this._boxHoldTimer = null;
          if (!this.enabled || this.drag || this.cutDrag || this.boxDrag) return;
          const hold = this._holdState;
          if (!hold || hold.id !== pointerId) return;
          this.revertAutoMultiIfFromPress(pointerId);
          this._tap = null;
          const ctrl = resolveControls();
          const ctrlEnabledBefore = resolveControlsEnabled();
          if (ctrl && typeof ctrl.cancelPointer === 'function') {
            ctrl.cancelPointer(pointerId);
          }
          if (ctrl) ctrl.enabled = false;
          this._captureEl = targetEl || domElement;
          try { this._captureEl.setPointerCapture(pointerId); } catch (_) {}
          this.boxDrag = {
            x0: hold.lx,
            y0: hold.ly,
            x1: hold.lx,
            y1: hold.ly,
            clientX0: hold.x,
            clientY0: hold.y,
            id: pointerId,
            shift: hold.shift || this.shift,
            additive: Boolean(hold.shift || this.shift || this.multiSelectMode),
            touch: hold.touch,
            armed: true,
            started: false,
            vibrated: false,
            ctrl: ctrlEnabledBefore,
          };
          if (this._vibrateBoxSelect(hold.touch)) {
            this.boxDrag.vibrated = true;
          }
          this._attached?.onReadoutChange?.('Recuadro activo · Arrastra para seleccionar');
        }, this.boxSelectHoldMs);
      }
    };

    const onPointerMove = (e) => {
      if (!this.enabled) return;
      this.shift = e.shiftKey;
      const cam = resolveCamera();
      if (!cam || !this.mesh) return;
      const [x, y] = toXY(e);

      if (this._holdState && e.pointerId === this._holdState.id) {
        const moveTol = e.pointerType !== 'mouse' ? 10 : 5;
        if (Math.hypot(e.clientX - this._holdState.x, e.clientY - this._holdState.y) > moveTol) {
          this._clearLongPress();
          this._holdState = null;
        }
      }

      if (this.cutDrag && e.pointerId === this.cutDrag.id) {
        if (this.cutDrag.mode === 'pointA') {
          const touch = e.pointerType !== 'mouse';
          const snap = this._snapPointOnMesh(cam, x, y, touch);
          if (snap) {
            this.pointCut.a = snap;
            this._attached?.onReadoutChange?.(
              snap.snappedToVertex
                ? 'Punto 1 (vértice · imán)'
                : 'Punto 1 en arista'
            );
          }
          return;
        }
        if (this.cutDrag.mode === 'pointB') {
          const touch = e.pointerType !== 'mouse';
          this.pointCut.dragXY = { x, y };
          const snap = this._snapPointOnMesh(cam, x, y, touch);
          if (snap) {
            this.pointCut.b = snap;
            this._attached?.onReadoutChange?.(
              snap.snappedToVertex
                ? 'Punto 2 (vértice · imán) · suelta para cortar'
                : 'Punto 2 · suelta para cortar'
            );
          } else {
            this.pointCut.b = null;
            this._attached?.onReadoutChange?.('Desliza hasta otra arista o vértice');
          }
          return;
        }
        this.cutDrag.x1 = x;
        this.cutDrag.y1 = y;
        const dist = Math.hypot(x - this.cutDrag.x0, y - this.cutDrag.y0);
        if (this.cutDrag.mode === 'loop' && dist >= 6) {
          if (this.cutDrag.lockedVertical === null && dist >= 8) {
            this.cutDrag.lockedVertical = Math.abs(x - this.cutDrag.x0) >= Math.abs(y - this.cutDrag.y0);
          }
          const plan = this._buildLoopPlanFromDrag(
            cam,
            this.cutDrag.x0,
            this.cutDrag.y0,
            x,
            y,
            this.cutDrag.lockedVertical
          );
          this.cutDrag.preview = plan;
          if (plan) {
            this._attached?.onReadoutChange?.(
              plan.isVerticalCut ? 'Bucle 360° · Corte VERTICAL (fijado)' : 'Bucle 360° · Corte HORIZONTAL (fijado)'
            );
          }
        } else if (this.cutDrag.mode === 'knife' && dist >= 6) {
          this._attached?.onReadoutChange?.(`Corte libre · ${Math.round(dist)} px`);
        }
        return;
      }

      if (this.boxDrag && e.pointerId === this.boxDrag.id) {
        this.boxDrag.x1 = x;
        this.boxDrag.y1 = y;
        const dist = Math.hypot(x - this.boxDrag.x0, y - this.boxDrag.y0);
        const startTol = this.boxDrag.armed ? 4 : 6;
        if (!this.boxDrag.started && dist >= startTol) {
          this.boxDrag.started = true;
          if (!this.boxDrag.vibrated) {
            this._vibrateBoxSelect(this.boxDrag.touch);
            this.boxDrag.vibrated = true;
          }
          this._clearLongPress();
          this._holdState = null;
          this._tap = null;
        }
        if (this.boxDrag.started) {
          const w = Math.abs(this.boxDrag.x1 - this.boxDrag.x0);
          const h = Math.abs(this.boxDrag.y1 - this.boxDrag.y0);
          this._attached?.onReadoutChange?.(`Recuadro · ${Math.round(w)}×${Math.round(h)} px`);
        }
        return;
      }

      if (this.drag && e.pointerId === this.drag.id) {
        if (!this.drag.moved && Math.hypot(x - this.drag.x0, y - this.drag.y0) < 3) return;
        this.drag.moved = true;
        const ray = screenRay(cam, this._ray, x, y, this._W, this._H);
        this._updateDrag(this.drag, ray, x, y);
        return;
      }

      if (e.pointerType === 'mouse') {
        if (this.cutTool === 'scissors') {
          const snap = this._snapPointOnMesh(cam, x, y, false);
          this.pointCut.hover = snap;
          const tEl = resolveTarget();
          if (tEl) tEl.style.cursor = snap ? 'crosshair' : '';
          this.hoverElement = null;
          this.hoverGizmo = null;
          return;
        }
        if (this.cutTool || this.boxSelectMode) {
          const tEl = resolveTarget();
          if (tEl) tEl.style.cursor = 'crosshair';
          this.hoverElement = null;
          this.hoverGizmo = null;
          return;
        }
        const gPick = this._pickGizmo(cam, x, y, false);
        if (gPick) {
          this.hoverGizmo = gPick.shape.key;
          this.hoverElement = null;
          const tEl = resolveTarget();
          if (tEl) tEl.style.cursor = 'pointer';
          return;
        }
        this.hoverGizmo = null;
        const elPick = this._pickElement(cam, x, y, false);
        this.hoverElement = elPick;
        const tEl = resolveTarget();
        if (tEl) {
          if (elPick) {
            tEl.style.cursor = 'pointer';
          } else if (typeof opts.getSwitchTargets === 'function') {
            const hoverSwitch = this._pickSwitchTarget(cam, x, y, opts.getSwitchTargets());
            tEl.style.cursor = hoverSwitch ? 'pointer' : '';
          } else {
            tEl.style.cursor = '';
          }
        }
      }
    };

    const onPointerUp = (e) => {
      const pid = e.pointerId ?? 1;
      const tracked =
        this._pointers.has(pid) ||
        (this.drag && this.drag.id === pid) ||
        (this.cutDrag && this.cutDrag.id === pid) ||
        (this.boxDrag && this.boxDrag.id === pid) ||
        (this._holdState && this._holdState.id === pid) ||
        (this._tap && this._tap.id === pid);
      if (!tracked) return;
      this._pointers.delete(pid);
      this._pointerTypes.delete(pid);
      this._clearLongPress();
      if (this._holdState && this._holdState.id === pid) this._holdState = null;
      if (this._autoMultiSnapshot && this._autoMultiSnapshot.id === pid) this._autoMultiSnapshot = null;
      if (!this.enabled) return;
      const isCancel = e.type === 'pointercancel';
      if (isCancel) {
        if (this.boxDrag && this.boxDrag.id === pid) this.cancelBoxDrag();
        if (this.cutDrag && this.cutDrag.id === pid) this.cancelCutDrag();
        if (this.drag && this.drag.id === pid) this.cancelDrag();
        if (this._tap && this._tap.id === pid) this._tap = null;
        return;
      }

      const bd = this.boxDrag;
      if (bd && e.pointerId === bd.id) {
        this.boxDrag = null;
        this._releasePointerCapture(e.pointerId);
        const ctrl = resolveControls();
        if (ctrl) ctrl.enabled = resolveControlsEnabled();
        this._attached?.onReadoutChange?.('');

        if (bd.started) {
          this._tap = null;
          const cam = resolveCamera();
          if (cam && this.mesh && this.baseMesh) {
            this._selectElementsInBox(cam, bd.x0, bd.y0, bd.x1, bd.y1, bd.additive ?? (this.multiSelectMode || bd.shift));
          }
          return;
        }
        if (bd.armed) {
          this._tap = null;
          return;
        }
      }

      const cd = this.cutDrag;
      if (cd && e.pointerId === cd.id) {
        this.cutDrag = null;
        this._releasePointerCapture(e.pointerId);
        const ctrl = resolveControls();
        if (ctrl) ctrl.enabled = resolveControlsEnabled();

        if (cd.mode === 'pointA') {
          this.pointCut.dragXY = null;
          this._attached?.onReadoutChange?.(
            this.pointCut.a
              ? 'Punto 1 fijado: arrastra en la otra arista para cortar'
              : ''
          );
          return;
        }

        if (cd.mode === 'pointB') {
          const pA = this.pointCut.a;
          const pB = this.pointCut.b;
          this.pointCut.b = null;
          this.pointCut.dragXY = null;
          const cam = resolveCamera();
          if (cam && this.mesh && this.baseMesh && pA && pB) {
            const beforeState = snapshotMeshModelingState(this.mesh);
            let res = this.baseMesh.cutBetweenPoints(pA, pB);

            // Si los puntos están en caras distintas, proyectar el tramo y cortar solo caras frontales visibles
            if (!res.changed && res.reason === 'different_faces') {
              this.mesh.updateWorldMatrix(true, false);
              const wA = _tmpVec.set(pA.local.x, pA.local.y, pA.local.z).applyMatrix4(this.mesh.matrixWorld);
              const sA = this._renderer2d.project(cam, wA, this._W, this._H);
              const wB = _numRel.set(pB.local.x, pB.local.y, pB.local.z).applyMatrix4(this.mesh.matrixWorld);
              const sB = this._renderer2d.project(cam, wB, this._W, this._H);
              if (sA && sB && sA.w > 0.01 && sB.w > 0.01) {
                const dx = sB.x - sA.x;
                const dy = sB.y - sA.y;
                const len = Math.hypot(dx, dy);
                if (len >= 4) {
                  const nx = (dx / len) * 2;
                  const ny = (dy / len) * 2;
                  const ex0 = sA.x - nx;
                  const ey0 = sA.y - ny;
                  const ex1 = sB.x + nx;
                  const ey1 = sB.y + ny;
                  const ctx = this._buildCutContext(cam, ex0, ey0, ex1, ey1);
                  if (ctx && ctx.planePointLocal && ctx.planeNormalLocal) {
                    this._cutInvMat.copyInverse(this.mesh.matrixWorld);
                    const occlRay = this._ray;
                    const cutInvMat = this._cutInvMat;
                    const baseRef = this.baseMesh;
                    const wRef = this._W;
                    const hRef = this._H;
                    const isFaceVisible = (fi, sx, sy) => {
                      const r = screenRay(cam, occlRay, sx, sy, wRef, hRef);
                      const hit = baseRef.raycastFace(r, cutInvMat);
                      return Boolean(hit && hit.faceIndex === fi);
                    };
                    res = this.baseMesh.knifeCut({
                      projVerts: ctx.projVerts,
                      faceFrontMask: ctx.faceFrontMask,
                      planePointLocal: ctx.planePointLocal,
                      planeNormalLocal: ctx.planeNormalLocal,
                      ray0Local: ctx.ray0Local,
                      ray1Local: ctx.ray1Local,
                      x0: ex0,
                      y0: ey0,
                      x1: ex1,
                      y1: ey1,
                      minFaceSpanRatio: 0.5,
                      edgeToEdgeOnly: true,
                      isFaceVisible,
                    });
                  }
                }
              }
            }

            if (res.changed) {
              if (this.selectionMode === 'edge' && res.selectedEdges?.size) {
                this.selectedEdges = res.selectedEdges;
              } else if (this.selectionMode === 'face' && res.selectedFaces?.size) {
                this.selectedFaces = res.selectedFaces;
              } else if (res.selectedEdges?.size) {
                this.selectedEdges = res.selectedEdges;
                if (this.selectionMode === 'vertex') {
                  const edges = this.baseMesh.getEdges();
                  const vs = new Set();
                  for (const ei of res.selectedEdges) {
                    if (edges[ei]) { vs.add(edges[ei].a); vs.add(edges[ei].b); }
                  }
                  this.selectedVertices = vs;
                }
              }
              this.resetNumericSession();
              syncMeshSubsurf(this.mesh);
              const afterState = snapshotMeshModelingState(this.mesh);
              this._attached?.onEditCommit?.({
                mesh: this.mesh,
                beforeState,
                afterState,
                label: 'Corte punto a punto',
              });
              this._resetPointCut();
              this.cutTool = null;
              this._syncControlsForCutTool();
              if (ctrl) ctrl.enabled = resolveControlsEnabled();
              const tEl = resolveTarget();
              if (tEl) tEl.style.cursor = '';
              this._attached?.onModeChange?.(this.transformMode);
              this._attached?.onSelectionChange?.(this.getStats());
              this._attached?.onReadoutChange?.('');
              return;
            }
          }
          // Mantener Punto 1 fijado para reintentar fácilmente el segundo punto
          this._attached?.onReadoutChange?.(
            'Coloca el punto 2 en otra arista o vértice para cortar'
          );
          return;
        }

        this._attached?.onReadoutChange?.('');

        const cam = resolveCamera();
        const dist = Math.hypot(cd.x1 - cd.x0, cd.y1 - cd.y0);
        if (cam && this.mesh && this.baseMesh && dist >= 6) {
          const beforeState = snapshotMeshModelingState(this.mesh);
          let res = { changed: false };
          let label = 'Dividir caras';

          if (cd.mode === 'loop') {
            const plan = cd.preview || this._buildLoopPlanFromDrag(cam, cd.x0, cd.y0, cd.x1, cd.y1, cd.lockedVertical);
            res = this.baseMesh.loopCut(plan);
            label = plan?.isVerticalCut ? 'Corte en bucle vertical' : 'Corte en bucle horizontal';
          } else {
            const ctx = this._buildCutContext(cam, cd.x0, cd.y0, cd.x1, cd.y1);
            if (ctx && ctx.planePointLocal && ctx.planeNormalLocal) {
              res = this.baseMesh.knifeCut({
                projVerts: ctx.projVerts,
                faceFrontMask: ctx.faceFrontMask,
                planePointLocal: ctx.planePointLocal,
                planeNormalLocal: ctx.planeNormalLocal,
                ray0Local: ctx.ray0Local,
                ray1Local: ctx.ray1Local,
                x0: cd.x0,
                y0: cd.y0,
                x1: cd.x1,
                y1: cd.y1,
                minFaceSpanRatio: 0,
                edgeToEdgeOnly: false,
                isFaceVisible: null,
              });
              label = 'Corte libre de caras';
            }
          }

          if (res.changed) {
            if (this.selectionMode === 'edge' && res.selectedEdges?.size) {
              this.selectedEdges = res.selectedEdges;
            } else if (this.selectionMode === 'face' && res.selectedFaces?.size) {
              this.selectedFaces = res.selectedFaces;
            } else if (res.selectedEdges?.size) {
              this.selectedEdges = res.selectedEdges;
              if (this.selectionMode === 'vertex') {
                const edges = this.baseMesh.getEdges();
                const vs = new Set();
                for (const ei of res.selectedEdges) {
                  if (edges[ei]) { vs.add(edges[ei].a); vs.add(edges[ei].b); }
                }
                this.selectedVertices = vs;
              }
            }
            this.resetNumericSession();
            syncMeshSubsurf(this.mesh);
            const afterState = snapshotMeshModelingState(this.mesh);
            this._attached?.onEditCommit?.({
              mesh: this.mesh,
              beforeState,
              afterState,
              label,
            });
            this._attached?.onSelectionChange?.(this.getStats());
          }
        }
        return;
      }

      const d = this.drag;
      if (d && e.pointerId === d.id) {
        this.drag = null;
        this._releasePointerCapture(e.pointerId);
        const ctrl = resolveControls();
        if (ctrl) ctrl.enabled = resolveControlsEnabled();
        this._attached?.onReadoutChange?.('');

        const hadSnapPt = Boolean(this._activeSnapPointWorld);
        this._activeSnapPointWorld = null;
        if (d.moved) {
          this.resetNumericSession();
          let mergedLabelSuffix = '';
          if (
            this.snapSettings?.enabled &&
            this.snapSettings?.autoMerge &&
            d.type === 'translate' &&
            this.baseMesh &&
            (hadSnapPt || this.snapSettings.target === 'vertex')
          ) {
            const mTol = Math.max(0.005, Number(this.snapSettings.mergeDist) || 0.04);
            const mergeRes = this.baseMesh.mergeByDistance(mTol);
            if (mergeRes.changed) {
              syncMeshSubsurf(this.mesh);
              if (this.selectionMode === 'vertex' && mergeRes.selected?.size) {
                this.selectedVertices = mergeRes.selected;
              } else {
                this.clearSelection({ exitMultiSelect: false });
              }
              this._attached?.onSelectionChange?.(this.getStats());
              mergedLabelSuffix = ` · +${mergeRes.mergedCount} sold.`;
            }
          }
          const afterState = snapshotMeshModelingState(this.mesh);
          this._attached?.onEditCommit?.({
            mesh: this.mesh,
            beforeState: d.beforeState,
            afterState,
            label: `${LABEL[d.type] || d.type} ${this.selectionMode === 'vertex' ? 'vértices' : this.selectionMode === 'edge' ? 'aristas' : 'caras'}${mergedLabelSuffix}`,
          });
        } else if (d.key === 'free' || d.key === 'uni') {
          const now = performance.now();
          if (now - this._lastSpaceTap < 350) {
            const nextSpace = this.space === 'world' ? 'local' : 'world';
            this.setSpace(nextSpace);
            this._attached?.onSpaceChange?.(nextSpace);
            this._lastSpaceTap = 0;
          } else {
            this._lastSpaceTap = now;
          }
        }
        return;
      }

      const tp = this._tap;
      if (tp && e.pointerId === tp.id) {
        this._tap = null;
        const touch = e.pointerType !== 'mouse';
        const tol = touch ? 14 : 6;
        const dt = performance.now() - tp.t;
        if (Math.hypot(e.clientX - tp.x, e.clientY - tp.y) <= tol && dt < 1500) {
          const cam = resolveCamera();
          if (!cam) return;
          const [x, y] = toXY(e);
          const hit = this._pickElement(cam, x, y, touch);
          const set = this.getActiveSelectionSet();
          const additive = this.multiSelectMode || tp.shift;
          if (!hit) {
            if (!additive && !this.cutTool && dt < 650 && typeof opts.getSwitchTargets === 'function') {
              const nextMesh = this._pickSwitchTarget(cam, x, y, opts.getSwitchTargets());
              if (nextMesh && nextMesh !== this.mesh) {
                opts.onSwitchMesh?.(nextMesh);
                return;
              }
            }
            if (!tp.shift && (set.size > 0 || this.multiSelectMode)) {
              const hadMulti = this.multiSelectMode;
              set.clear();
              this._activeMirrorSideId = 0;
              this.multiSelectMode = false;
              this.resetNumericSession();
              this._attached?.onSelectionChange?.(this.getStats());
              if (hadMulti) this._attached?.onModeChange?.(this.cutTool || this.transformMode);
              this._attached?.onReadoutChange?.('');
            }
          } else if (dt < 650) {
            this.resetNumericSession();
            if (additive) {
              if (set.has(hit.index)) {
                set.delete(hit.index);
                if (set.size === 0) this._activeMirrorSideId = 0;
              } else {
                set.add(hit.index);
                this._activeMirrorSideId = hit.mirrorSideId || 0;
              }
              this._attached?.onSelectionChange?.(this.getStats());
            } else {
              set.clear();
              set.add(hit.index);
              this._activeMirrorSideId = hit.mirrorSideId || 0;
              this._attached?.onSelectionChange?.(this.getStats());
            }
          }
        }
      }
    };

    const onPointerLeave = () => {
      if (!this.drag && !this.cutDrag && !this.boxDrag) {
        this.hoverElement = null;
        this.hoverGizmo = null;
      }
    };

    const onKeyDown = (e) => {
      this.shift = e.shiftKey;
      if (!this.enabled) return;
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault();
        this._clearLongPress();
        if (this.boxDrag) {
          this.cancelBoxDrag();
        } else if (this.cutDrag) {
          this.cancelCutDrag();
        } else if (this.cutTool === 'scissors' && this.pointCut?.a) {
          this._resetPointCut();
          this._attached?.onReadoutChange?.('');
        } else if (this.cutTool) {
          this.setCutTool(null);
        } else if (this.drag) {
          this.cancelDrag();
        } else {
          opts.onExit?.();
        }
      }
    };

    const onKeyUp = (e) => {
      this.shift = e.shiftKey;
    };

    const onBlur = () => {
      this._clearLongPress();
      this.shift = false;
      this._pointers.clear();
      this._pointerTypes.clear();
      this._tap = null;
      this._holdState = null;
      this._autoMultiSnapshot = null;
      if (this.boxDrag) this.cancelBoxDrag();
      if (this.cutDrag) this.cancelCutDrag();
      if (this.drag) this.cancelDrag();
    };
    const onVisibilityChange = () => {
      if (typeof document !== 'undefined' && document.hidden) onBlur();
    };

    const onWheel = (e) => {
      if (!this.enabled || !this.drag || !this.proportional?.enabled) return;
      e.preventDefault();
      e.stopPropagation();
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      const nextR = Math.max(0.05, Math.min(10, Number((this.proportional.radius * factor).toFixed(2))));
      this.setProportional({ radius: nextR });
      this._attached?.onProportionalChange?.({ ...this.proportional });
    };

    const moveUpHost = typeof window !== 'undefined' ? window : domElement;
    domElement.addEventListener('pointerdown', onPointerDown, { capture: true });
    domElement.addEventListener('wheel', onWheel, { passive: false, capture: true });
    moveUpHost.addEventListener('pointermove', onPointerMove);
    moveUpHost.addEventListener('pointerup', onPointerUp);
    moveUpHost.addEventListener('pointercancel', onPointerUp);
    domElement.addEventListener('pointerleave', onPointerLeave);
    if (typeof window !== 'undefined') {
      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      window.addEventListener('blur', onBlur);
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibilityChange);
    }

    this._cleanup = () => {
      domElement.removeEventListener('pointerdown', onPointerDown, { capture: true });
      domElement.removeEventListener('wheel', onWheel, { capture: true });
      moveUpHost.removeEventListener('pointermove', onPointerMove);
      moveUpHost.removeEventListener('pointerup', onPointerUp);
      moveUpHost.removeEventListener('pointercancel', onPointerUp);
      domElement.removeEventListener('pointerleave', onPointerLeave);
      if (typeof window !== 'undefined') {
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        window.removeEventListener('blur', onBlur);
      }
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      }
    };

    return this;
  },
};
