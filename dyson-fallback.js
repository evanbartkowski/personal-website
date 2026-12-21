let illustrationId = 0;

// Independent of Three.js and WebGL: project and sort the geometry once.
// An unavailable GPU never starts an animation loop or hides the machine.
export function mountDysonFallback(container) {
  if (!container) return;
  const id = `dyson-${++illustrationId}`;
  const tau = Math.PI * 2;
  const faces = [];
  const counts = { collectorPanels: 0, hullInlays: 0 };
  let currentBand = 0;
  const rings = [
    { radius: 1.66, rotation: [1.18, -.22, -.17], width: .28, depth: .1 },
    { radius: 1.8, rotation: [.28, .94, .22], width: .3, depth: .1 },
    { radius: 1.94, rotation: [.9, .35, .86], width: .3, depth: .11 },
    { radius: 2.09, rotation: [-.5, -.63, -.48], width: .32, depth: .11 },
    { radius: 2.23, rotation: [.35, -.4, .8], width: .34, depth: .12 },
  ];
  const rotate = (point, [rx, ry, rz]) => {
    let { x, y, z } = point;
    [y, z] = [y * Math.cos(rx) - z * Math.sin(rx), y * Math.sin(rx) + z * Math.cos(rx)];
    [x, z] = [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)];
    [x, y] = [x * Math.cos(rz) - y * Math.sin(rz), x * Math.sin(rz) + y * Math.cos(rz)];
    return { x, y, z };
  };
  const pointOnRing = (ring, angle, radius, axial) => rotate(rotate({ x: Math.cos(angle) * radius, y: Math.sin(angle) * radius, z: axial }, ring.rotation), [.1, -.1, -.13]);
  const project = point => {
    const perspective = 9.5 / (9.5 - point.z);
    return { x: 320 + point.x * 100 * perspective, y: 302 - (point.y - point.z * .023) * 100 * perspective };
  };
  const normalOf = points => {
    const a = { x: points[1].x - points[0].x, y: points[1].y - points[0].y, z: points[1].z - points[0].z };
    const b = { x: points[2].x - points[0].x, y: points[2].y - points[0].y, z: points[2].z - points[0].z };
    const n = { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x };
    const length = Math.hypot(n.x, n.y, n.z) || 1;
    return { x: n.x / length, y: n.y / length, z: n.z / length };
  };
  const centerOf = points => points.reduce((center, p) => ({ x: center.x + p.x / points.length, y: center.y + p.y / points.length, z: center.z + p.z / points.length }), { x: 0, y: 0, z: 0 });
  const color = values => `rgb(${values.map(value => Math.max(0, Math.min(255, Math.round(value)))).join(',')})`;
  const shade = (base, normal, center, warmth = 1) => {
    const length = Math.hypot(center.x, center.y, center.z) || 1;
    const sun = Math.max(0, -(normal.x * center.x + normal.y * center.y + normal.z * center.z) / length);
    const sky = Math.max(0, normal.x * -.3 + normal.y * .4 + normal.z * .7);
    return color(base.map((value, index) => value + [26, 18, 7][index] * sun * warmth + [4, 7, 12][index] * sky));
  };
  const polygon = (points, base, { panel = false, rim = false, offset = 0, inlay = false, circuit = false } = {}) => {
    const normal = normalOf(points);
    if (normal.z < -.025) return;
    const center = centerOf(points);
    const coords = points.map(p => { const q = project(p); return `${q.x.toFixed(2)},${q.y.toFixed(2)}`; }).join(' ');
    const fill = shade(base, normal, center, panel ? .38 : 1);
    const edge = circuit ? '#98deee' : panel ? '#9cdae0' : inlay ? '#436575' : rim ? shade([221, 181, 120], normal, center, 1.3) : '#17232d';
    const panelId = panel ? ` data-collector-panel="${++counts.collectorPanels}"` : '';
    const inlayId = inlay ? ` data-hull-inlay="${++counts.hullInlays}"` : '';
    faces.push({ depth: center.z + offset, svg: `<polygon data-orbital-band="${currentBand}"${panelId}${inlayId} points="${coords}" fill="${fill}" stroke="${edge}" stroke-width="${panel ? '.23' : circuit ? '.32' : rim ? '.36' : '.21'}"${panel ? ' stroke-opacity=".32"' : ''} stroke-linejoin="round"/>` });
  };
  const surface = (ring, a, b, radius, low, high, inner, base, options) => {
    const points = [pointOnRing(ring, a, radius, low), pointOnRing(ring, a, radius, high), pointOnRing(ring, b, radius, high), pointOnRing(ring, b, radius, low)];
    polygon(inner ? points : points.reverse(), base, options);
  };
  const random = seed => { const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453; return value - Math.floor(value); };

  rings.forEach((ring, ringIndex) => {
    currentBand = ringIndex;
    const inner = ring.radius - ring.depth / 2;
    const outer = ring.radius + ring.depth / 2;
    const half = ring.width / 2;
    const border = ringIndex % 2 ? [96,176,229] : [211,152,81];
    for (let i = 0; i < 112; i++) {
      const a = i / 112 * tau;
      const b = (i + 1) / 112 * tau;
      const sheen = Math.pow(.5 + .5 * Math.cos(a * 4 + ringIndex), 9);
      surface(ring, a, b, outer, -half, half, false, [26+80*sheen, 69+98*sheen, 122+120*sheen]);
      for (const side of [-1,1]) {
        const z = side * half;
        surface(ring, a, b, outer+.001, Math.min(z,z*.88), Math.max(z,z*.88), false, border, {offset:.008});
      }
      surface(ring, a, b, inner, -half, half, true, [25, 29, 31]);
      for (const edge of [-1, 1]) {
        const p = [pointOnRing(ring, a, inner, half * edge), pointOnRing(ring, a, outer, half * edge), pointOnRing(ring, b, outer, half * edge), pointOnRing(ring, b, inner, half * edge)];
        polygon(edge > 0 ? p : p.reverse(), border, { rim: true });
      }
    }

    // Recessed blue collectors sit on the inner walls of substantial dark bands.
    for (let i = 0; i < 72; i++) {
      const a = (i + .12) / 72 * tau;
      const b = (i + .88) / 72 * tau;
      for (let row = 0; row < 2; row++) {
        const low = -half + .035 + row * (ring.width - .07) / 2;
        const high = low + (ring.width - .07) / 2 - .013;
        const tone = random(i + ringIndex * 78 + row * 19);
        surface(ring, a, b, inner - .002, low, high, true, tone > .83 ? [156, 222, 251] : tone > .4 ? [59, 148, 195] : [41, 85, 145], { panel: true, offset: .001 });
      }
      // Flat blue-steel side inlays and narrow circuits add surface detail
      // without extending beyond either edge of the clean orbital band.
      for (const edge of [-1, 1]) {
        const z = edge * half;
        const inlay = [pointOnRing(ring,a,inner+.014,z),pointOnRing(ring,a,outer-.014,z),pointOnRing(ring,b,outer-.014,z),pointOnRing(ring,b,inner+.014,z)];
        polygon(edge > 0 ? inlay : inlay.reverse(), [42 + i % 4 * 6,87 + i % 5 * 4,140 + i % 4 * 8], {inlay:true, offset:.001});
        if ((i + ringIndex * 5) % 36 < 9) {
          const circuit = [pointOnRing(ring,a,ring.radius-.003,z),pointOnRing(ring,a,ring.radius+.003,z),pointOnRing(ring,b,ring.radius+.003,z),pointOnRing(ring,b,ring.radius-.003,z)];
          polygon(edge > 0 ? circuit : circuit.reverse(), [177,229,255], {circuit:true, offset:.002});
        }
      }
    }
  });

  const wisps = [{ angle: 17, height: 9, opacity: .44 }, { angle: 79, height: 13, opacity: .3 }, { angle: 138, height: 10, opacity: .48 }, { angle: 212, height: 12, opacity: .32 }, { angle: 278, height: 8, opacity: .42 }, { angle: 329, height: 11, opacity: .28 }];
  const flames = wisps.map(({ angle, height, opacity }) => `<g transform="translate(320 302) rotate(${angle})" opacity="${opacity}"><path d="M65-4C70-9 ${70 + height * .35}-${9 + height * .4} ${68 + height}-${11 + height * .3}C${68 + height * .65}-7 ${73 + height * .2}-3 74 1C71 4 68 4 65 5C71 1 74-3 72-5C69-2 67-2 65-4Z" fill="url(#${id}-flame)"/><path d="M67 0Q${72 + height * .45}-5 ${68 + height * .6}-${9 + height * .2}" fill="none" stroke="#fff1c3" stroke-width=".7" stroke-linecap="round" opacity=".7"/></g>`).join('');
  const granules = Array.from({ length: 150 }, (_, i) => {
    const a = i * 2.39996323;
    const radius = Math.sqrt((i + .5) / 150) * 65;
    return `<circle cx="${320 + Math.cos(a) * radius}" cy="${302 + Math.sin(a) * radius}" r="${.45 + i % 4 * .24}" fill="${i % 3 ? '#e49c39' : '#fffef2'}" opacity="${i % 3 ? '.13' : '.4'}"/>`;
  }).join('');
  const rays = Array.from({length: 96}, (_,i) => {
    const length = 90 + random(i)*67;
    return `<path transform="rotate(${i*3.75} 320 302)" d="M318 237L320 ${302-length}L322 237Z" fill="#ffba59" opacity="${.09+random(i+25)*.42}"/>`;
  }).join('');
  faces.push({ depth: 0, svg: `<g>${rays}${flames}<circle cx="320" cy="302" r="68" fill="url(#${id}-sun)"/><circle cx="320" cy="302" r="68" fill="none" stroke="#fff1b5" stroke-width=".8" opacity=".65"/>${granules}<path d="M222 302H418" stroke="url(#${id}-flare)" stroke-width="1" opacity=".5"/></g>` });

  container.dataset.reactor = 'dyson-sphere';
  container.dataset.architecture = 'orbital-rings';
  container.dataset.orbitalBands = String(rings.length);
  container.dataset.collectorPanels = String(counts.collectorPanels);
  container.dataset.cityModules = '0';
  container.dataset.protrusions = '0';
  container.dataset.ringStyle = 'flush-panel';
  container.dataset.hullInlays = String(counts.hullInlays);
  container.dataset.sunGlow = '0.000';
  container.dataset.sunCoreX = '.5';
  container.dataset.sunCoreY = String(302 / 600);
  container.dataset.satellites = String(container.parentElement.querySelectorAll('.light-globe').length);
  container.dataset.plasmaFlames = String(wisps.length);
  container.dataset.plasmaPlumes = String(wisps.length);
  container.setAttribute('aria-label', 'Static Dyson megastructure with five interlocking collector rings around a luminous star.');
  container.innerHTML = `<svg data-visual="dyson-sphere" viewBox="0 0 640 600" width="100%" height="100%" role="img" aria-label="Dyson sphere: five luminous orbital bands and icy blue collectors around a golden star">
    <defs>
      <radialGradient id="${id}-halo"><stop stop-color="#ffcf66" stop-opacity=".44"/><stop offset=".45" stop-color="#e7ae4a" stop-opacity=".19"/><stop offset=".74" stop-color="#608eff" stop-opacity=".34"/><stop offset="1" stop-color="#d49c4c" stop-opacity="0"/></radialGradient>
      <radialGradient id="${id}-sun" cx="43%" cy="42%"><stop stop-color="#fffef2"/><stop offset=".45" stop-color="#fff7ce"/><stop offset=".76" stop-color="#ffe291"/><stop offset=".95" stop-color="#f9ba4d"/><stop offset="1" stop-color="#d1842c"/></radialGradient>
      <radialGradient id="${id}-corona"><stop offset=".28" stop-color="#fff0a4" stop-opacity=".33"/><stop offset=".53" stop-color="#ffd16c" stop-opacity=".16"/><stop offset=".76" stop-color="#f6aa3e" stop-opacity=".045"/><stop offset="1" stop-color="#d28a35" stop-opacity="0"/></radialGradient>
      <linearGradient id="${id}-flame" x1="0" y1="0" x2="1" y2="0"><stop stop-color="#fff5c2" stop-opacity=".9"/><stop offset=".4" stop-color="#ffd075" stop-opacity=".7"/><stop offset="1" stop-color="#e78d31" stop-opacity="0"/></linearGradient>
      <linearGradient id="${id}-flare"><stop stop-color="#ffdf88" stop-opacity="0"/><stop offset=".5" stop-color="#fff8d7"/><stop offset="1" stop-color="#ffdf88" stop-opacity="0"/></linearGradient>
    </defs>
    <style>[data-sun-proximity]{transition:opacity .18s ease}@media(prefers-reduced-motion:reduce){[data-sun-proximity]{transition:none}}</style>
    <circle cx="320" cy="302" r="284" fill="url(#${id}-halo)"/><circle cx="320" cy="302" r="156" fill="url(#${id}-corona)"/>
    <circle data-sun-proximity cx="320" cy="302" r="172" fill="url(#${id}-corona)" opacity="0"/>
    ${faces.sort((a, b) => a.depth - b.depth).map(face => face.svg).join('')}
  </svg>`;
  const svg = container.querySelector('svg');
  const halo = svg.querySelector('[data-sun-proximity]');
  const setGlow = value => {halo.style.opacity = String(value * .85); container.dataset.sunGlow = value.toFixed(3);};
  svg.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch') return;
    const matrix = svg.getScreenCTM();
    if (!matrix) return;
    const point = new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse());
    const distance = Math.hypot(point.x-320,point.y-302);
    const t = Math.max(0,Math.min(1,(distance-48)/(139-48)));
    setGlow(1-t*t*(3-2*t));
  });
  svg.addEventListener('pointerleave', () => setGlow(0));
}

// Native links share this orbit in the WebGL and SVG versions. Only transforms
// change between resizes. Pause the entire group while a target is being used.
export function mountDestinations(orbit, motion, lifecycle) {
  if (!orbit) return;
  const links = [...orbit.querySelectorAll('.light-globe')];
  const panel = orbit.parentElement;
  let visible = false, frame = 0, last = 0, angle = 0;
  let radius = 0, vertical = 0, width = 0, dimensions = [];
  const paint = () => {
    links.forEach((link, index) => {
      const phase = angle + (index - 1) * Math.PI * 2 / 3 - Math.PI / 6;
      const x = Math.cos(phase) * radius, y = Math.sin(phase) * vertical;
      const {label, half, gap} = dimensions[index];
      // Keep each title upright and inside the panel at both limbs.
      const inset = Math.max(0, width / 2 - half - 3);
      const side = Math.sign(x), arc = Math.min(1, Math.abs(y) / (vertical * .42));
      const edge = Math.min(inset, Math.abs(x) * .82);
      const offset = Math.max(Math.abs(x) - edge, (half + gap * .65) * Math.cos(arc * Math.PI / 2));
      const dx = -side * offset;
      const dy = gap * Math.sin(arc * Math.PI / 2) * Math.sign(y);
      link.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)';
      label.style.setProperty('--label-x', dx + 'px');
      label.style.setProperty('--label-y', dy + 'px');
    });
  };
  function resize() {
    width = panel.clientWidth;
    radius = Math.max(0, Math.min(orbit.clientWidth * .48, (width - 44) / 2));

    dimensions = links.map(link => {
      const label = link.querySelector('span');
      return {label, half:label.offsetWidth / 2, gap:(link.querySelector('i').offsetWidth + label.offsetHeight)/2};
    });
    const margin = Math.max(...dimensions.map(({label,gap}) => gap + label.offsetHeight / 2)) + 2;
    vertical = Math.max(1, Math.min(orbit.clientWidth * .53, panel.clientHeight / 2 - margin));
    paint();
    orbit.dataset.live = '';
  }
  function tick(now) {
    if (last) angle += Math.min(80, now - last) * Math.PI * 2 / 40000;
    last = now;
    paint();
    frame = requestAnimationFrame(tick);
  }
  function sync() {
    cancelAnimationFrame(frame);
    last = 0;
    if (motion.matches) { angle = 0; paint(); return; }
    if (visible && !document.hidden && !orbit.matches(':focus-within,:hover')) frame = requestAnimationFrame(tick);
  }
  const size = new ResizeObserver(resize);
  size.observe(panel);
  for (const link of links) size.observe(link.querySelector('span'));
  const view = new IntersectionObserver(([entry]) => {visible = entry.isIntersecting;sync();});
  view.observe(panel);
  resize();
  for (const event of ['focusin','focusout','pointerenter','pointerleave']) lifecycle.on(orbit,event,sync);
  lifecycle.on(motion,'change',sync);
  lifecycle.on(document,'visibilitychange',sync);
  lifecycle.cleanup(() => {cancelAnimationFrame(frame);size.disconnect();view.disconnect();});
}
