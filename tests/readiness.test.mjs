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
const H = 3600000, DAY = 24 * H;
const NOW = 1796032620000;

/** Bacaan RTDB minimal. soil: 'Basah' | 'Kering' | null */
function rd({ ts, soil = 'Kering', h24 = 0, geser } = {}) {
  const d = { waktu: ts, tanah: { t1: soil === null ? { mode: 'digital' } : { kondisi: soil, mode: 'digital' } }, hujan: { mm_10mnt: 0, mm_1jam: 0, mm_24jam: h24 } };
  if (geser !== undefined) d.geser_deg = geser;
  return X.normalize('NODE1', d);
}
/** Sampel tiap jam selama `days` hari; f(k, j) → field bacaan untuk hari k, sampel j (j = 0 di akhir hari, 0–23). */
function series(days, f, perDay = 24) {
  const out = [];
  for (let k = 0; k < days; k++) for (let j = 0; j < perDay; j++) out.push(rd(Object.assign({ ts: NOW - k * DAY - j * (DAY / perDay) }, f(k, j))));
  return out;
}
const run = (list, o) => X.readiness(list, NOW, R, o);
const B = 'Basah', K = 'Kering';

test('tanpa data: level null (data belum cukup), tidak dianggap rendah', () => {
  const r = run([]);
  assert.equal(r.level, null);
  assert.equal(r.partial, true);
  assert.equal(r.api, null);
});

test('7 hari kering & tanah lembap: RENDAH', () => {
  const r = run(series(7, () => ({ h24: 0 })), { daysNoRain: 2 });
  assert.equal(r.level, 'rendah');
  assert.equal(r.dataDays, 7);
  assert.equal(r.wetDays, 0);
  assert.equal(r.api, 0);
});

test('hujan harian dibaca dari mm_24jam di akhir tiap jendela 24 jam, API memakai bobot decay', () => {
  // hujan 30 mm/hari selama 3 hari terakhir
  const r = run(series(7, (k, j) => ({ h24: k < 3 && j === 0 ? 30 : 0 })));
  assert.deepEqual(r.days.slice(0, 4).map(d => d.rain), [30, 30, 30, 0]);
  assert.equal(r.sum, 90);
  assert.equal(r.api, Math.round((30 + 30 * R.decay + 30 * R.decay ** 2) * 10) / 10);
  assert.equal(r.level, 'sedang');   // API ≈ 77 mm ≥ apiSedang
});

test('hujan anteseden besar: TINGGI', () => {
  const r = run(series(7, (k, j) => ({ h24: k < 4 && j === 0 ? 50 : 0 })));
  assert.ok(r.api >= R.apiTinggi, 'api=' + r.api);
  assert.equal(r.level, 'tinggi');
});

test('hari basah berturut-turut dari hari ini; satu hari kering memutus hitungan', () => {
  const r = run(series(7, k => ({ soil: k === 2 ? K : B })));
  assert.equal(r.wetDays, 2);
  assert.equal(r.level, 'sedang');
  const r2 = run(series(7, () => ({ soil: B })));
  assert.equal(r2.wetDays, 7);
  assert.equal(r2.level, 'tinggi');
});

test('hari basah bila ≥ 80% bacaan Basah (bukan harus semuanya)', () => {
  // 20 dari 24 (83%) Basah → basah; 19 dari 24 (79%) → kering
  const at = (n) => run(series(7, (k, j) => ({ soil: j < n ? B : K }))).days[0];
  assert.equal(at(20).wet, true);
  assert.equal(at(19).wet, false);
  assert.equal(run(series(7, (k, j) => ({ soil: j < 20 ? B : K }))).wetDays, 7);
});

/** Deret Basah 7 hari; hari ke-1 hanya `hours` jam berdata dan isinya Kering semua (alat mati sisanya). */
function gap(hours) {
  const dayOf = (r) => Math.floor((NOW - r.ts) / DAY);
  const l = series(7, () => ({ soil: B })).filter(r => dayOf(r) !== 1 || (NOW - DAY - r.ts) / H < hours);
  l.forEach(r => { if (dayOf(r) === 1) r.soil.state = 'kering'; });
  return l;
}
test('hari dengan data < 50% dilewati: tidak dihitung dan tidak memutus hitungan', () => {
  const r = run(gap(11));
  assert.equal(r.days[1].wet, null);
  assert.equal(r.days[1].cover, Math.round(11 / 24 * 100) / 100);
  assert.equal(r.wetDays, 6);
  // tepat 50% (12 jam) sudah dihitung → Kering memutus
  assert.equal(run(gap(12)).days[1].wet, false);
  assert.equal(run(gap(12)).wetDays, 1);
});

test('cakupan dihitung per slot jam, bukan jumlah bacaan: bacaan rapat di 2 jam saja tetap < 50%', () => {
  const dense = [];
  for (let k = 0; k < 7; k++) for (let m = 0; m < 120; m += 5) dense.push(rd({ ts: NOW - k * DAY - m * 60000, soil: B }));
  const r = run(dense);
  assert.ok(r.days.every(d => d.wet === null));
  assert.equal(r.wetDays, 0);
});

test('tanah tanpa kondisi tidak dianggap basah maupun kering', () => {
  const r = run(series(7, () => ({ soil: null })));
  assert.equal(r.wetDays, 0);
  assert.ok(r.days.every(d => d.wet === null && d.soilN === 0));
  const sum = run(series(7, () => ({ h24: null })));
  assert.equal(sum.api, null);
});

test('geser merayap di bawah ambang SIAGA real-time tetap terdeteksi', () => {
  // naik 0,2°/hari dari 0,1° → 1,3° dalam 6 hari
  const r = run(series(7, k => ({ geser: Math.round((0.1 + (6 - k) * 0.2) * 10) / 10 })));
  assert.equal(r.creep, 1.2);
  assert.equal(r.level, 'tinggi');
});

test('geser turun tidak dihitung sebagai rayapan', () => {
  const r = run(series(7, k => ({ geser: 0.1 * k })));
  assert.equal(r.creep, 0);
});

test('dua faktor longsor sedang → TINGGI', () => {
  const r = run(series(7, (k, j) => ({ soil: k < 2 ? B : K, h24: k < 3 && j === 0 ? 30 : 0 })));
  assert.equal(r.factors.filter(f => f.level === 'sedang').length, 2);
  assert.equal(r.level, 'tinggi');
});

test('kering beruntun (kebakaran) dari hari tanpa hujan', () => {
  assert.equal(run(series(7, () => ({})), { daysNoRain: R.dryDaysSedang }).level, 'sedang');
  assert.equal(run(series(7, () => ({})), { daysNoRain: R.dryDaysTinggi }).level, 'tinggi');
});

test('riwayat kurang dari minDays tanpa pola: level null; dengan pola kuat tetap memberi tanda', () => {
  const few = series(1, () => ({}));
  assert.equal(run(few).level, null);
  const heavy = series(1, (k, j) => ({ h24: j === 0 ? R.apiTinggi : 0 }));
  const r = run(heavy);
  assert.equal(r.partial, true);
  assert.equal(r.level, 'tinggi');
});

test('bacaan di luar jendela hari diabaikan', () => {
  const r = run([rd({ ts: NOW - (R.days + 1) * DAY, soil: B, h24: 500 }), rd({ ts: NOW + H, soil: B, h24: 500 })]);
  assert.equal(r.dataDays, 0);
  assert.equal(r.api, null);
});
