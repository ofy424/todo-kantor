/**
 * Cloudflare Pages Function — Proxy API ke Google Apps Script.
 * Menerima POST /api atau POST /api/<action> dengan body JSON { action?, data? }.
 */

export const ALLOWED_ACTIONS = new Set([
  'ping',
  'getAllData',
  'saveTugas',
  'deleteTugas',
  'uploadBukti',
  'getFile',
  'ocrSurat',
  'saveSurat',
  'saveRutin',
  'deleteRutin',
  'runDailyRoutineTasks',
  'saveAnggota',
  'loginAnggota',
  'savePengaturan'
]);

const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store'
};

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: JSON_HEADERS
  });
}

function isAllowedOrigin(request, env) {
  const reqOrigin = new URL(request.url).origin;
  const originHeader = request.headers.get('Origin');
  const refererHeader = request.headers.get('Referer');

  const extra = (env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const isValid = (candidate) => {
    if (!candidate) return false;
    try {
      const parsed = new URL(candidate).origin;
      return parsed === reqOrigin || extra.includes(parsed);
    } catch {
      return false;
    }
  };

  if (originHeader) return isValid(originHeader);
  if (refererHeader) return isValid(refererHeader);
  return false;
}

export async function onRequest(context) {
  const { request, env, params } = context;

  if (request.method !== 'POST') {
    return jsonResponse({ ok: false, error: 'Method tidak diizinkan' }, 405);
  }

  if (!isAllowedOrigin(request, env)) {
    return jsonResponse({ ok: false, error: 'Origin tidak diizinkan' }, 403);
  }

  if (!env.GAS_URL || !env.GAS_SECRET) {
    return jsonResponse({ ok: false, error: 'Konfigurasi server belum lengkap' }, 500);
  }

  let body = {};
  const rawText = await request.text();
  if (rawText) {
    try {
      body = JSON.parse(rawText);
    } catch {
      return jsonResponse({ ok: false, error: 'Body JSON tidak valid' }, 400);
    }
  }

  const pathSegments = Array.isArray(params?.path) ? params.path.filter(Boolean) : [];
  const action = pathSegments[0] || body.action || '';

  if (!ALLOWED_ACTIONS.has(action)) {
    return jsonResponse({ ok: false, error: 'Action tidak diizinkan' }, 400);
  }

  const upstreamPayload = {
    secret: env.GAS_SECRET,
    action,
    data: body.data ?? {}
  };

  try {
    const upstreamRes = await fetch(env.GAS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(upstreamPayload),
      redirect: 'follow'
    });

    const text = await upstreamRes.text();
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      return jsonResponse(
        { ok: false, error: 'Respon Apps Script bukan JSON yang valid' },
        502
      );
    }

    return jsonResponse(parsed, parsed.ok === false ? 400 : 200);
  } catch (err) {
    return jsonResponse(
      { ok: false, error: 'Gagal menghubungi Apps Script: ' + (err?.message || 'unknown') },
      502
    );
  }
}
