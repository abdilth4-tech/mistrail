/*
 * MISTRAIL — Konfigurasi aplikasi.
 * Ganti nilai bertanda [ ... ] setelah lokasi pemasangan ditentukan.
 */
window.MT = window.MT || {};
// tm(): penanda teks untuk ekstraksi Lingui; diterjemahkan saat ditampilkan (MT.t).
MT.tm = MT.tm || ((s) => s);
MT.config = {
  appName: 'MISTRAIL',
  tagline: MT.tm('Peringatan dini longsor, banjir bandang, cuaca ekstrem & kebakaran hutan'),
  locationName: '[NAMA LOKASI]',
  villageName: '[NAMA DESA]',

  // Pojok kiri atas area 4 × 4 km (placeholder). Posisi node virtual dihitung dari titik ini.
  origin: { lat: -7.2150, lng: 107.7350 },

  // Isi objek konfigurasi Firebase untuk memakai Firestore sungguhan.
  // Jika null, aplikasi berjalan dalam MODE DEMO memakai node virtual dari simulator.
  // Contoh:
  // firebase: { apiKey: '...', authDomain: '...', projectId: '...', appId: '...' },
  firebase: {
    apiKey: 'AIzaSyD25cdatk8WhINqPoA8dbjk32hz4bylN-s',
    authDomain: 'mistrail-id.firebaseapp.com',
    projectId: 'mistrail-id',
    databaseURL: 'https://mistrail-id-default-rtdb.asia-southeast1.firebasedatabase.app',
    storageBucket: 'mistrail-id.firebasestorage.app',
    messagingSenderId: '117601831696',
    appId: '1:117601831696:web:a60031a7b0d5604b387395',
    measurementId: 'G-HCBB948XE8'
  },

  // Sumber data dashboard:
  //  'demo'      → data dummy dari simulator 12 node (dipakai selama alat belum terpasang)
  //  'firestore' → data asli dari Cloud Firestore (setelah gateway mengunggah data)
  // Login tetap memakai Firebase Authentication (Google / email) selama `firebase` diisi.
  //  'rtdb'      → data sensor alat dari Firebase Realtime Database (lihat `rtdb`), indeks dihitung di indices.js
  dataSource: 'rtdb',

  // Realtime Database alat: <url>/<root>/<kunciAlat>/{terkini, riwayat, kejadian}
  rtdb: {
    url: 'https://mistrail-id-default-rtdb.asia-southeast1.firebasedatabase.app',
    root: 'mistrail'
  },

  // Nilai awal; di mode Firestore dibaca dari dokumen settings/thresholds.
  defaultThresholds: {
    levels: { waspada: 25, siaga: 50, awas: 75 },
    sirenIndex: 75,
    staleAfterMinutes: 20,
    updatedAt: null,
    updatedBy: MT.tm('bawaan sistem')
  },

  // Pemasangan alat: koordinat diambil dari GPS HP petugas yang berdiri di samping alat.
  //  maxAccuracyM → akurasi GPS terburuk yang masih boleh dikonfirmasi (meter).
  //  moveDeg      → kemiringan MPU yang bergeser ≥ nilai ini dari acuan saat pemasangan dianggap
  //                 "alat mungkin berubah posisi" (jatuh/tertabrak/dipindah). Gerakan lereng normal hanya beberapa derajat.
  placement: { maxAccuracyM: 30, moveDeg: 10 },

  // Deteksi longsor 1 sensor kelembapan tanah (tanah.t1). SEMUA ambang longsor ada di sini.
  //  t = tanah.t1.persen · h1 = hujan.mm_1jam · h24 = hujan.mm_24jam · g = geser_deg
  //  laju = kenaikan t1 (poin %) dalam riseWindowMin menit terakhir dari /riwayat
  //  AWAS    : g ≥ shiftAwas  || (t ≥ soilSaturated && hujanAwas)
  //  SIAGA   : g ≥ shiftSiaga || (t ≥ soilSaturated && hujanWaspada) || (t ≥ soilWet && naikCepat && hujanWaspada)
  //  WASPADA : t ≥ soilWet || hujanWaspada || naikCepat
  //  Kategori tanah: < soilDry Kering · < soilWet Lembap · < soilSaturated Basah · ≥ soilSaturated Jenuh
  landslide: {
    soilDry: 30, soilWet: 60, soilSaturated: 85,
    rain1hWaspada: 10, rain24hWaspada: 50,     // hujanWaspada = h1 ≥ 10 || h24 ≥ 50
    rain1hAwas: 20, rain24hAwas: 100,          // hujanAwas    = h1 ≥ 20 || h24 ≥ 100
    riseFast: 15,                              // naikCepat    = laju ≥ 15 poin %
    riseWindowMin: 30, riseToleranceMin: 5,    // laju dihitung dari bacaan ±5 mnt di sekitar 30 mnt lalu
    shiftSiaga: 2, shiftAwas: 5,               // geser_deg (°)
    holdMin: 10                                // status baru boleh turun setelah kondisinya hilang 10 menit
  },

  // Kesiapsiagaan harian: pola beberapa hari terakhir (bukan ramalan). Status terpisah dari status real-time.
  //  Hujan anteseden (API) = Σ k^i · hujan hari ke-i (i = 0 hari ini … days−1), k = decay (hujan lama makin kecil bobotnya).
  //  Tanah tak kering = jumlah hari berturut-turut (dari hari ini mundur) dengan kelembapan TERENDAH hari itu ≥ landslide.soilWet.
  //  Geser merayap  = geser_deg sekarang − geser_deg terendah dalam `days` hari (masih di bawah ambang SIAGA real-time).
  //  Kering beruntun = hari tanpa hujan berturut-turut (risiko kebakaran).
  //  Level: TINGGI bila ada faktor tinggi atau ≥ 2 faktor sedang; SEDANG bila ada faktor sedang; RENDAH selainnya.
  //  Ambang awal ini PERKIRAAN dan perlu dikalibrasi dengan kejadian setempat.
  readiness: {
    days: 7, decay: 0.85,
    apiSedang: 50, apiTinggi: 100,             // mm (API 7 hari)
    wetDaysSedang: 2, wetDaysTinggi: 4,        // hari tanah tidak sempat kering
    creepSedang: 0.5, creepTinggi: 1,          // ° pertambahan geser dalam `days` hari
    dryDaysSedang: 7, dryDaysTinggi: 14,       // hari tanpa hujan
    minDays: 3,                                // hari berdata minimal sebelum level ditampilkan
    minSamplesPerDay: 3,                       // bacaan minimal agar kelembapan terendah satu hari dianggap sah
    sampleEveryH: 3                            // jarak sampel riwayat lama yang diunduh (jam)
  },

  // Admin bawaan: SHA-256 dari email (huruf kecil) akun yang otomatis menjadi admin saat login
  // (email harus terverifikasi). Disimpan sebagai hash agar alamat email tidak terbaca di kode publik.
  // Daftar yang sama WAJIB ada di firestore.rules (fungsi isBootstrapAdmin). Buat hash:
  //   node -e "console.log(require('crypto').createHash('sha256').update('email@contoh.com').digest('hex'))"
  // Admin bawaan berdasarkan UID Firebase Authentication (tidak perlu email terverifikasi).
  // Daftar yang sama WAJIB ada di firestore.rules (fungsi isBootstrapAdmin).
  adminUids: ['dJyiOq9ea2YEA4YacG2fX0XbAfq2'],
  adminEmailHashes: ['165f96d3ebaeafc0db14a920607702be50be23fafd2000618773da07ce912c11'],

  // Gateway dianggap offline jika tidak terlihat lebih lama dari ini (menit).
  gatewayOfflineMinutes: 20,

  // Nomor darurat (placeholder) — tampil di Panduan warga.
  emergency: [
    { label: MT.tm('BPBD'), number: '[NOMOR BPBD]' },
    { label: MT.tm('Kepala Desa'), number: '[NOMOR KEPALA DESA]' },
    { label: MT.tm('Puskesmas'), number: '[NOMOR PUSKESMAS]' },
    { label: MT.tm('Darurat nasional'), number: '112' }
  ]
};
