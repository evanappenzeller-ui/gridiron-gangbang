// Edges: loading and error at launch with Try again, a new day, the cached tiles on a cold start, episodes and the Media
// Room tile, the hero's cover, the tip's cross, a drag past the rail's edge, a lift moved in another row.
const assert = require('node:assert/strict'), path = require('node:path');
const {serve, phone, boot, settle, dash, SHOTS} = require('./common.cjs');
(async () => {
  const {s, url} = await serve();
  const {chromium} = require('playwright');
  const b = await chromium.launch();
  let fails = 0;
  const ok = async (name, fn) => { try { await fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + '\n  ' + String(e && e.stack || e).split('\n').slice(0, 8).join('\n  ')); } };
  const center = (p, sel) => p.evaluate(sel => { const r = document.querySelector(sel).getBoundingClientRect(); return {x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)}; }, sel);
  const tile = k => `.dh-cell[data-key="${k}"] .dh-tile`;
  try {
    {
      const {c, p, errors} = await phone(b, 'mason');
      let block = true, slow = 0;
      await c.route('**/data/puzzles*.json*', async r => { if (block) return r.abort(); if (slow) await new Promise(res => setTimeout(res, slow)); return r.continue(); });
      await boot(p, url); await p.waitForSelector('.dh-hero'); await p.waitForTimeout(1500);
      await ok('the puzzles can’t be reached: the hero says so; Try again holds on Loading, then says it still can’t', async () => {
        let d = await dash(p);
        assert.deepEqual([d.hero.id, d.hero.eyebrow, d.hero.status, d.hero.play], ['puzzles', 'TODAY’S PUZZLES', 'Can’t reach the puzzles. They need a connection the first time.', 'Try again']);
        const offline = d.rows.find(x => x.id === 'daily');
        await p.screenshot({path: path.join(SHOTS, 'edge-1-error.png')});
        await p.evaluate(() => document.querySelector('.c-you-btn').focus()); await p.keyboard.press('Tab');
        await p.keyboard.press('Enter');
        await p.waitForTimeout(200);
        d = await dash(p);
        assert.deepEqual([d.hero.status, d.hero.play], ['Getting today’s puzzles…', 'Loading']);
        assert.equal(await p.evaluate(() => { const b = document.querySelector('.dh-play'); return b.getAttribute('aria-disabled') + '|' + (document.activeElement === b); }), 'true|true', 'Loading is off, and focus stays on it');
        await p.screenshot({path: path.join(SHOTS, 'edge-2-loading.png')});
        await p.waitForTimeout(900);
        d = await dash(p);
        assert.equal(d.hero.play, 'Try again');
        assert.equal(await p.evaluate(() => (document.querySelector('#toasts .toast-msg') || {}).textContent), 'Still can’t reach the puzzles.');
        assert.equal(await p.evaluate(() => document.activeElement === document.querySelector('.dh-play') && !document.querySelector('.dh-play').hasAttribute('aria-disabled')), true);
        block = false;
        await p.keyboard.press('Enter');
        await p.waitForTimeout(1600);
        d = await dash(p);
        assert.deepEqual([d.hero.eyebrow, d.hero.play], ['TODAY’S PUZZLES', 'Play']);
        assert.deepEqual(errors, []);
      });
      await c.close();
    }
    {
      // a cold start with the day's games already played: the tiles as they last stood, before any core is in
      const {c, p, errors} = await phone(b, 'mason');
      await boot(p, url); await settle(p);
      await p.evaluate(async () => {
        const K = await import('/js/core/kick.js'), n = K.todayNumber();
        localStorage.setItem('gg-v3-kick1', JSON.stringify({days: {[n]: {r: [['good', 30], ['good', 35], ['short', 40], ['short', 41], ['short', 42]], done: true, at: Date.now()}}, played: 1}));
        (await import('/js/views/dashboard.js')).__dev.flush('show');
      });
      await p.waitForTimeout(900);
      const shape0 = (await dash(p)).shape;
      await ok('a cold start draws the tiles as they last stood today (the cache), and the first cores change nothing', async () => {
        assert.match(shape0, /daily:17-0,drill,return,blitz,kick\|/); // (played: at the end of Daily games)
        const rec = await p.evaluate(() => JSON.parse(localStorage.getItem('gg-home:m_mason:v1')).k);
        assert.deepEqual([rec.kick.kind, rec.kick.st, rec.kick.chip], ['done', '2 made', '2 MADE']);
        await p.addInitScript(() => { window.__first = null; new MutationObserver(() => { const dh = document.querySelector('.dh'); if (dh && !window.__first) window.__first = {shape: dh.dataset.shape, kick: ((dh.querySelector('.dh-cell[data-key="kick"] .dh-tile') || {getAttribute: () => ''}).getAttribute('aria-label').match(/\d+ made/) || [''])[0]}; }).observe(document, {childList: true, subtree: true}); });
        await p.reload(); await p.waitForFunction(() => window.__ggBooted);
        await p.waitForSelector('.dh-hero');
        const first = await p.evaluate(() => window.__first);
        assert.deepEqual(first, {shape: shape0, kick: '2 made'}, 'the first paint (the Media Room\'s card is the same card before its video is in)');
        await settle(p);
        assert.equal((await dash(p)).shape, shape0);
        assert.deepEqual(errors, []);
      });
      await ok('the Media Room’s card opens its newest video’s title page; See all goes straight in; Back comes home', async () => {
        await p.waitForTimeout(1500);
        await p.evaluate(() => document.querySelector('.dh-row[data-row="watch"]').scrollIntoView({block: 'center'})); await p.waitForTimeout(300);
        assert.match(await p.getAttribute(tile('latest'), 'data-dh-ep'), /^press:/, 'the newest press conference');
        await p.click(tile('latest'));
        await p.waitForFunction(() => /^#\/puzzles\/media\?v=press/.test(location.hash), null, {timeout: 5000});
        await p.waitForTimeout(1500);
        assert.equal(await p.evaluate(() => document.querySelectorAll('.mr-sheet, .sheet').length > 0), true, 'the title page');
        await p.keyboard.press('Escape'); await p.waitForTimeout(600);
        await p.evaluate(() => history.back()); await p.waitForTimeout(1000);
        assert.equal(await p.evaluate(() => location.hash), '#/puzzles');
        await p.click('.dh-row[data-row="watch"] [data-dh-all]');
        await p.waitForFunction(() => location.hash === '#/puzzles/media', null, {timeout: 5000});
        await p.waitForTimeout(900);
        assert.equal(await p.evaluate(() => document.querySelectorAll('.sheet').length), 0);
        await p.evaluate(() => history.back()); await p.waitForTimeout(1000);
        const d = await dash(p);
        const w = d.rows.find(x => x.id === 'watch');
        assert.deepEqual(w.cells.map(x => x.key), ['latest']); assert.match(w.cells[0].label, /^Latest video: /);
        assert.deepEqual(errors, []);
      });
      await ok('the hero’s cover opens the page too; the tip’s cross puts the tip away for good', async () => {
        await p.evaluate(() => { document.querySelector('.screen.v-puzzles').scrollTop = 0; }); await p.waitForTimeout(300);
        await p.click('.dh-hero-art');
        await p.waitForSelector('.sheet.dh-hub', {timeout: 4000}); await p.waitForTimeout(400);
        await p.keyboard.press('Escape'); await p.waitForTimeout(700);
        await p.evaluate(() => document.querySelector('.dh-row[data-row="pins"]').scrollIntoView({block: 'center'})); await p.waitForTimeout(300);
        await p.click('.dh-tip-x'); await p.waitForTimeout(700);
        const d = await dash(p);
        assert.ok(!d.rows.some(x => x.id === 'pins'), 'no Favorites row');
        assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('gg-home:m_mason:v1')).tip), 1);
        assert.deepEqual(errors, []);
      });
      await c.close();
    }
    {
      const {c, p, errors} = await phone(b, 'mason', {w: 320, h: 568, init: () => { localStorage.setItem('gg-home:m_mason:v1', JSON.stringify({v: 1, pins: ['kick', 'drill', 'blitz', 'keep', 'return', '17-0']})); }});
      const cdp = await c.newCDPSession(p);
      const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', {type, touchPoints: pts.map(q => ({x: q.x, y: q.y, id: 1}))});
      await boot(p, url); await settle(p);
      await ok('six Favorites at 320: a drag held at the right edge runs the rail on, and drops at the far end', async () => {
        await p.evaluate(() => document.querySelector('.dh-row[data-row="pins"]').scrollIntoView({block: 'center'})); await p.waitForTimeout(300);
        const a = await center(p, tile('fav:kick'));
        await touch('touchStart', [a]); await p.waitForTimeout(560);
        for (let i = 1; i <= 6; i++) { await touch('touchMove', [{x: a.x + (300 - a.x) * i / 6, y: a.y}]); await p.waitForTimeout(30); }
        await p.waitForTimeout(2600); // (held by the edge: the rail scrolls under it)
        const mid = await p.evaluate(() => ({left: document.querySelector('.dh-row[data-row="pins"] .dh-rail').scrollLeft, max: document.querySelector('.dh-row[data-row="pins"] .dh-rail').scrollWidth - document.querySelector('.dh-row[data-row="pins"] .dh-rail').clientWidth}));
        console.log('     rail:', JSON.stringify(mid));
        assert.ok(mid.left > 100 && mid.left <= 420, 'the rail ran on, to its end and no further: ' + mid.left);
        await p.screenshot({path: path.join(SHOTS, 'edge-3-drag-edge.png')});
        await touch('touchEnd', []); await p.waitForTimeout(800);
        const pins = await p.evaluate(() => JSON.parse(localStorage.getItem('gg-home:m_mason:v1')).pins.join());
        console.log('     pins:', pins);
        assert.match(pins, /^drill,blitz,keep,(return,)?(17-0,)?kick/);
        assert.equal(await p.evaluate(() => [...document.querySelectorAll('.dh-row[data-row="pins"] .dh-cell')].map(c => c.dataset.key.slice(4)).join()), pins);
        assert.deepEqual(errors, []);
      });
      await ok('a lift moved in another row settles back: no pin, no page', async () => {
        await p.evaluate(() => { document.querySelector('.screen.v-puzzles').scrollTop = 0; }); await p.waitForTimeout(300);
        const before = await p.evaluate(() => JSON.parse(localStorage.getItem('gg-home:m_mason:v1')).pins.join());
        const a = await center(p, tile('return').replace('return', 'drill'));
        await touch('touchStart', [a]); await p.waitForTimeout(560);
        assert.equal(await p.evaluate(() => document.querySelectorAll('.dh-tile.is-lift').length), 1);
        await touch('touchMove', [{x: a.x + 4, y: a.y + 30}]); await p.waitForTimeout(60);
        await touch('touchEnd', []); await p.waitForTimeout(700);
        const o = await p.evaluate(() => ({pins: JSON.parse(localStorage.getItem('gg-home:m_mason:v1')).pins.join(), sheets: document.querySelectorAll('.sheet').length, lift: document.querySelectorAll('.is-lift').length, hash: location.hash}));
        assert.deepEqual(o, {pins: before, sheets: 0, lift: 0, hash: '#/puzzles'});
        assert.deepEqual(errors, []);
      });
      await p.screenshot({path: path.join(SHOTS, 'edge-4-320-favs.png')});
      await c.close();
    }
    {
      // a new day: the clock goes past midnight with Home open
      const {c, p, errors} = await phone(b, 'mason', {clock: new Date(2026, 11, 2, 23, 58, 30)});
      await boot(p, url); await settle(p);
      await ok('past midnight: NEW PUZZLES ARE HERE, Load new puzzles', async () => {
        let d = await dash(p);
        console.log('     before:', d.hero.eyebrow, '|', d.hero.status.replace(/\n/g, ' / '));
        assert.match(d.hero.status, /[12]m to go/);
        assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector('.dh-hero [data-dh-cd]')).color), 'rgb(255, 197, 49)', 'under an hour: gold');
        await c.clock.fastForward(120000);
        await p.waitForTimeout(800);
        d = await dash(p);
        console.log('     after:', d.hero.eyebrow, '|', d.hero.status, '|', d.hero.play);
        assert.deepEqual([d.hero.id, d.hero.eyebrow, d.hero.status, d.hero.play], ['puzzles', 'NEW PUZZLES ARE HERE', 'Today’s puzzles are ready.', 'Load new puzzles']);
        await p.screenshot({path: path.join(SHOTS, 'edge-5-newday.png')});
        assert.deepEqual(errors, []);
      });
      await c.close();
    }
  } finally { await b.close(); s.close(); }
  console.log(fails ? `${fails} FAILED` : 'edge: all passed');
})().catch(e => { console.error(e); process.exit(1); });
