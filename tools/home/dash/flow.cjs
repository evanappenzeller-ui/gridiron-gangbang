// Play and back; a finished daily game moves to the end of Daily games on coming back; a stand-in board shows places.
const assert = require('node:assert/strict'), path = require('node:path');
const {serve, phone, boot, settle, dash, SHOTS} = require('./common.cjs');
(async () => {
  const {s, url} = await serve();
  const {chromium} = require('playwright');
  const b = await chromium.launch();
  let fails = 0;
  const ok = async (name, fn) => { try { await fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + '\n  ' + String(e && e.stack || e).split('\n').slice(0, 8).join('\n  ')); } };
  const hash = p => p.evaluate(() => location.hash);
  const back = async p => { await p.evaluate(() => history.back()); await p.waitForTimeout(900); };
  try {
    const {c, p, errors} = await phone(b, 'mason');
    await boot(p, url); await settle(p);
    await ok('Daily Puzzles\' tile opens its page, whose Play goes into the puzzles; back is Home, its tile first', async () => {
      await p.click('.dh-cell[data-key="puzzles"] .dh-tile');
      await p.waitForSelector('.sheet.dh-hub [data-dh-hplay]', {timeout: 5000}); await p.waitForTimeout(500);
      await p.click('.sheet.dh-hub [data-dh-hplay]');
      await p.waitForFunction(() => /^#\/puzzles\/play\//.test(location.hash), null, {timeout: 5000});
      await p.waitForTimeout(900);
      await p.screenshot({path: path.join(SHOTS, 'flow-1-run.png')});
      await back(p);
      assert.equal(await hash(p), '#/puzzles');
      const d = await dash(p);
      assert.equal(d.hero, null); assert.equal(d.rows[0].id, 'daily'); assert.equal(d.rows[0].cells[0].key, 'puzzles');
      assert.equal(await p.evaluate(() => document.querySelector('.screen.v-puzzles').scrollTop), 0);
      const rec = await p.evaluate(() => JSON.parse(localStorage.getItem('gg-home:m_mason:v1')));
      assert.equal(rec.n.puzzles, 1, 'the open was counted');
    });
    await ok('a tile opens its page (the hub), or the game when there is none', async () => {
      await p.click('.dh-cell[data-key="kick"] .dh-tile');
      await p.waitForTimeout(900);
      const o = await p.evaluate(() => ({hash: location.hash, sheet: !!document.querySelector('.sheet.dh-hub'), any: document.querySelectorAll('.sheet').length}));
      console.log('     tile →', JSON.stringify(o));
      await p.screenshot({path: path.join(SHOTS, 'flow-2-hub.png')});
      if (o.sheet) { await p.keyboard.press('Escape'); await p.waitForTimeout(600); }
      else if (o.hash !== '#/puzzles') await back(p);
    });
    await ok('Kick It finished: back on Home it moves to the end of Daily games', async () => {
      await p.evaluate(() => { location.hash = '#/puzzles/kick'; });
      await p.waitForFunction(() => location.hash === '#/puzzles/kick'); await p.waitForTimeout(900);
      await p.evaluate(async () => {
        const K = await import('/js/core/kick.js'), n = K.todayNumber();
        const v = JSON.parse(localStorage.getItem('gg-v3-kick1') || '{"days":{}}');
        v.days[n] = {r: [['good', 30], ['good', 35], ['good', 40], ['good', 44], ['good', 47], ['good', 50], ['good', 52], ['short', 55], ['wide', 57], ['short', 60]], done: true, at: Date.now()}; v.played = 1;
        localStorage.setItem('gg-v3-kick1', JSON.stringify(v));
        window.__ks = K.dayState(n);
      });
      const made = await p.evaluate(() => window.__ks.official && window.__ks.official.made);
      await back(p);
      await p.screenshot({path: path.join(SHOTS, 'flow-3-kick-done-mid.png')});
      await p.waitForTimeout(900);
      const d = await dash(p);
      const ids = Object.fromEntries(d.rows.map(x => [x.id, x.cells.map(c => c.key)]));
      assert.deepEqual(ids.daily, ['puzzles', '17-0', 'drill', 'return', 'blitz', 'kick']);
      const kick = d.rows.find(x => x.id === 'daily').cells[5];
      assert.equal(kick.st, `${made} made`); assert.match(kick.deco, new RegExp(`chip is-neutral:${made} MADE`));
      assert.match(kick.label, /^Kick It\. Played today: \d+ made\.$/);
      assert.equal(d.hero, null);
      assert.deepEqual(d.rows.map(x => x.id), ['daily', 'anytime', 'pins', 'watch']);
      assert.equal(d.rows.find(x => x.id === 'daily').meta.replace(/\d+h \d+m|\d+m/, 'T'), '5 left · resets in T');
      await p.screenshot({path: path.join(SHOTS, 'flow-4-kick-done.png')});
      await p.evaluate(() => { document.querySelector('.dh-row[data-row="daily"] [data-dh-game="kick"]').scrollIntoView({block: 'center', inline: 'center'}); });
      await p.waitForTimeout(300);
      await p.screenshot({path: path.join(SHOTS, 'flow-5-played-row.png')});
      await p.evaluate(() => { document.querySelector('.screen.v-puzzles').scrollTop = 0; });
    });
    await ok('a stand-in board: places on the tiles, Daily Puzzles to the end once it\'s on the board', async () => {
      await p.evaluate(async () => {
        const D = await import('/js/core/daily.js'), K = await import('/js/core/kick.js'), n = K.todayNumber();
        const entry = {...D.boardEntry(), p: 640, r: D.relOf(D.PNUM)};
        const docs = [
          {id: 'doc-mason', nick: 'Mason', days: {[D.PNUM]: entry}, total: 640, played: 1, kk1: {[n]: {m: 7, l: 52, y: 300, k: 10, t: Date.now() - 5000}}},
          {id: 'doc-evan', nick: 'Evan', days: {[D.PNUM]: {...entry, p: 700}}, total: 700, played: 1, kk1: {[n]: {m: 9, l: 55, y: 400, k: 10, t: Date.now() - 9000}}},
          {id: 'doc-zed', nick: 'Zed', g: true, days: {[D.PNUM]: {...entry, p: 500}}, total: 500, played: 1},
          {id: 'doc-x', nick: 'Nobody', days: {[D.PNUM]: {...entry, p: 799}}, total: 799, played: 1}];
        Object.assign(D.LB, {ready: true, synced: true, off: false, err: null, uid: 'doc-mason', raw: docs.slice(0, 3), all: docs, players: docs.slice(0, 3), put: null, merge: null});
        D.__dev.emit('lb', {prev: [], why: 'snapshot'});
      });
      await p.waitForTimeout(700);
      let d = await dash(p);
      console.log('     after the board:', d.shape, '| pending:', d.pending, '| hero', d.hero);
      // (Home is quiet here: nothing touched for 8 s? the last touch was the tile's click: so the new shape may wait)
      await p.evaluate(async () => { const s = (await import('/js/views/dashboard.js')).__dev; s.flush('show'); });
      await p.waitForTimeout(900);
      d = await dash(p);
      const daily = d.rows.find(x => x.id === 'daily').cells, done = daily.slice(daily.findIndex(c => c.key === 'puzzles'));
      console.log('     daily games:', JSON.stringify(daily.map(c => [c.key, c.st, c.deco])));
      assert.deepEqual(done.map(c => c.key), ['puzzles', 'kick'], 'the finished ones at the end, in the catalogue’s order'); assert.equal(done[0].st, '640 pts · other phone');
      assert.equal(d.hero, null);
      await p.screenshot({path: path.join(SHOTS, 'flow-6-board.png')});
    });
    console.log('errors:', JSON.stringify(errors));
    await c.close();
  } finally { await b.close(); s.close(); }
  console.log(fails ? `${fails} FAILED` : 'flow: all passed');
})().catch(e => { console.error(e); process.exit(1); });
