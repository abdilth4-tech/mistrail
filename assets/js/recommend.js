/*
 * MISTRAIL — Rekomendasi tindakan (dipakai web app DAN Cloud Function `rekomendasi`).
 *
 *  - key(levels)       → tanda situasi (bahaya di atas Normal + levelnya). Sama → rekomendasi lama dipakai ulang.
 *  - template(levels)  → rekomendasi cadangan tanpa AI: langkah warga dari Panduan warga + langkah petugas per level.
 *  - validate(obj)     → periksa & rapikan jawaban AI; null bila tidak sesuai format (lalu dipakai templat).
 *  - situation(...)    → ringkasan kondisi yang dikirim ke AI (hanya angka penting, tanpa data pribadi).
 *
 * Teks templat ditandai tm() (diterjemahkan di UI). Jawaban AI berbahasa Indonesia dan ditampilkan apa adanya.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else { root.MT = root.MT || {}; root.MT.reco = factory(); }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const tm = (s) => s;   // penanda ekstraksi Lingui
  const ORDER = ['normal', 'waspada', 'siaga', 'awas'];
  const HAZARDS = ['landslide', 'flood', 'weather', 'fire'];
  const rank = (lv) => ORDER.indexOf(lv);

  /** Langkah petugas bawaan per level (templat). {id} = ID alat. */
  const PETUGAS = {
    waspada: [tm('Pantau data alat {id} lebih sering.'), tm('Ingatkan warga di sekitar lokasi untuk waspada.'), tm('Pastikan sirene, pengeras suara, dan nomor darurat siap dipakai.')],
    siaga: [tm('Kabari warga di sekitar {id}, utamakan lansia, anak, dan penyandang disabilitas.'), tm('Siapkan titik kumpul dan jalur evakuasi.'), tm('Koordinasikan dengan kepala desa dan BPBD.')],
    awas: [tm('Arahkan warga segera ke titik kumpul.'), tm('Pastikan kelompok rentan sudah dijemput.'), tm('Laporkan kejadian ke BPBD atau 112.')]
  };
  const JUDUL = {
    landslide: { waspada: tm('Waspada longsor'), siaga: tm('Siaga longsor'), awas: tm('AWAS longsor') },
    flood: { waspada: tm('Waspada banjir'), siaga: tm('Siaga banjir'), awas: tm('AWAS banjir') },
    weather: { waspada: tm('Waspada cuaca ekstrem'), siaga: tm('Siaga cuaca ekstrem'), awas: tm('AWAS cuaca ekstrem') },
    fire: { waspada: tm('Waspada kebakaran'), siaga: tm('Siaga kebakaran'), awas: tm('AWAS kebakaran') }
  };

  /** Bahaya di atas Normal, terurut dari yang terparah. */
  function active(levels) {
    return HAZARDS.filter(h => levels && rank(levels[h]) > 0).sort((a, b) => rank(levels[b]) - rank(levels[a]));
  }
  /** Tanda situasi, mis. "landslide:siaga|flood:waspada"; '' bila semua Normal/tidak ada data. */
  function key(levels) {
    return active(levels).slice().sort().map(h => h + ':' + levels[h]).join('|');
  }
  /** Level terparah ('normal' bila tidak ada bahaya aktif). */
  function worst(levels) {
    const a = active(levels);
    return a.length ? levels[a[0]] : 'normal';
  }

  /**
   * Rekomendasi cadangan tanpa AI.
   * @param {object} levels  { landslide, flood, weather, fire } → 'normal'|'waspada'|'siaga'|'awas'|null
   * @param {object} guide   isi Panduan warga (MT.guideDefault atau content/guide)
   * @param {object} [o]     { id, reason } — ID alat & alasan dari alat (longsor)
   * @returns {{judul:{id,values}, warga:{id,values}[], petugas:{id,values}[], alasan:{id,values}|null}|null}
   */
  function template(levels, guide, o = {}) {
    const a = active(levels);
    if (!a.length) return null;
    const top = a[0], lv = levels[top];
    const g = (h) => (guide && guide.hazards && guide.hazards[h] && guide.hazards[h][levels[h]]) || { actions: [], meaning: '' };
    const warga = g(top).actions.slice(0, 3).map(id => ({ id, values: {} }));
    // Bahaya kedua yang juga aktif: sisipkan langkah pertamanya bila masih ada tempat
    if (a[1] && warga.length < 3 && g(a[1]).actions[0]) warga.push({ id: g(a[1]).actions[0], values: {} });
    const petugas = (PETUGAS[lv] || []).map(id => ({ id, values: { id: o.id || '' } }));
    const alasan = top === 'landslide' && o.reason ? { id: o.reason, values: {} } : g(top).meaning ? { id: g(top).meaning, values: {} } : null;
    return { judul: { id: JUDUL[top][lv], values: {} }, warga, petugas, alasan };
  }

  /** Rapikan jawaban AI. null bila format tidak sesuai. */
  function validate(obj) {
    if (!obj || typeof obj !== 'object') return null;
    const s = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
    const list = (v) => (Array.isArray(v) ? v.map(x => s(x, 180)).filter(Boolean).slice(0, 4) : []);
    const out = { judul: s(obj.judul, 80), warga: list(obj.warga), petugas: list(obj.petugas), alasan: s(obj.alasan, 240) };
    if (!out.judul || !out.warga.length || !out.petugas.length) return null;
    return out;
  }

  /**
   * Ringkasan kondisi untuk AI (dari catatan RTDB `terkini` mentah + level hasil indices.js).
   * Hanya angka penting; field kosong dibuang.
   */
  /**
   * Titik kumpul terdekat dari alat (untuk AI): nama, keterangan, jarak (m) dan arah mata angin.
   * @param {object[]} points  [{name, note, lat, lng}]
   * @param {object}   loc     {lat, lng} lokasi alat (boleh null → tanpa jarak/arah)
   */
  function nearPlaces(points, loc, max = 5) {
    const rad = Math.PI / 180;
    const ARAH = ['utara', 'timur laut', 'timur', 'tenggara', 'selatan', 'barat daya', 'barat', 'barat laut'];    
    const ok = (points || []).filter(p => p && typeof p.name === 'string' && typeof p.lat === 'number' && typeof p.lng === 'number');
    const has = loc && typeof loc.lat === 'number' && typeof loc.lng === 'number';
    return ok.map(p => {
      const o = { nama: p.name.slice(0, 80) };
      if (p.note) o.keterangan = String(p.note).slice(0, 120);
      if (has) {
        const dLat = (p.lat - loc.lat) * rad, dLng = (p.lng - loc.lng) * rad;
        const a = Math.sin(dLat / 2) ** 2 + Math.cos(loc.lat * rad) * Math.cos(p.lat * rad) * Math.sin(dLng / 2) ** 2;
        o.jarak_m = Math.round(6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
        const y = Math.sin(dLng) * Math.cos(p.lat * rad);
        const x = Math.cos(loc.lat * rad) * Math.sin(p.lat * rad) - Math.sin(loc.lat * rad) * Math.cos(p.lat * rad) * Math.cos(dLng);
        o.arah_dari_alat = ARAH[Math.round((((Math.atan2(y, x) / rad) + 360) % 360) / 45) % 8];
      }
      return o;
    }).sort((a, b) => (a.jarak_m ?? 1e12) - (b.jarak_m ?? 1e12)).slice(0, max);
  }

  /**
   * @param {object[]} [places]  hasil nearPlaces(...) — titik kumpul asli yang boleh disebut AI
   */
  function situation(id, d, levels, now = Date.now(), places = []) {
    const wib = new Date(now + 7 * 3600000);
    const h = wib.getUTCHours();
    const bagian = h < 5 ? 'dini hari' : h < 11 ? 'pagi' : h < 15 ? 'siang' : h < 18 ? 'sore' : 'malam';   // eslint-disable-line mistrail/no-untranslated -- masukan AI, bukan teks tampilan
    const num = (v) => (typeof v === 'number' && isFinite(v) ? v : undefined);
    const hj = d.hujan || {}, ag = d.angin || {}, bj = d.banjir || {}, t1 = (d.tanah || {}).t1 || {};
    const nama = { landslide: 'longsor', flood: 'banjir', weather: 'cuaca_ekstrem', fire: 'kebakaran' };
    const status = {};
    for (const k of HAZARDS) status[nama[k]] = levels[k] || 'tidak ada data';   // eslint-disable-line mistrail/no-untranslated -- masukan AI, bukan teks tampilan
    const clean = (o) => JSON.parse(JSON.stringify(o));   // buang undefined
    return clean({
      alat: id,
      waktu: `${String(h).padStart(2, '0')}:${String(wib.getUTCMinutes()).padStart(2, '0')} WIB (${bagian})`,
      status,
      alasan_alat: typeof d.alasan === 'string' ? d.alasan : undefined,
      sensor: {
        geser_deg: num(d.geser_deg), laju_miring_deg_jam: num(d.laju_miring_deg_jam), getaran: d.getaran === true || undefined,
        tanah: typeof t1.kondisi === 'string' ? t1.kondisi : undefined,
        hujan_1jam_mm: num(hj.mm_1jam), hujan_24jam_mm: num(hj.mm_24jam), kategori_hujan: hj.kategori,
        tinggi_air_cm: num(bj.tinggi_air_cm), status_banjir: typeof bj.status === 'string' && !/^-+$/.test(bj.status) ? bj.status : undefined,
        angin_ms: num(ag.ms), hembusan_ms: num(ag.maks_ms),
        api_terkonfirmasi: d.api === true || undefined, api_menunggu_konfirmasi: d.api_terdeteksi === true || undefined
      },
      ambang: { geser_siaga_deg: 2, geser_awas_deg: 5, laju_awas_deg_jam: 1, air_banjir_cm: 70 },
      titik_kumpul: places && places.length ? places : undefined
    });
  }


  // ---------------------------------------------------------------------------------------------
  // Panggilan Gemini dengan pergantian key otomatis — dipakai browser (admin/operator) & Cloud Function.
  // ---------------------------------------------------------------------------------------------
  const MODELS = ['gemini-flash-latest', 'gemini-2.5-flash'];   // dicoba berurutan bila model tidak ditemukan (404)
  const API = 'https://generativelanguage.googleapis.com/v1beta/models/';
  const DAILY_LIMIT = 40;                   // panggilan AI maksimum per hari (semua alat)
  const RETRY_AFTER_FAIL_MS = 15 * 60000;   // coba AI lagi untuk situasi yang sama setelah gagal
  /* eslint-disable mistrail/no-untranslated -- instruksi untuk AI, bukan teks tampilan */
  const SYSTEM = `Kamu asisten peringatan dini bencana untuk sebuah desa pegunungan di Indonesia (sistem MISTRAIL).
  Tugasmu: dari kondisi yang diberikan, tulis langkah tindakan yang jelas dan singkat.
  
  Aturan:
  - Status bencana SUDAH ditentukan sistem. Jangan mengubah, menaikkan, atau menurunkan status.
  - Gunakan hanya informasi yang diberikan. JANGAN mengarang nama jalan, tempat, atau jalur.
  - Titik kumpul: sebut namanya HANYA bila ada di daftar "titik_kumpul" (tulis persis seperti di daftar). Pilih yang sesuai
    bahayanya (banjir: menjauh dari sungai/ke tempat tinggi; longsor: menjauh dari lereng alat; kebakaran: berlawanan arah
    angin) dan yang dekat; boleh sebut jarak & arahnya. Bila daftar tidak ada, sebut umum ("titik kumpul terdekat").
  - "warga": 2-3 langkah, bahasa sehari-hari yang sangat sederhana, maksimal 15 kata per langkah, mulai dengan kata kerja.
  - "petugas": 2-3 langkah untuk perangkat desa/petugas, boleh menyebut angka sensor dan ambang, maksimal 20 kata per langkah.
  - "judul": maksimal 6 kata, sebut bahaya terparah.
  - "alasan": 1 kalimat, kenapa langkah ini perlu (berdasarkan angka sensor/status).
  - Pertimbangkan waktu (malam: warga mungkin tidur, gelap) dan bila beberapa bahaya aktif sekaligus.
  - Utamakan keselamatan jiwa. Jangan menyuruh warga mendekati sungai, lereng, atau api.
  
  Pedoman umum:
  - Longsor: jauhi lereng/tebing, waspadai retakan & rembesan air keruh, AWAS = segera ke titik kumpul.
  - Banjir: jauhi sungai & jembatan rendah, naik ke tempat tinggi, jangan menyeberangi arus.
  - Cuaca ekstrem: berlindung di bangunan kokoh, jauhi pohon, tiang, dan baliho.
  - Kebakaran: menjauh berlawanan arah angin, jangan memadamkan api besar sendiri, hubungi petugas.`;
  const SCHEMA = {
    type: 'OBJECT',
    properties: {
      judul: { type: 'STRING' },
      warga: { type: 'ARRAY', items: { type: 'STRING' } },
      petugas: { type: 'ARRAY', items: { type: 'STRING' } },
      alasan: { type: 'STRING' }
    },
    required: ['judul', 'warga', 'petugas', 'alasan']
  };
  /* eslint-enable mistrail/no-untranslated */

  /** Sidik jari daftar key (untuk mereset status istirahat bila key diganti); bukan key itu sendiri. */
  function fingerprint(keys) {
    let h = 5381; const str = keys.join('|');
    for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0;
    return (h >>> 0).toString(16) + ':' + keys.length;
  }
  /** Kuota harian Gemini direset tengah malam waktu Pasifik (≈ 08:00 UTC). */
  function nextDailyReset(now) { const d = new Date(now); d.setUTCHours(8, 0, 0, 0); if (d.getTime() <= now) d.setUTCDate(d.getUTCDate() + 1); return d.getTime(); }

  /**
   * Minta Gemini menyusun rekomendasi; key yang kena kuota/tidak valid diistirahatkan dan key berikutnya dipakai.
   * Key tidak pernah dimasukkan ke hasil/state (hanya nomor urutnya).
   * @param {string[]} keys   API key Gemini
   * @param {object}   sit    situation(...)
   * @param {object}   st0    state sebelumnya { fp, cool:{i:untilMs}, next }
   * @param {object}   [opt]  { fetch, now }
   * @returns {Promise<{ok:boolean, data?, model?, keyIndex?, usage?, error?, state:object}>}
   */
  async function gemini(keys, sit, st0, opt = {}) {
    const f = opt.fetch || fetch, now = opt.now || Date.now();
    const fp = fingerprint(keys);
    const st = st0 && st0.fp === fp ? st0 : { fp, cool: {}, next: 0 };
    const cool = Object.assign({}, st.cool || {});
    const next = Number.isInteger(st.next) ? st.next % keys.length : 0;
    const body = JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM }] },
      contents: [{ role: 'user', parts: [{ text: 'Kondisi saat ini (JSON): ' + JSON.stringify(sit) }] }],   // eslint-disable-line mistrail/no-untranslated -- masukan AI
      generationConfig: { responseMimeType: 'application/json', responseSchema: SCHEMA, temperature: 0.3, maxOutputTokens: 2048 }
    });
    let lastErr = 'tidak ada key yang bisa dipakai';   // eslint-disable-line mistrail/no-untranslated -- catatan teknis
    for (let n = 0; n < keys.length; n++) {
      const i = (next + n) % keys.length;
      if ((cool[i] || 0) > now) continue;
      for (const model of MODELS) {
        let res, txt;
        try {
          res = await f(API + model + ':generateContent', {
            method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': keys[i] }, body,
            signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(30000) : undefined
          });
          txt = await res.text();
        } catch (e) { lastErr = 'jaringan: ' + e.message; break; }    
        if (res.ok) {
          let data, j = {};
          try {
            j = JSON.parse(txt);
            const parts = j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts;
            data = validate(JSON.parse(parts ? parts.map(p => p.text || '').join('') : 'null'));
          } catch (e) { data = null; }
          if (!data) { lastErr = 'format jawaban AI tidak sesuai'; break; }   // eslint-disable-line mistrail/no-untranslated -- catatan teknis
          return { ok: true, data, model, keyIndex: i, usage: j.usageMetadata || null, state: { fp, cool, next: i, lastOk: now, lastError: null } };
        }
        if (res.status === 404) { lastErr = `model ${model} tidak ditemukan`; continue; }   // eslint-disable-line mistrail/no-untranslated -- catatan teknis
        if (res.status === 429) {
          const daily = /PerDay|per day|daily/i.test(txt);
          cool[i] = daily ? nextDailyReset(now) : now + 65000;
          lastErr = `key #${i + 1} kena batas kuota (${daily ? 'harian' : 'per menit'})`;   // eslint-disable-line mistrail/no-untranslated -- catatan teknis
        } else if (res.status === 400 && /API_KEY_INVALID|API key not valid/i.test(txt)) {
          cool[i] = now + 24 * 3600000; lastErr = `key #${i + 1} tidak valid`;   // eslint-disable-line mistrail/no-untranslated -- catatan teknis
        } else if (res.status === 401 || res.status === 403) {
          cool[i] = now + 24 * 3600000; lastErr = `key #${i + 1} ditolak (${res.status})`;    
        } else {
          lastErr = `HTTP ${res.status}`;
        }
        break;   // pindah ke key berikutnya
      }
    }
    return { ok: false, error: lastErr, state: { fp, cool, next: (next + 1) % Math.max(1, keys.length), lastError: lastErr, lastErrorAt: now } };
  }

  return { ORDER, HAZARDS, active, key, worst, template, validate, situation, nearPlaces, gemini, fingerprint, PETUGAS, JUDUL, MODELS, DAILY_LIMIT, RETRY_AFTER_FAIL_MS };
});
