// High-resolution procedural Moon with multi-lobed basalt maria, crater rims,
// central peaks, bright ejecta rays, regolith micro-grain, and Lommel-Seeliger
// phase shading. Adjacent cached phase frames blend smoothly without jitter.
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
  const material = paint.createRadialGradient(-18, -26, 8, 0, 0, RADIUS * 1.15);
  material.addColorStop(0, '#c4cad4');
  material.addColorStop(0.45, '#aeb6c4');
  material.addColorStop(0.85, '#8a95a6');
  material.addColorStop(1, '#6f7c8f');
  paint.fillStyle = material;
  paint.fillRect(-RADIUS, -RADIUS, RADIUS * 2, RADIUS * 2);

  // Broad multi-lobed basalt maria (Mare Imbrium, Serenitatis, Tranquillitatis-inspired).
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
    sea.addColorStop(0, 'rgba(42, 54, 72, 0.44)');
    sea.addColorStop(0.58, 'rgba(54, 67, 86, 0.30)');
    sea.addColorStop(1, 'rgba(72, 84, 102, 0)');
    paint.fillStyle = sea; paint.fill(); paint.restore();
  }

  function crater(x, y, r, contrast = 1) {
    paint.save(); paint.translate(x, y); paint.rotate(Math.atan2(y, x));
    const foreshorten = 0.68 + 0.32 * Math.sqrt(Math.max(0, 1 - (x * x + y * y) / (RADIUS * RADIUS)));
    paint.scale(foreshorten, 1);
    const bowl = paint.createRadialGradient(r * 0.16, r * 0.2, r * 0.08, 0, 0, r);
    bowl.addColorStop(0, `rgba(34, 45, 62, ${0.32 * contrast})`);
    bowl.addColorStop(0.68, `rgba(52, 65, 84, ${0.20 * contrast})`);
    bowl.addColorStop(1, 'rgba(110, 121, 137, 0)');
    paint.beginPath(); paint.arc(0, 0, r, 0, TAU); paint.fillStyle = bowl; paint.fill();
    // Sunlit inner rim and shaded outer lip.
    paint.beginPath(); paint.arc(-0.4, -0.45, r * 0.87, Math.PI * 0.80, Math.PI * 1.88);
    paint.strokeStyle = `rgba(238, 241, 246, ${0.26 * contrast})`;
    paint.lineWidth = Math.max(0.55, r * 0.085); paint.stroke();
    paint.beginPath(); paint.arc(0.45, 0.5, r * 0.91, -0.1, Math.PI * 0.82);
    paint.strokeStyle = `rgba(40, 52, 70, ${0.18 * contrast})`;
    paint.lineWidth = Math.max(0.5, r * 0.075); paint.stroke();
    // Central rebound peak on larger craters.
    if (r >= 9.5) {
      paint.beginPath(); paint.arc(-r * 0.06, -r * 0.06, r * 0.13, 0, TAU);
      paint.fillStyle = `rgba(218, 224, 232, ${0.24 * contrast})`;
      paint.fill();
    }
    paint.restore();
  }

  for (let index = 0; index < 185; index++) {
    const a = random() * TAU, distance = Math.sqrt(random()) * RADIUS * 0.97;
    crater(Math.cos(a) * distance, Math.sin(a) * distance, 1.1 + random() ** 2.1 * 12.5, 0.5 + random() * 0.55);
  }
  // Major Tycho/Copernicus-like impact basins with fine radial ejecta rays.
  for (const [x, y, r] of [[34, 72, 13.5], [-44, 6, 9.5], [14, -52, 7.2]]) {
    for (let ray = 0; ray < 19; ray++) {
      const angle = random() * TAU, length = r * (2.6 + random() * 4.1);
      const grad = paint.createLinearGradient(
        x + Math.cos(angle) * r * 0.8, y + Math.sin(angle) * r * 0.8,
        x + Math.cos(angle) * length, y + Math.sin(angle) * length
      );
      grad.addColorStop(0, 'rgba(232, 236, 242, 0.14)');
      grad.addColorStop(1, 'rgba(232, 236, 242, 0)');
      paint.beginPath();
      paint.moveTo(x + Math.cos(angle) * r * 0.9, y + Math.sin(angle) * r * 0.9);
      paint.lineTo(x + Math.cos(angle) * length, y + Math.sin(angle) * length);
      paint.strokeStyle = grad;
      paint.lineWidth = 0.5 + random() * 1.1;
      paint.stroke();
    }
    crater(x, y, r, 1.12);
  }
  // Fine regolith micro-grain.
  for (let grain = 0; grain < 4600; grain++) {
    const x = random() * RADIUS * 2 - RADIUS, y = random() * RADIUS * 2 - RADIUS;
    paint.fillStyle = random() > 0.5 ? 'rgba(238, 242, 247, 0.045)' : 'rgba(38, 50, 68, 0.048)';
    paint.fillRect(x, y, 0.5 + random() * 0.85, 0.5 + random() * 0.85);
  }

  const base = paint.getImageData(0, 0, SIZE, SIZE), pixels = [];
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const nx = (x + 0.5 - CENTER) / RADIUS, ny = (y + 0.5 - CENTER) / RADIUS, distance = nx * nx + ny * ny;
    if (base.data[(y * SIZE + x) * 4 + 3]) {
      const edge = distance > 1 ? 1 / Math.sqrt(distance) : 1;
      pixels.push({ index: (y * SIZE + x) * 4, nx: nx * edge, ny: ny * edge, nz: Math.sqrt(Math.max(0, 1 - distance)) });
    }
  }
  // Lommel-Seeliger-inspired opposition response keeps the lit limb crisp
  // while leaving a subtle earthlit dark hemisphere.
  const brightness = new Float32Array(2049);
  for (let index = 0; index < brightness.length; index++) {
    const dot = index / 1024 - 1;
    brightness[index] = 0.048 + 0.952 * Math.pow(clamp((dot + 0.03) / 1.03), 0.64);
  }
  const rim = glow.createRadialGradient(CENTER, CENTER, RADIUS - 1, CENTER, CENTER, RADIUS + 32);
  rim.addColorStop(0, 'rgba(159, 186, 215, 0.045)');
  rim.addColorStop(0.32, 'rgba(131, 158, 193, 0.018)');
  rim.addColorStop(1, 'rgba(119, 150, 190, 0)');
  glow.fillStyle = rim; glow.fillRect(0, 0, SIZE, SIZE);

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
      // Subtle cool earthshine tint on the night side.
      const nightTint = light < 0.1 ? (0.1 - light) * 0.45 : 0;
      data.data[pixel.index] = Math.min(255, base.data[pixel.index] * light);
      data.data[pixel.index + 1] = Math.min(255, base.data[pixel.index + 1] * (light + nightTint * 0.3));
      data.data[pixel.index + 2] = Math.min(255, base.data[pixel.index + 2] * (light + nightTint * 0.9));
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
