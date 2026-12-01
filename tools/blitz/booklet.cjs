// Blitz Breakout's booklet, the insert in the lid of its game case (img/games/blitz-book-v2.webp, 620 x 910). Evan sent
// the case's cover, back and disc (Dec 1 2026: tools/blitz/case_crop.py cuts them from his picture) and said of the
// pamphlet in it: "Do not import that pamphlet. Create your own". This is our own: chosen from three designs by three
// judges (the arcade insert card), with their fixes. It shows only what's in the game: hold to fly, and the three
// things to dodge (the chains, the first-down line, the tacklers), drawn with the game's own art (js/views/blitz-art.js)
// and Evan's runner sprite (img/blitz/sprites/runner-v1: the flight loop), in the cover's electric blue, chrome and gold.
// It shows on a phone at about 155 x 228 CSS px, so: six words, very large type, clear of the lid's two clips.
// (The first design's generator, tools/blitz/case-art.cjs, drew v1 of the cover, booklet and disc from the game's art; it
// is retired, its pictures stay for old caches.) A changed design gets a new version number (and its path in
// views/games.js and sw.js).
// Usage: node tools/blitz/booklet.cjs [--png <file>]
const fs = require('node:fs'), path = require('node:path'), http = require('node:http'), os = require('node:os'), {execFileSync} = require('node:child_process');
const root = path.resolve(__dirname, '../..'), OUT = path.join(root, 'img/games/blitz-book-v2.webp');
const mime = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png'};

const PAGE = `<!doctype html><meta charset="utf-8"><body style="margin:0;background:#000">
<script type="module">
import {COLORS, DEF_KIT, poseOf, drawRig, drawWarn, drawZap, drawCoin, roundRect, shade, hash, BRICK} from '/js/views/blitz-art.js';
const ff = new FontFace('Barlow Condensed', 'url(/fonts/barlow-condensed-800.woff2)', {weight: '800'});
await ff.load(); document.fonts.add(ff);
// Evan's runner: a frame of his flight loop
const atlas = await fetch('/img/blitz/sprites/runner-v1.json').then(r => r.ok ? r.json() : null).catch(() => null);
const sheet = atlas && await new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = '/' + atlas.image; });

const W = 620, H = 910, TAU = Math.PI * 2, INK = '#040A2A', NAVY = '#06103F';
const cv = document.createElement('canvas'); cv.width = W * 2; cv.height = H * 2;
const ctx = cv.getContext('2d'); ctx.scale(2, 2);
const F = px => '800 ' + px + 'px "Barlow Condensed"';
const layer = () => { const c = document.createElement('canvas'); c.width = W * 2; c.height = H * 2; const g = c.getContext('2d'); g.scale(2, 2); return [c, g]; };

// ---------------------------------------------------------------- helpers
// lightning: jagged, branching, glowing, white-hot cores (as behind the cover's logo)
function bolt(x0, y0, x1, y1, seed, wide = 1, branches = 2) {
  const pts = [[x0, y0]], n = 10, dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L;
  for (let i = 1; i < n; i++) { const c = i / n, o = (hash(seed * 31 + i, 7) - 0.5) * L * 0.14; pts.push([x0 + dx * c + nx * o, y0 + dy * c + ny * o]); }
  pts.push([x1, y1]);
  const path = p => { ctx.beginPath(); ctx.moveTo(p[0][0], p[0][1]); p.slice(1).forEach(q => ctx.lineTo(q[0], q[1])); ctx.stroke(); };
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.shadowColor = '#38C8FF'; ctx.shadowBlur = 15 * wide;
  ctx.strokeStyle = 'rgba(70,190,255,.5)'; ctx.lineWidth = 8 * wide; path(pts);
  ctx.strokeStyle = '#8EE6FF'; ctx.lineWidth = 3.5 * wide; path(pts);
  ctx.shadowBlur = 0; ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 1.3 * wide; path(pts);
  for (let b = 0; b < branches; b++) {
    const k = 2 + Math.floor(hash(seed, 40 + b) * (n - 4)), p0 = pts[k];
    const a = Math.atan2(dy, dx) + (hash(seed, 50 + b) < 0.5 ? -1 : 1) * (0.5 + hash(seed, 60 + b) * 0.4), l = L * (0.16 + hash(seed, 70 + b) * 0.14);
    const q = [p0]; for (let i = 1; i <= 4; i++) { const c = i / 4; q.push([p0[0] + Math.cos(a) * l * c + (hash(seed + b, 80 + i) - 0.5) * l * 0.25, p0[1] + Math.sin(a) * l * c + (hash(seed + b, 90 + i) - 0.5) * l * 0.25]); }
    ctx.shadowColor = '#38C8FF'; ctx.shadowBlur = 8 * wide; ctx.strokeStyle = '#8EE6FF'; ctx.lineWidth = 2 * wide; path(q);
    ctx.shadowBlur = 0; ctx.strokeStyle = '#fff'; ctx.lineWidth = 0.8 * wide; path(q);
  }
  ctx.restore();
}
// big arcade type: extruded, outlined, glowing, slanted
function bigText(txt, x, y, size, fill, {align = 'left', depth = 9, outline = 12, glow = 'rgba(60,190,255,.9)', skew = -0.2, maxW = 9999} = {}) {
  ctx.save();
  ctx.font = F(size); ctx.textBaseline = 'alphabetic'; ctx.textAlign = align;
  const mw = ctx.measureText(txt).width, s = mw > maxW ? maxW / mw : 1;
  ctx.translate(x, y); ctx.transform(s, 0, skew * s, 1, 0, 0);
  ctx.lineJoin = 'round'; ctx.miterLimit = 2;
  ctx.shadowColor = glow; ctx.shadowBlur = 26;
  ctx.strokeStyle = INK; ctx.lineWidth = outline + depth; ctx.strokeText(txt, depth * 0.45, depth * 0.6);
  ctx.shadowBlur = 0;
  for (let i = depth; i > 0; i--) { ctx.strokeStyle = INK; ctx.lineWidth = outline; ctx.strokeText(txt, i * 0.45, i * 0.6); }
  for (let i = depth; i > 0; i--) { ctx.fillStyle = i > depth * 0.5 ? '#0B1C70' : '#1A3CA8'; ctx.fillText(txt, i * 0.45, i * 0.6); }
  ctx.strokeStyle = INK; ctx.lineWidth = outline; ctx.strokeText(txt, 0, 0);
  ctx.fillStyle = fill(-size * 0.72, 0); ctx.fillText(txt, 0, 0);
  ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 1.4; ctx.strokeText(txt, 0, 0);
  ctx.restore();
}
const gold = (y0, y1) => { const g = ctx.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, '#FFF6A8'); g.addColorStop(0.28, '#FFD23F'); g.addColorStop(0.62, '#FFA51E'); g.addColorStop(1, '#F06A0A'); return g; };
const chrome = (y0, y1) => { const g = ctx.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, '#FFFFFF'); g.addColorStop(0.45, '#E4ECF8'); g.addColorStop(0.52, '#9DB0CC'); g.addColorStop(0.7, '#F4F8FF'); g.addColorStop(1, '#C3D1E6'); return g; };
// a die-cut outline round whatever fn draws (white, a navy edge, a drop shadow), like a trading card's cut-out
function sticker(fn, white = 5, dark = 3) {
  const [a, ac] = layer(); fn(ac);
  const [o, oc] = layer();
  const ring = (r, col) => {
    oc.setTransform(1, 0, 0, 1, 0, 0); oc.clearRect(0, 0, o.width, o.height);
    for (let i = 0; i < 24; i++) { const q = i / 24 * TAU; oc.drawImage(a, Math.cos(q) * r * 2, Math.sin(q) * r * 2); }
    oc.globalCompositeOperation = 'source-in'; oc.fillStyle = col; oc.fillRect(0, 0, o.width, o.height); oc.globalCompositeOperation = 'source-over';
  };
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  ring(white + dark, NAVY); ctx.shadowColor = 'rgba(0,8,40,.8)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 12; ctx.drawImage(o, 0, 0); ctx.shadowColor = 'transparent';
  ring(white, '#FFFFFF'); ctx.drawImage(o, 0, 0);
  ctx.drawImage(a, 0, 0);
  ctx.restore();
}
function brick(x, y, w, h, rot, col) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  ctx.fillStyle = shade(col, -0.45); roundRect(ctx, -w / 2 + 1.5, -h / 2 + 2, w, h, 2); ctx.fill();
  ctx.fillStyle = col; roundRect(ctx, -w / 2, -h / 2, w, h, 2); ctx.fill();
  ctx.fillStyle = shade(col, 0.22); ctx.fillRect(-w / 2 + 1.5, -h / 2 + 1, w - 3, h * 0.22);
  ctx.restore();
}

// ---------------------------------------------------------------- the background: electric blue, rays, a glow
{
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#0E36C8'); g.addColorStop(0.45, '#0A229A'); g.addColorStop(1, '#040F4E');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const cx = 300, cy = 500;
  ctx.save(); ctx.translate(cx, cy);
  for (let i = 0; i < 28; i++) {
    const a0 = (i / 28) * TAU, a1 = a0 + TAU / 56;
    ctx.fillStyle = i % 2 ? 'rgba(120,200,255,.10)' : 'rgba(255,255,255,.05)';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 900, a0, a1); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  const r = ctx.createRadialGradient(cx, cy, 10, cx, cy, 340);
  r.addColorStop(0, 'rgba(120,220,255,.6)'); r.addColorStop(0.4, 'rgba(40,140,255,.22)'); r.addColorStop(1, 'rgba(20,60,200,0)');
  ctx.fillStyle = r; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(0,10,50,.35)';
  for (let y = 620; y < H; y += 12) for (let x = (y / 12) % 2 ? 6 : 0; x < W; x += 12) { const k = (y - 620) / (H - 620); ctx.beginPath(); ctx.arc(x, y, 1 + k * 3.2, 0, TAU); ctx.fill(); }
}
bolt(-10, 78, 640, 26, 3, 1.25, 2);
bolt(-10, 318, 420, 238, 11, 1, 2);
bolt(640, 262, 470, 204, 17, 0.8, 1);

// ---------------------------------------------------------------- the wall he broke out of (lower left), lit from behind
const WX1 = 92, GT = 440, GB = 600, BX = 70, BY = 520;
{
  const gap = c => { c.moveTo(-2, GT + 18); c.lineTo(30, GT - 6); c.lineTo(52, GT + 22); c.lineTo(78, GT - 10); c.lineTo(WX1 + 2, GT - 30);
    c.lineTo(WX1 + 2, GB + 26); c.lineTo(70, GB + 4); c.lineTo(46, GB + 28); c.lineTo(20, GB - 2); c.lineTo(-2, GB + 14); c.closePath(); };
  const lg = ctx.createRadialGradient(BX, BY, 0, BX, BY, 260); lg.addColorStop(0, 'rgba(235,250,255,.95)'); lg.addColorStop(0.25, 'rgba(150,225,255,.55)'); lg.addColorStop(1, 'rgba(80,170,255,0)');
  ctx.fillStyle = lg; ctx.fillRect(0, BY - 260, 340, 520);
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 330, WX1, 360); gap(ctx); ctx.clip('evenodd');
  ctx.fillStyle = '#4A1810'; ctx.fillRect(0, 330, WX1, 360);
  for (let r = 0, y = 330; y < 690; r++, y += 17) for (let x = -(r % 2 ? 18 : 0), k = 0; x < WX1; x += 36, k++) {
    const col = BRICK[Math.floor(hash(r * 17 + k, 2) * 3)];
    ctx.fillStyle = col; ctx.fillRect(x + 1.5, y + 1.5, 33, 14); ctx.fillStyle = shade(col, 0.2); ctx.fillRect(x + 1.5, y + 1.5, 33, 2.5);
  }
  const sg = ctx.createLinearGradient(0, 0, WX1, 0); sg.addColorStop(0, 'rgba(0,0,0,.4)'); sg.addColorStop(1, 'rgba(120,210,255,.25)');
  ctx.fillStyle = sg; ctx.fillRect(0, 330, WX1, 360);
  ctx.restore();
  const fade = (y0, y1, up) => { const g = ctx.createLinearGradient(0, y0, 0, y1); g.addColorStop(up ? 1 : 0, 'rgba(10,34,154,0)'); g.addColorStop(up ? 0 : 1, 'rgba(10,34,154,1)'); ctx.fillStyle = g; ctx.fillRect(0, y0, WX1 + 4, y1 - y0); };
  fade(330, 380, true); fade(640, 692, false);
  ctx.save(); ctx.beginPath(); gap(ctx); ctx.shadowColor = '#9FE8FF'; ctx.shadowBlur = 16; ctx.strokeStyle = 'rgba(230,250,255,.6)'; ctx.lineWidth = 1.6; ctx.stroke(); ctx.restore();
  for (let i = 0; i < 14; i++) {
    const a = -0.95 + hash(i, 31) * 1.7, d = 70 + hash(i, 32) * 150, x = BX + Math.cos(a) * d, y = BY + Math.sin(a) * d * 0.8;
    if (y > 650 || (x > 170 && y < 600 && y > 360)) continue; // (clear of the hero and his flame)
    const s = 1.25 - d / 300;
    ctx.save(); ctx.strokeStyle = 'rgba(200,235,255,.3)'; ctx.lineWidth = 5 * s; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - Math.cos(a) * 46 * s, y - Math.sin(a) * 36 * s); ctx.stroke(); ctx.restore();
    brick(x, y, 28 * s, 13 * s, (hash(i, 24) - 0.5) * 3, i % 5 === 0 ? COLORS.jersey : BRICK[i % 3]);
  }
}

// ---------------------------------------------------------------- the hero: Evan's runner, climbing up and right
const HX = 312, HY = 512, ROT = -0.3, HW = 292; // his frame's middle on the page, its tilt, its width
const PLUME_AT = [263, 548]; // the tip of his jetpack's own flame on the page (his flight frame, as placed here)
{
  const fr = atlas && atlas.anims.fly && atlas.anims.fly.frames[Math.min(2, atlas.anims.fly.frames.length - 1)];
  const k = fr ? HW / fr.w : 1, fh = fr ? fr.h * k : HW;
  const rot = (x, y) => [HX + x * Math.cos(ROT) - y * Math.sin(ROT), HY + x * Math.sin(ROT) + y * Math.cos(ROT)];
  const nz = fr ? PLUME_AT : rot(-0.36 * HW, 0.18 * fh);
  // the plume: his flame carried on, down and back clear of his legs, one long yellow-white flare (over his cut-out, so
  // it leaves the flame's tip) with a warm bloom behind him
  const back = [Math.cos(2.2), Math.sin(2.2)];
  const plumes = () => {
    const len = 150, ex = nz[0] + back[0] * len, ey = nz[1] + back[1] * len, nx = -back[1], ny = back[0];
    const plume = (w0, l, f) => { ctx.beginPath(); ctx.moveTo(nz[0] - nx * w0, nz[1] - ny * w0);
      ctx.quadraticCurveTo(nz[0] + back[0] * l * 0.45 - nx * w0 * 1.3, nz[1] + back[1] * l * 0.45 - ny * w0 * 1.3, nz[0] + back[0] * l, nz[1] + back[1] * l);
      ctx.quadraticCurveTo(nz[0] + back[0] * l * 0.45 + nx * w0 * 1.3, nz[1] + back[1] * l * 0.45 + ny * w0 * 1.3, nz[0] + nx * w0, nz[1] + ny * w0); ctx.closePath(); ctx.fillStyle = f; ctx.fill(); };
    let g = ctx.createLinearGradient(nz[0], nz[1], ex, ey); g.addColorStop(0, '#FFE45A'); g.addColorStop(0.35, '#FF8A1A'); g.addColorStop(0.8, 'rgba(240,60,20,.5)'); g.addColorStop(1, 'rgba(220,40,20,0)');
    plume(13, len, g);
    g = ctx.createLinearGradient(nz[0], nz[1], nz[0] + back[0] * len * 0.6, nz[1] + back[1] * len * 0.6); g.addColorStop(0, '#FFFFFF'); g.addColorStop(0.45, '#FFF2A0'); g.addColorStop(1, 'rgba(255,200,60,0)');
    plume(6, len * 0.6, g);
  };
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const bl = ctx.createRadialGradient(nz[0], nz[1], 0, nz[0], nz[1], 120); bl.addColorStop(0, 'rgba(255,190,80,.55)'); bl.addColorStop(1, 'rgba(255,120,30,0)');
  ctx.fillStyle = bl; ctx.beginPath(); ctx.arc(nz[0], nz[1], 120, 0, TAU); ctx.fill();
  ctx.restore();
  // speed streaks behind him
  ctx.save(); ctx.lineCap = 'round';
  const U = [Math.cos(ROT), Math.sin(ROT)];
  for (let i = 0; i < 9; i++) {
    const off = (i - 4) * 26 + (hash(i, 4) - 0.5) * 12, b0 = 120 + hash(i, 6) * 60, l = 90 + hash(i, 5) * 120;
    const sx = HX - U[0] * b0 - U[1] * off, sy = HY - U[1] * b0 + U[0] * off;
    if (sy > 640) continue;
    ctx.strokeStyle = 'rgba(210,242,255,' + (0.2 + hash(i, 7) * 0.3) + ')'; ctx.lineWidth = 3 + hash(i, 8) * 4;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx - U[0] * l, sy - U[1] * l); ctx.stroke();
  }
  ctx.restore();
  sticker(c => {
    c.save(); c.translate(HX, HY); c.rotate(ROT);
    if (fr) { c.scale(k, k); c.drawImage(sheet, fr.x, fr.y, fr.w, fr.h, -fr.w / 2, -fr.h / 2, fr.w, fr.h); }
    else { c.scale(8, 8); c.translate(0, 17); drawRig(c, poseOf('fly', 0.3), COLORS, '7', 0.3); }
    c.restore();
  });
  plumes();
}

// coins ahead of him, on his line
[[478, 398, 0], [522, 356, 0.2], [566, 314, 0.78]].forEach(([x, y, t]) => {
  ctx.save(); ctx.translate(x, y); ctx.scale(3.2, 3.2); ctx.shadowColor = 'rgba(255,220,80,.9)'; ctx.shadowBlur = 10; drawCoin(ctx, 0, 0, t, 6); ctx.restore();
});
function star(x, y, r) {
  ctx.save(); ctx.translate(x, y); ctx.shadowColor = '#9BE8FF'; ctx.shadowBlur = 14; ctx.fillStyle = '#FFFFFF'; ctx.beginPath();
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 - Math.PI / 2, rr = i % 2 ? r * 0.22 : r; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  ctx.closePath(); ctx.fill(); ctx.restore();
}
star(560, 520, 15); star(512, 612, 9); star(590, 446, 8); star(150, 360, 10);

// ---------------------------------------------------------------- HOLD: a finger held on the screen, its glow steady
function hand(x, y, a, s) {
  ctx.save(); ctx.translate(x, y);
  // the held contact: a filled glow and one ring round it (not a tap's ripples)
  const dot = ctx.createRadialGradient(0, 0, 0, 0, 0, 44 * s); dot.addColorStop(0, 'rgba(255,255,255,1)'); dot.addColorStop(0.35, 'rgba(160,235,255,.85)'); dot.addColorStop(1, 'rgba(60,190,255,0)');
  ctx.fillStyle = dot; ctx.beginPath(); ctx.arc(0, 0, 44 * s, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(170,240,255,.95)'; ctx.lineWidth = 4 * s; ctx.shadowColor = '#38C8FF'; ctx.shadowBlur = 12;
  ctx.beginPath(); ctx.arc(0, 0, 34 * s, 0, TAU); ctx.stroke(); ctx.shadowBlur = 0;
  ctx.rotate(a); ctx.scale(s, s);
  const shapes = () => [
    () => roundRect(ctx, -10, -4, 20, 72, 10), () => roundRect(ctx, 6, 40, 17, 40, 8.5), () => roundRect(ctx, 20, 46, 17, 38, 8.5),
    () => roundRect(ctx, 33, 52, 15, 34, 7.5), () => roundRect(ctx, -14, 52, 62, 62, 18),
    () => { ctx.save(); ctx.translate(-12, 84); ctx.rotate(-0.75); roundRect(ctx, -8, -38, 17, 42, 8.5); ctx.restore(); }
  ];
  ctx.fillStyle = INK; ctx.strokeStyle = INK; ctx.lineWidth = 12; ctx.lineJoin = 'round';
  for (const sh of shapes()) { sh(); ctx.stroke(); ctx.fill(); }
  ctx.fillStyle = '#FFFFFF'; for (const sh of shapes()) { sh(); ctx.fill(); }
  ctx.fillStyle = '#C9D6EA'; roundRect(ctx, 22, 70, 24, 40, 12); ctx.fill();
  ctx.fillStyle = '#DCE6F4'; roundRect(ctx, -5, 1, 10, 13, 5); ctx.fill();
  // his sleeve: red, a white band
  ctx.fillStyle = INK; roundRect(ctx, -12, 106, 62, 34, 6); ctx.fill();
  ctx.fillStyle = COLORS.jersey; roundRect(ctx, -8, 110, 54, 30, 5); ctx.fill();
  ctx.fillStyle = '#FFFFFF'; ctx.fillRect(-8, 116, 54, 7);
  ctx.restore();
}
hand(506, 92, -0.32, 0.9);

// ---------------------------------------------------------------- the headline, tilted like the cover's logo
ctx.save();
ctx.translate(30, 6); ctx.rotate(-0.075);
bigText('HOLD', 0, 196, 196, chrome, {depth: 11, outline: 13});
bigText('TO FLY!', 30, 318, 132, gold, {depth: 9, outline: 12});
ctx.restore();

// ---------------------------------------------------------------- DODGE! and the three things to dodge
const TY = 700, TH = 186, TW = 182, GAP = 13, TX0 = (W - (TW * 3 + GAP * 2)) / 2;
bigText('DODGE!', W - 34, 684, 74, gold, {align: 'right', depth: 6, outline: 9, glow: 'rgba(2,6,30,.95)'});
const panel = (x, y, w, h) => {
  const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, '#1A44C8'); g.addColorStop(1, '#0B1E7A');
  ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
  ctx.save(); ctx.globalAlpha = 0.12; ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 6;
  for (let d = -h; d < w + h; d += 20) { ctx.beginPath(); ctx.moveTo(x + d, y + h); ctx.lineTo(x + d + h, y); ctx.stroke(); }
  ctx.restore();
};
const tiles = [
  {label: 'CHAINS', draw(x, y, w, h) { ctx.save(); ctx.translate(x + w / 2, y + h / 2); ctx.scale(2.6, 2.6); drawZap(ctx, -24, 14, 24, -14, 0.42, 5); ctx.restore(); }},
  {label: '1ST DOWN', draw(x, y, w, h) {
    const cy = y + h / 2 + 14;
    // the warning first (dashed), then the beam right across, off both edges, blooming
    ctx.save(); ctx.strokeStyle = '#FFE24A'; ctx.lineWidth = 3; ctx.setLineDash([12, 9]); ctx.globalAlpha = 0.9;
    ctx.beginPath(); ctx.moveTo(x, cy - 38); ctx.lineTo(x + w, cy - 38); ctx.stroke(); ctx.restore();
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createLinearGradient(0, cy - 34, 0, cy + 34); g.addColorStop(0, 'rgba(255,226,74,0)'); g.addColorStop(0.5, 'rgba(255,226,74,.7)'); g.addColorStop(1, 'rgba(255,226,74,0)');
    ctx.fillStyle = g; ctx.fillRect(x, cy - 34, w, 68); ctx.restore();
    ctx.fillStyle = '#FFE95E'; ctx.fillRect(x, cy - 8, w, 16); ctx.fillStyle = '#FFFDE8'; ctx.fillRect(x, cy - 3, w, 6);
  }},
  {label: 'TACKLERS', draw(x, y, w, h) {
    ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineCap = 'round';
    [[-22, 60, 6], [0, 80, 7], [20, 56, 6]].forEach(([dy, l, lw]) => { ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(x + w - 54, y + h / 2 + 10 + dy); ctx.lineTo(x + w - 54 + l, y + h / 2 + 10 + dy); ctx.stroke(); });
    ctx.restore();
    sticker(c => { c.save(); c.translate(x + w / 2 + 4, y + h / 2 + 12); c.scale(3.7, 3.7); c.rotate(-Math.PI / 2); c.scale(-1, 1); c.translate(0, 17); drawRig(c, poseOf('dive', 0.22), DEF_KIT, '54', 0.22); c.restore(); }, 3, 2);
    ctx.save(); ctx.translate(x + w - 22, y + 24); ctx.scale(1.2, 1.2); drawWarn(ctx, 0, 0, 0, 1, true); ctx.restore();
  }}
];
tiles.forEach((tl, i) => {
  const x = TX0 + i * (TW + GAP), y = TY, w = TW, h = TH;
  ctx.save();
  ctx.fillStyle = INK; roundRect(ctx, x + 5, y + 7, w, h, 18); ctx.fill();
  const fg = ctx.createLinearGradient(0, y, 0, y + h); fg.addColorStop(0, '#FFE45A'); fg.addColorStop(1, '#E88A10');
  ctx.fillStyle = fg; roundRect(ctx, x, y, w, h, 18); ctx.fill();
  const iy = y + 8, ih = h - 64;
  ctx.save(); roundRect(ctx, x + 8, iy, w - 16, ih, 12); ctx.clip(); panel(x + 8, iy, w - 16, ih); tl.draw(x + 8, iy, w - 16, ih); ctx.restore();
  // the name plate: red, for danger
  ctx.fillStyle = '#C8202E'; roundRect(ctx, x + 8, y + h - 52, w - 16, 44, 10); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.18)'; roundRect(ctx, x + 8, y + h - 52, w - 16, 10, 8); ctx.fill();
  ctx.font = F(42); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const mw = ctx.measureText(tl.label).width, s = Math.min(1, (w - 26) / mw);
  ctx.translate(x + w / 2, y + h - 29); ctx.scale(s, 1);
  ctx.fillStyle = INK; ctx.fillText(tl.label, 1.5, 2.5); ctx.fillStyle = '#FFFFFF'; ctx.fillText(tl.label, 0, 0);
  ctx.restore();
});

// ---------------------------------------------------------------- the card's frame
ctx.save();
ctx.lineWidth = 10; ctx.strokeStyle = '#FFD23F'; roundRect(ctx, 5, 5, W - 10, H - 10, 22); ctx.stroke();
ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(120,220,255,.9)'; roundRect(ctx, 14, 14, W - 28, H - 28, 16); ctx.stroke();
ctx.restore();
window.__png = cv.toDataURL('image/png');
window.__sprite = !!(atlas && sheet);
</script>`;

(async () => {
  const srv = http.createServer((q, r) => {
    const u = new URL(q.url, 'http://x');
    if (u.pathname === '/') { r.writeHead(200, {'Content-Type': 'text/html'}); r.end(PAGE); return; }
    const f = path.resolve(root, '.' + decodeURIComponent(u.pathname));
    if (!f.startsWith(root + path.sep)) { r.writeHead(403).end(); return; }
    fs.readFile(f, (e, b) => { if (e) { r.writeHead(404).end(); return; } r.writeHead(200, {'Content-Type': mime[path.extname(f)] || 'application/octet-stream'}); r.end(b); });
  });
  await new Promise(res => srv.listen(0, '127.0.0.1', res));
  const {chromium} = require('playwright');
  const b = await chromium.launch();
  try {
    const p = await b.newPage();
    p.on('pageerror', e => console.error('page:', e.message));
    await p.goto(`http://127.0.0.1:${srv.address().port}/`);
    await p.waitForFunction(() => window.__png, null, {timeout: 30000});
    const [uri, sprite] = await p.evaluate(() => [window.__png, window.__sprite]);
    if (!sprite) console.warn('runner sprite not found (img/blitz/sprites/runner-v1): drew the stand-in rig');
    const png = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'blitz-book-')), 'book.png');
    fs.writeFileSync(png, Buffer.from(uri.split(',')[1], 'base64'));
    const at = process.argv.indexOf('--png');
    if (at > 0) fs.copyFileSync(png, process.argv[at + 1]);
    execFileSync('python3', ['-c', 'import sys;from PIL import Image;Image.open(sys.argv[1]).convert("RGB").resize((620,910), Image.LANCZOS).save(sys.argv[2],"WEBP",quality=90,method=6)', png, OUT]);
    console.log('wrote', path.relative(root, OUT), fs.statSync(OUT).size, 'bytes', sprite ? '(Evan\'s runner)' : '(stand-in rig)');
  } finally { await b.close(); srv.close(); }
})().catch(e => { console.error(e); process.exit(1); });
