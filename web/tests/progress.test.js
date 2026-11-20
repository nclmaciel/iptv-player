import test from 'node:test';
import assert from 'node:assert/strict';

import {
  PROGRESS_MAX,
  PROGRESS_EPS,
  readProgress,
  mesmoTitulo,
  mergeProgressEntry,
  forgetEpisodeProgress,
  findProgressEntry,
  episodeProgressOf,
} from '../public/js/progress.js';

/* ------------------------------------------------------------------ */
/* fixtures                                                           */
/* ------------------------------------------------------------------ */

// "O Mentalista": a playlist repete o show em varias categorias, e cada
// cartao tem o id do primeiro episodio visto. O episodio T2E8 e T1E1 tem
// URLs diferentes (um registro por stream).
const SERIE = { id: 'cartao', name: 'O Mentalista', type: 'series', seriesId: '4321' };
const EP_T2E8 = { ...SERIE, url: 'http://p/series/u/p/801.mp4', epLabel: 'T2E8', epTemporada: '2', epNum: 8 };
const EP_T1E1 = { ...SERIE, url: 'http://p/series/u/p/204.mp4', epLabel: 'T1E1', epTemporada: '1', epNum: 1 };
const EP_T2E9 = { ...SERIE, url: 'http://p/series/u/p/802.mp4', epLabel: 'T2E9', epTemporada: '2', epNum: 9 };
const FILME = { id: 'filme1', name: 'Filme', type: 'movie', url: 'http://p/movie/u/p/9.mp4' };

/** Registro de progresso como o player grava. */
function entrada(ep, position, duration, updatedAt = 1000) {
  return {
    url: ep.url,
    id: ep.id,
    name: ep.name,
    logo: '',
    type: ep.type,
    seriesId: ep.seriesId || '',
    epLabel: ep.epLabel || '',
    epTemporada: ep.epTemporada || '',
    epNum: ep.epNum || 0,
    position,
    duration,
    updatedAt,
  };
}

/** A lista do usuario: da mais recente para a mais antiga. */
function lista(...entradas) {
  return entradas.sort((a, b) => b.updatedAt - a.updatedAt);
}

/** O que o catalogo de "Continue Assistindo" mostraria desta lista. */
function cartoes(itens) {
  return itens.map((item) => ({
    id: item.id,
    name: item.name,
    epLabel: item.epLabel,
    pct: item.duration ? Math.round((item.position / item.duration) * 100) : 0,
  }));
}

/* ------------------------------------------------------------------ */
/* leitura do storage                                                 */
/* ------------------------------------------------------------------ */

test('readProgress descarta registro invalido e ordena do mais recente', () => {
  const raw = [
    entrada(FILME, 100, 1000, 10),
    null,
    { url: '' },
    entrada(EP_T2E8, 500, 1000, 90),
  ];
  const lido = readProgress(raw);
  assert.equal(lido.length, 2);
  assert.equal(lido[0].url, EP_T2E8.url);
  assert.equal(lido[1].url, FILME.url);
});

test('readProgress migra o registro legado (episodio de entao vira o mapa)', () => {
  const lido = readProgress([entrada(EP_T2E8, 500, 1000, 5)]);
  assert.equal(lido.length, 1);
  assert.deepEqual(Object.keys(lido[0].episodios), [EP_T2E8.url]);
  assert.equal(lido[0].episodios[EP_T2E8.url].position, 500);
  // O mapa e so da serie: filme nao carrega episodios.
  const filme = readProgress([entrada(FILME, 300, 1000, 5)]);
  assert.deepEqual(filme[0].episodios, {});
});

test('readProgress respeita o limite de itens da lista', () => {
  const muitos = Array.from({ length: PROGRESS_MAX + 10 }, (_, i) => ({
    ...entrada(FILME, 100, 1000, i),
    id: `filme${i}`,
    url: `http://p/movie/u/p/${i}.mp4`,
  }));
  assert.equal(readProgress(muitos).length, PROGRESS_MAX);
});

/* ------------------------------------------------------------------ */
/* a serie e UMA entrada                                              */
/* ------------------------------------------------------------------ */

test('outro episodio da mesma serie atualiza a entrada, sem duplicar', () => {
  // O usuario assistiu T2E8 (55%) e depois comecou T1E1 (13%).
  let estado = lista(
    mergeProgressEntry(null, entrada(EP_T2E8, 550, 1000, 100)),
  );
  const antes = cartoes(estado);
  assert.equal(antes.length, 1);
  assert.deepEqual(antes[0], { id: SERIE.id, name: SERIE.name, epLabel: 'T2E8', pct: 55 });

  estado = lista(
    mergeProgressEntry(estado[0], entrada(EP_T1E1, 130, 1000, 200)),
  );
  // Um cartao so: o do episodio mais recente (T1E1), nao duas copias da serie.
  const cards = cartoes(estado);
  assert.equal(cards.length, 1, 'a serie nao pode aparecer duplicada');
  assert.equal(cards[0].epLabel, 'T1E1');
  assert.equal(cards[0].pct, 13);
  // E T2E8 continua guardado (o ponto de cada episodio nao se perde).
  assert.equal(estado[0].episodios[EP_T2E8.url].position, 550);
  assert.equal(estado[0].episodios[EP_T1E1.url].position, 130);
});

test('a identidade da serie e o seriesId (mesmo show, outra categoria)', () => {
  // A mesma serie por outro cartao (outra categoria da playlist): o seriesId
  // do provedor reconhece ela.
  const outraCategoria = { ...EP_T2E9, id: 'cartaoB', seriesId: SERIE.seriesId };
  const entradaA = mergeProgressEntry(null, entrada(EP_T2E8, 500, 1000, 100));
  const entradaB = mergeProgressEntry(entradaA, entrada(outraCategoria, 900, 1000, 200));
  assert.ok(mesmoTitulo(entradaA, entradaB), 'mesmo show = mesma entrada');
  assert.equal(entradaB.url, EP_T2E9.url);
  assert.equal(entradaB.episodios[EP_T2E8.url].position, 500);
  // Sem seriesId conhecido, a identidade cai no id do cartao.
  assert.ok(mesmoTitulo({ type: 'series', id: 'a' }, { type: 'series', id: 'a' }));
  assert.ok(!mesmoTitulo({ type: 'series', id: 'a' }, { type: 'series', id: 'b' }));
  // Serie e filme nunca se confundem.
  assert.ok(!mesmoTitulo({ type: 'series', id: 'a' }, { type: 'movie', id: 'a' }));
});

test('filme comecado de novo atualiza a mesma entrada', () => {
  const entradaMesclada = mergeProgressEntry(entrada(FILME, 200, 1000, 100), entrada(FILME, 700, 1000, 200));
  assert.equal(entradaMesclada.position, 700);
  assert.equal(entradaMesclada.url, FILME.url);
  // Filme nao guarda mapa de episodios.
  assert.equal(entradaMesclada.episodios, undefined);
});

test('a serie mantem no maximo PROGRESS_EPS episodios (os mais recentes)', () => {
  let estado = null;
  for (let i = 1; i <= PROGRESS_EPS + 3; i += 1) {
    estado = mergeProgressEntry(estado, entrada({ ...EP_T2E8, url: `http://p/e/${i}.mp4`, epNum: i }, i * 10, 1000, i));
  }
  const urls = Object.keys(estado.episodios);
  assert.equal(urls.length, PROGRESS_EPS);
  assert.equal(estado.url, `http://p/e/${PROGRESS_EPS + 3}.mp4`, 'o atual e sempre um dos guardados');
  assert.ok(!estado.episodios['http://p/e/1.mp4'], 'o mais antigo sai');
});

/* ------------------------------------------------------------------ */
/* esquecer o progresso                                               */
/* ------------------------------------------------------------------ */

test('episodio que nao e o retomado sai do registro sem tirar a serie', () => {
  const estado = mergeProgressEntry(entrada(EP_T2E8, 500, 1000, 100), entrada(EP_T1E1, 130, 1000, 200));
  const atualizado = forgetEpisodeProgress(estado, EP_T2E8.url);
  assert.ok(atualizado, 'a serie continua em "Continue Assistindo"');
  assert.equal(atualizado.url, EP_T1E1.url, 'o retomado nao muda');
  assert.equal(atualizado.position, 130);
  assert.equal(atualizado.episodios[EP_T2E8.url], undefined);
});

test('terminar o episodio retomado faz a serie apontar para o proximo', () => {
  const estado = mergeProgressEntry(entrada(EP_T2E8, 500, 1000, 100), entrada(EP_T1E1, 130, 1000, 200));
  // T1E1 acabou: a serie fica, apontando para T2E8 (50%).
  const atualizado = forgetEpisodeProgress(estado, EP_T1E1.url);
  assert.ok(atualizado);
  assert.equal(atualizado.url, EP_T2E8.url);
  assert.equal(atualizado.epLabel, 'T2E8');
  assert.equal(atualizado.position, 500);
  assert.equal(cartoes([atualizado])[0].pct, 50);
  // T2E8 tambem acabou: nao sobra nada, a serie sai da lista.
  assert.equal(forgetEpisodeProgress(atualizado, EP_T2E8.url), null);
});

test('filme terminado sai da lista inteira', () => {
  const estado = entrada(FILME, 300, 1000, 100);
  assert.equal(forgetEpisodeProgress(estado, FILME.url), null);
});

test('nada de progresso guardado devolve null', () => {
  assert.equal(findProgressEntry([], 'qualquer'), null);
  assert.equal(findProgressEntry([entrada(FILME, 300, 1000)], 'outra'), null);
});

/* ------------------------------------------------------------------ */
/* retomada do player + pagina de detalhes                            */
/* ------------------------------------------------------------------ */

test('player retoma cada episodio do proprio ponto', () => {
  const estado = mergeProgressEntry(entrada(EP_T2E8, 550, 1000, 100), entrada(EP_T1E1, 130, 1000, 200));
  // Abrindo T1E1 (o mais recente)...
  assert.equal(findProgressEntry([estado], EP_T1E1.url).position, 130);
  // ...e abrindo T2E8 de novo: do ponto dele, nao do mais recente.
  assert.equal(findProgressEntry([estado], EP_T2E8.url).position, 550);
  assert.equal(findProgressEntry([estado], EP_T1E1.url).duration, 1000);
  // Episodio nunca comecado: sem retomada.
  assert.equal(findProgressEntry([estado], 'http://p/series/u/p/999.mp4'), null);
});

test('detalhe marca cada episodio com progresso', () => {
  const estado = mergeProgressEntry(entrada(EP_T2E8, 550, 1000, 100), entrada(EP_T1E1, 130, 1000, 200));
  // T2E8 e T1E1 aparecem com a barra; T2E9 (sem progresso), nao.
  assert.deepEqual(episodeProgressOf(estado, EP_T2E8.url, '2', 8), { position: 550, duration: 1000 });
  assert.deepEqual(episodeProgressOf(estado, EP_T1E1.url, '1', 1), { position: 130, duration: 1000 });
  assert.equal(episodeProgressOf(estado, EP_T2E9.url, '2', 9), null);
  // Sem entrada (titulo nunca comecado): nada marcado.
  assert.equal(episodeProgressOf(null, EP_T2E8.url, '2', 8), null);
  // A url do episodio retomado mudou (extensao/fonte direta do provedor): a
  // temporada e o numero reconhecem ele de novo.
  assert.deepEqual(
    episodeProgressOf(estado, 'http://p/series/u/p/204.mkv', '1', 1),
    { position: 130, duration: 1000 },
  );
});

/* ------------------------------------------------------------------ */
/* cenario completo (o bug relatado)                                  */
/* ------------------------------------------------------------------ */

test('Continue Assistindo: assistir outro episodio nao duplica a serie', () => {
  let progresso = [];
  const assistir = (ep, segundos, quando) => {
    const anterior = progresso.find((item) => mesmoTitulo(item, entrada(ep, 0, 1000, quando)));
    progresso = lista(mergeProgressEntry(anterior || null, entrada(ep, segundos, 1000, quando)));
  };

  // 1. O usuario assiste 55% de T2E8.
  assistir(EP_T2E8, 550, 100);
  assert.equal(progresso.length, 1);
  assert.equal(cartoes(progresso)[0].epLabel, 'T2E8');

  // 2. Depois assiste outro episodio: 13% de T1E1.
  assistir(EP_T1E1, 130, 200);
  assert.equal(progresso.length, 1, 'uma entrada por serie, nao uma por episodio');
  assert.equal(cartoes(progresso)[0].name, 'O Mentalista');
  assert.equal(cartoes(progresso)[0].epLabel, 'T1E1');
  assert.equal(cartoes(progresso)[0].pct, 13);
  assert.equal(progresso[0].episodios[EP_T2E8.url].position, 550, 'o ponto de T2E8 continua la');

  // 3. O contador do painel conta series, nao episodios assistidos.
  assert.equal(progresso.filter((item) => item.type === 'series').length, 1);
});

/* ------------------------------------------------------------------ */
/* o que ja esta salvo no navegador                                    */
/* ------------------------------------------------------------------ */

test('readProgress junta a lista antiga (um registro por episodio)', () => {
  // A lista de antes da correcao: tres episodios da MESMA serie, tres
  // entradas. A leitura ja junta — sem esperar assistir algo de novo.
  const salvo = [
    entrada(EP_T1E1, 130, 1000, 300),
    entrada(EP_T2E8, 550, 1000, 200),
    entrada({ ...EP_T2E8, url: 'http://p/101.mp4', epLabel: 'T1E2', epTemporada: '1', epNum: 2 }, 250, 1000, 400),
    entrada(FILME, 400, 1000, 500),
  ];
  const lido = readProgress(salvo);
  assert.equal(lido.length, 2, 'a serie vira uma entrada; o filme e outra');
  const serie = lido.find((item) => item.type === 'series');
  // O episodio mais recente e o que a entrada retoma.
  assert.equal(serie.url, 'http://p/101.mp4');
  assert.equal(serie.epLabel, 'T1E2');
  assert.equal(serie.position, 250);
  // E cada episodio continua com o seu ponto.
  assert.equal(serie.episodios[EP_T2E8.url].position, 550);
  assert.equal(serie.episodios[EP_T1E1.url].position, 130);
  assert.equal(Object.keys(serie.episodios).length, 3);
  // O filme nao se mistura.
  assert.equal(lido.find((item) => item.type === 'movie').position, 400);
});

test('readProgress reconhece a entrada antiga (id) e a nova (seriesId)', () => {
  // Uma entrada gravada antes da correcao (sem seriesId) e uma nova (com):
  // a serie e a mesma, a junta precisa acontecer mesmo assim.
  const salvo = [
    entrada({ ...EP_T1E1, seriesId: '' }, 130, 1000, 300),
    entrada(EP_T2E8, 550, 1000, 400),
  ];
  const lido = readProgress(salvo);
  assert.equal(lido.length, 1);
  assert.equal(lido[0].url, EP_T2E8.url);
  assert.equal(lido[0].seriesId, SERIE.seriesId, 'o seriesId novo fica na entrada');
  assert.equal(Object.keys(lido[0].episodios).length, 2);
});
