// Gridiron Rivals launch (Nov 10 2026): everyone plays, the preview's progress is reset. On Home (the console dashboard
// since Dec 2 2026) Daily Puzzles leads as the first tile and Rivals has its tile, which opens its page and the game (its NEW
// tag ran until December 1, 2026). Local server only; no live reads or writes. Optional --shots writes Home to
// output/rivals-launch-*.png.
//   CHROMIUM_PATH=/path/to/chrome node tools/dynasty/check-launch-reset.cjs [--shots]
const fs = require('node:fs'), path = require('node:path'), http = require('node:http'), assert = require('node:assert/strict');
const root = path.resolve(__dirname, '../..');
const shots = process.argv.includes('--shots');
const mime = {'.html':'text/html', '.js':'text/javascript', '.json':'application/json', '.css':'text/css', '.svg':'image/svg+xml', '.webp':'image/webp', '.png':'image/png', '.woff2':'font/woff2'};
const server = http.createServer((req, res) => {
  const file = path.resolve(root, '.' + new URL(req.url, 'http://localhost').pathname.replace(/^\/$/, '/index.html'));
  if (!file.startsWith(root + path.sep)) return res.writeHead(403).end();
  fs.readFile(file, (err, bytes) => {
    if (err) return res.writeHead(404).end();
    if (file.endsWith('index.html')) bytes = Buffer.from(bytes.toString().replace(/(<script id="firebase-config"[^>]*>)[\s\S]*?(<\/script>)/, '$1{}$2'));
    res.writeHead(200, {'Content-Type':mime[path.extname(file)] || 'application/octet-stream'}).end(bytes);
  });
});
const pw = require('playwright');
const PREVIEW = {v:1, rs:'gridiron-hub-v3', born:1762000000000, at:1762700000000, sp:4000, cr:900, o:{'I-recruit':2}, pk:{prem:7, std:3}, cl:{}, dk:[],
  kit:1, kit2:1, kit3:1, kit4:1, pp:55, dd:'2026-11-09', rec:{w:9, l:2, d:0}, tr:37, bt:{}, so:{g1:1, g2:1, g3:1}, sl:[], nm:'Preview Kings', lp:[], nw:[],
  tutorial:{v:1, result:'completed'}};
const SOLO = {id:'cpu-preview', opp:'g4', seed:'preview', v:7, decks:[[], []], log:[], at:1762700000000};

async function shelf(page, who) {
  await page.evaluate(async who => {
    const data = await import('/js/core/data.js');
    if (who.me) data.setMe(who.me); else { data.setMe(null); data.setGuest(who.guest); }
  }, who);
  await page.evaluate(() => sessionStorage.clear());
  await page.reload();
  await page.waitForFunction(() => window.__ggBooted);
  await page.locator('.dh [data-dh-game="dynasty"]').first().waitFor({state:'attached'});
  await page.waitForTimeout(1500); // (the dashboard settles)
  return page.evaluate(() => {
    const first = document.querySelector('.dh .dh-row .dh-cell'), tile = document.querySelector('.dh [data-dh-game="dynasty"]');
    return {hero: !!document.querySelector('.dh-hero'), front: first && first.dataset.key, top: document.querySelector('.screen.v-puzzles').scrollTop, label: tile.getAttribute('aria-label'),
      disabled: tile.disabled || tile.getAttribute('aria-disabled') === 'true', row: tile.closest('.dh-row').dataset.row};
  });
}

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${server.address().port}`;
  let browser;
  try {
    browser = await pw.chromium.launch(process.env.CHROMIUM_PATH ? {executablePath:process.env.CHROMIUM_PATH} : {});
    const context = await browser.newContext({viewport:{width:390, height:844}, deviceScaleFactor: shots ? 2 : 1, serviceWorkers:'block', reducedMotion:'reduce'});
    await context.route('https://**/*', r => r.abort()); // (nothing off-site: Home's Watch row asks YouTube for a link-only presser's thumbnail)
    await context.route('**/*', r => new URL(r.request().url()).origin === url ? r.continue() : r.abort());
    await context.addInitScript(({PREVIEW, SOLO}) => {
      if (!localStorage.getItem('gg-check-seeded')) {
        localStorage.setItem('gg-check-seeded', '1');
        localStorage.setItem('gg-me', 'evan');
        ['m_evan', 'm_jayton', 'u_ryan-stewart', 'u_ryan-younggreen'].forEach(k => {
          localStorage.setItem('gg-dy1-' + k, JSON.stringify({...PREVIEW, nm: 'Preview ' + k}));
          localStorage.setItem('gg-dys-' + k, JSON.stringify(SOLO));
        });
      }
      localStorage.setItem('gg-welcome', '1'); sessionStorage.setItem('gg-skip-title', '1');
      // (core/release.js keys: a member's id, 'user:<id>', 'guest:<name>', 'visitor'; unseen, the v3.0 sheet would open on a profile switch
      //  and push a history entry just as this check reloads)
      ['evan', 'jayton', 'mason', 'visitor', 'user%3Aryan-stewart', 'user%3Aryan-younggreen', 'guest%3APat'].forEach(k => localStorage.setItem('gg-release-3.0:' + k, '1'));
    }, {PREVIEW, SOLO});
    const page = await context.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(url + '/#/puzzles');
    await page.waitForFunction(() => window.__ggBooted);

    const reset = await page.evaluate(async ({PREVIEW, SOLO}) => {
      const data = await import('/js/core/data.js'), D = await import('/js/core/dynasty.js'), S = await import('/js/core/dynasty-solo.js');
      const daily = await import('/js/core/daily.js'), fire = await import('/js/core/fire.js');
      const out = [], ok = (v, msg) => { if (!v) throw Error(msg); out.push(msg); };
      ok(!fire.canWrite(), 'Live writes are disabled');
      await D.load();
      const profiles = [{me:'evan', key:'m_evan'}, {me:'jayton', key:'m_jayton'}, {guest:'Ryan Stewart', key:'u_ryan-stewart'}, {guest:'Ryan Younggreen', key:'u_ryan-younggreen'}];
      const docs = profiles.map(p => ({id:'phone-' + p.key, nick:p.key, total:0, dy1:{[p.key]: {...PREVIEW, at: Date.now() + 60000}}}));
      const puts = [];
      Object.assign(daily.LB, {ready:true, synced:true, off:false, uid:'phone-m_evan', raw:docs, all:docs, put:async (b, f) => { puts.push({b, f}); }});
      for (const p of profiles) {
        if (p.me) data.setMe(p.me); else { data.setMe(null); data.setGuest(p.guest); }
        daily.LB.uid = 'phone-' + p.key;
        const s = D.mine();
        ok(D.mayPlay() && s.tr === 0 && !Object.keys(s.so).length && s.rec.w === 0 && !s.tutorial && s.nm === '' && s.pk.start === 1 && s.sp === 0 && s.cr === 0,
          p.key + ': preview progress (cloud and phone) is not loaded; a fresh save with the Starter Pack');
        ok(D.tutorialDue(), p.key + ': the first-play tutorial runs again');
        ok(!S.current() && !S.get(), p.key + ': the preview’s Solo battle is not resumed');
        puts.length = 0; D.touch(); ok(await D.flush(), p.key + ': saves');
        const {b, f} = puts[0];
        ok(b.dy2 && b.dy2[p.key] && !('dy1' in b) && f.every(x => !x.startsWith('dy1')), p.key + ': writes only dy2, leaving the preview’s dy1 untouched');
        ok(localStorage.getItem('gg-dy1-' + p.key).includes('"tr":37') && localStorage.getItem('gg-dys-' + p.key) === JSON.stringify(SOLO), p.key + ': the phone’s preview copies stay archived');
        ok(JSON.parse(localStorage.getItem('gg-dy2-' + p.key)).tr === 0, p.key + ': the fresh save is kept locally under gg-dy2');
      }
      ok(!D.others(docs).length, 'Preview saves never show as opponents');
      const now = [{id:'x', nick:'x', dy2:{m_mason: D.fresh('m_mason')}}];
      data.setMe('evan');
      ok(D.others(now).some(o => o.key === 'm_mason'), 'A new player (Mason) shows to everyone');
      data.setMe('mason');
      ok(D.mayPlay() && D.mine().tr === 0 && D.tableOpen(), 'Mason (never in the preview) plays');
      data.setMe(null); data.setGuest('Pat');
      ok(D.mayPlay(), 'A named guest plays');
      data.setGuest(null);
      ok(!D.mayPlay(), 'A phone that hasn’t said who it is waits for a profile');
      data.setMe('evan');
      ok(!D.unlimited() && !D.unlimitedCoins(), 'Evan has no unlimited packs (removed for everyone, Nov 10 2026)');
      return out;
    }, {PREVIEW, SOLO});
    reset.forEach(r => console.log('PASS: ' + r));

    for (const who of [{me:'mason'}, {me:'evan'}, {guest:'Pat'}, {guest:'Ryan Stewart'}]) {
      const s = await shelf(page, who), name = who.me || who.guest;
      assert.equal(s.hero, false, name + ': no hero on Home (Dec 2 2026)');
      assert.equal(s.front, 'puzzles', name + ': Daily Puzzles leads Home, the first tile (Nov 11 2026; the dashboard and no hero, Dec 2 2026)');
      assert.equal(s.top, 0, name + ': Home opens at the top');
      assert.equal(s.disabled, false, name + ': its tile opens');
      assert.match(s.label, /^Gridiron Rivals/, name + ': accessible label');
      console.log(`PASS: ${name}: Daily Puzzles leads Home; Rivals has its tile (${s.row})`);
      if (shots) await page.screenshot({path: path.join(root, `output/rivals-launch-${String(name).replace(/\W+/g, '-').toLowerCase()}.png`)});
    }
    // its tile opens its page; Play there opens the game
    await page.locator('.dh [data-dh-game="dynasty"]').first().evaluate(el => el.scrollIntoView({block: 'center', inline: 'center'}));
    await page.locator('.dh [data-dh-game="dynasty"]').first().click();
    await page.locator('.dh-hub [data-dh-hplay]').click();
    await page.waitForFunction(() => location.hash === '#/puzzles/dynasty');
    await page.locator('.pk-start').waitFor();
    console.log('PASS: Ryan Stewart opens Rivals to its title screen');
    assert.deepEqual(errors, [], 'No browser exceptions');
    await context.close();
  } finally { if (browser) await browser.close(); await new Promise(r => server.close(r)); }
})().catch(e => { console.error(e); process.exitCode = 1; });
