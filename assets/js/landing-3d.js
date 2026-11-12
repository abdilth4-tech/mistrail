/*
 * MISTRAIL — Landing: adegan 3D (Three.js r160), mode terang.
 *  1) Hero: lanskap lereng yang "tumbuh" saat dimuat, kontur, sungai, awan melayang, hujan,
 *     node sensor bermunculan, busur LoRa + paket data menuju gateway.
 *  2) Model 3D stasiun MISTRAIL yang bisa diputar.
 *  3) Simulasi 72 jam: kolom-kolom peta bahaya hasil IDW dari 12 node (bisa diputar & digeser waktunya).
 *  4) CTA: medan gelombang partikel.
 * Rendering berhenti saat kanvas di luar layar; menghormati prefers-reduced-motion.
 */
import * as THREE from 'three';

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mobile = matchMedia('(max-width: 760px)').matches;
const DPR = Math.min(devicePixelRatio || 1, mobile ? 1.5 : 1.75);
const LV_HEX = { normal: 0x22C55E, waspada: 0xEAB308, siaga: 0xF97316, awas: 0xEF4444 };
const levelOf = (v) => (v >= 75 ? 'awas' : v >= 50 ? 'siaga' : v >= 25 ? 'waspada' : 'normal');
const easeOut = (x) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
const easeBack = (x) => { x = Math.min(1, Math.max(0, x)); const c = 1.9; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };

function supportsWebGL() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; }
}

function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(.25, 'rgba(255,255,255,.6)');
  grd.addColorStop(.6, 'rgba(255,255,255,.12)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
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
  frame(reduce ? 99 : 0);
}

/** Seret horizontal untuk memutar (dengan inersia). */
function dragRotate(el, auto = .12) {
  const s = { rot: -.5, vel: reduce ? 0 : auto, dragging: false, lx: 0 };
  el.addEventListener('pointerdown', e => { s.dragging = true; s.lx = e.clientX; el.setPointerCapture(e.pointerId); });
  el.addEventListener('pointermove', e => { if (!s.dragging) return; const dx = e.clientX - s.lx; s.lx = e.clientX; s.rot += dx * .008; s.vel = dx * .4; });
  const end = () => { s.dragging = false; };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  s.step = (dt) => { if (!s.dragging) { s.vel += ((reduce ? 0 : auto) - s.vel) * .02; s.rot += s.vel * dt; } return s.rot; };
  return s;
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
  h += Math.max(0, -z) * 0.22;
  const d = Math.abs(x - riverX(z));
  const valley = Math.min(1, d / 4.5);
  h *= 0.18 + 0.82 * valley * valley * (3 - 2 * valley);
  return h - 1.2;
}

// Node sensor (posisi km pada lereng 4 × 4 km, sama dengan simulator) + faktor indeks longsor
const NODES = [
  ['N01', .8, .7, 1.0], ['N02', 1.9, .5, .80], ['N03', 3.1, .9, .62], ['N04', 2.0, 1.4, .40],
  ['N05', .6, 1.8, .86], ['N06', 3.4, 1.9, .55], ['N07', 1.3, 2.4, .88], ['N08', 2.3, 2.5, .38],
  ['N09', 3.0, 3.0, .66], ['N10', .9, 3.3, .72], ['N11', 3.5, 3.5, .45], ['N12', 2.4, 3.6, .35]
];
// Kurva indeks longsor acuan (jam → nilai) dari simulator
const LS_KEYS = [[0, 9], [14, 11], [30, 29], [42, 33], [56.5, 50], [64.15, 75], [72, 78.4]];
function lsCurve(h) {
  if (h <= LS_KEYS[0][0]) return LS_KEYS[0][1];
  for (let i = 1; i < LS_KEYS.length; i++) {
    const [h1, v1] = LS_KEYS[i], [h0, v0] = LS_KEYS[i - 1];
    if (h <= h1) { const p = (h - h0) / (h1 - h0), e = p * p * (3 - 2 * p); return v0 + (v1 - v0) * e; }
  }
  return LS_KEYS[LS_KEYS.length - 1][1];
}
const nodeIndex = (h, f, i) => Math.max(0, Math.min(100, lsCurve(h) * f + Math.sin(h * .55 + i * 1.7) * 1.6));

// ================================================================ HERO
function hero() {
  const canvas = document.getElementById('hero3d');
  if (!canvas) return;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(DPR);
  renderer.setClearColor(0x000000, 0);
  const centered = mobile || !!canvas.closest('.auth-hero');   // panel login: bingkai di tengah
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);
  const glow = glowTexture();
  scene.add(new THREE.HemisphereLight(0xFFFFFF, 0xB8C7D6, 1.25));
  const sun = new THREE.DirectionalLight(0xFFFFFF, 1.6); sun.position.set(-6, 12, 8); scene.add(sun);

  // --- Lanskap: permukaan terang + kontur teal
  const land = new THREE.Group(); scene.add(land);
  const SIZE = 44, SEG = mobile ? 120 : 200;
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, terrainH(pos.getX(i), pos.getZ(i)));
  geo.computeVertexNormals();
  const terrainMat = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: { uTime: { value: 0 }, uGw: { value: new THREE.Vector2(3.5, 12) }, uRise: { value: 0 } },
    vertexShader: `
      uniform float uRise;
      varying float vH; varying vec3 vW; varying float vDepth; varying vec3 vN;
      void main(){ vec3 p = position; vH = p.y; p.y = mix(-1.2, p.y, uRise);
        vec4 w = modelMatrix * vec4(p,1.0); vW = w.xyz; vN = normal;
        vec4 mv = viewMatrix * w; vDepth = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `
      uniform float uTime; uniform vec2 uGw; uniform float uRise;
      varying float vH; varying vec3 vW; varying float vDepth; varying vec3 vN;
      void main(){
        float k = vH * 2.4;
        float line = 1.0 - min(abs(fract(k - 0.5) - 0.5) / max(fwidth(k), 1e-4), 1.0);
        float k2 = vH * 0.6;
        float major = 1.0 - min(abs(fract(k2 - 0.5) - 0.5) / max(fwidth(k2), 1e-4), 1.0);
        float shade = clamp(dot(normalize(vN), normalize(vec3(-0.45, 0.85, 0.35))), 0.0, 1.0);
        vec3 low = vec3(0.78, 0.90, 0.87), high = vec3(0.985, 0.99, 1.0);
        vec3 base = mix(low, high, smoothstep(-1.0, 6.0, vH)) * (0.80 + 0.24 * shade);
        vec3 teal = vec3(0.06, 0.46, 0.43), sky = vec3(0.16, 0.35, 0.55);
        vec3 lineC = mix(teal, sky, smoothstep(3.0, 7.5, vH));
        vec3 col = mix(base, lineC, line * 0.30 + major * 0.42);
        float d = distance(vW.xz, uGw);
        float wave = smoothstep(1.4, 0.0, abs(mod(d - uTime * 4.0, 26.0) - 0.7));
        col = mix(col, vec3(0.08, 0.72, 0.65), wave * 0.32 * (0.35 + line) * uRise);
        float fade = smoothstep(46.0, 14.0, vDepth);
        float edge = smoothstep(22.0, 14.0, max(abs(vW.x), abs(vW.z)));
        gl_FragColor = vec4(col, fade * edge * smoothstep(0.0, 0.25, uRise));
      }`
  });
  land.add(new THREE.Mesh(geo, terrainMat));

  // --- Sungai mengalir
  const rpts = [];
  for (let z = -20; z <= 20; z += 1.5) rpts.push(new THREE.Vector3(riverX(z), terrainH(riverX(z), z) + 0.08, z));
  const rCurve = new THREE.CatmullRomCurve3(rpts);
  const riverMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: { value: 0 }, uA: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform float uTime; uniform float uA; varying vec2 vUv;
      void main(){ float flow = 0.5 + 0.5 * sin(vUv.x * 60.0 - uTime * 3.0);
        float fade = smoothstep(0.0, 0.15, vUv.x) * smoothstep(1.0, 0.85, vUv.x);
        vec3 c = mix(vec3(0.15, 0.45, 0.85), vec3(0.45, 0.75, 1.0), flow);
        gl_FragColor = vec4(c, fade * 0.85 * uA); }`
  });
  const river = new THREE.Mesh(new THREE.TubeGeometry(rCurve, 200, 0.11, 8, false), riverMat);
  scene.add(river);

  // --- Node sensor
  const toScene = (xk, yk) => { const x = (xk - 2.1) * 7.2, z = (yk - 2.6) * 7.0; return new THREE.Vector3(x, terrainH(x, z), z); };
  const gwPos = toScene(2.6, 4.25);
  terrainMat.uniforms.uGw.value.set(gwPos.x, gwPos.z);
  const HOUR = 66;   // potret skenario: menjelang puncak
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: .4, roughness: .45 });
  const stemGeo = new THREE.CylinderGeometry(0.035, 0.035, 1, 10); stemGeo.translate(0, 0.5, 0);
  const headGeo = new THREE.SphereGeometry(0.2, 24, 16);
  const ringGeo = new THREE.RingGeometry(0.88, 1, 56); ringGeo.rotateX(-Math.PI / 2);
  const nodes = [];
  NODES.forEach(([id, xk, yk, f], i) => {
    const lv = levelOf(nodeIndex(HOUR, f, i));
    const p = toScene(xk, yk), color = new THREE.Color(LV_HEX[lv]);
    const g = new THREE.Group(); g.position.copy(p); g.scale.setScalar(0.001);
    const h = 1.0 + (lv === 'awas' ? 1.0 : lv === 'siaga' ? 0.5 : lv === 'waspada' ? 0.2 : 0);
    const stem = new THREE.Mesh(stemGeo, stemMat); stem.scale.y = h; g.add(stem);
    const head = new THREE.Mesh(headGeo, new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: .35, roughness: .3 }));
    head.position.y = h; head.scale.setScalar(lv === 'awas' ? 1.35 : 1); g.add(head);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color, depthWrite: false, transparent: true, opacity: .45 }));
    halo.position.y = h; halo.scale.setScalar(lv === 'awas' ? 1.9 : 1.2); g.add(halo);
    const rings = [0, 1].map(k => {
      const r = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
      r.position.y = .07; r.userData.phase = k * .5 + i * .13; g.add(r); return r;
    });
    scene.add(g);
    nodes.push({ g, halo, rings, baseY: p.y, top: p.clone().add(new THREE.Vector3(0, h, 0)), lv, delay: 1.1 + i * .09, speed: lv === 'awas' ? 1.6 : lv === 'siaga' ? 1.1 : .7 });
  });

  // --- Gateway (menara)
  const gw = new THREE.Group(); gw.position.copy(gwPos); gw.scale.setScalar(.001);
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(.05, .14, 3.2, 12), stemMat); tower.position.y = 1.6; gw.add(tower);
  const gwHead = new THREE.Mesh(new THREE.OctahedronGeometry(.28), new THREE.MeshStandardMaterial({ color: 0x0F766E, emissive: 0x14B8A6, emissiveIntensity: .5, roughness: .25, metalness: .2 }));
  gwHead.position.y = 3.35; gw.add(gwHead);
  const gwHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0x14B8A6, depthWrite: false, transparent: true, opacity: .5 }));
  gwHalo.position.y = 3.35; gwHalo.scale.setScalar(2.2); gw.add(gwHalo);
  const gwRing = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0x0F766E, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  gwRing.position.y = .07; gw.add(gwRing);
  scene.add(gw);
  const gwTop = gwPos.clone().add(new THREE.Vector3(0, 3.35, 0));

  // --- Tautan LoRa (busur) + paket data
  const packets = [], links = [];
  const pktGeo = new THREE.SphereGeometry(.09, 12, 8);
  const pktMat = new THREE.MeshBasicMaterial({ color: 0x0D9488 });
  const pktHaloMat = new THREE.SpriteMaterial({ map: glow, color: 0x14B8A6, depthWrite: false, transparent: true, opacity: .55 });
  nodes.forEach((n, i) => {
    const mid = n.top.clone().lerp(gwTop, .5); mid.y += 2.2 + n.top.distanceTo(gwTop) * 0.12;
    const curve = new THREE.QuadraticBezierCurve3(n.top, mid, gwTop);
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(48)),
      new THREE.LineBasicMaterial({ color: 0x0F766E, transparent: true, opacity: 0, depthWrite: false }));
    scene.add(line); links.push(line);
    const s = new THREE.Group(); s.add(new THREE.Mesh(pktGeo, pktMat));
    const sh = new THREE.Sprite(pktHaloMat); sh.scale.setScalar(.6); s.add(sh); s.visible = false; scene.add(s);
    packets.push({ curve, s, off: (i * .173) % 1, speed: .18 + (i % 4) * .03 });
  });

  // --- Awan (gugus bola halus)
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xFFFFFF, roughness: 1, transparent: true, opacity: .92 });
  const puff = new THREE.IcosahedronGeometry(1, 3);
  const clouds = [];
  const CLOUDS = mobile ? 4 : 7;
  for (let c = 0; c < CLOUDS; c++) {
    const g = new THREE.Group();
    const n = 5 + (c % 3);
    for (let k = 0; k < n; k++) {
      const m = new THREE.Mesh(puff, cloudMat);
      const r = .7 + hash2(c, k) * .9;
      m.scale.set(r * 1.25, r * .8, r);
      m.position.set((k - n / 2) * .95 + hash2(k, c) * .4, hash2(c + 3, k) * .5, (hash2(k + 7, c) - .5) * 1.2);
      g.add(m);
    }
    g.position.set(-22 + c * (44 / CLOUDS) + hash2(c, 9) * 3, 5.2 + hash2(c, 4) * 1.6, -20 + hash2(c, 2) * 12);
    g.scale.setScalar(.45 + hash2(c, 11) * .3);
    g.userData.v = .35 + hash2(c, 5) * .3;
    scene.add(g); clouds.push(g);
  }

  // --- Hujan (garis miring, biru keabu-abuan)
  const DROPS = mobile ? 500 : 1200;
  const rainGeo = new THREE.BufferGeometry();
  const rp = new Float32Array(DROPS * 6), rv = new Float32Array(DROPS);
  const seedDrop = (i, y) => {
    const x = (Math.random() - .5) * 40, z = (Math.random() - .5) * 40, yy = y ?? Math.random() * 18;
    rp.set([x, yy, z, x + .1, yy + .5, z], i * 6); rv[i] = 14 + Math.random() * 8;
  };
  for (let i = 0; i < DROPS; i++) seedDrop(i);
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rp, 3));
  const rainMat = new THREE.LineBasicMaterial({ color: 0x5B7A99, transparent: true, opacity: 0, depthWrite: false });
  scene.add(new THREE.LineSegments(rainGeo, rainMat));

  // --- Kamera & interaksi
  const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  addEventListener('pointermove', e => { mouse.tx = e.clientX / innerWidth - .5; mouse.ty = e.clientY / innerHeight - .5; }, { passive: true });
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h;
    camera.fov = w < 760 ? 55 : 40; camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize); resize();

  let last = 0, t0 = null;
  runWhenVisible(canvas, (t) => {
    if (t0 === null) t0 = t;
    const dt = Math.min(.05, t - last || .016); last = t;
    const age = reduce ? 99 : t - t0;            // waktu sejak adegan mulai (intro)
    mouse.x += (mouse.tx - mouse.x) * .04; mouse.y += (mouse.ty - mouse.y) * .04;
    const sc = Math.min(1, scrollY / innerHeight);
    const intro = 1 - easeOut(age / 2.6);        // kamera turun dari atas saat intro
    const ang = Math.sin(t * .05) * .22 + mouse.x * .35 + (centered ? 0 : -.18) + intro * .5;
    const R = 25 - sc * 6 + intro * 6 + (canvas.closest('.auth-hero') ? 5 : 0), H = 10.5 + mouse.y * 2 - sc * 2 + intro * 9;
    camera.position.set(Math.sin(ang) * R + (centered ? 0 : -4), H, Math.cos(ang) * R);
    camera.lookAt(centered ? 0 : -3.5, 0.6, 0);

    const rise = easeOut(age / 1.8);
    terrainMat.uniforms.uRise.value = rise;
    terrainMat.uniforms.uTime.value = t; riverMat.uniforms.uTime.value = t;
    riverMat.uniforms.uA.value = easeOut((age - 1) / 1);
    rainMat.opacity = .22 * easeOut((age - 1.5) / 1.5);
    for (const n of nodes) {
      const pop = easeBack((age - n.delay) / .7);
      n.g.scale.setScalar(Math.max(.001, pop));
      for (const r of n.rings) {
        const p = ((t * n.speed * .5 + r.userData.phase) % 1);
        r.scale.setScalar(.2 + p * (n.lv === 'awas' ? 2.6 : 1.7)); r.material.opacity = (1 - p) * .55 * Math.min(1, pop);
      }
      n.halo.material.opacity = (.3 + .2 * Math.sin(t * n.speed * 4)) * Math.min(1, pop);
    }
    gw.scale.setScalar(Math.max(.001, easeBack((age - 1) / .8)));
    gwHead.rotation.y = t * .8;
    const gp = (t * .35) % 1; gwRing.scale.setScalar(.3 + gp * 4); gwRing.material.opacity = (1 - gp) * .6;
    const linkA = easeOut((age - 2.2) / 1);
    links.forEach(l => { l.material.opacity = .22 * linkA; });
    for (const p of packets) {
      p.s.visible = linkA > .05;
      const u = (t * p.speed + p.off) % 1;
      p.s.position.copy(p.curve.getPoint(u)); p.s.scale.setScalar(Math.sin(u * Math.PI) * linkA + .001);
    }
    for (const c of clouds) {
      c.position.x += c.userData.v * dt;
      if (c.position.x > 26) c.position.x = -26;
      c.position.y += Math.sin(t * .4 + c.userData.v * 10) * .002;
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
  renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, .1, 100);
  const glow = glowTexture();

  scene.add(new THREE.HemisphereLight(0xFFFFFF, 0xC9D6E2, 1.4));
  const sun = new THREE.DirectionalLight(0xFFFAF0, 2.4); sun.position.set(4, 8, 5); sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024); sun.shadow.camera.left = -4; sun.shadow.camera.right = 4; sun.shadow.camera.top = 6; sun.shadow.camera.bottom = -3;
  sun.shadow.radius = 6; sun.shadow.bias = -.0005;
  scene.add(sun);
  const rim = new THREE.PointLight(0x14B8A6, 18, 14); rim.position.set(-3.5, 3, -3); scene.add(rim);

  const metal = new THREE.MeshStandardMaterial({ color: 0xA3AEBD, metalness: .8, roughness: .28 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1E293B, metalness: .5, roughness: .4 });
  const white = new THREE.MeshStandardMaterial({ color: 0xF8FAFC, metalness: .05, roughness: .4 });
  const teal = new THREE.MeshStandardMaterial({ color: 0x14B8A6, emissive: 0x0D9488, emissiveIntensity: 1, roughness: .3 });
  const accent = new THREE.MeshStandardMaterial({ color: 0x0F766E, metalness: .3, roughness: .3 });

  const rig = new THREE.Group(); scene.add(rig);
  const shadowAll = (o) => o.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });

  // Tanah: piringan terang dengan grid
  const gtex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d');
    g.fillStyle = '#F4F7FA'; g.fillRect(0, 0, 512, 512);
    g.strokeStyle = 'rgba(15,118,110,.16)'; g.lineWidth = 1.5;
    for (let i = 0; i <= 512; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 512); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(512, i); g.stroke(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const ground = new THREE.Mesh(new THREE.CircleGeometry(2.6, 64), new THREE.MeshStandardMaterial({ map: gtex, roughness: .95 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; rig.add(ground);
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, .12, 64, 1, true), new THREE.MeshStandardMaterial({ color: 0xDCE5EC, roughness: .8, side: THREE.DoubleSide }));
  plinth.position.y = -.06; rig.add(plinth);
  const edge = new THREE.Mesh(new THREE.TorusGeometry(2.6, .014, 8, 128), new THREE.MeshBasicMaterial({ color: 0x14B8A6 }));
  edge.rotation.x = Math.PI / 2; rig.add(edge);
  const soil = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 1.5, 48, 1, true), new THREE.MeshStandardMaterial({ color: 0x8B5E34, transparent: true, opacity: .22, side: THREE.DoubleSide, depthWrite: false }));
  soil.position.set(.9, -.76, .4); rig.add(soil);
  const probes = [];
  [-.3, -.75, -1.3].forEach((y, i) => {
    const pr = new THREE.Mesh(new THREE.BoxGeometry(.32, .06, .1), teal.clone()); pr.position.set(.9, y, .4); rig.add(pr); probes.push(pr);
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(.008, .008, Math.abs(y)), dark); cable.position.set(.9 - .12 + i * .06, y / 2, .4); rig.add(cable);
  });

  // Tiang & kotak elektronik
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(.055, .07, 3.7, 24), metal); pole.position.y = 1.85; rig.add(pole);
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(.22, .28, .12, 24), dark); foot.position.y = .06; rig.add(foot);
  const box = new THREE.Group(); box.position.set(0, 1.25, .2);
  box.add(new THREE.Mesh(new THREE.BoxGeometry(.6, .78, .3), white));
  const lid = new THREE.Mesh(new THREE.BoxGeometry(.5, .66, .02), new THREE.MeshStandardMaterial({ color: 0xE2E8F0, roughness: .5 })); lid.position.z = .16; box.add(lid);
  const led = new THREE.Mesh(new THREE.SphereGeometry(.028, 16, 16), teal.clone()); led.position.set(.17, .26, .18); box.add(led);
  const logo = new THREE.Mesh(new THREE.PlaneGeometry(.22, .05), new THREE.MeshBasicMaterial({ color: 0x0F766E })); logo.position.set(-.08, .26, .172); box.add(logo);
  rig.add(box);
  // Panel surya
  const panel = new THREE.Group(); panel.position.set(0, 2.35, -.32); panel.rotation.x = -.62;
  const ptex = (() => {
    const c = document.createElement('canvas'); c.width = 256; c.height = 160; const g = c.getContext('2d');
    const grd = g.createLinearGradient(0, 0, 256, 160); grd.addColorStop(0, '#1E3A8A'); grd.addColorStop(1, '#2547A8'); g.fillStyle = grd; g.fillRect(0, 0, 256, 160);
    g.strokeStyle = 'rgba(200,220,255,.45)'; for (let x = 0; x <= 256; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 160); g.stroke(); } for (let y = 0; y <= 160; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  panel.add(new THREE.Mesh(new THREE.BoxGeometry(1.15, .04, .74), metal));
  const cells = new THREE.Mesh(new THREE.PlaneGeometry(1.08, .68), new THREE.MeshStandardMaterial({ map: ptex, metalness: .5, roughness: .15 }));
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
  // Lengan silang, anemometer, penunjuk arah angin
  const cross = new THREE.Mesh(new THREE.BoxGeometry(1.8, .05, .05), metal); cross.position.y = 3.45; rig.add(cross);
  const anemo = new THREE.Group(); anemo.position.set(-.85, 3.45, 0);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, .35), metal); shaft.position.y = .18; anemo.add(shaft);
  const rotor = new THREE.Group(); rotor.position.y = .36;
  rotor.add(new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, .05, 16), dark));
  const cupMat = white.clone(); cupMat.side = THREE.DoubleSide;
  for (let k = 0; k < 3; k++) {
    const a = new THREE.Group(); a.rotation.y = k * Math.PI * 2 / 3;
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(.008, .008, .32), metal); rod.rotation.z = Math.PI / 2; rod.position.x = .16; a.add(rod);
    const cup = new THREE.Mesh(new THREE.SphereGeometry(.065, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), cupMat);
    cup.rotation.z = Math.PI / 2; cup.position.set(.32, 0, 0); a.add(cup);
    rotor.add(a);
  }
  anemo.add(rotor); rig.add(anemo);
  const vane = new THREE.Group(); vane.position.set(.85, 3.45, 0);
  const vshaft = new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, .3), metal); vshaft.position.y = .15; vane.add(vshaft);
  const vhead = new THREE.Group(); vhead.position.y = .32;
  const vrod = new THREE.Mesh(new THREE.CylinderGeometry(.01, .01, .6), metal); vrod.rotation.z = Math.PI / 2; vhead.add(vrod);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(.04, .12, 16), accent); tip.rotation.z = -Math.PI / 2; tip.position.x = .32; vhead.add(tip);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(.18, .14, .01), accent); fin.position.x = -.3; vhead.add(fin);
  vane.add(vhead); rig.add(vane);
  // Antena LoRa
  const ant = new THREE.Mesh(new THREE.CylinderGeometry(.012, .02, .9, 12), dark); ant.position.y = 4.15; rig.add(ant);
  const antTip = new THREE.Mesh(new THREE.SphereGeometry(.035, 16, 16), teal.clone()); antTip.position.y = 4.62; rig.add(antTip);
  const sig = [0, 1, 2].map(k => {
    const r = new THREE.Mesh(new THREE.TorusGeometry(.3, .008, 6, 64), new THREE.MeshBasicMaterial({ color: 0x0D9488, transparent: true, depthWrite: false }));
    r.rotation.x = Math.PI / 2; r.position.y = 4.62; r.userData.p = k / 3; rig.add(r); return r;
  });
  const antGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0x14B8A6, depthWrite: false, transparent: true }));
  antGlow.position.y = 4.62; antGlow.scale.setScalar(.6); rig.add(antGlow);
  shadowAll(rig); ground.castShadow = false; soil.castShadow = false; plinth.castShadow = false;

  // Partikel udara
  const PN = 160, pp = new Float32Array(PN * 3);
  for (let i = 0; i < PN; i++) { pp[i * 3] = (Math.random() - .5) * 7; pp[i * 3 + 1] = Math.random() * 5.5; pp[i * 3 + 2] = (Math.random() - .5) * 7; }
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pp, 3));
  scene.add(new THREE.Points(pg, new THREE.PointsMaterial({ size: .03, color: 0x0F766E, transparent: true, opacity: .3, depthWrite: false })));

  // Label HTML yang mengikuti posisi 3D
  const LABELS = [
    [MT.tm('Antena LoRa 923,2 MHz'), antTip], [MT.tm('Anemometer'), rotor], [MT.tm('Penunjuk arah angin'), vhead], [MT.tm('BME280 · suhu & tekanan'), shield],
    [MT.tm('Panel surya'), panel], [MT.tm('Penakar hujan'), gauge], [MT.tm('ESP32 · indeks dihitung di sini'), led], [MT.tm('Sensor tanah 20 / 50 / 100 cm'), probes[1]]
  ];
  const host = document.getElementById('stLabels');
  const labelEls = LABELS.map(([txt]) => { const d = document.createElement('div'); d.className = 'st-label'; d.innerHTML = '<i></i><span></span>'; host.appendChild(d); return d; });
  const drawLabels = () => LABELS.forEach(([txt], i) => { labelEls[i].lastChild.textContent = MT.t(txt); });
  drawLabels(); MT.i18n.onChange(drawLabels);
  const v3 = new THREE.Vector3();

  const drag = dragRotate(stage);
  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize); resize();

  let last = 0;
  runWhenVisible(stage, (t) => {
    const dt = Math.min(.05, t - last || .016); last = t;
    rig.rotation.y = drag.step(dt);
    camera.position.set(0, 2.4 + Math.sin(t * .3) * .08, 12.6);
    camera.lookAt(0, 1.55, 0);

    rotor.rotation.y -= dt * 7;
    vhead.rotation.y = Math.sin(t * .6) * .5 + Math.sin(t * 1.7) * .12;
    const step = window.__mtStep ?? -1;
    led.material.emissiveIntensity = .6 + Math.max(0, Math.sin(t * 5)) * (step === 1 ? 4 : 2);
    sig.forEach(r => { const p = (t * .55 + r.userData.p) % 1; r.scale.setScalar(.3 + p * (step === 2 ? 4.2 : 3)); r.material.opacity = (1 - p) * (step === 2 ? .9 : .5); });
    antGlow.material.opacity = .4 + .3 * Math.sin(t * 4);
    probes.forEach((p, i) => { p.material.emissiveIntensity = .6 + Math.max(0, Math.sin(t * 2 - i * .8)) * (step === 0 ? 3 : 1.2); });
    const pa = pg.attributes.position.array;
    for (let i = 0; i < PN; i++) { pa[i * 3 + 1] += dt * .12; if (pa[i * 3 + 1] > 5.5) pa[i * 3 + 1] = 0; }
    pg.attributes.position.needsUpdate = true;
    renderer.render(scene, camera);

    const w = stage.clientWidth, h = stage.clientHeight;
    LABELS.forEach(([, obj], i) => {
      obj.getWorldPosition(v3);
      const behind = v3.z < -0.15;
      v3.project(camera);
      const x = (v3.x * .5 + .5) * w + 14, y = (-v3.y * .5 + .5) * h - 10;
      labelEls[i].style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      labelEls[i].style.opacity = behind ? '.2' : '1';
    });
  });
}

// ================================================================ SIMULASI 72 JAM (kolom IDW)
function simulation() {
  const canvas = document.getElementById('sim3d'), stage = document.getElementById('simStage');
  if (!canvas) return;
  const $ = (id) => document.getElementById(id);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(DPR);
  renderer.shadowMap.enabled = !mobile;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, .1, 200);
  scene.add(new THREE.HemisphereLight(0xFFFFFF, 0xC4D0DC, 1.5));
  const sun = new THREE.DirectionalLight(0xFFFFFF, 2.2); sun.position.set(-8, 16, 10); sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9 }); sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -.0008;
  scene.add(sun);

  const rig = new THREE.Group(); scene.add(rig);
  const N = mobile ? 26 : 36, SPAN = 11, CELL = SPAN / N;
  // Alas
  const base = new THREE.Mesh(new THREE.BoxGeometry(SPAN + .8, .3, SPAN + .8), new THREE.MeshStandardMaterial({ color: 0xFFFFFF, roughness: .7 }));
  base.position.y = -.15; base.receiveShadow = true; rig.add(base);
  const baseEdge = new THREE.LineSegments(new THREE.EdgesGeometry(base.geometry), new THREE.LineBasicMaterial({ color: 0xCBD5E1 }));
  baseEdge.position.copy(base.position); rig.add(baseEdge);

  // Kolom (instanced)
  const colGeo = new THREE.BoxGeometry(CELL * .86, 1, CELL * .86); colGeo.translate(0, .5, 0);
  const colMat = new THREE.MeshStandardMaterial({ roughness: .45, metalness: .05 });
  const cols = new THREE.InstancedMesh(colGeo, colMat, N * N);
  cols.castShadow = true; cols.receiveShadow = true; rig.add(cols);
  const cellXY = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) cellXY.push([(i + .5) / N * 4, (j + .5) / N * 4]);
  const toLocal = (xk, yk) => [(xk / 4 - .5) * SPAN, (yk / 4 - .5) * SPAN];
  // Bobot IDW p = 2 (posisi statis → hitung sekali)
  const W = cellXY.map(([x, y]) => {
    const w = NODES.map(([, nx, ny]) => 1 / Math.max(1e-3, (x - nx) ** 2 + (y - ny) ** 2));
    const s = w.reduce((a, b) => a + b, 0); return w.map(v => v / s);
  });

  // Penanda node (pin gelap di atas kolom)
  const pinGeo = new THREE.SphereGeometry(.11, 16, 12), pinMat = new THREE.MeshStandardMaterial({ color: 0x0F172A, roughness: .3 });
  const stickGeo = new THREE.CylinderGeometry(.018, .018, 1, 8); stickGeo.translate(0, .5, 0);
  const pins = NODES.map(([, xk, yk]) => {
    const g = new THREE.Group(); const [x, z] = toLocal(xk, yk); g.position.set(x, 0, z);
    const stick = new THREE.Mesh(stickGeo, pinMat); stick.scale.y = .6; g.add(stick);
    const head = new THREE.Mesh(pinGeo, pinMat); head.position.y = .6; g.add(head);
    rig.add(g); return g;
  });

  const m4 = new THREE.Matrix4(), col = new THREE.Color(), cLow = new THREE.Color(0xFFFFFF);
  const LVC = Object.fromEntries(Object.entries(LV_HEX).map(([k, v]) => [k, new THREE.Color(v)]));
  const LV_UI = { normal: ['#DCFCE7', '#166534', 'NORMAL'], waspada: ['#FEF9C3', '#854D0E', 'WASPADA'], siaga: ['#FFEDD5', '#9A3412', 'SIAGA'], awas: ['#FEE2E2', '#991B1B', 'AWAS'] };
  const hgt = (v) => .06 + v / 100 * 3.6;
  function apply(hour) {
    const vals = NODES.map(([, , , f], i) => nodeIndex(hour, f, i));
    for (let c = 0; c < cellXY.length; c++) {
      let v = 0; const w = W[c]; for (let k = 0; k < vals.length; k++) v += w[k] * vals[k];
      const [x, z] = toLocal(cellXY[c][0], cellXY[c][1]);
      m4.makeScale(1, hgt(v), 1); m4.setPosition(x, 0, z); cols.setMatrixAt(c, m4);
      col.copy(LVC[levelOf(v)]).lerp(cLow, .12); cols.setColorAt(c, col);
    }
    cols.instanceMatrix.needsUpdate = true; if (cols.instanceColor) cols.instanceColor.needsUpdate = true;
    pins.forEach((p, i) => { p.position.y = hgt(vals[i]) + .02; });
    // UI
    const max = Math.max(...vals), lv = levelOf(max), cnt = { normal: 0, waspada: 0, siaga: 0, awas: 0 };
    vals.forEach(v => cnt[levelOf(v)]++);
    {
      $('simHour').textContent = Math.floor(hour);
      $('simMax').textContent = Math.round(max);
      $('simLvName').textContent = LV_UI[lv][2];
      $('simLv').style.setProperty('--lvbg', LV_UI[lv][0]); $('simLv').style.setProperty('--lvfg', LV_UI[lv][1]);
      $('cNormal').textContent = cnt.normal; $('cWaspada').textContent = cnt.waspada; $('cSiaga').textContent = cnt.siaga; $('cAwas').textContent = cnt.awas;
    }
  }

  // Kontrol waktu
  const range = $('simRange'), play = $('simPlay');
  const ICON_PAUSE = play.innerHTML, ICON_PLAY = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 5.5v13a1 1 0 0 0 1.5.86l11-6.5a1 1 0 0 0 0-1.72l-11-6.5A1 1 0 0 0 7 5.5Z"/></svg>';
  let hour = reduce ? 66 : 40, playing = !reduce;
  const setPlaying = (p) => { playing = p; play.innerHTML = p ? ICON_PAUSE : ICON_PLAY; play.setAttribute('aria-label', p ? MT.t('Jeda simulasi') : MT.t('Putar simulasi')); };
  setPlaying(playing);
  play.addEventListener('click', () => { if (!playing && hour >= 72) hour = 0; setPlaying(!playing); });
  range.addEventListener('input', () => { hour = +range.value; setPlaying(false); apply(hour); if (reduce) renderer.render(scene, camera); });

  const drag = dragRotate(stage, .08);
  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    const far = w < 600 ? 19 : 14.5; camera.position.set(0, far * .68, far); camera.lookAt(0, .2, 0);
  }
  addEventListener('resize', resize); resize();

  let last = 0, hold = 0;
  apply(hour);
  runWhenVisible(stage, (t) => {
    const dt = Math.min(.05, t - last || .016); last = t;
    rig.rotation.y = drag.step(dt) + .5;
    if (playing) {
      if (hour >= 72) { hold += dt; if (hold > 2.2) { hour = 0; hold = 0; } }
      else hour = Math.min(72, hour + dt * 4.2);
      range.value = hour.toFixed(1);
      apply(hour);
    }
    renderer.render(scene, camera);
  });
}

// ================================================================ CTA (medan gelombang partikel)
function ctaWaves() {
  const canvas = document.getElementById('cta3d');
  if (!canvas) return;
  const host = canvas.parentElement;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true });
  renderer.setPixelRatio(Math.min(DPR, 1.5));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, .1, 100);
  camera.position.set(0, 4.2, 9); camera.lookAt(0, 0, -2);
  const NX = mobile ? 70 : 120, NZ = mobile ? 35 : 60;
  const arr = new Float32Array(NX * NZ * 3);
  let k = 0;
  for (let z = 0; z < NZ; z++) for (let x = 0; x < NX; x++) { arr[k++] = (x / (NX - 1) - .5) * 26; arr[k++] = 0; arr[k++] = (z / (NZ - 1) - .5) * 14 - 2; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: { value: 0 }, uPx: { value: renderer.getPixelRatio() } },
    vertexShader: `uniform float uTime; uniform float uPx; varying float vA; varying float vY;
      void main(){ vec3 p = position;
        p.y = sin(p.x * .45 + uTime * .9) * .55 + cos(p.z * .6 + uTime * .7) * .45 + sin((p.x + p.z) * .2 + uTime * .5) * .4;
        vY = p.y; vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
        gl_PointSize = uPx * 22.0 / -mv.z; vA = smoothstep(18.0, 4.0, -mv.z); }`,
    fragmentShader: `varying float vA; varying float vY;
      void main(){ float d = length(gl_PointCoord - .5); if (d > .5) discard;
        vec3 c = mix(vec3(.37,.92,.83), vec3(1.0), smoothstep(-.6, 1.2, vY));
        gl_FragColor = vec4(c, (1.0 - d * 2.0) * vA * .75); }`
  });
  scene.add(new THREE.Points(g, mat));
  function resize() { const w = host.clientWidth, h = host.clientHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  addEventListener('resize', resize); resize();
  runWhenVisible(host, (t) => { mat.uniforms.uTime.value = t; renderer.render(scene, camera); });
}

if (supportsWebGL()) {
  for (const [name, fn] of [['hero', hero], ['stasiun', station], ['simulasi', simulation], ['cta', ctaWaves]]) {
    try { fn(); } catch (e) { console.warn(`[MISTRAIL] ${name} 3D gagal:`, e); }
  }
}
