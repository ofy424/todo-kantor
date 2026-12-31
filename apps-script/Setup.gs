/**
 * Setup.gs — Inisialisasi Spreadsheet, Sheet, Folder Drive, Script Properties, dan Trigger harian.
 * Aman dijalankan ulang (idempotent).
 */

var SHEET_SCHEMAS = {
  Anggota: ['id', 'nama', 'jabatan', 'aktif', 'pin_hash'],
  Tugas: [
    'id',
    'judul',
    'deskripsi',
    'kategori',
    'prioritas',
    'pic_id',
    'tenggat',
    'status',
    'progres',
    'sumber',
    'surat_id',
    'rutin_id',
    'periode_rutin',
    'dibuat_pada',
    'diubah_pada',
    'selesai_pada',
    'dihapus'
  ],
  Surat: ['id', 'nomor', 'tgl_surat', 'tgl_terima', 'pengirim', 'perihal', 'file_id'],
  Rutin: ['id', 'judul', 'frekuensi', 'hari_atau_tanggal', 'pic_id', 'prioritas', 'aktif'],
  Bukti: ['id', 'tugas_id', 'file_id', 'nama_file', 'tipe', 'diunggah_oleh', 'waktu'],
  Pengaturan: ['kunci', 'nilai']
};

var DEFAULT_PENGATURAN = [
  ['kop_instansi', 'INSTANSI / KANTOR\nJl. Contoh Alamat No. 1'],
  ['zona_waktu', 'Asia/Jakarta']
];

function setup() {
  var props = PropertiesService.getScriptProperties();
  var ss = getOrCreateSpreadsheet_(props);
  ensureSheets_(ss);
  ensureDefaultPengaturan_(ss);
  var folders = ensureDriveFolders_(props);
  ensureSecret_(props);
  var triggerCreated = ensureDailyTrigger_();

  var summary = {
    spreadsheetId: ss.getId(),
    spreadsheetUrl: ss.getUrl(),
    sheets: Object.keys(SHEET_SCHEMAS),
    folderRootId: folders.rootId,
    folderBuktiId: folders.buktiId,
    folderSuratId: folders.suratId,
    dailyTriggerCreated: triggerCreated
  };
  Logger.log('Setup selesai: ' + JSON.stringify(summary));
  return summary;
}

function getOrCreateSpreadsheet_(props) {
  var ssId = props.getProperty('SPREADSHEET_ID');
  if (ssId) {
    try {
      return SpreadsheetApp.openById(ssId);
    } catch (e) {
      // Fallback jika ID lama tidak dapat diakses
    }
  }

  var active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) {
    props.setProperty('SPREADSHEET_ID', active.getId());
    return active;
  }

  var created = SpreadsheetApp.create('Todo Kantor — Database');
  props.setProperty('SPREADSHEET_ID', created.getId());
  return created;
}

function ensureSheets_(ss) {
  var names = Object.keys(SHEET_SCHEMAS);
  for (var i = 0; i < names.length; i++) {
    var name = names[i];
    var headers = SHEET_SCHEMAS[name];
    var sheet = ss.getSheetByName(name);
    if (!sheet) {
      sheet = ss.insertSheet(name);
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      sheet.setFrozenRows(1);
    } else if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      sheet.setFrozenRows(1);
    } else {
      var existing = sheet.getRange(1, 1, 1, headers.length).getValues()[0];
      var mismatch = false;
      for (var j = 0; j < headers.length; j++) {
        if (existing[j] !== headers[j]) {
          mismatch = true;
          break;
        }
      }
      if (mismatch && !existing[0]) {
        sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
        sheet.setFrozenRows(1);
      } else if (mismatch) {
        // Tambah kolom baru di ujung kanan jika skema bertambah (mis. pin_hash)
        for (var k = 0; k < headers.length; k++) {
          if (existing[k] !== headers[k] && !existing[k]) {
            sheet.getRange(1, k + 1).setValue(headers[k]);
          }
        }
      }
    }
  }

  // Hapus sheet default "Sheet1" jika kosong dan sheet lain sudah dibuat
  var defaultSheet = ss.getSheetByName('Sheet1');
  if (defaultSheet && ss.getSheets().length > 1 && defaultSheet.getLastRow() === 0) {
    ss.deleteSheet(defaultSheet);
  }
}

function ensureDefaultPengaturan_(ss) {
  var sheet = ss.getSheetByName('Pengaturan');
  if (!sheet) return;
  var lastRow = sheet.getLastRow();
  var existingKeys = {};
  if (lastRow > 1) {
    var values = sheet.getRange(2, 1, lastRow - 1, 2).getValues();
    for (var i = 0; i < values.length; i++) {
      if (values[i][0]) existingKeys[String(values[i][0])] = true;
    }
  }

  for (var j = 0; j < DEFAULT_PENGATURAN.length; j++) {
    var key = DEFAULT_PENGATURAN[j][0];
    if (!existingKeys[key]) {
      sheet.appendRow(DEFAULT_PENGATURAN[j]);
    }
  }
}

function ensureDriveFolders_(props) {
  var rootId = props.getProperty('DRIVE_FOLDER_ROOT_ID');
  var rootFolder = getFolderIfValid_(rootId);
  if (!rootFolder) {
    rootFolder = DriveApp.createFolder('TodoKantor_Files');
    rootId = rootFolder.getId();
    props.setProperty('DRIVE_FOLDER_ROOT_ID', rootId);
  }

  var buktiId = props.getProperty('DRIVE_FOLDER_BUKTI_ID');
  var buktiFolder = getFolderIfValid_(buktiId);
  if (!buktiFolder) {
    buktiFolder = findOrCreateSubfolder_(rootFolder, 'Bukti');
    buktiId = buktiFolder.getId();
    props.setProperty('DRIVE_FOLDER_BUKTI_ID', buktiId);
  }

  var suratId = props.getProperty('DRIVE_FOLDER_SURAT_ID');
  var suratFolder = getFolderIfValid_(suratId);
  if (!suratFolder) {
    suratFolder = findOrCreateSubfolder_(rootFolder, 'Surat');
    suratId = suratFolder.getId();
    props.setProperty('DRIVE_FOLDER_SURAT_ID', suratId);
  }

  return { rootId: rootId, buktiId: buktiId, suratId: suratId };
}

function getFolderIfValid_(folderId) {
  if (!folderId) return null;
  try {
    var folder = DriveApp.getFolderById(folderId);
    if (folder.isTrashed()) return null;
    return folder;
  } catch (e) {
    return null;
  }
}

function findOrCreateSubfolder_(parent, name) {
  var iter = parent.getFoldersByName(name);
  while (iter.hasNext()) {
    var f = iter.next();
    if (!f.isTrashed()) return f;
  }
  return parent.createFolder(name);
}

function ensureSecret_(props) {
  var existing = props.getProperty('GAS_SECRET');
  if (!existing) {
    var token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
    props.setProperty('GAS_SECRET', token);
  }
}

function ensureDailyTrigger_() {
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'runDailyRoutineTasks') {
      return false;
    }
  }
  ScriptApp.newTrigger('runDailyRoutineTasks')
    .timeBased()
    .everyDays(1)
    .atHour(0)
    .inTimezone('Asia/Jakarta')
    .create();
  return true;
}
