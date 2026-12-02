// The skins: Old School (the app's own pick), Day and the sharp-cornered one put on by hand, Retro; contrast of the tile text.
const assert = require('node:assert/strict'), path = require('node:path');
const {serve, phone, boot, settle, dash, SHOTS} = require('./common.cjs');
const lum = c => { const [r, g, b] = c.map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * r + .7152 * g + .0722 * b; };
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
const rgb = s => s.match(/[\d.]+/g).slice(0, 3).map(Number);
(async () => {
  const {s, url} = await serve();
  const {chromium} = require('playwright');
  const b = await chromium.launch();
  let fails = 0;
  try {
    for (const skin of ['prime', 'oldschool', 'day', 'future', 'retro']) {
      const {c, p, errors} = await phone(b, 'mason', {skin: skin === 'oldschool' ? 'oldschool' : null, init: () => {
        localStorage.setItem('gg-home:m_mason:v1', JSON.stringify({v: 1, pins: ['kick'], last: {keep: Date.now() - 3600e3}, n: {keep: 2}}));
        localStorage.setItem('gg-dy2-m_mason', JSON.stringify({at: Date.now() - 9000, dd: '2020-01-01', so: {g1: 1}}));
      }});
      await boot(p, url);
      // (only Prime Time and Old School are on offer; the others' tokens are still in css/themes.css: put on by hand)
      if (skin === 'day') await p.evaluate(() => { const r = document.documentElement; r.setAttribute('data-skin', 'day'); r.setAttribute('data-light', '1'); });
      if (skin === 'future') await p.evaluate(() => { const r = document.documentElement; r.setAttribute('data-skin', 'future'); r.setAttribute('data-radius', 'sharp'); });
      if (skin === 'retro') await p.evaluate(() => { const r = document.documentElement; r.removeAttribute('data-skin'); r.removeAttribute('data-font'); });
      await settle(p);
      const o = await p.evaluate(() => {
        const cs = e => getComputedStyle(e), q = s => document.querySelector(s);
        return {bg: cs(q('.screen.v-puzzles')).backgroundColor, nm: cs(q('.dh-nm')).color, st: cs(q('.dh-st')).color, hot: (q('.dh-st.is-hot') ? cs(q('.dh-st.is-hot')).color : ''), rh: cs(q('.dh-rh h2')).color, rm: cs(q('.dh-rm')).color,
          amb: cs(q('.dh-amb')).display, heroR: cs(q('.dh-hero')).borderRadius, artR: cs(q('.dh-art')).borderRadius, coverR: cs(q('.dh-hero-art img')).borderRadius, hFont: cs(q('.dh-hero-h')).fontFamily.split(',')[0], heroColor: cs(q('.dh-hero-h')).color,
          light: document.documentElement.hasAttribute('data-light'), eyedot: cs(q('.dh-eyedot')).backgroundColor};
      });
      const R = {nm: ratio(rgb(o.nm), rgb(o.bg)), st: ratio(rgb(o.st), rgb(o.bg)), hot: o.hot ? ratio(rgb(o.hot), rgb(o.bg)) : null, rm: ratio(rgb(o.rm), rgb(o.bg))};
      console.log(skin, JSON.stringify(o), '\n   contrast on the page:', JSON.stringify(Object.fromEntries(Object.entries(R).map(([k, v]) => [k, v && +v.toFixed(2)]))));
      try {
        assert.ok(R.nm >= 4.5 && R.st >= 4.5 && R.rm >= 4.5 && (!R.hot || R.hot >= 4.5), 'tile text at least 4.5:1');
        assert.equal(o.amb, o.light ? 'none' : 'block'); assert.equal(o.heroColor, 'rgb(255, 255, 255)');
        if (skin === 'future') assert.deepEqual([o.heroR, o.artR, o.coverR], ['4px', '3px', '2px']);
        if (skin === 'oldschool') assert.equal(o.hFont, 'Georgia'); else assert.equal(o.hFont, '"Barlow Condensed"');
        assert.deepEqual(errors, []);
        console.log('ok   ' + skin);
      } catch (e) { fails++; console.log('FAIL ' + skin + ' ' + e.message); }
      await p.screenshot({path: path.join(SHOTS, `skin-${skin}.png`)});
      await p.evaluate(() => { document.querySelector('.dh-row[data-row="pins"]').scrollIntoView({block: 'start'}); }); await p.waitForTimeout(300);
      await p.screenshot({path: path.join(SHOTS, `skin-${skin}-2.png`)});
      await c.close();
    }
  } finally { await b.close(); s.close(); }
  console.log(fails ? `${fails} FAILED` : 'skins: all passed');
})().catch(e => { console.error(e); process.exit(1); });
