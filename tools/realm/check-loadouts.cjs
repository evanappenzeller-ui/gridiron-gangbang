// Offline Quick Train checks: real owner Army UI and canonical training rules.
// Usage: node tools/realm/check-loadouts.cjs
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const root = path.resolve(__dirname, '../..');
const mime = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary'};

function server() {
  const s = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    const file = path.resolve(root, '.' + decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname));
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

(async () => {
  const srv = await server(), url = 'http://127.0.0.1:' + srv.address().port;
  let browser;
  try {
    browser = await chromium.launch({executablePath: process.env.KEEPFALL_CHROMIUM, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']});
    for (const me of ['evan', 'mason']) {
      const context = await browser.newContext({viewport: {width: 320, height: 660}, serviceWorkers: 'block', reducedMotion: 'reduce'});
      await context.route('**/*', r => (r.request().url().startsWith(url) ? r.continue() : r.abort()));
      await context.addInitScript(me => {
        localStorage.setItem('gg-me', me);
        localStorage.setItem('gg-welcome', '1'); localStorage.setItem('gg-realm-seen', '1');
        localStorage.setItem('gg-keepfall-lore-seen', '3'); localStorage.setItem('gg-release-3.0:' + me, '1');
        sessionStorage.setItem('gg-skip-title', '1');
      }, me);
      const page = await context.newPage(), errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.goto(url + '/#/puzzles');
      await page.waitForFunction(() => window.__ggBooted);
      const details = await page.evaluate(async () => {
        const F = await import('/js/core/realm.js'), app = await import('/js/app.js');
        const now = Date.now(), make = (grain = 3000) => {
          const s = F.fresh(now);
          s.b[0].l = 3; s.r.grain = grain; s.xo = {gold: 0, grain: 0};
          for (const [t, l] of [['barracks', 2], ['camp', 1]]) {
            const p = F.spotFor(s, t);
            s.b.push({i: s.nb++, t, l, x: p.x, y: p.y, u: 0});
          }
          return s;
        };
        const s = make(); s.ar = {footman: 2}; s.rs = F.TEST_RESET; s.exv = F.EX_V;
        F._set(s);
        await app.nav('/realm');
        return s.r.grain;
      });
      await page.locator('[data-rl-army]').click();
      if (me === 'mason') {
        await page.locator('[data-rl-armybody]').waitFor();
        assert.equal(await page.locator('[data-rl-presets]').count(), 0, 'Existing non-owner army remains unchanged');
      } else {
        const deck = page.locator('[data-rl-presets]');
        await deck.waitFor();
        assert.equal(await deck.getByRole('button', {name: /Edit Army/}).count(), 3);
        await deck.getByRole('button', {name: 'Edit Army 3'}).click();
        const footmen = deck.getByRole('spinbutton', {name: 'Footman'});
        await footmen.fill('7');
        await page.waitForTimeout(1200);
        assert.equal(await footmen.inputValue(), '7', 'ticks do not overwrite an edit');
        await deck.getByRole('button', {name: 'Use current army'}).click();
        assert.equal(await footmen.inputValue(), '2', 'current army copies from the ready army and queue');
        await footmen.fill('7');
        await deck.getByRole('button', {name: 'Save preset'}).click();
        await deck.getByRole('button', {name: 'Train Army 3'}).click();
        const realm = await page.evaluate(async () => {
          const F = await import('/js/core/realm.js'), s = F.mine();
          return {grain:s.r.grain, army:s.ar, queue:s.q};
        });
        assert.deepEqual(realm, {grain: details - 125, army:{footman:2}, queue:[['footman',5]]});
        assert(await deck.getByRole('button', {name: 'Train Army 3'}).isDisabled());
        const width = await deck.evaluate(el => ({scroll:el.scrollWidth, client:el.clientWidth}));
        assert(width.scroll <= width.client + 1, 'preset cards do not overflow at 320px');
        await page.reload({waitUntil:'domcontentloaded'});
        await page.waitForFunction(() => window.__ggBooted);
        await page.evaluate(async () => { await (await import('/js/app.js')).nav('/realm'); });
        await page.locator('[data-rl-army]').click();
        await deck.getByRole('button', {name: 'Edit Army 3'}).click();
        assert.equal(await footmen.inputValue(), '7', 'preset survives reload');
      }
      assert.deepEqual(errors, []);
      console.log('PASS: ' + me + ' 320px Army sheet');
      await context.close();
    }
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve => srv.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
