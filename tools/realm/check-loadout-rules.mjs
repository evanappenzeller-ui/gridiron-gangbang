import assert from 'node:assert/strict';
import * as F from '../../js/core/realm.js';
import * as L from '../../js/core/realm-loadouts.js';

const now = 1800000000000;
function make(grain = 3000) {
  const s = F.fresh(now);
  s.b[0].l = 3; s.r.grain = grain; s.xo = {gold: 0, grain: 0};
  for (const [t, l] of [['barracks', 2], ['camp', 1]]) {
    const p = F.spotFor(s, t);
    s.b.push({i: s.nb++, t, l, x: p.x, y: p.y, u: 0});
  }
  return s;
}
const a = make();
a.ar = {footman: 2}; a.q = [['footman', 1]]; a.qs = now;
const active = JSON.stringify(a), p = L.planPreset(a, {footman: 3, archer: 2}, now);
assert(p.ok); assert.equal(p.need, 2); assert.equal(p.cost, 100);
assert.equal(JSON.stringify(a), active, 'the displayed price never mutates the realm');
const written = L.queuePreset(a, {footman: 3, archer: 2}, now + 1);
assert(written.ok); assert.equal(a.r.grain, 2900); assert.equal(a.qs, now);
assert.deepEqual(a.q, [['footman', 1], ['archer', 2]], 'add the missing units only, preserving the existing queue');
assert(!L.queuePreset(a, {footman: 3, archer: 2}, now).ok, 'a second tap does not queue duplicates');
const started = make();
assert(L.queuePreset(started, {footman: 2}, now).ok);
assert.equal(started.qs, now, 'an empty queue starts the normal timer');
for (const [realm, mix, reason] of [
  [make(45), {footman: 1, archer: 1}, /Ale/],
  [make(), {footman: 1, knight: 1}, /Barracks level 3/],
  [make(), {footman: F.armyRoom(make()) + 1}, /larger/],
  [F.fresh(now), {footman: 1}, /Castle/]
]) {
  const snapshot = JSON.stringify(realm), failure = L.queuePreset(realm, mix, now);
  assert(!failure.ok); assert.match(failure.why, reason);
  assert.equal(JSON.stringify(realm), snapshot, 'failed order does not mutate the realm');
}
const crowded = make(), max = F.armyRoom(crowded);
crowded.ar = {archer: max - 1};
const snapshot = JSON.stringify(crowded), blocked = L.queuePreset(crowded, {footman: 2}, now);
assert(!blocked.ok); assert.match(blocked.why, /full/i); assert.equal(JSON.stringify(crowded), snapshot);
assert.deepEqual(L.cleanMix({footman: 4.4, dragon: 2, archer: -1, knight: Infinity}), {footman: 4});
const st = new Map(), store = {getItem:k => st.get(k), setItem:(k,v) => st.set(k,v)};
assert(L.writePreset('m_evan', 0, {footman: 8}, store));
assert.equal(L.readPresets('m_evan', store)[0].footman, 8);
assert.equal(L.readPresets('m_mason', store)[0].footman, 6);
assert(L.writePreset('m_evan', 0, {}, store), 'an explicitly cleared starter stays empty');
assert.deepEqual(L.readPresets('m_evan', store)[0], {});
assert(!L.writePreset('m_evan', 3, {}, store));
assert(!L.writePreset('', 0, {footman: 200}, store));
assert(!L.writePreset('m_evan', 0, {}, {getItem: () => null, setItem: () => { throw Error('blocked'); }}));
console.log('PASS: Quick Train top-up, combined capacity/cost, Castle and troop gates, queue timer, no partial writes, and profile persistence');
