/** Cliente da API do servidor local. */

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

export const api = {
  // safe: esconde o conteudo adulto (categorias e itens) quando o filtro
  // "Ocultar conteudo adulto" esta ligado nas configuracoes.
  playlist: (url, refresh = false, safe = false) =>
    get(`/api/playlist?url=${encodeURIComponent(url)}${refresh ? '&refresh=1' : ''}${safe ? '&safe=1' : ''}`),
  status: (url) => get(`/api/status?url=${encodeURIComponent(url)}`),
  health: () => get('/api/health'),
  channels: ({ group = '__all__', type = '', q = '', offset = 0, limit = 200, id = '', safe = false }) => {
    const params = new URLSearchParams({ group, type, q, offset: String(offset), limit: String(limit) });
    if (id) params.set('id', id);
    if (safe) params.set('safe', '1');
    return get(`/api/channels?${params.toString()}`);
  },
  favorites: (ids, safe = false) => post('/api/channels/favorites', { ids, safe }),
  // Canais por id: alimenta o grupo "Visto Recentemente" (o historico fica
  // no navegador; o servidor devolve os canais a partir dos ids).
  channelsByIds: (ids, safe = false) => post('/api/channels/ids', { ids, safe }),
  vodInfo: (id, safe = false) => get(`/api/vod/info?id=${encodeURIComponent(id)}${safe ? '&safe=1' : ''}`),
  vodCovers: (ids) => get(`/api/vod/covers?ids=${encodeURIComponent(ids.join(','))}`),
  account: (url) => get(`/api/account${url ? `?url=${encodeURIComponent(url)}` : ''}`),
  epg: (url, refresh = false) => get(`/api/epg?url=${encodeURIComponent(url)}${refresh ? '&refresh=1' : ''}`),
  // O tipo real de um stream: a URL do canal nem sempre tem extensao (o
  // provedor entrega MPEG-TS em /usuario/senha/id) e so' o Content-Type
  // diz qual player usar.
  probe: (url) => get(`/api/probe?url=${encodeURIComponent(url)}`),
  epgChannel: (id) => get(`/api/epg/channel?id=${encodeURIComponent(id)}`),
  epgNow: ({ group = '__live__' }) => get(`/api/epg/now?${new URLSearchParams({ group })}`),

  // --- controle dos pais (PIN das categorias adultas) ---
  /** Guarda o PIN na sessao (vazio = trancado). */
  setParentalPin: (pin) => { parentalPin = String(pin || '').trim(); },
  /** Estado do controle dos pais (sem expor o PIN). */
  parental: () => get('/api/parental'),
  /** Confere o PIN informado. */
  parentalCheck: (pin) => post('/api/parental/check', { pin }),
  /** Troca o PIN (exige o atual). */
  parentalChangePin: (atual, novo) => post('/api/parental/pin', { atual, novo }),
};
