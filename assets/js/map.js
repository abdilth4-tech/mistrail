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
    const map = L.map(el, { zoomControl: true, attributionControl: true, scrollWheelZoom: false, tap: true, ...opts });
    const c = kmToLatLng(2, 2);
    map.setView([c.lat, c.lng], 14);   // tampilan awal sebelum lapisan ditambahkan
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      // eslint-disable-next-line mistrail/no-untranslated -- atribusi lisensi OSM (nama merek)
      maxZoom: 18, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).addTo(map);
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
  function hazardMap(el, { onNodeClick }) {
    if (!hasLeaflet()) { fail(el); return { update() {} }; }
    const map = baseMap(el);
    riverLayer().addTo(map);
    let overlay = null, markers = L.layerGroup().addTo(map), fitted = false;

    function update(nodes, hazard) {
      const withData = nodes.filter(n => n.latest && n.location);
      const all = nodes.filter(n => n.location);
      if (overlay) { map.removeLayer(overlay); overlay = null; }
      markers.clearLayers();

      if (all.length) {
        const lats = all.map(n => n.location.lat), lngs = all.map(n => n.location.lng);
        const mLat = MARGIN_KM / 110.574, mLng = MARGIN_KM / (111.32 * Math.cos(lats[0] * Math.PI / 180));
        const b = { s: Math.min(...lats) - mLat, n: Math.max(...lats) + mLat, w: Math.min(...lngs) - mLng, e: Math.max(...lngs) + mLng };
        if (withData.length >= 3) {
          const pts = withData.map(n => ({ lat: n.location.lat, lng: n.location.lng, v: n.latest.indices[hazard] }));
          overlay = L.imageOverlay(idwCanvas(pts, b), [[b.s, b.w], [b.n, b.e]], { opacity: 0.62, interactive: false, className: 'idw-layer' }).addTo(map);
        }
        if (!fitted) { map.fitBounds([[b.s, b.w], [b.n, b.e]], { padding: [10, 10] }); fitted = true; }
      }

      const now = Date.now();
      for (const n of all) {
        const lv = n.latest ? n.latest.levels[hazard] : null;
        const v = n.latest ? n.latest.indices[hazard] : null;
        const st = u.nodeStatus(n, now);
        const color = lv ? u.LEVELS[lv].strong : '#94A3B8';
        const icon = L.divIcon({
          className: 'node-marker', iconSize: [30, 30], iconAnchor: [15, 15],
          html: `<div class="node-pin${n.isVirtual ? ' virtual' : ''}${st.key === 'late' ? ' late' : ''}" style="background:${color}">${u.esc(n.id)}</div>`
        });
        const m = L.marker([n.location.lat, n.location.lng], { icon, keyboard: true, title: `${n.id} ${n.name}`, alt: `${n.id} ${n.name}` });
        m.bindTooltip(`<b>${u.esc(n.id)} · ${u.esc(n.name)}</b>${n.isVirtual ? ' <span class="tag tag-virtual">virtual</span>' : ''}<br>${u.HAZARD[hazard].label}: ${u.badge(lv, v)}${st.key === 'late' ? `<br><span class="late">${st.label}</span>` : ''}`, { className: 'node-tip', direction: 'top', offset: [0, -14] });
        m.on('click', () => onNodeClick && onNodeClick(n.id));
        m.on('keypress', (e) => { if (e.originalEvent.key === 'Enter') onNodeClick && onNodeClick(n.id); });
        markers.addLayer(m);
      }
      return { interpolated: withData.length >= 3, count: withData.length };
    }
    return { map, update, invalidate: () => map.invalidateSize() };
  }

  /** Peta pemilih koordinat (form node). */
  function pickerMap(el, latlng, onPick) {
    if (!hasLeaflet()) { fail(el); return null; }
    const o = MT.config.origin;
    const map = baseMap(el);
    map.setView(latlng ? [latlng.lat, latlng.lng] : [o.lat - 0.018, o.lng + 0.018], 14);
    riverLayer().addTo(map);
    let mk = latlng ? L.marker([latlng.lat, latlng.lng]).addTo(map) : null;
    map.on('click', (e) => {
      if (mk) mk.setLatLng(e.latlng); else mk = L.marker(e.latlng).addTo(map);
      onPick({ lat: +e.latlng.lat.toFixed(6), lng: +e.latlng.lng.toFixed(6) });
    });
    return map;
  }

  /** Peta evakuasi (Panduan warga) — tanpa data teknis. */
  function evacuationMap(el, guide) {
    if (!hasLeaflet()) { fail(el); return null; }
    const map = baseMap(el);
    riverLayer().addTo(map);
    const all = [];
    for (const r of guide.routes || []) {
      const pts = r.points.map(([x, y]) => { const p = kmToLatLng(x, y); return [p.lat, p.lng]; });
      all.push(...pts);
      L.polyline(pts, { color: '#fff', weight: 8, opacity: .9 }).addTo(map);
      L.polyline(pts, { color: '#16A34A', weight: 4.5, dashArray: '10 8' }).addTo(map).bindTooltip(u.esc(MT.t(r.name)), { sticky: true });
    }
    for (const a of guide.assemblyPoints || []) {
      const p = kmToLatLng(a.xKm, a.yKm);
      all.push([p.lat, p.lng]);
      const icon = L.divIcon({ className: 'node-marker', iconSize: [34, 34], iconAnchor: [17, 17], html: `<div class="node-pin" style="background:#16A34A;width:34px;height:34px">${'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><path d="M4 22v-7"/></svg>'}</div>` });
      L.marker([p.lat, p.lng], { icon, title: MT.t(a.name) }).addTo(map).bindPopup(`<b>${u.esc(MT.t(a.name))}</b><br>${u.esc(MT.t(a.note || ''))}`);
    }
    // area rawan: lereng atas (indikatif)
    const zone = [[0.3, 0.3], [3.7, 0.3], [3.7, 2.1], [0.3, 2.1]].map(([x, y]) => { const p = kmToLatLng(x, y); return [p.lat, p.lng]; });
    L.polygon(zone, { color: '#DC2626', weight: 1.5, fillColor: '#DC2626', fillOpacity: .08, dashArray: '4 4', interactive: false }).addTo(map);
    if (all.length) map.fitBounds(L.latLngBounds(all.concat(zone)), { padding: [16, 16] });
    return map;
  }

  MT.map = { hazardMap, pickerMap, evacuationMap, hasLeaflet };
})(window.MT);
