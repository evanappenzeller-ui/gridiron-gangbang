// Harness for the game page's browser checks (js/views/dash-hub.js; tools/home/check-dashboard.cjs runs them): the
// offline setup tools/blitz/check-blitz.cjs uses.
const fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const {chromium} = require('playwright');
const root = require('node:path').resolve(__dirname, '../../..');
const OUT = process.env.DASH_SHOTS || require('node:path').join(require('node:os').tmpdir(), 'gg-dash-shots');
fs.mkdirSync(OUT, {recursive: true});
const mime = {'.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.mp4': 'video/mp4'};
exports.OUT = OUT;
exports.serve = () => new Promise(res => {
  const s = http.createServer((q, r) => {
    const u = new URL(q.url, 'http://x');
    let f;
    try { f = path.resolve(root, '.' + decodeURIComponent(u.pathname === '/' ? '/index.html' : u.pathname)); } catch (_) { r.writeHead(400).end(); return; }
    if (!f.startsWith(root + path.sep)) { r.writeHead(403).end(); return; }
    fs.readFile(f, (e, b) => {
      if (e) { r.writeHead(404).end(); return; }
      if (f.endsWith('index.html')) b = Buffer.from(b.toString().replace(/(<script id="firebase-config"[^>]*>)[\s\S]*?(<\/script>)/, '$1{}$2'));
      // STRIP=1: the old shelf's stylesheet without any rule that names a .gm- class (as stage 3 will leave it), and the
      // owner case sheets gone: the page must look the same without them.
      if (process.env.STRIP && f.endsWith('css/views/puzzles.css')) b = Buffer.from(exports.strip(b.toString()));
      r.writeHead(200, {'Content-Type': mime[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store'});
      r.end(b);
    });
  });
  s.listen(0, '127.0.0.1', () => res({s, url: `http://127.0.0.1:${s.address().port}`}));
});
const real = e => !/ERR_FAILED|net::|Failed to load resource/.test(e);
let browser = null;
exports.browser = async () => (browser = browser || await chromium.launch());
exports.done = async () => { if (browser) await browser.close(); };
// A phone: me (a member id, or null), a guest name, a skin, storage to seed (ls: {key: value}), reduced motion.
exports.phone = async (url, me, {w = 390, h = 844, guest, skin, ls = {}, rm = false, touch = true} = {}) => {
  const b = await exports.browser();
  const c = await b.newContext({viewport: {width: w, height: h}, deviceScaleFactor: 2, serviceWorkers: 'block', hasTouch: touch, isMobile: touch && w < 700 && h > w, reducedMotion: rm ? 'reduce' : 'no-preference'});
  await c.route('https://**/*', r => r.abort());
  await c.addInitScript(([me, guest, skin, ls]) => {
    sessionStorage.setItem('gg-skip-title', '1'); // (no launch splash, on a reload either)
    if (sessionStorage.getItem('seeded')) return; // (once a tab: a reload keeps what the page wrote)
    sessionStorage.setItem('seeded', '1');
    if (me) localStorage.setItem('gg-me', me);
    if (guest) localStorage.setItem('gg-guest', guest);
    localStorage.setItem('gg-welcome', '1'); localStorage.setItem('gg-release-3.0:' + (me || 'visitor'), '1');
    // (core/release.js's keys: a member's id, 'user:<id>', 'guest:<name>', 'visitor'; unseen, the v3.0 sheet opens over Home)
    ['evan', 'mason', 'jayton', 'visitor', 'user:ryan-stewart', 'user:ryan-dow', 'user:ryan-younggreen', ...(guest ? ['guest:' + guest] : [])]
      .forEach(k => localStorage.setItem('gg-release-3.0:' + encodeURIComponent(k), '1'));
    localStorage.setItem('gg-skin-prime', '1');
    if (skin) localStorage.setItem('gg-skin', skin);
    Object.entries(ls).forEach(([k, v]) => localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)));
    sessionStorage.setItem('gg-skip-title', '1');
  }, [me, guest, skin, ls]);
  const p = await c.newPage(), errors = [];
  p.on('pageerror', e => errors.push('pageerror: ' + e.message));
  p.on('console', m => { if (m.type() === 'error' && real(m.text())) errors.push('console: ' + m.text()); });
  return {c, p, errors};
};
exports.boot = async (p, url, hash = '#/puzzles') => {
  // (a second boot of the same page is a reload: a goto to the same address with a hash changes nothing)
  if (p.url().startsWith(url)) { await p.evaluate(h => { location.hash = h; }, hash); await p.reload(); } else await p.goto(url + '/' + hash);
  await p.waitForFunction(() => window.__ggBooted, null, {timeout: 30000});
  await p.evaluate(async () => { window.__lb = (await import('/js/core/daily.js')).LB; });
  await p.waitForFunction(() => window.__lb.off === true, null, {timeout: 15000, polling: 100});
  await p.waitForFunction(async () => (await import('/js/core/daily.js')).status === 'ready', null, {timeout: 20000});
};
// A stand-in board (Firebase is off): a doc a person with today's results in every game, mine among them (o.mine: which
// games my doc has), and one doc that's only in LB.all (a hidden duplicate: it must never show).
exports.standIn = (p, uid, o = {}) => p.evaluate(async ([uid, o]) => {
  const daily = await import('/js/core/daily.js'), B = await import('/js/core/blitz.js');
  const sv = await import('/js/core/seventeen.js'), dr = await import('/js/core/drill.js'), kk = await import('/js/core/kick.js'), rm = await import('/js/core/return.js');
  await sv.load(); await dr.load();
  const hex = w => Array.from(w).map(c => c.codePointAt(0).toString(16)).join('_');
  const t = Date.now() - 36e5, P = daily.PNUM, n17 = sv.todayNumber(), nd = dr.todayNumber(), nk = kk.todayNumber(), nr = rm.todayNumber(), nb = B.dayNumber();
  const rel = daily.relOf(P), base = daily.boardEntry();
  const b17 = sv.board(n17), all = sv.all(b17).list;
  const s17 = i => { const x = all[Math.min(all.length - 1, i)], s = sv.season(b17, x.pick); return {w: s.w, l: s.l, p: Math.round(s.ppg * 10) / 10, r: i + 1, k: x.pick.join(''), t}; };
  const who = (id, nick, extra, k) => ({id, nick, last: t, ...extra,
    days: {[P]: {...base, p: k.p, r: rel}, [P - 1]: {...base, p: k.p - 40, r: daily.relOf(P - 1)}}, total: 2 * k.p - 40, played: 2,
    s17: {[n17]: s17(k.sv), [n17 - 1]: {...s17(k.sv + 3), t: t - 864e5}},
    dr5: {[nd]: {r: k.dr[0] > k.dr[1] ? 'W' : k.dr[0] === k.dr[1] ? 'T' : 'L', u: k.dr[0], h: k.dr[1], p: 9, k: '', t}},
    kk1: {[nk]: {m: k.kk, l: 40 + k.kk, y: 300, k: 10, t}, [nk - 1]: {m: k.kk - 1, l: 44, y: 250, k: 10, t: t - 864e5}},
    rm2: {[nr]: {y: k.rm, l: Math.min(k.rm, 99), td: Math.floor(k.rm / 100), t}},
    bb1: {[k.key]: {[nb]: {y: k.bb, c: 41, t, ...(k.boost ? {b: k.boost, bt: t} : {})}, ...(nb > 1 ? {[nb - 1]: {y: k.bb + 700, c: 90, t: t - 864e5}} : {}), ...(k.lv ? {lv: {l: k.lv, t}} : {})}}});
  const mine = o.mine === false ? null : who(uid, o.nick || 'Mason', {}, {p: 540, sv: 40, dr: [24, 21], kk: 7, rm: 412, bb: 812, key: o.key || 'm_mason', lv: 3, boost: 3});
  if (mine && o.only) Object.keys(mine).forEach(f => { if (['days', 's17', 'dr5', 'kk1', 'rm2', 'bb1'].includes(f) && !o.only.includes(f)) delete mine[f]; });
  const raw = [
    who('doc-evan', 'Evan', {}, {p: 600, sv: 0, dr: [28, 3], kk: 9, rm: 12345, bb: 2431, key: 'm_evan', lv: 7}),
    who('doc-rs', 'Ryan S', {}, {p: 480, sv: 200, dr: [17, 21], kk: 5, rm: 250, bb: 450, key: 'u_ryan-stewart', boost: 1}),
    who('doc-zed', 'Zed', {g: true}, {p: 300, sv: 900, dr: [21, 21], kk: 3, rm: 90, bb: 300, key: 'g_' + hex('zed')}),
    who('doc-jay', 'Jayton', {}, {p: 560, sv: 12, dr: [31, 27], kk: 8, rm: 640, bb: 1500, key: 'm_jayton', lv: 4}),
    ...(mine ? [mine] : [])
  ];
  (o.drop || []).forEach(id => { const i = raw.findIndex(d => d.id === id); if (i >= 0) raw.splice(i, 1); });
  const hidden = who('doc-hidden', 'Corbin', {}, {p: 599, sv: 1, dr: [56, 0], kk: 10, rm: 99999, bb: 77777, key: 'm_corbin'});
  window.__posts = [];
  Object.assign(daily.LB, {ready: true, synced: true, off: false, err: null, uid});
  daily.LB.raw = daily.LB.players = raw;
  daily.LB.all = [...raw, hidden];
  daily.LB.merge = async body => {
    window.__posts.push(JSON.parse(JSON.stringify(body)));
    let m = daily.LB.raw.find(d => d.id === uid);
    if (!m) { m = {id: uid, nick: o.nick || 'Mason'}; daily.LB.raw.push(m); daily.LB.all.push(m); }
    const deep = (a, b) => { for (const k of Object.keys(b)) { if (b[k] && typeof b[k] === 'object') deep(a[k] = a[k] && typeof a[k] === 'object' ? a[k] : {}, b[k]); else a[k] = b[k]; } };
    deep(m, body);
    daily.__dev.emit('lb', {why: 'snapshot'});
  };
  daily.__dev.emit('lb', {why: 'snapshot'});
  return {P, n17, nd, nk, nr, nb};
}, [uid, o]);
// Opens a game's page the way the dashboard will: page() from dash-model's arrange over games.js's states, go() recorded.
exports.openHub = (p, id, {page = true, go = true, focus = null} = {}) => p.evaluate(async ([id, page, go, focus]) => {
  const H = await import('/js/views/dash-hub.js'), G = await import('/js/views/games.js'), M = await import('/js/views/dash-model.js');
  const home = await import('/js/core/home-record.js'), app = await import('/js/app.js'), B = await import('/js/views/board.js'), D = await import('/js/core/daily.js');
  window.__go = window.__go || [];
  window.__pageFacts = window.__pageFacts || {};
  const plan = () => {
    const states = {}; G.gamesFor().forEach(g => { states[g.id] = G.stateOf(g); });
    return M.arrange({games: G.gamesFor(), states, sigs: window.__pageSigs || {}, facts: window.__pageFacts, live: window.__pageLive || null, rec: home.read(), newDay: false, now: Date.now(), left: B.msToMidnight(), accent: G.ACCENT});
  };
  window.__plan = plan;
  const from = focus ? document.querySelector(focus) : null;
  if (from) from.focus();
  window.__hub = H.openHub(id, {ctx: {nav: app.nav, visible: true}, ...(page ? {page: () => plan().pages[id]} : {}), ...(go ? {go: (id, o) => { window.__go.push([id, o]); }} : {}), returnFocus: from});
  return !!window.__hub;
}, [id, page, go, focus]);
exports.shot = async (p, name) => { await p.screenshot({path: path.join(OUT, name + '.png')}); return path.join(OUT, name + '.png'); };
exports.sleep = ms => new Promise(r => setTimeout(r, ms));
// Everything played and saved on this phone for profile `key` (run once after the first boot, then reload): Daily
// Puzzles finished (500 of 600), 17-0 locked in, a Rivals save (ladder game 12, yesterday's free pack taken), a
// Keepfall realm (Castle 4, a mine being upgraded, a brewery's upgrade done), a Blitz record (level 7, best 2,431).
exports.finish = (p, key = 'm_mason') => p.evaluate(async key => {
  const D = await import('/js/core/daily.js'), sv = await import('/js/core/seventeen.js'), F = await import('/js/core/realm.js'), B = await import('/js/core/blitz.js');
  await sv.load();
  const now = Date.now();
  const day = D.DAY, right = day.c.map(c => c[2]);
  const json = D.__dev.scratch(day, {col: {a: right}, bonus: {kind: 'wheel', done: true, pts: 150, line: '5 of 8 words'}, stats: {done: true, a: [1, 1, 1, 0]}}, ds => JSON.stringify({...ds, v: 5, r: D.relOf(D.PNUM)}));
  localStorage.setItem('gg-v3-daily-' + D.PNUM, json);
  const n = sv.todayNumber(), b = sv.board(n), pick = sv.all(b).list[40].pick;
  sv.lockIn(n, pick, sv.season(b, pick));
  const so = {}; for (let i = 1; i <= 11; i++) so['g' + i] = 1;
  localStorage.setItem('gg-dy2-' + key, JSON.stringify({v: 2, rs: 'gridiron-hub-v3', born: now - 9e8, at: now - 5e6, so, dd: '2026-12-01'}));
  localStorage.setItem('gg-dynasty-seen', '1');
  const s = F.testRealm(null, now - 9e8);
  s.b.find(x => x.t === 'keep').l = 4;
  Object.assign(s.b.find(x => x.t === 'mine'), {l: 2, u: now + 130 * 60e3});
  Object.assign(s.b.find(x => x.t === 'farm'), {l: 1, u: now - 60e3});
  s.at = now - 4e6;
  localStorage.setItem('gg-v3-fr1-' + key, JSON.stringify(s)); localStorage.setItem('gg-realm-seen', '1');
  const nb = B.dayNumber();
  localStorage.setItem(B.storageKey(key), JSON.stringify({best: 2431, coins: 320, runs: 14, coinsBest: 88, days: {[nb]: {y: 812, c: 41, t: now - 36e5, r: 3, b: 3}}}));
  localStorage.setItem(B.chKey(key), JSON.stringify({v: 1, xp: 2900, lv: 7, n: 9, sw: 0, a: [null, null, null], last: ['', '', '']}));
  localStorage.setItem('gg-blitz-seen', '1');
  localStorage.removeItem('gg-home:' + key + ':v1'); // (Home's record is seeded again, from a phone that has played)
  return {pick: pick.join('')};
}, key);
// After finish() and a reload: my own rows for Daily Puzzles and 17-0 as this phone would post them, and raids posted
// on my realm by Evan (2 h ago) and Jayton (26 h ago) on their own docs; `hiddenRaid`: one more only in LB.all.
exports.myRows = (p, uid, key = 'm_mason') => p.evaluate(async ([uid, key]) => {
  const D = await import('/js/core/daily.js'), sv = await import('/js/core/seventeen.js'), F = await import('/js/core/realm.js');
  const now = Date.now(), n = sv.todayNumber(), b = sv.board(n), day = sv.dayState(n), mine = D.LB.raw.find(d => d.id === uid);
  mine.days[D.PNUM] = {...D.boardEntry(), r: D.relOf(D.PNUM)};
  mine.s17[n] = {w: day.played.w, l: day.played.l, p: Math.round(day.played.ppg * 10) / 10, r: sv.rankOf(b, day.pick).rank, k: day.pick.join(''), t: now - 3e6};
  const realm = (who, rd) => { const s = F.testRealm(null, now - 9e8); s.b.find(x => x.t === 'keep').l = 4; s.rd = rd; s.at = now - 1e6; return s; };
  const raid = (id, at, by, bw) => ({id, vs: 'p:' + key, nm: 'House Mason', at, st: 2, pc: 71, lt: [300, 200], ls: [300, 200], lb: {}, ath: 4, by, bw});
  D.LB.raw.find(d => d.id === 'doc-evan').fr3 = {m_evan: realm('evan', [raid('r1', now - 2 * 36e5, 'House Evan', 'Evan')])};
  D.LB.raw.find(d => d.id === 'doc-jay').fr3 = {m_jayton: realm('jayton', [raid('r2', now - 26 * 36e5, 'House Hull', 'Jayton')])};
  D.LB.all.find(d => d.id === 'doc-hidden').fr3 = {m_corbin: realm('corbin', [raid('r3', now - 36e5, 'House Corbin', 'Corbin')])};
  D.__dev.emit('lb', {why: 'snapshot'});
}, [uid, key]);

// A stylesheet with every rule whose selector names a .gm- class taken out (inside @media and @container too).
exports.strip = css => {
  css = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const out = [];
  let i = 0;
  const block = from => { let d = 0, j = from; for (; j < css.length; j++) { if (css[j] === '{') d++; else if (css[j] === '}' && --d === 0) return j; } return css.length - 1; };
  const walk = (text) => {
    let res = '', k = 0;
    while (k < text.length) {
      const o = text.indexOf('{', k);
      if (o < 0) { res += text.slice(k); break; }
      let d = 0, e = o;
      for (; e < text.length; e++) { if (text[e] === '{') d++; else if (text[e] === '}' && --d === 0) break; }
      const sel = text.slice(k, o), body = text.slice(o + 1, e);
      if (/^\s*@(media|container|supports)/.test(sel)) res += sel + '{' + walk(body) + '}';
      else if (/^\s*@/.test(sel)) res += sel + '{' + body + '}';
      else if (!/\.gm-/.test(sel)) res += sel + '{' + body + '}';
      k = e + 1;
    }
    return res;
  };
  return walk(css);
};
