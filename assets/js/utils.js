/*
 * MISTRAIL — Utilitas bersama: level & warna, format angka id-ID, waktu WIB, status node.
 */
window.MT = window.MT || {};
(function (MT) {
  'use strict';

  const HAZARDS = [
    { key: 'landslide', label: 'Longsor', short: 'Longsor', icon: 'mountain' },
    { key: 'flood', label: 'Banjir bandang', short: 'Banjir', icon: 'waves' },
    { key: 'weather', label: 'Cuaca ekstrem', short: 'Cuaca', icon: 'storm' },
    { key: 'fire', label: 'Kebakaran hutan', short: 'Kebakaran', icon: 'flame' }
  ];
  const HAZARD = Object.fromEntries(HAZARDS.map(h => [h.key, h]));

  const LEVELS = {
    normal: { key: 'normal', label: 'Normal', bg: '#DCFCE7', fg: '#166534', strong: '#16A34A' },
    waspada: { key: 'waspada', label: 'Waspada', bg: '#FEF9C3', fg: '#854D0E', strong: '#CA8A04' },
    siaga: { key: 'siaga', label: 'Siaga', bg: '#FFEDD5', fg: '#9A3412', strong: '#EA580C' },
    awas: { key: 'awas', label: 'Awas', bg: '#FEE2E2', fg: '#991B1B', strong: '#DC2626' }
  };
  const LEVEL_ORDER = ['normal', 'waspada', 'siaga', 'awas'];
  const IDW_STEPS = [
    [12.5, '#DCFCE7'], [25, '#BBF7D0'], [37.5, '#FEF08A'], [50, '#FDE047'],
    [62.5, '#FDBA74'], [75, '#FB923C'], [87.5, '#F87171'], [Infinity, '#DC2626']
  ];
  const NODE_TYPE = { slope: 'Lereng', river_gauge: 'Pos duga sungai' };
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const DAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
  const DASH = '—';

  // ---------- Level ----------
  function thresholds() { return (MT.store && MT.store.thresholds()) || MT.config.defaultThresholds; }
  /** Level dari nilai indeks — HANYA untuk tampilan (legenda/warna), bukan menghitung indeks. */
  function levelOf(v) {
    if (v == null || isNaN(v)) return null;
    const L = thresholds().levels;
    return v >= L.awas ? 'awas' : v >= L.siaga ? 'siaga' : v >= L.waspada ? 'waspada' : 'normal';
  }
  function levelRank(lv) { return LEVEL_ORDER.indexOf(lv); }
  function idwColor(v) { for (const [lim, c] of IDW_STEPS) if (v < lim) return c; return IDW_STEPS[7][1]; }
  function levelRanges() {
    const L = thresholds().levels;
    return {
      normal: `0–${L.waspada - 1}`, waspada: `${L.waspada}–${L.siaga - 1}`,
      siaga: `${L.siaga}–${L.awas - 1}`, awas: `${L.awas}–100`
    };
  }

  // ---------- Angka ----------
  const nfCache = {};
  function nf(d) {
    const k = String(d);
    return nfCache[k] || (nfCache[k] = new Intl.NumberFormat('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d }));
  }
  function isNil(v) { return v === null || v === undefined || (typeof v === 'number' && isNaN(v)); }
  function num(v, d = 0, unit = '') {
    if (isNil(v)) return DASH;
    return nf(d).format(v) + (unit ? ' ' + unit : '');
  }
  function signed(v, d = 0, unit = '') {
    if (isNil(v)) return DASH;
    return (v > 0 ? '+' : v < 0 ? '−' : '') + nf(d).format(Math.abs(v)) + (unit ? ' ' + unit : '');
  }

  // ---------- Waktu (WIB, Asia/Jakarta) ----------
  const WIB_OFFSET = 7 * 3600000;
  const pad = (n) => String(n).padStart(2, '0');
  function wib(ms) {
    const d = new Date(ms + WIB_OFFSET);   // Asia/Jakarta tetap UTC+7 tanpa DST
    return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate(), H: d.getUTCHours(), M: d.getUTCMinutes(), wd: d.getUTCDay() };
  }
  function time(ms) { if (isNil(ms)) return DASH; const p = wib(ms); return `${pad(p.H)}:${pad(p.M)}`; }
  function date(ms) { if (isNil(ms)) return DASH; const p = wib(ms); return `${p.d} ${MONTHS[p.m]} ${p.y}`; }
  function dateShort(ms) { const p = wib(ms); return `${p.d} ${MONTHS[p.m]}`; }
  function dateTime(ms) { if (isNil(ms)) return DASH; const p = wib(ms); return `${p.d} ${MONTHS[p.m]} ${p.y}, ${pad(p.H)}:${pad(p.M)}`; }
  function dayTime(ms) { if (isNil(ms)) return DASH; const p = wib(ms); return `${DAYS[p.wd]} ${p.d} ${MONTHS[p.m]} · ${pad(p.H)}:${pad(p.M)}`; }
  function iso(ms) { const p = wib(ms); return `${p.y}-${pad(p.m + 1)}-${pad(p.d)} ${pad(p.H)}:${pad(p.M)}`; }
  /** Nilai untuk <input type="datetime-local"> dalam WIB */
  function toInput(ms) { const p = wib(ms); return `${p.y}-${pad(p.m + 1)}-${pad(p.d)}T${pad(p.H)}:${pad(p.M)}`; }
  function fromInput(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(s || '');
    if (!m) return null;
    return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) - WIB_OFFSET;
  }
  function minutesAgo(ms, now = Date.now()) { return isNil(ms) ? null : Math.max(0, Math.round((now - ms) / 60000)); }
  function duration(min) {
    if (isNil(min)) return DASH;
    if (min < 60) return `${Math.round(min)} menit`;
    const h = Math.floor(min / 60), m = Math.round(min % 60);
    if (h < 24) return m ? `${h} j ${m} m` : `${h} jam`;
    const d = Math.floor(h / 24);
    return `${d} hari ${h % 24} j`;
  }
  function ago(ms, now = Date.now()) {
    const m = minutesAgo(ms, now);
    if (m == null) return DASH;
    if (m < 1) return 'baru saja';
    if (m < 60) return `${m} menit lalu`;
    if (m < 1440) return `${Math.floor(m / 60)} jam lalu`;
    return `${Math.floor(m / 1440)} hari lalu`;
  }

  // ---------- Status node ----------
  function nodeStatus(node, now = Date.now()) {
    const th = thresholds();
    if (!node || node.lastSeenAt == null) return { key: 'nodata', label: 'Belum ada data', late: null };
    const m = minutesAgo(node.lastSeenAt, now);
    if (m > th.staleAfterMinutes) return { key: 'late', label: `Terlambat ${duration(m)}`, late: m };
    return { key: 'ok', label: 'Tepat waktu', late: 0 };
  }
  function gatewayStatus(gw, now = Date.now()) {
    if (!gw || gw.lastSeenAt == null) return { online: false, label: 'Gateway offline' };
    const m = minutesAgo(gw.lastSeenAt, now);
    const online = m <= MT.config.gatewayOfflineMinutes && gw.internet !== 'offline';
    const net = gw.internet === '4g' ? '4G' : gw.internet === 'wifi' ? 'WiFi' : 'Offline';
    return { online, net, label: online ? `Gateway online · ${net}` : 'Gateway offline', minutes: m };
  }

  // ---------- HTML ----------
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function badge(level, value) {
    if (!level) return `<span class="badge lv-none">${DASH}</span>`;
    const L = LEVELS[level];
    const v = isNil(value) ? '' : `<b>${Math.round(value)}</b> `;
    return `<span class="badge lv-${level}">${v}${L.label}</span>`;
  }
  function virtualTag(node) { return node && node.isVirtual ? '<span class="tag tag-virtual" title="Node data sintetis">virtual</span>' : ''; }
  function icon(name, cls = '') { return `<svg class="ico ${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`; }
  function $(sel, root = document) { return root.querySelector(sel); }
  function $$(sel, root = document) { return Array.from(root.querySelectorAll(sel)); }
  function param(name) { return new URLSearchParams(location.search).get(name); }

  // ---------- Penyimpanan lokal (aman) ----------
  const ls = {
    get(k, def) { try { const v = localStorage.getItem(k); return v == null ? def : JSON.parse(v); } catch (e) { return def; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* abaikan */ } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* abaikan */ } }
  };

  // ---------- Toast ----------
  function toast(msg, kind = 'info') {
    let host = $('#toasts');
    if (!host) { host = document.createElement('div'); host.id = 'toasts'; host.setAttribute('role', 'status'); host.setAttribute('aria-live', 'polite'); document.body.appendChild(host); }
    const t = document.createElement('div');
    t.className = 'toast toast-' + kind;
    t.innerHTML = icon(kind === 'error' ? 'alert' : 'check') + `<span>${esc(msg)}</span>`;
    host.appendChild(t);
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, 3200);
  }

  // ---------- Pemuat skrip CDN ----------
  const loaded = {};
  function loadScript(src) {
    if (!loaded[src]) loaded[src] = new Promise((res, rej) => {
      const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Gagal memuat ' + src));
      document.head.appendChild(s);
    });
    return loaded[src];
  }

  // Rata-rata per jam (untuk grafik 72 jam)
  function hourly(list, pick) {
    const out = [];
    let bucket = null, sum = 0, n = 0;
    for (const r of list) {
      const b = Math.floor(r.ts / 3600000) * 3600000;
      if (bucket !== null && b !== bucket) { out.push({ ts: bucket, v: n ? sum / n : null }); sum = 0; n = 0; }
      bucket = b;
      const v = pick(r);
      if (!isNil(v)) { sum += v; n++; }
    }
    if (bucket !== null) out.push({ ts: bucket, v: n ? sum / n : null });
    return out;
  }

  MT.u = {
    HAZARDS, HAZARD, LEVELS, LEVEL_ORDER, IDW_STEPS, NODE_TYPE, DASH,
    levelOf, levelRank, idwColor, levelRanges, thresholds,
    num, signed, isNil, time, date, dateShort, dateTime, dayTime, iso, toInput, fromInput, minutesAgo, ago, duration, wib,
    nodeStatus, gatewayStatus, esc, badge, virtualTag, icon, $, $$, param, ls, toast, loadScript, hourly
  };
})(window.MT);
