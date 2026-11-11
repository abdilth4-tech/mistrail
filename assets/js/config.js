/*
 * MISTRAIL — Konfigurasi aplikasi.
 * Ganti nilai bertanda [ ... ] setelah lokasi pemasangan ditentukan.
 */
window.MT = window.MT || {};
MT.config = {
  appName: 'MISTRAIL',
  tagline: 'Peringatan dini longsor, banjir bandang, cuaca ekstrem & kebakaran hutan',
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
    storageBucket: 'mistrail-id.firebasestorage.app',
    messagingSenderId: '117601831696',
    appId: '1:117601831696:web:a60031a7b0d5604b387395',
    measurementId: 'G-HCBB948XE8'
  },

  // Sumber data dashboard:
  //  'demo'      → data dummy dari simulator 12 node (dipakai selama alat belum terpasang)
  //  'firestore' → data asli dari Cloud Firestore (setelah gateway mengunggah data)
  // Login tetap memakai Firebase Authentication (Google / email) selama `firebase` diisi.
  dataSource: 'demo',

  // Nilai awal; di mode Firestore dibaca dari dokumen settings/thresholds.
  defaultThresholds: {
    levels: { waspada: 25, siaga: 50, awas: 75 },
    sirenIndex: 75,
    staleAfterMinutes: 20,
    updatedAt: null,
    updatedBy: 'bawaan sistem'
  },

  // Gateway dianggap offline jika tidak terlihat lebih lama dari ini (menit).
  gatewayOfflineMinutes: 20,

  // Nomor darurat (placeholder) — tampil di Panduan warga.
  emergency: [
    { label: 'BPBD', number: '[NOMOR BPBD]' },
    { label: 'Kepala Desa', number: '[NOMOR KEPALA DESA]' },
    { label: 'Puskesmas', number: '[NOMOR PUSKESMAS]' },
    { label: 'Darurat nasional', number: '112' }
  ]
};
