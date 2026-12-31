/**
 * Modal Kelola Tugas Rutin (Harian, Mingguan, Bulanan) dan sinkronisasi harian.
 */

import { state, el, getActiveMembers, formatPicNames, createMultiPicPicker } from '../state.js';
import { createIcon } from '../icons.js';
import { apiCall } from '../api.js';

const HARI_OPTIONS = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];

export function buildRutinPanelNode({ openDialog, closeDialog, showToast, onChanged, onRefresh }) {
  const members = getActiveMembers();
  const idSuffix = Date.now();

  const judulInput = el('input', {
    id: `r-judul-${idSuffix}`,
    name: 'judul',
    className: 'input',
    type: 'text',
    required: true,
    placeholder: 'Contoh: Rekap absensi harian'
  });

  const freqSelect = el('select', { id: `r-freq-${idSuffix}`, name: 'frekuensi', className: 'select' },
    [
      { v: 'harian', l: 'Harian' },
      { v: 'mingguan', l: 'Mingguan' },
      { v: 'bulanan', l: 'Bulanan' }
    ].map((o) => el('option', { value: o.v, text: o.l }))
  );

  const daySelect = el('select', { id: `r-day-${idSuffix}`, name: 'hari', className: 'select' },
    HARI_OPTIONS.map((h) => el('option', { value: h, text: h }))
  );

  const dateInput = el('input', {
    id: `r-date-${idSuffix}`,
    name: 'tanggal',
    className: 'input',
    type: 'number',
    min: '1',
    max: '31',
    value: '1'
  });

  const scheduleWrap = el('div', { className: 'field hidden' });

  function updateScheduleControl() {
    const f = freqSelect.value;
    if (f === 'harian') {
      scheduleWrap.classList.add('hidden');
      scheduleWrap.replaceChildren();
    } else if (f === 'mingguan') {
      scheduleWrap.classList.remove('hidden');
      scheduleWrap.replaceChildren(
        el('label', { className: 'field-label', for: daySelect.id, text: 'Pilih Hari' }),
        daySelect
      );
    } else {
      scheduleWrap.classList.remove('hidden');
      scheduleWrap.replaceChildren(
        el('label', { className: 'field-label', for: dateInput.id, text: 'Tanggal (1–31, jika tidak ada pakai hari terakhir bulan)' }),
        dateInput
      );
    }
  }
  freqSelect.addEventListener('change', updateScheduleControl);

  const picPicker = createMultiPicPicker({
    members,
    selectedPicStr: state.currentUserId
  });

  const prioSelect = el('select', { id: `r-prio-${idSuffix}`, name: 'prioritas', className: 'select' },
    ['Tinggi', 'Sedang', 'Rendah'].map((p) => el('option', { value: p, text: p, selected: p === 'Sedang' }))
  );

  const saveBtn = el('button', { type: 'submit', className: 'btn btn-primary', text: 'Tambah Tugas Rutin' });

  const form = el('form', {
    style: 'display:flex;flex-direction:column;gap:12px;',
    onSubmit: async (e) => {
      e.preventDefault();
      if (!judulInput.value.trim()) {
        judulInput.focus();
        return;
      }
      saveBtn.disabled = true;
      try {
        const hariAtauTgl = freqSelect.value === 'mingguan'
          ? daySelect.value
          : freqSelect.value === 'bulanan'
            ? String(Math.max(1, Math.min(31, Number(dateInput.value || 1))))
            : '';

        const saved = await apiCall('saveRutin', {
          judul: judulInput.value.trim(),
          frekuensi: freqSelect.value,
          hari_atau_tanggal: hariAtauTgl,
          pic_id: picPicker.getValue(),
          prioritas: prioSelect.value,
          aktif: true
        });
        state.rutin.push(saved);
        showToast('Jadwal tugas rutin ditambahkan', 'success');
        if (onRefresh) onRefresh();
        else openRutinModal({ openDialog, closeDialog, showToast, onChanged });
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        saveBtn.disabled = false;
      }
    }
  },
  el('div', { className: 'field' },
    el('label', { className: 'field-label', for: judulInput.id, text: 'Judul Tugas Rutin *' }),
    judulInput
  ),
  el('div', { className: 'filter-grid', style: 'grid-template-columns:repeat(2,minmax(0,1fr));' },
    el('div', { className: 'field' },
      el('label', { className: 'field-label', for: freqSelect.id, text: 'Frekuensi' }),
      freqSelect
    ),
    el('div', { className: 'field' },
      el('label', { className: 'field-label', for: prioSelect.id, text: 'Prioritas' }),
      prioSelect
    )
  ),
  picPicker.element,
  scheduleWrap,
  saveBtn);

  const syncBtn = el('button', {
    type: 'button',
    className: 'btn btn-secondary',
    onClick: async () => {
      syncBtn.disabled = true;
      try {
        const res = await apiCall('runDailyRoutineTasks');
        if (res.createdCount > 0) {
          const fresh = await apiCall('getAllData');
          state.tugas = fresh.tugas || state.tugas;
          onChanged();
          showToast(`${res.createdCount} tugas rutin hari ini dibuat`, 'success');
        } else {
          showToast('Semua tugas rutin hari ini sudah ada (tidak ada duplikat)', 'info');
        }
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        syncBtn.disabled = false;
      }
    }
  }, createIcon('repeat'), 'Buat Tugas Rutin Hari Ini');

  const activeRutin = state.rutin.filter((r) => r.aktif === true || r.aktif === 'true' || r.aktif === 'TRUE');
  const listEl = activeRutin.length > 0
    ? el('div', { className: 'evidence-list' },
      activeRutin.map((r) => {
        const picNames = formatPicNames(r.pic_id);
        const jadwal = r.frekuensi === 'harian'
          ? 'Harian'
          : `${r.frekuensi} (${r.hari_atau_tanggal || '-'})`;
        return el('div', { className: 'evidence-item' },
          el('div', {},
            el('div', { style: 'font-weight:700;', text: r.judul }),
            el('div', { className: 'hero-subtitle', text: `${jadwal} • ${picNames}` })
          ),
          el('button', {
            type: 'button',
            className: 'btn btn-danger btn-sm',
            onClick: async () => {
              try {
                await apiCall('deleteRutin', { id: r.id });
                r.aktif = false;
                showToast('Tugas rutin dinonaktifkan', 'info');
                if (onRefresh) onRefresh();
                else openRutinModal({ openDialog, closeDialog, showToast, onChanged });
              } catch (err) {
                showToast(err.message, 'error');
              }
            }
          }, 'Nonaktifkan')
        );
      })
    )
    : el('p', { className: 'hero-subtitle', text: 'Belum ada jadwal tugas rutin aktif.' });

  return el('div', { style: 'display:flex;flex-direction:column;gap:16px;' },
    form,
    syncBtn,
    el('div', { style: 'padding-top:12px;border-top:1px solid var(--border);display:flex;flex-direction:column;gap:10px;' },
      el('h3', { className: 'section-title', text: `Jadwal Aktif (${activeRutin.length})` }),
      listEl
    )
  );
}

export function openRutinModal(ctx) {
  ctx.openDialog('Tugas Rutin', buildRutinPanelNode(ctx));
}
