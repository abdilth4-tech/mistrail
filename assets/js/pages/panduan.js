/* MISTRAIL — Panduan warga (/panduan) — publik, tanpa data teknis */
(async function () {
  'use strict';
  await MT.app.boot({ auth: 'public', layout: 'public' });
  const u = MT.u, S = MT.store, $ = u.$;
  let hz = 'landslide';
  $('#loc').textContent = MT.config.locationName;

  function renderStatus() {
    const g = S.guide();
    const st = S.publicStatus();
    if (!st) { $('#stWhen').textContent = 'Status belum tersedia.'; $('#stList').innerHTML = ''; return; }
    $('#stWhen').textContent = `Wilayah ${MT.config.villageName} · diperbarui ${u.dayTime(st.updatedAt)} WIB`;
    $('#sirenNow').innerHTML = st.sirenOn ? `<span class="pill pill-siren">${u.icon('siren')}<b>SIRENE MENYALA</b></span>` : '';
    $('#stList').innerHTML = u.HAZARDS.map(h => {
      const s = st.hazards[h.key];
      const lv = s ? s.level : null;
      const L = lv ? u.LEVELS[lv] : null;
      const action = lv && g.headline[h.key] ? g.headline[h.key][lv] : 'status belum tersedia';
      return `<div class="status-item">
        <span class="ico-box" style="background:${L ? L.bg : '#334155'};color:${L ? L.fg : '#fff'}">${u.icon(h.icon)}</span>
        <div><b>${h.label}: <span class="lvl" style="color:${L ? (lv === 'normal' ? '#86EFAC' : lv === 'waspada' ? '#FDE047' : lv === 'siaga' ? '#FDBA74' : '#FCA5A5') : '#fff'}">${L ? L.label.toUpperCase() : u.DASH}</span></b>
        <p>${u.esc(action.charAt(0).toUpperCase() + action.slice(1))}</p></div>
      </div>`;
    }).join('');
  }

  const seg = $('#hzSeg');
  seg.innerHTML = u.HAZARDS.map(h => `<button type="button" data-hz="${h.key}" aria-pressed="${h.key === hz}">${u.icon(h.icon)}${h.label}</button>`).join('');
  seg.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; hz = b.dataset.hz; u.$$('button', seg).forEach(x => x.setAttribute('aria-pressed', String(x === b))); renderLevels(); });
  function renderLevels() {
    const g = S.guide().hazards[hz];
    $('#lvCards').innerHTML = u.LEVEL_ORDER.map(k => {
      const x = g[k], L = u.LEVELS[k];
      return `<article class="card lvl-card lv-${k}" style="background:${L.bg}26">
        <h3><span class="badge badge-lg lv-${k}">${L.label}</span></h3>
        <p class="meaning" style="margin:0">${u.esc(x.meaning)}</p>
        <ul>${x.actions.map(a => `<li>${u.esc(a)}</li>`).join('')}</ul>
      </article>`;
    }).join('');
  }

  function renderSiren() {
    const g = S.guide();
    $('#srNote').textContent = g.sirenNote;
    $('#srList').innerHTML = g.siren.map(s => `<div class="step"><div><b>${u.esc(s.pattern)}</b><p>${u.esc(s.meaning)}</p></div></div>`).join('');
  }

  function renderEvac() {
    const g = S.guide();
    MT.map.evacuationMap($('#evMap'), g);
    $('#apList').innerHTML = g.assemblyPoints.map(a => `<div class="call" style="cursor:default"><span class="ico-box" style="background:#DCFCE7;color:#166534">${u.icon('flag')}</span><div><b>${u.esc(a.name)}</b><span>${u.esc(a.note || '')}</span></div></div>`).join('');
  }

  function renderEmergency() {
    $('#emList').innerHTML = MT.config.emergency.map(e => {
      const dial = /^[\d+\s-]+$/.test(e.number);
      const inner = `<span class="ico-box">${u.icon('phone')}</span><div><b>${u.esc(e.label)}</b><span>${u.esc(e.number)}</span></div>`;
      return dial ? `<a class="call" href="tel:${e.number.replace(/\s/g, '')}">${inner}</a>` : `<div class="call">${inner}</div>`;
    }).join('');
  }

  renderStatus(); renderLevels(); renderSiren(); renderEvac(); renderEmergency();
  S.subscribe(r => { if (r !== 'prefs') renderStatus(); });
})();
