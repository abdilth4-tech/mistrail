/*
 * MISTRAIL — Utilitas bersama: level & warna, format angka & tanggal (mengikuti bahasa aktif), waktu WIB, status node.
 * Label (bahaya, level, jenis node) berupa getter sehingga selalu mengikuti bahasa aktif (MT.t, lihat i18n.js).
 */
window.MT = window.MT || {};
(function (MT) {
  'use strict';
  const t = (s, v) => (MT.t ? MT.t(s, v) : s);
  const lang = () => (MT.i18n ? MT.i18n.lang() : 'id');

  const HAZARDS = [
    { key: 'landslide', get label() { return t('Longsor'); }, get short() { return t('Longsor'); }, icon: 'mountain' },
    { key: 'flood', get label() { return t('Banjir bandang'); }, get short() { return t('Banjir'); }, icon: 'waves' },
    { key: 'weather', get label() { return t('Cuaca ekstrem'); }, get short() { return t('Cuaca'); }, icon: 'storm' },
    { key: 'fire', get label() { return t('Kebakaran hutan'); }, get short() { return t('Kebakaran'); }, icon: 'flame' }
  ];
  const HAZARD = Object.fromEntries(HAZARDS.map(h => [h.key, h]));

  const LEVELS = {
    normal: { key: 'normal', get label() { return t('Normal'); }, bg: '#DCFCE7', fg: '#166534', strong: '#16A34A' },
    waspada: { key: 'waspada', get label() { return t('Waspada'); }, bg: '#FEF9C3', fg: '#854D0E', strong: '#CA8A04' },
    siaga: { key: 'siaga', get label() { return t('Siaga'); }, bg: '#FFEDD5', fg: '#9A3412', strong: '#EA580C' },
    awas: { key: 'awas', get label() { return t('Awas'); }, bg: '#FEE2E2', fg: '#991B1B', strong: '#DC2626' }
  };
  const LEVEL_ORDER = ['normal', 'waspada', 'siaga', 'awas'];
  const IDW_STEPS = [
    [12.5, '#DCFCE7'], [25, '#BBF7D0'], [37.5, '#FEF08A'], [50, '#FDE047'],
    [62.5, '#FDBA74'], [75, '#FB923C'], [87.5, '#F87171'], [Infinity, '#DC2626']
  ];
  const NODE_TYPE = { get slope() { return t('Lereng'); }, get river_gauge() { return t('Pos duga sungai'); } };
  // Nama bulan & hari per bahasa (tabel ini sendiri adalah terjemahannya)
  /* eslint-disable mistrail/no-untranslated */
  const MONTHS_BY = {
    id: ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'],
    en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  };
  const DAYS_BY = { id: ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'], en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] };
  /* eslint-enable mistrail/no-untranslated */
  const MONTHS = new Proxy([], { get: (_, k) => (MONTHS_BY[lang()] || MONTHS_BY.id)[k] });
  const DAYS = new Proxy([], { get: (_, k) => (DAYS_BY[lang()] || DAYS_BY.id)[k] });
  const DASH = '—';

  // ---------- Level ----------
  function thresholds() { return (MT.store && MT.store.thresholds()) || MT.config.defaultThresholds; }
  /** Level dari nilai indeks — HANYA untuk tampilan (legenda/warna), bukan menghitung indeks. */
  function levelOf(v) {
    if (v == null || isNaN(v)) return null;
    const L = thresholds().levels;
    return v >= L.awas ? 'awas' : v >= L.siaga ? 'siaga' : v >= L.waspada ? 'waspada' : 'normal';
  }
  function levelRank(lv) { return LEVEL_ORDER.indexOf(lv); }
  function idwColor(v) { for (const [lim, c] of IDW_STEPS) if (v < lim) return c; return IDW_STEPS[7][1]; }
  function levelRanges() {
    const L = thresholds().levels;
    return {
      normal: `0–${L.waspada - 1}`, waspada: `${L.waspada}–${L.siaga - 1}`,
      siaga: `${L.siaga}–${L.awas - 1}`, awas: `${L.awas}–100`
    };
  }

  // ---------- Angka ----------
  const nfCache = {};
  function nf(d) {
    const loc = MT.i18n ? MT.i18n.intl() : 'id-ID';
    const k = loc + d;
    return nfCache[k] || (nfCache[k] = new Intl.NumberFormat(loc, { minimumFractionDigits: d, maximumFractionDigits: d }));
  }
  function isNil(v) { return v === null || v === undefined || (typeof v === 'number' && isNaN(v)); }
  function num(v, d = 0, unit = '') {
    if (isNil(v)) return DASH;
    return nf(d).format(v) + (unit ? ' ' + unit : '');
  }
  function signed(v, d = 0, unit = '') {
    if (isNil(v)) return DASH;
    return (v > 0 ? '+' : v < 0 ? '−' : '') + nf(d).format(Math.abs(v)) + (unit ? ' ' + unit : '');
  }

  // ---------- Waktu (WIB, Asia/Jakarta) ----------
  const WIB_OFFSET = 7 * 3600000;
  const pad = (n) => String(n).padStart(2, '0');
  function wib(ms) {
    const d = new Date(ms + WIB_OFFSET);   // Asia/Jakarta tetap UTC+7 tanpa DST
    return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate(), H: d.getUTCHours(), M: d.getUTCMinutes(), wd: d.getUTCDay() };
  }
  function time(ms) { if (isNil(ms)) return DASH; const p = wib(ms); return `${pad(p.H)}:${pad(p.M)}`; }
  function date(ms) { if (isNil(ms)) return DASH; const p = wib(ms); return `${p.d} ${MONTHS[p.m]} ${p.y}`; }
  function dateShort(ms) { const p = wib(ms); return `${p.d} ${MONTHS[p.m]}`; }
  function dateTime(ms) { if (isNil(ms)) return DASH; const p = wib(ms); return `${p.d} ${MONTHS[p.m]} ${p.y}, ${pad(p.H)}:${pad(p.M)}`; }
  function dayTime(ms) { if (isNil(ms)) return DASH; const p = wib(ms); return `${DAYS[p.wd]} ${p.d} ${MONTHS[p.m]} · ${pad(p.H)}:${pad(p.M)}`; }
  function iso(ms) { const p = wib(ms); return `${p.y}-${pad(p.m + 1)}-${pad(p.d)} ${pad(p.H)}:${pad(p.M)}`; }
  /** Nilai untuk <input type="datetime-local"> dalam WIB */
  function toInput(ms) { const p = wib(ms); return `${p.y}-${pad(p.m + 1)}-${pad(p.d)}T${pad(p.H)}:${pad(p.M)}`; }
  function fromInput(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(s || '');
    if (!m) return null;
    return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) - WIB_OFFSET;
  }
  function minutesAgo(ms, now = Date.now()) { return isNil(ms) ? null : Math.max(0, Math.round((now - ms) / 60000)); }
  function duration(min) {
    if (isNil(min)) return DASH;
    if (min < 60) return t('{n} menit', { n: Math.round(min) });
    const h = Math.floor(min / 60), m = Math.round(min % 60);
    if (h < 24) return m ? t('{h} j {m} m', { h, m }) : t('{h} jam', { h });
    const d = Math.floor(h / 24);
    return t('{d} hari {h} j', { d, h: h % 24 });
  }
  function ago(ms, now = Date.now()) {
    const m = minutesAgo(ms, now);
    if (m == null) return DASH;
    if (m < 1) return t('baru saja');
    if (m < 60) return t('{n} menit lalu', { n: m });
    if (m < 1440) return t('{n} jam lalu', { n: Math.floor(m / 60) });
    return t('{n} hari lalu', { n: Math.floor(m / 1440) });
  }

  // ---------- Status node ----------
  function nodeStatus(node, now = Date.now()) {
    const th = thresholds();
    if (!node || node.lastSeenAt == null) return { key: 'nodata', label: t('Belum ada data'), late: null };
    const m = minutesAgo(node.lastSeenAt, now);
    if (m > th.staleAfterMinutes) return { key: 'late', label: t('Terlambat {d}', { d: duration(m) }), late: m };
    return { key: 'ok', label: t('Tepat waktu'), late: 0 };
  }
  /**
   * Penjaga posisi dari MPU: bandingkan kemiringan terbaru dengan acuan saat pemasangan.
   * moved = true bila bergeser ≥ placement.moveDeg, atau firmware/gateway menandai `latest.tilt.moved`.
   */
  function placementCheck(node) {
    const l = node && node.latest, base = node && node.calibration && node.calibration.tiltBaseline;
    if (!l || !l.tilt || !base || base.pitchDeg == null) return { known: false, moved: false, devDeg: null };
    const dev = Math.max(Math.abs(l.tilt.pitchDeg - base.pitchDeg), Math.abs(l.tilt.rollDeg - base.rollDeg));
    const lim = (MT.config.placement && MT.config.placement.moveDeg) || 10;
    return { known: true, moved: l.tilt.moved === true || dev >= lim, devDeg: dev };
  }
  // ---------- Longsor (status dari alat) ----------
  /** Kondisi tanah digital: teks "Basah"/"Kering" diterjemahkan; null bila tak ada data. */
  function soilState(r) {
    const s = r && r.soil ? r.soil.state : null;
    return s === 'basah' ? t('Basah') : s === 'kering' ? t('Kering') : null;
  }
  /** Indikator tanah (badge) Basah = biru, Kering = abu; "--" bila tak ada. */
  function soilBadge(r) {
    const s = r && r.soil ? r.soil.state : null;
    return s ? `<span class="soil-badge soil-${s}">${icon('droplet')}${esc(soilState(r))}</span>` : DASH;
  }
  /** Alasan status longsor (dari alat) dalam bahasa aktif. */
  function lsReasons(r) { return r && r.landslide ? r.landslide.reasons.map(x => t(x.id, x.values)).join(' · ') : ''; }
  // ---------- Indeks gabungan (semua bahaya) ----------
  /**
   * Indeks gabungan satu bacaan = bahaya TERBURUK (bukan rata-rata, agar satu bahaya Awas tidak tertutup bahaya lain).
   * Skor tiap bahaya = max(indeks, batas bawah pita levelnya); longsor tanpa angka memakai batas bawah pita levelnya
   * (Normal 0 · Waspada/Siaga/Awas = ambang aplikasi). Level gabungan = level tertinggi.
   * @returns {{ v:number, level:string, top:string, active:string[], scores:object }|null}
   */
  function overall(r) {
    if (!r || !r.levels) return null;
    const L = thresholds().levels, floor = { normal: 0, waspada: L.waspada, siaga: L.siaga, awas: L.awas };
    let best = null;
    const scores = {}, active = [];
    for (const h of HAZARDS) {
      const lv = r.levels[h.key];
      if (!lv) continue;
      const idx = r.indices ? r.indices[h.key] : null;
      const v = Math.max(isNil(idx) ? 0 : idx, floor[lv]);
      scores[h.key] = { v, lv, numeric: !isNil(idx) };
      if (levelRank(lv) >= 1) active.push(h.key);
      if (!best || levelRank(lv) > levelRank(best.level) || (lv === best.level && v > best.v)) best = { v, level: lv, top: h.key };
    }
    if (!best) return null;
    active.sort((a, b) => levelRank(scores[b].lv) - levelRank(scores[a].lv) || scores[b].v - scores[a].v);
    return { v: Math.round(best.v), level: best.level, top: best.top, active, scores };
  }
  /** Kartu indeks gabungan (Ringkasan & Detail node). `where` = HTML tambahan di kaki kartu. */
  function overallCard(r, where = '') {
    const o = overall(r);
    if (!o) return `<article class="card hz-card overall-card"><div class="hz-top"><div class="hz-name"><span class="ico-box">${icon('shield')}</span>${t('Indeks gabungan')}</div>${badge(null)}</div><div class="hz-foot">${t('Belum ada data node.')}</div></article>`;
    const Lv = LEVELS[o.level];
    const chips = HAZARDS.filter(h => o.scores[h.key]).map(h => {
      const s = o.scores[h.key];
      return `<span class="ov-chip" title="${esc(h.label)}">${icon(h.icon)}<span>${esc(h.short)}</span>${badge(s.lv, s.numeric ? s.v : null)}</span>`;
    }).join('');
    const msg = o.active.length > 1
      ? t('{n} bahaya sekaligus di atas Normal: {list}', { n: o.active.length, list: o.active.map(k => HAZARD[k].short).join(', ') })
      : o.active.length ? t('Bahaya utama: {h}', { h: HAZARD[o.top].label }) : t('Semua bahaya Normal');
    return `<article class="card hz-card overall-card" style="--hz:${Lv.strong};--hz-bg:${Lv.bg};--hz-fg:${Lv.fg}">
        <div class="hz-top"><div class="hz-name"><span class="ico-box">${icon('shield')}</span>${t('Indeks gabungan')}</div>${badge(o.level, null)}</div>
        <div class="ov-main">
          <div class="ov-num">
            <div class="hz-val"><span class="big">${o.v}</span><span class="of">/ 100</span></div>
            <div class="bar" role="img" aria-label="${esc(t('Indeks gabungan {v} dari 100, {level}', { v: o.v, level: Lv.label }))}"><span style="width:${Math.max(2, o.v)}%;--c:${Lv.strong}"></span><i class="bar-ticks"></i></div>
          </div>
          <div class="ov-chips">${chips}</div>
        </div>
        <div class="hz-foot"><b>${esc(msg)}</b>${where ? ' · ' + where : ''}<br><span class="faint">${t('Diambil dari bahaya terburuk, bukan rata-rata. Longsor memakai batas bawah pita levelnya.')}</span></div>
      </article>`;
  }

  // ---------- Rekomendasi tindakan (AI / templat) ----------
  /**
   * Pilih rekomendasi yang ditampilkan untuk kondisi `levels`.
   * Rekomendasi AI dipakai hanya bila dibuat untuk situasi yang SAMA (key sama); selain itu templat dari Panduan warga.
   * @param {object|null} levels  level per bahaya (null → pakai level di dokumen)
   * @param {object|null} doc     recommendations/{ID}
   * @param {object} [o]          { id, reason }
   */
  function recoView(levels, doc, o = {}) {
    const R = MT.reco;
    if (!R) return null;
    const lv = levels || (doc && doc.levels) || null;
    if (!lv) return null;
    const key = R.key(lv);
    if (!key) return { aman: true };
    const worstLv = R.worst(lv);
    if (doc && doc.source === 'ai' && doc.key === key) {
      return { source: 'ai', worst: worstLv, judul: doc.judul, warga: doc.warga || [], petugas: doc.petugas || [], alasan: doc.alasan || '', at: doc.at, model: doc.model };
    }
    const tpl = R.template(lv, MT.store ? MT.store.guide() : MT.guideDefault, { id: o.id || (doc && doc.id) || '', reason: o.reason || (doc && doc.reason) || '' });
    if (!tpl) return { aman: true };
    const tr = (x) => t(x.id, x.values);
    return { source: 'template', worst: worstLv, judul: tr(tpl.judul), warga: tpl.warga.map(tr), petugas: tpl.petugas.map(tr), alasan: tpl.alasan ? tr(tpl.alasan) : '', pending: !!doc && (doc.source === 'pending' || doc.key !== key) };
  }
  /** Kartu rekomendasi. audience: 'all' (petugas + warga) | 'warga'. */
  function recoCard(v, audience = 'all', where = '') {
    if (!v) return '';
    if (v.aman) {
      return `<article class="card reco-card reco-aman"><div class="reco-head"><span class="ico-box">${icon('check')}</span><div><b>${t('Rekomendasi')}</b><span class="faint">${t('Kondisi aman — tidak ada tindakan khusus.')}</span></div></div></article>`;
    }
    const L = LEVELS[v.worst] || LEVELS.normal;
    const list = (arr) => `<ol class="reco-list">${arr.map(x => `<li>${esc(x)}</li>`).join('')}</ol>`;
    const col = (title, ic, arr) => `<div class="reco-col"><h4>${icon(ic)}${title}</h4>${list(arr)}</div>`;
    const cols = audience === 'warga'
      ? col(t('Yang harus Anda lakukan'), 'user', v.warga)
      : col(t('Untuk warga'), 'user', v.warga) + col(t('Untuk petugas'), 'shield', v.petugas);
    const src = v.source === 'ai'
      ? `${icon('sparkle')}${t('Disusun AI · {time} WIB', { time: v.at ? time(v.at) : DASH })}${MT.i18n && MT.i18n.lang() !== 'id' ? ' · ' + t('teks AI dalam Bahasa Indonesia') : ''}`
      : `${icon('book')}${v.pending ? t('Rekomendasi bawaan · rekomendasi AI sedang disiapkan') : t('Rekomendasi bawaan')}`;
    return `<article class="card reco-card" style="--hz:${L.strong};--hz-bg:${L.bg};--hz-fg:${L.fg}">
        <div class="reco-head"><span class="ico-box">${icon('sparkle')}</span><div><b>${t('Rekomendasi')}</b><span class="reco-title">${esc(v.judul)}</span></div>${badge(v.worst)}</div>
        <div class="reco-cols${audience === 'warga' ? ' one' : ''}">${cols}</div>
        ${v.alasan ? `<p class="reco-why"><b>${t('Alasan')}:</b> ${esc(v.alasan)}</p>` : ''}
        <div class="reco-foot">${src}${where ? ' · ' + where : ''} · <a href="ai.html">${t('Cara kerja AI')}</a><br><span>${t('Saran otomatis — utamakan arahan petugas dan kondisi di lapangan.')}</span></div>
      </article>`;
  }

  // ---------- Kesiapsiagaan harian ----------
  /** Warna kesiapsiagaan memakai palet level: rendah → Normal, sedang → Waspada, tinggi → Siaga. */
  const READY_LV = { rendah: 'normal', sedang: 'waspada', tinggi: 'siaga' };
  const READY_LABEL = { get rendah() { return t('Rendah'); }, get sedang() { return t('Sedang'); }, get tinggi() { return t('Tinggi'); } };
  function readyLevel(lv) { return lv ? { key: lv, label: READY_LABEL[lv], lv: READY_LV[lv], L: LEVELS[READY_LV[lv]] } : null; }
  function readyBadge(lv, cls = '') {
    const R = readyLevel(lv);
    return R ? `<span class="badge lv-${R.lv} ${cls}">${R.label}</span>` : `<span class="badge lv-none ${cls}">${t('Data belum cukup')}</span>`;
  }
  /** Alasan kesiapsiagaan dalam bahasa aktif (array teks). */
  function readyReasons(rd) { return rd ? rd.reasons.map(x => t(x.id, x.values)) : []; }
  /** Isi kartu kesiapsiagaan (alasan, angka ringkas, strip per hari). Dipakai Ringkasan & Detail node. */
  function readyBody(rd) {
    if (!rd) return '';
    const R = MT.config.readiness, N = rd.days.length;
    const why = readyReasons(rd).map(x => `<li>${esc(x)}</li>`).join('');
    const stat = (v, unit, k) => `<div class="stat"><span class="v">${v}${unit ? `<small>${unit}</small>` : ''}</span><span class="k">${k}</span></div>`;
    const maxRain = Math.max(R.apiSedang, ...rd.days.map(d => d.rain || 0));
    const days = rd.days.slice().reverse().map(d => {
      const wet = d.wet === true;
      const soil = d.wet === null ? (d.soilN ? t('data kurang') : DASH) : d.wet ? t('Basah {p}%', { p: Math.round(d.wetFrac * 100) }) : t('Kering');
      const h = d.rain == null ? 0 : Math.max(4, Math.round(d.rain / maxRain * 100));
      return `<div class="ready-day${wet ? ' wet' : ''}${d.n ? '' : ' empty'}" title="${esc(t('24 jam s.d. {time} · data {c}% · Basah {p}%', { time: dateShort(d.end) + ' ' + time(d.end), c: Math.round(d.cover * 100), p: d.wetFrac == null ? DASH : Math.round(d.wetFrac * 100) }))}">
          <span class="faint">${d.k === 0 ? t('24 jam terakhir') : esc(dateShort(d.end - 12 * 3600000))}</span>
          <span class="rb" aria-hidden="true">${d.rain == null ? '' : `<i style="height:${h}%"></i>`}</span>
          <b>${d.rain == null ? DASH : num(d.rain, 0, 'mm')}</b>
          <span>${soil}</span>
        </div>`;
    }).join('');
    return `<ul class="ready-reasons">${why}</ul>
      <div class="stat-row">
        ${stat(num(rd.api, 0), 'mm', t('Hujan anteseden {n} hari (bobot hujan lama makin kecil)', { n: N }))}
        ${stat(num(rd.sum, 0), 'mm', t('Total hujan {n} hari', { n: N }))}
        ${stat(rd.wetDays, t('hari'), t('Tanah basah berturut-turut'))}
        ${stat(rd.dryDays == null ? DASH : rd.dryDays, t('hari'), t('Hari tanpa hujan'))}
        ${rd.creep != null ? stat(num(rd.creep, 1), '°', t('Geser bertambah dalam {n} hari', { n: N })) : ''}
      </div>
      <div class="ready-days" style="grid-template-columns:repeat(${N},minmax(0,1fr))" role="img" aria-label="${esc(t('Hujan dan kondisi tanah per 24 jam, {n} hari terakhir', { n: N }))}">${days}</div>
      <p class="xs muted ready-note">${t('Bukan ramalan. Status ini membaca pola {n} hari terakhir dan terpisah dari status real-time. Riwayat lebih dari 3 hari dibaca dari sampel tiap {h} jam. Hari dihitung basah bila ≥ {w}% bacaan tanahnya Basah; hari dengan data kurang dari {c}% dilewati. Data tersedia {d} dari {n} hari.', { n: N, h: R.sampleEveryH, d: rd.dataDays, w: Math.round(R.wetDayFraction * 100), c: Math.round(R.minDayCoverage * 100) })}</p>`;
  }
  function gatewayStatus(gw, now = Date.now()) {
    if (!gw || gw.lastSeenAt == null) return { online: false, label: t('Gateway offline') };
    const m = minutesAgo(gw.lastSeenAt, now);
    const online = m <= MT.config.gatewayOfflineMinutes && gw.internet !== 'offline';
    const net = gw.internet === '4g' ? '4G' : gw.internet === 'wifi' ? t('WiFi') : t('Offline');
    return { online, net, label: online ? t('Gateway online · {net}', { net }) : t('Gateway offline'), minutes: m };
  }

  // ---------- HTML ----------
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function badge(level, value) {
    if (!level) return `<span class="badge lv-none">${DASH}</span>`;
    const L = LEVELS[level];
    const v = isNil(value) ? '' : `<b>${Math.round(value)}</b> `;
    return `<span class="badge lv-${level}">${v}${L.label}</span>`;
  }
  /** Catatan peringatan dalam bahasa aktif (noteMsg terstruktur bila ada, selain itu teks apa adanya). */
  function alertNote(a) { return a && a.noteMsg ? t(a.noteMsg.id, a.noteMsg.values) : (a && a.note ? t(a.note) : ''); }
  function virtualTag(node) { return node && node.isVirtual ? '<span class="tag tag-virtual" title="' + esc(t('Node data sintetis')) + '">' + esc(t('virtual')) + '</span>' : ''; }
  function icon(name, cls = '') { return `<svg class="ico ${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`; }
  function $(sel, root = document) { return root.querySelector(sel); }
  function $$(sel, root = document) { return Array.from(root.querySelectorAll(sel)); }
  function param(name) { return new URLSearchParams(location.search).get(name); }

  // ---------- Penyimpanan lokal (aman) ----------
  const ls = {
    get(k, def) { try { const v = localStorage.getItem(k); return v == null ? def : JSON.parse(v); } catch (e) { return def; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* abaikan */ } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* abaikan */ } }
  };

  // ---------- Toast ----------
  function toast(msg, kind = 'info') {
    let host = $('#toasts');
    if (!host) { host = document.createElement('div'); host.id = 'toasts'; host.setAttribute('role', 'status'); host.setAttribute('aria-live', 'polite'); document.body.appendChild(host); }
    const t = document.createElement('div');
    t.className = 'toast toast-' + kind;
    t.innerHTML = icon(kind === 'error' ? 'alert' : 'check') + `<span>${esc(msg)}</span>`;
    host.appendChild(t);
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, 3200);
  }

  // ---------- Pemuat skrip CDN ----------
  const loaded = {};
  function loadScript(src) {
    if (!loaded[src]) loaded[src] = new Promise((res, rej) => {
      const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error(t('Gagal memuat {src}', { src })));
      document.head.appendChild(s);
    });
    return loaded[src];
  }

  // Rata-rata per jam (untuk grafik 72 jam)
  function hourly(list, pick) {
    const out = [];
    let bucket = null, sum = 0, n = 0;
    for (const r of list) {
      const b = Math.floor(r.ts / 3600000) * 3600000;
      if (bucket !== null && b !== bucket) { out.push({ ts: bucket, v: n ? sum / n : null }); sum = 0; n = 0; }
      bucket = b;
      const v = pick(r);
      if (!isNil(v)) { sum += v; n++; }
    }
    if (bucket !== null) out.push({ ts: bucket, v: n ? sum / n : null });
    return out;
  }

  MT.u = {
    HAZARDS, HAZARD, LEVELS, LEVEL_ORDER, IDW_STEPS, NODE_TYPE, DASH,
    levelOf, levelRank, idwColor, levelRanges, thresholds,
    num, signed, isNil, time, date, dateShort, dateTime, dayTime, iso, toInput, fromInput, minutesAgo, ago, duration, wib,
    nodeStatus, gatewayStatus, placementCheck, soilState, soilBadge, lsReasons, overall, overallCard, recoView, recoCard, readyLevel, readyBadge, readyReasons, readyBody, esc, badge, virtualTag, alertNote, icon, $, $$, param, ls, toast, loadScript, hourly
  };
})(window.MT);
