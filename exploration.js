import { projects } from './content.js';
import { credentialDocuments } from './credential-data.js';
import { arrowSVG } from './arrows.js';

// Serene concentric planetary orbits around a luminous central star.
// Active worlds are larger, richer 256px procedural globes; WIP worlds are darkened & non-interactive.
const orbitSpecs = {
  starlight:      { rx: 0.17, ry: 0.14, tilt: 0, speed: 0.052, phase: 0.18, size: 100, light: '#5eeeff', c1: [24, 178, 245],  c2: [8, 36, 108],    ring: false, style: 'ocean' },
  seas:           { rx: 0.24, ry: 0.19, tilt: 0, speed: 0.045, phase: 2.75, size: 58,  light: '#5cf2c2', c1: [56, 212, 168],  c2: [10, 62, 88],    ring: false, style: 'archipelago' },
  mma:            { rx: 0.30, ry: 0.24, tilt: 0, speed: 0.039, phase: 4.15, size: 96,  light: '#ff964d', c1: [255, 134, 48],  c2: [110, 22, 12],   ring: true,  style: 'magma' },
  jinx:           { rx: 0.36, ry: 0.28, tilt: 0, speed: 0.033, phase: 1.55, size: 104, light: '#ff70cc', c1: [255, 108, 198], c2: [86, 26, 136],   ring: true,  style: 'neon' },
  hours:          { rx: 0.39, ry: 0.30, tilt: 0, speed: 0.031, phase: 3.45, size: 54, light: '#6b7280', c1: [78, 82, 90],    c2: [20, 22, 26],    ring: false, style: 'locked' },
  rail:           { rx: 0.41, ry: 0.32, tilt: 0, speed: 0.028, phase: 5.55, size: 50, light: '#6b7280', c1: [74, 76, 82],    c2: [18, 20, 24],    ring: false, style: 'locked' },
  cops:           { rx: 0.43, ry: 0.33, tilt: 0, speed: 0.026, phase: 0.15, size: 48, light: '#6b7280', c1: [72, 76, 84],    c2: [16, 18, 22],    ring: false, style: 'locked' },
  jurassic:       { rx: 0.45, ry: 0.35, tilt: 0, speed: 0.024, phase: 2.10, size: 56, light: '#6b7280', c1: [76, 82, 78],    c2: [18, 20, 18],    ring: false, style: 'locked' },
  'golden-canopy':{ rx: 0.46, ry: 0.36, tilt: 0, speed: 0.022, phase: 4.95, size: 56, light: '#70685a', c1: [86, 80, 70],    c2: [20, 18, 16],    ring: true,  style: 'locked' },
};

function galaxyMarkup(escape) {
  return `<div class="galactic-field">
    <canvas class="galaxy-bg-canvas" aria-hidden="true"></canvas>
    <div class="galaxy-core-glow" aria-hidden="true"></div>
    <div class="galaxy-orbits" aria-label="Interactive orbiting project planets">
      ${projects.map(project => {
        const spec = orbitSpecs[project.id] || orbitSpecs.hours;
        const locked = Boolean(project.wip);
        return `<button type="button" class="galaxy-planet${locked ? ' is-locked' : ''}" data-world="${escape(project.id)}"
          style="--light:${spec.light}" ${locked ? 'aria-disabled="true"' : 'aria-haspopup="true"'}
          aria-label="${escape(project.title)}${locked ? ' (Work in progress, locked)' : ' — Click to inspect project'}">
          <span class="planet-halo" aria-hidden="true"></span>
          <canvas class="world-canvas" width="256" height="256" aria-hidden="true"></canvas>
          <span class="planet-label">${escape(project.title)}${locked ? '<small>WIP · SEALED</small>' : ''}</span>
        </button>`;
      }).join('')}
    </div>
  </div>
  <aside class="galaxy-inspector" hidden aria-live="polite"></aside>`;
}

function mountProjectGalaxy(container, { on, cleanup }, openProject, escape) {
  const field = container.querySelector('.galactic-field');
  const bgCanvas = container.querySelector('.galaxy-bg-canvas');
  const inspector = container.querySelector('.galaxy-inspector');
  const planetButtons = [...container.querySelectorAll('.galaxy-planet')];
  if (!field || !bgCanvas || !planetButtons.length) return;

  const TAU = Math.PI * 2;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const bgCtx = bgCanvas.getContext('2d');

  // Subtle dark moving cosmic clouds, wisps, and ink shadows.
  const darkClouds = Array.from({ length: 14 }, (_, i) => ({
    x: ((i * 0.37) % 1), y: ((i * 0.61) % 1), r: 0.16 + (i % 4) * 0.08,
    sp: 0.04 + (i % 5) * 0.015, ph: i * 1.41, dark: i % 3 === 0,
  }));
  const faintDust = Array.from({ length: 75 }, (_, i) => ({
    x: ((i * 0.731) % 1), y: ((i * 0.419) % 1), r: 0.4 + (i % 3) * 0.4,
    ph: i * 0.9, sp: 0.5 + (i % 5) * 0.3,
  }));

  const worldsData = planetButtons.map((btn, i) => {
    const id = btn.dataset.world;
    const project = projects.find(p => p.id === id);
    const spec = orbitSpecs[id] || orbitSpecs.hours;
    const canvas = btn.querySelector('.world-canvas');
    const ctx = canvas.getContext('2d');
    return { btn, id, project, spec, canvas, ctx, angle: spec.phase, spin: i * 0.85, locked: Boolean(project?.wip) };
  });

  function drawDarkBackground(t, w, h) {
    if (!bgCtx) return;
    bgCtx.clearRect(0, 0, w, h);
    const base = bgCtx.createRadialGradient(w * 0.5, h * 0.5, 8, w * 0.5, h * 0.5, Math.max(w, h) * 0.62);
    base.addColorStop(0, 'rgba(18, 22, 42, 0.36)');
    base.addColorStop(0.45, 'rgba(7, 9, 18, 0.24)');
    base.addColorStop(1, 'rgba(0, 0, 0, 0)');
    bgCtx.fillStyle = base; bgCtx.fillRect(0, 0, w, h);

    // Subtle dark rolling cloud wisps and deep void eddies (deliberately understated, no hard rings).
    for (const c of darkClouds) {
      const cx = w * (c.x + Math.sin(t * c.sp + c.ph) * 0.09);
      const cy = h * (c.y + Math.cos(t * c.sp * 0.7 + c.ph) * 0.07);
      const rad = Math.max(w, h) * c.r;
      const g = bgCtx.createRadialGradient(cx, cy, 0, cx, cy, rad);
      if (c.dark) {
        g.addColorStop(0, 'rgba(1, 2, 5, 0.72)');
        g.addColorStop(0.55, 'rgba(2, 3, 8, 0.28)');
        g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      } else {
        g.addColorStop(0, 'rgba(46, 54, 88, 0.14)');
        g.addColorStop(0.45, 'rgba(22, 26, 48, 0.08)');
        g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      }
      bgCtx.fillStyle = g;
      bgCtx.beginPath(); bgCtx.arc(cx, cy, rad, 0, TAU); bgCtx.fill();
    }
    // Soft organic drifting nebula wisps (blurred ellipses with zero crisp outline).
    bgCtx.save();
    bgCtx.globalCompositeOperation = 'screen';
    for (let k = 0; k < 5; k++) {
      const ang = k * 1.25 + t * 0.03 * (k % 2 ? -1 : 1);
      const wx = w * (0.5 + Math.cos(ang) * 0.22);
      const wy = h * (0.5 + Math.sin(ang * 0.8) * 0.16);
      const wg = bgCtx.createRadialGradient(wx, wy, 4, wx, wy, w * 0.26);
      wg.addColorStop(0, 'rgba(64, 78, 128, 0.065)');
      wg.addColorStop(0.5, 'rgba(34, 42, 74, 0.032)');
      wg.addColorStop(1, 'rgba(0, 0, 0, 0)');
      bgCtx.fillStyle = wg;
      bgCtx.save();
      bgCtx.translate(wx, wy);
      bgCtx.rotate(ang);
      bgCtx.scale(1.8, 0.58);
      bgCtx.beginPath(); bgCtx.arc(0, 0, w * 0.18, 0, TAU); bgCtx.fill();
      bgCtx.restore();
    }
    bgCtx.restore();
    for (const d of faintDust) {
      const a = 0.08 + 0.22 * ((Math.sin(t * d.sp + d.ph) + 1) * 0.5);
      bgCtx.fillStyle = `rgba(196, 214, 244, ${a.toFixed(3)})`;
      bgCtx.beginPath(); bgCtx.arc(d.x * w, d.y * h, d.r, 0, TAU); bgCtx.fill();
    }
  }

  // Pre-bake static atmosphere, base sphere, specular glint, terminator shadow, rim & ring layers
  // onto offscreen canvases once per planet for silky 60fps animation at full 256px resolution.
  const planetLayers = new WeakMap();
  function getPlanetLayers(wObj) {
    let layers = planetLayers.get(wObj);
    if (layers) return layers;
    const { canvas, spec, locked } = wObj;
    const S = canvas.width, C = S / 2, R = S * 0.285;
    const [r1, g1, b1] = spec.c1, [r2, g2, b2] = spec.c2;
    const makeCanvas = () => { const c = document.createElement('canvas'); c.width = S; c.height = S; return c; };
    const back = makeCanvas(), bctx = back.getContext('2d');
    const front = makeCanvas(), fctx = front.getContext('2d');
    const drawRingOn = (cctx, isFront) => {
      if (!spec.ring) return;
      cctx.save(); cctx.translate(C, C); cctx.rotate(-0.31);
      const bands = locked
        ? [[1.68, 0.44, 5.5, 'rgba(84,88,94,0.28)'], [1.44, 0.37, 3.0, 'rgba(60,62,68,0.22)']]
        : [[1.74, 0.46, 8.5, `rgba(${r1},${g1},${b1},0.62)`], [1.52, 0.40, 3.5, 'rgba(255,246,232,0.44)'], [1.34, 0.35, 5.5, `rgba(${r2},${g2},${b2},0.50)`]];
      for (const [rxm, rym, lw, col] of bands) {
        cctx.beginPath(); cctx.ellipse(0, 0, R * rxm, R * rym, 0, isFront ? 0 : Math.PI, isFront ? Math.PI : TAU);
        cctx.strokeStyle = col; cctx.lineWidth = lw; cctx.stroke();
      }
      cctx.restore();
    };
    if (!locked) {
      const outer = bctx.createRadialGradient(C, C, R * 0.88, C, C, R * 1.56);
      outer.addColorStop(0, `rgba(${r1},${g1},${b1},0.56)`);
      outer.addColorStop(0.38, `rgba(${r1},${g1},${b1},0.22)`);
      outer.addColorStop(0.72, `rgba(${r2},${g2},${b2},0.08)`);
      outer.addColorStop(1, `rgba(${r1},${g1},${b1},0)`);
      bctx.fillStyle = outer; bctx.beginPath(); bctx.arc(C, C, R * 1.56, 0, TAU); bctx.fill();
    }
    drawRingOn(bctx, false);
    bctx.save(); bctx.beginPath(); bctx.arc(C, C, R, 0, TAU); bctx.clip();
    const base = bctx.createRadialGradient(C - R * 0.36, C - R * 0.36, R * 0.08, C + R * 0.08, C + R * 0.08, R * 1.24);
    if (locked) { base.addColorStop(0, '#464a52'); base.addColorStop(0.48, '#1e2026'); base.addColorStop(1, '#08090d'); }
    else { base.addColorStop(0, `rgb(${Math.min(255, r1 + 88)},${Math.min(255, g1 + 88)},${Math.min(255, b1 + 88)})`); base.addColorStop(0.38, `rgb(${r1},${g1},${b1})`); base.addColorStop(0.80, `rgb(${r2},${g2},${b2})`); base.addColorStop(1, '#050712'); }
    bctx.fillStyle = base; bctx.fillRect(C - R, C - R, R * 2, R * 2); bctx.restore();

    fctx.save(); fctx.beginPath(); fctx.arc(C, C, R, 0, TAU); fctx.clip();
    if (!locked) {
      const glint = fctx.createRadialGradient(C - R * 0.34, C - R * 0.34, 0, C - R * 0.34, C - R * 0.34, R * 0.56);
      glint.addColorStop(0, 'rgba(255,255,255,0.42)'); glint.addColorStop(1, 'rgba(255,255,255,0)');
      fctx.fillStyle = glint; fctx.fillRect(C - R, C - R, R * 2, R * 2);
    }
    const shade = fctx.createRadialGradient(C - R * 0.48, C - R * 0.40, R * 0.24, C + R * 0.18, C + R * 0.14, R * 1.18);
    shade.addColorStop(0, 'rgba(0,0,0,0)'); shade.addColorStop(0.60, 'rgba(0,0,0,0.28)'); shade.addColorStop(1, locked ? 'rgba(0,0,0,0.92)' : 'rgba(2,4,12,0.80)');
    fctx.fillStyle = shade; fctx.fillRect(C - R, C - R, R * 2, R * 2); fctx.restore();
    drawRingOn(fctx, true);
    fctx.beginPath(); fctx.arc(C, C, R - 0.5, 0, TAU);
    fctx.strokeStyle = locked ? 'rgba(130,134,142,0.26)' : `rgba(${Math.min(255, r1 + 110)},${Math.min(255, g1 + 110)},${Math.min(255, b1 + 110)},0.82)`;
    fctx.lineWidth = locked ? 1.1 : 2.1; fctx.stroke();

    layers = { back, front, S, C, R };
    planetLayers.set(wObj, layers);
    return layers;
  }

  function drawPlanet(wObj, t) {
    const { ctx, spec, locked } = wObj;
    if (!ctx) return;
    const { back, front, S, C, R } = getPlanetLayers(wObj);
    ctx.clearRect(0, 0, S, S);
    ctx.drawImage(back, 0, 0);

    ctx.save();
    ctx.beginPath(); ctx.arc(C, C, R, 0, TAU); ctx.clip();
    const rot = t * (locked ? 0.04 : 0.14) + wObj.spin;
    if (locked) {
      for (let k = 0; k < 7; k++) {
        const cx = C + Math.sin(k * 2.1 + rot * 0.6) * R * 0.62;
        const cy = C + Math.cos(k * 1.7) * R * 0.56;
        ctx.fillStyle = 'rgba(10,11,14,0.42)';
        ctx.beginPath(); ctx.ellipse(cx, cy, R * (0.09 + (k % 3) * 0.05), R * (0.07 + (k % 2) * 0.04), 0.3, 0, TAU); ctx.fill();
      }
    } else if (spec.style === 'ocean' || spec.style === 'archipelago') {
      const landColor = spec.style === 'ocean' ? 'rgba(92, 214, 255, 0.30)' : 'rgba(96, 242, 152, 0.46)';
      ctx.fillStyle = landColor;
      for (let k = 0; k < 7; k++) {
        const lx = C - R * 1.1 + (((rot * 46 + k * 44) % (R * 2.4)));
        const ly = C - R * 0.58 + (k % 5) * R * 0.28;
        ctx.beginPath(); ctx.ellipse(lx, ly, R * (0.24 + (k % 3) * 0.09), R * (0.11 + (k % 2) * 0.05), k * 0.4, 0, TAU); ctx.fill();
      }
      if (spec.style === 'ocean') {
        ctx.fillStyle = 'rgba(255, 242, 184, 0.78)';
        for (let k = 0; k < 14; k++) {
          const sx = C - R * 0.9 + (((rot * 36 + k * 33) % (R * 1.9)));
          const sy = C - R * 0.65 + ((k * 37) % Math.round(R * 1.3));
          ctx.beginPath(); ctx.arc(sx, sy, 1.5 + (k % 3) * 0.8, 0, TAU); ctx.fill();
        }
      }
      ctx.globalAlpha = 0.52; ctx.fillStyle = '#f2fdff';
      for (let k = 0; k < 8; k++) {
        const cx = C - R * 1.2 + (((rot * 64 + k * 37) % (R * 2.6)));
        const cy = C - R * 0.72 + k * R * 0.21;
        ctx.beginPath(); ctx.ellipse(cx, cy, R * (0.36 + (k % 3) * 0.14), R * 0.055, 0.08, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 0.55; ctx.fillStyle = '#e8fbff';
      ctx.beginPath(); ctx.ellipse(C, C - R * 0.88, R * 0.46, R * 0.16, 0, 0, TAU); ctx.fill();
      ctx.globalAlpha = 1;
    } else if (spec.style === 'magma') {
      ctx.strokeStyle = 'rgba(255, 206, 86, 0.78)'; ctx.lineWidth = 2.6;
      for (let k = 0; k < 6; k++) {
        const fx = C - R * 0.9 + (((rot * 38 + k * 48) % (R * 2.1)));
        const fy = C - R * 0.62 + k * R * 0.24;
        ctx.beginPath(); ctx.moveTo(fx - R * 0.35, fy - 4); ctx.quadraticCurveTo(fx, fy + (k % 2 ? 12 : -12), fx + R * 0.38, fy + 3); ctx.stroke();
      }
      ctx.globalAlpha = 0.38; ctx.fillStyle = '#240c08';
      for (let k = 0; k < 6; k++) {
        const bx = C - R + (((rot * 28 + k * 54) % (R * 2.2)));
        ctx.beginPath(); ctx.ellipse(bx, C - R * 0.6 + k * R * 0.24, R * 0.44, R * 0.12, -0.1, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else {
      for (let k = -3; k <= 3; k++) {
        const y = C + k * R * 0.24;
        ctx.fillStyle = k % 2 ? 'rgba(255,172,232,0.44)' : 'rgba(156,92,255,0.40)';
        ctx.fillRect(C - R, y - R * 0.08, R * 2, R * 0.16);
      }
      const stormX = C - R * 0.7 + ((rot * 52) % (R * 1.6));
      ctx.fillStyle = 'rgba(255, 224, 246, 0.72)';
      ctx.beginPath(); ctx.ellipse(stormX, C + R * 0.16, R * 0.22, R * 0.11, -0.12, 0, TAU); ctx.fill();
    }
    ctx.restore();
    ctx.drawImage(front, 0, 0);
  }

  let paused = false, selectedId = null, time = 0, raf = 0, last = 0, visible = false, active = true;
  let width = 0, height = 0;

  function resizeBg() {
    width = field.clientWidth; height = field.clientHeight;
    if (!width || !height) return;
    // Half-resolution offscreen canvas makes soft dark wisps even silkier and cuts fill cost 4×.
    bgCanvas.width = Math.max(240, Math.min(640, Math.round(width * 0.5)));
    bgCanvas.height = Math.max(160, Math.min(360, Math.round(height * 0.5)));
  }

  function closeInspector() {
    selectedId = null;
    paused = false;
    inspector.hidden = true;
    for (const w of worldsData) w.btn.classList.remove('is-selected');
    sync();
  }

  function openInspector(wObj) {
    const p = wObj.project;
    if (!p || wObj.locked) return;
    selectedId = p.id;
    paused = true;
    for (const w of worldsData) w.btn.classList.toggle('is-selected', w === wObj);
    const links = [];
    if (p.url) links.push(`<a class="galaxy-action-primary" href="${escape(p.url)}" target="_blank" rel="noopener noreferrer">${escape(p.linkLabel || 'Visit site')} ${arrowSVG('ne')}</a>`);
    if (p.github || (p.url && p.url.includes('github.com'))) {
      if (!p.url?.includes('github.com') && p.github) links.push(`<a class="galaxy-action" href="${escape(p.github)}" target="_blank" rel="noopener noreferrer">GitHub ${arrowSVG('ne')}</a>`);
    }
    links.push(`<button type="button" class="galaxy-action" data-galaxy-dossier="${escape(p.id)}">Full dossier</button>`);
    inspector.style.setProperty('--light', wObj.spec.light);
    inspector.innerHTML = `<button type="button" class="galaxy-close" aria-label="Resume orbit and close details">&times;</button>
      <div class="galaxy-inspector-eyebrow mono">${escape(p.category)}</div>
      <h3>${escape(p.title)}</h3>
      <p>${escape(p.description)}</p>
      <div class="galaxy-tags">${p.tags.map(tag => `<span>${escape(tag)}</span>`).join('')}</div>
      <div class="galaxy-actions">${links.join('')}<button type="button" class="galaxy-resume" data-galaxy-resume>Resume orbit</button></div>`;
    inspector.hidden = false;
    inspector.querySelector('.galaxy-close').onclick = closeInspector;
    inspector.querySelector('[data-galaxy-resume]').onclick = closeInspector;
    inspector.querySelector('[data-galaxy-dossier]').onclick = () => openProject(p.id);
    sync();
  }

  for (const wObj of worldsData) {
    on(wObj.btn, 'click', () => {
      if (wObj.locked) return;
      if (selectedId === wObj.id) closeInspector();
      else openInspector(wObj);
    });
  }
  on(field, 'keydown', e => { if (e.key === 'Escape' && selectedId) closeInspector(); });

  function renderFrame() {
    if (!width || !height) resizeBg();
    if (!width || !height) return;
    drawDarkBackground(time, bgCanvas.width, bgCanvas.height);
    const cx = width * 0.5, cy = height * 0.49;
    const scaleUnit = Math.min(width / 1120, 1.15);
    for (const wObj of worldsData) {
      const s = wObj.spec;
      if (!paused && !reduced.matches) wObj.angle = s.phase + time * s.speed;
      const ox = Math.cos(wObj.angle) * width * s.rx;
      const oy = Math.sin(wObj.angle) * height * s.ry;
      const tx = ox * Math.cos(s.tilt) - oy * Math.sin(s.tilt);
      const ty = ox * Math.sin(s.tilt) + oy * Math.cos(s.tilt);
      const depth = (Math.sin(wObj.angle) + 1) * 0.5; // 0 = far back, 1 = front
      const pScale = 0.72 + depth * 0.42;
      const px = cx + tx, py = cy + ty;
      const diameter = Math.round(s.size * scaleUnit * pScale * (wObj.locked ? 0.92 : 1.08));
      wObj.btn.style.left = `${px.toFixed(1)}px`;
      wObj.btn.style.top = `${py.toFixed(1)}px`;
      wObj.btn.style.width = `${Math.max(46, diameter)}px`;
      wObj.btn.style.zIndex = String(wObj.id === selectedId ? 40 : Math.round(10 + depth * 20));
      wObj.btn.style.opacity = String(wObj.id === selectedId ? 1 : (wObj.locked ? (0.48 + depth * 0.24) : (0.72 + depth * 0.28)).toFixed(2));
      drawPlanet(wObj, paused && wObj.id !== selectedId ? wObj.spin : time);
    }
  }

  function tick(now) {
    raf = 0;
    if (!active || !visible || document.hidden || reduced.matches) return;
    if (!last || now - last >= 28) {
      time += last ? Math.min((now - last) / 1000, 0.25) : 0.016;
      last = now;
      renderFrame();
    }
    if (!paused) raf = requestAnimationFrame(tick);
  }
  function sync() {
    cancelAnimationFrame(raf); raf = 0; last = 0;
    if (!active) return;
    renderFrame();
    if (visible && !container.hidden && !document.hidden && !reduced.matches && !paused) raf = requestAnimationFrame(tick);
  }
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => {
    resizeBg();
    if (!container.hidden && field.clientHeight > 0) visible = true;
    sync();
  }) : null;
  ro?.observe(field);
  const io = typeof IntersectionObserver === 'function' ? new IntersectionObserver(entries => {
    const entry = entries[entries.length - 1];
    visible = !container.hidden && (entry?.isIntersecting ?? true);
    sync();
  }, { threshold: 0 }) : null;
  if (io) io.observe(field); else visible = true;
  on(container, 'viewchange', () => {
    resizeBg();
    visible = !container.hidden;
    sync();
  });
  on(document, 'visibilitychange', sync);
  on(reduced, 'change', sync);
  resizeBg();
  sync();
  cleanup(() => { active = false; cancelAnimationFrame(raf); ro?.disconnect(); io?.disconnect(); });
}

// Each cosmic plate pairs a distinct palette with live animated nebula & megastructure art.
const plates = {
  'security-plus':          { foil: '#ff9e7d', accent: '#68d2ff', theme: 'fortress',      c1: [255, 118, 86],  c2: [122, 62, 168],  c3: [255, 214, 152] },
  'comptia-cysa-plus':      { foil: '#c9a6ff', accent: '#7ce8ff', theme: 'citadel',       c1: [164, 96, 255],  c2: [48, 88, 196],   c3: [244, 178, 255] },
  'google-cloud-architect': { foil: '#7de6ff', accent: '#a896ff', theme: 'dyson',         c1: [62, 196, 255],  c2: [94, 72, 206],   c3: [192, 248, 255] },
  'comptia-csap':           { foil: '#ff9ad5', accent: '#9ae6ff', theme: 'spire',         c1: [255, 92, 184],  c2: [96, 62, 196],   c3: [255, 224, 248] },
  'comptia-network-plus':   { foil: '#6effcb', accent: '#78d2ff', theme: 'relay',         c1: [52, 232, 174],  c2: [34, 112, 178],  c3: [198, 255, 232] },
  'microsoft-info-sec-admin':{ foil: '#ffd77d', accent: '#b89eff', theme: 'archive',      c1: [255, 196, 84],  c2: [92, 64, 174],   c3: [255, 242, 198] },
};
function collectionMarkup(escape) {
  return credentialDocuments.filter(doc => doc.category === 'certification').map((doc,i) => {
    const p = plates[doc.id] || plates['security-plus'];
    const name = doc.title.replace(/^(CompTIA |Google Cloud Certified |Microsoft Certified: )/, '');
    const url = doc.verification?.replace('http://verify.CompTIA.org','https://verify.comptia.org') || doc.pdf;
    return `<article class="star-card" style="--foil:${p.foil};--foil-2:${p.accent}">
      <button type="button" data-collectible="${doc.id}" aria-label="Inspect ${escape(doc.title)}" aria-haspopup="dialog">
        <span class="card-painting" aria-hidden="true"><canvas class="cosmic-plate-canvas" data-cosmic-plate="${doc.id}" width="720" height="580"></canvas></span>
        <span class="plate-number" aria-hidden="true">${['I','II','III','IV','V','VI'][i]}</span>
        <span class="plate-issuer">${escape(doc.issuer)}</span>
        <span class="plate-name">${escape(name)}</span>
        <time datetime="${doc.date}">${escape(doc.dateLabel)}</time>
      </button>
      <div class="plate-actions">
        <button type="button" data-collectible="${doc.id}" aria-haspopup="dialog" aria-label="View details for ${escape(doc.title)}">Details</button>
        <a href="${escape(url)}" target="_blank" rel="noopener noreferrer">${doc.verification ? 'Verify' : 'Certificate PDF'} ${arrowSVG('ne')}</a>
      </div>
    </article>`;
  }).join('');
}

// High-DPI procedural celestial emblems for each certification plate:
// layered nebulae, diffraction flares, engraved armillary rings with true 3D occlusion,
// sweeping telemetry beams, geodesic fiber globes, and faceted cosmic citadels.
function mountCosmicPlates(container, { cleanup, on }) {
  const canvases = [...container.querySelectorAll('.cosmic-plate-canvas')];
  if (!canvases.length) return;
  const TAU = Math.PI * 2;
  const W = 360, H = 290;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const items = canvases.map((canvas, idx) => {
    const ctx = canvas.getContext('2d');
    const id = canvas.dataset.cosmicPlate;
    const spec = plates[id] || plates['security-plus'];
    let seed = (idx + 1) * 919 + 137;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    const stars = Array.from({ length: 78 }, () => ({
      x: rnd(), y: rnd() * 0.88, r: 0.35 + rnd() ** 2.3 * 1.55, sp: 0.65 + rnd() * 2.2, ph: rnd() * TAU,
      col: rnd() > 0.32 ? spec.c3 : rnd() > 0.5 ? spec.c1 : [235, 242, 255],
      glint: rnd() > 0.90,
    }));
    const constellation = Array.from({ length: 5 }, (_, k) => ({
      x: 0.1 + k * 0.2 + (rnd() - 0.5) * 0.08,
      y: 0.12 + rnd() * 0.38,
    }));
    const clouds = Array.from({ length: 10 }, (_, k) => ({
      x: 0.10 + rnd() * 0.80, y: 0.10 + rnd() * 0.62, rx: 0.22 + rnd() * 0.24, ry: 0.12 + rnd() * 0.16,
      rot: (rnd() - 0.5) * 1.6, sp: 0.06 + rnd() * 0.11, ph: rnd() * TAU,
      rgb: k % 3 === 0 ? spec.c1 : k % 3 === 1 ? spec.c2 : spec.c3,
      a: (k % 3 === 2 ? 0.075 : 0.15) + rnd() * 0.09,
    }));
    const traffic = Array.from({ length: 10 }, (_, k) => ({
      ang: (k / 10) * TAU + rnd() * 0.4, sp: (k % 2 ? 0.32 : -0.25) * (0.68 + rnd() * 0.55),
      rx: 0.21 + rnd() * 0.15, ry: 0.065 + rnd() * 0.055, r: 0.95 + rnd() * 1.05,
    }));
    const blips = Array.from({ length: 7 }, () => ({
      ang: rnd() * TAU, dist: 38 + rnd() * 54,
    }));
    const motes = Array.from({ length: 18 }, () => ({
      x: (rnd() - 0.5) * 130, y: rnd(), sp: 0.12 + rnd() * 0.22, ph: rnd() * TAU, r: 0.7 + rnd() * 1.2,
    }));
    const relayNodes = [
      [0.15, 0.2], [-0.55, 1.1], [0.68, 2.25], [-0.22, 3.1], [0.48, 4.15],
      [-0.72, 5.05], [0.05, 5.75], [0.85, 0.9], [-0.35, 2.0], [0.22, 3.55],
    ];
    const relayEdges = [[0,1],[0,2],[0,6],[1,3],[1,5],[2,4],[2,7],[3,4],[3,8],[4,9],[5,6],[5,8],[6,7],[7,9],[8,9],[0,8],[2,9]];
    return { canvas, ctx, spec, stars, constellation, clouds, traffic, blips, motes, relayNodes, relayEdges, phase: idx * 1.37 };
  });

  function drawStarFlare(ctx, x, y, size, rgb, alpha) {
    const [r, g, b] = rgb;
    ctx.save();
    ctx.translate(x, y);
    ctx.globalCompositeOperation = 'screen';
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, size);
    glow.addColorStop(0, `rgba(255,255,255,${alpha.toFixed(3)})`);
    glow.addColorStop(0.32, `rgba(${r},${g},${b},${(alpha * 0.55).toFixed(3)})`);
    glow.addColorStop(1, `rgba(${r},${g},${b},0)`);
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(0, 0, size, 0, TAU); ctx.fill();
    ctx.fillStyle = `rgba(255,255,255,${(alpha * 0.9).toFixed(3)})`;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      const rad = i % 2 === 0 ? size * 0.95 : size * 0.14;
      if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
      else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawTickRing(ctx, rx, ry, rot, ticks, len, rgb, alpha) {
    const [r, g, b] = rgb;
    ctx.save();
    ctx.rotate(rot);
    ctx.strokeStyle = `rgba(${r},${g},${b},${alpha})`;
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    for (let i = 0; i < ticks; i++) {
      const a = (i / ticks) * TAU;
      const s = i % 4 === 0 ? 1.5 : 0.85;
      const x1 = Math.cos(a) * rx, y1 = Math.sin(a) * ry;
      const x2 = Math.cos(a) * (rx + len * s), y2 = Math.sin(a) * (ry + len * s * (ry / rx));
      ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawHalfRing(ctx, rx, ry, rot, isFront, color, width, dash = []) {
    ctx.save();
    ctx.rotate(rot);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, isFront ? 0 : Math.PI, isFront ? Math.PI : TAU);
    ctx.stroke();
    ctx.restore();
  }

  function drawPlate(item, t) {
    const { canvas, ctx, spec, stars, constellation, clouds, traffic, blips, motes, relayNodes, relayEdges, phase } = item;
    if (!ctx) return;
    ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    const cx = W * 0.5, cy = H * 0.42;
    const [r1, g1, b1] = spec.c1, [r2, g2, b2] = spec.c2, [r3, g3, b3] = spec.c3;

    // Deep cosmic backdrop with angled luminous horizon wash.
    const bg = ctx.createRadialGradient(cx, cy * 0.92, 10, cx, cy, W * 0.78);
    bg.addColorStop(0, `rgb(${Math.round(r1 * 0.24 + r2 * 0.28)},${Math.round(g1 * 0.22 + g2 * 0.26)},${Math.round(b1 * 0.26 + b2 * 0.34)})`);
    bg.addColorStop(0.52, `rgb(${Math.round(r2 * 0.16)},${Math.round(g2 * 0.14)},${Math.round(b2 * 0.26)})`);
    bg.addColorStop(1, '#03050d');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

    // Subtle diagonal dust-lane nebula band.
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.34 + phase * 0.18);
    ctx.scale(1.8, 0.44);
    const band = ctx.createRadialGradient(0, 0, 8, 0, 0, W * 0.38);
    band.addColorStop(0, `rgba(${r3},${g3},${b3},0.11)`);
    band.addColorStop(0.45, `rgba(${r1},${g1},${b1},0.08)`);
    band.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = band;
    ctx.beginPath(); ctx.arc(0, 0, W * 0.38, 0, TAU); ctx.fill();
    ctx.restore();

    // Layered drifting emission nebula billows.
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const c of clouds) {
      const x = W * (c.x + Math.sin(t * c.sp + c.ph) * 0.045);
      const y = H * (c.y + Math.cos(t * c.sp * 0.8 + c.ph) * 0.035);
      const pulse = 0.92 + Math.sin(t * 0.4 + c.ph) * 0.08;
      ctx.save();
      ctx.translate(x, y); ctx.rotate(c.rot); ctx.scale(c.rx / c.ry, 1);
      const rad = W * c.ry * pulse;
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rad);
      const [cr, cg, cb] = c.rgb;
      g.addColorStop(0, `rgba(${cr},${cg},${cb},${(c.a * 1.1).toFixed(3)})`);
      g.addColorStop(0.42, `rgba(${cr},${cg},${cb},${(c.a * 0.38).toFixed(3)})`);
      g.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, rad, 0, TAU); ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // Subtle background constellation threads.
    ctx.save();
    ctx.strokeStyle = `rgba(${r3},${g3},${b3},0.14)`;
    ctx.lineWidth = 0.65;
    ctx.beginPath();
    constellation.forEach((pt, i) => {
      const px = pt.x * W, py = pt.y * H;
      i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    });
    ctx.stroke();
    for (const pt of constellation) {
      ctx.fillStyle = `rgba(${r3},${g3},${b3},0.55)`;
      ctx.beginPath(); ctx.arc(pt.x * W, pt.y * H, 1.15, 0, TAU); ctx.fill();
    }
    ctx.restore();

    // Twinkling multi-toned starfield with rare diffraction spikes.
    for (const s of stars) {
      const twinkle = 0.25 + 0.75 * ((Math.sin(t * s.sp + s.ph) + 1) * 0.5) ** 1.45;
      const [sr, sg, sb] = s.col;
      if (s.glint) {
        drawStarFlare(ctx, s.x * W, s.y * H, 4.2 + s.r * 1.6, s.col, twinkle * 0.78);
      } else {
        ctx.fillStyle = `rgba(${sr},${sg},${sb},${twinkle.toFixed(3)})`;
        ctx.beginPath(); ctx.arc(s.x * W, s.y * H, s.r, 0, TAU); ctx.fill();
      }
    }

    // Centerpiece astronomical emblem.
    ctx.save();
    ctx.translate(cx, cy);
    const tilt = -0.26 + Math.sin(t * 0.16 + phase) * 0.04;

    // Back-half orbiting satellites.
    for (const tr of traffic) {
      const ang = tr.ang + t * tr.sp;
      if (Math.sin(ang) >= 0) continue;
      ctx.fillStyle = `rgba(${r3},${g3},${b3},0.48)`;
      ctx.beginPath(); ctx.arc(Math.cos(ang) * W * tr.rx, Math.sin(ang) * W * tr.ry, tr.r * 0.85, 0, TAU); ctx.fill();
    }

    if (spec.theme === 'fortress') {
      // Layered hexagonal Aegis defense citadel over a shielded ember star.
      const pulse = ((t * 0.28) % 1);
      const aura = ctx.createRadialGradient(0, 0, 4, 0, 0, 92);
      aura.addColorStop(0, `rgba(${r3},${g3},${b3},0.65)`);
      aura.addColorStop(0.28, `rgba(${r1},${g1},${b1},0.34)`);
      aura.addColorStop(0.65, `rgba(${r2},${g2},${b2},0.12)`);
      aura.addColorStop(1, `rgba(${r1},${g1},${b1},0)`);
      ctx.fillStyle = aura; ctx.beginPath(); ctx.arc(0, 0, 92, 0, TAU); ctx.fill();

      // Expanding protective hex ripple.
      const drawHex = (rad, rot = 0) => {
        ctx.beginPath();
        for (let i = 0; i <= 6; i++) {
          const a = (i / 6) * TAU - Math.PI / 2 + rot;
          i ? ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad) : ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
        }
      };
      drawHex(48 + pulse * 48, 0);
      ctx.strokeStyle = `rgba(${r3},${g3},${b3},${((1 - pulse) * 0.34).toFixed(3)})`;
      ctx.lineWidth = 1.1; ctx.stroke();

      // Counter-rotating defense arc gates.
      ctx.save(); ctx.rotate(t * 0.14);
      ctx.strokeStyle = `rgba(${r1},${g1},${b1},0.46)`; ctx.lineWidth = 2.0;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath(); ctx.arc(0, 0, 74, i * TAU / 3 + 0.18, i * TAU / 3 + 1.45); ctx.stroke();
      }
      drawTickRing(ctx, 78, 78, 0, 36, 4, spec.c3, 0.28);
      ctx.restore();

      // Beveled shield plates (outer + mid + inner).
      ctx.save(); ctx.rotate(-t * 0.06);
      drawHex(60, 0);
      const outerFill = ctx.createLinearGradient(-45, -55, 45, 55);
      outerFill.addColorStop(0, `rgba(${r3},${g3},${b3},0.18)`);
      outerFill.addColorStop(0.5, `rgba(${r1},${g1},${b1},0.06)`);
      outerFill.addColorStop(1, `rgba(${r2},${g2},${b2},0.22)`);
      ctx.fillStyle = outerFill; ctx.fill();
      ctx.strokeStyle = `rgba(${r1},${g1},${b1},0.72)`; ctx.lineWidth = 1.3; ctx.stroke();

      // Radial fortress struts and corner pylons.
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU - Math.PI / 2;
        ctx.strokeStyle = `rgba(${r3},${g3},${b3},0.35)`; ctx.lineWidth = 0.8;
        ctx.beginPath(); ctx.moveTo(Math.cos(a) * 28, Math.sin(a) * 28); ctx.lineTo(Math.cos(a) * 60, Math.sin(a) * 60); ctx.stroke();
        ctx.fillStyle = `rgba(${r3},${g3},${b3},0.95)`;
        ctx.beginPath(); ctx.arc(Math.cos(a) * 60, Math.sin(a) * 60, 2.3, 0, TAU); ctx.fill();
      }

      drawHex(41, Math.PI / 6);
      ctx.fillStyle = 'rgba(18, 9, 24, 0.72)'; ctx.fill();
      ctx.strokeStyle = `rgba(${r3},${g3},${b3},0.92)`; ctx.lineWidth = 1.65; ctx.stroke();
      ctx.restore();

      // Inner incandescent shield emblem & diffraction flare.
      drawHex(24, 0);
      const coreFill = ctx.createRadialGradient(-4, -5, 2, 0, 0, 28);
      coreFill.addColorStop(0, '#ffffff');
      coreFill.addColorStop(0.32, `rgba(${r3},${g3},${b3},0.95)`);
      coreFill.addColorStop(0.75, `rgba(${r1},${g1},${b1},0.72)`);
      coreFill.addColorStop(1, `rgba(${r2},${g2},${b2},0.3)`);
      ctx.fillStyle = coreFill; ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 0.85; ctx.stroke();
      drawStarFlare(ctx, 0, 0, 20, spec.c3, 0.92);
    } else if (spec.theme === 'citadel') {
      // Deep-space eclipse sentinel planet with sweeping dual-tone analyst radar.
      const corona = ctx.createRadialGradient(-10, -10, 20, 0, 0, 82);
      corona.addColorStop(0, `rgba(${r3},${g3},${b3},0.55)`);
      corona.addColorStop(0.38, `rgba(${r1},${g1},${b1},0.36)`);
      corona.addColorStop(0.72, `rgba(${r2},${g2},${b2},0.16)`);
      corona.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = corona; ctx.beginPath(); ctx.arc(0, 0, 82, 0, TAU); ctx.fill();

      // Back orbital rings.
      drawHalfRing(ctx, 94, 30, tilt, false, `rgba(${r1},${g1},${b1},0.48)`, 1.2);
      drawHalfRing(ctx, 74, 23, tilt + 0.08, false, `rgba(${r3},${g3},${b3},0.65)`, 2.0, [26, 8, 6, 8]);
      drawHalfRing(ctx, 56, 17, tilt - 0.14, false, `rgba(124,232,255,0.45)`, 1.0);

      // Sweeping analyst sensor cone.
      const sweep = (t * 0.62) % TAU;
      ctx.save();
      ctx.rotate(tilt);
      ctx.scale(1, 0.36);
      const cone = ctx.createRadialGradient(0, 0, 24, 0, 0, 108);
      cone.addColorStop(0, 'rgba(124,232,255,0.62)');
      cone.addColorStop(0.55, `rgba(${r3},${g3},${b3},0.22)`);
      cone.addColorStop(1, `rgba(${r1},${g1},${b1},0)`);
      ctx.fillStyle = cone;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 108, sweep - 0.68, sweep); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(200,252,255,0.92)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(sweep) * 108, Math.sin(sweep) * 108); ctx.stroke();
      for (const blip of blips) {
        const delta = ((sweep - blip.ang) % TAU + TAU) % TAU;
        if (delta < 1.8) {
          const ba = Math.pow(1 - delta / 1.8, 1.8);
          const bx = Math.cos(blip.ang) * blip.dist, by = Math.sin(blip.ang) * blip.dist;
          ctx.fillStyle = `rgba(164,248,255,${ba.toFixed(3)})`;
          ctx.beginPath(); ctx.arc(bx, by, 2.8, 0, TAU); ctx.fill();
          ctx.strokeStyle = `rgba(164,248,255,${(ba * 0.6).toFixed(3)})`; ctx.lineWidth = 0.9;
          ctx.beginPath(); ctx.arc(bx, by, 5.5 + (1 - ba) * 4, 0, TAU); ctx.stroke();
        }
      }
      ctx.restore();

      // Eclipse sentinel sphere with glowing crescent rim.
      ctx.save();
      ctx.beginPath(); ctx.arc(0, 0, 31, 0, TAU); ctx.clip();
      const body = ctx.createRadialGradient(-14, -14, 3, 4, 6, 38);
      body.addColorStop(0, `rgb(${Math.round(r1 * 0.48)},${Math.round(g1 * 0.42)},${Math.round(b1 * 0.66)})`);
      body.addColorStop(0.45, '#12102c');
      body.addColorStop(1, '#040511');
      ctx.fillStyle = body; ctx.fillRect(-34, -34, 68, 68);
      // Subtle latitude grid lines etched on the dark sphere.
      ctx.strokeStyle = 'rgba(134,218,255,0.22)'; ctx.lineWidth = 0.7;
      for (let k = -1; k <= 1; k++) {
        ctx.beginPath(); ctx.ellipse(0, k * 10, 31, 7, tilt, 0, TAU); ctx.stroke();
      }
      ctx.restore();
      ctx.strokeStyle = `rgba(${r3},${g3},${b3},0.92)`; ctx.lineWidth = 1.65;
      ctx.beginPath(); ctx.arc(0, 0, 31, Math.PI * 0.85, Math.PI * 1.95); ctx.stroke();
      ctx.strokeStyle = 'rgba(124,232,255,0.75)'; ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.arc(0, 0, 31, -0.2, Math.PI * 0.65); ctx.stroke();
      drawStarFlare(ctx, -22, -22, 13, [195, 245, 255], 0.92);

      // Front orbital rings.
      drawHalfRing(ctx, 94, 30, tilt, true, `rgba(${r1},${g1},${b1},0.72)`, 1.3);
      drawHalfRing(ctx, 74, 23, tilt + 0.08, true, `rgba(${r3},${g3},${b3},0.92)`, 2.2, [26, 8, 6, 8]);
      drawHalfRing(ctx, 56, 17, tilt - 0.14, true, 'rgba(124,232,255,0.72)', 1.15);
      drawTickRing(ctx, 99, 32, tilt, 40, 3.2, spec.c3, 0.34);
    } else if (spec.theme === 'dyson') {
      // Cloud-banded sapphire planet wrapped inside a 3D Dyson armillary sphere.
      const glow = ctx.createRadialGradient(-8, -8, 12, 0, 0, 88);
      glow.addColorStop(0, `rgba(${r3},${g3},${b3},0.48)`);
      glow.addColorStop(0.45, `rgba(${r1},${g1},${b1},0.28)`);
      glow.addColorStop(1, `rgba(${r2},${g2},${b2},0)`);
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, 0, 88, 0, TAU); ctx.fill();

      const dysonRings = [
        { rx: 56, ry: 20, rot: tilt + Math.sin(t * 0.22) * 0.06, lw: 2.2, col: `rgba(${r3},${g3},${b3},0.88)`, dash: [16, 7, 4, 7] },
        { rx: 72, ry: 26, rot: tilt + 0.72 + t * 0.09, lw: 1.5, col: `rgba(${r1},${g1},${b1},0.76)`, dash: [24, 9] },
        { rx: 88, ry: 31, rot: tilt - 0.68 - t * 0.06, lw: 1.1, col: 'rgba(198,184,255,0.62)', dash: [10, 6] },
      ];
      // Back halves of Dyson collector rings.
      for (const dr of dysonRings) drawHalfRing(ctx, dr.rx, dr.ry, dr.rot, false, dr.col, dr.lw, dr.dash);

      // Banded gas-giant cloud planet.
      ctx.save();
      ctx.beginPath(); ctx.arc(0, 0, 38, 0, TAU); ctx.clip();
      const sphere = ctx.createRadialGradient(-13, -15, 3, 5, 6, 46);
      sphere.addColorStop(0, '#f0fdff');
      sphere.addColorStop(0.28, `rgb(${r3},${g3},${b3})`);
      sphere.addColorStop(0.62, `rgb(${r1},${g1},${b1})`);
      sphere.addColorStop(0.92, `rgb(${r2},${g2},${b2})`);
      sphere.addColorStop(1, '#080e28');
      ctx.fillStyle = sphere; ctx.fillRect(-40, -40, 80, 80);

      // Flowing atmospheric cloud bands.
      const shift = (t * 8) % 44;
      for (let k = -3; k <= 3; k++) {
        const y = k * 9.5;
        ctx.fillStyle = k % 2 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(18,32,96,0.24)';
        ctx.beginPath();
        ctx.ellipse(-6 + (shift % 14), y, 42, 3.6 + (Math.abs(k) % 2), tilt * 0.45, 0, TAU);
        ctx.fill();
      }
      // Crescent terminator shadow (inner circle strictly contained inside outer circle).
      const term = ctx.createRadialGradient(-12, -12, 4, 4, 4, 48);
      term.addColorStop(0, 'rgba(0,0,0,0)');
      term.addColorStop(0.58, 'rgba(6,16,46,0.28)');
      term.addColorStop(1, 'rgba(2,6,22,0.68)');
      ctx.fillStyle = term; ctx.fillRect(-40, -40, 80, 80);
      ctx.restore();

      // Atmospheric rim highlight.
      ctx.strokeStyle = 'rgba(210,250,255,0.85)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(0, 0, 38, Math.PI * 0.78, Math.PI * 1.9); ctx.stroke();

      // Front halves of Dyson rings + glowing node anchors.
      for (const dr of dysonRings) {
        drawHalfRing(ctx, dr.rx, dr.ry, dr.rot, true, dr.col, dr.lw, dr.dash);
        const a = t * 0.45 + dr.rx;
        ctx.save(); ctx.rotate(dr.rot);
        const nx = Math.cos(a) * dr.rx, ny = Math.sin(a) * dr.ry;
        if (Math.sin(a) >= -0.1) drawStarFlare(ctx, nx, ny, 7, spec.c3, 0.9);
        ctx.restore();
      }
      drawTickRing(ctx, 93, 33, tilt, 48, 3.2, spec.c3, 0.34);
    } else if (spec.theme === 'spire') {
      // Faceted iridescent crystal prism obelisk over an orbital resonance portal.
      const aura = ctx.createRadialGradient(0, -10, 4, 0, -4, 92);
      aura.addColorStop(0, `rgba(${r3},${g3},${b3},0.62)`);
      aura.addColorStop(0.36, `rgba(${r1},${g1},${b1},0.34)`);
      aura.addColorStop(0.75, `rgba(${r2},${g2},${b2},0.14)`);
      aura.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = aura; ctx.beginPath(); ctx.arc(0, -4, 92, 0, TAU); ctx.fill();

      // Concentric ascending portal halos.
      for (let k = 0; k < 3; k++) {
        const p = (t * 0.24 + k / 3) % 1;
        ctx.strokeStyle = `rgba(${r3},${g3},${b3},${((1 - p) * 0.56).toFixed(3)})`;
        ctx.lineWidth = 1.25 - p * 0.5;
        ctx.beginPath(); ctx.ellipse(0, 22 - p * 12, 24 + p * 74, 8 + p * 23, -0.06, 0, TAU); ctx.stroke();
      }
      ctx.strokeStyle = `rgba(${r1},${g1},${b1},0.62)`; ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.ellipse(0, 22, 68, 19, -0.06, 0, TAU); ctx.stroke();
      drawTickRing(ctx, 73, 21, -0.06, 28, 3, spec.c3, 0.36);

      // Horizontal horizon lens flare across the spire waist.
      const lens = ctx.createLinearGradient(-125, 16, 125, 16);
      lens.addColorStop(0, 'rgba(255,255,255,0)');
      lens.addColorStop(0.5, `rgba(${r3},${g3},${b3},0.72)`);
      lens.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = lens;
      ctx.fillRect(-125, 14.5, 250, 2.2);

      // 3D-faceted crystal obelisk (4 lit/shadowed planes).
      const bob = Math.sin(t * 0.9) * 3;
      ctx.save(); ctx.translate(0, bob);
      // Left lit facet.
      ctx.beginPath(); ctx.moveTo(0, -68); ctx.lineTo(-22, 16); ctx.lineTo(0, 50); ctx.closePath();
      const leftF = ctx.createLinearGradient(-22, -48, 0, 48);
      leftF.addColorStop(0, '#fff7ff'); leftF.addColorStop(0.45, `rgb(${r3},${g3},${b3})`); leftF.addColorStop(1, `rgba(${r1},${g1},${b1},0.45)`);
      ctx.fillStyle = leftF; ctx.fill();
      // Right shadow facet.
      ctx.beginPath(); ctx.moveTo(0, -68); ctx.lineTo(22, 16); ctx.lineTo(0, 50); ctx.closePath();
      const rightF = ctx.createLinearGradient(0, -52, 24, 52);
      rightF.addColorStop(0, `rgb(${r1},${g1},${b1})`); rightF.addColorStop(0.55, `rgb(${r2},${g2},${b2})`); rightF.addColorStop(1, 'rgba(24,10,48,0.68)');
      ctx.fillStyle = rightF; ctx.fill();
      // Inner specular spine facet.
      ctx.beginPath(); ctx.moveTo(0, -68); ctx.lineTo(-8, 16); ctx.lineTo(0, 50); ctx.lineTo(6, 16); ctx.closePath();
      ctx.fillStyle = 'rgba(255,255,255,0.28)'; ctx.fill();
      // Crisp crystalline edges.
      ctx.strokeStyle = 'rgba(255,244,255,0.88)'; ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(0, -68); ctx.lineTo(-22, 16); ctx.lineTo(0, 50); ctx.lineTo(22, 16); ctx.closePath();
      ctx.moveTo(0, -68); ctx.lineTo(0, 50);
      ctx.moveTo(-22, 16); ctx.lineTo(0, 22); ctx.lineTo(22, 16);
      ctx.stroke();

      // Crown star beacon.
      drawStarFlare(ctx, 0, -68, 22, [255, 224, 250], 0.98);
      ctx.restore();

      // Rising starlight sparks.
      for (const m of motes) {
        const py = 58 - ((t * m.sp + m.ph) % 1) * 135;
        const px = m.x * 0.42 + Math.sin(t + m.ph) * 6;
        const ma = Math.sin(((58 - py) / 135) * Math.PI) * 0.78;
        ctx.fillStyle = `rgba(${r3},${g3},${b3},${ma.toFixed(3)})`;
        ctx.beginPath(); ctx.arc(px, py, m.r, 0, TAU); ctx.fill();
      }
    } else if (spec.theme === 'relay') {
      // 3D rotating geodesic network globe with curved great-circle fiber arcs.
      const R = 48;
      const halo = ctx.createRadialGradient(0, 0, R * 0.5, 0, 0, R * 1.9);
      halo.addColorStop(0, `rgba(${r1},${g1},${b1},0.34)`);
      halo.addColorStop(0.55, `rgba(${r2},${g2},${b2},0.16)`);
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(0, 0, R * 1.9, 0, TAU); ctx.fill();

      // Outer polar relay ring.
      drawHalfRing(ctx, 84, 26, -0.32, false, `rgba(${r1},${g1},${b1},0.46)`, 1.15);

      const spin = t * 0.24;
      const project = (lat, lon, rScale = 1) => {
        const cl = Math.cos(lat), x0 = cl * Math.cos(lon + spin), y0 = Math.sin(lat), z0 = cl * Math.sin(lon + spin);
        const y1 = y0 * Math.cos(0.32) - z0 * Math.sin(0.32), z1 = y0 * Math.sin(0.32) + z0 * Math.cos(0.32);
        return { x: x0 * R * rScale, y: -y1 * R * rScale, z: z1 };
      };

      // Wireframe sphere interior fill.
      const gFill = ctx.createRadialGradient(-16, -16, 4, 0, 0, R);
      gFill.addColorStop(0, `rgba(${r1},${g1},${b1},0.32)`);
      gFill.addColorStop(0.6, `rgba(${r2},${g2},${b2},0.38)`);
      gFill.addColorStop(1, 'rgba(4,12,24,0.88)');
      ctx.fillStyle = gFill; ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fill();

      // Geodesic latitude/longitude curves.
      ctx.lineWidth = 0.7;
      for (const lat of [-0.95, -0.48, 0, 0.48, 0.95]) {
        ctx.beginPath();
        for (let i = 0; i <= 36; i++) {
          const p = project(lat, (i / 36) * TAU);
          ctx.strokeStyle = `rgba(${r1},${g1},${b1},0.22)`;
          i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y);
        }
        ctx.stroke();
      }
      for (let m = 0; m < 6; m++) {
        ctx.beginPath();
        for (let i = 0; i <= 24; i++) {
          const p = project(-Math.PI / 2 + (i / 24) * Math.PI, (m / 6) * TAU);
          i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y);
        }
        ctx.stroke();
      }
      ctx.strokeStyle = `rgba(${r3},${g3},${b3},0.62)`; ctx.lineWidth = 1.25;
      ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.stroke();

      // Projected relay nodes & curved elevated fiber links with traveling data packets.
      const pts = relayNodes.map(([lat, lon]) => project(lat, lon));
      relayEdges.forEach(([ai, bi], ei) => {
        const a = pts[ai], b = pts[bi];
        const depth = Math.max(0.18, ((a.z + b.z) * 0.5 + 1) * 0.5);
        const mx = (a.x + b.x) * 0.5, my = (a.y + b.y) * 0.5;
        const mLen = Math.hypot(mx, my) || 1;
        const cpx = mx + (mx / mLen) * 18, cpy = my + (my / mLen) * 18;
        ctx.strokeStyle = `rgba(${r3},${g3},${b3},${(depth * 0.56).toFixed(3)})`;
        ctx.lineWidth = 0.8 + depth * 0.55;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo(cpx, cpy, b.x, b.y); ctx.stroke();

        // Smooth packet gliding along the quadratic curve.
        const u = (t * 0.48 + ei * 0.27) % 1;
        const inv = 1 - u;
        const px = inv * inv * a.x + 2 * inv * u * cpx + u * u * b.x;
        const py = inv * inv * a.y + 2 * inv * u * cpy + u * u * b.y;
        ctx.fillStyle = `rgba(235,255,248,${(0.35 + depth * 0.65).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(px, py, 1.3 + depth * 0.9, 0, TAU); ctx.fill();
      });
      for (const p of pts) {
        const alpha = 0.28 + ((p.z + 1) * 0.5) * 0.72;
        if (p.z > 0.25) drawStarFlare(ctx, p.x, p.y, 5.5, spec.c3, alpha * 0.9);
        else {
          ctx.fillStyle = `rgba(${r3},${g3},${b3},${alpha.toFixed(3)})`;
          ctx.beginPath(); ctx.arc(p.x, p.y, 2.2, 0, TAU); ctx.fill();
        }
      }
      drawHalfRing(ctx, 84, 26, -0.32, true, `rgba(${r3},${g3},${b3},0.72)`, 1.35);
      drawTickRing(ctx, 88, 28, -0.32, 36, 2.8, spec.c3, 0.34);
    } else {
      // Golden celestial astrolabe & faceted octahedron vault seal (Microsoft SC-401).
      const aura = ctx.createRadialGradient(0, 0, 4, 0, 0, 96);
      aura.addColorStop(0, `rgba(${r3},${g3},${b3},0.72)`);
      aura.addColorStop(0.28, `rgba(${r1},${g1},${b1},0.34)`);
      aura.addColorStop(0.7, `rgba(${r2},${g2},${b2},0.12)`);
      aura.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = aura; ctx.beginPath(); ctx.arc(0, 0, 96, 0, TAU); ctx.fill();

      // Volumetric solar god-rays rotating softly behind the astrolabe.
      ctx.save(); ctx.rotate(t * 0.06);
      for (let i = 0; i < 8; i++) {
        ctx.save(); ctx.rotate((i / 8) * TAU);
        const ray = ctx.createLinearGradient(0, 0, 96, 0);
        ray.addColorStop(0, `rgba(${r3},${g3},${b3},0.22)`);
        ray.addColorStop(1, `rgba(${r1},${g1},${b1},0)`);
        ctx.fillStyle = ray;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 96, -0.09, 0.09); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      ctx.restore();

      const gimbals = [
        { rx: 86, ry: 28, rot: tilt + Math.sin(t * 0.25) * 0.08, lw: 1.4, col: `rgba(${r1},${g1},${b1},0.72)` },
        { rx: 68, ry: 22, rot: tilt + 0.85 + t * 0.12, lw: 1.7, col: `rgba(${r3},${g3},${b3},0.82)` },
        { rx: 52, ry: 52, rot: -t * 0.08, lw: 1.0, col: `rgba(${r3},${g3},${b3},0.46)` },
      ];
      // Back halves of gimbal rings.
      drawHalfRing(ctx, gimbals[0].rx, gimbals[0].ry, gimbals[0].rot, false, gimbals[0].col, gimbals[0].lw);
      drawHalfRing(ctx, gimbals[1].rx, gimbals[1].ry, gimbals[1].rot, false, gimbals[1].col, gimbals[1].lw, [18, 6]);
      ctx.save(); ctx.rotate(gimbals[2].rot);
      ctx.strokeStyle = gimbals[2].col; ctx.lineWidth = gimbals[2].lw;
      ctx.beginPath(); ctx.arc(0, 0, 52, 0, TAU); ctx.stroke();
      drawTickRing(ctx, 52, 52, 0, 32, 3.6, spec.c3, 0.42);
      ctx.restore();

      // Faceted golden shield-octahedron vault core.
      const bob = Math.sin(t * 0.85) * 2.5;
      ctx.save(); ctx.translate(0, bob);
      const pts = [[0, -34], [26, 0], [0, 34], [-26, 0]];
      const center = [0, -2];
      // Top-left facet (brightest champagne).
      ctx.beginPath(); ctx.moveTo(...pts[0]); ctx.lineTo(...pts[3]); ctx.lineTo(...center); ctx.closePath();
      ctx.fillStyle = '#fff5d6'; ctx.fill();
      // Top-right facet (warm gold).
      ctx.beginPath(); ctx.moveTo(...pts[0]); ctx.lineTo(...pts[1]); ctx.lineTo(...center); ctx.closePath();
      ctx.fillStyle = `rgb(${r1},${g1},${b1})`; ctx.fill();
      // Bottom-left facet (burnished amber).
      ctx.beginPath(); ctx.moveTo(...pts[3]); ctx.lineTo(...pts[2]); ctx.lineTo(...center); ctx.closePath();
      ctx.fillStyle = `rgb(${Math.round(r1 * 0.78)},${Math.round(g1 * 0.62)},${Math.round(b1 * 0.25)})`; ctx.fill();
      // Bottom-right facet (deep royal bronze-indigo).
      ctx.beginPath(); ctx.moveTo(...pts[1]); ctx.lineTo(...pts[2]); ctx.lineTo(...center); ctx.closePath();
      ctx.fillStyle = `rgb(${Math.round(r2 * 0.78)},${Math.round(g2 * 0.56)},${Math.round(b2 * 0.55)})`; ctx.fill();
      // Crisp gold wireframe outline & inner diamond seal.
      ctx.strokeStyle = 'rgba(255,248,220,0.92)'; ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(...pts[0]); ctx.lineTo(...pts[1]); ctx.lineTo(...pts[2]); ctx.lineTo(...pts[3]); ctx.closePath();
      ctx.moveTo(...pts[0]); ctx.lineTo(...pts[2]);
      ctx.moveTo(...pts[3]); ctx.lineTo(...center); ctx.lineTo(...pts[1]);
      ctx.stroke();
      drawStarFlare(ctx, 0, -2, 16, [255, 246, 206], 0.95);
      ctx.restore();

      // Front halves of gimbal rings + jewel markers.
      drawHalfRing(ctx, gimbals[0].rx, gimbals[0].ry, gimbals[0].rot, true, gimbals[0].col, gimbals[0].lw);
      drawHalfRing(ctx, gimbals[1].rx, gimbals[1].ry, gimbals[1].rot, true, gimbals[1].col, gimbals[1].lw, [18, 6]);
      drawTickRing(ctx, 90, 30, gimbals[0].rot, 44, 3.2, spec.c3, 0.36);

      // Drifting golden dust motes.
      for (const m of motes) {
        const px = m.x * 0.65 + Math.sin(t * 0.7 + m.ph) * 8;
        const py = 54 - ((t * m.sp * 0.6 + m.ph) % 1) * 116;
        const ma = Math.sin(((54 - py) / 116) * Math.PI) * 0.65;
        ctx.fillStyle = `rgba(${r3},${g3},${b3},${ma.toFixed(3)})`;
        ctx.beginPath(); ctx.arc(px, py, m.r * 0.85, 0, TAU); ctx.fill();
      }
    }

    // Front-half orbiting satellites.
    for (const tr of traffic) {
      const ang = tr.ang + t * tr.sp;
      if (Math.sin(ang) < 0) continue;
      const tx = Math.cos(ang) * W * tr.rx, ty = Math.sin(ang) * W * tr.ry;
      drawStarFlare(ctx, tx, ty, tr.r * 3.8, spec.c3, 0.9);
    }
    ctx.restore();

    // Smooth atmospheric bottom fade into card typography.
    const fade = ctx.createLinearGradient(0, H * 0.56, 0, H);
    fade.addColorStop(0, 'rgba(5,7,18,0)');
    fade.addColorStop(0.55, 'rgba(5,7,18,0.62)');
    fade.addColorStop(1, 'rgba(5,7,18,0.96)');
    ctx.fillStyle = fade; ctx.fillRect(0, H * 0.56, W, H * 0.44);
  }

  let raf = 0, last = 0, time = 0, visible = false, active = true;
  const drawAll = () => { for (const item of items) drawPlate(item, time); };
  function tick(now) {
    raf = 0;
    if (!active || !visible || document.hidden || reduced.matches) return;
    if (!last || now - last >= 33) {
      time += last ? Math.min((now - last) / 1000, 0.05) : 0.016;
      last = now;
      drawAll();
    }
    raf = requestAnimationFrame(tick);
  }
  const sync = () => {
    cancelAnimationFrame(raf); raf = 0; last = 0;
    if (!active) return;
    drawAll();
    if (visible && !document.hidden && !reduced.matches) raf = requestAnimationFrame(tick);
  };
  const observer = typeof IntersectionObserver === 'function' ? new IntersectionObserver(entries => {
    visible = entries.some(e => e.isIntersecting); sync();
  }, { threshold: 0 }) : null;
  if (observer) observer.observe(container); else visible = true;
  on(container, 'viewchange', () => { visible = !container.hidden; sync(); });
  on(document, 'visibilitychange', sync);
  on(reduced, 'change', sync);
  drawAll();
  cleanup(() => { active = false; cancelAnimationFrame(raf); observer?.disconnect(); });
}

function mountViews({one, on, cleanup}, openProject, escape) {
  const title = one('#work-title, #credentials-title');
  if (!title) return;
  const isWork = title.id === 'work-title';
  const labels = isWork ? ['Grid','Galaxy'] : ['Archive','Collection'];
  const hash = '#' + labels[1].toLowerCase();
  const header = document.createElement('div');
  header.className = 'explorer-heading';
  title.before(header);
  title.classList.remove('sr-only');
  header.append(title);
  const tabs = document.createElement('div');
  tabs.className = 'explorer-tabs';
  tabs.setAttribute('role','tablist');
  tabs.setAttribute('aria-label', title.textContent + ' view');
  header.append(tabs);
  const primary = isWork ? one('#projects') : document.createElement('div');
  if (!isWork) {
    header.after(primary);
    primary.id = 'document-archive';
    primary.append(one('.document-toolbar'), one('.document-track'), one('#document-status'), one('.document-endnote'));
  }
  const alternative = document.createElement('div');
  alternative.id = isWork ? 'project-galaxy' : 'certificate-collection';
  alternative.hidden = true;
  alternative.innerHTML = isWork ? galaxyMarkup(escape) : collectionMarkup(escape);
  primary.after(alternative);
  if (isWork) mountProjectGalaxy(alternative, { on, cleanup }, openProject, escape);
  else mountCosmicPlates(alternative, { cleanup, on });

  const panels = [primary,alternative];
  const buttons = panels.map((panel,i) => {
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.id = panel.id + '-tab';
    tab.textContent = labels[i];
    tab.setAttribute('role','tab');
    tab.setAttribute('aria-controls',panel.id);
    panel.setAttribute('role','tabpanel');
    panel.setAttribute('aria-labelledby',tab.id);
    tabs.append(tab);
    on(tab,'click',()=>select(i,true));
    return tab;
  });
  function select(index, updateUrl) {
    panels.forEach((panel,i) => {
      panel.hidden = i !== index;
      buttons[i].tabIndex = i === index ? 0 : -1;
      buttons[i].setAttribute('aria-selected',String(i === index));
    });
    alternative.dispatchEvent(new Event('viewchange'));
    if (updateUrl) history.replaceState(history.state,'',location.pathname + location.search + (index ? hash : ''));
  }
  on(tabs,'keydown',event=>{
    const index = buttons.indexOf(event.target);
    const target = {ArrowLeft:1-index, ArrowRight:1-index, Home:0, End:1}[event.key];
    if (target === undefined) return;
    event.preventDefault();
    select(target,true);
    buttons[target].focus();
  });
  const restore = () => select(Number(location.hash === hash),false);
  restore();
  on(window,'hashchange',restore);
}

// The seven signals form a closed trail. Keep the clues readable in any order.
const signals = [
  ['home','#universe-title','First light','A fishing line slips past the last planet. At its end, a tiny light blinks seven times.','Look where Evan tells his story.','/'],
  ['about','.about-story','The lighthouse','The light sweeps across an empty dock. Someone has carved tomorrow’s date into the wood.','Look up from the milestones.','/about.html'],
  ['experience','#journey-title','The crossing','Each step across the dock sounds a different note. The seventh rings out long after the others fade.','Follow the spiral between eight worlds.','/experience.html'],
  ['projects','.galactic-field','Low tide','At the heart of the spiral, a tide pulls back. A brass key turns slowly in the sand.','Check the sky above the certificates.','/projects.html#galaxy'],
  ['credentials','#credentials-title','The instrument','The key fits a small receiver. Its needle swings towards a frequency marked in pencil.','Search beneath the last post.','/credentials.html'],
  ['blog','#blog-posts','In the margin','A note in the margin reads “Listen at 107.3 MHz. The ocean remembers every cast.”','Find the star beside the study guide’s title.','/blog.html'],
  ['study-guide','#study-page-title','The return','There’s a tug on the line. A tiny blue planet breaks the surface, trailing a ribbon of stars.','Return to the place called My universe.','/blog/microsoft-information-security-administrator.html'],
];
const ledger = 'portfolio:signals:v1';
const found = new Set();
function readSignals() {
  try {
    const ids = JSON.parse(localStorage.getItem(ledger));
    if (Array.isArray(ids)) for (const [id] of signals) if (ids.includes(id)) found.add(id);
  } catch { /* The current tab still works with storage disabled. */ }
}

function mountSignal({one,own,on}) {
  const signal = signals.find(([id])=>id === document.body.dataset.page);
  if (!signal) return;
  const [id,anchor,title,story,clue] = signal;
  const host = one(anchor);
  if (!host) return;
  const star = document.createElement('button');
  star.type = 'button';
  star.className = 'lost-star';
  star.setAttribute('aria-label','Listen to a hidden star');
  star.setAttribute('aria-haspopup','dialog');
  if (host.matches('h1,h2,.galactic-field')) host.append(star);
  else host.after(star);
  star.classList.toggle('heard',found.has(id));
  const dialog = own(document.createElement('dialog'));
  dialog.className = 'transmission';
  dialog.setAttribute('aria-labelledby','transmission-title');
  dialog.innerHTML = `<button class="dialog-close" aria-label="Close transmission">×</button>
    <p class="signal-label">Signal ${signals.indexOf(signal)+1} / ${signals.length}</p>
    <h2 id="transmission-title">${title}</h2><p>${story}</p>
    <p class="signal-clue">${clue}</p><a href="/observatory.html">Enter the observatory ${arrowSVG('r')}</a>`;
  on(star,'click',()=>{
    readSignals();
    found.add(id);
    try {localStorage.setItem(ledger, JSON.stringify([...found]));} catch {}
    star.classList.add('heard');
    dialog.showModal();
  });
}

function mountObservatory({one,on}) {
  const chart = one('#signal-chart');
  if (chart) {
    one('#signal-total').textContent = found.size + ' of ' + signals.length + ' signals received';
    const coords = [[8,56],[21,26],[37,49],[46,79],[60,32],[78,48],[92,19]];
    chart.innerHTML = `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline points="${coords.join(' ')}"/></svg>`;
    signals.forEach(([id,,title,story,,path],i)=>{
      const link = document.createElement('a');
      link.href = path;
      link.className = 'lost-star' + (found.has(id) ? ' heard' : '');
      link.style.left = coords[i][0] + '%';
      link.style.top = coords[i][1] + '%';
      const message = found.has(id) ? title + ' · ' + story : signals[(i+signals.length-1)%signals.length][4];
      link.setAttribute('aria-label',message);
      link.innerHTML = `<span>0${i+1}</span>`;
      const reveal = () => {one('#signal-hint').textContent = message;};
      on(link,'focus',reveal);
      on(link,'pointerenter',reveal);
      chart.append(link);
    });
    if (found.size === signals.length) one('#signal-hint').textContent = 'All seven notes ring together. The receiver hums at 107.3 MHz.';
  }

  const dial = one('#receiver');
  if (dial) {
    const tune = () => {
      const value = Number(dial.value);
      const locked = value === 1073;
      one('#frequency').textContent = (value/10).toFixed(1) + ' MHz';
      one('#echo-wave').style.setProperty('--strength',1 - Math.min(0.82,Math.abs(value-1073)/50));
      one('#echo-story').hidden = !locked;
      one('#echo-hint').hidden = locked;
      if (locked) window.dispatchEvent(new Event('portfolio:starflight'));
    };
    one('#echo-ending').hidden = found.size !== signals.length;
    on(dial,'input',tune);
    tune();
  }
}

export function mountExploration(lifecycle,openProject,escape) {
  mountViews(lifecycle,openProject,escape);
  readSignals();
  mountSignal(lifecycle);
  mountObservatory(lifecycle);
}
