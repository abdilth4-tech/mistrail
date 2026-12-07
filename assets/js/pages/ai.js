/* MISTRAIL — Penjelasan AI Rekomendasi (/ai) — publik, tanpa login */
(async function () {
  'use strict';
  await MT.app.boot({ auth: 'public', layout: 'public' });
  const u = MT.u, S = MT.store, $ = u.$, t = MT.t;

  // Contoh: rekomendasi nyata yang sedang aktif (kondisi terparah); bila semua aman, contoh SIAGA longsor malam hari.
  function renderExample() {
    const R = MT.reco;
    const docs = S.recommendations().filter(d => d && d.levels && R.key(d.levels));
    if (docs.length) {
      const top = docs.slice().sort((a, b) => R.ORDER.indexOf(R.worst(b.levels)) - R.ORDER.indexOf(R.worst(a.levels)))[0];
      $('#aiExNote').textContent = t('Rekomendasi yang sedang berlaku saat ini:');
      $('#aiExample').innerHTML = u.recoCard(u.recoView(null, top));
      return;
    }
    $('#aiExNote').textContent = t('Saat ini semua kondisi aman. Berikut contoh hasil AI untuk SIAGA longsor pada malam hari:');
    const levels = { landslide: 'siaga', flood: 'normal', weather: 'normal', fire: 'normal' };
    const example = {
      source: 'ai', key: R.key(levels), levels, at: null,
      judul: t('Siaga longsor malam ini'),
      warga: [t('Siapkan tas siaga: dokumen, senter, obat.'), t('Jangan tidur di kamar yang menghadap lereng.'), t('Bila sirene berbunyi, segera ke Balai Desa (±300 m ke utara).')],
      petugas: [t('Kabari warga dekat lereng MISTRAIL-1, utamakan lansia.'), t('Pantau pergeseran tiap 30 menit (sekarang 2,3°, AWAS di 5°).'), t('Siapkan pengeras suara masjid sebagai cadangan sirene.')],
      alasan: t('Lereng bergeser 2,3° dan tanah sudah basah 3 hari berturut-turut.')
    };
    $('#aiExample').innerHTML = u.recoCard(u.recoView(levels, example));
  }

  renderExample();
  S.subscribe(r => { if (r === 'data' || r === 'lang') renderExample(); });
})();
