/**
 * Logika perhitungan laporan & generator PDF A4 (jsPDF + jspdf-autotable versi dikunci).
 * Pratinjau dan PDF memakai fungsi buildReportData() yang sama agar angkanya selalu identik.
 */

const JSPDF_URL = 'https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js';
const AUTOTABLE_URL = 'https://cdn.jsdelivr.net/npm/jspdf-autotable@3.8.4/dist/jspdf.plugin.autotable.min.js';

function loadScriptOnce(src) {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) {
      resolve();
      return;
    }
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error(`Gagal memuat library PDF: ${src}`));
    document.head.appendChild(s);
  });
}

export function computePeriodRange(mode, baseDateStr, customStart, customEnd) {
  const ref = baseDateStr || new Date().toISOString().slice(0, 10);
  const [y, m, d] = ref.split('-').map(Number);

  if (mode === 'harian') {
    return { startDate: ref, endDate: ref };
  }
  if (mode === 'mingguan') {
    const dt = new Date(Date.UTC(y, m - 1, d));
    const day = dt.getUTCDay(); // 0=Min..6=Sab
    const diffToMon = day === 0 ? -6 : 1 - day;
    const mon = new Date(dt);
    mon.setUTCDate(dt.getUTCDate() + diffToMon);
    const sun = new Date(mon);
    sun.setUTCDate(mon.getUTCDate() + 6);
    return {
      startDate: mon.toISOString().slice(0, 10),
      endDate: sun.toISOString().slice(0, 10)
    };
  }
  if (mode === 'bulanan') {
    const first = new Date(Date.UTC(y, m - 1, 1)).toISOString().slice(0, 10);
    const last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
    return { startDate: first, endDate: last };
  }
  if (mode === 'tahunan') {
    return { startDate: `${y}-01-01`, endDate: `${y}-12-31` };
  }
  // rentang bebas
  const s = customStart || ref;
  const e = customEnd || s;
  return s <= e ? { startDate: s, endDate: e } : { startDate: e, endDate: s };
}

/**
 * Menghitung baris dan ringkasan laporan sesuai PRD §4 & §5.
 */
export function buildReportData({
  tugas = [],
  surat = [],
  anggota = [],
  bukti = [],
  startDate,
  endDate,
  picId = '',
  refToday = new Date().toISOString().slice(0, 10)
}) {
  const memberMap = new Map(anggota.map((a) => [a.id, a]));
  const suratMap = new Map(surat.map((s) => [s.id, s]));
  const buktiCountMap = new Map();
  for (const b of bukti) {
    buktiCountMap.set(b.tugas_id, (buktiCountMap.get(b.tugas_id) || 0) + 1);
  }

  const filtered = tugas.filter((t) => {
    if (t.dihapus === true || t.dihapus === 'true') return false;
    const pics = String(t.pic_id || '').split(',').map((s) => s.trim()).filter(Boolean);
    if (picId && !pics.includes(picId)) return false;

    const createdDate = String(t.dibuat_pada || t.tenggat || '').slice(0, 10);
    const doneDate = String(t.selesai_pada || '').slice(0, 10);

    if (createdDate && createdDate > endDate) return false;
    // Tugas sudah selesai sebelum awal periode tidak masuk
    if (t.status === 'Selesai' && doneDate && doneDate < startDate) return false;
    return true;
  });

  const summary = {
    total: filtered.length,
    selesai: 0,
    proses: 0,
    belum: 0,
    terlambat: 0
  };

  const rows = filtered.map((t, index) => {
    const isLate =
      Boolean(t.tenggat) &&
      t.status !== 'Selesai' &&
      t.status !== 'Batal' &&
      String(t.tenggat).slice(0, 10) < refToday;

    if (t.status === 'Selesai') summary.selesai += 1;
    else if (t.status === 'Proses') summary.proses += 1;
    else if (t.status === 'Belum') summary.belum += 1;
    if (isLate) summary.terlambat += 1;

    const srt = t.surat_id ? suratMap.get(t.surat_id) : null;
    const sumberLabel = t.sumber === 'Surat' && srt?.nomor
      ? `Surat (${srt.nomor})`
      : (t.sumber || 'Manual');

    const picNames = String(t.pic_id || '')
      .split(',')
      .map((id) => memberMap.get(id.trim())?.nama)
      .filter(Boolean);
    return {
      no: index + 1,
      judul: t.judul || '-',
      sumber: sumberLabel,
      pic: picNames.length > 0 ? picNames.join(', ') : '-',
      tenggat: t.tenggat ? String(t.tenggat).slice(0, 10) : '-',
      status: isLate ? `${t.status} (Terlambat)` : (t.status || 'Belum'),
      progres: `${Number(t.progres || 0)}%`,
      jumlahBukti: buktiCountMap.get(t.id) || 0
    };
  });

  return { startDate, endDate, summary, rows };
}

export async function exportReportPdf({ kopInstansi, periodLabel, picLabel, reportData }) {
  await loadScriptOnce(JSPDF_URL);
  await loadScriptOnce(AUTOTABLE_URL);

  const jsPDF = window.jspdf?.jsPDF;
  if (!jsPDF) throw new Error('Library jsPDF tidak tersedia');

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  let y = 16;

  // Kop Instansi (latar putih, teks hitam agar hemat tinta)
  const kopLines = String(kopInstansi || 'LAPORAN TUGAS KANTOR')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  doc.setTextColor(15, 15, 15);
  kopLines.forEach((line, idx) => {
    doc.setFont('helvetica', idx === 0 ? 'bold' : 'normal');
    doc.setFontSize(idx === 0 ? 13 : 10);
    doc.text(line, pageWidth / 2, y, { align: 'center' });
    y += idx === 0 ? 5.5 : 4.5;
  });

  y += 2;
  doc.setDrawColor(40, 40, 40);
  doc.setLineWidth(0.5);
  doc.line(14, y, pageWidth - 14, y);
  y += 8;

  // Judul & Periode
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('LAPORAN PELAKSANAAN TUGAS', pageWidth / 2, y, { align: 'center' });
  y += 5.5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`Periode: ${periodLabel}   |   Anggota: ${picLabel}`, pageWidth / 2, y, { align: 'center' });
  y += 8;

  // Ringkasan
  const s = reportData.summary;
  doc.setFontSize(9.5);
  doc.text(
    `Total: ${s.total}   |   Selesai: ${s.selesai}   |   Proses: ${s.proses}   |   Belum: ${s.belum}   |   Terlambat: ${s.terlambat}`,
    14,
    y
  );
  y += 5;

  // Tabel utama
  doc.autoTable({
    startY: y,
    head: [['No', 'Tugas', 'Sumber / No. Surat', 'PIC', 'Tenggat', 'Status', 'Progres', 'Bukti']],
    body: reportData.rows.map((r) => [
      r.no,
      r.judul,
      r.sumber,
      r.pic,
      r.tenggat,
      r.status,
      r.progres,
      r.jumlahBukti
    ]),
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      textColor: [20, 20, 20],
      lineColor: [180, 180, 180],
      lineWidth: 0.2,
      cellPadding: 2.5
    },
    headStyles: {
      fillColor: [240, 240, 240],
      textColor: [10, 10, 10],
      fontStyle: 'bold'
    },
    columnStyles: {
      0: { cellWidth: 9, halign: 'center' },
      6: { cellWidth: 16, halign: 'right' },
      7: { cellWidth: 13, halign: 'center' }
    },
    margin: { left: 14, right: 14, bottom: 18 },
    didDrawPage: () => {
      const pageCount = doc.internal.getNumberOfPages();
      const currentPage = doc.internal.getCurrentPageInfo().pageNumber;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(90, 90, 90);
      doc.text(
        `Halaman ${currentPage} dari ${pageCount}`,
        pageWidth - 14,
        doc.internal.pageSize.getHeight() - 10,
        { align: 'right' }
      );
    }
  });

  doc.save(`laporan-tugas-${reportData.startDate}-sd-${reportData.endDate}.pdf`);
}
