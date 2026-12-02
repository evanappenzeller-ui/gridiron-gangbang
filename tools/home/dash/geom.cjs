// The tile geometry against the spec's tables (§5, §2 "where things land"); no hero since Dec 2 2026: the first row
// sits under the date.
const {serve, phone, boot, settle} = require('./common.cjs');
(async () => {
  const {s, url} = await serve();
  const {chromium} = require('playwright');
  const b = await chromium.launch();
  const sizes = [[320, 568], [360, 640], [375, 667], [390, 844], [430, 932], [480, 900], [600, 900], [1280, 800]];
  try {
    for (const [w, h] of sizes) {
      const {c, p, errors} = await phone(b, 'mason', {w, h, touch: w < 700});
      await boot(p, url);
      await settle(p);
      const g = await p.evaluate(() => {
        const r = e => { const q = e.getBoundingClientRect(); return {x: +q.left.toFixed(1), y: +q.top.toFixed(1), w: +q.width.toFixed(1), h: +q.height.toFixed(1), b: +q.bottom.toFixed(1)}; };
        const q = s => document.querySelector(s);
        const app = r(document.getElementById('app'));
        const row = q('.dh-row'), cell = row.querySelector('.dh-cell'), cells = [...row.querySelectorAll('.dh-cell')], row2 = document.querySelectorAll('.dh-row')[1];
        return {frame: app.w, title: r(q('.lt')).b, hero: !!q('.dh-hero, .dh-amb'),
          rh: r(row.querySelector('.dh-rh')), art: r(cell.querySelector('.dh-art')), tile: r(cell.querySelector('.dh-tile')), gap: +(r(cells[1]).x - r(cells[0]).x - r(cells[0]).w).toFixed(1),
          rh2: row2 ? r(row2.querySelector('.dh-rh')).y : null, art2: row2 ? r(row2.querySelector('.dh-art, .dh-tip')).y : null, dock: r(q('.hm-apps')), dockIc: r(q('.hm-ic')).y, sw: document.querySelector('.screen.v-puzzles').scrollWidth, cw: document.querySelector('.screen.v-puzzles').clientWidth};
      });
      // the spec's tables (to a pixel): the tile's width and 3:4 art, no sideways page scroll, the dock inside the
      // frame; no hero, the first row's header a little under the date
      const tile = Math.max(108, Math.min(140, (g.frame - 16) / 2.6 - 12));
      const near = (a, b) => Math.abs(a - b) <= 1;
      const bad = [];
      if (g.hero) bad.push('a hero on Home');
      if (g.rh.y < g.title || g.rh.y - g.title > 40) bad.push(`the first row's header ${+(g.rh.y - g.title).toFixed(1)} px under the date`);
      if (!near(g.art.w, tile) || !near(g.art.h, tile * 4 / 3)) bad.push(`tile art ${g.art.w}x${g.art.h}, wanted ${tile}x${tile * 4 / 3}`);
      if (g.sw > g.frame + 1) bad.push(`the page scrolls sideways (${g.sw} in ${g.frame})`);
      if (g.dock.b > h + 1 || g.dock.y < 0) bad.push(`the dock is off the screen (${g.dock.y}-${g.dock.b} of ${h})`);
      if (errors.length) bad.push('errors: ' + errors.join('; '));
      console.log(`${bad.length ? 'FAIL' : 'ok  '} ${w}x${h}: the first row under the date (${+(g.rh.y - g.title).toFixed(1)} px), tiles and dock by the tables${bad.length ? '\n  ' + bad.join('\n  ') : ''}`);
      await c.close();
    }
  } finally { await b.close(); s.close(); }
})().catch(e => { console.error(e); process.exit(1); });
