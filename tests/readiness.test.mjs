/*
 * Uji kesiapsiagaan harian (pola beberapa hari terakhir). Jalankan: npm test
 * Ambang dibaca dari objek konfigurasi asli (assets/js/config.js → MT.config.readiness).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
globalThis.window = globalThis;
require('../assets/js/config.js');
const X = require('../assets/js/indices.js');
const R = globalThis.MT.config.readiness;
const LS = globalThis.MT.config.landslide;
const H = 3600000, DAY = 24 * H;
const NOW = 1796032620000;

/** Bacaan RTDB minimal. */
function rd({ ts, t1 = 20, h24 = 0, geser } = {}) {
  const d = { waktu: ts, tanah: { t1: t1 === null ? null : { persen: t1, raw: 2000 } }, hujan: { mm_10mnt: 0, mm_1jam: 0, mm_24jam: h24 } };
  if (geser !== undefined) d.geser_deg = geser;
  return X.normalize('NODE1', d);
}
/** Sampel tiap 3 jam selama `days` hari; f(k, j) → field bacaan untuk hari k, sampel j (j = 0 di akhir hari). */
function series(days, f) {
  const out = [];
  for (let k = 0; k < days; k++) for (let j = 0; j < 8; j++) out.push(rd(Object.assign({ ts: NOW - k * DAY - j * 3 * H }, f(k, j))));
  return out;
}
const run = (list, o) => X.readiness(list, NOW, R, LS, o);

test('tanpa data: level null (data belum cukup), tidak dianggap rendah', () => {
  const r = run([]);
  assert.equal(r.level, null);
  assert.equal(r.partial, true);
  assert.equal(r.api, null);
});

test('7 hari kering & tanah lembap: RENDAH', () => {
  const r = run(series(7, () => ({ t1: 40, h24: 0 })), { daysNoRain: 2 });
  assert.equal(r.level, 'rendah');
  assert.equal(r.dataDays, 7);
  assert.equal(r.wetDays, 0);
  assert.equal(r.api, 0);
});

test('hujan harian dibaca dari mm_24jam di akhir tiap jendela 24 jam, API memakai bobot decay', () => {
  // hujan 30 mm/hari selama 3 hari terakhir
  const r = run(series(7, (k, j) => ({ t1: 40, h24: k < 3 && j === 0 ? 30 : 0 })));
  assert.deepEqual(r.days.slice(0, 4).map(d => d.rain), [30, 30, 30, 0]);
  assert.equal(r.sum, 90);
  assert.equal(r.api, Math.round((30 + 30 * R.decay + 30 * R.decay ** 2) * 10) / 10);
  assert.equal(r.level, 'sedang');   // API ≈ 77 mm ≥ apiSedang
});

test('hujan anteseden besar: TINGGI', () => {
  const r = run(series(7, (k, j) => ({ t1: 40, h24: k < 4 && j === 0 ? 50 : 0 })));
  assert.ok(r.api >= R.apiTinggi, 'api=' + r.api);
  assert.equal(r.level, 'tinggi');
});

test('tanah tidak sempat kering dihitung beruntun dari hari ini; satu hari kering memutus hitungan', () => {
  const wet = LS.soilWet + 5;
  const r = run(series(7, k => ({ t1: k === 2 ? 20 : wet })));
  assert.equal(r.wetDays, 2);
  assert.equal(r.level, 'sedang');
  const r2 = run(series(7, () => ({ t1: wet })));
  assert.equal(r2.wetDays, 7);
  assert.equal(r2.level, 'tinggi');
});

test('kelembapan terendah hari itu yang dipakai: satu bacaan kering membuat hari itu tidak dihitung basah', () => {
  const r = run(series(7, (k, j) => ({ t1: k === 0 && j === 5 ? LS.soilWet - 1 : LS.soilWet + 10 })));
  assert.equal(r.wetDays, 0);
});

test('null tidak dianggap 0: tanah null tidak membuat hari basah atau kering', () => {
  const r = run(series(7, () => ({ t1: null })));
  assert.equal(r.wetDays, 0);
  assert.ok(r.days.every(d => d.soilMin === null));
  const sum = run(series(7, () => ({ t1: 40, h24: null })));
  assert.equal(sum.api, null);
});

test('geser merayap di bawah ambang SIAGA real-time tetap terdeteksi', () => {
  // naik 0,2°/hari dari 0,1° → 1,3° dalam 6 hari
  const r = run(series(7, k => ({ t1: 40, geser: Math.round((0.1 + (6 - k) * 0.2) * 10) / 10 })));
  assert.equal(r.creep, 1.2);
  assert.equal(r.level, 'tinggi');
  assert.ok(r.creep < LS.shiftSiaga + 0);
});

test('geser turun tidak dihitung sebagai rayapan', () => {
  const r = run(series(7, k => ({ t1: 40, geser: 0.1 * k })));
  assert.equal(r.creep, 0);
});

test('dua faktor longsor sedang → TINGGI', () => {
  const r = run(series(7, (k, j) => ({ t1: k < 2 ? LS.soilWet + 5 : 40, h24: k < 3 && j === 0 ? 30 : 0 })));
  assert.equal(r.factors.filter(f => f.level === 'sedang').length, 2);
  assert.equal(r.level, 'tinggi');
});

test('kering beruntun (kebakaran) dari hari tanpa hujan', () => {
  assert.equal(run(series(7, () => ({ t1: 20 })), { daysNoRain: R.dryDaysSedang }).level, 'sedang');
  assert.equal(run(series(7, () => ({ t1: 20 })), { daysNoRain: R.dryDaysTinggi }).level, 'tinggi');
});

test('riwayat kurang dari minDays tanpa pola: level null; dengan pola kuat tetap memberi tanda', () => {
  const few = series(1, () => ({ t1: 40 }));
  assert.equal(run(few).level, null);
  const heavy = series(1, (k, j) => ({ t1: 40, h24: j === 0 ? R.apiTinggi : 0 }));
  const r = run(heavy);
  assert.equal(r.partial, true);
  assert.equal(r.level, 'tinggi');
});

test('bacaan di luar jendela hari diabaikan', () => {
  const r = run([rd({ ts: NOW - (R.days + 1) * DAY, t1: 99, h24: 500 }), rd({ ts: NOW + H, t1: 99, h24: 500 })]);
  assert.equal(r.dataDays, 0);
  assert.equal(r.api, null);
});
