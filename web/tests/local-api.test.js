import test from 'node:test';
import assert from 'node:assert/strict';

import { createLocalApi } from '../public/js/local-api.js';
import { hashId } from '../public/lib/util.js';

const SOURCE = 'http://prov/lista.m3u';
const EPG_SOURCE = 'http://prov/guia.xml';
const LIVE_ID = hashId('http://prov/live/u/p/1.ts');
const MOVIE_ID = hashId('http://prov/movie/u/p/101.mp4');
const SERIES_EPISODE_ID = hashId('http://prov/series/u/p/201.mp4');
const ADULT_ID = hashId('http://prov/live/u/p/3.ts');

const SAMPLE_M3U = [
  '#EXTM3U',
  '#EXTINF:-1 tvg-id="c1" tvg-logo="http://img/c1.png" group-title="Canais | Abertos",Canal A',
  'http://prov/live/u/p/1.ts',
  '#EXTINF:-1 group-title="Canais | Abertos",Canal B',
  'http://prov/live/u/p/2.ts',
  '#EXTINF:-1 group-title="Acao",Filme Um (2020)',
  'http://prov/movie/u/p/101.mp4',
  '#EXTINF:-1 group-title="Acao",Filme Dois (2021)',
  'http://prov/movie/u/p/102.mp4',
  '#EXTINF:-1 group-title="Acao",Filme Um (2020) [DUB]',
  'http://prov/movie/u/p/103.mp4',
  '#EXTINF:-1 group-title="Drama",Serie X S01E01',
  'http://prov/series/u/p/201.mp4',
  '#EXTINF:-1 group-title="Drama",Serie X S01E02',
  'http://prov/series/u/p/202.mp4',
  '#EXTINF:-1 group-title="Adultos",Canal Adulto',
  'http://prov/live/u/p/3.ts',
  '',
].join('\n');

const ENDPOINTS = {
  raw: (url) => `https://worker.test/raw?url=${encodeURIComponent(url)}`,
  proxy: (url, live) => `https://worker.test/proxy?url=${encodeURIComponent(url)}${live ? '&live=1' : ''}`,
  health: () => 'https://worker.test/health',
};

/** XMLTV com um programa em andamento agora. */
function sampleEpg() {
  const fmt = (date) => date.toISOString()
    .replace(/[-:TZ.]/g, '')
    .slice(0, 14);
  const start = new Date(Date.now() - 30 * 60 * 1000);
  const stop = new Date(Date.now() + 30 * 60 * 1000);
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<tv>',
    '  <channel id="c1"><display-name>Canal A</display-name></channel>',
    `  <programme start="${fmt(start)} +0000" stop="${fmt(stop)} +0000" channel="c1">`,
    '    <title>Programa de teste</title>',
    '  </programme>',
    '</tv>',
  ].join('\n');
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function textResponse(body, type, status = 200) {
  return new Response(body, {
    status,
    headers: { 'Content-Type': type },
  });
}

function providerResponse(url) {
  const action = url.searchParams.get('action') || '';
  if (action === 'get_vod_info') {
    return {
      info: {
        name: 'Filme Um',
        plot: 'Sinopse do filme.',
        movie_image: 'http://img/filme.jpg',
        duration: '01:40:00',
      },
      movie_data: { stream_id: 101 },
    };
  }
  if (action === 'get_series_categories') {
    return [{ category_id: '7', category_name: 'Drama' }];
  }
  if (action === 'get_series') {
    return [{ series_id: 9, name: 'Serie X', cover: 'http://img/serie.jpg' }];
  }
  if (action === 'get_series_info') {
    return {
      info: { name: 'Serie X', plot: 'Sinopse da serie.' },
      episodes: {
        1: [{
          id: '201',
          episode_num: 1,
          title: 'Piloto',
          container_extension: 'mp4',
          info: {},
        }],
      },
      seasons: [],
    };
  }
  return {};
}

function makeHarness({ m3u = SAMPLE_M3U, epg = sampleEpg(), failRaw = false } = {}) {
  const calls = [];
  const storage = new Map();
  const stored = new Map();
  const cache = {
    read: async (kind, key) => stored.get(`${kind}\u0000${key}`) || null,
    write: async (kind, key, value) => {
      stored.set(`${kind}\u0000${key}`, value);
      return true;
    },
    delete: async (kind, key) => stored.delete(`${kind}\u0000${key}`),
  };

  const fetchImpl = async (input, init = {}) => {
    const url = new URL(String(input));
    calls.push({ url: url.toString(), init });

    if (url.hostname === 'worker.test') {
      if (url.pathname === '/health') {
        return jsonResponse({
          ok: true,
          service: 'nox-player-proxy',
          runtime: 'cloudflare-worker',
        });
      }
      if (url.pathname === '/raw') {
        if (failRaw) throw new Error('o Worker nao deveria ser chamado');
        const target = url.searchParams.get('url') || '';
        if (target === SOURCE) return textResponse(m3u, 'audio/x-mpegurl');
        if (target === EPG_SOURCE) return textResponse(epg, 'application/xml');
        if (target.includes('/player_api.php')) {
          return jsonResponse(providerResponse(new URL(target)));
        }
        return textResponse('', 'text/plain', 404);
      }
      if (url.pathname === '/proxy') {
        const target = url.searchParams.get('url') || '';
        const type = target.endsWith('.m3u8')
          ? 'application/vnd.apple.mpegurl'
          : target.endsWith('.ts') ? 'video/mp2t' : 'video/mp4';
        return new Response('x', { status: 200, headers: { 'Content-Type': type } });
      }
    }

    if (url.hostname === 'prov' && url.pathname === '/player_api.php') {
      return jsonResponse(providerResponse(url));
    }

    return textResponse('', 'text/plain', 404);
  };

  const api = createLocalApi({
    fetchImpl,
    cache,
    endpoints: ENDPOINTS,
    storage: {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => { storage.set(key, String(value)); },
    },
  });

  return { api, calls, cache, stored, storage };
}

test('playlist indexa no navegador e devolve o resumo da API', async () => {
  const { api, calls } = makeHarness();
  const summary = await api.playlist(SOURCE);

  assert.equal(summary.ok, true);
  assert.equal(summary.total, 8);
  assert.deepEqual(summary.typeCounts, { live: 3, movie: 3, series: 2 });
  assert.equal(summary.seriesTotal, 1);
  assert.equal(summary.categories.live.find((c) => c.label === 'Abertos').count, 2);
  assert.equal(summary.categories.movie.find((c) => c.label === 'Acao').count, 3);
  assert.equal(summary.categories.series.find((c) => c.label === 'Drama').count, 1);
  assert.equal(summary.parental.required, true);
  assert.equal(summary.parental.unlocked, false);
  assert.equal(summary.parental.padrao, true);
  assert.equal(calls.filter((call) => call.url.includes('/raw?')).length, 1);

  // A segunda chamada usa o indice em memoria, sem baixar de novo.
  const again = await api.playlist(SOURCE);
  assert.equal(again.cached, true);
  assert.equal(calls.filter((call) => call.url.includes('/raw?')).length, 1);
});

test('catalogo pagina filmes do mais recente e agrupa episodios em um cartao de serie', async () => {
  const { api } = makeHarness();
  await api.playlist(SOURCE);

  const filmes = await api.channels({ type: 'movie', group: '__all__' });
  assert.equal(filmes.total, 3);
  assert.deepEqual(
    filmes.items.map((item) => item.name),
    ['Filme Um (2020) [DUB]', 'Filme Dois (2021)', 'Filme Um (2020)'],
  );

  const segundaPagina = await api.channels({
    type: 'movie',
    group: '__all__',
    limit: 1,
    offset: 1,
  });
  assert.equal(segundaPagina.total, 3);
  assert.equal(segundaPagina.items[0].name, 'Filme Dois (2021)');

  const series = await api.channels({ type: 'series', group: '__all__' });
  assert.equal(series.total, 1);
  assert.equal(series.items[0].name, 'Serie X');
  assert.equal(series.items[0].kind, 'direct');
});

test('busca devolve todas as variantes e o detalhe por id', async () => {
  const { api } = makeHarness();
  await api.playlist(SOURCE);

  const busca = await api.channels({ q: 'filme um', group: '__all__' });
  assert.equal(busca.total, 2);
  assert.deepEqual(
    busca.items.map((item) => item.name).sort(),
    ['Filme Um (2020)', 'Filme Um (2020) [DUB]'],
  );

  const porId = await api.channels({ id: MOVIE_ID });
  assert.equal(porId.total, 1);
  assert.equal(porId.items[0].name, 'Filme Um (2020)');
  assert.equal(porId.items[0].type, 'movie');
});

test('categoria adulta exige PIN e itens adultos ficam ocultos', async () => {
  const { api } = makeHarness();
  const resumo = await api.playlist(SOURCE);
  const categoriaAdulta = resumo.categories.live.find((cat) => cat.locked);
  assert.ok(categoriaAdulta);

  await assert.rejects(
    api.channels({ group: categoriaAdulta.key }),
    (error) => error.status === 403 && error.requiresPin === true,
  );

  const travado = await api.channels({ type: 'live', group: '__all__' });
  assert.equal(travado.total, 2);
  assert.deepEqual(
    travado.items.map((item) => item.name),
    ['Canal A', 'Canal B'],
  );

  api.setParentalPin('0000');
  const liberado = await api.channels({ type: 'live', group: '__all__' });
  assert.equal(liberado.total, 3);
  assert.ok(liberado.items.some((item) => item.name === 'Canal Adulto'));
});

test('historicos nunca devolvem conteudo adulto; favoritos devolvem depois do PIN', async () => {
  const { api } = makeHarness();
  await api.playlist(SOURCE);

  const historico = await api.channelsByIds([LIVE_ID, ADULT_ID]);
  assert.deepEqual(historico.excludedAdultIds, [ADULT_ID]);
  assert.deepEqual(historico.items.map((item) => item.name), ['Canal A']);

  const favoritosTravados = await api.favorites([LIVE_ID, ADULT_ID]);
  assert.equal(favoritosTravados.items.length, 1);

  api.setParentalPin('0000');
  const favoritosLiberados = await api.favorites([LIVE_ID, ADULT_ID]);
  assert.equal(favoritosLiberados.items.length, 2);
  const historicoLiberado = await api.channelsByIds([LIVE_ID, ADULT_ID]);
  assert.equal(historicoLiberado.items.length, 1);
  assert.deepEqual(historicoLiberado.excludedAdultIds, [ADULT_ID]);
});

test('EPG resume a programacao e entrega a grade do canal', async () => {
  const { api } = makeHarness();
  await api.playlist(SOURCE);

  const resumo = await api.epg(EPG_SOURCE);
  assert.equal(resumo.ok, true);
  assert.equal(resumo.channels, 1);
  assert.equal(resumo.programmes, 1);
  assert.equal(resumo.cached, false);

  const grade = await api.epgChannel(LIVE_ID);
  assert.equal(grade.id, 'c1');
  assert.equal(grade.now.title, 'Programa de teste');
  assert.equal(grade.timeline.length, 1);

  const deNovo = await api.epg(EPG_SOURCE);
  assert.equal(deNovo.cached, true);
});

test('detalhe de filme e de serie consultam a API do provedor', async () => {
  const { api } = makeHarness();
  await api.playlist(SOURCE);

  const filme = await api.vodInfo(MOVIE_ID);
  assert.equal(filme.ok, true);
  assert.equal(filme.detail.titulo, 'Filme Um');
  assert.equal(filme.detail.plot, 'Sinopse do filme.');
  assert.equal(filme.detail.capa, 'http://img/filme.jpg');
  assert.equal(filme.detail.duracao, '01:40:00');

  const serie = await api.vodInfo(SERIES_EPISODE_ID);
  assert.equal(serie.ok, true);
  assert.equal(serie.detail.tipo, 'series');
  assert.equal(serie.detail.titulo, 'Serie X');
  assert.equal(serie.detail.temporadas.length, 1);
  assert.equal(serie.detail.temporadas[0].episodios[0].titulo, 'Piloto');
});

test('capas de serie usam o cartaz do provedor e a playlist como reserva', async () => {
  const { api } = makeHarness();
  await api.playlist(SOURCE);

  const { covers } = await api.vodCovers([SERIES_EPISODE_ID]);
  assert.equal(covers[SERIES_EPISODE_ID], 'http://img/serie.jpg');
});

test('proxyUrl aponta para o Worker e o health identifica o catalogo local', async () => {
  const { api, calls } = makeHarness();
  await api.playlist(SOURCE);

  assert.equal(
    api.proxyUrl('http://prov/live/u/p/1.ts', true),
    'https://worker.test/proxy?url=http%3A%2F%2Fprov%2Flive%2Fu%2Fp%2F1.ts&live=1',
  );

  const health = await api.health();
  assert.equal(health.ok, true);
  assert.equal(health.runtime, 'browser');
  assert.equal(health.playlistLoaded, true);
  assert.deepEqual(health.playlistTypes, { live: 3, movie: 3, series: 2 });
  assert.equal(calls.filter((call) => call.url.endsWith('/health')).length, 1);

  const probe = await api.probe('http://prov/live/u/p/1.ts');
  assert.equal(probe.kind, 'mpegts');
});

test('playlist guardada no cache abre sem baixar de novo', async () => {
  const harness = makeHarness({ failRaw: true });
  await harness.cache.write('playlist', SOURCE, {
    m3u: SAMPLE_M3U,
    categories: null,
    savedAt: Date.now(),
  });

  const summary = await harness.api.playlist(SOURCE);
  assert.equal(summary.total, 8);
  assert.equal(summary.cached, true);
  assert.equal(harness.calls.length, 0);
});

test('limpar o cache apaga a playlist e tranca o catalogo', async () => {
  const { api, stored } = makeHarness();
  await api.playlist(SOURCE);
  assert.ok(stored.has(`playlist\u0000${SOURCE}`));

  await api.clearCache({ url: SOURCE });
  assert.equal(stored.has(`playlist\u0000${SOURCE}`), false);
  await assert.rejects(api.channels({ type: 'live' }), (error) => error.status === 409);
});

test('controle dos pais troca o PIN de 4 digitos', async () => {
  const { api, storage } = makeHarness();

  await assert.rejects(api.parentalCheck('1234'), /incorreto/);
  await api.parentalCheck('0000');
  await assert.rejects(api.parentalChangePin('0000', '12'), /4 digitos/);

  const trocado = await api.parentalChangePin('0000', '1234');
  assert.equal(trocado.ok, true);
  assert.equal(trocado.padrao, false);
  assert.equal(storage.get('nox:parental-pin'), '1234');
  await api.parentalCheck('1234');
});
