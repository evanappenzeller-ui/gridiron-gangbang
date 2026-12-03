// Home's dashboard rules (Dec 2 2026, the console dashboard), checked in node, no browser: js/views/dash-model.js, the
// pure module that picks the hero, fills the rows and words every tile, run on hand-made states against the real
// catalogue (GAMES read out of js/views/games.js, as tools/home/tiles.py reads it). Covers the catalogue's new fields,
// the model's own copies of the app's words (the countdown, ordinals, lists, grades, "just released"), the 17 arrange
// scenarios of the build spec, every tile's status by game and state, a game as the hero and its Play, the Media
// Room's section (its newest video alone), the plan's shape and signatures, the partition (every game but the hero's in
// exactly one status row) over random inputs, and that the model is pure and never asks who the phone is. Since Dec 2
// 2026 Blitz Breakout is a daily game (one run a day) and the rows are Daily games, Play anytime, Favorites and the Media
// Room (Evan: "Sort on the Home Screen by daily games and the others").
// Usage: node tools/home/check-dash-rules.cjs [--verbose] [--runs=3000]
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {pathToFileURL} = require('node:url');

const ROOT = path.resolve(__dirname, '../..');
const VERBOSE = process.argv.includes('--verbose');
const RUNS = Number((process.argv.find(a => a.startsWith('--runs=')) || '').slice(7)) || 3000;
const src = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const has = p => fs.existsSync(path.join(ROOT, p));

// ---------------------------------------------------------------- a tiny harness: every check runs, failures are listed
const fails = [];
let checks = 0;
const areas = new Set();
async function t(area, name, fn) {
  checks++; areas.add(area);
  try { await fn(); if (VERBOSE) console.log(`ok   ${area}: ${name}`); } catch (e) {
    fails.push(`${area}: ${name}`);
    console.log(`FAIL ${area}: ${name}\n  ${String(e && e.stack || e).split('\n').slice(0, 8).join('\n  ')}`);
  }
}

(async () => {
  const t0 = Date.now();
  const MSRC = src('js/views/dash-model.js'), GSRC = src('js/views/games.js');
  const M = await import(pathToFileURL(path.join(ROOT, 'js/views/dash-model.js')).href);

  // ---------------------------------------------------------------- the catalogue, out of games.js
  // (its comments quote Evan, apostrophes and all: they go first; what's left is a list of plain object literals)
  const gm = /export const GAMES = \[(.*?)\n\];/s.exec(GSRC);
  assert(gm, 'games.js has a GAMES list');
  // (read in a context of its own and copied out, so its arrays are this one's)
  const GAMES = JSON.parse(JSON.stringify(vm.runInNewContext('[' + gm[1].split('\n').filter(l => !l.trim().startsWith('//')).join('\n') + ']')));
  const IDS = GAMES.map(g => g.id);
  const DAILY = ['puzzles', '17-0', 'drill', 'kick', 'return', 'blitz'], ANYTIME = ['dynasty', 'keep'], CORE = ['17-0', 'drill', 'kick', 'return', 'blitz'];
  const am = /export const ACCENT = (\{[^}]*\});/.exec(GSRC);
  const ACCENT = am ? JSON.parse(JSON.stringify(vm.runInNewContext('(' + am[1] + ')'))) : {};
  // who sees what (views/games.js gamesFor): everyone the lot, a phone that hasn't said who it is all but Rivals
  const gamesFor = visitor => GAMES.filter(g => !visitor || g.id !== 'dynasty');

  // ---------------------------------------------------------------- a world to arrange
  // Dec 2 2026, 6:48 pm (local): 5h 12m to midnight
  const NOW = new Date(2026, 11, 2, 18, 48).getTime(), MIN = 60e3, HOUR = 3600e3, DAY = 864e5, LEFT = 5 * HOUR + 12 * MIN;
  const LABELS = ['Mystery', 'Gridword', 'Connections', 'Number Trivia'];
  const bar = (...f) => f.map(x => ({f: Math.abs(x), p: x < 0})); // (a negative share: every point of it won)
  const PZ = {of: 4, max: 800, labels: LABELS};
  const ST = {
    puzzles: {
      loading: {kind: 'loading'}, error: {kind: 'error'},
      new: {kind: 'new', ...PZ, left: 4, pts: 0, bar: bar(0, 0, 0, 0), place: null},
      started: {kind: 'started', ...PZ, left: 2, pts: 380, bar: bar(-1, 1, .4, 0), place: null},
      done: {kind: 'done', ...PZ, left: 0, pts: 740, grade: 'ALL-PRO', gold: true, chip: '740 PTS', bar: bar(-1, -1, 1, 1), place: {rank: 2, of: 6}},
      plain: {kind: 'done', ...PZ, left: 0, pts: 420, grade: 'STARTER', gold: false, chip: '420 PTS', bar: bar(1, 1, 1, 1), place: null},
      elsewhere: {kind: 'done', ...PZ, left: 4, pts: 640, playedElsewhere: true, gold: false, chip: '640 PTS', bar: bar(0, 0, 0, 0), place: {rank: 3, of: 6}}
    },
    '17-0': {new: {kind: 'new', place: null}, started: {kind: 'started', picked: 3, of: 5, place: null},
      done: {kind: 'done', w: 14, l: 3, ppg: 27.4, chip: '14–3', gold: false, place: {rank: 3, of: 6}},
      perfect: {kind: 'done', w: 17, l: 0, ppg: 38.1, chip: '17–0', gold: true, place: {rank: 1, of: 6}},
      one: {kind: 'done', w: 16, l: 1, ppg: 33, chip: '16–1', gold: false, place: null}},
    drill: {new: {kind: 'new', place: null}, started: {kind: 'started', place: null},
      done: {kind: 'done', r: 'W', us: 24, them: 21, letter: 'A-', chip: 'W 24–21', gold: false, place: {rank: 1, of: 4}},
      lost: {kind: 'done', r: 'L', us: 17, them: 21, letter: 'C', chip: 'L 17–21', gold: false, place: {rank: 4, of: 4}},
      tied: {kind: 'done', r: 'T', us: 21, them: 21, letter: 'B', chip: 'T 21–21', gold: false, place: null},
      bare: {kind: 'done', r: 'L', us: null, them: null, letter: '', chip: 'L', gold: false, place: null}},
    kick: {new: {kind: 'new', place: null}, started: {kind: 'started', made: 4, missed: 1, place: null},
      done: {kind: 'done', made: 7, longest: 52, chip: '7 MADE', gold: false, place: {rank: 2, of: 5}}},
    return: {new: {kind: 'new', place: null}, started: {kind: 'started', live: true, place: null},
      done: {kind: 'done', yds: 412, tds: 4, chip: '412 YDS', gold: false, place: {rank: 1, of: 5}},
      far: {kind: 'done', yds: 12345, tds: 123, chip: '12,345 YDS', gold: false, place: null}},
    blitz: {new: {kind: 'new', place: null}, done: {kind: 'done', yds: 812, chip: '812 YDS', gold: false, place: {rank: 3, of: 6}}},
    dynasty: {new: {kind: 'new'}, started: {kind: 'started'}},
    keep: {new: {kind: 'new'}, started: {kind: 'started'}}, media: {new: {kind: 'new', go: 'Watch'}, started: {kind: 'started', go: 'Watch'}}
  };
  const pick = o => { const out = {}; IDS.forEach(id => { out[id] = ST[id][o[id] || 'new']; }); return out; };
  const ALL_DONE = {puzzles: 'done', '17-0': 'done', drill: 'done', kick: 'done', return: 'done', blitz: 'done'};
  const REC0 = {v: 1, pins: [], last: {}, n: {}, pl: {}, pk: '', pkAt: 0, k: {}, tip: 0};
  // every game that goes on (and the Media Room) opened, a month back: nothing's new, nothing's recent
  const OLD = {dynasty: NOW - 30 * DAY, keep: NOW - 32 * DAY, media: NOW - 33 * DAY};
  const PRESS = {id: 'press:2026-w12', kind: 'press', title: 'Jayton Faces the Media', line: 'Lost 98.40–121.70 to Evan', badge: 'WK 12', poster: 'video/press/2026-w12-jayton-v1.jpg', week: 12, year: 2026, w: null};
  /** An input for arrange: a fresh day for a member who's never opened anything, changed by `o` (kinds: a state's name
   *  by game; rec: laid over the empty record; the rest as arrange takes them). */
  function world(o = {}) {
    const {kinds, rec, visitor, states, ...rest} = o;
    return {games: gamesFor(visitor), states: {...pick(kinds || {}), ...(states || {})}, sigs: {}, rec: {...REC0, ...(rec || {})}, facts: {}, live: null, newDay: false,
      now: NOW, left: LEFT, episodes: [], accent: ACCENT, hero: true, ...rest}; // (the hero's rules, switched on: SHOW_HERO is off as shipped)
  }
  const plan = o => M.arrange(world(o));
  const row = (p, id) => p.rows.find(r => r.id === id) || null;
  const keys = (p, id) => (row(p, id) ? row(p, id).cells.map(x => x.key) : []);
  const cell = (p, id, key) => (row(p, id) ? row(p, id).cells.find(x => x.key === key) : null) || null;
  const texts = h => h.status.map(l => l.text);
  const STATUS_ROWS = ['daily', 'anytime', 'watch'];
  /** Every game but the hero's is in exactly one status row, and in the right one for its kind; the Media Room in none
   *  (its own section's one card). */
  function partition(p, games) {
    const where = new Map(), hid = p.hero ? p.hero.id : '';
    p.rows.filter(r => STATUS_ROWS.includes(r.id)).forEach(r => r.cells.filter(x => x.kind === 'game').forEach(x => { where.set(x.id, [...(where.get(x.id) || []), r.id]); }));
    games.forEach(g => {
      const rows = where.get(g.id) || [];
      if (g.kind === 'watch') {
        // the Media Room: never the hero, never a tile; its section is its one card
        assert.notEqual(hid, g.id, 'the Media Room never leads');
        assert.deepEqual(rows, [], 'the Media Room is no tile');
        const w = p.rows.find(r => r.id === 'watch');
        assert.ok(w && w.cells.length === 1 && w.cells[0].kind === 'latest', 'its section is its one card');
        return;
      }
      if (g.id === hid) return assert.deepEqual(rows, [], `the hero's game (${g.id}) is in no status row`);
      assert.equal(rows.length, 1, `${g.id} is in exactly one status row: ${rows.join() || 'none'}`);
      const want = g.kind === 'daily' ? ['daily'] : ['anytime'];
      assert(want.includes(rows[0]), `${g.id} (${g.kind}) is in ${rows[0]}`);
    });
    if (!games.some(g => g.kind === 'watch')) assert.equal(p.rows.find(r => r.id === 'watch'), undefined, 'no Media Room: no section');
    assert.ok(!p.rows.some(r => r.cells.some(x => x.kind === 'game' && x.id === 'media')), 'the Media Room is never a Favorite');
    assert.deepEqual([...where.keys()].filter(id => !games.some(g => g.id === id)), [], 'no game that this phone has not got');
  }
  const frozen = v => { if (v && typeof v === 'object' && !Object.isFrozen(v)) { Object.freeze(v); Object.values(v).forEach(frozen); } return v; };
  const clone = v => JSON.parse(JSON.stringify(v));

  // =================================================================== 1. The catalogue's new fields
  await t('catalogue', 'every game has its kind, and a tile and a backdrop that are on disk under their stems', () => {
    assert.deepEqual(IDS, ['puzzles', 'dynasty', '17-0', 'drill', 'kick', 'return', 'blitz', 'keep', 'media'], 'the games, in order');
    const STEM = {puzzles: 'puzzles', dynasty: 'dynasty', '17-0': 'seventeen', drill: 'drill', kick: 'kick', return: 'return', blitz: 'blitz', keep: 'keep', media: 'media'};
    GAMES.forEach(g => {
      assert.equal(g.kind, DAILY.includes(g.id) ? 'daily' : ANYTIME.includes(g.id) ? 'anytime' : 'watch', `${g.id}'s kind`);
      assert.match(g.tile, new RegExp(`^img/games/tiles/${STEM[g.id]}-v\\d+\\.webp$`), `${g.id}'s tile`);
      assert.match(g.bg, new RegExp(`^img/games/tiles/${STEM[g.id]}-bg-v\\d+\\.webp$`), `${g.id}'s backdrop`);
      assert(has(g.tile) && has(g.bg), `${g.id}'s tile and backdrop are on disk`);
      assert(g.name && g.title && g.art, `${g.id} keeps its name, title and cover`);
      assert.match(ACCENT[g.id] || '', /^#[0-9A-F]{6}$/i, `${g.id} has an accent`);
    });
    assert.deepEqual(GAMES.filter(g => g.cd).map(g => g.id), DAILY, 'the daily games keep their countdown words');
  });
  await t('catalogue', 'games.js exports what the dashboard builds on, and the shelf is gone', () => {
    ['ACCENT', 'GAMES', 'SUB_TODAY', 'tileHTML', 'progBarHTML', 'progParts', 'coresSettled'].forEach(n => assert.match(GSRC, new RegExp(`export const ${n}\\b`), n));
    ['stateOf', 'seasonRowsOf', 'loadCores', 'placeText', 'boardNoteText', 'puzzleRingHTML', 'rowHTML', 'progHTML', 'dailyKind', 'testAll']
      .forEach(n => assert.match(GSRC, new RegExp(`export function ${n}\\(`), n));
    // a game's state is everyone's: no owner rule, and nothing of the retired cases (their module, the shelf, the flip pills)
    assert.doesNotMatch(GSRC, /isOwner|caseControls|caseStateOf|game-case|game-launch|listHTML|mountList|miniRows|gg-shelf/, 'games.js keeps nothing of the shelf');
    ['js/views/game-case.js', 'js/views/game-launch.js', 'css/views/game-case-owner.css', 'css/views/game-case-controls.css', 'css/views/game-launch.css']
      .forEach(f => assert(!has(f), `${f} is retired`));
    // the fields only the cases read are gone from the states (a tile's words are dash-model's)
    assert.doesNotMatch(GSRC, /\bactions: \[|\bmeta: |\bturns: |\bagain: |\bsticker: /, 'no case-only state fields');
    // and no board read of every doc, comments aside (THE RULE)
    [['js/views/games.js', GSRC], ['js/views/dash-model.js', MSRC], ...['js/views/dashboard.js', 'js/views/dash-hub.js', 'js/core/home-record.js'].filter(has).map(f => [f, src(f)])].forEach(([f, s]) =>
      assert(!s.split('\n').some(l => /LB\.all\b/.test(l.replace(/\/\/.*$/, '').replace(/\/\*.*?\*\//g, ''))), `${f} never reads every board doc`));
  });

  // =================================================================== 2. Pure, and nobody's in particular
  await t('pure', 'dash-model.js imports nothing, touches no page, storage or clock of its own, and never asks who the phone is', () => {
    assert.doesNotMatch(MSRC, /isOwner/, 'dash-model.js never mentions the owner check');
    ['js/views/dashboard.js', 'js/views/dash-hub.js'].filter(has).forEach(f => assert.doesNotMatch(src(f), /isOwner/, `${f} never calls the owner check`));
    const code = MSRC.split('\n').map(l => l.replace(/\/\/.*$/, '')).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
    assert.doesNotMatch(code, /^\s*import\b|\bimport\(|\brequire\(/m, 'no imports');
    assert.doesNotMatch(code, /\b(document|window|localStorage|sessionStorage|navigator|location|fetch|setTimeout|setInterval|requestAnimationFrame)\b/, 'no page');
    assert.doesNotMatch(code, /Date\.now\(|new Date\(\)|Math\.random\(/, 'no clock or dice of its own');
    assert.doesNotMatch(code, /\bdata\.(me|user|guest|OWNER)\b|profileKey/, 'no profile');
    assert.equal(M.HERO_PUZZLES_ALL_DAY, false, 'Daily Puzzles leads only until it is finished');
    assert.equal(M.SHOW_HERO, false, 'no hero at the top of Home (Dec 2 2026)');
    assert.deepEqual(M.ROWS.map(r => r.id), ['daily', 'anytime', 'pins', 'watch'], 'the rows, in order');
    assert.deepEqual(M.ROWS.map(r => r.title), ['Daily games', 'Play anytime', 'Favorites', 'Media Room']);
    assert.deepEqual(Object.entries(M.SIG).map(([k, v]) => `${k} ${v.w} ${v.chip} ${v.tone}`),
      ['live 100 CHALLENGE live', 'raid 80 RAIDED wait', 'passed 60 PASSED wait', 'presser 50 NEW VIDEO wait', 'upgrade 40 BUILT neutral', 'pack 30 FREE PACK neutral'], 'the signals');
  });
  await t('pure', 'its own copies of the app\'s words say what the app says: the countdown, ordinals, lists, grades, just released', () => {
    const fn = (file, rx, wrap = x => x) => { const m = rx.exec(src(file)); assert(m, `${file} still has ${rx}`); return vm.runInNewContext(wrap(m[0])); };
    const untilText = fn('js/core/ui.js', /export function untilText\(ms\) \{[\s\S]*?\n\}/, s => '(' + s.replace('export ', '') + ')');
    [0, 1, 59e3, 60e3, 61e3, 59 * MIN, HOUR - 1, HOUR, HOUR + 1, LEFT, 5 * HOUR, 23 * HOUR + 59 * MIN + 1, DAY, -5].forEach(ms => assert.equal(M.until(ms), untilText(ms), `until(${ms})`));
    assert.equal(M.until(LEFT), '5h 12m');
    // the lines the model makes: plain data, so ordinal, andList and gradeTitle are read back out of a plan
    const ordinal = fn('js/core/ui.js', /export function ordinal\(n\) \{[\s\S]*?\n\}/, s => '(' + s.replace('export ', '') + ')');
    [1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101, 111, 112].forEach(n => {
      const st = M.statusOf(world({states: {kick: {...ST.kick.done, place: {rank: n, of: 200}}}}), 'kick').st;
      assert.equal(st, `7 made · ${ordinal(n)} of 200`, `ordinal(${n})`);
    });
    const andList = fn('js/core/daily.js', /export const andList = [^\n]*;/, s => s.replace('export const andList =', '(') .replace(/;$/, ')'));
    [['Mystery'], ['Mystery', 'Grid'], ['College', 'Journey', 'Grid'], LABELS].forEach(names => {
      const h = M.arrange(world({states: {puzzles: {...ST.puzzles.new, of: names.length, labels: names}}})).hero;
      assert.equal(h.status[1].text, andList(names), `andList(${names.length})`);
    });
    const gradeTitle = fn('js/views/board.js', /export const gradeTitle = [^\n]*;/, s => s.replace('export const gradeTitle =', '(').replace(/;$/, ')'));
    ['PERFECT DAY', 'ALL-PRO', 'PRO BOWL', 'STARTER', 'PRACTICE SQUAD', 'CUT DAY'].forEach(g => {
      const h = M.arrange(world({kinds: ALL_DONE, rec: {last: OLD}, states: {puzzles: {...ST.puzzles.done, grade: g, place: null}}})).hero;
      assert.equal(h.status[0].text, `740 of 800 · ${gradeTitle(g)}`, g);
    });
    const isFresh = fn('js/views/games.js', /export const isFresh = [^\n]*;/, s => s.replace('export const isFresh =', '(').replace(/;$/, ')'));
    const media = GAMES.find(g => g.id === 'media'), rivals = GAMES.find(g => g.id === 'dynasty');
    [new Date(2026, 10, 30, 23, 59), new Date(2026, 11, 1), new Date(2026, 11, 7, 23, 59, 59), new Date(2026, 11, 8), new Date(2027, 0, 1)].forEach(d =>
      [media, rivals, GAMES[0]].forEach(g => assert.equal(M.isFresh(g, d.getTime()), isFresh(g, d), `${g.id} fresh at ${d.toDateString()}`)));
    assert.equal(M.isFresh(media, NOW), true, 'the Media Room is new on Dec 2');
    assert.equal(M.isFresh(rivals, NOW), false, 'Rivals no longer is');
  });
  await t('pure', 'spoken(ms) says a time out loud, ago(ms) how long back', () => {
    assert.equal(M.spoken(LEFT), '5 hours 12 minutes');
    assert.equal(M.spoken(HOUR), '1 hour');
    assert.equal(M.spoken(HOUR + MIN), '1 hour 1 minute');
    assert.equal(M.spoken(5 * HOUR), '5 hours');
    assert.equal(M.spoken(12 * MIN), '12 minutes');
    assert.equal(M.spoken(MIN), '1 minute');
    assert.equal(M.spoken(0), '1 minute', 'never under a minute, as the countdown');
    assert.equal(M.spoken(MIN + 1), '2 minutes', 'rounded up, as the countdown');
    assert.equal(M.ago(20e3), 'just now');
    assert.equal(M.ago(12 * MIN), '12 min ago');
    assert.equal(M.ago(2 * HOUR + 40 * MIN), '2 h ago');
    assert.equal(M.ago(3 * DAY + HOUR), '3 d ago');
  });

  // =================================================================== 3. The 17 scenarios
  const SCENARIOS = [
    [1, 'a fresh day: Daily Puzzles leads; Daily games is 17-0, the Drill, Kick It, Return Man, Blitz in GAMES order; Play anytime Rivals and Keepfall', () => {
      const p = plan();
      assert.equal(p.hero.id, 'puzzles'); assert.equal(p.hero.tier, 1);
      assert.equal(p.hero.eyebrow, 'TODAY’S PUZZLES');
      assert.deepEqual(texts(p.hero), ['4 puzzles · 800 points · 5h 12m to go', 'Mystery, Gridword, Connections, and Number Trivia']);
      assert.deepEqual(p.hero.play, {label: 'Play', aria: 'Play Daily Puzzles', disabled: false, to: {kind: 'play', id: 'puzzles'}});
      assert.deepEqual(keys(p, 'daily'), ['17-0', 'drill', 'kick', 'return', 'blitz']);
      assert.equal(row(p, 'daily').meta.text, '5 left · resets in 5h 12m');
      assert.deepEqual(keys(p, 'anytime'), ['dynasty', 'keep']);
      assert.deepEqual(keys(p, 'watch'), ['latest']);
      assert.deepEqual(p.rows.map(r => r.id), ['daily', 'anytime', 'pins', 'watch'], 'the rows, in their order');
      assert.deepEqual(p.rows.map(r => r.title), ['Daily games', 'Play anytime', 'Favorites', 'Media Room']);
      partition(p, gamesFor());
    }],
    [2, 'Daily Puzzles loading, or failed: it leads all the same', () => {
      const a = plan({kinds: {puzzles: 'loading', kick: 'started'}, live: {k: 'challenge', id: 'lv1', from: 'm_mason', name: 'Mason'}});
      assert.equal(a.hero.id, 'puzzles'); assert.equal(a.hero.tier, 1);
      assert.deepEqual(texts(a.hero), ['Getting today’s puzzles…']);
      assert.deepEqual(a.hero.play, {label: 'Loading', aria: 'Loading Daily Puzzles', disabled: true, to: null});
      const b = plan({kinds: {puzzles: 'error', kick: 'started'}});
      assert.equal(b.hero.id, 'puzzles'); assert.equal(b.hero.tier, 1);
      assert.deepEqual(texts(b.hero), ['Can’t reach the puzzles. They need a connection the first time.']);
      assert.deepEqual(b.hero.play, {label: 'Try again', aria: 'Try again: Daily Puzzles', disabled: false, to: {kind: 'retry'}});
      assert.equal(b.hero.foot.bar, null);
    }],
    [3, 'a new day waiting while yesterday\'s puzzles are done: Daily Puzzles leads, NEW PUZZLES ARE HERE', () => {
      const p = plan({kinds: {...ALL_DONE, kick: 'started'}, newDay: true, rec: {last: OLD}});
      assert.equal(p.hero.id, 'puzzles'); assert.equal(p.hero.tier, 1);
      assert.equal(p.hero.eyebrow, 'NEW PUZZLES ARE HERE');
      assert.deepEqual(texts(p.hero), ['Today’s puzzles are ready.']);
      assert.deepEqual(p.hero.play, {label: 'Load new puzzles', aria: 'Load new puzzles: Daily Puzzles', disabled: false, to: {kind: 'reload'}});
      assert.equal(p.hero.foot.bar, null, 'yesterday\'s bar isn\'t today\'s');
    }],
    [4, 'a live challenge while the puzzles aren\'t finished: Daily Puzzles still leads, and Rivals is first in Play anytime with CHALLENGE', () => {
      const p = plan({live: {k: 'challenge', id: 'lv1', from: 'm_mason', name: 'Mason'}, rec: {last: {keep: NOW - HOUR}}});
      assert.equal(p.hero.id, 'puzzles');
      assert.deepEqual(keys(p, 'anytime'), ['dynasty', 'keep'], 'never opened, the signal puts it ahead of the one opened');
      assert.deepEqual(keys(plan({rec: {last: {keep: NOW - HOUR}}}), 'anytime'), ['keep', 'dynasty'], 'without it, the one opened first');
      const x = cell(p, 'anytime', 'dynasty');
      assert.deepEqual([x.st, x.hot, x.chip, x.dot], ['Challenge from Mason', true, {text: 'CHALLENGE', tone: 'live', gold: false}, 'live']);
      partition(p, gamesFor());
    }],
    [5, 'a live challenge once the puzzles are done: Rivals leads (rule 2), Accept and Decline; a battle under way: Back to the table', () => {
      const live = {k: 'challenge', id: 'lv1', from: 'u_ryan-stewart', name: 'Ryan S'};
      const p = plan({kinds: {puzzles: 'done', kick: 'started'}, live, sigs: {keep: M.signal('raid', {n: 1, by: 'Mason'})}});
      assert.equal(p.hero.id, 'dynasty'); assert.equal(p.hero.tier, 2);
      assert.equal(p.hero.eyebrow, 'LIVE CHALLENGE');
      assert.deepEqual(texts(p.hero), ['Ryan S challenged you to a live battle']);
      assert.deepEqual(p.hero.play, {label: 'Accept', aria: 'Accept Ryan S’s live challenge', disabled: false, to: {kind: 'accept', inv: {id: 'lv1', from: 'u_ryan-stewart', name: 'Ryan S'}}});
      assert.deepEqual(p.hero.more, {kind: 'decline', id: 'lv1', icon: 'close', aria: 'Decline Ryan S’s live challenge'});
      assert.deepEqual(p.hero.foot.marks, ['LIVE', 'NEW']);
      const b = plan({kinds: {puzzles: 'done'}, live: {k: 'battle', id: 'lv9', o: 'm_mason', name: 'Mason'}, rec: {last: OLD}});
      assert.equal(b.hero.tier, 2); assert.equal(b.hero.eyebrow, 'LIVE BATTLE');
      assert.deepEqual(texts(b.hero), ['You vs Mason']);
      assert.deepEqual(b.hero.play.to, {kind: 'path', path: '/puzzles/dynasty/battle/lv9', id: 'dynasty'});
      assert.equal(b.hero.play.label, 'Back to the table');
      assert.deepEqual(b.hero.more, {kind: 'hub', id: 'dynasty', icon: 'info', aria: 'Gridiron Rivals: about and more'});
      partition(p, gamesFor()); partition(b, gamesFor());
    }],
    [6, 'puzzles done and Kick It under way: Kick It leads (rule 3); of two under way, the one opened last, then GAMES order', () => {
      const p = plan({kinds: {puzzles: 'done', kick: 'started'}, sigs: {keep: M.signal('raid', {n: 1, by: 'Mason'})}});
      assert.equal(p.hero.id, 'kick'); assert.equal(p.hero.tier, 3);
      assert.equal(p.hero.eyebrow, 'PICK UP WHERE YOU LEFT OFF');
      assert.deepEqual(texts(p.hero), ['4 made, 1 missed · 5h 12m to go']);
      assert.deepEqual(p.hero.play, {label: 'Continue', aria: 'Continue Kick It', disabled: false, to: {kind: 'play', id: 'kick'}});
      assert.deepEqual(keys(p, 'daily'), ['17-0', 'drill', 'return', 'blitz', 'puzzles'], 'Daily Puzzles, finished, after the ones still to play');
      const two = {puzzles: 'done', kick: 'started', '17-0': 'started'};
      assert.equal(plan({kinds: two, rec: {last: {kick: NOW - MIN, '17-0': NOW - HOUR}}}).hero.id, 'kick');
      assert.equal(plan({kinds: two, rec: {last: {kick: NOW - HOUR, '17-0': NOW - MIN}}}).hero.id, '17-0');
      const tie = plan({kinds: two});
      assert.equal(tie.hero.id, '17-0', 'a tie goes to GAMES order');
      assert.deepEqual(texts(tie.hero), ['3 of 5 picked · 5h 12m to go']);
      assert.deepEqual(keys(tie, 'daily'), ['kick', 'drill', 'return', 'blitz', 'puzzles'], 'the other one under way leads Daily games');
    }],
    [7, 'puzzles done, nothing under way, the Drill played most: the Drill leads (rule 5)', () => {
      const p = plan({kinds: {puzzles: 'done'}, rec: {n: {drill: 9, kick: 2}}});
      assert.equal(p.hero.id, 'drill'); assert.equal(p.hero.tier, 5);
      assert.equal(p.hero.eyebrow, 'STILL TO PLAY TODAY');
      assert.deepEqual(texts(p.hero), ['One drive a day · 5h 12m to go']);
      assert.deepEqual(p.hero.play, {label: 'Play', aria: 'Play Two-Minute Drill', disabled: false, to: {kind: 'play', id: 'drill'}});
      assert.deepEqual(keys(p, 'daily'), ['kick', '17-0', 'return', 'blitz', 'puzzles'], 'the most played first, then GAMES order; then the ones played');
      assert.equal(row(p, 'daily').meta.text, '4 left · resets in 5h 12m');
      assert.equal(plan({kinds: {puzzles: 'done'}}).hero.id, '17-0', 'with nothing played more, GAMES order');
    }],
    [8, 'a raid, puzzles done, the Drill unplayed: Keepfall leads (rule 4 before 5)', () => {
      const p = plan({kinds: {puzzles: 'done', '17-0': 'done', kick: 'done', return: 'done', blitz: 'done'}, sigs: {keep: M.signal('raid', {n: 1, by: 'Mason', at: NOW - 2 * HOUR - 5 * MIN})}});
      assert.equal(p.hero.id, 'keep'); assert.equal(p.hero.tier, 4);
      assert.equal(p.hero.eyebrow, 'WAITING FOR YOU');
      assert.deepEqual(texts(p.hero), ['Raided by Mason 2 h ago']);
      assert.deepEqual(p.hero.play, {label: 'See your realm', aria: 'See your realm: Keepfall', disabled: false, to: {kind: 'play', id: 'keep'}});
      assert.deepEqual(keys(p, 'daily'), ['drill', 'puzzles', '17-0', 'kick', 'return', 'blitz']);
      const many = plan({kinds: {puzzles: 'done'}, sigs: {keep: M.signal('raid', {n: 3})}});
      assert.deepEqual(texts(many.hero), ['Raided 3 times since you were last there']);
      partition(p, gamesFor());
    }],
    [9, 'Kick It passed: it doesn\'t lead (one a day: it can\'t be played again); it\'s first of the played in Daily games with PASSED', () => {
      const sigs = {kick: M.signal('passed', {by: 'Mason'})};
      const p = plan({kinds: ALL_DONE, rec: {last: OLD}, sigs});
      assert.equal(p.hero.id, 'puzzles'); assert.equal(p.hero.tier, 8);
      assert.deepEqual(keys(p, 'daily'), ['kick', '17-0', 'drill', 'return', 'blitz']);
      const x = cell(p, 'daily', 'kick');
      assert.deepEqual([x.st, x.hot, x.chip, x.dot], ['Mason passed you', true, {text: 'PASSED', tone: 'wait', gold: false}, 'wait']);
      assert.equal(x.label, 'Kick It. Mason passed you.');
      const q = plan({kinds: {...ALL_DONE, drill: 'new'}, rec: {last: OLD}, sigs});
      assert.equal(q.hero.id, 'drill', 'and a game still to play leads before it would');
      assert.deepEqual(keys(q, 'daily'), ['kick', 'puzzles', '17-0', 'return', 'blitz'], 'ahead of Daily Puzzles too');
    }],
    [10, 'Blitz passed: it doesn\'t lead (one run a day since Dec 2 2026: it can\'t be run again); a raid leads; a new press conference doesn\'t', () => {
      const passed = M.signal('passed', {by: 'Ryan S'}), raid = M.signal('raid', {n: 1, by: 'Mason'}), presser = M.signal('presser', {item: PRESS});
      const p = plan({kinds: {...ALL_DONE, drill: 'new'}, rec: {last: OLD}, sigs: {blitz: passed}});
      assert.equal(p.hero.id, 'drill'); assert.equal(p.hero.tier, 5);
      assert.deepEqual(keys(p, 'daily'), ['blitz', 'puzzles', '17-0', 'kick', 'return'], 'first of the played');
      const x = cell(p, 'daily', 'blitz');
      assert.deepEqual([x.st, x.hot, x.chip, x.dot], ['Ryan S passed you', true, {text: 'PASSED', tone: 'wait', gold: false}, 'wait']);
      assert.deepEqual([...texts(p.pages.blitz), p.pages.blitz.play.label], ['Ryan S passed you · now 3rd of 6 today', 'Next run in 5h 12m', 'See your run']);
      assert.equal(plan({kinds: ALL_DONE, rec: {last: OLD}, sigs: {blitz: passed}}).hero.tier, 8, 'with nothing else, done for today');
      assert.equal(plan({kinds: ALL_DONE, rec: {last: OLD}, sigs: {blitz: passed, media: presser, keep: raid}}).hero.id, 'keep', 'a raid first');
      // a new press conference never leads (Dec 2 2026: the Media Room is its own section): its card says NEW VIDEO
      const m = plan({kinds: ALL_DONE, rec: {last: OLD}, sigs: {media: presser}, episodes: [PRESS]});
      assert.notEqual(m.hero.id, 'media'); assert.equal(m.hero.tier, 8);
      const card = cell(m, 'watch', 'latest');
      assert.deepEqual([card.id, card.eyebrow, card.dot, card.name], ['press:2026-w12', 'NEW VIDEO', 'wait', 'Jayton Faces the Media']);
    }],
    [11, 'every daily game done, the Media Room never opened: it never leads (Dec 2 2026); Blitz not run today leads as a daily game (rule 5)', () => {
      const m = plan({kinds: ALL_DONE, rec: {last: {dynasty: OLD.dynasty, keep: OLD.keep}}});
      assert.notEqual(m.hero.id, 'media', 'the Media Room, new and never opened, never leads'); assert.equal(m.hero.tier, 8);
      assert.equal(plan({kinds: ALL_DONE, rec: {last: {media: NOW - 40 * DAY}}}).hero.tier, 8, 'Rivals and Keepfall, neither just released nor beta, never lead as NEW');
      const b = plan({kinds: {...ALL_DONE, blitz: 'new'}, rec: {last: OLD}});
      assert.equal(b.hero.id, 'blitz'); assert.equal(b.hero.tier, 5);
      assert.equal(b.hero.eyebrow, 'STILL TO PLAY TODAY');
      assert.deepEqual(texts(b.hero), ['One run a day · 5h 12m to go']);
      assert.deepEqual(b.hero.play, {label: 'Play', aria: 'Play Blitz Breakout', disabled: false, to: {kind: 'play', id: 'blitz'}});
      assert.deepEqual(b.hero.foot.marks, ['BETA']);
      assert.equal(plan({kinds: {...ALL_DONE, blitz: 'new'}, rec: {last: OLD}, sigs: {media: M.signal('presser', {item: PRESS})}}).hero.id, 'blitz', 'a new press conference doesn\'t lead before it');
    }],
    [12, 'every daily game done, Keepfall opened two days ago: Keepfall leads, Jump back in (rule 7); something ready before the more recent', () => {
      const last = {...OLD, keep: NOW - 2 * DAY};
      const p = plan({kinds: ALL_DONE, rec: {last}, facts: {keep: {castle: 4, up: NOW + 2 * HOUR + 10 * MIN}}});
      assert.equal(p.hero.id, 'keep'); assert.equal(p.hero.tier, 7);
      assert.equal(p.hero.eyebrow, 'JUMP BACK IN');
      assert.deepEqual(texts(p.hero), ['Castle level 4', 'Upgrade done in 2h 10m']);
      assert.deepEqual(p.hero.play, {label: 'Play', aria: 'Play Keepfall', disabled: false, to: {kind: 'play', id: 'keep'}});
      const pack = plan({kinds: ALL_DONE, rec: {last}, sigs: {dynasty: M.signal('pack')}, facts: {dynasty: {ladder: 12}}});
      assert.equal(pack.hero.id, 'dynasty'); assert.equal(pack.hero.tier, 7);
      assert.deepEqual(texts(pack.hero), ['Solo ladder · game 12 of 30', 'Your free pack is ready']);
      const both = plan({kinds: ALL_DONE, rec: {last: OLD}, sigs: {dynasty: M.signal('pack'), keep: M.signal('upgrade')}, facts: {keep: {castle: 4, up: NOW - MIN}}});
      assert.equal(both.hero.id, 'keep', 'a finished upgrade before a free pack');
      assert.deepEqual(texts(both.hero), ['Castle level 4', 'An upgrade is finished']);
      assert.equal(plan({kinds: ALL_DONE, rec: {last: {...OLD, keep: NOW - 8 * DAY}}}).hero.tier, 8, 'more than a week back isn\'t jumping back in');
      assert.equal(plan({kinds: ALL_DONE, rec: {last: {...OLD, keep: 1}}}).hero.tier, 8, 'opened, when isn\'t known (the seed\'s 1): not recent');
    }],
    [13, 'nothing at all: Daily Puzzles, DONE FOR TODAY', () => {
      const p = plan({kinds: ALL_DONE, rec: {last: OLD}});
      assert.equal(p.hero.id, 'puzzles'); assert.equal(p.hero.tier, 8);
      assert.equal(p.hero.eyebrow, 'DONE FOR TODAY');
      assert.deepEqual(texts(p.hero), ['740 of 800 · All-Pro · 2nd of 6 today', 'New puzzles in 5h 12m']);
      assert.deepEqual(p.hero.play, {label: 'See results', aria: 'See results: Daily Puzzles', disabled: false, to: {kind: 'path', path: '/puzzles/results', id: 'puzzles'}});
      assert.deepEqual(p.hero.foot.bar, ST.puzzles.done.bar);
      assert.deepEqual(keys(p, 'daily'), ['17-0', 'drill', 'kick', 'return', 'blitz']);
      assert.equal(row(p, 'daily').meta.text, 'New games in 5h 12m');
      assert(row(p, 'daily').cells.every(x => x.fin), 'each finished');
      const e = plan({kinds: {...ALL_DONE, puzzles: 'elsewhere'}, rec: {last: OLD}});
      assert.equal(e.hero.tier, 8);
      assert.deepEqual(texts(e.hero), ['640 points · played on another phone', 'New puzzles in 5h 12m']);
      assert.deepEqual(e.hero.play, {label: 'See the leaderboard', aria: 'See the leaderboard: Daily Puzzles', disabled: false, to: {kind: 'path', path: '/puzzles/daily', id: 'puzzles'}});
      assert.equal(e.hero.foot.bar, null);
      partition(p, gamesFor());
    }],
    [14, 'pins kick, keep: Favorites in that order, each also in its status row; the hero\'s game too; the tip until something\'s pinned', () => {
      const p = plan({kinds: {kick: 'started'}, rec: {pins: ['kick', 'keep'], last: {keep: NOW - DAY}}});
      assert.deepEqual(keys(p, 'pins'), ['fav:kick', 'fav:keep']);
      assert.deepEqual(keys(p, 'daily'), ['kick', '17-0', 'drill', 'return', 'blitz']);
      assert.deepEqual(keys(p, 'anytime'), ['keep', 'dynasty']);
      assert.deepEqual([cell(p, 'daily', 'kick').star, cell(p, 'pins', 'fav:kick').star, cell(p, 'daily', '17-0').star], [true, false, false], 'a star outside Favorites');
      assert.deepEqual([cell(p, 'daily', 'kick').hint, cell(p, 'pins', 'fav:kick').hint], ['dh-hint-pin', 'dh-hint-move']);
      assert.equal(cell(p, 'daily', 'kick').label, 'Kick It. 4 made, 1 missed so far. 5 hours 12 minutes to go. Pinned to Favorites.');
      assert.equal(cell(p, 'pins', 'fav:kick').label, 'Kick It. 4 made, 1 missed so far. 5 hours 12 minutes to go.');
      assert.deepEqual(keys(plan({rec: {pins: ['keep', 'kick']}}), 'pins'), ['fav:keep', 'fav:kick'], 'your order, not the games\'');
      const h = plan({rec: {pins: ['puzzles', 'media']}});
      assert.equal(h.hero.id, 'puzzles');
      assert.deepEqual(keys(h, 'pins'), ['fav:puzzles'], 'the hero\'s game is still a Favorite; a pinned Media Room from before isn\'t one');
      assert.deepEqual(cell(h, 'pins', 'fav:puzzles').to, {kind: 'hub', id: 'puzzles'});
      const tip = plan();
      assert.deepEqual(row(tip, 'pins').cells, [{kind: 'tip', key: 'tip', row: 'pins', text: 'Hold any game to pin it here', hide: {aria: 'Hide this tip'}}]);
      assert.equal(row(plan({rec: {tip: 1}}), 'pins'), null, 'hidden, it stays hidden');
      assert.equal(row(plan({rec: {pins: ['dynasty']}, visitor: true}), 'pins'), null, 'a Favorite this phone hasn\'t got: no row, and no tip either');
      partition(p, gamesFor()); partition(h, gamesFor());
    }],
    [15, 'a phone that hasn\'t said who it is: no Rivals anywhere, whatever comes in', () => {
      const o = {visitor: true, kinds: ALL_DONE, rec: {pins: ['dynasty', 'kick'], last: {dynasty: NOW - MIN}, n: {dynasty: 50}, k: {dynasty: {kind: 'started', st: 'x', chip: '', gold: 0}}},
        live: {k: 'challenge', id: 'lv1', from: 'm_mason', name: 'Mason'}, sigs: {dynasty: M.signal('pack')}, facts: {dynasty: {ladder: 5}}, states: {dynasty: ST.dynasty.started}};
      const p = plan(o);
      assert.doesNotMatch(JSON.stringify(p), /dynasty|Rivals/);
      assert.notEqual(p.hero.tier, 2, 'no live hero');
      assert.deepEqual(p.ids, IDS.filter(id => id !== 'dynasty'));
      assert.deepEqual(keys(p, 'pins'), ['fav:kick']);
      partition(p, gamesFor(true));
      const q = plan({visitor: true});
      assert.doesNotMatch(JSON.stringify(q), /dynasty|Rivals/);
      assert.deepEqual(keys(q, 'anytime'), ['keep']);
      assert.deepEqual(keys(q, 'daily'), ['17-0', 'drill', 'kick', 'return', 'blitz']);
    }],
    [16, 'equal inputs give an equal plan, whoever\'s phone: the model takes no profile, changes nothing it\'s given, and never calls the owner check', () => {
      const o = {kinds: {puzzles: 'done', kick: 'started', drill: 'done'}, rec: {pins: ['kick', 'keep'], last: {keep: NOW - DAY}, n: {kick: 3}},
        sigs: {keep: M.signal('raid', {n: 2}), drill: M.signal('passed', {by: 'Mason'})}, facts: {keep: {castle: 4, up: 0}}, episodes: [PRESS]};
      const evan = world(o), mason = clone(world(o));
      const before = JSON.stringify(evan);
      const a = M.arrange(frozen(evan)), b = M.arrange(mason);
      assert.deepEqual(a, b);
      assert.equal(JSON.stringify(evan), before, 'the input is as it was');
      assert.deepEqual(M.arrange({...mason, me: 'evan', owner: true, isOwner: () => true}), M.arrange({...mason, me: 'mason', owner: false, isOwner: () => false}), 'nothing about who');
      assert.deepEqual(JSON.parse(JSON.stringify(a)), a, 'the plan is plain data');
      assert.doesNotMatch(MSRC, /isOwner/);
    }],
    [17, 'HERO_PUZZLES_ALL_DAY keeps Daily Puzzles the hero once it\'s done; off (as shipped), the hero moves on', () => {
      const o = {kinds: {puzzles: 'done', kick: 'started'}, live: {k: 'challenge', id: 'lv1', from: 'm_mason', name: 'Mason'}};
      const p = plan({...o, allDay: true});
      assert.equal(p.hero.id, 'puzzles'); assert.equal(p.hero.tier, 8);
      assert.equal(p.hero.eyebrow, 'DONE FOR TODAY');
      assert.deepEqual(keys(p, 'daily'), ['kick', '17-0', 'drill', 'return', 'blitz']);
      assert.equal(M.HERO_PUZZLES_ALL_DAY, false);
      assert.equal(plan(o).hero.id, 'dynasty');
      assert.equal(plan({...o, allDay: false}).hero.id, 'dynasty');
      partition(p, gamesFor());
    }]
  ];
  for (const [n, name, fn] of SCENARIOS) await t('arrange', `${n}. ${name}`, fn);
  await t('arrange', 'the scenarios are the spec\'s seventeen', () => assert.deepEqual(SCENARIOS.map(s => s[0]), Array.from({length: 17}, (_, i) => i + 1)));

  // =================================================================== 4. A tile's words, by game and state
  // [game, the state's name (or a state), what else is in the world, {st, chip, tone, gold, mark, dot, bar, label}]
  const CHIP = (text, tone = 'neutral', gold = false) => ({text, tone, gold});
  const opened = id => ({rec: {last: {[id]: NOW - DAY}}});
  const TO_GO = ' 5 hours 12 minutes to go.';
  const WORDS = [
    // Daily Puzzles
    ['puzzles', 'new', {}, {st: '4 puzzles', chip: null, bar: null, label: 'Daily Puzzles. 4 puzzles.' + TO_GO}],
    ['puzzles', 'started', {}, {st: '2 of 4 left', chip: CHIP('IN PROGRESS'), bar: ST.puzzles.started.bar, label: 'Daily Puzzles. 2 of 4 puzzles left.' + TO_GO}],
    ['puzzles', 'done', {}, {st: '740 pts · 2nd of 6', chip: CHIP('740 PTS', 'neutral', true), bar: null, label: 'Daily Puzzles. Played today: 740 of 800 points, 2nd of 6.'}],
    ['puzzles', 'plain', {}, {st: '420 pts', chip: CHIP('420 PTS'), label: 'Daily Puzzles. Played today: 420 of 800 points.'}],
    ['puzzles', 'elsewhere', {}, {st: '640 pts · other phone', chip: CHIP('640 PTS'), label: 'Daily Puzzles. Played on another phone: 640 points.'}],
    ['puzzles', 'loading', {}, {st: 'Loading…', chip: null, label: 'Daily Puzzles. Loading.'}],
    ['puzzles', 'error', {}, {st: 'Offline', chip: null, label: 'Daily Puzzles. Offline.'}],
    // 17-0
    ['17-0', 'new', {}, {st: 'One lineup a day', chip: null, label: '17–0. One lineup a day.' + TO_GO}],
    ['17-0', 'started', {}, {st: '3 of 5 picked', chip: CHIP('IN PROGRESS'), label: '17–0. 3 of 5 picked.' + TO_GO}],
    ['17-0', 'done', {}, {st: '14–3 · 3rd of 6', chip: CHIP('14–3'), label: '17–0. Played today: 14 wins, 3 losses, 3rd of 6.'}],
    ['17-0', 'perfect', {}, {st: '17–0 · 1st of 6', chip: CHIP('17–0', 'neutral', true), label: '17–0. Played today: 17 wins, 0 losses, 1st of 6.'}],
    ['17-0', 'one', {}, {st: '16–1', chip: CHIP('16–1'), label: '17–0. Played today: 16 wins, 1 loss.'}],
    // the Two-Minute Drill
    ['drill', 'new', {}, {st: 'One drive a day', chip: null, label: 'Two-Minute Drill. One drive a day.' + TO_GO}],
    ['drill', 'started', {}, {st: 'Under way', chip: CHIP('IN PROGRESS'), label: 'Two-Minute Drill. Under way.' + TO_GO}],
    ['drill', 'done', {}, {st: 'Won 24–21 · 1st of 4', chip: CHIP('W 24–21'), label: 'Two-Minute Drill. Played today: won 24 to 21, 1st of 4.'}],
    ['drill', 'lost', {}, {st: 'Lost 17–21 · 4th of 4', chip: CHIP('L 17–21'), label: 'Two-Minute Drill. Played today: lost 17 to 21, 4th of 4.'}],
    ['drill', 'tied', {}, {st: 'Tied 21–21', chip: CHIP('T 21–21'), label: 'Two-Minute Drill. Played today: tied 21 to 21.'}],
    ['drill', 'bare', {}, {st: 'Lost', chip: CHIP('L'), label: 'Two-Minute Drill. Played today: lost.'}],
    // Kick It
    ['kick', 'new', {}, {st: 'One round of kicks', chip: null, label: 'Kick It. One round of kicks.' + TO_GO}],
    ['kick', 'started', {}, {st: '4 made, 1 missed', chip: CHIP('IN PROGRESS'), label: 'Kick It. 4 made, 1 missed so far.' + TO_GO}],
    ['kick', 'done', {}, {st: '7 made · 2nd of 5', chip: CHIP('7 MADE'), label: 'Kick It. Played today: 7 made, 2nd of 5.'}],
    ['kick', 'done', {sigs: {kick: M.signal('passed', {by: 'Mason'})}}, {st: 'Mason passed you', hot: true, chip: CHIP('PASSED', 'wait'), dot: 'wait', label: 'Kick It. Mason passed you.'}],
    // Return Man
    ['return', 'new', {}, {st: 'One kickoff a day', chip: null, label: 'Return Man. One kickoff a day.' + TO_GO}],
    ['return', 'started', {}, {st: 'Under way', chip: CHIP('IN PROGRESS'), label: 'Return Man. Under way.' + TO_GO}],
    ['return', 'done', {}, {st: '412 yds · 1st of 5', chip: CHIP('412 YDS'), label: 'Return Man. Played today: 412 yards, 1st of 5.'}],
    ['return', 'far', {}, {st: '12,345 yds', chip: CHIP('12,345 YDS'), label: 'Return Man. Played today: 12,345 yards.'}],
    // Gridiron Rivals
    ['dynasty', 'new', {}, {st: 'Card battles', chip: null, mark: 'NEW', dot: '', label: 'Gridiron Rivals (new). Card battles.'}],
    ['dynasty', 'started', {...opened('dynasty'), facts: {dynasty: {ladder: 12}}}, {st: 'Ladder game 12', chip: null, mark: '', label: 'Gridiron Rivals. Ladder game 12.'}],
    ['dynasty', 'started', {...opened('dynasty'), facts: {dynasty: {ladder: 31}}}, {st: 'Ladder complete', label: 'Gridiron Rivals. Ladder complete.'}],
    ['dynasty', 'started', opened('dynasty'), {st: 'Card battles', mark: ''}],
    ['dynasty', 'started', {...opened('dynasty'), facts: {dynasty: {ladder: 12}}, sigs: {dynasty: M.signal('pack')}}, {st: 'Free pack ready', hot: true, chip: CHIP('FREE PACK'), dot: 'wait', label: 'Gridiron Rivals. Free pack ready.'}],
    ['dynasty', 'started', {...opened('dynasty'), live: {k: 'challenge', id: 'lv1', from: 'm_mason', name: 'Mason'}, sigs: {dynasty: M.signal('pack')}},
      {st: 'Challenge from Mason', hot: true, chip: CHIP('CHALLENGE', 'live'), dot: 'live', label: 'Gridiron Rivals. Challenge from Mason.'}],
    ['dynasty', 'started', {...opened('dynasty'), live: {k: 'battle', id: 'lv1', o: 'm_mason', name: 'Mason'}}, {st: 'Battle with Mason', hot: true, chip: CHIP('BATTLE', 'live'), dot: 'live', label: 'Gridiron Rivals. Battle with Mason.'}],
    // Blitz Breakout (one run a day since Dec 2 2026)
    ['blitz', 'new', {}, {st: 'One run a day', chip: null, mark: 'BETA', label: 'Blitz Breakout (beta). One run a day.' + TO_GO}],
    ['blitz', 'done', {}, {st: '812 yds · 3rd of 6', chip: CHIP('812 YDS'), mark: 'BETA', label: 'Blitz Breakout (beta). Played today: 812 yards, 3rd of 6.'}],
    ['blitz', 'done', {sigs: {blitz: M.signal('passed', {by: 'Mason'})}}, {st: 'Mason passed you', hot: true, chip: CHIP('PASSED', 'wait'), dot: 'wait', mark: 'BETA', label: 'Blitz Breakout (beta). Mason passed you.'}],
    // Keepfall
    ['keep', 'new', {}, {st: 'Build a kingdom', chip: null, mark: 'NEW', label: 'Keepfall (new). Build a kingdom.'}],
    ['keep', 'started', {...opened('keep'), facts: {keep: {castle: 4, up: 0}}}, {st: 'Castle level 4', chip: null, mark: '', label: 'Keepfall. Castle level 4.'}],
    ['keep', 'started', {...opened('keep'), facts: {keep: {castle: 4, up: NOW + 2 * HOUR + 10 * MIN}}}, {st: 'Upgrade in 2h 10m', chip: null, label: 'Keepfall. Upgrade in 2 hours 10 minutes.'}],
    ['keep', 'started', {...opened('keep'), facts: {keep: {castle: 4, up: NOW - MIN}}, sigs: {keep: M.signal('upgrade')}}, {st: 'Upgrade done', hot: true, chip: CHIP('BUILT'), dot: 'wait', label: 'Keepfall. Upgrade done.'}],
    ['keep', 'started', {...opened('keep'), facts: {keep: {castle: 4, up: 0}}, sigs: {keep: M.signal('raid', {n: 1, by: 'Mason'})}}, {st: 'Raided by Mason', hot: true, chip: CHIP('RAIDED', 'wait'), dot: 'wait', label: 'Keepfall. Raided by Mason.'}],
    ['keep', 'started', {...opened('keep'), sigs: {keep: M.signal('raid', {n: 2})}}, {st: 'Raided 2 times', hot: true, chip: CHIP('RAIDED', 'wait'), dot: 'wait'}],
    // the Media Room
    ['media', 'new', {}, {st: 'Videos', chip: null, mark: 'NEW', label: 'Media Room (new). Videos.'}],
    ['media', 'new', {now: new Date(2026, 11, 8, 9).getTime()}, {st: 'Videos', mark: '', label: 'Media Room. Videos.'}],
    ['media', 'started', {...opened('media'), facts: {media: {continuing: true}}}, {st: 'Continue watching', chip: null, mark: 'NEW', label: 'Media Room (new). Continue watching.'}],
    ['media', 'started', {...opened('media'), episodes: [{...PRESS, w: {t: 120, d: 600, at: NOW - HOUR, done: false}}]}, {st: 'Continue watching'}],
    ['media', 'started', {...opened('media'), episodes: [{...PRESS, w: {t: 0, d: 600, at: NOW - HOUR, done: true}}]}, {st: 'Videos'}],
    ['media', 'started', {...opened('media'), sigs: {media: M.signal('presser', {item: PRESS})}}, {st: 'New press conference', hot: true, chip: CHIP('NEW VIDEO', 'wait'), dot: 'wait', label: 'Media Room (new). New press conference: Jayton Faces the Media.'}]
  ];
  await t('words', `every game in every state says what the spec's table says (${WORDS.length} tiles)`, () => {
    WORDS.forEach(([id, name, more, want]) => {
      const inp = world({...more, kinds: {[id]: name}}), got = M.statusOf(inp, id), tag = `${id} ${name} ${JSON.stringify(more).slice(0, 60)}`;
      assert.equal(got.name, GAMES.find(g => g.id === id).name, tag);
      Object.entries({hot: false, dot: '', ...want}).forEach(([k, v]) => assert.deepEqual(got[k], v, `${tag}: ${k}`));
      assert.match(got.label, /^[^.]+\. .+\.$/, tag + ': a label of sentences');
      // (Dec 2 2026: nothing under a game's tile but Rivals' and Keepfall's notifications; the words stay in its label)
      assert.equal(got.note, (id === 'dynasty' || id === 'keep') && got.hot ? got.st : '', tag + ': the line under the tile');
      // and the tile in the plan is the same tile
      const p = M.arrange(inp), x = p.rows.flatMap(r => r.cells).find(c => c.kind === 'game' && c.key === id);
      if (x) ['st', 'note', 'hot', 'chip', 'mark', 'dot', 'bar', 'label'].forEach(k => assert.deepEqual(x[k], got[k], `${tag}: the plan's ${k}`));
      else assert.ok(p.hero.id === id || id === 'media', tag + ': not in a row only as the hero (the Media Room: never a tile)');
    });
    // every game and every state of the table is there
    const seen = new Set(WORDS.map(w => `${w[0]} ${w[1]}`));
    IDS.forEach(id => Object.keys(ST[id]).forEach(k => assert(seen.has(`${id} ${k}`), `${id} ${k} is checked`)));
  });
  await t('words', 'a mark is one of TEST, BETA, NEW; a sandbox says so; a daily tile carries no time, its label does', () => {
    const test = M.statusOf(world({states: {kick: {...ST.kick.started, test: true}, blitz: {...ST.blitz.new, test: true}}}), 'kick');
    assert.deepEqual([test.mark, test.label], ['TEST', 'Kick It. Test play. 4 made, 1 missed so far.' + TO_GO]);
    assert.equal(M.statusOf(world({states: {blitz: {...ST.blitz.new, test: true}}}), 'blitz').mark, 'TEST', 'before BETA');
    assert.equal(M.statusOf(world(), 'blitz').mark, 'BETA', 'BETA: Blitz, a daily game in beta');
    assert.equal(M.statusOf(world(opened('keep')), 'keep').mark, '', 'opened, a game that goes on is no longer new');
    assert.equal(M.statusOf(world(), '17-0').mark, '', 'a daily game is never NEW for not being opened');
    IDS.forEach(id => assert.doesNotMatch(M.statusOf(world(), id).st, /\d+h|\dm\b/, `${id}'s line has no countdown`));
    assert.equal(M.statusOf(world({left: 12 * MIN}), 'kick').label, 'Kick It. One round of kicks. 12 minutes to go.');
    assert.equal(M.statusOf(world(), 'nope'), null);
    assert.equal(M.statusOf(world({visitor: true}), 'dynasty'), null, 'a game this phone hasn\'t got has no tile');
  });
  await t('words', 'a core not in yet shows its tile as it last stood today (rec.k), else as new; the plan hands back what to keep', () => {
    const k = {'17-0': {d: '2026-12-02', kind: 'done', st: '14–3 · 3rd of 6', chip: '14–3', gold: 0}, kick: {d: '2026-12-02', kind: 'started', st: '4 made, 1 missed', chip: 'IN PROGRESS', gold: 0},
      drill: {d: '2026-12-02', kind: 'done', st: '17–0', chip: '17–0', gold: 1}};
    const pending = {kind: 'new', pending: true, turns: true, board: 'loading', rows: []};
    const cold = world({kinds: {puzzles: 'done'}, states: {'17-0': pending, drill: pending, kick: pending, return: pending, blitz: pending}, rec: {k, last: OLD}});
    const a = M.statusOf(cold, '17-0'), b = M.statusOf(cold, 'kick'), d = M.statusOf(cold, 'drill'), r = M.statusOf(cold, 'return');
    assert.deepEqual([a.st, a.chip, a.label], ['14–3 · 3rd of 6', CHIP('14–3'), '17–0. 14–3 · 3rd of 6.']);
    assert.deepEqual([b.st, b.chip, b.label], ['4 made, 1 missed', CHIP('IN PROGRESS'), 'Kick It. 4 made, 1 missed.' + TO_GO]);
    assert.deepEqual(d.chip, CHIP('17–0', 'neutral', true), 'gold kept');
    assert.deepEqual([r.st, r.chip], ['One kickoff a day', null], 'nothing kept: new');
    const p = M.arrange(cold);
    assert.equal(p.hero.id, 'kick', 'under way as it last stood: it leads from the first frame'); assert.equal(p.hero.tier, 3);
    assert.deepEqual(texts(p.hero), ['4 made, 1 missed · 5h 12m to go']);
    assert.deepEqual(keys(p, 'daily'), ['return', 'blitz', 'puzzles', '17-0', 'drill']);
    assert.deepEqual(p.cache, {}, 'nothing to keep while they\'re all on their way');
    // once they answer, the real state wins and is what to keep
    const warm = world({kinds: {puzzles: 'done', '17-0': 'done', kick: 'started'}, states: {return: pending, blitz: pending, drill: {...ST.drill.new, test: true}}, rec: {k, last: OLD}});
    assert.deepEqual(M.arrange(warm).cache, {'17-0': {kind: 'done', st: '14–3 · 3rd of 6', chip: '14–3', gold: 0}, kick: {kind: 'started', st: '4 made, 1 missed', chip: 'IN PROGRESS', gold: 0}},
      'the core games that have answered; not one in its sandbox, not one still on its way, never Daily Puzzles or a game that goes on');
    assert.deepEqual(M.arrange(world({states: {'17-0': ST['17-0'].perfect}})).cache['17-0'], {kind: 'done', st: '17–0 · 1st of 6', chip: '17–0', gold: 1});
    assert.deepEqual(M.arrange(world({states: {blitz: ST.blitz.done}})).cache.blitz, {kind: 'done', st: '812 yds · 3rd of 6', chip: '812 YDS', gold: 0}, 'Blitz too, a daily game');
    assert.equal(M.statusOf(world({states: {'17-0': ST['17-0'].new}, rec: {k}}), '17-0').st, 'One lineup a day', 'kept words never stand in for a core that has answered');
    // the kept entry handed in as the state itself reads the same, and isn't kept again
    const direct = world({kinds: {puzzles: 'done'}, states: {'17-0': k['17-0'], drill: k.drill, kick: k.kick, return: pending, blitz: pending}, rec: {last: OLD}});
    assert.deepEqual(M.arrange(direct), {...M.arrange(cold), cache: {}});
    assert.deepEqual(M.arrange(direct).rows, p.rows);
    // a kept kind that isn't a game's (a stored 'loading', a made-up one) is no state
    assert.equal(M.statusOf(world({states: {kick: pending}, rec: {k: {kick: {kind: 'loading', st: 'x', chip: 'Y', gold: 1}}}}), 'kick').st, 'One round of kicks');
  });

  // =================================================================== 5. A game as the hero, and its Play
  await t('hero', 'the countdown is its own part of a line (ticked in place), gold under an hour; a line without one is one part', () => {
    const h = plan({kinds: {puzzles: 'started'}}).hero;
    assert.deepEqual(h.status, [{text: '2 of 4 puzzles left · 5h 12m to go', parts: [{t: '2 of 4 puzzles left · '}, {t: '5h 12m', cd: true, soon: false}, {t: ' to go'}]}]);
    assert.equal(h.eyebrow, 'FINISH TODAY’S PUZZLES');
    assert.deepEqual(h.play, {label: 'Continue', aria: 'Continue Daily Puzzles', disabled: false, to: {kind: 'play', id: 'puzzles'}});
    assert.deepEqual(h.foot, {bar: ST.puzzles.started.bar, marks: []});
    assert.deepEqual(h.more, {kind: 'hub', id: 'puzzles', icon: 'trophy', aria: 'Daily Puzzles: leaderboard and more'});
    assert.deepEqual([h.art, h.artPos, h.bg, h.gc, h.announce], [GAMES[0].tile, '50% 0', GAMES[0].bg, ACCENT.puzzles, 'Up next: Daily Puzzles']);
    const soon = plan({kinds: {puzzles: 'started'}, left: 59 * MIN}).hero.status[0];
    assert.deepEqual(soon.parts[1], {t: '59m', cd: true, soon: true});
    const end = row(plan({kinds: ALL_DONE, rec: {last: OLD}}), 'daily').meta;
    assert.deepEqual(end.parts, [{t: 'New games in '}, {t: '5h 12m', cd: true, soon: false}], 'a countdown at the end of a line');
    assert.deepEqual(plan({kinds: {puzzles: 'loading'}}).hero.status[0].parts, [{t: 'Getting today’s puzzles…'}]);
  });
  await t('hero', 'a sandbox says TEST PLAY, and Daily Puzzles\' Play goes to the test day\'s card', () => {
    const h = plan({states: {puzzles: {...ST.puzzles.started, test: true}}}).hero;
    assert.deepEqual([h.eyebrow, h.test, h.foot.marks], ['TEST PLAY · FINISH TODAY’S PUZZLES', true, ['TEST']]);
    assert.deepEqual(h.play, {label: 'Test day', aria: 'Test day: Daily Puzzles', disabled: false, to: {kind: 'path', path: '/puzzles/daily', id: 'puzzles'}});
    const k = plan({kinds: {puzzles: 'done'}, states: {kick: {...ST.kick.started, test: true}}}).hero;
    assert.deepEqual([k.id, k.eyebrow, k.test, k.play.label], ['kick', 'TEST PLAY · PICK UP WHERE YOU LEFT OFF', true, 'Continue']);
    assert.equal(plan().hero.test, false);
  });
  await t('hero', 'every game has its page worded (plan.pages): the hero is its own page with the rule that chose it', () => {
    const p = plan({kinds: {puzzles: 'done', '17-0': 'done', drill: 'lost', kick: 'started', return: 'done'}, rec: {last: {keep: NOW - DAY}}, facts: {keep: {castle: 4, up: 0}},
      sigs: {return: M.signal('passed', {by: 'Mason'})}});
    assert.deepEqual(Object.keys(p.pages), IDS);
    const {tier, announce, ...own} = p.hero;
    assert.deepEqual(own, p.pages[p.hero.id]);
    assert.deepEqual([tier, announce], [3, 'Up next: Kick It']);
    const pg = id => [p.pages[id].eyebrow, ...texts(p.pages[id]), p.pages[id].play.label];
    assert.deepEqual(pg('puzzles'), ['DONE FOR TODAY', '740 of 800 · All-Pro · 2nd of 6 today', 'New puzzles in 5h 12m', 'See results']);
    assert.deepEqual(pg('17-0'), ['PLAYED TODAY', '14–3 · 3rd of 6 today', 'New board in 5h 12m', 'See your season']);
    assert.deepEqual(pg('drill'), ['PLAYED TODAY', 'Lost 17–21 · 4th of 4 today', 'Next drill in 5h 12m', 'See the game']);
    assert.deepEqual(pg('return'), ['PLAYED TODAY', 'Mason passed you · now 1st of 5 today', 'Next kickoff in 5h 12m', 'See your return']);
    assert.deepEqual(pg('keep'), ['JUMP BACK IN', 'Castle level 4', 'Play']);
    assert.deepEqual(pg('dynasty'), ['NEW', 'Card battles', 'Play']);
    assert.deepEqual(pg('blitz'), ['STILL TO PLAY TODAY', 'One run a day · 5h 12m to go', 'Play']);
    assert.deepEqual(pg('media'), ['NEW', 'Every press conference and Happy Meal', 'Watch']);
    assert.deepEqual(p.pages['17-0'].play, {label: 'See your season', aria: 'See your season: 17–0', disabled: false, to: {kind: 'play', id: '17-0'}});
    assert.deepEqual(plan({kinds: {kick: 'done'}}).pages.kick.play.label, 'See your kicks');
    assert.deepEqual(IDS.map(id => (p.pages[id].more || {}).icon || null), ['trophy', 'info', 'trophy', 'trophy', 'trophy', 'trophy', 'trophy', 'info', null], 'a trophy for a board, info for Rivals and Keepfall, none for the Media Room');
    IDS.forEach(id => assert.deepEqual(M.playOf(world({kinds: {puzzles: 'done', kick: 'started'}}), id), plan({kinds: {puzzles: 'done', kick: 'started'}}).pages[id].play, `playOf(${id})`));
    assert.equal(M.playOf(world(), 'nope'), null);
  });
  await t('hero', 'signal(k, extra) fills in a signal\'s weight and words; Rivals\' live one comes only from `live`', () => {
    assert.deepEqual(M.signal('raid', {n: 1, by: 'Mason', at: 5}), {n: 1, by: 'Mason', at: 5, k: 'raid', w: 80, text: 'Raided by Mason'});
    assert.equal(M.signal('raid', {n: 2, by: 'Mason'}).text, 'Raided 2 times');
    assert.equal(M.signal('raid').text, 'Raided');
    assert.deepEqual(M.signal('passed', {by: 'Ryan S'}), {by: 'Ryan S', k: 'passed', w: 60, text: 'Ryan S passed you'});
    assert.deepEqual([M.signal('presser').text, M.signal('upgrade').text, M.signal('pack').text], ['New press conference', 'Upgrade done', 'Free pack ready']);
    assert.equal(M.signal('pack', {text: 'A pack!'}).text, 'A pack!');
    assert.equal(M.signal('constructor'), null); assert.equal(M.signal('nope'), null);
    assert.deepEqual(M.liveSignal({k: 'challenge', id: 'lv1', from: 'm_mason', name: 'Mason'}), {battle: false, name: 'Mason', id: 'lv1', k: 'live', w: 100, text: 'Challenge from Mason'});
    assert.equal(M.liveSignal({k: 'battle', id: 'lv1', o: 'm_mason', name: 'Mason'}).text, 'Battle with Mason');
    assert.equal(M.liveSignal(null), null); assert.equal(M.liveSignal({k: 'nope'}), null);
    // a made-up live signal passed in as a game's signal is no signal; a thing that isn't one is none
    const p = plan({rec: {last: {dynasty: NOW - DAY, keep: NOW - DAY}}, sigs: {dynasty: {k: 'live', w: 100, text: 'Challenge from Nobody'}, keep: {k: 'constructor', w: 999, text: 'x'}, blitz: 'raid'}});
    assert.deepEqual([cell(p, 'anytime', 'dynasty').hot, cell(p, 'anytime', 'keep').hot, cell(p, 'daily', 'blitz').hot], [false, false, false]);
    // a signal without its weight or words gets them
    const bare = plan({rec: {last: {keep: NOW - DAY, dynasty: NOW - HOUR}}, sigs: {keep: {k: 'upgrade'}}});
    assert.deepEqual([keys(bare, 'anytime'), cell(bare, 'anytime', 'keep').st], [['keep', 'dynasty'], 'Upgrade done'], 'and it leads its row, ahead of the more recent');
  });

  // =================================================================== 6. The rows
  await t('rows', 'Play anytime: what\'s waiting first (the heavier before the lighter), then the opened (the latest first), then the never opened, then GAMES order', () => {
    assert.deepEqual(keys(plan({rec: {last: {dynasty: NOW - 3 * DAY, keep: NOW - 2 * DAY}}}), 'anytime'), ['keep', 'dynasty']);
    assert.deepEqual(keys(plan({rec: {last: {dynasty: NOW - DAY, keep: NOW - 2 * DAY}}}), 'anytime'), ['dynasty', 'keep']);
    assert.deepEqual(keys(plan({rec: {last: {dynasty: NOW - DAY, keep: NOW - 2 * DAY}}, sigs: {dynasty: M.signal('pack'), keep: M.signal('raid', {n: 1})}}), 'anytime'), ['keep', 'dynasty']);
    assert.deepEqual(keys(plan({rec: {last: {dynasty: 1, keep: 1}}}), 'anytime'), ['dynasty', 'keep'], 'opened, when isn\'t known: GAMES order');
    const one = plan({rec: {last: {keep: NOW - DAY}}});
    assert.deepEqual(keys(one, 'anytime'), ['keep', 'dynasty']);
    assert.equal(row(one, 'anytime').meta, null);
    // a signal leads it, opened or not
    const sig = plan({rec: {last: {dynasty: NOW - DAY}}, sigs: {keep: M.signal('raid', {n: 1, by: 'Mason'})}});
    assert.deepEqual(keys(sig, 'anytime'), ['keep', 'dynasty']);
    // never opened: the just released first
    const early = plan({now: new Date(2026, 10, 20, 12).getTime()}); // (Nov 20: Rivals is still just released)
    assert.deepEqual(keys(early, 'anytime'), ['dynasty', 'keep']);
    const g2 = GAMES.map(g => (g.id === 'keep' ? {...g, fresh: '2026-12-20'} : g));
    assert.deepEqual(keys(M.arrange({...world(), games: g2}), 'anytime'), ['keep', 'dynasty'], 'a game just released leads the never opened');
  });
  await t('rows', 'Daily games: the ones to play (under way first, the latest opened; then the most played; then GAMES order), then the played (PASSED first, then GAMES order)', () => {
    const p = plan({kinds: {'17-0': 'started', return: 'started'}, rec: {last: {return: NOW - MIN, '17-0': NOW - HOUR}, n: {kick: 9, drill: 2, '17-0': 1}}});
    assert.deepEqual(keys(p, 'daily'), ['return', '17-0', 'kick', 'drill', 'blitz']);
    const d = plan({kinds: {...ALL_DONE, puzzles: 'started'}, sigs: {return: M.signal('passed', {by: 'Mason'}), drill: M.signal('passed', {by: 'Jayton'})}});
    assert.deepEqual(keys(d, 'daily'), ['drill', 'return', '17-0', 'kick', 'blitz'], 'two passed: GAMES order between them');
    assert.equal(row(d, 'daily').meta.text, 'New games in 5h 12m', 'nothing left (the hero aside): the countdown to the next');
    const h = plan({kinds: {puzzles: 'done', '17-0': 'done'}});
    assert.equal(h.hero.id, 'drill');
    assert.deepEqual(keys(h, 'daily'), ['kick', 'return', 'blitz', 'puzzles', '17-0']);
    assert.deepEqual(row(h, 'daily').cells.map(x => x.fin), [false, false, false, true, true], 'fin: finished today');
    assert.equal(row(h, 'daily').meta.text, '3 left · resets in 5h 12m');
  });
  await t('rows', 'the first row\'s first four tiles load eagerly', () => {
    const p = plan();
    assert.deepEqual(p.rows.flatMap(r => r.cells).filter(x => x.eager).map(x => x.key), ['17-0', 'drill', 'kick', 'return'], 'Daily games\' four');
    const q = plan({kinds: ALL_DONE, rec: {last: {keep: NOW - 10 * DAY}}});
    assert.deepEqual(q.rows[0].id, 'daily');
    assert.equal(q.hero.id, 'puzzles', '(Daily Puzzles leads, done for today: the Media Room never does)');
    assert.deepEqual(q.rows.flatMap(r => r.cells).filter(x => x.eager).map(x => x.key), ['17-0', 'drill', 'kick', 'return'], 'only the first row that has tiles');
    const only = M.arrange({...world({rec: {last: {keep: NOW - 10 * DAY}}}), games: GAMES.filter(g => g.kind !== 'daily' || g.id === 'puzzles')});
    assert.deepEqual(only.rows.flatMap(r => r.cells).filter(x => x.eager).map(x => x.key), ['keep', 'dynasty'], 'no daily row: Play anytime\'s');
    assert.deepEqual(plan({rec: {pins: ['kick']}, kinds: ALL_DONE}).rows.flatMap(r => r.cells).filter(x => x.eager).map(x => x.key).length <= 4, true);
  });
  await t('rows', 'a tile carries its picture, its accent, where it goes and a key: the id in its row, fav:<id> in Favorites', () => {
    const p = plan({rec: {pins: ['kick']}});
    const x = cell(p, 'daily', 'kick'), f = cell(p, 'pins', 'fav:kick'), kick = GAMES.find(g => g.id === 'kick');
    assert.deepEqual([x.kind, x.id, x.row, x.art, x.gc, x.to, x.pinned], ['game', 'kick', 'daily', kick.tile, ACCENT.kick, {kind: 'hub', id: 'kick'}, true]);
    assert.deepEqual([f.kind, f.id, f.row, f.art, f.to, f.pinned, f.star], ['game', 'kick', 'pins', kick.tile, {kind: 'hub', id: 'kick'}, true, false]);
    assert.deepEqual(cell(p, 'watch', 'latest').to, {kind: 'path', path: '/puzzles/media'});
    assert.deepEqual(row(p, 'watch').all, {label: 'See all', aria: 'Open the Media Room', to: {kind: 'path', path: '/puzzles/media'}});
    assert.equal(M.arrange({...world(), accent: undefined}).hero.gc, '', 'no accents given: none carried');
    const all = p.rows.flatMap(r => r.cells).map(c => c.key);
    assert.equal(new Set(all).size, all.length, 'every key once');
  });
  await t('rows', 'shapeOf: the hero, and each row\'s cells in order; cellSig: what a tile shows', () => {
    const a = plan({kinds: {kick: 'started'}}), b = plan({kinds: {kick: 'started'}, left: LEFT - MIN}), c = plan({kinds: {kick: 'done'}});
    assert.equal(a.shape, 'puzzles@1|daily:kick,17-0,drill,return,blitz|anytime:dynasty,keep|pins:tip|watch:latest');
    assert.equal(M.shapeOf(a), a.shape);
    assert.equal(b.shape, a.shape, 'a minute on: the same shape');
    assert.notEqual(c.shape, a.shape, 'a game finished: another (it moves after the ones to play)');
    assert.equal(c.shape, 'puzzles@1|daily:17-0,drill,return,blitz,kick|anytime:dynasty,keep|pins:tip|watch:latest');
    assert.notEqual(M.cellSig(cell(b, 'daily', 'kick')), M.cellSig(cell(a, 'daily', 'kick')), 'its label has the time to go');
    assert.equal(M.cellSig(cell(b, 'anytime', 'keep')), M.cellSig(cell(a, 'anytime', 'keep')), 'a tile that says the same has the same signature');
    assert.notEqual(M.cellSig(cell(plan({rec: {pins: ['keep']}}), 'anytime', 'keep')), M.cellSig(cell(a, 'anytime', 'keep')), 'a star is a change');
    assert.equal(M.shapeOf(null), '-|');
    assert.equal(M.cellSig(null), '');
  });

  // =================================================================== 7. The Media Room's section
  await t('watch', 'the Media Room is its own section: one card, the newest video (the latest week\'s press conference), and See all', () => {
    const ep = (id, kind, week, w, year = 2026) => ({id, kind, title: `T ${id}`, line: `L ${id}`, badge: kind === 'press' ? `WK ${week}` : '#1', poster: `p/${id}.jpg`, week, year, w});
    const part = (t, d, at) => ({t, d, at, done: false});
    const list = [ep('press:2026-w11', 'press', 11, null), ep('press:2026-w12', 'press', 12, null), ep('press:2025-w14', 'press', 14, null, 2025),
      ep('meal:evan', 'meal', undefined, part(60, 95, NOW - HOUR))];
    assert.equal(M.latestOf(list).id, 'press:2026-w12', 'the latest week of the newest season');
    assert.equal(M.latestOf([list[3], ep('meal:mason', 'meal')]).id, 'meal:evan', 'no press conference: the first there is');
    assert.equal(M.latestOf(null), null); assert.equal(M.latestOf([null, {}, {id: 5}]), null);
    const p = plan({episodes: list});
    assert.deepEqual(keys(p, 'watch'), ['latest'], 'only the newest video: the rest are gone');
    assert.equal(row(p, 'watch').title, 'Media Room');
    assert.deepEqual(cell(p, 'watch', 'latest'), {kind: 'latest', key: 'latest', row: 'watch', eager: false, gc: ACCENT.media || '', id: 'press:2026-w12', eyebrow: 'LATEST VIDEO',
      name: 'T press:2026-w12', st: 'Week 12', sub: 'L press:2026-w12', mark: 'WK 12', dot: '', share: 0, go: 'Watch', poster: 'p/press:2026-w12.jpg', artPos: '50% 30%',
      label: 'Latest video: T press:2026-w12. Week 12. L press:2026-w12.', to: {kind: 'path', path: '/puzzles/media?v=press:2026-w12'}});
    const on = cell(plan({episodes: [{...list[1], w: part(300, 900, NOW - HOUR)}]}), 'watch', 'latest');
    assert.deepEqual([on.st, on.go, on.share.toFixed(3), on.label], ['Week 12 · 10 min left', 'Resume', '0.333', 'Latest video: T press:2026-w12. Week 12. L press:2026-w12. 10 minutes left.']);
    const seen = cell(plan({episodes: [{...list[1], w: {t: 0, d: 600, at: NOW - DAY, done: true}}]}), 'watch', 'latest');
    assert.deepEqual([seen.st, seen.share, seen.go], ['Week 12 · Watched', 1, 'Watch']);
    // new: the press conference signal on that video
    const fresh = cell(plan({episodes: list, sigs: {media: M.signal('presser', {item: list[1]})}}), 'watch', 'latest');
    assert.deepEqual([fresh.eyebrow, fresh.dot, fresh.label.slice(0, 10)], ['NEW VIDEO', 'wait', 'New video:']);
    assert.equal(cell(plan({episodes: list, sigs: {media: M.signal('presser', {item: list[0]})}}), 'watch', 'latest').dot, '', 'a signal for another video: not this card\'s');
    // before the videos are in: the Media Room itself, under the same key (a newer video is written over it in place)
    const wait = cell(plan(), 'watch', 'latest'), media = GAMES.find(g => g.id === 'media');
    assert.deepEqual([wait.id, wait.eyebrow, wait.name, wait.st, wait.go, wait.poster, wait.to.path], ['', 'MEDIA ROOM', 'Media Room', 'Press conferences and Happy Meals', 'Open', media.tile, '/puzzles/media']);
    assert.equal(plan().shape.split('|').pop(), plan({episodes: list}).shape.split('|').pop(), 'the same shape before and after');
    assert.notEqual(M.cellSig(wait), M.cellSig(cell(p, 'watch', 'latest')));
    // a phone without the Media Room has no section
    assert.equal(row(M.arrange({...world({episodes: list}), games: GAMES.filter(g => g.id !== 'media')}), 'watch'), null);
  });

  // =================================================================== 8. The partition, over random inputs
  await t('partition', `every game but the hero's is in exactly one status row, whatever comes in (${RUNS} random worlds)`, () => {
    let seed = 20261202;
    const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let x = Math.imul(seed ^ seed >>> 15, 1 | seed); x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x; return ((x ^ x >>> 14) >>> 0) / 4294967296; };
    const one = a => a[Math.floor(rnd() * a.length)], maybe = (p, v) => (rnd() < p ? v() : undefined);
    const tiers = new Set(), rowsSeen = new Set();
    for (let i = 0; i < RUNS; i++) {
      // (now and then Keepfall just released, so rule 6, a new game never opened, has a game to lead: since Dec 2 2026 only
      // Rivals and Keepfall can, and neither is new on Dec 2)
      const fresh = rnd() < .15, visitor = rnd() < .2, games = gamesFor(visitor).filter(() => rnd() < .97).map(g => (fresh && g.id === 'keep' ? {...g, fresh: '2026-12-20'} : g)), kinds = {};
      if (!games.length) continue;
      IDS.forEach(id => { kinds[id] = one(Object.keys(ST[id])); });
      if (rnd() < .5) Object.assign(kinds, ALL_DONE); // (half the time the day's played, so the later rules get their turn)
      const states = pick(kinds);
      IDS.forEach(id => {
        if (CORE.includes(id) && rnd() < .15) states[id] = {kind: 'new', pending: true};
        if (rnd() < .05) states[id] = {...states[id], test: true};
        if (rnd() < .03) delete states[id];
        if (rnd() < .02) states[id] = {kind: one(['coming-soon', 'weird', undefined])};
      });
      const when = () => one([undefined, 0, 1, NOW - MIN, NOW - DAY, NOW - 3 * DAY, NOW - 8 * DAY, NOW - 40 * DAY]);
      const last = {}, n = {}, k = {}, sigs = {}, facts = {};
      IDS.forEach(id => { last[id] = when(); n[id] = maybe(.5, () => Math.floor(rnd() * 20)); });
      CORE.forEach(id => { if (rnd() < .3) k[id] = {d: '2026-12-02', kind: one(['new', 'started', 'done']), st: 'kept', chip: one(['', 'IN PROGRESS', '7 MADE']), gold: one([0, 1])}; });
      IDS.forEach(id => { if (rnd() < .25) sigs[id] = one([M.signal('raid', {n: one([1, 2]), by: 'Mason', at: NOW - HOUR}), M.signal('passed', {by: 'Mason'}), M.signal('presser', {item: PRESS}), M.signal('upgrade'), M.signal('pack'), {k: 'nope'}, null, 'x']); });
      if (rnd() < .4) facts.dynasty = {ladder: one([0, 1, 12, 30, 31])};
      if (rnd() < .4) facts.keep = {castle: one([0, 1, 9]), up: one([0, NOW - MIN, NOW + HOUR])};
      if (rnd() < .4) facts.blitz = {best: one([0, 2431]), lv: one([0, 7]), title: one(['', 'Starter']), today: one([0, 812]), place: one([null, {rank: 2, of: 4}])};
      const pins = IDS.filter(() => rnd() < .2).sort(() => rnd() - .5);
      const eps = Array.from({length: Math.floor(rnd() * 9)}, (_, j) => ({id: 'press:2026-w' + (12 - j), kind: 'press', title: 'T' + j, line: 'L', badge: 'WK ' + (12 - j), poster: 'p.jpg', week: 12 - j, year: 2026,
        w: one([null, null, {t: 100, d: 600, at: NOW - j * HOUR, done: false}, {t: 0, d: 600, at: NOW, done: true}])}));
      const input = {games, states, sigs, rec: {...REC0, pins, last, n, k, tip: one([0, 1])}, facts, newDay: rnd() < .08, allDay: maybe(.1, () => true), hero: maybe(.5, () => true), now: NOW, left: one([LEFT, 30 * MIN, 0, DAY]),
        live: maybe(.2, () => one([{k: 'challenge', id: 'lv1', from: 'm_mason', name: 'Mason'}, {k: 'battle', id: 'lv2', o: 'm_mason', name: 'Mason'}, {k: 'nope'}])), episodes: eps, accent: ACCENT};
      let p;
      try { p = M.arrange(frozen(input)); } catch (e) { throw new Error(`world ${i} threw: ${e.stack}\n${JSON.stringify(input).slice(0, 600)}`); }
      const tag = `world ${i}`;
      try {
        if (input.hero) assert(p.hero && games.some(g => g.id === p.hero.id), 'a hero, one of this phone\'s games');
        else assert(p.hero === null && p.shape.startsWith('-|'), 'no hero as shipped: every game in its row');
        partition(p, games);
        // the rows: in their order, none empty, none twice
        const order = p.rows.map(r => M.ROWS.findIndex(x => x.id === r.id));
        assert.deepEqual(order, [...new Set(order)].sort((a, b) => a - b)); assert(!order.includes(-1));
        p.rows.forEach(r => assert(r.cells.length > 0 && r.title, `${r.id} has cells and a title`));
        // Favorites: exactly the pins this phone has, in order
        assert.deepEqual(keys(p, 'pins').filter(x => x !== 'tip'), pins.filter(id => games.some(g => g.id === id && g.kind !== 'watch')).map(id => 'fav:' + id));
        // keys once each; one video card at most, whole; game tiles only for this phone's games
        const cells = p.rows.flatMap(r => r.cells), ks = cells.map(c => c.key);
        assert.equal(new Set(ks).size, ks.length, 'every key once');
        const lv = cells.filter(c => c.kind === 'latest');
        assert(lv.length <= 1 && lv.every(c => c.row === 'watch' && c.name && c.poster && c.go && /\.$/.test(c.label) && c.to.path.startsWith('/puzzles/media')), JSON.stringify(lv));
        cells.filter(c => c.kind === 'game').forEach(c => {
          assert(games.some(g => g.id === c.id) && c.name && c.art && c.st && /\.$/.test(c.label), `${c.key} is whole: ${JSON.stringify(c).slice(0, 200)}`);
          assert(['', 'TEST', 'BETA', 'NEW'].includes(c.mark) && ['', 'live', 'wait'].includes(c.dot) && (!c.chip || (c.chip.text && ['neutral', 'wait', 'live'].includes(c.chip.tone))));
          assert(!(c.star && (c.dot || c.row === 'pins')), 'a star only where there\'s no dot, outside Favorites');
          assert.equal(c.hot, !!c.dot, 'a signal\'s line and its dot go together');
        });
        // rule 1 holds whatever else is going on
        const pz = games.some(g => g.id === 'puzzles') ? (states.puzzles || {}).kind : null;
        if (input.hero && pz && (pz !== 'done' || input.newDay || input.allDay)) assert.equal(p.hero.id, 'puzzles', 'Daily Puzzles leads until it\'s finished');
        if (input.hero) {
        if (p.hero.tier === 2) assert(input.live && input.live.k !== 'nope' && games.some(g => g.id === 'dynasty') && p.hero.id === 'dynasty');
        if (p.hero.tier === 3 || p.hero.tier === 5) assert(DAILY.includes(p.hero.id) && p.hero.id !== 'puzzles');
        if (p.hero.tier === 6 || p.hero.tier === 7) assert(!DAILY.includes(p.hero.id));
        // the hero's whole, and the plan is plain data with no hole in its words
        assert(p.hero.eyebrow && p.hero.name && p.hero.status.length && p.hero.play.label && p.hero.play.aria && p.hero.art && p.hero.bg !== undefined);
        assert.equal(p.hero.play.disabled, !p.hero.play.to);
        tiers.add(p.hero.tier);
        }
        const json = JSON.stringify(p);
        assert.doesNotMatch(json, /undefined|NaN|\[object|null yds|Infinity/, 'no hole in its words');
        assert.deepEqual(JSON.parse(json), p, 'plain data');
        assert.deepEqual(M.arrange(clone(input)), p, 'the same again');
        assert.equal(p.shape, M.shapeOf(p));
        Object.keys(p.cache).forEach(id => assert(CORE.includes(id) && !(states[id] || {}).pending && !(states[id] || {}).test, `${id} kept`));
        p.rows.forEach(r => rowsSeen.add(r.id));
      } catch (e) { e.message = `${tag}: ${e.message}\n  hero ${p.hero && p.hero.id}@${p.hero && p.hero.tier}; ${p.shape}\n  ${JSON.stringify({kinds, newDay: input.newDay, allDay: input.allDay, live: input.live, last, sigs}).slice(0, 700)}`; throw e; }
    }
    assert.deepEqual([...tiers].sort(), [1, 2, 3, 4, 5, 6, 7, 8], 'the worlds reached every rule');
    assert.deepEqual([...rowsSeen].sort(), ['anytime', 'daily', 'pins', 'watch'], 'and every row');
  });
  await t('partition', 'nothing to arrange is arranged without a fuss', () => {
    [undefined, null, {}, {games: []}, {games: null, states: null, rec: null, sigs: null, facts: null, episodes: null}].forEach(inp => {
      const p = M.arrange(inp);
      assert.deepEqual([p.hero, p.rows.filter(r => r.id !== 'pins'), p.ids], [null, [], []]);
    });
    const lone = M.arrange({games: [{id: 'kick', name: 'Kick It', kind: 'daily'}], now: NOW, left: LEFT, hero: true});
    assert.deepEqual(M.arrange({games: [{id: 'kick', name: 'Kick It', kind: 'daily'}], now: NOW, left: LEFT}).rows.map(r => r.id + ':' + r.cells.map(c => c.key)), ['daily:kick', 'pins:tip'], 'no hero: it\'s in its row');
    assert.deepEqual([lone.hero.id, lone.hero.tier, lone.hero.play.label], ['kick', 5, 'Play']);
    const odd = M.arrange({games: [{id: 'x', name: 'X'}, {id: 'y', name: 'Y', kind: 'daily'}], states: {y: {kind: 'done'}}, now: NOW, left: LEFT});
    partition(odd, [{id: 'x', kind: 'anytime'}, {id: 'y', kind: 'daily'}]);
  });

  await t('arrange', 'as shipped (SHOW_HERO off): no hero; Daily Puzzles is the first tile in Daily games; a live challenge is Rivals\' tile; a new day and offline on Daily Puzzles\' tile and page', () => {
    const off = o => M.arrange(world({...o, hero: undefined}));
    const p = off({});
    assert.equal(p.hero, null); assert.equal(p.heroTile, null);
    assert.equal(keys(p, 'daily')[0], 'puzzles');
    assert(p.shape.startsWith('-|daily:puzzles,'), p.shape);
    partition(p, gamesFor());
    assert.ok(p.pages.puzzles && p.pages.dynasty, 'every game still has its page');
    const q = off({kinds: {puzzles: 'done', kick: 'started'}, live: {k: 'challenge', id: 'lv1', from: 'm_mason', name: 'Mason'}});
    assert.equal(keys(q, 'daily')[0], 'kick'); assert.ok(keys(q, 'daily').includes('puzzles'));
    assert.equal(keys(q, 'anytime')[0], 'dynasty'); assert.equal(cell(q, 'anytime', 'dynasty').chip.text, 'CHALLENGE');
    assert.equal(q.pages.dynasty.play.to.kind, 'accept', 'its page answers it');
    partition(q, gamesFor());
    // a new day waiting, yesterday's puzzles done: its tile says so, first in Daily games; its page loads them
    const n = off({kinds: ALL_DONE, newDay: true});
    assert.equal(keys(n, 'daily')[0], 'puzzles');
    const pz = cell(n, 'daily', 'puzzles');
    assert.equal(pz.fin, false, 'not finished: still to play');
    assert.deepEqual([pz.st, pz.chip], ['New puzzles are here', {text: 'NEW PUZZLES', tone: 'neutral', gold: true}]);
    assert.equal(n.pages.puzzles.play.label, 'Load new puzzles'); assert.equal(n.pages.puzzles.play.to.kind, 'reload');
    partition(n, gamesFor());
    // offline: Offline on its tile, Try again on its page
    const e = off({states: {puzzles: {kind: 'error'}}});
    assert.equal(cell(e, 'daily', 'puzzles').st, 'Offline'); assert.equal(e.pages.puzzles.play.label, 'Try again');
  });

  // Dec 3 2026, Evan: "Once a daily game is completed, the user should see the scoreboard in place of its cover. There
  // should be a title at the top so users know what the scoreboard is referring to"
  await t('rows', 'a finished daily game\'s tile is today\'s scoreboard, titled with the game: the first five, yours in the last place when lower; what stands in while there are none; read out', () => {
    const R = (n, me) => Array.from({length: n}, (_, i) => ({rank: i + 1, name: 'P' + (i + 1), val: String(900 - i * 10), me: i + 1 === me, key: 'k' + i}));
    const kick = rows => ({...ST.kick.done, board: 'ready', rows});
    const b = o => cell(M.arrange(world({hero: undefined, ...o})), 'daily', 'kick').board;
    assert.equal(M.BOARD_ROWS, 5); assert.equal(M.BOARD_SUB, 'Today’s scoreboard');
    // not finished: its cover
    assert.equal(cell(plan({kinds: {kick: 'started'}}), 'daily', 'kick').board, null);
    for (const id of ['puzzles', '17-0', 'drill', 'return', 'blitz']) assert.equal(cell(M.arrange(world({hero: undefined, kinds: ALL_DONE})), 'daily', id).board.title, GAMES.find(g => g.id === id).name);
    // you 2nd of 8: the first five
    let x = b({states: {kick: kick(R(8, 2))}});
    assert.equal(x.title, 'Kick It'); assert.equal(x.sub, 'Today’s scoreboard'); assert.equal(x.of, 8); assert.equal(x.note, '');
    assert.deepEqual(x.rows.map(r => [r.rank, r.me]), [[1, false], [2, true], [3, false], [4, false], [5, false]]);
    assert.deepEqual(Object.keys(x.rows[0]).sort(), ['me', 'name', 'rank', 'val'], 'only what the tile shows');
    // you 7th: the first four and you
    x = b({states: {kick: kick(R(8, 7))}});
    assert.deepEqual(x.rows.map(r => r.rank), [1, 2, 3, 4, 7]); assert.equal(x.rows[4].me, true);
    // off the board (played, not posted): the first five; two on it: two
    assert.deepEqual(b({states: {kick: kick(R(9, 0))}}).rows.map(r => r.rank), [1, 2, 3, 4, 5]);
    assert.equal(b({states: {kick: kick(R(2, 1))}}).rows.length, 2);
    // no rows: what stands in (a core not in, with today's kept: Loading)
    assert.equal(b({states: {kick: {...ST.kick.done, board: 'loading', rows: []}}}).note, 'Loading…');
    assert.equal(b({states: {kick: {...ST.kick.done, board: 'off', rows: []}}}).note, 'Scoreboard offline');
    assert.equal(b({states: {kick: {...ST.kick.done, board: 'ready', rows: []}}}).note, 'No scores yet');
    assert.equal(b({states: {kick: {kind: 'new', pending: true}}, rec: {k: {kick: {kind: 'done', st: '7 made', chip: '7 MADE', gold: 0}}}}).note, 'Loading…');
    // its label reads the board out after the tile's own words
    const c = cell(M.arrange(world({hero: undefined, states: {kick: kick(R(3, 2))}})), 'daily', 'kick');
    assert.match(c.label, /Today's scoreboard: 1st P1, 900; 2nd you, 890; 3rd P3, 880\.$/);
    assert.ok(!/scoreboard/.test(cell(M.arrange(world({hero: undefined, states: {kick: kick([])}})), 'daily', 'kick').label), 'nothing to read out with no rows');
    // a new day waiting: Daily Puzzles is to play again, its cover back
    assert.equal(cell(M.arrange(world({hero: undefined, kinds: ALL_DONE, newDay: true})), 'daily', 'puzzles').board, null);
    // a pinned finished game: its Favorite is the board too
    assert.equal(cell(M.arrange(world({hero: undefined, states: {kick: kick(R(3, 2))}, rec: {pins: ['kick']}})), 'pins', 'fav:kick').board.rows.length, 3);
    // any change on the board is a change to draw (cellSig)
    const s1 = M.cellSig(cell(M.arrange(world({hero: undefined, states: {kick: kick(R(3, 2))}})), 'daily', 'kick'));
    const r2 = R(3, 2); r2[0] = {...r2[0], val: '901'};
    const s2 = M.cellSig(cell(M.arrange(world({hero: undefined, states: {kick: kick(r2)}})), 'daily', 'kick'));
    assert.notEqual(s1, s2);
  });

  const secs = ((Date.now() - t0) / 1000).toFixed(1);
  if (fails.length) {
    console.log(`check-dash-rules: ${fails.length} of ${checks} checks FAILED in ${areas.size} areas (${secs} s): ${fails.join('; ')}`);
    process.exit(1);
  }
  console.log(`check-dash-rules: all ${checks} checks passed in ${areas.size} areas (${[...areas].join(', ')}; ${secs} s)`);
  process.exit(0);
})().catch(e => { console.error('check-dash-rules: crashed:', e); process.exit(1); });
