#!/usr/bin/env node
/*
 * Pengecekan cakupan terjemahan HTML: setiap teks/atribut yang terlihat pengguna harus ditandai
 * data-i18n / data-i18n-html / data-i18n-attr (atau translate="no"). Exit 1 bila ada yang lolos.
 * Teks di JS dijaga oleh aturan ESLint `mistrail/no-untranslated` (scripts/eslint/no-untranslated.mjs).
 */
import fs from 'node:fs';
import { parseHtml, findUntranslated } from './html.mjs';

let total = 0;
for (const f of fs.readdirSync('.').filter(f => f.endsWith('.html')).sort()) {
  const src = fs.readFileSync(f, 'utf8');
  const problems = findUntranslated(parseHtml(src));
  for (const m of src.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*type="importmap")[^>]*>([\s\S]*?)<\/script>/g))
    if (m[1].trim().length > 120) problems.push({ where: 'skrip inline', text: 'pindahkan ke assets/js/pages/*.js agar diperiksa ESLint & diekstrak Lingui' });
  for (const p of problems) console.error(`✖ ${f}: ${p.where} belum diterjemahkan → ${JSON.stringify(p.text.slice(0, 90))}`);
  total += problems.length;
}
if (total) { console.error(`\n${total} teks HTML belum ditandai untuk terjemahan.`); process.exit(1); }
console.log('✔ Semua teks HTML sudah ditandai untuk terjemahan');
