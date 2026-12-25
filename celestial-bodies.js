// High-resolution procedural Canvas2D astronomical assets.
// Used as animated overlay layers paired with WebGL shaders and as a full,
// dignified visual fallback whenever WebGL is unavailable or context-lost.

export const TAU = Math.PI * 2;

export function seeded(initial) {
  let seed = initial % 2147483647;
  if (seed <= 0) seed += 2147483646;
  return () => {
    seed = seed * 16807 % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

export function circle(context, x, y, radius, fill) {
  context.beginPath();
  context.arc(x, y, radius, 0, TAU);
  context.fillStyle = fill;
  context.fill();
}

export function diffraction(ctx, x, y, radius, rays, color, alpha) {
  if (alpha <= 0.004 || radius <= 0.5) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.lineCap = 'round';
  const count = Math.min(rays, 6);
  for (let i = 0; i < count; i++) {
    const angle = -Math.PI / 2 + i * TAU / count + 0.16;
    const len = radius * (count === 6 ? (i % 2 ? 0.78 : 1.0) : (i % 2 ? 0.68 : 1.0));
    const ex = Math.cos(angle) * len;
    const ey = Math.sin(angle) * len;
    const grad = ctx.createLinearGradient(0, 0, ex, ey);
    grad.addColorStop(0, `rgba(${color},${Math.min(1, alpha * 0.92)})`);
    grad.addColorStop(0.28, `rgba(${color},${alpha * 0.34})`);
    grad.addColorStop(1, `rgba(${color},0)`);
    ctx.strokeStyle = grad;
    ctx.lineWidth = Math.max(0.55, Math.min(1.25, radius * 0.055));
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(ex, ey);
    ctx.stroke();
  }
  const core = ctx.createRadialGradient(0, 0, 0, 0, 0, Math.max(1.8, radius * 0.28));
  core.addColorStop(0, `rgba(255,255,255,${Math.min(1, alpha * 0.95)})`);
  core.addColorStop(0.35, `rgba(${color},${alpha * 0.32})`);
  core.addColorStop(1, `rgba(${color},0)`);
  circle(ctx, 0, 0, Math.max(1.8, radius * 0.28), core);
  ctx.restore();
}

function sprite(size, paint) {
  const image = document.createElement('canvas');
  image.width = image.height = size * 2;
  const context = image.getContext('2d');
  if (!context) return null;
  context.translate(size, size);
  paint(context, size);
  return image;
}

function sunSprite() {
  return sprite(220, ctx => {
    const halo = ctx.createRadialGradient(0, 0, 48, 0, 0, 206);
    halo.addColorStop(0, 'rgba(255,196,94,.42)');
    halo.addColorStop(0.18, 'rgba(246,122,42,.22)');
    halo.addColorStop(0.45, 'rgba(220,76,26,.07)');
    halo.addColorStop(1, 'rgba(214,68,20,0)');
    circle(ctx, 0, 0, 208, halo);
    for (const [angle, size, reach] of [[0.35, 0.9, 36], [2.42, 1.05, 44], [4.75, 0.72, 30]]) {
      ctx.save(); ctx.rotate(angle);
      const flare = ctx.createRadialGradient(72, 0, 2, 74 + reach * .4, 0, reach * size);
      flare.addColorStop(0, 'rgba(255,196,94,.46)');
      flare.addColorStop(0.45, 'rgba(248,96,28,.24)');
      flare.addColorStop(1, 'rgba(210,42,10,0)');
      ctx.scale(1.2, 0.55);
      circle(ctx, 64 + reach * .32, 0, reach * size, flare);
      ctx.restore();
    }
    const surface = ctx.createRadialGradient(-24, -22, 4, 0, 0, 72);
    surface.addColorStop(0, '#fff7cf');
    surface.addColorStop(0.28, '#fce195');
    surface.addColorStop(0.64, '#eeb84b');
    surface.addColorStop(0.9, '#b87024');
    surface.addColorStop(1, '#783b12');
    circle(ctx, 0, 0, 68, surface);
    ctx.save(); ctx.beginPath(); ctx.arc(0, 0, 67, 0, TAU); ctx.clip();
    const random = seeded(914);
    for (let i = 0; i < 1200; i++) {
      const x = random() * 136 - 68, y = random() * 136 - 68;
      circle(ctx, x, y, 0.35 + random() * 1.4, `rgba(${random() > 0.58 ? '255,244,194' : '110,58,11'},${0.04 + random() * 0.13})`);
    }
    for (const [sx, sy, sr] of [[-18, 12, 3.4], [22, -9, 2.2], [-4, -26, 2.8]]) {
      circle(ctx, sx, sy, sr, 'rgba(92,42,10,.32)');
    }
    ctx.restore();
    ctx.beginPath(); ctx.arc(0, 0, 68, 0, TAU); ctx.strokeStyle = 'rgba(255,214,132,.55)'; ctx.lineWidth = 0.85; ctx.stroke();
  });
}

function galaxySprite(seed, layer = 'stars') {
  const image = sprite(185, ctx => {
    const random = seeded(seed + 946);
    function armPath(arm, offset = 0, start = 10) {
      ctx.beginPath();
      for (let radius = start; radius <= 142; radius += 1.5) {
        const angle = arm * TAU / 2 + radius * 0.036 + offset;
        const x = Math.cos(angle) * radius, y = Math.sin(angle) * radius;
        radius === start ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
    }
    ctx.lineCap = 'round';
    if (layer === 'gas') {
      const halo = ctx.createRadialGradient(0, 0, 10, 0, 0, 158);
      halo.addColorStop(0, 'rgba(176,108,255,.26)');
      halo.addColorStop(0.42, 'rgba(116,58,204,.11)');
      halo.addColorStop(1, 'rgba(62,28,136,0)');
      circle(ctx, 0, 0, 158, halo);
      for (let arm = 0; arm < 2; arm++) for (const [width, alpha] of [[24, 0.055], [13, 0.085], [5, 0.12]]) {
        armPath(arm); ctx.lineWidth = width; ctx.strokeStyle = `rgba(${arm === 1 ? '184,96,246' : '138,76,242'},${alpha})`; ctx.stroke();
      }
      for (let arm = 0; arm < 2; arm++) for (let index = 0; index < 18; index++) {
        const radius = 20 + random() * 118, angle = arm * TAU / 2 + radius * 0.036 + (random() - 0.5) * 0.2;
        const x = Math.cos(angle) * radius, y = Math.sin(angle) * radius, size = 5 + random() * 9;
        const cloud = ctx.createRadialGradient(x, y, 0, x, y, size);
        cloud.addColorStop(0, `rgba(${index % 3 ? '168,94,255' : '220,148,255'},.16)`);
        cloud.addColorStop(1, 'rgba(92,38,186,0)');
        circle(ctx, x, y, size, cloud);
      }
      return;
    }
    if (layer === 'dust') {
      for (let arm = 0; arm < 2; arm++) for (const [width, alpha] of [[4.8, 0.24], [1.8, 0.44]]) {
        armPath(arm, 0.06, 22); ctx.lineWidth = width; ctx.strokeStyle = `rgba(6,2,18,${alpha})`; ctx.stroke();
      }
      return;
    }
    if (layer === 'core') {
      ctx.save(); ctx.scale(0.46, 1.55);
      const core = ctx.createRadialGradient(0, 0, 0, 0, 0, 48);
      core.addColorStop(0, 'rgba(255,252,255,.98)');
      core.addColorStop(0.18, 'rgba(228,194,255,.68)');
      core.addColorStop(0.48, 'rgba(148,72,248,.24)');
      core.addColorStop(1, 'rgba(98,38,196,0)');
      circle(ctx, 0, 0, 48, core);
      ctx.restore();
      return;
    }
    if (layer === 'clusters') {
      for (let arm = 0; arm < 2; arm++) for (let index = 0; index < 22; index++) {
        const radius = 24 + random() * 112, angle = arm * TAU / 2 + radius * 0.036 + (random() - 0.5) * 0.24;
        const x = Math.cos(angle) * radius, y = Math.sin(angle) * radius, size = 2.4 + random() * 4.5;
        const cluster = ctx.createRadialGradient(x, y, 0, x, y, size);
        cluster.addColorStop(0, `rgba(${index % 4 ? '212,162,255' : '244,174,244'},.28)`);
        cluster.addColorStop(0.32, 'rgba(148,88,242,.12)');
        cluster.addColorStop(1, 'rgba(104,48,196,0)');
        circle(ctx, x, y, size, cluster);
        circle(ctx, x, y, 0.35 + random() * 0.5, 'rgba(246,238,255,.78)');
      }
      return;
    }
    for (let arm = 0; arm < 2; arm++) for (let index = 0; index < 520; index++) {
      const radius = 8 + Math.pow(random(), 0.72) * 130, angle = arm * TAU / 2 + radius * 0.036 + (random() - 0.5) * 0.38;
      const x = Math.cos(angle) * radius, y = Math.sin(angle) * radius;
      circle(ctx, x, y, 0.28 + random() * 0.95, `rgba(${radius < 34 ? '248,236,255' : index % 6 ? '186,132,255' : '236,162,248'},${(0.18 + random() * 0.40) * (1 - radius / 178)})`);
    }
  });
  if (image) image.dataset.celestialTexture = layer === 'stars' ? 'spiral-galaxy' : `galaxy-${layer}`;
  return image;
}

function stellarHaloSprite(texture = 'stellar-bloom') {
  const image = sprite(100, ctx => {
    const light = ctx.createRadialGradient(0, 0, 0, 0, 0, 96);
    light.addColorStop(0, 'rgba(208,220,255,.18)');
    light.addColorStop(0.14, 'rgba(164,178,236,.10)');
    light.addColorStop(0.48, 'rgba(108,118,186,.024)');
    light.addColorStop(1, 'rgba(108,118,186,0)');
    circle(ctx, 0, 0, 96, light);
  });
  if (image) image.dataset.celestialTexture = texture;
  return image;
}

function planetSprite(seed = 1643, layer = 'complete', variant = 'gas') {
  return sprite(170, ctx => {
    const random = seeded(seed);
    if (layer !== 'foreground') {
      const atmosphere = ctx.createRadialGradient(0, 0, 52, 0, 0, 74);
      const glowRgb = variant === 'rocky' ? '186,144,104' : variant === 'icy' ? '146,196,232' : '152,193,223';
      atmosphere.addColorStop(0, `rgba(${glowRgb},.12)`);
      atmosphere.addColorStop(0.32, `rgba(${glowRgb},.038)`);
      atmosphere.addColorStop(1, `rgba(${glowRgb},0)`);
      circle(ctx, 0, 0, 74, atmosphere);
    }
    function rings(front) {
      if (variant === 'rocky') return;
      ctx.save(); ctx.rotate(-0.4);
      const step = variant === 'icy' ? 1.8 : 1.25;
      for (let radius = 74; radius <= 126; radius += step) {
        if (radius > 99 && radius < 105) continue;
        const alpha = (variant === 'icy' ? 0.08 : 0.12) + random() * (variant === 'icy' ? 0.09 : 0.17);
        const rgb = variant === 'icy' ? '176,204,224' : (radius < 92 ? '178,185,190' : '204,188,154');
        ctx.strokeStyle = `rgba(${rgb},${front ? alpha : alpha * 0.56})`;
        ctx.lineWidth = radius > 111 ? 0.7 : 1;
        ctx.beginPath(); ctx.ellipse(0, 0, radius, radius * 0.25, 0, front ? 0 : Math.PI, front ? Math.PI : TAU); ctx.stroke();
      }
      ctx.restore();
    }
    if (layer === 'foreground') { rings(true); return; }
    rings(false);
    const surface = ctx.createRadialGradient(-25, -26, 0, 13, 14, 82);
    if (variant === 'icy') {
      surface.addColorStop(0, '#c6d6e4'); surface.addColorStop(0.3, '#89a3b8'); surface.addColorStop(0.6, '#405a72'); surface.addColorStop(0.84, '#182838'); surface.addColorStop(1, '#04080e');
    } else if (variant === 'rocky') {
      surface.addColorStop(0, '#b99d80'); surface.addColorStop(0.28, '#8a684e'); surface.addColorStop(0.6, '#4b372c'); surface.addColorStop(0.84, '#201816'); surface.addColorStop(1, '#070607');
    } else {
      surface.addColorStop(0, '#8ba0ad'); surface.addColorStop(0.25, '#536f81'); surface.addColorStop(0.55, '#293f51'); surface.addColorStop(0.8, '#132333'); surface.addColorStop(1, '#03070b');
    }
    circle(ctx, 0, 0, 59, surface);
    ctx.save(); ctx.beginPath(); ctx.arc(0, 0, 59, 0, TAU); ctx.clip(); ctx.rotate(-0.18);
    if (variant === 'gas') {
      for (let row = -61; row < 64; row += 1.7) {
        const phase = random() * TAU;
        ctx.beginPath();
        for (let x = -72; x <= 72; x += 4) {
          const y = row + Math.sin(x * 0.045 + phase) * 1.5 + Math.cos(x * 0.11 + phase) * 0.5;
          if (x === -72) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = `rgba(${random() > 0.64 ? '183,159,115' : random() > 0.5 ? '151,187,209' : '8,19,31'},${0.08 + random() * 0.16})`;
        ctx.lineWidth = 0.8 + random() * 1.8; ctx.stroke();
      }
      ctx.save(); ctx.translate(20, 13); ctx.rotate(-0.12);
      const storm = ctx.createRadialGradient(0, 0, 1, 0, 0, 9.5);
      storm.addColorStop(0, 'rgba(182,152,104,.40)'); storm.addColorStop(0.5, 'rgba(108,121,133,.18)'); storm.addColorStop(1, 'rgba(108,121,133,0)');
      ctx.scale(1, 0.42); circle(ctx, 0, 0, 10, storm); ctx.restore();
    } else if (variant === 'icy') {
      for (let crack = 0; crack < 26; crack++) {
        ctx.beginPath();
        const a = random() * TAU, x0 = Math.cos(a) * random() * 48, y0 = Math.sin(a) * random() * 48;
        ctx.moveTo(x0, y0);
        ctx.quadraticCurveTo(x0 + (random() - 0.5) * 44, y0 + (random() - 0.5) * 44, x0 + (random() - 0.5) * 76, y0 + (random() - 0.5) * 76);
        ctx.strokeStyle = `rgba(${crack % 3 ? '210,228,242' : '128,112,104'},${0.08 + random() * 0.16})`;
        ctx.lineWidth = 0.5 + random() * 0.9; ctx.stroke();
      }
    } else {
      for (let c = 0; c < 48; c++) {
        const cx = random() * 108 - 54, cy = random() * 108 - 54, cr = 1.5 + random() * 6.5;
        circle(ctx, cx, cy, cr, `rgba(42,30,24,${0.12 + random() * 0.16})`);
      }
    }
    if (layer !== 'surface') {
      const night = ctx.createLinearGradient(-42, -20, 52, 12);
      night.addColorStop(0, 'rgba(0,0,0,0)'); night.addColorStop(0.48, 'rgba(0,0,0,.08)');
      night.addColorStop(0.76, 'rgba(0,0,0,.72)'); night.addColorStop(1, 'rgba(0,0,0,.96)');
      ctx.fillStyle = night; ctx.fillRect(-65, -65, 130, 130);
    }
    ctx.restore();
    ctx.beginPath(); ctx.arc(0, 0, 59, Math.PI * 0.8, Math.PI * 1.79);
    ctx.lineWidth = 0.85; ctx.strokeStyle = variant === 'rocky' ? 'rgba(218,176,136,.36)' : 'rgba(171,205,228,.42)'; ctx.stroke();
    if (layer !== 'surface') rings(true);
  });
}

function planetCloudSprite(seed) {
  const image = sprite(72, ctx => {
    const random = seeded(seed + 984);
    for (let row = -57; row <= 57; row += 4.5) {
      const phase = random() * TAU;
      ctx.beginPath();
      for (let x = -95; x <= 95; x += 3) {
        const y = row + Math.sin(x / 144 * TAU * 2 + phase) * 2.2 + Math.sin(x / 144 * TAU * 3 - phase) * 0.65;
        x === -95 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.strokeStyle = `rgba(${random() > 0.5 ? '183,204,216' : '167,160,141'},${0.05 + random() * 0.1})`;
      ctx.lineWidth = 1.5 + random() * 2.2; ctx.stroke();
    }
    for (const [x, y, r] of [[18, 12, 8], [-38, -25, 5], [55, 39, 7]]) {
      ctx.save(); ctx.translate(x, y); ctx.scale(1, 0.39);
      for (let arc = 0; arc < 3; arc++) {
        ctx.beginPath(); ctx.ellipse(0, 0, r + arc * 2, r * 0.5 + arc * 0.8, 0.12, arc * 0.8, Math.PI * 1.7 + arc * 0.8);
        ctx.strokeStyle = `rgba(207,189,155,${0.17 - arc * 0.04})`; ctx.lineWidth = 0.85; ctx.stroke();
      }
      ctx.restore();
    }
  });
  if (image) image.dataset.celestialTexture = 'planet-clouds';
  return image;
}

function planetShadowSprite() {
  return sprite(72, ctx => {
    ctx.beginPath(); ctx.arc(0, 0, 59, 0, TAU); ctx.clip();
    const night = ctx.createLinearGradient(-42, -20, 52, 12);
    night.addColorStop(0, 'rgba(0,0,0,0)'); night.addColorStop(0.48, 'rgba(0,0,0,.08)');
    night.addColorStop(0.76, 'rgba(0,0,0,.72)'); night.addColorStop(1, 'rgba(0,0,0,.96)');
    ctx.fillStyle = night; ctx.fillRect(-65, -65, 130, 130);
  });
}

function accretionFlowSprite(seed, inner = 28, outer = 105, texture = 'accretion-flow') {
  const image = sprite(128, ctx => {
    const random = seeded(seed);
    for (let index = 0; index < 44; index++) {
      const radius = inner + random() * (outer - inner), angle = random() * TAU;
      ctx.beginPath(); ctx.arc(0, 0, radius, angle, angle + 0.09 + random() * 0.25);
      ctx.strokeStyle = `rgba(${index % 4 ? '222,191,141' : '194,217,230'},${0.1 + random() * 0.22})`;
      ctx.lineWidth = 0.5 + random() * 0.9; ctx.stroke();
    }
  });
  if (image) image.dataset.celestialTexture = texture;
  return image;
}

function quasarSprite() {
  return sprite(220, ctx => {
    const halo = ctx.createRadialGradient(0, 0, 4, 0, 0, 96);
    halo.addColorStop(0, 'rgba(255,212,126,.34)');
    halo.addColorStop(0.32, 'rgba(224,96,34,.18)');
    halo.addColorStop(1, 'rgba(120,24,10,0)');
    circle(ctx, 0, 0, 96, halo);
    ctx.save(); ctx.rotate(-0.56);
    const jet = ctx.createLinearGradient(0, -108, 0, 108);
    jet.addColorStop(0, 'rgba(120,204,255,0)');
    jet.addColorStop(0.34, 'rgba(156,222,255,.32)');
    jet.addColorStop(0.5, 'rgba(242,250,255,.78)');
    jet.addColorStop(0.66, 'rgba(156,222,255,.32)');
    jet.addColorStop(1, 'rgba(120,204,255,0)');
    ctx.strokeStyle = jet; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.moveTo(0, -108); ctx.lineTo(0, 108); ctx.stroke();
    ctx.strokeStyle = 'rgba(244,252,255,.68)'; ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.moveTo(0, -96); ctx.lineTo(0, 96); ctx.stroke();
    for (let radius = 14; radius < 72; radius += 2.2) {
      const f = (radius - 14) / 58;
      ctx.beginPath(); ctx.ellipse(0, 0, radius, radius * 0.28, 0, 0, TAU);
      ctx.strokeStyle = f < 0.42 ? `rgba(255,198,92,${(1 - f) * 0.46})` : `rgba(218,74,28,${(1 - f) * 0.36})`;
      ctx.lineWidth = 1.7; ctx.stroke();
    }
    const core = ctx.createRadialGradient(0, 0, 0, 0, 0, 16);
    core.addColorStop(0, '#fffdf4'); core.addColorStop(0.45, 'rgba(255,212,118,.88)'); core.addColorStop(1, 'rgba(255,140,42,0)');
    circle(ctx, 0, 0, 16, core);
    ctx.restore();
  });
}

function plasmaMoonSprite() {
  return sprite(220, ctx => {
    const aura = ctx.createRadialGradient(0, 0, 14, 0, 0, 98);
    aura.addColorStop(0, 'rgba(255,124,48,.34)');
    aura.addColorStop(0.48, 'rgba(84,168,255,.16)');
    aura.addColorStop(1, 'rgba(24,72,168,0)');
    circle(ctx, 0, 0, 98, aura);
    ctx.save(); ctx.rotate(-0.26);
    for (let r = 34; r < 86; r += 3.2) {
      const f = (r - 34) / 52;
      ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.36, 0, 0, TAU);
      ctx.strokeStyle = f < 0.5 ? `rgba(255,134,54,${(1 - f) * 0.45})` : `rgba(98,196,255,${(1 - f * 0.6) * 0.38})`;
      ctx.lineWidth = 1.5; ctx.stroke();
    }
    const orb = ctx.createRadialGradient(0, -10, 2, 0, 0, 26);
    orb.addColorStop(0, '#fff6cc'); orb.addColorStop(0.36, '#ff942e'); orb.addColorStop(0.82, '#aa2408'); orb.addColorStop(1, '#4e0a04');
    circle(ctx, 0, 0, 26, orb);
    ctx.restore();
  });
}

function alienShipSprite() {
  return sprite(110, ctx => {
    const glow = ctx.createRadialGradient(0, 2, 2, 0, 2, 42);
    glow.addColorStop(0, 'rgba(132,248,228,.34)');
    glow.addColorStop(0.5, 'rgba(72,196,238,.12)');
    glow.addColorStop(1, 'rgba(56,148,224,0)');
    circle(ctx, 0, 2, 42, glow);
    // Sleek saucer hull + dome canopy.
    ctx.beginPath();
    ctx.ellipse(0, 2, 24, 6.2, 0, 0, TAU);
    const hull = ctx.createLinearGradient(0, -4, 0, 8);
    hull.addColorStop(0, '#628098'); hull.addColorStop(0.5, '#1e2c3a'); hull.addColorStop(1, '#091018');
    ctx.fillStyle = hull; ctx.fill();
    ctx.strokeStyle = 'rgba(148,238,232,.48)'; ctx.lineWidth = 0.85; ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, -1.5, 9.5, 6.8, 0, Math.PI, TAU);
    const dome = ctx.createRadialGradient(-2, -4, 1, 0, -2, 10);
    dome.addColorStop(0, 'rgba(210,255,248,.85)'); dome.addColorStop(1, 'rgba(42,102,134,.45)');
    ctx.fillStyle = dome; ctx.fill();
    // Subtle glowing perimeter beacon lights.
    for (const lx of [-15, -7.5, 0, 7.5, 15]) {
      circle(ctx, lx, 3.2 + (1 - Math.abs(lx) / 18) * 1.4, 1.35, 'rgba(156,255,232,.92)');
    }
    // Soft underside propulsion shimmer.
    const beam = ctx.createLinearGradient(0, 7, 0, 24);
    beam.addColorStop(0, 'rgba(132,250,236,.36)'); beam.addColorStop(1, 'rgba(132,250,236,0)');
    ctx.fillStyle = beam;
    ctx.beginPath(); ctx.moveTo(-6, 7); ctx.lineTo(6, 7); ctx.lineTo(11, 24); ctx.lineTo(-11, 24); ctx.closePath(); ctx.fill();
  });
}

function nebulaSprite(seed, layer = 0) {
  const image = sprite(240, ctx => {
    const random = seeded(seed + layer * 1193);
    const gasColors = ['56,96,154', '88,136,184', '42,74,126'];
    const dustColors = ['148,92,58', '114,68,46', '178,122,74'];
    const colors = layer === 1 ? dustColors : gasColors;
    for (let index = 0; index < (layer === 1 ? 42 : 52); index++) {
      const progress = index / 51, angle = progress * 4.2 + layer * 0.9;
      const x = (progress - 0.5) * 305 + Math.sin(angle * 2) * 29;
      const y = Math.sin(angle) * 54 + Math.cos(progress * 9) * 18 + (layer === 1 ? 14 : -10);
      const radius = layer === 1 ? 18 + random() * 34 : 30 + random() * 58;
      const gradient = ctx.createRadialGradient(x, y, radius * 0.04, x, y, radius);
      const color = colors[(Math.floor(progress * 5) + layer) % colors.length];
      gradient.addColorStop(0, `rgba(${color},${layer === 1 ? 0.05 + random() * 0.065 : 0.036 + random() * 0.055})`);
      gradient.addColorStop(0.45, `rgba(${color},${layer === 1 ? 0.024 : 0.016})`);
      gradient.addColorStop(1, `rgba(${color},0)`);
      circle(ctx, x, y, radius, gradient);
    }
    for (let strand = 0; strand < 22; strand++) {
      ctx.beginPath();
      const start = -178 + random() * 24, phase = random() * TAU;
      for (let x = start; x < 175; x += 4) {
        const y = Math.sin(x * 0.018 + layer * 0.9) * 48 + Math.sin(x * 0.055 + phase) * 8 + strand * 2.1 - 19;
        x === start ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.strokeStyle = `rgba(${colors[(strand + layer) % 3]},${0.035 + random() * 0.045})`;
      ctx.lineWidth = 0.5 + random() * 1.15; ctx.stroke();
    }
    ctx.globalCompositeOperation = 'destination-out';
    for (let index = 0; index < 5; index++) {
      ctx.beginPath(); ctx.moveTo(-205, -42 + index * 21);
      ctx.bezierCurveTo(-60, 88 - index * 23, 40, -72 + index * 24, 209, 17 + index * 15);
      ctx.strokeStyle = 'rgba(0,0,0,.44)'; ctx.lineWidth = 3 + index * 3; ctx.stroke();
    }
  });
  if (image) image.dataset.celestialTexture = layer === 1 ? 'nebula-filaments' : 'nebula-cloud';
  return image;
}

function blackHoleSprite() {
  return sprite(170, ctx => {
    const glow = ctx.createRadialGradient(0, 0, 12, 0, 0, 124);
    glow.addColorStop(0, 'rgba(240,191,112,.06)');
    glow.addColorStop(0.28, 'rgba(217,148,61,.035)');
    glow.addColorStop(1, 'rgba(217,148,61,0)');
    circle(ctx, 0, 0, 124, glow);
    ctx.save(); ctx.rotate(-0.29);
    const random = seeded(602);
    for (let radius = 32; radius < 110; radius += 1.2) {
      ctx.beginPath(); ctx.ellipse(0, 0, radius, radius * 0.21, 0, 0, TAU);
      ctx.lineWidth = 0.65 + random() * 0.7;
      ctx.strokeStyle = `rgba(226,${156 + Math.round(random() * 48)},${88 + Math.round(random() * 34)},${(1 - (radius - 32) / 86) * (0.12 + random() * 0.15)})`;
      ctx.stroke();
    }
    circle(ctx, 0, 0, 23, '#000');
    for (let index = 0; index < 3; index++) {
      ctx.beginPath(); ctx.ellipse(0, -1, 24 + index * 1.4, 29 + index * 0.9, 0, Math.PI * 0.9, TAU + 0.2);
      ctx.strokeStyle = `rgba(255,223,164,${0.54 - index * 0.15})`;
      ctx.lineWidth = index === 0 ? 1.15 : 0.7; ctx.stroke();
    }
    const streak = ctx.createLinearGradient(-112, 0, 112, 0);
    streak.addColorStop(0, 'rgba(242,201,142,0)');
    streak.addColorStop(0.36, 'rgba(242,201,142,.24)');
    streak.addColorStop(0.5, 'rgba(255,239,196,.48)');
    streak.addColorStop(0.7, 'rgba(242,201,142,.16)');
    streak.addColorStop(1, 'rgba(242,201,142,0)');
    ctx.beginPath(); ctx.ellipse(0, 8, 108, 14, 0, 0, Math.PI);
    ctx.strokeStyle = streak; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.restore();
  });
}

function supernovaSprite() {
  return sprite(176, ctx => {
    const random = seeded(8116);
    // Layered expanding shells: cool O-III cyan-teal inner tendrils & warm H-alpha copper-ochre outer arcs.
    for (let index = 0; index < 128; index++) {
      const angle = index / 128 * TAU;
      const innerShell = index % 3 === 0;
      const baseR = innerShell ? 24 + random() * 26 : 44 + random() * 34;
      ctx.beginPath();
      ctx.moveTo(Math.cos(angle) * baseR * 0.72, Math.sin(angle) * baseR * 0.66);
      ctx.quadraticCurveTo(
        Math.cos(angle + 0.14) * baseR, Math.sin(angle + 0.14) * baseR * 0.90,
        Math.cos(angle + 0.24) * (baseR + 14), Math.sin(angle + 0.24) * (baseR + 14) * 0.84
      );
      const col = innerShell ? '118,192,226' : (index % 2 === 0 ? '214,148,96' : '168,144,198');
      ctx.strokeStyle = `rgba(${col},${(innerShell ? 0.06 : 0.042) + random() * 0.12})`;
      ctx.lineWidth = (innerShell ? 0.45 : 0.35) + random() * 0.75;
      ctx.stroke();
    }
    const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, 102);
    halo.addColorStop(0, 'rgba(220,238,255,.28)');
    halo.addColorStop(0.08, 'rgba(176,214,248,.11)');
    halo.addColorStop(0.35, 'rgba(196,154,126,.024)');
    halo.addColorStop(1, 'rgba(168,144,198,0)');
    circle(ctx, 0, 0, 102, halo);
    // Compact hot white-dwarf core left behind by the remnant.
    diffraction(ctx, 0, 0, 44, 4, '232,244,255', 0.38);
    diffraction(ctx, 0, 0, 17, 8, '255,250,238', 0.48);
    circle(ctx, 0, 0, 2.7, '#d8ebff');
    circle(ctx, -0.3, -0.3, 1.0, '#ffffff');
  });
}

function ancientProbeSprite() {
  const image = sprite(56, ctx => {
    ctx.save();
    ctx.rotate(-0.34);
    // Magnetometer truss boom extending into deep space.
    ctx.strokeStyle = 'rgba(148,162,176,0.52)';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(42, 0);
    ctx.moveTo(8, -2); ctx.lineTo(8, 2);
    ctx.moveTo(16, -1.6); ctx.lineTo(16, 1.6);
    ctx.moveTo(24, -1.2); ctx.lineTo(24, 1.2);
    ctx.moveTo(32, -0.9); ctx.lineTo(32, 0.9);
    ctx.stroke();
    // RTG power boom opposite the dish.
    ctx.strokeStyle = 'rgba(116,126,136,0.68)';
    ctx.lineWidth = 2.1;
    ctx.beginPath(); ctx.moveTo(-4, 2); ctx.lineTo(-22, 10); ctx.stroke();
    // Octagonal spacecraft bus.
    ctx.fillStyle = '#3a4650';
    ctx.strokeStyle = 'rgba(202,216,226,0.45)';
    ctx.lineWidth = 0.6;
    ctx.beginPath(); ctx.rect(-6, -5, 11, 10); ctx.fill(); ctx.stroke();
    // Parabolic high-gain dish catching distant starlight.
    const dish = ctx.createLinearGradient(-14, -12, 4, 8);
    dish.addColorStop(0, '#c8d6e2');
    dish.addColorStop(0.45, '#6d7e8c');
    dish.addColorStop(1, '#121a22');
    ctx.fillStyle = dish;
    ctx.beginPath();
    ctx.ellipse(-4, -3, 13, 6.2, -0.2, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(226,236,244,0.55)';
    ctx.lineWidth = 0.6;
    ctx.stroke();
    // Feed horn & faint beacon dot.
    ctx.strokeStyle = 'rgba(182,198,210,0.6)';
    ctx.lineWidth = 0.5;
    ctx.beginPath(); ctx.moveTo(-4, -3); ctx.lineTo(-8, -11); ctx.stroke();
    circle(ctx, -8, -11, 0.85, '#dcebf8');
    circle(ctx, 2, -2, 0.7, '#d8b482');
    ctx.restore();
  });
  if (image) image.dataset.celestialTexture = 'ancient-probe';
  return image;
}

function whiteDwarfSprite() {
  const image = sprite(72, ctx => {
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 56);
    glow.addColorStop(0, 'rgba(226,242,255,0.62)');
    glow.addColorStop(0.10, 'rgba(156,204,255,0.22)');
    glow.addColorStop(0.38, 'rgba(116,154,228,0.045)');
    glow.addColorStop(1, 'rgba(92,130,210,0)');
    circle(ctx, 0, 0, 56, glow);
    diffraction(ctx, 0, 0, 26, 4, '218,238,255', 0.42);
    diffraction(ctx, 0, 0, 12, 8, '240,248,255', 0.55);
    circle(ctx, 0, 0, 2.1, '#eef6ff');
    circle(ctx, 0, 0, 0.9, '#ffffff');
  });
  if (image) image.dataset.celestialTexture = 'white-dwarf';
  return image;
}

function shipSprite() {
  return sprite(65, ctx => {
    ctx.save(); ctx.rotate(-0.28);
    const wake = ctx.createLinearGradient(-38, 0, -14, 0);
    wake.addColorStop(0, 'rgba(137,193,233,0)');
    wake.addColorStop(0.8, 'rgba(137,193,233,.15)');
    wake.addColorStop(1, 'rgba(208,233,248,.52)');
    ctx.fillStyle = wake;
    for (const y of [-5, 5]) {
      ctx.beginPath(); ctx.moveTo(-38, y); ctx.lineTo(-14, y - 1.5); ctx.lineTo(-14, y + 1.5); ctx.closePath(); ctx.fill();
    }
    const hull = ctx.createLinearGradient(0, -12, 0, 13);
    hull.addColorStop(0, '#a6aeb5'); hull.addColorStop(0.4, '#505c65'); hull.addColorStop(0.55, '#202b33'); hull.addColorStop(1, '#0b1116');
    ctx.beginPath();
    for (const [index, [x, y]] of [[28, 0], [2, -6], [-10, -18], [-16, -16], [-11, -4], [-23, -3], [-23, 3], [-11, 4], [-16, 16], [-10, 18], [2, 6]].entries()) {
      index ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.closePath(); ctx.fillStyle = hull; ctx.fill();
    ctx.strokeStyle = 'rgba(192,208,218,.32)'; ctx.lineWidth = 0.6; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(21, 0); ctx.lineTo(-10, 0); ctx.moveTo(-5, -5); ctx.lineTo(-12, -14); ctx.moveTo(-5, 5); ctx.lineTo(-12, 14);
    ctx.strokeStyle = 'rgba(207,217,223,.25)'; ctx.lineWidth = 0.55; ctx.stroke();
    circle(ctx, 6, -1, 0.9, '#a2c3d9'); circle(ctx, -9, -16, 0.55, '#e9cfa0'); circle(ctx, -9, 16, 0.55, '#e9cfa0');
    ctx.restore();
  });
}

function astronautSprite() {
  return sprite(38, ctx => {
    const suit = ctx.createLinearGradient(-8, -13, 8, 15);
    suit.addColorStop(0, '#8295a0'); suit.addColorStop(0.36, '#47535d'); suit.addColorStop(1, '#0d141c');
    ctx.fillStyle = suit; ctx.fillRect(-6, -2, 12, 13); ctx.fillRect(-9, 1, 3, 9);
    circle(ctx, 0, -8, 7, suit);
    ctx.save(); ctx.beginPath(); ctx.ellipse(1, -8, 4.8, 3.7, -0.15, 0, TAU); ctx.fillStyle = '#14242c'; ctx.fill(); ctx.restore();
    ctx.strokeStyle = '#455561'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-4, 10); ctx.lineTo(-7, 19); ctx.moveTo(4, 10); ctx.lineTo(8, 17);
    ctx.moveTo(-6, 1); ctx.lineTo(-13, 7); ctx.moveTo(6, 1); ctx.lineTo(13, -4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-9, 3); ctx.bezierCurveTo(-29, 4, -25, 21, -35, 15);
    ctx.strokeStyle = 'rgba(118,140,157,.36)'; ctx.lineWidth = 0.55; ctx.stroke();
    circle(ctx, -2, -9, 1, 'rgba(192,216,226,.38)');
  });
}

function asteroidSprite(seed) {
  return sprite(28, ctx => {
    const random = seeded(seed);
    const count = 11;
    const vertices = Array.from({ length: count }, (_, index) => {
      const angle = index * TAU / count;
      const radius = 8 + random() * 5.2;
      return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius * (0.78 + random() * 0.28) };
    });
    const material = ctx.createLinearGradient(-11, -11, 12, 12);
    material.addColorStop(0, '#857d6a');
    material.addColorStop(0.36, '#3e3d34');
    material.addColorStop(1, '#0b0d0b');
    ctx.beginPath();
    vertices.forEach((point, index) => index ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y));
    ctx.closePath();
    ctx.fillStyle = material;
    ctx.fill();
    ctx.save(); ctx.clip();
    for (let i = 0; i < 11; i++) circle(ctx, random() * 22 - 11, random() * 22 - 11, 0.9 + random() * 2.1, 'rgba(0,0,0,.24)');
    ctx.beginPath(); ctx.moveTo(-7, -6); ctx.lineTo(2, -1); ctx.lineTo(-4, 6);
    ctx.strokeStyle = 'rgba(165,156,130,.14)'; ctx.lineWidth = 0.7; ctx.stroke();
    ctx.restore();
    ctx.beginPath(); ctx.moveTo(vertices[5].x, vertices[5].y);
    for (let i = 6; i < 9; i++) ctx.lineTo(vertices[i].x, vertices[i].y);
    ctx.strokeStyle = 'rgba(206,196,162,.25)'; ctx.lineWidth = 0.75; ctx.stroke();
  });
}

export function createCelestialSprites(seed, lunarImage = null) {
  const images = {
    sun: sunSprite(),
    moon: lunarImage,
    planet: planetSprite(seed, 'surface', 'gas'),
    planetForeground: planetSprite(seed, 'foreground', 'gas'),
    icyPlanet: planetSprite(seed + 41, 'complete', 'icy'),
    rockyPlanet: planetSprite(seed + 83, 'complete', 'rocky'),
    planetClouds: planetCloudSprite(seed),
    planetShadow: planetShadowSprite(),
    planetRingFlow: accretionFlowSprite(seed + 136, 76, 124, 'planet-ring-flow'),
    accretionFlow: accretionFlowSprite(seed + 371),
    quasar: quasarSprite(),
    plasmaMoon: plasmaMoonSprite(),
    alienShip: alienShipSprite(),
    blackHole: blackHoleSprite(),
    nebula: nebulaSprite(seed),
    nebulaFilaments: nebulaSprite(seed, 1),
    supernova: supernovaSprite(),
    galaxy: galaxySprite(seed),
    bloom: stellarHaloSprite(),
    cometGlow: stellarHaloSprite('comet-nucleus'),
    novaGlow: stellarHaloSprite('distant-supernova'),
    ship: shipSprite(),
    astronaut: astronautSprite(),
    probe: ancientProbeSprite(),
    whiteDwarf: whiteDwarfSprite(),
    asteroids: [191, 422, 751, 1033, 1487].map(asteroidSprite),
  };
  for (const layer of ['gas', 'dust', 'clusters', 'core']) {
    images[`galaxy${layer[0].toUpperCase()}${layer.slice(1)}`] = galaxySprite(seed, layer);
  }
  for (const [kind, name] of Object.entries({
    moon: 'moon-surface',
    nebula: 'nebula-cloud',
    supernova: 'stellar-remnant',
    astronaut: 'drifting-astronaut',
    ship: 'distant-spacecraft',
  })) {
    if (images[kind]) images[kind].dataset.celestialTexture = name;
  }
  return images;
}
