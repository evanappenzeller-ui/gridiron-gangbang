// Signals: a live challenge (through core/rivals-live.js on a stand-in board), a raid, a finished upgrade, a free pack,
// being passed, a new press conference; LB.all alone gives nothing; no save is made for a profile without one.
const assert = require('node:assert/strict'), path = require('node:path');
const {serve, phone, boot, settle, dash, SHOTS} = require('./common.cjs');
(async () => {
  const {s, url} = await serve();
  const {chromium} = require('playwright');
  const b = await chromium.launch();
  let fails = 0;
  const ok = async (name, fn) => { try { await fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + '\n  ' + String(e && e.stack || e).split('\n').slice(0, 8).join('\n  ')); } };
  const flush = async (p, why = 'show') => { await p.evaluate(async why => { (await import('/js/views/dashboard.js')).__dev.flush(why); }, why); await p.waitForTimeout(700); };
  const pagePlay = async (p, key) => {
    await p.evaluate(() => { document.querySelector('.screen.v-puzzles').scrollTop = 0; });
    await p.click(`.dh-cell[data-key="${key}"] .dh-tile`);
    await p.waitForSelector('.sheet.dh-hub [data-dh-hplay]', {timeout: 5000}); await p.waitForTimeout(500);
    const o = await p.$eval('.sheet.dh-hub [data-dh-hplay]', e => [e.textContent.trim(), e.getAttribute('aria-label')]);
    await p.keyboard.press('Escape'); await p.waitForTimeout(700);
    return o;
  };
  const cell = (d, key) => { for (const r of d.rows) for (const c of r.cells) if (c.key === key) return {...c, row: r.id, i: r.cells.indexOf(c)}; return null; };
  // a stand-in board: Mason's own doc and others; docs: extra fields a doc
  const board = (p, o = {}) => p.evaluate(async o => {
    const D = await import('/js/core/daily.js');
    const entry = {...D.boardEntry(), r: D.relOf(D.PNUM)};
    const mine = {id: 'doc-mason', nick: 'Mason', total: 0, played: 0, ...(o.pz ? {days: {[D.PNUM]: {...entry, p: o.pz}}, total: o.pz, played: 1} : {}), ...(o.mine || {})};
    const raw = [mine, ...(o.raw || [])], all = [...raw, ...(o.hidden || [])];
    Object.assign(D.LB, {ready: true, synced: true, off: false, err: null, uid: 'doc-mason', raw, all, players: raw, put: async () => {}, merge: async () => {}});
    D.__dev.emit('lb', {prev: [], why: 'snapshot'});
    const L = await import('/js/core/rivals-live.js'); L.refresh();
  }, o);
  try {
    // ---------------------------------------------------------------- live
    {
      const {c, p, errors} = await phone(b, 'mason');
      await boot(p, url); await settle(p);
      const now = Date.now();
      const side = {k: 'u_ryan-stewart', on: 1, at: now, b: '', i: {id: 'lvtest12345', to: 'm_mason', at: now, d: [], e: []}, r: null, m: null};
      await ok('a live challenge with puzzles to play: no hero, Rivals leads Play anytime with CHALLENGE', async () => {
        await board(p, {raw: [{id: 'doc-rs', nick: 'Ryan S', rlv: side}]});
        await p.waitForTimeout(500); await flush(p);
        const d = await dash(p);
        assert.equal(d.hero, null);
        const r = cell(d, 'dynasty');
        assert.deepEqual([r.row, r.i, r.st], ['anytime', 0, 'Challenge from Ryan S']);
        assert.deepEqual([r.note, r.noteShown], ['Challenge from Ryan S', true], 'Rivals’ notification under its tile');
        assert.match(r.deco, /dot is-live/); assert.match(r.deco, /chip is-live:CHALLENGE/);
        assert.equal(d.live.k, 'challenge');
        await p.screenshot({path: path.join(SHOTS, 'sig-1-challenge-tile.png')});
      });
      await ok('once the puzzles are done, still no hero: Rivals first in Play anytime, its page Accepts', async () => {
        await board(p, {pz: 640, raw: [{id: 'doc-rs', nick: 'Ryan S', rlv: side}]});
        await p.waitForTimeout(500); await flush(p);
        const d = await dash(p);
        assert.equal(d.hero, null);
        const r = cell(d, 'dynasty');
        assert.deepEqual([r.row, r.i, r.st], ['anytime', 0, 'Challenge from Ryan S']);
        assert.deepEqual(await pagePlay(p, 'dynasty'), ['Accept', 'Accept Ryan S’s live challenge']);
        await p.screenshot({path: path.join(SHOTS, 'sig-2-challenge-tile.png')});
      });
      await ok('declined (the challenge’s own notice): the tile lets it go', async () => {
        await p.evaluate(async () => (await import('/js/core/rivals-live.js')).answer('lvtest12345', false));
        await p.waitForTimeout(400); await flush(p);
        const d = await dash(p);
        assert.equal(d.hero, null); assert.equal(d.live, null); assert.doesNotMatch(cell(d, 'dynasty').deco, /CHALLENGE/);
        const me = await p.evaluate(async () => { const L = await import('/js/core/rivals-live.js'); return JSON.parse(localStorage.getItem('gg-rlv-m_mason') || '{}').r; });
        assert.deepEqual([me.id, me.ok], ['lvtest12345', 0]);
      });
      await ok('a battle you’re in: Back to the table', async () => {
        await p.evaluate(async () => { localStorage.setItem('gg-rlv-m_mason', JSON.stringify({i: null, r: null, m: {id: 'lvbattle123', o: 'u_ryan-stewart', s: 1, d: [], e: [], mv: [], z: '', over: 0, at: Date.now()}})); });
        await p.reload(); await p.waitForFunction(() => window.__ggBooted); await settle(p);
        await board(p, {pz: 640});
        await p.waitForTimeout(600); await flush(p);
        const d = await dash(p);
        assert.equal(d.hero, null);
        const r = cell(d, 'dynasty');
        assert.deepEqual([r.row, r.i], ['anytime', 0]); assert.match(r.deco, /chip is-live:BATTLE/);
        assert.equal((await pagePlay(p, 'dynasty'))[0], 'Back to the table');
        await p.screenshot({path: path.join(SHOTS, 'sig-3-battle-tile.png')});
      });
      console.log('errors:', JSON.stringify(errors));
      await c.close();
    }
    // ---------------------------------------------------------------- the saves: raid, upgrade, pack, ladder, Blitz
    {
      const {c, p, errors} = await phone(b, 'mason');
      await boot(p, url); await settle(p);
      await ok('a profile with no saves: none is made by looking at Home', async () => {
        await board(p, {});
        await p.waitForTimeout(600);
        const keys = await p.evaluate(() => Object.keys(localStorage).filter(k => /^gg-(v3-fr1|dy2|dys2|blitz)/.test(k)));
        assert.deepEqual(keys, []);
        const m = await p.evaluate(async () => { const X = (await import('/js/views/dashboard.js')).__dev.mods; return {F: !!X.F, BB: !!X.BB, L: !!X.L}; });
        assert.deepEqual(m, {F: false, BB: false, L: true}, 'the heavy cores stay unloaded without a save');
      });
      await ok('saves: Castle level, a finished upgrade (BUILT), a free pack and the ladder, Blitz’s best', async () => {
        await p.evaluate(async () => {
          const F = await import('/js/core/realm.js'), now = Date.now();
          const r = F.testRealm(null, now - 3 * 864e5);
          r.at = now - 5000; r.b[1].u = now - 60000; // (an upgrade that finished a minute ago, not looked at)
          const keep = r.b.find(x => x.t === 'keep'); keep.l = 4;
          localStorage.setItem('gg-v3-fr1-m_mason', JSON.stringify(r));
          const d = new Date(now - 864e5), y = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
          localStorage.setItem('gg-dy2-m_mason', JSON.stringify({at: now - 9000, dd: y, so: {g1: 1, g2: 2, g3: 1}}));
          localStorage.setItem('gg-blitz:m_mason:v1', JSON.stringify({best: 2431, coins: 10, runs: 4, coinsBest: 3, days: {}}));
          localStorage.setItem('gg-blitz-ch:m_mason:v1', JSON.stringify({v: 1, xp: 900, lv: 7, n: 3, sw: 0, a: [null, null, null], last: ['', '', '']}));
          const rec = JSON.parse(localStorage.getItem('gg-home:m_mason:v1')); rec.last = {keep: now - 2 * 864e5, dynasty: now - 864e5, blitz: now - 3600e3}; rec.n = {keep: 3, dynasty: 2, blitz: 4};
          localStorage.setItem('gg-home:m_mason:v1', JSON.stringify(rec));
        });
        await p.reload(); await p.waitForFunction(() => window.__ggBooted); await settle(p);
        await board(p, {});
        await p.waitForTimeout(1500); await flush(p);
        const d = await dash(p);
        console.log('     facts:', JSON.stringify(d.facts), '| sigs:', JSON.stringify(Object.fromEntries(Object.entries(d.sigs).map(([k, v]) => [k, v.k]))));
        const keep = cell(d, 'keep'), dy = cell(d, 'dynasty'), bz = cell(d, 'blitz');
        console.log('     blitz:', JSON.stringify(bz));
        assert.deepEqual([keep.row, keep.st], ['anytime', 'Upgrade done']); assert.match(keep.deco, /chip is-neutral:BUILT/);
        assert.deepEqual([dy.row, dy.st], ['anytime', 'Free pack ready']); assert.match(dy.deco, /chip is-neutral:FREE PACK/);
        // (Blitz is a daily game since Dec 2 2026: today's run not yet run, it waits in Daily games however often it was opened)
        assert.equal(bz.row, 'daily'); assert.match(bz.deco, /mark is-beta:BETA/); assert.ok(!d.fin.includes('blitz'));
        assert.deepEqual(d.rows.find(x => x.id === 'anytime').cells.map(x => x.key), ['keep', 'dynasty'], 'by weight, then last opened');
        assert.deepEqual(d.facts.dynasty, {ladder: 4}); assert.equal(d.facts.keep.castle, 4); assert.equal(d.facts.blitz, undefined);
        await p.evaluate(() => document.querySelector('.dh-row[data-row="anytime"]').scrollIntoView({block: 'center'})); await p.waitForTimeout(300);
        await p.screenshot({path: path.join(SHOTS, 'sig-4-keep-playing.png')});
      });
      const raider = at => ({id: 'doc-evan', nick: 'Evan', fr3: {m_evan: {rs: 'gridiron-hub-v3', v: 2, at, b: [{i: 1, t: 'keep', l: 4, x: 10, y: 10, u: 0}], rd: [{id: 'r1', vs: 'p:m_mason', at, by: 'House Evan', bw: 'Evan', ath: 4, st: 1, pc: 50, lt: [100, 50], ls: [10, 5], lb: {}}]}}});
      await ok('a raid only in LB.all (a row the board hides) gives nothing', async () => {
        await board(p, {hidden: [raider(Date.now() - 2 * 3600e3)]});
        await p.waitForTimeout(600); await flush(p);
        const d = await dash(p);
        assert.equal(cell(d, 'keep').st, 'Upgrade done'); assert.equal(d.sigs.keep.k, 'upgrade');
      });
      await ok('a raid on the board as shown: RAIDED, first in Play anytime, the dailies done or not', async () => {
        await board(p, {raw: [raider(Date.now() - 2 * 3600e3)]});
        await p.waitForTimeout(600); await flush(p);
        let d = await dash(p);
        const keep = cell(d, 'keep');
        assert.deepEqual([keep.row, keep.i, keep.st], ['anytime', 0, 'Raided by Evan']);
        // (the only words under a tile: Rivals' and Keepfall's notifications, Dec 2 2026)
        assert.deepEqual([keep.note, keep.noteShown], ['Raided by Evan', true], 'Keepfall’s notification under its tile');
        assert.ok(d.rows.filter(r => r.id !== 'watch').every(r => r.cells.every(x => ['keep', 'dynasty'].includes(x.key.replace('fav:', '')) || !x.noteShown)), 'nothing under the other game tiles'); assert.match(keep.deco, /dot is-wait/); assert.match(keep.deco, /chip is-wait:RAIDED/);
        assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector('.dh-cell[data-key="keep"] .dh-st')).color), 'rgb(255, 205, 74)', 'the signal’s words in the skin’s gold');
        await p.screenshot({path: path.join(SHOTS, 'sig-5-raided.png')});
        // every daily game done (their cores stubbed), puzzles on the board
        await p.evaluate(async () => {
          const G = await import('/js/views/games.js'), C = G.__dev.cores;
          const base = {todayNumber: () => 9, testing: () => false, boardState: () => 'ready', setTest() {}, seasonRows: () => []};
          C.sv = {...base, dayState: () => ({played: {w: 14, l: 3, ppg: 27.4}, pick: [1, 2, 3, 4, 5]}), boardRows: () => []};
          C.dr = {...base, game: () => ({us: 24, them: 21}), resultText: () => ({sub: ''}), gradeOf: () => ({grade: 91}), gradeLetter: () => 'A-', dayState: () => ({acts: [1], result: 'W'}), boardRows: () => []};
          C.kk = {...base, dayState: () => ({official: {made: 7, longest: 52}, list: [], made: 7, missed: 3}), boardRows: () => []};
          C.rm = {...base, live: () => false, dayState: () => ({official: {yards: 412, tds: 4}}), boardRows: () => []};
          // (and today's Blitz run, on the phone)
          const B = await import('/js/core/blitz.js'), r = B.load('m_mason');
          r.days[B.dayNumber()] = {y: 812, c: 9, t: Date.now() - 6e4, r: 1}; B.save(r, 'm_mason');
        });
        await board(p, {pz: 640, raw: [raider(Date.now() - 2 * 3600e3)]});
        await p.waitForTimeout(600); await flush(p);
        d = await dash(p);
        assert.equal(d.hero, null);
        assert.deepEqual([cell(d, 'keep').row, cell(d, 'keep').i, cell(d, 'keep').st], ['anytime', 0, 'Raided by Evan']);
        assert.equal((await pagePlay(p, 'keep'))[0], 'See your realm');
        assert.deepEqual(d.rows.find(x => x.id === 'daily').cells.map(x => x.key), ['puzzles', '17-0', 'drill', 'kick', 'return', 'blitz']);
        assert.deepEqual(d.fin, ['puzzles', '17-0', 'drill', 'kick', 'return', 'blitz'], 'every daily game done');
        await p.evaluate(() => { document.querySelector('.screen.v-puzzles').scrollTop = 0; }); await p.waitForTimeout(200);
        await p.screenshot({path: path.join(SHOTS, 'sig-6-raid-done.png')});
        await p.evaluate(() => document.querySelector('.dh-row[data-row="daily"]').scrollIntoView({block: 'center'})); await p.waitForTimeout(300);
        await p.screenshot({path: path.join(SHOTS, 'sig-7-all-done.png')});
      });
      console.log('errors:', JSON.stringify(errors));
      await c.close();
    }
    // ---------------------------------------------------------------- passed, and a new press conference
    {
      const {c, p, errors} = await phone(b, 'mason', {init: () => {
        const K = 'gg-home:m_mason:v1';
        if (!localStorage.getItem(K)) localStorage.setItem(K, JSON.stringify({v: 1, pk: '2026-w8', pkAt: 0, last: {media: Date.now() - 5 * 864e5}, n: {media: 2}}));
      }});
      await boot(p, url); await settle(p);
      await p.waitForTimeout(2500); // (the press conferences come in at idle)
      const eyebrow = () => p.$eval('.dh-row[data-row="watch"] .dh-lv-eb', e => e.textContent);
      await ok('a press conference newer than the one this phone knew: NEW VIDEO on the Media Room’s card', async () => {
        await flush(p);
        const d = await dash(p);
        const m = cell(d, 'latest');
        console.log('     media:', JSON.stringify(m), '| sig', JSON.stringify(d.sigs.media && d.sigs.media.item));
        assert.deepEqual([m.row, m.nm, m.st, await eyebrow()], ['watch', 'Evan Faces the Media', 'Week 10', 'NEW VIDEO']); assert.match(m.deco, /dot is-wait/);
        assert.match(m.label, /^New video: Evan Faces the Media\. Week 10\./);
        assert.deepEqual(d.rows.find(x => x.id === 'watch').cells.map(x => x.key), ['latest'], 'the newest video alone');
      });
      await ok('passed on a daily board: first seen 1st, then Evan goes ahead: PASSED, first of Daily games’ finished ones', async () => {
        const kickDoc = (m, t) => ({kk1: {[1]: {}}, __m: m, __t: t});
        await p.evaluate(async () => {
          const G = await import('/js/views/games.js'), C = G.__dev.cores;
          window.__rows = [{rank: 1, name: 'Mason', me: true, key: 'm_mason', m: 7, l: 52}];
          C.kk = {todayNumber: () => 9, testing: () => false, boardState: () => 'ready', setTest() {}, seasonRows: () => [], dayState: () => ({official: {made: 7, longest: 52}, list: [], made: 7, missed: 3}), boardRows: () => window.__rows};
        });
        await flush(p);
        let d = await dash(p);
        assert.equal(cell(d, 'kick').st, '7 made · 1st of 1');
        // a board the server hasn't confirmed (a first snapshot from the cache) is never the baseline
        assert.ok(!await p.evaluate(async () => (await import('/js/core/daily.js')).LB.synced), 'the stand-in board starts unconfirmed');
        assert.ok(!(JSON.parse(await p.evaluate(() => localStorage.getItem('gg-home:m_mason:v1'))).pl || {}).kick, 'no baseline from an unconfirmed board');
        await p.evaluate(async () => { (await import('/js/core/daily.js')).LB.synced = true; });
        await flush(p, 'lb');
        assert.equal(JSON.parse(await p.evaluate(() => localStorage.getItem('gg-home:m_mason:v1'))).pl.kick.r, 1);
        await p.evaluate(() => { window.__rows = [{rank: 1, name: 'Evan', key: 'm_evan', managerId: 'evan', m: 9, l: 55}, {rank: 2, name: 'Mason', me: true, key: 'm_mason', m: 7, l: 52}]; });
        await flush(p, 'lb');
        d = await dash(p);
        const k = cell(d, 'kick');
        const daily = d.rows.find(x => x.id === 'daily').cells.map(x => x.key);
        assert.deepEqual([k.row, k.i, k.st], ['daily', daily.length - d.fin.length, 'Evan passed you'], `after the ones to play, first of the finished (${daily} | ${d.fin})`);
        // (finished: its tile is today's scoreboard, Evan over you, the signal's gold dot by its title in place of the
        //  PASSED chip, which would cover the rows; the tile's label still says "Evan passed you")
        assert.equal(d.fin[0], 'kick'); assert.match(k.deco, /dot is-wait/); assert.doesNotMatch(k.deco, /chip/);
        assert.deepEqual(k.board, {title: 'Kick It', rows: [['1', 'Evan', '9', false], ['2', 'Mason', '7', true]]});
        assert.equal(d.hero, null);
        await p.evaluate(() => document.querySelector('.dh-row[data-row="daily"] [data-dh-game="kick"]').scrollIntoView({block: 'center', inline: 'center'})); await p.waitForTimeout(300);
        await p.screenshot({path: path.join(SHOTS, 'sig-8-passed.png')});
      });
      await ok('opening the game and coming back clears it', async () => {
        await p.evaluate(() => { location.hash = '#/puzzles/kick'; });
        await p.waitForFunction(() => location.hash === '#/puzzles/kick'); await p.waitForTimeout(900);
        await p.evaluate(() => history.back()); await p.waitForTimeout(1200);
        const d = await dash(p);
        assert.equal(cell(d, 'kick').st, '7 made · 2nd of 2');
      });
      await ok('the press conference: NEW VIDEO on the Media Room’s card (no hero); its card goes to its title page', async () => {
        await p.evaluate(async () => {
          const G = await import('/js/views/games.js'), C = G.__dev.cores, D = await import('/js/core/daily.js');
          const base = {todayNumber: () => 9, testing: () => false, boardState: () => 'ready', setTest() {}, seasonRows: () => []};
          C.sv = {...base, dayState: () => ({played: {w: 17, l: 0, ppg: 40}, pick: [1, 2, 3, 4, 5]}), boardRows: () => []};
          C.dr = {...base, game: () => ({us: 24, them: 21}), resultText: () => ({sub: ''}), gradeOf: () => ({grade: 91}), gradeLetter: () => 'A-', dayState: () => ({acts: [1], result: 'L'}), boardRows: () => []};
          C.rm = {...base, live: () => false, dayState: () => ({official: {yards: 412, tds: 4}}), boardRows: () => []};
          const entry = {...D.boardEntry(), p: 640, r: D.relOf(D.PNUM)};
          const raw = [{id: 'doc-mason', nick: 'Mason', days: {[D.PNUM]: entry}, total: 640, played: 1}];
          Object.assign(D.LB, {ready: true, synced: true, off: false, err: null, uid: 'doc-mason', raw, all: raw, players: raw});
          D.__dev.emit('lb', {prev: [], why: 'snapshot'});
        });
        await p.waitForTimeout(500); await flush(p);
        const d = await dash(p);
        assert.equal(d.hero, null);
        assert.equal(await eyebrow(), 'NEW VIDEO');
        await p.evaluate(() => document.querySelector('.dh-row[data-row="watch"]').scrollIntoView({block: 'center'})); await p.waitForTimeout(600);
        await p.screenshot({path: path.join(SHOTS, 'sig-9-presser-card.png')});
        await p.click('.dh-row[data-row="watch"] .dh-lv');
        await p.waitForFunction(() => /^#\/puzzles\/media\?v=/.test(location.hash), null, {timeout: 5000});
        await p.waitForTimeout(1500);
        await p.screenshot({path: path.join(SHOTS, 'sig-10-title-page.png')});
        assert.equal(await p.evaluate(() => decodeURIComponent(location.hash)), '#/puzzles/media?v=press:2026-w10');
        await p.keyboard.press('Escape'); await p.waitForTimeout(500);
        await p.evaluate(() => { location.hash = '#/puzzles'; }); await p.waitForTimeout(1200);
        const d2 = await dash(p);
        assert.equal(await eyebrow(), 'LATEST VIDEO', 'opening the Media Room clears it'); assert.doesNotMatch(cell(d2, 'latest').deco, /dot/);
      });
      console.log('errors:', JSON.stringify(errors));
      await c.close();
    }
  } finally { await b.close(); s.close(); }
  console.log(fails ? `${fails} FAILED` : 'signals: all passed');
})().catch(e => { console.error(e); process.exit(1); });
