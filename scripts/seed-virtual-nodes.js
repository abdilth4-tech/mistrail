#!/usr/bin/env node
/*
 * MISTRAIL — Seed node virtual ke Firestore (bagian 7 spesifikasi).
 *
 *   npm install firebase-admin
 *   set GOOGLE_APPLICATION_CREDENTIALS=path\ke\service-account.json
 *   node scripts/seed-virtual-nodes.js            (ke project dari kredensial)
 *   node scripts/seed-virtual-nodes.js --dry-run  (hanya hitung, tidak menulis)
 *
 * - Membuat 11 node virtual (isVirtual: true) + 72 jam bacaan tiap 10 menit (plus 4 hari latar).
 * - Menghapus data virtual lama dulu, sehingga aman dijalankan ulang.
 * - TIDAK PERNAH menyentuh node fisik (isVirtual: false) maupun bacaannya.
 */
'use strict';
const path = require('path');
const sim = require(path.join(__dirname, '..', 'assets', 'js', 'simulator.js'));

const ORIGIN = { lat: -7.2150, lng: 107.7350 };   // samakan dengan assets/js/config.js
const THRESHOLDS = { levels: { waspada: 25, siaga: 50, awas: 75 }, sirenIndex: 75, staleAfterMinutes: 20 };
const DRY = process.argv.includes('--dry-run');

async function main() {
  // Semua 12 node dibuat virtual (node fisik memakai ID sendiri dari gateway). 4 hari riwayat agar hemat kuota tulis.
  const data = sim.generate({ origin: ORIGIN, thresholds: THRESHOLDS, scenarioEnd: Date.now(), physicalId: null, days: 4, gatewayName: 'Gateway [NAMA DESA]' });
  const virtual = data.nodes.filter(n => n.isVirtual);
  const vIds = new Set(virtual.map(n => n.id));
  const nReadings = virtual.reduce((s, n) => s + data.readings[n.id].length, 0);
  console.log(`Node virtual: ${virtual.length}, bacaan: ${nReadings}, peringatan: ${data.alerts.filter(a => vIds.has(a.nodeId)).length}`);
  if (DRY) return;

  const admin = require('firebase-admin');
  // Kredensial: GOOGLE_APPLICATION_CREDENTIALS (service account), atau ACCESS_TOKEN (OAuth token pemilik project).
  const opts = { projectId: process.env.PROJECT_ID || 'mistrail-id' };
  if (process.env.ACCESS_TOKEN) opts.credential = { getAccessToken: async () => ({ access_token: process.env.ACCESS_TOKEN, expires_in: 3000 }) };
  admin.initializeApp(opts);
  const db = admin.firestore();
  const TS = ms => (ms == null ? null : admin.firestore.Timestamp.fromMillis(ms));

  // Lindungi node fisik: jangan timpa ID yang sudah dipakai node fisik.
  const existing = await db.collection('nodes').get();
  for (const d of existing.docs) {
    if (d.data().isVirtual === false && vIds.has(d.id)) {
      console.log(`Lewati ${d.id}: sudah dipakai node fisik.`);
      vIds.delete(d.id);
    }
  }

  // 1) Hapus data virtual lama
  const oldVirtual = existing.docs.filter(d => d.data().isVirtual === true);
  for (const d of oldVirtual) await db.recursiveDelete(d.ref);
  const oldIds = new Set(oldVirtual.map(d => d.id).concat([...vIds]));
  for (const col of ['alerts']) {
    const snap = await db.collection(col).get();
    await deleteDocs(db, snap.docs.filter(d => oldIds.has(d.data().nodeId)));
  }
  const se = await db.collection('sirenEvents').get();
  await deleteDocs(db, se.docs.filter(d => d.data().reason && oldIds.has(d.data().reason.nodeId)));
  console.log(`Data virtual lama dihapus (${oldVirtual.length} node).`);

  // 2) Tulis node + bacaan
  const writer = db.bulkWriter();
  const conv = r => r && Object.assign({}, r, { ts: TS(r.ts), receivedAt: TS(r.receivedAt) });
  for (const n of virtual) {
    if (!vIds.has(n.id)) continue;
    const ref = db.collection('nodes').doc(n.id);
    writer.set(ref, Object.assign({}, n, { installedAt: TS(n.installedAt), lastSeenAt: TS(n.lastSeenAt), latest: conv(n.latest) }));
    for (const r of data.readings[n.id]) writer.set(ref.collection('readings').doc(String(r.ts)), conv(r));
  }
  for (const a of data.alerts) if (vIds.has(a.nodeId)) writer.set(db.collection('alerts').doc(a.id), Object.assign({}, a, { ts: TS(a.ts) }));
  for (const e of data.sirenEvents) if (vIds.has(e.reason.nodeId)) writer.set(db.collection('sirenEvents').doc(e.id), Object.assign({}, e, { onAt: TS(e.onAt), offAt: TS(e.offAt) }));
  writer.set(db.doc('analysis/latest'), data.analysis);
  for (const g of data.gateways) {
    const ref = db.collection('gateways').doc(g.id);
    if (!(await ref.get()).exists || process.argv.includes('--gateway')) {
      writer.set(ref, Object.assign({}, g, { lastSeenAt: TS(g.lastSeenAt), lastUploadAt: TS(g.lastUploadAt), siren: Object.assign({}, g.siren, { since: TS(g.siren.since) }) }));
    }
  }
  // Ringkasan publik untuk Panduan warga (tanpa data teknis)
  const hazards = {};
  for (const hz of ['landslide', 'flood', 'weather', 'fire']) {
    const order = ['normal', 'waspada', 'siaga', 'awas'];
    let best = null;
    for (const n of data.nodes) if (n.latest) {
      const lv = n.latest.levels[hz], v = n.latest.indices[hz];
      if (!best || order.indexOf(lv) > order.indexOf(best.level) || (lv === best.level && v > best.value)) best = { level: lv, value: v };
    }
    hazards[hz] = best;
  }
  writer.set(db.doc('public/status'), { hazards, updatedAt: Math.max(...data.nodes.map(n => n.lastSeenAt || 0)), sirenOn: data.gateways[0].siren.on });
  const th = await db.doc('settings/thresholds').get();
  if (!th.exists) writer.set(db.doc('settings/thresholds'), Object.assign({}, THRESHOLDS, { updatedAt: admin.firestore.FieldValue.serverTimestamp(), updatedBy: 'seed-virtual-nodes' }));
  await writer.close();
  console.log('Selesai.');
}

async function deleteDocs(db, docs) {
  for (let i = 0; i < docs.length; i += 400) {
    const b = db.batch();
    docs.slice(i, i + 400).forEach(d => b.delete(d.ref));
    await b.commit();
  }
}

main().catch(e => { console.error(e); process.exit(1); });
