/**
 * State in-memory aplikasi & helper DOM/tanggal yang aman.
 */

const USER_STORAGE_KEY = 'todo_kantor_user_id';

export const state = {
  loaded: false,
  loading: false,
  error: null,
  activeTab: 'home',
  currentUserId: localStorage.getItem(USER_STORAGE_KEY) || '',
  selectedMemberFilter: '', // '' = Semua anggota
  anggota: [],
  tugas: [],
  surat: [],
  rutin: [],
  bukti: [],
  pengaturan: {}
};

export function setCurrentUserId(id) {
  state.currentUserId = id || '';
  if (id) localStorage.setItem(USER_STORAGE_KEY, id);
  else localStorage.removeItem(USER_STORAGE_KEY);
}

export function getActiveMembers() {
  return state.anggota.filter((a) => a.aktif === true || a.aktif === 'true' || a.aktif === 'TRUE');
}

export function getMemberById(id) {
  return state.anggota.find((a) => a.id === id) || null;
}

export function parsePicIds(picIdStr) {
  return String(picIdStr || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function hasPicId(record, memberId) {
  if (!memberId) return true;
  return parsePicIds(record?.pic_id).includes(memberId);
}

export function formatPicNames(picIdStr, fallback = 'Tanpa PIC') {
  const names = parsePicIds(picIdStr)
    .map((id) => getMemberById(id)?.nama)
    .filter(Boolean);
  return names.length > 0 ? names.join(', ') : fallback;
}

/**
 * Komponen pemilih multi-PIC (checkbox pil aksesibel) yang mengembalikan nilai comma-separated.
 */
export function createMultiPicPicker({ members, selectedPicStr, legend = 'PIC (bisa pilih lebih dari satu)' }) {
  const selected = new Set(parsePicIds(selectedPicStr));
  const checkboxes = [];

  const grid = el('div', { className: 'pic-picker-grid' },
    members.length > 0
      ? members.map((m) => {
        const cb = el('input', {
          type: 'checkbox',
          name: 'pic_ids',
          value: m.id,
          checked: selected.has(m.id)
        });
        checkboxes.push(cb);
        return el('label', { className: 'pic-chip' }, cb, el('span', { text: m.nama }));
      })
      : el('span', { className: 'hero-subtitle', text: 'Belum ada anggota aktif.' })
  );

  const fieldset = el('fieldset', { className: 'pic-fieldset' },
    el('legend', { text: legend }),
    grid
  );

  return {
    element: fieldset,
    getValue: () => checkboxes.filter((cb) => cb.checked).map((cb) => cb.value).join(',')
  };
}

export function getCurrentUser() {
  return getMemberById(state.currentUserId);
}

export function getTimezone() {
  return state.pengaturan.zona_waktu || 'Asia/Jakarta';
}

export function todayStr() {
  const tz = getTimezone();
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date());
  return parts;
}

export function isOverdue(tugas, refDate = todayStr()) {
  if (!tugas.tenggat) return false;
  if (tugas.status === 'Selesai' || tugas.status === 'Batal') return false;
  return String(tugas.tenggat).slice(0, 10) < refDate;
}

export function formatTanggalId(isoOrDate) {
  if (!isoOrDate) return '-';
  const raw = String(isoOrDate).slice(0, 10);
  const [y, m, d] = raw.split('-').map(Number);
  if (!y || !m || !d) return raw;
  const bulan = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  return `${d} ${bulan[m - 1]} ${y}`;
}

export function getInitials(name) {
  const parts = String(name || '?').trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/**
 * Helper DOM aman: selalu pakai textContent, tanpa innerHTML dari data.
 */
export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, val] of Object.entries(attrs || {})) {
    if (val === null || val === undefined || val === false) continue;
    if (key === 'className') node.className = val;
    else if (key === 'text') node.textContent = String(val);
    else if (key.startsWith('on') && typeof val === 'function') {
      node.addEventListener(key.slice(2).toLowerCase(), val);
    } else if (key === 'dataset' && typeof val === 'object') {
      for (const [dk, dv] of Object.entries(val)) node.dataset[dk] = String(dv);
    } else {
      node.setAttribute(key, val === true ? '' : String(val));
    }
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue;
    node.appendChild(typeof child === 'string' || typeof child === 'number'
      ? document.createTextNode(String(child))
      : child);
  }
  return node;
}
