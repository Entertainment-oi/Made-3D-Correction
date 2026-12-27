import { Program } from './GL2Program.js';

const COMP_VERT = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}
`;

const BRIGHT_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform float uThreshold;
uniform float uIsSrgb;
out vec4 fragColor;
vec3 s2l(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(c / 12.92, pow(max((c + 0.055) / 1.055, vec3(0.0)), vec3(2.4)), step(0.04045, c));
}
void main() {
  vec3 c = texture(uTex, vUv).rgb;
  if (uIsSrgb > 0.5) c = s2l(c);
  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float thr = max(0.05, uThreshold * uThreshold);
  float knee = max(0.08, thr * 0.6);
  float soft = clamp((lum - thr + knee) / (2.0 * knee), 0.0, 1.0);
  float contrib = max(lum - thr, soft * soft * knee) / max(lum, 1e-4);
  fragColor = vec4(c * clamp(contrib, 0.0, 4.0), 1.0);
}
`;

const BLUR_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uDir;
out vec4 fragColor;
void main() {
  vec3 sum = texture(uTex, vUv).rgb * 0.227027;
  sum += texture(uTex, vUv + uDir * 1.384615).rgb * 0.316216;
  sum += texture(uTex, vUv - uDir * 1.384615).rgb * 0.316216;
  sum += texture(uTex, vUv + uDir * 3.230769).rgb * 0.070270;
  sum += texture(uTex, vUv - uDir * 3.230769).rgb * 0.070270;
  fragColor = vec4(sum, 1.0);
}
`;

// Single-pass Qualcomm GSR / AMD FSR1-lite inspired Edge-Directed Super-Resolution + Anti-Aliasing + CAS.
// Reads from a small fast internal FBO and reconstructs smooth diagonal edges straight onto a crisp display canvas.
const CAS_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uTexelSize;
uniform float uSharpness;
uniform float uUpscale;
uniform float uFoveated;
uniform float uIsSrgb;
out vec4 fragColor;

vec3 l2s(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
vec3 s2l(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(c / 12.92, pow(max((c + 0.055) / 1.055, vec3(0.0)), vec3(2.4)), step(0.04045, c));
}
float luma(vec3 c) {
  return dot(c, vec3(0.299, 0.587, 0.114));
}
vec3 fetchPerceptual(vec2 uv) {
  vec3 c = texture(uTex, clamp(uv, vec2(0.001), vec2(0.999))).rgb;
  return uIsSrgb > 0.5 ? c : l2s(c);
}

void main() {
  vec2 cUv = clamp(vUv, vec2(0.001), vec2(0.999));
  vec3 c = fetchPerceptual(cUv);
  if (uSharpness <= 0.01 && uUpscale <= 0.5) {
    fragColor = vec4(uIsSrgb > 0.5 ? c : s2l(c), 1.0);
    return;
  }

  float radialDist = length((cUv - 0.5) * vec2(1.0, 0.92)) * 1.414;
  float foveaMask = clamp(uFoveated, 0.0, 1.0) * smoothstep(0.46, 0.98, radialDist);

  vec2 t = uTexelSize;
  vec3 n  = fetchPerceptual(cUv + vec2(0.0,  t.y));
  vec3 s  = fetchPerceptual(cUv - vec2(0.0,  t.y));
  vec3 e  = fetchPerceptual(cUv + vec2(t.x,  0.0));
  vec3 w  = fetchPerceptual(cUv - vec2(t.x,  0.0));

  vec3 mn = min(min(min(n, s), min(e, w)), c);
  vec3 mx = max(max(max(n, s), max(e, w)), c);

  vec3 recon = c;
  bool allowEdgeAA = uUpscale > 0.5 && !(uFoveated > 0.35 && radialDist > 0.72);
  if (allowEdgeAA) {
    // True sub-pixel 2x2 edge-directed reconstruction (replaces blurry bilinear upscale before AA/CAS)
    vec2 srcSize = vec2(1.0) / max(uTexelSize, vec2(1e-6));
    vec2 halfT = uTexelSize * 0.5;
    vec2 lo = halfT;
    vec2 hi = vec2(1.0) - halfT;
    vec2 pos = cUv * srcSize - 0.5;
    vec2 base = floor(pos);
    vec2 f = clamp(pos - base, 0.0, 1.0);
    vec2 tc = (base + 0.5) * uTexelSize;
    vec3 tl = fetchPerceptual(clamp(tc, lo, hi));
    vec3 tr = fetchPerceptual(clamp(tc + vec2(uTexelSize.x, 0.0), lo, hi));
    vec3 bl = fetchPerceptual(clamp(tc + vec2(0.0, uTexelSize.y), lo, hi));
    vec3 br = fetchPerceptual(clamp(tc + uTexelSize, lo, hi));
    float lTL = luma(tl), lTR = luma(tr), lBL = luma(bl), lBR = luma(br);
    float gx = (lTR + lBR) - (lTL + lBL);
    float gy = (lBL + lBR) - (lTL + lTR);
    float gLen = sqrt(gx * gx + gy * gy);
    float edgeConf = smoothstep(0.03, 0.22, gLen) * (1.0 - foveaMask * 0.45);
    if (edgeConf > 0.001) {
      vec2 gradDir = vec2(gx, gy) / max(gLen, 1e-4);
      float proj = dot(f - 0.5, gradDir);
      vec2 fw = clamp(f + gradDir * (proj * 1.65 * edgeConf), 0.0, 1.0);
      vec3 qMin = min(min(tl, tr), min(bl, br));
      vec3 qMax = max(max(tl, tr), max(bl, br));
      recon = clamp(mix(mix(tl, tr, fw.x), mix(bl, br, fw.x), fw.y), qMin, qMax);
      mn = min(mn, qMin);
      mx = max(mx, qMax);
    }

    // Fast cross-contrast gate: skip 8 extra taps + pow() on flat sky/floor/background pixels
    vec3 crossSpan = mx - mn;
    float crossContrast = max(crossSpan.r, max(crossSpan.g, crossSpan.b));
    if (crossContrast >= 0.025) {
      // Diagonal neighborhood for directional edge-aligned anti-aliasing (eliminates staircase blocks)
      vec3 nw = fetchPerceptual(cUv + vec2(-t.x,  t.y));
      vec3 ne = fetchPerceptual(cUv + vec2( t.x,  t.y));
      vec3 sw = fetchPerceptual(cUv + vec2(-t.x, -t.y));
      vec3 se = fetchPerceptual(cUv + vec2( t.x, -t.y));

      float lC = luma(c);
      float lNW = luma(nw), lNE = luma(ne), lSW = luma(sw), lSE = luma(se);
      float lMin = min(lC, min(min(lNW, lNE), min(lSW, lSE)));
      float lMax = max(lC, max(max(lNW, lNE), max(lSW, lSE)));
      float lRange = lMax - lMin;

      if (lRange >= 0.045) {
        // Smooth along the dominant edge tangent (FXAA-lite directional blur only on high-contrast steps)
        vec2 dir;
        dir.x = -((lNW + lNE) - (lSW + lSE));
        dir.y =  ((lNW + lSW) - (lNE + lSE));
        float dirReduce = max((lNW + lNE + lSW + lSE) * 0.03125, 0.0078125);
        float rcpDirMin = 1.0 / (min(abs(dir.x), abs(dir.y)) + dirReduce);
        dir = clamp(dir * rcpDirMin, vec2(-3.0), vec2(3.0)) * t;

        vec3 a = 0.5 * (fetchPerceptual(cUv + dir * -0.1667) + fetchPerceptual(cUv + dir * 0.1667));
        vec3 b = a * 0.5 + 0.25 * (fetchPerceptual(cUv + dir * -0.5) + fetchPerceptual(cUv + dir * 0.5));
        float lB = luma(b);
        vec3 aaCol = (lB < lMin || lB > lMax) ? a : b;
        float edgeMask = smoothstep(0.045, 0.16, lRange) * (1.0 - foveaMask * 0.45);
        recon = mix(c, aaCol, edgeMask * 0.85);
      }
      mn = min(mn, min(min(nw, ne), min(sw, se)));
      mx = max(mx, max(max(nw, ne), max(sw, se)));
    }
  }

  // Anti-ringing FidelityFX CAS sharpening pass for crisp restored micro-detail
  // Foveated mode keeps full sharpness at center focus and relaxes outer periphery.
  float sh = clamp(uSharpness * mix(1.0, 0.40, foveaMask), 0.0, 1.0);
  if (sh > 0.01) {
    vec3 amp = sqrt(clamp(min(mn, 1.0 - mx) / max(mx, vec3(1e-4)), 0.0, 1.0));
    float peak = -1.0 / mix(7.2, 4.4, sh);
    vec3 weight = amp * peak;
    vec3 sharp = (recon + (n + s + e + w) * weight) / max(1.0 + 4.0 * weight, vec3(0.18));
    recon = clamp(sharp, mn, mx);
  }

  fragColor = vec4(uIsSrgb > 0.5 ? recon : s2l(recon), 1.0);
}
`;

// Fast Edge-Directed Sub-Pixel Spatial Reconstructor (Snapdragon GSR1 + FSR1 EASU/RCAS-lite).
// Performs exact 2x2 cell gradient reconstruction aligned perpendicular to edges (eliminating
// blurry diagonal staircases) followed by normalized anti-ringing RCAS micro-contrast.
// Flat pixels early-out after only 4 fetches; runs in a single pass straight to backbuffer.
const GSR_FAST_FRAG = `#version 300 es
precision mediump float;
in highp vec2 vUv;
uniform sampler2D uTex;
uniform highp vec2 uTexelSize;
uniform float uSharpness;
uniform float uFoveated;
uniform float uDoEdgeRecon;
out vec4 fragColor;

float fastLuma(vec3 c) {
  return dot(c, vec3(0.299, 0.587, 0.114));
}

void main() {
  highp vec2 uv = clamp(vUv, vec2(0.001), vec2(0.999));
  highp vec2 t = uTexelSize;
  highp vec2 halfT = t * 0.5;
  highp vec2 lo = halfT;
  highp vec2 hi = vec2(1.0) - halfT;

  vec2 dc = uv - 0.5;
  float r2 = dot(dc, dc) * 4.0;
  float fovea = clamp(uFoveated, 0.0, 1.0) * smoothstep(0.28, 1.15, r2);
  float sh = clamp(uSharpness * (1.0 - fovea * 0.55), 0.0, 1.0);

  vec3 baseCol;
  vec3 mn;
  vec3 mx;
  if (uDoEdgeRecon > 0.5) {
    highp vec2 srcSize = vec2(1.0) / max(t, vec2(1e-6));
    highp vec2 pos = uv * srcSize - 0.5;
    highp vec2 base = floor(pos);
    vec2 f = clamp(pos - base, 0.0, 1.0);
    highp vec2 tc = (base + 0.5) * t;

    vec3 tl = texture(uTex, clamp(tc, lo, hi)).rgb;
    vec3 tr = texture(uTex, clamp(tc + vec2(t.x, 0.0), lo, hi)).rgb;
    vec3 bl = texture(uTex, clamp(tc + vec2(0.0, t.y), lo, hi)).rgb;
    vec3 br = texture(uTex, clamp(tc + t, lo, hi)).rgb;

    mn = min(min(tl, tr), min(bl, br));
    mx = max(max(tl, tr), max(bl, br));

    float lTL = fastLuma(tl), lTR = fastLuma(tr), lBL = fastLuma(bl), lBR = fastLuma(br);
    float gx = (lTR + lBR) - (lTL + lBL);
    float gy = (lBL + lBR) - (lTL + lTR);
    float gLen2 = gx * gx + gy * gy;
    float edgeConf = smoothstep(0.000625, 0.04, gLen2) * (1.0 - fovea * 0.50);

    vec2 fw = f;
    if (edgeConf > 0.001) {
      // inversesqrt avoids a slow scalar sqrt+div per pixel on low-end Mali/Adreno/PowerVR GPUs
      vec2 gradDir = vec2(gx, gy) * inversesqrt(max(gLen2, 1e-4));
      float proj = dot(f - 0.5, gradDir);
      fw = clamp(f + gradDir * (proj * (1.75 * edgeConf)), 0.0, 1.0);
    }
    baseCol = clamp(mix(mix(tl, tr, fw.x), mix(bl, br, fw.x), fw.y), mn, mx);

    // Early-out at 4 fetches on flat areas AND far foveated outer corners (huge mobile bandwidth win!)
    float qRange = max(mx.r - mn.r, max(mx.g - mn.g, mx.b - mn.b));
    if (qRange < 0.015 || sh <= 0.01 || fovea > 0.58) {
      fragColor = vec4(baseCol, 1.0);
      return;
    }
  } else {
    baseCol = texture(uTex, uv).rgb;
    mn = baseCol;
    mx = baseCol;
    if (sh <= 0.01 || fovea > 0.58) {
      fragColor = vec4(baseCol, 1.0);
      return;
    }
  }

  // Normalized RCAS-inspired anti-ringing sharpening across outer cross neighbors
  vec3 n = texture(uTex, clamp(uv + vec2(0.0,  t.y), lo, hi)).rgb;
  vec3 s = texture(uTex, clamp(uv - vec2(0.0,  t.y), lo, hi)).rgb;
  vec3 e = texture(uTex, clamp(uv + vec2(t.x,  0.0), lo, hi)).rgb;
  vec3 w = texture(uTex, clamp(uv - vec2(t.x,  0.0), lo, hi)).rgb;

  mn = min(mn, min(min(n, s), min(e, w)));
  mx = max(mx, max(max(n, s), max(e, w)));

  float lC = fastLuma(baseCol);
  float lMin = min(min(min(fastLuma(n), fastLuma(s)), min(fastLuma(e), fastLuma(w))), lC);
  float lMax = max(max(max(fastLuma(n), fastLuma(s)), max(fastLuma(e), fastLuma(w))), lC);
  float lRange = lMax - lMin;
  float edgeGain = smoothstep(0.012, 0.14, lRange);
  float peak = -(0.10 + 0.11 * sh) * edgeGain;
  float denom = max(1.0 + 4.0 * peak, 0.22);
  vec3 sharp = (baseCol + (n + s + e + w) * peak) / denom;

  fragColor = vec4(clamp(sharp, mn, mx), 1.0);
}
`;

// Temporal Super-Resolution accumulation shader (FSR2 / TSR-lite).
// 1) Reconstructs current low-res frame with sub-pixel edge-directed interpolation.
// 2) Reprojects display-res history via uReprojMatrix + depth buffer using a 5-tap sharpened
//    Catmull-Rom filter (eliminates cumulative bilinear TAA blur during camera orbit!).
// 3) Velocity weighting + 5-tap neighborhood clamping prevent ghosting/smearing.
const TAA_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uCurTex;
uniform sampler2D uHistTex;
uniform sampler2D uDepthTex;
uniform vec2 uCurTexelSize;
uniform vec2 uHistTexelSize;
uniform mat4 uReprojMatrix;
uniform float uBlend;
uniform float uHasDepth;
uniform float uReprojValid;
uniform float uCurIsLowRes;
out vec4 fragColor;

float fastLuma(vec3 c) {
  return dot(c, vec3(0.299, 0.587, 0.114));
}

vec3 sampleEdgeRecon(sampler2D tex, vec2 uv, vec2 t) {
  vec2 halfT = t * 0.5;
  vec2 lo = halfT;
  vec2 hi = vec2(1.0) - halfT;
  vec2 srcSize = vec2(1.0) / max(t, vec2(1e-6));
  vec2 pos = uv * srcSize - 0.5;
  vec2 base = floor(pos);
  vec2 f = clamp(pos - base, 0.0, 1.0);
  vec2 tc = (base + 0.5) * t;
  vec3 tl = texture(tex, clamp(tc, lo, hi)).rgb;
  vec3 tr = texture(tex, clamp(tc + vec2(t.x, 0.0), lo, hi)).rgb;
  vec3 bl = texture(tex, clamp(tc + vec2(0.0, t.y), lo, hi)).rgb;
  vec3 br = texture(tex, clamp(tc + t, lo, hi)).rgb;
  float lTL = fastLuma(tl), lTR = fastLuma(tr), lBL = fastLuma(bl), lBR = fastLuma(br);
  float gx = (lTR + lBR) - (lTL + lBL);
  float gy = (lBL + lBR) - (lTL + lTR);
  float gLen = sqrt(gx * gx + gy * gy);
  float edgeConf = smoothstep(0.03, 0.20, gLen);
  vec2 fw = f;
  if (edgeConf > 0.001) {
    vec2 gradDir = vec2(gx, gy) / max(gLen, 1e-4);
    float proj = dot(f - 0.5, gradDir);
    fw = clamp(f + gradDir * (proj * 1.55 * edgeConf), 0.0, 1.0);
  }
  vec3 qMin = min(min(tl, tr), min(bl, br));
  vec3 qMax = max(max(tl, tr), max(bl, br));
  return clamp(mix(mix(tl, tr, fw.x), mix(bl, br, fw.x), fw.y), qMin, qMax);
}

vec3 sampleCatmullRom5(sampler2D tex, vec2 uv, vec2 t) {
  vec2 invT = vec2(1.0) / max(t, vec2(1e-6));
  vec2 p = uv * invT;
  vec2 tc1 = floor(p - 0.5) + 0.5;
  vec2 f = p - tc1;
  vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f));
  vec2 w1 = 1.0 + f * f * (-2.5 + 1.5 * f);
  vec2 w2 = f * (0.5 + f * (2.0 - 1.5 * f));
  vec2 w3 = f * f * (-0.5 + 0.5 * f);
  vec2 w12 = w1 + w2;
  vec2 offset12 = w2 / max(w12, vec2(1e-5));
  vec2 tc0 = (tc1 - 1.0) * t;
  vec2 tc3 = (tc1 + 2.0) * t;
  vec2 tc12 = (tc1 + offset12) * t;
  vec2 lo = t * 0.5;
  vec2 hi = vec2(1.0) - lo;
  float c0 = w12.x * w0.y;
  float c1 = w0.x * w12.y;
  float c2 = w12.x * w12.y;
  float c3 = w3.x * w12.y;
  float c4 = w12.x * w3.y;
  float norm = c0 + c1 + c2 + c3 + c4;
  vec3 s = texture(tex, clamp(vec2(tc12.x, tc0.y), lo, hi)).rgb * c0
         + texture(tex, clamp(vec2(tc0.x, tc12.y), lo, hi)).rgb * c1
         + texture(tex, clamp(vec2(tc12.x, tc12.y), lo, hi)).rgb * c2
         + texture(tex, clamp(vec2(tc3.x, tc12.y), lo, hi)).rgb * c3
         + texture(tex, clamp(vec2(tc12.x, tc3.y), lo, hi)).rgb * c4;
  return max(s / max(norm, 1e-4), vec3(0.0));
}

void main() {
  vec2 uv = clamp(vUv, vec2(0.001), vec2(0.999));
  vec3 cur = uCurIsLowRes > 0.5 ? sampleEdgeRecon(uCurTex, uv, uCurTexelSize) : texture(uCurTex, uv).rgb;
  if (uBlend >= 0.999) {
    fragColor = vec4(cur, 1.0);
    return;
  }

  vec2 histUv = uv;
  float blend = uBlend;
  bool useCatmull = false;
  if (uReprojValid > 0.5 && uHasDepth > 0.5) {
    float rawD = texture(uDepthTex, uv).r;
    float z = rawD >= 0.9999 ? 0.9995 : rawD;
    vec4 prevClip = uReprojMatrix * vec4(uv * 2.0 - 1.0, z * 2.0 - 1.0, 1.0);
    if (prevClip.w <= 1e-5) {
      fragColor = vec4(cur, 1.0);
      return;
    }
    histUv = (prevClip.xy / prevClip.w) * 0.5 + 0.5;
    if (histUv.x < 0.002 || histUv.x > 0.998 || histUv.y < 0.002 || histUv.y > 0.998) {
      fragColor = vec4(cur, 1.0);
      return;
    }
    float speed = length(uv - histUv);
    blend = clamp(uBlend + speed * 4.5, uBlend, 0.85);
    useCatmull = true;
  }

  vec2 t = uCurTexelSize;
  vec3 n = texture(uCurTex, clamp(uv + vec2(0.0,  t.y), vec2(0.001), vec2(0.999))).rgb;
  vec3 s = texture(uCurTex, clamp(uv - vec2(0.0,  t.y), vec2(0.001), vec2(0.999))).rgb;
  vec3 e = texture(uCurTex, clamp(uv + vec2(t.x,  0.0), vec2(0.001), vec2(0.999))).rgb;
  vec3 w = texture(uCurTex, clamp(uv - vec2(t.x,  0.0), vec2(0.001), vec2(0.999))).rgb;
  vec3 mn = min(cur, min(min(n, s), min(e, w)));
  vec3 mx = max(cur, max(max(n, s), max(e, w)));
  vec3 histRaw = useCatmull
    ? sampleCatmullRom5(uHistTex, histUv, uHistTexelSize)
    : texture(uHistTex, histUv).rgb;
  vec3 hist = clamp(histRaw, mn, mx);
  fragColor = vec4(mix(hist, cur, clamp(blend, 0.05, 1.0)), 1.0);
}
`;

const COMP_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;

uniform sampler2D uColorTex;
uniform sampler2D uDepthTex;
uniform sampler2D uBloomTex;

uniform vec2 uTexelSize;
uniform float uHasDepth;
uniform float uHasBloom;
uniform float uIsSrgb;
uniform float uNear;
uniform float uFar;
uniform float uTime;

// Color grading
uniform float uExposure;
uniform float uGamma;
uniform float uBrightness;
uniform float uContrast;
uniform float uHueRad;
uniform float uSaturation;
uniform float uValue;
uniform float uWarmth;
uniform vec3 uTintColor;
uniform float uTintStrength;
uniform float uInvert;

// Effects
uniform float uBlurSize;
uniform float uBloomStrength;
uniform vec3 uBloomTint;
uniform float uDofFocus;
uniform float uDofAperture;
uniform float uDofRange;
uniform float uMistStart;
uniform float uMistFalloff;
uniform float uMistStrength;
uniform vec3 uMistColor;
uniform float uChromatic;
uniform float uVignetteAmount;
uniform float uVignetteSoftness;
uniform vec3 uVignetteColor;
uniform float uGrain;
uniform float uSharpness;
uniform float uUpscale;
uniform float uFoveated;
uniform float uLetterboxRatio;
uniform vec3 uLetterboxColor;

// Mix RGB
uniform int uMixMode;
uniform float uMixFactor;
uniform vec3 uMixColor;

// Color Ramp (up to 6 stops)
uniform float uRampFactor;
uniform float uRampConstant;
uniform int uRampCount;
uniform float uRampPos[6];
uniform vec3 uRampColors[6];

out vec4 fragColor;

vec3 s2l(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(c / 12.92, pow(max((c + 0.055) / 1.055, vec3(0.0)), vec3(2.4)), step(0.04045, c));
}

vec3 l2s(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}

float linearizeDepth(float d) {
  float n = max(0.01, uNear);
  float f = max(n + 0.1, uFar);
  float zNdc = d * 2.0 - 1.0;
  float lin = (2.0 * n * f) / max(f + n - zNdc * (f - n), 1e-4);
  return clamp((lin - n) / max(f - n, 1e-4), 0.0, 1.0);
}

vec3 sampleColorLin(vec2 uv) {
  vec3 c = texture(uColorTex, clamp(uv, vec2(0.001), vec2(0.999))).rgb;
  return uIsSrgb > 0.5 ? s2l(c) : clamp(c, 0.0, 1.0);
}

vec3 hueShift(vec3 col, float angle) {
  const vec3 k = vec3(0.57735);
  float c = cos(angle);
  return col * c + cross(k, col) * sin(angle) + k * dot(k, col) * (1.0 - c);
}

vec3 applyBlend(vec3 a, vec3 b, int mode) {
  if (mode == 1) return a + b;
  if (mode == 2) return a * b;
  if (mode == 3) return 1.0 - (1.0 - a) * (1.0 - b);
  if (mode == 4) {
    return mix(2.0 * a * b, 1.0 - 2.0 * (1.0 - a) * (1.0 - b), step(vec3(0.5), a));
  }
  return b;
}

vec3 evalRamp(float t) {
  t = clamp(t, 0.0, 1.0);
  if (uRampCount <= 1) return uRampColors[0];
  vec3 col = uRampColors[0];
  for (int i = 0; i < 5; i++) {
    if (i + 1 >= uRampCount) break;
    float p0 = uRampPos[i];
    float p1 = uRampPos[i + 1];
    if (t >= p0) {
      if (uRampConstant > 0.5) {
        col = uRampColors[i];
      } else {
        float k = clamp((t - p0) / max(p1 - p0, 1e-4), 0.0, 1.0);
        col = mix(uRampColors[i], uRampColors[i + 1], k);
      }
    }
  }
  for (int i = 0; i < 6; i++) {
    if (i == uRampCount - 1 && t >= uRampPos[i]) {
      col = uRampColors[i];
    }
  }
  return col;
}

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void main() {
  // Letterbox cinema bars
  if (uLetterboxRatio > 0.004) {
    if (vUv.y < uLetterboxRatio || vUv.y > 1.0 - uLetterboxRatio) {
      vec3 bar = uIsSrgb > 0.5 ? l2s(uLetterboxColor) : uLetterboxColor;
      fragColor = vec4(bar, 1.0);
      return;
    }
  }

  vec2 uv = vUv;
  float depthNorm = 0.5;
  if (uHasDepth > 0.5) {
    float rawD = texture(uDepthTex, uv).r;
    depthNorm = rawD >= 0.9999 ? 1.0 : linearizeDepth(rawD);
  }

  // Pixel-level chromatic aberration (radial offset)
  vec3 col;
  if (uChromatic > 0.005) {
    vec2 centerVec = uv - 0.5;
    float dist = length(centerVec);
    vec2 shift = centerVec * dist * (uChromatic * 0.032);
    col.r = sampleColorLin(uv + shift).r;
    col.g = sampleColorLin(uv).g;
    col.b = sampleColorLin(uv - shift).b;
  } else {
    col = sampleColorLin(uv);
  }

  // Real Depth of Field (12-tap golden-angle bokeh)
  if (uDofAperture > 0.01 && uHasDepth > 0.5) {
    float coc = clamp((abs(depthNorm - uDofFocus) - uDofRange * 0.5) / max(uDofRange, 0.04), 0.0, 1.0);
    float rad = coc * uDofAperture * 10.0;
    if (rad > 0.35) {
      vec3 acc = col;
      float wsum = 1.0;
      const float GOLDEN = 2.39996323;
      for (int i = 1; i <= 12; i++) {
        float fi = float(i);
        float r = sqrt(fi / 12.0) * rad;
        float ang = fi * GOLDEN;
        vec2 off = vec2(cos(ang), sin(ang)) * uTexelSize * r;
        acc += sampleColorLin(uv + off);
        wsum += 1.0;
      }
      col = acc / wsum;
    }
  }

  // General Gaussian blur node
  if (uBlurSize > 0.05) {
    vec2 stepUv = uTexelSize * uBlurSize;
    vec3 b = col * 0.22;
    b += sampleColorLin(uv + vec2( stepUv.x, 0.0)) * 0.12;
    b += sampleColorLin(uv + vec2(-stepUv.x, 0.0)) * 0.12;
    b += sampleColorLin(uv + vec2(0.0,  stepUv.y)) * 0.12;
    b += sampleColorLin(uv + vec2(0.0, -stepUv.y)) * 0.12;
    b += sampleColorLin(uv + vec2( stepUv.x,  stepUv.y) * 0.72) * 0.075;
    b += sampleColorLin(uv + vec2(-stepUv.x,  stepUv.y) * 0.72) * 0.075;
    b += sampleColorLin(uv + vec2( stepUv.x, -stepUv.y) * 0.72) * 0.075;
    b += sampleColorLin(uv + vec2(-stepUv.x, -stepUv.y) * 0.72) * 0.075;
    col = b;
  }

  // Real Depth Mist (fog based on depth buffer)
  if (uMistStrength > 0.005 && uHasDepth > 0.5) {
    float mf = clamp((depthNorm - uMistStart) / max(uMistFalloff, 0.04), 0.0, 1.0);
    mf = smoothstep(0.0, 1.0, mf) * uMistStrength;
    col = mix(col, uMistColor, mf);
  }

  // Real thresholded Bloom / Glare
  if (uHasBloom > 0.5 && uBloomStrength > 0.005) {
    vec3 bloom = texture(uBloomTex, uv).rgb;
    col += bloom * uBloomTint * uBloomStrength;
  }

  // Exposure & Gamma
  col *= max(uExposure, 0.01);
  if (abs(uGamma - 1.0) > 0.005) {
    col = pow(max(col, vec3(0.0)), vec3(1.0 / max(uGamma, 0.2)));
  }

  // Brightness / Contrast (in perceptual space for artist-friendly curves)
  vec3 s = l2s(col);
  s *= uBrightness;
  s = (s - 0.5) * uContrast + 0.5;
  s = clamp(s, 0.0, 1.0);

  // Hue / Saturation / Value
  if (abs(uHueRad) > 0.005) {
    s = clamp(hueShift(s, uHueRad), 0.0, 1.0);
  }
  float lum = dot(s, vec3(0.2126, 0.7152, 0.0722));
  s = clamp(mix(vec3(lum), s, uSaturation) * uValue, 0.0, 1.0);

  // Color Balance Warmth + Tint
  if (abs(uWarmth) > 0.005) {
    s.r = clamp(s.r + uWarmth * 0.11, 0.0, 1.0);
    s.b = clamp(s.b - uWarmth * 0.11, 0.0, 1.0);
  }
  if (uTintStrength > 0.005) {
    vec3 tintS = l2s(uTintColor);
    s = mix(s, mix(2.0 * s * tintS, 1.0 - 2.0 * (1.0 - s) * (1.0 - tintS), step(vec3(0.5), s)), uTintStrength);
  }

  // Mix / Blend node
  if (uMixFactor > 0.005) {
    vec3 bCol = l2s(uMixColor);
    s = clamp(mix(s, applyBlend(s, bCol, uMixMode), uMixFactor), 0.0, 1.0);
  }

  // Color Ramp grading
  if (uRampFactor > 0.005 && uRampCount >= 2) {
    float l = dot(s, vec3(0.2126, 0.7152, 0.0722));
    vec3 graded = l2s(evalRamp(l));
    s = mix(s, graded, uRampFactor);
  }

  // Invert
  if (uInvert > 0.005) {
    s = mix(s, 1.0 - s, uInvert);
  }

  // Vignette
  if (uVignetteAmount > 0.005) {
    float d = length((uv - 0.5) * vec2(1.0, 0.92)) * 1.414;
    float edge0 = clamp(1.0 - uVignetteSoftness * 0.85, 0.05, 0.92);
    float vf = smoothstep(edge0, 1.12, d) * uVignetteAmount;
    s = mix(s, l2s(uVignetteColor), clamp(vf, 0.0, 0.95));
  }

  // Edge-directed anti-aliasing + adaptive CAS sharpening before grain (with foveated peripheral optimization)
  if (uSharpness > 0.01 || uUpscale > 0.5) {
    float radialDist = length((uv - 0.5) * vec2(1.0, 0.92)) * 1.414;
    float foveaMask = clamp(uFoveated, 0.0, 1.0) * smoothstep(0.46, 0.98, radialDist);
    vec2 t = uTexelSize;
    vec3 baseC = texture(uColorTex, clamp(uv, vec2(0.001), vec2(0.999))).rgb;
    vec3 nC = texture(uColorTex, clamp(uv + vec2(0.0,  t.y), vec2(0.001), vec2(0.999))).rgb;
    vec3 sC = texture(uColorTex, clamp(uv - vec2(0.0,  t.y), vec2(0.001), vec2(0.999))).rgb;
    vec3 eC = texture(uColorTex, clamp(uv + vec2(t.x,  0.0), vec2(0.001), vec2(0.999))).rgb;
    vec3 wC = texture(uColorTex, clamp(uv - vec2(t.x,  0.0), vec2(0.001), vec2(0.999))).rgb;
    if (uIsSrgb < 0.5) {
      baseC = l2s(baseC); nC = l2s(nC); sC = l2s(sC); eC = l2s(eC); wC = l2s(wC);
    }
    vec3 mn = min(min(min(nC, sC), min(eC, wC)), baseC);
    vec3 mx = max(max(max(nC, sC), max(eC, wC)), baseC);
    vec3 targetC = baseC;
    bool allowEdgeAA = uUpscale > 0.5 && !(uFoveated > 0.35 && radialDist > 0.72);
    if (allowEdgeAA) {
      vec3 nwC = texture(uColorTex, clamp(uv + vec2(-t.x,  t.y), vec2(0.001), vec2(0.999))).rgb;
      vec3 neC = texture(uColorTex, clamp(uv + vec2( t.x,  t.y), vec2(0.001), vec2(0.999))).rgb;
      vec3 swC = texture(uColorTex, clamp(uv + vec2(-t.x, -t.y), vec2(0.001), vec2(0.999))).rgb;
      vec3 seC = texture(uColorTex, clamp(uv + vec2( t.x, -t.y), vec2(0.001), vec2(0.999))).rgb;
      if (uIsSrgb < 0.5) {
        nwC = l2s(nwC); neC = l2s(neC); swC = l2s(swC); seC = l2s(seC);
      }
      vec3 lm = vec3(0.299, 0.587, 0.114);
      float lB = dot(baseC, lm), lNW = dot(nwC, lm), lNE = dot(neC, lm), lSW = dot(swC, lm), lSE = dot(seC, lm);
      float lMin = min(lB, min(min(lNW, lNE), min(lSW, lSE)));
      float lMax = max(lB, max(max(lNW, lNE), max(lSW, lSE)));
      vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), (lNW + lSW) - (lNE + lSE));
      float rcpDirMin = 1.0 / (min(abs(dir.x), abs(dir.y)) + max((lNW + lNE + lSW + lSE) * 0.03125, 0.0078125));
      dir = clamp(dir * rcpDirMin, vec2(-3.0), vec2(3.0)) * t;
      vec3 tA = 0.5 * (texture(uColorTex, clamp(uv - dir * 0.1667, vec2(0.001), vec2(0.999))).rgb + texture(uColorTex, clamp(uv + dir * 0.1667, vec2(0.001), vec2(0.999))).rgb);
      vec3 tB = tA * 0.5 + 0.25 * (texture(uColorTex, clamp(uv - dir * 0.5, vec2(0.001), vec2(0.999))).rgb + texture(uColorTex, clamp(uv + dir * 0.5, vec2(0.001), vec2(0.999))).rgb);
      if (uIsSrgb < 0.5) { tA = l2s(tA); tB = l2s(tB); }
      float ltB = dot(tB, lm);
      vec3 aaC = (ltB < lMin || ltB > lMax) ? tA : tB;
      targetC = mix(baseC, aaC, smoothstep(0.03, 0.16, lMax - lMin) * (1.0 - foveaMask * 0.45) * 0.85);
      mn = min(mn, min(min(nwC, neC), min(swC, seC)));
      mx = max(mx, max(max(nwC, neC), max(swC, seC)));
    }
    float effSharp = clamp(uSharpness * mix(1.0, 0.40, foveaMask), 0.0, 1.0);
    if (effSharp > 0.01) {
      vec3 amp = sqrt(clamp(min(mn, 1.0 - mx) / max(mx, vec3(1e-4)), 0.0, 1.0));
      float peak = -1.0 / mix(8.5, 5.2, effSharp);
      vec3 wt = amp * peak;
      targetC = clamp((targetC + (nC + sC + eC + wC) * wt) / max(1.0 + 4.0 * wt, vec3(1e-4)), mn, mx);
    }
    s = clamp(s + (targetC - baseC), 0.0, 1.0);
  }

  // Film grain (animated)
  if (uGrain > 0.005) {
    float n = hash12(uv * 512.0 + vec2(fract(uTime * 13.7) * 197.0, fract(uTime * 7.3) * 131.0)) - 0.5;
    s = clamp(s + n * uGrain * 0.14, 0.0, 1.0);
  }

  vec3 outRgb = uIsSrgb > 0.5 ? s : s2l(s);
  fragColor = vec4(outRgb, 1.0);
}
`;

export class GL2CompositorPass {
  constructor() {
    this._sceneFbo = null;
    this._colorTex = null;
    this._depthTex = null;
    this._w = 0;
    this._h = 0;

    this._bloomA = null;
    this._bloomB = null;
    this._bw = 0;
    this._bh = 0;

    this._brightProg = null;
    this._blurProg = null;
    this._compProg = null;
    this._casProg = null;
    this._gsrProg = null;
    this._taaProg = null;

    this._casFbo = null;
    this._casColorTex = null;
    this._casDepthTex = null;
    this._casDepthRb = null;
    this._casW = 0;
    this._casH = 0;
    this._casHasDepthTex = false;

    this._taaA = null;
    this._taaB = null;
    this._taaW = 0;
    this._taaH = 0;
  }

  _makeTex(gl, w, h, internalFormat, format, type, filter) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, w, h, 0, format, type, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  }

  ensureSceneTarget(gl, w, h) {
    const tw = Math.max(1, w | 0);
    const th = Math.max(1, h | 0);
    if (this._sceneFbo && this._w === tw && this._h === th) return this._sceneFbo;
    this._disposeSceneTarget(gl);

    const colorTex = this._makeTex(gl, tw, th, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR);
    let depthTex = this._makeTex(gl, tw, th, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, gl.NEAREST);
    let depthRb = null;
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, colorTex, 0);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depthTex, 0);
    let status = gl.checkFramebufferStatus ? gl.checkFramebufferStatus(gl.FRAMEBUFFER) : gl.FRAMEBUFFER_COMPLETE;
    if (status !== gl.FRAMEBUFFER_COMPLETE) {
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, null, 0);
      gl.deleteTexture(depthTex);
      depthTex = null;
      depthRb = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, depthRb);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, tw, th);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depthRb);
      gl.bindRenderbuffer(gl.RENDERBUFFER, null);
      status = gl.checkFramebufferStatus ? gl.checkFramebufferStatus(gl.FRAMEBUFFER) : gl.FRAMEBUFFER_COMPLETE;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (status !== gl.FRAMEBUFFER_COMPLETE) {
      if (fbo) gl.deleteFramebuffer(fbo);
      if (colorTex) gl.deleteTexture(colorTex);
      if (depthTex) gl.deleteTexture(depthTex);
      if (depthRb) gl.deleteRenderbuffer(depthRb);
      return null;
    }

    this._sceneFbo = fbo;
    this._colorTex = colorTex;
    this._depthTex = depthTex;
    this._depthRb = depthRb;
    this._w = tw;
    this._h = th;
    return fbo;
  }

  _ensureBloomTargets(gl, w, h) {
    const bw = Math.max(1, (w >> 1) | 0);
    const bh = Math.max(1, (h >> 1) | 0);
    if (this._bloomA && this._bw === bw && this._bh === bh) return;
    this._disposeBloomTargets(gl);

    const makePass = () => {
      const tex = this._makeTex(gl, bw, bh, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR);
      const fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      return { fbo, tex };
    };
    this._bloomA = makePass();
    this._bloomB = makePass();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this._bw = bw;
    this._bh = bh;
  }

  _ensurePrograms(gl) {
    if (!this._brightProg) this._brightProg = new Program(gl, COMP_VERT, BRIGHT_FRAG);
    if (!this._blurProg) this._blurProg = new Program(gl, COMP_VERT, BLUR_FRAG);
    if (!this._compProg) this._compProg = new Program(gl, COMP_VERT, COMP_FRAG);
  }

  ensureCasTarget(gl, w, h, needDepthTex = false) {
    const tw = Math.max(1, w | 0);
    const th = Math.max(1, h | 0);
    const wantDepth = Boolean(needDepthTex);
    if (
      this._casFbo &&
      this._casW === tw &&
      this._casH === th &&
      (!wantDepth || this._casHasDepthTex)
    ) {
      return this._casFbo;
    }
    this._disposeCasTarget(gl);

    const colorTex = this._makeTex(gl, tw, th, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, colorTex, 0);

    let depthTex = null;
    let depthRb = null;
    let status = gl.FRAMEBUFFER_COMPLETE;

    if (wantDepth && gl.DEPTH_COMPONENT24 && gl.DEPTH_COMPONENT && gl.UNSIGNED_INT) {
      depthTex = this._makeTex(gl, tw, th, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, gl.NEAREST);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depthTex, 0);
      status = gl.checkFramebufferStatus ? gl.checkFramebufferStatus(gl.FRAMEBUFFER) : gl.FRAMEBUFFER_COMPLETE;
      if (status !== gl.FRAMEBUFFER_COMPLETE) {
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, null, 0);
        gl.deleteTexture(depthTex);
        depthTex = null;
      }
    }
    if (!depthTex) {
      depthRb = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, depthRb);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, tw, th);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depthRb);
      gl.bindRenderbuffer(gl.RENDERBUFFER, null);
      status = gl.checkFramebufferStatus ? gl.checkFramebufferStatus(gl.FRAMEBUFFER) : gl.FRAMEBUFFER_COMPLETE;
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (status !== gl.FRAMEBUFFER_COMPLETE) {
      if (fbo) gl.deleteFramebuffer(fbo);
      if (colorTex) gl.deleteTexture(colorTex);
      if (depthTex) gl.deleteTexture(depthTex);
      if (depthRb) gl.deleteRenderbuffer(depthRb);
      return null;
    }

    this._casFbo = fbo;
    this._casColorTex = colorTex;
    this._casDepthTex = depthTex;
    this._casDepthRb = depthRb;
    this._casHasDepthTex = Boolean(depthTex);
    this._casW = tw;
    this._casH = th;
    return fbo;
  }

  _ensureTaaTargets(gl, w, h) {
    const tw = Math.max(1, w | 0);
    const th = Math.max(1, h | 0);
    if (this._taaA && this._taaB && this._taaW === tw && this._taaH === th) return false;
    this._disposeTaaTargets(gl);
    const makeBuf = () => {
      const tex = this._makeTex(gl, tw, th, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR);
      const fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      return { fbo, tex };
    };
    this._taaA = makeBuf();
    this._taaB = makeBuf();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this._taaW = tw;
    this._taaH = th;
    return true;
  }

  _resolveTemporal(backend, curTex, srcW, srcH, dstW, dstH, sampleIdx, reprojMatrix = null, motionBlend = 0) {
    const gl = backend.gl;
    if (!curTex) return curTex;
    const resized = this._ensureTaaTargets(gl, dstW, dstH);
    if (!this._taaProg) this._taaProg = new Program(gl, COMP_VERT, TAA_FRAG);
    const tp = this._taaProg;
    const useReproj = Boolean(reprojMatrix && this._casDepthTex && !resized);
    const blend = resized
      ? 1.0
      : (useReproj && motionBlend > 0
          ? motionBlend
          : (sampleIdx <= 0 ? 1.0 : Math.max(0.2, 1.0 / (sampleIdx + 1))));

    gl.bindFramebuffer(gl.FRAMEBUFFER, this._taaB.fbo);
    gl.viewport(0, 0, dstW, dstH);
    gl.useProgram(tp.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, curTex);
    if (tp.byName.uCurTex) gl.uniform1i(tp.byName.uCurTex.loc, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this._taaA.tex);
    if (tp.byName.uHistTex) gl.uniform1i(tp.byName.uHistTex.loc, 1);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this._casDepthTex || curTex);
    if (tp.byName.uDepthTex) gl.uniform1i(tp.byName.uDepthTex.loc, 2);
    if (tp.byName.uCurTexelSize) gl.uniform2f(tp.byName.uCurTexelSize.loc, 1 / Math.max(1, srcW), 1 / Math.max(1, srcH));
    if (tp.byName.uHistTexelSize) gl.uniform2f(tp.byName.uHistTexelSize.loc, 1 / Math.max(1, dstW), 1 / Math.max(1, dstH));
    if (tp.byName.uBlend) gl.uniform1f(tp.byName.uBlend.loc, blend);
    if (tp.byName.uHasDepth) gl.uniform1f(tp.byName.uHasDepth.loc, this._casDepthTex ? 1.0 : 0.0);
    if (tp.byName.uReprojValid) gl.uniform1f(tp.byName.uReprojValid.loc, useReproj ? 1.0 : 0.0);
    if (tp.byName.uCurIsLowRes) gl.uniform1f(tp.byName.uCurIsLowRes.loc, (dstW > srcW || dstH > srcH) ? 1.0 : 0.0);
    if (tp.byName.uReprojMatrix && reprojMatrix) gl.uniformMatrix4fv(tp.byName.uReprojMatrix.loc, false, reprojMatrix);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // Swap history buffers so _taaA always holds the latest accumulated frame
    const prevA = this._taaA;
    this._taaA = this._taaB;
    this._taaB = prevA;
    return this._taaA.tex;
  }

  applyCasOnly(backend, {
    dstFbo = null,
    srcW = 0,
    srcH = 0,
    w = 1,
    h = 1,
    sharpness = 0.5,
    foveated = 0,
    fastMode = false,
    temporal = false,
    temporalSample = 0,
    reprojMatrix = null,
    motionBlend = 0,
    isSrgb = true,
  } = {}) {
    const gl = backend.gl;
    if (!this._casColorTex) return false;
    const sw = Math.max(1, (srcW || this._casW || w) | 0);
    const sh = Math.max(1, (srcH || this._casH || h) | 0);
    const isUpscaling = w > sw || h > sh;

    gl.disable(gl.SCISSOR_TEST);
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    gl.colorMask(true, true, true, true);
    backend.res.bindVAO(backend._skyVao);

    let inputTex = this._casColorTex;
    let effSw = sw;
    let effSh = sh;
    const didTemporalRecon = Boolean(temporal);
    const keepDepth = Boolean(temporal && reprojMatrix && this._casDepthTex);
    // Tell mobile TBDR GPUs (Mali/Adreno/PowerVR) they can discard the temporary depth buffer on-chip
    // instead of flushing it back to RAM before reading _casColorTex.
    if (!keepDepth && this._casFbo && typeof gl.invalidateFramebuffer === 'function' && gl.DEPTH_ATTACHMENT) {
      try {
        gl.bindFramebuffer(gl.FRAMEBUFFER, this._casFbo);
        gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.DEPTH_ATTACHMENT]);
      } catch (_) { /* ignore on exotic drivers */ }
    }
    if (temporal) {
      inputTex = this._resolveTemporal(backend, inputTex, sw, sh, w, h, temporalSample, reprojMatrix, motionBlend);
      effSw = w;
      effSh = h;
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, dstFbo);
    gl.viewport(0, 0, w, h);

    if (fastMode) {
      if (!this._gsrProg) this._gsrProg = new Program(gl, COMP_VERT, GSR_FAST_FRAG);
      const gp = this._gsrProg;
      gl.useProgram(gp.program);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, inputTex);
      if (gp.byName.uTex) gl.uniform1i(gp.byName.uTex.loc, 0);
      if (gp.byName.uTexelSize) gl.uniform2f(gp.byName.uTexelSize.loc, 1 / effSw, 1 / effSh);
      if (gp.byName.uSharpness) gl.uniform1f(gp.byName.uSharpness.loc, sharpness);
      if (gp.byName.uFoveated) gl.uniform1f(gp.byName.uFoveated.loc, foveated);
      if (gp.byName.uDoEdgeRecon) gl.uniform1f(gp.byName.uDoEdgeRecon.loc, (!didTemporalRecon && isUpscaling) ? 1.0 : 0.0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    } else {
      if (!this._casProg) this._casProg = new Program(gl, COMP_VERT, CAS_FRAG);
      const cp = this._casProg;
      gl.useProgram(cp.program);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, inputTex);
      if (cp.byName.uTex) gl.uniform1i(cp.byName.uTex.loc, 0);
      if (cp.byName.uTexelSize) gl.uniform2f(cp.byName.uTexelSize.loc, 1 / effSw, 1 / effSh);
      if (cp.byName.uSharpness) gl.uniform1f(cp.byName.uSharpness.loc, sharpness);
      if (cp.byName.uUpscale) gl.uniform1f(cp.byName.uUpscale.loc, (!didTemporalRecon && isUpscaling) ? 1.0 : 0.0);
      if (cp.byName.uFoveated) gl.uniform1f(cp.byName.uFoveated.loc, foveated);
      if (cp.byName.uIsSrgb) gl.uniform1f(cp.byName.uIsSrgb.loc, isSrgb ? 1.0 : 0.0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    gl.activeTexture(gl.TEXTURE0);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    backend.resetState();
    return true;
  }

  apply(backend, {
    colorTex = null,
    depthTex = null,
    srcColorFbo = null,
    srcDepthFbo = null,
    dstFbo = null,
    srcW = 0,
    srcH = 0,
    w = 1,
    h = 1,
    params = null,
    isSrgb = true,
    near = 0.1,
    far = 100,
    time = 0,
    sharpness = 0,
    foveated = 0,
  } = {}) {
    const gl = backend.gl;
    if (!params || !params.enabled) return false;

    let srcColor = colorTex || this._colorTex;
    let srcDepth = depthTex !== undefined ? depthTex : this._depthTex;

    // Avoid WebGL2 feedback loops when writing back into a capture FBO (e.g. PNG/video/SSAA exports).
    if (srcColorFbo && dstFbo === srcColorFbo) {
      this.ensureSceneTarget(gl, w, h);
      gl.disable(gl.SCISSOR_TEST);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, srcColorFbo);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this._sceneFbo);
      gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      if (srcDepthFbo) {
        try {
          gl.bindFramebuffer(gl.READ_FRAMEBUFFER, srcDepthFbo);
          gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this._sceneFbo);
          gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
          srcDepth = this._depthTex;
        } catch (_) {
          srcDepth = null;
        }
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      srcColor = this._colorTex;
    } else if (srcDepthFbo && !srcDepth) {
      this.ensureSceneTarget(gl, w, h);
      gl.disable(gl.SCISSOR_TEST);
      try {
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, srcDepthFbo);
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this._sceneFbo);
        gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
        srcDepth = this._depthTex;
      } catch (_) {
        srcDepth = null;
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    if (!srcColor) return false;

    this._ensurePrograms(gl);
    gl.disable(gl.SCISSOR_TEST);
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    gl.colorMask(true, true, true, true);
    backend.res.bindVAO(backend._skyVao);

    let useBloom = params.bloomStrength > 0.005;
    if (useBloom) {
      this._ensureBloomTargets(gl, w, h);
      if (!this._bloomA?.fbo || !this._bloomB?.fbo) useBloom = false;
    }
    if (useBloom) {
      const bp = this._brightProg;
      gl.bindFramebuffer(gl.FRAMEBUFFER, this._bloomA.fbo);
      gl.viewport(0, 0, this._bw, this._bh);
      gl.useProgram(bp.program);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, srcColor);
      if (bp.byName.uTex) gl.uniform1i(bp.byName.uTex.loc, 0);
      if (bp.byName.uThreshold) gl.uniform1f(bp.byName.uThreshold.loc, params.bloomThreshold ?? 0.68);
      if (bp.byName.uIsSrgb) gl.uniform1f(bp.byName.uIsSrgb.loc, isSrgb ? 1.0 : 0.0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      const bl = this._blurProg;
      gl.useProgram(bl.program);
      if (bl.byName.uTex) gl.uniform1i(bl.byName.uTex.loc, 0);
      const rad = Math.max(0.25, Math.min(2.5, params.bloomRadius ?? 1.0));
      const isStreaks = (params.bloomStreaks ?? 0) > 0.5;
      const dx = (isStreaks ? 4.2 : 1.35) * rad / Math.max(1, this._bw);
      const dy = (isStreaks ? 0.35 : 1.35) * rad / Math.max(1, this._bh);

      for (let i = 0; i < 2; i++) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, this._bloomB.fbo);
        gl.bindTexture(gl.TEXTURE_2D, this._bloomA.tex);
        if (bl.byName.uDir) gl.uniform2f(bl.byName.uDir.loc, dx * (i + 1), 0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);

        gl.bindFramebuffer(gl.FRAMEBUFFER, this._bloomA.fbo);
        gl.bindTexture(gl.TEXTURE_2D, this._bloomB.tex);
        if (bl.byName.uDir) gl.uniform2f(bl.byName.uDir.loc, 0, dy * (i + 1));
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
    }

    const cp = this._compProg;
    gl.bindFramebuffer(gl.FRAMEBUFFER, dstFbo);
    gl.viewport(0, 0, w, h);
    gl.useProgram(cp.program);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, srcColor);
    if (cp.byName.uColorTex) gl.uniform1i(cp.byName.uColorTex.loc, 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, srcDepth || srcColor);
    if (cp.byName.uDepthTex) gl.uniform1i(cp.byName.uDepthTex.loc, 1);

    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, useBloom ? this._bloomA.tex : srcColor);
    if (cp.byName.uBloomTex) gl.uniform1i(cp.byName.uBloomTex.loc, 2);

    const set1f = (n, v) => { if (cp.byName[n]) gl.uniform1f(cp.byName[n].loc, v); };
    const set1i = (n, v) => { if (cp.byName[n]) gl.uniform1i(cp.byName[n].loc, v); };
    const set3f = (n, a) => { if (cp.byName[n]) gl.uniform3f(cp.byName[n].loc, a[0], a[1], a[2]); };

    const texW = Math.max(1, (srcW || this._w || w) | 0);
    const texH = Math.max(1, (srcH || this._h || h) | 0);
    const isUpscaling = w > texW || h > texH;
    if (cp.byName.uTexelSize) gl.uniform2f(cp.byName.uTexelSize.loc, 1 / texW, 1 / texH);
    set1f('uHasDepth', srcDepth ? 1.0 : 0.0);
    set1f('uHasBloom', useBloom ? 1.0 : 0.0);
    set1f('uIsSrgb', isSrgb ? 1.0 : 0.0);
    set1f('uNear', near);
    set1f('uFar', far);
    set1f('uTime', time);

    set1f('uExposure', params.exposure ?? 1.0);
    set1f('uGamma', params.gamma ?? 1.0);
    set1f('uBrightness', params.brightness ?? 1.0);
    set1f('uContrast', params.contrast ?? 1.0);
    set1f('uHueRad', params.hueRad ?? 0.0);
    set1f('uSaturation', params.saturation ?? 1.0);
    set1f('uValue', params.value ?? 1.0);
    set1f('uWarmth', params.warmth ?? 0.0);
    set3f('uTintColor', params.tintColor || [1, 1, 1]);
    set1f('uTintStrength', params.tintStrength ?? 0.0);
    set1f('uInvert', params.invert ?? 0.0);

    set1f('uBlurSize', params.blurSize ?? 0.0);
    set1f('uBloomStrength', params.bloomStrength ?? 0.0);
    set3f('uBloomTint', params.bloomTint || [1, 0.94, 0.82]);
    set1f('uDofFocus', params.dofFocus ?? 0.35);
    set1f('uDofAperture', params.dofAperture ?? 0.0);
    set1f('uDofRange', params.dofRange ?? 0.18);
    set1f('uMistStart', params.mistStart ?? 0.25);
    set1f('uMistFalloff', params.mistFalloff ?? 0.55);
    set1f('uMistStrength', params.mistStrength ?? 0.0);
    set3f('uMistColor', params.mistColor || [0.58, 0.64, 0.72]);
    set1f('uChromatic', params.chromatic ?? 0.0);
    set1f('uVignetteAmount', params.vignetteAmount ?? 0.0);
    set1f('uVignetteSoftness', params.vignetteSoftness ?? 0.55);
    set3f('uVignetteColor', params.vignetteColor || [0.015, 0.024, 0.047]);
    set1f('uGrain', params.grain ?? 0.0);
    set1f('uSharpness', params.sharpness !== undefined ? params.sharpness : (sharpness ?? 0.0));
    set1f('uUpscale', isUpscaling ? 1.0 : 0.0);
    set1f('uFoveated', foveated ?? 0.0);
    set1f('uLetterboxRatio', params.letterboxRatio ?? 0.0);
    set3f('uLetterboxColor', params.letterboxColor || [0, 0, 0]);

    set1i('uMixMode', params.mixMode | 0);
    set1f('uMixFactor', params.mixFactor ?? 0.0);
    set3f('uMixColor', params.mixColor || [1, 1, 1]);

    set1f('uRampFactor', params.rampFactor ?? 0.0);
    set1f('uRampConstant', params.rampConstant ?? 0.0);
    set1i('uRampCount', params.rampCount | 0);
    if (cp.byName.uRampPos && params.rampPos) gl.uniform1fv(cp.byName.uRampPos.loc, params.rampPos);
    if (cp.byName.uRampColors && params.rampColors) gl.uniform3fv(cp.byName.uRampColors.loc, params.rampColors);

    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.activeTexture(gl.TEXTURE0);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    backend.resetState();
    return true;
  }

  _disposeSceneTarget(gl) {
    if (this._sceneFbo) { gl.deleteFramebuffer(this._sceneFbo); this._sceneFbo = null; }
    if (this._depthRb) { gl.deleteRenderbuffer(this._depthRb); this._depthRb = null; }
    if (this._colorTex) { gl.deleteTexture(this._colorTex); this._colorTex = null; }
    if (this._depthTex) { gl.deleteTexture(this._depthTex); this._depthTex = null; }
    this._w = 0;
    this._h = 0;
  }

  _disposeBloomTargets(gl) {
    if (this._bloomA) {
      gl.deleteFramebuffer(this._bloomA.fbo);
      gl.deleteTexture(this._bloomA.tex);
      this._bloomA = null;
    }
    if (this._bloomB) {
      gl.deleteFramebuffer(this._bloomB.fbo);
      gl.deleteTexture(this._bloomB.tex);
      this._bloomB = null;
    }
    this._bw = 0;
    this._bh = 0;
  }

  _disposeCasTarget(gl) {
    if (this._casFbo) { gl.deleteFramebuffer(this._casFbo); this._casFbo = null; }
    if (this._casColorTex) { gl.deleteTexture(this._casColorTex); this._casColorTex = null; }
    if (this._casDepthTex) { gl.deleteTexture(this._casDepthTex); this._casDepthTex = null; }
    if (this._casDepthRb) { gl.deleteRenderbuffer(this._casDepthRb); this._casDepthRb = null; }
    this._casHasDepthTex = false;
    this._casW = 0;
    this._casH = 0;
  }

  _disposeTaaTargets(gl) {
    if (this._taaA) {
      gl.deleteFramebuffer(this._taaA.fbo);
      gl.deleteTexture(this._taaA.tex);
      this._taaA = null;
    }
    if (this._taaB) {
      gl.deleteFramebuffer(this._taaB.fbo);
      gl.deleteTexture(this._taaB.tex);
      this._taaB = null;
    }
    this._taaW = 0;
    this._taaH = 0;
  }

  dispose(gl) {
    this._disposeSceneTarget(gl);
    this._disposeBloomTargets(gl);
    this._disposeCasTarget(gl);
    this._disposeTaaTargets(gl);
    if (this._brightProg) { gl.deleteProgram(this._brightProg.program); this._brightProg = null; }
    if (this._blurProg) { gl.deleteProgram(this._blurProg.program); this._blurProg = null; }
    if (this._compProg) { gl.deleteProgram(this._compProg.program); this._compProg = null; }
    if (this._casProg) { gl.deleteProgram(this._casProg.program); this._casProg = null; }
    if (this._gsrProg) { gl.deleteProgram(this._gsrProg.program); this._gsrProg = null; }
    if (this._taaProg) { gl.deleteProgram(this._taaProg.program); this._taaProg = null; }
  }
}
