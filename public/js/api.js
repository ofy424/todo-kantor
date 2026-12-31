/**
 * API Client — hanya memanggil /api/* atau menggunakan mode data contoh (mock) untuk uji lokal.
 */

import { createInitialMockData, DEMO_ADMIN_ACCOUNT } from './mock.js';

const MOCK_STORAGE_KEY = 'todo_kantor_mock_mode';
const MOCK_DATA_KEY = 'todo_kantor_mock_data';

let memoryMockDb = null;

export function isMockMode() {
  if (typeof window === 'undefined') return false;
  if (window.DEMO_MODE === true) return true;
  if (window.location.hostname.endsWith('github.io')) return true;
  const params = new URLSearchParams(window.location.search);
  if (params.get('mock') === '1' || params.get('demo') === '1') return true;
  if (params.get('mock') === '0' || params.get('demo') === '0') return false;
  return localStorage.getItem(MOCK_STORAGE_KEY) === '1';
}

export function setMockMode(enabled) {
  localStorage.setItem(MOCK_STORAGE_KEY, enabled ? '1' : '0');
  if (!enabled) memoryMockDb = null;
}

function getMockDb() {
  if (memoryMockDb) return memoryMockDb;
  try {
    const saved = localStorage.getItem(MOCK_DATA_KEY);
    if (saved) {
      memoryMockDb = JSON.parse(saved);
      return memoryMockDb;
    }
  } catch {
    // Abaikan data rusak
  }
  memoryMockDb = createInitialMockData();
  saveMockDb();
  return memoryMockDb;
}

function saveMockDb() {
  try {
    localStorage.setItem(MOCK_DATA_KEY, JSON.stringify(memoryMockDb));
  } catch {
    // Abaikan kuota penuh
  }
}

export function resetMockDb() {
  memoryMockDb = createInitialMockData();
  saveMockDb();
  return memoryMockDb;
}

function mockCall(action, data = {}) {
  const db = getMockDb();
  const now = new Date().toISOString();

  switch (action) {
    case 'getAllData':
      return structuredClone({
        anggota: db.anggota,
        tugas: db.tugas.filter((t) => !t.dihapus),
        surat: db.surat,
        rutin: db.rutin,
        bukti: db.bukti,
        pengaturan: db.pengaturan
      });

    case 'saveTugas': {
      const id = data.id || 'tgs-' + Date.now();
      const idx = db.tugas.findIndex((t) => t.id === id);
      const existing = idx >= 0 ? db.tugas[idx] : null;
      const status = data.status || 'Belum';
      const progres = status === 'Selesai' ? 100 : Math.max(0, Math.min(100, Number(data.progres || 0)));
      const selesai_pada = status === 'Selesai' ? (existing?.selesai_pada || now) : '';
      const record = {
        id,
        judul: String(data.judul || '').trim(),
        deskripsi: String(data.deskripsi || ''),
        kategori: String(data.kategori || ''),
        prioritas: data.prioritas || 'Sedang',
        pic_id: String(data.pic_id || ''),
        tenggat: String(data.tenggat || ''),
        status,
        progres,
        sumber: data.sumber || existing?.sumber || 'Manual',
        surat_id: data.surat_id ?? existing?.surat_id ?? '',
        rutin_id: data.rutin_id ?? existing?.rutin_id ?? '',
        periode_rutin: data.periode_rutin ?? existing?.periode_rutin ?? '',
        dibuat_pada: existing?.dibuat_pada || now,
        diubah_pada: now,
        selesai_pada,
        dihapus: false
      };
      if (idx >= 0) db.tugas[idx] = record;
      else db.tugas.push(record);
      saveMockDb();
      return structuredClone(record);
    }

    case 'deleteTugas': {
      const item = db.tugas.find((t) => t.id === data.id);
      if (item) {
        item.dihapus = true;
        item.diubah_pada = now;
        saveMockDb();
      }
      return { id: data.id, dihapus: true };
    }

    case 'saveAnggota': {
      const id = data.id || 'ang-' + Date.now();
      const idx = db.anggota.findIndex((a) => a.id === id);
      const pin = String(data.pin || '').trim();
      if (idx < 0 && !/^\d{6}$/.test(pin)) {
        throw new Error('PIN harus berupa 6 angka');
      }
      db.mockPins = db.mockPins || {};
      if (pin) {
        if (!/^\d{6}$/.test(pin)) throw new Error('PIN harus berupa 6 angka');
        db.mockPins[id] = pin;
      }
      const record = {
        id,
        nama: String(data.nama || '').trim(),
        jabatan: String(data.jabatan || '').trim(),
        aktif: data.aktif !== false,
        has_pin: true
      };
      if (idx >= 0) db.anggota[idx] = record;
      else db.anggota.push(record);
      saveMockDb();
      return structuredClone(record);
    }

    case 'loginAnggota': {
      const id = String(data.id || '').trim();
      const pin = String(data.pin || '').trim();
      if (!/^\d{6}$/.test(pin)) throw new Error('PIN harus berupa 6 angka');
      const member = db.anggota.find((a) => a.id === id);
      if (!member) throw new Error('Anggota tidak ditemukan');
      const expected = db.mockPins?.[id] || DEMO_ADMIN_ACCOUNT.pin;
      if (pin !== expected) throw new Error('PIN salah');
      return { member: structuredClone(member) };
    }

    case 'savePengaturan': {
      if (data.kunci) {
        db.pengaturan[data.kunci] = data.nilai ?? '';
        saveMockDb();
      }
      return { kunci: data.kunci, nilai: data.nilai };
    }

    case 'uploadBukti': {
      const fileId = 'file-' + Date.now();
      db.mockFiles = db.mockFiles || {};
      db.mockFiles[fileId] = {
        file_id: fileId,
        nama_file: data.nama_file || 'bukti',
        mime_type: data.mime_type || 'image/jpeg',
        base64: String(data.file_base64 || '').replace(/^data:[^;]+;base64,/, '')
      };
      const record = {
        id: 'bkt-' + Date.now(),
        tugas_id: data.tugas_id,
        file_id: fileId,
        nama_file: data.nama_file || 'bukti',
        tipe: data.mime_type || 'image/jpeg',
        diunggah_oleh: data.diunggah_oleh || '',
        waktu: now
      };
      db.bukti.push(record);
      saveMockDb();
      return structuredClone(record);
    }

    case 'getFile': {
      const file = db.mockFiles?.[data.file_id];
      if (!file) throw new Error('File tidak ditemukan di Mode Demo');
      return structuredClone(file);
    }

    case 'ocrSurat': {
      const name = String(data.nama_file || '').toLowerCase();
      if (name.includes('gagal')) {
        throw new Error('Simulasi OCR gagal: silakan isi kolom secara manual.');
      }
      const nomor = name.includes('duplikat') ? (db.surat[0]?.nomor || '005/142/Setda/2025') : '005/289/Bappeda/2025';
      const duplicateWarning = db.surat.some(
        (s) => String(s.nomor || '').toLowerCase().replace(/\s+/g, '') === nomor.toLowerCase().replace(/\s+/g, '')
      );
      return {
        nomor,
        tgl_surat: new Date().toISOString().slice(0, 10),
        pengirim: 'Badan Perencanaan Pembangunan Daerah',
        perihal: 'Undangan Rapat Evaluasi Program Kerja',
        duplicateWarning
      };
    }

    case 'saveSurat': {
      const perihal = String(data.perihal || '').trim();
      if (!perihal) throw new Error('Perihal surat wajib diisi');
      let fileId = data.file_id || '';
      if (!fileId && data.file_base64) {
        fileId = 'file-srt-' + Date.now();
        db.mockFiles = db.mockFiles || {};
        db.mockFiles[fileId] = {
          file_id: fileId,
          nama_file: data.nama_file || 'surat',
          mime_type: data.mime_type || 'application/pdf',
          base64: String(data.file_base64 || '').replace(/^data:[^;]+;base64,/, '')
        };
      }
      const suratRecord = {
        id: 'srt-' + Date.now(),
        nomor: String(data.nomor || '').trim(),
        tgl_surat: String(data.tgl_surat || ''),
        tgl_terima: String(data.tgl_terima || now.slice(0, 10)),
        pengirim: String(data.pengirim || '').trim(),
        perihal,
        file_id: fileId
      };
      db.surat.push(suratRecord);
      const tugasRecord = mockCall('saveTugas', {
        judul: perihal,
        deskripsi: (suratRecord.nomor ? `No. Surat: ${suratRecord.nomor}\n` : '') + (suratRecord.pengirim ? `Pengirim: ${suratRecord.pengirim}` : ''),
        kategori: 'Surat Masuk',
        prioritas: data.prioritas || 'Sedang',
        pic_id: data.pic_id || '',
        tenggat: data.tenggat || '',
        status: 'Belum',
        progres: 0,
        sumber: 'Surat',
        surat_id: suratRecord.id
      });
      return { surat: structuredClone(suratRecord), tugas: tugasRecord };
    }

    case 'saveRutin': {
      const id = data.id || 'rtn-' + Date.now();
      const idx = db.rutin.findIndex((r) => r.id === id);
      const record = {
        id,
        judul: String(data.judul || '').trim(),
        frekuensi: String(data.frekuensi || 'harian').toLowerCase(),
        hari_atau_tanggal: String(data.hari_atau_tanggal || ''),
        pic_id: String(data.pic_id || ''),
        prioritas: data.prioritas || 'Sedang',
        aktif: data.aktif !== false
      };
      if (idx >= 0) db.rutin[idx] = record;
      else db.rutin.push(record);
      saveMockDb();
      return structuredClone(record);
    }

    case 'deleteRutin': {
      const item = db.rutin.find((r) => r.id === data.id);
      if (item) {
        item.aktif = false;
        saveMockDb();
      }
      return { id: data.id, aktif: false };
    }

    case 'runDailyRoutineTasks': {
      const today = new Date().toISOString().slice(0, 10);
      const created = [];
      for (const r of db.rutin) {
        if (!r.aktif) continue;
        const periode = today;
        const exists = db.tugas.some((t) => !t.dihapus && t.rutin_id === r.id && t.periode_rutin === periode);
        if (exists) continue;
        if (r.frekuensi === 'harian') {
          created.push(mockCall('saveTugas', {
            judul: r.judul,
            kategori: 'Rutin',
            prioritas: r.prioritas || 'Sedang',
            pic_id: r.pic_id || '',
            tenggat: today,
            status: 'Belum',
            progres: 0,
            sumber: 'Rutin',
            rutin_id: r.id,
            periode_rutin: periode
          }));
        }
      }
      return { date: today, createdCount: created.length, created };
    }

    default:
      throw new Error(`Action "${action}" belum tersedia di mode mock tahap ini`);
  }
}

export async function apiCall(action, data = {}) {
  if (isMockMode()) {
    await new Promise((r) => setTimeout(r, 120));
    return mockCall(action, data);
  }

  let res;
  try {
    res = await fetch(`/api/${encodeURIComponent(action)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, data })
    });
  } catch (err) {
    throw new Error('Tidak dapat terhubung ke server API (/api). Aktifkan Mode Demo di pengaturan untuk uji lokal.');
  }

  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error('Respon server tidak valid (bukan JSON).');
  }

  if (!res.ok || !json.ok) {
    throw new Error(json.error || `Gagal menjalankan ${action}`);
  }
  return json.data;
}
