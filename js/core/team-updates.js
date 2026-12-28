// One public file for the whole league. Only the selected manager's roster and
// locally read IDs affect what is displayed. Never send the member ID to a news site.
import * as data from './data.js';
import {lsGet, lsSet} from './ui.js';

const NEWS = new URL('../../data/player-news.json', import.meta.url);
const domains = {ESPN:'espn.com', RotoWire:'rotowire.com'};
let items = [], checkedAt = null, failed = false, nextFetch = 0, pending;
const readCache = new Map();

export function season() {
  const list = data.DATA?.seasons || [];
  return list.find(s => s.inProgress) || list.reduce((a,b) => a && a.year > b.year ? a : b, null);
}
function valid(item) {
  if (!item || !Array.isArray(item.players) || !item.title || typeof item.title !== 'string' ||
      typeof item.id !== 'string' || !item.id || !Number.isFinite(Date.parse(item.at))) return false;
  try {
    const u = new URL(item.url), d = domains[item.source];
    return !!d && u.protocol === 'https:' && !u.username && !u.password &&
      (u.hostname === d || u.hostname.endsWith('.' + d));
  } catch { return false; }
}
export function loadNews({force = false} = {}) {
  if (pending) return pending;
  if (!data.me() || (!force && nextFetch > Date.now())) return Promise.resolve();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 9000);
  pending = fetch(NEWS, {cache:'no-cache', signal:controller.signal})
    .then(res => { if (!res.ok) throw Error('News unavailable'); return res.json(); })
    .then(file => {
      if (!Array.isArray(file.items) || !Number.isFinite(Date.parse(file.checkedAt))) throw Error('Invalid feed');
      items = file.items.filter(valid).sort((a,b) => Date.parse(b.at) - Date.parse(a.at));
      checkedAt = file.checkedAt;
      failed = false;
    })
    .catch(() => { failed = true; })
    .finally(() => {
      clearTimeout(timeout);
      nextFetch = Date.now() + (failed ? 30000 : 150000);
      pending = null;
      window.dispatchEvent(new Event('gg:badge'));
    });
  return pending;
}
function readSet(me) {
  if (!readCache.has(me)) {
    let saved;
    try { saved = JSON.parse(lsGet('gg-news-read:' + me)); } catch {}
    readCache.set(me, new Set(Array.isArray(saved) ? saved : []));
  }
  return readCache.get(me);
}
export function markRead(me, ids) {
  if (!me || me !== data.me()) return;
  const read = readSet(me);
  for (const id of ids) read.add(id);
  while (read.size > 512) read.delete(read.values().next().value);
  lsSet('gg-news-read:' + me, JSON.stringify([...read]));
  window.dispatchEvent(new Event('gg:badge'));
}
export function newsFor(me) {
  const roster = new Set((season()?.rosters?.teams?.[me] || []).map(([name]) => name));
  const read = readSet(me), now = Date.now(), stories = [];
  for (const story of items) {
    const age = now - Date.parse(story.at);
    if (age > 7 * 86400000 || age < -300000) continue;
    const players = story.players.filter(name => roster.has(name));
    if (players.length) stories.push({...story, players, read:read.has(story.id)});
  }
  return {items:stories, checkedAt, error:failed};
}
