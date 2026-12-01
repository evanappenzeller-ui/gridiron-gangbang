// Blitz Breakout (views/blitz.js, core/blitz.js, views/blitz-art.js; Dec 1 2026). In a real browser, Firebase off,
// nothing off-site:
//   its case is on the Home shelf (BETA) for a member, an app user, a guest and an unselected phone, and opens the game;
//   up close it has Evan's cover, back cover and disc (cut from his picture) and our own booklet, every picture loaded;
//   the title waits (no run, the tab bar hidden); Break out charges him through the wall (bricks fly) into the run;
//   holding fires the jetpack (he rises, flame and smoke), letting go drops him (fall), and he lands (the land pose);
//   coins count; every place (Evan's panoramas) draws in order and is announced; each crate's ride (the buggy hops, the eagle
//   climbs while held, the truck is faster and hops) takes one hit and he
//   flies on; a flaming football's warning follows him, locks, then the ball comes in on fire and bursts on him; the
//   first-down line warns, then fires; a hit ends the run with the card (Torched by a flaming football, yards, coins,
//   NEW BEST) and banks the best, the coins and the day's best for that profile only;
//   the leaderboard (on a stand-in board): Today and the Season from the title and the card, everyone on it (a member,
//   an app user, a guest; a row that's no one's hidden), the run posted once under Mason's own profile key (not again for
//   a worse run; a phone whose row the board hides posts once, not after every snapshot), a guest who renames moves their
//   runs to the new name (one row, the old one cleared off their doc), his
//   place by the button, Escape and Back, a turned phone's board (the portrait lock) with room for its list; sound: the audio starts with Break out, every effect plays,
//   the speaker turns it off and on (kept on the phone), a pause suspends it;
//   Escape and hiding the page pause; a refresh keeps a paused run; no stuck keys or fingers; lasers always fit;
//   a held finger never selects text (nothing selectable, the stage's touches cancelled, a long press flies him);
//   Run it back starts over; the layout holds at 320 x 568 and in landscape (the title card clears him; Pause and the
//   speaker stay on screen on a long run, no number cut through); no errors.
// Usage: node tools/blitz/check-blitz.cjs [--shots=<directory>]
const fs = require('node:fs'), path = require('node:path'), http = require('node:http'), assert = require('node:assert/strict');
const root = path.resolve(__dirname, '../..');
const shots = (process.argv.find(a => a.startsWith('--shots=')) || '').slice(8);
const mime = {'.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.mp4': 'video/mp4'};
function server() {
  const s = http.createServer((q, r) => {
    const u = new URL(q.url, 'http://x');
    let f;
    try { f = path.resolve(root, '.' + decodeURIComponent(u.pathname === '/' ? '/index.html' : u.pathname)); } catch (_) { r.writeHead(400).end(); return; }
    if (!f.startsWith(root + path.sep)) { r.writeHead(403).end(); return; }
    fs.readFile(f, (e, b) => {
      if (e) { r.writeHead(404).end(); return; }
      if (f.endsWith('index.html')) b = Buffer.from(b.toString().replace(/(<script id="firebase-config"[^>]*>)[\s\S]*?(<\/script>)/, '$1{}$2'));
      r.writeHead(200, {'Content-Type': mime[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store'});
      r.end(b);
    });
  });
  return new Promise(res => s.listen(0, '127.0.0.1', () => res(s)));
}
// the game's state from the page (the view's __dev)
const S = `(async () => { const m = await import('/js/views/blitz.js'); return [...m.__dev.states.values()][0]; })()`;
const real = e => !/ERR_FAILED|net::/.test(e); // (off-site requests are blocked here on purpose)

(async () => {
  const srv = await server(), url = `http://127.0.0.1:${srv.address().port}`;
  const {chromium} = require('playwright');
  const b = await chromium.launch();
  if (shots) fs.mkdirSync(shots, {recursive: true});
  const shot = async (p, n) => { if (shots) await p.screenshot({path: path.join(shots, n + '.png')}); };
  async function phone(me, {w = 390, h = 844, guest} = {}) {
    const c = await b.newContext({viewport: {width: w, height: h}, serviceWorkers: 'block', hasTouch: true, isMobile: w < 700 && h > w});
    await c.route('https://**/*', r => r.abort());
    await c.addInitScript(([me, guest]) => {
      if (me) localStorage.setItem('gg-me', me);
      if (guest) localStorage.setItem('gg-guest', guest);
      localStorage.setItem('gg-welcome', '1'); localStorage.setItem('gg-release-3.0:' + (me || 'visitor'), '1');
    }, [me, guest]);
    const p = await c.newPage(), errors = [];
    p.on('pageerror', e => errors.push(e.message));
    p.on('console', m => { if (m.type() === 'error' && real(m.text())) errors.push(m.text()); });
    return {c, p, errors};
  }
  const boot = async (p, hash) => { await p.goto(url + '/' + hash); await p.waitForFunction(() => window.__ggBooted, null, {timeout: 30000}); };
  const st = (p, f, arg) => p.evaluate(`(async () => { const s = await ${S}; return (${f})(s, ${JSON.stringify(arg)}); })()`);
  // (waitForFunction needs a plain value, not a promise: the game's state through a hook put on the page once it's up)
  const hook = p => p.evaluate(async () => { const m = await import('/js/views/blitz.js'); window.__bbS = () => [...m.__dev.states.values()][0]; });
  const until = (p, body, timeout = 4000) => p.waitForFunction(`(() => { const s = window.__bbS && window.__bbS(); return !!s && !!(${body}); })()`, null, {timeout, polling: 16});
  // (the board as the app leaves it with Firebase off here: waited for with a plain value, since waitForFunction takes a
  // promise for true at once; a stand-in put in before it's off would be undone)
  const lbOff = async p => {
    await p.evaluate(async () => { window.__lb = (await import('/js/core/daily.js')).LB; });
    await p.waitForFunction(() => window.__lb.off === true, null, {timeout: 15000, polling: 100});
  };
  // A stand-in board (Firebase is off here): Evan (today 900, yesterday 2,500), an app user, a guest, a row that's no
  // one's, and `more` made-up guests; posts land on uid's doc (extra: more docs).
  const standIn = (p, uid, more = 0, extra = []) => p.evaluate(async ([uid, more, extra]) => {
    const daily = await import('/js/core/daily.js'), B = await import('/js/core/blitz.js'), n = B.dayNumber(), t = Date.now() - 36e5;
    const hex = w => Array.from(w).map(c => c.codePointAt(0).toString(16)).join('_');
    window.__posts = [];
    Object.assign(daily.LB, {ready: true, synced: true, off: false, err: null, uid});
    daily.LB.all = daily.LB.raw = [
      {id: 'doc-evan', nick: 'Evan', bb1: {m_evan: {[n]: {y: 900, c: 41, t}, [n - 1]: {y: 2500, c: 90, t: t - 864e5}}}},
      {id: 'doc-rs', nick: 'Ryan S', bb1: {'u_ryan-stewart': {[n]: {y: 450, c: 12, t}}}},
      {id: 'doc-zed', nick: 'Zed', g: true, bb1: {['g_' + hex('zed')]: {[n]: {y: 300, c: 5, t}}}},
      {id: 'doc-x', nick: 'Nobody', bb1: {m_nobody: {[n]: {y: 99999, c: 0, t}}, visitor: {[n]: {y: 88888, c: 0, t}}}},
      ...Array.from({length: more}, (_, i) => ({id: 'doc-g' + i, nick: 'Guest ' + i, g: true, bb1: {['g_' + hex('guest ' + i)]: {[n]: {y: 50 + i, c: 1, t}}}})),
      ...extra.map(d => JSON.parse(JSON.stringify(d).split('@N').join(String(n))))
    ];
    // a post lands on the phone's own doc (deep, as Firestore's merge), and the board says so
    daily.LB.merge = async body => {
      window.__posts.push(JSON.parse(JSON.stringify(body)));
      let mine = daily.LB.raw.find(d => d.id === uid);
      if (!mine) { mine = {id: uid}; daily.LB.raw.push(mine); }
      const deep = (a, b) => { for (const k of Object.keys(b)) { if (b[k] && typeof b[k] === 'object') deep(a[k] = a[k] && typeof a[k] === 'object' ? a[k] : {}, b[k]); else a[k] = b[k]; } };
      deep(mine, body);
      daily.__dev.emit('lb', {why: 'snapshot'});
    };
    daily.__dev.emit('lb', {why: 'snapshot'});
  }, [uid, more, extra]);
  try {
    // ---- the case, for everyone
    for (const me of ['evan', 'mason', 'ryan-dow', null]) {
      const {c, p, errors} = await phone(me);
      await boot(p, '#/puzzles');
      await p.waitForSelector('.gm-slot:not([data-gm-clone])[data-gm-slot="blitz"] .gm-case', {state: 'attached', timeout: 20000});
      const label = await p.$eval('.gm-slot:not([data-gm-clone])[data-gm-slot="blitz"] .gm-case', el => el.getAttribute('aria-label'));
      assert.match(label, /Blitz Breakout \(beta\)\. Open the case to play/, `${me}: its label (${label})`);
      const src = await p.$eval('.gm-slot:not([data-gm-clone])[data-gm-slot="blitz"] .gm-img', el => el.getAttribute('src'));
      assert.equal(src, 'img/games/blitz-cover-v2.webp');
      assert.deepEqual(errors, [], `${me}: no errors`);
      await c.close();
    }

    // ---- the case up close: Evan's cover, his back cover, his disc, and our own booklet, every picture loaded
    for (const me of ['evan', 'mason']) {
      const {c, p, errors} = await phone(me);
      await c.addInitScript(() => sessionStorage.setItem('gg-shelf', 'blitz'));
      await boot(p, '#/puzzles');
      await p.waitForSelector('.gm-slot.is-cur[data-gm-slot="blitz"] .gm-case', {timeout: 20000});
      await p.waitForTimeout(800);
      await shot(p, `00-${me}-shelf`);
      await p.click('.gm-slot.is-cur .gm-case');
      await p.waitForSelector('.gm-z-bk img', {state: 'attached', timeout: 8000});
      await p.waitForTimeout(1600);
      const pics = async () => p.evaluate(() => [...document.querySelectorAll('.gm-z-stage img')].map(i => ({src: i.getAttribute('src'), ok: i.complete && i.naturalWidth > 0})));
      await p.waitForFunction(() => [...document.querySelectorAll('.gm-z-stage img')].every(i => i.complete && i.naturalWidth > 0), null, {timeout: 8000}).catch(() => {});
      const open = await pics();
      for (const want of ['img/games/blitz-cover-v2.webp', 'img/games/blitz-book-v3.webp', 'img/games/blitz-disc-v2.webp', 'img/games/blitz-back-v1.webp']) {
        const hit = open.find(x => x.src === want);
        assert.ok(hit && hit.ok, `${me}: ${want} is on the case and loads (${JSON.stringify(open)})`);
      }
      assert.ok(!open.some(x => /blitz-(cover|disc)-v1|blitz-book-v[12]/.test(x.src)), `${me}: no older pictures left on the case`);
      await shot(p, `00-${me}-open`);
      await p.click('[data-gm-zturn]');
      await p.waitForTimeout(1400);
      await shot(p, `00-${me}-back`);
      assert.deepEqual(errors, [], `${me}: no errors with the case open`);
      await c.close();
    }

    // ---- a game, start to finish (Mason)
    const {c, p, errors} = await phone('mason');
    // (Dec 3 2026, the game's third day, so the season has an earlier day than today; the clock runs on from there)
    await c.clock.install({time: new Date(2026, 11, 3, 12)}); await c.clock.resume();
    await boot(p, '#/puzzles');
    await p.evaluate(() => { location.hash = '#/puzzles/blitz'; });
    await p.waitForSelector('.v-blitz .bb-title-card', {timeout: 20000});
    await p.waitForTimeout(600);
    await hook(p);
    assert.equal(await p.evaluate(() => getComputedStyle(document.getElementById('tabbar')).visibility), 'hidden', 'no tab bar over the game');
    assert.equal(await st(p, s => s.run), null, 'the title waits');
    // a stand-in board (Firebase is off here)
    await lbOff(p);
    await standIn(p, 'doc-mason');
    await p.waitForFunction(() => /Leader: Evan 900/.test(document.querySelector('[data-bb-place]').textContent), null, {timeout: 4000});
    await shot(p, '01-title');
    // the leaderboard from the title: Today, then the Season; Escape and Back
    await p.click('[data-bb-board]');
    await p.waitForSelector('.bb-board-card .bb-r');
    const today = await p.$$eval('.bb-board-card .bb-r', els => els.map(e => e.getAttribute('aria-label')));
    assert.deepEqual(today, ['1st, Evan: 900 yards. 41 coins', '2nd, Ryan S: 450 yards. 12 coins', '3rd, Zed, guest: 300 yards. 5 coins'], `today's board: everyone, no one's row hidden (${JSON.stringify(today)})`);
    await p.waitForFunction(() => document.activeElement && document.activeElement.dataset.bbTab === 'today', null, {timeout: 2000}); // (the board opens on Today, focused)
    await shot(p, '01-board-today');
    await p.keyboard.press('ArrowRight');
    const season = await p.$$eval('.bb-board-card .bb-r', els => els.map(e => e.getAttribute('aria-label')));
    const n = await p.evaluate(async () => (await import('/js/core/blitz.js')).dayNumber());
    assert.equal(n, 3, 'the clock is on Dec 3');
    assert.match(season[0], /^1st, Evan: 2,500 yards\. 2 days played$/, `the season's best first (${JSON.stringify(season)})`);
    assert.equal(await p.$eval('[data-bb-tab="season"]', el => el.getAttribute('aria-selected')), 'true', 'the arrow keys switch tabs');
    assert.ok(season.length === 3 && season.includes('3rd, Zed, guest: 300 yards. 1 day played'), `the season: three people (${JSON.stringify(season)})`);
    assert.equal(await p.$eval('[data-bb-rows]', el => el.getAttribute('tabindex')), '0', 'the list can take the keyboard (to scroll it)');
    await shot(p, '01-board-season');
    await p.keyboard.press('Escape');
    await p.waitForSelector('.bb-title-card');
    await p.waitForFunction(() => document.activeElement && document.activeElement.matches('[data-bb-board]'), null, {timeout: 2000});
    await p.click('[data-bb-board]'); await p.waitForSelector('.bb-board-card');
    assert.equal(await p.$eval('[data-bb-tab="season"]', el => el.getAttribute('aria-selected')), 'true', 'the tab is kept');
    await p.click('[data-bb-board-done]'); await p.waitForSelector('.bb-title-card');
    assert.equal(await p.evaluate(() => window.__posts.length), 0, 'nothing posted before a run');
    await p.click('[data-bb-play]');
    await p.waitForTimeout(260);
    assert.equal(await st(p, s => s.run.phase), 'intro', 'he charges the wall');
    // the sound: started by Break out, every effect plays
    const snd = await st(p, s => { for (const n of ['coin', 'smash', 'zap', 'lineWarn', 'beam', 'ballWarn', 'whoosh', 'burst', 'hit', 'thud', 'crash', 'mount', 'hop', 'zone', 'over']) s.snd.play(n, {best: true, k: 0.5}); s.snd.engine('jet', true, 200); s.snd.engine('motor', false, 300); return s.snd.__dev().state; });
    assert.equal(snd, 'running', 'the audio is running after Break out');
    await shot(p, '02-charge');
    await until(p, "s.run && s.run.phase === 'run'", 3000);
    await p.waitForTimeout(160);
    assert.ok(await st(p, s => s.wallGone && s.fx.some(f => f.k === 'brick')), 'the wall gives: bricks fly');
    await shot(p, '03-smash');
    // make him safe for the tour: nothing ahead, no clocks
    await st(p, s => { s.run.p.inv = 1e9; s.run.defT = 1e9; s.run.nextTok = 1e12; s.run.nextAt = 1e12; s.run.ents = []; });
    // hold: up, the fly pose
    await p.mouse.move(200, 600);
    const y0 = await st(p, s => s.run.p.y);
    await p.mouse.down(); await p.waitForTimeout(450);
    const fly = await st(p, s => ({y: s.run.p.y, thrust: s.run.p.thrust, exhaust: s.fx.filter(f => f.k === 'flame' || f.k === 'smoke').length, drops: s.fx.filter(f => f.k === 'drop').length}));
    assert.ok(fly.y < y0 - 40 && fly.thrust && fly.exhaust > 3 && !fly.drops, `holding fires the jetpack and he rises (${JSON.stringify(fly)}, from ${y0})`);
    // in the air he holds the jetpack's control arm (hover), never the sheet's running flight loop; the exhaust leaves its nozzle
    const pose = await st(p, s => ({pose: s.pose, sheet: (() => { const i = [...document.images].find(im => /runner-v\d/.test(im.src)); return i ? i.src.match(/runner-v\d/)[0] : ''; })()}));
    assert.equal(pose.pose, 'hover', `flying, he's on the hover frame (${JSON.stringify(pose)})`);
    await shot(p, '04-fly');
    await p.evaluate(() => { window.__bbHit = true; }); await p.waitForTimeout(60); await shot(p, '04-fly-hit'); await p.evaluate(() => { window.__bbHit = false; });
    await p.mouse.up(); await p.waitForTimeout(120);
    assert.equal(await st(p, s => s.run.p.thrust), false, 'letting go: he falls');
    assert.equal(await st(p, s => s.pose), 'glide', 'falling, he still holds the control arm, the jets off (glide)');
    await shot(p, '05-fall');
    await until(p, 's.run.p.ground && s.run.p.land > 0', 3000);
    await shot(p, '06-land');
    // keyboard holds too
    await p.keyboard.down('Space'); await p.waitForTimeout(300);
    assert.ok(await st(p, s => s.run.p.thrust), 'Space fires the jets');
    await p.keyboard.up('Space');
    // a finger held still is a hold to fly, never a long press that selects text (Evan: "The screen keeps trying to select
    // something to copy and paste when im playing"): nothing on the page can be selected, the stage's touches are the
    // game's (cancelled, so iOS starts no selection), a selection can't start, and a long press flies him with none made
    const sel = await p.evaluate(() => {
      const stage = document.querySelector('[data-bb-stage]'), t = new Touch({identifier: 7, target: stage, clientX: 200, clientY: 500});
      const touch = stage.dispatchEvent(new TouchEvent('touchstart', {cancelable: true, bubbles: true, touches: [t], targetTouches: [t], changedTouches: [t]}));
      stage.dispatchEvent(new TouchEvent('touchend', {cancelable: true, bubbles: true, touches: [], targetTouches: [], changedTouches: [t]}));
      const hud = document.querySelector('[data-bb-yd]').firstChild;
      const select = hud.dispatchEvent(new Event('selectstart', {bubbles: true, cancelable: true}));
      const us = el => getComputedStyle(el).userSelect || getComputedStyle(el).webkitUserSelect;
      return {touchAllowed: touch, selectAllowed: select, html: us(document.documentElement), body: us(document.body), score: us(document.querySelector('.bb-score b'))};
    });
    assert.ok(!sel.touchAllowed && !sel.selectAllowed && sel.html === 'none' && sel.body === 'none' && sel.score === 'none', `no selecting while playing (${JSON.stringify(sel)})`);
    const cdp = await c.newCDPSession(p);
    await cdp.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: [{x: 200, y: 520}]});
    await p.waitForTimeout(1200);
    const held = await st(p, s => ({thrust: s.run.p.thrust, sel: String(window.getSelection())}));
    await cdp.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []});
    await p.waitForTimeout(150);
    assert.ok(held.thrust && held.sel === '' && await st(p, s => !s.held), `a long press flies him and selects nothing (${JSON.stringify(held)})`);
    await st(p, s => { s.touch = false; }); // (the rest is played with the mouse: no buzzing, which this browser blocks for a press it doesn't count as a tap)
    // coins
    const c0 = await st(p, s => s.run.coins);
    await st(p, s => { const x = s.run.x + 48 + 40; for (let y = 30; y < 372; y += 12) s.run.ents.push({k: 'coin', x, y}); });
    await p.waitForTimeout(800);
    assert.ok(await st(p, s => s.run.coins) >= c0 + 2, 'coins count');
    assert.match(await p.$eval('[data-bb-coins]', el => el.textContent), /^\d+$/);

    // every place, in order, each from its own panorama; and a join between two
    const go = (n, off) => p.evaluate(async ([n, off]) => {
      const B = await import('/js/core/blitz.js'), s = window.__bbS();
      let z = B.zoneAt(0); while (z.n < n) z = B.zoneAt(z.start + z.len);
      const x = z.start + off; s.run.ents = []; s.run.x = x; s.run.dist = x; s.run.p.y = 372; s.run.p.vy = 0;
      return z.sc;
    }, [n, off]);
    await p.evaluate(async () => (await import('/js/views/blitz-scenes.js')).loadAll());
    const loaded = await p.evaluate(async () => { const SC = await import('/js/views/blitz-scenes.js'), B = await import('/js/core/blitz.js'); return B.SCENES.map((sc, i) => sc.id + ':' + SC.ready(i)); });
    assert.ok(loaded.every(x => /:true$/.test(x)), `every panorama loads (${loaded})`);
    const ids = await p.evaluate(async () => (await import('/js/core/blitz.js')).SCENES.map(s => s.id));
    for (let n = 0; n < 8; n++) {
      const sc = await go(n, 420);
      assert.equal(sc, n === 0 ? 0 : 1 + (n - 1) % 6, `place ${n} is scene ${sc}`);
      await p.waitForTimeout(900);
      assert.equal(await st(p, s => s.zoneShown), sc, `place ${n}: ${ids[sc]} shows and is announced`);
      if (n < 7) await shot(p, `07-scene-${n}-${ids[sc]}`);
    }
    // a join: the stadium giving way to the sports bar, mid-screen
    await go(3, -60); await p.waitForTimeout(150); await shot(p, '07-join-stadium-bar');
    // and the mirrored second copy of a place
    await p.evaluate(async () => { const B = await import('/js/core/blitz.js'), s = window.__bbS(); const z = B.zoneAt(0); const x = z.start + B.sceneWidth(B.SCENES[0]) - 120; s.run.x = x; s.run.dist = x; });
    await p.waitForTimeout(150); await shot(p, '07-mirror-join-locker');
    // hazards and coins over the brightest place (the stadium's sunset): readable
    for (const [n, name] of [[2, 'stadium'], [6, 'beach']]) {
      await go(n, 300);
      await st(p, s => { const B = s.run, x = B.x + B.vw * 0.55; B.p.inv = 1e9;
        B.ents.push({k: 'zap', x, y: 150, len: 120, ang: Math.PI / 4, spin: 0, t0: B.t});
        for (let i = 0; i < 8; i++) B.ents.push({k: 'coin', x: B.x + 70 + i * 18, y: 90});
        B.ents.push({k: 'laser', y: 250, t0: B.t - 1.7, warn: 1.55, on: 3});
        B.ents.push({k: 'ball', y: 320, t0: B.t, warn: 9, lock: 0.3, fx: 0, state: 'wait'});
        B.ents.push({k: 'ball', y: 200, t0: B.t - 2, warn: 1.35, lock: 0.3, fx: B.x + B.vw * 0.75, state: 'fly'}); });
      await p.waitForTimeout(250);
      await shot(p, `07-hazards-over-${name}`);
    }
    await go(0, 200);
    await st(p, s => { s.run.ents = []; });
    await p.waitForTimeout(400);

    // each ride takes one hit and he flies on
    for (const kind of ['buggy', 'eagle', 'truck']) {
      await st(p, (s, kind) => { s.run.p.inv = 0; s.run.p.y = 372; s.run.p.vy = 0; s.run.ents = s.run.ents.filter(e => e.k === 'coin'); s.run.ents.push({k: 'tok', x: s.run.x + 48 + 40, y: s.run.p.y - 20, kind, b: 0}); }, kind);
      await until(p, `s.run.veh && s.run.veh.kind === ${JSON.stringify(kind)}`);
      await p.waitForTimeout(kind === 'buggy' ? 200 : 500);
      if (kind === 'buggy') { await p.mouse.down(); await p.waitForTimeout(120); assert.ok(await st(p, s => !s.run.p.ground), 'the buggy hops'); await p.mouse.up(); }
      if (kind === 'eagle') { const y0 = await st(p, s => s.run.p.y); await p.mouse.down(); await p.waitForTimeout(500); assert.ok(await st(p, s => s.run.p.y) < y0 - 30, 'the eagle climbs while held'); }
      if (kind === 'truck') { assert.ok(await p.evaluate(async () => { const B = await import('/js/core/blitz.js'), s = window.__bbS(); return s.run.speed > 1.25 * B.speedAt(s.run.dist); }), 'the truck is faster'); await p.mouse.down(); await p.waitForTimeout(120); assert.ok(await st(p, s => !s.run.p.ground), 'the truck hops'); }
      await shot(p, `08-ride-${kind}`);
      await p.evaluate(() => { window.__bbHit = true; }); await p.waitForTimeout(60); await shot(p, `08-ride-${kind}-hit`); await p.evaluate(() => { window.__bbHit = false; });
      await p.mouse.up();
      await st(p, s => { const B = s.run, x = B.x + 48; B.ents.push({k: 'zap', x: x + 26, y: B.p.y - 40, len: 160, ang: Math.PI / 2, spin: 0, t0: B.t}); });
      await until(p, '!s.run.veh');
      const after = await st(p, s => ({phase: s.run.phase, inv: s.run.p.inv, debris: s.fx.filter(f => f.k === 'debris').length}));
      assert.ok(after.phase === 'run' && after.inv > 0 && after.debris > 5, `${kind}: wrecked, he flies on (${JSON.stringify(after)})`);
      await p.waitForTimeout(120);
      await shot(p, `09-crash-${kind}`);
      await st(p, s => { s.run.ents = []; s.run.p.inv = 1e9; });
      await p.waitForTimeout(400);
    }

    // the first-down line: a warning, then the beam
    await st(p, s => { s.run.p.inv = 1e9; s.run.ents = []; s.run.ents.push({k: 'laser', y: 200, t0: s.run.t, warn: 1.55, on: 0.95}); });
    await p.waitForTimeout(700); await shot(p, '10-line-warning');
    await p.waitForTimeout(1100); await shot(p, '11-line-on');
    await p.waitForTimeout(1000);
    // a flaming football: the warning follows him, locks, then the ball comes in on fire
    await st(p, s => { s.run.ents = []; s.run.ents.push({k: 'ball', y: 100, t0: s.run.t, warn: 1.35, lock: 0.3, fx: 0, state: 'wait'}); });
    await p.waitForTimeout(900);
    const w = await st(p, s => ({y: s.run.ents[0].y, py: s.run.p.y, state: s.run.ents[0].state}));
    assert.ok(w.state === 'warn' && Math.abs(w.y - (w.py - 32)) < 40, `the warning follows him down to the floor (${JSON.stringify(w)})`);
    await shot(p, '12-football-warning');
    await until(p, "s.run.ents.some(e => e.k === 'ball' && e.state === 'fly' && e.fx < s.run.x + s.vw * 0.7)");
    await until(p, "s.fx.some(f => f.k === 'spark') && s.fx.some(f => f.k === 'smoke')", 1500); // (it trails embers and smoke)
    await shot(p, '13-football-flying');
    // one that misses (over his head) goes by; one at him hits
    await st(p, s => { s.run.p.inv = 0; s.run.p.y = 372; s.run.p.vy = 0; s.run.ents = [{k: 'ball', y: 372 - 80, t0: s.run.t - 3, warn: 1.35, lock: 0.3, fx: s.run.x + 48 + 30, state: 'fly'}]; });
    await p.waitForTimeout(400);
    assert.equal(await st(p, s => s.run.phase), 'run', 'a football over his head misses');
    await st(p, s => { s.run.p.inv = 0; s.run.ents = [{k: 'ball', y: s.run.p.y - 32, t0: s.run.t - 3, warn: 1.35, lock: 0.3, fx: s.run.x + 48 + 60, state: 'fly'}]; });
    await until(p, "s.run.phase === 'down'", 3000);
    const torched = await st(p, s => ({why: s.run.why, flames: s.fx.filter(f => f.k === 'flame').length, scorch: s.scorch}));
    assert.ok(torched.why === 'fire' && torched.flames > 5 && torched.scorch > 0, `it bursts on him (${JSON.stringify(torched)})`);
    await p.waitForTimeout(250); await shot(p, '14-torched');
    await p.waitForSelector('.bb-over-card', {timeout: 8000});
    const card = await p.$eval('.bb-over-card', el => el.textContent);
    assert.match(card, /Torched by a flaming football/); assert.match(card, /NEW BEST/);
    const rec = await p.evaluate(() => JSON.parse(localStorage.getItem('gg-blitz:m_mason:v1')));
    assert.ok(rec.best > 0 && rec.runs === 1 && rec.coins >= 2, `banked for Mason (${JSON.stringify(rec)})`);
    assert.equal(await p.evaluate(() => localStorage.getItem('gg-blitz:m_evan:v1')), null, "nothing on Evan's record");
    // posted once, under his own profile key, with the day's best; his place by the Leaderboard button
    await p.waitForFunction(() => window.__posts.length === 1, null, {timeout: 4000});
    const post = await p.evaluate(async () => ({body: window.__posts[0], n: (await import('/js/core/blitz.js')).dayNumber()}));
    const day = rec.days[post.n];
    assert.ok(day && day.y === rec.best && day.r === 1, `the day's best is kept (${JSON.stringify(rec.days)})`);
    assert.deepEqual(Object.keys(post.body.bb1), ['m_mason'], `posted under Mason's key (${JSON.stringify(post.body)})`);
    assert.deepEqual(post.body.bb1.m_mason[post.n], {y: day.y, c: day.c, t: day.t}, 'the post is the day best');
    assert.ok(post.body.nick === 'Mason' && post.body.total === 0 && post.body.g === false, `a new doc gets its name and total (${JSON.stringify(post.body)})`);
    await p.waitForFunction(() => / of 4 today$/.test(document.querySelector('.bb-over-card [data-bb-place]').textContent), null, {timeout: 4000});
    await shot(p, '15-card');
    // the board from the card (a touch tap: the card's buttons still click with the stage's touches cancelled): Mason on it,
    // his row his
    { const r = await p.$eval('.bb-over-card [data-bb-board]', el => { const b = el.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; }); await p.touchscreen.tap(r[0], r[1]); }
    await p.waitForSelector('.bb-board-card');
    await p.click('[data-bb-tab="today"]');
    const mine = await p.$$eval('.bb-board-card .bb-r.is-me', els => els.map(e => e.getAttribute('aria-label')));
    assert.ok(mine.length === 1 && /Mason, you: /.test(mine[0]), `his row is his (${JSON.stringify(mine)})`);
    await shot(p, '15-board-after');
    await p.click('[data-bb-board-done]');
    await p.waitForSelector('.bb-over-card');
    // the speaker: off (kept on the phone), and on again
    await p.click('[data-bb-sound]');
    assert.equal(await p.evaluate(() => [document.querySelector('[data-bb-sound]').getAttribute('aria-pressed'), localStorage.getItem('gg-blitz-sound')].join()), 'false,0', 'the speaker turns the sound off');
    assert.equal(await st(p, s => s.snd.on()), false);
    await p.click('[data-bb-sound]');
    assert.equal(await p.evaluate(() => localStorage.getItem('gg-blitz-sound')), '1', 'and on again');
    // run it back, pause on Escape and on hiding
    await p.click('[data-bb-play]');
    await until(p, "s.run && s.run.phase === 'run'", 3000);
    await p.keyboard.press('Escape');
    assert.equal(await st(p, s => s.mode), 'paused', 'Escape pauses');
    await p.waitForFunction(() => window.__bbS().snd.__dev().state === 'suspended', null, {timeout: 2000});
    await shot(p, '16-paused');
    const t0 = await st(p, s => s.run.t); await p.waitForTimeout(400);
    assert.equal(await st(p, s => s.run.t), t0, 'nothing moves while paused');
    // a refresh while paused (another tab's profile change, or the league file coming in) keeps the run (the view's update)
    const x0 = await st(p, s => s.run.x);
    await p.evaluate(() => window.dispatchEvent(new StorageEvent('storage', {key: 'gg-me', newValue: localStorage.getItem('gg-me')})));
    await p.waitForTimeout(400);
    const kept = await st(p, (s, x0) => ({mode: s.mode, same: !!s.run && Math.abs(s.run.x - x0) < 1, card: !!s.el.querySelector('.bb-pause-card')}), x0);
    assert.ok(kept.mode === 'paused' && kept.same && kept.card, `a refresh keeps the paused run (${JSON.stringify(kept)})`);
    await p.click('[data-bb-resume]');
    await p.waitForTimeout(200);
    assert.equal(await st(p, s => s.mode), 'play');
    assert.equal(await st(p, s => s.snd.__dev().state), 'running', 'Resume wakes the sound');
    // a fly key held through a pause and let go while paused doesn't stick after Resume
    await p.keyboard.down('Space'); await p.waitForTimeout(120);
    await p.keyboard.press('Escape');
    await p.keyboard.up('Space');
    await p.click('[data-bb-resume]'); await p.waitForTimeout(300);
    const unstuck = await st(p, s => ({mode: s.mode, keys: [...s.keys], thrust: s.run.p.thrust}));
    assert.ok(unstuck.mode === 'play' && !unstuck.keys.length && !unstuck.thrust, `no stuck jets after a pause (${JSON.stringify(unstuck)})`);
    // two fingers: lifting the second leaves the first one flying
    const fingers = await p.evaluate(() => {
      const st = document.querySelector('[data-bb-stage]'), ev = (type, id) => st.dispatchEvent(new PointerEvent(type, {pointerId: id, bubbles: true, cancelable: true, pointerType: 'touch', isPrimary: id === 1}));
      const S = window.__bbS();
      ev('pointerdown', 1); ev('pointerdown', 2); ev('pointerup', 2);
      const mid = S.held; ev('pointerup', 1);
      return {mid, after: S.held};
    });
    assert.ok(fingers.mid === true && fingers.after === false, `a second finger lifting doesn't cut the jets (${JSON.stringify(fingers)})`);
    // the first-down line's rows always fit (a three-row pick could once loop for ever), and a defender's number reads right
    const lines = await p.evaluate(async () => {
      const B = await import('/js/core/blitz.js'); let three = 0, bad = 0;
      for (let seed = 1; seed <= 400; seed++) {
        const r = B.newRun(seed, 240); r.phase = 'run'; r.dist = r.x = 40000;
        for (let k = 0; k < 40 && !r.ents.some(e => e.k === 'laser'); k++) { r.defT = 0; r.laserUntil = 0; r.ents = []; r.tick = 1; B.step(r, 1 / 60, false); }
        const ys = r.ents.filter(e => e.k === 'laser').map(e => e.y).sort((a, b) => a - b);
        if (ys.length === 3) three++;
        if (ys.some((y, i) => (i && y - ys[i - 1] < 90) || y < B.CEIL + 34 || y > B.FLOOR - 14)) bad++;
      }
      return {three, bad};
    });
    assert.ok(lines.three > 20 && !lines.bad, `first-down lines always fit (${JSON.stringify(lines)})`);
    await p.evaluate(() => { Object.defineProperty(document, 'hidden', {value: true, configurable: true}); document.dispatchEvent(new Event('visibilitychange')); });
    assert.equal(await st(p, s => s.mode), 'paused', 'hiding the app pauses');
    await p.evaluate(() => { delete document.hidden; });
    await st(p, s => { s.run.dist = 24; }); // (2 yards: shorter than the day's best)
    await p.click('[data-bb-quit]');
    await p.waitForSelector('.bb-over-card');
    // a shorter run than the day's best posts nothing
    await p.waitForTimeout(400);
    const again = await p.evaluate(() => [window.__posts.length, JSON.parse(localStorage.getItem('gg-blitz:m_mason:v1')).runs]);
    assert.ok(again[1] === 2 && again[0] === 1, `a worse run isn't posted (${again})`);
    // Leave goes back to the shelf
    await p.click('.bb-over-card [data-back]');
    await p.waitForFunction(() => !document.documentElement.classList.contains('is-blitz'), null, {timeout: 5000});
    assert.deepEqual(errors, [], 'no errors');
    await c.close();

    // ---- small and sideways
    for (const [w, h, n] of [[320, 568, 'small'], [390, 844, 'phone'], [844, 390, 'landscape'], [1280, 800, 'desktop']]) {
      const {c, p, errors} = await phone('evan', {w, h});
      await boot(p, '#/puzzles/blitz');
      await p.waitForSelector('.v-blitz .bb-title-card', {timeout: 20000});
      await p.waitForTimeout(500);
      const fit = await p.evaluate(() => { const r = document.querySelector('.bb-title-card').getBoundingClientRect(), b = document.querySelector('.bb-title-card [data-bb-play]').getBoundingClientRect(); return {l: r.left, r: r.right, bb: b.bottom, H: innerHeight, W: innerWidth, sx: document.scrollingElement.scrollWidth}; });
      assert.ok(fit.l >= 0 && fit.r <= fit.W && fit.bb <= fit.H, `${n}: the title card fits (${JSON.stringify(fit)})`);
      const cv = await p.$eval('.bb-cv', el => ({w: el.width, h: el.height, cw: el.clientWidth, ch: el.clientHeight}));
      assert.ok(Math.abs(cv.w / cv.h - cv.cw / cv.ch) < 0.02, `${n}: the canvas isn't stretched (${JSON.stringify(cv)})`);
      await p.waitForTimeout(1500); // (the app's launch splash)
      await shot(p, `20-${n}-title`);
      await p.click('[data-bb-play]');
      await p.waitForTimeout(1600);
      await shot(p, `21-${n}-run`);
      // a long run's numbers never push Pause or the speaker off the screen
      await hook(p);
      await st(p, s => { s.run.p.inv = 1e9; s.run.ents = []; s.run.nextAt = s.run.nextTok = 1e12; s.run.defT = 1e9; s.run.dist = 12345 * 12; s.run.coins = 1234; s.el.querySelector('[data-bb-best]').textContent = 'BEST 23,456'; });
      await p.waitForTimeout(200);
      const icons = await p.$$eval('.bb-hud .bb-icon:not([hidden])', els => els.map(e => { const r = e.getBoundingClientRect(); return [e.getAttribute('aria-label'), Math.round(r.left), Math.round(r.right)]; }).concat([['W', 0, innerWidth]]));
      const W = icons.pop()[2];
      assert.ok(icons.length === 2 && icons.every(([, l, r]) => l >= 0 && r <= W), `${n}: the speaker and Pause stay on screen (${JSON.stringify(icons)})`);
      // and no number is cut through: each piece of the score shows whole, or drops out whole
      for (const best of ['BEST 4,567', 'BEST 23,456']) {
        await st(p, (s, best) => { s.el.querySelector('[data-bb-best]').textContent = best; }, best);
        const cut = await p.evaluate(() => { const box = document.querySelector('.bb-score').getBoundingClientRect(); return [...document.querySelectorAll('.bb-score > *')].map(e => { const r = e.getBoundingClientRect(); return {t: e.textContent, whole: r.right <= box.right + 0.5, gone: r.top >= box.bottom - 0.5}; }).filter(x => !x.whole && !x.gone); });
        assert.deepEqual(cut, [], `${n}: ${best}: no piece of the score cut through`);
      }
      assert.deepEqual(errors, [], `${n}: no errors`);
      await c.close();
    }
    // the title card clears him crouched behind the wall on a small phone
    {
      const {c, p} = await phone('evan', {w: 320, h: 568});
      await boot(p, '#/puzzles/blitz');
      await p.waitForSelector('.v-blitz .bb-title-card', {timeout: 20000});
      await hook(p);
      const clear = await st(p, s => ({card: s.el.querySelector('.bb-title-card').getBoundingClientRect().bottom, head: s.oy + (372 - 36 * 1.62 * 0.95) * s.sc}));
      assert.ok(clear.card <= clear.head, `320 x 568: the title card clears the runner (${JSON.stringify(clear)})`);
      await c.close();
    }
    // a turned phone (the app's portrait lock): the board's list has room and Back stays in the card; a visitor's note
    for (const [w, h, me] of [[568, 320, 'evan'], [844, 390, null]]) {
      const ctx = await b.newContext({viewport: {width: w, height: h}, serviceWorkers: 'block', hasTouch: true, isMobile: true});
      await ctx.route('https://**/*', r => r.abort());
      await ctx.addInitScript(me => { if (me) localStorage.setItem('gg-me', me); localStorage.setItem('gg-welcome', '1'); localStorage.setItem('gg-release-3.0:' + (me || 'visitor'), '1'); }, me);
      const q = await ctx.newPage(), errs = [];
      q.on('pageerror', e => errs.push(e.message));
      await ctx.clock.install({time: new Date(2026, 11, 3, 12)}); await ctx.clock.resume();
      await boot(q, '#/puzzles/blitz');
      await q.waitForSelector('.v-blitz .bb-title-card', {timeout: 20000});
      assert.ok(await q.evaluate(() => document.documentElement.classList.contains('is-rot')), `${w} x ${h}: the app is turned`);
      await lbOff(q);
      await standIn(q, 'doc-turned', 14);
      await q.click('[data-bb-board]');
      await q.waitForSelector('.bb-board-card .bb-r');
      await q.waitForTimeout(400);
      const box = await q.evaluate(() => {
        const r = e => document.querySelector(e).getBoundingClientRect();
        return {card: [r('.bb-board-card').top, r('.bb-board-card').bottom], back: [r('[data-bb-board-done]').top, r('[data-bb-board-done]').bottom], list: r('[data-bb-rows]').height,
          rows: document.querySelectorAll('.bb-board-card .bb-r').length, note: (document.querySelector('.bb-board-card .bb-note') || {}).textContent || '', layout: [innerWidth, innerHeight]};
      });
      assert.ok(box.back[1] <= box.card[1] + 1 && box.list >= 180 && box.rows === 17, `${w} x ${h} turned: Back in the card, the list has room (${JSON.stringify(box)})`);
      if (!me) assert.match(box.note, /Pick who you are/, 'a visitor is told how to post');
      await shot(q, `22-turned-${w}x${h}-board`);
      assert.deepEqual(errs.filter(real), [], `${w} x ${h} turned: no errors`);
      await ctx.close();
    }
    // a guest who renames before Blitz is opened: their runs move to the new name (a season best from ten days ago too),
    // the old name comes off their doc, one row; and renaming back brings it all back under the first name
    {
      const {c, p, errors} = await phone(null, {guest: 'Zee'});
      await c.clock.install({time: new Date(2026, 11, 12, 12)}); await c.clock.resume(); // (day 12)
      const hex = w => Array.from(w).map(ch => ch.codePointAt(0).toString(16)).join('_'), zee = 'g_' + hex('zee'), zeb = 'g_' + hex('zeb');
      await boot(p, '#/puzzles');
      await p.evaluate(([zee]) => localStorage.setItem(`gg-blitz:${zee}:v1`, JSON.stringify({best: 3000, coins: 30, runs: 6, coinsBest: 40, days: {12: {y: 500, c: 12, t: Date.now() - 6e4, r: 4}, 2: {y: 3000, c: 40, t: Date.now() - 10 * 864e5, r: 2}}})), [zee]);
      await p.evaluate(async () => (await import('/js/core/data.js')).setGuest('Zeb'));
      assert.equal(await p.evaluate(() => localStorage.getItem('gg-guest-renames')), '[["Zee","Zeb"]]', 'the rename is logged where it happens');
      await p.evaluate(() => { location.hash = '#/puzzles/blitz'; });
      await p.waitForSelector('.v-blitz .bb-title-card', {timeout: 20000});
      await lbOff(p);
      // first a board from the cache, empty (a slow start): the new name posts, the move waits for the server's board
      await p.evaluate(async () => {
        const daily = await import('/js/core/daily.js');
        window.__posts = [];
        Object.assign(daily.LB, {ready: true, synced: false, off: false, err: null, uid: 'doc-zee', merge: async body => { window.__posts.push(JSON.parse(JSON.stringify(body))); }});
        daily.LB.all = daily.LB.raw = [];
        daily.__dev.emit('lb', {why: 'snapshot'});
      });
      await p.waitForTimeout(300);
      const early = await p.evaluate(() => ({posts: window.__posts, moved: localStorage.getItem('gg-blitz-moved')}));
      assert.ok(early.moved && !early.posts.some(b => b.bb1 && Object.values(b.bb1).some(v => v === null)), `nothing cleared or dropped before the server's board (${JSON.stringify(early)})`);
      await standIn(p, 'doc-zee', 0, [{id: 'doc-zee', nick: 'Zeb', g: true, total: 0, bb1: {[zee]: {'@N': {y: 500, c: 12, t: 1}, 2: {y: 3000, c: 40, t: 1}}}}]);
      await p.waitForFunction(([zee, zeb]) => window.__posts.some(b => b.bb1 && b.bb1[zeb] && b.bb1[zee] === null), [zee, zeb], {timeout: 4000});
      const after = await p.evaluate(async ([zee, zeb]) => {
        const BB = await import('/js/core/blitz-board.js');
        return {log: localStorage.getItem('gg-guest-renames'), moved: localStorage.getItem('gg-blitz-moved'), old: localStorage.getItem(`gg-blitz:${zee}:v1`),
          rec: JSON.parse(localStorage.getItem(`gg-blitz:${zeb}:v1`)), post: window.__posts.find(b => b.bb1 && b.bb1[zeb] && b.bb1[zee] === null).bb1,
          season: BB.seasonRows().map(r => `${r.name}:${r.y}:${r.played}:${r.me}`), title: document.querySelector('.bb-title-card .bb-stats b').textContent};
      }, [zee, zeb]);
      assert.ok(after.log === null && after.moved === null && after.old === null && after.rec.best === 3000 && after.rec.runs === 6, `the record moved when Blitz opened (${JSON.stringify(after)})`);
      assert.ok(after.post[zee] === null && after.post[zeb][2].y === 3000 && after.post[zeb][12].y === 500, `one write: the old name off, every posted day over (${JSON.stringify(after.post)})`);
      assert.deepEqual(after.season.filter(r => /^ze[eb]:/i.test(r)), ['Zeb:3000:2:true'], `one row, the new name, with the season best (${JSON.stringify(after.season)})`);
      assert.equal(after.title, '3,000', 'the title shows the moved best');
      // renaming back (a typo undone): everything comes back under the first name, nothing lost
      await p.evaluate(async () => (await import('/js/core/data.js')).setGuest('Zee'));
      await p.waitForFunction(([zee]) => window.__posts.some(b => b.bb1 && b.bb1[zee] && b.bb1[zee][2]), [zee], {timeout: 4000});
      const back = await p.evaluate(async () => (await import('/js/core/blitz-board.js')).seasonRows().map(r => `${r.name}:${r.y}:${r.played}:${r.me}`));
      assert.deepEqual(back.filter(r => /^ze[eb]:/i.test(r)), ['Zee:3000:2:true'], `renamed back: one row under the first name (${JSON.stringify(back)})`);
      assert.deepEqual(errors, [], 'guest rename: no errors');
      await c.close();
    }
    // a phone whose own row the board hides (daily.js HIDDEN: a duplicate phone) posts once, never again and again
    {
      const {c, p, errors} = await phone('mason');
      await boot(p, '#/puzzles/blitz');
      await p.waitForSelector('.v-blitz .bb-title-card', {timeout: 20000});
      await lbOff(p);
      await standIn(p, 'doc-hidden');
      const n = await p.evaluate(async () => {
        const daily = await import('/js/core/daily.js'), BB = await import('/js/core/blitz-board.js'), B = await import('/js/core/blitz.js');
        // (its own doc is in LB.all only, as a HIDDEN phone's is; a post lands on it there)
        const own = {id: 'doc-hidden', nick: 'Mason', total: 0};
        daily.LB.all = daily.LB.raw.concat([own]);
        daily.LB.merge = async body => {
          window.__posts.push(JSON.parse(JSON.stringify(body)));
          const deep = (a, b) => { for (const k of Object.keys(b)) { if (b[k] && typeof b[k] === 'object') deep(a[k] = a[k] && typeof a[k] === 'object' ? a[k] : {}, b[k]); else a[k] = b[k]; } };
          deep(own, body);
          daily.__dev.emit('lb', {why: 'snapshot'});
        };
        localStorage.setItem(B.storageKey('m_mason'), JSON.stringify({best: 400, coins: 3, runs: 1, days: {[B.dayNumber()]: {y: 400, c: 3, t: Date.now(), r: 1}}}));
        await BB.autoPost();
        for (let i = 0; i < 6; i++) { daily.__dev.emit('lb', {why: 'snapshot'}); await new Promise(r => setTimeout(r, 30)); }
        return window.__posts.length;
      });
      assert.equal(n, 1, `a hidden phone posts once (${n} posts)`);
      assert.deepEqual(errors, [], 'hidden phone: no errors');
      await c.close();
    }
    console.log('Blitz Breakout: all checks passed');
  } finally { await b.close(); srv.close(); }
})().catch(e => { console.error(e); process.exit(1); });
