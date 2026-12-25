// High-resolution procedural Moon styled with a dark obsidian-teal backlit
// aesthetic: multi-lobed basalt maria, crisp crater rims, ejecta rays,
// regolith micro-grain, razor-thin cyan atmospheric Fresnel limb, and
// Lommel-Seeliger phase shading. Adjacent cached phase frames blend smoothly.
export const MOON_PHASE_PERIOD = 900;
const SIZE = 384, CENTER = SIZE / 2, RADIUS = 142, STEPS = 96;
const TAU = Math.PI * 2;
const clamp = value => Math.max(0, Math.min(1, value));

export function createLunarSurface(seed = 2231) {
  let value = seed;
  const random = () => { value = value * 16807 % 2147483647; return (value - 1) / 2147483646; };
  const canvas = () => { const image = document.createElement('canvas'); image.width = image.height = SIZE; return image; };
  const texture = canvas(), paint = texture.getContext('2d', { willReadFrequently: true });
  const image = canvas(), output = image.getContext('2d');
  const halo = canvas(), glow = halo.getContext('2d');
  if (!paint || !output || !glow) return null;

  image.dataset.celestialTexture = 'moon-surface';
  image.dataset.radius = String(RADIUS);
  image.dataset.phasePeriod = String(MOON_PHASE_PERIOD);

  paint.translate(CENTER, CENTER);
  paint.beginPath(); paint.arc(0, 0, RADIUS, 0, TAU); paint.clip();
  const material = paint.createRadialGradient(-22, -28, 10, 0, 0, RADIUS * 1.12);
  material.addColorStop(0, '#9db7be');
  material.addColorStop(0.45, '#73919b');
  material.addColorStop(0.82, '#43606c');
  material.addColorStop(1, '#263e49');
  paint.fillStyle = material;
  paint.fillRect(-RADIUS, -RADIUS, RADIUS * 2, RADIUS * 2);

  // Broad multi-lobed dark basalt maria (Mare Imbrium, Serenitatis, Tranquillitatis-inspired).
  const maria = [
    [-46, -34, 48, 36, 0.22],
    [-8, -68, 40, 32, -0.32],
    [48, -28, 35, 45, 0.38],
    [-16, 30, 40, 30, -0.18],
    [-72, 22, 29, 42, 0.34],
    [56, 48, 28, 30, -0.22],
    [10, 6, 22, 18, 0.6],
  ];
  for (const [x, y, rx, ry, angle] of maria) {
    paint.save(); paint.translate(x, y); paint.rotate(angle); paint.scale(rx, ry);
    paint.beginPath();
    for (let step = 0; step <= 48; step++) {
      const a = step / 48 * TAU;
      const shape = 1 + Math.sin(a * 3 + angle) * 0.11 + Math.cos(a * 5 + x * 0.2) * 0.065 + Math.sin(a * 7 - y * 0.1) * 0.03;
      const px = Math.cos(a) * shape, py = Math.sin(a) * shape;
      step ? paint.lineTo(px, py) : paint.moveTo(px, py);
    }
    paint.closePath();
    const sea = paint.createRadialGradient(-0.12, -0.14, 0.08, 0, 0, 1.15);
    sea.addColorStop(0, 'rgba(11, 24, 32, 0.56)');
    sea.addColorStop(0.58, 'rgba(18, 36, 46, 0.38)');
    sea.addColorStop(1, 'rgba(26, 48, 58, 0)');
    paint.fillStyle = sea; paint.fill(); paint.restore();
  }

  function crater(x, y, r, contrast = 1) {
    paint.save(); paint.translate(x, y); paint.rotate(Math.atan2(y, x));
    const foreshorten = 0.68 + 0.32 * Math.sqrt(Math.max(0, 1 - (x * x + y * y) / (RADIUS * RADIUS)));
    paint.scale(foreshorten, 1);
    const bowl = paint.createRadialGradient(r * 0.16, r * 0.2, r * 0.08, 0, 0, r);
    bowl.addColorStop(0, `rgba(7, 16, 23, ${0.46 * contrast})`);
    bowl.addColorStop(0.66, `rgba(18, 34, 44, ${0.28 * contrast})`);
    bowl.addColorStop(1, 'rgba(66, 94, 106, 0)');
    paint.beginPath(); paint.arc(0, 0, r, 0, TAU); paint.fillStyle = bowl; paint.fill();
    // Crisp sunlit inner rim catching cool lunar light.
    paint.beginPath(); paint.arc(-0.4, -0.45, r * 0.87, Math.PI * 0.78, Math.PI * 1.9);
    paint.strokeStyle = `rgba(214, 244, 247, ${0.40 * contrast})`;
    paint.lineWidth = Math.max(0.55, r * 0.09); paint.stroke();
    paint.beginPath(); paint.arc(0.45, 0.5, r * 0.91, -0.1, Math.PI * 0.82);
    paint.strokeStyle = `rgba(8, 18, 25, ${0.28 * contrast})`;
    paint.lineWidth = Math.max(0.5, r * 0.08); paint.stroke();
    // Central rebound peak on larger craters.
    if (r >= 9.0) {
      paint.beginPath(); paint.arc(-r * 0.06, -r * 0.06, r * 0.13, 0, TAU);
      paint.fillStyle = `rgba(196, 232, 236, ${0.32 * contrast})`;
      paint.fill();
    }
    paint.restore();
  }

  for (let index = 0; index < 225; index++) {
    const a = random() * TAU, distance = Math.sqrt(random()) * RADIUS * 0.975;
    crater(Math.cos(a) * distance, Math.sin(a) * distance, 0.9 + random() ** 2.05 * 13.0, 0.55 + random() * 0.6);
  }
  // Major impact basins with sharp radial ejecta rays.
  for (const [x, y, r] of [[34, 72, 13.5], [-44, 6, 9.5], [14, -52, 7.2], [78, -42, 8.4]]) {
    for (let ray = 0; ray < 20; ray++) {
      const angle = random() * TAU, length = r * (2.6 + random() * 4.2);
      const grad = paint.createLinearGradient(
        x + Math.cos(angle) * r * 0.8, y + Math.sin(angle) * r * 0.8,
        x + Math.cos(angle) * length, y + Math.sin(angle) * length
      );
      grad.addColorStop(0, 'rgba(204, 240, 244, 0.19)');
      grad.addColorStop(1, 'rgba(180, 224, 232, 0)');
      paint.beginPath();
      paint.moveTo(x + Math.cos(angle) * r * 0.9, y + Math.sin(angle) * r * 0.9);
      paint.lineTo(x + Math.cos(angle) * length, y + Math.sin(angle) * length);
      paint.strokeStyle = grad;
      paint.lineWidth = 0.5 + random() * 1.1;
      paint.stroke();
    }
    crater(x, y, r, 1.2);
  }
  // Crisp high-frequency regolith micro-grain.
  for (let grain = 0; grain < 6200; grain++) {
    const x = random() * RADIUS * 2 - RADIUS, y = random() * RADIUS * 2 - RADIUS;
    paint.fillStyle = random() > 0.48 ? 'rgba(210, 242, 246, 0.068)' : 'rgba(8, 20, 28, 0.072)';
    paint.fillRect(x, y, 0.5 + random() * 0.85, 0.5 + random() * 0.85);
  }

  const base = paint.getImageData(0, 0, SIZE, SIZE), pixels = [];
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const nx = (x + 0.5 - CENTER) / RADIUS, ny = (y + 0.5 - CENTER) / RADIUS, distance = nx * nx + ny * ny;
    if (base.data[(y * SIZE + x) * 4 + 3]) {
      const edge = distance > 1 ? 1 / Math.sqrt(distance) : 1;
      const nz = Math.sqrt(Math.max(0, 1 - distance));
      const fresnel = Math.pow(1 - nz, 3.8);
      pixels.push({ index: (y * SIZE + x) * 4, nx: nx * edge, ny: ny * edge, nz, fresnel });
    }
  }
  // Lommel-Seeliger opposition response keeps the lit limb crisp while
  // holding the night hemisphere in deep dark obsidian-teal shadow.
  const brightness = new Float32Array(2049);
  for (let index = 0; index < brightness.length; index++) {
    const dot = index / 1024 - 1;
    brightness[index] = 0.032 + 0.968 * Math.pow(clamp((dot + 0.015) / 1.015), 0.72);
  }
  // Moody cyan-teal backlit atmospheric mist halo + crisp hairline rim.
  const mist = glow.createRadialGradient(CENTER, CENTER, RADIUS - 3, CENTER, CENTER, RADIUS + 50);
  mist.addColorStop(0, 'rgba(196, 246, 248, 0.44)');
  mist.addColorStop(0.14, 'rgba(116, 206, 214, 0.18)');
  mist.addColorStop(0.45, 'rgba(54, 134, 146, 0.068)');
  mist.addColorStop(1, 'rgba(28, 86, 98, 0)');
  glow.fillStyle = mist; glow.fillRect(0, 0, SIZE, SIZE);
  glow.beginPath(); glow.arc(CENTER, CENTER, RADIUS + 0.5, 0, TAU);
  glow.strokeStyle = 'rgba(216, 252, 254, 0.62)';
  glow.lineWidth = 1.85;
  glow.stroke();

  const cache = new Map();
  function frame(index) {
    const key = (index + STEPS) % STEPS;
    if (cache.has(key)) return cache.get(key);
    const phase = key / STEPS * TAU, side = Math.sin(phase);
    const lx = side * Math.cos(-0.22), ly = side * Math.sin(-0.22), lz = Math.cos(phase);
    const surface = canvas(), context = surface.getContext('2d');
    const data = new ImageData(new Uint8ClampedArray(base.data), SIZE, SIZE);
    if (!context) return texture;
    for (const pixel of pixels) {
      const dot = pixel.nx * lx + pixel.ny * ly + pixel.nz * lz;
      const light = brightness[Math.max(0, Math.min(2048, Math.round((dot + 1) * 1024)))];
      // Subtle atmospheric teal veil inside shadow + razor-thin backlit cyan rim.
      const rim = pixel.fresnel * (0.54 + 0.46 * Math.pow(clamp((dot + 0.45) / 1.45), 1.3));
      const shadowMist = (1 - light) * 0.075;
      const i = pixel.index;
      data.data[i]     = Math.min(255, base.data[i]     * light * 0.96 + rim * 165 + shadowMist * 48);
      data.data[i + 1] = Math.min(255, base.data[i + 1] * (light * 1.04) + rim * 238 + shadowMist * 124);
      data.data[i + 2] = Math.min(255, base.data[i + 2] * (light * 1.08) + rim * 244 + shadowMist * 138);
    }
    context.putImageData(data, 0, 0);
    cache.set(key, surface);
    if (cache.size > 4) cache.delete(cache.keys().next().value);
    return surface;
  }

  let previousPhase;
  function render(phase) {
    const normalized = (phase % TAU + TAU) % TAU;
    if (normalized === previousPhase) return image;
    previousPhase = normalized;
    const position = normalized / TAU * STEPS, index = Math.floor(position), fraction = position - index;
    output.globalAlpha = 1; output.clearRect(0, 0, SIZE, SIZE);
    output.drawImage(halo, 0, 0);
    output.drawImage(frame(index), 0, 0);
    if (fraction > 0) { output.globalAlpha = fraction; output.drawImage(frame(index + 1), 0, 0); }
    output.globalAlpha = 1;
    image.dataset.phase = normalized.toFixed(7);
    image.dataset.illumination = ((1 + Math.cos(normalized)) / 2).toFixed(7);
    return image;
  }
  return { image, render };
}
