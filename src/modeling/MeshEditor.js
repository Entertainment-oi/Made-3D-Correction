import { Vec3 } from '../math/Vec3.js';
import { Quat } from '../math/Quat.js';
import { Mat4 } from '../math/Mat4.js';
import { DEG2RAD } from '../math/utils.js';
import { Raycaster } from '../core/Raycaster.js';
import { clientToLocalPoint } from '../core/viewportCoords.js';
import { GizmoMade3d } from '../gizmo/GizmoMade3d.js';
import { GizmoRenderer2D } from '../gizmo/GizmoRenderer2D.js';
import { screenRay, SNAP_DEFAULT, LABEL } from '../gizmo/GizmoTransform.js';
import {
  ensureEditableBase,
  syncMeshSubsurf,
  snapshotMeshModelingState,
  restoreMeshModelingState,
  isSubsurfSupported,
  isUntouchedDefaultSubsurf,
  adjustMeshVertexDensity,
} from './SubdivisionSurface.js';
import {
  pickGizmoImpl,
  pickElementImpl,
  selectElementsInBoxImpl,
  snapPointOnMeshImpl,
} from './meshEditor/picking.js';
import {
  getGizmoAxesImpl,
  buildProxyGizmoStateImpl,
  beginDragImpl,
  updateDragImpl,
  PROPORTIONAL_FALLOFFS,
  computeProportionalVerts,
} from './meshEditor/transform.js';
import {
  buildCutContextImpl,
  buildLoopPlanFromDragImpl,
} from './meshEditor/cutPreview.js';
import {
  projectBaseVertsImpl,
  drawMeshEditorOverlayImpl,
  drawBoxSelectRectImpl,
  drawCutPreviewImpl,
  drawPassiveCageImpl,
  drawActiveEditMeshImpl,
} from './meshEditor/overlay.js';
import { meshEditorTopologyMethods } from './meshEditor/operations/topology.js';
import { meshEditorNumericMethods } from './meshEditor/operations/numericTransform.js';
import { meshEditorAttachMethods } from './meshEditor/interaction/attach.js';

export const EDIT_SELECTION_MODES = ['vertex', 'edge', 'face'];
export const EDIT_TRANSFORM_MODES = ['select', 'translate', 'rotate', 'scale'];
export const EDIT_CUT_MODES = ['knife', 'loop', 'scissors'];


/**
 * Controlador interactivo de Edición 3D (vértices, aristas, caras, mover, rotar, escalar, extruir, dividir)
 * y renderizador 2D de jaulas de control para mallas con Subdivisión Suave.
 */
export class MeshEditor {
  constructor(opts = {}) {
    this.enabled = Boolean(opts.enabled);
    this.mesh = null;
    this.selectionMode = EDIT_SELECTION_MODES.includes(opts.selectionMode) ? opts.selectionMode : 'face';
    this.transformMode = EDIT_TRANSFORM_MODES.includes(opts.transformMode) ? opts.transformMode : 'translate';
    this.cutMode = EDIT_CUT_MODES.includes(opts.cutMode) ? opts.cutMode : 'knife';
    this.cutTool = null; // null | 'knife' | 'loop' | 'scissors'
    this.space = opts.space === 'world' ? 'world' : 'local';
    this.snap = Boolean(opts.snap);
    this.snapSettings = {
      enabled: Boolean(opts.snap),
      target: 'grid', // 'grid' | 'vertex' | 'edge' | 'midpoint' | 'face'
      gridStep: 0.25,
      distance: 0.35,
      autoMerge: false,
      mergeDist: 0.04,
      rotStepDeg: 15,
      scaleStep: 0.1,
    };
    this.proportional = {
      enabled: false,
      radius: 0.75,
      falloff: 'smooth', // 'smooth' | 'sphere' | 'root' | 'inverse_square' | 'sharp' | 'linear' | 'constant' | 'random'
      connectedOnly: false,
    };
    this._activeSnapPointWorld = null;
    this.size = opts.size ?? GizmoMade3d.SIZE;
    this.look = GizmoMade3d.LOOK;
    this.show = { X: true, Y: true, Z: true };

    this.selectedVertices = new Set();
    this.selectedEdges = new Set();
    this.selectedFaces = new Set();

    this.multiSelectMode = false;
    this.boxSelectMode = false;
    this.snapDivision = opts.snapDivision !== undefined ? Boolean(opts.snapDivision) : true;
    this.freeTopologyCut = opts.freeTopologyCut !== undefined ? Boolean(opts.freeTopologyCut) : false;
    this.longPressMs = opts.longPressMs ?? 360;
    this.boxSelectHoldMs = opts.boxSelectHoldMs ?? 1500;

    this.hoverElement = null; // { type, index, mirrorSideId }
    this._activeMirrorSideId = 0;
    this.hoverGizmo = null;
    this.drag = null;
    this.cutDrag = null;
    this.pointCut = { a: null, b: null, hover: null, dragXY: null };
    this.boxDrag = null;
    this.info = { mode: 'select', key: null, text: '' };
    this.shift = false;

    this._renderer2d = new GizmoRenderer2D();
    this._ray = new Raycaster();
    this._cutInvMat = new Mat4();
    this._pointers = new Set();
    this._pointerTypes = new Map();
    this._tap = null;
    this._holdState = null;
    this._autoMultiSnapshot = null;
    this._longPressTimer = null;
    this._boxHoldTimer = null;
    this._captureEl = null;
    this._attached = null;
    this._cleanup = null;
    this._W = 1;
    this._H = 1;
    this._dpr = 1;
    this._normalMat3 = new Float32Array(9);
    this._lastSpaceTap = 0;
    this._numericSession = null;
  }

  static isEditable(obj) {
    return isSubsurfSupported(obj);
  }

  get baseMesh() {
    if (!this.mesh) return null;
    if (
      !this.mesh._subsurf ||
      !this.mesh._subsurf.baseMesh ||
      this.mesh._subsurfDirtyFromGeometry ||
      (this.mesh.geometry && this.mesh.geometry._modifiedBySculpt && !this.mesh.geometry._isGeneratedSubsurf)
    ) {
      ensureEditableBase(this.mesh);
    }
    return this.mesh._subsurf?.baseMesh || null;
  }

  getActiveSelectionSet() {
    if (this.selectionMode === 'vertex') return this.selectedVertices;
    if (this.selectionMode === 'edge') return this.selectedEdges;
    return this.selectedFaces;
  }

  setActiveSelectionSet(nextSet) {
    if (this.selectionMode === 'vertex') this.selectedVertices = nextSet;
    else if (this.selectionMode === 'edge') this.selectedEdges = nextSet;
    else this.selectedFaces = nextSet;
  }

  getSelectionCount() {
    return this.getActiveSelectionSet().size;
  }

  getStats() {
    const base = this.baseMesh;
    if (!base) return { verts: 0, edges: 0, faces: 0, selectedCount: 0, selectedVerts: 0 };
    const selVerts = base.getSelectedVertexIndices(this.selectionMode, this.getActiveSelectionSet());
    return {
      verts: base.verts.length,
      edges: base.getEdges().length,
      faces: base.faces.length,
      selectedCount: this.getSelectionCount(),
      selectedVerts: selVerts.size,
    };
  }

  setMesh(mesh) {
    if (this.drag) this.cancelDrag();
    if (this.cutDrag) this.cancelCutDrag();
    this._resetPointCut();
    this.resetNumericSession();
    this.clearSelection();
    this.hoverElement = null;
    this.hoverGizmo = null;
    const prevMesh = this.mesh;
    if (prevMesh && prevMesh !== mesh && isUntouchedDefaultSubsurf(prevMesh)) {
      prevMesh._subsurf = null;
      prevMesh._subsurfDirtyFromGeometry = false;
    }
    if (!mesh || !isSubsurfSupported(mesh)) {
      this.mesh = null;
      this._attached?.onSelectionChange?.(this.getStats());
      return null;
    }
    ensureEditableBase(mesh);
    this.mesh = mesh;
    this._attached?.onSelectionChange?.(this.getStats());
    return mesh;
  }

  setSelectionMode(mode) {
    if (!EDIT_SELECTION_MODES.includes(mode) || mode === this.selectionMode) return this;
    const prevMode = this.selectionMode;
    const base = this.baseMesh;
    if (base) {
      const prevSet = this.getActiveSelectionSet();
      const nextSet = new Set();
      const topo = base.getTopology();

      if (prevMode === 'vertex') {
        if (mode === 'edge') {
          for (let ei = 0; ei < topo.edges.length; ei++) {
            const e = topo.edges[ei];
            if (prevSet.has(e.a) && prevSet.has(e.b)) nextSet.add(ei);
          }
        } else if (mode === 'face') {
          for (let fi = 0; fi < base.faces.length; fi++) {
            if (base.faces[fi].every((vi) => prevSet.has(vi))) nextSet.add(fi);
          }
        }
      } else if (prevMode === 'edge') {
        if (mode === 'vertex') {
          for (const ei of prevSet) {
            const e = topo.edges[ei];
            if (e) { nextSet.add(e.a); nextSet.add(e.b); }
          }
        } else if (mode === 'face') {
          for (let fi = 0; fi < base.faces.length; fi++) {
            const fe = topo.faceEdges[fi] || [];
            if (fe.length && fe.every((ei) => prevSet.has(ei))) nextSet.add(fi);
          }
        }
      } else if (prevMode === 'face') {
        if (mode === 'vertex') {
          for (const fi of prevSet) {
            const f = base.faces[fi];
            if (f) f.forEach((vi) => nextSet.add(vi));
          }
        } else if (mode === 'edge') {
          for (const fi of prevSet) {
            const fe = topo.faceEdges[fi] || [];
            fe.forEach((ei) => nextSet.add(ei));
          }
        }
      }

      this.selectionMode = mode;
      this.setActiveSelectionSet(nextSet);
    } else {
      this.selectionMode = mode;
    }

    this.resetNumericSession();
    this.hoverElement = null;
    this.hoverGizmo = null;
    this._attached?.onSelectionChange?.(this.getStats());
    return this;
  }

  setTransformMode(mode) {
    if (!EDIT_TRANSFORM_MODES.includes(mode)) return this;
    if (this.drag) this.cancelDrag();
    if (this.cutDrag) this.cancelCutDrag();
    this._resetPointCut();
    this.resetNumericSession();
    this.cutTool = null;
    this.transformMode = mode;
    this.hoverGizmo = null;
    this._syncControlsForCutTool();
    this._attached?.onModeChange?.(mode);
    return this;
  }

  setCutMode(mode) {
    if (!EDIT_CUT_MODES.includes(mode)) return this;
    this.cutMode = mode;
    if (this.cutTool) this.cutTool = mode;
    this._syncControlsForCutTool();
    this._attached?.onModeChange?.(this.cutTool || this.transformMode);
    return this;
  }

  setCutTool(modeOrNull) {
    if (this.drag) this.cancelDrag();
    if (this.cutDrag) this.cancelCutDrag();
    this._resetPointCut();
    if (!modeOrNull) {
      this.cutTool = null;
    } else {
      const m = EDIT_CUT_MODES.includes(modeOrNull) ? modeOrNull : this.cutMode;
      this.cutMode = m;
      this.cutTool = m;
    }
    this.hoverGizmo = null;
    const targetEl =
      typeof this._attached?.pointerDownTarget === 'function'
        ? this._attached.pointerDownTarget()
        : this._attached?.pointerDownTarget;
    if (targetEl && !this.cutTool) targetEl.style.cursor = '';
    this._syncControlsForCutTool();
    this._attached?.onModeChange?.(this.cutTool || this.transformMode);
    return this;
  }

  setSnapDivision(on) {
    this.snapDivision = Boolean(on);
    this._attached?.onModeChange?.(this.cutTool || this.transformMode);
    return this;
  }

  setFreeTopologyCut(on) {
    this.freeTopologyCut = Boolean(on);
    this._attached?.onModeChange?.(this.cutTool || this.transformMode);
    return this;
  }

  _vibrateBoxSelect(isTouch = false) {
    const coarse =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(pointer: coarse)')?.matches);
    if (!isTouch && !coarse) return false;
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return false;
    try {
      navigator.vibrate(45);
      return true;
    } catch (_) {
      return false;
    }
  }

  _resetPointCut() {
    this.pointCut = { a: null, b: null, hover: null, dragXY: null };
  }

  _snapPointOnMesh(camera, x, y, touch = false) {
    return snapPointOnMeshImpl(this, camera, x, y, touch);
  }

  _syncControlsForCutTool() {
    const ctrl = this._attached?.getControls?.();
    if (!ctrl) return;
    if (this.enabled && this.cutTool === 'knife') {
      ctrl.enabled = false;
      if ('_dTheta' in ctrl) ctrl._dTheta = 0;
      if ('_dPhi' in ctrl) ctrl._dPhi = 0;
    } else {
      ctrl.enabled = this._attached?.getControlsEnabled ? Boolean(this._attached.getControlsEnabled()) : true;
    }
  }

  setSpace(space) {
    this.space = space === 'local' ? 'local' : 'world';
    this.resetNumericSession();
    return this;
  }

  setSnap(on) {
    this.snap = Boolean(on);
    this.snapSettings.enabled = Boolean(on);
    return this;
  }

  setSnapSettings(partial = {}) {
    if (!partial || typeof partial !== 'object') return this;
    const validTargets = new Set(['grid', 'vertex', 'edge', 'midpoint', 'face']);
    if (partial.enabled !== undefined) {
      this.snapSettings.enabled = Boolean(partial.enabled);
      this.snap = Boolean(partial.enabled);
    }
    if (partial.target !== undefined && validTargets.has(partial.target)) {
      this.snapSettings.target = partial.target;
    }
    if (partial.gridStep !== undefined && Number.isFinite(Number(partial.gridStep))) {
      this.snapSettings.gridStep = Math.max(0.01, Math.min(5, Number(partial.gridStep)));
    }
    if (partial.distance !== undefined && Number.isFinite(Number(partial.distance))) {
      this.snapSettings.distance = Math.max(0.05, Math.min(3, Number(partial.distance)));
    }
    if (partial.autoMerge !== undefined) {
      this.snapSettings.autoMerge = Boolean(partial.autoMerge);
    }
    if (partial.mergeDist !== undefined && Number.isFinite(Number(partial.mergeDist))) {
      this.snapSettings.mergeDist = Math.max(0.002, Math.min(0.5, Number(partial.mergeDist)));
    }
    if (partial.rotStepDeg !== undefined && Number.isFinite(Number(partial.rotStepDeg))) {
      this.snapSettings.rotStepDeg = Math.max(1, Math.min(90, Number(partial.rotStepDeg)));
    }
    if (partial.scaleStep !== undefined && Number.isFinite(Number(partial.scaleStep))) {
      this.snapSettings.scaleStep = Math.max(0.01, Math.min(2, Number(partial.scaleStep)));
    }
    return this;
  }

  setProportional(partial = {}) {
    if (!partial || typeof partial !== 'object') return this;
    const validFalloffs = new Set(PROPORTIONAL_FALLOFFS);
    if (partial.enabled !== undefined) {
      this.proportional.enabled = Boolean(partial.enabled);
    }
    if (partial.radius !== undefined && Number.isFinite(Number(partial.radius))) {
      this.proportional.radius = Math.max(0.05, Math.min(10, Number(partial.radius)));
    }
    if (partial.falloff !== undefined && validFalloffs.has(partial.falloff)) {
      this.proportional.falloff = partial.falloff;
    }
    if (partial.connectedOnly !== undefined) {
      this.proportional.connectedOnly = Boolean(partial.connectedOnly);
    }
    if (this.drag && this.baseMesh && this.drag.selVerts) {
      this.drag.propVerts = computeProportionalVerts(
        this.baseMesh,
        this.drag.matWorld,
        this.drag.selVerts,
        this.proportional
      );
    }
    return this;
  }

  setMultiSelectMode(on) {
    const next = Boolean(on);
    if (this.multiSelectMode === next) return this;
    this.multiSelectMode = next;
    this._attached?.onSelectionChange?.(this.getStats());
    this._attached?.onModeChange?.(this.cutTool || this.transformMode);
    return this;
  }

  setBoxSelectMode(on) {
    const next = Boolean(on);
    if (this.boxSelectMode === next) return this;
    this.boxSelectMode = next;
    if (!next && this.boxDrag) this.cancelBoxDrag();
    this._attached?.onModeChange?.(this.cutTool || this.transformMode);
    return this;
  }

  clearSelection({ exitMultiSelect = true } = {}) {
    this.selectedVertices.clear();
    this.selectedEdges.clear();
    this.selectedFaces.clear();
    this._activeMirrorSideId = 0;
    this.resetNumericSession();
    if (exitMultiSelect) this.multiSelectMode = false;
    this._attached?.onSelectionChange?.(this.getStats());
  }

  selectAll() {
    const base = this.baseMesh;
    if (!base) return;
    this._activeMirrorSideId = 0;
    this.resetNumericSession();
    const set = this.getActiveSelectionSet();
    const count =
      this.selectionMode === 'vertex'
        ? base.verts.length
        : this.selectionMode === 'edge'
        ? base.getEdges().length
        : base.faces.length;
    if (set.size === count && count > 0) {
      set.clear();
    } else {
      set.clear();
      for (let i = 0; i < count; i++) set.add(i);
    }
    this._attached?.onSelectionChange?.(this.getStats());
  }

  invertSelection() {
    const base = this.baseMesh;
    if (!base) return;
    this.resetNumericSession();
    const set = this.getActiveSelectionSet();
    const count =
      this.selectionMode === 'vertex'
        ? base.verts.length
        : this.selectionMode === 'edge'
        ? base.getEdges().length
        : base.faces.length;
    const next = new Set();
    for (let i = 0; i < count; i++) {
      if (!set.has(i)) next.add(i);
    }
    this.setActiveSelectionSet(next);
    this._attached?.onSelectionChange?.(this.getStats());
  }


  getGizmoAxes() {
    return getGizmoAxesImpl(this);
  }

  _buildProxyGizmoState(camera, W, H) {
    return buildProxyGizmoStateImpl(this, camera, W, H);
  }

  _pickGizmo(camera, x, y, touch) {
    return pickGizmoImpl(this, camera, x, y, touch);
  }

  _pickElement(camera, x, y, touch) {
    return pickElementImpl(this, camera, x, y, touch);
  }

  _snapVal(kind) {
    const on = this.snap !== this.shift;
    return on ? SNAP_DEFAULT[kind] : null;
  }

  _beginDrag(pickRes, x, y, e) {
    return beginDragImpl(this, pickRes, x, y, e);
  }

  _updateDrag(d, ray, x, y) {
    return updateDragImpl(this, d, ray, x, y);
  }

  cancelDrag() {
    const d = this.drag;
    if (!d) return false;
    restoreMeshModelingState(this.mesh, d.beforeState);
    this.drag = null;
    this._activeSnapPointWorld = null;
    this.info = { mode: this.transformMode, key: null, text: '' };
    const ctrl = this._attached?.getControls?.();
    if (ctrl) ctrl.enabled = this._attached?.getControlsEnabled ? Boolean(this._attached.getControlsEnabled()) : d.ctrl;
    this._releasePointerCapture(d.id);
    this._attached?.onReadoutChange?.('');
    return true;
  }

  cancelCutDrag() {
    const cd = this.cutDrag;
    if (!cd) return false;
    this.cutDrag = null;
    if (cd.mode === 'pointB') {
      this.pointCut.b = null;
      this.pointCut.dragXY = null;
    } else if (cd.mode === 'pointA') {
      this.pointCut.dragXY = null;
    }
    const ctrl = this._attached?.getControls?.();
    if (ctrl) ctrl.enabled = this._attached?.getControlsEnabled ? Boolean(this._attached.getControlsEnabled()) : cd.ctrl;
    this._releasePointerCapture(cd.id);
    this._attached?.onReadoutChange?.('');
    return true;
  }

  cancelBoxDrag() {
    const bd = this.boxDrag;
    if (!bd) return false;
    this.boxDrag = null;
    const ctrl = this._attached?.getControls?.();
    if (ctrl) ctrl.enabled = this._attached?.getControlsEnabled ? Boolean(this._attached.getControlsEnabled()) : bd.ctrl;
    this._releasePointerCapture(bd.id);
    this._attached?.onReadoutChange?.('');
    return true;
  }

  cancelPointer(pointerId) {
    if (pointerId == null) return;
    this._pointers.delete(pointerId);
    this._pointerTypes.delete(pointerId);
    if ((this._tap && this._tap.id === pointerId) || (this._holdState && this._holdState.id === pointerId)) {
      this._clearLongPress();
      this._tap = null;
      this._holdState = null;
    }
    if (this._autoMultiSnapshot && this._autoMultiSnapshot.id === pointerId) {
      this._autoMultiSnapshot = null;
    }
    if (this.drag && this.drag.id === pointerId) this.cancelDrag();
    if (this.cutDrag && this.cutDrag.id === pointerId) this.cancelCutDrag();
    if (this.boxDrag && this.boxDrag.id === pointerId) this.cancelBoxDrag();
    this._releasePointerCapture(pointerId);
  }

  _clearLongPress() {
    if (this._longPressTimer) {
      clearTimeout(this._longPressTimer);
      this._longPressTimer = null;
    }
    if (this._boxHoldTimer) {
      clearTimeout(this._boxHoldTimer);
      this._boxHoldTimer = null;
    }
  }

  revertAutoMultiIfFromPress(pointerId = null) {
    const snap = this._autoMultiSnapshot;
    if (!snap) return false;
    if (pointerId != null && snap.id !== pointerId) return false;
    this._autoMultiSnapshot = null;
    this.multiSelectMode = snap.hadMulti;
    if (this.selectionMode === snap.mode) {
      this.setActiveSelectionSet(new Set(snap.prevSet));
    }
    this._attached?.onSelectionChange?.(this.getStats());
    this._attached?.onModeChange?.(this.cutTool || this.transformMode);
    return true;
  }

  _selectElementsInBox(camera, x0, y0, x1, y1, additive = false) {
    return selectElementsInBoxImpl(this, camera, x0, y0, x1, y1, additive);
  }

  setEnabled(on) {
    const next = Boolean(on);
    if (!next && this.drag) this.cancelDrag();
    if (!next && this.cutDrag) this.cancelCutDrag();
    if (!next && this.boxDrag) this.cancelBoxDrag();
    this._clearLongPress();
    this._holdState = null;
    this._autoMultiSnapshot = null;
    this.enabled = next;
    if (!next) {
      this.cutTool = null;
      this._resetPointCut();
      this.boxSelectMode = false;
      this.multiSelectMode = false;
      this._releasePointerCapture();
      this._pointers.clear();
      this._pointerTypes.clear();
      this._tap = null;
      this.hoverElement = null;
      this.hoverGizmo = null;
    }
    this._syncControlsForCutTool();
    return this;
  }

  _syncOverlaySize(canvas, opts = {}) {
    const refEl = opts.referenceElement || canvas;
    const cssW = Math.max(1, opts.width || refEl.clientWidth || canvas.clientWidth || 1);
    const cssH = Math.max(1, opts.height || refEl.clientHeight || canvas.clientHeight || 1);
    const dpr = Math.min((typeof window !== 'undefined' ? window.devicePixelRatio : 1) || 1, opts.maxDpr ?? 2);
    const pw = Math.round(cssW * dpr);
    const ph = Math.round(cssH * dpr);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    this._W = cssW;
    this._H = cssH;
    this._dpr = dpr;
    return { cssW, cssH, dpr };
  }

  _buildCutContext(camera, x0, y0, x1, y1) {
    return buildCutContextImpl(this, camera, x0, y0, x1, y1);
  }

  _buildLoopPlanFromDrag(camera, x0, y0, x1, y1, lockedVertical = null) {
    return buildLoopPlanFromDragImpl(this, camera, x0, y0, x1, y1, lockedVertical);
  }

  drawOverlay(canvas, camera, cageMeshes = [], opts = {}) {
    return drawMeshEditorOverlayImpl(this, canvas, camera, cageMeshes, opts);
  }

  _drawBoxSelectRect(ctx, bd) {
    drawBoxSelectRectImpl(this, ctx, bd);
  }

  _drawCutPreview(ctx, camera, mesh, cd, W, H) {
    drawCutPreviewImpl(this, ctx, camera, mesh, cd, W, H);
  }

  _projectBaseVerts(camera, mesh, base, W, H) {
    return projectBaseVertsImpl(this, camera, mesh, base, W, H);
  }

  _drawPassiveCage(ctx, camera, mesh, base, W, H, isSelected, isMulti = false) {
    drawPassiveCageImpl(this, ctx, camera, mesh, base, W, H, isSelected, isMulti);
  }

  _drawActiveEditMesh(ctx, camera, mesh, base, W, H) {
    drawActiveEditMeshImpl(this, ctx, camera, mesh, base, W, H);
  }

  _pickSwitchTarget(camera, x, y, targets) {
    if (!camera || !Array.isArray(targets) || !targets.length) return null;
    const candidates = [];
    for (let i = 0; i < targets.length; i++) {
      const m = targets[i];
      if (m && m !== this.mesh && MeshEditor.isEditable(m)) {
        candidates.push(m);
      }
    }
    if (!candidates.length) return null;
    const ndcX = (x / Math.max(1, this._W || 1)) * 2 - 1;
    const ndcY = -(y / Math.max(1, this._H || 1)) * 2 + 1;
    this._ray.setFromCamera({ x: ndcX, y: ndcY }, camera);
    const hits = this._ray.intersectObjects(candidates, false);
    for (let i = 0; i < hits.length; i++) {
      const obj = hits[i]?.object;
      if (obj && obj !== this.mesh && MeshEditor.isEditable(obj)) {
        return obj;
      }
    }
    return null;
  }

  _releasePointerCapture(pointerId = null) {
    if (!this._captureEl) return;
    try {
      if (pointerId !== null && this._captureEl.hasPointerCapture?.(pointerId)) {
        this._captureEl.releasePointerCapture(pointerId);
      }
    } catch (_) {}
    this._captureEl = null;
  }


  detach() {
    this._clearLongPress();
    if (this.drag) this.cancelDrag();
    if (this.cutDrag) this.cancelCutDrag();
    if (this.boxDrag) this.cancelBoxDrag();
    this._releasePointerCapture();
    this._pointers.clear();
    this._pointerTypes.clear();
    this._tap = null;
    this._holdState = null;
    this._autoMultiSnapshot = null;
    if (this._cleanup) {
      this._cleanup();
      this._cleanup = null;
    }
    this._attached = null;
    return this;
  }
}


Object.assign(
  MeshEditor.prototype,
  meshEditorTopologyMethods,
  meshEditorNumericMethods,
  meshEditorAttachMethods
);
