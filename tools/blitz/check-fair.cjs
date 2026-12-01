// Blitz Breakout's fairness bot (core/blitz.js, run in node): no seeded run has a death no play could avoid. For each seed
// a beam search plays the run on foot (no crates: a ride's spare life would hide a trap) at the narrowest band (240 units
// across, the least room ahead), choosing hold or let go every PER/120 s (default a twentieth of a second, about a
// person's fastest) and keeping BEAM survivors spread across the band's height and speed. A seed where every line of play
// dies is reported with where and how. The physics are the game's own (step()); its random numbers are a copy of its
// generator that can be cloned with the run. (A failure is a candidate, not proof: try it again with a wider --beam.)
// Usage: node tools/blitz/check-fair.cjs [--seeds=1-120] [--yards=5000] [--beam=96] [--per=6] [--core=<path>]
const arg = (k, d) => { const a = process.argv.find(x => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const [S0, S1] = arg('seeds', '1-120').split('-').map(Number), YARDS = Number(arg('yards', 5000)), BEAM = Number(arg('beam', 96));
const CORE = arg('core', '../../js/core/blitz.js'), PER = Number(arg('per', 6)); // (another copy of the rules, to compare; steps of 1/120 s a choice)
globalThis.localStorage = {getItem: () => null, setItem() {}, removeItem() {}};

function rngOf(st) {
  const f = () => {
    st.a = (st.a + 0x6D2B79F5) >>> 0;
    let t = st.a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.st = st;
  return f;
}
const clone = s => { const r = s.rng; s.rng = null; const c = structuredClone(s); s.rng = r; c.rng = rngOf({a: r.st.a}); return c; };

(async () => {
  const B = await import(CORE);
  const DT = 1 / 120, GOAL = YARDS * B.YD;
  const bad = [];
  let worst = Infinity;
  const t0 = Date.now();
  for (let seed = S0; seed <= S1; seed++) {
    let s = B.newRun(seed, 240);
    s.rng = rngOf({a: seed >>> 0});
    s.nextTok = Infinity; // (no rides)
    while (s.phase === 'intro') B.step(s, DT, false);
    let beam = [s], last = null;
    while (beam.length && beam[0].dist < GOAL) {
      const next = [];
      for (const b of beam) for (const held of [true, false]) {
        const c = clone(b);
        for (let i = 0; i < PER && c.phase === 'run'; i++) { B.step(c, DT, held); c.ev.length = 0; }
        if (c.phase === 'run') next.push(c); else last = c;
      }
      // keep the survivors spread over the band: only near-identical states merge (2 units of height, 20 a second of
      // speed: a coarse grid would keep throwing away a slow descent that hadn't left its cell yet), then, over BEAM,
      // an even pick across height bands, each band's states spread across their speeds
      // (a flaming football's warning follows him, so two states at the same height can face different balls: the balls'
      // lines are part of what's the same)
      const seen = new Map();
      for (const c of next) {
        const k = `${Math.round(c.p.y / 2)}|${Math.round(c.p.vy / 20)}|${c.ents.filter(e => e.k === 'ball' && e.state !== 'wait').map(e => Math.round(e.y / 3)).join(',')}`;
        if (!seen.has(k)) seen.set(k, c);
      }
      beam = [...seen.values()];
      if (beam.length > BEAM) {
        // first one state for each coarse cell of height and speed, picked evenly over the band, then the rest (the same
        // place facing different balls) till BEAM
        const cells = new Map(), rest = [];
        beam.forEach(c => { const k = Math.round(c.p.y / 8) * 1000 + Math.round(c.p.vy / 80); if (cells.has(k)) rest.push(c); else cells.set(k, c); });
        let first = [...cells.values()].sort((a, b) => a.p.y - b.p.y || a.p.vy - b.p.vy);
        if (first.length > BEAM) { const st = first.length / BEAM; first = Array.from({length: BEAM}, (_, i) => first[Math.floor(i * st)]); }
        else { const st = rest.length / Math.max(1, BEAM - first.length); first = first.concat(Array.from({length: Math.min(rest.length, BEAM - first.length)}, (_, i) => rest[Math.floor(i * st)])); }
        beam = first;
      }
    }
    if (!beam.length) {
      const yd = B.yards(last);
      bad.push({seed, yd, why: last.why, near: last.ents.filter(e => e.k !== 'coin' && (e.k !== 'zap' || Math.abs(e.x - last.x - 48) < 200)).map(e => e.k + (e.k === 'zap' ? `@${Math.round(e.x - last.x)},${Math.round(e.y)} len ${Math.round(e.len)} ang ${e.ang.toFixed(2)}${e.spin ? ' spin' : ''}` : e.k === 'ball' ? ` ${e.state} y ${Math.round(e.y)}` : e.k === 'laser' ? ` y ${Math.round(e.y)}` : ''))});
      worst = Math.min(worst, yd);
      console.log(`seed ${seed}: no way through at ${yd} yd (${last.why})`);
    }
  }
  const n = S1 - S0 + 1;
  console.log(`${n - bad.length}/${n} seeds playable to ${YARDS} yd on foot (beam ${BEAM}, ${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  if (bad.length) { console.log(JSON.stringify(bad, null, 1)); process.exit(1); }
})().catch(e => { console.error(e); process.exit(1); });
