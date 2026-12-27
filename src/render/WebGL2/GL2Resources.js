import { downscaleRgbaMip0, downscaleImageSource } from '../rendererHelpers.js';
import { getWireframeMaxTriangles } from '../megaModel.js';
import {
  isGeometryPackable,
  packAttributeForGpu,
  packIndexUint16,
  glTypeForTypedArray,
} from '../gpuGeometryPack.js';

export const LOC = { position: 0, normal: 1, uv: 2, color: 7, skinIndex: 8, skinWeight: 9, uv1: 10 };
export const INST = 3; // aInstance ocupa las ubicaciones 3..6
const WHITE_1PX = new Uint8Array([255, 255, 255, 255]);

export class ShadowTexture {
  constructor(map) {
    this.isTexture = true;
    this.isShadowTexture = true;
    this.map = map;
    this.version = 0;
    this.colorSpace = 'linear';
  }
  isReady() { return true; }
  set needsUpdate(_v) { /* la sombra se redibuja cada cuadro */ }
}

export class GL2Resources {
  constructor(backend) {
    this.b = backend;
    this.reset();
  }

  reset() {
    this._geo = new WeakMap();
    this._tex = new WeakMap();
    this._inst = new WeakMap();
    this._boneTex = new WeakMap();
    this._morphTex = new WeakMap();
    this._targets = new WeakMap();
    this._targetList = new Set();
    this._shadows = new Map();
    this._white = null;
    this._morphWeightsBuf = new Float32Array(32);
    this._unitTex = [];
    this._vao = null;
    this._cap = null;
    this._mipGenFrame = -1;
    this._mipGensInFrame = 0;
  }

  bindVAO(v) {
    if (this._vao !== v) {
      this.b.gl.bindVertexArray(v);
      this._vao = v;
    }
  }

  bindTex2D(unit, glTex) {
    if (this._unitTex[unit] === glTex) return false;
    const gl = this.b.gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, glTex);
    this._unitTex[unit] = glTex;
    return true;
  }

  forgetTex(glTex) {
    for (let i = 0; i < this._unitTex.length; i++) {
      if (this._unitTex[i] === glTex) this._unitTex[i] = null;
    }
  }

  // ───────── render targets ─────────
  applyTargetSampler(rt, t, unit = 0) {
    const gl = this.b.gl, tex = rt.texture;
    const key = `${tex.version}|${tex.wrapS}|${tex.wrapT}|${tex.minFilter}|${tex.magFilter}`;
    if (t.samplerKey === key) return;
    const wrap = { repeat: gl.REPEAT, clamp: gl.CLAMP_TO_EDGE, mirror: gl.MIRRORED_REPEAT };
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t.tex);
    this._unitTex[unit] = t.tex;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap[tex.wrapS] || gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap[tex.wrapT] || gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, tex.magFilter === 'nearest' ? gl.NEAREST : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, tex.minFilter === 'nearest' ? gl.NEAREST : gl.LINEAR);
    t.samplerKey = key;
  }

  getTarget(rt, unit = 0) {
    const gl = this.b.gl, r = this.b.renderer;
    let t = this._targets.get(rt), created = false;
    if (!t) {
      const onDispose = () => {
        rt.off('dispose', onDispose);
        if (this._targets.get(rt) === t) this.disposeTarget(rt);
      };
      t = { fbo: gl.createFramebuffer(), tex: gl.createTexture(), depth: null, w: 0, h: 0, samplerKey: '', onDispose };
      this._targets.set(rt, t);
      this._targetList.add(rt);
      created = true;
      rt.on('dispose', onDispose);
    }
    const size = r.clampRenderSize(rt.width, rt.height, { depthBuffer: rt.depthBuffer !== false, forTarget: true });
    const tw = size.width, th = size.height;
    if (t.w !== tw || t.h !== th) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, t.tex);
      this._unitTex[unit] = t.tex;
      const srgb = rt.colorSpace !== 'linear';
      gl.texImage2D(gl.TEXTURE_2D, 0, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, tw, th, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      t.samplerKey = '';
      this.applyTargetSampler(rt, t, unit);
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0);
      if (rt.depthBuffer) {
        if (!t.depth) t.depth = gl.createRenderbuffer();
        gl.bindRenderbuffer(gl.RENDERBUFFER, t.depth);
        gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, tw, th);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, t.depth);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      t.w = tw; t.h = th;
      if (created) r.info.memory.textures++;
    }
    return t;
  }

  disposeTarget(rt) {
    const gl = this.b.gl, t = this._targets.get(rt);
    if (!t) return;
    if (t.onDispose) rt.off('dispose', t.onDispose);
    this.forgetTex(t.tex);
    gl.deleteFramebuffer(t.fbo);
    gl.deleteTexture(t.tex);
    if (t.depth) gl.deleteRenderbuffer(t.depth);
    this._targets.delete(rt);
    this._targetList.delete(rt);
    this.b.renderer.info.memory.textures--;
    if (this.b.renderer._rt === rt) this.b.renderer._rt = null;
  }

  // ───────── captura offscreen MSAA / SSAA ─────────
  getCaptureBuffers(w, h, wantSamples = 4, wantFloatAccum = false) {
    const gl = this.b.gl;
    if (!gl || typeof gl.createFramebuffer !== 'function') return null;
    const cap = this._cap;
    if (
      cap &&
      cap.w === w &&
      cap.h === h &&
      (!wantFloatAccum || cap.accumFbo) &&
      (wantSamples <= 1 || cap.samples >= Math.min(wantSamples, cap.maxSamples || 0))
    ) {
      return cap;
    }

    this.disposeCaptureBuffers();

    const maxSamples = (typeof gl.renderbufferStorageMultisample === 'function' && typeof gl.blitFramebuffer === 'function' && gl.getParameter)
      ? Math.min(4, Number(gl.getParameter(gl.MAX_SAMPLES)) || 0)
      : 0;
    const tryCounts = [];
    if (wantSamples > 1 && maxSamples > 1) {
      const top = Math.min(wantSamples, maxSamples);
      tryCounts.push(top);
      if (top > 2) tryCounts.push(2);
    }
    tryCounts.push(0);

    const resolveFbo = gl.createFramebuffer();
    const resolveTex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, resolveTex);
    this._unitTex[0] = resolveTex;
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, resolveFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, resolveTex, 0);

    let msaaFbo = null;
    let msaaColorRb = null;
    let msaaDepthRb = null;
    let resolveDepthRb = null;
    let samples = 0;

    for (let i = 0; i < tryCounts.length; i++) {
      const s = tryCounts[i];
      if (s <= 1) break;
      try {
        msaaFbo = gl.createFramebuffer();
        msaaColorRb = gl.createRenderbuffer();
        msaaDepthRb = gl.createRenderbuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, msaaFbo);
        gl.bindRenderbuffer(gl.RENDERBUFFER, msaaColorRb);
        gl.renderbufferStorageMultisample(gl.RENDERBUFFER, s, gl.RGBA8, w, h);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, msaaColorRb);
        gl.bindRenderbuffer(gl.RENDERBUFFER, msaaDepthRb);
        gl.renderbufferStorageMultisample(gl.RENDERBUFFER, s, gl.DEPTH_COMPONENT24, w, h);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, msaaDepthRb);
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) {
          samples = s;
          break;
        }
      } catch (_) {
        // intentar con menor cantidad de muestras o sin MSAA
      }
      if (msaaFbo) { gl.deleteFramebuffer(msaaFbo); msaaFbo = null; }
      if (msaaColorRb) { gl.deleteRenderbuffer(msaaColorRb); msaaColorRb = null; }
      if (msaaDepthRb) { gl.deleteRenderbuffer(msaaDepthRb); msaaDepthRb = null; }
    }

    if (samples === 0) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, resolveFbo);
      resolveDepthRb = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, resolveDepthRb);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, resolveDepthRb);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
        gl.bindRenderbuffer(gl.RENDERBUFFER, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        this.forgetTex(resolveTex);
        gl.deleteFramebuffer(resolveFbo);
        gl.deleteTexture(resolveTex);
        gl.deleteRenderbuffer(resolveDepthRb);
        return null;
      }
    }

    let accumFbo = null;
    let accumTex = null;
    if (wantFloatAccum) {
      const floatExt = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float');
      if (floatExt) {
        try {
          accumFbo = gl.createFramebuffer();
          accumTex = gl.createTexture();
          gl.bindTexture(gl.TEXTURE_2D, accumTex);
          this._unitTex[0] = accumTex;
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          gl.bindFramebuffer(gl.FRAMEBUFFER, accumFbo);
          gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, accumTex, 0);
          if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
            gl.deleteFramebuffer(accumFbo); accumFbo = null;
            this.forgetTex(accumTex);
            gl.deleteTexture(accumTex); accumTex = null;
          }
        } catch (_) {
          if (accumFbo) { gl.deleteFramebuffer(accumFbo); accumFbo = null; }
          if (accumTex) { this.forgetTex(accumTex); gl.deleteTexture(accumTex); accumTex = null; }
        }
      }
    }

    gl.bindRenderbuffer(gl.RENDERBUFFER, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    this._cap = {
      w,
      h,
      samples,
      maxSamples,
      renderFbo: msaaFbo || resolveFbo,
      msaaFbo,
      msaaColorRb,
      msaaDepthRb,
      resolveFbo,
      resolveTex,
      resolveDepthRb,
      accumFbo,
      accumTex,
    };
    return this._cap;
  }

  disposeCaptureBuffers() {
    const cap = this._cap;
    if (!cap) return;
    this._cap = null;
    const gl = this.b.gl;
    if (!gl) return;
    if (cap.resolveTex) this.forgetTex(cap.resolveTex);
    if (cap.accumTex) this.forgetTex(cap.accumTex);
    try { if (cap.msaaFbo) gl.deleteFramebuffer(cap.msaaFbo); } catch (_) {}
    try { if (cap.msaaColorRb) gl.deleteRenderbuffer(cap.msaaColorRb); } catch (_) {}
    try { if (cap.msaaDepthRb) gl.deleteRenderbuffer(cap.msaaDepthRb); } catch (_) {}
    try { if (cap.resolveFbo) gl.deleteFramebuffer(cap.resolveFbo); } catch (_) {}
    try { if (cap.resolveTex) gl.deleteTexture(cap.resolveTex); } catch (_) {}
    try { if (cap.resolveDepthRb) gl.deleteRenderbuffer(cap.resolveDepthRb); } catch (_) {}
    try { if (cap.accumFbo) gl.deleteFramebuffer(cap.accumFbo); } catch (_) {}
    try { if (cap.accumTex) gl.deleteTexture(cap.accumTex); } catch (_) {}
  }

  // ───────── shadow map ─────────
  getShadowMap(light) {
    const gl = this.b.gl;
    const size = this.b.getShadowMapSize(light);
    let sm = this._shadows.get(light);
    if (sm && sm.size !== size) { this.disposeShadowMap(light); sm = null; }
    if (sm) return sm;
    sm = { size, fbo: gl.createFramebuffer(), tex: gl.createTexture(), color: null, texture: null };
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, sm.tex);
    this._unitTex[0] = sm.tex;
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, size, size, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    gl.bindFramebuffer(gl.FRAMEBUFFER, sm.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, sm.tex, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      sm.color = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, sm.color);
      this._unitTex[0] = sm.color;
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, sm.color, 0);
      gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    sm.texture = new ShadowTexture(sm);
    this._shadows.set(light, sm);
    return sm;
  }

  disposeShadowMap(light) {
    const gl = this.b.gl, sm = this._shadows.get(light);
    if (!sm) return;
    this.forgetTex(sm.tex);
    if (sm.color) this.forgetTex(sm.color);
    gl.deleteFramebuffer(sm.fbo);
    gl.deleteTexture(sm.tex);
    if (sm.color) gl.deleteTexture(sm.color);
    this._shadows.delete(light);
  }

  // ───────── morphs & skinning ─────────
  getMorphData(g, unit = 0) {
    const gl = this.b.gl, r = this.b.renderer;
    const posTargets = g.morphAttributes.position || [];
    const norTargets = g.morphAttributes.normal || [];
    const count = Math.min(32, posTargets.length);
    const vCount = g.vertexCount || 1;
    const hasNormals = norTargets.length >= count && count > 0 ? 1 : 0;
    let verSig = `${count}|${vCount}|${hasNormals}`;
    for (let t = 0; t < count; t++) {
      verSig += `|${posTargets[t]?.version ?? 0}`;
      if (hasNormals) verSig += `:${norTargets[t]?.version ?? 0}`;
    }

    let mt = this._morphTex.get(g);
    if (mt && mt.verSig === verSig) return mt;
    if (mt) {
      if (mt.onDispose) g.off('dispose', mt.onDispose);
      this.forgetTex(mt.tex);
      gl.deleteTexture(mt.tex);
      this._morphTex.delete(g);
      r.info.memory.textures--;
    }

    const stride = hasNormals ? 2 : 1;
    const totalTexels = Math.max(1, count * vCount * stride);
    const texWidth = Math.min(2048, totalTexels);
    const texHeight = Math.ceil(totalTexels / texWidth);
    const data = new Float32Array(texWidth * texHeight * 4);

    for (let t = 0; t < count; t++) {
      const pArr = posTargets[t].array;
      const nArr = hasNormals ? norTargets[t].array : null;
      for (let v = 0; v < vCount; v++) {
        const idx = (t * vCount + v) * stride;
        const pOff = idx * 4;
        data[pOff] = pArr[v * 3] || 0;
        data[pOff + 1] = pArr[v * 3 + 1] || 0;
        data[pOff + 2] = pArr[v * 3 + 2] || 0;
        if (hasNormals) {
          const nOff = (idx + 1) * 4;
          data[nOff] = nArr[v * 3] || 0;
          data[nOff + 1] = nArr[v * 3 + 1] || 0;
          data[nOff + 2] = nArr[v * 3 + 2] || 0;
        }
      }
    }

    const tex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    this._unitTex[unit] = tex;
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, texWidth, texHeight, 0, gl.RGBA, gl.FLOAT, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    const onDispose = () => {
      g.off('dispose', onDispose);
      if (this._morphTex.get(g) !== mt) return;
      this.forgetTex(mt.tex);
      gl.deleteTexture(mt.tex);
      this._morphTex.delete(g);
      r.info.memory.textures--;
    };
    mt = { tex, count, vCount, texWidth, hasNormals, verSig, onDispose };
    this._morphTex.set(g, mt);
    r.info.memory.textures++;
    g.on('dispose', onDispose);
    return mt;
  }

  setMorphUniforms(p, mesh) {
    const gl = this.b.gl;
    const ut = p.byName.uMorphTexture;
    const mt = this.getMorphData(mesh.geometry, ut ? ut.unit : 0);
    if (ut) this.bindTex2D(ut.unit, mt.tex);
    if (p.byName.uMorphCount) gl.uniform1i(p.byName.uMorphCount.loc, mt.count);
    if (p.byName.uMorphVertexCount) gl.uniform1i(p.byName.uMorphVertexCount.loc, mt.vCount);
    if (p.byName.uMorphTexWidth) gl.uniform1i(p.byName.uMorphTexWidth.loc, mt.texWidth);
    if (p.byName.uMorphHasNormals) gl.uniform1i(p.byName.uMorphHasNormals.loc, mt.hasNormals);
    if (p.byName.uMorphRelative) gl.uniform1i(p.byName.uMorphRelative.loc, mesh.geometry.morphTargetsRelative === false ? 0 : 1);
    if (p.byName.uMorphWeights) {
      const wb = this._morphWeightsBuf;
      wb.fill(0);
      const inf = mesh.morphTargetInfluences;
      const n = Math.min(mt.count, inf.length);
      for (let i = 0; i < n; i++) wb[i] = inf[i] || 0;
      gl.uniform1fv(p.byName.uMorphWeights.loc, wb);
    }
  }

  setSkinUniforms(p, mesh) {
    const gl = this.b.gl, ub = p.byName.uBoneTexture, um = p.byName.uBindMatrix;
    if (ub) this.bindBoneTexture(mesh.skeleton, ub.unit);
    if (um) gl.uniformMatrix4fv(um.loc, false, mesh.bindMatrix.elements);
  }

  bindBoneTexture(sk, unit) {
    const gl = this.b.gl, T = gl.TEXTURE_2D, n = sk.bones.length;
    let b = this._boneTex.get(sk);
    if (!b) {
      const onDispose = () => {
        sk.off('dispose', onDispose);
        if (this._boneTex.get(sk) !== b) return;
        this.forgetTex(b.tex);
        gl.deleteTexture(b.tex); this._boneTex.delete(sk); this.b.renderer.info.memory.textures--;
      };
      b = { tex: gl.createTexture(), version: -1, n: 0, onDispose };
      this._boneTex.set(sk, b);
      this.b.renderer.info.memory.textures++;
      sk.on('dispose', onDispose);
    }
    if (b.n !== n) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(T, b.tex);
      this._unitTex[unit] = b.tex;
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage2D(T, 0, gl.RGBA32F, 4, n, 0, gl.RGBA, gl.FLOAT, sk.boneMatrices);
      gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(T, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(T, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(T, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      b.n = n; b.version = sk.version;
    } else if (b.version !== sk.version) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(T, b.tex);
      this._unitTex[unit] = b.tex;
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texSubImage2D(T, 0, 0, 0, 4, n, gl.RGBA, gl.FLOAT, sk.boneMatrices);
      b.version = sk.version;
    } else {
      this.bindTex2D(unit, b.tex);
    }
  }

  applyPositionQuantUniforms(p, gg) {
    const gl = this.b.gl;
    if (!p || (p.uPosQuantScale === null && p.uPosQuantOffset === null)) return;
    const scale = gg && gg.posScale;
    const offset = gg && gg.posOffset;
    if (scale && offset) {
      if (p._pqScaleRef !== scale || !p._pqPacked) {
        if (p.uPosQuantScale !== null) gl.uniform3fv(p.uPosQuantScale, scale);
        if (p.uPosQuantOffset !== null) gl.uniform3fv(p.uPosQuantOffset, offset);
        p._pqScaleRef = scale;
        p._pqPacked = true;
      }
    } else if (p._pqPacked) {
      if (p.uPosQuantScale !== null) gl.uniform3f(p.uPosQuantScale, 1, 1, 1);
      if (p.uPosQuantOffset !== null) gl.uniform3f(p.uPosQuantOffset, 0, 0, 0);
      p._pqScaleRef = null;
      p._pqPacked = false;
    }
  }

  // ───────── geometría e instancias ─────────
  hasGeometry(g) {
    return this._geo.has(g);
  }

  getGeometry(g) {
    const gl = this.b.gl, r = this.b.renderer;
    let gg = this._geo.get(g);
    if (!gg) {
      const onDispose = () => {
        g.off('dispose', onDispose);
        if (this._geo.get(g) === gg) this.disposeGeometry(g);
      };
      gg = {
        geo: g, vao: gl.createVertexArray(), buffers: {}, indexBuf: null, indexAttr: null,
        indexed: false, indexType: 0, indexVersion: -1, count: 0, frame: -1, attrSig: '',
        posScale: null, posOffset: null, rawBytes: 0, gpuBytes: 0, onDispose,
      };
      this._geo.set(g, gg);
      r.info.memory.geometries++;
      g.on('dispose', onDispose);
    }
    if (gg.frame === r._frame) return gg;
    gg.frame = r._frame;
    this.bindVAO(gg.vao);
    const vCountHint = g.vertexCount || g.attributes.position?.count || 0;
    const govAllowsPack = !r.governor || r.governor.canSyncPackGeometry(vCountHint);
    const defaultVertCap = r.deviceTier === 'ultra-low' ? 20000 : (r.isMobile ? 48000 : 120000);
    const packEnabled = Boolean(r.gpuGeometryCompression) && isGeometryPackable(g) && (r.forceSyncGeometryPack === true || (govAllowsPack && vCountHint <= defaultVertCap));
    const ultraLow = r.deviceTier === 'ultra-low';
    let anyChanged = !gg.attrSig;
    let totalRaw = 0;
    let totalGpu = 0;
    for (const name in g.attributes) {
      const loc = LOC[name];
      if (loc === undefined) continue;
      const a = g.attributes[name];
      let b = gg.buffers[name];
      const attrChanged = !b || b.attr !== a || b.version !== a.version;
      if (attrChanged) {
        anyChanged = true;
        const packed = packAttributeForGpu(name, a, g, { enabled: packEnabled, ultraLow });
        const uploadArr = packed ? packed.array : a.array;
        const glType = packed ? packed.glType : glTypeForTypedArray(a.array);
        const normalized = packed ? packed.normalized : Boolean(a.normalized);
        if (!b) {
          b = gg.buffers[name] = {
            buf: gl.createBuffer(), attr: null, version: -1, itemSize: a.itemSize,
            glType, normalized, loc, rawBytes: 0, gpuBytes: 0,
          };
          gl.bindBuffer(gl.ARRAY_BUFFER, b.buf);
          gl.enableVertexAttribArray(loc);
          gl.vertexAttribPointer(loc, a.itemSize, glType, normalized, 0, 0);
        } else {
          gl.bindBuffer(gl.ARRAY_BUFFER, b.buf);
          if (b.itemSize !== a.itemSize || b.glType !== glType || b.normalized !== normalized) {
            gl.vertexAttribPointer(loc, a.itemSize, glType, normalized, 0, 0);
            b.itemSize = a.itemSize;
            b.glType = glType;
            b.normalized = normalized;
          }
        }
        gl.bufferData(gl.ARRAY_BUFFER, uploadArr, gl.STATIC_DRAW);
        b.attr = a;
        b.version = a.version;
        b.rawBytes = a.array?.byteLength || 0;
        b.gpuBytes = uploadArr?.byteLength || 0;
        if (name === 'position') {
          if (packed && packed.scale && packed.offset) {
            gg.posScale = packed.scale;
            gg.posOffset = packed.offset;
          } else {
            gg.posScale = null;
            gg.posOffset = null;
          }
        }
      }
      totalRaw += b.rawBytes || 0;
      totalGpu += b.gpuBytes || 0;
    }
    for (const name in gg.buffers) {
      if (!g.attributes[name]) {
        anyChanged = true;
        gl.disableVertexAttribArray(gg.buffers[name].loc);
        gl.deleteBuffer(gg.buffers[name].buf);
        delete gg.buffers[name];
      }
    }
    const ia = g.index;
    if (ia) {
      if (!gg.indexBuf) {
        gg.indexBuf = gl.createBuffer();
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gg.indexBuf);
      } else if (gg.indexAttr !== ia || gg.indexVersion !== ia.version) {
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gg.indexBuf);
      }
      if (gg.indexAttr !== ia || gg.indexVersion !== ia.version) {
        anyChanged = true;
        const vCount = g.vertexCount || g.attributes.position?.count || 0;
        const packedIdx = (r.gpuGeometryCompression && govAllowsPack && vCount <= defaultVertCap && vCount <= 65535)
          ? packIndexUint16(ia.array, vCount)
          : null;
        const uploadIdx = packedIdx ? packedIdx.array : ia.array;
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, uploadIdx, gl.STATIC_DRAW);
        gg.indexAttr = ia;
        gg.indexVersion = ia.version;
        gg.indexType = uploadIdx instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;
        gg.indexRawBytes = ia.array?.byteLength || 0;
        gg.indexGpuBytes = uploadIdx?.byteLength || 0;
      }
      if (!gg.indexed) anyChanged = true;
      gg.indexed = true; gg.count = ia.array.length;
      totalRaw += gg.indexRawBytes || 0;
      totalGpu += gg.indexGpuBytes || 0;
    } else {
      if (gg.indexBuf) {
        anyChanged = true;
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, null);
        gl.deleteBuffer(gg.indexBuf);
        gg.indexBuf = null;
        gg.indexAttr = null;
        gg.indexVersion = -1;
        gg.indexRawBytes = 0;
        gg.indexGpuBytes = 0;
      }
      if (gg.indexed) anyChanged = true;
      gg.indexed = false; gg.count = g.vertexCount;
    }
    if (anyChanged) {
      let sig = '';
      for (const name in gg.buffers) {
        const b = gg.buffers[name];
        sig += name + ':' + b.itemSize + ':' + b.glType + ':' + (b.normalized ? 1 : 0) + ';';
      }
      gg.attrSig = sig + '|' + (gg.indexed ? '1' : '0');
      const mem = r.info.memory;
      if (typeof mem.geometryBytesRaw === 'number') {
        mem.geometryBytesRaw += totalRaw - (gg.rawBytes || 0);
        mem.geometryBytesGpu += totalGpu - (gg.gpuBytes || 0);
      }
      gg.rawBytes = totalRaw;
      gg.gpuBytes = totalGpu;
    }
    return gg;
  }

  getWire(gg, g) {
    const gl = this.b.gl;
    let w = gg.wire;
    if (!w) {
      w = gg.wire = {
        vao: gl.createVertexArray(),
        buf: gl.createBuffer(),
        count: 0,
        indexType: gl.UNSIGNED_INT,
        version: -1,
        indexAttr: null,
        posAttr: null,
        attrs: '',
      };
    }
    const idx = g.index ? g.index.array : null;
    const pos = g.attributes.position;
    const version = g.index ? g.index.version : pos.version;
    const attrs = gg.attrSig;
    if (w.version !== version || w.indexAttr !== g.index || w.posAttr !== pos || w.attrs !== attrs) {
      const tris = Math.floor((idx ? idx.length : pos.count) / 3);
      const maxWireTris = getWireframeMaxTriangles(this.b.renderer);
      let lines;
      if (tris > maxWireTris) {
        // Guard against allocating multi-hundred-MB edge hash tables on huge meshes.
        lines = new Uint16Array(0);
        w.indexType = gl.UNSIGNED_SHORT;
      } else if (tris > 0) {
        const cap = tris * 3;
        let mask = 16;
        while (mask < cap * 2) mask <<= 1;
        mask -= 1;
        const buckets = new Int32Array(mask + 1);
        buckets.fill(-1);
        const edgeA = new Uint32Array(cap);
        const edgeB = new Uint32Array(cap);
        let edgeCount = 0;
        let maxIdx = 0;
        const addEdge = (u, v) => {
          if (u === v) return;
          const lo = u < v ? u : v;
          const hi = u < v ? v : u;
          let h = ((lo * 73856093) ^ (hi * 19349663)) & mask;
          while (true) {
            const ei = buckets[h];
            if (ei === -1) {
              buckets[h] = edgeCount;
              edgeA[edgeCount] = lo;
              edgeB[edgeCount] = hi;
              edgeCount++;
              if (hi > maxIdx) maxIdx = hi;
              return;
            }
            if (edgeA[ei] === lo && edgeB[ei] === hi) return;
            h = (h + 1) & mask;
          }
        };
        if (idx) {
          for (let t = 0; t < tris; t++) {
            const i = t * 3;
            const a = idx[i], b = idx[i + 1], c = idx[i + 2];
            addEdge(a, b);
            addEdge(b, c);
            addEdge(c, a);
          }
        } else {
          for (let t = 0; t < tris; t++) {
            const i = t * 3;
            addEdge(i, i + 1);
            addEdge(i + 1, i + 2);
            addEdge(i + 2, i);
          }
        }
        const useU16 = maxIdx <= 65535;
        lines = useU16 ? new Uint16Array(edgeCount * 2) : new Uint32Array(edgeCount * 2);
        for (let e = 0; e < edgeCount; e++) {
          lines[e * 2] = edgeA[e];
          lines[e * 2 + 1] = edgeB[e];
        }
        w.indexType = useU16 ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT;
      } else {
        lines = new Uint16Array(0);
        w.indexType = gl.UNSIGNED_SHORT;
      }
      this.bindVAO(w.vao);
      for (const k in LOC) {
        const b = gg.buffers[k];
        if (!b) {
          gl.disableVertexAttribArray(LOC[k]);
          continue;
        }
        gl.bindBuffer(gl.ARRAY_BUFFER, b.buf);
        gl.enableVertexAttribArray(b.loc);
        gl.vertexAttribPointer(b.loc, b.itemSize, b.glType || gl.FLOAT, Boolean(b.normalized), 0, 0);
      }
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, w.buf);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, lines, gl.STATIC_DRAW);
      w.count = lines.length;
      w.version = version;
      w.indexAttr = g.index;
      w.posAttr = pos;
      w.attrs = attrs;
    }
    return w;
  }

  disposeGeometry(g) {
    const gl = this.b.gl, gg = this._geo.get(g);
    if (!gg) return;
    if (gg.onDispose) g.off('dispose', gg.onDispose);
    for (const k in gg.buffers) gl.deleteBuffer(gg.buffers[k].buf);
    if (gg.indexBuf) gl.deleteBuffer(gg.indexBuf);
    if (gg.lodBuf) gl.deleteBuffer(gg.lodBuf);
    gl.deleteVertexArray(gg.vao);
    if (gg.wire) { gl.deleteBuffer(gg.wire.buf); gl.deleteVertexArray(gg.wire.vao); }
    if (this._vao === gg.vao) this._vao = null;
    if (gg.wire && this._vao === gg.wire.vao) this._vao = null;
    this._geo.delete(g);
    const mem = this.b.renderer.info.memory;
    mem.geometries--;
    if (typeof mem.geometryBytesRaw === 'number') {
      mem.geometryBytesRaw = Math.max(0, mem.geometryBytesRaw - (gg.rawBytes || 0));
      mem.geometryBytesGpu = Math.max(0, mem.geometryBytesGpu - (gg.gpuBytes || 0));
    }
  }

  bindInstancedVAO(vao, gg, buf, indexBuf) {
    const gl = this.b.gl;
    this.bindVAO(vao);
    for (const k in LOC) {
      const b = gg.buffers[k];
      if (!b) {
        gl.disableVertexAttribArray(LOC[k]);
        continue;
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, b.buf);
      gl.enableVertexAttribArray(b.loc);
      gl.vertexAttribPointer(b.loc, b.itemSize, b.glType || gl.FLOAT, Boolean(b.normalized), 0, 0);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuf || null);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    for (let i = 0; i < 4; i++) {
      gl.enableVertexAttribArray(INST + i);
      gl.vertexAttribPointer(INST + i, 4, gl.FLOAT, false, 64, i * 16);
      gl.vertexAttribDivisor(INST + i, 1);
    }
  }

  createInstanced(mesh, gg, attr) {
    const gl = this.b.gl, r = this.b.renderer;
    const ig = {
      vao: gl.createVertexArray(), wireVao: null, wireSig: '', buf: gl.createBuffer(),
      attr: null, version: -1, full: false, byteLength: attr.array.byteLength, attrSig: gg.attrSig, dead: false,
    };
    gl.bindBuffer(gl.ARRAY_BUFFER, ig.buf);
    gl.bufferData(gl.ARRAY_BUFFER, ig.byteLength, gl.DYNAMIC_DRAW);
    this.bindInstancedVAO(ig.vao, gg, ig.buf, gg.indexed ? gg.indexBuf : null);
    this._inst.set(mesh, ig);
    r.info.memory.instanceBuffers++;
    const geo = mesh.geometry;
    const free = () => {
      if (ig.dead) return; ig.dead = true;
      mesh.removeEventListener('dispose', free);
      geo.off('dispose', free);
      gl.deleteBuffer(ig.buf); gl.deleteVertexArray(ig.vao);
      if (ig.wireVao) gl.deleteVertexArray(ig.wireVao);
      if (this._vao === ig.vao || (ig.wireVao && this._vao === ig.wireVao)) this._vao = null;
      if (this._inst.get(mesh) === ig) this._inst.delete(mesh);
      r.info.memory.instanceBuffers--;
    };
    ig.free = free;
    mesh.addEventListener('dispose', free);
    geo.on('dispose', free);
    return ig;
  }

  ensureInstanced(mesh, gg, attr) {
    let ig = this._inst.get(mesh);
    if (!ig) return this.createInstanced(mesh, gg, attr);
    if (ig.attrSig !== gg.attrSig) {
      this.bindInstancedVAO(ig.vao, gg, ig.buf, gg.indexed ? gg.indexBuf : null);
      ig.attrSig = gg.attrSig;
      ig.wireSig = '';
    }
    return ig;
  }

  // ───────── texturas ─────────
  bindTexture(tex, unit) {
    const gl = this.b.gl, r = this.b.renderer;
    if (!tex) {
      if (!this._white) {
        this._white = gl.createTexture();
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, this._white);
        this._unitTex[unit] = this._white;
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      } else {
        this.bindTex2D(unit, this._white);
      }
      return;
    }
    if (tex.isShadowTexture) {
      this.bindTex2D(unit, tex.map.tex);
      return;
    }
    if (tex.isRenderTargetTexture) {
      const t = this.getTarget(tex.target, unit);
      this.applyTargetSampler(tex.target, t, unit);
      this.bindTex2D(unit, t.tex);
      return;
    }
    let t = this._tex.get(tex);
    if (!t) {
      const onDispose = () => {
        tex.off('dispose', onDispose);
        if (this._tex.get(tex) !== t) return;
        this.forgetTex(t.tex);
        gl.deleteTexture(t.tex); this._tex.delete(tex); r.info.memory.textures--;
      };
      t = { tex: gl.createTexture(), version: -1, loaded: false, srgb: null, w: 0, h: 0, compressed: false, mipLen: 0, minFilterMode: null, onDispose };
      this._tex.set(tex, t);
      r.info.memory.textures++;
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, t.tex);
      this._unitTex[unit] = t.tex;
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, WHITE_1PX);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      tex.on('dispose', onDispose);
    }
    const srgb = r._colorSpace === 'srgb' && tex.colorSpace === 'srgb';
    if ((t.version !== tex.version || !t.loaded || t.srgb !== srgb) && tex.isReady()) {
      const canDeferUpload = Boolean(
        !t.loaded &&
        !r._rt &&
        !r._lockedCaptureSize &&
        !(this.b && this.b._glCapture) &&
        (r._frame || 0) > 3 &&
        !tex.isEnvironment &&
        !tex._dirtyRect &&
        !tex.userData?.isPaintTexture &&
        typeof r.canUploadThisFrame === 'function'
      );
      if (canDeferUpload && !r.canUploadThisFrame()) {
        this.bindTex2D(unit, t.tex);
        return;
      }
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, t.tex);
      this._unitTex[unit] = t.tex;
      this.uploadTexture(tex, t, srgb);
      if (canDeferUpload && typeof r.recordFrameUpload === 'function') {
        r.recordFrameUpload();
      }
    } else {
      this.bindTex2D(unit, t.tex);
    }
  }

  uploadTexture(tex, t, srgb) {
    const gl = this.b.gl, T = gl.TEXTURE_2D;
    const dirty = tex._dirtyRect;
    if (
      dirty &&
      t.loaded &&
      t.srgb === srgb &&
      !t.compressed &&
      !tex.compressed &&
      !tex.flipY &&
      tex.mipmaps &&
      tex.mipmaps.length === 1 &&
      !(tex.mipmaps[0].halfData instanceof Uint16Array) &&
      t.mipLen === 1 &&
      t.w === tex.mipmaps[0].width &&
      t.h === tex.mipmaps[0].height
    ) {
      const mip = tex.mipmaps[0];
      const rx = Math.max(0, Math.min(mip.width - 1, dirty.minX | 0));
      const ry = Math.max(0, Math.min(mip.height - 1, dirty.minY | 0));
      const rx1 = Math.max(rx, Math.min(mip.width - 1, dirty.maxX | 0));
      const ry1 = Math.max(ry, Math.min(mip.height - 1, dirty.maxY | 0));
      const rw = rx1 - rx + 1;
      const rh = ry1 - ry + 1;

      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_ROW_LENGTH, mip.width);
      gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, rx);
      gl.pixelStorei(gl.UNPACK_SKIP_ROWS, ry);
      gl.texSubImage2D(T, 0, rx, ry, rw, rh, gl.RGBA, gl.UNSIGNED_BYTE, mip.data);
      gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0);
      gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0);
      gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);

      let min;
      let nextMode;
      if (tex._deferMipmaps) {
        min = tex.minFilter === 'nearest' ? gl.NEAREST : gl.LINEAR;
        nextMode = `defer:${min}`;
        if (t.minFilterMode !== nextMode) {
          gl.texParameteri(T, gl.TEXTURE_MAX_LEVEL, 0);
          gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, min);
          t.minFilterMode = nextMode;
        }
      } else if (tex.minFilter === 'linear-mipmap') {
        gl.texParameteri(T, gl.TEXTURE_MAX_LEVEL, 1000);
        gl.generateMipmap(T);
        min = gl.LINEAR_MIPMAP_LINEAR;
        gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, min);
        t.minFilterMode = 'mipmap';
      } else {
        min = tex.minFilter === 'nearest' ? gl.NEAREST : gl.LINEAR;
        nextMode = `flat:${min}`;
        if (t.minFilterMode !== nextMode) {
          gl.texParameteri(T, gl.TEXTURE_MAX_LEVEL, 0);
          gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, min);
          t.minFilterMode = nextMode;
        }
      }
      t.version = tex.version;
      tex._dirtyRect = null;
      return;
    }

    const wrap = { repeat: gl.REPEAT, clamp: gl.CLAMP_TO_EDGE, mirror: gl.MIRRORED_REPEAT };
    gl.texParameteri(T, gl.TEXTURE_WRAP_S, wrap[tex.wrapS] || gl.REPEAT);
    gl.texParameteri(T, gl.TEXTURE_WRAP_T, wrap[tex.wrapT] || gl.REPEAT);
    gl.texParameteri(T, gl.TEXTURE_MAG_FILTER, tex.magFilter === 'nearest' ? gl.NEAREST : gl.LINEAR);

    const r = this.b.renderer;
    const maxDim = typeof r._getMaxTextureDim === 'function' ? r._getMaxTextureDim() : 0;
    const allowDownscale =
      maxDim >= 64 &&
      !tex.compressed &&
      !tex.isEnvironment &&
      !tex._dirtyRect &&
      !tex._deferMipmaps &&
      !tex.userData?.isPaintTexture &&
      !tex.userData?.noDownscale;

    let min = gl.LINEAR;
    if (tex.mipmaps && tex.mipmaps.length > 0) {
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, tex.compressed ? false : tex.flipY);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      let uploadedW = tex.mipmaps[0].width;
      let uploadedH = tex.mipmaps[0].height;
      let uploadedMips = tex.mipmaps.length;

      if (tex.compressed) {
        const fmt = (srgb && tex.srgbFormat) ? tex.srgbFormat : tex.format;
        for (let level = 0; level < tex.mipmaps.length; level++) {
          const mip = tex.mipmaps[level];
          gl.compressedTexImage2D(T, level, fmt, mip.width, mip.height, 0, mip.data);
        }
      } else if (!srgb && tex.mipmaps.every((m) => m.halfData instanceof Uint16Array)) {
        for (let level = 0; level < tex.mipmaps.length; level++) {
          const mip = tex.mipmaps[level];
          gl.texImage2D(T, level, gl.RGBA16F, mip.width, mip.height, 0, gl.RGBA, gl.HALF_FLOAT, mip.halfData);
        }
      } else {
        const fmt = srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8;
        const mip0 = tex.mipmaps[0];
        const scaled = (allowDownscale && mip0.data && (mip0.width > maxDim || mip0.height > maxDim))
          ? downscaleRgbaMip0(mip0.data, mip0.width, mip0.height, maxDim)
          : null;
        if (scaled) {
          gl.texImage2D(T, 0, fmt, scaled.width, scaled.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, scaled.data);
          uploadedW = scaled.width;
          uploadedH = scaled.height;
          uploadedMips = 1;
        } else {
          for (let level = 0; level < tex.mipmaps.length; level++) {
            const mip = tex.mipmaps[level];
            gl.texImage2D(T, level, fmt, mip.width, mip.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, mip.data);
          }
        }
      }
      const lowTierMip = r._quality === 'low' || r.deviceTier === 'ultra-low';
      const mipFilter = (lowTierMip && gl.LINEAR_MIPMAP_NEAREST) ? gl.LINEAR_MIPMAP_NEAREST : gl.LINEAR_MIPMAP_LINEAR;
      gl.texParameteri(T, gl.TEXTURE_BASE_LEVEL, 0);
      if (uploadedMips > 1) {
        gl.texParameteri(T, gl.TEXTURE_MAX_LEVEL, uploadedMips - 1);
        min = tex.minFilter === 'nearest' ? gl.NEAREST : tex.minFilter === 'linear' ? gl.LINEAR : mipFilter;
      } else if (!tex.compressed && !tex._deferMipmaps && tex.minFilter === 'linear-mipmap') {
        if (this._mipGenFrame !== r._frame) {
          this._mipGenFrame = r._frame;
          this._mipGensInFrame = 0;
        }
        const isLive = !r._rt && !r._lockedCaptureSize && !(this.b && this.b._glCapture);
        const deferNow = Boolean(
          isLive &&
          ((r.interacting && (r.isMobile || r.deviceTier === 'low' || r.deviceTier === 'ultra-low' || (r.governor && r.governor.level >= 2))) ||
           this._mipGensInFrame >= 1)
        );
        if (deferNow) {
          gl.texParameteri(T, gl.TEXTURE_MAX_LEVEL, 0);
          min = gl.LINEAR;
          this._queueDeferredMip(tex, t, mipFilter);
        } else {
          gl.texParameteri(T, gl.TEXTURE_MAX_LEVEL, 1000);
          gl.generateMipmap(T);
          this._mipGensInFrame++;
          min = mipFilter;
        }
      } else {
        gl.texParameteri(T, gl.TEXTURE_MAX_LEVEL, 0);
        min = tex.minFilter === 'nearest' ? gl.NEAREST : gl.LINEAR;
      }
      t.w = uploadedW;
      t.h = uploadedH;
      t.compressed = Boolean(tex.compressed);
      t.mipLen = uploadedMips;
    } else {
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, tex.flipY);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      let uploadSource = tex.image;
      let upW = tex.image?.naturalWidth || tex.image?.videoWidth || tex.image?.width || 0;
      let upH = tex.image?.naturalHeight || tex.image?.videoHeight || tex.image?.height || 0;
      if (allowDownscale && uploadSource && (upW > maxDim || upH > maxDim)) {
        const scaled = downscaleImageSource(uploadSource, upW, upH, maxDim);
        if (scaled) {
          uploadSource = scaled.canvas || scaled.source;
          upW = scaled.width;
          upH = scaled.height;
        }
      }
      gl.texImage2D(T, 0, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, uploadSource);
      gl.texParameteri(T, gl.TEXTURE_BASE_LEVEL, 0);
      const lowTierMip = r._quality === 'low' || r.deviceTier === 'ultra-low';
      const mipFilter = (lowTierMip && gl.LINEAR_MIPMAP_NEAREST) ? gl.LINEAR_MIPMAP_NEAREST : gl.LINEAR_MIPMAP_LINEAR;
      if (tex.minFilter === 'nearest') {
        gl.texParameteri(T, gl.TEXTURE_MAX_LEVEL, 0);
        min = gl.NEAREST;
      } else if (tex.minFilter === 'linear-mipmap') {
        if (this._mipGenFrame !== r._frame) {
          this._mipGenFrame = r._frame;
          this._mipGensInFrame = 0;
        }
        const isLive = !r._rt && !r._lockedCaptureSize && !(this.b && this.b._glCapture);
        const deferNow = Boolean(
          isLive &&
          ((r.interacting && (r.isMobile || r.deviceTier === 'low' || r.deviceTier === 'ultra-low' || (r.governor && r.governor.level >= 2))) ||
           this._mipGensInFrame >= 1)
        );
        if (deferNow) {
          gl.texParameteri(T, gl.TEXTURE_MAX_LEVEL, 0);
          min = gl.LINEAR;
          this._queueDeferredMip(tex, t, mipFilter);
        } else {
          gl.texParameteri(T, gl.TEXTURE_MAX_LEVEL, 1000);
          gl.generateMipmap(T);
          this._mipGensInFrame++;
          min = mipFilter;
        }
      } else {
        gl.texParameteri(T, gl.TEXTURE_MAX_LEVEL, 0);
      }
      t.w = upW;
      t.h = upH;
      t.compressed = false;
      t.mipLen = 0;
    }

    gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, min);
    t.minFilterMode = null;
    const lowTier = r._quality === 'low' || r.deviceTier === 'ultra-low';
    const anisoVal = !lowTier && this.b._maxAniso > 1 ? this.b._maxAniso : 0;
    if (this.b._aniso && min === gl.LINEAR_MIPMAP_LINEAR && anisoVal > 1) {
      gl.texParameterf(T, this.b._aniso.TEXTURE_MAX_ANISOTROPY_EXT, anisoVal);
    }
    t.version = tex.version; t.loaded = true; t.srgb = srgb;
    tex._dirtyRect = null;
  }

  _queueDeferredMip(tex, t, mipFilter) {
    if (!this._deferredMipQueue) this._deferredMipQueue = [];
    if (t._mipQueued) return;
    t._mipQueued = true;
    this._deferredMipQueue.push({ tex, t, mipFilter });
  }

  flushDeferredMipmaps(budgetCount = 2) {
    const q = this._deferredMipQueue;
    if (!q || q.length === 0) return 0;
    const gl = this.b.gl;
    const r = this.b.renderer;
    const T = gl.TEXTURE_2D;
    const lowTier = r._quality === 'low' || r.deviceTier === 'ultra-low';
    const anisoVal = !lowTier && this.b._maxAniso > 1 ? this.b._maxAniso : 0;
    let done = 0;
    while (q.length > 0 && done < budgetCount) {
      const entry = q.shift();
      const { tex, t, mipFilter } = entry;
      t._mipQueued = false;
      if (this._tex.get(tex) !== t || !t.loaded || !t.tex || t.compressed || tex._deferMipmaps) continue;
      if (tex.minFilter !== 'linear-mipmap') continue;
      this.bindTex2D(0, t.tex);
      gl.texParameteri(T, gl.TEXTURE_MAX_LEVEL, 1000);
      gl.generateMipmap(T);
      gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, mipFilter);
      t.minFilterMode = 'mipmap';
      if (this.b._aniso && mipFilter === gl.LINEAR_MIPMAP_LINEAR && anisoVal > 1) {
        gl.texParameterf(T, this.b._aniso.TEXTURE_MAX_ANISOTROPY_EXT, anisoVal);
      }
      done++;
    }
    return done;
  }

  disposeAll() {
    const gl = this.b.gl;
    this.disposeCaptureBuffers();
    if (this._deferredMipQueue) this._deferredMipQueue.length = 0;
    if (this._white) { gl.deleteTexture(this._white); this._white = null; }
    for (const rt of [...this._targetList]) this.disposeTarget(rt);
    for (const l of [...this._shadows.keys()]) this.disposeShadowMap(l);
  }
}
