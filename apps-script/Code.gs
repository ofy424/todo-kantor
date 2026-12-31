/**
 * Code.gs — API Web App Google Apps Script untuk Todo Kantor.
 * Semua request POST harus menyertakan { secret, action, data }.
 */

var MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
var ALLOWED_MIME_TYPES = {
  'image/jpeg': true,
  'image/png': true,
  'image/webp': true,
  'application/pdf': true
};
var VALID_STATUS = {
  Belum: true,
  Proses: true,
  Selesai: true,
  Batal: true
};
var VALID_PRIORITAS = {
  Rendah: true,
  Sedang: true,
  Tinggi: true
};

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse_({ ok: false, error: 'Request kosong' });
    }

    var payload;
    try {
      payload = JSON.parse(e.postData.contents);
    } catch (err) {
      return jsonResponse_({ ok: false, error: 'Format JSON tidak valid' });
    }

    var props = PropertiesService.getScriptProperties();
    var expectedSecret = props.getProperty('GAS_SECRET') || '';
    if (!expectedSecret || !constantTimeEqual_(String(payload.secret || ''), expectedSecret)) {
      return jsonResponse_({ ok: false, error: 'Unauthorized' });
    }

    var action = String(payload.action || '');
    var data = payload.data || {};

    switch (action) {
      case 'ping':
        return jsonResponse_({ ok: true, data: { status: 'ok', time: new Date().toISOString() } });
      case 'getAllData':
        return jsonResponse_({ ok: true, data: handleGetAllData_() });
      case 'saveTugas':
        return jsonResponse_({ ok: true, data: withLock_(function () { return handleSaveTugas_(data); }) });
      case 'deleteTugas':
        return jsonResponse_({ ok: true, data: withLock_(function () { return handleDeleteTugas_(data); }) });
      case 'uploadBukti':
        return jsonResponse_({ ok: true, data: withLock_(function () { return handleUploadBukti_(data); }) });
      case 'getFile':
        return jsonResponse_({ ok: true, data: handleGetFile_(data) });
      case 'ocrSurat':
        return jsonResponse_({ ok: true, data: handleOcrSurat_(data) });
      case 'saveSurat':
        return jsonResponse_({ ok: true, data: withLock_(function () { return handleSaveSurat_(data); }) });
      case 'saveRutin':
        return jsonResponse_({ ok: true, data: withLock_(function () { return handleSaveRutin_(data); }) });
      case 'deleteRutin':
        return jsonResponse_({ ok: true, data: withLock_(function () { return handleDeleteRutin_(data); }) });
      case 'runDailyRoutineTasks':
        return jsonResponse_({ ok: true, data: withLock_(function () { return generateDailyRoutineTasks_(); }) });
      case 'saveAnggota':
        return jsonResponse_({ ok: true, data: withLock_(function () { return handleSaveAnggota_(data); }) });
      case 'loginAnggota':
        return jsonResponse_({ ok: true, data: withLock_(function () { return handleLoginAnggota_(data); }) });
      case 'savePengaturan':
        return jsonResponse_({ ok: true, data: withLock_(function () { return handleSavePengaturan_(data); }) });
      default:
        return jsonResponse_({ ok: false, error: 'Action tidak dikenal: ' + action });
    }
  } catch (err) {
    return jsonResponse_({ ok: false, error: err && err.message ? err.message : String(err) });
  }
}

function jsonResponse_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function constantTimeEqual_(a, b) {
  if (a.length !== b.length) return false;
  var diff = 0;
  for (var i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

function getSpreadsheet_() {
  var ssId = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  if (ssId) return SpreadsheetApp.openById(ssId);
  var active = SpreadsheetApp.getActiveSpreadsheet();
  if (!active) throw new Error('Spreadsheet belum diinisialisasi. Jalankan setup() terlebih dahulu.');
  return active;
}

function getSheetObjects_(ss, sheetName) {
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() < 2) return [];
  var values = sheet.getDataRange().getValues();
  var headers = values[0];
  var rows = [];
  for (var r = 1; r < values.length; r++) {
    var row = values[r];
    var obj = { _rowIndex: r + 1 };
    var hasValue = false;
    for (var c = 0; c < headers.length; c++) {
      var val = row[c];
      if (val instanceof Date) {
        val = val.toISOString();
      }
      if (val !== '' && val !== null && val !== undefined) hasValue = true;
      obj[headers[c]] = unescapeFormula_(val);
    }
    if (hasValue) rows.push(obj);
  }
  return rows;
}

function sanitizeCell_(val) {
  if (val === null || val === undefined) return '';
  if (typeof val === 'boolean' || typeof val === 'number') return val;
  var s = String(val);
  if (/^[=+\-@\t\r]/.test(s)) {
    return "'" + s;
  }
  return s;
}

function unescapeFormula_(val) {
  if (typeof val === 'string' && val.length > 1 && val.charAt(0) === "'" && /^[=+\-@\t\r]/.test(val.charAt(1))) {
    return val.substring(1);
  }
  return val;
}

function nowIso_() {
  return new Date().toISOString();
}

function todayLocal_(tz) {
  return Utilities.formatDate(new Date(), tz || 'Asia/Jakarta', 'yyyy-MM-dd');
}

function getTimezone_(ss) {
  var settings = getSheetObjects_(ss, 'Pengaturan');
  for (var i = 0; i < settings.length; i++) {
    if (settings[i].kunci === 'zona_waktu' && settings[i].nilai) {
      return String(settings[i].nilai);
    }
  }
  return 'Asia/Jakarta';
}

function handleGetAllData_() {
  var ss = getSpreadsheet_();
  var anggota = getSheetObjects_(ss, 'Anggota');
  var allTugas = getSheetObjects_(ss, 'Tugas');
  var tugas = [];
  for (var i = 0; i < allTugas.length; i++) {
    var del = allTugas[i].dihapus;
    if (del === true || del === 'true' || del === 'TRUE') continue;
    tugas.push(stripRowMeta_(allTugas[i]));
  }
  var surat = getSheetObjects_(ss, 'Surat').map(stripRowMeta_);
  var rutin = getSheetObjects_(ss, 'Rutin').map(stripRowMeta_);
  var bukti = getSheetObjects_(ss, 'Bukti').map(stripRowMeta_);
  var pengaturanRows = getSheetObjects_(ss, 'Pengaturan');
  var pengaturan = {};
  for (var j = 0; j < pengaturanRows.length; j++) {
    if (pengaturanRows[j].kunci) {
      pengaturan[pengaturanRows[j].kunci] = pengaturanRows[j].nilai;
    }
  }

  return {
    anggota: anggota.map(publicMember_),
    tugas: tugas,
    surat: surat,
    rutin: rutin,
    bukti: bukti,
    pengaturan: pengaturan
  };
}

function publicMember_(obj) {
  var clean = stripRowMeta_(obj);
  var hasPin = Boolean(clean.pin_hash);
  delete clean.pin_hash;
  clean.has_pin = hasPin;
  return clean;
}

function stripRowMeta_(obj) {
  var copy = {};
  for (var k in obj) {
    if (k !== '_rowIndex' && Object.prototype.hasOwnProperty.call(obj, k)) {
      copy[k] = obj[k];
    }
  }
  return copy;
}

function upsertRowById_(sheet, headers, record) {
  var id = String(record.id || '');
  if (!id) throw new Error('ID tidak boleh kosong');
  var values = sheet.getDataRange().getValues();
  var idCol = headers.indexOf('id');
  var targetRow = -1;
  for (var r = 1; r < values.length; r++) {
    if (String(values[r][idCol]) === id) {
      targetRow = r + 1;
      break;
    }
  }

  var rowValues = [];
  for (var c = 0; c < headers.length; c++) {
    var key = headers[c];
    rowValues.push(sanitizeCell_(record[key] !== undefined ? record[key] : ''));
  }

  if (targetRow > 0) {
    sheet.getRange(targetRow, 1, 1, headers.length).setValues([rowValues]);
  } else {
    sheet.appendRow(rowValues);
  }
}

function handleSaveTugas_(data) {
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName('Tugas');
  var headers = SHEET_SCHEMAS.Tugas;
  var judul = String(data.judul || '').trim();
  if (!judul) throw new Error('Judul tugas wajib diisi');

  var status = String(data.status || 'Belum');
  if (!VALID_STATUS[status]) throw new Error('Status tidak valid');

  var prioritas = String(data.prioritas || 'Sedang');
  if (!VALID_PRIORITAS[prioritas]) prioritas = 'Sedang';

  var progres = Number(data.progres);
  if (isNaN(progres) || progres < 0) progres = 0;
  if (progres > 100) progres = 100;

  var now = nowIso_();
  var existingList = getSheetObjects_(ss, 'Tugas');
  var existing = null;
  var id = data.id ? String(data.id) : Utilities.getUuid();
  for (var i = 0; i < existingList.length; i++) {
    if (String(existingList[i].id) === id) {
      existing = existingList[i];
      break;
    }
  }

  var selesaiPada = existing ? String(existing.selesai_pada || '') : '';
  if (status === 'Selesai') {
    progres = 100;
    if (!selesaiPada) selesaiPada = now;
  } else {
    selesaiPada = '';
  }

  var record = {
    id: id,
    judul: judul,
    deskripsi: String(data.deskripsi || ''),
    kategori: String(data.kategori || ''),
    prioritas: prioritas,
    pic_id: String(data.pic_id || ''),
    tenggat: String(data.tenggat || ''),
    status: status,
    progres: progres,
    sumber: String(data.sumber || (existing ? existing.sumber : 'Manual') || 'Manual'),
    surat_id: String(data.surat_id !== undefined ? data.surat_id : (existing ? existing.surat_id : '')),
    rutin_id: String(data.rutin_id !== undefined ? data.rutin_id : (existing ? existing.rutin_id : '')),
    periode_rutin: String(data.periode_rutin !== undefined ? data.periode_rutin : (existing ? existing.periode_rutin : '')),
    dibuat_pada: existing && existing.dibuat_pada ? existing.dibuat_pada : now,
    diubah_pada: now,
    selesai_pada: selesaiPada,
    dihapus: false
  };

  upsertRowById_(sheet, headers, record);
  return record;
}

function handleDeleteTugas_(data) {
  var id = String(data.id || '');
  if (!id) throw new Error('ID tugas wajib diisi');
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName('Tugas');
  var rows = getSheetObjects_(ss, 'Tugas');
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i].id) === id) {
      var colDihapus = SHEET_SCHEMAS.Tugas.indexOf('dihapus') + 1;
      var colDiubah = SHEET_SCHEMAS.Tugas.indexOf('diubah_pada') + 1;
      sheet.getRange(rows[i]._rowIndex, colDihapus).setValue(true);
      sheet.getRange(rows[i]._rowIndex, colDiubah).setValue(nowIso_());
      return { id: id, dihapus: true };
    }
  }
  throw new Error('Tugas tidak ditemukan');
}

function decodeAndValidateFile_(base64Str, mimeType, fileName) {
  if (!ALLOWED_MIME_TYPES[mimeType]) {
    throw new Error('Tipe file tidak didukung. Gunakan JPG, PNG, WebP, atau PDF.');
  }
  if (!base64Str) {
    throw new Error('Data file kosong');
  }
  var cleanBase64 = String(base64Str).replace(/^data:[^;]+;base64,/, '');
  var bytes = Utilities.base64Decode(cleanBase64);
  if (bytes.length > MAX_UPLOAD_BYTES) {
    throw new Error('Ukuran file melebihi batas 5 MB');
  }
  return Utilities.newBlob(bytes, mimeType, fileName || 'file');
}

function handleUploadBukti_(data) {
  var tugasId = String(data.tugas_id || '');
  if (!tugasId) throw new Error('tugas_id wajib diisi');
  var namaFile = String(data.nama_file || 'bukti').slice(0, 120);
  var mimeType = String(data.mime_type || '');
  var diunggahOleh = String(data.diunggah_oleh || '');

  var blob = decodeAndValidateFile_(data.file_base64, mimeType, namaFile);
  var props = PropertiesService.getScriptProperties();
  var folderId = props.getProperty('DRIVE_FOLDER_BUKTI_ID');
  var folder = folderId ? DriveApp.getFolderById(folderId) : DriveApp.getRootFolder();
  var file = folder.createFile(blob);

  var ss = getSpreadsheet_();
  var record = {
    id: Utilities.getUuid(),
    tugas_id: tugasId,
    file_id: file.getId(),
    nama_file: namaFile,
    tipe: mimeType,
    diunggah_oleh: diunggahOleh,
    waktu: nowIso_()
  };
  upsertRowById_(ss.getSheetByName('Bukti'), SHEET_SCHEMAS.Bukti, record);
  return record;
}

function handleGetFile_(data) {
  var fileId = String(data.file_id || '');
  if (!fileId) throw new Error('file_id wajib diisi');

  var ss = getSpreadsheet_();
  var bukti = getSheetObjects_(ss, 'Bukti');
  var surat = getSheetObjects_(ss, 'Surat');
  var allowed = false;
  for (var i = 0; i < bukti.length; i++) {
    if (String(bukti[i].file_id) === fileId) {
      allowed = true;
      break;
    }
  }
  if (!allowed) {
    for (var j = 0; j < surat.length; j++) {
      if (String(surat[j].file_id) === fileId) {
        allowed = true;
        break;
      }
    }
  }
  if (!allowed) {
    throw new Error('Akses file ditolak: file tidak terdaftar');
  }

  var file = DriveApp.getFileById(fileId);
  var blob = file.getBlob();
  return {
    file_id: fileId,
    nama_file: file.getName(),
    mime_type: blob.getContentType(),
    base64: Utilities.base64Encode(blob.getBytes())
  };
}

function handleOcrSurat_(data) {
  var mimeType = String(data.mime_type || '');
  var namaFile = String(data.nama_file || 'surat');
  var blob = decodeAndValidateFile_(data.file_base64, mimeType, namaFile);

  var tempDocId = null;
  var rawText = '';
  try {
    var resource = {
      name: 'OCR_TEMP_' + Utilities.getUuid(),
      mimeType: 'application/vnd.google-apps.document'
    };
    var created = Drive.Files.create(resource, blob, { ocrLanguage: 'id' });
    tempDocId = created.id;
    var doc = DocumentApp.openById(tempDocId);
    rawText = doc.getBody().getText() || '';
  } finally {
    if (tempDocId) {
      try {
        Drive.Files.remove(tempDocId);
      } catch (cleanupErr) {
        try {
          DriveApp.getFileById(tempDocId).setTrashed(true);
        } catch (ignored) {}
      }
    }
  }

  var parsed = parseSuratIndonesia_(rawText);
  var duplicate = false;
  if (parsed.nomor) {
    var ss = getSpreadsheet_();
    var suratList = getSheetObjects_(ss, 'Surat');
    var normTarget = parsed.nomor.toLowerCase().replace(/\s+/g, '');
    for (var i = 0; i < suratList.length; i++) {
      var existingNum = String(suratList[i].nomor || '').toLowerCase().replace(/\s+/g, '');
      if (existingNum && existingNum === normTarget) {
        duplicate = true;
        break;
      }
    }
  }

  return {
    nomor: parsed.nomor,
    tgl_surat: parsed.tgl_surat,
    pengirim: parsed.pengirim,
    perihal: parsed.perihal,
    duplicateWarning: duplicate,
    rawLength: rawText.length
  };
}

function parseSuratIndonesia_(text) {
  var lines = String(text || '')
    .split(/\r?\n/)
    .map(function (l) { return l.trim(); })
    .filter(function (l) { return l.length > 0; });

  var nomor = '';
  var nomorMatch = text.match(/(?:Nomor|No\.?)\s*[:\-]\s*([^\r\n]+)/i);
  if (nomorMatch && nomorMatch[1]) {
    var cand = nomorMatch[1].trim();
    if (cand.length <= 80 && !/^(lampiran|hal|perihal)/i.test(cand)) {
      nomor = cand;
    }
  }

  var perihal = '';
  var perihalMatch = text.match(/(?:Perihal|Hal)\s*[:\-]\s*([^\r\n]+)/i);
  if (perihalMatch && perihalMatch[1]) {
    perihal = perihalMatch[1].trim();
  }

  var tglSurat = parseIndonesianDate_(text);

  // Pengirim dari baris atas (kop instansi), hindari baris tanggal/nomor
  var pengirim = '';
  for (var i = 0; i < Math.min(lines.length, 5); i++) {
    var line = lines[i];
    if (/^(nomor|no\.?|lampiran|hal|perihal|tanggal|kepada|yth)/i.test(line)) break;
    if (line.length >= 4 && !/^\d+$/.test(line)) {
      pengirim = line;
      break;
    }
  }

  return {
    nomor: nomor,
    tgl_surat: tglSurat,
    pengirim: pengirim,
    perihal: perihal
  };
}

function parseIndonesianDate_(text) {
  var months = {
    januari: '01', jan: '01',
    februari: '02', feb: '02', pebruari: '02',
    maret: '03', mar: '03',
    april: '04', apr: '04',
    mei: '05',
    juni: '06', jun: '06',
    juli: '07', jul: '07',
    agustus: '08', ags: '08', agt: '08',
    september: '09', sep: '09', sept: '09',
    oktober: '10', okt: '10',
    november: '11', nov: '11', nopember: '11',
    desember: '12', des: '12'
  };
  var m = String(text || '').match(/\b(\d{1,2})\s+(Januari|Jan|Februari|Feb|Pebruari|Maret|Mar|April|Apr|Mei|Juni|Jun|Juli|Jul|Agustus|Ags|Agt|September|Sep|Sept|Oktober|Okt|November|Nov|Nopember|Desember|Des)\s+(20\d{2})\b/i);
  if (!m) return '';
  var day = ('0' + parseInt(m[1], 10)).slice(-2);
  var mon = months[m[2].toLowerCase()];
  var year = m[3];
  if (!mon) return '';
  return year + '-' + mon + '-' + day;
}

function handleSaveSurat_(data) {
  var perihal = String(data.perihal || '').trim();
  if (!perihal) throw new Error('Perihal surat wajib diisi');

  var ss = getSpreadsheet_();
  var tz = getTimezone_(ss);
  var nomor = String(data.nomor || '').trim();
  var tglSurat = String(data.tgl_surat || '').trim();
  var tglTerima = String(data.tgl_terima || todayLocal_(tz)).trim();
  var pengirim = String(data.pengirim || '').trim();

  var fileId = String(data.file_id || '');
  if (!fileId && data.file_base64) {
    var blob = decodeAndValidateFile_(
      data.file_base64,
      String(data.mime_type || ''),
      String(data.nama_file || 'surat')
    );
    var props = PropertiesService.getScriptProperties();
    var folderId = props.getProperty('DRIVE_FOLDER_SURAT_ID');
    var folder = folderId ? DriveApp.getFolderById(folderId) : DriveApp.getRootFolder();
    fileId = folder.createFile(blob).getId();
  }

  var suratId = Utilities.getUuid();
  var suratRecord = {
    id: suratId,
    nomor: nomor,
    tgl_surat: tglSurat,
    tgl_terima: tglTerima,
    pengirim: pengirim,
    perihal: perihal,
    file_id: fileId
  };
  upsertRowById_(ss.getSheetByName('Surat'), SHEET_SCHEMAS.Surat, suratRecord);

  // Otomatis buat tugas berjudul perihal, sumber "Surat"
  var tugasRecord = handleSaveTugas_({
    judul: perihal,
    deskripsi: (nomor ? 'No. Surat: ' + nomor + '\n' : '') + (pengirim ? 'Pengirim: ' + pengirim : ''),
    kategori: 'Surat Masuk',
    prioritas: data.prioritas || 'Sedang',
    pic_id: data.pic_id || '',
    tenggat: data.tenggat || '',
    status: 'Belum',
    progres: 0,
    sumber: 'Surat',
    surat_id: suratId
  });

  return { surat: suratRecord, tugas: tugasRecord };
}

function handleSaveRutin_(data) {
  var judul = String(data.judul || '').trim();
  if (!judul) throw new Error('Judul tugas rutin wajib diisi');
  var frekuensi = String(data.frekuensi || 'harian').toLowerCase();
  if (frekuensi !== 'harian' && frekuensi !== 'mingguan' && frekuensi !== 'bulanan') {
    throw new Error('Frekuensi harus harian, mingguan, atau bulanan');
  }

  var ss = getSpreadsheet_();
  var record = {
    id: data.id ? String(data.id) : Utilities.getUuid(),
    judul: judul,
    frekuensi: frekuensi,
    hari_atau_tanggal: String(data.hari_atau_tanggal || ''),
    pic_id: String(data.pic_id || ''),
    prioritas: VALID_PRIORITAS[data.prioritas] ? data.prioritas : 'Sedang',
    aktif: data.aktif !== false && data.aktif !== 'false'
  };
  upsertRowById_(ss.getSheetByName('Rutin'), SHEET_SCHEMAS.Rutin, record);
  return record;
}

function handleDeleteRutin_(data) {
  var id = String(data.id || '');
  if (!id) throw new Error('ID rutin wajib diisi');
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName('Rutin');
  var rows = getSheetObjects_(ss, 'Rutin');
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i].id) === id) {
      var colAktif = SHEET_SCHEMAS.Rutin.indexOf('aktif') + 1;
      sheet.getRange(rows[i]._rowIndex, colAktif).setValue(false);
      return { id: id, aktif: false };
    }
  }
  throw new Error('Tugas rutin tidak ditemukan');
}

function runDailyRoutineTasks() {
  return withLock_(function () {
    return generateDailyRoutineTasks_();
  });
}

function generateDailyRoutineTasks_() {
  var ss = getSpreadsheet_();
  var tz = getTimezone_(ss);
  var now = new Date();
  var dateStr = Utilities.formatDate(now, tz, 'yyyy-MM-dd');
  var year = parseInt(Utilities.formatDate(now, tz, 'yyyy'), 10);
  var month = parseInt(Utilities.formatDate(now, tz, 'MM'), 10);
  var dayOfMonth = parseInt(Utilities.formatDate(now, tz, 'dd'), 10);
  var isoDayOfWeek = parseInt(Utilities.formatDate(now, tz, 'u'), 10); // 1=Mon..7=Sun
  var isoWeek = Utilities.formatDate(now, tz, 'yyyy-ww');
  var monthStr = Utilities.formatDate(now, tz, 'yyyy-MM');
  var lastDayOfMonth = new Date(year, month, 0).getDate();

  var rutinList = getSheetObjects_(ss, 'Rutin');
  var existingTugas = getSheetObjects_(ss, 'Tugas');
  var existingKeys = {};
  for (var i = 0; i < existingTugas.length; i++) {
    var t = existingTugas[i];
    if (t.dihapus === true || t.dihapus === 'true') continue;
    if (t.rutin_id && t.periode_rutin) {
      existingKeys[String(t.rutin_id) + '|' + String(t.periode_rutin)] = true;
    }
  }

  var dayNameMap = {
    senin: 1, selasa: 2, rabu: 3, kamis: 4, jumat: 5, "jum'at": 5, sabtu: 6, minggu: 7
  };

  var created = [];
  for (var j = 0; j < rutinList.length; j++) {
    var r = rutinList[j];
    if (r.aktif !== true && r.aktif !== 'true' && r.aktif !== 'TRUE') continue;

    var freq = String(r.frekuensi || '').toLowerCase();
    var target = String(r.hari_atau_tanggal || '').trim().toLowerCase();
    var periode = '';
    var shouldRun = false;

    if (freq === 'harian') {
      periode = dateStr;
      shouldRun = true;
    } else if (freq === 'mingguan') {
      var targetDay = dayNameMap[target] || parseInt(target, 10);
      if (targetDay === isoDayOfWeek) {
        periode = isoWeek;
        shouldRun = true;
      }
    } else if (freq === 'bulanan') {
      var reqDate = parseInt(target, 10);
      if (!isNaN(reqDate) && reqDate >= 1) {
        var effectiveDate = Math.min(reqDate, lastDayOfMonth);
        if (dayOfMonth === effectiveDate) {
          periode = monthStr;
          shouldRun = true;
        }
      }
    }

    if (!shouldRun) continue;
    var key = String(r.id) + '|' + periode;
    if (existingKeys[key]) continue;

    var newTugas = handleSaveTugas_({
      judul: r.judul,
      kategori: 'Rutin',
      prioritas: r.prioritas || 'Sedang',
      pic_id: r.pic_id || '',
      tenggat: dateStr,
      status: 'Belum',
      progres: 0,
      sumber: 'Rutin',
      rutin_id: r.id,
      periode_rutin: periode
    });
    existingKeys[key] = true;
    created.push(newTugas);
  }

  return { date: dateStr, createdCount: created.length, created: created };
}

function hashPin_(memberId, pin) {
  var raw = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    String(memberId) + ':' + String(pin),
    Utilities.Charset.UTF_8
  );
  var hex = '';
  for (var i = 0; i < raw.length; i++) {
    var b = (raw[i] + 256) % 256;
    hex += ('0' + b.toString(16)).slice(-2);
  }
  return hex;
}

function validatePinFormat_(pin) {
  var s = String(pin || '').trim();
  if (!/^\d{6}$/.test(s)) {
    throw new Error('PIN harus berupa 6 angka');
  }
  return s;
}

function handleSaveAnggota_(data) {
  var nama = String(data.nama || '').trim();
  if (!nama) throw new Error('Nama anggota wajib diisi');
  var ss = getSpreadsheet_();
  var id = data.id ? String(data.id) : Utilities.getUuid();
  var existingList = getSheetObjects_(ss, 'Anggota');
  var existing = null;
  for (var i = 0; i < existingList.length; i++) {
    if (String(existingList[i].id) === id) {
      existing = existingList[i];
      break;
    }
  }

  var pinHash = existing ? String(existing.pin_hash || '') : '';
  if (data.pin !== undefined && data.pin !== '') {
    pinHash = hashPin_(id, validatePinFormat_(data.pin));
  } else if (!existing) {
    throw new Error('PIN 6 angka wajib diisi untuk anggota baru');
  }

  var record = {
    id: id,
    nama: nama,
    jabatan: String(data.jabatan || '').trim(),
    aktif: data.aktif !== false && data.aktif !== 'false',
    pin_hash: pinHash
  };
  upsertRowById_(ss.getSheetByName('Anggota'), SHEET_SCHEMAS.Anggota, record);
  return publicMember_(record);
}

function handleLoginAnggota_(data) {
  var id = String(data.id || '').trim();
  if (!id) throw new Error('Pilih anggota terlebih dahulu');
  var pin = validatePinFormat_(data.pin);

  var ss = getSpreadsheet_();
  var list = getSheetObjects_(ss, 'Anggota');
  var member = null;
  for (var i = 0; i < list.length; i++) {
    if (String(list[i].id) === id) {
      member = list[i];
      break;
    }
  }
  if (!member) throw new Error('Anggota tidak ditemukan');

  // Migrasi anggota lama yang belum memiliki PIN: set PIN pada login pertama
  if (!member.pin_hash) {
    var newHash = hashPin_(id, pin);
    var updated = {
      id: member.id,
      nama: member.nama,
      jabatan: member.jabatan,
      aktif: member.aktif,
      pin_hash: newHash
    };
    upsertRowById_(ss.getSheetByName('Anggota'), SHEET_SCHEMAS.Anggota, updated);
    return { member: publicMember_(updated) };
  }

  var inputHash = hashPin_(id, pin);
  if (!constantTimeEqual_(inputHash, String(member.pin_hash))) {
    throw new Error('PIN salah');
  }
  return { member: publicMember_(member) };
}

function handleSavePengaturan_(data) {
  var kunci = String(data.kunci || '').trim();
  if (!kunci) throw new Error('Kunci pengaturan wajib diisi');
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName('Pengaturan');
  var rows = getSheetObjects_(ss, 'Pengaturan');
  var nilai = sanitizeCell_(data.nilai !== undefined ? data.nilai : '');
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i].kunci) === kunci) {
      sheet.getRange(rows[i]._rowIndex, 2).setValue(nilai);
      return { kunci: kunci, nilai: data.nilai };
    }
  }
  sheet.appendRow([sanitizeCell_(kunci), nilai]);
  return { kunci: kunci, nilai: data.nilai };
}
