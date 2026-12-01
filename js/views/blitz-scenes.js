// Blitz Breakout's scenery: Evan's panoramas (core/blitz.js SCENES; img/blitz/scenes/<id>-v1.webp), drawn behind the run.
// Each place is anchored to the world (core/blitz.js zoneAt): its picture `reps` times, every other copy mirrored so the
// joins are seamless, the room above and below the picture filled with its own top and bottom colours. Where one place
// gives way to the next there's a dark gateway, GATE units wide, the cut hidden in its middle (a cross-fade of two
// different pictures ghosted one over the other).
// A picture still loading (or that can't) is stood in for by the drawn scenery (views/blitz-art.js ZONES).
// Exports: load(i), loadAll(), ready(i), draw(ctx, v) with ctx in world units (already moved by -v.cam) and
// v = {cam, vw, top, bot, t}.
import * as B from '../core/blitz.js';
import {ZONES} from './blitz-art.js';

const GATE = 150;
const FALLBACK = {locker: 0, practice: 1, stadium: 1, bar: 2, strip: 3, desert: 2, beach: 4};
const PIC = B.SCENES.map(sc => ({sc, img: null, ok: false, asked: null, top: '#0b0f1e', bot: '#0b0f1e'}));
export const src = sc => `img/blitz/scenes/${sc.id}-v1.webp`;

// the picture's own edge colours, for the room above and below it
function edges(p) {
  try {
    const c = document.createElement('canvas'); c.width = 1; c.height = 2;
    const g = c.getContext('2d', {willReadFrequently: true});
    g.drawImage(p.img, 0, 0, p.sc.w, 6, 0, 0, 1, 1);
    g.drawImage(p.img, 0, p.sc.h - 6, p.sc.w, 6, 0, 1, 1, 1);
    const d = g.getImageData(0, 0, 1, 2).data;
    p.top = `rgb(${d[0]},${d[1]},${d[2]})`; p.bot = `rgb(${d[4]},${d[5]},${d[6]})`;
  } catch (_) {}
}
/** Loads scene i's picture (once); resolves true when it can be drawn. */
export function load(i) {
  const p = PIC[i];
  if (!p) return Promise.resolve(false);
  if (p.asked) return p.asked;
  p.asked = new Promise(res => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => { p.img = img; p.ok = true; edges(p); res(true); };
    img.onerror = () => res(false);
    img.src = src(p.sc);
  });
  return p.asked;
}
/** The first place, then the rest in order (each one after the last, so the next is ready first). */
export function loadAll() {
  return PIC.reduce((chain, _, i) => chain.then(() => load(i)), Promise.resolve());
}
export const ready = i => !!(PIC[i] && PIC[i].ok);

function rep(ctx, p, x, mirrored, v) {
  const k = B.sceneScale(p.sc), W = p.sc.w * k, Hh = p.sc.h * k, y = B.FLOOR - p.sc.feet * k;
  if (v.top < y) { ctx.fillStyle = p.top; ctx.fillRect(x - 0.5, v.top, W + 1, y - v.top + 1); }
  if (v.bot > y + Hh) { ctx.fillStyle = p.bot; ctx.fillRect(x - 0.5, y + Hh - 1, W + 1, v.bot - y - Hh + 1); }
  if (mirrored) { ctx.save(); ctx.translate(x + W, y); ctx.scale(-1, 1); ctx.drawImage(p.img, 0, 0, W, Hh); ctx.restore(); }
  else ctx.drawImage(p.img, x, y, W, Hh);
}
// a place's picture over world x0..x1 (past its own end too: the copies carry on)
function span(ctx, v, z, x0, x1) {
  if (x1 <= x0) return;
  const p = PIC[z.sc];
  ctx.save();
  ctx.beginPath(); ctx.rect(x0, v.top, x1 - x0, v.bot - v.top); ctx.clip();
  if (!p.ok) {
    load(z.sc);
    ZONES[FALLBACK[p.sc.id] || 0].draw(ctx, {...v, cam: x0, vw: x1 - x0});
  } else {
    const W = B.sceneWidth(p.sc);
    for (let j = Math.floor((x0 - z.start) / W); j * W + z.start < x1; j++) rep(ctx, p, z.start + j * W, j % 2 !== 0, v);
  }
  ctx.restore();
}
// the gateway between two places: dark in the middle, clear at its edges
function gate(ctx, v, x) {
  const g = ctx.createLinearGradient(x - GATE / 2, 0, x + GATE / 2, 0);
  g.addColorStop(0, 'rgba(6,7,18,0)'); g.addColorStop(0.36, 'rgba(6,7,18,.82)'); g.addColorStop(0.5, 'rgba(6,7,18,.96)');
  g.addColorStop(0.64, 'rgba(6,7,18,.82)'); g.addColorStop(1, 'rgba(6,7,18,0)');
  ctx.fillStyle = g; ctx.fillRect(x - GATE / 2, v.top, GATE, v.bot - v.top);
}
/** The scenery across the screen. */
export function draw(ctx, v) {
  const x0 = v.cam, x1 = v.cam + v.vw;
  let z = B.zoneAt(Math.max(0, x0));
  if (x0 < 0) span(ctx, v, z, x0, 0); // (the title's edge, left of the start)
  for (let guard = 0; z.start < x1 && guard < 8; guard++) {
    span(ctx, v, z, Math.max(x0, z.start), Math.min(x1, z.start + z.len));
    z = B.zoneAt(z.start + z.len);
  }
  // the gateways in their own pass, so one whose cut is still just off the right edge shows its near half as it comes
  // (drawn with the places, it popped in 75 units wide the moment the cut reached the edge)
  for (let g = B.zoneAt(Math.max(0, x0 - GATE / 2)), guard = 0; g.start - GATE / 2 < x1 && guard < 8; guard++) {
    if (g.n > 0 && g.start + GATE / 2 > x0) gate(ctx, v, g.start);
    g = B.zoneAt(g.start + g.len);
  }
}
