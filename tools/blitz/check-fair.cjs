// Blitz Breakout's fairness bot (core/blitz.js, run in node): no seeded run has a death no play could avoid. For each seed
// a beam search plays the run on foot (no crates: a ride's spare life would hide a trap) at the narrowest band (240 units
// across, the least room ahead), choosing hold or let go every tenth of a second and keeping the BEAM survivors spread
// across the band's height. A seed where every line of play dies is reported with where and how. The physics are the
// game's own (step()); its random numbers are a copy of its generator that can be cloned with the run.
// Usage: node tools/blitz/check-fair.cjs [--seeds=1-120] [--yards=4000] [--beam=16]
const arg = (k, d) => { const a = process.argv.find(x => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const [S0, S1] = arg('seeds', '1-120').split('-').map(Number), YARDS = Number(arg('yards', 4000)), BEAM = Number(arg('beam', 16));
const CORE = arg('core', '../../js/core/blitz.js'), PER = Number(arg('per', 12)); // (another copy of the rules, to compare; steps of 1/120 s a choice)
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
      // keep the survivors spread over the band: one per slice of height (and how fast it's moving), the rest dropped
      const seen = new Map();
      for (const c of next) {
        const k = Math.floor(c.p.y / 18) * 8 + Math.max(0, Math.min(7, Math.floor((c.p.vy + 520) / 140)));
        if (!seen.has(k)) seen.set(k, c);
      }
      beam = [...seen.values()];
      if (beam.length > BEAM) { beam.sort((a, b) => a.p.y - b.p.y); const step = beam.length / BEAM; beam = Array.from({length: BEAM}, (_, i) => beam[Math.floor(i * step)]); }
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
