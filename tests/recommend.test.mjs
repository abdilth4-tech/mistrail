/*
 * Uji rekomendasi tindakan (assets/js/recommend.js), dipakai web app dan Cloud Function. Jalankan: npm test
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
globalThis.window = globalThis;
require('../assets/js/guide-content.js');
const R = require('../assets/js/recommend.js');
const G = globalThis.MT.guideDefault;
const N = { landslide: 'normal', flood: 'normal', weather: 'normal', fire: 'normal' };

test('semua Normal: key kosong, tanpa templat (tidak perlu AI)', () => {
  assert.equal(R.key(N), '');
  assert.equal(R.worst(N), 'normal');
  assert.equal(R.template(N, G), null);
  assert.equal(R.key({ landslide: null }), '');
});

test('key tidak bergantung urutan dan hanya memuat bahaya aktif', () => {
  const a = Object.assign({}, N, { flood: 'waspada', landslide: 'siaga' });
  assert.equal(R.key(a), 'flood:waspada|landslide:siaga');
  assert.equal(R.worst(a), 'siaga');
  assert.deepEqual(R.active(a), ['landslide', 'flood']);
});

test('templat: bahaya terparah dulu, langkah warga dari Panduan, petugas per level', () => {
  const t = R.template(Object.assign({}, N, { landslide: 'awas', flood: 'waspada' }), G, { id: 'MISTRAIL-1', reason: 'TANAH BERGERAK' });
  assert.equal(t.judul.id, 'AWAS longsor');
  assert.deepEqual(t.warga.map(x => x.id), G.hazards.landslide.awas.actions.slice(0, 3));
  assert.equal(t.petugas.length, 3);
  assert.equal(t.petugas[0].values.id, 'MISTRAIL-1');
  assert.equal(t.alasan.id, 'TANAH BERGERAK');
});

test('templat: bahaya kedua mengisi sisa tempat', () => {
  const t = R.template(Object.assign({}, N, { fire: 'waspada', weather: 'waspada' }), G, {});
  assert.ok(t.warga.length <= 3 && t.warga.length >= 3);
  assert.equal(t.alasan.id, G.hazards.weather.waspada.meaning);
});

test('validasi jawaban AI: rapikan, batasi, tolak format salah', () => {
  const ok = R.validate({ judul: '  Siaga  longsor ', warga: ['a', '', 'b', 'c', 'd', 'e'], petugas: ['x'], alasan: 'karena' });
  assert.deepEqual(ok, { judul: 'Siaga longsor', warga: ['a', 'b', 'c', 'd'], petugas: ['x'], alasan: 'karena' });
  assert.equal(R.validate({ judul: 'x', warga: [], petugas: ['y'] }), null);
  assert.equal(R.validate('teks bebas'), null);
  assert.equal(R.validate(null), null);
});

test('situasi untuk AI: ringkas, tanpa field kosong, waktu WIB', () => {
  const d = { waktu: 1, status: 'SIAGA', alasan: 'Tanah bergeser', geser_deg: 2.3, tanah: { t1: { kondisi: 'Basah' } }, hujan: { mm_1jam: 4, mm_24jam: 38 }, angin: { arah: '---' }, banjir: { status: '--' }, api: false };
  const s = R.situation('MISTRAIL-1', d, Object.assign({}, N, { landslide: 'siaga' }), Date.UTC(2026, 11, 7, 15, 10));
  assert.equal(s.waktu, '22:10 WIB (malam)');
  assert.equal(s.status.longsor, 'siaga');
  assert.equal(s.sensor.geser_deg, 2.3);
  assert.equal(s.sensor.tanah, 'Basah');
  assert.ok(!('status_banjir' in s.sensor) && !('api_terkonfirmasi' in s.sensor) && !('laju_miring_deg_jam' in s.sensor));
  assert.ok(!JSON.stringify(s).includes('rssi'));
});

// ---- Pergantian key Gemini (fetch palsu, key palsu) ----
const ok = (out) => ({ ok: true, status: 200, text: async () => JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(out) }] } }] }) });
const err = (status, body) => ({ ok: false, status, text: async () => JSON.stringify(body) });
const GOOD = { judul: 'Siaga longsor', warga: ['Siapkan tas siaga.'], petugas: ['Pantau alat.'], alasan: 'Geser 2,3°.' };
const SIT = { alat: 'X' };
const NOW = Date.UTC(2026, 11, 7, 3, 0);

test('gemini: key kena kuota harian diistirahatkan sampai reset, lalu pakai key berikutnya', async () => {
  const seen = [];
  const fetch = async (url, o) => { seen.push(o.headers['x-goog-api-key']); return o.headers['x-goog-api-key'] === 'k1' ? err(429, { error: { details: [{ violations: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel' }] }] } }) : ok(GOOD); };
  const r = await R.gemini(['k1', 'k2'], SIT, null, { fetch, now: NOW });
  assert.equal(r.ok, true);
  assert.equal(r.keyIndex, 1);
  assert.deepEqual(seen, ['k1', 'k2']);
  assert.equal(r.state.cool[0], Date.UTC(2026, 11, 7, 8, 0));
  assert.ok(!JSON.stringify(r).includes('k1') && !JSON.stringify(r).includes('k2'), 'key tidak boleh ada di hasil/state');
  // panggilan berikutnya: key #1 dilewati selama istirahat
  seen.length = 0;
  await R.gemini(['k1', 'k2'], SIT, r.state, { fetch, now: NOW + 60000 });
  assert.deepEqual(seen, ['k2']);
});

test('gemini: kuota per menit istirahat ±1 menit; key tidak valid 24 jam; model 404 coba model cadangan', async () => {
  const fetch = async (url, o) => {
    const k = o.headers['x-goog-api-key'];
    if (k === 'k1') return err(429, { error: { status: 'RESOURCE_EXHAUSTED' } });
    if (k === 'k2') return err(400, { error: { message: 'API key not valid. Please pass a valid API key.' } });
    if (url.includes('flash-latest')) return err(404, {});
    return ok(GOOD);
  };
  const r = await R.gemini(['k1', 'k2', 'k3'], SIT, null, { fetch, now: NOW });
  assert.equal(r.ok, true);
  assert.equal(r.model, 'gemini-2.5-flash');
  assert.equal(r.state.cool[0], NOW + 65000);
  assert.equal(r.state.cool[1], NOW + 24 * 3600000);
});

test('gemini: semua key gagal → ok:false (web memakai templat); key diganti → status istirahat direset', async () => {
  const fetch = async () => err(429, { error: { details: [{ violations: [{ quotaId: 'PerDay' }] }] } });
  const r = await R.gemini(['k1', 'k2'], SIT, null, { fetch, now: NOW });
  assert.equal(r.ok, false);
  assert.match(r.error, /kuota/);
  const r2 = await R.gemini(['k3'], SIT, r.state, { fetch: async () => ok(GOOD), now: NOW });
  assert.equal(r2.ok, true);   // daftar key baru: status istirahat lama tidak berlaku
});

test('gemini: jawaban bukan format yang diminta → ok:false', async () => {
  const r = await R.gemini(['k1'], SIT, null, { fetch: async () => ok({ teks: 'bebas' }), now: NOW });
  assert.equal(r.ok, false);
});

test('titik kumpul untuk AI: terdekat dulu, jarak & arah dari alat; tanpa lokasi alat tetap ada nama', () => {
  const alat = { lat: -7.2, lng: 107.7 };
  const pts = [
    { name: 'Lapangan', note: '±500 orang', lat: -7.2, lng: 107.71 },   // ±1,1 km ke timur
    { name: 'Balai Desa', note: '', lat: -7.197, lng: 107.7 },          // ±330 m ke utara
    { name: 'tanpa koordinat' }
  ];
  const p = R.nearPlaces(pts, alat);
  assert.deepEqual(p.map(x => x.nama), ['Balai Desa', 'Lapangan']);
  assert.equal(p[0].arah_dari_alat, 'utara');
  assert.ok(Math.abs(p[0].jarak_m - 334) < 5, String(p[0].jarak_m));
  assert.equal(p[1].arah_dari_alat, 'timur');
  assert.equal(p[1].keterangan, '±500 orang');
  assert.ok(!('keterangan' in p[0]));
  assert.deepEqual(R.nearPlaces(pts, null).map(x => Object.keys(x)), [['nama', 'keterangan'], ['nama']]);
  const s = R.situation('X', {}, { landslide: 'siaga' }, Date.now(), p);
  assert.equal(s.titik_kumpul.length, 2);
  assert.ok(!('titik_kumpul' in R.situation('X', {}, { landslide: 'siaga' })));
});
