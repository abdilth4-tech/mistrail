/*
 * MISTRAIL — runtime dwibahasa (Lingui @lingui/core).
 *
 *  - Bahasa: Indonesia (id, utama) & Inggris (en). Katalog hasil `lingui compile` ada di i18n-catalogs.js.
 *  - Pilihan disimpan di localStorage ('mt.lang'); jika belum pernah memilih → mengikuti bahasa peramban.
 *  - MT.t(«teks Indonesia», {nilai}) → terjemahan aktif (ID pesan = teks Indonesia).
 *  - MT.tm(«teks»)                   → hanya menandai teks untuk ekstraksi (diterjemahkan belakangan dengan MT.t).
 *  - Teks statis HTML: data-i18n / data-i18n-html / data-i18n-attr (lihat scripts/i18n/html.mjs).
 *  - Ganti bahasa → seluruh DOM statis diterjemahkan ulang seketika, lalu event 'mt:lang' agar
 *    navigasi & halaman merender ulang bagian dinamisnya (tanpa memuat ulang halaman).
 */
window.MT = window.MT || {};
(function (MT) {
  'use strict';
  const LOCALES = ['id', 'en'];
  const KEY = 'mt.lang';
  const CAT = window.MT_I18N_CATALOGS || { id: {}, en: {} };
  const missing = new Set();
  const Lingui = window.LinguiCore;
  const i18n = Lingui ? Lingui.setupI18n({
    locale: 'id',
    messages: { id: CAT.id || {}, en: CAT.en || {} },
    missing: (locale, id) => { if (!missing.has(id)) { missing.add(id); if (locale === 'id') console.warn('[i18n] pesan tidak ada di katalog:', id); } return id; }
  }) : null;

  const norm = (s) => String(s).replace(/\s+/g, ' ').trim();
  function detect() {
    try { const s = localStorage.getItem(KEY); if (LOCALES.includes(s)) return s; } catch (e) { /* mode privat */ }
    const prefs = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || 'id'];
    for (const l of prefs) { const b = String(l).toLowerCase().slice(0, 2); if (LOCALES.includes(b)) return b; }
    return 'id';
  }

  let lang = detect();
  if (i18n) i18n.activate(lang);

  /** Terjemahkan; nilai {nama} diganti dari `values`. Teks di luar katalog (mis. data) dikembalikan apa adanya. */
  function t(id, values) {
    if (id == null || id === '') return id;
    return i18n ? i18n._(String(id), values) : String(id).replace(/\{(\w+)\}/g, (_, k) => (values && k in values ? values[k] : `{${k}}`));
  }
  const tm = (id) => id;

  // ID sumber disimpan sekali per elemen agar penerjemahan ulang selalu berangkat dari teks Indonesia.
  // `last` = isi terakhir yang dipasang runtime; jika JS halaman sudah mengganti isinya, elemen itu
  // menjadi milik JS (dirender ulang lewat event 'mt:lang') dan tidak ditimpa lagi di sini.
  const srcText = new WeakMap(), srcHtml = new WeakMap(), srcAttr = new WeakMap();
  function swap(map, el, read, write) {
    let rec = map.get(el);
    if (!rec) { rec = { src: norm(read(el)), last: norm(read(el)) }; map.set(el, rec); }
    if (rec.src === null || norm(read(el)) !== rec.last) { rec.src = null; return; }
    const v = t(rec.src);
    if (norm(read(el)) !== norm(v)) write(el, v);
    rec.last = norm(read(el));
  }
  function apply(root = document) {
    const scope = root.querySelectorAll ? root : document;
    if (scope === document && document.documentElement) document.documentElement.lang = lang;
    for (const el of scope.querySelectorAll('[data-i18n]')) swap(srcText, el, e => e.textContent, (e, v) => { e.textContent = v; });
    // katalog tepercaya (dibuat dari kode sumber), jadi aman dipasang sebagai HTML
    for (const el of scope.querySelectorAll('[data-i18n-html]')) swap(srcHtml, el, e => e.innerHTML, (e, v) => { e.innerHTML = v; });
    for (const el of scope.querySelectorAll('[data-i18n-attr]')) {
      let m = srcAttr.get(el); if (!m) { m = {}; srcAttr.set(el, m); }
      for (const a of el.getAttribute('data-i18n-attr').split(/[\s,]+/).filter(Boolean)) {
        if (!(a in m)) m[a] = norm(el.getAttribute(a) || '');
        if (m[a]) el.setAttribute(a, t(m[a]));
      }
    }
    syncSwitches();
  }

  function syncSwitches() {
    for (const b of document.querySelectorAll('[data-lang]')) {
      const on = b.getAttribute('data-lang') === lang;
      b.setAttribute('aria-pressed', String(on));
      b.classList.toggle('on', on);
    }
  }

  function setLang(l) {
    if (!LOCALES.includes(l) || l === lang) { syncSwitches(); return; }
    lang = l;
    try { localStorage.setItem(KEY, l); } catch (e) { /* abaikan */ }
    if (i18n) i18n.activate(l);
    apply(document);
    window.dispatchEvent(new CustomEvent('mt:lang', { detail: { lang: l } }));
  }

  /** Markup tombol ID/EN (dipakai layout & halaman statis menulis markup yang sama). */
  // Nama bahasa ditulis dalam bahasanya sendiri (tidak diterjemahkan).
  const NAMES = { id: 'Bahasa Indonesia', en: 'English' };   // eslint-disable-line mistrail/no-untranslated
  function switchHtml(extra = '') {
    return `<div class="lang-switch ${extra}" role="group" aria-label="${t('Bahasa')}">` +
      LOCALES.map(l => `<button type="button" data-lang="${l}" aria-pressed="${l === lang}" class="${l === lang ? 'on' : ''}" title="${NAMES[l]}" lang="${l}">${l.toUpperCase()}</button>`).join('') +
      '</div>';
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-lang]');
    if (b) { e.preventDefault(); setLang(b.getAttribute('data-lang')); }
  });

  MT.t = t;
  MT.tm = tm;
  MT.i18n = {
    t, tm, apply, setLang, switchHtml, locales: LOCALES, missing,
    lang: () => lang,
    /** Locale BCP-47 untuk Intl (angka/tanggal) */
    intl: () => (lang === 'en' ? 'en-GB' : 'id-ID'),
    onChange(fn) { const h = (e) => fn(e.detail.lang); window.addEventListener('mt:lang', h); return () => window.removeEventListener('mt:lang', h); }
  };

  // Skrip ini dimuat di akhir <body>, jadi DOM statis sudah ada → terjemahkan sebelum lukisan pertama.
  apply(document);
})(window.MT);
