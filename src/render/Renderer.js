import { Mat4 } from '../math/Mat4.js';
import { Vec3 } from '../math/Vec3.js';
import { Frustum } from './Frustum.js';
import { isTransformedBoxInFrustum } from './spatialChunks.js';
import { SoftwareOcclusionCuller } from './occlusionCuller.js';
import { Texture } from '../textures/Texture.js';
import { createProceduralEnvironment } from '../textures/EnvironmentLoader.js';
import { GL2Backend } from './WebGL2/GL2Backend.js';
import { getQemLodGeometry } from './qemLod.js';
import { MegaModelManager } from './megaModel.js';
import { AdaptiveGovernor } from './adaptiveGovernor.js';
import {
  MAX_DIR,
  MAX_POINT,
  MAX_SPOT,
  cmpOpaque,
  cmpOpaqueFrontToBack,
  cmpTransparent,
  s2l,
  detectMobile,
  detectDeviceTier,
  getMaxTextureDimForTier,
  getSkyHorizonSrgb,
  buildLightView,
  computePointShadowMatrices,
  computeLightMatrix,
  disposeRenderObject,
} from './rendererHelpers.js';

import { mirrorMethods } from './rendererMirrors.js';
import { captureMethods, getSsaaJitterSamples } from './rendererCapture.js';

export { getSsaaJitterSamples };

export class Renderer {
  /**
   * opts: { canvas, backend: 'webgl2'|'webgpu'|'auto', quality: 'auto'|'high'|'medium'|'low',
   *         colorSpace: 'srgb'|'linear', antialias, alpha, pixelRatio, targetFps, shadowScale }
   */
  constructor(opts = {}) {
    this.domElement = opts.canvas || document.createElement('canvas');
    this.isMobile = detectMobile();
    this.deviceTier = detectDeviceTier();
    this.targetFps = opts.targetFps || 60;
    this.clearColor = [0, 0, 0];
    this.contextLost = false;
    this.onContextLost = null;
    this.onContextRestored = null;
    this._colorSpace = opts.colorSpace || 'srgb';
    this.info = {
      backend: 'webgl2',
      deviceTier: this.deviceTier,
      calls: 0,
      triangles: 0,
      lines: 0,
      drawn: 0,
      culled: 0,
      occluded: 0,
      instances: 0,
      pixelRatio: 1,
      fps: 0,
      renderMs: 0,
      shadowMapSize: 0,
      memory: { geometries: 0, geometryBytesRaw: 0, geometryBytesGpu: 0, textures: 0, programs: 0, instanceBuffers: 0 },
    };

    this._quality = opts.quality || 'auto';
    this._ratioOverride = opts.pixelRatio;
    this._shadowScaleOverride = opts.shadowScale;
    this.shadowScale = 1;

    this._frustum = new Frustum();
    this._occlusionCuller = new SoftwareOcclusionCuller(48, 27, 4);
    this.occlusionCulling = opts.occlusionCulling !== undefined ? Boolean(opts.occlusionCulling) : true;
    this.frontToBackOpaque = opts.frontToBackOpaque;
    this._viewProj = new Mat4();
    this._pool = [];
    this._poolN = 0;
    this._opaque = [];
    this._transparent = [];
    this._casters = [];
    this._afterRender = [];
    this._frame = 0;
    this._epoch = 0;
    this._cam = null;
    this._ve = null;
    this._t0 = performance.now();
    this._last = 0;
    this._lastAdaptAt = 0;
    this._ema = 0;
    this._renderMsEma = 0;
    this._interactionScale = 1;
    this._wasInteracting = false;
    this._lastSceneTriangles = 0;
    this.interactionMeshLod = Boolean(opts.interactionMeshLod);
    this.qemInteractionLod = opts.qemInteractionLod !== undefined ? Boolean(opts.qemInteractionLod) : true;
    this.distanceLod = opts.distanceLod !== undefined ? Boolean(opts.distanceLod) : true;
    this.alwaysScreenCull = opts.alwaysScreenCull;
    this.lowEndTextureCap = Number(opts.lowEndTextureCap) || 0;
    this.sharpUpscale = opts.sharpUpscale !== undefined ? Boolean(opts.sharpUpscale) : true;
    this.superResolution = opts.superResolution !== undefined ? Boolean(opts.superResolution) : true;
    this.fastSpatialUpscale = opts.fastSpatialUpscale !== undefined ? Boolean(opts.fastSpatialUpscale) : true;
    this.temporalUpscale = opts.temporalUpscale !== undefined ? Boolean(opts.temporalUpscale) : true;
    this.motionTemporalUpscale = opts.motionTemporalUpscale !== undefined ? Boolean(opts.motionTemporalUpscale) : true;
    this.foveatedRendering = opts.foveatedRendering !== undefined ? Boolean(opts.foveatedRendering) : null;
    this.foveatedStrength = typeof opts.foveatedStrength === 'number' ? opts.foveatedStrength : null;
    this.staticShadowCache = opts.staticShadowCache !== undefined ? Boolean(opts.staticShadowCache) : true;
    this.gpuGeometryCompression = opts.gpuGeometryCompression !== undefined ? Boolean(opts.gpuGeometryCompression) : true;
    this.sharpness = typeof opts.sharpness === 'number' ? opts.sharpness : null;
    this._temporalSampleIdx = 0;
    this._temporalMaxSamples = 6;
    this._temporalActiveInFrame = false;
    this._motionTemporalInFrame = false;
    this._lastTemporalCamSig = '';
    this._origProjBackup = new Float32Array(16);
    this._projJittered = false;
    this._curUnjitteredVP = new Mat4();
    this._curInvVP = new Mat4();
    this._prevUnjitteredVP = new Mat4();
    this._reprojMatrix = new Mat4();
    this._hasPrevVP = false;
    this._lastReprojScene = null;
    this._lastReprojSizeSig = '';
    this._lastStaticShadowSig = '';
    this._internalW = 0;
    this._internalH = 0;
    this._displayW = 0;
    this._displayH = 0;
    this._upscaling = false;
    this.pixelateOnRotate = opts.pixelateOnRotate !== undefined ? Boolean(opts.pixelateOnRotate) : true;
    this._skipQemLod = false;
    this._onLodReady = null;
    this._lodOptions = null;
    this._qemLodOptions = null;
    this._maxTexDimCache = 0;
    this._frameUploads = 0;
    this._maxFrameUploads = Number(opts.maxFrameUploads) || 0;
    this._uploadedProxies = new WeakSet();
    this.megaMode = Boolean(opts.megaMode);
    this.megaManager = opts.megaManager || null;
    this.governor = new AdaptiveGovernor({
      deviceTier: this.deviceTier,
      isMobile: this.isMobile,
      targetFps: this.targetFps,
    });
    this._sceneHasOccluders = false;
    this._cool = 0;
    this._ceil = Infinity;
    this._n = 0;
    this._target = 1000 / this.targetFps;

    const el = this.domElement;
    this._w = el.clientWidth || el.width || 300;
    this._h = el.clientHeight || el.height || 150;
    this._style = !opts.canvas;
    this._styled = false;
    this._rt = null;

    this._globals = {
      uView: null,
      uProjection: null,
      uTime: 0,
      uCameraPos: new Float32Array(3),
      uAmbient: new Float32Array(3),
      uDirColor: new Float32Array(MAX_DIR * 3),
      uDirDir: new Float32Array(MAX_DIR * 3),
      uDirCount: 0,
      uPointPos: new Float32Array(MAX_POINT * 3),
      uPointColor: new Float32Array(MAX_POINT * 3),
      uPointDist: new Float32Array(MAX_POINT),
      uPointDecay: new Float32Array(MAX_POINT),
      uPointCount: 0,
      uSpotPos: new Float32Array(MAX_SPOT * 3),
      uSpotDir: new Float32Array(MAX_SPOT * 3),
      uSpotColor: new Float32Array(MAX_SPOT * 3),
      uSpotDist: new Float32Array(MAX_SPOT),
      uSpotDecay: new Float32Array(MAX_SPOT),
      uSpotCosOuter: new Float32Array(MAX_SPOT),
      uSpotCosInner: new Float32Array(MAX_SPOT),
      uSpotCount: 0,
      uFogColor: new Float32Array(3),
      uFogNear: 0,
      uFogFar: 0,
      uFogDensity: 0,
      uShadowMap: null,
      uShadowMatrix: new Mat4(),
      uShadowBias: 0,
      uShadowRadius: 1.25,
      uShadowStrength: 1,
      uShadowLight: -1,
      uShadowNear: 0.15,
      uShadowFar: 35,
      uEnvMap: null,
      uEnvIntensity: 1,
      uEnvHasMap: 0,
      uEnvMaxMip: 0,
      uEnvGain: 1,
      uEnvSH: new Float32Array(27),
      uShadeParams0: new Float32Array([0, 0, 0, 1]),
      uShadeParams1: new Float32Array([0, 0, 0, 0]),
      uShadeParams2: new Float32Array([0.75, 0.75, 0, 0]),
      uShadeObjColor: new Float32Array([0.72, 0.75, 0.80, 1]),
    };
    this._envShVec4 = new Float32Array(36);
    this._pointShadowVPs = Array.from({ length: 6 }, () => new Mat4());
    this._shadowRange = { near: 0.15, far: 35 };
    this._dummyBlackTex = new Texture(null, {
      mipmaps: [{ data: new Uint8Array([0, 0, 0, 255]), width: 1, height: 1 }],
      width: 1,
      height: 1,
      colorSpace: 'linear',
      flipY: false,
      wrapS: 'repeat',
      wrapT: 'clamp',
      minFilter: 'linear',
      magFilter: 'linear',
    });
    this._globals.uEnvMap = this._dummyBlackTex;
    this._nDir = 0;
    this._nPoint = 0;
    this._nSpot = 0;
    this._fogOn = false;
    this._skyOn = false;
    this._skyEnv = null;
    this._skyPreset = 'none';
    this._shadowOn = false;
    this._shadowLightIndex = -1;
    this._shadowLight = null;
    this._lastShadowInfo = null;
    this._lastRenderToCanvasRenderedViewport = false;
    this._lockedCaptureSize = null;
    this._renderingReflection = false;
    this._invertFaceCulling = false;
    this._reflectionExcludeMesh = null;
    this._mirrorTargets = new Map();
    this._mirrorCam = null;
    this._mirrorReflMat = new Mat4();
    this._mirrorReflWorld = new Mat4();
    this._mirrorCenter = [0, 0, 0];
    this._mirrorEye = new Vec3();
    this._mirrorTarget = new Vec3();
    this._mirrorUp = new Vec3();
    this.neutralLighting = Boolean(opts.neutralLighting);
    this.shadowsEnabled = opts.shadowsEnabled !== undefined ? Boolean(opts.shadowsEnabled) : true;
    this.detailMapsEnabled = opts.detailMapsEnabled !== undefined ? Boolean(opts.detailMapsEnabled) : true;
    this._detailMapsOn = this.detailMapsEnabled;
    this.shadingMode = opts.shadingMode || null;
    this.shadingOptions = opts.shadingOptions || null;
    this._shadingMode = null;
    this._activeShade = null;
    this._outlineMeshes = [];
    this._studioEnv = null;
    this._previewEnvs = new Map();
    this.backend = null;

    if (!opts._deferBackend) {
      const req = (opts.backend || 'webgl2').toLowerCase();
      if (req === 'webgpu') {
        throw new Error('Made3D: WebGPU se inicializa de forma asíncrona. Usa `await Renderer.create({ ...opts, backend: "webgpu" })`.');
      }
      this.backend = new GL2Backend(this, opts);
      this.deviceTier = detectDeviceTier(this.backend.gl || null);
      this.info.deviceTier = this.deviceTier;
      this.info.backend = this.backend.type;
      this.setQuality(this._quality);
    }
  }

  static async create(opts = {}) {
    const pref = (opts.backend || 'auto').toLowerCase();
    const renderer = new Renderer({ ...opts, _deferBackend: true });
    const webgpuTimeoutMs = Number.isFinite(Number(opts.webgpuTimeoutMs))
      ? Number(opts.webgpuTimeoutMs)
      : 2800;

    const tryWebGPU = async () => {
      if (typeof navigator === 'undefined' || !navigator.gpu) {
        throw new Error('Made3D: este navegador no expone navigator.gpu (WebGPU).');
      }
      const { GPUBackend } = await import('./WebGPU/GPUBackend.js');
      return GPUBackend.create(renderer, opts);
    };

    const tryWebGPUWithTimeout = () => {
      if (typeof setTimeout !== 'function' || webgpuTimeoutMs <= 0) {
        return tryWebGPU();
      }
      return new Promise((resolve, reject) => {
        let settled = false;
        const timer = setTimeout(() => {
          if (settled) return;
          settled = true;
          reject(new Error('Made3D: tiempo de espera agotado al iniciar WebGPU.'));
        }, webgpuTimeoutMs);
        timer?.unref?.();
        tryWebGPU().then(
          (backend) => {
            if (settled) {
              try { backend?.dispose?.(); } catch (_) {}
              return;
            }
            settled = true;
            clearTimeout(timer);
            resolve(backend);
          },
          (err) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            reject(err);
          }
        );
      });
    };

    if (pref === 'webgpu') {
      renderer.backend = await tryWebGPU();
    } else if (pref === 'webgl2') {
      renderer.backend = new GL2Backend(renderer, opts);
    } else {
      try {
        renderer.backend = await tryWebGPUWithTimeout();
      } catch (gpuErr) {
        try {
          renderer.backend = new GL2Backend(renderer, opts);
        } catch (glErr) {
          throw new Error(
            `Made3D: no se pudo inicializar WebGPU ni WebGL2 (${gpuErr?.message || gpuErr}; ${glErr?.message || glErr}).`
          );
        }
      }
    }

    renderer.deviceTier = detectDeviceTier(renderer.backend?.gl || null);
    renderer.info.deviceTier = renderer.deviceTier;
    renderer.info.backend = renderer.backend.type;
    renderer.setQuality(renderer._quality);
    return renderer;
  }

  static isWebGPUSupported() {
    return typeof navigator !== 'undefined' && Boolean(navigator.gpu);
  }

  get gl() { return this.backend && this.backend.gl ? this.backend.gl : null; }
  get device() { return this.backend && this.backend.device ? this.backend.device : null; }
  get backendType() { return this.backend ? this.backend.type : 'webgl2'; }
  get isWebGPU() { return this.backendType === 'webgpu'; }
  get isWebGL2() { return this.backendType === 'webgl2'; }
  get _frameId() { return this._frame; }

  isContextLost() {
    return this.contextLost || !this.backend || this.backend.isContextLost();
  }

  async waitForGpu(timeoutMs) {
    if (this.isContextLost() || !this.backend || typeof this.backend.waitForGpu !== 'function') return;
    await this.backend.waitForGpu(timeoutMs);
  }

  async readOffscreenRgba() {
    if (this.isContextLost() || !this.backend || typeof this.backend.readOffscreenRgba !== 'function') {
      return null;
    }
    return this.backend.readOffscreenRgba();
  }

  setRenderTarget(rt) {
    this._rt = rt || null;
    if (rt && this.backend) this.backend.prepareRenderTarget(rt);
    return this;
  }
  get renderTarget() { return this._rt; }

  getCapabilities() {
    if (this.backend) return this.backend.getCapabilities();
    return {
      backend: 'none',
      maxTextureSize: 4096,
      maxRenderbufferSize: 4096,
      maxViewportWidth: 4096,
      maxViewportHeight: 4096,
      maxRenderWidth: 4096,
      maxRenderHeight: 4096,
    };
  }

  clampRenderSize(width, height, opts = {}) {
    const caps = this.getCapabilities();
    const minSize = Math.max(1, Math.round(opts.minSize || 1));
    const maxOpt = opts.maxSize > 0 ? opts.maxSize : Infinity;
    const maxTex = caps.maxTextureSize > 0 ? caps.maxTextureSize : Infinity;
    const rbCap = opts.depthBuffer === false ? Infinity : (caps.maxRenderbufferSize > 0 ? caps.maxRenderbufferSize : maxTex);
    const vpW = opts.forTarget ? Infinity : (caps.maxViewportWidth > 0 ? caps.maxViewportWidth : maxTex);
    const vpH = opts.forTarget ? Infinity : (caps.maxViewportHeight > 0 ? caps.maxViewportHeight : maxTex);
    const capW = Math.max(minSize, Math.min(maxTex, rbCap, vpW, maxOpt));
    const capH = Math.max(minSize, Math.min(maxTex, rbCap, vpH, maxOpt));

    const reqW = Math.round(Number(width) || 1);
    const reqH = Math.round(Number(height) || 1);
    let w = Math.max(minSize, Math.min(capW, reqW));
    let h = Math.max(minSize, Math.min(capH, reqH));

    if (opts.preserveAspect && (reqW > capW || reqH > capH)) {
      const scale = Math.min(capW / Math.max(1, reqW), capH / Math.max(1, reqH));
      w = Math.max(minSize, Math.floor(reqW * scale));
      h = Math.max(minSize, Math.floor(reqH * scale));
    }
    if (opts.even) {
      w = Math.max(2, w - (w % 2));
      h = Math.max(2, h - (h % 2));
    }
    return {
      width: w,
      height: h,
      clamped: w !== reqW || h !== reqH,
      maxWidth: capW,
      maxHeight: capH,
      capabilities: caps,
    };
  }

  enableMegaModelMode(stats = null) {
    this.megaMode = true;
    const opts = {
      active: true,
      deviceTier: this.deviceTier || 'medium',
      isMobile: Boolean(this.isMobile),
      backendType: this.backend?.type || 'webgl2',
    };
    if (!this.megaManager) {
      this.megaManager = new MegaModelManager(opts);
    } else {
      this.megaManager.active = true;
      this.megaManager.updateBudgets(opts);
    }
    this._lodOptions = null;
    this._maxTexDimCache = 0;
    return { stats, budgets: this.megaManager.budgets };
  }

  /**
   * Pre-conditions governor level, internal pixelRatio, and interaction scale BEFORE
   * the very first frame of a newly opened/imported heavy model renders.
   */
  applySceneLoadBudget(stats = null, fileBytes = 0) {
    const tris = Number(stats?.totalTriangles) || 0;
    if (tris > 0) this._lastSceneTriangles = tris;
    const snap = this.governor ? this.governor.notifySceneLoad(stats, fileBytes) : null;
    const canAdjustRatio = Boolean(this.adaptive || this._quality === 'low');
    if (this.governor && canAdjustRatio && !this._ratioOverride && typeof this.governor.getInitialScenePixelRatio === 'function') {
      const targetR = this.governor.getInitialScenePixelRatio(this.maxPixelRatio || 1, this.minPixelRatio || 0.35);
      if (targetR < this.pixelRatio - 1e-4) {
        this.pixelRatio = targetR;
      }
      this._interactionScale = this._computeInteractionScale(0, this._target);
      this._qemLodOptions = null;
      this._lodOptions = null;
    }
    this.resetTemporal();
    this._resize();
    return snap;
  }

  disableMegaModelMode() {
    this.megaMode = false;
    if (this.megaManager) {
      this.megaManager.active = false;
    }
    this._lodOptions = null;
  }

  _getLodOptions() {
    if (!this.interactionMeshLod && !this.megaMode) return null;
    if (this._lodOptions) return this._lodOptions;
    if (this.megaMode && this.megaManager && !this.interactionMeshLod) {
      this._lodOptions = this.megaManager.getClusterLodOptions(this._onLodReady, () => Boolean(this.interacting));
      return this._lodOptions;
    }
    const q = this._quality;
    const tier = this.deviceTier || 'medium';
    let minTriangles = 180000;
    let targetTriangles = 80000;
    if (q === 'low' || (q === 'auto' && tier === 'ultra-low')) {
      minTriangles = 18000;
      targetTriangles = 14000;
    } else if ((q === 'auto' && (tier === 'low' || this.isMobile)) || (q === 'medium' && this.isMobile)) {
      minTriangles = 32000;
      targetTriangles = 24000;
    } else if (q === 'medium' || q === 'auto') {
      minTriangles = 90000;
      targetTriangles = 48000;
    }
    this._lodOptions = {
      minTriangles,
      targetTriangles,
      onReady: typeof this._onLodReady === 'function' ? this._onLodReady : null,
    };
    return this._lodOptions;
  }

  _getQemLodOptions() {
    if (!this.qemInteractionLod) return null;
    if (this.governor && !this.governor.allowQemWorker) return null;
    if (this._qemLodOptions) return this._qemLodOptions;
    const tier = this.deviceTier || 'medium';
    const isMobile = Boolean(this.isMobile);
    const maxCloneBytes = tier === 'ultra-low'
      ? 16 * 1024 * 1024
      : (isMobile ? 32 * 1024 * 1024 : 64 * 1024 * 1024);
    this._qemLodOptions = {
      isMobile,
      minTriangles: tier === 'ultra-low' ? 6000 : (isMobile ? 24000 : 48000),
      ratio: tier === 'ultra-low' ? 0.22 : (isMobile ? 0.28 : 0.35),
      targetTriangles: tier === 'ultra-low' ? 5000 : (isMobile ? 20000 : 36000),
      maxCloneBytes,
      onReady: () => {
        if (typeof this._onLodReady === 'function') this._onLodReady();
      },
    };
    return this._qemLodOptions;
  }

  getGovernorState() {
    return this.governor ? this.governor.getSnapshot() : null;
  }

  canUploadThisFrame() {
    const cap = this._maxFrameUploads > 0
      ? this._maxFrameUploads
      : (this.deviceTier === 'ultra-low' ? 2 : (this.isMobile || this.deviceTier === 'low' ? 4 : 12));
    return this._frameUploads < cap;
  }

  recordFrameUpload() {
    this._frameUploads++;
  }

  resolveRenderGeometry(mesh, screenPx = Infinity) {
    const base = mesh && mesh.geometry;
    if (!base || !this.qemInteractionLod || this._rt || this._skipQemLod) return base;
    if (this.governor && !this.governor.allowQemWorker) return base;
    if (this._shadingMode === 'wireframe') return base;
    const tier = this.deviceTier || 'medium';
    const heavyScene = (tier === 'ultra-low' && this._lastSceneTriangles > 100000)
      || (this.isMobile && this._lastSceneTriangles > 220000);
    const bias = this.governor ? this.governor.distanceLodBias : 1.0;
    const baseThreshold = (tier === 'ultra-low' ? 170 : (this.isMobile || tier === 'low' ? 120 : 80)) * bias;
    const distThreshold = heavyScene ? baseThreshold * 1.45 : baseThreshold;
    const useDistLod = this.distanceLod && Number.isFinite(screenPx) && screenPx < distThreshold;
    if (!this.interacting && !useDistLod) return base;
    const qOpts = this._getQemLodOptions();
    if (!qOpts) return base;
    const proxy = getQemLodGeometry(mesh, qOpts);
    if (!proxy) return base;
    // Throttle brand-new proxy GPU uploads across frames to prevent frame-time spikes
    if (!this._uploadedProxies.has(proxy)) {
      if (!this.canUploadThisFrame()) return base;
      this._uploadedProxies.add(proxy);
      this.recordFrameUpload();
    }
    return proxy;
  }

  _getMaxTextureDim() {
    if (this._maxTexDimCache > 0) return this._maxTexDimCache;
    const caps = this.getCapabilities();
    const hwMax = caps && caps.maxTextureSize > 0 ? caps.maxTextureSize : 4096;
    let dim = getMaxTextureDimForTier(this.deviceTier, this._quality, this.isMobile, hwMax);
    if (this.lowEndTextureCap >= 64 && (this.deviceTier === 'ultra-low' || this._quality === 'low')) {
      dim = Math.min(dim, this.lowEndTextureCap);
    }
    this._maxTexDimCache = dim;
    return this._maxTexDimCache;
  }

  get quality() { return this._quality; }
  setQuality(q) {
    this._quality = q;
    const dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
    const tier = this.deviceTier || 'medium';
    let max;
    switch (q) {
      case 'high': max = Math.min(dpr, 3); break;
      case 'medium': max = Math.min(dpr, 1.5); break;
      case 'low': max = Math.min(dpr, 1) * (tier === 'ultra-low' ? 0.65 : 0.75); break;
      default:
        max = tier === 'ultra-low'
          ? Math.min(dpr, 1.0)
          : (this.isMobile ? Math.min(dpr, tier === 'low' ? 1.25 : 1.5) : Math.min(dpr, 2));
    }
    if (this._shadowScaleOverride !== undefined) {
      this.shadowScale = this._shadowScaleOverride;
    } else {
      switch (q) {
        case 'high': this.shadowScale = 2; break;
        case 'medium': this.shadowScale = 1; break;
        case 'low': this.shadowScale = 0.5; break;
        default: this.shadowScale = tier === 'ultra-low' ? 0.35 : (this.isMobile ? 0.5 : 1);
      }
    }
    if (this._ratioOverride) max = this._ratioOverride;
    const minFloor = (q === 'low' || tier === 'ultra-low') ? 0.35 : (this.isMobile ? 0.45 : 0.55);
    this.maxPixelRatio = max;
    this.minPixelRatio = Math.min(minFloor, max);
    this.minInteractionPixelRatio = Math.min(
      (q === 'low' || tier === 'ultra-low') ? 0.25 : (this.isMobile ? 0.32 : 0.4),
      this.minPixelRatio
    );
    this.adaptive = q === 'auto';
    this._ceil = Infinity;
    this._target = 1000 / this.targetFps;
    this._n = 0;
    this._ema = 0;
    this._renderMsEma = 0;
    this._lastAdaptAt = 0;
    this._interactionScale = 1;
    this._lodOptions = null;
    this._maxTexDimCache = 0;
    this._cool = 0;
    this._dropFrom = null;
    this.pixelRatio = max;
    this._resize();
  }

  get colorSpace() { return this._colorSpace; }
  set colorSpace(v) {
    if (v !== this._colorSpace) {
      this._colorSpace = v;
      this._epoch++;
    }
  }

  setSize(w, h, updateStyle = true) {
    this._w = w;
    this._h = h;
    this._style = updateStyle;
    if (!updateStyle && this._styled && this.domElement.style) {
      this.domElement.style.width = '';
      this.domElement.style.height = '';
      this._styled = false;
    }
    this._resize();
  }
  get aspect() { return this._w / this._h; }

  beginRecordingSession(width, height) {
    if (this.backend && this.backend.supportsOffscreenCapture) {
      this._lockedCaptureSize = null;
      return false;
    }
    const clamped = this.clampRenderSize(width || this._w || 1920, height || this._h || 1080, {
      minSize: 2,
      even: true,
    });
    this._lockedCaptureSize = { width: clamped.width, height: clamped.height };
    const c = this.domElement;
    if (c.width !== clamped.width) c.width = clamped.width;
    if (c.height !== clamped.height) c.height = clamped.height;
    return true;
  }

  endRecordingSession() {
    if (!this._lockedCaptureSize) return;
    this._lockedCaptureSize = null;
    this._resize();
  }

  setPixelateOnRotate(enabled) {
    this.pixelateOnRotate = Boolean(enabled);
    if (!this.pixelateOnRotate) {
      this._interactionScale = 1;
    } else {
      const load = Math.max(this._ema || 0, this._renderMsEma > 0 ? this._renderMsEma * 1.45 : 0);
      this._interactionScale = this._computeInteractionScale(load, this._target);
    }
    this._resize();
    return this.pixelateOnRotate;
  }

  _effectivePixelRatio() {
    if (
      this.interacting &&
      this.pixelateOnRotate &&
      !this._rt &&
      !this._lockedCaptureSize &&
      this._interactionScale < 0.999
    ) {
      const floor = this.minInteractionPixelRatio > 0 ? this.minInteractionPixelRatio : this.minPixelRatio;
      return Math.max(floor, this.pixelRatio * this._interactionScale);
    }
    return this.pixelRatio;
  }

  /**
   * Computes crisp display presentation pixelRatio (capped safely for mobile bandwidth)
   * so low-res internal renders can be edge-upscaled cleanly without blocky staircases.
   */
  getDisplayPixelRatio(nativeDprOverride = null) {
    const rawDpr = Math.max(
      1,
      Number(nativeDprOverride) ||
        (typeof window !== 'undefined' && Number(window.devicePixelRatio)) ||
        1
    );
    const tier = this.deviceTier || 'medium';
    const defaultCap = tier === 'ultra-low' ? 1.75 : 2.0;
    const cap = this.governor ? Math.min(defaultCap, this.governor.displayRatioCap) : defaultCap;
    return Math.min(rawDpr, cap);
  }

  /**
   * Returns both fast internal 3D render size (rw, rh) and crisp display canvas size (dw, dh).
   */
  getInternalRenderSize() {
    const dw = this._displayW || this.domElement.width || 1;
    const dh = this._displayH || this.domElement.height || 1;
    const rw = this._internalW || dw;
    const rh = this._internalH || dh;
    return {
      rw: Math.max(1, rw | 0),
      rh: Math.max(1, rh | 0),
      dw: Math.max(1, dw | 0),
      dh: Math.max(1, dh | 0),
      upscaling: Boolean(this._upscaling && (dw > rw || dh > rh)),
    };
  }

  /**
   * Computes adaptive AMD FidelityFX CAS-style sharpening strength (0..0.78).
   * Engages automatically whenever internal pixelRatio is lower than the screen's native DPR
   * so low-resolution potato-phone frames stay crisp without paying high fill-rate costs.
   */
  getEffectiveSharpness(nativeDprOverride = null) {
    if (!this.sharpUpscale) return 0;
    if (typeof this.sharpness === 'number' && Number.isFinite(this.sharpness)) {
      return Math.max(0, Math.min(1, this.sharpness));
    }
    const nativeDpr = Math.max(
      1,
      Number(nativeDprOverride) ||
        (typeof window !== 'undefined' && Number(window.devicePixelRatio)) ||
        1
    );
    const effRatio = Math.max(0.1, this._effectivePixelRatio());
    const scale = effRatio / nativeDpr;
    if (scale >= 0.99) return 0;
    return Math.min(0.78, Math.max(0.18, (1.0 - scale) * 1.15 + 0.14));
  }

  /**
   * Computes lightweight foveated rendering strength (0..1).
   * Keeps full sharpness and edge-AA in the center while saving GPU ALU on outer screen edges.
   */
  getEffectiveFoveated() {
    if (this.foveatedRendering === false) return 0;
    if (typeof this.foveatedStrength === 'number' && Number.isFinite(this.foveatedStrength)) {
      return Math.max(0, Math.min(1, this.foveatedStrength));
    }
    const tier = this.deviceTier || 'medium';
    if (this.foveatedRendering === true) {
      return tier === 'ultra-low' ? 0.72 : 0.52;
    }
    if (tier === 'ultra-low') return 0.72;
    if (tier === 'low' || this.isMobile) return 0.38;
    return 0;
  }

  resetTemporal() {
    this._temporalSampleIdx = 0;
    this._lastTemporalCamSig = '';
    this._temporalActiveInFrame = false;
    this._motionTemporalInFrame = false;
    this._hasPrevVP = false;
    this._lastReprojScene = null;
    this._lastReprojSizeSig = '';
  }

  needsTemporalFrames() {
    const govAllowsIdle = !this.governor || this.governor.allowIdleTemporal !== false || this.governor.allowTemporalUpscale !== false;
    return Boolean(
      this._pendingGeoStream ||
      (this.temporalUpscale &&
        govAllowsIdle &&
        this._upscaling &&
        !this.interacting &&
        !this._rt &&
        this._temporalSampleIdx < this._temporalMaxSamples - 1)
    );
  }

  invalidateShadowCache() {
    this._lastStaticShadowSig = '';
    if (this._lastShadowInfo) {
      this._lastShadowInfo.frame = 0;
    }
  }

  _computeTemporalCamSig(camera, shadingMode) {
    let h = 2166136261;
    const mix = (v) => {
      const n = Math.round((Number(v) || 0) * 10000) | 0;
      h = Math.imul(h ^ n, 16777619) >>> 0;
    };
    const vm = camera?.viewMatrix?.elements;
    const pm = camera?.projectionMatrix?.elements;
    if (vm) {
      for (let i = 0; i < 16; i++) mix(vm[i]);
    }
    if (pm) {
      for (let i = 0; i < 16; i++) mix(pm[i]);
    }
    mix(this._internalW || 0);
    mix(this._internalH || 0);
    mix(this._displayW || 0);
    mix(this._displayH || 0);
    const modeCode = shadingMode === 'solid' ? 1 : shadingMode === 'material' ? 2 : shadingMode === 'rendered' ? 3 : 0;
    mix(modeCode);
    return h.toString(16);
  }

  _computeStaticShadowSig(scene, light, casters) {
    if (!scene || !light) return '';
    let h = 2166136261;
    const mix = (v) => {
      const n = Math.round((Number(v) || 0) * 1000) | 0;
      h = Math.imul(h ^ n, 16777619) >>> 0;
    };
    mix(this.shadowScale || 1);
    mix(this.getShadowMapSize(light) || 0);
    mix(this._detailMapsOn ? 1 : 0);
    mix(this.shadowsEnabled ? 1 : 0);
    mix(light.type === 'point' ? 3 : (light.type === 'spot' ? 2 : 1));
    mix(light.intensity || 0);
    const lc = light.color;
    if (lc) { mix(lc.r); mix(lc.g); mix(lc.b); }
    const lm = light.matrixWorld?.elements;
    if (lm) {
      for (let i = 0; i < 16; i++) mix(lm[i]);
    }
    const lt = light.target;
    if (lt) { mix(lt.x); mix(lt.y); mix(lt.z); }
    const count = casters ? casters.length : 0;
    mix(count);
    for (let i = 0; i < count; i++) {
      const c = casters[i];
      if (!c) continue;
      mix(c.id || i);
      mix(c.visible ? 1 : 0);
      const m = c.matrixWorld?.elements;
      if (m) {
        mix(m[0]); mix(m[1]); mix(m[2]);
        mix(m[4]); mix(m[5]); mix(m[6]);
        mix(m[8]); mix(m[9]); mix(m[10]);
        mix(m[12]); mix(m[13]); mix(m[14]);
      }
      const g = c.geometry;
      if (g) mix(g.version || 0);
      if (c.morphTargetInfluences && c.morphTargetInfluences.length) {
        for (let k = 0; k < c.morphTargetInfluences.length; k++) mix(c.morphTargetInfluences[k]);
      }
    }
    return `${h.toString(16)}:${count}`;
  }

  _resize() {
    const c = this.domElement;
    if (this._lockedCaptureSize) {
      if (c.width !== this._lockedCaptureSize.width) c.width = this._lockedCaptureSize.width;
      if (c.height !== this._lockedCaptureSize.height) c.height = this._lockedCaptureSize.height;
      this._internalW = this._lockedCaptureSize.width;
      this._internalH = this._lockedCaptureSize.height;
      this._displayW = this._lockedCaptureSize.width;
      this._displayH = this._lockedCaptureSize.height;
      this._upscaling = false;
      if (c.style && c.style.imageRendering) c.style.imageRendering = '';
      this.info.pixelRatio = this.pixelRatio;
      return;
    }
    const effRatio = this._effectivePixelRatio();
    const minH = this.minInternalHeight > 0 ? this.minInternalHeight : 0;
    const floorScale = (minH > 0 && this._h > 0 && !this._rt && !this.interacting && !this.governor?.heavyScene)
      ? Math.min(this.maxPixelRatio || 1, minH / this._h)
      : 0;
    const activeRatio = Math.max(effRatio, floorScale);
    const rw = Math.max(1, Math.floor(this._w * activeRatio));
    const rh = Math.max(1, Math.floor(this._h * activeRatio));
    const govAllowsCas = !this.governor || this.governor.allowCasPostPass !== false;
    const govAllowsFastGsr = this.fastSpatialUpscale !== false && (!this.governor || this.governor.allowFastUpscale !== false);
    const hasUpscaler = Boolean(
      this.superResolution &&
      this.sharpUpscale &&
      !this._rt &&
      this.isWebGL2 &&
      this.backend &&
      this.backend.compositor &&
      (govAllowsCas || govAllowsFastGsr)
    );
    const wantPixelated = Boolean(
      this.interacting &&
      this.pixelateOnRotate &&
      !hasUpscaler &&
      !this._rt &&
      effRatio < this.pixelRatio * 0.92
    );
    const canSuperRes = Boolean(hasUpscaler && !wantPixelated);
    const displayRatio = canSuperRes ? Math.max(effRatio, this.getDisplayPixelRatio()) : effRatio;
    const dw = canSuperRes ? Math.max(rw, Math.floor(this._w * displayRatio)) : rw;
    const dh = canSuperRes ? Math.max(rh, Math.floor(this._h * displayRatio)) : rh;
    const upscaling = canSuperRes && (dw > rw || dh > rh);

    this._internalW = rw;
    this._internalH = rh;
    this._displayW = dw;
    this._displayH = dh;
    this._upscaling = upscaling;

    // Avoid reallocating the entire WebGL2 backbuffer for tiny <=4px jitter during adaptive nudges or dragging.
    const wDiff = Math.abs((c.width || 0) - dw);
    const hDiff = Math.abs((c.height || 0) - dh);
    const allowSkipAlloc = Boolean(
      !this._rt &&
      !this._lockedCaptureSize &&
      c.width > 0 &&
      c.height > 0 &&
      wDiff <= 4 &&
      hDiff <= 4
    );
    if (!allowSkipAlloc) {
      if (c.width !== dw) c.width = dw;
      if (c.height !== dh) c.height = dh;
    } else {
      this._displayW = c.width;
      this._displayH = c.height;
    }
    if (c.style) {
      const nextRendering = wantPixelated ? 'pixelated' : '';
      if (c.style.imageRendering !== nextRendering) {
        c.style.imageRendering = nextRendering;
      }
      if (this._style) {
        c.style.width = this._w + 'px';
        c.style.height = this._h + 'px';
        this._styled = true;
      }
    }
    this.info.pixelRatio = effRatio;
    this.info.upscaling = upscaling;
  }

  _computeInteractionScale(load, target) {
    if (!this.pixelateOnRotate) return 1;
    const tris = this._lastSceneTriangles || 0;
    const ms = this._renderMsEma || 0;
    const tier = this.deviceTier || 'medium';
    let base = 1;
    if (tier === 'ultra-low') {
      if (tris > 80000 || ms > 26 || load > target * 1.45) base = 0.32;
      else if (tris > 12000 || ms > 12 || load > target * 1.1) base = 0.44;
      else base = 0.65;
    } else if (tier === 'low' || this.isMobile) {
      if (tris > 150000 || ms > 28 || load > target * 1.45) base = 0.36;
      else if (tris > 35000 || ms > 14 || load > target * 1.15) base = 0.52;
      else base = 0.85;
    } else if (tris > 350000 || ms > 28 || load > target * 1.5) {
      base = 0.44;
    } else if (tris > 100000 || ms > 16 || load > target * 1.2) {
      base = 0.62;
    }
    if (this.governor && typeof this.governor.getInteractionScale === 'function') {
      return Math.min(base, this.governor.getInteractionScale(tris));
    }
    return base;
  }

  _adapt(nowArg, forceInteractionCheck = false) {
    const now = typeof nowArg === 'number' ? nowArg : performance.now();
    let dt = 0;
    if (this._last) {
      dt = now - this._last;
      if (dt > 0 && dt < 250) {
        this._ema = this._ema ? this._ema * 0.8 + dt * 0.2 : dt;
        this._n++;
        this.info.fps = Math.max(1, Math.round(1000 / this._ema));
      }
    }
    this._last = now;
    if (!this.adaptive) {
      const target = this._target;
      const renderLoad = this._renderMsEma > 0 ? this._renderMsEma * 1.45 : 0;
      const load = Math.max(this._ema || 0, renderLoad);
      const wantIntScale = this._computeInteractionScale(load, target);
      if (Math.abs(wantIntScale - this._interactionScale) > 0.01) {
        this._interactionScale = wantIntScale;
        forceInteractionCheck = true;
      }
      if (forceInteractionCheck) this._resize();
      return;
    }

    const target = this._target;
    const renderLoad = this._renderMsEma > 0 ? this._renderMsEma * 1.45 : 0;
    const load = Math.max(this._ema || 0, renderLoad);
    let resized = forceInteractionCheck;

    const wantIntScale = this._computeInteractionScale(load, target);
    if (Math.abs(wantIntScale - this._interactionScale) > 0.01) {
      this._interactionScale = wantIntScale;
      resized = true;
    }

    if (this.governor) {
      const govRes = this.governor.recordFrame(
        now,
        dt,
        this._renderMsEma || 0,
        this._lastSceneTriangles || 0,
        this.info?.calls || 0,
        this.info?.memory?.geometryBytesGpu || 0,
        Boolean(this.interacting),
        this.pixelRatio,
        this.minPixelRatio,
        this.maxPixelRatio
      );
      if (govRes.ratioStep !== 0) {
        const nextR = Math.max(this.minPixelRatio, Math.min(this.maxPixelRatio, this.pixelRatio + govRes.ratioStep));
        if (Math.abs(nextR - this.pixelRatio) > 1e-4) {
          this.pixelRatio = nextR;
          resized = true;
        }
      }
      if (govRes.needResize || govRes.levelChanged) {
        resized = true;
        if (govRes.levelChanged) {
          this._qemLodOptions = null;
          this._lodOptions = null;
        }
      }
    } else if (dt > 0 && dt < 250) {
      // Ignore the very first startup frames (shader compile / first upload) so they don't permanently crush resolution.
      const warmedUp = this._n >= 8;
      const heavySpike = warmedUp && (this._renderMsEma > 48 || load > target * 2.3);
      const sinceAdapt = now - (this._lastAdaptAt || 0);
      if (warmedUp && sinceAdapt >= (heavySpike ? 220 : 380)) {
        if (load > target * 1.32) {
          const step = heavySpike ? 0.16 : 0.1;
          if (this.pixelRatio > this.minPixelRatio + 1e-4) {
            if (this._dropFrom === null) this._dropFrom = this.pixelRatio;
            this.pixelRatio = Math.max(this.minPixelRatio, this.pixelRatio - step);
            this._lastAdaptAt = now;
            this._cool = 0;
            resized = true;
          } else {
            this._lastAdaptAt = now;
            this._cool = 0;
          }
        } else if (load < target * 0.92 && this.pixelRatio < this.maxPixelRatio - 1e-4) {
          // Smoothly recover resolution once sustained frame time has headroom again (never trapped at 0.35!)
          this._cool = (this._cool || 0) + 1;
          if (this._cool >= 2) {
            this.pixelRatio = Math.min(this.maxPixelRatio, this.pixelRatio + 0.08);
            this._ceil = Math.max(this._ceil || 0, this.pixelRatio);
            this._lastAdaptAt = now;
            this._cool = 0;
            resized = true;
          }
        }
      }
    }

    if (resized) {
      this._resize();
    }
  }

  render(scene, camera, opts = {}) {
    if (this.isContextLost()) return;
    const isMainFrame = !opts._reflectionPass;
    const renderStartAt = isMainFrame ? performance.now() : 0;
    const shadingMode = opts.shadingMode !== undefined ? opts.shadingMode : (this.shadingMode || null);
    this._shadingMode = shadingMode;
    const isWireframeShading = shadingMode === 'wireframe';
    const isSolidShading = shadingMode === 'solid';
    const isMaterialPreview = shadingMode === 'material';
    const isRenderedShading = shadingMode === 'rendered';
    const sOpt = this.shadingOptions && typeof this.shadingOptions === 'object' ? this.shadingOptions : null;
    const solidLightingIdx = sOpt
      ? (sOpt.solidLighting === 'flat' ? 2 : (sOpt.solidLighting === 'matcap' ? 1 : 0))
      : 0;
    const solidColorIdx = sOpt
      ? (sOpt.solidColor === 'texture' ? 3 : (sOpt.solidColor === 'random' ? 2 : (sOpt.solidColor === 'object' ? 1 : 0)))
      : 0;
    const matcapMap = { clay: 0, silver: 1, gold: 2, emerald: 3, ceramic: 4, redwax: 5, obsidian: 6, normal: 7 };
    const matcapIdx = sOpt ? (matcapMap[sOpt.matcapPreset] ?? 0) : 0;
    const useXray = Boolean(sOpt && (isWireframeShading || isSolidShading) && sOpt.xray);
    const useBackfaceCull = Boolean(sOpt && (isWireframeShading || isSolidShading) && sOpt.backfaceCulling);
    const useSolidShadow = Boolean(sOpt && isSolidShading && sOpt.shadow);
    const useCavity = Boolean(sOpt && isSolidShading && sOpt.cavity);
    const cavityRidge = sOpt ? Math.max(0, Math.min(2, Number(sOpt.cavityRidge ?? 0.75))) : 0.75;
    const cavityValley = sOpt ? Math.max(0, Math.min(2, Number(sOpt.cavityValley ?? 0.75))) : 0.75;
    const useOutline = Boolean(sOpt && (isWireframeShading || isSolidShading) && sOpt.outline);
    const useKeepMap = Boolean(sOpt && (isWireframeShading || isSolidShading) && sOpt.solidColor === 'texture');
    const mpUseSceneLights = isMaterialPreview ? Boolean(sOpt && sOpt.mpSceneLights) : false;
    const mpUseSceneWorld = isMaterialPreview ? Boolean(sOpt && sOpt.mpSceneWorld) : false;
    const rdUseSceneLights = isRenderedShading ? (sOpt ? sOpt.rdSceneLights !== false : true) : true;
    const rdUseSceneWorld = isRenderedShading ? (sOpt ? sOpt.rdSceneWorld !== false : true) : true;
    const activeUseSceneLights = isMaterialPreview ? mpUseSceneLights : (isRenderedShading ? rdUseSceneLights : false);
    const activeUseSceneWorld = isMaterialPreview ? mpUseSceneWorld : (isRenderedShading ? rdUseSceneWorld : true);
    const activeHdriPreset = isMaterialPreview
      ? String(sOpt?.mpHdriPreset || 'none')
      : String(sOpt?.rdHdriPreset || 'none');
    const hasPreviewHdri = activeHdriPreset !== 'none' && activeHdriPreset !== '';
    const activeHdriRotDeg = isMaterialPreview
      ? (Number(sOpt?.mpHdriRotation) || 0)
      : (isRenderedShading ? (Number(sOpt?.rdHdriRotation) || 0) : 0);
    const activeWorldOpacity = isMaterialPreview
      ? (sOpt ? Math.max(0, Math.min(1, Number(sOpt.mpWorldOpacity ?? 1))) : 1)
      : (isRenderedShading ? (sOpt ? Math.max(0, Math.min(1, Number(sOpt.rdWorldOpacity ?? 1))) : 1) : 1);
    const activeWorldBlur = isMaterialPreview
      ? (sOpt ? Math.max(0, Math.min(1, Number(sOpt.mpWorldBlur ?? 0.45))) : 0)
      : (isRenderedShading ? (sOpt ? Math.max(0, Math.min(1, Number(sOpt.rdWorldBlur ?? 0))) : 0) : 0);
    const activePassStr = isMaterialPreview
      ? String(sOpt?.mpRenderPass || 'combined')
      : (isRenderedShading ? String(sOpt?.rdRenderPass || 'combined') : 'combined');
    const passMap = { combined: 0, diffuse: 1, normal: 2, emission: 3, ao: 4, roughness: 5, metalness: 6, depth: 7 };
    const activePassIdx = passMap[activePassStr] ?? 0;
    const activeBgMode = (sOpt && (isWireframeShading || isSolidShading)) ? String(sOpt.background || 'world') : 'world';
    const allowRealLights = (isRenderedShading && rdUseSceneLights) || (isMaterialPreview && mpUseSceneLights) || (!isWireframeShading && !isSolidShading && !isMaterialPreview && !isRenderedShading && !this.neutralLighting);
    const allowShadows = !opts.disableShadows && (useSolidShadow || (allowRealLights && !isWireframeShading && (!isSolidShading || useSolidShadow)));
    this._activeShade = {
      hasOpts: Boolean(sOpt),
      solidLighting: solidLightingIdx,
      solidColor: solidColorIdx,
      matcapPreset: matcapIdx,
      xray: useXray,
      backfaceCulling: useBackfaceCull,
      solidShadow: useSolidShadow,
      cavity: useCavity,
      outline: useOutline,
      keepMap: useKeepMap,
      allowRealLights,
      allowShadows,
      skyOpacity: activeWorldOpacity,
      skyBlur: activeWorldBlur,
      skyRotationRad: activeHdriRotDeg * (Math.PI / 180),
      renderPassIdx: activePassIdx,
      bgMode: activeBgMode,
      viewportBgHex: sOpt?.viewportBgHex || '#2f343f',
    };
    this._outlineMeshes.length = 0;
    if (isMainFrame) {
      const nextInteracting = Boolean(opts.interacting);
      const interactionChanged = this._wasInteracting !== nextInteracting;
      this.interacting = nextInteracting;
      this._skipQemLod = Boolean(opts.skipQemLod);
      if (!opts.skipAdapt) {
        this._adapt(renderStartAt, interactionChanged);
      } else if (interactionChanged) {
        this._resize();
      }
      this._wasInteracting = nextInteracting;

      scene.updateMatrixWorld();
      if (!opts.preserveCameraMatrices) {
        if (!camera.parent) camera.updateMatrixWorld();
        camera.updateViewMatrix();
      }
      if (
        !this._renderingReflection &&
        opts.renderReflections !== false &&
        !isWireframeShading &&
        !isSolidShading &&
        (!this.governor || this.governor.allowReflections(this.interacting))
      ) {
        this._renderMirrorReflections(scene, camera, opts);
      }
    } else {
      scene.updateMatrixWorld();
      if (!opts.preserveCameraMatrices) {
        if (!camera.parent) camera.updateMatrixWorld();
        camera.updateViewMatrix();
      }
    }
    this._shadingMode = shadingMode;

    const info = this.info;
    info.calls = 0;
    info.triangles = 0;
    info.lines = 0;
    info.drawn = 0;
    info.culled = 0;
    info.occluded = 0;
    info.instances = 0;
    this._frameUploads = 0;
    if (isMainFrame) {
      this._hadPendingGeoStream = Boolean(this._pendingGeoStream);
      this._frameGeoUploads = 0;
      this._frameGeoUploadBytes = 0;
      this._pendingGeoStream = false;
    }
    this._frame++;
    // Always reset megaManager upload budgets once per frame (previously only reset inside shadow pass!)
    if (isMainFrame && this.megaMode && this.megaManager) {
      this.megaManager.beginFrame();
    }
    // Auto-enable mega protection & lower initial internal resolution for heavy scenes even outside ioActions.
    if (isMainFrame && !this.megaMode && this._lastSceneTriangles >= 350_000) {
      const autoStats = { totalTriangles: this._lastSceneTriangles, uniqueTriangles: this._lastSceneTriangles };
      this.enableMegaModelMode(autoStats);
      this.applySceneLoadBudget(autoStats, 0);
    }

    this._viewProj.multiplyMatrices(camera.projectionMatrix, camera.viewMatrix);
    this._frustum.setFromMatrix(this._viewProj);
    this._ve = camera.viewMatrix.elements;

    // Temporal super-resolution (idle 4-frame convergence + camera-reprojected motion upscaling)
    this._temporalActiveInFrame = false;
    this._motionTemporalInFrame = false;
    this._projJittered = false;
    const isCapturing = Boolean(this._lockedCaptureSize || (this.backend && this.backend._glCapture));
    const sizeSig = `${this._internalW}x${this._internalH}->${this._displayW}x${this._displayH}`;
    if (isMainFrame && !this._rt && !isCapturing) {
      this._curUnjitteredVP.copy(this._viewProj);
    }
    const govAllowsIdleTemporal = !this.governor || this.governor.allowIdleTemporal !== false || this.governor.allowTemporalUpscale !== false;
    const govAllowsMotionTemporal = !this.governor || this.governor.allowMotionTemporal !== false;
    const baseTemporalOk = Boolean(
      isMainFrame &&
      this._upscaling &&
      !this._rt &&
      !isCapturing &&
      !this._hadPendingGeoStream &&
      this.isWebGL2 &&
      !opts.skipTemporal &&
      shadingMode !== 'wireframe' &&
      !(this.compositorParams && this.compositorParams.enabled)
    );
    const canIdleTemporal = Boolean(baseTemporalOk && this.temporalUpscale && govAllowsIdleTemporal && !this.interacting);
    const canMotionTemporal = Boolean(
      baseTemporalOk &&
      this.motionTemporalUpscale &&
      govAllowsMotionTemporal &&
      this.interacting
    );
    if (canIdleTemporal || canMotionTemporal) {
      if (canMotionTemporal) {
        const sameContext =
          this._hasPrevVP &&
          this._lastReprojScene === scene &&
          this._lastReprojSizeSig === sizeSig;
        if (sameContext) {
          this._curInvVP.copyInverse(this._curUnjitteredVP);
          this._reprojMatrix.multiplyMatrices(this._prevUnjitteredVP, this._curInvVP);
          this._motionTemporalInFrame = true;
          this._temporalSampleIdx = (this._temporalSampleIdx + 1) % 8;
        } else {
          this._temporalSampleIdx = 0;
        }
        this._temporalActiveInFrame = true;
      } else {
        const camSig = this._computeTemporalCamSig(camera, shadingMode);
        if (camSig !== this._lastTemporalCamSig) {
          this._lastTemporalCamSig = camSig;
          this._temporalSampleIdx = 0;
        } else if (this._temporalSampleIdx < this._temporalMaxSamples - 1) {
          this._temporalSampleIdx++;
        }
        this._temporalActiveInFrame = true;
      }
      const jPts = getSsaaJitterSamples(canMotionTemporal ? 8 : this._temporalMaxSamples);
      const jp = jPts[this._temporalSampleIdx % jPts.length];
      const pm = camera.projectionMatrix.elements;
      if (pm && this._internalW > 0 && this._internalH > 0) {
        this._origProjBackup.set(pm);
        pm[8] += (jp[0] * 2) / this._internalW;
        pm[9] += (jp[1] * 2) / this._internalH;
        this._projJittered = true;
        this._viewProj.multiplyMatrices(camera.projectionMatrix, camera.viewMatrix);
        this._frustum.setFromMatrix(this._viewProj);
      }
      if (this.info) this.info.temporalSample = this._temporalSampleIdx;
    } else if (isMainFrame) {
      if (this._rt) {
        this._temporalSampleIdx = 0;
        this._lastTemporalCamSig = '';
        this._hasPrevVP = false;
      }
      if (this.info) this.info.temporalSample = 0;
    }
    if (isMainFrame && !this._rt && !isCapturing) {
      this._lastReprojScene = scene;
      this._lastReprojSizeSig = sizeSig;
    }

    const ce = camera.matrixWorld.elements;
    const g = this._globals;
    g.uView = camera.viewMatrix.elements;
    g.uProjection = camera.projectionMatrix.elements;
    g.uCameraPos[0] = ce[12];
    g.uCameraPos[1] = ce[13];
    g.uCameraPos[2] = ce[14];
    g.uTime = typeof opts.time === 'number' && Number.isFinite(opts.time)
      ? opts.time
      : (performance.now() - this._t0) / 1000;
    g.uAmbient[0] = g.uAmbient[1] = g.uAmbient[2] = 0;
    this._nDir = 0;

    this._cam = camera;
    this._poolN = 0;
    this._opaque.length = 0;
    this._transparent.length = 0;
    this._casters.length = 0;
    this._afterRender.length = 0;
    this._nPoint = 0;
    this._nSpot = 0;
    this._shadowLightIndex = -1;
    this._shadowLight = null;
    this._sceneHasOccluders = false;
    this._collect(scene);
    if (isMainFrame && !this._rt && !isCapturing && this.governor && !this.governor.heavyScene) {
      let estTris = 0;
      const opq = this._opaque;
      for (let i = 0; i < opq.length; i++) {
        const m = opq[i]?.mesh;
        const gObj = m?.geometry;
        if (!gObj) continue;
        const n = gObj.index ? gObj.index.count : (gObj.attributes?.position?.count || 0);
        const inst = m.isInstancedMesh ? Math.max(1, m.count | 0) : 1;
        estTris += ((n / 3) | 0) * inst;
        if (estTris >= 350_000) break;
      }
      if (estTris < 350_000) {
        const trp = this._transparent;
        for (let i = 0; i < trp.length; i++) {
          const m = trp[i]?.mesh;
          const gObj = m?.geometry;
          if (!gObj) continue;
          const n = gObj.index ? gObj.index.count : (gObj.attributes?.position?.count || 0);
          const inst = m.isInstancedMesh ? Math.max(1, m.count | 0) : 1;
          estTris += ((n / 3) | 0) * inst;
          if (estTris >= 350_000) break;
        }
      }
      const heavyTrig = (this.deviceTier === 'ultra-low' || this.deviceTier === 'low' || this.isMobile) ? 45_000 : 90_000;
      if (estTris >= heavyTrig) {
        if (estTris >= 350_000 && !this.megaMode) {
          this.enableMegaModelMode({ totalTriangles: estTris, uniqueTriangles: estTris });
        }
        this.applySceneLoadBudget({ totalTriangles: estTris, uniqueTriangles: estTris }, 0);
      }
    }
    g.uShadeParams0[0] = solidLightingIdx;
    g.uShadeParams0[1] = solidColorIdx;
    g.uShadeParams0[2] = matcapIdx;
    g.uShadeParams0[3] = useXray ? 0.46 : 1.0;
    g.uShadeParams1[0] = useCavity ? 1.0 : 0.0;
    g.uShadeParams1[1] = (isMaterialPreview || isRenderedShading) ? (activeHdriRotDeg * Math.PI / 180) : 0.0;
    g.uShadeParams1[2] = (isMaterialPreview || isRenderedShading) ? activePassIdx : 0.0;
    g.uShadeParams1[3] = ((isMaterialPreview && !mpUseSceneWorld) || (isRenderedShading && !rdUseSceneWorld)) ? Math.min(0.65, activeWorldBlur * 0.4) : 0.0;
    if (g.uShadeParams2) {
      g.uShadeParams2[0] = cavityRidge;
      g.uShadeParams2[1] = cavityValley;
      g.uShadeParams2[2] = 0;
      g.uShadeParams2[3] = 0;
    }
    if (isWireframeShading || (isSolidShading && !useSolidShadow)) {
      g.uAmbient[0] = g.uAmbient[1] = g.uAmbient[2] = 0;
      g.uDirCount = 0;
      g.uPointCount = 0;
      g.uSpotCount = 0;
      this._nDir = 0;
      this._nPoint = 0;
      this._nSpot = 0;
      this._shadowLightIndex = -1;
      this._shadowLight = null;
    } else if (isSolidShading && useSolidShadow) {
      g.uAmbient[0] = g.uAmbient[1] = g.uAmbient[2] = 0;
      g.uDirCount = this._nDir;
      g.uPointCount = 0;
      g.uSpotCount = 0;
      if (this._shadowLightIndex < 0) {
        g.uDirCount = 1;
        g.uDirDir[0] = -0.45; g.uDirDir[1] = -0.78; g.uDirDir[2] = -0.48;
        g.uDirColor[0] = 1; g.uDirColor[1] = 1; g.uDirColor[2] = 1;
      }
    } else if ((isMaterialPreview && !mpUseSceneLights) || (isRenderedShading && !rdUseSceneLights)) {
      g.uDirCount = 2;
      g.uDirDir[0] = -0.49; g.uDirDir[1] = -0.69; g.uDirDir[2] = -0.53;
      g.uDirColor[0] = 1.12; g.uDirColor[1] = 1.09; g.uDirColor[2] = 1.04;
      g.uDirDir[3] = 0.68; g.uDirDir[4] = 0.28; g.uDirDir[5] = -0.68;
      g.uDirColor[3] = 0.42; g.uDirColor[4] = 0.48; g.uDirColor[5] = 0.58;
      g.uAmbient[0] = 0.16; g.uAmbient[1] = 0.17; g.uAmbient[2] = 0.19;
      g.uPointCount = 0;
      g.uSpotCount = 0;
      this._nDir = 2;
      this._nPoint = 0;
      this._nSpot = 0;
      this._shadowLightIndex = -1;
      this._shadowLight = null;
    } else if (this.neutralLighting && ((!isMaterialPreview && !isRenderedShading) || activeUseSceneLights)) {
      g.uAmbient[0] = g.uAmbient[1] = g.uAmbient[2] = 1;
      g.uDirCount = 0;
      g.uPointCount = 0;
      g.uSpotCount = 0;
      this._nDir = 0;
      this._nPoint = 0;
      this._nSpot = 0;
      this._shadowLightIndex = -1;
      this._shadowLight = null;
    } else if (
      isMaterialPreview &&
      mpUseSceneLights &&
      (mpUseSceneWorld ? !scene.environment : !hasPreviewHdri) &&
      this._nDir === 0 &&
      this._nPoint === 0 &&
      this._nSpot === 0
    ) {
      g.uDirCount = 2;
      g.uDirDir[0] = -0.49; g.uDirDir[1] = -0.69; g.uDirDir[2] = -0.53;
      g.uDirColor[0] = 1.12; g.uDirColor[1] = 1.09; g.uDirColor[2] = 1.04;
      g.uDirDir[3] = 0.68; g.uDirDir[4] = 0.28; g.uDirDir[5] = -0.68;
      g.uDirColor[3] = 0.42; g.uDirColor[4] = 0.48; g.uDirColor[5] = 0.58;
      g.uAmbient[0] = 0.16; g.uAmbient[1] = 0.17; g.uAmbient[2] = 0.19;
      g.uPointCount = 0;
      g.uSpotCount = 0;
      this._nDir = 2;
      this._nPoint = 0;
      this._nSpot = 0;
      this._shadowLightIndex = -1;
      this._shadowLight = null;
    } else {
      g.uDirCount = this._nDir;
      g.uPointCount = this._nPoint;
      g.uSpotCount = this._nSpot;
    }

    const useCustomPreview = activeHdriPreset === 'custom' && Boolean(scene.environment);
    const safePreviewPreset = activeHdriPreset === 'custom' && !useCustomPreview ? 'studio' : activeHdriPreset;
    const previewEnvTex = sOpt && hasPreviewHdri && ((isMaterialPreview && !mpUseSceneWorld) || (isRenderedShading && !rdUseSceneWorld))
      ? (useCustomPreview ? scene.environment : this._getPreviewEnv(safePreviewPreset))
      : null;
    const transparentBg = Boolean(isMainFrame && !this._rt && scene.transparentBackground);
    this._transparentBg = transparentBg;
    const baseSkyOn = !transparentBg && scene.backgroundMode === 'sky';
    const skyOn = transparentBg
      ? false
      : (isWireframeShading || isSolidShading)
        ? (activeBgMode === 'world' && baseSkyOn)
        : (isMaterialPreview && sOpt)
          ? ((mpUseSceneWorld || !hasPreviewHdri) ? (baseSkyOn && activeWorldOpacity > 0.001) : activeWorldOpacity > 0.001)
          : (isRenderedShading && sOpt)
            ? ((rdUseSceneWorld || !hasPreviewHdri) ? (baseSkyOn && activeWorldOpacity > 0.001) : activeWorldOpacity > 0.001)
            : baseSkyOn;
    const skyEnv = skyOn
      ? (previewEnvTex || (activeUseSceneWorld ? scene.environment : null) || null)
      : null;
    const skyPreset = skyEnv?.userData?.ibl?.preset || (activeUseSceneWorld ? scene.environmentPreset : 'none') || 'none';
    this._skyOn = skyOn;
    this._skyEnv = skyEnv;
    this._skyPreset = skyPreset;

    const fog = !isWireframeShading && !isSolidShading && !isMaterialPreview ? scene.fog : null;
    this._fogOn = !!fog;
    if (fog) {
      if (skyOn) {
        const horiz = this._getSkyHorizonSrgb(skyEnv);
        g.uFogColor[0] = horiz[0];
        g.uFogColor[1] = horiz[1];
        g.uFogColor[2] = horiz[2];
      } else {
        g.uFogColor[0] = fog.color.r;
        g.uFogColor[1] = fog.color.g;
        g.uFogColor[2] = fog.color.b;
      }
      g.uFogNear = fog.near || 0;
      g.uFogFar = fog.far || 0;
      g.uFogDensity = fog.density || 0;
    }

    const useDetailMaps = isWireframeShading || isSolidShading
      ? false
      : (isMaterialPreview || isRenderedShading)
        ? (opts.detailMapsEnabled !== undefined ? Boolean(opts.detailMapsEnabled) : true)
        : (opts.detailMapsEnabled !== undefined ? Boolean(opts.detailMapsEnabled) : this.detailMapsEnabled !== false);
    this._detailMapsOn = useDetailMaps;

    this._shadowOn = false;
    info.shadowMapSize = 0;
    const govAllowShadows = !this.governor || this.governor.allowShadowUpdates !== false;
    const govSkipInteractShadows = Boolean(this.governor && this.governor.skipShadowsWhileInteracting && this.interacting && !this._rt);
    const runShadowPass = allowShadows && govAllowShadows && (
      (useSolidShadow && this._shadowLightIndex >= 0 && this._shadowLight)
      || (useDetailMaps && allowRealLights && !(isMaterialPreview && !mpUseSceneLights) && this._shadowLightIndex >= 0 && this._shadowLight)
    );
    if (runShadowPass) {
      let sm = null;
      const isPointShadow = this._shadowLight.type === 'point' || this._shadowLight.isPointLight;
      const prevShadow = this._lastShadowInfo;
      const canAutoReuse = Boolean(
        prevShadow &&
        prevShadow.scene === scene &&
        prevShadow.light === this._shadowLight &&
        Boolean(prevShadow.isPoint) === Boolean(isPointShadow) &&
        prevShadow.size === this.getShadowMapSize(this._shadowLight) &&
        typeof this.backend.reuseShadowMap === 'function'
      );
      const heavyUltraLow = this.deviceTier === 'ultra-low' && (this._renderMsEma > 36 || this._lastSceneTriangles > 100000);
      const baseGap = isPointShadow
        ? (heavyUltraLow ? 20 : (this.deviceTier === 'ultra-low' ? 10 : (this.isMobile ? 6 : 3)))
        : (heavyUltraLow ? 14 : (this.deviceTier === 'ultra-low' ? 6 : 4));
      const shadowGap = this.governor ? Math.max(baseGap, this.governor.shadowRefreshGap) : baseGap;
      const govFreezeDragShadow = Boolean(this.governor && this.governor.level >= 2 && this.interacting && !this._rt);
      const interactionThrottleShadow = Boolean(
        canAutoReuse &&
        this.interacting &&
        this.adaptive &&
        !this._rt &&
        (govFreezeDragShadow || govSkipInteractShadows || isPointShadow || this.deviceTier === 'ultra-low' || this._renderMsEma > 22 || (this.isMobile && this._lastSceneTriangles > 60000)) &&
        (govFreezeDragShadow || govSkipInteractShadows || (this._frame - prevShadow.frame) <= shadowGap)
      );
      const staticShadowSig = this.staticShadowCache && !opts._reflectionPass && !interactionThrottleShadow
        ? this._computeStaticShadowSig(scene, this._shadowLight, this._casters)
        : '';
      const staticCacheHit = Boolean(
        canAutoReuse &&
        staticShadowSig &&
        staticShadowSig === this._lastStaticShadowSig &&
        prevShadow.frame > 0
      );
      if (this.info) this.info.shadowReused = false;
      if (
        canAutoReuse &&
        ((opts.reuseShadowMap && prevShadow.frame > 0) || interactionThrottleShadow || staticCacheHit)
      ) {
        this._shadowRange.near = prevShadow.near;
        this._shadowRange.far = prevShadow.far;
        sm = this.backend.reuseShadowMap(
          this._shadowLight,
          isPointShadow ? prevShadow.lightVPs : prevShadow.lightVP
        );
        if (sm) {
          if (opts.reuseShadowMap || staticCacheHit) prevShadow.frame = this._frame;
          if (this.info) this.info.shadowReused = true;
        }
      } else if (govSkipInteractShadows) {
        sm = null;
      } else {
        const activeCasters = (this.megaMode && this.megaManager)
          ? this.megaManager.filterShadowCasters(this._casters, {
              interacting: Boolean(this.interacting),
              camera,
              viewportHeight: this._h || 600,
            })
          : this._casters;
        const lightVP = this._lightMatrix(this._shadowLight);
        sm = this.backend.renderShadowMap(this._shadowLight, activeCasters, lightVP);
        if (sm) {
          if (!this._lastShadowInfo) {
            this._lastShadowInfo = {
              scene,
              light: this._shadowLight,
              frame: this._frame,
              isPoint: false,
              size: 0,
              near: 0.15,
              far: 35,
              lightVP: new Mat4(),
              lightVPs: Array.from({ length: 6 }, () => new Mat4()),
            };
          }
          this._lastShadowInfo.scene = scene;
          this._lastShadowInfo.light = this._shadowLight;
          this._lastShadowInfo.frame = this._frame;
          this._lastShadowInfo.isPoint = Boolean(isPointShadow);
          this._lastShadowInfo.size = sm.size || this.getShadowMapSize(this._shadowLight);
          this._lastShadowInfo.near = this._shadowRange.near;
          this._lastShadowInfo.far = this._shadowRange.far;
          this._lastStaticShadowSig = staticShadowSig;
          if (Array.isArray(sm.matrix)) {
            for (let f = 0; f < 6; f++) this._lastShadowInfo.lightVPs[f].copy(sm.matrix[f]);
          } else {
            this._lastShadowInfo.lightVP.copy(sm.matrix);
          }
        } else {
          this._lastShadowInfo = null;
          this._lastStaticShadowSig = '';
        }
      }
      if (sm) {
        const shCfg = this._shadowLight.shadow || {};
        const isPersp = this._shadowLightIndex >= 4;
        const rawBias = shCfg.bias ?? 0.002;
        this._shadowOn = true;
        info.shadowMapSize = sm.size || 0;
        g.uShadowMap = sm.texture;
        if (Array.isArray(sm.matrix)) g.uShadowMatrix.identity();
        else g.uShadowMatrix.copy(sm.matrix);
        g.uShadowBias = isPersp ? rawBias * 0.22 : rawBias;
        g.uShadowRadius = shCfg.radius ?? 1.25;
        g.uShadowStrength = shCfg.strength ?? 1;
        g.uShadowNear = this._shadowRange.near;
        g.uShadowFar = this._shadowRange.far;
        g.uShadowLight = this._shadowLightIndex;
      }
    } else {
      if (!opts.disableShadows) this._lastShadowInfo = null;
      g.uShadowMap = null;
      g.uShadowLight = -1;
    }

    let envTex = null;
    let studioIntensity = null;
    if ((isMaterialPreview && !mpUseSceneWorld) || (isRenderedShading && !rdUseSceneWorld)) {
      envTex = previewEnvTex;
      studioIntensity = previewEnvTex ? (useCustomPreview ? (scene.environmentIntensity ?? 1.0) : 1.15) : 0;
    } else if (!isWireframeShading && !isSolidShading && (isMaterialPreview || isRenderedShading || !this.neutralLighting)) {
      envTex = scene.environment || null;
    }
    if (envTex) {
      g.uEnvMap = envTex;
      g.uEnvHasMap = 1;
      g.uEnvIntensity = studioIntensity !== null ? studioIntensity : (scene.environmentIntensity ?? 1.0);
      const ibl = envTex.userData && envTex.userData.ibl ? envTex.userData.ibl : null;
      g.uEnvMaxMip = ibl && typeof ibl.maxMip === 'number'
        ? ibl.maxMip
        : (Array.isArray(envTex.mipmaps) && envTex.mipmaps.length > 1 ? envTex.mipmaps.length - 1 : 6);
      g.uEnvGain = ibl && typeof ibl.gain === 'number' ? ibl.gain : 1.0;
      if (ibl && ibl.sh && ibl.sh.length >= 36) {
        this._envShVec4.set(ibl.sh.subarray(0, 36));
        for (let k = 0; k < 9; k++) {
          g.uEnvSH[k * 3 + 0] = ibl.sh[k * 4 + 0];
          g.uEnvSH[k * 3 + 1] = ibl.sh[k * 4 + 1];
          g.uEnvSH[k * 3 + 2] = ibl.sh[k * 4 + 2];
        }
      } else {
        this._envShVec4.fill(0);
        g.uEnvSH.fill(0);
        this._envShVec4[0] = this._envShVec4[1] = this._envShVec4[2] = 0.45;
        g.uEnvSH[0] = g.uEnvSH[1] = g.uEnvSH[2] = 0.45;
      }
    } else {
      g.uEnvMap = this._dummyBlackTex;
      g.uEnvHasMap = 0;
      g.uEnvIntensity = 0;
      g.uEnvMaxMip = 0;
      g.uEnvGain = 1;
      this._envShVec4.fill(0);
      g.uEnvSH.fill(0);
    }

    const bg = scene.background;
    const c = this.clearColor;
    let clearRGB = transparentBg ? [0, 0, 0] : (bg ? [bg.r, bg.g, bg.b] : [c[0], c[1], c[2]]);
    if (!transparentBg && (isWireframeShading || isSolidShading) && sOpt) {
      if (activeBgMode === 'theme') {
        clearRGB = [0.115, 0.132, 0.168];
      } else if (activeBgMode === 'viewport') {
        clearRGB = this._parseHexRgb(sOpt.viewportBgHex || '#2f343f');
      }
    }
    this._activeSkyBgRgb = clearRGB;
    this._lastCamNear = Number(camera?.near) > 0 ? Number(camera.near) : 0.1;
    this._lastCamFar = Number(camera?.far) > this._lastCamNear ? Number(camera.far) : 100;

    this.backend.beginMainPass(clearRGB, this._rt, opts.targetRect || null, transparentBg ? 0 : 1);
    if (this._skyOn && typeof this.backend.drawSky === 'function') {
      this.backend.drawSky();
    }
    // La sombra se calcula siempre con la malla completa; solo el pase principal usa la ligera.
    this.interacting = Boolean(opts.interacting);
    const useEarlyZSort =
      this.frontToBackOpaque !== undefined
        ? Boolean(this.frontToBackOpaque)
        : (this.isMobile || this.deviceTier === 'low' || this.deviceTier === 'ultra-low');
    this._opaque.sort(useEarlyZSort ? cmpOpaqueFrontToBack : cmpOpaque);
    this._transparent.sort(cmpTransparent);

    // Lightweight software occlusion culling (Hi-Z CPU buffer, zero GPU readback stalls).
    // Instant O(1) skip when the scene has zero explicitly tagged occluders.
    const occ = this._occlusionCuller;
    let useOcc = false;
    if (this.occlusionCulling && this._sceneHasOccluders && !this._rt && this._opaque.length >= 4 && occ) {
      occ.reset(this._viewProj.elements);
      const maxOcc = this.deviceTier === 'ultra-low' ? 6 : (this.isMobile ? 8 : 12);
      useOcc = occ.buildFromOpaqueQueue(this._opaque, maxOcc) > 0;
    }

    for (let i = 0; i < this._opaque.length; i++) {
      const item = this._opaque[i];
      if (useOcc) {
        const m = item.mesh;
        const bb = m.geometry?.boundingBox;
        if (
          bb &&
          !m.isFloor &&
          !m.isGizmo &&
          !m.isTransformGizmo &&
          !m.skeleton &&
          !(m.isHelper && m.isHelper()) &&
          !(m.userData && m.userData.noOcclusionCull) &&
          !(m.userData && (m.userData.isOccluder || m.userData.occluderBox) && item.depth < 40) &&
          occ.isBoxOccluded(bb, m.matrixWorld?.elements)
        ) {
          this.info.culled++;
          this.info.occluded++;
          continue;
        }
      }
      this.backend.drawItem(item);
    }
    for (let i = 0; i < this._transparent.length; i++) this.backend.drawItem(this._transparent[i]);
    this.backend.endMainPass();
    const skipHeavyInteractOutline = Boolean(this.interacting && this.governor?.heavyScene && this.governor.level >= 2);
    if (isMainFrame && !this._rt && useOutline && !skipHeavyInteractOutline && this._outlineMeshes.length && typeof this.backend.renderOutline === 'function') {
      const W = this.domElement.width || 1;
      const H = this.domElement.height || 1;
      const mw = Math.max(1, Math.round(W * 0.5));
      const mh = Math.max(1, Math.round(H * 0.5));
      const rMask = Math.max(1.2, Math.min(3.5, 1.8 * (this.pixelRatio || 1) * 0.5));
      try {
        this.backend.renderOutline({
          camera,
          secMeshes: this._outlineMeshes,
          actMeshes: [],
          secondaryColor: [0.05, 0.06, 0.09, 0.92],
          activeColor: [0.05, 0.06, 0.09, 0.92],
          W,
          H,
          mw,
          mh,
          scaleX: mw / W,
          scaleY: mh / H,
          radiusMask: rMask,
          intRadius: Math.max(1, Math.min(10, Math.ceil(rMask))),
          msx0: 0,
          msy0: 0,
          msx1: mw,
          msy1: mh,
          msw: mw,
          msh: mh,
          sx0: 0,
          sy0: 0,
          sw: W,
          sh: H,
        });
      } catch (_) { /* ignore outline error on exotic devices */ }
    }

    if (isMainFrame) {
      this._lastSceneTriangles = info.triangles;
      const renderMs = performance.now() - renderStartAt;
      this.info.renderMs = renderMs;
      if (renderMs > 0 && renderMs < 1000) {
        const clampedMs = (this._n >= 10 && this._renderMsEma > 0)
          ? Math.min(renderMs, this._renderMsEma * 2.8 + 14)
          : renderMs;
        this._renderMsEma = this._renderMsEma ? this._renderMsEma * 0.8 + clampedMs * 0.2 : clampedMs;
      }
    }

    if (!this._rt && !opts._reflectionPass && this._afterRender.length) {
      for (let i = 0; i < this._afterRender.length; i++) {
        this._afterRender[i].onAfterRender(this, scene, camera);
      }
    }

    if (this._projJittered && camera?.projectionMatrix?.elements) {
      camera.projectionMatrix.elements.set(this._origProjBackup);
      this._projJittered = false;
    }
    if (isMainFrame && !this._rt && !isCapturing) {
      this._prevUnjitteredVP.copy(this._curUnjitteredVP);
      this._hasPrevVP = true;
    }
    this._temporalActiveInFrame = false;
    this._motionTemporalInFrame = false;

    for (let i = 0; i < this._poolN; i++) {
      const it = this._pool[i];
      it.mesh = null;
      it.material = null;
      it.alphaPass = 'all';
    }
    this._opaque.length = 0;
    this._transparent.length = 0;
    this._casters.length = 0;
    this._afterRender.length = 0;
    this._cam = null;
  }

  _getSkyHorizonSrgb(envTex) {
    return getSkyHorizonSrgb(envTex);
  }

  _isShadingSubject(mesh) {
    if (!mesh) return false;
    if (mesh.isHelper && mesh.isHelper()) return false;
    return !mesh.isGizmo && !mesh.isTransformGizmo && !mesh.isGridHelper
      && !mesh.isSkeletonHelper && !mesh.isCameraHelper && !mesh.isParticleMesh
      && !mesh.isFloor;
  }

  _getPreviewEnv(preset = 'studio') {
    const key = String(preset || 'studio').toLowerCase();
    const w = this.deviceTier === 'ultra-low' ? 192 : (this.isMobile ? 256 : 512);
    const h = w >> 1;
    if (key === 'studio') {
      if (!this._studioEnv || this._studioEnv.width < w) {
        if (this._studioEnv && typeof this._studioEnv.dispose === 'function') this._studioEnv.dispose();
        this._studioEnv = createProceduralEnvironment('studio', w, h);
      }
      return this._studioEnv;
    }
    let tex = this._previewEnvs.get(key);
    if (!tex || tex.width < w) {
      if (tex && typeof tex.dispose === 'function') tex.dispose();
      tex = createProceduralEnvironment(key, w, h);
      this._previewEnvs.set(key, tex);
    }
    return tex;
  }

  _parseHexRgb(hex) {
    const h = String(hex || '#2f343f').trim().replace(/^#/, '');
    const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.padEnd(6, '0').slice(0, 6);
    const n = parseInt(full, 16);
    if (!Number.isFinite(n)) return [0.18, 0.2, 0.25];
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }

  _getValidInternalChunks(mesh) {
    const meta = mesh && mesh._internalChunks;
    if (!meta || !Array.isArray(meta.chunks) || meta.chunks.length < 2) return null;
    const geo = mesh.geometry;
    const mat = mesh.material;
    if (!geo || !mat || mat.visible === false || Array.isArray(mat)) return null;
    if (meta.sourceGeometry !== geo || meta.sourceVersion !== geo.version) return null;
    if (mesh.skeleton || mesh.isSkinnedMesh || mesh.isInstancedMesh || this._hasMorph(mesh)) return null;
    if (mat.transparent || mat.wireframe) return null;
    return meta.chunks;
  }

  _collect(obj) {
    if (!obj.visible) return;
    if (obj.onBeforeRender) obj.onBeforeRender(this, this._cam);
    if (obj.onAfterRender) this._afterRender.push(obj);
    const sh = this._activeShade;
    const allowRealLights = sh ? sh.allowRealLights : (this._shadingMode !== 'wireframe' && this._shadingMode !== 'solid' && this._shadingMode !== 'material' && !this.neutralLighting);
    const allowCasters = sh ? sh.allowShadows : (this._shadingMode !== 'wireframe' && this._shadingMode !== 'solid' && this._shadingMode !== 'material');
    if (obj.isMesh) {
      const internalChunks = this._getValidInternalChunks(obj);
      if (internalChunks) {
        const allowCast =
          allowCasters &&
          obj.castShadow &&
          !obj.userData?.domainHideFill &&
          (!obj.material || (obj.material.visible !== false && !obj.material.isWeightHeatmap && !(obj.material.transparent && !(obj.material.alphaTest > 0)))) &&
          (!obj.drawMode || obj.drawMode === 'triangles');
        const isSubject = this._isShadingSubject(obj) && !obj.material.isWeightHeatmap;
        const wireframeOverride = this._shadingMode === 'wireframe' && isSubject;
        const solidOverride = this._shadingMode === 'solid' && isSubject;
        if (sh && sh.outline && isSubject && (wireframeOverride || solidOverride)) {
          this._outlineMeshes.push(obj);
        }
        const mw = obj.matrixWorld;
        const mat = obj.material;
        const receiveShadow = obj.receiveShadow;
        const castShadow = obj.castShadow;
        const renderOrder = obj.renderOrder;
        const frustumCulled = obj.frustumCulled;
        const drawMode = obj.drawMode;
        for (let i = 0; i < internalChunks.length; i++) {
          const proxy = internalChunks[i];
          proxy.matrixWorld = mw;
          proxy.material = mat;
          proxy.receiveShadow = receiveShadow;
          proxy.castShadow = castShadow;
          proxy.renderOrder = renderOrder;
          proxy.frustumCulled = frustumCulled;
          proxy.drawMode = drawMode;
          this._addMesh(proxy, true);
          if (allowCast) {
            this._casters.push(proxy);
          }
        }
      } else {
        this._addMesh(obj);
        if (
          allowCasters &&
          obj.castShadow &&
          !obj.userData?.domainHideFill &&
          obj.geometry &&
          obj.geometry.attributes.position &&
          (!obj.material || (obj.material.visible !== false && !obj.material.isWeightHeatmap && !(obj.material.transparent && !(obj.material.alphaTest > 0)))) &&
          (!obj.drawMode || obj.drawMode === 'triangles')
        ) {
          this._casters.push(obj);
        }
      }
    } else if (
      obj.isLight &&
      (allowRealLights || (sh && sh.solidShadow))
    ) {
      this._addLight(obj);
    }
    const ch = obj.children;
    for (let i = 0; i < ch.length; i++) this._collect(ch[i]);
  }

  _addMesh(mesh, skipOutline = false) {
    if (mesh === this._reflectionExcludeMesh) return;
    if (mesh.userData?.domainHideFill) return;
    if (this._shadingMode === 'wireframe' && mesh.isFloor) return;
    const geo = mesh.geometry, mat = mesh.material;
    if (!geo || !mat || mat.visible === false || !geo.attributes.position) return;
    if (mesh.userData && (mesh.userData.isOccluder || mesh.userData.occluderBox)) {
      this._sceneHasOccluders = true;
    }
    const instanced = !!mesh.isInstancedMesh, e = mesh.matrixWorld.elements;
    let x = e[12], y = e[13], z = e[14];
    const bs = mesh.boundingSphere || (instanced ? null : geo.getBoundingSphere());
    if (this._isGpuSkin(mesh)) {
      const sk = mesh.skeleton;
      sk.updateOnce(this._frame);
      x = sk.center.x; y = sk.center.y; z = sk.center.z;
      if (
        mesh.frustumCulled &&
        mat.frustumCulled !== false &&
        !this._frustum.intersectsSphere(x, y, z, sk.radius + mesh.skinPad * sk.maxScale)
      ) {
        this.info.culled++;
        return;
      }
    } else if (bs) {
      const c = bs.center;
      x = e[0] * c.x + e[4] * c.y + e[8] * c.z + e[12];
      y = e[1] * c.x + e[5] * c.y + e[9] * c.z + e[13];
      z = e[2] * c.x + e[6] * c.y + e[10] * c.z + e[14];
      const morphPad = this._hasMorph(mesh) ? 1.5 : 1;
      if (mesh.frustumCulled && mat.frustumCulled !== false) {
        const useAabb = Boolean(mesh.userData && mesh.userData.useAabbCulling && geo.boundingBox);
        if (useAabb) {
          if (!isTransformedBoxInFrustum(this._frustum, geo.boundingBox, e, morphPad)) {
            this.info.culled++;
            return;
          }
        } else if (!this._frustum.intersectsSphere(x, y, z, bs.radius * mesh.matrixWorld.getMaxScale() * morphPad)) {
          this.info.culled++;
          return;
        }
      }
    }
    const v = this._ve;
    const depth = -(v[2] * x + v[6] * y + v[10] * z + v[14]);
    let screenPx = Infinity;
    const allowSmallCull =
      this.alwaysScreenCull !== undefined
        ? Boolean(this.interacting || this.alwaysScreenCull)
        : Boolean(this.interacting);
    const isCapturing = Boolean(this._lockedCaptureSize || (this.backend && this.backend._glCapture));
    if (
      !this._rt &&
      !isCapturing &&
      bs &&
      !instanced &&
      !mesh.isFloor &&
      !mesh.isGizmo &&
      !mesh.isTransformGizmo &&
      !(mesh.isHelper && mesh.isHelper()) &&
      !(mesh.userData && mesh.userData.noSmallCull)
    ) {
      const projY = this._cam?.projectionMatrix?.elements?.[5] || 0;
      const wr = bs.radius * mesh.matrixWorld.getMaxScale();
      if (projY > 0 && depth > wr * 1.2) {
        screenPx = (wr * projY * 0.5 * (this._h || 300)) / depth;
        if (allowSmallCull) {
          const baseThresh = this.interacting
            ? (this.deviceTier === 'ultra-low' ? 2.4 : (this.isMobile ? 1.4 : 0.75))
            : (this.deviceTier === 'ultra-low' ? 2.0 : (this.isMobile || this.deviceTier === 'low' ? 1.15 : 0.5));
          const govThresh = this.governor ? this.governor.getScreenCullThreshold(Boolean(this.interacting)) : 0;
          const pxThresh = Math.max(baseThresh, govThresh);
          if (screenPx < pxThresh) {
            this.info.culled++;
            return;
          }
        }
      }
    }
    const isSubject = this._isShadingSubject(mesh) && !mat.isWeightHeatmap;
    const sh = this._activeShade;
    const wireframeOverride = this._shadingMode === 'wireframe' && isSubject;
    const solidOverride = this._shadingMode === 'solid' && isSubject;
    if (!skipOutline && sh && sh.outline && isSubject && (wireframeOverride || solidOverride)) {
      this._outlineMeshes.push(mesh);
    }
    const drawMode = wireframeOverride ? 'wireframe' : (mesh.drawMode || (mat.wireframe ? 'wireframe' : 'triangles'));
    const pushItem = (alphaPass, queue) => {
      let it = this._pool[this._poolN];
      if (!it) {
        it = { mesh: null, material: null, depth: 0, order: 0, alphaPass: 'all', screenPx: Infinity };
        this._pool.push(it);
      }
      this._poolN++;
      it.mesh = mesh;
      it.material = mat;
      it.order = mesh.renderOrder;
      it.depth = depth;
      it.alphaPass = alphaPass;
      it.screenPx = screenPx;
      queue.push(it);
    };

    if (wireframeOverride) {
      pushItem('all', this._transparent);
    } else if (solidOverride) {
      pushItem('all', sh && sh.xray ? this._transparent : this._opaque);
    } else if (mat.softCutout && drawMode === 'triangles') {
      pushItem('core', this._opaque);
      pushItem('fringe', this._transparent);
    } else {
      pushItem('all', mat.transparent ? this._transparent : this._opaque);
    }
  }

  _addLight(l) {
    const g = this._globals, k = l.intensity, c = l.color, srgb = this._colorSpace === 'srgb';
    const r = srgb ? s2l(c.r) : c.r, gg = srgb ? s2l(c.g) : c.g, b = srgb ? s2l(c.b) : c.b;
    if (l.type === 'ambient') {
      g.uAmbient[0] += r * k;
      g.uAmbient[1] += gg * k;
      g.uAmbient[2] += b * k;
    } else if (l.type === 'directional' && this._nDir < MAX_DIR) {
      const e = l.matrixWorld.elements, t = l.target;
      const dx = t.x - e[12], dy = t.y - e[13], dz = t.z - e[14];
      const len = Math.hypot(dx, dy, dz) || 1;
      const o = this._nDir * 3;
      g.uDirDir[o] = dx / len;
      g.uDirDir[o + 1] = dy / len;
      g.uDirDir[o + 2] = dz / len;
      g.uDirColor[o] = r * k;
      g.uDirColor[o + 1] = gg * k;
      g.uDirColor[o + 2] = b * k;
      if (this.shadowsEnabled && l.castShadow && k > 0 && this._shadowLightIndex < 0) {
        this._shadowLightIndex = this._nDir;
        this._shadowLight = l;
      }
      this._nDir++;
    } else if (l.type === 'point' && this._nPoint < MAX_POINT) {
      const e = l.matrixWorld.elements, o = this._nPoint * 3;
      g.uPointPos[o] = e[12];
      g.uPointPos[o + 1] = e[13];
      g.uPointPos[o + 2] = e[14];
      g.uPointColor[o] = r * k;
      g.uPointColor[o + 1] = gg * k;
      g.uPointColor[o + 2] = b * k;
      g.uPointDist[this._nPoint] = l.distance || 0;
      g.uPointDecay[this._nPoint] = l.decay === undefined ? 2 : l.decay;
      if (this.shadowsEnabled && l.castShadow && k > 0 && this._shadowLightIndex < 0) {
        this._shadowLightIndex = 8 + this._nPoint;
        this._shadowLight = l;
      }
      this._nPoint++;
    } else if (l.type === 'spot' && this._nSpot < MAX_SPOT) {
      const e = l.matrixWorld.elements, o = this._nSpot * 3;
      let dx = -e[8], dy = -e[9], dz = -e[10];
      const dlen = Math.hypot(dx, dy, dz) || 1;
      dx /= dlen; dy /= dlen; dz /= dlen;
      const angle = Math.max(0.01, Math.min(Math.PI * 0.495, Number(l.angle ?? Math.PI / 6)));
      const pen = Math.max(0, Math.min(1, Number(l.penumbra ?? 0.3)));
      const cosOuter = Math.cos(angle);
      const cosInner = Math.cos(angle * (1 - pen));
      g.uSpotPos[o] = e[12];
      g.uSpotPos[o + 1] = e[13];
      g.uSpotPos[o + 2] = e[14];
      g.uSpotDir[o] = dx;
      g.uSpotDir[o + 1] = dy;
      g.uSpotDir[o + 2] = dz;
      g.uSpotColor[o] = r * k;
      g.uSpotColor[o + 1] = gg * k;
      g.uSpotColor[o + 2] = b * k;
      g.uSpotDist[this._nSpot] = l.distance || 0;
      g.uSpotDecay[this._nSpot] = l.decay === undefined ? 2 : l.decay;
      g.uSpotCosOuter[this._nSpot] = cosOuter;
      g.uSpotCosInner[this._nSpot] = Math.max(cosOuter + 1e-4, cosInner);
      if (this.shadowsEnabled && l.castShadow && k > 0 && this._shadowLightIndex < 0) {
        this._shadowLightIndex = 4 + this._nSpot;
        this._shadowLight = l;
      }
      this._nSpot++;
    }
  }

  getShadowMapSize(light) {
    return this.backend ? this.backend.getShadowMapSize(light) : 0;
  }

  _buildLightView(ex, ey, ez, tx, ty, tz, upVec) {
    buildLightView(ex, ey, ez, tx, ty, tz, upVec);
  }

  _pointShadowMatrices(light) {
    return computePointShadowMatrices(light, this._shadowRange, this._pointShadowVPs);
  }

  _lightMatrix(light) {
    return computeLightMatrix(light, this._shadowRange, this._pointShadowVPs);
  }

  _hasMorph(mesh) {
    const inf = mesh.morphTargetInfluences;
    const ma = mesh.geometry && mesh.geometry.morphAttributes;
    return !!(inf && inf.length > 0 && ma && ma.position && ma.position.length > 0);
  }

  _isGpuSkin(mesh) {
    if (!mesh.isSkinnedMesh || !mesh.gpuSkinning || mesh.isInstancedMesh) return false;
    const sk = mesh.skeleton, a = mesh.geometry && mesh.geometry.attributes;
    return !!(sk && sk.bones.length && a && a.skinIndex && a.skinWeight);
  }

  renderOutline(params) {
    if (!this.isContextLost() && this.backend && typeof this.backend.renderOutline === 'function') {
      this.backend.renderOutline(params);
    }
  }

  async runComputeSculptBrush(positionsArray, normalsArray, params) {
    if (!this.isWebGPU || !this.backend || typeof this.backend.runComputeSculptBrush !== 'function') {
      return null;
    }
    return this.backend.runComputeSculptBrush(positionsArray, normalsArray, params);
  }

  disposeObject(root) {
    disposeRenderObject(root);
  }

  dispose() {
    this._rt = null;
    this._cam = null;
    this._skyEnv = null;
    this._shadowLight = null;
    this._lastShadowInfo = null;
    this._globals.uShadowMap = null;
    this._globals.uEnvMap = null;
    this._globals.uView = null;
    this._globals.uProjection = null;
    if (this._mirrorTargets && this._mirrorTargets.size) {
      for (const entry of this._mirrorTargets.values()) {
        if (entry && entry.rt) entry.rt.dispose();
      }
      this._mirrorTargets.clear();
    }
    this._mirrorCam = null;
    if (this._dummyBlackTex) {
      this._dummyBlackTex.dispose();
      this._dummyBlackTex = null;
    }
    if (this._studioEnv) {
      this._studioEnv.dispose();
      this._studioEnv = null;
    }
    if (this._previewEnvs && this._previewEnvs.size) {
      for (const tex of this._previewEnvs.values()) {
        if (tex && typeof tex.dispose === 'function') tex.dispose();
      }
      this._previewEnvs.clear();
    }
    if (this.backend) {
      this.backend.dispose();
      this.backend = null;
    }
  }
}

export class WebGPURenderer {
  constructor() {
    throw new Error('Made3D: usa `await WebGPURenderer.create(opts)` o `await Renderer.create({ ...opts, backend: "webgpu" })`.');
  }
  static create(opts = {}) {
    return Renderer.create({ ...opts, backend: 'webgpu' });
  }
  static isSupported() {
    return Renderer.isWebGPUSupported();
  }
}


Object.assign(Renderer.prototype, mirrorMethods, captureMethods);
