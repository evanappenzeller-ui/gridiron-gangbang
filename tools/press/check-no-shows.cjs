// The Press Room's no-show slots (Dec 8 2026, Evan: "Update press room with empty slots for the no shows. I want them
// to know they failed"). A real browser on a local server (Firebase off): every week the core plans to look up
// (press.autoNoShowWeeks: the live season from its first presser to the week before the latest finished one) gets a
// faked Matchup of the Week loser (press.__dev.loser, a manager who really lost that week), one of them a week with a
// presser already; then on that loser's phone, another member's and a visitor's (phone and tablet): an empty slot for
// every faked week without a presser (seeded Corbin's week 7 kept), none for the week with a presser nor for the latest
// finished week (still the "hasn't faced the media yet" prompt), the archive's no-show count, the loser's own red card
// ("You skipped…", Post late opening the post sheet on that week) only on the loser's phone, the Media Room's slots too,
// every Press Room kit check passing, no page errors. Screenshots: ../output/press-no-shows-*.png.
// Run: node tools/press/check-no-shows.cjs
const fs = require('node:fs'), path = require('node:path'), http = require('node:http'), assert = require('node:assert/strict');
const root = path.resolve(__dirname, '../..');
const mime = {'.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.rules': 'text/plain'};
function server() {
  const s = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    let file;
    try { file = path.resolve(root, '.' + decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname)); } catch (_) { res.writeHead(400).end(); return; }
    if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
    fs.readFile(file, (err, bytes) => {
      if (err) { res.writeHead(404).end(); return; }
      if (file.endsWith('index.html')) bytes = Buffer.from(bytes.toString().replace(/(<script id="firebase-config"[^>]*>)[\s\S]*?(<\/script>)/, '$1{}$2'));
      res.writeHead(200, {'Content-Type': mime[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store'});
      res.end(bytes);
    });
  });
  return new Promise(resolve => s.listen(0, '127.0.0.1', () => resolve(s)));
}
const playwright = () => { try { return require('playwright'); } catch (_) { return require(path.join(process.env.USERPROFILE || '', '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')); } };
async function open(browser, url, me, viewport) {
  const context = await browser.newContext({viewport, deviceScaleFactor: 1, serviceWorkers: 'block', isMobile: viewport.width < 600, hasTouch: true});
  await context.route('**/*', r => { const u = new URL(r.request().url()); return u.origin === url || ['data:', 'blob:'].includes(u.protocol) ? r.continue() : r.abort(); });
  await context.addInitScript(me => {
    if (window.top !== window) return;
    if (me) localStorage.setItem('gg-me', me);
    localStorage.setItem('gg-welcome', '1');
    ['evan', 'mason', 'ben', 'visitor', 'corbin', 'jayton', 'dresden', 'john', 'jaymin', 'jackson', 'jacob', 'mitch'].forEach(k => localStorage.setItem('gg-release-3.0:' + k, '1'));
    sessionStorage.setItem('gg-skip-title', '1');
  }, me);
  const page = await context.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.stack || e.message));
  await page.goto(url + '/#/');
  await page.waitForFunction(() => window.__ggBooted, null, {timeout: 30000});
  return {context, page, errors};
}
// Fakes a loser for every planned week (the first loser of each week's games in the data) -> the plan.
const fake = page => page.evaluate(async () => {
  const press = await import('/js/core/press.js'), data = await import('/js/core/data.js');
  await press.loadSeed();
  const plan = press.autoNoShowWeeks();
  const have = new Set(press.peek().list.map(p => p.key));
  const out = [];
  const seeded = new Set(press.noShows(new Set()).filter(n => !n.auto).map(n => n.key));
  plan.weeks.forEach(w => {
    const key = `${plan.year}-w${w}`;
    if (seeded.has(key)) return; // the seed's own (Corbin's week 7) stands
    const g = data.GAMES.find(x => x.year === plan.year && x.week === w && !x.tie && x.lose);
    if (!g) return;
    const opp = g.a === g.lose ? g.b : g.a;
    press.__dev.loser(key, {who: g.lose, opp, key, voted: true});
    out.push({key, week: w, who: g.lose, posted: have.has(key)});
  });
  const L = press.latestWeek(), done = press.weekOver(plan.year, L.week) ? L.week : L.week - 1;
  const g = data.GAMES.find(x => x.year === plan.year && x.week === done && !x.tie && x.lose);
  const lastKey = `${plan.year}-w${done}`;
  if (g) press.__dev.loser(lastKey, {who: g.lose, opp: g.a === g.lose ? g.b : g.a, key: lastKey, voted: true});
  press.noShows(have); // start the lookup
  return {plan, faked: out, lastKey};
});
async function kit(page) {
  return page.evaluate(async () => {
    const {pressChecks} = await import('/js/core/checks-press.js'), out = [], list = [];
    await pressChecks((name, fn) => list.push({name, fn}));
    for (const {name, fn} of list) {
      try { const r = await fn(); out.push({name, pass: r === true || !!(r && r.pass), detail: (r && r.detail) || ''}); }
      catch (e) { out.push({name, pass: false, detail: String(e && e.stack || e)}); }
    }
    return out;
  });
}

(async () => {
  const srv = await server(), url = `http://127.0.0.1:${srv.address().port}`, out = path.resolve(root, '../output');
  fs.mkdirSync(out, {recursive: true});
  const {chromium} = playwright();
  let browser;
  for (const channel of ['chrome', undefined]) { try { browser = await chromium.launch({...(channel ? {channel} : {}), headless: true}); break; } catch (_) {} }
  let fails = 0;
  try {
    // Who to be: a loser of a faked week without a presser (found on a first phone).
    const probe = await open(browser, url, 'mason', {width: 390, height: 844});
    const F = await fake(probe.page);
    await probe.context.close();
    const open7 = F.faked.filter(f => !f.posted);
    assert.ok(open7.length >= 1, 'at least one planned week has no presser: ' + JSON.stringify(F));
    assert.ok(F.faked.some(f => f.posted), 'a planned week with a presser too: ' + JSON.stringify(F));
    const loser = open7[open7.length - 1].who;
    const other = ['mason', 'evan', 'ben', 'jayton'].find(m => !open7.some(f => f.who === m));
    console.log('plan', F.plan.year, F.plan.weeks.join(','), '· no presser:', open7.map(f => `w${f.week} ${f.who}`).join(', '), '· me:', loser, 'other:', other);
    const runs = [[loser, {width: 390, height: 844}], [other, {width: 390, height: 844}], ['', {width: 820, height: 1180}], [loser, {width: 320, height: 568}]];
    for (const [me, vp] of runs) {
      const who = me || 'visitor', {context, page, errors} = await open(browser, url, me, vp);
      await fake(page);
      await page.goto(url + '/#/press');
      const want = new Set(open7.map(f => 'noshow-' + f.key).concat(['noshow-2026-w7']));
      await page.waitForFunction(n => document.querySelectorAll('.v-press .pr-noshow').length >= n, want.size, {timeout: 15000});
      await page.waitForTimeout(400);
      const got = await page.evaluate(() => {
        const v = document.querySelector('.v-press');
        const rows = [...v.querySelectorAll('.pr-noshow')].map(r => ({key: r.dataset.key || r.getAttribute('data-key') || '', t: r.textContent.replace(/\s+/g, ' ').trim(), me: r.classList.contains('is-me'), label: r.getAttribute('aria-label') || ''}));
        const sh = v.querySelector('.pr-shame');
        const head = [...v.querySelectorAll('.group-h')].map(h => h.textContent);
        const r = sh && sh.getBoundingClientRect(), go = sh && sh.querySelector('.pr-shame-go').getBoundingClientRect();
        return {rows, shame: sh ? sh.textContent.replace(/\s+/g, ' ').trim() : '', fits: sh ? r.right <= innerWidth + .5 && go.right <= r.right + .5 && go.height >= 36 : null, head,
          wide: document.documentElement.scrollWidth > innerWidth + 1, miss: !!v.querySelector('.pr-miss')};
      });
      const keys = got.rows.map(r => r.key);
      try {
        open7.forEach(f => assert.ok(got.rows.some(r => r.t.includes(`Week ${f.week} `)), `${who}: no slot for week ${f.week}: ` + JSON.stringify(got.rows)));
        assert.ok(got.rows.some(r => r.t.includes('Week 7 ')), `${who}: Corbin's week 7`);
        F.faked.filter(f => f.posted).forEach(f => assert.ok(!got.rows.some(r => r.t.startsWith(`Week ${f.week} `) || r.t.includes(`Week ${f.week} ·`)), `${who}: week ${f.week} has a presser, no slot`));
        const lw = +F.lastKey.split('-w')[1];
        assert.ok(!got.rows.some(r => r.t.includes(`Week ${lw} ·`)), `${who}: the latest finished week (${lw}) is still the prompt, no slot`);
        assert.equal(got.rows.length, open7.length + 1, `${who}: slots ` + JSON.stringify(got.rows.map(r => r.t)));
        assert.ok(got.rows.every(r => /Ducked the media/.test(r.t) && /never faced the media/.test(r.label)), `${who}: the slot's words`);
        assert.ok(got.head.some(h => new RegExp(`${open7.length + 1}\\u00a0no\\u2011shows`).test(h)), `${who}: the count ` + JSON.stringify(got.head));
        const mineN = open7.filter(f => f.who === me).length;
        if (me === loser) {
          assert.ok(/You skipped/.test(got.shame) && /empty chair/.test(got.shame) && /Post Week \d+ late/.test(got.shame), `${who}: the shame card: ` + got.shame);
          assert.ok(got.fits, `${who}: the shame card fits`);
          assert.equal(got.rows.filter(r => r.me).length, mineN, `${who}: own slots marked`);
        } else assert.equal(got.shame, '', `${who}: no shame card for someone else`);
        assert.ok(!got.wide, `${who}: no sideways scroll`);
        await page.evaluate(() => { const t = document.querySelector('.v-press .pr-shame') || document.querySelector('.v-press .pr-noshow'); if (t) t.scrollIntoView({block: 'start'}); });
        await page.waitForTimeout(300);
        await page.screenshot({path: path.join(out, `press-no-shows-${who}-${vp.width}.png`)});
        if (me === loser && vp.width === 390) {
          await page.click('.pr-shame-go');
          await page.waitForSelector('.sheet, [role="dialog"]', {timeout: 5000});
          const wk = await page.evaluate(() => { const d = document.querySelector('[role="dialog"]'); const c = d && d.querySelector('[data-chips="shp-week"] [aria-pressed="true"]'); return {sel: c ? (c.dataset.value || c.textContent.trim()) : '', t: d ? d.textContent.slice(0, 200) : '', html: d ? (d.querySelector('[role="radiogroup"], .chips') || {outerHTML: ''}).outerHTML.slice(0, 300) : ''}; });
          const late = open7.filter(f => f.who === loser).sort((a, b) => b.week - a.week)[0];
          assert.ok(wk.sel === String(late.week), `${who}: Post late opens the sheet on week ${late.week}: ` + JSON.stringify(wk));
          await page.keyboard.press('Escape');
          await page.waitForTimeout(400);
        }
        // the Media Room shows the same empty chairs
        await page.goto(url + '/#/puzzles/media');
        await page.waitForFunction(n => document.querySelectorAll('.mr-card.is-noshow').length >= n, want.size, {timeout: 15000});
        const mr = await page.evaluate(() => [...document.querySelectorAll('.mr-card.is-noshow')].map(c => c.textContent.replace(/\s+/g, ' ')));
        assert.equal(mr.length, want.size, `${who}: Media Room slots ` + JSON.stringify(mr));
        const res = await kit(page), bad = res.filter(r => !r.pass);
        bad.forEach(r => console.log('  KIT FAIL', r.name, '\n   ', r.detail.slice(0, 300)));
        assert.equal(bad.length, 0, `${who}: kit checks`);
        assert.deepEqual(errors, [], `${who}: page errors`);
        console.log('ok', who, vp.width, '·', got.rows.length, 'slots', me === loser ? '· shame: ' + got.shame.slice(0, 80) : '');
      } catch (e) { fails++; console.log('FAIL', e.message); await page.screenshot({path: path.join(out, `press-no-shows-${who}-${vp.width}-fail.png`), fullPage: true}).catch(() => {}); }
      await context.close();
    }
  } finally { await browser.close(); srv.close(); }
  if (fails) { console.log(fails, 'failed'); process.exit(1); }
  console.log('all passed');
})().catch(e => { console.error(e); process.exit(1); });
