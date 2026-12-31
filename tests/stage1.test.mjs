import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { onRequest, ALLOWED_ACTIONS } from '../functions/api/[[path]].js';

const ROOT = process.cwd();

function loadAppsScriptContext() {
  const propsStore = {};
  const sheetsData = {};
  const triggers = [];
  const driveFiles = {};
  const folders = {};
  const removedDocs = [];
  let uuidCounter = 1;

  function makeSheet(name) {
    const data = [];
    sheetsData[name] = data;
    return {
      getName: () => name,
      getLastRow: () => data.length,
      getRange: (row, col, numRows = 1, numCols = 1) => ({
        setValues: (vals) => {
          for (let r = 0; r < numRows; r++) {
            const rIdx = row - 1 + r;
            if (!data[rIdx]) data[rIdx] = [];
            for (let c = 0; c < numCols; c++) {
              data[rIdx][col - 1 + c] = vals[r][c];
            }
          }
        },
        setValue: (val) => {
          if (!data[row - 1]) data[row - 1] = [];
          data[row - 1][col - 1] = val;
        },
        getValues: () => {
          const out = [];
          for (let r = 0; r < numRows; r++) {
            const rowArr = [];
            const src = data[row - 1 + r] || [];
            for (let c = 0; c < numCols; c++) {
              rowArr.push(src[col - 1 + c] !== undefined ? src[col - 1 + c] : '');
            }
            out.push(rowArr);
          }
          return out;
        }
      }),
      getDataRange: () => ({
        getValues: () => data.map((r) => [...r])
      }),
      appendRow: (row) => {
        data.push([...row]);
      },
      setFrozenRows: () => {}
    };
  }

  const ssObj = {
    getId: () => 'ss-test-1',
    getUrl: () => 'https://docs.google.com/spreadsheets/d/ss-test-1',
    getSheetByName: (name) => (sheetsData[name] ? makeSheetWrapper(name) : null),
    insertSheet: (name) => makeSheet(name),
    getSheets: () => Object.keys(sheetsData).map((n) => makeSheetWrapper(n)),
    deleteSheet: (s) => {
      delete sheetsData[s.getName()];
    }
  };

  function makeSheetWrapper(name) {
    const data = sheetsData[name];
    return {
      getName: () => name,
      getLastRow: () => data.length,
      getRange: (row, col, numRows = 1, numCols = 1) => ({
        setValues: (vals) => {
          for (let r = 0; r < numRows; r++) {
            const rIdx = row - 1 + r;
            if (!data[rIdx]) data[rIdx] = [];
            for (let c = 0; c < numCols; c++) {
              data[rIdx][col - 1 + c] = vals[r][c];
            }
          }
        },
        setValue: (val) => {
          if (!data[row - 1]) data[row - 1] = [];
          data[row - 1][col - 1] = val;
        },
        getValues: () => {
          const out = [];
          for (let r = 0; r < numRows; r++) {
            const rowArr = [];
            const src = data[row - 1 + r] || [];
            for (let c = 0; c < numCols; c++) {
              rowArr.push(src[col - 1 + c] !== undefined ? src[col - 1 + c] : '');
            }
            out.push(rowArr);
          }
          return out;
        }
      }),
      getDataRange: () => ({
        getValues: () => data.map((r) => [...r])
      }),
      appendRow: (row) => data.push([...row]),
      setFrozenRows: () => {}
    };
  }

  function makeFolder(id, name) {
    const f = {
      id,
      name,
      subfolders: [],
      isTrashed: () => false,
      getId: () => id,
      getFoldersByName: (n) => {
        const matches = f.subfolders.filter((sf) => sf.name === n);
        let idx = 0;
        return {
          hasNext: () => idx < matches.length,
          next: () => matches[idx++]
        };
      },
      createFolder: (n) => {
        const sf = makeFolder('folder-' + uuidCounter++, n);
        folders[sf.id] = sf;
        f.subfolders.push(sf);
        return sf;
      },
      createFile: (blob) => {
        const fid = 'file-' + uuidCounter++;
        driveFiles[fid] = { id: fid, name: blob.name, mimeType: blob.mimeType, bytes: blob.bytes };
        return { getId: () => fid, getName: () => blob.name };
      }
    };
    return f;
  }

  let docOpenShouldThrow = false;
  let docText = '';

  const sandbox = {
    Logger: { log: () => {} },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (k in propsStore ? propsStore[k] : null),
        setProperty: (k, v) => {
          propsStore[k] = String(v);
        }
      })
    },
    SpreadsheetApp: {
      getActiveSpreadsheet: () => null,
      openById: () => ssObj,
      create: () => ssObj
    },
    DriveApp: {
      createFolder: (name) => {
        const f = makeFolder('folder-' + uuidCounter++, name);
        folders[f.id] = f;
        return f;
      },
      getFolderById: (id) => {
        if (!folders[id]) throw new Error('Folder not found');
        return folders[id];
      },
      getRootFolder: () => makeFolder('root', 'Root'),
      getFileById: (id) => {
        const f = driveFiles[id];
        if (!f) throw new Error('File not found');
        return {
          getName: () => f.name,
          getBlob: () => ({
            getContentType: () => f.mimeType,
            getBytes: () => f.bytes
          }),
          setTrashed: () => {}
        };
      }
    },
    Drive: {
      Files: {
        create: () => ({ id: 'temp-doc-' + uuidCounter++ }),
        remove: (id) => {
          removedDocs.push(id);
        }
      }
    },
    DocumentApp: {
      openById: () => {
        if (docOpenShouldThrow) throw new Error('OCR read failed');
        return {
          getBody: () => ({ getText: () => docText })
        };
      }
    },
    ScriptApp: {
      getProjectTriggers: () => triggers,
      newTrigger: (fn) => ({
        timeBased: () => ({
          everyDays: () => ({
            atHour: () => ({
              inTimezone: () => ({
                create: () => triggers.push({ getHandlerFunction: () => fn })
              })
            })
          })
        })
      })
    },
    LockService: {
      getScriptLock: () => ({
        waitLock: () => {},
        releaseLock: () => {}
      })
    },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'sha256' },
      Charset: { UTF_8: 'utf8' },
      computeDigest: (_alg, str) => Array.from(crypto.createHash('sha256').update(str, 'utf8').digest()),
      getUuid: () => 'uuid-' + uuidCounter++,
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
      createTextOutput: (txt) => ({
        _txt: txt,
        setMimeType: function () { return this; },
        getContent: function () { return this._txt; }
      })
    }
  };

  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'apps-script/Setup.gs'), 'utf8'), sandbox);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'apps-script/Code.gs'), 'utf8'), sandbox);

  return {
    sandbox,
    propsStore,
    sheetsData,
    triggers,
    removedDocs,
    setDocText: (t) => { docText = t; },
    setDocThrow: (b) => { docOpenShouldThrow = b; }
  };
}

test('Proxy API: rejects non-POST, bad Origin, missing env, and disallowed action', async () => {
  const resGet = await onRequest({
    request: new Request('https://example.com/api/ping', { method: 'GET' }),
    env: { GAS_URL: 'https://gas.test', GAS_SECRET: 'sec' },
    params: { path: ['ping'] }
  });
  assert.equal(resGet.status, 405);

  const resOrigin = await onRequest({
    request: new Request('https://example.com/api/ping', {
      method: 'POST',
      headers: { Origin: 'https://evil.com' },
      body: '{}'
    }),
    env: { GAS_URL: 'https://gas.test', GAS_SECRET: 'sec' },
    params: { path: ['ping'] }
  });
  assert.equal(resOrigin.status, 403);

  const resEnv = await onRequest({
    request: new Request('https://example.com/api/ping', {
      method: 'POST',
      headers: { Origin: 'https://example.com' },
      body: '{}'
    }),
    env: {},
    params: { path: ['ping'] }
  });
  assert.equal(resEnv.status, 500);

  const resAction = await onRequest({
    request: new Request('https://example.com/api/hack', {
      method: 'POST',
      headers: { Origin: 'https://example.com' },
      body: '{}'
    }),
    env: { GAS_URL: 'https://gas.test', GAS_SECRET: 'sec' },
    params: { path: ['hack'] }
  });
  assert.equal(resAction.status, 400);
});

test('Proxy API: forwards secret, action, data with redirect:follow', async () => {
  const originalFetch = globalThis.fetch;
  let captured = null;
  globalThis.fetch = async (url, init) => {
    captured = { url, init };
    return new Response(JSON.stringify({ ok: true, data: { status: 'ok' } }), { status: 200 });
  };

  try {
    const res = await onRequest({
      request: new Request('https://example.com/api/ping', {
        method: 'POST',
        headers: { Origin: 'https://example.com', 'Content-Type': 'application/json' },
        body: JSON.stringify({ data: { hello: 1 } })
      }),
      env: { GAS_URL: 'https://script.google.com/macros/s/abc/exec', GAS_SECRET: 'my-secret' },
      params: { path: ['ping'] }
    });
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.ok, true);
    assert.equal(captured.init.redirect, 'follow');
    const sent = JSON.parse(captured.init.body);
    assert.equal(sent.secret, 'my-secret');
    assert.equal(sent.action, 'ping');
    assert.deepEqual(sent.data, { hello: 1 });
    assert.ok(ALLOWED_ACTIONS.has('getAllData'));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Apps Script: setup() is idempotent and creates 6 sheets + trigger', () => {
  const ctx = loadAppsScriptContext();
  const s1 = ctx.sandbox.setup();
  assert.equal(s1.sheets.length, 6);
  assert.equal(s1.dailyTriggerCreated, true);
  assert.ok(ctx.propsStore.GAS_SECRET);

  const s2 = ctx.sandbox.setup();
  assert.equal(s2.dailyTriggerCreated, false);
  assert.equal(ctx.triggers.length, 1);
});

test('Apps Script: doPost auth, formula sanitization, Selesai/archive rules, and soft delete', () => {
  const ctx = loadAppsScriptContext();
  ctx.sandbox.setup();
  const secret = ctx.propsStore.GAS_SECRET;

  const call = (payload) => {
    const out = ctx.sandbox.doPost({ postData: { contents: JSON.stringify(payload) } });
    return JSON.parse(out.getContent());
  };

  const unauth = call({ secret: 'wrong', action: 'ping' });
  assert.equal(unauth.ok, false);
  assert.equal(unauth.error, 'Unauthorized');

  const created = call({
    secret,
    action: 'saveTugas',
    data: { judul: '=CMD("calc")', status: 'Proses', progres: 50 }
  });
  assert.equal(created.ok, true);
  // Sheet cell should be escaped with leading apostrophe
  assert.equal(ctx.sheetsData.Tugas[1][1], "'=CMD(\"calc\")");

  // Mark Selesai -> progres 100 and selesai_pada set
  const done = call({
    secret,
    action: 'saveTugas',
    data: { id: created.data.id, judul: created.data.judul, status: 'Selesai', progres: 20 }
  });
  assert.equal(done.data.progres, 100);
  assert.ok(done.data.selesai_pada);

  // Restore to Proses -> selesai_pada cleared
  const restored = call({
    secret,
    action: 'saveTugas',
    data: { id: created.data.id, judul: created.data.judul, status: 'Proses', progres: 90 }
  });
  assert.equal(restored.data.selesai_pada, '');

  // Soft delete excludes from getAllData
  call({ secret, action: 'deleteTugas', data: { id: created.data.id } });
  const all = call({ secret, action: 'getAllData' });
  assert.equal(all.data.tugas.length, 0);
});

test('Apps Script: OCR cleanup on error and Indonesian surat parser', () => {
  const ctx = loadAppsScriptContext();
  ctx.sandbox.setup();
  const secret = ctx.propsStore.GAS_SECRET;

  const parsed = ctx.sandbox.parseSuratIndonesia_(
    'DINAS KESEHATAN KOTA\nNomor: 440/123/Dinkes\nTanggal: 15 Mei 2025\nPerihal: Rapat Koordinasi Bulanan'
  );
  assert.equal(parsed.pengirim, 'DINAS KESEHATAN KOTA');
  assert.equal(parsed.nomor, '440/123/Dinkes');
  assert.equal(parsed.tgl_surat, '2025-05-15');
  assert.equal(parsed.perihal, 'Rapat Koordinasi Bulanan');

  ctx.setDocThrow(true);
  const res = JSON.parse(
    ctx.sandbox.doPost({
      postData: {
        contents: JSON.stringify({
          secret,
          action: 'ocrSurat',
          data: {
            mime_type: 'image/jpeg',
            nama_file: 'test.jpg',
            file_base64: Buffer.from('fakeimg').toString('base64')
          }
        })
      }
    }).getContent()
  );
  assert.equal(res.ok, false);
  assert.equal(ctx.removedDocs.length, 1);
});

test('Apps Script: routine tasks do not duplicate on repeated run', () => {
  const ctx = loadAppsScriptContext();
  ctx.sandbox.setup();
  const secret = ctx.propsStore.GAS_SECRET;

  const call = (payload) => JSON.parse(ctx.sandbox.doPost({ postData: { contents: JSON.stringify(payload) } }).getContent());
  call({
    secret,
    action: 'saveRutin',
    data: { judul: 'Cek Email Masuk', frekuensi: 'harian', prioritas: 'Sedang', aktif: true }
  });

  const run1 = call({ secret, action: 'runDailyRoutineTasks' });
  assert.equal(run1.data.createdCount, 1);

  const run2 = call({ secret, action: 'runDailyRoutineTasks' });
  assert.equal(run2.data.createdCount, 0);
});

test('Apps Script: 6-digit PIN login and pin_hash never exposed in getAllData', () => {
  const ctx = loadAppsScriptContext();
  ctx.sandbox.setup();
  const secret = ctx.propsStore.GAS_SECRET;
  const call = (payload) => JSON.parse(ctx.sandbox.doPost({ postData: { contents: JSON.stringify(payload) } }).getContent());

  const badPin = call({ secret, action: 'saveAnggota', data: { nama: 'Budi', pin: '123' } });
  assert.equal(badPin.ok, false);

  const saved = call({ secret, action: 'saveAnggota', data: { nama: 'Budi', jabatan: 'Staf', pin: '654321' } });
  assert.equal(saved.ok, true);
  assert.equal(saved.data.has_pin, true);
  assert.equal(saved.data.pin_hash, undefined);

  const all = call({ secret, action: 'getAllData' });
  assert.equal(all.data.anggota[0].pin_hash, undefined);
  assert.equal(all.data.anggota[0].has_pin, true);

  const wrong = call({ secret, action: 'loginAnggota', data: { id: saved.data.id, pin: '000000' } });
  assert.equal(wrong.ok, false);

  const ok = call({ secret, action: 'loginAnggota', data: { id: saved.data.id, pin: '654321' } });
  assert.equal(ok.ok, true);
  assert.equal(ok.data.member.nama, 'Budi');
});
