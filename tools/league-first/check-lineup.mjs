import assert from 'node:assert/strict';
import {lineupAdvice} from '../../js/core/lineup-advice.js';

const now = Date.parse('2026-12-27T16:00:00Z');
const game = (away, home, kickoff = now + 3600000) => ({
  state: 'pre', kickoff: new Date(kickoff), away: {abbr: away}, home: {abbr: home}
});
const feed = {year: 2026, week: 16, games: [game('JAX', 'WSH'), game('MIN', 'PHI'), game('NYG', 'KC', now)]};
const season = {
  year: 2026, currentWeek: 16, endWeek: 17, inProgress: true,
  rosters: {week: 16, teams: {evan: [
    ['Starter', 'RB', 'WAS', 'RB'], ['Flex', 'RB', 'JAC', 'W/R/T'],
    ['Wideout', 'WR', 'MIN', 'BN'], ['Tight end', 'TE', 'PHI', 'BN'],
    ['Reserved', 'RB', 'PHI', 'IR'], ['Started', 'RB', 'NYG', 'BN'],
    ['Already playing', 'WR', 'KC', 'WR'], ['Other passer', 'QB', 'PHI', 'BN']
  ], mason: [['Runner', 'RB', 'PHI', 'RB'], ['Backup', 'RB', 'MIN', 'BN']]}},
  proj: {week: 16, teams: {evan: {Starter: 6, Flex: 15, Wideout: 13.4, 'Tight end': 12,
    Reserved: 99, Started: 90, 'Already playing': 2, 'Other passer': 30}, mason: {Runner: 7, Backup: 12}}}
};
const advice = (s = season, f = feed) => lineupAdvice(s, 'evan', f, now);
const before = JSON.stringify(season);
const a = advice();
assert.equal(a.moves.length, 1);
assert.equal(a.moves[0].start, 'Wideout');
assert.equal(a.moves[0].sit, 'Starter');
assert.deepEqual(a.moves[0].steps, ['Move Flex from FLEX to RB.']);
assert.equal(a.gain, 7.4);
assert.equal(JSON.stringify(season), before);
assert.equal(lineupAdvice(season, 'mason', feed, now).moves[0].start, 'Backup');
assert.equal(lineupAdvice(season, null, feed, now).state, 'profile');

const changed = structuredClone(season);
changed.rosters.eligible = {evan: {Wideout: ['RB', 'WR']}};
assert.equal(advice(changed).moves[0].steps.length, 0);
changed.rosters.status = {evan: {Wideout: 'O', Starter: 'Q'}};
assert.equal(advice(changed).moves[0].start, 'Tight end');
assert.match(advice(changed, null).warnings.join(' '), /questionable/);
changed.rosters.status.evan['Tight end'] = 'D';
assert.equal(advice(changed).moves.length, 0);
delete changed.rosters.status.evan['Tight end'];
changed.rosters.teams.evan[0][2] = 'SF';
assert.equal(advice(changed).moves.length, 0); // Missing from the schedule doesn't prove a bye.
changed.rosters.byes = {evan: {Starter: 16}};
delete changed.proj.teams.evan.Starter;
assert.equal(advice(changed).gain, 12);
assert.match(advice(changed, null).warnings.join(' '), /bye/);

for (const [s, f] of [
  [{...season, inProgress: false}, feed], [{...season, currentWeek: 17}, feed],
  [{...season, proj: {...season.proj, week: 15}}, feed], [season, {...feed, stale: true}],
  [season, {...feed, year: 2025}], [season, {...feed, games: []}],
  [season, {...feed, games: feed.games.map(g => ({...g, state: 'in'}))}]
]) assert.equal(advice(s, f).moves.length, 0);
assert.equal(lineupAdvice(season, 'evan', feed, now + 3600000).state, 'locked');
console.log('PASS: legal PPR moves, FLEX, manager isolation, locks, injury and bye warnings, missing and stale data');
