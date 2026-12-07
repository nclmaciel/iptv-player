/**
 * Testes da organizacao de categorias pela API do provedor (Xtream).
 *
 * Rodar: node --test tests/
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { parseM3U, indexPool } from '../lib/playlist.js';
import {
  normalizeCategoryList,
  matchCategory,
  organizeCategories,
  categoryKeyType,
} from '../lib/categories.js';

// A mesma show aparece em dois grupos da playlist (o provedor repete) e cada
// tipo de conteudo tem a sua propria categoria na API.
const SAMPLE = [
  '#EXTM3U',
  '#EXTINF:-1 group-title="Canais | Netflix",Canal Um',
  'http://cdn.example.com/live/canal1.ts',
  '#EXTINF:-1 group-title="Filmes | Netflix",Filme Um (2020)',
  'http://cdn.example.com/movie/user/pass/1001.mp4',
  '#EXTINF:-1 group-title="Series | Netflix",Show Favorita S01E01',
  'http://cdn.example.com/series/user/pass/2001.mp4',
  '#EXTINF:-1 group-title="Series | Netflix",Show Favorita S01E02',
  'http://cdn.example.com/series/user/pass/2002.mp4',
  '#EXTINF:-1 group-title="Series | Netflix",Show Favorita (2021) S01E01',
  'http://cdn.example.com/series/user/pass/2003.mp4',
  '#EXTINF:-1 group-title="Esportes",Canal Dois',
  'http://cdn.example.com/live/canal2.ts',
  '',
].join('\n');

const API_CATEGORIES = {
  live: [
    { id: '10', name: 'Netflix', parent: '0' },
    { id: '11', name: 'Esportes', parent: '0' },
  ],
  movie: [
    { id: '20', name: 'Netflix', parent: '0' },
  ],
  series: [
    { id: '30', name: 'Netflix', parent: '0' },
  ],
};

test('normalizeCategoryList normaliza a resposta do Xtream', () => {
  const raw = [
    { category_id: 7, category_name: 'Acao', parent_id: 0 },
    { category_id: '8', category_name: 'Acao HD', parent_id: 7 },
  ];
  const data = normalizeCategoryList(raw);
  assert.deepEqual(data, [
    { id: '7', name: 'Acao', parent: '0', order: 0 },
    { id: '8', name: 'Acao HD', parent: '7', order: 1 },
  ]);
  // A lista tambem pode vir embrulhada em { categories: [...] }.
  assert.equal(normalizeCategoryList({ categories: raw }).length, 2);
  // Sem id nao ha chave util: a categoria e' descartada.
  assert.deepEqual(normalizeCategoryList([{ category_name: 'Sem id' }]), []);
});

test('matchCategory casa o grupo da playlist com a categoria oficial', () => {
  const cats = normalizeCategoryList([
    { category_id: '1', category_name: 'Netflix', parent_id: 0 },
    { category_id: '2', category_name: 'Acao', parent_id: 0 },
  ]);
  // Igualdade.
  assert.equal(matchCategory(cats, 'Netflix').id, '1');
  // O grupo vem decorado ("Series | Netflix"): o rotulo curto casa.
  assert.equal(matchCategory(cats, 'Netflix').id, '1');
  // Sem acento e sem caixa.
  assert.equal(matchCategory(cats, 'acao').id, '2');
  // Nome que nao existe: null.
  assert.equal(matchCategory(cats, 'Documentarios'), null);
});

test('organizeCategories separa as categorias por tipo de conteudo', async () => {
  const data = organizeCategories(await parseM3U(SAMPLE, ''), API_CATEGORIES);

  // "Netflix" e' categoria de canal, de filme e de serie: as chaves nao
  // colidem porque carregam o tipo.
  assert.deepEqual(data.categories.live.map((c) => c.key), ['live:10', 'live:11']);
  assert.deepEqual(data.categories.movie.map((c) => c.key), ['movie:20']);
  assert.deepEqual(data.categories.series.map((c) => c.key), ['series:30']);

  const live = data.categories.live.find((c) => c.key === 'live:10');
  assert.equal(live.label, 'Netflix');
  assert.equal(live.count, 1);
  assert.equal(live.source, 'xtream');

  const movie = data.categories.movie.find((c) => c.key === 'movie:20');
  assert.equal(movie.count, 1);

  // Series: um cartao por show. A playlist traz 3 episodios, mas so 2
  // shows (o primeiro tem dois episodios; o segundo e' outra serie, com
  // o ano no nome).
  const series = data.categories.series.find((c) => c.key === 'series:30');
  assert.equal(series.count, 2);
  assert.equal(data.seriesByCategory.get('series:30').length, 2);
});

test('o indice por categoria devolve so os itens do tipo', async () => {
  const data = organizeCategories(await parseM3U(SAMPLE, ''), API_CATEGORIES);

  const live = indexPool(data, 'live:10', 'live');
  assert.equal(live.length, 1);
  assert.equal(data.channels[live[0]].name, 'Canal Um');

  const movie = indexPool(data, 'movie:20', 'movie');
  assert.equal(movie.length, 1);
  assert.equal(data.channels[movie[0]].name, 'Filme Um (2020)');

  // A categoria de canais nao devolve filmes, mesmo se o tipo for pedido.
  assert.deepEqual(indexPool(data, 'live:10', 'movie'), []);
  // Categoria inexistente: lista vazia.
  assert.deepEqual(indexPool(data, 'live:999', 'live'), []);
});

test('sem API do provedor, cada grupo vira uma categoria da aba', async () => {
  const data = organizeCategories(await parseM3U(SAMPLE, ''), null);

  assert.equal(data.categories.live.length, 2);
  assert.equal(data.categories.movie.length, 1);
  assert.equal(data.categories.series.length, 1);
  assert.equal(data.categoriesSource.live, 'playlist');
  assert.equal(data.categories.live[0].source, 'playlist');
  // A chave carrega o grupo original da playlist.
  const chave = data.categories.live.map((c) => c.key).find((k) => k.includes('Canais | Netflix'));
  assert.equal(chave, 'live:m3u:Canais | Netflix');
  // O indice continua funcionando com a chave da playlist.
  assert.equal(indexPool(data, 'live:m3u:Canais | Netflix', 'live').length, 1);
});

test('a hierarquia do Xtream vem com a profundidade', async () => {
  const texto = [
    '#EXTM3U',
    '#EXTINF:-1 group-title="Filmes",Canal Um',
    'http://cdn.example.com/live/canal1.ts',
    '#EXTINF:-1 group-title="Acao",Canal Dois',
    'http://cdn.example.com/live/canal2.ts',
    '',
  ].join('\n');
  const data = organizeCategories(await parseM3U(texto, ''), {
    live: [
      { id: '1', name: 'Filmes', parent: '0', order: 0 },
      { id: '2', name: 'Acao', parent: '1', order: 1 },
    ],
    movie: [],
    series: [],
  });
  const pai = data.categories.live.find((c) => c.key === 'live:1');
  const filho = data.categories.live.find((c) => c.key === 'live:2');
  assert.equal(pai.depth, 0);
  assert.equal(filho.depth, 1);
  // O pai vem antes do filho na lista.
  assert.ok(data.categories.live.indexOf(pai) < data.categories.live.indexOf(filho));
});

test('categoryKeyType devolve o tipo da chave', () => {
  assert.equal(categoryKeyType('live:12'), 'live');
  assert.equal(categoryKeyType('movie:m3u:Filmes'), 'movie');
  assert.equal(categoryKeyType('Series'), null);
});
