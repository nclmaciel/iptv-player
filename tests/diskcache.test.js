/**
 * Testes do cache em disco (a M3U bruta gravada depois de um download).
 *
 * O cache existe para o app continuar funcionando quando o provedor esta
 * fora do ar: o servidor reparseia a M3U gravada e devolve o indice velho
 * em vez de responder 502.
 *
 * Rodar: node --test tests/
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { parseM3U, m3uFromChannels } from '../lib/playlist.js';

// O teste usa um cache proprio: a pasta `.cache/` do projeto e' do
// servidor de verdade. O modulo le o NOX_CACHE_DIR na importacao, entao a
// importacao e' dinamica (depois de armar a variavel).
const CACHE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'nox-diskcache-'));
process.env.NOX_CACHE_DIR = CACHE_DIR;

const {
  savePlaylistCache,
  readPlaylistCache,
  saveEpgCache,
  readEpgCache,
  fileKey,
  pruneCache,
  diskCacheStatus,
  knownUrls,
  rememberUrl,
  removeCache,
} = await import('../lib/diskcache.js');

const URL_PL = 'http://provedor.example.com/get.php?username=joao&password=segredo';

test('a M3U volta do cache com as categorias salvas', async () => {
  const m3u = [
    '#EXTM3U',
    '#EXTINF:-1 tvg-id="c1" tvg-logo="http://logo/c1.png" group-title="Canais | gerais",Canal Um',
    'http://provedor.example.com/live/1.ts',
    '#EXTINF:-1 group-title="Filmes | acao",Filme Um',
    'http://provedor.example.com/movie/2.mp4',
    '',
  ].join('\n');
  const categorias = { live: [{ id: '1', name: 'Gerais', parent: '0', order: 0 }], movie: [], series: [] };
  const info = await savePlaylistCache(URL_PL, {
    m3u,
    categories: categorias,
    stats: { total: 2, typeCounts: { live: 1, movie: 1, series: 0 } },
  });
  assert.ok(info.savedAt > 0);
  assert.equal(info.total, 2);

  const lido = await readPlaylistCache(URL_PL);
  assert.ok(lido, 'o cache deveria ter a playlist');
  assert.equal(lido.m3u, m3u);
  assert.deepEqual(lido.meta.categories, categorias);
});

test('o nome do arquivo nao carrega a URL (ela tem senha)', async () => {
  await savePlaylistCache(URL_PL, { m3u: '#EXTM3U\n' });
  const dir = path.join(CACHE_DIR, 'playlist');
  const arquivos = fs.readdirSync(dir);
  assert.ok(arquivos.length > 0);
  for (const nome of arquivos) {
    assert.equal(nome.includes('segredo'), false, `o arquivo ${nome} vaza a senha`);
    assert.equal(nome.includes('username'), false, `o arquivo ${nome} vaza o usuario`);
  }
  // O meta tambem nao guarda a URL.
  const meta = fs.readFileSync(path.join(dir, `${fileKey(URL_PL)}.json`), 'utf8');
  assert.equal(meta.includes('segredo'), false);
  assert.equal(meta.includes('username'), false);
});

test('ler uma URL sem cache devolve null', async () => {
  assert.equal(await readPlaylistCache('http://outro.example.com/get.php'), null);
});

test('o EPG volta do cache', async () => {
  const url = 'http://provedor.example.com/xmltv.php?username=joao';
  const xml = '<?xml version="1.0"?><tv></tv>';
  await saveEpgCache(url, xml);
  const lido = await readEpgCache(url);
  assert.ok(lido);
  assert.equal(lido.xml, xml);
  assert.equal(await readEpgCache('http://outro.example.com/xmltv.php'), null);
});

test('as copias mais antigas sao apagadas', async () => {
  const dir = path.join(CACHE_DIR, 'playlist');
  for (let i = 0; i < 4; i += 1) {
    await savePlaylistCache(`http://p${i}.example.com/get.php`, { m3u: `#EXTM3U\n# ${i}\n` });
  }
  await pruneCache('playlist', 2);
  const m3us = fs.readdirSync(dir).filter((n) => n.endsWith('.m3u'));
  assert.ok(m3us.length <= 2, `esperava no maximo 2 arquivos, veio ${m3us.length}`);
});

test('o status do cache nao expoe a URL', async () => {
  await savePlaylistCache(URL_PL, { m3u: '#EXTM3U\n', stats: { total: 1 } });
  const status = await diskCacheStatus();
  assert.ok(Array.isArray(status.playlists), 'a lista de playlists deveria aparecer');
  assert.ok(status.playlists.length > 0, 'o cache da playlist deveria aparecer');
  const daUrl = status.playlists.find((p) => p.total === 1);
  assert.ok(daUrl, 'o cache da playlist deveria aparecer');
  assert.ok(daUrl.savedAt > 0);
  assert.equal(JSON.stringify(status).includes('segredo'), false);
});

test('as URLs usadas ficam guardadas para o boot do servidor', async () => {
  const url = 'http://provedor.example.com/get.php?username=joao&password=segredo';
  const antes = await knownUrls();
  assert.equal(Array.isArray(antes), true);

  const depois = await rememberUrl(url);
  assert.ok(depois.includes(url), 'a URL usada deveria ser lembrada');
  assert.ok((await knownUrls()).includes(url), 'a URL deveria sobreviver a uma releitura');

  // A URL mais recente vem primeiro (e' a que o boot tenta primeiro).
  const lista = await knownUrls();
  assert.equal(lista[0], url);
  // Nao duplica a mesma URL.
  await rememberUrl(url);
  assert.equal((await knownUrls()).filter((u) => u === url).length, 1);
});

test('so entram URLs http(s) na lista', async () => {
  const antes = (await knownUrls()).length;
  await rememberUrl('arquivo://nao-e-http');
  await rememberUrl('');
  assert.equal((await knownUrls()).length, antes);
});

test('remover o cache de uma playlist apaga so o dela', async () => {
  const outra = 'http://outra-unica.example.com/get.php?username=maria&password=outra';
  const epg = 'http://provedor.example.com/xmltv.php?username=joao&password=segredo';
  await saveEpgCache(epg, '<?xml version="1.0"?><tv></tv>');
  await rememberUrl(URL_PL);
  await rememberUrl(outra);

  // Gravadas uma de cada vez: com MAX_FILES = 1 (o cache e' diario, uma entrada
  // antiga nao serve), a gravacao seguinte apaga a anterior. Por isso cada
  // assercao usa a playlist que esta' viva no momento.
  await savePlaylistCache(URL_PL, { m3u: '#EXTM3U\n' });
  assert.ok(await readPlaylistCache(URL_PL), 'a playlist deveria estar no cache');

  assert.equal(await removeCache('playlist', URL_PL), true);
  assert.equal(await readPlaylistCache(URL_PL), null);
  assert.equal((await knownUrls()).includes(URL_PL), false, 'a URL removida sai da lista do boot');

  assert.equal(await removeCache('epg', epg), true);
  assert.equal(await readEpgCache(epg), null);
  // Remover de novo nao quebra (nao ha' arquivo).
  assert.equal(await removeCache('playlist', URL_PL), false);
});

test('m3uFromChannels reconstrói uma M3U que o parser entende de novo', async () => {
  const canais = [
    {
      name: 'Canal com "aspas"',
      group: 'Canais | gerais',
      logo: 'http://logo/c1.png',
      tvgId: 'c1',
      url: 'http://provedor.example.com/live/1.ts',
      type: 'live',
    },
    {
      name: 'Filme, com virgula no nome',
      group: 'Filmes | acao',
      logo: '',
      tvgId: '',
      url: 'http://provedor.example.com/movie/2.mp4',
      type: 'movie',
    },
  ];
  const m3u = m3uFromChannels(canais);
  const indice = await parseM3U(m3u, 'http://provedor.example.com/get.php');
  assert.equal(indice.total, 2);
  assert.equal(indice.channels[0].name, 'Canal com "aspas"');
  assert.equal(indice.channels[0].group, 'Canais | gerais');
  assert.equal(indice.channels[0].logo, 'http://logo/c1.png');
  assert.equal(indice.channels[0].tvgId, 'c1');
  assert.equal(indice.channels[0].type, 'live');
  assert.equal(indice.channels[1].name, 'Filme, com virgula no nome');
  assert.equal(indice.channels[1].group, 'Filmes | acao');
  assert.equal(indice.channels[1].type, 'movie');
});
