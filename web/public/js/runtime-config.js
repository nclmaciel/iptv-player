/**
 * Configuracao de runtime da versao hospedada.
 *
 * A URL do Worker e definida em `globalThis.NOX_CONFIG.workerBaseUrl` no
 * `index.html`. Depois da primeira publicacao, basta trocar esse valor: o
 * front-end estatico nao precisa ser recompilado.
 *
 * Alem do Worker, o site usa a propria Serverless Function da Vercel
 * (`/api/raw` e `/api/proxy`) como reserva. Alguns provedores de IPTV
 * recusam a saida do Cloudflare (403/404/429) e so respondem a outras redes;
 * quando a base atual falha, o site gira para a proxima e continua
 * funcionando.
 */

const rawBase = String(globalThis.NOX_CONFIG?.workerBaseUrl || '').trim();

/** Base do Cloudflare Worker, sem barra final. */
export const workerBaseUrl = rawBase.replace(/\/+$/, '');

/** Base local (mesma origem): as Serverless Functions da Vercel. */
const sameOriginBase = '/api';

/** Bases do proxy, em ordem de tentativa. */
export const proxyBases = workerBaseUrl ? [workerBaseUrl, sameOriginBase] : [sameOriginBase];

let activeIndex = 0;

/** Base do proxy em uso neste momento. */
export function activeProxyBase() {
  return proxyBases[activeIndex];
}

/**
 * Gira para a proxima base do proxy (usado quando a atual e' recusada pelo
 * provedor). Devolve a nova base.
 */
export function rotateProxyBase() {
  activeIndex = (activeIndex + 1) % proxyBases.length;
  return proxyBases[activeIndex];
}

/**
 * Monta uma rota do proxy.
 *
 * @param {'raw'|'proxy'|'health'} route rota do proxy
 * @param {URLSearchParams|Record<string, string>} [params] parametros
 * @returns {string}
 */
export function workerEndpoint(route, params = null) {
  const base = activeProxyBase();
  if (!base) {
    throw new Error('O proxy do Cloudflare Worker ainda nao foi configurado nesta publicacao.');
  }
  const origin = globalThis.location?.origin || 'http://localhost';
  const url = base.startsWith('/')
    ? new URL(`${base}/${route}`, origin)
    : new URL(`${base}/${route}`);
  if (params instanceof URLSearchParams) {
    for (const [key, value] of params) url.searchParams.set(key, value);
  } else if (params && typeof params === 'object') {
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null) url.searchParams.set(key, String(value));
    }
  }
  return url.toString();
}
