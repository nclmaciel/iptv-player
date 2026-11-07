/** Testes do proxy: reescrita de manifestos HLS. */
import test from 'node:test';
import assert from 'node:assert/strict';

import { rewriteM3U8 } from '../lib/proxy.js';

test('rewriteM3U8 reescreve segmentos e chaves para o proxy local', () => {
  const manifesto = [
    '#EXTM3U',
    '#EXT-X-VERSION:3',
    '#EXT-X-KEY:METHOD=AES-128,URI="https://cdn.exemplo.com/key.bin"',
    '#EXTINF:6.0,',
    'seg1.ts',
    '#EXTINF:6.0,',
    'https://outro.exemplo.com/seg2.ts',
  ].join('\n');

  const saida = rewriteM3U8(manifesto, 'https://cdn.exemplo.com/live/index.m3u8');

  assert.ok(saida.includes('#EXTM3U'));
  assert.ok(saida.includes('#EXT-X-VERSION:3'));
  // URI relativa resolvida contra o manifesto e repassada pelo proxy.
  assert.ok(saida.includes('/api/proxy?url=https%3A%2F%2Fcdn.exemplo.com%2Flive%2Fseg1.ts'));
  // URI absoluta preservada.
  assert.ok(saida.includes('/api/proxy?url=https%3A%2F%2Foutro.exemplo.com%2Fseg2.ts'));
  // A chave do manifesto tambem passa pelo proxy.
  assert.ok(saida.includes('URI="/api/proxy?url=https%3A%2F%2Fcdn.exemplo.com%2Fkey.bin"'));
});

test('rewriteM3U8 nao mexe em linhas vazias nem em data:', () => {
  const saida = rewriteM3U8('#EXTM3U\n\ndata:text/plain,oi\n', 'https://x/a.m3u8');
  assert.ok(saida.includes('#EXTM3U'));
  assert.ok(saida.includes('data:text/plain,oi'));
});
