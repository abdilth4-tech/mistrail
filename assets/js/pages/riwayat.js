/* MISTRAIL — Halaman Riwayat data (/riwayat) */
(async function () {
  'use strict';
  await MT.app.boot();
  const u = MT.u, S = MT.store, $ = u.$, t = MT.t;
  const H = 3600000, PAGE = 50;
  const LV = (v) => (v ? u.LEVELS[v].label : null);

  // Registri kolom: kunci, kelompok, label, satuan, desimal, pengambil nilai.
  // Label ditandai tm() (ekstraksi) dan diterjemahkan lewat getter, jadi selalu mengikuti bahasa aktif.
  const tm = MT.tm;
  const GROUPS = [
    { key: 'rain', lbl: tm('Hujan'), cols: [['rain10', tm('Hujan 10 mnt'), 'mm', 1, r => r.rain.mm10m], ['rain1h', tm('Hujan 1 jam'), 'mm', 1, r => r.rain.mm1h], ['rain24h', tm('Hujan 24 jam'), 'mm', 1, r => r.rain.mm24h]] },
    { key: 'soil', lbl: tm('Tanah'), cols: [['soil', tm('Kondisi tanah'), '', null, r => u.soilState(r)], ['lsst', tm('Status longsor (alat)'), '', null, r => (r.landslide && r.landslide.status ? t(r.landslide.status) : null)], ['lsr', tm('Alasan (alat)'), '', null, r => (r.deviceReason ? t(r.deviceReason) : null)]] },
    { key: 'tilt', lbl: tm('Kemiringan'), cols: [['dtilt', tm('Geser'), '°', 2, r => r.tilt.deltaDeg], ['trate', tm('Laju miring'), tm('°/jam'), 2, r => r.tilt.rateDegH]] },
    { key: 'wind', lbl: tm('Angin'), cols: [['wavg', tm('Angin rata-rata'), 'm/s', 1, r => r.wind.avgMs], ['wgust', tm('Hembusan'), 'm/s', 1, r => r.wind.gustMs], ['wdir', tm('Arah'), '°', 0, r => r.wind.dirDeg], ['wlbl', tm('Arah (label)'), '', null, r => r.wind.dirLabel]] },
    { key: 'air', lbl: tm('Udara'), cols: [['temp', tm('Suhu'), '°C', 1, r => r.air.tempC], ['rh', tm('Kelembapan'), '%', 0, r => r.air.rhPct], ['press', tm('Tekanan'), 'hPa', 1, r => r.air.pressureHpa], ['ptr', tm('Tren tekanan 3 j'), 'hPa', 1, r => r.air.pressureTrend3h]] },
    { key: 'light', lbl: tm('Petir'), cols: [['strk', tm('Sambaran 10 mnt'), '', 0, r => r.lightning.strikes10m], ['ldist', tm('Jarak badai'), 'km', 0, r => r.lightning.distanceKm]] },
    { key: 'fire', lbl: tm('Asap/api'), cols: [['mq2', tm('Asap MQ-2'), 'rel', 1, r => r.smoke.mq2Rel], ['flame', tm('Kebakaran terkonfirmasi'), '', null, r => (r.flame.detected ? t('Ya') : t('Tidak'))], ['flamep', tm('Api terdeteksi (menunggu)'), '', null, r => (r.flame.pending ? t('Ya') : t('Tidak'))]] },
    { key: 'water', lbl: tm('Banjir'), cols: [['fst', tm('Status banjir (alat)'), '', null, r => (r.flood && r.flood.status ? t(r.flood.status) : null)], ['wl', tm('Tinggi air'), 'cm', 0, r => (r.water ? r.water.levelCm : null)]] },
    { key: 'idx', lbl: tm('Indeks'), cols: [].concat(...u.HAZARDS.map(h => [[`i_${h.key}`, () => t('Indeks {hazard}', { hazard: h.short.toLowerCase() }), '', 0, r => r.indices[h.key]], [`l_${h.key}`, () => t('Level {hazard}', { hazard: h.short.toLowerCase() }), '', null, r => LV(r.levels[h.key])]])) },
    { key: 'dev', lbl: tm('Perangkat'), cols: [['bat', tm('Baterai'), 'V', 2, r => r.device.batteryV], ['solar', tm('Surya'), '', null, r => (r.device.solarCharging == null ? null : r.device.solarCharging ? t('Mengisi') : t('Tidak'))], ['rssi', 'RSSI', 'dBm', 0, r => r.device.rssiDbm], ['snr', 'SNR', 'dB', 1, r => r.device.snrDb], ['seq', tm('Seq'), '', 0, r => r.seq]] }
  ].map(g => ({
    ...g, get label() { return t(g.lbl); },
    cols: g.cols.map(([key, lbl, unit, d, get]) => ({ key, unit, d, get, group: g.key, get label() { return typeof lbl === 'function' ? lbl() : t(lbl); } }))
  }));

  let allNodes = S.nodes();
  const nodeIds = () => allNodes.map(n => n.id);
  /** Pilihan node yang tersimpan bisa berisi alat yang sudah dihapus/diganti (mis. NODE177): buang yang tidak ada lagi. */
  function validNodes(list) {
    const ok = (list || []).filter(id => nodeIds().includes(id));
    return ok.length ? ok : nodeIds();
  }
  const pre = u.param('node');
  const saved = u.ls.get('mt.hist', null);
  let st = {
    nodes: validNodes(pre ? [pre.toUpperCase()] : saved && saved.nodes),
    groups: (saved && saved.groups) || ['rain', 'soil', 'idx'],
    hours: 24, from: null, to: null, stat: (saved && saved.stat) || 'rain10', page: 0
  };
  let rows = [];

  // ---------- Filter UI ----------
  function drawChecks() {
    $('#fNodes').innerHTML = allNodes.map(n => `<label class="check"><input type="checkbox" value="${u.esc(n.id)}"${st.nodes.includes(n.id) ? ' checked' : ''}>${u.esc(n.id)}${n.isVirtual ? '' : ` <span class="tag tag-type">${t('fisik')}</span>`}</label>`).join('');
    $('#fGroups').innerHTML = GROUPS.map(g => `<label class="check"><input type="checkbox" value="${g.key}"${st.groups.includes(g.key) ? ' checked' : ''}>${u.esc(g.label)}</label>`).join('');
  }
  drawChecks();

  function latestTs() { return S.lastUpdate() || Date.now(); }
  function setQuick(h) {
    const end = latestTs();
    st.to = end + 60000; st.from = end - h * H;
    $('#fFrom').value = u.toInput(st.from); $('#fTo').value = u.toInput(st.to);
    u.$$('#quick button').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.h === h)));
  }
  setQuick(24);

  const statCols = () => GROUPS.filter(g => st.groups.includes(g.key)).flatMap(g => g.cols).filter(c => c.d != null);
  function fillStatSelect() {
    const cols = statCols();
    if (!cols.find(c => c.key === st.stat)) st.stat = cols[0] ? cols[0].key : null;
    $('#fStat').innerHTML = cols.map(c => `<option value="${c.key}"${c.key === st.stat ? ' selected' : ''}>${u.esc(c.label)}${c.unit ? ` (${c.unit})` : ''}</option>`).join('') || `<option>${t('Tidak ada kolom angka')}</option>`;
  }
  function persist() { u.ls.set('mt.hist', { nodes: st.nodes, groups: st.groups, stat: st.stat }); }

  $('#fNodes').addEventListener('change', () => { st.nodes = u.$$('#fNodes input:checked').map(i => i.value); persist(); query(); });
  $('#fGroups').addEventListener('change', () => { st.groups = u.$$('#fGroups input:checked').map(i => i.value); persist(); fillStatSelect(); render(); });
  $('#allNodes').addEventListener('click', () => { u.$$('#fNodes input').forEach(i => { i.checked = true; }); $('#fNodes').dispatchEvent(new Event('change')); });
  $('#noNodes').addEventListener('click', () => { u.$$('#fNodes input').forEach(i => { i.checked = false; }); $('#fNodes').dispatchEvent(new Event('change')); });
  $('#quick').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; setQuick(+b.dataset.h); query(); });
  ['#fFrom', '#fTo'].forEach(s => $(s).addEventListener('change', () => {
    const f = u.fromInput($('#fFrom').value), to = u.fromInput($('#fTo').value);
    if (f != null) st.from = f; if (to != null) st.to = to;
    u.$$('#quick button').forEach(b => b.setAttribute('aria-pressed', 'false'));
    query();
  }));
  $('#fStat').addEventListener('change', e => { st.stat = e.target.value; persist(); renderStats(); });
  $('#btnReset').addEventListener('click', () => {
    st.nodes = allNodes.map(n => n.id); st.groups = ['rain', 'soil', 'idx'];
    u.$$('#fNodes input').forEach(i => { i.checked = true; });
    u.$$('#fGroups input').forEach(i => { i.checked = st.groups.includes(i.value); });
    setQuick(24); fillStatSelect(); persist(); query();
  });

  // ---------- Data ----------
  async function query() {
    st.page = 0;
    if (st.from > st.to) { rows = []; render(); u.toast(t('Waktu "Dari" harus sebelum "Sampai".'), 'error'); return; }
    if (!st.nodes.length) { rows = []; render(); return; }
    rows = (await S.getReadingsMulti(st.nodes, st.from, st.to)).sort((a, b) => b.ts - a.ts || a.nodeId.localeCompare(b.nodeId));
    render();
  }
  function columns() {
    return [{ key: 'time', label: t('Waktu (WIB)'), get: r => u.iso(r.ts) }, { key: 'node', label: t('Node'), get: r => r.nodeId }]
      .concat(GROUPS.filter(g => st.groups.includes(g.key)).flatMap(g => g.cols));
  }
  const head = c => c.label + (c.unit ? ` (${c.unit})` : '');

  // ---------- Ringkasan ----------
  function lost() {
    const byNode = {};
    for (const r of rows) (byNode[r.nodeId] = byNode[r.nodeId] || []).push(r.seq);
    let n = 0;
    for (const k in byNode) {
      const s = byNode[k].sort((a, b) => a - b);
      for (let i = 1; i < s.length; i++) if (s[i] - s[i - 1] > 1) n += s[i] - s[i - 1] - 1;
    }
    return n;
  }
  function renderStats() {
    const col = statCols().find(c => c.key === st.stat);
    const vals = col ? rows.map(col.get).filter(v => typeof v === 'number' && !isNaN(v)) : [];
    const min = vals.length ? Math.min(...vals) : null, max = vals.length ? Math.max(...vals) : null;
    const avg = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
    const d = col ? col.d : 1, unit = col && col.unit && col.unit !== 'rel' ? col.unit : '';
    const L = lost();
    $('#sSub').textContent = t('{n} node · {from} – {to} WIB', { n: st.nodes.length, from: u.dateTime(st.from), to: u.dateTime(st.to) });
    $('#stats').innerHTML = [
      [t('Jumlah bacaan'), u.num(rows.length), ''],
      [t('Paket hilang'), u.num(L), `<span class="${L ? 'late xs' : 'xs muted'}">${t('dari loncatan seq')}</span>`],
      [t('Minimum {col}', { col: col ? col.label.toLowerCase() : '' }), u.num(min, d), unit],
      [t('Maksimum {col}', { col: col ? col.label.toLowerCase() : '' }), u.num(max, d), unit],
      [t('Rata-rata {col}', { col: col ? col.label.toLowerCase() : '' }), u.num(avg, d + (d < 2 ? 1 : 0)), unit]
    ].map(([k, v, s]) => `<div class="stat"><span class="v">${v}${s && !s.startsWith('<') ? `<small>${s}</small>` : ''}</span><span class="k">${k}${s && s.startsWith('<') ? '<br>' + s : ''}</span></div>`).join('');
  }

  // ---------- Tabel ----------
  function cellHtml(c, r) {
    const v = c.get(r);
    if (c.key === 'node') { const n = S.node(v); return `<a class="node-link" href="node.html?id=${encodeURIComponent(v)}">${u.esc(v)}</a> ${u.virtualTag(n)}`; }
    if (c.key.startsWith('l_')) { const lv = r.levels[c.key.slice(2)]; return lv ? `<span class="badge lv-${lv}">${u.LEVELS[lv].label}</span>` : u.DASH; }
    if (typeof v === 'number') return u.num(v, c.d);
    return v == null ? u.DASH : u.esc(v);
  }
  function render() {
    const cols = columns();
    const pages = Math.max(1, Math.ceil(rows.length / PAGE));
    st.page = Math.min(st.page, pages - 1);
    const slice = rows.slice(st.page * PAGE, st.page * PAGE + PAGE);
    $('#tTitle').textContent = t('Bacaan ({n})', { n: u.num(rows.length) });
    $('#tSub').textContent = t('Satu baris per bacaan 10 menit · {n} kolom data', { n: cols.length - 2 });
    const tbl = $('#tbl');
    tbl.tHead.innerHTML = '<tr>' + cols.map((c, i) => `<th scope="col" class="${i === 0 ? 'sticky-col' : ''}${c.d != null ? ' r' : ''}">${u.esc(head(c))}</th>`).join('') + '</tr>';
    tbl.tBodies[0].innerHTML = slice.map(r => '<tr>' + cols.map((c, i) => `<td class="${i === 0 ? 'sticky-col nowrap tnum' : 'nowrap'}${c.d != null ? ' r tnum' : ''}">${cellHtml(c, r)}</td>`).join('') + '</tr>').join('')
      || `<tr><td colspan="${cols.length}"><div class="empty">${u.icon('filter')}<b>${t('Tidak ada data')}</b><span class="small">${
        !allNodes.length ? t('Belum ada alat yang ditambahkan. Admin perlu menambahkan alat di halaman Perangkat.')
          : !st.nodes.length ? t('Pilih minimal satu node pada filter.')
            : t('Ubah node atau rentang waktu pada filter.')}</span></div></td></tr>`;
    const a = rows.length ? st.page * PAGE + 1 : 0, b = Math.min(rows.length, (st.page + 1) * PAGE);
    $('#pager').innerHTML = `<span class="muted">${t('Menampilkan <b>{a}–{b}</b> dari {n}', { a: u.num(a), b: u.num(b), n: u.num(rows.length) })}</span>
      <div class="btns">
        <button class="btn btn-sm" type="button" data-p="prev" ${st.page === 0 ? 'disabled' : ''} aria-label="${t('Halaman sebelumnya')}">${u.icon('chevron-left')}</button>
        <span class="btn btn-sm btn-ghost" aria-live="polite">${st.page + 1} / ${pages}</span>
        <button class="btn btn-sm" type="button" data-p="next" ${st.page >= pages - 1 ? 'disabled' : ''} aria-label="${t('Halaman berikutnya')}">${u.icon('chevron-right')}</button>
      </div>`;
    renderStats();
  }
  $('#pager').addEventListener('click', e => {
    const b = e.target.closest('[data-p]'); if (!b) return;
    st.page += b.dataset.p === 'next' ? 1 : -1; render();
    $('#tbl').scrollIntoView({ block: 'nearest' });
  });

  // ---------- Unduh ----------
  function fname(ext) { return `mistrail_riwayat_${u.iso(st.from).replace(/[: ]/g, '-')}_${u.iso(st.to).replace(/[: ]/g, '-')}.${ext}`; }
  // CSV: ID → pemisah ";" + desimal koma (Excel Indonesia); EN → pemisah "," + desimal titik.
  const csvFmt = () => (MT.i18n.lang() === 'en' ? { sep: ',', dec: '.' } : { sep: ';', dec: ',' });
  function plain(c, r) {
    const v = c.get(r);
    if (v == null || (typeof v === 'number' && isNaN(v))) return '';
    if (typeof v === 'number') return c.d != null ? v.toFixed(c.d).replace('.', csvFmt().dec) : String(v);
    return String(v);
  }
  function download(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  $('#btnCsv').addEventListener('click', () => {
    if (!rows.length) { u.toast(t('Tidak ada data untuk diunduh.'), 'error'); return; }
    const cols = columns(), { sep } = csvFmt();
    const q = s => (/[;,"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
    const lines = [cols.map(c => q(head(c))).join(sep)].concat(rows.map(r => cols.map(c => q(plain(c, r))).join(sep)));
    download(new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }), fname('csv'));
    u.toast(t('CSV berisi {n} baris diunduh.', { n: u.num(rows.length) }));
  });
  $('#btnXlsx').addEventListener('click', async () => {
    if (!rows.length) { u.toast(t('Tidak ada data untuk diunduh.'), 'error'); return; }
    const btn = $('#btnXlsx'); btn.disabled = true;
    try {
      await u.loadScript('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js');
      const cols = columns();
      const aoa = [cols.map(head)].concat(rows.map(r => cols.map(c => { const v = c.get(r); return v == null || (typeof v === 'number' && isNaN(v)) ? null : v; })));
      const ws = XLSX.utils.aoa_to_sheet(aoa);
      ws['!cols'] = cols.map((c, i) => ({ wch: i === 0 ? 17 : Math.max(8, head(c).length + 1) }));
      // format angka sesuai desimal kolom
      for (let ci = 0; ci < cols.length; ci++) {
        const d = cols[ci].d; if (d == null) continue;
        const z = d ? '0.' + '0'.repeat(d) : '0';
        for (let ri = 1; ri < aoa.length; ri++) { const cell = ws[XLSX.utils.encode_cell({ r: ri, c: ci })]; if (cell && cell.t === 'n') cell.z = z; }
      }
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, t('Riwayat'));
      XLSX.writeFile(wb, fname('xlsx'));
      u.toast(t('Excel berisi {n} baris diunduh.', { n: u.num(rows.length) }));
    } catch (e) { u.toast(t('Gagal membuat Excel: {msg}', { msg: e.message }), 'error'); }
    btn.disabled = false;
  });

  fillStatSelect();
  await query();
  S.subscribe(reason => {
    if (reason === 'lang') { drawChecks(); fillStatSelect(); render(); return; }
    if (reason === 'data') {
      // Daftar alat berubah (alat ditambah/dihapus): perbarui pilihan node; alat baru langsung ikut dipilih.
      const before = nodeIds();
      allNodes = S.nodes();
      const now = nodeIds();
      if (now.join() !== before.join()) {
        st.nodes = validNodes(st.nodes.concat(now.filter(id => !before.includes(id))));
        drawChecks(); persist(); setQuick(24); query(); return;
      }
      /* data baru: biarkan filter tetap, segarkan bila rentang mencakup sekarang */ if (st.to >= latestTs() - 600000) query();
    }
  });
})();
