/*
 * MISTRAIL — Simulator data node virtual.
 * Menghasilkan dokumen dengan bentuk yang sama seperti di Firestore (bagian 4 spesifikasi):
 * nodes, readings, alerts, gateways, sirenEvents, analysis.
 *
 * PENTING: file ini berperan sebagai "node" (sumber data sintetis). Halaman web app
 * TIDAK menghitung indeks; halaman hanya membaca field `indices` dan `levels` dari data.
 *
 * Bisa dipakai di browser (window.MT.sim) maupun Node.js (require) untuk skrip seed.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else { root.MT = root.MT || {}; root.MT.sim = factory(); }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  // tm(): penanda ekstraksi Lingui. Catatan disimpan sebagai { id, values } (noteMsg) agar UI dapat menerjemahkannya;
  // field `note` (teks Indonesia jadi) tetap ada untuk kompatibilitas data/gateway.
  const tm = (s) => s;
  const msg = (id, values = {}) => ({ id, values, text: id.replace(/\{(\w+)\}/g, (_, k) => (k in values ? values[k] : '{' + k + '}')) });

  const STEP = 10 * 60 * 1000;
  const H = 60 * 60 * 1000;
  const LEVEL_ORDER = ['normal', 'waspada', 'siaga', 'awas'];
  const HAZARDS = ['landslide', 'flood', 'weather', 'fire'];
  const DIRS = ['U', 'TL', 'T', 'TG', 'S', 'BD', 'B', 'BL'];

  // [id, nama, jenis, x km, y km, faktor indeks longsor]
  const NODE_DEFS = [
    ['N01', 'Lereng atas barat', 'slope', 0.8, 0.7, 1.0],
    ['N02', 'Lereng atas', 'slope', 1.9, 0.5, 0.80],
    ['N03', 'Lereng atas timur', 'slope', 3.1, 0.9, 0.62],
    ['N04', 'Pos sungai hulu', 'river_gauge', 2.0, 1.4, 0.40],
    ['N05', 'Lereng barat', 'slope', 0.6, 1.8, 0.86],
    ['N06', 'Lereng timur', 'slope', 3.4, 1.9, 0.55],
    ['N07', 'Lereng tengah', 'slope', 1.3, 2.4, 0.88],
    ['N08', 'Pos sungai tengah', 'river_gauge', 2.3, 2.5, 0.38],
    ['N09', 'Lereng bawah timur', 'slope', 3.0, 3.0, 0.66],
    ['N10', 'Lereng bawah barat', 'slope', 0.9, 3.3, 0.72],
    ['N11', 'Hutan tenggara', 'slope', 3.5, 3.5, 0.45],
    ['N12', 'Pos sungai desa', 'river_gauge', 2.4, 3.6, 0.35]
  ];
  const PHYSICAL_ID = 'N01';      // node fisik prototipe (tanpa data baterai)
  const STALE_ID = 'N10';         // contoh node yang berhenti mengirim
  const FIRE_ID = 'N11';
  const GATEWAY_XY = [2.5, 3.9];

  // Kurva indeks longsor acuan (jam relatif awal skenario 72 jam → nilai).
  // Siaga (50) pada jam 56,5 dan Awas (75) pada jam 64,2 → selisih 7,7 jam.
  const LS_KEYS = [[-1e9, 8], [0, 9], [14, 11], [30, 29], [42, 33], [56.5, 50], [64.15, 75], [72, 78.4], [1e9, 78.4]];
  const FLOOD_PEAK = { N04: 52.0, N08: 52.0 + 35 / 60, N12: 52.0 + 70 / 60 };   // lead time 70 menit
  const FLOOD_AMP = { N04: 57, N08: 55, N12: 59 };
  const SQUALL_START = 58.0, SQUALL_MIN = 40;                                    // rambat 40 menit
  const FIRE_IGNITION = 4.0, SMOKE_DETECT_MIN = 40;

  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function interp(keys, h) {
    if (h <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) {
      if (h <= keys[i][0]) { const [h0, v0] = keys[i - 1], [h1, v1] = keys[i]; return v0 + (v1 - v0) * (h - h0) / (h1 - h0); }
    }
    return keys[keys.length - 1][1];
  }
  const bump = (h, a, b) => (h <= a || h >= b) ? 0 : Math.sin(Math.PI * (h - a) / (b - a));
  const gauss = (h, c, w) => Math.exp(-(((h - c) / w) ** 2));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rnd = (v, d) => { const p = 10 ** d; return Math.round(v * p) / p; };
  const f1 = (v) => String(rnd(v, 1)).replace('.', ',');

  function kmToLatLng(origin, x, y) {
    return {
      lat: rnd(origin.lat - y / 110.574, 6),
      lng: rnd(origin.lng + x / (111.32 * Math.cos(origin.lat * Math.PI / 180)), 6)
    };
  }

  function levelIdx(v, L) { return v >= L.awas ? 3 : v >= L.siaga ? 2 : v >= L.waspada ? 1 : 0; }
  // Level di node memakai histeresis 3 poin agar tidak berkedip di sekitar batas.
  function levelHyst(v, prev, L) {
    const raw = levelIdx(v, L);
    if (prev == null) return raw;
    if (raw >= prev) return raw;
    return Math.max(raw, Math.min(prev, levelIdx(v + 3, L)));
  }

  /**
   * @param {object} o
   * @param {{lat:number,lng:number}} o.origin  pojok kiri atas area 4×4 km
   * @param {object} o.thresholds               {levels:{waspada,siaga,awas}, sirenIndex}
   * @param {number} o.scenarioEnd              ms, akhir skenario 72 jam (jangkar tetap)
   * @param {number} [o.now]                    ms, waktu sekarang (≥ scenarioEnd) — untuk perpanjangan "langsung"
   * @param {number} [o.days]                   total hari riwayat (default 7)
   * @param {string} [o.gatewayName]
   */
  function generate(o) {
    const L = o.thresholds.levels;
    const sirenIndex = o.thresholds.sirenIndex;
    const days = o.days || 7;
    const scenEnd = Math.floor(o.scenarioEnd / STEP) * STEP;
    const end = Math.max(scenEnd, Math.floor((o.now || o.scenarioEnd) / STEP) * STEP);
    const start = scenEnd - (days * 144 - 1) * STEP;
    const nSteps = Math.round((end - start) / STEP) + 1;
    const scen0 = scenEnd - 72 * H;

    const nodes = [], readings = {}, alerts = [];

    for (const [id, name, type, x, y, kLs] of NODE_DEFS) {
      const r = rng(hash(id) ^ 0x9e3779b9);
      const ph = Array.from({ length: 10 }, () => r() * Math.PI * 2);
      const nz = (h, ch, amp) => amp * (0.6 * Math.sin(h / 3.1 + ph[ch]) + 0.4 * Math.sin(h / 0.73 + ph[(ch + 4) % 10]));

      const isVirtual = id !== (o.physicalId === undefined ? PHYSICAL_ID : o.physicalId);
      const loc = kmToLatLng(o.origin, x, y);
      const elevationM = Math.round(1480 - y * 140 + (r() - 0.5) * 40);
      const rainFactor = 1.15 - y * 0.07;
      const distGw = Math.hypot(x - GATEWAY_XY[0], y - GATEWAY_XY[1]);
      const rssiBase = -72 - distGw * 9 - (id === 'N06' ? 8 : 0);
      const dropProb = id === 'N06' ? 0.03 : 0.008;
      const pitch0 = rnd(8 + r() * 18, 1), roll0 = rnd(-3 + r() * 6, 1);
      const waterBase = type === 'river_gauge' ? Math.round(30 + r() * 20) : null;
      const squallAt = SQUALL_START + (x - 0.6) / 2.9 * (SQUALL_MIN / 60);
      const staleCut = id === STALE_ID ? scenEnd - 5 * STEP : Infinity;
      let seq = Math.floor(r() * 5000);

      // Deret hujan dulu (dipakai untuk akumulasi 1 jam/24 jam).
      const rain = new Array(nSteps);
      const rr = rng(hash(id + 'rain'));
      for (let i = 0; i < nSteps; i++) {
        const h = (start + i * STEP - scen0) / H;
        let v = 1.4 * bump(h, 14, 30) + 4.2 * bump(h, 42, 57) + 0.6 * bump(h, 57, 68)
          + 0.6 * bump(h, -60, -55) + 0.4 * bump(h, -110, -104);
        v *= rainFactor * (0.55 + 0.9 * rr());
        rain[i] = v < 0.1 ? 0 : rnd(Math.round(v / 0.2) * 0.2, 1);
      }

      const list = [];
      let acc20 = 2, acc50 = 4, acc100 = 6;
      let prevLv = { landslide: null, flood: null, weather: null, fire: null };
      let prevWater = null;
      const pressHist = [];

      for (let i = 0; i < nSteps; i++) {
        const ts = start + i * STEP;
        const h = (ts - scen0) / H;
        const hr = ((ts / H + 7) % 24 + 24) % 24;                 // jam lokal WIB
        const diurnal = Math.sin((hr - 9) / 24 * 2 * Math.PI);   // puncak sekitar 15:00
        const day = Math.max(0, diurnal);
        const u = [r(), r(), r(), r(), r(), r(), r()];            // jumlah undian tetap per langkah

        const mm = rain[i];
        let mm1h = 0, mm24h = 0;
        for (let k = Math.max(0, i - 143); k <= i; k++) { mm24h += rain[k]; if (k > i - 6) mm1h += rain[k]; }
        mm1h = rnd(mm1h, 1); mm24h = rnd(mm24h, 1);

        // Tanah (respons bertingkat terhadap hujan).
        acc20 = acc20 * Math.exp(-1 / 72) + mm;
        acc50 = acc50 * Math.exp(-1 / 200) + acc20 * 0.010;
        acc100 = acc100 * Math.exp(-1 / 400) + acc50 * 0.005;
        const d20 = rnd(clamp(30 + 62 * (1 - Math.exp(-acc20 / 30)) + nz(h, 1, 0.6), 0, 100), 1);
        const d50 = rnd(clamp(34 + 56 * (1 - Math.exp(-acc50 / 9)) + nz(h, 2, 0.4), 0, 100), 1);
        const d100 = rnd(clamp(38 + 50 * (1 - Math.exp(-acc100 / 5)) + nz(h, 3, 0.3), 0, 100), 1);

        // Indeks longsor
        const ls = id === 'N01'
          ? clamp(Math.floor(interp(LS_KEYS, h) + 1e-6), 0, 100)
          : clamp(Math.round(interp(LS_KEYS, h) * kLs + nz(h, 0, 1.2)), 0, 100);
        const deltaDeg = rnd(0.05 + Math.max(0, ls - 45) * (kLs >= 0.95 ? 0.055 : 0.012) + Math.abs(nz(h, 4, 0.03)), 2);

        // Angin, petir, udara
        const sq = gauss(h, squallAt, 0.22);
        const windAvg = rnd(clamp(1.4 + 1.1 * day + 6.5 * sq + 1.6 * bump(h, 42, 57) + nz(h, 5, 0.5) + u[0] * 0.4, 0, 40), 1);
        const gust = rnd(windAvg * 1.5 + 13 * sq + u[1] * 0.8, 1);
        let dirDeg = sq > 0.3 ? 265 + u[2] * 30 : (130 + nz(h, 6, 40) + u[2] * 30);
        dirDeg = Math.round(((dirDeg % 360) + 360) % 360);
        const stormB = bump(h, 46, 53);
        let strikes = Math.round(16 * gauss(h, squallAt + 0.05, 0.3) + (stormB > 0.5 && u[3] < 0.35 ? u[3] * 9 : 0));
        let distanceKm = null;
        if (strikes > 0) {
          distanceKm = sq > 0.02 || Math.abs(h - squallAt) < 1
            ? Math.round(clamp(2 + Math.abs(h - squallAt) * 26 + u[4] * 2, 1, 40))
            : Math.round(10 + u[4] * 14);
        }
        const tempC = rnd(19 - (elevationM - 1200) * 0.0065 + 4.5 * diurnal - 3 * sq - 1.8 * Math.min(1, mm) + nz(h, 7, 0.4), 1);
        const rhPct = Math.round(clamp(80 - 13 * diurnal + 15 * Math.min(1, mm1h / 3) + 8 * sq + nz(h, 8, 2), 35, 100));
        const pressureHpa = rnd(1013.25 * Math.exp(-elevationM / 8434) + 0.8 * Math.sin(hr / 12 * 2 * Math.PI)
          - 3 * bump(h, 52, 58.6) + 2.2 * gauss(h, squallAt + 0.4, 0.6) + nz(h, 9, 0.15), 1);
        pressHist.push(pressureHpa);
        const pressureTrend3h = pressHist.length > 18 ? rnd(pressureHpa - pressHist[pressHist.length - 19], 1) : null;
        const weather = clamp(Math.round(6 + 5 * day + Math.min(10, mm * 2.5) + 60 * sq + nz(h, 0, 1.2)), 0, 74);

        // Asap & api
        let smoke = 8 + 3 * day + nz(h, 1, 1.2);
        let flame = false;
        if (id === FIRE_ID) {
          const e = h - FIRE_IGNITION, det = SMOKE_DETECT_MIN / 60;
          if (e > 0.5 && e <= det) smoke += (e - 0.5) / (det - 0.5) * 17;
          else if (e > det && e <= 2) smoke += 17 + (e - det) / (2 - det) * 53;
          else if (e > 2 && e <= 4) smoke += 70;
          else if (e > 4 && e <= 5.5) smoke += 70 * (1 - (e - 4) / 1.5);
          flame = e >= 1.5 && e < 3.2;
        }
        smoke = rnd(clamp(smoke, 0, 100), 1);
        const dry = 1 - Math.min(1, mm24h / 20);
        const fire = clamp(Math.round(5 + 12 * day * dry + (smoke - 8) * 0.75 + (flame ? 28 : 0) + nz(h, 2, 1)), 0, 100);

        // Banjir
        let flood, water = null;
        if (type === 'river_gauge') {
          flood = clamp(Math.round(8 + 20 * (1 - Math.exp(-mm24h / 150)) + FLOOD_AMP[id] * gauss(h, FLOOD_PEAK[id], 1.2) + nz(h, 3, 0.8)), 0, 100);
          const levelCm = Math.round(waterBase + flood * 2.6 + nz(h, 4, 1.5));
          water = { levelCm, rise10mCm: prevWater == null ? 0 : levelCm - prevWater };
          prevWater = levelCm;
        } else {
          flood = clamp(Math.round(48 * (1 - Math.exp(-(mm1h * 1.0 + mm24h * 0.22) / 40)) + 4 + nz(h, 3, 0.8)), 0, 49);
        }

        const indices = { landslide: ls, flood, weather, fire };
        const lvIdx = {};
        for (const hz of HAZARDS) lvIdx[hz] = levelHyst(indices[hz], prevLv[hz], L);

        // Perangkat
        const rssiDbm = Math.round(rssiBase + nz(h, 5, 3) - 3 * Math.min(1, mm / 2) + (u[5] - 0.5) * 3);
        const snrDb = rnd(clamp((rssiDbm + 122) / 3.2 + (u[6] - 0.5) * 2, -15, 12), 1);
        const sunny = hr >= 6.5 && hr < 17 && mm1h < 4;
        const batteryV = isVirtual ? rnd(clamp(3.86 + 0.16 * Math.max(0, Math.sin((hr - 6) / 12 * Math.PI)) - 0.1 * Math.min(1, mm24h / 80) + nz(h, 6, 0.02), 3.3, 4.2), 2) : null;
        const solarCharging = isVirtual ? sunny : null;

        const dropped = u[0] < dropProb || ts > staleCut;
        seq++;
        if (!dropped) {
          const rec = {
            nodeId: id, ts, receivedAt: ts + 2000 + Math.round(u[1] * 6000), seq,
            rain: { mm10m: mm, mm1h, mm24h },
            soil: { d20, d50, d100 },
            tilt: { pitchDeg: rnd(pitch0 + deltaDeg * 0.8, 2), rollDeg: rnd(roll0 + deltaDeg * 0.6, 2), deltaDeg },
            wind: { avgMs: windAvg, gustMs: gust, dirDeg, dirLabel: DIRS[Math.round(dirDeg / 45) % 8] },
            air: { tempC, rhPct, pressureHpa, pressureTrend3h },
            lightning: { strikes10m: strikes, distanceKm },
            smoke: { mq2Rel: smoke },
            flame: { detected: flame },
            water,
            indices,
            levels: {
              landslide: LEVEL_ORDER[lvIdx.landslide], flood: LEVEL_ORDER[lvIdx.flood],
              weather: LEVEL_ORDER[lvIdx.weather], fire: LEVEL_ORDER[lvIdx.fire]
            },
            device: { batteryV, solarCharging, rssiDbm, snrDb }
          };
          // Peringatan saat level berubah
          for (const hz of HAZARDS) {
            if (prevLv[hz] != null && lvIdx[hz] !== prevLv[hz]) {
              const rising = lvIdx[hz] > prevLv[hz];
              const to = LEVEL_ORDER[lvIdx[hz]];
              alerts.push({
                id: id + '-' + hz + '-' + ts, ts, nodeId: id, hazard: hz,
                fromLevel: LEVEL_ORDER[prevLv[hz]], toLevel: to, value: indices[hz],
                sirenTriggered: indices[hz] >= sirenIndex || (hz === 'fire' && flame),
                ...noteFields(rising ? noteFor(hz, rec, type) : msg(lvIdx[hz] === 0 ? tm('Kondisi kembali normal') : tm('Kondisi mereda')))
              });
            }
            prevLv[hz] = lvIdx[hz];
          }
          list.push(rec);
        }
      }

      readings[id] = list;
      const latest = list.length ? list[list.length - 1] : null;
      nodes.push({
        id, name, type,
        location: { lat: loc.lat, lng: loc.lng, elevationM, xKm: x, yKm: y },
        gatewayId: 'GW01',
        isVirtual,
        installedAt: start - (isVirtual ? 3 : 21) * 24 * H,
        calibration: {
          soil: { d20: { dryRaw: 3120, wetRaw: 1380 }, d50: { dryRaw: 3085, wetRaw: 1402 }, d100: { dryRaw: 3150, wetRaw: 1366 } },
          tiltBaseline: { pitchDeg: pitch0, rollDeg: roll0 },
          waterZeroCm: type === 'river_gauge' ? 420 : null
        },
        latest,
        lastSeenAt: latest ? latest.receivedAt : null
      });
    }

    alerts.sort((a, b) => b.ts - a.ts);

    // Sirene gateway: menyala saat indeks ≥ sirenIndex atau api terdeteksi pada node mana pun.
    const byTs = new Map();
    for (const id in readings) for (const rd of readings[id]) {
      let best = null;
      for (const hz of HAZARDS) {
        const v = rd.indices[hz];
        if (v >= sirenIndex || (hz === 'fire' && rd.flame.detected)) {
          if (!best || v > best.value) best = { nodeId: id, hazard: hz, value: v };
        }
      }
      const arr = byTs.get(rd.ts) || []; if (best) arr.push(best); byTs.set(rd.ts, arr);
    }
    const sirenEvents = [];
    let cur = null;
    for (const ts of [...byTs.keys()].sort((a, b) => a - b)) {
      const trig = byTs.get(ts);
      if (trig.length && !cur) {
        const reason = trig.reduce((a, b) => (b.value > a.value ? b : a));
        cur = { id: 'SE-' + ts, gatewayId: 'GW01', onAt: ts + 15000, offAt: null, reason };
      } else if (!trig.length && cur) {
        cur.offAt = ts + 15000; sirenEvents.push(cur); cur = null;
      }
    }
    if (cur) sirenEvents.push(cur);
    sirenEvents.sort((a, b) => b.onAt - a.onAt);

    const lastUpload = Math.max(...nodes.map(n => n.lastSeenAt || 0));
    const active = sirenEvents.find(e => e.offAt == null) || null;
    const gateway = {
      id: 'GW01', name: o.gatewayName || 'Gateway [NAMA DESA]',
      location: kmToLatLng(o.origin, GATEWAY_XY[0], GATEWAY_XY[1]),
      lastSeenAt: lastUpload + 20000, internet: 'wifi', lastUploadAt: lastUpload + 9000,
      siren: { on: !!active, since: active ? active.onAt : null, triggeredBy: active ? active.reason : null }
    };

    const analysis = {
      siagaToAwasHours: 7.7, floodLeadTimeMin: 70, squallPropagationMin: 40, smokeDetectionMin: 40,
      source: tm('simulasi 72 jam, 12 node, lereng 4 × 4 km')
    };

    return { start, end, scenarioStart: scen0, scenarioEnd: scenEnd, nodes, readings, alerts, sirenEvents, gateways: [gateway], analysis };
  }

  function noteFields(m) { return m ? { note: m.text, noteMsg: { id: m.id, values: m.values } } : { note: null }; }
  function noteFor(hz, rd, type) {
    if (hz === 'landslide') return msg(tm('Tanah 50 cm {soil}% · kemiringan berubah {tilt}°'), { soil: f1(rd.soil.d50), tilt: f1(rd.tilt.deltaDeg) });
    if (hz === 'flood') return type === 'river_gauge' && rd.water
      ? msg(tm('Muka air {level} cm, naik {rise} cm/10 menit'), { level: rd.water.levelCm, rise: rd.water.rise10mCm })
      : msg(tm('Hujan 1 jam {mm} mm'), { mm: f1(rd.rain.mm1h) });
    if (hz === 'weather') return rd.lightning.strikes10m > 0 && rd.lightning.distanceKm != null
      ? msg(tm('Petir terdeteksi {km} km · hembusan {gust} m/s'), { km: rd.lightning.distanceKm, gust: f1(rd.wind.gustMs) })
      : msg(tm('Hembusan {gust} m/s'), { gust: f1(rd.wind.gustMs) });
    if (hz === 'fire') return rd.flame.detected ? msg(tm('Api terdeteksi sensor IR')) : msg(tm('Asap MQ-2 naik ke {v}'), { v: f1(rd.smoke.mq2Rel) });
    return null;
  }

  return { generate, NODE_DEFS, STEP, kmToLatLng };
});
