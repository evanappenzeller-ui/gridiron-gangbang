// Live league scores (Oct 30 2026, everyone's; the owner: "Can you insert live scores into the app?"): the week's
// matchups scored as the NFL games play. Each manager's starters are Yahoo's lineup (league.json seasons[].rosters:
// [name, position, NFL team, slot], synced by tools/yahoo; BN and IR sit), each scored from ESPN's box scores
// (core/gameday.js) in the league's own scoring (league.json seasons[].scoring, Yahoo's settings, synced). A player whose
// game is over counts Yahoo's own points once a sync has them (seasons[].points: Dec 28 2026, the owner, with Yahoo's
// matchup beside the app's: "The data does not match"), stat corrections and all. Unofficial: once the week's final comes
// in from Yahoo (the next sync), Matchup shows Yahoo's scores instead. No DOM. Owner: MATCHUP.
//
// Projected totals (Oct 30 2026, the owner: "Add total point projections"): Yahoo's projection for the team (league.json
// schedule pa/pb, synced with the lineups; Yahoo's API gives it for the team, not each player, and doesn't move it with
// the scores) shared among its starters by each one's own projection (league.json seasons[].proj, Sleeper's, synced with
// Yahoo's; Oct 31 2026, the owner: "The predictions in the app don't match the yahoo app"), else by position and by how
// much he scores (data/nfl-players.json, gameday.rankOf). Then, as Yahoo's app counts it, a player whose game is over
// counts his points; one playing, his points and his share for the time left; one yet to play, his share; one on a bye,
// nothing. Before kickoff it is Yahoo's projection.
//
//   lineups(league, year, week) -> Map(manager -> [{name, pos, team, slot, yahoo}]): the starters in Yahoo's order (yahoo:
//                                 Yahoo's points for the week once his game is over, else null); null when that season has
//                                 no rosters with slots, or they're another week's (rosters.week). Puts the season's scoring
//                                 in use (gameday.useScoring)
//   playerProj(league, year, week) -> Map(manager -> Map(player name -> projected points)), or null (another week's)
//   teamScore(feed, lineup, yp, pp) -> {pts, proj (the projected total; null without Yahoo's projection yp), left (yet to play
//                                 or playing), on (playing now), started, done, rows: [{name, pos, team, slot, pts,
//                                 state: 'pre'|'in'|'post'|'bye'|'out', game, line, p}]}
//                                 (feed: gameday.watch's update for the week: {games, boxes}; pp: that manager's
//                                 players' projections, from playerProj, or null)
//   matchup(feed, ups, a, b, yp, pps) -> {a, b (teamScores), started, over, on} or null (no lineup for a side);
//                                 yp: Yahoo's projections {a, b} or null; pps: playerProj's map or null
//   quietSince(m, at)           -> true when nothing in a matchup has scored since time at (ms): no game of its starters
//                                 is on, and every one over was over by then (Yahoo's own win chance still stands)
//   winChance(m)                -> side a's chance of winning, 0 to 1, from {a, b: {pts, proj}} (a matchup's sides, or
//                                 Yahoo's projections with no points yet); null without both projections
//   gameLeft(game)              -> how much of a game is still to play, 1 before kickoff to 0 once it's over
//   watch(year, week, fn)       -> stop; gameday.watch for that week (and again once the player list's ranks load)
import * as gd from './gameday.js';

const SIT = new Set(['BN', 'IR', 'IR+', 'NA', '']);
// Yahoo's team abbreviations that ESPN writes another way.
const ESPN = {WAS: 'WSH', JAC: 'JAX', LA: 'LAR'};
const espnOf = t => { const u = String(t || '').toUpperCase(); return ESPN[u] || u; };

export function lineups(league, year, week) {
  const season = league && Array.isArray(league.seasons) ? league.seasons.find(s => s && s.year === year) : null;
  const ro = season && season.rosters;
  if (!ro || !ro.teams || typeof ro.teams !== 'object') return null;
  if (ro.week != null && week != null && +ro.week !== +week) return null;
  gd.useScoring(season.scoring);
  const done = season.points && week != null && +season.points.week === +week && season.points.teams || {};
  const out = new Map();
  Object.entries(ro.teams).forEach(([mgr, ps]) => {
    const list = (Array.isArray(ps) ? ps : []).filter(p => Array.isArray(p) && p[0] && p.length >= 4 && !SIT.has(String(p[3] || '').toUpperCase()))
      .map(([name, pos, team, slot]) => ({name: String(name), pos: String(pos || ''), team: espnOf(team), slot: String(slot),
        yahoo: done[mgr] && typeof done[mgr][name] === 'number' ? done[mgr][name] : null}));
    if (list.length) out.set(mgr, list);
  });
  return out.size ? out : null;
}

export function playerProj(league, year, week) {
  const season = league && Array.isArray(league.seasons) ? league.seasons.find(s => s && s.year === year) : null;
  const pj = season && season.proj;
  if (!pj || !pj.teams || typeof pj.teams !== 'object' || (week != null && +pj.week !== +week)) return null;
  const out = new Map();
  Object.entries(pj.teams).forEach(([mgr, ps]) => {
    const m = new Map();
    Object.entries(ps || {}).forEach(([name, v]) => { const n = Number(v); if (isFinite(n) && n >= 0) m.set(name, n); });
    if (m.size) out.set(mgr, m);
  });
  return out.size ? out : null;
}

const r2 = n => Math.round(n * 100) / 100;
const gameFor = (feed, team) => (feed && Array.isArray(feed.games) ? feed.games : []).find(g => g.home.abbr === team || g.away.abbr === team) || null;
function find(list, name, team) {
  const k = gd.norm(name);
  const same = (list || []).filter(x => x.key === k);
  return same.find(x => x.team === team) || (same.length === 1 ? same[0] : null);
}
function defLine(d, allowed) {
  const out = [], some = (n, one, many = one + 's') => { if (n) out.push(`${n} ${n === 1 ? one : many}`); };
  some(d.sacks, 'sack');
  some(d.int, 'INT', 'INT');
  some(d.fr, 'FR', 'FR');
  some(d.td, 'TD', 'TD');
  some(d.retTd, 'return TD', 'return TD');
  some(d.sfty, 'safety', 'safeties');
  some(d.blk, 'blocked kick');
  some(d.stops, '4th-down stop');
  some(d.tfl, 'TFL', 'TFL');
  some(d.outs, 'three-and-out');
  out.push(`${gd.allowedOf(d, allowed)} pts${d.yds == null ? '' : `, ${d.yds} yds`} allowed`);
  return out.join(' · ');
}
function kLine(k) {
  const fg = k.fg.filter(Boolean);
  const out = [];
  if (k.fgAtt) out.push(`FG ${k.fg.length}/${k.fgAtt}${fg.length ? ` (${fg.join(', ')})` : ''}`);
  if (k.xpAtt) out.push(`XP ${k.xp}/${k.xpAtt}`);
  return out.join(' · ');
}

function espnRow(feed, p) {
  const g = gameFor(feed, p.team);
  const row = Object.assign({}, p, {pts: 0, state: 'bye', game: g, line: '', p: null});
  if (!g) return row;
  if (g.state === 'pre') return Object.assign(row, {state: 'pre'});
  row.state = g.state === 'in' ? 'in' : 'post';
  const box = feed.boxes && feed.boxes.get(g.id);
  if (!box) return row;
  if (p.pos === 'DEF') {
    const d = box.defs && box.defs[p.team];
    const allowed = Number(g.home.abbr === p.team ? g.away.score : g.home.score) || 0;
    if (d) Object.assign(row, {pts: gd.defPoints(d, allowed), line: defLine(d, allowed)});
  } else if (p.pos === 'K') {
    const k = find(box.kickers, p.name, p.team);
    if (k) Object.assign(row, {pts: gd.kPoints(k), line: kLine(k), p: k});
  } else {
    const x = find(box.players, p.name, p.team);
    if (x) Object.assign(row, {pts: gd.points(x.s), line: gd.statLine(x), p: x});
  }
  return row;
}

function rowOf(feed, p) {
  const row = espnRow(feed, p);
  return row.state === 'post' && p.yahoo != null ? Object.assign(row, {pts: p.yahoo}) : row;
}

export function gameLeft(g) {
  if (!g || g.state === 'post') return 0;
  if (g.state !== 'in') return 1;
  if (/half/i.test(g.detail || '')) return .5;
  const q = Number(g.period) || 0;
  if (!q) return 1;
  if (q > 4) return 0;
  const m = /^(\d+):(\d+)/.exec(g.clock || '');
  const min = m ? Math.min(15, +m[1] + +m[2] / 60) : 7.5;
  return Math.max(0, Math.min(1, ((4 - q) * 15 + min) / 60));
}
// A starter's share of his team's projection, before it's scaled to Yahoo's total: his own projection (pp), else a
// starter's points at his position, more or less by how much he scores (between 0.6 and 1.4 times; kickers and defenses
// all alike). Nothing on a bye.
const BASE = {QB: 18, RB: 12, WR: 12, TE: 9, K: 8, DEF: 7};
function weightOf(r, pp) {
  if (r.state === 'bye') return 0;
  if (pp && pp.has(r.name)) return pp.get(r.name);
  const rk = gd.rankOf(r);
  const f = rk ? Math.max(.6, Math.min(1.4, Math.sqrt(Math.max(0, rk.score) / rk.ref))) : r.pos === 'K' || r.pos === 'DEF' ? 1 : .85;
  return (BASE[r.pos] || 10) * f;
}
function projOf(rows, yp, pp) {
  if (yp == null || !isFinite(yp)) return null;
  const w = rows.map(r => weightOf(r, pp)), sum = w.reduce((a, x) => a + x, 0);
  if (!(sum > 0)) return null;
  return r2(rows.reduce((a, r, i) => a + r.pts + yp * w[i] / sum * gameLeft(r.game), 0));
}

export function teamScore(feed, lineup, yp = null, pp = null) {
  const rows = (lineup || []).map(p => rowOf(feed, p));
  const pts = r2(rows.reduce((a, r) => a + r.pts, 0));
  const on = rows.filter(r => r.state === 'in').length;
  const left = rows.filter(r => r.state === 'pre').length + on;
  return {pts, proj: projOf(rows, yp, pp), rows, on, left, started: rows.some(r => r.state === 'in' || r.state === 'post'), done: rows.length > 0 && left === 0};
}

export function matchup(feed, ups, a, b, yp = null, pps = null) {
  if (!feed || !ups || !ups.get(a) || !ups.get(b)) return null;
  const pp = id => (pps && pps.get(id)) || null;
  const A = teamScore(feed, ups.get(a), yp && yp.a, pp(a)), B = teamScore(feed, ups.get(b), yp && yp.b, pp(b));
  return {a: A, b: B, started: A.started || B.started, over: A.done && B.done, on: A.on + B.on};
}

// Win probability (Oct 31 2026, the owner: "Add a percentage to the win probability for each matchup"): the projected
// margin against how much is still to play. What a side has left to score (its projection less its points) swings
// about as a team's week does: a variance of WIN_VAR a projected point, so ~25 points either way on a 120-point week,
// which reads Yahoo's own 49%/51% for 42.20 (127.52 projected) against 0 (128.85). Nothing left: the leader's.
const WIN_VAR = 5.2;
function phi(z) { // the standard normal's distribution (Abramowitz and Stegun 7.1.26)
  const t = 1 / (1 + .3275911 * Math.abs(z) / Math.SQRT2);
  const e = 1 - t * (.254829592 + t * (-.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429)))) * Math.exp(-z * z / 2);
  return z < 0 ? (1 - e) / 2 : (1 + e) / 2;
}
export function winChance(m) {
  const a = m && m.a, b = m && m.b;
  if (!a || !b || a.proj == null || b.proj == null || !isFinite(a.proj) || !isFinite(b.proj)) return null;
  const left = Math.max(0, a.proj - (a.pts || 0)) + Math.max(0, b.proj - (b.pts || 0)), d = a.proj - b.proj;
  if (!(left > .005)) return d > .005 ? 1 : d < -.005 ? 0 : .5;
  return phi(d / Math.sqrt(WIN_VAR * left));
}

// A game is taken as over by kickoff plus OVER_MS when the feed can't say when it ended.
const OVER_MS = 4 * 3600e3;
export function quietSince(m, at) {
  if (!m || !m.a || !m.b || !isFinite(at)) return false;
  return [...m.a.rows, ...m.b.rows].every(r => {
    if (r.state === 'in') return false;
    if (r.state !== 'post') return true;
    const k = r.game && r.game.kickoff, t = k instanceof Date ? k.getTime() : Number(k);
    return isFinite(t) && t + OVER_MS <= at;
  });
}

export function watch(year, week, fn) {
  let last = null, dead = false;
  gd.loadPositions().then(() => { if (!dead && last) fn(last); }, () => {});
  const stop = gd.watch(f => { last = f; fn(f); }, {year, week});
  return () => { dead = true; stop(); };
}
