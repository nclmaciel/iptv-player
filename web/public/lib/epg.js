/**
 * Parser de EPG no formato XMLTV.
 *
 * O provedor de teste entrega 1.013 canais e ~42 mil programas. Varios
 * elementos <channel> compartilham o mesmo id (variacoes FHD/HD/SD do mesmo
 * canal), e o `id` pode vir vazio. Por isso o indice guarda duas coisas:
 *   - byId:      id do canal -> lista de programas
 *   - idByName:  nome de exibicao normalizado -> id do canal
 * A ligacao com a playlist (que nao tem tvg-id) e feita pelo nome.
 */
import { decodeXmlEntities, normalizeText, stripQuality, tick } from './util.js';

/** Percorre blocos <tag>...</tag> sem montar arvore DOM. */
function forEachBlock(text, tag, callback) {
  const open = `<${tag}`;
  const close = `</${tag}>`;
  let pos = 0;
  for (;;) {
    const start = text.indexOf(open, pos);
    if (start === -1) return;
    const gt = text.indexOf('>', start);
    if (gt === -1) return;
    const end = text.indexOf(close, gt);
    if (end === -1) return;
    callback(text.slice(start, gt + 1), text.slice(gt + 1, end));
    pos = end + close.length;
  }
}

function attr(attrs, name) {
  const re = new RegExp(`${name}\\s*=\\s*"([^"]*)"`, 'i');
  const match = re.exec(attrs);
  return match ? match[1] : '';
}

function tagText(body, tag) {
  const re = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'i');
  const match = re.exec(body);
  if (!match) return '';
  return decodeXmlEntities(match[1].replace(/<[^>]+>/g, '').trim());
}

/** Converte timestamp XMLTV (20261027212500 -0300) em Date. */
export function parseXmltvTime(value) {
  if (!value) return null;
  const raw = String(value).trim();
  const match = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?\s*([+-]\d{4}|Z)?$/.exec(raw);
  if (!match) {
    const fallback = new Date(raw);
    return Number.isNaN(fallback.getTime()) ? null : fallback;
  }
  const [, year, month, day, hour, minute, second, zone] = match;
  const y = +year;
  const mo = +month - 1;
  const d = +day;
  const h = +hour;
  const mi = +minute;
  const s = second ? +second : 0;
  if (!zone) return new Date(y, mo, d, h, mi, s);
  if (zone === 'Z') return new Date(Date.UTC(y, mo, d, h, mi, s));
  const sign = zone[0] === '-' ? -1 : 1;
  const offsetMinutes = sign * (Number(zone.slice(1, 3)) * 60 + Number(zone.slice(3, 5)));
  return new Date(Date.UTC(y, mo, d, h, mi, s) - offsetMinutes * 60000);
}

/** Parseia o XMLTV completo, cedendo o event loop de tempos em tempos. */
export async function parseEpg(text) {
  const byId = new Map();
  const idByName = new Map();
  const idByBaseName = new Map();
  let channelCount = 0;
  let programmeCount = 0;
  let blocks = 0;

  forEachBlock(text, 'channel', (attrs, body) => {
    channelCount += 1;
    const id = attr(attrs, 'id');
    const name = tagText(body, 'display-name');
    if (!name) return;
    const key = normalizeText(name);
    if (id && !idByName.has(key)) idByName.set(key, id);
    const base = stripQuality(name);
    if (id && base && !idByBaseName.has(base)) idByBaseName.set(base, id);
  });

  forEachBlock(text, 'programme', (attrs, body) => {
    blocks += 1;
    const channel = attr(attrs, 'channel');
    if (!channel) return;
    const start = parseXmltvTime(attr(attrs, 'start'));
    if (!start) return;
    const stop = parseXmltvTime(attr(attrs, 'stop'));
    const title = tagText(body, 'title') || 'Sem titulo';
    const desc = tagText(body, 'desc');
    const list = byId.get(channel) || [];
    list.push({ start: start.getTime(), stop: stop ? stop.getTime() : null, title, desc });
    byId.set(channel, list);
    programmeCount += 1;
    if (blocks % 5000 === 0) return true;
    return false;
  });

  for (const list of byId.values()) list.sort((a, b) => a.start - b.start);

  return {
    byId,
    idByName,
    idByBaseName,
    channelCount,
    programmeCount,
    bytes: text.length,
  };
}

/** Descobre o id de EPG de um canal da playlist (por tvg-id ou por nome). */
export function epgIdFor(epg, channel) {
  if (!epg || !channel) return null;
  if (channel.tvgId && epg.byId.has(channel.tvgId)) return channel.tvgId;
  const exact = epg.idByName.get(normalizeText(channel.name));
  if (exact) return exact;
  const base = stripQuality(channel.name);
  if (base) {
    const loose = epg.idByBaseName.get(base);
    if (loose) return loose;
  }
  return null;
}

/** Programa em andamento e o proximo de um canal. */
export function programmesFor(epg, channel, at = Date.now()) {
  const id = epgIdFor(epg, channel);
  if (!id) return { id: null, now: null, next: null, timeline: [] };
  const list = epg.byId.get(id) || [];
  let now = null;
  let next = null;
  // Janela em torno de "agora": 2h para tras, 12h para frente, limitada a 60
  // itens. Sem isso, a linha do tempo so mostraria programas do passado.
  const from = at - 2 * 60 * 60 * 1000;
  const to = at + 12 * 60 * 60 * 1000;
  const timeline = [];
  for (const programme of list) {
    const stop = programme.stop === null ? programme.start + 60_000 : programme.stop;
    if (stop < from) continue;
    if (programme.start > to) break;
    if (programme.start <= at && (programme.stop === null || programme.stop > at)) {
      now = programme;
    } else if (programme.start > at && !next) {
      next = programme;
    }
    timeline.push(programme);
    if (timeline.length >= 60) break;
  }
  return { id, now, next, timeline };
}
