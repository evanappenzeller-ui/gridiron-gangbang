// Core checks for the dev gallery (#/_kit). Each check compares the new core modules
// against a copy of the old single-file app's formulas, or against a hand-computed value.
// Nothing here writes to storage or to the league board.
// Owner: foundation (core).

import * as data from './data.js';
import * as daily from './daily.js';
import * as fire from './fire.js';
import * as motw from './motw.js';
import * as week from './week.js';
import {playByName} from './plays.js';
import * as laytrack from './laytrack.js';
import * as avatars from './avatars.js';
import * as ui from './ui.js';
import college from '../views/college.js';
import silhouette from '../views/silhouette.js';
import plays from '../views/plays.js';
import {GAMES, gamesFor, gamePath, rowHTML} from '../views/games.js';
import * as realmPay from './realm-pay.js';

// ---------------------------------------------------------------------------
// Old formulas, copied from the old index.html

function oldDayIndex(PZ) {
  const [y, m, d] = PZ.start.split('-').map(Number);
  const t = new Date();
  return Math.max(0, Math.round((Date.UTC(t.getFullYear(), t.getMonth(), t.getDate()) - Date.UTC(y, m - 1, d)) / 86400000));
}

function oldScoring(DS, DAY) {
  const PTS = {col: 40, grid: 50, who: 50};
  const gridDone = () => DS.grid.over || DS.grid.cells.every(Boolean);
  const gridScore = () => DS.grid.cells.filter(c => c && c.ok).length;
  const colDone = () => DS.col.a.length >= 5;
  const colScore = () => DS.col.a.filter((a, r) => a === DAY.c[r][2]).length;
  const whoDone = () => DS.who.done;
  const ptsCol = () => colScore() * PTS.col;
  const ptsWho = () => DS.who.won ? (8 - DS.who.clues) * PTS.who : 0;
  const ptsGrid = () => gridScore() * PTS.grid;
  const totalPts = () => ptsCol() + ptsWho() + ptsGrid();
  return {gridDone, gridScore, colDone, colScore, whoDone, ptsCol, ptsWho, ptsGrid, totalPts};
}

// The share header's date: today (a dev ?day= preview uses the previewed puzzle day, as daily.shareText does).
const shareDate = () => (daily.DEV_DAY && daily.status === 'ready' ? daily.dateOf(daily.PNUM) : new Date());

// when: the header date.
function oldShareText(DS, DAY, leagueName, when = new Date()) {
  const nf = n => Number(n).toLocaleString('en-US');
  const {totalPts, colDone, whoDone, gridDone, gridScore} = oldScoring(DS, DAY);
  const lines = [`${leagueName} daily, ${when.toLocaleDateString('en-US', {month: 'short', day: 'numeric'})}: ${nf(totalPts())} pts`];
  if (colDone()) lines.push('College ' + DS.col.a.map((a, r) => a === DAY.c[r][2] ? '🟩' : '🟥').join(''));
  if (whoDone()) lines.push(DS.who.won ? `Mystery player: clue ${DS.who.clues} of 7` : 'Mystery player: stumped');
  if (gridDone()) { lines.push(`Grid ${gridScore()}/9`); for (let r = 0; r < 3; r++) lines.push(DS.grid.cells.slice(r * 3, r * 3 + 3).map(c => c && c.ok ? '🟩' : '🟥').join('')); }
  return lines.join('\n');
}

// The rows, order and ranks the old leaderboardHTML() rendered.
function oldBoard(players, mode, PNUM, uid) {
  const displayName = p => (p.nick || 'Someone');
  const rows = players.map(p => {
    if (mode === 'today') {
      const d = p.days && p.days[PNUM];
      return d ? {id: p.id, name: displayName(p), pts: d.p, sub: `College ${d.c}/5, grid ${d.g}/9, ${d.w ? 'ID on clue ' + d.w : 'no ID'}`} : null;
    }
    if (!p.played) return null;
    return {id: p.id, name: displayName(p), pts: p.total || 0, sub: `${p.played} day${p.played === 1 ? '' : 's'} played, ${Math.round((p.total || 0) / p.played)} a day`};
  }).filter(Boolean).sort((a, b) => b.pts - a.pts);
  let rank = 0, prev = null;
  return rows.map((r, i) => {
    if (r.pts !== prev) { rank = i + 1; prev = r.pts; }
    return {id: r.id, name: r.name, pts: r.pts, sub: r.sub, rank, me: r.id === uid};
  });
}

// The old finish() column, mapped to finishOf's return values.
function oldFinish(s, id) {
  return id === s.champion ? 'champion'
    : id === s.runnerUp ? 'runnerUp'
    : id === s.thirdPlace ? 'third'
    : s.playoffTeams.has(id) ? 'playoffs'
    : id === s.lastPlace ? 'last' : 'missed';
}

// The old league derivations, run on a fresh copy of league.json.
function oldLeague(DATA) {
  DATA.managers.sort((x, y) => x.name.localeCompare(y.name));
  const M = Object.fromEntries(DATA.managers.map(m => [m.id, m]));
  const name = id => (M[id] ? M[id].name : (id || '—'));
  const fmt = n => Number(n).toFixed(2);
  const recStr = (w,l,t) => t ? `${w}–${l}–${t}` : `${w}–${l}`;
  const BRACKET = ['quarter', 'semi', 'final', 'third'];
  const GAMES = [];
  DATA.seasons.forEach(s => (s.matchups || []).forEach(g => GAMES.push(Object.assign({}, g, {year: s.year}))));
  GAMES.sort((x, y) => x.year - y.year || x.week - y.week);
  GAMES.forEach(g => {
    g.tie = g.sa === g.sb;
    g.win = g.sa > g.sb ? g.a : g.b;
    g.lose = g.sa > g.sb ? g.b : g.a;
    g.ws = Math.max(g.sa, g.sb);
    g.ls = Math.min(g.sa, g.sb);
    g.margin = g.ws - g.ls;
    g.reg = !g.type || g.type === 'reg';
    g.playoff = BRACKET.includes(g.type);
  });
  const SEASONS = DATA.seasons.map(s => {
    const games = GAMES.filter(g => g.year === s.year);
    const rows = {};
    const row = id => rows[id] || (rows[id] = {id, w:0, l:0, t:0, pf:0, pa:0});
    games.filter(g => g.reg).forEach(g => {
      const A = row(g.a), B = row(g.b);
      A.pf += g.sa; A.pa += g.sb; B.pf += g.sb; B.pa += g.sa;
      if (g.tie) { A.t++; B.t++; }
      else if (g.win === g.a) { A.w++; B.l++; }
      else { B.w++; A.l++; }
    });
    const table = Object.values(rows).sort((x, y) => (y.w + y.t/2) - (x.w + x.t/2) || y.pf - x.pf);
    table.forEach((r, i) => r.seed = i + 1);
    const fin = games.find(g => g.type === 'final');
    const third = games.find(g => g.type === 'third');
    const live = !!s.inProgress;
    return {
      year: s.year, games, table, live, teams: s.teams || {},
      champion: s.champion || (fin ? fin.win : null),
      runnerUp: s.runnerUp || (fin ? fin.lose : null),
      thirdPlace: s.thirdPlace || (third ? third.win : null),
      lastPlace: s.lastPlace || (!live && table.length ? table[table.length - 1].id : null),
      playoffTeams: new Set(games.filter(g => g.playoff).flatMap(g => [g.a, g.b]))
    };
  }).sort((a, b) => b.year - a.year);
  const DONE = SEASONS.filter(s => s.champion);
  function allTime() {
    const r = {};
    DATA.managers.forEach(m => r[m.id] = {id:m.id, w:0, l:0, t:0, pf:0, pa:0, gp:0, po:0, pw:0, pl:0, titles:0, seconds:0, lasts:0, seasons:0});
    SEASONS.forEach(s => {
      s.table.forEach(t => { const x = r[t.id]; if (!x) return; x.w += t.w; x.l += t.l; x.t += t.t; x.pf += t.pf; x.pa += t.pa; x.gp += t.w + t.l + t.t; x.seasons++; });
      s.playoffTeams.forEach(id => r[id] && r[id].po++);
      s.games.filter(g => g.playoff && !g.tie).forEach(g => { r[g.win] && r[g.win].pw++; r[g.lose] && r[g.lose].pl++; });
      if (r[s.champion]) r[s.champion].titles++;
      if (r[s.runnerUp]) r[s.runnerUp].seconds++;
      if (r[s.lastPlace]) r[s.lastPlace].lasts++;
    });
    return Object.values(r).map(x => Object.assign(x, {pct: x.gp ? (x.w + x.t/2) / x.gp : 0, ppg: x.gp ? x.pf / x.gp : 0}));
  }
  const AT = allTime();
  function h2h(a, b) {
    const games = GAMES.filter(g => (g.a === a && g.b === b) || (g.a === b && g.b === a)).map(g => {
      const my = g.a === a ? g.sa : g.sb, their = g.a === a ? g.sb : g.sa;
      return Object.assign({}, g, {my, their});
    });
    const o = {games, aw:0, bw:0, t:0, ap:0, bp:0, apw:0, bpw:0, aBig:null, bBig:null};
    games.forEach(g => {
      o.ap += g.my; o.bp += g.their;
      if (g.my > g.their) { o.aw++; if (g.playoff) o.apw++; if (!o.aBig || g.my - g.their > o.aBig.m) o.aBig = {m: g.my - g.their, g}; }
      else if (g.their > g.my) { o.bw++; if (g.playoff) o.bpw++; if (!o.bBig || g.their - g.my > o.bBig.m) o.bBig = {m: g.their - g.my, g}; }
      else o.t++;
    });
    let streak = 0, who = null;
    for (let i = games.length - 1; i >= 0; i--) {
      const g = games[i]; const w = g.my > g.their ? a : g.their > g.my ? b : null;
      if (!w) break;
      if (!who) who = w;
      if (w !== who) break;
      streak++;
    }
    o.streak = {who, n: streak};
    return o;
  }
  function defaultOpponent(a) {
    const others = DATA.managers.map(m => m.id).filter(id => id !== a);
    let best = others[0], bestScore = -1;
    others.forEach(id => {
      const r = h2h(a, id); const score = r.games.length * 100 - Math.abs(r.aw - r.bw);
      if (score > bestScore) { bestScore = score; best = id; }
    });
    return best;
  }
  function computeFacts() {
    const reg = GAMES.filter(g => g.reg);
    const F = [];
    const scores = GAMES.flatMap(g => [{id:g.a, s:g.sa, opp:g.b, g}, {id:g.b, s:g.sb, opp:g.a, g}]);
    const when = g => `${g.year}, week ${g.week}`;
    if (!scores.length) return F;
    const hi = scores.reduce((m, x) => x.s > m.s ? x : m);
    const lo = scores.reduce((m, x) => x.s < m.s ? x : m);
    F.push({label:'Highest score in a week', val:fmt(hi.s), detail:`${name(hi.id)} vs ${name(hi.opp)}, ${when(hi.g)}`});
    F.push({label:'Lowest score in a week', val:fmt(lo.s), detail:`${name(lo.id)} vs ${name(lo.opp)}, ${when(lo.g)}`});
    const decided = GAMES.filter(g => !g.tie);
    const blow = decided.reduce((m, g) => g.margin > m.margin ? g : m);
    const close = decided.reduce((m, g) => g.margin < m.margin ? g : m);
    F.push({label:'Biggest blowout', val:fmt(blow.margin), unit:'points', detail:`${name(blow.win)} beat ${name(blow.lose)} ${fmt(blow.ws)} to ${fmt(blow.ls)}, ${when(blow)}`});
    F.push({label:'Closest game', val:fmt(close.margin), unit:'points', detail:`${name(close.win)} edged ${name(close.lose)} ${fmt(close.ws)} to ${fmt(close.ls)}, ${when(close)}`});
    const bl = decided.reduce((m, g) => g.ls > m.ls ? g : m);
    const fw = decided.reduce((m, g) => g.ws < m.ws ? g : m);
    F.push({label:'Most points in a loss', val:fmt(bl.ls), detail:`${name(bl.lose)} lost to ${name(bl.win)}, ${when(bl)}`});
    F.push({label:'Fewest points in a win', val:fmt(fw.ws), detail:`${name(fw.win)} still beat ${name(fw.lose)}, ${when(fw)}`});
    let bw = {n:0}, blst = {n:0};
    DATA.managers.forEach(m => {
      let w = 0, l = 0, ws = null, ls = null;
      reg.filter(g => g.a === m.id || g.b === m.id).forEach(g => {
        if (g.tie) { w = 0; l = 0; return; }
        if (g.win === m.id) { if (!w) ws = g; w++; l = 0; if (w > bw.n) bw = {n:w, id:m.id, from:ws, to:g}; }
        else { if (!l) ls = g; l++; w = 0; if (l > blst.n) blst = {n:l, id:m.id, from:ls, to:g}; }
      });
    });
    const span = s => s.from.year === s.to.year ? `${s.from.year}, weeks ${s.from.week} to ${s.to.week}` : `${when(s.from)} to ${when(s.to)}`;
    if (bw.n) F.push({label:'Longest winning streak', val:bw.n, unit:'games', detail:`${name(bw.id)}, ${span(bw)}`});
    if (blst.n) F.push({label:'Longest losing streak', val:blst.n, unit:'games', detail:`${name(blst.id)}, ${span(blst)}`});
    const seasonRows = DONE.flatMap(s => s.table.map(r => Object.assign({year:s.year, s}, r)));
    const best = seasonRows.reduce((m, r) => ((r.w + r.t/2) - (m.w + m.t/2) || r.pf - m.pf) > 0 ? r : m);
    const mostPf = seasonRows.reduce((m, r) => r.pf > m.pf ? r : m);
    const unlucky = seasonRows.reduce((m, r) => r.pa > m.pa ? r : m);
    const bestFinish = best.id === best.s.champion ? 'and won the title' : `but ${best.id === best.s.runnerUp ? 'lost in the championship' : 'didn\u2019t win the title'}`;
    F.push({label:'Best regular season', val:recStr(best.w, best.l, best.t), detail:`${name(best.id)} in ${best.year}, ${bestFinish}`});
    F.push({label:'Most points in a season', val:fmt(mostPf.pf), detail:`${name(mostPf.id)} in ${mostPf.year}`});
    F.push({label:'Toughest schedule', val:fmt(unlucky.pa), unit:'points against', detail:`${name(unlucky.id)} in ${unlucky.year}, went ${recStr(unlucky.w, unlucky.l, unlucky.t)}`});
    const top = (k) => AT.slice().sort((x, y) => y[k] - x[k])[0];
    const ru = top('seconds'); if (ru && ru.seconds > 1) F.push({label:'Most runner-up finishes', val:ru.seconds, detail:name(ru.id)});
    const lp = top('lasts'); if (lp && lp.lasts > 0) F.push({label:'Most last-place finishes', val:lp.lasts, detail:name(lp.id)});
    const tc = {}; (DATA.trades || []).forEach(t => t.sides.forEach(s => tc[s.manager] = (tc[s.manager] || 0) + 1));
    const tt = Object.entries(tc).sort((a, b) => b[1] - a[1])[0];
    if (tt) F.push({label:'Most trades made', val:tt[1], detail:name(tt[0])});
    const latestYear = SEASONS.length ? SEASONS[0].year : 0;
    const droughts = AT.filter(x => x.seasons).map(x => {
      const won = SEASONS.filter(s => s.champion === x.id).map(s => s.year);
      return won.length ? {id:x.id, n: latestYear - Math.max(...won), last: Math.max(...won)} : {id:x.id, n: x.seasons, never:true};
    }).sort((a, b) => b.n - a.n || (b.never ? 1 : 0) - (a.never ? 1 : 0));
    if (droughts[0]) {
      const d = droughts[0];
      F.push({label:'Longest title drought', val:d.n, unit:'seasons', detail: d.never ? `${name(d.id)} hasn't won one yet` : `${name(d.id)}, last title in ${d.last}`});
    }
    return F;
  }
  return {GAMES, SEASONS, DONE, AT, FACTS: computeFacts(), h2h, defaultOpponent};
}

// ---------------------------------------------------------------------------
// Helpers

const ser = v => JSON.stringify(v, (k, x) => x instanceof Set ? [...x].sort() : x);

// A crafted DS for today's puzzle: College 3 of 5, Mystery solved on clue 3, Grid 5 of 9 then given up.
// Hand-computed: 3 x 40 + (8 - 3) x 50 + 5 x 50 = 120 + 250 + 250 = 620.
function craftDS(DAY) {
  const wrong = r => (DAY.c[r][2] + 1) % DAY.c[r][1].length;
  const right = r => DAY.c[r][2];
  const cells = [
    {p: 11, ok: true}, {p: 12, ok: false}, {p: 13, ok: true},
    null, {p: 14, ok: true}, {p: 15, ok: false},
    {p: 16, ok: true}, null, {p: 17, ok: true}
  ];
  return {
    grid: {cells, over: true},
    col: {a: [right(0), wrong(1), right(2), right(3), wrong(4)]},
    who: {g: [5, 6], clues: 3, done: true, won: true},
    hl: {a: []}
  };
}
// A second crafted DS: College unfinished (2 right so far), Mystery stumped, Grid all 9 filled with no give-up.
// Hand-computed: 2 x 40 + 0 + 9 x 50 = 80 + 450 = 530.
function craftDS2(DAY) {
  const cells = Array.from({length: 9}, (_, k) => ({p: 100 + k, ok: true}));
  return {
    grid: {cells, over: false},
    col: {a: [DAY.c[0][2], DAY.c[1][2]]},
    who: {g: [1, 2, 3, 4, 5, 6, 7], clues: 7, done: true, won: false},
    hl: {a: []}
  };
}

// The v1 checks run on a v1 day: today's entry when it is v1 (the normal case, so they test exactly
// today's behavior), else the first v1 entry in days (today is a v2, v3 or v4 day, or a dev ?day= preview of one).
function v1Day() {
  if (daily.dayVersion(daily.DAY) === 1) return daily.DAY;
  return daily.PZ.days.find(d => daily.dayVersion(d) === 1);
}

// A crafted v2 day built from real P indexes of a v1 day: its grid, College rows and Mystery player,
// a Journey for the Mystery player (his teams in P order, his N college) and five silhouette rounds
// (answers = the College players, distractors = the higher/lower players), answer positions 0,1,2,3,0.
function craftV2Day(base) {
  const PP = daily.PP, w = base.w;
  const pool = [...new Set(base.h.flat().filter(x => typeof x === 'number'))].filter(i => !base.c.some(c => c[0] === i));
  const s = base.c.map((c, r) => {
    const p = c[0], a = r % 4, o = pool.slice(r * 2, r * 2 + 3);
    while (o.length < 3) o.push(r * 10 + o.length + 1);
    o.splice(a, 0, p);
    return {p, e: '0', o, a};
  });
  const col = daily.PZ.N[w] && daily.PZ.N[w][8] ? [daily.PZ.N[w][8]] : [];
  return {v: 2, g: base.g.slice(), c: base.c, w, h: base.h, j: {p: w, col, t: PP[w][1]}, s};
}

// A crafted v3 day (the short daily) from a real v2 day: its first two College rows and silhouettes, its grid's
// first row with the first two columns (both squares have answers on a real day), the same Mystery player and Journey.
function craftV3Day(v2) {
  return {v: 3, g: [v2.g[0], v2.g[3], v2.g[4]], c: v2.c.slice(0, 2), s: v2.s.slice(0, 2), w: v2.w, j: v2.j, h: v2.h};
}
// A crafted v3 DS (stamped v: 3): College 1 of 2 (100), Faces 2 of 2 (200), Mystery on clue 3 (200 - 2 x 30 = 140),
// Journey on guess 1 (200), Grid 1 of 2 (100). Hand-computed total 740.
function craftV3DS(day) {
  return {v: 3, grid: {cells: [{p: 11, ok: true}, {p: 12, ok: false}], over: false},
    col: {a: [day.c[0][2], (day.c[1][2] + 1) % day.c[1][1].length]}, who: {g: [5, 6], clues: 3, done: true, won: true}, hl: {a: []},
    sil: {a: [day.s[0].a, day.s[1].a]}, jr: {g: [], done: true, won: true}};
}
// A perfect v3 DS: 200 + 200 + 200 + 200 + 200 = 1000.
function perfectV3DS(day) {
  return {v: 3, grid: {cells: [{p: 21, ok: true}, {p: 22, ok: true}], over: false}, col: {a: day.c.map(c => c[2])},
    who: {g: [], clues: 1, done: true, won: true}, hl: {a: []}, sil: {a: day.s.map(x => x.a)}, jr: {g: [], done: true, won: true}};
}

// v4 (three puzzles a day from Oct 1 2026): the canonical type order, each type's day field, and the rotation
// (days[3 + k] plays types {k, k+1, k+2} mod 5, in canonical order).
const V4_TYPES = ['col', 'sil', 'who', 'jr', 'grid'];
const V4_FIELD = {col: 'c', sil: 's', who: 'w', jr: 'j', grid: 'g'};
const v4Rotation = k => V4_TYPES.filter((_, i) => ((i - k) % 5 + 5) % 5 < 3);
// A crafted v4 day with types t, its parts copied from a v3 day (key order v, t, then the v3 order g, c, s, w, j).
function craftV4Day(v3, t) {
  const o = {v: 4, t: t.slice()};
  for (const f of ['g', 'c', 's', 'w', 'j']) if (t.some(y => V4_FIELD[y] === f)) o[f] = v3[f];
  return o;
}
// A crafted v4 DS (stamped v: 4) with progress only in the day's steps: College 1 of 2 (100), Faces 2 of 2 (200),
// Mystery on clue 3 (140), Journey on guess 2 (120), Grid 1 of 2 (100).
function craftV4DS(day) {
  const has = id => daily.hasStep(id, day), ds = daily.__dev.freshDS({v: 4}, day);
  if (has('col')) ds.col.a = [day.c[0][2], (day.c[1][2] + 1) % day.c[1][1].length];
  if (has('sil')) ds.sil.a = [day.s[0].a, day.s[1].a];
  if (has('who')) ds.who = {g: [5, 6], clues: 3, done: true, won: true};
  if (has('jr')) ds.jr = {g: [day.j.p === 4 ? 5 : 4], done: true, won: true};
  if (has('grid')) ds.grid = {cells: [{p: 11, ok: true}, {p: 12, ok: false}], over: false};
  return ds;
}
// A perfect v4 DS for a day's three steps: 600.
function perfectV4DS(day) {
  const has = id => daily.hasStep(id, day), ds = daily.__dev.freshDS({v: 4}, day);
  if (has('col')) ds.col.a = day.c.map(c => c[2]);
  if (has('sil')) ds.sil.a = day.s.map(x => x.a);
  if (has('who')) ds.who = {g: [], clues: 1, done: true, won: true};
  if (has('jr')) ds.jr = {g: [], done: true, won: true};
  if (has('grid')) ds.grid = {cells: [{p: 21, ok: true}, {p: 22, ok: true}], over: false};
  return ds;
}
// Hand-computed points of craftV4DS per step, and its totals for the five rotation sets (k = 0..4).
const V4_PTS = {col: 100, sil: 200, who: 140, jr: 120, grid: 100};
const V4_TOTALS = [440, 460, 360, 320, 400];

// Well-formedness of a short (v3 / v4) day's parts for the step ids given. Returns the bad fields ('g', 'c', 's', 'w',
// 'j', 'shape', or 'a square has no answer').
function shortPartsBad(d, ids) {
  const PZ = daily.PZ, PP = daily.PP, bad = [];
  const critOk = c => {
    const [k, v] = String(c).split(':');
    if (k === 't') return /^\d+$/.test(v) && +v < PZ.teams.length;
    if (k === 'c') return /^\d+$/.test(v) && +v < PZ.colleges.length;
    if (k === 'p') return !!daily.POSN[v];
    if (k === 'd') return v === '1' || v === 'U';
    return false;
  };
  const silOk = s => !!s && !!PP[s.p] && Array.isArray(s.o) && s.o.length === 4 && s.o[s.a] === s.p && new Set(s.o).size === 4 && s.o.every(o => !!PP[o]);
  const has = id => ids.includes(id);
  if (has('grid') && (!Array.isArray(d.g) || d.g.length !== 3 || !d.g.every(critOk) || d.g[1] === d.g[2] || d.g[0] === d.g[1] || d.g[0] === d.g[2])) bad.push('g');
  if (has('col') && (!Array.isArray(d.c) || d.c.length !== 2 || d.c[0][0] === d.c[1][0]
    || d.c.some(c => !PP[c[0]] || !Array.isArray(c[1]) || c[1].length !== 4 || c[1].some(x => PZ.CL[x] == null) || !(c[2] >= 0 && c[2] < 4)))) bad.push('c');
  if (has('sil') && (!Array.isArray(d.s) || d.s.length !== 2 || !d.s.every(silOk) || d.s[0].p === d.s[1].p)) bad.push('s');
  if (has('who') && (!PP[d.w] || !PZ.N[d.w])) bad.push('w');
  // A day's own Mystery player (wx, tools/puzzles/mystery.py): seven non-empty [label, text] clues.
  if (d.wx && (!has('who') || !Array.isArray(d.wx.clues) || d.wx.clues.length !== 7
    || d.wx.clues.some(c => !Array.isArray(c) || c.length !== 2 || !String(c[0]).trim() || !String(c[1]).trim()))) bad.push('wx');
  if (has('jr') && (!d.j || !PP[d.j.p] || !Array.isArray(d.j.col) || !d.j.t || [...d.j.t].some(ch => daily.TA.indexOf(ch) < 0 || daily.TA.indexOf(ch) >= PZ.teams.length))) bad.push('j');
  if (has('grid')) {
    const sh = daily.gridShape(d);
    if (sh.n !== 2 || sh.rows.length !== 1) bad.push('shape');
    // Every square has at least one answer.
    else if (daily.examplesFor(new Set(), d).some(x => x < 0)) bad.push('a square has no answer');
  }
  return bad;
}

// A crafted v2 DS: College 3 of 5 (120), Faces 3 of 5 (150), Mystery on clue 3 (250), Journey on guess 2
// (150), Grid 5 of 9 (250). Hand-computed total 920.
function craftV2DS(day) {
  const ds = craftDS(day);
  const S = day.s;
  ds.sil = {a: [S[0].a, (S[1].a + 1) % 4, S[2].a, -1, S[4].a]};
  ds.jr = {g: [day.j.p === 1 ? 2 : 1], done: true, won: true};
  return ds;
}
// A perfect v2 DS: 200 + 250 + 350 + 250 + 450 = 1500.
function perfectV2DS(day) {
  return {
    grid: {cells: Array.from({length: 9}, (_, k) => ({p: 200 + k, ok: true})), over: false},
    col: {a: day.c.map(c => c[2])},
    who: {g: [], clues: 1, done: true, won: true},
    hl: {a: []},
    sil: {a: day.s.map(x => x.a)},
    jr: {g: [], done: true, won: true}
  };
}

function fakePlayers(PNUM) {
  return [
    {id: 'fake-1', nick: 'Evan A.', days: {[PNUM]: {p: 620, g: 5, c: 3, w: 3}, [PNUM - 2]: {p: 580, g: 4, c: 3, w: 4}}, total: 1200, played: 2, last: PNUM},
    {id: 'fake-2', nick: '', days: {[PNUM]: {p: 800, g: 7, c: 4, w: 0}}, total: 800, played: 1, last: PNUM},
    {id: 'fake-3', nick: 'Mason', days: {[PNUM]: {p: 620, g: 6, c: 2, w: 2}, [PNUM - 1]: {p: 900, g: 8, c: 4, w: 1}, [PNUM - 2]: {p: 880, g: 8, c: 4, w: 1}}, total: 2400, played: 3, last: PNUM},
    {id: 'fake-4', nick: 'Zed', days: {[PNUM - 1]: {p: 500, g: 4, c: 4, w: 1}}, total: 500, played: 1, last: PNUM - 1},
    {id: 'fake-5', nick: 'Old timer', days: {[PNUM - 30]: {p: 100, g: 1, c: 1, w: 0}}, total: 100, played: 1, last: PNUM - 30}
  ];
}

// ---------------------------------------------------------------------------

export async function runChecks() {
  const out = [];
  const pending = [];
  // fn returns true or {pass, detail}; it may also return a Promise of that (awaited before runChecks resolves,
  // the row keeps its place in the list).
  const check = (name, fn) => {
    const row = {name, pass: false, detail: 'pending'};
    out.push(row);
    const done = r => {
      const pass = r === true || (r && r.pass === true);
      row.pass = pass;
      row.detail = (r && r.detail) || (pass ? 'ok' : 'mismatch');
    };
    const fail = e => { row.pass = false; row.detail = 'threw: ' + (e && e.message || e); };
    try {
      const r = fn();
      if (r && typeof r.then === 'function') pending.push(Promise.resolve(r).then(done, fail));
      else done(r);
    } catch (e) { fail(e); }
  };

  let dataErr = null, dailyErr = null;
  try { await data.load(); } catch (e) { dataErr = e; }
  try { await daily.ensure(); } catch (e) { dailyErr = e; }
  const needDaily = () => { if (dailyErr) throw new Error('puzzles did not load: ' + (dailyErr.message || dailyErr)); };
  const needData = () => { if (dataErr) throw new Error('league did not load: ' + (dataErr.message || dataErr)); };

  // 1. PNUM, dayIndex and DAY match the old formula
  check('PNUM, dayIndex and DAY match the old formula', () => {
    needDaily();
    // A dev ?day=<PNUM> preview (dev hosts only) replaces the date-based index.
    const PZ = daily.PZ, idx = daily.DEV_DAY ? daily.DEV_DAY - 1 : oldDayIndex(PZ);
    const pass = daily.dayIndex === idx && daily.PNUM === idx + 1 && daily.DAY === PZ.days[idx % PZ.days.length];
    return {pass, detail: `dayIndex ${daily.dayIndex} (${daily.DEV_DAY ? 'dev ?day=' + daily.DEV_DAY : 'old ' + idx}), PNUM ${daily.PNUM}, DAY is days[${idx % PZ.days.length}]: ${daily.DAY === PZ.days[idx % PZ.days.length]}`};
  });

  // 2. SKEY
  check("SKEY === 'gg-daily-' + PNUM", () => {
    needDaily();
    return {pass: daily.SKEY === 'gg-daily-' + daily.PNUM, detail: daily.SKEY};
  });

  // 3. totalPts for a crafted DS equals the hand-computed value
  check('totalPts() for a crafted DS equals the hand-computed value', () => {
    needDaily();
    const D = v1Day(), live = D === daily.DAY;
    const ds = craftDS(D), ds2 = craftDS2(D);
    // On a v1 day the default arguments (live DS/DAY/STEPS) must give the same answers.
    const a = live ? daily.totalPts(ds) : daily.totalPts(ds, D), b = live ? daily.totalPts(ds2) : daily.totalPts(ds2, D);
    const oldA = oldScoring(ds, D).totalPts(), oldB = oldScoring(ds2, D).totalPts();
    const steps = (live ? daily.STEPS : daily.stepsFor(D)).map(s => s.result(ds, D)).join(' | ');
    const pass = a === 620 && b === 530 && oldA === 620 && oldB === 530
      && steps === '3 of 5 | Clue 3 of 7 | 5 of 9'
      && (live ? daily.allDone(ds) && !daily.allDone(ds2) && daily.firstOpen(ds2) === 0
        : daily.allDone(ds, D) && !daily.allDone(ds2, D) && daily.firstOpen(ds2, D) === 0)
      && (!live || (daily.STEPS === daily.stepsFor(D) && daily.maxPts() === 1000));
    return {pass, detail: `crafted ${a} (expected 620), second ${b} (expected 530); steps "${steps}"${live ? '' : ` (on a v1 day; today is v${daily.dayVersion()})`}`};
  });

  // 4. shareText for a crafted DS matches the old function
  check("shareText() for a crafted DS matches the old function's output", () => {
    needDaily(); needData();
    const L = data.DATA.league.name, D = v1Day(), live = D === daily.DAY;
    const ds = craftDS(D), ds2 = craftDS2(D);
    const a = live ? daily.shareText(ds) : daily.shareText(ds, D), b = live ? daily.shareText(ds2) : daily.shareText(ds2, D);
    const oa = oldShareText(ds, D, L, shareDate()), ob = oldShareText(ds2, D, L, shareDate());
    return {pass: a === oa && b === ob && a.split('\n').length === 7, detail: JSON.stringify(a)};
  });

  // 5. boardRows('today') sub strings match the old leaderboardHTML format
  check("boardRows('today') sub strings, sort and ranks match the old leaderboard", () => {
    needDaily();
    // The old board only ever showed three-puzzle days: test on today if it is one, else on day 1 (a v1 day).
    const P = daily.dayVersion() === 1 ? daily.PNUM : 1, players = fakePlayers(P);
    const mine = daily.boardRows('today', players, P).map(r => ({id: r.id, name: r.name, pts: r.pts, sub: r.sub, rank: r.rank, me: r.me}));
    const old = oldBoard(players, 'today', P, daily.LB.uid);
    const expect = [
      'fake-2|Someone|800|College 4/5, grid 7/9, no ID|1',
      'fake-1|Evan A.|620|College 3/5, grid 5/9, ID on clue 3|2',
      'fake-3|Mason|620|College 2/5, grid 6/9, ID on clue 2|2'
    ].join(';');
    const got = mine.map(r => [r.id, r.name, r.pts, r.sub, r.rank].join('|')).join(';');
    return {pass: ser(mine) === ser(old) && got === expect, detail: got};
  });

  check("boardRows('season') matches the old leaderboard, with movement", () => {
    needDaily();
    const P = daily.PNUM, players = fakePlayers(P);
    const rows = daily.boardRows('season', players);
    const mine = rows.map(r => ({id: r.id, name: r.name, pts: r.pts, sub: r.sub, rank: r.rank, me: r.me}));
    const old = oldBoard(players, 'season', P, daily.LB.uid);
    // Hand-computed: before today fake-3 1780 (#1), fake-1 580 (#2), fake-4 500 (#3), fake-5 100 (#4); fake-2 is new.
    const moves = rows.map(r => r.id + ':' + r.move).join(' ');
    const mgr = rows.map(r => r.id + ':' + r.managerId).join(' ');
    const pass = ser(mine) === ser(old)
      && moves === 'fake-3:0 fake-1:0 fake-2:new fake-4:-1 fake-5:-1'
      && mgr === 'fake-3:mason fake-1:evan fake-2:null fake-4:null fake-5:null';
    return {pass, detail: `${moves}; ${mgr}; subs ${rows.map(r => r.sub).join(' / ')}`};
  });

  check('social() and streakOf() on a fake player list', () => {
    needDaily();
    const P = daily.PNUM, players = fakePlayers(P);
    // social() needs a day of history (Zed's last day is P - 1): on day 1 (a ?day=1 preview) it runs on day 8.
    const S = P >= 2 ? P : 8, sp = S === P ? players : fakePlayers(S);
    // On a v2, v3 or v4 day, the day's entries need that version's format to count as played (entryFor): s and j on
    // a v2 day, plus v: 3 on a v3 day; v: 4 on a v4 day.
    const tv = daily.dayVersion(daily.dayFor(S));
    if (tv >= 2) sp.forEach(p => { const d = p.days[S]; if (d) Object.assign(d, tv === 4 ? {v: 4} : tv === 3 ? {v: 3, s: 0, j: 0} : {s: 0, j: 0}); });
    // A re-released day (daily.RERELEASED) takes only entries stamped with its release.
    if (daily.relOf(S)) sp.forEach(p => { const d = p.days[S]; if (d) d.r = daily.relOf(S); });
    const s = daily.social(sp, S);
    // Mason's older phone (a second row, no score today) doesn't make him "still to play": he played on the other.
    const sp2 = sp.concat([{id: 'fake-6', nick: 'Mason', days: {[S - 1]: Object.assign({}, sp[2].days[S - 1])}, total: 900, played: 1, last: S - 1}]);
    const s2 = daily.social(sp2, S);
    // ... and every board shows him once (both phones' days put together)
    const once = ['today', 'season', 'streaks'].every(m => daily.boardRows(m, sp2, S).filter(r => r.managerId === 'mason').length <= 1)
      && daily.boardRows('season', sp2, S).filter(r => r.managerId === 'mason').length === 1;
    const st = daily.streakOf(players[2]);
    const pass = s.played.length === 3 && s.regulars === 4 && s.leader === 'Someone'
      && s.stillToPlay.map(x => x.id).join() === 'fake-4' && s2.stillToPlay.map(x => x.id).join() === 'fake-4' && s2.regulars === 4 && once
      && (P < 3 || (st.current === 3 && st.best === 3))
      && daily.streakOf(players[3]).current === (P > 1 ? 1 : 0);
    return {pass, detail: `day ${S}: played ${s.played.length}, regulars ${s.regulars}, leader ${s.leader}, still ${s.stillToPlay.map(x => x.name).join(', ')}; one row a member ${once}; Mason streak ${st.current}/${st.best}`};
  });

  check("a guest's row is never a member's, and a guest can't take a member's or another player's name", () => {
    needDaily();
    // On a three-puzzle day, as the board checks above (today, else day 1), so the fake entries count.
    const P = daily.dayVersion() === 1 ? daily.PNUM : 1, players = fakePlayers(P), mason = players.find(p => p.id === 'fake-3');
    // A guest called "Mason J" (g) beside the real Mason: two rows, the guest's tagged and belonging to no member (by
    // the first name alone it would be Mason's, and only one of them would show).
    const g = {id: 'fake-g', nick: 'Mason J', g: true, days: {[P]: Object.assign({}, mason.days[P])}, total: 620, played: 1, last: P};
    const rows = daily.boardRows('today', players.concat([g]), P);
    const gr = rows.find(r => r.id === 'fake-g'), mr = rows.find(r => r.managerId === 'mason');
    const untagged = rows.filter(r => r.id !== 'fake-g').every(r => !r.guest);
    const raw = daily.LB.raw;
    daily.LB.raw = players.concat([{id: 'fake-z', nick: 'Zed Q', g: true}]);
    const names = ['', 'Ben', 'mason smith', 'zed q', '42', 'Someone', 'Tommy T'].map(n => (daily.guestNameProblem(n) ? 'no' : 'ok')).join(' ');
    daily.LB.raw = raw;
    const pass = !!gr && gr.guest && gr.managerId === null && !!mr && mr.id === 'fake-3' && untagged
      && daily.memberOf(g) === null && daily.memberOf({id: 'x', nick: 'Mason J'}) === 'mason' && names === 'no no no no no no ok';
    return {pass, detail: `guest row ${gr ? `${gr.guest}/${gr.managerId}` : 'missing'}; Mason's row ${mr ? mr.id : 'missing'}; names ${names}`};
  });

  check("an app user (Ryan Dow) has a login: one row on the boards from any number of phones, by his board name (Ryan D), no Guest tag, no member's, and no guest can take the name; Ryan Stewart's old guest row (RyStew) is his, as Ryan S; THE RULE (Oct 24 2026): everyone shows on every phone (Ryan S, Ryan D, guests, members), a row that is no one's nowhere but its own phone, no app user set apart", () => {
    needDaily();
    const P = daily.dayVersion() === 1 ? daily.PNUM : 1, players = fakePlayers(P), mason = players.find(p => p.id === 'fake-3');
    // Ryan on two phones (both rows guest-flagged, as a user's are), the names in any case and spacing.
    const r1 = {id: 'fake-r1', nick: 'Ryan Dow', g: true, days: {[P]: Object.assign({}, mason.days[P])}, total: 620, played: 1, last: P};
    const r2 = {id: 'fake-r2', nick: 'ryan  dow', g: true, days: {}, total: 0, played: 0, last: 0};
    const all = players.concat([r1, r2]);
    const mine = rows => rows.filter(r => r.name === 'Ryan D');
    const once = ['today', 'season'].map(m => mine(daily.boardRows(m, all, P)));
    const row = once[0][0];
    const keys = daily.boardKey(r1) === 'user:ryan-dow' && daily.boardKey(r2) === 'user:ryan-dow' && daily.keyManager('user:ryan-dow') === null
      && daily.boardKey({id: 'z', nick: 'Zed Q', g: true}) === 'row:z' && daily.boardKey({id: 'm', nick: 'Mason J'}) === 'mason';
    const raw = daily.LB.raw;
    daily.LB.raw = all;
    const names = ['Ryan Dow', ' ryan  DOW ', 'Ryan', 'Ryan D'].map(n => (daily.guestNameProblem(n) ? 'no' : 'ok')).join(' ');
    daily.LB.raw = raw;
    const u = data.userNamed(' RYAN dow ');
    // Ryan Stewart, who played as the guest RyStew before his login: that row is his, shown as Ryan S, one row with a
    // row under his new name; and no guest can take Ryan Stewart, Ryan S or RyStew.
    const s1 = {id: 'fake-s1', nick: 'RyStew', g: true, days: {[P]: Object.assign({}, mason.days[P])}, total: 620, played: 1, last: P};
    const s2 = {id: 'fake-s2', nick: 'Ryan Stewart', g: true, days: {}, total: 0, played: 0, last: 0};
    const srows = daily.boardRows('today', players.concat([s1, s2]), P).filter(r => r.name === 'Ryan S');
    const stew = daily.boardKey(s1) === 'user:ryan-stewart' && daily.boardKey(s2) === 'user:ryan-stewart' && srows.length === 1 && !srows[0].guest;
    daily.LB.raw = all;
    const snames = ['Ryan Stewart', 'ryan s', 'RYSTEW'].map(n => (daily.guestNameProblem(n) ? 'no' : 'ok')).join(' ');
    // Ryan Younggreen (Nov 5 2026): an app user like the others, by his board name Ryan Y, his names kept for him.
    const y1 = {id: 'fake-y1', nick: 'ryan  younggreen', g: true, days: {}, total: 0, played: 0, last: 0};
    const yrows = daily.boardRows('today', players.concat([y1]), P).filter(r => r.name === 'Ryan Y');
    const young = daily.boardKey(y1) === 'user:ryan-younggreen' && (data.userNamed('Ryan Younggreen') || {}).id === 'ryan-younggreen'
      && ['Ryan Younggreen', 'ryan y'].every(n => daily.guestNameProblem(n)) && yrows.length <= 1 && yrows.every(r => !r.guest) && daily.boardShows(y1);
    // THE RULE (CLAUDE.md, Oct 24 2026): everyone shows on every phone, the league's or the owner's alike: Ryan S, Ryan D,
    // a guest, a member. A row that is no one's (an old test row) only on the phone that posted it.
    const isRyanS = (data.user() || {}).id === 'ryan-stewart';
    const g2 = {id: 'fake-g2', nick: 'Tommy T', g: true}, nobody = {id: 'fake-x', nick: 'Setup test'};
    const solo = [false, true].every(o => daily.boardShows(s1, o) && daily.boardShows(s2, o) && daily.boardShows(r1, o) && daily.boardShows(r2, o)
      && daily.boardShows(g2, o) && !daily.boardShows(nobody, o) && daily.boardShows({id: 'fake-m', nick: 'Mason'}, o))
      && (!daily.LB.uid || daily.boardShows({id: daily.LB.uid, nick: 'Setup test'}, false));
    // No app user is set apart any more (Ryan D's old league: true is gone): Keepfall's pay ranks among the boards as
    // everyone sees them.
    const owner = data.OWNER === 'evan' && !data.USERS.some(x => 'league' in x);
    daily.LB.raw = raw;
    const pass = once.every(x => x.length === 1) && !!row && !row.guest && row.managerId === null && keys
      && daily.memberOf(r1) === null && !daily.guestOf(r1) && !!u && u.id === 'ryan-dow' && names === 'no no ok no' && stew && snames === 'no no no'
      && young && solo && owner;
    return {pass, detail: `rows today ${once[0].length}, season ${once[1].length}; tag ${row ? row.guest : '-'}; keys ${keys}; names ${names}; Ryan S (RyStew) ${stew}, names ${snames}; Ryan Y ${young}; Ryan S shown here ${daily.boardShows(s1)} (this phone is him: ${isRyanS}, the owner's: ${data.isOwner()}); everyone on every phone ${solo}, no app user set apart ${owner}`};
  });

  check('pictures: your own picture in place of your initials, for a person on all their phones (the newest counts), and only from a doc that is that person\'s; everyone\'s shows to everyone, a member\'s, an app user\'s, a guest\'s (THE RULE, CLAUDE.md, Oct 24 2026); taking it away brings the initials back; an avatar with a picture draws it, and gets it (or loses it) in place', () => {
    needDaily();
    const px = c => 'data:image/jpeg;base64,' + c.repeat(8);
    const on = avatars.picturesOnBoard([
      {id: 'p1', nick: 'Jacob', av: {k: 'jacob', i: px('AAAA'), t: 5}},
      {id: 'p2', nick: 'Jacob C', av: {k: 'jacob', i: px('BBBB'), t: 7}},          // his other phone, newer: it counts
      {id: 'p3', nick: 'Mason', av: {k: 'jacob', i: px('CCCC'), t: 9}},            // Mason's doc can't set Jacob's
      {id: 'p4', nick: 'Mason H', av: {k: 'mason', i: 'javascript:alert(1)', t: 3}}, // not a picture
      {id: 'p5', nick: 'Zed Q', g: true, av: {k: 'guest:zed q', i: px('DDDD'), t: 4}},
      {id: 'p6', nick: 'Corbin', av: {k: 'corbin', i: px('EEEE'), t: 2}},
      {id: 'p7', nick: 'Corbin W', av: {k: 'corbin', i: '', t: 6}},                 // taken away later: initials
      {id: 'p8', nick: 'Ryan Dow', g: true, av: {k: 'user:ryan-dow', i: px('FFFF'), t: 1}}
    ]);
    const board = on.jacob && on.jacob.i === px('BBBB') && !on.mason && on['guest:zed q'] && on.corbin && on.corbin.i === '' && on['user:ryan-dow'];
    const me = avatars.myKey();
    // THE RULE (Oct 24 2026): everyone's picture on every phone, a member's, an app user's, a guest's; no one's for a
    // key that's no one (an app user the app doesn't know, nothing)
    const shows = ['jacob', 'user:ryan-dow', 'user:ryan-stewart', 'guest:zed q'].every(k => avatars.pictureShows(k) && avatars.pictureForAll(k))
      && !avatars.pictureShows('') && !avatars.pictureShows('user:nobody-here') && !avatars.pictureForAll('user:nobody-here')
      && avatars.keyOfNick('Ryan D') === 'user:ryan-dow' && avatars.keyOfNick(' Zed  Q ') === 'guest:zed q';
    // drawing: with a picture the avatar carries it; patchPictures puts one in and takes it out in place
    let url = '';
    ui.setPictures({url: k => (k === 'jacob' ? url : '')});
    let drawn, after, gone;
    try {
      url = 'blob:test-1';
      drawn = ui.avatar('jacob', {size: 40});
      const host = document.createElement('div');
      url = '';
      host.innerHTML = ui.avatar('jacob', {size: 40}) + ui.nickAvatar('Jacob', {managerId: 'jacob'});
      url = 'blob:test-2'; ui.patchPictures(host);
      after = [...host.querySelectorAll('.av')].every(el => el.classList.contains('av-pic') && /test-2/.test(el.style.getPropertyValue('--av-pic')));
      url = ''; ui.patchPictures(host);
      gone = [...host.querySelectorAll('.av')].every(el => !el.classList.contains('av-pic') && !el.style.getPropertyValue('--av-pic'));
    } finally { ui.setPictures({url: avatars.pictureUrl, keyOfNick: avatars.keyOfNick}); }
    const draws = /av-pic/.test(drawn) && /blob:test-1/.test(drawn) && /data-avk="jacob"/.test(drawn) && after && gone;
    return {pass: !!board && shows && draws, detail: `board: Jacob ${on.jacob ? on.jacob.t : '-'}, Mason ${on.mason ? 'set' : 'none'}, Corbin ${on.corbin && !on.corbin.i ? 'taken away' : '?'}, guest ${on['guest:zed q'] ? 'kept' : '-'}; shown here (as ${me}): ${shows}; drawn ${draws}`};
  });

  // 6. holders
  check("holders(\"Diesel vs Carswell's Ls, week 16, 2021\") returns Corbin first", () => {
    needData();
    const h = data.holders('Diesel vs Carswell\'s Ls, week 16, 2021');
    const curly = data.holders('Diesel vs Carswell’s Ls, week 16, 2021');
    const pass = h.length === 2 && h[0].id === 'corbin' && h[1].id === 'jacob' && h[0].year === 2021 && ser(curly) === ser(h);
    return {pass, detail: h.map(x => `${x.id}@${x.at} (${x.team})`).join(', ')};
  });

  // 7. finishOf agrees with the old finish()
  check('finishOf() agrees with the old finish() for every manager in every completed season', () => {
    needData();
    let n = 0; const bad = [];
    data.DONE.forEach(s => data.ids.forEach(id => {
      n++;
      const a = data.finishOf(s, id), b = oldFinish(s, id), c = data.finishOf(s.year, id);
      if (a !== b || c !== b) bad.push(`${s.year}/${id}: ${a} vs ${b}`);
    }));
    return {pass: !bad.length && n > 0, detail: bad.length ? bad.slice(0, 5).join('; ') : `${n} season-manager pairs agree`};
  });

  // Extra: league derivations match the old code on a fresh copy of league.json
  let fresh = null;
  if (!dataErr) {
    try {
      const res = await fetch(new URL('../../data/league.json', import.meta.url).href, {cache: 'no-cache'});
      fresh = oldLeague(await res.json());
    } catch (e) { fresh = e; }
  }
  check('GAMES, SEASONS, DONE, AT and FACTS match the old derivations', () => {
    needData();
    if (!fresh || fresh instanceof Error) throw fresh || new Error('no fresh copy');
    const parts = {GAMES: [data.GAMES, fresh.GAMES], SEASONS: [data.SEASONS, fresh.SEASONS], DONE: [data.DONE, fresh.DONE], AT: [data.AT, fresh.AT], FACTS: [data.FACTS, fresh.FACTS]};
    const bad = Object.keys(parts).filter(k => ser(parts[k][0]) !== ser(parts[k][1]));
    return {pass: !bad.length, detail: bad.length ? 'differs: ' + bad.join(', ') : `${data.GAMES.length} games, ${data.SEASONS.length} seasons, ${data.FACTS.length} facts`};
  });

  check('h2h, h2hC and defaultOpponent match the old code for every pair', () => {
    needData();
    if (!fresh || fresh instanceof Error) throw fresh || new Error('no fresh copy');
    const bad = [];
    data.ids.forEach(a => {
      if (data.defaultOpponent(a) !== fresh.defaultOpponent(a)) bad.push('defaultOpponent ' + a);
      data.ids.forEach(b => {
        if (a === b) return;
        const o = ser(fresh.h2h(a, b));
        if (ser(data.h2h(a, b)) !== o || ser(data.h2hC(a, b)) !== o) bad.push(a + '|' + b);
      });
    });
    return {pass: !bad.length, detail: bad.length ? bad.slice(0, 5).join(', ') : `${data.ids.length * (data.ids.length - 1)} pairs agree`};
  });

  check('color(), hueClose() and recordsFlat()', () => {
    needData();
    const known = data.ids.every(id => data.color(id).cls === 'mc-' + id);
    const x = data.color('zz'); // 122 + 122 = 244, 244 % 12 = 4
    const flat = data.recordsFlat();
    const pass = known && x.cls === 'mc-x4' && x.mono === 'ZZ' && data.color('jackson').mono === 'JZ'
      && data.hueClose('ben', 'mitch') && !data.hueClose('ben', 'corbin')
      && flat.length > 0 && flat.every(r => r.key && r.label != null && Array.isArray(r.holders));
    return {pass, detail: `unknown id -> ${x.cls} ${x.mono}; ${flat.length} records, first key ${flat[0] && flat[0].key}, primary ${flat[0] && flat[0].primary}`};
  });

  check('gradeFor() ladder', () => {
    const want = 'PERFECT DAY,ALL-PRO,ALL-PRO,PRO BOWL,PRO BOWL,STARTER,PRACTICE SQUAD,CUT DAY,CUT DAY';
    const T = [1000, 999, 850, 849, 650, 450, 250, 249, 0];
    const g = T.map(t => daily.gradeFor(t, 1000)).join(',');
    // Today's default max on a v1 or v3 day is 1,000; as an array callback the index is not taken as a max.
    const v1 = daily.maxPts() === 1000;
    const g2 = v1 ? T.map(daily.gradeFor).join(',') : want;
    return {pass: g === want && g2 === want, detail: g};
  });

  check('Dev guard: no league-board writes from dev hosts without ?post=1', () => {
    // Dev hosts: loopback, bare machine names, *.localhost/.test/.local/.lan/.home.arpa/.internal/.ts.net, private LAN
    // and CGNAT IPs, IPv6 link-local / unique-local. Exactly post=1 opts in.
    const samples = {'localhost': true, '127.0.0.1': true, '[::1]': true, 'gg.test': true, '192.168.1.20': true, '10.0.0.7': true, '172.20.1.1': true,
      '127.0.0.2': true, '0.0.0.0': true, 'evan-pc': true, 'devbox.lan': true, 'mypc.home.arpa': true, 'box.internal': true, '100.101.102.103': true,
      'pc.tail1234.ts.net': true, '[fe80::1]': true, '[fd12:3456::1]': true, '[::ffff:7f00:1]': true,
      'evanappenzeller-ui.github.io': false, 'gridirongangbang.com': false, '172.32.0.1': false, '8.8.8.8': false, '100.128.0.1': false,
      'localhost.example.com': false, '[2606:4700::1111]': false};
    const bad = Object.entries(samples).filter(([h, want]) => daily.isDevHost(h) !== want).map(([h]) => h);
    let post = false;
    try { post = new URLSearchParams(location.search).get('post') === '1'; } catch (_) {}
    const local = daily.isDevHost(location.hostname) && !post;
    const pass = !bad.length && daily.DEV_NO_POST === local && (!local || daily.LB.save === null);
    return {pass, detail: `${bad.length ? 'misclassified ' + bad.join(', ') + '; ' : ''}local ${local}, DEV_NO_POST ${daily.DEV_NO_POST}, LB.save ${daily.LB.save ? 'assigned' : 'unassigned'}, uid ${daily.LB.uid ? 'signed in' : 'none yet'}`};
  });

  // ---------------------------------------------------------------------------
  // v2 days (5 puzzles, 1,500 points). Crafted from real P indexes; nothing is saved or emitted.
  let V1 = null, V2 = null;
  try { if (!dailyErr) { V1 = v1Day(); V2 = craftV2Day(V1); } } catch (_) { V1 = V2 = null; }
  const needV2 = () => { needDaily(); if (!V2) throw new Error('could not craft a v2 day'); };

  check('isV2, maxPts and the v1 / v2 step sets', () => {
    needV2();
    const ids = d => daily.stepsFor(d).map(s => s.id).join(','), sum = d => daily.stepsFor(d).reduce((t, s) => t + s.max, 0);
    const pass = !daily.isV2(V1) && daily.isV2(V2) && daily.maxPts(V1) === 1000 && daily.maxPts(V2) === 1500
      && daily.maxPts() === daily.maxPts(daily.DAY) && !daily.isV2(null) && daily.maxPts(null) === 1000
      && ids(V1) === 'col,who,grid' && ids(V2) === 'col,sil,who,jr,grid' && sum(V1) === 1000 && sum(V2) === 1500
      && daily.slugsFor(V1).join() === 'college,mystery,grid' && daily.slugsFor(V2).join() === 'college,silhouette,mystery,journey,grid'
      && daily.STEPS === daily.stepsFor(daily.DAY) && daily.SLUGS === daily.slugsFor(daily.DAY)
      && daily.SLUGS.every((s, i) => daily.slug(i) === s && daily.stepOf(s) === i) && daily.slug(daily.SLUGS.length) === null
      && daily.__dev.scratch(V2, {}, () => daily.STEPS.length === 5 && daily.slug(3) === 'journey' && daily.stepOf('silhouette') === 1 && daily.maxPts() === 1500)
      && daily.STEPS === daily.stepsFor(daily.DAY);
    return {pass, detail: `v1 ${ids(V1)} = ${sum(V1)}, v2 ${ids(V2)} = ${sum(V2)}; today v${daily.dayVersion()}, ${daily.STEPS.length} steps`};
  });

  check('totalPts() on a crafted v2 DS equals the hand-computed value', () => {
    needV2();
    const ds = craftV2DS(V2), pf = perfectV2DS(V2);
    const part = {grid: {cells: Array(9).fill(null), over: false}, col: {a: [V2.c[0][2]]}, who: {g: [], clues: 1, done: false, won: false}, hl: {a: []}, sil: {a: []}, jr: {g: [], done: false, won: false}};
    const a = daily.totalPts(ds, V2), p = daily.totalPts(pf, V2), q = daily.totalPts(part, V2);
    const steps = daily.stepsFor(V2).map(s => s.result(ds, V2)).join(' | ');
    const pts = daily.stepsFor(V2).map(s => s.pts(ds, V2)).join(',');
    // The same DS scored as a v1 day ignores the v2 parts: 120 + 250 + 250.
    const asV1 = daily.totalPts(ds, V1);
    const pass = a === 920 && p === 1500 && q === 40 && asV1 === 620 && pts === '120,150,250,150,250'
      && steps === '3 of 5 | 3 of 5 | Clue 3 of 7 | Guess 2 of 3 | 5 of 9'
      && daily.allDone(ds, V2) && daily.allDone(pf, V2) && !daily.allDone(part, V2) && daily.firstOpen(part, V2) === 0
      && daily.anyStarted(part, V2) && daily.firstOpen(Object.assign({}, pf, {jr: {g: [5], done: false, won: false}}), V2) === 3
      && daily.jrGuessNo(ds) === 2 && daily.silScore(ds, V2) === 3;
    return {pass, detail: `crafted ${a} (expected 920; ${pts}), perfect ${p} (1500), partial ${q} (40), as v1 ${asV1} (620); steps "${steps}"`};
  });

  check('gradeFor() on v2 totals (out of 1,500)', () => {
    const g = [1500, 1499, 1275, 1274, 975, 974, 675, 375, 374, 0].map(t => daily.gradeFor(t, 1500)).join(',');
    const want = 'PERFECT DAY,ALL-PRO,ALL-PRO,PRO BOWL,PRO BOWL,STARTER,STARTER,PRACTICE SQUAD,CUT DAY,CUT DAY';
    return {pass: g === want, detail: g};
  });

  check('shareText() on v2 days: Faces and Journey lines', () => {
    needV2(); needData();
    const L = data.DATA.league.name, date = shareDate().toLocaleDateString('en-US', {month: 'short', day: 'numeric'});
    const G = '🟩', R = '🟥';
    const a = daily.shareText(craftV2DS(V2), V2);
    const wantA = [`${L} daily, ${date}: 920 pts`, `College ${G}${R}${G}${G}${R}`, `Faces ${G}${R}${G}${R}${G}`, 'Mystery player: clue 3 of 7',
      'Journey: guess 2 of 3', 'Grid 5/9', G + R + G, R + G + R, G + R + G].join('\n');
    // Faces unfinished (no line), Journey missed, Mystery stumped, Grid all nine: 80 + 100 + 0 + 0 + 450 = 630.
    const ds2 = Object.assign(craftDS2(V2), {sil: {a: [V2.s[0].a, V2.s[1].a]}, jr: {g: [1, 2, 3], done: true, won: false}});
    const b = daily.shareText(ds2, V2);
    const wantB = [`${L} daily, ${date}: 630 pts`, 'Mystery player: stumped', 'Journey: missed', 'Grid 9/9', G + G + G, G + G + G, G + G + G].join('\n');
    const perfect = daily.shareText(perfectV2DS(V2), V2).split('\n')[0];
    return {pass: a === wantA && b === wantB && perfect === `${L} daily, ${date}: 1,500 pts`, detail: JSON.stringify(a)};
  });

  check('silPick, journeyGuess and lockIn branching on a scratch DS', () => {
    needV2();
    const before = {ds: JSON.stringify(daily.DS), ls: (() => { try { return localStorage.getItem(daily.SKEY); } catch (_) { return null; } })(), day: daily.DAY};
    let events = 0;
    const off = daily.subscribe(t => { if (t === 'progress') events++; });
    const log = [];
    try {
      const S = V2.s, wrongOf = r => (S[r].a + 1) % 4;
      // Silhouettes
      daily.__dev.scratch(V2, {}, ds => {
        log.push(daily.silPick(1, 0) === null);                       // out of order
        log.push(daily.silPick(0, 4) === null && daily.silPick(0, -1) === null && daily.silPick('x', 0) === null);
        const r0 = daily.silPick('0', String(S[0].a));                 // strings coerce
        log.push(!!r0 && r0.round === 0 && r0.correct === true && r0.ans === S[0].a && r0.p === S[0].p && ds.sil.a[0] === S[0].a);
        log.push(daily.silPick(0, 0) === null);                         // already answered
        const r1 = daily.silPick(1, wrongOf(1));
        log.push(!!r1 && r1.correct === false && r1.ans === S[1].a);
        for (let r = 2; r < 5; r++) daily.silPick(r, S[r].a);
        log.push(daily.silPick(5, 0) === null && ds.sil.a.length === 5 && daily.silDone() && daily.silScore() === 4 && daily.ptsSil() === 200);
      });
      // Journey: three distinct wrong guesses lose, with hints after guesses 1 and 2
      const J = V2.j.p, w = [1, 2, 3].map(x => x === J ? 4 : x);
      daily.__dev.scratch(V2, {}, ds => {
        log.push(daily.journeyGuess(-1) === null && daily.journeyGuess('abc') === null && daily.journeyHints().length === 0);
        log.push(daily.journeyGuess(w[0]) === 'wrong' && daily.journeyHints().length === 1);
        log.push(daily.journeyGuess(String(w[0])) === 'dup' && ds.jr.g.length === 1);
        log.push(daily.journeyGuess(w[1]) === 'wrong' && daily.journeyHints().length === 2 && !ds.jr.done);
        log.push(daily.journeyGuess(w[2]) === 'lost' && ds.jr.done && !ds.jr.won && daily.ptsJr() === 0 && daily.jrGuessNo() === 0);
        log.push(daily.journeyGuess(J) === null && daily.journeyHints().length === 2);
      });
      // Journey: solved on guess 1 and on guess 3
      daily.__dev.scratch(V2, {}, ds => { log.push(daily.journeyGuess(J) === 'win' && ds.jr.won && daily.jrGuessNo() === 1 && daily.ptsJr() === 250 && ds.jr.g.length === 0); });
      daily.__dev.scratch(V2, {}, ds => {
        daily.journeyGuess(w[0]); daily.journeyGuess(w[1]);
        log.push(daily.journeyGuess(String(J)) === 'win' && daily.jrGuessNo() === 3 && daily.ptsJr() === 75 && daily.STEPS[3].result() === 'Guess 3 of 3');
      });
      // lockIn on v2: unanswered rounds become -1, Journey ends unsolved
      daily.__dev.scratch(V2, {}, ds => {
        daily.silPick(0, S[0].a); daily.silPick(1, S[1].a); daily.journeyGuess(w[0]);
        daily.lockIn();
        log.push(ds.sil.a.join() === [S[0].a, S[1].a, -1, -1, -1].join() && ds.jr.done && !ds.jr.won && ds.who.done && ds.grid.over
          && ds.col.a.length === 5 && daily.allDone() && daily.totalPts() === 100);
      });
      // v1 day: the v2 actions refuse, and lockIn leaves the v2 parts alone
      daily.__dev.scratch(V1, {}, ds => {
        log.push(daily.silPick(0, 0) === null && daily.journeyGuess(V1.w) === null && daily.journeyPath() === null && daily.journeyHints().length === 0);
        daily.lockIn();
        log.push(ds.sil.a.length === 0 && !ds.jr.done && daily.allDone() && daily.totalPts() === 0);
      });
    } finally { off(); }
    const after = {ds: JSON.stringify(daily.DS), ls: (() => { try { return localStorage.getItem(daily.SKEY); } catch (_) { return null; } })()};
    const clean = after.ds === before.ds && after.ls === before.ls && daily.DAY === before.day && events === 0;
    const bad = log.map((x, i) => x ? null : i + 1).filter(Boolean);
    return {pass: !bad.length && clean && log.length === 17, detail: bad.length ? 'failed steps ' + bad.join(', ') : `${log.length} steps ok; live DS, storage and events untouched: ${clean}`};
  });

  check('v2 saved state: partial sil/jr objects are normalized; a previewed day never posts', () => {
    needV2();
    const S = V2.s, J = V2.j.p, wrong = J === 1 ? 2 : 1;
    const log = [];
    const v2n = daily.PZ.days.findIndex(d => daily.dayVersion(d) === 2) + 1;
    log.push(v2n > 0 && daily.pointsFor({sil: {}, jr: {done: false}}, v2n) === 0);   // read side on a real v2 day
    daily.__dev.scratch(V2, {sil: {}, jr: {done: false}}, ds => {
      log.push(Array.isArray(ds.sil.a) && Array.isArray(ds.jr.g) && ds.jr.done === false);
      log.push(!!daily.silPick(0, S[0].a) && daily.journeyGuess(wrong) === 'wrong');
      let threw = false; try { daily.lockIn(); } catch (_) { threw = true; }
      log.push(!threw && ds.sil.a.length === 5 && ds.jr.done);
    });
    daily.__dev.scratch(V2, {sil: 'x', jr: {done: true, won: true}}, ds => { log.push(ds.sil.a.length === 0 && ds.jr.done && ds.jr.won && ds.jr.g.length === 0); });
    // ?day=N on a dev host must keep posting off even with ?post=1 (DEV_NO_POST is fixed at load).
    log.push(daily.DEV_DAY == null || daily.DEV_NO_POST === true);
    const bad = log.map((x, i) => x ? null : i + 1).filter(Boolean);
    return {pass: !bad.length, detail: bad.length ? 'failed steps ' + bad.join(', ') : `${log.length} steps ok (DEV_DAY ${daily.DEV_DAY}, DEV_NO_POST ${daily.DEV_NO_POST})`};
  });

  check('journeyPath() and journeyClues() on crafted v2 days', () => {
    needV2();
    const PP = daily.PP, PZ = daily.PZ, j = V2.j;
    const path = daily.journeyPath(V2);
    const teams = [...j.t].map(c => PZ.teams[daily.TA.indexOf(c)]);
    const n = PZ.N[j.p];
    const clues = daily.journeyClues(V2).map(x => x.join(': '));
    const want = [`Position: ${daily.POSN[PP[j.p][2]]}`, `Draft: ${n[0]}, round ${n[1]}`];
    // Fallbacks: a frozen j.d wins; else P's round with the first season; 'U' reads Undrafted.
    const alt = t => Object.assign({}, V2, {j: Object.assign({}, j, t)});
    const withD = daily.journeyClues(alt({d: [2019, 3]}))[1][1], undD = daily.journeyClues(alt({d: [null, 'U']}))[1][1];
    const pu = PP.findIndex((p, i) => p[3] === 'U' && !PZ.N[i]), pr = PP.findIndex((p, i) => /^\d+$/.test(p[3]) && !PZ.N[i] && p[5] >= 2015);
    const und = daily.journeyClues(alt({p: pu}))[1][1], rnd = daily.journeyClues(alt({p: pr}))[1][1];
    const kc = daily.journeyPath(alt({col: ['Wake Forest', 'Michigan State'], t: 'cP'}));
    const pass = !!path && path.teams.join() === teams.join() && path.current === teams[teams.length - 1] && path.colleges.join() === j.col.join()
      && clues.join('|') === want.join('|') && withD === '2019, round 3' && undD === 'Undrafted' && und === 'Undrafted'
      && rnd === `${PP[pr][4]}, round ${PP[pr][3]}`
      && kc.colleges.join() === 'Wake Forest,Michigan State' && kc.teams.join() === 'Seahawks,Chiefs' && kc.current === 'Chiefs'
      && daily.journeyHints({jr: {g: [1, 2, 3], done: true, won: false}}, V2).join('|') === want.join('|');
    return {pass, detail: `${path && path.colleges.join(' > ')} > ${teams.join(' > ')} (now ${path && path.current}); ${clues.join('; ')}; fallback ${rnd}`};
  });

  check('boardRows(): v2 day entries append faces and path; old-format entries do not count on a v2 day', () => {
    needDaily();
    // A v2 day: today if it is one, else the first v2 day in the file (Sep 29).
    const P = daily.dayVersion() === 2 ? daily.PNUM : daily.PZ.days.findIndex(d => daily.dayVersion(d) === 2) + 1;
    const players = [
      {id: 'v2-a', nick: 'Evan', days: {[P]: {p: 1180, g: 6, c: 4, w: 2, j: 1, s: 3}}, total: 1180, played: 1, last: P},
      {id: 'v2-b', nick: 'Mason', days: {[P]: {p: 380, g: 3, c: 2, w: 0, j: 0, s: 0}}, total: 380, played: 1, last: P},
      // Posted for the day's earlier three-puzzle version (Sep 29 was re-released as v2 mid-day): not on the board.
      {id: 'v1-c', nick: 'Zed', days: {[P]: {p: 620, g: 5, c: 3, w: 3}}, total: 620, played: 1, last: P}
    ];
    const got = daily.boardRows('today', players, P).map(r => r.id + '|' + r.sub + '|' + r.rank).join(';');
    const want = ['v2-a|College 4/5, faces 3/5, ID on clue 2, path on guess 1, grid 6/9|1',
      'v2-b|College 2/5, faces 0/5, no ID, no path, grid 3/9|2'].join(';');
    const stale = daily.entryFor(players[2], P) === null && daily.entryFor(players[0], P) === players[0].days[P];
    return {pass: P > 0 && got === want && stale, detail: `day ${P}: ${got}; old-format entry ignored: ${stale}`};
  });

  check('dayLabel(), dayFor() and the dev ?day= preview', () => {
    needDaily();
    const f = daily.__dev.devDayFrom;
    const parse = f('?day=3', 'localhost') === 3 && f('?day=3&x=1', '192.168.1.20') === 3 && f('?day=3', 'evanappenzeller-ui.github.io') === null
      && f('?day=0', 'localhost') === null && f('?day=abc', 'localhost') === null && f('?day=-2', 'localhost') === null && f('', 'localhost') === null;
    const labels = daily.dayLabel(1) === 'Mon, Sep 28' && daily.dayLabel(2) === 'Tue, Sep 29' && daily.dayLabel(3, {long: true}) === 'Wednesday, September 30'
      && daily.dayLabel(daily.PNUM, {long: true}) === daily.TODAY_LABEL && daily.dayLabel() === daily.dayLabel(daily.PNUM);
    const days = daily.dayFor(1) === daily.PZ.days[0] && daily.dayFor() === daily.DAY && daily.dayFor(daily.PZ.days.length + 1) === daily.PZ.days[0] && daily.dayFor(0) === null;
    // Without a preview the day follows the calendar; a preview pins it (no 'newday').
    const pinned = daily.DEV_DAY ? daily.PNUM === daily.DEV_DAY && daily.checkDay() === false : daily.DEV_DAY === null;
    return {pass: parse && labels && days && pinned, detail: `day 1 ${daily.dayLabel(1)}, today ${daily.dayLabel()} / ${daily.TODAY_LABEL}; DEV_DAY ${daily.DEV_DAY}`};
  });

  check('Grid examples prefer audience players, then non-specialists, then the most recognizable', () => {
    needDaily();
    const PP = daily.PP, aud = daily.isAudienceIdx, spec = i => ['K', 'P', 'LS', 'ST'].includes(PP[i][2]);
    // Today's grid plus a v2 day's, a v3 day's and a v4 day's with a Grid (a real one when the file has one, else crafted;
    // the ranking is the same on every version). Squares follow gridShape(): 3 x 3 on v1/v2 days, 1 x 2 on v3/v4 days
    // (none on a v4 day without the Grid).
    const v2 = daily.PZ.days.find(d => daily.dayVersion(d) === 2);
    const v3 = daily.PZ.days.find(d => daily.dayVersion(d) === 3) || (v2 && craftV3Day(v2));
    const v4 = daily.PZ.days.find(d => daily.dayVersion(d) === 4 && daily.hasStep('grid', d));
    const bad = [];
    let older = 0, specs = 0;
    const names = [];
    const days = [daily.DAY, v2, v3, v4].filter((D, k, a) => D && a.indexOf(D) === k);
    for (const D of days) {
      const ex = daily.examplesFor(new Set(), D), n = daily.gridShape(D).n;
      // (a day whose Grid is in the file has its squares even when Name the Play takes the Grid's turn that day)
      if (ex.length !== n || n !== (daily.dayVersion(D) >= 3 ? (Array.isArray(D.g) && D.g.length ? 2 : 0) : 9)) bad.push(`v${daily.dayVersion(D)} has ${ex.length} examples for ${n} squares`);
      for (let k = 0; k < n; k++) {
        const {row: r, col: c} = daily.gridSquare(k, D);
        const fits = [];
        for (let i = 0; i < PP.length; i++) if (daily.critOk(r, PP[i]) && daily.critOk(c, PP[i])) fits.push(i);
        const best = fits.reduce((b, i) => b < 0 || daily.exampleRank(i) > daily.exampleRank(b) ? i : b, -1);
        if (ex[k] !== best || daily.exampleFor(r, c, new Set()) !== best) bad.push(`${D === daily.DAY ? 'today' : 'v' + daily.dayVersion(D)} ${k}`);
        // the order's promises: an audience player whenever one fits; a non-specialist whenever an audience one fits
        if (best >= 0 && !aud(best) && fits.some(aud)) bad.push(`${k} not audience`);
        if (best >= 0 && spec(best) && fits.some(i => aud(i) && !spec(i))) bad.push(`${k} specialist`);
        if (best >= 0 && !aud(best)) older++;
        if (best >= 0 && spec(best)) specs++;
        if (D === daily.DAY) names.push(best >= 0 ? PP[best][0] : '-');
      }
    }
    const sq = days.reduce((t, D) => t + daily.gridShape(D).n, 0);
    return {pass: !bad.length, detail: bad.length ? 'squares differ: ' + bad.join(', ') : `${sq} squares on ${days.length} days agree (${older} pre-2010, ${specs} specialists): ${names.join(', ')}`};
  });

  check('puzzles-v4.json: day 1 is v1, day 2 is v2, v2 entries are well-formed', () => {
    needDaily();
    const PZ = daily.PZ, PP = daily.PP, bad = [];
    let v2 = 0;
    // Day 1 stays v1 (people finished it); day 2 (Sep 29) was re-released as v2 mid-day and stays v2.
    if (daily.dayVersion(PZ.days[0]) !== 1) bad.push('day 1 must stay v1');
    if (daily.dayVersion(PZ.days[1]) !== 2) bad.push('day 2 must stay v2');
    PZ.days.forEach((d, i) => {
      if (daily.dayVersion(d) !== 2) return;
      v2++;
      const at = `day ${i + 1}: `;
      if (!Array.isArray(d.g) || d.g.length !== 6) bad.push(at + 'g');
      if (!Array.isArray(d.c) || d.c.length !== 5 || d.c.some(c => !PP[c[0]] || c[1].length !== 4 || !(c[2] >= 0 && c[2] < 4))) bad.push(at + 'c');
      if (!PP[d.w] || !PZ.N[d.w]) bad.push(at + 'w');
      if (!d.j || !PP[d.j.p] || !Array.isArray(d.j.col) || !d.j.t || [...d.j.t].some(ch => daily.TA.indexOf(ch) < 0 || daily.TA.indexOf(ch) >= PZ.teams.length)) bad.push(at + 'j');
      if (!Array.isArray(d.s) || d.s.length !== 5 || d.s.some(s => !PP[s.p] || !Array.isArray(s.o) || s.o.length !== 4 || s.o[s.a] !== s.p || new Set(s.o).size !== 4 || s.o.some(o => !PP[o]))) bad.push(at + 's');
    });
    return {pass: !bad.length, detail: bad.length ? bad.slice(0, 6).join('; ') + (bad.length > 6 ? ` (+${bad.length - 6})` : '') : `${PZ.days.length} days, ${v2} v2`};
  });

  // ---------------------------------------------------------------------------
  // v3 days (the short daily from Sep 30 2026: 2 College players, 2 faces, 1 Mystery player, 1 Journey, a 1 x 2
  // grid; 1,000 points). Crafted from a real v2 day (and checked on the file's first v3 day once it has one);
  // nothing is saved or emitted.
  let V3 = null, V2R = null, R3 = null, R3n = 0;
  try {
    if (!dailyErr) {
      V2R = daily.PZ.days.find(d => daily.dayVersion(d) === 2) || null;
      V3 = V2R ? craftV3Day(V2R) : null;
      R3n = daily.PZ.days.findIndex(d => daily.dayVersion(d) === 3) + 1;
      R3 = R3n ? daily.PZ.days[R3n - 1] : null;
    }
  } catch (_) { V3 = null; }
  const needV3 = () => { needDaily(); if (!V3 || !V2) throw new Error('could not craft a v3 day'); };
  const G = '🟩', R = '🟥';

  check('dayVersion(), isV2/isV3, maxPts, ptsTable, prompts and the v3 step set', () => {
    needV3();
    const ids = d => daily.stepsFor(d).map(s => s.id).join(), maxes = d => daily.stepsFor(d).map(s => s.max).join();
    const sum = d => daily.stepsFor(d).reduce((t, s) => t + s.max, 0);
    const P3 = daily.promptsFor(V3), P2 = daily.promptsFor(V2);
    const log = [
      daily.dayVersion(V1) === 1 && daily.dayVersion(V2) === 2 && daily.dayVersion(V3) === 3 && daily.dayVersion(null) === 1 && daily.dayVersion({v: 5}) === 5 && daily.dayVersion({v: 6}) === 1,
      !daily.isV2(V1) && daily.isV2(V2) && daily.isV2(V3) && !daily.isV3(V2) && daily.isV3(V3) && !daily.isV3(null) && !daily.isV2(null),
      daily.maxPts(V1) === 1000 && daily.maxPts(V2) === 1500 && daily.maxPts(V3) === 1000 && daily.maxPts(null) === 1000,
      ids(V3) === 'col,sil,who,jr,grid' && maxes(V3) === '200,200,200,200,200' && sum(V3) === 1000 && sum(V2) === 1500 && sum(V1) === 1000,
      daily.stepsFor(V3).map(s => s.label).join() === 'College,Silhouettes,Mystery player,Journey,Grid' && daily.slugsFor(V3).join() === 'college,silhouette,mystery,journey,grid',
      JSON.stringify(daily.ptsTable(V3)) === '{"col":100,"grid":100,"who":30,"sil":100,"jr":[200,120,60]}'
        && JSON.stringify(daily.ptsTable(V2)) === '{"col":40,"grid":50,"who":50,"sil":50,"jr":[250,150,75]}' && daily.ptsTable(V1) === daily.ptsTable(V2),
      daily.PTS === daily.ptsTable(daily.DAY) && daily.PROMPTS === daily.promptsFor(daily.DAY) && daily.promptsFor(V1) === P2,
      // v1/v2 copy is unchanged; v3 copy names the v3 points and none of the v1/v2 counts.
      P2.col === 'Pick the college each player was drafted out of. 40 points each.' && !/\d/.test(P2.jr + P2.who)
        && Object.values(P3).every(t => !/\b(40|50|75|150|250) points/.test(t) && !/250, 150/.test(t))
        && ['col', 'sil', 'grid'].every(k => P3[k].includes('100 points each')) && P3.jr === P2.jr && P3.who === P2.who,
      daily.__dev.scratch(V3, {}, () => daily.STEPS === daily.stepsFor(V3) && daily.STEPS.length === 5 && daily.maxPts() === 1000 && daily.PTS.col === 100
        && daily.PROMPTS === P3 && daily.slug(1) === 'silhouette' && daily.stepOf('grid') === 4 && daily.isV3()),
      daily.PTS === daily.ptsTable(daily.DAY) && daily.PROMPTS === daily.promptsFor(daily.DAY) && daily.STEPS === daily.stepsFor(daily.DAY)
    ];
    const bad = log.map((x, i) => x ? null : i + 1).filter(Boolean);
    return {pass: !bad.length, detail: bad.length ? 'failed steps ' + bad.join(', ') : `v3 ${ids(V3)} = ${maxes(V3)} (${sum(V3)}); today v${daily.dayVersion()}, PTS.col ${daily.PTS.col}`};
  });

  check('v3 scoring: 100 per College player, face and square; Mystery 200 minus 30 a clue; Journey 200/120/60', () => {
    needV3();
    const n7 = [1, 2, 3, 4, 5, 6, 7];
    const who3 = n7.map(n => daily.whoWorth(n, V3)).join(), who2 = n7.map(n => daily.whoWorth(n, V2)).join();
    const whoPts = n7.map(n => daily.ptsWho({who: {g: [], clues: n, done: true, won: true}}, V3)).join();
    const stumped = daily.ptsWho({who: {g: [1, 2, 3, 4, 5, 6, 7], clues: 7, done: true, won: false}}, V3);
    const jr = [0, 1, 2].map(n => daily.ptsJr({jr: {g: [1, 2, 3].slice(0, n), done: true, won: true}}, V3)).join();
    const missed = daily.ptsJr({jr: {g: [1, 2, 3], done: true, won: false}}, V3);
    const ds = craftV3DS(V3), pf = perfectV3DS(V3);
    const part = {v: 3, grid: {cells: [null, null], over: false}, col: {a: [V3.c[0][2]]}, who: {g: [], clues: 1, done: false, won: false}, hl: {a: []}, sil: {a: []}, jr: {g: [], done: false, won: false}};
    const a = daily.totalPts(ds, V3), p = daily.totalPts(pf, V3), q = daily.totalPts(part, V3);
    const pts = daily.stepsFor(V3).map(s => s.pts(ds, V3)).join();
    const steps = daily.stepsFor(V3).map(s => s.result(ds, V3)).join(' | ');
    const log = [
      who3 === '200,170,140,110,80,50,20' && whoPts === who3 && stumped === 0 && who2 === '350,300,250,200,150,100,50',
      jr === '200,120,60' && missed === 0,
      a === 740 && pts === '100,200,140,200,100' && steps === '1 of 2 | 2 of 2 | Clue 3 of 7 | Guess 1 of 3 | 1 of 2',
      p === 1000 && daily.stepsFor(V3).map(s => s.result(pf, V3)).join(' | ') === '2 of 2 | 2 of 2 | Clue 1 of 7 | Guess 1 of 3 | 2 of 2',
      q === 100 && !daily.allDone(part, V3) && daily.anyStarted(part, V3) && daily.firstOpen(part, V3) === 0 && daily.allDone(ds, V3) && daily.allDone(pf, V3),
      daily.colDone({col: {a: [0, 0]}}, V3) && !daily.colDone({col: {a: [0, 0]}}, V2) && daily.silDone({sil: {a: [0, 0]}}, V3) && !daily.silDone({sil: {a: [0, 0]}}, V2),
      daily.firstOpen(Object.assign({}, pf, {jr: {g: [4], done: false, won: false}}), V3) === 3 && daily.firstOpen(Object.assign({}, pf, {grid: {cells: [{p: 1, ok: true}, null], over: false}}), V3) === 4,
      daily.gradeFor(p, daily.maxPts(V3)) === 'PERFECT DAY' && daily.gradeFor(a, daily.maxPts(V3)) === 'PRO BOWL' && daily.gradeFor(849, 1000) === 'PRO BOWL',
      // The same crafted DS on the live day's own scale is untouched by the v3 table (scoring reads the day, not PTS).
      daily.__dev.scratch(V3, {}, () => daily.totalPts(craftV2DS(V2), V2) === 920 && daily.totalPts(craftDS(V1), V1) === 620)
    ];
    const bad = log.map((x, i) => x ? null : i + 1).filter(Boolean);
    return {pass: !bad.length, detail: bad.length ? 'failed steps ' + bad.join(', ') : `Mystery ${who3}; Journey ${jr}; crafted ${a} (${pts}), perfect ${p}, partial ${q}`};
  });

  check('gridShape(), gridSquare() and the 1 x 2 grid on a scratch v3 day', () => {
    needV3();
    const PP = daily.PP, s1 = daily.gridShape(V1), s3 = daily.gridShape(V3), g = V3.g;
    const ex = daily.examplesFor(new Set(), V3);
    // A player who fits the row but not the second column (a wrong answer for square 1).
    const miss = PP.findIndex((p, i) => i !== ex[0] && daily.critOk(g[0], p) && !daily.critOk(g[2], p));
    const sq1 = daily.gridSquare(1, V3), sq5 = daily.gridSquare(5, V1);
    const log = [
      s1.rows.join() === V1.g.slice(0, 3).join() && s1.cols.join() === V1.g.slice(3, 6).join() && s1.n === 9,
      s3.rows.join() === g[0] && s3.cols.join() === g.slice(1).join() && s3.n === 2 && daily.gridShape(V3) === s3 && Object.isFrozen(s3.cols),
      daily.gridShape(null).n === 0 && daily.gridShape().n === (daily.dayVersion() >= 3 ? (Array.isArray(daily.DAY.g) && daily.DAY.g.length ? 2 : 0) : 9),
      !!sq1 && sq1.r === 0 && sq1.c === 1 && sq1.row === g[0] && sq1.col === g[2] && daily.gridSquare('1', V3).k === 1
        && daily.gridSquare(2, V3) === null && daily.gridSquare(-1, V3) === null && daily.gridSquare(1.5, V3) === null,
      !!sq5 && sq5.r === 1 && sq5.c === 2 && sq5.row === V1.g[1] && sq5.col === V1.g[5],
      ex.length === 2 && ex[0] >= 0 && ex[1] >= 0 && ex[0] === daily.exampleFor(g[0], g[1]) && ex[1] === daily.exampleFor(g[0], g[2])
        && daily.examplesFor(new Set([ex[0]]), V3)[0] === daily.exampleFor(g[0], g[1], new Set([ex[0]])) && miss >= 0
    ];
    daily.__dev.scratch(V3, {}, ds => {
      log.push(ds.grid.cells.length === 2 && daily.gridGuess(2, ex[0]) === null && daily.gridGuess(-1, ex[0]) === null && daily.gridGuess('x', ex[0]) === null);
      log.push(daily.gridGuess('0', String(ex[0])) === 'ok' && ds.grid.cells[0].p === ex[0] && ds.grid.cells[0].ok === true);
      log.push(daily.gridGuess(1, ex[0]) === 'dup' && daily.gridGuess(0, ex[1]) === null && !daily.gridDone());
      log.push(daily.gridGuess(1, miss) === 'no' && daily.gridDone() && daily.gridScore() === 1 && daily.ptsGrid() === 100 && daily.STEPS[4].result() === '1 of 2');
      log.push(daily.gridGuess(1, ex[1]) === null && ds.grid.cells.length === 2);
      // DEEP CUT: numeric indexes follow the v3 shape (row 0, columns 0-1); a row 1 does not exist.
      log.push(daily.deepCut(0, 1, ex[1]) === daily.deepCut(g[0], g[2], ex[1]) && daily.deepCut(0, 0, ex[0]) === daily.deepCut(g[0], g[1], ex[0])
        && daily.deepReady(0, 1) && daily.deepCut(1, 0, ex[0]) === false);
    });
    daily.__dev.scratch(V3, {}, ds => {
      daily.gridGuess(1, ex[1]); daily.gridGiveUp();
      log.push(daily.gridDone() && ds.grid.over && ds.grid.cells[0] === null && daily.shareText().endsWith(`Grid ${R}${G}`));
    });
    // lockIn on v3: College and Faces filled to two with -1, the Journey and Mystery end, the grid is over.
    daily.__dev.scratch(V3, {}, ds => {
      daily.colPick(V3.c[0][2]);
      log.push(daily.colPick(0) !== null && daily.colPick(0) === null && ds.col.a.length === 2);
      ds.col.a.pop();
      daily.silPick(0, V3.s[0].a);
      log.push(daily.silPick(2, 0) === null);
      daily.lockIn();
      log.push(ds.col.a.length === 2 && ds.col.a[1] === -1 && ds.sil.a.join() === V3.s[0].a + ',-1' && ds.jr.done && !ds.jr.won && ds.who.done && ds.grid.over
        && daily.allDone() && daily.totalPts() === 200 && daily.STEPS.map(s => s.result()).join(' | ') === '1 of 2 | 1 of 2 | Stumped | Missed | 0 of 2');
    });
    const bad = log.map((x, i) => x ? null : i + 1).filter(Boolean);
    return {pass: !bad.length && log.length === 16, detail: bad.length ? 'failed steps ' + bad.join(', ') : `${log.length} steps ok; ${daily.critLabel(g[0])} x ${daily.critLabel(g[1])} / ${daily.critLabel(g[2])}: ${ex.map(i => PP[i][0]).join(', ')}`};
  });

  check('v3 saved state: the grid is sized to the day, progress is stamped v: 3, other stamps start over', () => {
    needV3();
    const F = daily.__dev.freshDS, L = daily.__dev.loadDS, c = k => ({p: k, ok: true});
    const cut = F({grid: {cells: [c(1), c(2), c(3), null, null, null, null, null, null], over: false}}, V3).grid.cells;
    const pad = F({grid: {cells: [c(1)], over: false}}, V3).grid.cells;
    const col = ds => ds.col.a.join();
    const live = daily.DS, lv = daily.dayVersion();
    const log = [
      F({}, V3).grid.cells.length === 2 && F({}, V1).grid.cells.length === 9 && F({}, V2).grid.cells.length === 9 && F({}, null).grid.cells.length === 9,
      cut.length === 2 && cut[0].p === 1 && cut[1].p === 2 && pad.length === 2 && pad[0].p === 1 && pad[1] === null
        && F({grid: {cells: 'x', over: true}}, V3).grid.cells.join() === ',' && F({grid: 'x'}, V3).grid.cells.length === 2,
      // v1/v2 keep a 9-cell list as stored (unchanged behavior)
      F({grid: {cells: [c(1)], over: false}}, V2).grid.cells.length === 1,
      (() => { const d = L({v: 3, col: {a: [1]}}, V3); return col(d) === '1' && d.v === 3 && d.grid.cells.length === 2; })(),
      (() => { const d = L({v: 2, col: {a: [1]}, grid: {cells: Array(9).fill(null), over: false}}, V3); return col(d) === '' && d.v === 3 && d.grid.cells.length === 2; })(),
      (() => { const d = L({col: {a: [1]}}, V3); return col(d) === '' && d.v === 3; })(),
      (() => { const d = L({v: 3, col: {a: [1]}}, V2); return col(d) === '' && d.v === 2 && d.grid.cells.length === 9; })(),
      (() => { const d = L({v: 2, col: {a: [1]}}, V2); return col(d) === '1' && d.v === 2; })(),
      (() => { const d = L({col: {a: [1]}}, V1); return col(d) === '1' && d.v === undefined; })(),
      // Today's live DS carries today's stamp and grid size.
      live.v === (lv >= 2 ? lv : live.v) && live.grid.cells.length === (lv >= 3 ? daily.gridShape().n : 9)
    ];
    // pointsFor on the file's first v3 day: stamped progress counts, unstamped or v2-stamped progress scores 0.
    if (R3) {
      const pf = perfectV3DS(R3);
      log.push(daily.pointsFor(pf, R3n) === 1000 && daily.pointsFor(Object.assign({}, pf, {v: 2}), R3n) === 0
        && daily.pointsFor(Object.assign({}, pf, {v: undefined}), R3n) === 0 && daily.pointsFor(craftV3DS(R3), R3n) === 740);
    }
    // streakLocal agrees with the saved days on this phone: done = every step of that day's version, perfect = its maxPts;
    // on v3 and v4 days only progress stamped with the day's version counts.
    const st = daily.streakLocal(), want = new Set(), wantP = new Set();
    try {
      for (let k = 0; k < localStorage.length; k++) {
        const m = /^gg-daily-(\d+)$/.exec(localStorage.key(k) || '');
        if (!m) continue;
        const n = +m[1], day = daily.dayFor(n);
        if (!(n >= daily.SCORE_FROM && n <= daily.PNUM) || !day) continue;
        let raw = null; try { raw = JSON.parse(localStorage.getItem(localStorage.key(k))); } catch (_) {}
        if (n === daily.PNUM) raw = JSON.parse(JSON.stringify(daily.DS));
        if (!raw || typeof raw !== 'object' || (daily.dayVersion(day) >= 3 && raw.v !== daily.dayVersion(day))) continue;
        const ds = F(raw, day);
        if (!daily.allDone(ds, day)) continue;
        want.add(n);
        if (daily.totalPts(ds, day) === daily.maxPts(day)) wantP.add(n);
      }
    } catch (_) {}
    if (!want.has(daily.PNUM) && daily.allDone()) { want.add(daily.PNUM); if (daily.totalPts() === daily.maxPts()) wantP.add(daily.PNUM); }
    log.push([...st.done].sort().join() === [...want].sort().join() && [...st.perfect].sort().join() === [...wantP].sort().join());
    const bad = log.map((x, i) => x ? null : i + 1).filter(Boolean);
    return {pass: !bad.length, detail: bad.length ? 'failed steps ' + bad.join(', ') : `${log.length} steps ok${R3 ? `; pointsFor on day ${R3n} (v3)` : '; no v3 day in the file yet'}; this phone: ${st.done.size} done, ${st.perfect.size} perfect`};
  });

  check('entryFor() and boardEntry() across versions', () => {
    needV3();
    const e1 = {p: 620, g: 5, c: 3, w: 3}, e2 = {p: 1180, g: 6, c: 4, w: 2, j: 1, s: 3}, e3 = {v: 3, p: 740, c: 1, s: 2, w: 3, j: 1, g: 1};
    const pl = e => ({id: 'x', nick: 'X', days: {7: e}});
    const E = (e, day) => daily.entryFor(pl(e), 7, day);
    const log = [
      daily.entryVersion(e1) === 1 && daily.entryVersion(e2) === 2 && daily.entryVersion(e3) === 3 && daily.entryVersion(null) === 0,
      // v1 days take any entry (unchanged); v2 days only v2 entries; v3 days only v3 entries.
      E(e1, V1) === e1 && E(e2, V1) === e2 && E(e3, V1) === e3,
      E(e1, V2) === null && E(e2, V2) === e2 && E(e3, V2) === null,
      E(e1, V3) === null && E(e2, V3) === null && E(e3, V3) === e3,
      daily.entryFor(pl(e3), 8, V3) === null && daily.entryFor(null, 7, V3) === null,
      // Real days: day 1 is v1, day 2 is v2 (the default day is puzzle day pnum's).
      daily.entryFor({days: {1: e1}}, 1) === e1 && daily.entryFor({days: {2: e1}}, 2) === null && daily.entryFor({days: {2: e2}}, 2) === e2 && daily.entryFor({days: {2: e3}}, 2) === null,
      !R3 || (daily.entryFor({days: {[R3n]: e3}}, R3n) === e3 && daily.entryFor({days: {[R3n]: e2}}, R3n) === null),
      // What postScore writes, in key order.
      JSON.stringify(daily.boardEntry(craftV3DS(V3), V3)) === '{"v":3,"p":740,"c":1,"s":2,"w":3,"j":1,"g":1}',
      JSON.stringify(daily.boardEntry(perfectV3DS(V3), V3)) === '{"v":3,"p":1000,"c":2,"s":2,"w":1,"j":1,"g":2}',
      JSON.stringify(daily.boardEntry(Object.assign(craftV3DS(V3), {who: {g: [1], clues: 7, done: true, won: false}, jr: {g: [1, 2, 3], done: true, won: false}}), V3)) === '{"v":3,"p":400,"c":1,"s":2,"w":0,"j":0,"g":1}',
      JSON.stringify(daily.boardEntry(craftV2DS(V2), V2)) === '{"p":920,"g":5,"c":3,"w":3,"j":2,"s":3}',
      JSON.stringify(daily.boardEntry(craftDS(V1), V1)) === '{"p":620,"g":5,"c":3,"w":3}',
      daily.entryFor(pl(daily.boardEntry(craftV3DS(V3), V3)), 7, V3) !== null
    ];
    const bad = log.map((x, i) => x ? null : i + 1).filter(Boolean);
    return {pass: !bad.length, detail: bad.length ? 'failed steps ' + bad.join(', ') : `${log.length} steps ok; v3 entry ${JSON.stringify(daily.boardEntry(craftV3DS(V3), V3))}`};
  });

  check('shareText() on v3 days: two squares for College, Faces and the Grid (one line)', () => {
    needV3(); needData();
    const L = data.DATA.league.name, date = shareDate().toLocaleDateString('en-US', {month: 'short', day: 'numeric'});
    const a = daily.shareText(craftV3DS(V3), V3);
    const wantA = [`${L} daily, ${date}: 740 pts`, `College ${G}${R}`, `Faces ${G}${G}`, 'Mystery player: clue 3 of 7', 'Journey: guess 1 of 3', `Grid ${G}${R}`].join('\n');
    // College unfinished (no line), faces 0 of 2, Mystery stumped, Journey missed, grid given up with square 2 right:
    // 100 + 0 + 0 + 0 + 100 = 200.
    const ds2 = {v: 3, grid: {cells: [null, {p: 1, ok: true}], over: true}, col: {a: [V3.c[0][2]]}, who: {g: [1, 2, 3, 4, 5, 6, 7], clues: 7, done: true, won: false},
      hl: {a: []}, sil: {a: [(V3.s[0].a + 1) % 4, -1]}, jr: {g: [1, 2, 3], done: true, won: false}};
    const b = daily.shareText(ds2, V3);
    const wantB = [`${L} daily, ${date}: 200 pts`, `Faces ${R}${R}`, 'Mystery player: stumped', 'Journey: missed', `Grid ${R}${G}`].join('\n');
    const p = daily.shareText(perfectV3DS(V3), V3);
    const wantP = [`${L} daily, ${date}: 1,000 pts`, `College ${G}${G}`, `Faces ${G}${G}`, 'Mystery player: clue 1 of 7', 'Journey: guess 1 of 3', `Grid ${G}${G}`].join('\n');
    // Nothing done yet: just the header.
    const e = daily.shareText(daily.__dev.freshDS({v: 3}, V3), V3);
    const pass = a === wantA && b === wantB && p === wantP && e === `${L} daily, ${date}: 0 pts` && !a.includes('/9') && !a.includes('/2');
    return {pass, detail: JSON.stringify(a)};
  });

  check("boardRows(): v3 sub strings ('College 1/2, faces 2/2, ID on clue 3, path on guess 1, grid 1/2')", () => {
    needV3();
    // The file's first v3 day when it has one, else the crafted v3 day passed as the day.
    const P = R3 ? R3n : 3, D = R3 || V3;
    const players = [
      {id: 'v3-a', nick: 'Evan', days: {[P]: {v: 3, p: 740, c: 1, s: 2, w: 3, j: 1, g: 1}}, total: 740, played: 1, last: P},
      {id: 'v3-b', nick: 'Mason', days: {[P]: {v: 3, p: 200, c: 1, s: 0, w: 0, j: 0, g: 1}}, total: 200, played: 1, last: P},
      {id: 'v2-c', nick: 'Zed', days: {[P]: {p: 1180, g: 6, c: 4, w: 2, j: 1, s: 3}}, total: 1180, played: 1, last: P},
      {id: 'v1-d', nick: 'Ann', days: {[P]: {p: 620, g: 5, c: 3, w: 3}}, total: 620, played: 1, last: P}
    ];
    const rows = daily.boardRows('today', players, P, D);
    const got = rows.map(r => r.id + '|' + r.sub + '|' + r.rank).join(';');
    const want = ['v3-a|College 1/2, faces 2/2, ID on clue 3, path on guess 1, grid 1/2|1',
      'v3-b|College 1/2, faces 0/2, no ID, no path, grid 1/2|2'].join(';');
    // With a real v3 day the defaults (day = that pnum's entry) give the same rows, and social() counts two players.
    const real = !R3 || (daily.boardRows('today', players, P).map(r => r.id + '|' + r.sub + '|' + r.rank).join(';') === want && daily.social(players, P).played.length === 2);
    return {pass: got === want && real, detail: `day ${P}${R3 ? '' : ' (crafted)'}: ${got}`};
  });

  check('Grid: edge-rushing linebackers fit Played DL (Nov 23 2026, Evan: Micah Parsons for Cowboys x Played DL "seems incorrect"); off-ball linebackers don\u2019t; both still fit LB; Nov 23\u2019s wrong Parsons square re-grades right', () => {
    needDaily();
    const PP = daily.PP, bad = [], at = n => PP.find(p => p[0] === n);
    const edge = ['Micah Parsons', 'T.J. Watt', 'Von Miller', 'Lawrence Taylor', 'DeMarcus Ware', 'Khalil Mack'];
    const off = ['Ray Lewis', 'Brian Urlacher', 'Bobby Wagner', 'Junior Seau', 'Luke Kuechly', 'Fred Warner'];
    edge.forEach(n => { const p = at(n); if (!p) bad.push(n + ' missing'); else if (!daily.critOk('p:DL', p) || !daily.critOk('p:LB', p)) bad.push(n + ' not DL and LB'); });
    off.forEach(n => { const p = at(n); if (!p) bad.push(n + ' missing'); else if (daily.critOk('p:DL', p) || !daily.critOk('p:LB', p)) bad.push(n + ' should be LB only'); });
    const q = at('Quinnen Williams');
    if (!q || !daily.critOk('p:DL', q) || daily.critOk('p:LB', q)) bad.push('Quinnen Williams should be DL only');
    const day = daily.dayFor(57), sq = k => daily.gridSquare(k, day);
    const k = [0, 1].find(i => sq(i) && daily.critLabel(sq(i).col) === 'Cowboys' && daily.critLabel(sq(i).row) === 'Played DL');
    const mp = PP.findIndex(p => p[0] === 'Micah Parsons');
    if (k == null) bad.push('Nov 23 grid has no Cowboys x Played DL');
    else {
      const cells = [null, null];
      cells[k] = {p: mp, ok: false};
      const ds = {v: 5, grid: {cells, over: true}};
      if (daily.regradeDS(ds, day) !== 1 || !ds.grid.cells[k].ok) bad.push('Parsons not re-graded');
    }
    const n = PP.filter(p => p[2] === 'LB' && daily.critOk('p:DL', p)).length;
    return {pass: !bad.length, detail: bad.length ? bad.join('; ') : `${n} edge-rushing linebackers also fit DL (${daily.EDGE_SACKS}+ sacks a 17-game season, ${daily.EDGE_MIN}+ in all); Parsons re-graded`};
  });

  // Day 3 (Wed Sep 30) is the one v3 day: from day 4 (Thu Oct 1) on the file is v4 (checked below).
  check('Grid re-grading: Earl Campbell fits Titans x Texas (Nov 4), a wrong square that now fits turns right and its posted entry gains the points', () => {
    needDaily();
    const PZ = daily.PZ, PP = daily.PP, bad = [];
    const ec = PP.findIndex(p => p[0] === 'Earl Campbell' && p[4] === 1978);
    const day = daily.dayFor(38), sq = k => daily.gridSquare(k, day);
    if (ec < 0) bad.push('Earl Campbell missing');
    else {
      const k = [0, 1].find(i => sq(i) && /Texas/.test(daily.critLabel(sq(i).col)));
      if (k == null || daily.critLabel(sq(k).row) !== 'Titans') bad.push('Nov 4 grid is not Titans x Texas');
      else {
        if (!(daily.critOk(sq(k).row, PP[ec]) && daily.critOk(sq(k).col, PP[ec]))) bad.push('Earl Campbell does not fit');
        const ds = {v: 4, grid: {cells: k ? [null, {p: ec, ok: false}] : [{p: ec, ok: false}, null], over: true}};
        if (daily.regradeDS(ds, day) !== 1 || !ds.grid.cells[k].ok) bad.push('not re-graded');
        if (daily.regradeDS(ds, day) !== 0) bad.push('re-graded twice');
        // the test progress has one right square: an entry that already has one gains nothing
        if (daily.regradedEntry({v: 4, p: 400, c: 2, s: 1, g: 1, t: 1}, ds, day)) bad.push('entry changed with nothing new');
        const e2 = daily.regradedEntry({v: 4, p: 300, c: 2, s: 1, g: 0, t: 1}, ds, day);
        if (!e2 || e2.g !== 1 || e2.p !== 400 || e2.c !== 2 || e2.t !== 1) bad.push('entry not raised by one square');
        // a square whose answer still doesn't fit stays wrong
        const no = PP.findIndex(p => p[0] === 'Tom Brady');
        const ds2 = {v: 4, grid: {cells: [{p: no, ok: false}, {p: no, ok: false}], over: true}};
        if (daily.regradeDS(ds2, day)) bad.push('a wrong answer turned right');
      }
    }
    // the backfilled colleges (nflverse) kept every college already in the file
    const n = PP.filter(p => p[4] < 1985 && p[6]).length;
    if (n < 900) bad.push(`only ${n} pre-1985 players have a college`);
    return {pass: !bad.length, detail: bad.length ? bad.join('; ') : `Earl Campbell fits; ${n} pre-1985 players have a college; re-grading adds only`};
  });

  check('puzzles-v4.json: day 3 is v3 and well-formed', () => {
    needDaily();
    const PZ = daily.PZ, bad = [];
    let n3 = 0;
    PZ.days.forEach((d, i) => {
      if (i !== 2) { if (daily.dayVersion(d) === 3) bad.push(`day ${i + 1}: v3`); return; }
      const at = `day ${i + 1}: `;
      if (daily.dayVersion(d) !== 3) { bad.push(at + 'not v3'); return; }
      n3++;
      shortPartsBad(d, V4_TYPES).forEach(x => bad.push(at + x));
      if (daily.stepsFor(d).reduce((t, s) => t + s.max, 0) !== 1000 || daily.maxPts(d) !== 1000) bad.push(at + 'max');
    });
    return {pass: !bad.length && n3 === 1, detail: bad.length ? bad.slice(0, 6).join('; ') + (bad.length > 6 ? ` (+${bad.length - 6})` : '') : `day 3 (${daily.dayLabel(3)}) is v3, every square answerable`};
  });

  // ---------------------------------------------------------------------------
  // v4 days (three puzzles a day from Thu Oct 1 2026 = day 4: three of the five v3 puzzles by the rotation; 600
  // points). Crafted from the file's v3 day (all five parts) for each of the five rotation sets, and checked on the
  // file's v4 days; nothing is saved or emitted.
  const B4 = R3 || V3;
  let V4S = null, R4n = 0, R4 = null;
  try {
    if (!dailyErr && B4) {
      V4S = [0, 1, 2, 3, 4].map(k => craftV4Day(B4, v4Rotation(k)));
      R4n = daily.PZ.days.findIndex(d => daily.dayVersion(d) === 4) + 1;
      R4 = R4n ? daily.PZ.days[R4n - 1] : null;
    }
  } catch (_) { V4S = null; }
  const needV4 = () => { needV3(); if (!V4S) throw new Error('could not craft v4 days'); };
  const ids4 = d => daily.stepsFor(d).map(s => s.id).join();
  // A Name the play day's rounds: an offensive play then a defensive one, each with four different names of its own
  // family (run, pass or coverage) and the answer among them.
  const playRoundsOk = R => R.length === 2 && R.map(r => r.side).join() === 'off,def' && R.every(r => {
    const p = playByName(r.name);
    return p && p.side === r.side && Array.isArray(r.o) && r.o.length === 4 && new Set(r.o).size === 4 && r.o[r.a] === r.name
      && r.o.every(n => { const q = playByName(n); return q && q.cat === p.cat; });
  });
  const fails = log => log.map((x, i) => x ? null : i + 1).filter(Boolean);

  check('v4 days: dayVersion 4, steps and slugs from t in canonical order, v3 points and prompts, 600 max', () => {
    needV4();
    const W = V4S, V3S = daily.stepsFor(V3), P3 = daily.promptsFor(V3);
    const odd = craftV4Day(B4, ['grid', 'col', 'jr']);
    odd.t = ['grid', 'col', 'jr', 'col', 'xx'];
    const titans = D => [...daily.gridShape(D).rows, ...daily.gridShape(D).cols].some(c => daily.critKind(c) === 't' && /Titans/.test(daily.PZ.teams[+String(c).split(':')[1]] || ''));
    const log = [
      W.every(D => daily.dayVersion(D) === 4 && daily.isV4(D) && daily.isV3(D) && !daily.isV2(D)) && daily.dayVersion({v: 4}) === 4
        && !daily.isV4(V1) && !daily.isV4(V2) && !daily.isV4(V3) && !daily.isV4(null) && daily.dayVersion({v: 5}) === 5 && daily.dayVersion({v: 6}) === 1,
      W.map(ids4).join(' / ') === 'col,sil,who / sil,who,jr / who,jr,grid / col,jr,grid / col,sil,grid',
      W.map(D => daily.slugsFor(D).join()).join(' / ') === 'college,silhouette,mystery / silhouette,mystery,journey / mystery,journey,grid / college,journey,grid / college,silhouette,grid',
      // The v3 step objects themselves (labels, 200 each, results), 600 a day.
      W.every(D => daily.stepsFor(D).length === 3 && daily.stepsFor(D).every(s => V3S.includes(s) && s.max === 200)
        && daily.stepsFor(D).reduce((t, s) => t + s.max, 0) === 600 && daily.maxPts(D) === 600),
      daily.stepsFor(W[3]).map(s => s.label).join() === 'College,Journey,Grid' && daily.stepsFor(W[1]).map(s => s.label).join() === 'Silhouettes,Mystery player,Journey',
      // Canonical order whatever t lists; unknown ids and repeats ignored; memoized and frozen.
      ids4(odd) === 'col,jr,grid' && daily.slugsFor(odd).join() === 'college,journey,grid' && daily.stepsFor(odd) === daily.stepsFor(odd)
        && daily.slugsFor(odd) === daily.slugsFor(odd) && Object.isFrozen(daily.stepsFor(odd)) && Object.isFrozen(daily.slugsFor(odd)) && daily.maxPts(odd) === 600,
      // hasStep follows the day: v1 col/who/grid, v2/v3 all five, v4 its three.
      W.every(D => V4_TYPES.every(y => daily.hasStep(y, D) === D.t.includes(y)))
        && ['col', 'who', 'grid'].every(y => daily.hasStep(y, V1)) && !daily.hasStep('sil', V1) && !daily.hasStep('jr', V1)
        && V4_TYPES.every(y => daily.hasStep(y, V2) && daily.hasStep(y, V3)) && daily.hasStep('grid', null) && !daily.hasStep('sil', null),
      // v3 points and prompts; the grid line explains franchise history only with a Titans square (as on v3 days).
      W.every(D => daily.ptsTable(D) === daily.ptsTable(V3) && [1, 2, 3, 4, 5, 6, 7].map(n => daily.whoWorth(n, D)).join() === '200,170,140,110,80,50,20'),
      W.every(D => { const P = daily.promptsFor(D); return P === daily.promptsFor(D) && Object.isFrozen(P) && ['col', 'sil', 'who', 'jr'].every(k => P[k] === P3[k])
        && P.grid.startsWith('Name a player who fits the row and the column of each square. One guess per square, 100 points each.')
        && /Franchise history counts/.test(P.grid) === titans(D); }),
      // Grid shape: 1 x 2 when the day has the Grid, none otherwise.
      W.every(D => daily.gridShape(D).n === (D.t.includes('grid') ? 2 : 0) && daily.examplesFor(new Set(), D).length === daily.gridShape(D).n)
        && daily.gridShape(W[2]).rows.join() === B4.g[0] && daily.gridShape(W[2]).cols.join() === B4.g.slice(1).join(),
      // A scratch v4 day swaps STEPS / SLUGS / PTS / PROMPTS; the live bindings come back.
      daily.__dev.scratch(W[3], {}, () => daily.STEPS === daily.stepsFor(W[3]) && daily.SLUGS === daily.slugsFor(W[3]) && daily.maxPts() === 600
        && daily.PTS === daily.ptsTable(V3) && daily.PROMPTS === daily.promptsFor(W[3]) && daily.slug(1) === 'journey' && daily.stepOf('grid') === 2
        && daily.stepOf('mystery') === -1 && daily.slug(3) === null && daily.isV4()),
      daily.STEPS === daily.stepsFor(daily.DAY) && daily.SLUGS === daily.slugsFor(daily.DAY) && daily.PTS === daily.ptsTable(daily.DAY) && daily.PROMPTS === daily.promptsFor(daily.DAY),
      // A ?day= preview of a v4 day: today's bindings are that day's three steps.
      daily.dayVersion() !== 4 || (daily.STEPS.length === 3 && daily.maxPts() === 600 && daily.SLUGS.join() === daily.DAY.t.map((y, i) => daily.playsOn() && i === 2 ? 'plays' : ({col: 'college', sil: 'silhouette', who: 'mystery', jr: 'journey', grid: 'grid'})[y]).join())
    ];
    const bad = fails(log);
    return {pass: !bad.length, detail: bad.length ? 'failed steps ' + bad.join(', ') : `${log.length} steps ok; rotation sets ${W.map(ids4).join(' / ')}; today v${daily.dayVersion()}, ${daily.STEPS.length} steps, ${daily.maxPts()} max`};
  });

  check('v4 scoring: each rotation set played through on a scratch DS (v3 points, 600 max, other puzzles refuse)', () => {
    needV4();
    const PP = daily.PP, g = B4.g, ex = daily.examplesFor(new Set(), V4S[2]);
    const miss = PP.findIndex((p, i) => i !== ex[0] && daily.critOk(g[0], p) && !daily.critOk(g[2], p));
    const wrongW = B4.w === 1 ? 2 : 1, wrongJ = B4.j.p === 4 ? 5 : 4;
    const log = [], totals = [], results = [];
    if (!(ex[0] >= 0 && miss >= 0)) return {pass: false, detail: 'no grid answer to play with'};
    const before = {ds: JSON.stringify(daily.DS), day: daily.DAY};
    let events = 0;
    const off = daily.subscribe(t => { if (t === 'progress') events++; });
    try {
      V4S.forEach((D, k) => {
        daily.__dev.scratch(D, {}, ds => {
          const has = id => daily.hasStep(id);
          // The day's other puzzles refuse every action and change nothing.
          if (!has('col')) log.push(daily.colPick(0) === null && ds.col.a.length === 0);
          if (!has('sil')) log.push(daily.silPick(0, 0) === null && ds.sil.a.length === 0);
          if (!has('who')) log.push(daily.whoNextClue() === false && daily.whoGuess(wrongW) === null && daily.whoGuess(B4.w) === null && ds.who.clues === 1 && !ds.who.done);
          if (!has('jr')) log.push(daily.journeyGuess(B4.j.p) === null && !ds.jr.done && daily.journeyPath() === null && daily.journeyClues().length === 0 && daily.journeyHints().length === 0);
          if (!has('grid')) { daily.gridGiveUp(); log.push(daily.gridGuess(0, ex[0]) === null && !ds.grid.over && ds.grid.cells.length === 0); }
          // Play the day's three in order; firstOpen moves along, the day is done after the third.
          const play = {
            col: () => { const a = daily.colPick(String(D.c[0][2])), b = daily.colPick((D.c[1][2] + 1) % 4); return !!a && a.correct && !!b && !b.correct && daily.colPick(0) === null; },
            sil: () => { const a = daily.silPick(0, D.s[0].a), b = daily.silPick('1', String(D.s[1].a)); return !!a && a.correct && !!b && b.correct && daily.silPick(2, 0) === null; },
            who: () => daily.whoNextClue() && daily.whoGuess(wrongW) === 'wrong' && daily.whoGuess(D.w) === 'win' && ds.who.clues === 3,
            jr: () => daily.journeyGuess(wrongJ) === 'wrong' && daily.journeyHints().length === 1 && daily.journeyGuess(D.j.p) === 'win' && daily.jrGuessNo() === 2,
            grid: () => daily.gridGuess(0, ex[0]) === 'ok' && daily.gridGuess(1, ex[0]) === 'dup' && daily.gridGuess(1, miss) === 'no' && daily.gridDone()
          };
          log.push(daily.firstOpen() === 0 && !daily.anyStarted() && !daily.allDone());
          D.t.forEach((y, j) => {
            log.push(play[y]() && daily.STEPS[j].done() && daily.STEPS[j].pts() === V4_PTS[y] && (j === 2 ? daily.allDone() && daily.firstOpen() === 0 : daily.firstOpen() === j + 1 && !daily.allDone()));
          });
          totals.push(daily.totalPts());
          results.push(daily.STEPS.map(s => s.result()).join(' | '));
          log.push(daily.totalPts() === V4_TOTALS[k] && daily.totalPts(ds, D) === V4_TOTALS[k] && daily.totalPts(craftV4DS(D), D) === V4_TOTALS[k]);
        });
        // lockIn ends only the day's three; nothing else in the DS moves.
        daily.__dev.scratch(D, {}, ds => {
          daily.lockIn();
          const has = id => daily.hasStep(id);
          log.push(daily.allDone() && daily.totalPts() === 0
            && ds.col.a.join() === (has('col') ? '-1,-1' : '') && ds.sil.a.join() === (has('sil') ? '-1,-1' : '')
            && ds.who.done === has('who') && ds.jr.done === has('jr') && ds.grid.over === has('grid') && ds.grid.cells.length === (has('grid') ? 2 : 0));
        });
      });
    } finally { off(); }
    // A DS with all five puzzles perfect scores only the day's three: 600 (a perfect v4 day), graded out of 600.
    const pf = perfectV3DS(B4);
    log.push(V4S.every(D => daily.totalPts(Object.assign({}, pf, {v: 4}), D) === 600 && daily.allDone(pf, D)));
    log.push(daily.gradeFor(600, 600) === 'PERFECT DAY' && daily.gradeFor(510, 600) === 'ALL-PRO' && daily.gradeFor(509, 600) === 'PRO BOWL'
      && daily.gradeFor(440, 600) === 'PRO BOWL' && daily.gradeFor(270, 600) === 'STARTER' && daily.gradeFor(149, 600) === 'CUT DAY');
    const clean = JSON.stringify(daily.DS) === before.ds && daily.DAY === before.day && events === 0;
    const bad = fails(log);
    const wantR = ['1 of 2 | 2 of 2 | Clue 3 of 7', '2 of 2 | Clue 3 of 7 | Guess 2 of 3', 'Clue 3 of 7 | Guess 2 of 3 | 1 of 2', '1 of 2 | Guess 2 of 3 | 1 of 2', '1 of 2 | 2 of 2 | 1 of 2'];
    const pass = !bad.length && clean && totals.join() === V4_TOTALS.join() && results.join(';') === wantR.join(';');
    return {pass, detail: bad.length ? 'failed steps ' + bad.join(', ') : `${log.length} steps ok; totals ${totals.join(', ')} (expected ${V4_TOTALS.join(', ')}); "${results.join('" / "')}"; live DS and events untouched: ${clean}`};
  });

  check('v4 entries and board rows: only the day’s three steps; entryFor matches versions', () => {
    needV4();
    const want = ['{"v":4,"p":440,"c":1,"s":2,"w":3}', '{"v":4,"p":460,"s":2,"w":3,"j":2}', '{"v":4,"p":360,"w":3,"j":2,"g":1}',
      '{"v":4,"p":320,"c":1,"j":2,"g":1}', '{"v":4,"p":400,"c":1,"s":2,"g":1}'];
    const subs = ['College 1/2, faces 2/2, ID on clue 3', 'Faces 2/2, ID on clue 3, path on guess 2', 'ID on clue 3, path on guess 2, grid 1/2',
      'College 1/2, path on guess 2, grid 1/2', 'College 1/2, faces 2/2, grid 1/2'];
    const E = V4S.map(D => daily.boardEntry(craftV4DS(D), D));
    const e1 = {p: 620, g: 5, c: 3, w: 3}, e2 = {p: 1180, g: 6, c: 4, w: 2, j: 1, s: 3}, e3 = {v: 3, p: 740, c: 1, s: 2, w: 3, j: 1, g: 1};
    const pl = e => ({id: 'x', nick: 'X', days: {7: e}});
    const Ef = (e, day) => daily.entryFor(pl(e), 7, day);
    const log = [
      E.map(e => JSON.stringify(e)).join() === want.join(),
      E.every(e => daily.entryVersion(e) === 4) && daily.entryVersion(e3) === 3 && daily.entryVersion(e2) === 2 && daily.entryVersion(e1) === 1,
      // v4 days take only v4 entries; v2 and v3 days never take a v4 entry; v1 days take any entry (unchanged).
      V4S.every((D, k) => Ef(E[k], D) === E[k] && Ef(e1, D) === null && Ef(e2, D) === null && Ef(e3, D) === null),
      Ef(E[0], V2) === null && Ef(E[0], V3) === null && Ef(E[0], V1) === E[0],
      // Stumped / missed / nothing right: the first part is capitalized.
      JSON.stringify(daily.boardEntry(daily.__dev.freshDS({v: 4}, V4S[2]), V4S[2])) === '{"v":4,"p":0,"w":0,"j":0,"g":0}',
      JSON.stringify(daily.boardEntry(perfectV3DS(B4), V4S[0])) === '{"v":4,"p":600,"c":2,"s":2,"w":1}'
    ];
    // Board rows on each crafted day (passed as the day) and on the file's first v4 day (the default day).
    const rowsOn = (D, P, e) => {
      const players = [
        {id: 'v4-a', nick: 'Evan', days: {[P]: e}, total: e.p, played: 1, last: P},
        {id: 'v4-b', nick: 'Mason', days: {[P]: Object.assign({v: 4, p: 0}, ...D.t.map(y => ({[V4_FIELD[y]]: 0})))}, total: 0, played: 1, last: P},
        {id: 'v3-c', nick: 'Zed', days: {[P]: e3}, total: 740, played: 1, last: P},
        {id: 'v1-d', nick: 'Ann', days: {[P]: e1}, total: 620, played: 1, last: P}
      ];
      return {players, rows: daily.boardRows('today', players, P, D)};
    };
    const got = V4S.map((D, k) => rowsOn(D, 9, E[k]).rows.map(r => r.id + '|' + r.sub + '|' + r.rank).join(';'));
    // Mason's all-zero entry on each set (the first part capitalized: 'No ID' when the Mystery leads).
    const zeroWant = ['College 0/2, faces 0/2, no ID', 'Faces 0/2, no ID, no path', 'No ID, no path, grid 0/2', 'College 0/2, no path, grid 0/2', 'College 0/2, faces 0/2, grid 0/2'];
    log.push(got.every((s, k) => s === `v4-a|${subs[k]}|1;v4-b|${zeroWant[k]}|2`));
    let real = 'no v4 day in the file';
    if (R4) {
      const rel = daily.relOf(R4n), e = Object.assign(daily.boardEntry(craftV4DS(R4), R4), rel ? {r: rel} : null);
      const k = R4n - 4, {players} = rowsOn(R4, R4n, e);
      if (rel) players.forEach(p => { p.days[R4n].r = rel; }); // a re-released day takes only entries with its stamp
      const rows = daily.boardRows('today', players, R4n);
      real = rows.map(r => r.sub).join(' / ');
      log.push(R4n === 4 && k === 0 && rows.length === 2 && rows[0].sub === subs[0] && daily.social(players, R4n).played.length === 2
        && daily.entryFor(players[0], R4n) === e && daily.entryFor(players[2], R4n) === null);
    }
    const bad = fails(log);
    return {pass: !bad.length, detail: bad.length ? 'failed steps ' + bad.join(', ') + '; ' + got.join(' // ') : `${log.length} steps ok; entries ${E.map(e => JSON.stringify(e)).join(' ')}; day ${R4n}: ${real}`};
  });

  check('shareText() on v4 days: only the day’s three lines', () => {
    needV4(); needData();
    const L = data.DATA.league.name, date = shareDate().toLocaleDateString('en-US', {month: 'short', day: 'numeric'});
    const line = {col: `College ${G}${R}`, sil: `Faces ${G}${G}`, who: 'Mystery player: clue 3 of 7', jr: 'Journey: guess 2 of 3', grid: `Grid ${G}${R}`};
    const bad = [];
    V4S.forEach((D, k) => {
      const want = [`${L} daily, ${date}: ${V4_TOTALS[k]} pts`, ...D.t.map(y => line[y])].join('\n');
      const got = daily.shareText(craftV4DS(D), D);
      if (got !== want) bad.push(`set ${k}: ${JSON.stringify(got)}`);
      // All five puzzles done and perfect in the DS: still only the day's three lines, 600 points.
      const p = daily.shareText(Object.assign(perfectV3DS(B4), {v: 4}), D).split('\n');
      if (p.length !== 4 || p[0] !== `${L} daily, ${date}: 600 pts`) bad.push(`set ${k} perfect: ${p.join(' / ')}`);
      // Nothing done: the header alone.
      if (daily.shareText(daily.__dev.freshDS({v: 4}, D), D) !== `${L} daily, ${date}: 0 pts`) bad.push(`set ${k} empty`);
    });
    // Unfinished steps have no line; stumped / missed lines.
    const D2 = V4S[2], ds2 = daily.__dev.freshDS({v: 4}, D2);
    ds2.who = {g: [1, 2, 3, 4, 5, 6, 7], clues: 7, done: true, won: false}; ds2.jr = {g: [1, 2, 3], done: true, won: false}; ds2.grid.cells[0] = {p: 1, ok: true};
    const s2 = daily.shareText(ds2, D2);
    if (s2 !== [`${L} daily, ${date}: 100 pts`, 'Mystery player: stumped', 'Journey: missed'].join('\n')) bad.push('partial: ' + JSON.stringify(s2));
    ds2.grid.over = true;
    if (daily.shareText(ds2, D2) !== [`${L} daily, ${date}: 100 pts`, 'Mystery player: stumped', 'Journey: missed', `Grid ${G}${R}`].join('\n')) bad.push('given up');
    return {pass: !bad.length, detail: bad.length ? bad.slice(0, 4).join('; ') : JSON.stringify(daily.shareText(craftV4DS(V4S[0]), V4S[0]))};
  });

  check('v4 saved state: stamped v: 4, other stamps start over; the grid is sized to the day; pointsFor', () => {
    needV4();
    const F = daily.__dev.freshDS, Ld = daily.__dev.loadDS, c = k => ({p: k, ok: true}), col = ds => ds.col.a.join();
    const [A, , C] = V4S; // A: col, sil, who (no grid); C: who, jr, grid
    const log = [
      F({}, A).grid.cells.length === 0 && F({}, C).grid.cells.length === 2 && F({grid: {cells: Array(9).fill(c(1)), over: false}}, C).grid.cells.length === 2
        && F({grid: {cells: [c(1), c(2)], over: false}}, A).grid.cells.length === 0,
      // Every part exists whether the day plays it or not.
      ['grid', 'col', 'who', 'hl', 'sil', 'jr'].every(k => !!F({}, A)[k] && !!F({}, C)[k]),
      (() => { const d = Ld({v: 4, col: {a: [1]}}, A); return col(d) === '1' && d.v === 4; })(),
      (() => { const d = Ld({v: 3, col: {a: [1]}}, A); return col(d) === '' && d.v === 4; })(),
      (() => { const d = Ld({col: {a: [1]}}, A); return col(d) === '' && d.v === 4; })(),
      (() => { const d = Ld({v: 4, col: {a: [1]}}, V3); return col(d) === '' && d.v === 3; })(),
      (() => { const d = Ld({v: 4, col: {a: [1]}}, V2); return col(d) === '' && d.v === 2; })(),
      (() => { const d = Ld({v: 4, col: {a: [1]}}, V1); return col(d) === '1'; })()
    ];
    // pointsFor on the file's first v4 day: stamped progress counts, unstamped or v3-stamped progress scores 0.
    if (R4) {
      const copy = (ds, o) => Object.assign(JSON.parse(JSON.stringify(ds)), o);
      const rel = daily.relOf(R4n) ? {r: daily.relOf(R4n)} : {}; // a re-released day needs its release stamp too
      const craft = Object.assign(craftV4DS(R4), rel), pf = Object.assign(perfectV4DS(R4), rel);
      log.push(daily.pointsFor(copy(pf), R4n) === 600 && daily.pointsFor(copy(craft), R4n) === V4_TOTALS[(R4n - 4) % 5]
        && daily.pointsFor(copy(craft, {v: 3}), R4n) === 0 && daily.pointsFor(copy(pf, {v: undefined}), R4n) === 0);
    }
    const bad = fails(log);
    return {pass: !bad.length, detail: bad.length ? 'failed steps ' + bad.join(', ') : `${log.length} steps ok${R4 ? `; pointsFor on day ${R4n} (v4, ${ids4(R4)})` : '; no v4 day in the file'}`};
  });

  check('puzzles-v4.json: days 4 onward are v4, three puzzles by the rotation, well-formed', () => {
    needDaily();
    const PZ = daily.PZ, bad = [];
    let n4 = 0;
    const t0 = performance.now();
    PZ.days.forEach((d, i) => {
      if (i < 3) return;
      const at = `day ${i + 1}: `, r = v4Rotation(i - 3);
      if (daily.dayVersion(d) !== 4) { bad.push(at + 'not v4'); return; }
      n4++;
      // A day with its own Mystery player (wx: tools/puzzles/mystery.py) plays it in place of one of the rotation's
      // puzzles: the same three types in the same order, at most one of them swapped for 'who'.
      const swapOk = Array.isArray(d.t) && d.t.length === 3 && d.t.includes('who') && d.t.every((y, k) => y === r[k] || y === 'who')
        && d.t.filter((y, k) => y !== r[k]).length <= 1;
      if (d.wx && !swapOk) bad.push(at + `own Mystery player: types ${d.t} (want ${r}, one swapped for who)`);
      const t = d.wx && swapOk ? d.t : r;
      const keys = ['v', 't', ...['g', 'c', 's', 'w', 'j'].filter(f => t.some(y => V4_FIELD[y] === f)), ...(d.wx ? ['wx'] : [])];
      if (!Array.isArray(d.t) || d.t.join() !== t.join()) bad.push(at + `types ${d.t} (want ${t})`);
      if (Object.keys(d).join() !== keys.join()) bad.push(at + `keys ${Object.keys(d)} (want ${keys})`);
      // Name the play days (every other day from PLAY_FROM) play it in place of the last puzzle.
      const want = daily.playsOn(d) ? [...t.slice(0, -1), 'play'] : t;
      if (daily.playsOn(d) !== (i + 1 >= daily.PLAY_FROM && (i + 1 - daily.PLAY_FROM) % 2 === 0)) bad.push(at + 'play day');
      if (ids4(d) !== want.join() || daily.slugsFor(d).length !== 3 || daily.maxPts(d) !== 600) bad.push(at + 'steps');
      if (daily.playsOn(d) && !playRoundsOk(daily.playRounds(d))) bad.push(at + 'play rounds');
      shortPartsBad(d, t).forEach(x => bad.push(at + x));
    });
    // The rotation over the whole file: each type 3 days in every 5, never more than 2 days missed in a row, and every
    // 7 consecutive days have all five types (3 to 5 times each).
    const T = PZ.days.slice(3).map((d, i) => d.wx ? v4Rotation(i) : Array.isArray(d.t) ? d.t : []); // own-Mystery days: as planned
    let gap = 0, lo = 9, hi = 0;
    const run = Object.fromEntries(V4_TYPES.map(y => [y, 0]));
    T.forEach((t, i) => {
      for (const y of V4_TYPES) { run[y] = t.includes(y) ? 0 : run[y] + 1; gap = Math.max(gap, run[y]); }
      if (i + 5 <= T.length && V4_TYPES.some(y => T.slice(i, i + 5).filter(x => x.includes(y)).length !== 3)) bad.push(`days ${i + 4}-${i + 8}: not 3 of 5`);
      if (i + 7 <= T.length) for (const y of V4_TYPES) { const n = T.slice(i, i + 7).filter(x => x.includes(y)).length; lo = Math.min(lo, n); hi = Math.max(hi, n); }
    });
    if (gap > 2) bad.push(`a type misses ${gap} days in a row`);
    if (lo < 1) bad.push('a 7-day week misses a type');
    if (T.length < 30) bad.push(`only ${T.length} v4 days`);
    const oct1 = daily.dayLabel(4, {long: true}) === 'Thursday, October 1' && daily.PZ.start === '2026-09-28';
    if (!oct1) bad.push('day 4 is not Thu Oct 1');
    const ms = Math.round(performance.now() - t0);
    return {pass: !bad.length && n4 === PZ.days.length - 3, detail: bad.length ? bad.slice(0, 6).join('; ') + (bad.length > 6 ? ` (+${bad.length - 6})` : '')
      : `${n4} v4 days (days 4-${PZ.days.length}, from ${daily.dayLabel(4)}): ${[0, 1, 2, 3, 4].map(k => v4Rotation(k).join('+')).join(', ')}, repeating; each type 3 of every 5 days, at most ${gap} days missed in a row, ${lo}-${hi} times in every 7-day week; every square answerable (${ms} ms)`};
  });

  // No "See how you did" (Oct 2026): a puzzle's last player, face or play shows its verdict with no button; the run's
  // bottom bar is the next step and the score waits for the results. Each module is mounted off screen on a file day
  // with all three, on a scratch DS (nothing saved or emitted).
  check('Daily Puzzles: no "See how you did" step: "Next player", "Next face" and "Next play" after every round but the last; the last shows its verdict alone, finishes the puzzle and leaves the next step to the run\'s bottom bar', () => {
    needV4();
    const D = daily.PZ.days.find(d => daily.playsOn(d) && ['col', 'sil'].every(id => daily.stepsFor(d).some(st => st.id === id)));
    if (!D) return {pass: false, detail: 'no file day with College, Silhouettes and Name the play'};
    const api = {refreshChrome() {}, busy: () => () => {}, reveal() {}, focusNext() {}, screen: document.scrollingElement, ctx: {}};
    const MODS = [['col', college, '.cl-opt', '[data-cl-next]', () => daily.colPick(0)], ['sil', silhouette, '.sl-opt', '[data-sl-next]', () => daily.silPick(0, 0)],
      ['play', plays, '.lb-ch', '[data-pl-next]', () => daily.playPick(0, 0)]];
    const host = document.createElement('div');
    host.className = 'v-run';
    host.style.cssText = 'position:fixed;left:-9999px;top:0;width:390px';
    document.body.appendChild(host);
    const out = [], bad = [];
    try {
      MODS.forEach(([id, mod, opt, next, first]) => [false, true].forEach(last => daily.__dev.scratch(D, {}, () => {
        if (last) first();
        host.innerHTML = mod.render(api.ctx);
        const inst = mod.mount(host, api.ctx, api) || {};
        const stage = host.querySelector('[data-sl-stage]');
        if (stage) stage.classList.remove('is-loading');
        const b = host.querySelector(opt);
        if (b) b.click();
        const nb = host.querySelector(next), shown = !!nb && !nb.hidden;
        const vt = [...host.querySelectorAll('.cl-vt')].map(e => e.textContent).join('');
        const step = daily.STEPS.find(st => st.id === id);
        const ok = !!vt && shown === !last && step.done() === last && !('holdCta' in inst) && !/how you did/i.test(host.textContent)
          && !host.querySelector('[data-cl-recap], [data-sl-recap], [data-pl-recap]');
        out.push(`${id} ${last ? 'last' : 'first'}: "${vt}"${shown ? ' + next' : ''}`);
        if (!ok) bad.push(`${id} ${last ? 'last' : 'first'} (verdict "${vt}", next ${shown}, done ${step.done()})`);
        if (inst.unmount) inst.unmount();
      })));
    } finally { host.remove(); }
    return {pass: !bad.length && out.length === 6, detail: bad.length ? bad.join('; ') : out.join('; ')};
  });

  // Home's console dashboard (Dec 2 2026, Evan: "Console dashboard (PlayStation 5, Xbox, Netflix)"; it replaced the shelf
  // of game cases): rows of tiles, each game in exactly one status row (no hero since Dec 2 2026, Evan: "Remove the
  // suggested game at the top"); its boards read the board as this phone may see it (THE RULE, CLAUDE.md).
  check('Home dashboard: no hero ("Up next") and no Play on Home, rows of tiles (each row its own sideways scroll, not the tabs\'); every game this phone has but the Media Room (its own section\'s card) is in exactly one status row, each tile its own art (GAMES\' tile) and its own page; the record knows the same games; the season boards are there for every board game; nothing in it reads every board doc or asks who the owner is', async () => {
    const [{dashHTML}, home] = await Promise.all([import('../views/dashboard.js'), import('./home-record.js')]);
    const host = document.createElement('div');
    host.innerHTML = dashHTML();
    const visibleGames = gamesFor(), want = visibleGames.map(g => g.id);
    const hero = host.querySelectorAll('.dh-hero[data-dh-hero]'), heroId = hero.length === 1 ? hero[0].dataset.dhHero : '';
    const onePlay = !host.querySelector('[data-dh-play], .dh-amb'); // (no hero, no Play of its own, no wash of its art)
    const rows = [...host.querySelectorAll('.dh-row[data-row]')];
    const rails = [...host.querySelectorAll('.dh-rail')], swipe = rails.length > 0 && rails.every(r => r.hasAttribute('data-hscroll'));
    // each game once outside Favorites (pins repeat a game there), or it's the hero
    const tiles = [...host.querySelectorAll('.dh-tile[data-dh-game]')].filter(t => !t.closest('.dh-row[data-row="pins"]'));
    const ids = tiles.map(t => t.dataset.dhGame);
    const once = new Set(ids).size === ids.length && want.every(id => ids.includes(id) || id === 'media') && ids.every(id => want.includes(id));
    const art = tiles.every(t => (t.querySelector('.dh-art img') || {}).getAttribute?.('src') === (GAMES.find(g => g.id === t.dataset.dhGame) || {}).tile);
    const own = new Set(GAMES.map(g => g.tile)).size === GAMES.length && GAMES.every(g => /^img\/games\/tiles\/[a-z0-9]+-v\d+\.webp$/.test(g.tile) && /^img\/games\/tiles\/[a-z0-9]+-bg-v\d+\.webp$/.test(g.bg));
    const loads = await Promise.all(visibleGames.flatMap(g => [g.tile, g.bg]).map(f => fetch(new URL('../../' + f, import.meta.url)).then(r => r.ok && /image/.test(r.headers.get('content-type') || '')).catch(() => false)));
    const pages = visibleGames.map(g => gamePath(g.id)).join();
    const wantPages = visibleGames.map(g => (g.id === 'puzzles' ? '/puzzles/daily' : '/puzzles/' + g.id)).join();
    const record = home.IDS.join() === GAMES.map(g => g.id).join();
    // the code never reads every doc (LB.all) nor asks who the owner is, comments aside; the season boards are there
    const files = ['../views/games.js', '../views/dashboard.js', '../views/dash-model.js', '../views/dash-hub.js', './home-record.js'];
    const srcs = await Promise.all(files.map(f => fetch(new URL(f, import.meta.url)).then(r => r.text()).catch(() => '')));
    const code = t => t.split('\n').map(l => l.replace(/\/\/.*$/, '').replace(/\/\*.*?\*\//g, ''));
    const all = srcs.some(t => !t || code(t).some(l => /LB\.all\b/.test(l))), owner = srcs.some(t => code(t).some(l => /isOwner\(/.test(l)));
    const [dr, kk, rm] = await Promise.all(['./drill.js', './kick.js', './return.js'].map(f => import(f)));
    const season = /daily\.boardRows\('season'\)/.test(srcs[0]) && /boardRows\('all'\)/.test(srcs[0]) && [dr, kk, rm].every(m => typeof m.seasonRows === 'function');
    const pass = hero.length === 0 && onePlay && rows.length > 0 && swipe && once && art && own && loads.every(Boolean)
      && pages === wantPages && record && !all && !owner && season;
    return {pass, detail: `hero ${heroId || 'none'}${onePlay ? ', no Play' : ' (a Play or wash on Home)'}; ${rails.length} rows${swipe ? '' : ' (not their own scroll)'}; tiles ${ids.join()}${once ? '' : ' (not each game once)'}; tile art ${art}${own ? '' : ' (not each its own)'}, ${loads.filter(Boolean).length}/${loads.length} load; pages ${pages}; record ids ${record}; season boards ${season}; ${all ? 'reads LB.all' : 'no LB.all reads'}; ${owner ? 'asks isOwner' : 'no owner rule'}`};
  });

  check('The Lay live tracking reads the league\'s kinds of legs and scores them against a game (never another K. Williams\'s)', () => {
    const T = (abbr, short, name, score) => ({abbr, short, name, score});
    const g = {id: '1', state: 'post', final: true, period: 4, clock: '0:00', detail: 'Final', kickoff: new Date(), home: T('BUF', 'Bills', 'Buffalo Bills', 24), away: T('NE', 'Patriots', 'New England Patriots', 20), line: {fav: 'home', pts: 3.5}};
    const box = {players: [{key: 'james cook', name: 'James Cook', team: 'BUF', s: {rushYds: 61, rushTd: 1, rec: 2, recYds: 12, recTd: 0}}, {key: 'amon-ra st brown', name: 'Amon-Ra St. Brown', team: 'BUF', s: {rec: 7, recYds: 104}},
      {key: 'kyle williams', name: 'Kyle Williams', team: 'NE', s: {rec: 1, recYds: 9, recTd: 0}}]};
    const W = {games: [g], boxes: new Map([['1', box]])};
    const want = [['Bills -3.5', 'hit'], ['Patriots ML', 'miss'], ['Bills alt team total over 23.5', 'hit'], ['Patriots Bills Over 44.5', 'miss'],
      ['James Cook Anytime', 'hit'], ['James Cook 70+ Rush Yards', 'miss'], ['James Cook over 1.5 Rec', 'hit'], ['J Cook 60+ Yards', 'hit'], ['Buffalo spread', 'hit'], ['Parker Washington Over Rec', 'na'], ['James Cook Over Rush Yards', 'na'], ['Amon Ra St Brown 100+ Rec Yards', 'hit'], ['James Cookk Anytime TD', 'hit']];
    // Kyle Williams's game never settles Kyren Williams's TD (Oct 25 2026).
    want.push(['Kyren Williams Anytime TD', 'na']);
    const bad = want.filter(([t, st]) => laytrack.evaluate(t, W).st !== st).map(([t, st]) => `${t}: ${laytrack.evaluate(t, W).st} (want ${st})`);
    // The standard wording a leg saves as reads back as the same bet (and scores the same).
    want.forEach(([t, st]) => { const d = laytrack.describe(t, [g]); if (d && laytrack.evaluate(d, W).st !== st) bad.push(`${t} → ${d}: ${laytrack.evaluate(d, W).st}`); });
    if (laytrack.describe('Parker Washington Over Rec', [g]) !== 'Parker Washington Over Receptions' || !laytrack.needsLine('Parker Washington Over Rec')) bad.push('no-line wording');
    if (laytrack.describe('James Cook Anytime', [g]) !== 'James Cook Anytime TD Scorer' || laytrack.describe('Buffalo spread', [g]) !== 'Buffalo Bills -3.5') bad.push('wording');
    return {pass: !bad.length, detail: bad.length ? bad.join('; ') : `${want.length} legs scored right`};
  });

  check('Live Games (everyone\'s, Oct 25 2026): the ball\'s spot and the red zone from ESPN, every player\'s line, his PPR points and his league owner (Yahoo\'s rosters or the draft, then trades, pickups and drops in time order), and the Scores tab (#/live) opens on every phone', async () => {
    const [nfl, gd, app] = await Promise.all([import('./nfl.js'), import('./gameday.js'), import('../app.js')]);
    const bad = [];
    const H = {id: '12', abbr: 'KC'}, A = {id: '7', abbr: 'DEN'};
    const s = nfl.sitOf({possession: '12', down: 2, distance: 6, possessionText: 'DEN 14', shortDownDistanceText: '2nd & 6', isRedZone: true, homeTimeouts: 3, awayTimeouts: 1, lastPlay: {text: 'Mahomes pass to Kelce for 9', type: {text: 'Pass Reception'}}}, H, A);
    if (!s || s.poss !== 'home' || s.x !== 14 || s.toGo !== 14 || !s.rz || s.down !== 2 || s.dist !== 6 || s.to.away !== 1 || !/Kelce/.test(s.last)) bad.push('situation ' + JSON.stringify(s));
    const own = nfl.sitOf({possession: '7', possessionText: 'DEN 25'}, H, A);
    if (!own || own.x !== 25 || own.toGo !== 75 || own.rz) bad.push('own territory ' + JSON.stringify(own));
    const cat = (name, keys, rows) => ({name, keys, labels: [], athletes: rows.map(([id, nm, st]) => ({athlete: {id, displayName: nm}, stats: st}))});
    const box = gd.parseBox({boxscore: {players: [{team: {abbreviation: 'BUF'}, statistics: [
      cat('passing', ['completions/passingAttempts', 'passingYards', 'yardsPerPassAttempt', 'passingTouchdowns', 'interceptions'], [['1', 'Josh Allen', ['24/31', '288', '9.3', '3', '1']]]),
      cat('rushing', ['rushingAttempts', 'rushingYards', 'yardsPerRushAttempt', 'rushingTouchdowns', 'longRushing'], [['1', 'Josh Allen', ['6', '41', '6.8', '0', '12']], ['2', 'James Cook', ['15', '72', '4.8', '1', '20']]]),
      cat('receiving', ['receptions', 'receivingYards', 'yardsPerReception', 'receivingTouchdowns', 'longReception', 'receivingTargets'], [['2', 'James Cook', ['3', '18', '6.0', '0', '9', '4']]]),
      cat('fumbles', ['fumbles', 'fumblesLost', 'fumblesRecovered'], [['2', 'James Cook', ['1', '1', '0']]])]}]}});
    const P = Object.fromEntries(box.players.map(p => [p.name, p]));
    if (!P['Josh Allen'] || P['Josh Allen'].pts !== 26.62) bad.push('Allen ' + (P['Josh Allen'] && P['Josh Allen'].pts) + ' (want 26.62)');
    if (!P['James Cook'] || P['James Cook'].pts !== 16) bad.push('Cook ' + (P['James Cook'] && P['James Cook'].pts) + ' (want 16)');
    if (P['Josh Allen'] && gd.statLine(P['Josh Allen']) !== '24/31, 288 yds, 3 TD, 1 INT · 6 car, 41 yds') bad.push('line: ' + gd.statLine(P['Josh Allen']));
    if (P['James Cook'] && gd.posOf(P['James Cook'], new Map()) !== 'RB') bad.push('position from stats');
    // Owners: the season's draft, then its trades (a later trade wins); suffixes and punctuation don't matter.
    const owns = gd.ownersOf({drafts: [{year: 2026, picks: [{player: 'Luther Burden III', manager: 'john'}, {player: 'Drake Maye', manager: 'evan'}, {player: 'Old Guy', manager: 'ben'}]}, {year: 2025, picks: [{player: 'Drake Maye', manager: 'ben'}]}],
      trades: [{year: 2026, week: 5, sides: [{manager: 'mitch', got: ['Drake Maye']}]}, {year: 2026, week: 3, sides: [{manager: 'sayer', got: ['Drake Maye']}]}, {year: 2025, week: 9, sides: [{manager: 'jacob', got: ['Luther Burden III']}]}]}, 2026);
    const ow = n => gd.ownerOf(owns, {name: n});
    if (ow('Luther Burden') !== 'john' || ow('Drake Maye') !== 'mitch' || ow('Nobody Here') !== null) bad.push(`owners: Burden ${ow('Luther Burden')}, Maye ${ow('Drake Maye')} (want john, mitch)`);
    // Pickups and drops (Yahoo's League Transactions) play in time order with the trades: dropped, then claimed by another.
    const mv = gd.ownersOf({drafts: [{year: 2026, picks: [{player: 'Makai Lemon', manager: 'ben'}, {player: 'Jake Ferguson', manager: 'ben'}]}],
      trades: [{year: 2026, week: 5, date: 'Oct 8', sides: [{manager: 'john', got: ['Makai Lemon']}]}],
      pickups: [{year: 2026, week: 8, at: '2026-10-26T14:58', manager: 'corbin', player: 'Darius Cooper'}, {year: 2026, week: 8, at: '2026-10-25T08:20', manager: 'corbin', player: 'Makai Lemon'}],
      drops: [{year: 2026, week: 8, at: '2026-10-26T14:58', manager: 'corbin', player: 'Makai Lemon'}, {year: 2026, week: 7, at: '2026-10-21T05:24', manager: 'john', player: 'Makai Lemon'}, {year: 2026, week: 7, at: '2026-10-23T00:33', manager: 'ben', player: 'Jake Ferguson'}]}, 2026);
    const om = n => gd.ownerOf(mv, {name: n});
    if (om('Darius Cooper') !== 'corbin' || om('Makai Lemon') !== null || om('Jake Ferguson') !== null) bad.push(`moves: Cooper ${om('Darius Cooper')}, Lemon ${om('Makai Lemon')}, Ferguson ${om('Jake Ferguson')} (want corbin, none, none)`);
    // Yahoo's rosters (tools/yahoo sync), when the season has them, stand in for the draft and the moves before them;
    // moves after the rosters' time still count.
    const ro = gd.ownersOf({seasons: [{year: 2026, rosters: {at: '2026-10-28T13:00', teams: {mason: [['Makai Lemon', 'WR', 'NE', 'BN']], sayer: [['Jake Ferguson', 'TE', 'DAL', 'TE']]}}}],
      drafts: [{year: 2026, picks: [{player: 'Makai Lemon', manager: 'ben'}, {player: 'Drake Maye', manager: 'evan'}]}],
      trades: [{year: 2026, week: 8, date: 'Oct 28', at: '2026-10-28T18:00', sides: [{manager: 'john', got: ['Jake Ferguson']}, {manager: 'sayer', got: ['Bo Nix']}]}],
      pickups: [{year: 2026, week: 8, at: '2026-10-27T09:00', manager: 'corbin', player: 'Makai Lemon'}],
      drops: [{year: 2026, week: 8, at: '2026-10-28T19:00', manager: 'mason', player: 'Makai Lemon'}]}, 2026);
    const orr = n => gd.ownerOf(ro, {name: n});
    if (orr('Makai Lemon') !== null || orr('Jake Ferguson') !== 'john' || orr('Bo Nix') !== 'sayer' || orr('Drake Maye') !== null)
      bad.push(`rosters: Lemon ${orr('Makai Lemon')}, Ferguson ${orr('Jake Ferguson')}, Nix ${orr('Bo Nix')}, Maye ${orr('Drake Maye')} (want none, john, sayer, none)`);
    // The league file's own moves: claimed off waivers (Brenton Strange to Ben, Oct 23), dropped (the Jets by John, Oct 27).
    // Only while the moves are the ones entered by hand: once Yahoo's rosters sync, they say who has whom.
    const real = gd.ownersOf(data.DATA || {}, 2026), or = n => gd.ownerOf(real, {name: n});
    const synced = ((data.DATA && data.DATA.seasons) || []).some(s => s && s.year === 2026 && s.rosters);
    if (!synced && (data.DATA && data.DATA.pickups || []).length && (or('Brenton Strange') !== 'ben' || or('Alvin Kamara') !== 'mason' || or('Geno Smith') !== null)) bad.push(`league moves: Strange ${or('Brenton Strange')}, Kamara ${or('Alvin Kamara')}, Geno ${or('Geno Smith')} (want ben, mason, none)`);
    const r = app.parseRoute('/live'), old = app.parseRoute('/lay/live');
    if (!old || old.view !== r.view) bad.push('old #/lay/live link');
    if (!(r && r.view === 'live' && r.open === 'root' && r.tab === 'live')) bad.push('route ' + JSON.stringify(r && {view: r.view, open: r.open}));
    return {pass: !bad.length, detail: bad.length ? bad.join('; ') : `the ball at the ${s.spot} in the red zone; Allen ${P['Josh Allen'].pts}, Cook ${P['James Cook'].pts} PPR; #/live opens the Scores tab`};
  });

  check('Live league scores (everyone\'s, Oct 30 2026): Yahoo\'s starters (BN and IR sit; WAS is ESPN\'s WSH) scored from ESPN\'s box scores in the league\'s own scoring (kickers by the yard; defenses by sacks, takeaways, touchdowns, blocks, stops, tackles for loss, three-and-outs, points and yards allowed), Yahoo\'s own points once a player\'s game is over, two-point conversions, each player\'s game state, projected totals from Yahoo\'s, and each side\'s chance to win', async () => {
    const [gd, fl] = await Promise.all([import('./gameday.js'), import('./fantasy-live.js')]);
    const bad = [];
    const cat = (name, keys, rows) => ({name, keys, labels: [], athletes: rows.map(([id, nm, st]) => ({athlete: {id, displayName: nm}, stats: st}))});
    const snap = (down, distance, yardsToEndzone, type = 'Rush') => ({type: {text: type}, text: '', start: {down, distance, yardsToEndzone}});
    const box = gd.parseBox({
      boxscore: {players: [
        {team: {id: '2', abbreviation: 'BUF'}, statistics: [
          cat('passing', ['completions/passingAttempts', 'passingYards', 'passingTouchdowns', 'interceptions'], [['1', 'Josh Allen', ['20/30', '250', '2', '1']]]),
          cat('receiving', ['receptions', 'receivingYards', 'receivingTouchdowns', 'receivingTargets'], [['3', 'Khalil Shakir', ['5', '60', '1', '7']]]),
          cat('fumbles', ['fumbles', 'fumblesLost', 'fumblesRecovered'], [['3', 'Khalil Shakir', ['1', '1', '0']]]),
          cat('kicking', ['fieldGoalsMade/fieldGoalAttempts', 'fieldGoalPct', 'longFieldGoalMade', 'extraPointsMade/extraPointAttempts', 'totalKickingPoints'], [['4', 'Tyler Bass', ['3/4', '75.0', '52', '2/2', '13']]]),
          cat('defensive', ['totalTackles', 'soloTackles', 'sacks', 'tacklesForLoss'], [['5', 'Greg Rousseau', ['4', '3', '2', '3']], ['6', 'Ed Oliver', ['3', '2', '0.5', '1']]])]},
        {team: {id: '28', abbreviation: 'WSH'}, statistics: [
          cat('passing', ['completions/passingAttempts', 'passingYards', 'passingTouchdowns', 'interceptions'], [['7', 'Jayden Daniels', ['18/29', '201', '1', '2']]]),
          cat('rushing', ['rushingAttempts', 'rushingYards', 'rushingTouchdowns'], [['8', 'Brian Robinson Jr.', ['14', '61', '0']]]),
          cat('fumbles', ['fumbles', 'fumblesLost', 'fumblesRecovered'], [['8', 'Brian Robinson Jr.', ['1', '1', '0']]]),
          cat('defensive', ['totalTackles', 'soloTackles', 'sacks'], [['9', 'Bobby Wagner', ['8', '5', '1']]])]}],
        teams: [{team: {id: '2', abbreviation: 'BUF'}, statistics: [{name: 'totalYards', displayValue: '410'}, {name: 'fourthDownEff', displayValue: '1-1'}, {name: 'sacksYardsLost', displayValue: '1-6'}]},
          {team: {id: '28', abbreviation: 'WSH'}, statistics: [{name: 'totalYards', displayValue: '290'}, {name: 'fourthDownEff', displayValue: '1-3'}, {name: 'sacksYardsLost', displayValue: '3-20'}]}]},
      // Washington: a three-and-out (a yard of slack in ESPN's spots), a punt after a penalty's first down (none), a punt
      // after a first down (none), a blocked field goal, one a penalty wiped out, and a fumble through the end zone.
      drives: {previous: [
        {team: {id: '28', abbreviation: 'WSH'}, result: 'PUNT', plays: [snap(1, 10, 75), snap(2, 8, 74), snap(3, 8, 73), {id: 'p1', type: {text: 'Punt'}, text: 'T.Way punts 50 yards', start: {down: 4, distance: 8, yardsToEndzone: 27}}]},
        {team: {id: '28', abbreviation: 'WSH'}, result: 'PUNT', plays: [snap(1, 10, 75, 'Penalty'), snap(1, 10, 70), snap(2, 10, 70), snap(3, 10, 70)]},
        {team: {id: '28', abbreviation: 'WSH'}, result: 'PUNT', plays: [snap(1, 10, 75), snap(1, 10, 60), snap(2, 10, 60), snap(3, 10, 60)]},
        {team: {id: '28', abbreviation: 'WSH'}, result: 'BLOCKED FG', plays: [{id: 'b1', type: {text: 'Blocked Field Goal'}, text: 'J.Moody 43 yard field goal is BLOCKED (E.Oliver)'},
          {id: 'b0', type: {text: 'Penalty'}, text: 'J.Moody 48 yard field goal is BLOCKED (E.Oliver). PENALTY on BUF, Offside, 5 yards, enforced at BUF 30 - No Play.'}]}],
      current: {team: {id: '28', abbreviation: 'WSH'}, plays: [{id: 'b1', type: {text: 'Blocked Field Goal'}, text: 'J.Moody 43 yard field goal is BLOCKED (E.Oliver)'}]}},
      scoringPlays: [
        {type: {text: 'Field Goal Good'}, text: 'Tyler Bass 52 Yd Field Goal', team: {id: '2', abbreviation: 'BUF'}},
        {type: {text: 'Field Goal Good'}, text: 'Tyler Bass 41 Yd Field Goal', team: {abbreviation: 'BUF'}},
        {type: {text: 'Field Goal Good'}, text: 'Tyler Bass 23 Yd Field Goal', team: {abbreviation: 'BUF'}},
        {type: {text: 'Interception Return Touchdown'}, text: 'Taron Johnson 34 Yd Interception Return (Tyler Bass Kick)', team: {abbreviation: 'BUF'}},
        {type: {text: 'Passing Touchdown'}, text: 'Terry McLaurin 12 Yd pass from Jayden Daniels (Jayden Daniels Pass to Terry McLaurin for Two-Point Conversion)', team: {id: '28'}},
        {type: {text: 'Kickoff'}, scoringType: {name: 'touchdown'}, text: 'Cam Lewis 24 Yd Fumble Return (Tyler Bass Kick)', team: {abbreviation: 'BUF'}},
        {type: {text: 'Punt Return Touchdown'}, text: 'Khalil Shakir 67 Yd Punt Return (Tyler Bass Kick)', team: {abbreviation: 'BUF'}},
        {type: {text: 'Passing Touchdown'}, text: 'Khalil Shakir 5 Yd pass from Josh Allen PAT Attempt Blocked. Recovered by B.Wagner.', team: {abbreviation: 'BUF'}},
        {type: {text: 'Safety'}, text: 'Jayden Daniels sacked in end zone for a Safety', team: {abbreviation: 'BUF'}}]});
    const K = box.kickers.find(k => k.name === 'Tyler Bass'), D = box.defs.BUF, P = Object.fromEntries(box.players.map(p => [p.name, p]));
    if (!K || K.pts !== 13.6 || K.fg.join() !== '52,41,23') bad.push('kicker ' + JSON.stringify(K) + ' (want 116 yards and 2 XP: 13.6)');
    // 3 sacks (one no player was given), 2 INT, 1 FR, 2 TD, a return TD, a safety, a block, 2 stops, 4 TFL, a three-and-out,
    // 9 points and 290 yards allowed. Washington's allowed leave out what the Bills' defense scored.
    if (!D || [D.sacks, D.int, D.fr, D.td, D.retTd, D.sfty, D.blk, D.stops, D.tfl, D.outs, D.yds, D.own].join() !== '3,2,1,2,1,1,1,2,4,1,290,0' || box.defs.WSH.own !== 14) bad.push('defense ' + JSON.stringify(box.defs));
    const dPts = 3 + 6 + 2 + 12 + 8 + 4 + 3 + 2 + 2 + .5 - 1;
    if (gd.defPoints(D, 9) !== dPts) bad.push('defense points ' + gd.defPoints(D, 9) + ` (want ${dPts})`);
    if (gd.defPoints({}, 0) !== 0 || gd.defPoints({}, 35) !== -5 || gd.defPoints({}, 21) !== -3 || gd.defPoints({}, 20) !== -2 || gd.defPoints({own: 14}, 27) !== -1 || gd.defPoints({yds: 500}, 0) !== -5 || gd.defPoints({yds: 299}, 0) !== 0) bad.push('points and yards allowed tiers');
    if (!P['Jayden Daniels'] || P['Jayden Daniels'].s.two !== 1 || P['Jayden Daniels'].pts !== 12.04) bad.push('passer two-point ' + (P['Jayden Daniels'] && P['Jayden Daniels'].pts));
    if (!P['Terry McLaurin'] || P['Terry McLaurin'].pts !== 2 || P['Terry McLaurin'].team !== 'WSH') bad.push('catcher two-point ' + JSON.stringify(P['Terry McLaurin']));
    // Lineups: Yahoo's starters only, in order; Yahoo's WAS is ESPN's WSH.
    const league = {seasons: [{year: 2026, rosters: {at: '2026-10-30T12:00', week: 8, teams: {
      evan: [['Josh Allen', 'QB', 'BUF', 'QB'], ['Khalil Shakir', 'WR', 'BUF', 'WR'], ['Brian Robinson Jr.', 'RB', 'WAS', 'W/R/T'], ['Bench Guy', 'WR', 'BUF', 'BN'], ['Hurt Guy', 'RB', 'BUF', 'IR'], ['Tyler Bass', 'K', 'BUF', 'K'], ['Bills', 'DEF', 'BUF', 'DEF']],
      ben: [['Jayden Daniels', 'QB', 'WAS', 'QB'], ['Terry McLaurin', 'WR', 'WAS', 'WR'], ['Late Guy', 'RB', 'KC', 'RB'], ['Rested Guy', 'WR', 'NYJ', 'WR'], ['Commanders', 'DEF', 'WAS', 'DEF']]}}}]};
    const ups = fl.lineups(league, 2026, 8);
    if (!ups || ups.get('evan').map(p => p.slot).join() !== 'QB,WR,W/R/T,K,DEF' || ups.get('evan')[2].team !== 'WSH') bad.push('lineups ' + JSON.stringify(ups && ups.get('evan')));
    if (fl.lineups(league, 2026, 9) !== null) bad.push("another week's lineups were used");
    const team = (abbr, score) => ({abbr, score});
    const feed = {year: 2026, week: 8, boxes: new Map([['g1', box]]), games: [
      {id: 'g1', state: 'in', period: 3, clock: '4:12', detail: '4:12 - 3rd', home: team('BUF', 26), away: team('WSH', 9), kickoff: new Date()},
      {id: 'g2', state: 'pre', home: team('KC', null), away: team('LV', null), kickoff: new Date(Date.now() + 864e5)}]};
    const m = fl.matchup(feed, ups, 'evan', 'ben');
    const want = r2 => Math.round(r2 * 100) / 100;
    const ev = want(P['Josh Allen'].pts + P['Khalil Shakir'].pts + P['Brian Robinson Jr.'].pts + 13.6 + dPts);
    if (!m || m.a.pts !== ev) bad.push(`Evan's live score ${m && m.a.pts} (want ${ev})`);
    const st = m ? m.b.rows.map(r => r.state).join() : '';
    if (st !== 'in,in,pre,bye,in') bad.push('states ' + st + ' (want in,in,pre,bye,in)');
    if (!m || m.b.left !== 4 || m.b.on !== 3 || !m.started || m.over) bad.push(`left ${m && m.b.left}, on ${m && m.b.on}`);
    const dP = m && m.b.rows[4];
    if (!dP || dP.pts !== gd.defPoints(box.defs.WSH, 26) || !/12 pts, 410 yds allowed/.test(dP.line)) bad.push('Commanders defense ' + JSON.stringify(dP && {pts: dP.pts, line: dP.line}));
    // Projected totals: Yahoo's before kickoff (a bye takes no share), the score once every game is over, and in between
    // the score plus the share for the time left; none without Yahoo's projection.
    const gl = fl.gameLeft;
    if (gl({state: 'pre'}) !== 1 || gl({state: 'post'}) !== 0 || gl({state: 'in', detail: 'Halftime', period: 2}) !== .5
      || Math.abs(gl({state: 'in', period: 3, clock: '4:12'}) - .32) > 1e-9 || gl({state: 'in', period: 5, clock: '8:00'}) !== 0) bad.push('time left in a game');
    const when = st => Object.assign({}, feed, {games: feed.games.map(g => Object.assign({}, g, {state: st}))});
    const pre = fl.teamScore(when('pre'), ups.get('ben'), 120.5), post = fl.teamScore(when('post'), ups.get('ben'), 120.5);
    const live = fl.matchup(feed, ups, 'evan', 'ben', {a: 110, b: 120.5});
    if (!m || m.a.proj !== null) bad.push('a projection without Yahoo\'s');
    if (pre.proj !== 120.5) bad.push(`before kickoff ${pre.proj} (want Yahoo's 120.5)`);
    if (post.proj !== post.pts) bad.push(`all over ${post.proj} (want the score, ${post.pts})`);
    if (!live || !(live.b.proj > live.b.pts && live.b.proj < live.b.pts + 120.5) || !(live.a.proj > live.a.pts)) bad.push('live projections ' + JSON.stringify(live && [live.a.pts, live.a.proj, live.b.pts, live.b.proj]));
    // Each player's own projection (league.json seasons[].proj; Oct 31 2026, the owner: "The predictions in the app don't
    // match the yahoo app"): the shares of Yahoo's total go by them, as Yahoo's app counts its live projection (points
    // scored, plus the projections of the players yet to play); a bye takes none; another week's are not used.
    const pjLeague = {seasons: [{year: 2026, proj: {week: 8, at: '2026-11-01T17:00Z', src: 'Sleeper', teams: {
      ben: {'Jayden Daniels': 20, 'Terry McLaurin': 12, 'Late Guy': 15, 'Rested Guy': 10, 'Commanders': 5, 'Bad': 'x'}}}}]};
    const pps = fl.playerProj(pjLeague, 2026, 8);
    if (!pps || pps.get('ben').get('Late Guy') !== 15 || pps.get('ben').has('Bad') || fl.playerProj(pjLeague, 2026, 9) !== null) bad.push('player projections read ' + JSON.stringify(pps && [...pps.get('ben')]));
    const half = Object.assign({}, feed, {games: [Object.assign({}, feed.games[0], {state: 'post'}), feed.games[1]]});
    const yh = fl.matchup(half, ups, 'evan', 'ben', {a: 110, b: 104}, pps);
    if (!yh || yh.b.proj !== want(yh.b.pts + 104 * 15 / 52)) bad.push(`Yahoo's way: ${yh && yh.b.proj} (want ${yh && want(yh.b.pts + 30)})`);
    const yhPre = fl.matchup(when('pre'), ups, 'evan', 'ben', {a: 110, b: 104}, pps);
    if (!yhPre || yhPre.b.proj !== 104) bad.push(`before kickoff with player projections ${yhPre && yhPre.b.proj} (want 104)`);
    // Yahoo's own chance stands while nothing has scored since its sync: no game on, and the ones over were over by then.
    const t0 = feed.games[0].kickoff.getTime();
    if (fl.quietSince(live, t0 + 5 * 3600e3) || !fl.quietSince(yh, t0 + 5 * 3600e3) || fl.quietSince(yh, t0 + 3600e3) || !fl.quietSince(yhPre, 0)) bad.push('quiet since the sync');
    // Chance to win (Oct 31 2026): Yahoo's 49% for 42.20 of 127.52 against 0 of 128.85, even at a level projection, the
    // leader's once nothing's left, rising with a lead as time runs out; none without both projections.
    const wc = (pa, ja, pb, jb) => fl.winChance({a: {pts: pa, proj: ja}, b: {pts: pb, proj: jb}});
    const yw = Math.round(wc(42.2, 127.52, 0, 128.85) * 100);
    if (yw < 48 || yw > 50) bad.push(`Yahoo's 49% read ${yw}%`);
    if (Math.abs(wc(0, 120, 0, 120) - .5) > 1e-6 || wc(100, 100, 90, 90) !== 1 || wc(80, 80, 95, 95) !== 0) bad.push('level, or nothing left');
    if (!(wc(0, 130, 0, 120) > .5 && wc(0, 130, 0, 120) < wc(100, 130, 90, 120) && wc(100, 130, 90, 120) < .999)) bad.push('a lead late counts for more');
    if (wc(0, 120, 0, null) !== null || fl.winChance(null) !== null) bad.push('a chance without projections');
    // Yahoo's own points stand once a player's game is over, this week's only; the league's settings replace the built-in ones.
    const yl = JSON.parse(JSON.stringify(league));
    yl.seasons[0].points = {week: 8, teams: {evan: {'Josh Allen': 21.5, 'Bills': 0}}};
    const yu = fl.lineups(yl, 2026, 8), ya = fl.teamScore(when('post'), yu.get('evan')), yb = fl.teamScore(feed, yu.get('evan'));
    if (ya.rows[0].pts !== 21.5 || ya.rows[4].pts !== 0 || ya.rows[3].pts !== 13.6 || yb.pts !== ev) bad.push(`Yahoo's points: ${ya.rows.map(r => r.pts)} over, ${yb.pts} live (want ${ev})`);
    yl.seasons[0].points.week = 7;
    yl.seasons[0].scoring = {5: 6, 19: 3, 20: 3, 21: 3, 22: 4, 23: 5, 29: 1};
    const ys = fl.teamScore(when('post'), fl.lineups(yl, 2026, 8).get('evan'));
    if (ys.rows[0].pts !== 12 || ys.rows[3].pts !== 14 || ys.rows[4].pts !== 0) bad.push('another scoring: ' + ys.rows.map(r => r.pts));
    gd.useScoring(null);
    // The league file's own rosters, when they carry slots: nine starters a team.
    const real = fl.lineups(data.DATA || {}, 2026, null);
    if (real && [...real.values()].some(l => l.length < 8 || l.length > 10)) bad.push('league rosters: ' + [...real].map(([k, l]) => k + ' ' + l.length).join(', '));
    return {pass: !bad.length, detail: bad.length ? bad.join('; ') : `Evan ${m.a.pts} live (Bass ${K.pts}, Bills D ${gd.defPoints(D, 9)}), Ben ${m.b.pts} with ${m.b.left} left, projected ${live.b.proj} of Yahoo's 120.5, ${yh.b.proj} by the players' own, Yahoo's 49% read ${yw}%${real ? `; ${real.size} lineups in the league file` : ''}`};
  });

  check('Daily Games boards: each place on today\'s board of Daily Puzzles, 17-0 and the Drill shows what it pays in Keepfall\'s Ale ("+5K" on a case, "+5,000" up close; the owner\'s ask, Oct 25 2026), the pay Keepfall pays by', async () => {
    const F = await import('./realm.js'), bad = [];
    if (F.aleFor !== realmPay.aleFor || F.ALE_BY_PLACE !== realmPay.ALE_BY_PLACE || F.RANKED !== realmPay.RANKED) bad.push('Keepfall and the boards read different tables');
    const row = rank => ({rank, name: 'P' + rank, val: 'W 21–19'});
    const tag = (rank, ale) => { const m = /gm-r-ale[^>]*><i class="rl-coin"><\/i>([^<]+)</.exec(rowHTML(row(rank), {ale})); return m ? m[1] : ''; };
    const want = [[1, '+5K', '+5,000'], [2, '+4K', '+4,000'], [3, '+3.2K', '+3,200'], [6, '+1.7K', '+1,700'], [7, '+1.2K', '+1,200'], [12, '+1.2K', '+1,200']];
    want.forEach(([k, s, l]) => { if (tag(k, 'short') !== s || tag(k, true) !== l) bad.push(`${k}: ${tag(k, 'short')} / ${tag(k, true)} (want ${s} / ${l})`); });
    if (tag(1, false)) bad.push('a board that pays nothing shows Ale');
    if (!/pays 5,000 Ale/.test(rowHTML(row(1), {ale: 'short'}))) bad.push('not read out');
    return {pass: !bad.length, detail: bad.length ? bad.join('; ') : `1st ${tag(1, 'short')}, 3rd ${tag(3, 'short')}, 7th and lower ${tag(9, 'short')} (up close ${tag(1, true)})`};
  });

  check('The Lay\'s hit rate by bet type: every leg on file reads as a kind of bet (an anytime TD, a player prop, a spread, a moneyline, a total)', async () => {
    const L = await (await fetch(new URL('../../data/lay.json', import.meta.url).href)).json();
    const legs = (L.weeks || []).flatMap(w => w.legs || []), none = legs.filter(l => !laytrack.betKind(l.bet)).map(l => l.bet);
    const want = [['Bijan TD', 'td'], ['CMC anytime', 'td'], ['Josh Allen Anytime TD Scorer', 'td'], ['Jordan Love 2+ Pass TD', 'passTd'], ['DJ Moore 3+ Rec', 'rec'],
      ['Parker Washington Over 4 Receptions', 'rec'], ['Tucker Kraft 50+ Rec Yards', 'recYds'], ['Josh Allen 35+ Rush Yards', 'rushYds'], ['TJ Hockenson 25+ Yards', 'yds'],
      ['Bills -1.5', 'spread'], ['Tampa Bay spread', 'spread'], ['San Francisco 49ers +3.5', 'spread'], ['Bears ML', 'ml'], ['Buffalo Bills Moneyline', 'ml'],
      ['Ravens alt team total 23.5', 'teamTotal'], ['Cowboys alt team total under 20.5', 'teamTotal'], ['Lions Panthers Over 51.5', 'gameTotal']];
    const bad = want.filter(([t, k]) => laytrack.betKind(t) !== k).map(([t, k]) => `${t}: ${laytrack.betKind(t)} (want ${k})`);
    const kinds = {};
    legs.forEach(l => { const k = laytrack.betKind(l.bet); kinds[k] = (kinds[k] || 0) + 1; });
    return {pass: legs.length > 0 && !none.length && !bad.length, detail: none.length ? 'unread: ' + none.join('; ') : bad.length ? bad.join('; ') : `${legs.length} legs: ${Object.entries(kinds).map(([k, n]) => `${k} ${n}`).join(', ')}`};
  });

  check('Themes: only Prime Time (the default) and Old School Gridiron on offer, each with its colour block', () => {
    const T = window.GGTheme;
    if (!T) return {pass: false, detail: 'js/themes.js not loaded'};
    const rules = new Set();
    for (const sh of document.styleSheets) { let rs; try { rs = sh.cssRules; } catch (_) { continue; } for (const r of rs) { const m = /data-skin="([a-z]+)"\]$/.exec(r.selectorText || ''); if (m) rules.add(m[1]); } }
    const missing = T.list.filter(t => !rules.has(t.id)).map(t => t.id);
    const ids = T.list.map(t => t.id).join(',');
    const pass = ids === 'prime,oldschool' && !missing.length && T.list.some(t => t.id === T.get());
    return {pass, detail: missing.length ? 'no colours for ' + missing.join(', ') : `on offer: ${ids}; in use: ${T.get()}`};
  });

  check('The Lay leg box reads nicknames, short names and typos as the player, and autofills bets', async () => {
    await laytrack.loadPlayers();
    const want = [['CMC anytime td', 'Christian McCaffrey Anytime TD Scorer'], ['JSN 100+ rec yds', 'Jaxon Smith-Njigba 100+ Receiving Yards'],
      ['Sun God 6+ receptions', 'Amon-Ra St. Brown 6+ Receptions'], ['Kittle 5+ rec', 'George Kittle 5+ Receptions'],
      ['Christian McCafferey anytime td', 'Christian McCaffrey Anytime TD Scorer'], ['Joey B 2+ pass tds', 'Joe Burrow 2+ Passing TDs']];
    const bad = want.filter(([t, d]) => laytrack.describe(t, null) !== d).map(([t, d]) => `${t}: ${laytrack.describe(t, null)} (want ${d})`);
    if (laytrack.describe('Allen 250+ pass yds', null) != null) bad.push('"Allen" alone was read as one player');
    const s80 = laytrack.suggest('cmc 80', null).map(x => x.text);
    if (s80[0] !== 'Christian McCaffrey 80+ Rushing Yards') bad.push('autofill "cmc 80": ' + s80.join(' | '));
    const sc = laytrack.suggest('chris', null);
    if (!sc.length || sc[0].text !== 'Christian McCaffrey ' || sc.some(x => x.kind !== 'player')) bad.push('autofill "chris"');
    // every bet the autofill offers reads back as itself
    ['jsn', 'kelce over', 'bijan ', 'josh allen 2'].forEach(q => laytrack.suggest(q, null).filter(x => x.kind === 'bet').forEach(x => {
      if (laytrack.describe(x.text, null) !== x.text) bad.push(`"${x.text}" saves as ${laytrack.describe(x.text, null)}`);
    }));
    return {pass: !bad.length, detail: bad.length ? bad.slice(0, 5).join('; ') : `${want.length} legs read as the real names; autofill offers players, then bets that save as offered`};
  });

  check('puzzles-v4.json is puzzles-v3.json with days 4 onward cut to three puzzles (byte for byte)', async () => {
    needDaily();
    const get = async f => { const r = await fetch(new URL('../../data/' + f, import.meta.url).href, {cache: 'no-cache'}); if (!r.ok) throw new Error(f + ' HTTP ' + r.status); return r.text(); };
    const [t3, t4] = await Promise.all([get('puzzles-v3.json'), get('puzzles-v4.json')]);
    const p3 = JSON.parse(t3), p4 = JSON.parse(t4), bad = [];
    // The top level up to the days, and days 1-3 (v1, v2, v3), are the same bytes.
    const prefix = JSON.stringify(Object.assign({}, p3, {days: []})).slice(0, -2);
    const head = prefix + p3.days.slice(0, 3).map(d => JSON.stringify(d)).join(',') + ',';
    if (JSON.stringify(p3) !== t3 || JSON.stringify(p4) !== t4) bad.push('not canonical JSON');
    // Players outside the NFL data (a day's own Mystery player, tools/puzzles/mystery.py: draft 'X') are appended to P
    // with an N row: the rest of the file is compared without them.
    const n3 = p3.P.length, extra = p4.P.slice(n3);
    if (extra.some(p => !Array.isArray(p) || p[3] !== 'X')) bad.push('P grew by more than own Mystery players');
    const t4core = JSON.stringify(Object.assign({}, p4, {P: p4.P.slice(0, n3), N: Object.fromEntries(Object.entries(p4.N).filter(([k]) => +k < n3))}));
    if (!t3.startsWith(head) || !t4core.startsWith(head)) bad.push('the top level or days 1-3 differ');
    if (Object.keys(p3).join() !== Object.keys(p4).join() || p3.days.length !== p4.days.length) bad.push('keys or day count differ');
    // Each v4 day is the v3 day at the same index with only its three puzzles' fields: putting the rest back gives the v3 day.
    // A day with its own Mystery player compares without its w (an appended player) and wx.
    for (let i = 3; i < p3.days.length; i++) {
      const d3 = p3.days[i], d4 = p4.days[i], back = {v: 3}, own = !!d4.wx;
      for (const f of ['g', 'c', 's', 'w', 'j', 'h']) back[f] = f in d4 && !(own && f === 'w') ? d4[f] : d3[f];
      const ownBad = own && !(p4.P[d4.w] && p4.P[d4.w][3] === 'X');
      if (ownBad || JSON.stringify(back) !== JSON.stringify(d3) || Object.keys(d4).some(f => !['v', 't', 'g', 'c', 's', 'w', 'j', ...(own ? ['wx'] : [])].includes(f))) { bad.push(`day ${i + 1}`); if (bad.length > 5) break; }
    }
    // The app plays this file (daily.js loads data/puzzles-v4.json).
    const live = JSON.stringify(daily.PZ) === t4;
    if (!live) bad.push('daily.PZ is not data/puzzles-v4.json');
    const kb = t => Math.round(new TextEncoder().encode(t).length / 1024).toLocaleString('en-US') + ' KB';
    return {pass: !bad.length, detail: bad.length ? bad.join('; ') : `${p4.days.length} days, ${kb(t4)} (v3 ${kb(t3)}); top level and days 1-3 identical, days 4-${p4.days.length} are the v3 days' own fields`};
  });

  // ---------------------------------------------------------------------------
  // fire.js and week.js (Matchup of the Week votes). Pure functions on crafted docs: nothing is read from or
  // written to Firestore or the local stand-in. The NFL pick'em has its own checks (checks-pickem.js, below).

  check('fire.js: one shared Firebase app; the dev write guard is unchanged', async () => {
    const same = fire.isDevHost === daily.isDevHost && daily.__dev.devDayFrom === fire.devDayFrom && daily.DEV_DAY === fire.DEV_DAY;
    const guard = fire.canWrite() === !daily.DEV_NO_POST && week.__dev.standIn() === !fire.canWrite();
    const st = ['idle', 'loading', 'ready', 'off'].includes(fire.status);
    let apps = 'not started';
    if (fire.status === 'loading' || fire.status === 'ready') {
      const p = fire.getFire();
      if (p !== fire.getFire()) return {pass: false, detail: 'getFire() made a second promise'};
      const F = await p;
      const {getApps} = await import('https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js');
      apps = getApps().length === 1 && getApps()[0] === F.app && F.uid === fire.uid && (!daily.LB.uid || daily.LB.uid === F.uid) ? 'one app' : `apps ${getApps().length}`;
    }
    const pass = same && guard && st && (apps === 'one app' || apps === 'not started' || fire.status === 'off');
    return {pass, detail: `status ${fire.status}, ${apps}, canWrite ${fire.canWrite()}, DEV_NO_POST ${daily.DEV_NO_POST}, stand-in ${week.__dev.standIn()}`};
  });

  check('weekKey(), parseKey() and game keys', () => {
    const k = week.weekKey(2026, 4), p = week.parseKey(k);
    const pass = k === '2026-w4' && week.weekKey(2027, 12) === '2027-w12' && p && p.year === 2026 && p.week === 4
      && week.parseKey('2026-w0') === null && week.parseKey('2026-w123') === null && week.parseKey('w4') === null && week.parseKey(null) === null
      && week.gameKey('jaymin', 'jayton') === 'jaymin|jayton' && week.samePair('a|b', 'b|a') && !week.samePair('a|b', 'a|c') && !week.samePair('a|a', 'a|a') && !week.samePair('a', 'a');
    return {pass, detail: `${k} -> ${JSON.stringify(p)}`};
  });

  check('lockTime(): Thursday 8:15 PM Eastern (EDT, then EST after Nov 1 2026); Thanksgiving 12:30 PM', () => {
    const iso = (y, w) => week.lockTime(y, w).toISOString();
    const want = {'2026/1': '2026-09-11T00:15:00.000Z', '2026/4': '2026-10-02T00:15:00.000Z', '2026/8': '2026-10-30T00:15:00.000Z',
      '2026/9': '2026-11-06T01:15:00.000Z', '2026/10': '2026-11-13T01:15:00.000Z', '2027/1': '2027-09-10T00:15:00.000Z',
      '2026/11': '2026-11-20T01:15:00.000Z', '2026/12': '2026-11-26T17:30:00.000Z', '2026/13': '2026-12-04T01:15:00.000Z', '2027/12': '2027-11-25T17:30:00.000Z'};
    const bad = Object.keys(want).filter(k => { const [y, w] = k.split('/').map(Number); return iso(y, w) !== want[k]; });
    const lock4 = Date.parse('2026-10-02T00:15:00Z');
    const edge = !week.isLocked(2026, 4, lock4 - 1) && week.isLocked(2026, 4, lock4) && week.isLocked(2026, 4, new Date(lock4 + 1));
    // Fallback kickoff: the Thursday after the first Monday of September (2026 agrees with the table).
    const fb = week.KICKOFF[2026] === '2026-09-10' && week.kickoff(2027) === '2027-09-09' && week.kickoff(2028) === '2028-09-07' && week.kickoff(2031) === '2031-09-04';
    const near = week.lockText(2026, 4, lock4 - 2 * 864e5), far = week.lockText(2026, 4, lock4 - 10 * 864e5);
    const text = /^(Sun|Mon|Tue|Wed|Thu|Fri|Sat) \d{1,2}:\d{2} (AM|PM)$/.test(near) && /^(Sun|Mon|Tue|Wed|Thu|Fri|Sat), (Sep|Oct) \d{1,2}, \d{1,2}:\d{2} (AM|PM)$/.test(far);
    return {pass: !bad.length && edge && fb && text, detail: `${bad.length ? 'wrong: ' + bad.join(', ') + '; ' : ''}wk 4 ${iso(2026, 4)}, wk 10 ${iso(2026, 10)}; "${near}" / "${far}" local`};
  });

  // Three of the week-4 games, keys in schedule order.
  const G3 = [{a: 'evan', b: 'mitch'}, {a: 'john', b: 'sayer'}, {a: 'jaymin', b: 'jayton'}].map(g => Object.assign(g, {key: g.a + '|' + g.b}));

  check('tallyVotes() and leader(): counts, reversed keys, my vote, tie broken by hype order', () => {
    const docs = [
      {uid: 'u2', pick: 'mitch|evan', me: 'mason', nick: 'Mason', at: 2000},  // reversed key counts for evan|mitch
      {uid: 'u1', pick: 'evan|mitch', me: 'evan', nick: 'Evan', at: 1000},
      {uid: 'u3', pick: 'john|sayer', me: null, nick: 'Someone', at: {seconds: 3, nanoseconds: 0}},
      {uid: 'u4', pick: 'john|sayer', me: 'constructor', nick: 'X', at: 4000}, // unknown manager id -> me null
      {uid: 'u5', pick: 'ben|dresden', nick: 'Y', at: 5000},                    // not a game this week: dropped
      {uid: 'u6', pick: 5, nick: 'Z', at: 6000},                                // not a string: dropped
      {uid: 'u7', pick: 'jaymin|jayton', nick: 'W', at: 7000}
    ];
    const t = week.tallyVotes(docs, G3, 'u3');
    const tally = JSON.stringify(t.tally);
    const order = t.votes.map(v => v.uid).join();
    const L = week.leader;
    const lead = [
      L(t.tally, ['jaymin|jayton', 'john|sayer', 'evan|mitch']) === 'john|sayer',
      L(t.tally, ['mitch|evan', 'john|sayer']) === 'evan|mitch',                 // ranking keys in either order
      L(t.tally, [{a: 'sayer', b: 'john'}, {a: 'evan', b: 'mitch'}]) === 'john|sayer', // motw candidates
      L(t.tally, {list: [{a: 'evan', b: 'mitch'}]}) === 'evan|mitch',            // motw.candidates() result
      L({'evan|mitch': 1, 'john|sayer': 3, 'jaymin|jayton': 3}, ['jaymin|jayton']) === 'jaymin|jayton',
      L({'evan|mitch': 0, 'john|sayer': 0}, []) === null && L({}, []) === null,
      L({'evan|mitch': 2, 'john|sayer': 1}, []) === 'evan|mitch'
    ];
    const pass = tally === '{"evan|mitch":2,"john|sayer":2,"jaymin|jayton":1}' && t.total === 5 && order === 'u1,u2,u3,u4,u7'
      && t.mine && t.mine.pick === 'john|sayer' && t.mine.at === 3000 && t.votes[3].me === null && t.votes[0].me === 'evan'
      && week.tallyVotes(docs, G3, 'nobody').mine === null && lead.every(Boolean);
    return {pass, detail: `tally ${tally}, order ${order}, leader checks ${lead.map(x => x ? 'ok' : 'x').join(' ')}`};
  });

  check('tallyVotes(): server time after kickoff never counts; a manager on two phones counts once', () => {
    const lock = 10000;
    const votes = [
      {uid: 'a1', pick: 'evan|mitch', me: 'evan', nick: 'Evan', at: 1000},     // Evan, Safari
      {uid: 'a2', pick: 'john|sayer', me: 'evan', nick: 'Evan', at: 2000},     // Evan, home-screen app (latest wins)
      {uid: 'b1', pick: 'john|sayer', me: null, nick: 'Fan', at: 3000},
      {uid: 'c1', pick: 'evan|mitch', me: 'mason', nick: 'Mason', at: 10000},  // exactly at kickoff: too late
      {uid: 'd1', pick: 'evan|mitch', me: 'jacob', nick: 'Jacob', at: 99999},  // wrong clock, days later
      {uid: 'e1', pick: 'evan|mitch', me: 'ben', nick: 'Ben'}                  // no server time
    ];
    const t = week.tallyVotes(votes, G3, 'a1', {lock, me: 'evan'});
    const v = JSON.stringify(t.tally) === '{"evan|mitch":0,"john|sayer":2,"jaymin|jayton":0}' && t.total === 2
      && t.mine && t.mine.uid === 'a2' && week.tallyVotes(votes, G3, 'zz', {lock}).mine === null;
    // Without a lock (crafted docs) nothing is filtered by time.
    const open = week.tallyVotes(votes, G3, 'a1').total === 5;
    return {pass: v && open, detail: `votes ${JSON.stringify(t.tally)} (mine ${t.mine && t.mine.uid}), no lock ${week.tallyVotes(votes, G3, 'a1').total}`};
  });

  // Played, untied games of a 2026 week.
  const playedIn = w => data.GAMES.filter(g => g.year === 2026 && g.week === w && !g.tie);

  check('current(): the week from motw.upcoming(); hype replay equals motw.candidates()', () => {
    needData();
    const up = motw.upcoming(), cur = week.current();
    if (!up) return {pass: cur === null, detail: 'no upcoming week'};
    const lock = week.lockTime(up.year, up.week);
    const shape = cur && cur.year === up.year && cur.week === up.week && cur.key === week.weekKey(up.year, up.week) && cur.played === up.played
      && cur.games.map(g => g.key).join() === up.games.map(g => g.a + '|' + g.b).join() && cur.games.every(g => g.key === g.a + '|' + g.b)
      && cur.lock.getTime() === lock.getTime() && cur.locked === week.isLocked(up.year, up.week)
      && week.current(lock.getTime() - 1).locked === false && week.current(lock.getTime()).locked === true;
    const c = motw.candidates('overall');
    const rep = week.hypeReplay(cur.year, cur.week);
    const same = c.list.length === rep.length && c.list.every((x, i) => x.a + '|' + x.b === rep[i].key && x.scores.overall === rep[i].overall);
    const rank = week.ranking(cur.year, cur.week).join() === rep.map(x => x.key).join();
    // A played week replays from the games before it (2026 week 3: six games, standings after week 2).
    const past = week.hypeReplay(2026, 3);
    const pass = shape && same && rank && past.length === 6 && past.every(x => isFinite(x.overall));
    return {pass, detail: `${cur.key}, ${cur.games.length} games, locks ${lock.toISOString()} (${cur.locked ? 'locked' : 'open'}); replay ${same ? 'matches' : 'differs from'} motw: ${rep.map(x => x.key + ' ' + x.overall.toFixed(1)).join(', ')}`};
  });

  check('records() and resultOf(): Matchup of the Week results', () => {
    needData();
    const g = playedIn(3);
    const k0 = g[0].b + '|' + g[0].a;                  // reversed: the result follows the key's order
    const r = week.resultOf(2026, 3, k0);
    const res = r && r.a === g[0].b && r.b === g[0].a && r.sa === g[0].sb && r.sb === g[0].sa && r.winner === g[0].win
      && week.resultOf(2026, 30, k0) === null && week.resultOf(2026, 3, 'bad') === null;
    const hist = [
      {a: g[0].a, b: g[0].b, result: week.resultOf(2026, 3, g[0].a + '|' + g[0].b)},
      {a: 'x1', b: 'x2', result: {a: 'x1', b: 'x2', sa: 100, sb: 100, winner: null}},
      {a: g[1].a, b: g[1].b, result: null}
    ];
    const rec = week.records(hist);
    const w = rec[g[0].win], l = rec[g[0].lose];
    const pass = res && w.w === 1 && w.n >= 1 && l.l === 1 && rec.x1.t === 1 && rec.x2.t === 1 && rec[g[1].a].n === 1 && rec[g[1].a].w === 0;
    return {pass, detail: `${k0}: ${r && r.sa}-${r && r.sb}, winner ${r && r.winner}`};
  });

  // ---------------------------------------------------------------------------
  // Stats checks (js/core/checks-stats.js, owned by the stats module). Guarded: a missing or broken module
  // shows up as one failing row instead of stopping the other checks.
  let statsMod = null, statsErr = null;
  try { statsMod = await import('./checks-stats.js'); } catch (e) { statsErr = e; }
  if (statsMod && typeof statsMod.statsChecks === 'function') {
    try { await statsMod.statsChecks(check); } catch (e) { check('Stats checks (checks-stats.js)', () => { throw e; }); }
  } else {
    check('Stats checks (checks-stats.js) loaded', () => ({pass: false, detail: statsErr ? 'did not load: ' + (statsErr.message || statsErr) : 'no statsChecks export'}));
  }

  // NFL pick'em checks (js/core/checks-pickem.js, owned by the pick'em core: ESPN parsing, week selection, locks,
  // late picks, the reveal rule, grading and standings). Guarded the same way.
  let pickemMod = null, pickemErr = null;
  try { pickemMod = await import('./checks-pickem.js'); } catch (e) { pickemErr = e; }
  if (pickemMod && typeof pickemMod.pickemChecks === 'function') {
    try { await pickemMod.pickemChecks(check); } catch (e) { check("Pick'em checks (checks-pickem.js)", () => { throw e; }); }
  } else {
    check("Pick'em checks (checks-pickem.js) loaded", () => ({pass: false, detail: pickemErr ? 'did not load: ' + (pickemErr.message || pickemErr) : 'no pickemChecks export'}));
  }

  // Press Room checks (js/core/checks-press.js, owned by the Press Room core: YouTube links, the seeded archive,
  // contexts, the post sheet's weeks, stand-in writes, the rules block). Guarded the same way.
  let pressMod = null, pressErr = null;
  try { pressMod = await import('./checks-press.js'); } catch (e) { pressErr = e; }
  if (pressMod && typeof pressMod.pressChecks === 'function') {
    try { await pressMod.pressChecks(check); } catch (e) { check('Press Room checks (checks-press.js)', () => { throw e; }); }
  } else {
    check('Press Room checks (checks-press.js) loaded', () => ({pass: false, detail: pressErr ? 'did not load: ' + (pressErr.message || pressErr) : 'no pressChecks export'}));
  }

  // 17-0 checks (js/core/checks-seventeen.js, owned by 17-0: the boards, the season rules, the perfect lineup).
  // Guarded the same way.
  let svMod = null, svErr = null;
  try { svMod = await import('./checks-seventeen.js'); } catch (e) { svErr = e; }
  if (svMod && typeof svMod.seventeenChecks === 'function') {
    try { await svMod.seventeenChecks(check); } catch (e) { check('17-0 checks (checks-seventeen.js)', () => { throw e; }); }
  } else {
    check('17-0 checks (checks-seventeen.js) loaded', () => ({pass: false, detail: svErr ? 'did not load: ' + (svErr.message || svErr) : 'no seventeenChecks export'}));
  }

  // Two-Minute Drill checks (js/core/checks-drill.js, owned by Drill: the teams, the days, the engine's rules, the
  // scoreboard). Guarded the same way.
  let drMod = null, drErr = null;
  try { drMod = await import('./checks-drill.js'); } catch (e) { drErr = e; }
  if (drMod && typeof drMod.drillChecks === 'function') {
    try { await drMod.drillChecks(check); } catch (e) { check('Drill checks (checks-drill.js)', () => { throw e; }); }
  } else {
    check('Drill checks (checks-drill.js) loaded', () => ({pass: false, detail: drErr ? 'did not load: ' + (drErr.message || drErr) : 'no drillChecks export'}));
  }

  // Kick It checks (js/core/checks-kick.js, owned by KICK: the day's kicks, the kick and the wind, the flick, the
  // scoreboard and the league's rule). Guarded the same way.
  let kkMod = null, kkErr = null;
  try { kkMod = await import('./checks-kick.js'); } catch (e) { kkErr = e; }
  if (kkMod && typeof kkMod.kickChecks === 'function') {
    try { await kkMod.kickChecks(check); } catch (e) { check('Kick It checks (checks-kick.js)', () => { throw e; }); }
  } else {
    check('Kick It checks (checks-kick.js) loaded', () => ({pass: false, detail: kkErr ? 'did not load: ' + (kkErr.message || kkErr) : 'no kickChecks export'}));
  }

  // Return Man checks (js/core/checks-return.js, owned by RETURN: the day's courses, the moves, a day's numbers, the
  // scoreboard and the league's rule). Guarded the same way.
  let rmMod = null, rmErr = null;
  try { rmMod = await import('./checks-return.js'); } catch (e) { rmErr = e; }
  if (rmMod && typeof rmMod.returnChecks === 'function') {
    try { await rmMod.returnChecks(check); } catch (e) { check('Return Man checks (checks-return.js)', () => { throw e; }); }
  } else {
    check('Return Man checks (checks-return.js) loaded', () => ({pass: false, detail: rmErr ? 'did not load: ' + (rmErr.message || rmErr) : 'no returnChecks export'}));
  }

  // League pick'em and Survivor checks (js/core/checks-lpick.js, owned by PICKEM: the League week and its lock, picks
  // across phones, grading, Survivor's pool and its refusals, the Pick'em switch, the league's rule). Guarded the same way.
  let lpMod = null, lpErr = null;
  try { lpMod = await import('./checks-lpick.js'); } catch (e) { lpErr = e; }
  if (lpMod && typeof lpMod.lpickChecks === 'function') {
    try { await lpMod.lpickChecks(check); } catch (e) { check('League pick\'em and Survivor checks (checks-lpick.js)', () => { throw e; }); }
  } else {
    check('League pick\'em and Survivor checks (checks-lpick.js) loaded', () => ({pass: false, detail: lpErr ? 'did not load: ' + (lpErr.message || lpErr) : 'no lpickChecks export'}));
  }

  // The Keep's checks (js/core/checks-realm.js: the owner's alone, what the games pay, storage, builders, training, attacks,
  // the computer's raids on the realm, the old Franchise's realms taken up, the words on screen). Guarded the same way.
  let rlMod = null, rlErr = null;
  try { rlMod = await import('./checks-realm.js'); } catch (e) { rlErr = e; }
  if (rlMod && typeof rlMod.realmChecks === 'function') {
    try { await rlMod.realmChecks(check); } catch (e) { check('The Keep checks (checks-realm.js)', () => { throw e; }); }
  } else {
    check('The Keep checks (checks-realm.js) loaded', () => ({pass: false, detail: rlErr ? 'did not load: ' + (rlErr.message || rlErr) : 'no realmChecks export'}));
  }

  // Gridiron Dynasty's checks (js/core/checks-dynasty.js: the cards, packs and their odds, the pay, the save, squads,
  // collections, games, and the board's rule). Guarded the same way.
  let dyMod = null, dyErr = null;
  try { dyMod = await import('./checks-dynasty.js'); } catch (e) { dyErr = e; }
  if (dyMod && typeof dyMod.dynastyChecks === 'function') {
    try { await dyMod.dynastyChecks(check); } catch (e) { check('Gridiron Dynasty checks (checks-dynasty.js)', () => { throw e; }); }
  } else {
    check('Gridiron Dynasty checks (checks-dynasty.js) loaded', () => ({pass: false, detail: dyErr ? 'did not load: ' + (dyErr.message || dyErr) : 'no dynastyChecks export'}));
  }

  await Promise.all(pending);
  return out;
}
