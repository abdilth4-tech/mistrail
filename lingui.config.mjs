/*
 * MISTRAIL — konfigurasi Lingui.
 * Bahasa utama: Indonesia (id, sumber/ID pesan). Terjemahan: Inggris (en).
 * Katalog .po: src/locales/{locale}/messages.po · terjemahan Inggris ditulis di scripts/translations.en.mjs.
 */
import { htmlExtractor, jsExtractor } from './scripts/i18n/extractors.mjs';

export default {
  locales: ['id', 'en'],
  sourceLocale: 'id',
  fallbackLocales: false,
  catalogs: [{
    path: '<rootDir>/src/locales/{locale}/messages',
    include: ['<rootDir>/*.html', '<rootDir>/assets/js'],
    exclude: ['**/vendor/**', '**/i18n-catalogs.js', '**/node_modules/**']
  }],
  extractors: [htmlExtractor, jsExtractor],
  compileNamespace: 'es',
  orderBy: 'origin'
};
