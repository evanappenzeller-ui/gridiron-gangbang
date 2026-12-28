// The live games tracker's feed (views/live.js, the owner's alone: Oct 25 2026): the NFL week's games (nfl.js, with
// the ball's spot while one is on) and every player's line from ESPN's box scores (the public summary endpoint, per
// game once it has kicked off), with his fantasy points in the league's scoring (PPR). No DOM. Owner: LIVE.
//
//   watch(fn, want)    -> stop; fn({year, week, games, boxes: Map(gameId -> box), at, stale}) now and on every update
//                         (want: {year, week}, that week's games; else the NFL's current week):
//                         every 30 s while a game is on (or just final, until its box settles), every 5 min otherwise,
//                         not at all while the page is hidden or once every game is over
//   parseBox(json)     -> {players: [{id, name, team, head, s: {cmp, att, passYds, passTd, int, car, rushYds, rushTd,
//                         tgt, rec, recYds, recTd, fum, fumLost, retTd, fumTd, two}}], kickers: [{name, key, team, fg:
//                         [yards of each made], fgAtt, xp, xpAtt, pts}], defs: {TEAM: {sacks, int, fr, td, sfty, retTd,
//                         blk (blocked kicks), stops (4th downs), tfl, outs (three-and-outs), yds (allowed; null when the
//                         box has no team stats), own (points the other side's defense scored: not charged to this one)}}}
//                         (pure; for the checks)
//   useScoring(map)    -> takes the league's scoring from Yahoo ({stat id: points}, league.json seasons[].scoring; SCORING
//                         without one)
//   points(s)          -> the points of a stat line (2 decimals)
//   kPoints(k), defPoints(d, allowed) -> a kicker's points, a defense's (allowed: the other team's score)
//   norm(name)         -> a player's name as the matches go by (no case, accents, punctuation or Jr/III)
//   statLine(p)        -> "24/31, 288 yds, 3 TD, 1 INT · 6 car, 41 yds" (the parts he has)
//   posOf(p, list)     -> 'QB' | 'RB' | 'WR' | 'TE': the player list's (data/nfl-players.json), else read off his stats
//   loadPositions()    -> Promise of the player list's positions (name|team -> pos); also loads the ranks
//   rankOf(p)          -> {score, ref} once the list loaded: his relevance in the list (PPR points, data/nfl-players.json)
//                         and a starter's at his position (the 12th QB or TE, the 24th RB or WR); else null
//   ownersOf(league, year) -> Map(player's name, normalized -> manager id): who has him in the league, from Yahoo's
//                         rosters (league.json seasons[].rosters, synced hourly) or, without them, that season's
//                         draft (league.json drafts); then the trades, pickups and drops on file since (league.json
//                         pickups/drops, Yahoo's League Transactions) in time order: a pickup gives him to that manager,
//                         a drop frees him. A move since the last sync still shows the last owner known.
//   ownerOf(owners, p) -> his manager's id, or null
//   pastWeek(year, week) -> Promise<{year, week, games, boxes}>: a finished week's box scores (the waiver wire's week
//                         before), fetched once a session (again only if a box failed to load)
//
// Scoring: the league's own settings on Yahoo (Dec 28 2026, the owner, with both apps side by side: "The data does not
// match": the app had scored kickers and defenses by Yahoo's old standard). PPR: 1 a catch, 0.1 a rushing or receiving
// yard, 0.04 a passing yard, 6 a rushing, receiving, return or fumble-recovery TD, 4 a passing TD, -1 an interception
// thrown, -2 a fumble lost, 2 a two-point conversion. Kickers: 0.1 a yard of each field goal made, 1 an extra point.
// Defenses: 1 a sack, 3 an interception, 2 a fumble recovery, 6 a touchdown, 8 a kickoff or punt return TD, 4 a safety,
// 3 a blocked kick, 1 a 4th-down stop, 0.5 a tackle for loss, 0.5 a three-and-out; points allowed 0-6 0, 7-13 -1, 14-20
// -2, 21-27 -3, 28-34 -4, 35+ -5 (not those the other side's defense scored: its touchdowns and safeties); yards allowed
// under 300 0, 300-399 -2, 400-499 -3, 500+ -5. ESPN's box has no 4th-down stops, blocks or three-and-outs by name: they
// are read off the team stats and the drives. Checked against Yahoo's own stats for 130 defense weeks (weeks 8-16, 2026).
// Kickers and defenses score only in the league's matchups (core/fantasy-live.js); the Live tab lists the four positions.
import * as nfl from './nfl.js';

const SUMMARY = 'https://site.api.espn.com/apis/site/v2/sports/football/nfl/summary?event=';
const LIVE_MS = 30e3, IDLE_MS = 5 * 60e3, SETTLE = 15 * 60e3;

// By Yahoo's stat ids, as the league had them on Dec 28 2026 (the sync keeps seasons[].scoring current: useScoring).
export const SCORING = {4: .04, 5: 4, 6: -1, 9: .1, 10: 6, 11: 1, 12: .1, 13: 6, 15: 6, 16: 2, 18: -2, 57: 6,
  29: 1, 84: .1,
  32: 1, 33: 3, 34: 2, 35: 6, 36: 4, 37: 3, 49: 8, 67: 1, 68: .5, 77: .5,
  50: 0, 51: 0, 52: -1, 53: -2, 54: -3, 55: -4, 56: -5, 71: 0, 72: 0, 73: 0, 74: -2, 75: -3, 76: -5};
let RULES = SCORING;
export function useScoring(map) {
  const got = Object.entries(map && typeof map === 'object' ? map : {}).filter(([, v]) => typeof v === 'number' && isFinite(v));
  RULES = got.length ? Object.fromEntries(got) : SCORING;
}
const r2 = n => Math.round(n * 100) / 100;
const worth = (id, n) => (RULES[id] || 0) * (Number(n) || 0);
const total = (ids, s) => Object.entries(ids).reduce((a, [id, k]) => a + worth(id, s[k]), 0);

const LINE = {4: 'passYds', 5: 'passTd', 6: 'int', 9: 'rushYds', 10: 'rushTd', 11: 'rec', 12: 'recYds', 13: 'recTd', 15: 'retTd', 16: 'two', 18: 'fumLost', 57: 'fumTd'};
export const points = s => (s ? r2(total(LINE, s)) : 0);

// A field goal by its yards (84), and by its distance (19-23: under 20, 20s, 30s, 40s, 50+) where a league scores those.
export function kPoints(k) {
  if (!k) return 0;
  const fg = Array.isArray(k.fg) ? k.fg : [];
  return r2(fg.reduce((a, y) => a + worth(84, y) + worth(Math.min(23, Math.max(19, 18 + Math.floor(y / 10))), 1), 0) + worth(29, k.xp));
}
const DEF = {32: 'sacks', 33: 'int', 34: 'fr', 35: 'td', 36: 'sfty', 37: 'blk', 49: 'retTd', 67: 'stops', 68: 'tfl', 77: 'outs'};
const PA = [[0, 50], [6, 51], [13, 52], [20, 53], [27, 54], [34, 55]];
export const allowedOf = (d, allowed) => Math.max(0, (Number(allowed) || 0) - ((d && d.own) || 0));
export function defPoints(d, allowed) {
  const x = d || {}, pa = allowedOf(x, allowed);
  const yds = x.yds == null ? 0 : worth(71 + Math.min(5, Math.max(0, Math.floor(x.yds / 100))), 1);
  return r2(total(DEF, x) + worth((PA.find(([hi]) => pa <= hi) || [0, 56])[1], 1) + yds);
}

// ---------------------------------------------------------------------------------------------- Box scores
export const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’'`.]/g, '')
  .replace(/-/g, ' ').replace(/\b(jr|sr|ii|iii|iv|v)\b/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
// ESPN's box score categories: our field -> [ESPN's key, its column label when the key is missing].
const FIELDS = {
  passing: {cmpAtt: ['completions/passingAttempts', 'C/ATT'], passYds: ['passingYards', 'YDS'], passTd: ['passingTouchdowns', 'TD'], int: ['interceptions', 'INT']},
  rushing: {car: ['rushingAttempts', 'CAR'], rushYds: ['rushingYards', 'YDS'], rushTd: ['rushingTouchdowns', 'TD']},
  receiving: {rec: ['receptions', 'REC'], recYds: ['receivingYards', 'YDS'], recTd: ['receivingTouchdowns', 'TD'], tgt: ['receivingTargets', 'TGTS']},
  fumbles: {fum: ['fumbles', 'FUM'], fumLost: ['fumblesLost', 'LOST']},
  kickReturns: {krTd: ['kickReturnTouchdowns', 'TD']},
  puntReturns: {prTd: ['puntReturnTouchdowns', 'TD']}
};
// Kickers' and defenses' columns (core/fantasy-live.js scores them).
const KICK = {fg: ['fieldGoalsMade/fieldGoalAttempts', 'FG'], xp: ['extraPointsMade/extraPointAttempts', 'XP']};
const SACKS = ['sacks', 'SACKS'], TFL = ['tacklesForLoss', 'TFL'];
const colOf = (cat, [k, lb]) => { const ks = Array.isArray(cat.keys) ? cat.keys : [], ls = Array.isArray(cat.labels) ? cat.labels : []; return ks.indexOf(k) >= 0 ? ks.indexOf(k) : ls.indexOf(lb); };
const madeOf = v => { const m = /^(\d+)\s*\/\s*(\d+)/.exec(String(v || '')); return m ? [+m[1], +m[2]] : [0, 0]; };
// A scoring play's two-point try: "(Joe Burrow Pass to Ja'Marr Chase for Two-Point Conversion)", "(Bijan Robinson Run
// for Two-Point Conversion)"; a failed one scores nothing.
const TWO = /\(([^()]*?)\s+(pass to|run for|rush for|pass for)\s*([^()]*?)\s*(?:for\s+)?two[- ]point conversion\)/i;
// Touchdowns not scored by an offense, by the play's type and its text (ESPN types some by what came first on the play: a
// kickoff's fumble return is a "Kickoff").
const KICK_RET = /\b(kickoff|punt) return\b/i, TAKEN = /\b(interception|fumble) return\b|\bblocked (punt|field goal|kick)\b/i, RECOVERED = /fumble recovery/i, OWN = /\(own\)/i;
const BLOCKED = /\b(field goal|punt|extra point)(?: attempt)? is blocked/i;
const toNum = v => { const n = parseFloat(String(v == null ? '' : v).replace(/,/g, '')); return isFinite(n) ? n : 0; };
const headOf = a => {
  const h = a && a.headshot && (typeof a.headshot === 'string' ? a.headshot : a.headshot.href);
  if (typeof h === 'string' && /^https:\/\//.test(h)) return h;
  return a && /^\d+$/.test(String(a.id || '')) ? `https://a.espncdn.com/i/headshots/nfl/players/full/${a.id}.png` : null;
};
export function parseBox(j) {
  const P = new Map();
  const teams = j && j.boxscore && Array.isArray(j.boxscore.players) ? j.boxscore.players : [];
  teams.forEach(tm => {
    const team = String((tm && tm.team && tm.team.abbreviation) || '').toUpperCase();
    (Array.isArray(tm && tm.statistics) ? tm.statistics : []).forEach(cat => {
      const F = FIELDS[cat && cat.name];
      if (!F) return;
      const keys = Array.isArray(cat.keys) ? cat.keys : [], labels = Array.isArray(cat.labels) ? cat.labels : [];
      const idx = Object.entries(F).map(([f, [k, lb]]) => [f, keys.indexOf(k) >= 0 ? keys.indexOf(k) : labels.indexOf(lb)]).filter(x => x[1] >= 0);
      (Array.isArray(cat.athletes) ? cat.athletes : []).forEach(x => {
        const a = x && x.athlete, nm = a && a.displayName;
        if (!nm || !Array.isArray(x.stats)) return;
        const key = norm(nm) + '|' + team;
        const p = P.get(key) || {id: a.id ? String(a.id) : '', name: String(nm), key: norm(nm), team, head: headOf(a), s: {}};
        idx.forEach(([f, i]) => {
          const v = x.stats[i];
          if (f === 'cmpAtt') { const m = /^(\d+)\s*\/\s*(\d+)/.exec(String(v || '')); if (m) { p.s.cmp = +m[1]; p.s.att = +m[2]; } }
          else p.s[f] = toNum(v);
        });
        P.set(key, p);
      });
    });
  });
  const players = [...P.values()];
  players.forEach(p => { p.s.retTd = (p.s.krTd || 0) + (p.s.prTd || 0); delete p.s.krTd; delete p.s.prTd; });
  // Kickers, and each team's sacks (its players' defensive lines).
  const K = new Map(), defs = {}, order = [], byId = {};
  const def = t => defs[t] || (defs[t] = {sacks: 0, int: 0, fr: 0, td: 0, sfty: 0, retTd: 0, blk: 0, stops: 0, tfl: 0, outs: 0, yds: null, own: 0});
  const foe = t => (order.length === 2 && order.includes(t) ? order.find(x => x !== t) : null);
  teams.forEach(tm => {
    const team = String((tm && tm.team && tm.team.abbreviation) || '').toUpperCase();
    if (!team) return;
    order.push(team); def(team);
    if (tm.team.id != null) byId[String(tm.team.id)] = team;
    (Array.isArray(tm.statistics) ? tm.statistics : []).forEach(cat => {
      const rows = Array.isArray(cat && cat.athletes) ? cat.athletes : [];
      if (cat && cat.name === 'kicking') {
        const fi = colOf(cat, KICK.fg), xi = colOf(cat, KICK.xp);
        rows.forEach(x => {
          const nm = x && x.athlete && x.athlete.displayName;
          if (!nm || !Array.isArray(x.stats)) return;
          const [fgm, fgAtt] = fi >= 0 ? madeOf(x.stats[fi]) : [0, 0], [xp, xpAtt] = xi >= 0 ? madeOf(x.stats[xi]) : [0, 0];
          K.set(norm(nm) + '|' + team, {name: String(nm), key: norm(nm), team, fg: [], fgm, fgAtt, xp, xpAtt});
        });
      } else if (cat && cat.name === 'defensive') {
        [[SACKS, 'sacks'], [TFL, 'tfl']].forEach(([col, f]) => {
          const i = colOf(cat, col);
          if (i >= 0) rows.forEach(x => { if (x && Array.isArray(x.stats)) def(team)[f] += toNum(x.stats[i]); });
        });
      }
    });
  });
  // Takeaways: the other side's interceptions thrown and fumbles lost.
  players.forEach(p => {
    const other = foe(p.team);
    if (other) { def(other).int += p.s.int || 0; def(other).fr += p.s.fumLost || 0; }
  });
  // What the other offense did, from its team stats: yards, 4th downs it failed, and its sacks (a sack no player is given
  // is in these alone).
  (Array.isArray(j && j.boxscore && j.boxscore.teams) ? j.boxscore.teams : []).forEach(tm => {
    const other = foe(String((tm && tm.team && tm.team.abbreviation) || '').toUpperCase());
    if (!other) return;
    const v = Object.fromEntries((Array.isArray(tm.statistics) ? tm.statistics : []).map(x => [x && x.name, String((x && x.displayValue) || '')]));
    const pair = k => { const m = /^(\d+)-(\d+)/.exec(v[k] || ''); return m ? [+m[1], +m[2]] : null; };
    if (/^-?\d/.test(v.totalYards || '')) def(other).yds = toNum(v.totalYards);
    const fourth = pair('fourthDownEff'), sacked = pair('sacksYardsLost');
    if (fourth) def(other).stops = Math.max(0, fourth[1] - fourth[0]);
    if (sacked) def(other).sacks = Math.max(def(other).sacks, sacked[0]);
  });
  readDrives(j, foe, def, byId);
  // The scoring plays: each field goal's distance, two-point conversions, and the defenses' touchdowns and safeties.
  (Array.isArray(j && j.scoringPlays) ? j.scoringPlays : []).forEach(sp => {
    const text = String((sp && sp.text) || ''), type = String((sp && sp.type && sp.type.text) || '');
    const team = String((sp && sp.team && (sp.team.abbreviation || byId[String(sp.team.id)])) || '').toUpperCase();
    const fg = /^(.+?)\s+(\d+)\s*y(?:ar)?ds?\.?\s+field goal/i.exec(text);
    if (fg && !/no good|missed|blocked/i.test(text)) {
      const k = K.get(norm(fg[1]) + '|' + team) || [...K.values()].find(x => x.key === norm(fg[1]));
      if (k && k.fg.length < k.fgm) k.fg.push(+fg[2]);
      return;
    }
    if (defs[team] && /safety/i.test(type) && !/touchdown/i.test(type)) { def(team).sfty++; return; }
    if (defs[team] && (/touchdown/i.test(type) || (sp && sp.scoringType && sp.scoringType.name) === 'touchdown')) {
      const what = type + ' | ' + text.replace(/\(.*$/, '');
      if (TAKEN.test(what) || (RECOVERED.test(text) && !OWN.test(type))) def(team).td++;
      else if (KICK_RET.test(what)) def(team).retTd++;
      else if (RECOVERED.test(text)) { // his own side's fumble, in the end zone: his touchdown
        const k = norm(text.replace(/\s+(\d+\s*y(ar)?ds?\.?\s+)?fumble recovery.*$/i, ''));
        const p = players.find(x => x.key === k && x.team === team);
        if (p) p.s.fumTd = (p.s.fumTd || 0) + 1;
      }
    }
    const two = TWO.exec(text);
    if (two && !/fail|no good/i.test(two[0])) {
      (/pass to/i.test(two[2]) ? [two[1], two[3]] : [two[1]]).map(n => n.trim()).filter(Boolean).forEach(n => {
        const k = norm(n);
        const p = players.find(x => x.key === k && (!team || x.team === team)) || players.find(x => x.key === k);
        if (p) p.s.two = (p.s.two || 0) + 1;
        else if (team) players.push({id: '', name: n, key: k, team, head: null, s: {two: 1}});
      });
    }
  });
  Object.keys(defs).forEach(t => { const x = defs[foe(t)]; if (x) defs[t].own = 6 * x.td + 2 * x.sfty; });
  const kickers = [...K.values()].map(k => {
    while (k.fg.length < k.fgm) k.fg.push(0); // a made kick the plays don't list yet: its yards come with its play
    delete k.fgm;
    return Object.assign(k, {pts: kPoints(k)});
  });
  players.forEach(p => { p.pts = points(p.s); });
  return {players, kickers, defs};
}

// Off the drives: the kicks a defense blocked, its three-and-outs (a punt with no first down on the drive, a penalty's
// included: the line to gain never moved, give or take a yard of ESPN's spots; a kneel or a turnover is none), and the
// fumbles lost through the end zone (a touchback: no one's recovery).
function readDrives(j, foe, def, byId) {
  const dr = (j && j.drives) || {}, seen = new Set(), scorer = new Map();
  const abbr = t => String((t && (t.abbreviation || byId[String(t.id)])) || '').toUpperCase();
  (Array.isArray(j && j.scoringPlays) ? j.scoringPlays : []).forEach(sp => { if (sp && sp.id) scorer.set(String(sp.id), abbr(sp.team)); });
  [...(Array.isArray(dr.previous) ? dr.previous : []), ...(dr.current ? [dr.current] : [])].forEach(d => {
    const team = abbr(d && d.team), other = foe(team);
    if (!other) return;
    const plays = (Array.isArray(d.plays) ? d.plays : []).filter(p => p && !(p.id && seen.has(String(p.id))));
    plays.forEach(p => {
      if (p.id) seen.add(String(p.id));
      const text = String(p.text || ''), blk = BLOCKED.exec(text);
      if (/\bno play\b/i.test(text)) return;
      if (blk) { // an extra point is the scorer's kick, whoever had the drive (a pick-six)
        const by = foe((/extra/i.test(blk[1]) && scorer.get(String(p.id))) || team);
        if (by) def(by).blk++;
      }
      if (/FUMBLES.*out of bounds in end zone, touchback/i.test(text)) def(other).fr = Math.max(0, def(other).fr - 1);
    });
    if (!/punt/i.test(String(d.result || ''))) return;
    const gain = plays.filter(p => p.start && p.start.down >= 1 && p.start.down <= 3 && p.start.yardsToEndzone > 0 && !/time-?out|warning|period|end of/i.test(String((p.type && p.type.text) || '')))
      .map(p => p.start.yardsToEndzone - (p.start.distance || 0));
    if (gain.length && Math.max(...gain) - Math.min(...gain) < 5) def(other).outs++;
  });
}

/** His line, the parts he has: passing, then rushing, then receiving, then turnovers and return TDs. */
export function statLine(p) {
  const s = p.s || {}, out = [];
  if (s.att) out.push(`${s.cmp || 0}/${s.att}, ${s.passYds || 0} yds` + (s.passTd ? `, ${s.passTd} TD` : '') + (s.int ? `, ${s.int} INT` : ''));
  if (s.car) out.push(`${s.car} car, ${s.rushYds || 0} yds` + (s.rushTd ? `, ${s.rushTd} TD` : ''));
  if (s.rec || s.tgt || s.recYds) out.push(`${s.rec || 0}${s.tgt ? '/' + s.tgt : ''} rec, ${s.recYds || 0} yds` + (s.recTd ? `, ${s.recTd} TD` : ''));
  if (s.retTd) out.push(`${s.retTd} return TD`);
  if (s.fumTd) out.push(`${s.fumTd} fumble TD`);
  if (s.two) out.push(`${s.two} 2PT`);
  if (s.fumLost) out.push(`${s.fumLost} fum lost`);
  return out.join(' · ');
}

// The league's owners: Yahoo's rosters when the season has them (seasons[].rosters, synced by tools/yahoo), else the
// season's draft; then the trades, pickups and drops since (all of them after a draft, only later ones after rosters) by
// week and time (a trade's "2026-09-18T20:15", else its "Sep 18" date, a move's "2026-10-21T05:23"; same week and no
// time keeps file order, trades first).
export function ownersOf(league, year) {
  const m = new Map();
  const season = league && Array.isArray(league.seasons) ? league.seasons.find(x => x && x.year === year) : null;
  const ro = season && season.rosters && season.rosters.teams && typeof season.rosters.teams === 'object' ? season.rosters : null;
  const d = league && Array.isArray(league.drafts) ? league.drafts.find(x => x && x.year === year) : null;
  if (!ro && !d) return m;
  if (ro) Object.entries(ro.teams).forEach(([mgr, ps]) => (Array.isArray(ps) ? ps : []).forEach(p => { if (p && p[0]) m.set(norm(p[0]), mgr); }));
  else (Array.isArray(d.picks) ? d.picks : []).forEach(p => { if (p && p.player && p.manager) m.set(norm(p.player), p.manager); });
  const since = ro ? Date.parse(ro.at) || Infinity : -Infinity;
  const list = k => (Array.isArray(league[k]) ? league[k] : []).filter(x => x && x.year === year);
  const ev = [];
  list('trades').forEach(t => ev.push({week: t.week, t: Date.parse(t.at || `${t.date} ${year}`), run: () =>
    (t.sides || []).forEach(sd => (sd.got || []).forEach(nm => { if (sd.manager) m.set(norm(nm), sd.manager); }))}));
  list('drops').forEach(x => ev.push({week: x.week, t: Date.parse(x.at), run: () => { if (x.player) m.delete(norm(x.player)); }}));
  list('pickups').forEach(x => ev.push({week: x.week, t: Date.parse(x.at), run: () => { if (x.player && x.manager) m.set(norm(x.player), x.manager); }}));
  ev.map((e, i) => Object.assign(e, {i, t: e.t || 0})).filter(e => e.t > since).sort((a, b) => (a.week || 0) - (b.week || 0) || a.t - b.t || a.i - b.i).forEach(e => e.run());
  return m;
}
export const ownerOf = (owners, p) => (owners && owners.get(norm(p.name))) || null;

// Positions from the current player list (data/nfl-players.json: [name, team, pos, score]).
const POS_URL = new URL('../../data/nfl-players.json', import.meta.url).href;
let posP = null, POS = null, RANK = null;
const STARTER = {QB: 12, RB: 24, WR: 24, TE: 12};
export function loadPositions() {
  if (!posP) posP = fetch(POS_URL).then(r => { if (!r.ok) throw new Error('nfl-players.json HTTP ' + r.status); return r.json(); }).then(j => {
    const m = new Map(), score = new Map(), by = {};
    (Array.isArray(j && j.p) ? j.p : []).forEach(([name, team, pos, sc]) => {
      if (!/^(QB|RB|WR|TE)$/.test(pos)) return;
      m.set(norm(name) + '|' + team, pos);
      if (!m.has(norm(name))) m.set(norm(name), pos); else if (m.get(norm(name)) !== pos) m.set(norm(name), '');
      const v = Number(sc);
      if (!isFinite(v)) return;
      score.set(norm(name) + '|' + team, v);
      score.set(norm(name), score.has(norm(name)) ? null : v);
      (by[pos] = by[pos] || []).push(v);
    });
    const ref = {};
    Object.entries(by).forEach(([pos, v]) => { v.sort((a, b) => b - a); ref[pos] = v[Math.min(v.length, STARTER[pos]) - 1]; });
    POS = m;
    RANK = {score, ref};
    return m;
  }).catch(e => { posP = null; throw e; });
  return posP;
}
export function rankOf(p) {
  if (!RANK || !p || !RANK.ref[p.pos]) return null;
  const k = norm(p.name), v = RANK.score.has(k + '|' + p.team) ? RANK.score.get(k + '|' + p.team) : RANK.score.get(k);
  return v == null ? null : {score: v, ref: RANK.ref[p.pos]};
}
export function posOf(p, list = POS) {
  const k = norm(p.name), hit = list && (list.get(k + '|' + p.team) || list.get(k));
  if (hit) return hit;
  const s = p.s || {};
  if ((s.att || 0) >= 5 || ((s.att || 0) > 0 && !(s.car || s.rec))) return 'QB';
  return (s.car || 0) > (s.rec || 0) + 1 ? 'RB' : 'WR';
}

// A game's box: refetched every 30 s while it's on; kept for good once it was fetched SETTLE after it went final
// (ESPN fills in the last plays' stats a few minutes after the final whistle).
const BOX = new Map(), FINAL_SEEN = new Map();
async function getBox(g) {
  const c = BOX.get(g.id);
  if (c && (c.final || Date.now() - c.at < LIVE_MS - 2e3)) return c.box;
  if (g.final && !FINAL_SEEN.has(g.id)) FINAL_SEEN.set(g.id, Date.now());
  try {
    const r = await fetch(SUMMARY + encodeURIComponent(g.id), {cache: 'no-store'});
    if (!r.ok) throw new Error('summary ' + r.status);
    const box = parseBox(await r.json());
    BOX.set(g.id, {box, at: Date.now(), final: !!g.final && Date.now() - FINAL_SEEN.get(g.id) >= SETTLE});
    return box;
  } catch (_) {
    return c ? c.box : null;
  }
}
// A past week's boxes (its games are over: fetched once, kept for the session).
const PAST = new Map();
export function pastWeek(year, week) {
  const k = year + '-w' + week;
  if (!PAST.has(k)) {
    const p = nfl.scoreboard(year, week).then(async d => {
      const go = d.games.filter(g => g.state === 'post');
      const list = await Promise.all(go.map(g => fetch(SUMMARY + encodeURIComponent(g.id))
        .then(r => { if (!r.ok) throw new Error('summary ' + r.status); return r.json(); })
        .then(j => [g.id, parseBox(j)], () => null)));
      const boxes = new Map(list.filter(Boolean));
      if (boxes.size < go.length || d.stale) PAST.delete(k);
      return {year: d.year, week: d.week, games: d.games, boxes};
    });
    p.catch(() => PAST.delete(k));
    PAST.set(k, p);
  }
  return PAST.get(k);
}
const boxDone = id => { const c = BOX.get(id); return !!c && c.final; };

// ---------------------------------------------------------------------------------------------- Watching
export function watch(fn, want) {
  let dead = false, timer = 0, seq = 0, wk = want && want.year && want.week ? {year: want.year, week: want.week} : null, last = null;
  const hidden = () => typeof document !== 'undefined' && document.visibilityState === 'hidden';
  const due = g => g.state === 'pre' && g.kickoff.getTime() <= Date.now() + 60e3;
  const arm = () => {
    clearTimeout(timer); timer = 0;
    if (dead || hidden() || !last) return;
    const gs = last.games;
    const busy = gs.some(g => g.state === 'in' || due(g) || (g.state === 'post' && !boxDone(g.id)));
    if (!busy && !last.stale && gs.length && gs.every(g => g.state === 'post')) return;
    let ms = busy ? LIVE_MS : IDLE_MS;
    const next = gs.filter(g => g.state === 'pre' && g.kickoff.getTime() > Date.now()).map(g => g.kickoff.getTime()).sort((a, b) => a - b)[0];
    if (next) ms = Math.min(ms, Math.max(5e3, next - Date.now() + 15e3));
    timer = setTimeout(pull, ms);
  };
  const pull = async () => {
    if (dead) return;
    const my = ++seq;
    try {
      if (!wk) { const c = await nfl.currentWeek(); wk = {year: c.year, week: c.week}; }
      const d = await nfl.scoreboard(wk.year, wk.week, {fresh: !!last});
      const go = d.games.filter(g => g.state === 'in' || g.state === 'post');
      const list = await Promise.all(go.map(g => getBox(g).then(b => [g.id, b])));
      if (dead || my !== seq) return;
      last = {year: d.year, week: d.week, games: d.games, boxes: new Map(list.filter(x => x[1])), at: Date.now(), stale: !!d.stale};
    } catch (e) {
      if (dead || my !== seq) return;
      last = last ? Object.assign({}, last, {stale: true}) : {year: wk && wk.year, week: wk && wk.week, games: [], boxes: new Map(), at: 0, stale: true, error: 'offline'};
    }
    try { fn(last); } catch (err) { console.error(err); }
    arm();
  };
  const onVis = () => { if (hidden()) { clearTimeout(timer); timer = 0; } else if (last) pull(); };
  try { document.addEventListener('visibilitychange', onVis); } catch (_) {}
  pull();
  return () => { dead = true; clearTimeout(timer); try { document.removeEventListener('visibilitychange', onVis); } catch (_) {} };
}
