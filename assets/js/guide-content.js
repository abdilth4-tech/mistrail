/*
 * MISTRAIL — Isi bawaan Panduan warga.
 * Di mode Firestore, isi ini diganti dokumen content/guide (bisa diubah pengelola).
 * Koordinat jalur/titik kumpul dalam km dari pojok kiri atas area (sama seperti posisi node).
 */
window.MT = window.MT || {};
MT.guideDefault = {
  headline: {
    landslide: { normal: 'aman, tetap perhatikan retakan tanah', waspada: 'perhatikan tanda retakan dan rembesan', siaga: 'siapkan tas siaga dan bersiap mengungsi', awas: 'segera menuju titik kumpul' },
    flood: { normal: 'aman, aliran sungai normal', waspada: 'jauhi bantaran sungai', siaga: 'siapkan barang penting, bersiap mengungsi', awas: 'segera menjauh dari sungai ke tempat tinggi' },
    weather: { normal: 'cuaca relatif tenang', waspada: 'kurangi aktivitas di luar rumah', siaga: 'berlindung di dalam bangunan kokoh', awas: 'segera berlindung, jauhi pohon & tiang' },
    fire: { normal: 'tidak ada tanda kebakaran', waspada: 'jangan membakar sampah/lahan', siaga: 'siapkan air & alat pemadam, laporkan asap', awas: 'segera menjauh dari hutan, hubungi petugas' }
  },
  hazards: {
    landslide: {
      normal: { meaning: 'Tanah stabil dan curah hujan rendah.', actions: ['Beraktivitas seperti biasa.', 'Rawat saluran air di sekitar rumah agar tidak tersumbat.', 'Kenali jalur evakuasi dan titik kumpul terdekat.'] },
      waspada: { meaning: 'Tanah mulai jenuh air setelah hujan.', actions: ['Perhatikan retakan baru di tanah, dinding, atau lantai.', 'Perhatikan rembesan air keruh dari lereng.', 'Hindari beraktivitas di kaki lereng saat hujan.'] },
      siaga: { meaning: 'Tanah sangat jenuh, lereng mulai bergerak sedikit.', actions: ['Siapkan tas siaga (dokumen, obat, senter, pakaian).', 'Pastikan lansia, anak, dan disabilitas siap dibantu.', 'Ikuti arahan perangkat desa dan bersiap mengungsi.'] },
      awas: { meaning: 'Risiko longsor sangat tinggi. Sirene dapat berbunyi.', actions: ['Segera tinggalkan rumah menuju titik kumpul.', 'Lewati jalur evakuasi, jauhi tebing dan aliran air.', 'Jangan kembali sebelum ada pernyataan aman dari petugas.'] }
    },
    flood: {
      normal: { meaning: 'Tinggi muka air sungai normal.', actions: ['Beraktivitas seperti biasa.', 'Jangan membuang sampah ke sungai.'] },
      waspada: { meaning: 'Hujan deras di hulu, air sungai mulai naik.', actions: ['Jauhi bantaran dan jembatan rendah.', 'Pindahkan ternak dan barang dari dekat sungai.'] },
      siaga: { meaning: 'Muka air naik cepat di pos hulu. Banjir dapat tiba dalam ±1 jam.', actions: ['Simpan dokumen penting di tempat tinggi dan kedap air.', 'Matikan listrik bila air mendekati rumah.', 'Bersiap menuju tempat yang lebih tinggi.'] },
      awas: { meaning: 'Banjir bandang mengancam. Sirene dapat berbunyi.', actions: ['Segera menjauh dari sungai ke tempat tinggi.', 'Jangan menyeberangi arus, walau terlihat dangkal.', 'Ikuti arahan petugas di titik kumpul.'] }
    },
    weather: {
      normal: { meaning: 'Angin dan petir dalam batas wajar.', actions: ['Beraktivitas seperti biasa.'] },
      waspada: { meaning: 'Angin mulai kencang atau ada petir di kejauhan.', actions: ['Kurangi aktivitas di ladang dan tempat terbuka.', 'Ikat atap ringan dan benda yang mudah terbang.'] },
      siaga: { meaning: 'Badai/squall line mendekat, petir dekat.', actions: ['Masuk ke bangunan kokoh.', 'Jauhi pohon besar, tiang listrik, dan baliho.', 'Cabut peralatan listrik dari stopkontak.'] },
      awas: { meaning: 'Angin sangat kencang dan petir sangat dekat.', actions: ['Tetap berlindung di dalam bangunan.', 'Jangan berteduh di bawah pohon.', 'Laporkan pohon tumbang atau kabel putus ke petugas.'] }
    },
    fire: {
      normal: { meaning: 'Tidak ada asap atau api terdeteksi.', actions: ['Jangan membakar sampah atau lahan sembarangan.'] },
      waspada: { meaning: 'Udara kering atau ada sedikit asap.', actions: ['Hindari menyalakan api di dekat hutan.', 'Laporkan bila melihat asap.'] },
      siaga: { meaning: 'Asap terdeteksi di sekitar hutan.', actions: ['Siapkan air dan alat pemadam sederhana.', 'Laporkan lokasi asap ke perangkat desa.', 'Gunakan masker bila asap terasa.'] },
      awas: { meaning: 'Api terdeteksi. Sirene dapat berbunyi.', actions: ['Segera menjauh dari hutan, berlawanan arah angin.', 'Hubungi petugas dan BPBD.', 'Jangan mencoba memadamkan api besar sendiri.'] }
    }
  },
  siren: [
    { pattern: 'Bunyi panjang terus-menerus', meaning: 'Bahaya tingkat AWAS. Segera menuju titik kumpul lewat jalur evakuasi.' },
    { pattern: 'Sirene berhenti', meaning: 'Bukan berarti aman. Tunggu pengumuman resmi dari perangkat desa.' },
    { pattern: 'Uji coba (diumumkan sebelumnya)', meaning: 'Uji coba rutin. Tidak perlu mengungsi.' }
  ],
  sirenNote: 'Sirene menyala otomatis dari gateway desa — tanpa perlu internet — saat salah satu indeks bahaya mencapai 75 atau api terdeteksi.',
  assemblyPoints: [
    { name: 'Titik kumpul A — Balai desa', xKm: 1.6, yKm: 3.95, note: 'Kapasitas ±300 orang' },
    { name: 'Titik kumpul B — Lapangan desa', xKm: 3.3, yKm: 4.0, note: 'Kapasitas ±500 orang' }
  ],
  routes: [
    { name: 'Jalur barat', points: [[0.7, 2.0], [1.0, 2.8], [1.3, 3.5], [1.6, 3.95]] },
    { name: 'Jalur timur', points: [[3.4, 2.2], [3.1, 2.9], [3.0, 3.5], [3.3, 4.0]] }
  ],
  river: [[2.1, 0.0], [2.0, 1.4], [2.15, 2.0], [2.3, 2.5], [2.35, 3.1], [2.4, 3.6], [2.55, 4.2]]
};
