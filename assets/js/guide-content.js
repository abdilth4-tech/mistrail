/*
 * MISTRAIL — Isi bawaan Panduan warga.
 * Di mode Firestore, isi ini diganti dokumen content/guide (bisa diubah pengelola).
 * Koordinat jalur/titik kumpul dalam km dari pojok kiri atas area (sama seperti posisi node).
 */
window.MT = window.MT || {};
MT.tm = MT.tm || ((s) => s);   // penanda ekstraksi Lingui — diterjemahkan saat dirender (panduan.js)
MT.guideDefault = {
  headline: {
    landslide: { normal: MT.tm('aman, tetap perhatikan retakan tanah'), waspada: MT.tm('perhatikan tanda retakan dan rembesan'), siaga: MT.tm('siapkan tas siaga dan bersiap mengungsi'), awas: MT.tm('segera menuju titik kumpul') },
    flood: { normal: MT.tm('aman, aliran sungai normal'), waspada: MT.tm('jauhi bantaran sungai'), siaga: MT.tm('siapkan barang penting, bersiap mengungsi'), awas: MT.tm('segera menjauh dari sungai ke tempat tinggi') },
    weather: { normal: MT.tm('cuaca relatif tenang'), waspada: MT.tm('kurangi aktivitas di luar rumah'), siaga: MT.tm('berlindung di dalam bangunan kokoh'), awas: MT.tm('segera berlindung, jauhi pohon & tiang') },
    fire: { normal: MT.tm('tidak ada tanda kebakaran'), waspada: MT.tm('jangan membakar sampah/lahan'), siaga: MT.tm('siapkan air & alat pemadam, laporkan asap'), awas: MT.tm('segera menjauh dari hutan, hubungi petugas') }
  },
  hazards: {
    landslide: {
      normal: { meaning: MT.tm('Tanah stabil dan curah hujan rendah.'), actions: [MT.tm('Beraktivitas seperti biasa.'), MT.tm('Rawat saluran air di sekitar rumah agar tidak tersumbat.'), MT.tm('Kenali jalur evakuasi dan titik kumpul terdekat.')] },
      waspada: { meaning: MT.tm('Tanah mulai jenuh air setelah hujan.'), actions: [MT.tm('Perhatikan retakan baru di tanah, dinding, atau lantai.'), MT.tm('Perhatikan rembesan air keruh dari lereng.'), MT.tm('Hindari beraktivitas di kaki lereng saat hujan.')] },
      siaga: { meaning: MT.tm('Tanah sangat jenuh, lereng mulai bergerak sedikit.'), actions: [MT.tm('Siapkan tas siaga (dokumen, obat, senter, pakaian).'), MT.tm('Pastikan lansia, anak, dan disabilitas siap dibantu.'), MT.tm('Ikuti arahan perangkat desa dan bersiap mengungsi.')] },
      awas: { meaning: MT.tm('Risiko longsor sangat tinggi. Sirene dapat berbunyi.'), actions: [MT.tm('Segera tinggalkan rumah menuju titik kumpul.'), MT.tm('Lewati jalur evakuasi, jauhi tebing dan aliran air.'), MT.tm('Jangan kembali sebelum ada pernyataan aman dari petugas.')] }
    },
    flood: {
      normal: { meaning: MT.tm('Tinggi muka air sungai normal.'), actions: [MT.tm('Beraktivitas seperti biasa.'), MT.tm('Jangan membuang sampah ke sungai.')] },
      waspada: { meaning: MT.tm('Hujan deras di hulu, air sungai mulai naik.'), actions: [MT.tm('Jauhi bantaran dan jembatan rendah.'), MT.tm('Pindahkan ternak dan barang dari dekat sungai.')] },
      siaga: { meaning: MT.tm('Muka air naik cepat di pos hulu. Banjir dapat tiba dalam ±1 jam.'), actions: [MT.tm('Simpan dokumen penting di tempat tinggi dan kedap air.'), MT.tm('Matikan listrik bila air mendekati rumah.'), MT.tm('Bersiap menuju tempat yang lebih tinggi.')] },
      awas: { meaning: MT.tm('Banjir bandang mengancam. Sirene dapat berbunyi.'), actions: [MT.tm('Segera menjauh dari sungai ke tempat tinggi.'), MT.tm('Jangan menyeberangi arus, walau terlihat dangkal.'), MT.tm('Ikuti arahan petugas di titik kumpul.')] }
    },
    weather: {
      normal: { meaning: MT.tm('Angin dan petir dalam batas wajar.'), actions: [MT.tm('Beraktivitas seperti biasa.')] },
      waspada: { meaning: MT.tm('Angin mulai kencang atau ada petir di kejauhan.'), actions: [MT.tm('Kurangi aktivitas di ladang dan tempat terbuka.'), MT.tm('Ikat atap ringan dan benda yang mudah terbang.')] },
      siaga: { meaning: MT.tm('Badai/squall line mendekat, petir dekat.'), actions: [MT.tm('Masuk ke bangunan kokoh.'), MT.tm('Jauhi pohon besar, tiang listrik, dan baliho.'), MT.tm('Cabut peralatan listrik dari stopkontak.')] },
      awas: { meaning: MT.tm('Angin sangat kencang dan petir sangat dekat.'), actions: [MT.tm('Tetap berlindung di dalam bangunan.'), MT.tm('Jangan berteduh di bawah pohon.'), MT.tm('Laporkan pohon tumbang atau kabel putus ke petugas.')] }
    },
    fire: {
      normal: { meaning: MT.tm('Tidak ada asap atau api terdeteksi.'), actions: [MT.tm('Jangan membakar sampah atau lahan sembarangan.')] },
      waspada: { meaning: MT.tm('Udara kering atau ada sedikit asap.'), actions: [MT.tm('Hindari menyalakan api di dekat hutan.'), MT.tm('Laporkan bila melihat asap.')] },
      siaga: { meaning: MT.tm('Asap terdeteksi di sekitar hutan.'), actions: [MT.tm('Siapkan air dan alat pemadam sederhana.'), MT.tm('Laporkan lokasi asap ke perangkat desa.'), MT.tm('Gunakan masker bila asap terasa.')] },
      awas: { meaning: MT.tm('Api terdeteksi. Sirene dapat berbunyi.'), actions: [MT.tm('Segera menjauh dari hutan, berlawanan arah angin.'), MT.tm('Hubungi petugas dan BPBD.'), MT.tm('Jangan mencoba memadamkan api besar sendiri.')] }
    }
  },
  siren: [
    { pattern: MT.tm('Bunyi panjang terus-menerus'), meaning: MT.tm('Bahaya tingkat AWAS. Segera menuju titik kumpul lewat jalur evakuasi.') },
    { pattern: MT.tm('Sirene berhenti'), meaning: MT.tm('Bukan berarti aman. Tunggu pengumuman resmi dari perangkat desa.') },
    { pattern: MT.tm('Uji coba (diumumkan sebelumnya)'), meaning: MT.tm('Uji coba rutin. Tidak perlu mengungsi.') }
  ],
  sirenNote: MT.tm('Sirene menyala otomatis dari gateway desa — tanpa perlu internet — saat salah satu indeks bahaya mencapai 75 atau api terdeteksi.'),
  assemblyPoints: [
    { name: MT.tm('Titik kumpul A — Balai desa'), xKm: 1.6, yKm: 3.95, note: MT.tm('Kapasitas ±300 orang') },
    { name: MT.tm('Titik kumpul B — Lapangan desa'), xKm: 3.3, yKm: 4.0, note: MT.tm('Kapasitas ±500 orang') }
  ],
  routes: [
    { name: MT.tm('Jalur barat'), points: [[0.7, 2.0], [1.0, 2.8], [1.3, 3.5], [1.6, 3.95]] },
    { name: MT.tm('Jalur timur'), points: [[3.4, 2.2], [3.1, 2.9], [3.0, 3.5], [3.3, 4.0]] }
  ],
  river: [[2.1, 0.0], [2.0, 1.4], [2.15, 2.0], [2.3, 2.5], [2.35, 3.1], [2.4, 3.6], [2.55, 4.2]]
};
