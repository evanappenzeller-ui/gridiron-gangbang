// Service worker (spec 11). Bump CACHE on every deploy.
// Network-first (2.5 s timeout, then cache) for navigations, HTML, JSON, JS and CSS, so weekly data and new
// puzzles show up right away; cache-first for the font, icons, pictures and 3D models. Other apps share this origin, so only
// caches named gg-* or gridiron-* are ever deleted, and cross-origin requests (Firebase, the ESPN scoreboard and
// team logos, the Press Room's YouTube player and thumbnails) are never touched: live scores must never come from a
// cache here.
// A slow request falls back to whatever is cached under its path (from the previous worker too), so data whose
// format changes gets a new file name rather than new content under the old one (data/puzzles-v4.json: see
// js/core/daily.js).
const CACHE = 'gg-fantasy-hub-20261227-v61';
const SHELL = [
  "./",
  "css/base.css",
  "css/components.css",
  "css/finish.css",
  "css/league-first.css",
  "css/my-team.css",
  "css/arena.css",
  "css/explore.css",
  "css/slip.css",
  "css/scoreboard.css",
  "js/views/explore.js",
  "img/arena/wall-0.webp",
  "img/arena/wall-1.webp",
  "img/arena/wall-2.webp",
  "img/arena/wall-3.webp",
  "img/arena/wall-4.webp",
  "img/arena/wall-5.webp",
  "css/release.css",
  "css/themes.css",
  "css/tokens.css",
  "css/views/board.css",
  "css/views/college.css",
  "css/views/daily-challenges.css",
  "css/views/game.css",
  "css/views/grid.css",
  "css/views/hall.css",
  "css/views/journey.css",
  "css/views/lay.css",
  "css/views/live.css",
  "css/views/matchup.css",
  "css/views/media.css",
  "css/views/moves.css",
  "css/views/mystery.css",
  "css/views/pickem.css",
  "css/views/picker.css",
  "css/views/plays.css",
  "css/views/press.css",
  "css/views/profile.css",
  "css/views/puzzles.css",
  "css/views/results.css",
  "css/views/review.css",
  "css/views/rivals-live.css",
  "css/views/rivals.css",
  "css/views/run.css",
  "css/views/season.css",
  "css/views/silhouette.css",
  "css/views/standings.css",
  "css/views/trivia.css",
  "css/views/welcome.css",
  "css/views/wrap.css",
  "css/views/you.css",
  "fonts/barlow-condensed-800.woff2",
  "data/lay.json",
  "data/league.json",
  "data/media.json",
  "data/nfl-players.json",
  "data/pressers.json",
  "data/puzzles-v4.json",
  "data/trivia-v9.json",
  "icons/hub-192.png",
  "icons/hub-512.png",
  "index.html",
  "js/app.js",
  "js/core/arcade.js",
  "js/core/avatars.js",
  "js/core/daily.js",
  "js/core/data.js",
  "js/core/espn-game.js",
  "js/core/fantasy-live.js",
  "js/core/features.js",
  "js/core/fire.js",
  "js/core/gameday.js",
  "js/core/home-navigation.js",
  "js/core/lineup-advice.js",
  "js/core/team-updates.js",
  "js/core/lay.js",
  "js/core/laytrack.js",
  "js/core/lpick.js",
  "js/core/media.js",
  "js/core/motw.js",
  "js/core/nfl.js",
  "js/core/owner-motion.js",
  "js/core/plays.js",
  "js/core/press.js",
  "js/core/realm-active.js",
  "js/core/release.js",
  "js/core/score-release.js",
  "js/core/stats.js",
  "js/core/survivor.js",
  "js/core/trivia-week.js",
  "js/core/ui.js",
  "js/core/week.js",
  "js/views/board.js",
  "js/views/bonus.js",
  "js/views/college.js",
  "js/views/daily-challenges.js",
  "js/views/game.js",
  "js/views/grid.js",
  "js/views/guest.js",
  "js/views/hall-records.js",
  "js/views/hall-shame.js",
  "js/views/hall-trophies.js",
  "js/views/journey.js",
  "js/views/lay.js",
  "js/views/league-seasons.js",
  "js/views/league.js",
  "js/views/live-cfb.js",
  "js/views/live-league.js",
  "js/views/live.js",
  "js/views/lpick.js",
  "js/views/matchup.js",
  "js/views/media.js",
  "js/views/more.js",
  "js/views/moves.js",
  "js/views/my-team.js",
  "js/views/mystery.js",
  "js/views/number-trivia.js",
  "js/views/overview.js",
  "js/views/photo.js",
  "js/views/pickem.js",
  "js/views/picker.js",
  "js/views/plays.js",
  "js/views/press.js",
  "js/views/profile.js",
  "js/views/results.js",
  "js/views/review.js",
  "js/views/rivals.js",
  "js/views/run.js",
  "js/views/season.js",
  "js/views/sharecard.js",
  "js/views/silhouette.js",
  "js/views/standings.js",
  "js/views/survivor.js",
  "js/views/trivia.js",
  "js/views/weekly-trivia.js",
  "js/views/welcome.js",
  "js/views/wrap.js",
  "js/views/you.js",
  "manifest.webmanifest"
];
const TIMEOUT = 2500;

// The last version's caches (this app's only), newest last.
const ours = k => k.startsWith('gg-') || k.startsWith('gridiron-');
async function previous() {
  const names = (await caches.keys()).filter(k => k !== CACHE && ours(k));
  return Promise.all(names.reverse().map(k => caches.open(k)));
}
async function cachedIn(olds, req) {
  for (const c of olds) { const hit = await c.match(req, {ignoreVary: true}); if (hit) return hit; }
  return null;
}
// A file the last version has: asked for only if it changed (its ETag or date, a 304 when not), so an update fetches
// what's new instead of everything again. Without either, or on any doubt, it's fetched in full as before.
async function refresh(c, olds, req) {
  const prev = await cachedIn(olds, req);
  const tag = prev && prev.headers.get('ETag'), date = prev && prev.headers.get('Last-Modified');
  if (tag || date) {
    try {
      const res = await fetch(req.url, {cache: 'no-store', credentials: 'same-origin', headers: tag ? {'If-None-Match': tag} : {'If-Modified-Since': date}});
      if (res.status === 304) { await c.put(req, prev); return; }
      if (res.ok) { await c.put(req, res); return; }
    } catch (_) {}
  }
  await c.add(new Request(req.url, {cache: 'reload'}));
}

self.addEventListener('install', e => {
  // Each file is added on its own so one failure never blocks the install; network-first fills any gap.
  // Bound background downloads so an update does not flood the connection during navigation.
  // Artwork and models cached on demand by the last version come along too (checked the same way), rather than being
  // dropped with its cache and downloaded again the next time they're shown. So does the 3D engine (js/vendor), which
  // Keepfall and Return Man import on demand: dropped, a phone that went offline after an update couldn't draw Keepfall
  // in 3D till it was online again. It stays out of SHELL, so a player who never opens them never downloads it.
  e.waitUntil(caches.open(CACHE)
    .then(async c => {
      const olds = await previous();
      const shell = SHELL.map(u => new Request(u));
      const seen = new Set(shell.map(r => r.url));
      const extra = [];
      for (const o of olds) for (const r of await o.keys()) {
        const url = new URL(r.url);
        if (!seen.has(r.url) && (isCacheFirst(url) && !/\/(audio|models|img\/(games|rivals|dynasty|blitz|realm|return|kick|drill))\//.test(url.pathname))) { seen.add(r.url); extra.push(new Request(r.url)); }
      }
      const todo = shell.concat(extra);
      let next = 0;
      await Promise.all(Array.from({length: 6}, async () => {
        while (next < todo.length) await refresh(c, olds, todo[next++]).catch(() => {});
      }));
    })
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys
      .filter(k => k !== CACHE && ours(k))
      .map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// (jpg: Keepfall's land and building textures, models/realm/world-v1/textures, which its models load beside them)
const isRivalsMusic = url => /\/audio\/rivals\/[^/]+\.mp3$/.test(url.pathname);
const isCacheFirst = url => /\.(woff2|png|webp|jpe?g|ico|glb)$/.test(url.pathname) || isRivalsMusic(url);
const isVendor = url => url.origin === self.location.origin && url.pathname.includes('/js/vendor/');
const isNetworkFirst = (req, url) => req.mode === 'navigate' || url.pathname.endsWith('/') || /\.(html|json|js|css|webmanifest)$/.test(url.pathname);

function put(key, res) {
  if (!res || !res.ok || res.type === 'opaque') return;
  caches.open(CACHE).then(c => c.put(key, res)).catch(() => {});
}

async function networkFirst(req, url) {
  // Cache under the bare path (retry imports add ?retry=...).
  const key = url.search ? url.origin + url.pathname : req;
  // no-cache: always ask GitHub Pages (a cheap 304 when unchanged), never the browser's 10-minute HTTP cache, so a
  // new version shows on the next open instead of up to 10 minutes later.
  const net = fetch(req.url, {cache: 'no-cache', credentials: 'same-origin'}).then(res => { put(key, res.clone()); return res; });
  net.catch(() => {}); // a late network failure after a cache hit must not surface as an unhandled rejection
  const timer = new Promise(r => setTimeout(r, TIMEOUT, 'timeout'));
  let fallback = false;
  try {
    const first = await Promise.race([net, timer]);
    if (first !== 'timeout') return first;
    fallback = true;
  } catch (_) {
    fallback = true;
  }
  const hit = await caches.match(key, {ignoreSearch: true});
  if (hit) return hit;
  if (req.mode === 'navigate') {
    const shell = (await caches.match('index.html')) || (await caches.match('./'));
    if (shell) return shell;
  }
  if (fallback) {
    try { return await net; } catch (_) { return Response.error(); }
  }
  return Response.error();
}

async function cacheFirst(req) {
  const hit = await caches.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  put(req, res.clone());
  return res;
}

// Cache a full track only on first use. Media players (especially Safari) request byte ranges;
// a cached 200 must be sliced into a proper 206, never cache a partial response as the song.
async function musicFirst(req, event) {
  const url = new URL(req.url), key = url.origin + url.pathname;
  let res = await caches.match(key);
  if (!res) {
    res = await fetch(key, {credentials: 'same-origin'});
    if (res.status === 200) {
      const copy = res.clone();
      event.waitUntil(caches.open(CACHE).then(c => c.put(key, copy)).catch(() => {}));
    }
  }
  const range = req.headers.get('range');
  if (!range || res.status !== 200) return res;
  const bytes = await res.arrayBuffer(), size = bytes.byteLength;
  const parts = /^bytes=(\d*)-(\d*)$/.exec(range);
  let start = parts?.[1] ? Number(parts[1]) : 0, end = parts?.[2] ? Number(parts[2]) : size - 1;
  if (parts && !parts[1] && parts[2]) { start = Math.max(0, size - Number(parts[2])); end = size - 1; }
  if (!parts || (!parts[1] && !parts[2]) || !Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start >= size || start > end || (!parts[1] && Number(parts[2]) === 0))
    return new Response(null, {status: 416, headers: {'Content-Range': `bytes */${size}`}});
  end = Math.min(end, size - 1);
  return new Response(bytes.slice(start, end + 1), {status: 206, headers: {
    'Content-Type': 'audio/mpeg', 'Accept-Ranges': 'bytes',
    'Content-Length': String(end - start + 1), 'Content-Range': `bytes ${start}-${end}/${size}`
  }});
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (isRivalsMusic(url)) { e.respondWith(musicFirst(req, e)); return; }
  // v3 artwork is available to everyone and cached after its first use.
  if (isCacheFirst(url)) { e.respondWith(cacheFirst(req)); return; }
  if (isNetworkFirst(req, url)) e.respondWith(networkFirst(req, url));
});

