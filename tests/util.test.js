/** Testes dos utilitarios compartilhados (public/lib/util.js). */
import test from 'node:test';
import assert from 'node:assert/strict';

import { tick, normalizeText, stripQuality, hashId } from '../public/lib/util.js';

test('normalizeText remove acentos, colapsa espacos e loweriza', () => {
  assert.equal(normalizeText('  SérViço   ESPECIAL '), 'servico especial');
  assert.equal(normalizeText(null), '');
});

test('stripQuality remove sufixos de qualidade', () => {
  assert.equal(stripQuality('SporTV 3 FHD'), 'sportv 3');
  assert.equal(stripQuality('Canal [H 264]'), 'canal');
  assert.equal(stripQuality('HBO UHD'), 'hbo');
});

test('hashId e estavel e curto', () => {
  const a = hashId('http://provedor/get.php?username=1&type=m3u_plus');
  const b = hashId('http://provedor/get.php?username=1&type=m3u_plus');
  assert.equal(a, b);
  assert.notEqual(a, hashId('outro'));
  assert.match(a, /^[0-9a-z]+$/);
});

test('tick cede a thread e volta a resolver', async () => {
  let rodou = false;
  setTimeout(() => { rodou = true; }, 0);
  await tick();
  assert.equal(rodou, true, 'o event loop nao foi liberado durante o tick');
});

// Regressao: `tick` usava `setImmediate`, que so existe no Node. No navegador
// ele e' `undefined` — e o parse do EPG quebrava justamente no arquivo grande
// (onde a pausa e necessaria), com "ReferenceError: setImmediate is not defined".
test('tick funciona sem setImmediate (ambiente de navegador)', async () => {
  const original = globalThis.setImmediate;
  // @ts-expect-error - proposital: simula o browser, onde nao existe
  delete globalThis.setImmediate;
  try {
    let rodou = false;
    setTimeout(() => { rodou = true; }, 0);
    await tick();
    assert.equal(typeof original, 'function');
    assert.equal(rodou, true);
  } finally {
    globalThis.setImmediate = original;
  }
});