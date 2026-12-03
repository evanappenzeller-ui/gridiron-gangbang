// Blitz Breakout's challenges and levels (Dec 1 2026, Evan: "Add challenges to level up"), checked in node, no browser:
// core/blitz-challenges.js (the catalog, the curve, dealing, settle, swap), the tallies core/blitz.js counts on a run
// (staged runs on the real rules, clocks off), the three-key save, bank and moveRecord, the shop's level-only looks
// (core/blitz-shop.js), the leaderboard's level (core/blitz-board.js: it imports in node; a stand-in board) and that the
// run's rules are unchanged: seeded runs played side by side with the last js/core/blitz.js without the tallies (HEAD's,
// or the newest commit before them), compared every second.
// localStorage is a stand-in (a Map) that can be made to throw for a key, and counts its writes.
// Usage: node tools/blitz/check-challenges.cjs [--base=<git rev for the rules' comparison>] [--verbose]
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {pathToFileURL} = require('node:url');

const ROOT = path.resolve(__dirname, '../..');
const arg = (k, d) => { const a = process.argv.find(x => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const VERBOSE = process.argv.includes('--verbose');
const HEAD_COPY = path.join(ROOT, 'js/core/.blitz-head-check.js'); // (beside realm-active.js, so its import resolves)
const dropCopy = () => { try { fs.unlinkSync(HEAD_COPY); } catch (_) {} };
process.on('exit', dropCopy);

// ---------------------------------------------------------------- localStorage, a stand-in
const store = new Map();
const LS = {
  fail: null,   // (key) => true: setItem throws for it (QuotaExceededError)
  sets: 0, removes: 0,
  getItem(k) { return store.has(String(k)) ? store.get(String(k)) : null; },
  setItem(k, v) { k = String(k); if (this.fail && this.fail(k)) throw Object.assign(new Error('quota'), {name: 'QuotaExceededError'}); this.sets++; store.set(k, String(v)); },
  removeItem(k) { this.removes++; store.delete(String(k)); },
  clear() { store.clear(); },
  key(i) { return [...store.keys()][i] ?? null; },
  get length() { return store.size; }
};
globalThis.localStorage = LS;
const reset = () => { store.clear(); LS.fail = null; LS.sets = 0; LS.removes = 0; };
const snap = () => Object.fromEntries([...store.entries()].sort());

// ---------------------------------------------------------------- a tiny harness: every check runs, failures are listed
const fails = [];
let checks = 0;
const areas = new Set();
async function t(area, name, fn) {
  checks++; areas.add(area);
  try { await fn(); } catch (e) {
    fails.push(`${area}: ${name}`);
    console.log(`FAIL ${area}: ${name}\n  ${String(e && e.stack || e).split('\n').slice(0, 6).join('\n  ')}`);
  }
}
function rngOf(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let x = a; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
}

// ---------------------------------------------------------------- the spec's tables (challenges-spec.md, sections 1 and 4)
const SPEC = {
  drive: ['yards', 'run', 'Go {n} yards in one run', 'Go {n} yds in a run', [250, 500, 900, 1500, 2200], 1, 'yd'],
  haul: ['yards', 'all', 'Go {n} yards in all', 'Go {n} yds in all', [1000, 2500, 5000, 8000, 12000], 1, 'yd'],
  grab: ['coins', 'run', 'Grab {n} coins in one run', 'Grab {n} coins in a run', [30, 60, 100, 150, 220], 1, 'coins'],
  purse: ['coins', 'all', 'Grab {n} coins in all', 'Grab {n} coins in all', [200, 450, 800, 1300, 2000], 1, 'coins'],
  sweep: ['coins', 'run', 'Clear {n} coin patterns in one run', 'Clear {n} coin patterns', [2, 4, 7, 10, 14], 2, 'sweep'],
  dodge: ['fire', 'run', 'Dodge {n} flaming footballs in one run', 'Dodge {n} footballs in a run', [3, 6, 10, 16, 24], 1, 'dodge'],
  dodges: ['fire', 'all', 'Dodge {n} flaming footballs in all', 'Dodge {n} footballs in all', [12, 25, 45, 70, 100], 1, 'dodge'],
  skim: ['chains', 'run', 'Skim past {n} chains in one run', 'Skim {n} chains in a run', [2, 4, 7, 10, 14], 2, 'skim'],
  rides: ['rides', 'run', 'Pick up {n} rides in one run', 'Pick up {n} rides in a run', [1, 2, 3, 4, 5], 1, 'rides'],
  wrecks: ['rides', 'all', 'Wreck {n} rides in all', 'Wreck {n} rides in all', [1, 3, 5, 8, 12], 2, 'wrecks'],
  hops: ['rides', 'all', 'Hop {n} times on the ATV or the Muscle Car', 'Hop {n} times on a ride', [8, 15, 25, 40, 60], 2, 'hops'],
  lines: ['line', 'all', 'Get past the first-down line {n} times', 'Beat the line {n} times', [1, 1, 2, 3, 5], 7, 'lines'],
  air: ['style', 'run', 'Fly {n} yards in one flight without landing', 'Fly {n} yds without landing', [75, 150, 250, 400, 600], 1, 'air'],
  turf: ['style', 'run', 'Run {n} yards on the turf in one run', 'Run {n} yds on the turf', [40, 100, 200, 350, 550], 2, 'turf']
};
const ONE = {rides: ['Pick up a ride in one run', 'Pick up a ride'], wrecks: ['Wreck a ride', 'Wreck a ride'],
  lines: ['Get past the first-down line once', 'Beat the line once']};
const HELP = {
  drive: "A Head Start's yards don't count.", haul: "A Head Start's yards don't count.",
  grab: "Coins you pick up. Not a Head Start's, nor a level's reward.", purse: "Coins you pick up. Not a Head Start's, nor a level's reward.",
  sweep: 'Every coin of a pattern, none left behind.',
  dodge: "Counts once it's flown past you, not while you're blinking.", dodges: "Counts once it's flown past you, not while you're blinking.",
  skim: 'Fly within a hand of a chain without touching it.', rides: 'Crates give rides.', wrecks: 'A ride wrecks when it takes a hit for you.',
  hops: 'Tap to hop on the ATV or the Muscle Car.', lines: 'Every beam of it gone off without touching you or blinking through you. It comes from 267 yards on.',
  air: 'On foot, from leaving the turf to landing. A ride or a Second Wind starts it over.', turf: 'Feet on the turf, not on a ride.'
};
// level: [title, XP to reach, coins, head, wind, item]
const LEVELS = [null,
  ['Walk-On', 0, 0, 0, 0, null], ['Camp Body', 200, 200, 0, 0, null], ['Practice Squad', 500, 250, 1, 0, null],
  ['Scout Team', 900, 300, 0, 0, null], ['Special Teams', 1400, 350, 0, 0, 'suit:silver'], ['Backup', 2000, 400, 0, 0, null],
  ['Rotation', 2700, 450, 0, 1, null], ['Starter', 3500, 500, 0, 0, null], ['Playmaker', 4400, 550, 2, 0, null],
  ['Captain', 5400, 600, 0, 0, 'flame:comet'], ['Pro Bowler', 6500, 650, 0, 0, null], ['All-Pro', 7700, 700, 1, 1, null],
  ['Game Changer', 8900, 750, 0, 0, null], ['Superstar', 10100, 800, 0, 0, null], ['MVP', 11300, 850, 0, 0, 'suit:glacier'],
  ['Champion', 12500, 900, 0, 0, null], ['Repeat Champ', 13700, 950, 0, 2, null], ['Legend', 14900, 1000, 0, 0, null],
  ['Ring of Honor', 16100, 1000, 0, 0, null], ['Hall of Famer', 17300, 1000, 0, 0, 'flame:nova']];
const BANNED = /mission|joyride|barry|\bstars?\b/i;

(async () => {
  const t0 = Date.now();
  const imp = p => import(pathToFileURL(path.join(ROOT, p)).href);
  const B = await imp('js/core/blitz.js');
  const CH = await imp('js/core/blitz-challenges.js');
  const SHOP = await imp('js/core/blitz-shop.js');

  // the rules before the tallies: HEAD's js/core/blitz.js, or the newest commit's that has no tallyOf (once they're committed)
  let base = arg('base', ''), H = null, headSrc = null;
  const git = (...a) => execFileSync('git', a, {cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26});
  try {
    const revs = base ? [base] : ['HEAD', ...git('log', '--format=%H', '-n', '30', '--', 'js/core/blitz.js').split('\n').filter(Boolean)];
    for (const r of revs) { const src = git('show', `${r}:js/core/blitz.js`); if (base || !/export function tallyOf/.test(src)) { base = r; headSrc = src; break; } }
  } catch (e) { headSrc = null; }
  if (headSrc) {
    try { fs.writeFileSync(HEAD_COPY, headSrc); H = await import(pathToFileURL(HEAD_COPY).href + '?v=' + Date.now()); } finally { dropCopy(); }
  }

  const AT = new Date(2026, 11, 3, 12), DAY = B.dayNumber(AT); // (Dec 3 2026: day 3)
  const put = (key, {main, shop, ch} = {}) => {
    if (main !== undefined) store.set(B.storageKey(key), JSON.stringify(main));
    if (shop !== undefined) store.set(B.shopKey(key), JSON.stringify(shop));
    if (ch !== undefined) store.set(B.chKey(key), JSON.stringify(ch));
  };
  const MAIN = (o = {}) => ({best: 0, coins: 0, runs: 0, coinsBest: 0, days: {}, ...o});
  const SH = (o = {}) => ({own: [], suit: 'home', flame: 'classic', mag: 0, head: 0, wind: 0, useHead: true, ...o});
  const CHR = (o = {}) => ({v: 1, xp: 0, lv: 1, n: 0, sw: 0, a: [null, null, null], last: ['', '', ''], ...o});
  const slot = (id, t = 1, p = 0) => ({id, t, p});
  const fam = id => CH.CATALOG[id].f;
  // a finished run as bank and settle read it (core/blitz.js tallyOf): yd his own yards (head: a Head Start's on top)
  const fake = ({yd = 0, head = 0, coins = 0, sweep = 0, dodge = 0, skim = 0, hops = 0, lines = 0, air = 0, turf = 0, rides = 0, wrecks = 0} = {}) => ({
    dist: (yd + head) * B.YD + 6, headYd: head, coins, vehicles: rides, crashes: wrecks,
    tally: {c: coins, sweep, dodge, skim, hops, lines, air: air * B.YD + 6, turf: turf * B.YD + 6}});
  const GIANT = () => fake({yd: 99999, coins: 99999, sweep: 9999, dodge: 9999, skim: 9999, hops: 9999, lines: 9999, air: 9999, turf: 9999, rides: 999, wrecks: 999});

  // =================================================================== 1. Catalog
  await t('catalog', '14 unique ids in 7 families, as tabled (family, kind, measure, min level, targets)', () => {
    assert.deepEqual(CH.ORDER, Object.keys(SPEC));
    assert.equal(new Set(CH.ORDER).size, 14);
    assert.deepEqual([...CH.FAMILIES].sort(), ['chains', 'coins', 'fire', 'line', 'rides', 'style', 'yards']);
    for (const [id, [f, k, , , n, min, m]] of Object.entries(SPEC)) {
      const c = CH.CATALOG[id];
      assert.deepEqual({f: c.f, k: c.k, m: c.m, min: c.min, n: c.n}, {f, k, m, min, n}, id);
      // (they rise, strictly over the tiers it can be dealt at: the line, from level 7, starts at tier 3)
      for (let i = 1; i < 5; i++) assert.ok(c.n[i] > c.n[i - 1] || (i < CH.tierFor(c.min) && c.n[i] >= c.n[i - 1]), `${id}: targets rise`);
    }
  });
  await t('catalog', 'wording: full and short at every tier as tabled, the singular forms, no {n} left, short at most 27', () => {
    for (const [id, [, , full, short, n]] of Object.entries(SPEC)) for (let tier = 1; tier <= 5; tier++) {
      const s = slot(id, tier), num = n[tier - 1].toLocaleString('en-US');
      const want = num === '1' && ONE[id] ? ONE[id] : [full.replace('{n}', num), short.replace('{n}', num)];
      assert.equal(CH.wordOf(s), want[0], `${id} T${tier}`);
      assert.equal(CH.wordOf(s, true), want[1], `${id} T${tier} short`);
      assert.ok(!/\{n\}/.test(CH.wordOf(s) + CH.wordOf(s, true)));
      assert.ok(CH.wordOf(s, true).length <= 27, `${id} T${tier}: "${CH.wordOf(s, true)}" is ${CH.wordOf(s, true).length}`);
    }
    assert.equal(CH.wordOf(slot('haul', 5)), 'Go 12,000 yards in all');
    assert.equal(CH.targetOf(slot('drive', 3)), 900);
  });
  await t('catalog', 'help lines as written; no mission, Joyride, Barry or stars in any wording, help or title', () => {
    for (const id of CH.ORDER) {
      assert.equal(CH.helpOf(slot(id)), HELP[id], id);
      for (let tier = 1; tier <= 5; tier++) for (const w of [CH.wordOf(slot(id, tier)), CH.wordOf(slot(id, tier), true)]) assert.ok(!BANNED.test(w), w);
      assert.ok(!BANNED.test(HELP[id]));
    }
    for (let L = 1; L <= 40; L++) assert.ok(!BANNED.test(CH.titleOf(L)));
  });
  await t('catalog', 'every level and any two other slots leave at least 3 candidates past the last-held rule (never empty)', () => {
    for (let L = 1; L <= 6; L++) {
      const ok = CH.ORDER.filter(id => CH.CATALOG[id].min <= L);
      for (const a of ok) for (const b of ok) {
        if (fam(a) === fam(b)) continue;
        for (const last of ['', ...CH.ORDER]) {
          const cands = ok.filter(id => fam(id) !== fam(a) && fam(id) !== fam(b) && id !== last);
          assert.ok(cands.length >= 3, `L${L} others ${a},${b} last ${last}: ${cands.length}`);
        }
      }
    }
  });
  await t('catalog', 'valueOf reads each measure from a tally', () => {
    const m = {yd: 1, coins: 2, sweep: 3, dodge: 4, skim: 5, rides: 6, wrecks: 7, hops: 8, lines: 9, air: 10, turf: 11};
    for (const [id, s] of Object.entries(SPEC)) assert.equal(CH.valueOf(id, m), m[s[6]], id);
    assert.equal(CH.valueOf('drive', null), 0);
  });

  // =================================================================== 2. Curve
  await t('curve', 'need, xpAt and levelOf round-trip for levels 1-60', () => {
    let at = 0;
    for (let L = 1; L <= 60; L++) {
      assert.equal(CH.need(L), Math.min(1200, 100 + 100 * L));
      assert.equal(CH.xpAt(L), at, `xpAt(${L})`);
      assert.equal(CH.levelOf(at), L);
      if (L > 1) assert.equal(CH.levelOf(at - 1), L - 1);
      assert.equal(CH.levelOf(at + CH.need(L) - 1), L);
      at += CH.need(L);
    }
    assert.equal(CH.levelOf(0), 1);
    assert.equal(CH.levelOf(1e7), CH.levelOf(1e7)); // (no runaway)
  });
  await t('curve', 'titles, XP, coins and gifts as tabled (21+: Hall of Famer, 1,000, every fifth from 25 a Head Start and a Second Wind)', () => {
    for (let L = 1; L <= 20; L++) {
      const [title, xp, coins, head, wind, item] = LEVELS[L];
      assert.equal(CH.titleOf(L), title); assert.equal(CH.xpAt(L), xp, `L${L} xp`);
      assert.deepEqual(CH.rewardsOf(L), {coins, head, wind, item}, `L${L}`);
    }
    for (let L = 21; L <= 60; L++) {
      assert.equal(CH.titleOf(L), 'Hall of Famer');
      assert.equal(CH.xpAt(L), 17300 + 1200 * (L - 20));
      const g = L % 5 === 0 ? 1 : 0;
      assert.deepEqual(CH.rewardsOf(L), {coins: 1000, head: g, wind: g, item: null}, `L${L}`);
    }
    assert.equal(CH.TITLES.length, 20);
    for (const ti of CH.TITLES) assert.ok(ti.length <= 14, ti);
    assert.deepEqual(CH.XP, [100, 150, 200, 250, 300]);
    const tiers = [1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 5, 5];
    tiers.forEach((tier, i) => assert.equal(CH.tierFor(i + 1), tier, `tierFor(${i + 1})`));
    assert.equal(CH.tierFor(99), 5);
  });
  await t('curve', 'brute force: no run (three completions at the level\'s tier) gains two levels, levels 1-60', () => {
    for (let L = 1; L <= 60; L++) {
      const gain = 3 * CH.XP[CH.tierFor(L) - 1];
      for (let xp = CH.xpAt(L); xp < CH.xpAt(L + 1); xp++) assert.ok(CH.levelOf(xp + gain) <= L + 1, `L${L} xp ${xp} + ${gain}`);
    }
  });

  // =================================================================== 3. Deal
  await t('deal', 'the starter trio: Go 250 yds in a run, Grab 30 coins in a run, Dodge 3 footballs in a run', () => {
    const st = CH.state(null, 'g_a');
    assert.deepEqual(st.a, [slot('drive'), slot('grab'), slot('dodge')]);
    assert.deepEqual(st.a.map(x => CH.wordOf(x, true)), ['Go 250 yds in a run', 'Grab 30 coins in a run', 'Dodge 3 footballs in a run']);
    assert.deepEqual({xp: st.xp, lv: st.lv, n: st.n, sw: st.sw, last: st.last}, {xp: 0, lv: 1, n: 0, sw: 0, last: ['', '', '']});
    assert.deepEqual(CH.state(CHR(), 'm_other').a, st.a); // (whoever it is)
  });
  await t('deal', 'the same key and record give the same state (also after a JSON round trip); state of a state is itself', () => {
    const rnd = rngOf(7);
    for (let k = 0; k < 300; k++) {
      const L = 1 + Math.floor(rnd() * 30), rec = CHR({xp: CH.xpAt(L), lv: L, n: 1 + Math.floor(rnd() * 1e6), a: [null, null, null], last: [CH.ORDER[k % 14], '', '']});
      const key = 'g_' + k.toString(16), a = CH.state(rec, key), b = CH.state(JSON.parse(JSON.stringify(rec)), key);
      assert.deepEqual(a, b);
      assert.deepEqual(CH.state(a, key), a);
      assert.deepEqual(CH.state(JSON.parse(JSON.stringify(a)), key), a);
    }
  });
  await t('deal', 'different keys diverge over 50 deals', () => {
    const seq = key => { let ch = CHR({xp: 100, n: 1, a: [slot('drive'), slot('grab'), slot('dodge')]}); const out = [];
      for (let k = 0; k < 50; k++) { const i = k % 3; ch = {...ch, a: ch.a.map((x, j) => (j === i ? null : x))}; ch = CH.state(ch, key); out.push(ch.a[i].id); }
      return out; };
    const a = seq('m_evan'), b = seq('m_mason'), c = seq('g_61');
    assert.notDeepEqual(a, b); assert.notDeepEqual(a, c); assert.notDeepEqual(b, c);
    assert.deepEqual(seq('m_evan'), a);
    assert.ok(new Set(a).size >= 5, `m_evan's 50 deals use ${new Set(a).size} challenges`);
  });
  await t('deal', '2,000 deals at each level 1-40: three families, never last[i], min level, the level\'s tier, n counts', () => {
    const rnd = rngOf(11);
    for (let L = 1; L <= 40; L++) {
      const ok = CH.ORDER.filter(id => CH.CATALOG[id].min <= L);
      for (let k = 0; k < 2000; k++) {
        const a = [null, null, null];
        const keep = Math.floor(rnd() * 3); // slots kept (0-2); the rest empty
        const order = [0, 1, 2].sort(() => rnd() - 0.5);
        for (const i of order.slice(0, keep)) {
          const free = ok.filter(id => !a.some(x => x && fam(x.id) === fam(id)));
          a[i] = slot(free[Math.floor(rnd() * free.length)], CH.tierFor(Math.ceil(rnd() * L)), Math.floor(rnd() * 50));
        }
        const last = [0, 1, 2].map(() => (rnd() < 0.8 ? CH.ORDER[Math.floor(rnd() * 14)] : ''));
        const n = 1 + Math.floor(rnd() * 1e8), rec = CHR({xp: CH.xpAt(L), lv: L, n, a, last}), key = `g_${L}_${k}`;
        const st = CH.state(rec, key);
        assert.equal(st.a.length, 3);
        assert.equal(new Set(st.a.map(x => fam(x.id))).size, 3, `L${L} #${k}: families`);
        let dealt = 0;
        st.a.forEach((x, i) => {
          if (a[i]) { assert.deepEqual(x, a[i]); return; }
          dealt++;
          assert.ok(CH.CATALOG[x.id].min <= L, `L${L}: ${x.id} is from level ${CH.CATALOG[x.id].min}`);
          assert.notEqual(x.id, last[i], `L${L} #${k}: slot ${i} dealt back ${x.id}`);
          assert.deepEqual({t: x.t, p: x.p}, {t: CH.tierFor(L), p: 0});
        });
        assert.equal(st.n, n + dealt);
      }
    }
  });
  await t('deal', 'state() normalizes: unknown, repeated and second same-family slots dropped (and dealt again); any garbage gives three', () => {
    const st = CH.state(CHR({xp: 50, n: 3, a: [slot('bogus'), slot('grab', 1, 7), slot('purse', 1, 9)]}), 'g_n');
    assert.deepEqual(st.a[1], slot('grab', 1, 7));
    assert.notEqual(fam(st.a[2].id), 'coins'); assert.notEqual(st.a[0].id, 'bogus');
    const dup = CH.state(CHR({xp: 50, n: 3, a: [slot('drive', 1, 5), slot('drive', 1, 6), null]}), 'g_n');
    assert.deepEqual(dup.a[0], slot('drive', 1, 5)); assert.notEqual(dup.a[1].id, 'drive');
    for (const junk of [undefined, null, 7, 'x', [], {a: 'zzz'}, {a: [1, 'a', {id: 3}], last: 5, xp: -4, lv: 'q', n: NaN},
      {xp: 1e12, lv: 5000, n: 1e15, sw: -1, a: [{id: 'drive', t: 99, p: 1e12}, {id: 'DRIVE'}, {id: 'grab', t: 0, p: -5}]},
      {a: [{id: 'constructor', t: 1, p: 0}, {id: 'tostring', t: 1, p: 0}, {id: 'valueof', t: 1, p: 0}]}, {a: [{id: 'constructor', t: 1, p: 0}, slot('grab'), slot('rides')]}]) {
      const s = CH.state(junk, 'g_j');
      assert.equal(s.a.length, 3);
      assert.equal(new Set(s.a.map(x => fam(x.id))).size, 3, JSON.stringify(junk));
      s.a.forEach(x => { assert.ok(x.t >= 1 && x.t <= 5 && Number.isInteger(x.p) && x.p >= 0 && x.p <= 1e7); });
      assert.ok(s.xp >= 0 && s.xp <= 1e7 && s.lv >= 1 && s.lv <= 999 && s.n >= 0 && s.n <= 1e9 + 3);
      s.a.forEach(x => { assert.ok(Object.hasOwn(CH.CATALOG, x.id), x.id); CH.wordOf(x); CH.targetOf(x); }); // (never an Object.prototype name)
      CH.progress(s, {});
    }
  });
  await t('deal', 'cleanCh keeps the shape: whole numbers in range, three slots or null, three last ids', () => {
    const c = B.cleanCh({xp: 12.7, lv: 0, n: -3, sw: 4.2, a: [{id: 'drive', t: 7, p: 3.9}, {id: 'x'}, 'grab', {id: 'grab', t: 2, p: 1}], last: ['drive', 9, 'Ab']});
    assert.deepEqual(c, {v: 1, xp: 12, lv: 1, n: 0, sw: 4, a: [slot('drive', 5, 3), null, null], last: ['drive', '', '']});
    assert.deepEqual(B.cleanCh(null), CHR());
    assert.equal(B.cleanCh({lv: 1e6}).lv, 999);
    assert.equal(B.cleanCh({xp: 1e9}).xp, 1e7);
  });
  await t('deal', 'state() and load() never write (no setItem, no removeItem), whatever is stored', () => {
    reset();
    put('g_w', {main: MAIN({runs: 3}), shop: SH(), ch: CHR({xp: 500, lv: 3, n: 4, a: [null, slot('bogus'), slot('grab')]})});
    store.set(B.chKey('g_x'), '{not json');
    const before = snap(); LS.sets = 0; LS.removes = 0;
    for (const key of ['g_w', 'g_x', 'g_nobody']) { const r = B.load(key); CH.state(r.ch, key); CH.progress(CH.state(r.ch, key), B.tallyOf(B.newRun(1))); CH.canSwap(r.ch, DAY); }
    assert.equal(LS.sets + LS.removes, 0);
    assert.deepEqual(snap(), before);
  });
  await t('deal', 'progress: each slot against a run so far (run kind this run, all kind the total with it)', () => {
    const st = CH.state(CHR({xp: 1, n: 1, a: [slot('drive', 1, 900), slot('purse', 1, 150), slot('dodge', 2, 1)]}), 'g_p');
    const pr = CH.progress(st, B.tallyOf(fake({yd: 249, coins: 50, dodge: 6})));
    assert.deepEqual(pr.map(p => [p.target, p.value, p.total, p.done]), [[250, 249, 249, false], [200, 50, 200, true], [6, 6, 6, true]]);
  });

  // =================================================================== 4. Tallies, on the real rules (staged runs, clocks off)
  const DT = 1 / 60;
  const stage = ({seed = 1, vw = 260, opts = {}, veh = null} = {}) => {
    const s = B.newRun(seed, vw, opts);
    s.phase = 'run'; s.pt = 0; s.speed = B.speedAt(0);
    s.nextAt = Infinity; s.nextTok = Infinity; s.defT = 99; s.laserUntil = 0; s.ents = [];
    if (veh) { s.veh = {kind: veh, t: 0, jump: false}; s.vehicles = 1; }
    return s;
  };
  const go = (s, secs, held = false, each = null) => {
    for (let i = 0, n = Math.round(secs / DT); i < n; i++) { B.step(s, DT, typeof held === 'function' ? held(s, i) : held); if (each) each(s, i); }
    return s;
  };
  const hxOf = s => s.x + B.playerX(s.vw);
  const evs = (s, k) => s.ev.filter(e => e.k === k).length;
  const top = s => B.playerBody(s).reduce((a, c) => (c.y < a.y ? c : a));
  const ballAt = (s, y, ahead = 100, v = 300) => ({k: 'ball', y, t0: s.t - 2, warn: 1.35, lock: 0.3, fx: hxOf(s) + ahead, state: 'fly', v});
  const flat = (s, gap, ahead = 150, len = 100) => { const c = top(s); return {k: 'zap', x: hxOf(s) + ahead, y: c.y - (c.r + 5 + gap), len, ang: 0, spin: 0, t0: s.t}; };
  const volley = (s, ys) => { const v = ++s.vol; return ys.map((y, i) => ({k: 'laser', y, t0: s.t + i * 0.15, warn: 1.55, on: 0.95, v, last: i === ys.length - 1})); };
  const pattern = (s, pts) => { const g = {n: pts.length, got: 0, bad: 0}; return {g, coins: pts.map(([dx, y]) => ({k: 'coin', x: hxOf(s) + dx, y, g}))}; };
  const hover = y => s => s.p.y > y; // (hold to stay about y)

  await t('tallies', 'a new run counts nothing, and a run quit in the intro settles on zeros', () => {
    const s = B.newRun(3, 260);
    assert.deepEqual(s.tally, {c: 0, sweep: 0, dodge: 0, skim: 0, hops: 0, lines: 0, air: 0, turf: 0});
    assert.deepEqual({a0: s.a0, vol: s.vol, lineHit: s.lineHit}, {a0: -1, vol: 0, lineHit: 0});
    go(s, 0.3, true);
    assert.equal(s.phase, 'intro');
    assert.deepEqual(B.tallyOf(s), {yd: 0, coins: 0, sweep: 0, dodge: 0, skim: 0, rides: 0, wrecks: 0, hops: 0, lines: 0, air: 0, turf: 0});
    assert.equal(B.SKIM, 18);
  });
  await t('tallies', 'a ball flying past him (just over his helmet): dodge 1', () => {
    const s = stage(), c = top(s), e = ballAt(s, c.y - c.r - B.BALL[1] * B.SIZE - 2);
    s.ents.push(e); go(s, 1);
    assert.equal(s.phase, 'run'); assert.ok(e.past && !e.thru);
    assert.equal(s.tally.dodge, 1); assert.equal(B.tallyOf(s).dodge, 1);
  });
  await t('tallies', 'the same ball through him while he blinks (inv > 0): dodge 0', () => {
    const s = stage(); s.p.inv = 2;
    const e = ballAt(s, s.p.y - 20 * B.SIZE); s.ents.push(e); go(s, 1);
    assert.equal(s.phase, 'run'); assert.equal(e.thru, 1);
    assert.equal(s.tally.dodge, 0);
  });
  await t('tallies', 'a ball that passes over him while he blinks: dodge 0 (nothing counts in the safety: "not while you\'re blinking")', () => {
    const s = stage(); s.p.inv = 2;
    const c = top(s); s.ents.push(ballAt(s, c.y - c.r - B.BALL[1] * B.SIZE - 2)); go(s, 1);
    assert.equal(s.tally.dodge, 0);
  });
  await t('tallies', 'the same ball once the blinking is over: dodge 1', () => {
    const s = stage();
    const c = top(s); s.ents.push(ballAt(s, c.y - c.r - B.BALL[1] * B.SIZE - 2)); go(s, 1);
    assert.equal(s.tally.dodge, 1);
  });
  await t('tallies', 'a ball bursting on a ride: dodge 0, crashes 1 (wrecks 1)', () => {
    const s = stage({veh: 'buggy'}), e = ballAt(s, B.FLOOR - 17, 120);
    s.ents.push(e); go(s, 1.2);
    assert.equal(s.phase, 'run'); assert.equal(s.veh, null); assert.ok(e.dead);
    assert.equal(s.crashes, 1); assert.equal(s.tally.dodge, 0);
    assert.deepEqual([B.tallyOf(s).rides, B.tallyOf(s).wrecks], [1, 1]);
  });
  await t('tallies', 'a flat chain 10 units beyond the hit distance: skim 1 (the skim event)', () => {
    const s = stage(), z = flat(s, 10);
    const body = B.playerBody(s).map(c => ({...c, x: z.x})), [ax, ay, bx, by] = B.zapEnds(z, 0);
    assert.ok(Math.abs(Math.min(...body.map(c => B.segDist(c.x, c.y, ax, ay, bx, by) - c.r - 5)) - 10) < 1e-9, 'placed 10 beyond');
    s.ents.push(z); let skimEv = 0; go(s, 3, false, x => { skimEv += evs(x, 'skim'); x.ev.length = 0; });
    assert.equal(s.phase, 'run'); assert.equal(z.near, 2);
    assert.equal(s.tally.skim, 1); assert.equal(skimEv, 1);
  });
  await t('tallies', 'a flat chain 30 units beyond it: skim 0', () => {
    const s = stage(), z = flat(s, 30); s.ents.push(z); go(s, 3);
    assert.equal(s.phase, 'run'); assert.ok(!z.near); assert.equal(s.tally.skim, 0);
  });
  await t('tallies', 'a skimming chain while he blinks: skim 0', () => {
    const s = stage(); s.p.inv = 4; s.ents.push(flat(s, 10)); go(s, 3);
    assert.equal(s.phase, 'run'); assert.equal(s.tally.skim, 0);
  });
  await t('tallies', 'a spinner that skims, then hits the ride: skim 0 (and the ride wrecks)', () => {
    const s = stage({veh: 'buggy'}), z = {k: 'zap', x: hxOf(s) + 160, y: B.FLOOR - 30, len: 110, ang: 0, spin: 1.3, t0: s.t};
    s.ents.push(z); const seen = [undefined];
    go(s, 4, x => x.crashes > 0, () => { if (seen[seen.length - 1] !== z.near) seen.push(z.near); });
    assert.deepEqual(seen.slice(0, 3), [undefined, 1, 3], 'it skimmed before it hit');
    assert.equal(s.crashes, 1); assert.equal(s.phase, 'run');
    assert.equal(s.tally.skim, 0);
  });
  await t('tallies', 'a line volley survived (two rows): lines 1', () => {
    const s = stage(); s.ents.push(...volley(s, [120, 211])); go(s, 3.5);
    assert.equal(s.phase, 'run'); assert.equal(s.tally.lines, 1);
    assert.ok(!s.ents.some(e => e.k === 'laser'));
  });
  await t('tallies', 'a volley a Second Wind absorbed: lines 0 (its lineHit keeps it out, and so does blinking through its beam)', () => {
    for (const [zero, forget, want] of [[false, false, 0], [true, false, 0], [true, true, 0]]) {
      const s = stage({opts: {wind: 1}}), [row] = volley(s, [345]);
      s.ents.push(row); let tHit = -1;
      go(s, 3.5, x => x.winds > 0, x => {
        if (x.winds && tHit < 0) tHit = x.t;
        if (zero && tHit >= 0 && x.t - tHit > 0.3 && x.p.inv > 0) { x.p.inv = 0; if (forget) x.lineHit = 0; }
      });
      assert.equal(s.winds, 1); assert.equal(s.phase, 'run');
      assert.equal(s.tally.lines, want, `inv zeroed ${zero}, lineHit forgotten ${forget}`);
    }
  });
  await t('tallies', 'a volley whose beam he blinks through: lines 0', () => {
    const s = stage(); s.p.inv = 5; s.ents.push(...volley(s, [345])); go(s, 3.5);
    assert.equal(s.phase, 'run'); assert.equal(s.lineThru, 1); assert.equal(s.tally.lines, 0);
  });
  await t('tallies', 'a volley clear of him while he blinks: lines 1 (it never touched him)', () => {
    const s = stage(); s.p.inv = 5; s.ents.push(...volley(s, [120])); go(s, 3.5);
    assert.equal(s.lineThru, 0); assert.equal(s.tally.lines, 1);
  });
  await t('tallies', 'a whole pattern grabbed: sweep 1 (the sweep event once), c 5', () => {
    const s = stage(), {g, coins} = pattern(s, [0, 1, 2, 3, 4].map(i => [40 + 20 * i, 345]));
    s.ents.push(...coins); let sw = 0; go(s, 2, false, x => { sw += evs(x, 'sweep'); x.ev.length = 0; });
    assert.deepEqual([g.got, s.coins, s.tally.c, s.tally.sweep, sw], [5, 5, 5, 1, 1]);
  });
  await t('tallies', 'one coin missed: sweep 0', () => {
    const s = stage(), {g, coins} = pattern(s, [0, 1, 2, 3, 4].map(i => [40 + 20 * i, i === 2 ? 120 : 345]));
    s.ents.push(...coins); go(s, 2);
    assert.deepEqual([g.got, s.coins, s.tally.c, s.tally.sweep], [4, 4, 4, 0]);
  });
  await t('tallies', 'a pattern touched in a Head Start: sweep 0, and only the coins after it count', () => {
    const s = stage(); s.p.y = 200; s.p.ground = false; s.boostTo = s.dist + 60;
    const {g, coins} = pattern(s, Array.from({length: 8}, (_, i) => [20 + 18 * i, 175]));
    s.ents.push(...coins); let inBoost = 0, prev = 0;
    go(s, 1.5, hover(200), x => { if (x.boostTo) inBoost += x.coins - prev; prev = x.coins; });
    assert.equal(g.got, 8, 'all picked'); assert.equal(g.bad, 1);
    assert.ok(inBoost > 0 && inBoost < 8, `${inBoost} in the boost`);
    assert.equal(s.tally.c, 8 - inBoost); assert.equal(s.tally.sweep, 0);
  });
  await t('tallies', 'a Head Start run: c leaves out the boost\'s coins, ownYards = yards - 300, air leaves out the boost', () => {
    const s = B.newRun(5, 260, {head: 300});
    s.nextAt = Infinity; s.nextTok = Infinity; s.defT = 99;
    go(s, 0.7);
    assert.equal(s.phase, 'run'); assert.ok(s.boostTo > 0);
    const col = pattern(s, Array.from({length: 15}, (_, i) => [600, 150 + 15 * i]));
    s.ents.push(...col.coins);
    let inBoost = 0, prev = s.coins, endAt = -1, quit = null;
    go(s, 6, hover(200), x => {
      if (x.boostTo) inBoost += x.coins - prev; prev = x.coins;
      if (!quit && x.dist > 1200 && x.boostTo) quit = {...B.tallyOf(x), banked: x.coins};
      if (!x.boostTo && endAt < 0) { endAt = x.dist; const line = pattern(x, Array.from({length: 6}, (_, i) => [70 + 18 * i, 175])); x.ents.push(...line.coins); x.line = line.g; }
    });
    assert.ok(quit && quit.banked > 0, 'a moment mid-boost, with coins taken');
    assert.deepEqual({yd: quit.yd, coins: quit.coins, sweep: quit.sweep, air: quit.air, turf: quit.turf}, {yd: 0, coins: 0, sweep: 0, air: 0, turf: 0}, 'quit in the boost: zeros');
    assert.ok(inBoost > 0, 'coins taken in the boost'); assert.equal(col.g.bad, 1);
    assert.equal(s.line.got, s.line.n, 'the line after it, all'); assert.equal(s.tally.sweep, 1);
    assert.equal(s.tally.c, s.coins - inBoost); assert.ok(s.tally.c >= 6);
    assert.equal(B.ownYards(s), B.yards(s) - 300); assert.equal(B.tallyOf(s).yd, B.yards(s) - 300);
    assert.ok(s.tally.air > 0 && s.tally.air <= s.dist - endAt, `air ${s.tally.air} from the boost's end (${s.dist - endAt} since)`);
    assert.equal(s.tally.turf, 0);
  });
  await t('tallies', 'a flight on foot counts in air from leaving the turf to landing; the Eagle\'s does not', () => {
    const s = stage(); let leave = -1, land = -1, step = 0;
    go(s, 0.5);
    const d0 = s.dist;
    go(s, 3, (x, i) => i < 24, x => {
      step = Math.max(step, x.speed * DT);
      if (!x.p.ground && leave < 0) leave = x.dist - x.speed * DT;
      if (x.p.ground && leave >= 0 && land < 0) land = x.dist;
    });
    assert.ok(leave > d0 && land > leave, 'he flew and landed');
    assert.ok(s.tally.air > 0 && Math.abs(s.tally.air - (land - leave)) <= 2 * step + 1e-9, `air ${s.tally.air} vs ${land - leave}`);
    assert.equal(s.a0, -1);
    const e = stage({veh: 'eagle'}); go(e, 1, true); go(e, 2, false); go(e, 0.5, (x, i) => i % 20 < 10);
    assert.equal(e.tally.air, 0); assert.equal(e.tally.turf, 0); assert.equal(e.a0, -1);
  });
  await t('tallies', 'a Second Wind starts the flight over (air keeps the longer one, not the sum)', () => {
    const s = stage({opts: {wind: 1}}); go(s, 1.5, hover(200));
    const flight = s.tally.air;
    assert.ok(flight > 100, 'a long flight first');
    s.ents.push(ballAt(s, s.p.y - 20 * B.SIZE, 60)); let hitAt = -1, airAtHit = -1;
    go(s, 0.6, hover(200), x => { if (x.winds && hitAt < 0) { hitAt = x.dist; airAtHit = x.tally.air; } });
    assert.equal(s.winds, 1); assert.equal(s.phase, 'run'); assert.ok(!s.p.ground);
    assert.equal(s.a0, hitAt, 'the flight starts over at the hit');
    assert.ok(airAtHit >= flight);
    assert.equal(s.tally.air, Math.max(airAtHit, s.dist - hitAt), 'the longer flight, not the sum');
  });
  await t('tallies', 'turf: only on foot with his feet on the floor (never flying, never on a ride)', () => {
    const s = stage(), d0 = s.dist; go(s, 1);
    assert.ok(Math.abs(s.tally.turf - (s.dist - d0)) < 1e-6);
    const check = (x, label) => { const was = x.turfWas ?? 0; const grew = x.tally.turf > was; assert.equal(grew, !x.veh && x.p.ground, `${label} t=${x.t.toFixed(2)}`); x.turfWas = x.tally.turf; };
    s.turfWas = s.tally.turf;
    go(s, 1.5, (x, i) => i < 30, x => check(x, 'foot'));
    for (const v of ['buggy', 'eagle', 'truck']) { const r = stage({veh: v}); go(r, 1.5, (x, i) => i % 40 < 8, x => check(x, v)); assert.equal(r.tally.turf, 0, v); }
    assert.equal(B.tallyOf(s).turf, Math.floor(s.tally.turf / B.YD));
  });
  await t('tallies', 'a hop: hops 1 per tap on the Buggy and the Truck (held is one), none on the Eagle', () => {
    for (const v of ['buggy', 'truck']) {
      const s = stage({veh: v}); let hopEv = 0; const tally = x => { hopEv += evs(x, 'hop'); x.ev.length = 0; };
      go(s, 0.1, false, tally); go(s, 0.4, true, tally);
      assert.equal(s.tally.hops, 1, v); assert.equal(hopEv, 1);
      go(s, 1.6, false, tally); go(s, 0.1, true, tally);
      assert.equal(s.tally.hops, 2, v); assert.equal(B.tallyOf(s).hops, 2);
    }
    const e = stage({veh: 'eagle'}); go(e, 0.2); go(e, 0.3, true); go(e, 0.3); go(e, 0.3, true);
    assert.equal(e.tally.hops, 0);
  });
  await t('tallies', 'tallyOf: rides and wrecks from the run, air and turf in whole yards', () => {
    const s = stage(); s.vehicles = 3; s.crashes = 2; s.tally.air = 12 * 7 + 11; s.tally.turf = 12 * 40 - 1;
    const m = B.tallyOf(s);
    assert.deepEqual([m.rides, m.wrecks, m.air, m.turf], [3, 2, 7, 39]);
    assert.equal(B.tallyOf({dist: 5 * 12}).yd, 5); // (a record without a tally reads as zeros)
  });

  // =================================================================== 5. Settle (and bank with it)
  const bank = (key, run) => B.bank(run, key, AT, CH.settle);
  await t('settle', 'a fresh profile: the starter trio, drive done (+100 XP), refilled in place at T1 with p 0; the others keep their best', () => {
    reset();
    const res = bank('g_s1', fake({yd: 260, coins: 10, dodge: 1}));
    assert.equal(res.saved, true);
    const g = res.goals;
    assert.deepEqual(g.done, [{i: 0, id: 'drive', t: 1, xp: 100, word: 'Go 250 yards in one run', short: 'Go 250 yds in a run'}]);
    assert.deepEqual({start: g.start, fresh: g.fresh, xp0: g.xp0, xp: g.xp, lv0: g.lv0, lv: g.lv, ups: g.ups},
      {start: ['drive', 'grab', 'dodge'], fresh: [0], xp0: 0, xp: 100, lv0: 1, lv: 1, ups: []});
    const r = B.load('g_s1');
    assert.deepEqual(r.ch.a.slice(1), [slot('grab', 1, 10), slot('dodge', 1, 1)]);
    assert.notEqual(r.ch.a[0].id, 'drive'); assert.deepEqual([r.ch.a[0].t, r.ch.a[0].p], [1, 0]);
    assert.equal(new Set(r.ch.a.map(x => fam(x.id))).size, 3);
    assert.deepEqual({xp: r.ch.xp, lv: r.ch.lv, n: r.ch.n, last: r.ch.last}, {xp: 100, lv: 1, n: 1, last: ['drive', '', '']});
    assert.deepEqual(res.rec.ch, r.ch);
    assert.deepEqual([r.coins, r.runs, r.best], [10, 1, 260]);
  });
  await t('settle', 'run kind judges this run only and keeps the best; all kind adds up', () => {
    reset();
    put('g_s2', {main: MAIN(), ch: CHR({xp: 100, n: 1, a: [slot('drive'), slot('grab', 1, 10), slot('dodges', 1, 0)]})});
    bank('g_s2', fake({yd: 100, coins: 5, dodge: 4}));
    let a = B.load('g_s2').ch.a;
    assert.deepEqual(a, [slot('drive', 1, 100), slot('grab', 1, 10), slot('dodges', 1, 4)]);
    bank('g_s2', fake({yd: 50, coins: 25, dodge: 7}));
    a = B.load('g_s2').ch.a;
    assert.deepEqual(a, [slot('drive', 1, 100), slot('grab', 1, 25), slot('dodges', 1, 11)]);
    const res = bank('g_s2', fake({yd: 10, coins: 1, dodge: 1}));
    assert.deepEqual(res.goals.done.map(d => d.id), ['dodges'], 'the total reached 12');
    assert.equal(B.load('g_s2').ch.xp, 200);
  });
  await t('settle', 'XP by tier: 100, 150, 200, 250, 300', () => {
    reset();
    put('g_s3', {main: MAIN(), ch: CHR({xp: 8900, lv: 13, n: 9, a: [slot('drive', 3), slot('grab', 4), slot('dodge', 5)]})});
    let g = bank('g_s3', fake({yd: 900, coins: 150, dodge: 24})).goals;
    assert.deepEqual(g.done.map(d => [d.id, d.t, d.xp]), [['drive', 3, 200], ['grab', 4, 250], ['dodge', 5, 300]]);
    assert.deepEqual([g.xp0, g.xp, g.lv], [8900, 9650, 13]);
    put('g_s4', {main: MAIN(), ch: CHR({xp: 900, lv: 4, n: 9, a: [slot('haul', 1, 999), slot('purse', 2, 449), slot('air', 2)]})});
    g = bank('g_s4', fake({yd: 1, coins: 1, air: 0})).goals;
    assert.deepEqual(g.done.map(d => [d.id, d.xp]), [['haul', 100], ['purse', 150]]);
    assert.equal(g.xp, 1150);
  });
  await t('settle', 'finished slots refill in place at the new level\'s tier with p 0, never judged against the run that refilled them', () => {
    reset();
    put('g_s5', {main: MAIN(), ch: CHR({xp: 890, lv: 3, n: 5, a: [slot('drive'), slot('dodges', 1, 3), slot('grab')]})});
    const res = bank('g_s5', GIANT()), g = res.goals, ch = B.load('g_s5').ch;
    assert.deepEqual(g.done.map(d => d.id), ['drive', 'dodges', 'grab']);
    assert.deepEqual([g.xp, g.lv0, g.lv, g.fresh], [1190, 3, 4, [0, 1, 2]]);
    assert.deepEqual(g.ups, [{l: 4, title: 'Scout Team', coins: 300, head: 0, wind: 0, item: null}]);
    ch.a.forEach(x => assert.deepEqual([x.t, x.p], [2, 0], x.id));
    assert.equal(ch.n, 8); assert.equal(ch.xp, 1190);
  });
  await t('settle', 'a finished id is never dealt again by the same settle (any slot), and last[i] holds it (levels 1-40)', () => {
    const rnd = rngOf(23);
    for (let L = 1; L <= 40; L++) for (let k = 0; k < 150; k++) {
      const ok = CH.ORDER.filter(id => CH.CATALOG[id].min <= L), a = [];
      for (let i = 0; i < 3; i++) { const free = ok.filter(id => !a.some(x => fam(x.id) === fam(id))); a.push(slot(free[Math.floor(rnd() * free.length)], CH.tierFor(L))); }
      const all = rnd() < 0.5, run = all ? GIANT() : fake({yd: rnd() < 0.5 ? 99999 : 0, coins: rnd() < 0.5 ? 99999 : 0, dodge: rnd() < 0.5 ? 9999 : 0});
      const next = {coins: 0, shop: SH(), ch: CHR({xp: CH.xpAt(L), lv: L, n: 1 + k, a, last: ['', '', '']})};
      const g = CH.settle(next, run, `g_${L}_${k}`), gone = new Set(g.done.map(d => d.id));
      next.ch.a.forEach((x, i) => {
        if (!g.fresh.includes(i)) return;
        assert.ok(!gone.has(x.id), `L${L} #${k}: ${x.id} dealt again in slot ${i} (done ${[...gone]})`);
        assert.equal(next.ch.last[i], a[i].id);
        assert.ok(CH.CATALOG[x.id].min <= next.ch.lv);
      });
      assert.equal(new Set(next.ch.a.map(x => fam(x.id))).size, 3);
      assert.deepEqual(g.fresh, g.done.map(d => d.i));
    }
  });
  await t('settle', 'a level pays its coins and gifts once (items capped at 99); a second bank of the same run is the first\'s result', () => {
    reset();
    put('g_s6', {main: MAIN({coins: 40}), shop: SH({head: 99, wind: 5}), ch: CHR({xp: 490, lv: 2, n: 3, a: [slot('drive'), slot('dodges'), slot('grab')]})});
    const run = fake({yd: 260, coins: 7}), res = bank('g_s6', run);
    assert.deepEqual(res.goals.ups, [{l: 3, title: 'Practice Squad', coins: 250, head: 1, wind: 0, item: null}]);
    let r = B.load('g_s6');
    assert.deepEqual([r.coins, r.shop.head, r.shop.wind, r.ch.lv, r.ch.xp], [40 + 7 + 250, 99, 5, 3, 590]);
    const after = snap();
    assert.equal(bank('g_s6', run), res, 'run.banked');
    assert.equal(run.banked, res);
    assert.deepEqual(snap(), after, 'a second bank writes nothing');
    const res2 = bank('g_s6', fake({yd: 1, coins: 2}));
    assert.deepEqual(res2.goals.ups, []); r = B.load('g_s6');
    assert.deepEqual([r.coins, r.ch.lv], [40 + 7 + 250 + 2, 3]);
  });
  await t('settle', 'crossing into level 5: 350 coins and Silver Streak (derived: shop.own unchanged, owned, Wear works)', () => {
    reset();
    put('g_s7', {main: MAIN({coins: 5}), shop: SH({own: ['suit:royal']}), ch: CHR({xp: 1390, lv: 4, n: 8, a: [slot('drive', 2), slot('purse', 2), slot('dodge', 2)]})});
    assert.equal(SHOP.owns(B.load('g_s7'), 'suit:silver'), false);
    const g = bank('g_s7', fake({yd: 500})).goals;
    assert.deepEqual(g.ups, [{l: 5, title: 'Special Teams', coins: 350, head: 0, wind: 0, item: 'suit:silver'}]);
    const r = B.load('g_s7');
    assert.deepEqual(r.shop.own, ['suit:royal']); assert.equal(r.coins, 355);
    assert.equal(SHOP.owns(r, 'suit:silver'), true);
    assert.equal(SHOP.equip('suit:silver', 'g_s7').ok, true); assert.equal(B.load('g_s7').shop.suit, 'silver');
  });
  await t('settle', 'a record behind its XP (only a merged one) pays every level it is owed, once', () => {
    const next = {coins: 0, shop: SH({head: 98}), ch: CHR({xp: 5400, lv: 1, n: 2, a: [slot('drive'), slot('grab'), slot('dodge')]})};
    const g = CH.settle(next, fake(), 'g_s8');
    assert.deepEqual(g.ups.map(u => u.l), [2, 3, 4, 5, 6, 7, 8, 9, 10]);
    assert.equal(next.coins, [2, 3, 4, 5, 6, 7, 8, 9, 10].reduce((a, L) => a + LEVELS[L][2], 0));
    assert.deepEqual([next.shop.head, next.shop.wind, next.ch.lv], [99, 1, 10]);
    assert.deepEqual(g.ups.map(u => u.item).filter(Boolean), ['suit:silver', 'flame:comet']);
    const again = CH.settle(next, fake(), 'g_s8');
    assert.deepEqual(again.ups, []);
  });
  await t('settle', 'settle replaces next\'s coins, shop and ch and never changes the record they came from', () => {
    reset();
    put('g_s9', {main: MAIN({coins: 3}), shop: SH({head: 1}), ch: CHR({xp: 190, n: 2, a: [slot('drive'), slot('grab'), slot('dodge')]})});
    const rec = B.load('g_s9'), was = structuredClone(rec), next = {...rec};
    const g = CH.settle(next, fake({yd: 300}), 'g_s9');
    assert.deepEqual(rec, was);
    assert.notEqual(next.shop, rec.shop); assert.notEqual(next.ch, rec.ch);
    assert.deepEqual([g.lv, next.coins], [2, 203]);
    assert.ok(Object.keys(g).sort().join() === 'done,fresh,lv,lv0,start,ups,xp,xp0', Object.keys(g).join());
  });

  // =================================================================== 6. Save (three keys, all or none)
  await t('save', 'a throw on the challenges key, then the shop key, then the main key: saved false, every key byte-identical', () => {
    const setup = () => { reset(); put('g_f1', {main: MAIN({coins: 40, runs: 2, best: 90}), shop: SH({head: 2}), ch: CHR({xp: 490, lv: 2, n: 3, a: [slot('drive'), slot('dodges'), slot('grab')]})}); };
    for (const which of ['ch', 'shop', 'main']) {
      setup();
      const k = {ch: B.chKey('g_f1'), shop: B.shopKey('g_f1'), main: B.storageKey('g_f1')}[which];
      const before = snap(), rec0 = B.load('g_f1'), run = fake({yd: 300, coins: 9});
      LS.fail = x => x === k;
      const res = bank('g_f1', run);
      assert.deepEqual({saved: res.saved, goals: res.goals}, {saved: false, goals: null}, which);
      assert.deepEqual(res.rec, rec0, which);
      assert.equal(run.banked, undefined);
      assert.deepEqual(snap(), before, `${which}: storage as it was`);
      LS.fail = null;
      const ok = bank('g_f1', run);
      assert.equal(ok.saved, true); assert.deepEqual(ok.goals.ups.map(u => u.l), [3]);
      assert.deepEqual([B.load('g_f1').coins, B.load('g_f1').shop.head], [40 + 9 + 250, 3], 'paid once, on the save that held');
    }
  });
  await t('save', 'a fresh profile whose challenges key throws: nothing stored at all', () => {
    reset(); LS.fail = x => x === B.chKey('g_f2');
    const res = bank('g_f2', fake({yd: 300, coins: 4}));
    assert.equal(res.saved, false); assert.deepEqual(snap(), {});
  });
  await t('save', 'a save without ch (an older caller) and an older build\'s bank (main and shop only) leave the challenges intact', () => {
    reset();
    put('g_f3', {main: MAIN({runs: 1}), shop: SH(), ch: CHR({xp: 300, lv: 2, n: 4, a: [slot('haul', 1, 20), slot('grab'), slot('air')]})});
    const ch = store.get(B.chKey('g_f3'));
    const {ch: _drop, ...noCh} = B.load('g_f3');
    assert.equal(B.save({...noCh, coins: 77}, 'g_f3'), true);
    assert.equal(store.get(B.chKey('g_f3')), ch); assert.equal(B.load('g_f3').coins, 77);
    if (!H) throw new Error('no copy of the rules before the challenges to bank with (git show failed)');
    const res = H.bank(fake({yd: 400, coins: 3}), 'g_f3', AT);
    assert.equal(res.saved, true);
    assert.equal(store.get(B.chKey('g_f3')), ch, 'the old build never touches it');
    assert.equal(B.load('g_f3').runs, 2);
  });
  await t('save', 'the shop\'s writes (buy, equip, items) keep the challenges as they were', () => {
    reset();
    put('g_f4', {main: MAIN({coins: 5000}), shop: SH({head: 1}), ch: CHR({xp: 1500, lv: 5, n: 4, a: [slot('haul', 1, 20), slot('grab'), slot('air')]})});
    const ch = store.get(B.chKey('g_f4'));
    assert.equal(SHOP.buy('suit:royal', 'g_f4').ok, true); assert.equal(SHOP.equip('suit:silver', 'g_f4').ok, true);
    assert.equal(SHOP.useItem('head', 'g_f4'), true); assert.equal(SHOP.setUseHead(false, 'g_f4'), true);
    assert.equal(store.get(B.chKey('g_f4')), ch);
  });

  // =================================================================== 7. moveRecord (a renamed guest)
  await t('moveRecord', 'the higher xp, lv, n and sw; slots from the target when it has a challenges key; the old keys gone; looks still owned', () => {
    reset();
    put('g_old', {main: MAIN({coins: 100, runs: 4}), shop: SH({head: 2}), ch: CHR({xp: 1500, lv: 5, n: 7, sw: 3, a: [slot('haul', 2, 300), slot('grab', 2), slot('air', 2)], last: ['drive', '', '']})});
    put('g_new', {main: MAIN({coins: 50, runs: 1}), shop: SH({head: 3}), ch: CHR({xp: 600, lv: 3, n: 4, sw: 5, a: [slot('drive', 1, 9), slot('purse', 1, 30), slot('dodge')], last: ['', 'grab', '']})});
    assert.equal(B.moveRecord('g_old', 'g_new'), true);
    const r = B.load('g_new');
    assert.deepEqual(r.ch, {v: 1, xp: 1500, lv: 5, n: 7, sw: 5, a: [slot('drive', 1, 9), slot('purse', 1, 30), slot('dodge')], last: ['', 'grab', '']});
    assert.deepEqual([r.coins, r.runs, r.shop.head], [150, 5, 5]);
    for (const k of [B.storageKey('g_old'), B.shopKey('g_old'), B.chKey('g_old')]) assert.equal(store.has(k), false, k);
    assert.equal(SHOP.owns(r, 'suit:silver'), true);
    assert.equal(CH.state(r.ch, 'g_new').lv, 5);
  });
  await t('moveRecord', 'a target without a challenges key takes the old name\'s slots (and a fresh one its Head Start switch)', () => {
    reset();
    const old = CHR({xp: 900, lv: 4, n: 6, sw: 2, a: [slot('haul', 2, 40), slot('grab', 2), slot('air', 2)], last: ['drive', '', '']});
    put('g_o2', {main: MAIN({coins: 1}), shop: SH({useHead: false}), ch: old});
    put('g_n2', {main: MAIN({coins: 2})});
    assert.equal(B.moveRecord('g_o2', 'g_n2'), true);
    let r = B.load('g_n2');
    assert.deepEqual(r.ch, old); assert.equal(r.shop.useHead, true, 'not fresh: its own switch');
    reset();
    put('g_o3', {main: MAIN(), shop: SH({useHead: false}), ch: old});
    assert.equal(B.moveRecord('g_o3', 'g_n3'), true);
    r = B.load('g_n3'); assert.deepEqual(r.ch, old); assert.equal(r.shop.useHead, false, 'fresh: the old switch');
    reset();
    put('g_o4', {main: MAIN(), shop: SH({useHead: false}), ch: old});
    put('g_n4', {ch: CHR({xp: 10, n: 1, a: [slot('drive'), slot('grab'), slot('dodge')]})});
    assert.equal(B.moveRecord('g_o4', 'g_n4'), true);
    r = B.load('g_n4'); assert.equal(r.shop.useHead, true, 'a challenges key alone makes it not fresh');
    assert.deepEqual([r.ch.xp, r.ch.lv, r.ch.a[0].id], [900, 4, 'drive']);
  });
  await t('moveRecord', 'a target whose challenges record has no slots (a shop write made it) takes the old name\'s slots', () => {
    reset();
    const old = CHR({xp: 900, lv: 4, n: 6, a: [slot('haul', 2, 2400), slot('purse', 2, 300), slot('air', 2, 90)]});
    put('g_old', {main: MAIN({coins: 1}), ch: old});
    put('g_new', {main: MAIN({coins: 500})});
    assert.ok(SHOP.buy('head', 'g_new').ok, 'a Head Start bought (its save writes an empty challenges record)');
    assert.ok(store.has(B.chKey('g_new')));
    assert.equal(B.moveRecord('g_old', 'g_new'), true);
    const r = B.load('g_new');
    assert.deepEqual(r.ch.a, old.a, 'the old name\'s slots, progress and all');
  });
  await t('moveRecord', 'a refused write moves nothing', () => {
    reset();
    put('g_o5', {main: MAIN({coins: 9}), ch: CHR({xp: 300, lv: 2, n: 1})});
    put('g_n5', {main: MAIN({coins: 1}), ch: CHR({xp: 10, n: 1})});
    const before = snap(); LS.fail = k => k === B.chKey('g_n5');
    assert.equal(B.moveRecord('g_o5', 'g_n5'), false);
    assert.deepEqual(snap(), before);
  });

  // =================================================================== 8. Swap
  const D3 = new Date(2026, 11, 3, 9), D3b = new Date(2026, 11, 3, 23, 50), D4 = new Date(2026, 11, 4, 0, 10);
  await t('swap', 'free once a day: swapped (last[i], p 0, n + 1, sw), used the same day, OK the next', () => {
    reset();
    put('g_w1', {main: MAIN({coins: 3}), ch: CHR({xp: 600, lv: 3, n: 5, a: [slot('drive', 1, 120), slot('purse', 1, 80), slot('dodge', 1, 2)]})});
    assert.equal(CH.canSwap(B.load('g_w1').ch, B.dayNumber(D3)), true);
    const r = CH.swap(1, 'g_w1', D3);
    assert.equal(r.ok, true);
    const ch = B.load('g_w1').ch;
    assert.notEqual(ch.a[1].id, 'purse'); assert.deepEqual([ch.a[1].t, ch.a[1].p], [1, 0]);
    assert.deepEqual([ch.a[0], ch.a[2]], [slot('drive', 1, 120), slot('dodge', 1, 2)]);
    assert.equal(new Set(ch.a.map(x => fam(x.id))).size, 3);
    assert.deepEqual([ch.last[1], ch.n, ch.sw, ch.xp, B.load('g_w1').coins], ['purse', 6, B.dayNumber(D3), 600, 3]);
    assert.deepEqual(r.slot, ch.a[1]); assert.deepEqual(r.rec.ch, ch);
    assert.equal(CH.canSwap(ch, B.dayNumber(D3)), false);
    const before = snap();
    const u = CH.swap(0, 'g_w1', D3b);
    assert.deepEqual([u.ok, u.why], [false, 'used']); assert.deepEqual(snap(), before);
    const n = CH.swap(0, 'g_w1', D4);
    assert.equal(n.ok, true); assert.notEqual(B.load('g_w1').ch.a[0].id, 'drive');
  });
  await t('swap', 'a bad slot, and a refused write: nothing changes (the day\'s swap still there)', () => {
    reset();
    put('g_w2', {main: MAIN(), ch: CHR({xp: 600, lv: 3, n: 5, a: [slot('drive'), slot('purse'), slot('dodge')]})});
    const before = snap();
    for (const i of [3, -1, 'x', NaN, undefined]) { const r = CH.swap(i, 'g_w2', D3); assert.deepEqual([r.ok, r.why], [false, 'slot'], String(i)); }
    LS.fail = k => k === B.chKey('g_w2');
    const r = CH.swap(0, 'g_w2', D3);
    assert.deepEqual([r.ok, r.why], [false, 'storage']); assert.deepEqual(snap(), before);
    assert.equal(CH.canSwap(B.load('g_w2').ch, B.dayNumber(D3)), true);
  });
  await t('swap', 'the swapped id is never dealt back to its slot (300 profiles, each slot); a fresh profile swaps its starter', () => {
    reset();
    for (let k = 0; k < 300; k++) {
      const key = `g_sw${k}`, i = k % 3, before = CH.state(B.load(key).ch, key).a[i].id;
      const r = CH.swap(i, key, D3);
      assert.equal(r.ok, true);
      assert.notEqual(r.slot.id, before, `${key} slot ${i}`);
      assert.equal(r.rec.ch.last[i], before);
    }
    const st = B.load('g_sw0').ch; // (the starter, saved with the swap)
    assert.deepEqual([st.a[1], st.a[2]], [slot('grab'), slot('dodge')]); assert.equal(st.n, 1);
  });

  // =================================================================== 9. Shop
  await t('shop', 'level looks: lockOf 5/15/10/20, priced 0, as specified', () => {
    assert.deepEqual(['suit:silver', 'suit:glacier', 'flame:comet', 'flame:nova', 'suit:royal', 'flame:blue', 'suit:nope'].map(SHOP.lockOf), [5, 15, 10, 20, 0, 0, 0]);
    assert.deepEqual(SHOP.suitOf('silver'), {id: 'silver', name: 'Silver Streak', price: 0, lv: 5, h: 214, s: 0.1, l: 1.5, sw: '#BAC4D0'});
    assert.deepEqual(SHOP.suitOf('glacier'), {id: 'glacier', name: 'Glacier', price: 0, lv: 15, h: 193, s: 0.55, l: 1.45, sw: '#86D3EE'});
    assert.deepEqual(SHOP.flameOf('comet'), {id: 'comet', name: 'Comet', price: 0, lv: 10, c: ['255,255,255', '160,235,255', '255,96,196']});
    assert.deepEqual(SHOP.flameOf('nova'), {id: 'nova', name: 'Supernova', price: 0, lv: 20, c: ['255,252,240', '255,128,64', '170,60,255']});
    for (let L = 1; L <= 40; L++) { const it = CH.rewardsOf(L).item; if (it) assert.equal(SHOP.lockOf(it), L, it); }
  });
  await t('shop', 'owns follows the level; priceOf null and buy refused (\'level\', then \'owned\'); equip only once reached', () => {
    for (const [what, lv] of [['suit:silver', 5], ['suit:glacier', 15], ['flame:comet', 10], ['flame:nova', 20]]) {
      reset();
      put('g_h', {main: MAIN({coins: 99999}), ch: CHR({xp: CH.xpAt(lv - 1), lv: lv - 1, n: 1})});
      let r = B.load('g_h');
      assert.equal(SHOP.owns(r, what), false); assert.equal(SHOP.priceOf(r, what), null);
      const before = snap();
      assert.deepEqual([SHOP.buy(what, 'g_h').ok, SHOP.buy(what, 'g_h').why], [false, 'level']);
      assert.deepEqual([SHOP.equip(what, 'g_h').ok, SHOP.equip(what, 'g_h').why], [false, 'locked']);
      assert.deepEqual(snap(), before, 'nothing written, no coins taken');
      put('g_h', {ch: CHR({xp: CH.xpAt(lv), lv, n: 1})});
      r = B.load('g_h');
      assert.equal(SHOP.owns(r, what), true); assert.equal(SHOP.priceOf(r, what), null);
      assert.deepEqual([SHOP.buy(what, 'g_h').ok, SHOP.buy(what, 'g_h').why], [false, 'owned']);
      assert.equal(SHOP.equip(what, 'g_h').ok, true);
      const [kind, id] = what.split(':');
      assert.equal(B.load('g_h').shop[kind], id); assert.equal(B.load('g_h').coins, 99999);
      assert.deepEqual(B.load('g_h').shop.own, []);
    }
    assert.equal(SHOP.owns({shop: SH()}, 'suit:silver'), false, 'a record without ch');
  });
  await t('shop', 'the sold looks, the gear and the home looks are as before', () => {
    reset();
    put('g_h2', {main: MAIN({coins: 1000})});
    const r = B.load('g_h2');
    assert.deepEqual(['suit:royal', 'flame:rainbow', 'magnet', 'head', 'wind', 'suit:home', 'flame:classic'].map(w => SHOP.priceOf(r, w)), [250, 2000, 400, 150, 300, null, null]);
    assert.equal(SHOP.owns(r, 'suit:home'), true); assert.equal(SHOP.owns(r, 'flame:classic'), true);
    const b = SHOP.buy('suit:royal', 'g_h2');
    assert.equal(b.ok, true); assert.deepEqual([b.rec.coins, b.rec.shop.suit, b.rec.shop.own], [750, 'royal', ['suit:royal']]);
    assert.equal(SHOP.buy('suit:nope', 'g_h2').why, 'unknown');
  });
  await t('shop', 'a level look listed in shop.own (never sold: only a hand-made record) is still locked below its level (code; spec says "anything in shop.own": reported)', () => {
    const r = {shop: SH({own: ['suit:silver']}), ch: CHR({lv: 2})};
    assert.equal(SHOP.owns(r, 'suit:silver'), false);
  });

  // =================================================================== 10. Rules unchanged (side by side with the rules before the tallies)
  await t('rules', `seeds 1-20 to 2,000 yards, with and without gear and rides, the same as the rules before the tallies (${base ? base.slice(0, 7) : 'none'})`, () => {
    if (!H) throw new Error('could not read js/core/blitz.js from git (HEAD or a commit before tallyOf)');
    const r9 = x => (typeof x === 'number' ? Math.round(x * 1e9) / 1e9 : x);
    const proj = s => ({t: s.t, x: s.x, dist: s.dist, speed: s.speed, y: s.p.y, vy: s.p.vy, inv: s.p.inv, ground: s.p.ground, held: s.p.held, ang: s.p.ang,
      coins: s.coins, phase: s.phase, why: s.why, vehicles: s.vehicles, crashes: s.crashes, veh: s.veh && s.veh.kind, wind: s.wind, winds: s.winds,
      boostTo: s.boostTo, zone: s.zone, nextAt: s.nextAt, nextTok: s.nextTok, defT: s.defT, laserUntil: s.laserUntil,
      ents: s.ents.map(e => [e.k, r9(e.k === 'ball' ? e.fx : e.x), r9(e.y), e.state || '', e.kind || '', r9(e.t0), e.len || 0, e.spin || 0])});
    const held = i => (i % 50) < 20 + Math.round(6 * Math.sin(i / 400));
    const CFG = [
      {name: 'no gear'}, {name: 'Head Start', opts: {head: 300}}, {name: 'Second Wind and magnet', opts: {wind: 1, magnet: 105}},
      {name: 'endless Second Winds, rides', endless: true}, {name: 'endless, no rides, magnet, wide', endless: true, noRides: true, vw: 400, opts: {magnet: 145}}];
    const sum = {dodge: 0, skim: 0, sweep: 0, lines: 0, hops: 0, air: 0, turf: 0, c: 0}, far = [], natural = [];
    let steps = 0;
    for (const cfg of CFG) for (let seed = 1; seed <= 20; seed++) {
      const runs = [B, H].map(M => { const s = M.newRun(seed, cfg.vw || 260, M === B ? {...(cfg.opts || {}), rideClear: false} : (cfg.opts || {})); if (cfg.endless) s.wind = 1e6; if (cfg.noRides) s.nextTok = Infinity; return s; });
      const [a, b] = runs;
      let prevT = null;
      for (let i = 0; a.phase !== 'over' && B.yards(a) < 2000 && i < 60 * 900; i++) {
        const h = held(i);
        B.step(a, DT, h); H.step(b, DT, h); steps++;
        const ea = a.ev.filter(e => e.k !== 'skim' && e.k !== 'sweep'), eb = b.ev;
        if (JSON.stringify(ea) !== JSON.stringify(eb)) assert.fail(`${cfg.name}, seed ${seed}, step ${i}: events ${JSON.stringify(ea)} vs ${JSON.stringify(eb)}`);
        a.ev.length = 0; b.ev.length = 0;
        const T = B.tallyOf(a);
        if (prevT) for (const k in T) if (T[k] < prevT[k]) assert.fail(`${cfg.name}, seed ${seed}, step ${i}: ${k} fell ${prevT[k]} -> ${T[k]}`);
        prevT = T;
        if (i % 60 === 59) {
          const pa = proj(a), pb = proj(b);
          if (JSON.stringify(pa) !== JSON.stringify(pb)) {
            const k = Object.keys(pa).find(f => JSON.stringify(pa[f]) !== JSON.stringify(pb[f]));
            assert.fail(`${cfg.name}, seed ${seed}, second ${(i + 1) / 60}: ${k} ${JSON.stringify(pa[k]).slice(0, 200)} vs ${JSON.stringify(pb[k]).slice(0, 200)}`);
          }
        }
      }
      assert.deepEqual(proj(a), proj(b), `${cfg.name}, seed ${seed}: the end`);
      if (!cfg.endless) natural.push(B.yards(a));
      if (cfg.endless) { far.push(B.yards(a)); Object.keys(sum).forEach(k => { sum[k] += a.tally[k]; }); }
    }
    if (VERBOSE) console.log(`  rules: ${steps} steps a copy; natural runs ended at ${natural.join(', ')} yd; endless reached ${Math.min(...far)}+ yd; their tallies ${JSON.stringify(sum)}`);
    assert.ok(far.every(y => y >= 2000), `endless runs reach 2,000 yards (${Math.min(...far)})`);
    for (const k of ['dodge', 'skim', 'sweep', 'hops', 'air', 'turf', 'c']) assert.ok(sum[k] > 0, `real play counts ${k} (${JSON.stringify(sum)})`);
  });

  // =================================================================== 10b. A ride's crate comes with clear air
  await t('rules', 'a ride\'s crate: no chain from 150 before it to 720 past it, nothing fired at him on his way to it or for 1.8 s on it, no wreck in his first 1.8 s', () => {
    const [C0, C1] = B.RIDE_CLEAR;
    let crates = 0, mounts = 0;
    const held = i => (i % 50) < 20 + Math.round(6 * Math.sin(i / 400));
    for (let seed = 1; seed <= 60; seed++) {
      const s = B.newRun(seed, seed % 2 ? 260 : 400, {});
      s.wind = 1e6;
      const toks = [];
      let mountT = -1, seen = new Set();
      for (let i = 0; s.phase !== 'over' && B.yards(s) < 2500 && i < 60 * 900; i++) {
        B.step(s, DT, held(i));
        for (const e of s.ents) if (e.k === 'tok' && !seen.has(e)) { seen.add(e); toks.push(e); crates++; }
        for (const ev of s.ev) {
          if (ev.k === 'mount') { mountT = s.t; mounts++; }
          if (ev.k === 'crash' && mountT >= 0 && s.t - mountT < B.RIDE_CALM) assert.fail(`seed ${seed}: wrecked ${(s.t - mountT).toFixed(2)} s after getting on`);
          if ((ev.k === 'fire' || ev.k === 'laser') && mountT >= 0 && s.t - mountT < B.RIDE_CALM) assert.fail(`seed ${seed}: ${ev.k} ${(s.t - mountT).toFixed(2)} s after getting on`);
        }
        s.ev.length = 0;
        for (const tk of toks) for (const e of s.ents) if (e.k === 'zap') {
          const lo = e.x - e.len / 2, hi = e.x + e.len / 2;
          if (hi > tk.x - C0 + 1 && lo < tk.x + C1 - 60 - 1) assert.fail(`seed ${seed}: a chain at ${Math.round(e.x)} by the crate at ${Math.round(tk.x)}`);
        }
      }
    }
    assert.ok(crates >= 40 && mounts >= 20, `crates and rides happen (${crates}, ${mounts})`);
    if (VERBOSE) console.log(`  clear air: ${crates} crates, ${mounts} rides`);
  });

  // =================================================================== 11. The leaderboard's level (core/blitz-board.js, a stand-in board)
  let BD = null, DATA = null, DAILY = null;
  try { BD = await imp('js/core/blitz-board.js'); DATA = await imp('js/core/data.js'); DAILY = await imp('js/core/daily.js'); } catch (e) { BD = null; }
  const tick = () => new Promise(r => setTimeout(r, 5));
  await t('board', 'rows read the level (the highest across a person\'s docs; a doc without one or a bad one: 0); lv is never a day', () => {
    if (!BD) throw new Error('core/blitz-board.js did not import in node');
    const gA = 'g_61_6c_70_68_61';
    const list = [
      {id: 'd1', g: true, nick: 'Alpha', bb1: {[gA]: {3: {y: 100, c: 5, t: 10}, lv: {l: 3, t: 1}}}},
      {id: 'd2', bb1: {'u_ryan-dow': {3: {y: 200, c: 1, t: 5}, lv: {l: 7, t: 2}}}},
      {id: 'd3', bb1: {'u_ryan-dow': {3: {y: 150, c: 1, t: 4}, lv: {l: 4, t: 9}}}},
      {id: 'd4', bb1: {'u_ryan-stewart': {3: {y: 50, c: 0, t: 3}}}},
      {id: 'd5', bb1: {'u_ryan-younggreen': {3: {y: 40, c: 0, t: 3}, lv: {l: 1000}}}},
      {id: 'd6', bb1: {'u_ryan-younggreen': {lv: {l: 2.5}}}}, {id: 'd7', bb1: {'u_ryan-younggreen': {lv: {l: '9'}}}}, {id: 'd8', bb1: {'u_ryan-younggreen': {lv: null}}}];
    const rows = BD.boardRows(3, list), lv = Object.fromEntries(rows.map(r => [r.key, r.lv]));
    assert.deepEqual(lv, {'u_ryan-dow': 7, [gA]: 3, 'u_ryan-stewart': 0, 'u_ryan-younggreen': 0});
    assert.deepEqual(rows.map(r => r.key), ['u_ryan-dow', gA, 'u_ryan-stewart', 'u_ryan-younggreen'], 'ranked by yards as before');
    const season = BD.seasonRows(list, 3);
    assert.deepEqual(season.map(r => [r.key, r.played, r.lv]), [['u_ryan-dow', 1, 7], [gA, 1, 3], ['u_ryan-stewart', 1, 0], ['u_ryan-younggreen', 1, 0]]);
    assert.equal(BD.entryOf({l: 5, t: 3}), null);
    assert.deepEqual(BD.boardRows(3, [{id: 'x', bb1: {'u_ryan-dow': {lv: {l: 9}}}}]), [], 'a level alone is no run');
  });
  await t('board', 'the level posts under the profile\'s key from level 2, once, only when above the doc\'s; a renamed guest\'s old name is cleared and the new posts its merged level; visitor posts nothing', async () => {
    if (!BD) throw new Error('core/blitz-board.js did not import in node');
    reset();
    const LB = DAILY.LB, posts = [];
    const doc = {id: 'me1', nick: 'Ryan Dow', g: true, bb1: {}};
    Object.assign(LB, {merge: async body => { if (body.bb1) posts.push(JSON.parse(JSON.stringify(body))); }, ready: true, uid: 'me1', off: false, synced: true, all: [doc], raw: [doc]});
    DATA.setGuest('Ryan Dow'); await tick();
    assert.equal(B.profileKey(), 'u_ryan-dow');
    put('u_ryan-dow', {main: MAIN(), ch: CHR({xp: 100, lv: 1, n: 1})});
    posts.length = 0;
    assert.equal(await BD.autoPost(), false, 'level 1: nothing');
    put('u_ryan-dow', {ch: CHR({xp: 300, lv: 2, n: 1})});
    assert.equal(await BD.autoPost(), true);
    assert.equal(posts.length, 1);
    assert.deepEqual(Object.keys(posts[0].bb1), ['u_ryan-dow']);
    assert.equal(posts[0].bb1['u_ryan-dow'].lv.l, 2); assert.ok(posts[0].bb1['u_ryan-dow'].lv.t > 0);
    assert.equal(await BD.autoPost(), false, 'not again'); assert.equal(posts.length, 1);
    doc.bb1['u_ryan-dow'] = {lv: {l: 6, t: 1}};
    put('u_ryan-dow', {ch: CHR({xp: 2500, lv: 5, n: 1})});
    assert.equal(await BD.autoPost(), false, 'the doc already holds a higher one');
    put('u_ryan-dow', {ch: CHR({xp: 2800, lv: 7, n: 1})});
    assert.equal(await BD.autoPost(), true); assert.equal(posts[posts.length - 1].bb1['u_ryan-dow'].lv.l, 7);
    // a guest renames: Alpha (level 4 on the doc already) becomes Beta
    const gA = 'g_61_6c_70_68_61', gB = 'g_62_65_74_61';
    doc.nick = 'Alpha'; doc.bb1 = {[gA]: {3: {y: 90, c: 1, t: 5}, lv: {l: 4, t: 2}}};
    DATA.setGuest('Alpha'); await tick();
    put(gA, {main: MAIN({best: 90, runs: 1, days: {3: {y: 90, c: 1, t: 5, r: 1}}}), ch: CHR({xp: 1000, lv: 4, n: 2, a: [slot('haul', 2, 5), slot('grab', 2), slot('air', 2)]})});
    posts.length = 0;
    DATA.setGuest('Beta'); await tick(); await tick();
    assert.equal(B.profileKey(), gB);
    assert.equal(B.load(gB).ch.lv, 4, 'moved'); assert.equal(store.has(B.chKey(gA)), false);
    const post = posts.find(p => gA in p.bb1);
    assert.ok(post, `a post clearing the old name (${JSON.stringify(posts)})`);
    assert.equal(post.bb1[gA], null);
    assert.equal(post.bb1[gB].lv.l, 4); assert.equal(post.bb1[gB][3].y, 90);
    // an unselected phone
    DATA.setGuest(null); await tick();
    assert.equal(B.profileKey(), 'visitor');
    put('visitor', {main: MAIN(), ch: CHR({xp: 9000, lv: 13, n: 1})});
    posts.length = 0;
    assert.equal(await BD.autoPost(), false); assert.equal(posts.length, 0);
  });

  // =================================================================== 12. Boosted runs, tagged (a Head Start: 1, a Second Wind: 2)
  await t('boost', 'a run\'s boost (Head Start 1, Second Wind used 2, both 3; a Second Wind held but unused, the magnet: none) rides on its day\'s best, and goes when a longer plain run beats it', () => {
    reset();
    assert.deepEqual([B.boostOf({headYd: 300}), B.boostOf({winds: 1}), B.boostOf({headYd: 300, winds: 2}), B.boostOf({wind: 1, magR: 105}), B.boostOf({})], [1, 2, 3, 0, 0]);
    const at = new Date(2026, 11, 2, 12), n = B.dayNumber(at), run = (yd, o = {}) => ({dist: yd * B.YD, coins: 1, phase: 'over', ...o});
    B.bank(run(400, {headYd: 300}), 'g_b1', at);
    assert.equal(B.load('g_b1').days[n].b, 1, 'a Head Start');
    B.bank(run(300), 'g_b1', at);
    assert.deepEqual([B.load('g_b1').days[n].y, B.load('g_b1').days[n].b, B.load('g_b1').days[n].r], [400, 1, 2], 'a shorter plain run keeps the boosted best and its tag');
    B.bank(run(500), 'g_b1', at);
    assert.ok(!('b' in B.load('g_b1').days[n]), 'a longer plain run: no tag');
    B.bank(run(600, {winds: 1}), 'g_b1', at); assert.equal(B.load('g_b1').days[n].b, 2, 'a Second Wind');
    B.bank(run(700, {headYd: 300, winds: 1}), 'g_b1', at); assert.equal(B.load('g_b1').days[n].b, 3, 'both');
    // a stored tag is kept whole or dropped
    store.set(B.storageKey('g_b2'), JSON.stringify({best: 9, coins: 0, runs: 3, days: {5: {y: 9, c: 0, t: 1, r: 1, b: 2}, 6: {y: 8, c: 0, t: 1, r: 1, b: 7}, 7: {y: 7, c: 0, t: 1, r: 1, b: '1'}}}));
    const d = B.load('g_b2').days;
    assert.deepEqual([d[5].b, 'b' in d[6], 'b' in d[7]], [2, false, false]);
  });
  await t('boost', 'the board: a posted tag is read (1-3 only), a person\'s day best carries its own run\'s tag, and a profile posts it with its day best', async () => {
    if (!BD) throw new Error('core/blitz-board.js did not import in node');
    // (a tag is its run's only: bt, the time it was posted with, must be the day's t)
    assert.deepEqual([BD.entryOf({y: 5, c: 1, t: 2, b: 1, bt: 2}), BD.entryOf({y: 5, c: 1, t: 2, b: 1}), BD.entryOf({y: 5, c: 1, t: 3, b: 1, bt: 2}), BD.entryOf({y: 5, b: 4, bt: 0}), BD.entryOf({y: 5, b: 0, bt: 0}), BD.entryOf({y: 5, b: '2', bt: 0})],
      [{y: 5, c: 1, t: 2, b: 1}, {y: 5, c: 1, t: 2}, {y: 5, c: 1, t: 3}, {y: 5, c: 0, t: 0}, {y: 5, c: 0, t: 0}, {y: 5, c: 0, t: 0}]);
    const list = [{id: 'a', bb1: {'u_ryan-dow': {3: {y: 300, c: 1, t: 5, b: 1, bt: 5}}}}, {id: 'b', bb1: {'u_ryan-dow': {3: {y: 200, c: 1, t: 4}}}},
      {id: 'c', bb1: {'u_ryan-stewart': {3: {y: 250, c: 1, t: 5}}}}, {id: 'd', bb1: {'u_ryan-stewart': {3: {y: 260, c: 1, t: 6, b: 2, bt: 6}}, 'u_ryan-younggreen': {3: {y: 10, c: 0, t: 1}}}}];
    const rows = Object.fromEntries(BD.boardRows(3, list).map(r => [r.key, [r.y, r.b || 0]]));
    assert.deepEqual(rows, {'u_ryan-dow': [300, 1], 'u_ryan-stewart': [260, 2], 'u_ryan-younggreen': [10, 0]});
    assert.deepEqual(BD.seasonRows(list, 3).map(r => r.b || 0), [1, 2, 0], 'the season\'s best carries its tag');
    reset();
    const LB = DAILY.LB, posts = [], doc = {id: 'me2', nick: 'Ryan Dow', bb1: {}};
    Object.assign(LB, {merge: async body => { if (body.bb1) posts.push(JSON.parse(JSON.stringify(body))); }, ready: true, uid: 'me2', off: false, synced: true, all: [doc], raw: [doc]});
    DATA.setGuest('Ryan Dow'); await tick();
    const n = B.dayNumber();
    put('u_ryan-dow', {main: MAIN({best: 400, runs: 2, days: {[n]: {y: 400, c: 3, t: 9, r: 2, b: 3}, [n - 1]: {y: 120, c: 1, t: 8, r: 1}}})});
    posts.length = 0;
    assert.equal(await BD.autoPost(), true);
    const p = posts[0].bb1['u_ryan-dow'];
    assert.deepEqual([p[n], p[n - 1]], [{y: 400, c: 3, t: 9, b: 3, bt: 9}, {y: 120, c: 1, t: 8}], 'tagged and untagged days post as they are');
    // the board's write merges (Firestore's set with merge keeps fields a later write leaves out): a longer plain run, and an
    // older build's plain post, over a tagged day leave the old b behind, and the row is plain all the same
    const deep = (a, b) => { for (const k of Object.keys(b)) { if (b[k] && typeof b[k] === 'object') deep(a[k] = a[k] && typeof a[k] === 'object' ? a[k] : {}, b[k]); else a[k] = b[k]; } };
    LB.merge = async body => { posts.push(JSON.parse(JSON.stringify(body))); deep(doc, body); };
    doc.bb1 = {}; posts.length = 0;
    put('u_ryan-dow', {main: MAIN({best: 450, runs: 1, days: {[n]: {y: 450, c: 3, t: 9, r: 1, b: 1}}})}); // (450: 400 was sent above)
    await BD.autoPost();
    assert.equal(BD.boardRows(n, [doc])[0].b, 1, 'the boosted day: tagged');
    put('u_ryan-dow', {main: MAIN({best: 700, runs: 2, days: {[n]: {y: 700, c: 4, t: 20, r: 2}}})});
    await BD.autoPost();
    assert.deepEqual(doc.bb1['u_ryan-dow'][n], {y: 700, c: 4, t: 20, b: 1, bt: 9}, 'the doc keeps the old b');
    assert.deepEqual([BD.boardRows(n, [doc])[0].b, BD.seasonRows([doc], n)[0].b], [undefined, undefined], 'a longer plain run: untagged, Today and Season');
    doc.bb1['u_ryan-dow'][n] = {y: 900, c: 1, t: 400, b: 2, bt: 400};
    deep(doc, {bb1: {'u_ryan-dow': {[n]: {y: 950, c: 2, t: 500}}}}); // (an older build's post: {y, c, t})
    assert.equal(BD.boardRows(n, [doc])[0].b, undefined, 'an older build\'s plain post over a tag: untagged');
    DATA.setGuest(null); await tick();
  });

  const secs = ((Date.now() - t0) / 1000).toFixed(1);
  if (fails.length) {
    console.log(`check-challenges: ${fails.length} of ${checks} checks FAILED in ${areas.size} areas (${secs} s): ${fails.join('; ')}`);
    process.exit(1);
  }
  console.log(`check-challenges: all ${checks} checks passed in ${areas.size} areas (${[...areas].join(', ')}; rules compared with ${base ? base.slice(0, 7) : '?'}; ${secs} s)`);
  process.exit(0);
})().catch(e => { console.error('check-challenges: crashed:', e); process.exit(1); });
