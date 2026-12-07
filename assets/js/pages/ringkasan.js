/* MISTRAIL — Halaman Ringkasan (/) */
(async function () {
  'use strict';
  await MT.app.boot();
  const u = MT.u, S = MT.store, $ = u.$, t = MT.t;

  let hazard = u.ls.get('mt.mapHazard', 'landslide');
  let sort = u.ls.get('mt.nodeSort', { key: 'id', dir: 1 });
  const seenAlerts = new Set(S.alerts().slice(0, 6).map(a => a.id));

  const toggle = $('#toggleVirtual');
  toggle.checked = S.showVirtual();
  toggle.addEventListener('change', () => S.showVirtual(toggle.checked));

  const nodes = () => S.nodes({ includeVirtual: S.showVirtual() });

  // ---------- Kartu indeks ----------
  function renderCards() {
    const list = nodes().filter(n => n.latest);
    $('#hazardCards').innerHTML = u.HAZARDS.map(h => {
      let top = null;
      const counts = { awas: 0, siaga: 0, waspada: 0 };
      for (const n of list) {
        const v = n.latest.indices[h.key], lv = n.latest.levels[h.key];
        if (!lv) continue;   // alat belum mengirim status (mis. longsor tanpa field status)
        if (lv in counts) counts[lv]++;
        const rank = u.levelRank(lv);
        if (!top || rank > top.rank || (rank === top.rank && (v ?? -1) > (top.v ?? -1))) top = { v, lv, n, rank };
      }
      if (!top) {
        return `<article class="card hz-card"><div class="hz-top"><div class="hz-name"><span class="ico-box">${u.icon(h.icon)}</span>${h.label}</div>${u.badge(null)}</div>
          <div class="hz-val"><span class="big">${u.DASH}</span><span class="of">/ 100</span></div><div class="hz-foot">${t('Belum ada data node.')}</div></article>`;
      }
      const L = u.LEVELS[top.lv];
      const parts = ['awas', 'siaga', 'waspada'].filter(k => counts[k]).map(k => `<b>${counts[k]}</b> ${u.LEVELS[k].label}`);
      const summary = parts.length ? parts.join(' · ') : t('semua node Normal');
      return `
        <article class="card hz-card" style="--hz:${L.strong};--hz-bg:${L.bg};--hz-fg:${L.fg}">
          <div class="hz-top">
            <div class="hz-name"><span class="ico-box">${u.icon(h.icon)}</span>${h.label}</div>
            ${u.badge(top.lv)}
          </div>
          ${top.v == null
            ? `<div class="hz-val"><span class="big hz-level">${L.label}</span></div><div class="hz-reason">${u.esc(u.lsReasons(top.n.latest))}</div>`
            : `<div class="hz-val"><span class="big">${Math.round(top.v)}</span><span class="of">/ 100</span></div>
          <div class="bar" role="img" aria-label="${t('Indeks {hazard} {v} dari 100, {level}', { hazard: h.label, v: Math.round(top.v), level: L.label })}"><span style="width:${Math.max(2, top.v)}%;--c:${L.strong}"></span><i class="bar-ticks"></i></div>`}
          <div class="hz-foot">${t('Tertinggi di')} <a href="node.html?id=${encodeURIComponent(top.n.id)}"><b>${u.esc(top.n.id)}</b></a> · ${summary}</div>
        </article>`;
    }).join('');
  }

  // ---------- Indeks gabungan (bahaya terburuk dari node terburuk) ----------
  function renderOverall() {
    let top = null;
    for (const n of nodes().filter(x => x.latest)) {
      const o = u.overall(n.latest);
      if (o && (!top || u.levelRank(o.level) > u.levelRank(top.o.level) || (o.level === top.o.level && o.v > top.o.v))) top = { o, n };
    }
    const where = top ? `${t('Tertinggi di')} <a href="node.html?id=${encodeURIComponent(top.n.id)}"><b>${u.esc(top.n.id)}</b></a>` : '';
    $('#overallCard').innerHTML = u.overallCard(top && top.n.latest, where);
    // Rekomendasi tindakan untuk alat dengan kondisi terburuk
    $('#recoCard').innerHTML = top ? u.recoCard(u.recoView(top.n.latest.levels, S.recommendation(top.n.id), { id: top.n.id, reason: top.n.latest.deviceReason }), 'all', where) : '';
  }

  // ---------- Kesiapsiagaan harian (pola beberapa hari terakhir) ----------
  function renderReady() {
    const el = $('#readyCard');
    const rank = (n) => n.readiness && n.readiness.level ? MT.idx.READY_ORDER.indexOf(n.readiness.level) : -1;
    const list = nodes().filter(n => n.readiness);
    if (!list.length) { el.hidden = true; return; }
    const top = list.slice().sort((a, b) => rank(b) - rank(a) || (b.readiness.api || 0) - (a.readiness.api || 0))[0];
    el.hidden = false;
    $('#readyBadge').innerHTML = u.readyBadge(top.readiness.level, 'badge-lg');
    $('#readySub').innerHTML = t('Pola {n} hari terakhir', { n: top.readiness.days.length }) +
      (list.length > 1 ? ' · ' + t('Tertinggi di') + ` <a href="node.html?id=${encodeURIComponent(top.id)}"><b>${u.esc(top.id)}</b></a>` : '');
    $('#readyBody').innerHTML = u.readyBody(top.readiness);
  }

  // ---------- Angin: kecepatan & arah (node dengan hembusan terkuat) ----------
  // Label arah dari alat (singkatan Indonesia / Inggris / nama lengkap) → derajat & nama.
  const DIRS = [
    [0, ['U', 'N', 'UTARA', 'NORTH'], () => t('Utara')], [45, ['TL', 'NE', 'TIMUR LAUT', 'NORTHEAST'], () => t('Timur laut')],
    [90, ['T', 'E', 'TIMUR', 'EAST'], () => t('Timur')], [135, ['TG', 'SE', 'TENGGARA', 'SOUTHEAST'], () => t('Tenggara')],
    [180, ['S', 'SELATAN', 'SOUTH'], () => t('Selatan')], [225, ['BD', 'SW', 'BARAT DAYA', 'SOUTHWEST'], () => t('Barat daya')],
    [270, ['B', 'W', 'BARAT', 'WEST'], () => t('Barat')], [315, ['BL', 'NW', 'BARAT LAUT', 'NORTHWEST'], () => t('Barat laut')]
  ];
  function windDir(w) {
    const lbl = w.dirLabel ? w.dirLabel.toUpperCase().replace(/[_-]/g, ' ').trim() : null;
    let d = lbl ? DIRS.find(x => x[1].includes(lbl)) : null;
    if (!d && w.dirDeg != null) d = DIRS[Math.round((((w.dirDeg % 360) + 360) % 360) / 45) % 8];
    if (!d) return w.dirLabel ? { name: w.dirLabel, deg: w.dirDeg } : null;
    return { name: d[2](), deg: w.dirDeg != null ? w.dirDeg : d[0] };
  }
  function compass(deg) {
    const tick = (a, txt) => { const r = (a - 90) * Math.PI / 180; return `<text x="${50 + 38 * Math.cos(r)}" y="${50 + 38 * Math.sin(r) + 3.5}" text-anchor="middle">${txt}</text>`; };
    return `<svg class="wind-compass" viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="46" class="wc-ring"/><circle cx="50" cy="50" r="30" class="wc-inner"/>
        ${tick(0, u.esc(t('U')))}${tick(90, u.esc(t('T')))}${tick(180, u.esc(t('S')))}${tick(270, u.esc(t('B')))}
        ${deg == null ? '<circle cx="50" cy="50" r="3" class="wc-dot"/>' : `<g transform="rotate(${deg} 50 50)"><path d="M50 20 L57 52 L50 47 L43 52 Z" class="wc-needle"/><circle cx="50" cy="50" r="3" class="wc-dot"/></g>`}
      </svg>`;
  }
  function renderWind() {
    const el = $('#windCard');
    const list = nodes().filter(n => n.latest && n.latest.wind);
    if (!list.length) { el.hidden = true; return; }
    const g = (n) => { const w = n.latest.wind; return w.gustMs != null ? w.gustMs : w.avgMs != null ? w.avgMs : -1; };
    const top = list.slice().sort((a, b) => g(b) - g(a))[0];
    const l = top.latest, w = l.wind, dir = windDir(w);
    const kmh = (v) => (v == null ? '' : `<small>${u.num(v * 3.6, 0, t('km/jam'))}</small>`);
    const gust = w.gustMs != null ? w.gustMs : w.avgMs;
    const cat = gust == null ? u.DASH : gust >= 17 ? t('Sangat kencang (setara puting beliung)') : gust >= 12.5 ? t('Angin kencang (BMKG)') : gust >= 8 ? t('Cukup kencang') : t('Tenang hingga sedang');
    el.hidden = false;
    $('#windBadge').innerHTML = u.badge(l.levels && l.levels.weather);
    $('#windSub').innerHTML = t('Bacaan {time} WIB', { time: u.time(l.ts) }) +
      (list.length > 1 ? ' · ' + t('Hembusan terkuat di') + ` <a href="node.html?id=${encodeURIComponent(top.id)}"><b>${u.esc(top.id)}</b></a>` : '');
    $('#windBody').innerHTML = `<div class="wind-grid">
        <div class="wind-stat"><span class="k">${u.icon('wind')}${t('Kecepatan angin')}</span><span class="v">${u.num(w.avgMs, 1)}<small>m/s</small></span>${kmh(w.avgMs)}</div>
        <div class="wind-stat"><span class="k">${u.icon('wind')}${t('Hembusan terkuat')}</span><span class="v">${u.num(w.gustMs, 1)}<small>m/s</small></span>${kmh(w.gustMs)}</div>
        <div class="wind-stat wind-dir">${compass(dir ? dir.deg : null)}<div><span class="k">${t('Arah angin')}</span><span class="v">${dir ? u.esc(dir.name) : u.DASH}</span>${dir && w.dirDeg != null ? `<small>${u.num(w.dirDeg, 0)}°</small>` : ''}</div></div>
      </div>
      <p class="xs muted" style="margin:12px 0 0">${u.esc(cat)} · ${t('Batas BMKG angin kencang 12,5 m/s (25 knot).')}</p>`;
  }

  // ---------- Peta ----------
  const seg = $('#hazardSeg');
  const drawSeg = () => { seg.innerHTML = u.HAZARDS.map(h => `<button type="button" data-hz="${h.key}" aria-pressed="${h.key === hazard}">${u.icon(h.icon)}<span>${u.esc(h.label)}</span></button>`).join(''); };
  drawSeg();
  seg.addEventListener('click', e => {
    const b = e.target.closest('button[data-hz]'); if (!b) return;
    hazard = b.dataset.hz; u.ls.set('mt.mapHazard', hazard);
    u.$$('button', seg).forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    renderMap();
  });
  let editing = false;
  const hmap = MT.map.hazardMap($('#map'), {
    onNodeClick: id => { if (!editing) location.href = 'node.html?id=' + encodeURIComponent(id); },
    onMove: () => editBar.render()
  });

  // ---------- Koreksi posisi alat (khusus admin; pemasangan normal lewat GPS di halaman Perangkat): seret titik node di peta lalu simpan ----------
  const editBar = (function () {
    const wrap = $('#map').closest('.map-wrap');
    const bar = document.createElement('div');
    bar.className = 'map-edit';
    wrap.appendChild(bar);
    let saving = false;

    function render() {
      if (!MT.auth.isAdmin()) { bar.hidden = true; return; }
      bar.hidden = false;
      if (!editing) {
        bar.innerHTML = `<button class="map-btn" type="button" data-act="edit">${u.icon('pin')}<span>${t('Atur posisi alat')}</span></button>`;
      } else {
        const n = hmap.pending().size;
        bar.innerHTML = `<div class="map-edit-panel" role="group" aria-label="${u.esc(t('Atur posisi alat'))}">
            <span class="map-edit-hint">${n ? t('{n} alat dipindah — simpan untuk menerapkan.', { n }) : t('Seret titik alat ke posisi barunya di peta.')}</span>
            <button class="btn btn-sm" type="button" data-act="cancel"${saving ? ' disabled' : ''}>${t('Batal')}</button>
            <button class="btn btn-sm btn-primary" type="button" data-act="save"${!n || saving ? ' disabled' : ''}>${u.icon('check')}${saving ? t('Menyimpan…') : t('Simpan posisi')}</button>
          </div>`;
      }
    }
    async function save() {
      const list = Array.from(hmap.pending().entries());
      if (!list.length) return;
      saving = true; render();
      try {
        for (const [id, p] of list) await S.saveNodeLocation(id, p);
        hmap.clearPending();
        editing = false; hmap.setEditing(false);
        u.toast(t('Posisi {n} alat disimpan.', { n: list.length }));
      } catch (e) {
        u.toast(e.message, 'error');
      } finally { saving = false; render(); renderMap(); }
    }
    bar.addEventListener('click', e => {
      const b = e.target.closest('[data-act]');
      if (!b) return;
      if (b.dataset.act === 'edit') { editing = true; hmap.setEditing(true); }
      else if (b.dataset.act === 'cancel') { editing = false; hmap.setEditing(false); }
      else if (b.dataset.act === 'save') { save(); return; }
      render(); renderMap();
    });
    // Jangan sampai perubahan posisi hilang tanpa sengaja saat meninggalkan halaman.
    window.addEventListener('beforeunload', e => { if (editing && hmap.pending().size) { e.preventDefault(); e.returnValue = ''; } });
    return { render };
  })();
  editBar.render();

  // ---------- Lokasi pengguna: peta baru dibuka setelah izin lokasi diberikan ----------
  const geo = (function () {
    const wrap = $('#map').closest('.map-wrap');
    const gate = document.createElement('div');
    gate.className = 'map-gate';
    gate.setAttribute('role', 'dialog');
    gate.setAttribute('aria-modal', 'false');
    gate.setAttribute('aria-labelledby', 'geoTitle');
    wrap.appendChild(gate);
    let state = 'ask';          // ask | waiting | denied | error | unsupported | insecure | ok
    let watchId = null;

    function render() {
      if (state === 'ok') { gate.hidden = true; wrap.classList.remove('gated'); return; }
      gate.hidden = false; wrap.classList.add('gated');
      const C = {
        ask: [t('Aktifkan lokasi Anda'), t('Peta bahaya memakai lokasi Anda agar menampilkan wilayah nyata di sekitar Anda beserta posisi Anda terhadap node. Lokasi hanya dipakai di perangkat ini.'), t('Aktifkan lokasi')],
        waiting: [t('Menunggu izin lokasi…'), t('Pilih "Izinkan" pada jendela permintaan lokasi dari peramban.'), null],
        denied: [t('Izin lokasi ditolak'), t('Buka pengaturan situs di peramban (ikon gembok di bilah alamat), izinkan akses Lokasi, lalu coba lagi.'), t('Coba lagi')],
        error: [t('Lokasi tidak dapat ditentukan'), t('Pastikan GPS/layanan lokasi perangkat aktif, lalu coba lagi.'), t('Coba lagi')],
        unsupported: [t('Peramban tidak mendukung lokasi'), t('Gunakan peramban lain yang mendukung layanan lokasi untuk membuka peta.'), null],
        insecure: [t('Lokasi membutuhkan koneksi aman'), t('Buka aplikasi melalui https:// (atau localhost) agar peramban dapat meminta izin lokasi.'), null]
      }[state];
      gate.innerHTML = `<div class="map-gate-card">
          <span class="map-gate-ico${state === 'denied' || state === 'error' ? ' warn' : ''}">${u.icon(state === 'denied' || state === 'error' ? 'alert' : 'pin')}</span>
          <h3 id="geoTitle">${C[0]}</h3>
          <p>${C[1]}</p>
          ${C[2] ? `<button class="btn btn-primary" type="button" data-geo>${u.icon('target')}${C[2]}</button>` : state === 'waiting' ? '<span class="map-gate-spin" aria-hidden="true"></span>' : ''}
        </div>`;
      const b = gate.querySelector('[data-geo]');
      if (b) b.addEventListener('click', request);
    }

    function apply(pos) {
      const p = { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy };
      if (S.setUserLocation(p)) hmap.relocate();   // mode demo: area node dipindah → S memancarkan 'data' → peta digambar ulang
      hmap.setUser(p);
      if (state !== 'ok') {
        state = 'ok'; render();
        hmap.invalidate();
        renderMap();
      }
    }
    function fail(err) {
      if (watchId != null) { navigator.geolocation.clearWatch(watchId); watchId = null; }
      state = err && err.code === 1 ? 'denied' : 'error';
      render();
    }
    function request() {
      state = 'waiting'; render();
      navigator.geolocation.getCurrentPosition(pos => {
        apply(pos);
        if (watchId == null) watchId = navigator.geolocation.watchPosition(apply, e => { if (e.code === 1) fail(e); }, { enableHighAccuracy: true, maximumAge: 30000 });
      }, fail, { enableHighAccuracy: true, timeout: 20000, maximumAge: 60000 });
    }

    async function start() {
      if (!('geolocation' in navigator)) { state = 'unsupported'; return render(); }
      if (!window.isSecureContext) { state = 'insecure'; return render(); }
      render();
      // Izin sudah pernah diberikan → langsung ambil lokasi tanpa menunggu klik.
      try {
        const st = await navigator.permissions.query({ name: 'geolocation' });
        if (st.state === 'granted') request();
        else if (st.state === 'denied') { state = 'denied'; render(); }
        st.onchange = () => {
          if (st.state === 'granted' && state !== 'ok') request();
          if (st.state === 'denied') fail({ code: 1 });
        };
      } catch (e) { /* Permissions API tidak tersedia: tunggu klik tombol */ }
    }
    return { start, render };
  })();
  geo.start();

  function drawLegend() {
    const R = u.levelRanges();
    $('#mapLegend').innerHTML =
      u.LEVEL_ORDER.map(k => `<span class="sw"><i style="background:${u.LEVELS[k].strong}"></i>${u.LEVELS[k].label} <span class="faint">${R[k]}</span></span>`).join('') +
      `<span class="sw" title="${t('Gradasi lapisan IDW')}">${t('Gradasi')} <span class="ramp">${u.IDW_STEPS.map(s => `<i style="background:${s[1]}"></i>`).join('')}</span></span>` +
      `<span class="sw river"><i></i>${t('Sungai')}</span>` +
      `<span class="sw"><i style="background:#fff;border:2px dashed #64748B;border-radius:50%"></i>${t('Node virtual')}</span>`;
  }
  drawLegend();

  function renderMap() {
    const list = nodes();
    const res = hmap.update(list, hazard);
    const msg = $('#mapMsg');
    const noLoc = list.filter(n => !n.location || n.location.lat == null);
    const admin = MT.auth.isAdmin(), pend = S.unregistered();
    if (!list.length && !editing) {
      msg.hidden = false;
      msg.innerHTML = admin && pend.length
        ? `<div class="notice notice-info">${u.icon('radio')}<span>${t('{n} alat terdeteksi tetapi belum ditambahkan.', { n: pend.length })} <a href="perangkat.html">${t('Tambahkan di Perangkat')}</a></span></div>`
        : `<div class="notice notice-info">${u.icon('info')}<span>${t('Belum ada alat yang ditambahkan admin.')}</span></div>`;
    } else if (noLoc.length && !editing) {
      msg.hidden = false;
      msg.innerHTML = admin
        ? `<div class="notice notice-info">${u.icon('pin')}<span>${t('{ids} belum punya lokasi di peta. Buka <b>Perangkat</b>, pilih alatnya, lalu tekan <b>Pasang di lokasi saya</b> sambil berdiri di samping alat.', { ids: noLoc.map(n => u.esc(n.id)).join(', ') })} <a href="perangkat.html?id=${encodeURIComponent(noLoc[0].id)}">${t('Pasang sekarang')}</a></span></div>`
        : `<div class="notice notice-info">${u.icon('pin')}<span>${t('Lokasi {ids} belum diatur admin.', { ids: noLoc.map(n => u.esc(n.id)).join(', ') })}</span></div>`;
    } else if (res && !res.interpolated && !editing) {
      msg.hidden = false;
      msg.innerHTML = `<div class="notice notice-info">${u.icon('info')}<span>${t('Peta interpolasi membutuhkan minimal 3 node aktif. Saat ini {n} node mengirim data — hanya titik node yang ditampilkan.', { n: res.count })}</span></div>`;
    } else msg.hidden = true;
    $('#mapSub').textContent = editing ? t('Mode atur posisi alat · lapisan IDW disembunyikan')
      : res && res.interpolated
      ? t('Interpolasi IDW dari {n} node · {hazard}', { n: res.count, hazard: u.HAZARD[hazard].label })
      : t('{hazard} · titik node', { hazard: u.HAZARD[hazard].label });
  }

  // ---------- Gateway & sirene ----------
  function renderGateway() {
    const gw = S.gateway();
    const now = Date.now();
    const all = S.nodes();
    const active = all.filter(n => u.nodeStatus(n, now).key === 'ok').length;
    if (!gw) { $('#gwBody').innerHTML = `<div class="empty">${u.icon('router')}<b>${t('Gateway belum terdaftar')}</b></div>`; return; }
    const gs = u.gatewayStatus(gw, now);
    $('#gwName').textContent = gw.name;
    const s = gw.siren || {};
    const trig = s.triggeredBy;
    const node = trig ? S.node(trig.nodeId) : null;
    const sirenHtml = s.on ? `
      <div class="siren-box" role="alert">
        <h3>${u.icon('siren')} ${t('SIRENE MENYALA')}</h3>
        <dl>
          <dt>${t('Sejak')}</dt><dd>${u.time(s.since)} WIB <span style="font-weight:400;opacity:.8">(${u.duration(u.minutesAgo(s.since, now))})</span></dd>
          ${trig ? `<dt>${t('Dipicu')}</dt><dd>${u.esc(trig.nodeId)}${node ? ' · ' + u.esc(node.name) : ''}</dd>
          <dt>${t('Bahaya')}</dt><dd>${u.esc(u.HAZARD[trig.hazard] ? u.HAZARD[trig.hazard].label : trig.hazard)} · ${t('indeks {v}', { v: u.num(trig.value) })}</dd>` : ''}
        </dl>
        <p>${t('Menyala otomatis tanpa internet saat indeks ≥ {n} atau api terdeteksi.', { n: u.thresholds().sirenIndex })}</p>
      </div>` : `
      <div class="siren-off">${u.icon('siren')}<div><b>${t('Sirene mati')}</b><div class="xs muted">${t('Menyala otomatis tanpa internet saat indeks ≥ {n} atau api terdeteksi.', { n: u.thresholds().sirenIndex })}</div></div></div>`;
    $('#gwBody').innerHTML = sirenHtml + `
      <dl class="kv" style="margin-top:12px">
        <div><dt>${t('Status gateway')}</dt><dd><span class="status ${gs.online ? 'status-ok' : 'status-off'}"><span class="dot ${gs.online ? 'dot-green' : 'dot-red'}"></span>${gs.online ? t('Online') : t('Offline')}</span></dd></div>
        <div><dt>${t('Koneksi internet')}</dt><dd>${gs.net}</dd></div>
        <div><dt>${t('Node aktif')}</dt><dd>${t('{a} dari {b}', { a: active, b: all.length })}</dd></div>
        <div><dt>${t('Unggah Firestore terakhir')}</dt><dd>${u.time(gw.lastUploadAt)} WIB <small>· ${u.ago(gw.lastUploadAt, now)}</small></dd></div>
      </dl>`;
  }

  // ---------- Peringatan terbaru ----------
  function renderAlerts() {
    const show = S.showVirtual();
    const list = S.alerts().filter(a => { const n = S.node(a.nodeId); return show || !n || !n.isVirtual; }).slice(0, 6);
    const el = $('#alertList');
    if (!list.length) { el.innerHTML = `<li class="empty">${u.icon('bell')}<b>${t('Belum ada peringatan')}</b></li>`; return; }
    el.innerHTML = list.map(a => {
      const n = S.node(a.nodeId), h = u.HAZARD[a.hazard];
      const isNew = !seenAlerts.has(a.id);
      seenAlerts.add(a.id);
      return `<li class="arow${isNew ? ' new' : ''}">
        <div class="t">${u.time(a.ts)}<small>${u.dateShort(a.ts)}</small></div>
        <span class="ico-box hz-ico" title="${h.label}">${u.icon(h.icon)}</span>
        <div class="what">
          <div><b>${h.label}</b> · <a href="node.html?id=${encodeURIComponent(a.nodeId)}">${u.esc(a.nodeId)}</a> ${n ? u.esc(n.name) : ''} ${u.virtualTag(n)}</div>
          <div class="meta">${n ? u.NODE_TYPE[n.type] : ''}${a.note || a.noteMsg ? ' · ' + u.esc(u.alertNote(a)) : ''}</div>
        </div>
        <div class="right">${u.badge(a.toLevel, a.value)}${a.sirenTriggered ? `<span class="siren-flag">${u.icon('siren')}${t('Sirene')}</span>` : ''}</div>
      </li>`;
    }).join('');
  }

  // ---------- Analisis ----------
  function renderAnalysis() {
    const a = S.analysis();
    if (!a) { $('#analysis').innerHTML = `<p class="muted small">${t('Belum ada hasil analisis.')}</p>`; $('#anSource').textContent = '—'; return; }
    $('#anSource').textContent = t('Sumber: {src}', { src: t(a.source) });
    const items = [
      [t('Selisih Siaga → Awas pada node longsor'), u.num(a.siagaToAwasHours, 1), t('jam')],
      [t('Lead time banjir, gauge hulu → desa'), u.num(a.floodLeadTimeMin), t('menit')],
      [t('Perambatan squall line melintasi jaringan'), u.num(a.squallPropagationMin), t('menit')],
      [t('Asap terdeteksi setelah api menyala'), u.num(a.smokeDetectionMin), t('menit')]
    ];
    $('#analysis').innerHTML = items.map(([k, v, unit]) => `<div class="stat"><span class="v">${v}<small>${unit}</small></span><span class="k">${k}</span></div>`).join('');
  }

  // ---------- Tabel status node ----------
  const COLS = [
    { key: 'id', get label() { return t('Node'); }, get: n => n.id },
    { key: 'loc', get label() { return t('Lokasi'); }, get: n => n.name },
    { key: 'overall', get label() { return t('Gabungan'); }, get: n => { const o = n.latest && u.overall(n.latest); return o ? u.levelRank(o.level) * 1000 + o.v : -1; } },
    ...u.HAZARDS.map(h => ({ key: h.key, get label() { return h.short; }, get: n => n.latest ? n.latest.indices[h.key] : -1 })),
    { key: 'bat', get label() { return t('Baterai'); }, get: n => n.latest && n.latest.device.batteryV != null ? n.latest.device.batteryV : -1, r: true },
    { key: 'rssi', get label() { return t('Sinyal'); }, get: n => n.latest ? n.latest.device.rssiDbm : -999, r: true },
    { key: 'last', get label() { return t('Data terakhir'); }, get: n => n.lastSeenAt || 0 }
  ];
  const table = $('#nodeTable');
  function renderHead() {
    table.tHead.innerHTML = '<tr>' + COLS.map((c, i) => {
      const s = sort.key === c.key ? (sort.dir > 0 ? 'ascending' : 'descending') : null;
      return `<th scope="col" class="${i === 0 ? 'sticky-col' : ''}${c.r ? ' r' : ''}"${s ? ` aria-sort="${s}"` : ''}><button type="button" class="th-sort" data-sort="${c.key}"${s ? ' aria-sort' : ''}>${c.label}${u.icon('sort')}</button></th>`;
    }).join('') + '</tr>';
  }
  table.tHead.addEventListener('click', e => {
    const b = e.target.closest('[data-sort]'); if (!b) return;
    const k = b.dataset.sort;
    sort = sort.key === k ? { key: k, dir: -sort.dir } : { key: k, dir: ['id', 'loc'].includes(k) ? 1 : -1 };
    u.ls.set('mt.nodeSort', sort);
    renderHead(); renderTable();
  });
  function renderTable() {
    const now = Date.now();
    const col = COLS.find(c => c.key === sort.key) || COLS[0];
    const list = nodes().slice().sort((a, b) => {
      const x = col.get(a), y = col.get(b);
      return (typeof x === 'string' ? x.localeCompare(y) : x - y) * sort.dir;
    });
    $('#tbSub').textContent = t('{n} node · klik judul kolom untuk mengurutkan', { n: list.length });
    table.tBodies[0].innerHTML = list.map(n => {
      const l = n.latest, st = u.nodeStatus(n, now);
      return `<tr>
        <td class="sticky-col"><a class="node-link" href="node.html?id=${encodeURIComponent(n.id)}">${u.esc(n.id)}</a> ${u.virtualTag(n)}</td>
        <td><span class="nowrap">${u.esc(n.name)}</span><span class="cell-sub">${u.NODE_TYPE[n.type] || n.type}</span></td>
        <td>${(() => { const o = l && u.overall(l); return o ? u.badge(o.level, o.v) : u.badge(null); })()}</td>
        ${u.HAZARDS.map(h => `<td>${l ? u.badge(l.levels[h.key], l.indices[h.key]) : u.badge(null)}</td>`).join('')}
        <td class="r tnum nowrap">${u.num(l && l.device.batteryV, 2, 'V')}</td>
        <td class="r tnum nowrap">${u.num(l && l.device.rssiDbm, 0, 'dBm')}</td>
        <td class="nowrap">${u.time(n.lastSeenAt)} WIB<span class="cell-sub ${st.key === 'late' ? 'late' : ''}">${st.label}</span></td>
      </tr>`;
    }).join('') || `<tr><td colspan="${COLS.length}"><div class="empty">${u.icon('radio')}<b>${t('Tidak ada node')}</b></div></td></tr>`;
  }

  function renderAll() { renderOverall(); renderCards(); renderWind(); renderReady(); renderMap(); renderGateway(); renderAlerts(); renderAnalysis(); renderTable(); }
  renderHead();
  renderAll();
  S.subscribe(reason => {
    if (reason === 'clock') { renderGateway(); renderTable(); return; }
    if (reason === 'lang') { drawSeg(); drawLegend(); renderHead(); geo.render(); editBar.render(); }
    renderAll();
  });
})();
