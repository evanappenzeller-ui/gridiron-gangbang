// The fresh trivia (Nov 26 2026 on; Evan, Nov 25 2026: the matching game's answers "all on one side", "ensure that no
// game is repeated", smoother feedback, and a Bonus puzzle: a Wordscapes wheel, a crossword, unscrambling names and
// matching this season's scores). In a real browser on a local server (Firebase off, outside hosts blocked):
//   1. the level bank: every day from FRESH_FROM for a year has fresh games: no Higher or Lower match-up, Connections
//      set, Number question, bonus level or College / Mystery / Journey / Grid source used twice, and none of the
//      classic sources played on days 1-59; the days before FRESH_FROM are as they were.
//   2. Team Connections deals no group in one row or one column, on 120 days.
//   3. (from day 62, Nov 28 2026: three games and the puzzle a day) a whole day played through the screens on several days (every game: Higher or Lower 4 rounds, Connections with
//      a miss then all three groups, Number Trivia with the dial and the nudges, and each bonus kind: a real drag on
//      the Word Wheel, Unscramble, Crossword typing, Score Match), points as the rules say, results, a reload keeps it.
//   4. phone widths 320/390 and a tablet: no sideways scroll.
//   5. the Word Wheel (Nov 27 2026): letters centred on their bubbles, football words double, a found word, a bonus word,
//      a miss and Shuffle leave the wheel and the scroll where they were; real words, repeats and a cancelled drag cost
//      nothing; its misses run out on day 66; an old save keeps flat points.
//   6. the Word Wheel as a three-word crossword (Dec 2 2026; Evan: "Make it at the top of the screen with the words below
//      it. Make a 3 word crossword puzzle and the user has to get it without 3 misses. Bonus words do not get any points"):
//      from day 73 (Dec 9) the wheel sits at the top, the crossword below, all of it between the run's bars at 375x667 and
//      390x844; the football word (every letter) 100, the two crossing words 50, extra words 0, another word of every letter
//      "Not the football word"; three non-words end it; a reload keeps it; an older build's list there stands when finished
//      and starts over when not; the finished grid fits 320 px; every level of trivia-v9.json is sound (levels 0-1 as v8).
// Usage: node tools/puzzles/check-trivia-v6.cjs [--shots=<dir>]
const fs = require('fs'), path = require('path'), http = require('http'), assert = require('assert/strict');
const root = path.resolve(__dirname, '../..'), pw = require('playwright');
const shots = (process.argv.find(a => a.startsWith('--shots=')) || '').slice(8);
if (shots) fs.mkdirSync(shots, {recursive: true});
const mime = {'.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp'};
const server = http.createServer((req, res) => {
  let p = path.join(root, new URL(req.url, 'http://localhost').pathname);
  if (p.endsWith('/')) p += 'index.html';
  if (!p.startsWith(root + path.sep)) return res.writeHead(403).end();
  fs.readFile(p, (e, b) => {
    if (e) return res.writeHead(404).end();
    if (p.endsWith('index.html')) b = Buffer.from(b.toString().replace(/(<script id="firebase-config"[^>]*>)[\s\S]*?(<\/script>)/, '$1{}$2'));
    res.setHeader('Content-Type', mime[path.extname(p)] || 'application/octet-stream'); res.end(b);
  });
});
/** Waits for the day to load (an async waitForFunction would pass at once: its promise is truthy). */
async function ready(page) {
  for (let k = 0; k < 200; k++) { if (await page.evaluate(async () => (await import('/js/core/daily.js')).status === 'ready')) return; await page.waitForTimeout(100); }
  throw new Error('the day never loaded');
}

async function open(browser, url, day, opts = {}) {
  const context = await browser.newContext({viewport: {width: 390, height: 844}, serviceWorkers: 'block', hasTouch: !!opts.touch});
  await context.route('**/*', r => (new URL(r.request().url()).origin === url ? r.continue() : r.abort()));
  await context.addInitScript(() => { localStorage.setItem('gg-me', 'evan'); localStorage.setItem('gg-welcome', '1'); localStorage.setItem('gg-release-3.0:evan', '1'); sessionStorage.setItem('gg-skip-title', '1'); });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.stack || e.message));
  await page.goto(`${url}/?day=${day}#/puzzles/daily`);
  await page.waitForFunction(() => window.__ggBooted);
  await ready(page);
  return {context, page, errors};
}
const go = async (page, slug) => { await page.evaluate(s => { location.hash = '/puzzles/play/' + s; }, slug); await page.locator(`[data-page="${slug}"] .tv`).first().waitFor(); await page.waitForTimeout(250); };
const ds = (page, id) => page.evaluate(async id => JSON.parse(JSON.stringify((await import('/js/core/daily.js')).DS[id] || null)), id);
const dayOf = page => page.evaluate(async () => JSON.parse(JSON.stringify((await import('/js/core/daily.js')).DAY)));
/** A word spelled on the wheel by a real drag through its letters' centres (as they stand now). */
async function dragWord(page, w, steps = 8) {
  const pos = await page.$$eval('.tv-bonus [data-wl]', bs => bs.map(b => { const r = b.getBoundingClientRect(); return [b.textContent, r.left + r.width / 2, r.top + r.height / 2]; }));
  const used = new Set(), pts = [...w].map(c => { const i = pos.findIndex((x, k) => x[0] === c && !used.has(k)); used.add(i); return pos[i]; });
  await page.mouse.move(pts[0][1], pts[0][2]); await page.mouse.down();
  for (const q of pts.slice(1)) await page.mouse.move(q[1], q[2], {steps});
  await page.mouse.up(); await page.waitForTimeout(150);
}

async function playStats(page, day) {
  await go(page, 'stats');
  let right = 0;
  for (let i = 0; i < 4; i++) {
    const q = day.hl[i], truth = q[5] > q[2] ? 'higher' : 'lower', ans = i === 1 ? (truth === 'higher' ? 'lower' : 'higher') : truth;
    if (ans === truth) right++;
    await page.locator(`.tv-stats [data-ans="${ans}"]`).click();
    await page.locator('.tv-stats [data-next]').waitFor();
    if (shots && i === 0) await page.screenshot({path: path.join(shots, 'stats-reveal.png')});
    await page.locator('.tv-stats [data-next]').click();
  }
  const s = await ds(page, 'stats');
  assert.equal(s.done, true); assert.deepEqual(s.r, [true, false, true, true]);
  assert.equal(await page.evaluate(async () => (await import('/js/core/daily.js')).STEPS.find(x => x.id === 'stats').pts()), right * 50);
  await page.locator('.tv-stats .tv-recap li').first().waitFor();
}
async function playConnections(page, day) {
  await go(page, 'connections');
  // the deal: no group in one row or column
  const names = await page.$$eval('.tv-connections .tv-tile', b => b.map(x => x.dataset.tile));
  assert.equal(names.length, 9);
  for (const g of day.cn) {
    const at = g[1].map(n => names.indexOf(n));
    assert.ok(new Set(at.map(i => Math.floor(i / 3))).size > 1 && new Set(at.map(i => i % 3)).size > 1, 'a group spread over rows and columns: ' + g[0]);
  }
  if (shots) await page.screenshot({path: path.join(shots, 'connections.png')});
  // a miss: two of one group and one of another
  for (const n of [day.cn[0][1][0], day.cn[0][1][1], day.cn[1][1][0]]) await page.locator(`.tv-connections [data-tile="${n}"]`).click();
  await page.locator('.tv-connections [data-submit]').click();
  await page.waitForTimeout(500);
  assert.equal((await ds(page, 'connections')).miss, 1);
  await page.locator('.tv-connections [data-clear]').click();
  for (const g of day.cn) {
    for (const n of g[1]) await page.locator(`.tv-connections [data-tile="${n}"]`).click();
    await page.locator('.tv-connections [data-submit]').click();
    await page.waitForTimeout(200);
  }
  const s = await ds(page, 'connections');
  assert.equal(s.done, true); assert.equal(s.found.length, 3);
  assert.equal(await page.locator('.tv-connections .tv-band').count(), 3);
  if (shots) await page.screenshot({path: path.join(shots, 'connections-done.png')});
}
async function playNumbers(page, day) {
  await go(page, 'numbers');
  const dial = page.locator('.tv-numbers [data-dial]');
  // a drag on the dial moves the needle without a redraw
  const box = await dial.boundingBox(), cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  const svgBefore = await dial.elementHandle();
  await page.mouse.move(cx - box.width * .38, cy + box.height * .3); await page.mouse.down();
  await page.mouse.move(cx, cy - box.height * .4, {steps: 8}); await page.mouse.up();
  assert.ok(await svgBefore.evaluate(e => e.isConnected), 'the dial is moved in place, not redrawn');
  const mid = Number(await dial.getAttribute('aria-valuenow')), q0 = day.nq[0];
  assert.ok(Math.abs(mid - (q0[2] + q0[3]) / 2) <= (q0[3] - q0[2]) * .08, `top of the dial is about the middle (${mid})`);
  await page.locator('.tv-numbers [data-nudge="1"]').click();
  assert.ok(Number(await dial.getAttribute('aria-valuenow')) > mid, 'the + nudge moves it up');
  await dial.focus(); await page.keyboard.press('End');
  assert.equal(Number(await dial.getAttribute('aria-valuenow')), q0[3]);
  await page.locator('.tv-numbers [data-lock]').click();
  await page.locator('.tv-numbers [data-next]').waitFor();
  await page.waitForTimeout(1000);
  if (shots) await page.screenshot({path: path.join(shots, 'numbers-reveal.png')});
  await page.locator('.tv-numbers [data-next]').click();
  // the second: exactly right through the keyboard
  const q1 = day.nq[1];
  await page.locator('.tv-numbers [data-dial]').focus(); await page.keyboard.press('Home');
  const st = Number(await page.locator('.tv-numbers [data-dial]').getAttribute('aria-valuenow'));
  for (let k = 0; k < 400 && Number(await page.locator('.tv-numbers [data-dial]').getAttribute('aria-valuenow')) < q1[4]; k++) await page.keyboard.press('ArrowRight');
  void st;
  await page.locator('.tv-numbers [data-lock]').click();
  const s = await ds(page, 'numbers');
  assert.equal(s.done, true); assert.equal(s.g[0], q0[3]);
  const want0 = Math.max(0, Math.round(100 * (1 - Math.abs(q0[3] - q0[4]) / (q0[3] - q0[2]) * 1.6)));
  assert.equal(s.p[0], want0, 'points by distance');
  if (s.g[1] === q1[4]) assert.equal(s.p[1], 100, 'exact: 100');
}
async function playBonus(page, day) {
  await go(page, 'bonus');
  const kind = day.bx.kind, d = day.bx.d;
  if (kind === 'gridword') {
    const answer = d[0];
    // the marks: repeated letters counted as the answer has them
    const marks = await page.evaluate(async () => { const b = await import('/js/views/bonus.js'); return [['SPEED', 'STEAL'], ['EERIE', 'SPEED'], ['BLITZ', 'BLITZ'], ['ABBEY', 'BABES'], ['LLAMA', 'HELLO'], ['SPEED', 'ERASE']].map(([g, a]) => b.gwMarks(g, a).join('')); });
    assert.deepEqual(marks, ['gngnn', 'yynnn', 'ggggg', 'yyggn', 'yynnn', 'ynyyn'], 'Gridword marks repeated letters right');
    const key = async k => page.locator(`.tv-bonus [data-gk="${k}"]`).click();
    // too short, then not a word: refused, nothing used up
    for (const c of 'TEA') await key(c);
    await key('ENTER'); await page.waitForTimeout(200);
    assert.equal(((await ds(page, 'bonus')) || {}).g, undefined, 'a short guess is refused');
    for (const c of 'MX') await key(c);
    await key('ENTER'); await page.waitForTimeout(200);
    assert.equal(((await ds(page, 'bonus')) || {}).g, undefined, 'a non-word is refused');
    for (let k = 0; k < 5; k++) await key('DEL');
    // board and keyboard between the run's bars, keys wide enough to tap
    const fit = async () => page.evaluate(() => {
      const top = document.querySelector('.rn-top, [data-rn-top]') || document.querySelector('.v-run header'), bot = document.querySelector('.rn-bottom');
      const b = document.querySelector('.tv-bonus [data-gw]').getBoundingClientRect(), k = document.querySelector('.tv-bonus [data-gwkb]').getBoundingClientRect();
      const tb = top ? top.getBoundingClientRect().bottom : 0, bt = bot ? bot.getBoundingClientRect().top : innerHeight;
      const q = document.querySelector('.tv-bonus [data-gk="Q"]').getBoundingClientRect();
      return {board: Math.round(b.top - tb), kb: Math.round(bt - k.bottom), key: Math.round(q.width)};
    });
    await page.waitForTimeout(500);
    const f390 = await fit();
    assert.ok(f390.board >= -2 && f390.kb >= -2, 'board and keyboard between the bars at 390x844: ' + JSON.stringify(f390));
    // a real guess that isn't the answer: its tiles and keys take the right colours; focus stays on the Enter key
    const guess = answer === 'CRANE' ? 'SLATE' : 'CRANE';
    for (const c of guess) await key(c);
    const enter = await page.locator('.tv-bonus [data-gk="ENTER"]').elementHandle();
    await enter.focus();
    await key('ENTER'); await page.waitForTimeout(1700);
    assert.ok(await enter.evaluate(e => e.isConnected && document.activeElement === e), 'focus stays on the Enter key after a guess');
    assert.equal(await page.evaluate(async () => (await import('/js/core/daily.js')).STEPS.find(x => x.id === 'bonus').started()), true, 'a guess counts as started');
    // a sheet on top: typing goes nowhere near the board
    await page.evaluate(async () => { (await import('/js/core/ui.js')).openSheet({title: 'Test', body: '<button type="button" id="sheetbtn">OK</button>'}); });
    await page.waitForTimeout(400);
    await page.keyboard.type('ab');
    assert.equal(await page.locator('.tv-bonus [data-gwrow="1"] .tv-gw-t.is-typed').count(), 0, 'no typing into the board under a sheet');
    await page.keyboard.press('Escape'); await page.waitForTimeout(500);
    const want = await page.evaluate(async ([g, a]) => (await import('/js/views/bonus.js')).gwMarks(g, a).join(''), [guess, answer]);
    const got = await page.$$eval('.tv-bonus [data-gwrow="0"] .tv-gw-t', ts => ts.map(t => (t.className.match(/is-([gyn])\b/) || [])[1]).join(''));
    assert.equal(got, want, 'the first row shows its marks');
    if (shots) await page.screenshot({path: path.join(shots, 'gridword-guess.png')});
    // the answer on a real keyboard
    await page.keyboard.type(answer.toLowerCase()); await page.keyboard.press('Enter');
    await page.waitForTimeout(1900);
    const s = await ds(page, 'bonus');
    assert.deepEqual([s.done, s.won, s.g.length, s.pts], [true, true, 2, 170], 'solved on the 2nd guess: 170');
    assert.ok(await page.locator('.tv-bonus [data-gwdef]').isVisible(), 'the meaning shows at the end');
    assert.equal(s.kind, 'gridword', 'the save names its kind');
    if (shots) await page.screenshot({path: path.join(shots, 'gridword-won.png')});
    // over: Enter on the run's next button still works
    const before = await page.evaluate(() => location.hash);
    await page.locator('[data-rn-next]').focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(600);
    assert.notEqual(await page.evaluate(() => location.hash), before, 'Enter on the Next button leaves the finished word');
    // a small phone: the keys are tappable and the board and keyboard fit once scrolled to
    await page.setViewportSize({width: 320, height: 568});
    await page.evaluate(async () => { const d = await import('/js/core/daily.js'); d.DS.bonus = {kind: 'gridword', g: []}; });
    await go(page, 'bonus'); await page.waitForTimeout(600);
    const f320 = await fit();
    assert.ok(f320.key >= 26, 'keys at least 26 px wide at 320: ' + f320.key);
    assert.ok(f320.board >= -2 && f320.kb >= -2, 'board and keyboard between the bars at 320x568: ' + JSON.stringify(f320));
    if (shots) await page.screenshot({path: path.join(shots, 'gridword-320.png')});
    // another kind's save on this day (an older build): shown read only, not read as a Gridword
    await page.evaluate(async () => { const d = await import('/js/core/daily.js'); d.DS.bonus = {kind: 'wheel', done: true, pts: 120, line: '9 of 14 words', got: ['ACT']}; });
    await go(page, 'numbers'); await go(page, 'bonus');
    assert.match(await page.locator('.tv-bonus .tv-title').innerText(), /played/i, 'a save of another kind shows read only');
    await page.setViewportSize({width: 390, height: 844});
    return;
  }
  if (kind === 'wheel' && d[6]) {
    // the three-word crossword (Dec 9 2026 on): solved by real drags, with the wheel and the words on one screen
    const targets = d[1];
    await page.setViewportSize({width: 375, height: 667}); await page.waitForTimeout(300);
    const geo = await page.evaluate(() => { const q = x => document.querySelector('.tv-bonus ' + x).getBoundingClientRect(); return {bar: Math.round(q('.tv-wbar').top), wheel: [Math.round(q('[data-wheel]').top), Math.round(q('[data-wheel]').bottom)], words: [Math.round(q('[data-words]').top), Math.round(q('[data-words]').bottom)], head: Math.round(document.querySelector('.rn-head').getBoundingClientRect().bottom), foot: Math.round(document.querySelector('.rn-bottom').getBoundingClientRect().top)}; });
    assert.ok(geo.bar >= geo.head && geo.wheel[1] < geo.words[0] && geo.words[1] <= geo.foot, 'at 375x667 the word display, then the wheel, then the crossword, between the run\'s bars: ' + JSON.stringify(geo));
    for (const w of targets) { await dragWord(page, w); await page.waitForTimeout(1250); }
    const s = await ds(page, 'bonus');
    assert.deepEqual({got: s.got.slice().sort(), pts: s.pts, done: s.done}, {got: targets.slice().sort(), pts: 200, done: true}, 'three words by drags: 200');
    assert.match(await page.locator('.tv-bonus .tv-title').innerText(), /all three words/i);
    await page.setViewportSize({width: 390, height: 844});
    return;
  }
  if (kind === 'wheel') {
    const [letters, targets, extras, base] = d;
    // Nov 27 2026 (Evan: "the letters need to be centered on the bubbles"): each letter sits on its bubble's centre
    const off = await page.$$eval('.tv-bonus [data-wl]', bs => bs.map(b => { const r = b.getBoundingClientRect(), g = document.createRange(); g.selectNodeContents(b); const t = g.getBoundingClientRect(); return Math.max(Math.abs(t.left + t.width / 2 - r.left - r.width / 2), Math.abs(t.top + t.height / 2 - r.top - r.height / 2)); }));
    assert.ok(off.every(x => x < 1.5), 'the letters are centred on their bubbles: ' + off.map(x => x.toFixed(1)));
    // football words weigh double (the level's double list), the whole wheel still 200; each football slot is tagged ×2
    const W = await page.evaluate(async lv => { const b = await import('/js/views/bonus.js'); return {fb: lv[1].filter(w => b.wheelWeight(w, lv) === 2), one: lv[1].map(w => b.wheelPts(lv, [w])), all: b.wheelPts(lv, lv[1]), misses: b.WHEEL_MISSES}; }, d);
    assert.equal(W.all, 200, 'every word is 200');
    assert.deepEqual(W.fb, d[5], 'the double words are the level\'s list');
    assert.equal(await page.locator('.tv-bonus .tv-word.is-fb .tv-x2').count(), W.fb.length, 'each football word is tagged ×2');
    const unit = Math.min(...W.one);
    targets.forEach((w, k) => { if (W.fb.includes(w)) assert.ok(W.one[k] >= 2 * unit - 1, `${w} is worth double: ${W.one[k]} vs ${unit}`); });
    // the screen stays put after a word (Evan: "After each word, the screen keeps moving to the top"; not reproduced in
    // Chromium, the old full rebuild of the board the likely cause on iPhones): the wheel is the same element (the DOM is
    // patched, not rebuilt) and the scroll the same once a word is found, a bonus word and a miss are spelled
    await page.setViewportSize({width: 375, height: 667});
    await page.locator('.tv-bonus [data-wheel]').evaluate(el => { el.__keep = 1; document.querySelector('.screen.v-run').scrollTop = 60; });
    await page.waitForTimeout(300);
    const scrollY = () => page.evaluate(() => document.querySelector('.screen.v-run').scrollTop);
    const y0 = await scrollY();
    assert.ok(y0 >= 40, 'the page is scrolled: ' + y0);
    // a real drag across the letters for the first word
    const spell = async w => {
      const used = new Set(), pts = [];
      for (const c of w) {
        const i = [...letters].findIndex((x, k) => x === c && !used.has(k)); used.add(i);
        const b = await page.locator(`.tv-bonus [data-wl="${i}"]`).boundingBox(); pts.push([b.x + b.width / 2, b.y + b.height / 2]);
      }
      return pts;
    };
    const tap = async w => {
      const used = new Set();
      for (const c of w) { const i = [...letters].findIndex((x, k) => x === c && !used.has(k)); used.add(i); await page.locator(`.tv-bonus [data-wl="${i}"]`).evaluate(el => el.click()); } // (a keyboard press: detail 0)
      await page.locator('.tv-bonus [data-wsubmit]').evaluate(el => el.click());
      await page.waitForTimeout(120);
    };
    const first = targets[targets.length - 1];
    const p = await spell(first);
    await page.mouse.move(...p[0]); await page.mouse.down();
    for (const q of p.slice(1)) await page.mouse.move(...q, {steps: 6});
    if (shots) await page.screenshot({path: path.join(shots, 'wheel-drag.png')});
    await page.mouse.up();
    await page.waitForTimeout(500);
    assert.deepEqual((await ds(page, 'bonus')).got, [first], 'a drag spells a word');
    assert.equal((await ds(page, 'bonus')).pts, W.one[targets.length - 1], 'its points by weight');
    const after = await page.evaluate(() => ({keep: document.querySelector('.tv-bonus [data-wheel]').__keep, slot: document.querySelector(`.tv-bonus [data-word="${document.querySelector('.tv-bonus .tv-word.is-got').dataset.word}"]`).textContent}));
    assert.equal(after.keep, 1, 'the wheel is not rebuilt after a word');
    assert.ok(after.slot.startsWith(first), 'the found word fills its slot in place');
    assert.equal(await scrollY(), y0, 'the screen stays where it was after a word');
    assert.deepEqual(await page.evaluate(() => ({word: document.querySelector('.tv-bonus [data-wword].is-got [data-wtext]')?.textContent, lit: document.querySelectorAll('.tv-bonus .tv-wl.is-on').length})), {word: `${first} +${W.one[targets.length - 1]}`, lit: 0}, 'the found word and its points show in gold by the wheel, the wheel let go');
    // a repeat, a bonus word and a real word that isn't on the wheel cost nothing; a non-word costs a miss, once
    await tap(first);
    const bonusWord = extras.find(w => w.length >= 3);
    if (bonusWord) { await tap(bonusWord); await page.waitForTimeout(700); await tap(bonusWord); }
    const reals = ['CATS', 'CLEATS', 'TAKES', 'LACKS', 'TEAS', 'CLEAT'].filter(w => !targets.includes(w) && !extras.includes(w) && [...w].every(c => letters.includes(c)));
    assert.ok(base !== 'TACKLES' || reals.length === 6, 'day 61 is the TACKLES wheel: ' + reals);
    assert.deepEqual(d[5], base === 'TACKLES' ? [] : d[5], 'Nov 27 2026\'s wheel (played under v7) has no double words: one rule on its board');
    for (const w of reals) await tap(w);
    if (reals.length) { await tap(reals[0]); await page.waitForTimeout(250); assert.equal(await page.locator('.tv-bonus [data-wword].is-note [data-wtext]').textContent(), 'Not on this wheel', 'a real word is answered by the wheel'); }
    let s0 = await ds(page, 'bonus');
    assert.equal(s0.miss || 0, 0, 'a repeat, a bonus word and real words (' + reals + ') are not misses');
    if (bonusWord) assert.deepEqual(s0.extra, [bonusWord]);
    const words = new Set([...targets, ...extras, ...(d[4] || [])]);
    const perms = s => (s.length <= 1 ? [s] : [...s].flatMap((c, i) => perms(s.slice(0, i) + s.slice(i + 1)).map(r => c + r)));
    const wrong = perms(letters.slice(0, 3)).concat(perms(letters.slice(1, 4))).filter(w => !words.has(w));
    await tap(wrong[0]); await page.waitForTimeout(450);
    s0 = await ds(page, 'bonus');
    assert.equal(s0.miss, 1, 'a non-word is a miss: ' + wrong[0]);
    await tap(wrong[0]); await page.waitForTimeout(450);
    assert.equal((await ds(page, 'bonus')).miss, 1, 'the same non-word again costs nothing');
    assert.equal(await page.locator('.tv-bonus .tv-life.is-gone').count(), 1, 'a life goes');
    assert.equal(await page.locator('.tv-bonus [data-wleft]').textContent(), '4 misses left', 'the misses left are read out');
    assert.equal(await page.evaluate(() => document.querySelector('.tv-bonus [data-wheel]').__keep), 1, 'still the same wheel after a miss and a bonus word');
    assert.equal(await scrollY(), y0, 'the screen stays where it was after a miss and a bonus word');
    // a drag the system cancels is dropped, not sent (a real touch: start on one letter, move over two more, cancel)
    {
      const cdp = await page.context().newCDPSession(page), pts = await spell(wrong[1] || wrong[0]);
      const at = ([x, y]) => [{x, y, id: 1}];
      await cdp.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: at(pts[0])});
      for (const q of pts.slice(1)) { await cdp.send('Input.dispatchTouchEvent', {type: 'touchMove', touchPoints: at(q)}); await page.waitForTimeout(30); }
      await cdp.send('Input.dispatchTouchEvent', {type: 'touchCancel', touchPoints: []});
      await page.waitForTimeout(300);
      assert.equal((await ds(page, 'bonus')).miss, 1, 'a cancelled drag sends nothing');
      assert.equal(await page.locator('.tv-bonus [data-wtext]').textContent(), '', 'and is cleared');
      await cdp.detach();
    }
    // Shuffle moves only the letters
    await page.locator('.tv-bonus [data-wshuffle]').evaluate(el => el.click()); await page.waitForTimeout(450);
    assert.equal(await page.evaluate(() => document.querySelector('.tv-bonus [data-wheel]').__keep), 1, 'Shuffle keeps the wheel');
    assert.equal(await scrollY(), y0, 'Shuffle keeps the screen where it was');
    const order = (await page.$$eval('.tv-bonus [data-wl]', bs => bs.map(b => b.textContent))).join('');
    for (const w of targets.slice(0, -1)) {
      const used = new Set();
      for (const c of w) { const i = [...order].findIndex((x, k) => x === c && !used.has(k)); used.add(i); await page.locator(`.tv-bonus [data-wl="${i}"]`).evaluate(el => el.click()); }
      await page.locator('.tv-bonus [data-wsubmit]').evaluate(el => el.click());
      await page.waitForTimeout(80);
    }
    await page.waitForTimeout(1100);
    assert.match(await page.locator('.tv-bonus .tv-title').innerText(), /every word/i);
    await page.setViewportSize({width: 390, height: 844});
  } else if (kind === 'scramble') {
    for (let i = 0; i < 4; i++) {
      const word = d[i][0];
      if (i === 2) { // a wrong try first
        const tiles = await page.$$eval('.tv-bonus [data-lt]', b => b.map(x => x.textContent));
        const order = [...tiles.keys()].reverse();
        if (tiles.slice().reverse().join('') !== word) { for (const k of order) await page.locator(`.tv-bonus [data-lt="${k}"]`).click(); await page.waitForTimeout(600); assert.equal((await ds(page, 'bonus')).tries[2], 1); }
      }
      const tiles = await page.$$eval('.tv-bonus [data-lt]', b => b.map(x => x.textContent)), used = new Set();
      for (const c of word) { const k = tiles.findIndex((t, j) => t === c && !used.has(j)); used.add(k); await page.locator(`.tv-bonus [data-lt="${k}"]`).click(); }
      await page.locator('.tv-bonus [data-snext]').waitFor();
      if (shots && i === 0) await page.screenshot({path: path.join(shots, 'scramble-right.png')});
      await page.locator('.tv-bonus [data-snext]').click();
    }
  } else if (kind === 'cross') {
    const W = d.words;
    for (let wi = 0; wi < W.length; wi++) {
      if ((await ds(page, 'bonus') || {}).ok?.includes(wi)) continue;
      await page.locator(`.tv-bonus [data-xw="${wi}"]`).click();
      // (the cursor skips squares already locked by a solved word: type the open ones)
      const locked = new Set(((await ds(page, 'bonus')) || {ok: []}).ok?.flatMap(i => [...W[i][0]].map((_, k) => W[i][4] === 'a' ? `${W[i][2]},${W[i][3] + k}` : `${W[i][2] + k},${W[i][3]}`)) || []);
      const [ans, , r, c, dir] = W[wi];
      for (let k = 0; k < ans.length; k++) if (!locked.has(dir === 'a' ? `${r},${c + k}` : `${r + k},${c}`)) await page.locator(`.tv-bonus [data-xk="${ans[k]}"]`).click();
    }
    if (shots) await page.screenshot({path: path.join(shots, 'cross-done.png'), fullPage: true});
  } else if (kind === 'score') {
    const truth = d.flatMap(g => [g[5], g[9]]);
    for (let k = 0; k < 6; k++) {
      const chips = await page.$$eval('.tv-bonus [data-chip]', b => b.map(x => ({v: Number(x.textContent), off: x.disabled})));
      const c = chips.findIndex(x => x.v === truth[k] && !x.off);
      await page.locator(`.tv-bonus [data-chip="${c}"]`).click();
      await page.locator(`.tv-bonus [data-slot="${k}"]`).click();
    }
    await page.locator('.tv-bonus [data-slock]').click();
  }
  const s = await ds(page, 'bonus');
  assert.equal(s.done, true, kind + ' finished');
  assert.equal(s.pts, kind === 'scramble' ? 200 : 200, kind + ': full points');
  if (shots) await page.screenshot({path: path.join(shots, `bonus-${kind}.png`)});
}

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const url = 'http://127.0.0.1:' + server.address().port;
  const browser = await pw.chromium.launch();
  try {
    // 1-2. the bank over a year
    {
      const {context, page, errors} = await open(browser, url, 59);
      const r = await page.evaluate(async () => {
        const d = await import('/js/core/daily.js'), F = d.FRESH_FROM, seen = {}, dup = [], old = new Set();
        const before = d.dayFor(59);
        for (let p = 1; p < F; p++) { const x = d.dayFor(p); for (const f of ['c', 'w', 'j', 'g']) if (x && x[f] != null) old.add(f + JSON.stringify(x[f])); }
        const first = {};
        const add = (k, v) => { const key = k + JSON.stringify(v); if (seen[key]) { if (p0 < F + 200) dup.push(k + ' on ' + p0); first[k] = first[k] || p0 - F; } seen[key] = 1; };
        let p0 = 0, days = 0, kinds = {};
        for (let p = F; p < F + 400; p++) {
          p0 = p;
          const x = d.dayFor(p); days++;
          for (const f of ['c', 'w', 'j', 'g']) if (x[f] != null && p < F + 200) { if (old.has(f + JSON.stringify(x[f]))) dup.push('old ' + f + ' on ' + p); }
          if (x.w != null) add('who', x.w); if (x.j) add('jr', x.j.p);
          if (x.hl) x.hl.forEach(q => add('hl', [q[1], q[4], q[0]].sort()));
          if (x.cn) add('cn', x.cn.map(g => g[1].slice().sort()).sort());
          if (x.nq) x.nq.forEach(q => add('nq', q[0]));
          if (x.bx) { add('bx' + x.bx.kind, x.bx.d); kinds[x.bx.kind] = (kinds[x.bx.kind] || 0) + 1; }
        }
        return {dup: dup.slice(0, 10), ndup: dup.length, days, kinds, first, before: !before.nv, steps: d.slugsFor(d.dayFor(F))};
      });
      assert.equal(r.before, true, 'days before FRESH_FROM keep their format');
      const rot = await page.evaluate(async () => { const d = await import('/js/core/daily.js'); return {kinds: [60, 61, 62, 63, 64, 65, 66, 67, 68].map(d.bonusKindOf), file: performance.getEntriesByType('resource').some(e => e.name.endsWith('/data/trivia-v9.json'))}; });
      assert.deepEqual(rot, {kinds: ['gridword', 'wheel', 'gridword', null, 'cross', 'scramble', 'wheel', null, 'score'], file: true}, 'the word puzzles turn as set and the bank is trivia-v9.json');
      // the word puzzles mixed in from Nov 28 2026 (day 62; Evan, Nov 27 2026: "Do not specify "bonus" puzzles. They should
      // just be mixed in the rotation. 3-4 puzzles a day. When there is a complex puzzle like the crosswords, there should
      // only be 3 puzzles but they do not need to appear every day"): 3-4 a day in the list's order, 3 with a Crossword or a
      // Word Wheel, two days a week without a word puzzle; each game three times a week, each word puzzle once; a classic
      // and a newer game every day, none two days running; no step called Bonus; days 60-61 as played
      const L = await page.evaluate(async () => { const d = await import('/js/core/daily.js'); return Array.from({length: 23}, (_, k) => { const x = d.dayFor(60 + k); return {t: x.t, kind: x.bx ? x.bx.kind : null, labels: d.stepsFor(x).map(s => s.label), slugs: d.slugsFor(x)}; }); });
      assert.deepEqual(L.slice(0, 2).map(x => [x.t.length, x.t[4]]), [[5, 'bonus'], [5, 'bonus']], 'days 60 and 61 keep four games and the puzzle last');
      const M = L.slice(2);
      assert.ok(M.every(x => x.t.length >= 3 && x.t.length <= 4), '3-4 a day: ' + M.map(x => x.t.length));
      assert.ok(M.every(x => !['cross', 'wheel'].includes(x.kind) || x.t.length === 3), 'a Crossword or Word Wheel day has 3');
      const week = M.slice(0, 7);
      assert.equal(week.filter(x => !x.kind).length, 2, 'two days a week without a word puzzle');
      assert.deepEqual(week.map(x => x.kind).filter(Boolean).sort(), ['cross', 'gridword', 'score', 'scramble', 'wheel'], 'each word puzzle once a week');
      const wk = {}; week.flatMap(x => x.t).filter(x => x !== 'bonus').forEach(g => { wk[g] = (wk[g] || 0) + 1; });
      assert.deepEqual(Object.values(wk).sort(), [3, 3, 3, 3, 3, 3, 3], 'each game three times a week: ' + JSON.stringify(wk));
      const classic = ['col', 'who', 'jr', 'grid'];
      assert.ok(M.every(x => x.t.some(g => classic.includes(g)) && x.t.some(g => g !== 'bonus' && !classic.includes(g))), 'a classic and a newer game every day');
      assert.ok(M.every((x, k) => k === 0 || !x.t.some(g => g !== 'bonus' && M[k - 1].t.includes(g))), 'no game two days running');
      assert.ok(M.some(x => x.kind && x.t.indexOf('bonus') < x.t.length - 1), 'a word puzzle is not always last');
      assert.ok(M.every(x => x.slugs.indexOf('bonus') === x.t.indexOf('bonus')), 'the steps run in the list\'s order');
      assert.ok(L.every(x => x.labels.every(l => !/bonus/i.test(l))), 'no step is called Bonus: ' + L[0].labels);
      assert.equal(r.ndup, 0, 'no repeats in 200 days: ' + JSON.stringify(r.dup));
      console.log(`PASS 200 fresh days: no game repeated, none of days 1-59's puzzles; first repeat (days in): ${JSON.stringify(r.first)}; bonus kinds in 400 days ${JSON.stringify(r.kinds)}`);
      assert.deepEqual(errors, []);
      await context.close();
    }
    // 3. whole days through the screens: 61 (Word Wheel), 60 (Gridword), then from day 62 the first day of each other word
    // puzzle and a day without one
    const played = {};
    const toPlay = await (async () => {
      const {context, page} = await open(browser, url, 61);
      const ks = await page.evaluate(async () => { const d = await import('/js/core/daily.js'); return Array.from({length: 14}, (_, k) => d.bonusKindOf(62 + k)); });
      const d73 = await page.evaluate(() => (async () => { const d = await import('/js/core/daily.js'); for (let p = 62; p < 200; p++) { const x = d.dayFor(p); if (x.bx && x.bx.kind === 'wheel' && x.bx.d[6]) return p; } return 0; })());
      await context.close();
      const first = k => 62 + ks.indexOf(k);
      return [61, 60, first('scramble'), first('cross'), first('score'), first(null), d73];
    })();
    for (const day of toPlay) {
      const {context, page, errors} = await open(browser, url, day);
      const D0 = await dayOf(page);
      if (D0.t.includes('stats')) await playStats(page, D0);
      if (D0.t.includes('connections')) await playConnections(page, D0);
      if (D0.t.includes('numbers') && !played.numbers) { await playNumbers(page, D0); played.numbers = 1; }
      if (D0.bx) { await playBonus(page, D0); played[D0.bx.kind] = 1; }
      // the rest of the day, then its results
      await page.evaluate(async () => { const d = await import('/js/core/daily.js'); d.lockIn && d.lockIn(); d.saveDS(); });
      const e = await page.evaluate(async () => { const d = await import('/js/core/daily.js'); return {entry: d.boardEntry(), all: d.allDone(), max: d.maxPts(), total: d.totalPts()}; });
      assert.equal(e.max, D0.t.length * 200, 'the day is worth its games and puzzle'); assert.equal(e.all, true);
      assert.ok(e.entry.b && ('bonus' in e.entry.b) === !!D0.bx, 'the board entry carries the word puzzle\'s points (when the day has one)');
      await page.evaluate(() => { location.hash = '/puzzles/results'; });
      await page.locator('.c-rbreak').waitFor();
      assert.equal(await page.locator('.c-rb').count(), D0.t.length, 'every game on the results');
      if (shots) await page.screenshot({path: path.join(shots, `results-${day}.png`), fullPage: true});
      const total = e.total;
      await page.reload(); await ready(page);
      assert.equal(await page.evaluate(async () => (await import('/js/core/daily.js')).totalPts()), total, 'a reload keeps the day');
      const fresh = D0.t.includes('bonus') ? 'bonus' : D0.t.find(x => ['stats', 'connections', 'numbers'].includes(x));
      for (const w of [320, 390, 820]) { await page.setViewportSize({width: w, height: 844}); await go(page, fresh); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `no sideways scroll at ${w}`); }
      assert.deepEqual(errors, [], 'no errors on day ' + day);
      console.log(`PASS day ${day}: ${D0.t.join(', ')} (${D0.bx ? D0.bx.kind : 'no word puzzle'}) played through, ${total} of ${D0.t.length * 200}, results and reload`);
      await context.close();
    }
    assert.ok(['gridword', 'wheel', 'scramble', 'cross', 'score'].every(k => played[k]), 'every bonus kind played: ' + Object.keys(played));
    // the Word Wheel runs out of tries: day 66 (a wheel), one word then WHEEL_MISSES wrong words end it with that word's points
    {
      const {context, page, errors} = await open(browser, url, 66);
      const D0 = await dayOf(page);
      assert.equal(D0.bx.kind, 'wheel');
      const [letters, targets, extras] = D0.bx.d;
      await go(page, 'bonus');
      const tap = async w => {
        const order = (await page.$$eval('.tv-bonus [data-wl]', bs => bs.map(b => b.textContent))).join(''), used = new Set();
        for (const c of w) { const i = [...order].findIndex((x, k) => x === c && !used.has(k)); used.add(i); await page.locator(`.tv-bonus [data-wl="${i}"]`).evaluate(el => el.click()); }
        await page.locator('.tv-bonus [data-wsubmit]').evaluate(el => el.click());
        await page.waitForTimeout(450);
      };
      const lv = D0.bx.d, M = await page.evaluate(async () => (await import('/js/views/bonus.js')).WHEEL_MISSES);
      const fbw = lv[5][0] || lv[1][0];
      await tap(fbw);
      const want = await page.evaluate(async ([lv, w]) => (await import('/js/views/bonus.js')).wheelPts(lv, [w]), [lv, fbw]);
      const words = new Set([...targets, ...extras, ...lv[4]]);
      const perms = s => (s.length <= 1 ? [s] : [...s].flatMap((c, i) => perms(s.slice(0, i) + s.slice(i + 1)).map(r => c + r)));
      const wrong = [...new Set(perms(letters.slice(0, 3)).concat(perms(letters.slice(2, 5)), perms(letters.slice(3, 6))))].filter(w => !words.has(w));
      assert.ok(wrong.length >= M, 'enough wrong words to try');
      for (let k = 0; k < M; k++) {
        await tap(letters.slice(0, 2)); // too short: never a miss
        await tap(wrong[k]);
        if (k < M - 1) assert.equal((await ds(page, 'bonus')).miss, k + 1, 'miss ' + (k + 1));
      }
      await page.waitForTimeout(900);
      const s = await ds(page, 'bonus');
      assert.deepEqual({done: s.done, miss: s.miss, pts: s.pts, got: s.got}, {done: true, miss: M, pts: want, got: [fbw]}, 'out of tries: the wheel ends with the points found');
      assert.match(await page.locator('.tv-bonus .tv-title').innerText(), /out of tries/i);
      assert.equal(await page.locator('.tv-bonus [data-wheel]').count(), 0, 'the wheel is gone');
      assert.equal(await page.locator('.tv-bonus .tv-word.is-missed').count(), targets.length - 1, 'the words not found show');
      if (shots) await page.screenshot({path: path.join(shots, 'wheel-out.png')});
      await page.reload(); await ready(page); await go(page, 'bonus');
      assert.match(await page.locator('.tv-bonus .tv-title').innerText(), /out of tries/i, 'a reload keeps it ended');
      // the bank (trivia-v9.json): levels 0 and 1 (played as lists, Nov 27 and Dec 2 2026) as they were in v8; from level 2
      // a three-word crossword: the football word (WHEEL_DOUBLE, every letter on the wheel) across and double, two common
      // dictionary words crossing it downwards, the grid a real crossword (no letters touching but where words cross)
      const bank = await page.evaluate(async () => { const d = await import('/js/core/daily.js'); return d.TV.bonus.wheel; });
      const v8 = JSON.parse(fs.readFileSync(path.join(root, 'data/trivia-v8.json'))).bonus.wheel;
      const ENABLE = new Set(fs.readFileSync(path.join(root, 'tools/puzzles/enable1.txt'), 'utf8').split(/\s+/));
      const DOUBLE = new Set(fs.readFileSync(path.join(root, 'tools/puzzles/trivia_v6.py'), 'utf8').split('WHEEL_DOUBLE = set("""')[1].split('"""')[0].split(/\s+/).filter(Boolean));
      assert.ok(DOUBLE.has('tackle') && DOUBLE.has('illegal'), 'WHEEL_DOUBLE read');
      assert.deepEqual(bank.slice(0, 2), v8.slice(0, 2), 'levels 0 and 1 (played) are as they were');
      const fits = (w, b) => { const c = {}; for (const x of b) c[x] = (c[x] || 0) + 1; for (const x of w) { if (!c[x]) return false; c[x]--; } return true; };
      const bad = [], bases = new Set();
      bank.forEach((l, i) => {
        if (i < 2) return;
        if (l.length !== 7) return bad.push(i + ' shape');
        const [lt, tg, ex, b, okw, dbl, xw] = l, all = new Set([...tg, ...ex, ...okw]);
        if (tg.length !== 3 || !tg.includes(b) || dbl.length !== 1 || dbl[0] !== b) bad.push(i + ' targets/double');
        if (b.length !== Math.max(...tg.map(w => w.length)) || !DOUBLE.has(b.toLowerCase())) bad.push(i + ' the base is the longest, a football word: ' + b);
        if ([...lt].sort().join('') !== [...b].sort().join('') || lt === b) bad.push(i + ' letters');
        if ([...tg, ...ex, ...okw].some(w => !fits(w, b) || w.length < 3)) bad.push(i + ' a word the letters do not spell');
        if (all.size !== tg.length + ex.length + okw.length) bad.push(i + ' overlap');
        if (tg.filter(w => w !== b).some(w => !ENABLE.has(w.toLowerCase()) || b.includes(w) || w.length < 4)) bad.push(i + ' a crossing word: ' + tg);
        if (ex.some(w => !ENABLE.has(w.toLowerCase()))) bad.push(i + ' an extra word that is not a word');
        const fam = b.toLowerCase().replace('linemen', 'lineman').replace(/(ings|ing|ers|er|ed|es|s)$/, m => (b.length - m.length >= 4 ? '' : m)).replace(/e$/, '');
        if (bases.has(fam)) bad.push(i + ' a family twice: ' + b); bases.add(fam);
        const pair = tg.filter(w => w !== b).sort().join('+');
        if (bases.has(pair)) bad.push(i + ' a crossing pair twice: ' + pair); bases.add(pair);
        if (!ENABLE.has(b.toLowerCase())) bad.push(i + ' a base not in the dictionary: ' + b);
        // the grid: the three words where xw puts them, crossings agree, no two letters side by side but in a word
        if (xw.length !== 3 || xw.map(e => e[0]).sort().join() !== tg.slice().sort().join() || xw.filter(e => e[3] === 'a').length !== 1 || xw.find(e => e[3] === 'a')[0] !== b) return bad.push(i + ' xw words');
        const g = {}, own = {};
        for (const [w, r, c, d] of xw) [...w].forEach((ch, k) => { const key = d === 'd' ? `${r + k},${c}` : `${r},${c + k}`; if (g[key] && g[key] !== ch) bad.push(i + ' crossing ' + key); g[key] = ch; (own[key] = own[key] || []).push(d + w); if (r < 0 || c < 0) bad.push(i + ' off the grid'); });
        for (const key of Object.keys(g)) {
          const [r, c] = key.split(',').map(Number);
          if (g[`${r},${c + 1}`] && !own[key].some(x => x[0] === 'a' && own[`${r},${c + 1}`].includes(x))) bad.push(i + ' letters side by side at ' + key);
          if (g[`${r + 1},${c}`] && !own[key].some(x => x[0] === 'd' && own[`${r + 1},${c}`].includes(x))) bad.push(i + ' letters one over the other at ' + key);
        }
        if (Math.max(...Object.keys(g).map(k => +k.split(',')[0])) > 4) bad.push(i + ' over 5 rows');
      });
      assert.deepEqual(bad, [], 'every wheel level is sound');
      assert.ok(bank.length >= 60, 'a year and more of weekly wheels: ' + bank.length);
      for (const f of ['trivia-v7.json', 'trivia-v8.json']) assert.ok(fs.readFileSync(path.join(root, 'data', f), 'utf8') === require('child_process').execSync(`git show HEAD:data/${f}`, {cwd: root, maxBuffer: 1 << 26}).toString(), f + ' is as deployed');
      assert.deepEqual(errors, []);
      console.log(`PASS the Word Wheel's ${M} misses end it (${fbw} kept, ${want} points), real words free, every level sound`);
      await context.close();
    }
    // the mixed days carry release 1: a save or a board entry from a build that made another list for day 62 never counts;
    // the share image names every row; an untouched word puzzle locked in says Not played; Gridword types after a click
    // on the bottom button (focus left on it)
    {
      await (async () => {
        const ctx = await browser.newContext({viewport: {width: 390, height: 844}, serviceWorkers: 'block'});
        await ctx.route('**/*', r => (new URL(r.request().url()).origin === url ? r.continue() : r.abort()));
        await ctx.addInitScript(() => { localStorage.setItem('gg-me', 'evan'); localStorage.setItem('gg-welcome', '1'); localStorage.setItem('gg-release-3.0:evan', '1'); sessionStorage.setItem('gg-skip-title', '1');
          // a save from the build before for day 62 (Mystery, Journey, Grid, Number Trivia, Unscramble then): no r
          if (!sessionStorage.getItem('seeded')) { localStorage.setItem('gg-v3-daily-62', JSON.stringify({v: 5, bonus: {kind: 'scramble', ok: [true, false], pts: 50, line: '1 of 4 spelled'}})); sessionStorage.setItem('seeded', '1'); } });
        const pg = await ctx.newPage(), er = [];
        pg.on('pageerror', e => er.push(e.message));
        await pg.goto(`${url}/?day=62#/puzzles/daily`); await pg.waitForFunction(() => window.__ggBooted); await ready(pg);
        const st = await pg.evaluate(async () => { const d = await import('/js/core/daily.js'); return {r: d.DS.r, bonus: d.DS.bonus || null, old: d.entryFor({days: {62: {v: 5, p: 950}}}, 62), now: !!d.entryFor({days: {62: {v: 5, p: 600, r: 1}}}, 62)}; });
        assert.deepEqual(st, {r: 1, bonus: null, old: null, now: true}, 'day 62 carries release 1; an older build\'s save and entry for it never count');
        // Gridword (step 2): reached by clicking the bottom button on Mystery, the keyboard still types the word
        await pg.evaluate(async () => { const d = await import('/js/core/daily.js'); location.hash = '/puzzles/play/' + d.slugsFor(d.DAY)[0]; }); await pg.locator('[data-rn-next]').waitFor(); await pg.waitForTimeout(400);
        await pg.locator('[data-rn-next]').click(); await pg.locator('.tv-bonus [data-gk]').first().waitFor(); await pg.waitForTimeout(500);
        assert.equal(await pg.evaluate(() => document.activeElement && document.activeElement.matches('[data-rn-next]')), true, 'focus stays on the bottom button');
        await pg.keyboard.type('train'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(700);
        assert.deepEqual({hash: await pg.evaluate(() => location.hash), g: ((await ds(pg, 'bonus')) || {}).g}, {hash: '#/puzzles/play/bonus', g: ['TRAIN']}, 'the word types and Enter guesses, not skips');
        // lock the day in (word puzzle untouched on a fresh save): results say Not played, the share image names each row
        await pg.evaluate(async () => { const d = await import('/js/core/daily.js'); d.DS.bonus = undefined; delete d.DS.bonus; d.lockIn(); d.saveDS(); });
        const res = await pg.evaluate(async () => { const d = await import('/js/core/daily.js'); return d.STEPS.map(x => [x.label, x.result()]); });
        assert.ok(res.some(([l, r]) => l === 'Gridword' && r === 'Not played'), 'an untouched word puzzle reads Not played: ' + JSON.stringify(res));
        const texts = await pg.evaluate(async () => {
          const seen = [], orig = CanvasRenderingContext2D.prototype.fillText;
          CanvasRenderingContext2D.prototype.fillText = function (t, ...a) { seen.push(String(t)); return orig.call(this, t, ...a); };
          try { await (await import('/js/views/sharecard.js')).renderShareCard({rank: 1, streak: 1}); } finally { CanvasRenderingContext2D.prototype.fillText = orig; }
          return seen;
        });
        for (const t of ['MYSTERY', 'GRIDWORD', 'TEAM CONNECTIONS', 'NUMBER TRIVIA', 'NOT PLAYED']) assert.ok(texts.includes(t), `the share image says ${t}: ` + texts.join('|'));
        assert.ok(!texts.includes('GRID'), 'and no row is called Grid on a day without one');
        assert.deepEqual(er, []);
        await ctx.close();
      })();
      console.log('PASS release stamp on the mixed days, Gridword after the bottom button, Not played, the share image rows');
    }
    // a small wheel (320x568): straight swipes from a letter to the one after next (LEAST, EAST, TAKE on TACKLES) never pick
    // up or take back the letter between
    {
      const ctx3 = await browser.newContext({viewport: {width: 320, height: 568}, serviceWorkers: 'block'});
      await ctx3.route('**/*', r => (new URL(r.request().url()).origin === url ? r.continue() : r.abort()));
      await ctx3.addInitScript(() => { localStorage.setItem('gg-me', 'evan'); localStorage.setItem('gg-welcome', '1'); localStorage.setItem('gg-release-3.0:evan', '1'); sessionStorage.setItem('gg-skip-title', '1'); });
      const p3 = await ctx3.newPage(), e3 = [];
      p3.on('pageerror', e => e3.push(e.message));
      await p3.goto(`${url}/?day=61#/puzzles/play/bonus`); await p3.waitForFunction(() => window.__ggBooted); await ready(p3);
      await p3.locator('.tv-bonus [data-wheel]').evaluate(el => el.scrollIntoView({block: 'center'})); await p3.waitForTimeout(300);
      const size = await p3.locator('.tv-bonus [data-wheel]').evaluate(el => el.offsetWidth);
      const order = (await p3.$$eval('.tv-bonus [data-wl]', bs => bs.map(b => b.textContent))).join('');
      for (const w of ['LEAST', 'EAST', 'TAKE']) {
        const used = new Set(), pts = [];
        for (const c of w) { const i = [...order].findIndex((x, k) => x === c && !used.has(k)); used.add(i); const b = await p3.locator(`.tv-bonus [data-wl="${i}"]`).boundingBox(); pts.push([b.x + b.width / 2, b.y + b.height / 2]); }
        await p3.mouse.move(...pts[0]); await p3.mouse.down();
        for (const q of pts.slice(1)) await p3.mouse.move(...q, {steps: 12});
        await p3.mouse.up(); await p3.waitForTimeout(1300);
      }
      const s3 = await ds(p3, 'bonus');
      assert.deepEqual({got: (s3.got || []).slice().sort(), miss: s3.miss || 0}, {got: ['EAST', 'LEAST', 'TAKE'], miss: 0}, `straight swipes on a ${size} px wheel spell what they cross`);
      assert.deepEqual(e3, []);
      await ctx3.close();
      console.log(`PASS straight swipes on a ${size} px wheel at 320x568`);
    }
    // 6. the Word Wheel as a three-word crossword (Dec 9 2026 on; Evan, Dec 2 2026: "Make it at the top of the screen with
    // the words below it. Make a 3 word crossword puzzle and the user has to get it without 3 misses. Bonus words do not get
    // any points"): the points, the ×2 on the football word, a found word filling its squares in place, an extra word (0),
    // a repeat and a real word (free), three non-words ending it, what wasn't found shown, a reload; release 2 on those days;
    // reduced motion at 320x568 (the display and the wheel between the bars, every message fitting the display)
    {
      const WD = await (async () => { const {context, page} = await open(browser, url, 61); const n = await page.evaluate(() => (async () => { const d = await import('/js/core/daily.js'); for (let p = 62; p < 200; p++) { const x = d.dayFor(p); if (x.bx && x.bx.kind === 'wheel' && x.bx.d[6]) return p; } return 0; })()); await context.close(); return n; })();
      const {context, page, errors} = await open(browser, url, WD);
      const D0 = await dayOf(page), lv = D0.bx.d, [letters, targets, extras, base] = lv;
      assert.deepEqual({kind: D0.bx.kind, n: D0.bx.n, grid: Array.isArray(lv[6]), t: D0.t.length}, {kind: 'wheel', n: 2, grid: true, t: 3}, `day ${WD} is the third Word Wheel, the first crossword`);
      const rel = await page.evaluate(async () => { const d = await import('/js/core/daily.js'); return [61, 66, 72, 73, 74, 80, 87].map(d.relOf); });
      assert.deepEqual(rel, [0, 1, 1, 1, 1, 1, 1], 'the crossword wheel days keep release 1 (only the word puzzle changed)');
      const P = await page.evaluate(async lv => { const b = await import('/js/views/bonus.js'); return {one: lv[1].map(w => b.wheelPts(lv, [w])), all: b.wheelPts(lv, lv[1]), M: b.wheelMisses(lv), list: b.wheelMisses(['', [], [], '', [], []])}; }, lv);
      assert.deepEqual(P, {one: targets.map(w => (w === base ? 100 : 50)), all: 200, M: 3, list: 5}, 'the football word 100, the others 50; three misses (a list keeps five)');
      await go(page, 'bonus');
      const cells = await page.locator('.tv-bonus .tv-xc').count(), downs = targets.filter(w => w !== base);
      assert.deepEqual({cells, fb: await page.locator('.tv-bonus .tv-xc.is-fb').count(), x2: await page.locator('.tv-bonus .tv-xc.is-fb .tv-x2').count(), slots: await page.locator('.tv-bonus .tv-word').count(), shown: (await page.$$eval('.tv-bonus .tv-xc span', x => x.map(e => e.textContent).join('')))},
        {cells: targets.reduce((t, w) => t + w.length, 0) - 2, fb: base.length, x2: 1, slots: 0, shown: ''}, 'an empty crossword, the football word edged in gold and tagged ×2');
      const geo = await page.evaluate(() => { const q = x => document.querySelector('.tv-bonus ' + x).getBoundingClientRect(); return {bar: q('.tv-wbar').top, wheel: [q('[data-wheel]').top, q('[data-wheel]').bottom], words: [q('[data-words]').top, q('[data-words]').bottom], head: document.querySelector('.rn-head').getBoundingClientRect().bottom, foot: document.querySelector('.rn-bottom').getBoundingClientRect().top}; });
      assert.ok(geo.bar >= geo.head && geo.wheel[1] < geo.words[0] && geo.words[1] <= geo.foot, 'at 390x844 the wheel on top, the crossword below, between the bars: ' + JSON.stringify(geo));
      await page.locator('.tv-bonus [data-wheel]').evaluate(el => { el.__keep = 1; });
      const scrollY = () => page.evaluate(() => document.querySelector('.screen.v-run').scrollTop), y0 = await scrollY();
      const tap = async w => {
        const order = (await page.$$eval('.tv-bonus [data-wl]', bs => bs.map(b => b.textContent))).join(''), used = new Set();
        for (const c of w) { const i = [...order].findIndex((x, k) => x === c && !used.has(k)); used.add(i); await page.locator(`.tv-bonus [data-wl="${i}"]`).evaluate(el => el.click()); }
        await page.locator('.tv-bonus [data-wsubmit]').evaluate(el => el.click());
        await page.waitForTimeout(300);
      };
      const said = () => page.locator('.tv-bonus [data-wtext]').textContent();
      // a crossing word by a real drag: its squares fill in place, its points said by the wheel
      await dragWord(page, downs[0]); await page.waitForTimeout(250);
      assert.deepEqual({got: (await ds(page, 'bonus')).got, pts: (await ds(page, 'bonus')).pts, filled: await page.locator('.tv-bonus .tv-xc.is-got').count(), said: await said()}, {got: [downs[0]], pts: 50, filled: downs[0].length, said: `${downs[0]} +50`}, 'a crossing word fills its squares, 50');
      assert.equal(await page.evaluate(() => document.querySelector('.tv-bonus [data-wheel]').__keep), 1, 'the wheel is not rebuilt');
      assert.equal(await scrollY(), y0, 'the screen stays put');
      await page.waitForTimeout(1200);
      // an extra word: no points; a repeat and a real word not asked for: free
      const ex = extras.find(w => w.length >= 4) || extras[0];
      await tap(ex);
      assert.equal(await said(), 'Extra word · 0 pts');
      assert.match(await page.locator('.tv-bonus [data-wextra]').innerText(), new RegExp(ex));
      await page.waitForTimeout(1200); await tap(downs[0]); assert.equal(await said(), 'Already found');
      const real = lv[4].find(w => w.length >= 3 && w.length < base.length);
      if (real) { await page.waitForTimeout(1200); await tap(real); assert.equal(await said(), real.length === base.length ? 'Not the football word' : 'Not on this wheel'); }
      const every = [...extras, ...lv[4]].find(w => w.length === base.length);
      if (every) { await page.waitForTimeout(1200); await tap(every); assert.equal(await said(), 'Not the football word', `${every} uses every letter: not the football word, free`); }
      let s = await ds(page, 'bonus');
      assert.deepEqual({pts: s.pts, miss: s.miss || 0, extra: s.extra}, {pts: 50, miss: 0, extra: [ex]}, 'extra words score nothing and cost nothing');
      // three non-words end it, the words not found shown
      const words = new Set([...targets, ...extras, ...lv[4]]);
      const perms = x => (x.length <= 1 ? [x] : [...x].flatMap((c, i) => perms(x.slice(0, i) + x.slice(i + 1)).map(r => c + r)));
      const wrong = [...new Set(perms(letters.slice(0, 3)).concat(perms(letters.slice(3, 6))))].filter(w => !words.has(w));
      for (let k = 0; k < 3; k++) {
        await page.waitForTimeout(1200); await tap(wrong[k]);
        if (k < 2) assert.equal(await page.locator('.tv-bonus [data-wleft]').textContent(), k ? '1 miss left' : '2 misses left');
      }
      await page.waitForTimeout(1400);
      s = await ds(page, 'bonus');
      assert.deepEqual({done: s.done, miss: s.miss, pts: s.pts, line: s.line}, {done: true, miss: 3, pts: 50, line: '1 of 3 words'}, 'three misses end it with what was found');
      assert.match(await page.locator('.tv-bonus .tv-title').innerText(), /out of tries/i);
      assert.deepEqual({wheel: await page.locator('.tv-bonus [data-wheel]').count(), got: await page.locator('.tv-bonus .tv-xc.is-got').count(), missed: await page.locator('.tv-bonus .tv-xc.is-missed').count()}, {wheel: 0, got: downs[0].length, missed: cells - downs[0].length}, 'the wheel gone, the squares not found shown');
      if (shots) await page.screenshot({path: path.join(shots, 'wheel3-out.png')});
      await page.reload(); await ready(page); await go(page, 'bonus');
      assert.match(await page.locator('.tv-bonus .tv-title').innerText(), /out of tries/i, 'a reload keeps it');
      assert.equal(await page.locator('.tv-bonus .tv-xc.is-missed').count(), cells - downs[0].length);
      assert.deepEqual(errors, []);
      await context.close();
      // a build from before played a list here (no x): finished, it stands read only and its entry counts; under way, it
      // starts over on the crossword
      for (const done of [true, false]) {
        const ctx = await browser.newContext({viewport: {width: 390, height: 844}, serviceWorkers: 'block'});
        await ctx.route('**/*', r => (new URL(r.request().url()).origin === url ? r.continue() : r.abort()));
        await ctx.addInitScript(([d, done]) => { localStorage.setItem('gg-me', 'evan'); localStorage.setItem('gg-welcome', '1'); localStorage.setItem('gg-release-3.0:evan', '1'); sessionStorage.setItem('gg-skip-title', '1');
          if (!sessionStorage.getItem('seeded')) { localStorage.setItem('gg-v3-daily-' + d, JSON.stringify({v: 5, r: 1, bonus: {kind: 'wheel', got: ['PARADE', 'READ'], pts: 30, line: '2 of 14 words', w: 2, done}})); sessionStorage.setItem('seeded', '1'); } }, [WD, done]);
        const pg = await ctx.newPage(), er = [];
        pg.on('pageerror', e => er.push(e.message));
        await pg.goto(`${url}/?day=${WD}#/puzzles/daily`); await pg.waitForFunction(() => window.__ggBooted); await ready(pg);
        const st = await pg.evaluate(async d => { const x = await import('/js/core/daily.js'); return {pts: x.STEPS.find(q => q.id === 'bonus').pts(), entry: !!x.entryFor({days: {[d]: {v: 5, p: 430, r: 1}}}, d)}; }, WD);
        assert.deepEqual(st, {pts: 30, entry: true}, 'an older build\'s list on the day keeps its points and its board entry counts');
        await go(pg, 'bonus');
        if (done) {
          assert.match(await pg.locator('.tv-bonus .tv-title').innerText(), /played/i, 'a list finished by an older build stands, read only');
          assert.equal(await pg.locator('.tv-bonus [data-wheel]').count(), 0);
        } else {
          const b = await ds(pg, 'bonus');
          assert.deepEqual({got: b.got || [], x: b.x, pts: b.pts || 0, cells: await pg.locator('.tv-bonus .tv-xc').count() > 0, filled: await pg.locator('.tv-bonus .tv-xc.is-got').count()}, {got: [], x: 1, pts: 0, cells: true, filled: 0}, 'a list under way starts over on the crossword');
        }
        assert.deepEqual(er, []);
        await ctx.close();
      }
      // every phone from 375x667 up fits the wheel and a 5-row crossword between the run's bars, a home-screen iPhone's
      // notch and home bar too (insets simulated); the desktop and an 800-tall Android too
      for (const [w, h, st, sb] of [[375, 667, 0, 0], [375, 667, 20, 0], [390, 844, 47, 34], [375, 812, 50, 34], [430, 932, 59, 34], [360, 740, 0, 0], [360, 800, 0, 0], [1280, 800, 0, 0]]) {
        const ctx = await browser.newContext({viewport: {width: w, height: h}, serviceWorkers: 'block'});
        await ctx.route('**/*', r => (new URL(r.request().url()).origin === url ? r.continue() : r.abort()));
        await ctx.addInitScript(([st, sb]) => { localStorage.setItem('gg-me', 'evan'); localStorage.setItem('gg-welcome', '1'); localStorage.setItem('gg-release-3.0:evan', '1'); sessionStorage.setItem('gg-skip-title', '1');
          document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = `:root { --sa-t: ${st}px !important; --sa-b: ${sb}px !important; --safe-top: ${st}px !important; --safe-bottom: ${sb}px !important; }`; document.head.appendChild(s); }); }, [st, sb]);
        const pg = await ctx.newPage();
        await pg.goto(`${url}/?day=${WD}#/puzzles/play/bonus`); await pg.waitForFunction(() => window.__ggBooted); await ready(pg);
        await pg.locator('.tv-bonus [data-wheel]').waitFor(); await pg.waitForTimeout(300);
        const g = await pg.evaluate(() => { const q = x => document.querySelector('.tv-bonus ' + x).getBoundingClientRect(); return {rows: +getComputedStyle(document.querySelector('.tv-bonus .tv-xw')).getPropertyValue('--xr'), head: document.querySelector('.rn-head').getBoundingClientRect().bottom, bar: q('.tv-wbar').top, wheel: q('[data-wheel]').width, words: q('[data-words]').bottom, foot: document.querySelector('.rn-bottom').getBoundingClientRect().top}; });
        assert.ok(g.rows === 5 && g.bar >= g.head - 1 && g.words <= g.foot + 1 && g.wheel >= 150, `${w}x${h} (insets ${st}/${sb}): the wheel and the crossword between the bars: ` + JSON.stringify(g));
        await ctx.close();
      }
      // reduced motion, 320x568: the display and the wheel between the bars; every message fits the display
      const ctx2 = await browser.newContext({viewport: {width: 320, height: 568}, serviceWorkers: 'block', reducedMotion: 'reduce'});
      await ctx2.route('**/*', r => (new URL(r.request().url()).origin === url ? r.continue() : r.abort()));
      await ctx2.addInitScript(() => { localStorage.setItem('gg-me', 'evan'); localStorage.setItem('gg-welcome', '1'); localStorage.setItem('gg-release-3.0:evan', '1'); sessionStorage.setItem('gg-skip-title', '1'); });
      const p2 = await ctx2.newPage(), e2 = [];
      p2.on('pageerror', e => e2.push(e.message));
      await p2.goto(`${url}/?day=${WD}#/puzzles/play/bonus`); await p2.waitForFunction(() => window.__ggBooted); await ready(p2);
      await p2.locator('.tv-bonus [data-wheel]').waitFor(); await p2.waitForTimeout(300);
      const g2 = await p2.evaluate(() => { const q = x => document.querySelector('.tv-bonus ' + x).getBoundingClientRect(); return {bar: q('.tv-wbar').top, wheel: q('[data-wheel]').bottom, size: q('[data-wheel]').width, head: document.querySelector('.rn-head').getBoundingClientRect().bottom, foot: document.querySelector('.rn-bottom').getBoundingClientRect().top, sw: document.documentElement.scrollWidth}; });
      assert.ok(g2.bar >= g2.head && g2.wheel <= g2.foot && g2.sw <= 320, 'at 320x568 the display and the wheel show between the bars: ' + JSON.stringify(g2));
      const fitsMsg = () => p2.evaluate(() => { const w = document.querySelector('.tv-bonus [data-wword]'), t = w.querySelector('[data-wtext]'); return {text: t.textContent, over: t.getBoundingClientRect().width - w.getBoundingClientRect().width, op: getComputedStyle(w).opacity}; });
      const tap2 = async w => {
        const order = (await p2.$$eval('.tv-bonus [data-wl]', bs => bs.map(b => b.textContent))).join(''), used = new Set();
        for (const c of w) { const i = [...order].findIndex((x, k) => x === c && !used.has(k)); used.add(i); await p2.locator(`.tv-bonus [data-wl="${i}"]`).evaluate(el => el.click()); }
        await p2.locator('.tv-bonus [data-wsubmit]').evaluate(el => el.click()); await p2.waitForTimeout(250);
      };
      const msgs = [];
      for (const w of [base, extras.slice().sort((a, b) => b.length - a.length)[0], real || wrong[0], wrong[0]]) { await tap2(w); msgs.push(await fitsMsg()); await p2.waitForTimeout(1200); }
      assert.ok(msgs.every(m => m.over <= 0 && m.op === '1' && m.text), 'every message fits the display at 320: ' + JSON.stringify(msgs));
      assert.equal(msgs[0].text, `${base} +100`);
      // finished at 320: the whole crossword inside the card, the ×2 too
      const fin = p2.locator('.tv-bonus [data-finish]'); await fin.evaluate(el => el.click()); await fin.evaluate(el => el.click()); await p2.waitForTimeout(500);
      const gw = await p2.evaluate(() => { const c = document.querySelector('.tv-bonus').getBoundingClientRect(), xs = [...document.querySelectorAll('.tv-bonus .tv-xc, .tv-bonus .tv-x2')].map(e => e.getBoundingClientRect()); return {cols: +getComputedStyle(document.querySelector('.tv-bonus .tv-xw')).getPropertyValue('--xc'), left: Math.min(...xs.map(r => r.left)) - c.left, right: c.right - Math.max(...xs.map(r => r.right)), cell: Math.round(xs[0].width)}; });
      assert.ok(gw.left >= 0 && gw.right >= 0 && gw.cell >= 24, 'the finished crossword fits the card at 320: ' + JSON.stringify(gw));
      if (shots) await p2.screenshot({path: path.join(shots, 'wheel3-320-rm.png')});
      assert.deepEqual(e2, []);
      await ctx2.close();
      console.log(`PASS the crossword wheel on day ${WD} (${targets.join(', ')}): points, ×2, a word in place, extra words 0, every letter not the football word, three misses, reload, an older build's list, 320x568 finished`);
    }
    // 4. a game in progress survives a reload (Connections mid-way) and Test Play previews the fresh days
    {
      const {context, page, errors} = await open(browser, url, 64); // (a day with Team Connections)
      const D0 = await dayOf(page);
      if (D0.t.includes('connections')) {
        await go(page, 'connections');
        for (const n of D0.cn[2][1]) await page.locator(`.tv-connections [data-tile="${n}"]`).click();
        await page.locator('.tv-connections [data-submit]').click(); await page.waitForTimeout(300);
        await page.reload(); await ready(page); await go(page, 'connections');
        assert.equal(await page.locator('.tv-connections .tv-band').count(), 1, 'the found group stays found');
        assert.equal(await page.locator('.tv-connections .tv-tile').count(), 6);
      }
      const t = await page.evaluate(async () => { const d = await import('/js/core/daily.js'); d.setTest(true); return {fresh: d.isFresh(), test: d.TEST, bonus: d.SLUGS.includes('bonus')}; });
      assert.deepEqual(t, {fresh: true, test: true, bonus: true}, 'Test Play previews the fresh days');
      assert.deepEqual(errors, []);
      console.log('PASS mid-game reload and Test Play preview');
      await context.close();
    }
    console.log('PASS: fresh trivia, no repeats, every game and bonus kind playable with feedback');
  } catch (e) { console.error('FAIL:', e && e.stack || e); process.exitCode = 1; }
  finally { await browser.close(); server.close(); }
})();
