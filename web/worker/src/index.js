/**
 * Nox Player — proxy HTTP para Cloudflare Workers.
 *
 * O Worker não interpreta a playlist: apenas encaminha arquivos e streams.
 * O parser e o índice do catálogo ficam no navegador de cada visitante.
 *
 * Rotas:
 *   GET  /health          -> estado do Worker
 *   GET  /raw?url=...     -> arquivo/JSON/imagem, sem reescrita (M3U, EPG, Xtream)
 *   GET  /proxy?url=...   -> stream (Range, MPEG-TS e reescrita de HLS)
 *
 * `live=1` no proxy força a reconexão de streams MPEG-TS que terminam em
 * rajadas. O Worker identifica esse formato pelo Content-Type automaticamente.
 */

const DEFAULT_USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) '
  + 'AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const MAX_TARGET_LENGTH = 12_000;
const LIVE_MAX_RECONNECTS = 1000;
const LIVE_RETRY_BASE = 400;
const LIVE_RETRY_MAX = 5000;
const TS_PACKET_SIZE = 188;
const TS_SYNC = 0x47;

const CORS_METHODS = 'GET, HEAD, OPTIONS';
const CORS_HEADERS = 'Content-Type, Range, X-Parental-Pin';
const CORS_EXPOSE = 'Content-Length, Content-Range, Accept-Ranges, Content-Type';

/* ------------------------------------------------------------------ */
/* CORS                                                                 */
/* ------------------------------------------------------------------ */

/**
 * Lista de origens permitidas. Sem a variável, todos os origenes sao
 * permitidos — a API e publica por definicao. Em producao, vale definir
 * `ALLOWED_ORIGINS` com a URL da Vercel.
 */
function allowedOrigins(env) {
  return String(env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
}

/**
 * @returns {string|null} valor de Access-Control-Allow-Origin
 */
function corsOrigin(request, env) {
  const origin = request.headers.get('Origin') || '';
  const allowed = allowedOrigins(env);
  // Sem `ALLOWED_ORIGINS`, a API publica libera qualquer origem. A lista
  // serve para restringir a publicacao a URL da Vercel.
  if (!allowed.length || allowed.includes('*')) return '*';
  if (!origin) return null;
  return allowed.includes(origin) ? origin : null;
}

function corsHeaders(request, env) {
  const origin = corsOrigin(request, env);
  if (!origin) return {};
  const headers = {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': CORS_METHODS,
    'Access-Control-Allow-Headers': CORS_HEADERS,
    'Access-Control-Expose-Headers': CORS_EXPOSE,
    'Access-Control-Max-Age': '86400',
  };
  // `Vary: Origin` so faz sentido quando a resposta ecoa a origem; com `*`
  // o cache pode compartilhar a mesma resposta entre origens.
  if (origin !== '*') headers.Vary = 'Origin';
  return headers;
}

function withCors(response, request, env) {
  // As respostas do Worker sao construidas aqui, portanto seus headers
  // podem ser ajustados sem criar outro Response (evita tocar/lockar o
  // ReadableStream do upstream uma segunda vez).
  for (const [key, value] of Object.entries(corsHeaders(request, env))) {
    response.headers.set(key, value);
  }
  return response;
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
export function isPrivateAddress(rawHost) {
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

/**
 * Valida o alvo antes de abrir qualquer conexao.
 *
 * @param {string} raw URL completa
 * @returns {URL}
 */
export function validateTarget(raw) {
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
/* fetch upstream                                                       */
/* ------------------------------------------------------------------ */

/**
 * Headers do upstream.
 *
 * Alguns provedores de IPTV nao atendem a requisicao que "parece" de bot:
 * respondem 307 para uma pagina de busca (ex.: google.com) ou 404 vazio.
 * Com o conjunto completo de headers de um player real (User-Agent de
 * navegador + Accept + Accept-Language + Accept-Encoding identity), o
 * provedor responde 302 para o CDN e entrega o conteudo.
 */
function upstreamHeaders(request, env) {
  const headers = new Headers();
  headers.set('Accept', '*/*');
  headers.set('Accept-Language', 'pt-BR,pt;q=0.9,en;q=0.8');
  // Video e manifesto nao devem chegar comprimidos: o proxy repassa bytes.
  headers.set('Accept-Encoding', 'identity');
  const range = request.headers.get('Range');
  if (range) headers.set('Range', range);

  const userAgent = String(env.UPSTREAM_USER_AGENT || DEFAULT_USER_AGENT).trim();
  if (userAgent) headers.set('User-Agent', userAgent);
  return headers;
}

const MAX_REDIRECTS = 5;

function isRedirect(status) {
  return status === 301 || status === 302 || status === 303 || status === 307 || status === 308;
}

/**
 * Busca o upstream. Nao usa timeout global: o corpo de uma playlist pode
 * levar minutos; o timeout abaixo cobre somente a espera pelos cabecalhos.
 *
 * Os redirects sao seguidos manualmente para que cada destino passe pela
 * validacao de `validateTarget`: com `redirect: 'follow'` um host publico
 * poderia levar o Worker a uma rede interna (SSRF por redirect).
 */
export async function fetchUpstream(target, request, env, timeoutMs = 30_000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    let current = target;
    let attemptWithoutUa = false;
    const headers = upstreamHeaders(request, env);
    for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
      const response = await fetch(current.toString(), {
        method: request.method === 'HEAD' ? 'HEAD' : 'GET',
        headers,
        redirect: 'manual',
        signal: controller.signal,
      });

      // Provedor que recusa a requisicao como "bot" (403/404): refaz sem
      // User-Agent, que e' como ele atende.
      const refused = (response.status === 403 || response.status === 404)
        && headers.has('User-Agent')
        && !attemptWithoutUa;
      if (refused) {
        attemptWithoutUa = true;
        headers.delete('User-Agent');
        try {
          await response.body?.cancel();
        } catch { /* corpo ja encerrado */ }
        hop -= 1;
        continue;
      }

      const location = response.headers.get('location');
      // A URL final acompanha a resposta: o runtime do Worker nao garante
      // `response.url` quando o redirect e' seguido aqui.
      if (!isRedirect(response.status) || !location) {
        return { response, url: current.toString() };
      }

      // O corpo de um redirect nao interessa; libera a conexao antes do
      // proximo salto.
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
  } finally {
    clearTimeout(timer);
  }
}

function responseHeaders(source) {
  const headers = new Headers();
  const copy = [
    'content-type',
    'content-length',
    'content-range',
    'accept-ranges',
    'etag',
    'last-modified',
    'content-encoding',
  ];
  for (const key of copy) {
    const value = source.headers.get(key);
    if (value) headers.set(key, value);
  }
  headers.set('Cache-Control', 'no-store');
  return headers;
}

/* ------------------------------------------------------------------ */
/* HLS                                                                  */
/* ------------------------------------------------------------------ */

function proxyTargetUrl(requestUrl, absolute) {
  const url = new URL('/proxy', requestUrl);
  url.searchParams.set('url', absolute);
  return url.toString();
}

function absoluteUri(uri, baseUrl) {
  if (!uri || /^data:/i.test(uri)) return uri;
  try {
    return new URL(uri, baseUrl).toString();
  } catch {
    return uri;
  }
}

/**
 * Reescreve as URIs internas de um manifesto HLS para passarem pelo proxy.
 * Manifestos M3U da playlist (`get.php?...type=m3u_plus`) nao sao HLS e
 * ficam de fora: o navegador precisa ler a URL original para classificar o
 * item e descobrir as credenciais Xtream.
 */
export function rewriteM3U8(text, baseUrl, requestUrl) {
  const lines = String(text || '').split(/\r?\n/);
  const out = lines.map((line) => {
    const trimmed = line.trim();
    if (!trimmed) return line;
    if (/^data:/i.test(trimmed)) return line;
    if (trimmed.startsWith('#')) {
      return line.replace(/URI="([^"]*)"/gi, (_match, uri) => {
        if (/^data:/i.test(uri)) return `URI="${uri}"`;
        return `URI="${proxyTargetUrl(requestUrl, absoluteUri(uri, baseUrl))}"`;
      });
    }
    return proxyTargetUrl(requestUrl, absoluteUri(trimmed, baseUrl));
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

/* ------------------------------------------------------------------ */
/* MPEG-TS                                                              */
/* ------------------------------------------------------------------ */

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Mantem o stream MPEG-TS na grade de pacotes de 188 bytes. Alguns
 * provedores fecham a conexao no meio de um pacote; a cauda incompleta
 * desalinha o demuxer do navegador.
 */
function alignMpegts(source) {
  let mode = null;
  let pending = new Uint8Array(0);

  return source.pipeThrough(new TransformStream({
    transform(chunk, controller) {
      const bytes = chunk instanceof Uint8Array ? chunk : new Uint8Array(chunk);
      if (mode === null) mode = bytes.length && bytes[0] === TS_SYNC ? 'ts' : 'raw';
      if (mode === 'raw') {
        controller.enqueue(bytes);
        return;
      }

      let buffer = pending.length ? new Uint8Array(pending.length + bytes.length) : bytes;
      if (pending.length) {
        buffer.set(pending, 0);
        buffer.set(bytes, pending.length);
      }

      const usable = Math.floor(buffer.length / TS_PACKET_SIZE) * TS_PACKET_SIZE;
      let rest = buffer.subarray(usable);
      if (rest.length && rest[0] !== TS_SYNC) {
        let sync = -1;
        for (let i = 1; i < rest.length; i += 1) {
          if (rest[i] === TS_SYNC) {
            sync = i;
            break;
          }
        }
        rest = sync === -1 ? new Uint8Array(0) : rest.subarray(sync);
      }
      pending = rest.slice();
      if (usable) controller.enqueue(buffer.subarray(0, usable));
    },
  }));
}

/**
 * Cria um stream que reconecta o upstream quando o provedor fecha a rajada.
 * A primeira resposta ja foi obtida; as seguintes sao feitas sob demanda.
 */
function reconnectingStream(target, request, env, firstResponse) {
  let response = firstResponse;
  let reader = response.body ? response.body.getReader() : null;
  let reconnects = 0;
  let failures = 0;

  return new ReadableStream({
    async pull(controller) {
      for (;;) {
        if (!reader) {
          controller.close();
          return;
        }

        let result;
        try {
          result = await reader.read();
        } catch (error) {
          if (failures < 5) failures += 1;
          else {
            controller.error(error);
            return;
          }
          result = { done: true, value: undefined };
        }

        if (!result.done) {
          failures = 0;
          controller.enqueue(result.value);
          return;
        }

        if (reconnects >= LIVE_MAX_RECONNECTS) {
          controller.close();
          return;
        }
        reconnects += 1;

        const delay = Math.min(LIVE_RETRY_BASE * Math.min(failures + 1, 8), LIVE_RETRY_MAX);
        await sleep(delay);

        try {
          ({ response } = await fetchUpstream(target, request, env, 30_000));
        } catch (error) {
          if (failures >= 5) {
            controller.error(error);
            return;
          }
          failures += 1;
          continue;
        }
        if (!response.ok || !response.body) {
          controller.close();
          return;
        }
        reader = response.body.getReader();
        failures = 0;
      }
    },
    cancel(reason) {
      try {
        reader?.cancel(reason);
      } catch { /* o upstream ja foi encerrado */ }
    },
  });
}

/* ------------------------------------------------------------------ */
/* rotas                                                                */
/* ------------------------------------------------------------------ */

function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extra,
    },
  });
}

async function handleRaw(request, target, env) {
  const { response: upstream } = await fetchUpstream(target, request, env, 60_000);
  const headers = responseHeaders(upstream);
  return new Response(request.method === 'HEAD' ? null : upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers,
  });
}

async function handleProxy(request, target, env, requestUrl) {
  const { response: upstream, url: finalUrl } = await fetchUpstream(target, request, env, 60_000);
  const headers = responseHeaders(upstream);

  if (isHlsManifest(upstream, new URL(finalUrl))) {
    let text;
    try {
      text = await upstream.text();
    } catch (error) {
      return json({ ok: false, error: `Falha ao ler o manifesto: ${error.message}` }, 502);
    }
    headers.set('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
    headers.delete('Content-Length');
    headers.delete('Content-Encoding');
    const rewritten = rewriteM3U8(text, finalUrl, requestUrl);
    return new Response(request.method === 'HEAD' ? null : rewritten, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers,
    });
  }

  const contentType = (upstream.headers.get('content-type') || '').toLowerCase();
  const contentLength = upstream.headers.get('content-length');
  const wantsLive = requestUrl.searchParams.get('live') === '1'
    || (/video\/mp2t/i.test(contentType) && !contentLength);

  if (request.method === 'HEAD') {
    return new Response(null, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers,
    });
  }

  if (!upstream.body) {
    return new Response(null, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers,
    });
  }

  if (wantsLive) {
    let source = reconnectingStream(target, request, env, upstream);
    if (/video\/mp2t/i.test(contentType)) source = alignMpegts(source);
    return new Response(source, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers,
    });
  }

  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers,
  });
}

export default {
  async fetch(request, env = {}) {
    const requestUrl = new URL(request.url);
    const path = requestUrl.pathname.replace(/\/+$/, '') || '/';

    if (request.method === 'OPTIONS') {
      const origin = corsOrigin(request, env);
      if (!origin) return new Response('Origem nao permitida.', { status: 403 });
      return new Response(null, {
        status: 204,
        headers: corsHeaders(request, env),
      });
    }

    if (path === '/health' || path === '/api/health') {
      const response = json({
        ok: true,
        service: 'nox-player-proxy',
        runtime: 'cloudflare-worker',
      });
      return withCors(response, request, env);
    }

    const isRaw = path === '/raw' || path === '/api/raw';
    const isProxy = path === '/proxy' || path === '/api/proxy';
    if (!isRaw && !isProxy) {
      const response = json({ ok: false, error: 'Rota nao encontrada.' }, 404);
      return withCors(response, request, env);
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      const response = json({ ok: false, error: 'Metodo nao permitido.' }, 405);
      return withCors(response, request, env);
    }

    let target;
    try {
      target = validateTarget(requestUrl.searchParams.get('url'));
    } catch (error) {
      const response = json({ ok: false, error: error.message }, 400);
      return withCors(response, request, env);
    }

    try {
      const response = isRaw
        ? await handleRaw(request, target, env)
        : await handleProxy(request, target, env, requestUrl);
      return withCors(response, request, env);
    } catch (error) {
      const response = json({
        ok: false,
        error: error?.message || 'Falha ao buscar o recurso.',
      }, 502);
      return withCors(response, request, env);
    }
  },
};
