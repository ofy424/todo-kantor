/**
 * Halaman Pemilihan Nama (Onboarding) & Beranda.
 */

import {
  state,
  el,
  setCurrentUserId,
  getActiveMembers,
  getCurrentUser,
  getMemberById,
  parsePicIds,
  hasPicId,
  formatPicNames,
  todayStr,
  isOverdue,
  formatTanggalId,
  getInitials
} from '../state.js';
import { createIcon } from '../icons.js';
import { apiCall, isMockMode } from '../api.js';
import { DEMO_ADMIN_ACCOUNT } from '../mock.js';
import { openTaskModal } from './tasks.js';
import { openRutinModal } from './rutin.js';

export function renderNamePicker(container, { onSelectUser, onAddMember, onAutofillDemo }) {
  const members = getActiveMembers();

  const header = el('div', { className: 'hero-greeting' },
    el('h1', { className: 'hero-title' },
      'Produktivitas ',
      el('span', { className: 'hero-accent', text: 'Tim Anda' }),
      ' Dimulai di Sini'
    ),
    el('p', {
      className: 'hero-subtitle',
      text: 'Pilih nama Anda untuk mencatat tugas harian, memantau progres, dan membuat laporan.'
    })
  );

  const cards = el('div', { className: 'onboarding-cards' },
    members.map((m) =>
      el('button', {
        type: 'button',
        className: 'member-pick-btn',
        onClick: () => onSelectUser(m)
      },
      el('span', { className: 'user-avatar', text: getInitials(m.nama) }),
      el('span', { className: 'member-pick-name', text: m.nama }),
      el('span', { className: 'member-pick-role', text: m.jabatan || 'Anggota Tim' }))
    )
  );

  const emptyNote = members.length === 0
    ? el('p', { className: 'hero-subtitle', text: 'Belum ada anggota terdaftar. Tambahkan anggota pertama di bawah ini.' })
    : null;

  const addBtn = el('button', {
    type: 'button',
    className: 'btn btn-secondary',
    onClick: onAddMember
  }, createIcon('plus'), 'Tambah Anggota Baru');

  const demoBox = el('article', { className: 'card demo-info-card' },
    el('div', { className: 'demo-info-head' },
      el('span', { className: 'badge-mock', text: 'Akun Demo Admin' }),
      el('span', { className: 'hero-subtitle', text: 'Mode Simulasi Terisolasi' })
    ),
    el('div', { className: 'demo-cred-grid' },
      el('div', {},
        el('span', { className: 'field-label', text: 'Email / Username' }),
        el('div', { className: 'demo-cred-val', text: DEMO_ADMIN_ACCOUNT.email })
      ),
      el('div', {},
        el('span', { className: 'field-label', text: 'PIN Demo (6 Angka)' }),
        el('div', { className: 'demo-cred-val', text: DEMO_ADMIN_ACCOUNT.pin })
      )
    ),
    el('p', {
      className: 'demo-disclaimer',
      text: 'Catatan: Akun demo memakai data simulasi lokal di browser (tidak terhubung ke database produksi).'
    }),
    onAutofillDemo
      ? el('button', {
        type: 'button',
        className: 'btn btn-primary',
        onClick: onAutofillDemo
      }, 'Isi Otomatis Akun Demo')
      : null
  );

  const wrap = el('section', { className: 'onboarding' }, header, demoBox, emptyNote, cards, el('div', {}, addBtn));
  container.replaceChildren(wrap);
}

function buildAvatarStack(picIds) {
  const visibleIds = picIds.slice(0, 4);
  const extraCount = picIds.length - visibleIds.length;
  if (visibleIds.length === 0) return null;
  return el('div', { className: 'avatar-stack' },
    visibleIds.map((id) => {
      const m = getMemberById(id);
      return el('span', { className: 'avatar-stack-item', title: m?.nama || '', text: getInitials(m?.nama || '?') });
    }),
    extraCount > 0 ? el('span', { className: 'avatar-stack-item avatar-stack-more', text: `+${extraCount}` }) : null
  );
}

export function getRoutineMonthTask(rutinId, tugasList, currentMonth) {
  const matches = tugasList.filter((t) => {
    if (t.dihapus === true || t.dihapus === 'true') return false;
    if (t.rutin_id !== rutinId) return false;
    const periodMonth = String(t.periode_rutin || '').slice(0, 7);
    const doneMonth = String(t.selesai_pada || '').slice(0, 7);
    const dueMonth = String(t.tenggat || '').slice(0, 7);
    return periodMonth === currentMonth || doneMonth === currentMonth || dueMonth === currentMonth;
  });
  return matches.find((t) => t.status === 'Selesai') || matches[matches.length - 1] || null;
}

function openTaskCheckDialog(t, ctx) {
  const { openDialog, closeDialog, showToast, onChanged } = ctx;
  const cb = el('input', {
    id: `chk-task-${t.id}`,
    type: 'checkbox',
    checked: t.status === 'Selesai'
  });
  const saveBtn = el('button', { type: 'submit', className: 'btn btn-primary', text: 'Simpan Status' });

  const form = el('form', {
    style: 'display:flex;flex-direction:column;gap:14px;',
    onSubmit: async (e) => {
      e.preventDefault();
      saveBtn.disabled = true;
      try {
        const nextStatus = cb.checked ? 'Selesai' : (t.status === 'Selesai' ? 'Proses' : (t.status || 'Belum'));
        const nextProgres = cb.checked ? 100 : (t.status === 'Selesai' ? 90 : Number(t.progres || 0));
        const saved = await apiCall('saveTugas', { ...t, status: nextStatus, progres: nextProgres });
        const idx = state.tugas.findIndex((item) => item.id === saved.id);
        if (idx >= 0) state.tugas[idx] = saved;
        closeDialog();
        showToast(cb.checked ? 'Tugas ditandai selesai' : 'Status tugas diperbarui', 'success');
        onChanged();
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        saveBtn.disabled = false;
      }
    }
  },
  el('p', { className: 'hero-subtitle', text: `Tenggat: ${formatTanggalId(t.tenggat)} • PIC: ${formatPicNames(t.pic_id, 'Belum ada PIC')}` }),
  el('label', { className: 'check-box-row', for: cb.id },
    cb,
    el('span', { text: 'Apakah tugas ini telah diselesaikan?' })
  ),
  el('div', { style: 'display:flex;flex-wrap:wrap;gap:8px;' },
    saveBtn,
    el('button', {
      type: 'button',
      className: 'btn btn-secondary',
      onClick: () => openTaskModal(t, ctx)
    }, 'Detail / Ubah')
  ));

  openDialog(t.judul, form);
}

function openRoutineCheckDialog(r, monthTask, currentMonth, today, ctx) {
  const { openDialog, closeDialog, showToast, onChanged } = ctx;
  const isDoneThisMonth = monthTask?.status === 'Selesai';
  const cb = el('input', {
    id: `chk-rutin-${r.id}`,
    type: 'checkbox',
    checked: isDoneThisMonth
  });
  const saveBtn = el('button', { type: 'submit', className: 'btn btn-primary', text: 'Simpan Status Bulan Ini' });

  const form = el('form', {
    style: 'display:flex;flex-direction:column;gap:14px;',
    onSubmit: async (e) => {
      e.preventDefault();
      if (!cb.checked && !monthTask) {
        closeDialog();
        return;
      }
      saveBtn.disabled = true;
      try {
        const payload = cb.checked
          ? {
            id: monthTask?.id,
            judul: r.judul,
            kategori: 'Rutin',
            prioritas: r.prioritas || 'Sedang',
            pic_id: r.pic_id || '',
            tenggat: monthTask?.tenggat || today,
            status: 'Selesai',
            progres: 100,
            sumber: 'Rutin',
            rutin_id: r.id,
            periode_rutin: monthTask?.periode_rutin || currentMonth
          }
          : {
            ...monthTask,
            status: 'Belum',
            progres: 0
          };

        const saved = await apiCall('saveTugas', payload);
        const idx = state.tugas.findIndex((item) => item.id === saved.id);
        if (idx >= 0) state.tugas[idx] = saved;
        else state.tugas.unshift(saved);

        closeDialog();
        showToast(
          cb.checked ? 'Tugas rutin bulan ini selesai (100%)' : 'Status tugas rutin bulan ini direset',
          'success'
        );
        onChanged();
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        saveBtn.disabled = false;
      }
    }
  },
  el('p', {
    className: 'hero-subtitle',
    text: `Periode bulan berjalan: ${currentMonth} • Progres otomatis reset setiap ganti bulan.`
  }),
  el('label', { className: 'check-box-row', for: cb.id },
    cb,
    el('span', { text: 'Apakah tugas rutin bulan ini sudah diselesaikan?' })
  ),
  el('div', { style: 'display:flex;flex-wrap:wrap;gap:8px;' },
    saveBtn,
    el('button', {
      type: 'button',
      className: 'btn btn-secondary',
      onClick: () => openRutinModal(ctx)
    }, 'Kelola Jadwal')
  ));

  openDialog(r.judul, form);
}

function buildFeatureRoutineScheduleCard(r, routineTasksForAll, currentMonth, today, ctx) {
  const picIds = parsePicIds(r.pic_id);
  const picNames = formatPicNames(r.pic_id, 'Belum ada PIC');
  const jadwal = r.frekuensi === 'harian'
    ? 'Setiap Hari'
    : `${r.frekuensi} • ${r.hari_atau_tanggal || '-'}`;

  const monthTask = getRoutineMonthTask(r.id, routineTasksForAll, currentMonth);
  const isDone = monthTask?.status === 'Selesai';
  const pct = isDone ? 100 : Number(monthTask?.progres || 0);
  const statusText = isDone
    ? `Selesai (${currentMonth})`
    : monthTask?.status === 'Proses'
      ? 'Sedang Dikerjakan'
      : `Belum Selesai (${currentMonth})`;

  return el('article', {
    className: 'feature-card',
    onClick: () => openRoutineCheckDialog(r, monthTask, currentMonth, today, ctx)
  },
    el('div', { className: 'feature-card-top' },
      el('div', { className: 'feature-date-wrap' },
        el('span', { className: 'feature-icon-circle' }, createIcon('repeat')),
        el('div', {},
          el('div', { className: 'feature-date-main', text: jadwal }),
          el('div', { className: 'feature-date-sub', text: `Rutin • ${r.prioritas || 'Sedang'}` })
        )
      ),
      el('button', {
        type: 'button',
        className: 'icon-btn',
        'aria-label': `Kelola jadwal rutin ${r.judul}`,
        onClick: (e) => {
          e.stopPropagation();
          openRutinModal(ctx);
        }
      }, createIcon('arrowUpRight'))
    ),
    el('div', {},
      el('h3', { className: 'feature-title', text: r.judul })
    ),
    el('div', { className: 'feature-members' },
      el('span', { className: 'feature-members-label', text: 'Tim Pelaksana' }),
      el('div', { className: 'feature-members-row' },
        buildAvatarStack(picIds),
        el('span', { className: 'feature-date-sub', text: picNames })
      )
    ),
    el('div', { className: 'feature-footer' },
      el('div', { className: 'feature-footer-row' },
        el('span', { className: 'feature-status-text', text: statusText }),
        el('span', { className: 'feature-pct', text: `${pct}%` })
      ),
      el('div', { className: 'progress-track' },
        el('div', { className: 'progress-fill', style: `width: ${pct}%` })
      )
    )
  );
}

function buildFeatureTaskCard(t, today, ctx) {
  const picIds = parsePicIds(t.pic_id);
  const picNames = formatPicNames(t.pic_id, 'Belum ada PIC');
  const late = isOverdue(t, today);
  const pct = Number(t.progres || 0);
  const statusLabel = late
    ? 'Terlambat'
    : t.status === 'Proses'
      ? 'Sedang Dikerjakan'
      : t.status === 'Selesai'
        ? 'Selesai'
        : 'Belum Dikerjakan';

  const avatarStack = buildAvatarStack(picIds);

  const metaLine = [t.kategori || t.sumber || 'Tugas', t.prioritas || 'Sedang'].filter(Boolean).join(' • ');

  return el('article', {
    className: 'feature-card',
    onClick: () => openTaskCheckDialog(t, ctx)
  },
    el('div', { className: 'feature-card-top' },
      el('div', { className: 'feature-date-wrap' },
        el('span', { className: 'feature-icon-circle' }, createIcon('calendar')),
        el('div', {},
          el('div', { className: 'feature-date-main', text: t.tenggat ? `Tenggat ${formatTanggalId(t.tenggat)}` : 'Tanpa Tenggat' }),
          el('div', { className: 'feature-date-sub', text: metaLine })
        )
      ),
      el('button', {
        type: 'button',
        className: 'icon-btn',
        'aria-label': `Buka detail ${t.judul}`,
        onClick: (e) => {
          e.stopPropagation();
          openTaskModal(t, ctx);
        }
      }, createIcon('arrowUpRight'))
    ),
    el('div', {},
      el('h3', { className: 'feature-title', text: t.judul }),
      t.deskripsi ? el('p', { className: 'feature-desc', style: 'margin-top:6px;', text: t.deskripsi }) : null
    ),
    el('div', { className: 'feature-members' },
      el('span', { className: 'feature-members-label', text: 'Tim Pelaksana' }),
      el('div', { className: 'feature-members-row' },
        avatarStack,
        el('span', { className: 'feature-date-sub', text: picNames })
      )
    ),
    el('div', { className: 'feature-footer' },
      el('div', { className: 'feature-footer-row' },
        el('span', { className: `feature-status-text${late ? ' overdue' : ''}`, text: statusLabel }),
        el('span', { className: 'feature-pct', text: `${pct}%` })
      ),
      el('div', { className: 'progress-track' },
        el('div', { className: 'progress-fill', style: `width: ${pct}%` })
      )
    )
  );
}

export function renderHome(container, ctx) {
  const { onOpenSettings, onSwitchUser, onNavigate } = ctx;
  const user = getCurrentUser();
  const members = getActiveMembers();
  const today = todayStr();

  const topbar = el('header', { className: 'topbar' },
    el('div', { className: 'topbar-left' },
      el('button', {
        type: 'button',
        className: 'icon-btn',
        'aria-label': 'Pengaturan dan Kelola Anggota',
        onClick: onOpenSettings
      }, createIcon('menu')),
      isMockMode() ? el('span', { className: 'badge-mock', text: 'Mode Demo' }) : null
    ),
    el('div', { className: 'topbar-right' },
      el('button', {
        type: 'button',
        className: 'user-pill',
        'aria-label': 'Ganti pengguna aktif',
        onClick: onSwitchUser
      },
      el('span', { className: 'user-avatar', text: getInitials(user?.nama) }),
      el('span', { text: user?.nama || 'Pilih Nama' }))
    )
  );

  const filtered = state.selectedMemberFilter
    ? state.tugas.filter((t) => hasPicId(t, state.selectedMemberFilter))
    : state.tugas;

  const activeTasks = filtered.filter((t) => t.status !== 'Selesai' && t.status !== 'Batal');
  const dueTodayCount = activeTasks.filter((t) => String(t.tenggat || '').slice(0, 10) === today).length;
  const overdueCount = filtered.filter((t) => isOverdue(t, today)).length;
  const doneCount = filtered.filter((t) => t.status === 'Selesai').length;
  const totalRelevant = filtered.filter((t) => t.status !== 'Batal').length;
  const completionPct = totalRelevant > 0 ? Math.round((doneCount / totalRelevant) * 100) : 0;

  const currentMonth = today.slice(0, 7);
  const isRoutineTask = (t) => t.sumber === 'Rutin' || Boolean(t.rutin_id);
  const routineTasks = filtered.filter((t) => isRoutineTask(t) && t.status !== 'Batal');
  const activeRoutineSchedules = state.rutin.filter((r) => {
    const isActive = r.aktif === true || r.aktif === 'true' || r.aktif === 'TRUE';
    if (!isActive) return false;
    return !state.selectedMemberFilter || hasPicId(r, state.selectedMemberFilter);
  });
  const routineDoneCount = activeRoutineSchedules.filter(
    (r) => getRoutineMonthTask(r.id, routineTasks, currentMonth)?.status === 'Selesai'
  ).length;
  const routinePct = activeRoutineSchedules.length > 0
    ? Math.round((routineDoneCount / activeRoutineSchedules.length) * 100)
    : 0;

  const firstName = (user?.nama || 'Rekan').split(' ')[0];
  const greeting = el('section', { className: 'hero-greeting' },
    el('h1', { className: 'hero-title' },
      'Halo, ',
      el('span', { className: 'hero-accent', text: firstName })
    ),
    el('p', {
      className: 'hero-subtitle',
      text: `${activeTasks.length} tugas aktif • ${dueTodayCount} jatuh tempo hari ini`
    })
  );

  // Filter per anggota
  const filterRow = el('div', { className: 'chip-row', role: 'group', 'aria-label': 'Filter per anggota' },
    el('button', {
      type: 'button',
      className: `chip${state.selectedMemberFilter === '' ? ' active' : ''}`,
      onClick: () => {
        state.selectedMemberFilter = '';
        renderHome(container, ctx);
      }
    }, 'Semua Anggota'),
    members.map((m) =>
      el('button', {
        type: 'button',
        className: `chip${state.selectedMemberFilter === m.id ? ' active' : ''}`,
        onClick: () => {
          state.selectedMemberFilter = m.id;
          renderHome(container, ctx);
        }
      }, m.nama)
    )
  );

  const kpiGrid = el('div', { className: 'kpi-grid' },
    el('div', { className: 'kpi-card' },
      el('span', { className: 'kpi-label', text: 'Hari Ini' }),
      el('span', { className: 'kpi-value accent', text: String(dueTodayCount) })
    ),
    el('div', { className: 'kpi-card' },
      el('span', { className: 'kpi-label', text: 'Terlambat' }),
      el('span', { className: `kpi-value${overdueCount > 0 ? ' danger' : ''}`, text: String(overdueCount) })
    ),
    el('div', { className: 'kpi-card' },
      el('span', { className: 'kpi-label', text: 'Selesai' }),
      el('span', { className: 'kpi-value success', text: String(doneCount) })
    )
  );

  const progressCard = el('article', { className: 'card progress-card' },
    el('div', { className: 'progress-card-top' },
      el('div', {},
        el('h2', { className: 'section-title', text: 'Progres Tugas' }),
        el('p', { className: 'hero-subtitle', text: `${doneCount} dari ${totalRelevant} tugas selesai` })
      ),
      el('span', { className: 'progress-big', text: `${completionPct}%` })
    ),
    el('div', {
      className: 'progress-track',
      role: 'progressbar',
      'aria-valuenow': String(completionPct),
      'aria-valuemin': '0',
      'aria-valuemax': '100',
      'aria-label': 'Persentase tugas selesai'
    },
    el('div', { className: 'progress-fill', style: `width: ${completionPct}%` }))
  );

  const routineProgressCard = el('article', { className: 'card progress-card' },
    el('div', { className: 'progress-card-top' },
      el('div', {},
        el('h2', { className: 'section-title', text: 'Progres Tugas Rutin' }),
        el('p', {
          className: 'hero-subtitle',
          text: `${routineDoneCount} dari ${activeRoutineSchedules.length} selesai bulan ini (${currentMonth})`
        })
      ),
      el('span', { className: 'progress-big', text: `${routinePct}%` })
    ),
    el('div', {
      className: 'progress-track',
      role: 'progressbar',
      'aria-valuenow': String(routinePct),
      'aria-valuemin': '0',
      'aria-valuemax': '100',
      'aria-label': 'Persentase tugas rutin selesai'
    },
    el('div', { className: 'progress-fill', style: `width: ${routinePct}%` }))
  );

  const progressGrid = el('section', { className: 'home-progress-grid' }, progressCard, routineProgressCard);
  const homeGrid = el('section', { className: 'home-grid' }, kpiGrid, progressGrid);

  // Preview tugas prioritas / hari ini
  const priorityList = [...activeTasks]
    .sort((a, b) => (a.tenggat || '9999-99-99').localeCompare(b.tenggat || '9999-99-99'))
    .slice(0, 4);

  const sectionHead = el('div', { className: 'section-head' },
    el('h2', { className: 'section-title', text: 'Tugas Aktif Terdekat' }),
    el('button', {
      type: 'button',
      className: 'link-pill',
      onClick: () => onNavigate('tasks')
    }, 'Lihat Semua', createIcon('arrowRight'))
  );

  const taskListEl = priorityList.length > 0
    ? el('div', { className: 'task-list' },
      priorityList.map((t) => buildFeatureTaskCard(t, today, ctx))
    )
    : el('div', { className: 'card' },
      el('p', { className: 'hero-subtitle', text: 'Tidak ada tugas aktif untuk filter ini.' })
    );

  const routineSectionHead = el('div', { className: 'section-head' },
    el('h2', { className: 'section-title', text: 'Tugas Rutin' }),
    el('span', { className: 'pill-tag accent', text: `${activeRoutineSchedules.length} Jadwal` })
  );

  const routineListEl = activeRoutineSchedules.length > 0
    ? el('div', { className: 'task-list' },
      activeRoutineSchedules.slice(0, 6).map((r) => buildFeatureRoutineScheduleCard(r, routineTasks, currentMonth, today, ctx))
    )
    : el('div', { className: 'card' },
      el('p', { className: 'hero-subtitle', text: 'Belum ada tugas rutin. Tekan tombol + emas di bawah untuk menambah.' })
    );

  container.replaceChildren(topbar, greeting, filterRow, homeGrid, sectionHead, taskListEl, routineSectionHead, routineListEl);
}
