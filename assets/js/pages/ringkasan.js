/* MISTRAIL — Halaman Ringkasan (/) */
(async function () {
  'use strict';
  await MT.app.boot();
  const u = MT.u, S = MT.store, $ = u.$, t = MT.t;

  let hazard = u.ls.get('mt.mapHazard', 'landslide');
  let sort = u.ls.get('mt.nodeSort', { key: 'id', dir: 1 });
  const seenAlerts = new Set(S.alerts().slice(0, 6).map(a => a.id));

  const toggle = $('#toggleVirtual');
  toggle.checked = S.showVirtual();
  toggle.addEventListener('change', () => S.showVirtual(toggle.checked));

  const nodes = () => S.nodes({ includeVirtual: S.showVirtual() });

  // ---------- Kartu indeks ----------
  function renderCards() {
    const list = nodes().filter(n => n.latest);
    $('#hazardCards').innerHTML = u.HAZARDS.map(h => {
      let top = null;
      const counts = { awas: 0, siaga: 0, waspada: 0 };
      for (const n of list) {
        const v = n.latest.indices[h.key], lv = n.latest.levels[h.key];
        if (lv in counts) counts[lv]++;
        if (!top || v > top.v) top = { v, lv, n };
      }
      if (!top) {
        return `<article class="card hz-card"><div class="hz-top"><div class="hz-name"><span class="ico-box">${u.icon(h.icon)}</span>${h.label}</div>${u.badge(null)}</div>
          <div class="hz-val"><span class="big">${u.DASH}</span><span class="of">/ 100</span></div><div class="hz-foot">${t('Belum ada data node.')}</div></article>`;
      }
      const L = u.LEVELS[top.lv];
      const parts = ['awas', 'siaga', 'waspada'].filter(k => counts[k]).map(k => `<b>${counts[k]}</b> ${u.LEVELS[k].label}`);
      const summary = parts.length ? parts.join(' · ') : t('semua node Normal');
      return `
        <article class="card hz-card" style="--hz:${L.strong};--hz-bg:${L.bg};--hz-fg:${L.fg}">
          <div class="hz-top">
            <div class="hz-name"><span class="ico-box">${u.icon(h.icon)}</span>${h.label}</div>
            ${u.badge(top.lv)}
          </div>
          <div class="hz-val"><span class="big">${Math.round(top.v)}</span><span class="of">/ 100</span></div>
          <div class="bar" role="img" aria-label="${t('Indeks {hazard} {v} dari 100, {level}', { hazard: h.label, v: Math.round(top.v), level: L.label })}"><span style="width:${Math.max(2, top.v)}%;--c:${L.strong}"></span><i class="bar-ticks"></i></div>
          <div class="hz-foot">${t('Tertinggi di')} <a href="node.html?id=${encodeURIComponent(top.n.id)}"><b>${u.esc(top.n.id)}</b></a> · ${summary}</div>
        </article>`;
    }).join('');
  }

  // ---------- Peta ----------
  const seg = $('#hazardSeg');
  const drawSeg = () => { seg.innerHTML = u.HAZARDS.map(h => `<button type="button" data-hz="${h.key}" aria-pressed="${h.key === hazard}">${u.icon(h.icon)}<span>${u.esc(h.label)}</span></button>`).join(''); };
  drawSeg();
  seg.addEventListener('click', e => {
    const b = e.target.closest('button[data-hz]'); if (!b) return;
    hazard = b.dataset.hz; u.ls.set('mt.mapHazard', hazard);
    u.$$('button', seg).forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    renderMap();
  });
  const hmap = MT.map.hazardMap($('#map'), { onNodeClick: id => { location.href = 'node.html?id=' + encodeURIComponent(id); } });
  function drawLegend() {
    const R = u.levelRanges();
    $('#mapLegend').innerHTML =
      u.LEVEL_ORDER.map(k => `<span class="sw"><i style="background:${u.LEVELS[k].strong}"></i>${u.LEVELS[k].label} <span class="faint">${R[k]}</span></span>`).join('') +
      `<span class="sw" title="${t('Gradasi lapisan IDW')}">${t('Gradasi')} <span class="ramp">${u.IDW_STEPS.map(s => `<i style="background:${s[1]}"></i>`).join('')}</span></span>` +
      `<span class="sw river"><i></i>${t('Sungai')}</span>` +
      `<span class="sw"><i style="background:#fff;border:2px dashed #64748B;border-radius:50%"></i>${t('Node virtual')}</span>`;
  }
  drawLegend();

  function renderMap() {
    const list = nodes();
    const res = hmap.update(list, hazard);
    const msg = $('#mapMsg');
    if (res && !res.interpolated) {
      msg.hidden = false;
      msg.innerHTML = `<div class="notice notice-info">${u.icon('info')}<span>${t('Peta interpolasi membutuhkan minimal 3 node aktif. Saat ini {n} node mengirim data — hanya titik node yang ditampilkan.', { n: res.count })}</span></div>`;
    } else msg.hidden = true;
    $('#mapSub').textContent = res && res.interpolated
      ? t('Interpolasi IDW dari {n} node · {hazard}', { n: res.count, hazard: u.HAZARD[hazard].label })
      : t('{hazard} · titik node', { hazard: u.HAZARD[hazard].label });
  }

  // ---------- Gateway & sirene ----------
  function renderGateway() {
    const gw = S.gateway();
    const now = Date.now();
    const all = S.nodes();
    const active = all.filter(n => u.nodeStatus(n, now).key === 'ok').length;
    if (!gw) { $('#gwBody').innerHTML = `<div class="empty">${u.icon('router')}<b>${t('Gateway belum terdaftar')}</b></div>`; return; }
    const gs = u.gatewayStatus(gw, now);
    $('#gwName').textContent = gw.name;
    const s = gw.siren || {};
    const trig = s.triggeredBy;
    const node = trig ? S.node(trig.nodeId) : null;
    const sirenHtml = s.on ? `
      <div class="siren-box" role="alert">
        <h3>${u.icon('siren')} ${t('SIRENE MENYALA')}</h3>
        <dl>
          <dt>${t('Sejak')}</dt><dd>${u.time(s.since)} WIB <span style="font-weight:400;opacity:.8">(${u.duration(u.minutesAgo(s.since, now))})</span></dd>
          ${trig ? `<dt>${t('Dipicu')}</dt><dd>${u.esc(trig.nodeId)}${node ? ' · ' + u.esc(node.name) : ''}</dd>
          <dt>${t('Bahaya')}</dt><dd>${u.esc(u.HAZARD[trig.hazard] ? u.HAZARD[trig.hazard].label : trig.hazard)} · ${t('indeks {v}', { v: u.num(trig.value) })}</dd>` : ''}
        </dl>
        <p>${t('Menyala otomatis tanpa internet saat indeks ≥ {n} atau api terdeteksi.', { n: u.thresholds().sirenIndex })}</p>
      </div>` : `
      <div class="siren-off">${u.icon('siren')}<div><b>${t('Sirene mati')}</b><div class="xs muted">${t('Menyala otomatis tanpa internet saat indeks ≥ {n} atau api terdeteksi.', { n: u.thresholds().sirenIndex })}</div></div></div>`;
    $('#gwBody').innerHTML = sirenHtml + `
      <dl class="kv" style="margin-top:12px">
        <div><dt>${t('Status gateway')}</dt><dd><span class="status ${gs.online ? 'status-ok' : 'status-off'}"><span class="dot ${gs.online ? 'dot-green' : 'dot-red'}"></span>${gs.online ? t('Online') : t('Offline')}</span></dd></div>
        <div><dt>${t('Koneksi internet')}</dt><dd>${gs.net}</dd></div>
        <div><dt>${t('Node aktif')}</dt><dd>${t('{a} dari {b}', { a: active, b: all.length })}</dd></div>
        <div><dt>${t('Unggah Firestore terakhir')}</dt><dd>${u.time(gw.lastUploadAt)} WIB <small>· ${u.ago(gw.lastUploadAt, now)}</small></dd></div>
      </dl>`;
  }

  // ---------- Peringatan terbaru ----------
  function renderAlerts() {
    const show = S.showVirtual();
    const list = S.alerts().filter(a => { const n = S.node(a.nodeId); return show || !n || !n.isVirtual; }).slice(0, 6);
    const el = $('#alertList');
    if (!list.length) { el.innerHTML = `<li class="empty">${u.icon('bell')}<b>${t('Belum ada peringatan')}</b></li>`; return; }
    el.innerHTML = list.map(a => {
      const n = S.node(a.nodeId), h = u.HAZARD[a.hazard];
      const isNew = !seenAlerts.has(a.id);
      seenAlerts.add(a.id);
      return `<li class="arow${isNew ? ' new' : ''}">
        <div class="t">${u.time(a.ts)}<small>${u.dateShort(a.ts)}</small></div>
        <span class="ico-box hz-ico" title="${h.label}">${u.icon(h.icon)}</span>
        <div class="what">
          <div><b>${h.label}</b> · <a href="node.html?id=${encodeURIComponent(a.nodeId)}">${u.esc(a.nodeId)}</a> ${n ? u.esc(n.name) : ''} ${u.virtualTag(n)}</div>
          <div class="meta">${n ? u.NODE_TYPE[n.type] : ''}${a.note || a.noteMsg ? ' · ' + u.esc(u.alertNote(a)) : ''}</div>
        </div>
        <div class="right">${u.badge(a.toLevel, a.value)}${a.sirenTriggered ? `<span class="siren-flag">${u.icon('siren')}${t('Sirene')}</span>` : ''}</div>
      </li>`;
    }).join('');
  }

  // ---------- Analisis ----------
  function renderAnalysis() {
    const a = S.analysis();
    if (!a) { $('#analysis').innerHTML = `<p class="muted small">${t('Belum ada hasil analisis.')}</p>`; $('#anSource').textContent = '—'; return; }
    $('#anSource').textContent = t('Sumber: {src}', { src: t(a.source) });
    const items = [
      [t('Selisih Siaga → Awas pada node longsor'), u.num(a.siagaToAwasHours, 1), t('jam')],
      [t('Lead time banjir, gauge hulu → desa'), u.num(a.floodLeadTimeMin), t('menit')],
      [t('Perambatan squall line melintasi jaringan'), u.num(a.squallPropagationMin), t('menit')],
      [t('Asap terdeteksi setelah api menyala'), u.num(a.smokeDetectionMin), t('menit')]
    ];
    $('#analysis').innerHTML = items.map(([k, v, unit]) => `<div class="stat"><span class="v">${v}<small>${unit}</small></span><span class="k">${k}</span></div>`).join('');
  }

  // ---------- Tabel status node ----------
  const COLS = [
    { key: 'id', get label() { return t('Node'); }, get: n => n.id },
    { key: 'loc', get label() { return t('Lokasi'); }, get: n => n.name },
    ...u.HAZARDS.map(h => ({ key: h.key, get label() { return h.short; }, get: n => n.latest ? n.latest.indices[h.key] : -1 })),
    { key: 'bat', get label() { return t('Baterai'); }, get: n => n.latest && n.latest.device.batteryV != null ? n.latest.device.batteryV : -1, r: true },
    { key: 'rssi', get label() { return t('Sinyal'); }, get: n => n.latest ? n.latest.device.rssiDbm : -999, r: true },
    { key: 'last', get label() { return t('Data terakhir'); }, get: n => n.lastSeenAt || 0 }
  ];
  const table = $('#nodeTable');
  function renderHead() {
    table.tHead.innerHTML = '<tr>' + COLS.map((c, i) => {
      const s = sort.key === c.key ? (sort.dir > 0 ? 'ascending' : 'descending') : null;
      return `<th scope="col" class="${i === 0 ? 'sticky-col' : ''}${c.r ? ' r' : ''}"${s ? ` aria-sort="${s}"` : ''}><button type="button" class="th-sort" data-sort="${c.key}"${s ? ' aria-sort' : ''}>${c.label}${u.icon('sort')}</button></th>`;
    }).join('') + '</tr>';
  }
  table.tHead.addEventListener('click', e => {
    const b = e.target.closest('[data-sort]'); if (!b) return;
    const k = b.dataset.sort;
    sort = sort.key === k ? { key: k, dir: -sort.dir } : { key: k, dir: ['id', 'loc'].includes(k) ? 1 : -1 };
    u.ls.set('mt.nodeSort', sort);
    renderHead(); renderTable();
  });
  function renderTable() {
    const now = Date.now();
    const col = COLS.find(c => c.key === sort.key) || COLS[0];
    const list = nodes().slice().sort((a, b) => {
      const x = col.get(a), y = col.get(b);
      return (typeof x === 'string' ? x.localeCompare(y) : x - y) * sort.dir;
    });
    $('#tbSub').textContent = t('{n} node · klik judul kolom untuk mengurutkan', { n: list.length });
    table.tBodies[0].innerHTML = list.map(n => {
      const l = n.latest, st = u.nodeStatus(n, now);
      return `<tr>
        <td class="sticky-col"><a class="node-link" href="node.html?id=${encodeURIComponent(n.id)}">${u.esc(n.id)}</a> ${u.virtualTag(n)}</td>
        <td><span class="nowrap">${u.esc(n.name)}</span><span class="cell-sub">${u.NODE_TYPE[n.type] || n.type}</span></td>
        ${u.HAZARDS.map(h => `<td>${l ? u.badge(l.levels[h.key], l.indices[h.key]) : u.badge(null)}</td>`).join('')}
        <td class="r tnum nowrap">${u.num(l && l.device.batteryV, 2, 'V')}</td>
        <td class="r tnum nowrap">${u.num(l && l.device.rssiDbm, 0, 'dBm')}</td>
        <td class="nowrap">${u.time(n.lastSeenAt)} WIB<span class="cell-sub ${st.key === 'late' ? 'late' : ''}">${st.label}</span></td>
      </tr>`;
    }).join('') || `<tr><td colspan="${COLS.length}"><div class="empty">${u.icon('radio')}<b>${t('Tidak ada node')}</b></div></td></tr>`;
  }

  function renderAll() { renderCards(); renderMap(); renderGateway(); renderAlerts(); renderAnalysis(); renderTable(); }
  renderHead();
  renderAll();
  S.subscribe(reason => {
    if (reason === 'clock') { renderGateway(); renderTable(); return; }
    if (reason === 'lang') { drawSeg(); drawLegend(); renderHead(); }
    renderAll();
  });
})();
