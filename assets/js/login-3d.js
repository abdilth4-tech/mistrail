/*
 * MISTRAIL — Login: adegan 3D khusus "Kristal Pegunungan" (Three.js r160).
 *  - Monolit gunung low-poly dari kaca kristal (transmisi + iridescence) di atas alas marmer bercincin cahaya.
 *  - Inti kontur bercahaya di dalam kristal, garis pindai keemasan yang naik, suar puncak + gelombang sinyal.
 *  - Tiga orbit miring dengan node sensor (warna level bahaya) beredar, debu cahaya melayang.
 *  - Intro sinematik (kristal naik dari alas), orbit kamera pelan + paralaks mouse.
 * Rendering berhenti saat kanvas tidak terlihat; menghormati prefers-reduced-motion.
 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const canvas = document.getElementById('login3d');
const host = canvas && canvas.parentElement;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const small = matchMedia('(max-width: 1023px)').matches;

function webgl() { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; } }
const ease = (x) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
const easeIO = (x) => { x = Math.min(1, Math.max(0, x)); return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
function rand(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function glowTex(inner = 'rgba(255,255,255,1)') {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, inner); r.addColorStop(.22, 'rgba(255,255,255,.55)'); r.addColorStop(.6, 'rgba(255,255,255,.1)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** Gunung low-poly: kerucut bersegi dengan puncak ganda & lereng tak beraturan. */
function mountainGeometry(R = 1.35, H = 2.3, seed = 7) {
  const rnd = rand(seed);
  const g = new THREE.ConeGeometry(R, H, 9, 6, false);
  const p = g.attributes.position, v = new THREE.Vector3();
  const key = (x, y, z) => `${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`;
  const moved = new Map();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k = key(v.x, v.y, v.z);
    if (!moved.has(k)) {
      const h = (v.y + H / 2) / H;                     // 0 dasar → 1 puncak
      const j = h > .98 ? 0 : (1 - h) * .22 + .05;
      const d = new THREE.Vector3((rnd() - .5) * j, (rnd() - .5) * j * .8, (rnd() - .5) * j);
      if (h > .55 && h < .98) { d.x += Math.sin(v.z * 3) * .08; d.y += Math.cos(v.x * 4) * .06; }   // bahu lereng
      if (h > .98) d.x += .12;                                                                      // puncak sedikit miring
      moved.set(k, d);
    }
    p.setXYZ(i, v.x + moved.get(k).x, v.y + moved.get(k).y, v.z + moved.get(k).z);
  }
  g.translate(0, H / 2, 0);
  const ng = g.toNonIndexed(); ng.computeVertexNormals();
  return ng;
}

function scene() {
  // reduced-motion hanya menggambar satu frame → simpan buffer agar tidak hilang saat halaman dilukis ulang
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: reduce });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, small ? 1.5 : 2));
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = !small;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const sc = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  sc.environment = pmrem.fromScene(new RoomEnvironment(renderer), .04).texture;
  const cam = new THREE.PerspectiveCamera(30, 1, .1, 100);

  sc.add(new THREE.HemisphereLight(0xffffff, 0xd5e3ea, .9));
  const key = new THREE.DirectionalLight(0xfff6e8, 2.2); key.position.set(4, 7, 5); key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 8; key.shadow.bias = -.0004;
  Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 }); sc.add(key);
  const rimT = new THREE.PointLight(0x14b8a6, 16, 12); rimT.position.set(-3, 2.6, -2); sc.add(rimT);
  const rimG = new THREE.PointLight(0xf5c46b, 10, 10); rimG.position.set(3, 1.2, -2.5); sc.add(rimG);

  const world = new THREE.Group(); sc.add(world);
  const glow = glowTex();

  // ---------------- Alas marmer + cincin cahaya
  const base = new THREE.Group(); world.add(base);
  const marble = new THREE.MeshPhysicalMaterial({ color: 0xf8fafc, roughness: .22, metalness: 0, clearcoat: 1, clearcoatRoughness: .12 });
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.45, .22, 96), marble);
  plinth.position.y = -.11; plinth.receiveShadow = true; plinth.castShadow = true; base.add(plinth);
  const step = new THREE.Mesh(new THREE.CylinderGeometry(2.55, 2.7, .1, 96), new THREE.MeshPhysicalMaterial({ color: 0xe6eef2, roughness: .35, clearcoat: .6 }));
  step.position.y = -.27; step.receiveShadow = true; base.add(step);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x14b8a6, transparent: true, opacity: .95 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(2.31, .018, 12, 180), ringMat); ring.rotation.x = Math.PI / 2; ring.position.y = .002; base.add(ring);
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xd4a64a, metalness: 1, roughness: .25 });
  const goldBand = new THREE.Mesh(new THREE.TorusGeometry(2.47, .025, 12, 180), goldMat); goldBand.rotation.x = Math.PI / 2; goldBand.position.y = -.22; base.add(goldBand);
  // garis kompas halus di permukaan alas
  const tickPts = [];
  for (let i = 0; i < 72; i++) { const a = i / 72 * Math.PI * 2, r0 = i % 6 ? 2.08 : 1.96; tickPts.push(new THREE.Vector3(Math.cos(a) * r0, .004, Math.sin(a) * r0), new THREE.Vector3(Math.cos(a) * 2.2, .004, Math.sin(a) * 2.2)); }
  base.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(tickPts), new THREE.LineBasicMaterial({ color: 0x0f766e, transparent: true, opacity: .35 })));
  // bayangan kontak lembut
  const contact = new THREE.Mesh(new THREE.CircleGeometry(3.4, 64), new THREE.MeshBasicMaterial({ map: glowTex('rgba(15,23,42,.9)'), color: 0x0f172a, transparent: true, opacity: .16, depthWrite: false }));
  contact.rotation.x = -Math.PI / 2; contact.position.y = -.33; base.add(contact);

  // ---------------- Kristal gunung
  const crystal = new THREE.Group(); world.add(crystal);
  const mGeo = mountainGeometry();
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0xcff5ee, metalness: 0, roughness: .05, transmission: small ? 0 : 1, thickness: 1.8, ior: 1.55,
    iridescence: .85, iridescenceIOR: 1.3, clearcoat: 1, clearcoatRoughness: .05, envMapIntensity: 1.25,
    flatShading: true, transparent: small, opacity: small ? .55 : 1, attenuationColor: new THREE.Color(0x2dd4bf), attenuationDistance: 1.9
  });
  const mountain = new THREE.Mesh(mGeo, glass); mountain.castShadow = true; crystal.add(mountain);
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(mGeo, 18), new THREE.LineBasicMaterial({ color: 0x0f766e, transparent: true, opacity: .5 }));
  crystal.add(edges);
  // Inti kontur bercahaya (irisan horizontal di dalam kristal)
  const core = new THREE.Group(); crystal.add(core);
  const contours = [];
  for (let i = 1; i <= 9; i++) {
    const y = i * .22, r = 1.22 * (1 - y / 2.35) * .82;
    if (r < .05) continue;
    const pts = []; const rr = rand(i * 31);
    for (let k = 0; k <= 64; k++) { const a = k / 64 * Math.PI * 2; const w = r * (1 + Math.sin(a * 3 + i) * .08 + (rr() - .5) * .04); pts.push(new THREE.Vector3(Math.cos(a) * w, y, Math.sin(a) * w)); }
    pts[64].copy(pts[0]);
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x0d9488, transparent: true, opacity: .7 }));
    line.userData.y = y; core.add(line); contours.push(line);
  }
  // Garis pindai keemasan yang naik
  const scan = new THREE.Mesh(new THREE.TorusGeometry(1, .012, 8, 128), new THREE.MeshBasicMaterial({ color: 0xf5c46b, transparent: true, opacity: .9 }));
  scan.rotation.x = Math.PI / 2; crystal.add(scan);
  const scanHalo = new THREE.Mesh(new THREE.RingGeometry(.9, 1.1, 96), new THREE.MeshBasicMaterial({ color: 0xf5c46b, transparent: true, opacity: .18, side: THREE.DoubleSide, depthWrite: false }));
  scanHalo.rotation.x = -Math.PI / 2; crystal.add(scanHalo);
  // Suar puncak
  const peak = new THREE.Vector3(.12, 2.3, 0);
  const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(.07), new THREE.MeshStandardMaterial({ color: 0xf5c46b, emissive: 0xf5a524, emissiveIntensity: 2.2, metalness: .5, roughness: .2 }));
  beacon.position.copy(peak).add(new THREE.Vector3(0, .16, 0)); crystal.add(beacon);
  const beaconGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xf5c46b, transparent: true, depthWrite: false, opacity: .8 }));
  beaconGlow.position.copy(beacon.position); beaconGlow.scale.setScalar(.8); crystal.add(beaconGlow);
  const waves = [0, 1, 2].map(k => {
    const w = new THREE.Mesh(new THREE.TorusGeometry(.3, .006, 6, 96), new THREE.MeshBasicMaterial({ color: 0x0d9488, transparent: true, depthWrite: false }));
    w.rotation.x = Math.PI / 2; w.position.copy(beacon.position); w.userData.p = k / 3; crystal.add(w); return w;
  });

  // ---------------- Orbit node sensor
  const LV = [0x22c55e, 0xeab308, 0xf97316, 0xef4444];
  const orbits = [
    { r: 2.9, tilt: .32, yaw: .2, speed: .16, y: 1.2, n: 4 },
    { r: 3.45, tilt: -.22, yaw: 1.4, speed: -.11, y: 1.5, n: 3 },
    { r: 2.45, tilt: .55, yaw: 2.6, speed: .22, y: 1.8, n: 2 }
  ].map((o, oi) => {
    const g = new THREE.Group(); g.rotation.set(o.tilt, o.yaw, 0); g.position.y = o.y; world.add(g);
    const path = new THREE.Mesh(new THREE.TorusGeometry(o.r, .006, 6, 220), new THREE.MeshBasicMaterial({ color: oi === 1 ? 0xd4a64a : 0x0f766e, transparent: true, opacity: .35 }));
    path.rotation.x = Math.PI / 2; g.add(path);
    const nodes = [];
    for (let k = 0; k < o.n; k++) {
      const color = LV[(k + oi) % 4];
      const m = new THREE.Mesh(new THREE.SphereGeometry(.065, 24, 16), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: .9, roughness: .3 }));
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color, transparent: true, depthWrite: false, opacity: .55 })); halo.scale.setScalar(.45); m.add(halo);
      g.add(m); nodes.push({ m, halo, off: k / o.n });
    }
    return { ...o, g, path, nodes };
  });

  // ---------------- Debu cahaya
  const N = small ? 260 : 620, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), spd = new Float32Array(N);
  const r0 = rand(99), cT = new THREE.Color(0x14b8a6), cG = new THREE.Color(0xe0b25a);
  for (let i = 0; i < N; i++) {
    const a = r0() * Math.PI * 2, rr = 1.6 + r0() * 3.4;
    pos.set([Math.cos(a) * rr, r0() * 4.6 - .3, Math.sin(a) * rr], i * 3);
    (r0() < .55 ? cT : cG).toArray(col, i * 3); spd[i] = .05 + r0() * .12;
  }
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); dg.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const dust = new THREE.Points(dg, new THREE.PointsMaterial({ size: .045, map: glow, vertexColors: true, transparent: true, opacity: .85, depthWrite: false, sizeAttenuation: true }));
  world.add(dust);

  // ---------------- Kamera, tata letak, interaksi
  const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  host.addEventListener('pointermove', e => { const r = host.getBoundingClientRect(); mouse.tx = (e.clientX - r.left) / r.width - .5; mouse.ty = (e.clientY - r.top) / r.height - .5; }, { passive: true });
  host.addEventListener('pointerleave', () => { mouse.tx = 0; mouse.ty = 0; });
  let shiftX = 0, shiftY = 0;
  function resize() {
    const w = host.clientWidth, h = host.clientHeight;
    renderer.setSize(w, h, false); cam.aspect = w / h;
    // Komposisi: judul di atas-kiri, monumen kristal di bawah-kanan panel
    shiftX = w > 640 ? -w * .2 : 0;
    shiftY = h > 480 ? -h * .2 : -h * .08;
    cam.setViewOffset(w, h, shiftX, shiftY, w, h);
    cam.fov = w / h < .9 ? 36 : 30;
    cam.updateProjectionMatrix();
  }
  addEventListener('resize', () => { resize(); if (reduce) frame(performance.now()); }); resize();

  let t0 = null, last = 0, visible = false, raf = 0;
  function frame(ms) {
    const t = ms / 1000; if (t0 === null) t0 = t;
    const dt = Math.min(.05, t - last || .016); last = t;
    const age = reduce ? 99 : t - t0;
    mouse.x += (mouse.tx - mouse.x) * .05; mouse.y += (mouse.ty - mouse.y) * .05;

    // Intro: kamera turun & mendekat, kristal naik dari alas
    const k = easeIO(age / 3.2);
    const ang = -.55 + t * .06 + mouse.x * .5 + (1 - k) * .9;
    const R = 14.5 + (1 - k) * 4, H = 4.2 + (1 - k) * 3.5 - mouse.y * 1.2;
    cam.position.set(Math.sin(ang) * R, H, Math.cos(ang) * R);
    cam.lookAt(0, 1.05, 0);

    const rise = ease((age - .3) / 2.2);
    crystal.position.y = -2.4 * (1 - rise);
    crystal.scale.setScalar(.6 + .4 * rise);
    crystal.rotation.y = t * .12;
    glass.opacity = small ? .55 * rise : 1;
    edges.material.opacity = .5 * rise;

    // Kontur berdenyut mengikuti pindaian
    const sy = ((t * .45) % 1) * 2.35;
    scan.position.y = scanHalo.position.y = sy;
    const sr = Math.max(.04, 1.22 * (1 - sy / 2.35) * .95);
    scan.scale.setScalar(sr); scanHalo.scale.setScalar(sr);
    scan.material.opacity = .9 * rise * Math.sin(Math.min(1, sy / 2.35) * Math.PI) + .05;
    scanHalo.material.opacity = .2 * rise;
    for (const c of contours) c.material.opacity = (.25 + .65 * Math.exp(-Math.pow((c.userData.y - sy) * 4, 2))) * rise;

    // Suar & gelombang sinyal
    beacon.rotation.y = t * 1.5;
    beaconGlow.material.opacity = (.55 + .35 * Math.sin(t * 3)) * rise;
    waves.forEach(w => { const p = (t * .5 + w.userData.p) % 1; w.scale.setScalar(.4 + p * 6); w.material.opacity = (1 - p) * .55 * rise; });

    // Orbit
    const oa = ease((age - 1.4) / 1.6);
    for (const o of orbits) {
      o.path.material.opacity = .35 * oa;
      for (const n of o.nodes) {
        const a = (n.off + t * o.speed) * Math.PI * 2;
        n.m.position.set(Math.cos(a) * o.r, 0, Math.sin(a) * o.r);
        n.m.scale.setScalar(Math.max(.001, oa));
        n.halo.material.opacity = (.4 + .25 * Math.sin(t * 2.5 + a)) * oa;
      }
    }
    ring.material.opacity = .55 + .4 * Math.sin(t * 1.6);

    // Debu naik perlahan
    if (!reduce) {
      for (let i = 0; i < N; i++) { pos[i * 3 + 1] += spd[i] * dt; if (pos[i * 3 + 1] > 4.4) pos[i * 3 + 1] = -.3; }
      dg.attributes.position.needsUpdate = true;
    }
    dust.material.opacity = .85 * ease((age - .8) / 2);

    renderer.render(sc, cam);
    if (visible && !reduce) raf = requestAnimationFrame(frame);
  }
  new IntersectionObserver(([en]) => { visible = en.isIntersecting; cancelAnimationFrame(raf); if (visible) raf = requestAnimationFrame(frame); }, { threshold: 0 }).observe(host);
  frame(performance.now());
}

// HP: panel hero terlalu pendek untuk monumen 3D — lewati agar hemat baterai
if (canvas && host && webgl() && !matchMedia('(max-width: 767px)').matches) {
  try { scene(); } catch (e) { console.warn('[MISTRAIL] adegan 3D login gagal:', e); }
}
