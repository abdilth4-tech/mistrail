#!/usr/bin/env node
/*
 * Isi msgstr katalog Inggris (src/locales/en/messages.po) dari scripts/translations.en.mjs.
 * Gagal (exit 1) bila ada pesan yang belum punya terjemahan Inggris; memberi peringatan untuk entri tak terpakai.
 */
import fs from 'node:fs';
import { formatter } from '@lingui/format-po';
import EN from '../translations.en.mjs';

const FILE = 'src/locales/en/messages.po';
const po = formatter({ lineNumbers: true });
const ctx = { locale: 'en', sourceLocale: 'id', filename: FILE };
const existing = fs.readFileSync(FILE, 'utf8');
const catalog = await po.parse(existing, ctx);

const missing = [];
const used = new Set();
for (const [id, entry] of Object.entries(catalog)) {
  if (entry.obsolete) continue;
  if (Object.prototype.hasOwnProperty.call(EN, id)) {
    const en = EN[id];
    if (typeof en !== 'string' || !en.trim()) { missing.push(id); continue; }
    entry.translation = en; used.add(id);
  } else missing.push(id);
}
fs.writeFileSync(FILE, await po.serialize(catalog, { ...ctx, existing }));

const unused = Object.keys(EN).filter(k => !used.has(k));
if (unused.length) console.warn(`⚠ ${unused.length} terjemahan di translations.en.mjs tidak dipakai lagi:\n` + unused.map(k => '   · ' + JSON.stringify(k)).join('\n'));
if (missing.length) {
  console.error(`✖ ${missing.length} pesan belum diterjemahkan ke Inggris (tambahkan ke scripts/translations.en.mjs):\n` + missing.map(k => '   · ' + JSON.stringify(k)).join('\n'));
  process.exit(1);
}
console.log(`✔ ${used.size} pesan Inggris tersinkron ke ${FILE}`);
