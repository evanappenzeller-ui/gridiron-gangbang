// A fresh day for five profiles at two sizes, and Mason at four more: no hero, the rows, no errors; screenshots.
const assert = require('node:assert/strict'), path = require('node:path');
const {serve, phone, boot, settle, dash, SHOTS} = require('./common.cjs');
const WHO = {mason: {me: 'mason'}, evan: {me: 'evan'}, guest: {me: 'none', guest: 'Pat'}, user: {me: 'none', guest: 'Ryan Stewart'}, visitor: {me: null}};
(async () => {
  const {s, url} = await serve();
  const {chromium} = require('playwright');
  const b = await chromium.launch();
  let fails = 0;
  const ok = async (name, fn) => { try { await fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + '\n  ' + String(e && e.stack || e).split('\n').slice(0, 6).join('\n  ')); } };
  try {
    const runs = [];
    for (const who of Object.keys(WHO)) for (const [w, h] of [[390, 844], [320, 568]]) runs.push({who, w, h});
    for (const [w, h, o] of [[375, 667], [430, 932], [844, 390, {turned: true}], [1280, 800, {touch: false}]]) runs.push({who: 'mason', w, h, ...(o || {})});
    for (const r of runs) {
      const W = WHO[r.who];
      const {c, p, errors} = await phone(b, W.me, {w: r.w, h: r.h, guest: W.guest, touch: r.touch !== false, mobile: r.turned ? true : undefined});
      await boot(p, url);
      await settle(p);
      const tag = `${r.who}-${r.w}x${r.h}`;
      const d = await dash(p);
      await ok(`${tag}: a fresh day`, async () => {
        assert.equal(d.hero, null, 'no suggested game at the top (Dec 2 2026)');
        assert.equal(await p.evaluate(() => !!document.querySelector('.dh-hero, .dh-amb, [data-dh-play]')), false);
        const ids = Object.fromEntries(d.rows.map(x => [x.id, x.cells.map(c => c.key)]));
        // (Dec 2 2026: Daily games, Blitz among them, then Play anytime: Rivals and Keepfall only)
        assert.deepEqual(ids.daily, ['puzzles', '17-0', 'drill', 'kick', 'return', 'blitz'], 'Daily Puzzles first');
        assert.deepEqual(ids.anytime, r.who === 'visitor' ? ['keep'] : ['dynasty', 'keep']);
        assert.deepEqual(ids.pins, ['tip']);
        assert.deepEqual(ids.watch, ['latest'], 'the Media Room: its own section, one card');
        // (Dec 2 2026: no words under a game's tile, nothing waiting on a fresh day)
        assert.ok(d.rows.every(x => x.cells.every(c => c.tip || c.key === 'latest' || (c.note === '' && !c.noteShown))), 'no words under the game tiles');
        assert.deepEqual(d.rows.map(x => x.id), ['daily', 'anytime', 'pins', 'watch']);
        const key = await p.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('gg-home:')));
        assert.deepEqual(key, [{mason: 'gg-home:m_mason:v1', evan: 'gg-home:m_evan:v1', guest: 'gg-home:g_70_61_74:v1', user: 'gg-home:u_ryan-stewart:v1', visitor: 'gg-home:visitor:v1'}[r.who]]);
        const lay = await p.evaluate(() => { const sc = document.querySelector('.screen.v-puzzles'); const dock = document.querySelector('.hm-apps').getBoundingClientRect(), app = document.getElementById('app').getBoundingClientRect();
          return {top: sc.scrollTop, home: document.documentElement.classList.contains('is-home'), dockIn: dock.top >= app.top - 1 && dock.bottom <= app.bottom + 1, rot: document.documentElement.classList.contains('is-rot'),
            imgs: [...document.querySelectorAll('.dh-row:first-of-type .dh-cell:nth-child(-n+4) img')].map(i => i.complete && i.naturalWidth > 0), nmLines: [...document.querySelectorAll('.dh-nm')].every(n => n.getBoundingClientRect().height < 18.5)}; });
        assert.equal(lay.top, 0); assert.equal(lay.home, true); assert.equal(lay.dockIn, true); assert.ok(lay.imgs.every(Boolean), 'row 1’s first four pictures load (eagerly)'); assert.equal(lay.nmLines, true);
        if (r.turned) assert.equal(lay.rot, true, 'turned');
        assert.deepEqual(errors, []);
      });
      await p.screenshot({path: path.join(SHOTS, `fresh-${tag}.png`)});
      if (r.who === 'mason' || r.w === 390) {
        await p.evaluate(() => { document.querySelector('.screen.v-puzzles').scrollTop = 99999; });
        await p.waitForTimeout(400);
        await p.screenshot({path: path.join(SHOTS, `fresh-${tag}-end.png`)});
      }
      await c.close();
    }
  } finally { await b.close(); s.close(); }
  console.log(fails ? `${fails} FAILED` : 'fresh: all passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
