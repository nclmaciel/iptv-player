'use strict';

/**
 * Proxy "cru" (Vercel Serverless Function).
 *
 * Repassa arquivo/JSON/imagem sem reescrita: serve para a playlist M3U, a
 * API Xtream (player_api.php), EPG e capas. Complementa o Cloudflare Worker,
 * que alguns provedores bloqueiam por IP.
 */

const {
  corsHeaders,
  json,
  validateTarget,
  fetchUpstream,
  responseHeaders,
} = require('./_proxy-core.js');

module.exports = async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, corsHeaders());
    return res.end();
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    const payload = json({ ok: false, error: 'Metodo nao permitido.' }, 405);
    res.writeHead(payload.status, payload.headers);
    return res.end(payload.body);
  }

  let target;
  try {
    target = validateTarget(req.query.url);
  } catch (error) {
    const payload = json({ ok: false, error: error.message }, 400);
    res.writeHead(payload.status, payload.headers);
    return res.end(payload.body);
  }

  const controller = new AbortController();
  res.on('close', () => {
    try {
      controller.abort();
    } catch { /* ja abortado */ }
  });

  try {
    const headers = { Accept: '*/*', 'Accept-Encoding': 'identity' };
    const range = req.headers.range;
    if (range) headers.Range = range;

    const { response } = await fetchUpstream(target, headers, controller.signal);
    res.writeHead(response.status, responseHeaders(response));
    if (req.method === 'HEAD' || !response.body) return res.end();

    const { Readable } = require('stream');
    Readable.fromWeb(response.body).pipe(res);
    return undefined;
  } catch (error) {
    if (!res.headersSent) {
      const payload = json({ ok: false, error: error?.message || 'Falha ao buscar o recurso.' }, 502);
      res.writeHead(payload.status, payload.headers);
      return res.end(payload.body);
    }
    res.end();
    return undefined;
  }
};
