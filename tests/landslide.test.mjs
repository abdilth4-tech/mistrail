/*
 * Uji deteksi longsor 1 sensor (tanah.t1). Jalankan: npm test
 * Ambang dibaca dari objek konfigurasi asli (assets/js/config.js → MT.config.landslide).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
globalThis.window = globalThis;
require('../assets/js/config.js');
const X = require('../assets/js/indices.js');
const C = globalThis.MT.config.landslide;
const TH = { levels: { waspada: 25, siaga: 50, awas: 75 }, sirenIndex: 75 };
const MIN = 60000;
const T0 = 1796032620000;

/** Catatan RTDB seperti yang dikirim alat; t2/t3 sengaja diisi nilai ekstrem untuk memastikan diabaikan. */
function rec({ ts = T0, t1 = 20, h1 = 0, h24 = 0, geser, t2 = 100, t3 = 100 } = {}) {
  const d = {
    waktu: ts,
    tanah: {
      t1: t1 === null ? { kondisi: 'Kering', persen: null, raw: null } : { kondisi: 'x', persen: t1, raw: 2000 },
      t2: { kondisi: 'Jenuh', persen: t2, raw: 1000 },
      t3: { kondisi: 'Jenuh', persen: t3, raw: 1000 }
    },
    hujan: { mm_10mnt: 0, mm_1jam: h1, mm_24jam: h24, kategori: 'x' },
    angin: { ms: 0, maks_ms: 0, arah: 'S', arah_deg: 180 },
    gas: { raw: 80, status: 'AMAN' }, api: false, getaran: false, halangan: false, darurat: false,
    rssi: -50, status: 'WASPADA', alasan: 'Tanah basah', uptime_s: 100
  };
  if (geser !== undefined) d.geser_deg = geser;
  return d;
}
/** Proses deret catatan dan kembalikan bacaan terakhir. */
function run(recs) {
  const list = recs.map(d => X.normalize('NODE1', d));
  X.process(list, { thresholds: TH, landslide: C, rain24At: () => null, gasBase: 80 });
  return list[list.length - 1];
}
const lv = (r) => r.landslide.level;

test('AMAN: tanah kering, tanpa hujan', () => {
  const r = run([rec({ t1: 20 })]);
  assert.equal(lv(r), 'normal');
  assert.equal(r.soil.category, 'Kering');
});

test('tanah basah saja → WASPADA', () => {
  const r = run([rec({ t1: 70 })]);
  assert.equal(lv(r), 'waspada');
  assert.equal(r.soil.category, 'Basah');
  assert.match(r.landslide.reasons[0].id, /Tanah basah/);
});

test('naik cepat + hujan lebat pada tanah basah → SIAGA, laju dihitung dari 30 mnt lalu', () => {
  const r = run([
    rec({ ts: T0, t1: 50 }),
    rec({ ts: T0 + 15 * MIN, t1: 58 }),
    rec({ ts: T0 + 30 * MIN, t1: 68, h1: 12 })
  ]);
  assert.equal(r.soilRate, 18);
  assert.equal(lv(r), 'siaga');
  assert.ok(r.landslide.reasons.some(x => /naik cepat/.test(x.id)));
});

test('naik cepat saja (tanpa hujan) → WASPADA', () => {
  const r = run([rec({ ts: T0, t1: 30 }), rec({ ts: T0 + 30 * MIN, t1: 46 })]);
  assert.equal(r.soilRate, 16);
  assert.equal(lv(r), 'waspada');
});

test('jenuh + hujan lebat → SIAGA; jenuh + hujan sangat lebat → AWAS', () => {
  assert.equal(lv(run([rec({ t1: 90, h24: 60 })])), 'siaga');
  assert.equal(lv(run([rec({ t1: 90, h1: 25 })])), 'awas');
  assert.equal(run([rec({ t1: 90 })]).soil.category, 'Jenuh');
});

test('geser 5° → AWAS (walau tanah kering); geser 2° → SIAGA', () => {
  assert.equal(lv(run([rec({ t1: 10, geser: 5 })])), 'awas');
  assert.equal(lv(run([rec({ t1: 10, geser: 2 })])), 'siaga');
});

test('t1 null tidak dianggap 0: tanpa hujan → normal dengan alasan "tidak tersedia", laju null', () => {
  const r = run([rec({ ts: T0, t1: 40 }), rec({ ts: T0 + 30 * MIN, t1: null })]);
  assert.equal(r.soil.pct, null);
  assert.equal(r.soil.category, null);
  assert.equal(r.soilRate, null);
  assert.equal(lv(r), 'normal');
  assert.match(r.landslide.reasons[0].id, /tidak tersedia/);
  // hujan tetap bisa memicu walau t1 null
  assert.equal(lv(run([rec({ t1: null, h1: 15 })])), 'waspada');
});

test('hujan null tidak dianggap 0 dan tidak memicu', () => {
  const d = rec({ t1: 20 }); d.hujan = {};
  assert.equal(lv(run([d])), 'normal');
});

test('t2/t3 ekstrem (100%) TIDAK memengaruhi status maupun data', () => {
  const a = run([rec({ t1: 20, t2: 100, t3: 100 })]);
  const b = run([rec({ t1: 20, t2: 0, t3: 0 })]);
  assert.equal(lv(a), 'normal');
  assert.deepEqual(a.landslide, b.landslide);
  assert.deepEqual(a.soil, b.soil);
  assert.ok(!('d50' in a.soil) && !('d100' in a.soil));
  assert.equal(JSON.stringify(a).includes('"t2"'), false);
});

test('status baru turun setelah kondisinya hilang 10 menit', () => {
  const seq = [rec({ ts: T0, t1: 70 }), rec({ ts: T0 + 5 * MIN, t1: 40 }), rec({ ts: T0 + 10 * MIN, t1: 40 })];
  const list = seq.map(d => X.normalize('NODE1', d));
  X.process(list, { thresholds: TH, landslide: C, rain24At: () => null, gasBase: 80 });
  assert.equal(list[1].landslide.level, 'waspada');   // baru 0 mnt lemah: ditahan
  assert.equal(list[1].landslide.held, true);
  assert.equal(list[2].landslide.level, 'waspada');   // 5 mnt: masih ditahan
  const more = seq.concat([rec({ ts: T0 + 15 * MIN, t1: 40 })]).map(d => X.normalize('NODE1', d));
  X.process(more, { thresholds: TH, landslide: C, rain24At: () => null, gasBase: 80 });
  assert.equal(more[3].landslide.level, 'normal');    // 10 mnt lemah: turun
});

test('kenaikan status langsung (tanpa menunggu)', () => {
  const r = run([rec({ ts: T0, t1: 20 }), rec({ ts: T0 + 5 * MIN, t1: 90, h1: 25 })]);
  assert.equal(lv(r), 'awas');
});

test('semua ambang berasal dari satu objek konfigurasi', () => {
  for (const k of ['soilDry', 'soilWet', 'soilSaturated', 'rain1hWaspada', 'rain24hWaspada', 'rain1hAwas', 'rain24hAwas', 'riseFast', 'riseWindowMin', 'shiftSiaga', 'shiftAwas', 'holdMin']) {
    assert.equal(typeof C[k], 'number', k);
  }
});
