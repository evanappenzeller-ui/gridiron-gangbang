// Keepfall's Suggested upgrades (Dec 2 2026): core/realm.js suggestedUpgrades() and the section at the top of Build.
// Offline: a local server with Firebase off, no production requests or storage.
// Usage: node tools/realm/check-suggested.cjs [--shots=<dir>]
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const root = path.resolve(__dirname, '../..');
const SHOTS = (process.argv.find(a => a.startsWith('--shots=')) || '').slice(8);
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

let fails = 0;
const ok = async (name, fn) => { try { await fn(); console.log('PASS: ' + name); } catch (e) { fails++; console.log('FAIL: ' + name + '\n  ' + String(e && e.stack || e).split('\n').slice(0, 6).join('\n  ')); } };

(async () => {
  const srv = await server(), url = 'http://127.0.0.1:' + srv.address().port;
  const browser = await chromium.launch({args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']});
  try {
    for (const me of ['evan', 'mason']) {
      const context = await browser.newContext({viewport: {width: 390, height: 844}, serviceWorkers: 'block', reducedMotion: 'reduce'});
      await context.route('**/*', r => (r.request().url().startsWith(url) ? r.continue() : r.abort()));
      await context.addInitScript(me => {
        localStorage.setItem('gg-me', me); localStorage.setItem('gg-welcome', '1'); localStorage.setItem('gg-realm-seen', '1');
        localStorage.setItem('gg-keepfall-lore-seen', '3'); localStorage.setItem('gg-release-3.0:' + me, '1');
      }, me);
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', e => errors.push(String(e)));
      await page.goto(url + '/#/puzzles');
      await page.waitForFunction(() => document.querySelector('.screen'));

      // ------------------------------------------------------------------ the rule (pure)
      const pure = await page.evaluate(async () => {
        const F = await import('/js/core/realm.js');
        const T = 1796200000000;
        const put = (s, t, l, u = 0) => { const p = F.spotFor(s, t); const b = {i: s.nb++, t, l, x: p.x, y: p.y, u, c: T}; s.b.push(b); return b; };
        const base = (keep, r) => { const s = F.fresh(T); s.b = s.b.filter(b => b.t === 'keep' || b.t === 'hut'); s.b.find(b => b.t === 'keep').l = keep; s.r = r; s.q = []; return s; };
        const ids = (s, list) => list.map(x => `${x.t}:${x.to}:${x.state}`);
        const out = {};
        // a new realm with enough for the Castle: the Castle first, till raids open
        { const s = base(1, {gold: 2600, grain: 400}); put(s, 'mine', 1); put(s, 'farm', 1); put(s, 'treasury', 1); put(s, 'granary', 1);
          const before = JSON.stringify(s), list = F.suggestedUpgrades(s, T); out.fresh = {list, unchanged: JSON.stringify(s) === before, ids: ids(s, list)}; }
        // the Castle's next level costs more than the realm holds: the treasury, with the reason
        { const s = base(3, {gold: 9000, grain: 9000}); put(s, 'mine', 3); put(s, 'farm', 3); put(s, 'treasury', 1); put(s, 'granary', 1);
          out.cap = {cap: F.capOf(s), list: F.suggestedUpgrades(s, T, 8)}; }
        // nearly full Ale: the cellar comes with that reason; a short one says how much
        { const s = base(3, {gold: 100, grain: 12800}); put(s, 'mine', 2); put(s, 'farm', 2); put(s, 'treasury', 2); put(s, 'granary', 1);
          out.full = F.suggestedUpgrades(s, T, 8); }
        // the builder busy: nothing ready, the job itself never listed; done, they're ready
        { const s = base(3, {gold: 20000, grain: 20000}); const m = put(s, 'mine', 1, T + 60000); put(s, 'farm', 1); put(s, 'treasury', 2); put(s, 'granary', 2); put(s, 'cannon', 1);
          out.busy = {list: F.suggestedUpgrades(s, T, 8), job: m.i, later: F.suggestedUpgrades(s, T + 61000, 8).map(x => x.state)}; }
        // nothing that needs a higher Castle, is at its top or is a hut; one a kind (the lowest); at most max
        { const s = base(2, {gold: 5e6, grain: 5e6}); put(s, 'mine', 2); put(s, 'mine', 1); put(s, 'farm', 2); put(s, 'treasury', 2); put(s, 'granary', 2); put(s, 'cannon', 2); put(s, 'ballista', 1); put(s, 'barracks', 2); put(s, 'camp', 2); put(s, 'wall', 1);
          const list = F.suggestedUpgrades(s, T, 20);
          out.rules = {list, tops: Object.fromEntries(['mine', 'farm', 'treasury', 'granary', 'cannon', 'ballista', 'barracks', 'camp'].map(k => [k, F.topLevel(k, 2)])),
            four: F.suggestedUpgrades(s, T).length, none: F.suggestedUpgrades(s, T, 0).length,
            every: list.every(x => F.canUpgrade(s, x.id, T).ok === x.ok && x.to <= F.topLevel(x.t, 2))}; }
        // everything else at its top for this Castle: the Castle, saying so; a barracks whose next level opens a soldier
        { const s = base(3, {gold: 50000, grain: 50000}); for (const k of ['mine', 'farm', 'treasury', 'granary', 'cannon', 'camp']) put(s, k, F.topLevel(k, 3)); put(s, 'barracks', 1);
          out.topped = F.suggestedUpgrades(s, T, 8);
          s.b.find(b => b.t === 'barracks').l = F.topLevel('barracks', 3);
          out.allTop = F.suggestedUpgrades(s, T, 8);
          s.q = [['footman', 2]]; s.b.find(b => b.t === 'barracks').l = 1; out.training = F.suggestedUpgrades(s, T, 8).find(x => x.t === 'barracks'); }
        // the top Castle with everything at its top: nothing; garbage: nothing
        { const s = base(8, {gold: 1, grain: 1}); out.max = F.suggestedUpgrades(s, T).length; out.bad = [F.suggestedUpgrades(null).length, F.suggestedUpgrades({}).length]; }
        out.troops = F.TROOP_ORDER.map(t => [F.TROOPS[t].name, F.TROOPS[t].at]);
        return out;
      });
      await ok(`${me}: a new realm that can raise its Castle: the Castle first, ready, nothing changed`, async () => {
        assert.ok(pure.fresh.unchanged);
        const c = pure.fresh.list[0];
        assert.deepEqual([c.t, c.to, c.state, c.ok, c.cost, c.pay, c.short], ['keep', 2, 'ready', true, 2500, 'gold', 0]);
        assert.match(c.reason, /Raids open at Castle level 3/);
        assert.ok(pure.fresh.list.length <= 4);
      });
      await ok(`${me}: a Castle that costs more than the realm holds: the Treasury is suggested for it, the Castle says storage first`, async () => {
        const t = pure.cap.list.find(x => x.t === 'treasury'), c = pure.cap.list.find(x => x.t === 'keep');
        assert.ok(pure.cap.cap.gold < 40000, JSON.stringify(pure.cap.cap));
        assert.match(t.reason, /Castle level 4 costs more Gold than you can hold/);
        assert.equal(c.state, 'room'); assert.equal(c.short, 31000);
        assert.ok(pure.cap.list.indexOf(t) < pure.cap.list.indexOf(c));
      });
      await ok(`${me}: nearly full Ale: the Cellar with that reason; what it can't afford says how much more`, async () => {
        const g = pure.full.find(x => x.t === 'granary'), m = pure.full.find(x => x.t === 'mine');
        assert.match(g.reason, /Your Ale is nearly full/);
        assert.deepEqual([g.state, g.cost, g.short], ['save', 750, 650]);
        assert.equal(m.state, 'ready', 'the mine is paid in Ale');
        assert.equal(pure.full[0].state, 'ready', 'what can start now leads');
      });
      await ok(`${me}: the builder busy: nothing is ready, the job isn't listed; once it's done they are`, async () => {
        assert.ok(pure.busy.list.length && pure.busy.list.every(x => x.state !== 'ready' && !x.ok) && pure.busy.list[0].state === 'busy', JSON.stringify(pure.busy.list.map(x => x.state)));
        assert.ok(!pure.busy.list.some(x => x.id === pure.busy.job));
        assert.ok(pure.busy.later.includes('ready'));
      });
      await ok(`${me}: only what this Castle allows, one a kind (the lowest), at most four by default`, async () => {
        const L = pure.rules.list, kinds = L.map(x => x.t);
        assert.ok(pure.rules.every);
        assert.equal(new Set(kinds).size, kinds.length, 'one a kind: ' + kinds);
        assert.ok(!kinds.includes('hut'));
        for (const x of L) if (x.t !== 'keep') assert.ok(x.to <= pure.rules.tops[x.t] || x.t === 'wall', `${x.t} to ${x.to}`);
        assert.equal(L.find(x => x.t === 'mine').to, 2, 'the lower mine');
        assert.equal(pure.rules.four, 4); assert.equal(pure.rules.none, 0);
      });
      await ok(`${me}: a barracks about to open a soldier, the Castle once the rest is topped, training under way, a finished realm`, async () => {
        const next = pure.troops.find(([, at]) => at === 2);
        const b = pure.topped.find(x => x.t === 'barracks');
        if (next) assert.match(b.reason, /A new kind of soldier/);
        const k = pure.allTop.find(x => x.t === 'keep');
        assert.match(k.reason, /Everything else is as high as Castle level 3 allows/);
        assert.equal(pure.allTop[0].t, 'keep');
        assert.equal(pure.training.state, 'training');
        assert.equal(pure.max, 0); assert.deepEqual(pure.bad, [0, 0]);
      });

      // ------------------------------------------------------------------ the section in Build
      await page.evaluate(async () => {
        const F = await import('/js/core/realm.js'), app = await import('/js/app.js');
        const s = F.fresh(Date.now());
        s.b.find(b => b.t === 'keep').l = 3;
        s.r = {gold: 9000, grain: 2000}; s.xo = {gold: 0, grain: 0};
        for (const [t, l] of [['farm', 2], ['treasury', 1], ['granary', 2], ['cannon', 1], ['barracks', 1], ['camp', 1]]) if (!s.b.some(b => b.t === t)) {
          const p = F.spotFor(s, t); s.b.push({i: s.nb++, t, l, x: p.x, y: p.y, u: 0, c: Date.now()});
        }
        s.b.filter(b => b.t === 'mine').forEach(b => { b.l = 2; });
        F._set(s);
        await app.nav('/realm');
      });
      await page.waitForSelector('.rl-home canvas');
      await page.waitForFunction(() => !document.querySelector('.rl-home .rl-loading'));
      await page.waitForTimeout(700);
      const rowsOf = () => page.evaluate(() => [...document.querySelectorAll('.sheet [data-rl-suggest]')].map(r => ({
        id: +r.dataset.rlSuggest, cls: r.className, text: r.innerText.replace(/\s+/g, ' ').trim(), label: r.getAttribute('aria-label'),
        h: r.getBoundingClientRect().height, right: r.getBoundingClientRect().right, sw: r.scrollWidth, cw: r.clientWidth})));
      await ok(`${me}: Build opens with Suggested upgrades above the shop: up to four rows, each with its level, why, what it gives, cost and state`, async () => {
        await page.locator('[data-rl-shop]').click();
        await page.waitForSelector('.sheet [data-rl-suggest]');
        await page.waitForTimeout(450);
        const rows = await rowsOf();
        assert.ok(rows.length >= 1 && rows.length <= 4, 'rows ' + rows.length);
        const order = await page.evaluate(() => { const a = document.querySelector('.sheet .rl-sug'), b = document.querySelector('.sheet .rl-shop'); return !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING); });
        assert.ok(order, 'the section sits above the shop');
        assert.match(await page.locator('.sheet .rl-sh-h').first().innerText(), /SUGGESTED UPGRADES/i);
        for (const r of rows) {
          assert.match(r.text, /\d+ → \d+/, r.text);
          assert.match(r.label, /level \d+ to \d+\..+\. .+\. [\d,]+ (Gold|Ale)/, r.label);
          assert.ok(r.h >= 44 && r.sw <= r.cw + 1, `row fits: ${JSON.stringify(r)}`);
        }
        assert.ok(rows.some(r => /is-ready/.test(r.cls) && /Ready/.test(r.text)), 'something can start now: ' + rows.map(r => r.text).join(' | '));
        assert.ok(/is-ready/.test(rows[0].cls), 'what can start leads');
        if (SHOTS) { fs.mkdirSync(SHOTS, {recursive: true}); await page.screenshot({path: path.join(SHOTS, `suggested-${me}-390.png`)}); }
      });
      await ok(`${me}: a row goes to its building's card and spends nothing; Upgrade there starts it; the section then says the builder is busy`, async () => {
        const before = await page.evaluate(async () => JSON.stringify((await import('/js/core/realm.js')).mine().r));
        const rows = await rowsOf(), first = rows[0];
        await page.locator(`.sheet [data-rl-suggest="${first.id}"]`).click();
        await page.waitForSelector('[data-rl-card]');
        await page.waitForTimeout(500);
        assert.equal(await page.locator('.sheet [data-rl-suggest]').count(), 0, 'the sheet closed');
        const st = await page.evaluate(async id => { const F = await import('/js/core/realm.js'), s = F.mine(), b = s.b.find(x => x.i === id); return {r: JSON.stringify(s.r), name: F.KINDS[b.t].name, l: b.l, u: b.u}; }, first.id);
        assert.equal(st.r, before, 'nothing spent by the row');
        assert.match(await page.locator('[data-rl-sel]').innerText(), new RegExp(st.name));
        await page.locator('[data-rl-card] [data-rl-up]').click();
        await page.waitForTimeout(500);
        const after = await page.evaluate(async id => { const F = await import('/js/core/realm.js'), s = F.mine(), b = s.b.find(x => x.i === id); return {r: JSON.stringify(s.r), u: b.u, l: b.l}; }, first.id);
        assert.ok(after.r !== before && (after.u > Date.now() || after.l === st.l + 1), 'the card\'s Upgrade started it: ' + JSON.stringify(after));
        if (await page.locator('[data-rl-unsel]').count()) await page.locator('[data-rl-unsel]').click();
        await page.locator('[data-rl-shop]').click();
        await page.waitForSelector('.sheet .rl-sh-h');
        await page.waitForTimeout(450);
        const rows2 = await rowsOf();
        if (after.u > Date.now()) {
          assert.match(await page.locator('.sheet .rl-sh-h').first().innerText(), /builder is free in/i);
          assert.ok(rows2.every(r => !/is-ready/.test(r.cls)) && !rows2.some(r => r.id === first.id), rows2.map(r => r.text).join(' | '));
          assert.ok(rows2.some(r => /Builder busy/.test(r.text)));
        }
        if (SHOTS) await page.screenshot({path: path.join(SHOTS, `suggested-${me}-busy.png`)});
      });
      await ok(`${me}: at 320 px the rows fit the sheet; Enter on a focused row opens its card`, async () => {
        await page.setViewportSize({width: 320, height: 568});
        await page.waitForTimeout(350);
        const rows = await rowsOf();
        for (const r of rows) assert.ok(r.right <= 320 && r.sw <= r.cw + 1, JSON.stringify(r));
        const wide = await page.evaluate(() => { const b = document.querySelector('.sheet .sheet-body') || document.querySelector('.sheet'); return b.scrollWidth - b.clientWidth; });
        assert.ok(wide <= 1, 'no sideways scroll: ' + wide);
        if (SHOTS) await page.screenshot({path: path.join(SHOTS, `suggested-${me}-320.png`)});
        if (rows.length) {
          await page.locator(`.sheet [data-rl-suggest="${rows[0].id}"]`).focus();
          await page.keyboard.press('Enter');
          await page.waitForSelector('[data-rl-card]');
        }
      });
      await ok(`${me}: no browser exceptions`, async () => assert.deepEqual(errors, []));
      await context.close();
    }
  } finally { await browser.close(); srv.close(); }
  console.log(fails ? `check-suggested: ${fails} FAILED` : 'check-suggested: all passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
