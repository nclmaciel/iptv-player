/**
 * Cache local dos arquivos escolhidos pelo usuario.
 *
 * A playlist M3U e o XMLTV ficam em IndexedDB, no navegador de quem os
 * informou. O servidor nunca recebe uma copia do catalogo. Quando o usuario
 * remove a playlist, o registro correspondente e apagado daqui.
 *
 * Se o navegador bloquear o IndexedDB (modo privado, permissao negada),
 * um cache em memoria mantem a sessao atual funcionando.
 */

const DB_NAME = 'nox-player-cache';
const DB_VERSION = 1;
const STORE_NAME = 'files';
const memory = new Map();
let dbPromise = null;

function memoryKey(kind, key) {
  return `${kind}\u0000${key}`;
}

function openDatabase() {
  if (dbPromise) return dbPromise;
  const indexed = globalThis.indexedDB;
  if (!indexed) return Promise.resolve(null);

  dbPromise = new Promise((resolve) => {
    let request;
    try {
      request = indexed.open(DB_NAME, DB_VERSION);
    } catch {
      resolve(null);
      return;
    }

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    request.onerror = () => resolve(null);
    request.onblocked = () => resolve(null);
  });
  return dbPromise;
}

function recordId(kind, key) {
  return `${kind}\u0000${key}`;
}

/**
 * Le um arquivo do cache.
 *
 * @param {'playlist'|'epg'} kind tipo do arquivo
 * @param {string} key URL normalizada
 * @returns {Promise<object|null>}
 */
export async function readCachedFile(kind, key) {
  const normalized = String(key || '');
  if (!normalized) return null;
  const db = await openDatabase();
  if (!db) return memory.get(memoryKey(kind, normalized)) || null;

  try {
    const value = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const request = tx.objectStore(STORE_NAME).get(recordId(kind, normalized));
      request.onsuccess = () => resolve(request.result?.value ?? null);
      request.onerror = () => reject(request.error || new Error('Falha ao ler o cache local.'));
    });
    return value || memory.get(memoryKey(kind, normalized)) || null;
  } catch {
    return memory.get(memoryKey(kind, normalized)) || null;
  }
}

/**
 * Grava um arquivo no cache.
 *
 * @param {'playlist'|'epg'} kind tipo do arquivo
 * @param {string} key URL normalizada
 * @param {object} value conteudo serializavel
 * @returns {Promise<boolean>} true quando o IndexedDB aceitou a gravacao
 */
export async function writeCachedFile(kind, key, value) {
  const normalized = String(key || '');
  if (!normalized) return false;
  memory.set(memoryKey(kind, normalized), value);
  const db = await openDatabase();
  if (!db) return false;

  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put({
        id: recordId(kind, normalized),
        kind,
        key: normalized,
        value,
        updatedAt: Date.now(),
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Falha ao gravar o cache local.'));
      tx.onabort = () => reject(tx.error || new Error('Gravacao do cache local cancelada.'));
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Apaga um arquivo do cache.
 *
 * @param {'playlist'|'epg'} kind tipo do arquivo
 * @param {string} key URL normalizada
 * @returns {Promise<boolean>}
 */
export async function deleteCachedFile(kind, key) {
  const normalized = String(key || '');
  if (!normalized) return false;
  memory.delete(memoryKey(kind, normalized));
  const db = await openDatabase();
  if (!db) return true;

  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(recordId(kind, normalized));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Falha ao apagar o cache local.'));
      tx.onabort = () => reject(tx.error || new Error('Apagamento do cache local cancelado.'));
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Pede ao navegador para preservar o cache local.
 *
 * Alguns navegadores podem liberar o espaco depois. A API e Silenciosa: a
 * recusa apenas significa que o cache continua sendo removivel.
 *
 * @returns {Promise<boolean>}
 */
export async function persistCache() {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
      return await navigator.storage.persist();
    }
  } catch { /* permissao negada: o cache continua valendo nesta sessao */ }
  return false;
}
