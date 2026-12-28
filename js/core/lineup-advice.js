// Read-only PPR comparisons. Use Yahoo slot assignments and eligibility, not a
// guessed roster template. The NFL feed is the matching week from nfl.watch().
const TEAM = {WAS: 'WSH', JAC: 'JAX', LA: 'LAR'};
const normalize = v => String(v || '').trim().toUpperCase();
const teamOf = v => TEAM[normalize(v)] || normalize(v);
const FLEX = {
  'W/R/T': ['WR', 'RB', 'TE'], 'W/R': ['WR', 'RB'], 'W/T': ['WR', 'TE'],
  'Q/W/R/T': ['QB', 'WR', 'RB', 'TE']
};
const label = slot => slot === 'W/R/T' ? 'FLEX' : slot;
const slots = new Set(['QB', 'RB', 'WR', 'TE', 'K', 'DEF', ...Object.keys(FLEX)]);
const unavailable = new Set(['O', 'OUT', 'IR', 'IR-R', 'PUP', 'NFI', 'SUSP', 'SUS', 'SUSPENDED', 'INACTIVE', 'NA']);
const canFill = (p, slot) => p.eligible.includes(slot) || FLEX[slot]?.some(pos => p.eligible.includes(pos));

// Assign each player at most once. For each occupied-slot mask keep the
// highest full-PPR total, preferring fewer changes on ties. An existing
// starter can shift to another slot, e.g. FLEX -> RB to make room for a WR.
function bestAssignment(starters, bench) {
  const plans = new Map([[0, {score: 0, changes: 0, picks: []}]]);
  for (const p of [...starters, ...bench]) {
    const fits = [];
    starters.forEach((s, i) => {
      if (p === s || (p.points > 0 && !p.blocked && canFill(p, s.slot))) fits.push(i);
    });
    for (const [mask, plan] of [...plans]) {
      for (const i of fits) {
        const bit = 1 << i;
        if (mask & bit) continue;
        const key = mask | bit, old = plans.get(key);
        const score = plan.score + Math.round(p.points * 10);
        const changes = plan.changes + Number(p !== starters[i]);
        if (old && (old.score > score || (old.score === score && old.changes <= changes))) continue;
        const picks = plan.picks.slice();
        picks[i] = p;
        plans.set(key, {score, changes, picks});
      }
    }
  }
  return plans.get((1 << starters.length) - 1).picks;
}

function swaps(starters, picks) {
  const moves = [];
  for (const out of starters) {
    if (picks.includes(out)) continue;
    const steps = [];
    let target = out, into = picks[starters.indexOf(target)];
    while (into.slot !== 'BN') {
      steps.push(`Move ${into.name} from ${label(into.slot)} to ${label(target.slot)}.`);
      target = into;
      into = picks[starters.indexOf(target)];
    }
    const gain = Math.round((into.points - out.points) * 10) / 10;
    if (gain <= 0) continue;
    const reason = [
      ...steps, `${into.name} projects for ${into.points.toFixed(1)} PPR points ${into.matchup}.`,
      out.blocked ? `${out.name} is ${out.blocked}.` : `${out.name} projects for ${out.points.toFixed(1)}.`,
      into.questionable ? 'Check his questionable status before kickoff.' : ''
    ].filter(Boolean).join(' ');
    moves.push({start: into.name, sit: out.name, slot: label(target.slot), steps,
      gain, startPts: into.points, sitPts: out.points, reason});
  }
  return moves.sort((a, b) => b.gain - a.gain);
}

/** rawSeason is a data.DATA.seasons entry; manager is the selected Yahoo manager id.
 *  No assumptions about missing kickoff times, absent teams or missing projections. */
export function lineupAdvice(rawSeason, manager, feed, now = Date.now()) {
  const ro = rawSeason?.rosters, proj = rawSeason?.proj;
  const week = Number(rawSeason?.currentWeek || ro?.week) || null;
  const warnings = [];
  const result = (state, message, moves = []) => ({
    state, week, message, moves, warnings,
    gain: Math.round(moves.reduce((n, m) => n + m.gain, 0) * 10) / 10
  });
  if (!manager) return result('profile', 'Choose your league profile for personalized lineup advice.');
  if (!rawSeason?.inProgress || rawSeason.archivedAt || (rawSeason.endWeek && week > rawSeason.endWeek)) {
    return result('offseason', 'Lineup recommendations return when the next season starts.');
  }
  const rows = ro?.teams?.[manager];
  if (!week || week < 1 || Number(ro?.week) !== week || !Array.isArray(rows) || !rows.length) {
    return result('roster', 'Waiting for this week’s Yahoo lineup.');
  }
  const players = rows.filter(r => Array.isArray(r) && r[0]).map(([name, pos, team, slot]) => {
    const status = normalize(ro.status?.[manager]?.[name]);
    const bye = Number(ro.byes?.[manager]?.[name]) === week;
    const blocked = bye ? 'on a bye' : unavailable.has(status) ? `unavailable (${status})` : '';
    const questionable = status === 'Q' || status === 'QUESTIONABLE';
    const doubtful = status === 'D' || status === 'DOUBTFUL';
    const raw = ro.eligible?.[manager]?.[name];
    const eligible = (Array.isArray(raw) && raw.length ? raw : String(pos || '').split(',')).map(normalize);
    slot = normalize(slot);
    if (slots.has(slot) && (blocked || questionable || doubtful)) {
      warnings.push(`${name} (${label(slot)}) is ${blocked || (doubtful ? 'doubtful' : 'questionable')}.`);
    }
    return {name, team: teamOf(team), slot, eligible, blocked, bye, questionable, doubtful};
  });
  const pp = proj?.teams?.[manager];
  const noProj = () => result('projections', 'Waiting for matching weekly player projections.');
  if (Number(proj?.week) !== week || !pp || !Object.values(pp).some(Number.isFinite)) return noProj();
  if (Number(feed?.week) !== week || Number(feed?.year) !== Number(rawSeason.year) ||
      feed.stale || feed.error || !Array.isArray(feed.games) || !feed.games.length) {
    return result('schedule', 'Waiting for the NFL schedule to confirm kickoff locks.');
  }
  const games = new Map();
  for (const g of feed.games) {
    const a = teamOf(g?.away?.abbr), h = teamOf(g?.home?.abbr);
    if (!a || !h) continue;
    games.set(h, {g, matchup: `vs. ${a}`});
    games.set(a, {g, matchup: `at ${h}`});
  }
  const starters = [], bench = [];
  let missing = 0, unknown = 0;
  for (const p of players) {
    const starter = slots.has(p.slot);
    if (!starter && (p.slot !== 'BN' || p.blocked || p.doubtful)) continue;
    const info = games.get(p.team);
    if (info) {
      const {g, matchup} = info;
      const kickoff = g.kickoff == null ? NaN : new Date(g.kickoff).getTime();
      if (g.tbd || !Number.isFinite(kickoff) || /POSTPON|CANCEL|SUSPEND/.test(g.status || '')) { unknown++; continue; }
      if (g.state !== 'pre' || kickoff <= now) continue;
      p.matchup = matchup;
    } else if (!p.bye) { unknown++; continue; }
    // A confirmed absence is a zero. A missing projection is not.
    p.points = p.blocked ? 0 : pp[p.name];
    if (!Number.isFinite(p.points)) { missing++; continue; }
    if (starter) starters.push(p);
    else if (p.points > 0) bench.push(p);
  }
  if (missing) warnings.push('Players without projections were excluded from comparisons.');
  if (unknown) warnings.push('Players with unconfirmed kickoff times were excluded.');
  if (!starters.length || !bench.length) {
    if (missing) return noProj();
    if (unknown) return result('schedule', 'Waiting for confirmed NFL kickoff times.');
    return result('locked', 'No eligible swaps remain among players who have yet to kick off.');
  }
  // This league starts nine players; refuse malformed, oversized rosters.
  if (starters.length > 14) return result('roster', 'Check your starting slots in Yahoo.');
  const moves = swaps(starters, bestAssignment(starters, bench));
  return result('ready', moves.length ? 'Projected upgrades for your starting lineup.' :
    'No higher-projected swaps among your eligible, unlocked players.', moves);
}
