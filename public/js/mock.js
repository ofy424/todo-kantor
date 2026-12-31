/**
 * Data contoh (mock) terisolasi untuk mode demo publik / uji lokal.
 * Tidak terhubung ke database produksi (Google Sheets / Drive).
 */

export const DEMO_ADMIN_ACCOUNT = {
  id: 'ang-demo-admin',
  email: 'admin.demo@todokantor.local',
  nama: 'Admin Demo',
  jabatan: 'Administrator (Demo)',
  pin: '123456'
};

function offsetDate(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function createInitialMockData() {
  const today = offsetDate(0);
  const yesterday = offsetDate(-1);
  const tomorrow = offsetDate(1);
  const nextWeek = offsetDate(4);
  const nowIso = new Date().toISOString();

  return {
    anggota: [
      { id: DEMO_ADMIN_ACCOUNT.id, nama: DEMO_ADMIN_ACCOUNT.nama, jabatan: DEMO_ADMIN_ACCOUNT.jabatan, aktif: true, has_pin: true },
      { id: 'ang-1', nama: 'Budi Santoso', jabatan: 'Kepala Subbagian', aktif: true, has_pin: true },
      { id: 'ang-2', nama: 'Siti Rahmawati', jabatan: 'Analis Kebijakan', aktif: true, has_pin: true },
      { id: 'ang-3', nama: 'Andi Wijaya', jabatan: 'Staf Administrasi', aktif: true, has_pin: true },
      { id: 'ang-4', nama: 'Dewi Lestari', jabatan: 'Arsiparis', aktif: true, has_pin: true }
    ],
    tugas: [
      {
        id: 'tgs-1',
        judul: 'Rekapitulasi Surat Masuk Mingguan',
        deskripsi: 'Pastikan seluruh surat masuk pekan ini sudah tercatat nomor dan disposisinya.',
        kategori: 'Administrasi',
        prioritas: 'Tinggi',
        pic_id: 'ang-1',
        tenggat: today,
        status: 'Proses',
        progres: 80,
        sumber: 'Manual',
        surat_id: '',
        rutin_id: '',
        periode_rutin: '',
        dibuat_pada: nowIso,
        diubah_pada: nowIso,
        selesai_pada: '',
        dihapus: false
      },
      {
        id: 'tgs-2',
        judul: 'Rapat Koordinasi Penyerapan Anggaran',
        deskripsi: 'Menindaklanjuti undangan rapat koordinasi triwulan.',
        kategori: 'Surat Masuk',
        prioritas: 'Tinggi',
        pic_id: 'ang-2',
        tenggat: yesterday,
        status: 'Proses',
        progres: 50,
        sumber: 'Surat',
        surat_id: 'srt-1',
        rutin_id: '',
        periode_rutin: '',
        dibuat_pada: nowIso,
        diubah_pada: nowIso,
        selesai_pada: '',
        dihapus: false
      },
      {
        id: 'tgs-3',
        judul: 'Pengecekan Agenda Harian Pimpinan',
        deskripsi: 'Tugas rutin harian setiap pagi.',
        kategori: 'Rutin',
        prioritas: 'Sedang',
        pic_id: 'ang-3',
        tenggat: today,
        status: 'Belum',
        progres: 0,
        sumber: 'Rutin',
        surat_id: '',
        rutin_id: 'rtn-1',
        periode_rutin: today,
        dibuat_pada: nowIso,
        diubah_pada: nowIso,
        selesai_pada: '',
        dihapus: false
      },
      {
        id: 'tgs-4',
        judul: 'Digitalisasi Berkas Arsip Bulan Lalu',
        deskripsi: 'Scan dan unggah bukti arsip ke folder Drive.',
        kategori: 'Kearsipan',
        prioritas: 'Rendah',
        pic_id: 'ang-4',
        tenggat: tomorrow,
        status: 'Selesai',
        progres: 100,
        sumber: 'Manual',
        surat_id: '',
        rutin_id: '',
        periode_rutin: '',
        dibuat_pada: nowIso,
        diubah_pada: nowIso,
        selesai_pada: nowIso,
        dihapus: false
      },
      {
        id: 'tgs-5',
        judul: 'Penyusunan Draft Laporan Bulanan',
        deskripsi: 'Kumpulkan capaian kinerja dari masing-masing anggota.',
        kategori: 'Pelaporan',
        prioritas: 'Sedang',
        pic_id: 'ang-1',
        tenggat: nextWeek,
        status: 'Proses',
        progres: 40,
        sumber: 'Manual',
        surat_id: '',
        rutin_id: '',
        periode_rutin: '',
        dibuat_pada: nowIso,
        diubah_pada: nowIso,
        selesai_pada: '',
        dihapus: false
      }
    ],
    surat: [
      {
        id: 'srt-1',
        nomor: '005/142/Setda/2025',
        tgl_surat: yesterday,
        tgl_terima: today,
        pengirim: 'Sekretariat Daerah',
        perihal: 'Rapat Koordinasi Penyerapan Anggaran',
        file_id: ''
      }
    ],
    rutin: [
      {
        id: 'rtn-1',
        judul: 'Pengecekan Agenda Harian Pimpinan',
        frekuensi: 'harian',
        hari_atau_tanggal: '',
        pic_id: 'ang-3',
        prioritas: 'Sedang',
        aktif: true
      }
    ],
    bukti: [],
    pengaturan: {
      kop_instansi: 'INSTANSI PEMERINTAH\nBAGIAN UMUM DAN KEPEGAWAIAN\nJl. Merdeka No. 10, Jakarta',
      zona_waktu: 'Asia/Jakarta'
    }
  };
}
