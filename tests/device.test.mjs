/*
 * Uji pembacaan data alat format baru (status dari alat, tanah digital, banjir, api, field opsional).
 * Jalankan: npm test
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
globalThis.window = globalThis;
require('../assets/js/config.js');
const X = require('../assets/js/indices.js');
const TH = { levels: { waspada: 25, siaga: 50, awas: 75 }, sirenIndex: 75 };
const MIN = 60000;
const T0 = 1796504193046;

/** Catatan RTDB seperti contoh mistrail-1/terkini. */
function rec(o = {}) {
  const d = {
    waktu: T0, status: 'AMAN', alasan: 'Kondisi normal',
    angin: { arah: '---', maks_ms: 0, ms: 0 }, api: false, api_terdeteksi: false,
    banjir: { status: 'Normal', tinggi_air_cm: 9 },
    barometer: { kelembapan_pct: 76.4, ketinggian_m: 142, suhu_c: 27, tekanan_hpa: 996.3 },
    darurat: false, gas: { raw: 1156, status: 'AMAN' }, geser_deg: 0.07, getaran: false, halangan: true,
    hujan: { kategori: 'Tidak hujan', mm_10mnt: 0, mm_1jam: 0, mm_24jam: 0 },
    rssi: -51, tanah: { t1: { kondisi: 'Kering', mode: 'digital' } }, uptime_s: 579
  };
  return Object.assign(d, o);
}
function run(recs) {
  const list = recs.map(d => X.normalize('MISTRAIL-1', d));
  const alerts = X.process(list, { thresholds: TH, rain24At: () => null, gasBase: 1100 });
  return { r: list[list.length - 1], list, alerts };
}

test('contoh data mistrail-1 terbaca tanpa error', () => {
  const { r } = run([rec()]);
  assert.equal(r.soil.state, 'kering');
  assert.equal(r.soil.mode, 'digital');
  assert.equal(r.levels.landslide, 'normal');
  assert.equal(r.landslide.reasons[0].id, 'Kondisi normal');
  assert.equal(r.flood.status, 'Normal');
  assert.equal(r.flood.waterCm, 9);
  assert.equal(r.levels.flood, 'normal');
  assert.equal(r.air.rhPct, 76.4);
  assert.equal(r.tilt.deltaDeg, 0.07);
  assert.equal(r.indices.landslide, null);
});

test('field kosong/tidak ada → null (bukan 0, bukan error)', () => {
  const d = rec({ laju_miring_deg_jam: undefined });
  delete d.laju_miring_deg_jam; delete d.banjir; delete d.barometer; delete d.geser_deg;
  const { r } = run([d]);
  assert.equal(r.tilt.rateDegH, null);
  assert.equal(r.wind.dirDeg, null);
  assert.equal(r.wind.dirLabel, null);   // "---" = kosong
  assert.equal(r.flood, null);
  assert.equal(r.water, null);
  assert.equal(r.air.rhPct, null);
  assert.equal(r.tilt.deltaDeg, null);
  assert.equal(r.levels.flood, 'normal');   // jatuh ke indeks curah hujan
  assert.equal(run([rec({ laju_miring_deg_jam: -1.85 })]).r.tilt.rateDegH, -1.85);
});

test('tanah tanpa kondisi → null; persen/raw lama diabaikan', () => {
  assert.equal(run([rec({ tanah: { t1: { mode: 'digital' } } })]).r.soil.state, null);
  assert.equal(run([rec({ tanah: {} })]).r.soil.state, null);
  assert.equal(run([rec({ tanah: { t1: { kondisi: 'Basah' } } })]).r.soil.state, 'basah');
  const r = run([rec({ tanah: { t1: { persen: 90, raw: 1000 } } })]).r;
  assert.equal(r.soil.state, null);
  assert.ok(!('pct' in r.soil) && !('soilRate' in r));
});

test('status longsor diambil dari alat apa adanya, termasuk turun langsung', () => {
  const { list, alerts } = run([
    rec({ waktu: T0, status: 'AMAN' }),
    rec({ waktu: T0 + MIN, status: 'AWAS', alasan: 'Geser 5,2°' }),
    rec({ waktu: T0 + 2 * MIN, status: 'WASPADA', alasan: 'Tanah basah' })
  ]);
  assert.deepEqual(list.map(r => r.levels.landslide), ['normal', 'awas', 'waspada']);
  assert.equal(list[1].landslide.reasons[0].id, 'Geser 5,2°');
  const ls = alerts.filter(a => a.hazard === 'landslide');
  assert.equal(ls.length, 2);
  assert.equal(ls[0].sirenTriggered, true);
});

test('status alat tidak dikenal/hilang → level longsor null, tidak menghitung sendiri', () => {
  const d = rec({ hujan: { mm_1jam: 50, mm_24jam: 200 }, tanah: { t1: { kondisi: 'Basah' } } });
  delete d.status;
  assert.equal(run([d]).r.levels.landslide, null);
  assert.equal(run([rec({ status: 'xyz' })]).r.levels.landslide, null);
});

test('banjir: status alat jadi level, indeks hujan tetap dihitung sebagai pembanding', () => {
  const { r } = run([rec({ banjir: { status: 'Siaga', tinggi_air_cm: 80 }, hujan: { mm_1jam: 0, mm_24jam: 0 } })]);
  assert.equal(r.levels.flood, 'siaga');
  assert.equal(r.indices.flood, 0);
  const r2 = run([rec({ banjir: { status: 'Normal', tinggi_air_cm: 1 }, hujan: { mm_1jam: 0, mm_24jam: 150 } })]).r;
  assert.equal(r2.levels.flood, 'normal');
  assert.ok(r2.indices.flood > 75);
});

test('banjir: status "BANJIR" dari firmware (air ≥ 70 cm) = Awas + sirene', () => {
  const { r, alerts } = run([rec(), rec({ waktu: T0 + MIN, banjir: { status: 'BANJIR', tinggi_air_cm: 75 } })]);
  assert.equal(r.levels.flood, 'awas');
  assert.ok(alerts.some(a => a.hazard === 'flood' && a.toLevel === 'awas' && a.sirenTriggered));
  assert.equal(run([rec({ banjir: { status: '--' } })]).r.flood.level, null);
});

test('api terkonfirmasi → Awas + sirene; api_terdeteksi → minimal Waspada', () => {
  const a = run([rec(), rec({ waktu: T0 + MIN, api: true })]);
  assert.equal(a.r.levels.fire, 'awas');
  assert.ok(a.alerts.some(x => x.hazard === 'fire' && x.sirenTriggered));
  const p = run([rec({ api_terdeteksi: true })]).r;
  assert.equal(p.flame.pending, true);
  assert.equal(p.flame.detected, false);
  assert.equal(p.levels.fire, 'waspada');
});

test('null/undefined data tidak membuat normalize error', () => {
  assert.equal(X.normalize('A', null), null);
  assert.equal(X.normalize('A', {}), null);
  const r = X.normalize('A', { waktu: T0 });
  assert.equal(r.soil.state, null);
  assert.equal(r.landslide.level, null);
  assert.deepEqual(r.landslide.reasons, []);
  X.process([r], { thresholds: TH, rain24At: () => null });
});
