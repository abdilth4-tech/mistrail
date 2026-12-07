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

  // ---------- Jalur evakuasi & titik kumpul ----------
  // Titik kumpul asli (assemblyPoints) diatur admin langsung di peta ini; sebelum ada, tampil contoh bawaan.
  let evMap = null, editing = false, draft = null, editId = null, apSig = '';
  const dirUrl = (a) => `https://www.google.com/maps/dir/?api=1&destination=${a.lat},${a.lng}&travelmode=walking`;
  function renderEvac() {
    const g = S.guide(), pts = S.assemblyPoints(), admin = MT.auth.isAdmin();
    if (!admin) editing = false;
    apSig = JSON.stringify(pts);
    // Tombol admin
    $('#apAdminBtn').innerHTML = admin
      ? `<button class="btn btn-sm${editing ? '' : ' btn-primary'}" type="button" id="apToggle">${u.icon(editing ? 'check' : 'pin')}<span>${editing ? t('Selesai') : t('Kelola titik kumpul')}</span></button>` : '';
    $('#apEdit').hidden = !editing;
    renderCoord();
    // Peta (pertahankan posisi tampilan saat mengedit)
    const view = editing && evMap ? { lat: evMap.getCenter().lat, lng: evMap.getCenter().lng, zoom: evMap.getZoom() } : null;
    if (evMap) evMap.remove();
    const devices = editing ? S.nodes().filter(n => n.location && n.location.lat != null).map(n => ({ id: n.id, lat: n.location.lat, lng: n.location.lng })) : [];
    evMap = MT.map.evacuationMap($('#evMap'), g, {
      points: pts, editable: editing, draft, devices, focus: editId, view,
      onPick: (ll) => { draft = ll; renderEvac(); },
      onMove: async (id, ll) => {
        try { await S.moveAssemblyPoint(id, ll); u.toast(t('Posisi titik kumpul diperbarui.')); }
        catch (e) { u.toast(e.message, 'error'); renderEvac(); }
      }
    });
    // Daftar
    $('#apList').innerHTML = pts.length
      ? pts.map(a => `<div class="call ap-item" style="cursor:default"><span class="ico-box" style="background:#DCFCE7;color:#166534">${u.icon('flag')}</span>
          <div><b>${u.esc(a.name)}</b><span>${u.esc(a.note || '')}</span>
            <span class="ap-acts"><a href="${dirUrl(a)}" target="_blank" rel="noopener">${u.icon('route')}${t('Petunjuk arah')}</a>
            ${editing ? `<button class="link-btn" type="button" data-edit="${u.esc(a.id)}">${t('Ubah')}</button><button class="link-btn danger" type="button" data-del="${u.esc(a.id)}">${t('Hapus')}</button>` : ''}</span></div></div>`).join('')
      : g.assemblyPoints.map(a => `<div class="call" style="cursor:default"><span class="ico-box" style="background:#DCFCE7;color:#166534">${u.icon('flag')}</span><div><b>${u.esc(t(a.name))}</b><span>${u.esc(t(a.note || ''))}</span></div></div>`).join('')
        + (admin ? `<p class="xs muted" style="grid-column:1/-1;margin:0">${t('Titik kumpul di atas masih contoh. Tekan "Kelola titik kumpul" untuk menambahkan lokasi asli.')}</p>` : '');
  }
  function renderCoord() {
    $('#apCoord').innerHTML = draft
      ? `${u.icon('pin')} ${u.num(draft.lat, 6)}, ${u.num(draft.lng, 6)}${draft.accuracy ? ' · ' + t('akurasi GPS ±{m} m', { m: Math.round(draft.accuracy) }) : ''}`
      : t('Belum ada lokasi — klik peta atau pakai GPS.');
    $('#apSave').textContent = '';
    $('#apSave').insertAdjacentHTML('beforeend', u.icon('check') + `<span>${editId ? t('Simpan perubahan') : t('Simpan titik kumpul')}</span>`);
  }
  function resetForm() { draft = null; editId = null; $('#apName').value = ''; $('#apNote').value = ''; $('#apErr').hidden = true; }
  $('#apAdminBtn').addEventListener('click', e => {
    if (!e.target.closest('#apToggle')) return;
    editing = !editing; resetForm(); renderEvac();
    if (editing) $('#apEdit').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });
  $('#apCancel').addEventListener('click', () => { resetForm(); renderEvac(); });
  $('#apGps').addEventListener('click', () => {
    const b = $('#apGps');
    if (!navigator.geolocation) { u.toast(t('GPS tidak tersedia di perangkat ini.'), 'error'); return; }
    b.disabled = true;
    navigator.geolocation.getCurrentPosition(p => {
      b.disabled = false;
      draft = { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy };
      renderEvac(); evMap && evMap.setView([draft.lat, draft.lng], 18);
    }, () => { b.disabled = false; u.toast(t('Lokasi tidak bisa diambil. Pastikan GPS/izin lokasi aktif.'), 'error'); }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
  });
  $('#apForm').addEventListener('submit', async e => {
    e.preventDefault();
    const box = $('#apErr'); box.hidden = true;
    try {
      if (!draft) throw new Error(t('Pilih lokasi titik kumpul di peta.'));
      await S.saveAssemblyPoint({ id: editId, name: $('#apName').value, note: $('#apNote').value, lat: draft.lat, lng: draft.lng });
      u.toast(editId ? t('Titik kumpul diperbarui.') : t('Titik kumpul ditambahkan.'));
      resetForm();
    } catch (ex) { box.textContent = ex.message; box.hidden = false; }
  });
  $('#apList').addEventListener('click', async e => {
    const ed = e.target.closest('[data-edit]'), del = e.target.closest('[data-del]');
    if (ed) {
      const a = S.assemblyPoints().find(x => x.id === ed.dataset.edit);
      if (!a) return;
      editId = a.id; draft = { lat: a.lat, lng: a.lng };
      $('#apName').value = a.name; $('#apNote').value = a.note || '';
      renderEvac(); $('#apEdit').scrollIntoView({ behavior: 'smooth', block: 'nearest' }); $('#apName').focus();
    } else if (del) {
      // Dua langkah: klik pertama meminta konfirmasi, klik kedua (dalam 4 detik) menghapus.
      if (!del.dataset.armed) {
        del.dataset.armed = '1'; del.textContent = t('Yakin hapus?');
        setTimeout(() => { if (del.isConnected) { delete del.dataset.armed; del.textContent = t('Hapus'); } }, 4000);
        return;
      }
      try { await S.deleteAssemblyPoint(del.dataset.del); u.toast(t('Titik kumpul dihapus.')); if (editId === del.dataset.del) resetForm(); }
      catch (ex) { u.toast(ex.message, 'error'); }
    }
  });

  function renderEmergency() {
    $('#emList').innerHTML = MT.config.emergency.map(e => {
      const dial = /^[\d+\s-]+$/.test(e.number);
      const inner = `<span class="ico-box">${u.icon('phone')}</span><div><b>${u.esc(t(e.label))}</b><span>${u.esc(e.number)}</span></div>`;
      return dial ? `<a class="call" href="tel:${e.number.replace(/\s/g, '')}">${inner}</a>` : `<div class="call">${inner}</div>`;
    }).join('');
  }

  // Rekomendasi tindakan untuk warga: kondisi terparah dari semua alat (dibaca tanpa login).
  function renderReco() {
    const R = MT.reco, docs = S.recommendations().filter(d => d && d.levels);
    if (!R || !docs.length) { $('#recoBox').innerHTML = ''; return; }
    const top = docs.slice().sort((a, b) => R.ORDER.indexOf(R.worst(b.levels)) - R.ORDER.indexOf(R.worst(a.levels)))[0];
    $('#recoBox').innerHTML = u.recoCard(u.recoView(null, top), 'warga');
  }

  // Notifikasi di HP (tanpa server): aktif selama halaman ini terbuka
  function renderPush() {
    const box = $('#pushBox');
    if (!MT.notify) { box.hidden = true; return; }
    box.innerHTML = MT.notify.toggleHtml() + `<a class="push-help" href="#notifikasi">${t('Cara mengaktifkan notifikasi')} ${u.icon('arrow-right')}</a>`;
    MT.notify.bind(box, renderPush);
  }

  renderPush(); renderReco(); renderStatus(); renderLevels(); renderSiren(); renderEvac(); renderEmergency();
  S.subscribe(r => {
    if (r === 'lang') { renderPush(); drawSeg(); renderLevels(); renderSiren(); renderEvac(); renderEmergency(); }
    if (r !== 'prefs') { renderStatus(); renderReco(); }
    // Peta digambar ulang hanya bila daftar titik kumpul berubah (bukan tiap data sensor masuk)
    if (r === 'data' && JSON.stringify(S.assemblyPoints()) !== apSig) renderEvac();
  });
})();
