import * as features from '../core/features.js';
// The games on Home (views/puzzles.js; Home is a console dashboard since Dec 2 2026, Evan: "Console dashboard
// (PlayStation 5, Xbox, Netflix)": views/dashboard.js and dash-hub.js draw it, views/dash-model.js arranges it): the
// catalogue and each game's state as plain data, the same on every phone, and the boards' rows.
// The rows come from each game's core (boardRows: daily.LB.raw / LB.players, the board as this phone may see it: THE
// RULE, CLAUDE.md). 17-0's, the drill's, Kick It's and Return Man's cores load at idle (loadCores; 17-0's and the
// drill's with their day files); until then their states are new, with `pending`.
// The shelf of game cases that lived here (the cases, their backs, the case up close, the disc launch, Evan's flip
// pills: Oct - Nov 2026) is retired; the covers, booklets and discs stay on GAMES as the record (a game page's About
// shows a printed back).
// Exports: GAMES, ACCENT, gameOpen(id), gamesFor(), gamePath(id), isFresh(g), dailyKind(), progHTML() (and progBarHTML,
// progParts, fracOf, perfectOf, doneCount), puzzleRingHTML(o), stateOf(g) (below: what a state carries), loadCores(then),
// coresSettled(), the boards' pieces (rowHTML(row, {sub, who, ale}), seasonRowsOf(id), SUB_TODAY, placeText(s),
// boardNoteText(...), tileHTML), testingAll(), testAll(on).
// Owner: PUZZLES.
import * as ui from '../core/ui.js';
import * as data from '../core/data.js';
import * as daily from '../core/daily.js';
import {ringHTML, stepParts, maxPts, gradeGold, itemCount, shortSub} from './board.js';
import {aleFor} from '../core/realm-pay.js';

const esc = data.esc;
const nf = n => data.nf(n);
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

// The games in list order. kind: what sort of thing it is ('daily': one a day, finished and then waiting for tomorrow;
// 'anytime': goes on, never finished; 'watch': the Media Room); tile, its 3:4 tile (456 x 608) and bg, the blurred
// backdrop behind it as the hero (400 x 225), both made from its cover by tools/home/tiles.py (a changed one gets a new
// version there and here; quoted in full, since that tool reads this list); title: the game page's nav title; cd: the
// countdown's words once it's played; beta: a tag for a game still being worked on; fresh: NEW until that day
// (YYYY-MM-DD, the phone's local date), for a game just released. The record of the retired cases (the owner's art,
// Oct 2026): art, its cover (the tiles are cut from it); book and disc, the booklet and the disc that were in it;
// back, a printed back cover (a game page's About shows it, views/dash-hub.js).
export const GAMES = [
  // (Daily Puzzles first: Nov 11 2026, Evan: "Make the daily puzzles the first option when launching the app")
  {id: 'puzzles', name: 'Daily Puzzles', title: 'Daily Puzzles', kind: 'daily', tile: 'img/games/tiles/puzzles-v1.webp', bg: 'img/games/tiles/puzzles-bg-v1.webp', art: 'img/games/puzzles-cover-v2.webp', book: 'img/games/puzzles-book.webp', disc: 'img/games/puzzles-disc.webp', cd: 'New puzzles in'},
  // (Gridiron Rivals, released to everyone Nov 10 2026, NEW until December)
  {id: 'dynasty', name: 'Gridiron Rivals', title: 'Gridiron Rivals', kind: 'anytime', tile: 'img/games/tiles/dynasty-v1.webp', bg: 'img/games/tiles/dynasty-bg-v1.webp', art: 'img/games/dynasty-cover-v3.webp', book: 'img/games/dynasty-book-v4.webp', disc: 'img/games/dynasty-disc-v4.webp', fresh: '2026-12-01'},
  {id: '17-0', name: '17–0', title: '17–0', kind: 'daily', tile: 'img/games/tiles/seventeen-v1.webp', bg: 'img/games/tiles/seventeen-bg-v1.webp', art: 'img/games/seventeen-cover.webp', book: 'img/games/seventeen-book.webp', disc: 'img/games/seventeen-disc.webp', cd: 'New board in'},
  {id: 'drill', name: 'Two-Minute Drill', title: 'Two-Minute Drill', kind: 'daily', tile: 'img/games/tiles/drill-v1.webp', bg: 'img/games/tiles/drill-bg-v1.webp', art: 'img/games/drill-cover-v2.webp', book: 'img/games/drill-book.webp', disc: 'img/games/drill-disc.webp', cd: 'Next drill in'},
  {id: 'kick', name: 'Kick It', title: 'Kick It', kind: 'daily', tile: 'img/games/tiles/kick-v1.webp', bg: 'img/games/tiles/kick-bg-v1.webp', art: 'img/games/kick-cover-v3.webp', book: 'img/games/kick-book.webp', disc: 'img/games/kick-disc.webp', cd: 'New kicks in'},
  {id: 'return', name: 'Return Man', title: 'Return Man', kind: 'daily', tile: 'img/games/tiles/return-v1.webp', bg: 'img/games/tiles/return-bg-v1.webp', art: 'img/games/return-man-cover.webp', book: 'img/games/return-book.webp', disc: 'img/games/return-disc.webp', cd: 'Next kickoff in'},
  // (Blitz Breakout, Dec 1 2026, Evan: "Start designing a Jetpack joyride like game called blitz breakout": views/blitz.js,
  // the side-on flight game; BETA while it's being designed, its leaderboard in the game. Its cover, printed back and disc
  // are Evan's art (Dec 1 2026, cut from his picture of the case by tools/blitz/case_crop.py); the booklet is our own
  // (tools/blitz/booklet.cjs). A daily game since Dec 2 2026, one run a day (Evan: "Make the blitz breakout game mode a daily
  // game. The Keepfall and Gridiron Rivals games should be the only repeatable games"))
  {id: 'blitz', name: 'Blitz Breakout', title: 'Blitz Breakout', kind: 'daily', cd: 'Next run in', tile: 'img/games/tiles/blitz-v1.webp', bg: 'img/games/tiles/blitz-bg-v1.webp', art: 'img/games/blitz-cover-v2.webp', back: 'img/games/blitz-back-v1.webp', book: 'img/games/blitz-book-v3.webp', disc: 'img/games/blitz-disc-v2.webp', beta: true},
  {id: 'keep', name: 'Keepfall', title: 'Keepfall', kind: 'anytime', tile: 'img/games/tiles/keep-v1.webp', bg: 'img/games/tiles/keep-bg-v1.webp', art: 'img/games/keepfall-cover-v2.webp', book: 'img/games/keepfall-book-v2.webp', disc: 'img/games/keepfall-disc-v2.webp'},
  // (the Media Room, Nov 24 2026, Evan: "Create a new disc on the Home Screen for the media room": every video in the app,
  // the press conferences and the Happy Meals, in views/media.js; it replaced League › Media. NEW for two weeks)
  {id: 'media', name: 'Media Room', title: 'Media Room', kind: 'watch', tile: 'img/games/tiles/media-v1.webp', bg: 'img/games/tiles/media-bg-v1.webp', art: 'img/games/media-cover-v4.webp', book: 'img/games/media-book-v1.webp', disc: 'img/games/media-disc-v1.webp', fresh: '2026-12-08', watch: true}
];
// Who a game is open to: Rivals is everyone's with a profile (features.js dynastyOpen, Nov 10 2026); a phone that
// hasn't said who it is gets it once it has.
const ONLY = {dynasty: who => features.dynastyOpen(who, who ? null : data.user())};
/** Whether game id is open on this phone (who: the phone's member). */
export const gameOpen = (id, who = data.me()) => !ONLY[id] || ONLY[id](who);
/** The games this phone's list shows, in order. */
export const gamesFor = (who = data.me()) => GAMES.filter(g => gameOpen(g.id, who));
/** A game's page (pushed over the list): Daily Puzzles' is /puzzles/daily. */
export const gamePath = id => (id === 'puzzles' ? '/puzzles/daily' : `/puzzles/${id}`);

// ============================================================================ Daily Puzzles
const ready = () => daily.status === 'ready' && !!daily.DAY;
/** 'error' | 'loading' | 'new' (nothing played) | 'started' | 'played' (today's score came from another phone) |
 *  'done' (every puzzle finished). */
export function dailyKind() {
  if (daily.status === 'error') return 'error';
  if (!ready()) return 'loading';
  if (daily.allDone()) return 'done';
  if (daily.playedElsewhere()) return 'played';
  return daily.anyStarted() ? 'started' : 'new';
}
/** Progress of step i as a fraction (the run cover's rule): items answered for College, Silhouettes and Grid; 1 when
 *  done for the rest. */
export function fracOf(i) {
  const s = daily.STEPS[i], ds = daily.DS;
  if (s.done()) return 1;
  if (s.id === 'col') return Math.min(1, ds.col.a.length / (itemCount('col') || 1));
  if (s.id === 'sil') return Math.min(1, ((ds.sil && ds.sil.a) || []).length / (itemCount('sil') || 1));
  if (s.id === 'grid') return Math.min(1, ds.grid.cells.filter(Boolean).length / (itemCount('grid') || 1));
  return 0;
}
export const perfectOf = i => daily.STEPS[i].done() && daily.STEPS[i].pts() === daily.STEPS[i].max;
export const doneCount = () => daily.STEPS.filter(s => s.done()).length;
/** The bar alone: one segment per puzzle, filled as far as it's played (Home's hero: no words under it). */
export const progBarHTML = () => `<div class="c-prog" aria-hidden="true">${daily.STEPS.map((_, i) => `<i class="c-prog-s"><b class="c-prog-f${perfectOf(i) ? ' is-perfect' : ''}" style="transform:scaleX(${fracOf(i)})"></b></i>`).join('')}</div>`;
/** One segment per puzzle, filled as far as it's played, and "1 of 3 done". */
export function progHTML() {
  return progBarHTML() + `<p class="c-prog-t">${esc(`${doneCount()} of ${daily.STEPS.length} done`)}</p>`;
}
/** The bar as numbers, one a puzzle: [{f: the share played (0..1), p: every point of it won}] (a tile draws its own). */
export const progParts = () => daily.STEPS.map((_, i) => ({f: fracOf(i), p: perfectOf(i)}));
/** Today's ring as a finished day wears it, the total in its middle (the game page's result; o: size, stroke). */
export function puzzleRingHTML({size = 88, stroke = 8} = {}) {
  const total = daily.totalPts(), max = nf(maxPts());
  return ringHTML(stepParts(), {size, stroke, center: `<span class="gm-ringn">${esc(nf(total))}</span>`,
    label: `Today: ${nf(total)} of ${max} points`, cls: 'gm-ring'});
}
// Your place on a board's rows today, as numbers: {rank, of, up} (up: who's above you, best first, [{key, name}], for
// Home to tell when someone passes you); null off the board, and in Test play (its result is never posted, so a row of
// yours there is another day's doing).
const placeOf = (rows, test) => {
  const me = !test && (rows || []).find(r => r.me);
  if (!me) return null;
  const who = r => ({key: String(r.key || (r.managerId ? 'm_' + r.managerId : '') || r.id || r.name || ''), name: String(r.name || '')});
  return {rank: me.rank, of: rows.length, up: rows.filter(r => r.rank < me.rank).map(who)};
};
function dailyBoard() {
  if (daily.status === 'error') return 'wait';
  if (daily.LB.off || daily.LB.err) return 'off';
  return daily.LB.ready ? 'ready' : 'loading';
}
function puzzlesState() {
  const k = dailyKind(), test = !!daily.TEST;
  if (k === 'loading') return {kind: 'loading'};
  if (k === 'error') return {kind: 'error'};
  const rows = dailyBoard() === 'ready' ? safe(() => daily.boardRows('today')).map(r => ({...r, val: nf(r.pts)})) : [];
  // (the day as numbers, for Home's dashboard: how many puzzles, how many are left, the points so far and to be had,
  // the puzzles' names, the bar, your place)
  const of = daily.STEPS.length, info = {of, left: of - doneCount(), pts: daily.totalPts(), max: maxPts(), labels: daily.STEPS.map(s => s.label), bar: safe(progParts), place: placeOf(rows, test)};
  if (k === 'new' || k === 'started') return {kind: k, test, ...info, ...unplayed(dailyBoard(), rows)};
  const base = {kind: 'done', test, ...info, board: dailyBoard(), rows};
  if (k === 'played') {
    const e = daily.playedElsewhere() || {}, p = Number(e.p) || 0;
    return {...base, pts: p, playedElsewhere: true, chip: `${nf(p)} PTS`, gold: false,
      vis: tileHTML(nf(p), 'points'), head: `${nf(p)} points`, lines: ['Played on another phone']};
  }
  const total = daily.totalPts(), max = nf(maxPts()), grade = daily.gradeFor(total);
  return {...base, grade, chip: `${nf(total)} PTS`, vis: puzzleRingHTML(), head: grade, gold: gradeGold(grade), lines: [`${nf(total)} of ${max} points`]};
}
const safe = f => { try { return f() || []; } catch (e) { console.error(e); return []; } };
const safeN = f => { try { return f() || 0; } catch (e) { console.error(e); return 0; } };
/** What a daily game not finished today carries beside its kind: today's board so far. */
const unplayed = (board = 'loading', rows = []) => ({board, rows});

// ============================================================================ 17-0, the drill, Kick It
// Their cores, once loaded (17-0's and the drill's need their day files).
const C = {sv: null, dr: null, kk: null, rm: null, bz: null};
let BZB = null; // (Blitz's board, core/blitz-board.js: with its core, C.bz)
export const __dev = {cores: C}; // (the kit's checks put a core in place)
let coresAsked = false;
// (Home's dashboard asks too: coresLeft counts the cores asked for and not yet in, or failed; coreLate holds who asked
// while they were on their way, so a screen mounted after another asked still hears each one come in. Emptied once
// they're all in: nothing more will come, and a closed screen's callback isn't kept.)
let coresLeft = 0;
const coreLate = new Set();
/** Loads the daily games' cores once (17-0's and the drill's with their day files; Blitz's with its board); then() after each one that
 *  comes in (its state is real from then on: no more `pending`). Asked again while they're on their way, then is told
 *  of the rest too. */
export function loadCores(then) {
  if (coresAsked) { if (coresLeft > 0 && typeof then === 'function') coreLate.add(then); return; }
  coresAsked = true;
  const got = (k, m) => { C[k] = m; if (TEST_ALL && !m.testing()) m.setTest(true); if (typeof then === 'function') then(); }; // (one loaded in test mode joins it)
  const ask = (k, load) => {
    coresLeft++;
    let open = true; // (counted off once, in or failed)
    const settle = () => { if (!open) return; open = false; if (--coresLeft <= 0) { coresLeft = 0; coreLate.clear(); } };
    load().then(m => {
      const late = [...coreLate];
      settle();
      try { got(k, m); } finally { late.forEach(fn => { try { fn(); } catch (e) { console.error(e); } }); }
    }).catch(() => settle());
  };
  ask('sv', () => import('../core/seventeen.js').then(m => m.load().then(() => m)));
  ask('dr', () => import('../core/drill.js').then(m => m.load().then(() => m)));
  ask('kk', () => import('../core/kick.js'));
  if (gameOpen('return')) ask('rm', () => import('../core/return.js'));
  ask('bz', () => Promise.all([import('../core/blitz.js'), import('../core/blitz-board.js')]).then(([b, bb]) => { BZB = bb; return b; }));
}
/** Whether every core asked for is in (or couldn't be loaded): nothing more to wait for before Home settles. */
export const coresSettled = () => coresAsked && coresLeft === 0;

// ============================================================================ The owner's test mode
// One button for every game (the owner's ask, Oct 2026: at the top right of Daily Games, on his phones only): each
// game's Test play (views/testplay.js) at once, today's games started fresh in their sandboxes, never posted and never
// counted (the Franchise's pay too comes only from what's posted); on again, they all start fresh again; off, the real
// day comes back as it was.
let TEST_ALL = false;
/** Whether any of today's games is in its sandbox. */
export const testingAll = () => !!daily.TEST || Object.values(C).some(m => m && m.testing());
/** Every game fresh in its sandbox (on), or all back to the real day (off). */
export function testAll(on) {
  TEST_ALL = !!on;
  if (!daily.setTest(TEST_ALL) && TEST_ALL) daily.ensure().then(() => { if (TEST_ALL && !daily.TEST) daily.setTest(true); }, () => {});
  Object.values(C).forEach(m => { if (m) m.setTest(TEST_ALL); });
}
const boardOf = m => safe(() => [m.boardState()])[0] || 'loading';
// A season's word on its card (the season screen's verdicts, views/seventeen.js, cut to a headline).
const SEASON = [[17, 'Perfect season'], [16, 'One from perfect'], [14, 'A juggernaut'], [11, 'Playoff team'], [8, 'On the bubble'], [5, 'Rebuilding year'], [0, 'Top-three pick']];
function seventeenState() {
  const sv = C.sv;
  if (!sv) return {kind: 'new', pending: true, ...unplayed()};
  const n = sv.todayNumber(), day = sv.dayState(n), test = sv.testing();
  const rows = boardOf(sv) === 'ready' ? safe(() => sv.boardRows('today', n)).map(r => ({...r, val: `${r.w}–${r.l}`})) : [];
  const mine = rows.find(r => r.me);
  const res = day.played || (!test && mine ? {w: mine.w, l: mine.l, ppg: mine.p} : null);
  if (!res) {
    const k = day.pick.filter(x => x != null).length;
    return k ? {kind: 'started', test, picked: k, of: 5, place: null, ...unplayed(boardOf(sv), rows)}
      : {kind: 'new', test, place: null, ...unplayed(boardOf(sv), rows)};
  }
  return {kind: 'done', test, board: boardOf(sv), rows, gold: res.w === 17,
    w: res.w, l: res.l, ppg: Number(res.ppg) || 0, chip: `${res.w}–${res.l}`, place: placeOf(rows, test),
    vis: tileHTML(`${res.w}–${res.l}`, 'record', res.w === 17 ? 'is-gold' : ''),
    head: SEASON.find(([w]) => res.w >= w)[1],
    lines: [`${(Number(res.ppg) || 0).toFixed(1)} points a game`]};
}
function drillState() {
  const dr = C.dr;
  if (!dr) return {kind: 'new', pending: true, ...unplayed()};
  const n = dr.todayNumber(), day = dr.dayState(n), test = dr.testing();
  const rows = boardOf(dr) === 'ready' ? safe(() => dr.boardRows(n)).map(r => ({...r, val: `${r.r} ${r.u}–${r.h}`})) : [];
  const mine = rows.find(r => r.me);
  if (!day.result && !(mine && !test)) {
    // (today's leaderboard before your game's over too: the owner's ask, Oct 24 2026)
    return {kind: day.acts ? 'started' : 'new', test, place: null, ...unplayed(boardOf(dr), rows)};
  }
  const r = day.result || mine.r;
  let us = mine && mine.u, them = mine && mine.h, how = '', grade = mine ? mine.grade : null;
  if (day.result) {
    try {
      const s = dr.game(n), t = dr.resultText(s);
      us = s.us; them = s.them; how = t.sub;
      grade = dr.gradeOf(n, day.acts).grade;
    } catch (e) { console.error(e); }
  }
  const head = r === 'W' ? 'You win' : r === 'T' ? 'Tied. Overtime' : 'You lose';
  const letter = grade == null ? '' : dr.gradeLetter(grade);
  return {kind: 'done', test, board: boardOf(dr), rows,
    r, us: us != null ? us : null, them: them != null ? them : null, letter, chip: us != null ? `${r} ${us}–${them}` : String(r), gold: false, place: placeOf(rows, test),
    vis: tileHTML(r, us != null ? `${us}–${them}` : '', 'is-' + r),
    head, lines: [[letter && `Grade ${letter}`, how].filter(Boolean).join(' · ')].filter(Boolean)};
}
function kickState() {
  const K = C.kk;
  if (!K) return {kind: 'new', pending: true, ...unplayed()};
  const n = K.todayNumber(), day = K.dayState(n), test = K.testing();
  const rows = boardOf(K) === 'ready' ? safe(() => K.boardRows(n)).map(r => ({...r, val: String(r.m)})) : [];
  const mine = rows.find(r => r.me);
  const off = day.official || (!test && mine ? {made: mine.m, longest: mine.l} : null);
  if (!off) {
    return day.list.length ? {kind: 'started', test, made: day.made, missed: day.missed, place: null, ...unplayed(boardOf(K), rows)}
      : {kind: 'new', test, place: null, ...unplayed(boardOf(K), rows)};
  }
  return {kind: 'done', test, board: boardOf(K), rows,
    made: off.made, longest: off.longest || 0, chip: `${off.made} MADE`, gold: false, place: placeOf(rows, test),
    vis: tileHTML(String(off.made), 'made'),
    head: plural(off.made, 'field goal'), lines: [off.longest ? `Longest ${off.longest} yds` : 'No makes today']};
}
function returnState() {
  // One return a day (the owner's ask, Oct 26 2026: "Change to one attempt a day"; from Oct 20 it was replayed as often
  // as you liked): once it's run (on any of your phones: the board shows it), a finished day's, like Kick It's: your
  // yards, the scoreboard, the next kickoff's countdown. Test play's sandbox still runs it back as often as the owner
  // likes: there it stays new.
  const RM = C.rm;
  if (!RM) return {kind: 'new', pending: true, ...unplayed()};
  const n = RM.todayNumber(), day = RM.dayState(n), test = RM.testing(), board = boardOf(RM);
  const rows = board === 'ready' ? safe(() => RM.boardRows(n)).map(r => ({...r, val: nf(r.y)})) : [];
  const mine = rows.find(r => r.me), best = day.official ? day.official.yards : !test && mine ? mine.y : null;
  const back = unplayed(board, rows);
  if (RM.live(n)) return {kind: 'started', test, live: true, place: null, ...back};
  if (best == null || test) return {kind: 'new', test, place: null, ...back};
  const place = mine ? `${ui.ordinal(mine.rank)} of ${rows.length} today` : '';
  const tds = day.official ? day.official.tds : mine ? mine.td : 0;
  return {kind: 'done', test, board, rows,
    vis: tileHTML(nf(best), 'yds'),
    yds: best, tds: tds || 0, chip: `${nf(best)} YDS`, gold: false, place: placeOf(rows, test),
    head: 'Your return today', lines: [[tds ? plural(tds, 'touchdown') : '', place].filter(Boolean).join(' · ')].filter(Boolean)};
}
// Blitz Breakout: one run a day (Dec 2 2026; it went on before). Today's run as this profile has it (this phone's, or
// another phone's on the board: core/blitz-board.js todayOf), its yards and place; never a run under way (the game's
// screen is the only way to one, and it ends there). Test play's sandbox runs as often as the owner likes: new.
function blitzState() {
  const B = C.bz, BB = BZB;
  if (!B || !BB) return {kind: 'new', pending: true, ...unplayed()};
  const n = B.dayNumber(), test = B.testing(), board = boardOf(BB);
  const rows = board === 'ready' ? safe(() => BB.boardRows(n)).map(r => ({...r, val: nf(r.y)})) : [];
  const t = BB.todayOf(n), back = unplayed(board, rows);
  if (!t.played || test) return {kind: 'new', test, place: null, ...back};
  const mine = rows.find(r => r.me), yds = Math.max(t.y, mine ? mine.y : 0);
  const place = mine ? `${ui.ordinal(mine.rank)} of ${rows.length} today` : '';
  return {kind: 'done', test, board, rows, vis: tileHTML(nf(yds), 'yds'), yds, chip: `${nf(yds)} YDS`, gold: false, place: placeOf(rows, test),
    head: 'Your run today', lines: [[mine && mine.c ? plural(mine.c, 'coin') : t.c ? plural(t.c, 'coin') : '', place, t.elsewhere ? 'on another phone' : ''].filter(Boolean).join(' · ')].filter(Boolean)};
}
// The games that go on (no day's final, countdown or league board) and the Media Room say only whether this phone has
// opened them (each one's own first-visit flag); reading one never starts or changes a save.
const seenState = flag => () => ({kind: ui.lsGet(flag) === '1' ? 'started' : 'new'});
const keepState = seenState('gg-realm-seen'), dynastyState = seenState('gg-dynasty-seen'), mediaState = seenState('gg-media-seen');
const STATE = {blitz: blitzState, media: mediaState, puzzles: puzzlesState, '17-0': seventeenState, drill: drillState, kick: kickState, return: returnState, keep: keepState, dynasty: dynastyState};

// ============================================================================ The boards' pieces
// ACCENT: each game's colour, out of its cover (behind its tile while the picture loads, its hero's and its page's tint).
export const ACCENT = {puzzles: '#B5452F', '17-0': '#A0721F', drill: '#D23B2F', kick: '#C9A227', return: '#A31F34', keep: '#AEB9BD', dynasty: '#3FA9F5', media: '#E3342F', blitz: '#2457D6'};
/** Whether a game is still just released (its fresh day not yet come). */
export const isFresh = (g, t = new Date()) => !!(g && g.fresh) && `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}` < g.fresh;
/** A result as a big tile: the number or letter, a small word under it (cls: 'is-gold', the drill's 'is-W' / 'is-L' / 'is-T'). */
export const tileHTML = (big, small, cls = '') => `<span class="gm-tile ${cls}"><b class="n2">${esc(big)}</b>${small ? `<small>${esc(small)}</small>` : ''}</span>`;
/** A line under each of today's rows, by game: what it was today (the season's rows carry their own: seasonRowsOf). */
export const SUB_TODAY = {
  puzzles: r => r.sub || '',
  '17-0': r => `${(Number(r.p) || 0).toFixed(1)} points a game`,
  drill: r => (r.grade != null ? `Call grade ${Math.round(r.grade)}` : ''), // (its letter is by the score)
  kick: r => (r.l ? `Longest ${r.l} yds` : ''),
  return: r => (r.td ? plural(r.td, 'touchdown') : ''), // (one kickoff a day: its yards are the row's)
  blitz: r => plural(r.c, 'coin')
};
/** The season's board for a game (every day so far, the board as this phone may see it): rows with val and sub. */
export function seasonRowsOf(id) {
  if (id === 'puzzles') return dailyBoard() === 'ready' ? safe(() => daily.boardRows('season')).map(r => ({...r, val: nf(r.pts)})) : [];
  if (id === 'blitz') return BZB && boardOf(BZB) === 'ready' ? safe(() => BZB.seasonRows()).map(r => ({...r, val: `${nf(r.y)} yds`, sub: plural(r.played, 'day')})) : [];
  const M = {'17-0': C.sv, drill: C.dr, kick: C.kk, return: C.rm}[id];
  if (!M || boardOf(M) !== 'ready') return [];
  if (id === '17-0') return safe(() => M.boardRows('all')).map(r => ({...r, val: `${r.w}–${r.l}`, sub: `${plural(r.seasons, 'season')}${r.perfect ? ` · ${r.perfect} perfect` : ''}`}));
  if (id === 'drill') return safe(() => M.seasonRows()).map(r => ({...r, val: `${r.pts} pts`, sub: `${r.w}–${r.l}${r.t ? `–${r.t}` : ''} · ${plural(r.played, 'game')}`}));
  if (id === 'kick') return safe(() => M.seasonRows()).map(r => ({...r, val: `${r.m} made`, sub: `${plural(r.played, 'day')} · longest ${r.l} yds`}));
  return safe(() => M.seasonRows()).map(r => ({...r, val: `${nf(r.y)} yds`, sub: `${plural(r.played, 'day')} · longest ${nf(r.l)}`}));
}
// What a place on today's board pays in Keepfall's Ale (the owner's ask, Oct 25 2026: "+#" by each position), on the
// ranked games' boards (core/realm-pay.js: Daily Puzzles, 17-0, the Two-Minute Drill). short: "+3.2K".
const aleTxt = (n, short) => '+' + (short ? (n >= 1000 ? `${+(n / 1000).toFixed(1)}K` : String(n)) : nf(n));
/** A board row. who: a tap shows the row's team (17-0's board: a button, data-gm-who its key). ale: show what the
 *  place pays in Ale ('short': "+3.2K"). sub: the line under the name, and the larger avatar. */
export function rowHTML(r, {sub = false, who = false, ale = false} = {}) {
  const pay = ale ? aleFor(r.rank) : 0;
  const label = `${ui.ordinal(r.rank)}, ${r.name}${r.me ? ', you' : ''}${r.guest ? ', guest' : ''}: ${r.val}${r.letter ? `, grade ${r.letter}` : ''}${pay ? `, pays ${nf(pay)} Ale` : ''}${sub && r.sub ? `. ${r.sub}` : ''}`;
  // With sub, the line under the name in its compact form (a puzzle day's "Clue 5 · Path 2/3 · Plays 1/2", up to
  // two lines; the label keeps the full text), and the Ale under the score, so neither cuts the line off.
  const short = sub && r.sub ? shortSub(r.sub) : null, line = sub ? short || r.sub : '';
  const aleTag = pay ? `<span class="gm-r-ale is-grain" aria-hidden="true"><i class="rl-coin"></i>${aleTxt(pay, ale === 'short')}</span>` : '';
  // a graded game (the Two-Minute Drill) shows its letter by the score, coloured as on the drill's own board
  const grade = r.letter ? `<span class="gm-r-gr is-${esc(String(r.letter)[0])}" aria-hidden="true">${esc(r.letter)}</span>` : '';
  const open = who && r.key
    ? `<div class="gm-r-w" role="listitem"><button type="button" class="gm-r is-tap${r.me ? ' is-me' : ''}" data-gm-who="${esc(r.key)}" aria-label="${esc(`${label}. Show ${r.me ? 'your' : 'their'} team.`)}">`
    : `<div class="gm-r${r.me ? ' is-me' : ''}" role="listitem" aria-label="${esc(label)}">`;
  return open
    + `<span class="gm-r-rk${r.rank <= 3 ? ' is-r' + r.rank : ''}" aria-hidden="true">${r.rank}</span>`
    + `<span class="gm-r-av" aria-hidden="true">${ui.nickAvatar(r.name, {size: sub ? 30 : 22, managerId: r.managerId || null, you: r.me})}</span>`
    + `<span class="gm-r-nm" aria-hidden="true"><span class="gm-r-t">${esc(r.name)}${r.me ? ' <i class="gm-r-you">YOU</i>' : r.guest ? ' <i class="gm-r-you is-g">GUEST</i>' : ''}</span>${line ? `<span class="gm-r-s${short ? ' is-two' : ''}">${esc(line)}</span>` : ''}</span>`
    + (sub && aleTag
      ? `${grade}<span class="gm-r-vs"><span class="gm-r-v" aria-hidden="true">${esc(r.val)}</span>${aleTag}</span>`
      : `${aleTag}${grade}<span class="gm-r-v" aria-hidden="true">${esc(r.val)}</span>`)
    + (who && r.key ? '</button></div>' : '</div>');
}
/** What stands in a board's place when it has no rows to show ('' when it has; board: a state's board, 'ready' |
 *  'loading' | 'off' | 'wait'; season: the Season's board): 'Loading…', 'The scoreboard isn’t connected right now',
 *  'No season yet', and on Today with no rows 'No one’s played today yet.'. */
export function boardNoteText(board, rows, season) {
  if (board === 'loading') return 'Loading…';
  if (board !== 'ready') return 'The scoreboard isn’t connected right now';
  if (!(rows || []).length) return season ? 'No season yet' : 'No one’s played today yet.';
  return '';
}
/** Your place on a state's board today, in words: "2nd of 5 today" ('' off the board). A state's `place` has it as
 *  numbers. */
export function placeText(s) {
  const me = s.rows && s.rows.find(r => r.me);
  return me ? `${ui.ordinal(me.rank)} of ${s.rows.length} today` : '';
}
/** A game as it stands now, the same on every phone (never throws; a core not in yet reads as new, with `pending`).
 *  kind: 'loading' | 'error' (Daily Puzzles alone) | 'new' | 'started' | 'done'; test: in its Test play sandbox.
 *  For a daily game: board ('ready' | 'loading' | 'off' | 'wait'), rows (today's, each with val), and done: vis (the
 *  result's markup), head, lines, chip (the result in a few capitals: '740 PTS', '14–3', 'W 24–21', '7 MADE',
 *  '412 YDS'), gold, place ({rank, of, up: [{key, name}] who's above you} on today's board; null off it or in Test
 *  play). And as numbers:
 *    Daily Puzzles  of (puzzles), left (not finished), pts (so far; the board's when played on another phone), max,
 *                   labels (the puzzles' names), bar ([{f, p}] a puzzle), grade (done: 'ALL-PRO'), playedElsewhere
 *    17-0           started: picked, of; done: w, l, ppg
 *    the Drill      done: r ('W' | 'L' | 'T'), us, them (null when the score isn't known), letter (the call grade's)
 *    Kick It        started: made, missed; done: made, longest
 *    Return Man     started: live; done: yds, tds
 *    Blitz          done: yds (one run a day since Dec 2 2026)
 *  The games that go on (Rivals, Keepfall) and the Media Room say only new or started (this phone has opened it). */
export function stateOf(g) {
  try { return STATE[g.id](); } catch (e) { console.error(e); return {kind: 'new'}; }
}
