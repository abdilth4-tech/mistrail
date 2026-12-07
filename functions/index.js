/*
 * MISTRAIL — Cloud Function `rekomendasi` (OPSIONAL — butuh paket Blaze).
 *
 * Saat ini rekomendasi AI dibuat dari browser admin/operator (assets/js/store.js → aiAutoGenerate).
 * Fungsi ini versi server dari proses yang sama: berjalan 24 jam tanpa perlu ada yang membuka web.
 * Logika (key situasi, panggilan Gemini + pergantian key, validasi) sama persis: assets/js/recommend.js.
 *
 * Dipicu setiap /mistrail/{alat}/terkini berubah; AI hanya dipanggil bila situasi bahaya BERUBAH.
 * Key Gemini dibaca dari Firestore secrets/gemini (diisi admin di halaman Pengaturan).
 */
const { onValueWritten } = require('firebase-functions/v2/database');
const logger = require('firebase-functions/logger');
const admin = require('firebase-admin');

// Salinan modul web (disalin oleh scripts/functions-lib.mjs saat deploy)
global.window = global;
require('./lib/guide-content.js');
const X = require('./lib/indices.js');
const R = require('./lib/recommend.js');

admin.initializeApp();
const db = admin.firestore();
const DEFAULT_LEVELS = { waspada: 25, siaga: 50, awas: 75 };
const today = () => new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);   // tanggal WIB

/** Ambil jatah panggilan harian (transaksi). false bila batas harian sudah habis. */
async function takeQuota() {
  const ref = db.doc('aiState/quota');
  return db.runTransaction(async tx => {
    const s = (await tx.get(ref)).data() || {};
    const day = today(), count = s.day === day ? s.count || 0 : 0;
    if (count >= R.DAILY_LIMIT) return false;
    tx.set(ref, { day, count: count + 1 }, { merge: true });
    return true;
  });
}

exports.rekomendasi = onValueWritten({
  ref: '/mistrail/{alat}/terkini',
  instance: 'mistrail-id-default-rtdb',
  region: 'asia-southeast1',
  maxInstances: 2,
  timeoutSeconds: 120,
  memory: '256MiB'
}, async (event) => {
  const d = event.data.after.val();
  if (!d || d.waktu == null) return;
  const id = String(event.params.alat).toUpperCase();

  const thr = (await db.doc('settings/thresholds').get()).data() || {};
  const r = X.normalize(id, d);
  X.process([r], { thresholds: { levels: thr.levels || DEFAULT_LEVELS, sirenIndex: thr.sirenIndex || 75 }, rain24At: () => null });
  const levels = r.levels;
  const key = R.key(levels);

  const ref = db.doc('recommendations/' + id);
  const prev = (await ref.get()).data();
  const base = { id, key, levels, worst: R.worst(levels), reason: r.deviceReason || null, statusAt: d.waktu };
  const stamp = () => admin.firestore.FieldValue.serverTimestamp();

  if (!key) {   // aman: tanpa AI
    if (!prev || prev.key !== '') await ref.set(Object.assign(base, { source: 'aman', at: stamp() }));
    return;
  }
  if (prev && prev.key === key) {
    const at = prev.at && prev.at.toMillis ? prev.at.toMillis() : 0;
    if (prev.source === 'ai' || Date.now() - at < R.RETRY_AFTER_FAIL_MS) return;
  }
  if (!(await db.doc('nodes/' + id).get()).exists) return;   // hanya alat yang sudah ditambahkan admin

  let doc;
  const secret = (await db.doc('secrets/gemini').get()).data();
  const keys = (secret && Array.isArray(secret.apiKeys) ? secret.apiKeys : []).filter(Boolean);
  if (!keys.length) doc = Object.assign(base, { source: 'template', error: 'belum ada key Gemini' });
  else if (!(await takeQuota())) doc = Object.assign(base, { source: 'template', error: `batas harian ${R.DAILY_LIMIT} panggilan AI tercapai` });
  else {
    const stRef = db.doc('aiState/gemini');
    const node = (await db.doc('nodes/' + id).get()).data() || {};
    const ap = (await db.collection('assemblyPoints').get()).docs.map(x => x.data());
    const places = R.nearPlaces(ap, node.location);
    const out = await R.gemini(keys, R.situation(id, d, levels, Date.now(), places), (await stRef.get()).data() || null);
    await stRef.set(out.state);
    if (out.ok) {
      doc = Object.assign(base, { source: 'ai', model: out.model }, out.data);
      logger.info(`[rekomendasi] ${id} ${key} → AI (key #${out.keyIndex + 1}, ${out.model})`, { usage: out.usage });
    } else {
      doc = Object.assign(base, { source: 'template', error: String(out.error).slice(0, 200) });
      logger.warn(`[rekomendasi] ${id} ${key} → templat: ${out.error}`);
    }
  }
  doc.at = stamp();
  await ref.set(doc);
});
