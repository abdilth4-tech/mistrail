/*
 * MISTRAIL — Kerangka halaman: sidebar (desktop), rail ikon (tablet), app bar + tab bar bawah (HP),
 * indikator status global (diperbarui, gateway, sirene), dan menu pengguna.
 */
window.MT = window.MT || {};
(function (MT) {
  'use strict';
  const u = MT.u, cfg = MT.config;
  const t = (s, v) => (MT.t ? MT.t(s, v) : s);

  const ICONS = {
    dashboard: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
    bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
    table: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 9v12"/>',
    radio: '<circle cx="12" cy="12" r="2"/><path d="M16.24 7.76a6 6 0 0 1 0 8.49M7.76 16.24a6 6 0 0 1 0-8.49M19.07 4.93a10 10 0 0 1 0 14.14M4.93 19.07a10 10 0 0 1 0-14.14"/>',
    book: '<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/><path d="M9 7h7M9 11h5"/>',
    sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
    sparkle: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    more: '<circle cx="5" cy="12" r="1.6" fill="currentColor"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><circle cx="19" cy="12" r="1.6" fill="currentColor"/>',
    'arrow-left': '<path d="M19 12H5M12 19l-7-7 7-7"/>',
    'arrow-right': '<path d="M5 12h14M12 5l7 7-7 7"/>',
    'chevron-down': '<path d="m6 9 6 6 6-6"/>',
    'chevron-right': '<path d="m9 18 6-6-6-6"/>',
    'chevron-left': '<path d="m15 18-6-6 6-6"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
    filter: '<path d="M22 3H2l8 9.46V19l4 2v-8.54z"/>',
    siren: '<path d="M7 18v-6a5 5 0 0 1 10 0v6"/><path d="M5 21a1 1 0 0 1-1-1v-1a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v1a1 1 0 0 1-1 1z"/><path d="M21 12h1M18.5 4.5 18 5M2 12h1M12 2v1M4.93 4.93l.71.71"/>',
    wifi: '<path d="M5 12.55a11 11 0 0 1 14.08 0M1.42 9a16 16 0 0 1 21.16 0M8.53 16.11a6 6 0 0 1 6.95 0M12 20h.01"/>',
    clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    pin: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/>',
    mountain: '<path d="m8 3 4 8 5-5 5 15H2L8 3z"/>',
    waves: '<path d="M2 6c.6.5 1.2 1 2.5 1C7 7 7 5 9.5 5c2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1M2 12c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1M2 18c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/>',
    storm: '<path d="M6 16.33A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 .5 8.97"/><path d="m13 12-3 5h4l-3 5"/>',
    flame: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
    alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4M12 17h.01"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
    user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    battery: '<rect x="2" y="7" width="16" height="10" rx="2"/><path d="M22 11v2M6 11v2"/>',
    signal: '<path d="M2 20h.01M7 20v-4M12 20v-8M17 20V8M22 4v16"/>',
    phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/>',
    droplet: '<path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z"/>',
    wind: '<path d="M17.7 7.7a2.5 2.5 0 1 1 1.8 4.3H2M9.6 4.6A2 2 0 1 1 11 8H2M12.6 19.4A2 2 0 1 0 14 16H2"/>',
    zap: '<path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/>',
    thermo: '<path d="M14 4v10.54a4 4 0 1 1-4 0V4a2 2 0 0 1 4 0Z"/>',
    cpu: '<rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M9 1v3M15 1v3M9 20v3M15 20v3M20 9h3M20 14h3M1 9h3M1 14h3"/>',
    sort: '<path d="m7 15 5 5 5-5M7 9l5-5 5 5"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
    lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    edit: '<path d="M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3"/><path d="M22 12h-4M6 12H2M12 6V2M12 22v-4"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    router: '<rect x="2" y="14" width="20" height="8" rx="2"/><path d="M6 18h.01M10 18h.01M15 10v4M17.84 7.17a4 4 0 0 0-5.66 0M20.66 4.34a8 8 0 0 0-11.31 0"/>',
    layers: '<path d="m12 2 10 5-10 5L2 7l10-5z"/><path d="m2 17 10 5 10-5M2 12l10 5 10-5"/>',
    activity: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
    gauge: '<path d="m12 14 4-4"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/>',
    route: '<circle cx="6" cy="19" r="3"/><path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15"/><circle cx="18" cy="5" r="3"/>',
    flag: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><path d="M4 22v-7"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>',
    eye: '<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
    file: '<path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><path d="M14 2v6h6"/>'
  };

  const LOGO = '<svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="9" fill="url(#mt-logo-grad)"/><path d="M6 22.5 12.5 11l4 6.5 3-4.5L26 22.5" fill="none" stroke="#fff" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/><path d="M7 26c2-1.2 3.6-1.2 5.5 0s3.6 1.2 5.5 0 3.6-1.2 5.5 0" fill="none" stroke="#99F6E4" stroke-width="1.8" stroke-linecap="round"/></svg>';

  const NAV = [
    { get group() { return t('Pemantauan'); } },
    { key: 'ringkasan', href: 'dashboard.html', get label() { return t('Ringkasan'); }, icon: 'dashboard', tab: true },
    { key: 'peringatan', href: 'peringatan.html', get label() { return t('Peringatan'); }, icon: 'bell', tab: true, count: true },
    { key: 'riwayat', href: 'riwayat.html', get label() { return t('Riwayat data'); }, get short() { return t('Riwayat'); }, icon: 'table', tab: true },
    { key: 'perangkat', href: 'perangkat.html', get label() { return t('Perangkat'); }, icon: 'radio', tab: true },
    { get group() { return t('Informasi'); } },
    { key: 'panduan', href: 'panduan.html', get label() { return t('Panduan warga'); }, icon: 'book' },
    { key: 'ai', href: 'ai.html', get label() { return t('AI Rekomendasi'); }, icon: 'sparkle' },
    { key: 'simulasi', href: 'simulasi.html', get label() { return t('Simulasi peringatan'); }, icon: 'siren', admin: true },
    { key: 'panduan-admin', href: 'panduan-admin.html', get label() { return t('Panduan admin'); }, icon: 'shield', admin: true },
    { key: 'pengaturan', href: 'pengaturan.html', get label() { return t('Pengaturan ambang'); }, icon: 'sliders' },
    { key: 'tentang', href: 'tentang.html', get label() { return t('Tentang sistem'); }, icon: 'info' }
  ];

  function sprite() {
    const s = Object.entries(ICONS).map(([k, v]) => `<symbol id="i-${k}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${v}</symbol>`).join('');
    const el = document.createElement('div');
    el.innerHTML = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><linearGradient id="mt-logo-grad" x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse"><stop stop-color="#14B8A6"/><stop offset="1" stop-color="#0F766E"/></linearGradient></defs>${s}</svg>`;
    document.body.prepend(el.firstChild);
  }

  Object.assign(ICONS, {
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    'panel-left': '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M9 3v18"/>',
    'chevrons-ud': '<path d="m7 15 5 5 5-5M7 9l5-5 5 5"/>',
    'corner': '<path d="M9 10 4 15l5 5"/><path d="M20 4v7a4 4 0 0 1-4 4H4"/>',
    'bell-dot': '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>'
  });

  const ROLE = { get admin() { return t('Admin'); }, get operator() { return t('Operator'); }, get viewer() { return t('Pemantau'); } };
  const isMac = /Mac|iPhone|iPad/.test(navigator.platform || '');
  function initials(name) { return (name || '?').split(/[\s._@-]+/).filter(Boolean).slice(0, 2).map(s => s[0].toUpperCase()).join(''); }

  /** Menu yang boleh dilihat pengguna saat ini (item `admin: true` hanya untuk admin). */
  function navItems() { const admin = MT.auth.isAdmin(); return NAV.filter(n => !n.admin || admin); }
  function navLinks(page, cls) {
    return navItems().map(n => n.group
      ? `<div class="nav-group">${n.group}</div>`
      : `<a class="${cls}${n.key === page ? ' active' : ''}" href="${n.href}" data-tip="${n.label}"${n.key === page ? ' aria-current="page"' : ''}>
           <span class="ni-ico">${u.icon(n.icon)}</span><span class="label">${n.label}</span>${n.count ? '<span class="nav-count" data-alert-count hidden></span>' : ''}
         </a>`).join('');
  }

  // =====================================================================
  // Popover (notifikasi & menu profil) — satu elemen, diposisikan ke pemicunya
  // =====================================================================
  let pop = null, popTrigger = null;
  function closePop() {
    if (!pop) return;
    pop.remove(); pop = null;
    if (popTrigger) { popTrigger.setAttribute('aria-expanded', 'false'); popTrigger.focus({ preventScroll: true }); }
    popTrigger = null;
  }
  function openPop(trigger, kind) {
    if (pop && popTrigger === trigger) { closePop(); return; }
    closePop();
    popTrigger = trigger;
    pop = document.createElement('div');
    pop.className = 'pop pop-' + kind;
    pop.setAttribute('role', kind === 'user' ? 'menu' : 'dialog');
    pop.setAttribute('aria-label', kind === 'user' ? t('Menu akun') : t('Notifikasi peringatan'));
    pop.innerHTML = kind === 'user' ? userPanel() : notifPanel();
    document.body.appendChild(pop);
    trigger.setAttribute('aria-expanded', 'true');
    const r = trigger.getBoundingClientRect();
    const w = pop.offsetWidth;
    if (innerWidth < 768) { pop.style.left = '12px'; pop.style.right = '12px'; pop.style.top = (r.bottom + 10) + 'px'; }
    else {
      const below = r.bottom + 10;
      if (r.left < 200) { pop.style.left = Math.max(12, r.left) + 'px'; pop.style.bottom = (innerHeight - r.top + 10) + 'px'; }   // dari sidebar: buka ke atas
      else { pop.style.left = Math.min(innerWidth - w - 12, r.right - w) + 'px'; pop.style.top = below + 'px'; }
    }
    requestAnimationFrame(() => pop && pop.classList.add('in'));
    if (kind === 'notif') {
      u.ls.set('mt.notifSeen', Date.now());
      if (MT.notify) MT.notify.bind(pop, () => { const tr = popTrigger; closePop(); openPop(tr, 'notif'); });
    }
    u.$$('[data-logout]', pop).forEach(b => b.addEventListener('click', () => MT.auth.logout()));
    const first = pop.querySelector('a, button'); if (first) first.focus({ preventScroll: true });
    renderStatus();
  }
  document.addEventListener('click', e => {
    if (!pop) return;
    if (pop.contains(e.target) || (popTrigger && popTrigger.contains(e.target))) return;
    closePop();
  });
  addEventListener('resize', closePop);

  function risingAlerts() { return MT.store.alerts().filter(a => u.levelRank(a.toLevel) > u.levelRank(a.fromLevel)); }
  function notifPanel() {
    const list = risingAlerts().slice(0, 6);
    const seen = u.ls.get('mt.notifSeen', 0);
    return `<div class="pop-head"><b>${t('Notifikasi')}</b><span class="pop-sub">${list.length ? t('Kenaikan level terbaru') : t('Belum ada peringatan')}</span></div>
      ${MT.notify ? MT.notify.toggleHtml() : ''}
      <div class="pop-list">${list.map(a => {
        const h = u.HAZARD[a.hazard], n = MT.store.node(a.nodeId);
        return `<a class="nf-item${a.ts > seen ? ' unread' : ''}" href="node.html?id=${encodeURIComponent(a.nodeId)}">
          <span class="nf-ico lv-${a.toLevel}">${u.icon(h.icon)}</span>
          <span class="nf-body"><b>${h.label} · ${u.esc(a.nodeId)}</b><span>${u.LEVELS[a.fromLevel].label} → ${u.LEVELS[a.toLevel].label}${n ? ' · ' + u.esc(n.name) : ''}</span><small>${u.ago(a.ts)} · ${u.time(a.ts)} WIB</small></span>
          ${u.badge(a.toLevel, a.value)}
        </a>`;
      }).join('') || `<div class="empty" style="padding:28px 16px">${u.icon('bell')}<span class="small">${t('Semua kondisi tenang.')}</span></div>`}</div>
      <a class="pop-foot" href="peringatan.html">${t('Lihat semua peringatan')} ${u.icon('arrow-right')}</a>`;
  }
  function userPanel() {
    const user = MT.auth.user() || {};
    return `<div class="pu-head"><span class="avatar avatar-lg">${initials(user.name)}</span>
        <div><b>${u.esc(t(user.name || MT.tm('Tamu')))}</b><span>${u.esc(user.email || '')}</span><em class="role-badge">${ROLE[user.role] || user.role || ''}</em></div></div>
      ${MT.store.mode === 'demo' ? `<div class="pop-note"><span class="dot dot-amber"></span>${t('Menampilkan data dummy — alat belum terpasang')}</div>` : ''}
      <div class="pop-menu">
        <a role="menuitem" href="panduan.html">${u.icon('book')}${t('Panduan warga')}</a>
        <a role="menuitem" href="pengaturan.html">${u.icon('sliders')}${t('Pengaturan ambang')}</a>
        <a role="menuitem" href="tentang.html">${u.icon('info')}${t('Tentang sistem')}</a>
        <a role="menuitem" href="index.html">${u.icon('mountain')}${t('Beranda MISTRAIL')}</a>
      </div>
      <button class="pop-logout" role="menuitem" type="button" data-logout>${u.icon('logout')}${t('Keluar')}</button>`;
  }

  // =====================================================================
  // Command palette (Ctrl/⌘ + K)
  // =====================================================================
  let pal = null;
  function paletteItems() {
    const items = navItems().filter(n => !n.group).map(n => ({ type: t('Halaman'), icon: n.icon, label: n.label, href: n.href }));
    for (const n of MT.store.nodes()) items.push({ type: t('Node'), icon: n.type === 'river_gauge' ? 'waves' : 'mountain', label: `${n.id} · ${n.name}`, sub: u.NODE_TYPE[n.type], href: 'node.html?id=' + encodeURIComponent(n.id) });
    items.push({ type: t('Aksi'), icon: 'download', label: t('Unduh data riwayat (CSV/Excel)'), href: 'riwayat.html' });
    items.push({ type: t('Aksi'), icon: 'cpu', label: t('Kelola perangkat & kalibrasi'), href: 'perangkat.html' });
    items.push({ type: t('Aksi'), icon: 'logout', label: t('Keluar'), action: () => MT.auth.logout() });
    return items;
  }
  function openPalette() {
    closePop();
    if (pal) return;
    pal = document.createElement('div');
    pal.className = 'palette';
    pal.innerHTML = `<div class="pal-backdrop" data-pal-close></div>
      <div class="pal-box" role="dialog" aria-modal="true" aria-label="${t('Pencarian cepat')}">
        <div class="pal-input">${u.icon('search')}<input type="text" placeholder="${t('Cari halaman, node, atau aksi…')}" aria-label="${t('Kata kunci')}" autocomplete="off" spellcheck="false" role="combobox" aria-expanded="true" aria-controls="palList"><kbd>Esc</kbd></div>
        <div class="pal-list" id="palList" role="listbox"></div>
        <div class="pal-foot"><span><kbd>↑</kbd><kbd>↓</kbd> ${t('pilih')}</span><span><kbd>Enter</kbd> ${t('buka')}</span><span><kbd>Esc</kbd> ${t('tutup')}</span></div>
      </div>`;
    document.body.appendChild(pal);
    document.body.classList.add('no-scroll');
    const input = u.$('input', pal), list = u.$('.pal-list', pal);
    const all = paletteItems();
    let shown = [], idx = 0;
    const draw = () => {
      const q = input.value.trim().toLowerCase();
      shown = all.filter(i => !q || (i.label + ' ' + (i.sub || '') + ' ' + i.type).toLowerCase().includes(q)).slice(0, 40);
      idx = Math.min(idx, Math.max(0, shown.length - 1));
      let lastType = null;
      list.innerHTML = shown.map((it, i) => {
        const head = it.type !== lastType ? `<div class="pal-group">${it.type}</div>` : '';
        lastType = it.type;
        return `${head}<div class="pal-item${i === idx ? ' on' : ''}" role="option" id="pal-${i}" aria-selected="${i === idx}" data-i="${i}">
          <span class="pal-ico">${u.icon(it.icon)}</span><span class="pal-label">${u.esc(it.label)}${it.sub ? `<small>${u.esc(it.sub)}</small>` : ''}</span>${i === idx ? `<span class="pal-enter">${u.icon('corner')}</span>` : ''}</div>`;
      }).join('') || `<div class="empty" style="padding:32px">${u.icon('search')}<span class="small">${u.esc(t('Tidak ada hasil untuk “{q}”.', { q: input.value }))}</span></div>`;
      input.setAttribute('aria-activedescendant', shown.length ? 'pal-' + idx : '');
      const on = u.$('.pal-item.on', list); if (on) on.scrollIntoView({ block: 'nearest' });
    };
    const go = (it) => { if (!it) return; closePalette(); if (it.action) it.action(); else location.href = it.href; };
    input.addEventListener('input', () => { idx = 0; draw(); });
    input.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown') { e.preventDefault(); idx = (idx + 1) % Math.max(1, shown.length); draw(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); idx = (idx - 1 + shown.length) % Math.max(1, shown.length); draw(); }
      else if (e.key === 'Enter') { e.preventDefault(); go(shown[idx]); }
    });
    list.addEventListener('mousemove', e => { const el = e.target.closest('.pal-item'); if (el && +el.dataset.i !== idx) { idx = +el.dataset.i; draw(); } });
    list.addEventListener('click', e => { const el = e.target.closest('.pal-item'); if (el) go(shown[+el.dataset.i]); });
    u.$('[data-pal-close]', pal).addEventListener('click', closePalette);
    draw();
    requestAnimationFrame(() => { pal.classList.add('in'); input.focus(); });
  }
  function closePalette() {
    if (!pal) return;
    pal.remove(); pal = null; document.body.classList.remove('no-scroll');
  }
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && u.$('#shell')) { e.preventDefault(); pal ? closePalette() : openPalette(); }
    else if (e.key === 'Escape') { if (pal) closePalette(); else closePop(); }
  });

  // =====================================================================
  // Kerangka aplikasi
  // =====================================================================
  function renderApp(page) {
    // Bisa dipanggil ulang (ganti bahasa): buang kerangka lama dulu
    u.$$('.sidebar, .topbar, .mbar, .tabbar, #moreSheet').forEach(el => el.remove());
    const shell = u.$('#shell');
    const content = u.$('.content', shell);
    const user = MT.auth.user();
    let group = '', cur = null;
    for (const n of NAV) { if (n.group) group = n.group; else if (n.key === page) { cur = n; break; } }
    if (u.ls.get('mt.sbCollapsed', false)) document.body.classList.add('sb-collapsed');
    const kbd = isMac ? '⌘K' : 'Ctrl K';

    // ---- Sidebar (desktop) / rail (tablet)
    const aside = document.createElement('aside');
    aside.className = 'sidebar';
    aside.innerHTML = `
      <div class="sb-head">
        <a class="brand" href="dashboard.html" aria-label="${t('MISTRAIL — Ringkasan')}">
          <span class="logo">${LOGO}</span>
          <span class="brand-text"><b>MISTRAIL</b><small>${t('Early Warning System')}</small></span>
        </a>
        <button class="sb-collapse" type="button" data-collapse aria-label="${t('Ciutkan sidebar')}" title="${t('Ciutkan / lebarkan sidebar')}">${u.icon('panel-left')}</button>
      </div>
      <button class="sb-search" type="button" data-palette data-tip="${t('Cari ({kbd})', { kbd })}" aria-label="${t('Cari halaman atau node')}">
        ${u.icon('search')}<span class="label">${u.esc(t('Cari menu & node…'))}</span><kbd class="label">${kbd}</kbd>
      </button>
      <nav class="side-nav" aria-label="${t('Navigasi utama')}">${navLinks(page, 'nav-item')}</nav>
      <div class="side-foot">
        <div class="sb-status" data-sb-status></div>
        <button class="sb-user" type="button" data-user-menu aria-haspopup="menu" aria-expanded="false" data-tip="${t('Akun')}">
          <span class="avatar" data-u-init>${initials(user && user.name)}</span>
          <span class="who label"><b data-u-name>${u.esc(user ? t(user.name) : t('Memuat…'))}</b><small data-u-role>${user ? ROLE[user.role] || user.role : ''}</small></span>
          <span class="label sb-user-ico">${u.icon('chevrons-ud')}</span>
        </button>
      </div>`;
    shell.insertBefore(aside, content);

    // ---- Topbar (tablet/desktop)
    const top = document.createElement('header');
    top.className = 'topbar';
    top.innerHTML = `
      <div class="tb-context">
        <nav class="crumb" aria-label="${t('Lokasi halaman')}"><a href="dashboard.html">MISTRAIL</a>${u.icon('chevron-right')}<span>${u.esc(group)}</span>${u.icon('chevron-right')}<b aria-current="page">${u.esc(cur ? cur.label : '')}</b></nav>
        <span class="tb-sub">${u.icon('pin')}${u.esc(cfg.locationName)}<span class="tb-sep"></span>${u.esc(t(cfg.tagline))}</span>
      </div>
      <div class="tb-right">
        <div class="capsule" data-status role="status" aria-live="polite"></div>
        <button class="tb-btn tb-search" type="button" data-palette aria-label="${t('Cari ({kbd})', { kbd })}">${u.icon('search')}<span>${t('Cari')}</span><kbd>${kbd}</kbd></button>
        ${MT.i18n.switchHtml('tb-lang')}
        <button class="tb-btn" type="button" data-notif aria-haspopup="dialog" aria-expanded="false" aria-label="${t('Notifikasi')}">${u.icon('bell')}<span class="tb-dot" data-notif-dot hidden></span></button>
        <button class="tb-avatar" type="button" data-user-menu aria-haspopup="menu" aria-expanded="false" aria-label="${t('Menu akun')}"><span class="avatar" data-u-init>${initials(user && user.name)}</span></button>
      </div>`;

    // ---- App bar (HP)
    const mbar = document.createElement('header');
    mbar.className = 'mbar';
    mbar.innerHTML = `
      <a class="brand brand-sm" href="dashboard.html" aria-label="${t('MISTRAIL — Ringkasan')}"><span class="logo">${LOGO}</span>
        <span class="mb-title"><b>MISTRAIL</b><small>${u.esc(cur ? cur.label : '')}</small></span></a>
      <div class="mbar-actions">
        <span data-status-mini></span>
        ${MT.i18n.switchHtml('mb-lang')}
        <button class="mb-btn" type="button" data-palette aria-label="${t('Cari')}">${u.icon('search')}</button>
        <button class="mb-btn" type="button" data-notif aria-haspopup="dialog" aria-expanded="false" aria-label="${t('Notifikasi')}">${u.icon('bell')}<span class="tb-dot" data-notif-dot hidden></span></button>
      </div>`;
    content.prepend(top);
    content.prepend(mbar);

    // ---- Tab bar bawah (HP), mengambang
    const tab = document.createElement('nav');
    tab.className = 'tabbar';
    tab.setAttribute('aria-label', t('Navigasi utama'));
    const tabs = NAV.filter(n => n.tab);
    const inMore = !tabs.some(t => t.key === page);
    tab.innerHTML = tabs.map(n => `
      <a class="tab${n.key === page ? ' active' : ''}" href="${n.href}"${n.key === page ? ' aria-current="page"' : ''}>
        <span class="tab-ico">${u.icon(n.icon)}${n.count ? '<span class="tab-dot" data-alert-dot hidden></span>' : ''}</span><span class="tab-label">${n.short || n.label}</span>
      </a>`).join('') + `
      <button class="tab${inMore ? ' active' : ''}" type="button" data-sheet-open aria-haspopup="dialog" aria-controls="moreSheet">
        <span class="tab-ico">${u.icon('more')}</span><span class="tab-label">${t('Lainnya')}</span>
      </button>`;
    document.body.appendChild(tab);

    // ---- Lembar "Lainnya" (HP)
    const sheet = document.createElement('div');
    sheet.className = 'sheet';
    sheet.id = 'moreSheet';
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');
    sheet.setAttribute('aria-label', t('Menu lainnya'));
    sheet.hidden = true;
    sheet.innerHTML = `
      <div class="sheet-backdrop" data-sheet-close></div>
      <div class="sheet-panel">
        <div class="sheet-handle" aria-hidden="true"></div>
        <div class="sheet-profile">
          <span class="avatar avatar-lg" data-u-init>${initials(user && user.name)}</span>
          <div class="who"><b data-u-name>${u.esc(user ? t(user.name) : t('Memuat…'))}</b><small><span data-u-role>${user ? ROLE[user.role] || user.role : ''}</span>${MT.store.mode === 'demo' ? ' · ' + t('Data dummy') : ''}</small></div>
          ${MT.i18n.switchHtml('sheet-lang')}
          <button class="icon-btn" type="button" data-sheet-close aria-label="${t('Tutup')}">${u.icon('x')}</button>
        </div>
        <div class="sheet-status" data-status-sheet></div>
        <div class="sheet-grid">${navItems().filter(n => !n.group).map(n => `
          <a class="sheet-tile${n.key === page ? ' active' : ''}" href="${n.href}"${n.key === page ? ' aria-current="page"' : ''}><span class="st-ico">${u.icon(n.icon)}</span><span>${n.label}</span></a>`).join('')}
        </div>
        <button class="sheet-logout" type="button" data-logout>${u.icon('logout')} ${t('Keluar')}</button>
      </div>`;
    document.body.appendChild(sheet);

    const openSheet = () => { sheet.hidden = false; requestAnimationFrame(() => sheet.classList.add('open')); document.body.classList.add('no-scroll'); u.$('.icon-btn[data-sheet-close]', sheet).focus(); };
    const closeSheet = () => { sheet.classList.remove('open'); document.body.classList.remove('no-scroll'); setTimeout(() => { sheet.hidden = true; }, 240); };
    u.$('[data-sheet-open]', tab).addEventListener('click', openSheet);
    u.$$('[data-sheet-close]', sheet).forEach(b => b.addEventListener('click', closeSheet));
    if (!renderApp.escBound) { renderApp.escBound = true; document.addEventListener('keydown', e => { const sh = u.$('#moreSheet'); if (e.key === 'Escape' && sh && !sh.hidden) { sh.classList.remove('open'); document.body.classList.remove('no-scroll'); setTimeout(() => { sh.hidden = true; }, 240); } }); }
    u.$$('[data-logout]').forEach(b => b.addEventListener('click', () => MT.auth.logout()));
    u.$$('[data-palette]').forEach(b => b.addEventListener('click', openPalette));
    u.$$('[data-notif]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); openPop(b, 'notif'); }));
    u.$$('[data-user-menu]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); openPop(b, 'user'); }));
    u.$('[data-collapse]', aside).addEventListener('click', () => {
      const c = !document.body.classList.contains('sb-collapsed');
      document.body.classList.toggle('sb-collapsed', c); u.ls.set('mt.sbCollapsed', c);
    });
  }

  function renderStatus() {
    const now = Date.now();
    const gw = MT.store.gateway();
    const gs = u.gatewayStatus(gw, now);
    const last = MT.store.lastUpdate();
    const siren = !!(gw && gw.siren && gw.siren.on);
    const lateUpd = last != null && u.minutesAgo(last, now) > u.thresholds().staleAfterMinutes;
    const late = MT.store.nodes().filter(n => u.nodeStatus(n, now).key === 'late').length;

    const cap = `
      <span class="cap-seg${lateUpd ? ' warn' : ''}" title="${t('Waktu data terbaru dari node mana pun')}">${u.icon('clock')}<span><b>${u.time(last)}</b><em class="cap-lbl"> WIB</em></span></span>
      <span class="cap-seg ${gs.online ? 'ok' : 'bad'}" title="${gs.online ? t('Gateway online, terakhir terlihat {ago}', { ago: u.ago(gw.lastSeenAt, now) }) : t('Gateway tidak memberi kabar')}"><span class="dot ${gs.online ? 'dot-green' : 'dot-red'}"></span><span>${gs.online ? t('Online') : t('Offline')}<em class="cap-lbl"> · ${gs.net || '—'}</em></span></span>
      <span class="cap-seg ${siren ? 'siren' : ''}" title="${siren ? t('Sirene menyala sejak {time} WIB', { time: u.time(gw.siren.since) }) : t('Sirene tidak aktif')}">${u.icon('siren')}<span>${siren ? `<b>${t('Sirene menyala')}</b>` : t('Sirene mati')}</span></span>`;
    const s = u.$('[data-status]'); if (s) s.innerHTML = cap;
    const sh = u.$('[data-status-sheet]');
    if (sh) sh.innerHTML = `
      <div class="ss-item"><span class="ss-k">${t('Diperbarui')}</span><b>${u.time(last)} WIB</b></div>
      <div class="ss-item"><span class="ss-k">${t('Gateway')}</span><b class="${gs.online ? 'ok' : 'bad'}"><span class="dot ${gs.online ? 'dot-green' : 'dot-red'}"></span>${gs.online ? t('Online') : t('Offline')}</b></div>
      <div class="ss-item${siren ? ' siren' : ''}"><span class="ss-k">${t('Sirene')}</span><b>${siren ? t('MENYALA') : t('Mati')}</b></div>`;
    const sb = u.$('[data-sb-status]');
    if (sb) {
      const crit = siren ? { cls: 'siren', t: t('Sirene menyala'), d: gw.siren.triggeredBy ? t('{node} · sejak {time}', { node: gw.siren.triggeredBy.nodeId, time: u.time(gw.siren.since) }) : t('sejak {time}', { time: u.time(gw.siren.since) }) }
        : !gs.online ? { cls: 'bad', t: t('Gateway offline'), d: t('periksa koneksi gateway') }
          : late ? { cls: 'warn', t: t('{n} node terlambat', { n: late }), d: t('data lain normal') }
            : { cls: 'ok', t: t('Semua sistem normal'), d: t('diperbarui {time} WIB', { time: u.time(last) }) };
      sb.className = 'sb-status ' + crit.cls;
      sb.setAttribute('data-tip', crit.t);
      sb.innerHTML = `<span class="sbs-dot"></span><span class="label"><b>${u.esc(crit.t)}</b><small>${u.esc(crit.d)}</small></span>`;
    }
    const mini = u.$('[data-status-mini]');
    if (mini) mini.innerHTML = siren ? `<a class="mb-siren" href="dashboard.html#gateway" title="${t('Sirene menyala')}">${u.icon('siren')}<span>${t('SIRENE')}</span></a>` : '';

    const rising = risingAlerts();
    const n24 = rising.filter(a => now - a.ts < 86400000).length;
    u.$$('[data-alert-count]').forEach(el => { el.hidden = !n24; el.textContent = n24 > 99 ? '99+' : n24; });
    u.$$('[data-alert-dot]').forEach(el => { el.hidden = !n24; });
    const seen = u.ls.get('mt.notifSeen', 0);
    const unread = rising.some(a => a.ts > seen);
    u.$$('[data-notif-dot]').forEach(el => { el.hidden = !unread; });
  }

  function renderUser() {
    const user = MT.auth.user();
    u.$$('[data-u-name]').forEach(el => { el.textContent = user ? t(user.name) : t('Tamu'); });
    u.$$('[data-u-role]').forEach(el => { el.textContent = user ? ROLE[user.role] || user.role : ''; });
    u.$$('[data-u-init]').forEach(el => { el.textContent = initials(user && user.name); });
  }

  function toLogin() {
    location.replace('login.html?next=' + encodeURIComponent((location.pathname.split('/').pop() || 'dashboard.html') + location.search));
    return new Promise(() => {});
  }

  function renderPublic() {
    u.$$('.pubbar').forEach(el => el.remove());
    const user = MT.auth.user();
    const head = document.createElement('header');
    head.className = 'pubbar';
    head.innerHTML = `
      <div class="pubbar-in">
        <a class="brand brand-sm" href="panduan.html"><span class="logo">${LOGO}</span><span class="brand-text"><b>MISTRAIL</b><small>${t('Panduan warga')}</small></span></a>
        <div class="pubbar-actions">${MT.i18n.switchHtml('pub-lang')}<a class="btn ${user ? 'btn-primary' : 'btn-ghost'} btn-sm" href="${user ? 'dashboard.html' : 'login.html'}">${u.icon(user ? 'dashboard' : 'lock')}<span>${user ? t('Dashboard') : t('Masuk petugas')}</span></a></div>
      </div>`;
    document.body.prepend(head);
  }

  MT.app = {
    /**
     * @param {{auth?: 'required'|'public', layout?: 'app'|'public'}} opts
     */
    async boot(opts = {}) {
      const page = document.body.dataset.page;
      sprite();
      const needAuth = opts.auth !== 'public';
      const fbAuth = MT.store.authMode === 'firebase';
      // Belum pernah login (tidak ada sesi/cache) → langsung ke halaman masuk
      if (needAuth && !MT.auth.user()) {
        if (!fbAuth) return toLogin();
        await MT.store.ready();
        if (!MT.auth.user()) return toLogin();
      }
      // Navbar digambar segera, tanpa menunggu Firebase/data selesai dimuat
      if (opts.layout === 'public') renderPublic(); else renderApp(page);
      await MT.store.ready();
      if (needAuth && !MT.auth.user()) return toLogin();   // sesi kedaluwarsa
      if (opts.layout !== 'public') {
        renderApp(page);   // gambar ulang menu setelah peran pengguna pasti (menu khusus admin)
        renderUser();
        renderStatus();
        MT.store.subscribe(renderStatus);
      }
      renderDrill(opts.layout === 'public');
      MT.store.subscribe(r => { if (r === 'data' || r === 'clock' || r === 'lang') renderDrill(opts.layout === 'public'); });
      MT.store.subscribe(reason => {
        if (reason !== 'lang') return;
        closePop(); closePalette();
        if (opts.layout === 'public') renderPublic(); else { renderApp(page); renderUser(); renderStatus(); }
      });
      document.body.classList.add('ready');
    },
    sprite,
    LOGO
  };

  // =====================================================================
  // Banner SIMULASI peringatan (diaktifkan admin di simulasi.html) — tampil di semua halaman, semua pengguna
  // =====================================================================
  function renderDrill(pub) {
    const d = MT.store.drill ? MT.store.drill() : null;
    let el = document.getElementById('drillBanner');
    if (!d) { if (el) el.remove(); return; }
    if (!el) {
      el = document.createElement('div');
      el.id = 'drillBanner';
      el.setAttribute('role', 'alert');
      const host = pub ? document.querySelector('.pub-main') : document.querySelector('#main');
      if (host) host.prepend(el); else document.body.prepend(el);
    }
    const L = u.LEVELS[d.level] || u.LEVELS.waspada, H = u.HAZARD[d.hazard] || u.HAZARDS[0];
    const left = Math.max(0, Math.round((d.until - Date.now()) / 60000));
    el.className = 'drill-banner';
    el.style.cssText = `--hz:${L.strong};--hz-bg:${L.bg};--hz-fg:${L.fg}`;
    el.innerHTML = `<div class="drill-tag">${u.icon('siren')}${t('SIMULASI')}</div>
      <div class="drill-main"><b>${u.esc(L.label.toUpperCase())} ${u.esc(H.label)}${d.nodeId ? ' · ' + u.esc(d.nodeId) : ''}</b>
        <span>${u.esc(d.judul || '')}</span>
        ${d.warga && d.warga.length ? `<ol>${d.warga.slice(0, 3).map(x => `<li>${u.esc(x)}</li>`).join('')}</ol>` : ''}
        <small>${t('Latihan peringatan, bukan kejadian nyata · berakhir ±{n} menit lagi', { n: left })}</small></div>`;
  }
})(window.MT);
