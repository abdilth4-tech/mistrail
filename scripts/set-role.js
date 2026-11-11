#!/usr/bin/env node
/*
 * MISTRAIL — Atur peran pengguna (admin | operator | viewer).
 * Pengguna harus sudah pernah masuk sekali ke web app.
 *
 *   node scripts/set-role.js email@contoh.com admin
 *
 * Kredensial: GOOGLE_APPLICATION_CREDENTIALS (service account) atau ACCESS_TOKEN.
 */
'use strict';
const admin = require('firebase-admin');
const [email, role] = process.argv.slice(2);
if (!email || !['admin', 'operator', 'viewer'].includes(role)) {
  console.error('Pemakaian: node scripts/set-role.js <email> <admin|operator|viewer>');
  process.exit(1);
}
const opts = { projectId: process.env.PROJECT_ID || 'mistrail-id' };
if (process.env.ACCESS_TOKEN) opts.credential = { getAccessToken: async () => ({ access_token: process.env.ACCESS_TOKEN, expires_in: 3000 }) };
admin.initializeApp(opts);

(async () => {
  const user = await admin.auth().getUserByEmail(email);
  await admin.firestore().doc('users/' + user.uid).set({
    name: user.displayName || email, email, role, updatedAt: admin.firestore.FieldValue.serverTimestamp()
  }, { merge: true });
  console.log(`${email} (${user.uid}) sekarang berperan ${role}.`);
})().catch(e => { console.error(e.message); process.exit(1); });
