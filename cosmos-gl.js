// Procedural WebGL2/WebGL1 HDR astronomical shader engine with pooled FBO
// separable Gaussian bloom, ACES Filmic tone mapping, subtle film dither, and
// premultiplied-alpha compositing into Canvas2D. Gracefully falls back to
// single-pass rendering (and Canvas2D when WebGL is unavailable).

const VERTEX_SHADER = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const COMMON_GLSL = `
precision highp float;
varying vec2 vUv;

const float PI = 3.14159265359;
const float TAU = 6.28318530718;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float hash13(vec3 p3) {
  p3 = fract(p3 * 0.1031);
  p3 += dot(p3, p3.zyx + 31.32);
  return fract((p3.x + p3.y) * p3.z);
}

vec3 hash33(vec3 p3) {
  p3 = fract(p3 * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yxz + 33.33);
  return fract((p3.xxy + p3.yxx) * p3.zyx);
}

float vnoise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash12(i + vec2(0.0, 0.0)), hash12(i + vec2(1.0, 0.0)), u.x),
    mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float vnoise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  float n000 = hash13(i + vec3(0.0, 0.0, 0.0));
  float n100 = hash13(i + vec3(1.0, 0.0, 0.0));
  float n010 = hash13(i + vec3(0.0, 1.0, 0.0));
  float n110 = hash13(i + vec3(1.0, 1.0, 0.0));
  float n001 = hash13(i + vec3(0.0, 0.0, 1.0));
  float n101 = hash13(i + vec3(1.0, 0.0, 1.0));
  float n011 = hash13(i + vec3(0.0, 1.0, 1.0));
  float n111 = hash13(i + vec3(1.0, 1.0, 1.0));
  float nx00 = mix(n000, n100, u.x);
  float nx10 = mix(n010, n110, u.x);
  float nx01 = mix(n001, n101, u.x);
  float nx11 = mix(n011, n111, u.x);
  return mix(mix(nx00, nx10, u.y), mix(nx01, nx11, u.y), u.z);
}

mat2 rot2(float a) {
  float c = cos(a), s = sin(a);
  return mat2(c, -s, s, c);
}

float fbm2(vec2 p) {
  float v = 0.0, a = 0.5;
  mat2 m = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 5; i++) {
    v += a * vnoise2(p);
    p = m * p * 2.04 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return v;
}

float fbm3(vec3 p) {
  float v = 0.0, a = 0.52;
  for (int i = 0; i < 5; i++) {
    v += a * vnoise3(p);
    p = p * 2.03 + vec3(1.9, -2.7, 3.1);
    a *= 0.48;
  }
  return v;
}

float fbm3Low(vec3 p) {
  float v = 0.0, a = 0.54;
  for (int i = 0; i < 4; i++) {
    v += a * vnoise3(p);
    p = p * 2.05 + vec3(-1.3, 2.4, 1.7);
    a *= 0.48;
  }
  return v;
}

float ridged2(vec2 p) {
  float sum = 0.0, amp = 0.5, tot = 0.0;
  mat2 m = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 5; i++) {
    float n = 1.0 - abs(2.0 * vnoise2(p) - 1.0);
    sum += amp * n * n;
    tot += amp;
    p = m * p * 2.09 + vec2(3.7, 5.1);
    amp *= 0.52;
  }
  return sum / max(tot, 1e-4);
}

float ridged3(vec3 p) {
  float sum = 0.0, amp = 0.5, tot = 0.0;
  for (int i = 0; i < 4; i++) {
    float n = 1.0 - abs(2.0 * vnoise3(p) - 1.0);
    sum += amp * n * n;
    tot += amp;
    p = p * 2.11 + vec3(7.3, -4.1, 2.9);
    amp *= 0.52;
  }
  return sum / max(tot, 1e-4);
}

vec3 warp3(vec3 p, float k, float s) {
  return p + k * vec3(
    fbm3Low(p + vec3(s, 0.0, 0.0)),
    fbm3Low(p + vec3(0.0, s + 19.7, 0.0)),
    fbm3Low(p + vec3(0.0, 0.0, s + 41.3))
  );
}

// Planck blackbody chromaticity fit (1700K - 30000K) normalized near unit luminance.
vec3 blackbody(float T) {
  float t = clamp(T, 1700.0, 30000.0) * 0.01;
  float r, g, b;
  if (t <= 66.0) {
    r = 255.0;
    g = 99.4708025861 * log(t) - 161.1195681661;
  } else {
    r = 329.698727446 * pow(t - 60.0, -0.1332047592);
    g = 288.1221695283 * pow(t - 60.0, -0.0755148492);
  }
  if (t >= 66.0) {
    b = 255.0;
  } else if (t <= 19.0) {
    b = 0.0;
  } else {
    b = 138.5177312231 * log(t - 10.0) - 305.0447927307;
  }
  vec3 c = clamp(vec3(r, g, b) / 255.0, 0.0, 1.0);
  return c / max(dot(c, vec3(0.2126, 0.7152, 0.0722)), 1e-3);
}

vec3 aces(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}
`;

// Post-processing shaders (adapted from Schwarzschild HDR bloom pipeline).
const BRIGHT_EXTRACT_SHADER = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform float uThresh;
uniform vec2 uUvScale;
uniform vec2 uUvMax;

void main() {
  vec2 uv = clamp(vUv * uUvScale, vec2(0.0), uUvMax);
  vec3 c = texture2D(uTex, uv).rgb;
  c = min(max(c, vec3(0.0)), vec3(32.0));
  if (uThresh < 0.0) {
    gl_FragColor = vec4(c, 1.0);
    return;
  }
  float l = max(max(c.r, c.g), c.b);
  float k = max(l - uThresh, 0.0);
  k = k / (k + 0.65);
  gl_FragColor = vec4(c * k, 1.0);
}
`;

const GAUSSIAN_BLUR_SHADER = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uDir;
uniform vec2 uUvScale;
uniform vec2 uUvMax;

void main() {
  vec2 uv0 = clamp(vUv * uUvScale, vec2(0.0), uUvMax);
  vec2 o1 = uDir * 1.3846153846;
  vec2 o2 = uDir * 3.2307692308;
  vec3 s = texture2D(uTex, uv0).rgb * 0.2270270270;
  s += texture2D(uTex, clamp(uv0 + o1, vec2(0.0), uUvMax)).rgb * 0.3162162162;
  s += texture2D(uTex, clamp(uv0 - o1, vec2(0.0), uUvMax)).rgb * 0.3162162162;
  s += texture2D(uTex, clamp(uv0 + o2, vec2(0.0), uUvMax)).rgb * 0.0702702703;
  s += texture2D(uTex, clamp(uv0 - o2, vec2(0.0), uUvMax)).rgb * 0.0702702703;
  gl_FragColor = vec4(s, 1.0);
}
`;

const COMPOSITE_TONEMAP_SHADER = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uScene;
uniform sampler2D uBloomHalf;
uniform sampler2D uBloomQuarter;
uniform vec2 uUvScale;
uniform vec2 uUvMax;
uniform vec2 uHalfScale;
uniform vec2 uHalfMax;
uniform vec2 uQuarterScale;
uniform vec2 uQuarterMax;
uniform float uBloom;
uniform float uExposure;
uniform float uSeed;

vec3 aces(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

float h21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

void main() {
  vec2 uv = clamp(vUv * uUvScale, vec2(0.0), uUvMax);
  vec4 scene = texture2D(uScene, uv);
  vec3 bh = texture2D(uBloomHalf, clamp(vUv * uHalfScale, vec2(0.0), uHalfMax)).rgb;
  vec3 bq = texture2D(uBloomQuarter, clamp(vUv * uQuarterScale, vec2(0.0), uQuarterMax)).rgb;
  vec3 bl = (bh * 0.72 + bq * 0.58) * uBloom;

  vec3 hdr = max(scene.rgb, vec3(0.0)) + max(bl, vec3(0.0));
  vec3 mapped = aces(hdr * uExposure);
  float dither = (h21(uv * 1024.0 + uSeed) - 0.5) * 0.008;
  mapped = clamp(mapped + dither, 0.0, 1.0);

  float blLum = max(bl.r, max(bl.g, bl.b)) * uExposure;
  float blAlpha = clamp(blLum / (blLum + 0.52), 0.0, 1.0);
  float outAlpha = clamp(max(scene.a, blAlpha), 0.0, 1.0);
  if (outAlpha < 0.002) { gl_FragColor = vec4(0.0); return; }
  gl_FragColor = vec4(mapped * outAlpha / max(outAlpha, 1.0), outAlpha);
}
`;

// 1. Deep-space astrophotography backdrop (specialized per page style via SKY_STYLE define for fast compile).
const SKY_BACKDROP_SHADER = COMMON_GLSL + `
#ifndef SKY_STYLE
#define SKY_STYLE 0
#endif
uniform float uTime;
uniform float uSeed;
uniform vec2 uAspect;
uniform float uBandAngle;
uniform float uBandOffset;
uniform float uBandGain;
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform vec2 uClusterPos;
uniform float uClusterStrength;
uniform int uStyle;
uniform vec2 uPointer;
uniform float uScroll;

// Lightweight background micro-star dust layer (Canvas2D paints primary sharp twinkling stars).
vec3 clusterStars(vec2 p, float scale, float density, float lumScale, float seed, float mask) {
  vec2 g = p * scale;
  vec2 id = floor(g);
  vec2 f = fract(g);
  vec3 sum = vec3(0.0);
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 cell = id + vec2(float(i), float(j));
      vec3 h = hash33(vec3(cell, seed));
      if (h.z > density * (0.4 + 1.4 * mask)) continue;
      vec2 dp = g - (cell + 0.15 + 0.70 * h.xy);
      float d2 = dot(dp, dp);
      vec3 h2 = hash33(vec3(cell + 73.1, seed + 11.7));
      float flux = lumScale * pow(max(h2.x, 0.008), -0.58);
      float I = flux * exp(-d2 / 0.0018);
      if (I < 0.01) continue;
      float tw = 0.8 + 0.2 * sin(uTime * (0.9 + h2.z * 1.4) + h2.z * 37.0);
      sum += mix(vec3(0.76, 0.88, 1.0), vec3(1.0), h2.y) * I * tw;
    }
  }
  return sum;
}

// Organic gossamer celestial filament / string of light with lightweight 2-octave noise & traveling starlight pulses.
float lightString(vec2 p, float baseY, float amp, float freq, float speed, float width, float phase) {
  float n1 = vnoise2(vec2(p.x * 2.1 + uTime * speed * 0.42 + phase, p.y * 1.4 - uTime * 0.08));
  float n2 = vnoise2(vec2(p.x * 4.3 - uTime * speed * 0.25 + phase * 1.7, p.y * 2.8 + phase));
  float turb = ((n1 * 0.68 + n2 * 0.32) - 0.5) * amp * 1.15;
  float sway = sin(p.x * freq + uTime * speed + phase) * amp
             + sin(p.x * (freq * 1.73) - uTime * (speed * 0.68) + phase * 1.7) * (amp * 0.34)
             + turb;
  float dist = abs(p.y - (baseY + sway));
  float wVar = width * (0.75 + 0.85 * n2);
  float core = exp(-dist * dist / max(wVar * wVar * 2.4, 1e-6)) * 0.52;
  float halo = exp(-dist / max(wVar * 7.5, 1e-4)) * 0.24;
  float wispBreak = 0.48 + 0.52 * (1.0 - abs(2.0 * vnoise2(vec2(p.x * 3.2 - uTime * 0.16, p.y * 3.2 + phase)) - 1.0));
  float pulse = 0.38 + 0.62 * pow(0.5 + 0.5 * sin(p.x * 2.4 - uTime * (0.55 + abs(speed) * 0.7) + phase * 2.3), 3.0);
  float fadeEnds = smoothstep(1.12, 0.36, abs(p.x));
  return (core + halo) * wispBreak * pulse * fadeEnds;
}

void main() {
  vec2 p = (vUv - 0.5) * uAspect;
  float edgeX = smoothstep(0.0, 0.04, vUv.x) * smoothstep(1.0, 0.96, vUv.x);
  float edgeY = smoothstep(0.0, 0.04, vUv.y) * smoothstep(1.0, 0.96, vUv.y);

  vec2 ptrP = (vec2(uPointer.x, 1.0 - uPointer.y) - 0.5) * uAspect;
  float ptrDist = length(p - ptrP);
  float ptrGlow = exp(-ptrDist * ptrDist * 5.2);
  float tFlow = uTime * 0.14;
  float scrollPhase = uScroll * 1.65;

  float centerQuiet = 0.46 + 0.54 * smoothstep(0.22, 0.92, length(p * vec2(0.72, 1.05)));
  vec3 col = vec3(0.0);

  vec2 bp = rot2(uBandAngle) * (p - vec2(0.0, uBandOffset));
  float bandCore = exp(-bp.y * bp.y * 22.0);
  float bandWide = exp(-bp.y * bp.y * 9.0);
  vec2 warp = vec2(
    fbm2(bp * 2.2 + vec2(uSeed * 5.1 + tFlow * 0.34, 1.3 - tFlow * 0.18 + scrollPhase * 0.12)),
    fbm2(bp * 2.2 + vec2(3.7 - tFlow * 0.22, uSeed * 4.3 + tFlow * 0.28))
  );
  vec2 q = bp + (warp - 0.5) * 0.52;
  float clump = fbm2(q * 2.7 + vec2(tFlow * 0.42, uSeed * 2.9 - tFlow * 0.15));
  float dustFil = ridged2(q * 3.8 + vec2(2.4 + tFlow * 0.26, -1.7 + tFlow * 0.12));
  float rift = smoothstep(0.28, 0.84, dustFil) * (0.42 + 0.58 * fbm2(q * 1.9 + vec2(8.3, tFlow * 0.18)));
  float tau = bandCore * rift * 3.0;
  vec3 ext = exp(-tau * vec3(1.0, 1.26, 1.56));

#if SKY_STYLE == 0
  // Home (orbital-frontier): sweeping diagonal sapphire-silver Milky Way dust river + animated light-strings.
  float milky = bandWide * smoothstep(0.30, 0.84, clump);
  vec3 bandCol = mix(uColorA, uColorB, smoothstep(0.28, 0.78, warp.x)) * milky * ext * uBandGain * 0.92;
  float knotMask = bandCore * smoothstep(0.56, 0.90, ridged2(q * 5.4 + vec2(4.1 + tFlow * 0.35, -tFlow * 0.2))) * (1.0 - smoothstep(0.76, 0.98, rift));
  bandCol += mix(uColorB, vec3(0.42, 0.74, 1.0), 0.58) * knotMask * uBandGain * 0.85;
  float s1 = lightString(bp, 0.03, 0.065, 2.8, 0.34, 0.0055, uSeed * 6.0);
  float s2 = lightString(bp, -0.055, 0.048, 3.6, -0.28, 0.0042, uSeed * 6.0 + 2.1);
  float s3 = lightString(bp, 0.11, 0.038, 2.2, 0.22, 0.0038, uSeed * 6.0 + 4.4);
  bandCol += vec3(0.48, 0.76, 1.0) * (s1 * 0.34 + s2 * 0.24) + vec3(0.84, 0.90, 1.0) * s3 * 0.18;
  bandCol *= (1.0 + ptrGlow * 0.42);
  col += bandCol * centerQuiet;
#elif SKY_STYLE == 1
  vec2 ap = vec2(p.x * 1.15, p.y * 0.65);
  float wispN = fbm2(ap * 2.8 + vec2(uSeed * 3.1, -tFlow * 0.45));
  float curtain = ridged2(vec2(ap.x * 3.4 + wispN * 0.8, ap.y * 1.2 - tFlow * 0.32));
  float leftEdge = smoothstep(-0.18, -0.82, p.x);
  vec3 wisp = mix(vec3(0.06, 0.24, 0.34), vec3(0.18, 0.54, 0.68), wispN) * smoothstep(0.48, 0.88, curtain) * leftEdge * 0.22;
  float s1 = lightString(rot2(1.42) * (p - vec2(-0.56, 0.0)), 0.0, 0.05, 3.2, 0.30, 0.0045, uSeed * 5.0);
  col += (wisp + vec3(0.32, 0.78, 0.86) * s1 * 0.16 * (0.65 + ptrGlow * 0.6));
#elif SKY_STYLE == 2
  float wCurve = p.y - (sin(p.x * 1.65 + tFlow * 0.35 + scrollPhase * 0.4) * 0.14 - 0.04);
  float arcMask = exp(-wCurve * wCurve * 44.0);
  float stream = smoothstep(0.46, 0.88, fbm2(vec2(p.x * 2.8 - tFlow * 0.48, wCurve * 7.5 + uSeed * 3.0)));
  vec3 goldStream = mix(vec3(0.24, 0.14, 0.06), vec3(0.76, 0.50, 0.22), stream) * arcMask * 0.18;
  vec2 rp = p - vec2(0.56, 0.22);
  float gravWave = exp(-abs(length(rp) - (0.34 + 0.04 * sin(tFlow * 1.1))) * 18.0) * smoothstep(0.45, 0.92, ridged2(rp * 4.5 + tFlow * 0.25));
  float l1 = lightString(rot2(-0.14) * p, -0.08, 0.075, 2.5, 0.36, 0.0044, uSeed * 7.0);
  float l2 = lightString(rot2(0.24) * p, 0.16, 0.052, 3.4, -0.26, 0.0036, uSeed * 7.0 + 1.9);
  vec3 warpCol = goldStream + vec3(0.92, 0.64, 0.30) * (gravWave * 0.22 + l1 * 0.24 + l2 * 0.16);
  warpCol *= (1.0 + ptrGlow * 0.65);
  col += warpCol * (0.48 + 0.52 * centerQuiet);
#elif SKY_STYLE == 3
  vec2 sp = rot2(0.38) * p;
  vec2 sw = vec2(fbm2(sp * 2.2 + vec2(tFlow * 0.36, uSeed * 4.0)), fbm2(sp * 2.4 + vec2(-2.1, -tFlow * 0.28)));
  float plume = fbm2(sp * 2.6 + (sw - 0.5) * 1.05 + vec2(tFlow * 0.22, 0.0));
  float fil = ridged2(sp * 4.2 + sw * 0.9 - vec2(tFlow * 0.3, 0.0));
  float cornerMask = smoothstep(0.18, 0.92, length(p * vec2(0.82, 1.0)));
  vec3 indigo = vec3(0.14, 0.15, 0.38) * smoothstep(0.36, 0.84, plume) * 0.46;
  vec3 copper = vec3(0.76, 0.44, 0.20) * smoothstep(0.50, 0.90, fil) * 0.34;
  float s1 = lightString(rot2(0.38) * p, -0.18, 0.075, 2.9, 0.32, 0.0052, uSeed * 4.2);
  float s2 = lightString(rot2(-0.34) * p, 0.22, 0.052, 3.8, -0.25, 0.0038, uSeed * 4.2 + 2.6);
  vec3 forge = (indigo + copper) * cornerMask + vec3(0.96, 0.72, 0.38) * (s1 * 0.26 + s2 * 0.18);
  forge *= (1.0 + ptrGlow * 0.45);
  col += forge * centerQuiet;
#elif SKY_STYLE == 4
  float milky = bandWide * smoothstep(0.42, 0.86, clump);
  vec3 bandCol = mix(uColorA, vec3(0.16, 0.48, 0.78), smoothstep(0.28, 0.84, warp.x)) * milky * ext * uBandGain * 0.68;
  float knotMask = bandCore * smoothstep(0.60, 0.90, ridged2(q * 5.2 + vec2(tFlow * 0.38, -tFlow * 0.22)));
  bandCol += vec3(0.32, 0.72, 1.0) * knotMask * uBandGain * 0.62;
  float s1 = lightString(rot2(-0.28) * p, 0.08, 0.058, 3.1, 0.38, 0.0046, uSeed * 8.1);
  bandCol += vec3(0.46, 0.82, 1.0) * s1 * 0.22;
  bandCol *= (1.0 + ptrGlow * 0.48);
  col += bandCol * centerQuiet;
  if (uClusterStrength > 0.01) {
    vec2 cp = p - uClusterPos;
    float cd = length(cp * vec2(0.95, 1.24));
    float cMask = exp(-cd * cd * 11.0);
    if (cMask > 0.002) {
      float dustWisp = ridged2(cp * 6.2 + warp * 1.15 + vec2(uSeed * 4.3 + tFlow * 0.32, -tFlow * 0.18));
      float cloud = fbm2(cp * 3.8 + vec2(uSeed * 2.1 - tFlow * 0.24, -2.7 + tFlow * 0.20));
      vec3 refl = mix(vec3(0.06, 0.20, 0.52), vec3(0.32, 0.64, 1.0), smoothstep(0.30, 0.84, dustWisp));
      col += refl * cMask * (0.25 + 0.58 * dustWisp * cloud) * uClusterStrength * (0.58 + ptrGlow * 0.35);
      col += clusterStars(cp * 1.4, 24.0, 0.48, 0.036, uSeed * 41.0 + 7.0, cMask) * cMask * uClusterStrength * 1.85;
    }
  }
#elif SKY_STYLE == 5
  vec2 lp = vec2(p.x, p.y);
  float margin = smoothstep(0.38, 0.84, abs(p.x));
  float sL1 = lightString(rot2(1.48) * (lp - vec2(-0.74, 0.0)), 0.0, 0.055, 2.6, 0.32, 0.0046, uSeed * 3.3);
  float sL2 = lightString(rot2(1.52) * (lp - vec2(-0.68, 0.0)), 0.0, 0.036, 3.9, -0.24, 0.0032, uSeed * 3.3 + 2.4);
  float sR1 = lightString(rot2(-1.46) * (lp - vec2(0.75, 0.0)), 0.0, 0.052, 2.8, -0.30, 0.0046, uSeed * 3.3 + 1.1);
  float sR2 = lightString(rot2(-1.53) * (lp - vec2(0.69, 0.0)), 0.0, 0.034, 4.1, 0.26, 0.0032, uSeed * 3.3 + 3.8);
  float dust = smoothstep(0.50, 0.88, fbm2(p * 3.0 + vec2(tFlow * 0.22, -tFlow * 0.16))) * margin;
  vec3 violetSilk = vec3(0.58, 0.50, 0.92) * (sL1 * 0.32 + sR1 * 0.30)
                  + vec3(0.84, 0.82, 0.98) * (sL2 * 0.22 + sR2 * 0.22)
                  + vec3(0.18, 0.14, 0.36) * dust * 0.26;
  violetSilk *= (1.0 + ptrGlow * 0.55);
  col += violetSilk;
#else
  vec2 vp = p - vec2(0.32, 0.08);
  float vr = length(vp);
  float vang = atan(vp.y, vp.x) + vr * 2.2 - tFlow * 0.42;
  vec2 periodicAng = vec2(cos(vang), sin(vang)) * (1.5 + vr * 2.4);
  float riftWave = ridged2(periodicAng + vec2(-tFlow * 0.22, uSeed * 4.0));
  float riftBand = exp(-pow(abs(vr - 0.52) * 4.2, 2.0)) * smoothstep(0.42, 0.88, riftWave);
  float s1 = lightString(rot2(-0.38) * p, 0.02, 0.072, 2.9, 0.42, 0.0052, uSeed * 5.7);
  vec3 crimsonVoid = mix(vec3(0.24, 0.08, 0.22), vec3(0.68, 0.18, 0.26), smoothstep(0.3, 0.8, riftWave)) * riftBand * 0.38
                   + vec3(0.86, 0.32, 0.38) * s1 * 0.26;
  crimsonVoid *= (1.0 + ptrGlow * 0.55);
  col += crimsonVoid;
#endif

  col *= 0.86;
  // Soft ambient pointer nebula shimmer on dark space.
  col += mix(uColorB, vec3(0.46, 0.68, 0.96), 0.5) * ptrGlow * vnoise2(p * 4.0 + vec2(tFlow * 0.4, -tFlow * 0.3)) * 0.085;

  col = max(col - vec3(0.010), vec3(0.0));
  col = aces(col * 1.24);
  float lum = max(col.r, max(col.g, col.b));
  float alpha = clamp(smoothstep(0.008, 0.14, lum) * edgeX * edgeY, 0.0, 1.0);
  gl_FragColor = vec4(col * alpha, alpha);
}
`;

// 2. Relativistic Gargantua Black Hole (Schwarzschild RK2 geodesic integration + filamentous Doppler plasma).
const BLACK_HOLE_SHADER = COMMON_GLSL + `
uniform float uTime;
uniform float uSeed;
uniform float uAlpha;
uniform float uTilt;
uniform float uRoll;

vec3 diskSample(vec3 hit, vec3 dir) {
  float rIn = 2.65;
  float rOut = 10.6;
  float r = length(hit.xz);
  float fadeIn = smoothstep(rIn, rIn + 0.35, r);
  float fadeOut = 1.0 - smoothstep(rOut * 0.46, rOut, r);
  float fade = fadeIn * fadeOut;
  if (fade <= 0.002) return vec3(0.0);

  float u = clamp((r - rIn) / (rOut - rIn), 0.0, 1.0);
  float ang = atan(hit.z, hit.x);
  // Differential Keplerian shear creates silky concentric spun-plasma filaments.
  float omega = 1.85 / pow(max(r, 1.0), 1.35);
  // Periodic azimuth avoids a seam and unbounded winding over long visits.
  float azimuth = ang - uTime * .38 + uSeed * 6.2831;
  float shear = sin(azimuth - omega * 6.5) * 2.0 + cos(azimuth * 3.0) * .4;

  // High-frequency radial rings + silky azimuthally sheared molten plasma streaks.
  float ring1 = 0.5 + 0.5 * sin(r * 9.5 + vnoise2(vec2(r * 2.0, shear * 1.4)) * 3.4);
  float ring2 = 0.5 + 0.5 * sin(r * 21.0 - vnoise2(vec2(r * 3.8, shear * 0.85)) * 2.6);
  float streak1 = fbm2(vec2(r * 2.8 + uSeed * 5.0, shear * 1.25));
  float streak2 = ridged2(vec2(r * 5.2 - uTime * 0.085, shear * 0.75 + streak1 * 1.25));
  float wispy = mix(0.36 + 0.72 * streak1, 0.28 + 0.82 * streak2, 0.52);
  float filaments = wispy * (0.45 + 0.52 * ring1 * ring1 + 0.19 * ring2);

  // Hot knots sweep through the disk at different orbital velocities.
  float knot = pow(max(0.0, cos(ang - uTime * .85 - r * .47)), 14.0);
  float arc = pow(max(0.0, cos(ang - uTime * .51 - r * .28 + 2.8)), 8.0);
  filaments *= .84 + 1.38 * knot + .83 * arc;

  // Subtle dark dust lanes separating incandescent plasma ribbons.
  float dustGap = smoothstep(0.68, 0.94, vnoise2(vec2(r * 4.4 + 1.9, shear * 0.82)));
  filaments *= (1.0 - dustGap * 0.59 * smoothstep(0.18, 0.72, u));

  // Relativistic orbital velocity & Doppler beaming.
  float v = clamp(sqrt(0.5 / max(r - 1.0, 0.5)), 0.0, 0.88);
  vec3 tang = normalize(vec3(-hit.z, 0.0, hit.x));
  float mu = dot(tang, -dir);
  float dop = sqrt(max(1.0 - v * v, 0.05)) / max(1.0 - v * mu, 0.15);
  float gravRedshift = sqrt(max(1.0 - 1.0 / r, 0.04));
  float shift = dop * gravRedshift;

  // Ominous abyssal thermal palette: razor white-gold photon crest -> dark ember -> blood crimson -> phantom indigo outer halo.
  vec3 cCore = vec3(1.0, 0.96, 0.86);
  vec3 cAmber = vec3(1.0, 0.44, 0.12);
  vec3 cCopper = vec3(0.58, 0.10, 0.08);
  vec3 cEdge = vec3(0.18, 0.14, 0.34);
  vec3 col = mix(cCore, cAmber, smoothstep(0.0, 0.24, u));
  col = mix(col, cCopper, smoothstep(0.20, 0.62, u));
  col = mix(col, cEdge, smoothstep(0.55, 0.98, u) * 0.62 * (1.0 - filaments * 0.42));
  // Sharper approaching Doppler glare.
  col = mix(col, vec3(1.0, 0.98, 0.95), clamp((shift - 1.06) * 0.78, 0.0, 0.68));

  float radialProfile = pow(max(1.0 - sqrt(rIn * 0.90 / r), 0.0), 0.36) * pow(rIn / r, 1.18);
  float beam = pow(clamp(shift, 0.42, 1.85), 1.85);
  float intensity = radialProfile * filaments * beam * 6.4 * fade;
  return col * intensity;
}

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float edge = 1.0 - smoothstep(0.78, 1.0, length(p));
  if (edge <= 0.001) { gl_FragColor = vec4(0.0); return; }

  p = rot2(uRoll) * p;
  float camDist = 20.5;
  vec3 ro = vec3(0.0, sin(uTilt) * camDist, cos(uTilt) * camDist);
  vec3 fw = normalize(-ro);
  vec3 rt = normalize(cross(vec3(0.0, 1.0, 0.0), fw));
  vec3 up = cross(fw, rt);
  vec3 rd = normalize(fw + (p.x * rt + p.y * up) * 0.58);

  vec3 pos = ro;
  vec3 vel = rd;
  vec3 hv = cross(pos, vel);
  float h2 = dot(hv, hv);

  vec3 accum = vec3(0.0);
  float trans = 1.0;
  bool captured = false;
  float minR = 100.0;

  for (int i = 0; i < 92; i++) {
    float r2 = dot(pos, pos);
    float r = sqrt(r2);
    minR = min(minR, r);
    if (r < 1.04) { captured = true; break; }
    if (r > 28.0 && dot(pos, vel) > 0.0) break;

    float dt = clamp((r - 1.0) * 0.25, 0.04, 0.65);
    // RK2 null-geodesic integration in Schwarzschild metric.
    vec3 a1 = -1.5 * h2 * pos / max(r2 * r2 * r, 0.08);
    vec3 pm = pos + vel * (dt * 0.5);
    vec3 vm = vel + a1 * (dt * 0.5);
    float rm2 = dot(pm, pm);
    vec3 a2 = -1.5 * h2 * pm / max(rm2 * rm2 * sqrt(rm2), 0.08);
    vec3 nextPos = pos + vm * dt;
    // Preserve the changing coordinate speed around the photon orbit.
    vec3 nextVel = vel + a2 * dt;

    if (dot(nextPos, nextPos) < 1.04) { captured = true; break; }

    // Continuous equatorial disk crossing test for both upper & lower lensed arches.
    if (pos.y * nextPos.y <= 0.0) {
      float f = abs(pos.y) / max(abs(pos.y - nextPos.y), 1e-5);
      vec3 hit = mix(pos, nextPos, f);
      float hr = length(hit.xz);
      if (hr > 2.55 && hr < 10.6) {
        vec3 dCol = diskSample(hit, normalize(mix(vel, nextVel, f)));
        float dLum = max(dCol.r, max(dCol.g, dCol.b));
        float dAlpha = clamp(dLum * 0.68, 0.0, 0.94);
        accum += trans * dCol;
        trans *= (1.0 - dAlpha * 0.82);
        if (trans < 0.03) break;
      }
    }
    pos = nextPos;
    vel = nextVel;
  }

  // Ominous crisp Einstein photon sphere + subtle indigo gravitational lensing aura.
  float ringShimmer = 0.92 + 0.16 * sin(uTime * 1.4 + atan(vel.y, vel.x) * 3.0);
  float boundary = abs(sqrt(h2) - 2.598);
  float photon = exp(-boundary * 13.5) * 1.18 * ringShimmer;
  float subRing = captured ? 0.0 : exp(-abs(minR - 1.85) * 7.2) * 0.56;
  float dreadHalo = captured ? 0.0 : exp(-boundary * 1.9) * 0.14;
  accum += mix(vec3(1.0, 0.95, 0.85), vec3(0.92, 0.34, 0.14), clamp((minR - 1.35) * 0.85, 0.0, 1.0)) * (photon + subRing) * trans;
  accum += vec3(0.24, 0.14, 0.44) * dreadHalo * trans;

  // Faint background micro-stars sheared tangentially near the Einstein ring.
  if (!captured && minR < 5.5) {
    float ang = atan(vel.y, vel.x);
    float s = vnoise2(vec2(ang * 26.0 + uSeed * 13.0, length(vel.xy) * 19.0));
    float arc = pow(max(s, 0.0), 22.0) * (1.0 - smoothstep(2.0, 5.5, minR)) * 0.85;
    accum += vec3(0.84, 0.90, 1.0) * arc * trans;
  }

  float lum = max(accum.r, max(accum.g, accum.b));
  float shadowAlpha = captured ? 1.0 : 0.0;
  float alpha = clamp(max(shadowAlpha, clamp(lum * 1.05, 0.0, 1.0)) * edge * uAlpha, 0.0, 1.0);
  gl_FragColor = vec4(accum * edge * uAlpha, alpha);
}
`;

// 3. Planetary Horizon Sunrise (Ref #5: monumental dark limb, sapphire Rayleigh rim, volumetric star flare).
const SUNRISE_SHADER = COMMON_GLSL + `
uniform float uTime;
uniform float uSeed;
uniform float uAlpha;
uniform float uProgress;

void main() {
  vec2 p = (vUv * 2.0 - 1.0) * vec2(1.42, 1.0);
  float edge = smoothstep(1.0, 0.86, max(abs(vUv.x * 2.0 - 1.0), abs(vUv.y * 2.0 - 1.0)));
  if (edge <= 0.001) { gl_FragColor = vec4(0.0); return; }

  // Monumental planetary sphere centered off the left edge so the curved limb sweeps across frame.
  vec2 center = vec2(-1.42, -0.14);
  float R = 1.48;
  vec2 d = p - center;
  float dist = length(d);
  vec2 n2 = d / max(dist, 1e-4);

  // Rising star emerging smoothly right along the sunlit limb.
  float rise = smoothstep(0.05, 0.88, uProgress);
  float sunAngle = mix(-0.18, 0.04, uProgress);
  float sunDist = R + mix(-0.025, 0.022, rise);
  vec2 sunPos = center + vec2(cos(sunAngle), sin(sunAngle)) * sunDist;
  vec2 toSun = p - sunPos;
  float sd = length(toSun);
  float sAng = atan(toSun.y, toSun.x);

  // Subtle cloud & ocean relief catching twilight scatter right inside the dark limb.
  vec3 col = vec3(0.0);
  float alpha = 0.0;
  float inside = smoothstep(R + 0.008, R - 0.008, dist);

  // Volumetric Rayleigh + Mie atmospheric scatter hugging the outer curved horizon.
  float alt = max(dist - R, 0.0);
  float align = max(dot(n2, normalize(sunPos - center)), 0.0);
  float limbGlow = exp(-alt * 32.0) * pow(align, 3.8);
  float rimSharp = exp(-alt * 115.0) * pow(align, 2.2);
  float wideHaze = exp(-alt * 7.8) * pow(align, 5.2);

  vec3 rayleigh = vec3(0.24, 0.56, 0.96);
  vec3 iceRim = vec3(0.76, 0.92, 1.0);
  vec3 mieCore = vec3(0.96, 0.98, 1.0);

  vec3 atmo = rayleigh * (limbGlow * 1.45 + wideHaze * 0.55) + iceRim * rimSharp * 1.65;

  // Emerging solar star flare + delicate organic coronal light shafts (no stiff cross polygon!).
  float sunVisible = smoothstep(R - 0.032, R + 0.006, dist);
  float core = exp(-sd * sd * 380.0) * 3.8 + exp(-sd * 14.0) * 0.92;
  float mieAureole = exp(-sd * 3.4) * 0.42;

  float rayNoise = 0.55 + 0.45 * vnoise2(vec2(sAng * 14.0 + uTime * 0.04, uSeed * 9.0));
  float shafts = pow(0.5 + 0.5 * cos(sAng * 9.0 + 0.4), 5.0) * 0.45
               + pow(0.5 + 0.5 * cos(sAng * 17.0 - 1.1 + uTime * 0.02), 8.0) * 0.30;
  float fan = exp(-sd * 3.8) * shafts * rayNoise * (0.4 + 0.6 * max(dot(normalize(toSun), normalize(sunPos - center)), 0.0));
  // Subtle elongated horizon scatter beam tangent to the limb.
  vec2 tangent = vec2(-sin(sunAngle), cos(sunAngle));
  float tDist = abs(dot(toSun, tangent));
  float nDist = abs(dot(toSun, normalize(sunPos - center)));
  float horizonGlow = exp(-tDist * 2.1) * exp(-nDist * 9.5) * 0.44;

  vec3 flare = mieCore * core + mix(rayleigh, iceRim, 0.55) * (mieAureole + fan * 1.3 + horizonGlow);
  flare *= (0.35 + 0.65 * rise);

  // Exterior space radiance
  vec3 extCol = atmo + flare * sunVisible;

  // Planet interior: pitch-black night hemisphere with wispy sunlit cloud/ocean scatter right at terminator.
  vec3 surfCol = vec3(0.0);
  if (inside > 0.001) {
    float z = sqrt(max(R * R - dist * dist, 0.0));
    vec3 sn = normalize(vec3(d, z));
    float cloud = fbm3Low(sn * 7.5 + vec3(uTime * 0.006, 0.0, uSeed * 3.1));
    float rimFade = smoothstep(0.24, 0.0, R - dist);
    float termBand = rimFade * pow(align, 4.5);
    surfCol = mix(vec3(0.02, 0.07, 0.16), vec3(0.28, 0.56, 0.88), smoothstep(0.32, 0.80, cloud)) * termBand * 1.15;
    surfCol += iceRim * smoothstep(0.022, 0.0, R - dist) * pow(align, 3.0) * 1.1;
  }

  col = mix(extCol, surfCol, inside);
  float extLum = max(extCol.r, max(extCol.g, extCol.b));
  float extAlpha = clamp(extLum * 1.12, 0.0, 1.0);
  // Planet body is fully opaque (occludes background stars cleanly).
  alpha = clamp(max(inside, extAlpha) * edge * uAlpha, 0.0, 1.0);
  gl_FragColor = vec4(col * edge * uAlpha, alpha);
}
`;

// 4. Volumetric 3D Raymarched Aurora Curtains (adapted from raymarched-aurora-curtains.js).
const AURORA_SHADER = COMMON_GLSL + `
uniform float uTime;
uniform float uSeed;
uniform float uAlpha;
uniform float uProgress;

float auroraCurtainDensity(vec3 p, float t) {
  float h = clamp((p.y - 2.2) / 3.2, 0.0, 1.0);
  // Thin undulating magnetic curtain sheets spanning the sky (sharp S-folds, never fat blobs).
  float fold1 = sin(p.x * 0.42 + t * 0.14 + uSeed * 6.28) * 1.15;
  float fold2 = sin(p.x * 0.85 - t * 0.09 + p.z * 0.22 + uSeed * 3.1) * 0.52;
  float warp = (fbm2(vec2(p.x * 0.24 + t * 0.025 + uSeed * 7.0, p.z * 0.22)) - 0.5) * 1.8;
  float ribbonZ = p.z - (fold1 + fold2 + warp);
  float ribbonZ2 = p.z - (fold1 * 0.65 - fold2 * 1.15 - 1.55 + warp * 0.7);
  float sheet = exp(-ribbonZ * ribbonZ * 3.8) + exp(-ribbonZ2 * ribbonZ2 * 3.2) * 0.72;

  // Fine crisp vertical magnetic field-aligned rays / fluted pleats.
  float rayCoord = p.x * 4.8 + ribbonZ * 1.2 + t * 0.07 + uSeed * 11.0;
  float rays = pow(max(vnoise2(vec2(rayCoord, p.z * 0.55 + t * 0.05)), 0.0), 1.4);
  float fineRays = 0.62 + 0.38 * vnoise2(vec2(rayCoord * 2.6, t * 0.06 + uSeed * 5.0));

  // Sharp luminous emerald lower lip tapering smoothly upward into translucent violet-sapphire.
  float lower = smoothstep(0.0, 0.10, h);
  float upper = exp(-h * 2.65);
  return sheet * (0.34 + 1.05 * rays) * fineRays * lower * upper;
}

void main() {
  float edgeX = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.84, vUv.x);
  float edgeY = smoothstep(0.0, 0.12, vUv.y) * smoothstep(1.0, 0.82, vUv.y);
  float mask = edgeX * edgeY;
  if (mask <= 0.001) { gl_FragColor = vec4(0.0); return; }

  vec2 sp = (vUv - vec2(0.5, 0.26)) * vec2(2.35, 1.20);
  vec3 ro = vec3(0.0, 0.0, -5.8);
  vec3 rd = normalize(vec3(sp.x, sp.y + 0.56, 1.32));

  float jitter = hash12(gl_FragCoord.xy + fract(uTime) * 19.0) * 0.16;
  vec3 accum = vec3(0.0);
  float totalD = 0.0;

  for (int i = 0; i < 42; i++) {
    float dist = 2.8 + (float(i) + jitter) * 0.28;
    vec3 pt = ro + rd * dist;
    if (pt.y < 1.8 || pt.y > 6.0) continue;
    float d = auroraCurtainDensity(pt, uTime);
    if (d <= 0.004) continue;
    float h = clamp((pt.y - 2.2) / 3.2, 0.0, 1.0);
    // Rich saturated aurora bands: 557.7nm emerald → cyan-teal → sapphire → soft violet-magenta.
    vec3 cEm = vec3(0.08, 0.98, 0.54);
    vec3 cCy = vec3(0.10, 0.72, 0.98);
    vec3 cVi = vec3(0.58, 0.24, 0.92);
    vec3 tint = mix(cEm, cCy, smoothstep(0.10, 0.42, h));
    tint = mix(tint, cVi, smoothstep(0.34, 0.74, h));
    accum += tint * d * 0.25;
    totalD += d * 0.13;
  }

  float alpha = clamp(totalD * mask * uAlpha * 1.48, 0.0, 0.86);
  gl_FragColor = vec4(accum * mask * uAlpha * 1.52, alpha);
}
`;

// 5. Sculptural JWST "Cosmic Cliffs" Nebula (Ref #3: opaque dark dust cliffs + fiery ionized rim + deep sapphire gas + newborn stars).
const NEBULA_SHADER = COMMON_GLSL + `
uniform float uTime;
uniform float uSeed;
uniform float uAlpha;
uniform vec2 uAspect;
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform vec3 uColorC;
uniform vec2 uLightPos;
uniform vec3 uLightColor;

void main() {
  vec2 p = (vUv * 2.0 - 1.0) * uAspect;
  float r = length(p * vec2(0.84, 1.05));
  float mask = smoothstep(1.02, 0.20, r);
  if (mask <= 0.001) { gl_FragColor = vec4(0.0); return; }

  float t = uTime * 0.085;
  vec3 sp = vec3(p * 1.85 + vec2(uSeed * 3.7 + t * 0.42, uSeed * 2.1 - t * 0.22), t + uSeed * 4.0);
  vec3 wp = warp3(sp, 0.95, 5.2 + t * 0.35);

  // Broad sculptural billowing mountain-like cliff contour (smooth hills + carved bays, gently breathing).
  float hills = fbm2(vec2(p.x * 1.25 + uSeed * 3.1 + t * 0.22, 0.4 + p.y * 0.3)) * 0.72
              + fbm2(vec2(p.x * 2.6 + uSeed * 1.7 - t * 0.18, 1.8)) * 0.28;
  float cliffY = -0.06 + (hills - 0.5) * 0.82;
  float distToCliff = p.y - cliffY;

  // Rich luminous cobalt-sapphire ionized gas cavity above and behind the sculpted ridge.
  float bgGas = fbm3Low(wp * 1.25 + vec3(0.0, 2.2, 0.0));
  float bgWisp = ridged3(wp * 2.0 - vec3(t * 1.4, t * 0.35, 0.0));
  float gasMask = smoothstep(-0.22, 0.58, distToCliff) * mask;
  vec3 gasCol = mix(uColorA * 1.05, uColorB * 1.65, smoothstep(0.22, 0.80, bgGas))
              + vec3(0.26, 0.54, 0.98) * bgWisp * 0.52;

  // Dense billowing sculptural copper-ochre / rust-umber dust cliffs below the ridge line.
  float cliffMask = smoothstep(0.10, -0.26, distToCliff) * mask;
  float dustVol = fbm3(wp * 2.15);
  float dustFil = ridged3(wp * 2.85 + vec3(1.7, -2.1, 0.0));
  float darkPocket = smoothstep(0.46, 0.84, fbm3Low(wp * 1.6 + vec3(-3.1, 1.2, 0.0)));

  // Directional ionization rim glowing fiery amber-gold along ridge tops facing the bright stars above.
  vec2 lDir = normalize(uLightPos - p + vec2(0.0, 0.65));
  float dustToward = fbm3Low((wp + vec3(lDir * 0.16, 0.0)) * 2.15);
  float rimWave = 0.86 + 0.24 * sin(p.x * 5.2 - uTime * 0.65 + uSeed * 6.0);
  float rimEdge = exp(-pow(abs(distToCliff) * 7.8, 1.6)) * (0.55 + 0.45 * dustVol) * mask * rimWave;
  float microRim = clamp((dustVol - dustToward) * 3.4, 0.0, 1.0) * cliffMask;

  vec3 rustBase = uColorC * 0.62;
  vec3 copperMid = mix(uColorC, vec3(0.86, 0.48, 0.24), 0.58);
  vec3 rimGold = mix(uLightColor, vec3(1.0, 0.80, 0.46), 0.65);
  vec3 dustCol = mix(rustBase * 0.36, copperMid * 1.25, smoothstep(0.22, 0.80, dustVol));
  dustCol *= (1.0 - darkPocket * 0.62);
  dustCol += rimGold * (microRim * 1.15 + rimEdge * 1.55);

  vec3 col = gasCol * gasMask * (0.62 + 0.38 * bgWisp) + dustCol * cliffMask + rimGold * rimEdge * 1.05;

  // Embedded pinpoint newborn stars nestled along the brightest ridge crests.
  vec2 sg = p * 26.0;
  vec2 sid = floor(sg);
  vec2 sf = fract(sg);
  vec3 sh = hash33(vec3(sid, uSeed * 19.0 + 3.0));
  if (sh.z > 0.87) {
    float sd = length(sf - sh.xy);
    float star = exp(-sd * sd * 92.0) * smoothstep(0.45, 0.02, abs(distToCliff)) * mask;
    col += mix(vec3(1.0, 0.92, 0.76), vec3(0.74, 0.90, 1.0), sh.x) * star * 2.15;
  }

  float outAlpha = clamp((gasMask * 0.52 + cliffMask * (0.78 - darkPocket * 0.20) + rimEdge * 0.65) * uAlpha, 0.0, 0.96);
  gl_FragColor = vec4(col * mask * uAlpha * 1.28, outAlpha);
}
`;

// 6. Dedicated Living Sun Shader with organic asymmetric plasma prominences & turbulent fiery flares.
const SUN_SHADER = COMMON_GLSL + `
uniform float uTime;
uniform float uSeed;
uniform float uAlpha;
uniform float uStarTemp;

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float d = length(p);
  if (d > 0.99) { gl_FragColor = vec4(0.0); return; }
  float radius = 0.36;
  float ang = atan(p.y, p.x);
  float temp = clamp(uStarTemp, 0.0, 1.0);

  vec3 hotWhite = vec3(1.0, 0.95, 0.78);
  vec3 centerCol = mix(vec3(1.0, 0.72, 0.28), vec3(1.0, 0.88, 0.56), temp);
  vec3 midCol = mix(vec3(0.98, 0.36, 0.06), vec3(1.0, 0.48, 0.10), temp);
  vec3 crimsonCol = vec3(0.86, 0.16, 0.03);
  vec3 deepRed = vec3(0.62, 0.09, 0.03);

  float h = max(d - radius, 0.0);
  float edgeFade = 1.0 - smoothstep(0.64, 0.98, d);

  // Domain-warped organic polar flow so coronal streamers fray & billow like real plasma.
  vec2 pa = vec2(cos(ang), sin(ang));
  vec2 flow = vec2(
    fbm2(pa * 2.6 + vec2(h * 3.8 - uTime * 0.24, uSeed * 5.0)),
    fbm2(pa * 2.6 + vec2(3.1 - uTime * 0.18, h * 4.2 + uSeed * 2.3))
  );
  vec2 wp = pa * (1.8 + h * 3.5) + (flow - 0.5) * 1.65;
  float streamer = ridged2(wp - vec2(uTime * 0.28, -uTime * 0.16));
  float wisps = fbm2(wp * 2.3 - vec2(uTime * 0.38, uTime * 0.21));
  float rays = pow(streamer, 1.55) * (0.45 + 0.65 * wisps);

  // Uneven radial coronal envelope (stronger plumes on certain active longitudes).
  float activeBelt = 0.55 + 0.45 * sin(ang * 2.0 + uSeed * 4.0 + flow.x * 2.2)
                   + 0.30 * sin(ang * 3.0 - 1.4 + uTime * 0.12);
  float corona = exp(-h * (6.2 - 2.1 * clamp(activeBelt, 0.0, 1.1))) * (0.35 + 1.15 * rays);
  float innerGlow = exp(-h * 15.0) * (0.65 + 0.55 * wisps);
  float softHalo = exp(-h * 3.4) * (0.14 + 0.22 * wisps);

  // Vivid turbulent chromosphere rim hugging the edge.
  float chromo = exp(-h * 38.0) * (0.85 + 0.45 * ridged2(pa * 11.0 + uTime * 0.65));

  // Asymmetric, frayed plasma flares / erupting prominences (no uniform petals!).
  float flares = 0.0;
  float flareCore = 0.0;
  for (int i = 0; i < 3; i++) {
    float k = float(i);
    float base = i == 0 ? (0.42 + uSeed * 1.6) : i == 1 ? (2.38 + uSeed * 1.1) : (4.55 + uSeed * 0.8);
    float drift = sin(uTime * (0.14 + k * 0.05) + k * 2.1) * 0.18;
    float da = mod(ang - (base + drift) + PI, TAU) - PI;
    // Skewed curved plasma whip/arch warped by noise.
    float bend = (flow.y - 0.5) * 0.16 + 0.08 * sin(h * 14.0 - uTime * 1.8 + k * 3.0);
    float aDist = abs(da + h * (i == 0 ? 1.05 : i == 1 ? -0.92 : 0.72) + bend);
    float reach = (i == 0 ? 0.36 : i == 1 ? 0.26 : 0.22) * (0.68 + 0.38 * sin(uTime * (0.34 + k * 0.11) + k * 1.9));
    float env = exp(-pow(aDist / (0.14 + h * 0.42), 2.0)) * smoothstep(reach, 0.02, h) * (0.35 + 1.05 * rays);
    // Secondary wispy magnetic return strand curling softly back to the limb.
    float archBand = exp(-pow((h - (reach * 0.72 * max(0.0, 1.0 - pow(da / 0.28, 2.0)) + (flow.x - 0.5) * 0.09)) * 28.0, 2.0))
                   * smoothstep(0.32, 0.04, abs(da)) * wisps * (0.45 + 0.55 * sin(uTime * (0.42 + k * 0.1) + k));
    flares += env * 1.18 + archBand * 0.85;
    flareCore += (env * pow(streamer, 2.2) + archBand * 0.6) * 0.75;
  }

  vec3 cCol = mix(deepRed, midCol, smoothstep(0.0, 0.65, rays)) * corona * 1.25
            + mix(crimsonCol, midCol, 0.35) * softHalo * 0.9
            + mix(crimsonCol, centerCol, 0.55) * innerGlow * 0.95
            + mix(crimsonCol, hotWhite, 0.35) * chromo * 1.0
            + mix(crimsonCol, midCol, 0.52) * flares
            + hotWhite * flareCore * 0.85;
  cCol *= edgeFade;

  float alpha = clamp((corona * 0.82 + softHalo * 0.52 + innerGlow * 0.8 + chromo * 0.85 + flares * 0.88) * edgeFade, 0.0, 1.0);
  if (d < radius) {
    float z = sqrt(max(radius * radius - d * d, 0.0));
    vec3 n = normalize(vec3(p.x, p.y, z));
    float gran = fbm3Low(n * 10.0 + vec3(uTime * 0.28, -uTime * 0.18, uSeed * 5.0));
    float cells = ridged3(n * 15.0 + vec3(-uTime * 0.34, uTime * 0.24, gran * 0.5));
    float spotField = fbm3Low(n * 3.6 + vec3(uTime * 0.04, uSeed * 3.0, 0.0));
    float spots = smoothstep(0.32, 0.18, spotField);
    float faculae = smoothstep(0.33, 0.39, spotField) * (1.0 - smoothstep(0.39, 0.46, spotField));
    float limb = pow(max(n.z, 0.0), 0.76);
    vec3 grad = mix(crimsonCol, midCol, smoothstep(0.0, 0.45, limb));
    grad = mix(grad, centerCol, smoothstep(0.36, 0.96, limb));
    vec3 surf = grad * (0.58 + 0.62 * mix(gran, cells, 0.55));
    surf = surf * (1.0 - spots * 0.82) + hotWhite * faculae * 0.42;
    float aa = smoothstep(radius, radius - 0.012, d);
    cCol = mix(cCol, surf, aa);
    alpha = max(alpha, aa);
  }
  alpha *= uAlpha;
  gl_FragColor = vec4(cCol * uAlpha, alpha);
}
`;

// 6b. Planets (Gas Giant + 3D multi-band rings, Icy World, Rocky World).
const PLANET_SHADER = COMMON_GLSL + `
uniform float uTime;
uniform float uSeed;
uniform float uAlpha;
uniform int uType;
uniform vec3 uLightDir;
uniform vec3 uLightColor;
uniform float uStarTemp;
uniform float uRingTilt;
uniform float uRoll;

vec3 gasAlbedo(vec3 n, float t) {
  float lat = n.y;
  float lon = atan(n.z, n.x);
  float jet = sin(lat * 20.0 + uSeed * 6.0) * 0.055 + sin(lat * 9.5) * 0.085;
  float warp = fbm3Low(vec3(lon * 1.7 + t * (0.14 + 0.06 * cos(lat * 3.2)), lat * 7.2, uSeed * 4.0)) - 0.5;
  float y = lat + warp * 0.14 + jet * 0.14;
  float bands = 0.5 + 0.5 * sin(y * 26.0 + warp * 3.2);
  float fine = vnoise3(vec3(n.x * 10.0 + t * 0.18, y * 28.0, n.z * 10.0 + uSeed * 3.0));

  vec3 pale = vec3(0.76, 0.80, 0.84);
  vec3 slate = vec3(0.32, 0.45, 0.56);
  vec3 ochre = vec3(0.66, 0.54, 0.39);
  vec3 rust = vec3(0.46, 0.32, 0.24);
  vec3 deep = vec3(0.13, 0.20, 0.29);

  vec3 col = mix(deep, slate, smoothstep(0.10, 0.58, bands));
  col = mix(col, pale, smoothstep(0.54, 0.92, bands) * 0.86);
  float eq = exp(-pow(abs(lat - 0.08), 2.0) * 15.0);
  col = mix(col, mix(ochre, rust, smoothstep(0.3, 0.8, fine)), eq * (0.38 + 0.42 * fine));
  col = mix(col, pale * 0.86, smoothstep(0.58, 0.95, abs(lat)) * 0.38);

  vec2 sp = vec2(mod(lon + PI - t * 0.042, TAU) - PI - 0.42, (lat + 0.22) * 2.5);
  float sd = length(sp);
  float sSwirl = sin(sd * 32.0 - atan(sp.y, sp.x) * 2.5) * 0.5 + 0.5;
  float storm = smoothstep(0.29, 0.03, sd);
  col = mix(col, mix(vec3(0.70, 0.50, 0.34), vec3(0.84, 0.78, 0.70), sSwirl * 0.55), storm * 0.78);
  return col * (0.88 + 0.18 * fine);
}

float icyHeight(vec3 n) {
  float h = fbm3Low(n * 3.2 + vec3(uSeed * 3.7));
  float f1 = ridged3(n * 5.8 + vec3(1.2, 3.1, -0.7));
  return h * 0.55 - pow(f1, 6.0) * 0.32;
}

float rockyHeight(vec3 n) {
  float base = fbm3Low(n * 3.0 + vec3(uSeed * 5.3));
  float ridge = ridged3(n * 6.0 + vec3(-1.8, 2.2, 0.6));
  float craters = vnoise3(n * 13.5 + vec3(uSeed));
  float bowl = smoothstep(0.22, 0.07, craters);
  float rim = exp(-pow((craters - 0.21) * 18.0, 2.0)) * 0.18;
  return base * 0.72 + ridge * 0.36 - bowl * 0.26 + rim;
}

vec4 evalRings(vec3 ro, vec3 rd, vec3 lightDir, vec3 lightColor, float rInner, float rOuter, float planetR, vec3 ringNormal, float typeF) {
  float denom = dot(rd, ringNormal);
  if (abs(denom) < 1e-4) return vec4(0.0);
  float t = -dot(ro, ringNormal) / denom;
  if (t <= 0.0) return vec4(0.0);
  vec3 hit = ro + rd * t;
  float r = length(hit);
  if (r < rInner || r > rOuter) return vec4(0.0);

  float u = (r - rInner) / (rOuter - rInner);
  float angle = atan(hit.z, hit.x);
  float kepler = angle + uTime * (0.22 / max(pow(r, 1.25), 0.2));
  float fine1 = 0.5 + 0.5 * sin(u * 170.0 + vnoise2(vec2(u * 48.0, uSeed * 5.0)) * 2.6);
  float fine2 = 0.5 + 0.5 * sin(u * 410.0);
  float sparkle = 0.74 + 0.56 * vnoise2(vec2(u * 110.0, kepler * 28.0));
  float density = smoothstep(0.0, 0.035, u) * smoothstep(1.0, 0.92, u);
  density *= (0.38 + 0.36 * fine1 + 0.16 * fine2 + 0.16 * sparkle);

  float innerC = u < 0.21 ? mix(0.24, 0.54, u / 0.21) : 1.0;
  float denseB = (u >= 0.21 && u < 0.54) ? 1.18 : 1.0;
  float cassini = 1.0 - smoothstep(0.54, 0.555, u) * (1.0 - smoothstep(0.625, 0.64, u)) * 0.96;
  float encke = 1.0 - smoothstep(0.84, 0.85, u) * (1.0 - smoothstep(0.87, 0.88, u)) * 0.82;
  float fRing = exp(-pow(abs(u - 0.955) * 52.0, 2.0)) * 0.62;
  density = density * innerC * denseB * cassini * encke + fRing * 0.34;
  if (typeF > 0.5) density *= 0.44;

  float b = dot(hit, lightDir);
  float shadow = 1.0;
  if (b < 0.0) {
    float perp = length(hit - lightDir * b);
    shadow = smoothstep(planetR * 0.95, planetR * 1.06, perp);
  }

  vec3 warmIce = vec3(0.84, 0.78, 0.66);
  vec3 coolIce = vec3(0.64, 0.75, 0.88);
  vec3 col = mix(coolIce, warmIce, smoothstep(0.18, 0.80, u) * (typeF > 0.5 ? 0.22 : 0.74)) * lightColor;
  col *= 0.12 + 0.92 * shadow;
  float alpha = clamp(density * (typeF > 0.5 ? 0.42 : 0.78), 0.0, 0.88);
  return vec4(col, alpha);
}

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  p = rot2(uRoll) * p;
  float radius = (uType == 0) ? 0.43 : (uType == 1) ? 0.52 : 0.66;
  float rInner = (uType == 0) ? 0.56 : 0.68;
  float rOuter = (uType == 0) ? 0.96 : 0.94;
  bool hasRings = (uType == 0 || uType == 1);

  vec3 ro = vec3(0.0, 0.0, 3.0);
  vec3 rd = normalize(vec3(p * 1.02, -3.0));
  vec3 lightDir = normalize(uLightDir);
  vec3 ringNormal = normalize(vec3(0.0, cos(uRingTilt), sin(uRingTilt)));

  float b = dot(ro, rd);
  float c = dot(ro, ro) - radius * radius;
  float disc = b * b - c;
  float tSphere = disc > 0.0 ? (-b - sqrt(disc)) : 1e9;
  bool hitSphere = disc > 0.0 && tSphere > 0.0;

  vec4 ringCol = vec4(0.0);
  float tRing = 1e9;
  if (hasRings) {
    float denom = dot(rd, ringNormal);
    if (abs(denom) > 1e-4) {
      float tr = -dot(ro, ringNormal) / denom;
      if (tr > 0.0) {
        tRing = tr;
        ringCol = evalRings(ro, rd, lightDir, uLightColor, rInner, rOuter, radius, ringNormal, float(uType));
      }
    }
  }

  vec3 accum = vec3(0.0);
  float alpha = 0.0;

  // Rayleigh atmospheric limb halo outside globe edge.
  float pd = length(p);
  if (!hitSphere && pd < radius + 0.095) {
    float glow = exp(-max(pd - radius, 0.0) * 32.0);
    vec2 pn = p / max(pd, 1e-5);
    float daySide = smoothstep(-0.30, 0.88, dot(vec3(pn, 0.0), lightDir));
    vec3 rimCol = (uType == 2) ? vec3(0.80, 0.58, 0.38) : vec3(0.42, 0.72, 0.98);
    float ra = glow * daySide * 0.58;
    accum = rimCol * ra;
    alpha = ra;
  }

  if (ringCol.a > 0.0 && tRing >= tSphere) {
    accum = ringCol.rgb * ringCol.a + accum * (1.0 - ringCol.a);
    alpha = ringCol.a + alpha * (1.0 - ringCol.a);
  }

  if (hitSphere) {
    vec3 hp = ro + rd * tSphere;
    vec3 n = normalize(hp);
    float rotAngle = uTime * (uType == 0 ? 0.092 : 0.068);
    vec3 rn = vec3(n.x * cos(rotAngle) + n.z * sin(rotAngle), n.y, -n.x * sin(rotAngle) + n.z * cos(rotAngle));

    vec3 albedo = vec3(0.5);
    vec3 bumpN = n;
    if (uType == 0) {
      albedo = gasAlbedo(rn, uTime);
    } else if (uType == 1) {
      float h = icyHeight(rn);
      float eps = 0.015;
      float hx = icyHeight(normalize(rn + vec3(eps, 0.0, 0.0)));
      float hy = icyHeight(normalize(rn + vec3(0.0, eps, 0.0)));
      bumpN = normalize(n - vec3(hx - h, hy - h, 0.0) * 1.9);
      vec3 ice = vec3(0.78, 0.86, 0.94);
      vec3 deepIce = vec3(0.32, 0.48, 0.64);
      vec3 lineae = vec3(0.54, 0.48, 0.44);
      albedo = mix(deepIce, ice, smoothstep(0.08, 0.50, h));
      albedo = mix(albedo, lineae, smoothstep(0.08, -0.09, h) * 0.36);
    } else {
      float h = rockyHeight(rn);
      float eps = 0.013;
      float hx = rockyHeight(normalize(rn + vec3(eps, 0.0, 0.0)));
      float hy = rockyHeight(normalize(rn + vec3(0.0, eps, 0.0)));
      bumpN = normalize(n - vec3(hx - h, hy - h, 0.0) * 4.8);
      vec3 basalt = vec3(0.16, 0.19, 0.24);
      vec3 ochre = vec3(0.60, 0.42, 0.30);
      vec3 dust = vec3(0.74, 0.62, 0.50);
      albedo = mix(basalt, ochre, smoothstep(0.18, 0.52, h));
      albedo = mix(albedo, dust, smoothstep(0.58, 0.88, h) * 0.68);
    }

    float ndl = dot(bumpN, lightDir);
    float diffuse = smoothstep(-0.08, 0.95, ndl);
    float terminatorWarm = exp(-pow(ndl * 4.5, 2.0)) * 0.24;

    // Ring shadow cast across planet surface.
    float ringShadow = 1.0;
    if (hasRings) {
      float dL = dot(lightDir, ringNormal);
      if (abs(dL) > 1e-4) {
        float tS = -dot(hp, ringNormal) / dL;
        if (tS > 0.0) {
          float rsHit = length(hp + lightDir * tS);
          if (rsHit > rInner && rsHit < rOuter) {
            float su = (rsHit - rInner) / (rOuter - rInner);
            float cassiniGap = smoothstep(0.54, 0.56, su) * (1.0 - smoothstep(0.62, 0.64, su));
            ringShadow = mix(uType == 0 ? 0.28 : 0.64, 1.0, cassiniGap);
          }
        }
      }
    }

    float fresnel = pow(max(1.0 - max(dot(n, -rd), 0.0), 0.0), 3.6);
    vec3 atmoTint = ((uType == 2) ? vec3(0.78, 0.56, 0.38) : vec3(0.46, 0.78, 1.0)) * mix(vec3(1.0), uLightColor, 0.45);
    float dayMask = smoothstep(-0.18, 0.55, dot(n, lightDir));
    float ringShine = hasRings ? (1.0 - smoothstep(-0.2, 0.35, ndl)) * exp(-pow(abs(n.y) * 3.8, 2.0)) * (uType == 0 ? 0.11 : 0.05) : 0.0;

    vec3 nightAmbient = albedo * (0.036 + ringShine * vec3(0.84, 0.88, 0.96));
    vec3 lit = albedo * uLightColor * diffuse * ringShadow * 1.18 + albedo * vec3(1.0, 0.76, 0.52) * terminatorWarm;
    vec3 surfCol = nightAmbient + lit + atmoTint * fresnel * dayMask * 0.72;
    float edgeAA = smoothstep(radius, radius - 0.012, pd);
    accum = mix(accum, surfCol, edgeAA);
    alpha = max(alpha, edgeAA);
  }

  if (ringCol.a > 0.0 && tRing < tSphere) {
    accum = ringCol.rgb * ringCol.a + accum * (1.0 - ringCol.a);
    alpha = ringCol.a + alpha * (1.0 - ringCol.a);
  }

  alpha = clamp(alpha * uAlpha, 0.0, 1.0);
  gl_FragColor = vec4(accum * uAlpha, alpha);
}
`;

// 7. Luminous Violet Vortex Spiral Galaxy with crisp vertical white-lavender spindle core,
// sweeping turbulent amethyst-lilac arms, dark dust gaps, and pinpoint stars.
const GALAXY_SHADER = COMMON_GLSL + `
uniform float uTime;
uniform float uSeed;
uniform float uAlpha;
uniform float uTilt;
uniform float uRoll;

void main() {
  vec2 raw = vUv * 2.0 - 1.0;
  float edge = smoothstep(1.0, 0.52, length(raw));
  if (edge <= 0.001) { gl_FragColor = vec4(0.0); return; }

  // Slightly oval tilted disk matching the reference spiral vortex framing.
  vec2 p = vec2(raw.x, raw.y * 1.16);
  float r = length(p);

  float angle = atan(p.y, p.x);
  // Differential counterclockwise vortex spin (inner core rotates faster than outer wisps).
  float spin = uTime * 0.28 / (0.32 + r * 0.90);
  float theta = angle - spin;
  vec2 rotRaw = rot2(-uTime * 0.14) * raw;
  vec2 swirlP = rot2(-spin) * p;
  float warp = fbm2(swirlP * 3.6 + vec2(uSeed * 4.7, uTime * 0.04));
  float spiral = 2.0 * theta - log(max(r, 0.04)) * 3.85 + (warp - 0.5) * 1.75 + uSeed * TAU;

  float mainArm = pow(0.5 + 0.5 * cos(spiral), 2.35);
  float spurArm = pow(0.5 + 0.5 * cos(spiral * 2.0 + 1.4), 3.4) * 0.48;
  float clouds = fbm2(swirlP * 6.4 + vec2(uSeed * 2.1, -uTime * 0.05));
  float wisps = ridged2(swirlP * 9.5 + (warp - 0.5) * 1.4 - vec2(uTime * 0.04, 0.0));

  // Deep ominous dark dust wisps curling through and obscuring parts of the violet vortex.
  float darkTendril = fbm2(swirlP * 4.4 - vec2(uTime * 0.06, -uSeed * 3.1));
  float darkCurl = ridged2(swirlP * 6.2 + vec2(darkTendril * 1.8, -uTime * 0.04));
  float rift = smoothstep(0.30, 0.86, 0.5 + 0.5 * sin(spiral + 1.15)) * smoothstep(0.10, 0.32, r) * wisps;
  float darkVeil = smoothstep(0.46, 0.88, darkTendril * darkCurl) * smoothstep(0.08, 0.48, r) * (1.0 - smoothstep(0.76, 1.0, r));
  float ext = exp(-rift * 3.6 - darkVeil * 2.8);

  float radial = smoothstep(0.98, 0.16, r);
  float armMask = (mainArm * (0.36 + 0.84 * clouds * wisps) + spurArm * clouds) * radial * smoothstep(0.04, 0.18, r);

  // Turbulent inner lilac outflow clouds billowing left & right of the blazing vertical spindle.
  float wingShape = exp(-p.x * p.x * 5.8 - p.y * p.y * 20.0);
  float wings = wingShape * (0.34 + 0.92 * wisps * clouds) * (0.9 + 0.1 * sin(uTime * 1.0)) * (1.0 - darkVeil * 0.55);

  // Sharp blazing vertical white-lavender core slash (upright while spiral arms rotate!).
  float pulse = 0.94 + 0.08 * sin(uTime * 1.35 + uSeed * 5.0);
  float cx = abs(raw.x), cy = abs(raw.y);
  float spindleCore = exp(-cx * cx * 720.0 - cy * cy * 12.5) * 3.4 * pulse;
  float verticalSpike = exp(-cx * 28.0 - cy * 3.1) * 1.65 * pulse;
  float violetSheath = exp(-cx * 11.5 - cy * 2.1) * 0.68 * pulse;
  float softGlow = exp(-r * 3.6) * 0.30;

  // Crisp un-stretched circular pinpoint stars spiraling softly along the arms.
  vec2 sg = rotRaw * 24.0;
  vec3 sh = hash33(vec3(floor(sg), uSeed * 23.0 + 5.0));
  float tw = 0.70 + 0.30 * sin(uTime * (1.4 + sh.z * 2.8) + sh.z * 43.0);
  vec2 sd = fract(sg) - (0.15 + 0.70 * sh.xy);
  float pinpoint = step(0.68, sh.z) * exp(-dot(sd, sd) * 165.0) * (armMask * 2.0 + softGlow * 0.9 + wings * 0.7) * tw * (1.0 - darkVeil * 0.7);

  vec3 deepAbyss = vec3(0.06, 0.02, 0.16);
  vec3 deepIndigo = vec3(0.16, 0.05, 0.42);
  vec3 royalViolet = vec3(0.48, 0.14, 0.92);
  vec3 magentaPink = vec3(0.74, 0.20, 0.78);
  vec3 lilacGlow = vec3(0.84, 0.68, 1.0);
  vec3 pureWhite = vec3(1.0, 0.98, 1.0);

  vec3 armCol = mix(deepIndigo, royalViolet, smoothstep(0.12, 0.68, mainArm * clouds));
  armCol = mix(armCol, magentaPink, smoothstep(0.58, 0.94, clouds) * (0.42 + 0.32 * r));
  armCol = mix(armCol, lilacGlow, smoothstep(0.55, 0.96, wisps * (1.0 - r * 0.75)) * 0.48);

  vec3 col = mix(armCol * armMask * ext * 1.95, deepAbyss * 0.35, darkVeil * 0.58 * radial);
  col += royalViolet * (softGlow + violetSheath) * (1.0 - darkVeil * 0.35);
  col += mix(lilacGlow, pureWhite, 0.50) * (wings * 1.05 + pinpoint * 1.75);
  col += mix(royalViolet, lilacGlow, 0.58) * verticalSpike;
  col += pureWhite * spindleCore;

  col *= edge;
  float lum = max(col.r, max(col.g, col.b));
  float darkAlpha = darkVeil * radial * 0.46;
  float alpha = clamp(max(darkAlpha, smoothstep(0.015, 0.24, lum) * 1.24) * edge * uAlpha, 0.0, 1.0);
  gl_FragColor = vec4(col * uAlpha, alpha);
}
`;

// 8. Dedicated Comet Shader (curved golden-ivory dust fan tail + crisp electric sapphire ion tail).
const COMET_SHADER = COMMON_GLSL + `
uniform float uTime;
uniform float uSeed;
uniform float uAlpha;

void main() {
  // Nucleus sits at (-0.64, -0.06); tails sweep toward +X, +Y.
  vec2 p = vUv * 2.0 - 1.0;
  float edge = smoothstep(1.0, 0.82, max(abs(p.x), abs(p.y)));
  if (edge <= 0.001) { gl_FragColor = vec4(0.0); return; }

  vec2 q = p - vec2(-0.62, -0.06);
  float u = clamp(q.x / 1.56, 0.0, 1.0);

  // Curved broad golden-ivory dust fan tail with lush filamentary striae.
  float dustCenter = u * 0.20 + u * u * 0.22;
  float dustWidth = 0.032 + u * 0.29;
  float dustBand = exp(-pow((q.y - dustCenter) / dustWidth, 2.0)) * smoothstep(0.0, 0.035, q.x) * (1.0 - smoothstep(0.58, 1.0, u));
  float striae = 0.55 + 0.45 * ridged2(vec2(q.x * 4.5 - uTime * 0.16, (q.y - dustCenter) * 14.0 + uSeed * 7.0));
  vec3 dustCol = mix(vec3(1.0, 0.90, 0.70), vec3(0.76, 0.56, 0.38), u) * dustBand * striae * 1.18;

  // Distinct straighter electric sapphire-cyan ion plasma tail separated slightly below dust fan.
  float ionCenter = u * 0.04;
  float ionWidth = 0.010 + u * 0.056;
  float ionBand = exp(-pow((q.y - ionCenter) / ionWidth, 2.0)) * smoothstep(0.0, 0.025, q.x) * (1.0 - smoothstep(0.48, 1.0, u));
  float rays = 0.48 + 0.52 * ridged2(vec2(q.x * 9.5 - uTime * 0.65, (q.y - ionCenter) * 46.0 + uSeed * 13.0));
  vec3 ionCol = mix(vec3(0.58, 0.90, 1.0), vec3(0.18, 0.56, 1.0), u) * ionBand * rays * 1.68;

  // Blazing icy coma & pinpoint nucleus.
  float nd = length(q);
  float coma = exp(-nd * 11.0) * 1.35 + exp(-nd * 36.0) * 2.8;
  vec3 comaCol = mix(vec3(0.42, 0.82, 1.0), vec3(1.0, 0.99, 0.96), smoothstep(0.06, 0.0, nd)) * coma;

  vec3 col = dustCol + ionCol + comaCol;
  float lum = max(col.r, max(col.g, col.b));
  float alpha = clamp(lum * 0.95 * edge * uAlpha, 0.0, 1.0);
  gl_FragColor = vec4(col * edge * uAlpha, alpha);
}
`;

// 9. Dedicated Supernova Blast Shell & Surrounding Dust Light Echo.
const SUPERNOVA_SHADER = COMMON_GLSL + `
uniform float uTime;
uniform float uSeed;
uniform float uAlpha;
uniform float uProgress;

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  float edge = smoothstep(1.0, 0.80, r);
  if (edge <= 0.001) { gl_FragColor = vec4(0.0); return; }

  float ang = atan(p.y, p.x);
  float shellR = mix(0.18, 0.62, clamp(uProgress, 0.0, 1.0));
  vec2 wp = p + vec2(fbm2(p * 3.8 + uSeed * 4.1) - 0.5, fbm2(p * 3.8 + vec2(3.1, uSeed * 2.9)) - 0.5) * 0.24;
  float wr = length(wp);
  float warp = (fbm2(vec2(cos(ang) * 2.8 + uSeed * 5.0, sin(ang) * 2.8)) - 0.5) * 0.22;
  float sr = abs(wr - (shellR + warp));

  // Asymmetric lacy O-III cyan-blue interior webs & fiery H-alpha copper broken outer shock tendrils.
  float fil = ridged3(vec3(wp * 6.2 + uSeed * 4.0, uProgress * 1.1 + uTime * 0.05));
  float breakUp = smoothstep(0.22, 0.78, fbm2(wp * 4.4 - uSeed * 2.1));
  float inner = exp(-abs(wr - (shellR * 0.76 + warp * 0.65)) * 12.0) * pow(fil, 1.4) * (0.45 + 0.55 * breakUp);
  float outer = exp(-sr * 11.0) * pow(fil, 1.25) * (0.35 + 0.85 * breakUp);
  vec3 shellCol = vec3(0.24, 0.78, 1.0) * inner * 1.45 + vec3(0.98, 0.46, 0.22) * outer * 1.38;

  // Expanding light-echo illuminating surrounding dark interstellar dust clouds.
  float echoRing = exp(-pow((wr - min(0.88, shellR * 1.38)) * 5.2, 2.0));
  float dust = fbm2(p * 4.5 + vec2(uSeed * 9.0, -2.1));
  vec3 echoCol = vec3(0.52, 0.68, 0.92) * echoRing * smoothstep(0.30, 0.82, dust) * 0.62;

  // Smaller jewel-like core collapse flash so the lacy shock filaments shine.
  float flash = exp(-uProgress * 2.8);
  float core = exp(-r * r * 260.0) * (1.1 + 2.4 * flash) + exp(-r * 13.0) * 0.38;
  float vane = pow(abs(cos(ang * 3.0 + 0.2)), 56.0) * exp(-r * 5.8) * (0.32 + 0.62 * flash);
  vec3 coreCol = vec3(0.92, 0.97, 1.0) * (core + vane * 0.95);

  vec3 col = shellCol + echoCol + coreCol;
  float lum = max(col.r, max(col.g, col.b));
  float alpha = clamp(lum * edge * uAlpha, 0.0, 1.0);
  gl_FragColor = vec4(col * edge * uAlpha, alpha);
}
`;

// 10. Dedicated Solar Corona + Blood-Moon Eclipse Shader.
const ECLIPSE_SHADER = COMMON_GLSL + `
uniform float uTime;
uniform float uSeed;
uniform float uAlpha;
uniform float uProgress;
uniform int uMode;

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  float edge = smoothstep(1.0, 0.82, r);
  if (edge <= 0.001) { gl_FragColor = vec4(0.0); return; }

  float R = 0.25;
  if (uMode == 1) {
    // Lunar blood-moon umbral eclipse.
    float inside = smoothstep(R + 0.006, R - 0.006, r);
    float z = sqrt(max(R * R - r * r, 0.0));
    vec3 n = normalize(vec3(p, z));
    float maria = fbm3Low(n * 4.2 + vec3(uSeed * 3.0));
    vec3 surf = mix(vec3(0.28, 0.09, 0.05), vec3(0.76, 0.34, 0.18), smoothstep(0.28, 0.78, maria));
    vec2 shadowCenter = vec2((uProgress - 0.5) * 0.95, 0.0);
    float umbra = smoothstep(R * 0.45, R * 1.35, length(p - shadowCenter));
    surf *= (0.28 + 0.72 * umbra);
    vec3 glow = vec3(0.72, 0.28, 0.16) * exp(-max(r - R, 0.0) * 6.5) * 0.32;
    vec3 col = mix(glow, surf, inside);
    float alpha = clamp(max(inside, max(glow.r, glow.g) * 1.2) * edge * uAlpha, 0.0, 1.0);
    gl_FragColor = vec4(col * edge * uAlpha, alpha);
    return;
  }

  // Solar eclipse with silky radial streamer corona, crimson chromosphere & HDR diamond-ring flare.
  float ang = atan(p.y, p.x);
  float streamers = 0.5 + 0.5 * ridged2(vec2(ang * 3.2 + uSeed * 6.0, r * 2.2 - uTime * 0.04));
  float polar = pow(abs(sin(ang)), 4.0) * 0.35;
  float corona = exp(-max(r - R, 0.0) * 5.2) * (0.48 + 0.65 * streamers + polar);
  vec3 cCol = mix(vec3(1.0, 0.94, 0.84), vec3(0.78, 0.86, 1.0), smoothstep(R, 0.72, r)) * corona * 1.22;

  // Thin crimson chromosphere edge
  float chrom = exp(-abs(r - R) * 90.0) * 0.85;
  cCol += vec3(0.95, 0.28, 0.22) * chrom;

  // Opaque lunar silhouette sliding across solar disc.
  vec2 moonPos = vec2((uProgress - 0.5) * 0.58, 0.01);
  float md = length(p - moonPos);
  float occ = smoothstep(R + 0.008, R - 0.004, md);
  cCol = mix(cCol, vec3(0.0), occ);

  // Diamond-ring flare at ingress/egress of totality.
  float ringEdge = abs(abs(uProgress - 0.5) - 0.14);
  if (ringEdge < 0.12) {
    float g = pow(1.0 - ringEdge / 0.12, 2.0);
    vec2 gPos = vec2(uProgress < 0.5 ? R * 0.96 : -R * 0.96, -0.04);
    float gd = length(p - gPos);
    float gAng = atan(p.y - gPos.y, p.x - gPos.x);
    float flare = exp(-gd * gd * 380.0) * 3.6 + exp(-gd * 14.0) * 0.9;
    float spikes = pow(abs(cos(gAng * 3.0)), 48.0) * exp(-gd * 5.5) * 0.95;
    cCol += vec3(1.0, 0.96, 0.88) * (flare + spikes) * g * (1.0 - occ * 0.8);
  }

  float lum = max(cCol.r, max(cCol.g, cCol.b));
  float alpha = clamp(max(occ, clamp(lum * 1.05, 0.0, 1.0)) * edge * uAlpha, 0.0, 1.0);
  gl_FragColor = vec4(cCol * edge * uAlpha, alpha);
}
`;

function compileProgram(gl, fragSrc) {
  const compile = (type, src) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const info = gl.getShaderInfoLog(shader) || 'Shader compile failed';
      gl.deleteShader(shader);
      throw new Error(info);
    }
    return shader;
  };
  const vs = compile(gl.VERTEX_SHADER, VERTEX_SHADER);
  const fs = compile(gl.FRAGMENT_SHADER, fragSrc);
  const program = gl.createProgram();
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(program) || 'Program link failed';
    gl.deleteProgram(program);
    throw new Error(info);
  }
  const uniforms = {};
  const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < count; i++) {
    const info = gl.getActiveUniform(program, i);
    if (info) uniforms[info.name] = gl.getUniformLocation(program, info.name);
  }
  return { program, uniforms, posLoc: gl.getAttribLocation(program, 'aPos') };
}

function createFBO(gl, width, height, useFloat, isWebGL2) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  const internalFormat = useFloat && isWebGL2 ? gl.RGBA16F : gl.RGBA;
  const type = useFloat && isWebGL2 ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;
  gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, width, height, 0, gl.RGBA, type, null);

  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  if (!ok) {
    gl.deleteTexture(tex);
    gl.deleteFramebuffer(fbo);
    return null;
  }
  return { fbo, tex, width, height };
}

const QUASAR_SHADER = COMMON_GLSL + `
uniform float uTime;
uniform float uSeed;
uniform float uAlpha;
uniform float uRoll;
uniform float uTilt;

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float c = cos(uRoll), s = sin(uRoll);
  vec2 q = mat2(c, -s, s, c) * p;
  float rFull = length(p);
  float edge = smoothstep(1.0, 0.72, rFull);
  if (edge <= 0.001) { gl_FragColor = vec4(0.0); return; }

  // Tilted swirling golden-amber-crimson accretion disk (inspired by uploaded quasar references).
  float tilt = max(0.24, uTilt);
  vec2 dq = vec2(q.x, q.y / tilt);
  float dr = length(dq);
  float da = atan(dq.y, dq.x);

  float spin = uTime * 0.92 + uSeed * 6.28318;
  float spiral = da + 4.4 / (dr + 0.24) - spin;
  vec2 turbUv = vec2(cos(spiral), sin(spiral)) * (0.9 + dr * 2.2) + vec2(uTime * 0.14, uSeed * 4.1);
  float turb = fbm2(turbUv * 1.45);
  float wisps = ridged2(vec2(cos(spiral * 2.0), sin(spiral * 2.0)) * (1.2 + dr * 2.6) - vec2(uTime * 0.24, 0.0));
  float outerWisp = fbm2(dq * 2.4 + vec2(sin(da - spin * 0.35), cos(da - spin * 0.35)) * 1.2);

  float diskMask = exp(-pow(max(dr - 0.06, 0.0) * 1.95, 1.45)) * smoothstep(0.0, 0.055, dr);
  float armBand = smoothstep(0.18, 0.92, turb * 0.62 + wisps * 0.48);
  vec3 hotCore = vec3(1.0, 0.97, 0.88);
  vec3 gold = vec3(1.0, 0.68, 0.18);
  vec3 ember = vec3(0.84, 0.21, 0.06);
  vec3 darkRed = vec3(0.32, 0.04, 0.03);
  vec3 diskCol = mix(darkRed, ember, smoothstep(0.95, 0.35, dr));
  diskCol = mix(diskCol, gold, smoothstep(0.56, 0.16, dr));
  diskCol = mix(diskCol, hotCore, exp(-dr * 6.8));
  diskCol *= (0.48 + 0.95 * armBand) * diskMask * 1.75;
  // Swirling outer crimson ionized corona wisps.
  diskCol += vec3(0.72, 0.16, 0.08) * outerWisp * exp(-dr * 1.35) * 0.52;

  // Blazing white-gold central engine flare.
  float coreGlow = exp(-rFull * rFull * 85.0) * 2.4 + exp(-rFull * 7.2) * 0.68;
  vec3 col = diskCol + mix(vec3(1.0, 0.88, 0.62), vec3(1.0, 0.99, 0.96), exp(-rFull * 18.0)) * coreGlow;

  // Twin razor-sharp electric ice-blue/white relativistic polar jets.
  float jetY = abs(q.y);
  float wiggle = (fbm2(vec2(q.y * 4.5 - uTime * 2.4, uSeed * 7.0)) - 0.5) * (0.022 + jetY * 0.045);
  float jetDist = abs(q.x + wiggle);
  float jetWidth = 0.0085 + jetY * 0.042;
  float knot = 0.72 + 0.52 * ridged2(vec2(q.y * 6.2 - sign(q.y) * uTime * 2.8, 1.3 + uSeed * 5.0));
  float jetFade = smoothstep(0.012, 0.08, jetY) * smoothstep(1.0, 0.25, jetY);
  float jetCore = exp(-pow(jetDist / jetWidth, 1.7)) * jetFade * knot;
  float jetHalo = exp(-pow(jetDist / (jetWidth * 3.4), 1.35)) * jetFade * 0.52;
  // Front jet slightly brighter than receding counter-jet.
  float asym = q.y >= 0.0 ? 1.15 : 0.86;
  vec3 jetCol = (vec3(0.92, 0.98, 1.0) * jetCore * 1.65 + vec3(0.32, 0.74, 1.0) * jetHalo * 1.25) * asym;
  col += jetCol;

  float lum = max(col.r, max(col.g, col.b));
  float alpha = clamp(pow(clamp(lum * 1.18, 0.0, 1.0), 0.82) * edge * uAlpha, 0.0, 1.0);
  gl_FragColor = vec4(col * edge * uAlpha, alpha);
}
`;

const PLASMA_MOON_SHADER = COMMON_GLSL + `
uniform float uTime;
uniform float uSeed;
uniform float uAlpha;
uniform float uRoll;

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float rFull = length(p);
  float edge = smoothstep(1.0, 0.70, rFull);
  if (edge <= 0.001) { gl_FragColor = vec4(0.0); return; }

  float c = cos(uRoll), s = sin(uRoll);
  vec2 q = mat2(c, -s, s, c) * p;
  float t = uTime * 0.58;

  // Fiery glowing core orb wrapped in turbulent boiling solar magma + bright core hotspot.
  float orbR = 0.28;
  float inOrb = smoothstep(orbR + 0.012, orbR - 0.012, rFull);
  vec3 col = vec3(0.0);
  if (inOrb > 0.001) {
    vec2 sp = p / orbR;
    float z = sqrt(max(0.0, 1.0 - dot(sp, sp)));
    vec3 n = vec3(sp, z);
    float boil = fbm2(vec2(sp.x * 3.8 + t * 0.4, sp.y * 3.8 - t * 0.28) + uSeed * 5.0);
    float spark = ridged2(sp * 6.5 + vec2(t * 0.85, -t * 0.55));
    float flareSpot = exp(-length(sp - vec2(0.0, -0.32)) * 2.6);
    vec3 magma = mix(vec3(0.55, 0.09, 0.02), vec3(1.0, 0.48, 0.09), smoothstep(0.18, 0.86, boil));
    magma += vec3(1.0, 0.86, 0.42) * pow(spark, 3.0) * 0.78;
    magma += vec3(1.0, 0.96, 0.76) * flareSpot * 1.35;
    float rim = pow(1.0 - z, 2.2);
    magma += vec3(1.0, 0.62, 0.22) * rim * 1.15;
    col += magma * inOrb;
  }

  // Tilted swirling orange-red inner rings wrapped in crackling electric sapphire-cyan plasma arcs.
  vec2 rq = vec2(q.x, q.y / 0.36);
  float rr = length(rq);
  float ra = atan(rq.y, rq.x);
  bool frontSide = q.y >= 0.0;
  float ringEnv = smoothstep(0.29, 0.39, rr) * smoothstep(0.96, 0.46, rr);

  float sw1 = ra + 3.6 / (rr + 0.35) - t * 1.25;
  float warmRing = ridged2(vec2(cos(sw1), sin(sw1)) * (1.8 + rr * 2.4) + vec2(t * 0.3, uSeed * 3.0));
  float warmBand = smoothstep(0.30, 0.70, rr) * smoothstep(0.76, 0.40, rr);
  vec3 orangeRing = mix(vec3(0.86, 0.20, 0.05), vec3(1.0, 0.72, 0.24), warmRing) * (0.48 + warmRing * 0.95) * warmBand * 1.35;

  // Crackling electric sapphire-blue / cyan lightning filaments hugging the outer rings.
  float sw2 = ra - 4.2 / (rr + 0.3) - t * 1.8;
  float arcA = pow(ridged2(vec2(cos(sw2) * 3.2, sin(sw2) * 3.2) + vec2(rr * 4.5, t * 1.1)), 3.2);
  float arcB = pow(ridged2(vec2(cos(sw2 * 1.7 + 1.2) * 4.6, sin(sw2 * 1.7 + 1.2) * 4.6) + vec2(-t * 1.3, rr * 5.2)), 3.6);
  float elecBand = smoothstep(0.42, 0.72, rr) * smoothstep(0.98, 0.64, rr);
  vec3 blueArc = (vec3(0.18, 0.56, 1.0) * 0.65 + vec3(0.58, 0.90, 1.0) * (arcA + arcB) * 1.8) * elecBand * 1.25;

  // Subtle vertical polar flare arcs rising off the glowing orb.
  float polar = exp(-abs(q.x) * 9.0) * smoothstep(0.18, 0.48, abs(q.y)) * smoothstep(0.88, 0.28, abs(q.y));
  float polarArc = pow(ridged2(vec2(q.x * 8.0 + t * 0.9, q.y * 5.0 - t * 1.5)), 2.8) * polar;
  vec3 polarCol = mix(vec3(1.0, 0.44, 0.14), vec3(0.76, 0.52, 1.0), smoothstep(0.25, 0.75, abs(q.y))) * polarArc * 1.1;

  vec3 ringTotal = (orangeRing + blueArc) * ringEnv;
  if (frontSide) col = col * (1.0 - min(0.75, length(ringTotal) * 0.35)) + ringTotal;
  else col = ringTotal * (1.0 - inOrb) + col;

  // Soft outer crimson/blue aura glow around the entire plasma system.
  col += polarCol + vec3(0.95, 0.32, 0.12) * exp(-rFull * 4.2) * 0.35 + vec3(0.20, 0.54, 0.98) * exp(-pow(abs(rr - 0.70) * 5.5, 2.0)) * 0.24 * ringEnv;

  float lum = max(col.r, max(col.g, col.b));
  float alpha = clamp(pow(clamp(lum * 1.16, 0.0, 1.0), 0.84) * edge * uAlpha, 0.0, 1.0);
  gl_FragColor = vec4(col * edge * uAlpha, alpha);
}
`;

const HOVER_CLOUD_SHADER = COMMON_GLSL + `
uniform float uTime;
uniform float uSeed;
uniform float uAlpha;
uniform float uHover;
uniform vec2 uLightPos;

void main() {
  vec2 p = (vUv * 2.0 - 1.0) * vec2(1.32, 1.0);
  float r = length(p * vec2(0.84, 1.02));
  float mask = smoothstep(1.06, 0.16, r);
  if (mask <= 0.001) { gl_FragColor = vec4(0.0); return; }

  float t = uTime * 0.095;
  vec3 sp = vec3(p * 1.8 + vec2(uSeed * 3.1 + t * 0.28, -uSeed * 1.9 + t * 0.18), t * 0.9 + uSeed * 4.0);
  vec3 wp = warp3(sp, 0.98, 4.6 + t * 0.25);

  float cloud = fbm3(wp * 1.65);
  float ridge = ridged3(wp * 2.35 + vec3(1.2, -1.5, 0.0));
  float dust = smoothstep(0.42, 0.82, fbm3Low(wp * 1.35 + vec3(-2.4, 1.6, 0.0)));

  // Luminous diagonal magenta-violet-pink ridge inspired by uploaded photo 5.
  float bandDist = abs(p.y * 0.82 - p.x * 0.34 - (cloud - 0.5) * 0.42);
  float coreRidge = exp(-bandDist * bandDist * 8.5) * (0.45 + 0.55 * ridge);
  float hoverGlow = 1.0 + uHover * 1.65;

  // Localized pointer radiance blooming softly from the hovered part of the cloud.
  float ptrDist = length(p - uLightPos);
  float ptrLight = exp(-ptrDist * ptrDist * 2.2) * uHover;

  vec3 darkIndigo = vec3(0.06, 0.05, 0.13);
  vec3 amethyst = vec3(0.32, 0.17, 0.52);
  vec3 magenta = vec3(0.76, 0.34, 0.86);
  vec3 lilacWhite = vec3(0.98, 0.86, 1.0);

  vec3 col = mix(darkIndigo, amethyst, smoothstep(0.20, 0.78, cloud));
  col *= (1.0 - dust * 0.52);
  col += magenta * coreRidge * (0.58 * hoverGlow);
  col += lilacWhite * pow(coreRidge, 2.2) * (0.34 + uHover * 1.15);
  col += mix(magenta, lilacWhite, 0.48) * ptrLight * (0.35 + 0.95 * cloud + 0.55 * ridge);

  // Subtle dusty purple starlight specks scattered along the cloud crest.
  vec2 sg = p * 22.0;
  vec2 sid = floor(sg);
  vec2 sf = fract(sg) - 0.5;
  vec3 sh = hash33(vec3(sid, uSeed * 13.0 + 1.0));
  if (sh.x > 0.962) {
    float d = length(sf - (sh.yz - 0.5) * 0.45);
    float spk = exp(-d * d * 190.0) * (0.38 + uHover * 0.85);
    col += mix(vec3(0.86, 0.72, 1.0), vec3(1.0), sh.y) * spk;
  }

  float dens = clamp(smoothstep(0.16, 0.78, cloud) * 0.76 + coreRidge * 0.65 + ptrLight * 0.42, 0.0, 1.0);
  float alpha = clamp(dens * mask * uAlpha * (0.72 + uHover * 0.38), 0.0, 0.96);
  gl_FragColor = vec4(col * mask * uAlpha, alpha);
}
`;

const SHADER_SOURCES = {
  skyBackdrop: SKY_BACKDROP_SHADER,
  nebula: NEBULA_SHADER,
  hoverCloud: HOVER_CLOUD_SHADER,
  aurora: AURORA_SHADER,
  blackHole: BLACK_HOLE_SHADER,
  quasar: QUASAR_SHADER,
  plasmaMoon: PLASMA_MOON_SHADER,
  sunrise: SUNRISE_SHADER,
  planet: PLANET_SHADER,
  sun: SUN_SHADER,
  galaxy: GALAXY_SHADER,
  comet: COMET_SHADER,
  supernova: SUPERNOVA_SHADER,
  eclipse: ECLIPSE_SHADER,
  brightExtract: BRIGHT_EXTRACT_SHADER,
  gaussianBlur: GAUSSIAN_BLUR_SHADER,
  compositeToneMap: COMPOSITE_TONEMAP_SHADER,
};

function startProgramCompile(gl, fragSrc) {
  const make = (type, src) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    return shader;
  };
  const vs = make(gl.VERTEX_SHADER, VERTEX_SHADER);
  const fs = make(gl.FRAGMENT_SHADER, fragSrc);
  const program = gl.createProgram();
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  return { program, vs, fs };
}

function finalizeProgram(gl, pending) {
  const { program, vs, fs } = pending;
  const linked = gl.getProgramParameter(program, gl.LINK_STATUS);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!linked) {
    gl.deleteProgram(program);
    throw new Error('Program link failed');
  }
  const uniforms = {};
  const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < count; i++) {
    const info = gl.getActiveUniform(program, i);
    if (info) uniforms[info.name] = gl.getUniformLocation(program, info.name);
  }
  return { program, uniforms, posLoc: gl.getAttribLocation(program, 'aPos') };
}

class CosmosGL {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 640;
    this.canvas.height = 480;
    this.lost = false;
    this.ready = false;
    this.fboReady = false;
    this.fboIsFloat = false;
    this.isWebGL2 = false;
    this.parallelExt = null;
    this.quality = 1.0;
    this.frameTimes = [];
    this.programs = {};
    this.pendingPrograms = {};
    this.failedPrograms = new Set();
    this.fbos = null;
    this.gl = null;
    this.quad = null;

    this.onLost = event => {
      event.preventDefault();
      this.lost = true;
      this.programs = {};
      this.pendingPrograms = {};
      this.failedPrograms.clear();
      this.disposeFBOs();
    };
    this.onRestored = () => {
      this.lost = false;
      this.initResources();
    };
    this.canvas.addEventListener('webglcontextlost', this.onLost, false);
    this.canvas.addEventListener('webglcontextrestored', this.onRestored, false);

    const opts = {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
    };
    let gl = null;
    try {
      gl = this.canvas.getContext('webgl2', opts);
      this.isWebGL2 = Boolean(gl);
      if (!gl) gl = this.canvas.getContext('webgl', opts) || this.canvas.getContext('experimental-webgl', opts);
    } catch {
      gl = null;
    }
    if (!gl) return;
    this.gl = gl;
    this.initResources();
  }

  disposeFBOs() {
    const gl = this.gl;
    if (!gl || !this.fbos) return;
    for (const target of Object.values(this.fbos)) {
      if (!target) continue;
      try { gl.deleteTexture(target.tex); } catch {}
      try { gl.deleteFramebuffer(target.fbo); } catch {}
    }
    this.fbos = null;
    this.fboReady = false;
    this.fboIsFloat = false;
  }

  initFBOs() {
    const gl = this.gl;
    this.disposeFBOs();
    if (!gl) return;
    const W = this.canvas.width;
    const H = this.canvas.height;
    const canFloat = this.isWebGL2 && Boolean(
      gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')
    );

    const tryBuild = useFloat => {
      const scene = createFBO(gl, W, H, useFloat, this.isWebGL2);
      const halfA = createFBO(gl, W >> 1, H >> 1, useFloat, this.isWebGL2);
      const halfB = createFBO(gl, W >> 1, H >> 1, useFloat, this.isWebGL2);
      const quarterA = createFBO(gl, W >> 2, H >> 2, useFloat, this.isWebGL2);
      const quarterB = createFBO(gl, W >> 2, H >> 2, useFloat, this.isWebGL2);
      if (scene && halfA && halfB && quarterA && quarterB) {
        return { scene, halfA, halfB, quarterA, quarterB };
      }
      for (const t of [scene, halfA, halfB, quarterA, quarterB]) {
        if (!t) continue;
        gl.deleteTexture(t.tex);
        gl.deleteFramebuffer(t.fbo);
      }
      return null;
    };

    let set = canFloat ? tryBuild(true) : null;
    let isFloat = Boolean(set);
    if (!set) {
      set = tryBuild(false);
      isFloat = false;
    }
    this.fbos = set;
    this.fboReady = Boolean(set);
    this.fboIsFloat = isFloat;
  }

  initResources() {
    const gl = this.gl;
    if (!gl) return;
    try {
      this.quad = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

      this.programs = {};
      this.pendingPrograms = {};
      this.failedPrograms = new Set();
      this.parallelExt = gl.getExtension('KHR_parallel_shader_compile');
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.enable(gl.SCISSOR_TEST);
      this.initFBOs();
      this.ready = true;
      // Kick off post-processing shaders asynchronously if parallel compile is available.
      if (this.parallelExt) {
        this.getProgram('brightExtract');
        this.getProgram('gaussianBlur');
        this.getProgram('compositeToneMap');
      }
    } catch (err) {
      this.ready = false;
    }
  }

  resolveSource(name) {
    if (SHADER_SOURCES[name]) return SHADER_SOURCES[name];
    const skyMatch = /^skyBackdrop_(\d+)$/.exec(name);
    if (skyMatch) return `#define SKY_STYLE ${skyMatch[1]}\n` + SKY_BACKDROP_SHADER;
    return null;
  }

  getProgram(name) {
    if (this.programs[name]) return this.programs[name];
    if (!this.gl || this.failedPrograms.has(name)) return null;
    const gl = this.gl;
    const src = this.resolveSource(name);
    if (!src) return null;
    if (this.parallelExt) {
      let pending = this.pendingPrograms[name];
      if (!pending) {
        try {
          pending = startProgramCompile(gl, src);
          this.pendingPrograms[name] = pending;
        } catch {
          this.failedPrograms.add(name);
          return null;
        }
      }
      if (!gl.getProgramParameter(pending.program, this.parallelExt.COMPLETION_STATUS_KHR)) {
        return null;
      }
      delete this.pendingPrograms[name];
      try {
        const compiled = finalizeProgram(gl, pending);
        this.programs[name] = compiled;
        return compiled;
      } catch {
        this.failedPrograms.add(name);
        return null;
      }
    }
    try {
      const compiled = compileProgram(gl, src);
      this.programs[name] = compiled;
      return compiled;
    } catch {
      this.failedPrograms.add(name);
      return null;
    }
  }

  get hasPendingPrograms() {
    return Object.keys(this.pendingPrograms).length > 0;
  }

  get available() {
    return this.ready && !this.lost && Boolean(this.gl);
  }

  recordFrameCost(ms) {
    if (!Number.isFinite(ms) || ms <= 0) return;
    this.frameTimes.push(ms);
    if (this.frameTimes.length > 40) this.frameTimes.shift();
    if (this.frameTimes.length >= 24) {
      const avg = this.frameTimes.reduce((s, v) => s + v, 0) / this.frameTimes.length;
      if (avg > 30 && this.quality > 0.62) this.quality = Math.max(0.62, this.quality - 0.14);
      else if (avg < 14 && this.quality < 1.0) this.quality = Math.min(1.0, this.quality + 0.08);
    }
  }

  bindQuadAndUniforms(prog, uniforms) {
    const gl = this.gl;
    gl.useProgram(prog.program);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.enableVertexAttribArray(prog.posLoc);
    gl.vertexAttribPointer(prog.posLoc, 2, gl.FLOAT, false, 0, 0);
    for (const [key, value] of Object.entries(uniforms)) {
      const loc = prog.uniforms[key];
      if (!loc) continue;
      if (Array.isArray(value)) {
        if (value.length === 2) gl.uniform2f(loc, value[0], value[1]);
        else if (value.length === 3) gl.uniform3f(loc, value[0], value[1], value[2]);
        else if (value.length === 4) gl.uniform4f(loc, value[0], value[1], value[2], value[3]);
      } else if (key === 'uType' || key === 'uMode' || key === 'uStyle') {
        gl.uniform1i(loc, value | 0);
      } else {
        gl.uniform1f(loc, value);
      }
    }
  }

  bindTexUnit(prog, name, tex, unit) {
    const gl = this.gl;
    const loc = prog.uniforms[name];
    if (!loc) return;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(loc, unit);
  }

  renderTo(ctx2d, shaderName, dx, dy, dw, dh, uniforms = {}, { maxDim = 540, dprCap = 1.25, bloom = 0, bloomThresh = 0.72, exposure = 1.0, compositeOp = null } = {}) {
    if (!this.available) return false;
    const prog = this.getProgram(shaderName);
    if (!prog) return false;
    const gl = this.gl;
    const cw = this.canvas.width;
    const ch = this.canvas.height;
    const scale = Math.min(dprCap * this.quality, maxDim / Math.max(dw, dh, 1));
    const rw = Math.max(32, Math.min(cw, Math.round(dw * scale)));
    const rh = Math.max(32, Math.min(ch, Math.round(dh * scale)));

    const bp = bloom > 0.01 && this.fboReady ? this.getProgram('brightExtract') : null;
    const gp = bp ? this.getProgram('gaussianBlur') : null;
    const cp = gp ? this.getProgram('compositeToneMap') : null;
    const useBloom = Boolean(bp && gp && cp);

    if (!useBloom) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.scissor(0, 0, Math.min(cw, rw + 2), Math.min(ch, rh + 2));
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.viewport(0, 0, rw, rh);
      gl.scissor(0, 0, rw, rh);
      this.bindQuadAndUniforms(prog, uniforms);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    } else {
      const { scene, halfA, halfB, quarterA, quarterB } = this.fbos;
      const hw = Math.max(16, rw >> 1);
      const hh = Math.max(16, rh >> 1);
      const qw = Math.max(8, rw >> 2);
      const qh = Math.max(8, rh >> 2);
      const sScale = [rw / scene.width, rh / scene.height];
      const hScale = [hw / halfA.width, hh / halfA.height];
      const qScale = [qw / quarterA.width, qh / quarterA.height];
      const sMax = [Math.max(0.005, (rw - 0.5) / scene.width), Math.max(0.005, (rh - 0.5) / scene.height)];
      const hMax = [Math.max(0.005, (hw - 0.5) / halfA.width), Math.max(0.005, (hh - 0.5) / halfA.height)];
      const qMax = [Math.max(0.005, (qw - 0.5) / quarterA.width), Math.max(0.005, (qh - 0.5) / quarterA.height)];

      // Pass 1: HDR scene into pooled sceneFBO.
      gl.bindFramebuffer(gl.FRAMEBUFFER, scene.fbo);
      gl.scissor(0, 0, Math.min(scene.width, rw + 2), Math.min(scene.height, rh + 2));
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.viewport(0, 0, rw, rh);
      gl.scissor(0, 0, rw, rh);
      this.bindQuadAndUniforms(prog, uniforms);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      // Pass 2: Bright extract -> halfA.
      gl.bindFramebuffer(gl.FRAMEBUFFER, halfA.fbo);
      gl.viewport(0, 0, hw, hh);
      gl.scissor(0, 0, hw, hh);
      this.bindQuadAndUniforms(bp, { uThresh: bloomThresh, uUvScale: sScale, uUvMax: sMax });
      this.bindTexUnit(bp, 'uTex', scene.tex, 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      // Pass 3: Single crisp separable Gaussian blur on half res (smooth HDR glow, lower cost).
      gl.bindFramebuffer(gl.FRAMEBUFFER, halfB.fbo);
      gl.viewport(0, 0, hw, hh);
      gl.scissor(0, 0, hw, hh);
      this.bindQuadAndUniforms(gp, { uDir: [1.45 / halfA.width, 0], uUvScale: hScale, uUvMax: hMax });
      this.bindTexUnit(gp, 'uTex', halfA.tex, 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      gl.bindFramebuffer(gl.FRAMEBUFFER, halfA.fbo);
      gl.viewport(0, 0, hw, hh);
      gl.scissor(0, 0, hw, hh);
      this.bindQuadAndUniforms(gp, { uDir: [0, 1.45 / halfA.height], uUvScale: hScale, uUvMax: hMax });
      this.bindTexUnit(gp, 'uTex', halfB.tex, 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      // Pass 4: Linear downsample halfA -> quarterA, then wide separable blur.
      gl.bindFramebuffer(gl.FRAMEBUFFER, quarterA.fbo);
      gl.viewport(0, 0, qw, qh);
      gl.scissor(0, 0, qw, qh);
      this.bindQuadAndUniforms(bp, { uThresh: -1.0, uUvScale: hScale, uUvMax: hMax });
      this.bindTexUnit(bp, 'uTex', halfA.tex, 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      gl.bindFramebuffer(gl.FRAMEBUFFER, quarterB.fbo);
      gl.viewport(0, 0, qw, qh);
      gl.scissor(0, 0, qw, qh);
      this.bindQuadAndUniforms(gp, { uDir: [1.6 / quarterA.width, 0], uUvScale: qScale, uUvMax: qMax });
      this.bindTexUnit(gp, 'uTex', quarterA.tex, 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      gl.bindFramebuffer(gl.FRAMEBUFFER, quarterA.fbo);
      gl.viewport(0, 0, qw, qh);
      gl.scissor(0, 0, qw, qh);
      this.bindQuadAndUniforms(gp, { uDir: [0, 1.6 / quarterA.height], uUvScale: qScale, uUvMax: qMax });
      this.bindTexUnit(gp, 'uTex', quarterB.tex, 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      // Pass 5: Composite + ACES Filmic tone mapping + subtle dither to default canvas.
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.scissor(0, 0, Math.min(cw, rw + 2), Math.min(ch, rh + 2));
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.viewport(0, 0, rw, rh);
      gl.scissor(0, 0, rw, rh);
      this.bindQuadAndUniforms(cp, {
        uUvScale: sScale,
        uUvMax: sMax,
        uHalfScale: hScale,
        uHalfMax: hMax,
        uQuarterScale: qScale,
        uQuarterMax: qMax,
        uBloom: bloom,
        uExposure: exposure,
        uSeed: (uniforms.uSeed || 0) + (uniforms.uTime || 0) * 0.13,
      });
      this.bindTexUnit(cp, 'uScene', scene.tex, 0);
      this.bindTexUnit(cp, 'uBloomHalf', halfA.tex, 1);
      this.bindTexUnit(cp, 'uBloomQuarter', quarterA.tex, 2);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    const sy = ch - rh;
    if (compositeOp) {
      ctx2d.save();
      ctx2d.globalCompositeOperation = compositeOp;
      ctx2d.drawImage(this.canvas, 0, sy, rw, rh, dx, dy, dw, dh);
      ctx2d.restore();
    } else {
      ctx2d.drawImage(this.canvas, 0, sy, rw, rh, dx, dy, dw, dh);
    }
    return true;
  }

  dispose() {
    this.canvas.removeEventListener('webglcontextlost', this.onLost);
    this.canvas.removeEventListener('webglcontextrestored', this.onRestored);
    this.disposeFBOs();
    const gl = this.gl;
    if (gl) {
      for (const entry of Object.values(this.programs)) {
        try { gl.deleteProgram(entry.program); } catch {}
      }
      for (const pending of Object.values(this.pendingPrograms)) {
        try { gl.deleteShader(pending.vs); gl.deleteShader(pending.fs); gl.deleteProgram(pending.program); } catch {}
      }
      if (this.quad) {
        try { gl.deleteBuffer(this.quad); } catch {}
      }
    }
    this.programs = {};
    this.pendingPrograms = {};
    this.ready = false;
  }
}

let sharedInstance = null;

export function getSharedCosmosGL() {
  if (sharedInstance && !sharedInstance.lost) return sharedInstance;
  if (typeof document === 'undefined') return null;
  if (sharedInstance?.lost) {
    sharedInstance.dispose();
    sharedInstance = null;
  }
  sharedInstance = new CosmosGL();
  return sharedInstance;
}
