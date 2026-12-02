// Home's console dashboard: a game's page (Dec 2 2026, Evan: "Console dashboard (PlayStation 5, Xbox, Netflix)"), as a
// console's game hub or a streaming app's title page: the sheet a game's tile, the hero's cover or its second button
// opens (views/dashboard.js). Everyone's the same: nothing here asks who the phone is.
//   Its head: the game's tile on its blurred backdrop, its name and where it stands, in the hero's own words (the
//   dashboard's plan.pages[id], handed over through page(); worded here when there's none, so it never opens blank).
//   Play, the dashboard's one go(id, {from: 'hub'}) (the hero's labels and routes), and Pin: Favorites, kept by
//   core/home-record.js; a refused write changes nothing and says so. Pinned: "In Favorites · 2 of 4", Move earlier,
//   Move later.
//   Its body, by game: Daily Puzzles (today's puzzles, the Leaderboard, Share once it's done, the countdown, the way
//   to its own page); 17–0, the Two-Minute Drill, Kick It and Return Man (your result, the Leaderboard, the countdown);
//   Gridiron Rivals, Keepfall and Blitz Breakout (where you are in it, Blitz's Leaderboard, and About: the printed
//   back its case had).
// The Leaderboard is the one the cases' backs had up close (views/games.js, till Dec 2 2026; the Drill's league board
// is nowhere else): Today and the Season, the rows each game's core gives (daily.LB.raw / LB.players, the board as this
// phone may see it: THE RULE, CLAUDE.md, never LB.all), Ale on the ranked games' Today, and, once you've played 17–0,
// the teams behind its names and its best possible team (before, they'd give today's board away).
// What only a save can say (Rivals' ladder and free pack, Keepfall's Castle, upgrades and raids, Blitz's level and
// best) is read from the saves as they're stored, each parsed once per stored string, never through D.mine() or
// F.mine(): those create and migrate saves, and looking at a page must not start a game. The cores a page needs
// (realm.js, blitz-board.js, rivals-live.js, 17–0's) load when it opens, once.
// The sheet lives in #overlays, outside #app: css/views/dash-hub.css sizes it in px and %, never cqw.
// Exports: openHub(id, {ctx, page, go, returnFocus}) → {id, el, refresh(), close()} (null: a game with no page).
// Owner: PUZZLES.
import * as ui from '../core/ui.js';
import * as data from '../core/data.js';
import * as daily from '../core/daily.js';
import * as home from '../core/home-record.js';
import {profileKey, visitWho, TEST_RESET} from '../core/realm-active.js';
import {RANKED} from '../core/realm-pay.js';
import {GAMES, ACCENT, gameOpen, gamesFor, gamePath, stateOf, loadCores, rowHTML, SUB_TODAY, seasonRowsOf, boardNoteText} from './games.js';
import {stepIcon, msToMidnight, countdownHTML} from './board.js';
import {arrange, signal, until, ago} from './dash-model.js';

const esc = data.esc;
const nf = n => data.nf(Number(n) || 0);
const plural = (n, w) => `${nf(n)} ${w}${Number(n) === 1 ? '' : 's'}`;
const ready = () => daily.status === 'ready' && !!daily.DAY;
const newDay = () => { try { return ready() && !!daily.checkDay(); } catch (_) { return false; } };
const safe = (f, d) => { try { const v = f(); return v == null ? d : v; } catch (e) { console.error(e); return d; } };

// The pages that are as tall as what's in them (a short one: where you are, and About); the rest stand full height,
// their leaderboard scrolling inside.
const FIT = ['dynasty', 'keep'];
// About: the printed back a game's case had (Evan's art; Keepfall's three scenes, its captions and its line as the case
// set them). w, h: the picture's own size, so its room is kept while it loads and the sheet never jumps.
const ABOUT = {
  dynasty: {src: 'img/games/dynasty-back-v2.webp', w: 808, h: 1076,
    alt: 'Every pack, a new rivalry: three jersey cards bursting from a pack, and the Open, Collect and Compete panels'},
  keep: {src: 'img/games/keep-back-scenes-v2.webp', w: 800, h: 533, caps: ['BUILD', 'COMMAND', 'CONQUER'], line: 'Your realm. Your rule.',
    alt: 'A sunlit castle, an army under red banners, and a dragon above snowy ramparts'},
  blitz: {src: 'img/games/blitz-back-v1.webp', w: 808, h: 1202,
    alt: 'Run. Dodge. Blitz. Breakout! A jetpack runner flies over the stadium past three scenes of the game: the field, the city and the canyon'}
};
const COPIED = 'Results copied. Paste them in the league chat.';
const NO_SAVE = 'Couldn’t save your Favorites on this phone.';

// ============================================================================ What a page needs beyond the shell
// Each loaded once, when a page first wants it: name → {m: the module once it's in, p: its promise}.
const LOAD = {
  sv: () => import('../core/seventeen.js').then(m => m.load().then(() => m)),            // 17–0's best possible team
  teams: () => import('./seventeen.js'),                                                 // its team sheets
  F: () => import('../core/realm.js'),                                                   // Keepfall's upgrades and raids
  BB: () => Promise.all([import('../core/blitz-board.js'), import('../core/blitz.js'), import('../core/blitz-challenges.js')])
    .then(([BB, B, CH]) => ({BB, B, CH})),                                               // Blitz's board, record and titles
  L: () => import('../core/rivals-live.js'),                                             // who's in the app, live battles
  notice: () => import('./rivals-live-notice.js')                                        // a live challenge's Accept
};
const MODS = {};
function mod(name) {
  let x = MODS[name];
  if (!x) {
    x = MODS[name] = {m: null, p: null};
    x.p = LOAD[name]().then(m => { x.m = m; return m; });
    x.p.catch(e => { console.error(e); if (MODS[name] === x) delete MODS[name]; }); // (asked for again the next time it's wanted)
  }
  return x;
}

// ============================================================================ The saves, as they're stored
// A stored save parsed once per change of its string.
const RAW = new Map();
function stored(key) {
  const s = ui.lsGet(key), c = RAW.get(key);
  if (c && c.s === s) return c.v;
  let v = null;
  try { v = s ? JSON.parse(s) : null; } catch (_) { v = null; }
  RAW.set(key, {s, v});
  return v;
}
// This profile's own board docs, on the board as this phone may see it: a member's or an app user's phones, a guest's
// own phone alone (a guest's name is no proof of who they are: core/realm.js currentRemote).
function myDocs() {
  const raw = daily.LB.raw || [], uid = daily.LB.uid, key = profileKey();
  if (!key) return [];
  if (key.startsWith('g_')) return raw.filter(p => p && p.id === uid);
  const k = data.me() || (data.user() ? 'user:' + data.user().id : null);
  return raw.filter(p => p && (p.id === uid || (!!k && safe(() => daily.boardKey(p), '') === k)));
}
// The newer of this phone's copy and the board's copies of a save (field[key] on your own docs), this season's only.
function saveOf(local, field, ok) {
  const key = profileKey();
  if (!key) return null;
  const at = s => Number(s && s.at) || 0;
  let best = ok(stored(local + key));
  myDocs().forEach(p => { const s = ok(p[field] && p[field][key]); if (s && (!best || at(s) > at(best))) best = s; });
  return best;
}
const SEASON = TEST_RESET; // (core/dynasty.js SEASON_MARK is the same mark: 'gridiron-hub-v3')
const rivalsSave = () => saveOf('gg-dy2-', 'dy2', s => (s && typeof s === 'object' && s.rs === SEASON ? s : null));
const keepSave = () => saveOf('gg-v3-fr1-', 'fr3', s => (s && typeof s === 'object' && s.rs === TEST_RESET && Array.isArray(s.b) ? s : null));
// The next Solo ladder game: the first of g1..g30 not won; 31 once they all are (core/dynasty-solo.js ladderAt).
function ladderOf(s) {
  const so = s && s.so && typeof s.so === 'object' ? s.so : {};
  for (let n = 1; n <= 30; n++) if (!so['g' + n]) return n;
  return 31;
}
// A Keepfall save made whole (core/realm.js clean), once per save.
let KEPT = {raw: null, s: null};
const realmOf = (F, raw) => { if (KEPT.raw !== raw) KEPT = {raw, s: safe(() => F.clean(raw), null)}; return KEPT.s; };

// Warmed while nothing else is going on, so a page opens whole: the live module the shell already runs, and Keepfall's
// and Blitz's cores only for a profile that has played them (as Home's own signals ask for them).
ui.whenIdle(() => {
  try {
    mod('L');
    if (keepSave()) mod('F');
    if (ui.lsGet(`gg-blitz:${profileKey() || 'visitor'}:v1`) != null) mod('BB');
  } catch (e) { console.error(e); }
});

// ============================================================================ The page
let CUR = null; // (one page at a time)

/** Opens game id's page over Home. ctx: Home's (nav). page(): the dashboard's plan.pages[id] as it stands. go(id,
 *  {from: 'hub'}): the dashboard's way into a game (it closes this first). returnFocus: where focus goes back to (the
 *  tile, the hero's button). Returns {id, el, refresh(), close()}: refresh() after the dashboard's own, close() when the
 *  profile changes or Home hides; null when the game has no page (the Media Room) or isn't this phone's. */
export function openHub(id, o = {}) {
  const g = GAMES.find(x => x.id === id);
  if (!g || g.kind === 'watch' || !gameOpen(id)) return null;
  if (CUR && !CUR.dead) { if (CUR.id === id) return CUR.api; CUR.api.close(); }
  const st = {id, g, o, dead: false, mode: 'today', sheet: null, el: null, shown: new Map(), raf: 0, tick: 0, fitT: 0, h: 0, scrolled: false, upAt: performance.now(), stops: [], waits: new Set(), best: null, api: null};
  CUR = st;
  // (the board's been looked at: whoever's above you now is where "passed you" counts from)
  safe(() => home.resetPlace(id), null);

  // ---------------------------------------------------------------- what it needs, asked for once
  // A module this page wants: there, or null while it's on its way (the page is brought up to date when it's in).
  const use = name => {
    const x = mod(name);
    if (!x.m && !st.waits.has(name)) { st.waits.add(name); x.p.then(() => { st.waits.delete(name); soon(); }, () => { st.waits.delete(name); }); }
    return x.m;
  };

  // ---------------------------------------------------------------- facts
  const online = () => {
    const L = use('L');
    return L && safe(() => L.enabled(), false) ? safe(() => L.players(), []).filter(p => p.online).map(p => p.name) : [];
  };
  function rivalsFacts(now) {
    const s = rivalsSave(), L = id === 'dynasty' ? use('L') : null;
    let live = null;
    if (L) {
      const cur = safe(() => L.current(), null), inv = cur ? null : safe(() => L.incoming(), [])[0];
      live = cur ? {k: 'battle', id: cur.id, o: cur.o, name: safe(() => L.nameFor(cur.o), '')} : inv ? {k: 'challenge', id: inv.id, from: inv.from, name: inv.name} : null;
    }
    return {has: !!s, ladder: s ? ladderOf(s) : 0, pack: !!s && s.dd !== home.dayOf(now), live};
  }
  function keepFacts(now) {
    const raw = keepSave(), key = profileKey();
    if (!raw) return null;
    const F = use('F'), s = F ? realmOf(F, raw) : null;
    if (!s) { const h = raw.b.find(b => b && b.t === 'keep'); return {castle: Math.max(1, Number(h && h.l) || 1), ups: [], built: 0, raids: [], up: 0}; }
    const ups = s.b.filter(b => b.u > now).sort((a, b) => a.u - b.u).map(b => ({name: F.KINDS[b.t].name, to: b.l + 1, at: b.u}));
    const raids = safe(() => F.pendingOn(s, key, daily.LB.raw || []), []) // (the board as this phone may see it, never LB.all)
      .map(x => ({by: String(x.rec.bw || (safe(() => visitWho(x.from, null), null) || {}).name || x.rec.by || 'A raider'), at: Number(x.rec.at) || 0})).sort((a, b) => b.at - a.at);
    return {castle: F.keepOf(s), ups, built: s.b.filter(b => b.u > 0 && b.u <= now).length, raids, up: ups.length ? ups[0].at : 0};
  }
  function blitzFacts() {
    const M = use('BB');
    if (!M) return null;
    const rec = safe(() => M.B.load(), null), n = M.B.dayNumber();
    if (!rec) return null;
    const lv = rec.ch.lv, today = (rec.days[n] && rec.days[n].y) || 0;
    return {best: rec.best, runs: rec.runs, lv, title: safe(() => M.CH.titleOf(lv), ''), today, place: today ? safe(() => M.BB.myPlace(n), null) : null};
  }
  const factsOf = now => (id === 'dynasty' ? rivalsFacts(now) : id === 'keep' ? keepFacts(now) : id === 'blitz' ? blitzFacts() : null);

  // ---------------------------------------------------------------- its words
  // The dashboard's page for this game, or one worded here from the game's state and what the saves say.
  function wording(s, f, now) {
    const p = safe(() => (typeof o.page === 'function' ? o.page() : null), null);
    if (p && p.id === id && p.play && Array.isArray(p.status)) return p;
    const sigs = {}, facts = {};
    if (id === 'dynasty' && f) { facts.dynasty = {ladder: f.ladder}; if (f.pack) sigs.dynasty = signal('pack'); }
    if (id === 'keep' && f) {
      facts.keep = {castle: f.castle, up: f.up};
      if (f.raids.length) sigs.keep = signal('raid', {n: f.raids.length, by: f.raids[0].by, at: f.raids[0].at});
      else if (f.built) sigs.keep = signal('upgrade');
    }
    if (id === 'blitz' && f) facts.blitz = {best: f.best, lv: f.runs ? f.lv : 0, title: f.runs ? f.title : '', today: f.today, place: f.place};
    const plan = arrange({games: gamesFor(), states: {[id]: s}, sigs, facts, live: f && f.live, rec: safe(() => home.read(now), {}), newDay: newDay(), now, left: msToMidnight(), accent: ACCENT});
    return plan.pages[id] || {id, name: g.name, status: [], foot: {bar: null, marks: []}, play: {label: 'Play', aria: `Play ${g.name}`, disabled: false, to: {kind: 'play', id}}, art: g.tile, bg: g.bg, gc: ACCENT[id]};
  }
  const lineHTML = l => (Array.isArray(l.parts) && l.parts.length ? l.parts : [{t: l.text}])
    .map(x => (x.cd ? `<span class="dh-hub-cd${x.soon ? ' is-soon' : ''}">${esc(x.t)}</span>` : esc(x.t))).join('');
  // The chips a tile would wear, by the page's name: a daily game's state or result; what's waiting in one that goes on.
  function chipsOf(p, s, f) {
    if (g.kind === 'daily') return s.kind === 'started' ? [{text: 'IN PROGRESS', tone: 'neutral'}] : s.kind === 'done' && s.chip ? [{text: s.chip, tone: 'neutral', gold: !!s.gold}] : [];
    if (id === 'dynasty') return f && f.pack && !((p.foot && p.foot.marks) || []).includes('LIVE') ? [{text: 'FREE PACK', tone: 'neutral'}] : []; // (a live battle says LIVE alone)
    if (id === 'keep') return f && f.raids.length ? [{text: 'RAIDED', tone: 'wait'}] : f && f.built ? [{text: 'BUILT', tone: 'neutral'}] : [];
    return [];
  }
  function txtHTML(p, s, f) {
    // (the hero says NEW in its eyebrow and so leaves it off its marks; a page has no eyebrow, so it's a mark here)
    const said = (p.foot && p.foot.marks) || [], all = /(^|· )NEW$/.test(p.eyebrow || '') && !said.includes('NEW') ? ['NEW', ...said] : said;
    const marks = all.map(m => `<i class="dh-hub-mark is-${esc(String(m).toLowerCase())}">${esc(m)}</i>`);
    const chips = chipsOf(p, s, f).map(c => `<i class="dh-hub-chip is-${c.tone}${c.gold ? ' is-gold' : ''}">${esc(c.text)}</i>`);
    return `<h2 class="dh-hub-h">${esc(p.name || g.name)}</h2>`
      + (p.status || []).map(l => `<p class="dh-hub-s">${lineHTML(l)}</p>`).join('')
      + (marks.length || chips.length ? `<p class="dh-hub-tags">${marks.join('')}${chips.join('')}</p>` : '');
  }

  // ---------------------------------------------------------------- Favorites
  const favs = () => { const open = gamesFor().map(x => x.id); return safe(() => home.read().pins, []).filter(x => open.includes(x)); };
  function favHTML() {
    const pins = favs(), i = pins.indexOf(id);
    if (i < 0) return '';
    const mv = (by, word) => `<button type="button" class="dh-hub-mv" data-dh-hmove="${by}" data-dh-hkey="mv${by}" aria-label="${esc(`Move ${g.name} ${word} in Favorites`)}">Move ${word}</button>`;
    return `<p class="dh-hub-fav-t">In Favorites · ${i + 1} of ${pins.length}</p>${i > 0 ? mv(-1, 'earlier') : ''}${i < pins.length - 1 ? mv(1, 'later') : ''}`;
  }
  const pinLabel = on => (on ? `${g.name} is in Favorites: unpin` : `Pin ${g.name} to Favorites`);

  // ---------------------------------------------------------------- the Leaderboard
  // Today's rows or the Season's for this game, and the board's state: each core's own rows (LB.raw / LB.players).
  function rowsFor(s, mode) {
    if (id === 'blitz') {
      const M = use('BB');
      if (!M) return {board: 'loading', rows: []};
      const boost = b => [b & M.B.BOOST.head ? 'Head Start' : '', b & M.B.BOOST.wind ? 'Second Wind' : ''].filter(Boolean).join(' and ');
      const lv = r => (r.lv >= 2 ? `Lv ${r.lv} · ` : '');
      return {board: safe(() => M.BB.boardState(), 'loading'), rows: mode === 'season'
        ? safe(() => M.BB.seasonRows(), []).map(r => ({...r, val: `${nf(r.y)} yds`, sub: `${lv(r)}${plural(r.played, 'day')} played`}))
        // (a boosted run is tagged here as on the game's own board: Evan, Dec 2 2026, "Tag boosted runs on the leaderboard")
        : safe(() => M.BB.boardRows(), []).map(r => ({...r, val: `${nf(r.y)} yds`, sub: `${lv(r)}${plural(r.c, 'coin')}${r.b ? ` · Boosted: ${boost(r.b)}` : ''}`}))};
    }
    const board = s.board || (s.kind === 'error' ? 'wait' : 'loading');
    if (mode === 'season') return {board, rows: safe(() => seasonRowsOf(id), [])};
    // (Kick It's and Return Man's numbers say what they are, as their Season's do: "7 made", "412 yds")
    const val = r => (id === 'kick' ? `${nf(r.m)} made` : id === 'return' ? `${nf(r.y)} yds` : r.val);
    return {board, rows: (s.rows || []).map(r => ({...r, val: val(r), sub: safe(() => SUB_TODAY[id](r), '')}))};
  }
  // Under 17–0's Today, the board's best possible team (Evan's ask, Oct 2026; only once you've played, so it gives
  // nothing away): its five players and its season; a tap shows it whole. Worked out once a board.
  function bestHTML() {
    const sv = use('sv');
    if (!sv) return '';
    const n = safe(() => sv.todayNumber(), 0);
    if (st.best && st.best.n === n) return st.best.html;
    let html = '';
    try {
      const b = sv.board(n), top = sv.best(b), s = sv.season(b, top.pick);
      const last = nm => { const i = String(nm).indexOf(' '); return i < 0 ? String(nm) : String(nm).slice(i + 1); };
      const names = top.pick.map((r, c) => last(sv.card(b, c, r).n)).join(' · ');
      const sub = `${s.ppg.toFixed(1)} points a game · $${sv.cost(b, top.pick)} team`;
      html = `<p class="dh-hub-me dh-hub-bh">Best possible team</p>`
        + `<button type="button" class="gm-r is-tap dh-hub-best" data-gm-best aria-label="${esc(`The best possible team: ${names}. ${sv.rec(s)}, ${sub}. Show it.`)}">`
        + `<span class="gm-r-rk" aria-hidden="true">${ui.icon('trophy')}</span>`
        + `<span class="gm-r-nm" aria-hidden="true"><span class="gm-r-t">${esc(names)}</span><span class="gm-r-s">${esc(sub)}</span></span>`
        + `<span class="gm-r-v${s.w === 17 ? ' is-gold' : ''}" aria-hidden="true">${esc(sv.rec(s))}</span></button>`;
    } catch (e) { console.error(e); }
    st.best = {n, html};
    return html;
  }
  function boardHTML(s) {
    const mode = st.mode, {board, rows} = rowsFor(s, mode), note = boardNoteText(board, rows, mode === 'season');
    const me = rows.find(r => r.me);
    // (17–0's teams, a tap on a name, and its best team only once you've played: before, they'd give today's away)
    const teams = id === '17-0' && s.kind === 'done';
    return (me ? `<p class="dh-hub-me">You: ${esc(ui.ordinal(me.rank))} of ${nf(rows.length)} · ${esc(me.val)}</p>` : '')
      + (note ? `<p class="dh-hub-note">${esc(note)}</p>`
        : `<div class="dh-hub-rows" role="list" aria-label="${mode === 'season' ? 'The season' : 'Today'}">${rows.map(r => rowHTML(r, {sub: true, who: teams, ale: mode === 'today' && RANKED.includes(id)})).join('')}</div>`)
      + (teams && mode === 'today' ? bestHTML() : '');
  }
  const boardSec = s => ({key: 'board', head: `<h3 class="dh-hub-sh">Leaderboard</h3>`
    + ui.seg({name: 'dh-hub-board', label: 'Leaderboard', value: st.mode, items: [{id: 'today', label: 'Today'}, {id: 'season', label: 'Season'}]}), body: boardHTML(s)});

  // ---------------------------------------------------------------- its body, by game
  const h3 = t => `<h3 class="dh-hub-sh">${esc(t)}</h3>`;
  const line = (t, cls = '') => `<p class="dh-hub-l${cls ? ' ' + cls : ''}">${t}</p>`;
  // (the countdown as Daily Puzzles' own card writes it; another game's in its own words: "Next kickoff in")
  const cdHTML = () => (id === 'puzzles' ? countdownHTML(newDay())
    : `<p class="c-cd">${ui.icon('clock', {size: 15})}<span>${esc(g.cd || 'New games in')} <span class="c-cd-v">${esc(ui.untilText(msToMidnight()))}</span></span></p>`);
  function stepsHTML() {
    return `<ul class="dh-hub-steps">` + daily.STEPS.map((x, i) => {
      const done = safe(() => x.done(), false), pts = done ? safe(() => x.pts(), 0) : 0, slug = daily.slug(i);
      return `<li><a class="dh-hub-step${done ? ' is-done' : ''}" href="#/puzzles/play/${esc(slug)}" data-dh-hkey="step${i}" aria-label="${esc(`${x.label}: ${done ? `done, ${plural(pts, 'point')}` : 'play'}`)}">`
        + `<span class="dh-hub-step-ic" aria-hidden="true">${ui.icon(stepIcon(i))}</span>`
        + `<span class="dh-hub-step-t" aria-hidden="true">${esc(x.label)}</span>`
        + `<span class="dh-hub-step-v" aria-hidden="true">${done ? `Done · ${nf(pts)} pts` : 'Play'}</span>${ui.icon('chevron-right')}</a></li>`;
    }).join('') + `</ul>`;
  }
  function aboutSec() {
    const a = ABOUT[id];
    if (!a) return null;
    return {key: 'about', head: h3('About'), body: `<figure class="dh-hub-fig"><img src="${esc((id === 'blitz' && g.back) || a.src)}" width="${a.w}" height="${a.h}" alt="${esc(a.alt)}" loading="lazy" decoding="async" draggable="false">`
      + (a.caps ? `<figcaption class="dh-hub-caps" aria-hidden="true">${a.caps.map(c => `<b>${esc(c)}</b>`).join('')}</figcaption>` : '') + `</figure>`
      + (a.line ? `<p class="dh-hub-pitch">${esc(a.line)}</p>` : '')};
  }
  function sections(p, s, f, now) {
    const out = [];
    // (what the head already says, word for word, isn't said again under it: the body adds to it)
    const head = (p.status || []).map(l => String(l.text || '').toLowerCase()).join('\n');
    const say = (text, cls = '', html = '') => (text && !head.includes(text.toLowerCase()) ? line(html || esc(text), cls) : '');
    if (id === 'puzzles') {
      // (not once a new day's are waiting: the ones loaded are yesterday's, and Play says "Load new puzzles")
      if (ready() && !newDay()) out.push({key: 'steps', head: h3('Today’s puzzles'), body: safe(stepsHTML, '')});
      out.push(boardSec(s));
      if (ready() && s.kind === 'done' && !s.playedElsewhere) out.push({key: 'share', head: '', body: `<button type="button" class="btn btn-secondary dh-hub-share" data-dh-hshare data-dh-hkey="share">${ui.icon('share')}<span class="btn-label">Share</span></button>`});
      out.push({key: 'cd', head: '', body: cdHTML()});
      out.push({key: 'link', head: '', body: `<a class="dh-hub-link" href="#/puzzles/daily" data-dh-hkey="link">Today’s puzzles page${ui.icon('chevron-right')}</a>`});
    } else if (g.kind === 'daily') {
      if (s.kind === 'done') out.push({key: 'res', head: h3('Your result'), body: `<div class="dh-hub-res">${s.vis ? `<span class="dh-hub-res-v">${s.vis}</span>` : ''}`
        + `<div class="dh-hub-res-t"><p class="dh-hub-res-h${s.gold ? ' is-gold' : ''}">${esc(s.head || '')}</p>${(s.lines || []).map(l => `<p class="dh-hub-res-l">${esc(l)}</p>`).join('')}</div></div>`});
      out.push(boardSec(s));
      out.push({key: 'cd', head: '', body: cdHTML()});
    } else if (id === 'dynasty') {
      const on = online(), names = on.length > 3 ? [...on.slice(0, 3), `${on.length - 3} more`] : on;
      const live = on.length ? `Live: ${daily.andList(names)} ${on.length === 1 ? 'is' : 'are'} in the app` : '';
      const body = say(f && f.has ? (f.ladder > 30 ? 'Ladder complete' : `Solo ladder · game ${nf(f.ladder)} of 30`) : '')
        + say(f && f.pack ? 'Your free pack is ready' : '', 'is-hot')
        + say(live, 'is-live', `<i class="dh-hub-dot" aria-hidden="true"></i>${esc(live)}`);
      if (body) out.push({key: 'you', head: h3('Your game'), body});
    } else if (id === 'keep') {
      if (f) {
        const body = say(`Castle level ${nf(f.castle)}`)
          + f.ups.map(u => { const what = u.to > 1 ? `${u.name} to level ${nf(u.to)}` : `${u.name} going up`, left = until(u.at - now);
            return say(`${what} · ${left}`, '', `${esc(what)} · <span class="dh-hub-up">${esc(left)}</span>`); }).join('')
          + say(f.built ? (f.built > 1 ? `${nf(f.built)} upgrades are finished` : 'An upgrade is finished') : '', 'is-hot');
        if (body) out.push({key: 'you', head: h3('Your realm'), body});
        if (f.raids.length) out.push({key: 'raids', head: h3(f.raids.length > 1 ? 'Raids waiting' : 'A raid waiting'), body: f.raids.slice(0, 8).map(r => line(esc(`${r.by} raided you ${ago(now - r.at)}`), 'is-hot')).join('')
          + (f.raids.length > 8 ? line(esc(`And ${nf(f.raids.length - 8)} more`)) : '')});
      }
    } else if (id === 'blitz') {
      const body = f && f.runs > 0 ? say(`Lv ${nf(f.lv)} · ${f.title}`) + say(`Best ${nf(f.best)} yds`)
        + say(f.today ? `Today ${nf(f.today)} yds${f.place ? ` · ${ui.ordinal(f.place.rank)} of ${nf(f.place.of)}` : ''}` : '') : '';
      if (body) out.push({key: 'you', head: h3('Your runs'), body});
      out.push(boardSec(s));
    }
    const about = aboutSec();
    if (about) out.push(about);
    return out;
  }
  const secHTML = x => `<section class="dh-hub-sec is-${x.key}" data-dh-hsec="${x.key}">${x.head}<div class="dh-hub-sb">${x.body}</div></section>`;

  // ---------------------------------------------------------------- as it stands now
  function view() {
    const now = Date.now(), s = stateOf(g), f = safe(() => factsOf(now), null), p = wording(s, f, now);
    return {p, s, f, txt: txtHTML(p, s, f), fav: favHTML(), pinned: favs().includes(id), secs: sections(p, s, f, now)};
  }
  const playInner = p => `${ui.icon('play-fill')}<span class="btn-label">${esc(p.play.label)}</span>`;
  function shellHTML(v) {
    const p = v.p;
    return `<header class="dh-hub-hd"><img class="dh-hub-bg" src="${esc(p.bg || g.bg)}" alt="" width="400" height="225" decoding="async" draggable="false">`
      + `<div class="dh-hub-top"><span class="dh-hub-art"><img src="${esc(p.art || g.tile)}" style="object-position:${esc(p.artPos || '50% 0')}" alt="" width="456" height="608" decoding="async" draggable="false"></span>`
      + `<div class="dh-hub-txt" data-dh-hpart="txt">${v.txt}</div></div></header>`
      + `<div class="dh-hub-ctl"><div class="dh-hub-btns">`
      + `<button type="button" class="btn btn-primary dh-hub-play" data-dh-hplay aria-label="${esc(p.play.aria || p.play.label)}"${p.play.disabled ? ' disabled' : ''}>${playInner(p)}</button>`
      + `<button type="button" class="btn btn-secondary dh-hub-pin" data-dh-hpin aria-pressed="${v.pinned}" aria-label="${esc(pinLabel(v.pinned))}">${ui.icon(v.pinned ? 'star-fill' : 'star')}</button></div>`
      + `<div class="dh-hub-fav" data-dh-hpart="fav">${v.fav}</div></div>`
      + `<div class="dh-hub-bd" data-dh-hpart="bd">${v.secs.map(secHTML).join('')}</div>`;
  }
  // What's written is remembered, so a refresh writes only what changed.
  function remember(v) {
    st.shown.clear();
    st.shown.set('txt', v.txt); st.shown.set('fav', v.fav);
    v.secs.forEach(x => st.shown.set('sec:' + x.key, x.body));
  }
  // New markup in root, focus kept on the same thing when it was inside (else: on `or`, so it's never lost to the page).
  const selOf = a => (a.hasAttribute('data-dh-hkey') ? `[data-dh-hkey="${CSS.escape(a.getAttribute('data-dh-hkey'))}"]`
    : a.hasAttribute('data-gm-who') ? `[data-gm-who="${CSS.escape(a.getAttribute('data-gm-who'))}"]` : a.hasAttribute('data-gm-best') ? '[data-gm-best]' : '');
  function swap(root, html, or) {
    const a = document.activeElement, inside = !!a && a !== root && root.contains(a), sel = inside ? selOf(a) : '';
    root.innerHTML = html;
    ui.hydrate(root);
    if (!inside) return;
    const t = (sel && root.querySelector(sel)) || or || st.el;
    try { t.focus({preventScroll: true}); } catch (_) {}
  }
  function patch() {
    if (st.dead || !st.el) return;
    const el = st.el, v = view(), p = v.p, q = s => el.querySelector(s);
    const bg = q('.dh-hub-bg'), art = q('.dh-hub-art > img'), play = q('[data-dh-hplay]'), pin = q('[data-dh-hpin]');
    if (bg && bg.getAttribute('src') !== (p.bg || g.bg)) bg.setAttribute('src', p.bg || g.bg);
    if (art && art.getAttribute('src') !== (p.art || g.tile)) { art.setAttribute('src', p.art || g.tile); art.style.objectPosition = p.artPos || '50% 0'; }
    if (st.shown.get('txt') !== v.txt) { st.shown.set('txt', v.txt); q('[data-dh-hpart="txt"]').innerHTML = v.txt; }
    if (play) {
      const lb = play.querySelector('.btn-label');
      if (lb && lb.textContent !== p.play.label) lb.textContent = p.play.label;
      if (play.getAttribute('aria-label') !== (p.play.aria || p.play.label)) play.setAttribute('aria-label', p.play.aria || p.play.label);
      if (play.disabled !== !!p.play.disabled) {
        // (Play going dead under the finger: focus moves on to Pin, never out to the page behind)
        if (p.play.disabled && document.activeElement === play && pin) pin.focus({preventScroll: true});
        play.disabled = !!p.play.disabled;
      }
    }
    if (pin && pin.getAttribute('aria-pressed') !== String(v.pinned)) {
      pin.setAttribute('aria-pressed', String(v.pinned));
      pin.setAttribute('aria-label', pinLabel(v.pinned));
      const u = pin.querySelector('use');
      if (u) u.setAttribute('href', v.pinned ? '#i-star-fill' : '#i-star');
    }
    if (st.shown.get('fav') !== v.fav) { st.shown.set('fav', v.fav); swap(q('[data-dh-hpart="fav"]'), v.fav, pin); }
    // The body, section by section: one that stays keeps its element (its picture never blinks, Today / Season stays as
    // chosen) and has only its changed insides written; one that's new goes in at its place; one that's gone comes out.
    const bd = q('[data-dh-hpart="bd"]'), have = new Map([...bd.children].map(c => [c.dataset.dhHsec, c]));
    let at = bd.firstElementChild;
    v.secs.forEach(x => {
      let node = have.get(x.key);
      if (node) {
        have.delete(x.key);
        if (st.shown.get('sec:' + x.key) !== x.body) { st.shown.set('sec:' + x.key, x.body); swap(node.querySelector(':scope > .dh-hub-sb'), x.body, node.querySelector('[role="tab"][aria-selected="true"]')); }
      } else {
        const t = document.createElement('template');
        t.innerHTML = secHTML(x);
        node = t.content.firstElementChild;
        st.shown.set('sec:' + x.key, x.body);
        ui.hydrate(node);
      }
      if (node !== at) bd.insertBefore(node, at); else at = at.nextElementSibling;
    });
    have.forEach((node, key) => {
      // (focus inside a section that goes: on to Play, or Pin, never out to the page behind)
      if (node.contains(document.activeElement)) { const t = play && !play.disabled ? play : pin; if (t) t.focus({preventScroll: true}); }
      st.shown.delete('sec:' + key);
      node.remove();
    });
    fit();
  }
  // A page as tall as what's in it is measured again when that changes, so a swipe and its way out still go by its real
  // height; never while it's coming up or under a finger (the measure would cut either short).
  function fit() {
    if (st.dead || !FIT.includes(id) || !st.sheet || !st.sheet.open) return;
    const h = st.el.offsetHeight;
    if (h === st.h) return;
    clearTimeout(st.fitT);
    const wait = st.el.classList.contains('is-dragging') ? 300 : st.upAt + 560 - performance.now();
    if (wait > 0) { st.fitT = setTimeout(fit, wait); return; }
    st.h = h;
    st.sheet.setDetent(st.sheet.detent);
  }
  const soon = () => { if (!st.dead && !st.raf) st.raf = requestAnimationFrame(() => { st.raf = 0; patch(); }); };

  // ---------------------------------------------------------------- what its buttons do
  const close = () => { if (st.sheet && st.sheet.open) st.sheet.close(); };
  const nav = path => { close(); if (o.ctx && typeof o.ctx.nav === 'function') o.ctx.nav(path); else location.hash = '#' + path; };
  function play() {
    const now = Date.now(), s = stateOf(g), p = wording(s, safe(() => factsOf(now), null), now).play;
    if (!p || p.disabled) return;
    if (typeof o.go === 'function') { o.go(id, {from: 'hub'}); return; }
    // (opened without the dashboard: the same ways in, from here)
    const to = p.to || {kind: 'play', id};
    ui.haptic('light');
    if (to.kind === 'reload') { location.reload(); return; }
    if (to.kind === 'retry') { daily.ensure().then(soon, soon); return; }
    if (to.kind === 'accept') { close(); mod('notice').p.then(m => m.accept(to.inv), () => {}); return; }
    if (to.kind === 'path' && to.path) { nav(to.path); return; }
    nav(id === 'puzzles' && ready() && !daily.TEST ? (daily.allDone() ? '/puzzles/results' : '/puzzles/play/' + daily.slug(daily.firstOpen())) : gamePath(id));
  }
  function togglePin() {
    const was = favs().includes(id);
    if (!(was ? home.unpin(id) : home.pin(id))) { ui.toast(NO_SAVE); return; }
    ui.haptic(was ? 'light' : 'medium');
    patch();
    const pins = favs();
    ui.announce(was ? `${g.name} removed from Favorites` : `${g.name} pinned to Favorites, ${pins.indexOf(id) + 1} of ${pins.length}.`);
  }
  function moveFav(by) {
    const raw = safe(() => home.read().pins, []).slice(), vis = favs(), i = vis.indexOf(id), j = i + by;
    if (i < 0 || j < 0 || j >= vis.length) return;
    // (one place among the Favorites this phone shows: a pin it doesn't show keeps its own place)
    let ok;
    if (raw.length === vis.length) ok = home.move(id, by);
    else { const a = raw.indexOf(id), b = raw.indexOf(vis[j]); raw[a] = vis[j]; raw[b] = id; ok = home.setPins(raw); }
    if (!ok) { ui.toast(NO_SAVE); return; }
    ui.haptic('light');
    patch();
    // (at an end its button's gone: the other one takes the focus)
    const fav = st.el.querySelector('[data-dh-hpart="fav"]'), a = document.activeElement;
    if (fav && (!a || a === st.el || a === document.body || !st.el.contains(a) || a.matches('[data-dh-hpin]'))) {
      const t = fav.querySelector(`[data-dh-hmove="${by}"]`) || fav.querySelector('[data-dh-hmove]');
      if (t) t.focus({preventScroll: true});
    }
    ui.announce(`Moved ${g.name} to ${j + 1} of ${vis.length} in Favorites`);
  }
  function share() {
    if (!ready()) return;
    // ui.share runs synchronously inside the tap (iOS user activation); without a share sheet it copies.
    ui.share({text: daily.shareText()}).then(r => {
      if (r === 'copied') { ui.toast(COPIED, {icon: 'check-circle'}); ui.haptic('success'); }
      else if (r === 'unavailable') ui.toast('Couldn’t copy the results.', {action: {label: 'See results', fn: () => nav('/puzzles/results')}});
    });
  }
  // A name on 17–0's board: that person's team (views/seventeen.js's own sheet, over this one); the best possible team:
  // its sheet. Only once you've played (boardHTML makes no buttons before).
  function team(key) {
    const mode = st.mode === 'season' ? 'all' : 'today';
    mod('teams').p.then(m => {
      if (st.dead || stateOf(g).kind !== 'done') return;
      const back = () => st.el.querySelector(key ? `[data-gm-who="${CSS.escape(key)}"]` : '[data-gm-best]');
      if (key) m.showTeam(key, mode, undefined, {returnFocus: back}); else m.showBest(undefined, {returnFocus: back});
    }, () => {});
  }
  function onClick(e) {
    const t = e.target.closest('[data-dh-hplay], [data-dh-hpin], [data-dh-hmove], [data-dh-hshare], [data-cd-load], [data-gm-who], [data-gm-best], a[href^="#/"]');
    if (!t || !st.el.contains(t) || st.dead) return;
    if (t.matches('[data-dh-hplay]')) { play(); return; }
    if (t.matches('[data-dh-hpin]')) { togglePin(); return; }
    if (t.matches('[data-dh-hmove]')) { moveFav(Number(t.dataset.dhHmove) < 0 ? -1 : 1); return; }
    if (t.matches('[data-dh-hshare]')) { share(); return; }
    if (t.matches('[data-cd-load]')) { location.reload(); return; }
    if (t.matches('[data-gm-who]')) { team(t.dataset.gmWho); return; }
    if (t.matches('[data-gm-best]')) { team(''); return; }
    // (a link to a puzzle or to Daily Puzzles' page: this page puts itself away, the app's own link handling goes there)
    if (e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) { ui.haptic('light'); close(); }
  }
  function onChange(e) {
    const d = e.detail || {};
    if (d.name !== 'dh-hub-board' || (d.value !== 'today' && d.value !== 'season') || d.value === st.mode) return;
    st.mode = d.value;
    const sb = st.el.querySelector('[data-dh-hsec="board"] > .dh-hub-sb'), html = boardHTML(stateOf(g));
    st.shown.set('sec:board', html);
    if (!sb) return;
    const go = () => { sb.innerHTML = html; ui.hydrate(sb); };
    if (ui.RM) go(); else ui.crossfade(sb, go, {duration: 140});
  }

  // ---------------------------------------------------------------- up
  const v = view();
  remember(v);
  st.sheet = ui.openSheet({cls: 'dh-hub', label: g.name, chrome: false, body: shellHTML(v), detents: FIT.includes(id) ? ['fit', 'large'] : ['large'],
    focus: v.p.play.disabled ? '[data-dh-hpin]' : '[data-dh-hplay]', returnFocus: o.returnFocus,
    onClose: () => {
      st.dead = true;
      if (CUR === st) CUR = null;
      if (st.raf) cancelAnimationFrame(st.raf);
      clearInterval(st.tick);
      clearTimeout(st.fitT);
      st.stops.splice(0).forEach(fn => { try { fn(); } catch (_) {} });
    }});
  const el = st.el = st.sheet.el;
  st.h = el.offsetHeight;
  el.style.setProperty('--gc', ACCENT[id] || '#2457D6');
  // (its ✕ stays put over the head while the page scrolls; first in the sheet, so Shift+Tab from Play comes to it)
  el.querySelector('.sheet-body').insertAdjacentHTML('beforebegin', ui.iconButton({icon: 'close', label: 'Close', cls: 'dh-hub-x', attrs: 'data-sheet-close'}));
  el.addEventListener('click', onClick);
  el.addEventListener('ui:change', onChange);
  // (scrolled, the page runs under the sheet's grabber: it steps aside; the ✕ stays, on its own disc)
  st.sheet.body.addEventListener('scroll', () => { const on = st.sheet.body.scrollTop > 6; if (on !== st.scrolled) { st.scrolled = on; el.classList.toggle('is-scrolled', on); } }, {passive: true});
  // Brought up to date by the dashboard after each of its own refreshes (refresh()), and on its own account by what it
  // shows: the board, the cores coming in, Favorites changed elsewhere, who's in the app, the minute.
  st.stops.push(daily.subscribe(() => soon()));
  st.stops.push(home.subscribe(why => { if (why === 'pins' || why === 'storage' || why === 'rename') soon(); }));
  st.stops.push(data.subscribe(type => { if (type === 'me') close(); })); // (another profile's page is never left up)
  if (id === 'dynasty') mod('L').p.then(L => { if (!st.dead) st.stops.push(L.subscribe(() => soon())); }, () => {});
  // (opened without the dashboard, it asks for the daily games' cores itself; the dashboard asks at idle and says when)
  if (g.kind === 'daily' && typeof o.page !== 'function') loadCores(() => soon());
  st.tick = setInterval(soon, 20000);
  ui.haptic('light');

  st.api = {id, el, refresh: () => patch(), close};
  return st.api;
}
