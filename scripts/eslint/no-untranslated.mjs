/*
 * ESLint: mistrail/no-untranslated
 * Menandai teks berbahasa alami di string/template JS yang tidak dibungkus t('…') / tm('…') (MT.t / MT.tm).
 * Mengabaikan kelas CSS, selector, kunci data, URL, akronim teknis (WIB, CSV, ESP32 …) dan isi tag HTML.
 * Untuk pengecualian yang disengaja: // eslint-disable-next-line mistrail/no-untranslated -- alasan
 */
const I18N_FNS = new Set(['t', 'tm']);
const NON_UI_CALLS = new Set([
  'querySelector', 'querySelectorAll', '$', '$$', 'getElementById', 'closest', 'matches', 'addEventListener', 'removeEventListener',
  'createElement', 'setAttribute', 'getAttribute', 'removeAttribute', 'hasAttribute', 'toggleAttribute', 'add', 'remove', 'toggle', 'contains',
  'matchMedia', 'getItem', 'setItem', 'removeItem', 'get', 'set', 'del', 'loadScript', 'icon', 'collection', 'doc', 'where', 'orderBy',
  'require', 'import', 'dispatchEvent', 'CustomEvent', 'Event', 'setProperty', 'getPropertyValue', 'emit', 'subscribe', 'param', 'includes',
  'startsWith', 'endsWith', 'split', 'join', 'replace', 'test', 'RegExp', 'Intl', 'NumberFormat', 'DateTimeFormat', 'toLocaleString', 'fetch'
]);
const ID_LEXICON = new Set(['menit', 'jam', 'hari', 'lalu', 'sejak', 'dari', 'dan', 'atau', 'tidak', 'belum', 'sudah', 'semua', 'baru', 'naik',
  'turun', 'mati', 'menyala', 'terlambat', 'bacaan', 'dipasang', 'tanpa', 'dengan', 'pada', 'untuk', 'yang', 'saat', 'tertinggi', 'terendah', 'detik',
  'di', 'ke', 'ini', 'itu', 'akan', 'bisa', 'harus', 'sebelum', 'sesudah', 'setelah', 'saja', 'lagi', 'masih', 'sedang', 'oleh', 'per', 'atas', 'bawah',
  'ada', 'tak', 'sudah', 'jika', 'bila', 'agar', 'segera', 'sekarang', 'kembali', 'semua', 'data', 'aman', 'bahaya']);

function calleeName(call) {
  const c = call.callee;
  if (!c) return '';
  if (c.type === 'Identifier') return c.name;
  if (c.type === 'MemberExpression' && !c.computed && c.property.type === 'Identifier') return c.property.name;
  return '';
}
const isI18nCall = (call) => call && call.type === 'CallExpression' && I18N_FNS.has(calleeName(call));

function visibleWords(text) {
  const cleaned = text
    .replace(/<kbd>[^<]*<\/kbd>/g, ' ')            // nama tombol keyboard
    .replace(/<[^>]*>/g, ' ')                     // tag & atributnya
    .replace(/<[^>]*$/, ' ').replace(/^[^<]*>/, ' ')  // potongan tag yang terbelah konkatenasi
    .replace(/[\w-]+="[^"]*"?/g, ' ')              // potongan atribut (nama="nilai")
    .replace(/\b(pitch|roll|yaw)\b/g, ' ')         // istilah teknis sumbu IMU (sama di kedua bahasa)
    .replace(/&[#\w]+;/g, ' ')
    .replace(/\b(?:https?:)?\/\/\S+/g, ' ')
    .replace(/\S+\.(?:html|js|css|json|svg|png)\S*/g, ' ');
  // eslint-disable-next-line no-control-regex -- \u0001 = pemisah ekspresi template yang disengaja
  return cleaned.split(/[\s\u0001]+/)
    .map(w => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''))
    .filter(w => /\p{L}.*\p{L}/u.test(w))
    .filter(w => !/^\d/.test(w))                                     // angka + satuan (10px, 923MHz)
    .filter(w => !/^[\p{Ll}\d]+(?:[_-][\p{Ll}\d]+)+$/u.test(w))    // kebab-case / snake_case
    .filter(w => !/^[a-z]+[A-Z][\w]*$/.test(w))                      // camelCase
    .filter(w => !/^[A-Z0-9][A-Z0-9_]+$/.test(w))                     // AKRONIM / KONSTANTA
    .filter(w => !/[=:/#.()[\]{}$@]/.test(w));
}
function looksLikeCode(text) {
  if (/[;{}]/.test(text) && /\b(void|uniform|varying|vec[234]|float|function|return|const|let)\b/.test(text)) return true;   // GLSL / JS
  if (/\b(\d+px|sans-serif|serif|monospace|system-ui)\b/.test(text)) return true;                                     // font / CSS
  if (/^\s*(translate|rotate|scale|matrix|rgba?|hsla?|calc|var)\(/.test(text)) return true;
  if (/^\s*(Ctrl|Cmd|Shift|Alt|⌘)\s?\w?\s*$/.test(text)) return true;                                              // pintasan keyboard                            // nilai CSS
  return false;
}
function looksLikeText(text) {
  if (looksLikeCode(text)) return false;
  const words = visibleWords(text);
  if (!words.length) return false;
  // Daftar kelas CSS ("late xs", "sticky-col nowrap"): semua huruf kecil tanpa kata Indonesia umum
  if (words.every(w => /^[a-z][a-z0-9]*$/.test(w)) && !words.some(w => ID_LEXICON.has(w))) return false;
  if (words.length >= 2) return true;
  const w = words[0];
  return /^\p{Lu}\p{Ll}/u.test(w) || ID_LEXICON.has(w.toLowerCase());
}

function ignoredContext(node) {
  let child = node, p = node.parent;
  while (p) {
    if (p.type === 'CallExpression') {
      if (isI18nCall(p)) return p.arguments[0] === child || p.arguments[0] === node;
      const name = calleeName(p);
      if (NON_UI_CALLS.has(name) && p.arguments[0] === child) return true;
      if (p.callee.type === 'MemberExpression' && p.callee.object.type === 'Identifier' && p.callee.object.name === 'console') return true;
      return false;
    }
    if (p.type === 'Property' && p.key === child && !p.computed) return true;
    if (p.type === 'BinaryExpression' && ['===', '!==', '==', '!=', 'in'].includes(p.operator)) return true;
    if (p.type === 'SwitchCase' && p.test === child) return true;
    if (p.type === 'ImportDeclaration' || p.type === 'ExportAllDeclaration' || p.type === 'ExportNamedDeclaration' && p.source === child) return true;
    if (p.type === 'ExpressionStatement' && p.directive) return true;
    if (p.type === 'AssignmentExpression' && p.left.type === 'MemberExpression' && !p.left.computed && ['className', 'href', 'id', 'src', 'type', 'name'].includes(p.left.property.name)) return true;
    if (p.type === 'Property' && !p.computed && p.key.type === 'Identifier' && ['key', 'icon', 'href', 'cls', 'className', 'id', 'type', 'src', 'dot', 'color', 'bg', 'fg', 'strong', 'format', 'unit'].includes(p.key.name) && p.value === child) return true;
    if (['TemplateLiteral', 'ConditionalExpression', 'LogicalExpression', 'BinaryExpression', 'ArrayExpression', 'SequenceExpression', 'ParenthesizedExpression', 'SpreadElement', 'TaggedTemplateExpression'].includes(p.type)) { child = p; p = p.parent; continue; }
    return false;
  }
  return false;
}

export default {
  meta: { type: 'problem', docs: { description: 'Teks antarmuka harus diterjemahkan dengan t() / tm()' }, schema: [],
    messages: { untranslated: 'Teks "{{text}}" belum diterjemahkan — bungkus dengan t(\'…\') (atau tm() untuk data).' } },
  create(context) {
    const check = (node, text) => {
      if (!looksLikeText(text) || ignoredContext(node)) return;
      context.report({ node, messageId: 'untranslated', data: { text: text.replace(/\s+/g, ' ').trim().slice(0, 60) } });
    };
    return {
      Literal(node) { if (typeof node.value === 'string') check(node, node.value); },
      TemplateLiteral(node) {
        if (node.parent && node.parent.type === 'TaggedTemplateExpression') return;
        check(node, node.quasis.map(q => q.value.cooked ?? q.value.raw).join(' \u0001 '));
      }
    };
  }
};
