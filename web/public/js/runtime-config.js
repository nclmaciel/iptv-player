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

/** Chave do modo direto no armazenamento local. */
const DIRECT_KEY = 'nox:modo-direto';

/**
 * O modo direto ficou bloqueado por CORS?
 *
 * Alguns provedores nao liberam CORS no catalogo (M3U/API): o navegador
 * recebe "opaque" ou a requisicao falha. Quando isso acontece, o site
 * desliga o modo direto sozinho e volta a usar o proxy.
 */
let directBlocked = false;

/**
 * O modo direto esta liberado?
 *
 * No modo direto o navegador fala com o provedor sem passar por nenhum
 * proxy: e' o que funciona quando o provedor libera CORS — e evita que a
 * URL da playlist (com usuario e senha) viaje por um servidor de terceiros.
 *
 * @returns {boolean}
 */
export function directAllowed() {
  const forced = globalThis.NOX_CONFIG?.directMode;
  if (forced === false || forced === '0' || forced === 'false') return false;
  if (directBlocked) return false;
  try {
    if (globalThis.localStorage?.getItem(DIRECT_KEY) === '0') return false;
  } catch { /* armazenamento bloqueado */ }
  return true;
}

/**
 * Liga ou desliga o modo direto (preferencia do usuario).
 *
 * @param {boolean} value
 */
export function setDirectAllowed(value) {
  directBlocked = false;
  try {
    globalThis.localStorage?.setItem(DIRECT_KEY, value ? '1' : '0');
  } catch { /* armazenamento bloqueado */ }
}

/** O navegador provou que o provedor nao libera CORS: desliga o modo direto. */
export function markDirectBlocked() {
  directBlocked = true;
}

/** Estado do modo direto (para a tela de configuracoes). */
export function directState() {
  let saved = true;
  try {
    if (globalThis.localStorage?.getItem(DIRECT_KEY) === '0') saved = false;
  } catch { /* armazenamento bloqueado */ }
  return {
    ativo: directAllowed(),
    preferencia: saved,
    bloqueadoPorCors: directBlocked,
  };
}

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
