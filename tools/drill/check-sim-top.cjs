// The Two-Minute Drill's sim is watched from the top of the screen (Evan, Dec 28 2026: "the screen should stay at the top
// when showing the sim so the user doesn't have to scroll"). At each size a play is called and every frame of its sim is
// measured: the pane goes to the top and stays there, with the scoreboard, the whole field and Tap to skip in view, clear
// of the top bar and the tab bar (beside the pane on a wide screen). Then Replay from the breakdown, and a skip.
// Usage: node tools/drill/check-sim-top.cjs [--shots=<dir>]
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
const SETTLE = 1000; // ms the pane has to come up from the calls (it's there before the ball is snapped)

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const url = 'http://127.0.0.1:' + server.address().port, browser = await chromium.launch();
  const run = async ([w, h, menu, rm]) => {
    const name = `${w}x${h} ${menu}${rm ? ' reduced motion' : ''}`, touch = w < 1000;
    const c = await browser.newContext({viewport: {width: w, height: h}, isMobile: touch, hasTouch: touch, serviceWorkers: 'block', reducedMotion: rm ? 'reduce' : 'no-preference'});
    await c.route('**/*', r => (r.request().url().startsWith(url) ? r.continue() : r.abort()));
    await c.addInitScript(() => { localStorage.setItem('gg-welcome', '1'); localStorage.setItem('gg-me', 'evan'); });
    const page = await c.newPage(), errs = []; page.on('pageerror', e => errs.push(String(e)));
    await page.goto(url + '/#/puzzles/drill');
    await page.waitForSelector('.dr-pane [data-dr-field]');
    await page.waitForFunction(() => window.__ggBooted && !document.querySelector('.screen.is-animating'));
    await page.evaluate(() => {
      const box = s => { const e = document.querySelector(s); if (!e || !e.getClientRects().length) return null; const b = e.getBoundingClientRect(); return [b.top, b.bottom]; };
      window.__log = null;
      const frame = () => {
        const scr = document.querySelector('.screen.v-drill'), stage = document.querySelector('.dr-stage');
        if (window.__log && stage) {
          const tb = document.getElementById('tabbar').getBoundingClientRect(), sr = scr.getBoundingClientRect(), across = tb.right > sr.left + 1;
          window.__log.push({t: performance.now(), top: scr.scrollTop, live: stage.classList.contains('is-snap'), bug: box('.dr-hd-b'), field: box('[data-dr-field]'), skip: box('.dr-skipbar'),
            under: box('.screen.v-drill > .nav')[1], above: Math.min(sr.bottom, across ? tb.top : Infinity)});
        }
        requestAnimationFrame(frame);
      };
      frame();
    });
    const watch = async (what, tap, {skip = false} = {}) => {
      await page.evaluate(() => { window.__log = []; });
      const from = await page.evaluate(() => document.querySelector('.screen.v-drill').scrollTop);
      await tap();
      if (!rm) {
        await page.waitForSelector('.dr-stage.is-snap');
        if (shots) { await page.waitForTimeout(2600); await page.screenshot({path: path.join(shots, `sim-${w}x${h}-${what}.png`)}); }
        if (skip) { await page.waitForTimeout(1300); await page.click('[data-dr-skip]'); }
      }
      await page.waitForFunction(() => !document.querySelector('.dr-stage.is-snap') && document.querySelector('[data-dr-bd]'), null, {timeout: 30000});
      const log = await page.evaluate(() => { const l = window.__log; window.__log = null; return l; });
      if (rm) return `${what} from ${Math.round(from)}px`;
      const live = log.filter(f => f.live), t0 = live[0].t, seen = live.filter(f => f.t - t0 > SETTLE);
      assert.ok(seen.length > 5, `${name} ${what}: the sim was watched (${live.length} frames)`);
      for (const f of seen) {
        const at = `${name} ${what} at ${Math.round(f.t - t0)} ms: ${JSON.stringify(f)}`;
        assert.ok(f.top < 1, 'the pane stays at the top. ' + at);
        assert.ok(f.bug[0] >= f.under && f.field[0] >= f.bug[1], 'the scoreboard shows over the field. ' + at);
        assert.ok(f.skip && f.skip[1] <= f.above + 1, 'the field and Tap to skip are over the tab bar. ' + at);
      }
      const tall = Math.max(...seen.map(f => f.field[1] - f.field[0]));
      return `${what} from ${Math.round(from)}px, field ${Math.round(tall)}px`;
    };
    const out = [];
    await page.click(`[data-dr-menu="${menu}"]`);
    await page.waitForTimeout(rm ? 200 : 1700);
    out.push(await watch('play', () => page.locator('.dr-pane [data-dr-panel] [data-dr-go]').first().click()));
    await page.waitForTimeout(rm ? 200 : 1700);
    // The game back at the top with the next call, wherever it all fits.
    const rest = await page.evaluate(() => ({top: document.querySelector('.screen.v-drill').scrollTop, box: (document.querySelector('.dr-call-box') || document.querySelector('.dr-final')).getBoundingClientRect().bottom}));
    if (h >= 660) assert.ok(rest.top < 1, `${name}: the next call shows from the top (${JSON.stringify(rest)})`);
    // Replay sits in the breakdown, under the call: the pane comes back up for it.
    const rp = page.locator('[data-dr-replay]');
    if (await rp.count()) { await rp.scrollIntoViewIfNeeded(); out.push(await watch('replay', () => rp.click(), {skip: true})); }
    await page.waitForTimeout(rm ? 0 : 1700);
    assert.equal(await page.evaluate(() => document.querySelector('.dr-pane').style.minHeight), '', `${name}: the pane's held height is let go`);
    assert.deepEqual(errs, [], name);
    await c.close();
    console.log('PASS', name + ':', out.join(' · '));
  };
  try {
    // (four at a time: each watches a real sim)
    const sizes = [[430, 932, 'run'], [390, 844, 'pass'], [390, 664, 'pass'], [320, 568, 'pass'], [834, 1194, 'run'], [1194, 834, 'pass'], [1440, 900, 'run'], [390, 664, 'pass', true]];
    for (let i = 0; i < sizes.length; i += 4) await Promise.all(sizes.slice(i, i + 4).map(run));
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
