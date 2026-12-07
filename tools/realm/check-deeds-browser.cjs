// Offline browser exercise of the integrated Keepfall Chronicle -> Deeds route.
// Use a local Chromium if Playwright's bundled version is unavailable:
// CHROMIUM=/usr/bin/chromium node tools/realm/check-deeds-browser.cjs
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const root = path.resolve(__dirname, '../..');
const mime = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary'};

async function run() {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const file = path.resolve(root, '.' + decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname));
    if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
    fs.readFile(file, (e, bytes) => {
      if (e) { res.writeHead(404).end(); return; }
      if (file.endsWith('index.html')) bytes = Buffer.from(bytes.toString().replace(/(<script id="firebase-config"[^>]*>)[\s\S]*?(<\/script>)/, '$1{}$2'));
      res.writeHead(200, {'Content-Type': mime[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store'}).end(bytes);
    });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  let browser;
  try {
    browser = await chromium.launch({executablePath: process.env.CHROMIUM || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']});
    for (const owner of [true, false]) {
      const profile = owner ? 'evan' : 'mason';
      const context = await browser.newContext({viewport: {width: 320, height: 568}, serviceWorkers: 'block', reducedMotion: 'reduce'});
      try {
        await context.route('**/*', r => r.request().url().startsWith(origin + '/') ? r.continue() : r.abort());
        await context.addInitScript(profile => {
          localStorage.setItem('gg-me', profile);
          localStorage.setItem('gg-welcome', '1');
          localStorage.setItem('gg-realm-seen', '1');
          localStorage.setItem('gg-keepfall-lore-seen', '3');
          localStorage.setItem('gg-release-3.0:' + profile, '1');
          sessionStorage.setItem('gg-skip-title', '1');
        }, profile);
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', e => errors.push(String(e)));
        await page.goto(origin + '/#/puzzles');
        await page.waitForFunction(() => document.querySelector('.screen'));
        await page.evaluate(async () => {
          const F = await import('/js/core/realm.js'), app = await import('/js/app.js');
          const s = F.fresh(Date.now()); s.rs = F.TEST_RESET;
          s.b.find(b => b.t === 'keep').l = 2;
          s.r = {gold: 111, grain: 222};
          s.xo = {gold: 0, grain: 0};
          F._set(s); F.touch();
          await app.nav('/realm');
        });
        const openChronicle = async () => {
          await page.waitForSelector('.rl-home canvas');
          await page.locator('[data-rl-log]').click();
          await page.locator('.sheet').filter({hasText: 'Your attacks'}).waitFor();
        };
        await openChronicle();
        if (!owner) {
          assert.equal(await page.locator('[data-rl-deeds]').count(), 0);
          console.log('PASS: non-owner keeps the existing Chronicle');
        } else {
          const openDeeds = async () => {
            await page.locator('[data-rl-deeds]').click();
            await page.getByRole('heading', {name: 'Weekly contracts', exact: false}).waitFor();
          };
          await openDeeds();
          const claim = page.getByRole('button', {name: 'Claim Seat of Power'});
          await claim.waitFor();
          const dimensions = await claim.evaluate(b => {
            const body = b.closest('.sheet-body') || b.closest('.sheet');
            const r = b.getBoundingClientRect();
            return {width: window.innerWidth, right: r.right, height: r.height, overflow: body.scrollWidth - body.clientWidth};
          });
          assert.ok(dimensions.right <= dimensions.width + 1 && dimensions.overflow <= 1 && dimensions.height >= 44, JSON.stringify(dimensions));
          await claim.click();
          await page.getByText('1 / 16', {exact: true}).waitFor();
          assert.equal(await claim.count(), 0);
          const state = await page.evaluate(async () => {
            const F = await import('/js/core/realm.js'), s = F.mine();
            return {deeds: s.deeds.a, r: s.r, castle: F.keepOf(s), attacks: s.rd.length, army: s.ar};
          });
          assert.deepEqual(state, {deeds: ['castle1'], r: {gold: 111, grain: 222}, castle: 2, attacks: 0, army: {}});
          await page.reload();
          await openChronicle();
          await openDeeds();
          await page.getByText('1 / 16', {exact: true}).waitFor();
          assert.equal(await claim.count(), 0);
          console.log('PASS: 320px owner entry, cosmetic-only claim and save after reload');
        }
        assert.deepEqual(errors, []);
      } finally { await context.close(); }
    }
  } finally {
    await browser?.close();
    server.close();
  }
}
run().catch(e => { console.error(e); process.exitCode = 1; });
