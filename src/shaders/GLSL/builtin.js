export const BASIC_VERT = `
out vec2 vUv;
out vec4 vColor;
out vec3 vWorldPos;
uniform mat3 uUvMatrix;
void main() {
  #ifdef USE_MAP_UV1
  vec2 rawUv = aUv1;
  #else
  vec2 rawUv = aUv;
  #endif
  vUv = (uUvMatrix * vec3(rawUv, 1.0)).xy;
  vColor = aColor;
  vec4 wp = MODEL_MATRIX * vec4(m3dPos, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = uProjection * uView * wp;
}`;

export const BASIC_FRAG = `
in vec2 vUv;
in vec4 vColor;
in vec3 vWorldPos;
uniform vec3 uColor;
uniform float uOpacity;
uniform mat4 uView;
#ifdef USE_ALPHATEST
uniform float uAlphaCutoff;
#endif
#ifdef USE_MAP
uniform sampler2D uMap;
#endif
#ifdef USE_FOG
uniform vec3 uFogColor;
uniform float uFogNear;
uniform float uFogFar;
uniform float uFogDensity;
#endif
void main() {
  #ifdef USE_WIREFRAME
  vec3 wfBase = uShadeParams0.y > 0.5 && uShadeParams0.y < 2.5 ? uShadeObjColor.rgb : uColor;
  #ifdef USE_MAP
  if (uShadeParams0.y > 2.5) wfBase *= texture(uMap, vUv).rgb;
  #endif
  vec3 wCol = mix(vec3(0.76, 0.82, 0.90), m3dInput(wfBase), 0.28);
  fragColor = vec4(m3dOutput(wCol), 0.82 * (uShadeParams0.w > 0.01 ? uShadeParams0.w : 1.0));
  return;
  #elif defined(USE_SOLID)
  vec3 dp1s = dFdx(vWorldPos);
  vec3 dp2s = dFdy(vWorldPos);
  vec3 nsRaw = cross(dp1s, dp2s);
  float nsl = dot(nsRaw, nsRaw);
  vec3 ns = nsl > 1e-12 ? nsRaw * inversesqrt(nsl) : vec3(0.0, 1.0, 0.0);
  vec3 vds = uCameraPos - vWorldPos;
  float vls = dot(vds, vds);
  vec3 vDir = vls > 1e-10 ? vds * inversesqrt(vls) : vec3(0.0, 0.0, 1.0);
  if (dot(ns, vDir) < 0.0) ns = -ns;
  vec3 baseS = vec3(0.56, 0.58, 0.62);
  if (uShadeParams0.y > 0.5 && uShadeParams0.y < 2.5) {
    baseS = uShadeObjColor.rgb;
  } else if (uShadeParams0.y > 2.5) {
    baseS = uColor;
    #ifdef USE_MAP
    baseS *= texture(uMap, vUv).rgb;
    #endif
  } else if (uShadeParams0.y > -0.5) {
    baseS = mix(vec3(0.56, 0.58, 0.62), uColor, 0.85);
  }
  vec3 clay = m3dInput(baseS);
  vec3 solidLit = clay;
  if (uShadeParams0.x > 1.5) {
    solidLit = clay;
  } else if (uShadeParams0.x > 0.5) {
    vec3 nView = normalize(mat3(uView) * ns);
    vec2 mUv = nView.xy * 0.5 + 0.5;
    float dome = clamp(nView.z, 0.0, 1.0);
    float mcId = uShadeParams0.z;
    if (mcId > 6.5) {
      solidLit = m3dInput(nView * 0.5 + 0.5);
    } else {
      float specPow = (mcId > 5.5) ? 72.0 : ((mcId > 3.5 && mcId < 4.5) ? 56.0 : ((mcId > 0.5 && mcId < 2.5) ? 44.0 : 20.0));
      float specAmt = (mcId > 5.5) ? 0.85 : ((mcId > 3.5 && mcId < 4.5) ? 0.55 : ((mcId > 0.5 && mcId < 2.5) ? 0.65 : ((mcId > 4.5 && mcId < 5.5) ? 0.32 : 0.24)));
      float specM = pow(max(dot(nView, normalize(vec3(0.38, 0.56, 0.74))), 0.0), specPow);
      float rimM = pow(1.0 - dome, mcId > 4.5 && mcId < 5.5 ? 2.0 : 2.5);
      vec3 mcTint = mcId > 5.5 ? vec3(0.14, 0.16, 0.20)
        : (mcId > 4.5 ? vec3(0.68, 0.22, 0.18)
        : (mcId > 3.5 ? vec3(0.90, 0.90, 0.88)
        : (mcId > 2.5 ? vec3(0.34, 0.76, 0.58)
        : (mcId > 1.5 ? vec3(0.95, 0.74, 0.34)
        : (mcId > 0.5 ? vec3(0.84, 0.87, 0.92) : vec3(0.76, 0.45, 0.34))))));
      float mcMix = uShadeParams0.y > 0.5 ? 0.45 : 0.92;
      vec3 mcCol = mix(clay, m3dInput(mcTint), mcMix);
      float rimWarm = (mcId > 4.5 && mcId < 5.5) ? 0.36 : 0.22;
      solidLit = mcCol * (0.28 + 0.72 * dome + rimWarm * rimM * (1.0 - mUv.y * 0.3)) + vec3(specM * specAmt);
    }
  } else {
    vec3 keyDir = normalize(vec3(0.45, 0.78, 0.48));
    vec3 rimDir = normalize(vec3(-0.62, -0.25, 0.55));
    float key = max(dot(ns, keyDir), 0.0);
    float rim = max(dot(ns, rimDir), 0.0);
    float hemi = ns.y * 0.5 + 0.5;
    solidLit = clay * (0.28 + 0.20 * hemi + 0.72 * key + 0.22 * rim);
  }
  if (uShadeParams1.x > 0.5) {
    float ndvC = clamp(dot(ns, vDir), 0.0, 1.0);
    float cur = length(fwidth(ns));
    float cRidge = max(uShadeParams2.x, 0.0);
    float cValley = max(uShadeParams2.y, 0.0);
    float ridge = smoothstep(0.08, 0.42, cur);
    float valley = smoothstep(0.16, 0.52, cur) * (1.0 - ndvC);
    float fres = pow(1.0 - ndvC, 2.2) * 0.14;
    solidLit = solidLit * clamp(1.0 - 0.22 * cValley * valley, 0.25, 1.0) + vec3((ridge * 0.24 + fres) * cRidge);
  }
  float opS = uShadeParams0.w > 0.01 ? uShadeParams0.w : 1.0;
  fragColor = vec4(m3dOutput(solidLit), opS);
  return;
  #else
  vec4 c = vec4(m3dInput(uColor), uOpacity);
  #ifdef USE_MAP
  c *= texture(uMap, vUv);
  #endif
  #ifdef USE_COLOR
  c.rgb *= m3dInput(vColor.rgb);
  c.a *= vColor.a;
  #endif
  #ifdef USE_ALPHATEST
  #ifdef USE_ALPHA_FRINGE
  if (c.a >= uAlphaCutoff || c.a <= 0.002) discard;
  #else
  if (c.a < uAlphaCutoff) discard;
  #endif
  #endif
  vec3 outc = c.rgb;
  #ifdef USE_FOG
  float d = length(uCameraPos - vWorldPos);
  float fd = d * uFogDensity;
  float f = uFogDensity > 0.0 ? 1.0 - exp(-(fd * fd)) : smoothstep(uFogNear, max(uFogNear + 1e-4, uFogFar), d);
  outc = mix(outc, m3dInput(uFogColor), f);
  #endif
  #ifdef USE_ALPHA_CORE
  float outAlpha = c.a;
  #elif defined(USE_ALPHA_FRINGE)
  float outAlpha = c.a;
  #else
  float outAlpha = c.a;
  #endif
  fragColor = vec4(m3dOutput(outc), outAlpha);
  #endif
}`;

export const STANDARD_VERT = `
out vec2 vUv;
out vec2 vUv0;
out vec2 vUv1;
out vec3 vNormal;
out vec4 vColor;
out vec3 vWorldPos;
out float vModelSign;
uniform mat3 uUvMatrix;
void main() {
  vUv0 = aUv;
  vUv1 = aUv1;
  #ifdef USE_MAP_UV1
  vec2 rawUv = aUv1;
  #else
  vec2 rawUv = aUv;
  #endif
  vUv = (uUvMatrix * vec3(rawUv, 1.0)).xy;
  vNormal = NORMAL_MATRIX * m3dNormal;
  vColor = aColor;
  mat4 mm = MODEL_MATRIX;
  vModelSign = m3dModelDetSign(mat3(mm));
  vec4 wp = mm * vec4(m3dPos, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = uProjection * uView * wp;
}`;

export const STANDARD_FRAG = `
in vec2 vUv;
in vec2 vUv0;
in vec2 vUv1;
in vec3 vNormal;
in vec4 vColor;
in vec3 vWorldPos;
in float vModelSign;
uniform vec3 uColor;
uniform float uOpacity;
uniform mat4 uView;
uniform vec3 uAmbient;
uniform vec3 uDirColor[4];
uniform vec3 uDirDir[4];
uniform int uDirCount;
uniform vec3 uPointPos[4];
uniform vec3 uPointColor[4];
uniform float uPointDist[4];
uniform float uPointDecay[4];
uniform int uPointCount;
uniform vec3 uSpotPos[4];
uniform vec3 uSpotDir[4];
uniform vec3 uSpotColor[4];
uniform float uSpotDist[4];
uniform float uSpotDecay[4];
uniform float uSpotCosOuter[4];
uniform float uSpotCosInner[4];
uniform int uSpotCount;
uniform float uShininess;
uniform float uSpecular;
uniform vec3 uEmissive;
#ifdef USE_ALPHATEST
uniform float uAlphaCutoff;
#endif
#ifdef USE_MAP
uniform sampler2D uMap;
#endif
#ifdef USE_NORMALMAP
uniform sampler2D uNormalMap;
uniform vec2 uNormalScale;
uniform mat3 uNormalUvMatrix;
#endif
#ifdef USE_EMISSIVEMAP
uniform sampler2D uEmissiveMap;
uniform mat3 uEmissiveUvMatrix;
#endif
#ifdef USE_AOMAP
uniform sampler2D uAoMap;
uniform float uAoMapIntensity;
uniform mat3 uAoUvMatrix;
#endif
#ifdef USE_PBR
uniform float uRoughness;
uniform float uMetalness;
#endif
#ifdef USE_MRMAP
uniform sampler2D uMetallicRoughnessMap;
uniform mat3 uMrUvMatrix;
#endif
#ifdef USE_ROUGHNESSMAP
uniform sampler2D uRoughnessMap;
uniform mat3 uRoughnessUvMatrix;
#endif
#ifdef USE_METALNESSMAP
uniform sampler2D uMetalnessMap;
uniform mat3 uMetalnessUvMatrix;
#endif
uniform sampler2D uEnvMap;
uniform float uEnvIntensity;
uniform float uEnvHasMap;
uniform float uEnvMaxMip;
uniform float uEnvGain;
uniform vec3 uEnvSH[9];
uniform float uEnvMapIntensity;
#ifdef USE_FOG
uniform vec3 uFogColor;
uniform float uFogNear;
uniform float uFogFar;
uniform float uFogDensity;
#endif
#ifdef USE_SHADOW
uniform sampler2DShadow uShadowMap;
uniform mat4 uShadowMatrix;
uniform float uShadowBias;
uniform float uShadowRadius;
uniform float uShadowStrength;
uniform float uShadowNear;
uniform float uShadowFar;
uniform int uShadowLight;
#endif

const float M3D_PI = 3.14159265359;

vec3 m3dRotY(vec3 v, float a) {
  float c = cos(a);
  float s = sin(a);
  return vec3(v.x * c + v.z * s, v.y, -v.x * s + v.z * c);
}

vec3 m3dSampleEnv(vec3 dir, float mip) {
  vec3 d = m3dRotY(normalize(dir), uShadeParams1.y);
  float u = atan(d.z, d.x) * 0.15915494309 + 0.5;
  float v = acos(clamp(d.y, -1.0, 1.0)) * 0.31830988618;
  float effMip = max(mip, uShadeParams1.w * max(uEnvMaxMip, 0.0));
  return textureLod(uEnvMap, vec2(u, v), effMip).rgb * max(uEnvGain, 1.0);
}

vec3 m3dEvalSH(vec3 nRaw) {
  vec3 n = m3dRotY(nRaw, uShadeParams1.y);
  vec3 c = uEnvSH[0];
  c += uEnvSH[1] * n.y + uEnvSH[2] * n.z + uEnvSH[3] * n.x;
  c += uEnvSH[4] * (n.x * n.z)
     + uEnvSH[5] * (n.z * n.y)
     + uEnvSH[6] * (3.0 * n.y * n.y - 1.0)
     + uEnvSH[7] * (n.x * n.y)
     + uEnvSH[8] * (n.x * n.x - n.z * n.z);
  return max(c, vec3(0.0));
}

vec2 m3dEnvBRDFApprox(float rough, float ndv) {
  const vec4 c0 = vec4(-1.0, -0.0275, -0.572, 0.022);
  const vec4 c1 = vec4(1.0, 0.0425, 1.04, -0.04);
  vec4 r = rough * c0 + c1;
  float a004 = min(r.x * r.x, exp2(-9.28 * ndv)) * r.x + r.y;
  return vec2(-1.04, 1.04) * a004 + r.zw;
}

#ifdef USE_SHADOW
// 1 = iluminado, 0 = en sombra (PCF 3×3 ponderado + hardware 2×2 para evitar bordes pixelados)
float shadowAt(vec3 wp, float ndl) {
  vec4 sc = uShadowMatrix * vec4(wp, 1.0);
  if (sc.w <= 1e-5) return 1.0;
  vec3 p = sc.xyz / sc.w;
  p = p * 0.5 + 0.5;
  if (p.z > 1.0 || p.z < 0.0 || p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0) return 1.0;
  vec2 texel = 1.0 / max(vec2(textureSize(uShadowMap, 0)), vec2(1.0));
  float texScale = clamp(1024.0 * texel.x, 0.35, 3.0);
  float r = max(0.0, uShadowRadius);
  float bias = uShadowBias * (0.45 + (1.0 - ndl) * 3.55) * texScale * (1.0 + r * 0.35);
  float refZ = clamp(p.z - bias, 0.0, 1.0);
  if (r <= 0.001) {
    return texture(uShadowMap, vec3(p.xy, refZ));
  }
  vec2 stepUv = texel * r;
  float sum = 0.0;
  sum += texture(uShadowMap, vec3(p.xy + vec2(-stepUv.x, -stepUv.y), refZ)) * 1.0;
  sum += texture(uShadowMap, vec3(p.xy + vec2(      0.0, -stepUv.y), refZ)) * 2.0;
  sum += texture(uShadowMap, vec3(p.xy + vec2( stepUv.x, -stepUv.y), refZ)) * 1.0;
  sum += texture(uShadowMap, vec3(p.xy + vec2(-stepUv.x,       0.0), refZ)) * 2.0;
  sum += texture(uShadowMap, vec3(p.xy,                              refZ)) * 4.0;
  sum += texture(uShadowMap, vec3(p.xy + vec2( stepUv.x,       0.0), refZ)) * 2.0;
  sum += texture(uShadowMap, vec3(p.xy + vec2(-stepUv.x,  stepUv.y), refZ)) * 1.0;
  sum += texture(uShadowMap, vec3(p.xy + vec2(      0.0,  stepUv.y), refZ)) * 2.0;
  sum += texture(uShadowMap, vec3(p.xy + vec2( stepUv.x,  stepUv.y), refZ)) * 1.0;
  return sum / 16.0;
}

// Sombra omnidireccional en atlas 3×2 para PointLight
float pointShadowAt(vec3 wp, float ndl, vec3 lightPos) {
  vec3 v = wp - lightPos;
  vec3 av = abs(v);
  float major = max(av.x, max(av.y, av.z));
  float nearP = max(0.05, uShadowNear);
  float farP = max(nearP + 0.1, uShadowFar);
  if (major <= nearP || major >= farP) return 1.0;

  float face = 0.0;
  float ndcX = 0.0;
  float ndcY = 0.0;
  if (av.x >= av.y && av.x >= av.z) {
    if (v.x >= 0.0) { face = 0.0; ndcX = v.z / major; ndcY = v.y / major; }
    else            { face = 1.0; ndcX = -v.z / major; ndcY = v.y / major; }
  } else if (av.y >= av.x && av.y >= av.z) {
    if (v.y >= 0.0) { face = 2.0; ndcX = v.x / major; ndcY = v.z / major; }
    else            { face = 3.0; ndcX = v.x / major; ndcY = -v.z / major; }
  } else {
    if (v.z >= 0.0) { face = 4.0; ndcX = -v.x / major; ndcY = v.y / major; }
    else            { face = 5.0; ndcX = v.x / major; ndcY = v.y / major; }
  }

  float col = mod(face, 3.0);
  float row = floor(face / 3.0);
  vec2 texSize = max(vec2(textureSize(uShadowMap, 0)), vec2(1.0));
  vec2 texel = 1.0 / texSize;
  float x0 = floor(col * texSize.x / 3.0);
  float x1 = floor((col + 1.0) * texSize.x / 3.0);
  float y0 = floor(row * texSize.y / 2.0);
  float y1 = floor((row + 1.0) * texSize.y / 2.0);
  vec2 tileScale = vec2(max(1.0, x1 - x0), max(1.0, y1 - y0)) * texel;
  vec2 tileOrig = vec2(x0, y0) * texel;
  vec2 tileUv = vec2(ndcX * 0.5 + 0.5, ndcY * 0.5 + 0.5);
  vec2 uvMin = tileOrig + 0.5 * texel;
  vec2 uvMax = vec2(x1, y1) * texel - 0.5 * texel;
  vec2 uv = clamp(tileOrig + clamp(tileUv, 0.0, 1.0) * tileScale, uvMin, uvMax);

  float depth = farP / (farP - nearP) - (farP * nearP) / ((farP - nearP) * major);
  float texScale = clamp(1024.0 * texel.x, 0.35, 3.0);
  float r = max(0.0, uShadowRadius);
  float bias = uShadowBias * (0.45 + (1.0 - ndl) * 3.55) * texScale * (1.0 + r * 0.35);
  float refZ = clamp(depth - bias, 0.0, 1.0);
  if (r <= 0.001) {
    return texture(uShadowMap, vec3(uv, refZ));
  }
  vec2 stepUv = texel * r;
  float sum = 0.0;
  sum += texture(uShadowMap, vec3(clamp(uv + vec2(-stepUv.x, -stepUv.y), uvMin, uvMax), refZ)) * 1.0;
  sum += texture(uShadowMap, vec3(clamp(uv + vec2(      0.0, -stepUv.y), uvMin, uvMax), refZ)) * 2.0;
  sum += texture(uShadowMap, vec3(clamp(uv + vec2( stepUv.x, -stepUv.y), uvMin, uvMax), refZ)) * 1.0;
  sum += texture(uShadowMap, vec3(clamp(uv + vec2(-stepUv.x,       0.0), uvMin, uvMax), refZ)) * 2.0;
  sum += texture(uShadowMap, vec3(uv,                                                  refZ)) * 4.0;
  sum += texture(uShadowMap, vec3(clamp(uv + vec2( stepUv.x,       0.0), uvMin, uvMax), refZ)) * 2.0;
  sum += texture(uShadowMap, vec3(clamp(uv + vec2(-stepUv.x,  stepUv.y), uvMin, uvMax), refZ)) * 1.0;
  sum += texture(uShadowMap, vec3(clamp(uv + vec2(      0.0,  stepUv.y), uvMin, uvMax), refZ)) * 2.0;
  sum += texture(uShadowMap, vec3(clamp(uv + vec2( stepUv.x,  stepUv.y), uvMin, uvMax), refZ)) * 1.0;
  return sum / 16.0;
}
#endif

void main() {
  #ifdef USE_WIREFRAME
  vec3 wfBase = uShadeParams0.y > 0.5 && uShadeParams0.y < 2.5 ? uShadeObjColor.rgb : uColor;
  #ifdef USE_MAP
  if (uShadeParams0.y > 2.5) wfBase *= texture(uMap, vUv).rgb;
  #endif
  vec3 wCol = mix(vec3(0.76, 0.82, 0.90), m3dInput(wfBase), 0.28);
  fragColor = vec4(m3dOutput(wCol), 0.82 * (uShadeParams0.w > 0.01 ? uShadeParams0.w : 1.0));
  return;
  #elif defined(USE_SOLID)
  float nls = dot(vNormal, vNormal);
  vec3 ns = nls > 1e-10 ? vNormal * inversesqrt(nls) : vec3(0.0, 1.0, 0.0);
  bool m3dFrontS = (vModelSign >= 0.0) ? gl_FrontFacing : !gl_FrontFacing;
  if (!m3dFrontS) ns = -ns;
  vec3 vds = uCameraPos - vWorldPos;
  float vls = dot(vds, vds);
  vec3 vDir = vls > 1e-10 ? vds * inversesqrt(vls) : vec3(0.0, 0.0, 1.0);
  vec3 baseS = vec3(0.56, 0.58, 0.62);
  if (uShadeParams0.y > 0.5 && uShadeParams0.y < 2.5) {
    baseS = uShadeObjColor.rgb;
  } else if (uShadeParams0.y > 2.5) {
    baseS = uColor;
    #ifdef USE_MAP
    baseS *= texture(uMap, vUv).rgb;
    #endif
  } else if (uShadeParams0.y > -0.5) {
    baseS = mix(vec3(0.56, 0.58, 0.62), uColor, 0.85);
  }
  vec3 clay = m3dInput(baseS);
  vec3 keyDir = normalize(vec3(0.45, 0.78, 0.48));
  vec3 rimDir = normalize(vec3(-0.62, -0.25, 0.55));
  float key = max(dot(ns, keyDir), 0.0);
  float rim = max(dot(ns, rimDir), 0.0);
  float hemi = ns.y * 0.5 + 0.5;
  float shFac = 1.0;
  #ifdef USE_SHADOW
  if (uShadowLight >= 0) {
    shFac = mix(1.0, shadowAt(vWorldPos, key), clamp(uShadowStrength, 0.0, 1.0));
  }
  #endif
  vec3 solidLit = clay;
  if (uShadeParams0.x > 1.5) {
    solidLit = clay * mix(0.62, 1.0, shFac);
  } else if (uShadeParams0.x > 0.5) {
    vec3 nView = normalize(mat3(uView) * ns);
    vec2 mUv = nView.xy * 0.5 + 0.5;
    float dome = clamp(nView.z, 0.0, 1.0);
    float mcId = uShadeParams0.z;
    if (mcId > 6.5) {
      solidLit = m3dInput(nView * 0.5 + 0.5) * mix(0.75, 1.0, shFac);
    } else {
      float specPow = (mcId > 5.5) ? 72.0 : ((mcId > 3.5 && mcId < 4.5) ? 58.0 : ((mcId > 0.5 && mcId < 2.5) ? 44.0 : 20.0));
      float specAmt = (mcId > 5.5) ? 0.88 : ((mcId > 3.5 && mcId < 4.5) ? 0.58 : ((mcId > 0.5 && mcId < 2.5) ? 0.68 : ((mcId > 4.5 && mcId < 5.5) ? 0.34 : 0.24)));
      float specM = pow(max(dot(nView, normalize(vec3(0.38, 0.56, 0.74))), 0.0), specPow);
      float rimM = pow(1.0 - dome, mcId > 4.5 && mcId < 5.5 ? 2.0 : 2.5);
      vec3 mcTint = mcId > 5.5 ? vec3(0.14, 0.16, 0.20)
        : (mcId > 4.5 ? vec3(0.68, 0.22, 0.18)
        : (mcId > 3.5 ? vec3(0.90, 0.90, 0.88)
        : (mcId > 2.5 ? vec3(0.34, 0.76, 0.58)
        : (mcId > 1.5 ? vec3(0.95, 0.74, 0.34)
        : (mcId > 0.5 ? vec3(0.84, 0.87, 0.92) : vec3(0.76, 0.45, 0.34))))));
      float mcMix = uShadeParams0.y > 0.5 ? 0.45 : 0.92;
      vec3 mcCol = mix(clay, m3dInput(mcTint), mcMix);
      float rimWarm = (mcId > 4.5 && mcId < 5.5) ? 0.38 : 0.22;
      solidLit = mcCol * (0.28 + 0.72 * dome * mix(0.45, 1.0, shFac) + rimWarm * rimM * (1.0 - mUv.y * 0.3)) + vec3(specM * specAmt * shFac);
    }
  } else {
    vec3 hs = normalize(keyDir + vDir);
    float specS = pow(max(dot(ns, hs), 0.0), 28.0) * 0.16 * step(0.001, key) * shFac;
    solidLit = clay * (0.28 + 0.20 * hemi + 0.72 * key * shFac + 0.22 * rim) + vec3(specS);
  }
  if (uShadeParams1.x > 0.5) {
    float ndvC = clamp(dot(ns, vDir), 0.0, 1.0);
    float cur = length(fwidth(ns));
    float cRidge = max(uShadeParams2.x, 0.0);
    float cValley = max(uShadeParams2.y, 0.0);
    float ridge = smoothstep(0.06, 0.35, cur);
    float valley = smoothstep(0.16, 0.52, cur) * (1.0 - ndvC);
    float fres = pow(1.0 - ndvC, 2.3) * 0.14;
    solidLit = solidLit * clamp(1.0 - 0.24 * cValley * valley, 0.22, 1.0) + vec3((ridge * 0.24 + fres) * cRidge);
  }
  float opS = uShadeParams0.w > 0.01 ? uShadeParams0.w : 1.0;
  fragColor = vec4(m3dOutput(solidLit), opS);
  return;
  #else
  vec4 base = vec4(m3dInput(uColor), uOpacity);
  #ifdef USE_MAP
  base *= texture(uMap, vUv);
  #endif
  #ifdef USE_COLOR
  base.rgb *= m3dInput(vColor.rgb);
  base.a *= vColor.a;
  #endif
  #ifdef USE_ALPHATEST
  #ifdef USE_ALPHA_FRINGE
  if (base.a >= uAlphaCutoff || base.a <= 0.002) discard;
  #else
  if (base.a < uAlphaCutoff) discard;
  #endif
  #endif

  float nl = dot(vNormal, vNormal);
  vec3 n = nl > 1e-10 ? vNormal * inversesqrt(nl) : vec3(0.0, 1.0, 0.0);
  bool m3dFront = (vModelSign >= 0.0) ? gl_FrontFacing : !gl_FrontFacing;
  if (!m3dFront) n = -n;

  #ifdef USE_NORMALMAP
  #ifdef USE_NORMALMAP_UV1
  vec2 nUv = (uNormalUvMatrix * vec3(vUv1, 1.0)).xy;
  #else
  vec2 nUv = (uNormalUvMatrix * vec3(vUv0, 1.0)).xy;
  #endif
  vec3 mapN = texture(uNormalMap, nUv).xyz * 2.0 - 1.0;
  mapN.xy *= uNormalScale;
  vec3 dp1 = dFdx(vWorldPos);
  vec3 dp2 = dFdy(vWorldPos);
  vec2 duv1 = dFdx(nUv);
  vec2 duv2 = dFdy(nUv);
  vec3 dp2perp = cross(dp2, n);
  vec3 dp1perp = cross(n, dp1);
  vec3 T = dp2perp * duv1.x + dp1perp * duv2.x;
  vec3 B = dp2perp * duv1.y + dp1perp * duv2.y;
  float maxTB = max(dot(T, T), dot(B, B));
  if (maxTB > 1e-12) {
    float invmax = inversesqrt(maxTB);
    mat3 TBN = mat3(T * invmax, B * invmax, n);
    n = normalize(TBN * mapN);
  }
  #endif

  vec3 vd = uCameraPos - vWorldPos;
  float vl = dot(vd, vd);
  vec3 viewDir = vl > 1e-10 ? vd * inversesqrt(vl) : vec3(0.0, 0.0, 1.0);

  float ao = 1.0;
  #ifdef USE_AOMAP
  #ifdef USE_AOMAP_UV1
  vec2 aoUv = (uAoUvMatrix * vec3(vUv1, 1.0)).xy;
  #else
  vec2 aoUv = (uAoUvMatrix * vec3(vUv0, 1.0)).xy;
  #endif
  ao = mix(1.0, texture(uAoMap, aoUv).r, uAoMapIntensity);
  #endif

  vec3 emissiveTerm = m3dInput(uEmissive);
  #ifdef USE_EMISSIVEMAP
  #ifdef USE_EMISSIVEMAP_UV1
  vec2 emUv = (uEmissiveUvMatrix * vec3(vUv1, 1.0)).xy;
  #else
  vec2 emUv = (uEmissiveUvMatrix * vec3(vUv0, 1.0)).xy;
  #endif
  emissiveTerm *= texture(uEmissiveMap, emUv).rgb;
  #endif

  vec3 outc = vec3(0.0);
  float m3dPassRough = clamp(1.0 - sqrt(clamp(uShininess / 128.0, 0.0, 1.0)), 0.04, 1.0);
  float m3dPassMetal = 0.0;

  #ifdef USE_WEIGHT_HEATMAP
  float hmKey = max(dot(n, normalize(vec3(0.42, 0.78, 0.46))), 0.0);
  float hmFill = max(dot(n, viewDir), 0.0);
  float hmHemi = n.y * 0.5 + 0.5;
  outc = base.rgb * (0.58 + 0.10 * hmHemi + 0.20 * hmKey + 0.16 * hmFill);
  #elif defined(USE_NEUTRAL)
  outc = base.rgb;
  #else
  #ifdef USE_PBR
  float rough = uRoughness;
  float metal = uMetalness;
  #ifdef USE_MRMAP
  #ifdef USE_MRMAP_UV1
  vec2 mrUv = (uMrUvMatrix * vec3(vUv1, 1.0)).xy;
  #else
  vec2 mrUv = (uMrUvMatrix * vec3(vUv0, 1.0)).xy;
  #endif
  vec4 mrSample = texture(uMetallicRoughnessMap, mrUv);
  rough *= mrSample.g;
  metal *= mrSample.b;
  #endif
  #ifdef USE_ROUGHNESSMAP
  #ifdef USE_ROUGHNESSMAP_UV1
  vec2 rmUv = (uRoughnessUvMatrix * vec3(vUv1, 1.0)).xy;
  #else
  vec2 rmUv = (uRoughnessUvMatrix * vec3(vUv0, 1.0)).xy;
  #endif
  rough *= texture(uRoughnessMap, rmUv).g;
  #endif
  #ifdef USE_METALNESSMAP
  #ifdef USE_METALNESSMAP_UV1
  vec2 mmUv = (uMetalnessUvMatrix * vec3(vUv1, 1.0)).xy;
  #else
  vec2 mmUv = (uMetalnessUvMatrix * vec3(vUv0, 1.0)).xy;
  #endif
  metal *= texture(uMetalnessMap, mmUv).b;
  #endif
  rough = clamp(rough, 0.04, 1.0);
  metal = clamp(metal, 0.0, 1.0);
  m3dPassRough = rough;
  m3dPassMetal = metal;

  vec3 F0 = mix(vec3(0.04), base.rgb, metal);
  float specScale = max(uSpecular, 0.0);
  float ndv = max(dot(n, viewDir), 1e-4);
  float a = rough * rough;
  float a2 = a * a;
  float kDirect = (rough + 1.0) * (rough + 1.0) * 0.125;
  float g1V = ndv / (ndv * (1.0 - kDirect) + kDirect);

  vec3 directLo = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    if (i >= uDirCount) break;
    vec3 ldir = -uDirDir[i];
    float ndl = max(dot(n, ldir), 0.0);
    if (ndl <= 0.0) continue;
    float att = 1.0;
    #ifdef USE_SHADOW
    if (i == uShadowLight) att = mix(1.0, shadowAt(vWorldPos, ndl), uShadowStrength);
    #endif
    vec3 hv = ldir + viewDir;
    float hl = dot(hv, hv);
    vec3 h = hl > 1e-8 ? hv * inversesqrt(hl) : n;
    float ndh = max(dot(n, h), 0.0);
    float vdh = max(dot(viewDir, h), 0.0);
    float denom = ndh * ndh * (a2 - 1.0) + 1.0;
    float D = a2 / max(M3D_PI * denom * denom, 1e-6);
    float g1L = ndl / (ndl * (1.0 - kDirect) + kDirect);
    float G = g1V * g1L;
    vec3 F = F0 + (1.0 - F0) * pow(clamp(1.0 - vdh, 0.0, 1.0), 5.0);
    vec3 F_eff = min(F * specScale, vec3(1.0));
    vec3 spec = (D * G * F * specScale) / max(4.0 * ndv * ndl, 1e-4);
    vec3 kD = (vec3(1.0) - F_eff) * (1.0 - metal);
    vec3 radiance = uDirColor[i] * M3D_PI * att;
    directLo += (kD * base.rgb / M3D_PI + spec) * radiance * ndl;
  }

  for (int i = 0; i < 4; i++) {
    if (i >= uPointCount) break;
    vec3 d = uPointPos[i] - vWorldPos;
    float dist = length(d);
    vec3 ldir = d / max(dist, 1e-4);
    float ndl = max(dot(n, ldir), 0.0);
    if (ndl <= 0.0) continue;
    float att = 1.0 / max(pow(max(dist, 1e-4), uPointDecay[i]), 0.01);
    if (uPointDist[i] > 0.0) {
      float pr = dist / uPointDist[i];
      float pr2 = pr * pr;
      att *= clamp(1.0 - pr2 * pr2, 0.0, 1.0);
    }
    #ifdef USE_SHADOW
    if (8 + i == uShadowLight) att *= mix(1.0, pointShadowAt(vWorldPos, ndl, uPointPos[i]), uShadowStrength);
    #endif
    vec3 hv = ldir + viewDir;
    float hl = dot(hv, hv);
    vec3 h = hl > 1e-8 ? hv * inversesqrt(hl) : n;
    float ndh = max(dot(n, h), 0.0);
    float vdh = max(dot(viewDir, h), 0.0);
    float denom = ndh * ndh * (a2 - 1.0) + 1.0;
    float D = a2 / max(M3D_PI * denom * denom, 1e-6);
    float g1L = ndl / (ndl * (1.0 - kDirect) + kDirect);
    float G = g1V * g1L;
    vec3 F = F0 + (1.0 - F0) * pow(clamp(1.0 - vdh, 0.0, 1.0), 5.0);
    vec3 F_eff = min(F * specScale, vec3(1.0));
    vec3 spec = (D * G * F * specScale) / max(4.0 * ndv * ndl, 1e-4);
    vec3 kD = (vec3(1.0) - F_eff) * (1.0 - metal);
    vec3 radiance = uPointColor[i] * M3D_PI * att;
    directLo += (kD * base.rgb / M3D_PI + spec) * radiance * ndl;
  }

  for (int i = 0; i < 4; i++) {
    if (i >= uSpotCount) break;
    vec3 d = uSpotPos[i] - vWorldPos;
    float dist = length(d);
    vec3 ldir = d / max(dist, 1e-4);
    float ndl = max(dot(n, ldir), 0.0);
    if (ndl <= 0.0) continue;
    float theta = dot(-ldir, normalize(uSpotDir[i]));
    float spotFactor = smoothstep(uSpotCosOuter[i], uSpotCosInner[i], theta);
    if (spotFactor <= 0.0) continue;
    float att = 1.0 / max(pow(max(dist, 1e-4), uSpotDecay[i]), 0.01);
    if (uSpotDist[i] > 0.0) {
      float pr = dist / uSpotDist[i];
      float pr2 = pr * pr;
      att *= clamp(1.0 - pr2 * pr2, 0.0, 1.0);
    }
    att *= spotFactor;
    #ifdef USE_SHADOW
    if (4 + i == uShadowLight) att *= mix(1.0, shadowAt(vWorldPos, ndl), uShadowStrength);
    #endif
    vec3 hv = ldir + viewDir;
    float hl = dot(hv, hv);
    vec3 h = hl > 1e-8 ? hv * inversesqrt(hl) : n;
    float ndh = max(dot(n, h), 0.0);
    float vdh = max(dot(viewDir, h), 0.0);
    float denom = ndh * ndh * (a2 - 1.0) + 1.0;
    float D = a2 / max(M3D_PI * denom * denom, 1e-6);
    float g1L = ndl / (ndl * (1.0 - kDirect) + kDirect);
    float G = g1V * g1L;
    vec3 F = F0 + (1.0 - F0) * pow(clamp(1.0 - vdh, 0.0, 1.0), 5.0);
    vec3 F_eff = min(F * specScale, vec3(1.0));
    vec3 spec = (D * G * F * specScale) / max(4.0 * ndv * ndl, 1e-4);
    vec3 kD = (vec3(1.0) - F_eff) * (1.0 - metal);
    vec3 radiance = uSpotColor[i] * M3D_PI * att;
    directLo += (kD * base.rgb / M3D_PI + spec) * radiance * ndl;
  }

  vec3 ambientTerm = base.rgb * (1.0 - metal * 0.65) * uAmbient * ao;
  vec3 iblTerm = vec3(0.0);
  if (uEnvHasMap > 0.5 && uEnvIntensity > 0.0 && uEnvMapIntensity > 0.0) {
    vec3 F_ibl = F0 + (max(vec3(1.0 - rough), F0) - F0) * pow(clamp(1.0 - ndv, 0.0, 1.0), 5.0);
    vec3 F_ibl_eff = min(F_ibl * specScale, vec3(1.0));
    vec3 kD_ibl = (vec3(1.0) - F_ibl_eff) * (1.0 - metal);
    vec3 irr = m3dEvalSH(n);
    vec3 refl = reflect(-viewDir, n);
    vec3 pref = m3dSampleEnv(refl, rough * max(uEnvMaxMip, 0.0));
    vec2 brdf = m3dEnvBRDFApprox(rough, ndv);
    float specOcc = clamp(ao + (1.0 - rough) * 0.25, 0.0, 1.0);
    vec3 diffIBL = kD_ibl * base.rgb * irr * ao;
    vec3 specIBL = pref * max(F_ibl * brdf.x + brdf.y, vec3(0.0)) * specOcc * specScale;
    iblTerm = (diffIBL + specIBL) * uEnvIntensity * uEnvMapIntensity;
  }
  outc = directLo + ambientTerm + iblTerm + emissiveTerm;
  #else
  vec3 diffLight = uAmbient * ao;
  vec3 specLight = vec3(0.0);

  for (int i = 0; i < 4; i++) {
    if (i >= uDirCount) break;
    float ndl = max(dot(n, -uDirDir[i]), 0.0);
    float att = 1.0;
    #ifdef USE_SHADOW
    if (i == uShadowLight) att = mix(1.0, shadowAt(vWorldPos, ndl), uShadowStrength);
    #endif
    diffLight += uDirColor[i] * ndl * att;
    #ifdef USE_SPECULAR
    if (ndl > 0.0) {
      vec3 hv = -uDirDir[i] + viewDir;
      float hl = dot(hv, hv);
      vec3 h = hl > 1e-8 ? hv * inversesqrt(hl) : n;
      float nh = max(dot(n, h), 0.0);
      if (nh > 0.0) specLight += uDirColor[i] * pow(nh, uShininess) * uSpecular * att;
    }
    #endif
  }

  for (int i = 0; i < 4; i++) {
    if (i >= uPointCount) break;
    vec3 d = uPointPos[i] - vWorldPos;
    float dist = length(d);
    vec3 ldir = d / max(dist, 1e-4);
    float att = 1.0 / max(pow(max(dist, 1e-4), uPointDecay[i]), 0.01);
    if (uPointDist[i] > 0.0) {
      float pr = dist / uPointDist[i];
      float pr2 = pr * pr;
      att *= clamp(1.0 - pr2 * pr2, 0.0, 1.0);
    }
    float ndl = max(dot(n, ldir), 0.0);
    #ifdef USE_SHADOW
    if (8 + i == uShadowLight) att *= mix(1.0, pointShadowAt(vWorldPos, ndl, uPointPos[i]), uShadowStrength);
    #endif
    diffLight += uPointColor[i] * ndl * att;
    #ifdef USE_SPECULAR
    if (ndl > 0.0) {
      vec3 hv = ldir + viewDir;
      float hl = dot(hv, hv);
      vec3 h = hl > 1e-8 ? hv * inversesqrt(hl) : n;
      float nh = max(dot(n, h), 0.0);
      if (nh > 0.0) specLight += uPointColor[i] * pow(nh, uShininess) * uSpecular * att;
    }
    #endif
  }

  for (int i = 0; i < 4; i++) {
    if (i >= uSpotCount) break;
    vec3 d = uSpotPos[i] - vWorldPos;
    float dist = length(d);
    vec3 ldir = d / max(dist, 1e-4);
    float theta = dot(-ldir, normalize(uSpotDir[i]));
    float spotFactor = smoothstep(uSpotCosOuter[i], uSpotCosInner[i], theta);
    if (spotFactor <= 0.0) continue;
    float att = 1.0 / max(pow(max(dist, 1e-4), uSpotDecay[i]), 0.01);
    if (uSpotDist[i] > 0.0) {
      float pr = dist / uSpotDist[i];
      float pr2 = pr * pr;
      att *= clamp(1.0 - pr2 * pr2, 0.0, 1.0);
    }
    att *= spotFactor;
    float ndl = max(dot(n, ldir), 0.0);
    #ifdef USE_SHADOW
    if (4 + i == uShadowLight) att *= mix(1.0, shadowAt(vWorldPos, ndl), uShadowStrength);
    #endif
    diffLight += uSpotColor[i] * ndl * att;
    #ifdef USE_SPECULAR
    if (ndl > 0.0) {
      vec3 hv = ldir + viewDir;
      float hl = dot(hv, hv);
      vec3 h = hl > 1e-8 ? hv * inversesqrt(hl) : n;
      float nh = max(dot(n, h), 0.0);
      if (nh > 0.0) specLight += uSpotColor[i] * pow(nh, uShininess) * uSpecular * att;
    }
    #endif
  }

  vec3 envFill = vec3(0.0);
  if (uEnvHasMap > 0.5 && uEnvIntensity > 0.0 && uEnvMapIntensity > 0.0) {
    float ndvC = max(dot(n, viewDir), 0.0);
    float roughC = clamp(1.0 - sqrt(clamp(uShininess / 128.0, 0.0, 1.0)), 0.08, 0.78);
    float fresC = pow(1.0 - ndvC, 4.0) * (0.45 * (1.0 - roughC * 0.6)) + 0.05;
    vec3 reflC = reflect(-viewDir, n);
    vec3 irrC = m3dEvalSH(n);
    vec3 prefC = m3dSampleEnv(reflC, roughC * max(uEnvMaxMip, 0.0));
    envFill = (base.rgb * irrC * 0.85 + prefC * fresC * uSpecular) * ao * uEnvIntensity * uEnvMapIntensity;
  }

  outc = base.rgb * diffLight + specLight + envFill + emissiveTerm;
  #endif
  #endif

  #ifdef USE_FOG
  float d = length(uCameraPos - vWorldPos);
  float fd = d * uFogDensity;
  float f = uFogDensity > 0.0 ? 1.0 - exp(-(fd * fd)) : smoothstep(uFogNear, max(uFogNear + 1e-4, uFogFar), d);
  outc = mix(outc, m3dInput(uFogColor), f);
  #endif
  #ifdef USE_ALPHA_CORE
  float outAlpha = base.a;
  #elif defined(USE_ALPHA_FRINGE)
  float outAlpha = base.a;
  #else
  float outAlpha = base.a;
  #endif
  if (uShadeParams1.z > 0.5) {
    if (uShadeParams1.z < 1.5) {
      outc = base.rgb;
    } else if (uShadeParams1.z < 2.5) {
      outc = m3dInput(n * 0.5 + 0.5);
    } else if (uShadeParams1.z < 3.5) {
      outc = emissiveTerm;
    } else if (uShadeParams1.z < 4.5) {
      outc = vec3(ao);
    } else if (uShadeParams1.z < 5.5) {
      outc = m3dInput(vec3(m3dPassRough));
    } else if (uShadeParams1.z < 6.5) {
      outc = m3dInput(vec3(m3dPassMetal));
    } else {
      float mDist = length(uCameraPos - vWorldPos);
      float mist = clamp(1.0 - exp(-mDist * 0.075), 0.0, 1.0);
      outc = m3dInput(vec3(mist));
    }
  }
  fragColor = vec4(m3dOutput(outc), outAlpha);
  #endif
}`;

// Programa de profundidad del paso de sombras: solo escribe la profundidad.
export const SHADOW_VERT = `
uniform mat4 uLightMatrix;
#ifdef USE_ALPHATEST
out vec2 vUv;
out vec4 vColor;
uniform mat3 uUvMatrix;
#endif
void main() {
  #ifdef USE_ALPHATEST
  #ifdef USE_MAP_UV1
  vec2 rawUv = aUv1;
  #else
  vec2 rawUv = aUv;
  #endif
  vUv = (uUvMatrix * vec3(rawUv, 1.0)).xy;
  vColor = aColor;
  #endif
  gl_Position = uLightMatrix * MODEL_MATRIX * vec4(m3dPos, 1.0);
}`;

export const SHADOW_FRAG = `
#ifdef USE_ALPHATEST
in vec2 vUv;
in vec4 vColor;
uniform float uOpacity;
uniform float uAlphaCutoff;
#ifdef USE_MAP
uniform sampler2D uMap;
#endif
#endif
void main() {
  #ifdef USE_ALPHATEST
  float a = uOpacity;
  #ifdef USE_MAP
  a *= texture(uMap, vUv).a;
  #endif
  #ifdef USE_COLOR
  a *= vColor.a;
  #endif
  if (a < uAlphaCutoff) discard;
  #endif
}`;

export const SKY_VERT = `
out vec2 vNdc;
void main() {
  vec2 pos = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  vNdc = pos;
  gl_Position = vec4(pos, 0.9999, 1.0);
}`;

export const SKY_FRAG = `
in vec2 vNdc;
uniform mat4 uView;
uniform mat4 uProjection;
uniform sampler2D uEnvMap;
uniform float uSkyHasEnv;
uniform float uSkyGain;
uniform float uSkyNight;
uniform float uSkyRotation;
uniform float uSkyOpacity;
uniform float uSkyBlur;
uniform float uSkyMaxMip;
uniform vec3 uSkyBgColor;
uniform float uSkySsaaPass;
uniform float uSkySsaaCount;

float m3dSkyHash3(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

float m3dSkyNoise3(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(
      mix(m3dSkyHash3(i + vec3(0.0, 0.0, 0.0)), m3dSkyHash3(i + vec3(1.0, 0.0, 0.0)), f.x),
      mix(m3dSkyHash3(i + vec3(0.0, 1.0, 0.0)), m3dSkyHash3(i + vec3(1.0, 1.0, 0.0)), f.x),
      f.y
    ),
    mix(
      mix(m3dSkyHash3(i + vec3(0.0, 0.0, 1.0)), m3dSkyHash3(i + vec3(1.0, 0.0, 1.0)), f.x),
      mix(m3dSkyHash3(i + vec3(0.0, 1.0, 1.0)), m3dSkyHash3(i + vec3(1.0, 1.0, 1.0)), f.x),
      f.y
    ),
    f.z
  );
}

float m3dSkyFbm3(vec3 p) {
  float v = 0.0;
  float a = 0.52;
  for (int i = 0; i < 4; i++) {
    v += a * m3dSkyNoise3(p);
    p = p * 2.07 + vec3(1.7, -1.3, 0.9);
    a *= 0.48;
  }
  return v;
}

float m3dSkyNoise1(float x) {
  float i = floor(x);
  float f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(fract(sin(i * 127.1) * 43758.5453), fract(sin((i + 1.0) * 127.1) * 43758.5453), f);
}

vec4 m3dEvalMoon(vec3 dir, vec3 moonDir, float sharp) {
  float md = dot(dir, moonDir);
  if (md < 0.94 || sharp <= 0.001) return vec4(0.0);
  vec3 mRight = normalize(cross(vec3(0.0, 1.0, 0.0), moonDir));
  vec3 mUp = normalize(cross(moonDir, mRight));
  const float moonRad = 0.036;
  float ox = dot(dir, mRight) / moonRad;
  float oy = dot(dir, mUp) / moonRad;
  float r2 = ox * ox + oy * oy;

  // Corona lunar atmosférica suave
  float rLen = sqrt(max(r2, 1e-6));
  float haloInner = exp(-max(0.0, rLen - 0.95) * 2.8) * 0.14;
  float haloOuter = exp(-max(0.0, rLen - 0.90) * 0.72) * 0.045;
  vec3 col = vec3(0.72, 0.80, 0.96) * (haloInner + haloOuter) * sharp;

  float discMask = 0.0;
  if (r2 < 1.06) {
    float oz = sqrt(max(0.0, 1.0 - min(r2, 1.0)));
    vec3 mn = vec3(ox, oy, oz);
    float edge = smoothstep(1.015, 0.975, rLen);
    discMask = edge * sharp;

    // Mares basálticos realistas + cráteres y planicies brillantes
    vec3 mp = mn * 2.15 + vec3(1.4, -0.8, 0.5);
    float mariaBroad = m3dSkyFbm3(mp);
    float maria2 = m3dSkyFbm3(mn * 3.8 + vec3(-2.1, 1.2, 0.7));
    float mariaMask = smoothstep(0.43, 0.65, mariaBroad * 0.72 + maria2 * 0.28);
    float microCraters = m3dSkyFbm3(mn * 11.0 + vec3(0.4, 2.3, -1.7));
    float rayBright = smoothstep(0.68, 0.90, m3dSkyNoise3(mn * 6.5 - vec3(1.2, 0.9, 2.4)));

    // Albedo lunar auténtico (regolito marfil-plata y mares gris pizarra)
    vec3 highland = vec3(0.92, 0.90, 0.85) * (0.86 + 0.24 * microCraters + 0.14 * rayBright);
    vec3 mare = vec3(0.42, 0.43, 0.46) * (0.84 + 0.26 * microCraters);
    vec3 albedo = mix(highland, mare, mariaMask);

    // Fase gibosa tridimensional + relieve Hapke + leve luz cenicienta (Earthshine)
    vec3 sunM = normalize(vec3(-0.46, 0.28, 0.84));
    float ndl = max(dot(mn, sunM), 0.0);
    // Micro-sombra sutil cerca del terminador
    float bump = (microCraters - 0.5) * 0.35 * (1.0 - ndl);
    float lit = pow(clamp(ndl + bump, 0.0, 1.0), 0.60);
    float limb = 0.86 + 0.14 * pow(oz, 0.35);
    vec3 earthshine = vec3(0.022, 0.030, 0.048) * (1.0 - lit);
    vec3 moonRgb = albedo * (vec3(1.06, 1.03, 0.97) * lit * limb * 1.18 + earthshine);
    col = mix(col, moonRgb, discMask);
  }
  return vec4(col, discMask);
}

vec3 m3dEvalAurora(vec3 dir) {
  if (dir.y <= 0.01) return vec3(0.0);
  vec2 auAxis = normalize(vec2(0.16, -0.98));
  float invY = 1.0 / max(dir.y, 0.065);
  float distFade = smoothstep(0.015, 0.16, dir.y) * smoothstep(10.5, 2.4, invY);
  if (distFade <= 0.001) return vec3(0.0);

  vec3 acc = vec3(0.0);
  const int SLICES = 10;
  for (int i = 0; i < SLICES; i++) {
    float ht = float(i) / float(SLICES - 1);
    float h = mix(0.18, 0.66, ht);
    vec2 p = dir.xz * (invY * h);
    float uR = p.x * auAxis.x + p.y * auAxis.y;
    float vA = -p.x * auAxis.y + p.y * auAxis.x;

    // 3 arcos magnéticos curvados y plegados en S
    float w1 = 0.44 * sin(uR * 0.88 + 0.6) + 0.21 * sin(uR * 1.92 - 1.15) + 0.09 * cos(uR * 3.1 + 0.4);
    float w2 = 0.38 * sin(uR * 0.74 - 1.65) + 0.18 * cos(uR * 1.58 + 0.55);
    float w3 = 0.32 * sin(uR * 1.06 + 2.35) + 0.12 * sin(uR * 2.45 - 0.5);

    float d1 = abs(vA - 0.50 - w1);
    float d2 = abs(vA + 0.92 - w2);
    float d3 = abs(vA - 1.55 - w3);

    float c1 = exp(-d1 * d1 * 28.0);
    float c2 = exp(-d2 * d2 * 22.0) * 0.72;
    float c3 = exp(-d3 * d3 * 20.0) * 0.45;
    float curtain = c1 + c2 + c3;

    // Rayos verticales tipo cortina ("picket fence") sin píxeles
    float nA = m3dSkyNoise1(uR * 14.0 + 1.3);
    float nB = m3dSkyNoise1(uR * 31.0 - 4.7);
    float rays = 0.42 + 0.58 * (nA * 0.62 + nB * 0.38);
    float fineStreaks = 0.78 + 0.22 * sin(uR * 26.0 + nA * 4.5);

    // Perfil vertical: borde inferior nítido y luminoso -> corona superior etérea
    float lowEdge = smoothstep(0.0, 0.11, ht);
    float body = exp(-pow(max(0.0, ht - 0.10) * 2.35, 1.55));
    float density = curtain * rays * fineStreaks * lowEdge * body;

    // Espectro físico: franja inferior magenta/nitrógeno -> verde esmeralda -> cian -> violeta/carmesí
    float pinkBase = smoothstep(0.16, 0.01, ht) * 0.42;
    float violetTop = smoothstep(0.28, 0.88, ht);
    float crimsonTip = smoothstep(0.62, 0.98, ht) * 0.28;
    vec3 colBot = vec3(0.06, 0.92, 0.58);
    vec3 colTop = vec3(0.46, 0.16, 0.82);
    vec3 em = mix(colBot, colTop, violetTop);
    em += vec3(0.76, 0.14, 0.42) * pinkBase;
    em += vec3(0.55, 0.10, 0.28) * crimsonTip;

    acc += em * density * (1.85 / float(SLICES));
  }
  return acc * distFade;
}

void main() {
  float isOrtho = step(0.5, uProjection[3][3]);
  float px = uProjection[0][0];
  float py = uProjection[1][1];
  float safePx = px >= 0.0 ? max(px, 1e-4) : min(px, -1e-4);
  float safePy = py >= 0.0 ? max(py, 1e-4) : min(py, -1e-4);
  float cx = uProjection[2][0];
  float cy = uProjection[2][1];
  vec3 perspRay = vec3((vNdc.x + cx) / safePx, (vNdc.y + cy) / safePy, -1.0);
  vec3 orthoRay = vec3(vNdc.x * 0.16, vNdc.y * 0.16, -1.0);
  vec3 viewDir = normalize(mix(perspRay, orthoRay, isOrtho));
  vec3 dirRaw = normalize(vec3(
    dot(uView[0].xyz, viewDir),
    dot(uView[1].xyz, viewDir),
    dot(uView[2].xyz, viewDir)
  ));
  float cs = cos(uSkyRotation);
  float sn = sin(uSkyRotation);
  vec3 dir = vec3(dirRaw.x * cs + dirRaw.z * sn, dirRaw.y, -dirRaw.x * sn + dirRaw.z * cs);

  vec3 col;
  if (uSkyHasEnv > 0.5) {
    float u = atan(dir.z, dir.x) * 0.15915494309 + 0.5;
    float v = acos(clamp(dir.y, -1.0, 1.0)) * 0.31830988618;
    float blurClamped = clamp(uSkyBlur, 0.0, 1.0);
    float mip = blurClamped * max(uSkyMaxMip, 0.0);
    vec3 raw = textureLod(uEnvMap, vec2(u, v), mip).rgb * max(uSkyGain, 1.0);
    float sharp = 1.0 - smoothstep(0.0, 0.45, blurClamped);

    if (uSkyNight > 1.5 && dir.y > 0.0) {
      // Base nocturna polar limpia para reemplazar la aurora de baja res por cortinas nítidas en vivo
      float horiz = exp(-abs(dir.y) * 4.8);
      vec3 polarBase = vec3(0.004, 0.011, 0.032) + vec3(0.020, 0.036, 0.070) * horiz;
      raw = mix(raw, polarBase, sharp * 0.85);
    }

    vec3 moonDir = normalize(vec3(0.42, 0.66, -0.62));
    vec4 moonOverlay = uSkyNight > 0.5 ? m3dEvalMoon(dir, moonDir, sharp) : vec4(0.0);
    if (moonOverlay.a > 0.001) {
      raw *= (1.0 - moonOverlay.a * 0.92);
    }

    col = raw / (vec3(1.0) + raw * 0.32);

    if (uSkyNight > 0.5 && dir.y > 0.03) {
      vec3 sp = dir * 220.0;
      vec3 cell = floor(sp);
      vec3 f = fract(sp);
      vec3 rnd = fract(sin(vec3(
        dot(cell, vec3(127.1, 311.7, 74.7)),
        dot(cell, vec3(269.5, 183.3, 246.1)),
        dot(cell, vec3(113.5, 271.9, 124.6))
      )) * 43758.5453);
      float prob = smoothstep(0.991, 0.9994, rnd.x);
      vec3 center = 0.25 + 0.5 * rnd;
      float dist = length(f - center);
      float point = smoothstep(0.22, 0.02, dist);
      float star = prob * point * smoothstep(0.03, 0.25, dir.y) * (1.0 - moonOverlay.a);
      vec3 starTint = mix(vec3(0.75, 0.84, 1.0), vec3(1.0, 0.92, 0.78), rnd.y);
      col += starTint * (0.28 + 0.24 * rnd.z) * star * sharp;
    }

    if (uSkyNight > 1.5 && sharp > 0.001 && dir.y > 0.01) {
      vec3 au = m3dEvalAurora(dir) * sharp;
      // Mezcla suave tipo screen para respetar las estrellas detrás de la aurora
      col = col + au / (vec3(1.0) + au * 0.42);
    }

    if (uSkyNight > 0.5 && sharp > 0.001) {
      vec3 mTonemapped = moonOverlay.rgb / (vec3(1.0) + moonOverlay.rgb * 0.24);
      col = mix(col + mTonemapped * (1.0 - moonOverlay.a), mTonemapped, moonOverlay.a);
    }
  } else {
    float dy = dir.y;
    float up = clamp(dy, 0.0, 1.0);
    float down = clamp(-dy, 0.0, 1.0);
    float horizMix = pow(1.0 - up, 2.2);
    vec3 zenith = vec3(0.055, 0.165, 0.42);
    vec3 horizon = vec3(0.30, 0.46, 0.68);
    vec3 skyCol = mix(zenith, horizon, horizMix);
    vec3 sunDir = normalize(vec3(0.48, 0.54, 0.46));
    float sd = max(dot(dir, sunDir), 0.0);
    skyCol += vec3(0.18, 0.16, 0.12) * pow(sd, 10.0) + vec3(0.45, 0.42, 0.34) * pow(sd, 220.0);
    vec3 groundCol = mix(vec3(0.052, 0.068, 0.095), vec3(0.022, 0.028, 0.042), pow(down, 0.6));
    float skyFactor = smoothstep(-0.18, 0.0, dy);
    col = mix(groundCol, skyCol, skyFactor);
  }

  col = mix(m3dInput(uSkyBgColor), col, clamp(uSkyOpacity, 0.0, 1.0));

  vec3 outCol = m3dOutput(col);
  float isSsaa = step(1.5, uSkySsaaCount);
  vec2 skyCoord = gl_FragCoord.xy + vec2(uSkySsaaPass * 19.37, uSkySsaaPass * 37.73) * isSsaa;
  float ign = fract(52.9829189 * fract(dot(skyCoord, vec2(0.06711056, 0.00583715))));
  float ditherAmp = mix(1.0, 0.35, isSsaa) / 255.0;
  vec3 dither = ((ign - 0.5) * ditherAmp) * step(vec3(1e-4), outCol);
  fragColor = vec4(clamp(outCol + dither, 0.0, 1.0), 1.0);
}`;

