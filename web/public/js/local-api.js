/**
 * Catalogo local do navegador.
 *
 * Esta camada substitui as APIs `/api/*` do servidor Node quando o player e
 * publicado como site estatico. Cada visitante informa a propria playlist: o
 * M3U e indexado neste navegador e guardado no IndexedDB. O Cloudflare Worker
 * apenas encaminha arquivos e streams.
 *
 * O contrato publico e o mesmo de `api.js`, para as telas nao precisarem
 * saber onde o catalogo foi processado.
 */
import {
  CONTENT_TYPES,
  channelsOfGroup,
  indexPool,
  parseM3U,
  searchPage,
  seriesSearchPage,
  slicePool,
} from '../lib/playlist.js';
import {
  CATEGORY_ACTIONS,
  matchCategory,
  normalizeCategoryList,
  organizeCategories,
} from '../lib/categories.js';
import { analyzeAdultContent } from '../lib/adult.js';
import { epgIdFor, parseEpg, programmesFor } from '../lib/epg.js';
import {
  chooseSeriesCover,
  matchSeries,
  normalizeMovie,
  normalizeSeries,
  playlistCreds,
  seriesBaseName,
  streamCreds,
} from '../lib/vod.js';
import {
  deleteCachedFile,
  persistCache,
  readCachedFile,
  writeCachedFile,
} from './browser-cache.js';
import { proxyBases, rotateProxyBase, workerEndpoint, directAllowed, markDirectBlocked } from './runtime-config.js';

const DEFAULT_LIMIT = 200;
const MAX_LIMIT = 500;
const MAX_IDS = 5000;
const PARENTAL_PIN_KEY = 'nox:parental-pin';
const VOD_CACHE_TTL = 30 * 60 * 1000;

function makeError(message, status = 400, requiresPin = false) {
  const error = new Error(message);
  error.status = status;
  if (requiresPin) error.requiresPin = true;
  return error;
}

function toInt(value, fallback, min, max) {
  const number = Number.parseInt(value, 10);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, number));
}

function normalizeTarget(raw) {
  const value = String(raw || '').trim();
  if (!value) throw makeError('Informe ?url=<playlist>.', 400);
  let target;
  try {
    target = new URL(value);
  } catch {
    throw makeError('URL invalida.', 400);
  }
  if (target.protocol !== 'http:' && target.protocol !== 'https:') {
    throw makeError('A URL precisa ser http ou https.', 400);
  }
  return target;
}

function defaultStorage() {
  try {
    return globalThis.localStorage || null;
  } catch {
    return null;
  }
}

/**
 * @param {object} [options]
 * @param {Function} [options.fetchImpl] fetch usado nas chamadas
 * @param {{read:Function,write:Function,delete:Function}} [options.cache] cache local
 * @param {{raw:Function,proxy:Function,health:Function}} [options.endpoints] rotas do Worker
 * @param {Storage|null} [options.storage] storage do PIN
 */
export function createLocalApi(options = {}) {
  const fetchImpl = options.fetchImpl
    || ((...args) => globalThis.fetch(...args));
  const cache = options.cache || {
    read: readCachedFile,
    write: writeCachedFile,
    delete: deleteCachedFile,
  };
  const storage = options.storage === undefined ? defaultStorage() : options.storage;
  const endpoints = options.endpoints || {
    raw: (url) => workerEndpoint('raw', { url }),
    proxy: (url, live) => workerEndpoint('proxy', live ? { url, live: '1' } : { url }),
    health: () => workerEndpoint('health'),
  };

  let currentPlaylist = null;
  let currentEpg = null;
  let currentEpgUrl = '';
  let sessionPin = '';
  let loadingState = new Map();
  let pendingPlaylist = new Map();
  let pendingEpg = new Map();

  const vodCache = new Map();
  const listCache = new Map();
  const coverCache = new Map();
  const pendingVod = new Map();

  function storedParentalPin() {
    try {
      const value = String(storage?.getItem(PARENTAL_PIN_KEY) || '').trim();
      return /^\d{4}$/.test(value) ? value : '0000';
    } catch {
      return '0000';
    }
  }

  function saveParentalPin(pin) {
    try {
      storage?.setItem(PARENTAL_PIN_KEY, pin);
      return true;
    } catch {
      return false;
    }
  }

  function unlocked() {
    return Boolean(sessionPin) && sessionPin === storedParentalPin();
  }

  function cacheGet(map, key) {
    const hit = map.get(key);
    if (!hit) return null;
    if (Date.now() - hit.at > VOD_CACHE_TTL) {
      map.delete(key);
      return null;
    }
    return hit.value;
  }

  function cachePut(map, key, value, max = 200) {
    map.set(key, { value, at: Date.now() });
    while (map.size > max) map.delete(map.keys().next().value);
  }

  /**
   * Busca direta no provedor, sem passar por proxy.
   *
   * Quando o provedor libera CORS, o proprio navegador consegue ler a
   * playlist, a API Xtream e os streams. E' o caminho preferencial: nada
   * da URL (que traz usuario e senha) sai do dispositivo do usuario, e o
   * site funciona mesmo sem nenhum servidor no meio.
   *
   * Se o provedor nao libera CORS, a requisicao falha (TypeError) e o
   * modo direto e' desligado: as chamadas seguintes voltam pelo proxy.
   *
   * @param {string} target URL do provedor
   * @param {object} init opcoes do fetch
   * @returns {Promise<Response|null>} resposta ou null (sem modo direto)
   */
  async function directResponse(target, init = {}) {
    if (options.endpoints) return null; // harness de teste: endpoints fixos
    if (!directAllowed()) return null;
    const url = String(target);
    if (!/^https?:\/\//i.test(url)) return null;
    try {
      const response = await fetchImpl(url, { ...init, mode: 'cors', credentials: 'omit' });
      if (!response.ok) return null;
      return response;
    } catch {
      // Sem CORS (ou bloqueio de rede): o proxy assume.
      markDirectBlocked();
      return null;
    }
  }

  async function rawResponse(target, init = {}) {
    // Modo direto: o navegador fala com o provedor (sem proxy).
    const direto = await directResponse(target, init);
    if (direto) return direto;

    // Com os endpoints padrao a base do proxy pode girar: um provedor que
    // recusa a saida do Cloudflare (403/404/429) passa a ser buscado pela
    // Serverless Function da Vercel, que sai por outra rede.
    const maxAttempts = options.endpoints ? 1 : Math.max(1, proxyBases.length);
    let lastError = null;

    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      let endpoint;
      try {
        endpoint = endpoints.raw(String(target));
      } catch (error) {
        throw makeError(error.message, 503);
      }

      let response;
      try {
        response = await fetchImpl(endpoint, init);
      } catch (error) {
        lastError = makeError(`Falha de rede ao buscar o recurso: ${error.message}`, 502);
        if (attempt + 1 < maxAttempts) {
          rotateProxyBase();
          continue;
        }
        throw lastError;
      }

      if (response.ok) return response;

      let detail = '';
      try {
        const body = await response.json();
        detail = body?.error || '';
      } catch { /* resposta sem JSON */ }

      if (attempt + 1 < maxAttempts) {
        rotateProxyBase();
        continue;
      }
      throw makeError(detail || `O provedor respondeu HTTP ${response.status}.`, response.status);
    }

    throw lastError || makeError('Falha ao buscar o recurso.', 502);
  }

  async function rawText(target, init) {
    const response = await rawResponse(target, init);
    return response.text();
  }

  async function rawJson(target, init) {
    const response = await rawResponse(target, init);
    const text = await response.text();
    try {
      return JSON.parse(text);
    } catch {
      const preview = text.slice(0, 120).replace(/\s+/g, ' ').trim();
      throw makeError(
        `O provedor nao devolveu JSON (${preview || 'resposta vazia'}).`,
        502,
      );
    }
  }

  function providerUrl(creds, action, extra = '') {
    return `${creds.base}player_api.php?username=${encodeURIComponent(creds.user)}`
      + `&password=${encodeURIComponent(creds.pass)}`
      + `&action=${encodeURIComponent(action)}${extra}`;
  }

  async function providerApi(creds, action, extra = '') {
    return rawJson(providerUrl(creds, action, extra));
  }

  async function providerCategories(creds) {
    const out = { live: [], movie: [], series: [] };
    await Promise.all(Object.entries(CATEGORY_ACTIONS).map(async ([type, action]) => {
      const key = `${creds.base}|${creds.user}:cats:${type}`;
      const cached = cacheGet(listCache, key);
      if (cached) {
        out[type] = cached;
        return;
      }
      try {
        const raw = await providerApi(creds, action);
        const list = normalizeCategoryList(raw);
        cachePut(listCache, key, list, 60);
        out[type] = list;
      } catch {
        out[type] = [];
      }
    }));
    return out;
  }

  async function seriesCategories(creds) {
    const key = `${creds.base}|${creds.user}:cats:series`;
    const cached = cacheGet(listCache, key);
    if (cached) return cached;
    const raw = await providerApi(creds, 'get_series_categories');
    const data = normalizeCategoryList(raw);
    cachePut(listCache, key, data, 60);
    return data;
  }

  async function seriesOfCategory(creds, categoryId) {
    const key = `${creds.base}|${creds.user}|cat:${categoryId}`;
    const cached = cacheGet(listCache, key);
    if (cached) return cached;
    const raw = await providerApi(creds, 'get_series', `&category_id=${encodeURIComponent(categoryId)}`);
    const data = Array.isArray(raw) ? raw : (raw && raw.series) || [];
    cachePut(listCache, key, data, 60);
    return data;
  }

  function providerFor(channel) {
    return streamCreds(channel?.url)
      || (currentPlaylist ? playlistCreds(currentPlaylist.sourceUrl) : null);
  }

  function publicCategory(category, adult) {
    return {
      key: category.key,
      id: category.id,
      label: category.label,
      count: category.count,
      depth: category.depth || 0,
      source: category.source,
      locked: Boolean(adult?.adultCategoryKeys.has(category.key)),
    };
  }

  function publicChannel(channel) {
    const labels = currentPlaylist?.categoryLabels?.[channel.type];
    const adult = currentPlaylist?.adult;
    return {
      id: channel.id,
      name: channel.name,
      group: channel.group,
      groupLabel: channel.groupLabel,
      categoryLabel: (labels && labels.get(channel.group)) || channel.groupLabel,
      logo: channel.logo,
      tvgId: channel.tvgId,
      url: channel.url,
      kind: channel.kind,
      type: channel.type,
      ...(adult?.adultIds.has(channel.id) ? { adult: true } : {}),
    };
  }

  function seriesCard(channel) {
    const item = publicChannel(channel);
    item.name = seriesBaseName(channel.name) || channel.name;
    return item;
  }

  function playlistSummary(data, stats) {
    const adult = data.adult || analyzeAdultContent(data);
    return {
      ok: true,
      total: data.total,
      liveCount: data.liveIndex.length,
      seriesTotal: data.seriesAll.length,
      typeCounts: {
        live: data.typeCounts.live,
        movie: data.typeCounts.movie,
        series: data.typeCounts.series,
      },
      categories: {
        live: (data.categories.live || []).map((cat) => publicCategory(cat, adult)),
        movie: (data.categories.movie || []).map((cat) => publicCategory(cat, adult)),
        series: (data.categories.series || []).map((cat) => publicCategory(cat, adult)),
      },
      parental: {
        required: true,
        unlocked: unlocked(),
        padrao: storedParentalPin() === '0000',
      },
      categoriesSource: data.categoriesSource || {
        live: 'playlist',
        movie: 'playlist',
        series: 'playlist',
      },
      groups: data.groups.map((group) => ({
        key: group.key,
        label: group.label,
        count: group.count,
        live: group.live,
        primary: group.primary,
        locked: adult.adultGroups.has(group.key),
        types: {
          live: group.types.live,
          movie: group.types.movie,
          series: (data.seriesByGroup.get(group.key) || []).length,
        },
      })),
      bytes: data.bytes,
      fetchMs: stats.fetchMs,
      parseMs: stats.parseMs,
      organizeMs: stats.organizeMs || 0,
      cached: stats.cached,
      stale: false,
    };
  }

  function validarPlaylist(text) {
    const clean = String(text || '').trim();
    if (!clean) throw makeError('O provedor devolveu a playlist vazia.', 502);
    if (!/#EXTINF/i.test(clean)) {
      throw makeError('O provedor devolveu um conteudo que nao parece uma playlist M3U.', 502);
    }
  }

  function validarEpg(text) {
    const clean = String(text || '').trim();
    if (!clean) throw makeError('O provedor devolveu a programacao vazia.', 502);
    if (!/<tv[\s>]/i.test(clean)) {
      throw makeError('O provedor devolveu um conteudo que nao parece um XMLTV.', 502);
    }
    if (!/<channel[\s>]/i.test(clean) && !/<programme[\s>]/i.test(clean)) {
      throw makeError('O provedor devolveu uma programacao sem canais nem programas.', 502);
    }
  }

  async function indexPlaylist(text, key, apiCategories, started, cached) {
    const parseStarted = Date.now();
    const parsed = await parseM3U(text, key, (_lines, channels) => {
      const state = loadingState.get(key);
      if (state) state.message = `Indexando canais... (${channels.toLocaleString('pt-BR')})`;
    });
    const parseMs = Date.now() - parseStarted;

    const organizeStarted = Date.now();
    const data = organizeCategories(parsed, apiCategories);
    const organizeMs = Date.now() - organizeStarted;
    data.adult = analyzeAdultContent(data);

    return {
      data,
      stats: {
        bytes: data.bytes,
        fetchMs: cached ? 0 : Date.now() - started - parseMs - organizeMs,
        parseMs,
        organizeMs,
        cached,
        stale: false,
      },
    };
  }

  async function loadPlaylist(key, refresh) {
    const state = {
      state: 'downloading',
      bytes: 0,
      total: 0,
      message: 'Baixando playlist...',
    };
    loadingState.set(key, state);
    const started = Date.now();

    if (!refresh) {
      const saved = await cache.read('playlist', key).catch(() => null);
      if (saved && typeof saved.m3u === 'string' && saved.m3u.trim()) {
        state.state = 'parsing';
        state.message = 'Usando a playlist guardada neste navegador...';
        const { data, stats } = await indexPlaylist(
          saved.m3u,
          key,
          saved.categories || null,
          started,
          true,
        );
        loadingState.set(key, {
          state: 'ready',
          bytes: data.bytes,
          total: data.bytes,
          message: 'Playlist carregada do cache local.',
        });
        return { data, stats };
      }
    }

    state.message = 'Baixando playlist...';
    const text = await rawText(key);
    validarPlaylist(text);
    state.state = 'parsing';
    state.message = `Indexando ${(text.length / 1024 / 1024).toFixed(1)} MB...`;

    const creds = playlistCreds(key);
    state.message = creds
      ? 'Organizando categorias do provedor...'
      : 'Organizando categorias da playlist...';
    const apiCategories = creds ? await providerCategories(creds) : null;

    const { data, stats } = await indexPlaylist(text, key, apiCategories, started, false);
    cache.write('playlist', key, {
      m3u: text,
      categories: apiCategories,
      savedAt: Date.now(),
    }).catch(() => {});
    persistCache().catch(() => {});
    loadingState.set(key, {
      state: 'ready',
      bytes: data.bytes,
      total: data.bytes,
      message: 'Pronto.',
    });
    return { data, stats };
  }

  async function playlist(rawUrl, refresh = false) {
    const target = normalizeTarget(rawUrl);
    const key = target.toString();
    if (!refresh && currentPlaylist?.sourceUrl === key) {
      return playlistSummary(currentPlaylist, {
        fetchMs: 0,
        parseMs: 0,
        organizeMs: 0,
        cached: true,
      });
    }
    if (pendingPlaylist.has(key)) return pendingPlaylist.get(key);

    const promise = (async () => {
      try {
        const { data, stats } = await loadPlaylist(key, refresh);
        currentPlaylist = data;
        return playlistSummary(data, stats);
      } catch (error) {
        const message = error?.message || 'Falha ao carregar a playlist.';
        loadingState.set(key, { state: 'error', bytes: 0, total: 0, message, error: message });
        throw makeError(message, error?.status || 502);
      }
    })();
    pendingPlaylist.set(key, promise);
    try {
      return await promise;
    } finally {
      if (pendingPlaylist.get(key) === promise) pendingPlaylist.delete(key);
    }
  }

  async function status(rawUrl) {
    let key = String(rawUrl || '');
    try {
      key = normalizeTarget(rawUrl).toString();
    } catch { /* mantem o valor recebido */ }
    if (currentPlaylist?.sourceUrl === key) {
      return { state: 'ready', bytes: currentPlaylist.bytes, total: currentPlaylist.bytes, message: 'Pronto.' };
    }
    return loadingState.get(key) || loadingState.get(`epg:${key}`) || { state: 'idle' };
  }

  async function channels(params = {}) {
    if (!currentPlaylist) throw makeError('Nenhuma playlist carregada ainda.', 409);
    const group = params.group || '__all__';
    const search = String(params.q || '').trim();
    const kind = CONTENT_TYPES.includes(params.type) ? params.type : null;
    const adult = currentPlaylist.adult || analyzeAdultContent(currentPlaylist);
    const categoriaAdulta = adult.adultCategoryKeys.has(group) || adult.adultGroups.has(group);
    if (categoriaAdulta && !unlocked()) {
      throw makeError('PIN necessario para acessar esta categoria.', 403, true);
    }
    const skip = unlocked() ? null : adult.adultIndexes;
    const offset = toInt(params.offset, 0, 0, Number.MAX_SAFE_INTEGER);
    const limit = toInt(params.limit, DEFAULT_LIMIT, 1, MAX_LIMIT);

    if (params.id) {
      const found = currentPlaylist.byId.get(String(params.id));
      const blocked = found && skip && adult.adultIds.has(found.id);
      return {
        ok: true,
        total: found && !blocked ? 1 : 0,
        offset: 0,
        limit: 1,
        items: found && !blocked ? [publicChannel(found)] : [],
      };
    }

    if (kind === 'series') {
      const pool = group && group !== '__all__'
        ? (currentPlaylist.seriesByCategory?.get(group)
          || currentPlaylist.seriesByGroup.get(group)
          || [])
        : currentPlaylist.seriesAll;
      let page;
      if (search) {
        page = seriesSearchPage(currentPlaylist, pool, search, offset, limit, skip);
      } else {
        page = slicePool(currentPlaylist.channels, pool, skip, offset, limit, true);
      }
      return {
        ok: true,
        total: page.total,
        offset,
        limit,
        items: page.items.map(seriesCard),
      };
    }

    const pool = indexPool(currentPlaylist, group, kind);
    const page = search
      ? searchPage(currentPlaylist, pool, search, offset, limit, skip)
      : slicePool(currentPlaylist.channels, pool, skip, offset, limit, kind === 'movie');
    return {
      ok: true,
      total: page.total,
      offset,
      limit,
      items: page.items.map(publicChannel),
    };
  }

  async function channelsByIds(ids, historyOnly = false) {
    if (!currentPlaylist) throw makeError('Nenhuma playlist carregada ainda.', 409);
    const list = (Array.isArray(ids) ? ids : []).slice(0, MAX_IDS).map(String);
    const adult = currentPlaylist.adult || analyzeAdultContent(currentPlaylist);
    const excludeAdults = historyOnly || !unlocked();
    const excludedAdultIds = excludeAdults
      ? list.filter((id) => {
        const channel = currentPlaylist.byId.get(id);
        return channel && adult.adultIds.has(channel.id);
      })
      : [];
    const items = list
      .map((id) => currentPlaylist.byId.get(id))
      .filter(Boolean)
      .filter((channel) => !excludeAdults || !adult.adultIds.has(channel.id))
      .map(publicChannel);
    return {
      ok: true,
      total: items.length,
      items,
      excludedAdultIds,
    };
  }

  async function favorites(ids) {
    return channelsByIds(ids, false);
  }

  async function historyByIds(ids) {
    return channelsByIds(ids, true);
  }

  function vodIdFromUrl(url) {
    const file = String(url || '').split('?')[0].split('/').pop() || '';
    const id = file.replace(/\..{1,5}$/, '');
    return /^\d+$/.test(id) ? id : '';
  }

  function withPending(key, run) {
    const inFlight = pendingVod.get(key);
    if (inFlight) return inFlight;
    const promise = Promise.resolve().then(run).finally(() => pendingVod.delete(key));
    pendingVod.set(key, promise);
    return promise;
  }

  function basicVodDetail(channel) {
    return {
      id: channel.id,
      tipo: channel.type === 'series' ? 'series' : 'movie',
      titulo: channel.name,
      ano: '',
      generos: [],
      nota: null,
      duracao: '',
      plot: '',
      elenco: [],
      diretor: '',
      pais: '',
      classificacao: '',
      capa: channel.logo || '',
      fundo: channel.logo || '',
      fundos: [],
      trailer: '',
      lancamento: '',
      dataAdicionada: '',
      tituloOriginal: '',
      nota5: 0,
      categoria: channel.group || '',
      categorias: '',
      temporadaInfos: [],
      temporadas: [],
      episodioAtual: channel.url || '',
      streamUrl: channel.url || '',
    };
  }

  async function buildVodDetail(channel) {
    const creds = providerFor(channel);
    if (!creds) return basicVodDetail(channel);

    if (/\/movies?\//i.test(String(channel.url))) {
      const vodId = vodIdFromUrl(channel.url);
      if (!vodId) throw makeError('Nao foi possivel reconhecer o id deste filme na URL.', 502);
      return withPending(`movie:${vodId}`, async () => {
        const cached = cacheGet(vodCache, `movie:${vodId}`);
        if (cached) return cached;
        const raw = await providerApi(creds, 'get_vod_info', `&vod_id=${vodId}`);
        const detail = normalizeMovie(channel, raw?.info || {}, raw?.movie_data || {});
        cachePut(vodCache, `movie:${vodId}`, detail, 120);
        return detail;
      });
    }

    const epId = vodIdFromUrl(channel.url);
    if (!epId) throw makeError('Nao foi possivel reconhecer o id deste episodio na URL.', 502);
    return withPending(`serie:ep:${epId}`, async () => {
      const epKey = `${creds.base}|${creds.user}:ep:${epId}`;
      let seriesId = cacheGet(vodCache, epKey);
      let entry = null;
      if (seriesId) {
        const cachedDetail = cacheGet(vodCache, `serie:${seriesId}`);
        if (cachedDetail) return cachedDetail;
      } else {
        const cats = await seriesCategories(creds);
        const category = matchCategory(cats, channel.group, 70);
        if (!category) {
          throw makeError(`A categoria "${channel.group || '(sem categoria)'}" nao existe na API do provedor.`, 502);
        }
        const list = await seriesOfCategory(creds, category.id);
        entry = matchSeries(channel.name, list);
        if (!entry) throw makeError('Nao foi possivel identificar a serie deste episodio no provedor.', 502);
        seriesId = String(entry.series_id);
        cachePut(vodCache, epKey, seriesId, 120);
      }
      return withPending(`serie:${seriesId}`, async () => {
        const cached = cacheGet(vodCache, `serie:${seriesId}`);
        if (cached) return cached;
        const raw = await providerApi(
          creds,
          'get_series_info',
          `&series_id=${encodeURIComponent(seriesId)}`,
        );
        const detail = normalizeSeries(
          channel,
          entry || {},
          raw?.info || {},
          raw?.episodes || {},
          creds,
          raw?.seasons || [],
        );
        if (!detail.temporadas.length) {
          throw makeError('O provedor nao retornou episodios para esta serie.', 502);
        }
        cachePut(vodCache, `serie:${seriesId}`, detail, 120);
        return detail;
      });
    });
  }

  async function vodInfo(id) {
    if (!currentPlaylist) throw makeError('Nenhuma playlist carregada ainda.', 409);
    const channel = currentPlaylist.byId.get(String(id || '').trim());
    if (!channel) throw makeError('Canal nao encontrado.', 404);
    const adult = currentPlaylist.adult || analyzeAdultContent(currentPlaylist);
    if (adult.adultIds.has(channel.id) && !unlocked()) {
      throw makeError('PIN necessario para acessar este conteudo.', 403, true);
    }
    const detail = await buildVodDetail(channel);
    return { ok: true, detail };
  }

  async function resolveSeriesCovers(ids) {
    const covers = {};
    const pending = [];
    for (const id of ids) {
      const cached = cacheGet(coverCache, id);
      if (cached) covers[id] = cached;
      else pending.push(id);
    }
    if (!pending.length) return covers;

    const fallback = (id) => {
      if (covers[id]) return;
      const channel = currentPlaylist.byId.get(id);
      const choice = chooseSeriesCover(channel, null);
      if (choice.url) covers[id] = choice.url;
    };

    const groups = new Map();
    for (const id of pending) {
      const channel = currentPlaylist.byId.get(id);
      if (!channel) continue;
      const creds = providerFor(channel);
      if (!creds) {
        fallback(id);
        continue;
      }
      const key = `${creds.base}|${creds.user}|${channel.group}`;
      if (!groups.has(key)) groups.set(key, { creds, canal: channel, ids: [] });
      groups.get(key).ids.push(id);
    }

    const queue = [...groups.values()];
    const workers = [];
    for (let i = 0; i < Math.min(4, queue.length); i += 1) {
      workers.push((async () => {
        while (queue.length) {
          const group = queue.shift();
          try {
            const cats = await seriesCategories(group.creds);
            const category = matchCategory(cats, group.canal.group, 70);
            if (!category) {
              for (const id of group.ids) fallback(id);
              continue;
            }
            const list = await seriesOfCategory(group.creds, category.id);
            for (const id of group.ids) {
              const channel = currentPlaylist.byId.get(id);
              const entry = channel ? matchSeries(channel.name, list) : null;
              const choice = chooseSeriesCover(channel, entry);
              if (!choice.url) continue;
              covers[id] = choice.url;
              if (choice.fromProvider) cachePut(coverCache, id, choice.url, 200);
            }
          } catch {
            for (const id of group.ids) fallback(id);
          }
        }
      })());
    }
    await Promise.all(workers);
    return covers;
  }

  async function vodCovers(ids) {
    if (!currentPlaylist) throw makeError('Nenhuma playlist carregada ainda.', 409);
    const list = (Array.isArray(ids) ? ids : []).slice(0, 200);
    if (!list.length) return { ok: true, covers: {} };
    const adult = !unlocked()
      ? (currentPlaylist.adult || analyzeAdultContent(currentPlaylist))
      : null;
    const pedidos = adult ? list.filter((id) => !adult.adultIds.has(id)) : list;
    const covers = await resolveSeriesCovers(pedidos);
    return { ok: true, covers };
  }

  function account(rawUrl) {
    const source = String(rawUrl || '').trim() || currentPlaylist?.sourceUrl || '';
    if (!source) return Promise.reject(makeError('Nenhuma playlist carregada ainda.', 409));
    const creds = playlistCreds(source);
    if (!creds) {
      return Promise.resolve({ ok: false, error: 'A URL da playlist nao tem credenciais do provedor.' });
    }
    const key = `${creds.base}|${creds.user}`;
    const cached = cacheGet(vodCache, `account:${key}`);
    if (cached) return Promise.resolve(cached);
    return providerApi(creds, 'user_info')
      .then((raw) => {
        const info = raw?.user_info || {};
        const exp = Number(info.exp_date);
        const hasExp = Number.isFinite(exp) && exp > 0;
        const data = {
          ok: true,
          status: String(info.status || ''),
          trial: Number(info.is_trial) === 1,
          activeConnections: Number(info.active_cons) || 0,
          maxConnections: Number(info.max_connections) || 0,
          createdAt: Number(info.created_at) || null,
          expiresAt: hasExp ? new Date(exp * 1000).toISOString() : null,
        };
        cachePut(vodCache, `account:${key}`, data, 30);
        return data;
      })
      .catch((error) => ({ ok: false, error: error?.message || 'Falha ao consultar a conta.' }));
  }

  async function loadEpg(rawUrl, refresh) {
    const target = normalizeTarget(rawUrl);
    const key = target.toString();
    if (!refresh && currentEpg && currentEpgUrl === key) {
      return {
        data: currentEpg,
        stats: {
          channels: currentEpg.channelCount,
          programmes: currentEpg.programmeCount,
          bytes: currentEpg.bytes,
          ms: 0,
          cached: true,
        },
      };
    }

    const state = { state: 'downloading', bytes: 0, total: 0, message: 'Baixando EPG...' };
    loadingState.set(`epg:${key}`, state);
    const started = Date.now();
    try {
      let xml = '';
      let cached = false;
      if (!refresh) {
        const saved = await cache.read('epg', key).catch(() => null);
        if (saved && typeof saved.xml === 'string' && saved.xml.trim()) {
          xml = saved.xml;
          cached = true;
          state.state = 'parsing';
          state.message = 'Usando a programacao guardada neste navegador...';
        }
      }
      if (!xml) {
        xml = await rawText(key);
        validarEpg(xml);
        state.state = 'parsing';
        state.message = 'Indexando programacao...';
        cache.write('epg', key, { xml, savedAt: Date.now() }).catch(() => {});
      }
      const data = await parseEpg(xml);
      currentEpg = data;
      currentEpgUrl = key;
      const stats = {
        channels: data.channelCount,
        programmes: data.programmeCount,
        bytes: data.bytes,
        ms: Date.now() - started,
        cached,
      };
      loadingState.set(`epg:${key}`, {
        state: 'ready',
        bytes: data.bytes,
        total: data.bytes,
        message: 'Pronto.',
      });
      return { data, stats };
    } catch (error) {
      const message = error?.message || 'Falha ao carregar o EPG.';
      loadingState.set(`epg:${key}`, { state: 'error', bytes: 0, total: 0, message, error: message });
      throw makeError(message, error?.status || 502);
    }
  }

  function epgSummary(stats) {
    return {
      ok: true,
      channels: stats.channels,
      programmes: stats.programmes,
      bytes: stats.bytes,
      ms: stats.ms,
      cached: stats.cached,
    };
  }

  async function epg(rawUrl, refresh = false) {
    const target = normalizeTarget(rawUrl);
    const key = target.toString();
    const inFlight = pendingEpg.get(key);
    if (inFlight) {
      const { stats } = await inFlight;
      return epgSummary(stats);
    }
    const promise = loadEpg(key, refresh);
    pendingEpg.set(key, promise);
    try {
      const { stats } = await promise;
      return epgSummary(stats);
    } finally {
      if (pendingEpg.get(key) === promise) pendingEpg.delete(key);
    }
  }

  async function epgChannel(id) {
    if (!currentEpg) throw makeError('Nenhum EPG carregado ainda.', 409);
    if (!currentPlaylist) throw makeError('Nenhuma playlist carregada ainda.', 409);
    const channel = currentPlaylist.byId.get(String(id || ''));
    if (!channel) throw makeError('Canal nao encontrado.', 404);
    return { ok: true, ...programmesFor(currentEpg, channel) };
  }

  async function epgNow(params = {}) {
    if (!currentEpg) throw makeError('Nenhum EPG carregado ainda.', 409);
    if (!currentPlaylist) throw makeError('Nenhuma playlist carregada ainda.', 409);
    const group = params.group || '__live__';
    const list = group === '__all__'
      ? currentPlaylist.liveIndex.map((index) => currentPlaylist.channels[index])
      : channelsOfGroup(currentPlaylist, group);
    const now = Date.now();
    const items = [];
    for (const channel of list) {
      const epgId = epgIdFor(currentEpg, channel);
      if (!epgId) continue;
      const programmes = currentEpg.byId.get(epgId) || [];
      for (const programme of programmes) {
        if (programme.start <= now && (programme.stop === null || programme.stop > now)) {
          items.push({
            channelId: channel.id,
            title: programme.title,
            start: programme.start,
            stop: programme.stop,
          });
          break;
        }
      }
    }
    return { ok: true, total: items.length, items };
  }

  async function probe(url) {
    let endpoint;
    try {
      endpoint = endpoints.proxy(String(url), false);
    } catch (error) {
      throw makeError(error.message, 503);
    }
    const response = await fetchImpl(endpoint, { headers: { Range: 'bytes=0-1' } });
    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    try { await response.body?.cancel(); } catch { /* stream ja encerrado */ }
    let kind = 'unknown';
    if (/mpegurl/.test(contentType)) kind = 'hls';
    else if (/mp2t|mpeg-?ts/.test(contentType)) kind = 'mpegts';
    else if (/^(video|audio)\//.test(contentType)) kind = 'direct';
    return { ok: true, contentType, kind };
  }

  async function health() {
    let endpoint;
    try {
      endpoint = endpoints.health();
    } catch (error) {
      throw makeError(error.message, 503);
    }
    const response = await fetchImpl(endpoint);
    if (!response.ok) throw makeError(`Proxy indisponivel (HTTP ${response.status}).`, response.status);
    const data = await response.json().catch(() => ({}));
    return {
      ...data,
      ok: true,
      runtime: 'browser',
      playlistLoaded: Boolean(currentPlaylist),
      playlistTypes: currentPlaylist ? currentPlaylist.typeCounts : null,
      epgLoaded: Boolean(currentEpg),
      parentalPadrao: storedParentalPin() === '0000',
      modoDireto: directAllowed(),
    };
  }

  async function clearCache({ url, epgUrl = '' } = {}) {
    let key = '';
    try {
      key = normalizeTarget(url).toString();
    } catch {
      throw makeError('Informe a URL da playlist.', 400);
    }
    await cache.delete('playlist', key).catch(() => {});
    if (currentPlaylist?.sourceUrl === key) currentPlaylist = null;
    loadingState.delete(key);
    pendingPlaylist.delete(key);
    vodCache.clear();
    coverCache.clear();
    listCache.clear();
    pendingVod.clear();

    let epgKey = '';
    if (epgUrl) {
      try {
        epgKey = normalizeTarget(epgUrl).toString();
      } catch { /* EPG opcional invalido: ignora */ }
    }
    if (epgKey) {
      await cache.delete('epg', epgKey).catch(() => {});
      loadingState.delete(`epg:${epgKey}`);
      pendingEpg.delete(epgKey);
      if (currentEpgUrl === epgKey) {
        currentEpg = null;
        currentEpgUrl = '';
      }
    }
    return { ok: true };
  }

  async function parental() {
    return {
      ok: true,
      required: true,
      padrao: storedParentalPin() === '0000',
    };
  }

  async function parentalCheck(pin) {
    if (String(pin || '').trim() !== storedParentalPin()) {
      throw makeError('PIN incorreto.', 403);
    }
    return { ok: true };
  }

  async function parentalChangePin(atual, novo) {
    if (String(atual || '').trim() !== storedParentalPin()) {
      throw makeError('PIN atual incorreto.', 403);
    }
    const next = String(novo || '').trim();
    if (!/^\d{4}$/.test(next)) {
      throw makeError('O novo PIN deve ter 4 digitos.', 400);
    }
    if (!saveParentalPin(next)) {
      throw makeError('Nao foi possivel gravar o PIN neste navegador.', 500);
    }
    return { ok: true, padrao: next === '0000' };
  }

  /**
   * URL usada pelo player para buscar a midia.
   *
   * No modo direto e' a URL do proprio provedor: o hls.js/mpegts.js falam
   * com ele, que libera CORS. Sem CORS, a URL passa pelo proxy (que
   * reescreve o manifesto HLS e reconnecta as rajadas MPEG-TS).
   *
   * @param {string} url URL original do canal
   * @param {boolean} live stream ao vivo (MPEG-TS)
   * @returns {string}
   */
  function proxyUrl(url, live = false) {
    if (!options.endpoints && directAllowed()) return String(url);
    return endpoints.proxy(String(url), Boolean(live));
  }

  return {
    // Playlist e catalogo.
    playlist,
    status,
    health,
    channels,
    favorites,
    channelsByIds: historyByIds,
    vodInfo,
    vodCovers,
    account,
    epg,
    epgChannel,
    epgNow,
    probe,
    clearCache,
    proxyUrl,

    // Controle dos pais.
    setParentalPin: (pin) => { sessionPin = String(pin || '').trim(); },
    parental,
    parentalCheck,
    parentalChangePin,
  };
}
