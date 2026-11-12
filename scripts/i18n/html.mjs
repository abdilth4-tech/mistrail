/*
 * MISTRAIL i18n — aturan bersama untuk HTML (dipakai extractor Lingui, anotator, dan pemeriksa cakupan).
 *
 * Konvensi markup:
 *   data-i18n          → seluruh teks elemen adalah satu pesan (elemen hanya berisi teks).
 *   data-i18n-html     → isi elemen (teks + tag inline sederhana) adalah satu pesan berformat HTML.
 *   data-i18n-attr="placeholder aria-label …" → nilai atribut-atribut tsb. masing-masing satu pesan.
 *   translate="no" / data-i18n-skip → elemen beserta isinya tidak diterjemahkan.
 * ID pesan = teks bahasa Indonesia apa adanya (spasi dirapatkan), sama persis dengan yang dihitung runtime.
 */
import { parse, TextNode, HTMLElement } from 'node-html-parser';

export const TRANSLATABLE_ATTRS = ['placeholder', 'aria-label', 'title', 'alt'];
export const META_NAMES = ['description', 'og:title', 'og:description'];
const SKIP_TAGS = new Set(['script', 'style', 'svg', 'noscript', 'template', 'kbd']);
const VOID = new Set(['br', 'img', 'wbr', 'hr', 'input']);
/** Tag inline yang boleh berada di dalam pesan data-i18n-html. */
export const INLINE = new Set(['b', 'strong', 'em', 'i', 'small', 'code', 'br', 'span', 'a', 'u', 'sup', 'sub', 'mark', 'abbr']);

export const norm = (s) => String(s).replace(/\s+/g, ' ').trim();
export const hasWords = (s) => /\p{L}{2,}/u.test(s);

export function parseHtml(code) {
  return parse(code, { comment: false, lowerCaseTagName: true, blockTextElements: { script: true, style: true, noscript: true, pre: true } });
}

const escText = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\u00a0/g, '&nbsp;');
const escAttr = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/\u00a0/g, '&nbsp;');

/** Serialisasi kanonik isi elemen — identik dengan `element.innerHTML` di peramban (lalu dirapatkan). */
export function canonInner(el) {
  let out = '';
  for (const c of el.childNodes) {
    if (c instanceof TextNode) out += escText(c.text);            // .text = sudah di-decode entitasnya
    else if (c instanceof HTMLElement) {
      const tag = c.rawTagName.toLowerCase();
      const attrs = Object.entries(c.attributes).map(([k, v]) => ` ${k.toLowerCase()}="${escAttr(v)}"`).join('');
      out += `<${tag}${attrs}>` + (VOID.has(tag) ? '' : canonInner(c) + `</${tag}>`);
    }
  }
  return out;
}

export const isSkipped = (el) => el.hasAttribute && (el.hasAttribute('translate') && el.getAttribute('translate') === 'no' || el.hasAttribute('data-i18n-skip'));

/** Kumpulkan semua pesan dari dokumen HTML. */
export function collectMessages(root) {
  const out = [];
  const walk = (el) => {
    for (const c of el.childNodes) {
      if (!(c instanceof HTMLElement)) continue;
      const tag = c.rawTagName ? c.rawTagName.toLowerCase() : '';
      if (SKIP_TAGS.has(tag) || isSkipped(c)) continue;
      if (c.hasAttribute('data-i18n')) out.push({ id: norm(c.text), kind: 'text', el: c });
      else if (c.hasAttribute('data-i18n-html')) out.push({ id: norm(canonInner(c)), kind: 'html', el: c });
      const attrs = (c.getAttribute('data-i18n-attr') || '').split(/[\s,]+/).filter(Boolean);
      for (const a of attrs) { const v = c.getAttribute(a); if (v != null && norm(v)) out.push({ id: norm(v), kind: 'attr:' + a, el: c }); }
      if (!c.hasAttribute('data-i18n') && !c.hasAttribute('data-i18n-html')) walk(c);
    }
  };
  walk(root);
  return out;
}

/**
 * Cari teks/atribut yang terlihat pengguna tetapi belum ditandai.
 * @returns {{text:string, where:string}[]}
 */
export function findUntranslated(root) {
  const problems = [];
  const walk = (el, covered) => {
    for (const c of el.childNodes) {
      if (c instanceof TextNode) {
        if (!covered && hasWords(c.text) && !/^\s*<!doctype/i.test(c.text)) problems.push({ text: norm(c.text), where: 'teks' });
        continue;
      }
      if (!(c instanceof HTMLElement)) continue;
      const tag = c.rawTagName ? c.rawTagName.toLowerCase() : '';
      if (SKIP_TAGS.has(tag) || isSkipped(c)) continue;
      const marked = (c.getAttribute('data-i18n-attr') || '').split(/[\s,]+/).filter(Boolean);
      const attrList = tag === 'meta' ? (META_NAMES.includes(c.getAttribute('name') || c.getAttribute('property')) ? ['content'] : []) : TRANSLATABLE_ATTRS;
      for (const a of attrList) {
        const v = c.getAttribute(a);
        if (v && hasWords(v) && !marked.includes(a)) problems.push({ text: norm(v), where: `atribut ${a} <${tag}>` });
      }
      walk(c, covered || c.hasAttribute('data-i18n') || c.hasAttribute('data-i18n-html'));
    }
  };
  walk(root, false);
  return problems;
}
