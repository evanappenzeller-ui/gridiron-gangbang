// Blitz Breakout's sprites: Evan's sheets (Dec 1 2026), cut into atlases by tools/blitz/sprites/<sheet>.py:
// img/blitz/sprites/<sheet>-v<VER>.webp with <sheet>-v<VER>.json ({helmet, anims: {name: {fps, loop, frames: [{x, y, w, h, ax,
// ay}]}}}). A frame is drawn with its anchor (ax, ay: the feet or the wheels on the ground) on the given point.
// The runner is drawn RUN_H units tall (scaleOf); each ride at a width that plays well (fitScale: a matched helmet
// would make the buggy half a phone's screen wide), with the sheet's own size changes undone: rows drawn smaller carry
// their own `helmet` (the buggy's), frames drawn bigger their own `s` (the truck's). Until a sheet has loaded (or if
// it can't), ready() is false and the view draws its own.
// Exports: SHEETS, load(name), loadAll(), ready(name), anim(name, a), frameAt(name, a, t, {fps, loop}),
// draw(ctx, name, a, i, x, y, k, {rot, alpha, flip, pivot}), scaleOf('runner', height), fitScale(name, a, ref, width).
export const SHEETS = ['runner', 'eagle', 'buggy', 'truck'];
const S = {};
// each sheet's version (a changed atlas gets a new one): the runner's v2 adds his flight frames, holding the jetpack's
// control arm (tools/blitz/sprites/runner_hover.py)
const VER = {runner: 2};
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
/** World units per sheet pixel for `name`, so the runner's run frames stand `runnerHeight` units tall and every
 *  other sheet's player matches him (by helmet width). */
export function scaleOf(name, runnerHeight) {
  if (!ready('runner') || !ready(name)) return 0;
  const run = anim('runner', 'runpack').length ? anim('runner', 'runpack') : anim('runner', 'run');
  const hs = run.map(f => f.ay).sort((a, b) => a - b), h = hs[hs.length >> 1] || 1; // (anchor at the feet: ay ~ height)
  const kRun = runnerHeight / h;
  if (name === 'runner') return kRun;
  const R = S.runner.data.helmet, D = S[name].data;
  if (D.helmet && R) return kRun * R / D.helmet;
  return D.scale ? kRun * D.scale : kRun;
}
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
  ctx.drawImage(S[name].img, f.x, f.y, f.w, f.h, -f.ax, -f.ay, f.w, f.h);
  ctx.restore();
  return true;
}
