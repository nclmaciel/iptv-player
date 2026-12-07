/**
 * Cliente HTTP do upstream.
 *
 * Por que nao usar `fetch` (undici)? No Node 24 o undici estoura um
 * AssertionError (`assert(!this.paused)` em Parser.finish) quando o body de
 * uma resposta e cancelado no meio do stream — exatamente o que acontece
 * quando o usuario troca de canal e o proxy solta a conexao. Esse assert
 * derrubava o servidor inteiro. O cliente nativo (node:http) nao tem esse
 * problema e ainda da controle total sobre redirects, Range e streaming.
 */
import http from 'node:http';
import https from 'node:https';

export const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

const REDIRECTS = new Set([301, 302, 303, 307, 308]);

// Alguns provedores recusam QUALQUER User-Agent de navegador: eles
// respondem 404 a um pedido que parece vir de um Chrome, mas atendem
// quando o cliente nao se identifica (ou se identifica como curl/python).
// Sem isso, os canais do provedor nao tocam: o proxy so' ouve "404" e o
// player fica parado. Quando o provedor recusa assim, o pedido e' refeito
// sem o User-Agent — e' o jeito que ele atende.
const UA_RETRY_STATUS = new Set([403, 404]);

// Alvo de link-local (169.254.0.0/16, fe80::/10) e os enderecos de metadados
// das nuvens. O proxy busca o que o usuario pedir: sem este filtro, uma
// playlist (ou um canal) apontando para 169.254.169.254 faria o servidor
// ler os credenciais da maquina. Loopback (127.0.0.1) NAO e bloqueado: a
// playlist de demonstracao e servida pelo proprio servidor.
const BLOCKED_LINK_LOCAL = /^169\.254\./;
const BLOCKED_LINK_LOCAL_V6 = /^fe80:/i;
const BLOCKED_HOSTS = new Set(['100.100.100.200', 'fd00:ec2::254', 'metadata.google.internal']);

// Quem precisar buscar stream de uma rede interna (NAS, camera, servidor de
// teste) pode desativar o filtro com ALLOW_PRIVATE_TARGETS=1.
const ALLOW_PRIVATE = /^(1|true|yes)$/i.test(process.env.ALLOW_PRIVATE_TARGETS || '');

/** O endereco conecta esta fora da faixa bloqueada? */
export function isBlockedAddress(address) {
  if (!address || ALLOW_PRIVATE) return false;
  const value = String(address).replace(/^::ffff:/i, '');
  if (BLOCKED_HOSTS.has(value.toLowerCase())) return true;
  if (BLOCKED_LINK_LOCAL.test(value)) return true;
  if (BLOCKED_LINK_LOCAL_V6.test(value)) return true;
  return false;
}

/**
 * Abre uma conexao e devolve { req, res } sem seguir redirect.
 *
 * @param {URL} target destino
 * @param {object} [headers] headers extras
 * @param {string} [method] metodo HTTP
 * @param {number} [timeoutMs] tempo maximo
 * @param {{semUa?: boolean}} [options] `semUa` omite o User-Agent
 */
export function openUpstream(target, headers = {}, method = 'GET', timeoutMs = 90_000, options = {}) {
  const url = target instanceof URL ? target : new URL(target);
  return new Promise((resolve, reject) => {
    const client = url.protocol === 'https:' ? https : http;
    const req = client.request(
      {
        protocol: url.protocol,
        hostname: url.hostname,
        port: url.port || (url.protocol === 'https:' ? 443 : 80),
        path: `${url.pathname}${url.search}`,
        method,
        headers: {
          // Sem o User-Agent o provedor atende; com ele, alguns recusam.
          ...(options.semUa ? {} : { 'User-Agent': UA }),
          Accept: '*/*',
          'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.8',
          // Stream de video nao deve ser comprimido.
          'Accept-Encoding': 'identity',
          Host: url.host,
          ...headers,
        },
      },
      (res) => resolve({ req, res }),
    );
    req.on('error', reject);
    // O filtro de SSRF olha o IP real: um hostname pode resolver para
    // 169.254.169.254 mesmo sem "parecer" um endereco interno.
    req.on('socket', (socket) => {
      const check = () => {
        if (isBlockedAddress(socket.remoteAddress)) {
          req.destroy(new Error('Destino bloqueado (endereco de metadados/link-local).'));
        }
      };
      // Socket novo: ainda vai conectar (listener de uso unico). Socket
      // reaproveitado pelo keep-alive: ja esta conectado e nunca emite
      // 'connect' de novo — sem esta checagem, cada requisicao deixava um
      // listener pendurado no socket (vazamento de listeners).
      if (socket.connecting) socket.once('connect', check);
      else check();
    });
    req.setTimeout(timeoutMs, () => {
      req.destroy(new Error('tempo de resposta esgotado'));
    });
    req.end();
  });
}

/**
 * Segue redirects manualmente e devolve a resposta final.
 *
 * Se o provedor recusar o User-Agent de navegador (403/404), o pedido
 * inteiro e' refeito sem o User-Agent: alguns provedores so' atendem
 * clientes que nao se identificam como navegador.
 *
 * @param {URL|string} target destino
 * @param {object} [headers] headers extras
 * @param {string} [method] metodo HTTP
 * @param {number} [timeoutMs] tempo maximo
 * @param {{semUa?: boolean, retrySemUa?: boolean}} [options]
 */
export async function fetchUpstream(target, headers = {}, method = 'GET', timeoutMs = 90_000, options = {}) {
  const inicial = target instanceof URL ? target : new URL(target);
  const { semUa = false, retrySemUa = true } = options;
  let url = inicial;
  for (let hop = 0; hop < 6; hop += 1) {
    const { req, res } = await openUpstream(url, headers, method, timeoutMs, { semUa });
    const status = res.statusCode || 0;
    const location = res.headers.location;
    if (REDIRECTS.has(status) && location) {
      res.resume();
      req.destroy();
      try {
        url = new URL(location, url);
      } catch {
        throw new Error(`Redirect invalido: ${location}`);
      }
      continue;
    }
    // O provedor recusou o User-Agent: repete do comeco, sem ele.
    if (retrySemUa && !semUa && UA_RETRY_STATUS.has(status)) {
      res.resume();
      req.destroy();
      return fetchUpstream(inicial, headers, method, timeoutMs, { ...options, semUa: true, retrySemUa: false });
    }
    return { req, res, url: url.toString() };
  }
  throw new Error('Excesso de redirecionamentos');
}

/** Le o body inteiro como texto, com limite de tamanho. */
export function readText(res, maxBytes = 40 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    res.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        res.destroy();
        reject(new Error('Arquivo muito grande'));
        return;
      }
      chunks.push(chunk);
    });
    res.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    res.on('error', reject);
    res.on('aborted', () => reject(new Error('Conexao interrompida pelo provedor')));
  });
}

/**
 * Busca um JSON com o cliente nativo.
 *
 * Nao usa `fetch` (undici) de proposito: no Node 24, abortar o corpo no meio
 * do stream estoura um AssertionError que derruba o processo (veja o
 * comentario do topo do arquivo). Com o `res.json()` do undici, um timeout
 * no meio da leitura deixa a promessa pendurada para sempre — o pedido do
 * navegador nunca mais responde, e o painel fica girando sem explicacao.
 */
export async function fetchJson(target, headers = {}, timeoutMs = 20_000) {
  const { req, res } = await fetchUpstream(target, headers, 'GET', timeoutMs);
  if (res.statusCode >= 400) {
    req.destroy();
    const err = new Error(`O provedor respondeu HTTP ${res.statusCode}`);
    // O status separa "falha passageira" (5xx, timeout) de "definitiva"
    // (senha errada, 404): so a primeira vale a pena repetir.
    err.status = res.statusCode;
    throw err;
  }
  const text = await readText(res, 16 * 1024 * 1024);
  req.destroy();
  try {
    return JSON.parse(text);
  } catch {
    // Resposta vazia/HTML e' falha passageira do provedor (rajada, limite de
    // conexoes). Marcar como transiente faz o chamador repetir a consulta em
    // vez de mostrar o erro na tela de detalhes na primeira occurrence.
    const err = new Error('O provedor devolveu uma resposta que nao e JSON valido.');
    err.transient = true;
    err.status = res.statusCode;
    throw err;
  }
}

/** Le o body inteiro como Buffer, com progresso opcional. */
export function readBuffer(res, maxBytes = 300 * 1024 * 1024, onProgress = null) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    res.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        res.destroy();
        reject(new Error('Arquivo muito grande'));
        return;
      }
      chunks.push(chunk);
      if (onProgress) onProgress(size);
    });
    res.on('end', () => resolve(Buffer.concat(chunks)));
    res.on('error', reject);
    res.on('aborted', () => reject(new Error('Conexao interrompida pelo provedor')));
  });
}
