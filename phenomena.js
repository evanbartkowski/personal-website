// Independent rare celestial event scheduler & renderer.
// Only one extended event appears at a time, separated by calm, dark sky intervals.

const timings = {
  shower: [38, 105, 9],
  aurora: [64, 190, 26],
  eclipse: [165, 440, 41],
  alignment: [340, 780, 52],
};

// Full phenomenon catalog for the living universe engine.
export const PHENOMENA_SPEC = {
  'shooting-star':   { frequency: 'common',      minWait: 10,  maxWait: 26,  duration: 1.4 },
  comet:             { frequency: 'occasional',  minWait: 42,  maxWait: 120, duration: 10 },
  shower:            { frequency: 'occasional',  minWait: 55,  maxWait: 135, duration: 11 },
  transit:           { frequency: 'uncommon',    minWait: 95,  maxWait: 210, duration: 22 },
  sunrise:           { frequency: 'uncommon',    minWait: 120, maxWait: 260, duration: 26 },
  aurora:            { frequency: 'uncommon',    minWait: 85,  maxWait: 220, duration: 28 },
  starflight:        { frequency: 'rare',        minWait: 210, maxWait: 520, duration: 18 },
  eclipse:           { frequency: 'rare',        minWait: 175, maxWait: 420, duration: 40 },
  alignment:         { frequency: 'rare',        minWait: 300, maxWait: 680, duration: 50 },
  pulsar:            { frequency: 'very-rare',   minWait: 380, maxWait: 820, duration: 24 },
  supernova:         { frequency: 'very-rare',   minWait: 220, maxWait: 540, duration: 16 },
  'black-hole-lens': { frequency: 'exceptional', minWait: 620, maxWait: 1280, duration: 30 },
};

const EXTENDED_KEYS = ['shower', 'transit', 'sunrise', 'aurora', 'starflight', 'eclipse', 'alignment', 'pulsar', 'black-hole-lens'];
const TAU = Math.PI * 2;

function orb(c, x, y, r, color) {
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.fillStyle = color;
  c.fill();
}

function halo(c, x, y, r, rgb, peak = 0.85) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb},${peak})`);
  g.addColorStop(0.28, `rgba(${rgb},${peak * 0.30})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  orb(c, x, y, r, g);
}

function spikes(c, x, y, radius, rays, rgb, alpha) {
  c.save();
  c.translate(x, y);
  c.beginPath();
  for (let i = 0; i < rays * 2; i++) {
    const angle = -Math.PI / 2 + i * Math.PI / rays;
    const r = i % 2 ? radius * 0.05 : radius * (rays === 8 && i % 4 === 2 ? 0.55 : 1);
    const px = Math.cos(angle) * r, py = Math.sin(angle) * r;
    if (i) c.lineTo(px, py); else c.moveTo(px, py);
  }
  c.closePath();
  c.fillStyle = `rgba(${rgb},${alpha})`;
  c.fill();
  c.restore();
}

function renderAuroraFallback(c, p, w, h, seed) {
  c.save();
  c.globalCompositeOperation = 'screen';
  const ribbons = [
    { base: 0.31, rgb: ['82,216,184', '66,138,214'], alpha: 0.32, freq: 6.2 },
    { base: 0.37, rgb: ['74,186,204', '106,118,212'], alpha: 0.25, freq: 7.4 },
    { base: 0.26, rgb: ['92,204,174', '132,96,192'], alpha: 0.20, freq: 4.8 },
  ];
  for (let i = 0; i < ribbons.length; i++) {
    const rb = ribbons[i];
    const base = h * rb.base;
    const glow = c.createLinearGradient(0, base - h * 0.22, 0, base + h * 0.14);
    glow.addColorStop(0, `rgba(${rb.rgb[1]},0)`);
    glow.addColorStop(0.55, `rgba(${rb.rgb[1]},${rb.alpha * 0.45})`);
    glow.addColorStop(0.84, `rgba(${rb.rgb[0]},${rb.alpha})`);
    glow.addColorStop(1, `rgba(${rb.rgb[0]},0)`);
    c.fillStyle = glow;
    c.beginPath();
    c.moveTo(0, 0);
    for (let n = 0; n <= 90; n++) {
      const t = n / 90;
      const wave = 0.042 * Math.sin(seed * 6 + rb.freq * t + 5 * p + i * 0.5)
                 + 0.025 * Math.sin(15 * t - 6.5 * p + i)
                 + 0.014 * Math.sin(29 * t + p * 8.5);
      c.lineTo(t * w, base + h * wave);
    }
    c.lineTo(w, 0);
    c.closePath();
    c.fill();
  }
  c.restore();
}

export function renderAmbientAurora(c, time, w, h, seed, alpha, compact, cosmosGL) {
  if (alpha <= 0.002) return;
  c.save();
  c.globalAlpha = alpha;
  if (cosmosGL?.available) {
    const dh = Math.min(h * 0.42, 360);
    const ok = cosmosGL.renderTo(c, 'aurora', 0, 0, w, dh, {
      uTime: time * 1.65,
      uSeed: seed,
      uAlpha: Math.min(0.68, alpha * 2.35),
      uProgress: 0.5,
    }, { maxDim: compact ? 320 : 520, dprCap: compact ? 0.65 : 0.85 });
    if (ok) { c.restore(); return; }
  }
  renderAuroraFallback(c, (time * 0.08) % 1, w, h * 0.72, seed);
  c.restore();
}

export function renderPassage(c, kind, p, w, h, seed, compact, extras = null) {
  const unit = Math.min(w, h);
  const x = w * (0.16 + 0.68 * seed);
  const y = h * (0.14 + 0.16 * seed);

  // A migrating school leaves two fine ribbons in each wake.
  if (kind === 'starflight') {
    const course = t => h * (0.25 + seed * 0.2 + 0.084 * Math.sin(t * TAU));
    for (let i = 0; i < (compact ? 5 : 9); i++) {
      const t = 1.54 * p - 0.11 - Math.ceil(i / 2) * 0.058;
      const scale = unit * (i ? 0.009 : 0.016);
      const offset = unit * ((i % 2 ? 1 : -1) * Math.ceil(i/2) * 0.033 + 0.009 * Math.sin(22*t+i));
      const a = t * w, b = course(t) + offset;
      const tint = i % 3 ? '143,221,255' : '255,219,150';
      halo(c, a, b, scale * 4, tint, 0.65);
      const trail = c.createLinearGradient(a - w*0.16, b, a, b);
      trail.addColorStop(0, 'rgba('+tint+',0)');
      trail.addColorStop(1, 'rgba('+tint+',0.9)');
      c.strokeStyle = trail;
      c.lineWidth = 1.1;
      for (const side of [-1,1]) {
        c.beginPath();
        for (let k=0; k<=24; k++) {
          const u = t - k/150;
          c.lineTo(w*u,course(u)+offset+scale*side*Math.sin(k*0.42+p*42)*k/19);
        }
        c.stroke();
        const fin = side*scale*(1.1+0.6*Math.sin(54*p+i));
        c.beginPath();
        c.moveTo(a+scale,b);
        c.quadraticCurveTo(a,b,a-scale, b+fin);
        c.quadraticCurveTo(a-scale*0.4,b,a-scale,b);
        c.fillStyle = 'rgba('+tint+',0.84)';
        c.fill();
      }
      orb(c,a,b,scale*0.22,'white');
    }
    return;
  }

  if (kind === 'shower') {
    const count = compact ? 8 : 16;
    for (let i = 0; i < count; i++) {
      const stagger = compact ? 0.12 : 0.058;
      const t = (p - i * stagger) * 7.2;
      if (t < 0 || t > 1) continue;
      const speedScale = 0.78 + ((i * 37) % 10) * 0.05;
      const angle = 0.62 + ((i * 17) % 5 - 2) * 0.03;
      const a = w * ((seed + i * 0.381) % 1 + 0.08 - 0.25 * t * speedScale);
      const b = h * (0.02 + ((i * 0.617) % 1) * 0.44 + 0.24 * t * speedScale * Math.tan(angle) * 0.85);
      const tailLen = unit * (0.12 + ((i * 19) % 7) * 0.016);
      const alpha = Math.sin(Math.PI * t);
      const tx = a + Math.cos(angle) * tailLen;
      const ty = b - Math.sin(angle) * tailLen;

      // Soft ionized wake glow + incandescent emerald-to-gold tapered plasma core.
      const wake = c.createLinearGradient(a, b, tx, ty);
      wake.addColorStop(0, `rgba(182,255,222,${alpha * 0.34})`);
      wake.addColorStop(0.22, `rgba(255,212,148,${alpha * 0.18})`);
      wake.addColorStop(1, 'rgba(132,183,255,0)');
      c.strokeStyle = wake;
      c.lineWidth = i % 3 === 0 ? 4.2 : 2.8;
      c.lineCap = 'round';
      c.beginPath(); c.moveTo(a, b); c.lineTo(tx, ty); c.stroke();

      const tail = c.createLinearGradient(a, b, tx, ty);
      tail.addColorStop(0, `rgba(255,252,240,${alpha * 0.96})`);
      tail.addColorStop(0.18, `rgba(186,246,220,${alpha * 0.68})`);
      tail.addColorStop(0.45, `rgba(255,204,132,${alpha * 0.34})`);
      tail.addColorStop(1, 'rgba(132,183,255,0)');
      c.strokeStyle = tail;
      c.lineWidth = i % 3 === 0 ? 1.55 : 1.05;
      c.beginPath(); c.moveTo(a, b); c.lineTo(tx, ty); c.stroke();

      // Ablation micro-fragment sparks trailing along the wake.
      for (let s = 1; s <= 3; s++) {
        const sf = s * 0.18 + ((i * 13) % 7) * 0.02;
        const sx = a + (tx - a) * sf + Math.sin(i * 3.1 + s * 4.2) * 2.2;
        const sy = b + (ty - b) * sf + Math.cos(i * 2.7 + s * 3.8) * 1.8;
        orb(c, sx, sy, 0.7, `rgba(255,232,190,${alpha * (1 - sf) * 0.55})`);
      }
      halo(c, a, b, i % 3 === 0 ? 9 : 6, '220,250,240', alpha * 0.62);
      orb(c, a, b, i % 3 === 0 ? 1.45 : 1.05, `rgba(255,254,248,${alpha * 0.98})`);
    }
    return;
  }

  if (kind === 'aurora') {
    const gl = extras?.cosmosGL;
    if (gl?.available) {
      const dw = w;
      const dh = Math.min(h * 0.64, 580);
      const ok = gl.renderTo(c, 'aurora', 0, 0, dw, dh, {
        uTime: extras.time ?? p * 28,
        uSeed: seed,
        uAlpha: Math.min(1, c.globalAlpha * 2.4),
        uProgress: p,
      }, { maxDim: compact ? 520 : 860, dprCap: compact ? 0.85 : 1.1, bloom: 0.62, bloomThresh: 0.56, exposure: 1.24 });
      if (ok) return;
    }
    renderAuroraFallback(c, p, w, h, seed);
    return;
  }

  if (kind === 'eclipse') {
    const gl = extras?.cosmosGL;
    const isLunar = seed > 0.58;
    if (gl?.available) {
      const size = Math.min(unit * 0.62, compact ? 320 : 540);
      const ok = gl.renderTo(c, 'eclipse', x - size / 2, y - size / 2, size, size, {
        uTime: extras?.time ?? p * 40,
        uSeed: seed,
        uAlpha: Math.min(1, c.globalAlpha * 1.4),
        uProgress: p,
        uMode: isLunar ? 1 : 0,
      }, { maxDim: compact ? 320 : 540, dprCap: 1.1, bloom: isLunar ? 0.45 : 0.95, bloomThresh: 0.68, exposure: 1.15 });
      if (ok) return;
    }
    const r = unit * 0.048;
    if (isLunar) {
      const moonHalo = c.createRadialGradient(x, y, r * 0.6, x, y, r * 3.8);
      moonHalo.addColorStop(0, 'rgba(194,96,62,.28)');
      moonHalo.addColorStop(0.45, 'rgba(132,68,54,.08)');
      moonHalo.addColorStop(1, 'rgba(92,48,40,0)');
      orb(c, x, y, r * 3.8, moonHalo);
      const surf = c.createRadialGradient(x - r * 0.35, y - r * 0.3, r * 0.1, x, y, r * 1.05);
      surf.addColorStop(0, '#c87e5a');
      surf.addColorStop(0.55, '#86422d');
      surf.addColorStop(1, '#31140f');
      orb(c, x, y, r, surf);
      const sx = x + r * (p - 0.5) * 3.6;
      const umbra = c.createRadialGradient(sx, y, r * 0.4, sx, y, r * 1.35);
      umbra.addColorStop(0, 'rgba(12,6,6,.82)');
      umbra.addColorStop(0.7, 'rgba(42,16,12,.58)');
      umbra.addColorStop(1, 'rgba(42,16,12,0)');
      orb(c, sx, y, r * 1.35, umbra);
    } else {
      halo(c, x, y, r * 5.6, '248,206,154', 0.56);
      halo(c, x, y, r * 2.35, '255,236,204', 0.46);
      orb(c, x, y, r, '#fff2d2');
      const prevAlpha = c.globalAlpha;
      c.globalAlpha = 1;
      const ox = x + r * (p - 0.5) * 4.8;
      orb(c, ox, y + r * 0.06, r * 1.03, '#010205');
      c.globalAlpha = prevAlpha;
      const edge = Math.abs(Math.abs(p - 0.5) - 0.14);
      if (edge < 0.09) {
        const glint = (1 - edge / 0.09) * 0.9;
        const gx = x + (p < 0.5 ? r : -r) * 0.95;
        halo(c, gx, y - r * 0.18, r * 0.58, '255,248,224', glint);
      }
    }
    return;
  }

  if (kind === 'alignment') {
    const worlds = [
      { r: 0.011, lit: '#d2dee8', mid: '#6e8196', dark: '#0c121a', ring: false },
      { r: 0.021, lit: '#e2b892', mid: '#8e6244', dark: '#140c08', ring: false },
      { r: 0.036, lit: '#c9d7e0', mid: '#5f798c', dark: '#091119', ring: true },
      { r: 0.019, lit: '#b5d6f5', mid: '#486c96', dark: '#070f1d', ring: false },
      { r: 0.010, lit: '#cfd5dc', mid: '#6b727a', dark: '#0c0e12', ring: false },
    ];
    for (let i = -2; i <= 2; i++) {
      const spec = worlds[i + 2];
      const u = w * (0.5 + i * 0.145);
      const v = h * (0.29 - i * 0.048 + 0.07 * Math.sin(i * 1.9 + seed) * Math.cos(Math.PI * p));
      const radius = unit * spec.r;
      halo(c, u, v, radius * 2.1, '162,192,232', 0.25);
      if (spec.ring) {
        c.save(); c.translate(u, v); c.rotate(-0.34);
        c.beginPath(); c.ellipse(0, 0, radius * 2.1, radius * 0.44, 0, Math.PI, TAU);
        c.strokeStyle = 'rgba(202,192,168,.42)'; c.lineWidth = Math.max(1.2, radius * 0.18); c.stroke();
        c.restore();
      }
      const g = c.createRadialGradient(u - radius * 0.65, v - radius * 0.62, 0, u, v, radius * 1.24);
      g.addColorStop(0, spec.lit); g.addColorStop(0.42, spec.mid); g.addColorStop(0.84, spec.dark);
      orb(c, u, v, radius, g);
      if (spec.ring) {
        c.save(); c.translate(u, v); c.rotate(-0.34);
        c.beginPath(); c.ellipse(0, 0, radius * 2.1, radius * 0.44, 0, 0, Math.PI);
        c.strokeStyle = 'rgba(216,204,180,.55)'; c.lineWidth = Math.max(1.2, radius * 0.18); c.stroke();
        c.restore();
      }
    }
    return;
  }

  if (kind === 'transit') {
    const hostR = unit * 0.044;
    const host = c.createRadialGradient(x - hostR * 0.22, y - hostR * 0.22, hostR * 0.08, x, y, hostR);
    host.addColorStop(0, '#fff4cf');
    host.addColorStop(0.5, '#e8bc72');
    host.addColorStop(1, '#9d6224');
    halo(c, x, y, hostR * 3.2, '248,196,120', 0.38);
    orb(c, x, y, hostR, host);
    const transitR = hostR * 0.21;
    const tx = x + (p - 0.5) * hostR * 3.8;
    const ty = y + Math.sin(p * Math.PI) * hostR * 0.12 - hostR * 0.08;
    orb(c, tx, ty, transitR, '#02040a');
    // Subtle backlit atmospheric ring if silhouetted inside the star.
    if (Math.hypot(tx - x, ty - y) < hostR * 1.05) {
      c.beginPath(); c.arc(tx, ty, transitR + 0.6, 0, TAU);
      c.strokeStyle = 'rgba(255,214,158,.55)'; c.lineWidth = 0.85; c.stroke();
    }
    return;
  }

  if (kind === 'sunrise') {
    const gl = extras?.cosmosGL;
    if (gl?.available) {
      const dw = w;
      const dh = h;
      const ok = gl.renderTo(c, 'sunrise', 0, 0, dw, dh, {
        uTime: extras.time ?? p * 26,
        uSeed: seed,
        uAlpha: Math.min(1, c.globalAlpha * 1.45),
        uProgress: p,
      }, { maxDim: compact ? 520 : 880, dprCap: compact ? 0.85 : 1.0, bloom: 1.05, bloomThresh: 0.65, exposure: 1.12 });
      if (ok) return;
    }
    const pr = unit * 0.28;
    const px = w * 0.12;
    const py = h * 0.54;
    const riseAngle = -0.14 + (p - 0.5) * 0.18;
    const sx = px + Math.cos(riseAngle) * pr * (0.98 + p * 0.08);
    const sy = py + Math.sin(riseAngle) * pr * (0.98 + p * 0.08);
    const atmo = c.createRadialGradient(sx, sy, pr * 0.05, px, py, pr * 1.18);
    atmo.addColorStop(0, 'rgba(220,240,255,.55)');
    atmo.addColorStop(0.32, 'rgba(82,150,234,.28)');
    atmo.addColorStop(1, 'rgba(32,76,164,0)');
    orb(c, px, py, pr * 1.18, atmo);
    const prevAlpha = c.globalAlpha;
    c.globalAlpha = 1;
    orb(c, px, py, pr, '#010205');
    c.globalAlpha = prevAlpha;
    halo(c, sx, sy, pr * 0.42, '232,244,255', 0.85);
    return;
  }

  if (kind === 'pulsar') {
    const px = w * (0.22 + 0.56 * seed);
    const py = h * (0.20 + 0.34 * seed);
    const spin = (extras?.time ?? p * 24) * 3.2;
    const tilt = Math.sin(spin * 0.35) * 0.22 - 0.48;
    const pulse = 0.55 + 0.45 * Math.pow(Math.max(0, Math.cos(spin)), 4);
    const beamLen = unit * (compact ? 0.30 : 0.44);
    c.save(); c.translate(px, py); c.rotate(tilt);
    for (const dir of [-1, 1]) {
      // Soft multi-layer relativistic synchrotron jets with feathered edges.
      for (const [spread, alphaScale, rgb] of [[0.048, 0.16, '106,168,242'], [0.022, 0.34, '156,212,255'], [0.008, 0.72, '220,242,255']]) {
        const len = beamLen * (spread < 0.01 ? 0.86 : 1.0);
        c.save();
        c.scale(1, spread * unit / 40);
        const bg = c.createRadialGradient(len * 0.18 * dir, 0, 2, len * 0.32 * dir, 0, len * 0.72);
        bg.addColorStop(0, `rgba(${rgb},${alphaScale * pulse})`);
        bg.addColorStop(0.55, `rgba(${rgb},${alphaScale * pulse * 0.28})`);
        bg.addColorStop(1, `rgba(${rgb},0)`);
        orb(c, len * 0.32 * dir, 0, len * 0.72, bg);
        c.restore();
      }
      // Subtle energetic synchrotron particles drifting outward along each jet.
      for (let k = 0; k < 6; k++) {
        const flow = ((p * 2.2 + k / 6 + seed) % 1);
        const pxj = dir * (10 + flow * beamLen * 0.78);
        const pyj = Math.sin(k * 2.3 + flow * 6) * (3 + flow * 7);
        orb(c, pxj, pyj, 0.8 + (1 - flow) * 0.7, `rgba(198,232,255,${Math.sin(flow * Math.PI) * 0.55 * pulse})`);
      }
    }
    // Delicate synchrotron nebula shell.
    const shell = c.createRadialGradient(0, 0, unit * 0.02, 0, 0, unit * 0.09);
    shell.addColorStop(0, 'rgba(196,226,255,.18)');
    shell.addColorStop(0.6, 'rgba(124,168,226,.06)');
    shell.addColorStop(1, 'rgba(124,168,226,0)');
    orb(c, 0, 0, unit * 0.09, shell);
    spikes(c, 0, 0, unit * (0.04 + pulse * 0.03), 4, '220,238,255', 0.72);
    orb(c, 0, 0, 2.6, '#f2f7ff');
    c.restore();
    return;
  }

  if (kind === 'black-hole-lens') {
    const gl = extras?.cosmosGL;
    const size = Math.min(unit * 0.62, compact ? 320 : 560);
    const lx = w * (0.30 + 0.40 * seed);
    const ly = h * (0.34 + 0.24 * seed);
    if (gl?.available) {
      const ok = gl.renderTo(c, 'blackHole', lx - size / 2, ly - size / 2, size, size, {
        uTime: extras?.time ?? p * 30,
        uSeed: seed,
        uAlpha: Math.min(1, c.globalAlpha * 1.45),
        uTilt: 0.21,
        uRoll: -0.24,
      }, { maxDim: compact ? 320 : 560, dprCap: 1.15, bloom: 1.08, bloomThresh: 0.55, exposure: 1.24 });
      if (ok) return;
    }
    // Canvas2D fallback Einstein ring + shadow.
    const r = size * 0.16;
    halo(c, lx, ly, r * 3.6, '232,174,104', 0.4);
    c.save(); c.translate(lx, ly); c.rotate(-0.26);
    c.beginPath(); c.ellipse(0, 0, r * 2.8, r * 0.52, 0, 0, TAU);
    c.strokeStyle = 'rgba(246,196,124,.52)'; c.lineWidth = r * 0.24; c.stroke();
    orb(c, 0, 0, r, '#000');
    c.beginPath(); c.arc(0, 0, r * 1.09, 0, TAU);
    c.strokeStyle = 'rgba(255,232,188,.68)'; c.lineWidth = 1.4; c.stroke();
    c.restore();
  }
}

export function createPassages(random) {
  let current;
  const next = {};
  function schedule(name, time) {
    const [min, max] = timings[name];
    next[name] = time + min + random() * (max - min);
  }
  for (const name of Object.keys(timings)) schedule(name, 0);
  return (ctx, time, width, height, compact, exploring, extras = null) => {
    if (!current) {
      const name = Object.keys(next).find(key => time >= next[key]);
      if (!name) return '';
      current = { name, start: time, duration: timings[name][2] * (0.84 + 0.32 * random()), seed: random() };
    }
    const { name, start, duration, seed } = current;
    const p = (time - start) / duration;
    if (p >= 1) { schedule(name, time); current = null; return ''; }
    ctx.save();
    ctx.globalAlpha = Math.sin(Math.PI * p) ** 2 * (exploring ? 0.9 : name === 'shower' ? 0.67 : 0.36);
    renderPassage(ctx, name, p, width, height, seed, compact, extras ? { ...extras, time } : null);
    ctx.restore();
    return name;
  };
}

// Extended event scheduler for the living universe engine.
// Includes randomized quiet cooldowns between major events and preview override for QA inspection.
export function createUniverseEvents(random) {
  let current = null;
  let cooldownUntil = 0;
  const next = {};
  function schedule(name, time) {
    const spec = PHENOMENA_SPEC[name];
    next[name] = time + spec.minWait + random() * (spec.maxWait - spec.minWait);
  }
  for (const name of EXTENDED_KEYS) schedule(name, 0);

  return function stepEvents(ctx, time, width, height, compact, cosmosGL = null, override = null) {
    if (override && override.name && override.name !== 'shooting-star' && override.name !== 'comet' && override.name !== 'supernova' && override.name !== 'ancient-probe') {
      const p = Math.max(0.05, Math.min(0.95, Number(override.progress) || 0.5));
      ctx.save();
      ctx.globalAlpha = override.name === 'shower' ? 0.92 : override.name === 'aurora' ? 0.78 : override.name === 'sunrise' ? 0.94 : 0.90;
      renderPassage(ctx, override.name, p, width, height, override.seed ?? 0.37, compact, { cosmosGL, time });
      ctx.restore();
      return override.name;
    }
    if (!current) {
      if (time < cooldownUntil) return '';
      const name = EXTENDED_KEYS.find(key => time >= next[key]);
      if (!name) return '';
      const spec = PHENOMENA_SPEC[name];
      current = { name, start: time, duration: spec.duration * (0.85 + 0.3 * random()), seed: random() };
    }
    const { name, start, duration, seed } = current;
    const p = (time - start) / duration;
    if (p >= 1) {
      schedule(name, time);
      cooldownUntil = time + 14 + random() * 28;
      current = null;
      return '';
    }
    const env = Math.sin(Math.PI * p) ** 2;
    const peak = name === 'shower' ? 0.72 : name === 'aurora' ? 0.38 : name === 'black-hole-lens' ? 0.74 : name === 'sunrise' ? 0.68 : 0.52;
    ctx.save();
    ctx.globalAlpha = env * peak;
    renderPassage(ctx, name, p, width, height, seed, compact, { cosmosGL, time });
    ctx.restore();
    return name;
  };
}
