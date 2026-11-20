import test from 'node:test';
import assert from 'node:assert/strict';

import worker, {
  isPrivateAddress,
  rewriteM3U8,
  validateTarget,
} from '../worker/src/index.js';

const originalFetch = globalThis.fetch;

test.afterEach(() => {
  globalThis.fetch = originalFetch;
});

function mockFetch(handler) {
  const calls = [];
  globalThis.fetch = async (input, init) => {
    calls.push({ input: String(input), init });
    return handler(String(input), init, calls.length);
  };
  return calls;
}

test('validateTarget aceita HTTP/HTTPS e rejeita destinos privados', () => {
  assert.equal(validateTarget('https://example.com/live.m3u8').protocol, 'https:');
  assert.throws(() => validateTarget('ftp://example.com/file'), /Protocolo/);
  assert.throws(() => validateTarget('http://127.0.0.1/'), /privado/);
  assert.throws(() => validateTarget('http://169.254.169.254/latest/meta-data'), /privado/);
  assert.throws(() => validateTarget('http://[::1]/'), /privado/);
  assert.throws(() => validateTarget('http://metadata.google.internal/'), /metadados/);
  assert.equal(isPrivateAddress('::ffff:127.0.0.1'), true);
  assert.equal(isPrivateAddress('8.8.8.8'), false);
});

test('rewriteM3U8 reescreve segmentos e URIs, mas preserva data:', () => {
  const source = [
    '#EXTM3U',
    '#EXT-X-KEY:METHOD=AES-128,URI="key.bin"',
    'segment-1.ts',
    'data:text/plain,ok',
  ].join('\n');
  const result = rewriteM3U8(
    source,
    'https://origin.example/live/index.m3u8',
    'https://nox-player-proxy.example.workers.dev/proxy?url=old',
  );

  assert.match(result, /URI="https:\/\/nox-player-proxy\.example\.workers\.dev\/proxy\?url=https%3A%2F%2Forigin\.example%2Flive%2Fkey\.bin"/);
  assert.match(result, /https:\/\/nox-player-proxy\.example\.workers\.dev\/proxy\?url=https%3A%2F%2Forigin\.example%2Flive%2Fsegment-1\.ts/);
  assert.match(result, /^data:text\/plain,ok$/m);
});

test('/health responde JSON e nao chama o upstream', async () => {
  const calls = mockFetch(() => {
    throw new Error('upstream nao deveria ser chamado');
  });
  const response = await worker.fetch(
    new Request('https://worker.example/health'),
    {},
  );

  assert.equal(response.status, 200);
  assert.equal((await response.json()).service, 'nox-player-proxy');
  assert.equal(calls.length, 0);
});

test('/raw repassa o corpo sem reescrever uma playlist M3U', async () => {
  const body = '#EXTM3U\n#EXTINF:-1,Canal\nhttps://origin.example/live.ts\n';
  const calls = mockFetch(async () => new Response(body, {
    headers: { 'Content-Type': 'audio/x-mpegurl' },
  }));

  const response = await worker.fetch(
    new Request('https://worker.example/raw?url=https%3A%2F%2Forigin.example%2Fplaylist.m3u', {
      headers: { Origin: 'https://nox-player.vercel.app' },
    }),
    { ALLOWED_ORIGINS: 'https://nox-player.vercel.app' },
  );

  assert.equal(response.status, 200);
  assert.equal(await response.text(), body);
  assert.equal(response.headers.get('access-control-allow-origin'), 'https://nox-player.vercel.app');
  assert.equal(calls.length, 1);
});

test('/proxy reescreve manifesto HLS para o proprio Worker', async () => {
  mockFetch(async () => new Response('#EXTM3U\nsegment.ts\n', {
    headers: { 'Content-Type': 'application/vnd.apple.mpegurl' },
  }));

  const response = await worker.fetch(
    new Request('https://worker.example/proxy?url=https%3A%2F%2Forigin.example%2Findex.m3u8'),
    {},
  );
  const text = await response.text();

  assert.equal(response.status, 200);
  assert.match(text, /nox-player-proxy|worker\.example\/proxy\?url=/);
  assert.match(text, /segment\.ts/);
});

test('/proxy encaminha Range e preserva Content-Range', async () => {
  const calls = mockFetch(async (_url, init) => {
    assert.equal(init.headers.get('Range'), 'bytes=10-20');
    return new Response('0123456789', {
      status: 206,
      headers: {
        'Content-Type': 'video/mp2t',
        'Content-Range': 'bytes 10-20/100',
        'Accept-Ranges': 'bytes',
      },
    });
  });

  const response = await worker.fetch(
    new Request('https://worker.example/proxy?url=https%3A%2F%2Forigin.example%2Flive.ts', {
      headers: { Range: 'bytes=10-20' },
    }),
    {},
  );

  assert.equal(response.status, 206);
  assert.equal(response.headers.get('content-range'), 'bytes 10-20/100');
  assert.equal(calls.length, 1);
});

test('CORS bloqueia origem nao autorizada e responde ao preflight', async () => {
  mockFetch(async () => new Response('ok'));

  const denied = await worker.fetch(
    new Request('https://worker.example/raw?url=https%3A%2F%2Forigin.example%2Ffile', {
      headers: { Origin: 'https://evil.example' },
    }),
    { ALLOWED_ORIGINS: 'https://nox-player.vercel.app' },
  );
  assert.equal(denied.headers.get('access-control-allow-origin'), null);

  const preflight = await worker.fetch(
    new Request('https://worker.example/proxy?url=https%3A%2F%2Forigin.example%2Ffile', {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://nox-player.vercel.app',
        'Access-Control-Request-Method': 'GET',
      },
    }),
    { ALLOWED_ORIGINS: 'https://nox-player.vercel.app' },
  );
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-origin'), 'https://nox-player.vercel.app');
});

test('/proxy segue redirect publico e valida cada salto', async () => {
  const calls = mockFetch((url) => {
    if (url === 'https://origin.example/live/index.m3u8') {
      return new Response(null, {
        status: 302,
        headers: { Location: 'https://cdn.example/live/index.m3u8' },
      });
    }
    return new Response('#EXTM3U\nsegment-1.ts', {
      headers: { 'Content-Type': 'application/vnd.apple.mpegurl' },
    });
  });

  const response = await worker.fetch(
    new Request('https://worker.example/proxy?url=https%3A%2F%2Forigin.example%2Flive%2Findex.m3u8'),
    {},
  );
  assert.equal(response.status, 200);
  assert.equal(calls.length, 2);
  assert.equal(calls[1].input, 'https://cdn.example/live/index.m3u8');
  // O manifesto do destino final e' reescrito para o proprio Worker.
  const body = await response.text();
  assert.match(body, /worker\.example\/proxy\?url=https%3A%2F%2Fcdn\.example%2Flive%2Fsegment-1\.ts/);
});

test('/proxy bloqueia redirect para a rede interna (SSRF)', async () => {
  const calls = mockFetch(() => new Response(null, {
    status: 302,
    headers: { Location: 'http://169.254.169.254/latest/meta-data' },
  }));

  const response = await worker.fetch(
    new Request('https://worker.example/proxy?url=https%3A%2F%2Forigin.example%2Flive%2Findex.m3u8'),
    {},
  );
  assert.equal(response.status, 502);
  assert.equal(calls.length, 1);
  const data = await response.json();
  assert.match(data.error, /privado/);
});

test('CORS libera todas as origens quando ALLOWED_ORIGINS esta vazio', async () => {
  mockFetch(async () => new Response('ok'));

  const response = await worker.fetch(
    new Request('https://worker.example/health', {
      headers: { Origin: 'https://qualquer.example' },
    }),
    {},
  );
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('access-control-allow-origin'), '*');
  assert.equal(response.headers.get('vary'), null);

  const preflight = await worker.fetch(
    new Request('https://worker.example/proxy?url=https%3A%2F%2Forigin.example%2Ffile', {
      method: 'OPTIONS',
      headers: { Origin: 'https://qualquer.example' },
    }),
    {},
  );
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-origin'), '*');
});
