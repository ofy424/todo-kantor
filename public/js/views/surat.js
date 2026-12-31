/**
 * Modal Surat Masuk dengan OCR otomatis (Google Drive API v3 via Apps Script)
 * dan fallback pengisian manual bila OCR gagal atau sebagian kolom tidak terbaca.
 */

import { state, el, getActiveMembers, createMultiPicPicker, todayStr } from '../state.js';
import { createIcon } from '../icons.js';
import { apiCall } from '../api.js';
import { prepareFileForUpload } from '../upload.js';

function checkDuplicateNomor(nomor) {
  const norm = String(nomor || '').toLowerCase().replace(/\s+/g, '');
  if (!norm) return false;
  return state.surat.some(
    (s) => String(s.nomor || '').toLowerCase().replace(/\s+/g, '') === norm
  );
}

export function openSuratModal({ openDialog, closeDialog, showToast, onChanged }) {
  const members = getActiveMembers();
  const idSuffix = Date.now();
  let preparedFile = null;

  const fileInput = el('input', {
    id: `s-file-${idSuffix}`,
    name: 'file',
    type: 'file',
    accept: 'image/jpeg,image/png,image/webp,application/pdf',
    className: 'input'
  });

  const ocrBtn = el('button', {
    type: 'button',
    className: 'btn btn-secondary',
    disabled: true
  }, createIcon('search'), 'Jalankan OCR Surat');

  const ocrStatus = el('p', { className: 'hero-subtitle', text: 'Unggah foto atau PDF surat (maks 5 MB), lalu klik Jalankan OCR atau isi manual.' });

  const dupWarning = el('div', {
    className: 'toast error hidden',
    role: 'alert',
    text: 'Peringatan: Nomor surat ini sudah pernah tercatat sebelumnya!'
  });

  const nomorInput = el('input', { id: `s-nomor-${idSuffix}`, name: 'nomor', className: 'input', type: 'text', placeholder: 'Contoh: 005/123/Setda/2025' });
  const tglSuratInput = el('input', { id: `s-tgl-surat-${idSuffix}`, name: 'tgl_surat', className: 'input', type: 'date' });
  const tglTerimaInput = el('input', { id: `s-tgl-terima-${idSuffix}`, name: 'tgl_terima', className: 'input', type: 'date', value: todayStr() });
  const pengirimInput = el('input', { id: `s-pengirim-${idSuffix}`, name: 'pengirim', className: 'input', type: 'text', placeholder: 'Instansi / pengirim' });
  const perihalInput = el('input', { id: `s-perihal-${idSuffix}`, name: 'perihal', className: 'input', type: 'text', required: true, placeholder: 'Perihal surat (menjadi judul tugas)' });

  const picPicker = createMultiPicPicker({
    members,
    selectedPicStr: state.currentUserId
  });

  const tenggatInput = el('input', { id: `s-tenggat-${idSuffix}`, name: 'tenggat', className: 'input', type: 'date', value: todayStr() });
  const prioritasSelect = el('select', { id: `s-prio-${idSuffix}`, name: 'prioritas', className: 'select' },
    ['Tinggi', 'Sedang', 'Rendah'].map((p) => el('option', { value: p, text: p, selected: p === 'Sedang' }))
  );

  const checkDup = () => {
    const isDup = checkDuplicateNomor(nomorInput.value);
    dupWarning.classList.toggle('hidden', !isDup);
  };
  nomorInput.addEventListener('input', checkDup);

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    preparedFile = null;
    if (!file) {
      ocrBtn.disabled = true;
      return;
    }
    try {
      preparedFile = await prepareFileForUpload(file);
      ocrBtn.disabled = false;
      ocrStatus.textContent = `File siap (${preparedFile.nama_file}). Klik Jalankan OCR Surat atau isi form manual.`;
    } catch (err) {
      ocrBtn.disabled = true;
      showToast(err.message, 'error');
    }
  });

  ocrBtn.addEventListener('click', async () => {
    if (!preparedFile) return;
    ocrBtn.disabled = true;
    ocrStatus.textContent = 'Sedang memproses OCR via Google Drive...';
    try {
      const res = await apiCall('ocrSurat', preparedFile);
      nomorInput.value = res.nomor || '';
      tglSuratInput.value = res.tgl_surat || '';
      pengirimInput.value = res.pengirim || '';
      perihalInput.value = res.perihal || '';
      checkDup();
      if (res.duplicateWarning) {
        dupWarning.classList.remove('hidden');
      }
      ocrStatus.textContent = 'OCR selesai. Periksa dan koreksi kolom di bawah sebelum menyimpan.';
      showToast('Hasil OCR diisi ke form. Silakan periksa kembali.', 'success');
    } catch (err) {
      ocrStatus.textContent = `OCR gagal (${err.message}). Silakan isi kolom secara manual.`;
      showToast('OCR gagal, silakan isi manual', 'error');
    } finally {
      ocrBtn.disabled = false;
    }
  });

  const confirmCheck = el('input', { id: `s-confirm-${idSuffix}`, type: 'checkbox', required: true });
  const saveBtn = el('button', { type: 'submit', className: 'btn btn-primary', text: 'Simpan Surat & Buat Tugas' });

  const form = el('form', {
    style: 'display:flex;flex-direction:column;gap:12px;',
    onSubmit: async (e) => {
      e.preventDefault();
      if (!perihalInput.value.trim()) {
        perihalInput.focus();
        return;
      }
      if (!confirmCheck.checked) {
        confirmCheck.focus();
        return;
      }
      saveBtn.disabled = true;
      try {
        const res = await apiCall('saveSurat', {
          nomor: nomorInput.value.trim(),
          tgl_surat: tglSuratInput.value,
          tgl_terima: tglTerimaInput.value || todayStr(),
          pengirim: pengirimInput.value.trim(),
          perihal: perihalInput.value.trim(),
          pic_id: picPicker.getValue(),
          tenggat: tenggatInput.value,
          prioritas: prioritasSelect.value,
          ...(preparedFile || {})
        });
        if (res.surat) state.surat.push(res.surat);
        if (res.tugas) state.tugas.unshift(res.tugas);
        closeDialog();
        showToast('Surat disimpan & tugas otomatis dibuat', 'success');
        onChanged();
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        saveBtn.disabled = false;
      }
    }
  },
  el('div', { className: 'field' },
    el('label', { className: 'field-label', for: fileInput.id, text: 'File Surat (JPG, PNG, WebP, PDF maks 5 MB)' }),
    fileInput
  ),
  ocrBtn,
  ocrStatus,
  dupWarning,
  el('div', { className: 'field' },
    el('label', { className: 'field-label', for: nomorInput.id, text: 'Nomor Surat' }),
    nomorInput
  ),
  el('div', { className: 'filter-grid', style: 'grid-template-columns:repeat(2,minmax(0,1fr));' },
    el('div', { className: 'field' },
      el('label', { className: 'field-label', for: tglSuratInput.id, text: 'Tanggal Surat' }),
      tglSuratInput
    ),
    el('div', { className: 'field' },
      el('label', { className: 'field-label', for: tglTerimaInput.id, text: 'Tanggal Diterima' }),
      tglTerimaInput
    )
  ),
  el('div', { className: 'field' },
    el('label', { className: 'field-label', for: pengirimInput.id, text: 'Pengirim' }),
    pengirimInput
  ),
  el('div', { className: 'field' },
    el('label', { className: 'field-label', for: perihalInput.id, text: 'Perihal (Judul Tugas) *' }),
    perihalInput
  ),
  picPicker.element,
  el('div', { className: 'filter-grid', style: 'grid-template-columns:repeat(2,minmax(0,1fr));' },
    el('div', { className: 'field' },
      el('label', { className: 'field-label', for: tenggatInput.id, text: 'Tenggat' }),
      tenggatInput
    ),
    el('div', { className: 'field' },
      el('label', { className: 'field-label', for: prioritasSelect.id, text: 'Prioritas' }),
      prioritasSelect
    )
  ),
  el('label', { style: 'display:flex;align-items:center;gap:10px;min-height:44px;cursor:pointer;font-size:13px;' },
    confirmCheck,
    el('span', { text: 'Saya sudah memeriksa dan mengoreksi hasil isi surat.' })
  ),
  saveBtn);

  openDialog('Catat Surat Masuk (OCR)', form);
}
