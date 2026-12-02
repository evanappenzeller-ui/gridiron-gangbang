// Blitz Breakout's leaderboard (Dec 1 2026, Evan: "Continue with leaderboard, sound and ship"): Today (everyone's run of
// the day: one a day since Dec 2 2026, a daily game; Dec 1-2's days hold the best of as many as you liked) and the Season (everyone's best run since the game's first
// day, core/blitz.js START). Shown in the game (views/blitz.js: the title's and the card's Leaderboard).
// Each profile's day bests ride on the phone's board doc (players/{uid}, core/daily.js) under its own profile key, so a
// phone that changes who it is never posts one person's runs under another's name: bb1: {<profile key>: {<day>: {y
// (yards), c (that run's coins), t (when), b (when that run was boosted: core/blitz.js BOOST, 1 a Head Start, 2 a Second
// Wind; tagged on the rows) with bt (the t it belongs to: the board's write merges, so a later plain post leaves an old b
// behind, and a b whose bt isn't the day's t is no tag)}}}. A profile posts a day when its best beats what its doc has (once the board
// has loaded, after each run and when the app comes back), so a day posts a few times, not every run. An unselected
// phone ('visitor') posts nothing. Across a person's phones, a day's best is the longest (the earliest on a tie).
// The profile's challenge level (core/blitz-challenges.js) rides beside its days, from level 2: bb1.<profile key>.lv =
// {l (the level), t}; the rows show it (the highest across a person's phones). entryOf skips it, so nothing that reads the
// days (and no older build) takes it for one.
// THE RULE (CLAUDE.md): the boards read daily.LB.raw, the board as this phone may see it (everyone: members, app users,
// guests), never LB.all; a profile key is shown by realm-active.js visitWho (a guest's only from a guest's doc).
// Exports: F, entryOf(v), autoPost(), boardState(), boardRows(n, list), seasonRows(list, today), myPlace(n, list),
// todayOf(n) (the day's run here or on the board: one a day).
import * as data from './data.js';
import * as daily from './daily.js';
import * as B from './blitz.js';
import {visitWho, guestKeyOf} from './realm-active.js';

export const F = 'bb1';
const POST_BACK = 7, MAX_YD = 999999;
const docs = () => daily.LB.raw || daily.LB.players || [];
/** A posted day, cleaned ({y, c, t, and b when it was boosted}), or null. */
export function entryOf(v) {
  if (!v || typeof v !== 'object' || !Number.isInteger(v.y) || v.y < 0 || v.y > MAX_YD) return null;
  const e = {y: v.y, c: Number.isInteger(v.c) && v.c >= 0 ? v.c : 0, t: Number(v.t) || 0};
  if (Number.isInteger(v.b) && v.b > 0 && v.b <= 3 && v.bt != null && Number(v.bt) === e.t) e.b = v.b; // (this run's own tag only)
  return e;
}
// Every profile on the board: key -> {key, who, days: {n: the best entry across its docs}}. (A guest who renames moves
// their runs to the new name on their phone and clears the old one off their doc: drain() and autoPost, below.)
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
        if (n === 'lv') { const l = days.lv && days.lv.l; if (Number.isInteger(l) && l >= 1 && l <= 999) p.lv = Math.max(p.lv || 0, l); return; }
        const e = entryOf(days[n]), cur = p.days[n];
        if (e && (!cur || e.y > cur.y || (e.y === cur.y && e.t < cur.t))) p.days[n] = e;
      });
    });
  });
  return m;
}
const rowOf = (p, extra) => Object.assign({key: p.key, name: p.who.name, managerId: p.who.member || null, guest: !!p.who.guest, me: p.key === B.profileKey(), lv: p.lv || 0}, extra);
function ranked(rows) {
  rows.sort((a, b) => b.y - a.y || a.t - b.t || a.name.localeCompare(b.name));
  rows.forEach((r, i) => { r.rank = i && rows[i - 1].y === r.y ? rows[i - 1].rank : i + 1; });
  return rows;
}
/** Day n's board: each person's best run that day, longest first (a tie: whoever ran it first). Rows: {key, name,
 *  managerId, guest, me, lv (their challenge level, 0 when not posted), y, c, t, b (boosted: BOOST bits), rank}. */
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
/** Day n's run for this profile (one a day): this phone's (core/blitz.js dayOf: banked, or under way), else its row on
 *  the board (run on another phone): {played, y, c, live (under way here), elsewhere (the board's)}. */
export function todayOf(n = B.dayNumber()) {
  const d = B.dayOf(n);
  if (d.played) return {...d, elsewhere: false};
  const me = boardState() === 'ready' && B.profileKey() !== 'visitor' ? boardRows(n).find(r => r.me) : null;
  return me ? {played: true, y: me.y, c: me.c, live: false, elsewhere: true} : {...d, elsewhere: false};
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
const sent = new Map(); // profile key + day -> the yards this phone has posted for it (so nothing is ever sent twice); + ':lv' -> the level
/** Posts this profile's day bests its doc doesn't have yet (the last POST_BACK days), and carries over a renamed guest's
 *  old names (their posted days, clearing them off the doc in the same write). Resolves true when it posted. */
export async function autoPost() {
  const LB = daily.LB, key = B.profileKey();
  if (posting || key === 'visitor' || !LB.merge || !LB.ready || LB.off || !LB.uid) return false;
  // (this phone's own doc, to see what it holds: from every doc, not the board as shown, which leaves out the duplicate
  // rows daily.js HIDDEN takes off; a doc not found would be written again after every snapshot)
  const mine = (LB.all || docs()).find(p => p.id === LB.uid), held = (mine && mine[F] && typeof mine[F] === 'object' && mine[F]) || {};
  const posted = (typeof held[key] === 'object' && held[key]) || {};
  const rec = B.load(key), top = B.dayNumber(), out = {};
  Object.keys(rec.days).map(Number).filter(n => n <= top && n > top - POST_BACK).forEach(n => {
    const d = rec.days[n], e = entryOf(posted[n]), had = sent.get(key + ':' + n);
    if ((!e || d.y > e.y) && !(had != null && had >= d.y)) { out[n] = {y: d.y, c: d.c, t: d.t || Date.now()}; if (d.b) Object.assign(out[n], {b: d.b, bt: out[n].t}); }
  });
  // the level, from 2, when it's higher than the doc's (and not sent already)
  const lv = rec.ch.lv, hadLv = posted.lv && Number.isInteger(posted.lv.l) ? posted.lv.l : 0, sentLv = sent.get(key + ':lv') || 0;
  if (lv >= 2 && lv > hadLv && lv > sentLv) out.lv = {l: lv, t: Date.now()};
  // a renamed guest's old names: every day they posted comes over (the season's too), and the old name comes off. Only
  // from a board the server has confirmed (LB.synced): a first snapshot from the cache can be empty (offline, a slow start),
  // and an old name missing from it would be taken as cleared and never come off. Till then the new name posts as usual.
  const moved = LB.synced ? readMoved() : {}, olds = Object.keys(moved).filter(k => k !== key && endOf(moved, k) === key);
  const clear = olds.filter(o => o in held && held[o] !== null);
  clear.forEach(o => {
    if (typeof held[o] !== 'object') return;
    Object.keys(held[o]).forEach(n => {
      const e = entryOf(held[o][n]), p = entryOf(posted[n]), q = out[n];
      if (e && (!p || e.y > p.y) && (!q || e.y > q.y)) out[n] = e.b ? {...e, bt: e.t} : e;
    });
  });
  const done = () => { if (olds.length) { const m = readMoved(); olds.forEach(o => delete m[o]); writeMoved(m); } };
  if (!Object.keys(out).length && !clear.length) { done(); return false; }
  const bb = {};
  if (Object.keys(out).length) bb[key] = out;
  clear.forEach(o => { bb[o] = null; });
  const body = {[F]: bb};
  // (a phone's first post makes its doc: the board's rules want a name and a total)
  if (!mine) Object.assign(body, {nick: (daily.postName() || '').trim().slice(0, 24), g: daily.asGuest(), total: 0});
  posting = true;
  try {
    await LB.merge(body);
    Object.keys(out).forEach(n => sent.set(key + ':' + n, n === 'lv' ? out.lv.l : out[n].y));
    done();
    return true;
  } catch (_) { return false; } finally { posting = false; }
}

// A guest who renames (data.js logs it where it happens: one guest name for another, the same person; a guest's key is
// their name's) has their record on this phone moved to the new name (core/blitz.js moveRecord) whenever this loads, and
// the old name goes in MOVED ({old key: new key}) till autoPost has carried its posted days over to the new name and
// cleared it off their doc (bb1.<old>: null) in the same write. Any other change of who the phone is moves nothing:
// one person's runs never go under another's name.
const MOVED = 'gg-blitz-moved';
function readMoved() { try { const v = JSON.parse(localStorage.getItem(MOVED) || '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch (_) { return {}; } }
function writeMoved(v) { try { if (Object.keys(v).length) localStorage.setItem(MOVED, JSON.stringify(v)); else localStorage.removeItem(MOVED); } catch (_) {} }
// where an old name ended up (renamed again and again: followed to the last)
function endOf(moved, k) { for (let i = 0; i < 20 && moved[k]; i++) k = moved[k]; return k; }
function drain() {
  let log;
  try { log = JSON.parse(localStorage.getItem(data.RENAMES) || '[]'); localStorage.removeItem(data.RENAMES); } catch (_) { return; }
  if (!Array.isArray(log) || !log.length) return;
  const moved = readMoved();
  log.forEach(r => {
    if (!Array.isArray(r) || typeof r[0] !== 'string' || typeof r[1] !== 'string') return;
    const a = guestKeyOf(r[0]), b = guestKeyOf(r[1]);
    if (a === b) return;
    B.moveRecord(a, b);
    moved[a] = b; delete moved[b];
    // (both names post afresh: what this page has sent under either no longer says what their doc holds)
    [...sent.keys()].forEach(k => { if (k.startsWith(a + ':') || k.startsWith(b + ':')) sent.delete(k); });
  });
  writeMoved(moved);
}
try {
  drain();
  B.settleLive(); // (a run left behind when the page went: it counts where it got to; nothing's under way yet in this page)
  data.subscribe(type => { if (type === 'me') { drain(); autoPost(); } });
  daily.subscribe(type => { if (type === 'lb') autoPost(); });
  addEventListener('online', () => autoPost());
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') autoPost(); });
} catch (_) {}
