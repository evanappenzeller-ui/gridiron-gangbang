// Blitz Breakout's drawn art (views/blitz.js draws with it; tools/blitz/booklet.cjs draws the booklet's hazards with it).
// Everything is drawn in world units on a 2D canvas (core/blitz.js: y down, the band 0..400, the floor at FLOOR).
//   The runner: a jointed rig (thighs, shins, arms, torso, helmet) posed by poseOf for each move: run (a stride that
//   keeps his lower foot on the ground, so he bobs), fly (the jetpack firing, legs kicking behind), fall (arms up,
//   legs reaching), land (a crouch that springs back), charge (shoulder down into the wall), stance (three-point, on the
//   title), tumble (knocked down, spinning), and the poses on each vehicle. Since Dec 1 2026 Evan's sprites draw him
//   (views/blitz-sprites.js) and this rig, in his colours, stands in while they load.
//   Hazards: the chain gang's chains between two down markers, crackling; the first-down line's warning and beam; the
//   flaming footballs (drawFireball) and their warning badge (drawWarn). (They replaced the diving defenders, Dec 1 2026.)
//   Pickups: coins (spinning), the gear crate (a vehicle inside).
//   Vehicles: the injury cart, the blimp, the rocket sled: since Dec 1 2026 only the stand-ins for Evan's Buggy, Eagle and
//   Truck while their sprites load (views/blitz.js FALLBACK_RIDE).
//   ZONES: five drawn sceneries, each painted in layers that move at their own pace past the band. Since Dec 1 2026 the
//   run's scenery is Evan's panoramas (views/blitz-scenes.js); these stand in while a picture loads.
import {H, CEIL, FLOOR} from '../core/blitz.js';

// (the hero's colours follow Evan's sprites since Dec 1 2026: red #7, white pants, red helmet; the drawn rig is the
// stand-in while they load)
export const COLORS = {
  jersey: '#C2202C', jersey2: '#8F1720', trim: '#FFFFFF', pants: '#EDEDED', pants2: '#BDBDBD', helmet: '#D2232F', helmet2: '#9C1621',
  stripe: '#FFFFFF', skin: '#C08A63', skin2: '#9A6A47', sock: '#EDEDED', cleat: '#15171C', mask: '#D9DDE3',
  cooler: '#FF7A1A', cooler2: '#C9530A', lid: '#F4F4F2', drink: '#9BF03A', flame: '#FFB21E',
  red: '#D2232F', red2: '#8F1720', redHelm: '#D2232F', ball: '#7A3F1C'
};
const TAU = Math.PI * 2;
/** A repeatable 0..1 for integer i (the scenery's layout). */
export const hash = (i, k = 0) => { let h = (i * 374761393 + k * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// ============================================================================ The rig
// Angles: a leg's or arm's angle from straight down, + swings it forward (toward +x, where he faces); k a knee's bend (the
// shin folds back), e an elbow's (the forearm folds forward). lean: the torso tipped forward.
const THIGH = 8.2, SHIN = 8, UPPER = 6.2, FORE = 6, TORSO = 11.5, HEAD = 6.3;
function limb(x, y, a, l) { return [x + Math.sin(a) * l, y + Math.cos(a) * l]; }
/** The pose for a move. m: 'run' | 'fly' | 'fall' | 'land' | 'charge' | 'stance' | 'tumble' | 'idle' | 'cart' | 'blimp' |
 *  'sled'; t: seconds; u: the move's own 0..1 (run: the stride phase; land: how much crouch is left). */
export function poseOf(m, t = 0, u = 0) {
  const P = {lean: 0.12, legs: [{a: 0, k: 0.1}, {a: 0, k: 0.1}], arms: [{a: 0.3, e: 0.8}, {a: 0.2, e: 2.1}], ball: true, grounded: false, hip: -16, jets: false};
  if (m === 'run' || m === 'charge') {
    const ph = u;
    const leg = q => ({a: 0.78 * Math.sin(q), k: 0.25 + 1.25 * Math.max(0, Math.sin(q + 2.1))});
    P.legs = [leg(ph + Math.PI), leg(ph)];
    P.arms = [{a: -0.9 * Math.sin(ph) + 0.2, e: 1.3}, {a: 0.25, e: 2.15}];
    P.lean = m === 'charge' ? 0.55 : 0.22; P.grounded = true;
    if (m === 'charge') P.arms[0] = {a: 1.5, e: 0.5};
  } else if (m === 'fly') {
    const f = Math.sin(t * 15);
    P.legs = [{a: -0.42 + 0.14 * f, k: 1.0}, {a: -0.12 - 0.14 * f, k: 1.25}];
    P.arms = [{a: 1.05 + 0.1 * f, e: 0.5}, {a: 0.25, e: 2.15}];
    P.lean = 0.16; P.jets = true;
  } else if (m === 'fall') {
    const f = Math.sin(t * 11);
    P.legs = [{a: 0.42 + 0.1 * f, k: 0.35}, {a: 0.08 - 0.1 * f, k: 0.75}];
    P.arms = [{a: 2.5 + 0.35 * f, e: 0.35}, {a: 0.3, e: 2.1}];
    P.lean = -0.06;
  } else if (m === 'land') {
    const c = u; // 1 just landed, 0 back up
    P.legs = [{a: 0.75 * c + 0.1, k: 1.7 * c + 0.15}, {a: 0.45 * c - 0.15, k: 1.3 * c + 0.2}];
    P.arms = [{a: 0.9 + 0.5 * c, e: 0.6}, {a: 0.25, e: 2.15}];
    P.lean = 0.2 + 0.35 * c; P.grounded = true; P.squash = 1 - 0.1 * c;
  } else if (m === 'stance') {
    const b = Math.sin(t * 2.4) * 0.03;
    P.legs = [{a: 1.15, k: 2.05}, {a: 0.35, k: 1.55}];
    P.arms = [{a: 0.1 + b, e: 0.1}, {a: 0.6, e: 1.4}];
    P.lean = 1.1 + b; P.grounded = true; P.ball = false;
  } else if (m === 'idle') {
    P.legs = [{a: 0.12, k: 0.15}, {a: -0.08, k: 0.1}]; P.grounded = true;
    P.arms = [{a: 0.2 + Math.sin(t * 2) * 0.05, e: 0.5}, {a: 0.25, e: 2.15}];
  } else if (m === 'tumble') {
    P.legs = [{a: 0.9, k: 0.3}, {a: -0.7, k: 0.6}];
    P.arms = [{a: 2.7, e: 0.2}, {a: -1.8, e: 0.4}];
    P.lean = 0; P.ball = false;
  } else if (m === 'cart') {
    P.legs = [{a: 1.5, k: 1.45}, {a: 1.35, k: 1.3}];
    P.arms = [{a: 1.25, e: 0.55}, {a: 1.15, e: 0.7}];
    P.lean = 0.08; P.ball = false;
  } else if (m === 'blimp') {
    P.legs = [{a: 0.05, k: 0.1}, {a: -0.05, k: 0.1}];
    P.arms = [{a: 2.6 + Math.sin(t * 6) * 0.35, e: 0.4}, {a: 0.25, e: 2.15}];
    P.lean = 0.02; P.grounded = true;
  } else if (m === 'sled') {
    P.legs = [{a: 1.0, k: 1.9}, {a: 0.5, k: 1.7}];
    P.arms = [{a: 1.3, e: 0.3}, {a: 0.25, e: 2.15}];
    P.lean = 0.85; P.grounded = true;
  }
  return P;
}
/** Draws a player with his feet at (0, 0) facing +x (the caller places, turns and flips him). kit: colours (COLORS);
 *  num: the number on his jersey. */
export function drawRig(ctx, P, kit, num = '22', t = 0) {
  const K = kit;
  // where the hip sits: a grounded pose stands on its lower foot
  const feet = P.legs.map(L => { const [kx, ky] = limb(0, 0, L.a, THIGH); return limb(kx, ky, L.a - L.k, SHIN); });
  const hipY = P.grounded ? -Math.max(feet[0][1], feet[1][1]) - 1.6 : P.hip;
  ctx.save();
  if (P.squash) { ctx.translate(0, 0); ctx.scale(1 + (1 - P.squash) * 0.6, P.squash); }
  const hip = [0, hipY];
  const sh = [hip[0] + Math.sin(P.lean) * TORSO, hip[1] - Math.cos(P.lean) * TORSO];
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const leg = (L, far) => {
    const [kx, ky] = limb(hip[0], hip[1], L.a, THIGH), [fx, fy] = limb(kx, ky, L.a - L.k, SHIN);
    ctx.strokeStyle = far ? K.pants2 : K.pants; ctx.lineWidth = 4.6;
    ctx.beginPath(); ctx.moveTo(hip[0], hip[1]); ctx.lineTo(kx, ky); ctx.stroke();
    ctx.strokeStyle = far ? shade(K.sock, -0.3) : K.sock; ctx.lineWidth = 3.6;
    ctx.beginPath(); ctx.moveTo(kx, ky); ctx.lineTo(fx, fy); ctx.stroke();
    // cleat
    const sa = L.a - L.k + Math.PI / 2;
    ctx.strokeStyle = K.cleat; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.moveTo(fx - Math.sin(sa) * 0.6, fy - Math.cos(sa) * 0.6 + 0.6); ctx.lineTo(fx + Math.sin(sa) * 3.4, fy + Math.cos(sa) * 3.4 + 0.6); ctx.stroke();
  };
  const arm = (A, far, ball) => {
    const [ex, ey] = limb(sh[0], sh[1] + 1, A.a, UPPER), [hx, hy] = limb(ex, ey, A.a + A.e, FORE);
    ctx.strokeStyle = far ? K.jersey2 : K.jersey; ctx.lineWidth = 3.8;
    ctx.beginPath(); ctx.moveTo(sh[0], sh[1] + 1); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.strokeStyle = far ? K.skin2 : K.skin; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(hx, hy); ctx.stroke();
    if (ball) {
      ctx.save(); ctx.translate(hx + 1.2, hy - 1.4); ctx.rotate(-0.5 + P.lean);
      ctx.fillStyle = K.ball || COLORS.ball; ctx.beginPath(); ctx.ellipse(0, 0, 4.6, 2.9, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 0.7; ctx.beginPath(); ctx.moveTo(-1.6, 0); ctx.lineTo(1.6, 0); ctx.stroke();
      ctx.restore();
      ctx.fillStyle = K.skin; ctx.beginPath(); ctx.arc(hx, hy, 1.7, 0, TAU); ctx.fill();
    } else { ctx.fillStyle = far ? K.skin2 : K.skin; ctx.beginPath(); ctx.arc(hx, hy, 1.6, 0, TAU); ctx.fill(); }
  };
  leg(P.legs[0], true);
  arm(P.arms[0], true, false);
  // the jetpack (in the stand-in: two coolers), on his back
  if (K.jets !== false) {
    ctx.save(); ctx.translate((hip[0] + sh[0]) / 2, (hip[1] + sh[1]) / 2); ctx.rotate(P.lean);
    coolers(ctx, P.jets, t);
    ctx.restore();
  }
  // torso: jersey with shoulder pads and a sleeve stripe
  ctx.save(); ctx.translate(hip[0], hip[1]); ctx.rotate(P.lean);
  ctx.fillStyle = K.pants; roundRect(ctx, -4.2, -3, 8.4, 5, 2); ctx.fill();
  ctx.fillStyle = K.jersey; roundRect(ctx, -4.6, -TORSO - 1.5, 9.8, TORSO + 0.5, 3); ctx.fill();
  ctx.fillStyle = K.jersey2; ctx.fillRect(-4.6, -3.2, 9.8, 1.4);
  ctx.fillStyle = K.jersey; ctx.beginPath(); ctx.ellipse(0.6, -TORSO + 0.3, 6.6, 3.6, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = K.trim; ctx.font = '800 6px "Barlow Condensed", "Arial Narrow", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(num, 0.6, -6.6);
  ctx.restore();
  leg(P.legs[1], false);
  // helmet
  const hd = [sh[0] + Math.sin(P.lean) * 5.2, sh[1] - Math.cos(P.lean) * 5.2];
  ctx.save(); ctx.translate(hd[0], hd[1]); ctx.rotate(P.lean * 0.6);
  ctx.fillStyle = K.helmet; ctx.beginPath(); ctx.ellipse(0, 0, HEAD, HEAD * 0.92, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = K.helmet2; ctx.beginPath(); ctx.ellipse(-1.2, 1.4, HEAD * 0.72, HEAD * 0.5, 0, 0, Math.PI); ctx.fill();
  ctx.strokeStyle = K.stripe; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(0, 0, HEAD - 0.9, Math.PI * 1.05, Math.PI * 1.75); ctx.stroke();
  ctx.fillStyle = '#20232A'; ctx.beginPath(); ctx.arc(-0.6, 0.6, 1.25, 0, TAU); ctx.fill(); // ear hole
  ctx.strokeStyle = K.mask; ctx.lineWidth = 1.1;
  ctx.beginPath(); ctx.moveTo(3.4, -1.2); ctx.lineTo(8.2, -0.6); ctx.lineTo(8, 3.6); ctx.lineTo(3.6, 4.4);
  ctx.moveTo(4.4, 1.6); ctx.lineTo(8.1, 1.6); ctx.stroke();
  ctx.restore();
  arm(P.arms[1], false, P.ball);
  ctx.restore();
}
function coolers(ctx, firing, t) {
  // two sideline coolers on a harness, nozzles out of the bottom
  const C = COLORS;
  for (const [dx, far] of [[-9.4, true], [-6.2, false]]) {
    ctx.fillStyle = far ? C.cooler2 : C.cooler; roundRect(ctx, dx - 3, -10.5, 6.4, 11.5, 1.6); ctx.fill();
    ctx.fillStyle = far ? '#cfcfcb' : C.lid; roundRect(ctx, dx - 3.4, -12.4, 7.2, 2.6, 1.2); ctx.fill();
    ctx.fillStyle = far ? '#9b3f05' : '#fff'; ctx.fillRect(dx - 3, -6, 6.4, 1); // the band round it
    ctx.fillStyle = '#3B3F48'; ctx.fillRect(dx - 1.3, 1, 2.6, 1.8);
    if (firing) {
      const f = 0.75 + 0.25 * Math.sin(t * 40 + dx);
      const g = ctx.createLinearGradient(0, 2.8, 0, 2.8 + 13 * f);
      g.addColorStop(0, '#FFF6C8'); g.addColorStop(0.35, C.flame); g.addColorStop(1, 'rgba(255,90,20,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(dx - 1.8, 2.8); ctx.quadraticCurveTo(dx, 2.8 + 16 * f, dx + 1.8, 2.8); ctx.fill();
    }
  }
  ctx.strokeStyle = '#2A2D35'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(-4, -9); ctx.lineTo(-2.6, -9); ctx.moveTo(-4, -3); ctx.lineTo(-2.6, -3); ctx.stroke();
}
/** The runner in a pose at (x, y) (feet) in world units. rot: turned about his middle; inv: blinking (just bailed out). */
export function drawRunner(ctx, P, x, y, t, {rot = 0, alpha = 1, num = '22', kit = COLORS} = {}) {
  ctx.save(); ctx.globalAlpha = alpha; ctx.translate(x, y);
  if (rot) { ctx.translate(0, -17); ctx.rotate(rot); ctx.translate(0, 17); }
  drawRig(ctx, P, kit, num, t);
  ctx.restore();
}
// A football's outline, pointed at both ends: half its length hx, half its height hy, about (0, 0).
function ballPath(ctx, hx, hy) {
  const c = hy * 1.33; // (a cubic's middle reaches 3/4 of its handles)
  ctx.beginPath(); ctx.moveTo(-hx, 0);
  ctx.bezierCurveTo(-hx * 0.62, -c, hx * 0.62, -c, hx, 0);
  ctx.bezierCurveTo(hx * 0.62, c, -hx * 0.62, c, -hx, 0);
  ctx.closePath();
}
// The fire streaming off the ball's back: a trail of glowing puffs, big and hot at the ball, smaller, redder and
// fainter behind, each wavering. len: how far it streams; r: the first puff's radius; layer: 0 the outer red, 1 the
// orange, 2 the white-hot core; x0: where it starts.
const FIRE = [['255,70,24', '200,24,14', 1, 0.9], ['255,150,36', '255,90,20', 0.68, 0.95], ['255,246,200', '255,206,80', 0.38, 1]];
function fire(ctx, t, len, r, layer, x0 = 2) {
  const [c0, c1, k, a] = FIRE[layer], n = 11;
  for (let i = n - 1; i >= 0; i--) {
    const u = i / (n - 1), x = x0 + u * len * (layer === 2 ? 0.5 : layer === 1 ? 0.78 : 1);
    const y = Math.sin(t * 21 + i * 1.35 + layer) * u * 4.2 + Math.sin(t * 9 + i) * u * 1.6;
    const rr = (r * Math.pow(1 - u, 0.75) + 1.2) * k * (0.9 + 0.1 * Math.sin(t * 33 + i * 2.1));
    const g = ctx.createRadialGradient(x, y, 0, x, y, rr);
    g.addColorStop(0, `rgba(${c0},${a * (1 - u * 0.55)})`); g.addColorStop(0.6, `rgba(${c1},${a * 0.6 * (1 - u * 0.7)})`); g.addColorStop(1, `rgba(${c1},0)`);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rr, 0, TAU); ctx.fill();
  }
}
/** The jetpack's flame in a shop's colours (core/blitz-shop.js FLAMES: Dec 1 2026), out of the nozzle at (x, y), along
 *  angle `ang` (radians; 0 points right), `len` world units long: puffs hot at the nozzle, cooler and fainter along it,
 *  wavering. style: {c: [core, middle, edge] 'r,g,b', rainbow}. */
export function drawJetFlame(ctx, x, y, ang, len, t, style) {
  const n = 9, ca = Math.cos(ang), sa = Math.sin(ang);
  const cols = flameCols(style, t);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let layer = 0; layer < 3; layer++) {
    const reach = len * (1 - layer * 0.28), r0 = len * (0.34 - layer * 0.09), col = cols[2 - layer];
    for (let i = n - 1; i >= 0; i--) {
      const u = i / (n - 1), flick = 0.86 + 0.14 * Math.sin(t * 37 + i * 2.3 + layer);
      const w = Math.sin(t * 19 + i * 1.4 + layer) * u * len * 0.08;
      const px = x + ca * u * reach - sa * w, py = y + sa * u * reach + ca * w;
      const rr = Math.max(0.5, r0 * Math.pow(1 - u, 0.7) * flick + 0.6);
      const g = ctx.createRadialGradient(px, py, 0, px, py, rr);
      g.addColorStop(0, `rgba(${col},${(0.95 - u * 0.6) * (layer === 2 ? 1 : 0.8)})`); g.addColorStop(1, `rgba(${col},0)`);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, py, rr, 0, TAU); ctx.fill();
    }
  }
  ctx.restore();
}
function hsl(h, s, l) {
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q, H = h / 360;
  const ch = t => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
  return [ch(H + 1 / 3), ch(H), ch(H - 1 / 3)].map(v => Math.round(v * 255)).join(',');
}
/** A flame style's colours for a moment ('r,g,b' core, middle, edge): a rainbow's turn as it burns. */
export function flameCols(style, t) {
  return style.rainbow ? [0, 1, 2].map(k => hsl((t * 240 + k * 50) % 360, k ? 0.95 : 0.6, k === 0 ? 0.92 : 0.6 - k * 0.08)) : style.c;
}
/** A flaming football (Dec 1 2026, Evan: "Replace defenders with flaming footballs"), its middle at (0, 0) in the art's
 *  units (the view scales by SIZE), flying left in a tight spiral, the fire streaming out behind it to the right. Its
 *  ball is 22 x 13 (core/blitz.js BALL: half of each); the flames are never hit. */
export function drawFireball(ctx, t) {
  ctx.save();
  // the heat round it
  const glow = ctx.createRadialGradient(6, 0, 2, 6, 0, 30);
  glow.addColorStop(0, 'rgba(255,150,40,.5)'); glow.addColorStop(1, 'rgba(255,90,20,0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(6, 0, 30, 0, TAU); ctx.fill();
  // the flames: the red outside, the orange, the white-hot core
  fire(ctx, t, 66, 16, 0, -3);
  fire(ctx, t, 66, 16, 1, -3);
  fire(ctx, t, 66, 16, 2, -1);
  // the ball, the fire licking its back half
  const hx = 11, hy = 6.5;
  const bg = ctx.createLinearGradient(0, -hy, 0, hy);
  bg.addColorStop(0, '#A85A2A'); bg.addColorStop(0.45, '#7A3F1C'); bg.addColorStop(1, '#4A220E');
  ballPath(ctx, hx, hy); ctx.fillStyle = bg; ctx.fill();
  ctx.save(); ballPath(ctx, hx, hy); ctx.clip();
  const sc = ctx.createLinearGradient(-hx, 0, hx, 0);
  sc.addColorStop(0, 'rgba(255,140,40,0)'); sc.addColorStop(0.55, 'rgba(255,120,30,.18)'); sc.addColorStop(1, 'rgba(255,170,60,.75)');
  ctx.fillStyle = sc; ctx.fillRect(-hx, -hy, hx * 2, hy * 2);
  // the spiral: the laces roll round it (on the far side they're out of sight)
  const spin = t * 26, ly = Math.sin(spin) * hy * 0.5, near = Math.cos(spin) > -0.45;
  if (near) {
    ctx.strokeStyle = '#F6EFE2'; ctx.lineWidth = 1.1; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-4.6, ly); ctx.lineTo(4.6, ly); ctx.stroke();
    ctx.lineWidth = 0.9;
    for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(i * 2, ly - 1.5); ctx.lineTo(i * 2, ly + 1.5); ctx.stroke(); }
  }
  // a shine along its top
  ctx.fillStyle = 'rgba(255,230,200,.22)'; ctx.beginPath(); ctx.ellipse(-2, -hy * 0.48, hx * 0.62, hy * 0.2, 0, 0, TAU); ctx.fill();
  ctx.restore();
  ballPath(ctx, hx, hy); ctx.strokeStyle = '#2B1407'; ctx.lineWidth = 0.9; ctx.stroke();
  // and flames licking over its back
  ctx.globalAlpha = 0.7; fire(ctx, t + 0.4, 24, 8, 1, 5); fire(ctx, t + 0.4, 24, 8, 2, 7);
  ctx.restore();
}
/** The warning for a flaming football at the right edge (x the edge's middle, y its line, the line it will come in on);
 *  k: 0..1 to launch; lock: the last beat (it stops following him). A football on fire in a red badge, and a !. */
export function drawWarn(ctx, x, y, t, k, lock) {
  const pulse = lock ? 1 : 0.55 + 0.45 * Math.abs(Math.sin(t * (6 + k * 16)));
  ctx.save(); ctx.translate(x, y); ctx.scale(1.4, 1.4);
  ctx.globalAlpha = pulse;
  ctx.fillStyle = lock ? '#FF2D2D' : 'rgba(210,35,47,.85)';
  ctx.beginPath(); ctx.arc(0, 0, lock ? 11 : 9.5, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6; ctx.stroke();
  // the ball, nose left, a flame off its back
  ctx.save(); ctx.translate(-0.6, 0.8); ctx.rotate(-0.32);
  ctx.fillStyle = '#FFC23A'; ctx.beginPath(); ctx.moveTo(2.5, -2.4); ctx.quadraticCurveTo(8.6 + Math.sin(t * 24), -0.4, 8.2, 0.2); ctx.quadraticCurveTo(8.6, 1, 2.5, 2.4); ctx.closePath(); ctx.fill();
  ballPath(ctx, 5.4, 3.3); ctx.fillStyle = '#FFFFFF'; ctx.fill();
  ctx.strokeStyle = COLORS.red; ctx.lineWidth = 0.8;
  ctx.beginPath(); ctx.moveTo(-2.2, 0); ctx.lineTo(2.2, 0); ctx.stroke();
  for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(i * 1.2, -0.9); ctx.lineTo(i * 1.2, 0.9); ctx.stroke(); }
  ctx.restore();
  // the !
  ctx.fillStyle = '#FFE24A'; ctx.beginPath(); ctx.arc(7.6, -7.6, 3.6, 0, TAU); ctx.fill();
  ctx.fillStyle = COLORS.red2; ctx.font = '800 6px "Barlow Condensed", "Arial Narrow", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('!', 7.6, -7.4);
  ctx.restore();
}

// ============================================================================ Hazards and pickups
/** A chain between two down markers (ends: world), crackling. */
export function drawZap(ctx, ax, ay, bx, by, t, seed = 0) {
  const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, nx = -uy, ny = ux;
  // glow
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(80,200,255,.18)'; ctx.lineWidth = 14; line(ctx, ax, ay, bx, by);
  ctx.strokeStyle = 'rgba(120,225,255,.32)'; ctx.lineWidth = 7; line(ctx, ax, ay, bx, by);
  // the chain's links
  ctx.strokeStyle = '#C9D2DC'; ctx.lineWidth = 1.3;
  const n = Math.max(2, Math.floor(L / 5.5));
  for (let i = 0; i < n; i++) {
    const c = (i + 0.5) / n, x = ax + dx * c, y = ay + dy * c;
    ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(dy, dx) + (i % 2 ? 0 : 0));
    ctx.beginPath(); ctx.ellipse(0, 0, 3.2, i % 2 ? 1.6 : 0.6, 0, 0, TAU); ctx.stroke(); ctx.restore();
  }
  // the crackle: two jagged arcs that change every frame
  const f = Math.floor(t * 24);
  for (let k = 0; k < 2; k++) {
    ctx.strokeStyle = k ? '#FFFFFF' : '#7FE3FF'; ctx.lineWidth = k ? 0.9 : 1.8;
    ctx.beginPath(); ctx.moveTo(ax, ay);
    const m = Math.max(3, Math.floor(L / 12));
    for (let i = 1; i < m; i++) { const c = i / m, o = (hash(f * 13 + i, seed + k) - 0.5) * 9; ctx.lineTo(ax + dx * c + nx * o, ay + dy * c + ny * o); }
    ctx.lineTo(bx, by); ctx.stroke();
  }
  // the down markers at each end
  for (const [x, y] of [[ax, ay], [bx, by]]) marker(ctx, x, y, t);
  void ux;
}
function marker(ctx, x, y, t) {
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = 'rgba(120,225,255,.35)'; ctx.beginPath(); ctx.arc(0, 0, 9 + Math.sin(t * 20) * 1.2, 0, TAU); ctx.fill();
  const housing=ctx.createLinearGradient(-6,-6,6,6);housing.addColorStop(0,'#ffe7ac');housing.addColorStop(.3,'#ffae43');housing.addColorStop(1,'#b95621');ctx.fillStyle=housing; roundRect(ctx, -6, -6, 12, 12, 3); ctx.fill();
  ctx.fillStyle = '#1A1C22'; ctx.fillRect(-6, -1.4, 12, 2.8);
  ctx.strokeStyle = '#FFE2C8'; ctx.lineWidth = 1; roundRect(ctx, -6, -6, 12, 12, 3); ctx.stroke();
  ctx.restore();
}
/** The first-down line across the screen (x0..x1) at y: k < 1 the warning (how far in), on: the beam. */
export function drawLaser(ctx, x0, x1, y, t, k, on, fade = 1) {
  ctx.save();
  if (!on) {
    ctx.globalAlpha = 0.35 + 0.45 * Math.abs(Math.sin(t * (5 + k * 14)));
    ctx.strokeStyle = '#FFE24A'; ctx.lineWidth = 1.2; ctx.setLineDash([6, 5]); ctx.lineDashOffset = -t * 40;
    line(ctx, x0 + 14, y, x1 - 14, y); ctx.setLineDash([]);
  } else {
    ctx.globalAlpha = fade;
    ctx.fillStyle = 'rgba(255,226,74,.22)'; ctx.fillRect(x0, y - 11, x1 - x0, 22);
    ctx.fillStyle = 'rgba(255,226,74,.55)'; ctx.fillRect(x0, y - 6, x1 - x0, 12);
    ctx.fillStyle = '#FFE95E'; ctx.fillRect(x0, y - 3.4, x1 - x0, 6.8);
    ctx.fillStyle = '#FFFDE8'; ctx.fillRect(x0, y - 1.2, x1 - x0, 2.4);
  }
  ctx.globalAlpha = 1;
  // the emitters: a yardage box at each edge
  for (const [x, s] of [[x0 + 7, 1], [x1 - 7, -1]]) {
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = '#20232B'; roundRect(ctx, -7, -8, 14, 16, 3); ctx.fill();
    ctx.fillStyle = on ? '#FFE95E' : (Math.sin(t * 12) > 0 ? '#FFE95E' : '#6B5E1A'); ctx.fillRect(-4, -4, 8, 8);
    ctx.fillStyle = '#20232B'; ctx.font = '800 7px "Barlow Condensed", "Arial Narrow", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(on ? '' : '!', 0, 0.3);
    void s; ctx.restore();
  }
  ctx.restore();
}
/** A coin, spinning. */
export function drawCoin(ctx, x, y, t, r = 6) {
  const w = Math.max(.24, Math.abs(Math.cos(t * 3.5 + x * .045)));
  ctx.save();ctx.translate(x,y);
  const aura=ctx.createRadialGradient(0,0,r*.2,0,0,r*2.4);aura.addColorStop(0,'rgba(255,212,68,.26)');aura.addColorStop(1,'rgba(255,212,68,0)');
  ctx.fillStyle=aura;ctx.fillRect(-r*2.4,-r*2.4,r*4.8,r*4.8);
  ctx.scale(w,1);
  ctx.fillStyle='#80521b';ctx.beginPath();ctx.ellipse(1,1,r,r,0,0,TAU);ctx.fill();
  const metal=ctx.createLinearGradient(-r,-r,r,r);metal.addColorStop(0,'#fff9d4');metal.addColorStop(.25,'#ffe67b');metal.addColorStop(.55,'#f4ba32');metal.addColorStop(.8,'#e69720');metal.addColorStop(1,'#fff0a0');
  ctx.fillStyle=metal;ctx.beginPath();ctx.arc(0,0,r,0,TAU);ctx.fill();
  ctx.strokeStyle='#fff3ad';ctx.lineWidth=.65;ctx.stroke();ctx.strokeStyle='#ae711c';ctx.lineWidth=.8;ctx.beginPath();ctx.arc(0,0,r-1.4,0,TAU);ctx.stroke();
  ctx.fillStyle='#a4681d';ctx.beginPath();ctx.ellipse(0,0,r*.47,r*.28,-.6,0,TAU);ctx.fill();
  ctx.strokeStyle='#fff6c7';ctx.lineWidth=.7;ctx.beginPath();ctx.moveTo(-1.7,1);ctx.lineTo(1.7,-1);ctx.stroke();
  ctx.fillStyle='rgba(255,255,255,.85)';ctx.beginPath();ctx.ellipse(-r*.3,-r*.45,r*.35,r*.13,-.3,0,TAU);ctx.fill();ctx.restore();
}
/** A beveled power capsule: a blue energy core in an orange hazard frame. Same pickup bounds. */
export function drawCrate(ctx, x, y, t) {
  ctx.save();ctx.translate(x,y);const pulse=.5+.5*Math.sin(t*4);
  const aura=ctx.createRadialGradient(0,0,3,0,0,27);aura.addColorStop(0,`rgba(71,230,237,${.2+pulse*.1})`);aura.addColorStop(1,'rgba(71,230,237,0)');ctx.fillStyle=aura;ctx.fillRect(-27,-27,54,54);
  ctx.strokeStyle='rgba(126,242,245,.38)';ctx.lineWidth=.7;ctx.setLineDash([3,4]);ctx.beginPath();ctx.arc(0,0,21+pulse,0,TAU);ctx.stroke();ctx.setLineDash([]);
  ctx.rotate(Math.sin(t*2.2)*.07);
  ctx.fillStyle='#071725';roundRect(ctx,-13,-13,26,26,5);ctx.fill();
  const frame=ctx.createLinearGradient(0,-13,0,13);frame.addColorStop(0,'#fff0ad');frame.addColorStop(.25,'#ffcd63');frame.addColorStop(1,'#ce7b30');ctx.strokeStyle=frame;ctx.lineWidth=2.2;roundRect(ctx,-12,-12,24,24,4);ctx.stroke();
  const core=ctx.createLinearGradient(-8,-8,8,8);core.addColorStop(0,'#46e4e1');core.addColorStop(1,'#116574');ctx.fillStyle=core;roundRect(ctx,-8,-8,16,16,2);ctx.fill();
  ctx.fillStyle='#efffff';ctx.beginPath();ctx.moveTo(2,-7);ctx.lineTo(-4,1);ctx.lineTo(0,1);ctx.lineTo(-2,7);ctx.lineTo(5,-2);ctx.lineTo(1,-2);ctx.closePath();ctx.fill();
  for(const xx of [-10,10])for(const yy of [-10,10]){ctx.fillStyle='#071725';ctx.beginPath();ctx.arc(xx,yy,1.1,0,TAU);ctx.fill();}
  ctx.fillStyle='#fff7cc';ctx.fillRect(-7,-14,14,1);ctx.restore();
}

// ============================================================================ Vehicles (x, y: where his feet would be)
export function drawCart(ctx, x, y, t, riderP, run) {
  ctx.save(); ctx.translate(x, y);
  // canopy and posts
  ctx.strokeStyle = '#9AA3AE'; ctx.lineWidth = 1.6; line(ctx, -20, -14, -18, -40); line(ctx, 14, -14, 12, -40);
  ctx.fillStyle = '#E8ECF1'; roundRect(ctx, -24, -44, 42, 5, 2); ctx.fill();
  ctx.fillStyle = COLORS.red; ctx.fillRect(-24, -40, 42, 1.6);
  // rider in the seat
  ctx.save(); ctx.translate(-3, 0); drawRig(ctx, riderP, {...COLORS, jets: false}, '22', t); ctx.restore();
  // body
  ctx.fillStyle = '#F7F8FA'; ctx.beginPath(); ctx.moveTo(-27, -16); ctx.lineTo(10, -16); ctx.quadraticCurveTo(22, -16, 25, -6); ctx.lineTo(25, -3); ctx.lineTo(-27, -3); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#B9C0C9'; ctx.lineWidth = 1; ctx.stroke();
  ctx.fillStyle = COLORS.red; ctx.fillRect(-13, -14, 3, 9); ctx.fillRect(-16, -11, 9, 3); // the cross
  ctx.fillStyle = '#2B2F38'; ctx.fillRect(-27, -6, 52, 2.4);
  // wheels
  for (const wx of [-17, 16]) {
    ctx.fillStyle = '#16181D'; ctx.beginPath(); ctx.arc(wx, -4.5, 5, 0, TAU); ctx.fill();
    ctx.fillStyle = '#AEB6C0'; ctx.beginPath(); ctx.arc(wx, -4.5, 2.2, 0, TAU); ctx.fill();
    const a = -run * 0.2; ctx.strokeStyle = '#16181D'; ctx.lineWidth = 0.8; line(ctx, wx + Math.cos(a) * 2.2, -4.5 + Math.sin(a) * 2.2, wx - Math.cos(a) * 2.2, -4.5 - Math.sin(a) * 2.2);
  }
  // headlight
  ctx.fillStyle = '#FFF4B0'; ctx.beginPath(); ctx.arc(23, -9, 1.6, 0, TAU); ctx.fill();
  ctx.restore();
}
export function drawBlimp(ctx, x, y, t, riderP, firing) {
  ctx.save(); ctx.translate(x, y);
  // rider in the gondola
  ctx.save(); ctx.translate(0, -22); drawRig(ctx, riderP, {...COLORS, jets: false}, '22', t); ctx.restore();
  // gondola
  ctx.fillStyle = '#3A3F4B'; roundRect(ctx, -11, -32, 22, 12, 3); ctx.fill();
  ctx.fillStyle = '#9FD6FF'; ctx.fillRect(-8, -30, 4, 4); ctx.fillRect(-2, -30, 4, 4); ctx.fillRect(4, -30, 4, 4);
  ctx.strokeStyle = '#2A2E37'; ctx.lineWidth = 1; line(ctx, -9, -32, -13, -40); line(ctx, 9, -32, 13, -40);
  // envelope
  const g = ctx.createLinearGradient(0, -72, 0, -36);
  g.addColorStop(0, '#F5F7FA'); g.addColorStop(0.6, '#C7CED8'); g.addColorStop(1, '#8D96A3');
  ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, -54, 36, 18, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = COLORS.jersey; ctx.beginPath(); ctx.ellipse(0, -54, 36, 6, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = '800 9px "Barlow Condensed", "Arial Narrow", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('BLITZ', 2, -53.6);
  // fins
  ctx.fillStyle = COLORS.jersey2;
  ctx.beginPath(); ctx.moveTo(-30, -60); ctx.lineTo(-44, -74); ctx.lineTo(-40, -58); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-30, -48); ctx.lineTo(-44, -36); ctx.lineTo(-40, -50); ctx.closePath(); ctx.fill();
  // propeller
  const pw = Math.abs(Math.sin(t * (firing ? 40 : 18))) * 7;
  ctx.fillStyle = 'rgba(40,44,52,.75)'; ctx.beginPath(); ctx.ellipse(-44, -54, 1.6, pw + 1, 0, 0, TAU); ctx.fill();
  ctx.restore();
}
export function drawSled(ctx, x, y, t, riderP, firing) {
  ctx.save(); ctx.translate(x, y);
  // rocket flame behind
  const f = firing ? 1 : 0.55, fl = (12 + 8 * Math.sin(t * 45)) * f;
  const g = ctx.createLinearGradient(-26, 0, -26 - fl - 10, 0);
  g.addColorStop(0, '#FFF6C8'); g.addColorStop(0.4, '#FF9E1A'); g.addColorStop(1, 'rgba(255,60,20,0)');
  ctx.fillStyle = g;
  for (const yy of [-12, -5]) { ctx.beginPath(); ctx.moveTo(-25, yy - 2.6); ctx.quadraticCurveTo(-26 - fl - 12, yy, -25, yy + 2.6); ctx.fill(); }
  // rockets
  ctx.fillStyle = '#5A606C'; roundRect(ctx, -26, -15, 12, 5, 2); ctx.fill(); roundRect(ctx, -26, -8, 12, 5, 2); ctx.fill();
  // skids and frame
  ctx.strokeStyle = '#8F98A5'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-22, -1.5); ctx.lineTo(18, -1.5); ctx.quadraticCurveTo(25, -1.5, 25, -7); ctx.stroke();
  ctx.lineWidth = 1.6; line(ctx, -18, -2, -18, -9); line(ctx, 6, -2, 6, -9);
  ctx.fillStyle = '#6E7783'; ctx.fillRect(-20, -10, 30, 3);
  // rider crouched on the deck
  ctx.save(); ctx.translate(-6, -10); drawRig(ctx, riderP, {...COLORS, jets: false}, '22', t); ctx.restore();
  // the blocking pads at the front
  ctx.fillStyle = COLORS.red; roundRect(ctx, 10, -30, 10, 26, 3); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.fillRect(10, -20, 10, 2.5);
  ctx.strokeStyle = COLORS.red2; ctx.lineWidth = 1; roundRect(ctx, 10, -30, 10, 26, 3); ctx.stroke();
  ctx.restore();
}

// ============================================================================ The breakout wall
/** The locker-room wall he runs through (x: its left face; it stands from the ceiling to the floor). */
export function drawWall(ctx, x, t) {
  const top = CEIL, bot = FLOOR, w = 22;
  ctx.save();
  ctx.fillStyle = '#8E3B2A'; ctx.fillRect(x, top, w, bot - top);
  ctx.strokeStyle = '#5E2419'; ctx.lineWidth = 1;
  for (let r = 0, y = top; y < bot; r++, y += 9) {
    line(ctx, x, y, x + w, y);
    for (let cx = x + (r % 2 ? 5.5 : 0); cx < x + w; cx += 11) line(ctx, cx, y, cx, Math.min(bot, y + 9));
  }
  // the painted banner on its face: BREAK OUT
  ctx.fillStyle = COLORS.jersey; ctx.fillRect(x - 0.5, H / 2 - 64, w + 1, 128);
  ctx.fillStyle = COLORS.helmet; ctx.fillRect(x - 0.5, H / 2 - 64, w + 1, 4); ctx.fillRect(x - 0.5, H / 2 + 60, w + 1, 4);
  ctx.save(); ctx.translate(x + w / 2, H / 2); ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = '#fff'; ctx.font = '800 15px "Barlow Condensed", "Arial Narrow", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('BREAK OUT', 0, 1);
  ctx.restore();
  // its shadow side
  ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(x + w - 4, top, 4, bot - top);
  void t; ctx.restore();
}
export const BRICK = ['#8E3B2A', '#A4493A', '#7A3022', COLORS.jersey, COLORS.helmet];

// ============================================================================ The sceneries
// v: {cam (world x of the screen's left), vw (visible width), top, bot (world y at the canvas's top and bottom), t}.
// Each paints its whole sky to the floor's foot; layers scroll by their own factor (0 still, 1 with the field).
const span = (v, f, every, fn) => { // calls fn(i, x) for each slot of `every` units of a layer moving at f
  const off = v.cam * f, i0 = Math.floor(off / every) - 1, i1 = Math.ceil((off + v.vw) / every) + 1;
  for (let i = i0; i <= i1; i++) fn(i, v.cam + i * every - off);
};
function sky(ctx, v, stops) {
  const g = ctx.createLinearGradient(0, v.top, 0, FLOOR);
  stops.forEach(([o, c]) => g.addColorStop(o, c));
  ctx.fillStyle = g; ctx.fillRect(v.cam - 2, v.top, v.vw + 4, FLOOR - v.top + 1);
}
function floorBand(ctx, v, c1, c2) {
  const g = ctx.createLinearGradient(0, FLOOR, 0, v.bot);
  g.addColorStop(0, c1); g.addColorStop(1, c2);
  ctx.fillStyle = g; ctx.fillRect(v.cam - 2, FLOOR, v.vw + 4, v.bot - FLOOR + 2);
}
function ceilingBand(ctx, v, c, edge) {
  ctx.fillStyle = c; ctx.fillRect(v.cam - 2, v.top, v.vw + 4, CEIL - v.top);
  if (edge) { ctx.fillStyle = edge; ctx.fillRect(v.cam - 2, CEIL - 2, v.vw + 4, 2); }
}
function truss(ctx, v, c, light) { // a girder along the ceiling
  ctx.fillStyle = c; ctx.fillRect(v.cam - 2, CEIL - 9, v.vw + 4, 9);
  ctx.strokeStyle = shade(c, 0.25); ctx.lineWidth = 1;
  span(v, 1, 14, (i, x) => { line(ctx, x, CEIL - 9, x + 7, CEIL); line(ctx, x + 7, CEIL, x + 14, CEIL - 9); });
  if (light) span(v, 1, 120, (i, x) => { ctx.fillStyle = light; ctx.beginPath(); ctx.arc(x + 60, CEIL + 1, 2.6, 0, TAU); ctx.fill(); });
}

export const ZONES = [
  {id: 'locker', name: 'The Locker Room', tag: 'TUNNEL', draw(ctx, v) {
    sky(ctx, v, [[0, '#0E1424'], [1, '#1D2944']]);
    // lockers along the back wall
    span(v, 0.5, 30, (i, x) => {
      const y0 = FLOOR - 168, h = 160, open = hash(i, 3) < 0.18;
      ctx.fillStyle = '#2C3D63'; ctx.fillRect(x, y0, 28, h);
      ctx.fillStyle = '#22314F'; ctx.fillRect(x + 27, y0, 3, h);
      if (open) {
        ctx.fillStyle = '#121A2C'; ctx.fillRect(x + 2, y0 + 2, 24, h - 4);
        ctx.fillStyle = hash(i, 4) < 0.5 ? COLORS.jersey : '#E9EEF5'; roundRect(ctx, x + 6, y0 + 22, 16, 22, 3); ctx.fill();
        ctx.fillStyle = COLORS.helmet; ctx.beginPath(); ctx.arc(x + 14, y0 + 12, 6, 0, TAU); ctx.fill();
      } else {
        ctx.fillStyle = '#4A5F8C'; for (let k = 0; k < 5; k++) ctx.fillRect(x + 7, y0 + 12 + k * 4, 14, 1.4);
        ctx.fillStyle = '#C9CED8'; ctx.fillRect(x + 21, y0 + 72, 2, 10);
        ctx.fillStyle = '#E8B730'; ctx.fillRect(x + 8, y0 + 4, 12, 3);
      }
    });
    // a bench in front
    span(v, 0.8, 200, (i, x) => { if (hash(i, 9) < 0.6) { ctx.fillStyle = '#6B4A2E'; ctx.fillRect(x, FLOOR - 16, 90, 5); ctx.fillStyle = '#3B2A1C'; ctx.fillRect(x + 6, FLOOR - 11, 4, 11); ctx.fillRect(x + 80, FLOOR - 11, 4, 11); } });
    // caged lights and their pools of light
    span(v, 1, 160, (i, x) => {
      const g = ctx.createLinearGradient(0, CEIL, 0, FLOOR);
      g.addColorStop(0, 'rgba(255,240,190,.16)'); g.addColorStop(1, 'rgba(255,240,190,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x + 74, CEIL + 4); ctx.lineTo(x + 86, CEIL + 4); ctx.lineTo(x + 130, FLOOR); ctx.lineTo(x + 30, FLOOR); ctx.closePath(); ctx.fill();
    });
    ceilingBand(ctx, v, '#0A0E18', '#2A3550');
    ctx.fillStyle = '#39445E'; ctx.fillRect(v.cam - 2, CEIL - 12, v.vw + 4, 4); ctx.fillStyle = '#4C5875'; ctx.fillRect(v.cam - 2, CEIL - 6, v.vw + 4, 3);
    span(v, 1, 160, (i, x) => { ctx.fillStyle = '#FFF2C4'; roundRect(ctx, x + 72, CEIL - 3, 16, 7, 2); ctx.fill(); ctx.strokeStyle = '#59647F'; ctx.lineWidth = 1; for (let k = 0; k < 4; k++) line(ctx, x + 74 + k * 4, CEIL - 3, x + 74 + k * 4, CEIL + 4); });
    floorBand(ctx, v, '#262A33', '#121419');
    ctx.fillStyle = COLORS.jersey; ctx.fillRect(v.cam - 2, FLOOR + 6, v.vw + 4, 5);
    ctx.strokeStyle = 'rgba(255,255,255,.06)'; ctx.lineWidth = 1; span(v, 1, 26, (i, x) => line(ctx, x, FLOOR, x - 12, v.bot));
  }},
  {id: 'field', name: 'The Field', tag: 'PRIMETIME', draw(ctx, v) {
    sky(ctx, v, [[0, '#070B1E'], [0.6, '#1B2A5C'], [1, '#2D3F7A']]);
    span(v, 0.05, 37, (i, x) => { ctx.fillStyle = `rgba(255,255,255,${0.3 + hash(i, 1) * 0.5})`; ctx.fillRect(x, v.top + 6 + hash(i, 2) * (CEIL + 140 - v.top), 1.2, 1.2); });
    // the bowl's stands, crowd specks, and light towers
    const sy = FLOOR - 150;
    ctx.fillStyle = '#121A38'; ctx.fillRect(v.cam - 2, sy, v.vw + 4, FLOOR - sy);
    span(v, 0.15, 9, (i, x) => { for (let r = 0; r < 9; r++) { const h = hash(i * 31 + r, 5); if (h < 0.55) { ctx.fillStyle = h < 0.2 ? '#E8B730' : h < 0.35 ? '#2C61E0' : '#C9CEDB'; ctx.fillRect(x + hash(i, r) * 5, sy + 8 + r * 9, 2.2, 2.2); } } });
    ctx.fillStyle = '#0B1027'; ctx.fillRect(v.cam - 2, sy - 6, v.vw + 4, 6);
    span(v, 0.2, 260, (i, x) => {
      ctx.fillStyle = '#0B1027'; ctx.fillRect(x + 128, sy - 120, 4, 120);
      ctx.fillStyle = 'rgba(255,255,230,.12)'; ctx.beginPath(); ctx.arc(x + 130, sy - 128, 34, 0, TAU); ctx.fill();
      ctx.fillStyle = '#FFFBE0'; for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++) ctx.fillRect(x + 116 + c * 6, sy - 138 + r * 5, 4, 3);
    });
    // the sideline's LED boards
    const by = FLOOR - 26;
    ctx.fillStyle = '#05070F'; ctx.fillRect(v.cam - 2, by, v.vw + 4, 16);
    span(v, 0.7, 120, (i, x) => { ctx.fillStyle = hash(i, 7) < 0.5 ? '#1F4FC4' : '#C8202E'; ctx.fillRect(x + 2, by + 2, 116, 12); ctx.fillStyle = '#fff'; ctx.font = '800 10px "Barlow Condensed", "Arial Narrow", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(['BLITZ BREAKOUT', 'GRIDIRON HUB', 'FIRST DOWN', 'TOUCHDOWN'][Math.floor(hash(i, 8) * 4)], x + 60, by + 8.5); });
    truss(ctx, v, '#1A2142', '#FFF6C8');
    ceilingBand(ctx, v, '#05070F');
    // the turf: mown stripes, yard lines every 5 yards, numbers every 10
    floorBand(ctx, v, '#2F8A3A', '#1D5A25');
    span(v, 1, 60, (i, x) => {
      ctx.fillStyle = i % 2 ? 'rgba(0,0,0,.08)' : 'rgba(255,255,255,.04)'; ctx.fillRect(x, FLOOR, 60, v.bot - FLOOR);
      ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.fillRect(x - 1, FLOOR, 2, v.bot - FLOOR);
      if (i % 2 === 0) { const n = 10 + (((i / 2) % 9) + 9) % 9 * 5; ctx.font = '800 14px "Barlow Condensed", "Arial Narrow", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillText(String(Math.min(n, 100 - n) || 50), x, FLOOR + 10); }
    });
  }},
  {id: 'tailgate', name: 'The Tailgate', tag: 'PARKING LOT', draw(ctx, v) {
    sky(ctx, v, [[0, '#4B2C7D'], [0.45, '#E3667A'], [0.8, '#FFA765'], [1, '#FFD08A']]);
    ctx.fillStyle = 'rgba(255,236,170,.9)'; ctx.beginPath(); ctx.arc(v.cam + v.vw * 0.7 - (v.cam * 0.02) % 40, FLOOR - 110, 34, 0, TAU); ctx.fill();
    // the stadium outside, far off
    span(v, 0.12, 700, (i, x) => {
      ctx.fillStyle = '#5B3765'; ctx.beginPath(); ctx.ellipse(x + 350, FLOOR - 40, 240, 120, 0, Math.PI, TAU); ctx.fill();
      ctx.strokeStyle = '#6D4579'; ctx.lineWidth = 3; for (let k = -6; k <= 6; k++) line(ctx, x + 350 + k * 36, FLOOR - 40, x + 350 + k * 30, FLOOR - 40 - 118 * Math.cos(k / 8));
    });
    // tents, trucks, grills
    span(v, 0.5, 110, (i, x) => {
      const h = hash(i, 11);
      if (h < 0.45) { // a canopy tent
        const c = [COLORS.jersey, COLORS.red, '#1E9E6A', COLORS.helmet][Math.floor(hash(i, 12) * 4)];
        ctx.fillStyle = '#3A2D45'; ctx.fillRect(x + 8, FLOOR - 60, 2, 60); ctx.fillRect(x + 78, FLOOR - 60, 2, 60);
        ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(x, FLOOR - 58); ctx.lineTo(x + 44, FLOOR - 80); ctx.lineTo(x + 88, FLOOR - 58); ctx.closePath(); ctx.fill();
        ctx.fillStyle = shade(c, -0.25); for (let k = 0; k < 6; k++) { ctx.beginPath(); ctx.arc(x + 7 + k * 15, FLOOR - 58, 7.3, 0, Math.PI); ctx.fill(); }
      } else if (h < 0.8) { // a pickup truck
        ctx.fillStyle = ['#2E3B55', '#7A2730', '#E9E4D8'][Math.floor(hash(i, 13) * 3)];
        roundRect(ctx, x + 6, FLOOR - 30, 84, 20, 4); ctx.fill(); roundRect(ctx, x + 46, FLOOR - 46, 34, 18, 5); ctx.fill();
        ctx.fillStyle = '#9FC8E8'; ctx.fillRect(x + 52, FLOOR - 42, 22, 9);
        ctx.fillStyle = '#16181D'; ctx.beginPath(); ctx.arc(x + 24, FLOOR - 9, 7, 0, TAU); ctx.arc(x + 72, FLOOR - 9, 7, 0, TAU); ctx.fill();
      } else { // a grill with smoke
        ctx.fillStyle = '#2B2D33'; ctx.beginPath(); ctx.arc(x + 40, FLOOR - 26, 10, Math.PI, TAU); ctx.fill(); ctx.fillRect(x + 30, FLOOR - 26, 20, 3);
        ctx.fillRect(x + 32, FLOOR - 24, 2, 24); ctx.fillRect(x + 46, FLOOR - 24, 2, 24);
        for (let k = 0; k < 4; k++) { const p = (v.t * 0.6 + k / 4) % 1; ctx.fillStyle = `rgba(240,236,230,${0.35 * (1 - p)})`; ctx.beginPath(); ctx.arc(x + 40 + Math.sin(p * 6 + k) * 6 - p * 18, FLOOR - 40 - p * 60, 5 + p * 10, 0, TAU); ctx.fill(); }
      }
    });
    // pennant flags across the top
    ceilingBand(ctx, v, '#2A1B3D');
    ctx.strokeStyle = '#2A1B3D'; ctx.lineWidth = 1;
    span(v, 1, 90, (i, x) => {
      ctx.beginPath(); ctx.moveTo(x, CEIL); ctx.quadraticCurveTo(x + 45, CEIL + 16, x + 90, CEIL); ctx.stroke();
      for (let k = 1; k < 6; k++) { const px = x + k * 15, py = CEIL + 16 * 2 * (k / 6) * (1 - k / 6) * 2; ctx.fillStyle = k % 2 ? COLORS.helmet : COLORS.jersey; ctx.beginPath(); ctx.moveTo(px - 4, py); ctx.lineTo(px + 4, py); ctx.lineTo(px, py + 9); ctx.closePath(); ctx.fill(); }
    });
    floorBand(ctx, v, '#43424A', '#26252B');
    span(v, 1, 80, (i, x) => { ctx.fillStyle = 'rgba(255,214,64,.75)'; ctx.fillRect(x, FLOOR + 4, 3, 24); });
  }},
  {id: 'downtown', name: 'Downtown', tag: 'VICTORY PARADE', draw(ctx, v) {
    sky(ctx, v, [[0, '#120C2E'], [0.6, '#3D2466'], [1, '#7E3D7A']]);
    // far skyline
    span(v, 0.1, 34, (i, x) => {
      const h = 80 + hash(i, 21) * 170, w = 26 + hash(i, 22) * 8, y0 = FLOOR - h;
      ctx.fillStyle = '#231A45'; ctx.fillRect(x, y0, w, h);
      ctx.fillStyle = 'rgba(255,214,120,.55)';
      for (let r = 0; r < h / 12 - 1; r++) for (let c = 0; c < 3; c++) if (hash(i * 97 + r * 7 + c, 23) < 0.35) ctx.fillRect(x + 4 + c * 8, y0 + 6 + r * 12, 3, 4);
    });
    // nearer towers with signs
    span(v, 0.35, 90, (i, x) => {
      if (hash(i, 31) < 0.35) return;
      const h = 110 + hash(i, 32) * 120, y0 = FLOOR - h;
      ctx.fillStyle = '#170F31'; ctx.fillRect(x, y0, 70, h);
      ctx.fillStyle = 'rgba(140,220,255,.4)'; for (let r = 0; r < h / 16; r++) for (let c = 0; c < 5; c++) if (hash(i * 51 + r * 5 + c, 33) < 0.3) ctx.fillRect(x + 6 + c * 13, y0 + 8 + r * 16, 6, 7);
      if (hash(i, 34) < 0.6) { ctx.fillStyle = hash(i, 35) < 0.5 ? '#FF3EA5' : '#3EE7FF'; ctx.fillRect(x + 10, y0 + 18, 50, 12); ctx.fillStyle = '#170F31'; ctx.font = '800 9px "Barlow Condensed", "Arial Narrow", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(['GO BLITZ', 'CHAMPS', 'GG', 'PARADE'][Math.floor(hash(i, 36) * 4)], x + 35, y0 + 24.5); }
    });
    // streetlights
    span(v, 0.9, 150, (i, x) => {
      ctx.fillStyle = '#0D0920'; ctx.fillRect(x + 70, FLOOR - 92, 3, 92); ctx.fillRect(x + 70, FLOOR - 92, 16, 3);
      ctx.fillStyle = 'rgba(255,220,140,.18)'; ctx.beginPath(); ctx.moveTo(x + 80, FLOOR - 88); ctx.lineTo(x + 110, FLOOR); ctx.lineTo(x + 54, FLOOR); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#FFE7A8'; ctx.fillRect(x + 80, FLOOR - 90, 6, 3);
    });
    // the elevated track overhead
    ceilingBand(ctx, v, '#0D0920');
    truss(ctx, v, '#2A2150', '#FF3EA5');
    floorBand(ctx, v, '#2C2838', '#16141D');
    ctx.fillStyle = '#4A4558'; ctx.fillRect(v.cam - 2, FLOOR, v.vw + 4, 4);
    span(v, 1, 70, (i, x) => { ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.fillRect(x, FLOOR + 18, 34, 3); });
    // confetti in the air
    span(v, 0.6, 23, (i, x) => { const y = ((v.t * 30 + hash(i, 41) * 400) % (FLOOR - CEIL)) + CEIL; ctx.fillStyle = ['#FFD23F', '#3EE7FF', '#FF3EA5', '#fff'][i & 3]; ctx.fillRect(x + Math.sin(v.t * 3 + i) * 4, y, 2.4, 1.4); });
  }},
  {id: 'deck', name: 'The Upper Deck', tag: 'NOSEBLEEDS', draw(ctx, v) {
    sky(ctx, v, [[0, '#3B8FE8'], [0.7, '#8CCBFF'], [1, '#D3EEFF']]);
    span(v, 0.06, 180, (i, x) => { const y = CEIL + 30 + hash(i, 51) * 120; ctx.fillStyle = 'rgba(255,255,255,.9)'; for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.arc(x + k * 14, y - (k % 2) * 6, 12 + (k % 2) * 4, 0, TAU); ctx.fill(); } });
    // the far side of the bowl, the field a sliver of green
    const fy = FLOOR - 120;
    ctx.fillStyle = '#5E7FA8'; ctx.fillRect(v.cam - 2, fy, v.vw + 4, 30);
    ctx.fillStyle = '#3F9A4A'; ctx.fillRect(v.cam - 2, fy + 30, v.vw + 4, 10);
    span(v, 0.2, 12, (i, x) => { ctx.fillStyle = hash(i, 52) < 0.5 ? '#7F9BC2' : '#46628A'; ctx.fillRect(x, fy + 4, 5, 3); });
    // our rows of seats, climbing
    for (let r = 0; r < 5; r++) {
      const y = FLOOR - 76 + r * 15;
      ctx.fillStyle = r % 2 ? '#1D3F9E' : '#2457D6'; ctx.fillRect(v.cam - 2, y, v.vw + 4, 9);
      span(v, 0.55 + r * 0.06, 13, (i, x) => { ctx.fillStyle = '#163378'; ctx.fillRect(x, y - 5, 10, 6); if (hash(i, 60 + r) < 0.25) { ctx.fillStyle = ['#E8B730', '#C08A63', '#F2F2F2', '#D2232F'][i & 3]; ctx.beginPath(); ctx.arc(x + 5, y - 9, 3.4, 0, TAU); ctx.fill(); } });
    }
    ctx.fillStyle = '#AFB9C6'; ctx.fillRect(v.cam - 2, FLOOR - 4, v.vw + 4, 2);
    span(v, 1, 40, (i, x) => { ctx.fillStyle = '#AFB9C6'; ctx.fillRect(x, FLOOR - 16, 1.6, 14); });
    // the roof's edge
    ceilingBand(ctx, v, '#2E3746');
    truss(ctx, v, '#4A5568', '#FFFFFF');
    floorBand(ctx, v, '#9AA4B1', '#6B7380');
    span(v, 1, 48, (i, x) => { ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fillRect(x, FLOOR, 1.4, v.bot - FLOOR); });
  }}
];

// ============================================================================ Helpers
function line(ctx, ax, ay, bx, by) { ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); }
export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
/** A hex colour lighter (+) or darker (-) by f. */
export function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16), c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => Math.round(f > 0 ? v + (255 - v) * f : v * (1 + f)));
  return '#' + c.map(v => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('');
}
