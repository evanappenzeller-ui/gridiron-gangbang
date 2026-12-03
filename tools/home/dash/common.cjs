// Offline server + phones for the Home dashboard's browser checks (tools/home/check-dashboard.cjs runs them; set up as
// tools/blitz/check-blitz.cjs does: the Firebase config blanked, nothing off-site, the launch splash skipped).
const fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const root = path.resolve(__dirname, '../../..');
const mime = {'.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.webmanifest': 'application/manifest+json'};
// (screenshots: DASH_SHOTS=<dir>, as tools/home/check-dashboard.cjs --shots=<dir> sets, else a temp folder)
exports.SHOTS = process.env.DASH_SHOTS || path.join(require('node:os').tmpdir(), 'gg-dash-shots');
fs.mkdirSync(exports.SHOTS, {recursive: true});
exports.serve = () => new Promise(res => {
  const s = http.createServer((q, r) => {
    const u = new URL(q.url, 'http://x');
    let f;
    try { f = path.resolve(root, '.' + decodeURIComponent(u.pathname === '/' ? '/index.html' : u.pathname)); } catch (_) { r.writeHead(400).end(); return; }
    if (!f.startsWith(root + path.sep)) { r.writeHead(403).end(); return; }
    fs.readFile(f, (e, b) => {
      if (e) { r.writeHead(404).end(); return; }
      if (f.endsWith('index.html')) b = Buffer.from(b.toString().replace(/(<script id="firebase-config"[^>]*>)[\s\S]*?(<\/script>)/, '$1{}$2'));
      r.writeHead(200, {'Content-Type': mime[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store'});
      r.end(b);
    });
  });
  s.listen(0, '127.0.0.1', () => res({s, url: `http://127.0.0.1:${s.address().port}`}));
});
const real = e => !/ERR_FAILED|net::|Failed to load resource/.test(e);
exports.phone = async (b, me, {w = 390, h = 844, guest, user, touch = true, mobile, rm = false, init = null, skin = null, clock = null} = {}) => {
  const c = await b.newContext({viewport: {width: w, height: h}, deviceScaleFactor: 2, serviceWorkers: 'block', hasTouch: touch, isMobile: mobile == null ? (touch && w < 700) : mobile, reducedMotion: rm ? 'reduce' : 'no-preference'});
  await c.route('https://**/*', r => r.abort());
  await c.addInitScript(([me, guest, user, skin]) => {
    if (me) localStorage.setItem('gg-me', me);
    if (guest) localStorage.setItem('gg-guest', guest);
    if (user) localStorage.setItem('gg-user', user);
    localStorage.setItem('gg-welcome', '1');
    // (core/release.js: the v3.0 sheet has been seen, whoever this phone is: a member's id, 'user:<id>', 'guest:<name>', 'visitor';
    //  unseen, it opens over Home for a guest or an app user)
    ['evan', 'mason', 'jayton', 'visitor', me || 'visitor', 'user:ryan-stewart', 'user:ryan-dow', 'user:ryan-younggreen', ...(guest ? ['guest:' + guest] : []), ...(user ? ['user:' + user] : [])]
      .forEach(k => localStorage.setItem('gg-release-3.0:' + encodeURIComponent(k), '1'));
    sessionStorage.setItem('gg-skip-title', '1');
    if (skin) { localStorage.setItem('gg-skin-prime', '1'); localStorage.setItem('gg-skin', skin); }
  }, [me, guest, user, skin]);
  if (init) await c.addInitScript(init);
  if (clock) { await c.clock.install({time: clock}); await c.clock.resume(); }
  const p = await c.newPage(), errors = [];
  p.on('pageerror', e => errors.push('pageerror: ' + e.message + '\n' + (e.stack || '').split('\n').slice(0, 4).join('\n')));
  p.on('console', m => { if (m.type() === 'error' && real(m.text())) errors.push('console: ' + m.text()); });
  return {c, p, errors};
};
exports.boot = async (p, url, hash = '#/puzzles') => { await p.goto(url + '/' + hash); await p.waitForFunction(() => window.__ggBooted, null, {timeout: 30000}); };
exports.settle = async p => {
  await p.waitForSelector('.dh .dh-row', {timeout: 15000});
  await p.waitForFunction(async () => (await import('/js/views/games.js')).coresSettled(), null, {timeout: 20000}).catch(() => {});
  await p.waitForTimeout(900);
};
exports.dash = p => p.evaluate(async () => {
  const D = await import('/js/views/dashboard.js'), s = D.__dev.state();
  if (!s) return null;
  const rows = [...document.querySelectorAll('.dh .dh-row')].map(r => ({id: r.dataset.row, title: r.querySelector('h2').textContent, meta: r.querySelector('.dh-rm').textContent,
    cells: [...r.querySelectorAll('.dh-cell')].map(c => { const t = c.querySelector('.dh-tile'); if (!t) return {key: c.dataset.key, tip: c.textContent}; const n = c.querySelector('.dh-st'); return {key: c.dataset.key, nm: c.querySelector('.dh-nm, .dh-lv-nm').textContent, st: c._st != null ? c._st : (c.querySelector('.dh-lv-st') || {}).textContent || '', note: n ? n.textContent : '', noteShown: !!n && n.getBoundingClientRect().height > 0, label: t.getAttribute('aria-label'), tab: t.tabIndex, deco: [...c.querySelectorAll('.dh-art > i, .dh-sb-x > i')].map(i => i.className.replace('dh-', '') + (i.textContent ? ':' + i.textContent : '')).join(' '),
      // (a daily game finished today: today's scoreboard over its cover, Dec 3 2026: [rank, name, score, yours])
      board: c.querySelector('.dh-sb') ? {title: c.querySelector('.dh-sb-t').textContent, rows: [...c.querySelectorAll('.dh-sb-r')].map(r => [...r.children].map(x => x.textContent).concat(r.classList.contains('is-me')))} : null}; })}));
  const h = document.querySelector('.dh-hero');
  // (no hero since Dec 2 2026: hero is null)
  return {shape: s.plan.shape, pending: s.pending && s.pending.shape, settled: s.settled, hero: h && {id: h.dataset.dhHero, tier: h.dataset.tier, eyebrow: h.querySelector('.dh-eyebrow').textContent, name: h.querySelector('[data-dh-nm]').textContent,
    status: h.querySelector('[data-dh-st]').innerText, foot: h.querySelector('[data-dh-ft]').innerHTML.length, play: h.querySelector('.dh-play').textContent, aria: h.querySelector('.dh-play').getAttribute('aria-label'), more: h.querySelector('.dh-more').getAttribute('aria-label'), moreHidden: h.querySelector('.dh-more').hidden},
    rows, sigs: s.sigs, facts: s.facts, live: s.live, pins: s.rec && s.rec.pins,
    fin: s.plan.rows.flatMap(r => r.cells.filter(c => c.fin).map(c => c.key))}; // (the daily games finished today, in Daily games' order)
});
