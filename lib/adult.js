/**
 * Deteccao de conteudo adulto.
 *
 * Quem classifica o conteudo adulto e' a CATEGORIA do provedor ("XXX",
 * "Adult", "Erotico", "Sexy"): e' o rotulo que o provedor da, e ele e' o sinal
 * mais forte. O titulo do item so' entra quando carrega uma marca explicita
 * (porno, hentai, brazzers...), porque titulo e' texto solto: "Sex Education"
 * e' uma serie normal e "Essex" e' um canal de tv.
 *
 * A busca e' por palavra inteira (token), nunca por substring: assim "Essex"
 * nao vira "sex" e "Stripe" nao vira "strip".
 */
import { normalizeText } from './util.js';

/** Palavras que marcam uma CATEGORIA adulta. */
const CATEGORY_WORDS = [
  'xxx',
  'porn',
  'pornographic',
  'adult',
  'sex',
  'sexual',
  'sexy',
  'erotic',
  'hentai',
  'fetish',
  'nude',
  'nudes',
  'nudismo',
  'stripper',
  'playboy',
  'onlyfans',
  'brazzers',
  'milf',
  'naughty',
  'camgirl',
  'camsoda',
];

/**
 * Palavras que marcam um TITULO adulto.
 *
 * Lista curta e sem ambiguidade: no titulo, palavras como "playboy",
 * "erotico", "nude", "stripper" e "milf" aparecem em filme/serie normal
 * ("Um Playboy em Apuros", "American Playboy", "Mansao das MILFs"), e "xxx"
 * aparece no nome da franquia de acao "xXx". Por isso o titulo so' bloqueia
 * com marca explicita de estudio/termo do genero — o resto fica por conta da
 * categoria do provedor, que e' o sinal confiavel.
 */
const TITLE_WORDS = [
  'porn',
  'pornographic',
  'hentai',
  'onlyfans',
  'brazzers',
  'camsoda',
];

/** Tipos de conteudo (a ordem das abas da biblioteca). */
const TYPES = ['live', 'movie', 'series'];

/**
 * Quebra o texto em palavras (sem acento, minusculo).
 *
 * @param {string} value
 * @returns {string[]}
 */
function tokensOf(value) {
  return normalizeText(value)
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter(Boolean);
}

/**
 * Procura uma das palavras no texto.
 *
 * A palavra precisa casar inteira; o prefixo so' vale para palavras de 4
 * letras ou mais ("porn" cobre "porno" e "pornografia"; "sex" continua
 * exigindo a palavra exata, para nao pegar "Essex").
 *
 * @param {string[]} tokens
 * @param {string[]} words
 * @returns {boolean}
 */
function hasWord(tokens, words) {
  for (const token of tokens) {
    for (const word of words) {
      if (token === word) return true;
      if (word.length >= 4 && token.startsWith(word)) return true;
    }
  }
  return false;
}

/**
 * "X rated" / "X-Rated" / "XXX": marcacao de classificacao parental.
 *
 * @param {string} value
 * @returns {boolean}
 */
function hasRatingMark(value) {
  const texto = normalizeText(value);
  if (/\bx\s*rated\b/.test(texto)) return true;
  return /\b\d{2}\+\s*(adult|xxx|porn)/.test(texto);
}

/**
 * O rotulo da categoria (ou o grupo da M3U) indica conteudo adulto?
 *
 * @param {string} label
 * @returns {boolean}
 */
export function isAdultCategory(label) {
  const texto = normalizeText(label);
  if (!texto) return false;
  if (hasRatingMark(texto)) return true;
  return hasWord(tokensOf(texto), CATEGORY_WORDS);
}

/**
 * O titulo do item indica conteudo adulto?
 *
 * @param {string} name
 * @returns {boolean}
 */
export function isAdultTitle(name) {
  const texto = normalizeText(name);
  if (!texto) return false;
  if (hasRatingMark(texto)) return true;
  return hasWord(tokensOf(texto), TITLE_WORDS);
}

/**
 * Analisa a playlist e marca o que e' conteudo adulto.
 *
 * O resultado e' calculado uma vez, quando a playlist e' indexada: o filtro
 * do servidor usa esses conjuntos para esconder categorias e itens.
 *
 * @param {object} playlist indice devolvido por parseM3U/organizeCategories
 * @returns {{
 *   adultCategoryKeys: Set<string>,
 *   adultIndexes: Set<number>,
 *   adultIds: Set<string>,
 *   adultCountByCategory: Map<string, number>,
 *   adultCountByType: { live: number, movie: number, series: number },
 *   adultCountByGroup: Map<string, { count: number, live: number, movie: number, series: number }>,
 *   adultGroups: Set<string>,
 *   adultSeriesCards: number,
 *   adultSeriesCardsByGroup: Map<string, number>,
 * }}
 */
export function analyzeAdultContent(playlist) {
  const channels = (playlist && playlist.channels) || [];
  const categories = (playlist && playlist.categories) || { live: [], movie: [], series: [] };

  // 1. Categorias adultas: pelo rotulo do provedor (API Xtream) ou pelo
  //    proprio grupo da M3U (quando o provedor nao expoe a API).
  const adultCategoryKeys = new Set();
  for (const type of TYPES) {
    for (const cat of categories[type] || []) {
      if (isAdultCategory(cat.label) || isAdultCategory(cat.key)) adultCategoryKeys.add(cat.key);
    }
  }
  for (const group of (playlist && playlist.groups) || []) {
    if (!isAdultCategory(group.label) && !isAdultCategory(group.key)) continue;
    // Sem API do provedor, o grupo da playlist vira a categoria: a chave
    // segue o formato "tipo:m3u:grupo" (o mesmo de organizeCategories).
    for (const type of TYPES) adultCategoryKeys.add(`${type}:m3u:${group.key}`);
  }

  // 2. Itens das categorias adultas.
  const adultIndexes = new Set();
  for (const key of adultCategoryKeys) {
    for (const index of (playlist.categoryIndex && playlist.categoryIndex.get(key)) || []) {
      adultIndexes.add(index);
    }
  }

  // 3. Titulo com marca explicita, mesmo fora de uma categoria adulta.
  for (let index = 0; index < channels.length; index += 1) {
    if (adultIndexes.has(index)) continue;
    const channel = channels[index];
    if (channel && isAdultTitle(channel.name)) adultIndexes.add(index);
  }

  // 3b. Os mesmos itens, agora por id: o filtro por id (restaurar o ultimo
  //     canal, favoritos) nao pode procurar o indice pelo array de canais
  //     (sao 316 mil — a busca seria O(n) por item).
  const adultIds = new Set();
  for (const index of adultIndexes) {
    const channel = channels[index];
    if (channel && channel.id) adultIds.add(channel.id);
  }

  // 4. Quantos itens bloqueados cada categoria perde (a contagem da
  //    navegacao precisa refletir o que continua visivel).
  const adultCountByCategory = new Map();
  const adultCountByType = { live: 0, movie: 0, series: 0 };
  for (const type of TYPES) {
    for (const cat of categories[type] || []) {
      // Series contam cartas (um cartao por show), nao episodios.
      const bucket = type === 'series'
        ? ((playlist.seriesByCategory && playlist.seriesByCategory.get(cat.key)) || [])
        : ((playlist.categoryIndex && playlist.categoryIndex.get(cat.key)) || []);
      let hidden = 0;
      for (const index of bucket) {
        if (adultIndexes.has(index)) hidden += 1;
      }
      if (hidden) adultCountByCategory.set(cat.key, hidden);
    }
  }

  // 5. Totais por tipo (o contador da tela inicial) e cartas de serie.
  for (const index of adultIndexes) {
    const channel = channels[index];
    if (channel && channel.type in adultCountByType) adultCountByType[channel.type] += 1;
  }
  let adultSeriesCards = 0;
  // Cartas de serie bloqueadas por grupo: o grupo conta EPISODIOS em
  // `types.series`, mas o resumo da playlist mostra um cartao por show — nao
  // da' para subtrair os episodios do numero de cartas.
  const adultSeriesCardsByGroup = new Map();
  for (const index of playlist.seriesAll || []) {
    if (!adultIndexes.has(index)) continue;
    adultSeriesCards += 1;
    const group = channels[index] && channels[index].group;
    if (!group) continue;
    adultSeriesCardsByGroup.set(group, (adultSeriesCardsByGroup.get(group) || 0) + 1);
  }

  // 6. Quantos itens adultos cada grupo da M3U perde (o resumo da playlist
  //    tambem manda os grupos, com as contagens por tipo).
  const adultCountByGroup = new Map();
  for (const index of adultIndexes) {
    const channel = channels[index];
    if (!channel) continue;
    let info = adultCountByGroup.get(channel.group);
    if (!info) {
      info = { count: 0, live: 0, movie: 0, series: 0 };
      adultCountByGroup.set(channel.group, info);
    }
    info.count += 1;
    if (channel.type in info) info[channel.type] += 1;
  }
  const adultGroups = new Set();
  for (const group of (playlist && playlist.groups) || []) {
    if (isAdultCategory(group.label) || isAdultCategory(group.key)) adultGroups.add(group.key);
  }

  return {
    adultCategoryKeys,
    adultIndexes,
    adultIds,
    adultCountByCategory,
    adultCountByType,
    adultCountByGroup,
    adultGroups,
    adultSeriesCards,
    adultSeriesCardsByGroup,
  };
}
