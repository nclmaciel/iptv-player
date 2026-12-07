import test from 'node:test';
import assert from 'node:assert/strict';

import { seasonFromProgress } from '../public/js/season.js';

const temporadas = [
  { temporada: 1, episodios: [] },
  { temporada: 2, episodios: [] },
  { temporada: 3, episodios: [] },
];

test('sem progresso, abre a primeira temporada', () => {
  assert.equal(seasonFromProgress(temporadas, '', null), 1);
});

test('com progresso, abre a temporada onde o usuario parou', () => {
  assert.equal(seasonFromProgress(temporadas, '', { epTemporada: '2', epNum: 5 }), '2');
});

test('temporada salva que nao existe mais no catalogo cai na primeira', () => {
  assert.equal(seasonFromProgress(temporadas, '', { epTemporada: '9' }), 1);
});

test('a escolha explicita do usuario vence o progresso', () => {
  assert.equal(seasonFromProgress(temporadas, '3', { epTemporada: '2' }), '3');
});

test('escolha invalida tambem cai na retomada do progresso', () => {
  assert.equal(seasonFromProgress(temporadas, '99', { epTemporada: 2 }), 2);
});

test('sem temporadas, nao ha selecao', () => {
  assert.equal(seasonFromProgress([], '', { epTemporada: 2 }), null);
  assert.equal(seasonFromProgress(null, '', null), null);
});
