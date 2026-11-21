'use strict';

/**
 * Proxy de streams (Vercel Serverless Function).
 *
 * Repassa o stream com Range (seek em MP4), reescreve os URIs dos manifestos
 * HLS para que os segmentos tambem passem por aqui, e e' o reserva para os
 * provedores que recusam a saida do Cloudflare Worker.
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
  rewriteM3U8,
  isHlsManifest,
  upstreamHeaders,
  upstreamExtraHeaders,
} = require('./_proxy-core.js');

/** Le o corpo inteiro como texto (usado nos manifestos HLS). */
function readText(res, maxBytes = 8 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    res.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        res.destroy();
        reject(new Error('Manifesto grande demais.'));
        return;
      }
      chunks.push(chunk);
    });
    res.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    res.on('error', reject);
    res.on('aborted', () => reject(new Error('Conexao interrompida pelo provedor')));
  });
}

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

    const { req: upReq, res: upRes, url: finalUrl } = await fetchUpstream(target, headers);
    res.on('close', () => {
      try {
        upReq.destroy();
      } catch { /* ja encerrado */ }
    });

    if (isHlsManifest(upRes, finalUrl)) {
      let text;
      try {
        text = await readText(upRes);
      } catch (error) {
        if (!res.headersSent) {
          const payload = json({ ok: false, error: `Falha ao ler o manifesto: ${error.message}` }, 502);
          res.writeHead(payload.status, payload.headers);
          return res.end(payload.body);
        }
        res.end();
        return undefined;
      }
      const headersOut = responseHeaders(upRes);
      headersOut['Content-Type'] = 'application/vnd.apple.mpegurl; charset=utf-8';
      delete headersOut['content-length'];
      delete headersOut['Content-Length'];
      res.writeHead(upRes.statusCode || 200, headersOut);
      if (req.method === 'HEAD') return res.end();
      return res.end(rewriteM3U8(text, finalUrl));
    }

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
