// Keepfall Deeds: optional cosmetic claims based on saved village progress and ordinary raid results.
// No gold, ale, glory, timers, army state, or raid results are changed by this module.
const DAY = 86400000, WEEK = DAY * 7, MONDAY = Date.UTC(1970, 0, 5);
const KEEP_WEEKS = 26;
const count = (v, max) => typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0;
const safeObj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
const distinct = a => [...new Set(a)];
const cmp = (a, b) => Number(a) - Number(b);
export const deedWeekOf = (now = Date.now()) => Math.floor((now - MONDAY) / WEEK);
export const nextDeedWeekAt = (now = Date.now()) => MONDAY + (deedWeekOf(now) + 1) * WEEK;

const DEEDS = [
  {key: 'castle', title: 'Seat of Power', unit: 'Castle level', tiers: [2, 4, 6, 8]},
  {key: 'works', title: 'Master of Works', unit: 'finished building levels (not walls or the Castle)', tiers: [8, 20, 40, 65]},
  {key: 'conquest', title: 'Banner of Conquest', unit: 'three-star attacks in your Chronicle', tiers: [1, 3, 7, 15]},
  {key: 'glory', title: 'House Renown', unit: 'Glory', tiers: [24, 120, 350, 700]}
];
const CONTRACTS = [
  {key: 'victory', title: 'Raise the Standard', unit: 'attacks with at least one star', goal: 2},
  {key: 'stars', title: 'Star of the March', unit: 'raid stars earned', goal: 4},
  {key: 'damage', title: 'Breaking the Line', unit: 'total destruction percentage points', goal: 120},
  {key: 'loot', title: 'The Spoils Ledger', unit: 'Gold and Ale looted, combined', goal: 2000}
];
const DEED_IDS = DEEDS.flatMap(d => d.tiers.map((_, i) => d.key + (i + 1)));
const contractIds = w => {
  const i = ((w % CONTRACTS.length) + CONTRACTS.length) % CONTRACTS.length;
  return [CONTRACTS[i], CONTRACTS[(i + 1) % CONTRACTS.length]].map(c => c.key);
};
const keysFor = (ids, v) => ids.filter(k => Array.isArray(v) && v.includes(k));
const validWeek = k => /^(0|[1-9]\d{0,5})$/.test(k);

export function cleanDeeds(v) {
  v = safeObj(v);
  const a = keysFor(DEED_IDS, v.a), src = safeObj(v.w);
  const w = Object.fromEntries(Object.keys(src).filter(k => validWeek(k) && keysFor(contractIds(+k), src[k]).length)
    .sort(cmp).slice(-KEEP_WEEKS).map(k => [k, keysFor(contractIds(+k), src[k])]));
  return {a, w};
}

export function mergeDeeds(a, b) {
  const l = cleanDeeds(a), r = cleanDeeds(b);
  return cleanDeeds({
    a: distinct([...l.a, ...r.a]),
    w: Object.fromEntries(distinct([...Object.keys(l.w), ...Object.keys(r.w)]).map(k =>
      [k, distinct([...(l.w[k] || []), ...(r.w[k] || [])])]))
  });
}

function attacks(s, now) {
  const seen = new Set();
  return (Array.isArray(s?.rd) ? s.rd : []).filter(r => {
    if (!r || r.ex || typeof r.id !== 'string' || !r.id || seen.has(r.id) || !/^(bot:|p:)/.test(String(r.vs))
      || typeof r.at !== 'number' || !Number.isFinite(r.at) || r.at <= 0 || r.at > now) return false;
    seen.add(r.id); return true;
  });
}

export function deedBoard(s, now = Date.now()) {
  const saved = cleanDeeds(s?.deeds), week = deedWeekOf(now);
  // l is the current finished level; u is the finish time for the next one.
  const buildings = Array.isArray(s?.b) ? s.b : [];
  const castle = count(buildings.find(b => b?.t === 'keep')?.l, 8);
  const raids = attacks(s, now), weekStart = nextDeedWeekAt(now) - WEEK;
  const thisWeek = raids.filter(r => r.at >= weekStart);
  const starsOf = r => count(r.st, 3);
  const amount = {
    castle,
    works: buildings.filter(b => b && typeof b.t === 'string' && b.t !== 'wall' && b.t !== 'keep').reduce((n, b) => n + count(b.l, 10), 0),
    conquest: raids.filter(r => starsOf(r) === 3).length,
    glory: count(s?.tp, 100000000),
    victory: thisWeek.filter(r => starsOf(r) >= 1).length,
    stars: thisWeek.reduce((n, r) => n + starsOf(r), 0),
    damage: thisWeek.reduce((n, r) => n + count(r.pc, 100), 0),
    loot: thisWeek.reduce((n, r) => n + (Array.isArray(r.lt) ? count(r.lt[0], 1000000) + count(r.lt[1], 1000000) : 0), 0)
  };
  const deeds = DEEDS.map(d => {
    const level = d.tiers.filter((_, i) => saved.a.includes(d.key + (i + 1))).length;
    const next = d.tiers.findIndex((_, i) => !saved.a.includes(d.key + (i + 1)));
    const tier = next < 0 ? d.tiers.length : next + 1;
    return {id: d.key + tier, title: d.title, unit: d.unit, tier, level, maxTier: d.tiers.length,
      progress: amount[d.key], goal: d.tiers[tier - 1], complete: next < 0, ready: next >= 0 && amount[d.key] >= d.tiers[next]};
  });
  const contracts = contractIds(week).map(k => {
    const c = CONTRACTS.find(x => x.key === k), complete = (saved.w[week] || []).includes(k);
    return {id: week + ':' + k, title: c.title, unit: c.unit, progress: amount[k], goal: c.goal,
      complete, ready: !complete && castle >= 3 && amount[k] >= c.goal};
  });
  return {deeds, contracts, castle, week, deedCount: saved.a.length, maxDeeds: DEED_IDS.length,
    weekMarks: saved.w[week]?.length || 0,
    recentMarks: Object.entries(saved.w).reduce((n, [w, k]) => +w <= week && +w > week - KEEP_WEEKS ? n + k.length : n, 0),
    nextAt: nextDeedWeekAt(now)};
}

export function claimDeed(s, id, now = Date.now()) {
  if (!s || typeof s !== 'object' || typeof id !== 'string') return false;
  const {week, deeds, contracts} = deedBoard(s, now), saved = cleanDeeds(s.deeds);
  if (deeds.some(d => d.id === id && d.ready)) saved.a.push(id);
  else if (contracts.some(d => d.id === id && d.ready)) (saved.w[week] ||= []).push(id.split(':')[1]);
  else return false;
  s.deeds = cleanDeeds(saved);
  return true;
}
