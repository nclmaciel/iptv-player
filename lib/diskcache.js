/**
 * Cache em disco das playlists e do EPG.
 *
 * O cache em memoria do servidor vive enquanto o processo vive: quando o
 * servidor reinicia, o indice de 300 mil canais evapora. Se o provedor
 * estiver fora do ar nesse momento (ele ja esteve), o app fica morto — sem
 * `/api/playlist` nao ha categorias, e o usuario nao troca de playlist nem
 * assiste.
 *
 * Aqui a playlist BRUTA (o M3U como veio do provedor) e' gravada em disco
 * depois de um download bem-sucedido. Quando o provedor falha, o servidor
 * reparseia esse M3U e devolve o indice velho (marcado com `stale: true`) em
 * vez de responder 502.
 *
 * O nome do arquivo e' o HASH da URL: a URL da playlist carrega usuario e
 * senha, e as credenciais nao podem ficar no nome do arquivo (nem no
 * `meta.json`).
 */
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Pasta do cache (`.cache/` na raiz do projeto). */
export const CACHE_DIR = process.env.NOX_CACHE_DIR
  ? path.resolve(process.env.NOX_CACHE_DIR)
  : path.join(ROOT, '.cache');

const PLAYLIST_DIR = path.join(CACHE_DIR, 'playlist');
const EPG_DIR = path.join(CACHE_DIR, 'epg');

// Quantas copias de cada tipo ficam no disco. A playlist real tem ~76 MB:
// guardar todas as URLs que o usuario ja usou enche o disco sem ganho.
const MAX_FILES = 2;
// Teto de seguridad: acima disso o arquivo nao e' gravado (o M3U real tem
// ~76 MB e o limite de download do servidor e' 300 MB).
const MAX_BYTES = 300 * 1024 * 1024;

/**
 * O nome do arquivo de uma URL: hash (a URL tem credenciais).
 *
 * @param {string} url URL da playlist/EPG
 * @returns {string} hash hexadecimal
 */
export function fileKey(url) {
  return crypto.createHash('sha256').update(String(url)).digest('hex').slice(0, 20);
}

function pathsFor(kind, url) {
  const key = fileKey(url);
  const dir = kind === 'epg' ? EPG_DIR : PLAYLIST_DIR;
  const ext = kind === 'epg' ? '.xml' : '.m3u';
  return {
    dir,
    data: path.join(dir, `${key}${ext}`),
    meta: path.join(dir, `${key}.json`),
    key,
  };
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

/**
 * Grava um arquivo de forma atomica: primeiro num `.tmp`, depois renomeia.
 *
 * Sem isso, um servidor derrubado no meio da escrita deixaria um M3U pela
 * metade — e o cache corrompido e' pior do que nenhum cache.
 *
 * @param {string} file caminho final
 * @param {string} data conteudo
 */
async function writeAtomic(file, data) {
  const tmp = `${file}.tmp`;
  await fsp.writeFile(tmp, data, 'utf8');
  await fsp.rename(tmp, file);
}

/**
 * Apaga as copias mais antigas de um tipo (LRU pelo horario de gravacao).
 *
 * @param {string} kind 'playlist' | 'epg'
 * @param {number} [max] quantos arquivos ficam
 */
export async function pruneCache(kind, max = MAX_FILES) {
  const dir = kind === 'epg' ? EPG_DIR : PLAYLIST_DIR;
  let arquivos;
  try {
    arquivos = await fsp.readdir(dir);
  } catch {
    return 0;
  }
  const dados = arquivos.filter((name) => name.endsWith(kind === 'epg' ? '.xml' : '.m3u'));
  if (dados.length <= max) return 0;
  const infos = await Promise.all(dados.map(async (name) => {
    const stat = await fsp.stat(path.join(dir, name)).catch(() => null);
    return { name, at: stat ? stat.mtimeMs : 0 };
  }));
  infos.sort((a, b) => b.at - a.at);
  let apagados = 0;
  for (const info of infos.slice(max)) {
    await fsp.rm(path.join(dir, info.name), { force: true });
    await fsp.rm(path.join(dir, `${info.name.replace(/\.(m3u|xml)$/, '')}.json`), { force: true });
    apagados += 1;
  }
  return apagados;
}

/**
 * Grava a playlist bruta em disco.
 *
 * @param {string} url URL da playlist
 * @param {{m3u: string, categories?: object|null, stats?: object}} dados
 * @returns {Promise<object|null>} o meta gravado, ou null se nao coube
 */
export async function savePlaylistCache(url, { m3u, categories = null, stats = null } = {}) {
  if (!url || typeof m3u !== 'string' || !m3u.length) return null;
  if (m3u.length > MAX_BYTES) return null;
  const { dir, data, meta } = pathsFor('playlist', url);
  ensureDir(dir);
  const savedAt = Date.now();
  const info = {
    savedAt,
    bytes: m3u.length,
    total: (stats && stats.total) || 0,
    typeCounts: (stats && stats.typeCounts) || null,
    // As categorias oficiais do provedor: sem elas, o indice restaurado
    // usaria os grupos da M3U (a lista de categorias ficaria diferente).
    categories: categories || null,
  };
  await writeAtomic(data, m3u);
  await writeAtomic(meta, `${JSON.stringify(info, null, 2)}\n`);
  await pruneCache('playlist');
  return info;
}

/**
 * Le a playlist bruta do cache em disco.
 *
 * @param {string} url URL da playlist
 * @returns {Promise<{m3u: string, meta: object}|null>} null se nao houver
 */
export async function readPlaylistCache(url) {
  if (!url) return null;
  const { data, meta } = pathsFor('playlist', url);
  let info;
  try {
    info = JSON.parse(await fsp.readFile(meta, 'utf8'));
  } catch {
    return null;
  }
  let m3u;
  try {
    m3u = await fsp.readFile(data, 'utf8');
  } catch {
    return null;
  }
  if (!m3u.length) return null;
  return { m3u, meta: info };
}

/**
 * Grava o EPG bruto em disco.
 *
 * @param {string} url URL do EPG
 * @param {string} xml conteudo do XMLTV
 * @returns {Promise<object|null>} o meta gravado, ou null se nao coube
 */
export async function saveEpgCache(url, xml) {
  if (!url || typeof xml !== 'string' || !xml.length) return null;
  if (xml.length > MAX_BYTES) return null;
  const { dir, data, meta } = pathsFor('epg', url);
  ensureDir(dir);
  const savedAt = Date.now();
  const info = { savedAt, bytes: xml.length };
  await writeAtomic(data, xml);
  await writeAtomic(meta, `${JSON.stringify(info, null, 2)}\n`);
  await pruneCache('epg');
  return info;
}

/**
 * Le o EPG bruto do cache em disco.
 *
 * @param {string} url URL do EPG
 * @returns {Promise<{xml: string, meta: object}|null>} null se nao houver
 */
export async function readEpgCache(url) {
  if (!url) return null;
  const { data, meta } = pathsFor('epg', url);
  let info;
  try {
    info = JSON.parse(await fsp.readFile(meta, 'utf8'));
  } catch {
    return null;
  }
  let xml;
  try {
    xml = await fsp.readFile(data, 'utf8');
  } catch {
    return null;
  }
  if (!xml.length) return null;
  return { xml, meta: info };
}

/**
 * O que existe no cache em disco (para o /api/health).
 *
 * @param {string} playlistUrl URL da playlist padrao
 * @param {string} epgUrl URL do EPG padrao
 * @returns {Promise<object>} resumo sem credenciais
 */
export async function diskCacheStatus(playlistUrl = '', epgUrl = '') {
  const out = { dir: CACHE_DIR, playlist: null, epg: null };
  if (playlistUrl) {
    const found = await readPlaylistCache(playlistUrl).catch(() => null);
    if (found) {
      out.playlist = {
        savedAt: found.meta.savedAt || 0,
        bytes: found.meta.bytes || found.m3u.length,
        total: found.meta.total || 0,
        stale: true,
      };
    }
  }
  if (epgUrl) {
    const found = await readEpgCache(epgUrl).catch(() => null);
    if (found) {
      out.epg = { savedAt: found.meta.savedAt || 0, bytes: found.meta.bytes || found.xml.length };
    }
  }
  return out;
}
