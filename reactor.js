import * as THREE from '/vendor/three.module.js';
import { mountDysonFallback } from './dyson-fallback.js';

// Five independently rotating orbital megastructures around a procedural star.
// Recessed collectors and flush hull panels keep the geometry detailed while
// every outer ring retains an uninterrupted, machined silhouette.
export function mountReactor(container, { onStatus } = {}) {
  const empty = { setPaused() {}, setMode() {}, dispose() {} };
  if (!container) return empty;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
  } catch {
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: false });
    } catch {
      mountDysonFallback(container);
      onStatus?.('fallback');
      return { ...empty, dispose() { container.replaceChildren(); } };
    }
  }

  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  const canvas = renderer.domElement;
  canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:pan-y;cursor:grab';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.dataset.visual = 'dyson-sphere';
  container.dataset.reactor = 'dyson-sphere';
  container.setAttribute('aria-label', 'Interactive Dyson megastructure with five interlocking collector rings around a luminous star. Drag to rotate.');
  container.replaceChildren(canvas);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, .1, 100);
  camera.position.set(0, .24, 11.8);
  camera.lookAt(0, 0, 0);
  scene.add(new THREE.AmbientLight(0x778398, .7));
  const key = new THREE.DirectionalLight(0xe4edff, 3.1);
  key.position.set(-4, 5, 6);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xffc176, 4.3);
  rim.position.set(2, 1, -4);
  scene.add(rim);
  const goldLight = new THREE.DirectionalLight(0xffc885, 1.8);
  goldLight.position.set(4, -3, 4);
  scene.add(goldLight);
  const sunLight = new THREE.PointLight(0xffd697, 17, 6, 2);
  scene.add(sunLight);

  const machine = new THREE.Group();
  scene.add(machine);
  const hardwareMaterials = [];
  const material = (options, hardware = true) => {
    const value = new THREE.MeshStandardMaterial(options);
    if (hardware) hardwareMaterials.push(value);
    return value;
  };
  const trimMetal = material({ color: 0xa4d8ff, emissive: 0x519fff, emissiveIntensity: .56, metalness: .7, roughness: .24 });
  const brass = material({ color: 0xffdead, emissive: 0xffaa45, emissiveIntensity: .64, metalness: .65, roughness: .3 });
  const hullInlay = material({ color: 0x5485b3, emissive: 0x194b76, emissiveIntensity: .59, metalness: .87, roughness: .3 });
  const navigationLight = material({ color: 0x8de9ff, emissive: 0x42c3ed, emissiveIntensity: .95, metalness: .55, roughness: .2 }, false);
  const mesh = (geometry, surface, parent = machine) => {
    const object = new THREE.Mesh(geometry, surface);
    parent.add(object);
    return object;
  };
  const torus = (radius, thickness, surface, parent = machine, arc = Math.PI * 2) => mesh(new THREE.TorusGeometry(radius, thickness, 6, Math.max(24, Math.ceil(112 * arc / (Math.PI * 2))), arc), surface, parent);
  const lineSegments = (points, color, opacity, parent = machine) => {
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    const object = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
    parent.add(object);
    return object;
  };
  // A closed bevel profile gives each orbital a substantial, flat-sided beam,
  // rather than a round wire. Its blue collector face points inward at the sun.
  function orbitalBeam(radius, radialDepth, width, bevel = .014) {
    const d = radialDepth / 2, w = width / 2;
    const profile = [[-d + bevel,-w], [d - bevel,-w], [d,-w + bevel], [d,w - bevel], [d - bevel,w], [-d + bevel,w], [-d,w - bevel], [-d,-w + bevel]];
    const vertices = [], indices = [];
    const segments = 192;
    for (let step = 0; step <= segments; step++) {
      const angle = step / segments * Math.PI * 2;
      for (const [offset, axial] of profile) vertices.push(Math.cos(angle) * (radius + offset), Math.sin(angle) * (radius + offset), axial);
    }
    for (let step = 0; step < segments; step++) for (let face = 0; face < profile.length; face++) {
      const a = step * 8 + face, b = step * 8 + (face + 1) % 8, c = a + 8, d = b + 8;
      indices.push(a,c,b,b,c,d);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return geometry;
  }
  const enamelUniforms = [];
  // Anodised crystalline armor with slowly shifting cool cosmic hues and a
  // narrow illuminated bevel. Reflections are evaluated in view space.
  function enamel(width, index) {
    const uTime = { value: 0 };
    enamelUniforms.push(uTime);
    const finish = new THREE.ShaderMaterial({
      uniforms: { halfWidth: { value: width / 2 }, band: { value: index }, uTime },
      vertexShader: `
        varying vec3 local, n, eye;
        void main() {
          vec4 v = modelViewMatrix * vec4(position, 1.);
          local = position;
          n = normalMatrix * normal;
          eye = -v.xyz;
          gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: `
        varying vec3 local, n, eye;
        uniform float halfWidth, band, uTime;
        vec3 coolShift(float phase) {
          // Cycles gracefully across sapphire -> aurora cyan -> glacier teal -> indigo -> violet.
          vec3 a = vec3(0.24, 0.44, 0.72);
          vec3 b = vec3(0.22, 0.30, 0.28);
          vec3 c = vec3(1.0, 1.0, 1.0);
          vec3 d = vec3(0.62, 0.40, 0.14);
          return clamp(a + b * cos(6.28318 * (c * phase + d)), 0.0, 1.0);
        }
        void main() {
          vec3 N = normalize(n), V = normalize(eye);
          vec3 R = reflect(-V, N);
          float fresnel = pow(max(0.,1. - abs(dot(N, V))), 2.);
          float az = atan(local.y,local.x);
          float edge = abs(local.z) / halfWidth;
          float bevel = smoothstep(.76, .94, edge);
          float light = dot(R, normalize(vec3(-.56,.83,.15)));
          float sweep = exp(-8. * abs(light - .24));
          float glint = pow(max(0.,dot(R,normalize(vec3(.4,-.85,.64)))),8.);
          float inlay = smoothstep(.91,.99,cos(az * 72.));
          float rail = 1. - smoothstep(.0,.085,abs(edge - .53));
          float wave = uTime * .055 + band * .16 + sin(az * 2. - uTime * .28) * .06;
          vec3 pearl = mix(vec3(.45,.88,1.), coolShift(wave) * 1.45, .72);
          vec3 deepTint = coolShift(wave + .12) * .42;
          vec3 metal = mix(vec3(.025,.055,.15) + deepTint * .35, mix(vec3(.12,.27,.44), deepTint * 1.3, .55), .48+.48*R.y);
          metal += mix(vec3(.18,.30,.56), pearl * .45, .5) * fresnel + pearl * sweep * .82;
          metal += vec3(1.,.78,.54)*glint*.72;
          metal += (.14*inlay + rail * (.24+.16*sin(az*9.+band-uTime*1.4))) * pearl;
          vec3 rim = mix(vec3(.96,.68,.38), pearl, mod(band,2.) * .75 + .25 * (.5 + .5 * sin(uTime * .3 + band)));
          rim *= .62 + .36*sin(az*4.+band+uTime*.45) + sweep + glint;
          gl_FragColor = vec4(mix(metal, rim+.2*metal, bevel), 1.);
        }`,
      toneMapped: false,
    });
    hardwareMaterials.push(finish);
    return finish;
  }
  const transform = new THREE.Object3D();
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const orbitals = [];
  // Distinct non-colliding radii (gap 0.14 > beam depth 0.112) allow complex
  // multi-axis gyroscopic precession without ever touching adjacent rings.
  const orbitalSpecs = [
    { radius: 1.66, width: .33, rotation: [1.18,-.22,-.17], spinZ:  .145, preX:  .068, preY:  .092, ampX: .30, ampY: .36 },
    { radius: 1.80, width: .31, rotation: [.28,.94,.22],    spinZ: -.118, preX: -.084, preY:  .061, ampX: .34, ampY: .28 },
    { radius: 1.94, width: .34, rotation: [.90,.35,.86],    spinZ:  .096, preX:  .057, preY: -.079, ampX: .28, ampY: .38 },
    { radius: 2.09, width: .29, rotation: [-.50,-.63,-.48], spinZ: -.082, preX: -.069, preY: -.054, ampX: .35, ampY: .30 },
    { radius: 2.23, width: .28, rotation: [.35,-.40,.80],   spinZ:  .068, preX:  .049, preY:  .066, ampX: .25, ampY: .32 },
  ];
  const collectorSurface = material({ color: 0x629dca, emissive: 0x216fb0, emissiveIntensity: .75, metalness: .7, roughness: .24 });
  const collectorGlint = material({ color: 0xffefdc, emissive: 0x86eaff, emissiveIntensity: .45, metalness: .62, roughness: .3 });
  let collectorCount = 0, inlayCount = 0;
  for (const [orbitalIndex, spec] of orbitalSpecs.entries()) {
    const mount = new THREE.Group();
    mount.rotation.set(...spec.rotation);
    const ring = new THREE.Group();
    mount.add(ring);
    machine.add(mount);
    mesh(orbitalBeam(spec.radius, .112, spec.width), enamel(spec.width, orbitalIndex), ring);
    // Beveled borders and inlaid circuits stay inside the hull's radial profile.
    for (const sign of [-1, 1]) {
      const lip = torus(spec.radius + .038, .011, brass, ring);
      lip.position.z = sign * (spec.width / 2 - .013);
      const innerLip = torus(spec.radius - .040, .008, trimMetal, ring);
      innerLip.position.z = sign * (spec.width / 2 - .005);
      for (let track = 0; track < 2; track++) {
        const trace = torus(spec.radius + .002, .008, navigationLight, ring, Math.PI * .23);
        trace.position.z = sign * (spec.width / 2 - .002);
        trace.rotation.z = track * Math.PI + orbitalIndex * .47 + sign * .24;
      }
    }
    const cells = 72, rows = 2;
    const collectors = new THREE.InstancedMesh(unitBox, collectorSurface, cells * rows);
    const glints = new THREE.InstancedMesh(unitBox, collectorGlint, cells);
    const inlays = new THREE.InstancedMesh(unitBox, hullInlay, cells * 2);
    const seams = [];
    for (let cell = 0; cell < cells; cell++) {
      const angle = cell / cells * Math.PI * 2;
      for (let row = 0; row < rows; row++) {
        transform.position.set(Math.cos(angle) * (spec.radius - .059), Math.sin(angle) * (spec.radius - .059), (row ? 1 : -1) * spec.width * .23);
        transform.rotation.set(0, 0, angle);
        transform.scale.set(.008, Math.PI * 2 * spec.radius / cells * .76, spec.width * .34);
        transform.updateMatrix();
        collectors.setMatrixAt(cell * rows + row, transform.matrix);
        const tint = new THREE.Color().setHSL(.53 + .045 * Math.sin(cell * 1.71 + orbitalIndex), .39, .37 + (cell % 7) * .025);
        collectors.setColorAt(cell * rows + row, tint);
      }
      transform.position.set(Math.cos(angle) * (spec.radius - .065), Math.sin(angle) * (spec.radius - .065), 0);
      transform.rotation.set(0, 0, angle);
      transform.scale.set(.009, Math.PI * 2 * spec.radius / cells * .60, .012);
      transform.updateMatrix();
      glints.setMatrixAt(cell, transform.matrix);
      for (const [side, sign] of [[0,-1],[1,1]]) {
        transform.position.set(Math.cos(angle) * spec.radius, Math.sin(angle) * spec.radius, sign * (spec.width / 2 - .004));
        transform.rotation.set(0, 0, angle);
        transform.scale.set(.058, Math.PI * 2 * spec.radius / cells * .79, .005);
        transform.updateMatrix();
        inlays.setMatrixAt(cell * 2 + side, transform.matrix);
        const tint = new THREE.Color().setHSL(.56 + (orbitalIndex % 2) * .025, .22, .21 + (cell % 5) * .021);
        inlays.setColorAt(cell * 2 + side, tint);
      }
      if (cell % 3 === 0) {
        const r = spec.radius + .055;
        seams.push(new THREE.Vector3(Math.cos(angle)*r, Math.sin(angle)*r, -spec.width*.36), new THREE.Vector3(Math.cos(angle)*r, Math.sin(angle)*r, spec.width*.36));
      }
    }
    ring.add(collectors, glints, inlays);
    lineSegments(seams, 0x80a9bb, .3, ring);
    orbitals.push({ group: ring, mount, base: spec.rotation, index: orbitalIndex, spec });
    collectorCount += cells * rows;
    inlayCount += cells * 2;
  }
  container.dataset.architecture = 'orbital-rings';
  container.dataset.orbitalBands = String(orbitals.length);
  container.dataset.collectorPanels = String(collectorCount);
  container.dataset.cityModules = '0';
  container.dataset.protrusions = '0';
  container.dataset.ringStyle = 'flush-panel';
  container.dataset.hullInlays = String(inlayCount);

  // Pre-baked seamless 2D noise texture replaces expensive 3D hash/noise calls per pixel.
  const nSize = 128;
  const nData = new Uint8Array(nSize * nSize * 4);
  const hash2 = (x, y) => { const s = Math.sin(((x % nSize + nSize) % nSize) * 127.1 + ((y % nSize + nSize) % nSize) * 311.7) * 43758.5453; return s - Math.floor(s); };
  const sampleSmooth = (u, v, freq) => {
    const x = u * freq, y = v * freq, ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const a = hash2(ix, iy), b = hash2(ix + 1, iy), c = hash2(ix, iy + 1), d = hash2(ix + 1, iy + 1);
    return (a + (b - a) * sx) + ((c + (d - c) * sx) - (a + (b - a) * sx)) * sy;
  };
  for (let y = 0; y < nSize; y++) for (let x = 0; x < nSize; x++) {
    const u = x / nSize, v = y / nSize;
    const r = Math.round(sampleSmooth(u, v, 8) * 255);
    const g = Math.round(sampleSmooth(u + 0.37, v + 0.19, 16) * 255);
    const b = Math.round(sampleSmooth(u + 0.71, v + 0.53, 32) * 255);
    const idx = (y * nSize + x) * 4;
    nData[idx] = r; nData[idx + 1] = g; nData[idx + 2] = b; nData[idx + 3] = 255;
  }
  const sunNoise = new THREE.DataTexture(nData, nSize, nSize, THREE.RGBAFormat);
  sunNoise.wrapS = sunNoise.wrapT = THREE.RepeatWrapping;
  sunNoise.minFilter = sunNoise.magFilter = THREE.LinearFilter;
  sunNoise.needsUpdate = true;

  // A contained procedural photosphere using fast seamless texture lookups.
  const sunUniforms = { uTime: { value: 0 }, uGlow: { value: 0 }, uNoise: { value: sunNoise } };
  const sun = mesh(new THREE.SphereGeometry(.68, 48, 32), new THREE.ShaderMaterial({
    uniforms: sunUniforms,
    vertexShader: `varying vec3 vPosition; varying vec3 vNormal; void main(){vPosition=position;vNormal=normalize(normalMatrix*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
    fragmentShader: `#ifdef GL_FRAGMENT_PRECISION_HIGH
      precision highp float;
      #else
      precision mediump float;
      #endif
      uniform float uTime; uniform float uGlow; uniform sampler2D uNoise; varying vec3 vPosition; varying vec3 vNormal;
      void main(){
        float t=uTime*.042;
        vec2 uv1=vPosition.xy*.62 + vec2(vPosition.z*.38, 0.);
        vec2 uv2=vPosition.yz*.68 - vec2(0., vPosition.x*.34);
        vec3 n1=texture2D(uNoise, uv1 + vec2(t, -t*.6)).rgb;
        vec3 n2=texture2D(uNoise, uv2 + vec2(-t*.7, t*.5) + n1.rg*.22).rgb;
        float swirls=n1.r*.36 + n2.r*.34 + n2.g*.19 + n1.b*.11;
        float veins=pow(1.-abs(2.*swirls-1.),5.5);
        float face=clamp(normalize(vNormal).z,0.,1.);
        float heat=clamp(face*.56 + swirls*.78 + veins*.16 + uGlow*.16,0.,1.);
        vec3 col=mix(vec3(1.,.27,.08),vec3(1.,.75,.33),smoothstep(.22,.73,heat));
        col=mix(col, vec3(1.,.995,.93),smoothstep(.67,1.,heat));
        col+=vec3(.21,.46,.56)*pow(1.-face,3.);
        gl_FragColor=vec4(col,1.);
      }`,
    toneMapped: false,
  }));
  const prominences = new THREE.Group();
  machine.add(prominences);
  const plasmaUniforms = { uTime: { value: 0 } };
  const plasma = new THREE.ShaderMaterial({
    uniforms: plasmaUniforms, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
    vertexShader: `uniform float uTime;attribute float aSeed;varying vec2 vUv;varying float vSeed;
      void main(){vUv=uv;vSeed=aSeed;float wave=sin(uv.x*17.-uTime*2.4+aSeed+uv.y*6.283)*sin(uv.x*7.+uTime*1.1);vec3 p=position+normal*wave*.009*(1.-uv.x);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader: `#ifdef GL_FRAGMENT_PRECISION_HIGH
      precision highp float;
      #else
      precision mediump float;
      #endif
      uniform float uTime;varying vec2 vUv;varying float vSeed;
      float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      void main(){float t=vUv.x;float streams=.5+.5*sin(t*25.-uTime*3.8+vSeed+sin(vUv.y*12.+uTime)*1.7);float fine=.5+.5*sin(t*49.-uTime*5.+vUv.y*19.);float ridges=pow(streams,.8)*(.6+fine*.4);float cycle=fract(uTime*(.065+fract(vSeed)*.035)+vSeed*.137);float presence=smoothstep(.05,.2,cycle)*(1.-smoothstep(.43,.65,cycle));float fade=smoothstep(0.,.08,t)*(1.-smoothstep(.68,1.,t));float volume=.3+.7*abs(sin(vUv.y*6.283));vec3 orange=vec3(1.,.28,.065),pink=vec3(1.,.16,.39),hot=vec3(1.,.83,.49);vec3 col=mix(orange,pink,smoothstep(.36,1.,t));col=mix(col,hot,pow(ridges,2.)*(1.-t)*.7);float alpha=presence*fade*volume*(.1+ridges*.46);gl_FragColor=vec4(col*(.8+ridges*.55),alpha);}`,
  });
  function taperedPlume(curve, width, seed) {
    const segments = 34, sides = 7;
    const vertices = [], uvs = [], seeds = [], indices = [];
    const ref = new THREE.Vector3(0, 0, 1);
    for (let step = 0; step <= segments; step++) {
      const t = step / segments, center = curve.getPointAt(t), tangent = curve.getTangentAt(t);
      const side = new THREE.Vector3().crossVectors(tangent, Math.abs(tangent.z) > .92 ? new THREE.Vector3(0, 1, 0) : ref).normalize();
      const up = new THREE.Vector3().crossVectors(tangent, side).normalize();
      const radius = .002 + width * Math.pow(1 - t, 1.15) * (.55 + Math.sin(t * Math.PI) * .65);
      for (let edge = 0; edge <= sides; edge++) {
        const angle = edge / sides * Math.PI * 2;
        const point = center.clone().addScaledVector(side, Math.cos(angle) * radius).addScaledVector(up, Math.sin(angle) * radius);
        vertices.push(point.x, point.y, point.z);uvs.push(t, edge / sides);seeds.push(seed);
        if (step < segments && edge < sides) {const a = step * (sides + 1) + edge, b = a + sides + 1;indices.push(a,b,a+1,b,b+1,a+1);}
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setAttribute('aSeed', new THREE.Float32BufferAttribute(seeds, 1));
    geometry.setIndex(indices);geometry.computeVertexNormals();
    return mesh(geometry, plasma, prominences);
  }
  let wispSeed = 73421;
  const randomWisp = () => {wispSeed = wispSeed * 16807 % 2147483647;return (wispSeed - 1) / 2147483646;};
  const wispCount = 6;
  // Small, independently fading arches stay at the star's surface. No plasma
  // reaches the collector shell; height, curl, width and timing vary per wisp.
  for (let index = 0; index < wispCount; index++) {
    const angle = (index + randomWisp() * .55) * Math.PI * 2 / wispCount;
    const height = .075 + randomWisp() * .105;
    const curl = .055 + randomWisp() * .055;
    const radial = new THREE.Vector3(Math.cos(angle), Math.sin(angle), 0);
    const tangent = new THREE.Vector3(-Math.sin(angle), Math.cos(angle), 0);
    const point = (radius, sweep, z) => radial.clone().multiplyScalar(radius).addScaledVector(tangent, sweep).add(new THREE.Vector3(0,0,z));
    taperedPlume(new THREE.CatmullRomCurve3([point(.61,-curl*.5,.17),point(.7+height*.3,-curl*.7,.17),point(.68+height,curl*.35,.12),point(.66,curl,.1)]),.01+randomWisp()*.009,index*.93+randomWisp());
  }
  container.dataset.plasmaPlumes = String(wispCount);

  // A billboard at the star's depth lets the foreground collectors eclipse
  // individual rays. Reuse the star clock and glow, without a bloom pass.
  const corona = mesh(new THREE.PlaneGeometry(5.9, 5.9), new THREE.ShaderMaterial({
    uniforms: sunUniforms, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, toneMapped: false,
    vertexShader: `
      varying vec2 p;
      void main(){
        p = position.xy;
        vec4 center = modelViewMatrix[3];
        gl_Position = projectionMatrix * (center + vec4(p,0.,0.));
      }`,
    fragmentShader: `
      varying vec2 p;
      uniform float uTime, uGlow;
      void main(){
        float r=length(p);
        if(r>2.94 || r<.65) discard;
        float d=max(0.,r-.68);
        float a=atan(p.y,p.x), t=uTime*.19;
        float theta=a+.046*sin(a*6.+t+d*4.)+.032*sin(13.*a-t*.9);
        float rays=.5+.5*sin(39.*theta+t+2.*sin(17.*a-t));
        rays*=.62+.38*sin(57.*theta-t*1.7);
        float fan=.55+.28*sin(7.*a+t)+.17*sin(22.*theta-t);
        float flame=exp(-d*(5.9-3.1*fan))*(.46+.71*rays);
        vec3 amber=vec3(1.,.55,.18);
        vec3 plasma=amber*(flame+.23*exp(-d*1.88)) + vec3(1.,.88,.59)*exp(-d*19.);
        float spikes=exp(-abs(p.y)*68.)*.42 + exp(-abs(p.x)*65.)*.19;
        plasma += vec3(1.,.87,.64)*spikes*exp(-d*1.45);
        float dust=.34+.13*sin(8.*a+t+d*5.)+.1*sin(16.*theta-t);
        vec3 haze=mix(vec3(.09,.37,.78),vec3(.40,.26,.84),.5+.5*sin(a*3.-t*.34));
        plasma+=haze*dust*exp(-2.8*pow(abs(r-1.91),2.));
        plasma*=1.-smoothstep(1.88,2.68,r);
        gl_FragColor=vec4(plasma*(1.+uGlow*.52),1.);
      }`,
  }), scene);
  container.dataset.satellites = String(container.parentElement.querySelectorAll('.light-globe').length);

  // Streams of starlight skim the collectors. Pack the individual threads
  // into a single draw call and let the hull occlude their far sides.
  const paths = [], light = [];
  for (let strand = 0; strand < 8; strand++) {
    const angle = new THREE.Euler(.62 + (strand % 3) * .7, strand * .31, .83 * strand);
    const color = new THREE.Color(strand % 2 ? 0x8ddaff : 0xffd68f);
    const radius = strand < 4 ? 2.34 + strand * .055 : 1.05 + (strand - 4) * .12;
    for (let i = 0; i < 120; i++) {
      for (const step of [i, i+1]) {
        const phase = step / 120;
        const a = phase * Math.PI * 1.42 + strand * 2.3;
        const r = radius + Math.sin(a*3. + strand) * .038;
        const p = new THREE.Vector3(Math.cos(a)*r, Math.sin(a)*r, .13*Math.sin(a*2)).applyEuler(angle);
        paths.push(p.x,p.y,p.z);
        const k = Math.sin(Math.PI*phase) * (.23 + .36*Math.pow(.5+.5*Math.cos(a*7),14));
        light.push(color.r*k, color.g*k, color.b*k);
      }
    }
  }
  const streamGeometry = new THREE.BufferGeometry();
  streamGeometry.setAttribute('position',new THREE.Float32BufferAttribute(paths,3));
  streamGeometry.setAttribute('color',new THREE.Float32BufferAttribute(light,3));
  const streams = new THREE.LineSegments(streamGeometry,new THREE.LineBasicMaterial({
    transparent:true, blending:THREE.AdditiveBlending, depthWrite:false, vertexColors:true, opacity:.64, toneMapped:false
  }));
  machine.add(streams);

  const photonPositions = new Float32Array(420 * 3);
  for (let index = 0; index < 420; index++) {
    const a = index * 2.399963;
    const radius = .80 + (index * 37 % 100) / 100 * 1.73;
    const y = (index / 419 * 2 - 1) * radius;
    const r = Math.sqrt(Math.max(0, radius * radius - y * y));
    photonPositions.set([Math.cos(a) * r, y, Math.sin(a) * r], index * 3);
  }
  const photonGeometry = new THREE.BufferGeometry();
  photonGeometry.setAttribute('position', new THREE.BufferAttribute(photonPositions, 3));
  const photons = new THREE.Points(photonGeometry, new THREE.PointsMaterial({ color: 0xffefd3, size: .018, transparent: true, opacity: .61, blending: THREE.AdditiveBlending, depthWrite: false }));
  machine.add(photons);

  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let requestedPause = false;
  let inView = true;
  let disposed = false;
  let lost = false;
  let cleaned = false;
  let animation = 0;
  let lastTime = 0;
  let elapsed = 0;
  let drag = null;
  let dragX = -.1;
  let dragY = 0;
  let pointerTiltX = 0;
  let pointerTiltY = 0;
  let glowPointer = null;
  let sunGlow = 0;
  const corePosition = new THREE.Vector3();
  const coreProjection = new THREE.Vector3();
  const coreEdge = new THREE.Vector3();
  const cameraRight = new THREE.Vector3();
  let reduceMotion = motionQuery.matches;
  const isPaused = () => requestedPause || reduceMotion;
  const schedule = () => { if (!disposed && !lost && !animation) animation = requestAnimationFrame(frame); };
  function updateSunGlow(delta, active) {
    // Proximity is measured against the projected star rather than the panel.
    // This stays accurate after drag rotation, responsive sizing, and floating.
    machine.updateMatrixWorld(true);
    sun.getWorldPosition(corePosition);
    coreProjection.copy(corePosition).project(camera);
    cameraRight.setFromMatrixColumn(camera.matrixWorld, 0).multiplyScalar(.68);
    coreEdge.copy(corePosition).add(cameraRight).project(camera);
    const cx = (coreProjection.x + 1) / 2;
    const cy = (1 - coreProjection.y) / 2;
    const width = canvas.clientWidth, height = canvas.clientHeight;
    const radius = Math.max(1, Math.abs(coreEdge.x - coreProjection.x) * width / 2);
    const distance = glowPointer ? Math.hypot((glowPointer.x - cx) * width, (glowPointer.y - cy) * height) : Infinity;
    const target = inView && !document.hidden ? 1 - THREE.MathUtils.smoothstep(distance, radius * .7, radius * 2.05) : 0;
    sunGlow = active ? THREE.MathUtils.lerp(sunGlow, target, 1 - Math.exp(-Math.max(delta, .016) * 8)) : target;
    if (Math.abs(sunGlow - target) < .001) sunGlow = target;
    sunUniforms.uGlow.value = sunGlow;
    sunLight.intensity = 17 + sunGlow * 4;
    corona.position.copy(corePosition);
    container.dataset.sunGlow = sunGlow.toFixed(3);
    container.dataset.sunCoreX = cx.toFixed(4);
    container.dataset.sunCoreY = cy.toFixed(4);
  }
  function isElementInViewport() {
    if (!container || !container.isConnected) return false;
    const rect = container.getBoundingClientRect();
    const vh = window.innerHeight || document.documentElement.clientHeight || 1000;
    const vw = window.innerWidth || document.documentElement.clientWidth || 1000;
    return rect.bottom >= -80 && rect.top <= vh + 80 && rect.right >= -80 && rect.left <= vw + 80;
  }
  const colorScratch = new THREE.Color();
  function frame(time) {
    animation = 0;
    if (disposed || lost) return;
    const active = !isPaused() && inView && !document.hidden;
    if (active !== container.hasAttribute('data-orbiting')) container.toggleAttribute('data-orbiting', active);
    const timestamp = typeof time === 'number' && Number.isFinite(time) ? time : performance.now();
    if (active && lastTime && timestamp - lastTime < 16) { schedule(); return; }
    const delta = active && lastTime ? Math.min((timestamp - lastTime) / 1000, .06) : 0;
    lastTime = active ? timestamp : 0;
    elapsed += delta;
    machine.rotation.set(.1 + dragY + pointerTiltY, dragX + elapsed * .045 + pointerTiltX, -.13 + Math.sin(elapsed * .14) * .04);
    machine.position.y = Math.sin(elapsed * .45) * .045;
    sunUniforms.uTime.value = elapsed;
    plasmaUniforms.uTime.value = elapsed;
    for (const u of enamelUniforms) u.value = elapsed;
    sun.rotation.y = elapsed * .06;
    prominences.rotation.z = elapsed * .048;

    // Complex non-colliding multi-axis gyroscopic choreography for the five rings.
    for (const orbital of orbitals) {
      const { spec, index } = orbital;
      orbital.group.rotation.z = elapsed * spec.spinZ + Math.sin(elapsed * .11 + index * 1.2) * .12;
      orbital.mount.rotation.x = orbital.base[0] + Math.sin(elapsed * spec.preX + index * 1.37) * spec.ampX;
      orbital.mount.rotation.y = orbital.base[1] + Math.cos(elapsed * spec.preY + index * .93) * spec.ampY + elapsed * (index % 2 ? -.024 : .024);
      orbital.mount.rotation.z = orbital.base[2] + Math.sin(elapsed * (spec.preX * .68) + index * 2.1) * .18;
    }

    // Slow cool-spectrum color shift across the solar panels, inlays & traces
    // (cyan -> teal -> sapphire -> indigo -> aurora violet -> cyan).
    const hueCycle = .59 + .12 * Math.sin(elapsed * .24);
    const traceHue = .55 + .14 * Math.sin(elapsed * .31 + 1.4);
    collectorSurface.color.setHSL(hueCycle, .56, .58);
    collectorSurface.emissive.setHSL(hueCycle - .03, .72, .38);
    collectorSurface.emissiveIntensity = .82 + .18 * Math.sin(elapsed * .62);
    trimMetal.emissive.setHSL(traceHue, .78, .56);
    trimMetal.emissiveIntensity = .58 + .16 * Math.sin(elapsed * .54 + .8);
    navigationLight.emissive.setHSL(traceHue, .88, .62);
    navigationLight.emissiveIntensity = .95 + .22 * Math.sin(elapsed * 1.15);
    colorScratch.setHSL(.60 + .11 * Math.cos(elapsed * .21), .62, .26);
    hullInlay.emissive.copy(colorScratch);

    streams.rotation.z = elapsed * .088;
    streams.rotation.x = Math.sin(elapsed * .17) * .12;
    photons.rotation.y = -elapsed * .072;
    collectorGlint.emissive.setHSL(traceHue - .02, .75, .74);
    collectorGlint.emissiveIntensity = .44 + Math.sin(elapsed * .7) * .10;

    updateSunGlow(delta, active);
    renderer.render(scene, camera);
    if (active) schedule();
  }

  let cachedBounds = null;
  const resize = () => {
    if (disposed || lost) return;
    cachedBounds = container.getBoundingClientRect();
    const { width, height } = cachedBounds;
    if (!width || !height) {
      requestAnimationFrame(() => {
        if (!disposed && !lost && container.isConnected) {
          const fresh = container.getBoundingClientRect();
          if (fresh.width && fresh.height) resize();
        }
      });
      return;
    }
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    const panel = container.parentElement?.getBoundingClientRect() || cachedBounds;
    const baseHeight = Math.max(1, panel.height);
    camera.position.z = 10.05 * (baseHeight / Math.min(Math.max(1, panel.width), Math.max(1, baseHeight - 72))) * (height / baseHeight);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    inView = isElementInViewport();
    schedule();
  };
  const onScroll = () => {
    cachedBounds = null;
    const visible = isElementInViewport();
    if (inView !== visible) {
      inView = visible;
      lastTime = 0;
      schedule();
    }
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', resize, { passive: true });
  const resizeObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null;
  resizeObserver?.observe(container);
  const intersectionObserver = typeof IntersectionObserver === 'function' ? new IntersectionObserver(([entry]) => {
    inView = entry ? entry.isIntersecting : isElementInViewport();
    lastTime = 0;
    schedule();
  }, { rootMargin: '80px' }) : null;
  intersectionObserver?.observe(container);
  const visibility = () => {
    reduceMotion = motionQuery.matches;
    inView = isElementInViewport();
    lastTime = 0;
    schedule();
  };
  document.addEventListener('visibilitychange', visibility);
  window.addEventListener('focus', visibility);
  window.addEventListener('pageshow', visibility);
  motionQuery.addEventListener('change', visibility);

  const pointerDown = event => {
    if (!event.isPrimary || event.button !== 0) return;
    drag = { x: event.clientX, y: event.clientY, startX: dragX, startY: dragY, touch: event.pointerType === 'touch', active: event.pointerType !== 'touch', id: event.pointerId };
    if (drag.active) { canvas.setPointerCapture(event.pointerId); canvas.style.cursor = 'grabbing'; }
  };
  const pointerMove = event => {
    if (event.pointerType !== 'touch') {
      const bounds = cachedBounds || (cachedBounds = canvas.getBoundingClientRect());
      glowPointer = {x: (event.clientX - bounds.left) / bounds.width, y: (event.clientY - bounds.top) / bounds.height};
      schedule();
      if (!drag && !isPaused()) {
        pointerTiltX = ((event.clientX - bounds.left) / bounds.width - .5) * .1;
        pointerTiltY = ((event.clientY - bounds.top) / bounds.height - .5) * .08;
      }
    }
    if (!drag) return;
    if (event.pointerId !== drag.id) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (drag.touch && !drag.active) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { drag = null; return; }
      if (Math.abs(dx) < 9 || Math.abs(dx) <= Math.abs(dy) * 1.2) return;
      drag.active = true;
      canvas.setPointerCapture(event.pointerId);
    }
    dragX = drag.startX + dx * .006;
    dragY = Math.max(-.8, Math.min(.8, drag.startY + dy * .004));
    schedule();
  };
  const pointerUp = event => {
    if (drag && event.pointerId === drag.id && canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    drag = null;
    canvas.style.cursor = 'grab';
  };
  const pointerLeave = () => { glowPointer = null; if (!drag) pointerTiltX = pointerTiltY = 0; schedule(); };
  const contextLost = event => {
    event.preventDefault();
    if (lost || disposed) return;
    lost = true;
    cleanup();
    mountDysonFallback(container);
    onStatus?.('fallback');
  };
  const listeners = { pointerdown: pointerDown, pointermove: pointerMove, pointerup: pointerUp, pointercancel: pointerUp, lostpointercapture: pointerUp, pointerleave: pointerLeave, webglcontextlost: contextLost };
  for (const [event, listener] of Object.entries(listeners)) canvas.addEventListener(event, listener);

  function cleanup() {
    if (cleaned) return;
    cleaned = true;
    container.removeAttribute('data-orbiting');
    cancelAnimationFrame(animation);
    animation = 0;
    resizeObserver?.disconnect();
    intersectionObserver?.disconnect();
    window.removeEventListener('resize', resize);
    window.removeEventListener('scroll', onScroll);
    document.removeEventListener('visibilitychange', visibility);
    window.removeEventListener('focus', visibility);
    window.removeEventListener('pageshow', visibility);
    motionQuery.removeEventListener('change', visibility);
    for (const [event, listener] of Object.entries(listeners)) canvas.removeEventListener(event, listener);
    const geometries = new Set();
    const materials = new Set();
    const textures = new Set();
    scene.traverse(object => {
      if (object.geometry) geometries.add(object.geometry);
      if (object.material) for (const surface of Array.isArray(object.material) ? object.material : [object.material]) { materials.add(surface); if (surface.map) textures.add(surface.map); }
      object.dispose?.();
    });
    for (const geometry of geometries) geometry.dispose();
    for (const texture of textures) texture.dispose();
    sunNoise.dispose();
    for (const surface of materials) surface.dispose();
    renderer.dispose();
  }
  resize();
  schedule();
  onStatus?.(isPaused() ? 'paused' : 'online');
  return {
    setPaused(value) { requestedPause = Boolean(value); lastTime = 0; schedule(); if (!lost && !disposed) onStatus?.(isPaused() ? 'paused' : 'online'); },
    setMode(value) { if (disposed || lost) return; for (const surface of hardwareMaterials) surface.wireframe = value === 'schematic'; schedule(); },
    dispose() { if (disposed) return; disposed = true; cleanup(); container.replaceChildren(); }
  };
}
