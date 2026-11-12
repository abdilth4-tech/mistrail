/* MISTRAIL — Panduan warga (/panduan) — publik, tanpa data teknis */
(async function () {
  'use strict';
  await MT.app.boot({ auth: 'public', layout: 'public' });
  const u = MT.u, S = MT.store, $ = u.$, t = MT.t;
  let hz = 'landslide';
  $('#loc').textContent = MT.config.locationName;

  function renderStatus() {
    const g = S.guide();
    const st = S.publicStatus();
    if (!st) { $('#stWhen').textContent = t('Status belum tersedia.'); $('#stList').innerHTML = ''; return; }
    $('#stWhen').textContent = t('Wilayah {village} · diperbarui {when} WIB', { village: MT.config.villageName, when: u.dayTime(st.updatedAt) });
    $('#sirenNow').innerHTML = st.sirenOn ? `<span class="pill pill-siren">${u.icon('siren')}<b>${t('SIRENE MENYALA')}</b></span>` : '';
    $('#stList').innerHTML = u.HAZARDS.map(h => {
      const s = st.hazards[h.key];
      const lv = s ? s.level : null;
      const L = lv ? u.LEVELS[lv] : null;
      const action = t(lv && g.headline[h.key] ? g.headline[h.key][lv] : MT.tm('status belum tersedia'));
      return `<div class="status-item">
        <span class="ico-box" style="background:${L ? L.bg : 'var(--surface-3)'};color:${L ? L.fg : 'var(--muted)'}">${u.icon(h.icon)}</span>
        <div><b>${h.label}: <span class="lvl" style="color:${L ? L.fg : 'var(--muted)'}">${L ? L.label.toUpperCase() : u.DASH}</span></b>
        <p>${u.esc(action.charAt(0).toUpperCase() + action.slice(1))}</p></div>
      </div>`;
    }).join('');
  }

  const seg = $('#hzSeg');
  const drawSeg = () => { seg.innerHTML = u.HAZARDS.map(h => `<button type="button" data-hz="${h.key}" aria-pressed="${h.key === hz}">${u.icon(h.icon)}${u.esc(h.label)}</button>`).join(''); };
  drawSeg();
  seg.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; hz = b.dataset.hz; u.$$('button', seg).forEach(x => x.setAttribute('aria-pressed', String(x === b))); renderLevels(); });
  function renderLevels() {
    const g = S.guide().hazards[hz];
    $('#lvCards').innerHTML = u.LEVEL_ORDER.map(k => {
      const x = g[k], L = u.LEVELS[k];
      return `<article class="card lvl-card lv-${k}" style="background:${L.bg}26">
        <h3><span class="badge badge-lg lv-${k}">${L.label}</span></h3>
        <p class="meaning" style="margin:0">${u.esc(t(x.meaning))}</p>
        <ul>${x.actions.map(a => `<li>${u.esc(t(a))}</li>`).join('')}</ul>
      </article>`;
    }).join('');
  }

  function renderSiren() {
    const g = S.guide();
    $('#srNote').textContent = t(g.sirenNote);
    $('#srList').innerHTML = g.siren.map(s => `<div class="step"><div><b>${u.esc(t(s.pattern))}</b><p>${u.esc(t(s.meaning))}</p></div></div>`).join('');
  }

  let evMap = null;
  function renderEvac() {
    const g = S.guide();
    if (evMap) evMap.remove();
    evMap = MT.map.evacuationMap($('#evMap'), g);
    $('#apList').innerHTML = g.assemblyPoints.map(a => `<div class="call" style="cursor:default"><span class="ico-box" style="background:#DCFCE7;color:#166534">${u.icon('flag')}</span><div><b>${u.esc(t(a.name))}</b><span>${u.esc(t(a.note || ''))}</span></div></div>`).join('');
  }

  function renderEmergency() {
    $('#emList').innerHTML = MT.config.emergency.map(e => {
      const dial = /^[\d+\s-]+$/.test(e.number);
      const inner = `<span class="ico-box">${u.icon('phone')}</span><div><b>${u.esc(t(e.label))}</b><span>${u.esc(e.number)}</span></div>`;
      return dial ? `<a class="call" href="tel:${e.number.replace(/\s/g, '')}">${inner}</a>` : `<div class="call">${inner}</div>`;
    }).join('');
  }

  renderStatus(); renderLevels(); renderSiren(); renderEvac(); renderEmergency();
  S.subscribe(r => {
    if (r === 'lang') { drawSeg(); renderLevels(); renderSiren(); renderEvac(); renderEmergency(); }
    if (r !== 'prefs') renderStatus();
  });
})();
