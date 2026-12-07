// Run: node --test tools/realm/check-deeds.cjs (Node 22+).
const {test} = require('node:test');
const assert = require('node:assert/strict');
const core = import('../../js/core/realm-deeds.js');
const view = import('../../js/views/realm-deeds.js');
const MON = Date.UTC(2026, 11, 7), DAY = 86400000, WEEK = 7 * DAY;
const realm = (castle = 4) => ({
  b: [{t: 'keep', l: castle, u: MON + DAY}, {t: 'mine', l: 3}, {t: 'farm', l: 4}, {t: 'wall', l: 8}, {t: 'camp', l: 0, u: MON + DAY}],
  tp: 130, ar: {footman: 10}, q: [['archer', 2]], r: {gold: 2500, grain: 340},
  rd: [
    {id: 'prior', vs: 'bot:one', at: MON - 1, st: 3, pc: 100, lt: [50, 50]},
    {id: 'first', vs: 'bot:one', at: MON, st: 3, pc: 100, lt: [1200, 200]},
    {id: 'second', vs: 'p:m_rival', at: MON + 1, st: 2, pc: 80, lt: [600, 100]},
    {id: 'example', vs: 'bot:one', at: MON + 1, st: 3, pc: 100, lt: [900, 900], ex: true},
    {id: 'campaign', vs: 'exp:one', at: MON + 1, st: 3, pc: 100, lt: [900, 900]},
    {id: 'future', vs: 'bot:one', at: MON + WEEK, st: 3, pc: 100, lt: [900, 900]},
    {id: 'second', vs: 'p:m_rival', at: MON + 1, st: 2, pc: 80, lt: [600, 100]}
  ]
});

test('renders existing realm progress without mutating; only completed non-wall building levels count', async () => {
  const {deedBoard} = await core, s = realm(), copy = structuredClone(s);
  const b = deedBoard(s, MON + 2);
  assert.deepEqual(s, copy);
  assert.equal(b.deedCount, 0);
  assert.deepEqual(b.deeds.map(d => [d.id, d.progress, d.ready]), [
    ['castle1', 4, true], ['works1', 7, false], ['conquest1', 2, true], ['glory1', 130, true]
  ]);
});

test('claims tiers in order once; not-yet-built, invalid and repeated claims do not write anything else', async () => {
  const {claimDeed, deedBoard} = await core, s = realm(), copy = structuredClone(s);
  assert.equal(claimDeed(s, 'castle2', MON + 2), false);
  assert.equal(claimDeed(s, 'works1', MON + 2), false);
  assert.equal(claimDeed(s, '__proto__', MON + 2), false);
  assert.deepEqual(s, copy);
  assert.equal(claimDeed(s, 'castle1', MON + 2), true);
  assert.equal(claimDeed(s, 'castle1', MON + 2), false);
  assert.equal(claimDeed(s, 'castle2', MON + 2), true);
  assert.equal(claimDeed(s, 'castle3', MON + 2), false);
  assert.equal(deedBoard(s, MON + 2).deedCount, 2);
  const {deeds, ...original} = s;
  assert.deepEqual(original, copy);
  assert.deepEqual(deeds.a, ['castle1', 'castle2']);
});

test('rotates two UTC weekly contracts and counts only eligible current-week recorded attacks', async () => {
  const {deedBoard, deedWeekOf, nextDeedWeekAt, claimDeed} = await core;
  const now = MON + 2, s = realm();
  assert.equal(deedWeekOf(MON) - deedWeekOf(MON - 1), 1);
  assert.equal(nextDeedWeekAt(now), MON + WEEK);
  const expected = {victory: 2, stars: 5, damage: 180, loot: 2100};
  const b = deedBoard(s, now);
  for (const contract of b.contracts) {
    assert.equal(contract.progress, expected[contract.id.split(':')[1]]);
    assert.equal(contract.ready, true);
    assert.equal(claimDeed(realm(2), contract.id, now), false);
    assert.equal(claimDeed(s, contract.id, now), true);
    assert.equal(claimDeed(s, contract.id, now), false);
    assert.equal(claimDeed(s, contract.id, MON + WEEK), false);
  }
  assert.equal(deedBoard(s, now).weekMarks, 2);
  const later = deedBoard(s, MON + WEEK + 2);
  assert.equal(later.weekMarks, 0);
  assert.notDeepEqual(b.contracts.map(d => d.title), later.contracts.map(d => d.title));
  assert(later.contracts.every(c => !c.ready && c.progress < c.goal));
});

test('state cleanup and cross-device merge are canonical, bounded and idempotent', async () => {
  const {cleanDeeds, mergeDeeds, deedBoard, claimDeed} = await core, values = {};
  for (let i = 0; i < 40; i++) {
    const now = MON + i * WEEK + 2, s = realm();
    s.rd = s.rd.slice(1, 3).map(r => ({...r, at: now}));
    const b = deedBoard(s, now);
    assert.equal(claimDeed(s, b.contracts[0].id, now), true);
    Object.assign(values, s.deeds.w);
  }
  const mixed = JSON.parse('{"a":["castle1","castle1","wat"],"w":{"__proto__":["victory"],"10":["wat"]}}');
  assert.deepEqual(cleanDeeds(mixed), {a: ['castle1'], w: {}});
  const merged = mergeDeeds({a: ['castle1'], w: values}, {a: ['works1']});
  assert.equal(Object.keys(merged.w).length, 26);
  assert.deepEqual(merged.a, ['castle1', 'works1']);
  assert.deepEqual(merged, mergeDeeds(merged, merged));
});

test('sheet reports locked contracts, handles owner click, and never accepts non-owner action', async () => {
  const {deedsHTML, bindDeeds} = await view, s = realm(2), now = MON + 2;
  const html = deedsHTML(s, now);
  assert.match(html, /Weekly contracts/);
  assert.match(html, /Raise your Castle to level 3/);
  assert.match(html, /Claim Seat of Power/);
  const el = new EventTarget(), button = {dataset: {rlClaimDeed: 'castle1'}};
  el.contains = n => n === button;
  const hit = () => {
    const e = new Event('click');
    Object.defineProperty(e, 'target', {value: {closest: () => button}});
    el.dispatchEvent(e);
  };
  let owner = false, changes = 0;
  const stop = bindDeeds(el, {getRealm: () => s, onChange: () => changes++, canClaim: () => owner, clock: () => now});
  hit();
  assert.equal(changes, 0);
  assert.equal(s.deeds, undefined);
  owner = true;
  hit(); hit();
  assert.equal(changes, 1);
  assert.match(deedsHTML(s, now), /1 \/ 16/);
  stop();
  button.dataset.rlClaimDeed = 'glory1';
  hit();
  assert.equal(changes, 1);
});
