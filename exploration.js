import { projects } from './content.js';
import { credentialDocuments } from './credential-data.js';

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
    if (p.url) links.push(`<a class="galaxy-action-primary" href="${escape(p.url)}" target="_blank" rel="noopener noreferrer">${escape(p.linkLabel || 'Visit site')} &#8599;</a>`);
    if (p.github || (p.url && p.url.includes('github.com'))) {
      if (!p.url?.includes('github.com') && p.github) links.push(`<a class="galaxy-action" href="${escape(p.github)}" target="_blank" rel="noopener noreferrer">GitHub &#8599;</a>`);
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
        <span class="card-painting" aria-hidden="true"><canvas class="cosmic-plate-canvas" data-cosmic-plate="${doc.id}" width="360" height="290"></canvas></span>
        <span class="plate-number" aria-hidden="true">${['I','II','III','IV','V','VI'][i]}</span>
        <span class="plate-issuer">${escape(doc.issuer)}</span>
        <span class="plate-name">${escape(name)}</span>
        <time datetime="${doc.date}">${escape(doc.dateLabel)}</time>
      </button>
      <div class="plate-actions">
        <button type="button" data-collectible="${doc.id}" aria-haspopup="dialog" aria-label="View details for ${escape(doc.title)}">Details</button>
        <a href="${escape(url)}" target="_blank" rel="noopener noreferrer">${doc.verification ? 'Verify' : 'Certificate PDF'} ↗</a>
      </div>
    </article>`;
  }).join('');
}

// High-quality procedural moving space art for each certification plate:
// drifting emission nebulae, glowing megastructure rings, orbital civilizations & twinkling stars.
function mountCosmicPlates(container, { cleanup, on }) {
  const canvases = [...container.querySelectorAll('.cosmic-plate-canvas')];
  if (!canvases.length) return;
  const TAU = Math.PI * 2;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const items = canvases.map((canvas, idx) => {
    const ctx = canvas.getContext('2d');
    const id = canvas.dataset.cosmicPlate;
    const spec = plates[id] || plates['security-plus'];
    let seed = (idx + 1) * 919;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    const stars = Array.from({ length: 48 }, () => ({
      x: rnd(), y: rnd(), r: 0.45 + rnd() ** 2 * 1.45, sp: 0.7 + rnd() * 2.1, ph: rnd() * TAU,
      col: rnd() > 0.35 ? spec.c3 : spec.c1,
    }));
    const clouds = Array.from({ length: 7 }, (_, k) => ({
      x: 0.14 + rnd() * 0.72, y: 0.16 + rnd() * 0.62, r: 0.24 + rnd() * 0.26,
      sp: 0.08 + rnd() * 0.14, ph: rnd() * TAU, rgb: k % 2 ? spec.c2 : spec.c1, a: 0.16 + rnd() * 0.18,
    }));
    const traffic = Array.from({ length: 8 }, (_, k) => ({
      ang: (k / 8) * TAU + rnd() * 0.5, sp: (k % 2 ? 0.35 : -0.28) * (0.7 + rnd() * 0.5),
      rx: 0.22 + rnd() * 0.12, ry: 0.07 + rnd() * 0.05, r: 1.0 + rnd() * 1.1,
    }));
    return { canvas, ctx, spec, stars, clouds, traffic, phase: idx * 1.37 };
  });

  function drawPlate(item, t) {
    const { canvas, ctx, spec, stars, clouds, traffic, phase } = item;
    if (!ctx) return;
    const w = canvas.width, h = canvas.height;
    const cx = w * 0.5, cy = h * 0.50;
    const [r1, g1, b1] = spec.c1, [r2, g2, b2] = spec.c2, [r3, g3, b3] = spec.c3;

    // Deep cosmic backdrop gradient.
    const bg = ctx.createRadialGradient(cx, cy * 0.85, 12, cx, cy, w * 0.76);
    bg.addColorStop(0, `rgb(${Math.round(r2 * 0.36)},${Math.round(g2 * 0.34)},${Math.round(b2 * 0.44)})`);
    bg.addColorStop(0.55, `rgb(${Math.round(r2 * 0.14)},${Math.round(g2 * 0.12)},${Math.round(b2 * 0.24)})`);
    bg.addColorStop(1, '#04060f');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);

    // Drifting glowing nebula billows.
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const c of clouds) {
      const x = w * (c.x + Math.sin(t * c.sp + c.ph) * 0.05);
      const y = h * (c.y + Math.cos(t * c.sp * 0.8 + c.ph) * 0.04);
      const rad = w * c.r * (0.94 + Math.sin(t * 0.45 + c.ph) * 0.07);
      const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
      const [cr, cg, cb] = c.rgb;
      g.addColorStop(0, `rgba(${cr},${cg},${cb},${(c.a * 1.15).toFixed(3)})`);
      g.addColorStop(0.45, `rgba(${cr},${cg},${cb},${(c.a * 0.42).toFixed(3)})`);
      g.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rad, 0, TAU); ctx.fill();
    }
    ctx.restore();

    // Twinkling multi-toned starfield.
    for (const s of stars) {
      const alpha = 0.28 + 0.68 * ((Math.sin(t * s.sp + s.ph) + 1) * 0.5) ** 1.4;
      const [sr, sg, sb] = s.col;
      ctx.fillStyle = `rgba(${sr},${sg},${sb},${alpha.toFixed(3)})`;
      ctx.beginPath(); ctx.arc(s.x * w, s.y * h, s.r, 0, TAU); ctx.fill();
    }

    // Distinct orbital civilization / megastructure centerpiece per credential.
    ctx.save();
    ctx.translate(cx, cy);
    const tilt = -0.28 + Math.sin(t * 0.14 + phase) * 0.05;
    if (spec.theme === 'fortress') {
      // Rotating hexagonal orbital defense ring around a burning core.
      const core = ctx.createRadialGradient(0, 0, 2, 0, 0, 56);
      core.addColorStop(0, `rgba(${r3},${g3},${b3},.92)`);
      core.addColorStop(0.35, `rgba(${r1},${g1},${b1},.46)`);
      core.addColorStop(1, `rgba(${r1},${g1},${b1},0)`);
      ctx.fillStyle = core; ctx.beginPath(); ctx.arc(0, 0, 56, 0, TAU); ctx.fill();
      ctx.rotate(t * 0.16);
      for (const [rad, sides, lw, a] of [[44, 6, 1.5, 0.85], [64, 6, 1.0, 0.45], [82, 12, 0.7, 0.28]]) {
        ctx.beginPath();
        for (let i = 0; i <= sides; i++) {
          const ang = (i / sides) * TAU;
          i ? ctx.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad) : ctx.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
        }
        ctx.strokeStyle = `rgba(${r3},${g3},${b3},${a})`; ctx.lineWidth = lw; ctx.stroke();
      }
    } else if (spec.theme === 'citadel') {
      // Ring-world megastructure with sweeping cyan-violet analyst sensor beams.
      ctx.rotate(tilt);
      const beam = ctx.createLinearGradient(-120, 0, 120, 0);
      beam.addColorStop(0, `rgba(${r1},${g1},${b1},0)`);
      beam.addColorStop(0.5, `rgba(${r3},${g3},${b3},.36)`);
      beam.addColorStop(1, `rgba(${r1},${g1},${b1},0)`);
      ctx.fillStyle = beam;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 118, t * 0.42, t * 0.42 + 0.34); ctx.closePath(); ctx.fill();
      for (let i = 0; i < 3; i++) {
        const rr = 48 + i * 24;
        ctx.strokeStyle = i === 1 ? `rgba(${r3},${g3},${b3},.78)` : `rgba(${r1},${g1},${b1},.42)`;
        ctx.lineWidth = i === 1 ? 2.2 : 1.0;
        ctx.beginPath(); ctx.ellipse(0, 0, rr, rr * 0.34, i * 0.14, 0, TAU); ctx.stroke();
      }
      ctx.fillStyle = '#090d1f'; ctx.beginPath(); ctx.arc(0, 0, 26, 0, TAU); ctx.fill();
      ctx.strokeStyle = `rgba(${r3},${g3},${b3},.9)`; ctx.lineWidth = 1.6; ctx.stroke();
    } else if (spec.theme === 'dyson') {
      // Luminous turquoise-sapphire cloud planet + rotating orbital Dyson arches.
      const planet = ctx.createRadialGradient(-10, -10, 4, 0, 0, 36);
      planet.addColorStop(0, `rgba(${r3},${g3},${b3},.95)`);
      planet.addColorStop(0.45, `rgba(${r1},${g1},${b1},.86)`);
      planet.addColorStop(1, `rgba(${r2},${g2},${b2},.28)`);
      ctx.fillStyle = planet; ctx.beginPath(); ctx.arc(0, 0, 35, 0, TAU); ctx.fill();
      ctx.rotate(tilt);
      for (let k = 0; k < 3; k++) {
        ctx.save(); ctx.rotate(t * (0.14 + k * 0.08) * (k % 2 ? -1 : 1) + k * 0.65);
        ctx.strokeStyle = `rgba(${r3},${g3},${b3},${0.78 - k * 0.18})`; ctx.lineWidth = 1.6 - k * 0.3;
        ctx.setLineDash([18, 9, 5, 9]);
        ctx.beginPath(); ctx.ellipse(0, 0, 56 + k * 17, 19 + k * 8, 0, 0, TAU); ctx.stroke();
        ctx.restore();
      }
    } else if (spec.theme === 'spire') {
      // Iridescent rose-violet nebula with radiant star-citadel spire + pulsing warp rings.
      for (let k = 0; k < 3; k++) {
        const pulse = ((t * 0.25 + k / 3) % 1);
        ctx.strokeStyle = `rgba(${r3},${g3},${b3},${((1 - pulse) * 0.55).toFixed(3)})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.ellipse(0, 6, 20 + pulse * 86, 8 + pulse * 30, -0.1, 0, TAU); ctx.stroke();
      }
      const spire = ctx.createLinearGradient(0, -68, 0, 56);
      spire.addColorStop(0, `rgba(${r3},${g3},${b3},.95)`);
      spire.addColorStop(0.5, `rgba(${r1},${g1},${b1},.85)`);
      spire.addColorStop(1, `rgba(${r2},${g2},${b2},.25)`);
      ctx.fillStyle = spire;
      ctx.beginPath(); ctx.moveTo(0, -66); ctx.lineTo(13, 8); ctx.lineTo(0, 52); ctx.lineTo(-13, 8); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = `rgba(255,255,255,.8)`; ctx.lineWidth = 0.9; ctx.stroke();
    } else if (spec.theme === 'relay') {
      // Emerald orbital relay constellation with pulsing laser transmissions.
      const nodes = Array.from({ length: 7 }, (_, i) => {
        const ang = (i / 7) * TAU + t * 0.14;
        const dist = i === 0 ? 0 : 46 + (i % 2) * 28;
        return [Math.cos(ang) * dist, Math.sin(ang) * dist * 0.62];
      });
      ctx.strokeStyle = `rgba(${r1},${g1},${b1},.42)`; ctx.lineWidth = 1.1;
      for (let i = 1; i < nodes.length; i++) {
        ctx.beginPath(); ctx.moveTo(nodes[0][0], nodes[0][1]); ctx.lineTo(nodes[i][0], nodes[i][1]); ctx.stroke();
        const nxt = nodes[(i % (nodes.length - 1)) + 1];
        ctx.beginPath(); ctx.moveTo(nodes[i][0], nodes[i][1]); ctx.lineTo(nxt[0], nxt[1]); ctx.stroke();
        // Traveling data packet pulse.
        const f = ((t * 0.6 + i * 0.19) % 1);
        ctx.fillStyle = `rgba(${r3},${g3},${b3},.95)`;
        ctx.beginPath(); ctx.arc(nodes[0][0] + (nodes[i][0] - nodes[0][0]) * f, nodes[0][1] + (nodes[i][1] - nodes[0][1]) * f, 1.9, 0, TAU); ctx.fill();
      }
      for (const [nx, ny] of nodes) {
        ctx.fillStyle = `rgba(${r3},${g3},${b3},.98)`;
        ctx.beginPath(); ctx.arc(nx, ny, 3.2, 0, TAU); ctx.fill();
      }
    } else {
      // Golden ringed orbital archive vault with sweeping solar dust rays.
      const aura = ctx.createRadialGradient(0, 0, 4, 0, 0, 82);
      aura.addColorStop(0, `rgba(${r3},${g3},${b3},.86)`);
      aura.addColorStop(0.32, `rgba(${r1},${g1},${b1},.42)`);
      aura.addColorStop(1, `rgba(${r1},${g1},${b1},0)`);
      ctx.fillStyle = aura; ctx.beginPath(); ctx.arc(0, 0, 82, 0, TAU); ctx.fill();
      ctx.rotate(tilt);
      for (let i = 0; i < 3; i++) {
        ctx.strokeStyle = `rgba(${r3},${g3},${b3},${0.80 - i * 0.2})`;
        ctx.lineWidth = 1.9 - i * 0.4;
        ctx.beginPath(); ctx.ellipse(0, 0, 44 + i * 20, 15 + i * 7, 0, 0, TAU); ctx.stroke();
      }
      ctx.save(); ctx.rotate(t * 0.24);
      ctx.fillStyle = `rgba(${r3},${g3},${b3},.95)`;
      ctx.fillRect(-10, -24, 20, 48);
      ctx.fillStyle = '#120d26';
      ctx.fillRect(-5, -18, 10, 36);
      ctx.restore();
    }

    // Orbiting city-ship / satellite lights gliding around each civilization.
    for (const tr of traffic) {
      const ang = tr.ang + t * tr.sp;
      const tx = Math.cos(ang) * w * tr.rx;
      const ty = Math.sin(ang) * w * tr.ry;
      ctx.fillStyle = `rgba(${r3},${g3},${b3},.92)`;
      ctx.beginPath(); ctx.arc(tx, ty, tr.r, 0, TAU); ctx.fill();
    }
    ctx.restore();

    // Soft bottom vignette merging into card typography.
    const fade = ctx.createLinearGradient(0, h * 0.56, 0, h);
    fade.addColorStop(0, 'rgba(5,7,18,0)');
    fade.addColorStop(1, 'rgba(5,7,18,0.88)');
    ctx.fillStyle = fade; ctx.fillRect(0, h * 0.56, w, h * 0.44);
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
    <p class="signal-clue">${clue}</p><a href="/observatory.html">Enter the observatory →</a>`;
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
