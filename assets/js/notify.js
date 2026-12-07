/*
 * MISTRAIL — Notifikasi di HP (tanpa server).
 *
 * Web memantau status bahaya; saat level NAIK (Waspada/Siaga/Awas) atau kembali Normal, HP menampilkan notifikasi
 * sistem lewat service worker (sw.js). Karena tidak ada server, notifikasi hanya muncul selama web MISTRAIL masih
 * terbuka (termasuk sebagai tab di latar belakang). Bila browser/HP menutup tab, notifikasi tidak masuk.
 *
 * Sumber status: data alat (pengguna login) atau dokumen recommendations (warga tanpa login, Panduan warga).
 * Isi notifikasi: langkah pertama rekomendasi (AI atau bawaan) untuk warga.
 */
(function (MT) {
  'use strict';
  const u = MT.u, t = MT.t;
  const ON = 'mt.push.on', SEEN = 'mt.push.seen', DSEEN = 'mt.push.drill';
  const HZ = ['landslide', 'flood', 'weather', 'fire'];
  const supported = typeof window !== 'undefined' && 'Notification' in window && 'serviceWorker' in navigator && window.isSecureContext;
  let reg = null;

  /** Service worker yang SUDAH aktif (showNotification gagal bila dipanggil saat worker masih dipasang). */
  async function worker() {
    if (!reg) {
      await navigator.serviceWorker.register('sw.js');
      reg = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise((_, rej) => setTimeout(() => rej(new Error(t('Service worker notifikasi belum siap. Muat ulang halaman lalu coba lagi.'))), 15000))
      ]);
    }
    return reg;
  }
  const ICON = 'assets/img/icon-192.png', BADGE = 'assets/img/badge-96.png';
  /** Gagal menampilkan notifikasi → beri tahu di halaman (jangan diam saja). */
  const fail = (e) => { console.warn('[MISTRAIL] notifikasi:', e && e.message); u.toast(t('Notifikasi gagal tampil: {msg}', { msg: (e && e.message) || '?' }), 'error'); };
  const permission = () => (supported ? Notification.permission : 'unsupported');
  const enabled = () => supported && permission() === 'granted' && !!u.ls.get(ON, false);

  /** Status saat ini: { 'ID:bahaya': level } + konteks per alat. */
  function snapshot() {
    const S = MT.store, out = {}, ctx = {};
    const nodes = S.nodes ? S.nodes().filter(n => n.latest && n.latest.levels) : [];
    if (nodes.length) {
      for (const n of nodes) {
        ctx[n.id] = { levels: n.latest.levels, reason: n.latest.deviceReason, name: n.name, logged: true };
        for (const h of HZ) out[n.id + ':' + h] = n.latest.levels[h] || 'normal';
      }
    } else {
      for (const d of (S.recommendations ? S.recommendations() : [])) {
        if (!d || !d.levels) continue;
        ctx[d.id] = { levels: d.levels, reason: d.reason, logged: false };
        for (const h of HZ) out[d.id + ':' + h] = d.levels[h] || 'normal';
      }
    }
    return { out, ctx };
  }

  async function show(id, hz, lv, from, c) {
    const r = await worker();
    const H = u.HAZARD[hz], L = u.LEVELS[lv];
    const recovered = lv === 'normal';
    let body;
    if (!recovered) {
      const v = u.recoView(c.levels, MT.store.recommendation ? MT.store.recommendation(id) : null, { id, reason: c.reason });
      body = v && v.warga && v.warga.length ? v.warga.slice(0, 2).join(' ') : t('Buka MISTRAIL untuk langkah yang harus dilakukan.');
    } else body = t('{hazard} kembali Normal. Tetap waspada dan ikuti arahan petugas.', { hazard: H.label });
    const title = recovered ? t('Kembali normal: {hazard} · {id}', { hazard: H.label, id })
      : t('{level} {hazard} · {id}', { level: L.label.toUpperCase(), hazard: H.label, id });
    const url = c.logged ? 'node.html?id=' + encodeURIComponent(id) : 'panduan.html';
    await r.showNotification(title, {
      body, tag: 'mt-' + id + '-' + hz, renotify: true, lang: MT.i18n ? MT.i18n.lang() : 'id',
      icon: ICON, badge: BADGE,
      requireInteraction: lv === 'awas', vibrate: lv === 'awas' ? [600, 200, 600, 200, 600] : [250, 100, 250],
      data: { url }
    });
  }

  /** Notifikasi simulasi peringatan (sekali per simulasi). */
  async function showDrill(d) {
    const r = await worker();
    const H = u.HAZARD[d.hazard] || u.HAZARDS[0], L = u.LEVELS[d.level] || u.LEVELS.waspada;
    await r.showNotification(t('[SIMULASI] {level} {hazard}{id}', { level: L.label.toUpperCase(), hazard: H.label, id: d.nodeId ? ' · ' + d.nodeId : '' }), {
      body: (d.warga && d.warga.length ? d.warga.slice(0, 2).join(' ') + ' ' : '') + t('(Latihan, bukan kejadian nyata.)'),
      tag: 'mt-drill', renotify: true, icon: ICON, badge: BADGE,
      requireInteraction: d.level === 'awas', vibrate: d.level === 'awas' ? [600, 200, 600, 200, 600] : [250, 100, 250],
      data: { url: MT.auth && MT.auth.user() ? 'dashboard.html' : 'panduan.html' }
    });
  }

  /** Bandingkan dengan status terakhir yang sudah dilihat; kirim notifikasi untuk kenaikan & pemulihan. */
  function check() {
    if (!enabled()) return;
    const d = MT.store.drill ? MT.store.drill() : null;
    if (d && u.ls.get(DSEEN, 0) !== d.startedAt) {
      u.ls.set(DSEEN, d.startedAt);
      showDrill(d).catch(fail);
    }
    const { out, ctx } = snapshot();
    if (!Object.keys(out).length) return;
    const seen = u.ls.get(SEEN, null);
    u.ls.set(SEEN, Object.assign({}, seen || {}, out));
    if (!seen) return;   // pertama kali: jadikan patokan, tanpa notifikasi
    for (const k of Object.keys(out)) {
      const [id, hz] = k.split(':');
      const now = out[k], before = seen[k] || 'normal';
      const up = u.levelRank(now) > u.levelRank(before) && u.levelRank(now) >= 1;
      const back = now === 'normal' && u.levelRank(before) >= 2;   // pulih dari Siaga/Awas
      if (up || back) show(id, hz, now, before, ctx[id]).catch(fail);
    }
  }

  async function enable() {
    if (!supported) throw new Error(t('Browser ini tidak mendukung notifikasi. Gunakan Chrome di Android.'));
    const p = await Notification.requestPermission();
    if (p !== 'granted') throw new Error(t('Izin notifikasi ditolak. Aktifkan lewat pengaturan situs di browser.'));
    u.ls.set(ON, true);
    u.ls.del(SEEN);
    await test(t('Notifikasi MISTRAIL aktif'), t('Anda akan diberi tahu saat status bahaya naik, selama web MISTRAIL tetap terbuka.'));
    check();
  }
  /** Notifikasi uji (tombol "Kirim uji"). */
  async function test(title, body) {
    const r = await worker();
    await r.showNotification(title || t('Uji notifikasi MISTRAIL'), {
      body: body || t('Bila pesan ini muncul, notifikasi di HP ini berfungsi.'),
      tag: 'mt-test', renotify: true, icon: ICON, badge: BADGE, vibrate: [250, 100, 250],
      data: { url: location.pathname.split('/').pop() || 'dashboard.html' }
    });
  }
  function disable() { u.ls.set(ON, false); }

  /** Baris pengaturan (dipakai di panel lonceng & Panduan warga). */
  function toggleHtml() {
    const p = permission();
    const state = !supported ? t('Tidak didukung browser ini') : p === 'denied' ? t('Diblokir di pengaturan browser') : enabled() ? t('Aktif') : t('Nonaktif');
    const btn = supported && p !== 'denied'
      ? (enabled() ? `<button class="btn btn-sm" type="button" data-push-test>${t('Kirim uji')}</button>` : '')
        + `<button class="btn btn-sm${enabled() ? '' : ' btn-primary'}" type="button" data-push-toggle>${enabled() ? t('Matikan') : t('Aktifkan')}</button>` : '';
    return `<div class="push-row"><span class="push-ico">${u.icon('bell')}</span>
      <div><b>${t('Notifikasi di HP')}</b><small>${u.esc(state)} · ${t('hanya saat web MISTRAIL terbuka')}</small></div>${btn}</div>`;
  }
  /** Pasang aksi tombol di dalam `root`; `rerender` dipanggil setelah status berubah. */
  function bind(root, rerender) {
    const tb = root && root.querySelector('[data-push-test]');
    if (tb) tb.addEventListener('click', async e => { e.stopPropagation(); try { await test(); } catch (ex) { fail(ex); } });
    const b = root && root.querySelector('[data-push-toggle]');
    if (!b) return;
    b.addEventListener('click', async e => {
      e.stopPropagation();
      try {
        if (enabled()) { disable(); u.toast(t('Notifikasi di HP dimatikan.')); } else { await enable(); u.toast(t('Notifikasi di HP aktif.')); }
      } catch (ex) { u.toast(ex.message, 'error'); }
      if (rerender) rerender();
    });
  }

  MT.notify = { supported, enabled, enable, disable, check, test, toggleHtml, bind };

  // Pantau perubahan data; daftarkan service worker sejak awal bila notifikasi aktif.
  if (enabled()) worker().catch(() => {});
  if (MT.store && MT.store.subscribe) MT.store.subscribe(r => { if (r === 'data') check(); });
})(window.MT);
