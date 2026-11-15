/**
 * Configuracao de runtime da versao hospedada.
 *
 * A URL do Worker e definida em `globalThis.NOX_CONFIG.workerBaseUrl` no
 * `index.html`. Depois da primeira publicacao, basta trocar esse valor: o
 * front-end estatico nao precisa ser recompilado.
 */

const rawBase = String(globalThis.NOX_CONFIG?.workerBaseUrl || '').trim();

/** Base do Cloudflare Worker, sem barra final. */
export const workerBaseUrl = rawBase.replace(/\/+$/, '');

/**
 * Monta uma rota do Worker.
 *
 * @param {'raw'|'proxy'|'health'} route rota do Worker
 * @param {URLSearchParams|Record<string, string>} [params] parametros
 * @returns {string}
 */
export function workerEndpoint(route, params = null) {
  if (!workerBaseUrl) {
    throw new Error('O proxy do Cloudflare Worker ainda nao foi configurado nesta publicacao.');
  }
  const url = new URL(`${workerBaseUrl}/${route}`);
  if (params instanceof URLSearchParams) {
    for (const [key, value] of params) url.searchParams.set(key, value);
  } else if (params && typeof params === 'object') {
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null) url.searchParams.set(key, String(value));
    }
  }
  return url.toString();
}
