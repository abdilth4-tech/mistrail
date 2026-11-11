/* MISTRAIL — Halaman Masuk */
(async function () {
  'use strict';
  const u = MT.u, $ = u.$;
  MT.app.sprite();
  $('#heroLogo').innerHTML = MT.app.LOGO;
  $('#loc').textContent = MT.config.locationName;
  $('#heroHz').innerHTML = u.HAZARDS.map(h => `<span>${u.icon(h.icon)}${h.label}</span>`).join('');

  const raw = u.param('next') || 'dashboard.html';
  const next = /^[a-z-]+\.html(\?[\w=&%.-]*)?$/i.test(raw) ? raw : 'dashboard.html';   // cegah open redirect
  const demo = MT.store.authMode === 'demo';
  $('#demoNote').hidden = !demo;
  $('#demoRoles').hidden = !demo;
  $('#googleWrap').hidden = demo;
  const err = $('#err');
  const showErr = (msg) => { err.textContent = msg; err.hidden = false; };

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
    if (/invalid-credential|wrong-password|user-not-found|invalid-email/.test(c)) return 'Email atau kata sandi salah.';
    if (/too-many-requests/.test(c)) return 'Terlalu banyak percobaan. Coba lagi beberapa saat lagi.';
    if (/popup-closed-by-user/.test(c)) return 'Jendela login Google ditutup sebelum selesai.';
    if (/unauthorized-domain/.test(c)) return 'Domain ini belum diizinkan di Firebase Authentication.';
    if (/network-request-failed/.test(c)) return 'Koneksi internet bermasalah.';
    return 'Gagal masuk: ' + (ex.message || c);
  }

  $('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    err.hidden = true;
    const email = $('#email').value.trim(), pw = $('#password').value;
    if (!/^\S+@\S+\.\S+$/.test(email)) { showErr('Masukkan alamat email yang valid.'); $('#email').focus(); return; }
    if (!demo && !pw) { showErr('Masukkan kata sandi.'); $('#password').focus(); return; }
    const btn = $('button[type=submit]', e.target);
    btn.disabled = true; btn.textContent = 'Memproses…';
    try {
      await MT.auth.login(email, pw);
      location.replace(next);
    } catch (ex) {
      showErr(authMessage(ex));
      btn.disabled = false; btn.textContent = 'Masuk';
    }
  });

  $('#btnGoogle').addEventListener('click', async () => {
    err.hidden = true;
    const b = $('#btnGoogle'); b.disabled = true;
    try { await MT.auth.loginGoogle(); location.replace(next); }
    catch (ex) { showErr(authMessage(ex)); b.disabled = false; }
  });

  u.$$('[data-role]').forEach(b => b.addEventListener('click', () => { MT.auth.loginDemo(b.dataset.role); location.replace(next); }));
})();
