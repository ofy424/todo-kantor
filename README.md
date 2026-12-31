# Todo Kantor — Manajemen Tugas Tim & Laporan PDF

Aplikasi web *mobile-first* untuk mencatat pekerjaan tim, memantau progres harian dan tugas rutin bulanan, mengelola surat masuk dengan OCR otomatis, mengunggah bukti kerja ke Google Drive, serta mencetak laporan PDF A4 siap cetak.

---

## Live Demo & Tampilan Aplikasi

[![Buka Live Demo Interaktif](docs/demo-button.png)](https://ofy424.github.io/todo-kantor/)

- **Live Demo (GitHub Pages — Mode Simulasi):** https://ofy424.github.io/todo-kantor/

![Tampilan Aplikasi Todo Kantor versi Desktop & Mobile](docs/showcase-promo.jpg)

---

## Kredensial Akun Demo Admin (Mode Simulasi)

Pengunjung dapat mencoba seluruh fitur aplikasi tanpa menyentuh database produksi melalui **Mode Demo** yang terisolasi di browser (menggunakan *mock/seed data* lokal):

| Keterangan | Nilai |
|---|---|
| **Email / Username** | `admin.demo@todokantor.local` |
| **Nama Akun** | `Admin Demo` |
| **PIN Login (6 Angka)** | `123456` |

> **Disclaimer:** Akun demo ini hanya menggunakan data simulasi lokal di browser (`localStorage`) dan **tidak terhubung** ke Google Sheets, Google Drive, atau database produksi mana pun. Di halaman login tersedia tombol **"Isi Otomatis Akun Demo"** untuk langsung mengisi kredensial dan mencoba aplikasi.

---

## Fitur Utama

- **Beranda & Progres Tim:** Sapaan personal, ringkasan KPI (Hari Ini, Terlambat, Selesai), filter per anggota, kartu progres tugas & tugas rutin, serta card interaktif dengan checkbox penyelesaian cepat.
- **Login Anggota PIN 6 Angka:** Pemilihan identitas anggota tim dengan verifikasi PIN 6 angka (hash SHA-256 di backend Apps Script).
- **Manajemen Tugas & Arsip:** Tambah, ubah, hapus (*soft delete*), multi-PIC, pencarian, filter (status, prioritas, PIC, kategori), serta pemisahan tab **Aktif** dan **Arsip** lengkap dengan tombol *Urungkan* dan *Pulihkan*.
- **Surat Masuk + OCR Otomatis:** Unggah foto (`JPG`, `PNG`, `WebP`) atau `PDF` surat masuk, ekstraksi otomatis nomor surat, tanggal, pengirim, dan perihal menggunakan Google Drive API v3 (`ocrLanguage: 'id'`), deteksi nomor ganda, dan konversi otomatis menjadi tugas.
- **Tugas Rutin:** Jadwal harian, mingguan, dan bulanan tanpa duplikasi (`rutin_id + periode_rutin`), serta pengecekan penyelesaian bulanan yang otomatis reset setiap pergantian bulan.
- **Bukti Kerja Privat:** Unggah bukti foto (kompresi otomatis di browser) atau PDF maksimal 5 MB ke folder privat Google Drive.
- **Kalender Tenggat:** Strip tanggal 7 hari dengan indikator tugas dan timeline vertikal berdasarkan tenggat.
- **Laporan & Ekspor PDF A4:** Pratinjau laporan langsung per periode (harian, mingguan, bulanan, tahunan, atau rentang bebas) dan unduh PDF A4 berlatar putih hemat tinta lengkap dengan kop instansi.

---

## Teknologi yang Digunakan

- **Frontend:** HTML5, CSS3 (tema gelap *glassmorphism* & aksen emas metalik, *mobile-first*), JavaScript ES Modules tanpa *framework* dan tanpa *build step*.
- **API Proxy:** Cloudflare Pages Functions (`functions/api/[[path]].js`) dengan validasi origin, allowlist action, dan injeksi secret di sisi server.
- **Backend & Penyimpanan:** Google Apps Script (V8), Google Sheets (database), Google Drive (penyimpanan file privat & OCR v3).
- **Ekspor PDF:** `jsPDF` + `jspdf-autotable` (CDN versi terkunci).

---

## Cara Menjalankan di Lokal

### 1. Mode Demo (Tanpa Backend / Cepat)

Cukup sajikan folder `public/` menggunakan web server statis apa pun:

```bash
npx serve public
```

Buka URL yang muncul dengan menambahkan parameter `?demo=1` (contoh: `http://localhost:3000/?demo=1`), lalu klik **"Isi Otomatis Akun Demo"**.

### 2. Menjalankan Unit Test

```bash
node --test tests/stage1.test.mjs tests/stage4.test.mjs tests/stage6.test.mjs
```

### 3. Deploy Full-Stack (Produksi)

1. Salin `.env.example` menjadi `.env` (atau `.dev.vars` untuk Wrangler lokal) dan `apps-script/.clasp.json.example` menjadi `apps-script/.clasp.json` untuk konfigurasi lokal Anda.
2. **Google Apps Script:** Dorong file di `apps-script/` (`Code.gs`, `Setup.gs`, `appsscript.json`), jalankan fungsi `setup()` sekali untuk membuat sheet, folder Drive, trigger harian, dan `GAS_SECRET` di *Script Properties*, lalu deploy sebagai **Web app** (*Execute as: Me*, *Who has access: Anyone*).
3. **Cloudflare Pages:** Hubungkan repository dengan *Build output directory* `public` (tanpa *build command*), lalu atur secret `GAS_URL` dan `GAS_SECRET` di *Settings → Environment variables*.
4. **Keamanan:** Aktifkan **Cloudflare Access** pada domain produksi maupun `*.pages.dev` sebelum digunakan dengan data atau surat kantor asli.
