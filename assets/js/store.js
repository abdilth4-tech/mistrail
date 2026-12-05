/*
 * MISTRAIL — Lapisan data & autentikasi.
 *
 * Dua sumber data dengan antarmuka yang sama:
 *  - DATA DUMMY (dataSource 'demo'): data dari simulator node virtual, bertambah tiap 10 menit.
 *  - FIRESTORE (dataSource 'firestore'): listener real-time (onSnapshot) ke koleksi di bagian 4 spesifikasi.
 * Login memakai Firebase Auth bila MT.config.firebase diisi, terlepas dari sumber data.
 *
 * Halaman hanya memakai fungsi di MT.store dan MT.auth, sehingga sumber data bisa ditukar.
 */
window.MT = window.MT || {};
(function (MT) {
  'use strict';
  const u = MT.u, cfg = MT.config;
  const STEP = 600000, H_MS = 3600000, DAY_MS = 86400000;
  const listeners = new Set();
  let readyPromise = null;
  let state = {
    nodes: [], readings: {}, alerts: [], sirenEvents: [], gateways: [],
    thresholds: cfg.defaultThresholds, analysis: null, guide: null, publicStatus: null
  };
  // Login dan sumber data dipisah: login bisa memakai Firebase Auth sementara data masih dummy (simulator).
  const authMode = cfg.firebase ? 'firebase' : 'demo';
  // 'firebase' = Firestore penuh · 'rtdb' = bacaan sensor dari Realtime Database alat (metadata node tetap di Firestore)
  const mode = authMode !== 'firebase' ? 'demo' : cfg.dataSource === 'firestore' ? 'firebase' : cfg.dataSource === 'rtdb' && cfg.rtdb ? 'rtdb' : 'demo';

  // Lokasi pengguna (Geolocation) → di mode demo, area 4 × 4 km node virtual dipusatkan di lokasi itu
  // sehingga peta menampilkan wilayah nyata di sekitar pengguna. Di mode Firestore koordinat node sudah asli.
  const LOC_KEY = 'mt.userLoc';
  function originAround(p) {
    return { lat: +(p.lat + 2 / 110.574).toFixed(6), lng: +(p.lng - 2 / (111.32 * Math.cos(p.lat * Math.PI / 180))).toFixed(6) };
  }
  if (mode === 'demo') {
    const saved = u.ls.get(LOC_KEY, null);
    if (saved && isFinite(saved.lat) && isFinite(saved.lng)) cfg.origin = originAround(saved);
  }

  function emit(reason) { for (const fn of listeners) { try { fn(reason); } catch (e) { console.error(e); } } }
  // Ganti bahasa (i18n.js) → semua pelanggan merender ulang teks dinamisnya.
  window.addEventListener('mt:lang', () => emit('lang'));

  // =====================================================================
  // MODE DEMO
  // =====================================================================
  const demo = {
    anchor() {
      // Jangkar skenario disimpan per sesi agar riwayat konsisten saat berpindah halaman.
      let a = null;
      try { a = Number(sessionStorage.getItem('mt.anchor')) || null; } catch (e) { /* */ }
      if (!a || Date.now() - a > 6 * 3600000) {
        a = Date.now();
        try { sessionStorage.setItem('mt.anchor', String(a)); } catch (e) { /* */ }
      }
      return a;
    },
    build() {
      const d = MT.sim.generate({
        origin: cfg.origin, thresholds: state.thresholds, scenarioEnd: demo.anchorMs, now: Date.now(),
        gatewayName: 'Gateway ' + cfg.villageName   // eslint-disable-line mistrail/no-untranslated -- nama perangkat (data)
      });
      demo.end = d.end;
      state.readings = d.readings;
      state.alerts = d.alerts;
      state.sirenEvents = d.sirenEvents;
      state.gateways = d.gateways.map(g => Object.assign(g, { lastSeenAt: Math.max(g.lastSeenAt, Date.now() - 60000) }));
      state.analysis = d.analysis;
      // Gabungkan perubahan admin (disimpan di browser pada mode demo)
      const over = u.ls.get('mt.demo.nodeEdits', {});
      const added = u.ls.get('mt.demo.nodesAdded', []);
      const removed = new Set(u.ls.get('mt.demo.nodesRemoved', []));
      state.nodes = d.nodes.map(n => over[n.id] ? deepMerge(n, over[n.id]) : n)
        .concat(added.map(n => deepMerge({ latest: null, lastSeenAt: null, isVirtual: false, installedAt: Date.now() }, n)))
        .filter(n => !removed.has(n.id));
      state.guide = MT.guideDefault;
    },
    init() {
      const th = u.ls.get('mt.demo.thresholds', null);
      if (th) state.thresholds = th;
      demo.anchorMs = demo.anchor();
      demo.build();
      // "Real-time": bacaan baru tiap 10 menit, dan penyegaran label waktu tiap 30 detik.
      setInterval(() => {
        if (Math.floor(Date.now() / STEP) * STEP > demo.end) { demo.build(); emit('data'); }
        else emit('clock');
      }, 30000);
      return Promise.resolve();
    },
    getReadings(id, from, to) {
      const list = state.readings[id] || [];
      return Promise.resolve(list.filter(r => r.ts >= from && r.ts <= to));
    },
    saveNode(node, isNew) {
      if (isNew) {
        const added = u.ls.get('mt.demo.nodesAdded', []);
        added.push(node); u.ls.set('mt.demo.nodesAdded', added);
      } else {
        const over = u.ls.get('mt.demo.nodeEdits', {});
        over[node.id] = deepMerge(over[node.id] || {}, node); u.ls.set('mt.demo.nodeEdits', over);
      }
      demo.build(); emit('data');
      return Promise.resolve();
    },
    saveThresholds(th) {
      u.ls.set('mt.demo.thresholds', th); state.thresholds = th; demo.build(); emit('data');
      return Promise.resolve();
    }
  };

  // =====================================================================
  // MODE FIRESTORE (Firebase JS SDK compat, dimuat dari CDN gstatic)
  // =====================================================================
  const FB_VER = '10.12.2';
  const fb = { db: null, auth: null, user: null, role: null };
  const toMs = (t) => (t == null ? null : typeof t === 'number' ? t : t.toMillis ? t.toMillis() : t instanceof Date ? t.getTime() : t.seconds != null ? t.seconds * 1000 : null);
  function normReading(r, nodeId) {
    if (!r) return null;
    return Object.assign({}, r, { nodeId: r.nodeId || nodeId, ts: toMs(r.ts), receivedAt: toMs(r.receivedAt) });
  }
  /** Akun admin bawaan: email terverifikasi yang SHA-256-nya ada di cfg.adminEmailHashes (dicek ulang oleh rules). */
  async function isBootstrapAdmin(user) {
    if (user && (cfg.adminUids || []).includes(user.uid)) return true;
    const list = cfg.adminEmailHashes || [];
    if (!user || !user.email || !user.emailVerified || !list.length || !(window.crypto && crypto.subtle)) return false;
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(user.email.toLowerCase()));
    const hex = Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
    return list.includes(hex);
  }
  // Firebase Auth (+ peran dari users/{uid})
  const fbAuth = {
    async init() {
      const base = `https://www.gstatic.com/firebasejs/${FB_VER}/`;
      await u.loadScript(base + 'firebase-app-compat.js');
      await Promise.all([u.loadScript(base + 'firebase-auth-compat.js'), u.loadScript(base + 'firebase-firestore-compat.js')]
        .concat(mode === 'rtdb' ? [u.loadScript(base + 'firebase-database-compat.js')] : []));
      if (!firebase.apps.length) firebase.initializeApp(cfg.firebase);
      fb.db = firebase.firestore();
      fb.auth = firebase.auth();
      fb.user = await new Promise(res => { const off = fb.auth.onAuthStateChanged(x => { off(); res(x); }); });
      if (fb.user) {
        try {
          const ref = fb.db.doc('users/' + fb.user.uid);
          const us = await ref.get();
          const boot = await isBootstrapAdmin(fb.user);
          if (us.exists) {
            fb.role = us.data();
            // Admin bawaan yang dokumennya masih "viewer" (pernah login sebelumnya) → naikkan sekali.
            if (boot && fb.role.role !== 'admin') {
              await ref.update({ role: 'admin' }).then(() => { fb.role = Object.assign({}, fb.role, { role: 'admin' }); })
                .catch(e => console.warn('[MISTRAIL] gagal menaikkan admin bawaan:', e.message));
            }
          } else {
            // Pengguna baru (mis. login Google pertama kali) otomatis "viewer", kecuali admin bawaan.
            fb.role = { name: fb.user.displayName || fb.user.email, email: fb.user.email, role: boot ? 'admin' : 'viewer' };
            await ref.set(Object.assign({}, fb.role, { createdAt: firebase.firestore.FieldValue.serverTimestamp() })).catch(e => console.warn('[MISTRAIL] gagal membuat users doc:', e.message));
          }
        } catch (e) { fb.role = { role: 'viewer' }; }
      }
      fb.ready = true;
      const usr = MT.auth.user();
      if (usr) u.ls.set('mt.userCache', usr); else u.ls.del('mt.userCache');
    }
  };

  const firebaseSrc = {
    async init() {
      const db = fb.db;
      const waits = [];
      const watch = (ref, apply) => {
        let first = true;
        waits.push(new Promise(res => {
          ref.onSnapshot(snap => { apply(snap); if (first) { first = false; res(); } else emit('data'); },
            err => { console.warn('[MISTRAIL] listener ditolak/gagal:', err.message); if (first) { first = false; res(); } });
        }));
      };
      // Publik
      watch(db.doc('content/guide'), s => { state.guide = s.exists ? s.data() : MT.guideDefault; });
      watch(db.doc('public/status'), s => { state.publicStatus = s.exists ? s.data() : null; });
      if (fb.user) {
        watch(db.doc('settings/thresholds'), s => { if (s.exists) state.thresholds = Object.assign({}, cfg.defaultThresholds, s.data(), { updatedAt: toMs(s.data().updatedAt) }); });
        watch(db.doc('analysis/latest'), s => { state.analysis = s.exists ? s.data() : null; });
        watch(db.collection('nodes'), s => {
          state.nodes = s.docs.map(d => {
            const n = d.data();
            return Object.assign({}, n, { id: n.id || d.id, installedAt: toMs(n.installedAt), placement: n.placement ? Object.assign({}, n.placement, { at: toMs(n.placement.at) }) : null, lastSeenAt: toMs(n.lastSeenAt), latest: normReading(n.latest, n.id || d.id) });
          }).sort((a, b) => a.id.localeCompare(b.id));
        });
        watch(db.collection('gateways'), s => {
          state.gateways = s.docs.map(d => {
            const g = d.data();
            return Object.assign({}, g, { id: g.id || d.id, lastSeenAt: toMs(g.lastSeenAt), lastUploadAt: toMs(g.lastUploadAt), siren: Object.assign({}, g.siren, { since: toMs(g.siren && g.siren.since) }) });
          });
        });
        watch(db.collection('alerts').orderBy('ts', 'desc').limit(500), s => {
          state.alerts = s.docs.map(d => Object.assign({ id: d.id }, d.data(), { ts: toMs(d.data().ts) }));
        });
        watch(db.collection('sirenEvents').orderBy('onAt', 'desc').limit(200), s => {
          state.sirenEvents = s.docs.map(d => Object.assign({ id: d.id }, d.data(), { onAt: toMs(d.data().onAt), offAt: toMs(d.data().offAt) }));
        });
      }
      await Promise.race([Promise.all(waits), new Promise(r => setTimeout(r, 8000))]);
      setInterval(() => emit('clock'), 30000);
    },
    async getReadings(id, from, to) {
      const snap = await fb.db.collection('nodes').doc(id).collection('readings')
        .where('ts', '>=', new Date(from)).where('ts', '<=', new Date(to)).orderBy('ts').get();
      return snap.docs.map(d => normReading(d.data(), id));
    },
    async saveNode(node) {
      await fb.db.doc('nodes/' + node.id).set(node, { merge: true });
    },
    async placeNode(id, upd) {
      const data = {
        'location.lat': upd.location.lat, 'location.lng': upd.location.lng,
        placement: Object.assign({}, upd.placement, { at: firebase.firestore.FieldValue.serverTimestamp() })
      };
      if (upd.tiltBaseline) data['calibration.tiltBaseline'] = upd.tiltBaseline;
      await fb.db.doc('nodes/' + id).update(data);
    },
    async saveNodeLocation(id, p) {
      // Hanya lat/lng (field lain di location, mis. elevationM, tetap); sesuai rules: pengguna login boleh ubah `location` saja.
      await fb.db.doc('nodes/' + id).update({ 'location.lat': p.lat, 'location.lng': p.lng });
    },
    async saveThresholds(th) {
      await fb.db.doc('settings/thresholds').set(Object.assign({}, th, {
        updatedAt: firebase.firestore.FieldValue.serverTimestamp(), updatedBy: (fb.user && fb.user.email) || ''
      }), { merge: true });
    }
  };

  // =====================================================================
  // MODE RTDB — data sensor alat dari Firebase Realtime Database, diolah oleh MT.idx (indices.js)
  //   <root>/<nodeKey>/terkini   bacaan terbaru
  //   <root>/<nodeKey>/riwayat   bacaan berkala (kunci push, urut waktu)
  //   <root>/<nodeKey>/kejadian  perubahan status menurut alat (tidak dipakai: peringatan dihitung ulang dari indeks)
  // Nama, jenis, lokasi, pemasangan & kalibrasi tetap di Firestore nodes/{ID} (ID = kunci alat huruf besar).
  // =====================================================================
  const rtdbSrc = (function () {
    const X = MT.idx;
    const WINDOW = 72 * H_MS;
    const per = {};          // nodeKey → { list, daily: [[ts, mm24h]], samples, terkini, lastKey, gasBase, processed }
    let rdb = null, metas = {}, metaReady = false;
    const idOf = (key) => key.toUpperCase();
    const keyOf = (id) => (Object.keys(per).find(k => idOf(k) === id) || id.toLowerCase());
    const ref = (key, sub) => rdb.ref(cfg.rtdb.root + '/' + key + (sub ? '/' + sub : ''));

    /** Hujan 24 jam terdekat (±3 jam) di sekitar ts, dari riwayat termuat atau sampel harian. */
    function rain24At(key, ts) {
      const p = per[key];
      let best = null, bd = 3 * H_MS;
      const look = (t, v) => { const d = Math.abs(t - ts); if (v != null && d <= bd) { bd = d; best = v; } };
      for (const r of p.list) look(r.ts, r.rain.mm24h);
      for (const [t, v] of p.daily) look(t, v);
      return best;
    }
    function rebuild() {
      const nodes = [], alerts = [], pending = [], th = state.thresholds;
      for (const key of Object.keys(per)) {
        const p = per[key], id = idOf(key);
        if (!metas[id]) {
          // Alat mengirim data tetapi belum ditambahkan admin → tidak ditampilkan; hanya admin melihatnya sebagai "terdeteksi".
          const last = p.terkini || p.list[p.list.length - 1] || null;
          pending.push({ id, rtdbKey: key, lastSeenAt: last ? last.ts : null });
          continue;
        }
        const list = p.list.slice();
        const cur = p.terkini && (!list.length || p.terkini.ts > list[list.length - 1].ts) ? p.terkini : null;
        if (cur) list.push(cur);
        p.gasBase = X.gasBaseline(list);
        alerts.push(...X.process(list, { thresholds: th, landslide: cfg.landslide, gasBase: p.gasBase, rain24At: (ts) => rain24At(key, ts) }));
        const latest = list.length ? list[list.length - 1] : null;
        const m = metas[id] || {};
        const node = Object.assign({
          name: 'Node ' + key.replace(/^\D+/, ''),   // eslint-disable-line mistrail/no-untranslated -- nama bawaan perangkat (data)
          type: 'slope', isVirtual: false, gatewayId: 'NET-' + id, calibration: {}, location: null
        }, m, {
          id, rtdbKey: key, registered: !!metas[id], sendIntervalMin: 5, latest, lastSeenAt: latest ? latest.receivedAt : null,
          installedAt: toMs(m.installedAt), placement: m.placement ? Object.assign({}, m.placement, { at: toMs(m.placement.at) }) : null
        });
        nodes.push(node);
        p.processed = list;
        // Kesiapsiagaan harian: riwayat 72 jam penuh + sampel tiap beberapa jam untuk hari-hari sebelumnya.
        const R = cfg.readiness;
        if (R) {
          const old = (p.samples || []).filter(r => !list.length || r.ts < list[0].ts);
          node.readiness = X.readiness(old.concat(list), Date.now(), R, cfg.landslide, { daysNoRain: latest && latest.calc ? latest.calc.daysNoRain : null });
        }
      }
      state.nodes = nodes.sort((a, b) => a.id.localeCompare(b.id));
      state.pending = pending.sort((a, b) => a.id.localeCompare(b.id));
      state.alerts = alerts.sort((a, b) => b.ts - a.ts);
      // Alat mengirim langsung lewat internet (tanpa gateway LoRa): koneksinya ditampilkan sebagai "gateway".
      state.gateways = nodes.map(n => ({
        id: n.gatewayId,
        name: n.name + ' · WiFi',   // eslint-disable-line mistrail/no-untranslated -- nama koneksi (data)
        internet: n.lastSeenAt && Date.now() - n.lastSeenAt < cfg.gatewayOfflineMinutes * 60000 ? 'wifi' : 'offline',
        lastSeenAt: n.lastSeenAt, lastUploadAt: n.lastSeenAt, siren: { on: false, since: null }
      }));
    }
    async function loadNode(key) {
      const now = Date.now();
      const p = per[key] = per[key] || { list: [], daily: [], terkini: null };
      const snap = await ref(key, 'riwayat').orderByKey().startAt(X.pushKeyAt(now - WINDOW)).once('value');
      const list = [];
      p.lastKey = null;
      snap.forEach(c => { const r = X.normalize(idOf(key), c.val()); if (r) list.push(r); p.lastKey = c.key; });
      p.list = list.sort((a, b) => a.ts - b.ts);
      // Sampel harian 15 hari (hujan kumulatif 3 & 15 hari) tanpa mengunduh seluruh riwayat
      const days = await Promise.all(Array.from({ length: 15 }, (_, i) => i + 1).map(k =>
        ref(key, 'riwayat').orderByKey().startAt(X.pushKeyAt(now - k * DAY_MS - 3 * H_MS)).limitToFirst(1).once('value')
          .then(s => { let v = null; s.forEach(c => { v = c.val(); }); return v && v.hujan && v.waktu <= now - k * DAY_MS + 3 * H_MS ? [v.waktu, v.hujan.mm_24jam] : null; })
          .catch(() => null)));
      p.daily = days.filter(Boolean);
      // Sampel riwayat lama (di luar jendela 72 jam) tiap sampleEveryH jam untuk kesiapsiagaan harian
      const R = cfg.readiness;
      if (R) {
        const step = R.sampleEveryH * H_MS, offs = [];
        for (let off = WINDOW + step; off <= R.days * DAY_MS; off += step) offs.push(off);
        const got = await Promise.all(offs.map(off =>
          ref(key, 'riwayat').orderByKey().startAt(X.pushKeyAt(now - off)).limitToFirst(1).once('value')
            .then(s => { let v = null; s.forEach(c => { v = c.val(); }); return v && v.waktu < now - off + step ? X.normalize(idOf(key), v) : null; })
            .catch(() => null)));
        p.samples = got.filter(Boolean).sort((a, b) => a.ts - b.ts);
      }
      const t = await ref(key, 'terkini').once('value');
      p.terkini = X.normalize(idOf(key), t.val());
    }
    function live(key) {
      const p = per[key];
      ref(key, 'terkini').on('value', s => { p.terkini = X.normalize(idOf(key), s.val()); rebuild(); emit('data'); });
      const q = ref(key, 'riwayat').orderByKey().startAt(p.lastKey || X.pushKeyAt(Date.now()));
      q.on('child_added', c => {
        if (c.key === p.lastKey) return;
        const r = X.normalize(idOf(key), c.val());
        if (!r) return;
        p.list.push(r);
        const cut = Date.now() - WINDOW;
        while (p.list.length && p.list[0].ts < cut) p.list.shift();
        rebuild(); emit('data');
      });
    }
    return {
      async init() {
        rdb = firebase.app().database(cfg.rtdb.url);
        const db = fb.db;
        state.guide = MT.guideDefault;
        db.doc('content/guide').onSnapshot(s => { state.guide = s.exists ? s.data() : MT.guideDefault; state.realGuide = s.exists; }, () => {});
        // Metadata node (nama, lokasi, pemasangan) & ambang dari Firestore
        const firstMeta = new Promise(res => {
          if (!fb.user) { res(); return; }
          db.collection('nodes').onSnapshot(s => {
            metas = {};
            s.docs.forEach(d => { metas[d.id] = d.data(); });
            if (metaReady) { rebuild(); emit('data'); } else { metaReady = true; res(); }
          }, err => { console.warn('[MISTRAIL] metadata node:', err.message); metaReady = true; res(); });
          db.doc('settings/thresholds').onSnapshot(s => {
            if (s.exists) state.thresholds = Object.assign({}, cfg.defaultThresholds, s.data(), { updatedAt: toMs(s.data().updatedAt) });
            if (metaReady) { rebuild(); emit('data'); }
          }, () => {});
        });
        // Daftar alat: permintaan REST "shallow" hanya mengambil nama kunci (tidak mengunduh riwayat).
        const tok = fb.user ? await fb.user.getIdToken() : null;
        const url = cfg.rtdb.url.replace(/\/$/, '') + '/' + cfg.rtdb.root + '.json?shallow=true' + (tok ? '&auth=' + encodeURIComponent(tok) : '');
        const keys = await fetch(url).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
          .then(o => Object.keys(o || {}))
          .catch(e => { if (!fb.user) return []; throw new Error(MT.t('Gagal membaca Realtime Database: {msg}', { msg: e.message })); });
        await Promise.all([firstMeta, ...keys.map(loadNode)]);
        rebuild();
        keys.forEach(live);
        setInterval(() => { rebuild(); emit('clock'); }, 30000);
      },
      async getReadings(id, from, to) {
        const key = keyOf(id), p = per[key];
        if (!p) return [];
        const have = p.processed || [];
        if (have.length && from >= have[0].ts - 10 * 60000) return have.filter(r => r.ts >= from && r.ts <= to);
        // Di luar jendela 72 jam: ambil rentangnya dari RTDB lalu olah dengan rumus yang sama
        const snap = await ref(key, 'riwayat').orderByKey().startAt(X.pushKeyAt(from)).endAt(X.pushKeyAt(to + 1000) + '~').once('value');
        const list = [];
        snap.forEach(c => { const r = X.normalize(idOf(key), c.val()); if (r) list.push(r); });
        list.sort((a, b) => a.ts - b.ts);
        X.process(list, { thresholds: state.thresholds, landslide: cfg.landslide, gasBase: p.gasBase || X.gasBaseline(list), rain24At: (ts) => rain24At(key, ts) });
        return list.filter(r => r.ts >= from && r.ts <= to);
      },
      async saveNode(node, isNew) {
        const key = keyOf(node.id);
        if (isNew && !per[key]) throw new Error(MT.t('Alat {id} belum pernah mengirim data ke Realtime Database.', { id: node.id }));
        const doc = Object.assign({ rtdbKey: key, gatewayId: 'NET-' + node.id }, node,
          isNew ? { isVirtual: false, installedAt: firebase.firestore.FieldValue.serverTimestamp() } : {});
        await fb.db.doc('nodes/' + node.id).set(doc, { merge: true });
        if (isNew && !metas[node.id]) { metas[node.id] = doc; rebuild(); emit('data'); }
      },
      placeNode(id, upd) { return firebaseSrc.placeNode(id, upd); },
      saveNodeLocation(id, p) { return firebaseSrc.saveNodeLocation(id, p); },
      saveThresholds(th) { return firebaseSrc.saveThresholds(th); }
    };
  })();

  const src = mode === 'firebase' ? firebaseSrc : mode === 'rtdb' ? rtdbSrc : demo;

  function deepMerge(a, b) {
    const out = Array.isArray(a) ? a.slice() : Object.assign({}, a);
    for (const k in b) {
      const v = b[k];
      out[k] = v && typeof v === 'object' && !Array.isArray(v) && a && typeof a[k] === 'object' && a[k] ? deepMerge(a[k], v) : v;
    }
    return out;
  }

  // =====================================================================
  // API publik
  // =====================================================================
  MT.store = {
    mode,        // sumber data: 'demo' (dummy) | 'firebase' (Firestore)
    authMode,    // login: 'demo' | 'firebase'
    ready() {
      return readyPromise || (readyPromise = (async () => {
        if (authMode === 'firebase') await fbAuth.init();
        await src.init();
      })().catch(e => { console.error(e); u.toast(MT.t('Gagal memuat: {msg}', { msg: e.message }), 'error'); }));
    },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    thresholds() { return state.thresholds; },
    analysis() { return state.analysis; },
    guide() { return state.guide || MT.guideDefault; },
    nodes(opts = {}) {
      const showVirtual = opts.includeVirtual !== undefined ? opts.includeVirtual : true;
      return state.nodes.filter(n => showVirtual || !n.isVirtual);
    },
    node(id) { return state.nodes.find(n => n.id === id) || null; },
    gateways() { return state.gateways; },
    gateway() { return state.gateways[0] || null; },
    alerts() { return state.alerts; },
    sirenEvents() { return state.sirenEvents; },
    lastUpdate() { let m = null; for (const n of state.nodes) if (n.lastSeenAt != null && (m == null || n.lastSeenAt > m)) m = n.lastSeenAt; return m; },
    getReadings(id, from, to) { return src.getReadings(id, from, to); },
    async getReadingsMulti(ids, from, to) {
      const parts = await Promise.all(ids.map(id => src.getReadings(id, from, to)));
      return parts.flat();
    },
    /** Status publik untuk Panduan warga: level tertinggi per bahaya (tanpa data teknis). */
    publicStatus() {
      if (state.publicStatus) return state.publicStatus;
      if (!state.nodes.length) return null;
      const hazards = {};
      for (const h of u.HAZARDS) {
        let best = null;
        for (const n of state.nodes) {
          if (!n.latest) continue;
          const v = n.latest.indices[h.key], lv = n.latest.levels[h.key];
          if (!best || u.levelRank(lv) > u.levelRank(best.level) || (lv === best.level && v > best.value)) best = { level: lv, value: v };
        }
        hazards[h.key] = best;
      }
      const gw = state.gateways[0];
      return { hazards, updatedAt: MT.store.lastUpdate(), sirenOn: !!(gw && gw.siren && gw.siren.on) };
    },
    /** Lokasi pengguna terakhir yang diizinkan ({lat, lng, accuracy}) atau null. */
    userLocation() { return u.ls.get(LOC_KEY, null); },
    /**
     * Simpan lokasi pengguna. Mode demo: area node virtual dipindah ke sekitar lokasi ini bila bergeser
     * > 1 km (agar data tidak dibangun ulang tiap GPS bergerak sedikit). Mengembalikan true bila area berpindah.
     */
    setUserLocation(p) {
      const prev = u.ls.get(LOC_KEY, null);
      const loc = { lat: +p.lat.toFixed(6), lng: +p.lng.toFixed(6), accuracy: Math.round(p.accuracy || 0), at: Date.now() };
      if (mode !== 'demo') { u.ls.set(LOC_KEY, loc); return false; }
      const moved = !prev || Math.hypot((loc.lat - prev.lat) * 110.574, (loc.lng - prev.lng) * 111.32 * Math.cos(loc.lat * Math.PI / 180)) > 1;
      if (!moved) return false;
      u.ls.set(LOC_KEY, loc);
      cfg.origin = originAround(loc);
      if (readyPromise) { demo.build(); emit('data'); }
      return true;
    },
    /** Alat yang mengirim data ke Realtime Database tetapi belum ditambahkan admin (hanya untuk admin). */
    unregistered() { return MT.auth.isAdmin() ? (state.pending || []) : []; },
    /** true bila sungai/jalur/zona di peta milik lokasi nyata (mode demo, atau isi panduan dari Firestore). */
    realGeometry() { return mode === 'demo' || mode === 'firebase' || !!state.realGuide; },
    showVirtual(v) {
      if (v === undefined) return u.ls.get('mt.showVirtual', true);
      u.ls.set('mt.showVirtual', !!v); emit('prefs');
    },
    saveNode(node, isNew) {
      if (!MT.auth.isAdmin()) return Promise.reject(new Error(MT.t('Hanya admin yang dapat mengubah data node.')));
      return src.saveNode(node, isNew);
    },
    /**
     * Hapus perangkat — khusus admin. Hanya menghapus pendaftaran alat (Firestore nodes/{id}).
     * Data sensor di Realtime Database TIDAK disentuh (web app hanya membaca /mistrail); bila alat masih mengirim,
     * alat muncul lagi di "Alat terdeteksi" dan bisa ditambahkan ulang.
     */
    deleteNode(id) {
      if (!MT.auth.isAdmin()) return Promise.reject(new Error(MT.t('Hanya admin yang dapat menghapus perangkat.')));
      if (!MT.store.node(id)) return Promise.reject(new Error(MT.t('Node tidak ditemukan')));
      if (mode === 'demo') {
        u.ls.set('mt.demo.nodesAdded', u.ls.get('mt.demo.nodesAdded', []).filter(n => n.id !== id));
        const rm = u.ls.get('mt.demo.nodesRemoved', []);
        if (!rm.includes(id)) rm.push(id);
        u.ls.set('mt.demo.nodesRemoved', rm);
        demo.build(); emit('data');
        return Promise.resolve();
      }
      return fb.db.doc('nodes/' + id).delete();
    },
    /**
     * Pasang alat di lokasi admin (GPS HP) — khusus admin.
     * Sekaligus menyimpan kemiringan MPU saat ini sebagai acuan, dan mencatat siapa/kapan/akurasi.
     */
    placeNode(id, p) {
      const usr = MT.auth.user();
      if (!MT.auth.isAdmin()) return Promise.reject(new Error(MT.t('Hanya admin yang dapat menambahkan alat dan mengatur lokasinya.')));
      const n = MT.store.node(id);
      if (!n) return Promise.reject(new Error(MT.t('Node tidak ditemukan')));
      const location = { lat: +(+p.lat).toFixed(6), lng: +(+p.lng).toFixed(6) };
      if (!(Math.abs(location.lat) <= 90 && Math.abs(location.lng) <= 180)) return Promise.reject(new Error(MT.t('Koordinat tidak valid.')));
      const tilt = n.latest && n.latest.tilt;
      const tiltBaseline = tilt && tilt.pitchDeg != null ? { pitchDeg: tilt.pitchDeg, rollDeg: tilt.rollDeg } : null;
      const placement = { byUid: usr.uid || null, by: usr.name || usr.email || '', accuracyM: Math.round(p.accuracy || 0), method: 'gps' };
      const upd = { location, tiltBaseline, placement };
      if (mode !== 'demo') return src.placeNode(id, upd);
      const node = { id, location, placement: Object.assign({ at: Date.now() }, placement) };
      if (tiltBaseline) node.calibration = { tiltBaseline };
      return demo.saveNode(node, false);
    },
    /** Koreksi posisi dengan menyeret titik di peta — khusus admin. */
    saveNodeLocation(id, p) {
      if (!MT.auth.isAdmin()) return Promise.reject(new Error(MT.t('Hanya admin yang dapat mengubah data node.')));
      const loc = { lat: +p.lat, lng: +p.lng };
      if (!(Math.abs(loc.lat) <= 90 && Math.abs(loc.lng) <= 180)) return Promise.reject(new Error(MT.t('Koordinat tidak valid.')));
      return mode === 'firebase' ? firebaseSrc.saveNodeLocation(id, loc) : demo.saveNode({ id, location: loc }, false);
    },
    saveThresholds(th) {
      if (!MT.auth.isAdmin()) return Promise.reject(new Error(MT.t('Hanya admin yang dapat mengubah ambang.')));
      return src.saveThresholds(th);
    }
  };

  // =====================================================================
  // Autentikasi
  // =====================================================================
  MT.auth = {
    user() {
      if (authMode === 'firebase') {
        if (!fb.ready) return u.ls.get('mt.userCache', null);   // sebelum Firebase siap: pakai cache agar navbar langsung tampil
        if (!fb.user) return null;
        return { uid: fb.user.uid, email: fb.user.email, name: (fb.role && fb.role.name) || fb.user.displayName || fb.user.email, role: (fb.role && fb.role.role) || 'viewer', photo: fb.user.photoURL || null };
      }
      return u.ls.get('mt.demo.user', null);
    },
    isAdmin() { const x = MT.auth.user(); return !!x && x.role === 'admin'; },
    async login(email, password) {
      if (authMode === 'firebase') {
        await MT.store.ready();
        await fb.auth.signInWithEmailAndPassword(email, password);
        return;
      }
      // Mode demo: email apa pun diterima sebagai viewer kecuali mengandung "admin"/"operator".
      const role = /admin/i.test(email) ? 'admin' : /operator/i.test(email) ? 'operator' : 'viewer';
      u.ls.set('mt.demo.user', { email, name: email.split('@')[0], role });
    },
    /** Masuk dengan akun Google (popup; jatuh ke redirect bila popup diblokir). */
    async loginGoogle() {
      if (authMode !== 'firebase') throw new Error(MT.t('Login Google membutuhkan konfigurasi Firebase.'));
      await MT.store.ready();
      const p = new firebase.auth.GoogleAuthProvider();
      p.setCustomParameters({ prompt: 'select_account' });
      try {
        await fb.auth.signInWithPopup(p);
      } catch (e) {
        if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment', 'auth/cancelled-popup-request'].includes(e.code)) {
          await fb.auth.signInWithRedirect(p);
          return new Promise(() => {});
        }
        throw e;
      }
    },
    /** Kirim email untuk membuat/mengganti kata sandi (Firebase). */
    async resetPassword(email) {
      if (authMode !== 'firebase') throw new Error(MT.t('Fitur ini membutuhkan konfigurasi Firebase.'));
      await MT.store.ready();
      await fb.auth.sendPasswordResetEmail(email);
    },
    loginDemo(role) {
      const names = { admin: MT.tm('Admin Demo'), operator: MT.tm('Operator Demo'), viewer: MT.tm('Pemantau Demo') };
      u.ls.set('mt.demo.user', { email: role + '@demo.mistrail', name: names[role], role });
    },
    async logout() {
      if (authMode === 'firebase' && fb.auth) await fb.auth.signOut();
      u.ls.del('mt.demo.user'); u.ls.del('mt.userCache');
      location.href = 'login.html';
    }
  };
})(window.MT);
