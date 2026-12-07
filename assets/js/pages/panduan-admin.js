/* MISTRAIL — Panduan admin (/panduan-admin) — isi hanya untuk admin; rahasia dibaca dari Firestore (adminGuide) */
(async function () {
  'use strict';
  await MT.app.boot();
  const u = MT.u, S = MT.store, $ = u.$, t = MT.t;
  const admin = MT.auth.isAdmin();
  $('#agNoAdmin').hidden = admin;
  $('#agBody').hidden = !admin;
  if (!admin) return;

  let secret = null, shown = false;
  function render() {
    const pw = secret && secret.password;
    $('#agPw').textContent = pw ? (shown ? pw : '•'.repeat(pw.length)) : t('Belum dicatat');
    $('#agPwShow').hidden = !pw;
    $('#agPwShow').textContent = shown ? t('Sembunyikan') : t('Tampilkan');
    $('#agPwMeta').textContent = secret && secret.updatedAt
      ? t('Dicatat oleh {who} · {when} WIB', { who: secret.updatedBy || u.DASH, when: u.dayTime(secret.updatedAt) })
      : t('Isi lewat tombol "Ubah" agar admin lain bisa melihatnya di sini.');
  }
  async function load() {
    try { secret = await S.deviceSecret(); } catch (e) { secret = null; u.toast(e.message, 'error'); }
    render();
  }
  $('#agPwShow').addEventListener('click', () => { shown = !shown; render(); });
  $('#agPwEdit').addEventListener('click', () => { $('#agPwForm').hidden = false; $('#agPwInput').value = ''; $('#agPwInput').focus(); });
  $('#agPwCancel').addEventListener('click', () => { $('#agPwForm').hidden = true; });
  $('#agPwForm').addEventListener('submit', async e => {
    e.preventDefault();
    try {
      await S.saveDevicePassword($('#agPwInput').value);
      $('#agPwForm').hidden = true; $('#agPwInput').value = '';
      u.toast(t('Password alat dicatat.'));
      await load();
    } catch (ex) { u.toast(ex.message, 'error'); }
  });
  load();
})();
