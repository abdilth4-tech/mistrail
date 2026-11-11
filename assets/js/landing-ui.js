/* MISTRAIL — Landing: interaksi UI (reveal, hitung naik, tilt 3D, mockup scroll, menu) */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  MT.app.sprite();
  $$('[data-logo]').forEach(el => { el.innerHTML = MT.app.LOGO; });
  $('#yr').textContent = new Date().getFullYear();
  $('#locName').textContent = MT.config.locationName;

  // Nav
  const nav = $('#nav');
  const onScroll = () => nav.classList.toggle('scrolled', scrollY > 30);
  addEventListener('scroll', onScroll, { passive: true }); onScroll();

  // Drawer (HP)
  const drawer = $('#drawer'), mb = $('#menuBtn');
  const setDrawer = (open) => {
    drawer.classList.toggle('open', open); drawer.setAttribute('aria-hidden', String(!open));
    mb.setAttribute('aria-expanded', String(open)); document.body.style.overflow = open ? 'hidden' : '';
    if (open) $('#menuClose').focus();
  };
  mb.addEventListener('click', () => setDrawer(true));
  $('#menuClose').addEventListener('click', () => setDrawer(false));
  $$('a', drawer).forEach(a => a.addEventListener('click', () => setDrawer(false)));
  addEventListener('keydown', e => { if (e.key === 'Escape' && drawer.classList.contains('open')) setDrawer(false); });

  // Hitung naik
  const nf = (v, d) => new Intl.NumberFormat('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d }).format(v);
  function countUp(el) {
    const target = parseFloat(el.dataset.count), dec = +(el.dataset.dec || 0);
    if (reduce || target === 0) { el.textContent = nf(target, dec); return; }
    const t0 = performance.now(), dur = 1800;
    const step = (t) => {
      const p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 4);
      el.textContent = nf(target * e, dec);
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // Reveal saat masuk viewport
  const io = new IntersectionObserver((entries) => {
    for (const en of entries) {
      if (!en.isIntersecting) continue;
      en.target.classList.add('in');
      $$('[data-count]', en.target).forEach(countUp);
      if (en.target.matches('[data-count]')) countUp(en.target);
      io.unobserve(en.target);
    }
  }, { threshold: 0.15, rootMargin: '0px 0px -40px 0px' });
  $$('.rv').forEach(el => io.observe(el));
  // HUD hero
  setTimeout(() => $$('.hero-hud .bar i').forEach(i => { i.style.width = i.dataset.w + '%'; }), 600);

  // Tilt 3D kartu bahaya
  if (!reduce && matchMedia('(hover: hover)').matches) {
    $$('[data-tilt]').forEach(card => {
      card.addEventListener('pointermove', e => {
        const r = card.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
        card.style.setProperty('--ry', ((x - .5) * 16).toFixed(2) + 'deg');
        card.style.setProperty('--rx', ((.5 - y) * 14).toFixed(2) + 'deg');
        card.style.setProperty('--mx', (x * 100).toFixed(1) + '%');
        card.style.setProperty('--my', (y * 100).toFixed(1) + '%');
      });
      card.addEventListener('pointerleave', () => { card.style.setProperty('--rx', '0deg'); card.style.setProperty('--ry', '0deg'); });
    });
  }

  // Mockup dashboard: miring → datar mengikuti gulir
  const mock = $('#mock');
  const steps = $$('.step-l');
  let ticking = false;
  function onFrame() {
    ticking = false;
    const vh = innerHeight;
    if (mock && !reduce) {
      const r = mock.getBoundingClientRect();
      const p = Math.max(0, Math.min(1, 1 - (r.top - vh * 0.15) / (vh * 0.75)));
      mock.style.setProperty('--mrx', (24 * (1 - p)).toFixed(2) + 'deg');
      mock.style.setProperty('--mry', (-10 * (1 - p)).toFixed(2) + 'deg');
      mock.style.setProperty('--mrz', (3 * (1 - p)).toFixed(2) + 'deg');
      mock.style.setProperty('--ms', (0.92 + 0.08 * p).toFixed(3));
    }
    // Langkah aktif = yang paling dekat ke tengah layar
    let best = null, bd = Infinity;
    for (const s of steps) { const r = s.getBoundingClientRect(); const d = Math.abs(r.top + r.height / 2 - vh / 2); if (d < bd) { bd = d; best = s; } }
    steps.forEach(s => s.classList.toggle('active', s === best));
    window.__mtStep = steps.indexOf(best);
  }
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onFrame); } }, { passive: true });
  addEventListener('resize', onFrame);
  onFrame();

  // Penanda level bergerak
  const band = $('#lvlBand'), marker = $('#lvlMarker'), val = $('#lvlVal');
  const seq = [12, 34, 58, 81];
  let si = 0, bandTimer = null;
  function moveMarker() {
    const v = seq[si % seq.length]; si++;
    marker.style.left = v + '%';
    const t0 = performance.now(), from = parseInt(val.textContent, 10) || 0;
    const tick = (t) => { const p = Math.min(1, (t - t0) / 3000), e = 1 - Math.pow(1 - p, 3); val.textContent = Math.round(from + (v - from) * e); if (p < 1) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }
  new IntersectionObserver(([en]) => {
    if (en.isIntersecting && !bandTimer) { moveMarker(); if (!reduce) bandTimer = setInterval(moveMarker, 3600); }
    else if (!en.isIntersecting && bandTimer) { clearInterval(bandTimer); bandTimer = null; }
  }, { threshold: .3 }).observe(band);
})();
