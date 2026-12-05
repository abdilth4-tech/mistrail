/* MISTRAIL — Halaman Perangkat (/perangkat dan /perangkat?id=N01) */
(async function () {
  'use strict';
  await MT.app.boot();
  const u = MT.u, S = MT.store, $ = u.$, C = MT.charts, t = MT.t;
  const H = 3600000;
  const id = (u.param('id') || '').toUpperCase();
  const admin = MT.auth.isAdmin();
  const user = MT.auth.user();
  const ROLE = { get admin() { return t('Admin'); }, get operator() { return t('Operator'); }, get viewer() { return t('Pemantau'); } };
  /** Render ulang formulir tanpa kehilangan isian pengguna (dipakai saat bahasa berganti). */
  function keepValues(form, render) {
    const vals = {}; u.$$('[name]', form).forEach(el => { vals[el.name] = el.value; });
    render();
    u.$$('[name]', form).forEach(el => { if (el.name in vals) el.value = vals[el.name]; });
  }

  function devStatus(n, now = Date.now()) {
    const st = u.nodeStatus(n, now);
    if (st.key === 'nodata') return { cls: 'status-off', dot: 'dot-gray', label: t('Offline · belum ada data') };
    if (st.late > 6 * 60) return { cls: 'status-off', dot: 'dot-red', label: t('Offline · {d}', { d: u.duration(st.late) }) };
    if (st.key === 'late') return { cls: 'status-late', dot: 'dot-amber', label: st.label };
    return { cls: 'status-ok', dot: 'dot-green', label: t('Online') };
  }

  // =====================================================================
  // Daftar
  // =====================================================================
  async function renderList() {
    const now = Date.now();
    const gws = S.gateways();
    $('#gwCards').innerHTML = gws.map(g => {
      const gs = u.gatewayStatus(g, now);
      return `<article class="card"><div class="card-head"><div class="card-title-ico"><span class="ico-box">${u.icon('router')}</span><div><h2>${u.esc(g.id)}</h2><div class="sub">${u.esc(g.name)}</div></div></div>
        <span class="status ${gs.online ? 'status-ok' : 'status-off'}"><span class="dot ${gs.online ? 'dot-green' : 'dot-red'}"></span>${gs.online ? t('Online') : t('Offline')}</span></div>
        <div class="card-body"><dl class="kv">
          <div><dt>${t('Koneksi')}</dt><dd>${gs.net}</dd></div>
          <div><dt>${t('Terakhir terlihat')}</dt><dd>${u.time(g.lastSeenAt)} WIB <small>· ${u.ago(g.lastSeenAt, now)}</small></dd></div>
          <div><dt>${t('Unggah terakhir')}</dt><dd>${u.time(g.lastUploadAt)} WIB</dd></div>
          <div><dt>${t('Sirene')}</dt><dd>${g.siren && g.siren.on ? `<span class="siren-flag">${u.icon('siren')}${t('Menyala sejak {time}', { time: u.time(g.siren.since) })}</span>` : t('Mati')}</dd></div>
          <div><dt>${t('Node terhubung')}</dt><dd>${S.nodes().filter(n => n.gatewayId === g.id).length}</dd></div>
        </dl></div></article>`;
    }).join('') + `<article class="card"><div class="card-head"><div class="card-title-ico"><span class="ico-box">${u.icon('radio')}</span><div><h2>${t('Tautan LoRa')}</h2><div class="sub">${t('Parameter jaringan')}</div></div></div></div>
      <div class="card-body"><dl class="kv">
        <div><dt>${t('Frekuensi')}</dt><dd>${u.num(923.2, 1)} MHz</dd></div><div><dt>${t('Ukuran paket')}</dt><dd>${t('{n} byte', { n: 42 })}</dd></div>
        <div><dt>${t('Siklus kirim')}</dt><dd>${t('{n} menit', { n: 10 })}</dd></div><div><dt>${t('Node dianggap terlambat')}</dt><dd>&gt; ${t('{n} menit', { n: u.thresholds().staleAfterMinutes })}</dd></div>
      </dl></div></article>`;

    const nodes = S.nodes();
    const counts = await Promise.all(nodes.map(n => n.lastSeenAt ? S.getReadings(n.id, now - 24 * H, now + 600000).then(r => r.length) : 0));
    renderPending();
    $('#dSub').textContent = t('{n} node · {k} online', { n: nodes.length, k: nodes.filter(n => devStatus(n, now).cls === 'status-ok').length });
    $('#dTbl').tBodies[0].innerHTML = nodes.map((n, i) => {
      const l = n.latest, ds = devStatus(n, now);
      return `<tr>
        <td class="sticky-col nowrap"><a class="node-link" href="perangkat.html?id=${encodeURIComponent(n.id)}">${u.esc(n.id)}</a> ${u.virtualTag(n)}<span class="cell-sub">${u.esc(n.name)}</span></td>
        <td class="nowrap">${u.NODE_TYPE[n.type] || u.esc(n.type)}</td>
        <td><span class="status ${ds.cls}"><span class="dot ${ds.dot}"></span>${ds.label}</span>${u.placementCheck(n).moved ? `<span class="cell-sub late">⚠ ${t('Posisi perlu dicek')}</span>` : ''}</td>
        <td class="r tnum nowrap">${u.num(l && l.device.batteryV, 2, 'V')}</td>
        <td class="r tnum nowrap">${u.num(l && l.device.rssiDbm, 0, 'dBm')}</td>
        <td class="r tnum nowrap">${u.num(l && l.device.snrDb, 1, 'dB')}</td>
        <td class="r tnum nowrap">${counts[i]} / 144</td>
        <td class="nowrap">${u.time(n.lastSeenAt)} WIB<span class="cell-sub">${u.ago(n.lastSeenAt, now)}</span></td>
        <td class="r"><a class="btn btn-sm btn-ghost" href="perangkat.html?id=${encodeURIComponent(n.id)}">${admin ? t('Kelola') : t('Detail')}${u.icon('chevron-right')}</a></td>
      </tr>`;
    }).join('');
  }

  /** Admin: alat yang mengirim data tetapi belum ditambahkan (belum terlihat oleh pengguna lain). */
  function renderPending() {
    let box = $('#pendingBox');
    if (!box) {
      box = document.createElement('div');
      box.id = 'pendingBox';
      $('#dTbl').closest('.card').before(box);
    }
    const list = S.unregistered();
    box.hidden = !list.length;
    box.innerHTML = list.length ? `<div class="notice notice-info" style="margin-bottom:20px;align-items:center">${u.icon('radio')}
      <span style="flex:1">${t('{n} alat terdeteksi mengirim data tetapi belum ditambahkan. Pengguna lain baru bisa melihatnya setelah Anda menambahkannya.', { n: list.length })}
        <span class="cell-sub">${list.map(p => `<b>${u.esc(p.id)}</b> · ${u.ago(p.lastSeenAt)}`).join(' &nbsp; ')}</span></span>
      ${list.map(p => `<button class="btn btn-sm btn-primary" type="button" data-add-id="${u.esc(p.id)}">${u.icon('plus')}${t('Tambahkan {id}', { id: u.esc(p.id) })}</button>`).join(' ')}</div>` : '';
    u.$$('[data-add-id]', box).forEach(b => b.addEventListener('click', () => openAdd(b.dataset.addId)));
  }

  // ---------- Formulir data node (dipakai di dialog & detail) ----------
  function infoFields(n, editable, isNew) {
    const dis = editable ? '' : ' disabled';
    const gws = S.gateways();
    const rtdb = S.mode === 'rtdb';
    const found = rtdb && isNew ? S.unregistered() : [];
    const idField = rtdb && isNew
      ? `<select class="input" id="fId" name="id" required${dis}>${found.map(p => `<option value="${u.esc(p.id)}"${p.id === n.id ? ' selected' : ''}>${u.esc(p.id)} · ${t('data terakhir {when}', { when: u.ago(p.lastSeenAt) })}</option>`).join('')}</select>`
      : `<input class="input" id="fId" name="id" value="${u.esc(n.id || '')}" ${isNew ? `required pattern="[A-Za-z0-9_-]{2,12}" placeholder="${t('mis. N13')}"` : 'readonly'}${dis}>`;
    return `<div class="form-grid">
      <div class="field"><label for="fId">${rtdb && isNew ? t('Alat terdeteksi') : t('ID node')}</label>${idField}</div>
      <div class="field"><label for="fName">${t('Nama')}</label><input class="input" id="fName" name="name" value="${u.esc(n.name || '')}" required placeholder="${t('mis. Lereng utara')}"${dis}></div>
      <div class="field"><label for="fType">${t('Jenis')}</label><select class="input" id="fType" name="type"${dis}>
        <option value="slope"${n.type !== 'river_gauge' ? ' selected' : ''}>${u.NODE_TYPE.slope}</option><option value="river_gauge"${n.type === 'river_gauge' ? ' selected' : ''}>${u.NODE_TYPE.river_gauge}</option></select></div>
      ${rtdb ? '' : `<div class="field"><label for="fGw">${t('Gateway')}</label><select class="input" id="fGw" name="gatewayId"${dis}>${gws.map(g => `<option value="${u.esc(g.id)}"${g.id === n.gatewayId ? ' selected' : ''}>${u.esc(g.id)}</option>`).join('')}</select></div>`}
      <div class="field"><label for="fLat">${t('Lintang')}</label><input class="input" id="fLat" name="lat" inputmode="decimal" value="${n.location ? n.location.lat : ''}" required${dis}></div>
      <div class="field"><label for="fLng">${t('Bujur')}</label><input class="input" id="fLng" name="lng" inputmode="decimal" value="${n.location ? n.location.lng : ''}" required${dis}></div>
      <div class="field"><label for="fElev">${t('Elevasi (m dpl)')}</label><input class="input" id="fElev" name="elev" inputmode="numeric" value="${n.location && n.location.elevationM != null ? n.location.elevationM : ''}"${dis}></div>
    </div>
    ${editable ? `<div class="field" style="margin-top:14px"><span class="label">${t('Klik peta untuk mengisi koordinat, atau pakai GPS saat berdiri di samping alat')}</span>
      <div><button class="btn btn-sm" type="button" data-gps>${u.icon('target')}${t('Gunakan lokasi saya')}</button> <span class="xs muted" data-gps-msg role="status"></span></div>
      <div class="pick-map" id="pickMap" style="margin-top:8px"></div></div>` : ''}`;
  }
  function readInfo(form, base) {
    const g = k => { const el = form.querySelector(`[name="${k}"]`); return el ? el.value.trim() : ''; };
    const lat = parseFloat(g('lat').replace(',', '.')), lng = parseFloat(g('lng').replace(',', '.'));
    const elev = g('elev') === '' ? null : parseInt(g('elev'), 10);
    const errs = [];
    if (!/^[A-Za-z0-9_-]{2,12}$/.test(g('id'))) errs.push(t('ID node 2–12 karakter (huruf, angka, - atau _).'));
    if (!g('name')) errs.push(t('Nama wajib diisi.'));
    if (!(lat >= -90 && lat <= 90) || !(lng >= -180 && lng <= 180)) errs.push(t('Koordinat tidak valid.'));
    if (elev != null && isNaN(elev)) errs.push(t('Elevasi harus angka.'));
    return {
      errs, node: {
        id: g('id').toUpperCase(), name: g('name'), type: g('type'), gatewayId: g('gatewayId') || 'NET-' + g('id').toUpperCase(),
        location: Object.assign({}, base && base.location, { lat, lng, elevationM: elev })
      }
    };
  }
  function bindPicker(form) {
    const el = form.querySelector('#pickMap'); if (!el) return;
    const lat = parseFloat(form.querySelector('[name=lat]').value), lng = parseFloat(form.querySelector('[name=lng]').value);
    const fill = p => { form.querySelector('[name=lat]').value = p.lat; form.querySelector('[name=lng]').value = p.lng; };
    let m = null;
    setTimeout(() => {
      m = MT.map.pickerMap(el, isNaN(lat) ? null : { lat, lng }, fill);
      if (m) setTimeout(() => m.invalidateSize(), 50);
    }, 30);
    // Tombol GPS: isi koordinat dari lokasi admin (berdiri di samping alat)
    const btn = form.querySelector('[data-gps]'), msg = form.querySelector('[data-gps-msg]');
    if (!btn) return;
    btn.addEventListener('click', () => {
      if (!('geolocation' in navigator) || !window.isSecureContext) { msg.textContent = t('Peramban tidak mendukung lokasi'); return; }
      msg.textContent = t('Mencari sinyal GPS…'); btn.disabled = true;
      navigator.geolocation.getCurrentPosition(pos => {
        const p = { lat: +pos.coords.latitude.toFixed(6), lng: +pos.coords.longitude.toFixed(6) };
        fill(p); btn.disabled = false;
        msg.textContent = t('Akurasi GPS ±{m} m', { m: Math.round(pos.coords.accuracy) });
        if (m) m.setView([p.lat, p.lng], 17);
      }, err => {
        btn.disabled = false;
        msg.textContent = err.code === 1 ? t('Izin lokasi ditolak') : t('Lokasi tidak dapat ditentukan');
      }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
    });
  }

  // ---------- Dialog tambah ----------
  const dlg = $('#addDlg');
  let addPreset = null;
  const drawAddBody = () => {
    const rtdb = S.mode === 'rtdb';
    if (rtdb && !S.unregistered().length) {
      $('#addBody').innerHTML = `<div class="empty" style="padding:24px 8px">${u.icon('radio')}<b>${t('Tidak ada alat baru')}</b><span class="small">${t('Semua alat yang mengirim data ke Realtime Database sudah ditambahkan. Alat baru muncul di sini setelah mengirim data pertamanya.')}</span></div><div class="notice notice-danger" id="addErr" role="alert" hidden></div>`;
      return;
    }
    const note = rtdb ? t('Pilih alat yang sudah mengirim data, beri nama, lalu tentukan lokasinya. Alat langsung tampil untuk semua pengguna.') : t('Node baru tampil setelah mengirim paket pertama lewat gateway.');
    $('#addBody').innerHTML = `<div class="notice notice-info" style="margin-bottom:16px">${u.icon('info')}<span>${note}</span></div>` + infoFields({ gatewayId: 'GW01', id: addPreset }, true, true) + `<div class="notice notice-danger" id="addErr" role="alert" hidden style="margin-top:14px"></div>`;
  };
  const openAdd = (preset) => {
    addPreset = preset || null;
    drawAddBody();
    dlg.showModal();
    bindPicker($('#addForm'));
  };
  $('#btnAdd').addEventListener('click', () => openAdd());
  u.$$('[data-close]', dlg).forEach(b => b.addEventListener('click', () => dlg.close()));
  $('#addForm').addEventListener('submit', async e => {
    e.preventDefault();
    if (!e.target.querySelector('[name=id]')) { dlg.close(); return; }
    const { errs, node } = readInfo(e.target);
    if (S.node(node.id)) errs.push(t('ID {id} sudah dipakai.', { id: node.id }));
    const box = $('#addErr');
    if (errs.length) { box.innerHTML = errs.map(u.esc).join('<br>'); box.hidden = false; return; }
    node.isVirtual = false;
    node.calibration = { soil: { t1: { dryRaw: null, wetRaw: null } }, tiltBaseline: { pitchDeg: 0, rollDeg: 0 }, waterZeroCm: null };
    try { await S.saveNode(node, true); dlg.close(); u.toast(t('Node {id} ditambahkan.', { id: node.id })); renderList(); }
    catch (ex) { box.textContent = ex.message; box.hidden = false; }
  });

  // =====================================================================
  // Detail
  // =====================================================================
  function renderDetail() {
    const n = S.node(id), now = Date.now(), ds = devStatus(n, now);
    document.title = t('{id} · Perangkat · MISTRAIL', { id: n.id });
    $('#pdTitle').innerHTML = `${u.esc(n.id)} · ${u.esc(n.name)} ${u.virtualTag(n)}`;
    $('#pdMeta').innerHTML = `<span class="chip">${u.NODE_TYPE[n.type]}</span><span class="chip"><span class="dot ${ds.dot}"></span><span class="${ds.cls}">${ds.label}</span></span><span class="chip">${u.icon('router')}${u.esc(n.gatewayId)}</span><span class="chip">${u.icon('calendar')}${t('Dipasang {date}', { date: u.date(n.installedAt) })}</span>`;
    $('#pdNodeLink').href = 'node.html?id=' + encodeURIComponent(n.id);
  }
  function renderInfoForm() {
    const n = S.node(id);
    const f = $('#infoForm');
    f.innerHTML = infoFields(n, admin, false) + (admin ? `<div class="notice notice-danger" id="infoErr" role="alert" hidden style="margin-top:14px"></div><div style="display:flex;justify-content:flex-end;margin-top:16px"><button class="btn btn-primary" type="submit">${u.icon('check')}${t('Simpan data node')}</button></div>` : '');
    if (admin) bindPicker(f);
  }
  $('#infoForm').addEventListener('submit', async e => {
    e.preventDefault();
    if (!admin) return;
    const { errs, node } = readInfo(e.target, S.node(id));
    const box = $('#infoErr');
    if (errs.length) { box.innerHTML = errs.map(u.esc).join('<br>'); box.hidden = false; return; }
    box.hidden = true;
    try { await S.saveNode(node); u.toast(t('Data node disimpan.')); renderDetail(); }
    catch (ex) { box.textContent = ex.message; box.hidden = false; }
  });

  function renderCalForm() {
    const n = S.node(id), c = n.calibration || {};
    const s1 = (c.soil && c.soil.t1) || {};
    const dis = admin ? '' : ' disabled';
    const l = n.latest;
    const hasRaw = !!(l && l.soil && l.soil.raw != null);
    $('#calForm').innerHTML = `
      <h3 style="margin-bottom:4px">${t('Kelembapan Tanah')}</h3>
      <p class="xs muted">${t('Nilai mentah ADC saat tanah <b>kering</b> dan <b>basah</b> (1 sensor).')}</p>
      <div class="grid g-2" style="gap:12px;margin:8px 0 10px">
        <div class="field"><label for="fDry">${t('Kering (mentah)')}</label><input class="input" id="fDry" name="t1_dry" inputmode="numeric" value="${s1.dryRaw != null ? s1.dryRaw : ''}"${dis}></div>
        <div class="field"><label for="fWet">${t('Basah (mentah)')}</label><input class="input" id="fWet" name="t1_wet" inputmode="numeric" value="${s1.wetRaw != null ? s1.wetRaw : ''}"${dis}></div>
      </div>
      ${admin ? `<button class="btn btn-sm" type="button" id="btnRaw" ${hasRaw ? '' : 'disabled aria-describedby="rawHint"'}>${u.icon('target')}${t('Ambil nilai sekarang')}</button>
        ${hasRaw ? '' : `<p class="xs muted" id="rawHint" style="margin-top:6px">${t('Node ini belum mengirim nilai mentah sensor tanah, jadi nilai harus diisi manual.')}</p>`}` : ''}

      <h3 style="margin:20px 0 4px">${t('Kemiringan (IMU)')}</h3>
      <dl class="kv">
        <div><dt>${t('Acuan tersimpan')}</dt><dd>pitch ${u.num(c.tiltBaseline && c.tiltBaseline.pitchDeg, 2)}° · roll ${u.num(c.tiltBaseline && c.tiltBaseline.rollDeg, 2)}°</dd></div>
        <div><dt>${t('Posisi saat ini')}</dt><dd>${l ? `pitch ${u.num(l.tilt.pitchDeg, 2)}° · roll ${u.num(l.tilt.rollDeg, 2)}°` : u.DASH}</dd></div>
      </dl>
      ${admin ? `<button class="btn btn-sm" type="button" id="btnTilt" ${l ? '' : 'disabled'} style="margin-top:8px">${u.icon('target')}${t('Jadikan posisi saat ini sebagai acuan')}</button>` : ''}

      ${n.type === 'river_gauge' ? `<h3 style="margin:20px 0 8px">${t('Muka air')}</h3>
        <div class="field" style="max-width:260px"><label for="fZero">${t('Jarak sensor ke dasar / titik nol (cm)')}</label><input class="input" id="fZero" name="waterZero" inputmode="numeric" value="${c.waterZeroCm != null ? c.waterZeroCm : ''}"${dis}></div>` : ''}
      ${admin ? `<div class="notice notice-danger" id="calErr" role="alert" hidden style="margin-top:14px"></div><div style="display:flex;justify-content:flex-end;margin-top:16px"><button class="btn btn-primary" type="submit">${u.icon('check')}${t('Simpan kalibrasi')}</button></div>` : ''}`;
    if (!admin) return;
    const btnTilt = $('#btnTilt');
    if (btnTilt) btnTilt.addEventListener('click', async () => {
      const cur = S.node(id).latest;
      await S.saveNode({ id, calibration: { tiltBaseline: { pitchDeg: cur.tilt.pitchDeg, rollDeg: cur.tilt.rollDeg } } });
      u.toast(t('Acuan kemiringan diperbarui.')); renderCalForm();
    });
    const btnRaw = $('#btnRaw');
    if (btnRaw && hasRaw) btnRaw.addEventListener('click', () => {
      $('#calForm').querySelector('[name=t1_dry]').value = S.node(id).latest.soil.raw;
      u.toast(t('Nilai mentah terbaru diisikan ke kolom kering. Sesuaikan bila perlu.'));
    });
  }
  $('#calForm').addEventListener('submit', async e => {
    e.preventDefault();
    if (!admin) return;
    const f = e.target, box = $('#calErr');
    const val = name => { const el = f.querySelector(`[name=${name}]`); if (!el || el.value.trim() === '') return null; const v = Number(el.value.replace(',', '.')); return isNaN(v) ? NaN : v; };
    const errs = [];
    const dry = val('t1_dry'), wet = val('t1_wet');
    if (Number.isNaN(dry) || Number.isNaN(wet)) errs.push(t('Nilai kalibrasi tanah harus angka.'));
    else if (dry != null && wet != null && dry === wet) errs.push(t('Nilai kering dan basah tidak boleh sama.'));
    const soil = { t1: { dryRaw: dry, wetRaw: wet } };
    const zero = S.node(id).type === 'river_gauge' ? val('waterZero') : null;
    if (Number.isNaN(zero)) errs.push(t('Titik nol muka air harus angka.'));
    if (errs.length) { box.innerHTML = errs.map(u.esc).join('<br>'); box.hidden = false; return; }
    box.hidden = true;
    try { await S.saveNode({ id, calibration: { soil, waterZeroCm: zero } }); u.toast(t('Kalibrasi disimpan.')); }
    catch (ex) { box.textContent = ex.message; box.hidden = false; }
  });

  async function drawHealth() {
    try { await C.load(); } catch (e) { u.$$('#detailView .chart-box').forEach(b => C.failBox(b)); return; }
    const n = S.node(id);
    const end = n.lastSeenAt || Date.now();
    const list = await S.getReadings(id, end - 7 * 24 * H, end + 600000);
    const mk = (canvas, pick, color, unit, d) => {
      const s = u.hourly(list, pick);
      C.draw(canvas, {
        type: 'line',
        data: { labels: s.map(x => u.dateShort(x.ts) + ' ' + u.time(x.ts)), datasets: [{ label: unit, data: s.map(x => x.v), borderColor: color, borderWidth: 1.6, spanGaps: false }] },
        options: { scales: { x: Object.assign(C.axisX(5), { ticks: { maxTicksLimit: 5, maxRotation: 0, callback(v) { const l = this.getLabelForValue(v); return l.split(' ').slice(0, 2).join(' '); } } }), y: C.axisY('') }, plugins: { tooltip: C.tooltipUnit(unit, d) } }
      });
    };
    mk('chRssi', r => r.device.rssiDbm, '#0F766E', 'dBm', 0);
    mk('chSnr', r => r.device.snrDb, '#7C3AED', 'dB', 1);
    if (list.some(r => r.device.batteryV != null)) mk('chBat', r => r.device.batteryV, '#CA8A04', 'V', 2);
    else $('#boxBat').innerHTML = `<div class="empty" style="padding:24px 8px">${u.icon('battery')}<b>${u.DASH}</b><span class="small">${t('Node dicatu USB 5 V — data baterai belum tersedia.')}</span></div>`;
  }

  // =====================================================================
  // Posisi alat: "Pasang di lokasi saya" (GPS HP) + penjaga posisi MPU
  // =====================================================================
  const place = (function () {
    const card = $('#placeCard');
    const MAX_ACC = (MT.config.placement && MT.config.placement.maxAccuracyM) || 30;
    let flow = null;   // { watch, best, map, saving, error }

    function infoHtml() {
      const n = S.node(id), pl = n.placement, pc = u.placementCheck(n);
      const loc = n.location;
      const mpu = !pc.known
        ? `<span class="muted">${t('Belum ada data kemiringan dari MPU.')}</span>`
        : pc.moved
          ? `<span class="status status-late"><span class="dot dot-amber"></span>${t('Posisi alat mungkin berubah — perlu dicek')}</span><span class="cell-sub">${t('Kemiringan bergeser {d}° dari acuan saat dipasang. Datangi alat, periksa, lalu pasang ulang.', { d: u.num(pc.devDeg, 1) })}</span>`
          : `<span class="status status-ok"><span class="dot dot-green"></span>${t('Posisi stabil')}</span><span class="cell-sub">${t('Selisih kemiringan {d}° dari acuan', { d: u.num(pc.devDeg, 1) })}</span>`;
      return `<dl class="kv">
          <div><dt>${t('Koordinat')}</dt><dd class="tnum">${loc ? `${u.num(loc.lat, 6)}, ${u.num(loc.lng, 6)}` : u.DASH}</dd></div>
          <div><dt>${t('Dipasang lewat GPS')}</dt><dd>${pl && pl.at ? `${u.esc(pl.by || '')} · ${u.dateTime(pl.at)} WIB<span class="cell-sub">${t('Akurasi GPS ±{m} m', { m: pl.accuracyM })}</span>` : `<span class="muted">${t('Belum pernah — posisi masih dari data awal.')}</span>`}</dd></div>
          <div><dt>${t('Penjaga posisi (MPU)')}</dt><dd>${mpu}</dd></div>
        </dl>`;
    }

    function flowHtml() {
      const b = flow.best, ok = b && b.accuracy <= MAX_ACC;
      let status;
      if (flow.error) status = `<div class="notice notice-danger" role="alert">${u.icon('alert')}<span>${flow.error}</span></div>`;
      else if (!b) status = `<p class="small muted"><span class="map-gate-spin sm" aria-hidden="true"></span> ${t('Mencari sinyal GPS…')}</p>`;
      else status = `<p class="small ${ok ? '' : 'late'}" role="status">${ok
        ? t('Akurasi ±{m} m — siap dikonfirmasi.', { m: Math.round(b.accuracy) })
        : t('Akurasi ±{m} m — terlalu lebar (maks. {max} m). Tunggu sebentar atau pindah ke tempat lebih terbuka.', { m: Math.round(b.accuracy), max: MAX_ACC })}</p>`;
      return `<div class="place-flow">
          <div class="notice notice-info">${u.icon('info')}<span>${t('Berdirilah <b>tepat di samping alat {id}</b>. Koordinat diambil dari GPS HP Anda, dan kemiringan MPU saat ini dijadikan acuan.', { id: u.esc(id) })}</span></div>
          <div class="place-map" id="placeMap"></div>
          <div id="placeStatus">${status}</div>
          <div class="place-actions">
            <button class="btn" type="button" data-place="cancel"${flow.saving ? ' disabled' : ''}>${t('Batal')}</button>
            <button class="btn btn-primary" type="button" data-place="confirm"${ok && !flow.saving ? '' : ' disabled'}>${u.icon('check')}${flow.saving ? t('Menyimpan…') : t('Konfirmasi lokasi')}</button>
          </div>
        </div>`;
    }

    function render() {
      if (!S.node(id)) return;
      card.innerHTML = `<div class="card-head"><div><h2 id="placeTitle">${t('Posisi alat')}</h2><div class="sub">${t('Lokasi diatur admin · posisi dijaga oleh sensor MPU')}</div></div>
          ${admin && !flow ? `<button class="btn btn-primary btn-sm" type="button" data-place="start">${u.icon('target')}${t('Pasang di lokasi saya')}</button>` : ''}</div>
        <div class="card-body"><div id="placeInfo">${infoHtml()}</div>${flow ? flowHtml() : ''}</div>`;
      if (flow) {
        if (flow.map) flow.map.destroy();
        flow.map = MT.map.placementMap($('#placeMap'), S.node(id).location);
        if (flow.map && flow.best) flow.map.set(flow.best);
      }
    }
    /** Pembaruan ringan saat data berubah: jangan buat ulang peta pratinjau. */
    function refresh() {
      const el = $('#placeInfo');
      if (flow && el) { el.innerHTML = infoHtml(); return; }
      render();
    }
    function refreshStatus() {
      const s = $('#placeStatus');
      if (!s) return render();
      const tmp = document.createElement('div'); tmp.innerHTML = flowHtml();
      s.innerHTML = tmp.querySelector('#placeStatus').innerHTML;
      const c = card.querySelector('[data-place=confirm]');
      c.outerHTML = tmp.querySelector('[data-place=confirm]').outerHTML;
    }

    function stop() {
      if (flow && flow.watch != null) navigator.geolocation.clearWatch(flow.watch);
      if (flow && flow.map) flow.map.destroy();
      flow = null;
    }
    function start() {
      flow = { watch: null, best: null, map: null, saving: false, error: null };
      if (!('geolocation' in navigator)) flow.error = t('Peramban tidak mendukung lokasi');
      else if (!window.isSecureContext) flow.error = t('Buka aplikasi melalui https:// (atau localhost) agar peramban dapat meminta izin lokasi.');
      render();
      if (flow.error) return;
      // Pantau terus selama panel terbuka; simpan bacaan dengan akurasi terbaik.
      flow.watch = navigator.geolocation.watchPosition(pos => {
        if (!flow) return;
        const p = { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy };
        if (!flow.best || p.accuracy <= flow.best.accuracy) { flow.best = p; if (flow.map) flow.map.set(p); }
        flow.error = null;
        refreshStatus();
      }, err => {
        if (!flow) return;
        flow.error = err.code === 1
          ? t('Buka pengaturan situs di peramban (ikon gembok di bilah alamat), izinkan akses Lokasi, lalu coba lagi.')
          : t('Pastikan GPS/layanan lokasi perangkat aktif, lalu coba lagi.');
        refreshStatus();
      }, { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 });
    }
    async function confirm() {
      if (!flow || !flow.best || flow.best.accuracy > MAX_ACC) return;
      flow.saving = true; refreshStatus();
      try {
        await S.placeNode(id, flow.best);
        const hadTilt = !!(S.node(id).latest && S.node(id).latest.tilt);
        stop(); render();
        u.toast(hadTilt ? t('Lokasi alat disimpan dan acuan kemiringan MPU diperbarui.') : t('Lokasi alat disimpan.'));
      } catch (e) {
        flow.saving = false; flow.error = u.esc(e.message); refreshStatus();
      }
    }
    card.addEventListener('click', e => {
      const b = e.target.closest('[data-place]');
      if (!b) return;
      if (b.dataset.place === 'start') start();
      else if (b.dataset.place === 'cancel') { stop(); render(); }
      else if (b.dataset.place === 'confirm') confirm();
    });
    window.addEventListener('pagehide', stop);
    return { render, refresh };
  })();

  // =====================================================================
  // Hapus perangkat (admin): ketik ID alat untuk konfirmasi
  // =====================================================================
  const delDlg = $('#delDlg');
  let deleting = false;
  function openDelete() {
    const n = S.node(id);
    if (!n || !admin) return;
    $('#delBody').innerHTML = `<p class="small">${t('<b>{id} · {name}</b> akan dihapus dari daftar perangkat, peta, dan dashboard untuk semua pengguna. Nama, lokasi, dan kalibrasinya ikut terhapus.', { id: u.esc(n.id), name: u.esc(n.name) })}</p>
      <p class="small muted">${t('Data sensor di Realtime Database tidak dihapus.')}</p>
      <div class="field"><label for="confirmId">${t('Ketik {id} untuk mengonfirmasi', { id: u.esc(n.id) })}</label><input class="input" id="confirmId" name="confirmId" autocomplete="off" spellcheck="false"></div>
      <div class="notice notice-danger" id="delErr" role="alert" hidden style="margin-top:12px"></div>`;
    const inp = $('[name=confirmId]', delDlg);
    inp.addEventListener('input', () => { $('#delOk').disabled = inp.value.trim().toUpperCase() !== n.id; });
    $('#delOk').disabled = true;
    delDlg.showModal();
    inp.focus();
  }
  u.$$('[data-close]', delDlg).forEach(b => b.addEventListener('click', () => delDlg.close()));
  $('#delForm').addEventListener('submit', async e => {
    e.preventDefault();
    const n = S.node(id);
    if (!n || $('#delOk').disabled) return;
    deleting = true; $('#delOk').disabled = true;
    try {
      await S.deleteNode(n.id);
      u.toast(t('Perangkat {id} dihapus.', { id: n.id }));
      location.href = 'perangkat.html';
    } catch (ex) {
      deleting = false;
      const box = $('#delErr'); box.textContent = ex.message; box.hidden = false; $('#delOk').disabled = false;
    }
  });

  // =====================================================================
  if (id) {
    if (!S.node(id)) { $('#nfView').hidden = false; return; }
    $('#detailView').hidden = false;
    $('#roNote2').hidden = admin;
    $('#delWrap').hidden = !admin;
    $('#btnDel').addEventListener('click', openDelete);
    renderDetail(); renderInfoForm(); renderCalForm(); drawHealth(); place.render();
    S.subscribe(r => {
      // Perangkat dihapus (di tab ini atau oleh admin lain) → kembali ke daftar
      if (!S.node(id)) { if (!deleting) location.href = 'perangkat.html'; return; }
      if (r === 'lang') { keepValues($('#infoForm'), renderInfoForm); keepValues($('#calForm'), renderCalForm); drawHealth(); place.render(); }
      else if (r !== 'prefs') place.refresh();
      if (r !== 'prefs') renderDetail();
    });
  } else {
    $('#listView').hidden = false;
    $('#btnAdd').hidden = !admin;
    $('#roNote').hidden = admin;
    const drawRole = () => { $('#roRole').textContent = user ? ROLE[user.role] || user.role : ''; };
    drawRole();
    renderList();
    S.subscribe(r => {
      if (r === 'lang') { drawRole(); if (dlg.open) keepValues($('#addForm'), () => { drawAddBody(); bindPicker($('#addForm')); }); }
      if (r !== 'prefs') renderList();
    });
  }
})();
