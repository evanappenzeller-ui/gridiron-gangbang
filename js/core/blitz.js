// Blitz Breakout (Dec 1 2026, Evan: "Start designing a Jetpack joyride like game called blitz breakout"): the run's rules,
// pure and seeded so the checks can play it in node. A side-on endless flight: the runner bursts through the locker-room
// wall, then holds to fire his jetpack and lets go to fall (Evan's sprites since Dec 1 2026: views/blitz-sprites.js). The world
// scrolls right to left, faster the further he gets; the scenery is Evan's panoramas, one place after another (SCENES).
// Hazards: the chain gang's electrified chains (fixed, tilted or spinning), the first-down line (a warning, then a beam
// right across the field) and flaming footballs fired in from the right (a warning at the edge that follows him, locks,
// then the ball comes in on fire; Dec 1 2026, Evan: "Replace defenders with flaming footballs"). Coins in patterns; a crate gives a ride (the Eagle (the Warhawk or the Jet Bike), the Buggy (the ATV), the Truck (the Muscle Car): VEH) that takes
// one hit for him: it crashes and he flies on. Anything else ends the run: he tumbles, skids to a stop, the card shows.
// World units: y down, the band 0..H (ceiling CEIL, the floor FLOOR under his feet); x along the run, the camera's left
// edge at s.x. 12 units are a yard.
// Exports: H, FLOOR, CEIL, YD, SCENES, SCENE_TOP, sceneScale(sc), sceneWidth(sc), zoneAt(x), VEHICLES, newRun(seed, vw),
// step(s, dt, held), yards(s), ownYards(s), BOOST, boostOf(s), tallyOf(s), SKIM, BOOST_V, ITEM_MAX, chKey(p), cleanCh(v),
// playerBody(s), segDist, G, THRUST, VMAX_UP, VMAX_DN, speedAt(dist), fireSpeed(dist), BALL, START, dayNumber(t), profileKey(), storageKey(p), shopKey(p), load(p), save(rec, p), bank(run, p, at),
// moveRecord(from, to); the day's run: dayKey(p), dayOf(n, p), begin(run, p, at), keepLive(run, p), settleLive(p),
// testing(), setTest(on).
import {profileKey as selectedProfileKey} from './realm-active.js';

export const H = 400, CEIL = 18, FLOOR = 372, YD = 12;

// ---------------------------------------------------------------- The places he runs through
// Evan's panoramas (Dec 1 2026, "Use these for the background scenery": img/blitz/scenes/<id>-v1.webp, 2172 x 724, made
// by tools/blitz/scenes.py). Each is scaled so its `feet` line (image pixels: the floor in front of the back wall) sits on
// FLOOR and its top at SCENE_TOP (above the band, under the HUD on a phone). A place plays its picture `reps` times, every
// other one mirrored, so each join is seamless (the practice field once: mirrored, its yard numbers and GG would read
// backwards). The locker room comes first, once; the rest go round in order. Between two places, a dark gateway.
export const SCENE_TOP = -64;
export const SCENES = [
  {id: 'locker', name: 'The Locker Room', tag: 'TUNNEL', feet: 545, reps: 2},
  {id: 'practice', name: 'The Practice Field', tag: 'TWO-A-DAYS', feet: 575, reps: 1},
  {id: 'stadium', name: 'Game Day', tag: 'UNDER THE LIGHTS', feet: 585, reps: 2},
  {id: 'bar', name: 'The Sports Bar', tag: 'POSTGAME', feet: 560, reps: 2},
  {id: 'strip', name: 'The Strip', tag: 'HIGH ROLLERS', feet: 540, reps: 2},
  {id: 'desert', name: 'The Highway', tag: 'ROAD TRIP', feet: 590, reps: 2},
  {id: 'beach', name: 'The Boardwalk', tag: 'OFFSEASON', feet: 580, reps: 2}
].map(x => ({...x, w: 2172, h: 724}));
/** World units per image pixel for scene sc. */
export const sceneScale = sc => (FLOOR - SCENE_TOP) / sc.feet;
/** One picture's width in world units. */
export const sceneWidth = sc => sc.w * sceneScale(sc);
/** The place at world x: {n (the nth place of the run), sc (its SCENES index), start, len}. */
const ZCACHE = [{n: 0, sc: 0, start: 0, len: SCENES[0].reps * sceneWidth(SCENES[0])}];
export function zoneAt(x) {
  if (x < 0) return ZCACHE[0];
  while (ZCACHE[ZCACHE.length - 1].start + ZCACHE[ZCACHE.length - 1].len <= x) {
    const last = ZCACHE[ZCACHE.length - 1], n = last.n + 1, sc = 1 + (n - 1) % (SCENES.length - 1);
    ZCACHE.push({n, sc, start: last.start + last.len, len: SCENES[sc].reps * sceneWidth(SCENES[sc])});
  }
  let lo = 0, hi = ZCACHE.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (ZCACHE[m].start <= x) lo = m; else hi = m - 1; }
  return ZCACHE[lo];
}
export const VEHICLES = ['eagle', 'buggy', 'truck'];
// Each ride (Evan's sprites, Dec 1 2026): its hit circles [dx, dy, r] about where its wheels or talons are (world units),
// the highest its anchor may go (`top`, below the ceiling), and how it moves: the Eagle climbs while held and glides down
// (a bigger coin pull: its wings); the Buggy hops high on a tap; the Truck hops lower and runs 30% faster.
export const VEH = {
  // (fitted to Evan's sprites as drawn: views/blitz.js RIDE_FIT, the eagle 74 units wide, the buggy 94, the truck 96;
  // a little inside each outline, never its dust, flame or speed lines)
  // (the hops' gravity came down with his, Dec 1 2026: the same heights, longer in the air)
  eagle: {body: [[-20, -13, 15], [7, -16, 17], [25, -25, 10], [-7, -34, 12]], top: CEIL + 47, g: 720, thr: 1950, up: -330, dn: 320, mag: 34},
  buggy: {body: [[-22, -16, 16], [9, -17, 17], [31, -13, 11], [-4, -38, 12]], top: CEIL + 54, g: 1500, hop: -695},
  truck: {body: [[-29, -16, 16], [0, -18, 18], [29, -16, 16], [11, -34, 10]], top: CEIL + 45, g: 1500, hop: -598, speed: 1.3}
};
/** How much bigger than the art's own units he (and his rides, and the defenders) are drawn and hit. */
export const SIZE = 1.62;
const BODY = 34 * SIZE;      // feet to helmet top
// Gravity and the jetpack (Dec 1 2026, Evan: "The game is too difficult. Make the gravity less and slow it down": was
// 1550 / 3350 / -470 / 640): he falls about two thirds as hard and floats, and climbs a little gentler
export const G = 1000, THRUST = 2450, VMAX_UP = -430, VMAX_DN = 520;
const INTRO = 0.62;          // his charge from his stance into the wall
export const STANCE_X = 12;  // where he waits in his stance on the title screen
const PX_MIN = 46, PX_MAX = 170;

// ---------------------------------------------------------------- Random (mulberry32)
function rngOf(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const R = (s, a, b) => a + s.rng() * (b - a);
const pick = (s, arr) => arr[Math.floor(s.rng() * arr.length) % arr.length];

export const yards = s => Math.max(0, Math.floor(s.dist / YD));
/** The run's yards less a Head Start's (what the challenges count; a run quit during the boost: 0). */
export const ownYards = s => Math.max(0, yards(s) - (s.headYd || 0));
/** What boosted a run's yards (the leaderboard tags it): BOOST.head (it began with a Head Start) | BOOST.wind (a Second Wind
 *  saved it); 0: neither. (The Coin Magnet only pulls coins: never a boost.) */
export const BOOST = {head: 1, wind: 2};
export const boostOf = s => ((s.headYd || 0) > 0 ? BOOST.head : 0) | ((s.winds || 0) > 0 ? BOOST.wind : 0);
/** What the challenges read from a run (core/blitz-challenges.js): yards (his own), coins (not in a Head Start), whole
 *  coin patterns, footballs dodged, chains skimmed, rides picked up and wrecked, hops, first-down volleys beaten, the
 *  longest flight on foot and the yards on the turf (yards). */
export function tallyOf(s) {
  const T = s.tally || {};
  return {yd: ownYards(s), coins: T.c || 0, sweep: T.sweep || 0, dodge: T.dodge || 0, skim: T.skim || 0, rides: s.vehicles || 0,
    wrecks: s.crashes || 0, hops: T.hops || 0, lines: T.lines || 0, air: Math.floor((T.air || 0) / YD), turf: Math.floor((T.turf || 0) / YD)};
}
/** His x on screen (units from the camera's left edge): a fifth of the way in, more room ahead on a narrow phone. */
export const playerX = vw => Math.max(PX_MIN, Math.min(PX_MAX, vw * 0.2));
// It gets harder as it goes (Dec 1 2026, Evan: "The game should get progressively harder by increasing the running speed
// and football rocket speed"): the run starts slower (120 units a second, was 165) and keeps speeding up toward 320 (about
// 180 at 1,000 yards, 250 at 3,000, 285 at 5,000); a flaming football flies at fireSpeed over the run's, 200 at the start
// toward 460 (about 280 at 1,000 yards, 380 at 3,000), set as it's fired.
/** The run's speed (units a second) by how far it's gone: 120 at the start, toward 320. */
export const speedAt = dist => 120 + 200 * (1 - Math.exp(-dist / 36000));
/** A flaming football's speed over the run's (units a second) by how far the run has gone: 200, toward 460. */
export const fireSpeed = dist => 200 + 260 * (1 - Math.exp(-dist / 30000));
const diffOf = dist => Math.min(1, dist / 30000);

// The shop's gear on a run (core/blitz-shop.js runOptions): opts.magnet, the Coin Magnet's reach (coins inside it fly to
// him); opts.head, a Head Start's yards (out of the tunnel he rockets ahead at BOOST_V, untouchable, nothing fired at him,
// no crate; then a moment's blinking safety as he takes over); opts.wind, a Second Wind (the first hit on foot is shrugged
// off: up he goes with two seconds' safety). With none of them a run is as it always was.
export const BOOST_V = 820;
// how close past a chain (beyond its hit distance, in units) counts as a skim
export const SKIM = 18;
/** A new run. vw: the visible width in world units (the view sets s.vw as the screen changes); opts: the shop's gear. */
export function newRun(seed = (Date.now() ^ (Math.random() * 1e9)) >>> 0, vw = 260, opts = {}) {
  const s = {
    seed, rng: rngOf(seed), vw, t: 0, phase: 'intro', pt: 0, x: 0, dist: 0, speed: 0,
    p: {y: FLOOR, vy: 0, ground: true, land: 0, thrust: false, inv: 0, ix: STANCE_X, spin: 0, ang: 0, air: 0, bounce: 0, held: false},
    veh: null, ents: [], ev: [], coins: 0, rideClear: opts.rideClear !== false, nextAt: 0, nextTok: 0, defT: 0, laserUntil: 0, why: '', zone: 0,
    wallX: 0, vehicles: 0, crashes: 0,
    magR: Math.max(0, +opts.magnet || 0), headYd: Math.max(0, +opts.head || 0), wind: opts.wind ? 1 : 0, winds: 0, boostTo: 0,
    // what the challenges count (core/blitz-challenges.js, through tallyOf): coins (not in a Head Start), whole coin patterns,
    // footballs dodged, chains skimmed, hops, first-down volleys beaten, the longest flight on foot and yards on the turf
    // (units); a0: where the flight on foot began (-1: on the turf or a ride); vol: the line's volleys; lineHit: the one
    // that hit him (or his ride); lineThru: one whose beam he blinked through. Counting only: nothing here draws a random number or
// moves anything.
    tally: {c: 0, sweep: 0, dodge: 0, skim: 0, hops: 0, lines: 0, air: 0, turf: 0}, a0: -1, vol: 0, lineHit: 0, lineThru: 0
  };
  s.wallX = playerX(vw) + 22;
  s.nextAt = 760;            // a clear run out of the tunnel first
  s.nextTok = 2600 + R(s, 0, 900);
  s.defT = 5.5;
  return s;
}

// ---------------------------------------------------------------- Geometry
/** Distance from point (px, py) to the segment a-b. */
export function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
  let t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  const x = ax + t * dx - px, y = ay + t * dy - py;
  return Math.sqrt(x * x + y * y);
}
/** A chain's two ends now (world). */
export function zapEnds(e, t) {
  const a = e.ang + (e.spin || 0) * t, h = e.len / 2, c = Math.cos(a) * h, sn = Math.sin(a) * h;
  return [e.x - c, e.y - sn, e.x + c, e.y + sn];
}
/** What can be hit: circles {x, y, r} in world units (his body, or him on his vehicle). */
export function playerBody(s) {
  const x = s.x + playerX(s.vw), y = s.p.y;
  const v = s.veh && s.veh.kind, k = SIZE;
  const C = list => list.map(([dx, dy, r]) => ({x: x + dx * k, y: y + dy * k, r: r * k}));
  if (v && VEH[v]) return VEH[v].body.map(([dx, dy, r]) => ({x: x + dx, y: y + dy, r}));
  return C([[0, -9, 8.5], [0, -24, 9.5]]);
}

// ---------------------------------------------------------------- Spawning
// Chunks are laid ahead of the camera: coins, chains, crates; the first-down line and the flaming footballs run on clocks.
function coinsAt(s, x0, y0, shape) {
  const out = [];
  const add = (x, y) => out.push({k: 'coin', x: x0 + x, y: Math.max(CEIL + 16, Math.min(FLOOR - 12, y0 + y))});
  if (shape === 'line') for (let i = 0; i < 10; i++) add(i * 20, 0);
  else if (shape === 'wave') for (let i = 0; i < 16; i++) add(i * 18, Math.sin(i / 2.4) * 46);
  else if (shape === 'block') for (let r = 0; r < 3; r++) for (let c = 0; c < 7; c++) add(c * 19, r * 19 - 19);
  else if (shape === 'climb') for (let i = 0; i < 12; i++) add(i * 18, 70 - i * 13);
  else if (shape === 'arrow') { // a chevron pointing ahead
    for (let i = 0; i < 6; i++) { add(i * 17, -i * 14); add(i * 17, i * 14); }
    for (let i = 0; i < 5; i++) add(85 + i * 18, 0);
  }
  return out;
}
function zap(s, x, y, len, ang, spin = 0) { return {k: 'zap', x, y, len, ang, spin, t0: s.t}; }
// a pattern's coins share one tally (a challenge counts a pattern grabbed whole: none missed, none in a Head Start)
function grp(list) { const g = {n: list.length, got: 0, bad: 0}; list.forEach(c => { c.g = g; }); return list; }
function chunk(s) {
  const d = diffOf(s.dist), x0 = s.x + s.vw + 60, out = [];
  let w = 200; // the chunk's length ahead
  const roll = s.rng();
  const yMid = () => R(s, CEIL + 70, FLOOR - 70);
  if (roll < 0.24 - d * 0.08) {
    const shape = pick(s, ['line', 'wave', 'block', 'climb', 'arrow']);
    out.push(...grp(coinsAt(s, x0, yMid(), shape)));
    w = 320;
  } else {
    const kind = s.rng();
    if (kind < 0.36 || d < 0.08) { // one chain, maybe coins round it
      const ang = pick(s, [0, Math.PI / 2, Math.PI / 4, -Math.PI / 4]);
      const len = R(s, 80, 120 + d * 70);
      const y = ang === 0 ? R(s, CEIL + 30, FLOOR - 30) : R(s, CEIL + len / 2 * Math.abs(Math.sin(ang)) + 8, FLOOR - len / 2 * Math.abs(Math.sin(ang)) - 4);
      out.push(zap(s, x0 + 40, y, len, ang));
      if (s.rng() < 0.6) { const cy = y < H / 2 ? Math.min(FLOOR - 30, y + 90) : Math.max(CEIL + 30, y - 90); out.push(...grp(coinsAt(s, x0, cy, 'line'))); }
      w = 240;
    } else if (kind < 0.6) { // two staggered
      const up = s.rng() < 0.5;
      out.push(zap(s, x0 + 30, up ? R(s, CEIL + 60, H / 2 - 20) : R(s, H / 2 + 20, FLOOR - 60), R(s, 90, 130), Math.PI / 2));
      out.push(zap(s, x0 + 30 + R(s, 150, 220) - d * 40, up ? R(s, H / 2 + 30, FLOOR - 60) : R(s, CEIL + 60, H / 2 - 30), R(s, 90, 130), Math.PI / 2));
      w = 330;
    } else if (kind < 0.78 && d > 0.15) { // a spinner
      const len = R(s, 110, 150);
      out.push(zap(s, x0 + 70, R(s, CEIL + len / 2 + 10, FLOOR - len / 2 - 10), len, s.rng() * Math.PI, (s.rng() < 0.5 ? -1 : 1) * R(s, 1.1, 1.6 + d)));
      out.push(...grp(coinsAt(s, x0 - 10, R(s, CEIL + 40, FLOOR - 40), 'line').slice(0, 5)));
      w = 280;
    } else if (kind < 0.9 && d > 0.3) { // a gate: one from the ceiling, one from the floor, a gap between
      const gap = R(s, 140, 170) - d * 20, gy = R(s, CEIL + 40 + gap / 2, FLOOR - 40 - gap / 2);
      const top = gy - gap / 2 - CEIL, bot = FLOOR - (gy + gap / 2);
      if (top > 40) out.push(zap(s, x0 + 40, CEIL + top / 2, top, Math.PI / 2));
      if (bot > 40) out.push(zap(s, x0 + 40, gy + gap / 2 + bot / 2, bot, Math.PI / 2));
      out.push(...grp(coinsAt(s, x0 + 10, gy, 'line').slice(0, 4)));
      w = 260;
    } else { // a flat chain across, coins above or below
      const y = R(s, CEIL + 80, FLOOR - 80);
      out.push(zap(s, x0 + 60, y, R(s, 140, 190), 0));
      out.push(...grp(coinsAt(s, x0, y + (s.rng() < 0.5 ? -50 : 50), 'line')));
      w = 300;
    }
  }
  s.ents.push(...out);
  s.nextAt = s.x + s.vw + 60 + w + R(s, 70, 160) * (1.15 - d * 0.55);
}
// A ride's crate comes with clear air (s.rideClear, on unless a check turns it off to compare with older builds): it goes
// past any chain still ahead, nothing new is laid for RIDE_CLEAR[1] units after it, no beam or football is fired until
// he's reached it, and putting the ride on clears whatever's still to be fired and holds the clock RIDE_CALM seconds.
// Only places and clocks move: the rng is drawn exactly as before.
export const RIDE_CLEAR = [150, 720], RIDE_CALM = 1.8;
function crate(s) {
  let x = s.x + s.vw + 40;
  if (s.rideClear) {
    for (const e of s.ents) if (e.k === 'zap') x = Math.max(x, e.x + e.len / 2 + RIDE_CLEAR[0]);
    s.nextAt = Math.max(s.nextAt, x + RIDE_CLEAR[1] - 60);
    const travel = (x - s.x - playerX(s.vw)) / Math.max(1, s.speed);
    s.laserUntil = Math.max(s.laserUntil, s.t + travel + 0.3);
  }
  s.ents.push({k: 'tok', x, y: R(s, CEIL + 70, FLOOR - 60), kind: pick(s, VEHICLES), b: s.rng() * 6});
  s.nextTok = s.dist + R(s, 2600, 3800);
}
function laser(s) {
  const d = diffOf(s.dist), n = 1 + (s.rng() < 0.3 + d * 0.4 ? 1 : 0) + (d > 0.5 && s.rng() < 0.3 ? 1 : 0);
  // n rows at least GAP apart, placed so there is always room: n offsets in what's left of the band once the gaps are
  // taken out, sorted, then spread by the gaps (a pick-and-retry could find no room for a third and never return)
  const LO = CEIL + 34, HI = FLOOR - 14, GAP = 91, room = HI - LO - GAP * (n - 1);
  const rows = Array.from({length: n}, () => R(s, 0, room)).sort((p, q) => p - q).map((o, i) => LO + o + i * GAP);
  const v = ++s.vol; // (the volley, and its last row: a challenge counts the volley beaten when that one goes off)
  rows.forEach((y, i) => s.ents.push({k: 'laser', y, t0: s.t + i * 0.15, warn: 1.55, on: 0.95, v, last: i === n - 1}));
  s.laserUntil = s.t + 2.9;
  s.ev.push({k: 'laser'});
}
// A flaming football: its warning at the right edge follows him (aimed at his middle), locks, then the ball comes in
// at fireSpeed (v, by how far the run has gone) over the run's speed. Its hit box is the ball (BALL: half its length and
// half its height, x SIZE), never the flames trailing behind it.
export const BALL = [11, 6.5];
function fireball(s, delay = 0) {
  s.ents.push({k: 'ball', y: s.p.y - 20 * SIZE, t0: s.t + delay, warn: 1.35, lock: 0.3, fx: 0, state: 'wait'});
}
function clock(s) {
  const d = diffOf(s.dist);
  if (s.boostTo || s.t < s.laserUntil) return; // (nothing's fired at him while a Head Start carries him)
  s.defT -= 1;
  if (s.defT > 0) return;
  // the first-down line now and then, otherwise flaming footballs (one, two or three in a row as it gets on)
  // (never over a chain still ahead of him: a beam and a chain together could leave no way through)
  const clear = !s.ents.some(e => e.k === 'zap' && e.x + e.len / 2 > s.x);
  if (s.dist > 3200 && clear && s.rng() < 0.22 + d * 0.12) laser(s);
  else {
    const n = 1 + (s.rng() < d * 0.6 ? 1 : 0) + (s.rng() < d * 0.25 ? 1 : 0);
    for (let i = 0; i < n; i++) fireball(s, i * 0.55);
    s.ev.push({k: 'warn'});
  }
  s.defT = R(s, 5.5, 8.5) - d * 2.8;
}

// ---------------------------------------------------------------- The step
function hit(s, why) {
  if (s.veh) { // the vehicle takes it and he flies on
    s.ev.push({k: 'crash', kind: s.veh.kind, x: s.x + playerX(s.vw), y: s.p.y});
    s.veh = null; s.crashes++;
    s.p.inv = 1.5; s.p.vy = -430; s.p.ground = false; s.p.held = true; // (a fresh press after the bail)
    return;
  }
  if (s.wind > 0) { // a Second Wind: he shrugs it off and climbs away, safe for a moment
    s.wind--; s.winds++; s.a0 = s.dist; // (a flight on foot starts over)
    s.p.inv = 2; s.p.vy = -380; s.p.ground = false; s.p.held = true;
    s.ev.push({k: 'wind', why, x: s.x + playerX(s.vw), y: s.p.y});
    return;
  }
  s.phase = 'down'; s.pt = 0; s.why = why;
  s.p.vy = -260; s.p.ground = false; s.p.spin = 9; s.p.bounce = 0;
  s.ev.push({k: 'hit', why});
}
function mount(s, kind) {
  s.veh = {kind, t: 0, jump: false};
  s.vehicles++;
  s.p.vy = 0; s.p.inv = Math.max(s.p.inv, 0.3);
  if (s.rideClear) {
    for (const e of s.ents) if (e.k === 'ball' || (e.k === 'laser' && s.t < e.t0 + e.warn + e.on)) e.dead = true;
    s.laserUntil = Math.max(s.laserUntil, s.t + RIDE_CALM);
  }
  s.ev.push({k: 'mount', kind});
}
function movePlayer(s, dt, held) {
  const p = s.p, v = s.veh && s.veh.kind;
  const pressed = held && !p.held; p.held = held;
  let g = G, thr = held ? THRUST : 0, up = VMAX_UP, dn = VMAX_DN, top = CEIL + BODY;
  const V = v && VEH[v];
  if (V && V.hop) { thr = 0; g = V.g; if (pressed && p.ground) { p.vy = V.hop; p.ground = false; s.tally.hops++; s.ev.push({k: 'hop'}); } top = V.top; }
  else if (V) { g = V.g; thr = held ? V.thr : 0; up = V.up; dn = V.dn; top = V.top; }
  p.thrust = !!thr && held;
  p.vy = Math.max(up, Math.min(dn, p.vy + (g - thr) * dt));
  p.y += p.vy * dt;
  if (p.y >= FLOOR) {
    if (!p.ground) {
      if (p.vy > 220) { p.land = 0.24; s.ev.push({k: 'land', v: p.vy}); }
      p.ground = true;
    }
    p.y = FLOOR; p.vy = 0;
  } else if (p.y < FLOOR - 0.5) p.ground = false;
  if (p.y < top) { p.y = top; if (p.vy < 0) p.vy = 0; }
  p.air = p.ground ? 0 : p.air + dt;
  p.land = Math.max(0, p.land - dt);
  p.inv = Math.max(0, p.inv - dt);
}
function collide(s) {
  const B = playerBody(s), mag = (s.veh && VEH[s.veh.kind].mag) || 16;
  const near = (x, y, rr) => B.some(c => (c.x - x) ** 2 + (c.y - y) ** 2 < (c.r + rr) ** 2);
  for (const e of s.ents) {
    if (e.dead) continue;
    if (e.k === 'coin') {
      if (B.some(c => (c.x - e.x) ** 2 + (c.y - e.y) ** 2 < (c.r + mag) ** 2 * 0.55)) {
        e.dead = true; s.coins++; s.ev.push({k: 'coin', x: e.x, y: e.y});
        if (!s.boostTo) s.tally.c++;
        if (e.g) { if (s.boostTo) e.g.bad = 1; if (++e.g.got === e.g.n && !e.g.bad) { s.tally.sweep++; s.ev.push({k: 'sweep', x: e.x, y: e.y}); } }
      }
      continue;
    }
    if (e.k === 'tok') {
      if (!s.veh && near(e.x, e.y + Math.sin(s.t * 3 + e.b) * 6, 14)) { e.dead = true; mount(s, e.kind); }
      continue;
    }
    // (a football that goes through him while he's blinking isn't one he dodged)
    if (e.k === 'ball' && e.state === 'fly' && s.p.inv > 0 && !e.thru && B.some(c => Math.abs(c.x - e.fx) < c.r + BALL[0] * SIZE && Math.abs(c.y - e.y) < c.r + BALL[1] * SIZE)) e.thru = 1;
    // (nor a first-down volley whose beam he blinked through)
    if (e.k === 'laser' && s.p.inv > 0 && s.t - e.t0 > e.warn && s.t - e.t0 < e.warn + e.on && B.some(c => Math.abs(c.y - e.y) < c.r + 6)) s.lineThru = e.v;
    if (s.p.inv > 0 || s.phase !== 'run') continue;
    if (e.k === 'zap') {
      const [ax, ay, bx, by] = zapEnds(e, s.t - e.t0);
      if (B.some(c => segDist(c.x, c.y, ax, ay, bx, by) < c.r + 5)) { e.near = 3; hit(s, 'zap'); if (s.phase !== 'run') return; }
      else if (!e.near && B.some(c => segDist(c.x, c.y, ax, ay, bx, by) < c.r + 5 + SKIM)) e.near = 1; // (a skim, once it's behind him)
    } else if (e.k === 'laser') {
      const on = s.t - e.t0 > e.warn && s.t - e.t0 < e.warn + e.on;
      if (on && B.some(c => Math.abs(c.y - e.y) < c.r + 6)) { s.lineHit = e.v; hit(s, 'laser'); if (s.phase !== 'run') return; }
    } else if (e.k === 'ball' && e.state === 'fly') {
      if (B.some(c => Math.abs(c.x - e.fx) < c.r + BALL[0] * SIZE && Math.abs(c.y - e.y) < c.r + BALL[1] * SIZE)) {
        e.dead = true; s.ev.push({k: 'burst', x: e.fx, y: e.y}); hit(s, 'fire'); if (s.phase !== 'run') return;
      }
    }
  }
}
// his back edge (his ride's), once a step: what a football or a chain has to be behind to have gone past
function rearOf(s) {
  if (s.rear == null) s.rear = Math.min(...playerBody(s).map(c => c.x - c.r));
  return s.rear;
}
function moveEnts(s, dt) {
  s.rear = null;
  if (s.magR && s.phase === 'run') {
    // the Coin Magnet: a coin inside its reach is caught by it and flies to him (faster than he runs), till he has it
    const hx = s.x + playerX(s.vw), hy = s.p.y - 22 * SIZE, R2 = s.magR * s.magR;
    for (const e of s.ents) {
      if (e.k !== 'coin' || e.dead) continue;
      const dx = hx - e.x, dy = hy - e.y, d2 = dx * dx + dy * dy;
      if (!e.pull && d2 > R2) continue;
      e.pull = true;
      const d = Math.sqrt(d2) || 1, v = Math.min(d, (s.speed + 560) * dt);
      e.x += dx / d * v; e.y += dy / d * v;
    }
  }
  for (const e of s.ents) {
    if (e.k !== 'ball' || e.dead) continue;
    const age = s.t - e.t0;
    if (age < 0) continue;
    if (e.state === 'wait') e.state = 'warn';
    if (e.state === 'warn') {
      if (age < e.warn) e.y += ((s.p.y - 20 * SIZE) - e.y) * Math.min(1, dt * 3.2); // follows him
      if (age >= e.warn + e.lock) { e.state = 'fly'; e.fx = s.x + s.vw + 40; e.v = fireSpeed(s.dist); s.ev.push({k: 'fire', y: e.y}); }
    } else if (e.state === 'fly') {
      e.fx -= (s.speed + (e.v || fireSpeed(s.dist))) * dt;
      // gone past him: dodged, unless it went through him while he blinked, or he's blinking as it goes (or the run's over)
      if (!e.past && e.fx + BALL[0] * SIZE < rearOf(s) - 6) { e.past = 1; if (!e.thru && s.phase === 'run' && s.p.inv <= 0) s.tally.dodge++; }
    }
  }
  const left = s.x - 120;
  s.ents = s.ents.filter(e => {
    if (e.dead) return false;
    if (e.k === 'laser') {
      const keep = s.t - e.t0 < e.warn + e.on + 0.2;
      // a volley beaten: its last row gone off with him in the run, not hit by it and not blinking through any of its beams
      if (!keep && e.last && s.phase === 'run' && s.lineHit !== e.v && s.lineThru !== e.v) s.tally.lines++;
      return keep;
    }
    if (e.k === 'ball') return e.state !== 'fly' || e.fx > left;
    if (e.k === 'zap') {
      if (e.near === 1 && e.x + e.len / 2 < rearOf(s) - 6) { e.near = 2; if (s.phase === 'run' && s.p.inv <= 0) { s.tally.skim++; s.ev.push({k: 'skim'}); } }
      return e.x + e.len / 2 + 20 > left;
    }
    return e.x > left;
  });
  s.rear = null;
}

/** One step of dt seconds; held: the button's down. Events since the last step are in s.ev (the view takes them). */
export function step(s, dt, held) {
  dt = Math.min(dt, 1 / 30);
  s.t += dt; s.pt += dt;
  if (s.phase === 'intro') {
    // he charges out of his stance and lowers his shoulder into the wall; the run starts as it gives
    const u = Math.min(1, s.pt / INTRO);
    s.p.ix = STANCE_X + (playerX(s.vw) - STANCE_X) * u * u;
    if (s.pt >= INTRO) {
      s.phase = 'run'; s.pt = 0; s.speed = speedAt(0); s.ev.push({k: 'smash', x: s.wallX});
      if (s.headYd) { s.boostTo = s.headYd * YD; s.ev.push({k: 'boost'}); }
    }
    return s;
  }
  if (s.phase === 'run') {
    if (s.boostTo) {
      // a Head Start: he rockets out at BOOST_V, held mid-band, untouchable; then he takes over
      s.speed = BOOST_V;
      s.x += s.speed * dt; s.dist += s.speed * dt;
      const p = s.p;
      p.y += (H * 0.5 - p.y) * Math.min(1, dt * 3); p.vy = 0; p.ground = false; p.thrust = true; p.held = true;
      p.air += dt; p.inv = Math.max(p.inv, 0.4); p.land = 0;
      if (s.dist >= s.boostTo) { s.boostTo = 0; p.inv = 1.6; s.laserUntil = s.t + 1.5; s.ev.push({k: 'boostEnd'}); }
    } else {
      s.speed = speedAt(s.dist) * ((s.veh && VEH[s.veh.kind].speed) || 1);
      s.x += s.speed * dt; s.dist += s.speed * dt;
      if (s.veh) s.veh.t += dt;
      movePlayer(s, dt, held);
      // on foot: yards on the turf, and the longest flight from leaving it to landing (a ride starts it over)
      const T = s.tally;
      if (!s.veh && s.p.ground) { T.turf += s.speed * dt; s.a0 = -1; }
      else if (!s.veh) { if (s.a0 < 0) s.a0 = s.dist; T.air = Math.max(T.air, s.dist - s.a0); }
      else s.a0 = -1;
    }
    // a new place once he's crossed into it
    const z = zoneAt(s.x + playerX(s.vw)).n;
    if (z !== s.zone) { s.zone = z; s.ev.push({k: 'zone', n: z, sc: zoneAt(s.x + playerX(s.vw)).sc}); }
    if (s.x + s.vw >= s.nextAt && s.t >= s.laserUntil - 0.6) chunk(s);
    if (!s.veh && !s.boostTo && s.dist >= s.nextTok) crate(s);
    s.tick = (s.tick || 0) + dt;
    if (s.tick >= 1) { s.tick -= 1; clock(s); }
    moveEnts(s, dt);
    collide(s);
    return s;
  }
  if (s.phase === 'down') {
    // the tumble: he flies on, bounces, and skids to a stop as the camera slows
    s.speed *= Math.exp(-1.5 * dt);
    s.x += s.speed * dt; s.dist += s.speed * dt;
    const p = s.p;
    p.vy = Math.min(VMAX_DN, p.vy + G * dt); p.y += p.vy * dt;
    p.ang += p.spin * dt;
    if (p.y >= FLOOR) {
      p.y = FLOOR;
      if (p.vy > 160 && p.bounce < 3) { p.vy *= -0.42; p.spin *= 0.6; p.bounce++; s.ev.push({k: 'thud'}); }
      else { p.vy = 0; p.spin *= Math.exp(-6 * dt); p.ground = true; }
    }
    moveEnts(s, dt);
    if (s.speed < 12 && p.ground && s.pt > 0.8) { s.phase = 'over'; s.ev.push({k: 'over'}); }
    else if (s.pt > 4) { s.phase = 'over'; s.ev.push({k: 'over'}); }
  }
  return s;
}

// ---------------------------------------------------------------- Days (the leaderboard's: core/blitz-board.js)
// Day 1 is START (the game's first day), a new day at local midnight. One run a day since Dec 2 2026 (Evan: "Make the
// blitz breakout game mode a daily game. The Keepfall and Gridiron Rivals games should be the only repeatable games"; Dec 1-2
// had as many as you liked, the best counting): the day's run is the profile's first, wherever it ran (this phone's record,
// its run under way, or the board: another phone's). A run counts on the day it started (one crossing midnight too).
export const START = '2026-12-01';
/** The day number for a moment (local date): 1 on START, never below 1. */
export function dayNumber(t = new Date()) {
  const [y, m, d] = START.split('-').map(Number);
  return 1 + Math.max(0, Math.round((Date.UTC(t.getFullYear(), t.getMonth(), t.getDate()) - Date.UTC(y, m - 1, d)) / 86400000));
}

// ---------------------------------------------------------------- Each profile's record (this phone)
// gg-blitz:<profile key>:v1 = {best (yards), coins (banked: what the shop spends), runs, coinsBest, days: {n: {y (the
// day's best yards), c (that run's coins), t (when it was run), r (runs that day)}}: the last KEEP_DAYS days, for the
// leaderboard to post}; its shop, under a key of its own, gg-blitz-shop:<profile key>:v1 (so a tab still on a build
// from before the shop, banking a run, can never write over it): {own (['suit:<id>', 'flame:<id>'] bought), suit, flame
// (what he wears: 'home', 'classic' when nothing's picked), mag (the Coin Magnet's level, 0-3), head, wind (Head Starts and
// Second Winds held), useHead (a Head Start goes on the next run)} (core/blitz-shop.js sells them); and its challenges, the
// same way, gg-blitz-ch:<profile key>:v1: {v: 1, xp, lv (the level reached and paid), n (deals made), sw (the day of the
// last swap), a: [three slots: {id, t (tier 1-5), p (the best run, or the total)} or null], last: [three ids]}
// (core/blitz-challenges.js deals and settles them; this file keeps only their shape). load() gives all three as one
// record ({..., shop, ch}); save() writes all three, or none.
export const profileKey = () => selectedProfileKey() || 'visitor';
export const storageKey = (profile = profileKey()) => `gg-blitz:${profile}:v1`;
export const shopKey = (profile = profileKey()) => `gg-blitz-shop:${profile}:v1`;
export const chKey = (profile = profileKey()) => `gg-blitz-ch:${profile}:v1`;
const KEEP_DAYS = 60, MAX_YD = 999999;
const whole = (x, max = Infinity) => (Number.isFinite(+x) && +x >= 0 ? Math.min(max, Math.floor(+x)) : 0);
function cleanDays(v) {
  const out = {};
  if (!v || typeof v !== 'object') return out;
  Object.keys(v).map(Number).filter(n => Number.isInteger(n) && n >= 1).sort((a, b) => b - a).slice(0, KEEP_DAYS).forEach(n => {
    const d = v[n];
    if (!d || typeof d !== 'object' || !Number.isFinite(+d.y)) return;
    out[n] = {y: whole(d.y, MAX_YD), c: whole(d.c), t: Number(d.t) || 0, r: Math.max(1, whole(d.r))};
    if (Number.isInteger(d.b) && d.b >= 1 && d.b <= 3) out[n].b = d.b; // (the day's best was boosted: BOOST)
  });
  return out;
}
export const ITEM_MAX = 99;
function cleanShop(v) {
  const o = v && typeof v === 'object' ? v : {};
  const own = [...new Set((Array.isArray(o.own) ? o.own : []).filter(x => typeof x === 'string' && /^(suit|flame|hero):[a-z]{2,16}$/.test(x)))];
  const id = (x, d) => (typeof x === 'string' && /^[a-z]{2,16}$/.test(x) ? x : d);
  return {own, suit: id(o.suit, 'home'), flame: id(o.flame, 'classic'), hero: id(o.hero, 'seven'), mag: whole(o.mag, 3), head: whole(o.head, ITEM_MAX),
    wind: whole(o.wind, ITEM_MAX), useHead: o.useHead !== false};
}
/** The challenges' record, its shape only (whatever it held: a sane one). */
export function cleanCh(v) {
  const o = v && typeof v === 'object' ? v : {};
  const a = Array.isArray(o.a) ? o.a : [], last = Array.isArray(o.last) ? o.last : [];
  return {v: 1, xp: whole(o.xp, 1e7), lv: Math.max(1, Math.min(999, whole(o.lv) || 1)), n: whole(o.n, 1e9), sw: whole(o.sw, 1e9),
    a: [0, 1, 2].map(i => { const x = a[i]; return x && typeof x === 'object' && typeof x.id === 'string' && /^[a-z]{2,12}$/.test(x.id)
      ? {id: x.id, t: Math.max(1, Math.min(5, whole(x.t) || 1)), p: whole(x.p, 1e7)} : null; }),
    last: [0, 1, 2].map(i => (typeof last[i] === 'string' && /^[a-z]{2,12}$/.test(last[i]) ? last[i] : ''))};
}
const read = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (_) { return null; } };
/** {best (yards), coins (banked), runs, coinsBest, days, shop} for this profile on this phone. */
export function load(profile = profileKey()) {
  const v = read(storageKey(profile)), sh = read(shopKey(profile));
  return {best: whole(v && v.best), coins: whole(v && v.coins), runs: whole(v && v.runs), coinsBest: whole(v && v.coinsBest), days: cleanDays(v && v.days),
    shop: cleanShop(sh || (v && v.shop)), // (a record from before the shop had its own key kept it inside)
    ch: cleanCh(read(chKey(profile)))};
}
/** Writes a profile's whole record, its shop and its challenges (each only when the record has it, so a caller without
 *  one can't wipe it); false when the phone can't, and then nothing changed (what was written goes back as it was). */
export function save(rec, profile = profileKey()) {
  const writes = [[storageKey(profile), JSON.stringify({best: whole(rec.best, MAX_YD), coins: whole(rec.coins), runs: whole(rec.runs), coinsBest: whole(rec.coinsBest), days: cleanDays(rec.days)})]];
  if (rec.shop) writes.push([shopKey(profile), JSON.stringify(cleanShop(rec.shop))]);
  if (rec.ch) writes.push([chKey(profile), JSON.stringify(cleanCh(rec.ch))]);
  let was;
  try { was = writes.map(([k]) => localStorage.getItem(k)); } catch (_) { return false; }
  for (let i = 0; i < writes.length; i++) {
    try { if (was[i] !== writes[i][1]) localStorage.setItem(writes[i][0], writes[i][1]); } catch (_) {
      for (let j = i - 1; j >= 0; j--) { try { if (was[j] == null) localStorage.removeItem(writes[j][0]); else localStorage.setItem(writes[j][0], was[j]); } catch (_) {} }
      return false;
    }
  }
  return true;
}
/** Moves one profile's record onto another's (a guest who renamed: core/blitz-board.js), adding the two: bests the
 *  higher, coins and runs added, each day's best the longer (its runs added); the old record goes. Returns whether
 *  there was one to move (and it moved). */
export function moveRecord(from, to) {
  try {
    if (!from || from === to || localStorage.getItem(storageKey(from)) == null) return false;
    const a = load(from), b = load(to), days = Object.assign({}, b.days);
    const fresh = localStorage.getItem(storageKey(to)) == null && localStorage.getItem(shopKey(to)) == null && localStorage.getItem(chKey(to)) == null;
    // (the new name's slots when it has any dealt and stored: a record a shop write made, with none, doesn't count)
    const hasCh = cleanCh(read(chKey(to))).a.some(Boolean);
    Object.keys(a.days).forEach(n => {
      const x = a.days[n], y = days[n];
      days[n] = !y ? x : Object.assign({}, x.y > y.y ? x : y, {r: x.r + y.r});
    });
    // (the shop's too: everything either bought, what the new name wears unless it wears nothing yet, the better magnet,
    // the items held added, the Head Start switch as the new name had it, or as the old one did when the new name is new)
    const sa = a.shop, sb = b.shop;
    const shop = {own: [...new Set(sb.own.concat(sa.own))], suit: sb.suit !== 'home' ? sb.suit : sa.suit, flame: sb.flame !== 'classic' ? sb.flame : sa.flame, hero: sb.hero !== 'seven' ? sb.hero : sa.hero,
      mag: Math.max(sa.mag, sb.mag), head: Math.min(ITEM_MAX, sa.head + sb.head), wind: Math.min(ITEM_MAX, sa.wind + sb.wind), useHead: fresh ? sa.useHead : sb.useHead};
    // (and the challenges: the higher XP, level, deals and swap day, never the sum, so no level comes unearned or is paid
    // twice; the slots the new name has, if it has any, else the old name's)
    const ca = a.ch, cb = b.ch, slots = hasCh ? cb : ca;
    const ch = {v: 1, xp: Math.max(ca.xp, cb.xp), lv: Math.max(ca.lv, cb.lv), n: Math.max(ca.n, cb.n), sw: Math.max(ca.sw, cb.sw), a: slots.a, last: slots.last};
    const next = {best: Math.max(a.best, b.best), coins: a.coins + b.coins, runs: a.runs + b.runs, coinsBest: Math.max(a.coinsBest, b.coinsBest), days: cleanDays(days), shop, ch};
    if (!save(next, to)) return false;
    // (and the day's run: the new name's if it has one, else the old name's)
    const La = readLive(from), Lb = readLive(to);
    if (La && (!Lb || Lb.n < La.n)) writeLive(La, to);
    localStorage.removeItem(storageKey(from)); localStorage.removeItem(shopKey(from)); localStorage.removeItem(chKey(from)); localStorage.removeItem(dayKey(from));
    return true;
  } catch (_) { return false; }
}
// ---------------------------------------------------------------- The day's run (one a day)
// gg-blitz-day:<profile key>:v1 = {n (the day), t (when it started), y, c (its yards and coins so far), done (1: banked)}:
// the run under way, written as Break out is pressed and kept as it goes (keepLive), so one left behind (the app closed,
// the page reloaded) still counts, ending where it was (settleLive banks it: its yards and coins, no challenges). Its own
// key, so a tab still on a build from before (as many runs as you liked) never writes over it.
export const dayKey = (profile = profileKey()) => `gg-blitz-day:${profile}:v1`;
function readLive(profile) {
  const v = read(dayKey(profile));
  return v && typeof v === 'object' && Number.isInteger(v.n) && v.n >= 1
    ? {n: v.n, t: Number(v.t) || 0, y: whole(v.y, MAX_YD), c: whole(v.c), done: v.done === 1 ? 1 : 0} : null;
}
const writeLive = (v, profile) => { try { localStorage.setItem(dayKey(profile), JSON.stringify(v)); return true; } catch (_) { return false; } };
/** Day n as this profile has it on this phone: {played (a run banked or begun that day), y (its yards: the banked run's,
 *  else how far the one under way got), c, live (begun, not banked)}. The board (another phone's run) is
 *  core/blitz-board.js's: playedToday. */
export function dayOf(n = dayNumber(), profile = profileKey()) {
  const d = load(profile).days[n], L = readLive(profile), live = !!L && L.n === n && !L.done && !d;
  if (d) return {played: true, y: d.y, c: d.c, live: false};
  if (L && L.n === n) return {played: true, y: L.y, c: L.c, live};
  return {played: false, y: 0, c: 0, live: false};
}
/** Starts day n's run for this profile (the run's own day: run.day): false when that day's been played here, or the phone
 *  can't keep the start (a run it couldn't hold to one a day). */
export function begin(run, profile = profileKey(), at = new Date()) {
  const n = dayNumber(at);
  if (dayOf(n, profile).played) return false;
  if (!writeLive({n, t: at.getTime(), y: 0, c: 0, done: 0}, profile)) return false;
  run.day = n; run.at = at.getTime();
  return true;
}
/** Keeps how far the run under way has got (its day's, as begun). */
export function keepLive(run, profile = profileKey()) {
  const L = readLive(profile);
  if (!L || L.done || L.n !== run.day || run.banked) return;
  const y = Math.min(MAX_YD, yards(run)), c = whole(run.coins);
  if (y !== L.y || c !== L.c) writeLive({...L, y, c}, profile);
}
/** Banks a run left behind (begun, never banked: the page went) where it got to. Returns whether it did. */
export function settleLive(profile = profileKey()) {
  const L = readLive(profile);
  if (!L || L.done) return false;
  const rec = load(profile);
  if (rec.days[L.n]) return writeLive({...L, done: 1}, profile); // (banked by a build that didn't mark it)
  const days = Object.assign({}, rec.days, {[L.n]: {y: L.y, c: L.c, t: L.t || Date.now(), r: 1}});
  const next = {...rec, best: Math.max(rec.best, L.y), coins: rec.coins + L.c, runs: rec.runs + 1, coinsBest: Math.max(rec.coinsBest, L.c), days: cleanDays(days)};
  if (!save(next, profile)) return false;
  writeLive({...L, done: 1}, profile);
  return true;
}
// Evan's Test play (views/games.js testAll: every daily game in its sandbox): runs as often as he likes, never banked,
// posted or counted, and no gear used up.
let TEST = false;
export const testing = () => TEST;
export function setTest(on) { TEST = !!on; }

/** Banks a finished run (its day's best too), once: a second call gives the first's result. settle(next, run, profile)
 *  (core/blitz-challenges.js) judges the challenges on the record about to be saved, replacing its coins, shop and ch, and
 *  returns what it did (goals). Returns {rec, newBest, dayBest, saved, goals}. A storage failure changes nothing (newBest
 *  and dayBest are still reported; goals is null). */
export function bank(run, profile = profileKey(), at = new Date(), settle = null) {
  if (run.banked) return run.banked;
  // (n: the day it started on, one crossing midnight too)
  const rec = load(profile), yd = Math.min(MAX_YD, yards(run)), newBest = yd > rec.best, n = run.day || dayNumber(at);
  const day = rec.days[n], dayBest = !day || yd > day.y;
  const b = boostOf(run), best = {y: yd, c: run.coins, t: at.getTime(), r: (day ? day.r : 0) + 1};
  if (b) best.b = b; // (a boosted run: its tag goes with it to the leaderboard)
  const days = Object.assign({}, rec.days, {[n]: dayBest ? best : {...day, r: day.r + 1}});
  const next = {best: Math.max(rec.best, yd), coins: rec.coins + run.coins, runs: rec.runs + 1, coinsBest: Math.max(rec.coinsBest, run.coins), days: cleanDays(days), shop: rec.shop, ch: rec.ch};
  const goals = settle ? settle(next, run, profile) : null;
  if (!save(next, profile)) return {rec, newBest, dayBest, saved: false, goals: null};
  const L = run.day ? readLive(profile) : null;
  if (L && L.n === run.day && !L.done) writeLive({...L, y: yd, c: whole(run.coins), done: 1}, profile);
  return (run.banked = {rec: next, newBest, dayBest, saved: true, goals});
}
