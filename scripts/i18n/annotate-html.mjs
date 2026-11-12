#!/usr/bin/env node
/*
 * Alat bantu: tandai otomatis teks HTML yang belum diterjemahkan (data-i18n / data-i18n-html / data-i18n-attr,
 * atau membungkus potongan teks dengan <span data-i18n>). Format sumber lain tidak diubah.
 *   node scripts/i18n/annotate-html.mjs [berkas.html …]   (tanpa argumen: semua *.html di root)
 * Tinjau hasilnya dengan `git diff` — elemen yang isinya diubah JS sebaiknya tidak ditandai.
 */
import fs from 'node:fs';
import { TextNode, HTMLElement } from 'node-html-parser';
import { parseHtml, hasWords, isSkipped, INLINE, TRANSLATABLE_ATTRS, META_NAMES } from './html.mjs';

const SKIP_TAGS = new Set(['script', 'style', 'svg', 'noscript', 'template', 'kbd']);
const TEXT_ONLY_PARENT = new Set(['option', 'title', 'textarea', 'th', 'td', 'label', 'legend', 'caption', 'summary', 'dt', 'dd', 'li', 'p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'b', 'small', 'strong', 'em', 'a', 'button', 'span', 'div']);

const tagOf = (el) => (el.rawTagName || '').toLowerCase();
const isInlineSafe = (el) => {
  if (!(el instanceof HTMLElement)) return true;
  const tag = tagOf(el);
  if (!INLINE.has(tag) || el.hasAttribute('id')) return false;
  if (Object.keys(el.attributes).some(a => a.startsWith('data-') || a === 'style' && tag !== 'span')) return false;
  return el.childNodes.every(isInlineSafe);
};

function annotate(code) {
  const root = parseHtml(code);
  const edits = [];   // {pos, del, ins}
  const startTagEnd = (el) => el.range[0] + 1 + el.rawTagName.length;
  const addAttr = (el, txt) => edits.push({ pos: startTagEnd(el), del: 0, ins: ' ' + txt });

  const walk = (el) => {
    for (const c of el.childNodes) {
      if (!(c instanceof HTMLElement)) continue;
      const tag = tagOf(c);
      if (SKIP_TAGS.has(tag) || isSkipped(c)) continue;
      if (c.hasAttribute('data-i18n') || c.hasAttribute('data-i18n-html')) continue;

      // Atribut
      if (!c.hasAttribute('data-i18n-attr')) {
        const list = tag === 'meta' ? (META_NAMES.includes(c.getAttribute('name') || c.getAttribute('property')) ? ['content'] : []) : TRANSLATABLE_ATTRS;
        const attrs = list.filter(a => { const v = c.getAttribute(a); return v && hasWords(v); });
        if (attrs.length) addAttr(c, `data-i18n-attr="${attrs.join(' ')}"`);
      }

      const kids = c.childNodes;
      const hasText = kids.some(k => k instanceof TextNode && hasWords(k.text));
      const allInline = kids.length && kids.every(isInlineSafe);
      const deepText = hasWords(c.text);
      if (deepText && allInline && TEXT_ONLY_PARENT.has(tag) && (hasText || kids.some(k => k instanceof HTMLElement && tagOf(k) !== 'br'))) {
        const onlyText = kids.every(k => k instanceof TextNode);
        addAttr(c, onlyText ? 'data-i18n' : 'data-i18n-html');
        continue;
      }
      // Campuran: bungkus potongan teks, lalu turun ke anak elemen
      for (const k of kids) {
        if (k instanceof TextNode && hasWords(k.text)) {
          const raw = code.slice(k.range[0], k.range[1]);
          const lead = raw.match(/^\s*/)[0], trail = raw.match(/\s*$/)[0];
          const inner = raw.slice(lead.length, raw.length - trail.length);
          edits.push({ pos: k.range[0], del: raw.length, ins: `${lead}<span data-i18n>${inner}</span>${trail}` });
        }
      }
      walk(c);
    }
  };
  walk(root);
  edits.sort((a, b) => b.pos - a.pos);
  let out = code;
  for (const e of edits) out = out.slice(0, e.pos) + e.ins + out.slice(e.pos + e.del);
  return { out, n: edits.length };
}

const files = process.argv.slice(2).length ? process.argv.slice(2) : fs.readdirSync('.').filter(f => f.endsWith('.html'));
for (const f of files) {
  const src = fs.readFileSync(f, 'utf8');
  const { out, n } = annotate(src);
  if (n) fs.writeFileSync(f, out);
  console.log(`${f}: ${n} penandaan`);
}
