// Home's own record (Dec 2 2026, the console dashboard), checked in node, no browser: js/core/home-record.js run on the
// real ui.js, data.js and realm-active.js (members from data/league.json; a guest's rename through data.setGuest, as
// the You sheet does it) against a stand-in localStorage (a Map that can refuse a key's writes, or everything, and
// counts its writes). Covers the record's shape (clean), a new record's seed from what the phone holds, the routes that
// count as a game, counting opens, Favorites (and a phone that refuses them), the "passed you" baseline, the
// press-conference rule, the cold-start tiles, subscribers and storage events, and a renamed guest's record following
// them without the rename log being taken (core/blitz-board.js owns that).
// Usage: node tools/home/check-home-record.cjs [--verbose]
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');

const ROOT = path.resolve(__dirname, '../..');
const VERBOSE = process.argv.includes('--verbose');
const src = p => fs.readFileSync(path.join(ROOT, p), 'utf8');

// ---------------------------------------------------------------- localStorage, a stand-in
const store = new Map();
const quota = () => Object.assign(new Error('quota'), {name: 'QuotaExceededError'});
const LS = {
  fail: null,   // (key) => true: setItem throws for it (the phone is full)
  deny: false,  // every access throws (storage turned off)
  sets: 0, removes: 0, wrote: [], // (wrote: the keys set or removed, in order)
  getItem(k) { if (this.deny) throw quota(); return store.has(String(k)) ? store.get(String(k)) : null; },
  setItem(k, v) { k = String(k); if (this.deny || (this.fail && this.fail(k))) throw quota(); this.sets++; this.wrote.push(k); store.set(k, String(v)); },
  removeItem(k) { if (this.deny) throw quota(); this.removes++; this.wrote.push(String(k)); store.delete(String(k)); },
  clear() { store.clear(); },
  key(i) { if (this.deny) throw quota(); return [...store.keys()][i] ?? null; },
  get length() { if (this.deny) throw quota(); return store.size; }
};
globalThis.localStorage = LS;
const snap = () => Object.fromEntries([...store.entries()].sort());
const put = (k, v) => store.set(k, typeof v === 'string' ? v : JSON.stringify(v));
const stored = k => JSON.parse(store.get(k) || 'null');

// ---------------------------------------------------------------- the little of a page ui.js and data.js ask for
const listeners = {};
globalThis.addEventListener = (type, fn) => { (listeners[type] = listeners[type] || []).push(fn); };
globalThis.document = {documentElement: {classList: {toggle() {}, add() {}, remove() {}}}, addEventListener() {}};
globalThis.matchMedia = () => ({matches: false, addEventListener() {}, addListener() {}});
const fire = (type, e) => (listeners[type] || []).forEach(fn => fn(e));
// (data.js fetches the league by a file: URL here)
globalThis.fetch = async () => { const text = src('data/league.json'); return {ok: true, status: 200, text: async () => text, json: async () => JSON.parse(text)}; };

// ---------------------------------------------------------------- a tiny harness: every check runs, failures are listed
const fails = [];
let checks = 0;
const areas = new Set();
async function t(area, name, fn) {
  checks++; areas.add(area);
  try { await fn(); if (VERBOSE) console.log(`ok   ${area}: ${name}`); } catch (e) {
    fails.push(`${area}: ${name}`);
    console.log(`FAIL ${area}: ${name}\n  ${String(e && e.stack || e).split('\n').slice(0, 6).join('\n  ')}`);
  }
}

(async () => {
  const t0 = Date.now();
  const url = p => pathToFileURL(path.join(ROOT, p)).href;
  const DATA = await import(url('js/core/data.js'));
  await DATA.load();
  const RA = await import(url('js/core/realm-active.js'));
  const SR = await import(url('js/core/score-release.js'));
  const H = await import(url('js/core/home-record.js'));
  const PINNABLE = H.IDS.filter(id => id !== 'media'); // (the Media Room is Home's own section, never a Favorite)
  const HSRC = src('js/core/home-record.js');

  // Dec 2 2026, noon (local): every call is given its clock
  const NOW = new Date(2026, 11, 2, 12).getTime(), MIN = 60e3, HOUR = 3600e3, DAY = 864e5;
  const TODAY = '2026-12-02', TOMORROW = '2026-12-03', YESTERDAY = '2026-12-01';
  const gA = RA.guestKeyOf('Alpha'), gB = RA.guestKeyOf('Beta');
  const K = {evan: 'gg-home:m_evan:v1', mason: 'gg-home:m_mason:v1', visitor: 'gg-home:visitor:v1', alpha: `gg-home:${gA}:v1`, beta: `gg-home:${gB}:v1`, dow: 'gg-home:u_ryan-dow:v1'};
  // who the phone is, on an empty phone: a member id, {guest: name} or null (never said). No rename is logged.
  function who(p) {
    LS.fail = null; LS.deny = false;
    DATA.setGuest(null); DATA.setMe(null);
    store.clear();
    if (p && p.guest) DATA.setGuest(p.guest); else if (p) DATA.setMe(p);
    store.delete(DATA.RENAMES);
    H.__dev.forget();
    LS.sets = 0; LS.removes = 0; LS.wrote = [];
  }
  // the same person, without emptying the phone
  function become(p) { DATA.setGuest(null); if (p && p.guest) DATA.setGuest(p.guest); else DATA.setMe(p || null); store.delete(DATA.RENAMES); }
  const heard = () => { const got = []; const off = H.subscribe(why => got.push(why)); return {got, off}; };
  const plain = v => JSON.parse(JSON.stringify(v));
  const EMPTY = {v: 1, pins: [], last: {}, n: {}, pl: {}, pk: '', pkAt: 0, k: {}, tip: 0};

  // =================================================================== 1. Shape
  await t('shape', 'IDS are the ids of GAMES in views/games.js, in its order; the module imports only ui.js, data.js and realm-active.js and reads no board', () => {
    const G = src('js/views/games.js');
    const from = G.indexOf('export const GAMES'), block = G.slice(from, G.indexOf('\n];', from)); // (read, not imported: games.js needs a page)
    const ids = [...block.matchAll(/^\s*\{\s*id:\s*'([^']+)'/gm)].map(m => m[1]);
    assert.ok(ids.length >= 9, `GAMES read (${ids})`);
    assert.deepEqual(H.IDS, ids);
    assert.equal(H.PIN_MAX, H.IDS.length - 1, 'Favorites can hold every game but the Media Room (its own section)');
    const imports = [...HSRC.matchAll(/^import .* from '([^']+)';/gm)].map(m => m[1]).sort();
    assert.deepEqual(imports, ['./data.js', './realm-active.js', './ui.js']);
    assert.equal(/\bimport\(/.test(HSRC), false, 'no lazy imports either');
    const code = HSRC.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    assert.equal(/LB\.all|isOwner|daily\./.test(code), false, 'no boards, no owner gate');
    assert.ok(HSRC.includes(`'${SR.RETURN_REPLAY.key}'`), "Return Man's store is score-release.js RETURN_REPLAY.key");
  });
  await t('shape', 'keyOf: a member, an app user, a guest, a phone that never said (visitor); a key given is used as it is', () => {
    who('evan'); assert.equal(H.keyOf(), K.evan);
    who({guest: 'Ryan Dow'}); assert.equal(H.keyOf(), K.dow);
    who({guest: 'Alpha'}); assert.equal(H.keyOf(), K.alpha); assert.equal(gA, 'g_61_6c_70_68_61');
    who(null); assert.equal(H.keyOf(), K.visitor);
    assert.equal(H.keyOf(''), K.visitor); assert.equal(H.keyOf('m_mason'), K.mason); assert.equal(H.keyOf(gB), K.beta);
    assert.equal(H.dayOf(NOW), TODAY); assert.equal(H.dayOf(new Date(2026, 0, 5, 23, 59).getTime()), '2026-01-05');
  });
  await t('shape', "clean: null-prototype maps of games only; a stored 'constructor', '__proto__', an unknown id or an inherited one never passes", () => {
    const v = JSON.parse(`{"v": 1, "pins": ["kick", "constructor", "__proto__", "nope", "kick", 7, null, "keep"],
      "last": {"__proto__": 5, "constructor": 9, "toString": 3, "kick": ${NOW - 5}, "nope": 3},
      "n": {"__proto__": 5, "constructor": 9, "hasOwnProperty": 2, "drill": 3},
      "pl": {"constructor": {"d": "${TODAY}", "r": 1, "up": []}, "kick": {"d": "${TODAY}", "r": 2, "up": ["m_mason"]}},
      "k": {"__proto__": {"d": "${TODAY}", "kind": "done"}, "17-0": {"d": "${TODAY}", "kind": "done", "st": "14–3 · 3rd of 6", "chip": "14–3", "gold": 0}}}`);
    assert.ok(Object.prototype.hasOwnProperty.call(v.last, '__proto__'), 'the stored map really has its own __proto__');
    const c = H.clean(v, NOW);
    for (const m of ['last', 'n', 'pl', 'k']) assert.equal(Object.getPrototypeOf(c[m]), null, m + ' has no prototype');
    assert.deepEqual(plain(c), {...EMPTY, pins: ['kick', 'keep'], last: {kick: NOW - 5}, n: {drill: 3},
      pl: {kick: {d: TODAY, r: 2, up: ['m_mason']}}, k: {'17-0': {d: TODAY, kind: 'done', st: '14–3 · 3rd of 6', chip: '14–3', gold: 0}}});
    assert.equal(c.last.constructor, undefined); assert.equal(c.n.hasOwnProperty, undefined); assert.equal('constructor' in c.pl, false);
    const inherited = Object.create({kick: 5, drill: 2});
    assert.deepEqual(plain(H.clean({last: inherited, n: inherited}, NOW)), EMPTY, 'own keys only');
    assert.deepEqual(Object.keys(H.clean({n: {media: 1, puzzles: 2, kick: 3}}, NOW).n), ['puzzles', 'kick', 'media'], 'in IDS order whatever was stored');
  });
  await t('shape', 'clean: pins unique, 8 at most, never the Media Room; n whole and capped; a future last, yesterday\'s pl and k, bad places and long strings go', () => {
    const c = H.clean({pins: [...H.IDS, ...H.IDS, 'kick'], tip: 1,
      last: {kick: NOW + DAY, drill: NOW + DAY + 1, keep: 1, blitz: 0, media: -4, return: '5', puzzles: NaN, dynasty: Infinity},
      n: {kick: 1e9, drill: 0, keep: 2.9, blitz: -3, media: '4', return: 99999, puzzles: 100000},
      pl: {kick: {d: YESTERDAY, r: 1, up: []}, drill: {d: TODAY, r: 0, up: []}, keep: {d: TODAY, r: 1.5, up: []}, blitz: {d: TOMORROW, r: 1, up: []},
        return: {d: TODAY, r: 3, up: ['a', 7, '', 'x'.repeat(81), 'y'.repeat(80), ...Array.from({length: 30}, (_, i) => 'k' + i)]}, puzzles: {d: TODAY, r: 2}, media: 'x'},
      pk: '2026-w12', pkAt: NOW - 5,
      k: {kick: {d: YESTERDAY, kind: 'done', st: 'old'}, drill: {d: TODAY, kind: 'done', st: 's'.repeat(90), chip: 'c'.repeat(61), gold: 1},
        keep: {d: TODAY, kind: ''}, blitz: {d: TODAY, kind: 5}, media: {d: TODAY, kind: 'started', st: 9, gold: 'yes'}, return: {d: TODAY}}}, NOW);
    assert.deepEqual(c.pins, PINNABLE); assert.equal(c.pins.length, 8); assert.equal(c.tip, 1);
    assert.deepEqual(plain(c.last), {kick: NOW + DAY, keep: 1}, 'up to a day ahead, no further; 1 is the seed\'s "when isn\'t known"');
    assert.deepEqual(plain(c.n), {return: 99999, puzzles: 99999, kick: 99999, keep: 2});
    assert.deepEqual(Object.keys(c.pl), ['puzzles', 'return']);
    assert.deepEqual(c.pl.puzzles, {d: TODAY, r: 2, up: []});
    assert.equal(c.pl.return.up.length, 20); assert.deepEqual(c.pl.return.up.slice(0, 3), ['a', 'y'.repeat(80), 'k0']);
    assert.deepEqual(plain(c.k), {drill: {d: TODAY, kind: 'done', st: 's'.repeat(60), chip: 'c'.repeat(60), gold: 1}, media: {d: TODAY, kind: 'started', st: '', chip: '', gold: 1}});
    assert.equal(c.pk, '2026-w12'); assert.equal(c.pkAt, NOW - 5);
    // tomorrow, the same record: today's pl and k have become yesterday's
    const next = H.clean(c, NOW + DAY);
    assert.deepEqual(plain(next.pl), {}); assert.deepEqual(plain(next.k), {}); assert.deepEqual(next.pins, PINNABLE); assert.equal(next.pk, '2026-w12');
  });
  await t('shape', 'clean: the press conference key at most 40 characters, its time never negative nor from the future; tip 0 or 1; garbage is an empty record; nothing is shared with what went in', () => {
    assert.deepEqual([H.clean({pk: 'x'.repeat(41), pkAt: 5}, NOW).pk, H.clean({pk: 'x'.repeat(41), pkAt: 5}, NOW).pkAt], ['', 0]);
    assert.equal(H.clean({pk: 'x'.repeat(40), pkAt: 5}, NOW).pkAt, 5);
    assert.equal(H.clean({pk: 'a', pkAt: -1}, NOW).pkAt, 0); assert.equal(H.clean({pk: 'a', pkAt: '7'}, NOW).pkAt, 0);
    assert.equal(H.clean({pk: 'a', pkAt: NOW + 2 * DAY}, NOW).pkAt, 0, 'a clock that was wrong');
    assert.equal(H.clean({pkAt: 9}, NOW).pkAt, 0, 'no key, no time');
    assert.equal(H.clean({pk: 7}, NOW).pk, '');
    for (const tip of [true, 2, '1', null]) assert.equal(H.clean({tip}, NOW).tip, 0);
    for (const junk of [null, undefined, 7, 'x', [], [1, 2], true, {pins: 'kick', last: [5], n: 'x', pl: 5, k: null}]) assert.deepEqual(plain(H.clean(junk, NOW)), EMPTY);
    const into = {pins: ['kick'], pl: {kick: {d: TODAY, r: 1, up: ['a']}}, k: {kick: {d: TODAY, kind: 'new'}}};
    const out = H.clean(into, NOW);
    out.pins.push('keep'); out.pl.kick.up.push('b'); out.k.kick.kind = 'x';
    assert.deepEqual(into, {pins: ['kick'], pl: {kick: {d: TODAY, r: 1, up: ['a']}}, k: {kick: {d: TODAY, kind: 'new'}}});
  });

  // =================================================================== 2. A new record's seed
  const seedPhone = () => {
    for (const k of ['gg-realm-seen', 'gg-dynasty-seen', 'gg-media-seen', 'gg-blitz-seen']) put(k, '1');
    put('gg-v3-17', {days: {}, played: 12, perfect: 1}); put('gg-v3-drill5', {days: {}, played: 9, wins: 4}); put('gg-v3-kick1', {days: {}, played: 14});
    put(SR.RETURN_REPLAY.key, {days: {}, played: 21}); put(SR.RETURN_REPLAY.previousKey, {days: {}, played: 500});
    for (const n of [58, 59, 60, 61, 62]) put('gg-v3-daily-' + n, {});
    put('gg-v3-daily-62-test', {}); put('gg-daily-12', {}); put('gg-v3-daily-x', {});
    put('gg-blitz:m_evan:v1', {best: 900, coins: 40, runs: 37, coinsBest: 12, days: {1: {y: 400, c: 3, t: NOW - 30 * HOUR, r: 30}, 2: {y: 900, c: 9, t: NOW - 3 * HOUR, r: 7}}});
    put('gg-blitz:m_mason:v1', {best: 100, coins: 0, runs: 2, coinsBest: 0, days: {2: {y: 100, c: 0, t: NOW - HOUR, r: 2}}});
    put('gg-blitz:visitor:v1', {best: 50, coins: 0, runs: 4, coinsBest: 0, days: {}});
    put('gg-dy2-m_evan', {v: 3, rs: 'gridiron-hub-v3', at: NOW - 2 * DAY}); put('gg-dy2-m_mason', {v: 3, at: NOW - 9 * DAY});
    put('gg-v3-fr1-m_evan', {v: 2, rs: RA.TEST_RESET, at: NOW - 5 * HOUR, b: []}); put('gg-v3-fr1-m_mason', {v: 2, rs: 'an-older-season', at: NOW - HOUR, b: []});
    put('gg-media-watch:evan', {'press:2026-w8': {t: 0, d: 90, at: NOW - 6 * DAY, done: true}, 'meal:mitch': {t: 30, d: 80, at: NOW - 4 * DAY, done: false}});
    put('gg-media-watch:visitor', {'press:2026-w8': {t: 12, d: 90, at: NOW - 20 * DAY, done: false}});
  };
  await t('seed', 'a profile with no record starts from the seen flags, the four day stores, the daily keys, Blitz\'s runs and days, Rivals, this season\'s realm and the watch list; pkAt 0; only the home record is written', () => {
    who('evan'); seedPhone();
    const before = snap(); LS.sets = 0; LS.removes = 0;
    const rec = H.read(NOW);
    assert.deepEqual(plain(rec), {...EMPTY,
      last: {dynasty: NOW - 2 * DAY, blitz: NOW - 3 * HOUR, keep: NOW - 5 * HOUR, media: NOW - 4 * DAY},
      n: {puzzles: 5, dynasty: 1, '17-0': 12, drill: 9, kick: 14, return: 21, blitz: 37, keep: 1, media: 1}});
    assert.equal(rec.pk, ''); assert.equal(rec.pkAt, 0);
    const after = snap();
    assert.deepEqual(Object.keys(after).filter(k => after[k] !== before[k]), [K.evan], 'nothing but the home record is written');
    assert.deepEqual(Object.keys(before).filter(k => !(k in after)), []); assert.equal(LS.removes, 0); assert.equal(LS.sets, 1);
    assert.deepEqual(stored(K.evan), plain(rec));
    // the seed is taken once: what the phone holds moves on, the record doesn't
    put('gg-v3-kick1', {days: {}, played: 99}); put('gg-blitz:m_evan:v1', {runs: 500, days: {}});
    H.__dev.forget();
    assert.equal(H.read(NOW).n.kick, 14); assert.equal(H.read(NOW).n.blitz, 37); assert.equal(LS.sets, 1, 'and not written again');
  });
  await t('seed', 'the profile\'s own saves: Mason\'s Blitz, no realm from an older season, the phone\'s watch list for a non-member; a visitor; a guest', () => {
    who('mason'); seedPhone();
    assert.deepEqual(plain(H.read(NOW)), {...EMPTY, last: {dynasty: NOW - 9 * DAY, blitz: NOW - HOUR, keep: 1, media: 1},
      n: {puzzles: 5, dynasty: 1, '17-0': 12, drill: 9, kick: 14, return: 21, blitz: 2, keep: 1, media: 1}}, 'Mason (no watch list of his own: the seen flag\'s 1; the old season\'s realm: the flag\'s 1)');
    who(null); seedPhone();
    assert.deepEqual(plain(H.read(NOW)), {...EMPTY, last: {dynasty: 1, blitz: 1, keep: 1, media: NOW - 20 * DAY},
      n: {puzzles: 5, dynasty: 1, '17-0': 12, drill: 9, kick: 14, return: 21, blitz: 4, keep: 1, media: 1}}, 'a phone that never said');
    assert.ok(store.has(K.visitor));
    who({guest: 'Alpha'}); seedPhone(); put(`gg-blitz:${gA}:v1`, {runs: 3, days: {2: {y: 10, c: 0, t: NOW - 2 * MIN, r: 3}}}); put('gg-dy2-' + gA, {at: NOW - MIN});
    const g = H.read(NOW);
    assert.deepEqual([g.n.blitz, g.last.blitz, g.last.dynasty, g.last.media], [3, NOW - 2 * MIN, NOW - MIN, NOW - 20 * DAY]);
    assert.ok(store.has(K.alpha));
  });
  await t('seed', 'an empty phone seeds an empty record; a bare flag is 1 and 1; times from the future and broken saves count for nothing; a record that is there is never seeded over; a broken one is', () => {
    who('evan');
    assert.deepEqual(plain(H.read(NOW)), EMPTY); assert.deepEqual(stored(K.evan), EMPTY);
    who('evan'); put('gg-blitz-seen', '1'); put('gg-realm-seen', '0');
    assert.deepEqual(plain(H.read(NOW)), {...EMPTY, last: {blitz: 1}, n: {blitz: 1}});
    who('evan');
    put('gg-blitz:m_evan:v1', {runs: 6, days: {1: {t: NOW + 3 * DAY}, 2: {t: 'x'}, 3: null}}); put('gg-dy2-m_evan', '{broken'); put('gg-v3-17', 'null'); put('gg-v3-kick1', {played: 'many'});
    put('gg-v3-fr1-m_evan', {rs: RA.TEST_RESET, at: NOW + 9 * DAY}); put('gg-media-watch:evan', [1, 2]); put('gg-v3-drill5', {played: 2.7});
    assert.deepEqual(plain(H.read(NOW)), {...EMPTY, last: {blitz: 1}, n: {drill: 2, blitz: 6}});
    who('evan'); seedPhone(); put(K.evan, {v: 1, pins: ['keep']});
    assert.deepEqual(plain(H.read(NOW)), {...EMPTY, pins: ['keep']}, 'a record that is there is read as it is');
    assert.equal(LS.sets, 0, 'and not rewritten for being read');
    who('evan'); put('gg-media-seen', '1'); put(K.evan, '{"pins": ["kick"');
    assert.deepEqual(plain(H.read(NOW)), {...EMPTY, last: {media: 1}, n: {media: 1}}, 'a record that can\'t be read starts over');
    assert.deepEqual(stored(K.evan), {...EMPTY, last: {media: 1}, n: {media: 1}});
  });

  // =================================================================== 3. Routes
  await t('routes', 'gameOfPath: the table (queries and all), and everything else is no game', () => {
    const table = {
      '/puzzles/daily': 'puzzles', '/puzzles/results': 'puzzles', '/puzzles/play/college': 'puzzles', '/puzzles/play/bonus': 'puzzles',
      '/puzzles/17-0': '17-0', '/puzzles/drill': 'drill', '/puzzles/kick': 'kick', '/puzzles/return': 'return', '/puzzles/blitz': 'blitz', '/puzzles/media': 'media',
      '/puzzles/media?v=press%3A2026-w12': 'media', '#/puzzles/blitz': 'blitz',
      '/puzzles/dynasty': 'dynasty', '/puzzles/dynasty/battle/b1234abcd': 'dynasty', '/puzzles/dynasty/battle/tutorial': 'dynasty', '/puzzles/dynasty?tab=packs': 'dynasty',
      '/puzzles/keep': 'keep', '/realm/raid/c3': 'keep', '/realm/scout/p%3Am_mason': 'keep', '/realm/visit/m_mason': 'keep', '/realm/replay/r1': 'keep',
      '/puzzles': null, '/puzzles?x=1': null, '/': null, '': null, '/pickem': null, '/matchup': null, '/league/standings': null, '/live/game/nfl/401': null, '/lay': null,
      '/puzzles/play': null, '/puzzles/play/college/extra': null, '/puzzles/dynastyx': null, '/puzzles/kick/extra': null, '/puzzles/keep/x': null, '/realm': null,
      '/puzzles/constructor': null, '/puzzles/__proto__': null, '/press': null
    };
    for (const [p, id] of Object.entries(table)) assert.equal(H.gameOfPath(p), id, p);
    for (const p of [null, undefined, 7, {}]) assert.equal(H.gameOfPath(p), null);
    assert.ok(Object.values(table).filter(Boolean).every(id => H.IDS.includes(id)));
    assert.deepEqual([...new Set(Object.values(table).filter(Boolean))].sort(), [...H.IDS].sort(), 'every game has a way in');
  });

  // =================================================================== 4. Opens
  await t('visit', 'counts once per entry: the game\'s own screens and covers are one open, the same path again is none, and nothing is written for Home or the tabs', () => {
    who('evan'); H.read(NOW); LS.sets = 0;
    assert.equal(H.visit('/puzzles', NOW), null); assert.equal(H.visit('/pickem', NOW), null); assert.equal(H.visit(undefined, NOW), null); assert.equal(H.visit(null, NOW), null);
    assert.equal(LS.sets, 0);
    assert.equal(H.visit('/puzzles/daily', NOW + 1000), 'puzzles');
    assert.equal(H.visit('/puzzles/play/college', NOW + 2000), null, 'the run is the same game');
    assert.equal(H.visit('/puzzles/results', NOW + 3000), null); assert.equal(H.visit('/puzzles/daily', NOW + 4000), null);
    assert.deepEqual(plain(H.read(NOW + 4000)), {...EMPTY, last: {puzzles: NOW + 1000}, n: {puzzles: 1}});
    assert.equal(LS.sets, 1);
    assert.equal(H.visit('/puzzles/keep', NOW + 5000), 'keep', 'straight from one game into another');
    assert.equal(H.visit('/realm/raid/c3', NOW + 6000), null); assert.equal(H.visit('/puzzles/keep', NOW + 7000), null);
    assert.equal(H.visit('/puzzles/dynasty', NOW + 8000), 'dynasty'); assert.equal(H.visit('/puzzles/dynasty/battle/b1234abcd', NOW + 9000), null);
    assert.deepEqual(plain(H.read(NOW + 9000)).n, {puzzles: 1, dynasty: 1, keep: 1});
    assert.deepEqual(stored(K.evan).last, {puzzles: NOW + 1000, dynasty: NOW + 8000, keep: NOW + 5000});
    // what read() hands out is a copy: scribbling on it changes nothing
    const mine = H.read(NOW + 9000);
    mine.pins.push('kick'); mine.n.keep = 50; delete mine.last.puzzles; mine.tip = 1;
    assert.deepEqual(plain(H.read(NOW + 9000)), {...EMPTY, last: {puzzles: NOW + 1000, dynasty: NOW + 8000, keep: NOW + 5000}, n: {puzzles: 1, dynasty: 1, keep: 1}});
    assert.notEqual(H.read(NOW), H.read(NOW));
  });
  await t('visit', 'coming back within 30 minutes stamps the time but is not another time played; after that it is; a seeded "when isn\'t known" counts', () => {
    who('evan'); put('gg-blitz-seen', '1');
    assert.equal(H.visit('/puzzles/kick', NOW), 'kick');
    H.visit('/puzzles', NOW + MIN);
    assert.equal(H.visit('/puzzles/kick', NOW + 29 * MIN), 'kick');
    assert.deepEqual([H.read(NOW + 29 * MIN).last.kick, H.read(NOW + 29 * MIN).n.kick], [NOW + 29 * MIN, 1], 'stamped, not counted');
    H.visit('/matchup', NOW + 30 * MIN);
    assert.equal(H.visit('/puzzles/kick', NOW + 59 * MIN), 'kick'); assert.equal(H.read(NOW + 59 * MIN).n.kick, 1, '30 minutes exactly since the last stamp: not yet');
    H.visit('/puzzles', NOW + 60 * MIN);
    assert.equal(H.visit('/puzzles/kick', NOW + 59 * MIN + 30 * MIN + 1), 'kick'); assert.equal(H.read(NOW + 2 * HOUR).n.kick, 2);
    assert.deepEqual([H.read(NOW).last.blitz, H.read(NOW).n.blitz], [1, 1], 'seeded from the seen flag');
    H.visit('/puzzles/blitz', NOW + 2 * HOUR);
    assert.deepEqual([H.read(NOW + 2 * HOUR).last.blitz, H.read(NOW + 2 * HOUR).n.blitz], [NOW + 2 * HOUR, 2]);
    // a clock given as a Date is the same clock
    H.visit('/puzzles', NOW + 2 * HOUR);
    assert.equal(H.visit('/puzzles/media', new Date(NOW + 3 * HOUR)), 'media');
    assert.equal(H.notePresser('2026-w11', new Date(NOW + 3 * HOUR)), false); assert.equal(H.notePresser('2026-w12', new Date(NOW + 4 * HOUR)), true);
    const d = H.read(new Date(NOW + 4 * HOUR));
    assert.deepEqual([d.last.media, d.n.media, d.pkAt, d.last.kick > 0], [NOW + 3 * HOUR, 1, NOW + 4 * HOUR, true]);
    assert.deepEqual(plain(H.clean(d, new Date(NOW + 4 * HOUR))), plain(d));
  });
  await t('visit', 'opening a game takes its "passed you" baseline off, and only its own; the open is the profile\'s who is on the phone now', () => {
    who('evan');
    H.seenPlace('kick', TODAY, 2, ['m_mason'], NOW); H.seenPlace('drill', TODAY, 1, [], NOW);
    assert.deepEqual(Object.keys(H.read(NOW).pl), ['drill', 'kick']);
    H.visit('/puzzles/kick', NOW + 1000);
    assert.deepEqual(Object.keys(H.read(NOW + 1000).pl), ['drill']);
    // Mason takes the phone while Kick It is open: the next look at the screen is his open
    become('mason');
    assert.equal(H.visit('/puzzles/kick', NOW + 2000), 'kick');
    assert.deepEqual(plain(H.read(NOW + 2000)), {...EMPTY, last: {kick: NOW + 2000}, n: {kick: 1}});
    assert.deepEqual(stored(K.evan).n, {kick: 1}); assert.deepEqual(stored(K.evan).last, {kick: NOW + 1000});
    assert.equal(H.visit('/puzzles/kick', NOW + 3000), null);
  });

  // =================================================================== 5. Favorites
  await t('pins', 'pin, unpin, move and setPins: the order kept, 8 at most (never the Media Room), unknown ids refused, each written and told once', () => {
    who('evan'); H.read(NOW); LS.sets = 0;
    const h = heard();
    assert.equal(H.pin('kick', NOW), true); assert.equal(H.pin('keep', NOW), true); assert.equal(H.pin('blitz', NOW), true);
    assert.deepEqual(H.read(NOW).pins, ['kick', 'keep', 'blitz']); assert.deepEqual(stored(K.evan).pins, ['kick', 'keep', 'blitz']);
    assert.equal(LS.sets, 3); assert.deepEqual(h.got, ['pins', 'pins', 'pins']);
    assert.equal(H.pin('kick', NOW), true, 'already there: as asked'); assert.equal(LS.sets, 3); assert.equal(h.got.length, 3);
    for (const bad of ['nope', 'constructor', '__proto__', '', null, undefined, 7]) assert.equal(H.pin(bad, NOW), false, String(bad));
    assert.equal(H.move('blitz', -1, NOW), true); assert.deepEqual(H.read(NOW).pins, ['kick', 'blitz', 'keep']);
    assert.equal(H.move('kick', 1, NOW), true); assert.deepEqual(H.read(NOW).pins, ['blitz', 'kick', 'keep']);
    assert.equal(H.move('blitz', -1, NOW), true, 'at the front it stays'); assert.equal(H.move('keep', 1, NOW), true, 'at the end it stays');
    assert.deepEqual(H.read(NOW).pins, ['blitz', 'kick', 'keep']); assert.equal(LS.sets, 5);
    assert.equal(H.move('drill', 1, NOW), false, 'not a Favorite'); assert.equal(H.move('kick', NaN, NOW), false); assert.equal(H.move('kick', 'x', NOW), false);
    assert.equal(H.unpin('kick', NOW), true); assert.deepEqual(H.read(NOW).pins, ['blitz', 'keep']);
    assert.equal(H.unpin('kick', NOW), true, 'already out'); assert.equal(H.unpin('nope', NOW), true); assert.equal(LS.sets, 6);
    assert.equal(H.setPins(['keep', 'nope', 'keep', 'constructor', 'kick', 'blitz'], NOW), true); assert.deepEqual(H.read(NOW).pins, ['keep', 'kick', 'blitz']);
    assert.equal(H.setPins(['keep', 'kick', 'blitz'], NOW), true); assert.equal(LS.sets, 7, 'the same pins again are not written');
    assert.equal(H.setPins('kick', NOW), false); assert.equal(H.setPins(null, NOW), false); assert.deepEqual(H.read(NOW).pins, ['keep', 'kick', 'blitz']);
    assert.equal(H.setPins([...H.IDS].reverse(), NOW), true); assert.equal(H.read(NOW).pins.length, 8);
    assert.ok(!H.read(NOW).pins.includes('media'), 'never the Media Room');
    assert.equal(H.setPins([], NOW), true, 'Undo back to none'); assert.deepEqual(stored(K.evan).pins, []);
    for (const id of H.IDS) assert.equal(H.pin(id, NOW), id !== 'media', id);
    assert.deepEqual(H.read(NOW).pins, PINNABLE);
    assert.equal(h.got.every(w => w === 'pins'), true); h.off();
    // Favorites are a profile's: Mason has none
    become('mason'); assert.deepEqual(H.read(NOW).pins, []); assert.equal(H.pin('drill', NOW), true);
    become('evan'); assert.deepEqual(H.read(NOW).pins, PINNABLE); assert.deepEqual(stored(K.mason).pins, ['drill']);
  });
  await t('pins', 'a phone that refuses the write: pin, unpin, move and setPins return false, nothing changes (memory, storage, nobody told), and they work again once it takes writes', () => {
    who('evan'); H.setPins(['kick', 'keep'], NOW);
    const was = store.get(K.evan), h = heard();
    LS.fail = k => k === K.evan; LS.sets = 0;
    assert.equal(H.pin('blitz', NOW), false); assert.equal(H.unpin('kick', NOW), false); assert.equal(H.move('keep', -1, NOW), false);
    assert.equal(H.setPins(['drill'], NOW), false); assert.equal(H.setPins([], NOW), false);
    assert.deepEqual(H.read(NOW).pins, ['kick', 'keep']); assert.equal(store.get(K.evan), was); assert.equal(LS.sets, 0); assert.deepEqual(h.got, []);
    assert.equal(H.pin('kick', NOW), true, 'what already stands needs no write'); assert.equal(H.unpin('drill', NOW), true);
    LS.fail = null;
    assert.equal(H.pin('blitz', NOW), true); assert.deepEqual(stored(K.evan).pins, ['kick', 'keep', 'blitz']); assert.deepEqual(h.got, ['pins']);
    h.off();
  });
  await t('pins', 'storage turned off altogether: the record lives in memory (opens, the tip, the baseline, the tiles), only Favorites say no, and nothing throws', () => {
    who('evan'); LS.deny = true; H.__dev.forget();
    assert.deepEqual(plain(H.read(NOW)), EMPTY);
    assert.equal(H.pin('kick', NOW), false); assert.equal(H.setPins(['kick'], NOW), false); assert.deepEqual(H.read(NOW).pins, []);
    assert.equal(H.visit('/puzzles/kick', NOW), 'kick'); H.hideTip(NOW);
    H.cacheTiles({kick: {kind: 'done', st: '7 made', chip: '7', gold: 0}}, NOW);
    assert.deepEqual(H.seenPlace('drill', TODAY, 2, ['a'], NOW), {passed: false, by: []});
    assert.deepEqual(H.seenPlace('drill', TODAY, 3, ['a', 'b'], NOW), {passed: true, by: ['b']}, 'the baseline held in memory');
    assert.equal(H.notePresser('2026-w12', NOW), false);
    assert.deepEqual(plain(H.read(NOW)), {...EMPTY, last: {kick: NOW}, n: {kick: 1}, pl: {drill: {d: TODAY, r: 2, up: ['a']}}, pk: '2026-w12',
      k: {kick: {d: TODAY, kind: 'done', st: '7 made', chip: '7', gold: 0}}, tip: 1});
    assert.equal(store.has(K.evan), false, 'nothing of it reached storage');
    // a full phone (reads work, the write doesn't): the same, and the next write that's taken carries it all
    who('evan'); H.setPins(['keep'], NOW); LS.fail = k => k === K.evan;
    H.visit('/puzzles/blitz', NOW); H.hideTip(NOW);
    assert.deepEqual([H.read(NOW).n.blitz, H.read(NOW).tip, stored(K.evan).tip, stored(K.evan).n.blitz], [1, 1, 0, undefined]);
    LS.fail = null;
    assert.equal(H.pin('kick', NOW), true);
    assert.deepEqual(stored(K.evan), {...EMPTY, pins: ['keep', 'kick'], last: {blitz: NOW}, n: {blitz: 1}, tip: 1});
  });

  // =================================================================== 6. "Passed you"
  await t('place', 'the first sight is the baseline; the same place, or a worse one with nobody new above, is not being passed; a worse one with someone new is, by them', () => {
    who('evan'); H.read(NOW); LS.sets = 0;
    assert.deepEqual(H.seenPlace('kick', TODAY, 2, ['m_mason'], NOW), {passed: false, by: []});
    assert.deepEqual(stored(K.evan).pl, {kick: {d: TODAY, r: 2, up: ['m_mason']}}); assert.equal(LS.sets, 1);
    assert.deepEqual(H.seenPlace('kick', TODAY, 2, ['m_mason'], NOW), {passed: false, by: []});
    assert.deepEqual(H.seenPlace('kick', TODAY, 3, ['m_mason', 'm_mason'], NOW), {passed: false, by: []}, 'a worse number, nobody new');
    assert.deepEqual(H.seenPlace('kick', TODAY, 3, ['u_ryan-stewart', 'm_mason'], NOW), {passed: true, by: ['u_ryan-stewart']});
    assert.deepEqual(H.seenPlace('kick', TODAY, 4, ['u_ryan-stewart', 'm_mason', 'm_ben'], NOW), {passed: true, by: ['u_ryan-stewart', 'm_ben']});
    assert.deepEqual(stored(K.evan).pl, {kick: {d: TODAY, r: 2, up: ['m_mason']}}, 'the baseline stands while passed');
    assert.deepEqual(H.seenPlace('kick', TODAY, 2, ['m_ben'], NOW), {passed: false, by: []}, 'someone else above at the same place: your place is no worse');
    assert.equal(LS.sets, 1, 'asking again writes nothing');
    // no place (not played), no game, a bad rank: nothing asked, nothing kept
    for (const [id, r] of [['drill', 0], ['drill', null], ['drill', 1.5], ['drill', undefined], ['nope', 1], ['constructor', 1]]) assert.deepEqual(H.seenPlace(id, TODAY, r, [], NOW), {passed: false, by: []});
    assert.deepEqual(Object.keys(H.read(NOW).pl), ['kick']);
  });
  await t('place', 'moving up moves the baseline; opening the game (visit) or its page (resetPlace) clears it; a new day starts over', () => {
    who('evan');
    H.seenPlace('kick', TODAY, 3, ['a', 'b'], NOW);
    assert.deepEqual(H.seenPlace('kick', TODAY, 2, ['a'], NOW), {passed: false, by: []}, 'moved up');
    assert.deepEqual(H.read(NOW).pl.kick, {d: TODAY, r: 2, up: ['a']});
    assert.deepEqual(H.seenPlace('kick', TODAY, 3, ['a', 'b'], NOW), {passed: true, by: ['b']}, 'b is back above: passed, against the better place');
    H.visit('/puzzles/kick', NOW + 1000);
    assert.equal(H.read(NOW + 1000).pl.kick, undefined);
    assert.deepEqual(H.seenPlace('kick', TODAY, 3, ['a', 'b'], NOW + 2000), {passed: false, by: []}, 'seen: the new baseline');
    assert.deepEqual(H.seenPlace('kick', TODAY, 4, ['a', 'b', 'c'], NOW + 3000), {passed: true, by: ['c']});
    const h = heard();
    H.resetPlace('kick', NOW + 4000); assert.equal(H.read(NOW + 4000).pl.kick, undefined); assert.deepEqual(h.got, ['place']);
    H.resetPlace('kick', NOW + 4000); H.resetPlace('nope', NOW + 4000); assert.deepEqual(h.got, ['place'], 'nothing to clear, nothing said'); h.off();
    assert.deepEqual(H.seenPlace('kick', TODAY, 4, ['a', 'b', 'c'], NOW + 5000), {passed: false, by: []});
    // tomorrow: yesterday's baseline is gone from the record, and the day's first sight is the baseline
    assert.deepEqual(plain(H.read(NOW + DAY).pl), {});
    assert.deepEqual(H.seenPlace('kick', TOMORROW, 6, ['a', 'b', 'c', 'd', 'e'], NOW + DAY), {passed: false, by: []});
    assert.deepEqual(H.read(NOW + DAY).pl.kick, {d: TOMORROW, r: 6, up: ['a', 'b', 'c', 'd', 'e']});
    // a day that isn't one is today
    who('evan'); H.seenPlace('drill', 'Dec 2', 1, [], NOW); assert.equal(H.read(NOW).pl.drill.d, TODAY);
  });
  await t('place', '20 or more above can\'t be held whole, so it never says passed', () => {
    who('evan');
    const many = Array.from({length: 25}, (_, i) => 'k' + i);
    H.seenPlace('return', TODAY, 26, many, NOW);
    assert.equal(H.read(NOW).pl.return.up.length, 20);
    assert.deepEqual(H.seenPlace('return', TODAY, 27, [...many, 'new'], NOW), {passed: false, by: []});
    assert.deepEqual(H.seenPlace('return', TODAY, 27, ['new', ...many], NOW), {passed: false, by: []}, 'whoever leads now may have been one of the five not held');
    H.seenPlace('kick', TODAY, 20, many.slice(0, 19), NOW);
    assert.deepEqual(H.seenPlace('kick', TODAY, 21, [...many.slice(0, 19), 'new'], NOW), {passed: true, by: ['new']}, '19 above is held whole');
  });

  // =================================================================== 7. The press-conference rule
  await t('presser', 'the first one a record notes is never new (pkAt 0); a new key is new for 72 hours; opening the Media Room clears it; the next one is new again', () => {
    who('evan'); H.read(NOW); LS.sets = 0;
    const h = heard();
    assert.equal(H.notePresser('2026-w11', NOW), false);
    assert.deepEqual([H.read(NOW).pk, H.read(NOW).pkAt], ['2026-w11', 0]); assert.deepEqual([stored(K.evan).pk, stored(K.evan).pkAt], ['2026-w11', 0]);
    assert.equal(H.notePresser('2026-w11', NOW + DAY), false, 'still not new a day on');
    assert.equal(LS.sets, 1); assert.deepEqual(h.got, ['presser']);
    const T = NOW + 2 * DAY;
    assert.equal(H.notePresser('2026-w12', T), true, 'a new key: new');
    assert.deepEqual([H.read(T).pk, H.read(T).pkAt], ['2026-w12', T]);
    assert.equal(H.notePresser('2026-w12', T + H.PRESS_NEW_MS - 1), true); assert.equal(H.notePresser('2026-w12', T + H.PRESS_NEW_MS), false, '72 hours on: no longer');
    assert.equal(H.PRESS_NEW_MS, 72 * HOUR); assert.equal(LS.sets, 2, 'asking again writes nothing');
    assert.equal(H.visit('/puzzles/media', T + HOUR), 'media');
    assert.equal(H.notePresser('2026-w12', T + 2 * HOUR), false, 'the Media Room was opened after it appeared');
    assert.equal(H.notePresser('2026-w13', T + 3 * HOUR), true, 'one posted after that is new again');
    // an earlier week (a first snapshot from the cache holding fewer docs) never takes the newest one's place
    assert.equal(H.notePresser('2026-w10', T + 3.2 * HOUR), false, 'an older key: not new');
    assert.equal(H.read(T + 3.2 * HOUR).pk, '2026-w13', 'and the newest stays noted');
    assert.equal(H.notePresser('2026-w13', T + 3.4 * HOUR), true, 'so the newest is not stamped afresh');
    assert.equal(H.read(T + 3 * HOUR).pkAt, T + 3 * HOUR);
    for (const bad of ['', null, undefined, 7, 'x'.repeat(41)]) assert.equal(H.notePresser(bad, T + 4 * HOUR), false);
    assert.equal(H.read(T + 4 * HOUR).pk, '2026-w13'); h.off();
    // a record seeded with the Media Room watched long ago: a new one is still new (it came after)
    who('evan'); put('gg-media-seen', '1'); put('gg-media-watch:evan', {'press:2026-w8': {t: 0, d: 90, at: NOW - 9 * DAY, done: true}});
    assert.equal(H.notePresser('2026-w11', NOW), false); assert.equal(H.notePresser('2026-w12', NOW + HOUR), true);
  });

  // =================================================================== 8. Tiles for a cold start, and the tip
  await t('tiles', 'cacheTiles keeps today\'s tiles (the day stamped here), merges, drops on null, writes and tells only on a change; tomorrow they are gone', () => {
    who('evan'); H.read(NOW); LS.sets = 0;
    const h = heard();
    H.cacheTiles({'17-0': {kind: 'done', st: '14–3 · 3rd of 6', chip: '14–3', gold: 0}, kick: {kind: 'started', st: 'Under way', chip: '', gold: 0, extra: 1, d: YESTERDAY}, nope: {kind: 'new'}, constructor: {kind: 'new'}}, NOW);
    assert.deepEqual(plain(H.read(NOW).k), {'17-0': {d: TODAY, kind: 'done', st: '14–3 · 3rd of 6', chip: '14–3', gold: 0}, kick: {d: TODAY, kind: 'started', st: 'Under way', chip: '', gold: 0}});
    assert.deepEqual(stored(K.evan).k, plain(H.read(NOW).k)); assert.equal(LS.sets, 1); assert.deepEqual(h.got, ['tiles']);
    H.cacheTiles({'17-0': {kind: 'done', st: '14–3 · 3rd of 6', chip: '14–3', gold: 0}}, NOW + 1000);
    assert.equal(LS.sets, 1, 'the same tile again: no write'); assert.deepEqual(h.got, ['tiles']);
    assert.ok(H.read(NOW).k.kick, 'a game left out stays as kept');
    H.cacheTiles({kick: null, puzzles: {kind: 'done', st: '740 of 800 · Gold', chip: '740', gold: true}, drill: {st: 'no kind'}}, NOW + 2000);
    assert.deepEqual(Object.keys(H.read(NOW).k), ['puzzles', '17-0']); assert.equal(H.read(NOW).k.puzzles.gold, 1); assert.equal(LS.sets, 2);
    for (const junk of [null, undefined, 'x', [], 7]) H.cacheTiles(junk, NOW + 3000);
    assert.equal(LS.sets, 2);
    assert.deepEqual(plain(H.read(NOW + DAY).k), {}, 'tomorrow: none of them is today\'s');
    H.cacheTiles({kick: {kind: 'new', st: '', chip: '', gold: 0}}, NOW + DAY);
    assert.deepEqual(stored(K.evan).k, {kick: {d: TOMORROW, kind: 'new', st: '', chip: '', gold: 0}}, 'and the write that follows drops them from storage');
    h.off();
  });
  await t('tiles', 'hideTip: the tip stays hidden, written once', () => {
    who('evan'); assert.equal(H.read(NOW).tip, 0); LS.sets = 0;
    const h = heard();
    H.hideTip(NOW); H.hideTip(NOW);
    assert.equal(H.read(NOW).tip, 1); assert.equal(stored(K.evan).tip, 1); assert.equal(LS.sets, 1); assert.deepEqual(h.got, ['tip']); h.off();
    H.__dev.forget(); assert.equal(H.read(NOW).tip, 1, 'after a relaunch');
  });

  // =================================================================== 9. Subscribers and other tabs
  await t('subscribe', 'own writes say why; another tab\'s write of this profile\'s record says "storage" and is what is read next; other keys say nothing; unsubscribe; one that throws stops nobody', () => {
    who('evan'); H.read(NOW);
    const h = heard(), err = console.error; let threw = 0;
    console.error = () => { threw++; };
    const offBad = H.subscribe(() => { throw new Error('a bad subscriber'); });
    H.visit('/puzzles/kick', NOW); H.pin('kick', NOW); H.seenPlace('drill', TODAY, 1, [], NOW); H.notePresser('2026-w12', NOW); H.cacheTiles({kick: {kind: 'new'}}, NOW); H.hideTip(NOW);
    console.error = err; offBad();
    assert.deepEqual(h.got, ['visit', 'pins', 'place', 'presser', 'tiles', 'tip']); assert.equal(threw, 6);
    assert.ok((listeners.storage || []).length >= 1, 'a storage listener is on the page');
    h.got.length = 0;
    // another tab pins Keepfall
    const other = {...stored(K.evan), pins: ['kick', 'keep']};
    put(K.evan, other); fire('storage', {key: K.evan, newValue: JSON.stringify(other)});
    assert.deepEqual(h.got, ['storage']); assert.deepEqual(H.read(NOW).pins, ['kick', 'keep']);
    fire('storage', {key: K.mason, newValue: '{}'}); fire('storage', {key: 'gg-blitz:m_evan:v1', newValue: '{}'}); fire('storage', {key: 'gg-home', newValue: '{}'});
    assert.deepEqual(h.got, ['storage'], 'another profile\'s record, another key: nothing');
    fire('storage', {key: null, newValue: null}); assert.deepEqual(h.got, ['storage', 'storage'], 'storage cleared');
    // and a write from here builds on the other tab's
    H.pin('blitz', NOW); assert.deepEqual(stored(K.evan).pins, ['kick', 'keep', 'blitz']);
    h.off(); H.pin('drill', NOW); assert.equal(h.got.length, 3, 'unsubscribed');
  });

  // =================================================================== 10. A renamed guest
  const tick = () => new Promise(r => setTimeout(r, 5));
  await t('rename', 'a guest who renames keeps their record under the new name (the old one goes), the rename log left for Blitz; renaming back brings it back; the stale log moves nothing again', async () => {
    who({guest: 'Alpha'});
    H.setPins(['kick', 'keep'], NOW); H.visit('/puzzles/kick', NOW);
    const was = store.get(K.alpha), h = heard();
    DATA.setGuest('Beta'); await tick(); // (the You sheet's rename: data.js logs it and says 'me')
    assert.equal(RA.profileKey(), gB);
    assert.equal(store.get(K.beta), was, 'copied whole'); assert.equal(store.has(K.alpha), false, 'the old one is gone');
    assert.deepEqual(stored(DATA.RENAMES), [['Alpha', 'Beta']], 'the log is read, not taken');
    assert.deepEqual(h.got, ['rename']);
    assert.deepEqual(H.read(NOW).pins, ['kick', 'keep']); assert.equal(H.read(NOW).n.kick, 1);
    H.pin('blitz', NOW);
    // and back again
    DATA.setGuest('Alpha'); await tick();
    assert.deepEqual(stored(DATA.RENAMES), [['Alpha', 'Beta'], ['Beta', 'Alpha']]);
    assert.deepEqual(stored(K.alpha).pins, ['kick', 'keep', 'blitz']); assert.equal(store.has(K.beta), false);
    // the log is still there at every 'me' (and every launch) till Blitz loads: nothing is moved or written twice
    LS.wrote = [];
    const before = snap();
    DATA.setGuest('Alpha'); await tick(); DATA.setMe('none'); await tick();
    assert.deepEqual(snap(), before); assert.deepEqual(LS.wrote.filter(k => k.startsWith('gg-home')), [], 'no home record set or removed');
    assert.equal(store.has(K.beta), false); assert.deepEqual(stored(K.alpha).pins, ['kick', 'keep', 'blitz']);
    h.off();
  });
  await t('rename', 'a new name that already has a record keeps its own; any other change of who the phone is moves nothing', async () => {
    who({guest: 'Alpha'});
    H.setPins(['kick'], NOW);
    put(K.beta, {v: 1, pins: ['drill']});
    DATA.setGuest('Beta'); await tick();
    assert.deepEqual(stored(K.beta).pins, ['drill']); assert.deepEqual(stored(K.alpha).pins, ['kick'], 'both as they were');
    assert.deepEqual(H.read(NOW).pins, ['drill']);
    // a member is picked, then a visitor, then a guest made fresh: no rename, nothing follows
    who({guest: 'Alpha'}); H.setPins(['kick'], NOW);
    DATA.setMe('evan'); await tick();
    assert.equal(H.keyOf(), K.evan); assert.deepEqual(H.read(NOW).pins, []); assert.deepEqual(stored(K.alpha).pins, ['kick']);
    DATA.setMe(null); await tick(); assert.deepEqual(H.read(NOW).pins, []);
    DATA.setGuest('Gamma'); await tick();
    assert.equal(stored(DATA.RENAMES), null, 'none of that was a rename');
    assert.deepEqual(H.read(NOW).pins, []); assert.deepEqual(stored(K.alpha).pins, ['kick']);
    // an app user's name either side isn't a rename either
    who({guest: 'Alpha'}); H.setPins(['kick'], NOW);
    DATA.setGuest('Ryan Dow'); await tick();
    assert.equal(H.keyOf(), K.dow); assert.deepEqual(H.read(NOW).pins, []); assert.deepEqual(stored(K.alpha).pins, ['kick']);
  });
  await t('rename', 'a stale line never takes the record from a phone back on the old name; a chain is followed to the name the phone has now', async () => {
    // Alpha became Beta once; Blitz never loaded, so the line is still there. The phone is Alpha again (through a
    // member in between: no line), with a record of its own.
    who({guest: 'Alpha'}); H.setPins(['keep'], NOW);
    put(DATA.RENAMES, [['Alpha', 'Beta']]);
    DATA.setMe('none'); await tick();
    assert.deepEqual(stored(K.alpha).pins, ['keep'], 'still Alpha\'s'); assert.equal(store.has(K.beta), false);
    // Alpha → Beta → Gamma in another tab on an older build (lines, no moves): this tab is Gamma now
    who({guest: 'Alpha'}); H.setPins(['kick', 'drill'], NOW);
    DATA.setGuest(null); DATA.setGuest('Gamma'); store.delete(DATA.RENAMES); H.__dev.forget();
    put(DATA.RENAMES, [['Alpha', 'Beta'], ['Beta', 'Gamma'], 'junk', ['x'], [1, 2], ['', 'Gamma'], ['Alpha', 'Alpha']]);
    DATA.setMe('none'); await tick();
    const gG = H.keyOf(RA.guestKeyOf('Gamma'));
    assert.deepEqual(stored(gG).pins, ['kick', 'drill']); assert.equal(store.has(K.alpha), false); assert.equal(store.has(K.beta), false);
    assert.deepEqual(H.read(NOW).pins, ['kick', 'drill']);
    // a log that isn't a list, or can't be read
    who({guest: 'Alpha'}); H.setPins(['kick'], NOW);
    put(DATA.RENAMES, '{"a": 1}'); DATA.setMe('none'); await tick();
    put(DATA.RENAMES, '[[broken'); DATA.setMe('none'); await tick();
    assert.deepEqual(stored(K.alpha).pins, ['kick']);
  });
  await t('rename', 'at launch too: a rename logged while this build wasn\'t loaded is followed when the module loads, and the log stays', async () => {
    who({guest: 'Alpha'}); H.setPins(['blitz'], NOW);
    DATA.setGuest(null); DATA.setGuest('Beta'); store.delete(DATA.RENAMES);
    put(DATA.RENAMES, [['Alpha', 'Beta']]);
    assert.equal(store.has(K.beta), false);
    const H2 = await import(url('js/core/home-record.js') + '?launch=' + Date.now()); // (a launch: the module's own start)
    assert.deepEqual(stored(K.beta).pins, ['blitz']); assert.equal(store.has(K.alpha), false);
    assert.deepEqual(stored(DATA.RENAMES), [['Alpha', 'Beta']]);
    assert.deepEqual(H2.read(NOW).pins, ['blitz']); assert.deepEqual(H.read(NOW).pins, ['blitz'], 'and the page already open reads the same');
  });

  // =================================================================== 11. The one hook
  await t('hook', 'app.js imports the record with the shell and counts opens in syncVisibility, where a throw can\'t hurt', () => {
    const A = src('js/app.js');
    assert.match(A, /^import \* as home from '\.\/core\/home-record\.js';/m);
    const fn = A.slice(A.indexOf('function syncVisibility()'), A.indexOf('// ====', A.indexOf('function syncVisibility()')));
    assert.match(fn, /try \{ home\.visit\(top && top\.el\.dataset\.path\); \} catch \(_\) \{\}/);
    assert.equal((A.match(/home\.visit\(/g) || []).length, 1, 'one hook');
  });

  who(null);
  const secs = ((Date.now() - t0) / 1000).toFixed(1);
  if (fails.length) {
    console.log(`check-home-record: ${fails.length} of ${checks} checks FAILED in ${areas.size} areas (${secs} s): ${fails.join('; ')}`);
    process.exit(1);
  }
  console.log(`check-home-record: all ${checks} checks passed in ${areas.size} areas (${[...areas].join(', ')}; ${secs} s)`);
  process.exit(0);
})().catch(e => { console.error('check-home-record: crashed:', e); process.exit(1); });
