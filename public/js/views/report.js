/**
 * Halaman Laporan: filter periode & anggota, pratinjau langsung, dan unduh PDF A4.
 */

import {
  state,
  el,
  getActiveMembers,
  getMemberById,
  todayStr,
  formatTanggalId
} from '../state.js';
import { createIcon } from '../icons.js';
import { computePeriodRange, buildReportData, exportReportPdf } from '../report.js';

const reportState = {
  mode: 'bulanan', // harian | mingguan | bulanan | tahunan | bebas
  baseDate: '',
  customStart: '',
  customEnd: '',
  picId: ''
};

export function renderReport(container, { showToast }) {
  const today = todayStr();
  if (!reportState.baseDate) reportState.baseDate = today;
  if (!reportState.customStart) reportState.customStart = today;
  if (!reportState.customEnd) reportState.customEnd = today;

  const members = getActiveMembers();
  const idSuffix = Date.now();

  const header = el('div', { className: 'page-head' },
    el('div', {},
      el('h1', { className: 'hero-title', style: 'font-size:1.6rem;', text: 'Laporan Tugas' }),
      el('p', { className: 'hero-subtitle', text: 'Pratinjau langsung sesuai data PDF A4.' })
    )
  );

  const modeSelect = el('select', { id: `rep-mode-${idSuffix}`, className: 'select' },
    [
      { v: 'harian', l: 'Harian' },
      { v: 'mingguan', l: 'Mingguan' },
      { v: 'bulanan', l: 'Bulanan' },
      { v: 'tahunan', l: 'Tahunan' },
      { v: 'bebas', l: 'Rentang Bebas' }
    ].map((o) => el('option', { value: o.v, text: o.l, selected: reportState.mode === o.v }))
  );

  const picSelect = el('select', { id: `rep-pic-${idSuffix}`, className: 'select' },
    el('option', { value: '', text: 'Semua Anggota' }),
    members.map((m) => el('option', { value: m.id, text: m.nama, selected: reportState.picId === m.id }))
  );

  const baseDateInput = el('input', { id: `rep-base-${idSuffix}`, type: 'date', className: 'input', value: reportState.baseDate });
  const startInput = el('input', { id: `rep-start-${idSuffix}`, type: 'date', className: 'input', value: reportState.customStart });
  const endInput = el('input', { id: `rep-end-${idSuffix}`, type: 'date', className: 'input', value: reportState.customEnd });

  const dateControls = reportState.mode === 'bebas'
    ? el('div', { className: 'filter-grid', style: 'grid-template-columns:repeat(2,minmax(0,1fr));' },
      el('div', { className: 'field' }, el('label', { className: 'field-label', for: startInput.id, text: 'Dari Tanggal' }), startInput),
      el('div', { className: 'field' }, el('label', { className: 'field-label', for: endInput.id, text: 'Sampai Tanggal' }), endInput)
    )
    : el('div', { className: 'field' },
      el('label', { className: 'field-label', for: baseDateInput.id, text: 'Tanggal Acuan' }),
      baseDateInput
    );

  modeSelect.addEventListener('change', () => {
    reportState.mode = modeSelect.value;
    renderReport(container, { showToast });
  });
  picSelect.addEventListener('change', () => {
    reportState.picId = picSelect.value;
    renderReport(container, { showToast });
  });
  baseDateInput.addEventListener('change', () => {
    reportState.baseDate = baseDateInput.value || today;
    renderReport(container, { showToast });
  });
  startInput.addEventListener('change', () => {
    reportState.customStart = startInput.value || today;
    renderReport(container, { showToast });
  });
  endInput.addEventListener('change', () => {
    reportState.customEnd = endInput.value || today;
    renderReport(container, { showToast });
  });

  const { startDate, endDate } = computePeriodRange(
    reportState.mode,
    reportState.baseDate,
    reportState.customStart,
    reportState.customEnd
  );

  const reportData = buildReportData({
    tugas: state.tugas,
    surat: state.surat,
    anggota: state.anggota,
    bukti: state.bukti,
    startDate,
    endDate,
    picId: reportState.picId,
    refToday: today
  });

  const periodLabel = startDate === endDate
    ? formatTanggalId(startDate)
    : `${formatTanggalId(startDate)} – ${formatTanggalId(endDate)}`;
  const picLabel = reportState.picId ? (getMemberById(reportState.picId)?.nama || '-') : 'Semua Anggota';

  const downloadBtn = el('button', {
    type: 'button',
    className: 'btn btn-primary',
    onClick: async () => {
      downloadBtn.disabled = true;
      try {
        await exportReportPdf({
          kopInstansi: state.pengaturan.kop_instansi,
          periodLabel,
          picLabel,
          reportData
        });
        showToast('PDF laporan berhasil diunduh', 'success');
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        downloadBtn.disabled = false;
      }
    }
  }, createIcon('download'), 'Unduh PDF A4');

  const controlsCard = el('section', { className: 'card', style: 'display:flex;flex-direction:column;gap:12px;margin-bottom:20px;' },
    el('div', { className: 'filter-grid', style: 'grid-template-columns:repeat(2,minmax(0,1fr));' },
      el('div', { className: 'field' }, el('label', { className: 'field-label', for: modeSelect.id, text: 'Periode' }), modeSelect),
      el('div', { className: 'field' }, el('label', { className: 'field-label', for: picSelect.id, text: 'Anggota' }), picSelect)
    ),
    dateControls,
    downloadBtn
  );

  // Pratinjau kertas putih hemat tinta sesuai PDF
  const s = reportData.summary;
  const kopLines = String(state.pengaturan.kop_instansi || 'LAPORAN TUGAS KANTOR').split(/\r?\n/).filter(Boolean);

  const previewTable = el('div', { className: 'table-scroll', tabindex: '0', role: 'region', 'aria-label': 'Tabel pratinjau laporan' },
    el('table', { className: 'report-table' },
      el('thead', {},
        el('tr', {},
          ['No', 'Tugas', 'Sumber / No. Surat', 'PIC', 'Tenggat', 'Status', 'Progres', 'Bukti'].map((h) => el('th', { text: h }))
        )
      ),
      el('tbody', {},
        reportData.rows.length > 0
          ? reportData.rows.map((r) =>
            el('tr', {},
              el('td', { text: String(r.no) }),
              el('td', { text: r.judul }),
              el('td', { text: r.sumber }),
              el('td', { text: r.pic }),
              el('td', { text: formatTanggalId(r.tenggat) }),
              el('td', { text: r.status }),
              el('td', { text: r.progres }),
              el('td', { text: String(r.jumlahBukti) })
            )
          )
          : el('tr', {}, el('td', { colSpan: '8', style: 'text-align:center;', text: 'Tidak ada tugas pada periode ini.' }))
      )
    )
  );

  const previewSheet = el('section', { className: 'report-sheet' },
    el('div', { className: 'report-kop' },
      kopLines.map((line, i) => el(i === 0 ? 'strong' : 'div', { text: line }))
    ),
    el('h2', { className: 'report-heading', text: 'LAPORAN PELAKSANAAN TUGAS' }),
    el('p', { className: 'report-meta', text: `Periode: ${periodLabel} • Anggota: ${picLabel}` }),
    el('div', { className: 'report-summary' },
      el('span', { text: `Total: ${s.total}` }),
      el('span', { text: `Selesai: ${s.selesai}` }),
      el('span', { text: `Proses: ${s.proses}` }),
      el('span', { text: `Belum: ${s.belum}` }),
      el('span', { text: `Terlambat: ${s.terlambat}` })
    ),
    previewTable
  );

  container.replaceChildren(header, controlsCard, previewSheet);
}
