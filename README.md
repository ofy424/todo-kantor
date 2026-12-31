# Todo Kantor

Aplikasi web *mobile-first* untuk mencatat pekerjaan tim, memantau tugas rutin dan tenggat, mengekstrak surat masuk dengan OCR, mengunggah bukti kerja, serta mencetak laporan PDF A4.

**Live Demo:** [ofy424.github.io/todo-kantor](https://ofy424.github.io/todo-kantor/)

![Tampilan utama Todo Kantor pada laptop dan ponsel dalam Mode Demo](docs/images/todo-kantor-hero.png)

## Daftar Isi

- [Mode Demo dan Kredensial](#mode-demo-dan-kredensial)
- [Fitur Aplikasi](#fitur-aplikasi)
- [Teknologi yang Dipakai](#teknologi-yang-dipakai)
- [Struktur Proyek](#struktur-proyek)
- [Cara Menjalankan dan Menguji di Lokal](#cara-menjalankan-dan-menguji-di-lokal)
- [Deploy Produksi](#deploy-produksi)
- [Keterbatasan yang Diketahui](#keterbatasan-yang-diketahui)
- [Lisensi](#lisensi)

## Mode Demo dan Kredensial

Halaman GitHub Pages berjalan dalam **Mode Demo Terisolasi** menggunakan data simulasi lokal di `localStorage` browser dan tidak terhubung ke Google Sheets, Google Drive, atau database produksi. Klik **"Isi Otomatis Akun Demo"** pada layar pilih nama, atau masuk menggunakan akun berikut:

| Keterangan | Nilai |
|---|---|
| Email / Username | `admin.demo@todokantor.local` |
| Nama Akun | `Admin Demo` |
| PIN Login (6 Angka) | `123456` |

## Fitur Aplikasi

### 1. Beranda dan Progres Tim

![Halaman Beranda Todo Kantor dengan ringkasan KPI harian, progres tugas, dan filter anggota](docs/images/todo-kantor-fitur-home.png)

Beranda menampilkan sapaan pengguna, ringkasan jumlah tugas hari ini, terlambat, dan selesai, serta persentase progres tugas dan tugas rutin bulanan. Pengguna dapat menyaring tampilan per anggota tim, menandai tugas selesai langsung dari kartu, dan berpindah akun menggunakan PIN 6 angka.

### 2. Manajemen Tugas, Tugas Rutin, dan Surat Masuk OCR

![Halaman Tugas Todo Kantor dengan filter status, kategori, dan daftar pekerjaan tim](docs/images/todo-kantor-fitur-tasks.png)

Menu **Tugas** mengelola pekerjaan aktif dan arsip (*soft delete*), penetapan multi-PIC, pencarian, serta filter status, prioritas, PIC, dan kategori. Dari menu yang sama, pengguna dapat menjalankan **Tugas Rutin** (harian, mingguan, bulanan) dengan pencegahan duplikasi per periode serta mengunggah foto atau PDF **Surat Masuk** untuk diekstrak nomor, tanggal, pengirim, dan perihalnya melalui Google Drive API v3 OCR pada mode produksi.

### 3. Kalender Tenggat

![Tampilan Kalender Todo Kantor pada ponsel dengan strip tanggal 7 hari](docs/images/todo-kantor-fitur-calendar.png)

Halaman **Kalender** menampilkan strip tujuh hari dengan penanda jumlah tugas pada tiap tanggal. Pengguna dapat memilih hari tertentu untuk meninjau daftar pekerjaan berdasarkan tenggatnya secara berurutan.

### 4. Laporan dan Ekspor PDF A4

![Halaman Laporan Todo Kantor dengan filter periode dan pratinjau cetak PDF A4](docs/images/todo-kantor-fitur-report.png)

Halaman **Laporan** menyusun rekap pekerjaan berdasarkan periode harian, mingguan, bulanan, tahunan, atau rentang tanggal pilihan. Hasilnya dapat langsung dilihat di layar dan diunduh sebagai dokumen PDF A4 berlatar putih menggunakan `jsPDF` dan `jspdf-autotable`.

## Teknologi yang Dipakai

- **Frontend:** HTML5, CSS3, JavaScript ES Modules (`public/js/` dan `public/js/views/`), `jsPDF` + `jspdf-autotable` (CDN)
- **API Proxy:** Cloudflare Pages Functions (`functions/api/[[path]].js`) dengan validasi origin, allowlist action, dan injeksi secret di server
- **Backend Produksi (Opsional):** Google Apps Script V8 (`apps-script/Code.gs`, `Setup.gs`), Google Sheets, dan Google Drive
- **Pengujian:** Node.js built-in test runner (`node --test`)

## Struktur Proyek

```text
.
├── .github/workflows/pages.yml   # Workflow deploy Mode Demo folder public/ ke GitHub Pages
├── apps-script/                  # Backend Google Apps Script (Code.gs, Setup.gs, appsscript.json)
├── docs/
│   ├── images/                   # Gambar showcase utama dan fitur (1600x900)
│   ├── screenshots/              # Screenshot sumber Mode Demo (1440x900 & 390x844)
│   └── templates/                # Template HTML & script render PNG
├── functions/api/[[path]].js     # Proxy Cloudflare Pages Functions ke Google Apps Script
├── public/                       # Frontend statis (index.html, css/, js/)
├── tests/                        # Unit test Node.js (stage1, stage4, stage6)
├── .env.example                  # Contoh variabel environment Cloudflare Pages / Wrangler
└── .gitignore
```

## Cara Menjalankan dan Menguji di Lokal

### 1. Menjalankan Mode Demo

1. Jalankan server statis pada folder `public/`:
   ```powershell
   npx serve public
   ```
   atau menggunakan Python:
   ```powershell
   python -m http.server 8080 -d public
   ```
2. Buka `http://localhost:8080/?demo=1` di browser, lalu klik **Isi Otomatis Akun Demo** dan **Masuk**.

### 2. Menjalankan Unit Test

Proyek ini menyediakan 11 unit test untuk proxy API, logika Apps Script (mocked), parser surat Indonesia, serta perhitungan periode laporan:

```powershell
node --test tests/stage1.test.mjs tests/stage4.test.mjs tests/stage6.test.mjs
```

## Deploy Produksi

1. Salin `.env.example` menjadi `.env` (atau `.dev.vars` untuk Wrangler lokal) dan `apps-script/.clasp.json.example` menjadi `apps-script/.clasp.json`.
2. Dorong folder `apps-script/` ke Google Apps Script, jalankan `setup()` sekali untuk membuat sheet, folder Drive, trigger harian, dan `GAS_SECRET`, lalu deploy sebagai **Web app** (*Execute as: Me*, *Who has access: Anyone*).
3. Deploy folder `public` dan `functions/` ke Cloudflare Pages, lalu isi environment variables `GAS_URL`, `GAS_SECRET`, `ALLOWED_ORIGINS`, dan `DEMO_MODE=false`. Aktifkan Cloudflare Access sebelum dipakai untuk data kantor asli.

## Keterbatasan yang Diketahui

- **Fitur unggah bukti kerja dan OCR Drive asli hanya aktif di mode produksi:** Mode Demo berjalan lokal di `localStorage` tanpa koneksi Google Drive atau Google Apps Script.
- **Pengujian berbasis mock:** Seluruh 11 unit test menguji fungsi JavaScript dan simulasi konteks Apps Script/Cloudflare secara lokal, bukan end-to-end browser terhadap backend Google produksi.
- **Ketergantungan CDN PDF dan font:** `jsPDF`, `jspdf-autotable`, dan Google Fonts dimuat dari CDN eksternal saat online.

## Lisensi

Repository ini tidak menggunakan lisensi open-source (hak cipta dilindungi pemilik). Kode dan aset disediakan sebagai portofolio publik untuk keperluan peninjauan karya, bukan untuk disalin atau didistribusikan ulang tanpa izin.
