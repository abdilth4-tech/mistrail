/*
 * MISTRAIL — Landing: adegan 3D (Three.js r160)
 *  1) Hero: lanskap lereng dengan garis kontur bercahaya, sungai mengalir, node sensor berdenyut,
 *     paket LoRa menuju gateway, dan hujan.
 *  2) Model 3D stasiun MISTRAIL yang bisa diputar (anemometer berputar, sinyal LoRa memancar).
 * Rendering berhenti saat kanvas di luar layar; menghormati prefers-reduced-motion.
 */
import * as THREE from 'three';

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mobile = matchMedia('(max-width: 760px)').matches;
const DPR = Math.min(devicePixelRatio || 1, mobile ? 1.5 : 1.75);

function supportsWebGL() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; }
}

function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(.2, 'rgba(255,255,255,.75)');
  grd.addColorStop(.5, 'rgba(255,255,255,.18)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** Jalankan loop render hanya saat elemen terlihat. */
function runWhenVisible(el, frame) {
  let visible = false, raf = 0;
  const loop = (t) => { frame(t / 1000); if (visible && !reduce) raf = requestAnimationFrame(loop); };
  new IntersectionObserver(([en]) => {
    visible = en.isIntersecting;
    cancelAnimationFrame(raf);
    if (visible) raf = requestAnimationFrame(loop);
  }, { threshold: 0 }).observe(el);
  frame(0);
}

// ---------------------------------------------------------------- noise
function hash2(x, y) { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y) { let s = 0, a = .5, f = 1; for (let i = 0; i < 5; i++) { s += a * vnoise(x * f, y * f); f *= 2.03; a *= .5; } return s; }
const riverX = (z) => 1.2 * Math.sin(z * 0.18) + 0.6 * Math.sin(z * 0.41 + 1.3);
function terrainH(x, z) {
  let h = fbm(x * 0.11 + 3.1, z * 0.11 + 7.7) * 4.2;
  h += Math.max(0, -z) * 0.22;                          // pegunungan meninggi ke belakang
  const d = Math.abs(x - riverX(z));
  const valley = Math.min(1, d / 4.5);
  h *= 0.18 + 0.82 * valley * valley * (3 - 2 * valley);   // lembah sungai
  return h - 1.2;
}

// ================================================================ HERO
function hero() {
  const canvas = document.getElementById('hero3d');
  if (!canvas) return;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(DPR);
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);
  const glow = glowTexture();

  // --- Lanskap dengan kontur bercahaya
  const SIZE = 44, SEG = mobile ? 120 : 200;
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, terrainH(pos.getX(i), pos.getZ(i)));
  geo.computeVertexNormals();
  const terrainMat = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: { uTime: { value: 0 }, uGw: { value: new THREE.Vector2(3.5, 12) } },
    vertexShader: `
      varying float vH; varying vec3 vW; varying float vDepth; varying vec3 vN;
      void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; vH = position.y; vN = normal;
        vec4 mv = viewMatrix * w; vDepth = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `
      uniform float uTime; uniform vec2 uGw;
      varying float vH; varying vec3 vW; varying float vDepth; varying vec3 vN;
      void main(){
        float k = vH * 2.4;
        float f = abs(fract(k - 0.5) - 0.5) / max(fwidth(k), 1e-4);
        float line = 1.0 - min(f, 1.0);
        float major = 1.0 - min(abs(fract(vH * 0.6 - 0.5) - 0.5) / max(fwidth(vH * 0.6), 1e-4), 1.0);
        float shade = clamp(dot(normalize(vN), normalize(vec3(-0.4, 0.9, 0.3))), 0.0, 1.0);
        vec3 base = mix(vec3(0.012,0.03,0.05), vec3(0.03,0.09,0.11), smoothstep(-1.0, 5.0, vH)) * (0.55 + 0.6 * shade);
        vec3 teal = vec3(0.18, 0.83, 0.75);
        vec3 gold = vec3(0.91, 0.80, 0.56);
        vec3 lineC = mix(teal, gold, smoothstep(3.5, 7.5, vH));
        // gelombang pindai dari gateway
        float d = distance(vW.xz, uGw);
        float wave = smoothstep(1.2, 0.0, abs(mod(d - uTime * 4.0, 26.0) - 0.6));
        vec3 col = base + lineC * line * 0.55 + lineC * major * 0.35 + teal * wave * 0.35 * (0.4 + line);
        float fade = smoothstep(46.0, 14.0, vDepth);
        float edge = smoothstep(22.0, 15.0, max(abs(vW.x), abs(vW.z)));
        gl_FragColor = vec4(col, fade * edge);
      }`
  });
  const terrain = new THREE.Mesh(geo, terrainMat);
  scene.add(terrain);

  // --- Sungai mengalir
  const rpts = [];
  for (let z = -20; z <= 20; z += 1.5) rpts.push(new THREE.Vector3(riverX(z), terrainH(riverX(z), z) + 0.08, z));
  const rCurve = new THREE.CatmullRomCurve3(rpts);
  const riverMat = new THREE.ShaderMaterial({
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform float uTime; varying vec2 vUv;
      void main(){ float flow = 0.55 + 0.45 * sin((vUv.x * 60.0 - uTime * 3.0)); float edge = smoothstep(0.5, 0.0, abs(vUv.y - 0.5));
        float fade = smoothstep(0.0, 0.15, vUv.x) * smoothstep(1.0, 0.85, vUv.x);
        gl_FragColor = vec4(vec3(0.25, 0.55, 1.0) * flow * 1.4, edge * fade * 0.9); }`
  });
  scene.add(new THREE.Mesh(new THREE.TubeGeometry(rCurve, 200, 0.09, 8, false), riverMat));

  // --- Node sensor
  const LV = { awas: 0xEF4444, siaga: 0xF97316, waspada: 0xEAB308, normal: 0x22C55E };
  const NODES = [
    ['N01', .8, .7, 'awas'], ['N02', 1.9, .5, 'siaga'], ['N03', 3.1, .9, 'waspada'], ['N04', 2.0, 1.4, 'waspada'],
    ['N05', .6, 1.8, 'siaga'], ['N06', 3.4, 1.9, 'waspada'], ['N07', 1.3, 2.4, 'siaga'], ['N08', 2.3, 2.5, 'waspada'],
    ['N09', 3.0, 3.0, 'siaga'], ['N10', .9, 3.3, 'siaga'], ['N11', 3.5, 3.5, 'normal'], ['N12', 2.4, 3.6, 'waspada']
  ];
  const toScene = (xk, yk) => { const x = (xk - 2.1) * 7.2, z = (yk - 2.6) * 7.0; return new THREE.Vector3(x, terrainH(x, z), z); };
  const gwPos = toScene(2.6, 4.25); gwPos.y += 0.0;
  terrainMat.uniforms.uGw.value.set(gwPos.x, gwPos.z);
  const nodes = [];
  const beamGeo = new THREE.CylinderGeometry(0.035, 0.035, 1, 8); beamGeo.translate(0, 0.5, 0);
  const ringGeo = new THREE.RingGeometry(0.85, 1, 48); ringGeo.rotateX(-Math.PI / 2);
  NODES.forEach(([id, xk, yk, lv], i) => {
    const p = toScene(xk, yk), color = new THREE.Color(LV[lv]);
    const g = new THREE.Group(); g.position.copy(p);
    const h = 1.1 + (lv === 'awas' ? 0.9 : lv === 'siaga' ? 0.4 : 0);
    const beam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .85, blending: THREE.AdditiveBlending, depthWrite: false }));
    beam.scale.y = h; g.add(beam);
    const head = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    head.position.y = h; head.scale.setScalar(lv === 'awas' ? 1.5 : 1.0); g.add(head);
    const base = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: .6 }));
    base.position.y = .05; base.scale.setScalar(1.4); g.add(base);
    const rings = [0, 1].map(k => {
      const r = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      r.position.y = .06; r.userData.phase = k * .5 + i * .13; g.add(r); return r;
    });
    scene.add(g);
    nodes.push({ g, head, rings, top: p.clone().add(new THREE.Vector3(0, h, 0)), lv, speed: lv === 'awas' ? 1.6 : lv === 'siaga' ? 1.1 : .7 });
  });

  // --- Gateway
  const gw = new THREE.Group(); gw.position.copy(gwPos);
  const gwBeam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: 0xE8CB8F, transparent: true, opacity: .9, blending: THREE.AdditiveBlending, depthWrite: false }));
  gwBeam.scale.y = 3.2; gw.add(gwBeam);
  const gwHead = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xE8CB8F, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  gwHead.position.y = 3.2; gwHead.scale.setScalar(2.4); gw.add(gwHead);
  const gwRing = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xE8CB8F, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  gwRing.position.y = .06; gw.add(gwRing);
  scene.add(gw);
  const gwTop = gwPos.clone().add(new THREE.Vector3(0, 3.2, 0));

  // --- Tautan LoRa (busur) + paket data
  const packets = [];
  const pktMat = new THREE.SpriteMaterial({ map: glow, color: 0x5EEAD4, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
  nodes.forEach((n, i) => {
    const mid = n.top.clone().lerp(gwTop, .5); mid.y += 2.2 + n.top.distanceTo(gwTop) * 0.12;
    const curve = new THREE.QuadraticBezierCurve3(n.top, mid, gwTop);
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(48)),
      new THREE.LineBasicMaterial({ color: 0x2DD4BF, transparent: true, opacity: .16, blending: THREE.AdditiveBlending, depthWrite: false }));
    scene.add(line);
    const s = new THREE.Sprite(pktMat); s.scale.setScalar(.45); scene.add(s);
    packets.push({ curve, s, off: (i * .173) % 1, speed: .18 + (i % 4) * .03 });
  });

  // --- Hujan (garis miring)
  const DROPS = mobile ? 700 : 1600;
  const rainGeo = new THREE.BufferGeometry();
  const rp = new Float32Array(DROPS * 6), rv = new Float32Array(DROPS);
  const seedDrop = (i, y) => {
    const x = (Math.random() - .5) * 40, z = (Math.random() - .5) * 40, yy = y ?? Math.random() * 18;
    rp.set([x, yy, z, x + .12, yy + .55, z], i * 6); rv[i] = 14 + Math.random() * 8;
  };
  for (let i = 0; i < DROPS; i++) seedDrop(i);
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rp, 3));
  const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: 0x9ADBFF, transparent: true, opacity: .22, blending: THREE.AdditiveBlending, depthWrite: false }));
  scene.add(rain);

  // --- Kamera & interaksi
  const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  addEventListener('pointermove', e => { mouse.tx = e.clientX / innerWidth - .5; mouse.ty = e.clientY / innerHeight - .5; }, { passive: true });
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h;
    camera.fov = w < 760 ? 55 : 40; camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize); resize();

  let last = 0;
  runWhenVisible(canvas, (t) => {
    const dt = Math.min(.05, t - last || .016); last = t;
    mouse.x += (mouse.tx - mouse.x) * .04; mouse.y += (mouse.ty - mouse.y) * .04;
    const sc = Math.min(1, scrollY / innerHeight);
    const ang = Math.sin(t * .05) * .22 + mouse.x * .35 + (mobile ? 0 : -.18);
    const R = 25 - sc * 6, H = 10.5 + mouse.y * 2 - sc * 2;
    camera.position.set(Math.sin(ang) * R + (mobile ? 0 : -4), H, Math.cos(ang) * R);
    camera.lookAt(mobile ? 0 : -3.5, 0.6, 0);

    terrainMat.uniforms.uTime.value = t; riverMat.uniforms.uTime.value = t;
    for (const n of nodes) {
      for (const r of n.rings) {
        const p = ((t * n.speed * .5 + r.userData.phase) % 1);
        r.scale.setScalar(.2 + p * (n.lv === 'awas' ? 2.6 : 1.7)); r.material.opacity = (1 - p) * .7;
      }
      n.head.material.opacity = .75 + .25 * Math.sin(t * n.speed * 4);
    }
    const gp = (t * .35) % 1; gwRing.scale.setScalar(.3 + gp * 4); gwRing.material.opacity = (1 - gp) * .8;
    for (const p of packets) {
      const u = (t * p.speed + p.off) % 1;
      p.s.position.copy(p.curve.getPoint(u)); p.s.material.opacity = Math.sin(u * Math.PI);
    }
    if (!reduce) {
      for (let i = 0; i < DROPS; i++) {
        const o = i * 6, dy = rv[i] * dt;
        rp[o + 1] -= dy; rp[o + 4] -= dy; rp[o] -= dy * .2; rp[o + 3] -= dy * .2;
        if (rp[o + 1] < -2) seedDrop(i, 16 + Math.random() * 4);
      }
      rainGeo.attributes.position.needsUpdate = true;
    }
    renderer.render(scene, camera);
  });
}

// ================================================================ STATION
function station() {
  const canvas = document.getElementById('station3d'), stage = document.getElementById('stage');
  if (!canvas) return;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(DPR);
  renderer.shadowMap.enabled = !mobile;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, .1, 100);
  const glow = glowTexture();

  scene.add(new THREE.HemisphereLight(0xBFEFFF, 0x0A0F18, .7));
  const sun = new THREE.DirectionalLight(0xFFF4E0, 2.2); sun.position.set(4, 8, 5); sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024); sun.shadow.camera.left = -4; sun.shadow.camera.right = 4; sun.shadow.camera.top = 6; sun.shadow.camera.bottom = -3;
  scene.add(sun);
  const rim = new THREE.PointLight(0x2DD4BF, 30, 14); rim.position.set(-3.5, 3, -3); scene.add(rim);
  const rim2 = new THREE.PointLight(0xE8CB8F, 14, 12); rim2.position.set(3.5, 1.5, -2.5); scene.add(rim2);

  const metal = new THREE.MeshStandardMaterial({ color: 0xA7B2C2, metalness: .85, roughness: .3 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1B2638, metalness: .6, roughness: .4 });
  const white = new THREE.MeshStandardMaterial({ color: 0xE9EEF4, metalness: .1, roughness: .45 });
  const teal = new THREE.MeshStandardMaterial({ color: 0x2DD4BF, emissive: 0x14B8A6, emissiveIntensity: 1.6, roughness: .3 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xE8CB8F, metalness: .9, roughness: .25 });

  const rig = new THREE.Group(); scene.add(rig);
  const shadowAll = (o) => o.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });

  // Tanah + penampang tanah
  const gtex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d');
    g.fillStyle = '#0B1424'; g.fillRect(0, 0, 512, 512);
    g.strokeStyle = 'rgba(45,212,191,.18)'; g.lineWidth = 1;
    for (let i = 0; i <= 512; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 512); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(512, i); g.stroke(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const ground = new THREE.Mesh(new THREE.CircleGeometry(2.6, 64), new THREE.MeshStandardMaterial({ map: gtex, roughness: .9, metalness: .1, transparent: true, opacity: .95 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; rig.add(ground);
  const edge = new THREE.Mesh(new THREE.TorusGeometry(2.6, .012, 8, 128), new THREE.MeshBasicMaterial({ color: 0x2DD4BF, transparent: true, opacity: .6 }));
  edge.rotation.x = Math.PI / 2; rig.add(edge);
  const soil = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 1.5, 48, 1, true), new THREE.MeshStandardMaterial({ color: 0x5B3A1E, transparent: true, opacity: .16, side: THREE.DoubleSide, depthWrite: false }));
  soil.position.set(.9, -.76, .4); rig.add(soil);
  const probes = [];
  [-.3, -.75, -1.3].forEach((y, i) => {
    const pr = new THREE.Mesh(new THREE.BoxGeometry(.32, .06, .1), teal.clone()); pr.position.set(.9, y, .4); rig.add(pr); probes.push(pr);
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(.008, .008, Math.abs(y)), dark); cable.position.set(.9 - .12 + i * .06, y / 2, .4); rig.add(cable);
  });

  // Tiang
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(.055, .07, 3.7, 24), metal); pole.position.y = 1.85; rig.add(pole);
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(.22, .28, .12, 24), dark); foot.position.y = .06; rig.add(foot);
  // Kotak elektronik
  const box = new THREE.Group(); box.position.set(0, 1.25, .2);
  box.add(new THREE.Mesh(new THREE.BoxGeometry(.6, .78, .3), white));
  const lid = new THREE.Mesh(new THREE.BoxGeometry(.5, .66, .02), new THREE.MeshStandardMaterial({ color: 0xD5DCE5, roughness: .5 })); lid.position.z = .16; box.add(lid);
  const led = new THREE.Mesh(new THREE.SphereGeometry(.028, 16, 16), teal.clone()); led.position.set(.17, .26, .18); box.add(led);
  const logo = new THREE.Mesh(new THREE.PlaneGeometry(.22, .05), new THREE.MeshBasicMaterial({ color: 0x0F766E })); logo.position.set(-.08, .26, .172); box.add(logo);
  rig.add(box);
  // Panel surya
  const panel = new THREE.Group(); panel.position.set(0, 2.35, -.32); panel.rotation.x = -.62;
  const ptex = (() => {
    const c = document.createElement('canvas'); c.width = 256; c.height = 160; const g = c.getContext('2d');
    const grd = g.createLinearGradient(0, 0, 256, 160); grd.addColorStop(0, '#0B2350'); grd.addColorStop(1, '#122E66'); g.fillStyle = grd; g.fillRect(0, 0, 256, 160);
    g.strokeStyle = 'rgba(180,210,255,.35)'; for (let x = 0; x <= 256; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 160); g.stroke(); } for (let y = 0; y <= 160; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  panel.add(new THREE.Mesh(new THREE.BoxGeometry(1.15, .04, .74), metal));
  const cells = new THREE.Mesh(new THREE.PlaneGeometry(1.08, .68), new THREE.MeshStandardMaterial({ map: ptex, metalness: .7, roughness: .15 }));
  cells.rotation.x = -Math.PI / 2; cells.position.y = .022; panel.add(cells);
  rig.add(panel);
  // Pelindung radiasi BME280
  const shield = new THREE.Group(); shield.position.set(.32, 2.9, 0);
  for (let i = 0; i < 6; i++) { const d = new THREE.Mesh(new THREE.CylinderGeometry(.13 - i * .004, .15 - i * .004, .03, 28), white); d.position.y = i * .055; shield.add(d); }
  const arm1 = new THREE.Mesh(new THREE.BoxGeometry(.3, .025, .025), metal); arm1.position.set(-.16, .1, 0); shield.add(arm1);
  rig.add(shield);
  // Penakar hujan
  const gauge = new THREE.Group(); gauge.position.set(-.48, 2.05, .05);
  gauge.add(new THREE.Mesh(new THREE.CylinderGeometry(.13, .11, .32, 28), white));
  const funnel = new THREE.Mesh(new THREE.CylinderGeometry(.14, .06, .06, 28, 1, true), metal); funnel.position.y = .17; gauge.add(funnel);
  const arm2 = new THREE.Mesh(new THREE.BoxGeometry(.4, .025, .025), metal); arm2.position.set(.24, 0, 0); gauge.add(arm2);
  rig.add(gauge);
  // Lengan silang
  const cross = new THREE.Mesh(new THREE.BoxGeometry(1.8, .05, .05), metal); cross.position.y = 3.45; rig.add(cross);
  // Anemometer
  const anemo = new THREE.Group(); anemo.position.set(-.85, 3.45, 0);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, .35), metal); shaft.position.y = .18; anemo.add(shaft);
  const rotor = new THREE.Group(); rotor.position.y = .36;
  rotor.add(new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, .05, 16), dark));
  for (let k = 0; k < 3; k++) {
    const a = new THREE.Group(); a.rotation.y = k * Math.PI * 2 / 3;
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(.008, .008, .32), metal); rod.rotation.z = Math.PI / 2; rod.position.x = .16; a.add(rod);
    const cup = new THREE.Mesh(new THREE.SphereGeometry(.065, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), white);
    cup.material = white.clone(); cup.material.side = THREE.DoubleSide; cup.rotation.z = Math.PI / 2; cup.position.set(.32, 0, 0); a.add(cup);
    rotor.add(a);
  }
  anemo.add(rotor); rig.add(anemo);
  // Penunjuk arah angin
  const vane = new THREE.Group(); vane.position.set(.85, 3.45, 0);
  const vshaft = new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, .3), metal); vshaft.position.y = .15; vane.add(vshaft);
  const vhead = new THREE.Group(); vhead.position.y = .32;
  const vrod = new THREE.Mesh(new THREE.CylinderGeometry(.01, .01, .6), metal); vrod.rotation.z = Math.PI / 2; vhead.add(vrod);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(.04, .12, 16), gold); tip.rotation.z = -Math.PI / 2; tip.position.x = .32; vhead.add(tip);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(.18, .14, .01), white); fin.position.x = -.3; vhead.add(fin);
  vane.add(vhead); rig.add(vane);
  // Antena LoRa
  const ant = new THREE.Mesh(new THREE.CylinderGeometry(.012, .02, .9, 12), dark); ant.position.y = 4.15; rig.add(ant);
  const antTip = new THREE.Mesh(new THREE.SphereGeometry(.035, 16, 16), teal.clone()); antTip.position.y = 4.62; rig.add(antTip);
  const sig = [0, 1, 2].map(k => {
    const r = new THREE.Mesh(new THREE.TorusGeometry(.3, .006, 6, 64), new THREE.MeshBasicMaterial({ color: 0x5EEAD4, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    r.rotation.x = Math.PI / 2; r.position.y = 4.62; r.userData.p = k / 3; rig.add(r); return r;
  });
  const antGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0x2DD4BF, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  antGlow.position.y = 4.62; antGlow.scale.setScalar(.6); rig.add(antGlow);
  shadowAll(rig); ground.castShadow = false; soil.castShadow = false;

  // Partikel debu/udara
  const PN = 220, pp = new Float32Array(PN * 3);
  for (let i = 0; i < PN; i++) { pp[i * 3] = (Math.random() - .5) * 7; pp[i * 3 + 1] = Math.random() * 5.5; pp[i * 3 + 2] = (Math.random() - .5) * 7; }
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pp, 3));
  const dust = new THREE.Points(pg, new THREE.PointsMaterial({ size: .035, color: 0x99F6E4, transparent: true, opacity: .5, blending: THREE.AdditiveBlending, depthWrite: false }));
  scene.add(dust);

  // Label HTML yang mengikuti posisi 3D
  const LABELS = [
    ['Antena LoRa 923,2 MHz', antTip], ['Anemometer', rotor], ['Penunjuk arah angin', vhead], ['BME280 · suhu & tekanan', shield],
    ['Panel surya', panel], ['Penakar hujan', gauge], ['ESP32 · indeks dihitung di sini', led], ['Sensor tanah 20 / 50 / 100 cm', probes[1]]
  ];
  const host = document.getElementById('stLabels');
  const labelEls = LABELS.map(([txt]) => { const d = document.createElement('div'); d.className = 'st-label'; d.innerHTML = `<i></i><span>${txt}</span>`; host.appendChild(d); return d; });
  const v3 = new THREE.Vector3(), cpos = new THREE.Vector3();

  // Seret untuk memutar
  let rotY = -.5, vel = reduce ? 0 : .12, dragging = false, lx = 0;
  stage.addEventListener('pointerdown', e => { dragging = true; lx = e.clientX; stage.setPointerCapture(e.pointerId); });
  stage.addEventListener('pointermove', e => { if (!dragging) return; const dx = e.clientX - lx; lx = e.clientX; rotY += dx * .008; vel = dx * .4; });
  const end = () => { dragging = false; };
  stage.addEventListener('pointerup', end); stage.addEventListener('pointercancel', end);

  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize); resize();

  let last = 0;
  runWhenVisible(stage, (t) => {
    const dt = Math.min(.05, t - last || .016); last = t;
    if (!dragging) { vel += (.12 - vel) * .02; rotY += vel * dt; }
    rig.rotation.y = rotY;
    camera.position.set(0, 2.4 + Math.sin(t * .3) * .08, 12.6);
    camera.lookAt(0, 1.55, 0);

    rotor.rotation.y -= dt * 7;
    vhead.rotation.y = Math.sin(t * .6) * .5 + Math.sin(t * 1.7) * .12;
    led.material.emissiveIntensity = 1 + Math.max(0, Math.sin(t * 5)) * 3;
    const step = window.__mtStep ?? -1;
    sig.forEach(r => { const p = (t * .55 + r.userData.p) % 1; r.scale.setScalar(.3 + p * (step === 2 ? 4.2 : 3)); r.material.opacity = (1 - p) * (step === 2 ? 1 : .6); });
    antGlow.material.opacity = .6 + .4 * Math.sin(t * 4);
    probes.forEach((p, i) => { p.material.emissiveIntensity = 1 + Math.max(0, Math.sin(t * 2 - i * .8)) * (step === 0 ? 4 : 2); });
    const pa = pg.attributes.position.array;
    for (let i = 0; i < PN; i++) { pa[i * 3 + 1] += dt * .12; if (pa[i * 3 + 1] > 5.5) pa[i * 3 + 1] = 0; }
    pg.attributes.position.needsUpdate = true;
    renderer.render(scene, camera);

    // Label
    const w = stage.clientWidth, h = stage.clientHeight;
    camera.getWorldPosition(cpos);
    LABELS.forEach(([, obj], i) => {
      obj.getWorldPosition(v3);
      const behind = v3.z < -0.15;
      v3.project(camera);
      const x = (v3.x * .5 + .5) * w + 14, y = (-v3.y * .5 + .5) * h - 10;
      const el = labelEls[i];
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      el.style.opacity = behind ? '.18' : '1';
    });
  });
}

if (supportsWebGL()) {
  try { hero(); } catch (e) { console.warn('[MISTRAIL] hero 3D gagal:', e); }
  try { station(); } catch (e) { console.warn('[MISTRAIL] stasiun 3D gagal:', e); }
}
