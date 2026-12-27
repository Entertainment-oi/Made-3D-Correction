import { getLodIndex } from '../interactionLod.js';
import { Program, setUniform } from './GL2Program.js';
import { LOC, GL2Resources } from './GL2Resources.js';
import { GL2Outline } from './GL2Outline.js';
import { GL2CompositorPass } from './CompositorPass.js';
import { buildSource } from '../../shaders/GLSL/prelude.js';
import { SHADOW_VERT, SHADOW_FRAG, SKY_VERT, SKY_FRAG } from '../../shaders/GLSL/builtin.js';
import { resolveEffectiveSide } from '../rendererHelpers.js';
import { Frustum } from '../Frustum.js';
import { isTransformedBoxInFrustum } from '../spatialChunks.js';

const PROG_SLOT_COUNT = 8192;

function estimateGeometryBytes(geo) {
  if (!geo) return 0;
  let bytes = 0;
  const attrs = geo.attributes;
  if (attrs) {
    for (const k in attrs) {
      const a = attrs[k];
      if (a && a.array && a.array.byteLength) bytes += a.array.byteLength;
    }
  }
  if (geo.index && geo.index.array && geo.index.array.byteLength) {
    bytes += geo.index.array.byteLength;
  }
  return bytes;
}

const s2l = (v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
const l2s = (v) => {
  const c = Math.max(0, Math.min(1, v));
  return c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(Math.max(c, 1e-5), 1 / 2.4) - 0.055;
};

const SRGB8_TO_LIN = new Float32Array(256);
for (let i = 0; i < 256; i++) SRGB8_TO_LIN[i] = s2l(i / 255);

const LIN_TO_SRGB8 = new Uint8Array(4096);
for (let i = 0; i < 4096; i++) LIN_TO_SRGB8[i] = Math.max(0, Math.min(255, Math.round(l2s(i / 4095) * 255)));

const SSAA_QUAD_VERT = `#version 300 es
precision highp float;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}
`;

const SSAA_ACCUM_FRAG = `#version 300 es
precision highp float;
uniform sampler2D uTex;
uniform float uWeight;
uniform float uIsSrgb;
out vec4 fragColor;
vec3 srgbToLin(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(c / 12.92, pow(max((c + 0.055) / 1.055, vec3(0.0)), vec3(2.4)), step(0.04045, c));
}
void main() {
  vec4 c = texelFetch(uTex, ivec2(gl_FragCoord.xy), 0);
  vec3 rgb = uIsSrgb > 0.5 ? srgbToLin(c.rgb) : clamp(c.rgb, 0.0, 1.0);
  fragColor = vec4(rgb * uWeight, c.a * uWeight);
}
`;

const SSAA_RESOLVE_FRAG = `#version 300 es
precision highp float;
uniform sampler2D uAccum;
uniform float uIsSrgb;
out vec4 fragColor;
vec3 linToSrgb(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
void main() {
  vec4 c = texelFetch(uAccum, ivec2(gl_FragCoord.xy), 0);
  vec3 rgb = uIsSrgb > 0.5 ? linToSrgb(c.rgb) : clamp(c.rgb, 0.0, 1.0);
  if (uIsSrgb > 0.5) {
    float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy + vec2(17.0, 31.0), vec2(0.06711056, 0.00583715))));
    vec3 dither = ((ign - 0.5) / 255.0) * step(vec3(1e-4), rgb);
    rgb = clamp(rgb + dither, 0.0, 1.0);
  }
  fragColor = vec4(rgb, clamp(c.a, 0.0, 1.0));
}
`;

export class GL2Backend {
  constructor(renderer, opts = {}) {
    this.type = 'webgl2';
    this.renderer = renderer;
    const aa = opts.antialias ?? (renderer._quality === 'high' || (renderer._quality === 'auto' && !renderer.isMobile && renderer.deviceTier !== 'ultra-low'));
    this._alpha = Boolean(opts.alpha);
    const gl = renderer.domElement.getContext('webgl2', {
      antialias: aa,
      alpha: this._alpha,
      powerPreference: 'high-performance',
      stencil: false,
    });
    if (!gl) throw new Error('Made3D: este navegador no soporta WebGL2');
    this.gl = gl;
    this.res = new GL2Resources(this);
    this.outline = new GL2Outline();
    this.compositor = new GL2CompositorPass();
    this._compActiveInPass = false;
    this.supportsNativeSsaa = true;
    this._antialias = aa;
    this._programs = new Map();
    this._shadowProgs = new Map();
    this._skyProgs = new Map();
    this._skyVao = null;
    this._ssaaAccumProg = null;
    this._ssaaResolveProg = null;
    this._glCapture = null;
    this._activeRt = null;
    this._nm = new Float32Array(9);
    this._shadeObjCol = new Float32Array([0.72, 0.75, 0.80, 1]);
    this._scratch = new Float32Array(16 * 256);

    this._initGL();

    const cv = renderer.domElement;
    if (cv && cv.addEventListener) {
      this._onLost = (e) => {
        e.preventDefault();
        renderer.contextLost = true;
        if (renderer.onContextLost) renderer.onContextLost();
      };
      this._onRestored = () => {
        this._initGL();
        renderer.contextLost = false;
        renderer._n = 0; renderer._ema = 0; renderer._cool = 0;
        if (renderer.onContextRestored) renderer.onContextRestored();
      };
      cv.addEventListener('webglcontextlost', this._onLost);
      cv.addEventListener('webglcontextrestored', this._onRestored);
    }
  }

  _initGL() {
    const gl = this.gl;
    this._programs = new Map();
    this._shadowProgs = new Map();
    this._skyProgs = new Map();
    this._skyVao = gl.createVertexArray();
    this._ssaaAccumProg = null;
    this._ssaaResolveProg = null;
    this._glCapture = null;
    this.res.reset();
    this._aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    this._maxAniso = (this._aniso && typeof gl.getParameter === 'function')
      ? Math.min(4, Number(gl.getParameter(this._aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)) || 1)
      : 1;
    this._caps = null;
    this.renderer._epoch++;
    this._cur = null;
    this._lastMat = null;
    this._lastMatProg = null;
    const m = this.renderer.info.memory;
    m.geometries = m.textures = m.programs = m.instanceBuffers = 0;
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true);
    gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
    if (typeof gl.frontFace === 'function') gl.frontFace(gl.CCW);
    gl.disable(gl.BLEND);
    gl.disable(gl.SCISSOR_TEST);
    this._scissorActive = false;
    gl.vertexAttrib4f(LOC.normal, 0, 0, 1, 0);
    gl.vertexAttrib4f(LOC.uv, 0, 0, 0, 1);
    gl.vertexAttrib4f(LOC.color, 1, 1, 1, 1);
    this._st = { blend: 'none', depthTest: true, depthWrite: true, side: 'front', frontFace: 'ccw' };
  }

  resetState() {
    this._cur = null;
    this.res._vao = null;
    this._lastMat = null;
    this._lastMatProg = null;
    this.res._unitTex.length = 0;
    this._st.blend = null;
    this._st.depthTest = null;
    this._st.depthWrite = null;
    this._st.side = null;
    this._st.frontFace = null;
  }

  isContextLost() {
    return !this.gl || this.gl.isContextLost();
  }

  getCapabilities() {
    if (this._caps) return this._caps;
    const gl = this.gl;
    const rawTex = gl && gl.getParameter ? gl.getParameter(gl.MAX_TEXTURE_SIZE) : 0;
    const rawRB = gl && gl.getParameter ? gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) : 0;
    const rawDims = gl && gl.getParameter ? gl.getParameter(gl.MAX_VIEWPORT_DIMS) : null;
    const maxTextureSize = rawTex > 0 ? rawTex : 4096;
    const maxRenderbufferSize = rawRB > 0 ? rawRB : maxTextureSize;
    const maxViewportWidth = rawDims && rawDims[0] > 0 ? rawDims[0] : maxTextureSize;
    const maxViewportHeight = rawDims && rawDims[1] > 0 ? rawDims[1] : maxTextureSize;
    const maxRenderWidth = Math.max(1, Math.min(maxTextureSize, maxRenderbufferSize, maxViewportWidth));
    const maxRenderHeight = Math.max(1, Math.min(maxTextureSize, maxRenderbufferSize, maxViewportHeight));
    this._caps = {
      backend: 'webgl2',
      maxTextureSize,
      maxRenderbufferSize,
      maxViewportWidth,
      maxViewportHeight,
      maxRenderWidth,
      maxRenderHeight,
    };
    return this._caps;
  }

  getShadowMapSize(light) {
    if (!light || !light.shadow) return 0;
    const caps = this.getCapabilities();
    const isCapturing = Boolean(this._glCapture || this.renderer._lockedCaptureSize || this.renderer._rt);
    const tierCap = (!isCapturing && this.renderer.deviceTier === 'ultra-low' && light.shadow.autoQuality !== false) ? 512 : 4096;
    const cap = Math.min(caps.maxTextureSize, caps.maxRenderbufferSize, tierCap);
    const base = light.shadow.mapSize || 1024;
    const scale = light.shadow.autoQuality === false ? 1 : (this.renderer.shadowScale || 1);
    return Math.max(64, Math.min(cap, Math.round(base * scale)));
  }

  prepareRenderTarget(rt) {
    this.res.getTarget(rt);
  }

  _getShadowProgram(instanced, skinned = false, morphed = false, alphaTest = false, hasMap = false, mapUv1 = false, hasColor = false) {
    const key = (instanced ? 'shadow|I' : 'shadow|N')
      + (skinned ? '|G' : '')
      + (morphed ? '|M' : '')
      + (alphaTest ? `|A${hasMap ? 1 : 0}${mapUv1 ? 1 : 0}${hasColor ? 1 : 0}` : '');
    let p = this._shadowProgs.get(key);
    if (p) return p;
    const defs = {};
    if (skinned) defs.USE_SKINNING = 1;
    if (morphed) defs.USE_MORPH = 1;
    if (alphaTest) {
      defs.USE_ALPHATEST = 1;
      if (hasMap) defs.USE_MAP = 1;
      if (mapUv1) defs.USE_MAP_UV1 = 1;
      if (hasColor) defs.USE_COLOR = 1;
    }
    p = new Program(
      this.gl,
      buildSource('vertex', SHADOW_VERT, defs, instanced, false),
      buildSource('fragment', SHADOW_FRAG, defs, instanced, false)
    );
    p.uLightMatrix = p.byName.uLightMatrix ? p.byName.uLightMatrix.loc : null;
    this._shadowProgs.set(key, p);
    this.renderer.info.memory.programs++;
    return p;
  }

  renderShadowMap(light, casters, lightVP) {
    const gl = this.gl, r = this.renderer, res = this.res;
    const sm = res.getShadowMap(light);
    const faces = Array.isArray(lightVP) ? lightVP : [lightVP];
    const isPointAtlas = faces.length === 6;

    gl.bindFramebuffer(gl.FRAMEBUFFER, sm.fbo);
    gl.viewport(0, 0, sm.size, sm.size);
    gl.colorMask(false, false, false, false);
    if (!this._st.depthWrite) { gl.depthMask(true); this._st.depthWrite = true; }
    if (!this._st.depthTest) { gl.enable(gl.DEPTH_TEST); this._st.depthTest = true; }
    if (this._st.side !== 'front') { gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); this._st.side = 'front'; }
    if (this._st.frontFace !== 'ccw') {
      if (typeof gl.frontFace === 'function') gl.frontFace(gl.CCW);
      this._st.frontFace = 'ccw';
    }
    gl.clear(gl.DEPTH_BUFFER_BIT);

    const shadowFrustum = this._shadowFrustum || (this._shadowFrustum = new Frustum());
    for (let fi = 0; fi < faces.length; fi++) {
      const vp = faces[fi];
      const useFaceCull = Boolean(vp && vp.elements);
      if (useFaceCull) shadowFrustum.setFromMatrix(vp);
      if (isPointAtlas) {
        const col = fi % 3;
        const row = (fi / 3) | 0;
        const x0 = Math.floor((col * sm.size) / 3);
        const x1 = Math.floor(((col + 1) * sm.size) / 3);
        const y0 = Math.floor((row * sm.size) / 2);
        const y1 = Math.floor(((row + 1) * sm.size) / 2);
        gl.viewport(x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0));
      }

      let p = null;
      let lastMat = null;
      let lastMatProg = null;
      for (let ci = 0; ci < casters.length; ci++) {
        const mesh = casters[ci];
        const m = mesh.material;
        const inst = !!mesh.isInstancedMesh;
        const skin = r._isGpuSkin(mesh);
        const morph = r._hasMorph(mesh);
        if (fi === 0) {
          if (skin) mesh.skeleton.updateOnce(r._frame);
          else if (mesh.isSkinnedMesh && mesh.autoUpdateSkin) {
            if (mesh.skeleton) mesh.skeleton.update();
            mesh.updateSkinnedVertices();
          }
        }
        if (useFaceCull && mesh.frustumCulled && (!m || m.frustumCulled !== false) && !inst) {
          if (skin && mesh.skeleton && mesh.skeleton.center) {
            const sk = mesh.skeleton;
            if (!shadowFrustum.intersectsSphere(sk.center.x, sk.center.y, sk.center.z, sk.radius + (mesh.skinPad || 0) * (sk.maxScale || 1))) {
              continue;
            }
          } else {
            const me = mesh.matrixWorld && mesh.matrixWorld.elements;
            const useAabb = Boolean(mesh.userData && mesh.userData.useAabbCulling && mesh.geometry && mesh.geometry.boundingBox);
            if (useAabb && me) {
              const pad = morph ? 1.5 : 1;
              if (!isTransformedBoxInFrustum(shadowFrustum, mesh.geometry.boundingBox, me, pad)) {
                continue;
              }
            } else {
              const bs = mesh.boundingSphere || (mesh.geometry && typeof mesh.geometry.getBoundingSphere === 'function' ? mesh.geometry.getBoundingSphere() : null);
              if (bs && me) {
                const c = bs.center;
                const wx = me[0] * c.x + me[4] * c.y + me[8] * c.z + me[12];
                const wy = me[1] * c.x + me[5] * c.y + me[9] * c.z + me[13];
                const wz = me[2] * c.x + me[6] * c.y + me[10] * c.z + me[14];
                const maxS = typeof mesh.matrixWorld.getMaxScale === 'function' ? mesh.matrixWorld.getMaxScale() : 1;
                const wr = bs.radius * maxS;
                const pad = morph ? 1.5 : 1;
                if (!shadowFrustum.intersectsSphere(wx, wy, wz, wr * pad)) {
                  continue;
                }
                // On modest phones, skip shadows for tiny objects far from the active camera
                if ((r.deviceTier === 'ultra-low' || r.isMobile || r.deviceTier === 'low') && r._globals?.uCameraPos && !mesh.userData?.isOccluder && !mesh.userData?.alwaysCastShadow) {
                  const cp = r._globals.uCameraPos;
                  const distSq = (wx - cp[0]) * (wx - cp[0]) + (wy - cp[1]) * (wy - cp[1]) + (wz - cp[2]) * (wz - cp[2]);
                  const maxShadowDist = r.deviceTier === 'ultra-low' ? 65 : 110;
                  if (distSq > maxShadowDist * maxShadowDist && wr < 4) {
                    continue;
                  }
                }
              }
            }
          }
        }
        const alphaTest = Boolean(m && (m.alphaTest > 0 || m.softCutout));
        let want;
        if (alphaTest) {
          const defs = typeof m.getDefines === 'function' ? m.getDefines() : {};
          want = this._getShadowProgram(inst, skin, morph, true, Boolean(defs.USE_MAP), Boolean(defs.USE_MAP_UV1), Boolean(defs.USE_COLOR));
        } else {
          want = this._getShadowProgram(inst, skin, morph);
        }
        const progChanged = want !== p;
        if (progChanged) {
          p = want;
          gl.useProgram(p.program);
          gl.uniformMatrix4fv(p.uLightMatrix, false, vp.elements);
          lastMat = null;
          lastMatProg = null;
        }
        if (alphaTest && m) {
          if (lastMat !== m || lastMatProg !== p) {
            if (typeof m.updateUniforms === 'function') m.updateUniforms();
            if (m.uniforms) this._upload(p, m.uniforms);
            lastMat = m;
            lastMatProg = p;
          } else if (progChanged && m.uniforms) {
            this._uploadSamplers(p, m.uniforms);
          }
        }
        const effSide = resolveEffectiveSide(m ? m.side : 'front', mesh, inst, skin);
        if (this._st.side !== effSide) {
          if (effSide === 'double') gl.disable(gl.CULL_FACE);
          else { gl.enable(gl.CULL_FACE); gl.cullFace(effSide === 'back' ? gl.FRONT : gl.BACK); }
          this._st.side = effSide;
        }
        // Respect progressive first-frame geometry streaming on heavy/mega models so the shadow pass
        // never bypasses pacing and freezes frame 1 with synchronous GPU uploads.
        if (
          !r._rt &&
          !r._lockedCaptureSize &&
          !this._glCapture &&
          (r.megaMode || r.governor?.heavyScene) &&
          typeof res.hasGeometry === 'function' &&
          !res.hasGeometry(mesh.geometry)
        ) {
          r._pendingGeoStream = true;
          continue;
        }
        const gg = res.getGeometry(mesh.geometry);
        res.applyPositionQuantUniforms(p, gg);
        if (morph) res.setMorphUniforms(p, mesh);
        if (skin) res.setSkinUniforms(p, mesh);
        else if (p.uModel !== null) gl.uniformMatrix4fv(p.uModel, false, mesh.matrixWorld.elements);

        if (inst) {
          const attr = mesh.instanceMatrix, a = attr.array, total = Math.min(mesh.count, (a.length / 16) | 0);
          if (total > 0) {
            const ig = res.ensureInstanced(mesh, gg, attr);
            if (fi === 0 && (ig.version !== attr.version || ig.attr !== attr || !ig.full)) {
              gl.bindBuffer(gl.ARRAY_BUFFER, ig.buf);
              if (a.byteLength > ig.byteLength) {
                gl.bufferData(gl.ARRAY_BUFFER, a.byteLength, gl.DYNAMIC_DRAW);
                ig.byteLength = a.byteLength;
              }
              gl.bufferSubData(gl.ARRAY_BUFFER, 0, a, 0, total * 16);
              ig.attr = attr; ig.version = attr.version; ig.full = true;
            }
            res.bindVAO(ig.vao);
            if (gg.indexed) gl.drawElementsInstanced(gl.TRIANGLES, gg.count, gg.indexType, 0, total);
            else gl.drawArraysInstanced(gl.TRIANGLES, 0, gg.count, total);
          }
        } else {
          res.bindVAO(gg.vao);
          if (gg.indexed) gl.drawElements(gl.TRIANGLES, gg.count, gg.indexType, 0);
          else gl.drawArrays(gl.TRIANGLES, 0, gg.count);
        }
      }
    }
    gl.colorMask(true, true, true, true);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this._cur = null;
    res._unitTex.length = 0;
    return { texture: sm.texture, matrix: lightVP, size: sm.size };
  }

  reuseShadowMap(light, lightVP) {
    const sm = this.res.getShadowMap(light);
    return { texture: sm.texture, matrix: lightVP, size: sm.size };
  }

  beginOffscreenCapture(w, h, opts = {}) {
    if (this.isContextLost()) return false;
    const ssaaCount = Math.max(1, Math.min(16, Math.round(opts?.supersample || 1)));
    const isLargeMobile = Boolean(this.renderer.isMobile) && (w * h > 3_700_000);
    const wantSamples = (this._antialias === false || (ssaaCount >= 4 && isLargeMobile)) ? 0 : 4;
    const cap = this.res.getCaptureBuffers ? this.res.getCaptureBuffers(w, h, wantSamples, ssaaCount > 1) : null;
    if (!cap) {
      this._glCapture = null;
      return false;
    }
    this._glCapture = {
      w,
      h,
      cap,
      ssaaCount,
      passIdx: 0,
      forceResolveRead: Boolean(opts?.forceResolveRead || opts?.offscreenMsaa),
      blittedToDefault: false,
      cpuAccum: (ssaaCount > 1 && !cap.accumFbo) ? new Float32Array(w * h * 4) : null,
      cpuReadBuf: null,
    };
    return true;
  }

  beginSsaaPass(passIdx, count) {
    if (this._glCapture) {
      this._glCapture.passIdx = passIdx;
      this._glCapture.ssaaCount = Math.max(1, Math.round(count || 1));
    }
  }

  endOffscreenCapture() {
    const gc = this._glCapture;
    this._glCapture = null;
    if (gc && (gc.ssaaCount > 1 || (gc.w * gc.h > 2048 * 2048))) {
      if (this.res && typeof this.res.disposeCaptureBuffers === 'function') {
        this.res.disposeCaptureBuffers();
      }
    }
  }

  beginMainPass(clearRGB, rt, targetRect = null, clearAlpha = 1) {
    const gl = this.gl, r = this.renderer;
    this._lastMat = null;
    this._lastMatProg = null;
    this._activeRt = rt || null;
    if (this._scissorActive) {
      gl.disable(gl.SCISSOR_TEST);
      this._scissorActive = false;
    }
    const lin = !!rt && r._colorSpace === 'srgb';
    gl.clearColor(
      lin ? s2l(clearRGB[0]) : clearRGB[0],
      lin ? s2l(clearRGB[1]) : clearRGB[1],
      lin ? s2l(clearRGB[2]) : clearRGB[2],
      clearAlpha
    );
    const sizes = typeof r.getInternalRenderSize === 'function'
      ? r.getInternalRenderSize()
      : {
          rw: gl.drawingBufferWidth || r.domElement.width || 1,
          rh: gl.drawingBufferHeight || r.domElement.height || 1,
          dw: gl.drawingBufferWidth || r.domElement.width || 1,
          dh: gl.drawingBufferHeight || r.domElement.height || 1,
          upscaling: false,
        };
    const rw = sizes.rw, rh = sizes.rh, dw = sizes.dw, dh = sizes.dh;
    const compParams = r.compositorParams;
    const isOffscreenOrCapture = Boolean(rt) || Boolean(this._glCapture && this._glCapture.cap);
    const useLiveComp = !isOffscreenOrCapture && Boolean(compParams && compParams.enabled);
    const casSharp = !isOffscreenOrCapture && !useLiveComp && r.sharpUpscale && typeof r.getEffectiveSharpness === 'function'
      ? r.getEffectiveSharpness()
      : 0;
    const govAllowsCas = !r.governor || r.governor.allowCasPostPass !== false;
    const govAllowsFastGsr = r.fastSpatialUpscale !== false && (!r.governor || r.governor.allowFastUpscale !== false);
    const govAllowsIdleTemporal = !r.governor || r.governor.allowIdleTemporal !== false || r.governor.allowTemporalUpscale !== false;
    const govAllowsMotionTemporal = !r.governor || r.governor.allowMotionTemporal !== false;
    const useFastGsr = Boolean(!isOffscreenOrCapture && !useLiveComp && !govAllowsCas && govAllowsFastGsr && sizes.upscaling);
    const useCasOnly = Boolean(
      !isOffscreenOrCapture &&
      !useLiveComp &&
      ((govAllowsCas && (sizes.upscaling || casSharp >= 0.18)) || useFastGsr)
    );
    const useMotionTemporal = Boolean(
      !isOffscreenOrCapture &&
      !useLiveComp &&
      useCasOnly &&
      !useFastGsr &&
      govAllowsMotionTemporal &&
      r._motionTemporalInFrame
    );
    const useTemporal = Boolean(
      !isOffscreenOrCapture &&
      !useLiveComp &&
      useCasOnly &&
      r._temporalActiveInFrame &&
      (useMotionTemporal || govAllowsIdleTemporal)
    );
    this._compActiveInPass = useLiveComp;
    this._casOnlyActiveInPass = useCasOnly;
    this._fastGsrInPass = useFastGsr;
    this._casSharpnessInPass = casSharp;
    this._foveatedInPass = typeof r.getEffectiveFoveated === 'function' ? r.getEffectiveFoveated() : 0;
    this._temporalInPass = useTemporal;
    this._motionTemporalInPass = useMotionTemporal;
    this._temporalSampleInPass = r._temporalSampleIdx || 0;
    this._srcWInPass = rw;
    this._srcHInPass = rh;
    if (rt) {
      const t = this.res.getTarget(rt);
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
      if (targetRect) {
        const rx = Math.max(0, Math.min(t.w - 1, targetRect.x | 0));
        const ry = Math.max(0, Math.min(t.h - 1, targetRect.y | 0));
        const rwRect = Math.max(1, Math.min(t.w - rx, targetRect.w | 0));
        const rhRect = Math.max(1, Math.min(t.h - ry, targetRect.h | 0));
        gl.enable(gl.SCISSOR_TEST);
        gl.scissor(rx, ry, rwRect, rhRect);
        gl.viewport(rx, ry, rwRect, rhRect);
        this._scissorActive = true;
      } else {
        gl.viewport(0, 0, t.w, t.h);
      }
    } else if (this._glCapture && this._glCapture.cap) {
      const cap = this._glCapture.cap;
      gl.bindFramebuffer(gl.FRAMEBUFFER, cap.renderFbo);
      gl.viewport(0, 0, cap.w, cap.h);
    } else if (useLiveComp) {
      const fbo = this.compositor.ensureSceneTarget(gl, rw, rh);
      if (fbo) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
        gl.viewport(0, 0, rw, rh);
      } else {
        this._compActiveInPass = false;
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, dw, dh);
      }
    } else if (useCasOnly) {
      const needDepthTex = Boolean(useMotionTemporal && r.motionTemporalUpscale !== false);
      const fbo = this.compositor.ensureCasTarget(gl, rw, rh, needDepthTex);
      if (fbo) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
        gl.viewport(0, 0, rw, rh);
      } else {
        this._casOnlyActiveInPass = false;
        this._fastGsrInPass = false;
        this._motionTemporalInPass = false;
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, dw, dh);
      }
    } else {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, dw, dh);
    }
    if (!this._st.depthWrite) { gl.depthMask(true); this._st.depthWrite = true; }
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  }

  _getSkyProgram(srgb) {
    const key = srgb ? 'sky|S' : 'sky|L';
    let p = this._skyProgs.get(key);
    if (p) return p;
    p = new Program(
      this.gl,
      buildSource('vertex', SKY_VERT, {}, false, srgb),
      buildSource('fragment', SKY_FRAG, {}, false, srgb)
    );
    this._skyProgs.set(key, p);
    this.renderer.info.memory.programs++;
    this._cur = null;
    return p;
  }

  drawSky() {
    const gl = this.gl, r = this.renderer, res = this.res;
    const srgb = r._colorSpace === 'srgb' && !r._rt;
    const p = this._getSkyProgram(srgb);
    if (this._cur !== p) {
      gl.useProgram(p.program);
      this._cur = p;
    }
    if (this._st.blend !== 'none') { gl.disable(gl.BLEND); this._st.blend = 'none'; }
    if (this._st.depthTest !== false) { gl.disable(gl.DEPTH_TEST); this._st.depthTest = false; }
    if (this._st.depthWrite !== false) { gl.depthMask(false); this._st.depthWrite = false; }
    if (this._st.side !== 'double') { gl.disable(gl.CULL_FACE); this._st.side = 'double'; }

    const skyEnv = r._skyEnv || null;
    const ibl = skyEnv?.userData?.ibl || null;
    const skyGain = Math.max(ibl && typeof ibl.gain === 'number' ? ibl.gain : 1.0, 1.0);
    const skyPreset = String(r._skyPreset || '').toLowerCase();
    const skyNight = skyPreset === 'aurora' ? 2 : (skyPreset === 'night' ? 1 : 0);
    const sh = r._activeShade;
    const skyMaxMip = ibl && typeof ibl.maxMip === 'number'
      ? ibl.maxMip
      : (skyEnv && Array.isArray(skyEnv.mipmaps) && skyEnv.mipmaps.length > 1 ? skyEnv.mipmaps.length - 1 : 6);
    const skyBg = Array.isArray(r._activeSkyBgRgb) ? r._activeSkyBgRgb : [0.08, 0.1, 0.14];

    const gc = this._glCapture;
    const ssaaCount = gc && gc.ssaaCount > 1 ? gc.ssaaCount : 1;
    const ssaaPass = ssaaCount > 1 ? (gc.passIdx || 0) : 0;

    let u = this._skyUniforms;
    if (!u) {
      u = this._skyUniforms = {
        uView: null,
        uProjection: null,
        uEnvMap: null,
        uSkyHasEnv: 0,
        uSkyGain: 1,
        uSkyNight: 0,
        uSkyRotation: 0,
        uSkyOpacity: 1,
        uSkyBlur: 0,
        uSkyMaxMip: 6,
        uSkyBgColor: null,
        uSkySsaaPass: 0,
        uSkySsaaCount: 1,
      };
    }
    u.uView = r._globals.uView;
    u.uProjection = r._globals.uProjection;
    u.uEnvMap = skyEnv || r._dummyBlackTex;
    u.uSkyHasEnv = skyEnv ? 1 : 0;
    u.uSkyGain = skyGain;
    u.uSkyNight = skyNight;
    u.uSkyRotation = sh ? (sh.skyRotationRad || 0) : 0;
    u.uSkyOpacity = sh ? (sh.skyOpacity ?? 1) : 1;
    u.uSkyBlur = sh ? (sh.skyBlur ?? 0) : 0;
    u.uSkyMaxMip = skyMaxMip;
    u.uSkyBgColor = skyBg;
    u.uSkySsaaPass = ssaaPass;
    u.uSkySsaaCount = ssaaCount;
    this._upload(p, u);

    res.bindVAO(this._skyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    r.info.calls++;
  }

  endMainPass() {
    const gl = this.gl;
    if (this._scissorActive) {
      gl.disable(gl.SCISSOR_TEST);
      this._scissorActive = false;
    }
    this._lastMat = null;
    this._lastMatProg = null;
    const gc = this._glCapture;
    const r = this.renderer;
    if (!r.interacting && !this._activeRt && (!gc || !gc.cap) && !r._frameUploads) {
      const mipBudget = (r.deviceTier === 'ultra-low' || (r.governor && r.governor.level >= 2)) ? 1 : 2;
      this.res.flushDeferredMipmaps?.(mipBudget);
    }
    if (this._compActiveInPass && !this._activeRt && (!gc || !gc.cap)) {
      this._compActiveInPass = false;
      const dw = gl.drawingBufferWidth || r.domElement.width || 1;
      const dh = gl.drawingBufferHeight || r.domElement.height || 1;
      const sharp = typeof r.getEffectiveSharpness === 'function' ? r.getEffectiveSharpness() : 0;
      this.compositor.apply(this, {
        dstFbo: null,
        srcW: this._srcWInPass || dw,
        srcH: this._srcHInPass || dh,
        w: dw,
        h: dh,
        params: r.compositorParams,
        isSrgb: r._colorSpace === 'srgb',
        near: r._lastCamNear || 0.1,
        far: r._lastCamFar || 100,
        time: r._globals?.uTime || 0,
        sharpness: sharp,
        foveated: this._foveatedInPass || 0,
      });
      return;
    }
    if (this._casOnlyActiveInPass && !this._activeRt && (!gc || !gc.cap)) {
      this._casOnlyActiveInPass = false;
      const fastMode = Boolean(this._fastGsrInPass);
      const motionReproj = Boolean(this._motionTemporalInPass && r._reprojMatrix);
      this._fastGsrInPass = false;
      this._motionTemporalInPass = false;
      const dw = gl.drawingBufferWidth || r.domElement.width || 1;
      const dh = gl.drawingBufferHeight || r.domElement.height || 1;
      this.compositor.applyCasOnly(this, {
        dstFbo: null,
        srcW: this._srcWInPass || dw,
        srcH: this._srcHInPass || dh,
        w: dw,
        h: dh,
        sharpness: this._casSharpnessInPass || (fastMode ? 0.80 : 0),
        foveated: this._foveatedInPass || 0,
        fastMode,
        temporal: Boolean(this._temporalInPass),
        temporalSample: this._temporalSampleInPass || 0,
        reprojMatrix: motionReproj ? r._reprojMatrix.elements : null,
        motionBlend: motionReproj ? 0.34 : 0,
        isSrgb: r._colorSpace === 'srgb',
      });
      return;
    }
    if (this._activeRt || !gc || !gc.cap) return;

    const cap = gc.cap;
    const w = cap.w, h = cap.h;
    const isSrgb = r._colorSpace === 'srgb';
    gc.blittedToDefault = false;

    if (cap.msaaFbo && cap.samples > 1) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, cap.msaaFbo);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, cap.resolveFbo);
      gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    }

    if (gc.ssaaCount > 1) {
      if (cap.accumFbo) {
        if (!this._ssaaAccumProg) {
          this._ssaaAccumProg = new Program(gl, SSAA_QUAD_VERT, SSAA_ACCUM_FRAG);
        }
        const ap = this._ssaaAccumProg;
        gl.bindFramebuffer(gl.FRAMEBUFFER, cap.accumFbo);
        gl.viewport(0, 0, w, h);
        gl.disable(gl.SCISSOR_TEST);
        gl.disable(gl.DEPTH_TEST);
        gl.depthMask(false);
        gl.disable(gl.CULL_FACE);
        gl.colorMask(true, true, true, true);
        if (gc.passIdx === 0) {
          gl.disable(gl.BLEND);
          gl.clearColor(0, 0, 0, 0);
          gl.clear(gl.COLOR_BUFFER_BIT);
        }
        gl.enable(gl.BLEND);
        gl.blendEquation(gl.FUNC_ADD);
        gl.blendFunc(gl.ONE, gl.ONE);
        gl.useProgram(ap.program);
        this.res.bindTex2D(0, cap.resolveTex);
        if (ap.byName.uTex) gl.uniform1i(ap.byName.uTex.loc, 0);
        if (ap.byName.uWeight) gl.uniform1f(ap.byName.uWeight.loc, 1 / gc.ssaaCount);
        if (ap.byName.uIsSrgb) gl.uniform1f(ap.byName.uIsSrgb.loc, isSrgb ? 1.0 : 0.0);
        this.res.bindVAO(this._skyVao);
        gl.drawArrays(gl.TRIANGLES, 0, 3);

        if (gc.passIdx >= gc.ssaaCount - 1) {
          if (!this._ssaaResolveProg) {
            this._ssaaResolveProg = new Program(gl, SSAA_QUAD_VERT, SSAA_RESOLVE_FRAG);
          }
          const rp = this._ssaaResolveProg;
          gl.disable(gl.BLEND);
          gl.bindFramebuffer(gl.FRAMEBUFFER, cap.resolveFbo);
          gl.viewport(0, 0, w, h);
          gl.useProgram(rp.program);
          this.res.bindTex2D(0, cap.accumTex);
          if (rp.byName.uAccum) gl.uniform1i(rp.byName.uAccum.loc, 0);
          if (rp.byName.uIsSrgb) gl.uniform1f(rp.byName.uIsSrgb.loc, isSrgb ? 1.0 : 0.0);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
          const compParams = r.compositorParams;
          if (compParams && compParams.enabled && cap.resolveTex && this.compositor) {
            this.compositor.apply(this, {
              colorTex: cap.resolveTex,
              depthTex: null,
              srcColorFbo: cap.resolveFbo,
              srcDepthFbo: null,
              dstFbo: cap.resolveFbo,
              w,
              h,
              params: compParams,
              isSrgb,
              near: r._lastCamNear || 0.1,
              far: r._lastCamFar || 100,
              time: r._globals?.uTime || 0,
            });
          }
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.disable(gl.BLEND);
        gl.enable(gl.DEPTH_TEST);
        gl.depthMask(true);
        gl.enable(gl.CULL_FACE);
        gl.cullFace(gl.BACK);
        this.resetState();
      } else if (gc.cpuAccum) {
        const pxLen = w * h * 4;
        if (!gc.cpuReadBuf || gc.cpuReadBuf.length !== pxLen) {
          gc.cpuReadBuf = new Uint8Array(pxLen);
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, cap.resolveFbo);
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, gc.cpuReadBuf);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        const src = gc.cpuReadBuf;
        const acc = gc.cpuAccum;
        if (isSrgb) {
          for (let i = 0; i < pxLen; i += 4) {
            acc[i] += SRGB8_TO_LIN[src[i]];
            acc[i + 1] += SRGB8_TO_LIN[src[i + 1]];
            acc[i + 2] += SRGB8_TO_LIN[src[i + 2]];
            acc[i + 3] += src[i + 3];
          }
        } else {
          for (let i = 0; i < pxLen; i += 4) {
            acc[i] += src[i] / 255;
            acc[i + 1] += src[i + 1] / 255;
            acc[i + 2] += src[i + 2] / 255;
            acc[i + 3] += src[i + 3];
          }
        }
      }
      return;
    }

    const compParams = r.compositorParams;
    if (compParams && compParams.enabled && cap.resolveTex && this.compositor) {
      const dst = (!gc.forceResolveRead && gl.drawingBufferWidth === w && gl.drawingBufferHeight === h) ? null : cap.resolveFbo;
      this.compositor.apply(this, {
        colorTex: cap.resolveTex,
        depthTex: null,
        srcColorFbo: cap.resolveFbo,
        srcDepthFbo: cap.renderFbo || null,
        dstFbo: dst,
        w,
        h,
        params: compParams,
        isSrgb,
        near: r._lastCamNear || 0.1,
        far: r._lastCamFar || 100,
        time: r._globals?.uTime || 0,
      });
      if (dst === null) {
        gc.blittedToDefault = true;
        return;
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return;
    }

    if (!gc.forceResolveRead && gl.drawingBufferWidth === w && gl.drawingBufferHeight === h) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, cap.resolveFbo);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
      gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gc.blittedToDefault = true;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  _uploadSamplers(p, obj) {
    const ss = p.samplers, res = this.res;
    for (let i = 0; i < ss.length; i++) {
      const u = ss[i], v = obj[u.name];
      if (v === undefined) continue;
      res.bindTexture(v, u.unit);
    }
  }

  _upload(p, obj) {
    const gl = this.gl, us = p.uniforms, res = this.res;
    for (let i = 0; i < us.length; i++) {
      const u = us[i], v = obj[u.name];
      if (v === undefined) continue;
      if (u.unit >= 0) { res.bindTexture(v, u.unit); continue; }
      if (v === null) continue;
      setUniform(gl, u, v);
    }
  }

  _getProgram(material, instanced, noShadow, skinned = false, morphed = false, alphaPass = 'all', wireframeMode = false, solidMode = false, keepMap = false, allowSolidShadow = false) {
    const r = this.renderer;
    const srgb = r._colorSpace === 'srgb' && !r._rt;
    const inputSrgb = r._colorSpace === 'srgb' && !srgb && Boolean(r._rt && r._rt.colorSpace === 'srgb');
    const isHeatmap = Boolean(material.isWeightHeatmap);
    const fog = !wireframeMode && !solidMode && !isHeatmap && r._fogOn && material.fog !== false;
    const neutral = !wireframeMode && !solidMode && !isHeatmap && Boolean(r.neutralLighting && material.lit);
    const noDetail = r._detailMapsOn === false || wireframeMode || solidMode || isHeatmap;
    const shadow = !wireframeMode && (!solidMode || allowSolidShadow) && !isHeatmap && !neutral && r._shadowOn && material.lit && material.receiveShadow !== false && !noShadow;
    let progs = material._progs;
    if (!progs || material._progsOwner !== r || material._progsEpoch !== r._epoch || progs.length < PROG_SLOT_COUNT) {
      progs = material._progs = new Array(PROG_SLOT_COUNT).fill(null);
      material._progsOwner = r;
      material._progsEpoch = r._epoch;
    }
    const effAlphaPass = (wireframeMode || solidMode) ? 'all' : alphaPass;
    const passCode = effAlphaPass === 'core' ? 1 : effAlphaPass === 'fringe' ? 2 : 0;
    const useSlot = !keepMap && !(solidMode && allowSolidShadow);
    const slot = (instanced ? 1 : 0) | (srgb ? 2 : 0) | (fog ? 4 : 0) | (shadow ? 8 : 0) | (skinned ? 16 : 0) | (morphed ? 32 : 0) | (neutral ? 64 : 0) | (noDetail ? 128 : 0) | (passCode << 8) | (inputSrgb ? 1024 : 0) | (wireframeMode ? 2048 : 0) | (solidMode ? 4096 : 0);
    let p = useSlot ? progs[slot] : null;
    if (p) return p;
    const key = material.programKey + (instanced ? '|I' : '|N') + (srgb ? '|S' : (inputSrgb ? '|i' : '|L'))
      + (fog ? '|F' : '|f') + (shadow ? '|K' : '|k') + (skinned ? '|G' : '') + (morphed ? '|M' : '') + (neutral ? '|U' : '') + (noDetail ? '|d' : '')
      + (effAlphaPass === 'core' ? '|AC' : effAlphaPass === 'fringe' ? '|AF' : '')
      + (wireframeMode ? '|WF' : '') + (solidMode ? '|SL' : '')
      + (keepMap ? '|KM' : '');
    p = this._programs.get(key);
    if (!p) {
      const defs = Object.assign({}, material.getDefines());
      if (noDetail) {
        delete defs.USE_NORMALMAP;
        delete defs.USE_NORMALMAP_UV1;
        delete defs.USE_AOMAP;
        delete defs.USE_AOMAP_UV1;
        delete defs.USE_ROUGHNESSMAP;
        delete defs.USE_ROUGHNESSMAP_UV1;
        delete defs.USE_METALNESSMAP;
        delete defs.USE_METALNESSMAP_UV1;
        delete defs.USE_MRMAP;
        delete defs.USE_MRMAP_UV1;
      }
      if (wireframeMode || solidMode) {
        if (!keepMap) {
          delete defs.USE_MAP;
          delete defs.USE_MAP_UV1;
        }
        delete defs.USE_EMISSIVEMAP;
        delete defs.USE_EMISSIVEMAP_UV1;
        delete defs.USE_MATCAP;
        delete defs.USE_REFLECTIONMAP;
        delete defs.USE_ALPHATEST;
        delete defs.USE_ALPHA_CORE;
        delete defs.USE_ALPHA_FRINGE;
        if (wireframeMode) defs.USE_WIREFRAME = 1;
        else defs.USE_SOLID = 1;
      } else {
        if (effAlphaPass === 'core') {
          defs.USE_ALPHATEST = 1;
          defs.USE_ALPHA_CORE = 1;
          delete defs.USE_ALPHA_FRINGE;
        } else if (effAlphaPass === 'fringe') {
          defs.USE_ALPHATEST = 1;
          defs.USE_ALPHA_FRINGE = 1;
          delete defs.USE_ALPHA_CORE;
        }
      }
      if (inputSrgb) defs.INPUT_SRGB = 1;
      if (fog) defs.USE_FOG = 1;
      if (shadow) defs.USE_SHADOW = 1;
      if (skinned) defs.USE_SKINNING = 1;
      if (morphed) defs.USE_MORPH = 1;
      if (neutral) defs.USE_NEUTRAL = 1;
      p = new Program(
        this.gl,
        buildSource('vertex', material.vertexShader, defs, instanced, srgb),
        buildSource('fragment', material.fragmentShader, defs, instanced, srgb)
      );
      this._programs.set(key, p);
      r.info.memory.programs++;
      this._cur = null;
    }
    if (useSlot) progs[slot] = p;
    return p;
  }

  _setState(m, side, alphaPass = 'all', shadingOverride = 0) {
    const gl = this.gl, s = this._st;
    const blend = shadingOverride === 1
      ? 'normal'
      : shadingOverride === 2
        ? 'none'
        : alphaPass === 'core'
          ? 'none'
          : alphaPass === 'fringe'
            ? (m.blending || 'normal')
            : (m.transparent ? m.blending : 'none');
    if (s.blend !== blend) {
      if (blend === 'none') gl.disable(gl.BLEND);
      else {
        gl.enable(gl.BLEND);
        if (blend === 'additive') gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
        else gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      }
      s.blend = blend;
    }
    if (s.depthTest !== m.depthTest) { m.depthTest ? gl.enable(gl.DEPTH_TEST) : gl.disable(gl.DEPTH_TEST); s.depthTest = m.depthTest; }
    const dw = shadingOverride === 1
      ? false
      : shadingOverride === 2
        ? true
        : (alphaPass === 'core' ? true : alphaPass === 'fringe' ? false : m.depthWrite);
    if (s.depthWrite !== dw) { gl.depthMask(dw); s.depthWrite = dw; }
    if (s.side !== side) {
      if (side === 'double') gl.disable(gl.CULL_FACE);
      else { gl.enable(gl.CULL_FACE); gl.cullFace(side === 'back' ? gl.FRONT : gl.BACK); }
      s.side = side;
    }
    const wantFrontFace = this.renderer._invertFaceCulling ? 'cw' : 'ccw';
    if (s.frontFace !== wantFrontFace) {
      if (typeof gl.frontFace === 'function') gl.frontFace(wantFrontFace === 'cw' ? gl.CW : gl.CCW);
      s.frontFace = wantFrontFace;
    }
  }

  _drawInstanced(mesh, gg, mode = 'triangles') {
    const gl = this.gl, r = this.renderer, res = this.res;
    const attr = mesh.instanceMatrix, a = attr.array;
    const total = Math.min(mesh.count, (a.length / 16) | 0);
    const ig = res.ensureInstanced(mesh, gg, attr);
    let n = total, full = true;

    if (mesh.cullInstances && mesh.frustumCulled && mesh.material.frustumCulled !== false) {
      if (this._scratch.length < total * 16) this._scratch = new Float32Array(total * 16);
      const s = this._scratch, f = r._frustum;
      const mw = mesh.matrixWorld, me = mw.elements, ms = mw.getMaxScale();
      const bs = mesh.geometry.getBoundingSphere(), cx = bs.center.x, cy = bs.center.y, cz = bs.center.z, rad = bs.radius * ms;
      n = 0;
      for (let i = 0; i < total; i++) {
        const o = i * 16;
        const ix = a[o] * cx + a[o + 4] * cy + a[o + 8] * cz + a[o + 12];
        const iy = a[o + 1] * cx + a[o + 5] * cy + a[o + 9] * cz + a[o + 13];
        const iz = a[o + 2] * cx + a[o + 6] * cy + a[o + 10] * cz + a[o + 14];
        const wx = me[0] * ix + me[4] * iy + me[8] * iz + me[12];
        const wy = me[1] * ix + me[5] * iy + me[9] * iz + me[13];
        const wz = me[2] * ix + me[6] * iy + me[10] * iz + me[14];
        const s0 = a[o] * a[o] + a[o + 1] * a[o + 1] + a[o + 2] * a[o + 2];
        const s1 = a[o + 4] * a[o + 4] + a[o + 5] * a[o + 5] + a[o + 6] * a[o + 6];
        const s2 = a[o + 8] * a[o + 8] + a[o + 9] * a[o + 9] + a[o + 10] * a[o + 10];
        if (f.intersectsSphere(wx, wy, wz, rad * Math.sqrt(Math.max(s0, s1, s2)))) {
          const w = n * 16;
          for (let k = 0; k < 16; k++) s[w + k] = a[o + k];
          n++;
        }
      }
      full = n === total;
      r.info.culled += total - n;
    }
    if (n === 0) return;

    gl.bindBuffer(gl.ARRAY_BUFFER, ig.buf);
    if (full) {
      if (ig.version !== attr.version || ig.attr !== attr || !ig.full) {
        if (a.byteLength > ig.byteLength) {
          gl.bufferData(gl.ARRAY_BUFFER, a.byteLength, gl.DYNAMIC_DRAW);
          ig.byteLength = a.byteLength;
        }
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, a, 0, total * 16);
        ig.attr = attr; ig.version = attr.version; ig.full = true;
      }
    } else {
      const needBytes = n * 16 * 4;
      if (needBytes > ig.byteLength) {
        gl.bufferData(gl.ARRAY_BUFFER, a.byteLength, gl.DYNAMIC_DRAW);
        ig.byteLength = a.byteLength;
      }
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this._scratch, 0, n * 16);
      ig.full = false;
    }
    if (mode === 'wireframe') {
      const w = res.getWire(gg, mesh.geometry);
      if (w.count > 0) {
        if (!ig.wireVao) ig.wireVao = gl.createVertexArray();
        const ws = `${w.version}|${gg.attrSig}`;
        if (ig.wireSig !== ws) { res.bindInstancedVAO(ig.wireVao, gg, ig.buf, w.buf); ig.wireSig = ws; }
        else res.bindVAO(ig.wireVao);
        gl.drawElementsInstanced(gl.LINES, w.count, w.indexType || gl.UNSIGNED_INT, 0, n);
        r.info.calls++; r.info.drawn++; r.info.instances += n; r.info.lines += (w.count / 2) * n;
      }
      return;
    }
    res.bindVAO(ig.vao);
    if (mode === 'triangles') {
      if (gg.indexed) gl.drawElementsInstanced(gl.TRIANGLES, gg.count, gg.indexType, 0, n);
      else gl.drawArraysInstanced(gl.TRIANGLES, 0, gg.count, n);
      r.info.triangles += (gg.count / 3) * n;
    } else {
      const modes = { lines: gl.LINES, lineStrip: gl.LINE_STRIP, line_strip: gl.LINE_STRIP, lineLoop: gl.LINE_LOOP, line_loop: gl.LINE_LOOP, points: gl.POINTS };
      const lm = modes[mode] || gl[mode.toUpperCase()] || gl.LINES;
      if (gg.indexed) gl.drawElementsInstanced(lm, gg.count, gg.indexType, 0, n);
      else gl.drawArraysInstanced(lm, 0, gg.count, n);
      if (lm === gl.LINE_STRIP) r.info.lines += Math.max(0, gg.count - 1) * n;
      else if (lm === gl.LINE_LOOP) r.info.lines += gg.count * n;
      else if (lm === gl.LINES) r.info.lines += (gg.count / 2) * n;
    }
    r.info.calls++; r.info.drawn++; r.info.instances += n;
  }

  _issue(mesh, gg, instanced, mode) {
    const gl = this.gl, r = this.renderer, res = this.res;
    if (instanced) { this._drawInstanced(mesh, gg, mode); return; }
    if (mode === 'wireframe') {
      const w = res.getWire(gg, mesh.geometry);
      if (w.count > 0) {
        res.bindVAO(w.vao);
        gl.drawElements(gl.LINES, w.count, w.indexType || gl.UNSIGNED_INT, 0);
        r.info.calls++; r.info.drawn++; r.info.lines += w.count / 2;
      }
      return;
    }
    res.bindVAO(gg.vao);
    if (mode === 'triangles') {
      const govAllowsCluster = !r.governor || r.governor.allowClusterLod !== false;
      const wantClusterLod = Boolean(
        r.interacting &&
        govAllowsCluster &&
        (r.interactionMeshLod || (r.megaMode && r.megaManager?.shouldUseClusterLod(mesh, { isMobile: Boolean(r.isMobile) })))
      );
      const lod = wantClusterLod
        ? getLodIndex(mesh.geometry, typeof r._getLodOptions === 'function' ? r._getLodOptions() : null)
        : null;
      if (lod) {
        const needsUpload = gg.lodData !== lod;
        if (needsUpload && r.megaMode && r.megaManager && !r.megaManager.canUploadLod()) {
          // Defer GPU LOD buffer upload to next frame so mobile tiled GPUs don't stall mid-draw.
          if (gg.indexed) gl.drawElements(gl.TRIANGLES, gg.count, gg.indexType, 0);
          else gl.drawArrays(gl.TRIANGLES, 0, gg.count);
          r.info.triangles += gg.count / 3;
          r.info.calls++; r.info.drawn++;
          return;
        }
        if (!gg.lodBuf) { gg.lodBuf = gl.createBuffer(); gg.lodData = null; }
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gg.lodBuf);
        if (needsUpload) {
          gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, lod, gl.STATIC_DRAW);
          gg.lodData = lod;
          if (r.megaMode && r.megaManager) r.megaManager.recordLodUpload();
        }
        const lodType = lod instanceof Uint16Array ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT;
        gl.drawElements(gl.TRIANGLES, lod.length, lodType, 0);
        // El índice es estado del VAO: se restaura el original.
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gg.indexed ? gg.indexBuf : null);
        r.info.triangles += lod.length / 3;
        r.info.calls++; r.info.drawn++;
        return;
      }
      if (gg.indexed) gl.drawElements(gl.TRIANGLES, gg.count, gg.indexType, 0);
      else gl.drawArrays(gl.TRIANGLES, 0, gg.count);
      r.info.triangles += gg.count / 3;
    } else {
      const modes = { lines: gl.LINES, lineStrip: gl.LINE_STRIP, line_strip: gl.LINE_STRIP, lineLoop: gl.LINE_LOOP, line_loop: gl.LINE_LOOP, points: gl.POINTS };
      const lm = modes[mode] || gl[mode.toUpperCase()] || gl.LINES;
      if (gg.indexed) gl.drawElements(lm, gg.count, gg.indexType, 0);
      else gl.drawArrays(lm, 0, gg.count);
      if (lm === gl.LINE_STRIP) r.info.lines += Math.max(0, gg.count - 1);
      else if (lm === gl.LINE_LOOP) r.info.lines += gg.count;
      else if (lm === gl.LINES) r.info.lines += gg.count / 2;
    }
    r.info.calls++; r.info.drawn++;
  }

  drawItem(item) {
    const gl = this.gl, r = this.renderer, res = this.res;
    const mesh = item.mesh, m = item.material;
    const instanced = !!mesh.isInstancedMesh;
    const skin = r._isGpuSkin(mesh);
    const morph = r._hasMorph(mesh);
    if (!skin && mesh.isSkinnedMesh && mesh.autoUpdateSkin && mesh._cpuSkinFrame !== r._frame) {
      if (mesh.skeleton) mesh.skeleton.update();
      mesh.updateSkinnedVertices();
      mesh._cpuSkinFrame = r._frame;
    }
    const drawGeo = r.resolveRenderGeometry ? r.resolveRenderGeometry(mesh, item.screenPx) : mesh.geometry;
    // Progressive first-frame geometry streaming on heavy/mega models:
    // Spread brand-new mesh GPU uploads across a few frames so opening a 50–100 MB model never freezes for 1s.
    const isLiveHeavy = Boolean(
      !r._rt &&
      !r._lockedCaptureSize &&
      !this._glCapture &&
      (r.megaMode || r.governor?.heavyScene) &&
      !mesh.isGizmo && !mesh.isTransformGizmo && !mesh.isGridHelper &&
      !mesh.isSkeletonHelper && !mesh.isCameraHelper &&
      !(mesh.isHelper && mesh.isHelper()) &&
      typeof res.hasGeometry === 'function' &&
      !res.hasGeometry(drawGeo)
    );
    if (isLiveHeavy) {
      const cap = Math.max(2, r.governor?.uploadCapPerFrame || 4);
      const byteBudget = Math.max(2 * 1024 * 1024, r.governor?.uploadByteBudget || 3 * 1024 * 1024);
      const estBytes = estimateGeometryBytes(drawGeo);
      const uploads = r._frameGeoUploads || 0;
      const usedBytes = r._frameGeoUploadBytes || 0;
      // Always allow at least 1 mesh per frame so an oversized mesh never deadlocks streaming.
      if (uploads > 0 && (uploads >= cap || usedBytes + estBytes > byteBudget)) {
        r._pendingGeoStream = true;
        return;
      }
      r._frameGeoUploads = uploads + 1;
      r._frameGeoUploadBytes = usedBytes + estBytes;
    }
    const gg = res.getGeometry(drawGeo);
    const alphaPass = item.alphaPass || 'all';
    const shMode = r._shadingMode || r.shadingMode || null;
    const sh = r._activeShade || null;
    const isSubject = !mesh.isGizmo && !mesh.isTransformGizmo && !mesh.isGridHelper
      && !mesh.isSkeletonHelper && !mesh.isCameraHelper && !mesh.isParticleMesh
      && !(mesh.isHelper && mesh.isHelper()) && !mesh.isFloor && !m.isWeightHeatmap;
    const wireframeMode = shMode === 'wireframe' && isSubject;
    const solidMode = !wireframeMode && shMode === 'solid' && isSubject;
    const isXray = Boolean(sh && sh.xray && (wireframeMode || solidMode));
    const keepMap = Boolean(sh && sh.keepMap && (wireframeMode || solidMode));
    const allowSolidShadow = Boolean(sh && sh.solidShadow && solidMode);
    const shadingOverride = (wireframeMode || isXray) ? 1 : (solidMode ? 2 : 0);
    const p = this._getProgram(m, instanced, mesh.receiveShadow === false, skin, morph, alphaPass, wireframeMode, solidMode, keepMap, allowSolidShadow);
    const progChanged = this._cur !== p;
    if (progChanged) { gl.useProgram(p.program); this._cur = p; }
    if (p.frame !== r._frame) {
      this._upload(p, r._globals);
      p.frame = r._frame;
      this._lastMat = null;
    } else if (progChanged) {
      this._uploadSamplers(p, r._globals);
    }
    if (this._lastMat !== m || this._lastMatProg !== p) {
      m.updateUniforms();
      this._upload(p, m.uniforms);
      this._lastMat = m; this._lastMatProg = p;
    } else if (progChanged) {
      this._uploadSamplers(p, m.uniforms);
    }
    if ((wireframeMode || solidMode) && sh && (sh.solidColor === 1 || sh.solidColor === 2)) {
      const uObjCol = p.byName && p.byName.uShadeObjColor;
      if (uObjCol) {
        let h = mesh._shadeObjHash;
        if (h === undefined) {
          const key = String(mesh.uuid || mesh.id || mesh.name || 'obj');
          h = 2166136261;
          for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); }
          h = h >>> 0;
          mesh._shadeObjHash = h;
        }
        const out = this._shadeObjCol;
        if (sh.solidColor === 1) {
          const t = ((h >>> 0) % 100) / 100;
          const v = 0.58 + (t - 0.5) * 0.28;
          out[0] = v * 0.94; out[1] = v; out[2] = v * 1.07; out[3] = 1;
        } else {
          const hue = ((h >>> 0) % 360) / 60;
          const sat = 0.48 + (((h >>> 8) & 255) / 255) * 0.24;
          const val = 0.72 + (((h >>> 16) & 255) / 255) * 0.16;
          const cc = val * sat;
          const xx = cc * (1 - Math.abs((hue % 2) - 1));
          const mm = val - cc;
          let rr = 0, ggc = 0, bb = 0;
          if (hue < 1) { rr = cc; ggc = xx; }
          else if (hue < 2) { rr = xx; ggc = cc; }
          else if (hue < 3) { ggc = cc; bb = xx; }
          else if (hue < 4) { ggc = xx; bb = cc; }
          else if (hue < 5) { rr = xx; bb = cc; }
          else { rr = cc; bb = xx; }
          out[0] = rr + mm; out[1] = ggc + mm; out[2] = bb + mm; out[3] = 1;
        }
        gl.uniform4fv(uObjCol.loc, out);
      }
    }
    if (morph) res.setMorphUniforms(p, mesh);
    else res.applyPositionQuantUniforms(p, gg);
    if (skin) res.setSkinUniforms(p, mesh);
    else {
      const mw = mesh.matrixWorld.elements;
      if (p.uModel !== null) gl.uniformMatrix4fv(p.uModel, false, mw);
      if (p.uNormalMatrix !== null && !instanced) {
        let key = mesh._nmKey;
        let val = mesh._nmVal;
        if (!key || !val) {
          key = mesh._nmKey = new Float32Array(9);
          val = mesh._nmVal = new Float32Array(9);
          key[0] = NaN;
        }
        if (
          key[0] !== mw[0] || key[1] !== mw[1] || key[2] !== mw[2] ||
          key[3] !== mw[4] || key[4] !== mw[5] || key[5] !== mw[6] ||
          key[6] !== mw[8] || key[7] !== mw[9] || key[8] !== mw[10]
        ) {
          key[0] = mw[0]; key[1] = mw[1]; key[2] = mw[2];
          key[3] = mw[4]; key[4] = mw[5]; key[5] = mw[6];
          key[6] = mw[8]; key[7] = mw[9]; key[8] = mw[10];
          mesh.matrixWorld.normalMatrix(val);
        }
        gl.uniformMatrix3fv(p.uNormalMatrix, false, val);
      }
    }

    const mode = wireframeMode ? 'wireframe' : (mesh.drawMode || (m.wireframe ? 'wireframe' : 'triangles'));
    if (mode !== 'triangles') {
      this._setState(m, 'front', alphaPass, shadingOverride);
      this._issue(mesh, gg, instanced, mode);
      return;
    }
    const baseSide = sh && sh.backfaceCulling && isSubject && (wireframeMode || solidMode) ? 'front' : m.side;
    const isTransparentPass = (!solidMode || isXray) && (isXray || alphaPass === 'fringe' || (alphaPass !== 'core' && m.transparent));
    if (isTransparentPass && baseSide === 'double' && m.twoPass !== false) {
      this._setState(m, resolveEffectiveSide('back', mesh, instanced, skin), alphaPass, shadingOverride); this._issue(mesh, gg, instanced, mode);
      this._setState(m, resolveEffectiveSide('front', mesh, instanced, skin), alphaPass, shadingOverride); this._issue(mesh, gg, instanced, mode);
    } else {
      this._setState(m, resolveEffectiveSide(baseSide, mesh, instanced, skin), alphaPass, shadingOverride); this._issue(mesh, gg, instanced, mode);
    }
  }

  renderOutline(params) {
    this.outline.render(this, params);
  }

  copyCanvasTo2D(outCanvas, w, h, opts = {}) {
    if (outCanvas.width !== w) outCanvas.width = w;
    if (outCanvas.height !== h) outCanvas.height = h;
    const opaque = opts.opaque !== false && !this._alpha;
    const ctx = outCanvas._m3dCtx2d || (outCanvas._m3dCtx2d = (
      outCanvas.getContext('2d', opaque ? { alpha: false } : undefined) ||
      outCanvas.getContext('2d')
    ));
    if (!ctx) return;

    const gl = this.gl;
    const gc = this._glCapture;
    if (gc && gc.cap && (gc.cpuAccum || !gc.blittedToDefault)) {
      const cw = gc.w, ch = gc.h;
      const imgData = ctx.createImageData(cw, ch);
      const dst = imgData.data;
      const isSrgb = this.renderer._colorSpace === 'srgb';

      if (gc.cpuAccum && gc.ssaaCount > 1) {
        const acc = gc.cpuAccum;
        const inv = 1 / gc.ssaaCount;
        for (let y = 0; y < ch; y++) {
          const srcRow = (ch - 1 - y) * cw * 4;
          const dstRow = y * cw * 4;
          for (let x = 0; x < cw; x++) {
            const si = srcRow + x * 4;
            const di = dstRow + x * 4;
            if (isSrgb) {
              dst[di] = LIN_TO_SRGB8[Math.max(0, Math.min(4095, Math.round(acc[si] * inv * 4095)))];
              dst[di + 1] = LIN_TO_SRGB8[Math.max(0, Math.min(4095, Math.round(acc[si + 1] * inv * 4095)))];
              dst[di + 2] = LIN_TO_SRGB8[Math.max(0, Math.min(4095, Math.round(acc[si + 2] * inv * 4095)))];
            } else {
              dst[di] = Math.max(0, Math.min(255, Math.round(acc[si] * inv * 255)));
              dst[di + 1] = Math.max(0, Math.min(255, Math.round(acc[si + 1] * inv * 255)));
              dst[di + 2] = Math.max(0, Math.min(255, Math.round(acc[si + 2] * inv * 255)));
            }
            dst[di + 3] = opaque ? 255 : Math.max(0, Math.min(255, Math.round(acc[si + 3] * inv)));
          }
        }
      } else {
        const pxLen = cw * ch * 4;
        if (!gc.cpuReadBuf || gc.cpuReadBuf.length !== pxLen) {
          gc.cpuReadBuf = new Uint8Array(pxLen);
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, gc.cap.resolveFbo);
        gl.readPixels(0, 0, cw, ch, gl.RGBA, gl.UNSIGNED_BYTE, gc.cpuReadBuf);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        const src = gc.cpuReadBuf;
        const rowBytes = cw * 4;
        for (let y = 0; y < ch; y++) {
          const srcOff = (ch - 1 - y) * rowBytes;
          const dstOff = y * rowBytes;
          dst.set(src.subarray(srcOff, srcOff + rowBytes), dstOff);
          if (opaque) {
            for (let x = 3; x < rowBytes; x += 4) dst[dstOff + x] = 255;
          }
        }
      }

      if (cw === w && ch === h) {
        ctx.putImageData(imgData, 0, 0);
      } else if (typeof document !== 'undefined') {
        const tmp = document.createElement('canvas');
        tmp.width = cw;
        tmp.height = ch;
        const tCtx = tmp.getContext('2d');
        if (tCtx) {
          tCtx.putImageData(imgData, 0, 0);
          if (!opaque) ctx.clearRect(0, 0, w, h);
          ctx.drawImage(tmp, 0, 0, cw, ch, 0, 0, w, h);
        }
      }
      return;
    }

    const dw = gl.drawingBufferWidth || this.renderer.domElement.width || w;
    const dh = gl.drawingBufferHeight || this.renderer.domElement.height || h;
    if (gl && typeof gl.finish === 'function') gl.finish();
    else if (gl && typeof gl.flush === 'function') gl.flush();
    if (opaque) {
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, w, h);
    } else {
      ctx.clearRect(0, 0, w, h);
    }
    ctx.drawImage(this.renderer.domElement, 0, 0, dw, dh, 0, 0, w, h);
  }

  async waitForGpu(timeoutMs = 250) {
    const gl = this.gl;
    if (!gl || this.isContextLost() || typeof gl.fenceSync !== 'function') return;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!sync) return;
    gl.flush();
    const start = performance.now();
    try {
      while (!this.isContextLost()) {
        const status = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.SIGNALED || status === undefined || status === null) break;
        if (performance.now() - start >= timeoutMs) break;
        await new Promise((resolve) => setTimeout(resolve, 2));
      }
    } finally {
      try { gl.deleteSync(sync); } catch (_) { /* ignore */ }
    }
  }

  dispose() {
    const gl = this.gl, cv = this.renderer.domElement;
    if (cv && cv.removeEventListener) {
      if (this._onLost) cv.removeEventListener('webglcontextlost', this._onLost);
      if (this._onRestored) cv.removeEventListener('webglcontextrestored', this._onRestored);
    }
    this._glCapture = null;
    for (const p of this._programs.values()) gl.deleteProgram(p.program);
    this._programs.clear();
    for (const p of this._shadowProgs.values()) gl.deleteProgram(p.program);
    this._shadowProgs.clear();
    for (const p of this._skyProgs.values()) gl.deleteProgram(p.program);
    this._skyProgs.clear();
    if (this._ssaaAccumProg) { gl.deleteProgram(this._ssaaAccumProg.program); this._ssaaAccumProg = null; }
    if (this._ssaaResolveProg) { gl.deleteProgram(this._ssaaResolveProg.program); this._ssaaResolveProg = null; }
    if (this._skyVao) { gl.deleteVertexArray(this._skyVao); this._skyVao = null; }
    if (this.outline && typeof this.outline.dispose === 'function') this.outline.dispose(this);
    if (this.compositor && typeof this.compositor.dispose === 'function') this.compositor.dispose(gl);
    this.res.disposeAll();
    const ext = gl.getExtension('WEBGL_lose_context');
    if (ext) ext.loseContext();
  }
}
