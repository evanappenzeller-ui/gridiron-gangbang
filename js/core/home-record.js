// Home's own record (Dec 2 2026, Evan's console dashboard): what each profile has pinned, opened and seen on this
// phone, for Home to arrange its games by. Per profile, on this phone, never posted: no board field.
//   gg-home:<profile key, or 'visitor'>:v1 = {v: 1,
//     pins: ['kick', 'keep'],                                  Favorites, in order
//     last: {keep: 1764712345678},                             last opened (ms); 1 = opened, when isn't known (the seed)
//     n: {kick: 14},                                           times opened
//     pl: {kick: {d: '2026-12-02', r: 2, up: ['m_mason']}},    today's baseline place and who was above you (seenPlace)
//     pk: '2026-w12', pkAt: 1764700000000,                     the newest press conference and when this phone first saw it
//     k: {'17-0': {d: '2026-12-02', kind: 'done', st: '14–3 · 3rd of 6', chip: '14–3', gold: 0}},  each tile as it last
//                                                              stood today, for a cold start before its game has loaded
//     tip: 0}                                                  1 = the Favorites tip was hidden
// The profile key is core/realm-active.js profileKey() (m_<member>, u_<app user>, g_<guest>), so a shared phone keeps
// one record a person. A phone that hasn't said who it is has 'visitor'.
// Opens are counted in one place: app.js syncVisibility() calls visit(path) with the screen on top, which covers the
// tiles, deep links, a game's own buttons, the covers (the run, results, battles, raids) and Back. No game's view
// writes here.
// A phone that refuses storage still works: the record lives in memory for the visit. Only pins report a refused write
// (and then change nothing), since a Favorite that's gone next launch was never one.
// Imports only ui.js, data.js and realm-active.js: app.js loads this with the shell.
import * as ui from './ui.js';
import * as data from './data.js';
import {profileKey, guestKeyOf, TEST_RESET} from './realm-active.js';

/** Every game Home shows: the ids of views/games.js GAMES, in its order (a kit check holds the two together). */
export const IDS = ['puzzles', 'dynasty', '17-0', 'drill', 'kick', 'return', 'blitz', 'keep', 'media'];
/** Favorites hold at most this many (every game but the Media Room, Home's own section since Dec 2 2026). */
export const PIN_MAX = 8;
/** A press conference is new for this long after this phone first saw it. */
export const PRESS_NEW_MS = 72 * 3600e3;
const VISIT_GAP = 30 * 60e3; // coming back to a game within this isn't another time played
const DAY_MS = 864e5, N_MAX = 99999, UP_MAX = 20;

/** The key a profile's record is kept under (profile: a profile key; this phone's own when left out). */
export const keyOf = (profile = profileKey()) => `gg-home:${profile || 'visitor'}:v1`;
/** The local day of a moment, as pl and k carry it: '2026-12-02'. */
export function dayOf(now = Date.now()) {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// ---------------------------------------------------------------------------------------------- shape
const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : null);
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const num = x => typeof x === 'number' && Number.isFinite(x);
const str = (x, max) => (typeof x === 'string' ? x.slice(0, max) : '');
const isGame = id => typeof id === 'string' && IDS.includes(id);
// (the Media Room is a section of Home of its own, Dec 2 2026, never a Favorite: a pin of it from before is let go)
const pinnable = id => isGame(id) && id !== 'media';
// A map by game: a null prototype, and only the stored object's own keys that are games (asked for by IDS, never by
// walking what was stored), so a stored 'constructor' or '__proto__' never passes for one (the Blitz review's lesson).
function byGame(v, each) {
  const out = Object.create(null), o = obj(v);
  if (o) IDS.forEach(id => { if (!own(o, id)) return; const x = each(o[id]); if (x !== undefined) out[id] = x; });
  return out;
}
const ups = v => (Array.isArray(v) ? v : []).filter(s => typeof s === 'string' && s && s.length <= 80).slice(0, UP_MAX);
/** A record's shape only (whatever was stored: a sane one, new objects all through). pl and k are today's alone; a
 *  time from more than a day ahead (a clock that was wrong) is dropped. (now, here and below: ms; a Date does too.) */
export function clean(v, now = Date.now()) {
  const o = obj(v) || {}, today = dayOf(now), soon = +now + DAY_MS;
  const pk = typeof o.pk === 'string' && o.pk.length <= 40 ? o.pk : '';
  return {v: 1,
    pins: [...new Set((Array.isArray(o.pins) ? o.pins : []).filter(pinnable))].slice(0, PIN_MAX),
    last: byGame(o.last, t => (num(t) && t > 0 && t <= soon ? t : undefined)),
    n: byGame(o.n, x => (num(x) && x >= 1 ? Math.min(N_MAX, Math.floor(x)) : undefined)),
    pl: byGame(o.pl, p => { p = obj(p); return p && p.d === today && Number.isInteger(p.r) && p.r >= 1 ? {d: today, r: p.r, up: ups(p.up)} : undefined; }),
    // (a first-seen time from the future would keep a press conference new until it was watched: opening the Media
    // Room couldn't clear it)
    pk, pkAt: pk && num(o.pkAt) && o.pkAt >= 0 && o.pkAt <= soon ? o.pkAt : 0,
    k: byGame(o.k, t => { t = obj(t); return t && t.d === today && typeof t.kind === 'string' && t.kind && t.kind.length <= 20
      ? {d: today, kind: t.kind, st: str(t.st, 60), chip: str(t.chip, 60), gold: t.gold ? 1 : 0} : undefined; }),
    tip: o.tip === 1 ? 1 : 0};
}

// ---------------------------------------------------------------------------------------------- a new record's start
// The first read of a profile with no record starts it from what this phone already holds, so nobody's Home begins as
// if they'd never played. It only reads: the one thing written is the home record. (The day stores and the seen flags
// are the phone's, not a profile's, so every profile on a shared phone starts alike; only "most played" order is
// touched, and it puts itself right.)
const SEEN = {keep: 'gg-realm-seen', dynasty: 'gg-dynasty-seen', media: 'gg-media-seen', blitz: 'gg-blitz-seen'};
// (Return Man's is core/score-release.js RETURN_REPLAY.key: tools/home/check-home-record.cjs holds the two together)
const DAY_STORES = {'17-0': 'gg-v3-17', drill: 'gg-v3-drill5', kick: 'gg-v3-kick1', return: 'gg-v3-ret2'};
function seed(now) {
  const profile = profileKey(), n = {}, last = {};
  const json = k => { try { return obj(JSON.parse(ui.lsGet(k) || 'null')); } catch (_) { return null; } };
  const when = t => (num(t) && t > 1 && t <= now + DAY_MS ? t : 0);
  Object.keys(SEEN).forEach(id => { if (ui.lsGet(SEEN[id]) === '1') n[id] = last[id] = 1; });
  Object.keys(DAY_STORES).forEach(id => { const v = json(DAY_STORES[id]); if (v && v.played >= 1) n[id] = v.played; });
  let days = 0; // (a save a puzzle day, the test day's aside)
  try { for (let i = 0; i < localStorage.length; i++) if (/^gg-v3-daily-\d+$/.test(localStorage.key(i) || '')) days++; } catch (_) {}
  if (days) n.puzzles = days;
  const blitz = json(`gg-blitz:${profile || 'visitor'}:v1`); // (core/blitz.js storageKey)
  if (blitz) {
    if (blitz.runs >= 1) n.blitz = blitz.runs;
    const t = Math.max(0, ...Object.values(obj(blitz.days) || {}).map(d => when(d && d.t)));
    if (t) last.blitz = t; else if (n.blitz) last.blitz = 1;
  }
  if (profile) { // (Rivals and Keepfall keep nothing for a phone that hasn't said who it is)
    const dy = json('gg-dy2-' + profile), fr = json('gg-v3-fr1-' + profile);
    if (dy && when(dy.at)) last.dynasty = dy.at;
    if (fr && fr.rs === TEST_RESET && when(fr.at)) last.keep = fr.at; // (this season's realm only)
  }
  const seen = json('gg-media-watch:' + (data.me() || 'visitor')); // (core/media.js watchKey: a member's, else the phone's)
  if (seen) { const t = Math.max(0, ...Object.values(seen).map(w => when(w && w.at))); if (t) last.media = t; }
  Object.keys(last).forEach(id => { if (!n[id]) n[id] = 1; }); // (opened, so at least once)
  return clean({last, n}, now); // (pkAt 0: a press conference that was there before the record is never new)
}

// ---------------------------------------------------------------------------------------------- reading and writing
// One profile's record in memory: raw is the stored string it was read from or written as, cur the record as it now
// stands (they differ only after a refused write). A read finding another string stored (another tab wrote, or the
// profile changed) starts over from storage.
let mem = null;
const subs = new Set();
/** Hears about changes: fn(why) after one of this page's own ('pins', 'visit', 'place', 'presser', 'tiles', 'tip',
 *  'rename') and when another tab writes this profile's record ('storage'). Returns the unsubscribe. */
export function subscribe(fn) { subs.add(fn); return () => { subs.delete(fn); }; }
const emit = why => [...subs].forEach(fn => { try { fn(why); } catch (e) { console.error(e); } });
function load(now) {
  const key = keyOf(), day = dayOf(now), raw = ui.lsGet(key);
  if (mem && mem.key === key && mem.raw === raw) {
    if (mem.day !== day) { mem.rec = clean(mem.rec, now); mem.cur = JSON.stringify(mem.rec); mem.day = day; } // (a new day: yesterday's pl and k go)
    return mem;
  }
  let v = null;
  try { v = obj(JSON.parse(raw || 'null')); } catch (_) { v = null; }
  const rec = v ? clean(v, now) : seed(now), cur = JSON.stringify(rec);
  // (a new record is written at once, so its seed is taken once; what was stored is left till something changes)
  return (mem = {key, raw: !v && ui.lsSet(key, cur) ? cur : raw, rec, cur, day});
}
// Writes the record in memory when it differs from what was last written or tried (so a caller that asks for the same
// thing every refresh neither writes nor tells anyone), and tells the subscribers. A refused write keeps the change in
// memory.
function commit(m, why, now) {
  m.rec = clean(m.rec, now); m.day = dayOf(now);
  const s = JSON.stringify(m.rec);
  if (s === m.cur) return;
  m.cur = s;
  if (s === m.raw || ui.lsSet(m.key, s)) m.raw = s;
  emit(why);
}
/** This profile's record (a copy: change it through the functions here). The first read of a profile without one
 *  starts it from what the phone holds (seed, above) and writes it. Never throws. */
export function read(now = Date.now()) { return clean(load(now).rec, now); }

// ---------------------------------------------------------------------------------------------- opens
/** The game a route belongs to (a canonical path, its query and all), or null: Home, the other tabs. */
export function gameOfPath(path) {
  const p = String(path == null ? '' : path).replace(/^#/, '').split(/[?#]/)[0];
  if (/^\/puzzles\/(daily|results|play\/[^/]+)$/.test(p)) return 'puzzles';
  const m = /^\/puzzles\/(17-0|drill|kick|return|blitz|media)$/.exec(p);
  if (m) return m[1];
  if (/^\/puzzles\/dynasty(\/|$)/.test(p)) return 'dynasty';
  return p === '/puzzles/keep' || /^\/realm\//.test(p) ? 'keep' : null;
}
let lastGame = null, lastKey = '';
/** The screen now on top (app.js syncVisibility): stepping into a game from anywhere else, or as another profile,
 *  stamps when, counts it as played again unless the last time was within half an hour, and takes its "passed you"
 *  baseline off (you've seen the board). Returns the game it counted, or null. */
export function visit(path, now = Date.now()) {
  const id = gameOfPath(path), key = keyOf();
  if (id === lastGame && key === lastKey) return null;
  lastGame = id; lastKey = key;
  if (!id) return null;
  now = +now;
  const m = load(now), r = m.rec, was = r.last[id] || 0;
  r.last[id] = now;
  if (now - was > VISIT_GAP) r.n[id] = (r.n[id] || 0) + 1;
  delete r.pl[id];
  commit(m, 'visit', now);
  return id;
}

// ---------------------------------------------------------------------------------------------- Favorites
// A pin, an unpin or a move counts only once it's written: a refused write puts the pins back and returns false.
function writePins(next, now) {
  const m = load(now), was = m.rec.pins;
  next = clean({pins: next}, now).pins;
  if (next.length === was.length && next.every((id, i) => id === was[i])) return true; // (they already stand so)
  m.rec.pins = next;
  const rec = clean(m.rec, now), s = JSON.stringify(rec);
  if (!ui.lsSet(m.key, s)) { m.rec.pins = was; return false; }
  Object.assign(m, {rec, raw: s, cur: s, day: dayOf(now)});
  emit('pins');
  return true;
}
/** Sets the Favorites to these ids, in this order (unknown ids and repeats dropped, PIN_MAX at most): Undo, and a
 *  drag's new order. True once they stand so on this phone; false (and nothing changed) when it refused the write. */
export function setPins(ids, now = Date.now()) { return Array.isArray(ids) && writePins(ids, now); }
/** Pins a game to the end of Favorites. True once it's there (or already was); false for no game, a full row or a
 *  refused write, and then nothing changed. */
export function pin(id, now = Date.now()) {
  const pins = load(now).rec.pins;
  return pinnable(id) && (pins.includes(id) || (pins.length < PIN_MAX && writePins([...pins, id], now)));
}
/** Takes a game out of Favorites. True once it's out (or wasn't in); false when the write was refused. */
export function unpin(id, now = Date.now()) { return writePins(load(now).rec.pins.filter(x => x !== id), now); }
/** Moves a Favorite one place earlier (by -1) or later (+1); at an end it stays. False when it isn't a Favorite or
 *  the write was refused. */
export function move(id, by, now = Date.now()) {
  const pins = load(now).rec.pins.slice(), i = pins.indexOf(id);
  if (i < 0 || !num(by)) return false;
  const j = Math.max(0, Math.min(pins.length - 1, i + Math.sign(by)));
  pins.splice(j, 0, pins.splice(i, 1)[0]);
  return writePins(pins, now);
}

// ---------------------------------------------------------------------------------------------- "passed you"
/** Your place on a game's board today, as Home now sees it (day: dayOf(now); rank: 1 is first; upKeys: who's above
 *  you, best first). The first sight of the day is the baseline; a better place moves it up; a worse one with someone
 *  above who wasn't then is being passed: {passed, by: [their keys]}. It stands till you open the game (visit), its
 *  page (resetPlace) or a new day. No place (not played) asks nothing. A baseline with UP_MAX or more above you can't
 *  be held whole, so it never says passed. */
export function seenPlace(id, day, rank, upKeys, now = Date.now()) {
  const none = {passed: false, by: []};
  if (!isGame(id) || !Number.isInteger(rank) || rank < 1) return none;
  const m = load(now), up = ups(upKeys), base = m.rec.pl[id];
  day = typeof day === 'string' && /^\d{4}-\d\d-\d\d$/.test(day) ? day : dayOf(now);
  if (!base || base.d !== day || rank < base.r) { m.rec.pl[id] = {d: day, r: rank, up}; commit(m, 'place', now); return none; }
  if (rank === base.r || base.up.length >= UP_MAX) return none;
  const by = up.filter(k => !base.up.includes(k));
  return {passed: by.length > 0, by};
}
/** Takes a game's baseline off: its page was opened, so the next place seen is the new baseline. */
export function resetPlace(id, now = Date.now()) {
  const m = load(now);
  if (isGame(id) && m.rec.pl[id]) { delete m.rec.pl[id]; commit(m, 'place', now); }
}

// ---------------------------------------------------------------------------------------------- the rest
/** Notes the newest press conference (its key) and returns whether it's new to this phone: first seen here less than
 *  PRESS_NEW_MS ago and after the Media Room was last opened. The first one a record ever notes is never new (it was
 *  there before the record: pkAt 0). The caller adds what it knows: not watched (media.watched). */
export function notePresser(key, now = Date.now()) {
  if (typeof key !== 'string' || !key || key.length > 40) return false;
  now = +now;
  const m = load(now), r = m.rec;
  // (a key from an earlier week than the one kept is the list without the server's newest yet, e.g. the seed alone on a
  //  slow launch: nothing new, and what's kept stays, so the real newest isn't stamped new a second time)
  const wk = k => { const x = /^(\d{4})-w(\d{1,2})$/.exec(k); return x ? x[1] * 100 + +x[2] : null; };
  if (r.pk !== key && r.pk && wk(key) != null && wk(r.pk) != null && wk(key) < wk(r.pk)) return false;
  if (r.pk !== key) { r.pkAt = r.pk ? now : 0; r.pk = key; commit(m, 'presser', now); }
  return r.pkAt > 0 && now - r.pkAt < PRESS_NEW_MS && r.pkAt > (r.last.media || 0);
}
/** Keeps how tiles stand today ({id: {kind, st, chip, gold}}; null drops one; games left out stay as kept), for the
 *  next cold start to show before a game's core has answered. */
export function cacheTiles(map, now = Date.now()) {
  const m = load(now), o = obj(map), d = dayOf(now);
  if (!o) return;
  IDS.forEach(id => { if (!own(o, id)) return; if (obj(o[id])) m.rec.k[id] = Object.assign({}, o[id], {d}); else delete m.rec.k[id]; });
  commit(m, 'tiles', now);
}
/** The Favorites tip was hidden: it stays hidden. */
export function hideTip(now = Date.now()) { const m = load(now); m.rec.tip = 1; commit(m, 'tip', now); }

// ---------------------------------------------------------------------------------------------- a renamed guest
// A guest who renames is the same person under a new key (data.js setGuest logs it: RENAMES), so their record follows
// them. The log is read and left: core/blitz-board.js drain() takes it away, and may not load for days (only Blitz
// loads it), so the same lines come round again every launch. Hence two cares. The log is played through in the head
// first and only where a record ends up is written, so a rename and back moves nothing twice. And only a record that
// ends up under the name this phone has now is moved: a phone that went back to an old name some other way (a member
// in between: no line) would lose its record to a stale line at every launch. Any other change of who the phone is
// moves nothing.
function follow() {
  let log;
  try { log = JSON.parse(ui.lsGet(data.RENAMES) || '[]'); } catch (_) { return; }
  const cur = keyOf();
  if (!Array.isArray(log) || !log.length || !cur.startsWith('gg-home:g_')) return;
  const src = new Map(); // home key → the key whose stored record would be there after the renames (null: none)
  const at = k => { if (!src.has(k)) src.set(k, ui.lsGet(k) != null ? k : null); return src.get(k); };
  log.forEach(r => {
    if (!Array.isArray(r) || typeof r[0] !== 'string' || typeof r[1] !== 'string' || !r[0].trim() || !r[1].trim()) return;
    const a = keyOf(guestKeyOf(r[0])), b = keyOf(guestKeyOf(r[1]));
    if (a !== b && at(b) == null && at(a) != null) { src.set(b, at(a)); src.set(a, null); }
  });
  const from = at(cur);
  if (!from || from === cur || !ui.lsSet(cur, ui.lsGet(from))) return; // (copied before the old one goes)
  ui.lsSet(from, null);
  emit('rename');
}
try {
  follow();
  // (app.js imports this with the shell, so this hears 'me' before blitz-board's drain: data.js tells its
  // subscribers in the order they came)
  data.subscribe(type => { if (type === 'me') follow(); });
  addEventListener('storage', e => { if (e.key == null || e.key === keyOf()) emit('storage'); });
} catch (_) {}

/** For the checks: forgets what's in memory (the record read, the game last visited). */
export const __dev = {forget() { mem = null; lastGame = null; lastKey = ''; }};
