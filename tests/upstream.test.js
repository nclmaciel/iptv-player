/**
 * Testes do cliente HTTP do upstream.
 *
 * Rodar: node --test tests/
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

import { openUpstream, fetchUpstream, fetchJson, readText, isBlockedAddress } from '../lib/upstream.js';

/** Sobe um servidor HTTP local que devolve um texto fixo. */
function startLocalServer({ body = 'ok', status = 200 } = {}) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      res.writeHead(status, { 'Content-Type': 'text/plain' });
      res.end(body);
    });
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, port: server.address().port });
    });
  });
}

test('openUpstream busca o recurso e devolve o corpo', async () => {
  const { server, port } = await startLocalServer();
  try {
    const { req, res } = await openUpstream(new URL(`http://127.0.0.1:${port}/x`));
    const body = await readText(res);
    req.destroy();
    assert.equal(body, 'ok');
  } finally {
    server.close();
  }
});

test('socket reaproveitado (keep-alive) nao acumula listeners', async () => {
  // O agente HTTP global reaproveita o socket entre requisicoes. Se cada
  // requisicao pendurasse um listener 'connect' nele, o Node avisaria
  // "MaxListenersExceededWarning" depois da 11a (e o aviso aparecia no log
  // do servidor durante o playback).
  const { server, port } = await startLocalServer();
  const avisos = [];
  const onWarning = (warning) => avisos.push(warning);
  process.on('warning', onWarning);

  try {
    for (let i = 0; i < 25; i += 1) {
      const { req, res } = await openUpstream(new URL(`http://127.0.0.1:${port}/pedido/${i}`));
      await readText(res);
      req.destroy();
    }
    // Da tempo do evento 'warning' ser emitido.
    await new Promise((resolve) => setImmediate(resolve));
  } finally {
    process.off('warning', onWarning);
    server.close();
  }

  const leaks = avisos.filter((w) => w.name === 'MaxListenersExceededWarning');
  assert.deepEqual(leaks.map((w) => w.message), []);
});

test('fetchUpstream repete sem User-Agent quando o provedor recusa o de navegador', async () => {
  // Alguns provedores respondem 404 a QUALQUER pedido que se pareca com um
  // navegador (eles so' atendem clientes de linha de comando). Sem este
  // fallback, os canais desses provedores nao tocam: o proxy so' ouve "404".
  let comUa = 0;
  let semUa = 0;
  const server = http.createServer((req, res) => {
    if (req.headers['user-agent']) {
      comUa += 1;
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('404 page not found');
      return;
    }
    semUa += 1;
    res.writeHead(200, { 'Content-Type': 'video/mp2t' });
    res.end('stream');
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const { req, res } = await fetchUpstream(new URL(`http://127.0.0.1:${server.address().port}/stream`));
    const body = await readText(res);
    req.destroy();
    assert.equal(res.statusCode, 200);
    assert.equal(body, 'stream');
    assert.equal(comUa, 1, 'o primeiro pedido leva o User-Agent de navegador');
    assert.equal(semUa, 1, 'o segundo vai sem User-Agent');
  } finally {
    server.close();
  }
});

test('fetchUpstream nao repete sem User-Agent quando o status nao e recusa', async () => {
  // Um 500 e' falha do provedor, nao recusa de identidade: nao ha motivo
  // para repetir o pedido de outro jeito.
  let pedidos = 0;
  const server = http.createServer((req, res) => {
    pedidos += 1;
    res.writeHead(500, { 'Content-Type': 'text/plain' });
    res.end('erro');
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const { req, res } = await fetchUpstream(new URL(`http://127.0.0.1:${server.address().port}/x`));
    res.resume();
    req.destroy();
    assert.equal(res.statusCode, 500);
    assert.equal(pedidos, 1);
  } finally {
    server.close();
  }
});

test('fetchUpstream segue redirects', async () => {
  const final = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end('destino');
  });
  await new Promise((resolve) => final.listen(0, '127.0.0.1', resolve));
  const finalPort = final.address().port;

  const redirector = http.createServer((req, res) => {
    res.writeHead(302, { Location: `http://127.0.0.1:${finalPort}/final` });
    res.end();
  });
  await new Promise((resolve) => redirector.listen(0, '127.0.0.1', resolve));
  const redirectPort = redirector.address().port;

  try {
    const { req, res, url } = await fetchUpstream(new URL(`http://127.0.0.1:${redirectPort}/ir`));
    const body = await readText(res);
    req.destroy();
    assert.equal(body, 'destino');
    assert.match(url, /\/final$/);
  } finally {
    redirector.close();
    final.close();
  }
});

test('isBlockedAddress barra link-local e metadados, mas nao loopback', () => {
  assert.equal(isBlockedAddress('169.254.169.254'), true);
  assert.equal(isBlockedAddress('::ffff:169.254.169.254'), true);
  assert.equal(isBlockedAddress('fe80::1'), true);
  assert.equal(isBlockedAddress('100.100.100.200'), true);
  // Loopback: a playlist de demonstracao e servida pelo proprio servidor.
  assert.equal(isBlockedAddress('127.0.0.1'), false);
  assert.equal(isBlockedAddress('::1'), false);
  assert.equal(isBlockedAddress('192.168.1.10'), false);
});

test('fetchJson devolve o objeto parseado', async () => {
  const { server, port } = await startLocalServer({ body: '{"ok":true,"itens":[1,2]}' });
  try {
    const data = await fetchJson(new URL(`http://127.0.0.1:${port}/api`));
    assert.deepEqual(data, { ok: true, itens: [1, 2] });
  } finally {
    server.close();
  }
});

test('fetchJson carrega o status HTTP no erro (falha passageira vs definitiva)', async () => {
  const { server, port } = await startLocalServer({ status: 502 });
  try {
    await assert.rejects(
      () => fetchJson(new URL(`http://127.0.0.1:${port}/api`)),
      (err) => {
        assert.equal(err.status, 502);
        assert.match(err.message, /HTTP 502/);
        return true;
      },
    );
  } finally {
    server.close();
  }
});

test('fetchJson nao trava quando o provedor corta a conexao no meio do corpo', async () => {
  // Regressao do undici: com `fetch` + AbortSignal.timeout, o corpo cortado
  // no meio deixava a promessa pendurada para sempre (o pedido do navegador
  // nunca respondia). O cliente nativo precisa rejeitar.
  const server = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Content-Length': '999' });
    res.write('{"ok":true');
    res.destroy();
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  try {
    await assert.rejects(() => fetchJson(new URL(`http://127.0.0.1:${port}/api`), {}, 5000));
  } finally {
    server.close();
  }
});

test('fetchJson marca resposta nao-JSON como transiente', async () => {
  const { server, port } = await startLocalServer({ body: '<html>proxy caiu</html>' });
  try {
    await assert.rejects(
      () => fetchJson(new URL(`http://127.0.0.1:${port}/api`)),
      (err) => /nao e JSON valido/.test(err.message) && err.transient === true,
    );
  } finally {
    server.close();
  }
});
