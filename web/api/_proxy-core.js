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
 *
 * Importante: a requisicao ao provedor usa `node:http` (nao `fetch`), igual
 * ao servidor local. O `fetch` do Node (undici) injeta `Sec-Fetch-Mode: cors`
 * e outros headersautomaticos que a protecao anti-bot de alguns provedores
 * reconhece como "nao sou um player" — com eles, o provedor devolve 404.
 */

const http = require('node:http');
const https = require('node:https');

const MAX_TARGET_LENGTH = 12000;
const MAX_REDIRECTS = 5;

/**
 * User-Agent padrao: o mesmo do servidor local (`web/lib/upstream.js`).
 * Provedores que recusam requisicoes sem "aparencia de player" so atendem
 * com este conjunto de headers.
 */
const DEFAULT_USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) '
  + 'AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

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
 * Headers padrao do upstream.
 *
 * Alguns provedores de IPTV nao atendem a requisicao que "parece" de bot:
 * respondem 307 para uma pagina de busca (ex.: google.com) ou 404 vazio.
 * Quando a requisicao traz o conjunto completo de headers de um player real
 * (User-Agent de navegador + Accept + Accept-Language + Accept-Encoding
 * identity), o provedor responde 302 para o CDN e entrega o conteudo.
 *
 * @param {Record<string, string|undefined>} query parametros da requisicao
 * @param {Record<string, string>} [extra] headers adicionais (Range etc.)
 * @returns {Record<string, string>}
 */
function upstreamHeaders(query = {}, extra = {}) {
  const headers = {
    Accept: '*/*',
    'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.8',
    'Accept-Encoding': 'identity',
    ...extra,
  };
  const semUa = /^(1|true|yes)$/i.test(String(query?.semua || ''));
  const ua = String(query?.ua || '').trim();
  if (ua) headers['User-Agent'] = ua.slice(0, 200);
  else if (!semUa) headers['User-Agent'] = DEFAULT_USER_AGENT;
  return headers;
}

/**
 * Headers extras do upstream (User-Agent, Referer, Origin).
 *
 * Alguns painéis de IPTV so respondem a requisicoes que parecem vir de um
 * player de verdade (VLC, Smarters, navegador). O parametro `ua` permite
 * informar qual User-Agent usar.
 *
 * @param {Record<string, string|undefined>} query parametros da requisicao
 * @returns {Record<string, string>}
 */
function upstreamExtraHeaders(query) {
  const out = {};
  const ref = String(query?.ref || '').trim();
  if (ref) out['Referer'] = ref.slice(0, 300);
  const origin = String(query?.origin || '').trim();
  if (origin) out['Origin'] = origin.slice(0, 300);
  return out;
}

/**
 * Abre a conexao com o upstream usando `node:http`/`node:https`.
 *
 * Diferenca importante em relacao ao `fetch`: nenhum header automatico e'
 * acrescentado (nada de `Sec-Fetch-Mode`, `Accept-Encoding` implicito ou
 * `Connection` gerenciado pelo undici). O `Host` vai explicito, como o
 * servidor local faz — e a combinacao exata que a protecao anti-bot dos
 * provedores aceita.
 *
 * @param {URL} target destino
 * @param {Record<string, string>} headers headers da requisicao
 * @param {{timeoutMs?: number}} [options]
 * @returns {Promise<{req: import('node:http').ClientRequest, res: import('node:http').IncomingMessage}>}
 */
function openUpstream(target, headers = {}, options = {}) {
  const timeoutMs = options.timeoutMs || 90_000;
  return new Promise((resolve, reject) => {
    const client = target.protocol === 'https:' ? https : http;
    const req = client.request(
      {
        protocol: target.protocol,
        hostname: target.hostname,
        port: target.port || (target.protocol === 'https:' ? 443 : 80),
        path: `${target.pathname}${target.search}`,
        method: 'GET',
        headers: {
          ...headers,
          Host: target.host,
        },
      },
      (res) => resolve({ req, res }),
    );
    req.on('error', reject);
    req.setTimeout(timeoutMs, () => {
      req.destroy(new Error('tempo de resposta esgotado'));
    });
    req.end();
  });
}

/**
 * Busca o upstream seguindo os redirects a mao: cada destino passa pela
 * validacao (um host publico nao pode levar o proxy a uma rede interna).
 *
 * Se o provedor responder 403/404 (recusa de "bot"), a requisicao e' refeita
 * sem o User-Agent: alguns painéis so atendem clientes que nao se
 * identificam como navegador.
 *
 * @returns {Promise<{req: import('node:http').ClientRequest, res: import('node:http').IncomingMessage, url: string}>}
 */
async function fetchUpstream(target, headers, signal) {
  let current = target;
  let attemptWithoutUa = false;
  const requestHeaders = { ...headers };

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const { req, res } = await openUpstream(current, requestHeaders);

    const status = res.statusCode || 0;
    const refused = (status === 403 || status === 404)
      && requestHeaders['User-Agent']
      && !attemptWithoutUa;
    if (refused) {
      attemptWithoutUa = true;
      delete requestHeaders['User-Agent'];
      res.resume();
      req.destroy();
      hop -= 1;
      continue;
    }

    const location = res.headers.location;
    if (!isRedirect(status) || !location) {
      return { req, res, url: current.toString() };
    }

    res.resume();
    req.destroy();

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

/**
 * Headers de resposta repassados ao navegador.
 *
 * @param {import('node:http').IncomingMessage} source resposta do upstream
 * @returns {Record<string, string>}
 */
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
    const value = source.headers?.[key];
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

/**
 * A resposta do upstream e' um manifesto HLS?
 *
 * @param {import('node:http').IncomingMessage} res resposta do upstream
 * @param {string} url URL final (apos redirects)
 * @returns {boolean}
 */
function isHlsManifest(res, url) {
  const contentType = String(res.headers?.['content-type'] || '').toLowerCase();
  if (/mpegurl/.test(contentType)) return true;
  try {
    return new URL(url).pathname.toLowerCase().endsWith('.m3u8');
  } catch {
    return false;
  }
}

/**
 * Headers extras do upstream (Referer, Origin).
 *
 * Alguns painéis de IPTV so respondem a requisicoes que parecem vir de um
 * player de verdade (VLC, Smarters, navegador). O parametro `ref`/`origin`
 * permite informar o referer e a origem esperados.
 *
 * @param {Record<string, string|undefined>} query parametros da requisicao
 * @returns {Record<string, string>}
 */
function upstreamExtraHeaders(query) {
  const out = {};
  const ref = String(query?.ref || '').trim();
  if (ref) out['Referer'] = ref.slice(0, 300);
  const origin = String(query?.origin || '').trim();
  if (origin) out['Origin'] = origin.slice(0, 300);
  return out;
}

module.exports = {
  corsHeaders,
  json,
  validateTarget,
  openUpstream,
  fetchUpstream,
  responseHeaders,
  rewriteM3U8,
  isHlsManifest,
  upstreamHeaders,
  upstreamExtraHeaders,
};
