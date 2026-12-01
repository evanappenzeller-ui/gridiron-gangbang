// Blitz Breakout's leaderboard (Dec 1 2026, Evan: "Continue with leaderboard, sound and ship"): Today (everyone's best
// run of the day; as many runs as you like, the best counts) and the Season (everyone's best run since the game's first
// day, core/blitz.js START). Shown in the game (views/blitz.js: the title's and the card's Leaderboard).
// Each profile's day bests ride on the phone's board doc (players/{uid}, core/daily.js) under its own profile key, so a
// phone that changes who it is never posts one person's runs under another's name: bb1: {<profile key>: {<day>: {y
// (yards), c (that run's coins), t (when)}}}. A profile posts a day when its best beats what its doc has (once the board
// has loaded, after each run and when the app comes back), so a day posts a few times, not every run. An unselected
// phone ('visitor') posts nothing. Across a person's phones, a day's best is the longest (the earliest on a tie).
// THE RULE (CLAUDE.md): the boards read daily.LB.raw, the board as this phone may see it (everyone: members, app users,
// guests), never LB.all; a profile key is shown by realm-active.js visitWho (a guest's only from a guest's doc).
// Exports: F, entryOf(v), autoPost(), boardState(), boardRows(n, list), seasonRows(list, today), myPlace(n, list).
import * as data from './data.js';
import * as daily from './daily.js';
import * as B from './blitz.js';
import {visitWho} from './realm-active.js';

export const F = 'bb1';
const POST_BACK = 7, MAX_YD = 999999;
const docs = () => daily.LB.raw || daily.LB.players || [];
/** A posted day, cleaned ({y, c, t}), or null. */
export function entryOf(v) {
  if (!v || typeof v !== 'object' || !Number.isInteger(v.y) || v.y < 0 || v.y > MAX_YD) return null;
  return {y: v.y, c: Number.isInteger(v.c) && v.c >= 0 ? v.c : 0, t: Number(v.t) || 0};
}
// Every profile on the board: key -> {key, who, days: {n: the best entry across its docs}}. (A guest who renames moves
// their runs to the new name on their phone and clears the old one off their doc: renamed(), below.)
function profiles(list) {
  const m = new Map();
  list.forEach(doc => {
    const all = doc && doc[F];
    if (!all || typeof all !== 'object') return;
    Object.keys(all).forEach(key => {
      const days = all[key], who = days && typeof days === 'object' ? visitWho(key, doc) : null;
      if (!who) return;
      let p = m.get(key);
      if (!p) m.set(key, p = {key, who, days: {}});
      Object.keys(days).forEach(n => {
        const e = entryOf(days[n]), cur = p.days[n];
        if (e && (!cur || e.y > cur.y || (e.y === cur.y && e.t < cur.t))) p.days[n] = e;
      });
    });
  });
  return m;
}
const rowOf = (p, extra) => Object.assign({key: p.key, name: p.who.name, managerId: p.who.member || null, guest: !!p.who.guest, me: p.key === B.profileKey()}, extra);
function ranked(rows) {
  rows.sort((a, b) => b.y - a.y || a.t - b.t || a.name.localeCompare(b.name));
  rows.forEach((r, i) => { r.rank = i && rows[i - 1].y === r.y ? rows[i - 1].rank : i + 1; });
  return rows;
}
/** Day n's board: each person's best run that day, longest first (a tie: whoever ran it first). Rows: {key, name,
 *  managerId, guest, me, y, c, t, rank}. */
export function boardRows(n = B.dayNumber(), list = docs()) {
  const rows = [];
  profiles(list).forEach(p => { const e = p.days[n]; if (e) rows.push(rowOf(p, e)); });
  return ranked(rows);
}
/** The season's board: each person's best run of any day so far, and the days they've run. Rows as boardRows' plus
 *  played (days) and day (the best's). */
export function seasonRows(list = docs(), today = B.dayNumber()) {
  const rows = [];
  profiles(list).forEach(p => {
    let best = null, day = 0, played = 0;
    Object.keys(p.days).map(Number).filter(n => n >= 1 && n <= today).forEach(n => {
      const e = p.days[n];
      played++;
      if (!best || e.y > best.y || (e.y === best.y && e.t < best.t)) { best = e; day = n; }
    });
    if (best) rows.push(rowOf(p, Object.assign({}, best, {played, day})));
  });
  return ranked(rows);
}
/** Where this profile stands today: {rank, of, y} or null (not on today's board yet). */
export function myPlace(n = B.dayNumber(), list = docs()) {
  const rows = boardRows(n, list), me = rows.find(r => r.me);
  return me ? {rank: me.rank, of: rows.length, y: me.y} : null;
}
/** 'ready', 'loading', 'off' (no board on this phone) or 'wait' (the day's puzzles failed to load, so no board yet). */
export function boardState() {
  const LB = daily.LB;
  if (LB.off || LB.err) return 'off';
  if (daily.status === 'error') return 'wait';
  if (!LB.ready) return 'loading';
  return 'ready';
}

// ---------------------------------------------------------------- posting
let posting = false;
const sent = new Map(); // profile key + day -> the yards this phone has posted for it (so nothing is ever sent twice)
/** Posts this profile's day bests its doc doesn't have yet (the last POST_BACK days). Resolves true when it posted. */
export async function autoPost() {
  const LB = daily.LB, key = B.profileKey();
  if (posting || key === 'visitor' || !LB.merge || !LB.ready || LB.off || !LB.uid) return false;
  // (this phone's own doc, to see what it holds: from every doc, not the board as shown, which leaves out the duplicate
  // rows daily.js HIDDEN takes off; a doc not found would be written again after every snapshot)
  const mine = (LB.all || docs()).find(p => p.id === LB.uid);
  const posted = (mine && mine[F] && typeof mine[F][key] === 'object' && mine[F][key]) || {};
  const rec = B.load(key), top = B.dayNumber(), out = {};
  Object.keys(rec.days).map(Number).filter(n => n <= top && n > top - POST_BACK).forEach(n => {
    const d = rec.days[n], e = entryOf(posted[n]), had = sent.get(key + ':' + n);
    if ((!e || d.y > e.y) && !(had != null && had >= d.y)) out[n] = {y: d.y, c: d.c, t: d.t || Date.now()};
  });
  if (!Object.keys(out).length) return false;
  const body = {[F]: {[key]: out}};
  // (a phone's first post makes its doc: the board's rules want a name and a total)
  if (!mine) Object.assign(body, {nick: (daily.postName() || '').trim().slice(0, 24), g: daily.asGuest(), total: 0});
  posting = true;
  try {
    await LB.merge(body);
    Object.keys(out).forEach(n => sent.set(key + ':' + n, out[n].y));
    return true;
  } catch (_) { return false; } finally { posting = false; }
}
// A guest who renames (the Your player sheet: one guest's name for another, nothing between, so it's the same person; a
// guest key is the name's): their record on this phone moves to the new name (core/blitz.js moveRecord), the old name's
// runs come off their doc, and the new name posts. Any other change of who the phone is moves nothing: one person's runs
// never go under another's name.
let lastKey = '';
function renamed(was, now) {
  if (!B.moveRecord(was, now)) return;
  const LB = daily.LB, mine = LB.uid ? (LB.all || docs()).find(p => p.id === LB.uid) : null;
  if (LB.merge && mine && mine[F] && mine[F][was]) LB.merge({[F]: {[was]: null}}).catch(() => {});
  autoPost();
}
try {
  lastKey = B.profileKey();
  data.subscribe(type => {
    if (type !== 'me') return;
    const was = lastKey, now = B.profileKey();
    lastKey = now;
    if (was !== now && was.startsWith('g_') && now.startsWith('g_')) renamed(was, now);
  });
} catch (_) {}
try {
  daily.subscribe(type => { if (type === 'lb') autoPost(); });
  addEventListener('online', () => autoPost());
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') autoPost(); });
} catch (_) {}
