/**
 * Utilitas validasi, kompresi foto di browser, dan pembacaan file (maks 5 MB).
 */

export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf'
]);

export function validateUploadFile(file) {
  if (!file) throw new Error('Pilih file terlebih dahulu');
  if (!ALLOWED_MIME_TYPES.has(file.type)) {
    throw new Error('Format file harus JPG, PNG, WebP, atau PDF.');
  }
  if (file.type === 'application/pdf' && file.size > MAX_FILE_BYTES) {
    throw new Error('Ukuran PDF maksimal 5 MB.');
  }
  // Untuk gambar, cek batas awal wajar (25 MB) sebelum kompresi
  if (file.size > 25 * 1024 * 1024) {
    throw new Error('Ukuran gambar terlalu besar (maksimal 25 MB sebelum kompresi).');
  }
}

function readAsDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Gagal membaca file'));
    reader.readAsDataURL(blob);
  });
}

function loadImage(dataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal memuat gambar untuk kompresi'));
    img.src = dataUrl;
  });
}

/**
 * Mengompres foto (JPG/PNG/WebP) di browser agar hemat bandwidth & di bawah 5 MB.
 * PDF langsung dibaca apa adanya.
 */
export async function prepareFileForUpload(file) {
  validateUploadFile(file);

  if (file.type === 'application/pdf') {
    const dataUrl = await readAsDataUrl(file);
    return {
      nama_file: file.name,
      mime_type: file.type,
      file_base64: dataUrl.split(',')[1] || ''
    };
  }

  const rawDataUrl = await readAsDataUrl(file);
  const img = await loadImage(rawDataUrl);

  const maxDim = 1600;
  let { width, height } = img;
  if (width > maxDim || height > maxDim) {
    const ratio = Math.min(maxDim / width, maxDim / height);
    width = Math.round(width * ratio);
    height = Math.round(height * ratio);
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, width, height);

  const outMime = file.type === 'image/png' ? 'image/webp' : file.type;
  let quality = 0.82;
  let compressedDataUrl = canvas.toDataURL(outMime, quality);

  // Turunkan kualitas jika masih melebihi 5 MB
  while (compressedDataUrl.length * 0.75 > MAX_FILE_BYTES && quality > 0.35) {
    quality -= 0.15;
    compressedDataUrl = canvas.toDataURL('image/jpeg', quality);
  }

  if (compressedDataUrl.length * 0.75 > MAX_FILE_BYTES) {
    throw new Error('Hasil kompresi gambar masih melebihi 5 MB.');
  }

  return {
    nama_file: file.name,
    mime_type: outMime,
    file_base64: compressedDataUrl.split(',')[1] || ''
  };
}
