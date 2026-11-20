/* ------------------------------------------------------------------ */
/* titulos de VOD: limpeza, comparacao e deduplicacao                   */
/* ------------------------------------------------------------------ */
//
// O provedor entrega o mesmo filme de varias formas: "Titulo (2026)",
// "Titulo (2026) LEG", "Titulo (2026) 4K", "Titulo [L]"... Este modulo
// concentra as regras que o app usa para exibir e comparar esses nomes:
//
//  - cleanVodTitle      — tira as tags entre colchetes e o codigo do episodio
//  - semAnoDoTitulo     — tira o ano (entre parenteses, colchetes ou solto)
//  - tituloExibido      — o titulo como aparece na tela
//  - temTagNoFinal      — sobra alguma tag no fim do nome?
//  - qualidadeTitulo    — a ordem de preferencia entre as variantes
//  - chaveTitulo        — chave de comparacao (ignora acento/pontuacao/ano)
//  - anoDoTitulo        — o ano que aparece no nome
//  - chaveBaseTitulo    — a chave sem o ano (a "base" do titulo)
//  - dedupePorTitulo    — escolhe uma variante de cada obra
//
// As funcoes sao puras: recebem e devolvem textos ou arrays.

/**
 * Tags que o provedor cola no fim do nome do titulo ("Titulo LEG",
 * "Titulo 4K", "Titulo - Legendado").
 */
const TAGS_NO_FIM = /[\s\-–—:]+\(?\b(leg|legendado|legendada|l|dub|dublado|dublada|hd|sd|fhd|uhd|4k|dual|ptbr)\b\)?\s*$/i;

/** Tags de dublado (a variante preferida quando nao ha nenhuma limpa). */
const TAGS_DUBLADO = /[\s\-–—:]+\(?\b(dub|dublado|dublada|dual|ptbr)\b\)?\s*$/i;

/** Marcas de idioma/qualidade que nao fazem parte do titulo da obra. */
const TAGS_CHAVE = /\b(leg|legendado|legendada|dub|dublado|dublada|dual|ptbr|hd|sd|fhd|uhd|4k)\b/g;

/** Ano de lancamento aceito no titulo (ate o proximo ano, no maximo). */
function anoPlausivel(ano) {
  return Number(ano) <= new Date().getFullYear() + 1;
}

/**
 * Titulo "limpo" de um item de VOD.
 *
 * As series vem como "Nome da serie (2026) S01E08" (um item por episodio) e
 * os filmes repetem o mesmo titulo com tags como "[L]" (legendado). Limpar o
 * texto deixa o cartao mais legivel e permite agrupar episodios do mesmo
 * programa em um unico cartao.
 *
 * @param {string} name nome original
 * @returns {string} titulo sem tags entre colchetes e sem codigo de episodio
 */
export function cleanVodTitle(name) {
  return String(name || '')
    .replace(/\s*S\d{1,3}E\d{1,3}\b/gi, '')   // codigo do episodio
    .replace(/\s*\[[^\]]*\]/g, '')           // tags [L], [D], [4K]...
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Tira o ano do titulo ("Titulo (2026)" -> "Titulo").
 *
 * O provedor as vezes traz o ano entre parenteses, as vezes solto no fim
 * ("A Lei de Alicia 2026") e as vezes antes de uma tag ("Titulo 2026 LEG").
 * O ano so' sai quando sobra um titulo de verdade: "1917" e "2012" sao
 * nomes de filme, e um numero como "Blade Runner 2049" nao e' ano de
 * lancamento.
 *
 * @param {string} name titulo original
 * @returns {string} titulo sem o ano
 */
export function semAnoDoTitulo(name) {
  const original = String(name || '');
  let titulo = original
    .replace(/\s*[\(\[]\s*(?:19|20)\d{2}\s*[\)\]]/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  // Ano solto antes de uma tag final: "Titulo 2026 LEG" -> "Titulo LEG".
  const antesDaTag = titulo.match(/^(.+?)[\s\-–—]+((?:19|20)\d{2})([\s\-–—:]+\(?\b(?:leg|legendado|legendada|l|dub|dublado|dublada|hd|sd|fhd|uhd|4k|dual|ptbr)\b\)?)$/i);
  if (antesDaTag && anoPlausivel(antesDaTag[2]) && /\p{L}/u.test(antesDaTag[1])) {
    return `${antesDaTag[1].trim()} ${antesDaTag[3].trim()}`;
  }

  // Ano solto no fim: exige um titulo antes dele e um ano plausivel.
  const solto = titulo.match(/^(.+?)[\s\-–—]+((?:19|20)\d{2})$/);
  if (solto && anoPlausivel(solto[2]) && /\p{L}/u.test(solto[1])) {
    titulo = solto[1].trim();
  }
  return titulo || original;
}

/**
 * Titulo como aparece na tela.
 *
 * Some com as tags entre colchetes, o codigo do episodio e o ano: "Vingadores
 * Ultimato: Encore (2026) LEG" vira "Vingadores Ultimato: Encore LEG". A tag
 * do fim NAO e' removida: ela faz parte do nome que o provedor entregou.
 *
 * @param {string} name nome original do item
 * @returns {string} titulo para exibir
 */
export function tituloExibido(name) {
  const limpo = cleanVodTitle(name);
  return semAnoDoTitulo(limpo || String(name || ''));
}

/**
 * O titulo acaba com uma tag de idioma/qualidade?
 *
 * O provedor entrega a mesma obra em varias versoes ("Titulo (2026) LEG",
 * "Titulo 4K", "Titulo - Legendado"). Numa deduplicacao, a versao SEM tag no
 * fim do nome e' a preferida.
 *
 * @param {string} titulo titulo ja' limpo (sem ano)
 * @returns {boolean} true quando sobra uma tag no fim
 */
export function temTagNoFinal(titulo) {
  const texto = String(titulo || '').trim();
  if (!texto) return false;
  const m = texto.match(TAGS_NO_FIM);
  if (!m) return false;
  // A tag precisa vir depois de um titulo de verdade ("L" sozinho e' um filme).
  return texto.slice(0, m.index).trim().length > 1;
}

/**
 * Qualidade do nome de uma versao do titulo (menor = melhor).
 *
 *   0 — sem nada no fim do nome ("Vingadores Ultimato: Encore")
 *   1 — com a tag de dublado no fim ("Titulo Dublado")
 *   2 — com outra tag no fim ("Titulo LEG", "Titulo 4K", "Titulo L")
 *
 * E' a ordem de preferencia na deduplicacao: quando a mesma obra aparece em
 * varias versoes, fica a mais limpa; se nenhuma for limpa, fica a dublada.
 *
 * @param {string} name nome original do item
 * @returns {number} 0 (melhor), 1 (dublada) ou 2 (outra tag)
 */
export function qualidadeTitulo(name) {
  const titulo = tituloExibido(name);
  if (!temTagNoFinal(titulo)) return 0;
  if (TAGS_DUBLADO.test(titulo)) return 1;
  return 2;
}

/**
 * Chave de deduplicacao de um titulo.
 *
 * A playlist as vezes lista o mesmo filme mais de uma vez (dublado e
 * legendado, HD e 4K). O titulo "cru" difere por causa dessas tags; a chave
 * tira o ano e as marcas de idioma/qualidade para o cartao aparecer uma vez
 * so. Acentos e pontuacao tambem nao contam.
 *
 * Com `ignoreYear: false` o ano continua na chave: e' o que permite
 * distinguir obras homonimas de anos diferentes ("Batman (1989)" x
 * "Batman (2022)").
 *
 * @param {string} name nome do item
 * @param {{ignoreYear?: boolean}} [opcoes] o que fazer com o ano
 * @returns {string} chave normalizada
 */
export function chaveTitulo(name, { ignoreYear = true } = {}) {
  let texto = String(name || '')
    // O codigo do episodio nao faz parte da identidade da serie.
    .replace(/\s*S\d{1,3}E\d{1,3}\b/gi, ' ');
  if (ignoreYear) texto = semAnoDoTitulo(texto);

  // Tags entre colchetes sao metadados. Quando o ano deve ficar na chave,
  // um "[2026]" e' preservado como numero.
  texto = texto.replace(/\s*\[([^\]]*)\]/g, (match, conteudo) => {
    if (!ignoreYear && /^\s*(?:19|20)\d{2}\s*$/.test(conteudo)) {
      return ` ${conteudo.trim()} `;
    }
    return ' ';
  });

  return texto
    // Sem acento: "Traição" e "Traicao" sao o mesmo titulo.
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    // Pontuacao nao separa titulos ("Ultimato: Encore" x "Ultimato Encore").
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(TAGS_CHAVE, ' ')
    // "L" so' conta como tag quando vem depois de um titulo de verdade.
    .replace(/\s+l$/, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Ano que aparece no titulo: entre parenteses, entre colchetes ou solto no
 * fim ("Titulo (2026)", "Titulo [2026]", "Titulo 2026").
 *
 * Um numero que so' faz parte do nome ("Blade Runner 2049", "1917") nao e'
 * ano de lancamento.
 *
 * @param {string} name nome do item
 * @returns {string} o ano (quatro digitos) ou '' quando nao ha ano
 */
export function anoDoTitulo(name) {
  const texto = String(name || '');
  const entre = texto.match(/[\(\[]\s*((?:19|20)\d{2})\s*[\)\]]/);
  if (entre) return entre[1];

  // Ano solto antes da tag final: "Titulo 2026 LEG".
  const antesDaTag = texto.match(/^(.+?)[\s\-–—]+((?:19|20)\d{2})([\s\-–—:]+\(?\b(?:leg|legendado|legendada|l|dub|dublado|dublada|hd|sd|fhd|uhd|4k|dual|ptbr)\b\)?)$/i);
  if (antesDaTag && anoPlausivel(antesDaTag[2]) && /\p{L}/u.test(antesDaTag[1])) {
    return antesDaTag[2];
  }

  // Ano solto no fim. "1917" e "2012" sao nomes de filme, nao anos: para
  // remove-los, o titulo precisa ter pelo menos uma letra antes.
  const solto = texto.match(/^(.+?)[\s\-–—]+((?:19|20)\d{2})$/);
  if (solto && anoPlausivel(solto[2]) && /\p{L}/u.test(solto[1])) {
    return solto[2];
  }
  return '';
}

/**
 * Chave de deduplicacao de um titulo, sem o ano.
 *
 * Ignora acento, pontuacao, ano e tags de idioma/qualidade: e' a "base" do
 * titulo, usada para saber se duas entradas sao a mesma obra.
 *
 * @param {string} name nome do item
 * @returns {string} chave normalizada sem o ano
 */
export function chaveBaseTitulo(name) {
  return chaveTitulo(name, { ignoreYear: true });
}

/**
 * Remove titulos repetidos de uma lista, preservando a ordem.
 *
 * Quando a mesma obra aparece em varias versoes ("Titulo", "Titulo LEG",
 * "Titulo 4K"), fica a mais limpa: a que nao tem nada no fim do nome; se
 * nenhuma for limpa, fica a dublada.
 *
 * @param {Array} itens itens do catalogo
 * @returns {Array} itens sem titulo repetido
 */
export function dedupePorTitulo(itens) {
  const porChave = new Map();
  const ordem = [];
  for (const item of itens || []) {
    const chave = chaveTitulo(item.name);
    if (!chave) continue;
    const atual = porChave.get(chave);
    if (!atual) {
      porChave.set(chave, { item, qualidade: qualidadeTitulo(item.name) });
      ordem.push(chave);
      continue;
    }
    const qualidade = qualidadeTitulo(item.name);
    if (qualidade < atual.qualidade) porChave.set(chave, { item, qualidade });
  }
  return ordem.map((chave) => porChave.get(chave).item);
}
