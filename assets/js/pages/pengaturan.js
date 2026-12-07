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
  MT.store.subscribe(r => { if (r === 'data' || r === 'lang') render(); if (r === 'lang') renderAi(); });

  // ---------- Key AI (khusus admin): hanya bisa diisi/diganti, tidak bisa dibaca ----------
  const S = MT.store;
  let ai = null;
  async function loadAi() { ai = await S.aiStatus(); renderAi(); }
  function renderAi() {
    const card = $('#aiCard');
    if (!MT.auth.isAdmin()) { card.hidden = true; return; }
    card.hidden = false;
    const info = ai && ai.info, g = ai && ai.gemini, q = ai && ai.quota, now = Date.now();
    const n = info ? info.count || 0 : 0;
    const today = new Date(now + 7 * 3600000).toISOString().slice(0, 10);
    const resting = g && g.cool ? Object.entries(g.cool).filter(([, until]) => until > now).map(([i, until]) => t('Key #{n} istirahat sampai {time} WIB', { n: +i + 1, time: u.dayTime(until) })) : [];
    $('#aiStatus').innerHTML = `
      <div><dt>${t('Key tersimpan')}</dt><dd>${n ? `<b>${n}</b>` : `<span class="badge lv-waspada">${t('Belum ada')}</span>`}${info && info.updatedAt ? ` <small>${t('diisi {who} · {when} WIB', { who: u.esc(info.updatedBy || u.DASH), when: u.dayTime(info.updatedAt) })}</small>` : ''}</dd></div>
      <div><dt>${t('Panggilan AI hari ini')}</dt><dd>${q && q.day === today ? q.count : 0} / 40</dd></div>
      <div><dt>${t('Status key')}</dt><dd>${resting.length ? resting.map(u.esc).join('<br>') : t('Semua key siap dipakai')}</dd></div>
      ${g && g.lastError ? `<div><dt>${t('Galat terakhir')}</dt><dd><small>${u.esc(g.lastError)}${g.lastErrorAt ? ' · ' + u.dayTime(g.lastErrorAt) + ' WIB' : ''}</small></dd></div>` : ''}`;
  }
  const err = (m) => { const b = $('#aiErr'); b.textContent = m || ''; b.hidden = !m; };
  $('#aiForm').addEventListener('submit', async e => {
    e.preventDefault(); err('');
    const ta = $('#aiKeys');
    try {
      const n = await S.saveAiKeys(ta.value.split(/[\s,;]+/));
      ta.value = '';
      u.toast(t('{n} key disimpan.', { n }));
      await loadAi();
    } catch (ex) { err(ex.message); }
  });
  $('#aiClear').addEventListener('click', async () => {
    err('');
    try { await S.clearAiKeys(); u.toast(t('Semua key dihapus. Rekomendasi memakai templat.')); await loadAi(); } catch (ex) { err(ex.message); }
  });
  if (MT.auth.isAdmin()) loadAi(); else renderAi();
})();
