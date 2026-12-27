/**
 * Made3D Adaptive Render Governor ("SmartFlow")
 *
 * Zero-allocation, closed-loop performance engine designed to keep heavy scenes
 * (50–100 MB+ models, high triangle counts) fluid on ANY device — from ultra-low
 * mobile phones to desktop GPUs — while automatically maximizing resolution and
 * visual sharpness whenever real frame headroom exists.
 *
 * Quality levels (lower = sharper/richer, higher = faster/lighter):
 *   0 = FULL       — Full resolution, CAS sharpening, temporal AA, shadows, reflections
 *   1 = BALANCED   — Slightly reduced ratio, CAS sharpening, cached/throttled shadows
 *   2 = FAST       — Direct-to-backbuffer (skips heavy offscreen CAS FBO), no TAA,
 *                    no mirror reflections while moving, stronger small-object cull
 *   3 = ULTRA      — Aggressive resolution scaling, skips shadow pass while moving,
 *                    skips sync geometry packing & heavy QEM array cloning
 *   4 = SURVIVAL   — Maximum smoothness mode for overloaded/ultra-low GPUs:
 *                    lowest safe resolution, shadows paused, tight culling,
 *                    strict progressive upload pacing
 */

const TIER_FULL = 0;
const TIER_BALANCED = 1;
const TIER_FAST = 2;
const TIER_ULTRA = 3;
const TIER_SURVIVAL = 4;

const TIER_NAMES = ['full', 'balanced', 'fast', 'ultra', 'survival'];

const SYNC_PACK_VERTEX_CAPS = {
  'ultra-low': 20_000,
  low: 48_000,
  medium: 96_000,
  high: 160_000,
};

const QEM_MAX_CLONE_BYTES = {
  'ultra-low': 16 * 1024 * 1024, // 16 MB total cloned buffers
  low: 32 * 1024 * 1024,         // 32 MB
  medium: 64 * 1024 * 1024,      // 64 MB
  high: 128 * 1024 * 1024,       // 128 MB
};

function clamp(v, lo, hi) {
  return v < lo ? lo : (v > hi ? hi : v);
}

export class AdaptiveGovernor {
  constructor(opts = {}) {
    this.deviceTier = opts.deviceTier || 'medium';
    this.isMobile = Boolean(opts.isMobile);
    this.targetFps = Number(opts.targetFps) > 0 ? Number(opts.targetFps) : (this.deviceTier === 'ultra-low' ? 30 : 60);
    this.targetMs = 1000 / this.targetFps;

    // Detected RAM hint (falls back conservatively on mobile)
    const navMem = (typeof navigator !== 'undefined' && Number(navigator.deviceMemory)) || 0;
    this.deviceMemoryGB = Number(opts.deviceMemoryGB) > 0
      ? Number(opts.deviceMemoryGB)
      : (navMem > 0 ? navMem : (this.deviceTier === 'ultra-low' ? 2 : (this.isMobile ? 4 : 8)));

    // Current quality level (0..4)
    this.level = this._initialLevel();

    // Smoothed real telemetry (zero allocations)
    this.emaFrameMs = 0;
    this.emaRenderMs = 0;
    this.frameCount = 0;
    this.lastTriangles = 0;
    this.lastCalls = 0;
    this.lastGpuBytes = 0;
    this.heavyScene = false;
    this.sceneBytesHint = 0;

    // Hysteresis timers / counters (fast drop, smooth slow recovery)
    this._lastChangeAt = 0;
    this._pressureFrames = 0;
    this._headroomFrames = 0;
    this._severeSpikeCount = 0;
    this._maxRecoverLevel = TIER_FULL;
    this._backoffLevel = 0;
    this._lastDropAt = 0;
    this._oscillationStableFrames = 0;

    // Derived live policy flags (read directly by Renderer / GL2Backend / GL2Resources)
    this.allowCasPostPass = true;
    this.allowFastUpscale = true;
    this.allowTemporalUpscale = true;
    this.allowMotionTemporal = true;
    this.allowIdleTemporal = true;
    this.allowShadowUpdates = true;
    this.skipShadowsWhileInteracting = false;
    this.shadowRefreshGap = 4;
    this.displayRatioCap = 2.0;
    this.screenCullPxIdle = 0.8;
    this.screenCullPxInteract = 1.6;
    this.distanceLodBias = 1.0;
    this.uploadCapPerFrame = 8;
    this.uploadByteBudget = 8 * 1024 * 1024;
    this.allowSyncGeometryPack = true;
    this.allowQemWorker = true;
    this.allowClusterLod = false;
    this.allowReflectionsIdle = true;
    this.allowReflectionsInteract = false;

    this._applyLevel();
  }

  _initialLevel() {
    if (this.deviceTier === 'ultra-low') return TIER_FAST;
    if (this.deviceTier === 'low' || (this.isMobile && this.deviceMemoryGB <= 3)) return TIER_BALANCED;
    return TIER_FULL;
  }

  configure(opts = {}) {
    if (opts.deviceTier) this.deviceTier = opts.deviceTier;
    if (opts.isMobile !== undefined) this.isMobile = Boolean(opts.isMobile);
    if (Number(opts.targetFps) > 0) {
      this.targetFps = Number(opts.targetFps);
      this.targetMs = 1000 / this.targetFps;
    }
    if (Number(opts.deviceMemoryGB) > 0) {
      this.deviceMemoryGB = Number(opts.deviceMemoryGB);
    }
    this._applyLevel();
  }

  reset() {
    this.emaFrameMs = 0;
    this.emaRenderMs = 0;
    this.frameCount = 0;
    this._lastChangeAt = 0;
    this._pressureFrames = 0;
    this._headroomFrames = 0;
    this._severeSpikeCount = 0;
    this.level = this._initialLevel();
    this._maxRecoverLevel = TIER_FULL;
    this._backoffLevel = 0;
    this._lastDropAt = 0;
    this._oscillationStableFrames = 0;
    this._applyLevel();
  }

  /**
   * Called right after importing/loading a scene or file so the governor starts
   * at a safe level BEFORE the very first heavy frame stalls the device.
   */
  notifySceneLoad(stats = null, fileBytes = 0) {
    const bytes = Math.max(Number(fileBytes) || 0, Number(stats?.estimatedBytes) || 0);
    const tris = Number(stats?.totalTriangles) || 0;
    const uniqueTris = Number(stats?.uniqueTriangles) || tris;
    this.sceneBytesHint = bytes;

    const mobileOrLow = this.deviceTier === 'ultra-low' || this.deviceTier === 'low' || this.isMobile;
    const isHuge = bytes >= 40 * 1024 * 1024 || uniqueTris >= 400_000 || tris >= 650_000;
    const isHeavy = mobileOrLow
      ? (bytes >= 6 * 1024 * 1024 || uniqueTris >= 45_000 || tris >= 75_000)
      : (bytes >= 12 * 1024 * 1024 || uniqueTris >= 90_000 || tris >= 140_000);
    this.heavyScene = isHeavy || isHuge;

    if (this.deviceTier === 'ultra-low') {
      this.level = isHuge ? TIER_SURVIVAL : (isHeavy ? TIER_ULTRA : TIER_FAST);
      this._maxRecoverLevel = isHuge ? TIER_FAST : TIER_BALANCED;
    } else if (this.deviceTier === 'low' || this.isMobile) {
      this.level = isHuge ? TIER_ULTRA : (isHeavy ? TIER_FAST : Math.max(this.level, TIER_BALANCED));
      this._maxRecoverLevel = isHuge ? TIER_BALANCED : TIER_FULL;
    } else {
      this.level = isHuge ? TIER_FAST : (isHeavy ? TIER_BALANCED : this.level);
      this._maxRecoverLevel = TIER_FULL;
    }
    this._pressureFrames = 0;
    this._headroomFrames = 0;
    this._applyLevel();
    return this.getSnapshot();
  }

  /**
   * Feeds a frame measurement into the closed-loop controller.
   * Returns { changed, level, recommendedPixelRatioStep } with zero heap churn
   * beyond returning a single tiny reusable status object.
   */
  recordFrame(nowMs, dtMs, renderMs, triangles, calls, gpuBytes, interacting, curRatio, minRatio, maxRatio) {
    const result = this._lastResult || (this._lastResult = {
      levelChanged: false,
      level: this.level,
      ratioStep: 0,
      needResize: false,
    });
    result.levelChanged = false;
    result.level = this.level;
    result.ratioStep = 0;
    result.needResize = false;

    if (dtMs > 0 && dtMs < 300) {
      // Damp isolated single-frame GC/OS spikes after warmup so one hiccup doesn't trigger a cascade.
      const clampedDt = (this.frameCount >= 10 && this.emaFrameMs > 0)
        ? Math.min(dtMs, this.emaFrameMs * 2.8 + 18)
        : dtMs;
      this.emaFrameMs = this.emaFrameMs ? this.emaFrameMs * 0.82 + clampedDt * 0.18 : clampedDt;
      this.frameCount++;
    }
    if (renderMs > 0 && renderMs < 600) {
      const clampedRender = (this.frameCount >= 10 && this.emaRenderMs > 0)
        ? Math.min(renderMs, this.emaRenderMs * 2.8 + 14)
        : renderMs;
      this.emaRenderMs = this.emaRenderMs ? this.emaRenderMs * 0.8 + clampedRender * 0.2 : clampedRender;
    }
    this.lastTriangles = triangles || 0;
    this.lastCalls = calls || 0;
    this.lastGpuBytes = gpuBytes || 0;

    // Detect heavy scene automatically even if not loaded via ioActions
    const vramMB = this.lastGpuBytes / (1024 * 1024);
    if (!this.heavyScene && (this.lastTriangles >= 250_000 || vramMB >= 40)) {
      this.heavyScene = true;
    }

    // Ignore very first shader-compile/upload warmup frames so we don't tank quality on boot
    if (this.frameCount < 6) return result;

    const target = this.targetMs;
    // Use renderMs weighted slightly higher because it excludes browser vsync idle wait
    const renderLoad = this.emaRenderMs > 0 ? this.emaRenderMs * 1.45 : 0;
    const load = Math.max(this.emaFrameMs || 0, renderLoad);
    if (load <= 0) return result;

    const severe = load > target * 2.15 || this.emaRenderMs > 52;
    const overBudget = load > target * 1.28;
    const hasHeadroom = load < target * 0.86 && (!this.emaRenderMs || this.emaRenderMs < target * 0.65);

    const sinceChange = nowMs - (this._lastChangeAt || 0);
    const minDropCooldown = severe ? 180 : 340;
    // Exponential backoff stops resolution/tier ping-pong (which repeatedly reallocates WebGL backbuffers).
    const backoffMult = Math.min(8, 1 << Math.min(3, this._backoffLevel || 0));
    const minRecoverCooldown = (interacting ? 1600 : 900) * backoffMult;

    if (overBudget) {
      this._headroomFrames = 0;
      this._oscillationStableFrames = 0;
      this._pressureFrames++;
      if (severe) this._severeSpikeCount++;
      else this._severeSpikeCount = 0;

      if (sinceChange >= minDropCooldown) {
        // If we recently recovered and immediately choked again, increase backoff to lock into the smooth sweet spot.
        if (this._lastRecoverAt && nowMs - this._lastRecoverAt < 6000) {
          this._backoffLevel = Math.min(3, (this._backoffLevel || 0) + 1);
        }
        const atLowRatio = curRatio <= minRatio + 0.02;
        if (curRatio > minRatio + 1e-4) {
          result.ratioStep = severe ? -0.18 : -0.1;
          result.needResize = true;
        }
        const shouldEscalate =
          (severe && this._severeSpikeCount >= 2) ||
          (this._pressureFrames >= 4 && (atLowRatio || this.level < TIER_FAST));
        if (shouldEscalate && this.level < TIER_SURVIVAL) {
          this.level = severe && this.level < TIER_FAST ? TIER_FAST : Math.min(TIER_SURVIVAL, this.level + 1);
          this._applyLevel();
          this._pressureFrames = 0;
          this._severeSpikeCount = 0;
          result.levelChanged = true;
          result.level = this.level;
          result.needResize = true;
        }
        this._lastDropAt = nowMs;
        this._lastChangeAt = nowMs;
      }
    } else if (hasHeadroom) {
      this._pressureFrames = 0;
      this._severeSpikeCount = 0;
      this._headroomFrames++;
      this._oscillationStableFrames++;
      if (this._oscillationStableFrames >= 120 && this._backoffLevel > 0) {
        this._backoffLevel--;
        this._oscillationStableFrames = 0;
      }

      if (sinceChange >= minRecoverCooldown && this._headroomFrames >= (interacting ? 12 : 5)) {
        // Recovery priority: restore readable internal resolution first (up to ~60% of max),
        // then interleave lifting governor tier (restoring shadows/sharpness) with full resolution recovery.
        const ratioHealthy = curRatio >= Math.min(maxRatio, Math.max(minRatio, maxRatio * 0.6));
        if (curRatio < maxRatio - 1e-4 && (!ratioHealthy || this.level <= this._maxRecoverLevel)) {
          result.ratioStep = interacting ? 0.05 : (ratioHealthy ? 0.08 : 0.12);
          result.needResize = true;
          this._headroomFrames = 0;
          this._lastRecoverAt = nowMs;
          this._lastChangeAt = nowMs;
        } else if (this.level > this._maxRecoverLevel) {
          this.level = Math.max(this._maxRecoverLevel, this.level - 1);
          this._applyLevel();
          result.levelChanged = true;
          result.level = this.level;
          result.needResize = true;
          this._headroomFrames = 0;
          this._lastRecoverAt = nowMs;
          this._lastChangeAt = nowMs;
        } else if (curRatio < maxRatio - 1e-4) {
          result.ratioStep = 0.06;
          result.needResize = true;
          this._headroomFrames = 0;
          this._lastRecoverAt = nowMs;
          this._lastChangeAt = nowMs;
        }
      }
    } else {
      // In deadband: gently decay counters to prevent oscillation
      this._pressureFrames = Math.max(0, this._pressureFrames - 1);
      this._headroomFrames = Math.max(0, this._headroomFrames - 1);
      this._oscillationStableFrames++;
      this._severeSpikeCount = 0;
    }

    return result;
  }

  _applyLevel() {
    const lv = this.level;
    const ultraLow = this.deviceTier === 'ultra-low';
    const mobile = this.isMobile || this.deviceTier === 'low' || ultraLow;

    // 1. Offscreen CAS + 13-tap Edge-AA pass:
    //    Full quality CAS stays on L0/L1. On L2+ (or ultra-low), switch to the ultra-light
    //    5-tap Snapdragon GSR-style spatial upscaler so moving frames stay sharp with ~zero ALU cost!
    this.allowCasPostPass = lv <= TIER_BALANCED;
    this.allowFastUpscale = true;
    this.allowTemporalUpscale = lv <= TIER_BALANCED && !ultraLow;
    this.allowMotionTemporal = lv <= TIER_BALANCED && !ultraLow;
    this.allowIdleTemporal = lv <= TIER_ULTRA;

    // 2. Display DPR cap: keep the OUTPUT canvas crisp so the ultra-light 5-tap Turbo GSR upscaler
    //    can actually reconstruct sharp edges from a small, fast internal 3D render.
    if (ultraLow) {
      this.displayRatioCap = lv <= TIER_BALANCED ? 1.75 : (lv === TIER_FAST ? 1.65 : (lv === TIER_ULTRA ? 1.5 : 1.25));
    } else if (mobile) {
      this.displayRatioCap = lv <= TIER_BALANCED ? 2.0 : (lv === TIER_FAST ? 1.85 : (lv === TIER_ULTRA ? 1.65 : 1.35));
    } else {
      this.displayRatioCap = lv <= TIER_FAST ? 2.0 : (lv === TIER_ULTRA ? 1.75 : 1.5);
    }

    // 3. Shadows: preserve when possible, throttle while moving, pause in survival.
    if (lv === TIER_FULL) {
      this.allowShadowUpdates = true;
      this.skipShadowsWhileInteracting = false;
      this.shadowRefreshGap = mobile ? 4 : 2;
    } else if (lv === TIER_BALANCED) {
      this.allowShadowUpdates = true;
      this.skipShadowsWhileInteracting = false;
      this.shadowRefreshGap = mobile ? 8 : 4;
    } else if (lv === TIER_FAST) {
      this.allowShadowUpdates = true;
      this.skipShadowsWhileInteracting = mobile;
      this.shadowRefreshGap = mobile ? 14 : 6;
    } else if (lv === TIER_ULTRA) {
      this.allowShadowUpdates = true;
      this.skipShadowsWhileInteracting = true;
      this.shadowRefreshGap = 24;
    } else {
      this.allowShadowUpdates = false;
      this.skipShadowsWhileInteracting = true;
      this.shadowRefreshGap = 60;
    }

    // 4. Mirror reflections: skip when moving or under overload.
    this.allowReflectionsIdle = lv <= TIER_FAST;
    this.allowReflectionsInteract = lv === TIER_FULL && !mobile;

    // 5. Small-object screen-size culling thresholds (px).
    this.screenCullPxIdle = lv === TIER_FULL ? 0.5
      : (lv === TIER_BALANCED ? 1.2
      : (lv === TIER_FAST ? 2.5
      : (lv === TIER_ULTRA ? 4.5 : 8.0)));
    this.screenCullPxInteract = lv === TIER_FULL ? 0.9
      : (lv === TIER_BALANCED ? 2.0
      : (lv === TIER_FAST ? 4.0
      : (lv === TIER_ULTRA ? 7.5 : 14.0)));

    // 6. LOD bias (higher = switch to lighter geometry sooner).
    this.distanceLodBias = lv === TIER_FULL ? 1.0
      : (lv === TIER_BALANCED ? 1.25
      : (lv === TIER_FAST ? 1.6
      : (lv === TIER_ULTRA ? 2.1 : 2.8)));

    // 7. Progressive GPU upload pacing so 100 MB models never freeze the browser in 1 frame.
    if (ultraLow || lv >= TIER_ULTRA) {
      this.uploadCapPerFrame = lv === TIER_SURVIVAL ? 1 : 2;
      this.uploadByteBudget = lv === TIER_SURVIVAL ? 2 * 1024 * 1024 : 3 * 1024 * 1024;
    } else if (mobile || lv === TIER_FAST) {
      this.uploadCapPerFrame = 3;
      this.uploadByteBudget = 6 * 1024 * 1024;
    } else {
      this.uploadCapPerFrame = 8;
      this.uploadByteBudget = 16 * 1024 * 1024;
    }

    // 8. Synchronous CPU geometry packing & QEM worker cloning guards.
    //    Prevent multi-second main-thread freezes & peak 2x RAM spikes on huge models.
    this.allowSyncGeometryPack = lv <= TIER_BALANCED;
    this.allowQemWorker = lv <= TIER_FAST && !(ultraLow && this.heavyScene);
    this.allowClusterLod = !ultraLow && lv <= TIER_FAST;
  }

  allowReflections(interacting = false) {
    return interacting ? this.allowReflectionsInteract : this.allowReflectionsIdle;
  }

  getScreenCullThreshold(interacting = false) {
    return interacting ? this.screenCullPxInteract : this.screenCullPxIdle;
  }

  /**
   * Returns true if a geometry is safe to compress synchronously on the main thread
   * during WebGL upload without freezing the frame or doubling peak RAM on low-RAM phones.
   */
  canSyncPackGeometry(vertexCount) {
    if (!this.allowSyncGeometryPack) return false;
    const cap = SYNC_PACK_VERTEX_CAPS[this.deviceTier] ?? SYNC_PACK_VERTEX_CAPS.medium;
    const memScale = this.deviceMemoryGB <= 2 ? 0.5 : (this.deviceMemoryGB <= 4 ? 0.75 : 1.0);
    return vertexCount <= Math.floor(cap * memScale);
  }

  /**
   * Returns true if cloning vertex/index buffers on the main thread for QEM worker
   * simplification is safe within RAM and frame-time budgets.
   */
  canCloneForQem(estimatedCloneBytes) {
    if (!this.allowQemWorker) return false;
    const cap = QEM_MAX_CLONE_BYTES[this.deviceTier] ?? QEM_MAX_CLONE_BYTES.medium;
    return estimatedCloneBytes <= cap;
  }

  /**
   * Returns recommended interaction resolution multiplier based on current governor tier.
   */
  getInteractionScale(baseTriangles = 0) {
    const lv = this.level;
    const tris = Math.max(baseTriangles || 0, this.lastTriangles || 0);
    if (lv >= TIER_SURVIVAL) return clamp(tris > 120_000 ? 0.30 : 0.38, 0.25, 0.45);
    if (lv === TIER_ULTRA) return clamp(tris > 150_000 ? 0.36 : 0.48, 0.30, 0.55);
    if (lv === TIER_FAST) return clamp(tris > 200_000 ? 0.46 : 0.60, 0.38, 0.68);
    if (lv === TIER_BALANCED) return tris > 300_000 ? 0.62 : 0.80;
    return tris > 400_000 ? 0.75 : 1.0;
  }

  /**
   * Returns a safe starting internal pixelRatio when opening a scene so heavy models
   * do NOT stall frame 1 at full high resolution before adaptive warmup completes.
   */
  getInitialScenePixelRatio(maxRatio = 1, minRatio = 0.35) {
    const maxR = Math.max(0.25, Number(maxRatio) || 1);
    const minR = Math.min(maxR, Math.max(0.25, Number(minRatio) || 0.35));
    if (!this.heavyScene) {
      if (this.deviceTier === 'ultra-low') return clamp(Math.min(maxR * 0.62, 0.78), minR, maxR);
      return maxR;
    }
    const lv = this.level;
    if (lv >= TIER_SURVIVAL) return clamp(Math.min(maxR * 0.40, 0.50), minR, maxR);
    if (lv === TIER_ULTRA) return clamp(Math.min(maxR * 0.48, 0.62), minR, maxR);
    if (lv === TIER_FAST) return clamp(Math.min(maxR * 0.58, 0.78), minR, maxR);
    if (lv === TIER_BALANCED) return clamp(Math.min(maxR * 0.72, 1.05), minR, maxR);
    return clamp(Math.min(maxR * 0.80, 1.15), minR, maxR);
  }

  getSnapshot() {
    return {
      level: this.level,
      tierName: TIER_NAMES[this.level] || 'balanced',
      deviceTier: this.deviceTier,
      targetFps: this.targetFps,
      emaFrameMs: this.emaFrameMs,
      emaRenderMs: this.emaRenderMs,
      heavyScene: this.heavyScene,
      allowCasPostPass: this.allowCasPostPass,
      allowFastUpscale: this.allowFastUpscale,
      allowTemporalUpscale: this.allowTemporalUpscale,
      allowMotionTemporal: this.allowMotionTemporal,
      allowIdleTemporal: this.allowIdleTemporal,
      allowShadowUpdates: this.allowShadowUpdates,
      skipShadowsWhileInteracting: this.skipShadowsWhileInteracting,
      displayRatioCap: this.displayRatioCap,
      uploadCapPerFrame: this.uploadCapPerFrame,
      uploadByteBudget: this.uploadByteBudget,
      allowSyncGeometryPack: this.allowSyncGeometryPack,
      allowQemWorker: this.allowQemWorker,
    };
  }
}

export {
  TIER_FULL,
  TIER_BALANCED,
  TIER_FAST,
  TIER_ULTRA,
  TIER_SURVIVAL,
  SYNC_PACK_VERTEX_CAPS,
  QEM_MAX_CLONE_BYTES,
};
