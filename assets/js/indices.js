/*
 * MISTRAIL — Pengolahan data alat (Realtime Database) menjadi indeks bahaya 0–100.
 *
 * Alat mengirim data mentah (1 sensor kelembapan tanah, hujan, angin, gas MQ-2, api, getaran) tanpa indeks,
 * jadi status dihitung di sini.
 *  - Longsor : aturan 1 sensor (tanah.t1) — lihat MT.config.landslide. Menghasilkan LEVEL + alasan, bukan angka.
 *              tanah.t2 & tanah.t3 ada di data tetapi sensornya tidak terpasang (nilai acak): TIDAK dibaca.
 *  - Banjir  : kategori hujan harian BMKG (20/50/100/150 mm) + intensitas 1 jam, diperbesar bila tanah jenuh
 *              (limpasan naik). Ambang 1 jam adalah ESTIMASI awal dan perlu dikalibrasi untuk DAS setempat.
 *  - Cuaca   : angin kencang BMKG ≥ 25 knot (≈ 12,5 m/s), puting beliung ≈ 60 km/jam (≈ 17 m/s), dan hujan lebat.
 *  - Kebakaran: sensor api (langsung Awas), kenaikan gas MQ-2 terhadap garis dasar, dan kekeringan
 *              (hari tanpa hujan, gagasan dasar Keetch-Byram: bahaya naik tiap hari tanpa hujan).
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

  /** Ubah satu catatan RTDB (terkini/riwayat) ke bentuk bacaan aplikasi. */
  function normalize(nodeId, d) {
    if (!d || d.waktu == null) return null;
    // Hanya tanah.t1 — t2/t3 sengaja tidak disentuh (sensornya tidak terpasang, nilainya acak).
    const t1 = d.tanah && d.tanah.t1 ? d.tanah.t1 : null;
    const hj = d.hujan || {}, ag = d.angin || {}, gs = d.gas || {};
    return {
      nodeId, ts: d.waktu, receivedAt: d.waktu,
      rain: { mm10m: hj.mm_10mnt ?? null, mm1h: hj.mm_1jam ?? null, mm24h: hj.mm_24jam ?? null, category: hj.kategori || null },
      soil: { pct: t1 && isNum(t1.persen) ? t1.persen : null, raw: t1 && isNum(t1.raw) ? t1.raw : null, category: null },
      soilRate: null,                     // laju kenaikan 30 mnt, diisi process()
      landslide: null,                    // { level, reasons, held }, diisi process()
      wind: { avgMs: ag.ms ?? null, gustMs: ag.maks_ms ?? null, dirDeg: ag.arah_deg ?? null, dirLabel: ag.arah || null },
      gas: { raw: gs.raw ?? null, status: gs.status || null },
      smoke: { mq2Rel: null },            // diisi saat garis dasar gas diketahui
      flame: { detected: !!d.api },
      vibration: !!d.getaran, obstacle: !!d.halangan, emergency: !!d.darurat,
      // Sensor yang tidak dipasang di alat ini (dibiarkan kosong agar halaman tetap aman)
      tilt: { pitchDeg: null, rollDeg: null, deltaDeg: isNum(d.geser_deg) ? d.geser_deg : null },   // g = geser_deg
      air: { tempC: null, rhPct: null, pressureHpa: null, pressureTrend3h: null },
      lightning: { strikes10m: null, distanceKm: null },
      water: null,
      device: { rssiDbm: d.rssi ?? null, snrDb: null, batteryV: null, solarCharging: null, uptimeS: d.uptime_s ?? null },
      deviceStatus: d.status || null, deviceReason: d.alasan || null
    };
  }

  /** Kategori tanah dari t1 (%): Kering | Lembap | Basah | Jenuh; null bila tidak ada data. */
  function soilCategory(t, C) {
    if (!isNum(t)) return null;
    return t >= C.soilSaturated ? tm('Jenuh') : t >= C.soilWet ? tm('Basah') : t >= C.soilDry ? tm('Lembap') : tm('Kering');
  }

  /**
   * Status longsor 1 sensor (aturan di MT.config.landslide). Tanpa histeresis — lihat process() untuk masa tahan.
   * @param {{t:number|null,h1:number|null,h24:number|null,g:number|null,laju:number|null}} x
   * @returns {{ level:'normal'|'waspada'|'siaga'|'awas', reasons:{id:string,values:object}[] }}
   */
  function landslideStatus(x, C) {
    const { t, h1, h24, g, laju } = x;
    const hujanWaspada = ge(h1, C.rain1hWaspada) || ge(h24, C.rain24hWaspada);
    const hujanAwas = ge(h1, C.rain1hAwas) || ge(h24, C.rain24hAwas);
    const naikCepat = ge(laju, C.riseFast);
    const jenuh = ge(t, C.soilSaturated), basah = ge(t, C.soilWet);
    const R = (id, values = {}) => ({ id, values });
    const out = (level, reasons) => ({ level, reasons });

    let reasons = [];
    if (ge(g, C.shiftAwas)) reasons.push(R(tm('Pergeseran {g}° (≥ {lim}°)'), { g: r1(g), lim: C.shiftAwas }));
    if (jenuh && hujanAwas) reasons.push(R(tm('Tanah jenuh {t}% + hujan sangat lebat'), { t: r1(t) }));
    if (reasons.length) return out('awas', reasons);

    if (ge(g, C.shiftSiaga)) reasons.push(R(tm('Pergeseran {g}° (≥ {lim}°)'), { g: r1(g), lim: C.shiftSiaga }));
    if (jenuh && hujanWaspada) reasons.push(R(tm('Tanah jenuh {t}% + hujan lebat'), { t: r1(t) }));
    if (basah && naikCepat && hujanWaspada) reasons.push(R(tm('Tanah basah, kelembapan naik cepat +{d}%/30 mnt + hujan lebat'), { d: r1(laju) }));
    if (reasons.length) return out('siaga', reasons);

    if (basah) reasons.push(jenuh ? R(tm('Tanah jenuh {t}%'), { t: r1(t) }) : R(tm('Tanah basah {t}%'), { t: r1(t) }));
    if (hujanWaspada) reasons.push(ge(h1, C.rain1hWaspada) ? R(tm('Hujan lebat {v} mm/jam'), { v: r1(h1) }) : R(tm('Hujan lebat {v} mm/24 jam'), { v: r1(h24) }));
    if (naikCepat) reasons.push(R(tm('Kelembapan naik cepat +{d}%/30 mnt'), { d: r1(laju) }));
    if (reasons.length) return out('waspada', reasons);

    if (!isNum(t)) reasons.push(R(tm('Data sensor tanah tidak tersedia')));
    else reasons.push(R(tm('Tidak ada pemicu longsor')));
    return out('normal', reasons);
  }

  /**
   * Hitung indeks bahaya non-longsor satu bacaan (longsor memakai landslideStatus()).
   * @param {object} r     bacaan hasil normalize()
   * @param {object} ctx   { daysNoRain, gasBase }
   */
  function compute(r, ctx = {}) {
    const t = r.soil.pct;
    const mm24 = r.rain.mm24h || 0, mm1 = r.rain.mm1h || 0;

    // ---- Banjir bandang ---- (tanah tak terbaca → anggap jenuh: lebih aman untuk peringatan)
    const rainScore = Math.max(curve(RAIN24, mm24), curve(RAIN1H, mm1));
    const flood = rainScore * (0.7 + 0.3 * (isNum(t) ? clamp(t, 0, 100) / 100 : 1));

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

  /** Laju kenaikan t1 (poin %) dalam jendela laju: bacaan terdekat ke (ts − jendela) dalam toleransi; null bila tak ada. */
  function soilRateAt(list, i, C) {
    const r = list[i];
    if (!isNum(r.soil.pct)) return null;
    const target = r.ts - C.riseWindowMin * 60000, tol = C.riseToleranceMin * 60000;
    let best = null, bd = Infinity;
    for (let k = i - 1; k >= 0; k--) {
      const q = list[k];
      if (q.ts < target - tol) break;
      const d = Math.abs(q.ts - target);
      if (d <= tol && d < bd && isNum(q.soil.pct)) { bd = d; best = q; }
    }
    return best ? r1(r.soil.pct - best.soil.pct) : null;
  }

  function levelIdx(v, L) { return v >= L.awas ? 3 : v >= L.siaga ? 2 : v >= L.waspada ? 1 : 0; }
  /** Level dengan histeresis 3 poin agar tidak berkedip di sekitar batas (sama seperti di node). */
  function levelHyst(v, prev, L) {
    const raw = levelIdx(v, L);
    if (prev == null || raw >= prev) return raw;
    return Math.max(raw, Math.min(prev, levelIdx(v + 3, L)));
  }

  /**
   * Proses deret bacaan terurut waktu: status longsor (1 sensor + masa tahan), indeks bahaya lain (histeresis),
   * dan peringatan perubahan level.
   * @param {object[]} list     bacaan normalize() terurut naik
   * @param {object}   o        { thresholds, landslide: MT.config.landslide, rain24At(ts)→mm|null, gasBase }
   */
  function process(list, o) {
    const L = o.thresholds.levels, C = o.landslide, prev = {}, alerts = [];
    if (!C) throw new Error('konfigurasi landslide wajib diisi');
    let lsShown = null, lsReasons = null, lsDownSince = null;
    const push = (r, hz, from, to, value, siren) => alerts.push({
      id: r.nodeId + '-' + hz + '-' + r.ts, ts: r.ts, nodeId: r.nodeId, hazard: hz,
      fromLevel: LEVEL_ORDER[from], toLevel: LEVEL_ORDER[to], value, sirenTriggered: siren
    });
    for (let i = 0; i < list.length; i++) {
      const r = list[i];
      r.levels = {};

      // ---- Longsor ----
      r.soil.category = soilCategory(r.soil.pct, C);
      r.soilRate = soilRateAt(list, i, C);
      const st = landslideStatus({ t: r.soil.pct, h1: r.rain.mm1h, h24: r.rain.mm24h, g: r.tilt.deltaDeg, laju: r.soilRate }, C);
      const raw = LEVEL_ORDER.indexOf(st.level);
      let held = false;
      if (lsShown == null || raw >= lsShown) { lsDownSince = null; lsReasons = st.reasons; if (lsShown != null && raw !== lsShown) push(r, 'landslide', lsShown, raw, null, raw === 3); lsShown = raw; }
      else {
        // Kondisi melemah: status baru turun setelah bertahan lemah selama holdMin menit.
        if (lsDownSince == null) lsDownSince = r.ts;
        if (r.ts - lsDownSince >= C.holdMin * 60000) { push(r, 'landslide', lsShown, raw, null, false); lsShown = raw; lsReasons = st.reasons; lsDownSince = null; }
        else held = true;
      }
      r.levels.landslide = LEVEL_ORDER[lsShown];
      r.landslide = { level: LEVEL_ORDER[lsShown], reasons: held ? lsReasons : st.reasons, held, current: st.level, heldUntil: held ? lsDownSince + C.holdMin * 60000 : null };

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
        const lv = levelHyst(c.indices[hz], prev[hz], L);
        if (prev[hz] != null && lv !== prev[hz]) push(r, hz, prev[hz], lv, c.indices[hz], c.indices[hz] >= o.thresholds.sirenIndex || (hz === 'fire' && r.flame.detected));
        prev[hz] = lv;
        r.levels[hz] = LEVEL_ORDER[lv];
      }
    }
    return alerts;
  }

  const READY_ORDER = ['rendah', 'sedang', 'tinggi'];   // eslint-disable-line mistrail/no-untranslated -- kunci level internal, bukan teks tampilan
  /**
   * Kesiapsiagaan harian: pola beberapa hari terakhir (hujan anteseden, tanah tidak sempat kering, geser merayap,
   * kering beruntun). Bukan ramalan — status terpisah dari status real-time. Aturan & ambang: MT.config.readiness.
   * Hari ke-k = jendela 24 jam (now − (k+1)·24 j, now − k·24 j]; k = 0 adalah 24 jam terakhir.
   * @param {object[]} list  bacaan normalize() beberapa hari (boleh jarang/berlubang, urutan bebas)
   * @param {number}   now   waktu acuan (ms)
   * @param {object}   R     MT.config.readiness
   * @param {object}   LS    MT.config.landslide (soilWet)
   * @param {object}   [o]   { daysNoRain }
   */
  function readiness(list, now, R, LS, o = {}) {
    const N = R.days;
    const days = Array.from({ length: N }, (_, k) => ({ k, end: now - k * DAY, rain: null, soilMin: null, soilN: 0, n: 0 }));
    let gNow = null, gNowTs = -Infinity, gMin = null, gFirstTs = Infinity;
    for (const r of list) {
      const k = Math.floor((now - r.ts) / DAY);
      if (r.ts > now || k >= N) continue;
      const d = days[k];
      d.n++;
      if (isNum(r.soil.pct)) { d.soilN++; d.soilMin = d.soilMin == null ? r.soil.pct : Math.min(d.soilMin, r.soil.pct); }
      const g = r.tilt.deltaDeg;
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
    days.forEach(d => { delete d._d; });

    const dataDays = days.filter(d => d.n > 0).length;
    const rainDays = days.filter(d => d.rain != null);
    const api = rainDays.length ? r1(rainDays.reduce((s, d) => s + Math.pow(R.decay, d.k) * d.rain, 0)) : null;
    const sum = rainDays.length ? r1(rainDays.reduce((s, d) => s + d.rain, 0)) : null;
    let wetDays = 0;
    for (const d of days) { if (d.soilN >= R.minSamplesPerDay && d.soilMin >= LS.soilWet) wetDays++; else break; }
    // Geser merayap = geser terbaru − geser terendah; hanya bila data geser mencakup ≥ 1 hari.
    const creep = gNow != null && gNowTs - gFirstTs >= DAY ? r1(Math.max(0, gNow - gMin)) : null;
    const dryDays = isNum(o.daysNoRain) ? o.daysNoRain : null;

    const factors = [];
    const F = (hazard, v, sedang, tinggi, id, values) => {
      if (!ge(v, sedang)) return;
      factors.push({ hazard, level: ge(v, tinggi) ? 'tinggi' : 'sedang', id, values });   // eslint-disable-line mistrail/no-untranslated -- kunci level internal, bukan teks tampilan
    };
    F('landslide', api, R.apiSedang, R.apiTinggi, tm('Hujan beberapa hari terakhir: indeks anteseden {api} mm (total {sum} mm dalam {n} hari)'), { api, sum, n: N });
    F('landslide', wetDays, R.wetDaysSedang, R.wetDaysTinggi, tm('Tanah tidak sempat kering {n} hari berturut-turut'), { n: wetDays });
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

  return { normalize, compute, process, landslideStatus, soilCategory, soilRateAt, gasBaseline, readiness, READY_ORDER, pushKeyAt, pushKeyTime };
});
