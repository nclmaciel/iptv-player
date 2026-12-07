/** Testes do parser de EPG (XMLTV). */
import test from 'node:test';
import assert from 'node:assert/strict';

import { parseEpg, parseXmltvTime, epgIdFor, programmesFor } from '../lib/epg.js';

const XMLTV = `<?xml version="1.0" encoding="UTF-8"?>
<tv generator-info-name="teste">
  <channel id="canal.um">
    <display-name>Canal Um FHD</display-name>
  </channel>
  <channel id="canal.dois">
    <display-name>Canal Dois</display-name>
  </channel>
  <programme start="20261103000000 -0300" stop="20261103010000 -0300" channel="canal.um">
    <title lang="pt-BR">Jornal da Manha</title>
    <desc lang="pt-BR">Resumo das noticias</desc>
  </programme>
  <programme start="20261103010000 -0300" stop="20261103020000 -0300" channel="canal.um">
    <title lang="pt-BR">Programa da Tarde</title>
  </programme>
  <programme start="20261103000000 -0300" stop="20261103010000 -0300" channel="canal.dois">
    <title lang="pt-BR">Esporte Ao Vivo</title>
  </programme>
</tv>`;

test('parseXmltvTime le o fuso do XMLTV', () => {
  const comFuso = parseXmltvTime('20261103000000 -0300');
  const utc = parseXmltvTime('20261103030000 Z');
  assert.equal(comFuso.getTime(), utc.getTime());

  const semFuso = parseXmltvTime('20261103000000');
  assert.equal(semFuso.getHours(), 0);
  assert.equal(semFuso.getDate(), 3);
  assert.equal(parseXmltvTime('lixo'), null);
  assert.equal(parseXmltvTime(''), null);
});

test('parseEpg indexa canais e programas', async () => {
  const epg = await parseEpg(XMLTV);
  assert.equal(epg.channelCount, 2);
  assert.equal(epg.programmeCount, 3);
  assert.equal(epg.byId.get('canal.um').length, 2);
  assert.equal(epg.idByName.get('canal um fhd'), 'canal.um');
  // Sem sufixo de qualidade: "Canal Um FHD" -> "canal um".
  assert.equal(epg.idByBaseName.get('canal um'), 'canal.um');
});

test('epgIdFor casa por tvg-id, nome exato e nome sem qualidade', () => {
  const epg = { byId: new Map([['canal.um', []]]), idByName: new Map(), idByBaseName: new Map() };
  assert.equal(epgIdFor(epg, { tvgId: 'canal.um', name: 'Qualquer' }), 'canal.um');
  assert.equal(epgIdFor(epg, { tvgId: '', name: 'Nada' }), null);
});

test('epgIdFor rejeita tvg-id que aponta para outro canal', async () => {
  // Regressao: a M3U tinha "Jogos de hoje HD" com tvg-id de canal infantil,
  // e a Programacao mostrava desenhos em vez de esporte (ou nada).
  const epg = await parseEpg(XMLTV);
  assert.equal(epgIdFor(epg, { tvgId: 'canal.dois', name: 'Jogos de hoje HD' }), null);
  // tvg-id correto continua valendo, mesmo com sufixo de qualidade no nome.
  assert.equal(epgIdFor(epg, { tvgId: 'canal.um', name: 'Canal Um FHD' }), 'canal.um');
});

test('programmesFor acha o que esta no ar e o proximo', async () => {
  const epg = await parseEpg(XMLTV);
  const canal = { tvgId: 'canal.um', name: 'Canal Um' };
  const inicio = parseXmltvTime('20261103003000 -0300').getTime();

  const { now, next, timeline } = programmesFor(epg, canal, inicio);
  assert.equal(now.title, 'Jornal da Manha');
  assert.equal(next.title, 'Programa da Tarde');
  assert.equal(timeline.length, 2);
});
