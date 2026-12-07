// Keepfall's solo expedition uses fixed garrisons and loaned armies. Only personal bests persist.
// These are independent of your Castle, troops, treasury, daily raid limit, and Chronicle.
import * as F from './realm.js';

const STAGES = [
  {id: 'ash-road', name: 'Ash Road', th: 1, tip: 'Send footmen first to draw cannon fire, then archers behind them.',
    army: {footman: 12, archer: 10}, lot: [['keep', 1, 20, 20], ['cannon', 1, 16, 21], ['mine', 1, 24, 18], ['farm', 1, 25, 23]]},
  {id: 'briar-pass', name: 'Briar Pass', th: 2, tip: 'Approach through the opening or send a second group around the barricades.',
    army: {footman: 18, archer: 14, knight: 4}, lot: [['keep', 2, 20, 20], ['cannon', 2, 19, 16], ['tower', 1, 24, 21], ['farm', 2, 17, 24], ['mine', 2, 24, 16]],
    walls: [[14,17,14,25,1],[14,17,17,17,1],[25,25,29,25,1],[29,20,29,25,1]]},
  {id: 'cinder-crossing', name: 'Cinder Crossing', th: 3, tip: 'Spread out before the trebuchet can land a shot on a packed group.',
    army: {footman: 20, archer: 20, knight: 7}, hero: 1,
    lot: [['keep', 3, 20, 20], ['cannon', 3, 17, 17], ['trebuchet', 1, 26, 22], ['tower', 2, 19, 25], ['mine', 3, 24, 16], ['farm', 3, 14, 23], ['treasury', 2, 24, 26]],
    walls: [[15,14,25,14,1],[15,14,15,19,1],[28,17,28,21,1],[22,30,29,30,1]]},
  {id: 'raven-watch', name: 'Raven Watch', th: 4, tip: 'Use knights as a shield, and keep footmen away from the pitch cauldron.',
    army: {footman: 23, archer: 24, knight: 10, thief: 5}, hero: 2,
    lot: [['keep', 4, 20, 20], ['cannon', 4, 15, 19], ['tower', 3, 18, 25], ['trebuchet', 2, 25, 15], ['ballista', 3, 26, 23],
      ['cauldron', 1, 21, 16], ['mine', 4, 13, 24], ['farm', 4, 25, 27], ['granary', 4, 25, 19]],
    walls: [[12,16,17,16,2],[12,16,12,23,2],[19,29,23,29,2],[30,17,30,27,2]]},
  {id: 'black-banner', name: 'Black Banner Citadel', th: 5, tip: 'Break in from more than one side to keep the defenders from focusing their fire.',
    army: {footman: 28, archer: 30, knight: 14, thief: 7}, hero: 3,
    lot: [['keep', 5, 20, 20], ['cannon', 5, 16, 16], ['tower', 4, 16, 24], ['tower', 3, 25, 16], ['trebuchet', 3, 27, 23],
      ['ballista', 4, 24, 25], ['cauldron', 2, 20, 15], ['mine', 5, 12, 20], ['farm', 5, 27, 28], ['treasury', 5, 16, 20], ['granary', 5, 25, 20]],
    walls: [[14,14,18,14,3],[14,14,14,20,3],[14,24,14,28,3],[14,28,21,28,3],[24,30,26,30,3],[30,14,30,21,3],[26,14,30,14,3]]}
];
const PREFIX = 'expedition-';
const routeOf = id => '/realm/raid/' + PREFIX + id;
const stageOfKey = key => typeof key === 'string' && key.startsWith(PREFIX) ? STAGES.find(s => PREFIX + s.id === key) : undefined;
export const isExpedition = key => typeof key === 'string' && key.startsWith(PREFIX);

export function cleanExpedition(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const {id} of STAGES) {
    const e = Object.hasOwn(raw, id) ? raw[id] : null;
    if (!e || typeof e !== 'object') continue;
    if (!Number.isInteger(e.stars) || !Number.isInteger(e.pct) || e.stars < 0 || e.stars > 3 || e.pct < 0 || e.pct > 100) continue;
    if (e.stars || e.pct) out[id] = {stars: e.stars, pct: e.pct};
  }
  return out;
}

const bestOf = (a, b) => !a || (b && (b.stars > a.stars || (b.stars === a.stars && b.pct > a.pct))) ? b : a;
export function mergeExpedition(a, b) {
  const left = cleanExpedition(a), right = cleanExpedition(b);
  for (const {id} of STAGES) if (right[id]) left[id] = bestOf(left[id], right[id]);
  return left;
}

export function expeditionRows(s) {
  const entries = cleanExpedition(s?.expedition);
  let open = true;
  return STAGES.map(({id, name, th, tip}) => {
    const {stars, pct} = entries[id] || {stars: 0, pct: 0};
    const row = {id, name, th, tip, unlocked: open, stars, pct, route: routeOf(id)};
    open = open && stars > 0;
    return row;
  });
}

export function expeditionTarget(s, key) {
  const d = stageOfKey(key);
  if (!d) return {why: 'That expedition stage doesn’t exist.'};
  if (!expeditionRows(s).find(r => r.id === d.id)?.unlocked) return {why: 'Earn a star on the previous stage first.'};
  const base = {b: [], r: {gold: 0, grain: 0}};
  const put = (t, l, x, y) => {
    if (!F.fits(base, F.KINDS[t].size, x, y)) return;
    base.b.push({i: base.b.length + 1, t, l, x, y, u: 0, c: 0});
  };
  for (const args of d.lot) put(...args);
  for (const [x, y, x1, y1, level] of d.walls || []) {
    for (let a = x; a <= x1; a++) for (let b = y; b <= y1; b++) put('wall', level, a, b);
  }
  return {id: d.id, key, name: d.name, th: d.th, tip: d.tip, base, loot: {by: {}, total: {gold: 0, grain: 0}},
    army: {...d.army}, heroes: d.hero ? {knight: d.hero} : {}};
}

// A completed simulation is the only writer. Track the % from the same run as the best star count.
export function recordExpedition(s, key, {stars, pct}) {
  const d = stageOfKey(key);
  if (!d || !expeditionRows(s).find(r => r.id === d.id)?.unlocked) return false;
  const candidate = cleanExpedition({[d.id]: {stars, pct}})[d.id];
  if (!candidate) return false;
  const existing = cleanExpedition(s.expedition);
  if (bestOf(existing[d.id], candidate) !== candidate) return false;
  s.expedition = {...existing, [d.id]: candidate};
  return true;
}
