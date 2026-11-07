/**
 * Testes da deteccao de conteudo adulto.
 *
 * O filtro precisa esconder o obvio ("XXX", "Adult", "Porno") sem derrubar
 * conteudo normal que contem as mesmas letras ("Essex", "Sex Education").
 *
 * Rodar: node --test tests/
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { isAdultCategory, isAdultTitle, analyzeAdultContent } from '../lib/adult.js';
import { parseM3U } from '../lib/playlist.js';
import { organizeCategories } from '../lib/categories.js';

test('isAdultCategory reconhece as categorias adultas tipicas', () => {
  for (const label of ['XXX', 'Adult', 'Adultos', 'Filmes Porno', 'Erotico', 'Sexy', 'Playboy TV', 'Hentai']) {
    assert.equal(isAdultCategory(label), true, label);
  }
});

test('isAdultCategory nao derruba nomes que so contem as letras', () => {
  for (const label of ['Essex', 'Esportes', 'Stripe TV', 'Acao', 'Documentarios', 'Series']) {
    assert.equal(isAdultCategory(label), false, label);
  }
});

test('isAdultCategory ignora texto vazio', () => {
  assert.equal(isAdultCategory(''), false);
  assert.equal(isAdultCategory(null), false);
});

test('isAdultTitle so bloqueia marca explicita no titulo', () => {
  assert.equal(isAdultTitle('Porno Documentario'), true);
  assert.equal(isAdultTitle('Brazzers Collection'), true);
  assert.equal(isAdultTitle('Hentai Collection'), true);
  // Titulos ambiguos ficam para a categoria decidir: "xXx: Reativado" e' o
  // filme de acao, "Um Playboy em Apuros" e' comedia, "Rainha XXX" e' serie.
  assert.equal(isAdultTitle('xXx: Reativado'), false);
  assert.equal(isAdultTitle('Um Playboy em Apuros'), false);
  assert.equal(isAdultTitle('Rainha XXX'), false);
  assert.equal(isAdultTitle('Mansão das MILFs'), false);
  // "Sex Education" e "Adult World" sao obras normais.
  assert.equal(isAdultTitle('Sex Education'), false);
  assert.equal(isAdultTitle('Adult World'), false);
});

/** Playlist minima: um canal normal, um filme adulto e uma serie adulta. */
const SAMPLE = [
  '#EXTM3U',
  '#EXTINF:-1 group-title="Canais",Canal Um',
  'http://cdn.example.com/live/canal1.ts',
  '#EXTINF:-1 group-title="Filmes | Adultos",Filme Picante (2020)',
  'http://cdn.example.com/movie/user/pass/1001.mp4',
  '#EXTINF:-1 group-title="Series | Erotico",Show Sensual S01E01',
  'http://cdn.example.com/series/user/pass/2001.mp4',
  '#EXTINF:-1 group-title="Series | Erotico",Show Sensual S01E02',
  'http://cdn.example.com/series/user/pass/2002.mp4',
  '#EXTINF:-1 group-title="Filmes | Acao",Filme de Acao (2021)',
  'http://cdn.example.com/movie/user/pass/1002.mp4',
  '',
].join('\n');

async function buildPlaylist() {
  const playlist = await parseM3U(SAMPLE, 'http://cdn.example.com/get.php?username=u&password=p&type=m3u_plus');
  return organizeCategories(playlist, {
    live: [{ id: '10', name: 'Canais', parent: '0' }],
    movie: [{ id: '20', name: 'Adultos', parent: '0' }, { id: '21', name: 'Acao', parent: '0' }],
    series: [{ id: '30', name: 'Erotico', parent: '0' }],
  });
}

test('analyzeAdultContent marca categorias, itens e contagens', async () => {
  const playlist = await buildPlaylist();
  const adult = analyzeAdultContent(playlist);

  // As categorias adultas da API entram na lista de bloqueio.
  assert.equal(adult.adultCategoryKeys.has('movie:20'), true);
  assert.equal(adult.adultCategoryKeys.has('series:30'), true);
  // A categoria normal nao.
  assert.equal(adult.adultCategoryKeys.has('live:10'), false);
  assert.equal(adult.adultCategoryKeys.has('movie:21'), false);

  // O filme adulto, os dois episodios da serie adulta e o cartao da serie.
  assert.equal(adult.adultCountByType.movie, 1);
  assert.equal(adult.adultCountByType.series, 2);
  assert.equal(adult.adultSeriesCards, 1);
  // O grupo perde 1 CARTA (nao 2 episodios) na contagem de series.
  assert.equal(adult.adultSeriesCardsByGroup.get('Series | Erotico'), 1);

  // O id do canal adulto tambem fica marcado (filtro por id/favoritos).
  const filmeAdulto = playlist.channels.find((ch) => ch.name.includes('Picante'));
  assert.equal(adult.adultIds.has(filmeAdulto.id), true);
  const filmeNormal = playlist.channels.find((ch) => ch.name.includes('Acao'));
  assert.equal(adult.adultIds.has(filmeNormal.id), false);
});

test('analyzeAdultContent bloqueia titulo adulto fora de categoria adulta', async () => {
  const texto = [
    '#EXTM3U',
    '#EXTINF:-1 group-title="Filmes | Acao",Brazzers Especial (2020)',
    'http://cdn.example.com/movie/user/pass/1003.mp4',
    '#EXTINF:-1 group-title="Filmes | Acao",Filme de Acao (2021)',
    'http://cdn.example.com/movie/user/pass/1004.mp4',
    '',
  ].join('\n');
  const playlist = await parseM3U(texto, 'http://cdn.example.com/get.php?username=u&password=p&type=m3u_plus');
  organizeCategories(playlist, { movie: [{ id: '21', name: 'Acao', parent: '0' }] });
  const adult = analyzeAdultContent(playlist);

  assert.equal(adult.adultCountByType.movie, 1);
  assert.equal(adult.adultIndexes.size, 1);
});

test('analyzeAdultContent sem API usa o grupo da playlist', async () => {
  const texto = [
    '#EXTM3U',
    '#EXTINF:-1 group-title="XXX",Canal Adulto',
    'http://cdn.example.com/live/adulto.ts',
    '#EXTINF:-1 group-title="Noticias",Canal de Noticias',
    'http://cdn.example.com/live/noticias.ts',
    '',
  ].join('\n');
  const playlist = await parseM3U(texto, 'http://cdn.example.com/lista.m3u');
  organizeCategories(playlist, null);
  const adult = analyzeAdultContent(playlist);

  assert.equal(adult.adultCategoryKeys.has('live:m3u:XXX'), true);
  assert.equal(adult.adultGroups.has('XXX'), true);
  assert.equal(adult.adultIndexes.size, 1);
  assert.equal(adult.adultCountByType.live, 1);
});
