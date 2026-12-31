/**
 * Halaman Tugas (Aktif & Arsip), CRUD Tugas, dan Bukti Kerja.
 */

import {
  state,
  el,
  getActiveMembers,
  hasPicId,
  formatPicNames,
  createMultiPicPicker,
  todayStr,
  isOverdue,
  formatTanggalId
} from '../state.js';
import { createIcon } from '../icons.js';
import { apiCall } from '../api.js';
import { prepareFileForUpload } from '../upload.js';

const viewState = {
  tab: 'active', // 'active' | 'archive'
  query: '',
  status: '',
  prioritas: '',
  picId: '',
  kategori: '',
  archiveFrom: '',
  archiveTo: ''
};

function getBuktiForTask(tugasId) {
  return state.bukti.filter((b) => b.tugas_id === tugasId);
}

function getUniqueCategories() {
  const set = new Set();
  for (const t of state.tugas) {
    if (t.kategori) set.add(t.kategori);
  }
  return Array.from(set).sort();
}

async function openFilePreview(fileId, fileName, { openDialog }) {
  try {
    const file = await apiCall('getFile', { file_id: fileId });
    const dataUrl = `data:${file.mime_type};base64,${file.base64}`;
    const isPdf = file.mime_type === 'application/pdf';

    const preview = isPdf
      ? el('iframe', {
        src: dataUrl,
        title: fileName || file.nama_file,
        style: 'width:100%;height:60vh;border:none;border-radius:12px;background:#fff;'
      })
      : el('img', {
        src: dataUrl,
        alt: fileName || file.nama_file,
        style: 'max-width:100%;max-height:60vh;object-fit:contain;border-radius:12px;'
      });

    const downloadLink = el('a', {
      href: dataUrl,
      download: fileName || file.nama_file || 'bukti',
      className: 'btn btn-primary'
    }, createIcon('download'), 'Unduh File');

    openDialog(fileName || file.nama_file || 'Pratinjau Bukti', el('div', { style: 'display:flex;flex-direction:column;gap:14px;' }, preview, downloadLink));
  } catch (err) {
    throw err;
  }
}

export function buildTaskFormNode(existingTask, { openDialog, closeDialog, showToast, onChanged }) {
  const isEdit = Boolean(existingTask && existingTask.id);
  const members = getActiveMembers();
  const idSuffix = Date.now();

  const judulInput = el('input', {
    id: `t-judul-${idSuffix}`,
    name: 'judul',
    className: 'input',
    type: 'text',
    required: true,
    value: existingTask?.judul || '',
    placeholder: 'Contoh: Rekapitulasi laporan bulanan'
  });

  const descInput = el('textarea', {
    id: `t-desc-${idSuffix}`,
    name: 'deskripsi',
    className: 'textarea',
    placeholder: 'Catatan atau rincian pekerjaan...'
  });
  descInput.value = existingTask?.deskripsi || '';

  const kategoriInput = el('input', {
    id: `t-kat-${idSuffix}`,
    name: 'kategori',
    className: 'input',
    type: 'text',
    value: existingTask?.kategori || '',
    placeholder: 'Administrasi, Surat Masuk, dll.'
  });

  const picPicker = createMultiPicPicker({
    members,
    selectedPicStr: existingTask ? (existingTask.pic_id || '') : state.currentUserId
  });

  const prioritasSelect = el('select', { id: `t-prio-${idSuffix}`, name: 'prioritas', className: 'select' },
    ['Rendah', 'Sedang', 'Tinggi'].map((p) => el('option', {
      value: p,
      text: p,
      selected: (existingTask?.prioritas || 'Sedang') === p
    }))
  );

  const tenggatInput = el('input', {
    id: `t-tenggat-${idSuffix}`,
    name: 'tenggat',
    className: 'input',
    type: 'date',
    value: existingTask?.tenggat ? String(existingTask.tenggat).slice(0, 10) : todayStr()
  });

  const statusSelect = el('select', { id: `t-status-${idSuffix}`, name: 'status', className: 'select' },
    ['Belum', 'Proses', 'Selesai', 'Batal'].map((s) => el('option', {
      value: s,
      text: s,
      selected: (existingTask?.status || 'Belum') === s
    }))
  );

  const progresInput = el('input', {
    id: `t-progres-${idSuffix}`,
    name: 'progres',
    type: 'range',
    min: '0',
    max: '100',
    step: '5',
    value: String(existingTask?.progres ?? 0)
  });
  const progresLabel = el('span', { className: 'pill-tag accent', text: `${progresInput.value}%` });

  progresInput.addEventListener('input', () => {
    progresLabel.textContent = `${progresInput.value}%`;
  });

  statusSelect.addEventListener('change', () => {
    if (statusSelect.value === 'Selesai') {
      progresInput.value = '100';
      progresLabel.textContent = '100%';
    } else if (statusSelect.value === 'Belum' && progresInput.value === '100') {
      progresInput.value = '0';
      progresLabel.textContent = '0%';
    }
  });

  const saveBtn = el('button', { type: 'submit', className: 'btn btn-primary', text: isEdit ? 'Simpan Perubahan' : 'Tambah Tugas' });

  const form = el('form', {
    style: 'display:flex;flex-direction:column;gap:14px;',
    onSubmit: async (e) => {
      e.preventDefault();
      if (!judulInput.value.trim()) {
        judulInput.focus();
        return;
      }
      saveBtn.disabled = true;
      try {
        const saved = await apiCall('saveTugas', {
          id: existingTask?.id,
          judul: judulInput.value.trim(),
          deskripsi: descInput.value,
          kategori: kategoriInput.value.trim(),
          pic_id: picPicker.getValue(),
          prioritas: prioritasSelect.value,
          tenggat: tenggatInput.value,
          status: statusSelect.value,
          progres: Number(progresInput.value),
          sumber: existingTask?.sumber || 'Manual',
          surat_id: existingTask?.surat_id || '',
          rutin_id: existingTask?.rutin_id || '',
          periode_rutin: existingTask?.periode_rutin || ''
        });
        const idx = state.tugas.findIndex((t) => t.id === saved.id);
        if (idx >= 0) state.tugas[idx] = saved;
        else state.tugas.unshift(saved);

        closeDialog();
        showToast(isEdit ? 'Tugas diperbarui' : 'Tugas ditambahkan', 'success');
        onChanged();
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        saveBtn.disabled = false;
      }
    }
  },
  el('div', { className: 'field' },
    el('label', { className: 'field-label', for: judulInput.id, text: 'Judul Tugas *' }),
    judulInput
  ),
  el('div', { className: 'field' },
    el('label', { className: 'field-label', for: descInput.id, text: 'Deskripsi' }),
    descInput
  ),
  picPicker.element,
  el('div', { className: 'field' },
    el('label', { className: 'field-label', for: tenggatInput.id, text: 'Tenggat' }),
    tenggatInput
  ),
  el('div', { className: 'filter-grid', style: 'grid-template-columns:repeat(3,minmax(0,1fr));' },
    el('div', { className: 'field' },
      el('label', { className: 'field-label', for: prioritasSelect.id, text: 'Prioritas' }),
      prioritasSelect
    ),
    el('div', { className: 'field' },
      el('label', { className: 'field-label', for: statusSelect.id, text: 'Status' }),
      statusSelect
    ),
    el('div', { className: 'field' },
      el('label', { className: 'field-label', for: kategoriInput.id, text: 'Kategori' }),
      kategoriInput
    )
  ),
  el('div', { className: 'field' },
    el('div', { style: 'display:flex;justify-content:space-between;align-items:center;' },
      el('label', { className: 'field-label', for: progresInput.id, text: 'Progres' }),
      progresLabel
    ),
    progresInput
  ),
  saveBtn);

  const containerNodes = [form];

  // Bagian Bukti Kerja (hanya saat edit tugas yang sudah ada)
  if (isEdit) {
    const fileInput = el('input', {
      id: `t-bukti-${idSuffix}`,
      type: 'file',
      accept: 'image/jpeg,image/png,image/webp,application/pdf',
      className: 'input'
    });
    const uploadBtn = el('button', {
      type: 'button',
      className: 'btn btn-secondary',
      onClick: async () => {
        const file = fileInput.files?.[0];
        if (!file) {
          showToast('Pilih file bukti terlebih dahulu', 'error');
          return;
        }
        uploadBtn.disabled = true;
        try {
          const prepared = await prepareFileForUpload(file);
          const savedBukti = await apiCall('uploadBukti', {
            tugas_id: existingTask.id,
            diunggah_oleh: state.currentUserId,
            ...prepared
          });
          state.bukti.push(savedBukti);
          showToast('Bukti kerja berhasil diunggah', 'success');
          openTaskModal(existingTask, { openDialog, closeDialog, showToast, onChanged });
          onChanged();
        } catch (err) {
          showToast(err.message, 'error');
        } finally {
          uploadBtn.disabled = false;
        }
      }
    }, createIcon('upload'), 'Unggah Bukti');

    const attached = getBuktiForTask(existingTask.id);
    const listEl = attached.length > 0
      ? el('div', { className: 'evidence-list' },
        attached.map((b) =>
          el('div', { className: 'evidence-item' },
            el('span', { text: b.nama_file || 'Lampiran' }),
            el('button', {
              type: 'button',
              className: 'btn btn-secondary btn-sm',
              onClick: async () => {
                try {
                  await openFilePreview(b.file_id, b.nama_file, { openDialog });
                } catch (err) {
                  showToast(err.message, 'error');
                }
              }
            }, 'Lihat')
          )
        )
      )
      : el('p', { className: 'hero-subtitle', text: 'Belum ada bukti kerja terlampir.' });

    const buktiSection = el('section', { style: 'padding-top:16px;border-top:1px solid var(--border);display:flex;flex-direction:column;gap:10px;' },
      el('h3', { className: 'section-title', text: `Bukti Kerja (${attached.length})` }),
      listEl,
      el('label', { className: 'field-label', for: fileInput.id, text: 'Tambah Bukti (JPG, PNG, WebP, PDF maks 5 MB)' }),
      fileInput,
      uploadBtn
    );

    const deleteBtn = el('button', {
      type: 'button',
      className: 'btn btn-danger',
      onClick: async () => {
        if (!window.confirm(`Hapus tugas "${existingTask.judul}"?`)) return;
        try {
          await apiCall('deleteTugas', { id: existingTask.id });
          state.tugas = state.tugas.filter((t) => t.id !== existingTask.id);
          closeDialog();
          showToast('Tugas dihapus', 'info');
          onChanged();
        } catch (err) {
          showToast(err.message, 'error');
        }
      }
    }, createIcon('trash'), 'Hapus Tugas');

    containerNodes.push(buktiSection, deleteBtn);
  }

  return el('div', { style: 'display:flex;flex-direction:column;gap:16px;' }, ...containerNodes);
}

export function openTaskModal(existingTask, ctx) {
  const isEdit = Boolean(existingTask && existingTask.id);
  ctx.openDialog(isEdit ? 'Detail & Ubah Tugas' : 'Tambah Tugas Baru', buildTaskFormNode(existingTask, ctx));
}

export function renderTasks(container, ctx) {
  const { openDialog, closeDialog, showToast, onChanged, onOpenSurat, onOpenRutin } = ctx;
  const members = getActiveMembers();
  const categories = getUniqueCategories();
  const today = todayStr();

  const header = el('div', { className: 'page-head' },
    el('div', {},
      el('h1', { className: 'hero-title', style: 'font-size:1.6rem;', text: 'Daftar Tugas' }),
      el('p', { className: 'hero-subtitle', text: 'Kelola tugas aktif, bukti kerja, dan arsip selesai.' })
    ),
    el('div', { style: 'display:flex;flex-wrap:wrap;gap:8px;' },
      onOpenSurat ? el('button', { type: 'button', className: 'btn btn-secondary btn-sm', onClick: onOpenSurat }, createIcon('mail'), 'Surat Masuk') : null,
      onOpenRutin ? el('button', { type: 'button', className: 'btn btn-secondary btn-sm', onClick: onOpenRutin }, createIcon('repeat'), 'Rutin') : null,
      el('button', {
        type: 'button',
        className: 'btn btn-primary btn-sm',
        onClick: () => openTaskModal(null, { openDialog, closeDialog, showToast, onChanged })
      }, createIcon('plus'), 'Tugas Baru')
    )
  );

  // Tabs Aktif / Arsip
  const activeCount = state.tugas.filter((t) => t.status !== 'Selesai').length;
  const archiveCount = state.tugas.filter((t) => t.status === 'Selesai').length;

  const tabActiveBtn = el('button', {
    type: 'button',
    role: 'tab',
    id: 'tab-active',
    'aria-selected': String(viewState.tab === 'active'),
    'aria-controls': 'panel-tasks',
    className: 'tab-btn',
    onClick: () => {
      viewState.tab = 'active';
      renderTasks(container, ctx);
    }
  }, `Aktif (${activeCount})`);

  const tabArchiveBtn = el('button', {
    type: 'button',
    role: 'tab',
    id: 'tab-archive',
    'aria-selected': String(viewState.tab === 'archive'),
    'aria-controls': 'panel-tasks',
    className: 'tab-btn',
    onClick: () => {
      viewState.tab = 'archive';
      renderTasks(container, ctx);
    }
  }, `Arsip (${archiveCount})`);

  const tabList = el('div', { className: 'tablist', role: 'tablist', 'aria-label': 'Tampilan tugas', style: 'margin-bottom:16px;' },
    tabActiveBtn,
    tabArchiveBtn
  );

  tabList.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      viewState.tab = viewState.tab === 'active' ? 'archive' : 'active';
      renderTasks(container, ctx);
      const nextId = viewState.tab === 'active' ? 'tab-active' : 'tab-archive';
      document.getElementById(nextId)?.focus();
    }
  });

  // Search & Filters inside <search>
  const searchInput = el('input', {
    type: 'search',
    className: 'input',
    placeholder: 'Cari judul atau deskripsi tugas...',
    value: viewState.query,
    'aria-label': 'Cari tugas'
  });
  searchInput.addEventListener('input', () => {
    viewState.query = searchInput.value;
    renderListOnly();
  });

  let filterControls;
  if (viewState.tab === 'active') {
    const statusSel = el('select', { className: 'select', 'aria-label': 'Filter status' },
      el('option', { value: '', text: 'Semua Status' }),
      ['Belum', 'Proses', 'Batal'].map((s) => el('option', { value: s, text: s, selected: viewState.status === s }))
    );
    statusSel.addEventListener('change', () => { viewState.status = statusSel.value; renderListOnly(); });

    const prioSel = el('select', { className: 'select', 'aria-label': 'Filter prioritas' },
      el('option', { value: '', text: 'Semua Prioritas' }),
      ['Tinggi', 'Sedang', 'Rendah'].map((p) => el('option', { value: p, text: p, selected: viewState.prioritas === p }))
    );
    prioSel.addEventListener('change', () => { viewState.prioritas = prioSel.value; renderListOnly(); });

    const picSel = el('select', { className: 'select', 'aria-label': 'Filter PIC' },
      el('option', { value: '', text: 'Semua PIC' }),
      members.map((m) => el('option', { value: m.id, text: m.nama, selected: viewState.picId === m.id }))
    );
    picSel.addEventListener('change', () => { viewState.picId = picSel.value; renderListOnly(); });

    const katSel = el('select', { className: 'select', 'aria-label': 'Filter kategori' },
      el('option', { value: '', text: 'Semua Kategori' }),
      categories.map((k) => el('option', { value: k, text: k, selected: viewState.kategori === k }))
    );
    katSel.addEventListener('change', () => { viewState.kategori = katSel.value; renderListOnly(); });

    filterControls = el('div', { className: 'filter-grid' }, statusSel, prioSel, picSel, katSel);
  } else {
    const fromInput = el('input', { type: 'date', className: 'input', value: viewState.archiveFrom, 'aria-label': 'Dari tanggal selesai' });
    const toInput = el('input', { type: 'date', className: 'input', value: viewState.archiveTo, 'aria-label': 'Sampai tanggal selesai' });
    fromInput.addEventListener('change', () => { viewState.archiveFrom = fromInput.value; renderListOnly(); });
    toInput.addEventListener('change', () => { viewState.archiveTo = toInput.value; renderListOnly(); });
    filterControls = el('div', { className: 'filter-grid', style: 'grid-template-columns:repeat(2,minmax(0,1fr));' },
      el('label', { className: 'field' }, el('span', { className: 'field-label', text: 'Selesai Dari' }), fromInput),
      el('label', { className: 'field' }, el('span', { className: 'field-label', text: 'Sampai' }), toInput)
    );
  }

  const searchSection = el('search', { className: 'search-bar' },
    el('div', { className: 'search-input-wrap' }, createIcon('search'), searchInput),
    filterControls
  );

  const listPanel = el('div', {
    id: 'panel-tasks',
    role: 'tabpanel',
    'aria-labelledby': viewState.tab === 'active' ? 'tab-active' : 'tab-archive',
    className: 'task-list'
  });

  async function markCompleteWithUndo(task) {
    const snapshot = { ...task };
    try {
      const updated = await apiCall('saveTugas', { ...task, status: 'Selesai', progres: 100 });
      const idx = state.tugas.findIndex((t) => t.id === updated.id);
      if (idx >= 0) state.tugas[idx] = updated;
      onChanged();

      showToast(`"${task.judul}" dipindahkan ke Arsip`, 'success', {
        label: 'Urungkan',
        onClick: async () => {
          const restored = await apiCall('saveTugas', snapshot);
          const rIdx = state.tugas.findIndex((t) => t.id === restored.id);
          if (rIdx >= 0) state.tugas[rIdx] = restored;
          onChanged();
        }
      });
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function restoreFromArchive(task) {
    try {
      const restored = await apiCall('saveTugas', { ...task, status: 'Proses', progres: 90 });
      const idx = state.tugas.findIndex((t) => t.id === restored.id);
      if (idx >= 0) state.tugas[idx] = restored;
      showToast(`"${task.judul}" dipulihkan ke Tugas Aktif (90%)`, 'success');
      onChanged();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function renderListOnly() {
    const q = viewState.query.trim().toLowerCase();
    const items = state.tugas.filter((t) => {
      const isDone = t.status === 'Selesai';
      if (viewState.tab === 'active' && isDone) return false;
      if (viewState.tab === 'archive' && !isDone) return false;
      if (q && !`${t.judul} ${t.deskripsi}`.toLowerCase().includes(q)) return false;

      if (viewState.tab === 'active') {
        if (viewState.status && t.status !== viewState.status) return false;
        if (viewState.prioritas && t.prioritas !== viewState.prioritas) return false;
        if (viewState.picId && !hasPicId(t, viewState.picId)) return false;
        if (viewState.kategori && t.kategori !== viewState.kategori) return false;
      } else {
        const doneDate = String(t.selesai_pada || t.diubah_pada || '').slice(0, 10);
        if (viewState.archiveFrom && doneDate < viewState.archiveFrom) return false;
        if (viewState.archiveTo && doneDate > viewState.archiveTo) return false;
      }
      return true;
    });

    if (items.length === 0) {
      listPanel.replaceChildren(
        el('div', { className: 'card' },
          el('p', { className: 'hero-subtitle', text: viewState.tab === 'active' ? 'Tidak ada tugas aktif yang cocok.' : 'Belum ada tugas di Arsip.' })
        )
      );
      return;
    }

    listPanel.replaceChildren(
      items.map((t) => {
        const picNames = formatPicNames(t.pic_id);
        const late = isOverdue(t, today);
        const buktiList = getBuktiForTask(t.id);

        return el('article', { className: 'card card-interactive task-card' },
          el('div', { className: 'task-card-head' },
            el('div', {},
              el('h2', { className: 'task-title', text: t.judul }),
              el('div', { className: 'task-meta', style: 'margin-top:6px;' },
                el('span', {
                  className: `pill-tag${late ? ' overdue' : t.status === 'Selesai' ? ' done' : ''}`,
                  text: late ? 'Terlambat' : t.status
                }),
                el('span', { className: 'pill-tag', text: t.prioritas || 'Sedang' }),
                t.sumber && t.sumber !== 'Manual' ? el('span', { className: 'pill-tag accent', text: t.sumber }) : null,
                el('span', { text: picNames }),
                el('span', { text: `• ${formatTanggalId(t.tenggat)}` }),
                buktiList.length > 0 ? el('span', { text: `• ${buktiList.length} bukti` }) : null
              )
            ),
            el('span', { className: 'pill-tag accent', text: `${Number(t.progres || 0)}%` })
          ),
          el('div', { className: 'progress-track' },
            el('div', { className: 'progress-fill', style: `width:${Number(t.progres || 0)}%` })
          ),
          el('div', { className: 'task-actions' },
            el('button', {
              type: 'button',
              className: 'btn btn-secondary btn-sm',
              onClick: () => openTaskModal(t, { openDialog, closeDialog, showToast, onChanged })
            }, 'Detail / Ubah'),
            viewState.tab === 'active'
              ? el('button', {
                type: 'button',
                className: 'btn btn-primary btn-sm',
                onClick: () => markCompleteWithUndo(t)
              }, createIcon('check'), 'Selesai')
              : el('button', {
                type: 'button',
                className: 'btn btn-secondary btn-sm',
                onClick: () => restoreFromArchive(t)
              }, createIcon('rotateCcw'), 'Pulihkan')
          )
        );
      })
    );
  }

  renderListOnly();
  container.replaceChildren(header, tabList, searchSection, listPanel);
}
