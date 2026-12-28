// Daily trivia is daily (Evan, Dec 28 2026: "The trivia needs to be updated daily"): every calendar day has its own
// puzzles, the countdown runs to midnight, a phone left open past midnight offers the new day, and the streaks count.
// Usage: node tools/puzzles/check-daily-reset.cjs [--shots=<dir>]
const assert = require('assert'), http = require('http'), fs = require('fs'), path = require('path');
const {chromium} = require('playwright');
const root = path.resolve(__dirname, '../..');
const shots = (process.argv.find(a => a.startsWith('--shots=')) || '').slice(8);
const TYPE = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2'};
const server = http.createServer((q, a) => {
  let p = decodeURIComponent(q.url.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  fs.readFile(path.join(root, p), (e, b) => { a.writeHead(e ? 404 : 200, {'content-type': TYPE[path.extname(p)] || 'application/octet-stream'}); a.end(e ? '' : b); });
});
// Finished saves of Sun Dec 27 (day 91) and Mon Dec 28 (day 92).
const DONE = {
  91: {v: 5, r: 1, col: {a: ['x', 'x']}, jr: {g: [], done: true, won: false}, grid: {cells: [{ok: false}, {ok: false}], over: true}, stats: {done: true, r: [1, 1, 1, 1]}},
  92: {v: 5, r: 1, who: {g: [], clues: 1, done: true, won: true}, bonus: {kind: 'cross', done: true, pts: 200, line: 'Solved'}, connections: {done: true, found: [0, 1, 2]}}
};

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const url = 'http://127.0.0.1:' + server.address().port, browser = await chromium.launch();
  const open = async (when, {me = 'evan', saves = {}, w = 390, h = 844, hash = '#/puzzles/daily'} = {}) => {
    const c = await browser.newContext({viewport: {width: w, height: h}, isMobile: w < 1000, hasTouch: w < 1000, serviceWorkers: 'block', timezoneId: 'America/Denver'});
    await c.route('**/*', r => (r.request().url().startsWith(url) ? r.continue() : r.abort()));
    await c.addInitScript(([id, s]) => {
      localStorage.setItem('gg-welcome', '1'); localStorage.setItem('gg-me', id);
      for (const [n, v] of Object.entries(s)) localStorage.setItem('gg-v3-daily-' + n, JSON.stringify(v));
    }, [me, saves]);
    const page = await c.newPage(); page.errs = []; page.on('pageerror', e => page.errs.push(String(e)));
    await page.clock.install({time: new Date(when)});
    await page.goto(url + '/' + hash);
    return page;
  };
  const info = page => page.evaluate(async () => { const d = await import('/js/core/daily.js'); await d.ensure(); return {n: d.PNUM, ids: d.STEPS.map(s => s.id), key: JSON.stringify([d.DAY.c, d.DAY.w, d.DAY.j, d.DAY.g, d.DAY.hl, d.DAY.cn, d.DAY.nq, d.DAY.bx])}; });
  try {
    // Every day its own puzzles: over the weekly launch, a Monday, midweek and the new year.
    const days = await Promise.all([['2026-12-27', 91, 'Sunday, December 27'], ['2026-12-28', 92, 'Monday, December 28'], ['2026-12-29', 93, 'Tuesday, December 29'], ['2026-12-30', 94, 'Wednesday, December 30'], ['2027-01-01', 96, 'Friday, January 1'], ['2027-01-04', 99, 'Monday, January 4']].map(async ([d, n, label], i) => {
      const page = await open(d + 'T21:00:00-07:00', {me: ['evan', 'mason', 'none'][i % 3]});
      await page.waitForSelector('[data-trivia-play]');
      const x = await info(page), text = await page.locator('.fh-trivia').innerText();
      assert.equal(x.n, n, `${d} is puzzle day ${n}`);
      assert.ok(text.toLowerCase().includes(label.toLowerCase()), `${d} says its date: ${text}`);
      assert.ok(!/week/i.test(await page.locator('.screen.v-puzzles').innerText()), 'nothing on the page says week');
      assert.deepEqual(await page.locator('.c-board .seg-b, .c-board [role=tab], .c-board .seg button').allInnerTexts(), ['Today', 'Season', 'Streaks']);
      assert.deepEqual(page.errs, []);
      if (shots && n === 93) await page.screenshot({path: path.join(shots, 'trivia-tuesday.png')});
      await page.context().close();
      return x;
    }));
    assert.equal(new Set(days.map(d => d.key)).size, days.length, 'no two days share their puzzles');
    console.log('PASS each day its own trivia:', days.map(d => `${d.n} ${d.ids.join('/')}`).join(' · '));

    // Finished: the countdown runs to midnight, not to Monday; the results show the streak.
    let page = await open('2026-12-28T21:00:00-07:00', {saves: DONE});
    await page.waitForSelector('.fh-trivia .c-cd-v');
    const cd = await page.locator('.fh-trivia .c-cd-v').innerText();
    assert.ok(/^(3h( 0m)?|2h 59m)$/.test(cd.trim()), 'three hours to midnight: ' + cd);
    await page.click('[data-trivia-play]');
    await page.waitForSelector('.c-rstreak');
    assert.ok(await page.locator('.c-rstreak').isVisible(), 'the streak shows on the results');
    assert.ok(/2-day streak/.test(await page.locator('.c-rstreak').getAttribute('aria-label')), 'Dec 27 and 28 are a two-day streak');
    assert.ok(/daily, Dec 28: /.test(await page.locator('.c-share-prev').innerText()), 'the share text is the day’s');
    if (shots) { await page.waitForTimeout(2500); await page.screenshot({path: path.join(shots, 'trivia-results.png')}); }
    assert.deepEqual(page.errs, []);
    await page.context().close();
    console.log('PASS countdown to midnight, streak and share text');

    // Left open past midnight: the new day is offered, and loads.
    page = await open('2026-12-28T23:58:30-07:00', {saves: DONE});
    await page.waitForSelector('.fh-trivia .c-cd-v');
    await page.clock.fastForward('03:00');
    await page.waitForSelector('[data-trivia-new]');
    if (shots) await page.screenshot({path: path.join(shots, 'trivia-midnight.png')});
    await page.click('[data-trivia-new]');
    await page.waitForSelector('[data-trivia-play]');
    assert.equal((await info(page)).n, 93, 'Tuesday’s trivia after midnight');
    assert.equal(await page.locator('[data-trivia-play]').innerText(), 'Start trivia');
    assert.deepEqual(page.errs, []);
    await page.context().close();
    console.log('PASS a phone left open past midnight gets the new day');

    // More names it daily, with the other daily games.
    page = await open('2026-12-29T12:00:00-07:00', {hash: '#/more'});
    await page.waitForSelector('[data-game="daily"]');
    assert.deepEqual((await page.locator('[data-game="daily"] span').innerText()).split('\n').filter(Boolean), ['Daily trivia', 'Daily']);
    await page.context().close();
    console.log('PASS More lists Daily trivia');
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
