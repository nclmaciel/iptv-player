/**
 * Cliente da API do player.
 *
 * Ha dois backends com o mesmo contrato:
 *  - o servidor Node (`server.js`), usado no desenvolvimento em localhost;
 *  - o catalogo local do navegador (`local-api.js`), usado no site estatico
 *    publicado na Vercel, onde cada visitante informa a propria playlist.
 *
 * O modo pode ser forçado em `globalThis.NOX_CONFIG.catalog` (`'local'` ou
 * `'server'`). Sem essa opcao, localhost usa o Node e qualquer outro host usa
 * o catalogo local.
 */

import { createLocalApi } from './local-api.js';

/**
 * PIN do controle dos pais (em memoria).
 *
 * Vive so nesta aba: recarregar a pagina tranca as categorias adultas de
 * novo. Quando ha PIN, ele viaja no header `X-Parental-Pin` de toda chamada
 * (fora da URL, para nao sobrar no historico).
 */
let parentalPin = '';

async function request(url, options) {
  const opts = { ...(options || {}) };
  const headers = { ...(opts.headers || {}) };
  if (parentalPin) headers['X-Parental-Pin'] = parentalPin;
  opts.headers = headers;
  const res = await fetch(url, opts);
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok || (data && data.ok === false)) {
    const message = (data && data.error) || `HTTP ${res.status}`;
    const error = new Error(message);
    error.status = res.status;
    // O servidor avisa que a categoria pede o PIN do controle dos pais.
    if (data && data.requiresPin) error.requiresPin = true;
    throw error;
  }
  return data;
}

function get(url) {
  return request(url);
}

function post(url, body) {
  return request(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

/** Rota de streaming do servidor Node. */
function serverProxyUrl(url, live = false) {
  return `/api/proxy?url=${encodeURIComponent(url)}${live ? '&live=1' : ''}`;
}

const serverApi = {
  playlist: (url, refresh = false) =>
    get(`/api/playlist?url=${encodeURIComponent(url)}${refresh ? '&refresh=1' : ''}`),
  status: (url) => get(`/api/status?url=${encodeURIComponent(url)}`),
  health: () => get('/api/health'),
  channels: ({ group = '__all__', type = '', q = '', offset = 0, limit = 200, id = '' }) => {
    const params = new URLSearchParams({ group, type, q, offset: String(offset), limit: String(limit) });
    if (id) params.set('id', id);
    return get(`/api/channels?${params.toString()}`);
  },
  favorites: (ids) => post('/api/channels/favorites', { ids }),
  // Canais por id para os HISTORICOS ("Visto Recentemente" e "Continue
  // Assistindo"). Esta rota nunca devolve conteudo adulto, mesmo depois que
  // o PIN do controle dos pais foi informado.
  channelsByIds: (ids) => post('/api/channels/ids', { ids }),
  vodInfo: (id) => get(`/api/vod/info?id=${encodeURIComponent(id)}`),
  vodCovers: (ids) => get(`/api/vod/covers?ids=${encodeURIComponent(ids.join(','))}`),
  account: (url) => get(`/api/account${url ? `?url=${encodeURIComponent(url)}` : ''}`),
  epg: (url, refresh = false) => get(`/api/epg?url=${encodeURIComponent(url)}${refresh ? '&refresh=1' : ''}`),
  // O tipo real de um stream: a URL do canal nem sempre tem extensao (o
  // provedor entrega MPEG-TS em /usuario/senha/id) e so' o Content-Type
  // diz qual player usar.
  probe: (url) => get(`/api/probe?url=${encodeURIComponent(url)}`),
  epgChannel: (id) => get(`/api/epg/channel?id=${encodeURIComponent(id)}`),
  epgNow: ({ group = '__live__' }) => get(`/api/epg/now?${new URLSearchParams({ group })}`),
  // Apaga o cache (memoria + disco) de uma playlist que o usuario excluiu.
  clearCache: ({ url, epgUrl = '' }) => post('/api/cache/clear', { url, epgUrl }),

  // --- controle dos pais (PIN das categorias adultas) ---
  /** Guarda o PIN na sessao (vazio = trancado). */
  setParentalPin: (pin) => { parentalPin = String(pin || '').trim(); },
  /** Estado do controle dos pais (sem expor o PIN). */
  parental: () => get('/api/parental'),
  /** Confere o PIN informado. */
  parentalCheck: (pin) => post('/api/parental/check', { pin }),
  /** Troca o PIN (exige o atual). */
  parentalChangePin: (atual, novo) => post('/api/parental/pin', { atual, novo }),

  // --- streaming ---
  /** URL de proxy usada pelo player e pela sondagem de Content-Type. */
  proxyUrl: serverProxyUrl,
};

/** O host atual tem um servidor Node servindo `/api/*`? */
function usaCatalogoLocal() {
  const mode = String(globalThis.NOX_CONFIG?.catalog || '').trim().toLowerCase();
  if (mode === 'local' || mode === 'browser') return true;
  if (mode === 'server' || mode === 'node') return false;
  const host = String(globalThis.location?.hostname || '').trim().toLowerCase();
  if (!host) return false;
  return host !== 'localhost'
    && host !== '127.0.0.1'
    && host !== '::1'
    && host !== '[::1]'
    && !host.endsWith('.localhost');
}

export const api = usaCatalogoLocal() ? createLocalApi() : serverApi;
