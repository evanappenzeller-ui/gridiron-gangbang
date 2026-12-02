// The Daily: puzzles, saved progress, scoring, share text and the Firebase league board.
// Logic moved unchanged from the old single-file app. No DOM rendering here.
// Puzzles v2: a day entry with `v: 2` has five puzzles (College, Silhouettes, Mystery, Journey, Grid; 1,500
// points). Days without `v` are v1 (three puzzles, 1,000 points) and behave exactly as before.
// Puzzles v3 (the short daily, from Sep 30 2026): `v: 3` days have the same five puzzles with one or two items each
// (2 College players, 2 faces, 1 Mystery player, 1 Journey, a 1 x 2 grid; 1,000 points). Counts come from the day:
// day.c.length, day.s.length and gridShape(day). v1 and v2 days keep their exact behavior.
// Puzzles v4 (the three-puzzle daily, from Oct 1 2026): `v: 4` days play three of the five v3 puzzles, named by the
// day's `t` (e.g. ['col', 'sil', 'who']) and always listed in the canonical order col, sil, who, jr, grid; each is
// exactly its v3 short format and points (600 a day). The day carries only its puzzles' fields. STEPS / SLUGS, board
// entries, board strings, share text and streaks follow the day's three steps. v1, v2 and v3 days keep their exact
// behavior.
// Owner: foundation (core).

import {DATA, nf, norm, me as dataMe, name as dataName, guest as dataGuest, isOwner as dataOwner, userNamed, userReserving, subscribe as dataSub} from './data.js';
import {getFire, canWrite, isDevHost, devDayFrom, DEV_DAY as fireDevDay} from './fire.js';
import {roundsFor as playRoundsFor} from './plays.js';
import {readScores, writeScores, scoreFields} from './score-release.js';

export {nf, norm};

// ---------------------------------------------------------------------------
// Constants (unchanged)
export const TA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdef';
export const POSN = {QB:'Quarterback', RB:'Running back', WR:'Wide receiver', TE:'Tight end', OL:'Offensive lineman', DL:'Defensive lineman', LB:'Linebacker', DB:'Defensive back', K:'Kicker', P:'Punter', LS:'Long snapper', ST:'Special teams'};
export const SK = ['pass_yards','pass_tds','pass_ints','rush_yards','rush_tds','receptions','rec_yards','rec_tds','def_sacks','def_ints','games'];
export const SL = {pass_yards:'passing yards', pass_tds:'touchdown passes', rush_yards:'rushing yards', rush_tds:'rushing touchdowns', receptions:'catches', rec_yards:'receiving yards', rec_tds:'touchdown catches', def_sacks:'sacks', def_ints:'interceptions'};
// Points per item, by day version (ptsTable(day)). v1/v2 days: col per College player, grid per square, who = the
// Mystery step (solved on clue n scores (8 - n) x 50), sil per silhouette round, jr = Journey points when solved on
// guess 1, 2, 3 (v2 days only). v3 days: 100 per College player, face and grid square; who = 30, the cost of each
// extra clue (Mystery scores 200 on clue 1, then 170, 140 ... 20: whoWorth()); Journey 200 / 120 / 60. v4 days use the
// v3 table.
const PTS_V2 = {col: 40, grid: 50, who: 50, sil: 50, jr: [250, 150, 75]};
const PTS_V3 = {col: 100, grid: 100, who: 30, sil: 100, jr: [200, 120, 60]};
const WHO_V3 = [200, 170, 140, 110, 80, 50, 20]; // v3 Mystery points when solved on clue 1..7
// Live binding: the points table of the day being played (set when puzzles load; v1/v2 values until then).
export let PTS = PTS_V2;
const PROMPTS_V2 = {
  col: 'Pick the college each player was drafted out of. 40 points each.',
  who: 'Name the player.',
  grid: 'Name a player who fits each row and column. One guess per square, 50 points each. Franchise history counts, so a Houston Oilers season counts for the Titans.',
  sil: 'Name the player from his silhouette. One pick per round, 50 points each.',
  jr: 'Follow his path from college to the team he plays for now, then name him.'
};
// v3 copy: the same prompts with the short daily's points (v4 days use it too).
const PROMPTS_V3 = {
  col: 'Pick the college each player was drafted out of. 100 points each.',
  who: PROMPTS_V2.who,
  grid: 'Name a player who fits the row and the column of each square. One guess per square, 100 points each. Franchise history counts, so a Houston Oilers season counts for the Titans.',
  sil: 'Name the player from his silhouette. One pick per round, 100 points each.',
  jr: PROMPTS_V2.jr, // its points show in the guess note
  play: 'Name the play from its diagram. One pick per play, 100 points each.'
};
// Live binding: the prompt copy for the day being played (promptsFor(day) for any other day).
export let PROMPTS = PROMPTS_V2;
// "Audience" players for the examples shown under missed grid squares: played in 2010 or later.
export const AUDIENCE_YEAR = 2010;

// Local development never writes to the real league board unless the URL has ?post=1 (exactly).
// The dev-host classifier, the ?day= preview parser and the write guard live in fire.js (the shared Firebase
// layer); the values below are unchanged. "Local" covers loopback, *.localhost / *.test / *.local names, and
// private LAN addresses. Production (github.io) is unaffected.
// Dev preview: on a dev host, ?day=<PNUM> in location.search (before the #) plays that puzzle day instead of
// today's, so v2 days can be tested early. Production hosts ignore it. null when not overridden.
const devDay = fireDevDay;
export {isDevHost};
export const DEV_DAY = devDay;
// A previewed day never posts, even with ?post=1: its score would land on the real board under a future day.
export const DEV_NO_POST = !canWrite();

// The puzzle file has its own name per format generation: data/puzzles-v4.json holds the v1/v2/v3 days (Sep 28-30 2026)
// unchanged and the v4 days from Oct 1 2026 on. data/puzzles-v3.json (v3 from Sep 30) and data/puzzles.json (v2
// throughout) stay as they were for phones still running an earlier build: the service worker answers a slow request
// from its cache, keyed by path, so new code must never meet an old file under the same name (it would play Oct 1 as a
// v3 day) and old code must never meet the new one (it can't read v4 days). A new path has no cached copy, so the
// worker always waits for the network. Install new data here (and bump the name again if a future format changes days
// that older builds could still load). The file is generated by the scratchpad script nfl/v4.js from puzzles-v3.json.
const PUZZLES_URL = new URL('../../data/puzzles-v4.json', import.meta.url).href;
// The fresh trivia's levels (from FRESH_FROM: tools/puzzles/trivia_v6.py): every day new, none repeated. A new file name
// whenever what the code expects of it changes (v7: Gridword joined the bonus kinds; v8: the Word Wheel's real-word and
// double lists, Nov 27 2026), never new content under the old
// name: the service worker may answer a slow request from an older cache, and new code must never meet old levels.
// data/trivia-v6.json and v7 stay as they were for phones still running the builds before.
const TRIVIA_URL = new URL('../../data/trivia-v9.json', import.meta.url).href;
export let TV = null;

// ---------------------------------------------------------------------------
// Live bindings, assigned when ensure() finishes
export let status = 'idle'; // 'idle' | 'loading' | 'ready' | 'error'
export let loadError = null;
export let PZ = null;
export let PP = [];         // [name, teams, pos, draft, firstYear, lastYear, colleges, fame]
export let dayIndex = 0;
export let PNUM = 0;
export let DAY = null;
export let TODAY_LABEL = '';
export let SKEY = '';
export let DS = {};

// ---------------------------------------------------------------------------
// Events: 'ready', 'progress', 'lb', 'newday' (and 'error' when ensure() fails)
const subs = new Set();
export function subscribe(fn) {
  subs.add(fn);
  return () => { subs.delete(fn); };
}
function emit(type, detail) {
  [...subs].forEach(fn => { try { fn(type, detail); } catch (e) { console.error(e); } });
}

// ---------------------------------------------------------------------------
// Idle helper (requestIdleCallback with a setTimeout fallback)
const idle = fn => {
  if (typeof requestIdleCallback === 'function') requestIdleCallback(fn, {timeout: 2000});
  else setTimeout(fn, 200);
};

// ---------------------------------------------------------------------------
// Day math and saved progress
function indexFor(start, t) {
  const [y, m, d] = start.split('-').map(Number);
  return Math.max(0, Math.round((Date.UTC(t.getFullYear(), t.getMonth(), t.getDate()) - Date.UTC(y, m - 1, d)) / 86400000));
}

// Normalizes a saved-progress object (in place) for a day. The grid has one cell per square of the day's grid
// (9 on v1/v2 days and when no day is given; gridShape(day).n on v3 and v4 days, where a stored list is cut or padded:
// 2, or 0 on a v4 day without the Grid). Every part exists on every day, whether the day plays it or not.
function freshDS(raw, day) {
  let ds = raw;
  if (!ds || typeof ds !== 'object' || Array.isArray(ds)) ds = {};
  const obj = x => !!x && typeof x === 'object' && !Array.isArray(x);
  const v3 = isShort(day), n = v3 ? gridShape(day).n : 9;
  ds.grid = ds.grid || {cells: Array(n).fill(null), over: false};
  if (v3) {
    if (!obj(ds.grid)) ds.grid = {cells: Array(n).fill(null), over: false};
    if (!Array.isArray(ds.grid.cells)) ds.grid.cells = Array(n).fill(null);
    const c = ds.grid.cells;
    if (c.length > n) c.length = n;
    while (c.length < n) c.push(null);
  }
  ds.col = ds.col || {a: []};
  ds.who = ds.who || {g: [], clues: 1, done: false, won: false};
  ds.hl = ds.hl || {a: []};
  // v2 parts, filled for any day (v1 days never read or write them). A partial or hand-edited object keeps what it
  // has and gets the missing arrays, so the actions never meet an undefined list.
  if (!obj(ds.jr) || !Array.isArray(ds.jr.g)) ds.jr = {g: [], done: !!(obj(ds.jr) && ds.jr.done), won: !!(obj(ds.jr) && ds.jr.won)};
  if (!obj(ds.sil) || !Array.isArray(ds.sil.a)) ds.sil = {a: []};
  if (!obj(ds.play) || !Array.isArray(ds.play.a)) ds.play = {a: []};
  return ds;
}

// Progress saved for a v2, v3 or v4 day is stamped with the day's version; progress with another stamp (or none) was
// saved against an earlier version of that day and never counts for it.
// A day swapped for a new puzzle after it went live (RERELEASED) also needs that release's stamp (r).
const stampOk = (raw, day, pnum) => {
  const v = dayVersion(day);
  if (pnum != null && relOf(pnum) !== ((raw && raw.r) || 0)) return false;
  return v < 2 || !!(raw && raw.v === v);
};
// Puzzle days replaced with a new puzzle after release: pnum -> release number. Progress and board entries carry that
// number (r); anything from the old puzzle (no r, or another r) no longer counts for the day.
// Day 4 (Thu Oct 1 2026) was swapped for a new puzzle when the league reset the board (see SCORE_FROM).
export const RERELEASED = {4: 1};
// From MIX_FROM (Nov 28 2026) each day's list changed (3-4 a day, the word puzzles mixed in): those days carry release 1,
// so a score or save made by a build from before, which built another list for the day, never counts for it.
export const MIX_FROM = 62;
// From WHEEL3_DAY (Wed Dec 9 2026) a Word Wheel is a three-word crossword (trivia-v9.json, views/bonus.js): a Word Wheel
// day from then on carries release 2, so a score or save made by a build from before, which played a list of words
// there (trivia-v8.json), never counts for it.
export const WHEEL3_DAY = 73;
export const relOf = pnum => (pnum >= MIX_FROM ? (pnum >= WHEEL3_DAY && mixOf(pnum).includes('wheel') ? 2 : 1) : RERELEASED[pnum] || 0);

function readDS(key, day, pnum) {
  let raw = {};
  try { raw = JSON.parse(localStorage.getItem(key)) || {}; } catch (_) { raw = {}; }
  return loadDS(raw, day, pnum);
}
// Saved progress (parsed) -> DS for a day. A day re-released in another format (Sep 29 2026 went v1 -> v2 mid-day)
// drops progress saved against its old version: v2 progress is stamped v: 2, v3 progress v: 3 and v4 progress v: 4;
// anything else on such a day starts over.
function loadDS(raw, day, pnum) {
  const v = dayVersion(day);
  if (!stampOk(raw, day, pnum)) raw = {};
  const ds = freshDS(raw, day);
  if (v >= 2) ds.v = v;
  if (pnum != null && relOf(pnum)) ds.r = relOf(pnum);
  return ds;
}

export function saveDS() { try { localStorage.setItem(SKEY, JSON.stringify(DS)); } catch (_) {} }

// Test play (the owner's: views/testplay.js): today's puzzles again in a sandbox, whenever he needs to test them.
// Progress goes under a key of its own ('gg-daily-N-test', started fresh each time), is never posted and never counts
// toward the streak; ending it brings the real day's progress back as it was. A new day ends it.
export let TEST = false;
export let TEST_RUN = 0;
const TEST_SETS = new WeakMap();
const TEST_BONUS = [['stats', 'Higher or Lower'], ['connections', 'Team Connections'], ['numbers', 'Number Trivia']];
const TEST_BONUS_STEPS = TEST_BONUS.map(([id, label]) => ({id, label, max: 200,
  done: (ds = DS) => !!ds[id]?.done,
  started: (ds = DS) => !!ds[id] && (!!ds[id].done || !!ds[id].picks?.length || !!ds[id].attempts || ds[id].guess != null),
  pts: (ds = DS) => id === 'numbers' ? (ds[id]?.done ? ds[id].points || 0 : 0) : id === 'connections' ? (ds[id]?.found?.length || 0) * 100 : ds[id]?.done && ds[id]?.correct ? 200 : 0,
  result: (ds = DS) => id === 'numbers' ? `Guess: ${ds[id]?.guess ?? '—'}` : id === 'connections' ? `${ds[id]?.found?.length || 0} of 2 groups` : ds[id]?.correct ? 'Correct' : 'Not solved'
}));
export function saveChallengeState(id, state) {
  if ((TEST ? !dataOwner() : dayVersion() !== 5 || shut() || DS[id]?.done) || !hasStep(id) || !CHALLENGE_IDS.includes(id)) return false;
  DS[id] = state;
  changed('test-challenge');
  return true;
}
// Shared rollout starts at local midnight on November 13, 2026 (puzzle day 47).
export const TRIVIA_FROM = 47;
const FULL_DAYS = new Map();
// Four featured games per day. November 13 (seed 0) includes the circular Number Trivia game.
const DAILY_LINEUPS = [
  ['col', 'stats', 'connections', 'numbers'],
  ['who', 'jr', 'grid', 'numbers'],
  ['col', 'who', 'stats', 'connections'],
  ['jr', 'grid', 'connections', 'numbers'],
  ['col', 'grid', 'stats', 'numbers'],
  ['who', 'jr', 'stats', 'connections'],
  ['col', 'who', 'grid', 'numbers']
];
// ---------------------------------------------------------------------------------------------- the fresh trivia
// From November 26, 2026 (puzzle day FRESH_FROM; Evan, Nov 25 2026: "Every time the trivia game has used the game where
// the user has to match the players with the team, all of the correct answers have been on one side ... Provide a bunch
// of new levels and ensure that no game is repeated ... Include a new feature that allows players to do a bonus puzzle"):
// each day keeps the four-game rotation and adds a Bonus puzzle (Gridword, Word Wheel, Unscramble, Crossword, Score Match in
// turn); from MIX_FROM (Nov 28 2026), 3-4 a day with the word puzzles mixed in (below).
// Every game takes the next unused level of data/trivia-v6.json (TV): College, Mystery, Journey and Grid from puzzle days
// never played before (TV.classic), Higher or Lower 4 career match-ups (hl), Team Connections 3 groups of 3 (cn), Number
// Trivia 2 questions (nq), the bonus its kind's next level (bx). A day before FRESH_FROM is exactly as it was.
export const FRESH_FROM = 60;
// (Gridword joined on Nov 25 2026, before any fresh day was played, so the rotation could still change: it leads it)
export const BONUS_KINDS = ['gridword', 'wheel', 'scramble', 'cross', 'score'];
export const BONUS_LABEL = {gridword: 'Gridword', wheel: 'Word Wheel', scramble: 'Unscramble', cross: 'Crossword', score: 'Score Match'};
const PUZZLE_ICON = {gridword: 'letters', wheel: 'sparkle', scramble: 'swap', cross: 'table', score: 'versus'};
const CHALLENGE_IDS = ['stats', 'connections', 'numbers', 'bonus'];
// Puzzles mixed in (Evan, Nov 27 2026: "Each day should have 3 game modes and a puzzle "Wordscapes, crosswords, etc"",
// then "Do not specify "bonus" puzzles. They should just be mixed in the rotation. 3-4 puzzles a day. When there is a
// complex puzzle like the crosswords, there should only be 3 puzzles but they do not need to appear every day"): from
// puzzle day MIX_FROM (local midnight Nov 28 2026) a fresh day is FRESH_LINEUPS' list, in its own order: games and at most
// one word puzzle (a BONUS_KINDS name; inside the app still the 'bonus' step, DS.bonus). The long puzzles (Crossword, Word
// Wheel) come with two games, the others with three; two days a week are four games and no word puzzle: 3-4 a day, 600 or
// 800 points. Weekly: each game three times, each word puzzle once, every day a classic (College, Mystery, Journey, Grid)
// and a newer game (Higher or Lower, Team Connections, Number Trivia), no game two days running. Days 60-61 (played)
// keep four games and the puzzle last. (MIX_FROM is with relOf: those days carry release 1.)
const FRESH_LINEUPS = [
  ['who', 'gridword', 'connections', 'numbers'],
  ['col', 'jr', 'grid', 'stats'],
  ['who', 'cross', 'connections'],
  ['jr', 'scramble', 'grid', 'numbers'],
  ['col', 'wheel', 'stats'],
  ['who', 'grid', 'connections', 'numbers'],
  ['col', 'jr', 'score', 'stats']
];
const mod = (a, n) => ((a % n) + n) % n;
const mixOf = pnum => FRESH_LINEUPS[mod(pnum - MIX_FROM, FRESH_LINEUPS.length)];
/** The games of a fresh day (no word puzzle), in its order. */
const lineupOf = pnum => (pnum >= MIX_FROM ? mixOf(pnum).filter(x => !BONUS_KINDS.includes(x))
  : DAILY_LINEUPS[mod(pnum - TRIVIA_FROM, DAILY_LINEUPS.length)]);
const nth = (list, i) => list[((i % list.length) + list.length) % list.length];
/** How many days from FRESH_FROM up to (not including) pnum play game id: that game's next level is this one. */
function usesBefore(id, pnum) { let c = 0; for (let q = FRESH_FROM; q < pnum; q++) if (lineupOf(q).includes(id)) c++; return c; }
/** The day's bonus kind: BONUS_KINDS in turn, fixed whatever the loaded file holds (a kind without levels: no bonus
 *  that day, never a shifted rotation). */
export function bonusKindOf(pnum) {
  const kind = pnum >= MIX_FROM ? mixOf(pnum).find(x => BONUS_KINDS.includes(x)) : BONUS_KINDS[mod(pnum - FRESH_FROM, BONUS_KINDS.length)];
  if (!kind) return null;
  return TV && TV.bonus[kind] && TV.bonus[kind].length ? kind : null;
}
function freshDay(pnum, test = false) {
  const t = [...lineupOf(pnum)], kind = bonusKindOf(pnum), mix = pnum >= MIX_FROM;
  // mixed days: the word puzzle in its place in the list (none if its kind has no levels); before, last
  const order = mix ? mixOf(pnum).map(x => (BONUS_KINDS.includes(x) ? (kind ? 'bonus' : null) : x)).filter(Boolean) : kind ? [...t, 'bonus'] : t;
  const day = {v: 5, nv: 6, pnum, t: order, challengeSeed: pnum - TRIVIA_FROM, test};
  if (mix) day.mix = true;
  for (const [id, field] of [['col', 'c'], ['who', 'w'], ['jr', 'j'], ['grid', 'g']]) {
    if (!t.includes(id)) continue;
    const src = PZ.days[nth(TV.classic[id], usesBefore(id, pnum))];
    day[field] = src[field];
    if (id === 'who' && src.wx) day.wx = src.wx;
  }
  if (t.includes('stats')) day.hl = nth(TV.hl, usesBefore('stats', pnum));
  if (t.includes('connections')) day.cn = nth(TV.conn, usesBefore('connections', pnum));
  if (t.includes('numbers')) day.nq = nth(TV.num, usesBefore('numbers', pnum));
  if (kind) {
    let n = 0;
    for (let q = FRESH_FROM; q < pnum; q++) if (bonusKindOf(q) === kind) n++;
    day.bx = {kind, n, d: nth(TV.bonus[kind], n)};
  }
  fullSet(day);
  return day;
}
export const isFresh = (day = DAY) => !!day && day.nv === 6;
// The fresh games' steps (one set per day: the bonus's label names its kind).
const hlOf = (ds = DS) => (ds && ds.stats && Array.isArray(ds.stats.r) ? ds.stats.r : []);
const cnOf = (ds = DS) => (ds && ds.connections && Array.isArray(ds.connections.found) ? ds.connections.found : []);
const nqOf = (ds = DS) => (ds && ds.numbers && Array.isArray(ds.numbers.p) ? ds.numbers.p : []);
export const CN_PTS = [0, 70, 140, 200];
function freshSteps(day) {
  const steps = {
    stats: {id: 'stats', label: 'Higher or Lower', max: 200, done: (ds = DS) => !!ds.stats?.done, started: (ds = DS) => hlOf(ds).length > 0,
      pts: (ds = DS) => hlOf(ds).filter(Boolean).length * 50, result: (ds = DS) => `${hlOf(ds).filter(Boolean).length} of 4`},
    connections: {id: 'connections', label: 'Team Connections', max: 200, done: (ds = DS) => !!ds.connections?.done,
      started: (ds = DS) => cnOf(ds).length > 0 || !!ds.connections?.miss, pts: (ds = DS) => CN_PTS[Math.min(3, cnOf(ds).length)],
      result: (ds = DS) => `${cnOf(ds).length} of 3 groups`},
    numbers: {id: 'numbers', label: 'Number Trivia', max: 200, done: (ds = DS) => !!ds.numbers?.done, started: (ds = DS) => nqOf(ds).length > 0,
      pts: (ds = DS) => nqOf(ds).reduce((a, b) => a + (b || 0), 0), result: (ds = DS) => `${nqOf(ds).reduce((a, b) => a + (b || 0), 0)} of 200`},
    bonus: {id: 'bonus', label: day.bx ? BONUS_LABEL[day.bx.kind] : 'Puzzle', icon: day.bx ? PUZZLE_ICON[day.bx.kind] : 'letters', max: 200, done: (ds = DS) => !!ds.bonus?.done,
      started: (ds = DS) => { const b = ds.bonus; return !!b && !!(b.done || b.got?.length || b.g?.length || b.ok?.length || b.tries?.some(Boolean) || (b.f && Object.keys(b.f).length) || b.place?.some(x => x != null) || b.extra?.length || b.miss); },
      pts: (ds = DS) => Math.max(0, Math.min(200, ds.bonus?.pts || 0)), result: (ds = DS) => ds.bonus?.line || 'Not played'}
  };
  return ['stats', 'connections', 'numbers', 'bonus'].filter(id => day.t.includes(id)).map(id => steps[id]);
}
function fullDay(seed, test = false) {
  const day = {v: 5, t: [...DAILY_LINEUPS[seed % DAILY_LINEUPS.length]], challengeSeed: seed, test};
  for (const [id, field] of [['col','c'], ['who','w'], ['jr','j'], ['grid','g']]) {
    if (!day.t.includes(id)) continue;
    const candidates = PZ.days.filter(d => d.v === 4 && d.t.includes(id) && d[field] != null);
    const source = candidates[seed % candidates.length];
    day[field] = source[field];
    if (id === 'who' && source.wx) day.wx = source.wx;
  }
  fullSet(day);
  return day;
}
/** Turns test play on (a fresh sandbox of today's puzzles) or off (back to the real day). False before the puzzles. */
export function setTest(on) {
  if (!PZ || (on && !dataOwner())) return false;
  const realDay = dayFor(PNUM);
  TEST = !!on;
  DAY = realDay;
  if (TEST) {
    TEST_RUN++;
    // (the fresh trivia: test play previews the days ahead, from today or its first day on)
    DAY = TV ? freshDay(Math.max(PNUM, FRESH_FROM) + TEST_RUN - 1, true) : fullDay(TEST_RUN - 1, true);
  }
  STEPS = stepsFor(DAY);
  SLUGS = slugsFor(DAY);
  PTS = ptsTable(DAY);
  PROMPTS = promptsFor(DAY);
  SKEY = 'gg-v3-daily-' + PNUM + (TEST ? '-test' : '');
  if (TEST) { try { localStorage.removeItem(SKEY); } catch (_) {} }
  DS = readDS(SKEY, DAY, PNUM);
  emit('progress', {action: 'test'});
  return true;
}

/** Replay one sample without disturbing the other samples or the real daily save. */
export function replayTestPuzzle(slug) {
  if (!TEST || !dataOwner() || !SLUGS.includes(slug)) return false;
  const id = STEPS[SLUGS.indexOf(slug)].id;
  DS[id] = freshDS({}, DAY)[id] || {picks: [], found: [], attempts: 0};
  changed('test-replay');
  return true;
}

function initDay(pz) {
  PZ = pz;
  PP = PZ.P;
  dayIndex = devDay ? devDay - 1 : indexFor(PZ.start, new Date());
  PNUM = dayIndex + 1;
  FULL_DAYS.clear();
  DAY = dayFor(PNUM);
  STEPS = stepsFor(DAY);
  SLUGS = slugsFor(DAY);
  PTS = ptsTable(DAY);
  PROMPTS = promptsFor(DAY);
  TODAY_LABEL = devDay ? dayLabel(PNUM, {long: true}) : new Date().toLocaleDateString('en-US', {weekday:'long', month:'long', day:'numeric'});
  SKEY = 'gg-v3-daily-' + PNUM;
  TEST = false;
  DS = readDS(SKEY, DAY, PNUM);
  seenIndex = dayIndex;
  deepCache.clear();
  NW = null; // the search index belongs to this PP
}

// Date (local midnight) of a puzzle day number: PZ.start + (pnum - 1) days.
export function dateOf(pnum) {
  const [y, m, d] = PZ.start.split('-').map(Number);
  return new Date(y, m - 1, d + (pnum - 1));
}

// The puzzle entry (days[i]) for a puzzle day number, or null before puzzles load.
export function dayFor(pnum = PNUM) {
  if (!PZ || !(pnum >= 1)) return null;
  if (pnum >= TRIVIA_FROM) {
    if (!FULL_DAYS.has(pnum)) FULL_DAYS.set(pnum, pnum >= FRESH_FROM && TV ? freshDay(pnum) : fullDay(pnum - TRIVIA_FROM));
    return FULL_DAYS.get(pnum);
  }
  return PZ.days[(pnum - 1) % PZ.days.length];
}

// Label for a puzzle day (local date): 'Tue, Sep 29', or with {long: true} 'Tuesday, September 29'.
// Replaces "Daily #n" in the UI. Before puzzles load it labels today's date.
export function dayLabel(pnum = PNUM, {long = false} = {}) {
  const o = long ? {weekday: 'long', month: 'long', day: 'numeric'} : {weekday: 'short', month: 'short', day: 'numeric'};
  let d = new Date();
  if (PZ && Number(pnum) >= 1) d = dateOf(Number(pnum));
  return d.toLocaleDateString('en-US', o);
}

let seenIndex = null;
// Recomputes the local day index; emits 'newday' (once per change) when it moved on.
// A dev ?day= override pins the day, so it never reports a new day.
export function checkDay() {
  if (!PZ || devDay) return false;
  const i = indexFor(PZ.start, new Date());
  if (i === dayIndex) return false;
  if (i !== seenIndex) {
    seenIndex = i;
    emit('newday', {dayIndex: i, PNUM: i + 1, was: PNUM});
  }
  return true;
}

// ---------------------------------------------------------------------------
// Player helpers (unchanged)
export const teamsOf = i => [...PP[i][1]].map(c => PZ.teams[TA.indexOf(c)]);
export const andList = a => a.length <= 2 ? a.join(' and ') : a.slice(0, -1).join(', ') + ', and ' + a[a.length - 1];
export const yrs = i => PP[i][4] === PP[i][5] ? `${PP[i][4]}` : `${PP[i][4]}–${PP[i][5]}`;
export const stat = (i, k) => PZ.N[i][7][SK.indexOf(k)];
export function playerLine(i) { return `${POSN[PP[i][2]] || PP[i][2]}, ${yrs(i)}. ${andList(teamsOf(i))}.`; }

// Edge rushers listed as linebackers count as defensive linemen too (Nov 23 2026, Evan, with Micah Parsons marked
// wrong for Cowboys x Played DL: "This seems incorrect"). The player file gives each player one position, so a 3-4
// outside linebacker or a hybrid edge (Parsons, T.J. Watt, Von Miller, Lawrence Taylor) was only ever LB. A linebacker
// whose career line (PZ.N stats: the well-known players) shows an edge rusher's pass rush, EDGE_SACKS sacks a 17-game
// season and EDGE_MIN in all, also fits "Played DL"; he still fits "Played LB". Off-ball linebackers stay LB only (Ray
// Lewis 3.1 a season, Brian Urlacher 3.9, Bobby Wagner 3.1). Wrong squares from the last two weeks are re-judged by
// regradeGrids (below), so a Parsons answered before this turns right.
export const EDGE_SACKS = 5, EDGE_MIN = 20;
let EDGE = new WeakSet(), EDGE_PP = null;
function edgeSet() {
  if (EDGE_PP === PP) return EDGE;
  EDGE = new WeakSet(); EDGE_PP = PP;
  const N = PZ && PZ.N, si = SK.indexOf('def_sacks'), gi = SK.indexOf('games');
  if (N) Object.keys(N).forEach(k => {
    const p = PP[+k], st = N[k] && N[k][7];
    if (!p || p[2] !== 'LB' || !Array.isArray(st)) return;
    const sacks = Number(st[si]) || 0, games = Number(st[gi]) || 0;
    if (sacks >= EDGE_MIN && games > 0 && sacks / games * 17 >= EDGE_SACKS) EDGE.add(p);
  });
  return EDGE;
}
/** Whether a player fits a position criterion ('DL' takes the edge-rushing linebackers too). */
export const posFits = (p, v) => p[2] === v || (v === 'DL' && p[2] === 'LB' && edgeSet().has(p));

// Criteria
export function critOk(c, p) {
  const [k, v] = c.split(':');
  if (k === 't') return p[1].includes(TA[+v]);
  if (k === 'p') return posFits(p, v);
  if (k === 'd') return p[3] === v;
  if (k === 'c') return p[6].includes(TA[+v]);
  return false;
}
export function critLabel(c) {
  const [k, v] = c.split(':');
  if (k === 't') return PZ.teams[+v];
  if (k === 'p') return 'Played ' + v;
  if (k === 'd') return v === '1' ? '1st-round pick' : 'Undrafted';
  return PZ.colleges[+v];
}
// 't' team, 'p' position, 'd' draft, 'c' college
export const critKind = c => String(c).split(':')[0];

// Player search. The NW index is built at idle in 8 ms chunks, or synchronously on first use.
let NW = null;
function buildIndexSync() { if (!NW || NW.length !== PP.length) NW = PP.map(p => norm(p[0]).split(' ')); }
function buildIndexIdle() {
  const out = new Array(PP.length), src = PP;
  let i = 0;
  const step = () => {
    if (NW || src !== PP) return;
    const t0 = performance.now();
    while (i < src.length && performance.now() - t0 < 8) { out[i] = norm(src[i][0]).split(' '); i++; }
    if (i < src.length) idle(step);
    else if (!NW) NW = out;
  };
  idle(step);
}
// {audienceFirst: true} (Journey and Mystery, whose answers are always audience players) lists audience players
// before older namesakes, so the answer is never behind a 1990s player with his name.
export function searchPlayers(q, {audienceFirst = false} = {}) {
  if (!PZ) return []; // puzzles not loaded yet: never build an index over the empty PP
  const t = norm(q).split(' ').filter(Boolean);
  if (!t.length) return [];
  buildIndexSync();
  const out = [];
  for (let i = 0; i < PP.length; i++) {
    const w = NW[i];
    if (t.every(tok => w.some(x => x.startsWith(tok)))) out.push(i);
  }
  if (audienceFirst) out.sort((a, b) => (isAudienceIdx(b) - isAudienceIdx(a)) || PP[b][7] - PP[a][7]);
  else out.sort((a, b) => PP[b][7] - PP[a][7]);
  return out.slice(0, 8);
}

// Audience (contract): last season AUDIENCE_YEAR or later, or a famous Hall of Famer (N says Hall of Fame and fame
// >= 45 at QB/RB/WR/TE or >= 60 elsewhere; a 1980s start needs fame >= 68 or QB). The generator uses the same rule.
const SKILLPOS = new Set(['QB', 'RB', 'WR', 'TE']);
const NOT_FAMOUS_HOF = new Set(['Mike Singletary', 'Aeneas Williams']);
function famousHOF(i) {
  const p = PP[i], n = PZ && PZ.N && PZ.N[i];
  return !!(p && n && n[6]) && p[7] >= (SKILLPOS.has(p[2]) ? 45 : 60) && (p[4] >= 1990 || p[7] >= 68 || p[2] === 'QB') && !NOT_FAMOUS_HOF.has(p[0]);
}
/** True for players a 26-27 year old fan can know: played in AUDIENCE_YEAR or later, or a famous Hall of Famer. */
export const isAudienceIdx = i => !!PP[i] && (PP[i][5] >= AUDIENCE_YEAR || famousHOF(i));

// Example pick order under a missed grid square (display only): the player this audience most likely knows.
// 1. audience players first (contract), 2. not a specialist (K, P, LS, ST), 3. a career that began in 2000 or
// later (or a famous Hall of Famer), 4. recognizability: honors (fame minus seasons) weighted by the share of the
// career played since 2008, plus a position-weighted longevity term, draft capital (round 1 or 2) and a flat bonus
// for famous Hall of Famers (the puzzle generator's score without its league-draft term).
// The first index wins ties. Blocked names are never shown while any other player fits.
const EX_BLOCK = new Set(['Darren Sharper']);
// Players whose Pro Bowls came on special teams (returners, gunners): honors ignored, ranked with the specialists.
// The puzzle generator (scratchpad nfl/generate.js ST_NAMES) uses the same list.
const EX_ST = new Set(['Andre Roberts', 'Justin Bethel', 'Matthew Slater', 'Miles Killebrew', 'Devin Duvernay', 'Dwayne Harris',
  'Jakeem Grant', 'Leon Washington', 'KaVontae Turpin', 'Josh Cribbs', 'J.T. Gray', 'Jeremy Reaves', 'Ashton Dulin', 'George Odum',
  'Jalen Reeves-Maybin', 'Keisean Nixon', 'Braxton Berrios', 'Deonte Harty', 'Jamal Agnew', 'Corey Graham', 'Brendon Ayanbadejo',
  'Kassim Osgood', 'Montell Owens', 'Eric Weems', 'Marcus Jones', 'Nate Ebner', 'Dexter McCluster', 'Cody Davis', 'Kene Nwangwu',
  'Mike Thomas', 'Deonte Thompson', 'Ameer Abdullah', 'Brandon Powell', 'Isaiah McKenzie', 'Tremon Smith', 'Chris Board']);
const EX_POSW = {QB: 1.6, RB: 2, WR: 2, TE: 1.6, DL: 1, LB: 1, DB: 1, OL: 0.4, K: 0.6, P: 0.3, LS: 0, ST: 0};
const EX_SPECIAL = new Set(['K', 'P', 'LS', 'ST']);
let EXR = null, EXR_PP = null;
function exampleRanks() {
  if (EXR && EXR_PP === PP) return EXR;
  const last = new Date().getFullYear() - 1; // seasons played through last year
  EXR = new Float64Array(PP.length);
  for (let i = 0; i < PP.length; i++) {
    const p = PP[i];
    if (EX_BLOCK.has(p[0])) { EXR[i] = -1; continue; }
    const hof = famousHOF(i);
    const st = EX_SPECIAL.has(p[2]) || (p[5] >= 2005 && EX_ST.has(p[0]));
    const s = Math.max(0, Math.min(p[5], last) - p[4] + 1);
    const se = Math.max(0, Math.min(p[5], last) - Math.max(p[4], 2008) + 1);
    const honors = st ? 0 : Math.max(0, p[7] - s);
    const skill = SKILLPOS.has(p[2]);
    const draft = !se ? 0 : p[3] === '1' ? (p[2] === 'QB' ? 8 : skill ? 4 : 2.5) : p[3] === '2' ? (p[2] === 'QB' ? 3 : skill ? 2 : 1) : 0;
    const v = honors * (0.4 + 0.6 * (s ? se / s : 1)) + (EX_POSW[p[2]] || 0) * Math.sqrt(Math.min(se, 9)) + draft + (hof ? 30 : 0);
    EXR[i] = (isAudienceIdx(i) ? 4e6 : 0) + (st ? 0 : 2e6) + (p[4] >= 2000 || hof ? 1e6 : 0) + Math.min(v, 9e5);
  }
  EXR_PP = PP;
  return EXR;
}
/** The example rank of player i (higher shows first). Exported for the core checks. */
export const exampleRank = i => exampleRanks()[i];

export function exampleFor(r, c, exclude = new Set()) {
  const rk = exampleRanks();
  let best = -1;
  for (let i = 0; i < PP.length; i++) {
    if (exclude.has(i)) continue;
    const p = PP[i];
    if (critOk(r, p) && critOk(c, p) && (best < 0 || rk[i] > rk[best])) best = i;
  }
  return best;
}

// critOk with the criterion parsed once (for scans over every player).
function critFn(c) {
  const [k, v] = String(c).split(':');
  if (k === 't') { const ch = TA[+v]; return p => p[1].includes(ch); }
  if (k === 'p') return p => posFits(p, v);
  if (k === 'd') return p => p[3] === v;
  if (k === 'c') { const ch = TA[+v]; return p => p[6].includes(ch); }
  return () => false;
}
/** exampleFor() for every square of a day's grid in one pass over the players (row-major over gridShape(day):
 *  nine on v1/v2 days, two on v3/v4 days; -1 when none). Same rule and pick as exampleFor (exampleRank order, first
 *  index on ties). */
export function examplesFor(exclude = new Set(), day = DAY) {
  const best = Array(day ? gridShape(day).n : 9).fill(-1);
  if (!PZ || !day) return best;
  const rk = exampleRanks();
  const ex = exclude instanceof Set ? exclude : new Set(exclude);
  const shape = gridShape(day);
  const R = shape.rows.map(critFn), C = shape.cols.map(critFn), nr = R.length, nc = C.length;
  for (let i = 0; i < PP.length; i++) {
    if (ex.has(i)) continue;
    const p = PP[i];
    let rm = 0, cm = 0;
    for (let r = 0; r < nr; r++) if (R[r](p)) rm |= 1 << r;
    if (!rm) continue;
    for (let c = 0; c < nc; c++) if (C[c](p)) cm |= 1 << c;
    if (!cm) continue;
    for (let r = 0; r < nr; r++) {
      if (!(rm & (1 << r))) continue;
      for (let c = 0; c < nc; c++) {
        if (!(cm & (1 << c))) continue;
        const k = r * nc + c;
        if (best[k] < 0 || rk[i] > rk[best[k]]) best[k] = i;
      }
    }
  }
  return best;
}

// A day may name its own Mystery player (day.wx: someone outside the NFL data, a league friend; added to P and N by
// tools/puzzles/mystery.py so the picker finds him): {clues: seven [label, text] pairs} replaces the clues built from
// the NFL numbers for that day's answer.
export function whoClues(i) {
  const wx = DAY && DAY.wx;
  if (wx && i === DAY.w && Array.isArray(wx.clues) && wx.clues.length === 7) return wx.clues.map(c => [String(c[0]), String(c[1])]);
  const n = PZ.N[i], p = PP[i], pos = p[2], S = k => stat(i, k);
  let line;
  if (pos === 'QB') line = `${nf(S('pass_yards'))} passing yards, ${S('pass_tds')} touchdown passes, ${S('pass_ints')} interceptions`;
  else if (pos === 'RB') line = `${nf(S('rush_yards'))} rushing yards, ${S('rush_tds')} rushing touchdowns, ${nf(S('receptions'))} catches`;
  else if (pos === 'WR' || pos === 'TE') line = `${nf(S('receptions'))} catches, ${nf(S('rec_yards'))} receiving yards, ${S('rec_tds')} touchdown catches`;
  else if (pos === 'DB') line = `${S('def_ints')} interceptions in ${S('games')} games`;
  else line = `${S('def_sacks')} sacks in ${S('games')} games`;
  const honors = [n[4] ? `${n[4]} Pro Bowl${n[4] > 1 ? 's' : ''}` : 'No Pro Bowls', n[5] ? `${n[5]} first-team All-Pro nod${n[5] > 1 ? 's' : ''}` : '', n[6] ? 'Hall of Fame' : ''].filter(Boolean).join(', ');
  const initials = p[0].split(' ').filter(w => !/^(Jr\.?|Sr\.?|II|III|IV)$/.test(w)).map(w => w[0] + '.').join(' ');
  return [
    ['Position', `${POSN[pos]}, played ${yrs(i)}`],
    ['Career', line],
    ['Honors', honors],
    ['Draft', `${n[0]}, round ${n[1]}, pick ${n[2]}`],
    ['College', n[8]],
    ['Teams', andList(teamsOf(i))],
    ['Initials', initials]
  ];
}

// ---------------------------------------------------------------------------
// Scoring: 1,000 points a day (v1 days: College, Mystery, Grid), 1,500 (v2 days, `v: 2`: College, Silhouettes,
// Mystery, Journey, Grid), 1,000 (v3 days, `v: 3`: the same five puzzles, one or two items each) or 600 (v4 days,
// `v: 4`: three of the v3 puzzles, named by the day's `t`).
// Every function reads the live DS/DAY by default; pass a DS-shaped object (and a day) to score something else
// without touching state.

/** Puzzle format of a day entry: 1 (no `v`: three puzzles), 2 (`v: 2`: five puzzles, 1,500 points), 3 (`v: 3`:
 *  five short puzzles, 1,000 points) or 4 (`v: 4`: three short puzzles from `t`, 600 points). 1 for null (and for an
 *  unknown `v`). */
export const dayVersion = (day = DAY) => !day ? 1 : day.v === 5 ? 5 : day.v === 4 ? 4 : day.v === 3 ? 3 : day.v === 2 ? 2 : 1;
/** True on five-puzzle days (v2 AND v3): the day has Silhouettes and a Journey. False on v4 days (three puzzles: ask
 *  hasStep('sil') / hasStep('jr')). Use dayVersion() for anything that depends on the point scale or the item counts. */
export const isV2 = (day = DAY) => { const v = dayVersion(day); return v === 2 || v === 3; };
// The short formats (v3 and v4 days): 1-2 items per puzzle, a 1 x 2 grid, the v3 points and prompts.
const isShort = day => dayVersion(day) >= 3;
/** True on short-daily days: v3, and v4 (whose puzzles are exactly the v3 short formats: 1 x 2 grid, v3 points). */
export const isV3 = (day = DAY) => isShort(day);
/** True on v4 (three-puzzle) days only. */
export const isV4 = (day = DAY) => dayVersion(day) === 4;
/** Most points a day can score: 1,000 (v1, v3), 1,500 (v2), 600 (v4: its three steps at 200). */
export const maxPts = (day = DAY) => TEST_SETS.has(day) ? stepsFor(day).reduce((t, s) => t + s.max, 0) : dayVersion(day) >= 4 ? stepsFor(day).reduce((t, s) => t + s.max, 0) : dayVersion(day) === 2 ? 1500 : 1000;
/** Points per item for a day: {col, grid, who, sil, jr: [guess 1, 2, 3]} (see PTS). Shared objects: never mutate. */
export const ptsTable = (day = DAY) => isShort(day) ? PTS_V3 : PTS_V2;
/** Prompt copy for a day: {col, who, grid, sil, jr}. v1/v2 days share one fixed set; a v3 or v4 day's grid line only
 *  explains franchise history when one of its squares is the Titans (memoized per day entry, frozen). */
export function promptsFor(day = DAY) {
  if (!isShort(day)) return PROMPTS_V2;
  let p = PROMPTS_BY_DAY.get(day);
  if (!p) {
    const s = gridShape(day);
    const titans = [...s.rows, ...s.cols].some(c => critKind(c) === 't' && !!PZ && /Titans/.test(PZ.teams[+String(c).split(':')[1]] || ''));
    p = Object.freeze(Object.assign({}, PROMPTS_V3, {grid: titans ? PROMPTS_V3.grid : PROMPTS_V3.grid.replace(/ Franchise history counts.*$/, '')}));
    PROMPTS_BY_DAY.set(day, p);
  }
  return p;
}
const PROMPTS_BY_DAY = new WeakMap();
/** Mystery points when solved on clue `clues` (1-7): v1/v2 (8 - clues) x 50 (350 ... 50), v3/v4 200 ... 20. */
export const whoWorth = (clues, day = DAY) => isShort(day) ? WHO_V3[Math.min(7, Math.max(1, Math.floor(clues) || 1)) - 1] : (8 - clues) * PTS_V2.who;
/** Number of College players on a day (5 on v1/v2 days, 2 on v3/v4 days; 5 when unknown). */
export const colCount = (day = DAY) => (day && Array.isArray(day.c)) ? day.c.length : 5;

// Grid shape: v1/v2 days are 3 x 3 (rows g[0..2], columns g[3..5]); v3 and v4 days are 1 x 2 (row g[0], columns
// g[1..]; a v4 day without the Grid has no g: 0 x 0).
// Squares are numbered row-major: square k is rows[floor(k / cols.length)] x cols[k % cols.length].
const SHAPES = new WeakMap();
const NO_SHAPE = Object.freeze({rows: Object.freeze([]), cols: Object.freeze([]), n: 0});
/** {rows: [criterion], cols: [criterion], n: squares} for a day ({rows: [], cols: [], n: 0} for null). Memoized per
 *  day entry and frozen. */
export function gridShape(day = DAY) {
  if (!day || typeof day !== 'object') return NO_SHAPE;
  let s = SHAPES.get(day);
  if (!s) {
    const g = Array.isArray(day.g) ? day.g : [];
    const v3 = isShort(day);
    const rows = Object.freeze(v3 ? g.slice(0, 1) : g.slice(0, 3)), cols = Object.freeze(v3 ? g.slice(1) : g.slice(3, 6));
    s = Object.freeze({rows, cols, n: rows.length * cols.length});
    SHAPES.set(day, s);
  }
  return s;
}
/** Square k of a day's grid: {k, r, c, row, col} (r / c are row and column indexes, row / col their criteria), or
 *  null when k is not a square of that grid. */
export function gridSquare(k, day = DAY) {
  const s = gridShape(day);
  k = typeof k === 'number' ? k : Number(k);
  if (!Number.isInteger(k) || k < 0 || k >= s.n) return null;
  const r = Math.floor(k / s.cols.length), c = k % s.cols.length;
  return {k, r, c, row: s.rows[r], col: s.cols[c]};
}

export const gridDone = (ds = DS) => ds.grid.over || ds.grid.cells.every(Boolean);
export const gridScore = (ds = DS) => ds.grid.cells.filter(c => c && c.ok).length;
export const colDone = (ds = DS, day = DAY) => ds.col.a.length >= colCount(day);
export const colScore = (ds = DS, day = DAY) => ds.col.a.filter((a, r) => a === day.c[r][2]).length;
export const whoDone = (ds = DS) => ds.who.done;
export const ptsCol = (ds = DS, day = DAY) => colScore(ds, day) * ptsTable(day).col;
export const ptsWho = (ds = DS, day = DAY) => ds.who.won ? whoWorth(ds.who.clues, day) : 0;
export const ptsGrid = (ds = DS, day = DAY) => gridScore(ds) * ptsTable(day).grid;

// Silhouettes (v2/v3): DS.sil.a holds the option position picked per round (0-3; -1 = locked in unanswered).
const silA = ds => (ds && ds.sil && Array.isArray(ds.sil.a)) ? ds.sil.a : [];
export const silRounds = (day = DAY) => (day && Array.isArray(day.s)) ? day.s.length : 5;
export const silDone = (ds = DS, day = DAY) => silA(ds).length >= silRounds(day);
export const silScore = (ds = DS, day = DAY) => silA(ds).filter((a, r) => !!(day && day.s && day.s[r]) && a === day.s[r].a).length;
export const ptsSil = (ds = DS, day = DAY) => silScore(ds, day) * ptsTable(day).sil;

// Journey (v2/v3): DS.jr = {g: [wrong guesses, like who.g], done, won}. Solved on guess g.length + 1.
const JR0 = {g: [], done: false, won: false};
const jrOf = ds => (ds && ds.jr && Array.isArray(ds.jr.g)) ? ds.jr : JR0;
export const jrDone = (ds = DS) => !!jrOf(ds).done;
/** Guess number (1-3) the Journey was solved on, 0 when missed or unsolved. */
export const jrGuessNo = (ds = DS) => { const j = jrOf(ds); return j.won ? Math.min(j.g.length + 1, 3) : 0; };
export const ptsJr = (ds = DS, day = DAY) => { const n = jrGuessNo(ds); return n ? ptsTable(day).jr[n - 1] : 0; };

const V1_STEPS = [
  {id: 'col', done: colDone, started: (ds = DS) => ds.col.a.length > 0, pts: ptsCol, max: 200, label: 'College', result: (ds = DS, day = DAY) => `${colScore(ds, day)} of 5`},
  {id: 'who', done: whoDone, started: (ds = DS) => ds.who.g.length > 0 || ds.who.clues > 1, pts: ptsWho, max: 350, label: 'Mystery player', result: (ds = DS) => ds.who.won ? `Clue ${ds.who.clues} of 7` : 'Stumped'},
  {id: 'grid', done: gridDone, started: (ds = DS) => ds.grid.cells.some(Boolean), pts: ptsGrid, max: 450, label: 'Grid', result: (ds = DS) => `${gridScore(ds)} of 9`}
];
const V2_STEPS = [
  V1_STEPS[0],
  {id: 'sil', done: silDone, started: (ds = DS) => silA(ds).length > 0, pts: ptsSil, max: 250, label: 'Silhouettes', result: (ds = DS, day = DAY) => `${silScore(ds, day)} of ${silRounds(day)}`},
  V1_STEPS[1],
  {id: 'jr', done: jrDone, started: (ds = DS) => jrOf(ds).g.length > 0 || jrOf(ds).done, pts: ptsJr, max: 250, label: 'Journey', result: (ds = DS) => jrGuessNo(ds) ? `Guess ${jrGuessNo(ds)} of 3` : 'Missed'},
  V1_STEPS[2]
];
// v3 (short daily): 200 points a step. Results follow the day's counts: '1 of 2', '2 of 2', 'Clue 3 of 7',
// 'Guess 1 of 3', '1 of 2'.
const V3_STEPS = [
  Object.assign({}, V1_STEPS[0], {max: 200, result: (ds = DS, day = DAY) => `${colScore(ds, day)} of ${colCount(day)}`}),
  Object.assign({}, V2_STEPS[1], {max: 200}),
  Object.assign({}, V1_STEPS[1], {max: 200}),
  Object.assign({}, V2_STEPS[3], {max: 200}),
  Object.assign({}, V1_STEPS[2], {max: 200, result: (ds = DS, day = DAY) => `${gridScore(ds)} of ${gridShape(day).n}`})
];
// Name the play (from Fri Oct 2 2026, puzzle day PLAY_FROM): every other v4 day from then on plays it in place of the day's
// last puzzle, still three puzzles and 600 points. Two rounds (an offensive play, then a defensive one; js/core/
// plays.js picks them from the day number, so every phone gets the same), 100 points each. Progress: DS.play.a (the
// picked option per round, -1 when locked in unanswered); board entries carry y (rounds right).
export const PLAY_FROM = 5;
const dayNum = day => (PZ && day ? PZ.days.indexOf(day) + 1 : 0);
export const playsOn = (day = DAY) => dayVersion(day) === 4 && dayNum(day) >= PLAY_FROM && (dayNum(day) - PLAY_FROM) % 2 === 0;
const PLAY_ROUNDS = new WeakMap();
/** A day's Name the play rounds ([] on a day without it). */
export function playRounds(day = DAY) {
  if (!playsOn(day)) return [];
  let r = PLAY_ROUNDS.get(day);
  if (!r) { r = playRoundsFor(dayNum(day)); PLAY_ROUNDS.set(day, r); }
  return r;
}
const playA = (ds = DS) => (ds && ds.play && Array.isArray(ds.play.a) ? ds.play.a : []);
export const playDone = (ds = DS, day = DAY) => playA(ds).length >= playRounds(day).length && playRounds(day).length > 0;
export const playScore = (ds = DS, day = DAY) => playA(ds).filter((a, r) => !!playRounds(day)[r] && a === playRounds(day)[r].a).length;
export const ptsPlay = (ds = DS, day = DAY) => playScore(ds, day) * 100;
const PLAY_STEP = {id: 'play', done: playDone, started: (ds = DS) => playA(ds).length > 0, pts: ptsPlay, max: 200, label: 'Name the play',
  result: (ds = DS, day = DAY) => `${playScore(ds, day)} of ${playRounds(day).length || 2}`};

const V1_SLUGS = ['college', 'mystery', 'grid'];
const V2_SLUGS = ['college', 'silhouette', 'mystery', 'journey', 'grid'];
// v4 (three puzzles): the v3 steps (same objects: formats, 200 points each, results) whose ids are in the day's `t`, in
// the canonical order col, sil, who, jr, grid whatever order `t` lists them in (unknown ids and repeats are ignored).
// Memoized per day entry and frozen, so stepsFor(day) === stepsFor(day) and STEPS === stepsFor(DAY).
const V4_SETS = new WeakMap();
function v4Set(day) {
  let s = V4_SETS.get(day);
  if (!s) {
    const t = Array.isArray(day.t) ? day.t : [];
    const steps = V3_STEPS.filter(x => t.includes(x.id));
    const slugs = steps.map(x => V2_SLUGS[V3_STEPS.indexOf(x)]);
    // Name the play days: it takes the last puzzle's place.
    if (playsOn(day) && steps.length) { steps[steps.length - 1] = PLAY_STEP; slugs[slugs.length - 1] = 'plays'; }
    s = {steps: Object.freeze(steps), slugs: Object.freeze(slugs)};
    V4_SETS.set(day, s);
  }
  return s;
}
function fullSet(day) {
  if (!TEST_SETS.has(day)) {
    const types = Array.isArray(day.t) ? day.t : [];
    const classic = V3_STEPS.filter(s => types.includes(s.id));
    const bonus = day.nv === 6 ? freshSteps(day) : TEST_BONUS_STEPS.filter(s => types.includes(s.id));
    const pairs = [...classic.map(s => [s, V2_SLUGS[V3_STEPS.indexOf(s)]]), ...bonus.map(s => [s, s.id])];
    if (day.mix) pairs.sort((x, y) => types.indexOf(x[0].id) - types.indexOf(y[0].id)); // a mixed day: in its list's order
    TEST_SETS.set(day, {steps: Object.freeze(pairs.map(x => x[0])), slugs: Object.freeze(pairs.map(x => x[1]))});
  }
  return TEST_SETS.get(day);
}
/** The step list (v1: 3 steps, v2 and v3: 5, v4: the day's 3) for a day entry. The arrays are shared: never mutate
 *  them. */
export const stepsFor = (day = DAY) => { if(dayVersion(day)===5)return fullSet(day).steps; if(TEST_SETS.has(day)) return TEST_SETS.get(day).steps; const v = dayVersion(day); return v === 4 ? v4Set(day).steps : v === 3 ? V3_STEPS : v === 2 ? V2_STEPS : V1_STEPS; };
/** Route slugs in step order for a day entry (v2 and v3 days share the five slugs; a v4 day has its three:
 *  'college' | 'silhouette' | 'mystery' | 'journey' | 'grid'). */
export const slugsFor = (day = DAY) => dayVersion(day)===5 ? fullSet(day).slugs : TEST_SETS.has(day) ? TEST_SETS.get(day).slugs : dayVersion(day) === 4 ? v4Set(day).slugs : isV2(day) ? V2_SLUGS : V1_SLUGS;
/** True when the day plays the step `id` ('col' | 'sil' | 'who' | 'jr' | 'grid'): v1 days col, who, grid; v2/v3 days
 *  all five; v4 days the three in `t`. */
export const hasStep = (id, day = DAY) => stepsFor(day).some(s => s.id === id);

// Live bindings: today's step set and route slugs (set in initDay; the v1 set until puzzles load).
export let STEPS = V1_STEPS;
export let SLUGS = V1_SLUGS;

export const totalPts = (ds = DS, day = DAY) => stepsFor(day).reduce((t, s) => t + s.pts(ds, day), 0);
export const allDone = (ds = DS, day = DAY) => stepsFor(day).every(s => s.done(ds, day));
export const anyStarted = (ds = DS, day = DAY) => stepsFor(day).some(s => s.started(ds, day) || s.done(ds, day));
export const firstOpen = (ds = DS, day = DAY) => { const i = stepsFor(day).findIndex(s => !s.done(ds, day)); return i < 0 ? 0 : i; };

// Route slugs for today's puzzles
export const slug = stepIndex => SLUGS[stepIndex] || null;
export const stepOf = s => SLUGS.indexOf(s);

// ---------------------------------------------------------------------------
// Actions. Each mutates DS exactly as the old click handlers did, saves, and emits 'progress'.
let muted = false; // __dev.scratch(): actions run on a scratch DS/DAY without saving or emitting
function changed(action, extra) { if (muted) return; saveDS(); emit('progress', Object.assign({action}, extra)); }

// Actions coerce their arguments to integers first (views read data-* attributes, which are strings;
// the old handlers did `+t.dataset.x`), so DS always stores numbers and === comparisons hold.
const toInt = x => (typeof x === 'number' ? x : (x === '' || x == null ? NaN : Number(x)));

// College: answer the next player with option j. Returns {row, correct, ans}, or null when all 5 are
// answered, j is not a valid option index, or the day has no College (a v4 day without it).
export function colPick(j) {
  if (shut()) return null;
  j = toInt(j);
  const row = DS.col.a.length;
  if (!DAY || !hasStep('col') || row >= DAY.c.length) return null;
  if (!Number.isInteger(j) || j < 0 || j >= DAY.c[row][1].length) return null;
  DS.col.a.push(j);
  const ans = DAY.c[row][2];
  const out = {row, correct: j === ans, ans};
  changed('colPick', out);
  return out;
}

// Mystery: show the next clue (only while unsolved and clues < 7, on a day with the Mystery). Returns true when a
// clue was added.
export function whoNextClue() {
  if (shut()) return false;
  if (!hasStep('who') || DS.who.done || DS.who.clues >= 7) return false;
  DS.who.clues++;
  changed('whoNextClue', {clues: DS.who.clues});
  return true;
}

// Mystery: guess player i. Returns 'win' | 'dup' | 'wrong' | 'stumped' (null when already finished,
// i is not a player index, or the day has no Mystery).
export function whoGuess(i) {
  if (shut()) return null;
  i = toInt(i);
  if (!Number.isInteger(i) || !PP[i] || !hasStep('who')) return null;
  const st = DS.who;
  if (st.done) return null;
  if (i === DAY.w) { st.done = true; st.won = true; changed('whoGuess', {result: 'win', i}); return 'win'; }
  if (st.g.includes(i)) return 'dup';
  st.g.push(i);
  let result;
  if (st.clues >= 7) { st.done = true; st.won = false; result = 'stumped'; }
  else { st.clues++; result = 'wrong'; }
  changed('whoGuess', {result, i});
  return result;
}

// Grid: guess player i for square k (row-major over gridShape(): 0-8 on v1/v2 days, 0-1 on v3/v4 days; none on a v4
// day without the Grid). Returns 'dup' | 'ok' | 'no' ('dup' does not mutate; null when the square is taken, the grid
// is over, or k/i are invalid).
export function gridGuess(k, i) {
  if (shut()) return null;
  k = toInt(k); i = toInt(i);
  if (!Number.isInteger(k) || !Number.isInteger(i) || !PP[i]) return null;
  const sq = gridSquare(k);
  if (!sq || gridDone() || DS.grid.cells[k]) return null;
  const r = sq.row, c = sq.col;
  if (DS.grid.cells.some(x => x && x.p === i)) return 'dup';
  const ok = critOk(r, PP[i]) && critOk(c, PP[i]);
  DS.grid.cells[k] = {p: i, ok};
  const result = ok ? 'ok' : 'no';
  changed('gridGuess', {result, k, i});
  return result;
}

// Ends the grid (nothing on a day without the Grid).
export function gridGiveUp() {
  if (shut()) return null;
  if (!hasStep('grid')) return;
  DS.grid.over = true;
  changed('gridGiveUp');
}

// Silhouettes (v2/v3 days, v4 days with them): answer round `round` (0 to rounds - 1, in order: round must equal
// DS.sil.a.length) with option position j (0-3). Returns {round, correct, ans, p} (ans = the right option position,
// p = the answer's player index), or null on a day without Silhouettes (v1), when the round is out of order, already
// answered or out of range, or j is not an option position.
// Name the play: pick option j in round `round` (rounds in order). -> {round, correct, ans} or null.
export function playPick(round, j) {
  if (shut()) return null;
  round = toInt(round); j = toInt(j);
  const R = playRounds();
  if (!hasStep('play') || !Number.isInteger(round) || !Number.isInteger(j)) return null;
  const a = DS.play.a;
  if (round !== a.length || round < 0 || round >= R.length || j < 0 || j >= R[round].o.length) return null;
  a.push(j);
  const out = {round, correct: j === R[round].a, ans: R[round].a};
  changed('playPick', out);
  return out;
}

export function silPick(round, j) {
  if (shut()) return null;
  round = toInt(round); j = toInt(j);
  if (!hasStep('sil') || !Array.isArray(DAY.s) || !Number.isInteger(round) || !Number.isInteger(j)) return null;
  const a = DS.sil.a, S = DAY.s;
  if (round !== a.length || round < 0 || round >= S.length) return null;
  if (j < 0 || j >= S[round].o.length) return null;
  a.push(j);
  const ans = S[round].a;
  const out = {round, correct: j === ans, ans, p: S[round].p};
  changed('silPick', out);
  return out;
}

// Journey (v2/v3 days, v4 days with it): guess player i. Returns 'win' | 'dup' | 'wrong' | 'lost' (lost = the
// third wrong guess), or null on a day without a Journey (v1), when already finished, or i is not a player index.
// Wrong guesses are kept in DS.jr.g (like DS.who.g); 'dup' (a player already guessed) does not mutate.
export function journeyGuess(i) {
  if (shut()) return null;
  i = toInt(i);
  if (!hasStep('jr') || !DAY.j || !Number.isInteger(i) || !PP[i]) return null;
  const st = DS.jr;
  if (st.done) return null;
  if (i === DAY.j.p) { st.done = true; st.won = true; changed('journeyGuess', {result: 'win', i, n: st.g.length + 1}); return 'win'; }
  if (st.g.includes(i)) return 'dup';
  st.g.push(i);
  let result = 'wrong';
  if (st.g.length >= 3) { st.done = true; st.won = false; result = 'lost'; }
  changed('journeyGuess', {result, i});
  return result;
}

// Journey draft line: the day's optional frozen j.d = [draftYear, round | 'U'], else the N entry, else the
// P entry (round, with the first season as the year), else 'Unknown'.
function jrDraftText(day) {
  const p = day.j.p, d = day.j.d;
  if (Array.isArray(d) && d.length) return d[1] === 'U' || d[0] === 'U' || !d[1] ? 'Undrafted' : `${d[0]}, round ${d[1]}`;
  const n = PZ && PZ.N && PZ.N[p];
  if (n && n[0] && n[1]) return `${n[0]}, round ${n[1]}`;
  const r = PP[p] ? PP[p][3] : '';
  if (r === 'U') return 'Undrafted';
  if (/^\d+$/.test(r)) return `${PP[p][4]}, round ${r}`;
  return 'Unknown';
}
/** Both Journey hints for a day, earned or not: [['Position', 'Running back'], ['Draft', '2022, round 2' | 'Undrafted']].
 *  [] on a day without a Journey. */
export function journeyClues(day = DAY) {
  if (!hasStep('jr', day) || !day.j || !PP[day.j.p]) return [];
  const pos = PP[day.j.p][2];
  return [['Position', POSN[pos] || pos], ['Draft', jrDraftText(day)]];
}
/** The hint strings earned so far (one per wrong guess, at most 2): 'Position: Running back', then
 *  'Draft: 2022, round 2' (or 'Draft: Undrafted'). [] on a v1 day. */
export function journeyHints(ds = DS, day = DAY) {
  const n = Math.min(jrOf(ds).g.length, 2);
  return journeyClues(day).slice(0, n).map(([k, v]) => `${k}: ${v}`);
}
/** The Journey path: {colleges: ['Wake Forest', 'Michigan State'] (earliest first), teams: ['Seahawks',
 *  'Chiefs'] (career order), current: 'Chiefs' (last team, null when none)}. null on a day without a Journey (v1). */
export function journeyPath(day = DAY) {
  if (!hasStep('jr', day) || !day.j) return null;
  const colleges = Array.isArray(day.j.col) ? day.j.col.slice() : [];
  const teams = [...String(day.j.t || '')].map(c => PZ.teams[TA.indexOf(c)]).filter(Boolean);
  return {colleges, teams, current: teams.length ? teams[teams.length - 1] : null};
}

// Locks in the score as it is. The caller then runs maybeAutoPost() (the old flow).
// Ends every step the day plays: the grid is over, unanswered College players (and, on v2/v3 days and v4 days with
// them, silhouette rounds) become -1 (wrong), the Mystery (and the Journey) end unsolved. A v4 day's other parts are
// left alone (v1 days: the old lockIn exactly).
export function lockIn() {
  if (TEST || dayVersion() === 5) for (const id of CHALLENGE_IDS) if(hasStep(id)) DS[id] = {...DS[id], done: true};
  if (hasStep('grid')) DS.grid.over = true;
  if (hasStep('col')) while (DS.col.a.length < colCount()) DS.col.a.push(-1);
  if (hasStep('who') && !DS.who.done) { DS.who.done = true; DS.who.won = false; }
  if (hasStep('sil')) while (DS.sil.a.length < silRounds()) DS.sil.a.push(-1);
  if (hasStep('jr') && !DS.jr.done) { DS.jr.done = true; DS.jr.won = false; }
  if (hasStep('play')) while (DS.play.a.length < playRounds().length) DS.play.a.push(-1);
  changed('lockIn');
}

// ---------------------------------------------------------------------------
// League leaderboard (Firebase Firestore, one document per player, anonymous sign-in)
export const LB = {save: null, merge: null, uid: null, players: [], names: {}, ready: false, synced: false, off: false, status: '', posting: false, mode: 'today', dev: DEV_NO_POST};
try { LB.nick = localStorage.getItem('gg-nick') || ''; } catch (_) { LB.nick = ''; }

function lbChanged(why, prev) { emit('lb', {prev: prev || LB.players, why}); }

// Scoring starts on puzzle day 4 (Thu Oct 1 2026, re-released with a new puzzle): the league reset the board there
// (it was day 3, Sep 30, before), so earlier days' scores and the old Oct 1 puzzle's never count on the boards, in
// totals, in streaks or on this phone's streak. Every board doc is read through scoredDoc(): days before SCORE_FROM,
// and entries of a re-released day without its release stamp, are dropped and total / played / last are recomputed
// from the rest. Older docs keep those days in Firestore until that player posts again (postScore writes the
// filtered days back).
export const SCORE_FROM = 4;
export function scoredDoc(p) {
  const days = {};
  Object.keys((p && p.days) || {}).forEach(k => {
    const e = p.days[k];
    if (Number(k) >= SCORE_FROM && e && (e.r || 0) === relOf(Number(k))) days[k] = e;
  });
  const vals = Object.values(days), keys = Object.keys(days).map(Number);
  return Object.assign({}, p, {days, total: vals.reduce((s, d) => s + (Number(d.p) || 0), 0), played: vals.length, last: keys.length ? Math.max(...keys) : 0});
}

// Board rows taken off the leaderboard (players/{uid} doc ids): duplicates from a second phone. The rules only let a
// phone delete its own row, so the league hides them here; the doc can also be deleted in the Firebase console.
const HIDDEN = new Set([
  'xCgRRWXbr6gmvj8hXsZDSpPC2Ug1', // Mitch's second row (250, Sep 30): his 350 row stays
  'Hf23Et9J6rhZbYrHiMfWVJeLDI53'  // Mason's second phone (440, Oct 1, played after his 210): the 210 stands
]);

// One score per member per day: a member who plays again on another phone (a second board row under their name)
// gets nothing for it. Per member (managerFor) and day, the first entry posted counts (entries carry `t`, the
// phone's clock when posted; older entries without one count as earliest) and later ones are dropped from their
// rows (totals recomputed). This phone also never posts a day its member already has from another phone
// (maybeAutoPost: LB.status 'dupe').
export function onePerMember(players) {
  const best = new Map(); // 'manager|day' -> {id, t}
  players.forEach(p => {
    const m = managerFor(p);
    if (!m) return;
    Object.keys(p.days || {}).forEach(k => {
      const t = Number(p.days[k] && p.days[k].t) || 0, key = m + '|' + k, b = best.get(key);
      if (!b || t < b.t || (t === b.t && String(p.id) < String(b.id))) best.set(key, {id: p.id, t});
    });
  });
  return players.map(p => {
    const m = managerFor(p);
    if (!m) return p;
    const drop = Object.keys(p.days || {}).filter(k => best.get(m + '|' + k).id !== p.id);
    if (!drop.length) return p;
    const days = Object.assign({}, p.days);
    drop.forEach(k => { delete days[k]; });
    return scoredDoc(Object.assign({}, p, {days}));
  });
}
// Another phone's row already holds today's score for this phone's member (so this one never posts).
function dupeAt(list) {
  const me = list.find(p => p.id === LB.uid);
  const m = me ? managerFor(me) : (dataMe() || managerOfNick(LB.nick));
  if (!m) return false;
  return list.some(p => p.id !== LB.uid && managerFor(p) === m && !!entryFor(p));
}
export const dupeToday = () => !!LB.ready && dupeAt(LB.raw || LB.players);

// One attempt per member per day: once the board holds today's score for this phone's member (from another phone, or
// from this phone's own row after its saved progress was lost: a cleared browser, the home-screen app vs. Safari) and
// this phone hasn't finished the day itself, the day is closed here: the puzzles don't open and no action plays.
// Returns that board entry ({p, ...}), or null. Unknown until the board loads (and never with the board off).
export function playedElsewhere() {
  if (TEST || !LB.ready || LB.off || !DS || !DAY || allDone()) return null; // (test play is never shut)
  const list = LB.raw || LB.players || [];
  const mine = list.find(p => p.id === LB.uid);
  const own = entryFor(mine);
  if (own) return own;
  const m = mine ? managerFor(mine) : (dataMe() || managerOfNick(LB.nick));
  if (!m) return null;
  const other = list.find(p => p.id !== LB.uid && managerFor(p) === m && !!entryFor(p));
  return other ? entryFor(other) : null;
}
const shut = () => !!playedElsewhere();

const DAILY_FIELDS = ['nick', 'g', 'days', 'total', 'played', 'last']; // what postScore writes
let fbStarted = false;
// The app, anonymous sign-in and Firestore come from the shared layer (fire.js); no config or a failed
// import / sign-in turns the board off, exactly as before.
async function startFirebase() {
  if (fbStarted) return;
  fbStarted = true;
  try {
    const {fs, db, uid} = await getFire();
    LB.uid = uid;
    // The same doc carries 17-0's results ({s17: {n: entry}}, core/seventeen.js): the daily post replaces only its own
    // fields (days whole, so filtered days still drop), and LB.merge adds fields without touching the daily ones.
    if (canWrite()) {
      const ref = () => fs.doc(db, 'players', LB.uid);
      LB.save = body => fs.setDoc(ref(), writeScores(body), {mergeFields: scoreFields(DAILY_FIELDS)});
      LB.merge = body => fs.setDoc(ref(), writeScores(body), {merge: true});
      // (a field replaced whole: the realm, core/realm.js, where a merge would keep what it took away)
      LB.put = (body, fields) => fs.setDoc(ref(), writeScores(body), {mergeFields: scoreFields(fields)});
    }
    fs.onSnapshot(fs.collection(db, 'players'), {includeMetadataChanges: true}, snap => {
      // (nothing in it changed, and it doesn't newly confirm the board's synced: every board on the phone would only
      // redo the same work, so it goes no further)
      const synced = !snap.metadata.fromCache && !snap.metadata.hasPendingWrites;
      if (LB.ready && LB.all && !snap.docChanges({includeMetadataChanges: true}).length && (LB.synced || !synced)) return;
      const prev = LB.players;
      const all = snap.docs.map(d => scoredDoc(readScores(Object.assign({id: d.id}, d.data()))));
      LB.all = all;
      boardFilter();
      LB.ready = true;
      if (!snap.metadata.fromCache && !snap.metadata.hasPendingWrites) LB.synced = true;
      const mine = all.find(p => p.id === LB.uid);
      if (dataGuest()) fixGuestRow(mine);
      else if (mine && mine.nick) LB.nick = mine.nick;
      if (entryFor(mine)) DS.posted = true;
      lbChanged('snapshot', prev);
      maybeAutoPost();
      regradeGrids();
    }, err => { LB.err = err.code; LB.ready = true; lbChanged('error'); });
  } catch (_) { LB.off = true; LB.ready = true; lbChanged('off'); }
}

/** Whether a board doc's scores show on this phone. THE RULE (CLAUDE.md; the owner, Oct 24 2026: "Everyone should be
 *  visible on the scoreboards and Keepfall. No longer shall names be hidden from league members"): everyone's rows
 *  show on every phone, the members', every app user's (Ryan D, Ryan S, anyone added) and every guest's (tagged Guest).
 *  Only a row that is no one's (an old test row: no member, app user or guest) stays hidden, as it always has, except
 *  on the phone that posted it. (owner: kept for callers; who's watching no longer matters.) Every board reads
 *  LB.raw / LB.players, which this filters. */
export function boardShows(p, owner = dataOwner()) {
  if (!p || p.id === LB.uid) return true;
  return !!(memberOf(p) || userOf(p) || p.g);
}
/** The board as this phone sees it (LB.raw, LB.players) from every doc (LB.all). */
function boardFilter() {
  LB.raw = (LB.all || []).filter(p => !HIDDEN.has(p.id) && boardShows(p));
  LB.players = onePerMember(LB.raw);
}
export const displayName = p => { const u = userNamed(p.nick); return u ? u.board || u.name : (p.nick || 'Someone'); }; // an app user by their board name

/** Format of a board day entry: 4 (carries v: 4), 3 (carries v: 3), 2 (carries s, no v), 1 (neither: {p, g, c, w});
 *  0 for none. */
export const entryVersion = d => !d ? 0 : d.v === 5 ? 5 : d.v === 4 ? 4 : d.v === 3 ? 3 : d.s != null ? 2 : 1;

// A player's posted entry for puzzle day pnum, or null. On a v2, v3 or v4 day an entry counts only when its format
// matches the day's version: one without the v2 fields was posted for the day's earlier three-puzzle version
// (Sep 29 2026 was re-released mid-day), so it no longer counts as played that day, and posting the new score
// replaces it. v1 days take any entry, as before.
// `day` (default: puzzle day pnum's entry) is the day the entry is judged against.
export function entryFor(p, pnum = PNUM, day = dayFor(pnum)) {
  const d = p && p.days && p.days[pnum];
  if (!d || (d.r || 0) !== relOf(pnum)) return null;
  const v = dayVersion(day);
  return v >= 2 && entryVersion(d) !== v ? null : d;
}

/** The board day entry postScore() writes for a DS on a day: v1 {p, g, c, w}; v2 {p, g, c, w, j, s};
 *  v3 {v: 3, p, c, s, w, j, g}; v4 {v: 4, p, ...} with only the fields of the day's three steps, in the v3 order
 *  (e.g. {v: 4, p, c, s, w} or {v: 4, p, w, j, g}). c / s / g = College players, faces and grid squares right; w = the
 *  Mystery clue it was solved on (0 = stumped); j = the Journey guess it was solved on (0 = missed). */
export function boardEntry(ds = DS, day = DAY) {
  const w = ds.who.won ? ds.who.clues : 0;
  if (dayVersion(day) >= 4) {
    const e = {v: dayVersion(day), p: totalPts(ds, day)}, has = id => hasStep(id, day);
    if (has('col')) e.c = colScore(ds, day);
    if (has('sil')) e.s = silScore(ds, day);
    if (has('who')) e.w = w;
    if (has('jr')) e.j = jrGuessNo(ds);
    if (has('grid')) e.g = gridScore(ds);
    if (has('play')) e.y = playScore(ds, day);
    if (dayVersion(day) === 5) e.b = Object.fromEntries(stepsFor(day).filter(s => CHALLENGE_IDS.includes(s.id)).map(s => [s.id, s.pts(ds, day)]));
    return e;
  }
  if (dayVersion(day) === 3) return {v: 3, p: totalPts(ds, day), c: colScore(ds, day), s: silScore(ds, day), w, j: jrGuessNo(ds), g: gridScore(ds)};
  const e = {p: totalPts(ds, day), g: gridScore(ds), c: colScore(ds, day), w};
  if (isV2(day)) { e.j = jrGuessNo(ds); e.s = silScore(ds, day); } // Journey guess no (0 = missed), faces right
  return e;
}

// Posting is automatic (there is no Post button): a finished day posts once the board has loaded (so the post keeps
// the days already on your doc), under your leaderboard name: the nick, else the member picked on the welcome
// screen. A failed post retries by itself when the phone comes back online, when the app is shown again, and on a
// backoff timer (15 s, doubling to 5 min).
let retryT = 0, retryMs = 0;
export function postName() {
  if (LB.nick) return LB.nick;
  const m = dataMe();
  return m ? dataName(m) : dataGuest() || '';
}
function scheduleRetry() {
  clearTimeout(retryT);
  retryMs = Math.min(retryMs ? retryMs * 2 : 15000, 300000);
  retryT = setTimeout(maybeAutoPost, retryMs);
}
try {
  addEventListener('online', () => maybeAutoPost());
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') maybeAutoPost(); });
} catch (_) {}

export function maybeAutoPost() {
  // (the online / visibility listeners can fire before the puzzles have loaded: nothing to post yet)
  if (status !== 'ready' || !DAY) return;
  if (TEST || !allDone() || DS.posted || !LB.save || !LB.ready || LB.posting || LB.status === 'denied' || LB.status === 'full') return;
  // Already on the board today from another of this member's phones: the first score stands.
  if (dupeAt(LB.raw || LB.players)) { if (LB.status !== 'dupe') { LB.status = 'dupe'; lbChanged('status'); } return; }
  postScore(postName());
}

export async function postScore(nick) {
  if (TEST || !LB.save || LB.posting) return; // test play never posts
  LB.posting = true; LB.status = 'posting'; lbChanged('status');
  const me = LB.players.find(p => p.id === LB.uid);
  const days = Object.assign({}, me && me.days);
  if (!entryFor(me)) days[PNUM] = Object.assign(boardEntry(), relOf(PNUM) ? {r: relOf(PNUM)} : null, {t: Date.now()});
  const vals = Object.values(days);
  const body = {nick: (nick || '').trim().slice(0, 24), g: asGuest(), days, total: vals.reduce((s, d) => s + (d.p || 0), 0), played: vals.length, last: PNUM};
  try {
    await LB.save(body);
    DS.posted = true; saveDS(); LB.status = 'posted'; LB.nick = body.nick;
    try { localStorage.setItem('gg-nick', body.nick); } catch (_) {}
    clearTimeout(retryT); retryMs = 0;
  } catch (e) {
    LB.status = e && e.code === 'permission-denied' ? 'denied' : e && e.code === 'resource-exhausted' ? 'full' : 'failed';
    if (LB.status === 'failed') scheduleRetry();
  }
  LB.posting = false; lbChanged('status');
}

// Grid re-grading (Nov 5 2026, the owner: John's Earl Campbell for Titans x Texas on Nov 4 was right). The puzzle file
// had no college for most players who began before 1985 (Earl Campbell's Texas among them), so a right answer could
// be marked wrong; the colleges are now filled in from nflverse. Each phone re-judges the Grid squares it answered
// wrong over the last two weeks against the current data (its own saved progress, never another phone's): a square
// that now fits both its row and column turns right, and when that day's posted board entry has fewer grid squares
// than the progress now does, the entry gains the squares and their points. Only ever adds; a right square never
// turns wrong. The rules let a phone write only its own row, so each player's points arrive from their own phone
// the next time it opens the app.
export const REGRADE_DAYS = 14;
let regrading = false;
/** Re-judges a saved progress object's wrong Grid squares (in place) against the current player data. Returns how many
 *  squares turned right. */
export function regradeDS(ds, day) {
  if (!ds || !ds.grid || !Array.isArray(ds.grid.cells) || !day || !hasStep('grid', day)) return 0;
  let n = 0;
  for (let k = 0; k < gridShape(day).n; k++) {
    const cell = ds.grid.cells[k], sq = gridSquare(k, day);
    if (!cell || cell.ok || !sq || !PP[cell.p]) continue;
    if (critOk(sq.row, PP[cell.p]) && critOk(sq.col, PP[cell.p])) { cell.ok = true; cell.re = 1; n++; }
  }
  return n;
}
/** The board entry for day `pnum` with the grid squares a re-graded progress adds (and their points), or null when the
 *  entry already has them (or has no grid). */
export function regradedEntry(entry, ds, day) {
  if (!entry || entry.g == null || !ds || !day) return null;
  const g = gridScore(ds);
  if (!(g > (Number(entry.g) || 0))) return null;
  return Object.assign({}, entry, {g, p: (Number(entry.p) || 0) + (g - (Number(entry.g) || 0)) * ptsTable(day).grid});
}
export async function regradeGrids() {
  if (status !== 'ready' || !PZ || regrading || !LB.save || !LB.synced || LB.posting || !LB.uid) return;
  regrading = true;
  try {
    const me = (LB.all || []).find(p => p.id === LB.uid), fixes = {};
    for (let n = Math.max(SCORE_FROM, PNUM - REGRADE_DAYS); n <= PNUM; n++) {
      const day = dayFor(n);
      if (!day || !hasStep('grid', day)) continue;
      const live = n === PNUM && !TEST, key = 'gg-v3-daily-' + n;
      let ds = live ? DS : null;
      if (!ds) {
        let raw = null;
        try { raw = JSON.parse(localStorage.getItem(key)); } catch (_) { raw = null; }
        if (!raw || typeof raw !== 'object') continue;
        ds = loadDS(raw, day, n);
      }
      if (regradeDS(ds, day)) {
        if (live) { saveDS(); emit('progress', {action: 'regrade'}); }
        else { try { localStorage.setItem(key, JSON.stringify(ds)); } catch (_) {} }
      }
      const e = regradedEntry(entryFor(me, n, day), ds, day);
      if (e) fixes[n] = e;
    }
    if (!Object.keys(fixes).length || LB.posting) return;
    const days = Object.assign({}, me.days, fixes), vals = Object.values(days);
    const body = {nick: (postName() || me.nick || '').trim().slice(0, 24), g: asGuest(), days,
      total: vals.reduce((s, d) => s + (Number(d.p) || 0), 0), played: vals.length, last: Math.max(Number(me.last) || 0, ...Object.keys(days).map(Number))};
    LB.posting = true;
    try { await LB.save(body); } catch (_) { /* the next board snapshot tries again */ }
    LB.posting = false;
  } finally { regrading = false; }
}

// ---------------------------------------------------------------------------
// Share
// v1 days: the exact old text. v2 days add a "Faces" line after College and a "Journey" line after Mystery.
// v3 days: the v2 lines with two squares each for College and Faces, and the grid's squares on one "Grid" line.
// v4 days: the v3 lines of the day's three steps only, in step order (a step's line once it is done).
export function shareText(ds = DS, day = DAY) {
  const leagueName = DATA && DATA.league ? DATA.league.name : 'Gridiron Gangbang';
  const ver = dayVersion(day), v2 = ver >= 2;
  const sq = c => c && c.ok ? '🟩' : '🟥';
  // The header date is today's (a dev ?day= preview shows the previewed puzzle day's date instead).
  const when = devDay && PZ ? dateOf(PNUM) : new Date();
  const lines = [`${day?.test?'Test day · ':''}${leagueName} daily, ${when.toLocaleDateString('en-US', {month: 'short', day: 'numeric'})}: ${nf(totalPts(ds, day))} pts`];
  if (ver >= 4) {
    const line = {
      col: () => 'College ' + ds.col.a.map((a, r) => day.c[r] && a === day.c[r][2] ? '🟩' : '🟥').join(''),
      sil: () => 'Faces ' + silA(ds).map((a, r) => day.s[r] && a === day.s[r].a ? '🟩' : '🟥').join(''),
      who: () => ds.who.won ? `Mystery player: clue ${ds.who.clues} of 7` : 'Mystery player: stumped',
      jr: () => jrGuessNo(ds) ? `Journey: guess ${jrGuessNo(ds)} of 3` : 'Journey: missed',
      grid: () => 'Grid ' + ds.grid.cells.slice(0, gridShape(day).n).map(sq).join(''),
      play: () => 'Plays ' + playA(ds).map((a, r) => playRounds(day)[r] && a === playRounds(day)[r].a ? '🟩' : '🟥').join('')
    };
    stepsFor(day).forEach(s => { if (s.done(ds, day)) lines.push(line[s.id] ? line[s.id]() : `${s.label}: ${s.result(ds, day)}`); });
    return lines.join('\n');
  }
  if (colDone(ds, day)) lines.push('College ' + ds.col.a.map((a, r) => a === day.c[r][2] ? '🟩' : '🟥').join(''));
  if (v2 && silDone(ds, day)) lines.push('Faces ' + silA(ds).map((a, r) => day.s[r] && a === day.s[r].a ? '🟩' : '🟥').join(''));
  if (whoDone(ds)) lines.push(ds.who.won ? `Mystery player: clue ${ds.who.clues} of 7` : 'Mystery player: stumped');
  if (v2 && jrDone(ds)) lines.push(jrGuessNo(ds) ? `Journey: guess ${jrGuessNo(ds)} of 3` : 'Journey: missed');
  if (gridDone(ds)) {
    if (ver === 3) lines.push('Grid ' + ds.grid.cells.slice(0, gridShape(day).n).map(sq).join(''));
    else { lines.push(`Grid ${gridScore(ds)}/9`); for (let r = 0; r < 3; r++) lines.push(ds.grid.cells.slice(r * 3, r * 3 + 3).map(sq).join('')); }
  }
  return lines.join('\n');
}

// ---------------------------------------------------------------------------
// Loading
let ensureP = null;
// Idempotent. Fetches puzzles.json, sets the day values and DS, emits 'ready'; then at idle
// builds the search index and starts Firebase. Rejects on failure (the next call retries).
export function ensure() {
  if (ensureP) return ensureP;
  status = 'loading';
  loadError = null;
  ensureP = Promise.all([fetch(PUZZLES_URL).then(r => {
    if (!r.ok) throw new Error('puzzles.json HTTP ' + r.status);
    return r.json();
  }), fetch(TRIVIA_URL).then(r => {
    if (!r.ok) throw new Error('trivia-v6.json HTTP ' + r.status);
    return r.json();
  })]).then(([pz, tv]) => {
    TV = tv && tv.v === 1 ? tv : null;
    initDay(pz);
    status = 'ready';
    emit('ready', {PNUM});
    buildIndexIdle();
    idle(() => { startFirebase(); });
    idle(() => warmDeepCuts());
  }).catch(e => {
    status = 'error';
    loadError = e;
    ensureP = null;
    emit('error', {error: e});
    throw e;
  });
  return ensureP;
}

// ---------------------------------------------------------------------------
// Derivations (read-only)

// Manager id for a leaderboard nick: first word, letters only, equal to a manager's name.
function managerOfNick(nick) {
  const w = String(nick || '').trim().split(/\s+/)[0] || '';
  const k = w.toLowerCase().replace(/[^\p{L}]/gu, '');
  if (!k || !DATA || !DATA.managers) return null;
  const m = DATA.managers.find(x => String(x.name).toLowerCase() === k);
  return m ? m.id : null;
}
function managerFor(p) {
  if (p.id === LB.uid && LB.uid) return dataMe() || (dataGuest() ? null : managerOfNick(displayName(p)));
  // A guest's row (g) is never a league member's, whatever its name.
  return p.g ? null : managerOfNick(displayName(p));
}
/** The league member a board doc belongs to (manager id), or null: what the boards group rows by. */
export const memberOf = p => (p ? managerFor(p) : null);
/** The app user a board doc belongs to (data.USERS: {id, name}), or null. */
export const userOf = p => (p && !managerFor(p) ? userNamed(p.nick) : null);
/** Whose scores a board doc's are: its league member (manager id), an app user ('user:' + id), or the doc alone
 *  ('row:' + doc id). A member's or user's rows from several phones go together. */
export function boardKey(p) {
  const m = memberOf(p), u = m ? null : userOf(p);
  return m || (u ? 'user:' + u.id : 'row:' + (p && p.id));
}
/** The manager id behind a board key, or null (an app user or a lone row). */
export const keyManager = k => (/^(row|user):/.test(String(k)) ? null : k);

// ---------------------------------------------------------------------------
// Guests: someone not in the league makes their own player (data.setGuest), a name their games post under. Their
// board doc carries g: true, so it never counts as a league member's (managerOfNick goes by the first name), and the
// boards tag it.
/** Whether this phone posts as a guest. */
export const asGuest = () => !!dataGuest();
/** Whether a board doc is a guest's (this phone's own row, as soon as it's made a guest); an app user's isn't. */
export const guestOf = p => !!(p && (p.g || (LB.uid && p.id === LB.uid && dataGuest()))) && !userOf(p);
/** Why a guest can't play under a name, or '' when they can: blank, no letters, a league member's first name, or
 *  another player's name on the boards. */
export function guestNameProblem(name) {
  const n = String(name || '').trim();
  if (!n) return 'Enter a name.';
  if (n.length > 24) return 'Keep it to 24 characters.';
  if (!/\p{L}/u.test(n)) return 'Use at least one letter.';
  if (n.toLowerCase() === 'someone') return 'Pick a name of your own.';
  const m = managerOfNick(n);
  if (m) return `${dataName(m)} is a league member. Pick another name.`;
  const u = userReserving(n);
  if (u) return `${u.name} has a login: pick yourself on Who are you?, or another name.`;
  const low = n.toLowerCase();
  if ((LB.raw || []).some(p => p.id !== LB.uid && String(p.nick || '').trim().toLowerCase() === low)) return 'Someone already plays under that name.';
  return '';
}
// The posting name and this phone's board row follow who you are: a guest's name and flag go up at once (a row
// already on the board is renamed), and a member who was a guest loses the flag.
// A guest who picks a league member posts under the member's name from then on.
function setNick(n) { LB.nick = n; try { localStorage.setItem('gg-nick', n); } catch (_) {} }
function fixGuestRow(mine) {
  const g = dataGuest(), m = dataMe();
  if (g && LB.nick !== g) setNick(g);
  const want = !mine ? null : g ? (mine.nick !== g || !mine.g ? {nick: g, g: true} : null)
    : mine.g ? Object.assign({g: false}, m ? {nick: dataName(m).slice(0, 24)} : null) : null;
  if (want && LB.merge) LB.merge(want).catch(() => {});
}
let wasGuest = null;
dataSub(type => {
  if (type !== 'me') return;
  if (TEST) setTest(false);
  if (LB.all) boardFilter(); // a solo app user's rows (and on the owner's phone, everyone's) show or hide with who this phone is
  const m = dataMe();
  if (wasGuest && m && LB.nick === wasGuest) setNick(dataName(m).slice(0, 24));
  wasGuest = dataGuest();
  fixGuestRow(LB.uid && (LB.raw || []).find(p => p.id === LB.uid));
  lbChanged('status');
});
try { wasGuest = dataGuest(); } catch (_) {}

// Today-mode sub line for a board day entry. v1 entries ({p, g, c, w}): the exact old text. v2 entries
// (they carry s and/or j): the five parts in play order. v3 entries (v: 3): the same five parts out of the day's
// counts: 'College 1/2, faces 2/2, ID on clue 3, path on guess 1, grid 1/2'. v4 entries (v: 4): the parts of the
// day's three steps only, the first one capitalized: 'College 1/2, faces 2/2, ID on clue 3',
// 'Faces 2/2, ID on clue 3, path on guess 2', 'No ID, path on guess 2, grid 1/2' (the entry's own fields when the day
// is not a v4 day).
function daySub(d, day) {
  if(d.v===5) return `${d.p || 0} of ${maxPts(day)} points · ${stepsFor(day).length} games`;
  const id = d.w ? 'ID on clue ' + d.w : 'no ID';
  if (d.v === 4) {
    const F = {col: 'c', sil: 's', who: 'w', jr: 'j', grid: 'g', play: 'y'};
    const ids = dayVersion(day) === 4 ? stepsFor(day).map(s => s.id) : V3_STEPS.map(s => s.id).concat('play').filter(k => d[F[k]] != null);
    const nc = day && Array.isArray(day.c) ? day.c.length : 2, ns = day && Array.isArray(day.s) ? day.s.length : 2;
    const ng = day && gridShape(day).n || 2;
    const part = {col: () => `College ${d.c || 0}/${nc}`, sil: () => `faces ${d.s || 0}/${ns}`, who: () => id,
      jr: () => d.j ? 'path on guess ' + d.j : 'no path', grid: () => `grid ${d.g || 0}/${ng}`, play: () => `plays ${d.y || 0}/2`};
    const s = ids.map(k => part[k]()).join(', ');
    return s.charAt(0).toUpperCase() + s.slice(1);
  }
  if (d.v === 3) {
    const nc = day && Array.isArray(day.c) ? day.c.length : 2, ns = day && Array.isArray(day.s) ? day.s.length : 2;
    const ng = day && gridShape(day).n || 2;
    return `College ${d.c}/${nc}, faces ${d.s || 0}/${ns}, ${id}, ${d.j ? 'path on guess ' + d.j : 'no path'}, grid ${d.g}/${ng}`;
  }
  if (d.s == null && d.j == null) return `College ${d.c}/5, grid ${d.g}/9, ${id}`;
  return `College ${d.c}/5, faces ${d.s || 0}/5, ${id}, ${d.j ? 'path on guess ' + d.j : 'no path'}, grid ${d.g}/9`;
}

function tieRanks(rows, key) {
  let rank = 0, prev = null;
  rows.forEach((r, i) => { if (r[key] !== prev) { rank = i + 1; prev = r[key]; } r.rank = rank; });
  return rows;
}

// One board row per league member: a member who has played on more than one phone or browser (Safari and the
// home-screen app are two) has a doc from each. Their days are put together (a day on both keeps the higher score),
// so totals, streaks and today's score are the member's own; the row stands as this phone's doc when it is one of
// them, else the most recent. Docs with no member stay as they are.
function byMember(players) {
  const groups = new Map(), out = [];
  players.forEach(p => {
    const k = boardKey(p), m = keyManager(k) || (k.startsWith('user:') ? k : null);
    if (!m) { out.push(p); return; }
    if (!groups.has(m)) { groups.set(m, []); out.push(m); }
    groups.get(m).push(p);
  });
  return out.map(x => {
    if (typeof x !== 'string') return x;
    const rows = groups.get(x);
    if (rows.length === 1) return rows[0];
    const rep = rows.find(r => r.id === LB.uid) || rows.slice().sort((a, b) => (b.last || 0) - (a.last || 0))[0];
    const days = {};
    rows.forEach(r => Object.entries(r.days || {}).forEach(([n, d]) => { if (d && (!days[n] || (Number(d.p) || 0) > (Number(days[n].p) || 0))) days[n] = d; }));
    const keys = Object.keys(days).map(Number), vals = Object.values(days);
    return Object.assign({}, rep, {days, total: vals.reduce((t, d) => t + (Number(d.p) || 0), 0), played: vals.length, last: keys.length ? Math.max(...keys) : 0});
  });
}

// Board rows exactly as the old leaderboardHTML built them (same sub strings, sort and tie ranks),
// plus {rank, me, managerId, move}. mode: 'today' | 'season' | 'streaks' (default LB.mode).
// players defaults to LB.players (pass a list to compute rows for something else); pnum defaults to today; day (today's
// mode only) defaults to puzzle day pnum's entry.
export function boardRows(mode = LB.mode, players = LB.players, pnum = PNUM, day = dayFor(pnum)) {
  players = byMember(players);
  if (mode === 'streaks') {
    const rows = players.map(p => {
      const s = streakOf(p);
      if (!s.best) return null;
      return {id: p.id, name: displayName(p), current: s.current, best: s.best, me: p.id === LB.uid, managerId: managerFor(p), guest: guestOf(p)};
    }).filter(Boolean).sort((a, b) => b.current - a.current || b.best - a.best);
    let rank = 0, pc = null, pb = null;
    rows.forEach((r, i) => { if (r.current !== pc || r.best !== pb) { rank = i + 1; pc = r.current; pb = r.best; } r.rank = rank; });
    return rows;
  }
  const rows = players.map(p => {
    if (mode === 'today') {
      const d = entryFor(p, pnum, day);
      return d ? {id: p.id, name: displayName(p), pts: d.p, sub: daySub(d, day)} : null;
    }
    if (!p.played) return null;
    return {id: p.id, name: displayName(p), pts: p.total || 0, sub: `${p.played} day${p.played === 1 ? '' : 's'} played, ${Math.round((p.total || 0) / p.played)} a day`};
  }).filter(Boolean).sort((a, b) => b.pts - a.pts);
  tieRanks(rows, 'pts');
  const byId = new Map(players.map(p => [p.id, p]));
  let before = null;
  if (mode === 'season') {
    // Rank by total before today's points; players whose only day is today are 'new'.
    const prevRows = players.map(p => {
      if (!p.played) return null;
      const t = p.days && p.days[pnum];
      if (p.played - (t ? 1 : 0) <= 0) return null;
      return {id: p.id, pts: (p.total || 0) - ((t && t.p) || 0)};
    }).filter(Boolean).sort((a, b) => b.pts - a.pts);
    tieRanks(prevRows, 'pts');
    before = new Map(prevRows.map(r => [r.id, r.rank]));
  }
  rows.forEach(r => {
    const p = byId.get(r.id);
    r.me = r.id === LB.uid;
    r.managerId = managerFor(p);
    r.guest = guestOf(p);
    r.move = mode === 'season' ? (before.has(r.id) ? before.get(r.id) - r.rank : 'new') : null;
  });
  return rows;
}

// Social line: today's players (board rows, highest first), how many regulars there are,
// who is still to play, and the leader's name.
export function social(players = LB.players, pnum = PNUM) {
  const played = boardRows('today', players, pnum);
  // A regular has posted at least once (played > 0, last >= 1) within the last 7 puzzle days.
  // Without the played/last guard, docs that never posted count as regulars in the first week (PNUM <= 7).
  const recent = p => (p.played || 0) > 0 && (p.last || 0) >= 1 && p.last >= pnum - 7;
  const today = p => !!entryFor(p, pnum);
  // One person per league member (a member can have rows from several phones): played today when any of their rows
  // has today's score, still to play when none does. Rows with no member are one person each.
  const who = boardKey;
  const people = new Map();
  players.forEach(p => {
    const k = who(p), e = people.get(k) || {rows: [], recent: false, today: false};
    e.rows.push(p); e.recent = e.recent || recent(p); e.today = e.today || today(p);
    people.set(k, e);
  });
  const regulars = [...people.values()].filter(e => e.recent || e.today).length;
  const stillToPlay = [...people.values()].filter(e => e.recent && !e.today).map(e => {
    // the member's most recent row stands for them (this phone's when it is one of them)
    const p = e.rows.find(x => x.id === LB.uid) || e.rows.slice().sort((x, y) => (y.last || 0) - (x.last || 0))[0];
    return {id: p.id, name: displayName(p), managerId: managerFor(p), me: e.rows.some(x => x.id === LB.uid)};
  });
  const leaderRow = played[0] || null;
  return {played, regulars, stillToPlay, leader: leaderRow ? leaderRow.name : null, leaderRow};
}

// Points for a saved day (DS-shaped object) on puzzle day pnum, or null before puzzles load. On a v3 or v4 day only
// progress stamped with that version (v: 3, v: 4) counts (as when it is loaded: anything else scores 0).
export function pointsFor(ds, pnum = PNUM) {
  if (!PZ) return null;
  const day = dayFor(pnum);
  if ((dayVersion(day) >= 3 || relOf(pnum)) && !stampOk(ds, day, pnum)) ds = {};
  return totalPts(freshDS(ds, day), day);
}

// Streak from this phone's saved days (localStorage gg-daily-N). A day counts when every step of that
// day's version is done (3, 5, 5 or the v4 day's 3); it is perfect when its points equal that day's maxPts (1,000,
// 1,500, 1,000 or 600). On v3 and v4 days only progress stamped with the day's version counts. Days before
// SCORE_FROM never count.
export function streakLocal() {
  const done = new Set(), perfect = new Set();
  const consider = (n, ds) => {
    if (!(n >= SCORE_FROM && n <= PNUM)) return;
    const day = dayFor(n);
    if (!day || !allDone(ds, day)) return;
    done.add(n);
    if (pointsFor(ds, n) === maxPts(day)) perfect.add(n);
  };
  try {
    for (let k = 0; k < localStorage.length; k++) {
      const key = localStorage.key(k);
      const m = /^gg-v3-daily-(\d+)$/.exec(key || '');
      if (!m || +m[1] === PNUM) continue;
      let raw = null;
      try { raw = JSON.parse(localStorage.getItem(key)); } catch (_) { raw = null; }
      if (!raw || typeof raw !== 'object') continue;
      const day = PZ ? dayFor(+m[1]) : null;
      if ((dayVersion(day) >= 3 || relOf(+m[1])) && !stampOk(raw, day, +m[1])) continue;
      consider(+m[1], freshDS(raw, day));
    }
  } catch (_) {}
  if (PNUM) consider(PNUM, TEST ? readDS('gg-v3-daily-' + PNUM, DAY, PNUM) : DS); // (the real day, not test play)
  const todayDone = done.has(PNUM);
  let current = 0;
  for (let n = todayDone ? PNUM : PNUM - 1; n >= 1 && done.has(n); n--) current++;
  return {current, best: bestRun(done), atRisk: !todayDone && current > 0, done, perfect};
}

function bestRun(set) {
  let best = 0;
  set.forEach(n => {
    if (set.has(n - 1)) return;
    let len = 0;
    while (set.has(n + len)) len++;
    if (len > best) best = len;
  });
  return best;
}

// Streak from a leaderboard doc's days keys. The current streak ends at PNUM or PNUM-1.
export function streakOf(doc) {
  const set = new Set(Object.keys((doc && doc.days) || {}).map(Number).filter(n => n > 0));
  let current = 0;
  const start = set.has(PNUM) ? PNUM : PNUM - 1;
  for (let n = start; n >= 1 && set.has(n); n--) current++;
  return {current, best: bestRun(set)};
}

// Grade ladder (spec 7.7), applied to total / max: 100% PERFECT DAY, 85% ALL-PRO, 65% PRO BOWL,
// 45% STARTER, 25% PRACTICE SQUAD. max defaults to today's maxPts() (1,000 on v1 days, so the v1 ladder is unchanged; 600 on v4 days).
// Display only. Used as an array callback (arr.map(gradeFor)) the index is ignored.
export function gradeFor(total, max) {
  const t = Number(total) || 0;
  let m = Number(max);
  if (!(m > 0) || arguments.length > 2) m = maxPts();
  const at = x => t * 1000 >= x * m; // t / m >= x / 1000, exact in integers
  return at(1000) ? 'PERFECT DAY' : at(850) ? 'ALL-PRO' : at(650) ? 'PRO BOWL' : at(450) ? 'STARTER' : at(250) ? 'PRACTICE SQUAD' : 'CUT DAY';
}

// DEEP CUT: player i is a valid answer for the square, its fame is at or below the 25th
// percentile of all valid answers for that square, and the square has at least 8 valid answers.
// r and c are criteria strings (e.g. 't:5'), or row/column indexes into today's gridShape() (rows and columns
// 0-2 on v1/v2 days; row 0 and columns 0-1 on v3/v4 days).
const deepCache = new Map();
const squareCrit = (r, c) => {
  if (typeof r !== 'number' && typeof c !== 'number') return [r, c];
  const s = gridShape();
  return [typeof r === 'number' ? s.rows[r] : r, typeof c === 'number' ? s.cols[c] : c];
};
// The fame cutoff for a square (one scan over every player, ~5 ms; memoized).
function deepCutoff(R, C) {
  const key = R + '|' + C;
  let cut = deepCache.get(key);
  if (cut === undefined) {
    const fr = critFn(R), fc = critFn(C);
    const fames = [];
    for (let j = 0; j < PP.length; j++) if (fr(PP[j]) && fc(PP[j])) fames.push(PP[j][7]);
    fames.sort((a, b) => a - b);
    cut = fames.length >= 8 ? fames[Math.ceil(0.25 * fames.length) - 1] : null;
    deepCache.set(key, cut);
  }
  return cut;
}
export function deepCut(r, c, i) {
  if (!PZ || i == null || !PP[i]) return false;
  const [R, C] = squareCrit(r, c);
  const cut = deepCutoff(R, C);
  if (cut == null) return false;
  return critOk(R, PP[i]) && critOk(C, PP[i]) && PP[i][7] <= cut;
}
/** True when deepCut() for this square is already computed (a call costs nothing). */
export function deepReady(r, c) {
  if (!PZ || !DAY) return false;
  const [R, C] = squareCrit(r, c);
  return deepCache.has(R + '|' + C);
}
/** Computes today's DEEP CUT cutoffs (every square of gridShape(): nine on v1/v2 days, two on v3/v4 days), one square
 *  per idle callback, then calls done(). ensure() runs it at idle, so render-time deepCut() calls are normally free. */
export function warmDeepCuts(done) {
  if (!PZ || !DAY) { if (done) done(); return; }
  const day = DAY, todo = [], sq = k => gridSquare(k, day);
  for (let k = 0; k < gridShape(day).n; k++) if (!deepReady(sq(k).r, sq(k).c)) todo.push(k);
  const step = () => {
    if (DAY !== day) return;
    const k = todo.shift();
    if (k == null) { if (done) done(); return; }
    const [R, C] = squareCrit(sq(k).r, sq(k).c);
    deepCutoff(R, C);
    idle(step);
  };
  if (!todo.length) { if (done) done(); return; }
  idle(step);
}

// Debug only (never called by the app): emit a synthetic event, e.g.
// daily.__dev.emit('lb', {prev: daily.LB.players, why: 'snapshot'}) after editing LB.players in the console.
// __dev.scratch(day, ds, fn) runs fn() synchronously with DAY/DS/STEPS/SLUGS/PTS/PROMPTS swapped for a scratch
// day and DS (freshDS-normalized for that day), with saving and 'progress' events muted, then restores everything;
// returns fn's result. For core checks (actions on crafted v2 / v3 / v4 days) only.
export const __dev = {
  emit: (type, detail) => emit(type, detail),
  devDayFrom,
  freshDS: (raw, day) => freshDS(raw, day),
  scratch(day, ds, fn) {
    const keep = {DAY, DS, STEPS, SLUGS, PTS, PROMPTS, muted};
    DAY = day; DS = freshDS(ds, day); STEPS = stepsFor(day); SLUGS = slugsFor(day); PTS = ptsTable(day); PROMPTS = promptsFor(day); muted = true;
    try { return fn(DS); } finally { DAY = keep.DAY; DS = keep.DS; STEPS = keep.STEPS; SLUGS = keep.SLUGS; PTS = keep.PTS; PROMPTS = keep.PROMPTS; muted = keep.muted; }
  },
  // The saved-progress rule for a crafted day (the stamp check + freshDS) without localStorage: for the core checks.
  loadDS: (raw, day) => loadDS(raw, day)
};
