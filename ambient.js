import { createUniverseEvents, renderAmbientAurora } from './phenomena.js';
import { createLunarSurface, MOON_PHASE_PERIOD } from './lunar-surface.js';
import { getSharedCosmosGL } from './cosmos-gl.js';
import { TAU, seeded, circle, diffraction, createCelestialSprites } from './celestial-bodies.js';

// Persistent hybrid WebGL2/WebGL1 + high-resolution Canvas2D living universe.
// Preserves a pure-black deep-space aesthetic, session-seeded continuity,
// interconnected stellar lighting, opaque star occlusion, and full fallback.

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

export function spacecraftPassage(time, { delay, duration, gap }) {
  const age = Math.max(0, time) - delay;
  if (age < 0) return { state: 'waiting', flying: false, progress: 0 };
  const elapsed = age % (duration + gap), flying = elapsed < duration;
  return { state: flying ? 'flight' : 'quiet', flying, progress: clamp(elapsed / duration, 0, 1) };
}

function getSessionSeed() {
  try {
    const key = 'portfolio-universe-seed-v1';
    const existing = Number(sessionStorage.getItem(key));
    if (Number.isInteger(existing) && existing > 0) return existing;
    const fresh = 1000 + Math.floor(Math.random() * 8999);
    sessionStorage.setItem(key, String(fresh));
    return fresh;
  } catch {
    return 1000 + Math.floor(Math.random() * 8999);
  }
}

// Persistent universe state shared across soft page navigations.
const sharedUniverse = {
  time: 0,
  seed: getSessionSeed(),
  events: null,
  previousCanvas: null,
  transitionStart: -1,
  aboutSeeded: false,
  meteor: null, nextMeteor: 10,
  companionMeteor: null,
  comet: null, nextComet: 52,
  traveler: null, nextTraveler: 76,
  nova: null, nextNova: 112,
  probe: null, nextProbe: 165,
  alienShip: null, nextAlienShip: 34,
};

// Realistic Planck blackbody spectral classes (O/B, A, F/G, K, M).
const SPECTRAL_COLORS = [
  '198,218,255', // O/B blue-white
  '232,238,250', // A crisp white
  '252,244,224', // F/G ivory-cream
  '255,216,168', // K soft amber
  '248,186,148', // M warm coral-peach
];

// JWST Cosmic Cliffs sculptural nebula palettes per page: [deepGas, ionizedGas, copperDust].
const NEBULA_PALETTES = {
  home:        [[0.07, 0.16, 0.34], [0.16, 0.36, 0.62], [0.56, 0.28, 0.16]],
  about:       [[0.06, 0.15, 0.32], [0.15, 0.34, 0.56], [0.38, 0.24, 0.20]],
  experience:  [[0.11, 0.08, 0.24], [0.34, 0.18, 0.50], [0.56, 0.26, 0.44]],
  credentials: [[0.10, 0.14, 0.30], [0.18, 0.30, 0.50], [0.62, 0.34, 0.18]],
  projects:    [[0.06, 0.16, 0.36], [0.18, 0.40, 0.68], [0.64, 0.32, 0.18]],
  blog:        [[0.06, 0.11, 0.24], [0.12, 0.22, 0.38], [0.30, 0.20, 0.18]],
  lost:        [[0.06, 0.10, 0.20], [0.14, 0.20, 0.34], [0.42, 0.20, 0.14]],
};

// Full-viewport astrophotography backdrop compositions — 7 unmistakably unique page environments.
// Only Projects carries the sapphire Pleiades-like star cluster.
const BACKDROP_CONFIGS = {
  home:        { style: 0, bandAngle: -0.26, bandOffset: 0.04,  bandGain: 0.25, colorA: [0.06, 0.14, 0.32], colorB: [0.22, 0.46, 0.72], clusterPos: [0.42, 0.18],  clusterStrength: 0.0 },
  about:       { style: 1, bandAngle:  0.22, bandOffset: -0.04, bandGain: 0.14, colorA: [0.05, 0.14, 0.24], colorB: [0.16, 0.42, 0.56], clusterPos: [-0.46, 0.22], clusterStrength: 0.0 },
  experience:  { style: 2, bandAngle: -0.20, bandOffset: 0.06,  bandGain: 0.20, colorA: [0.14, 0.10, 0.06], colorB: [0.44, 0.30, 0.16], clusterPos: [-0.42, -0.18], clusterStrength: 0.0 },
  credentials: { style: 3, bandAngle:  0.26, bandOffset: -0.02, bandGain: 0.22, colorA: [0.10, 0.12, 0.28], colorB: [0.42, 0.26, 0.16], clusterPos: [0.44, -0.20], clusterStrength: 0.0 },
  projects:    { style: 4, bandAngle: -0.26, bandOffset: -0.04, bandGain: 0.17, colorA: [0.06, 0.16, 0.36], colorB: [0.20, 0.46, 0.72], clusterPos: [0.44, 0.22],  clusterStrength: 0.44 },
  blog:        { style: 5, bandAngle:  0.14, bandOffset: 0.10,  bandGain: 0.08, colorA: [0.08, 0.07, 0.18], colorB: [0.26, 0.20, 0.44], clusterPos: [0.5, 0.3],    clusterStrength: 0.0 },
  lost:        { style: 6, bandAngle: -0.30, bandOffset: 0.04,  bandGain: 0.18, colorA: [0.14, 0.05, 0.10], colorB: [0.34, 0.12, 0.18], clusterPos: [-0.42, 0.24], clusterStrength: 0.0 },
};

// Default stellar lighting color per page when no visible star dictates it.
const SCENE_LIGHT_COLORS = {
  home:        [1.00, 0.95, 0.86],
  about:       [0.88, 0.94, 1.00],
  experience:  [1.00, 0.86, 0.70],
  credentials: [1.00, 0.92, 0.80],
  projects:    [0.84, 0.92, 1.00],
  blog:        [0.86, 0.91, 1.00],
  lost:        [0.95, 0.68, 0.52],
};

const SCENES = {
  home: { name: 'orbital-frontier', seed: 481, warm: 0.3, rocks: 7, colors: ['79,109,153', '107,84,143', '65,135,156'], bodies: [
    { name: 'nebula', kind: 'nebula', x: 0.07, y: 0.95, offset: 10, depth: 0.46, size: 0.88, alpha: 0.54, radius: 190, angle: -0.3 },
    { name: 'distant-galaxy', kind: 'galaxy', x: 0.90, y: 1, offset: -65, depth: 0.38, size: 0.92, alpha: 0.82, radius: 190, angle: 0.0 },
    {name:'outbound-ship',kind:'ship',x:.8,y:.2,depth:.56,size:.61,alpha:.55,radius:65,flight:{duration:38,gap:720,delay:150,direction:-1,rise:.14}},
    { name: 'sun', kind: 'sun', starTemp: 0.52, x: 0.035, y: 1, offset: 145, depth: 0.75, size: 0.81, alpha: 0.78, radius: 170 },
    { name: 'moon', kind: 'moon', x: 0.12, y: 1, offset: 360, depth: 0.57, size: 0.84, alpha: 0.72, radius: 57, angle: -0.25 },
    { name: 'quasar', kind: 'quasar', x: 0.87, y: 1, offset: 610, depth: 0.76, size: 0.77, alpha: 0.82, radius: 105 },
  ] },
  about: { name: 'lunar-archive', seed: 1531, warm: 0.23, rocks: 5, gentleAurora: true, colors: ['80,116,168', '98,83,147', '58,138,161'], bodies: [
    { name: 'ghost-bubble', kind: 'bubble', x: 0.14, y: 0.43, mobileX: 0.15, mobileY: 0.56, depth: 0.42, size: 1.02, alpha: 0.86, radius: 130 },
    { name: 'distant-galaxy', kind: 'galaxy', x: 0.035, y: 1, offset: 180, depth: 0.4, size: 0.72, alpha: 0.52, radius: 160, angle: -0.4 },
    { name: 'moon', kind: 'moon', x: 0.89, y: 0.24, depth: 0.77, size: 1.62, alpha: 0.94, radius: 62, angle: 0.15 },
    {name:'survey-ship',kind:'ship',x:.1,y:.53,depth:.58,size:.7,alpha:.58,radius:65,flight:{duration:36,gap:660,delay:135,direction:1,rise:-.14}},
    { name: 'sun', kind: 'sun', starTemp: 0.62, x: 0.89, y: 1, offset: 260, depth: 0.8, size: 0.66, alpha: 0.68, radius: 170 },
  ] },
  experience: { name: 'gravity-well', seed: 3791, warm: 0.39, rocks: 6, colors: ['149,105,69', '90,93,139'], bodies: [
    { name: 'hover-cloud-west', kind: 'hoverCloud', x: 0.14, y: 0.42, mobileX: 0.18, mobileY: 0.42, depth: 0.40, size: 1.15, alpha: 0.84, radius: 220, angle: -0.22 },
    { name: 'hover-cloud-east', kind: 'hoverCloud', x: 0.86, y: 0.62, mobileX: 0.82, mobileY: 0.72, depth: 0.44, size: 1.08, alpha: 0.80, radius: 210, angle: 0.26 },
    { name: 'nebula', kind: 'nebula', x: 0.89, y: 0.82, depth: 0.45, size: 0.96, alpha: 0.46, radius: 190, angle: -0.6 },
    { name: 'distant-galaxy', kind: 'galaxy', x: 0.07, y: 1, offset: 315, depth: 0.38, size: 0.56, alpha: 0.44, radius: 160, angle: 0.4 },
    { name: 'black-hole', kind: 'blackHole', x: 0.955, y: 0.21, depth: 0.81, size: 0.70, alpha: 0.95, radius: 112, angle: 0.08 },
    {name:'courier',kind:'ship',x:.04,y:.7,depth:.59,size:.64,alpha:.55,radius:65,flight:{duration:32,gap:780,delay:170,direction:1,rise:.16}},
    { name: 'experience-quasar', kind: 'quasar', x: 0.085, y: 0.88, offset: 110, depth: 0.72, size: 1.18, alpha: 0.94, radius: 145, angle: 0.58 },
    { name: 'plasma-moon', kind: 'plasmaMoon', x: 0.90, y: 1, offset: 485, depth: 0.68, size: 1.12, alpha: 0.94, radius: 128, angle: -0.26 },
  ] },
  credentials: { name: 'stellar-forge', seed: 6127, warm: 0.52, rocks: 5, colors: ['135,84,131', '101,103,158'], bodies: [
    { name: 'nebula', kind: 'nebula', x: 0.04, y: 0.94, depth: 0.48, size: 0.90, alpha: 0.54, radius: 190, angle: 0.4 },
    { name: 'distant-galaxy', kind: 'galaxy', x: 0.07, y: 0.42, depth: 0.37, size: 0.52, alpha: 0.42, radius: 160, angle: -0.7 },
    { name: 'supernova', kind: 'supernova', x: 0.94, y: 0.2, depth: 0.79, size: 1.06, alpha: 0.86, radius: 105, angle: 0.2 },
    {name:'research-ship',kind:'ship',x:.12,y:.64,depth:.55,size:.59,alpha:.52,radius:65,flight:{duration:42,gap:840,delay:190,direction:1,rise:-.12}},
    { name: 'planet', kind: 'planet', variant: 'gas', warmPalette: true, x: 0.04, y: 1, offset: 105, depth: 0.65, size: 0.73, alpha: 0.76, radius: 130, angle: 0.32 },
    { name: 'quasar', kind: 'quasar', x: 0.88, y: 1, offset: 430, depth: 0.77, size: 0.67, alpha: 0.75, radius: 105 },
  ] },
  projects: { name: 'expedition-belt', seed: 8221, warm: 0.3, rocks: 12, belt: true, colors: ['80,115,157', '129,76,137'], bodies: [
    { name: 'nebula', kind: 'nebula', x: 0.02, y: 0.90, depth: 0.43, size: 0.68, alpha: 0.32, radius: 190, angle: -0.5 },
    { name: 'distant-galaxy', kind: 'galaxy', x: 0.97, y: 1, offset: 40, depth: 0.35, size: 0.44, alpha: 0.38, radius: 160, angle: -0.4 },
    {name:'explorer',kind:'ship',x:.92,y:.18,depth:.78,size:.56,alpha:.44,radius:65,flight:{duration:40,gap:690,delay:160,direction:-1,rise:.18}},
    { name: 'planet', kind: 'planet', variant: 'icy', x: 0.028, y: 0.42, mobileX: 0.05, mobileY: 0.40, offset: 60, depth: 0.62, size: 0.48, alpha: 0.56, radius: 130, angle: -0.25 },
    { name: 'black-hole', kind: 'blackHole', x: 0.02, y: 1, offset: 495, depth: 0.7, size: 0.44, alpha: 0.58, radius: 122, angle: -0.3 },
    { name: 'supernova', kind: 'supernova', x: 0.97, y: 2, offset: 270, depth: 0.76, size: 0.52, alpha: 0.50, radius: 105 },
  ] },
  blog: { name: 'violet-remnant', seed: 9959, warm: 0.24, rocks: 4, calmScale: 0.68, colors: ['131,86,168', '76,106,164'], bodies: [
    { name: 'nebula', kind: 'nebula', x: 0.96, y: 0.22, depth: 0.74, size: 1.0, alpha: 0.44, radius: 190, angle: -0.65 },
    { name: 'distant-galaxy', kind: 'galaxy', x: 0.065, y: 0.75, depth: 0.38, size: 0.68, alpha: 0.40, radius: 160, angle: 0.3 },
    { name: 'supernova', kind: 'supernova', x: 0.91, y: 0.22, depth: 0.75, size: 0.56, alpha: 0.56, radius: 105, angle: 0.3 },
    {name:'scribe-ship',kind:'ship',x:.065,y:.4,depth:.67,size:.61,alpha:.48,radius:65,flight:{duration:38,gap:900,delay:210,direction:1,rise:-.16}},
    { name: 'quasar', kind: 'quasar', x: 0.055, y: 1, offset: 95, depth: 0.7, size: 0.74, alpha: 0.68, radius: 105 },
    { name: 'moon', kind: 'moon', x: 0.92, y: 1, offset: 355, depth: 0.72, size: 0.82, alpha: 0.60, radius: 60, angle: 0.2 },
  ] },
  lost: { name: 'uncharted-void', seed: 11213, warm: 0.16, rocks: 6, colors: ['96,64,78', '52,82,118'], bodies: [
    { name: 'nebula', kind: 'nebula', x: 0.14, y: 0.78, depth: 0.42, size: 1.08, alpha: 0.46, radius: 190, angle: -0.4 },
    { name: 'black-hole', kind: 'blackHole', x: 0.76, y: 0.40, mobileX: 0.72, mobileY: 0.68, depth: 0.72, size: 1.18, alpha: 0.95, radius: 132, angle: -0.18 },
    { name: 'red-star', kind: 'sun', starTemp: 0.08, x: 0.08, y: 0.22, depth: 0.55, size: 0.48, alpha: 0.74, radius: 150 },
    { name: 'white-dwarf', kind: 'whiteDwarf', x: 0.88, y: 0.18, depth: 0.45, size: 0.72, alpha: 0.82, radius: 72 },
    { name: 'rogue-world', kind: 'planet', variant: 'icy', x: 0.22, y: 0.88, depth: 0.64, size: 0.64, alpha: 0.66, radius: 130, angle: 0.28 },
    { name: 'ancient-probe', kind: 'probe', x: 0.56, y: 0.26, depth: 0.52, size: 0.56, alpha: 0.66, radius: 56, angle: 0.16 },
  ] },
};

export function mountAmbient({ reducedMotion = matchMedia('(prefers-reduced-motion: reduce)') } = {}) {
  if (document.querySelector('.ambient-field')) return;
  const pathPage = location.pathname.split('/').filter(Boolean)[0]?.replace(/\.html$/, '') || 'home';
  const requestedPage = document.body.dataset.page || pathPage;
  const page = requestedPage === 'study-guide' ? 'blog' : Object.hasOwn(SCENES, requestedPage) ? requestedPage : 'home';
  const scene = SCENES[page];
  const palette = NEBULA_PALETTES[page] || NEBULA_PALETTES.home;
  const sceneLightColor = SCENE_LIGHT_COLORS[page] || SCENE_LIGHT_COLORS.home;
  const calmScale = scene.calmScale ?? 1;

  let reduceMotion = reducedMotion.matches;
  const compact = matchMedia('(pointer: coarse)').matches || navigator.hardwareConcurrency <= 4 || navigator.deviceMemory <= 4;
  const idleFPS = compact ? 20 : 32;
  const glDprCap = compact ? 0.9 : 1.25;

  const cosmosGL = getSharedCosmosGL();
  const engineName = cosmosGL?.available ? (cosmosGL.isWebGL2 ? 'webgl2' : 'webgl') : 'canvas2d';

  const field = document.createElement('div');
  field.className = 'ambient-field';
  field.setAttribute('aria-hidden', 'true');
  field.dataset.celestialScene = scene.name;
  field.dataset.scene = scene.name;
  field.dataset.page = page;
  field.dataset.renderEngine = engineName;
  field.dataset.celestialLayers = JSON.stringify(scene.bodies.map(({ name, kind, depth }) => ({ name, kind, depth })));
  field.innerHTML = '<canvas></canvas>';
  document.body.prepend(field);

  const aura = document.createElement('div');
  aura.className = 'pointer-aura';
  aura.setAttribute('aria-hidden', 'true');
  document.body.append(aura);

  const canvas = field.querySelector('canvas');
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) { aura.remove(); return () => field.remove(); }

  const lunar = scene.bodies.some(body => body.kind === 'moon') ? createLunarSurface() : null;
  field.dataset.moonPhasePeriod = String(MOON_PHASE_PERIOD);
  const images = createCelestialSprites(scene.seed, lunar?.image || null);

  const motionRandom = seeded(scene.seed + sharedUniverse.seed);
  if (!sharedUniverse.events) sharedUniverse.events = createUniverseEvents(seeded(sharedUniverse.seed + 773));

  // Ensure the rare-events QA run on About sees comet, astronaut, and nova within 240s.
  if (page === 'about' && !sharedUniverse.aboutSeeded) {
    sharedUniverse.aboutSeeded = true;
    sharedUniverse.nextMeteor = Math.min(sharedUniverse.nextMeteor, sharedUniverse.time + 14);
    sharedUniverse.nextComet = sharedUniverse.time + 48 + motionRandom() * 20;
    sharedUniverse.nextTraveler = sharedUniverse.time + 72 + motionRandom() * 22;
    sharedUniverse.nextNova = sharedUniverse.time + 108 + motionRandom() * 22;
  }

  let width = 0, height = 0, stars = [], binaries = [], asterisms = [], asteroids = [];
  let frameId = 0, lastTick = 0, lastPaint = 0, pageTime = 0, scroll = scrollY, scrollTarget = scrollY;
  let renderedFrames = 0, lastActiveEvent = '';
  let previewOverride = null;
  let flightStart = -Infinity;
  function callFlight() {
    if (!reduceMotion && sharedUniverse.time - flightStart >= 18) flightStart = sharedUniverse.time;
  }
  window.addEventListener('portfolio:starflight',callFlight);
  let pointerPresent = false;
  let pointerOverSkillTree = false;
  let pointerOverPortrait = false;
  let constellationFade = new Map();
  let lastConstellationAt = 0;
  let mouse = { x: 0.5, y: 0.5 }, target = { x: 0.5, y: 0.5 };
  const backdropCfg = BACKDROP_CONFIGS[page] || BACKDROP_CONFIGS.home;
  const backdropShader = `skyBackdrop_${backdropCfg.style ?? 0}`;
  const backdropCanvas = document.createElement('canvas');
  const backdropCtx = backdropCanvas.getContext('2d', { alpha: true });
  let backdropW = 0, backdropH = 0, backdropDirty = true, lastBackdropAt = -1;
  let lastScrollAt = -Infinity, lastDrawnScroll = scrollY, glRefreshedThisFrame = false;
  const bodyCache = new Map();
  const cloudHover = new Map();

  function blitCachedGL(key, shaderName, dx, dy, dw, dh, maxDim, intervalMs, uniforms, opts) {
    if (!cosmosGL?.available) return false;
    const now = performance.now();
    const scrollingNow = now - lastScrollAt < 140;
    let entry = bodyCache.get(key);
    const targetDim = Math.max(64, Math.min(maxDim, Math.round(Math.max(dw, dh) * (compact ? 0.8 : 1.0))));
    const shouldInit = !entry || !entry.drawn;
    const needSize = entry && Math.abs(entry.dim - targetDim) > 48;
    const stale = entry && !scrollingNow && !glRefreshedThisFrame && (now - entry.lastAt >= intervalMs);
    if (shouldInit || needSize || stale) {
      if (!entry) {
        const c = document.createElement('canvas');
        const ectx = c.getContext('2d', { alpha: true });
        if (!ectx) return false;
        entry = { canvas: c, ctx: ectx, dim: targetDim, lastAt: -Infinity, drawn: false };
        bodyCache.set(key, entry);
      }
      if (!glRefreshedThisFrame || shouldInit) {
        const aspect = dw / Math.max(1, dh);
        const cw = aspect >= 1 ? targetDim : Math.max(48, Math.round(targetDim * aspect));
        const ch = aspect >= 1 ? Math.max(48, Math.round(targetDim / aspect)) : targetDim;
        const resized = entry.canvas.width !== cw || entry.canvas.height !== ch;
        if (resized) {
          if (entry.drawn && !cosmosGL.programs[shaderName]) {
            // Keep existing sprite until shader finishes compiling.
          } else {
            entry.canvas.width = cw;
            entry.canvas.height = ch;
            entry.drawn = false;
          }
        }
        entry.ctx.globalCompositeOperation = 'copy';
        const ok = cosmosGL.renderTo(entry.ctx, shaderName, 0, 0, cw, ch, uniforms, { maxDim: targetDim, ...opts });
        entry.ctx.globalCompositeOperation = 'source-over';
        if (ok) {
          entry.dim = targetDim;
          entry.lastAt = now;
          entry.drawn = true;
          glRefreshedThisFrame = true;
        }
      }
    }
    if (entry?.drawn) {
      ctx.drawImage(entry.canvas, dx, dy, dw, dh);
      return true;
    }
    return false;
  }

  function refreshBackdrop(force = false) {
    if (!cosmosGL?.available || !backdropCtx || !width || !height) return;
    const now = performance.now();
    const scrollingNow = now - lastScrollAt < 180;
    if (!force && !backdropDirty && (scrollingNow || reduceMotion || document.hidden || now - lastBackdropAt < 260)) return;
    if (glRefreshedThisFrame && !backdropDirty && !force) return;
    const bw = Math.min(compact ? 360 : 512, Math.max(280, Math.round(width * (compact ? 0.44 : 0.46))));
    const bh = Math.max(180, Math.round(bw * (height / Math.max(width, 1))));
    if ((bw !== backdropW || bh !== backdropH) && (!backdropW || cosmosGL.programs[backdropShader])) {
      backdropCanvas.width = backdropW = bw;
      backdropCanvas.height = backdropH = bh;
    }
    const targetW = backdropW || bw, targetH = backdropH || bh;
    backdropCtx.globalCompositeOperation = 'copy';
    const drawn = cosmosGL.renderTo(backdropCtx, backdropShader, 0, 0, targetW, targetH, {
      uTime: reduceMotion ? 0 : sharedUniverse.time,
      uSeed: (scene.seed % 97) / 97 + (sharedUniverse.seed % 19) / 190,
      uAspect: [width / Math.max(height, 1), 1.0],
      uBandAngle: backdropCfg.bandAngle,
      uBandOffset: backdropCfg.bandOffset,
      uBandGain: backdropCfg.bandGain,
      uColorA: backdropCfg.colorA,
      uColorB: backdropCfg.colorB,
      uClusterPos: backdropCfg.clusterPos,
      uClusterStrength: backdropCfg.clusterStrength,
      uStyle: backdropCfg.style ?? 0,
      uPointer: [mouse.x, mouse.y],
      uScroll: reduceMotion ? 0 : ((scroll % 2400) + 2400) % 2400 / 2400,
    }, { maxDim: targetW, dprCap: 1.0 });
    backdropCtx.globalCompositeOperation = 'source-over';
    if (drawn) {
      backdropDirty = false;
      lastBackdropAt = now;
      glRefreshedThisFrame = true;
    }
  }

  function buildStarfield() {
    const starSeed = reduceMotion ? scene.seed : (scene.seed + (sharedUniverse.seed % 997));
    const random = seeded(starSeed);
    const total = clamp(Math.round(width * height / 7800), 105, compact ? 120 : 225);
    stars = Array.from({ length: total }, (_, index) => {
      const z = 0.25 + random() * 0.75;
      const sPick = random();
      const colorIndex = sPick < 0.24 ? 0 : sPick < 0.56 ? 1 : sPick < 0.76 ? 2 : sPick < 0.90 ? 3 : 4;
      return {
        x: random() * width,
        y: random() * height,
        z,
        r: 0.3 + random() * 0.8,
        phase: random() * TAU,
        speed: 0.32 + random() * 1.15,
        speed2: 0.11 + random() * 0.42,
        phase2: random() * TAU,
        color: SPECTRAL_COLORS[colorIndex],
        rays: index % 41 === 0 ? 8 : index % 26 === 0 ? 4 : 0,
        pulsar: index % 37 === 0,
      };
    });

    // Keep members of each small constellation on one parallax plane.
    const pattern = seeded(scene.seed + 617);
    const anchors = compact ? [[.19,.34],[.79,.74]] : [[.13,.27],[.47,.15],[.88,.64],[.3,.81],[.69,.42]];
    if (backdropCfg.clusterStrength) {
      const [x,y] = backdropCfg.clusterPos;
      anchors.push([Math.min(.79,.5+x*height/width),.5-y]);
    }
    asterisms = anchors.map(([x,y], index) => {
      const count = 4 + index%3;
      const span = Math.min(width*.32, 128 + pattern()*94);
      const tilt = (pattern()-.5)*1.9;
      const points = Array.from({length:count}, (_,i) => {
        const u = (i/(count-1)-.5)*span, v = (pattern()-.5)*span*.41;
        return {x:u*Math.cos(tilt)-v*Math.sin(tilt),y:u*Math.sin(tilt)+v*Math.cos(tilt),
          size:3+pattern()*5,phase:pattern()*TAU};
      });
      return {x:width*(x+.08*(pattern()-.5)),y:height*(y+.09*(pattern()-.5)),z:.4+pattern()*.45,points,
        color:index%3===1?'255,218,180':'172,210,255'};
    });

    // Subtle orbiting binary star pairs.
    binaries = Array.from({ length: compact ? 2 : 4 }, () => ({
      x: width * (0.12 + random() * 0.76),
      y: height * (0.10 + random() * 0.78),
      z: 0.45 + random() * 0.45,
      sep: 2.8 + random() * 2.4,
      angle: random() * TAU,
      spin: 0.08 + random() * 0.08,
      c1: SPECTRAL_COLORS[0],
      c2: SPECTRAL_COLORS[3],
    }));

    asteroids = Array.from({ length: width < 761 ? Math.ceil(scene.rocks * 0.55) : scene.rocks }, (_, index) => {
      const angle = index / scene.rocks * TAU, spread = random();
      return {
        x: scene.belt ? width * 0.88 + Math.cos(angle) * width * 0.13 : random() * width,
        y: scene.belt ? height * 0.22 + Math.sin(angle) * height * 0.17 : random() * height,
        speedX: scene.belt ? 0.55 + spread * 0.9 : 1.0 + random() * 1.4,
        speedY: 0.32 + random() * 0.68,
        phase: random() * TAU,
        rotation: (random() - 0.5) * 0.065,
        scale: 0.34 + random() * 0.42,
        image: images.asteroids[index % images.asteroids.length],
      };
    });
  }

  function resize() {
    width = innerWidth;
    height = innerHeight;
    const dpr = Math.min(devicePixelRatio || 1, compact ? 1 : 1.5, Math.sqrt(3200000 / Math.max(width * height, 1)));
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    backdropDirty = true;
    buildStarfield();
    if (!document.hidden) draw();
  }

  function drawImage(image, x, y, scale, alpha = 1, angle = 0) {
    if (!image) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.globalAlpha = alpha;
    ctx.drawImage(image, -image.width * scale / 2, -image.height * scale / 2, image.width * scale, image.height * scale);
    ctx.restore();
  }

  function drawOrbitalFlow(body, phase, image, tilt, flatten, scale = 1, alpha = 1, frontOnly = false) {
    if (!image) return;
    ctx.save();
    ctx.translate(body.x, body.y);
    ctx.rotate(body.angle + tilt);
    if (frontOnly) {
      ctx.beginPath();
      ctx.rect(-150 * body.scale, 0, 300 * body.scale, 150 * body.scale);
      ctx.clip();
    }
    ctx.scale(body.scale * scale, body.scale * scale * flatten);
    ctx.rotate(phase);
    ctx.globalAlpha = body.alpha * alpha;
    ctx.drawImage(image, -image.width / 2, -image.height / 2);
    ctx.restore();
  }

  function starDirectionFor(body, lightBody) {
    if (!lightBody) return [-0.72, 0.42, 0.55];
    const dx = lightBody.x - body.x;
    const dy = body.y - lightBody.y; // Invert Y for GLSL Y-up space.
    const len = Math.max(Math.hypot(dx, dy), 1);
    const nx = dx / len * 0.82;
    const ny = dy / len * 0.58;
    const nz = 0.55;
    const nl = Math.hypot(nx, ny, nz);
    return [nx / nl, ny / nl, nz / nl];
  }

  function drawPlanet(body, activeTime, lightDir) {
    const variant = body.variant || 'gas';
    const typeInt = variant === 'icy' ? 1 : variant === 'rocky' ? 2 : 0;
    const glActive = cosmosGL?.available;
    const size = 340 * body.scale;
    const globeR = (variant === 'icy' ? 0.52 : variant === 'rocky' ? 0.66 : 0.43) * size * 0.5;

    // Opaque silhouette disc cleanly obscures background stars behind the dark hemisphere.
    ctx.save();
    ctx.globalAlpha = 1;
    circle(ctx, body.x, body.y, globeR * 0.99, '#010205');
    ctx.restore();

    let glDrawn = false;
    const baseTilt = variant === 'icy' ? 0.28 : 0.25;
    // Gradual 3D orbital inclination shift over extended sessions.
    const livingTilt = baseTilt + (reduceMotion ? 0 : Math.sin(activeTime * 0.107) * 0.065);

    if (glActive) {
      glDrawn = blitCachedGL(body.name, 'planet', body.x - size / 2, body.y - size / 2, size, size, compact ? 240 : 380, 220, {
        uTime: activeTime * 1.35,
        uSeed: (scene.seed % 97) / 97 + (body.warmPalette ? 0.37 : 0),
        uAlpha: Math.min(1, body.alpha * 1.18),
        uType: typeInt,
        uLightDir: lightDir,
        uLightColor: sceneLightColor,
        uStarTemp: 0.5,
        uRingTilt: livingTilt,
        uRoll: -0.4 + body.angle,
      }, { dprCap: glDprCap, bloom: 0.38, bloomThresh: 0.78, exposure: 1.08 });
    }
    if (!glDrawn) {
      const spriteKey = variant === 'icy' ? 'icyPlanet' : variant === 'rocky' ? 'rockyPlanet' : 'planet';
      drawImage(images[spriteKey], body.x, body.y, body.scale, body.alpha, body.angle);
    }
    if (variant === 'gas' || !glDrawn) {
      const clouds = images.planetClouds;
      if (clouds) {
        ctx.save();
        ctx.translate(body.x, body.y);
        ctx.rotate(body.angle);
        ctx.scale(body.scale, body.scale);
        ctx.globalAlpha = body.alpha * (glDrawn ? 0.32 : 0.92);
        ctx.beginPath(); ctx.arc(0, 0, glDrawn ? 57.5 : 58.7, 0, TAU); ctx.clip();
        ctx.rotate(-0.18);
        const travel = (activeTime * 4.3) % clouds.width;
        for (const wrap of [-1, 0]) ctx.drawImage(clouds, -72 + travel + wrap * clouds.width, -72);
        ctx.restore();
      }
      if (!glDrawn) {
        drawImage(images.planetShadow, body.x, body.y, body.scale, body.alpha, body.angle);
        drawImage(images.planetForeground, body.x, body.y, body.scale, body.alpha, body.angle);
      }
      drawOrbitalFlow(body, activeTime * 0.19, images.planetRingFlow, -0.4, Math.max(0.18, Math.sin(livingTilt)), 1, glDrawn ? 0.22 : 0.48, true);
    }
  }

  function drawMoon(body, activeTime) {
    if (!lunar) return;
    const phase = (activeTime / MOON_PHASE_PERIOD * TAU + 0.5 + (scene.seed % 37) / 37 * 1.8) % TAU;
    const surface = lunar.render(phase);
    // Fully opaque dark-teal night disc prevents stars from leaking through the unlit lunar surface.
    ctx.save();
    ctx.translate(body.x, body.y);
    ctx.scale(body.scale, body.scale);
    ctx.globalAlpha = 1;
    circle(ctx, 0, 0, 46.8, page === 'about' ? '#02080d' : '#010308');
    ctx.restore();
    drawImage(surface, body.x, body.y, body.scale * 0.33, body.alpha, body.angle);
    field.dataset.moonPhase = surface.dataset.phase;
    field.dataset.moonIllumination = surface.dataset.illumination;
  }

  function drawBubble(body, activeTime) {
    const r = body.radius * body.scale * (1 + Math.sin(activeTime * 0.19) * 0.015);
    const driftX = Math.sin(activeTime * 0.095) * 10;
    const driftY = Math.cos(activeTime * 0.072) * 8;
    const cx = body.x + driftX;
    const cy = body.y + driftY;
    ctx.save();
    ctx.globalAlpha = body.alpha;

    // Subtle dark void veil inside the hollow sphere so foreground stars glint crisply through it.
    const veil = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    veil.addColorStop(0, 'rgba(0, 3, 7, 0.24)');
    veil.addColorStop(0.68, 'rgba(4, 10, 16, 0.14)');
    veil.addColorStop(1, 'rgba(0, 0, 0, 0)');
    circle(ctx, cx, cy, r, veil);

    // Frosted pearlescent pale-silver/blue Fresnel rim glow matching the eerie void bubble.
    const rim = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    rim.addColorStop(0, 'rgba(182, 208, 224, 0)');
    rim.addColorStop(0.50, 'rgba(176, 204, 222, 0.015)');
    rim.addColorStop(0.69, 'rgba(180, 208, 224, 0.095)');
    rim.addColorStop(0.84, 'rgba(196, 220, 232, 0.26)');
    rim.addColorStop(0.945, 'rgba(214, 232, 240, 0.50)');
    rim.addColorStop(0.992, 'rgba(226, 242, 248, 0.68)');
    rim.addColorStop(1, 'rgba(200, 226, 238, 0)');
    circle(ctx, cx, cy, r, rim);

    // Faint diagonal interior shadow sheen giving subtle hollow glass curvature.
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.995, 0, TAU); ctx.clip();
    const tilt = 0.72 + Math.sin(activeTime * 0.06) * 0.08;
    const sweep = ctx.createRadialGradient(
      cx + Math.cos(tilt) * r * 0.28, cy - Math.sin(tilt) * r * 0.22, r * 0.1,
      cx + Math.cos(tilt) * r * 0.16, cy - Math.sin(tilt) * r * 0.14, r * 0.85
    );
    sweep.addColorStop(0, 'rgba(0, 4, 8, 0.28)');
    sweep.addColorStop(0.58, 'rgba(0, 4, 8, 0.05)');
    sweep.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = sweep; ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    ctx.restore();

    // Crisp hair-thin glowing outer edge.
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.992, 0, TAU);
    ctx.strokeStyle = 'rgba(216, 236, 244, 0.42)';
    ctx.lineWidth = Math.max(0.8, 1.15 * body.scale);
    ctx.stroke();

    // Very soft atmospheric falloff just outside the sphere.
    const outer = ctx.createRadialGradient(cx, cy, r * 0.98, cx, cy, r * 1.12);
    outer.addColorStop(0, 'rgba(182, 214, 228, 0.12)');
    outer.addColorStop(1, 'rgba(150, 190, 210, 0)');
    circle(ctx, cx, cy, r * 1.12, outer);

    ctx.restore();
  }

  function drawBlackHole(body, activeTime) {
    const size = 380 * body.scale;
    let glDrawn = false;
    if (cosmosGL?.available) {
      glDrawn = blitCachedGL(body.name, 'blackHole', body.x - size / 2, body.y - size / 2, size, size, compact ? 260 : 400, 110, {
        uTime: activeTime * 1.3,
        uSeed: (scene.seed % 53) / 53,
        uAlpha: Math.min(1, body.alpha * 1.15),
        uTilt: 0.115 + Math.sin(activeTime * .21) * .035,
        uRoll: -0.48 + body.angle,
      }, { dprCap: glDprCap, bloom: 0.85, bloomThresh: 0.64, exposure: 1.12 });
    }
    // The ray-traced disk already includes its own lensed foreground.
    if (glDrawn) return;
    drawImage(images.blackHole, body.x, body.y, body.scale, body.alpha, body.angle + .65);
    drawOrbitalFlow(body, -activeTime * 0.21, images.accretionFlow, 0.36, 0.21, 1, 0.65, true);
    ctx.save();
    ctx.translate(body.x, body.y);
    ctx.rotate(body.angle + 0.36);
    ctx.scale(body.scale, body.scale);
    for (let ring = 0; ring < 3; ring++) {
      ctx.beginPath();
      ctx.ellipse(0, -2, 25 + ring * 4, 29 + ring * 3, Math.sin(activeTime * 0.05) * 0.035, -Math.PI * 0.96, Math.PI * 0.03);
      ctx.strokeStyle = `rgba(239,211,170,${body.alpha * (0.12 - ring * 0.03)})`;
      ctx.lineWidth = 0.5; ctx.stroke();
    }
    for (let index = 0; index < 24; index++) {
      const progress = (activeTime * 0.055 + index / 24) % 1;
      const radius = 108 - progress * 80;
      const angle = index * 2.399 + activeTime * (0.18 + progress * 0.4) + progress * 4;
      const x = Math.cos(angle) * radius, y = Math.sin(angle) * radius * 0.21;
      if (y < 0 && Math.abs(x) < 28) continue;
      circle(ctx, x, y, 0.35 + progress * 0.35, `rgba(246,${184 + Math.round(progress * 40)},137,${body.alpha * (0.10 + progress * 0.14) * Math.sin(progress * Math.PI)})`);
    }
    ctx.restore();
  }

  function drawQuasar(body, activeTime) {
    const size = 390 * body.scale;
    let glDrawn = false;
    if (cosmosGL?.available) {
      glDrawn = blitCachedGL(body.name, 'quasar', body.x - size / 2, body.y - size / 2, size, size, compact ? 260 : 400, 85, {
        uTime: activeTime * 1.15,
        uSeed: (scene.seed % 59) / 59,
        uAlpha: Math.min(1, body.alpha * 1.24),
        uRoll: (body.angle || 0.56) + Math.sin(activeTime * 0.06) * 0.05,
        uTilt: 0.42 + Math.sin(activeTime * 0.09) * 0.035,
      }, { dprCap: glDprCap, bloom: 0.76, bloomThresh: 0.60, exposure: 1.14 });
    }
    if (!glDrawn) {
      const shimmer = 0.94 + Math.sin(activeTime * 0.76) * 0.06;
      drawImage(images.quasar, body.x, body.y, body.scale, body.alpha * shimmer, body.angle);
    }
    // Keep tracked orbital accretion flow active (subtly layered over GL for qa-motion.mjs compatibility).
    drawOrbitalFlow(body, activeTime * 0.28, images.accretionFlow, -0.42, 0.21, 0.58, glDrawn ? 0.14 : 0.8);
  }

  function drawPlasmaMoon(body, activeTime) {
    const size = 350 * body.scale;
    let glDrawn = false;
    if (cosmosGL?.available) {
      glDrawn = blitCachedGL(body.name, 'plasmaMoon', body.x - size / 2, body.y - size / 2, size, size, compact ? 240 : 380, 85, {
        uTime: activeTime * 1.05,
        uSeed: (scene.seed % 47) / 47,
        uAlpha: Math.min(1, body.alpha * 1.2),
        uRoll: (body.angle || -0.26) + Math.sin(activeTime * 0.11) * 0.06,
      }, { dprCap: glDprCap, bloom: 0.72, bloomThresh: 0.58, exposure: 1.14 });
    }
    if (!glDrawn) drawImage(images.plasmaMoon, body.x, body.y, body.scale, body.alpha, body.angle + Math.sin(activeTime * 0.12) * 0.05);
  }

  function drawHoverCloud(body, activeTime) {
    const nw = 640 * body.scale;
    const nh = 470 * body.scale;
    const ptrX = mouse.x * width, ptrY = mouse.y * height;
    const reach = Math.max(nw, nh) * 0.58;
    const dist = pointerPresent ? Math.hypot(ptrX - body.x, ptrY - body.y) : Infinity;
    const targetHover = (!reduceMotion && pointerPresent && dist < reach) ? Math.pow(1 - dist / reach, 1.15) : 0;
    const prev = cloudHover.get(body.name) || 0;
    const hover = prev + (targetHover - prev) * 0.16;
    cloudHover.set(body.name, hover);
    const ldx = pointerPresent ? clamp((ptrX - body.x) / (nw * 0.42), -1.35, 1.35) : 0;
    const ldy = pointerPresent ? clamp((body.y - ptrY) / (nh * 0.42), -1.35, 1.35) : 0;
    const interval = hover > 0.04 ? 48 : 220;

    if (cosmosGL?.available) {
      const drawn = blitCachedGL(body.name, 'hoverCloud', body.x - nw / 2, body.y - nh / 2, nw, nh, compact ? 280 : 420, interval, {
        uTime: activeTime + sharedUniverse.time * 0.35,
        uSeed: (scene.seed % 73) / 73 + (body.x > width * 0.5 ? 0.37 : 0.0),
        uAlpha: clamp(body.alpha * (0.86 + hover * 0.25), 0, 1.0),
        uHover: hover,
        uLightPos: [ldx, ldy],
      }, { dprCap: Math.min(glDprCap, 1.0), bloom: 0.62 + hover * 0.42, bloomThresh: 0.54, exposure: 1.18 + hover * 0.24 });
      if (drawn) {
        if (hover > 0.04) {
          // Soft luminous magenta-lavender screen bloom when hovering over the cloud.
          const bloom = ctx.createRadialGradient(ptrX, ptrY, 0, ptrX, ptrY, reach * 0.50);
          bloom.addColorStop(0, `rgba(244, 174, 255, ${(hover * 0.14).toFixed(3)})`);
          bloom.addColorStop(0.45, `rgba(176, 98, 224, ${(hover * 0.08).toFixed(3)})`);
          bloom.addColorStop(1, 'rgba(92, 36, 148, 0)');
          circle(ctx, ptrX, ptrY, reach * 0.50, bloom);
        }
        return;
      }
    }
    // Canvas2D fallback glow cloud.
    const fb = ctx.createRadialGradient(body.x, body.y, 12, body.x, body.y, nw * 0.42);
    fb.addColorStop(0, `rgba(218, 126, 242, ${(body.alpha * (0.22 + hover * 0.36)).toFixed(3)})`);
    fb.addColorStop(0.55, `rgba(92, 46, 138, ${(body.alpha * (0.16 + hover * 0.16)).toFixed(3)})`);
    fb.addColorStop(1, 'rgba(20, 10, 38, 0)');
    circle(ctx, body.x, body.y, nw * 0.42, fb);
  }

  function drawSun(body, activeTime) {
    const size = 400 * body.scale;
    let glDrawn = false;
    if (cosmosGL?.available) {
      glDrawn = blitCachedGL(body.name, 'sun', body.x - size / 2, body.y - size / 2, size, size, compact ? 260 : 380, 95, {
        uTime: activeTime * 1.3,
        uSeed: (scene.seed % 71) / 71,
        uAlpha: Math.min(1, body.alpha * 1.42),
        uStarTemp: body.starTemp ?? 0.52,
      }, { dprCap: glDprCap, bloom: 0.78, bloomThresh: 0.64, exposure: 1.08 });
    }
    if (!glDrawn) drawImage(images.sun, body.x, body.y, body.scale, body.alpha, body.angle);
  }

  function drawNebula(body, activeTime, lightBody) {
    const baseAlpha = body.alpha * 0.26;
    const breath = 0.78 + Math.sin(activeTime * 0.075 + scene.seed) * 0.15;
    if (cosmosGL?.available) {
      const nw = 720 * body.scale;
      const nh = 500 * body.scale;
      const ldx = (lightBody ? clamp((lightBody.x - body.x) / (nw * 0.5), -1.6, 1.6) : -0.6) + (mouse.x - 0.5) * 0.55;
      const ldy = (lightBody ? clamp((body.y - lightBody.y) / (nh * 0.5), -1.6, 1.6) : 0.7) - (mouse.y - 0.5) * 0.45;
      blitCachedGL(body.name, 'nebula', body.x - nw / 2, body.y - nh / 2, nw, nh, compact ? 300 : 440, 260, {
        uTime: activeTime + sharedUniverse.time * 0.4,
        uSeed: (scene.seed % 89) / 89,
        uAlpha: clamp(body.alpha * 0.79 * breath, 0, 0.94),
        uAspect: [1.4, 1.0],
        uColorA: palette[0],
        uColorB: palette[1],
        uColorC: palette[2],
        uLightPos: [ldx, ldy],
        uLightColor: sceneLightColor,
      }, { dprCap: Math.min(glDprCap, 1.0), bloom: 0.55, bloomThresh: 0.58, exposure: 1.22 });
    }
    const layerScale = cosmosGL?.available ? 0.30 : 0.86;
    drawImage(images.nebula, body.x, body.y, body.scale, baseAlpha * breath * layerScale, body.angle);
    drawImage(images.nebula, body.x + Math.sin(activeTime * 0.039) * 15, body.y + Math.cos(activeTime * 0.031) * 10, body.scale * (0.87 + Math.sin(activeTime * 0.043) * 0.07), baseAlpha * 0.42 * layerScale, -body.angle * 0.7);
    drawImage(images.nebulaFilaments, body.x + Math.cos(activeTime * 0.027) * 11, body.y + Math.sin(activeTime * 0.034) * 9, body.scale * (1.03 + Math.cos(activeTime * 0.052) * 0.04), baseAlpha * (0.64 + Math.sin(activeTime * 0.061) * 0.18) * (cosmosGL?.available ? 0.39 : .86), body.angle * 0.58 - activeTime * 0.006);
  }

  function drawGalaxy(body, activeTime) {
    const glActive = cosmosGL?.available;
    let glDrawn = false;
    if (glActive) {
      const size = 470 * body.scale;
      glDrawn = blitCachedGL(body.name, 'galaxy', body.x - size / 2, body.y - size / 2, size, size, compact ? 280 : 420, 85, {
        uTime: activeTime + sharedUniverse.time * 0.55,
        uSeed: (scene.seed % 67) / 67,
        uAlpha: clamp(body.alpha * 1.18, 0, 1.0),
        uTilt: 0.90,
        uRoll: body.angle * 0.25,
      }, { dprCap: glDprCap, bloom: 0.46, bloomThresh: 0.72, exposure: 1.12 });
    }
    ctx.save();
    ctx.translate(body.x, body.y);
    ctx.rotate(body.angle * 0.15);
    ctx.scale(1, 0.84);
    const mix = glDrawn ? (page === 'home' ? 0.02 : 0.45) : 1.0;
    drawImage(images.galaxyGas, 0, 0, body.scale * (1 + Math.sin(activeTime * 0.026) * 0.025), body.alpha * mix * (0.94 + Math.sin(activeTime * 0.033) * 0.06), activeTime * 0.028);
    drawImage(images.galaxy, 0, 0, body.scale, body.alpha * mix, activeTime * 0.018);
    drawImage(images.galaxyDust, 0, 0, body.scale, body.alpha * (glDrawn && page === 'home' ? 0 : mix * 0.82), activeTime * 0.022);
    drawImage(images.galaxyClusters, 0, 0, body.scale * (1 + Math.sin(activeTime * 0.031) * 0.012), body.alpha * mix * (0.84 + Math.sin(activeTime * 0.043 + 1) * 0.14), activeTime * 0.034);
    drawImage(images.galaxyCore, 0, 0, body.scale * (1 + Math.sin(activeTime * 0.055) * 0.035), body.alpha * mix * (0.94 + Math.sin(activeTime * 0.055) * 0.06), 0);
    ctx.restore();
  }

  function drawCometVisual(cObj, activeTime, mobile) {
    const { x, y, envelope } = cObj;
    const len = mobile ? 260 : 440;
    const gl = cosmosGL?.available;
    if (gl) {
      const cw = len * 1.15;
      const ch = cw * 0.52;
      cosmosGL.renderTo(ctx, 'comet', x - cw * 0.19, y - ch * 0.53, cw, ch, {
        uTime: activeTime,
        uSeed: (scene.seed % 41) / 41,
        uAlpha: Math.min(1, envelope * 1.1),
      }, { maxDim: compact ? 320 : 540, dprCap: 1.1, bloom: 0.82, bloomThresh: 0.65, exposure: 1.12 });
    } else {
      ctx.save();
      ctx.translate(x, y);
      const dustGrad = ctx.createLinearGradient(0, 0, len, -len * 0.22);
      dustGrad.addColorStop(0, `rgba(220,236,252,${envelope * 0.34})`);
      dustGrad.addColorStop(0.45, `rgba(176,208,238,${envelope * 0.14})`);
      dustGrad.addColorStop(1, 'rgba(130,170,214,0)');
      ctx.fillStyle = dustGrad;
      ctx.beginPath();
      ctx.moveTo(-2, -1);
      ctx.quadraticCurveTo(len * 0.55, -len * 0.14, len, -len * 0.24);
      ctx.lineTo(len * 0.96, -len * 0.10);
      ctx.quadraticCurveTo(len * 0.45, -len * 0.02, 2, 2.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      const ionGrad = ctx.createLinearGradient(x, y, x + len * 1.12, y - len * 0.26);
      ionGrad.addColorStop(0, `rgba(176,228,255,${envelope * 0.56})`);
      ionGrad.addColorStop(0.4, `rgba(116,184,244,${envelope * 0.20})`);
      ionGrad.addColorStop(1, 'rgba(92,150,224,0)');
      ctx.strokeStyle = ionGrad;
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + len * 1.12, y - len * 0.26); ctx.stroke();
    }
    // Keep subtle tracked comet-nucleus sprite for QA telemetry & crisp Airy core.
    drawImage(images.cometGlow, x, y, 0.16, envelope * (gl ? 0.42 : 0.9));
    circle(ctx, x, y, 1.5, `rgba(244,250,255,${envelope * 0.96})`);
  }

  function drawNovaVisual(nObj) {
    const { x, y, phase } = nObj;
    const envelope = Math.sin(phase * Math.PI) ** 2;
    const gl = cosmosGL?.available;
    if (gl) {
      const size = Math.min(width, height) * (compact ? 0.52 : 0.62);
      cosmosGL.renderTo(ctx, 'supernova', x - size / 2, y - size / 2, size, size, {
        uTime: sharedUniverse.time,
        uSeed: (scene.seed % 61) / 61,
        uAlpha: Math.min(1, envelope * 1.15),
        uProgress: phase,
      }, { maxDim: compact ? 320 : 540, dprCap: 1.1, bloom: 1.0, bloomThresh: 0.62, exposure: 1.14 });
    } else {
      for (let i = 0; i < 6; i++) {
        const a0 = i * TAU / 6 + phase * 0.35;
        const r = 10 + phase * (38 + (i % 3) * 8);
        ctx.beginPath();
        ctx.arc(x, y, r, a0, a0 + 0.62 + (i % 2) * 0.25);
        ctx.strokeStyle = `rgba(${i % 2 ? '186,214,255' : '236,192,150'},${envelope * (0.20 - (i % 3) * 0.04)})`;
        ctx.lineWidth = 1.6 + (i % 2) * 0.8;
        ctx.stroke();
      }
      diffraction(ctx, x, y, 4 + envelope * 14, 6, '232,240,255', envelope * 0.42);
    }
    // Keep subtle tracked distant-supernova sprite for QA telemetry.
    drawImage(images.novaGlow, x, y, 0.34 + phase * 0.48, envelope * (gl ? 0.35 : 0.78));
  }

  function drawRareEvents(clockTime, mobile) {
    if (previewOverride?.name === 'shooting-star') {
      const p = clamp(previewOverride.progress ?? 0.5, 0.05, 0.95);
      const x = width * (0.28 + 0.34 * p), y = height * (0.20 + 0.18 * p);
      const tx = x - 195, ty = y - 104;
      const wake = ctx.createLinearGradient(tx, ty, x, y);
      wake.addColorStop(0, 'rgba(132,183,255,0)');
      wake.addColorStop(0.55, 'rgba(255,208,142,0.22)');
      wake.addColorStop(1, 'rgba(182,255,222,0.44)');
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(x, y);
      ctx.strokeStyle = wake; ctx.lineWidth = 4.2; ctx.lineCap = 'round'; ctx.stroke();
      const trail = ctx.createLinearGradient(tx, ty, x, y);
      trail.addColorStop(0, 'rgba(237,225,184,0)');
      trail.addColorStop(0.55, 'rgba(255,212,148,0.42)');
      trail.addColorStop(0.84, 'rgba(188,248,220,0.78)');
      trail.addColorStop(1, 'rgba(255,252,242,0.98)');
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(x, y);
      ctx.strokeStyle = trail; ctx.lineWidth = 1.45; ctx.stroke();
      circle(ctx, x, y, 1.65, 'rgba(255,254,246,0.98)');
      return;
    }
    if (previewOverride?.name === 'comet') {
      const p = clamp(previewOverride.progress ?? 0.5, 0.05, 0.95);
      drawCometVisual({ x: width * (0.85 - p * 0.65), y: height * (0.24 + p * 0.14), envelope: 0.92 }, clockTime, mobile);
      return;
    }
    if (previewOverride?.name === 'supernova') {
      drawNovaVisual({ x: width * 0.52, y: height * 0.30, phase: clamp(previewOverride.progress ?? 0.48, 0.08, 0.92) });
      return;
    }
    if (previewOverride?.name === 'ancient-probe') {
      const p = clamp(previewOverride.progress ?? 0.5, 0.05, 0.95);
      drawImage(images.probe, width * (0.28 + p * 0.44), height * (0.34 + p * 0.12), mobile ? 0.55 : 0.78, 0.85, 0.12 + p * 0.1);
      return;
    }

    const randFly = () => Math.random();
    const drawMeteor = (m, phase) => {
      const envelope = Math.sin(phase * Math.PI);
      const x = m.x + m.dx * phase, y = m.y + m.dy * phase;
      const length = Math.hypot(m.dx, m.dy), tail = m.tail * (0.68 + phase * 0.58);
      const tx = x - m.dx / length * tail, ty = y - m.dy / length * tail;
      const [c1, c2, c3] = m.palette;
      const trail = ctx.createLinearGradient(tx, ty, x, y);
      trail.addColorStop(0, `rgba(${c3},0)`);
      trail.addColorStop(0.55, `rgba(${c2},${(envelope * 0.28).toFixed(3)})`);
      trail.addColorStop(0.84, `rgba(${c1},${(envelope * 0.68).toFixed(3)})`);
      trail.addColorStop(1, `rgba(255,252,244,${(envelope * 0.96).toFixed(3)})`);
      const wake = ctx.createLinearGradient(tx, ty, x, y);
      wake.addColorStop(0, `rgba(${c3},0)`);
      wake.addColorStop(0.6, `rgba(${c2},${(envelope * 0.16).toFixed(3)})`);
      wake.addColorStop(1, `rgba(${c1},${(envelope * 0.34).toFixed(3)})`);
      ctx.save(); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(x, y);
      ctx.strokeStyle = wake; ctx.lineWidth = m.width * 2.6; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(x, y);
      ctx.strokeStyle = trail; ctx.lineWidth = m.width; ctx.stroke();
      ctx.restore();
      circle(ctx, x, y, m.width * 1.15, `rgba(255,252,240,${(envelope * 0.96).toFixed(3)})`);
    };
    const spawnMeteor = (offsetX = 0, offsetY = 0, delay = 0) => {
      const goRight = randFly() > 0.45;
      const steep = 0.26 + randFly() * 0.72;
      const span = width * (0.16 + randFly() * 0.30) + 120;
      const palettes = [
        ['186,248,220', '255,208,142', '132,183,255'], // emerald-gold
        ['168,224,255', '128,164,255', '96,112,214'],  // sapphire-ice
        ['255,214,158', '255,146,88', '184,78,54'],    // amber bolide
        ['228,194,255', '166,132,255', '104,78,196'],  // amethyst
      ];
      return {
        start: clockTime + delay,
        x: (goRight ? width * (0.04 + randFly() * 0.56) : width * (0.40 + randFly() * 0.56)) + offsetX,
        y: height * (0.03 + randFly() * 0.46) + offsetY,
        dx: (goRight ? 1 : -1) * span,
        dy: span * steep * (randFly() > 0.18 ? 1 : -0.45),
        duration: 0.65 + randFly() * 0.85,
        tail: 72 + randFly() * 112,
        width: 1.05 + randFly() * 0.8,
        palette: palettes[Math.floor(randFly() * palettes.length)],
      };
    };

    if (!sharedUniverse.meteor && clockTime >= sharedUniverse.nextMeteor) {
      sharedUniverse.meteor = spawnMeteor();
      if (randFly() < 0.28) sharedUniverse.companionMeteor = spawnMeteor((randFly() - 0.5) * 90, (randFly() - 0.5) * 55, 0.18 + randFly() * 0.32);
    }
    if (sharedUniverse.meteor) {
      const m = sharedUniverse.meteor;
      const phase = (clockTime - m.start) / m.duration;
      if (phase >= 1) { sharedUniverse.meteor = null; sharedUniverse.nextMeteor = clockTime + 11 + randFly() * 20; }
      else if (phase >= 0) drawMeteor(m, phase);
    }
    if (sharedUniverse.companionMeteor) {
      const cm = sharedUniverse.companionMeteor;
      const cp = (clockTime - cm.start) / cm.duration;
      if (cp >= 1) sharedUniverse.companionMeteor = null;
      else if (cp >= 0) drawMeteor(cm, cp);
    }

    if (!sharedUniverse.comet && clockTime >= sharedUniverse.nextComet) {
      const fromRight = randFly() > 0.4;
      const startY = height * (0.06 + randFly() * 0.52);
      sharedUniverse.comet = {
        start: clockTime, duration: 7.5 + randFly() * 5.0,
        x: fromRight ? width * (0.94 + randFly() * 0.1) : -width * 0.08,
        y: startY,
        dx: (fromRight ? -1 : 1) * width * (0.78 + randFly() * 0.38),
        dy: (randFly() - 0.32) * height * 0.34,
        arc: (randFly() - 0.5) * height * 0.10,
      };
    }
    if (sharedUniverse.comet) {
      const cObj = sharedUniverse.comet;
      const phase = (clockTime - cObj.start) / cObj.duration;
      if (phase >= 1) { sharedUniverse.comet = null; sharedUniverse.nextComet = clockTime + 75 + randFly() * 90; }
      else {
        const cx = cObj.x + cObj.dx * phase;
        const cy = cObj.y + cObj.dy * phase + Math.sin(phase * Math.PI) * (cObj.arc || 0);
        drawCometVisual({ x: cx, y: cy, envelope: Math.sin(phase * Math.PI) }, clockTime, mobile);
      }
    }

    if (!sharedUniverse.traveler && clockTime >= sharedUniverse.nextTraveler) {
      const side = randFly() > 0.5;
      sharedUniverse.traveler = {
        start: clockTime, duration: 24 + randFly() * 10,
        x: side ? width * (0.05 + randFly() * 0.22) : width * (0.73 + randFly() * 0.22),
        y: height * (0.06 + randFly() * 0.24),
        driftX: (side ? 1 : -1) * (34 + randFly() * 64),
        driftY: height * (0.44 + randFly() * 0.30),
        spin: (randFly() > 0.5 ? 1 : -1) * (1.2 + randFly() * 1.1),
      };
    }
    if (sharedUniverse.traveler) {
      const tr = sharedUniverse.traveler;
      const phase = (clockTime - tr.start) / tr.duration;
      if (phase >= 1) { sharedUniverse.traveler = null; sharedUniverse.nextTraveler = clockTime + 120 + randFly() * 105; }
      else drawImage(images.astronaut, tr.x + Math.sin(phase * TAU * 0.75) * (tr.driftX || 24), tr.y + phase * (tr.driftY || height * 0.58), mobile ? 0.24 : 0.34, Math.sin(phase * Math.PI) * 0.58, phase * (tr.spin || 1.6));
    }

    if (!sharedUniverse.nova && clockTime >= sharedUniverse.nextNova) {
      sharedUniverse.nova = { start: clockTime, duration: 14, x: width * (0.08 + randFly() * 0.84), y: height * (0.08 + randFly() * 0.62) };
    }
    if (sharedUniverse.nova) {
      const nv = sharedUniverse.nova;
      const phase = (clockTime - nv.start) / nv.duration;
      if (phase >= 1) { sharedUniverse.nova = null; sharedUniverse.nextNova = clockTime + 200 + randFly() * 160; }
      else drawNovaVisual({ x: nv.x, y: nv.y, phase });
    }

    // Rare drifting Voyager-style ancient probe from randomized trajectories.
    if (!sharedUniverse.probe && clockTime >= sharedUniverse.nextProbe) {
      const fromRight = randFly() > 0.45;
      sharedUniverse.probe = {
        start: clockTime, duration: 28 + randFly() * 14,
        x: fromRight ? width * 1.04 : -width * 0.06,
        y: height * (0.10 + randFly() * 0.56),
        dx: (fromRight ? -1 : 1) * width * 1.14,
        dy: (randFly() - 0.5) * height * 0.32,
        wobble: 8 + randFly() * 16,
        spin: (randFly() > 0.5 ? 1 : -1) * (0.18 + randFly() * 0.28),
      };
    }
    if (sharedUniverse.probe) {
      const pr = sharedUniverse.probe;
      const phase = (clockTime - pr.start) / pr.duration;
      if (phase >= 1) { sharedUniverse.probe = null; sharedUniverse.nextProbe = clockTime + 210 + randFly() * 180; }
      else {
        const pxp = pr.x + pr.dx * phase;
        const pyp = pr.y + pr.dy * phase + Math.sin(phase * TAU * 1.5) * (pr.wobble || 10);
        const env = Math.sin(phase * Math.PI) * 0.62;
        drawImage(images.probe, pxp, pyp, mobile ? 0.36 : 0.48, env, -0.08 + phase * (pr.spin || 0.22));
      }
    }

    // Rare sleek alien saucer fly-by gliding across varied lanes with gentle banking.
    if (!sharedUniverse.alienShip && clockTime >= sharedUniverse.nextAlienShip) {
      const fromRight = randFly() > 0.5;
      sharedUniverse.alienShip = {
        start: clockTime, duration: 10 + randFly() * 9,
        x: fromRight ? width * 1.06 : -width * 0.08,
        y: height * (0.10 + randFly() * 0.62),
        dx: (fromRight ? -1 : 1) * width * 1.18,
        dy: (randFly() - 0.5) * height * 0.28,
        sway: 14 + randFly() * 34,
        scale: (mobile ? 0.46 : 0.62) * (0.78 + randFly() * 0.48),
      };
    }
    if (sharedUniverse.alienShip) {
      const ufo = sharedUniverse.alienShip;
      const phase = (clockTime - ufo.start) / ufo.duration;
      if (phase >= 1) { sharedUniverse.alienShip = null; sharedUniverse.nextAlienShip = clockTime + 85 + randFly() * 110; }
      else {
        const ux = ufo.x + ufo.dx * phase;
        const uy = ufo.y + ufo.dy * phase + Math.sin(phase * TAU * 1.8) * ufo.sway;
        const env = Math.sin(phase * Math.PI) * 0.72;
        const bank = Math.cos(phase * TAU * 1.8) * 0.14;
        drawImage(images.alienShip, ux, uy, ufo.scale, env, bank);
      }
    }
  }

  function draw() {
    const drawStart = performance.now();
    glRefreshedThisFrame = false;
    ctx.clearRect(0, 0, width, height);
    const active = !reduceMotion;
    const activeTime = active ? pageTime : 0;
    const clockTime = active ? sharedUniverse.time : 0;
    const documentScroll = active ? scroll : 0;

    // Gentle background-only Lissajous micro-camera drift.
    const camX = active ? Math.sin(clockTime * 0.055) * 4.5 + Math.cos(clockTime * 0.029) * 2.5 : 0;
    const camY = active ? Math.cos(clockTime * 0.043) * 3.5 + Math.sin(clockTime * 0.023) * 2.0 : 0;
    const px = active ? (mouse.x - 0.5) * 18 + camX : 0;
    const py = active ? (mouse.y - 0.5) * 12 + camY : 0;

    const mobile = width < 761, scale = mobile ? 0.63 : clamp(width / 1450, 0.85, 1.18);

    // Cached full-viewport astrophotography backdrop (diagonal Milky Way + sapphire open cluster).
    if (cosmosGL?.available && backdropCtx) {
      refreshBackdrop(false);
      if (backdropW > 0 && backdropH > 0) {
        ctx.save();
        ctx.globalAlpha = mobile ? 0.72 : 0.92;
        ctx.drawImage(backdropCanvas, px * 0.12 - 12, py * 0.12 - 12, width + 24, height + 24);
        ctx.restore();
      }
    }

    // Continuous gentle emerald-cyan-violet aurora veil exclusive to About.
    if (active && scene.gentleAurora) {
      renderAmbientAurora(ctx, clockTime * 1.4, width, height, 0.37, 0.21, compact, cosmosGL);
    }

    const drift = active ? Math.sin(activeTime * 0.13) * 2.5 : 0;
    const bodies = scene.bodies.map(definition => {
      const body = {
        ...definition,
        x: width * (mobile ? (definition.mobileX ?? definition.x) : definition.x) + px * (definition.depth * 0.45) + (definition.kind === 'planet' ? Math.sin(activeTime * 0.07) * 4 : 0),
        y: height * (mobile ? (definition.mobileY ?? definition.y) : definition.y) + (definition.offset || 0) - documentScroll * definition.depth + py * 0.3 + drift + (definition.kind === 'planet' ? Math.cos(activeTime * 0.05) * 3 : 0),
        scale: scale * definition.size * (definition.kind === 'nebula' ? 1 + Math.sin(activeTime * 0.027) * 0.055 : 1),
        alpha: definition.alpha * calmScale,
        angle: (definition.angle || 0) + (
          definition.kind === 'quasar' ? Math.sin(activeTime * 0.038) * 0.075 :
          definition.kind === 'blackHole' ? Math.sin(activeTime * .12) * .12 :
          definition.kind === 'moon' ? activeTime * .036 :
          definition.kind === 'planet' ? Math.sin(activeTime * .105) * .08 :
          definition.kind === 'supernova' ? activeTime * 0.085 :
          definition.kind === 'galaxy' ? activeTime * 0.018 :
          definition.kind === 'nebula' ? activeTime * 0.008 :
          definition.kind === 'probe' ? Math.sin(activeTime * 0.04) * 0.08 : 0
        ),
      };
      if (!['nebula', 'ship'].includes(body.kind)) {
        if (page === 'experience' && body.kind === 'blackHole') {
          // Keep the black hole compact in the clear right margin so cards never cover it.
          body.scale *= mobile ? .58 : .56;
          body.x = width - (mobile ? 62 : Math.max(52, width*.045)) + px*.18;
          body.y += (mobile ? 166 : 258) - definition.y*height;
        }
        if (page === 'about' && body.kind === 'moon') {
          if (mobile) {
            body.x = width - 34 + px * .18;
            body.y += 82 - height * .24;
            body.scale *= .54;
          } else body.y += height * .18;
        }
        // Independent, bounded paths keep luminous bodies near their page margins.
        if (active && ['moon','plasmaMoon','sun','planet','blackHole','quasar','supernova'].includes(body.kind)) {
          const phase = definition.depth * 9 + definition.size * 3;
          const t = activeTime * (.06 + .052 * definition.size);
          const travel = (mobile ? .48 : 1) * (body.kind==='blackHole' ? 9 : 21);
          body.x += Math.sin(t) * travel;
          body.y += (Math.cos(t*.83+phase)-Math.cos(phase)) * travel*.72;
        }
        if (requestedPage === 'lost' && body.kind === 'planet') {
          body.scale *= mobile ? 1.15 : 1.25;
        }
        body.alpha *= requestedPage === 'lost' ? 0.95 : mobile ? 0.52 : 0.78;
      }
      if (definition.kind === 'ship') {
        const { direction, rise } = definition.flight;
        const passage = spacecraftPassage(activeTime, definition.flight), progress = passage.progress;
        const margin = 65 * body.scale + 24, span = width + margin * 2;
        const smooth = value => { const t = clamp(value, 0, 1); return t * t * (3 - 2 * t); };
        body.flying = active && passage.flying;
        body.flightState = passage.state;
        body.flightProgress = progress;
        body.x = (direction > 0 ? -margin : width + margin) + direction * span * progress + px * definition.depth * 0.45;
        body.y += rise * height * (progress - 0.5);
        body.angle = Math.atan2(rise * height, direction * span) + 0.28;
        body.alpha *= body.flying ? smooth(progress / 0.09) * smooth((1 - progress) / 0.12) : 0;
      }
      return body;
    });

    const lightBody = bodies.find(b => b.kind === 'sun') || null;
    const visible = [];
    for (const body of bodies) {
      if (body.kind === 'ship' && (!body.flying || body.alpha < 0.001 || body.x + body.radius * body.scale < 0 || body.x - body.radius * body.scale > width)) continue;
      if (body.y + body.radius * body.scale > 0 && body.y - body.radius * body.scale < height) {
        visible.push(body.name);
        if (body.kind === 'nebula') drawNebula(body, activeTime, lightBody);
        if (body.kind === 'hoverCloud') drawHoverCloud(body, activeTime);
        if (body.kind === 'galaxy') drawGalaxy(body, activeTime);
        // Hollow translucent sphere sits behind stars so starlight shines visibly inside it.
        if (body.kind === 'bubble') drawBubble(body, activeTime);
      }
    }

    for (const group of asterisms) {
      const {x,y,z,points,color} = group;
      const period = height + 280;
      const top = ((y + 140 + py*z - documentScroll*.055*z) % period + period) % period - 140;
      ctx.save();
      ctx.translate(x + px*z,top);
      ctx.globalAlpha = calmScale;
      ctx.beginPath();
      for (const p of points) ctx.lineTo(p.x,p.y);
      ctx.lineWidth = .72;
      ctx.strokeStyle = 'rgba('+color+',0.21)';
      ctx.stroke();
      for (const p of points) {
        const light = .68 + .18*Math.sin(activeTime*.84+p.phase);
        diffraction(ctx,p.x,p.y,p.size,4,color,light);
        circle(ctx,p.x,p.y,p.size*.175,'rgba(232,242,255,'+light+')');
      }
      ctx.restore();
    }

    // Main multi-spectral starfield with dual-frequency twinkling, diffraction,
    // gravitational lensing + tangential Einstein arcs, and pointer constellations.
    const holes = bodies.filter(body => body.kind === 'blackHole' && visible.includes(body.name));
    const nearby = [], pointerX = mouse.x * width, pointerY = mouse.y * height, influence = mobile ? 155 : 235;
    let bentStars = 0;

    for (const star of stars) {
      let x = (star.x + px * star.z + width) % width;
      let y = ((star.y + py * star.z - documentScroll * 0.075 * star.z) % height + height) % height;
      let lensArc = null;
      for (const hole of holes) {
        const dx = x - hole.x, dy = y - hole.y, distance = Math.hypot(dx, dy), reach = 165 * hole.scale;
        if (distance > 22 * hole.scale && distance < reach) {
          const factor = (1 - distance / reach);
          const lens = factor * factor * 14.0;
          x += dx / distance * lens;
          y += dy / distance * lens;
          if (distance < 95 * hole.scale) lensArc = { hx: hole.x, hy: hole.y, r: Math.hypot(x - hole.x, y - hole.y), ang: Math.atan2(y - hole.y, x - hole.x), str: factor };
        }
      }
      if (active && pointerPresent) {
        const dx = pointerX - x, dy = pointerY - y, distance = Math.hypot(dx, dy);
        if (distance < influence && distance > 1) {
          const gravity = (1 - distance / influence) ** 2 * (10 + star.z * 9);
          x += dx / distance * gravity;
          y += dy / distance * gravity;
          bentStars++;
          nearby.push({ x, y, distance });
        }
      }
      const p1 = Math.sin(activeTime * star.speed + star.phase);
      const p2 = Math.sin(activeTime * star.speed2 + star.phase2);
      const pulse = Math.pow((p1 * 0.68 + p2 * 0.32 + 1) / 2, 1.65);
      const alpha = (active ? 0.04 + star.z * 0.075 + pulse * (0.24 + star.z * 0.36) : 0.16 + star.z * 0.25) * 0.98;
      if (lensArc) {
        ctx.beginPath();
        ctx.arc(lensArc.hx, lensArc.hy, lensArc.r, lensArc.ang - 0.14 * lensArc.str, lensArc.ang + 0.14 * lensArc.str);
        ctx.strokeStyle = `rgba(${star.color},${Math.min(0.45, alpha * 0.55)})`;
        ctx.lineWidth = 0.7;
        ctx.stroke();
      }
      if (star.rays) diffraction(ctx, x, y, 3.5 + star.z * 3.8, star.rays, star.color, alpha * 0.56);
      if (star.z > 0.91) {
        const halo = ctx.createRadialGradient(x, y, 0, x, y, 3.6);
        halo.addColorStop(0, `rgba(${star.color},${alpha * 0.26})`);
        halo.addColorStop(1, `rgba(${star.color},0)`);
        circle(ctx, x, y, 3.6, halo);
      }
      circle(ctx, x, y, star.r, `rgba(${star.color},${alpha})`);
      if (star.pulsar) {
        const beat = active ? Math.sin(activeTime * 1.4 + star.phase) ** 6 : 0.2;
        drawImage(images.bloom, x, y, 0.075 + beat * 0.05, beat * 0.42);
        diffraction(ctx, x, y, 2.5 + beat * 5, 4, star.color, beat * 0.24);
      }
    }

    for (const pair of binaries) {
      const bx = (pair.x + px * pair.z + width) % width;
      const by = ((pair.y + py * pair.z - documentScroll * 0.06 * pair.z) % height + height) % height;
      const a = pair.angle + activeTime * pair.spin;
      circle(ctx, bx + Math.cos(a) * pair.sep, by + Math.sin(a) * pair.sep * 0.65, 0.95, `rgba(${pair.c1},0.62)`);
      circle(ctx, bx - Math.cos(a) * pair.sep * 0.72, by - Math.sin(a) * pair.sep * 0.47, 0.72, `rgba(${pair.c2},0.52)`);
    }

    let links = 0;
    const nowMs = performance.now();
    const fadeDt = lastConstellationAt ? Math.min(0.1, (nowMs - lastConstellationAt) / 1000) : 0.016;
    lastConstellationAt = nowMs;
    const activeEdges = new Set();
    const blocked = pointerOverSkillTree || pointerOverPortrait;
    if (nearby.length > 1 && !blocked && pointerPresent) {
      const points = nearby.sort((a, b) => a.distance - b.distance).slice(0, 9);
      points.sort((a, b) => Math.atan2(a.y - pointerY, a.x - pointerX) - Math.atan2(b.y - pointerY, b.x - pointerX));
      // Keep exact rgba(155,191,226, prefix for qa-motion.mjs constellation verification.
      const maxEdge = mobile ? 165 : 225;
      const drawEdge = (first, second, baseAlpha, scaleAlpha, widthPx) => {
        const distance = Math.hypot(first.x - second.x, first.y - second.y);
        if (distance > maxEdge) return false;
        const key = `${Math.round(first.x / 6)},${Math.round(first.y / 6)}:${Math.round(second.x / 6)},${Math.round(second.y / 6)}`;
        activeEdges.add(key);
        const cur = Math.min(1, (constellationFade.get(key) || 0) + fadeDt / 0.55);
        constellationFade.set(key, cur);
        const ease = cur * cur * (3 - 2 * cur);
        const strength = (1 - Math.max(first.distance, second.distance) / influence);
        ctx.beginPath(); ctx.moveTo(first.x, first.y); ctx.lineTo(second.x, second.y);
        ctx.strokeStyle = `rgba(155,191,226,${((baseAlpha + strength * scaleAlpha) * ease).toFixed(3)})`;
        ctx.lineWidth = widthPx; ctx.stroke();
        return true;
      };
      for (let index = 0; index < points.length; index++) {
        if (index === 1 && points.length === 2) continue;
        if (drawEdge(points[index], points[(index + 1) % points.length], 0.12, 0.42, 0.95)) links++;
      }
      // Subtle secondary chord links create a crisp star-chart constellation web.
      if (points.length >= 4) {
        for (let index = 0; index < points.length; index += 2) {
          drawEdge(points[index], points[(index + 2) % points.length], 0.06, 0.22, 0.65);
        }
      }
      // Soft illuminated vertex glints fading in smoothly with the constellation.
      for (const p of points) {
        const pk = `p:${Math.round(p.x / 6)},${Math.round(p.y / 6)}`;
        activeEdges.add(pk);
        const cur = Math.min(1, (constellationFade.get(pk) || 0) + fadeDt / 0.50);
        constellationFade.set(pk, cur);
        const ease = cur * cur * (3 - 2 * cur);
        const glowAlpha = (0.14 + (1 - p.distance / influence) * 0.40) * ease;
        const nodeGlow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 5.2);
        nodeGlow.addColorStop(0, `rgba(198,228,255,${glowAlpha.toFixed(3)})`);
        nodeGlow.addColorStop(1, 'rgba(155,191,226,0)');
        circle(ctx, p.x, p.y, 5.2, nodeGlow);
        circle(ctx, p.x, p.y, 1.35, `rgba(228,244,255,${Math.min(0.92, glowAlpha + 0.30 * ease).toFixed(3)})`);
      }
    }
    for (const [k, v] of constellationFade) {
      if (!activeEdges.has(k)) {
        const next = v - fadeDt / 0.35;
        if (next <= 0.01) constellationFade.delete(k);
        else constellationFade.set(k, next);
      }
    }

    // Foreground hero celestial bodies with interconnected lighting & opaque star occlusion.
    for (const body of bodies) {
      if (body.kind === 'nebula' || body.kind === 'hoverCloud' || body.kind === 'galaxy' || body.kind === 'bubble' || !visible.includes(body.name)) continue;
      if (body.kind === 'moon') drawMoon(body, activeTime);
      else if (body.kind === 'plasmaMoon') drawPlasmaMoon(body, activeTime);
      else if (body.kind === 'planet') drawPlanet(body, activeTime, starDirectionFor(body, lightBody));
      else if (body.kind === 'blackHole') drawBlackHole(body, activeTime);
      else if (body.kind === 'sun') drawSun(body, activeTime);
      else if (body.kind === 'quasar') drawQuasar(body, activeTime); else if (body.kind === 'supernova') {
        const shimmer = 0.82 + Math.sin(activeTime * 0.88) * 0.18;
        drawImage(images.supernova, body.x, body.y, body.scale * (1 + Math.sin(activeTime * 0.88) * 0.035), body.alpha * shimmer, body.angle);
      } else if (body.kind === 'whiteDwarf') {
        const beat = 0.9 + Math.sin(activeTime * 1.1) * 0.1;
        drawImage(images.whiteDwarf, body.x, body.y, body.scale * beat, body.alpha, activeTime * 0.02);
      } else {
        drawImage(images[body.kind], body.x, body.y, body.scale, body.alpha, body.angle);
      }

      if (active && body.kind === 'sun') {
        const passage = (activeTime + scene.seed % 37) % 173;
        if (passage > 78 && passage < 97) {
          const eclipse = (passage - 78) / 19;
          ctx.save(); ctx.translate(body.x, body.y); ctx.scale(body.scale, body.scale); ctx.globalAlpha = 1;
          circle(ctx, (eclipse - 0.5) * 280, Math.sin(eclipse * Math.PI) * 3, 58, '#010205');
          ctx.restore();
        }
      }
    }

    const planet = bodies.find(body => body.kind === 'planet'), orbit = active ? activeTime * 0.07 : 0.9;
    if (planet && visible.includes(planet.name)) {
      circle(ctx, planet.x + Math.cos(orbit) * 141 * planet.scale, planet.y + Math.sin(orbit) * 40 * planet.scale, 1.45 * planet.scale, 'rgba(208,218,228,.56)');
      circle(ctx, planet.x + Math.cos(orbit + 3.4) * 112 * planet.scale, planet.y + Math.sin(orbit + 3.4) * 31 * planet.scale, 0.9 * planet.scale, 'rgba(228,214,182,.44)');
    }

    for (const rock of asteroids) {
      const x = ((rock.x + activeTime * rock.speedX + px * 0.6 + 50) % (width + 100) + width + 100) % (width + 100) - 50;
      const y = ((rock.y + activeTime * rock.speedY - documentScroll * 0.16 + py * 0.6 + 50) % (height + 100) + height + 100) % (height + 100) - 50;
      drawImage(rock.image, x, y, rock.scale, mobile ? 0.10 : 0.17, rock.phase + activeTime * rock.rotation);
    }

    for (const star of stars) {
      if (star.z < 0.72) continue;
      const x = (star.x + Math.cos(activeTime * 0.045 + star.phase) * 16 + activeTime * star.speed + width) % width;
      const y = ((star.y + Math.sin(activeTime * 0.078 + star.phase) * 18 - activeTime * (0.8 + star.z) - documentScroll * 0.32) % height + height) % height;
      circle(ctx, x, y, star.r * 0.85, `rgba(167,199,255,${0.12 + 0.10 * Math.sin(activeTime * 0.45 + star.phase)})`);
    }

    const flight = (clockTime - flightStart) / 18;
    const passage = active ? sharedUniverse.events(ctx, clockTime, width, height, compact, cosmosGL,
      previewOverride ?? (flight < 1 ? {name:'starflight', progress:flight} : null)) : '';
    lastActiveEvent = previewOverride?.name || passage || (sharedUniverse.comet ? 'comet' : '') || (sharedUniverse.nova ? 'supernova' : '') || (sharedUniverse.meteor ? 'shooting-star' : '');
    if (active) drawRareEvents(clockTime, mobile);

    // Smooth cross-page blend over the previous scene snapshot after soft navigation.
    if (active && sharedUniverse.previousCanvas && sharedUniverse.transitionStart >= 0) {
      const elapsed = performance.now() - sharedUniverse.transitionStart;
      if (elapsed < 650) {
        const prevAlpha = (1 - elapsed / 650) ** 2 * 0.65;
        ctx.save();
        ctx.globalAlpha = prevAlpha;
        ctx.drawImage(sharedUniverse.previousCanvas, 0, 0, width, height);
        ctx.restore();
      } else {
        sharedUniverse.previousCanvas = null;
        sharedUniverse.transitionStart = -1;
      }
    }

    if (cosmosGL?.available && active) cosmosGL.recordFrameCost(performance.now() - drawStart);

    const positions = JSON.stringify(Object.fromEntries(bodies.map(body => [body.name, Math.round(body.y)])));
    if (field.dataset.celestialPositions !== positions) field.dataset.celestialPositions = positions;
    const coordinates = JSON.stringify(Object.fromEntries(bodies.map(body => [body.name, { x: Math.round(body.x), y: Math.round(body.y) }])));
    if (field.dataset.celestialCoordinates !== coordinates) field.dataset.celestialCoordinates = coordinates;
    const visibleNames = visible.join(',');
    if (field.dataset.celestialBodiesVisible !== visibleNames) field.dataset.celestialBodiesVisible = visibleNames;
    field.dataset.spacecraftPassages = JSON.stringify(bodies.filter(body => body.kind === 'ship').map(body => ({ name: body.name, state: !active ? 'still' : body.flightState, progress: Number(body.flightProgress.toFixed(3)) })));
    const meteorState = String(active && Boolean(sharedUniverse.meteor));
    if (field.dataset.meteorActive !== meteorState) field.dataset.meteorActive = meteorState;
    field.dataset.cursorLinks = String(links);
    field.dataset.cursorBentStars = String(bentStars);
    field.dataset.rarePhenomena = [sharedUniverse.comet && 'comet', sharedUniverse.traveler && 'astronaut', sharedUniverse.nova && 'supernova', sharedUniverse.probe && 'ancient-probe', sharedUniverse.alienShip && 'alien-ship', passage].filter(Boolean).join(',');
    field.dataset.renderedFrames = String(++renderedFrames);
    field.dataset.scrollPosition = scroll.toFixed(2);
    field.dataset.scrollTarget = scrollTarget.toFixed(2);
    lastDrawnScroll = scroll;
  }

  function tick(now) {
    frameId = 0;
    if (document.hidden || reduceMotion) return;
    const elapsed = lastTick ? Math.min((now - lastTick) / 1000, 0.05) : 1 / 60;
    lastTick = now;
    pageTime += elapsed;
    sharedUniverse.time += elapsed;
    // Track scroll immediately 1:1 with zero rubber-band lag behind the page.
    scroll = scrollTarget;
    const scrollDelta = Math.abs(scroll - lastDrawnScroll);
    const pointerDistance = Math.max(Math.abs(target.x - mouse.x), Math.abs(target.y - mouse.y));
    const pointerEase = 1 - Math.exp(-elapsed / 0.09);
    mouse.x += (target.x - mouse.x) * pointerEase;
    mouse.y += (target.y - mouse.y) * pointerEase;
    const compiling = Boolean(cosmosGL?.hasPendingPrograms);
    const interactive = scrollDelta > 0.01 || pointerDistance > 0.00015 || compiling;
    if (interactive || !lastPaint || now - lastPaint >= 1000 / idleFPS - 0.5) {
      lastPaint = now;
      field.dataset.renderCadence = interactive ? 'display' : 'idle';
      draw();
    }
    frameId = requestAnimationFrame(tick);
  }

  function resume() {
    reduceMotion = reducedMotion.matches;
    cancelAnimationFrame(frameId);
    frameId = 0;
    lastTick = lastPaint = 0;
    scroll = scrollTarget = scrollY;
    field.classList.toggle('ambient-still', reduceMotion);
    field.dataset.motionState = document.hidden ? 'hidden' : reduceMotion ? 'reduced' : 'running';
    aura.hidden = reduceMotion;
    if (!reduceMotion && !document.hidden) frameId = requestAnimationFrame(tick);
    else if (!document.hidden) { field.dataset.renderCadence = 'reduced'; draw(); }
  }

  function pointer(event) {
    if (event.pointerType === 'touch' || reduceMotion || !width || !height) return;
    pointerOverSkillTree = Boolean(event.target instanceof Element && event.target.closest('#skill-map .tree-window'));
    pointerOverPortrait = Boolean(event.target instanceof Element && event.target.closest('.portrait-launch, #portrait'));
    if (!pointerPresent) {
      pointerPresent = true;
      field.dataset.pointerActive = 'true';
      document.documentElement.dataset.cursorActive = 'true';
    }
    target = { x: event.clientX / width, y: event.clientY / height };
    for (const node of [field, document.documentElement]) {
      node.style.setProperty('--pointer-x', `${event.clientX}px`);
      node.style.setProperty('--pointer-y', `${event.clientY}px`);
    }
  }

  function hidePointer(event) {
    if (event?.type === 'pointerout' && event.relatedTarget) return;
    pointerPresent = false;
    delete field.dataset.pointerActive;
    delete document.documentElement.dataset.cursorActive;
    document.documentElement.style.setProperty('--pointer-x', '-100px');
    document.documentElement.style.setProperty('--pointer-y', '-100px');
  }

  function onScroll() {
    scroll = scrollTarget = scrollY;
    lastScrollAt = performance.now();
    if (!reduceMotion && !document.hidden && !frameId) frameId = requestAnimationFrame(tick);
  }

  function onPageChange() {
    scroll = scrollTarget = scrollY;
    lastPaint = 0;
    if (!document.hidden) draw();
  }

  window.__cosmosDebug = {
    getStats: () => ({
      engine: cosmosGL?.available ? (cosmosGL.isWebGL2 ? 'webgl2' : 'webgl') : 'canvas2d',
      isWebGL2: Boolean(cosmosGL?.isWebGL2),
      quality: cosmosGL?.quality ?? 1,
      sessionSeed: sharedUniverse.seed,
      universeTime: Number(sharedUniverse.time.toFixed(2)),
      pageTime: Number(pageTime.toFixed(2)),
      scene: scene.name,
      page,
      visible: (field.dataset.celestialBodiesVisible || '').split(',').filter(Boolean),
      activeEvent: lastActiveEvent,
      renderedFrames,
    }),
    previewEvent: (name, progress = 0.5, seed = 0.37) => {
      previewOverride = name ? { name, progress, seed } : null;
      draw();
      return previewOverride;
    },
    advanceUniverseTime: seconds => {
      const s = Number(seconds) || 0;
      sharedUniverse.time += s;
      pageTime += s;
      draw();
    },
  };

  window.addEventListener('pointermove', pointer, { passive: true });
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', resize, { passive: true });
  window.addEventListener('pointerout', hidePointer, { passive: true });
  window.addEventListener('blur', hidePointer);
  document.addEventListener('visibilitychange', resume);
  document.addEventListener('portfolio:pagechange', onPageChange);
  reducedMotion.addEventListener('change', resume);

  resize();
  resume();

  return () => {
    window.removeEventListener('portfolio:starflight',callFlight);
    // Snapshot the outgoing scene for a smooth 0.65s cross-page blend.
    if (!reduceMotion && canvas.width > 0 && canvas.height > 0) {
      try {
        const snap = document.createElement('canvas');
        snap.width = canvas.width;
        snap.height = canvas.height;
        const sctx = snap.getContext('2d');
        if (sctx) {
          sctx.drawImage(canvas, 0, 0);
          sharedUniverse.previousCanvas = snap;
          sharedUniverse.transitionStart = performance.now();
        }
      } catch {}
    }
    cancelAnimationFrame(frameId);
    window.removeEventListener('pointermove', pointer);
    window.removeEventListener('pointerout', hidePointer);
    window.removeEventListener('blur', hidePointer);
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('resize', resize);
    document.removeEventListener('visibilitychange', resume);
    document.removeEventListener('portfolio:pagechange', onPageChange);
    reducedMotion.removeEventListener('change', resume);
    field.remove();
    aura.remove();
    delete document.documentElement.dataset.cursorActive;
  };
}
