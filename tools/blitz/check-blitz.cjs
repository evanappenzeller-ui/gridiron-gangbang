// Blitz Breakout (views/blitz.js, core/blitz.js, views/blitz-art.js; Dec 1 2026). In a real browser, Firebase off,
// nothing off-site (one run a day since Dec 2 2026: the sections below run as often as they like through __dev.many; the
// last section checks the daily rule: no Run it back, today's run on the title with its countdown, midnight, a run left
// behind, leaving mid-run, a run on another phone, Home's Daily games):
//   its tile is on Home's dashboard (BETA) for a member, an app user, a guest and an unselected phone; its page from Home
//   has the tile's picture and Evan's printed back cover (About), and Play opens the game;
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
//   speaker stay on screen on a long run, no number cut through);
//   the shop: gear, a uniform and a flame bought with the coins (the purse follows, what can't be afforded waits, storage
//   that refuses a purchase takes nothing), put on and off, his sheets recoloured; a Head Start (switched off and on by
//   Break out) carries him 300 yards untouched and is used up, the magnet pulls a coin in, the bought flame burns, a Second
//   Wind takes one hit and is used up; a renamed guest's shop moves with their record; at 320 x 568 it fits and scrolls;
//   challenges: a first-timer's title, the starter three, a toast once when one's reached mid-run (under the floor line),
//   Pause's list, all three done: XP, level 2's card first (its coins, the announcement), the run's card's block, the level
//   posted once and shown on the rows, the Challenges card (tabs, Levels at the level, a swap in two taps, a refused one),
//   a level look locked in the shop, level 5's Silver Streak worn (his red gone), a refused bank, a run banked to the
//   profile it started on; the title clearing him, every title in its cell and every challenge whole on the run's card at
//   phone sizes and turned;
//   no errors.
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
      sessionStorage.setItem('gg-skip-title', '1'); // (no launch splash: its buzz, blocked before a tap, would read as Blitz's)
    }, [me, guest]);
    const p = await c.newPage(), errors = [];
    p.on('pageerror', e => errors.push(e.message));
    p.on('console', m => { if (m.type() === 'error' && real(m.text())) errors.push(m.text()); });
    return {c, p, errors};
  }
  const boot = async (p, hash) => { await p.goto(url + '/' + hash); await p.waitForFunction(() => window.__ggBooted, null, {timeout: 30000}); };
  const st = (p, f, arg) => p.evaluate(`(async () => { const s = await ${S}; return (${f})(s, ${JSON.stringify(arg)}); })()`);
  // (waitForFunction needs a plain value, not a promise: the game's state through a hook put on the page once it's up)
  // (one run a day since Dec 2 2026: these phones run as often as the checks want, __dev.many; the daily rule has its own
  // section, which hooks with many off)
  const hook = (p, many = true) => p.evaluate(async many => { const m = await import('/js/views/blitz.js'); m.__dev.many = many; window.__bbS = () => [...m.__dev.states.values()][0]; }, many);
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
    // ---- its tile on Home, for everyone (the console dashboard, Dec 2 2026: views/dashboard.js; the case and its
    // booklet and disc retired with the shelf)
    for (const me of ['evan', 'mason', 'ryan-dow', null]) {
      const {c, p, errors} = await phone(me);
      await boot(p, '#/puzzles');
      await p.waitForSelector('.dh [data-dh-game="blitz"]', {state: 'attached', timeout: 20000});
      const tile = await p.$eval('.dh [data-dh-game="blitz"]', el => ({label: el.getAttribute('aria-label'), src: el.querySelector('img').getAttribute('src'), mark: (el.querySelector('.dh-mark') || {}).textContent || ''}));
      assert.match(tile.label, /^Blitz Breakout \(beta\)/, `${me}: its label (${tile.label})`);
      assert.equal(tile.src, 'img/games/tiles/blitz-v1.webp');
      assert.equal(tile.mark, 'BETA', `${me}: BETA on its tile`);
      assert.deepEqual(errors, [], `${me}: no errors`);
      await c.close();
    }

    // ---- its page from Home: the tile's picture loaded, About is Evan's printed back cover, Play opens the game
    for (const me of ['evan', 'mason']) {
      const {c, p, errors} = await phone(me);
      await boot(p, '#/puzzles');
      await p.waitForSelector('.dh [data-dh-game="blitz"]', {state: 'attached', timeout: 20000});
      await p.waitForTimeout(1400); // (the dashboard settles)
      await p.$eval('.dh [data-dh-game="blitz"]', el => el.scrollIntoView({block: 'center', inline: 'center'}));
      await p.waitForFunction(() => { const i = document.querySelector('.dh [data-dh-game="blitz"] img'); return i.complete && i.naturalWidth > 0; }, null, {timeout: 8000});
      await shot(p, `00-${me}-home`);
      await p.click('.dh [data-dh-game="blitz"]');
      await p.waitForSelector('.dh-hub [data-dh-hplay]', {timeout: 8000});
      await p.$eval('.dh-hub .dh-hub-fig img', el => el.scrollIntoView({block: 'center'}));
      await p.waitForFunction(() => [...document.querySelectorAll('.dh-hub img')].every(i => i.complete && i.naturalWidth > 0), null, {timeout: 8000}).catch(() => {});
      const pics = await p.evaluate(() => [...document.querySelectorAll('.dh-hub img')].map(i => ({src: i.getAttribute('src'), ok: i.complete && i.naturalWidth > 0})));
      for (const want of ['img/games/tiles/blitz-v1.webp', 'img/games/blitz-back-v1.webp']) {
        const hit = pics.find(x => x.src === want);
        assert.ok(hit && hit.ok, `${me}: ${want} is on its page and loads (${JSON.stringify(pics)})`);
      }
      await shot(p, `00-${me}-page`);
      await p.$eval('.dh-hub [data-dh-hplay]', el => el.scrollIntoView({block: 'center'}));
      await p.click('.dh-hub [data-dh-hplay]');
      await p.waitForFunction(() => location.hash === '#/puzzles/blitz', null, {timeout: 8000});
      await p.waitForSelector('.v-blitz .bb-title-card', {timeout: 20000});
      assert.deepEqual(errors, [], `${me}: no errors from Home to the game`);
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
    const snd = await st(p, s => { for (const n of ['coin', 'smash', 'zap', 'lineWarn', 'beam', 'ballWarn', 'whoosh', 'burst', 'hit', 'thud', 'crash', 'mount', 'hop', 'zone', 'over', 'buy', 'boost', 'wind', 'goal', 'level', 'skim']) s.snd.play(n, {best: true, k: 0.5}); s.snd.engine('jet', true, 200); s.snd.engine('motor', false, 300); return s.snd.__dev().state; });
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
    // in the air (the second set's sheet, Dec 3 2026) he flies headfirst on the flight loop, its jets firing, never a run
    const pose = await st(p, s => ({pose: s.pose, i: s.poseI}));
    assert.equal(pose.pose, 'fly', `flying, he's on the flight loop (${JSON.stringify(pose)})`);
    await shot(p, '04-fly');
    await p.evaluate(() => { window.__bbHit = true; }); await p.waitForTimeout(60); await shot(p, '04-fly-hit'); await p.evaluate(() => { window.__bbHit = false; });
    await p.mouse.up(); await p.waitForTimeout(120);
    assert.equal(await st(p, s => s.run.p.thrust), false, 'letting go: he falls');
    assert.equal(await st(p, s => s.pose), 'glide', 'falling, he keeps the flight pose with the jets off (glide)');
    await shot(p, '05-fall');
    await until(p, 's.run.p.ground && s.run.p.land > 0', 3000);
    await shot(p, '06-land');
    // on the ground he wears the jetpack (Dec 3 2026: the runpack and landpack frames, the pack put on by sheets_v3.py)
    assert.equal(await st(p, s => s.pose), 'landpack', 'landing, the jetpack stays on');
    await until(p, 's.run.p.ground && s.run.p.land <= 0', 2000); await p.waitForTimeout(60);
    assert.equal(await st(p, s => s.pose), 'runpack', 'running, he wears the jetpack');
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
      if (kind === 'eagle') { const y0 = await st(p, s => s.run.p.y); await p.mouse.down(); await p.waitForTimeout(500); assert.ok(await st(p, s => s.run.p.y) < y0 - 30, 'the eagle climbs while held'); assert.ok(['eagle', 'jetbike'].includes(await st(p, s => s.rideSheet)), 'the eagle flies on the Warhawk or the Jet Bike'); }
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
    assert.deepEqual(await p.$$eval('.bb-board-card .bb-bst, .bb-board-card .bb-bst-key', els => els.length), 0, 'a plain run: no tag, no key');
    assert.equal(await p.$('.bb-over-card .bb-bst-note'), null, 'and no boost note on its card');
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
    // Leave goes back to Home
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
      await st(p, s => { s.run.p.inv = 1e9; s.run.ents = []; s.run.nextAt = s.run.nextTok = 1e12; s.run.defT = 1e9; s.run.dist = 12345 * 12; s.run.coins = 1234; s.run.wind = 1; s.el.querySelector('[data-bb-best]').textContent = 'BEST 23,456'; });
      await p.waitForTimeout(200);
      assert.ok(await p.$eval('[data-bb-wind]', el => !el.hidden && el.getBoundingClientRect().left >= 0), `${n}: a Second Wind held shows`);
      const icons = await p.$$eval('.bb-hud .bb-icon:not([hidden])', els => els.map(e => { const r = e.getBoundingClientRect(); return [e.getAttribute('aria-label'), Math.round(r.left), Math.round(r.right)]; }).concat([['W', 0, innerWidth]]));
      const W = icons.pop()[2];
      assert.ok(icons.length === 2 && icons.every(([, l, r]) => l >= 0 && r <= W), `${n}: the speaker and Pause stay on screen (${JSON.stringify(icons)})`);
      // and no number is cut through: each piece of the score shows whole, or drops out whole
      for (const best of ['BEST 4,567', 'BEST 23,456']) {
        await st(p, (s, best) => { s.el.querySelector('[data-bb-best]').textContent = best; }, best);
        const cut = await p.evaluate(() => { const box = document.querySelector('.bb-score').getBoundingClientRect(); return [...document.querySelectorAll('.bb-score > *')].map(e => { const r = e.getBoundingClientRect(); return {t: e.textContent, whole: r.right <= box.right + 0.5, gone: r.top >= box.bottom - 0.5}; }).filter(x => !x.whole && !x.gone); });
        assert.deepEqual(cut, [], `${n}: ${best}: no piece of the score cut through`);
      }
      assert.deepEqual(errors, [], `${n}: no errors (${JSON.stringify(errors)})`);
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
      await ctx.addInitScript(me => { if (me) localStorage.setItem('gg-me', me); localStorage.setItem('gg-welcome', '1'); localStorage.setItem('gg-release-3.0:' + (me || 'visitor'), '1'); sessionStorage.setItem('gg-skip-title', '1'); }, me);
      const q = await ctx.newPage(), errs = [];
      q.on('pageerror', e => errs.push(e.message));
      await ctx.clock.install({time: new Date(2026, 11, 3, 12)}); await ctx.clock.resume();
      await boot(q, '#/puzzles/blitz');
      await q.waitForSelector('.v-blitz .bb-title-card', {timeout: 20000});
      assert.ok(await q.evaluate(() => document.documentElement.classList.contains('is-rot')), `${w} x ${h}: the app is turned`);
      await lbOff(q);
      await standIn(q, 'doc-turned', 14, [{id: 'doc-tag', bb1: {'u_ryan-younggreen': {'@N': {y: 12345, c: 1234, t: 5, b: 3, bt: 5}}}}]); // (a long, doubly boosted run)
      await q.click('[data-bb-board]');
      await q.waitForSelector('.bb-board-card .bb-r');
      await q.waitForTimeout(400);
      const box = await q.evaluate(() => {
        const r = e => document.querySelector(e).getBoundingClientRect();
        return {card: [r('.bb-board-card').top, r('.bb-board-card').bottom], back: [r('[data-bb-board-done]').top, r('[data-bb-board-done]').bottom], list: r('[data-bb-rows]').height,
          rows: document.querySelectorAll('.bb-board-card .bb-r').length, note: (document.querySelector('.bb-board-card .bb-note:last-of-type') || {}).textContent || '', layout: [innerWidth, innerHeight],
          wide: [...document.querySelectorAll('.bb-board-card .bb-r')].filter(r => r.offsetWidth > r.parentElement.clientWidth + 1).length,
          tagged: (() => { const r = [...document.querySelectorAll('.bb-board-card .bb-r')].find(x => x.querySelector('.bb-bst')); return r ? [r.querySelector('.bb-r-nm b').clientWidth, r.querySelectorAll('.bb-bst svg').length] : null; })()};
      });
      assert.ok(box.back[1] <= box.card[1] + 1 && box.list >= 180 && box.rows === 18, `${w} x ${h} turned: Back in the card, the list has room (${JSON.stringify(box)})`);
      assert.ok(!box.wide && box.tagged && box.tagged[0] >= 60 && box.tagged[1] === 2, `${w} x ${h} turned: a doubly tagged row keeps its name and the list's width (${JSON.stringify(box)})`);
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
    // ---- the shop (Dec 1 2026, Evan: "Add a shop"): what a profile's banked coins buy, kept on the phone with its record
    {
      const {c, p, errors} = await phone('mason');
      await c.addInitScript(() => { if (!localStorage.getItem('gg-blitz:m_mason:v1')) localStorage.setItem('gg-blitz:m_mason:v1', JSON.stringify({best: 500, coins: 3000, runs: 3, coinsBest: 20, days: {}})); });
      await boot(p, '#/puzzles/blitz');
      await p.waitForSelector('.v-blitz .bb-title-card', {timeout: 20000});
      await hook(p);
      await lbOff(p);
      await standIn(p, 'doc-mason-shop');
      assert.match(await p.$eval('[data-bb-shop]', el => el.textContent), /3,000 coins/, 'the title shows the coins to spend');
      assert.equal(await p.$('.bb-title-card [data-bb-hs]'), null, 'no Head Start switch without one');
      await p.click('[data-bb-shop]');
      await p.waitForSelector('.bb-shop-card');
      const rec = () => p.evaluate(async () => (await import('/js/core/blitz.js')).load('m_mason'));
      const purse = () => p.$eval('[data-bb-purse]', el => el.textContent.replace(/\D/g, ''));
      // the tabs' words sit in the middle (the global button reset starts them at the left)
      const tabs = await p.$$eval('.bb-shop-card .bb-tab', els => els.map(e => { const r = e.getBoundingClientRect(), g = document.createRange(); g.selectNodeContents(e); const t = g.getBoundingClientRect(); return Math.abs((t.left + t.right) / 2 - (r.left + r.right) / 2); }));
      assert.ok(tabs.length === 4 && tabs.every(d => d < 3), `the tabs' words are centred (${tabs})`);
      // and the tabs stay put from tab to tab (a card that grew or shrank round them moved them under a finger: a tap meant
      // for a tab could buy a uniform)
      const tops = [];
      for (const k of ['gear', 'heroes', 'suits', 'flames', 'gear']) { await p.click(`[data-bb-stab="${k}"]`); tops.push(await p.$eval('.bb-shop-card .bb-tabs', el => Math.round(el.getBoundingClientRect().top))); }
      assert.ok(tops.every(t => t === tops[0]), `the tabs don't move (${tops})`);
      // gear: a Head Start, a Second Wind, the magnet's first level
      for (const what of ['head', 'wind', 'magnet']) await p.click(`[data-bb-buy="${what}"]`);
      let r = await rec();
      assert.ok(r.coins === 2150 && r.shop.head === 1 && r.shop.wind === 1 && r.shop.mag === 1 && r.best === 500 && r.runs === 3, `gear bought, coins spent (${JSON.stringify(r)})`);
      assert.equal(await purse(), '2150', 'the purse follows');
      // storage that refuses a purchase changes nothing, coins included
      await p.evaluate(() => { window.__set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (/^gg-blitz:/.test(k)) throw new Error('full'); return window.__set.call(this, k, v); }; });
      await p.click('[data-bb-buy="head"]');
      await p.evaluate(() => { Storage.prototype.setItem = window.__set; });
      r = await rec();
      assert.ok(r.coins === 2150 && r.shop.head === 1, `a purchase the phone can't save takes nothing (${JSON.stringify(r)})`);
      assert.equal(await purse(), '2150');
      // nor one whose coins it saved but not the shop (the record goes back)
      await p.evaluate(() => { Storage.prototype.setItem = function (k, v) { if (/^gg-blitz-shop:/.test(k)) throw new Error('full'); return window.__set.call(this, k, v); }; });
      await p.click('[data-bb-buy="head"]');
      await p.evaluate(() => { Storage.prototype.setItem = window.__set; });
      r = await rec();
      assert.ok(r.coins === 2150 && r.shop.head === 1, `half a purchase is put back (${JSON.stringify(r)})`);
      // a uniform and a flame: bought is put on; the old ones stay theirs to put back on
      await p.click('[data-bb-stab="suits"]');
      await p.click('[data-bb-buy="suit:royal"]');
      await p.click('[data-bb-stab="flames"]');
      await p.click('[data-bb-buy="flame:blue"]');
      await p.click('[data-bb-stab="gear"]');
      await p.click('[data-bb-buy="magnet"]');
      r = await rec();
      assert.ok(r.coins === 600 && r.shop.suit === 'royal' && r.shop.flame === 'blue' && r.shop.mag === 2 && r.shop.own.includes('suit:royal') && r.shop.own.includes('flame:blue'), `a uniform, a flame and the magnet's second level (${JSON.stringify(r)})`);
      // a tab still on a build from before the shop banks a run (its record has no shop): the shop is untouched
      await p.evaluate(() => { const k = 'gg-blitz:m_mason:v1', v = JSON.parse(localStorage.getItem(k)); delete v.shop; v.coins += 1; v.runs += 1; localStorage.setItem(k, JSON.stringify(v)); });
      r = await rec();
      assert.ok(r.coins === 601 && r.runs === 4 && r.shop.suit === 'royal' && r.shop.mag === 2 && r.shop.head === 1, `an old build's banking leaves the shop alone (${JSON.stringify(r)})`);
      assert.ok(await p.$eval('[data-bb-item="magnet"] .bb-buy', el => el.disabled && /2,200/.test(el.textContent)), "the magnet's top level waits for 2,200 coins");
      await p.click('[data-bb-stab="suits"]');
      assert.ok(await p.$eval('[data-bb-item="suit:gold"] .bb-buy', el => el.disabled), 'Gold Rush waits for 1,500 coins');
      await p.click('[data-bb-equip="suit:home"]');
      assert.equal((await rec()).shop.suit, 'home', 'Home Red back on');
      await p.click('[data-bb-equip="suit:royal"]');
      assert.equal((await rec()).shop.suit, 'royal', 'and Royal Blue again');
      assert.ok((await p.evaluate(async () => (await import('/js/views/blitz-sprites.js')).__dev.cached())).every(ids => ids.every(id => id === 'royal')), 'only the uniform on is kept');
      // Players (Dec 3 2026, Evan's second set): the red #7 on, the others for coins (600 won't buy one); one given him
      // plays: his sheet loads and he's the one drawn; then the #7 again
      await p.click('[data-bb-stab="heroes"]');
      // Images load asynchronously after switching tabs; wait for decode before checking them.
      await p.waitForFunction(() => [...document.querySelectorAll('.bb-shop-card [data-bb-item^="hero:"] img')].every(img => img.complete && img.naturalWidth > 0));
      const heroes = await p.$$eval('.bb-shop-card [data-bb-item^="hero:"]', els => els.map(e => [e.dataset.bbItem, !!e.querySelector('.bb-tag.is-on'), !!e.querySelector('.bb-buy[disabled]'), e.querySelector('img').complete && e.querySelector('img').naturalWidth > 0]));
      assert.ok(heroes.length === 6 && heroes[0][1] && heroes.slice(1).every(h => h[2]) && heroes.every(h => h[3]), `Players: the #7 on, the rest out of reach, every picture loaded (${JSON.stringify(heroes)})`);
      await p.evaluate(async () => { const B = await import('/js/core/blitz.js'), r = B.load('m_mason'); B.save({...r, shop: {...r.shop, own: r.shop.own.concat('hero:caped')}}, 'm_mason'); });
      await p.click('[data-bb-stab="suits"]'); await p.click('[data-bb-stab="heroes"]');
      await p.click('[data-bb-equip="hero:caped"]');
      assert.equal((await rec()).shop.hero, 'caped', 'Captain Blitz on');
      await p.waitForFunction(async () => (await import('/js/views/blitz-sprites.js')).ready('caped'), null, {timeout: 8000});
      assert.equal(await st(p, s => s.hero), 'caped', 'his sheet is the one drawn');
      await shot(p, '30-shop-players');
      await p.click('[data-bb-equip="hero:seven"]');
      assert.ok((await rec()).shop.hero === 'seven' && await st(p, s => s.hero) === 'runner', 'and the #7 again');
      await p.evaluate(async () => { const B = await import('/js/core/blitz.js'), r = B.load('m_mason'); B.save({...r, shop: {...r.shop, own: r.shop.own.filter(x => x !== 'hero:caped')}}, 'm_mason'); });
      // the #11 and the NFL teams (Dec 3 2026, "Insert these as well"): 32 team uniforms under their heading, each with its
      // picture; the Packers' on the #11 turns his blue to their green (his sheet's own colour is blue, not red)
      await p.click('[data-bb-stab="suits"]');
      const teams = await p.$$eval('.bb-shop-card [data-bb-item^="suit:nfl"]', els => els.map(e => [e.dataset.bbItem, getComputedStyle(e.querySelector('.bb-team-ic')).backgroundImage]));
      assert.ok(teams.length === 32 && teams.every(t => /teams-icon-v1\.webp/.test(t[1])) && await p.$eval('.bb-shop-card .bb-sub', el => el.textContent === 'NFL teams'), `32 NFL team uniforms with their pictures (${teams.length})`);
      assert.ok(await p.evaluate(() => new Promise(res => { const i = new Image(); i.onload = () => res(i.naturalWidth === 72 * 32); i.onerror = () => res(false); i.src = 'img/blitz/sprites/teams-icon-v1.webp'; })), 'the team pictures load');
      await p.evaluate(async () => { const B = await import('/js/core/blitz.js'), r = B.load('m_mason'); B.save({...r, shop: {...r.shop, own: r.shop.own.concat('hero:eleven', 'suit:nflgb')}}, 'm_mason'); });
      await p.click('[data-bb-stab="heroes"]'); await p.click('[data-bb-equip="hero:eleven"]');
      await p.click('[data-bb-stab="suits"]'); await p.click('[data-bb-equip="suit:nflgb"]');
      assert.ok((await rec()).shop.hero === 'eleven' && (await rec()).shop.suit === 'nflgb', 'the #11 in the Packers\' uniform');
      await p.waitForFunction(async () => (await import('/js/views/blitz-sprites.js')).ready('eleven'), null, {timeout: 8000});
      assert.equal(await st(p, s => s.hero), 'eleven', 'the #11 is the one drawn');
      const gb = await p.evaluate(async () => {
        const SP = await import('/js/views/blitz-sprites.js'), img = SP.suitImage('eleven'); if (!img) return null;
        const d = img.getContext('2d').getImageData(0, 0, img.width, img.height).data;
        let blue = 0, green = 0;
        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 3] < 128) continue;
          const r = d[i], g = d[i + 1], b = d[i + 2];
          if (b > r + 40 && b > g + 25) blue++;
          if (g > r + 8 && g >= b - 4 && Math.max(r, g, b) < 140) green++;
        }
        return {blue, green};
      });
      assert.ok(gb && gb.green > 8 * gb.blue && gb.green > 3000, `his blue turned the Packers' green (${JSON.stringify(gb)})`);
      await shot(p, '30-shop-teams');
      await p.click('[data-bb-equip="suit:royal"]');
      await p.click('[data-bb-stab="heroes"]'); await p.click('[data-bb-equip="hero:seven"]');
      await p.evaluate(async () => { const B = await import('/js/core/blitz.js'), r = B.load('m_mason'); B.save({...r, shop: {...r.shop, own: r.shop.own.filter(x => x !== 'hero:eleven' && x !== 'suit:nflgb')}}, 'm_mason'); });
      assert.ok((await rec()).shop.hero === 'seven' && (await rec()).shop.suit === 'royal', 'the #7 in Royal Blue again');
      await p.click('[data-bb-stab="suits"]');
      await shot(p, '30-shop-suits');
      // his sheets in the uniform: the jersey's red turned blue, the pack's yellow kept
      const tint = await p.evaluate(async () => {
        const SP = await import('/js/views/blitz-sprites.js');
        await SP.loadAll();
        const img = SP.suitImage('runner'); if (!img) return null;
        const d = img.getContext('2d').getImageData(0, 0, img.width, img.height).data;
        let red = 0, blue = 0;
        for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 200) continue; const [R, G, Bl] = [d[i], d[i + 1], d[i + 2]]; if (R > 140 && G < 70 && Bl < 70) red++; if (Bl > 140 && R < 90 && Bl > G + 40) blue++; }
        return {red, blue};
      });
      assert.ok(tint && tint.blue > 2000 && tint.red < tint.blue / 20, `the runner's red is blue (${JSON.stringify(tint)})`);
      await p.click('[data-bb-shop-done]');
      await p.waitForSelector('.bb-title-card');
      // the Head Start switch by Break out: off and on again (kept)
      await p.click('[data-bb-hs]');
      assert.equal((await rec()).shop.useHead, false, 'the Head Start can be saved for later');
      await p.click('[data-bb-hs]');
      assert.equal((await rec()).shop.useHead, true);
      // a run: the Head Start carries him 300 yards, untouchable, with nothing fired at him; it's used up
      await st(p, s => { s.touch = false; });
      await p.click('[data-bb-play]');
      await until(p, 's.run && s.run.boostTo > 0', 6000);
      const boost = await st(p, s => ({inv: s.run.p.inv, mag: s.run.magR, wind: s.run.wind, hint: s.hintOn, badge: !s.el.querySelector('[data-bb-wind]').hidden}));
      assert.ok(boost.inv > 0 && boost.mag === 105 && boost.wind === 1 && !boost.hint && boost.badge, `the Head Start's on, the magnet and Second Wind ready (${JSON.stringify(boost)})`);
      assert.equal((await rec()).shop.head, 0, 'the Head Start is used up');
      await shot(p, '31-head-start');
      const blink = [];
      for (let i = 0; i < 8; i++) { blink.push(await st(p, s => s.alpha)); await p.waitForTimeout(45); }
      assert.ok(blink.every(a => a === 1), `no blinking while the Head Start carries him (${blink})`);
      await until(p, 's.run.boostTo === 0', 15000);
      // it ends as he reaches the Practice Field: the place's name stays up, his turn is the hint under him
      const turn = await st(p, s => ({banner: s.el.querySelector('[data-bb-banner]').textContent, on: s.el.querySelector('[data-bb-banner]').classList.contains('is-on'), hint: s.hintOn}));
      assert.ok(/NOW ENTERING/.test(turn.banner) && turn.on && turn.hint, `the place's name stays up; the hint says hold (${JSON.stringify(turn)})`);
      const after = await st(p, s => ({yd: Math.floor(s.run.dist / 12), phase: s.run.phase, balls: s.run.ents.filter(e => e.k === 'ball').length}));
      assert.ok(after.yd >= 300 && after.phase === 'run' && !after.balls, `300 yards on, his turn (${JSON.stringify(after)})`);
      // the magnet: a coin behind him and over his head (one he'd never reach on foot) flies to him
      const pulled = await st(p, async s => {
        const B = await import('/js/core/blitz.js'), r = s.run;
        r.ents = r.ents.filter(e => e.k !== 'coin'); r.nextAt = r.nextTok = 1e12; r.defT = 1e9;
        const coin = {k: 'coin', x: r.x + B.playerX(r.vw) - 40, y: r.p.y - 22 * B.SIZE - 45};
        r.ents.push(coin); const c0 = r.coins;
        await new Promise(res => setTimeout(res, 700));
        return {got: r.coins - c0, dead: !!coin.dead};
      });
      assert.ok(pulled.got === 1 && pulled.dead, `the magnet pulls a coin in (${JSON.stringify(pulled)})`);
      // his flame in the bought colour while he flies (drawn over the sheet's: the glide frame)
      await p.mouse.move(200, 500); await p.mouse.down(); await p.waitForTimeout(400);
      const flame = await st(p, s => ({drawn: s.flameDrawn, pose: s.pose, id: s.flame.id}));
      assert.ok(flame.drawn && flame.pose === 'glide' && flame.id === 'blue', `the blue flame burns (${JSON.stringify(flame)})`);
      await shot(p, '32-blue-flame');
      await p.mouse.up();
      // a Second Wind takes a hit for him once (used up on the phone), then he's out as ever
      const chain = async () => st(p, async s => { const B = await import('/js/core/blitz.js'), r = s.run; r.p.inv = 0; r.ents.push({k: 'zap', x: r.x + B.playerX(r.vw), y: r.p.y - 30, len: 200, ang: Math.PI / 2, spin: 0, t0: r.t}); });
      await chain();
      await until(p, 's.run.winds === 1', 3000);
      const saved = await st(p, s => ({phase: s.run.phase, wind: s.run.wind, inv: s.run.p.inv, badge: !s.el.querySelector('[data-bb-wind]').hidden, banner: s.el.querySelector('[data-bb-banner]') && s.el.querySelector('[data-bb-banner]').textContent}));
      assert.ok(saved.phase === 'run' && saved.wind === 0 && saved.inv > 1 && !saved.badge, `a Second Wind saves him (${JSON.stringify(saved)})`);
      assert.equal((await rec()).shop.wind, 0, 'the Second Wind is used up');
      await st(p, s => { s.run.ents = s.run.ents.filter(e => e.k !== 'zap'); });
      await p.waitForTimeout(100);
      await chain();
      await p.waitForSelector('.bb-over-card', {timeout: 8000});
      r = await rec();
      assert.ok(r.runs === 5 && r.shop.mag === 2 && r.shop.suit === 'royal' && !r.shop.head && !r.shop.wind && r.coins >= 602, `the run banked, the shop kept (${JSON.stringify(r)})`);
      assert.equal(await p.$('.bb-over-card [data-bb-hs]'), null, 'no Head Start left to switch');
      // a boosted run (the Head Start and the Second Wind): the card says so, its post carries the tag, its row wears it
      assert.equal(await p.$eval('.bb-over-card .bb-bst-note', e => e.textContent), 'Boosted by a Head Start and a Second Wind: tagged on the leaderboard', 'the card says the run was boosted');
      await p.waitForFunction(() => window.__posts.some(b => b.bb1 && b.bb1.m_mason), null, {timeout: 4000});
      const tagged = await p.evaluate(async () => { const n = (await import('/js/core/blitz.js')).dayNumber(), b = window.__posts.find(x => x.bb1 && x.bb1.m_mason); return b.bb1.m_mason[n]; });
      assert.equal(tagged.b, 3, `the post carries the boost (${JSON.stringify(tagged)})`);
      await p.click('.bb-over-card [data-bb-board]'); await p.waitForSelector('.bb-board-card .bb-r');
      await p.click('[data-bb-tab="today"]');
      const brows = await p.$$eval('.bb-board-card .bb-r', els => els.map(e => [e.querySelector('.bb-r-nm b').textContent, e.querySelectorAll('.bb-bst svg').length, e.getAttribute('aria-label')]));
      const bm = brows.find(r => /^Mason/.test(r[0])), be = brows.find(r => /^Evan/.test(r[0]));
      assert.ok(bm && bm[1] === 2 && /yards, boosted with a Head Start and a Second Wind\./.test(bm[2]) && be && be[1] === 0 && !/boosted/.test(be[2]), `the rows tag the boosted run (${JSON.stringify(brows)})`);
      assert.match(await p.$eval('.bb-board-card .bb-bst-key', e => e.textContent), /^\s*Head Start,\s+Second Wind:\s+boosted runs$/, 'a key to the tags');
      await shot(p, '35-boosted-row');
      await p.click('[data-bb-board-done]'); await p.waitForSelector('.bb-over-card');
      // a longer plain run later the same day takes the day: the board's merge keeps the old tag on the doc, but it's not
      // this run's (its time isn't), so the row is plain
      await p.evaluate(async () => { const B = await import('/js/core/blitz.js'), r = B.load('m_mason'); B.save({...r, shop: {...r.shop, useHead: false}}, 'm_mason'); });
      await p.click('[data-bb-play]');
      await until(p, "s.run && s.run.phase === 'run'", 6000);
      await st(p, s => { s.run.p.inv = 1e9; s.run.dist = 2000 * 12; });
      await p.keyboard.press('Escape'); await p.click('[data-bb-quit]');
      await p.waitForSelector('.bb-over-card, .bb-up');
      if (await p.$('.bb-up')) await p.click('[data-bb-lvdone]');
      await p.waitForSelector('.bb-over-card');
      await p.waitForFunction(() => window.__posts.some(b => b.bb1 && b.bb1.m_mason && Object.values(b.bb1.m_mason).some(d => d && d.y === 2000)), null, {timeout: 4000});
      const plainRow = await p.evaluate(async () => { const BB = await import('/js/core/blitz-board.js'), r = BB.boardRows().find(x => x.key === 'm_mason'), doc = (await import('/js/core/daily.js')).LB.raw.find(d => d.id === 'doc-mason-shop');
        return {y: r.y, b: r.b || 0, stale: Object.values(doc.bb1.m_mason).find(d => d && d.y === 2000)}; });
      assert.ok(plainRow.y === 2000 && plainRow.b === 0 && plainRow.stale.b === 3, `a longer plain run: untagged, though the doc keeps the old b (${JSON.stringify(plainRow)})`);
      // a boosted run that isn't the day's best: boosted, no leaderboard promise
      await p.evaluate(async () => { const B = await import('/js/core/blitz.js'), r = B.load('m_mason'); B.save({...r, shop: {...r.shop, useHead: true, head: Math.max(1, r.shop.head)}}, 'm_mason'); });
      await p.click('[data-bb-play]');
      await until(p, "s.run && s.run.phase === 'run' && s.run.headYd > 0", 6000);
      await p.keyboard.press('Escape'); await p.click('[data-bb-quit]');
      await p.waitForSelector('.bb-over-card, .bb-up');
      if (await p.$('.bb-up')) await p.click('[data-bb-lvdone]');
      await p.waitForSelector('.bb-over-card');
      assert.equal(await p.$eval('.bb-over-card .bb-bst-note', e => e.textContent), 'Boosted by a Head Start', 'a boosted run that isn\'t the day\'s best makes no leaderboard promise');
      assert.equal(await p.evaluate(() => localStorage.getItem('gg-blitz:m_evan:v1')), null, "nothing on Evan's record");
      // the shop from the run's card (a Head Start bought), and Escape back: the card's banked coins are what's left
      await p.click('.bb-over-card [data-bb-shop]');
      await p.waitForSelector('.bb-shop-card');
      await p.click('[data-bb-stab="gear"]');
      await p.click('[data-bb-buy="head"]');
      await p.keyboard.press('Escape');
      await p.waitForSelector('.bb-over-card');
      const banked = await p.$$eval('.bb-over-card .bb-stats span', els => els.map(e => e.textContent));
      r = await rec();
      assert.ok(banked.some(t => t === `${r.coins.toLocaleString('en-US')}Coins banked`) && r.shop.head === 1, `the card's banked coins follow the shop (${banked}; ${r.coins})`);
      assert.ok(await p.$('.bb-over-card [data-bb-hs]'), 'and the Head Start bought is by Run it back');
      // a renamed guest's shop goes with their record (core/blitz.js moveRecord)
      const moved = await p.evaluate(async () => {
        const B = await import('/js/core/blitz.js');
        B.save({...B.load('g_a'), coins: 5, shop: {own: ['suit:royal', 'flame:gold'], suit: 'royal', flame: 'gold', mag: 1, head: 2, wind: 0, useHead: true}}, 'g_a');
        B.save({...B.load('g_b'), coins: 7, shop: {own: ['suit:teal'], suit: 'teal', flame: 'classic', mag: 2, head: 1, wind: 3, useHead: false}}, 'g_b');
        B.moveRecord('g_a', 'g_b');
        return B.load('g_b');
      });
      assert.ok(moved.coins === 12 && moved.shop.own.length === 3 && moved.shop.suit === 'teal' && moved.shop.flame === 'gold' && moved.shop.mag === 2 && moved.shop.head === 3 && moved.shop.wind === 3, `a moved record keeps both shops (${JSON.stringify(moved)})`);
      assert.deepEqual(errors, [], 'shop: no errors');
      await c.close();
    }
    // the shop on a small phone: its list scrolls, Back on screen
    {
      const {c, p, errors} = await phone('evan', {w: 320, h: 568});
      await c.addInitScript(() => localStorage.setItem('gg-blitz:m_evan:v1', JSON.stringify({best: 500, coins: 400, runs: 3, days: {}, shop: {own: [], suit: 'home', flame: 'classic', mag: 0, head: 2, wind: 1, useHead: true}})));
      await boot(p, '#/puzzles/blitz');
      await p.waitForSelector('.v-blitz .bb-title-card', {timeout: 20000});
      await hook(p);
      const clear = await st(p, s => ({card: s.el.querySelector('.bb-title-card').getBoundingClientRect().bottom, head: s.oy + (372 - 36 * 1.62 * 0.95) * s.sc, chip: !!s.el.querySelector('.bb-title-card [data-bb-hs]')}));
      assert.ok(clear.chip && clear.card <= clear.head, `320 x 568 with a Head Start held: the title card clears him (${JSON.stringify(clear)})`);
      await p.click('[data-bb-shop]');
      await p.waitForSelector('.bb-shop-card');
      await p.click('[data-bb-stab="suits"]');
      const box = await p.evaluate(() => { const r = e => document.querySelector(e).getBoundingClientRect(), L = document.querySelector('[data-bb-shoprows]');
        return {back: r('[data-bb-shop-done]').bottom, H: innerHeight, card: [r('.bb-shop-card').left, r('.bb-shop-card').right], W: innerWidth, scrolls: L.scrollHeight > L.clientHeight + 10, sx: document.scrollingElement.scrollWidth}; });
      assert.ok(box.back <= box.H && box.card[0] >= 0 && box.card[1] <= box.W && box.scrolls && box.sx <= box.W, `320 x 568: the shop fits, its list scrolls (${JSON.stringify(box)})`);
      await shot(p, '33-shop-small');
      // the gear's names show whole (how many are held, the magnet's level)
      await p.click('[data-bb-stab="gear"]');
      const names = await p.$$eval('.bb-item-nm b', els => els.map(e => [e.textContent, e.scrollWidth <= e.clientWidth + 1]));
      assert.ok(names.length === 3 && names.every(([, ok]) => ok), `320: the gear's names show whole (${JSON.stringify(names)})`);
      await p.click('[data-bb-shop-done]');
      await p.waitForSelector('.bb-title-card');
      // the leader's line by Leaderboard shows whole (it may take two lines)
      const lead = await p.$eval('[data-bb-place]', el => { el.textContent = 'Leader: Ryan Stewart 14,450'; return [el.scrollHeight, el.clientHeight]; });
      assert.ok(lead[0] <= lead[1] + 1, `320: the leader's line shows whole (${lead})`);
      // the run's card at 320 with a Head Start held (one, then 99): everything on it fits, Leave too
      await st(p, s => { s.touch = false; });
      await p.click('[data-bb-play]');
      await until(p, "s.run && s.run.phase === 'run'", 6000);
      await p.keyboard.press('Escape');
      await p.click('[data-bb-quit]');
      await p.waitForSelector('.bb-over-card');
      for (const n of [1, 99]) {
        await p.evaluate(async n => { const B = await import('/js/core/blitz.js'), r = B.load('m_evan'); B.save({...r, shop: {...r.shop, head: n}}, 'm_evan'); }, n);
        await p.click('.bb-over-card [data-bb-shop]'); await p.waitForSelector('.bb-shop-card'); await p.click('[data-bb-shop-done]'); await p.waitForSelector('.bb-over-card');
        const over = await p.evaluate(() => { const r = e => document.querySelector(e).getBoundingClientRect(), go = document.querySelector('.bb-over-card [data-bb-play] span');
          return {card: r('.bb-over-card').right, leave: r('.bb-over-card [data-back]').right, chip: !!document.querySelector('.bb-over-card [data-bb-hs]'), W: innerWidth, go: go.scrollWidth <= go.clientWidth + 1}; });
        assert.ok(over.chip && over.card <= over.W && over.leave <= over.W && over.go, `320, ${n} Head Starts held: the run's card fits (${JSON.stringify(over)})`);
      }
      await shot(p, '34-over-small');
      assert.deepEqual(errors, [], 'small shop: no errors');
      await c.close();
    }
    // ---- challenges and levels (Dec 1 2026, Evan: "Add challenges to level up"): three at a time, XP by tier, levels that pay
    {
      const {c, p, errors} = await phone('mason');
      await boot(p, '#/puzzles/blitz');
      await p.waitForSelector('.v-blitz .bb-title-card', {timeout: 20000});
      await hook(p);
      await lbOff(p);
      await standIn(p, 'doc-mason');
      const ann = () => p.evaluate(() => (document.getElementById('announcer') || {}).textContent || '');
      const chRec = () => p.evaluate(async () => (await import('/js/core/blitz.js')).load('m_mason'));
      // a first-timer: Walk-On, the how-to and no list; the first stat is still the best yards
      const t0 = await p.evaluate(() => ({cell: document.querySelector('.bb-title-card [data-bb-goals]').getAttribute('aria-label'), how: !!document.querySelector('.bb-title-card .bb-how'),
        list: !!document.querySelector('.bb-chl'), best: document.querySelector('.bb-title-card .bb-stats b').textContent}));
      assert.ok(t0.cell === 'Level 1, Walk-On: 0 of 200 XP to level 2. Challenges' && t0.how && !t0.list && t0.best === '0', `a first-timer's title (${JSON.stringify(t0)})`);
      // a run: the starter three; a challenge reached mid-run shows once, a toast under the floor line
      await st(p, s => { s.touch = false; s.__played = []; const o = s.snd.play.bind(s.snd); s.snd.play = (n, x) => { s.__played.push(n); return o(n, x); }; });
      await p.click('[data-bb-play]');
      await until(p, "s.run && s.run.phase === 'run'", 6000);
      const starter = await st(p, s => s.goals.a.map(x => `${x.id}:${x.t}`).join());
      assert.equal(starter, 'drive:1,grab:1,dodge:1', 'the starter three');
      await st(p, s => { s.run.p.inv = 1e9; s.run.defT = 1e9; s.run.nextTok = 1e12; s.run.nextAt = 1e12; s.run.ents = []; s.run.tally.dodge = 3; });
      await until(p, "s.el.querySelector('[data-bb-done]').classList.contains('is-on')", 3000);
      const toast = await st(p, s => { const r = s.el.querySelector('[data-bb-done] .bb-done-p').getBoundingClientRect(); return {top: r.top, bottom: r.bottom, floor: s.oy + 372 * s.sc, H: innerHeight,
        text: s.el.querySelector('[data-bb-done] .sr-only').textContent, played: s.__played.filter(n => n === 'goal').length}; });
      assert.ok(toast.top >= toast.floor && toast.bottom <= toast.H && toast.text === 'Challenge done: Dodge 3 flaming footballs in one run. 100 XP.' && toast.played === 1, `the toast (${JSON.stringify(toast)})`);
      await shot(p, '40-toast');
      await st(p, s => { s.run.tally.dodge = 4; });
      await p.waitForTimeout(700);
      assert.equal(await st(p, s => s.__played.filter(n => n === 'goal').length + s.toastQ.length), 1, 'a challenge shows once');
      // a skim, with no skim challenge open: no cue
      await st(p, s => { s.run.ev.push({k: 'skim'}); });
      await p.waitForTimeout(100);
      assert.equal(await st(p, s => s.__played.includes('skim')), false, 'no skim cue without a skim challenge');
      // Pause: this run against the three
      await p.keyboard.press('Escape');
      const pz = await p.$$eval('.bb-pause-card .bb-g', els => els.map(e => [e.dataset.bbG, e.classList.contains('is-done'), e.querySelector('.bb-g-v').textContent]));
      assert.ok(pz.length === 3 && pz[0][0] === 'drive' && !pz[0][1] && /^\d+\/250$/.test(pz[0][2]) && pz[1].join() === 'grab,false,0/30' && pz[2].join() === 'dodge,true,3/3', `Pause shows this run (${JSON.stringify(pz)})`);
      // the run ends with all three done: 300 XP, level 2 (Camp Body: 200 coins), its card first
      await st(p, s => { s.run.dist = 260 * 12; s.run.tally.c = 31; });
      const coins0 = (await chRec()).coins;
      await p.click('[data-bb-quit]');
      await p.waitForSelector('.bb-up');
      await p.waitForTimeout(150);
      const up = await p.evaluate(() => ({h: document.querySelector('.bb-up-h').textContent, focus: document.activeElement && document.activeElement.hasAttribute('data-bb-lvdone'), rows: [...document.querySelectorAll('.bb-up-r b')].map(b => b.textContent)}));
      const r1 = await chRec();
      assert.ok(up.h === 'Camp Body' && up.focus && up.rows.join() === '+200 coins', `the level-up card (${JSON.stringify(up)})`);
      assert.ok(r1.ch.xp === 300 && r1.ch.lv === 2 && r1.coins === coins0 + 200 && r1.runs === 1, `300 XP, level 2 paid (${JSON.stringify(r1.ch)}, ${r1.coins})`);
      assert.ok(r1.ch.a.every((x, i) => x && !['drive', 'grab', 'dodge'].includes(x.id) && x.p === 0) && r1.ch.last.join() === 'drive,grab,dodge', `three new ones, none just finished (${JSON.stringify(r1.ch)})`);
      assert.equal(await ann(), 'Level up! Level 2, Camp Body. 200 coins. 260 yards, 0 coins, a new best. 3 challenges done, 300 XP.', 'the level up is read out');
      assert.ok((await st(p, s => s.__played)).includes('level'), 'the level-up sound');
      await shot(p, '41-level-up');
      // Continue: the run's card, Run it back focused, the block: +300 XP, 3 done, three NEW
      await p.click('[data-bb-lvdone]');
      await p.waitForSelector('.bb-over-card');
      await p.waitForTimeout(150);
      const blk = await p.evaluate(() => ({focus: document.activeElement && document.activeElement.hasAttribute('data-bb-play'), head: document.querySelector('.bb-gr-h small').textContent,
        done: document.querySelector('.bb-gr-done span[aria-hidden]').textContent, news: document.querySelectorAll('.bb-gr .bb-new').length}));
      assert.ok(blk.focus && blk.head === '+300 XP · 100/300' && /^3 done: /.test(blk.done) && blk.news === 3, `the run's card's challenges (${JSON.stringify(blk)})`);
      assert.match(await p.$eval('.bb-gr-done .sr-only', e => e.textContent), /^Done this run: Go 250 yards in one run; Grab 30 coins in one run; Dodge 3 flaming footballs in one run\. 300 XP\.$/, 'what was done is read out in full');
      await shot(p, '42-over-challenges');
      // the level goes on the board under Mason's own key, once; his row reads Lv 2
      await p.waitForFunction(() => window.__posts.some(b => b.bb1 && b.bb1.m_mason && b.bb1.m_mason.lv), null, {timeout: 4000});
      const lvPost = await p.evaluate(() => window.__posts.filter(b => b.bb1 && b.bb1.m_mason && b.bb1.m_mason.lv).map(b => b.bb1.m_mason.lv.l));
      assert.deepEqual(lvPost, [2], 'the level posted once');
      await p.click('.bb-over-card [data-bb-board]'); await p.waitForSelector('.bb-board-card .bb-r');
      const rows = await p.$$eval('.bb-board-card .bb-r', els => els.map(e => [e.querySelector('.bb-r-nm b').textContent, e.querySelector('.bb-r-nm small').textContent, e.getAttribute('aria-label')]));
      const mine = rows.find(r => /^Mason/.test(r[0])), evan = rows.find(r => /^Evan/.test(r[0]));
      assert.ok(mine && /^Lv 2 · /.test(mine[1]) && /Mason, you, level 2:/.test(mine[2]) && evan && !/Lv/.test(evan[1]), `rows show the level (${JSON.stringify(rows)})`);
      await p.click('[data-bb-board-done]'); await p.waitForSelector('.bb-over-card');
      await p.evaluate(async () => { await (await import('/js/core/blitz-board.js')).autoPost(); });
      assert.equal(await p.evaluate(() => window.__posts.filter(b => b.bb1 && b.bb1.m_mason && b.bb1.m_mason.lv).length), 1, 'and not again');
      // the Challenges card from the run's card: the tabs (arrows), Levels at the level, a swap (two taps), Back to the header
      await p.click('.bb-over-card [data-bb-goals]');
      await p.waitForSelector('.bb-goals-card');
      await p.waitForTimeout(100);
      assert.ok(await p.evaluate(() => document.activeElement && document.activeElement.dataset.bbGtab === 'goals'), 'the selected tab is focused');
      await p.keyboard.press('ArrowRight');
      const lv = await p.evaluate(() => { const L = document.querySelector('[data-bb-goalrows]'), now = L.querySelector('[data-bb-lvnow]'), a = L.getBoundingClientRect(), b = now.getBoundingClientRect();
        return {tab: document.activeElement.dataset.bbGtab, rows: L.querySelectorAll('.bb-item').length, now: now.textContent, inView: b.top >= a.top - 1 && b.bottom <= a.bottom + 1}; });
      assert.ok(lv.tab === 'levels' && lv.rows === 20 && /Camp Body/.test(lv.now) && lv.inView, `Levels, at the level (${JSON.stringify(lv)})`);
      await shot(p, '43-levels');
      await p.keyboard.press('ArrowLeft');
      const before = (await chRec()).ch;
      const lbl = i => p.$eval(`[data-bb-swap="${i}"]`, b => [b.textContent, b.getAttribute('aria-label'), b.dataset.armed || '']);
      const rest0 = await lbl(0);
      await p.click('[data-bb-swap="0"]'); await p.click('[data-bb-swap="1"]');
      const two = [await lbl(0), await lbl(1)];
      assert.ok(two[0].join('|') === rest0.join('|') && two[1][0] === 'Sure?' && two[1][2] === '1', `arming one swap puts the other back (${JSON.stringify(two)})`);
      await p.waitForTimeout(3300);
      const reset = await lbl(1);
      assert.ok(reset[0] === 'Swap' && /^Swap .+ for another challenge$/.test(reset[1]) && !reset[2], `an armed swap goes back after 3 s, its label too (${JSON.stringify(reset)})`);
      assert.equal(JSON.stringify((await chRec()).ch), JSON.stringify(before), 'nothing swapped');
      await p.click('[data-bb-swap="1"]');
      assert.equal(await p.$eval('[data-bb-swap="1"]', b => b.textContent), 'Sure?', 'a swap asks first');
      await p.click('[data-bb-swap="1"]');
      const after = (await chRec()).ch;
      const sw = await p.evaluate(() => ({fresh: !!document.querySelector('[data-bb-gitem="1"].is-new'), used: [...document.querySelectorAll('.bb-swap')].every(b => b.disabled && b.textContent === 'Swapped today')}));
      assert.ok(after.a[1].id !== before.a[1].id && after.last[1] === before.a[1].id && after.sw > 0 && after.a[0].id === before.a[0].id && sw.fresh && sw.used, `a swap (${JSON.stringify({before, after, sw})})`);
      assert.match(await ann(), /^Swapped\. New challenge: /, 'the swap is read out');
      await shot(p, '44-swapped');
      await p.keyboard.press('Escape');
      await p.waitForSelector('.bb-over-card'); await p.waitForTimeout(100);
      assert.ok(await p.evaluate(() => document.activeElement && document.activeElement.hasAttribute('data-bb-goals')), 'Escape: back, the level focused');
      // a swap the phone can't save changes nothing (the day's swap given back to try)
      await p.evaluate(async () => { const B = await import('/js/core/blitz.js'), r = B.load('m_mason'); B.save({...r, ch: {...r.ch, sw: 0}}, 'm_mason'); });
      await p.click('.bb-over-card [data-bb-goals]'); await p.waitForSelector('.bb-goals-card [data-bb-swap="0"]:not([disabled])');
      const kept = await p.evaluate(() => localStorage.getItem('gg-blitz-ch:m_mason:v1'));
      await p.evaluate(() => { window.__set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (/^gg-blitz-ch:/.test(k)) throw new Error('full'); return window.__set.call(this, k, v); }; });
      await p.click('[data-bb-swap="0"]'); await p.click('[data-bb-swap="0"]');
      await p.evaluate(() => { Storage.prototype.setItem = window.__set; });
      assert.equal(await p.evaluate(() => localStorage.getItem('gg-blitz-ch:m_mason:v1')), kept, 'a swap the phone refuses changes nothing');
      await p.click('[data-bb-goals-done]'); await p.waitForSelector('.bb-over-card');
      // Silver Streak: "Level 5" in the shop, never for sale
      await p.click('.bb-over-card [data-bb-shop]'); await p.waitForSelector('.bb-shop-card');
      await p.click('[data-bb-stab="suits"]');
      const lock = await p.$eval('[data-bb-item="suit:silver"]', li => ({tag: (li.querySelector('.bb-tag.is-lock') || {}).textContent, buy: !!li.querySelector('[data-bb-buy]'), line: li.querySelector('small').textContent}));
      assert.ok(lock.tag === 'Level 5' && !lock.buy && lock.line === 'Unlocks at level 5', `a level look is locked (${JSON.stringify(lock)})`);
      await p.click('[data-bb-shop-done]'); await p.waitForSelector('.bb-over-card');
      // level 5: the run that crosses it pays 350 coins and unlocks Silver Streak; Wear puts it on (his red goes silver)
      await p.evaluate(async () => { const B = await import('/js/core/blitz.js'), r = B.load('m_mason'); B.save({...r, ch: {v: 1, xp: 1390, lv: 4, n: 9, sw: 0, a: [{id: 'drive', t: 2, p: 0}, {id: 'grab', t: 2, p: 0}, {id: 'air', t: 2, p: 0}], last: ['', '', '']}}, 'm_mason'); });
      await p.click('[data-bb-play]');
      await until(p, "s.run && s.run.phase === 'run'", 6000);
      await st(p, s => { s.run.p.inv = 1e9; s.run.dist = 510 * 12; });
      await p.keyboard.press('Escape'); await p.click('[data-bb-quit]');
      await p.waitForSelector('.bb-up');
      const up5 = await p.evaluate(() => ({h: document.querySelector('.bb-up-h').textContent, rows: [...document.querySelectorAll('.bb-up-r b')].map(b => b.textContent), wear: !!document.querySelector('[data-bb-lvwear="suit:silver"]')}));
      assert.ok(up5.h === 'Special Teams' && up5.rows.join() === '+350 coins,Silver Streak' && up5.wear, `level 5's card (${JSON.stringify(up5)})`);
      await p.focus('[data-bb-lvwear="suit:silver"]'); await p.keyboard.press('Enter');
      assert.ok(await p.evaluate(() => !!(document.activeElement && document.activeElement.closest('.bb-up'))), 'Wear: focus stays in the card');
      const silver = await p.evaluate(async () => {
        const B = await import('/js/core/blitz.js'), SP = await import('/js/views/blitz-sprites.js');
        await SP.loadAll();
        const reds = c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200 && d[i] > 140 && d[i + 1] < 70 && d[i + 2] < 70) n++; return n; };
        const plain = await new Promise(res => { const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; c.getContext('2d').drawImage(im, 0, 0); res(c); }; im.src = 'img/blitz/sprites/runner-v4.webp'; });
        return {suit: B.load('m_mason').shop.suit, red: reds(SP.suitImage('runner')), was: reds(plain), on: !!document.querySelector('.bb-up-r .bb-tag.is-on')};
      });
      assert.ok(silver.suit === 'silver' && silver.red < silver.was / 10 && silver.on, `Silver Streak on: his red is gone (${JSON.stringify(silver)})`);
      await shot(p, '45-level-5');
      // Escape goes on to the run's card too
      await p.keyboard.press('Escape');
      await p.waitForSelector('.bb-over-card');
      // a run banked by a phone that can't save: a note, nothing changed, no level card
      await p.evaluate(async () => { const B = await import('/js/core/blitz.js'), r = B.load('m_mason'); B.save({...r, ch: {...r.ch, xp: 2990}}, 'm_mason'); });
      const snap = await p.evaluate(() => ['gg-blitz:m_mason:v1', 'gg-blitz-shop:m_mason:v1', 'gg-blitz-ch:m_mason:v1'].map(k => localStorage.getItem(k)));
      await p.click('[data-bb-play]');
      await until(p, "s.run && s.run.phase === 'run'", 6000);
      await st(p, s => { s.run.p.inv = 1e9; s.run.dist = 2600 * 12; s.run.tally.c = 400; });
      await p.evaluate(() => { Storage.prototype.setItem = function (k, v) { if (/^gg-blitz/.test(k)) throw new Error('full'); return window.__set.call(this, k, v); }; });
      await p.keyboard.press('Escape'); await p.click('[data-bb-quit]');
      await p.waitForSelector('.bb-over-card');
      await p.evaluate(() => { Storage.prototype.setItem = window.__set; });
      const failed = await p.evaluate(() => ({note: document.querySelector('.bb-gr .bb-note').textContent, keys: ['gg-blitz:m_mason:v1', 'gg-blitz-shop:m_mason:v1', 'gg-blitz-ch:m_mason:v1'].map(k => localStorage.getItem(k)), up: !!document.querySelector('.bb-up')}));
      assert.ok(/couldn’t save this run/.test(failed.note) && !failed.up && failed.keys.every((k, i) => k === snap[i]), `a refused bank changes nothing (${failed.note})`);
      // a toast still queued when he's hit never comes on in the tumble
      await p.click('[data-bb-play]');
      await until(p, "s.run && s.run.phase === 'run'", 6000);
      await st(p, async s => {
        const CH = await import('/js/core/blitz-challenges.js');
        s.goals = CH.state({v: 1, xp: 0, lv: 1, n: 0, a: [null, null, null]}, 'm_mason'); s.goalsShown = new Set(); s.__played = [];
        s.run.p.inv = 1e9; s.run.defT = 1e9; s.run.nextAt = s.run.nextTok = 1e12; s.run.ents = []; s.run.tally.dodge = 3; s.run.tally.c = 31;
      });
      await until(p, "s.toastOn && s.toastQ.length === 1", 3000);
      await st(p, async s => { const B = await import('/js/core/blitz.js'), r = s.run; r.p.inv = 0; r.wind = 0; r.ents.push({k: 'zap', x: r.x + B.playerX(r.vw), y: r.p.y - 30, len: 200, ang: Math.PI / 2, spin: 0, t0: r.t}); });
      await p.waitForSelector('.bb-over-card, .bb-up', {timeout: 9000});
      assert.equal(await st(p, s => s.__played.filter(n => n === 'goal').length), 1, 'no toast (nor its chime) in the tumble');
      if (await p.$('.bb-up')) await p.click('[data-bb-lvdone]');
      await p.waitForSelector('.bb-over-card');
      // a run started as Mason, the phone switched to Evan in another tab mid-run: Mason's challenges count it
      await p.evaluate(async () => { const B = await import('/js/core/blitz.js'), r = B.load('m_mason'); B.save({...r, ch: {...r.ch, xp: 1540}}, 'm_mason'); }); // (the XP the refused run would have crossed with, back)
      const runs0 = (await chRec()).runs;
      await p.click('[data-bb-play]');
      await until(p, "s.run && s.run.phase === 'run'", 6000);
      await p.evaluate(() => { localStorage.setItem('gg-release-3.0:evan', '1'); localStorage.setItem('gg-me', 'evan'); window.dispatchEvent(new StorageEvent('storage', {key: 'gg-me', newValue: 'evan'})); });
      await p.waitForTimeout(300);
      await p.keyboard.press('Escape'); await p.click('[data-bb-quit]');
      await p.waitForSelector('.bb-over-card');
      const sw2 = await p.evaluate(() => ({mason: JSON.parse(localStorage.getItem('gg-blitz:m_mason:v1')).runs, evan: ['gg-blitz:m_evan:v1', 'gg-blitz-ch:m_evan:v1'].map(k => localStorage.getItem(k))}));
      assert.ok(sw2.mason === runs0 + 1 && sw2.evan.every(v => v === null), `the run is Mason's (${JSON.stringify(sw2)})`);
      assert.deepEqual(errors, [], 'challenges: no errors');
      await c.close();
    }
    // the level-up card on a short desktop window: its rewards scroll, Continue stays on screen and clickable
    for (const [w, h] of [[1280, 440], [1024, 400]]) {
      const ctx = await b.newContext({viewport: {width: w, height: h}, serviceWorkers: 'block'});
      await ctx.route('https://**/*', r => r.abort());
      await ctx.addInitScript(() => { localStorage.setItem('gg-me', 'evan'); localStorage.setItem('gg-welcome', '1'); localStorage.setItem('gg-release-3.0:evan', '1'); sessionStorage.setItem('gg-skip-title', '1');
        if (!localStorage.getItem('gg-blitz-ch:m_evan:v1')) { localStorage.setItem('gg-blitz:m_evan:v1', JSON.stringify({best: 900, coins: 10, runs: 30, days: {}}));
          localStorage.setItem('gg-blitz-ch:m_evan:v1', JSON.stringify({v: 1, xp: 7690, lv: 11, n: 30, sw: 0, a: [{id: 'drive', t: 4, p: 0}, {id: 'grab', t: 4, p: 0}, {id: 'dodge', t: 4, p: 0}], last: ['', '', '']})); } });
      const q = await ctx.newPage(), errs = [];
      q.on('pageerror', e => errs.push(e.message));
      await boot(q, '#/puzzles/blitz');
      await q.waitForSelector('.v-blitz .bb-title-card', {timeout: 20000});
      await hook(q);
      await q.click('[data-bb-play]');
      await until(q, "s.run && s.run.phase === 'run'", 6000);
      await st(q, s => { s.run.p.inv = 1e9; s.run.dist = 1600 * 12; });
      await q.keyboard.press('Escape'); await q.click('[data-bb-quit]');
      await q.waitForSelector('.bb-up'); await q.waitForTimeout(300);
      const cont = await q.evaluate(() => { const b = document.querySelector('[data-bb-lvdone]').getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2, hit = document.elementFromPoint(x, y);
        return {bottom: b.bottom, H: innerHeight, hit: !!(hit && hit.closest('[data-bb-lvdone]')), rows: document.querySelectorAll('.bb-up-r .bb-item').length}; });
      assert.ok(cont.bottom <= cont.H && cont.hit && cont.rows === 3, `${w} x ${h}: the level-up card's Continue is on screen (${JSON.stringify(cont)})`);
      await shot(q, `47-level-${w}x${h}`);
      assert.deepEqual(errs, [], `${w} x ${h} level card: no errors`);
      await ctx.close();
    }
    // challenges on a small phone and a turned one: the title clears him (a returning player, a two-line leader line, a Head
    // Start held), every title fits its cell, and the run's card shows every challenge whole at its hardest tier
    for (const [w, h, rot] of [[320, 568], [360, 640], [375, 667], [375, 812], [390, 844], [568, 320, true], [1280, 800]]) {
      const {c, p, errors} = await phone('evan', {w, h});
      await c.addInitScript(() => { if (!localStorage.getItem('gg-blitz:m_evan:v1')) { localStorage.setItem('gg-blitz:m_evan:v1', JSON.stringify({best: 900, coins: 400, runs: 5, days: {}}));
        localStorage.setItem('gg-blitz-shop:m_evan:v1', JSON.stringify({own: [], suit: 'home', flame: 'classic', mag: 0, head: 2, wind: 0, useHead: true})); } });
      await boot(p, '#/puzzles/blitz');
      await p.waitForSelector('.v-blitz .bb-title-card', {timeout: 20000});
      await hook(p);
      await p.$eval('[data-bb-place]', el => { el.textContent = 'Leader: Ryan Younggreen 12,345'; });
      const clear = await st(p, s => ({card: s.el.querySelector('.bb-title-card').getBoundingClientRect().bottom, head: s.oy + (372 - 36 * 1.62 * 0.95) * s.sc, list: !!s.el.querySelector('.bb-chl') && getComputedStyle(s.el.querySelector('.bb-chl')).display !== 'none'}));
      assert.ok(clear.card <= clear.head, `${w} x ${h}: the title card clears him (${JSON.stringify(clear)})`);
      if (w === 320) {
        const long = [];
        for (let L = 1; L <= 21; L++) {
          await p.evaluate(async L => { const B = await import('/js/core/blitz.js'), CH = await import('/js/core/blitz-challenges.js'), r = B.load('m_evan');
            B.save({...r, ch: {...r.ch, lv: L, xp: CH.xpAt(L)}}, 'm_evan'); window.dispatchEvent(new StorageEvent('storage', {key: 'gg-me', newValue: 'evan'})); }, L);
          await p.waitForTimeout(60);
          const fit = await p.$eval('.bb-lvl-t b', b => [b.textContent, b.scrollWidth <= b.clientWidth + 1]);
          if (!fit[1]) long.push(fit[0]);
        }
        assert.deepEqual(long, [], '320: every title fits the level cell');
        // every challenge at tier 5, three at a time, whole on the run's card
        const cut = [];
        for (const trio of [['drive', 'grab', 'dodge'], ['haul', 'purse', 'skim'], ['sweep', 'dodges', 'rides'], ['wrecks', 'lines', 'air'], ['hops', 'turf', 'haul']]) {
          await p.evaluate(async trio => { const B = await import('/js/core/blitz.js'), r = B.load('m_evan'); B.save({...r, ch: {v: 1, xp: 17300, lv: 20, n: 40, sw: 0, a: trio.map(id => ({id, t: 5, p: 0})), last: ['', '', '']}}, 'm_evan'); }, trio);
          await p.click('[data-bb-play]');
          await until(p, "s.run && s.run.phase === 'run'", 6000);
          await p.keyboard.press('Escape'); await p.click('[data-bb-quit]');
          await p.waitForSelector('.bb-over-card');
          cut.push(...await p.$$eval('.bb-gr .bb-g-w b', els => els.filter(b => b.scrollWidth > b.clientWidth + 1).map(b => b.textContent)));
          await p.click('.bb-over-card [data-back]').catch(() => {});
          await boot(p, '#/puzzles/blitz'); await p.waitForSelector('.v-blitz .bb-title-card', {timeout: 20000}); await hook(p);
        }
        assert.deepEqual(cut, [], '320: every challenge shows whole on the run\'s card');
      }
      // the run's card (one done) clears the HUD; on a short screen its stats give way
      await p.evaluate(async () => { const B = await import('/js/core/blitz.js'), r = B.load('m_evan'); B.save({...r, ch: {v: 1, xp: 0, lv: 1, n: 5, sw: 0, a: [{id: 'drive', t: 1, p: 0}, {id: 'grab', t: 1, p: 0}, {id: 'dodge', t: 1, p: 0}], last: ['', '', '']}}, 'm_evan'); });
      await p.click('[data-bb-play]');
      await until(p, "s.run && s.run.phase === 'run'", 6000);
      await st(p, s => { s.run.p.inv = 1e9; s.run.dist = 620 * 12; }); // (a Head Start's 300 don't count: past it, 320 of his own)
      await p.keyboard.press('Escape'); await p.click('[data-bb-quit]');
      await p.waitForSelector('.bb-over-card'); await p.waitForTimeout(400);
      const card = await p.evaluate(() => { const r = e => document.querySelector(e).getBoundingClientRect(), g = r('[data-bb]'); return {top: r('.bb-over-card').top, bottom: r('.bb-over-card').bottom, hud: r('.bb-hud').bottom, H: g.bottom,
        stats: getComputedStyle(document.querySelector('.bb-over-card .bb-stats')).display, done: !!document.querySelector('.bb-gr-done'), back: r('.bb-over-card [data-back]').right, W: g.right}; });
      assert.ok(card.top >= card.hud + 4 && card.bottom <= card.H && card.done && card.back <= card.W && (h > 660 || rot || card.stats === 'none'), `${w} x ${h}: the run's card fits (${JSON.stringify(card)})`);
      await shot(p, `46-over-${w}x${h}`);
      assert.deepEqual(errors, [], `${w} x ${h}: no errors`);
      await c.close();
    }
    // ---- one run a day (Dec 2 2026, Evan: "Make the blitz breakout game mode a daily game"): the run's card has no Run it
    // back, the title says today's run is in with the countdown, a new day brings Break out back, a run left behind (the
    // page gone mid-run) counts where it got to, leaving mid-run banks it, a run on another phone (the board) counts
    {
      const {c, p, errors} = await phone('mason', {w: 320, h: 568});
      await c.clock.install({time: new Date(2026, 11, 3, 12)}); await c.clock.resume();
      await boot(p, '#/puzzles/blitz');
      await p.waitForSelector('.v-blitz .bb-title-card', {timeout: 20000});
      await hook(p, false);
      await lbOff(p); await standIn(p, 'doc-mason');
      assert.match(await p.$eval('.bb-title-card .bb-kick', el => el.textContent), /^ONE RUN A DAY/, 'the title says one run a day');
      await p.click('[data-bb-play]');
      await until(p, "s.run && s.run.phase === 'run'", 6000);
      await st(p, s => { s.run.p.inv = 1e9; s.run.ents = []; s.run.nextAt = s.run.nextTok = 1e12; s.run.defT = 1e9; s.run.dist = 240 * 12; });
      // begun (the day's marker), and kept as it goes
      await p.waitForFunction(() => { const v = JSON.parse(localStorage.getItem('gg-blitz-day:m_mason:v1') || 'null'); return !!v && v.n === 3 && v.y >= 240 && !v.done; }, null, {timeout: 5000});
      await p.keyboard.press('Escape'); await p.click('[data-bb-quit]');
      await p.waitForSelector('.bb-over-card');
      await p.waitForFunction(() => document.activeElement && document.activeElement.hasAttribute('data-bb-leave'), null, {timeout: 2000}).catch(() => {});
      const over = await p.evaluate(() => ({again: !!document.querySelector('.bb-over-card [data-bb-play]'), next: (document.querySelector('.bb-over-card .bb-next') || {}).textContent || '',
        leave: !!document.querySelector('.bb-over-card [data-bb-leave]'), focus: !!document.activeElement && document.activeElement.hasAttribute('data-bb-leave'),
        mark: JSON.parse(localStorage.getItem('gg-blitz-day:m_mason:v1')), rec: JSON.parse(localStorage.getItem('gg-blitz:m_mason:v1'))}));
      assert.ok(!over.again && over.leave && over.focus, `the run's card: no Run it back, Leave focused (${JSON.stringify(over)})`);
      assert.match(over.next.trim(), /^Next run in 1[12]h \d+m$/, `the next run's countdown (${over.next})`);
      assert.ok(over.mark.done === 1 && over.rec.days[3] && over.rec.days[3].y >= 240 && over.rec.runs === 1, `banked once, the day's marker done (${JSON.stringify(over)})`);
      await p.waitForFunction(() => window.__posts.length === 1, null, {timeout: 4000});
      // Share resolves rank when tapped, without delaying the base score for the leaderboard.
      const share = '.bb-over-card [data-bb-share]';
      const score = await p.$eval('.bb-over-card .bb-yd b', el => el.textContent);
      const link = url + '/#/puzzles/blitz';
      await p.evaluate(() => {
        window.__shareCalls = []; window.__clipboard = [];
        Object.defineProperty(navigator, 'share', {configurable: true, value: async data => window.__shareCalls.push(data)});
        Object.defineProperty(navigator, 'clipboard', {configurable: true, value: {writeText: async text => window.__clipboard.push(text)}});
        window.__lb.ready = false;
      });
      const layout = await p.evaluate(() => {
        const all = ['[data-bb-share]', '[data-bb-leave]', '.bb-next'].map(sel => document.querySelector('.bb-over-card ' + sel).getBoundingClientRect());
        return all.every(r => r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight && r.width > 0 && r.height > 0);
      });
      assert.ok(layout, 'the share button, countdown and Leave all fit on a 320 x 568 phone');
      await p.tap(share);
      assert.deepEqual(await p.evaluate(() => __shareCalls.at(-1)), {text: 'Blitz Breakout • ' + score + ' yds. Beat me.', url: link});
      await p.evaluate(() => { window.__lb.ready = true; });
      await p.tap(share);
      assert.deepEqual(await p.evaluate(() => __shareCalls.at(-1)), {text: 'Blitz Breakout • ' + score + ' yds • #4 today. Beat me.', url: link});
      const originalYards = await p.evaluate(() => {
        const days = __lb.raw.find(d => d.id === 'doc-mason').bb1.m_mason;
        const was = days[3].y;
        days[3].y++;
        return was;
      });
      await p.tap(share);
      assert.equal(await p.evaluate(() => __shareCalls.at(-1).text), 'Blitz Breakout • ' + score + ' yds. Beat me.', 'a different ranked score cannot lend its rank');
      await p.evaluate(was => {
        __lb.raw.find(d => d.id === 'doc-mason').bb1.m_mason[3].y = was;
        Object.defineProperty(navigator, 'share', {value: async () => { throw new DOMException('Dismissed', 'AbortError'); }});
      }, originalYards);
      await p.tap(share);
      assert.deepEqual(await p.evaluate(() => __clipboard), [], 'dismissing native share does not copy');
      await p.evaluate(() => { Object.defineProperty(navigator, 'share', {value: undefined}); });
      await p.tap(share);
      await p.waitForFunction(() => window.__clipboard.length === 1);
      assert.deepEqual(await p.evaluate(() => __clipboard), ['Blitz Breakout • ' + score + ' yds • #4 today. Beat me. ' + link]);
      await shot(p, '50-daily-over');
      // Home: Blitz played today, at the end of Daily games, its tile today's scoreboard (titled Blitz Breakout, your
      // row's yards lit; Dec 3 2026) in place of its cover
      await p.click('.bb-over-card [data-bb-leave]');
      await p.waitForSelector('.dh [data-row="daily"] [data-dh-game="blitz"]', {state: 'attached', timeout: 20000});
      await p.waitForFunction(() => { const t = document.querySelector('.dh [data-row="daily"] [data-dh-game="blitz"]'), me = t && t.querySelector('.dh-sb-r.is-me .dh-sb-v'); return !!me && /^[\d,]+$/.test(me.textContent) && t.querySelector('.dh-sb-t').textContent === 'Blitz Breakout'; }, null, {timeout: 8000});
      const home = await p.evaluate(() => ({ids: [...document.querySelectorAll('.dh [data-row="daily"] [data-dh-game]')].map(e => e.dataset.dhGame), any: [...document.querySelectorAll('.dh [data-row="anytime"] [data-dh-game]')].map(e => e.dataset.dhGame)}));
      assert.ok(!home.any.includes('blitz') && home.any.every(id => id === 'dynasty' || id === 'keep'), `only Rivals and Keepfall play anytime (${JSON.stringify(home)})`);
      // back in: today's run is in, no Break out, and a press of Space starts nothing
      await p.evaluate(() => { location.hash = '#/puzzles/blitz'; });
      await p.waitForSelector('.v-blitz .bb-title-card .bb-today', {timeout: 20000});
      await hook(p, false);
      const title = await p.evaluate(() => ({kick: document.querySelector('.bb-title-card .bb-kick').textContent, play: !!document.querySelector('.bb-title-card [data-bb-play]'), today: document.querySelector('.bb-today').getAttribute('aria-label')}));
      assert.ok(/^TODAY’S RUN IS IN/.test(title.kick) && !title.play && /^Today’s run: \d+ yards, 4th of 4 today\. Next run in 1[12]h \d+m$/.test(title.today), `the title after today's run (${JSON.stringify(title)})`);
      await p.keyboard.press('Space'); await p.waitForTimeout(300);
      assert.equal(await st(p, s => s.mode), 'title', 'Space starts nothing once today’s run is in');
      await p.tap('.bb-title-card [data-bb-share]');
      await p.waitForFunction(() => window.__clipboard.length === 2);
      assert.deepEqual(await p.evaluate(() => __clipboard.slice(-1)), ['Blitz Breakout • ' + score + ' yds • #4 today. Beat me. ' + link], 'same score can be shared from the title after returning');
      await shot(p, '51-daily-title');
      // midnight: Break out comes back without a reload
      await p.clock.setSystemTime(new Date(2026, 11, 4, 0, 0, 5));
      await p.clock.runFor(16000);
      await p.waitForSelector('.bb-title-card [data-bb-play]', {timeout: 6000});
      // a run left behind: the page goes mid-run, and it counts where it got to
      await p.click('[data-bb-play]');
      await until(p, "s.run && s.run.phase === 'run'", 6000);
      await st(p, s => { s.run.p.inv = 1e9; s.run.ents = []; s.run.nextAt = s.run.nextTok = 1e12; s.run.defT = 1e9; s.run.dist = 130 * 12; });
      await p.waitForFunction(() => { const v = JSON.parse(localStorage.getItem('gg-blitz-day:m_mason:v1') || 'null'); return !!v && v.n === 4 && v.y >= 130; }, null, {timeout: 5000});
      await p.reload(); await p.waitForFunction(() => window.__ggBooted, null, {timeout: 30000});
      await p.waitForSelector('.v-blitz .bb-title-card .bb-today', {timeout: 20000});
      const left = await p.evaluate(() => ({mark: JSON.parse(localStorage.getItem('gg-blitz-day:m_mason:v1')), rec: JSON.parse(localStorage.getItem('gg-blitz:m_mason:v1')), play: !!document.querySelector('[data-bb-play]')}));
      assert.ok(left.mark.done === 1 && left.rec.days[4] && left.rec.days[4].y >= 130 && left.rec.runs === 2 && !left.play, `a run left behind counts (${JSON.stringify(left)})`);
      assert.equal(await p.locator('.bb-title-card [data-bb-share]').count(), 1, 'a completed run can still be shared after reload');
      assert.deepEqual(errors, [], 'one a day: no errors');
      await c.close();
    }
    // leaving mid-run banks it there and then
    {
      const {c, p, errors} = await phone('mason');
      await c.clock.install({time: new Date(2026, 11, 3, 12)}); await c.clock.resume();
      await boot(p, '#/puzzles/blitz');
      await p.waitForSelector('.v-blitz .bb-title-card [data-bb-play]', {timeout: 20000});
      await hook(p, false);
      await p.click('[data-bb-play]');
      await until(p, "s.run && s.run.phase === 'run'", 6000);
      await st(p, s => { s.run.p.inv = 1e9; s.run.ents = []; s.run.nextAt = s.run.nextTok = 1e12; s.run.defT = 1e9; s.run.dist = 300 * 12; });
      await p.evaluate(() => { location.hash = '#/puzzles'; });
      await p.waitForFunction(() => !document.documentElement.classList.contains('is-blitz'), null, {timeout: 5000});
      const gone = await p.evaluate(() => ({mark: JSON.parse(localStorage.getItem('gg-blitz-day:m_mason:v1')), rec: JSON.parse(localStorage.getItem('gg-blitz:m_mason:v1'))}));
      assert.ok(gone.mark.done === 1 && gone.rec.days[3] && gone.rec.days[3].y >= 300 && gone.rec.runs === 1, `leaving mid-run banks it (${JSON.stringify(gone)})`);
      assert.deepEqual(errors, [], 'leaving mid-run: no errors');
      await c.close();
    }
    // a run on another phone (the board has Evan's 900 today, this phone nothing): today's run is in
    {
      const {c, p, errors} = await phone('evan');
      await c.clock.install({time: new Date(2026, 11, 3, 12)}); await c.clock.resume();
      await boot(p, '#/puzzles/blitz');
      await p.waitForSelector('.v-blitz .bb-title-card [data-bb-play]', {timeout: 20000});
      await hook(p, false);
      await lbOff(p); await standIn(p, 'doc-evan2');
      await p.waitForSelector('.bb-title-card .bb-today', {timeout: 4000});
      const other = await p.evaluate(() => ({play: !!document.querySelector('.bb-title-card [data-bb-play]'), v: document.querySelector('.bb-today-v').textContent, label: document.querySelector('.bb-today').getAttribute('aria-label')}));
      assert.ok(!other.play && /^900YDS · OTHER PHONE$/.test(other.v) && /on another phone/.test(other.label), `played on another phone (${JSON.stringify(other)})`);
      await p.evaluate(async () => {
        window.__otherShare = null;
        Object.defineProperty(navigator, 'share', {configurable: true, value: async data => { window.__otherShare = data; }});
      });
      await p.tap('.bb-title-card [data-bb-share]');
      assert.deepEqual(await p.evaluate(() => __otherShare), {text: 'Blitz Breakout • 900 yds • #1 today. Beat me.', url: url + '/#/puzzles/blitz'}, 'the owner can share a score posted from another phone');
      await shot(p, '52-daily-other-phone');
      // The app enters Test play via this same core switch; it must not expose a sharing action.
      await p.evaluate(async () => {
        (await import('/js/core/blitz.js')).setTest(true);
        (await import('/js/core/daily.js')).__dev.emit('lb', {why: 'snapshot'});
      });
      await p.waitForSelector('.bb-title-card [data-bb-play]');
      assert.equal(await p.locator('.bb-title-card [data-bb-share]').count(), 0);
      await p.click('.bb-title-card [data-bb-play]');
      await until(p, "s.run && s.run.phase === 'run'", 6000);
      await p.keyboard.press('Escape'); await p.click('[data-bb-quit]');
      await p.waitForSelector('.bb-over-card [data-bb-play]');
      assert.equal(await p.locator('.bb-over-card [data-bb-share]').count(), 0, 'Test play results never share');
      assert.deepEqual(errors, [], 'another phone: no errors');
      await c.close();
    }
    console.log('Blitz Breakout: all checks passed');
  } finally { await b.close(); srv.close(); }
})().catch(e => { console.error(e); process.exit(1); });
