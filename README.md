# MISTRAIL — Web app dashboard

Dashboard peringatan dini longsor, banjir bandang, cuaca ekstrem & kebakaran hutan.
Dibangun dengan **HTML, CSS, dan JavaScript murni** (tanpa framework/build step).

## Menjalankan

Cukup buka `index.html` di browser (butuh internet untuk font, peta OSM, Chart.js).
Atau jalankan server lokal sederhana:

```
python -m http.server 8080
```

lalu buka http://localhost:8080. Tanpa konfigurasi Firebase, aplikasi berjalan dalam **mode demo**:
12 node (11 virtual + 1 fisik) dengan skenario 72 jam dari simulator, bertambah satu bacaan tiap 10 menit.
Di halaman masuk, pilih peran **Admin / Operator / Pemantau**.

## Halaman

| File | Halaman | Akses |
|---|---|---|
| `index.html` | Ringkasan (kartu indeks, peta IDW, gateway & sirene, peringatan, analisis, tabel node) | login |
| `node.html?id=N01` | Detail node (grafik 24/72 jam, penanda Siaga/Awas, bacaan sensor) | login |
| `riwayat.html` | Riwayat data + unduh CSV / Excel | login |
| `peringatan.html` | Peringatan, garis waktu, log sirene | login |
| `perangkat.html`, `perangkat.html?id=N01` | Perangkat, tambah/ubah node, kalibrasi (admin) | login |
| `panduan.html` | Panduan warga | **publik** |
| `pengaturan.html` | Pengaturan ambang (baca saja, fase 1) | login |
| `tentang.html` | Tentang sistem | login |
| `login.html` | Masuk | publik |

Navigasi menyesuaikan perangkat: **sidebar** (≥ 1200 px), **rail ikon** (768–1199 px),
**app bar + tab bar bawah + menu "Lainnya"** (< 768 px).

## Struktur

```
assets/css/style.css         design system & responsif
assets/js/config.js          lokasi, origin peta, konfigurasi Firebase, nomor darurat
assets/js/utils.js           level & warna, format id-ID, waktu WIB, status node
assets/js/store.js           lapisan data (mode demo / Firestore real-time) + autentikasi
assets/js/simulator.js       generator node virtual (dipakai browser & skrip seed)
assets/js/layout.js          navigasi & indikator status global
assets/js/map.js             Leaflet + lapisan IDW (p = 2)
assets/js/charts.js          Chart.js + plugin pita level & penanda
assets/js/pages/*.js         logika tiap halaman
firestore.rules              Security Rules
scripts/seed-virtual-nodes.js  seed node virtual ke Firestore
```

## Status Firebase (project `mistrail-id`)

- Konfigurasi sudah diisi di `assets/js/config.js`. Login memakai Firebase Auth.
- `dataSource: 'demo'` → dashboard menampilkan **data dummy** dari simulator 12 node (selama alat belum terpasang).
  Ganti ke `'firestore'` setelah gateway mulai mengunggah data, lalu deploy ulang.
- Login: Google dan Email/Password. Pengguna baru otomatis berperan `viewer`.
- Live: https://mistrail-id.web.app — deploy ulang: `firebase deploy --only hosting,firestore:rules`.
- Skrip admin (`cd scripts && npm install` dulu):
  - `node scripts/seed-virtual-nodes.js` — isi 12 node virtual (4 hari, ±7.000 dokumen).
  - `node scripts/set-role.js <email> admin` — naikkan peran (setelah pengguna login sekali).
- Untuk kembali ke mode demo lokal, set `firebase: null` di `config.js`.

## Menyambungkan ke Firebase

1. Isi `firebase` di `assets/js/config.js` dengan konfigurasi web app Firebase.
2. Deploy rules: `firebase deploy --only firestore:rules`.
3. Buat dokumen `users/{uid}` dengan `role: "admin" | "operator" | "viewer"`.
4. Seed data demo: `npm install firebase-admin`, atur `GOOGLE_APPLICATION_CREDENTIALS`,
   lalu `node scripts/seed-virtual-nodes.js` (coba dulu dengan `--dry-run`).
5. Gateway/Cloud Function sebaiknya juga menulis `public/status` (level tertinggi per bahaya)
   agar Panduan warga bisa menampilkan status tanpa login.
6. Hosting: `firebase deploy --only hosting`.

## Yang masih perlu diisi pemilik proyek

Nama lokasi/desa dan koordinat (`config.js`), batas level final, apakah node mengirim nilai mentah
sensor tanah, isi panduan warga, jalur evakuasi, titik kumpul (`guide-content.js`), dan nomor darurat.
