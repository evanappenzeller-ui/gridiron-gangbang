// Scratch check of the game page (js/views/dash-hub.js), on its own and through the dashboard that's being built
// beside it. node check.cjs [--only=<name part>]
const assert = require('node:assert/strict');
const {serve, phone, boot, standIn, finish, myRows, openHub, shot, done, sleep} = require('./common.cjs');
const want = (process.argv.find(a => a.startsWith('--only=')) || '').slice(7);
const GAMES = ['puzzles', '17-0', 'drill', 'kick', 'return', 'dynasty', 'blitz', 'keep'];
const HUB = '.sheet.dh-hub';
const gone = p => p.waitForFunction(() => !document.querySelector('.sheet.dh-hub'), null, {timeout: 6000});
const up = async p => { await p.waitForSelector(HUB, {timeout: 6000}); await sleep(650); };
const settled = p => p.waitForFunction(async () => (await import('/js/views/games.js')).coresSettled(), null, {timeout: 20000}).catch(() => {});
const focusOf = p => p.evaluate(() => { const a = document.activeElement; return !a ? '' : a.hasAttribute('data-dh-hplay') ? 'play' : a.hasAttribute('data-dh-hpin') ? 'pin' : a.hasAttribute('data-dh-hmove') ? 'move' + a.dataset.dhHmove : a.dataset.dhGame ? 'tile:' + a.dataset.dhGame : a.className || a.tagName; });
const rec = p => p.evaluate(() => JSON.parse(localStorage.getItem('gg-home:m_mason:v1') || '{}'));
const rowNames = p => p.evaluate(() => [...document.querySelectorAll('.sheet.dh-hub .dh-hub-rows .gm-r')].map(r => r.getAttribute('aria-label')));
const season = async (p, v) => { await p.evaluate(v => { const el = document.querySelector('.sheet.dh-hub .sheet-body'), b = document.querySelector(`.sheet.dh-hub [data-seg="dh-hub-board"] [data-value="${v}"]`); el.scrollTop = Math.max(0, b.closest('section').offsetTop - 40); }, v); await p.click(`${HUB} [data-seg="dh-hub-board"] [data-value="${v}"]`); await sleep(350); };

(async () => {
  const {s, url} = await serve();
  let fails = 0, n = 0;
  const ok = async (name, fn) => {
    if (want && !name.includes(want)) return;
    n++;
    try { await fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + '\n  ' + String((e && e.stack) || e).split('\n').slice(0, 10).join('\n  ')); }
  };
  // A phone that has played everything, a board with it on it.
  const played = async (o = {}) => {
    const x = await phone(url, 'mason', o);
    await boot(x.p, url);
    await finish(x.p);
    await boot(x.p, url);
    await standIn(x.p, 'doc-mason', {});
    await myRows(x.p, 'doc-mason');
    await settled(x.p);
    await sleep(300);
    return x;
  };
  // A phone that has played nothing; others are on the board.
  const fresh = async (me = 'mason', o = {}) => {
    const x = await phone(url, me, o);
    await boot(x.p, url);
    await standIn(x.p, 'doc-' + (me || 'x'), {mine: false});
    await settled(x.p);
    await sleep(300);
    return x;
  };
  try {
    await ok('open and close: every page, ✕, Escape and the scrim, focus on Play and back to the tile', async () => {
      const {c, p, errors} = await played();
      for (const [i, id] of GAMES.entries()) {
        const from = `.dh-tile[data-dh-game="${id}"]`, has = !!(await p.$(from));
        assert.equal(await openHub(p, id, {focus: has ? from : null}), true, id + ' has a page');
        await up(p);
        const o = await p.evaluate(() => { const el = document.querySelector('.sheet.dh-hub'); return {label: el.getAttribute('aria-label'), role: el.getAttribute('role'), fit: el.classList.contains('is-fit'), name: el.querySelector('.dh-hub-h').textContent,
          play: el.querySelector('[data-dh-hplay]').textContent.trim(), aria: el.querySelector('[data-dh-hplay]').getAttribute('aria-label'), x: !!el.querySelector('.dh-hub-x[data-sheet-close]'), gc: el.style.getPropertyValue('--gc'),
          inert: document.getElementById('stage').inert, art: el.querySelector('.dh-hub-art img').getAttribute('src'), bg: el.querySelector('.dh-hub-bg').getAttribute('src')}; });
        assert.equal(o.role, 'dialog'); assert.ok(o.label && o.name.toLowerCase() === o.label.toLowerCase(), `${id}: named ${o.label} / ${o.name}`);
        assert.equal(o.fit, id === 'dynasty' || id === 'keep', id + ': fit only for Rivals and Keepfall');
        assert.ok(o.play && o.aria.includes(o.label), `${id}: Play "${o.play}" (${o.aria})`);
        assert.ok(o.x && o.inert && /^#/.test(o.gc), id + ': ✕, the page behind inert, its accent');
        assert.match(o.art, /^img\/games\/tiles\/[a-z]+-v1\.webp$/); assert.match(o.bg, /^img\/games\/tiles\/[a-z]+-bg-v1\.webp$/);
        assert.equal(await focusOf(p), 'play', id + ': focus on Play');
        const how = ['x', 'esc', 'scrim'][i % 3];
        if (how === 'x') await p.click(`${HUB} .dh-hub-x`); else if (how === 'esc') await p.keyboard.press('Escape'); else await p.mouse.click(200, 4);
        await gone(p);
        await sleep(120);
        if (has) assert.equal(await focusOf(p), 'tile:' + id, `${id}: focus back on its tile after ${how}`);
        assert.equal(await p.evaluate(() => document.getElementById('stage').inert), false, id + ': the page behind is live again');
        assert.equal(await p.evaluate(() => location.hash), '#/puzzles', id + ': still Home');
      }
      assert.equal(await openHub(p, 'media'), false, 'the Media Room has no page');
      assert.deepEqual(errors, []);
      await c.close();
    });

    await ok('Play: go(id, {from: hub}) for every page, nothing else; without go, the page finds its own way in', async () => {
      const {c, p, errors} = await played();
      for (const id of GAMES) {
        await openHub(p, id); await up(p);
        await p.evaluate(() => { window.__go.length = 0; });
        await p.click(`${HUB} [data-dh-hplay]`);
        assert.deepEqual(await p.evaluate(() => window.__go), [[id, {from: 'hub'}]], id);
        assert.ok(await p.$(HUB), id + ': the page waits for the dashboard to close it');
        await p.evaluate(() => window.__hub.close()); await gone(p);
      }
      // no go(): Kick It's own page, Daily Puzzles' results
      await openHub(p, 'kick', {go: false}); await up(p);
      await p.click(`${HUB} [data-dh-hplay]`);
      await p.waitForFunction(() => location.hash === '#/puzzles/kick', null, {timeout: 6000});
      await gone(p);
      await p.goBack(); await p.waitForFunction(() => location.hash === '#/puzzles'); await sleep(500);
      await openHub(p, 'puzzles', {go: false, page: false}); await up(p);
      assert.equal(await p.$eval(`${HUB} [data-dh-hplay]`, b => b.textContent.trim()), 'See results');
      await p.click(`${HUB} [data-dh-hplay]`);
      await p.waitForFunction(() => location.hash === '#/puzzles/results', null, {timeout: 6000});
      assert.deepEqual(errors, []);
      await c.close();
    });

    await ok('pins: Pin, the line, Move earlier and later, Unpin; the record follows; a refused write changes nothing and says so', async () => {
      const {c, p, errors} = await played();
      await p.evaluate(async () => { const h = await import('/js/core/home-record.js'); h.setPins(['puzzles', 'keep']); });
      await openHub(p, 'kick'); await up(p);
      const ctl = () => p.evaluate(() => { const el = document.querySelector('.sheet.dh-hub'), pin = el.querySelector('[data-dh-hpin]'); return {pressed: pin.getAttribute('aria-pressed'), label: pin.getAttribute('aria-label'), icon: pin.querySelector('use').getAttribute('href'),
        line: (el.querySelector('.dh-hub-fav-t') || {}).textContent || '', moves: [...el.querySelectorAll('[data-dh-hmove]')].map(b => b.textContent), h: [...el.querySelectorAll('[data-dh-hmove]')].map(b => Math.round(b.getBoundingClientRect().height))}; });
      assert.deepEqual(await ctl(), {pressed: 'false', label: 'Pin Kick It to Favorites', icon: '#i-star', line: '', moves: [], h: []});
      await p.click(`${HUB} [data-dh-hpin]`);
      assert.deepEqual(await ctl(), {pressed: 'true', label: 'Kick It is in Favorites: unpin', icon: '#i-star-fill', line: 'In Favorites · 3 of 3', moves: ['Move earlier'], h: [44]});
      assert.deepEqual((await rec(p)).pins, ['puzzles', 'keep', 'kick']);
      assert.equal(await focusOf(p), 'pin');
      await p.click(`${HUB} [data-dh-hmove="-1"]`);
      assert.deepEqual((await rec(p)).pins, ['puzzles', 'kick', 'keep']);
      let o = await ctl();
      assert.deepEqual([o.line, o.moves], ['In Favorites · 2 of 3', ['Move earlier', 'Move later']]);
      assert.equal(await focusOf(p), 'move-1', 'focus stays on Move earlier');
      await p.keyboard.press('Enter'); // (the keyboard, on the focused button)
      assert.deepEqual((await rec(p)).pins, ['kick', 'puzzles', 'keep']);
      o = await ctl();
      assert.deepEqual([o.line, o.moves], ['In Favorites · 1 of 3', ['Move later']]);
      assert.equal(await focusOf(p), 'move1', 'at the front its button is gone: focus on Move later');
      await p.click(`${HUB} [data-dh-hmove="1"]`); await p.click(`${HUB} [data-dh-hmove="1"]`);
      assert.deepEqual((await rec(p)).pins, ['puzzles', 'keep', 'kick']);
      assert.equal(await focusOf(p), 'move-1');
      // the dashboard hears it: Favorites has Kick It last
      await sleep(500);
      assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.dh-row[data-row="pins"] .dh-tile[data-dh-game]')].map(t => t.dataset.dhGame)), ['puzzles', 'keep', 'kick'], 'Home’s Favorites row follows');
      // storage that refuses: nothing changes, a toast says so
      await p.evaluate(() => { const set = Storage.prototype.setItem; window.__unrefuse = () => { Storage.prototype.setItem = set; }; Storage.prototype.setItem = function (k, v) { if (String(k).startsWith('gg-home:')) throw new Error('full'); return set.call(this, k, v); }; });
      await p.click(`${HUB} [data-dh-hpin]`);
      await p.waitForSelector('.toast');
      assert.equal(await p.$eval('.toast .toast-msg', t => t.textContent), 'Couldn’t save your Favorites on this phone.');
      assert.deepEqual([(await ctl()).pressed, (await ctl()).line, (await rec(p)).pins], ['true', 'In Favorites · 3 of 3', ['puzzles', 'keep', 'kick']]);
      await p.click(`${HUB} [data-dh-hmove="-1"]`);
      assert.deepEqual([(await ctl()).line, (await rec(p)).pins], ['In Favorites · 3 of 3', ['puzzles', 'keep', 'kick']], 'a refused move moves nothing');
      await p.evaluate(() => window.__unrefuse());
      await p.click(`${HUB} [data-dh-hpin]`);
      assert.deepEqual([(await ctl()).pressed, (await ctl()).line, (await rec(p)).pins], ['false', '', ['puzzles', 'keep']]);
      assert.equal(await focusOf(p), 'pin');
      // another tab pins it: the page follows
      await p.evaluate(async () => { const h = await import('/js/core/home-record.js'); h.pin('kick'); });
      await sleep(200);
      assert.equal((await ctl()).line, 'In Favorites · 3 of 3');
      assert.deepEqual(errors.filter(e => !/full/.test(e)), []);
      await c.close();
    });

    await ok('the board: rows from LB.raw only (never the doc only in LB.all), Today and the Season, You, Ale on the ranked Today alone', async () => {
      const {c, p, errors} = await played();
      const seen = {};
      for (const id of ['puzzles', '17-0', 'drill', 'kick', 'return', 'blitz']) {
        await openHub(p, id); await up(p);
        if (id === 'blitz') await p.waitForSelector(`${HUB} .dh-hub-rows .gm-r`, {timeout: 8000});
        const read = () => p.evaluate(() => { const el = document.querySelector('.sheet.dh-hub'); return {rows: [...el.querySelectorAll('.dh-hub-rows .gm-r')].map(r => r.getAttribute('aria-label')), me: (el.querySelector('.dh-hub-me') || {}).textContent || '',
          ale: el.querySelectorAll('.dh-hub-rows .gm-r-ale').length, mine: el.querySelectorAll('.dh-hub-rows .gm-r.is-me').length, list: (el.querySelector('.dh-hub-rows') || {getAttribute() {}}).getAttribute('aria-label'),
          sel: el.querySelector('[data-seg="dh-hub-board"] [aria-selected="true"]').dataset.value, minH: Math.min(...[...el.querySelectorAll('.dh-hub-rows .gm-r')].map(r => r.getBoundingClientRect().height))}; });
        const t = await read();
        assert.equal(t.rows.length, 5, `${id}: five people today (${t.rows.join(' / ')})`);
        assert.ok(!t.rows.some(r => /Corbin/.test(r)), id + ': the doc only in LB.all never shows');
        assert.ok(t.rows.some(r => /^\d\w\w, Mason, you: /.test(r)) && t.mine === 1 && /^You: \d\w\w of 5 · /.test(t.me), `${id}: me among them (${t.me})`);
        assert.equal(t.ale, ['puzzles', '17-0', 'drill'].includes(id) ? 5 : 0, id + ': Ale on the ranked games’ Today');
        assert.ok(t.rows.some(r => /Zed, guest/.test(r)) && t.rows.some(r => /Ryan S/.test(r)), id + ': a guest and an app user are on it');
        assert.deepEqual([t.list, t.sel], ['Today', 'today']); assert.ok(t.minH >= 48, id + ': rows at least 48 tall');
        await season(p, 'season');
        const sn = await read();
        assert.ok(sn.rows.length === 5 && !sn.rows.some(r => /Corbin/.test(r)) && sn.ale === 0 && sn.mine === 1, `${id}: the Season, no Ale, never the hidden doc (${sn.rows.join(' / ')})`);
        assert.deepEqual([sn.list, sn.sel], ['The season', 'season']);
        // a refresh keeps the Season; a new snapshot patches in place
        await p.evaluate(async () => { window.__hub.refresh(); const d = await import('/js/core/daily.js'); d.__dev.emit('lb', {why: 'snapshot'}); });
        await sleep(200);
        assert.equal((await read()).sel, 'season', id + ': the Season is kept through a refresh');
        seen[id] = [t.rows[0], sn.rows[0], t.me];
        await p.evaluate(() => window.__hub.close()); await gone(p);
      }
      console.log('     ' + Object.entries(seen).map(([k, v]) => `${k}: ${v.join(' | ')}`).join('\n     '));
      assert.match(seen.kick[2], /7 made$/); assert.match(seen.return[2], /412 yds$/); assert.match(seen.blitz[0], /^1st, Evan: 2,431 yds\. Lv 7 · 41 coins$/);
      assert.deepEqual(errors, []);
      await c.close();
    });

    await ok('the board before anyone has played, with no board, and a row arriving while the page is open', async () => {
      const {c, p, errors} = await phone(url, 'mason');
      await boot(p, url);
      await settled(p);
      // Firebase is off here: the board isn't connected
      await openHub(p, 'kick'); await up(p);
      assert.equal(await p.$eval(`${HUB} .dh-hub-note`, e => e.textContent), 'The scoreboard isn’t connected right now');
      // a board with nobody on it
      await p.evaluate(async () => { const d = await import('/js/core/daily.js'); Object.assign(d.LB, {ready: true, synced: true, off: false, err: null, uid: 'doc-mason'}); d.LB.raw = d.LB.players = d.LB.all = []; d.__dev.emit('lb', {why: 'snapshot'}); });
      await p.waitForFunction(() => (document.querySelector('.sheet.dh-hub .dh-hub-note') || {}).textContent === 'No one’s played today yet.', null, {timeout: 4000});
      await season(p, 'season');
      assert.equal(await p.$eval(`${HUB} .dh-hub-note`, e => e.textContent), 'No season yet');
      await season(p, 'today');
      // someone posts: the row comes in, Today still chosen
      await standIn(p, 'doc-mason', {mine: false});
      await p.waitForSelector(`${HUB} .dh-hub-rows .gm-r`, {timeout: 4000});
      assert.equal((await rowNames(p)).length, 4);
      assert.equal(await p.$(`${HUB} .dh-hub-me`), null, 'not on the board: no "You:" line');
      assert.deepEqual(errors, []);
      await c.close();
    });

    await ok('17–0: no team sheets before you’ve played; after, a name opens their team over the page, and the best possible team', async () => {
      const a = await fresh();
      await openHub(a.p, '17-0'); await up(a.p);
      let o = await a.p.evaluate(() => { const el = document.querySelector('.sheet.dh-hub'); return {rows: el.querySelectorAll('.dh-hub-rows .gm-r').length, taps: el.querySelectorAll('[data-gm-who], [data-gm-best]').length, res: !!el.querySelector('[data-dh-hsec="res"]'), best: /Best possible/.test(el.textContent)}; });
      assert.deepEqual(o, {rows: 4, taps: 0, res: false, best: false}, 'not played: names are not buttons, no best team, no result');
      await a.p.click(`${HUB} .dh-hub-rows .gm-r`); await sleep(400);
      assert.equal(await a.p.$('.sheet.sh-sv-team'), null, 'a tap on a row opens nothing');
      assert.deepEqual(a.errors, []);
      await a.c.close();
      const {c, p, errors} = await played();
      await openHub(p, '17-0'); await up(p);
      await p.waitForSelector(`${HUB} [data-gm-best]`, {timeout: 6000});
      o = await p.evaluate(() => { const el = document.querySelector('.sheet.dh-hub'); return {who: el.querySelectorAll('.dh-hub-rows button[data-gm-who]').length, res: el.querySelector('[data-dh-hsec="res"]').textContent, best: el.querySelector('[data-gm-best]').getAttribute('aria-label')}; });
      assert.equal(o.who, 5); assert.match(o.res, /Your result15–2record/i); assert.match(o.best, /^The best possible team: .+\. 17–0, .+ Show it\.$/);
      await p.evaluate(() => { const el = document.querySelector('.sheet.dh-hub .sheet-body'); el.scrollTop = 200; });
      await p.click(`${HUB} button[data-gm-who="evan"]`);
      await p.waitForSelector('.sheet.sh-sv-team', {timeout: 6000}); await sleep(600);
      assert.match(await p.$eval('.sheet.sh-sv-team .sheet-title', e => e.textContent), /Evan’s team/);
      assert.ok(await p.$(HUB), 'the page stays under the team sheet');
      await shot(p, 't-17-team');
      await p.keyboard.press('Escape');
      await p.waitForFunction(() => !document.querySelector('.sheet.sh-sv-team'), null, {timeout: 6000}); await sleep(150);
      assert.equal(await p.evaluate(() => document.activeElement && document.activeElement.getAttribute('data-gm-who')), 'evan', 'focus back on the name');
      await p.evaluate(() => { const el = document.querySelector('.sheet.dh-hub .sheet-body'); el.scrollTop = el.scrollHeight; });
      await p.click(`${HUB} [data-gm-best]`);
      await p.waitForSelector('.sheet.sh-sv-team', {timeout: 6000}); await sleep(500);
      assert.match(await p.$eval('.sheet.sh-sv-team .sheet-title', e => e.textContent), /best possible team/i);
      await p.keyboard.press('Escape');
      await p.waitForFunction(() => !document.querySelector('.sheet.sh-sv-team'), null, {timeout: 6000});
      // the Season's names open every season of theirs
      await season(p, 'season');
      assert.equal(await p.$(`${HUB} [data-gm-best]`), null, 'the best team is Today’s');
      await p.click(`${HUB} button[data-gm-who="jayton"]`);
      await p.waitForSelector('.sheet.sh-sv-team', {timeout: 6000}); await sleep(400);
      assert.equal(await p.$$eval('.sheet.sh-sv-team .sv-tm', e => e.length), 2, 'both of Jayton’s seasons');
      await p.keyboard.press('Escape'); await p.waitForFunction(() => !document.querySelector('.sheet.sh-sv-team'));
      await p.keyboard.press('Escape'); await gone(p);
      assert.deepEqual(errors, []);
      await c.close();
    });

    await ok('Daily Puzzles: the puzzles list and its links, Share once done, the countdown, the way to its page', async () => {
      const a = await fresh();
      await openHub(a.p, 'puzzles'); await up(a.p);
      let o = await a.p.evaluate(() => { const el = document.querySelector('.sheet.dh-hub'); return {keys: [...el.querySelectorAll('[data-dh-hsec]')].map(s => s.dataset.dhHsec).join(), steps: [...el.querySelectorAll('.dh-hub-step')].map(s => [s.getAttribute('href'), s.getAttribute('aria-label'), s.querySelector('.dh-hub-step-v').textContent]),
        cd: el.querySelector('.c-cd').textContent, link: el.querySelector('.dh-hub-link').getAttribute('href'), play: el.querySelector('[data-dh-hplay]').textContent.trim()}; });
      assert.equal(o.keys, 'steps,board,cd,link'); assert.equal(o.play, 'Play');
      assert.deepEqual(o.steps, [['#/puzzles/play/college', 'College: play', 'Play'], ['#/puzzles/play/bonus', 'Word Wheel: play', 'Play'], ['#/puzzles/play/stats', 'Higher or Lower: play', 'Play']]);
      assert.match(o.cd, /^New puzzles in \d+h \d+m$|^New puzzles in \d+m$/); assert.equal(o.link, '#/puzzles/daily');
      await a.p.click(`${HUB} .dh-hub-step[href="#/puzzles/play/bonus"]`);
      await a.p.waitForFunction(() => location.hash === '#/puzzles/play/bonus', null, {timeout: 6000});
      await gone(a.p);
      await a.p.goBack(); await a.p.waitForFunction(() => location.hash === '#/puzzles'); await sleep(600);
      assert.equal(await a.p.$(HUB), null, 'Back comes to Home, the page put away');
      await openHub(a.p, 'puzzles'); await up(a.p);
      await a.p.evaluate(() => { const el = document.querySelector('.sheet.dh-hub .sheet-body'); el.scrollTop = el.scrollHeight; });
      await a.p.click(`${HUB} .dh-hub-link`);
      await a.p.waitForFunction(() => location.hash === '#/puzzles/daily', null, {timeout: 6000});
      assert.deepEqual(a.errors, []);
      await a.c.close();
      const {c, p, errors} = await played();
      await c.grantPermissions(['clipboard-read', 'clipboard-write']);
      await openHub(p, 'puzzles'); await up(p);
      o = await p.evaluate(() => { const el = document.querySelector('.sheet.dh-hub'); return {keys: [...el.querySelectorAll('[data-dh-hsec]')].map(s => s.dataset.dhHsec).join(), steps: [...el.querySelectorAll('.dh-hub-step')].map(s => [s.getAttribute('aria-label'), s.querySelector('.dh-hub-step-v').textContent]),
        share: el.querySelector('[data-dh-hshare]').textContent.trim(), w: Math.round(el.querySelector('[data-dh-hshare]').getBoundingClientRect().width), sw: el.querySelector('.sheet-body').clientWidth}; });
      assert.equal(o.keys, 'steps,board,share,cd,link');
      assert.deepEqual(o.steps, [['College: done, 200 points', 'Done · 200 pts'], ['Word Wheel: done, 150 points', 'Done · 150 pts'], ['Higher or Lower: done, 0 points', 'Done · 0 pts']]);
      assert.deepEqual([o.share, o.w], ['Share', o.sw - 32], 'Share, the full width');
      await p.evaluate(() => { const el = document.querySelector('.sheet.dh-hub .sheet-body'); el.scrollTop = el.scrollHeight; });
      await p.click(`${HUB} [data-dh-hshare]`);
      await p.waitForSelector('.toast', {timeout: 4000});
      assert.equal(await p.$eval('.toast .toast-msg', t => t.textContent), 'Results copied. Paste them in the league chat.');
      assert.match(await p.evaluate(() => navigator.clipboard.readText()), /350/);
      assert.deepEqual(errors, []);
      await c.close();
    });

    await ok('Rivals, Keepfall, Blitz: what the saves say (never a save made), the raids from LB.raw alone, About', async () => {
      const {c, p, errors} = await played();
      const body = () => p.evaluate(() => { const el = document.querySelector('.sheet.dh-hub'); return {head: [...el.querySelectorAll('.dh-hub-txt > *')].map(x => x.textContent), secs: [...el.querySelectorAll('[data-dh-hsec]')].map(s => [s.dataset.dhHsec, (s.querySelector('h3') || {}).textContent, [...s.querySelectorAll('.dh-hub-l')].map(l => l.textContent)]),
        img: (() => { const i = el.querySelector('.dh-hub-fig img'); return i ? [i.getAttribute('src'), i.getAttribute('alt'), i.getAttribute('loading'), i.complete && i.naturalWidth > 0, Math.round(i.getBoundingClientRect().width)] : null; })(), caps: [...el.querySelectorAll('.dh-hub-caps b')].map(b => b.textContent).join(' · '), pitch: (el.querySelector('.dh-hub-pitch') || {}).textContent || ''}; });
      const scrollEnd = () => p.evaluate(() => { const el = document.querySelector('.sheet.dh-hub .sheet-body'); el.scrollTop = el.scrollHeight; });
      // ---- with the dashboard's page (no facts in this stand-in plan: the body says what the head doesn't)
      await openHub(p, 'keep'); await up(p); await scrollEnd(); await sleep(600);
      let o = await body();
      assert.deepEqual(o.secs.slice(0, 2), [['you', 'Your realm', ['Castle level 4', 'Gold Mine to level 3 · 2h 10m', 'An upgrade is finished']], ['raids', 'Raids waiting', ['Evan raided you 2 h ago', 'Jayton raided you 1 d ago']]], JSON.stringify(o.secs));
      assert.deepEqual(o.img, ['img/games/keep-back-scenes-v2.webp', 'A sunlit castle, an army under red banners, and a dragon above snowy ramparts', 'lazy', true, 358]);
      assert.deepEqual([o.caps, o.pitch], ['BUILD · COMMAND · CONQUER', 'Your realm. Your rule.']);
      assert.ok(!JSON.stringify(o).includes('Corbin'), 'a raid posted only in LB.all is no raid');
      await p.evaluate(() => window.__hub.close()); await gone(p);
      // ---- worded here (no page handed over): the head says the raid, Play goes to the realm
      await openHub(p, 'keep', {page: false}); await up(p);
      o = await body();
      assert.deepEqual(o.head, ['Keepfall', 'Raided 2 times since you were last there', 'RAIDED']);
      assert.equal(await p.$eval(`${HUB} [data-dh-hplay]`, b => b.textContent.trim()), 'See your realm');
      await p.evaluate(() => window.__hub.close()); await gone(p);
      await openHub(p, 'dynasty', {page: false}); await up(p); await scrollEnd(); await sleep(600);
      o = await body();
      assert.deepEqual(o.head, ['Gridiron Rivals', 'Solo ladder · game 12 of 30', 'Your free pack is ready', 'FREE PACK']);
      assert.deepEqual(o.secs.map(s => s[0]), ['about'], 'what the head says isn’t said again');
      assert.deepEqual(o.img.slice(0, 4), ['img/games/dynasty-back-v2.webp', 'Every pack, a new rivalry: three jersey cards bursting from a pack, and the Open, Collect and Compete panels', 'lazy', true]);
      await p.evaluate(() => window.__hub.close()); await gone(p);
      await openHub(p, 'dynasty'); await up(p);
      o = await body();
      assert.deepEqual(o.secs[0], ['you', 'Your game', ['Solo ladder · game 12 of 30', 'Your free pack is ready']], 'under the dashboard’s plainer head, the body says it');
      await p.evaluate(() => window.__hub.close()); await gone(p);
      await openHub(p, 'blitz', {page: false}); await up(p);
      await p.waitForSelector(`${HUB} .dh-hub-rows .gm-r`, {timeout: 8000}); await scrollEnd(); await sleep(700);
      o = await body();
      // (a daily game since Dec 2 2026: today's run, its place and the next run's countdown; the level under Your runs)
      assert.deepEqual(o.head.map(t => t.replace(/\d+h \d+m|\d+m/, 'T')), ['Blitz Breakout', '812 yds · 3rd of 5 today', 'Next run in T', 'BETA812 YDS']);
      assert.deepEqual(o.secs.map(s => [s[0], s[2]]), [['res', []], ['you', ['Lv 7 · Rotation', 'Best 2,431 yds']], ['board', []], ['cd', []], ['about', []]]);
      assert.deepEqual(o.img.slice(0, 4), ['img/games/blitz-back-v1.webp', 'Run. Dodge. Blitz. Breakout! A jetpack runner flies over the stadium past three scenes of the game: the field, the city and the canyon', 'lazy', true]);
      await p.evaluate(() => window.__hub.close()); await gone(p);
      assert.deepEqual(errors, []);
      await c.close();
      // ---- a profile with no saves: nothing made by looking
      const b = await fresh('jayton');
      const keys = () => b.p.evaluate(() => Object.keys(localStorage).filter(k => /^gg-(dy2|v3-fr1|dys2|blitz)/.test(k)).sort().join());
      const before = await keys();
      for (const id of ['dynasty', 'keep', 'blitz']) {
        await openHub(b.p, id, {page: false}); await up(b.p); await sleep(500);
        const t = await b.p.evaluate(() => { const el = document.querySelector('.sheet.dh-hub'); return {head: [...el.querySelectorAll('.dh-hub-txt > *')].map(x => x.textContent), secs: [...el.querySelectorAll('[data-dh-hsec]')].map(s => s.dataset.dhHsec).join()}; });
        // (Blitz: Jayton's run today is on the board, from another phone: it counts, one a day, and still no save made here)
        t.head = t.head.map(x => x.replace(/\d+h \d+m|\d+m/, 'T'));
        assert.deepEqual(t, {dynasty: {head: ['Gridiron Rivals', 'Card battles', 'NEW'], secs: 'about'}, keep: {head: ['Keepfall', 'Build a kingdom', 'NEW'], secs: 'about'}, blitz: {head: ['Blitz Breakout', '1,500 yds · 2nd of 4 today', 'Next run in T', 'BETA1,500 YDS'], secs: 'res,board,cd,about'}}[id], id + ' ' + JSON.stringify(t));
        await b.p.evaluate(() => window.__hub.close()); await gone(b.p);
      }
      assert.equal(await keys(), before, 'no save was made by looking (' + before + ')');
      assert.deepEqual(b.errors, []);
      await b.c.close();
    });

    await ok('through the dashboard: a tile opens the page, Play goes into the game, a profile switch closes it', async () => {
      const {c, p, errors} = await played();
      if (!(await p.$('.dh-tile[data-dh-game="kick"]'))) { console.log('     (no dashboard tiles yet: skipped)'); await c.close(); return; }
      await p.evaluate(() => { const t = document.querySelector('.dh-tile[data-dh-game="kick"]'); t.scrollIntoView({block: 'center', inline: 'center'}); });
      await sleep(300);
      await p.click('.dh-tile[data-dh-game="kick"]');
      await up(p);
      assert.equal(await p.$eval(`${HUB} .dh-hub-h`, e => e.textContent), 'Kick It');
      assert.equal(await focusOf(p), 'play');
      await shot(p, 'dash-kick');
      await p.click(`${HUB} [data-dh-hplay]`);
      await p.waitForFunction(() => location.hash === '#/puzzles/kick', null, {timeout: 6000});
      await gone(p);
      await p.goBack(); await p.waitForFunction(() => location.hash === '#/puzzles'); await sleep(700);
      // Escape puts focus back on the tile
      await p.evaluate(() => { const t = document.querySelector('.dh-tile[data-dh-game="drill"]'); t.scrollIntoView({block: 'center', inline: 'center'}); t.focus(); });
      await p.keyboard.press('Enter');
      await up(p);
      assert.equal(await p.$eval(`${HUB} .dh-hub-h`, e => e.textContent), 'Two-Minute Drill');
      await p.keyboard.press('Escape'); await gone(p); await sleep(150);
      assert.equal(await focusOf(p), 'tile:drill');
      // a profile switch
      await p.click('.dh-tile[data-dh-game="drill"]'); await up(p);
      await p.evaluate(async () => { const d = await import('/js/core/data.js'); d.setMe('evan'); });
      await gone(p);
      assert.deepEqual(errors, []);
      await c.close();
    });

    await ok('layout: nothing runs off at 320 x 568 on any page, played or not; reduced motion opens and closes', async () => {
      for (const make of [() => played({w: 320, h: 568, rm: true}), () => fresh('mason', {w: 320, h: 568})]) {
        const {c, p, errors} = await make();
        await p.evaluate(async () => { const h = await import('/js/core/home-record.js'); h.setPins(['kick', 'puzzles', '17-0', 'drill', 'return', 'dynasty', 'blitz', 'keep']); });
        for (const id of GAMES) {
          await openHub(p, id); await up(p);
          if (id === 'blitz') await p.waitForSelector(`${HUB} .dh-hub-rows .gm-r`, {timeout: 8000});
          const o = await p.evaluate(() => { const el = document.querySelector('.sheet.dh-hub'), b = el.querySelector('.sheet-body'), W = innerWidth;
            const off = [...el.querySelectorAll('*')].filter(x => { const r = x.getBoundingClientRect(); return r.width && (r.right > W + .5 || r.left < -.5); }).map(x => x.className || x.tagName);
            const cut = [...el.querySelectorAll('.dh-hub-fav-t, .dh-hub-mv, .dh-hub-h, .dh-hub-sh, .gm-r-v, .dh-hub-play .btn-label')].filter(x => x.scrollWidth > x.clientWidth + 1).map(x => x.className + ':' + x.textContent);
            return {sw: b.scrollWidth, cw: b.clientWidth, doc: document.documentElement.scrollWidth, off: off.slice(0, 4), cut, fav: el.querySelector('.dh-hub-fav').getBoundingClientRect().height, top: el.getBoundingClientRect().top}; });
          assert.ok(o.sw <= o.cw && o.doc <= 320 && !o.off.length, `${id}: nothing runs off (${JSON.stringify(o)})`);
          assert.deepEqual(o.cut, [], `${id}: nothing cut`);
          assert.ok(o.fav <= 46, `${id}: the Favorites line on one row (${o.fav})`);
          await p.keyboard.press('Escape'); await gone(p);
        }
        assert.deepEqual(errors, []);
        await c.close();
      }
    });
  } finally { await done(); s.close(); }
  console.log(fails ? `check: ${fails} of ${n} FAILED` : `check: all ${n} passed`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
