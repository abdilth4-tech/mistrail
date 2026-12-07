/*
 * MISTRAIL — Peta bahaya: Leaflet + lapisan interpolasi IDW (p = 2) yang digambar di canvas.
 * Nilai di tiap sel: Σ(wᵢ·vᵢ)/Σ(wᵢ), wᵢ = 1/(dᵢ² + ε), d dalam km, ε = 0,0004 km².
 */
window.MT = window.MT || {};
(function (MT) {
  'use strict';
  const u = MT.u;
  const EPS = 0.0004;
  const GRID = 96;          // ≥ 24 × 24 sesuai spesifikasi
  const MARGIN_KM = 0.6;

  function kmToLatLng(x, y) { return MT.sim.kmToLatLng(MT.config.origin, x, y); }
  function hasLeaflet() { return typeof window.L !== 'undefined'; }
  function fail(el) {
    el.innerHTML = `<div class="empty">${u.icon('pin')}<b>${MT.t('Peta tidak dapat dimuat')}</b><span class="small">${MT.t('Periksa koneksi internet (Leaflet & ubin OpenStreetMap dimuat dari internet).')}</span></div>`;
  }

  function baseMap(el, opts = {}) {
    const { satellite, ...lopts } = opts;
    const map = L.map(el, { zoomControl: true, attributionControl: true, scrollWheelZoom: false, tap: true, ...lopts });
    const c = kmToLatLng(2, 2);
    map.setView([c.lat, c.lng], 14);   // tampilan awal sebelum lapisan ditambahkan
    const street = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      // eslint-disable-next-line mistrail/no-untranslated -- atribusi lisensi OSM (nama merek)
      maxZoom: 18, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    });
    if (satellite) {
      // Citra satelit nyata (Esri World Imagery) + label jalan/tempat di atasnya.
      const imagery = L.layerGroup([
        L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
          // eslint-disable-next-line mistrail/no-untranslated -- atribusi lisensi citra (nama merek)
          maxZoom: 18, attribution: 'Imagery &copy; Esri, Maxar, Earthstar Geographics'
        }),
        L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', { maxZoom: 18 })
      ]);
      let sat = u.ls.get('mt.mapSatellite', true);
      (sat ? imagery : street).addTo(map);
      const Toggle = L.Control.extend({
        options: { position: 'topleft' },
        onAdd() {
          const b = L.DomUtil.create('button', 'map-btn');
          b.type = 'button';
          const label = () => { b.innerHTML = u.icon('layers') + `<span>${sat ? MT.t('Peta') : MT.t('Satelit')}</span>`; b.setAttribute('aria-label', sat ? MT.t('Tampilkan peta jalan') : MT.t('Tampilkan citra satelit')); };
          label();
          L.DomEvent.disableClickPropagation(b);
          L.DomEvent.on(b, 'click', () => {
            map.removeLayer(sat ? imagery : street);
            sat = !sat; u.ls.set('mt.mapSatellite', sat);
            (sat ? imagery : street).addTo(map);
            label();
          });
          MT.i18n && MT.i18n.onChange(label);
          return b;
        }
      });
      new Toggle().addTo(map);
    } else street.addTo(map);
    L.control.scale({ metric: true, imperial: false, position: 'bottomright' }).addTo(map);
    const North = L.Control.extend({
      options: { position: 'topright' },
      onAdd() {
        const d = L.DomUtil.create('div', 'north');
        d.setAttribute('role', 'img'); d.setAttribute('aria-label', MT.t('Arah utara'));
        d.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 2 6 20l6-4 6 4z" fill="#0E1726"/><path d="M12 2v14l6 4z" fill="#94A3B8"/></svg>';
        return d;
      }
    });
    new North().addTo(map);
    // Gulir dengan roda hanya setelah peta diklik (menghindari "terjebak" saat menggulir halaman)
    map.on('click', () => map.scrollWheelZoom.enable());
    map.on('mouseout', () => map.scrollWheelZoom.disable());
    return map;
  }

  function riverLayer() {
    // Data asli (RTDB) tanpa isi panduan dari Firestore: jangan gambar sungai contoh yang bukan milik lokasi ini.
    if (!MT.store.realGeometry()) return L.layerGroup();
    const pts = (MT.store.guide().river || MT.guideDefault.river).map(([x, y]) => { const p = kmToLatLng(x, y); return [p.lat, p.lng]; });
    return L.layerGroup([
      L.polyline(pts, { color: '#FFFFFF', weight: 7, opacity: .8, interactive: false }),
      L.polyline(pts, { color: '#2563EB', weight: 3.5, opacity: .9, interactive: false })
    ]);
  }

  function idwCanvas(points, bounds) {
    const { s, n, w, e } = bounds;
    const lat0 = (s + n) / 2;
    const kmLat = 110.574, kmLng = 111.32 * Math.cos(lat0 * Math.PI / 180);
    const cv = document.createElement('canvas');
    cv.width = GRID; cv.height = GRID;
    const ctx = cv.getContext('2d');
    for (let j = 0; j < GRID; j++) {
      const lat = n - (j + 0.5) / GRID * (n - s);
      for (let i = 0; i < GRID; i++) {
        const lng = w + (i + 0.5) / GRID * (e - w);
        let sw = 0, swv = 0;
        for (const p of points) {
          const dx = (lng - p.lng) * kmLng, dy = (lat - p.lat) * kmLat;
          const wt = 1 / (dx * dx + dy * dy + EPS);
          sw += wt; swv += wt * p.v;
        }
        ctx.fillStyle = u.idwColor(swv / sw);
        ctx.fillRect(i, j, 1, 1);
      }
    }
    return cv.toDataURL();
  }

  /** Peta bahaya untuk Ringkasan. */
  function hazardMap(el, { onNodeClick, onMove }) {
    if (!hasLeaflet()) { fail(el); return { update() {}, setUser() {}, relocate() {}, invalidate() {}, setEditing() {}, pending: () => new Map(), clearPending() {} }; }
    const map = baseMap(el, { satellite: true });
    let river = riverLayer().addTo(map);
    let overlay = null, markers = L.layerGroup().addTo(map), fitted = false;
    let me = null, meRing = null, meLatLng = null, meAcc = 0;
    // Mode atur posisi: titik alat bisa diseret; posisi baru ditampung di `moved` sampai disimpan.
    let editing = false, last = null;
    const moved = new Map();   // id → {lat, lng}

    // Tombol "Lokasi saya": pusatkan peta ke posisi pengguna.
    const Locate = L.Control.extend({
      options: { position: 'topleft' },
      onAdd() {
        const b = L.DomUtil.create('button', 'map-btn map-btn-ico');
        b.type = 'button';
        b.innerHTML = u.icon('target');
        const label = () => { b.title = MT.t('Lokasi saya'); b.setAttribute('aria-label', MT.t('Lokasi saya')); };
        label();
        MT.i18n && MT.i18n.onChange(label);
        L.DomEvent.disableClickPropagation(b);
        L.DomEvent.on(b, 'click', () => { if (meLatLng) map.setView(meLatLng, Math.max(map.getZoom(), 15)); });
        return b;
      }
    });
    new Locate().addTo(map);

    /** Tampilkan/perbarui titik biru lokasi pengguna beserta lingkar akurasinya. */
    function setUser(p) {
      meLatLng = [p.lat, p.lng]; meAcc = Math.round(p.accuracy || 0);
      if (!me && !fitted) map.setView(meLatLng, 16);   // belum ada alat berkoordinat → pusatkan ke pengguna
      if (!me) {
        meRing = L.circle(meLatLng, { radius: p.accuracy || 0, color: '#2563EB', weight: 1, fillColor: '#3B82F6', fillOpacity: .12, interactive: false }).addTo(map);
        me = L.marker(meLatLng, {
          icon: L.divIcon({ className: 'me-marker', iconSize: [20, 20], iconAnchor: [10, 10], html: '<span class="me-dot"></span>' }),
          zIndexOffset: 1000, keyboard: false
        }).addTo(map).bindTooltip(() => MT.t('Lokasi Anda · akurasi ±{m} m', { m: meAcc }), { direction: 'top', offset: [0, -10] });
      } else {
        me.setLatLng(meLatLng);
        meRing.setLatLng(meLatLng).setRadius(p.accuracy || 0);
      }
    }
    /** Area node berpindah (mode demo): gambar ulang sungai & sesuaikan tampilan pada update berikutnya. */
    function relocate() {
      map.removeLayer(river);
      river = riverLayer().addTo(map);
      fitted = false;
    }

    function update(nodes, hazard) {
      last = { nodes, hazard };
      // Posisi yang sedang diubah (belum disimpan) dipakai untuk tampilan.
      nodes = nodes.map(n => moved.has(n.id) ? Object.assign({}, n, { location: Object.assign({}, n.location, moved.get(n.id)) }) : n);
      const withData = nodes.filter(n => n.latest && n.location && n.latest.indices[hazard] != null);   // longsor 1 sensor: tanpa IDW
      const all = nodes.filter(n => n.location);
      if (overlay) { map.removeLayer(overlay); overlay = null; }
      markers.clearLayers();

      if (all.length) {
        const lats = all.map(n => n.location.lat), lngs = all.map(n => n.location.lng);
        const mLat = MARGIN_KM / 110.574, mLng = MARGIN_KM / (111.32 * Math.cos(lats[0] * Math.PI / 180));
        const b = { s: Math.min(...lats) - mLat, n: Math.max(...lats) + mLat, w: Math.min(...lngs) - mLng, e: Math.max(...lngs) + mLng };
        if (withData.length >= 3 && !editing) {
          const pts = withData.map(n => ({ lat: n.location.lat, lng: n.location.lng, v: n.latest.indices[hazard] }));
          overlay = L.imageOverlay(idwCanvas(pts, b), [[b.s, b.w], [b.n, b.e]], { opacity: 0.62, interactive: false, className: 'idw-layer' }).addTo(map);
        }
        if (!fitted) {
          if (all.length === 1) map.setView([all[0].location.lat, all[0].location.lng], 16);
          else map.fitBounds([[b.s, b.w], [b.n, b.e]], { padding: [10, 10] });
          fitted = true;
        }
      }

      const now = Date.now();
      for (const n of all) {
        const lv = n.latest ? n.latest.levels[hazard] : null;
        const v = n.latest ? n.latest.indices[hazard] : null;
        const st = u.nodeStatus(n, now);
        const pc = u.placementCheck(n);
        const color = lv ? u.LEVELS[lv].strong : '#94A3B8';
        const icon = L.divIcon({
          className: 'node-marker', iconSize: [30, 30], iconAnchor: [15, 15],
          html: `<div class="node-pin${n.isVirtual ? ' virtual' : ''}${st.key === 'late' ? ' late' : ''}${pc.moved ? ' check' : ''}" style="background:${color}">${u.esc(n.id)}</div>`
        });
        if (editing) icon.options.html = icon.options.html.replace('class="node-pin', `class="node-pin draggable${moved.has(n.id) ? ' moved' : ''}`);
        const m = L.marker([n.location.lat, n.location.lng], { icon, keyboard: true, draggable: editing, autoPan: true, title: `${n.id} ${n.name}`, alt: `${n.id} ${n.name}` });
        if (editing) {
          m.on('dragend', () => {
            const p = m.getLatLng();
            moved.set(n.id, { lat: +p.lat.toFixed(6), lng: +p.lng.toFixed(6) });
            m.getElement() && m.getElement().querySelector('.node-pin').classList.add('moved');
            onMove && onMove(moved.size);
          });
          markers.addLayer(m);
          continue;
        }
        m.bindTooltip(`<b>${u.esc(n.id)} · ${u.esc(n.name)}</b>${n.isVirtual ? ' <span class="tag tag-virtual">virtual</span>' : ''}<br>${u.HAZARD[hazard].label}: ${u.badge(lv, v)}${st.key === 'late' ? `<br><span class="late">${st.label}</span>` : ''}${pc.moved ? `<br><span class="late">⚠ ${MT.t('Posisi alat mungkin berubah — perlu dicek')}</span>` : ''}`, { className: 'node-tip', direction: 'top', offset: [0, -14] });
        m.on('click', () => onNodeClick && onNodeClick(n.id));
        m.on('keypress', (e) => { if (e.originalEvent.key === 'Enter') onNodeClick && onNodeClick(n.id); });
        markers.addLayer(m);
      }
      return { interpolated: withData.length >= 3, count: withData.length };
    }
    /** Masuk/keluar mode atur posisi. Keluar tanpa menyimpan membuang perubahan. */
    function setEditing(on) {
      editing = !!on;
      if (!editing) moved.clear();
      el.closest('.map-wrap') && el.closest('.map-wrap').classList.toggle('editing', editing);
      if (last) update(last.nodes, last.hazard);
    }
    return {
      map, update, setUser, relocate, setEditing,
      pending: () => moved, clearPending() { moved.clear(); },
      invalidate: () => map.invalidateSize()
    };
  }

  /** Peta pemilih koordinat (form node). */
  function pickerMap(el, latlng, onPick) {
    if (!hasLeaflet()) { fail(el); return null; }
    const o = MT.config.origin;
    const map = baseMap(el, { satellite: true });
    map.setView(latlng ? [latlng.lat, latlng.lng] : [o.lat - 0.018, o.lng + 0.018], latlng ? 16 : 14);
    riverLayer().addTo(map);
    const pick = (ll) => onPick({ lat: +ll.lat.toFixed(6), lng: +ll.lng.toFixed(6) });
    const place = (ll) => {
      if (mk) mk.setLatLng(ll);
      else { mk = L.marker(ll, { draggable: true, autoPan: true }).addTo(map); mk.on('dragend', () => pick(mk.getLatLng())); }
    };
    let mk = null;
    if (latlng) place([latlng.lat, latlng.lng]);
    map.on('click', (e) => { place(e.latlng); pick(e.latlng); });
    return map;
  }

  /**
   * Pratinjau pemasangan alat: citra satelit, posisi tersimpan (abu-abu) dan posisi GPS baru + lingkar akurasi.
   * @returns {{ set(p:{lat,lng,accuracy}), destroy() } | null}
   */
  function placementMap(el, current) {
    if (!hasLeaflet()) { fail(el); return null; }
    const map = baseMap(el, { satellite: true });
    if (current) {
      map.setView([current.lat, current.lng], 17);
      L.circleMarker([current.lat, current.lng], { radius: 7, color: '#fff', weight: 2, fillColor: '#64748B', fillOpacity: 1 })
        .addTo(map).bindTooltip(() => MT.t('Posisi tersimpan'), { direction: 'top' });
    }
    let mk = null, ring = null, first = true;
    return {
      set(p) {
        const ll = [p.lat, p.lng];
        if (!mk) {
          ring = L.circle(ll, { radius: p.accuracy || 0, color: '#2563EB', weight: 1, fillColor: '#3B82F6', fillOpacity: .15, interactive: false }).addTo(map);
          mk = L.marker(ll, { icon: L.divIcon({ className: 'me-marker', iconSize: [20, 20], iconAnchor: [10, 10], html: '<span class="me-dot"></span>' }), keyboard: false }).addTo(map);
        } else { mk.setLatLng(ll); ring.setLatLng(ll).setRadius(p.accuracy || 0); }
        if (first) { map.setView(ll, 18); first = false; }
      },
      destroy() { map.remove(); }
    };
  }

  /**
   * Peta evakuasi (Panduan warga) — tanpa data teknis.
   * @param {object} guide  isi panduan (contoh jalur/titik kumpul bawaan)
   * @param {object} [opt]
   *   points   titik kumpul asli [{id,name,note,lat,lng}] — bila ada, contoh bawaan (jalur, titik, zona) disembunyikan
   *   editable admin: klik peta → onPick(latlng); seret titik → onMove(id, latlng)
   *   draft    {lat,lng} titik baru yang sedang diisi (penanda sementara)
   *   focus    id titik yang disorot
   */
  function evacuationMap(el, guide, opt = {}) {
    if (!hasLeaflet()) { fail(el); return null; }
    const map = baseMap(el, { satellite: !!opt.editable });
    const real = (opt.points || []).length > 0;
    const all = [];
    const flag = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><path d="M4 22v-7"/></svg>';
    const pin = (color, extra = '') => L.divIcon({ className: 'node-marker', iconSize: [34, 34], iconAnchor: [17, 17], html: `<div class="node-pin${extra}" style="background:${color};width:34px;height:34px">${flag}</div>` });
    if (!real) {
      // Contoh bawaan (koordinat area contoh) — tampil sampai admin menambahkan titik kumpul asli
      riverLayer().addTo(map);
      for (const r of guide.routes || []) {
        const pts = r.points.map(([x, y]) => { const p = kmToLatLng(x, y); return [p.lat, p.lng]; });
        all.push(...pts);
        L.polyline(pts, { color: '#fff', weight: 8, opacity: .9 }).addTo(map);
        L.polyline(pts, { color: '#16A34A', weight: 4.5, dashArray: '10 8' }).addTo(map).bindTooltip(u.esc(MT.t(r.name)), { sticky: true });
      }
      for (const a of guide.assemblyPoints || []) {
        const p = kmToLatLng(a.xKm, a.yKm);
        all.push([p.lat, p.lng]);
        L.marker([p.lat, p.lng], { icon: pin('#16A34A'), title: MT.t(a.name) }).addTo(map).bindPopup(`<b>${u.esc(MT.t(a.name))}</b><br>${u.esc(MT.t(a.note || ''))}`);
      }
      const zone = [[0.3, 0.3], [3.7, 0.3], [3.7, 2.1], [0.3, 2.1]].map(([x, y]) => { const p = kmToLatLng(x, y); return [p.lat, p.lng]; });
      L.polygon(zone, { color: '#DC2626', weight: 1.5, fillColor: '#DC2626', fillOpacity: .08, dashArray: '4 4', interactive: false }).addTo(map);
      all.push(...zone);
    } else {
      for (const a of opt.points) {
        all.push([a.lat, a.lng]);
        const m = L.marker([a.lat, a.lng], { icon: pin('#16A34A', a.id === opt.focus ? ' moved' : ''), title: a.name, draggable: !!opt.editable, autoPan: true }).addTo(map);
        const dir = `https://www.google.com/maps/dir/?api=1&destination=${a.lat},${a.lng}&travelmode=walking`;
        m.bindPopup(`<b>${u.esc(a.name)}</b>${a.note ? '<br>' + u.esc(a.note) : ''}<br><a href="${dir}" target="_blank" rel="noopener">${u.esc(MT.t('Petunjuk arah'))}</a>`);
        if (opt.editable && opt.onMove) m.on('dragend', () => { const ll = m.getLatLng(); opt.onMove(a.id, { lat: ll.lat, lng: ll.lng }); });
      }
    }
    // Posisi alat (admin, mode atur titik kumpul) sebagai patokan
    const devs = opt.devices || [];
    if (devs.length && !real) all.length = 0;   // contoh bawaan jauh dari lokasi asli → jangan ikut dibingkai
    for (const d of devs) {
      all.push([d.lat, d.lng]);
      L.circleMarker([d.lat, d.lng], { radius: 7, color: '#fff', weight: 2, fillColor: '#0E1726', fillOpacity: 1 }).addTo(map).bindTooltip(u.esc(d.id), { direction: 'top' });
    }
    if (opt.draft) {
      all.push([opt.draft.lat, opt.draft.lng]);
      const d = L.marker([opt.draft.lat, opt.draft.lng], { icon: pin('#2563EB'), draggable: true, autoPan: true }).addTo(map);
      if (opt.onPick) d.on('dragend', () => { const ll = d.getLatLng(); opt.onPick({ lat: ll.lat, lng: ll.lng }, true); });
    }
    if (opt.editable && opt.onPick) map.on('click', (e) => opt.onPick({ lat: e.latlng.lat, lng: e.latlng.lng }));
    if (opt.view) map.setView([opt.view.lat, opt.view.lng], opt.view.zoom);
    else if (all.length === 1) map.setView(all[0], 17);
    else if (all.length) map.fitBounds(L.latLngBounds(all), { padding: [24, 24], maxZoom: 17 });
    return map;
  }

  MT.map = { hazardMap, pickerMap, placementMap, evacuationMap, hasLeaflet };
})(window.MT);
