// Blitz Breakout (#/puzzles/blitz, pushed over Daily Games from its case on the Home shelf; Dec 1 2026, Evan: "Start
// designing a Jetpack joyride like game called blitz breakout. The game will play like Jetpack joyride with obstacles to
// avoid with a moving background. The scenery changes every so often. The game should include coins to pick up and
// vehicles to collect. Once the vehicle crashes, the player will continue on. Defenders come flying on to make the tackle
// similar to the missiles in joyride. The game will start with the player breaking through the wall. The sprite
// animations should include running, landing, and flying on their Jetpack"). Everyone; BETA on its case.
// The screen is the game, full screen (no tab bar): the title (he waits in his stance behind the locker-room wall), the
// charge through the wall, the run (hold anywhere, Space, W or ↑ to fire the jetpack; let go to fall), the tackle and
// the card (yards, coins, best). Pause: the button, Escape, or leaving the screen or the app.
// The rules are core/blitz.js; the drawing views/blitz-art.js. Each profile's best and coins stay on this phone
// (core/blitz.js load/bank); no board yet. Owner: BLITZ.
import * as ui from '../core/ui.js';
import * as data from '../core/data.js';
import * as B from '../core/blitz.js';
import * as A from './blitz-art.js';
import * as SC from './blitz-scenes.js';
import * as SP from './blitz-sprites.js';

const esc = data.esc;
const nf = n => Number(n || 0).toLocaleString('en-US');
const ST = new Map();
const VEH_NAME = {eagle: 'The Eagle', buggy: 'The Buggy', truck: 'The Truck'};
const VEH_HINT = {eagle: 'Hold to climb', buggy: 'Tap to hop', truck: 'Tap to hop · faster'};
const WHY = {zap: 'Zapped by the chains', laser: 'Caught on the first-down line', tackle: 'Tackled'};

// ============================================================================ Markup
function cardTitle(s) {
  const r = B.load();
  return `<div class="bb-card bb-title-card">`
    + `<p class="bb-kick">GRIDIRON HUB <i>BETA</i></p>`
    + `<h1 class="bb-logo"><span>BLITZ</span><b>BREAKOUT</b></h1>`
    + `<p class="bb-how">Hold to fire the jetpack, let go to fall. Dodge the chains, the first-down line and the defenders flying in. A crate gives you a ride that takes one hit for you.</p>`
    + `<div class="bb-stats"><span><b>${nf(r.best)}</b><small>Best yards</small></span><span><b>${nf(r.coins)}</b><small>Coins</small></span><span><b>${nf(r.runs)}</b><small>Runs</small></span></div>`
    + `<button type="button" class="bb-btn is-go" data-bb-play>${ui.icon('play-fill')}<span>Break out</span></button>`
    + `</div>`;
  void s;
}
function cardOver(s) {
  const run = s.run, yd = B.yards(run), res = s.result || {rec: B.load(), newBest: false};
  const why = run.why === 'tackle' && run.by !== '' ? `Tackled by #${run.by}` : WHY[run.why] || 'Down';
  return `<div class="bb-card bb-over-card" role="group" aria-label="Run over">`
    + `<p class="bb-kick">${esc(why)}</p>`
    + `<p class="bb-yd"><b>${nf(yd)}</b><small>YARDS</small></p>`
    + (res.newBest ? `<p class="bb-best is-new">NEW BEST</p>` : `<p class="bb-best">Best ${nf(res.rec.best)} yds</p>`)
    + `<div class="bb-stats"><span><b>${nf(run.coins)}</b><small>Coins this run</small></span><span><b>${nf(res.rec.coins)}</b><small>Coins banked</small></span><span><b>${nf(run.vehicles)}</b><small>Rides</small></span></div>`
    + `<div class="bb-row"><button type="button" class="bb-btn is-go" data-bb-play>${ui.icon('football')}<span>Run it back</span></button>`
    + `<button type="button" class="bb-btn" data-back>${ui.icon('chevron-left')}<span>Leave</span></button></div>`
    + `</div>`;
}
function cardPause() {
  return `<div class="bb-card bb-pause-card" role="dialog" aria-label="Paused"><h2 class="bb-h">Paused</h2>`
    + `<div class="bb-row"><button type="button" class="bb-btn is-go" data-bb-resume>${ui.icon('play-fill')}<span>Resume</span></button>`
    + `<button type="button" class="bb-btn" data-bb-quit>${ui.icon('close')}<span>End run</span></button></div></div>`;
}

// ============================================================================ Sizing
function size(s) {
  // (layout sizes, not the bounding box: a turned phone's portrait lock rotates the whole app)
  const W = Math.max(200, s.el.clientWidth || 0), Hc = Math.max(240, s.el.clientHeight || 0);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  s.cv.width = Math.round(W * dpr); s.cv.height = Math.round(Hc * dpr);
  s.cv.style.width = W + 'px'; s.cv.style.height = Hc + 'px';
  // the band fits the height, but never shows less than 240 units across: a narrow phone gets a shorter band, the room
  // above and below painted with the scenery (240: about a second and a half ahead of him at the start)
  s.sc = Math.min(Hc / B.H, W / 240);
  s.oy = Math.max(0, (Hc - B.H * s.sc) * 0.5);
  s.W = W; s.Hc = Hc; s.dpr = dpr;
  s.vw = W / s.sc;
  if (s.run) s.run.vw = s.vw;
}

// ============================================================================ Particles
// (haptics only for a touch player: a phone buzzes, a mouse click never asks for it)
const buzz = (s, kind) => { if (s.touch) ui.haptic(kind); };
function burst(s, n, mk) { for (let i = 0; i < n; i++) s.fx.push(mk(i)); if (s.fx.length > 500) s.fx.splice(0, s.fx.length - 500); }
const rnd = (a, b) => a + Math.random() * (b - a);
function smash(s, x) {
  // the wall gives: bricks fly, dust, a flash and a shake
  s.wallGone = true;
  burst(s, 60, () => ({k: 'brick', x: x + rnd(0, 22), y: rnd(B.CEIL + 10, B.FLOOR - 6), vx: rnd(120, 420), vy: rnd(-380, 60), r: rnd(-6, 6), vr: rnd(-9, 9), life: rnd(1.2, 2.2), max: 2.2, c: A.BRICK[Math.floor(Math.random() * A.BRICK.length)], w: rnd(5, 10), h: rnd(3, 6)}));
  burst(s, 26, () => ({k: 'smoke', x: x + rnd(0, 26), y: rnd(B.FLOOR - 140, B.FLOOR), vx: rnd(20, 120), vy: rnd(-40, 10), life: rnd(0.8, 1.4), max: 1.4, r0: rnd(8, 18), c: '200,180,170'}));
  s.flash = 0.9; shake(s, 9);
  buzz(s, 'medium');
}
function shake(s, a) { if (!ui.RM) s.shake = Math.max(s.shake, a); }
function exhaust(s, dt) {
  const run = s.run, p = run.p;
  if (!p.thrust || run.veh || run.phase !== 'run') return;
  s.exT = (s.exT || 0) + dt;
  const px = run.x + B.playerX(run.vw);
  while (s.exT > 0.012) {
    s.exT -= 0.012;
    // the jetpack's exhaust: sparks of flame and puffs of smoke under him (his sprite carries its own flame)
    const flame = Math.random() < 0.55;
    s.fx.push(flame
      ? {k: 'flame', x: px - 9 * B.SIZE + rnd(-2, 2), y: p.y - 13 * B.SIZE + rnd(0, 3), vx: -run.speed * 0.15 + rnd(-40, 20), vy: rnd(220, 380), life: rnd(0.12, 0.22), max: 0.22, r0: rnd(2, 3.4)}
      : {k: 'smoke', x: px - 9 * B.SIZE + rnd(-3, 3), y: p.y - 6 * B.SIZE + rnd(0, 4), vx: -run.speed * 0.35 + rnd(-30, 10), vy: rnd(60, 140), life: rnd(0.35, 0.6), max: 0.6, r0: rnd(2.5, 4.5), c: '215,215,222'});
  }
}
function stepFx(s, dt) {
  for (const f of s.fx) {
    f.life -= dt;
    f.x += f.vx * dt; f.y += f.vy * dt;
    if (f.k === 'brick' || f.k === 'debris') { f.vy += 1100 * dt; if (f.y > B.FLOOR - 1) { f.y = B.FLOOR - 1; f.vy *= -0.35; f.vx *= 0.7; } }
    if (f.k === 'smoke') { f.vx *= 1 - dt * 1.5; f.vy -= 30 * dt; }
    if (f.r != null) f.r += (f.vr || 0) * dt;
  }
  s.fx = s.fx.filter(f => f.life > 0);
}
function drawFx(ctx, s) {
  for (const f of s.fx) {
    const a = Math.max(0, Math.min(1, f.life / (f.max * 0.5)));
    ctx.globalAlpha = a;
    if (f.k === 'brick' || f.k === 'debris') { ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.r); ctx.fillStyle = f.c; ctx.fillRect(-f.w / 2, -f.h / 2, f.w, f.h); ctx.restore(); }
    else if (f.k === 'smoke') { const k = 1 - f.life / f.max; ctx.globalAlpha = a * 0.5; ctx.fillStyle = `rgb(${f.c})`; ctx.beginPath(); ctx.arc(f.x, f.y, f.r0 * (1 + k * 1.6), 0, Math.PI * 2); ctx.fill(); }
    else if (f.k === 'flame') { ctx.fillStyle = f.life > 0.12 ? '#FFE27A' : '#FF8A1E'; ctx.beginPath(); ctx.arc(f.x, f.y, f.r0, 0, Math.PI * 2); ctx.fill(); }
    else if (f.k === 'spark') { ctx.fillStyle = f.c || '#FFE27A'; ctx.fillRect(f.x - 1, f.y - 1, 2, 2); }
    else if (f.k === 'dust') { ctx.globalAlpha = a * 0.6; ctx.fillStyle = f.c || '#d9d2c6'; ctx.beginPath(); ctx.arc(f.x, f.y, f.r0 * (1.6 - a * 0.6), 0, Math.PI * 2); ctx.fill(); }
    else if (f.k === 'ring') { const k = 1 - f.life / f.max; ctx.strokeStyle = f.c; ctx.lineWidth = 2 * (1 - k); ctx.beginPath(); ctx.arc(f.x, f.y, 6 + k * 40, 0, Math.PI * 2); ctx.stroke(); }
  }
  ctx.globalAlpha = 1;
}

// ============================================================================ Events from the run
function takeEvents(s) {
  const run = s.run, px = run.x + B.playerX(run.vw);
  for (const e of run.ev) {
    if (e.k === 'smash') { smash(s, e.x); hint(s, true); }
    else if (e.k === 'coin') { s.coinPop = 1; burst(s, 4, () => ({k: 'spark', x: e.x, y: e.y, vx: rnd(-60, 60), vy: rnd(-80, 30), life: 0.3, max: 0.3, c: '#FFE27A'})); }
    else if (e.k === 'land') burst(s, 8, i => ({k: 'dust', x: px + (i < 4 ? -1 : 1) * rnd(2, 10), y: B.FLOOR - 2, vx: (i < 4 ? -1 : 1) * rnd(20, 60) - run.speed * 0.3, vy: rnd(-30, -6), life: 0.4, max: 0.4, r0: rnd(2, 4)}));
    else if (e.k === 'mount') {
      banner(s, VEH_NAME[e.kind], VEH_HINT[e.kind]); buzz(s, 'success');
      burst(s, 1, () => ({k: 'ring', x: px, y: run.p.y - 20, vx: 0, vy: 0, life: 0.5, max: 0.5, c: '#FFD23F'}));
    } else if (e.k === 'crash') {
      shake(s, 7); s.flash = 0.5; buzz(s, 'warning');
      const col = e.kind === 'eagle' ? ['#F4EFE6', '#8E2A1E', '#C9962E'] : e.kind === 'buggy' ? ['#C8202E', '#5A606C', '#2A2D33'] : ['#C8402A', '#E8E8E8', '#2A2D33'];
      burst(s, 34, () => ({k: 'debris', x: e.x + rnd(-20, 20), y: e.y - rnd(4, e.kind === 'eagle' ? 50 : 30), vx: rnd(-120, 260), vy: rnd(-420, -60), r: 0, vr: rnd(-12, 12), life: rnd(0.9, 1.6), max: 1.6, c: col[Math.floor(Math.random() * 3)], w: rnd(3, 9), h: rnd(2, 6)}));
      burst(s, 18, () => ({k: 'smoke', x: e.x + rnd(-20, 20), y: e.y - rnd(0, 50), vx: rnd(-30, 60), vy: rnd(-60, 0), life: rnd(0.6, 1.1), max: 1.1, r0: rnd(6, 14), c: '90,90,95'}));
      burst(s, 14, () => ({k: 'flame', x: e.x + rnd(-14, 14), y: e.y - rnd(0, 40), vx: rnd(-80, 80), vy: rnd(-120, 40), life: rnd(0.2, 0.4), max: 0.4, r0: rnd(3, 6)}));
      banner(s, 'Wrecked!', 'Keep going');
    } else if (e.k === 'hit') { shake(s, 10); s.flash = 0.6; buzz(s, 'error'); s.tackler = e.why === 'tackle'; }
    else if (e.k === 'thud') { shake(s, 4); burst(s, 6, () => ({k: 'dust', x: px + rnd(-8, 8), y: B.FLOOR - 2, vx: rnd(-40, 40), vy: rnd(-40, -10), life: 0.5, max: 0.5, r0: rnd(3, 5)})); }
    else if (e.k === 'zone') { const sc = B.SCENES[e.sc]; s.zoneShown = e.sc; banner(s, sc.name, sc.tag, true); }
    else if (e.k === 'over') finish(s);
  }
  run.ev.length = 0;
}
function banner(s, big, small, zone = false) {
  const b = s.el.querySelector('[data-bb-banner]');
  if (!b) return;
  b.innerHTML = `${zone ? '<i>NOW ENTERING</i>' : ''}<b>${esc(big)}</b>${small ? `<small>${esc(small)}</small>` : ''}`;
  b.classList.remove('is-on'); void b.offsetWidth; b.classList.add('is-on');
  clearTimeout(s.bannerT); s.bannerT = setTimeout(() => b.classList.remove('is-on'), 1700);
  ui.announce(`${big}${small ? '. ' + small : ''}`);
}
function hint(s, on) { const h = s.el.querySelector('[data-bb-hint]'); if (h) h.classList.toggle('is-on', on); s.hintOn = on; }

// ============================================================================ Modes
function setMode(s, m) {
  if (m !== 'play') {
    // a fly key still down (or a finger) when play stops: never thrust after Resume, never press the card's buttons
    s.keys.forEach(k => s.swallow.add(k)); s.keys.clear(); s.ptrs.clear(); s.held = false;
  }
  s.mode = m;
  s.root.dataset.mode = m;
  const card = s.el.querySelector('[data-bb-card]');
  card.innerHTML = m === 'title' ? cardTitle(s) : m === 'over' ? cardOver(s) : m === 'paused' ? cardPause() : '';
  card.hidden = !card.innerHTML;
  s.el.querySelector('[data-bb-pause]').hidden = m !== 'play';
  s.el.querySelector('[data-bb-back]').hidden = m === 'play';
  const go = card.querySelector('[data-bb-play], [data-bb-resume]');
  if (go && m !== 'title') setTimeout(() => { if (s.mode === m) go.focus({preventScroll: true}); }, 60);
  hud(s, true);
}
function start(s) {
  s.run = B.newRun(undefined, s.vw);
  s.fx = []; s.wallGone = false; s.zoneShown = 0; s.tackler = false; s.result = null; s.held = false; s.keys.clear(); s.ptrs.clear();
  setMode(s, 'play');
  ui.lsSet('gg-blitz-seen', '1');
}
function pause(s) { if (s.mode === 'play' && s.run && (s.run.phase === 'run' || s.run.phase === 'intro')) { s.held = false; setMode(s, 'paused'); } }
function finish(s) {
  s.result = B.bank(s.run);
  setMode(s, 'over');
  ui.announce(`${B.yards(s.run)} yards, ${s.run.coins} coins${s.result.newBest ? ', a new best' : ''}.`);
}
function hud(s, force) {
  const run = s.run, yd = run ? B.yards(run) : 0, coins = run ? run.coins : 0;
  if (!force && yd === s.hudYd && coins === s.hudCoins) return;
  s.hudYd = yd; s.hudCoins = coins;
  s.el.querySelector('[data-bb-yd]').textContent = nf(yd);
  s.el.querySelector('[data-bb-coins]').textContent = nf(coins);
  if (force) s.el.querySelector('[data-bb-best]').textContent = `BEST ${nf(B.load().best)}`;
}

// ============================================================================ The frame
function frame(s, now) {
  if (s.dead) return;
  s.raf = requestAnimationFrame(t => frame(s, t));
  const dt = Math.min(0.05, Math.max(0, (now - (s.last || now)) / 1000));
  s.last = now; s.clock += dt;
  if (s.mode === 'play' && s.run) {
    // two half steps a frame keep fast collisions honest
    for (let i = 0; i < 2; i++) B.step(s.run, dt / 2, s.held || s.keys.size > 0);
    s.stride = (s.stride || 0) + dt * (s.run.speed || 0) * 0.075;
    exhaust(s, dt);
    takeEvents(s);
    if (s.hintOn && s.run.t > 3.2) hint(s, false);
    hud(s, false);
  } else if (s.mode === 'over' && s.run) {
    // the scene keeps settling behind the card
  }
  if (s.mode !== 'paused') stepFx(s, dt);
  s.shake = Math.max(0, s.shake - dt * 30);
  s.flash = Math.max(0, s.flash - dt * 2.4);
  draw(s);
}
function draw(s) {
  const ctx = s.g, run = s.run, t = s.clock;
  const cam = run && run.phase !== 'intro' ? run.x : 0;
  const sx = s.shake ? (Math.random() - 0.5) * s.shake : 0, sy = s.shake ? (Math.random() - 0.5) * s.shake : 0;
  const k = s.dpr * s.sc;
  ctx.setTransform(k, 0, 0, k, s.dpr * sx, s.dpr * (s.oy + sy));
  const v = {cam, vw: s.vw, top: -s.oy / s.sc - 10, bot: (s.Hc - s.oy) / s.sc + 10, t};
  ctx.save(); ctx.translate(-cam, 0);
  // the scenery: Evan's panoramas, each place anchored to the world, the next blending in (views/blitz-scenes.js)
  SC.draw(ctx, v);
  if (run && !s.wallGone) A.drawWall(ctx, run.wallX, t);
  else if (!run) A.drawWall(ctx, B.playerX(s.vw) + 22, t);
  // pickups and hazards
  if (run) {
    for (const e of run.ents) {
      if (e.k === 'coin') { if (e.x > cam - 10 && e.x < cam + s.vw + 10) A.drawCoin(ctx, e.x, e.y, t); }
      else if (e.k === 'tok') A.drawCrate(ctx, e.x, e.y + Math.sin(run.t * 3 + e.b) * 6, t);
      else if (e.k === 'zap') { const [ax, ay, bx, by] = B.zapEnds(e, run.t - e.t0); A.drawZap(ctx, ax, ay, bx, by, t, e.x | 0); }
    }
  }
  // the runner
  drawPlayer(s, ctx, t);
  if (run) {
    for (const e of run.ents) {
      const age = run.t - e.t0;
      if (e.k === 'laser' && age > 0) {
        const on = age > e.warn && age < e.warn + e.on;
        A.drawLaser(ctx, cam, cam + s.vw, e.y, t, Math.min(1, age / e.warn), on, on ? Math.min(1, (e.warn + e.on - age) / 0.15) : 1);
      } else if (e.k === 'def' && age >= 0) {
        if (e.state === 'warn') A.drawWarn(ctx, cam + s.vw - 20, e.y, t, Math.min(1, age / e.warn), age >= e.warn);
        else if (e.state === 'fly') at(ctx, e.fx, e.y, () => A.drawDefender(ctx, 0, 0, t, String(e.n)));
      }
    }
  }
  drawFx(ctx, s);
  // (the checks' view of what can be hit: window.__bbHit)
  if (run && window.__bbHit) { ctx.strokeStyle = '#00FF88'; ctx.lineWidth = 1; for (const c of B.playerBody(run)) { ctx.beginPath(); ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2); ctx.stroke(); } }
  ctx.restore();
  if (s.flash > 0) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = `rgba(255,255,255,${Math.min(0.75, s.flash * 0.8)})`; ctx.fillRect(0, 0, s.cv.width, s.cv.height); }
}
// He (and his ride, and a tackler) is drawn SIZE times the art's units, about his feet.
function at(ctx, x, y, fn) { ctx.save(); ctx.translate(x, y); ctx.scale(B.SIZE, B.SIZE); fn(); ctx.restore(); }
// Evan's sprites when they've loaded (views/blitz-sprites.js); the drawn rig and rides until then. RUN_H: how tall the
// runner's sprite stands (world units).
const RUN_H = 36 * B.SIZE; // (58 units: about a sixth of the band)
const FALLBACK_RIDE = {eagle: 'drawBlimp', buggy: 'drawCart', truck: 'drawSled'};
const FALLBACK_POSE = {eagle: 'blimp', buggy: 'cart', truck: 'sled'};
// each ride's size: its reference animation's width in world units (core/blitz.js VEH's hit circles fit these)
const RIDE_FIT = {eagle: ['ride', 74], buggy: ['drive', 94], truck: ['drive', 96]};
const rideScale = (kind, a) => SP.fitScale(kind, a, RIDE_FIT[kind][0], RIDE_FIT[kind][1]);
// a ride's frame for this moment: [animation, frame]
function rideFrame(kind, p, t) {
  if (kind === 'eagle') {
    if (p.thrust) return ['boost', SP.frameAt('eagle', 'boost', t, {fps: 14, loop: true})];
    if (p.ground) { const n = SP.anim('eagle', 'land').length; return ['land', n - 1]; }
    return ['ride', SP.frameAt('eagle', 'ride', t, {fps: 12, loop: true})];
  }
  if (!p.ground) { const n = SP.anim(kind, 'air').length || 1; const i = Math.max(0, Math.min(n - 1, Math.floor((p.vy + 700) / 1400 * n))); return ['air', i]; }
  if (p.land > 0) { const n = SP.anim(kind, 'touchdown').length; return ['touchdown', Math.min(n - 1, Math.floor((1 - p.land / 0.24) * n))]; }
  // the truck runs 30% faster: its boost loop, flames on (its first frame is the plain truck, left out)
  if (kind === 'truck' && SP.anim('truck', 'boost').length > 1) { const n = SP.anim('truck', 'boost').length - 1; return ['boost', 1 + Math.floor(t * 14) % n]; }
  return ['drive', SP.frameAt(kind, 'drive', t, {fps: 14, loop: true})];
}
function drawPlayer(s, ctx, t) {
  const run = s.run, sp = SP.ready('runner'), kR = sp ? SP.scaleOf('runner', RUN_H) : 0;
  const pack = SP.anim('runner', 'runpack').length ? 'runpack' : 'run';
  if (!run) {
    if (sp) SP.draw(ctx, 'runner', 'stance', 0, B.STANCE_X, B.FLOOR, kR);
    else at(ctx, B.STANCE_X, B.FLOOR, () => A.drawRunner(ctx, A.poseOf('stance', t), 0, 0, t));
    return;
  }
  const p = run.p, x = run.phase === 'intro' ? p.ix : run.x + B.playerX(run.vw);
  const alpha = p.inv > 0 && run.phase === 'run' && Math.floor(t * 16) % 2 ? 0.45 : 1;
  const stride = s.stride || 0;
  if (run.phase === 'intro') {
    const u = run.pt / 0.62;
    if (sp) SP.draw(ctx, 'runner', pack, SP.frameAt('runner', pack, run.pt, {fps: 18, loop: true}), x, B.FLOOR, kR);
    else at(ctx, x, B.FLOOR, () => A.drawRunner(ctx, A.poseOf(u > 0.55 ? 'charge' : 'run', t, run.pt * 22), 0, 0, t));
    return;
  }
  if (run.phase === 'down' || run.phase === 'over') {
    const rot = p.ang;
    if (sp) {
      SP.draw(ctx, 'runner', 'stance', 0, x, p.y, kR, {rot, pivot: RUN_H * 0.35});
      if (s.tackler) at(ctx, x, p.y, () => { ctx.save(); ctx.translate(-10, -14); ctx.rotate(rot * 0.8); A.drawDefender(ctx, 0, 0, 0, String(run.by)); ctx.restore(); });
    } else {
      at(ctx, x, p.y, () => {
        A.drawRunner(ctx, A.poseOf('tumble', t), 0, 0, t, {rot});
        if (s.tackler) { ctx.save(); ctx.translate(-10, -14); ctx.rotate(rot * 0.8); A.drawDefender(ctx, 0, 0, 0, String(run.by)); ctx.restore(); }
      });
    }
    return;
  }
  const v = run.veh;
  if (v) {
    if (SP.ready(v.kind) && sp) {
      const [a, i] = rideFrame(v.kind, p, t);
      SP.draw(ctx, v.kind, a, i, x, p.y, rideScale(v.kind, a), {alpha});
    } else {
      at(ctx, x, p.y, () => A[FALLBACK_RIDE[v.kind]](ctx, 0, 0, t, A.poseOf(FALLBACK_POSE[v.kind], t), p.thrust || run.x));
    }
    return;
  }
  if (sp) {
    // the runner's moves: run (with the pack), the takeoff, the flight loop, falling (the landing's first frames, the
    // flame low), the landing (its last frames), and back to the run
    let a, i;
    if (p.ground) {
      if (p.land > 0) { a = SP.anim('runner', 'landpack').length ? 'landpack' : 'land'; const n = SP.anim('runner', a).length; i = Math.min(n - 1, n - 3 + Math.floor((1 - p.land / 0.24) * 3)); } // (landpack: the last frame keeps the jetpack on)
      else { a = pack; i = SP.frameAt('runner', pack, stride / (Math.PI * 2) * 8, {fps: 1, loop: true}); } // (8 frames a stride)
    } else if (p.thrust) {
      if (p.air < 0.24) { a = 'takeoff'; const n = SP.anim('runner', 'takeoff').length; i = Math.min(n - 1, 2 + Math.floor(p.air / 0.24 * (n - 2))); }
      else { a = 'fly'; i = SP.frameAt('runner', 'fly', t, {fps: 14, loop: true}); }
    } else { a = 'land'; i = Math.min(2, Math.floor(t * 8) % 3); }
    SP.draw(ctx, 'runner', a, i, x, p.y, kR, {alpha, rot: p.ground ? 0 : Math.max(-0.18, Math.min(0.18, p.vy / 2400)), pivot: RUN_H * 0.5});
    return;
  }
  let pose;
  if (p.ground) pose = p.land > 0 ? A.poseOf('land', t, p.land / 0.24) : A.poseOf('run', t, stride);
  else pose = p.thrust ? A.poseOf('fly', t) : A.poseOf('fall', t);
  at(ctx, x, p.y, () => A.drawRunner(ctx, pose, 0, 0, t, {alpha, rot: p.ground ? 0 : Math.max(-0.25, Math.min(0.25, p.vy / 1800))}));
}

// ============================================================================ Input
function bind(s) {
  const st = s.root.querySelector('[data-bb-stage]');
  const down = e => {
    if (s.mode !== 'play') return;
    if (e.target.closest('button')) return;
    e.preventDefault();
    s.ptrs.add(e.pointerId); s.held = true;
    try { st.setPointerCapture(e.pointerId); } catch (_) {}
  };
  // (every finger counts: lifting a second one never cuts the jets while the first stays down)
  const up = e => { s.ptrs.delete(e.pointerId); s.held = s.ptrs.size > 0; };
  st.addEventListener('pointerdown', s.onDown = down);
  st.addEventListener('pointerup', s.onUp = up);
  st.addEventListener('pointercancel', up);
  st.addEventListener('lostpointercapture', up);
  st.addEventListener('contextmenu', s.onCtx = e => e.preventDefault());
  const HOLD = ['Space', 'ArrowUp', 'KeyW'];
  s.onKey = e => {
    if (!s.ctx.visible) return;
    if (e.type === 'keydown' && e.code === 'Escape' && s.mode === 'play') { pause(s); e.preventDefault(); return; }
    if (!HOLD.includes(e.code)) return;
    if (s.mode !== 'play') {
      // off play, a key held from the run, and any auto-repeat, is swallowed: it never presses Resume or Run it back
      if (e.type === 'keyup') { if (s.swallow.delete(e.code)) e.preventDefault(); }
      else if (e.repeat || s.swallow.has(e.code)) e.preventDefault();
      return;
    }
    if (e.target && e.target.closest && e.target.closest('button') && e.code === 'Space') e.target.blur();
    e.preventDefault();
    if (e.type === 'keydown') s.keys.add(e.code); else { s.keys.delete(e.code); s.swallow.delete(e.code); }
  };
  window.addEventListener('keydown', s.onKey);
  window.addEventListener('keyup', s.onKey);
  s.onBlur = () => { s.held = false; s.keys.clear(); s.ptrs.clear(); pause(s); };
  window.addEventListener('blur', s.onBlur);
  s.onVis = () => { if (document.hidden) s.onBlur(); };
  document.addEventListener('visibilitychange', s.onVis);
  s.root.addEventListener('pointerdown', s.onAny = e => { s.touch = e.pointerType === 'touch'; }, true);
  s.root.addEventListener('click', s.onClick = e => {
    if (e.target.closest('[data-bb-play]')) { buzz(s, 'light'); start(s); return; }
    if (e.target.closest('[data-bb-pause]')) { pause(s); return; }
    if (e.target.closest('[data-bb-resume]')) { s.last = 0; setMode(s, 'play'); return; }
    if (e.target.closest('[data-bb-quit]')) { s.run.phase = 'over'; finish(s); }
  });
}

export default {
  id: 'blitz',
  chrome: 'none',
  title: 'Blitz Breakout',

  render() {
    return `<div class="bb" data-bb data-mode="title">`
      + `<div class="bb-stage" data-bb-stage><canvas class="bb-cv" aria-label="Blitz Breakout" role="img"></canvas></div>`
      + `<div class="bb-hud">`
      + `<button type="button" class="bb-icon" data-bb-back data-back aria-label="Back">${ui.icon('chevron-left')}</button>`
      + `<div class="bb-score" aria-live="off"><b data-bb-yd>0</b><small>YDS</small><span class="bb-best" data-bb-best></span></div>`
      + `<div class="bb-coins"><i class="bb-coin" aria-hidden="true"></i><b data-bb-coins>0</b></div>`
      + `<button type="button" class="bb-icon" data-bb-pause hidden aria-label="Pause">${ui.icon('pause-fill')}</button>`
      + `</div>`
      + `<div class="bb-banner" data-bb-banner aria-hidden="true"></div>`
      + `<div class="bb-hint" data-bb-hint aria-hidden="true"><span>HOLD TO FLY</span></div>`
      + `<div class="bb-cardw" data-bb-card hidden></div>`
      + `</div>`;
  },

  mount(el, ctx) {
    const root = el.querySelector('[data-bb]');
    const s = {ctx, el: root, root, cv: root.querySelector('canvas'), run: null, fx: [], mode: 'title', held: false, keys: new Set(), ptrs: new Set(), swallow: new Set(),
      shake: 0, flash: 0, clock: 0, last: 0, zoneShown: 0, dead: false};
    s.g = s.cv.getContext('2d');
    ST.set(ctx, s);
    document.documentElement.classList.add('is-blitz');
    SC.loadAll(); // (the locker room first, for the title; the rest after it, in the order they come)
    SP.loadAll(); // (Evan's sprites: the runner and the rides)
    size(s);
    s.ro = new ResizeObserver(() => size(s));
    s.ro.observe(root);
    bind(s);
    setMode(s, 'title');
    s.raf = requestAnimationFrame(t => frame(s, t));
  },

  // (app.js refreshes a visible screen on 'data' and 'me'; without this it would rebuild the view and throw the run away)
  update(ctx) {
    const s = ST.get(ctx);
    if (!s || s.dead) return;
    if (s.mode === 'title') setMode(s, 'title'); // (the title card's best, coins and runs are the profile's)
    else hud(s, true);
  },

  onShow(ctx) {
    const s = ST.get(ctx);
    document.documentElement.classList.add('is-blitz');
    if (s && !s.raf && !s.dead) { s.last = 0; s.raf = requestAnimationFrame(t => frame(s, t)); }
  },

  onHide(ctx) {
    const s = ST.get(ctx);
    document.documentElement.classList.remove('is-blitz');
    if (!s) return;
    pause(s);
    cancelAnimationFrame(s.raf); s.raf = 0;
  },

  unmount(el, ctx) {
    const s = ST.get(ctx);
    document.documentElement.classList.remove('is-blitz');
    if (!s) return;
    s.dead = true;
    cancelAnimationFrame(s.raf);
    clearTimeout(s.bannerT);
    s.ro && s.ro.disconnect();
    window.removeEventListener('keydown', s.onKey); window.removeEventListener('keyup', s.onKey);
    window.removeEventListener('blur', s.onBlur);
    document.removeEventListener('visibilitychange', s.onVis);
    ST.delete(ctx);
  }
};

export const __dev = {states: ST};
