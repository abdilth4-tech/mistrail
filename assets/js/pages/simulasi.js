/* MISTRAIL — Simulasi peringatan (/simulasi) — admin mengaktifkan, semua pengguna menerima */
(async function () {
  'use strict';
  await MT.app.boot();
  const u = MT.u, S = MT.store, $ = u.$, t = MT.t;
  const admin = MT.auth.isAdmin();
  const LV = ['waspada', 'siaga', 'awas'];
  const MIN = [5, 15, 30, 60];
  const st = { hz: 'landslide', lv: 'siaga', busy: false };

  $('#drNoAdmin').hidden = admin;
  $('#drForm').hidden = !admin;

  function drawForm() {
    $('#drHz').innerHTML = u.HAZARDS.map(h => `<button type="button" data-hz="${h.key}" aria-pressed="${h.key === st.hz}">${u.icon(h.icon)}${u.esc(h.short)}</button>`).join('');
    $('#drLv').innerHTML = LV.map(k => `<button type="button" data-lv="${k}" aria-pressed="${k === st.lv}" class="dr-lv lv-${k}">${u.esc(u.LEVELS[k].label)}</button>`).join('');
    const sel = $('#drNode').value;
    $('#drNode').innerHTML = `<option value="">${t('Tanpa alat tertentu')}</option>` + S.nodes().map(n => `<option value="${u.esc(n.id)}">${u.esc(n.id)} · ${u.esc(n.name)}</option>`).join('');
    if (sel) $('#drNode').value = sel; else if (S.nodes()[0]) $('#drNode').value = S.nodes()[0].id;
    const m = $('#drMin').value || '15';
    $('#drMin').innerHTML = MIN.map(n => `<option value="${n}">${t('{n} menit', { n })}</option>`).join('');
    $('#drMin').value = m;
  }

  function drawStatus() {
    const d = S.drill();
    if (!d) {
      $('#drStatus').innerHTML = `<div class="empty" style="padding:28px 12px">${u.icon('check')}<b>${t('Tidak ada simulasi aktif')}</b><span class="small">${t('Semua pengguna melihat status asli dari alat.')}</span></div>`;
      return;
    }
    const L = u.LEVELS[d.level], H = u.HAZARD[d.hazard];
    const left = Math.max(0, Math.round((d.until - Date.now()) / 60000));
    const list = (arr) => `<ol class="reco-list">${(arr || []).map(x => `<li>${u.esc(x)}</li>`).join('')}</ol>`;
    $('#drStatus').innerHTML = `
      <div class="dr-active" style="--hz:${L.strong};--hz-bg:${L.bg};--hz-fg:${L.fg}">
        <div class="dr-head">${u.badge(d.level)}<b>${u.esc(H.label)}${d.nodeId ? ' · ' + u.esc(d.nodeId) : ''}</b></div>
        <p class="dr-title">${u.esc(d.judul || '')}</p>
        <div class="reco-cols"><div class="reco-col"><h4>${u.icon('user')}${t('Untuk warga')}</h4>${list(d.warga)}</div>
          <div class="reco-col"><h4>${u.icon('shield')}${t('Untuk petugas')}</h4>${list(d.petugas)}</div></div>
        ${d.alasan ? `<p class="reco-why"><b>${t('Alasan')}:</b> ${u.esc(d.alasan)}</p>` : ''}
        <dl class="kv" style="margin-top:12px">
          <div><dt>${t('Dimulai')}</dt><dd>${u.dayTime(d.startedAt)} WIB · ${u.esc(d.by || u.DASH)}</dd></div>
          <div><dt>${t('Berakhir')}</dt><dd>${u.time(d.until)} WIB <small>${t('±{n} menit lagi', { n: left })}</small></dd></div>
          <div><dt>${t('Rekomendasi')}</dt><dd>${d.source === 'ai' ? t('Disusun AI') + (d.model ? ` <small>${u.esc(d.model)}</small>` : '') : t('Rekomendasi bawaan')}</dd></div>
        </dl>
        ${admin ? `<div style="display:flex;justify-content:flex-end;margin-top:12px"><button class="btn" type="button" id="drStop">${u.icon('x')}${t('Hentikan simulasi')}</button></div>` : ''}
      </div>`;
    const stop = $('#drStop');
    if (stop) stop.addEventListener('click', async () => {
      stop.disabled = true;
      try { await S.stopDrill(); u.toast(t('Simulasi dihentikan.')); } catch (e) { u.toast(e.message, 'error'); stop.disabled = false; }
    });
  }

  $('#drHz').addEventListener('click', e => { const b = e.target.closest('[data-hz]'); if (!b) return; st.hz = b.dataset.hz; drawForm(); });
  $('#drLv').addEventListener('click', e => { const b = e.target.closest('[data-lv]'); if (!b) return; st.lv = b.dataset.lv; drawForm(); });
  $('#drForm').addEventListener('submit', async e => {
    e.preventDefault();
    if (st.busy) return;
    const err = $('#drErr'); err.hidden = true;
    const btn = $('#drStart'); st.busy = true; btn.disabled = true;
    const label = btn.innerHTML;
    btn.innerHTML = u.icon('siren') + `<span>${$('#drAi').checked ? t('Menyusun rekomendasi…') : t('Mengaktifkan…')}</span>`;
    try {
      await S.startDrill({ hazard: st.hz, level: st.lv, nodeId: $('#drNode').value, minutes: +$('#drMin').value, ai: $('#drAi').checked });
      u.toast(t('Simulasi aktif. Semua pengguna menerima peringatan latihan.'));
    } catch (ex) { err.textContent = ex.message; err.hidden = false; }
    st.busy = false; btn.disabled = false; btn.innerHTML = label;
  });

  if (admin) drawForm();
  drawStatus();
  S.subscribe(r => {
    if (r === 'lang' && admin) drawForm();
    if (r === 'data' || r === 'clock' || r === 'lang') drawStatus();
  });
})();
