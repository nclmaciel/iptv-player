/** Utilitarios compartilhados entre servidor e parser. */

/** Normaliza texto para busca: sem acentos, minusculo, espacos colapsados. */
export function normalizeText(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Hash estavel (djb2) para gerar ids de canal. */
export function hashId(input) {
  let h = 5381;
  const str = String(input);
  for (let i = 0; i < str.length; i += 1) {
    h = ((h << 5) + h + str.charCodeAt(i)) | 0;
  }
  return (h >>> 0).toString(36);
}

/** Remove sufixos de qualidade para casar nomes (ex.: "SporTV 3 FHD" -> "sportv 3"). */
export function stripQuality(name) {
  return normalizeText(name)
    .replace(/\s*\[h\s*26[45]\]/g, '')
    .replace(/\s*\b(4k|uhd|fhd|full\s*hd|hd|sd|hevc|h265|h264)\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Decodifica entidades XML basics. */
export function decodeXmlEntities(text) {
  if (!text) return '';
  return String(text)
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => safeCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => safeCodePoint(parseInt(dec, 10)))
    .replace(/\u0026lt;/g, '<')
    .replace(/\u0026gt;/g, '>')
    .replace(/\u0026quot;/g, '"')
    .replace(/\u0026apos;/g, "'")
    .replace(/\u0026amp;/g, '&');
}

function safeCodePoint(code) {
  if (!Number.isFinite(code) || code < 0 || code > 0x10ffff) return '';
  try {
    return String.fromCodePoint(code);
  } catch {
    return '';
  }
}

/** Rotulo curto de um grupo ("Series | Netflix" -> "Netflix"). */
export function shortGroupLabel(group) {
  const parts = String(group).split('|').map((part) => part.trim()).filter(Boolean);
  return parts.length ? parts[parts.length - 1] : String(group);
}

/** Deixa o event loop respirar durante operacoes longas de CPU. */
export function tick() {
  // `setImmediate` so' existe no Node. No navegador ele e' `undefined` — e
  // chamar aqui quebraria o parse do EPG justamente no arquivo grande (onde a
  // pauso e' necessaria). O `setTimeout(..., 0)` tem o mesmo efeito la'.
  if (typeof setImmediate === 'function') return new Promise((resolve) => setImmediate(resolve));
  return new Promise((resolve) => setTimeout(resolve, 0));
}
