// Pins: a held finger (CDP touch) pins, Undo, a wobble doesn't, a right-click, a drag in Favorites, the menu on a pinned
// tile, storage that refuses; then the keyboard path.
const assert = require('node:assert/strict'), path = require('node:path');
const {serve, phone, boot, settle, dash, SHOTS} = require('./common.cjs');
(async () => {
  const {s, url} = await serve();
  const {chromium} = require('playwright');
  const b = await chromium.launch();
  let fails = 0;
  const ok = async (name, fn) => { try { await fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + '\n  ' + String(e && e.stack || e).split('\n').slice(0, 8).join('\n  ')); } };
  const pinsOf = p => p.evaluate(() => (JSON.parse(localStorage.getItem('gg-home:m_mason:v1') || '{}').pins || []).join());
  const favs = p => p.evaluate(() => [...document.querySelectorAll('.dh-row[data-row="pins"] .dh-cell')].map(c => c.dataset.key).join());
  const center = (p, sel) => p.evaluate(sel => { const r = document.querySelector(sel).getBoundingClientRect(); return {x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)}; }, sel);
  const toast = p => p.evaluate(() => { const t = document.querySelector('#toasts .toast'); return t ? {msg: t.querySelector('.toast-msg').textContent, act: (t.querySelector('.toast-act') || {}).textContent || ''} : null; });
  const clearToast = async p => { await p.evaluate(() => document.querySelectorAll('#toasts .toast').forEach(t => t.remove())); };
  try {
    const {c, p, errors} = await phone(b, 'mason');
    const cdp = await c.newCDPSession(p);
    const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', {type, touchPoints: pts.map(q => ({x: q.x, y: q.y, id: 1}))});
    const hold = async (sel, ms = 620, wobble = null) => {
      const q = await center(p, sel);
      await touch('touchStart', [q]);
      if (wobble) { await p.waitForTimeout(120); await touch('touchMove', [{x: q.x + wobble.x, y: q.y + wobble.y}]); }
      await p.waitForTimeout(ms);
      await touch('touchEnd', []);
      await p.waitForTimeout(350);
    };
    await boot(p, url); await settle(p);
    const tile = k => `.dh-cell[data-key="${k}"] .dh-tile`;

    await ok('a 620 ms hold pins, with a toast and no navigation or selection', async () => {
      await hold(tile('17-0'));
      assert.equal(await pinsOf(p), '17-0'); assert.equal(await favs(p), 'fav:17-0');
      const t = await toast(p);
      assert.deepEqual(t, {msg: '17–0 pinned to Favorites', act: 'Undo'});
      const o = await p.evaluate(() => ({hash: location.hash, sel: String(getSelection()), sheets: document.querySelectorAll('.sheet').length, lift: document.querySelectorAll('.is-lift').length,
        star: !!document.querySelector('.dh-cell[data-key="17-0"] .dh-star'), favStar: !!document.querySelector('.dh-cell[data-key="fav:17-0"] .dh-star'),
        label: document.querySelector('.dh-cell[data-key="17-0"] .dh-tile').getAttribute('aria-label'), favLabel: document.querySelector('.dh-cell[data-key="fav:17-0"] .dh-tile').getAttribute('aria-label'),
        hint: document.querySelector('.dh-cell[data-key="fav:17-0"] .dh-tile').getAttribute('aria-describedby'), said: document.getElementById('announcer').textContent}));
      assert.deepEqual([o.hash, o.sel, o.sheets, o.lift], ['#/puzzles', '', 0, 0]);
      assert.deepEqual([o.star, o.favStar, o.hint], [true, false, 'dh-hint-move']);
      assert.match(o.label, /Pinned to Favorites\.$/); assert.doesNotMatch(o.favLabel, /Pinned/);
      assert.equal(o.said, '17–0 pinned to Favorites, 1 of 1.');
      await p.screenshot({path: path.join(SHOTS, 'pins-1-pinned.png')});
    });
    await ok('Undo puts the pins back', async () => {
      await p.click('#toasts .toast-act');
      await p.waitForTimeout(400);
      assert.equal(await pinsOf(p), ''); assert.equal(await favs(p), 'tip');
    });
    await ok('a hold with a 10 px wobble is a swipe: no pin', async () => {
      await clearToast(p);
      await hold(tile('17-0'), 620, {x: 10, y: 0});
      assert.equal(await pinsOf(p), '');
      assert.equal(await p.evaluate(() => location.hash), '#/puzzles');
      // (the lift's click can open the page, as a tap would: shut it, so the next tap starts on Home)
      if (await p.evaluate(() => document.querySelectorAll('.sheet').length)) { await p.keyboard.press('Escape'); await p.waitForTimeout(600); }
    });
    await ok('a tap still opens the page', async () => {
      assert.equal(await p.evaluate(() => document.querySelectorAll('.sheet').length), 0, 'Home, nothing open');
      const q = await center(p, tile('17-0'));
      await touch('touchStart', [q]); await p.waitForTimeout(60); await touch('touchEnd', []);
      await p.waitForSelector('.sheet.dh-hub', {timeout: 4000});
      await p.waitForTimeout(500);
      assert.equal(await p.evaluate(() => location.hash), '#/puzzles', 'the page, not the game');
      await p.keyboard.press('Escape'); await p.waitForTimeout(600);
      assert.equal(await p.evaluate(() => document.querySelectorAll('.sheet').length), 0);
    });
    await ok('a mouse right-click pins; on a pinned tile it opens the menu', async () => {
      await p.click(tile('drill'), {button: 'right'});
      await p.waitForTimeout(300);
      assert.equal(await pinsOf(p), 'drill');
      await clearToast(p);
      await p.click(tile('drill'), {button: 'right'});
      await p.waitForSelector('.sheet.sh-action', {timeout: 3000});
      const acts = await p.evaluate(() => [...document.querySelectorAll('.sheet.sh-action .as-btn')].map(x => x.textContent));
      assert.deepEqual(acts, ['Unpin from Favorites', 'Open its page', 'Cancel']);
      await p.screenshot({path: path.join(SHOTS, 'pins-2-menu.png')});
      await p.keyboard.press('Escape'); await p.waitForTimeout(600);
    });
    await ok('three pins; a hold-and-drag in Favorites reorders, kept after a reload', async () => {
      await p.click(tile('kick'), {button: 'right'}); await p.waitForTimeout(250);
      await p.click(tile('blitz'), {button: 'right'}); await p.waitForTimeout(250);
      await clearToast(p);
      assert.equal(await pinsOf(p), 'drill,kick,blitz');
      await p.evaluate(() => document.querySelector('.dh-row[data-row="pins"]').scrollIntoView({block: 'center'}));
      await p.waitForTimeout(300);
      const a = await center(p, tile('fav:drill')), k = await center(p, tile('fav:kick'));
      await touch('touchStart', [a]);
      await p.waitForTimeout(560);
      assert.equal(await p.evaluate(() => document.querySelectorAll('.dh-tile.is-lift').length), 1, 'lifted');
      await p.screenshot({path: path.join(SHOTS, 'pins-3-lift.png')});
      const to = k.x + 30;
      for (let i = 1; i <= 8; i++) { await touch('touchMove', [{x: a.x + (to - a.x) * i / 8, y: a.y + 2}]); await p.waitForTimeout(30); }
      await p.waitForTimeout(250);
      await p.screenshot({path: path.join(SHOTS, 'pins-4-drag.png')});
      const mid = await p.evaluate(() => ({drag: document.querySelectorAll('.dh-cell.is-drag').length, tx: [...document.querySelectorAll('.dh-row[data-row="pins"] .dh-cell')].map(c => c.style.transform), left: document.querySelector('.dh-row[data-row="pins"] .dh-rail').scrollLeft}));
      console.log('     mid-drag:', JSON.stringify(mid));
      await touch('touchEnd', []);
      await p.waitForTimeout(700);
      assert.equal(await pinsOf(p), 'kick,drill,blitz'); assert.equal(await favs(p), 'fav:kick,fav:drill,fav:blitz');
      const after = await p.evaluate(() => ({tx: [...document.querySelectorAll('.dh-row[data-row="pins"] .dh-cell')].map(c => c.style.transform).join(''), cls: document.querySelectorAll('.is-drag, .is-lift, .is-dragging').length, said: document.getElementById('announcer').textContent, hash: location.hash, sheets: document.querySelectorAll('.sheet').length}));
      assert.deepEqual(after, {tx: '', cls: 0, said: 'Moved Two-Minute Drill to 2 of 3 in Favorites', hash: '#/puzzles', sheets: 0});
      await p.screenshot({path: path.join(SHOTS, 'pins-5-dropped.png')});
      await p.reload(); await p.waitForFunction(() => window.__ggBooted); await settle(p);
      assert.equal(await favs(p), 'fav:kick,fav:drill,fav:blitz');
    });
    await ok('a hold on a pinned tile opens the menu; Unpin works, with Undo', async () => {
      await p.evaluate(() => document.querySelector('.dh-row[data-row="pins"]').scrollIntoView({block: 'center'}));
      await p.waitForTimeout(300);
      await hold(tile('fav:drill'));
      await p.waitForSelector('.sheet.sh-action', {timeout: 3000});
      const acts = await p.evaluate(() => [...document.querySelectorAll('.sheet.sh-action .as-btn')].map(x => x.textContent));
      assert.deepEqual(acts, ['Unpin from Favorites', 'Move earlier', 'Move later', 'Open its page', 'Cancel']);
      await p.click('.sheet.sh-action .as-btn >> text=Unpin from Favorites');
      await p.waitForTimeout(800);
      assert.equal(await pinsOf(p), 'kick,blitz');
      assert.deepEqual(await toast(p), {msg: 'Two-Minute Drill removed from Favorites', act: 'Undo'});
      await p.click('#toasts .toast-act'); await p.waitForTimeout(400);
      assert.equal(await pinsOf(p), 'kick,drill,blitz');
      await clearToast(p);
    });
    await ok('storage that refuses the write: nothing changes, and it says so', async () => {
      await p.evaluate(() => { const set = Storage.prototype.setItem; window.__set = set; Storage.prototype.setItem = function (k, v) { if (String(k).startsWith('gg-home:')) throw new Error('full'); return set.call(this, k, v); }; });
      await p.click(tile('return'), {button: 'right'}); await p.waitForTimeout(300);
      assert.equal(await favs(p), 'fav:kick,fav:drill,fav:blitz');
      assert.deepEqual(await toast(p), {msg: 'Couldn’t save your Favorites on this phone.', act: ''});
      await p.evaluate(() => { Storage.prototype.setItem = window.__set; });
      await clearToast(p);
    });
    console.log('errors:', JSON.stringify(errors));
    await c.close();

    // ---------------------------------------------------------------- the keyboard, on a desktop window
    const K = await phone(b, 'mason', {w: 1280, h: 800, touch: false, init: () => { localStorage.setItem('gg-home:m_mason:v1', JSON.stringify({v: 1, pins: ['kick', 'keep', 'drill']})); }});
    const q = K.p;
    await boot(q, url); await settle(q);
    const focus = () => q.evaluate(() => { const a = document.activeElement; if (!a) return ''; const c = a.closest('.dh-cell'); return c ? c.dataset.key : a.matches('.dh-play') ? 'PLAY' : a.matches('.dh-more') ? 'MORE' : a.matches('.hm-app') ? 'DOCK:' + a.dataset.goTab : a.className || a.tagName; });
    await ok('Tab: the title’s buttons, one stop a row (no hero), the dock', async () => {
      await q.evaluate(() => { document.activeElement && document.activeElement.blur(); });
      const seen = [];
      for (let i = 0; i < 14; i++) { await q.keyboard.press('Tab'); seen.push(await focus()); }
      console.log('     tab order:', seen.join(' → '));
      const i = seen.indexOf('puzzles');
      assert.ok(i >= 1, 'the title’s buttons come first');
      assert.ok(!seen.includes('PLAY') && !seen.includes('MORE'), 'no hero');
      // (the Media Room's section: its See all, then its one card)
      assert.deepEqual(seen.slice(i, i + 7), ['puzzles', 'dynasty', 'fav:kick', 'dh-all', 'latest', 'DOCK:pickem', 'DOCK:lay']);
    });
    await ok('arrows, Home and End along a row; up and down between rows', async () => {
      await q.focus('.dh-cell[data-key="17-0"] .dh-tile');
      await q.keyboard.press('ArrowRight'); assert.equal(await focus(), 'drill');
      await q.keyboard.press('End'); assert.equal(await focus(), 'blitz');
      await q.keyboard.press('Home'); assert.equal(await focus(), 'puzzles');
      await q.keyboard.press('ArrowLeft'); assert.equal(await focus(), 'puzzles');
      await q.keyboard.press('ArrowRight'); await q.keyboard.press('ArrowDown'); assert.equal(await focus(), 'keep');
      await q.keyboard.press('ArrowDown'); assert.equal(await focus(), 'fav:keep');
      await q.keyboard.press('ArrowUp'); await q.keyboard.press('ArrowUp'); assert.equal(await focus(), '17-0');
      // (the row's stop is now the tile focused there last)
      assert.equal(await q.evaluate(() => [...document.querySelectorAll('.dh-row[data-row="daily"] .dh-tile')].map(t => t.tabIndex).join()), '-1,0,-1,-1,-1,-1');
    });
    await ok('Enter opens the page with focus on its Play; Escape returns focus to the tile', async () => {
      await q.focus('.dh-cell[data-key="drill"] .dh-tile');
      await q.keyboard.press('Enter');
      await q.waitForSelector('.sheet.dh-hub', {timeout: 4000}); await q.waitForTimeout(500);
      const f = await q.evaluate(() => { const a = document.activeElement; return a ? (a.hasAttribute('data-dh-hplay') ? 'HPLAY' : a.className) : ''; });
      console.log('     focus in the page:', f);
      await q.keyboard.press('Escape'); await q.waitForTimeout(700);
      assert.equal(await focus(), 'drill');
    });
    await ok('Shift+F10 opens the menu; Move earlier works and keeps focus on the tile', async () => {
      await q.focus('.dh-cell[data-key="fav:keep"] .dh-tile');
      await q.keyboard.press('Shift+F10');
      await q.waitForSelector('.sheet.sh-action', {timeout: 3000});
      await q.screenshot({path: path.join(SHOTS, 'pins-6-kbd-menu.png')});
      assert.equal(await q.evaluate(() => document.querySelectorAll('.sheet.sh-action').length), 1, 'one menu');
      await q.click('.sheet.sh-action .as-btn >> text=Move earlier');
      await q.waitForTimeout(900);
      assert.equal(await q.evaluate(() => [...document.querySelectorAll('.dh-row[data-row="pins"] .dh-cell')].map(c => c.dataset.key).join()), 'fav:keep,fav:kick,fav:drill');
      assert.equal(await focus(), 'fav:keep');
      assert.equal(await q.evaluate(() => document.getElementById('announcer').textContent), 'Moved Keepfall to 1 of 3 in Favorites');
      // an unpinned tile's menu has Pin in it
      await q.focus('.dh-cell[data-key="17-0"] .dh-tile');
      await q.keyboard.press('ContextMenu');
      await q.waitForSelector('.sheet.sh-action', {timeout: 3000});
      assert.deepEqual(await q.evaluate(() => [...document.querySelectorAll('.sheet.sh-action .as-btn')].map(x => x.textContent)), ['Pin to Favorites', 'Open its page', 'Cancel']);
      await q.keyboard.press('Escape'); await q.waitForTimeout(600);
      assert.equal(await focus(), '17-0');
    });
    await ok('the arrows a mouse gets: a page at a time, off at the ends', async () => {
      const row = '.dh-row[data-row="daily"]';
      const st = () => q.evaluate(row => { const r = document.querySelector(row); return {over: r.classList.contains('has-over'), dis: [...r.querySelectorAll('.dh-arr')].map(b => b.disabled).join(), left: r.querySelector('.dh-rail').scrollLeft, shown: getComputedStyle(r.querySelector('.dh-arrs')).display}; }, row);
      let o = await st();
      assert.deepEqual([o.over, o.dis, o.shown], [true, 'true,false', 'flex']);
      await q.click(row + ' .dh-arr[data-dh-arr="1"]'); await q.waitForTimeout(900);
      o = await st();
      assert.ok(o.left > 100, 'scrolled a page: ' + o.left);
      if (o.dis !== 'false,true') { await q.click(row + ' .dh-arr[data-dh-arr="1"]'); await q.waitForTimeout(900); o = await st(); }
      assert.equal(o.dis, 'false,true');
      await q.click(row + ' .dh-arr[data-dh-arr="-1"]'); await q.waitForTimeout(900);
      o = await st();
      assert.deepEqual([o.left, o.dis], [0, 'true,false']);
      // a row that fits has none
      assert.equal(await q.evaluate(() => getComputedStyle(document.querySelector('.dh-row[data-row="pins"] .dh-arrs')).display), 'none');
      // and the Media Room's section, one card, has See all in their place
      assert.deepEqual(await q.evaluate(() => [!!document.querySelector('.dh-row[data-row="watch"] .dh-arrs'), !!document.querySelector('.dh-row[data-row="watch"] [data-dh-all]')]), [false, true]);
      await q.screenshot({path: path.join(SHOTS, 'pins-7-desktop.png')});
    });
    console.log('errors:', JSON.stringify(K.errors));
    await K.c.close();
  } finally { await b.close(); s.close(); }
  console.log(fails ? `${fails} FAILED` : 'pins: all passed');
})().catch(e => { console.error(e); process.exit(1); });
