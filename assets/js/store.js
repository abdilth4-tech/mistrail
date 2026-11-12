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
  const STEP = 600000;
  const listeners = new Set();
  let readyPromise = null;
  let state = {
    nodes: [], readings: {}, alerts: [], sirenEvents: [], gateways: [],
    thresholds: cfg.defaultThresholds, analysis: null, guide: null, publicStatus: null
  };
  // Login dan sumber data dipisah: login bisa memakai Firebase Auth sementara data masih dummy (simulator).
  const authMode = cfg.firebase ? 'firebase' : 'demo';
  const mode = authMode === 'firebase' && cfg.dataSource === 'firestore' ? 'firebase' : 'demo';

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
      state.nodes = d.nodes.map(n => over[n.id] ? deepMerge(n, over[n.id]) : n)
        .concat(added.map(n => deepMerge({ latest: null, lastSeenAt: null, isVirtual: false, installedAt: Date.now() }, n)));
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
  // Firebase Auth (+ peran dari users/{uid})
  const fbAuth = {
    async init() {
      const base = `https://www.gstatic.com/firebasejs/${FB_VER}/`;
      await u.loadScript(base + 'firebase-app-compat.js');
      await Promise.all([u.loadScript(base + 'firebase-auth-compat.js'), u.loadScript(base + 'firebase-firestore-compat.js')]);
      if (!firebase.apps.length) firebase.initializeApp(cfg.firebase);
      fb.db = firebase.firestore();
      fb.auth = firebase.auth();
      fb.user = await new Promise(res => { const off = fb.auth.onAuthStateChanged(x => { off(); res(x); }); });
      if (fb.user) {
        try {
          const ref = fb.db.doc('users/' + fb.user.uid);
          const us = await ref.get();
          if (us.exists) fb.role = us.data();
          else {
            // Pengguna baru (mis. login Google pertama kali) otomatis menjadi "viewer"; admin dapat menaikkan perannya.
            fb.role = { name: fb.user.displayName || fb.user.email, email: fb.user.email, role: 'viewer' };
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
            return Object.assign({}, n, { id: n.id || d.id, installedAt: toMs(n.installedAt), lastSeenAt: toMs(n.lastSeenAt), latest: normReading(n.latest, n.id || d.id) });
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
    async saveThresholds(th) {
      await fb.db.doc('settings/thresholds').set(Object.assign({}, th, {
        updatedAt: firebase.firestore.FieldValue.serverTimestamp(), updatedBy: (fb.user && fb.user.email) || ''
      }), { merge: true });
    }
  };

  const src = mode === 'firebase' ? firebaseSrc : demo;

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
    showVirtual(v) {
      if (v === undefined) return u.ls.get('mt.showVirtual', true);
      u.ls.set('mt.showVirtual', !!v); emit('prefs');
    },
    saveNode(node, isNew) {
      if (!MT.auth.isAdmin()) return Promise.reject(new Error(MT.t('Hanya admin yang dapat mengubah data node.')));
      return src.saveNode(node, isNew);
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
