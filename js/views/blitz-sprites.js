// Blitz Breakout's sprites: Evan's sheets (Dec 1 2026), cut into atlases by tools/blitz/sprites/<sheet>.py:
// img/blitz/sprites/<sheet>-v<VER>.webp with <sheet>-v<VER>.json ({helmet, anims: {name: {fps, loop, frames: [{x, y, w, h, ax,
// ay}]}}}). A frame is drawn with its anchor (ax, ay: the feet or the wheels on the ground) on the given point.
// The runner is drawn RUN_H units tall (scaleOf); each ride at a width that plays well (fitScale: a matched helmet
// would make the buggy half a phone's screen wide), with the sheet's own size changes undone: rows drawn smaller carry
// their own `helmet` (the buggy's), frames drawn bigger their own `s` (the truck's). Until a sheet has loaded (or if
// it can't), ready() is false and the view draws its own.
// Uniforms (the shop's, core/blitz-shop.js SUITS): setSuit(suit) recolours every sheet's red (his jersey, helmet and
// stripes, his rides' red) to the suit's hue, once per sheet and suit (kept), and draw() uses it; skin, the jetpack, the
// flame and the whites never change. setSuit(null) or Home Red draws the sheets as they are.
// Exports: SHEETS, PLAYERS, meta(name, k), load(name), loadAll(), ready(name), anim(name, a), frameAt(name, a, t, {fps, loop}),
// draw(ctx, name, a, i, x, y, k, {rot, alpha, flip, pivot}), scaleOf('runner', height), fitScale(name, a, ref, width),
// setSuit(suit), warm(), suitImage(name), __dev.
// Dec 3 2026 (Evan: "Update Breakout Blitz using new sprites"): his second set, cut by tools/blitz/sprites/sheets_v3.py:
// the runner (v3: run, takeoff, a flight loop with the jets firing, glide (that loop without its flame; each frame's `nz`
// where the flame leaves the pack), land, hit (`down`: the frame he lies on), idle, celebrate), the rides (the Off-Road
// ATV as the buggy, the Muscle Car as the truck, the Warhawk as the eagle; the Jet Bike flies as the eagle does) and the
// shop's players (core/blitz-shop.js HEROES: caped, holiday, purple, rodeo), each a sheet in the runner's shape, loaded
// when he's put on (load(name)).
export const SHEETS = ['runner', 'eagle', 'buggy', 'truck', 'jetbike'];
export const PLAYERS = ['caped', 'holiday', 'purple', 'rodeo'];
const S = {};
// each sheet's version (a changed atlas gets a new one): the runner's v2 added his flight frames holding the jetpack's
// control arm (tools/blitz/sprites/runner_hover.py); v3 and the rides' v2 are the second set
const VER = {runner: 3, eagle: 2, buggy: 2, truck: 2};
const url = (name, ext) => `img/blitz/sprites/${name}-v${VER[name] || 1}.${ext}`;

/** Loads a sheet (its JSON, then its picture), once; resolves true when it can be drawn. */
export function load(name) {
  if (S[name]) return S[name].asked;
  const s = S[name] = {ok: false, img: null, data: null};
  s.asked = fetch(url(name, 'json')).then(r => (r.ok ? r.json() : null)).then(data => {
    if (!data || !data.anims) return false;
    return new Promise(res => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => { s.img = img; s.data = data; s.ok = true; res(true); };
      img.onerror = () => res(false);
      img.src = url(name, 'webp');
    });
  }).catch(() => false);
  return s.asked;
}
export const loadAll = () => Promise.all(SHEETS.map(load));
export const ready = name => !!(S[name] && S[name].ok);
/** An animation's frames ([] when the sheet or the animation isn't there). */
export const anim = (name, a) => (ready(name) && S[name].data.anims[a] && S[name].data.anims[a].frames) || [];
/** The frame index of animation a at t seconds (looping, or held on its last frame). */
export function frameAt(name, a, t, {fps, loop} = {}) {
  const A = ready(name) && S[name].data.anims[a];
  if (!A || !A.frames.length) return 0;
  const n = A.frames.length, i = Math.floor(Math.max(0, t) * (fps || A.fps || 12));
  return (loop != null ? loop : A.loop !== false) ? i % n : Math.min(n - 1, i);
}
/** World units per sheet pixel for a player's sheet (the runner's or one of PLAYERS), so his run frames stand
 *  `runnerHeight` units tall (each sheet by its own run: the artists drew them at different sizes). */
export function scaleOf(name, runnerHeight) {
  if (!ready(name)) return 0;
  const run = anim(name, 'runpack').length ? anim(name, 'runpack') : anim(name, 'run');
  const hs = run.map(f => f.ay).sort((a, b) => a - b), h = hs[hs.length >> 1] || 1; // (anchor at the feet: ay ~ height)
  return runnerHeight / h;
}
/** A sheet's own data beside its animations (the runner's `down`, `height`). */
export const meta = (name, k) => (ready(name) ? S[name].data[k] : undefined);
/** World units per sheet pixel for animation a of a ride, so its `ref` animation's frames are `width` units wide; a row
 *  the artist drew smaller (its own `helmet`) is brought up to match. */
export function fitScale(name, a, ref, width) {
  const R = anim(name, ref);
  if (!R.length) return 0;
  const ws = R.map(f => f.w / (f.s || 1)).sort((p, q) => p - q), w = ws[ws.length >> 1];
  const D = S[name].data, hr = D.anims[ref].helmet, ha = D.anims[a] && D.anims[a].helmet;
  return width / w * (hr && ha ? hr / ha : 1);
}
/** Draws frame i of animation a with its anchor at (x, y), k world units a sheet pixel (a frame drawn bigger than the
 *  rest, its own `s`, is brought back down). */
export function draw(ctx, name, a, i, x, y, k, {rot = 0, alpha = 1, flip = false, pivot = 0} = {}) {
  const F = anim(name, a);
  const f = F[Math.max(0, Math.min(F.length - 1, i | 0))];
  if (!f) return false;
  ctx.save();
  if (alpha !== 1) ctx.globalAlpha *= alpha;
  ctx.translate(x, y);
  if (rot) { ctx.translate(0, -pivot); ctx.rotate(rot); ctx.translate(0, pivot); }
  const kk = k / (f.s || 1);
  ctx.scale(flip ? -kk : kk, kk);
  ctx.drawImage(suitReady(name) || S[name].img, f.x, f.y, f.w, f.h, -f.ax, -f.ay, f.w, f.h);
  ctx.restore();
  return true;
}

// ---------------------------------------------------------------- uniforms
let SUIT = null;
/** Puts a uniform on (a SUITS entry with h, s, l), or takes it off (null, or Home Red). Only the uniform on is kept (a
 *  recoloured set of sheets is about 20 MB: another's go). A sheet is recoloured ahead with suitImage/warm (the view does
 *  them one at a time, between frames), or just after the first frame that wants it: never inside a frame, which draws
 *  the sheet as it is till then. */
export function setSuit(suit) {
  SUIT = suit && suit.h != null ? suit : null;
  for (const n of SHEETS.concat(PLAYERS)) {
    const s = S[n];
    if (s && s.suits) for (const id of Object.keys(s.suits)) if (!SUIT || id !== SUIT.id) delete s.suits[id];
  }
}
// the sheet in the uniform on if it's been made, else null (and it's made just after this frame)
function suitReady(name) {
  const s = S[name];
  if (!SUIT || !s || !s.ok) return null;
  const im = s.suits && s.suits[SUIT.id];
  if (im !== undefined) return im;
  if (!s.queued) { s.queued = true; setTimeout(() => { s.queued = false; suitImage(name); }, 0); }
  return null;
}
/** Recolours the loaded sheets for the uniform on, if they aren't yet. */
export function warm() { SHEETS.concat(PLAYERS).forEach(suitImage); }
// his red, by hue (either side of 0), saturation and lightness: the jersey (#C2202C), helmet, stripes and their shading,
// never skin (hue about 24), the jetpack's yellow, the flame's orange, white or grey
const isRed = (h, sat, l) => (h >= 345 || h <= 12) && sat > 0.4 && l > 0.1 && l < 0.82;
function recolour(img, suit) {
  const c = document.createElement('canvas');
  c.width = img.naturalWidth || img.width; c.height = img.naturalHeight || img.height;
  const g = c.getContext('2d', {willReadFrequently: true});
  g.drawImage(img, 0, 0);
  let px;
  try { px = g.getImageData(0, 0, c.width, c.height); } catch (_) { return null; }
  const d = px.data, H = suit.h / 360;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 8) continue;
    const r = d[i] / 255, gg = d[i + 1] / 255, b = d[i + 2] / 255;
    const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), l = (mx + mn) / 2, dd = mx - mn;
    if (dd < 0.08 || mx !== r) continue; // (grey or not red-led: nothing to do)
    const sat = l > 0.5 ? dd / (2 - mx - mn) : dd / (mx + mn);
    let h = ((gg - b) / dd) % 6; h *= 60; if (h < 0) h += 360;
    if (!isRed(h, sat, l)) continue;
    const S2 = Math.min(1, sat * suit.s), L2 = Math.max(0, Math.min(0.95, l * suit.l));
    // HSL to RGB
    const q = L2 < 0.5 ? L2 * (1 + S2) : L2 + S2 - L2 * S2, p = 2 * L2 - q;
    const ch = t => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
    d[i] = ch(H + 1 / 3) * 255; d[i + 1] = ch(H) * 255; d[i + 2] = ch(H - 1 / 3) * 255;
  }
  g.putImageData(px, 0, 0);
  return c;
}
/** The sheet in the uniform on (made the first time it's asked for, then kept), or null (none on, or not loaded). */
export function suitImage(name) {
  const s = S[name];
  if (!SUIT || !s || !s.ok) return null;
  s.suits = s.suits || {};
  if (!(SUIT.id in s.suits)) s.suits[SUIT.id] = recolour(s.img, SUIT);
  return s.suits[SUIT.id];
}
// (for the checks: the uniforms each sheet has kept)
export const __dev = {cached: () => SHEETS.concat(PLAYERS).map(n => Object.keys((S[n] && S[n].suits) || {}))};
