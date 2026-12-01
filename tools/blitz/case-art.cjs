// Blitz Breakout's game case art (Dec 1 2026): the cover, the printed back (the booklet) and the disc, drawn in a real
// browser with the game's own art (js/views/blitz-art.js) and the app's Barlow Condensed, then saved as WebP (python3 +
// Pillow) under img/games/blitz-{cover,book,disc}-v1.webp. A changed design gets a new version number (and its paths in
// views/games.js and sw.js).
// Usage: node tools/blitz/case-art.cjs
const fs = require('node:fs'), path = require('node:path'), http = require('node:http'), os = require('node:os'), {execFileSync} = require('node:child_process');
const root = path.resolve(__dirname, '../..'), OUT = path.join(root, 'img/games');
const V = {cover: 'v1', book: 'v1', disc: 'v1'};
const mime = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2'};

const PAGE = `<!doctype html><meta charset="utf-8"><body style="margin:0;background:#000">
<script type="module">
import * as A from '/js/views/blitz-art.js';
import * as B from '/js/core/blitz.js';
const font = new FontFace('Barlow Condensed', 'url(/fonts/barlow-condensed-800.woff2)', {weight: '800'});
document.fonts.add(await font.load());
const S = B.SIZE;
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
// a scenery as a backdrop, k pixels a unit, the band's top at oy
function scene(ctx, z, w, h, k, oy, cam = 0, t = 2) {
  ctx.save(); ctx.setTransform(k, 0, 0, k, 0, oy);
  const v = {cam, vw: w / k, top: -oy / k - 4, bot: (h - oy) / k + 4, t};
  ctx.translate(-cam, 0); A.ZONES[z].draw(ctx, v); ctx.restore();
}
function title(ctx, cx, y, size) {
  ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.font = 'italic 800 ' + size + 'px "Barlow Condensed"';
  ctx.lineJoin = 'round';
  ctx.lineWidth = size * 0.12; ctx.strokeStyle = '#0A0F20'; ctx.strokeText('BLITZ', cx, y);
  ctx.fillStyle = '#173C9E'; ctx.fillText('BLITZ', cx, y + size * 0.05);
  ctx.fillStyle = '#FFFFFF'; ctx.fillText('BLITZ', cx, y);
  const s2 = size * 0.62; ctx.font = 'italic 800 ' + s2 + 'px "Barlow Condensed"';
  const y2 = y + s2 * 0.98;
  ctx.lineWidth = s2 * 0.14; ctx.strokeText('BREAKOUT', cx, y2);
  ctx.fillStyle = '#8A6206'; ctx.fillText('BREAKOUT', cx, y2 + s2 * 0.06);
  const g = ctx.createLinearGradient(0, y2 - s2 * 0.8, 0, y2); g.addColorStop(0, '#FFF0A0'); g.addColorStop(1, '#F2B51E');
  ctx.fillStyle = g; ctx.fillText('BREAKOUT', cx, y2);
  ctx.restore();
}
function bricks(ctx, x, y, n, spread, seed) {
  for (let i = 0; i < n; i++) {
    const a = A.hash(i, seed), b = A.hash(i, seed + 1), c = A.hash(i, seed + 2);
    ctx.save(); ctx.translate(x + a * spread, y + (b - 0.5) * spread * 1.4); ctx.rotate(c * 6);
    ctx.fillStyle = A.BRICK[i % 3]; ctx.fillRect(-7, -4, 14 * (0.6 + c * 0.6), 8 * (0.6 + a * 0.5)); ctx.restore();
  }
}
function spray(ctx, x, y, n, seed) {
  for (let i = 0; i < n; i++) {
    const a = A.hash(i, seed), b = A.hash(i, seed + 3);
    ctx.fillStyle = i % 4 === 0 ? '#FFB21E' : A.COLORS.drink; ctx.globalAlpha = 0.9 - b * 0.6;
    ctx.beginPath(); ctx.ellipse(x - a * 40 - b * 30, y + b * 70 + a * 10, 1.6 + b, 2.6 + b, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}
const out = {};
// ---------------------------------------------------------------- the cover, 808 x 1040
{
  const [c, ctx] = canvas(808, 1040), k = 2.7;
  scene(ctx, 1, 808, 1040, k, 1040 - 372 * k - 20, 90);
  ctx.setTransform(k, 0, 0, k, 0, 1040 - 372 * k - 20);
  // the wall, burst open at the left
  A.drawWall(ctx, -6, 0);
  bricks(ctx, 20, 230, 46, 90, 7);
  // coins in an arc, a chain, a defender coming
  for (let i = 0; i < 9; i++) A.drawCoin(ctx, 150 + i * 16, 120 - Math.sin(i / 8 * Math.PI) * 40, i * 0.1, 6.5);
  A.drawZap(ctx, 238, 160, 262, 250, 1.3, 3);
  ctx.save(); ctx.translate(258, 44); ctx.scale(S * 1.05, S * 1.05); A.drawDefender(ctx, 0, 0, 0.4, '54'); ctx.restore();
  // him, rising out of the hole on the Cooler Jets
  spray(ctx, 104, 226, 90, 11);
  ctx.save(); ctx.translate(112, 216); ctx.scale(S * 2.3, S * 2.3); ctx.rotate(-0.2); A.drawRig(ctx, A.poseOf('fly', 0.35), A.COLORS, '22', 0.35); ctx.restore();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const g = ctx.createLinearGradient(0, 640, 0, 1040); g.addColorStop(0, 'rgba(5,8,20,0)'); g.addColorStop(0.42, 'rgba(5,8,20,.9)'); g.addColorStop(1, 'rgba(5,8,20,.98)');
  ctx.fillStyle = g; ctx.fillRect(0, 640, 808, 400);
  title(ctx, 404, 900, 196);
  out.cover = c.toDataURL('image/png');
}
// ---------------------------------------------------------------- the printed back, 620 x 930
{
  const [c, ctx] = canvas(620, 930);
  ctx.fillStyle = '#0A0F20'; ctx.fillRect(0, 0, 620, 930);
  ctx.textAlign = 'left'; ctx.fillStyle = '#FFD23F'; ctx.font = '800 28px "Barlow Condensed"'; ctx.fillText('BREAK OUT. FLY. DON\\u2019T GET TACKLED.', 40, 66);
  ctx.fillStyle = '#fff'; ctx.font = 'italic 800 78px "Barlow Condensed"'; ctx.fillText('HOLD TO FLY', 40, 138);
  const panels = [
    ['COOLER JETS', 'Two sideline coolers, sports drink and flame', null],
    ['THE CHAINS', 'Electrified chains: fixed, tilted, spinning', null],
    ['THE FIRST-DOWN LINE', 'A warning, then a beam across the field', null],
    ['DEFENDERS', 'They follow you, then dive in for the tackle', null],
    ['RIDES', 'The Injury Cart, the Blimp, the Rocket Sled', null]
  ];
  const draws = [
    (x, y) => { spray(ctx, x + 60, y + 30, 40, 4); ctx.save(); ctx.translate(x + 78, y + 80); ctx.scale(1.6, 1.6); A.drawRig(ctx, A.poseOf('fly', 0.2), A.COLORS, '22', 0.2); ctx.restore(); },
    (x, y) => { A.drawZap(ctx, x + 20, y + 20, x + 110, y + 60, 0.7, 2); },
    (x, y) => { A.drawLaser(ctx, x, x + 130, y + 40, 0.5, 1, true); },
    (x, y) => { ctx.save(); ctx.translate(x + 70, y + 40); ctx.scale(1.5, 1.5); A.drawDefender(ctx, 0, 0, 0.3, '91'); ctx.restore(); },
    (x, y) => { ctx.save(); ctx.translate(x + 32, y + 72); ctx.scale(1, 1); A.drawCart(ctx, 0, 0, 0, A.poseOf('cart', 0), 0); ctx.restore();
      ctx.save(); ctx.translate(x + 104, y + 92); ctx.scale(0.8, 0.8); A.drawBlimp(ctx, 0, 0, 0, A.poseOf('blimp', 0), true); ctx.restore(); }
  ];
  panels.forEach(([h, sub], i) => {
    const y = 176 + i * 128;
    ctx.fillStyle = '#152043'; A.roundRect(ctx, 32, y, 556, 112, 16); ctx.fill();
    ctx.save(); A.roundRect(ctx, 40, y + 8, 160, 96, 12); ctx.clip();
    ctx.fillStyle = ['#1D2944', '#121A38', '#2D3F7A', '#2A1B3D', '#3B8FE8'][i]; ctx.fillRect(40, y + 8, 160, 96);
    draws[i](48, y + 12); ctx.restore();
    ctx.fillStyle = '#fff'; ctx.font = '800 34px "Barlow Condensed"'; ctx.fillText(h, 220, y + 52);
    ctx.fillStyle = '#9AA6C4'; ctx.font = '600 18px system-ui, sans-serif'; ctx.fillText(sub, 220, y + 82);
  });
  ctx.fillStyle = '#2A355C'; ctx.fillRect(40, 852, 540, 2);
  ctx.fillStyle = '#7E8AAE'; ctx.font = '800 22px "Barlow Condensed"'; ctx.fillText('GRIDIRON HUB', 40, 890);
  ctx.textAlign = 'right'; ctx.fillText('1 PLAYER \\u00B7 ARCADE', 580, 890);
  out.book = c.toDataURL('image/png');
}
// ---------------------------------------------------------------- the disc, 706 x 706
{
  const [c, ctx] = canvas(706, 706), R = 350;
  ctx.save(); ctx.beginPath(); ctx.arc(353, 353, R, 0, Math.PI * 2); ctx.arc(353, 353, 62, 0, Math.PI * 2, true); ctx.clip('evenodd');
  scene(ctx, 3, 706, 706, 2.1, 706 - 372 * 2.1 + 10, 40);
  const g = ctx.createRadialGradient(353, 353, 60, 353, 353, R); g.addColorStop(0, 'rgba(10,15,32,.1)'); g.addColorStop(1, 'rgba(10,15,32,.55)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 706, 706);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  spray(ctx, 470, 120, 50, 9);
  ctx.save(); ctx.translate(500, 230); ctx.scale(S * 3, S * 3); ctx.rotate(-0.15); A.drawRig(ctx, A.poseOf('fly', 0.1), A.COLORS, '22', 0.1); ctx.restore();
  title(ctx, 353, 520, 120);
  ctx.restore();
  // rim and the clear ring round the hole
  ctx.lineWidth = 10; ctx.strokeStyle = 'rgba(220,228,240,.8)'; ctx.beginPath(); ctx.arc(353, 353, R - 5, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 26; ctx.strokeStyle = 'rgba(210,220,235,.55)'; ctx.beginPath(); ctx.arc(353, 353, 76, 0, Math.PI * 2); ctx.stroke();
  out.disc = c.toDataURL('image/png');
}
window.__out = out;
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
    await p.waitForFunction(() => window.__out, null, {timeout: 30000});
    const out = await p.evaluate(() => window.__out);
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'blitz-art-'));
    for (const [k, uri] of Object.entries(out)) {
      const png = path.join(tmp, k + '.png'), webp = path.join(OUT, `blitz-${k}-${V[k]}.webp`);
      fs.writeFileSync(png, Buffer.from(uri.split(',')[1], 'base64'));
      execFileSync('python3', ['-c', 'import sys;from PIL import Image;im=Image.open(sys.argv[1]);im=im if sys.argv[3]=="disc" else im.convert("RGB");im.save(sys.argv[2],"WEBP",quality=86,method=6)', png, webp, k]);
      console.log('wrote', path.relative(root, webp), fs.statSync(webp).size, 'bytes');
    }
  } finally { await b.close(); srv.close(); }
})().catch(e => { console.error(e); process.exit(1); });
