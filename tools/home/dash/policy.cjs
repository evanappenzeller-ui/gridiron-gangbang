// The apply policy (stable under a finger, applied when quiet or on show), reduced motion, Evan's Test pill, a profile switch.
const assert = require('node:assert/strict'), path = require('node:path');
const {serve, phone, boot, settle, dash, SHOTS} = require('./common.cjs');
(async () => {
  const {s, url} = await serve();
  const {chromium} = require('playwright');
  const b = await chromium.launch();
  let fails = 0;
  const ok = async (name, fn) => { try { await fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + '\n  ' + String(e && e.stack || e).split('\n').slice(0, 8).join('\n  ')); } };
  const rects = p => p.evaluate(() => Object.fromEntries([...document.querySelectorAll('.dh-cell[data-key]')].map(c => { const r = c.getBoundingClientRect(); return [c.dataset.key, [Math.round(r.left), Math.round(r.top)].join()]; })));
  const kickDone = p => p.evaluate(async rows => {
    const G = await import('/js/views/games.js'), D = await import('/js/core/daily.js');
    window.__rows = [{rank: 1, name: 'Mason', me: true, key: 'm_mason', m: 7, l: 52}];
    G.__dev.cores.kk = {todayNumber: () => 9, testing: () => false, boardState: () => 'ready', setTest() {}, seasonRows: () => [], dayState: () => ({official: {made: 7, longest: 52}, list: [], made: 7, missed: 3}), boardRows: () => window.__rows};
    D.__dev.emit('lb', {prev: [], why: 'snapshot'});
  });
  try {
    {
      const {c, p, errors} = await phone(b, 'mason');
      const cdp = await c.newCDPSession(p);
      await boot(p, url); await settle(p);
      await ok('under a finger nothing moves: the new shape waits, the words still change; quiet for 8 s, it glides into place', async () => {
        const before = await rects(p), d0 = await dash(p);
        assert.equal(d0.settled, true);
        // a finger goes down on Home (the screen's own scroll area, inside .dh) and stays
        await cdp.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: [{x: 195, y: 372, id: 1}]});
        await p.waitForTimeout(80);
        await kickDone(p);
        await p.waitForTimeout(500);
        let d = await dash(p);
        assert.ok(d.pending && /daily:puzzles,17-0,drill,return,blitz,kick\|/.test(d.pending), 'a plan of another shape is waiting: ' + d.pending);
        assert.equal(d.shape, d0.shape, 'what’s drawn kept its shape');
        assert.deepEqual(await rects(p), before, 'no tile moved');
        const kick = d.rows.find(x => x.id === 'daily').cells.find(x => x.key === 'kick');
        // (finished: today's scoreboard in place of its cover, in place too)
        assert.deepEqual([kick.st, kick.deco, kick.board], ['7 made · 1st of 1', '', {title: 'Kick It', rows: [['1', 'Mason', '7', true]]}], 'its words changed where it stands');
        assert.match(kick.label, /^Kick It\. Played today: 7 made, 1st of 1\. Today's scoreboard: 1st you, 7\.$/);
        await p.screenshot({path: path.join(SHOTS, 'policy-1-waiting.png')});
        await cdp.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []});
        // still within 8 s of the touch: a refresh doesn't apply it
        await p.evaluate(async () => { (await import('/js/views/dashboard.js')).__dev.flush('tick'); });
        await p.waitForTimeout(300);
        assert.ok((await dash(p)).pending, 'not yet quiet');
        // (no refresh is asked for here: 8 s after the finger left, Home looks again by itself)
        await p.evaluate(() => { window.__seen = null; const t0 = performance.now(); const look = () => { const run = document.getAnimations().filter(a => a.playState === 'running' && a.effect.target && a.effect.target.closest && a.effect.target.closest('.dh-row')), anims = run.length; if (anims) { window.__seen = {at: Math.round(performance.now() - t0), anims, what: run.map(a => a.effect.target.className + ':' + (a.animationName || a.transitionProperty || 'waapi')), fly: document.querySelectorAll('.dh-fly').length, flying: document.querySelectorAll('.is-flying').length}; return; } if (performance.now() - t0 < 10000) setTimeout(look, 25); }; look(); });
        await p.waitForFunction(() => window.__seen, null, {timeout: 10000});
        const mid = await p.evaluate(() => window.__seen);
        console.log('     gliding:', JSON.stringify(mid));
        // (Kick It stays in Daily games, sliding to its end: nothing changes rows, so no stand-in flies)
        assert.ok(mid.anims > 0 && mid.fly === 0 && mid.flying === 0, 'it glides along its row');
        assert.ok(mid.at > 6600 && mid.at < 8600, 'about 8 s after the last touch (this clock starts about a second after it): ' + mid.at);
        await p.screenshot({path: path.join(SHOTS, 'policy-2-glide.png')});
        await p.waitForTimeout(500);
        assert.ok(await p.evaluate(() => document.querySelector('.dh-row[data-row="daily"] .dh-cell[data-key="kick"]').classList.contains('is-moved')), 'and glows at the end of the row');
        await p.waitForTimeout(800);
        d = await dash(p);
        assert.equal(d.pending, null);
        assert.deepEqual(d.fin, ['kick']); assert.equal(d.rows.find(x => x.id === 'daily').cells.slice(-1)[0].key, 'kick');
        const end = await p.evaluate(() => ({fly: document.querySelectorAll('.dh-fly').length, flying: document.querySelectorAll('.is-flying, .is-moved').length, said: document.getElementById('announcer').textContent}));
        assert.deepEqual(end, {fly: 0, flying: 0, said: 'Kick It finished: moved to the end of Daily games.'});
        assert.deepEqual(errors, []);
      });
      await ok('with focus in Home a new shape waits; hiding and showing Home applies it', async () => {
        // (a keyboard's focus: Tab to the first tile, Daily Puzzles')
        await p.evaluate(() => document.querySelector('.c-you-btn').focus());
        await p.keyboard.press('Tab');
        assert.equal(await p.evaluate(() => document.activeElement.matches('.dh-tile:focus-visible')), true);
        await p.waitForTimeout(8100);
        await p.evaluate(async () => {
          const G = await import('/js/views/games.js'), D = await import('/js/core/daily.js');
          G.__dev.cores.dr = {todayNumber: () => 9, testing: () => false, boardState: () => 'ready', setTest() {}, seasonRows: () => [], game: () => ({us: 24, them: 21}), resultText: () => ({sub: ''}), gradeOf: () => ({grade: 91}), gradeLetter: () => 'A-', dayState: () => ({acts: [1], result: 'W'}), boardRows: () => []};
          D.__dev.emit('lb', {prev: [], why: 'snapshot'});
        });
        await p.waitForTimeout(400);
        let d = await dash(p);
        assert.ok(d.pending && /daily:puzzles,17-0,return,blitz,drill,kick\|/.test(d.pending), 'waiting: ' + d.pending);
        await p.click('.hm-app[data-go-tab="league"]'); await p.waitForTimeout(1200);
        await p.click('#tabbar .tab[data-tab="puzzles"]'); await p.waitForTimeout(1500);
        d = await dash(p);
        assert.equal(d.pending, null);
        assert.deepEqual(d.fin, ['drill', 'kick']);
        assert.deepEqual(errors, []);
      });
      await ok('a profile switch re-plans at once (Rivals goes with the profile), and the record is the new profile’s', async () => {
        await p.evaluate(async () => { const data = await import('/js/core/data.js'); data.setMe(null); });
        await p.waitForTimeout(700);
        let d = await dash(p);
        assert.ok(!d.rows.some(r => r.cells.some(x => x.key === 'dynasty')), 'no Rivals for a phone that hasn’t said who it is');
        assert.ok(await p.evaluate(() => !!localStorage.getItem('gg-home:visitor:v1')));
        await p.evaluate(async () => { const data = await import('/js/core/data.js'); data.setMe('mason'); });
        await p.waitForTimeout(700);
        d = await dash(p);
        assert.ok(d.rows.some(r => r.cells.some(x => x.key === 'dynasty')));
        assert.deepEqual(errors, []);
      });
      await c.close();
    }
    {
      const {c, p, errors} = await phone(b, 'mason', {rm: true});
      await boot(p, url); await settle(p);
      await ok('reduced motion: nothing runs at rest, a new shape swaps in (a 150 ms cross-fade), a pin lifts without scaling', async () => {
        const rest = await p.evaluate(() => document.getAnimations().filter(a => a.playState === 'running').map(a => (a.effect.target && a.effect.target.className) + ':' + (a.animationName || a.transitionProperty || 'waapi')));
        assert.deepEqual(rest, [], 'at rest');
        await kickDone(p);
        await p.evaluate(async () => { (await import('/js/views/dashboard.js')).__dev.flush('show'); });
        const run = await p.evaluate(() => document.getAnimations().filter(a => a.playState === 'running').map(a => { const t = a.effect.getKeyframes(); return (a.effect.target.className || a.effect.target.tagName) + ':' + Object.keys(t[0]).filter(k => !['offset', 'easing', 'composite', 'computedOffset'].includes(k)).join('+') + ':' + a.effect.getComputedTiming().duration; }));
        console.log('     running after the swap:', JSON.stringify(run));
        assert.ok(run.every(x => /:opacity:/.test(x)), 'only cross-fades');
        const d = await dash(p);
        assert.deepEqual(d.fin, ['kick']);
        assert.equal(await p.evaluate(() => document.querySelectorAll('.dh-fly, .is-flying, .is-moved').length), 0);
        const tr = await p.evaluate(() => { const t = document.querySelector('.dh-cell[data-key="17-0"] .dh-tile'); t.classList.add('is-lift'); const v = getComputedStyle(t.querySelector('.dh-art')); const o = {transform: v.transform, shadow: /rgb/.test(v.boxShadow), dur: v.transitionDuration}; t.classList.remove('is-lift'); return o; });
        assert.deepEqual([tr.transform, tr.shadow], ['none', true]);
        await p.waitForTimeout(400);
        assert.deepEqual(errors, []);
      });
      await c.close();
    }
    {
      const {c, p, errors} = await phone(b, 'evan');
      await boot(p, url); await settle(p);
      await ok('Evan’s Test pill: TEST on the sandboxed tiles, Daily Puzzles’ page goes to the test day; off again, they’re gone. Mason has no pill', async () => {
        assert.equal(await p.evaluate(() => document.querySelectorAll('[data-gm-testall]').length), 1);
        await p.click('[data-gm-testall]'); await p.waitForTimeout(900);
        let d = await dash(p);
        console.log('     test on:', JSON.stringify(d.rows.find(x => x.id === 'daily').cells.map(x => [x.key, x.deco])));
        assert.equal(d.hero, null);
        assert.ok(d.rows.find(x => x.id === 'daily').cells.every(x => /mark is-test:TEST/.test(x.deco)));
        await p.screenshot({path: path.join(SHOTS, 'policy-3-test.png')});
        await p.click('.dh-cell[data-key="puzzles"] .dh-tile'); await p.waitForSelector('.sheet.dh-hub [data-dh-hplay]'); await p.waitForTimeout(500);
        assert.equal(await p.$eval('.sheet.dh-hub [data-dh-hplay]', e => e.textContent.trim()), 'Test day');
        await p.click('.sheet.dh-hub [data-dh-hplay]'); await p.waitForTimeout(900);
        assert.equal(await p.evaluate(() => location.hash), '#/puzzles/daily');
        await p.evaluate(() => history.back()); await p.waitForTimeout(900);
        await p.click('[data-gm-testall]'); await p.waitForSelector('.sheet.sh-action'); await p.click('.sheet.sh-action .as-btn >> text=End test mode'); await p.waitForTimeout(1000);
        d = await dash(p);
        assert.equal(d.hero, null);
        assert.ok(d.rows.find(x => x.id === 'daily').cells.every(x => !/TEST/.test(x.deco)));
        assert.deepEqual(errors, []);
      });
      await c.close();
    }
  } finally { await b.close(); s.close(); }
  console.log(fails ? `${fails} FAILED` : 'policy: all passed');
})().catch(e => { console.error(e); process.exit(1); });
