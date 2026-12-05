/* MISTRAIL — Halaman Peringatan (/peringatan) */
(async function () {
  'use strict';
  await MT.app.boot();
  const u = MT.u, S = MT.store, $ = u.$, t = MT.t;
  const H = 3600000;
  let shown = 30;
  let tlHazard = 'landslide';
  const seen = new Set(S.alerts().map(a => a.id));

  // ---------- Filter ----------
  // Opsi pertama ("Semua …") ada di HTML; sisanya diisi ulang saat bahasa berganti, pilihan tetap dipertahankan.
  function fillOptions(sel, html) { const el = $(sel), v = el.value; while (el.options.length > 1) el.remove(1); el.insertAdjacentHTML('beforeend', html); el.value = v; }
  const drawFilters = () => {
    fillOptions('#fHz', u.HAZARDS.map(h => `<option value="${h.key}">${u.esc(h.label)}</option>`).join(''));
    fillOptions('#fLv', u.LEVEL_ORDER.map(k => `<option value="${k}">${u.esc(u.LEVELS[k].label)}</option>`).join(''));
    $('#fTo').placeholder = t('sekarang');
  };
  drawFilters();
  $('#fNode').insertAdjacentHTML('beforeend', S.nodes().map(n => `<option value="${u.esc(n.id)}">${u.esc(n.id)} · ${u.esc(n.name)}</option>`).join(''));
  const end0 = S.lastUpdate() || Date.now();
  $('#fFrom').value = u.toInput(end0 - 72 * H);
  $('#fTo').value = '';
  const f = () => ({
    hz: $('#fHz').value, node: $('#fNode').value, lv: $('#fLv').value, siren: $('#fSiren').checked,
    from: u.fromInput($('#fFrom').value), to: u.fromInput($('#fTo').value)
  });
  ['#fHz', '#fNode', '#fLv', '#fFrom', '#fTo', '#fSiren'].forEach(s => $(s).addEventListener('change', () => { shown = 30; if (s === '#fHz' && $('#fHz').value) setTl($('#fHz').value); render(); }));

  function filtered() {
    const x = f();
    return S.alerts().filter(a =>
      (!x.hz || a.hazard === x.hz) && (!x.node || a.nodeId === x.node) && (!x.lv || a.toLevel === x.lv) &&
      (!x.siren || a.sirenTriggered) && (x.from == null || a.ts >= x.from) && (x.to == null || a.ts <= x.to));
  }

  // ---------- Tab ----------
  const tabs = [$('#tabA'), $('#tabS')];
  function selectTab(t) {
    tabs.forEach(b => { const on = b === t; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; $('#' + b.getAttribute('aria-controls')).hidden = !on; });
  }
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => selectTab(t));
    t.addEventListener('keydown', e => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { const n = tabs[(i + 1) % 2]; selectTab(n); n.focus(); } });
  });

  // ---------- Daftar ----------
  function renderList(list) {
    $('#lsSub').textContent = t('{n} peringatan sesuai filter · terbaru di atas', { n: u.num(list.length) });
    $('#list').innerHTML = list.slice(0, shown).map(a => {
      const n = S.node(a.nodeId), h = u.HAZARD[a.hazard];
      const up = u.levelRank(a.toLevel) > u.levelRank(a.fromLevel);
      const isNew = !seen.has(a.id); seen.add(a.id);
      return `<li class="arow${isNew ? ' new' : ''}">
        <div class="t">${u.time(a.ts)}<small>${u.dateShort(a.ts)}</small></div>
        <span class="ico-box hz-ico" title="${h.label}">${u.icon(h.icon)}</span>
        <div class="what">
          <div><b>${h.label}</b> ${up ? t('naik') : t('turun')} · <a href="node.html?id=${encodeURIComponent(a.nodeId)}">${u.esc(a.nodeId)}</a> ${n ? u.esc(n.name) : ''} ${u.virtualTag(n)}</div>
          <div class="meta">${a.note || a.noteMsg ? u.esc(u.alertNote(a)) : (n ? u.NODE_TYPE[n.type] : '')}</div>
        </div>
        <div class="right">
          <span class="badge lv-${a.fromLevel}">${u.LEVELS[a.fromLevel].label}</span><span class="arrow" aria-label="${t('menjadi')}">→</span>${u.badge(a.toLevel, a.value)}
          ${a.sirenTriggered ? `<span class="siren-flag">${u.icon('siren')}${t('Sirene')}</span>` : ''}
        </div>
      </li>`;
    }).join('') || `<li class="empty">${u.icon('bell')}<b>${t('Tidak ada peringatan')}</b><span class="small">${t('Coba longgarkan filter.')}</span></li>`;
    $('#more').hidden = list.length <= shown;
    $('#moreTxt').textContent = t('Menampilkan {a} dari {b}', { a: Math.min(shown, list.length), b: list.length });
  }
  $('#btnMore').addEventListener('click', () => { shown += 30; render(); });

  // ---------- Garis waktu ----------
  const tlSeg = $('#tlSeg');
  const drawTlControls = () => {
    tlSeg.innerHTML = u.HAZARDS.map(h => `<button type="button" data-hz="${h.key}" aria-pressed="${h.key === tlHazard}">${u.esc(h.short)}</button>`).join('');
    $('#tlLegend').innerHTML = u.LEVEL_ORDER.map(k => `<span class="sw"><i style="background:${u.LEVELS[k].strong}"></i>${u.LEVELS[k].label}</span>`).join('') + `<span class="sw"><i style="background:#fff;border:2px solid #0E1726;border-radius:50%"></i>${t('Titik = waktu perubahan level')}</span>`;
  };
  drawTlControls();
  function setTl(k) { tlHazard = k; u.$$('button', tlSeg).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.hz === k))); }
  tlSeg.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; setTl(b.dataset.hz); renderTimeline(); });

  function renderTimeline() {
    const x = f();
    const t1 = x.to || Date.now(), t0 = x.from || t1 - 72 * H;
    const span = Math.max(1, t1 - t0);
    const pos = ts => ((ts - t0) / span * 100).toFixed(3) + '%';
    const al = S.alerts().filter(a => a.hazard === tlHazard && (!x.node || a.nodeId === x.node) && a.ts >= t0 && a.ts <= t1).sort((a, b) => a.ts - b.ts);
    const byNode = new Map();
    for (const a of al) { if (!byNode.has(a.nodeId)) byNode.set(a.nodeId, []); byNode.get(a.nodeId).push(a); }
    // urutkan baris menurut waktu kenaikan pertama (memperlihatkan perambatan, mis. hulu → tengah → desa)
    const order = [...byNode.entries()].sort((a, b) => a[1][0].ts - b[1][0].ts);
    $('#tlSub').textContent = t('{hazard} · {from} – {to} WIB · baris diurutkan menurut perubahan pertama', { hazard: u.HAZARD[tlHazard].label, from: u.dateTime(t0), to: u.dateTime(t1) });
    const ticks = [];
    for (let i = 0; i <= 6; i++) { const ts = t0 + span * i / 6; ticks.push(`<span style="left:${(i / 6 * 100).toFixed(2)}%">${span > 30 * H ? u.dateShort(ts) + ' ' : ''}${u.time(ts)}</span>`); }
    if (!order.length) { $('#timeline').innerHTML = `<div class="empty">${u.icon('activity')}<b>${t('Tidak ada perubahan level')}</b><span class="small">${t('Tidak ada peringatan {hazard} dalam rentang ini.', { hazard: u.HAZARD[tlHazard].label.toLowerCase() })}</span></div>`; return; }
    $('#timeline').innerHTML = `<div class="tl-axis">${ticks.join('')}</div>` + order.map(([id, list]) => {
      const n = S.node(id);
      const segs = [];
      let cur = list[0].fromLevel, start = t0;
      for (const a of list) { segs.push([start, a.ts, cur]); cur = a.toLevel; start = a.ts; }
      segs.push([start, t1, cur]);
      return `<div class="tl-row">
        <div class="tl-label"><a href="node.html?id=${encodeURIComponent(id)}">${u.esc(id)}</a><small>${n ? u.esc(n.name) : ''}</small></div>
        <div class="tl-track">
          ${segs.map(([a, b, lv]) => `<div class="tl-seg" style="left:${pos(a)};width:calc(${pos(b)} - ${pos(a)});background:${u.LEVELS[lv].strong};opacity:${lv === 'normal' ? .35 : .85}"></div>`).join('')}
          ${list.map(a => `<span class="tl-mark" style="left:${pos(a.ts)};background:${u.LEVELS[a.toLevel].strong}" title="${u.time(a.ts)} · ${u.LEVELS[a.fromLevel].label} → ${u.LEVELS[a.toLevel].label}${a.value != null ? ` (${a.value})` : ''}"></span>`).join('')}
        </div>
      </div>`;
    }).join('');
  }

  // ---------- Log sirene ----------
  function renderSiren() {
    const x = f();
    const ev = S.sirenEvents().filter(e => (x.from == null || (e.offAt || Date.now()) >= x.from) && (x.to == null || e.onAt <= x.to) && (!x.node || e.reason.nodeId === x.node) && (!x.hz || e.reason.hazard === x.hz));
    $('#cntS').textContent = ev.length;
    $('#sTbl').tBodies[0].innerHTML = ev.map(e => {
      const n = S.node(e.reason.nodeId);
      const dur = u.duration(((e.offAt || Date.now()) - e.onAt) / 60000);
      return `<tr>
        <td class="nowrap tnum">${u.dateTime(e.onAt)}</td>
        <td class="nowrap tnum">${e.offAt ? u.dateTime(e.offAt) : '<span class="siren-flag">' + u.icon('siren') + t('Masih menyala') + '</span>'}</td>
        <td class="nowrap">${dur}</td>
        <td class="nowrap"><a class="node-link" href="node.html?id=${encodeURIComponent(e.reason.nodeId)}">${u.esc(e.reason.nodeId)}</a> <span class="muted">${n ? u.esc(n.name) : ''}</span></td>
        <td class="nowrap">${u.HAZARD[e.reason.hazard] ? u.HAZARD[e.reason.hazard].label : u.esc(e.reason.hazard)}</td>
        <td class="r">${u.badge(u.levelOf(e.reason.value), e.reason.value)}</td>
        <td>${u.esc(e.gatewayId)}</td>
      </tr>`;
    }).join('') || `<tr><td colspan="7"><div class="empty">${u.icon('siren')}<b>${t('Tidak ada aktivitas sirene')}</b></div></td></tr>`;
  }

  function render() {
    const list = filtered();
    $('#cntA').textContent = list.length;
    renderList(list); renderTimeline(); renderSiren();
  }
  render();
  S.subscribe(reason => {
    if (reason === 'lang') { drawFilters(); drawTlControls(); }
    if (reason !== 'prefs') render();
  });
})();
