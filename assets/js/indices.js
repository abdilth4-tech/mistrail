/*
 * MISTRAIL — Pengolahan data alat (Realtime Database) menjadi indeks bahaya 0–100.
 *
 * Alat mengirim data sensor (tanah digital Basah/Kering, hujan, angin, gas MQ-2, api, banjir, barometer, geser).
 *  - Longsor : TIDAK dihitung di sini. Level + alasan diambil dari field `status` & `alasan` alat.
 *              tanah.t2 & tanah.t3 tidak dibaca.
 *  - Banjir  : level dari `banjir.status` alat bila ada; indeks 0–100 dari curah hujan tetap dihitung sebagai
 *              pembanding (kategori hujan harian BMKG 20/50/100/150 mm + intensitas 1 jam; tanah Basah memperbesar).
 *  - Cuaca   : angin kencang BMKG ≥ 25 knot (≈ 12,5 m/s), puting beliung ≈ 60 km/jam (≈ 17 m/s), dan hujan lebat.
 *  - Kebakaran: `api` (terkonfirmasi) → Awas; `api_terdeteksi` (menunggu konfirmasi 30 dtk) → minimal Waspada;
 *              selain itu kenaikan gas MQ-2 terhadap garis dasar dan kekeringan (hari tanpa hujan).
 *
 * Skala level memakai ambang aplikasi (bawaan Waspada 25 · Siaga 50 · Awas 75).
 * Bisa dipakai di browser (window.MT.idx) maupun Node.js (require) untuk pengujian.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else { root.MT = root.MT || {}; root.MT.idx = factory(); }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const H = 3600000, DAY = 24 * H;
  const LEVEL_ORDER = ['normal', 'waspada', 'siaga', 'awas'];
  const tm = (s) => s;   // penanda ekstraksi Lingui; teks alasan diterjemahkan di UI (MT.t(id, values))
  const isNum = (v) => typeof v === 'number' && isFinite(v);
  const ge = (v, lim) => isNum(v) && v >= lim;   // null/undefined TIDAK pernah dianggap 0
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const r1 = (v) => Math.round(v * 10) / 10;
  /** Interpolasi linear titik-titik [x, skor]. */
  function curve(pts, x) {
    if (x == null || isNaN(x)) return 0;
    if (x <= pts[0][0]) return pts[0][1];
    for (let i = 1; i < pts.length; i++) {
      if (x <= pts[i][0]) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; return y0 + (y1 - y0) * (x - x0) / (x1 - x0); }
    }
    return pts[pts.length - 1][1];
  }
  // Hujan 24 jam → skor (kategori BMKG: sedang 20, lebat 50, sangat lebat 100, ekstrem 150 mm/hari)
  const RAIN24 = [[0, 0], [20, 25], [50, 50], [100, 75], [150, 100]];
  // Hujan 1 jam → skor (estimasi awal; kalibrasi dengan kejadian lokal)
  const RAIN1H = [[0, 0], [10, 25], [20, 50], [40, 75], [60, 100]];
  // Hembusan angin (m/s) → skor (8 m/s ≈ Beaufort 5; 12,5 m/s = angin kencang BMKG; 17 m/s ≈ puting beliung)
  const GUST = [[0, 0], [8, 25], [12.5, 50], [17, 75], [25, 100]];
  // Rasio gas MQ-2 terhadap garis dasar → skor
  const GAS = [[1.2, 0], [1.5, 25], [2, 50], [3, 75], [4, 100]];

  /** Status teks alat (AMAN/NORMAL/WASPADA/SIAGA/AWAS/BAHAYA; banjir ≥ 70 cm dikirim "BANJIR"; huruf bebas) → kunci level; null bila tidak dikenal. */
  const STATUS = { aman: 'normal', normal: 'normal', waspada: 'waspada', siaga: 'siaga', awas: 'awas', bahaya: 'awas', banjir: 'awas' };
  function statusLevel(s) { return typeof s === 'string' ? STATUS[s.trim().toLowerCase()] || null : null; }
  /** tanah.t1.kondisi → 'basah' | 'kering' | null. */
  function soilState(k) { const v = typeof k === 'string' ? k.trim().toLowerCase() : ''; return v === 'basah' || v === 'kering' ? v : null; }
  const numOr = (v) => (isNum(v) ? v : null);
  const strOr = (v) => (typeof v === 'string' && v.trim() && !/^-+$/.test(v.trim()) ? v.trim() : null);   // "---" = kosong

  /**
   * Ubah satu catatan RTDB (terkini/riwayat) ke bentuk bacaan aplikasi.
   * Field yang tidak dikirim alat (mis. laju_miring_deg_jam, angin.arah_deg) menjadi null — tidak pernah 0.
   */
  function normalize(nodeId, d) {
    if (!d || d.waktu == null) return null;
    // Hanya tanah.t1 — t2/t3 sengaja tidak disentuh.
    const t1 = d.tanah && d.tanah.t1 ? d.tanah.t1 : null;
    const hj = d.hujan || {}, ag = d.angin || {}, gs = d.gas || {}, bj = d.banjir || null, bm = d.barometer || {};
    const lsLevel = statusLevel(d.status);
    return {
      nodeId, ts: d.waktu, receivedAt: d.waktu,
      rain: { mm10m: numOr(hj.mm_10mnt), mm1h: numOr(hj.mm_1jam), mm24h: numOr(hj.mm_24jam), category: strOr(hj.kategori) },
      soil: { state: t1 ? soilState(t1.kondisi) : null, label: t1 ? strOr(t1.kondisi) : null, mode: t1 ? strOr(t1.mode) : null },
      // Longsor: dari alat (status + alasan), tidak dihitung ulang.
      landslide: { level: lsLevel, reasons: strOr(d.alasan) ? [{ id: strOr(d.alasan), values: {} }] : [], status: strOr(d.status) },
      flood: bj ? { status: strOr(bj.status), level: statusLevel(bj.status), waterCm: numOr(bj.tinggi_air_cm) } : null,
      wind: { avgMs: numOr(ag.ms), gustMs: numOr(ag.maks_ms), dirDeg: numOr(ag.arah_deg), dirLabel: strOr(ag.arah) },
      gas: { raw: numOr(gs.raw), status: strOr(gs.status) },
      smoke: { mq2Rel: null },            // diisi saat garis dasar gas diketahui
      flame: { detected: d.api === true, pending: d.api_terdeteksi === true },
      vibration: !!d.getaran, obstacle: !!d.halangan, emergency: !!d.darurat,
      tilt: { pitchDeg: null, rollDeg: null, deltaDeg: numOr(d.geser_deg), rateDegH: numOr(d.laju_miring_deg_jam), slopeDeg: numOr(d.kemiringan_deg) },
      air: { tempC: numOr(bm.suhu_c), rhPct: numOr(bm.kelembapan_pct), pressureHpa: numOr(bm.tekanan_hpa), pressureTrend3h: null },
      lightning: { strikes10m: null, distanceKm: null },
      water: bj && isNum(bj.tinggi_air_cm) ? { levelCm: bj.tinggi_air_cm, rise10mCm: null } : null,
      device: { rssiDbm: numOr(d.rssi), snrDb: null, batteryV: null, solarCharging: null, uptimeS: numOr(d.uptime_s) },
      deviceStatus: strOr(d.status), deviceReason: strOr(d.alasan)
    };
  }

  /**
   * Hitung indeks bahaya non-longsor satu bacaan (longsor diambil dari status alat).
   * @param {object} r     bacaan hasil normalize()
   * @param {object} ctx   { daysNoRain, gasBase }
   */
  function compute(r, ctx = {}) {
    const mm24 = r.rain.mm24h || 0, mm1 = r.rain.mm1h || 0;

    // ---- Banjir bandang (pembanding status alat) ---- tanah Kering mengurangi limpasan; Basah / tak terbaca = penuh.
    const rainScore = Math.max(curve(RAIN24, mm24), curve(RAIN1H, mm1));
    const flood = rainScore * (r.soil.state === 'kering' ? 0.8 : 1);

    // ---- Cuaca ekstrem ----
    const gust = r.wind.gustMs != null ? r.wind.gustMs : r.wind.avgMs;
    const weather = Math.max(curve(GUST, gust), rainScore);

    // ---- Kebakaran hutan ----
    const ratio = ctx.gasBase && r.gas.raw != null && r.gas.status !== 'PEMANASAN' ? r.gas.raw / ctx.gasBase : null;
    const gasScore = ratio == null ? 0 : curve(GAS, ratio);
    const dryScore = ctx.daysNoRain == null ? 0 : curve([[0, 0], [7, 10], [14, 20], [30, 35]], ctx.daysNoRain);
    let fire = r.flame.detected ? 85 : Math.max(gasScore, dryScore);
    if (!r.flame.detected && gasScore >= 25 && dryScore >= 20) fire += 10;

    return {
      indices: { flood: r1(clamp(flood, 0, 100)), weather: r1(clamp(weather, 0, 100)), fire: r1(clamp(fire, 0, 100)) },
      parts: { gasRatio: ratio == null ? null : Math.round(ratio * 100) / 100, daysNoRain: ctx.daysNoRain ?? null }
    };
  }

  function levelIdx(v, L) { return v >= L.awas ? 3 : v >= L.siaga ? 2 : v >= L.waspada ? 1 : 0; }
  /** Level dengan histeresis 3 poin agar tidak berkedip di sekitar batas (sama seperti di node). */
  function levelHyst(v, prev, L) {
    const raw = levelIdx(v, L);
    if (prev == null || raw >= prev) return raw;
    return Math.max(raw, Math.min(prev, levelIdx(v + 3, L)));
  }

  /**
   * Proses deret bacaan terurut waktu: level longsor & banjir dari alat, indeks bahaya lain (histeresis),
   * dan peringatan perubahan level.
   * @param {object[]} list     bacaan normalize() terurut naik
   * @param {object}   o        { thresholds, rain24At(ts)→mm|null, gasBase }
   */
  function process(list, o) {
    const L = o.thresholds.levels, prev = {}, alerts = [];
    const push = (r, hz, from, to, value, siren) => alerts.push({
      id: r.nodeId + '-' + hz + '-' + r.ts, ts: r.ts, nodeId: r.nodeId, hazard: hz,
      fromLevel: LEVEL_ORDER[from], toLevel: LEVEL_ORDER[to], value, sirenTriggered: siren
    });
    for (let i = 0; i < list.length; i++) {
      const r = list[i];
      r.levels = {};

      // ---- Longsor: status alat apa adanya ----
      const ls = r.landslide && r.landslide.level ? LEVEL_ORDER.indexOf(r.landslide.level) : null;
      if (ls != null && prev.landslide != null && ls !== prev.landslide) push(r, 'landslide', prev.landslide, ls, null, ls === 3);
      if (ls != null) prev.landslide = ls;
      r.levels.landslide = ls != null ? LEVEL_ORDER[ls] : null;

      // ---- Banjir, cuaca, kebakaran ----
      const at = (k) => o.rain24At(r.ts - k * DAY);
      let daysNoRain = null;
      for (let k = 0; k <= 30; k++) {
        const v = k === 0 ? r.rain.mm24h : at(k);
        if (v == null) break;
        if (v > 0.5) { daysNoRain = k; break; }
        daysNoRain = k + 1;
      }
      const c = compute(r, { daysNoRain, gasBase: o.gasBase });
      r.indices = Object.assign({ landslide: null }, c.indices);
      r.calc = c.parts;
      r.smoke.mq2Rel = c.parts.gasRatio;
      for (const hz of Object.keys(c.indices)) {
        let lv = levelHyst(c.indices[hz], prev[hz], L);
        if (hz === 'flood' && r.flood && r.flood.level) lv = LEVEL_ORDER.indexOf(r.flood.level);   // status alat = acuan utama
        if (hz === 'fire') lv = r.flame.detected ? 3 : r.flame.pending ? Math.max(lv, 1) : lv;
        const siren = hz === 'fire' ? r.flame.detected : hz === 'flood' && r.flood && r.flood.level ? lv === 3 : c.indices[hz] >= o.thresholds.sirenIndex;
        if (prev[hz] != null && lv !== prev[hz]) push(r, hz, prev[hz], lv, c.indices[hz], siren);
        prev[hz] = lv;
        r.levels[hz] = LEVEL_ORDER[lv];
      }
    }
    return alerts;
  }

  const READY_ORDER = ['rendah', 'sedang', 'tinggi'];   // eslint-disable-line mistrail/no-untranslated -- kunci level internal, bukan teks tampilan
  /**
   * Kesiapsiagaan harian: pola beberapa hari terakhir (hujan anteseden, tanah basah berhari-hari, geser merayap,
   * kering beruntun). Bukan ramalan — status terpisah dari status real-time. Aturan & ambang: MT.config.readiness.
   * Hari ke-k = jendela 24 jam (now − (k+1)·24 j, now − k·24 j]; k = 0 adalah 24 jam terakhir.
   * Hari basah: cakupan data ≥ minDayCoverage (slot sampleEveryH jam yang berisi bacaan tanah) DAN
   * ≥ wetDayFraction bacaan tanah hari itu "Basah". Hari dengan data terlalu sedikit (wet = null) dilewati:
   * tidak dihitung basah maupun kering dan tidak memutus hitungan berturut-turut.
   * @param {object[]} list  bacaan normalize() beberapa hari (boleh jarang/berlubang, urutan bebas)
   * @param {number}   now   waktu acuan (ms)
   * @param {object}   R     MT.config.readiness
   * @param {object}   [o]   { daysNoRain }
   */
  function readiness(list, now, R, o = {}) {
    const N = R.days, SLOT = R.sampleEveryH * H, SLOTS = Math.round(DAY / SLOT);
    const days = Array.from({ length: N }, (_, k) => ({ k, end: now - k * DAY, rain: null, n: 0, soilN: 0, wetN: 0, wetFrac: null, cover: 0, wet: null, _s: new Set() }));
    let gNow = null, gNowTs = -Infinity, gMin = null, gFirstTs = Infinity;
    for (const r of list) {
      if (!r) continue;
      const k = Math.floor((now - r.ts) / DAY);
      if (r.ts > now || k >= N || k < 0) continue;
      const d = days[k];
      d.n++;
      const st = r.soil && r.soil.state;
      if (st) {
        d.soilN++;
        if (st === 'basah') d.wetN++;
        d._s.add(Math.min(SLOTS - 1, Math.floor((d.end - r.ts) / SLOT)));
      }
      const g = r.tilt && r.tilt.deltaDeg;
      if (isNum(g)) {
        if (r.ts > gNowTs) { gNowTs = r.ts; gNow = g; }
        if (gMin == null || g < gMin) gMin = g;
        if (r.ts < gFirstTs) gFirstTs = r.ts;
      }
      // Hujan hari ke-k = hujan 24 jam yang terbaca paling dekat (±3 jam) dengan akhir jendela hari itu.
      for (const dd of days) {
        const dist = Math.abs(r.ts - dd.end);
        if (isNum(r.rain.mm24h) && dist <= 3 * H && (dd._d == null || dist < dd._d)) { dd._d = dist; dd.rain = r.rain.mm24h; }
      }
    }
    for (const d of days) {
      d.cover = Math.round(d._s.size / SLOTS * 100) / 100;
      d.wetFrac = d.soilN ? Math.round(d.wetN / d.soilN * 100) / 100 : null;
      d.wet = d.cover >= R.minDayCoverage ? d.wetFrac >= R.wetDayFraction : null;
      delete d._s; delete d._d;
    }

    const dataDays = days.filter(d => d.n > 0).length;
    const rainDays = days.filter(d => d.rain != null);
    const api = rainDays.length ? r1(rainDays.reduce((s, d) => s + Math.pow(R.decay, d.k) * d.rain, 0)) : null;
    const sum = rainDays.length ? r1(rainDays.reduce((s, d) => s + d.rain, 0)) : null;
    let wetDays = 0;
    for (const d of days) { if (d.wet === null) continue; if (d.wet) wetDays++; else break; }
    // Geser merayap = geser terbaru − geser terendah; hanya bila data geser mencakup ≥ 1 hari.
    const creep = gNow != null && gNowTs - gFirstTs >= DAY ? r1(Math.max(0, gNow - gMin)) : null;
    const dryDays = isNum(o.daysNoRain) ? o.daysNoRain : null;

    const factors = [];
    const F = (hazard, v, sedang, tinggi, id, values) => {
      if (!ge(v, sedang)) return;
      factors.push({ hazard, level: ge(v, tinggi) ? 'tinggi' : 'sedang', id, values });   // eslint-disable-line mistrail/no-untranslated -- kunci level internal, bukan teks tampilan
    };
    F('landslide', api, R.apiSedang, R.apiTinggi, tm('Hujan beberapa hari terakhir: indeks anteseden {api} mm (total {sum} mm dalam {n} hari)'), { api, sum, n: N });
    F('landslide', wetDays, R.wetDaysSedang, R.wetDaysTinggi, tm('Tanah basah {n} hari berturut-turut'), { n: wetDays });
    F('landslide', creep, R.creepSedang, R.creepTinggi, tm('Geser bertambah pelan {d}° dalam {n} hari'), { d: creep, n: N });
    F('fire', dryDays, R.dryDaysSedang, R.dryDaysTinggi, tm('{n} hari tanpa hujan'), { n: dryDays });

    let level;
    const partial = dataDays < R.minDays;
    if (factors.some(f => f.level === 'tinggi') || factors.filter(f => f.hazard === 'landslide').length >= 2) level = 'tinggi';
    else if (factors.length) level = 'sedang';   // eslint-disable-line mistrail/no-untranslated -- kunci level internal, bukan teks tampilan
    else level = partial ? null : 'rendah';
    const reasons = factors.length ? factors.map(f => ({ id: f.id, values: f.values }))
      : partial ? [{ id: tm('Riwayat baru {n} hari; butuh minimal {m} hari'), values: { n: dataDays, m: R.minDays } }]
        : [{ id: tm('Tidak ada pola berbahaya dalam {n} hari terakhir'), values: { n: N } }];
    return { level, partial, reasons, factors, dataDays, api, sum, wetDays, creep, dryDays, days };
  }

  /** Median gas MQ-2 di luar masa pemanasan sebagai garis dasar udara bersih. */
  function gasBaseline(list) {
    const v = list.filter(r => r.gas.raw != null && r.gas.status !== 'PEMANASAN').map(r => r.gas.raw).sort((a, b) => a - b);
    return v.length ? v[Math.floor(v.length / 2)] : null;
  }

  // ---- Kunci push Firebase ↔ waktu (kunci push diawali 8 karakter cap waktu ms) ----
  const PUSH = '-0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz';
  function pushKeyAt(ms) {
    let s = '';
    for (let i = 0; i < 8; i++) { s = PUSH.charAt(ms % 64) + s; ms = Math.floor(ms / 64); }
    return s;
  }
  function pushKeyTime(key) { let ms = 0; for (let i = 0; i < 8; i++) ms = ms * 64 + PUSH.indexOf(key.charAt(i)); return ms; }

  return { normalize, compute, process, statusLevel, soilState, gasBaseline, readiness, READY_ORDER, pushKeyAt, pushKeyTime };
});
