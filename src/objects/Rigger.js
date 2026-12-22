import { Vec3 } from '../math/Vec3.js';
import { Mat4 } from '../math/Mat4.js';
import { clientToLocalPoint } from '../core/viewportCoords.js';
import { BufferAttribute } from '../geometry/BufferAttribute.js';
import { SphereGeometry } from '../geometry/primitives.js';
import { StandardMaterial } from '../materials/BuiltinMaterials.js';
import { Bone } from './Bone.js';
import { Skeleton } from './Skeleton.js';
import { SkeletonHelper } from './SkeletonHelper.js';
import { SkinnedMesh } from './SkinnedMesh.js';
import {
  _vC,
  _vD,
  clamp,
  collectRigBones,
  collectRigContext,
  collectRigMeshes,
  computeModelSymmetryCenter,
  getBoneTipWorld,
  getMirrorCenterThreshold,
  hasChildBone,
  isPointOnMirrorCenter,
  isRigMesh,
  isSkinnedWithWeights,
  mirrorWorldPoint,
  orientBoneWorld,
  pickRigSurface,
  projectScreenToWorldPlane,
  rootLocalToWorld,
  setBoneWorldPosition,
  worldToRootLocal,
} from './rigging/rigMath.js';
import {
  RIG_STRENGTH_MIN,
  RIG_STRENGTH_MAX,
  applyWeightBrushAt,
  bindMeshesToSkeleton,
  computeAutoSkinWeights,
  findFirstWeightedBone,
  formatRigStrength,
  pruneMeshSkinWeights,
  rigSliderToStrength,
  rigStrengthToSlider,
  sampleVertexBoneWeight,
  updateMeshWeightHeatmap,
  weightToHeatRgb,
} from './rigging/skinWeights.js';
import {
  drawBoneDiamond,
  drawBrushCircle2D,
  drawRigOverlay,
  getScreenEndpoints,
  pickBoneSegment2D,
  pickEndpoint2D,
  renderRigOverlay,
} from './rigging/rigOverlay.js';
import { createSampleIkModel } from './rigging/ikSampleModel.js';
import { riggerWeightBrushMethods } from './rigging/rigger/weights/brush.js';
import { riggerWeightSessionMethods } from './rigging/rigger/weights/session.js';
import { riggerBoneToolMethods } from './rigging/rigger/bones/boneTool.js';
import { riggerAttachMethods } from './rigging/rigger/interaction/attach.js';

export {
  RIG_STRENGTH_MIN,
  RIG_STRENGTH_MAX,
  computeAutoSkinWeights,
  weightToHeatRgb,
  updateMeshWeightHeatmap,
  applyWeightBrushAt,
  sampleVertexBoneWeight,
  pruneMeshSkinWeights,
  bindMeshesToSkeleton,
  rigSliderToStrength,
  rigStrengthToSlider,
  formatRigStrength,
};

/**
 * Herramienta interactiva de rigging y pintura de pesos de Made3D.
 *
 * Encapsula toda la lógica de dominio sin depender del DOM del editor:
 * - Creación rápida de huesos en cadena, espejo (`_L` / `_R`) e imán centrado dentro de la malla.
 * - Cálculo automático de pesos (`computeAutoSkinWeights`) y fijado a `SkinnedMesh` (`bindRig`).
 * - Pintura y borrado de pesos con mapa de calor por vértice (`applyWeightBrushAt`).
 * - Dibujo del overlay 2D de huesos y brocha, y manejo opcional de eventos de puntero vía `attach()`.
 */
export class Rigger {
  constructor(opts = {}) {
    this.enabled = Boolean(opts.enabled);
    this.boneTool = Boolean(opts.boneTool);
    this.mirror = Boolean(opts.mirror);
    this.mirrorAxis = opts.mirrorAxis === 'y' || opts.mirrorAxis === 'z' ? opts.mirrorAxis : 'x';
    this.magnet = Boolean(opts.magnet);
    this.weightPaint = Boolean(opts.weightPaint);
    this.posePreview = false;
    this.weightBrushMode =
      opts.weightBrushMode === 'erase' ||
      opts.weightBrushMode === 'smooth' ||
      opts.weightBrushMode === 'fill' ||
      opts.weightBrushMode === 'eyedropper'
        ? opts.weightBrushMode
        : (opts.eraser ? 'erase' : 'paint');
    this.brushSize = opts.brushSize ?? 0.4;
    this.brushStrength = opts.brushStrength ?? 0.2;
    this.sampledWeight = null;

    this.activeTipBone = null;
    this.activeTipAttach = 'head';
    this.selectedBone = null;
    this.hover = null;
    this._pointerScreen = null;
    this.isPainting = false;

    this.lockedBones = new Set();
    this._mirrorPairs = new WeakMap();
    this._savedWeightState = new WeakMap();
    this._savedBonePoses = new Map();
    this._weightPaintMeshes = new Set();
    this._pointers = new Set();
    this._pointerState = null;
    this._activePointerId = null;
    this._captureEl = null;
    this._smoothFilter = null;
    this._pendingWeightMoves = [];
    this._weightMoveRaf = 0;
    this._isMobile = opts.isMobile ?? (
      typeof navigator !== 'undefined' && (
        /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '') ||
        (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches)
      )
    );
    this._attached = null;
    this._cleanup = null;
  }

  get eraser() {
    return this.weightBrushMode === 'erase';
  }

  set eraser(on) {
    if (on) this.weightBrushMode = 'erase';
    else if (this.weightBrushMode === 'erase') this.weightBrushMode = 'paint';
  }

  static isRigMesh(m) {
    return isRigMesh(m);
  }

  static isSkinnedWithWeights(mesh) {
    return isSkinnedWithWeights(mesh);
  }

  static hasChildBone(bone) {
    return hasChildBone(bone);
  }

  static collectMeshes(root) {
    return collectRigMeshes(root);
  }

  static collectBones(root, extraMeshes = []) {
    return collectRigBones(root, extraMeshes);
  }

  static collectContext(root, selected = null, isNodeValid = null) {
    return collectRigContext(root, selected, isNodeValid);
  }

  static worldToRootLocal(root, worldPt, out = new Vec3()) {
    return worldToRootLocal(root, worldPt, out);
  }

  static rootLocalToWorld(root, localPt, out = new Vec3()) {
    return rootLocalToWorld(root, localPt, out);
  }

  static mirrorWorldPoint(root, worldPt, out = new Vec3(), opts = {}) {
    return mirrorWorldPoint(root, worldPt, out, opts);
  }

  static getMirrorCenterThreshold(root, primaryMesh = null, opts = {}) {
    return getMirrorCenterThreshold(root, primaryMesh, opts);
  }

  static isPointOnMirrorCenter(root, worldPt, primaryMesh = null, opts = {}) {
    return isPointOnMirrorCenter(root, worldPt, primaryMesh, opts);
  }

  static orientBoneWorld(bone, worldHead, worldTail) {
    return orientBoneWorld(bone, worldHead, worldTail);
  }

  static setBoneWorldPosition(bone, worldPt, keepWorldRotation = false) {
    return setBoneWorldPosition(bone, worldPt, keepWorldRotation);
  }

  static getBoneTipWorld(bone, attach = 'tail', out = new Vec3()) {
    return getBoneTipWorld(bone, attach, out);
  }

  static pickSurface(camera, ndcX, ndcY, meshes, opts = {}) {
    return pickRigSurface(camera, ndcX, ndcY, meshes, opts);
  }

  static getScreenEndpoints(bones, camera, W, H) {
    return getScreenEndpoints(bones, camera, W, H);
  }

  static pickEndpoint2D(localX, localY, W, H, camera, bones, opts = {}) {
    return pickEndpoint2D(localX, localY, W, H, camera, bones, opts);
  }

  static pickBoneSegment2D(localX, localY, W, H, camera, bones, opts = {}) {
    return pickBoneSegment2D(localX, localY, W, H, camera, bones, opts);
  }

  _nextBoneName(bones, suffix = '') {
    const existing = new Set((bones || []).map((b) => b.name));
    let idx = (bones?.length || 0) + 1;
    while (existing.has(`Hueso ${idx}${suffix}`)) idx++;
    return `Hueso ${idx}${suffix}`;
  }

  _isNodeAlive(node) {
    if (!node) return false;
    const cfg = this._attached;
    if (cfg && typeof cfg.isNodeAlive === 'function') {
      return Boolean(cfg.isNodeAlive(node));
    }
    const scene = cfg && typeof cfg.getScene === 'function' ? cfg.getScene() : cfg?.scene;
    if (!scene) return true;
    let cur = node;
    while (cur) {
      if (cur === scene) return true;
      cur = cur.parent;
    }
    return false;
  }

  _invalidateScene(opts = {}) {
    const cfg = this._attached || {};
    const scene = opts.scene || (typeof cfg.getScene === 'function' ? cfg.getScene() : cfg.scene);
    const gizmo = opts.gizmo || (typeof cfg.getGizmo === 'function' ? cfg.getGizmo() : cfg.gizmo);
    const picker = opts.picker || (typeof cfg.getPicker === 'function' ? cfg.getPicker() : cfg.picker);
    const mixer = opts.mixer || (typeof cfg.getMixer === 'function' ? cfg.getMixer() : cfg.mixer);
    SkeletonHelper.invalidateScene(scene, { gizmo, picker, mixer });
    if (typeof cfg.onInvalidate === 'function') cfg.onInvalidate();
  }

  _emitStatus(msg, isWarn = false) {
    if (msg && this._attached && typeof this._attached.onStatus === 'function') {
      this._attached.onStatus(msg, isWarn);
    }
  }

  _emitStateChange() {
    if (this._attached && typeof this._attached.onStateChange === 'function') {
      this._attached.onStateChange(this);
    }
  }


  drawBrushCircle2D(c, camera, W, H, center, normal, radius, modeOrErase = false) {
    drawBrushCircle2D(c, camera, W, H, center, normal, radius, modeOrErase);
  }

  _drawBoneDiamond(c, ax, ay, bx, by, active) {
    drawBoneDiamond(c, ax, ay, bx, by, active);
  }

  drawOverlay(c, camera, W, H, bones = []) {
    return drawRigOverlay(this, c, camera, W, H, bones);
  }

  renderOverlay(canvas, camera, bones, opts = {}) {
    return renderRigOverlay(this, canvas, camera, bones, opts);
  }

  drawAttachedOverlay(camera) {
    const cfg = this._attached;
    if (!cfg || !cfg.overlay || !this.enabled || cfg.overlay.hidden || !camera) return false;
    const ctx = typeof cfg.getContext === 'function' ? cfg.getContext() : null;
    const bones = ctx?.allBones || [];
    return this.renderOverlay(cfg.overlay, camera, bones, {
      referenceElement: cfg.referenceElement || cfg.domElement,
    });
  }

  setEnabled(on) {
    const next = Boolean(on);
    if (!next) {
      this.flushActiveWeightStroke();
      this._releasePointerCapture();
      this._activePointerId = null;
      if (this._pointerState?.controlsPaused && this._attached) {
        const ctrl = typeof this._attached.getControls === 'function' ? this._attached.getControls() : this._attached.controls;
        const canEnable = typeof this._attached.getControlsEnabled === 'function' ? Boolean(this._attached.getControlsEnabled()) : true;
        if (ctrl) ctrl.enabled = canEnable;
      }
      this._pointerState = null;
      this._pointers.clear();
      this.isPainting = false;
      this.weightPaint = false;
      this.posePreview = false;
      this.boneTool = false;
      this.hover = null;
      this.restoreWeightPaint();
    }
    this.enabled = next;
    const cfg = this._attached;
    if (cfg?.overlay) {
      cfg.overlay.hidden = !next;
      if (!next) {
        const c = cfg.overlay.getContext('2d');
        if (c) c.clearRect(0, 0, cfg.overlay.width, cfg.overlay.height);
      }
    }
    return this;
  }


  detach() {
    this._cancelPendingWeightMove();
    this._smoothFilter = null;
    this._releasePointerCapture();
    this._activePointerId = null;
    if (this._cleanup) {
      this._cleanup();
      this._cleanup = null;
    }
    this._pointers.clear();
    this._pointerState = null;
    this._attached = null;
    return this;
  }

  /**
   * Construye un personaje de prueba articulado con piel deformada, pesos de skinning
   * y una jerarquía de huesos-punto listos para animar y probar en escena.
   */
  static createSampleRig({ color = 0x38bdf8, shininess = 42, position = null } = {}) {
    const geo = new SphereGeometry(0.85, 24, 18);
    const posAttr = geo.attributes.position;
    const arr = posAttr.array;
    const count = posAttr.count;
    const skinIndex = new Float32Array(count * 4);
    const skinWeight = new Float32Array(count * 4);

    const yCenterOffset = 1.2325;
    for (let i = 0; i < count; i++) {
      const x = arr[i * 3] * 0.72;
      const yRaw = (arr[i * 3 + 1] + 0.85) * 1.45;
      const y = yRaw - yCenterOffset;
      const z = arr[i * 3 + 2] * 0.72;
      arr[i * 3] = x;
      arr[i * 3 + 1] = y;
      arr[i * 3 + 2] = z;

      if (yRaw < 0.95) {
        skinIndex[i * 4] = 2;
        skinWeight[i * 4] = 1;
      } else if (yRaw < 1.75) {
        const t = (yRaw - 0.95) / 0.8;
        skinIndex[i * 4] = 2;
        skinIndex[i * 4 + 1] = 3;
        skinWeight[i * 4] = 1 - t;
        skinWeight[i * 4 + 1] = t;
      } else {
        const t = Math.min(1, (yRaw - 1.75) / 0.7);
        skinIndex[i * 4] = 3;
        skinIndex[i * 4 + 1] = 4;
        skinWeight[i * 4] = 1 - t;
        skinWeight[i * 4 + 1] = t;
      }
    }
    posAttr.needsUpdate = true;
    geo.setAttribute('skinIndex', skinIndex, 4);
    geo.setAttribute('skinWeight', skinWeight, 4);

    const mat = new StandardMaterial({ color, shininess });
    const skinned = new SkinnedMesh(geo, mat);
    skinned.castShadow = true;
    skinned.receiveShadow = true;

    const boneRaiz = new Bone();
    boneRaiz.name = 'Raiz';
    boneRaiz.position.set(0, 0.4 - yCenterOffset, 0);

    const boneCadera = new Bone();
    boneCadera.name = 'Cadera';
    boneCadera.position.set(0, 0, 0);

    const boneBaseFK = new Bone();
    boneBaseFK.name = 'Base_FK';
    boneBaseFK.position.set(0, 0, 0);

    const boneTorso = new Bone();
    boneTorso.name = 'Torso';
    boneTorso.position.set(0, 0.95, 0);

    const boneCabeza = new Bone();
    boneCabeza.name = 'Cabeza';
    boneCabeza.position.set(0, 0.8, 0);

    boneRaiz.add(boneCadera);
    boneCadera.add(boneBaseFK);
    boneBaseFK.add(boneTorso);
    boneTorso.add(boneCabeza);

    skinned.add(boneRaiz);
    if (Array.isArray(position)) {
      skinned.position.set(position[0] || 0, position[1] || 0, position[2] || 0);
    } else if (position && position.x !== undefined) {
      skinned.position.copy(position);
    } else {
      skinned.position.set(0, 0, 0);
    }
    skinned.updateWorldMatrix(true, true);
    skinned.bind(
      new Skeleton([boneRaiz, boneCadera, boneBaseFK, boneTorso, boneCabeza]),
      skinned.matrixWorld.clone()
    );
    return skinned;
  }

  /**
   * Construye un modelo humanoide de prueba con rig IK completo de 15 huesos (brazos, piernas,
   * espalda, pelvis y cabeza) listo para posar y animar en modo IK.
   */
  static createSampleIkModel(opts = {}) {
    return createSampleIkModel(opts);
  }
}


Object.assign(
  Rigger.prototype,
  riggerWeightBrushMethods,
  riggerWeightSessionMethods,
  riggerBoneToolMethods,
  riggerAttachMethods
);
