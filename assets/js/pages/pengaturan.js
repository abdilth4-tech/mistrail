/* MISTRAIL — Halaman Pengaturan ambang (/pengaturan) — baca saja (fase 1) */
(async function () {
  'use strict';
  await MT.app.boot();
  const u = MT.u, $ = u.$, t = MT.t;
  function render() {
    const th = u.thresholds(), L = th.levels, R = u.levelRanges();
    const segs = [['normal', 0, L.waspada], ['waspada', L.waspada, L.siaga], ['siaga', L.siaga, L.awas], ['awas', L.awas, 100]];
    $('#scale').innerHTML = `<div style="display:flex;height:34px;border-radius:10px;overflow:hidden">${segs.map(([k, a, b]) => `<div style="flex:${b - a};background:${u.LEVELS[k].bg};color:${u.LEVELS[k].fg};display:grid;place-items:center;font-size:.76rem;font-weight:600">${u.LEVELS[k].label}</div>`).join('')}</div>
      <div style="position:relative;height:18px;font-size:.72rem;color:var(--muted)" class="tnum">${[0, L.waspada, L.siaga, L.awas, 100].map(v => `<span style="position:absolute;left:${v}%;transform:translateX(${v === 0 ? '0' : v === 100 ? '-100%' : '-50%'});top:4px">${v}</span>`).join('')}</div>`;
    $('#lvRows').innerHTML = u.LEVEL_ORDER.map(k => `<tr><td><b>${u.LEVELS[k].label}</b></td><td class="tnum">${R[k]}</td><td>${u.badge(k, k === 'normal' ? 12 : k === 'waspada' ? L.waspada + 5 : k === 'siaga' ? L.siaga + 8 : L.awas + 2)}</td></tr>`).join('');
    $('#other').innerHTML = `
      <div><dt>${t('Ambang sirene (indeks)')}</dt><dd>≥ ${th.sirenIndex}</dd></div>
      <div><dt>${t('Pemicu tambahan')}</dt><dd>${t('Api terdeteksi (sensor IR)')}</dd></div>
      <div><dt>${t('Node dianggap terlambat setelah')}</dt><dd>${t('{n} menit', { n: th.staleAfterMinutes })} <small>${t('(2 siklus)')}</small></dd></div>
      <div><dt>${t('Gateway dianggap offline setelah')}</dt><dd>${t('{n} menit', { n: MT.config.gatewayOfflineMinutes })}</dd></div>`;
    $('#meta').innerHTML = `<div><dt>${t('Diubah pada')}</dt><dd>${u.dateTime(th.updatedAt)}</dd></div><div><dt>${t('Oleh')}</dt><dd>${u.esc(th.updatedBy ? t(th.updatedBy) : u.DASH)}</dd></div>`;
  }
  render();
  MT.store.subscribe(r => { if (r === 'data' || r === 'lang') render(); });
})();
