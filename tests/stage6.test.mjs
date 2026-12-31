import test from 'node:test';
import assert from 'node:assert/strict';
import { computePeriodRange, buildReportData } from '../public/js/report.js';

test('computePeriodRange: harian, mingguan, bulanan, tahunan, bebas', () => {
  assert.deepEqual(computePeriodRange('harian', '2025-05-15'), { startDate: '2025-05-15', endDate: '2025-05-15' });
  assert.deepEqual(computePeriodRange('bulanan', '2025-02-10'), { startDate: '2025-02-01', endDate: '2025-02-28' });
  assert.deepEqual(computePeriodRange('tahunan', '2025-05-15'), { startDate: '2025-01-01', endDate: '2025-12-31' });
  assert.deepEqual(computePeriodRange('bebas', '2025-05-15', '2025-05-20', '2025-05-10'), {
    startDate: '2025-05-10',
    endDate: '2025-05-20'
  });
});

test('buildReportData: menyertakan arsip dalam periode, mengecualikan selesai sebelum periode, dan menghitung terlambat', () => {
  const data = buildReportData({
    startDate: '2025-05-01',
    endDate: '2025-05-31',
    refToday: '2025-05-20',
    anggota: [{ id: 'a1', nama: 'Budi' }],
    surat: [{ id: 's1', nomor: '005/99/2025' }],
    bukti: [{ id: 'b1', tugas_id: 't1' }, { id: 'b2', tugas_id: 't1' }],
    tugas: [
      { id: 't1', judul: 'Selesai di Mei (Arsip)', status: 'Selesai', progres: 100, pic_id: 'a1', tenggat: '2025-05-10', dibuat_pada: '2025-04-28T00:00:00Z', selesai_pada: '2025-05-12T00:00:00Z', sumber: 'Surat', surat_id: 's1' },
      { id: 't2', judul: 'Selesai di April', status: 'Selesai', progres: 100, pic_id: 'a1', tenggat: '2025-04-20', dibuat_pada: '2025-04-01T00:00:00Z', selesai_pada: '2025-04-25T00:00:00Z', sumber: 'Manual' },
      { id: 't3', judul: 'Proses Terlambat', status: 'Proses', progres: 50, pic_id: 'a1', tenggat: '2025-05-15', dibuat_pada: '2025-05-02T00:00:00Z', sumber: 'Manual' },
      { id: 't4', judul: 'Dibuat Juni', status: 'Belum', progres: 0, pic_id: 'a1', tenggat: '2025-06-05', dibuat_pada: '2025-06-01T00:00:00Z', sumber: 'Manual' }
    ]
  });

  assert.equal(data.summary.total, 2);
  assert.equal(data.summary.selesai, 1);
  assert.equal(data.summary.proses, 1);
  assert.equal(data.summary.terlambat, 1);
  assert.equal(data.rows[0].sumber, 'Surat (005/99/2025)');
  assert.equal(data.rows[0].jumlahBukti, 2);
  assert.equal(data.rows[1].status, 'Proses (Terlambat)');
});

test('buildReportData: mendukung multi-PIC (comma-separated)', () => {
  const data = buildReportData({
    startDate: '2025-05-01',
    endDate: '2025-05-31',
    refToday: '2025-05-20',
    picId: 'a2',
    anggota: [{ id: 'a1', nama: 'Budi' }, { id: 'a2', nama: 'Siti' }],
    tugas: [
      { id: 't1', judul: 'Tugas Bersama', status: 'Proses', progres: 50, pic_id: 'a1,a2', tenggat: '2025-05-18', dibuat_pada: '2025-05-01T00:00:00Z' },
      { id: 't2', judul: 'Tugas Budi Saja', status: 'Belum', progres: 0, pic_id: 'a1', tenggat: '2025-05-18', dibuat_pada: '2025-05-01T00:00:00Z' }
    ]
  });

  assert.equal(data.summary.total, 1);
  assert.equal(data.rows[0].pic, 'Budi, Siti');
});
