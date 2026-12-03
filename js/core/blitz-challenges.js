// Blitz Breakout's challenges (Dec 1 2026, Evan: "Add challenges to level up"). Our own: three at a time, each from a
// different family; finishing one earns XP by its tier; XP raises the level (a football title of our own), and each level
// pays coins, some gear, and now and then a uniform or a jet flame only levels unlock (core/blitz-shop.js). Kept per
// profile on the phone (core/blitz.js: gg-blitz-ch:<profile key>:v1), judged when a run is banked (settle), never mid-run.
//   A challenge: run kind (this run only; its p is the best single run) or all kind (a running total from when it was
//   dealt; p is the total), with five tiers of target. What a run counts comes from core/blitz.js tallyOf (a Head Start's
//   yards and coins never count).
//   Dealing: the first three are fixed (drive, grab, dodge at tier 1); after that a slot is dealt from the challenges its
//   level allows, of a family the other two slots don't hold, never the one it just held, picked by a hash of the profile
//   key and the count of deals (state() is a pure function of the stored record and the key: a reload deals the same).
//   A finished slot is dealt again, in place, at the run's bank (never what it held, nor anything else that run
//   finished). One free swap a day.
// Exports: CATALOG, ORDER, FAMILIES, XP, TITLES, need, xpAt, levelOf, titleOf, rewardsOf, tierFor, targetOf, wordOf,
// helpOf, valueOf, state, progress, settle, canSwap, swap, fnv1a, nf.
import * as B from './blitz.js';

export const nf = n => Math.round(n).toLocaleString('en-US');
// f: its family; k: 'run' or 'all'; m: what it reads from tallyOf; min: the lowest level it's dealt at; n: targets by tier;
// full / short: its words ({n}: the target), one: [full, short] when the target is 1; help: a line on what counts
export const CATALOG = {
  drive: {f: 'yards', k: 'run', m: 'yd', min: 1, n: [250, 500, 900, 1500, 2200], full: 'Go {n} yards in one run', short: 'Go {n} yds in a run', help: "A Head Start's yards don't count."},
  haul: {f: 'yards', k: 'all', m: 'yd', min: 1, n: [1000, 2500, 5000, 8000, 12000], full: 'Go {n} yards in all', short: 'Go {n} yds in all', help: "A Head Start's yards don't count."},
  grab: {f: 'coins', k: 'run', m: 'coins', min: 1, n: [30, 60, 100, 150, 220], full: 'Grab {n} coins in one run', short: 'Grab {n} coins in a run', help: "Coins you pick up. Not a Head Start's, nor a level's reward."},
  purse: {f: 'coins', k: 'all', m: 'coins', min: 1, n: [200, 450, 800, 1300, 2000], full: 'Grab {n} coins in all', short: 'Grab {n} coins in all', help: "Coins you pick up. Not a Head Start's, nor a level's reward."},
  sweep: {f: 'coins', k: 'run', m: 'sweep', min: 2, n: [2, 4, 7, 10, 14], full: 'Clear {n} coin patterns in one run', short: 'Clear {n} coin patterns', help: 'Every coin of a pattern, none left behind.'},
  dodge: {f: 'fire', k: 'run', m: 'dodge', min: 1, n: [3, 6, 10, 16, 24], full: 'Dodge {n} flaming footballs in one run', short: 'Dodge {n} footballs in a run', help: "Counts once it's flown past you, not while you're blinking."},
  dodges: {f: 'fire', k: 'all', m: 'dodge', min: 1, n: [12, 25, 45, 70, 100], full: 'Dodge {n} flaming footballs in all', short: 'Dodge {n} footballs in all', help: "Counts once it's flown past you, not while you're blinking."},
  skim: {f: 'chains', k: 'run', m: 'skim', min: 2, n: [2, 4, 7, 10, 14], full: 'Skim past {n} chains in one run', short: 'Skim {n} chains in a run', help: 'Fly within a hand of a chain without touching it.'},
  rides: {f: 'rides', k: 'run', m: 'rides', min: 1, n: [1, 2, 3, 4, 5], full: 'Pick up {n} rides in one run', short: 'Pick up {n} rides in a run', one: ['Pick up a ride in one run', 'Pick up a ride'], help: 'Crates give rides.'},
  wrecks: {f: 'rides', k: 'all', m: 'wrecks', min: 2, n: [1, 3, 5, 8, 12], full: 'Wreck {n} rides in all', short: 'Wreck {n} rides in all', one: ['Wreck a ride', 'Wreck a ride'], help: 'A ride wrecks when it takes a hit for you.'},
  hops: {f: 'rides', k: 'all', m: 'hops', min: 2, n: [8, 15, 25, 40, 60], full: 'Hop {n} times on the ATV or the Muscle Car', short: 'Hop {n} times on a ride', help: 'Tap to hop on the ATV or the Muscle Car.'},
  // (the line only comes from 267 yards on, rarely at first: from level 7, where runs go far enough to meet it)
  lines: {f: 'line', k: 'all', m: 'lines', min: 7, n: [1, 1, 2, 3, 5], full: 'Get past the first-down line {n} times', short: 'Beat the line {n} times', one: ['Get past the first-down line once', 'Beat the line once'], help: 'Every beam of it gone off without touching you or blinking through you. It comes from 267 yards on.'},
  air: {f: 'style', k: 'run', m: 'air', min: 1, n: [75, 150, 250, 400, 600], full: 'Fly {n} yards in one flight without landing', short: 'Fly {n} yds without landing', help: 'On foot, from leaving the turf to landing. A ride or a Second Wind starts it over.'},
  turf: {f: 'style', k: 'run', m: 'turf', min: 2, n: [40, 100, 200, 350, 550], full: 'Run {n} yards on the turf in one run', short: 'Run {n} yds on the turf', help: 'Feet on the turf, not on a ride.'}
};
export const ORDER = Object.keys(CATALOG);
export const FAMILIES = [...new Set(ORDER.map(id => CATALOG[id].f))];
// XP for a finished challenge, by its tier
export const XP = [100, 150, 200, 250, 300];
export const TITLES = ['Walk-On', 'Camp Body', 'Practice Squad', 'Scout Team', 'Special Teams', 'Backup', 'Rotation', 'Starter', 'Playmaker',
  'Captain', 'Pro Bowler', 'All-Pro', 'Game Changer', 'Superstar', 'MVP', 'Champion', 'Repeat Champ', 'Legend', 'Ring of Honor', 'Hall of Famer'];
const LV_MAX = 999;
/** XP from level L to L + 1. */
export const need = L => Math.min(1200, 100 + 100 * L);
/** The XP a level is reached at. */
export function xpAt(L) { let x = 0; for (let i = 1; i < Math.min(L, LV_MAX); i++) x += need(i); return x; }
/** The level an XP total reaches. */
export function levelOf(xp) { let L = 1, at = 0; while (L < LV_MAX && at + need(L) <= xp) { at += need(L); L++; } return L; }
export const titleOf = L => TITLES[Math.min(TITLES.length, Math.max(1, L)) - 1];
// what a level gives besides its coins (Head Starts, Second Winds, a look only levels unlock); from 25, every fifth level
// a Head Start and a Second Wind
const GIFTS = {3: {head: 1}, 5: {item: 'suit:silver'}, 7: {wind: 1}, 9: {head: 2}, 10: {item: 'flame:comet'}, 12: {head: 1, wind: 1},
  15: {item: 'suit:glacier'}, 17: {wind: 2}, 20: {item: 'flame:nova'}};
/** What reaching level L pays: {coins, head, wind, item ('suit:<id>' | 'flame:<id>' | null)}. */
export function rewardsOf(L) {
  const g = GIFTS[L] || (L > 20 && L % 5 === 0 ? {head: 1, wind: 1} : {});
  return {coins: L >= 2 ? Math.min(1000, 100 + 50 * L) : 0, head: g.head || 0, wind: g.wind || 0, item: g.item || null};
}
/** A slot's tier when it's dealt at level L. */
export const tierFor = L => Math.min(5, 1 + Math.floor((Math.max(1, L) - 1) / 3));
export const targetOf = slot => CATALOG[slot.id].n[slot.t - 1];
/** A slot's words (short: rows, the toast; else the Challenges card and what's read out). */
export function wordOf(slot, short = false) {
  const c = CATALOG[slot.id], n = targetOf(slot);
  if (n === 1 && c.one) return c.one[short ? 1 : 0];
  return (short ? c.short : c.full).replace('{n}', nf(n));
}
export const helpOf = slot => CATALOG[slot.id].help;
/** What a run's tally (core/blitz.js tallyOf) gives a challenge. */
export const valueOf = (id, m) => (m && m[CATALOG[id].m]) || 0;
/** A 32-bit FNV-1a hash of a string. */
export function fnv1a(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}
const STARTER = ['drive', 'grab', 'dodge'];
// deals slot i (st is changed): from what its level allows, of a family the other two don't hold, not the one it just held,
// nor (avoid) one just finished in another slot
function deal(st, i, key, avoid = null) {
  const L = st.lv, others = st.a.filter((x, j) => x && j !== i), fams = new Set(others.map(x => CATALOG[x.id].f)), ids = new Set(others.map(x => x.id));
  const ok = id => CATALOG[id].min <= L;
  let cands = ORDER.filter(id => ok(id) && !fams.has(CATALOG[id].f) && id !== st.last[i] && !(avoid && avoid.has(id)));
  if (!cands.length) cands = ORDER.filter(id => ok(id) && !fams.has(CATALOG[id].f) && id !== st.last[i]);
  if (!cands.length) cands = ORDER.filter(id => ok(id) && !fams.has(CATALOG[id].f));
  if (!cands.length) cands = ORDER.filter(id => ok(id) && !ids.has(id));
  const id = cands[fnv1a(`${key}|${st.n}`) % cands.length];
  st.n++;
  st.a[i] = {id, t: tierFor(L), p: 0};
}
/** The challenges as they stand for a profile: a normalized copy of the stored record (core/blitz.js cleanCh) with the
 *  unknown, repeated or same-family slots dropped and every empty slot dealt (in memory: saved with the next bank or
 *  swap). Pure: the same record and key always give the same. */
export function state(ch, key = B.profileKey()) {
  const c = B.cleanCh(ch), fams = new Set(), ids = new Set();
  const st = {v: 1, xp: c.xp, lv: Math.max(c.lv, 1), n: c.n, sw: c.sw, last: c.last.slice(), a: c.a.map(x => {
    const cat = x && Object.hasOwn(CATALOG, x.id) ? CATALOG[x.id] : null; // (own entries only: never 'constructor')
    if (!cat || ids.has(x.id) || fams.has(cat.f)) return null;
    ids.add(x.id); fams.add(cat.f);
    return {id: x.id, t: x.t, p: x.p};
  })};
  if (st.n === 0 && st.xp === 0 && st.a.every(x => !x)) { st.a = STARTER.map(id => ({id, t: 1, p: 0})); return st; }
  for (let i = 0; i < 3; i++) if (!st.a[i]) deal(st, i, key);
  return st;
}
/** Each slot against a run's tally so far: {slot, target, value (this run), total (run kind: this run; all kind: the
 *  total with it), done}. */
export function progress(st, m) {
  return st.a.map(slot => {
    const c = CATALOG[slot.id], target = targetOf(slot), value = valueOf(slot.id, m), total = c.k === 'run' ? value : slot.p + value;
    return {slot, target, value, total, done: total >= target};
  });
}
/** Judges a banked run's challenges on the record about to be saved (core/blitz.js bank's settle): the slots it finished
 *  earn their XP, every level reached pays (coins and gear into next, once: the level paid is kept), and the finished
 *  slots are dealt again at the new level (never judged against this run). next's coins, shop and ch are replaced (the
 *  record they came from is never changed). Returns {done: [{i, id, t, xp, word}], fresh: [slot indexes dealt], start:
 *  [the slots' ids as the run began], xp0, xp, lv0, lv, ups: [{l, title, coins, head, wind, item}]}. */
export function settle(next, run, key = B.profileKey()) {
  const st = state(next.ch, key), m = B.tallyOf(run), start = st.a.map(x => x && x.id), xp0 = st.xp, lv0 = st.lv, done = [];
  st.a.forEach((slot, i) => {
    const c = CATALOG[slot.id], v = valueOf(slot.id, m), total = c.k === 'run' ? v : slot.p + v;
    if (total >= targetOf(slot)) {
      const xp = XP[slot.t - 1];
      st.xp = Math.min(1e7, st.xp + xp);
      done.push({i, id: slot.id, t: slot.t, xp, word: wordOf(slot), short: wordOf(slot, true)});
      st.a[i] = null;
    } else st.a[i] = {...slot, p: c.k === 'run' ? Math.max(slot.p, v) : Math.min(1e7, total)};
  });
  const shop = {...next.shop, own: next.shop.own.slice()}, ups = [];
  let coins = next.coins;
  const to = levelOf(st.xp);
  for (let l = st.lv + 1; l <= to; l++) {
    const r = rewardsOf(l);
    coins += r.coins;
    shop.head = Math.min(B.ITEM_MAX, shop.head + r.head); shop.wind = Math.min(B.ITEM_MAX, shop.wind + r.wind);
    ups.push({l, title: titleOf(l), ...r});
  }
  st.lv = Math.max(st.lv, to);
  // (a finished slot is dealt something else: not what it held, nor anything this run finished)
  const fresh = [], avoid = new Set(done.map(d => d.id));
  done.forEach(d => { st.last[d.i] = d.id; });
  st.a.forEach((slot, i) => { if (!slot) { deal(st, i, key, avoid); fresh.push(i); } });
  next.coins = coins; next.shop = shop; next.ch = st;
  return {done, fresh, start, xp0, xp: st.xp, lv0, lv: st.lv, ups};
}
/** Whether the day's free swap is still there. */
export const canSwap = (ch, day = B.dayNumber()) => B.cleanCh(ch).sw !== day;
/** Swaps slot i for another (the day's one free swap): {ok, rec, why ('used', 'slot', 'storage')}. Saved, or nothing. */
export function swap(i, key = B.profileKey(), at = new Date()) {
  const rec = B.load(key), day = B.dayNumber(at);
  if (!(i >= 0 && i < 3)) return {ok: false, rec, why: 'slot'};
  if (rec.ch.sw === day) return {ok: false, rec, why: 'used'};
  const st = state(rec.ch, key);
  st.last[i] = st.a[i].id; st.a[i] = null;
  deal(st, i, key);
  st.sw = day;
  if (!B.save({...rec, ch: st}, key)) return {ok: false, rec, why: 'storage'};
  return {ok: true, rec: B.load(key), slot: st.a[i]};
}
