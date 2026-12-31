/**
 * Entry point aplikasi Todo Kantor.
 */

import { apiCall, isMockMode, setMockMode, resetMockDb } from './api.js';
import { DEMO_ADMIN_ACCOUNT } from './mock.js';
import { state, el, setCurrentUserId, getActiveMembers } from './state.js';
import { createIcon } from './icons.js';
import { renderNamePicker, renderHome } from './views/home.js';
import { renderTasks, buildTaskFormNode } from './views/tasks.js';
import { openSuratModal } from './views/surat.js';
import { openRutinModal, buildRutinPanelNode } from './views/rutin.js';
import { renderCalendar } from './views/calendar.js';
import { renderReport } from './views/report.js';

const mainEl = document.getElementById('main-content');
const bottomNav = document.getElementById('bottom-nav');
const navAddBtn = document.getElementById('nav-add-btn');
const dialogEl = document.getElementById('app-dialog');
const dialogTitleEl = document.getElementById('dialog-title');
const dialogBodyEl = document.getElementById('dialog-body');
const dialogCloseBtn = document.getElementById('dialog-close');
const toastRegion = document.getElementById('toast-region');

const NAV_ICON_MAP = {
  home: 'home',
  tasks: 'tasks',
  calendar: 'calendar',
  report: 'report'
};

function initNavIcons() {
  dialogCloseBtn.replaceChildren(createIcon('close'));
  dialogCloseBtn.addEventListener('click', () => dialogEl.close());

  // Fallback light-dismiss untuk browser tanpa closedby="any"
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    dialogEl.addEventListener('click', (event) => {
      if (event.target !== dialogEl) return;
      const rect = dialogEl.getBoundingClientRect();
      const inside =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width;
      if (!inside) dialogEl.close();
    });
  }

  for (const btn of bottomNav.querySelectorAll('.nav-item')) {
    const tab = btn.dataset.tab;
    const wrap = btn.querySelector('.nav-icon-wrap');
    if (wrap && NAV_ICON_MAP[tab]) {
      wrap.replaceChildren(createIcon(NAV_ICON_MAP[tab]));
    }
    btn.addEventListener('click', () => {
      state.activeTab = tab;
      renderApp();
    });
  }

  if (navAddBtn) {
    navAddBtn.replaceChildren(createIcon('plus'));
    navAddBtn.addEventListener('click', () => openUnifiedCreateModal('task'));
  }
}

function openUnifiedCreateModal(activeMode = 'task') {
  const ctx = {
    openDialog,
    closeDialog,
    showToast,
    onChanged: () => renderApp(),
    onRefresh: () => openUnifiedCreateModal('rutin')
  };

  const tabTaskBtn = el('button', {
    type: 'button',
    role: 'tab',
    'aria-selected': String(activeMode === 'task'),
    className: 'tab-btn',
    text: 'Tugas',
    onClick: () => openUnifiedCreateModal('task')
  });
  const tabRutinBtn = el('button', {
    type: 'button',
    role: 'tab',
    'aria-selected': String(activeMode === 'rutin'),
    className: 'tab-btn',
    text: 'Tugas Rutin',
    onClick: () => openUnifiedCreateModal('rutin')
  });

  const switcher = el('div', { className: 'tablist', role: 'tablist', 'aria-label': 'Pilih jenis tugas', style: 'align-self:flex-start;' },
    tabTaskBtn,
    tabRutinBtn
  );

  const panel = activeMode === 'rutin'
    ? buildRutinPanelNode(ctx)
    : buildTaskFormNode(null, ctx);

  openDialog(
    activeMode === 'rutin' ? 'Tambah Tugas Rutin' : 'Tambah Tugas Baru',
    el('div', { style: 'display:flex;flex-direction:column;gap:16px;' }, switcher, panel)
  );
}

export function showToast(message, type = 'info', action = null) {
  const item = el('div', { className: `toast ${type}` });
  if (action && action.label) {
    const btn = el('button', {
      type: 'button',
      className: 'toast-action',
      text: action.label,
      onClick: async () => {
        item.remove();
        await action.onClick();
      }
    });
    item.appendChild(el('div', { className: 'toast-row' }, el('span', { text: message }), btn));
  } else {
    item.textContent = message;
  }
  toastRegion.appendChild(item);
  setTimeout(() => item.remove(), action ? 6000 : 3500);
}

export function openDialog(title, contentNode) {
  dialogTitleEl.textContent = title;
  dialogBodyEl.replaceChildren(contentNode);
  dialogEl.showModal();
}

export function closeDialog() {
  dialogEl.close();
}

function renderSkeleton() {
  bottomNav.classList.add('hidden');
  mainEl.replaceChildren(
    el('div', { style: 'display:flex;flex-direction:column;gap:16px;margin-top:16px;' },
      el('div', { className: 'skeleton', style: 'height:48px;width:60%;' }),
      el('div', { className: 'skeleton', style: 'height:120px;' }),
      el('div', { className: 'skeleton', style: 'height:180px;' })
    )
  );
}

function renderError(message) {
  bottomNav.classList.add('hidden');
  mainEl.replaceChildren(
    el('section', { className: 'card', style: 'margin-top:32px;display:flex;flex-direction:column;gap:14px;' },
      el('h1', { className: 'section-title', text: 'Gagal Memuat Data' }),
      el('p', { className: 'hero-subtitle', text: message }),
      el('div', { style: 'display:flex;flex-wrap:wrap;gap:10px;' },
        el('button', {
          type: 'button',
          className: 'btn btn-primary',
          onClick: () => loadInitialData()
        }, 'Coba Lagi'),
        !isMockMode()
          ? el('button', {
            type: 'button',
            className: 'btn btn-secondary',
            onClick: () => {
              setMockMode(true);
              loadInitialData();
            }
          }, 'Gunakan Mode Demo (Mock)')
          : null
      )
    )
  );
}

function openPinLoginDialog(member, onSuccess, prefillPin = '') {
  const needsSetup = member.has_pin === false;
  const pinInput = el('input', {
    id: `pin-login-${Date.now()}`,
    name: 'pin',
    className: 'input',
    type: 'password',
    inputmode: 'numeric',
    pattern: '\\d{6}',
    maxlength: '6',
    required: true,
    autocomplete: 'one-time-code',
    placeholder: '••••••',
    value: prefillPin,
    style: 'letter-spacing:0.35em;text-align:center;font-weight:700;'
  });
  const submitBtn = el('button', {
    type: 'submit',
    className: 'btn btn-primary',
    text: needsSetup ? 'Simpan PIN & Masuk' : 'Masuk'
  });

  const hintText = needsSetup
    ? 'Anggota ini belum memiliki PIN. Buat PIN 6 angka untuk login pertama kali.'
    : isMockMode()
      ? `Mode Demo (Simulasi Lokal): PIN ${DEMO_ADMIN_ACCOUNT.pin} untuk ${member.nama}.`
      : 'Masukkan PIN 6 angka Anda.';

  const form = el('form', {
    style: 'display:flex;flex-direction:column;gap:14px;',
    onSubmit: async (e) => {
      e.preventDefault();
      const pin = pinInput.value.trim();
      if (!/^\d{6}$/.test(pin)) {
        showToast('PIN harus berupa 6 angka', 'error');
        pinInput.focus();
        return;
      }
      submitBtn.disabled = true;
      try {
        const res = await apiCall('loginAnggota', { id: member.id, pin });
        if (res?.member) {
          const idx = state.anggota.findIndex((a) => a.id === res.member.id);
          if (idx >= 0) state.anggota[idx] = res.member;
        }
        setCurrentUserId(member.id);
        closeDialog();
        showToast(`Selamat datang, ${member.nama}`, 'success');
        if (onSuccess) onSuccess(member);
        renderApp();
      } catch (err) {
        showToast(err.message, 'error');
        pinInput.value = '';
        pinInput.focus();
      } finally {
        submitBtn.disabled = false;
      }
    }
  },
  el('p', { className: 'hero-subtitle', text: hintText }),
  el('div', { className: 'field' },
    el('label', { className: 'field-label', for: pinInput.id, text: `PIN 6 Angka — ${member.nama}` }),
    pinInput
  ),
  submitBtn);

  openDialog(needsSetup ? 'Buat PIN Login' : 'Login Anggota', form);
  pinInput.focus();
}

function openAddMemberDialog(onSaved) {
  const idSuffix = Date.now();
  const nameInput = el('input', { id: `m-nama-${idSuffix}`, className: 'input', type: 'text', placeholder: 'Nama lengkap', required: true });
  const roleInput = el('input', { id: `m-jab-${idSuffix}`, className: 'input', type: 'text', placeholder: 'Jabatan (opsional)' });
  const pinInput = el('input', {
    id: `m-pin-${idSuffix}`,
    className: 'input',
    type: 'password',
    inputmode: 'numeric',
    pattern: '\\d{6}',
    maxlength: '6',
    required: true,
    autocomplete: 'new-password',
    placeholder: '6 angka (mis. 123456)'
  });
  const submitBtn = el('button', { type: 'submit', className: 'btn btn-primary', text: 'Simpan Anggota' });

  const form = el('form', {
    style: 'display:flex;flex-direction:column;gap:14px;',
    onSubmit: async (e) => {
      e.preventDefault();
      const nama = nameInput.value.trim();
      const pin = pinInput.value.trim();
      if (!nama) return;
      if (!/^\d{6}$/.test(pin)) {
        showToast('PIN harus berupa 6 angka', 'error');
        pinInput.focus();
        return;
      }
      submitBtn.disabled = true;
      try {
        const saved = await apiCall('saveAnggota', { nama, jabatan: roleInput.value.trim(), pin, aktif: true });
        state.anggota.push(saved);
        closeDialog();
        showToast('Anggota berhasil ditambahkan', 'success');
        if (onSaved) onSaved(saved);
        renderApp();
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        submitBtn.disabled = false;
      }
    }
  },
  el('div', { className: 'field' }, el('label', { className: 'field-label', for: nameInput.id, text: 'Nama Anggota *' }), nameInput),
  el('div', { className: 'field' }, el('label', { className: 'field-label', for: roleInput.id, text: 'Jabatan' }), roleInput),
  el('div', { className: 'field' }, el('label', { className: 'field-label', for: pinInput.id, text: 'PIN Login (6 Angka) *' }), pinInput),
  submitBtn);

  openDialog('Tambah Anggota', form);
}

function openUserSwitcherDialog() {
  const members = getActiveMembers();
  const list = el('div', { style: 'display:flex;flex-direction:column;gap:10px;' },
    members.map((m) =>
      el('button', {
        type: 'button',
        className: `btn ${m.id === state.currentUserId ? 'btn-primary' : 'btn-secondary'}`,
        style: 'justify-content:space-between;',
        onClick: () => {
          if (m.id === state.currentUserId) {
            closeDialog();
            return;
          }
          openPinLoginDialog(m);
        }
      }, m.nama, el('span', { style: 'font-size:12px;opacity:0.75;', text: m.jabatan || '' }))
    ),
    el('button', {
      type: 'button',
      className: 'btn btn-secondary',
      onClick: () => openAddMemberDialog((saved) => setCurrentUserId(saved.id))
    }, createIcon('plus'), 'Tambah Anggota Baru'),
    el('button', {
      type: 'button',
      className: 'btn btn-danger',
      onClick: () => {
        setCurrentUserId('');
        closeDialog();
        renderApp();
      }
    }, 'Keluar / Kunci Sesi')
  );
  openDialog('Ganti Pengguna', list);
}

function openSettingsDialog() {
  const kopInput = el('textarea', { className: 'textarea' });
  kopInput.value = state.pengaturan.kop_instansi || '';
  const tzInput = el('input', { className: 'input', type: 'text', value: state.pengaturan.zona_waktu || 'Asia/Jakarta' });
  const saveBtn = el('button', { type: 'submit', className: 'btn btn-primary', text: 'Simpan Pengaturan' });

  const form = el('form', {
    style: 'display:flex;flex-direction:column;gap:14px;',
    onSubmit: async (e) => {
      e.preventDefault();
      saveBtn.disabled = true;
      try {
        await apiCall('savePengaturan', { kunci: 'kop_instansi', nilai: kopInput.value });
        await apiCall('savePengaturan', { kunci: 'zona_waktu', nilai: tzInput.value.trim() || 'Asia/Jakarta' });
        state.pengaturan.kop_instansi = kopInput.value;
        state.pengaturan.zona_waktu = tzInput.value.trim() || 'Asia/Jakarta';
        closeDialog();
        showToast('Pengaturan disimpan', 'success');
        renderApp();
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        saveBtn.disabled = false;
      }
    }
  },
  el('label', { className: 'field' }, el('span', { className: 'field-label', text: 'Kop Instansi (PDF)' }), kopInput),
  el('label', { className: 'field' }, el('span', { className: 'field-label', text: 'Zona Waktu' }), tzInput),
  saveBtn);

  const mockActive = isMockMode();
  const modeBox = el('div', { style: 'display:flex;flex-direction:column;gap:10px;padding-top:12px;border-top:1px solid var(--border);' },
    el('span', { className: 'field-label', text: `Sumber Data: ${mockActive ? 'Mode Demo (Mock Lokal)' : 'Server API (/api)'}` }),
    el('div', { style: 'display:flex;flex-wrap:wrap;gap:8px;' },
      el('button', {
        type: 'button',
        className: 'btn btn-secondary',
        onClick: () => {
          setMockMode(!mockActive);
          closeDialog();
          loadInitialData();
        }
      }, mockActive ? 'Beralih ke API Server' : 'Aktifkan Mode Demo'),
      mockActive
        ? el('button', {
          type: 'button',
          className: 'btn btn-danger',
          onClick: () => {
            resetMockDb();
            closeDialog();
            loadInitialData();
          }
        }, 'Reset Data Demo')
        : null
    )
  );

  openDialog('Pengaturan', el('div', { style: 'display:flex;flex-direction:column;gap:16px;' }, form, modeBox));
}

function updateBottomNav() {
  for (const btn of bottomNav.querySelectorAll('.nav-item')) {
    btn.classList.toggle('active', btn.dataset.tab === state.activeTab);
  }
}

const CACHE_KEY = 'todo_kantor_swr_cache_v1';

function readSwrCache() {
  if (isMockMode()) return null;
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeSwrCache() {
  if (isMockMode()) return;
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({
      anggota: state.anggota,
      tugas: state.tugas,
      surat: state.surat,
      rutin: state.rutin,
      bukti: state.bukti,
      pengaturan: state.pengaturan
    }));
  } catch {
    // Abaikan jika penyimpanan penuh
  }
}

function applyDataSnapshot(data) {
  state.anggota = data.anggota || [];
  state.tugas = data.tugas || [];
  state.surat = data.surat || [];
  state.rutin = data.rutin || [];
  state.bukti = data.bukti || [];
  state.pengaturan = data.pengaturan || {};
  state.loaded = true;
}

export function renderApp() {
  if (state.loading) return renderSkeleton();
  if (state.error) return renderError(state.error);
  if (state.loaded) writeSwrCache();

  const currentUser = getActiveMembers().find((m) => m.id === state.currentUserId);
  if (!currentUser) {
    bottomNav.classList.add('hidden');
    renderNamePicker(mainEl, {
      onSelectUser: (member) => openPinLoginDialog(member),
      onAddMember: () => openAddMemberDialog((saved) => setCurrentUserId(saved.id)),
      onAutofillDemo: async () => {
        if (!isMockMode()) {
          setMockMode(true);
          await loadInitialData();
        }
        const demoMember = getActiveMembers().find((m) => m.id === DEMO_ADMIN_ACCOUNT.id) || getActiveMembers()[0];
        if (demoMember) {
          openPinLoginDialog(demoMember, null, DEMO_ADMIN_ACCOUNT.pin);
          showToast('Akun demo terisi otomatis. Klik Masuk untuk mencoba.', 'info');
        }
      }
    });
    return;
  }

  bottomNav.classList.remove('hidden');
  updateBottomNav();

  switch (state.activeTab) {
    case 'home':
      renderHome(mainEl, {
        openDialog,
        closeDialog,
        showToast,
        onChanged: () => renderApp(),
        onOpenSettings: openSettingsDialog,
        onSwitchUser: openUserSwitcherDialog,
        onNavigate: (tab) => {
          state.activeTab = tab;
          renderApp();
        }
      });
      break;
    case 'tasks':
      renderTasks(mainEl, {
        openDialog,
        closeDialog,
        showToast,
        onChanged: () => renderApp(),
        onOpenSurat: () => openSuratModal({ openDialog, closeDialog, showToast, onChanged: () => renderApp() }),
        onOpenRutin: () => openRutinModal({ openDialog, closeDialog, showToast, onChanged: () => renderApp() })
      });
      break;
    case 'calendar':
      renderCalendar(mainEl, {
        openDialog,
        closeDialog,
        showToast,
        onChanged: () => renderApp()
      });
      break;
    case 'report':
      renderReport(mainEl, { showToast });
      break;
  }
}

async function loadInitialData() {
  state.error = null;
  const cached = readSwrCache();
  if (cached) {
    applyDataSnapshot(cached);
    state.loading = false;
    renderApp();
  } else {
    state.loading = true;
    renderApp();
  }

  try {
    const data = await apiCall('getAllData');
    applyDataSnapshot(data);
    writeSwrCache();
  } catch (err) {
    if (!cached) {
      state.error = err.message || 'Terjadi kesalahan saat memuat data.';
    }
  } finally {
    state.loading = false;
    renderApp();
  }
}

initNavIcons();
loadInitialData();
