'use strict';

/**
 * Proxy "cru" (Vercel Serverless Function).
 *
 * Repassa arquivo/JSON/imagem sem reescrita: serve para a playlist M3U, a
 * API Xtream (player_api.php), EPG e capas. Complementa o Cloudflare Worker,
 * que alguns provedores bloqueiam por IP ou por anti-bot.
 *
 * A requisicao ao provedor usa `node:http` (ver `_proxy-core.js`): e' o que
 * faz o provedor reconhecer a chamada como feita por um player.
 */

const {
  corsHeaders,
  json,
  validateTarget,
  fetchUpstream,
  responseHeaders,
  upstreamHeaders,
  upstreamExtraHeaders,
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

  try {
    const extra = {};
    const range = req.headers.range;
    if (range) extra.Range = range;
    const headers = upstreamHeaders(req.query, extra);
    Object.assign(headers, upstreamExtraHeaders(req.query));

    const { req: upReq, res: upRes } = await fetchUpstream(target, headers);
    res.on('close', () => {
      try {
        upReq.destroy();
      } catch { /* ja encerrado */ }
    });

    res.writeHead(upRes.statusCode || 502, responseHeaders(upRes));
    if (req.method === 'HEAD') {
      upRes.resume();
      upReq.destroy();
      return res.end();
    }

    upRes.pipe(res);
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
