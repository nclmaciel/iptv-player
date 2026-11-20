'use strict';

/**
 * Proxy de streams (Vercel Serverless Function).
 *
 * Repassa o stream com Range (seek em MP4), reescreve os URIs dos manifestos
 * HLS para que os segmentos tambem passem por aqui, e e' o reserva para os
 * provedores que bloqueiam a saida do Cloudflare Worker.
 */

const {
  corsHeaders,
  json,
  validateTarget,
  fetchUpstream,
  responseHeaders,
  rewriteM3U8,
  isHlsManifest,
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

    const { response, url: finalUrl } = await fetchUpstream(target, headers, controller.signal);

    if (isHlsManifest(response, new URL(finalUrl))) {
      let text;
      try {
        text = await response.text();
      } catch (error) {
        const payload = json({ ok: false, error: `Falha ao ler o manifesto: ${error.message}` }, 502);
        res.writeHead(payload.status, payload.headers);
        return res.end(payload.body);
      }
      const headersOut = responseHeaders(response);
      headersOut['Content-Type'] = 'application/vnd.apple.mpegurl; charset=utf-8';
      delete headersOut['content-length'];
      delete headersOut['Content-Length'];
      res.writeHead(response.status, headersOut);
      if (req.method === 'HEAD') return res.end();
      return res.end(rewriteM3U8(text, finalUrl));
    }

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
