'use strict';

/**
 * Nucleo do proxy HTTP da Vercel (Serverless Function).
 *
 * Por que existe: o proxy principal (Cloudflare Worker) e' identificado por
 * alguns provedores de IPTV, que respondem 403/404/429 a IPs de datacenter.
 * Quando isso acontece, o site tenta este proxy, que sai por outra rede.
 *
 * Rotas:
 *   GET /api/raw?url=...    -> arquivo/JSON/imagem, sem reescrita (M3U, EPG, Xtream)
 *   GET /api/proxy?url=...  -> stream (Range, MPEG-TS e reescrita de HLS)
 *
 * `live=1` no proxy força a reconexao de streams MPEG-TS que terminam em
 * rajadas.
 */

const MAX_TARGET_LENGTH = 12000;
const MAX_REDIRECTS = 5;

const CORS_METHODS = 'GET, HEAD, OPTIONS';
const CORS_HEADERS = 'Content-Type, Range';
const CORS_EXPOSE = 'Content-Length, Content-Range, Accept-Ranges, Content-Type';

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': CORS_METHODS,
    'Access-Control-Allow-Headers': CORS_HEADERS,
    'Access-Control-Expose-Headers': CORS_EXPOSE,
    'Access-Control-Max-Age': '86400',
  };
}

function json(data, status = 200) {
  return {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...corsHeaders(),
    },
    body: JSON.stringify(data),
  };
}

/* ------------------------------------------------------------------ */
/* seguranca do destino                                                 */
/* ------------------------------------------------------------------ */

function ipv4Parts(host) {
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!match) return null;
  const parts = match.slice(1).map(Number);
  return parts.every((part) => part >= 0 && part <= 255) ? parts : null;
}

/** Um IP literal nao pode apontar para a rede interna da infraestrutura. */
function isPrivateAddress(rawHost) {
  let host = String(rawHost || '').toLowerCase().replace(/^\[|\]$/g, '');
  if (host.startsWith('::ffff:')) host = host.slice(7);

  const v4 = ipv4Parts(host);
  if (v4) {
    const [a, b] = v4;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 198 && (b === 18 || b === 19)) return true;
    if (a >= 224) return true;
    return false;
  }

  if (host === '::' || host === '::1') return true;
  if (/^f[cd]/i.test(host)) return true; // IPv6 unicast local (fc00::/7)
  if (/^fe[89ab]/i.test(host)) return true; // link-local (fe80::/10)
  return false;
}

/** Valida o alvo antes de abrir qualquer conexao. */
function validateTarget(raw) {
  const value = String(raw || '').trim();
  if (!value) throw new Error('URL ausente.');
  if (value.length > MAX_TARGET_LENGTH) throw new Error('URL longa demais.');

  let target;
  try {
    target = new URL(value);
  } catch {
    throw new Error('URL invalida.');
  }
  if (target.protocol !== 'http:' && target.protocol !== 'https:') {
    throw new Error('Protocolo nao suportado (use http/https).');
  }

  const host = target.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) throw new Error('Destino sem hostname.');
  if (host === 'localhost' || host.endsWith('.localhost')) throw new Error('Destino local bloqueado.');
  if (host === 'metadata.google.internal' || host === 'metadata.goog') {
    throw new Error('Destino de metadados bloqueado.');
  }
  if (host.endsWith('.local') || host.endsWith('.internal') || host.endsWith('.home.arpa')) {
    throw new Error('Destino interno bloqueado.');
  }
  if (isPrivateAddress(host)) throw new Error('Destino privado bloqueado.');
  return target;
}

/* ------------------------------------------------------------------ */
/* upstream                                                             */
/* ------------------------------------------------------------------ */

function isRedirect(status) {
  return status === 301 || status === 302 || status === 303 || status === 307 || status === 308;
}

/**
 * Busca o upstream seguindo os redirects a mao: cada destino passa pela
 * validacao (um host publico nao pode levar o proxy a uma rede interna).
 */
async function fetchUpstream(target, headers, signal) {
  let current = target;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const response = await fetch(current.toString(), {
      method: 'GET',
      headers,
      redirect: 'manual',
      signal,
    });
    const location = response.headers.get('location');
    if (!isRedirect(response.status) || !location) {
      return { response, url: current.toString() };
    }
    try {
      await response.body?.cancel();
    } catch { /* corpo ja encerrado */ }

    let next;
    try {
      next = new URL(location, current);
    } catch {
      throw new Error('Redirect com destino invalido.');
    }
    current = validateTarget(next.toString());
  }
  throw new Error('Redirects demais.');
}

function responseHeaders(source) {
  const headers = { 'Cache-Control': 'no-store', ...corsHeaders() };
  const copy = [
    'content-type',
    'content-length',
    'content-range',
    'accept-ranges',
    'etag',
    'last-modified',
  ];
  for (const key of copy) {
    const value = source.headers.get(key);
    if (value) headers[key] = value;
  }
  return headers;
}

/* ------------------------------------------------------------------ */
/* HLS                                                                  */
/* ------------------------------------------------------------------ */

function absoluteUri(uri, baseUrl) {
  if (!uri || /^data:/i.test(uri)) return uri;
  try {
    return new URL(uri, baseUrl).toString();
  } catch {
    return uri;
  }
}

/**
 * Reescreve as URIs internas de um manifesto HLS para passarem por este
 * proxy (o navegador precisa de CORS para cada segmento).
 */
function rewriteM3U8(text, baseUrl) {
  const lines = String(text || '').split(/\r?\n/);
  const out = lines.map((line) => {
    const trimmed = line.trim();
    if (!trimmed) return line;
    if (/^data:/i.test(trimmed)) return line;
    if (trimmed.startsWith('#')) {
      return line.replace(/URI="([^"]*)"/gi, (_match, uri) => {
        if (/^data:/i.test(uri)) return `URI="${uri}"`;
        return `URI="/api/proxy?url=${encodeURIComponent(absoluteUri(uri, baseUrl))}"`;
      });
    }
    return `/api/proxy?url=${encodeURIComponent(absoluteUri(trimmed, baseUrl))}`;
  });
  return out.join('\n');
}

function isHlsManifest(response, target) {
  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  if (/mpegurl/.test(contentType)) return true;
  let pathname = target.pathname.toLowerCase();
  try {
    pathname = new URL(response.url || target.toString()).pathname.toLowerCase();
  } catch { /* usa o pathname original */ }
  return pathname.endsWith('.m3u8');
}

module.exports = {
  corsHeaders,
  json,
  validateTarget,
  fetchUpstream,
  responseHeaders,
  rewriteM3U8,
  isHlsManifest,
};
