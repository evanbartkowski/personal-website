// Procedural WebGL2/WebGL1 astronomical shader renderer.
// Renders localized celestial bodies into a pooled transparent offscreen canvas
// using premultiplied alpha so the 2D sky can composite them at any depth with
// zero full-screen shader cost and graceful Canvas2D fallback if unavailable.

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
  float nxy0 = mix(nx00, nx10, u.y);
  float nxy1 = mix(nx01, nx11, u.y);
  return mix(nxy0, nxy1, u.z);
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
`;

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
  float r = length(p * vec2(0.88, 1.08));
  float mask = smoothstep(1.02, 0.14, r);
  if (mask <= 0.001) { gl_FragColor = vec4(0.0); return; }

  float t = uTime * 0.008;
  vec3 sp = vec3(p * 1.9 + vec2(uSeed * 3.1, uSeed * 1.7), t + uSeed * 5.0);
  vec3 warp = vec3(
    fbm3Low(sp + vec3(0.0, 4.1, 1.2)),
    fbm3Low(sp + vec3(5.2, 1.3, 2.8)),
    fbm3Low(sp + vec3(2.4, 6.1, -1.9))
  );
  vec3 wp = sp + (warp - 0.5) * 1.65;
  float density = fbm3(wp);
  float wisps = fbm3Low(wp * 2.35 - vec3(t * 1.4, -t * 0.9, 0.0));
  float filament = pow(max(1.0 - abs(wisps * 2.0 - 1.0), 0.0), 3.0);

  // Dark subtractive Bok-globule dust lanes carve believable astronomical depth.
  float dustField = fbm3Low(wp * 1.45 + vec3(3.7, -2.1, t * 0.35));
  float dustCarve = smoothstep(0.45, 0.71, dustField);

  // Star-illuminated silver-lining rim along dust pillar edges facing the dominant star.
  vec2 toLight = uLightPos - p;
  vec2 lightDir2 = toLight / max(length(toLight), 0.08);
  float dustToward = fbm3Low((wp + vec3(lightDir2 * 0.18, 0.0)) * 1.45 + vec3(3.7, -2.1, t * 0.35));
  float rimLight = clamp((dustField - dustToward) * 3.4, 0.0, 1.0) * smoothstep(0.32, 0.62, dustField) * mask;

  float cloud = smoothstep(0.32, 0.82, density) * mask;
  float ion = filament * smoothstep(0.26, 0.76, density) * mask;

  vec3 col = mix(uColorA, uColorB, smoothstep(0.30, 0.74, warp.x));
  col = mix(col, uColorC, smoothstep(0.48, 0.82, warp.y) * 0.65);
  col += (uColorB * 0.52 + vec3(0.16, 0.21, 0.28)) * ion * 0.76;
  col += uLightColor * rimLight * 0.62;

  // Faint warm star-birth knots nestled in dense ionized ridges.
  float knots = smoothstep(0.73, 0.93, density * 0.7 + wisps * 0.45) * mask;
  col += mix(vec3(0.55, 0.44, 0.34), uLightColor * 0.78, 0.35) * knots * 0.34;

  float outAlpha = (cloud * 0.50 + ion * 0.38 + rimLight * 0.18) * (1.0 - dustCarve * 0.76);
  outAlpha = clamp(outAlpha * mask * uAlpha, 0.0, 0.95);
  gl_FragColor = vec4(col * outAlpha * 1.38, outAlpha);
}
`;

const AURORA_SHADER = COMMON_GLSL + `
uniform float uTime;
uniform float uSeed;
uniform float uAlpha;
uniform float uProgress;

float ribbon(vec2 uv, float baseY, float freq, float speed, float offset, float phase) {
  float x = uv.x;
  float fold = sin(x * freq + uTime * speed + offset + uSeed * 6.2831) * 0.075
             + sin(x * freq * 1.87 - uTime * speed * 0.55 + phase) * 0.036
             + (fbm2(vec2(x * 2.8 + uTime * 0.035 + uSeed * 11.0, offset * 2.0)) - 0.5) * 0.16;
  float dy = uv.y - (baseY + fold);
  // Silky luminous lower boundary tapering organically upward into magnetic rays.
  float lower = smoothstep(-0.075, 0.045, dy);
  float upper = exp(-max(dy, 0.0) * 3.8);
  float rays = 0.52 + 0.48 * pow(max(vnoise2(vec2(x * 38.0 + fold * 10.0, uTime * 0.12 + offset * 4.0)), 0.0), 1.3);
  float fine = 0.78 + 0.22 * vnoise2(vec2(x * 92.0 + sin(x * 19.0 + uTime * 0.1) * 3.0, offset * 7.0));
  return lower * upper * rays * fine;
}

void main() {
  float edgeX = smoothstep(0.0, 0.20, vUv.x) * smoothstep(1.0, 0.80, vUv.x);
  float edgeY = smoothstep(0.0, 0.14, vUv.y) * smoothstep(1.0, 0.78, vUv.y);
  float mask = edgeX * edgeY;
  if (mask <= 0.001) { gl_FragColor = vec4(0.0); return; }

  float r1 = ribbon(vUv, 0.28, 4.4, 0.14, 0.0, 1.3);
  float r2 = ribbon(vUv, 0.34, 5.6, -0.11, 2.2, 3.7);
  float r3 = ribbon(vUv, 0.23, 3.7, 0.09, 4.5, 5.1);

  float h1 = clamp((vUv.y - 0.22) * 1.8, 0.0, 1.0);
  float h2 = clamp((vUv.y - 0.26) * 1.8, 0.0, 1.0);
  float h3 = clamp((vUv.y - 0.18) * 1.7, 0.0, 1.0);

  vec3 c1 = mix(vec3(0.18, 0.86, 0.64), vec3(0.22, 0.58, 0.90), smoothstep(0.12, 0.72, h1));
  c1 = mix(c1, vec3(0.46, 0.34, 0.74), smoothstep(0.65, 1.0, h1));
  vec3 c2 = mix(vec3(0.16, 0.76, 0.78), vec3(0.32, 0.48, 0.88), smoothstep(0.15, 0.82, h2));
  vec3 c3 = mix(vec3(0.26, 0.80, 0.60), vec3(0.48, 0.34, 0.70), smoothstep(0.22, 0.88, h3));

  vec3 col = (c1 * r1 * 0.78 + c2 * r2 * 0.56 + c3 * r3 * 0.42);
  float intensity = (r1 * 0.55 + r2 * 0.40 + r3 * 0.30);
  float alpha = clamp(intensity * mask * uAlpha * 1.25, 0.0, 0.82);
  gl_FragColor = vec4(col * mask * uAlpha * 1.08, alpha);
}
`;

const BLACK_HOLE_SHADER = COMMON_GLSL + `
uniform float uTime;
uniform float uSeed;
uniform float uAlpha;
uniform float uTilt;
uniform float uRoll;

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float dist = length(p);
  float outerFade = smoothstep(1.0, 0.70, dist);
  if (outerFade <= 0.001) { gl_FragColor = vec4(0.0); return; }

  p = rot2(uRoll) * p;
  float pitch = uTilt;
  vec3 ro = vec3(0.0, sin(pitch) * 2.55, cos(pitch) * 2.55);
  vec3 fwd = normalize(-ro);
  vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), fwd));
  vec3 up = cross(fwd, right);
  vec3 rd = normalize(fwd + p.x * right * 0.56 + p.y * up * 0.56);

  float rs = 0.24;
  float diskIn = 0.34;
  float diskOut = 1.08;
  vec3 pos = ro;
  vec3 dir = rd;
  vec3 accum = vec3(0.0);
  float transmittance = 1.0;
  bool captured = false;
  float minR = 10.0;

  for (int i = 0; i < 42; i++) {
    float r = length(pos);
    minR = min(minR, r);
    if (r < rs) { captured = true; break; }
    if (r > 3.6 && i > 8) break;

    float stepSize = max(0.032, min(0.14, (r - rs) * 0.34));
    vec3 acc = -pos * (0.28 / max(r * r * r, 0.015));
    vec3 nextDir = normalize(dir + acc * stepSize);
    vec3 nextPos = pos + nextDir * stepSize;

    // Intersect equatorial accretion plane between pos and nextPos.
    if (pos.y * nextPos.y <= 0.0) {
      float f = abs(pos.y) / max(abs(pos.y - nextPos.y), 1e-5);
      vec3 hit = mix(pos, nextPos, f);
      float hr = length(hit.xz);
      if (hr > diskIn && hr < diskOut) {
        float u = (hr - diskIn) / (diskOut - diskIn);
        float angle = atan(hit.z, hit.x);
        float omega = 2.85 / sqrt(max(hr, 0.09));
        float shear = angle + omega - uTime * (0.38 + (1.0 - u) * 0.42);
        // Layered turbulent plasma filaments with Keplerian spiral shear.
        float band1 = vnoise2(vec2(hr * 24.0, shear * 2.4));
        float band2 = fbm2(vec2(hr * 11.0 + uSeed * 7.0, shear * 1.25));
        float turb = fbm2(vec2(hr * 18.0 - uTime * 0.04, shear * 0.85 + band2 * 1.6));
        float streaks = 0.38 + 0.62 * mix(band1, turb, 0.65);

        // Relativistic Doppler beaming: approaching side (-x) brighter & blueshifted.
        float doppler = clamp(1.0 - hit.x / max(hr, 0.1) * 0.48, 0.42, 1.65);
        float profile = smoothstep(0.0, 0.06, u) * pow(max(1.0 - u, 0.0), 1.55);

        vec3 isco = vec3(0.92, 0.96, 1.0);
        vec3 hot = vec3(1.0, 0.92, 0.74);
        vec3 mid = vec3(0.92, 0.58, 0.25);
        vec3 cool = vec3(0.42, 0.19, 0.10);
        vec3 diskCol = mix(isco, hot, smoothstep(0.0, 0.12, u));
        diskCol = mix(diskCol, mid, smoothstep(0.10, 0.46, u));
        diskCol = mix(diskCol, cool, smoothstep(0.40, 0.96, u));
        diskCol = mix(diskCol, vec3(0.84, 0.91, 1.0), clamp((doppler - 1.08) * 0.48, 0.0, 0.36));

        float emission = profile * streaks * doppler * 1.48;
        accum += diskCol * emission * transmittance;
        transmittance *= clamp(1.0 - profile * streaks * 0.74, 0.14, 1.0);
      }
    }

    pos = nextPos;
    dir = nextDir;
  }

  // Subtle background micro-star lensing smeared tangentially outside the Einstein radius.
  if (!captured && dist > 0.26 && dist < 0.88) {
    float lAng = atan(dir.y, dir.x);
    float starGrid = vnoise2(vec2(lAng * 18.0 + uSeed * 19.0, length(dir.xy) * 14.0));
    float micro = pow(max(starGrid, 0.0), 18.0) * smoothstep(0.88, 0.40, dist);
    accum += vec3(0.82, 0.89, 1.0) * micro * 0.55;
  }

  // Razor-thin primary Einstein photon ring + delicate secondary sub-ring outside shadow.
  float photonRing = captured ? 0.0 : exp(-abs(minR - rs * 1.06) * 42.0);
  float subRing = captured ? 0.0 : exp(-abs(minR - rs * 1.18) * 26.0) * 0.28;
  vec3 ringCol = mix(vec3(1.0, 0.92, 0.76), vec3(0.95, 0.76, 0.48), clamp(minR * 1.8, 0.0, 1.0));
  accum += ringCol * (photonRing * 0.98 + subRing);

  // Faint halo scattered outside the inner lensing shell.
  float halo = captured ? 0.0 : exp(-max(dist - 0.18, 0.0) * 5.2) * 0.16;
  accum += vec3(0.86, 0.56, 0.28) * halo;

  float lum = max(accum.r, max(accum.g, accum.b));
  float eventHorizon = captured ? smoothstep(0.34, 0.20, dist) : 0.0;
  float alpha = clamp((lum * 1.18 + eventHorizon * 0.995) * outerFade * uAlpha, 0.0, 1.0);
  vec3 outCol = clamp(accum, 0.0, 1.36) * outerFade * uAlpha;
  gl_FragColor = vec4(outCol, alpha);
}
`;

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
  float jet = sin(lat * 18.0 + uSeed * 6.0) * 0.06 + sin(lat * 9.0) * 0.09;
  float warp = fbm3Low(vec3(lon * 1.6 + t * (0.045 + 0.025 * cos(lat * 3.0)), lat * 6.5, uSeed * 4.0)) - 0.5;
  float y = lat + warp * 0.14 + jet * 0.15;
  float bands = 0.5 + 0.5 * sin(y * 23.0 + fbm3Low(vec3(n.x * 3.0 + t * 0.03, y * 5.0, n.z * 3.0)) * 2.1);
  float fine = vnoise3(vec3(n.x * 8.0 + t * 0.07, y * 22.0, n.z * 8.0 + uSeed * 3.0));

  vec3 pale = vec3(0.68, 0.74, 0.79);
  vec3 slate = vec3(0.32, 0.44, 0.54);
  vec3 ochre = vec3(0.62, 0.53, 0.40);
  vec3 deep = vec3(0.14, 0.22, 0.30);

  vec3 col = mix(deep, slate, smoothstep(0.12, 0.60, bands));
  col = mix(col, pale, smoothstep(0.55, 0.92, bands) * 0.85);
  float equatorial = exp(-pow(abs(lat - 0.09), 2.0) * 14.0);
  col = mix(col, ochre, equatorial * (0.35 + 0.45 * fine));
  col = mix(col, pale * 0.88, smoothstep(0.55, 0.95, abs(lat)) * 0.4);

  // Subtle anticyclonic oval storm.
  vec2 sp = vec2(mod(lon + 3.14159 - t * 0.045, 6.28318) - 3.14159 - 0.42, (lat + 0.22) * 2.4);
  float sd = length(sp);
  float swirl = sin(sd * 28.0 - atan(sp.y, sp.x) * 2.0) * 0.5 + 0.5;
  float storm = smoothstep(0.28, 0.04, sd);
  col = mix(col, mix(vec3(0.68, 0.56, 0.40), vec3(0.76, 0.72, 0.65), swirl * 0.45), storm * 0.72);
  return col * (0.90 + 0.16 * fine);
}

float icyHeight(vec3 n) {
  float h = fbm3Low(n * 3.1 + vec3(uSeed * 3.7));
  // Delicate Europa-like lineae fractures without heavy coral embossing.
  float f1 = 1.0 - abs(vnoise3(n * 6.5 + vec3(1.2, 3.1, -0.7)) * 2.0 - 1.0);
  float f2 = 1.0 - abs(vnoise3(n * 13.0 + vec3(-2.3, 0.9, 4.1)) * 2.0 - 1.0);
  float fractures = pow(max(f1, 0.0), 14.0) * 0.55 + pow(max(f2, 0.0), 18.0) * 0.35;
  return h * 0.52 - fractures * 0.22;
}

float rockyHeight(vec3 n) {
  float base = fbm3(n * 2.9 + vec3(uSeed * 5.3));
  float ridge = 1.0 - abs(fbm3Low(n * 6.2 + vec3(-1.8, 2.2, 0.6)) * 2.0 - 1.0);
  float craters = vnoise3(n * 14.0 + vec3(uSeed));
  float bowl = smoothstep(0.20, 0.07, craters);
  return base * 0.72 + pow(max(ridge, 0.0), 2.4) * 0.35 - bowl * 0.25;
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
  // Differential Keplerian particle granularity simulates thousands of orbiting ice boulders & dust ringlets.
  float kepler = angle + uTime * (0.045 / max(pow(r, 1.25), 0.2));
  float fine1 = 0.5 + 0.5 * sin(u * 160.0 + vnoise2(vec2(u * 44.0, uSeed * 5.0)) * 2.5);
  float fine2 = 0.5 + 0.5 * sin(u * 380.0);
  float sparkle = 0.72 + 0.56 * vnoise2(vec2(u * 95.0, kepler * 26.0));
  float density = smoothstep(0.0, 0.04, u) * smoothstep(1.0, 0.91, u);
  density *= (0.40 + 0.34 * fine1 + 0.16 * fine2 + 0.14 * sparkle);

  // Distinct C (inner translucent), B (dense bright), Cassini gap, A, Encke gap, and narrow F-ring.
  float innerC = u < 0.22 ? mix(0.28, 0.55, u / 0.22) : 1.0;
  float denseB = (u >= 0.22 && u < 0.54) ? 1.15 : 1.0;
  float cassini = 1.0 - smoothstep(0.54, 0.555, u) * (1.0 - smoothstep(0.625, 0.64, u)) * 0.94;
  float encke = 1.0 - smoothstep(0.84, 0.85, u) * (1.0 - smoothstep(0.87, 0.88, u)) * 0.78;
  float fRing = exp(-pow(abs(u - 0.955) * 48.0, 2.0)) * 0.55;
  density = density * innerC * denseB * cassini * encke + fRing * 0.32;
  if (typeF > 0.5) density *= 0.44;

  // Planet shadow cast onto the far rings.
  float b = dot(hit, lightDir);
  float shadow = 1.0;
  if (b < 0.0) {
    float perp = length(hit - lightDir * b);
    shadow = smoothstep(planetR * 0.96, planetR * 1.06, perp);
  }

  vec3 warmIce = vec3(0.79, 0.74, 0.64);
  vec3 coolIce = vec3(0.62, 0.72, 0.82);
  vec3 col = mix(coolIce, warmIce, smoothstep(0.18, 0.80, u) * (typeF > 0.5 ? 0.22 : 0.72)) * lightColor;
  col *= 0.16 + 0.84 * shadow;
  float alpha = clamp(density * (typeF > 0.5 ? 0.38 : 0.72), 0.0, 0.85);
  return vec4(col, alpha);
}

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  p = rot2(uRoll) * p;
  float radius = (uType == 0) ? 0.43 : (uType == 1) ? 0.52 : (uType == 3) ? 0.52 : 0.66;
  float rInner = (uType == 0) ? 0.57 : 0.69;
  float rOuter = (uType == 0) ? 0.96 : 0.94;
  bool hasRings = (uType == 0 || uType == 1);

  vec3 ro = vec3(0.0, 0.0, 3.0);
  vec3 rd = normalize(vec3(p * 1.02, -3.0));
  vec3 lightDir = normalize(uLightDir);
  // Ring plane tilted slightly from XZ plane so camera along +Z sees a dramatic 3D ellipse.
  vec3 ringNormal = normalize(vec3(0.0, cos(uRingTilt), sin(uRingTilt)));

  // Living Star / Sun rendering path with spectral temperature, prominences, and occasional flare arcs.
  if (uType == 3) {
    float d = length(p);
    float ang = atan(p.y, p.x);
    float temp = clamp(uStarTemp, 0.0, 1.0);
    vec3 coreM = vec3(1.0, 0.72, 0.44);
    vec3 edgeM = vec3(0.72, 0.24, 0.08);
    vec3 coreG = vec3(1.0, 0.95, 0.78);
    vec3 edgeG = vec3(0.88, 0.48, 0.16);
    vec3 coreB = vec3(0.92, 0.96, 1.0);
    vec3 edgeB = vec3(0.42, 0.66, 0.98);
    vec3 centerCol = temp < 0.5 ? mix(coreM, coreG, temp * 2.0) : mix(coreG, coreB, (temp - 0.5) * 2.0);
    vec3 edgeCol = temp < 0.5 ? mix(edgeM, edgeG, temp * 2.0) : mix(edgeG, edgeB, (temp - 0.5) * 2.0);

    float corona = exp(-max(d - radius, 0.0) * 6.2) * 0.40;
    float rays = 0.72 + 0.28 * sin(ang * 13.0 + uTime * 0.12 + vnoise2(vec2(ang * 5.0, uTime * 0.08)) * 3.0);
    // Animated arching chromospheric prominences emerging softly beyond the limb.
    float pLoop1 = exp(-pow(abs(ang - (0.55 + uSeed * 4.0)) * 5.0, 2.0)) * exp(-pow(abs(d - (radius + 0.085)) * 18.0, 2.0));
    float pLoop2 = exp(-pow(abs(ang + (1.4 - uSeed * 2.5)) * 5.8, 2.0)) * exp(-pow(abs(d - (radius + 0.068)) * 20.0, 2.0));
    float flareBeat = pow(max(sin(uTime * 0.19 + uSeed * 12.0), 0.0), 6.0);
    float flareArc = exp(-pow(abs(ang - 2.1) * 4.2, 2.0)) * exp(-max(d - radius, 0.0) * 9.0) * flareBeat * 0.55;
    float prom = (pLoop1 * (0.5 + 0.5 * sin(uTime * 0.23 + uSeed * 5.0)) + pLoop2 * (0.45 + 0.55 * cos(uTime * 0.18))) * 0.65;

    vec3 col = edgeCol * (corona * rays + prom * 1.15) + centerCol * flareArc;
    float alpha = clamp((corona * rays + prom * 0.7 + flareArc * 0.6) * 1.15, 0.0, 1.0);
    if (d < radius) {
      float z = sqrt(max(radius * radius - d * d, 0.0));
      vec3 n = normalize(vec3(p.x, p.y, z));
      float gran = fbm3Low(n * 9.0 + vec3(uTime * 0.065, -uTime * 0.042, uSeed * 5.0));
      float plasma = fbm3Low(n * 4.8 + vec3(-uTime * 0.03, uTime * 0.045, gran * 0.8));
      float fine = vnoise3(n * 24.0 + vec3(-uTime * 0.12, uTime * 0.09, 0.0));
      float spotField = fbm3Low(n * 3.2 + vec3(uTime * 0.012, uSeed * 3.0, 0.0));
      float spots = smoothstep(0.28, 0.17, spotField);
      float faculae = smoothstep(0.30, 0.36, spotField) * (1.0 - smoothstep(0.36, 0.44, spotField));
      float limb = pow(max(n.z, 0.0), 0.48);
      vec3 surf = mix(edgeCol, centerCol, limb) * (0.84 + 0.24 * mix(mix(gran, plasma, 0.45), fine, 0.32));
      surf = surf * (1.0 - spots * 0.52) + centerCol * faculae * 0.22;
      float aa = smoothstep(radius, radius - 0.014, d);
      col = mix(col, surf, aa);
      alpha = max(alpha, aa);
    }
    alpha *= uAlpha;
    gl_FragColor = vec4(col * alpha, alpha);
    return;
  }

  // Evaluate sphere intersection.
  float b = dot(ro, rd);
  float c = dot(ro, ro) - radius * radius;
  float disc = b * b - c;
  float tSphere = disc > 0.0 ? (-b - sqrt(disc)) : 1e9;
  bool hitSphere = disc > 0.0 && tSphere > 0.0;

  // Evaluate ring intersection.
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

  // Atmospheric rim halo just outside the limb.
  float pd = length(p);
  if (!hitSphere && pd < radius + 0.09) {
    float glow = exp(-max(pd - radius, 0.0) * 34.0);
    vec2 pn = p / max(pd, 1e-5);
    float daySide = smoothstep(-0.35, 0.85, dot(vec3(pn, 0.0), lightDir));
    vec3 rimCol = (uType == 2) ? vec3(0.74, 0.56, 0.40) : vec3(0.46, 0.72, 0.90);
    float ra = glow * daySide * 0.34;
    accum = rimCol * ra;
    alpha = ra;
  }

  // Back ring behind planet.
  if (ringCol.a > 0.0 && tRing >= tSphere) {
    accum = ringCol.rgb * ringCol.a + accum * (1.0 - ringCol.a);
    alpha = ringCol.a + alpha * (1.0 - ringCol.a);
  }

  // Planet globe.
  if (hitSphere) {
    vec3 hp = ro + rd * tSphere;
    vec3 n = normalize(hp);
    float rotAngle = uTime * (uType == 0 ? 0.018 : 0.011);
    vec3 rn = vec3(n.x * cos(rotAngle) + n.z * sin(rotAngle), n.y, -n.x * sin(rotAngle) + n.z * cos(rotAngle));

    vec3 albedo = vec3(0.5);
    vec3 bumpN = n;
    if (uType == 0) {
      albedo = gasAlbedo(rn, uTime);
    } else if (uType == 1) {
      float h = icyHeight(rn);
      float eps = 0.016;
      float hx = icyHeight(normalize(rn + vec3(eps, 0.0, 0.0)));
      float hy = icyHeight(normalize(rn + vec3(0.0, eps, 0.0)));
      bumpN = normalize(n - vec3(hx - h, hy - h, 0.0) * 1.45);
      vec3 ice = vec3(0.76, 0.84, 0.91);
      vec3 deepIce = vec3(0.38, 0.52, 0.66);
      vec3 lineae = vec3(0.54, 0.48, 0.44);
      float plain = smoothstep(0.08, 0.48, h);
      albedo = mix(deepIce, ice, plain);
      float crackMask = smoothstep(0.08, -0.08, h);
      albedo = mix(albedo, lineae, crackMask * 0.35);
    } else {
      float h = rockyHeight(rn);
      float eps = 0.014;
      float hx = rockyHeight(normalize(rn + vec3(eps, 0.0, 0.0)));
      float hy = rockyHeight(normalize(rn + vec3(0.0, eps, 0.0)));
      bumpN = normalize(n - vec3(hx - h, hy - h, 0.0) * 4.5);
      vec3 basalt = vec3(0.18, 0.21, 0.26);
      vec3 ochre = vec3(0.58, 0.42, 0.31);
      vec3 dust = vec3(0.70, 0.59, 0.48);
      albedo = mix(basalt, ochre, smoothstep(0.18, 0.52, h));
      albedo = mix(albedo, dust, smoothstep(0.58, 0.88, h) * 0.65);
    }

    float ndl = dot(bumpN, lightDir);
    float diffuse = smoothstep(-0.08, 0.95, ndl);
    float terminatorWarm = exp(-pow(ndl * 4.5, 2.0)) * 0.22;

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
            ringShadow = mix(uType == 0 ? 0.34 : 0.68, 1.0, cassiniGap);
          }
        }
      }
    }

    float fresnel = pow(max(1.0 - max(dot(n, -rd), 0.0), 0.0), 3.6);
    vec3 atmoTint = ((uType == 2) ? vec3(0.72, 0.54, 0.38) : vec3(0.52, 0.78, 0.94)) * mix(vec3(1.0), uLightColor, 0.45);
    float dayMask = smoothstep(-0.18, 0.55, dot(n, lightDir));
    // Subtle reflected ring-shine softens the planet's equatorial night side.
    float ringShine = hasRings ? (1.0 - smoothstep(-0.2, 0.35, ndl)) * exp(-pow(abs(n.y) * 3.8, 2.0)) * (uType == 0 ? 0.095 : 0.045) : 0.0;

    vec3 nightAmbient = albedo * (0.042 + ringShine * vec3(0.85, 0.88, 0.96));
    vec3 lit = albedo * uLightColor * diffuse * ringShadow + albedo * vec3(1.0, 0.76, 0.54) * terminatorWarm;
    vec3 surfCol = nightAmbient + lit + atmoTint * fresnel * dayMask * 0.55;
    // Soft anti-aliased outer limb edge.
    float edgeAA = smoothstep(radius, radius - 0.012, pd);
    accum = mix(accum, surfCol, edgeAA);
    alpha = max(alpha, edgeAA);
  }

  // Front ring in front of planet.
  if (ringCol.a > 0.0 && tRing < tSphere) {
    accum = ringCol.rgb * ringCol.a + accum * (1.0 - ringCol.a);
    alpha = ringCol.a + alpha * (1.0 - ringCol.a);
  }

  alpha = clamp(alpha * uAlpha, 0.0, 1.0);
  gl_FragColor = vec4(accum * uAlpha, alpha);
}
`;

const GALAXY_SHADER = COMMON_GLSL + `
uniform float uTime;
uniform float uSeed;
uniform float uAlpha;
uniform float uTilt;
uniform float uRoll;

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  p = rot2(uRoll) * p;
  p.y /= max(uTilt, 0.28);
  float r = length(p);
  if (r > 1.0) { gl_FragColor = vec4(0.0); return; }

  float angle = atan(p.y, p.x);
  // Subtle Keplerian differential rotation.
  float spin = uTime * 0.014 / (0.45 + r * 1.1);
  float spiral = 3.0 * (angle + spin) + log(max(r, 0.035)) * 7.8 + uSeed * 6.2831;
  float arms = pow(max(0.5 + 0.5 * cos(spiral), 0.0), 2.1);
  float secondary = pow(max(0.5 + 0.5 * cos(spiral * 2.0 + 1.4), 0.0), 3.0) * 0.35;

  float noise = fbm2(vec2(r * 7.5 + uSeed * 9.0, spiral * 0.45));
  float fine = vnoise2(vec2(r * 19.0, (angle + spin) * 9.0));
  float dustLane = smoothstep(0.45, 0.85, sin(spiral + 0.85) * 0.5 + 0.5) * smoothstep(0.10, 0.28, r) * smoothstep(0.88, 0.32, r);
  float bulge = exp(-r * 6.2) * 1.35 + exp(-r * 2.4) * 0.28;
  float radial = smoothstep(0.98, 0.12, r);

  float armLight = (arms + secondary) * (0.48 + 0.72 * noise) * radial;
  armLight *= (1.0 - dustLane * 0.58 * (0.4 + 0.6 * fine));

  // Faint H-II star-forming knots tucked into spiral arms.
  float knots = smoothstep(0.76, 0.96, fine * arms) * smoothstep(0.18, 0.4, r) * radial;

  vec3 coreCol = vec3(1.0, 0.92, 0.76);
  vec3 armCol = mix(vec3(0.44, 0.62, 0.88), vec3(0.68, 0.78, 0.94), noise);
  vec3 knotCol = vec3(0.76, 0.54, 0.68);
  vec3 col = coreCol * bulge + armCol * armLight * 0.95 + knotCol * knots * 0.48;

  // Delicate outer stellar halo.
  float halo = exp(-r * 3.1) * 0.10;
  col += vec3(0.55, 0.62, 0.78) * halo;

  float alpha = clamp((bulge * 0.92 + armLight * 0.72 + knots * 0.3 + halo) * radial * uAlpha, 0.0, 1.0);
  gl_FragColor = vec4(col * alpha * 1.15, alpha);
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

class CosmosGL {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 768;
    this.canvas.height = 512;
    this.lost = false;
    this.ready = false;
    this.isWebGL2 = false;
    this.quality = 1.0;
    this.frameTimes = [];
    this.programs = {};
    this.gl = null;
    this.quad = null;

    this.onLost = event => {
      event.preventDefault();
      this.lost = true;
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

  initResources() {
    const gl = this.gl;
    if (!gl) return;
    try {
      this.quad = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

      this.programs = {
        nebula: compileProgram(gl, NEBULA_SHADER),
        aurora: compileProgram(gl, AURORA_SHADER),
        blackHole: compileProgram(gl, BLACK_HOLE_SHADER),
        planet: compileProgram(gl, PLANET_SHADER),
        galaxy: compileProgram(gl, GALAXY_SHADER),
      };
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.enable(gl.SCISSOR_TEST);
      this.ready = true;
    } catch {
      this.ready = false;
    }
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
      if (avg > 28 && this.quality > 0.62) this.quality = Math.max(0.62, this.quality - 0.14);
      else if (avg < 14 && this.quality < 1.0) this.quality = Math.min(1.0, this.quality + 0.08);
    }
  }

  renderTo(ctx2d, shaderName, dx, dy, dw, dh, uniforms = {}, { maxDim = 420, dprCap = 1.25 } = {}) {
    if (!this.available) return false;
    const prog = this.programs[shaderName];
    if (!prog) return false;
    const gl = this.gl;
    const scale = Math.min(dprCap * this.quality, maxDim / Math.max(dw, dh, 1));
    const rw = Math.max(32, Math.min(this.canvas.width, Math.round(dw * scale)));
    const rh = Math.max(32, Math.min(this.canvas.height, Math.round(dh * scale)));

    // Clear a 2px border outside the viewport so Canvas2D bilinear upscaling never samples stale pixels.
    gl.scissor(0, 0, Math.min(this.canvas.width, rw + 2), Math.min(this.canvas.height, rh + 2));
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.viewport(0, 0, rw, rh);
    gl.scissor(0, 0, rw, rh);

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
      } else if (key === 'uType') {
        gl.uniform1i(loc, value | 0);
      } else {
        gl.uniform1f(loc, value);
      }
    }

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    const sy = this.canvas.height - rh;
    ctx2d.drawImage(this.canvas, 0, sy, rw, rh, dx, dy, dw, dh);
    return true;
  }

  dispose() {
    this.canvas.removeEventListener('webglcontextlost', this.onLost);
    this.canvas.removeEventListener('webglcontextrestored', this.onRestored);
    const gl = this.gl;
    if (gl) {
      for (const entry of Object.values(this.programs)) {
        try { gl.deleteProgram(entry.program); } catch {}
      }
      if (this.quad) {
        try { gl.deleteBuffer(this.quad); } catch {}
      }
    }
    this.programs = {};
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
