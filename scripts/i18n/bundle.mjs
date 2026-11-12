#!/usr/bin/env node
/*
 * Siapkan berkas runtime statis (tanpa build step saat deploy/akses):
 *  1) assets/js/vendor/lingui-core.js  — @lingui/core dibundel IIFE → window.LinguiCore
 *  2) assets/js/i18n-catalogs.js       — katalog hasil `lingui compile` (id & en) → window.MT_I18N_CATALOGS
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

await build({
  stdin: { contents: "export { setupI18n } from '@lingui/core';", resolveDir: process.cwd() },
  bundle: true, minify: true, format: 'iife', globalName: 'LinguiCore', target: 'es2019',
  define: { 'process.env.NODE_ENV': '"production"' },
  outfile: 'assets/js/vendor/lingui-core.js', logLevel: 'warning',
  banner: { js: '/* @lingui/core (MIT) — dibundel oleh scripts/i18n/bundle.mjs; jangan disunting manual */' }
});

const out = {};
for (const loc of ['id', 'en']) {
  const file = path.resolve(`src/locales/${loc}/messages.mjs`);
  if (!fs.existsSync(file)) throw new Error(`Katalog terkompilasi tidak ada: ${file} (jalankan "npm run i18n:compile")`);
  const mod = await import(pathToFileURL(file).href + '?t=' + Date.now());
  out[loc] = mod.messages;
}
fs.writeFileSync('assets/js/i18n-catalogs.js',
  '/* Dibuat otomatis oleh scripts/i18n/bundle.mjs dari src/locales/*.po — jangan disunting manual. */\n' +
  'window.MT_I18N_CATALOGS = ' + JSON.stringify(out) + ';\n');
console.log(`✔ Runtime Lingui & katalog (${Object.keys(out.id).length} pesan) siap di assets/js/`);
