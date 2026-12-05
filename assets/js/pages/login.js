/* MISTRAIL — Halaman Masuk */
(async function () {
  'use strict';
  const u = MT.u, $ = u.$;
  MT.app.sprite();
  $('#heroLogo').innerHTML = MT.app.LOGO;
  $('#loc').textContent = MT.config.locationName;
  const t = MT.t;
  const drawHz = () => { $('#heroHz').innerHTML = u.HAZARDS.map(h => `<span>${u.icon(h.icon)}${u.esc(h.label)}</span>`).join(''); };
  drawHz();

  const raw = u.param('next') || 'dashboard.html';
  const next = /^[a-z-]+\.html(\?[\w=&%.-]*)?$/i.test(raw) ? raw : 'dashboard.html';   // cegah open redirect
  const demo = MT.store.authMode === 'demo';
  $('#demoNote').hidden = !demo;
  $('#demoRoles').hidden = !demo;
  $('#googleWrap').hidden = demo;
  const err = $('#err');
  let errFn = null;   // pesan galat disimpan sebagai fungsi agar ikut berganti bahasa
  const showErr = (fn) => { errFn = fn; err.textContent = fn(); err.hidden = false; };
  MT.i18n.onChange(() => { drawHz(); if (errFn && !err.hidden) err.textContent = errFn(); });

  // Sudah masuk? langsung lanjut (termasuk kembali dari redirect Google)
  if (demo) { if (MT.auth.user()) location.replace(next); }
  else {
    const btns = u.$$('#loginForm button');
    btns.forEach(b => { b.disabled = true; });
    await MT.store.ready();
    if (MT.auth.user()) { location.replace(next); return; }
    btns.forEach(b => { b.disabled = false; });
  }

  function authMessage(ex) {
    const c = ex.code || '';
    if (/invalid-credential|wrong-password|user-not-found|invalid-email/.test(c)) return () => t('Email atau kata sandi salah.');
    if (/too-many-requests/.test(c)) return () => t('Terlalu banyak percobaan. Coba lagi beberapa saat lagi.');
    if (/popup-closed-by-user/.test(c)) return () => t('Jendela login Google ditutup sebelum selesai.');
    if (/unauthorized-domain/.test(c)) return () => t('Domain ini belum diizinkan di Firebase Authentication.');
    if (/network-request-failed/.test(c)) return () => t('Koneksi internet bermasalah.');
    return () => t('Gagal masuk: {msg}', { msg: ex.message || c });
  }

  $('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    err.hidden = true;
    const email = $('#email').value.trim(), pw = $('#password').value;
    if (!/^\S+@\S+\.\S+$/.test(email)) { showErr(() => t('Masukkan alamat email yang valid.')); $('#email').focus(); return; }
    if (!demo && !pw) { showErr(() => t('Masukkan kata sandi.')); $('#password').focus(); return; }
    const btn = $('button[type=submit]', e.target);
    btn.disabled = true; btn.textContent = t('Memproses…');
    try {
      await MT.auth.login(email, pw);
      location.replace(next);
    } catch (ex) {
      showErr(authMessage(ex));
      btn.disabled = false; btn.textContent = t('Masuk');
    }
  });

  $('#btnGoogle').addEventListener('click', async () => {
    err.hidden = true;
    const b = $('#btnGoogle'); b.disabled = true;
    try { await MT.auth.loginGoogle(); location.replace(next); }
    catch (ex) { showErr(authMessage(ex)); b.disabled = false; }
  });

  const reset = $('#btnReset');
  if (demo) reset.hidden = true;
  else reset.addEventListener('click', async () => {
    err.hidden = true;
    const email = $('#email').value.trim();
    if (!/^\S+@\S+\.\S+$/.test(email)) { showErr(() => t('Isi email Anda dulu, lalu tekan lagi.')); $('#email').focus(); return; }
    reset.disabled = true;
    try {
      await MT.auth.resetPassword(email);
      u.toast(t('Jika email terdaftar, tautan untuk membuat kata sandi telah dikirim ke {email}.', { email }));
    } catch (ex) {
      // Jangan bocorkan apakah email terdaftar
      if (/user-not-found|invalid-email/.test(ex.code || '')) u.toast(t('Jika email terdaftar, tautan untuk membuat kata sandi telah dikirim ke {email}.', { email }));
      else showErr(authMessage(ex));
    }
    reset.disabled = false;
  });

  u.$$('[data-role]').forEach(b => b.addEventListener('click', () => { MT.auth.loginDemo(b.dataset.role); location.replace(next); }));
})();
