// Blitz Breakout's sound (Dec 1 2026, Evan: "Continue with leaderboard, sound and ship"): every effect is made here with
// Web Audio, nothing downloaded. The jetpack's roar while he holds (and a ride's engine), coins, the wall bursting, the
// chains, the first-down line's warning and beam, a flaming football's alarm and whoosh, the hit, a ride's wreck, a ride
// picked up, a hop, a landing, a new place, and the card (a fanfare for a new best).
// Sound is on unless this phone turned it off (localStorage gg-blitz-sound '0'; the speaker in the corner). The audio
// starts only from a tap or key (browsers allow nothing before), is suspended while the game is hidden or paused (and
// while it's off), and closed when the screen goes. A phone without Web Audio plays nothing and the game goes on.
// Exports: create() -> {on(), set(on), unlock(), play(name, o), engine(kind, on, speed), suspend(), resume(), close()}.
import * as ui from '../core/ui.js';

const KEY = 'gg-blitz-sound';
export const soundOn = () => ui.lsGet(KEY) !== '0';

export function create() {
  let ac = null, out = null, noise = null, eng = null, dead = false, lastCoin = 0, coinRun = 0, on = soundOn();
  // ------------------------------------------------------------ the context, made from a gesture
  function make() {
    if (ac || dead) return ac;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      ac = new AC();
      const comp = ac.createDynamicsCompressor();
      comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 5; comp.attack.value = 0.003; comp.release.value = 0.2;
      out = ac.createGain(); out.gain.value = on ? 0.8 : 0;
      out.connect(comp); comp.connect(ac.destination);
      // two seconds of noise, for everything that hisses, crunches or roars
      noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    } catch (_) { ac = null; }
    return ac;
  }
  const now = () => ac.currentTime;
  const gain = (v = 0) => { const g = ac.createGain(); g.gain.value = v; return g; };
  // an envelope: up to peak in a, down to nothing by a + d
  function env(g, t, peak, a, d) {
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  function tone({type = 'sine', f0, f1 = f0, t = now(), a = 0.005, d = 0.2, v = 0.2, dest = out}) {
    const o = ac.createOscillator(), g = gain();
    o.type = type; o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + a + d);
    env(g, t, v, a, d);
    o.connect(g); g.connect(dest);
    o.start(t); o.stop(t + a + d + 0.05);
  }
  function hiss({t = now(), a = 0.005, d = 0.3, v = 0.3, type = 'lowpass', f0 = 2000, f1 = f0, q = 0.8, dest = out}) {
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = gain();
    s.buffer = noise; s.loop = true;
    f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + a + d);
    env(g, t, v, a, d);
    s.connect(f); f.connect(g); g.connect(dest);
    s.start(t, Math.random() * 1.5); s.stop(t + a + d + 0.05);
  }
  const NOTE = n => 440 * Math.pow(2, (n - 69) / 12); // (MIDI note to Hz)

  // ------------------------------------------------------------ the effects
  const FX = {
    coin() {
      const t = now();
      coinRun = t - lastCoin < 0.4 ? Math.min(coinRun + 1, 12) : 0;
      if (t - lastCoin < 0.035) return; // (a column of coins at once is one ping)
      lastCoin = t;
      const n = 88 + Math.floor(coinRun / 2);
      tone({type: 'square', f0: NOTE(n), t, d: 0.05, v: 0.035});
      tone({type: 'triangle', f0: NOTE(n + 5), t: t + 0.045, d: 0.14, v: 0.09});
    },
    smash() {
      const t = now();
      tone({type: 'sine', f0: 150, f1: 38, t, d: 0.45, v: 0.7});
      hiss({t, d: 0.7, v: 0.55, f0: 3600, f1: 260});
      for (let i = 0; i < 7; i++) hiss({t: t + 0.08 + i * 0.05 + Math.random() * 0.04, d: 0.06, v: 0.2, type: 'bandpass', f0: 600 + Math.random() * 1600, q: 2});
    },
    zap() { // caught on the chains
      const t = now();
      tone({type: 'sawtooth', f0: 95, f1: 70, t, d: 0.5, v: 0.22});
      tone({type: 'square', f0: 1400, f1: 300, t, d: 0.2, v: 0.05});
      for (let i = 0; i < 6; i++) hiss({t: t + i * 0.055, d: 0.04, v: 0.25, type: 'highpass', f0: 2500});
    },
    lineWarn() { // the first-down line's warning: two beeps
      const t = now();
      [0, 0.2].forEach(dt => tone({type: 'square', f0: 990, t: t + dt, d: 0.09, v: 0.05}));
    },
    beam() { // and the beam across
      const t = now();
      tone({type: 'sawtooth', f0: 180, f1: 420, t, a: 0.04, d: 0.85, v: 0.08});
      tone({type: 'sine', f0: 360, f1: 840, t, a: 0.04, d: 0.85, v: 0.1});
      hiss({t, a: 0.03, d: 0.8, v: 0.08, type: 'bandpass', f0: 3000, q: 1.5});
    },
    ballWarn() { // a flaming football coming: the alarm
      const t = now();
      [0, 0.16, 0.32].forEach((dt, i) => tone({type: 'triangle', f0: i % 2 ? 880 : 1175, t: t + dt, d: 0.12, v: 0.12}));
    },
    whoosh() { // one coming in, on fire
      const t = now();
      hiss({t, a: 0.12, d: 0.5, v: 0.4, type: 'bandpass', f0: 380, f1: 2400, q: 1.1});
      hiss({t: t + 0.02, a: 0.08, d: 0.55, v: 0.18, type: 'lowpass', f0: 900, f1: 300});
      for (let i = 0; i < 5; i++) hiss({t: t + 0.05 + Math.random() * 0.4, d: 0.03, v: 0.12, type: 'highpass', f0: 3000});
    },
    burst() { // the ball bursts on him: a fwoomp
      const t = now();
      hiss({t, a: 0.02, d: 0.5, v: 0.5, type: 'lowpass', f0: 300, f1: 2400});
      tone({type: 'sine', f0: 110, f1: 45, t, d: 0.35, v: 0.4});
    },
    hit() { // down he goes
      const t = now();
      tone({type: 'sine', f0: 170, f1: 48, t, d: 0.38, v: 0.75});
      hiss({t, d: 0.25, v: 0.4, f0: 1400, f1: 200});
    },
    thud(o = {}) {
      const t = now(), k = Math.max(0.25, Math.min(1, o.k == null ? 1 : o.k));
      tone({type: 'sine', f0: 120, f1: 55, t, d: 0.16, v: 0.45 * k});
      hiss({t, d: 0.08, v: 0.18 * k, f0: 900, f1: 200});
    },
    crash() { // a ride wrecked
      const t = now();
      hiss({t, a: 0.01, d: 0.9, v: 0.7, f0: 2200, f1: 160});
      tone({type: 'sine', f0: 95, f1: 32, t, d: 0.7, v: 0.7});
      for (let i = 0; i < 6; i++) hiss({t: t + 0.05 + i * 0.07 + Math.random() * 0.05, d: 0.05, v: 0.22, type: 'bandpass', f0: 1800 + Math.random() * 2500, q: 3});
    },
    mount() { // a ride picked up: up an arpeggio
      const t = now();
      [72, 76, 79, 84].forEach((n, i) => tone({type: 'triangle', f0: NOTE(n), t: t + i * 0.06, d: i === 3 ? 0.3 : 0.08, v: 0.13}));
    },
    hop() { tone({type: 'sine', f0: 260, f1: 620, d: 0.13, v: 0.16}); },
    zone() { // a new place
      const t = now();
      tone({type: 'sine', f0: NOTE(76), t, a: 0.02, d: 1.1, v: 0.07});
      tone({type: 'sine', f0: NOTE(83), t: t + 0.12, a: 0.02, d: 1.1, v: 0.06});
      hiss({t, a: 0.3, d: 0.6, v: 0.06, type: 'bandpass', f0: 600, f1: 3000, q: 0.7});
    },
    buy() { // the shop: ka-ching
      const t = now();
      [[84, 0], [88, 0.06], [91, 0.12], [96, 0.18]].forEach(([n, dt]) => tone({type: 'triangle', f0: NOTE(n), t: t + dt, d: dt > 0.15 ? 0.32 : 0.07, v: 0.1}));
      hiss({t: t + 0.18, a: 0.005, d: 0.2, v: 0.08, type: 'highpass', f0: 5000});
    },
    boost() { // a Head Start: the roar off the line
      const t = now();
      hiss({t, a: 0.05, d: 1.4, v: 0.45, type: 'bandpass', f0: 300, f1: 1800, q: 0.9});
      tone({type: 'sawtooth', f0: 70, f1: 220, t, a: 0.05, d: 1.2, v: 0.12});
    },
    wind() { // a Second Wind: up and away
      const t = now();
      tone({type: 'sine', f0: 300, f1: 900, t, d: 0.4, v: 0.25});
      [[79, 0.1], [84, 0.2], [88, 0.3]].forEach(([n, dt]) => tone({type: 'triangle', f0: NOTE(n), t: t + dt, d: 0.25, v: 0.11}));
    },
    goal() { // a challenge done: a bright two-note chime
      const t = now();
      tone({type: 'triangle', f0: NOTE(81), t, d: 0.07, v: 0.11});
      tone({type: 'triangle', f0: NOTE(88), t: t + 0.075, d: 0.24, v: 0.12});
      tone({type: 'sine', f0: NOTE(69), t, d: 0.32, v: 0.05});
    },
    level() { // a level up: a run up the scale into a chord, a shimmer over it
      const t = now();
      [67, 71, 74, 79].forEach((n, i) => tone({type: 'square', f0: NOTE(n), t: t + i * 0.08, d: 0.07, v: 0.045}));
      [79, 83, 86].forEach(n => tone({type: 'triangle', f0: NOTE(n), t: t + 0.34, a: 0.02, d: 0.9, v: 0.08}));
      hiss({t: t + 0.34, a: 0.02, d: 0.9, v: 0.06, type: 'highpass', f0: 6000});
    },
    skim() { // past a chain by a hair: a quick zip
      hiss({t: now(), d: 0.09, v: 0.07, type: 'bandpass', f0: 4200, f1: 1800, q: 2.5});
    },
    over(o = {}) { // the card
      const t = now();
      if (o.best) [60, 64, 67, 72, 76].forEach((n, i) => tone({type: 'triangle', f0: NOTE(n), t: t + i * 0.09, d: i === 4 ? 0.7 : 0.12, v: 0.13}));
      else [[67, 0], [60, 0.16]].forEach(([n, dt]) => tone({type: 'triangle', f0: NOTE(n), t: t + dt, d: 0.28, v: 0.1}));
    }
  };

  // ------------------------------------------------------------ the engine: the jetpack's roar, a ride's motor
  function engineMake() {
    if (eng || !ac) return eng;
    const s = ac.createBufferSource(); s.buffer = noise; s.loop = true;
    const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 0.6;
    const jet = gain(); s.connect(bp); bp.connect(jet); jet.connect(out);
    const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 58;
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 220;
    const mot = gain(); o.connect(lp); lp.connect(mot); mot.connect(out);
    s.start(); o.start();
    eng = {s, o, jet, mot, bp};
    return eng;
  }
  /** kind: 'jet' (the jetpack, or the Eagle's boost), 'motor' (the Buggy, the Truck), or null (quiet); on: firing;
   *  speed: the run's, for the motor's pitch. */
  let last = '';
  function engine(kind, firing, speed = 200) {
    if (!ac || dead || ac.state !== 'running') { last = ''; return; }
    const key = `${kind}|${!!firing}|${Math.round(speed / 25)}`;
    if (key === last) return; // (only a change is scheduled: a frame's worth of the same would pile up on the timeline)
    last = key;
    const e = engineMake(), t = now();
    e.jet.gain.setTargetAtTime(kind === 'jet' && firing ? 0.16 : 0, t, firing ? 0.03 : 0.08);
    e.bp.frequency.setTargetAtTime(kind === 'jet' && firing ? 900 : 500, t, 0.1);
    e.mot.gain.setTargetAtTime(kind === 'motor' ? 0.06 : 0, t, 0.1);
    e.o.frequency.setTargetAtTime(48 + speed * 0.12, t, 0.2);
  }

  return {
    on: () => on,
    /** Turns sound on or off (kept on this phone). */
    set(v) {
      on = !!v; ui.lsSet(KEY, on ? '1' : '0');
      if (ac) out.gain.setTargetAtTime(on ? 0.8 : 0, now(), 0.02);
      if (on) this.unlock(); else this.suspend(); // (off: the audio stops altogether, nothing left rendering)
    },
    /** From a tap or key: makes (or wakes) the audio. */
    unlock() {
      if (!on || dead) return;
      make();
      this.resume();
    },
    play(name, o) {
      if (!on || dead || !ac || ac.state !== 'running' || !FX[name]) return;
      try { FX[name](o); } catch (_) {}
    },
    engine,
    suspend() { if (ac && ac.state === 'running') { engine(null, false); ac.suspend().catch(() => {}); } },
    // (any state but running or closed: 'suspended', and iOS's 'interrupted' after a call, Siri or the app put away, which
    // never ends by itself when another app kept the audio)
    resume() { if (ac && on && !dead && ac.state !== 'running' && ac.state !== 'closed') ac.resume().catch(() => {}); },
    close() { dead = true; if (ac) { ac.close().catch(() => {}); ac = null; } },
    __dev: () => ({ac, state: ac ? ac.state : 'none', on})
  };
}
