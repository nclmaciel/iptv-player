/* ------------------------------------------------------------------ */
/* progresso do VOD ("Continue Assistindo")                            */
/* ------------------------------------------------------------------ */
//
// O progresso do que o usuario comecou a assistir fica no navegador
// (localStorage), com uma lista por playlist: trocar de provedor nao
// mistura as listas.
//
// A unidade da lista e o TITULO, nao o stream. Um filme e uma entrada; uma
// serie e UMA entrada, nao uma por episodio: comecar outro episodio de uma
// serie atualiza a entrada que ja existe, em vez de empilhar uma copia da
// serie em "Continue Assistindo" (um cartao por episodio assistido — a
// serie aparecia duplicada, triplicada...).
//
// Dentro da serie, a entrada guarda a posicao de cada episodio comecado
// (`episodios`, no maximo PROGRESS_EPS por serie): o que a lista retoma e o
// episodio mais recente, mas os anteriores continuam reconheciveis na
// pagina de detalhes (e o player retoma cada um de onde parou).
//
// So o registro mora aqui: as funcoes sao puras (recebem e devolvem listas
// de entradas). O storage e a tela ficam no app.js.

/* Regras do progresso do VOD ("Continue Assistindo"):
 *  - so entra na lista o que passou de PROGRESS_MIN segundos;
 *  - perto do fim (menos de PROGRESS_FIM segundos) o item sai da lista;
 *  - a lista guarda no maximo PROGRESS_MAX itens, do mais recente para o
 *    mais antigo;
 *  - por serie, no maximo PROGRESS_EPS episodios com progresso. */
export const PROGRESS_MIN = 30;
export const PROGRESS_FIM = 20;
export const PROGRESS_MAX = 40;
export const PROGRESS_EPS = 12;
export const PROGRESS_INTERVAL = 5000;

/** Segundos de verdade (sem negativo e sem NaN). */
function segundos(valor) {
  const n = Math.round(Number(valor) || 0);
  return n > 0 ? n : 0;
}

/** Episodio da serie como registro (a posicao de cada um). */
function episodioDe(ep) {
  return {
    position: segundos(ep.position),
    duration: segundos(ep.duration),
    epLabel: String(ep.epLabel || ''),
    epTemporada: String(ep.epTemporada || ''),
    epNum: Number(ep.epNum) || 0,
    updatedAt: Number(ep.updatedAt) || 0,
  };
}

/**
 * Episodios com progresso de uma serie: url do stream -> episodio.
 *
 * @param {object} raw mapa como veio do storage
 * @returns {object} mapa normalizado
 */
export function normalizeEpisodes(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [url, ep] of Object.entries(raw)) {
    if (!url || typeof url !== 'string') continue;
    if (!ep || typeof ep !== 'object') continue;
    out[url] = episodioDe(ep);
  }
  return out;
}

/**
 * Le a lista de progresso (descartando registros invalidos).
 *
 * A lista antiga guardava um registro por stream, entao a mesma serie podia
 * ter varias entradas salvas. Como a lista agora e por titulo, a leitura ja
 * junta tudo: o que esta no navegador deixa de mostrar a serie duplicada
 * sem depender de assistir algo de novo.
 *
 * @param {Array} raw lista como veio do storage
 * @returns {Array} entradas de progresso, da mais recente para a mais antiga
 */
export function readProgress(raw) {
  if (!Array.isArray(raw)) return [];
  const lista = [];
  for (const item of raw) {
    if (!item || typeof item.url !== 'string' || !item.url) continue;
    const serie = item.type === 'series';
    const episodios = serie ? normalizeEpisodes(item.episodios) : {};
    // Legado (antes de uma entrada por serie): a lista guardava o episodio
    // de entao — ele passa a valer dentro do mapa da serie.
    if (serie && !Object.keys(episodios).length) {
      episodios[item.url] = episodioDe(item);
    }
    lista.push({
      url: item.url,
      id: String(item.id || ''),
      name: String(item.name || ''),
      logo: String(item.logo || ''),
      type: serie ? 'series' : 'movie',
      seriesId: String(item.seriesId || ''),
      epLabel: String(item.epLabel || ''),
      epTemporada: String(item.epTemporada || ''),
      epNum: Number(item.epNum) || 0,
      position: segundos(item.position),
      duration: segundos(item.duration),
      updatedAt: Number(item.updatedAt) || 0,
      episodios,
    });
  }
  // Do mais antigo para o mais recente: na junta, o registro novo (o mais
  // recente) e sempre o que a entrada passa a retomar.
  lista.sort((a, b) => a.updatedAt - b.updatedAt);
  const porTitulo = [];
  for (const item of lista) {
    const indice = porTitulo.findIndex((outra) => mesmoTitulo(outra, item));
    if (indice < 0) porTitulo.push(item);
    else porTitulo[indice] = mergeProgressEntry(porTitulo[indice], item);
  }
  porTitulo.sort((a, b) => b.updatedAt - a.updatedAt);
  return porTitulo.slice(0, PROGRESS_MAX);
}

/**
 * Mesmo titulo na lista? A entrada gravada antes (so com o id do cartao) e a
 * de agora (com o seriesId do provedor) precisam se reconhecer.
 *
 * A playlist repete o mesmo show em varias categorias, e cada cartao tem o
 * seu id (o do primeiro episodio visto): o seriesId — que so o episodio
 * aberto pela pagina de detalhes carrega — reconhece a mesma serie em
 * qualquer categoria. Sem ele, vale o id do cartao.
 *
 * @param {object} a entrada da lista
 * @param {object} b outra entrada (ou registro novo)
 * @returns {boolean} true quando as duas falam do mesmo filme/serie
 */
export function mesmoTitulo(a, b) {
  if (!a || !b) return false;
  if (a.type !== b.type) return false;
  if (a.type === 'series' && a.seriesId && b.seriesId) {
    return a.seriesId === b.seriesId;
  }
  return Boolean(a.id && b.id && a.id === b.id);
}

/**
 * Junta um registro novo ao que ja existia do mesmo titulo.
 *
 * O registro novo e o mais recente: os campos dele descrevem o episodio
 * que a lista passa a retomar. O que so o antigo sabe (o seriesId, ou a
 * capa) e conservado, e o episodio novo entra no mapa da serie.
 *
 * @param {object|null} anterior entrada que ja estava na lista (null = nova)
 * @param {object} entry registro do episodio/filme recem-assistido
 * @returns {object} entrada atualizada
 */
export function mergeProgressEntry(anterior, entry) {
  const novo = { ...entry };
  if (anterior) {
    if (!novo.seriesId && anterior.seriesId) novo.seriesId = anterior.seriesId;
    if (!novo.id && anterior.id) novo.id = anterior.id;
    if (!novo.name && anterior.name) novo.name = anterior.name;
    if (!novo.logo && anterior.logo) novo.logo = anterior.logo;
  }
  if (novo.type !== 'series') {
    delete novo.episodios;
    return novo;
  }

  const episodios = normalizeEpisodes(anterior && anterior.episodios);
  // Legado: a entrada guardava so o episodio de entao.
  if (anterior && !Object.keys(episodios).length && anterior.url) {
    episodios[anterior.url] = episodioDe(anterior);
  }
  episodios[novo.url] = {
    position: novo.position,
    duration: novo.duration,
    epLabel: novo.epLabel,
    epTemporada: novo.epTemporada,
    epNum: novo.epNum,
    updatedAt: novo.updatedAt,
  };
  // Muitos episodios: ficam os mais recentes (o atual e sempre um deles).
  const porData = Object.keys(episodios)
    .sort((a, b) => (episodios[b].updatedAt || 0) - (episodios[a].updatedAt || 0));
  for (const url of porData.slice(PROGRESS_EPS)) delete episodios[url];
  novo.episodios = episodios;
  return novo;
}

/**
 * Esquece o progresso de um stream (terminou, recomecou do zero ou chegou
 * perto do fim).
 *
 * Numa serie so o episodio sai do registro: se ele era o que a lista
 * retomava, a entrada passa a apontar para o episodio com progresso mais
 * recente — a serie continua em "Continue Assistindo". Quando nao sobra
 * nenhum, a entrada sai da lista.
 *
 * @param {object} entry entrada da lista
 * @param {string} url url do stream
 * @returns {object|null} entrada atualizada, ou null se sai da lista
 */
export function forgetEpisodeProgress(entry, url) {
  if (!entry) return null;
  const episodios = { ...(entry.episodios || {}) };
  delete episodios[url];
  // Filme: uma entrada por stream — a entrada inteira sai.
  if (entry.type !== 'series') return null;
  if (!entry.url) return null;
  const urls = Object.keys(episodios);
  if (!urls.length) return null;
  // O episodio que a lista retomava acabou: o proximo com progresso (o mais
  // recente) assume o lugar.
  if (entry.url === url) {
    const proxima = urls
      .sort((a, b) => (episodios[b].updatedAt || 0) - (episodios[a].updatedAt || 0))[0];
    const ep = episodios[proxima];
    return {
      ...entry,
      url: proxima,
      position: ep.position,
      duration: ep.duration,
      epLabel: ep.epLabel,
      epTemporada: ep.epTemporada,
      epNum: ep.epNum,
      updatedAt: ep.updatedAt,
      episodios,
    };
  }
  return { ...entry, episodios };
}

/**
 * Progresso guardado de um stream (o player retoma dele).
 *
 * @param {Array} lista lista de progresso
 * @param {string} url url do stream
 * @returns {object|null} entrada com a posicao do stream, ou null
 */
export function findProgressEntry(lista, url) {
  if (!url || !Array.isArray(lista)) return null;
  for (const item of lista) {
    const salvo = salvoDoStream(item, url);
    if (salvo) return { ...item, ...salvo, url };
  }
  return null;
}

/**
 * Progresso guardado de um episodio da pagina de detalhes.
 *
 * @param {object} entry entrada da lista (ou null)
 * @param {string} url url do episodio
 * @param {string} temporada temporada da lista
 * @param {number} num numero do episodio na temporada
 * @returns {{position: number, duration: number}|null}
 */
export function episodeProgressOf(entry, url, temporada, num) {
  if (!entry) return null;
  const salvo = salvoDoStream(entry, url);
  if (salvo) return salvo;
  // A url do episodio pode mudar (extensao/fonte direta do provedor) sem
  // que ele seja outro: a temporada e o numero reconhecem ele de novo.
  if (String(entry.epTemporada) === String(temporada)
    && Number(entry.epNum) === Number(num)) {
    return { position: entry.position, duration: entry.duration };
  }
  return null;
}

/** Progresso do stream na entrada: o mapa da serie ou o episodio atual. */
function salvoDoStream(entry, url) {
  const ep = entry.episodios && entry.episodios[url];
  if (ep) return { position: ep.position, duration: ep.duration };
  if (entry.url === url) return { position: entry.position, duration: entry.duration };
  return null;
}
