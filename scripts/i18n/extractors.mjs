/*
 * MISTRAIL i18n — extractor khusus Lingui.
 *  - html: membaca atribut data-i18n / data-i18n-html / data-i18n-attr (lihat html.mjs).
 *  - js:   membaca panggilan t('…') dan tm('…') (juga MT.t / MT.tm) dengan argumen pertama string literal.
 * ID pesan = teks bahasa Indonesia; sama dengan yang dicari runtime (assets/js/i18n.js).
 */
import path from 'node:path';
import { parseHtml, collectMessages } from './html.mjs';

const rel = (f) => path.relative(process.cwd(), f).split(path.sep).join('/');
const lineOf = (code, idx) => code.slice(0, idx).split('\n').length;

export const htmlExtractor = {
  match: (f) => f.endsWith('.html'),
  extract(filename, code, onMessageExtracted) {
    const root = parseHtml(code);
    for (const m of collectMessages(root)) {
      const at = m.el.range ? lineOf(code, m.el.range[0]) : 1;
      onMessageExtracted({ id: m.id, origin: [rel(filename), at], comment: m.kind === 'html' ? 'HTML: pertahankan tag apa adanya' : undefined });
    }
  }
};

// t('…'), tm("…"), MT.t(`…`) — literal tanpa interpolasi ${}
const CALL = /(?<![\w$.])(?:MT\.)?(t|tm)\(\s*(?:'((?:\\.|[^'\\])*)'|"((?:\\.|[^"\\])*)"|`((?:\\.|[^`\\$])*)`)\s*[,)]/g;
export function unescapeJs(s) {
  return s.replace(/\\(u\{[0-9a-fA-F]+\}|u[0-9a-fA-F]{4}|x[0-9a-fA-F]{2}|.)/g, (_, e) => {
    if (e[0] === 'u') return String.fromCodePoint(parseInt(e.replace(/[u{}]/g, ''), 16));
    if (e[0] === 'x') return String.fromCharCode(parseInt(e.slice(1), 16));
    return { n: '\n', t: '\t', r: '\r', '0': '\0' }[e] ?? e;
  });
}
export function* jsCalls(code) {
  for (const m of code.matchAll(CALL)) yield { id: unescapeJs(m[2] ?? m[3] ?? m[4]), index: m.index };
}

export const jsExtractor = {
  match: (f) => /\.js$/.test(f) && !/[\\/]vendor[\\/]|i18n-catalogs\.js$/.test(f),
  extract(filename, code, onMessageExtracted) {
    for (const c of jsCalls(code)) onMessageExtracted({ id: c.id, origin: [rel(filename), lineOf(code, c.index)] });
  }
};
