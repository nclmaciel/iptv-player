/**
 * Semeia o cache em disco a partir de um servidor que ja' esta' no ar.
 *
 * Uso:
 *   node scripts/seed-disk-cache.mjs [--base http://127.0.0.1:4300] [--url <playlist>]
 *
 * Para que serve: quando o provedor esta fora do ar, o servidor so consegue
 * reconstruir o indice se houver uma M3U bruta gravada em disco. Este script
 * monta essa M3U a partir do catalogo que o servidor em memoria ja' tem
 * (via /api/channels) e grava no cache — assim o servidor pode ser
 * reiniciado sem perder o catalogo.
 *
 * As credenciais ficam de fora do cache: o nome do arquivo e' o hash da URL
 * e o `meta.json` nao guarda a URL.
 */
import { m3uFromChannels } from '../lib/playlist.js';
import { savePlaylistCache, knownUrls } from '../lib/diskcache.js';

function arg(nome, padrao = '') {
  const chave = `--${nome}`;
  const i = process.argv.indexOf(chave);
  if (i < 0 || i + 1 >= process.argv.length) return padrao;
  return process.argv[i + 1];
}

const BASE = arg('base', 'http://127.0.0.1:4300').replace(/\/$/, '');
const TIPOS = ['live', 'movie', 'series'];
const LIMITE = 500;

async function json(url) {
  const res = await fetch(url);
  const texto = await res.text();
  let dados;
  try {
    dados = JSON.parse(texto);
  } catch {
    throw new Error(`Resposta nao-JSON de ${url}: ${texto.slice(0, 120)}`);
  }
  if (!res.ok) throw new Error(`HTTP ${res.status} em ${url}: ${dados.error || 'erro'}`);
  return dados;
}

/**
 * A URL da playlist: a do --url ou a ultima URL que o servidor ja usou.
 *
 * O servidor nao tem playlist padrao: a lista de URLs usadas vive no
 * `.cache/urls.json` (gravada pelo proprio servidor a cada download).
 */
async function urlDaPlaylist() {
  const doArgs = arg('url');
  if (doArgs) return doArgs;
  const usadas = await knownUrls();
  if (usadas.length) return usadas[0];
  throw new Error('Nenhuma URL de playlist encontrada (use --url).');
}

/**
 * As categorias do provedor, no formato que o `organizeCategories` espera.
 *
 * O resumo da API expoe o rotulo e o id de cada categoria; a hierarquia
 * (parent/order) nao e' publicada, entao as categorias ficam no mesmo nivel
 * e na ordem em que o servidor as devolveu.
 */
function categoriasDoResumo(resumo) {
  const out = { live: [], movie: [], series: [] };
  for (const type of TIPOS) {
    out[type] = (resumo.categories?.[type] || [])
      .map((cat, index) => ({
        id: String(cat.id || ''),
        name: String(cat.label || '').trim(),
        parent: '0',
        order: index,
      }))
      .filter((cat) => cat.id && cat.name);
  }
  return out;
}

/** Puxa todos os itens de um tipo, pagina por pagina. */
async function todosDoTipo(url, type) {
  const itens = [];
  let offset = 0;
  let total = null;
  for (;;) {
    const pagina = await json(
      `${BASE}/api/channels?type=${type}&offset=${offset}&limit=${LIMITE}`,
    );
    if (total === null) total = pagina.total || 0;
    const batch = pagina.items || [];
    itens.push(...batch);
    offset += batch.length;
    if (!batch.length || offset >= total) break;
    process.stdout.write(`\r  ${type}: ${offset.toLocaleString('pt-BR')}/${total.toLocaleString('pt-BR')}`);
  }
  process.stdout.write('\n');
  return itens;
}

async function main() {
  const url = await urlDaPlaylist();
  console.log(`Servidor: ${BASE}`);
  console.log(`Playlist: ${new URL(url).host}`);

  // O resumo traz as categorias do provedor. Se o servidor nao conseguir
  // montar o resumo (provedor fora do ar e sem cache novo), o seed continua
  // com os grupos da M3U: o indice restaurado navega pelos grupos, que sao
  // as proprias categorias do provedor.
  let resumo = null;
  try {
    resumo = await json(`${BASE}/api/playlist?url=${encodeURIComponent(url)}`);
    console.log(`Catalogo: ${(resumo.total || 0).toLocaleString('pt-BR')} itens`);
  } catch (err) {
    console.log(`Aviso: sem resumo de categorias (${err.message}). `
      + 'O cache usara os grupos da M3U.');
  }

  const canais = [];
  for (const type of TIPOS) {
    const itens = await todosDoTipo(url, type);
    console.log(`  ${type}: ${itens.length.toLocaleString('pt-BR')} itens`);
    canais.push(...itens);
  }

  const m3u = m3uFromChannels(canais);
  const categorias = resumo ? categoriasDoResumo(resumo) : null;
  const info = await savePlaylistCache(url, {
    m3u,
    categories: categorias,
    stats: {
      total: canais.length,
      typeCounts: Object.fromEntries(TIPOS.map((type) => [
        type,
        canais.filter((c) => c.type === type).length,
      ])),
    },
  });

  if (!info) {
    console.error('Nao deu para gravar o cache em disco.');
    process.exit(1);
  }
  console.log(`Cache gravado: ${(info.bytes / 1024 / 1024).toFixed(1)} MB, `
    + `${canais.length.toLocaleString('pt-BR')} itens.`);
}

main().catch((err) => {
  console.error('Falha:', err.message);
  process.exit(1);
});
