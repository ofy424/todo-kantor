/**
 * Halaman Kalender: Strip 7 hari dan timeline tugas berdasarkan tenggat.
 */

import {
  state,
  el,
  formatPicNames,
  todayStr,
  isOverdue,
  formatTanggalId
} from '../state.js';
import { createIcon } from '../icons.js';
import { openTaskModal } from './tasks.js';

const HARI_SINGKAT = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const BULAN_NAMA = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

const calState = {
  selectedDate: '',
  weekOffset: 0
};

function addDays(dateStr, delta) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return dt.toISOString().slice(0, 10);
}

function getWeekDates(anchorDateStr, weekOffset) {
  const [y, m, d] = anchorDateStr.split('-').map(Number);
  const base = new Date(Date.UTC(y, m - 1, d + weekOffset * 7));
  const dayOfWeek = base.getUTCDay(); // 0=Min..6=Sab
  const sunday = new Date(base);
  sunday.setUTCDate(base.getUTCDate() - dayOfWeek);

  const days = [];
  for (let i = 0; i < 7; i++) {
    const dt = new Date(sunday);
    dt.setUTCDate(sunday.getUTCDate() + i);
    days.push({
      date: dt.toISOString().slice(0, 10),
      dayLabel: HARI_SINGKAT[dt.getUTCDay()],
      dayNum: dt.getUTCDate()
    });
  }
  return days;
}

function formatMonthYear(dateStr) {
  const [y, m] = dateStr.split('-').map(Number);
  return `${BULAN_NAMA[(m || 1) - 1]} ${y}`;
}

export function renderCalendar(container, ctx) {
  const { openDialog, closeDialog, showToast, onChanged } = ctx;
  const today = todayStr();
  if (!calState.selectedDate) calState.selectedDate = today;

  const weekDays = getWeekDates(today, calState.weekOffset);
  if (!weekDays.some((d) => d.date === calState.selectedDate)) {
    calState.selectedDate = weekDays[0].date;
  }

  const header = el('div', { className: 'page-head' },
    el('div', {},
      el('p', { className: 'hero-subtitle', text: calState.selectedDate === today ? 'Hari Ini' : 'Kalender Tenggat' }),
      el('h1', { className: 'hero-title', style: 'font-size:1.6rem;', text: formatMonthYear(calState.selectedDate) })
    ),
    el('div', { style: 'display:flex;gap:8px;align-items:center;' },
      el('button', {
        type: 'button',
        className: 'btn btn-secondary btn-sm',
        'aria-label': 'Pekan sebelumnya',
        onClick: () => {
          calState.weekOffset -= 1;
          calState.selectedDate = addDays(calState.selectedDate, -7);
          renderCalendar(container, ctx);
        }
      }, '‹'),
      el('button', {
        type: 'button',
        className: 'btn btn-secondary btn-sm',
        onClick: () => {
          calState.weekOffset = 0;
          calState.selectedDate = today;
          renderCalendar(container, ctx);
        }
      }, 'Hari Ini'),
      el('button', {
        type: 'button',
        className: 'btn btn-secondary btn-sm',
        'aria-label': 'Pekan berikutnya',
        onClick: () => {
          calState.weekOffset += 1;
          calState.selectedDate = addDays(calState.selectedDate, 7);
          renderCalendar(container, ctx);
        }
      }, '›')
    )
  );

  // Hitung jumlah tugas per tanggal untuk dot indicator
  const tasksByDate = new Map();
  for (const t of state.tugas) {
    const key = String(t.tenggat || '').slice(0, 10);
    if (!key) continue;
    if (!tasksByDate.has(key)) tasksByDate.set(key, []);
    tasksByDate.get(key).push(t);
  }

  const strip = el('div', { className: 'calendar-strip', role: 'group', 'aria-label': 'Pilih tanggal dalam sepekan' },
    weekDays.map((d) => {
      const isSelected = d.date === calState.selectedDate;
      const hasTasks = (tasksByDate.get(d.date) || []).length > 0;
      return el('button', {
        type: 'button',
        className: `day-pill${isSelected ? ' selected' : ''}${hasTasks ? ' has-tasks' : ''}`,
        'aria-pressed': String(isSelected),
        'aria-label': `${d.dayLabel} ${formatTanggalId(d.date)}`,
        onClick: () => {
          calState.selectedDate = d.date;
          renderCalendar(container, ctx);
        }
      },
      el('span', { className: 'day-name', text: d.dayLabel }),
      el('span', { className: 'day-num', text: String(d.dayNum) }),
      el('span', { className: 'day-dot', 'aria-hidden': 'true' }));
    })
  );

  const selectedTasks = (tasksByDate.get(calState.selectedDate) || []).sort((a, b) =>
    (a.prioritas === 'Tinggi' ? -1 : 1) - (b.prioritas === 'Tinggi' ? -1 : 1)
  );

  const sectionHead = el('div', { className: 'section-head' },
    el('h2', { className: 'section-title', text: `Agenda ${formatTanggalId(calState.selectedDate)}` }),
    el('button', {
      type: 'button',
      className: 'btn btn-primary btn-sm',
      onClick: () => openTaskModal({ tenggat: calState.selectedDate }, { openDialog, closeDialog, showToast, onChanged })
    }, createIcon('plus'), 'Tambah')
  );

  const timeline = selectedTasks.length > 0
    ? el('div', { className: 'timeline-list' },
      selectedTasks.map((t) => {
        const picNames = formatPicNames(t.pic_id);
        const late = isOverdue(t, today);
        return el('article', {
          className: 'card card-interactive task-card timeline-item',
          onClick: () => openTaskModal(t, { openDialog, closeDialog, showToast, onChanged }),
          style: 'cursor:pointer;'
        },
        el('div', { className: 'task-card-head' },
          el('div', {},
            el('h3', { className: 'task-title', text: t.judul }),
            el('div', { className: 'task-meta', style: 'margin-top:6px;' },
              el('span', {
                className: `pill-tag${late ? ' overdue' : t.status === 'Selesai' ? ' done' : ''}`,
                text: late ? 'Terlambat' : t.status
              }),
              el('span', { text: picNames }),
              el('span', { text: `• ${t.prioritas || 'Sedang'}` })
            )
          ),
          el('span', { className: 'pill-tag accent', text: `${Number(t.progres || 0)}%` })
        ),
        el('div', { className: 'progress-track' },
          el('div', { className: 'progress-fill', style: `width:${Number(t.progres || 0)}%` })
        ));
      })
    )
    : el('div', { className: 'card' },
      el('p', { className: 'hero-subtitle', text: 'Tidak ada tugas dengan tenggat pada tanggal ini.' })
    );

  container.replaceChildren(header, strip, sectionHead, timeline);
}
