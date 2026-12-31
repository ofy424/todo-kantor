import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = process.cwd();

function loadGas(mockText = '') {
  const propsStore = {};
  const sheetsData = {};
  const driveFiles = {};
  let uuid = 1;

  function makeSheet(name) {
    const data = [];
    sheetsData[name] = data;
    return {
      getName: () => name,
      getLastRow: () => data.length,
      getRange: (r, c, nr = 1, nc = 1) => ({
        setValues: (vals) => {
          for (let i = 0; i < nr; i++) {
            if (!data[r - 1 + i]) data[r - 1 + i] = [];
            for (let j = 0; j < nc; j++) data[r - 1 + i][c - 1 + j] = vals[i][j];
          }
        },
        setValue: (v) => {
          if (!data[r - 1]) data[r - 1] = [];
          data[r - 1][c - 1] = v;
        },
        getValues: () => {
          const out = [];
          for (let i = 0; i < nr; i++) {
            const row = [];
            for (let j = 0; j < nc; j++) row.push(data[r - 1 + i]?.[c - 1 + j] ?? '');
            out.push(row);
          }
          return out;
        }
      }),
      getDataRange: () => ({ getValues: () => data.map((r) => [...r]) }),
      appendRow: (row) => data.push([...row]),
      setFrozenRows: () => {}
    };
  }

  const ssObj = {
    getId: () => 'ss-1',
    getUrl: () => 'https://docs.google.com/spreadsheets/d/ss-1',
    getSheetByName: (n) => (sheetsData[n] ? {
      getName: () => n,
      getLastRow: () => sheetsData[n].length,
      getRange: (r, c, nr = 1, nc = 1) => ({
        setValues: (vals) => {
          for (let i = 0; i < nr; i++) {
            if (!sheetsData[n][r - 1 + i]) sheetsData[n][r - 1 + i] = [];
            for (let j = 0; j < nc; j++) sheetsData[n][r - 1 + i][c - 1 + j] = vals[i][j];
          }
        },
        setValue: (v) => {
          if (!sheetsData[n][r - 1]) sheetsData[n][r - 1] = [];
          sheetsData[n][r - 1][c - 1] = v;
        },
        getValues: () => {
          const out = [];
          for (let i = 0; i < nr; i++) {
            const row = [];
            for (let j = 0; j < nc; j++) row.push(sheetsData[n][r - 1 + i]?.[c - 1 + j] ?? '');
            out.push(row);
          }
          return out;
        }
      }),
      getDataRange: () => ({ getValues: () => sheetsData[n].map((r) => [...r]) }),
      appendRow: (row) => sheetsData[n].push([...row]),
      setFrozenRows: () => {}
    } : null),
    insertSheet: makeSheet,
    getSheets: () => Object.keys(sheetsData).map((n) => ssObj.getSheetByName(n)),
    deleteSheet: (s) => delete sheetsData[s.getName()]
  };

  const sandbox = {
    Logger: { log: () => {} },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => propsStore[k] ?? null,
        setProperty: (k, v) => { propsStore[k] = String(v); }
      })
    },
    SpreadsheetApp: { getActiveSpreadsheet: () => null, openById: () => ssObj, create: () => ssObj },
    DriveApp: {
      createFolder: () => ({ getId: () => 'fld-' + uuid++, getFoldersByName: () => ({ hasNext: () => false }), createFolder: () => ({ getId: () => 'fld-' + uuid++ }) }),
      getFolderById: () => ({ isTrashed: () => false, getId: () => 'fld-1', getFoldersByName: () => ({ hasNext: () => false }), createFolder: () => ({ getId: () => 'fld-' + uuid++ }), createFile: (b) => { const id = 'file-' + uuid++; driveFiles[id] = b; return { getId: () => id }; } }),
      getRootFolder: () => ({ createFile: (b) => { const id = 'file-' + uuid++; driveFiles[id] = b; return { getId: () => id }; } })
    },
    Drive: { Files: { create: () => ({ id: 'tmp-' + uuid++ }), remove: () => {} } },
    DocumentApp: { openById: () => ({ getBody: () => ({ getText: () => mockText }) }) },
    ScriptApp: { getProjectTriggers: () => [], newTrigger: () => ({ timeBased: () => ({ everyDays: () => ({ atHour: () => ({ inTimezone: () => ({ create: () => {} }) }) }) }) }) },
    LockService: { getScriptLock: () => ({ waitLock: () => {}, releaseLock: () => {} }) },
    Utilities: {
      getUuid: () => 'id-' + uuid++,
      base64Decode: (s) => Buffer.from(s, 'base64'),
      base64Encode: (b) => Buffer.from(b).toString('base64'),
      newBlob: (bytes, mimeType, name) => ({ bytes, mimeType, name }),
      formatDate: (date, tz, fmt) => {
        const d = new Date(date.toLocaleString('en-US', { timeZone: tz || 'Asia/Jakarta' }));
        const pad = (n) => String(n).padStart(2, '0');
        if (fmt === 'yyyy-MM-dd') return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
        if (fmt === 'yyyy-MM') return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
        if (fmt === 'yyyy') return String(d.getFullYear());
        if (fmt === 'MM') return pad(d.getMonth() + 1);
        if (fmt === 'dd') return pad(d.getDate());
        if (fmt === 'u') return String(d.getDay() === 0 ? 7 : d.getDay());
        if (fmt === 'yyyy-ww') return `${d.getFullYear()}-01`;
        return d.toISOString();
      }
    },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (txt) => ({ _txt: txt, setMimeType() { return this; }, getContent() { return this._txt; } })
    }
  };

  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'apps-script/Setup.gs'), 'utf8'), sandbox);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'apps-script/Code.gs'), 'utf8'), sandbox);
  sandbox.setup();
  return { sandbox, secret: propsStore.GAS_SECRET, setText: (t) => { mockText = t; } };
}

test('OCR Surat: uji dengan foto JPG dan PDF contoh, deteksi duplikat, dan saveSurat membuat tugas', () => {
  const { sandbox, secret, setText } = loadGas();
  const call = (action, data) => JSON.parse(
    sandbox.doPost({ postData: { contents: JSON.stringify({ secret, action, data }) } }).getContent()
  );

  // Contoh 1: Foto surat JPG
  setText('PEMERINTAH KABUPATEN CONTOH\nNomor : 800/45/BKPSDM/2025\n12 Agustus 2025\nHal: Undangan Sosialisasi Aplikasi');
  const ocrImg = call('ocrSurat', {
    mime_type: 'image/jpeg',
    nama_file: 'surat_foto.jpg',
    file_base64: Buffer.from('jpgbytes').toString('base64')
  });
  assert.equal(ocrImg.ok, true);
  assert.equal(ocrImg.data.nomor, '800/45/BKPSDM/2025');
  assert.equal(ocrImg.data.tgl_surat, '2025-08-12');
  assert.equal(ocrImg.data.pengirim, 'PEMERINTAH KABUPATEN CONTOH');
  assert.equal(ocrImg.data.perihal, 'Undangan Sosialisasi Aplikasi');
  assert.equal(ocrImg.data.duplicateWarning, false);

  // Simpan surat -> otomatis membuat tugas bersumber "Surat"
  const saved = call('saveSurat', {
    nomor: ocrImg.data.nomor,
    tgl_surat: ocrImg.data.tgl_surat,
    pengirim: ocrImg.data.pengirim,
    perihal: ocrImg.data.perihal,
    pic_id: 'ang-1',
    tenggat: '2025-08-20'
  });
  assert.equal(saved.ok, true);
  assert.equal(saved.data.tugas.judul, 'Undangan Sosialisasi Aplikasi');
  assert.equal(saved.data.tugas.sumber, 'Surat');

  // Contoh 2: PDF dengan nomor sama -> duplicateWarning = true, kolom kosong jika tidak terbaca
  setText('Nomor: 800/45/BKPSDM/2025\nTeks tanpa tanggal dan perihal');
  const ocrPdf = call('ocrSurat', {
    mime_type: 'application/pdf',
    nama_file: 'surat.pdf',
    file_base64: Buffer.from('%PDF-1.4').toString('base64')
  });
  assert.equal(ocrPdf.ok, true);
  assert.equal(ocrPdf.data.duplicateWarning, true);
  assert.equal(ocrPdf.data.tgl_surat, '');
  assert.equal(ocrPdf.data.perihal, '');
});
