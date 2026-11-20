import test from 'node:test';
import assert from 'node:assert/strict';

import {
  cleanVodTitle,
  semAnoDoTitulo,
  tituloExibido,
  temTagNoFinal,
  qualidadeTitulo,
  chaveTitulo,
  anoDoTitulo,
  chaveBaseTitulo,
  dedupePorTitulo,
} from '../public/js/titulo.js';

test('cleanVodTitle remove codigo de episodio e tags entre colchetes', () => {
  assert.equal(cleanVodTitle('The Office S03E08'), 'The Office');
  assert.equal(cleanVodTitle('Vingadores [L]'), 'Vingadores');
});

test('semAnoDoTitulo remove o ano sem apagar titulos que sao anos', () => {
  assert.equal(semAnoDoTitulo('Vingadores Ultimato: Encore (2026)'), 'Vingadores Ultimato: Encore');
  assert.equal(semAnoDoTitulo('Vingadores Ultimato: Encore [2026]'), 'Vingadores Ultimato: Encore');
  assert.equal(semAnoDoTitulo('A Lei de Alicia 2026'), 'A Lei de Alicia');
  assert.equal(semAnoDoTitulo('Titulo 2026 LEG'), 'Titulo LEG');
  assert.equal(semAnoDoTitulo('1917'), '1917');
  assert.equal(semAnoDoTitulo('2012'), '2012');
  assert.equal(semAnoDoTitulo('Blade Runner 2049'), 'Blade Runner 2049');
});

test('tituloExibido tira o ano e preserva a tag final', () => {
  assert.equal(
    tituloExibido('Vingadores Ultimato: Encore (2026) LEG'),
    'Vingadores Ultimato: Encore LEG',
  );
  assert.equal(
    tituloExibido('Vingadores Ultimato: Encore (2026)'),
    'Vingadores Ultimato: Encore',
  );
});

test('temTagNoFinal reconhece as tags de variante', () => {
  assert.equal(temTagNoFinal('Titulo LEG'), true);
  assert.equal(temTagNoFinal('Titulo L'), true);
  assert.equal(temTagNoFinal('Titulo 4K'), true);
  assert.equal(temTagNoFinal('Titulo Dublado'), true);
  assert.equal(temTagNoFinal('Titulo'), false);
  assert.equal(temTagNoFinal('L'), false);
});

test('qualidadeTitulo prefere titulo limpo, depois dublado e por fim os demais', () => {
  assert.equal(qualidadeTitulo('Vingadores Ultimato'), 0);
  assert.equal(qualidadeTitulo('Vingadores Ultimato Dublado'), 1);
  assert.equal(qualidadeTitulo('Vingadores Ultimato LEG'), 2);
  assert.equal(qualidadeTitulo('Vingadores Ultimato 4K'), 2);
  assert.equal(qualidadeTitulo('Vingadores Ultimato L'), 2);
});

test('chaveTitulo agrupa variantes e ignora acentos, pontuacao, ano e tags', () => {
  const limpa = chaveTitulo('Vingadores Últimato: Encore (2026)');
  assert.equal(limpa, chaveTitulo('Vingadores Ultimato Encore (2026)'));
  assert.equal(limpa, chaveTitulo('Vingadores Ultimato Encore (2026) LEG'));
  assert.equal(limpa, chaveTitulo('Vingadores Ultimato Encore (2026) 4K'));
  assert.equal(limpa, chaveTitulo('Vingadores Ultimato Encore L'));
  assert.notEqual(
    chaveTitulo('Batman (1989)', { ignoreYear: false }),
    chaveTitulo('Batman (2022)', { ignoreYear: false }),
  );
});

test('anoDoTitulo encontra anos e preserva numeros que fazem parte do nome', () => {
  assert.equal(anoDoTitulo('Titulo (2026)'), '2026');
  assert.equal(anoDoTitulo('Titulo [2026]'), '2026');
  assert.equal(anoDoTitulo('Titulo 2026'), '2026');
  assert.equal(anoDoTitulo('Titulo 2026 LEG'), '2026');
  assert.equal(anoDoTitulo('Blade Runner 2049'), '');
  assert.equal(anoDoTitulo('1917'), '');
  assert.equal(anoDoTitulo('2012'), '');
});

test('chaveBaseTitulo usa a mesma base para anos diferentes', () => {
  assert.equal(
    chaveBaseTitulo('Herois de Guerra (2006)'),
    chaveBaseTitulo('Herois de Guerra (2019)'),
  );
  assert.notEqual(
    chaveBaseTitulo('Herois de Guerra (2006)'),
    chaveBaseTitulo('Herois de Guerra no Inverno (2019)'),
  );
});

test('dedupePorTitulo mantem a ordem e prefere a variante limpa', () => {
  const itens = [
    { name: 'Vingadores Ultimato (2019) LEG' },
    { name: 'Outro Filme (2020)' },
    { name: 'Vingadores Ultimato (2019)' },
    { name: 'Vingadores Ultimato (2019) 4K' },
  ];
  const resultado = dedupePorTitulo(itens);
  assert.equal(resultado.length, 2);
  assert.equal(resultado[0].name, 'Vingadores Ultimato (2019)');
  assert.equal(resultado[1].name, 'Outro Filme (2020)');
});

test('dedupePorTitulo usa a dublada quando nao existe variante limpa', () => {
  const resultado = dedupePorTitulo([
    { name: 'Filme (2020) LEG' },
    { name: 'Filme (2020) Dublado' },
    { name: 'Filme (2020) 4K' },
  ]);
  assert.equal(resultado.length, 1);
  assert.equal(resultado[0].name, 'Filme (2020) Dublado');
});
