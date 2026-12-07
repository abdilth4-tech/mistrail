/*
 * MISTRAIL — ESLint (flat config).
 * Selain aturan dasar, `mistrail/no-untranslated` memastikan semua teks antarmuka di JS lewat t()/tm() (Lingui).
 */
import js from '@eslint/js';
import globals from 'globals';
import noUntranslated from './scripts/eslint/no-untranslated.mjs';

export default [
  { ignores: ['node_modules/**', 'scripts/node_modules/**', 'assets/js/vendor/**', 'assets/js/i18n-catalogs.js', 'src/locales/**', '.firebase/**', 'functions/**', 'docs/**', 'sw.js'] },
  js.configs.recommended,
  {
    files: ['assets/js/**/*.js'],
    languageOptions: {
      ecmaVersion: 2022, sourceType: 'script',
      globals: { ...globals.browser, MT: 'writable', firebase: 'readonly', L: 'readonly', Chart: 'readonly', XLSX: 'readonly', module: 'readonly' }
    },
    plugins: { mistrail: { rules: { 'no-untranslated': noUntranslated } } },
    rules: {
      'mistrail/no-untranslated': 'error',
      'no-unused-vars': ['warn', { args: 'none', caughtErrors: 'none' }],
      'no-empty': ['error', { allowEmptyCatch: true }]
    }
  },
  { files: ['assets/js/landing-3d.js', 'assets/js/login-3d.js'], languageOptions: { sourceType: 'module' } },
  // Simulator = sumber data sintetis (nama node dsb. adalah DATA, bukan teks antarmuka) — sama seperti data Firestore.
  { files: ['assets/js/simulator.js'], rules: { 'mistrail/no-untranslated': 'off' } },
  {
    files: ['scripts/**/*.{js,mjs}', '*.config.mjs'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'module', globals: { ...globals.node } }
  },
  { files: ['scripts/*.js'], languageOptions: { sourceType: 'commonjs' } }
];
