/* MISTRAIL — Halaman Detail node (node.html?id=N01) */
(async function () {
  'use strict';
  await MT.app.boot();
  const u = MT.u, S = MT.store, $ = u.$, C = MT.charts, t = MT.t;
  const id = (u.param('id') || '').toUpperCase();
  const H = 3600000;
  const DIR = {
    get U() { return t('Utara'); }, get TL() { return t('Timur laut'); }, get T() { return t('Timur'); }, get TG() { return t('Tenggara'); },
    get S() { return t('Selatan'); }, get BD() { return t('Barat daya'); }, get B() { return t('Barat'); }, get BL() { return t('Barat laut'); }
  };

  let range = u.ls.get('mt.nodeRange', 24);
  let idxHazard = 'landslide';
  let all72 = [];
  let chartOk = true;

  function node() { return S.node(id); }
  if (!node()) {
    $('#notFound').hidden = false;
    const drawNF = () => {
      $('#nfText').textContent = id ? t('Tidak ada node dengan ID "{id}". Periksa kembali alamat halaman.', { id }) : t('ID node tidak disertakan pada alamat halaman.');
      document.title = t('Node tidak ditemukan · MISTRAIL');
    };
    drawNF(); MT.i18n.onChange(drawNF);
    return;
  }
  $('#nodeView').hidden = false;
  $('#lnkHistory').href = 'riwayat.html?node=' + encodeURIComponent(id);
  $('#lnkDevice').href = 'perangkat.html?id=' + encodeURIComponent(id);

  // ---------- Kepala ----------
  function renderHead() {
    const n = node(), now = Date.now();
    const st = u.nodeStatus(n, now);
    document.title = `${n.id} ${n.name} · MISTRAIL`;
    $('#nodeTitle').innerHTML = `${u.esc(n.id)} · ${u.esc(n.name)} ${u.virtualTag(n)}`;
    $('#nodeMeta').innerHTML = `
      <span class="chip">${u.icon(n.type === 'river_gauge' ? 'waves' : 'mountain')}${u.NODE_TYPE[n.type]}</span>
      <span class="chip"><span class="dot ${st.key === 'ok' ? 'dot-green' : st.key === 'late' ? 'dot-amber' : 'dot-gray'}"></span>
        <span class="${st.key === 'late' ? 'late' : ''}">${st.key === 'ok' ? t('Online') : st.label}</span> · ${u.time(n.lastSeenAt)} WIB</span>
      <span class="chip">${u.icon('pin')}${u.num(n.location.lat, 5)}, ${u.num(n.location.lng, 5)}</span>
      <span class="chip">${u.icon('mountain')}${t('Elevasi {v}', { v: u.num(n.location.elevationM, 0, t('m dpl')) })}</span>
      ${u.placementCheck(n).moved ? `<a class="chip chip-warn" href="perangkat.html?id=${encodeURIComponent(n.id)}">${u.icon('alert')}${t('Posisi alat mungkin berubah — perlu dicek')}</a>` : ''}`;
  }

  // ---------- Kartu indeks ----------
  function renderCards() {
    const n = node(), l = n.latest;
    $('#nodeOverall').innerHTML = u.overallCard(l);
    $('#nodeReco').innerHTML = l ? u.recoCard(u.recoView(l.levels, S.recommendation(n.id), { id: n.id, reason: l.deviceReason })) : '';
    $('#nodeCards').innerHTML = u.HAZARDS.map(h => {
      if (!l) return `<article class="card hz-card"><div class="hz-top"><div class="hz-name"><span class="ico-box">${u.icon(h.icon)}</span>${h.label}</div>${u.badge(null)}</div><div class="hz-val"><span class="big">${u.DASH}</span></div><div class="hz-foot">${t('Belum ada data.')}</div></article>`;
      const v = l.indices[h.key], lv = l.levels[h.key], L = u.LEVELS[lv];
      if (v == null) {
        // Longsor: level + alasan langsung dari alat (tanpa angka 0–100)
        const style = L ? `--hz:${L.strong};--hz-bg:${L.bg};--hz-fg:${L.fg}` : '';
        return `
        <article class="card hz-card" style="${style}">
          <div class="hz-top"><div class="hz-name"><span class="ico-box">${u.icon(h.icon)}</span>${h.label}</div>${u.badge(lv)}</div>
          <div class="hz-val"><span class="big hz-level">${L ? L.label : u.DASH}</span></div>
          <div class="hz-reason">${u.esc(u.lsReasons(l) || (L ? '' : t('Alat belum mengirim status')))}</div>
          <div class="hz-foot">${t('Tanah {v}', { v: u.soilState(l) || u.DASH })} · ${t('geser {v}', { v: u.num(l.tilt.deltaDeg, 2, '°') })} · ${t('laju miring {v}', { v: u.signed(l.tilt.rateDegH, 2, t('°/jam')) })}
            <br><span class="faint">${t('Status & alasan dari alat')}</span></div>
        </article>`;
      }
      const past = findAt(l.ts - 8 * H);
      let delta = t('Belum cukup data 8 jam terakhir');
      if (past) {
        const d = Math.round(v - past.indices[h.key]);
        delta = d > 0 ? t('Naik <b>{d}</b> poin dalam 8 jam terakhir', { d }) : d < 0 ? t('Turun <b>{d}</b> poin dalam 8 jam terakhir', { d: -d }) : t('Stabil dalam 8 jam terakhir');
      }
      if (h.key === 'flood') {
        delta += l.flood && l.flood.status
          ? '<br><span class="faint">' + t('Level dari status alat: {s} · tinggi air {cm}. Angka = indeks curah hujan (pembanding).', { s: u.esc(t(l.flood.status)), cm: u.num(l.flood.waterCm, 0, 'cm') }) + '</span>'
          : '<br><span class="faint">' + t('Dari curah hujan saja, tanpa sensor muka air') + '</span>';
      }
      if (h.key === 'fire' && (l.flame.detected || l.flame.pending)) delta = `<b>${l.flame.detected ? t('Kebakaran terkonfirmasi sensor api') : t('Api terdeteksi, menunggu konfirmasi 30 detik')}</b><br>` + delta;
      return `
        <article class="card hz-card" style="--hz:${L.strong};--hz-bg:${L.bg};--hz-fg:${L.fg}">
          <div class="hz-top"><div class="hz-name"><span class="ico-box">${u.icon(h.icon)}</span>${h.label}</div>${u.badge(lv)}</div>
          <div class="hz-val"><span class="big">${Math.round(v)}</span><span class="of">/ 100</span></div>
          <div class="bar" role="img" aria-label="${t('Indeks {hazard} {v}, {level}', { hazard: h.label, v: Math.round(v), level: L.label })}"><span style="width:${Math.max(2, v)}%;--c:${L.strong}"></span><i class="bar-ticks"></i></div>
          <div class="hz-foot">${delta}</div>
        </article>`;
    }).join('');
  }
  function findAt(ts) {
    // bacaan terdekat ≤ ts (toleransi 30 menit)
    for (let i = all72.length - 1; i >= 0; i--) if (all72[i].ts <= ts) return ts - all72[i].ts <= 30 * 60000 ? all72[i] : null;
    return null;
  }

  // ---------- Grafik ----------
  const idxSeg = $('#idxSeg');
  const drawIdxSeg = () => { idxSeg.innerHTML = u.HAZARDS.map(h => `<button type="button" data-hz="${h.key}" aria-pressed="${h.key === idxHazard}">${u.esc(h.short)}</button>`).join(''); };
  drawIdxSeg();
  idxSeg.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    idxHazard = b.dataset.hz;
    u.$$('button', idxSeg).forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    drawIndex();
  });
  const rangeSeg = $('#rangeSeg');
  u.$$('button', rangeSeg).forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.range === range)));
  rangeSeg.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    range = +b.dataset.range; u.ls.set('mt.nodeRange', range);
    u.$$('button', rangeSeg).forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    drawCharts();
  });

  function rangeData() {
    const end = all72.length ? all72[all72.length - 1].ts : Date.now();
    return all72.filter(r => r.ts > end - range * H);
  }
  /** Seri untuk grafik: 24 jam = data 10 menit, 72 jam = rata-rata per jam. */
  function series(list, pick, agg = 'avg') {
    if (range === 24) return { labels: list.map(r => u.time(r.ts)), values: list.map(pick), ts: list.map(r => r.ts) };
    const b = agg === 'sum' ? hourlySum(list, pick) : u.hourly(list, pick);
    return { labels: b.map(x => (u.wib(x.ts).H === 0 ? u.dateShort(x.ts) + ' ' : '') + u.time(x.ts)), values: b.map(x => x.v), ts: b.map(x => x.ts) };
  }
  function hourlySum(list, pick) {
    const m = new Map();
    for (const r of list) { const k = Math.floor(r.ts / H) * H; m.set(k, (m.get(k) || 0) + (pick(r) || 0)); }
    return [...m.entries()].sort((a, b) => a[0] - b[0]).map(([ts, v]) => ({ ts, v: Math.round(v * 10) / 10 }));
  }

  function drawIndex() {
    if (!chartOk) return;
    const list = rangeData();
    const h = u.HAZARD[idxHazard];
    const byLevel = list.length && list[list.length - 1].indices[idxHazard] == null;   // longsor 1 sensor
    const s = series(list, r => (byLevel ? (r.levels[idxHazard] ? u.levelRank(r.levels[idxHazard]) : null) : r.indices[idxHazard]));
    // Kenaikan level (dari field levels yang dikirim node)
    let siaga = null, awas = null;
    for (let i = 1; i < list.length; i++) {
      const a = list[i - 1].levels[idxHazard], b = list[i].levels[idxHazard];
      if (u.levelRank(b) > u.levelRank(a)) {
        if (b === 'siaga' || (b === 'awas' && u.levelRank(a) < 2)) siaga = list[i].ts;
        if (b === 'awas') awas = list[i].ts;
      }
    }
    if (siaga && awas && siaga > awas) siaga = null;
    const idxOf = ts => { let k = 0; for (let i = 0; i < s.ts.length; i++) if (s.ts[i] <= ts) k = i; return k; };
    const items = [];
    if (siaga) items.push({ index: idxOf(siaga), label: u.LEVELS.siaga.label + ' ' + u.time(siaga), color: u.LEVELS.siaga.strong });
    if (awas) items.push({ index: idxOf(awas), label: u.LEVELS.awas.label + ' ' + u.time(awas), color: u.LEVELS.awas.strong });

    if (byLevel) {
      // Longsor: status alat per bacaan (0 Normal … 3 Awas), garis bertangga
      const lvName = (v) => { const k = u.LEVEL_ORDER[Math.round(v)]; return k ? u.LEVELS[k].label : u.DASH; };
      C.draw('chIdx', {
        type: 'line',
        data: { labels: s.labels, datasets: [{ label: t('Status longsor dari alat'), data: s.values, borderColor: '#0E1726', borderWidth: 2.2, spanGaps: true, stepped: true }] },
        options: {
          scales: { x: C.axisX(range === 24 ? 8 : 9), y: C.axisY('', { min: 0, max: 3, ticks: { stepSize: 1, callback: lvName } }) },
          plugins: { markers: { items }, tooltip: { callbacks: { label: c => ` ${lvName(c.parsed.y)}` } } }
        },
        plugins: [C.markers]
      });
    } else C.draw('chIdx', {
      type: 'line',
      data: { labels: s.labels, datasets: [{ label: t('Indeks {hazard}', { hazard: h.label }), data: s.values, borderColor: '#0E1726', borderWidth: 2.2, spanGaps: true }] },
      options: {
        scales: { x: C.axisX(range === 24 ? 8 : 9), y: C.axisY(t('Indeks'), { min: 0, max: 100, ticks: { stepSize: 25 } }) },
        plugins: { levelBands: { enabled: true }, markers: { items }, tooltip: { callbacks: { label: c => ` ${t('Indeks')}: ${u.num(c.parsed.y, 0)} (${u.LEVELS[u.levelOf(c.parsed.y)].label})` } } }
      },
      plugins: [C.levelBands, C.markers]
    });

    let cap;
    if (siaga && awas) cap = t('Masuk Siaga pukul {a} dan Awas pukul {b}: selisih {h} jam.', { a: u.time(siaga), b: u.time(awas), h: u.num((awas - siaga) / H, 1) });
    else if (awas) cap = t('Masuk Awas pukul {a} WIB.', { a: u.time(awas) });
    else if (siaga) cap = t('Masuk Siaga pukul {a} WIB.', { a: u.time(siaga) });
    else cap = t('Tidak ada kenaikan ke Siaga atau Awas dalam {n} jam terakhir.', { n: range });
    $('#idxCaption').innerHTML = u.icon('info') + `<span>${h.label}: ${cap}${range === 72 ? ` <span class="faint">${t('Grafik 72 jam memakai rata-rata per jam.')}</span>` : ''}</span>`;
  }

  function drawCharts() {
    if (!chartOk) return;
    const list = rangeData();
    $('#trendSub').textContent = list.length ? t('{from} – {to} WIB · {n} bacaan', { from: u.dateTime(list[0].ts), to: u.dateTime(list[list.length - 1].ts), n: list.length }) : t('Belum ada bacaan');
    drawIndex();

    const rain = hourlySum(list, r => r.rain.mm10m);
    C.draw('chRain', {
      type: 'bar',
      data: { labels: rain.map(x => (range === 72 && u.wib(x.ts).H === 0 ? u.dateShort(x.ts) + ' ' : '') + u.time(x.ts)), datasets: [{ label: t('Hujan'), data: rain.map(x => x.v), backgroundColor: '#3B82F6', borderRadius: 3, maxBarThickness: 18 }] },
      options: { scales: { x: C.axisX(8), y: C.axisY('mm', { beginAtZero: true }) }, plugins: { tooltip: C.tooltipUnit('mm') } }
    });

    // Tanah digital: 100 = Basah, 0 = Kering (72 jam: % bacaan Basah per jam)
    const sp = series(list, r => (r.soil.state ? (r.soil.state === 'basah' ? 100 : 0) : null));
    const soilLbl = (v) => (v == null ? u.DASH : v >= 100 ? t('Basah') : v <= 0 ? t('Kering') : t('Basah {p}%', { p: Math.round(v) }));
    C.draw('chSoil', {
      type: 'line',
      data: { labels: sp.labels, datasets: [{ label: t('Kondisi tanah'), data: sp.values, borderColor: '#0F766E', backgroundColor: 'rgba(15,118,110,.12)', fill: true, stepped: range === 24, spanGaps: false }] },
      options: {
        scales: { x: C.axisX(8), y: C.axisY('', { min: 0, max: 100, ticks: { stepSize: 100, callback: soilLbl } }) },
        plugins: { tooltip: { callbacks: { label: c => ` ${soilLbl(c.parsed.y)}` } } }
      }
    });

    const n = node();
    const hasWater = n.type === 'river_gauge' || list.some(r => r.water);
    $('#cardWater').hidden = !hasWater;
    if (hasWater) {
      const w = series(list, r => r.water ? r.water.levelCm : null);
      C.draw('chWater', {
        type: 'line',
        data: { labels: w.labels, datasets: [{ label: t('Muka air'), data: w.values, borderColor: '#2563EB', backgroundColor: 'rgba(37,99,235,.12)', fill: true }] },
        options: { scales: { x: C.axisX(8), y: C.axisY('cm', { beginAtZero: true }) }, plugins: { tooltip: C.tooltipUnit('cm', 0) } }
      });
    }

    const wa = series(list, r => r.wind.avgMs), wg = series(list, r => r.wind.gustMs);
    C.draw('chWind', {
      type: 'line',
      data: { labels: wa.labels, datasets: [{ label: t('Rata-rata'), data: wa.values, borderColor: '#0F766E' }, { label: t('Hembusan'), data: wg.values, borderColor: '#7C3AED', borderDash: [6, 4], borderWidth: 1.6 }] },
      options: { scales: { x: C.axisX(8), y: C.axisY('m/s', { beginAtZero: true }) }, plugins: { tooltip: C.tooltipUnit('m/s') } }
    });
    const pr = series(list, r => r.air.pressureHpa);
    C.draw('chPress', {
      type: 'line',
      data: { labels: pr.labels, datasets: [{ label: t('Tekanan'), data: pr.values, borderColor: '#475569' }] },
      options: { scales: { x: C.axisX(8), y: C.axisY('hPa') }, plugins: { tooltip: C.tooltipUnit('hPa') } }
    });
  }

  // Teks yang dikirim alat (RTDB) — ditandai agar terjemahannya ikut diekstrak; ditampilkan lewat t(nilai).
  MT.tm('Kering'); MT.tm('Lembap'); MT.tm('Basah'); MT.tm('Tidak hujan'); MT.tm('Hujan ringan'); MT.tm('Hujan sedang');
  MT.tm('Hujan lebat'); MT.tm('Hujan sangat lebat'); MT.tm('AMAN'); MT.tm('PEMANASAN'); MT.tm('WASPADA'); MT.tm('SIAGA');
  MT.tm('AWAS'); MT.tm('BAHAYA'); MT.tm('Tanah basah'); MT.tm('Normal'); MT.tm('Kondisi normal');

  // ---------- Bacaan sensor ----------
  function sumLast(n, pick) {
    const l = all72.slice(-n);
    return l.length ? Math.round(l.reduce((s, r) => s + (pick(r) || 0), 0) * 10) / 10 : null;
  }
  function kv(rows) { return `<dl class="kv">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`; }
  function card(icon, title, ref, body) {
    return `<section class="card sensor-card"><div class="card-head"><h3><span class="ico-box">${u.icon(icon)}</span><span>${title}<span class="hz-ref" style="display:block">${ref}</span></span></h3></div><div class="card-body">${body}</div></section>`;
  }
  function renderSensors() {
    const n = node(), l = n.latest;
    if (!l) { $('#sensorCards').innerHTML = `<div class="card" style="grid-column:1/-1"><div class="empty">${u.icon('activity')}<b>${t('Belum ada bacaan')}</b></div></div>`; return; }
    $('#readingTime').textContent = t('Diukur {when} WIB · diterima {recv}', { when: u.dateTime(l.ts), recv: u.time(l.receivedAt) });
    const mm1h = l.rain.mm1h != null ? l.rain.mm1h : sumLast(6, r => r.rain.mm10m);
    const mm24h = l.rain.mm24h != null ? l.rain.mm24h : sumLast(144, r => r.rain.mm10m);
    const strikes1h = sumLast(6, r => r.lightning.strikes10m);
    let trend = u.DASH;
    if (l.lightning.distanceKm != null) {
      const prev = all72.slice(-4, -1).reverse().find(r => r.lightning.distanceKm != null);
      if (prev) trend = l.lightning.distanceKm < prev.lightning.distanceKm ? `<span style="color:#B91C1C">${t('Mendekat')}</span>` : l.lightning.distanceKm > prev.lightning.distanceKm ? t('Menjauh') : t('Tetap');
    }
    const since = l.ts - 24 * H;
    const got = all72.filter(r => r.ts > since).length;
    const cal = n.calibration && n.calibration.tiltBaseline;
    const has = (v) => v != null;
    const perDay = Math.round(1440 / (n.sendIntervalMin || 10));
    const yes = (v) => v ? `<span class="badge lv-awas">${t('Ya')}</span>` : t('Tidak');
    const c = l.calc;

    const rd = n.readiness;
    $('#sensorCards').innerHTML = [
      rd ? `<section class="card sensor-card ready-wide"><div class="card-head"><h3><span class="ico-box">${u.icon('calendar')}</span><span>${t('Kesiapsiagaan harian')}<span class="hz-ref" style="display:block">${t('Pola {n} hari terakhir', { n: rd.days.length })}</span></span></h3>${u.readyBadge(rd.level, 'badge-lg')}</div><div class="card-body">${u.readyBody(rd)}</div></section>` : '',
      card('droplet', t('Hujan & tanah'), t('Indeks longsor'), kv([
        [t('Hujan 10 menit'), u.num(l.rain.mm10m, 1, 'mm')],
        [t('Hujan 1 jam'), u.num(mm1h, 1, 'mm')],
        [t('Hujan 24 jam'), u.num(mm24h, 1, 'mm')],
        ...(l.rain.category ? [[t('Kategori hujan'), u.esc(t(l.rain.category))]] : []),
        ...(has(l.tilt.pitchDeg) ? [
          [t('Kemiringan'), `${u.num(l.tilt.pitchDeg, 1)}° <small>/ roll ${u.num(l.tilt.rollDeg, 1)}°</small>`],
          [t('Perubahan dari acuan'), `${u.num(l.tilt.deltaDeg, 2)}°${cal ? ` <small>${t('acuan {v}°', { v: u.num(cal.pitchDeg, 1) })}</small>` : ''}`]] : []),
        [t('Kondisi tanah'), u.soilBadge(l) + (l.soil.mode ? ` <small>${u.esc(t(l.soil.mode))}</small>` : '')]
      ])),
      card('wind', t('Angin & udara'), t('Indeks cuaca ekstrem'), kv([
        [t('Angin rata-rata'), u.num(l.wind.avgMs, 1, 'm/s')],
        [t('Hembusan terkuat'), u.num(l.wind.gustMs, 1, 'm/s')],
        [t('Arah angin'), `${DIR[l.wind.dirLabel] || u.esc(l.wind.dirLabel || u.DASH)}${has(l.wind.dirDeg) ? ` <small>${u.num(l.wind.dirDeg)}°</small>` : ''}`],
        ...(has(l.air.tempC) || has(l.air.pressureHpa) || has(l.air.rhPct) ? [
          [t('Suhu'), u.num(l.air.tempC, 1, '°C')],
          [t('Kelembapan udara'), u.num(l.air.rhPct, 1, '%')],
          [t('Tekanan'), u.num(l.air.pressureHpa, 1, 'hPa')],
          [t('Tren tekanan 3 jam'), u.signed(l.air.pressureTrend3h, 1, 'hPa')]] : [])
      ])),
      has(l.lightning.strikes10m) ? card('zap', t('Petir'), t('Indeks cuaca ekstrem'), kv([
        [t('Sambaran 10 menit'), u.num(l.lightning.strikes10m)],
        [t('Sambaran 1 jam'), u.num(strikes1h)],
        [t('Jarak badai'), u.num(l.lightning.distanceKm, 0, 'km')],
        [t('Tren jarak'), trend]
      ])) : '',
      card('flame', t('Asap & api'), t('Indeks kebakaran hutan'), kv([
        ...(l.gas ? [[t('Gas MQ-2 (mentah)'), `${u.num(l.gas.raw)}${l.gas.status ? ` <small>${u.esc(t(l.gas.status))}</small>` : ''}`],
          [t('Rasio terhadap udara bersih'), l.smoke.mq2Rel != null ? u.num(l.smoke.mq2Rel, 2) + '×' : u.DASH]]
          : [[t('Kadar asap MQ-2 (relatif)'), u.num(l.smoke.mq2Rel, 1)]]),
        [t('Kebakaran terkonfirmasi'), yes(l.flame.detected)],
        [t('Api terdeteksi (menunggu konfirmasi 30 detik)'), l.flame.pending ? `<span class="badge lv-waspada">${t('Ya')}</span>` : t('Tidak')]
      ])),
      l.deviceStatus != null ? card('alert', t('Status alat'), t('Sensor tambahan di alat'), kv([
        [t('Getaran tanah'), yes(l.vibration)],
        [t('Halangan terdeteksi'), yes(l.obstacle)],
        [t('Tombol darurat'), l.emergency ? `<span class="badge lv-awas">${t('Ditekan')}</span>` : t('Tidak')]
      ])) : '',
      l.landslide ? card('gauge', t('Status longsor'), t('Dikirim alat'), kv([
        [t('Status'), l.landslide.level ? u.badge(l.landslide.level) : u.esc(l.landslide.status ? t(l.landslide.status) : u.DASH)],
        [t('Alasan'), u.esc(u.lsReasons(l) || u.DASH)],
        [t('Geser'), u.num(l.tilt.deltaDeg, 2, '°')],
        [t('Laju miring'), u.signed(l.tilt.rateDegH, 2, t('°/jam'))],
        ...(c && c.daysNoRain != null ? [[t('Hari tanpa hujan'), t('≥ {n} hari', { n: c.daysNoRain })]] : [])
      ])) : '',
      card('waves', t('Banjir & muka air'), t('Indeks banjir bandang'), l.flood || l.water ? kv([
        ...(l.flood ? [[t('Status banjir dari alat'), l.flood.level ? u.badge(l.flood.level) : u.esc(l.flood.status ? t(l.flood.status) : u.DASH)]] : []),
        [t('Tinggi air'), u.num(l.flood ? l.flood.waterCm : l.water.levelCm, 0, 'cm')],
        ...(l.water && has(l.water.rise10mCm) ? [[t('Laju kenaikan'), u.signed(l.water.rise10mCm, 0, t('cm/10 menit'))]] : []),
        ...(n.type === 'river_gauge' ? [[t('Titik nol sensor'), u.num(n.calibration && n.calibration.waterZeroCm, 0, 'cm')]] : [])
      ]) : `<div class="notice notice-muted">${u.icon('info')}<span>${t('Tidak dipasang di node ini. Indeks banjir dihitung dari curah hujan saja.')}</span></div>`),
      card('cpu', t('Perangkat'), t('Kesehatan node'), kv([
        [t('Baterai'), u.num(l.device.batteryV, 2, 'V')],
        [t('Pengisian surya'), l.device.solarCharging == null ? u.DASH : l.device.solarCharging ? t('Mengisi') : t('Tidak mengisi')],
        ['RSSI', u.num(l.device.rssiDbm, 0, 'dBm')],
        ...(has(l.device.snrDb) ? [['SNR', u.num(l.device.snrDb, 1, 'dB')]] : []),
        ...(has(l.device.uptimeS) ? [[t('Menyala sejak'), u.duration(l.device.uptimeS / 60)]] : []),
        [t('Paket diterima 24 jam'), `${got} / ${perDay}`],
        [t('Siklus kirim'), t('{n} menit', { n: n.sendIntervalMin || 10 })]
      ]))
    ].filter(Boolean).join('');
  }

  async function load() {
    const n = node();
    const end = n.lastSeenAt || Date.now();
    all72 = await S.getReadings(id, end - 72 * H - 600000, end + 600000);
  }

  renderHead();
  await load();
  renderCards();
  renderSensors();
  try { await C.load(); } catch (e) { chartOk = false; u.$$('.chart-box').forEach(b => C.failBox(b)); }
  drawCharts();

  S.subscribe(async reason => {
    renderHead();
    if (reason === 'clock' || !node()) return;
    if (reason === 'lang') { drawIdxSeg(); renderCards(); renderSensors(); drawCharts(); return; }
    await load();
    renderCards(); renderSensors(); drawCharts();
  });
})();
