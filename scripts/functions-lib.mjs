// Salin modul web yang dipakai Cloud Function ke functions/lib/ (dijalankan sebelum deploy functions).
import { mkdirSync, copyFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'functions', 'lib');
mkdirSync(out, { recursive: true });
for (const f of ['indices.js', 'recommend.js', 'guide-content.js']) copyFileSync(join(root, 'assets', 'js', f), join(out, f));
console.log('✔ functions/lib diperbarui');
