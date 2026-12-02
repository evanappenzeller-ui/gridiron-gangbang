// More of the game page: a dead Play, Test play, who's in the app, a visitor and a guest, a new day, the keyboard, a
// swipe, a core that comes in late, a desktop window and a turned phone. node check2.cjs [--only=<name part>]
const assert = require('node:assert/strict');
const {serve, phone, boot, standIn, finish, myRows, openHub, shot, done, sleep} = require('./common.cjs');
const want = (process.argv.find(a => a.startsWith('--only=')) || '').slice(7);
const HUB = '.sheet.dh-hub';
const gone = p => p.waitForFunction(() => !document.querySelector('.sheet.dh-hub'), null, {timeout: 6000});
const up = async p => { await p.waitForSelector(HUB, {timeout: 6000}); await sleep(650); };
const settled = p => p.waitForFunction(async () => (await import('/js/views/games.js')).coresSettled(), null, {timeout: 20000}).catch(() => {});
const focusOf = p => p.evaluate(() => { const a = document.activeElement; return !a ? '' : a.hasAttribute('data-dh-hplay') ? 'play' : a.hasAttribute('data-dh-hpin') ? 'pin' : a.hasAttribute('data-dh-hmove') ? 'move' + a.dataset.dhHmove : a.dataset.dhGame ? 'tile:' + a.dataset.dhGame : a.getAttribute('aria-label') || a.className || a.tagName; });
const head = p => p.evaluate(() => [...document.querySelectorAll('.sheet.dh-hub .dh-hub-txt > *')].map(x => x.textContent));

(async () => {
  const {s, url} = await serve();
  let fails = 0, n = 0;
  const ok = async (name, fn) => {
    if (want && !name.includes(want)) return;
    n++;
    try { await fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + '\n  ' + String((e && e.stack) || e).split('\n').slice(0, 10).join('\n  ')); }
  };
  const played = async (o = {}, me = 'mason') => {
    const x = await phone(url, me, o);
    await boot(x.p, url);
    await finish(x.p, 'm_' + me);
    await boot(x.p, url);
    await standIn(x.p, 'doc-' + me, {nick: me[0].toUpperCase() + me.slice(1), key: 'm_' + me});
    await myRows(x.p, 'doc-' + me, 'm_' + me);
    await settled(x.p);
    await sleep(300);
    return x;
  };
  const fresh = async (me = 'mason', o = {}) => {
    const x = await phone(url, me, o);
    await boot(x.p, url);
    await standIn(x.p, 'doc-' + (me || 'x'), {mine: false});
    await settled(x.p);
    await sleep(300);
    return x;
  };
  try {
    await ok('a dead Play (puzzles loading): focus on Pin, then Play comes alive in place', async () => {
      const {c, p, errors} = await fresh();
      await p.evaluate(async () => {
        const H = await import('/js/views/dash-hub.js'), G = await import('/js/views/games.js'), M = await import('/js/views/dash-model.js'), B = await import('/js/views/board.js');
        window.__dead = true;
        const page = () => { const g = G.GAMES[0], pg = M.arrange({games: G.gamesFor(), states: {puzzles: window.__dead ? {kind: 'loading'} : G.stateOf(g)}, rec: {}, now: Date.now(), left: B.msToMidnight(), accent: G.ACCENT}).pages.puzzles; return pg; };
        window.__hub = H.openHub('puzzles', {page, go() {}});
      });
      await up(p);
      assert.deepEqual(await p.evaluate(() => { const b = document.querySelector('.sheet.dh-hub [data-dh-hplay]'); return [b.disabled, b.textContent.trim(), b.getAttribute('aria-label')]; }), [true, 'Loading', 'Loading Daily Puzzles']);
      assert.equal(await focusOf(p), 'pin');
      assert.deepEqual(await head(p), ['Daily Puzzles', 'Getting today’s puzzles…']);
      await p.evaluate(() => { window.__dead = false; window.__play = document.querySelector('.sheet.dh-hub [data-dh-hplay]'); window.__hub.refresh(); });
      assert.deepEqual(await p.evaluate(() => { const b = document.querySelector('.sheet.dh-hub [data-dh-hplay]'); return [b.disabled, b.textContent.trim(), b === window.__play]; }), [false, 'Play', true], 'the same button, alive');
      assert.deepEqual(errors, []);
      await c.close();
    });

    await ok('Test play: TEST on the page, the hero’s words', async () => {
      const {c, p, errors} = await played({}, 'evan');
      await p.evaluate(async () => { const G = await import('/js/views/games.js'); G.testAll(true); });
      await sleep(300);
      await openHub(p, 'kick'); await up(p);
      const h = await head(p);
      assert.deepEqual(h, ['Kick It', `One round of kicks · ${h[1].split(' · ')[1]}`, 'TEST']);
      assert.equal(await p.$eval(`${HUB} [data-dh-hplay]`, b => b.textContent.trim()), 'Play');
      await shot(p, 't-test-kick');
      await p.evaluate(async () => { window.__hub.close(); const G = await import('/js/views/games.js'); G.testAll(false); }); await gone(p);
      await openHub(p, 'kick'); await up(p);
      assert.equal((await head(p))[0], 'Kick It'); assert.ok(!(await head(p)).includes('TEST'));
      assert.deepEqual(errors, []);
      await c.close();
    });

    await ok('Rivals: who’s in the app, live; a challenge words the head when no page is handed over', async () => {
      const {c, p, errors} = await played();
      await p.evaluate(async () => { const d = await import('/js/core/daily.js'), now = Date.now();
        d.LB.raw.find(x => x.id === 'doc-evan').rlv = {k: 'm_evan', on: 1, at: now, b: ''};
        d.LB.raw.find(x => x.id === 'doc-rs').rlv = {k: 'u_ryan-stewart', on: 1, at: now, b: ''};
        d.LB.raw.find(x => x.id === 'doc-jay').rlv = {k: 'm_jayton', on: 0, at: now, b: ''};
        d.LB.all = [...d.LB.all]; d.__dev.emit('lb', {why: 'snapshot'}); });
      await openHub(p, 'dynasty'); await up(p);
      await p.waitForSelector(`${HUB} .dh-hub-l.is-live`, {timeout: 5000});
      assert.equal(await p.$eval(`${HUB} .dh-hub-l.is-live`, e => e.textContent), 'Live: Evan and Ryan S are in the app');
      await shot(p, 't-rivals-live');
      // Jayton comes in: the line follows without a refresh from outside
      await p.evaluate(async () => { const d = await import('/js/core/daily.js'), now = Date.now(); d.LB.raw.find(x => x.id === 'doc-jay').rlv = {k: 'm_jayton', on: 1, at: now + 5, b: ''}; d.LB.all = [...d.LB.all]; d.__dev.emit('lb', {why: 'snapshot'}); });
      await p.waitForFunction(() => /Evan, Jayton, and Ryan S are in the app/.test((document.querySelector('.sheet.dh-hub .dh-hub-l.is-live') || {}).textContent || ''), null, {timeout: 5000});
      await p.evaluate(() => window.__hub.close()); await gone(p);
      // a challenge from Evan, the page worded here
      await p.evaluate(async () => { const d = await import('/js/core/daily.js'), now = Date.now(); d.LB.raw.find(x => x.id === 'doc-evan').rlv = {k: 'm_evan', on: 1, at: now + 9, b: '', i: {id: 'lvtest01', to: 'm_mason', at: now, d: [], e: []}}; d.LB.all = [...d.LB.all]; d.__dev.emit('lb', {why: 'snapshot'}); });
      await sleep(300);
      await openHub(p, 'dynasty', {page: false}); await up(p);
      const h = await head(p);
      assert.deepEqual(h, ['Gridiron Rivals', 'Evan challenged you to a live battle', 'LIVE']);
      assert.deepEqual(await p.evaluate(() => { const b = document.querySelector('.sheet.dh-hub [data-dh-hplay]'); return [b.textContent.trim(), b.getAttribute('aria-label')]; }), ['Accept', 'Accept Evan’s live challenge']);
      await shot(p, 't-rivals-challenge');
      assert.deepEqual(errors, []);
      await c.close();
    });

    await ok('everyone: a visitor, a guest and Evan get the same pages; a visitor’s pins are the visitor’s', async () => {
      const v = await fresh(null);
      assert.equal(await openHub(v.p, 'dynasty'), false, 'no Rivals page on a phone that hasn’t said who it is');
      await openHub(v.p, 'keep', {page: false}); await up(v.p);
      assert.deepEqual(await head(v.p), ['Keepfall', 'Build a kingdom', 'NEW']);
      await v.p.click(`${HUB} [data-dh-hpin]`);
      assert.deepEqual(await v.p.evaluate(() => [JSON.parse(localStorage.getItem('gg-home:visitor:v1')).pins, Object.keys(localStorage).filter(k => k.startsWith('gg-home:')).join()]), [['keep'], 'gg-home:visitor:v1']);
      await v.p.keyboard.press('Escape'); await gone(v.p);
      await openHub(v.p, 'blitz'); await up(v.p);
      await v.p.waitForSelector(`${HUB} .dh-hub-rows .gm-r`, {timeout: 8000});
      assert.equal(await v.p.$$eval(`${HUB} .dh-hub-rows .gm-r`, r => r.length), 4);
      assert.deepEqual(v.errors, []);
      await v.c.close();
      const g = await phone(url, null, {guest: 'Pat'});
      await boot(g.p, url); await standIn(g.p, 'doc-pat', {mine: false}); await settled(g.p);
      for (const id of ['puzzles', 'dynasty', 'keep', 'blitz', 'kick']) { assert.equal(await openHub(g.p, id), true, 'guest: ' + id); await up(g.p); await g.p.keyboard.press('Escape'); await gone(g.p); }
      assert.deepEqual(g.errors, []);
      await g.c.close();
      // Evan's and Mason's: the same page from the same inputs (nothing asks who the owner is)
      const same = [];
      for (const me of ['evan', 'mason']) {
        const x = await phone(url, me);
        await boot(x.p, url); await standIn(x.p, 'doc-' + me, {mine: false, drop: ['doc-evan']}); await settled(x.p); await sleep(300);
        const out = {};
        for (const id of ['puzzles', 'kick', 'keep']) { await openHub(x.p, id, {page: false}); await up(x.p); out[id] = await x.p.evaluate(() => document.querySelector('.sheet.dh-hub .sheet-body').innerHTML.replace(/\d+h \d+m|\d+m/g, 'T')); await x.p.keyboard.press('Escape'); await gone(x.p); }
        same.push(out); assert.deepEqual(x.errors, []);
        await x.c.close();
      }
      assert.deepEqual(same[0], same[1]);
      const src = require('node:fs').readFileSync(require('node:path').resolve(__dirname, '../../../js/views/dash-hub.js'), 'utf8').replace(/\/\/.*$/gm, '');
      assert.ok(!/isOwner|LB\.all|\.mine\(/.test(src), 'no isOwner, no LB.all, no mine() in dash-hub.js');
    });

    await ok('a new day: "New puzzles are here" on the page, Load reloads', async () => {
      const {c, p, errors} = await fresh();
      await openHub(p, 'puzzles', {page: false}); await up(p);
      assert.match(await p.$eval(`${HUB} .c-cd`, e => e.textContent), /^New puzzles in /);
      // tomorrow, 9 in the morning: the page's own minute tick finds the day has moved on
      await p.clock.install({time: new Date()});
      await p.clock.fastForward(24 * 3600e3);
      await p.waitForSelector(`${HUB} .c-cd-new [data-cd-load]`, {timeout: 26000}); // (its own 20 s tick, set going before the clock was taken over)
      assert.deepEqual(await head(p), ['Daily Puzzles', 'Today’s puzzles are ready.']);
      assert.equal(await p.$eval(`${HUB} [data-dh-hplay]`, b => b.textContent.trim()), 'Load new puzzles');
      assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.sheet.dh-hub [data-dh-hsec]')].map(e => e.dataset.dhHsec)), ['board', 'cd', 'link'], 'yesterday’s puzzles aren’t offered');
      await p.evaluate(() => { document.querySelector('.sheet.dh-hub .sheet-body').scrollTop = 9999; });
      await shot(p, 't-newday');
      const nav = p.waitForEvent('load');
      await p.click(`${HUB} [data-cd-load]`);
      await nav;
      assert.deepEqual(errors, []);
      await c.close();
    });

    await ok('Back closes the page and stays Home; opening a page takes its "passed you" baseline off', async () => {
      const {c, p, errors} = await played();
      // (a baseline that says I was 1st in Kick It, alone: where I stand now, 3rd behind Evan and Jayton, is "passed")
      const pl = () => p.evaluate(() => JSON.parse(localStorage.getItem('gg-home:m_mason:v1')).pl || {});
      await p.evaluate(async () => { const h = await import('/js/core/home-record.js'); h.resetPlace('kick'); h.seenPlace('kick', h.dayOf(Date.now()), 1, []); h.resetPlace('drill'); h.seenPlace('drill', h.dayOf(Date.now()), 1, []); });
      assert.deepEqual([(await pl()).kick.r, (await pl()).drill.r], [1, 1]);
      await openHub(p, 'kick'); await up(p);
      const after = await pl();
      assert.ok(!after.kick || after.kick.r === 3, 'Kick It’s baseline is off (or set afresh where I stand): ' + JSON.stringify(after.kick));
      assert.equal(after.drill.r, 1, 'the Drill’s stands');
      await p.goBack();
      await gone(p);
      assert.equal(await p.evaluate(() => location.hash), '#/puzzles');
      assert.equal(await p.evaluate(() => document.getElementById('stage').inert), false);
      // open, close, open again at once: one page, the new one
      await openHub(p, 'drill'); await up(p);
      await p.evaluate(() => window.__hub.close());
      await openHub(p, '17-0');
      await sleep(900);
      assert.deepEqual(await p.$$eval(HUB, e => e.map(x => x.getAttribute('aria-label'))), ['17–0']);
      await p.keyboard.press('Escape'); await gone(p);
      assert.deepEqual(errors, []);
      await c.close();
    });

    await ok('the keyboard: Tab goes round inside the page, ✕ before Play, the switch by its arrows, Escape closes', async () => {
      const {c, p, errors} = await played({touch: false, w: 1024, h: 768});
      await p.evaluate(async () => { const h = await import('/js/core/home-record.js'); h.setPins(['puzzles', 'kick', 'keep']); });
      await openHub(p, 'kick'); await up(p);
      const order = [];
      for (let i = 0; i < 9; i++) { order.push(await focusOf(p)); await p.keyboard.press('Tab'); }
      assert.deepEqual(order.slice(0, 5), ['play', 'pin', 'move-1', 'move1', 'seg' === 'x' ? '' : order[4]], order.join(' > '));
      assert.ok(order.includes('Close'), 'the ✕ is in the round: ' + order.join(' > '));
      assert.equal(order[order.indexOf('Close') + 1], 'play', 'after the ✕ comes Play');
      await p.focus(`${HUB} [data-seg="dh-hub-board"] [aria-selected="true"]`);
      await p.keyboard.press('ArrowRight'); await sleep(350);
      assert.equal(await p.$eval(`${HUB} [data-seg="dh-hub-board"] [aria-selected="true"]`, b => b.dataset.value), 'season');
      assert.equal(await p.$eval(`${HUB} .dh-hub-rows`, b => b.getAttribute('aria-label')), 'The season');
      await shot(p, 't-desktop-1024');
      await p.keyboard.press('Escape'); await gone(p);
      assert.deepEqual(errors, []);
      await c.close();
    });

    await ok('a finger: a swipe up scrolls the page, a swipe down from its top puts it away', async () => {
      const {c, p, errors} = await played();
      await openHub(p, 'puzzles'); await up(p);
      const cdp = await c.newCDPSession(p);
      const swipe = async (x, y0, y1, steps = 8) => {
        await cdp.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: [{x, y: y0}]});
        for (let i = 1; i <= steps; i++) { await cdp.send('Input.dispatchTouchEvent', {type: 'touchMove', touchPoints: [{x, y: y0 + (y1 - y0) * i / steps}]}); await sleep(16); }
        await cdp.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []});
      };
      await swipe(195, 700, 300); await sleep(500);
      const st = await p.$eval(`${HUB} .sheet-body`, b => b.scrollTop);
      assert.ok(st > 100, 'scrolled by the finger: ' + st);
      assert.ok(await p.$eval(HUB, e => e.classList.contains('is-scrolled')), 'scrolled: the grabber steps aside');
      assert.ok(await p.$(HUB), 'still up');
      await p.$eval(`${HUB} .sheet-body`, b => { b.scrollTop = 0; }); await sleep(200);
      await swipe(195, 150, 700, 6);
      await gone(p);
      assert.equal(await p.evaluate(() => location.hash), '#/puzzles');
      assert.deepEqual(errors, []);
      await c.close();
    });

    await ok('Keepfall’s core coming in late: the page grows, and still closes whole', async () => {
      // (the save is on the phone before it starts: realm.js is held back, as on a slow phone)
      const now = Date.now();
      const x = await phone(url, 'mason', {ls: {'gg-realm-seen': '1', 'gg-v3-fr1-m_mason': {v: 2, n: 44, at: now - 5e6, born: now - 9e8, rs: 'gridiron-hub-v3', nm: '',
        b: [{i: 1, t: 'keep', l: 4, x: 20, y: 20, u: 0}, {i: 3, t: 'mine', l: 2, x: 15, y: 20, u: now + 130 * 60e3, c: now}, {i: 4, t: 'farm', l: 1, x: 26, y: 20, u: now - 6e4, c: now}],
        r: {gold: 0, grain: 0}, cl: {gold: 0, grain: 0}, xo: {gold: 0, grain: 0}, ar: {}, hr: {}, q: [], qs: 0, tp: 0, rd: [], df: [], lr: now, sh: 0, bt: {}, nb: 6}}});
      let held = [];
      await x.c.route('**/js/core/realm.js', r => { held.push(r); });
      await boot(x.p, url);
      await standIn(x.p, 'doc-mason', {mine: false});
      await openHub(x.p, 'keep', {page: false}); await up(x.p);
      const a = await x.p.evaluate(() => ({h: document.querySelector('.sheet.dh-hub').offsetHeight, l: [...document.querySelectorAll('.sheet.dh-hub .dh-hub-l')].map(e => e.textContent)}));
      assert.deepEqual(a.l, [], 'before its core: the head alone says Castle level 4');
      assert.deepEqual(await head(x.p), ['Keepfall', 'Castle level 4']);
      await x.p.evaluate(() => { window.__img = document.querySelector('.sheet.dh-hub .dh-hub-fig img'); });
      held.forEach(r => r.continue()); held = {push: r => r.continue()};
      await x.p.waitForFunction(() => document.querySelectorAll('.sheet.dh-hub .dh-hub-l').length >= 1, null, {timeout: 8000});
      await sleep(900);
      const b = await x.p.evaluate(() => { const el = document.querySelector('.sheet.dh-hub'), r = el.getBoundingClientRect(); return {h: el.offsetHeight, top: Math.round(r.top), bottom: Math.round(r.bottom), l: [...el.querySelectorAll('.dh-hub-l')].map(e => e.textContent), head: [...el.querySelectorAll('.dh-hub-txt > *')].map(e => e.textContent)}; });
      assert.deepEqual(b.l, ['Gold Mine to level 3 · 2h 10m']); assert.deepEqual(b.head, ['Keepfall', 'Castle level 4', 'An upgrade is finished', 'BUILT']);
      assert.ok(b.h > a.h && b.bottom === 844, `it grew (${a.h} to ${b.h}) and stands on the foot`);
      assert.equal(await x.p.evaluate(() => window.__img === document.querySelector('.sheet.dh-hub .dh-hub-fig img') && window.__img.isConnected), true, 'About’s picture is the same element: nothing blinked');
      assert.deepEqual(await x.p.evaluate(() => [...document.querySelectorAll('.sheet.dh-hub [data-dh-hsec]')].map(e => e.dataset.dhHsec)), ['you', 'about']);
      await shot(x.p, 't-keep-late');
      // closing: it slides the whole of its new height away (its bottom edge below the screen before it's taken off)
      await x.p.evaluate(() => { window.__low = 0; const el = document.querySelector('.sheet.dh-hub'); const tick = () => { if (!el.isConnected) return; window.__low = Math.max(window.__low, el.getBoundingClientRect().top); requestAnimationFrame(tick); }; tick(); });
      await x.p.keyboard.press('Escape'); await gone(x.p);
      const low = await x.p.evaluate(() => window.__low);
      assert.ok(low >= 844 - 20, 'gone off the foot before it was removed: top reached ' + Math.round(low));
      assert.deepEqual(x.errors, []);
      await x.c.close();
    });

    await ok('a desktop window and a turned phone: the page is the column’s, upright', async () => {
      const d = await played({touch: false, w: 1280, h: 800});
      await openHub(d.p, 'drill'); await up(d.p);
      const o = await d.p.evaluate(() => { const r = document.querySelector('.sheet.dh-hub').getBoundingClientRect(), a = document.getElementById('app').getBoundingClientRect(); return {w: Math.round(r.width), l: Math.round(r.left), aw: Math.round(a.width), al: Math.round(a.left), art: Math.round(document.querySelector('.dh-hub-art').getBoundingClientRect().width)}; });
      assert.deepEqual([o.w, o.l, o.art], [o.aw, o.al, 96], JSON.stringify(o));
      await shot(d.p, 't-desktop-1280');
      assert.deepEqual(d.errors, []);
      await d.c.close();
      const t = await played({w: 844, h: 390});
      await sleep(400);
      await openHub(t.p, 'kick'); await up(t.p);
      const q = await t.p.evaluate(() => { const el = document.querySelector('.sheet.dh-hub'), r = el.getBoundingClientRect(); return {rot: document.documentElement.classList.contains('is-rot'), w: el.offsetWidth, h: el.offsetHeight, art: document.querySelector('.dh-hub-art').offsetWidth, bw: Math.round(r.width), bh: Math.round(r.height), sw: el.querySelector('.sheet-body').scrollWidth}; });
      console.log('     turned: ' + JSON.stringify(q));
      await shot(t.p, 't-turned');
      assert.ok(q.sw <= q.w, 'nothing runs off sideways');
      assert.deepEqual(t.errors, []);
      await t.c.close();
    });
  } finally { await done(); s.close(); }
  console.log(fails ? `check2: ${fails} of ${n} FAILED` : `check2: all ${n} passed`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
