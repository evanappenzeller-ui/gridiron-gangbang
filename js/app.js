// Boot, router, history projection, tab bar (and its badges), transitions, swipe-back, scroll memory, view registry.
// Owner: foundation (shell). Spec 3.2-3.5, 5.2, 11, 12; the five tabs of the tabs-v4 contract.
//
// TABS (id → root route · root view): puzzles /puzzles · puzzles (shown as Daily Games: the list of Daily Puzzles, 17-0, the Two-Minute Drill and Kick It, each game's page pushed over it), pickem /pickem · pickem, matchup /matchup · rivals,
//   league /league/standings · league, draft /draft · moves, lay /lay · lay (the weekly parlay; the tab bar scrolls
//   sideways past the fifth tab). The app opens on Puzzles (HOME): it is the history base,
//   covers present over their route's tab (puzzle play/results over Puzzles; scouting/raids over The Keep in Daily Games),
//   and Back from another tab's root lands on Puzzles.
//   Every root view draws its own large title with youButtonHTML() (views/you.js) in the trailing slot; a tap on any
//   [data-you] opens the You sheet (delegated here). Tab badges: see "Tab badges" below (root views export badge()).
//   A root view may also export warm(), called once at idle after launch (start()).
// Legacy routes (/today…, /rivals…, /standings, /hall…, /moves…, the bare #daily-style hashes) redirect to their new
//   homes in parseRoute, so the canonical path is what lands in history.
//
// VIEW CONTRACT (js/views/<id>.js default export):
//   {id, chrome: 'nav' (default) | 'none', title: string | ctx => string, actions?: ctx => [{id, icon, label}] (max 2),
//    render(ctx) → HTML string (pure; goes into .screen-body), mount(el, ctx), update?(ctx), onShow?(ctx), onHide?(ctx),
//    onAction?(id, ctx), unmount?(el, ctx)}
//   el = the .screen-body element; ctx.screen = the <section class="screen v-<id>"> scroll container.
//   update(ctx) runs with ctx.reason 'params' (ctx.replace to the same view), 'data' or 'me'. Without update the
//   screen is re-rendered in place (unmount → render → mount, scrollTop kept). Hidden screens refresh when next shown.
//   A throw in render/mount/update shows "This screen didn't load." with Try again for that screen only.
// CTX: route/path (canonical path string), view, params, query, tab, kind ('root'|'push'|'cover'), screen,
//   transition {type: 'push'|'pop'|'tab'|'cover'|'swap'|'none', morphFrom: DOMRect|null}, reason
//   ('mount'|'params'|'data'|'me'|'show'), first (first mount of this view id this session), visible,
//   nav(path, {morphFrom: element}), replace(path, {dir: 1|-1}), back(), on('data'|'me', fn(detail)) /
//   on('daily', fn(type, detail)) → unsubscribe (auto on unmount), timer(fn, ms) → cancel (interval; paused while
//   hidden; runs fn once on resume), setTitle(s), setBackTitle(s) (the back label of screens pushed on top), setActions(list), refreshChrome() (re-scan [data-collapse] and
//   .accessory after patching the body yourself), busy(promise?) → release(), isBusy().
//   ctx.first is true only for the first mount of a view id this session; it turns false before any refresh.
//   'data' refreshes wait for ui.whenIdle(); 'me' refreshes run synchronously inside data.setMe().
// Declarative navigation: <a href="#/path">, [data-nav="/path"], [data-back] are handled here (animated);
//   put [data-morph-from] on the avatar inside a link to pass its rect as ctx.transition.morphFrom.
import * as ui from './core/ui.js';
import * as data from './core/data.js';
import * as daily from './core/daily.js';
import './core/avatars.js'; // pictures in place of initials, before anything draws an avatar
import {needsWelcome, showWelcome} from './views/welcome.js';
import {available, dynastyOpen} from './core/features.js';
import {showReleaseNotice} from './core/release.js';
import {beginHomeTransition, syncHomeChrome} from './core/home-navigation.js';
import * as home from './core/home-record.js'; // Home's own record: what each profile opened (visit, below) and pinned

export const APP_VERSION = '3.0';

// ============================================================================ Registry and routes
// Routed views only. standings.js and the hall-*.js segments are League's sub-modules (league.js imports them).
export const REGISTRY = {
  puzzles: () => import('./views/puzzles.js'),
  results: () => import('./views/results.js'),
  run: () => import('./views/run.js'),
  pickem: () => import('./views/pickem.js'),
  rivals: () => import('./views/rivals.js'),
  league: () => import('./views/league.js'),
  moves: () => import('./views/moves.js'),
  season: () => import('./views/season.js'),
  review: () => import('./views/review.js'),
  wrap: () => import('./views/wrap.js'),
  press: () => import('./views/press.js'),
  profile: () => import('./views/profile.js'),
  lay: () => import('./views/lay.js'),
  live: () => import('./views/live.js'),
  game: () => import('./views/game.js'),
  realm: () => import('./views/realm.js'),
  'realm-raid': () => import('./views/realm-raid.js'),
  'realm-scout': () => import('./views/realm-scout.js'),
  'realm-replay': () => import('./views/realm-replay.js'),
  'realm-visit': () => import('./views/realm-visit.js'),
  dynasty: () => import('./views/dynasty.js'),
  media: () => import('./views/media.js'),
  blitz: () => import('./views/blitz.js'),
  'dynasty-battle': () => import('./views/dynasty-battle.js'),
  _kit: () => import('./views/_kit.js')
};
// Every tab, in order. The Keep lives in Daily Games; it has no separate tab or idle tab warm-up. Live (views/live.js:
// the week's games, top performers and PPR stats) is everyone's (Oct 25 2026).
const ALL_TABS = ['puzzles', 'pickem', 'lay', 'live', 'matchup', 'league', 'draft'];
const OWNER_TABS = [];
export const TABS = ALL_TABS.filter(t => !OWNER_TABS.includes(t));
/** Brings TABS (and the tab bar's buttons) in line with who this phone is. True if they changed. */
function syncTabs() {
  const want = ALL_TABS.filter(t => !OWNER_TABS.includes(t) || available());
  document.querySelectorAll('#tabbar .tab[data-tab]').forEach(b => { b.hidden = !want.includes(b.dataset.tab); });
  if (want.join() === TABS.join()) return false;
  TABS.splice(0, TABS.length, ...want);
  return true;
}
export const ownerTab = t => OWNER_TABS.includes(t);
const HOME = 'puzzles'; // the tab the app opens on: the history base, where Back from another tab's root lands
const TAB_VIEW = {puzzles: 'puzzles', pickem: 'pickem', matchup: 'rivals', league: 'league', draft: 'moves', lay: 'lay', live: 'live'}; // root view ids
const ROOTS = {puzzles: '/puzzles', pickem: '/pickem', matchup: '/matchup', league: '/league/standings', draft: '/draft', lay: '/lay', live: '/live'};
const TAB_TITLES = {puzzles: 'Daily Games', pickem: "Pick'em", matchup: 'Matchup', league: 'League', draft: 'Draft', lay: 'The Lay', live: 'Scores'};
// Old bare hashes (#daily, #records...) from the first app. Null prototype: '#constructor' is not a legacy hash.
const LEGACY = Object.assign(Object.create(null), {daily: '/puzzles', records: '/league/records', trophies: '/league/trophies', standings: '/league/standings', rivals: '/matchup', moves: '/draft'});
const PUZZLES = ['college', 'silhouette', 'mystery', 'journey', 'grid', 'plays', 'stats', 'connections', 'numbers', 'bonus']; // every day's steps are some of these (daily.SLUGS)
const LEAGUE_SEGS = ['standings', 'seasons', 'trophies', 'records', 'shame'];
const BAD_LINK = "That link didn't lead anywhere.";
const isKeepRoute = r => !!r && ['realm', 'realm-raid', 'realm-scout', 'realm-replay', 'realm-visit'].includes(r.view);
// "evan-vs-mason" → {a, b} (strings, not validated: the Matchup view checks them), else null.
const pairOf = s => { const i = s.indexOf('-vs-'); return i > 0 && i + 4 < s.length ? {a: s.slice(0, i), b: s.slice(i + 4)} : null; };
const enc = encodeURIComponent;

/**
 * Route table. p: decoded path segments; q: the query (URLSearchParams). Returns {view, open, tab, params, home},
 * {redirect: path, query?: false} (the query is carried over unless query is false), or null (unknown).
 * `home`: the tab a cold link to a pushed route sits on ('any' routes push onto the current tab when warm).
 */
function matchSegs(p, q) {
  const [a, b, c, d] = p, n = p.length;
  const R = (view, open, tab, params = {}, home) => ({view, open, tab, params, home: home || (tab === 'any' ? 'league' : tab)});
  const yr = x => /^\d{4}$/.test(x || '') ? Number(x) : null;
  switch (a) {
    case 'puzzles':
      if (n === 1) return R('puzzles', 'root', 'puzzles');
      if (n === 3 && b === 'play' && PUZZLES.includes(c)) return R('run', 'cover', 'puzzles', {puzzle: c});
      if (n === 2 && b === 'results') return R('results', 'cover', 'puzzles');
      // A game's own page, pushed over the Daily Games list (views/puzzles.js with params.game): Daily Puzzles (its card
      // and the leaderboard), 17-0 (views/seventeen.js), the Two-Minute Drill (views/drill.js), Kick It (views/kick.js)
      // and Return Man (views/return.js).
      if (n === 2 && b === 'daily') return R('puzzles', 'push', 'puzzles', {game: 'puzzles'});
      if (n === 2 && b === '17-0') return R('puzzles', 'push', 'puzzles', {game: '17-0'});
      if (n === 2 && b === 'drill') return R('puzzles', 'push', 'puzzles', {game: 'drill'});
      if (n === 2 && b === 'kick') return R('puzzles', 'push', 'puzzles', {game: 'kick'});
      if (n === 2 && b === 'return') return R('puzzles', 'push', 'puzzles', {game: 'return'});
      // Gridiron Dynasty (views/dynasty.js): the card game, Evan's and Ryan Stewart's (Oct 28 2026: features.js
      // dynastyOpen; anyone else's link lands on the list); a battle (views/dynasty-battle.js) covers it, and closing it
      // goes back to the Dynasty.
      if (n === 2 && b === 'dynasty') return dynastyOpen() ? R('dynasty', 'push', 'puzzles') : {redirect: '/puzzles', query: false};
      if (n === 4 && b === 'dynasty' && c === 'battle' && /^[a-z0-9]{4,24}$/.test(d || '')) return dynastyOpen() ? {...R('dynasty-battle', 'cover', 'puzzles', {id: d}), base: '/puzzles/dynasty'} : {redirect: '/puzzles', query: false};
      if (n === 2 && b === 'keep') return available() ? R('realm', 'push', 'puzzles') : {redirect: '/puzzles', query: false};
      // The Media Room (views/media.js, Nov 24 2026): every video in the app, from its case on the Home shelf.
      if (n === 2 && b === 'media') return R('media', 'push', 'puzzles');
      // Blitz Breakout (views/blitz.js, Dec 1 2026): the side-on flight game, full screen, from its case on the shelf.
      if (n === 2 && b === 'blitz') return R('blitz', 'push', 'puzzles');
      return null;
    case 'pickem':
      // NFL Pick'em (optional ?week=N) is a tab root now: links to it switch to the tab.
      if (n === 1) return R('pickem', 'root', 'pickem');
      return null;
    case 'matchup': {
      if (n === 1) return R('rivals', 'root', 'matchup');
      const pr = n === 2 ? pairOf(b) : null;
      return pr ? R('rivals', 'root', 'matchup', pr) : null;
    }
    case 'league':
      // One root with a segmented control: Standings · Seasons · Trophies · Records · Shame (?y= on Shame and Seasons).
      if (n === 1) return {redirect: '/league/standings'};
      if (n === 2 && LEAGUE_SEGS.includes(b)) return R(TAB_VIEW.league, 'root', 'league', {seg: b});
      // League › Media's old link: the Media Room replaced it (Nov 24 2026).
      if (n === 2 && b === 'media') return {redirect: '/puzzles/media', query: false};
      if (n === 3 && b === 'records') return R(TAB_VIEW.league, 'root', 'league', {seg: 'records', focus: c});
      return null;
    case 'draft': {
      if (n === 1) return R('moves', 'root', 'draft', {seg: 'drafts'});
      if (n === 2 && b === 'trades') return R('moves', 'root', 'draft', {seg: 'trades'});
      if (n === 2 && b === 'repeats') return R('moves', 'root', 'draft', {seg: 'repeats'});
      const y = n === 2 ? yr(b) : null;
      return y != null ? R('moves', 'root', 'draft', {seg: 'drafts', year: y}) : null;
    }
    case 'lay':
      // The Lay: the weekly 12-leg parlay (data/lay.json).
      if (n === 1) return R('lay', 'root', 'lay');
      // The old Live Games link: the Scores tab now.
      if (n === 2 && b === 'live') return {redirect: '/live', query: false};
      return null;
    case 'live':
      // Live (views/live.js): the week's games, top performers and PPR stats.
      if (n === 1) return R('live', 'root', 'live');
      // A game's own page (views/game.js): #/live/game/nfl/401873075, #/live/game/cfb/401856753. Pushed over the Scores
      // tab (a cold link sits on it); the view checks the id (a bad one says so).
      if (n === 4 && b === 'game' && (c === 'nfl' || c === 'cfb') && /^[0-9]{1,12}$/.test(d || '')) return R('game', 'push', 'live', {league: c, id: d});
      return null;
    case 'realm':
      // Existing realm links keep working. Scouting and raids return to The Keep, including from a cold link.
      if (!available()) return {redirect: '/puzzles', query: false};
      if (n === 1) return {redirect: '/puzzles/keep'};
      if (n === 3 && b === 'raid' && c) return {...R('realm-raid', 'cover', 'puzzles', {key: c}), base: '/puzzles/keep'};
      if (n === 3 && b === 'scout' && c) return {...R('realm-scout', 'cover', 'puzzles', {key: c}), base: '/puzzles/keep'};
      // Another player's realm, looked round (views/realm-visit.js, from Visit on Keepfall's home screen).
      if (n === 3 && b === 'visit' && c) return {...R('realm-visit', 'cover', 'puzzles', {key: c}), base: '/puzzles/keep'};
      // A raid watched again (views/realm-replay.js), from the Chronicle's ▶ Watch: closing it goes back to Keepfall.
      if (n === 3 && b === 'replay' && c) return {...R('realm-replay', 'cover', 'puzzles', {id: c}), base: '/puzzles/keep'};
      return null;
    // ---- Legacy routes (shared links, bookmarks, share texts, notifications): redirected to the new homes.
    case 'today':
      if (n === 1) return {redirect: '/puzzles'};
      if (n === 3 && b === 'play' && PUZZLES.includes(c)) return {redirect: '/puzzles/play/' + c};
      if (n === 2 && b === 'results') return {redirect: '/puzzles/results'};
      return null;
    case 'rivals': {
      const pr = n === 2 ? pairOf(b) : null;
      if (n !== 1 && !pr) return null;
      // The old Rivals screen's NFL Pick'em card (?s=pickem, also section= or focus=, or 'picks'; on the plain screen
      // or a pair) is its own tab now, and its week (?week=N) comes along.
      const s = String(q.get('s') || q.get('section') || q.get('focus') || '').toLowerCase();
      if (s === 'pickem' || s === 'picks') {
        const w = q.get('week');
        return {redirect: '/pickem' + (/^\d{1,2}$/.test(w || '') ? '?week=' + w : ''), query: false};
      }
      return n === 1 ? {redirect: '/matchup'} : {redirect: '/matchup/' + enc(b)};
    }
    case 'hall':
      if (n === 1 || (n === 2 && b === 'trophies')) return {redirect: '/league/trophies'};
      if (n === 2 && (b === 'records' || b === 'shame')) return {redirect: '/league/' + b};
      if (n === 3 && b === 'records') return {redirect: '/league/records/' + enc(c)};
      return null;
    case 'moves':
      if (n === 1 || (n === 2 && b === 'drafts')) return {redirect: '/draft'};
      if (n === 3 && b === 'drafts' && yr(c) != null) return {redirect: '/draft/' + c};
      if (n === 2 && b === 'trades') return {redirect: '/draft/trades'};
      return null;
    case 'standings': {
      // /standings itself moved to the League tab; the season pages keep their paths (pushed; cold links sit on League).
      if (n === 1) return {redirect: '/league/standings'};
      const y = yr(b);
      if (y == null) return null;
      if (n === 2) return R('season', 'push', 'any', {year: y, seg: 'table'});
      if (n === 3 && c === 'weeks') return R('season', 'push', 'any', {year: y, seg: 'weeks'});
      if (n === 4 && c === 'weeks' && /^\d{1,2}$/.test(d)) return R('season', 'push', 'any', {year: y, seg: 'weeks', week: Number(d)});
      if (n === 3 && c === 'bracket') return R('season', 'push', 'any', {year: y, seg: 'bracket'});
      if (n === 3 && c === 'review') return R('review', 'push', 'any', {year: y});
      if (n === 4 && c === 'wrap' && /^\d{1,2}$/.test(d)) return R('wrap', 'push', 'any', {year: y, week: Number(d)});
      return null;
    }
    case 'managers':
      if (n === 2 && b) return R('profile', 'push', 'any', {id: b});
      return null;
    case 'press':
      // Press Room: #/press (the archive, latest presser featured), #/press/2026-w4 (that week's presser featured: the
      // share link). Pushed on any tab; a cold link sits on Matchup (its Press Room card). The view checks the key
      // (an unknown one lands on the archive with a toast).
      if (n === 1) return R('press', 'push', 'any', {}, 'matchup');
      if (n === 2 && b) return R('press', 'push', 'any', {key: b}, 'matchup');
      return null;
    case '_kit':
      if (n === 1) return R('_kit', 'push', 'any', {}, 'puzzles');
      return null;
  }
  return null;
}

/**
 * Parses "#/path?k=v" (or "/path?k=v") into {view, open: 'root'|'push'|'cover', tab, home, params, query, path}.
 * path is canonical (encoded, no trailing slash). Returns null for unknown routes. Redirects are followed.
 */
export function parseRoute(input, depth = 0) {
  let s = String(input == null ? '' : input).trim();
  if (s.startsWith('#')) s = s.slice(1);
  if (LEGACY[s]) s = LEGACY[s]; // legacy hashes (#daily, #records, ...) also work when typed in later
  if (!s || s === '/') s = ROOTS[HOME];
  if (!s.startsWith('/')) s = '/' + s;
  const qi = s.indexOf('?');
  const pathPart = qi < 0 ? s : s.slice(0, qi);
  const qs = qi < 0 ? '' : s.slice(qi + 1);
  const segs = pathPart.split('/').filter(Boolean).map(x => { try { return decodeURIComponent(x); } catch (_) { return x; } });
  const usp = new URLSearchParams(qs);
  const m = matchSegs(segs, usp);
  if (!m) return null;
  if (m.redirect) return depth > 3 ? null : parseRoute(m.redirect + (qs && m.query !== false ? '?' + qs : ''), depth + 1);
  const query = {};
  usp.forEach((v, k) => { query[k] = v; });
  const q = new URLSearchParams(query).toString();
  return Object.assign(m, {query, path: '/' + segs.map(encodeURIComponent).join('/') + (q ? '?' + q : '')});
}

// ============================================================================ State
const $ = id => document.getElementById(id);
const layerOf = tab => document.querySelector(`#stage > .tab-layer[data-tab="${tab}"]`);
// Hidden tab layers stay rendered but skipped (content-visibility: hidden in base.css keeps their layout cached, so
// switching back costs no full style and layout pass). Skipped content is also out of the tab order and the a11y
// tree, so no inert (toggling inert restyles the whole subtree: ~10 ms per switch).
function setLayerHidden(layer, h) { if (layer) layer.hidden = h; }
const S = {tab: HOME, stacks: {}, cover: null, sheets: [], n: 0};
let entrySeq = 0;
const newEntry = (route, tab, kind) => ({id: ++entrySeq, route, tab, kind, scr: null});
const topOf = tab => { const st = S.stacks[tab]; return st[st.length - 1]; };
const secMap = new WeakMap();
const seen = new Set();

// ============================================================================ Modules
const mods = new Map();   // view id → default export
const modNS = new Map();  // view id → module namespace
const loading = new Map();
function loadView(id, retry) {
  if (!retry && mods.has(id)) return Promise.resolve(mods.get(id));
  if (!retry && loading.has(id)) return loading.get(id);
  const imp = retry ? import(`./views/${id}.js?retry=${Date.now()}`) : (REGISTRY[id] ? REGISTRY[id]() : Promise.reject(new Error('No view ' + id)));
  const p = imp.then(m => {
    const v = (m && m.default) || {};
    mods.set(id, v); modNS.set(id, m); loading.delete(id);
    if (m && typeof m.badge === 'function') queueBadges(); // a tab root's badge() is available now
    return v;
  }, err => { loading.delete(id); throw err; });
  if (!retry) loading.set(id, p);
  return p;
}
async function loadViewSafe(id) {
  try { return {v: await loadView(id), err: null}; } catch (err) { console.error(err); return {v: null, err}; }
}

// ============================================================================ Scroll memory (3.5)
const scrollMap = new Map();
try { Object.entries(JSON.parse(ui.ssGet('gg-scroll') || '{}')).forEach(([k, v]) => scrollMap.set(k, Number(v) || 0)); } catch (_) {}
let persistT = 0;
const inHiddenLayer = scr => !!scr.el.closest('.tab-layer[hidden]');
function saveScroll(scr) {
  if (!scr || inHiddenLayer(scr)) return;
  scrollMap.set(scr.entry.route.path, scr.el.scrollTop);
  clearTimeout(persistT);
  persistT = setTimeout(persistScroll, 500);
}
function persistScroll() {
  allMounted().forEach(s => { if (!inHiddenLayer(s)) scrollMap.set(s.entry.route.path, s.el.scrollTop); });
  while (scrollMap.size > 80) scrollMap.delete(scrollMap.keys().next().value);
  ui.ssSet('gg-scroll', JSON.stringify(Object.fromEntries(scrollMap)));
}
// Hidden tab layers (display:none resets scrollTop): the position lives on the entry itself, so the same
// path mounted on two tabs (a profile on Standings and on Rivals) never shares a slot. The path map is
// still updated for re-created screens (spec 3.5).
function saveLayerScroll(tab) {
  S.stacks[tab].forEach(e => { if (e.scr) { e.savedTop = e.scr.el.scrollTop; scrollMap.set(e.route.path, e.savedTop); } });
}
function restoreLayerScroll(tab) {
  S.stacks[tab].forEach(e => { if (e.scr && e.savedTop != null) e.scr.el.scrollTop = e.savedTop; });
}

// ============================================================================ Screens
function allMounted() {
  const out = [];
  TABS.forEach(t => S.stacks[t].forEach(e => { if (e.scr) out.push(e.scr); }));
  if (S.cover && S.cover.scr) out.push(S.cover.scr);
  return out;
}
function prevEntryOf(e) {
  const st = S.stacks[e.tab];
  const i = st.indexOf(e);
  return i > 0 ? st[i - 1] : null;
}
function viewTitle(view, ctxLike, tab) {
  if (!view) return ''; // the module failed to import: the screen shows "This screen didn't load."
  try {
    const t = typeof view.title === 'function' ? view.title(ctxLike) : view.title;
    if (t != null && t !== '') return String(t);
  } catch (e) { console.error(e); }
  return '';
}
function titleOfEntry(e) {
  if (!e) return '';
  if (e.scr) return e.scr.backTitleOverride != null ? e.scr.backTitleOverride : screenTitle(e.scr);
  const v = mods.get(e.route.view);
  if (v) { const t = viewTitle(v, {params: e.route.params, query: e.route.query, route: e.route.path, path: e.route.path, tab: e.tab}); if (t) return t; }
  return e.kind === 'root' ? TAB_TITLES[e.tab] || '' : '';
}
function screenTitle(scr) {
  if (scr.titleOverride != null) return scr.titleOverride;
  const t = viewTitle(scr.view, scr.ctx);
  return t || (scr.entry.kind === 'root' ? TAB_TITLES[scr.entry.tab] || '' : '');
}
const clip12 = s => s.length > 12 ? s.slice(0, 11).trimEnd() + '…' : s;

function navHTML(e) {
  let lead = '';
  if (e.kind === 'push') {
    const t = clip12(titleOfEntry(prevEntryOf(e)) || 'Back');
    lead = `<button type="button" class="nav-back" data-nav-back aria-label="Back">${ui.icon('chevron-left')}<span class="nav-back-t">${data.esc(t)}</span></button>`;
  } else if (e.kind === 'cover') {
    lead = ui.iconButton({icon: 'close', label: 'Close', attrs: 'data-nav-back'});
  }
  return `<header class="nav"><div class="nav-bg"></div><div class="nav-lead">${lead}</div><div class="nav-title"><span></span></div><div class="nav-trail"></div></header>`;
}
function refreshBackLabels() {
  TABS.forEach(t => S.stacks[t].forEach(e => {
    if (e.kind !== 'push' || !e.scr || !e.scr.nav) return;
    const el = e.scr.nav.querySelector('.nav-back-t');
    const txt = clip12(titleOfEntry(prevEntryOf(e)) || 'Back');
    if (el && el.textContent !== txt) { el.textContent = txt; fitNavTitle(e.scr); }
  }));
}
// The compact title is inset by the wider of the lead and trail slots (symmetric, so it stays centered),
// so a long back label and a long title never overlap at 360 px. Hidden screens (display:none layer)
// measure 0 and are fitted again when shown.
function fitNavTitle(scr) {
  if (!scr || !scr.nav) return;
  const lead = scr.nav.querySelector(':scope > .nav-lead'), trail = scr.nav.querySelector(':scope > .nav-trail');
  const title = scr.nav.querySelector(':scope > .nav-title');
  if (!lead || !trail || !title) return;
  const lw = lead.offsetWidth, tw = trail.offsetWidth;
  if (!lw && !tw) return;
  const inset = Math.max(lw, tw, 44) + 8 + 'px';
  if (title.style.left !== inset) { title.style.left = inset; title.style.right = inset; }
}
function renderActions(scr) {
  if (!scr.nav) return;
  let list = scr.actionsOverride;
  if (!list) { try { list = (scr.view && scr.view.actions && scr.view.actions(scr.ctx)) || []; } catch (e) { console.error(e); list = []; } }
  const html = list.slice(0, 2).map(a => ui.iconButton({icon: a.icon, label: a.label, attrs: {'data-nav-action': a.id}})).join('');
  const trail = scr.nav.querySelector('.nav-trail');
  if (trail._html === html) return;
  // Swapping the buttons destroys a focused one (e.g. "Show as table" becomes "Show as list"): keep keyboard focus
  // in the bar on the button with the same action id, else the one at the same position.
  const a = document.activeElement;
  const had = a && trail.contains(a) ? {id: a.dataset.navAction, i: [...trail.children].indexOf(a)} : null;
  trail.innerHTML = html;
  trail._html = html;
  if (had) {
    const btns = [...trail.querySelectorAll('[data-nav-action]')];
    const next = btns.find(b => b.dataset.navAction === had.id) || btns[Math.min(had.i, btns.length - 1)];
    if (next) focusQuiet(next); else focusQuiet(scr.el);
  }
}
function updateNav(scr) {
  if (!scr.nav) return;
  const t = screenTitle(scr);
  const span = scr.nav.querySelector('.nav-title > span');
  if (span.textContent !== t) span.textContent = t;
  scr.nav.querySelector('.nav-title').setAttribute('aria-hidden', scr.hasLarge ? 'true' : 'false');
  renderActions(scr);
  fitNavTitle(scr);
}

// Collapse: IntersectionObserver on [data-collapse] toggles .is-collapsed; no sentinel = always collapsed.
function observeCollapse(scr) {
  if (scr.io) { scr.io.disconnect(); scr.io = null; }
  if (!scr.nav) { scr.hasLarge = false; return; }
  const s = scr.body.querySelector('[data-collapse]');
  scr.hasLarge = !!s;
  if (!s) { scr.el.classList.add('is-collapsed'); return; }
  const navH = scr.nav.offsetHeight || 44;
  scr.navH = navH;
  scr.io = new IntersectionObserver(es => {
    const e = es[es.length - 1];
    if (!e.rootBounds || !e.rootBounds.height || !ui.rendered(e.target)) return; // hidden layer: keep the state
    scr.el.classList.toggle('is-collapsed', !e.isIntersecting && e.boundingClientRect.bottom <= e.rootBounds.top + 1);
  }, {root: scr.el, rootMargin: `-${navH}px 0px 0px 0px`, threshold: 0});
  scr.io.observe(s);
}
// Sticky accessory: .is-pinned once it sticks under the nav bar.
function observeAccessories(scr) {
  if (scr.aio) { scr.aio.disconnect(); scr.aio = null; }
  const accs = scr.body.querySelectorAll('.accessory');
  if (!accs.length || !scr.nav) return;
  const navH = scr.nav.offsetHeight || 44;
  scr.aio = new IntersectionObserver(es => es.forEach(e => {
    if (!e.rootBounds || !e.rootBounds.height || !ui.rendered(e.target)) return;
    e.target.classList.toggle('is-pinned', e.isIntersecting && e.intersectionRatio > 0 && e.intersectionRatio < 1 && e.boundingClientRect.top <= e.rootBounds.top + 1);
  }), {root: scr.el, rootMargin: `-${navH}px 0px 0px 0px`, threshold: [0, 1]});
  accs.forEach(a => scr.aio.observe(a));
}
function afterContent(scr) {
  observeCollapse(scr); observeAccessories(scr); updateNav(scr);
  ownerEffects?.refresh(scr, scr.ctx.reason === 'data' || scr.ctx.reason === 'me');
}
// The nav height feeds the observers' rootMargin; re-observe when it changes (safe-area or late CSS).
function checkNavHeight(scr) {
  if (scr && scr.nav && !scr.dead && scr.nav.offsetHeight && scr.nav.offsetHeight !== scr.navH) { observeCollapse(scr); observeAccessories(scr); }
}

const mkTransition = (type, morphFrom = null) => ({type, morphFrom, toString() { return type; }});
function makeCtx(scr, transition) {
  const e = scr.entry, r = e.route;
  return {
    route: r.path, path: r.path, view: r.view, params: r.params, query: r.query,
    tab: e.tab, kind: e.kind, screen: scr.el, transition, reason: 'mount',
    first: !seen.has(r.view),
    nav: (path, o) => nav(path, o),
    replace: (path, o) => replaceFrom(scr, path, o),
    back: () => back(),
    on: (src, fn) => subscribeFor(scr, src, fn),
    timer: (fn, ms) => timerFor(scr, fn, ms),
    setTitle: s => { scr.titleOverride = s == null ? null : String(s); updateNav(scr); refreshBackLabels(); },
    // The back label of screens pushed on top (default: the compact title). null restores the default.
    setBackTitle: s => { scr.backTitleOverride = s == null ? null : String(s); refreshBackLabels(); },
    setActions: list => { scr.actionsOverride = list || null; renderActions(scr); },
    // Re-scan the body for [data-collapse] and .accessory after patching it outside render/mount/update.
    refreshChrome: () => { if (!scr.dead) afterContent(scr); },
    busy: p => {
      ui.busy.inc();
      let done = false;
      const rel = () => { if (!done) { done = true; ui.busy.dec(); } };
      if (p && typeof p.then === 'function') p.then(rel, rel);
      return rel;
    },
    isBusy: () => ui.busy.count > 0,
    get visible() { return scr.visible; }
  };
}
function subscribeFor(scr, src, fn) {
  let un;
  if (src === 'data' || src === 'me') un = data.subscribe((t, d) => { if (t === src) fn(d); });
  else if (src === 'daily') un = daily.subscribe((t, d) => fn(t, d));
  else throw new Error('ctx.on: unknown source ' + src);
  scr.cleanups.push(un);
  return un;
}
function timerFor(scr, fn, ms) {
  const t = {fn, ms, id: 0};
  scr.timers.add(t);
  if (scr.visible && !document.hidden) startTimer(t);
  return () => { stopTimer(t); scr.timers.delete(t); };
}
function startTimer(t) { if (!t.id) t.id = setInterval(() => { try { t.fn(); } catch (e) { console.error(e); } }, t.ms); }
function stopTimer(t) { if (t.id) { clearInterval(t.id); t.id = 0; } }
function pauseTimers(scr) { scr.timers.forEach(stopTimer); }
function resumeTimers(scr) {
  scr.timers.forEach(t => { if (!t.id) { try { t.fn(); } catch (e) { console.error(e); } startTimer(t); } });
}
function runCleanups(scr) {
  scr.cleanups.splice(0).forEach(f => { try { f(); } catch (_) {} });
  scr.timers.forEach(stopTimer);
  scr.timers.clear();
}

function renderError(scr, err) {
  if (err) console.error(err);
  scr.broken = true;
  scr.body.innerHTML = ui.empty({icon: 'football', title: "This screen didn't load.", action: {label: 'Try again', attrs: {'data-screen-retry': ''}}});
  afterContent(scr);
}
function renderBody(scr) {
  const {view: v, ctx, body} = scr;
  if (!v) return renderError(scr, scr.loadErr);
  let html;
  try { html = v.render ? v.render(ctx) : ''; } catch (e) { return renderError(scr, e); }
  scr.broken = false;
  body.innerHTML = html == null ? '' : String(html);
  try { v.mount && v.mount(body, ctx); } catch (e) { return renderError(scr, e); }
  ui.hydrate(body);
  afterContent(scr);
}
function buildScreen(entry, view, o = {}) {
  const r = entry.route;
  const sec = document.createElement('section');
  sec.className = `screen v-${r.view}`;
  sec.dataset.path = r.path;
  sec.dataset.tab = entry.tab;
  sec.tabIndex = -1;
  const chrome = view && view.chrome === 'none' ? 'none' : 'nav';
  sec.innerHTML = (chrome === 'nav' ? navHTML(entry) : '') + '<div class="screen-body"></div><div class="screen-dim" aria-hidden="true"></div><div class="screen-edge" aria-hidden="true"></div>';
  const scr = {
    entry, view, loadErr: o.err || null, el: sec,
    nav: sec.querySelector(':scope > .nav'), body: sec.querySelector(':scope > .screen-body'),
    dim: sec.querySelector(':scope > .screen-dim'), edge: sec.querySelector(':scope > .screen-edge'),
    ctx: null, visible: false, dirty: null, cleanups: [], timers: new Set(),
    titleOverride: null, backTitleOverride: null, actionsOverride: null, io: null, aio: null, hasLarge: false, broken: false
  };
  scr.ctx = makeCtx(scr, mkTransition(o.transition || 'none', o.morphFrom || null));
  secMap.set(sec, scr);
  entry.scr = scr;
  entry.savedTop = null; // a fresh screen restores from the path map (o.restore), never a stale layer position
  const host = o.container || (entry.kind === 'cover' ? entry.coverEl : layerOf(entry.tab));
  sec.style.zIndex = String(o.z || 1);
  if (o.under) sec.setAttribute('data-under', '');
  if (o.before && o.before.parentNode === host) host.insertBefore(sec, o.before); else host.appendChild(sec);
  renderBody(scr);
  if (o.restore && scrollMap.has(r.path)) sec.scrollTop = scrollMap.get(r.path);
  seen.add(r.view);
  return scr;
}
async function ensureScreen(entry, o = {}) {
  if (entry.scr) return entry.scr;
  const {v, err} = await loadViewSafe(entry.route.view);
  if (entry.scr) return entry.scr;
  return buildScreen(entry, v, Object.assign({}, o, {err}));
}
function ensureScreenSync(entry, o = {}) {
  if (entry.scr) return entry.scr;
  const v = mods.get(entry.route.view);
  return v ? buildScreen(entry, v, o) : null;
}
function unmountScreen(scr, {save = true} = {}) {
  if (!scr || scr.dead) return;
  if (save) saveScroll(scr);
  setVisible(scr, false);
  scr.dead = true;
  try { scr.view && scr.view.unmount && scr.view.unmount(scr.body, scr.ctx); } catch (e) { console.error(e); }
  runCleanups(scr);
  if (scr.io) scr.io.disconnect();
  if (scr.aio) scr.aio.disconnect();
  scr.el.remove();
  if (scr.entry.scr === scr) scr.entry.scr = null;
}
function applyRoute(scr, r) {
  const c = scr.ctx;
  c.route = c.path = r.path; c.params = r.params; c.query = r.query; c.view = r.view;
  scr.el.dataset.path = r.path;
}
// A hidden screen collects every pending reason (a route change then a reload must both reach update()).
function markDirty(scr, reason) { (scr.dirty || (scr.dirty = new Set())).add(reason); }
function flushDirty(scr) {
  const d = scr.dirty;
  scr.dirty = null;
  if (!d || !d.size || scr.dead) return;
  if (!scr.view || !scr.view.update) { refresh(scr, d.has('data') ? 'data' : d.has('params') ? 'params' : 'me'); return; } // one re-render covers all
  ['params', 'data', 'me'].forEach(r => { if (d.has(r) && !scr.dead) refresh(scr, r); });
}
function refresh(scr, reason) {
  scr.dirty = null;
  if (scr.dead) return;
  scr.ctx.reason = reason;
  scr.ctx.first = false; // entrance motion plays on the first mount only, never on refresh/re-render
  if (scr.broken) return;
  if (scr.view.update) {
    try { scr.view.update(scr.ctx); } catch (e) { renderError(scr, e); return; }
    ui.hydrate(scr.body); // idempotent: wires count-ups/search fields the update patched in
    afterContent(scr);
  } else {
    rerender(scr);
  }
}
function rerender(scr) {
  const top = scr.el.scrollTop;
  try { scr.view.unmount && scr.view.unmount(scr.body, scr.ctx); } catch (e) { console.error(e); }
  runCleanups(scr);
  // A fresh .screen-body, so listeners the view attached to `el` in the last mount never pile up.
  const nb = scr.body.cloneNode(false);
  scr.body.replaceWith(nb);
  scr.body = nb;
  renderBody(scr);
  if (scr.visible) scr.timers.forEach(startTimer);
  scr.el.scrollTop = top;
}
async function retryScreen(scr) {
  const e = scr.entry, id = e.route.view;
  let v;
  try { v = await loadView(id, true); } catch (err) { console.error(err); ui.toast("This screen didn't load."); return; }
  const next = scr.el.nextSibling, host = scr.el.parentNode, z = scr.el.style.zIndex, under = scr.el.hasAttribute('data-under');
  unmountScreen(scr, {save: false});
  const ns = buildScreen(e, v, {container: host, z: +z || 1, before: next, under, transition: 'none'});
  syncVisibility();
  return ns;
}

// Visibility: onShow/onHide, timers, deferred refreshes
function visibleScreen() {
  const e = S.cover || topOf(S.tab);
  return e && e.scr;
}
function setVisible(scr, v) {
  if (!scr || scr.visible === v) return;
  if (v && scr.dead) return;
  scr.visible = v;
  if (v) {
    checkNavHeight(scr);
    fitNavTitle(scr);
    if (scr.dirty) flushDirty(scr);
    if (!document.hidden) resumeTimers(scr);
    scr.ctx.reason = 'show';
    try { scr.view && scr.view.onShow && scr.view.onShow(scr.ctx); } catch (e) { console.error(e); }
    ownerEffects?.show(scr);
  } else {
    ownerEffects?.hide(scr);
    pauseTimers(scr);
    try { scr.view && scr.view.onHide && scr.view.onHide(scr.ctx); } catch (e) { console.error(e); }
  }
}
function syncVisibility() {
  const top = visibleScreen();
  allMounted().forEach(s => { if (s !== top) setVisible(s, false); });
  if (top) setVisible(top, true);
  syncHomeChrome(top && top.el);
  // Every way into a game ends here (tiles, deep links, a game's own buttons, covers, Back), so this is where an open
  // is counted for Home (core/home-record.js); Home and the other tabs only mark that the game was left.
  try { home.visit(top && top.el.dataset.path); } catch (_) {}
}

// ============================================================================ Transitions (5.2)
const running = new Set();
function track(list) {
  list = list.filter(Boolean);
  list.forEach(a => { running.add(a); const rm = () => running.delete(a); a.finished.then(rm, rm); });
  // Safety: when no frames are produced (hidden page), finish the transition instead of stalling the op queue.
  let end = 0;
  list.forEach(a => { try { end = Math.max(end, a.effect.getComputedTiming().endTime || 0); } catch (_) {} });
  const guard = setTimeout(() => list.forEach(a => { try { if (a.playState !== 'finished') a.finish(); } catch (_) {} }), end + 400);
  return Promise.all(list.map(a => a.finished.catch(() => {}))).then(() => clearTimeout(guard));
}
/** Jump every running screen transition to its end (a tab tap during a transition). */
export function finishTransitions() { [...running].forEach(a => { try { a.finish(); } catch (_) {} }); }
function pinLayers(scr) { if (!scr) return; const t = scr.el.scrollTop + 'px'; scr.dim.style.top = t; scr.edge.style.top = t; }
function clearInline(scr) {
  if (!scr) return;
  scr.el.style.transform = ''; scr.el.style.opacity = '';
  scr.dim.style.opacity = ''; scr.edge.style.opacity = '';
  scr.el.classList.remove('is-animating');
}
const EASE_OUT = 'cubic-bezier(.22,1,.36,1)', EASE_IN = 'cubic-bezier(.4,0,1,1)';

// ---- Anchored nav bar (push, pop, swipe-back). Each screen owns its sticky .nav, so a bar would slide with its page.
// Instead the bar stays put, as on iOS: for the length of the transition both bars are replaced by inert copies in one
// layer above the screens. The material (background + hairline) never moves; it only cross-fades between the two
// screens' collapse states. The leaving bar's contents fade out over the first 40% (its title drifting 40 px away),
// the arriving bar's fade in over the first 60% (its title arriving from 40 px). p runs 0→1 (from → to).
const XF_OUT = .4, XF_IN = .6;
function navXfade(from, to, dir) {
  if (ui.RM || !from || !to || !from.nav || !to.nav || from.el.parentElement !== to.el.parentElement) return null;
  const layer = to.el.parentElement;
  const lr = layer.getBoundingClientRect(), nr = from.nav.getBoundingClientRect();
  if (!nr.width) return null;
  const wrap = document.createElement('div');
  wrap.className = 'nav-xfade';
  wrap.setAttribute('aria-hidden', 'true');
  wrap.inert = true;
  wrap.style.cssText = `position:absolute;left:${nr.left - lr.left}px;top:${nr.top - lr.top}px;width:${nr.width}px;height:${nr.height}px;z-index:30;pointer-events:none;`;
  const copy = scr => {
    // The collapse state is read from the scroll position now (a re-created screen's observer has not reported yet),
    // and the bar's parts take their settled values for that state (never a CSS transition's first frame).
    const s = scr.hasLarge && scr.body.querySelector('[data-collapse]');
    if (s) scr.el.classList.toggle('is-collapsed', s.getBoundingClientRect().bottom <= scr.el.getBoundingClientRect().top + (scr.navH || scr.nav.offsetHeight) + 1);
    const col = scr.el.classList.contains('is-collapsed');
    const c = scr.nav.cloneNode(true);
    c.style.cssText = 'position:absolute;left:0;top:0;right:0;margin:0;';
    const part = sel => {
      const o = scr.nav.querySelector(':scope > ' + sel), k = c.querySelector(':scope > ' + sel);
      if (!o || !k) return null;
      k.style.transition = 'none';
      return {el: k, o: +getComputedStyle(o).opacity || 0, t: ''};
    };
    const bg = part('.nav-bg'), title = part('.nav-title');
    if (bg) {
      Object.assign(bg, {o: col ? 1 : 0});
      // Keep the material's look outside the screen (e.g. the solid slab of a nav merged with a pinned accessory).
      const cs = getComputedStyle(scr.nav.querySelector(':scope > .nav-bg'));
      Object.assign(bg.el.style, {background: cs.background, boxShadow: cs.boxShadow, backdropFilter: cs.backdropFilter, webkitBackdropFilter: cs.webkitBackdropFilter || cs.backdropFilter});
    }
    if (title) Object.assign(title, {o: col ? 1 : 0, t: col ? '' : 'translateY(4px)'});
    return {c, bg, title, lead: part('.nav-lead'), trail: part('.nav-trail')};
  };
  const A = copy(from), B = copy(to);
  if (!A.bg || !B.bg) return null;
  B.bg.el.style.display = 'none'; // one material layer: A's, cross-faded to B's state
  wrap.append(A.c, B.c);
  layer.appendChild(wrap);
  from.nav.style.visibility = 'hidden';
  to.nav.style.visibility = 'hidden';
  const X = {wrap, A, B, dir, from, to, anims: []};
  X.style = p => {
    const s = [];
    const fo = Math.max(0, 1 - p / XF_OUT), fi = Math.min(1, p / XF_IN);
    s.push([A.bg.el, {opacity: A.bg.o + (B.bg.o - A.bg.o) * p}]);
    for (const k of ['lead', 'trail']) {
      if (A[k]) s.push([A[k].el, {opacity: A[k].o * fo}]);
      if (B[k]) s.push([B[k].el, {opacity: B[k].o * fi}]);
    }
    if (A.title) s.push([A.title.el, {opacity: A.title.o * fo, transform: `translateX(${-40 * dir * Math.min(1, p / XF_OUT)}px) ${A.title.t}`}]);
    if (B.title) s.push([B.title.el, {opacity: B.title.o * fi, transform: `translateX(${40 * dir * (1 - fi)}px) ${B.title.t}`}]);
    return s;
  };
  // Direct styles for a gesture-driven progress (swipe-back).
  X.set = p => X.style(p).forEach(([el, st]) => Object.assign(el.style, st));
  // Spring-driven p0 → p1, sampled into keyframes (the spring eases the whole progress, like the screens).
  X.run = (p0, p1, o = {}) => {
    const N = 10, per = new Map();
    for (let i = 0; i <= N; i++) {
      const p = p0 + (p1 - p0) * i / N;
      X.style(p).forEach(([el, st]) => { if (!per.has(el)) per.set(el, []); per.get(el).push({...st, offset: i / N}); });
    }
    X.set(p1);
    X.anims = [...per].map(([el, kf]) => ui.animate(el, kf, {spring: 'smooth', ...o}));
    return X.anims;
  };
  X.done = () => {
    X.anims.forEach(a => { try { a.cancel(); } catch (_) {} });
    wrap.remove();
    from.nav.style.visibility = '';
    to.nav.style.visibility = '';
  };
  X.set(0);
  return X;
}

async function animPush(inc, out) {
  if (!inc || !out) return;
  pinLayers(inc); pinLayers(out);
  inc.el.classList.add('is-animating'); out.el.classList.add('is-animating');
  const xf = navXfade(out, inc, 1);
  const motion = available() && !ui.RM ? {spring: null, duration: 320, easing: EASE_OUT} : {spring: 'smooth'};
  const list = ui.RM
    ? [ui.animate(inc.el, [{opacity: 0}, {opacity: 1}], {duration: 180, easing: 'linear'})]
    : [
      ui.animate(inc.el, [{transform: 'translateX(100%)'}, {transform: 'translateX(0)'}], {...motion, fill: 'backwards'}),
      ui.animate(out.el, [{transform: 'translateX(0)'}, {transform: 'translateX(-30%)'}], {...motion, fill: 'forwards'}),
      ui.animate(out.dim, [{opacity: 0}, {opacity: .3}], {...motion, fill: 'forwards'}),
      ui.animate(inc.edge, [{opacity: 0}, {opacity: 1}], {...motion, fill: 'forwards'}),
      ...(xf ? xf.run(0, 1, motion) : [])
    ];
  try { await track(list); } finally { if (xf) xf.done(); }
  if (!out.dead && topOf(out.entry.tab) !== out.entry) out.el.setAttribute('data-under', '');
  list.forEach(a => a.cancel());
  clearInline(inc); clearInline(out);
}
async function animPop(top, under, {v0 = 0} = {}) {
  if (!top) return;
  pinLayers(top); pinLayers(under);
  top.el.classList.add('is-animating');
  if (under) under.el.classList.add('is-animating');
  const xf = under ? navXfade(top, under, -1) : null;
  const motion = available() && !ui.RM ? {spring: null, duration: 280, easing: EASE_OUT} : {spring: 'smooth', v0};
  const list = ui.RM
    ? [ui.animate(top.el, [{opacity: 1}, {opacity: 0}], {duration: 180, easing: 'linear', fill: 'forwards'})]
    : [
      ui.animate(top.el, [{transform: getComputedStyle(top.el).transform === 'none' ? 'translateX(0)' : getComputedStyle(top.el).transform}, {transform: 'translateX(100%)'}], {...motion, fill: 'forwards'}),
      under && ui.animate(under.el, [{transform: 'translateX(-30%)'}, {transform: 'translateX(0)'}], motion),
      under && ui.animate(under.dim, [{opacity: .3}, {opacity: 0}], motion),
      ui.animate(top.edge, [{opacity: 1}, {opacity: 0}], {...motion, fill: 'forwards'}),
      ...(xf ? xf.run(0, 1, motion) : [])
    ];
  try { await track(list); } finally { if (xf) xf.done(); }
  clearInline(under);
}
async function animCoverIn(wrap, scrim) {
  scrim.style.opacity = '.4';
  const motion = available() && !ui.RM ? {duration: 300, easing: EASE_OUT} : {spring: 'smooth'};
  const list = ui.RM
    ? [ui.animate(wrap, [{opacity: 0}, {opacity: 1}], {duration: 180, easing: 'linear'}), ui.animate(scrim, [{opacity: 0}, {opacity: .4}], {duration: 180})]
    : [ui.animate(wrap, [{transform: 'translateY(100%)'}, {transform: 'translateY(0)'}], {...motion, fill: 'backwards'}), ui.animate(scrim, [{opacity: 0}, {opacity: .4}], motion)];
  wrap.classList.add('is-animating');
  await track(list);
  wrap.classList.remove('is-animating');
}
async function animCoverOut(wrap, scrim) {
  wrap.classList.add('is-animating');
  const motion = available() && !ui.RM ? {duration: 300, easing: EASE_OUT} : {spring: 'smooth'};
  const list = ui.RM
    ? [ui.animate(wrap, [{opacity: 1}, {opacity: 0}], {duration: 180, fill: 'forwards'}), ui.animate(scrim, [{opacity: .4}, {opacity: 0}], {duration: 180, fill: 'forwards'})]
    : [ui.animate(wrap, [{transform: 'translateY(0)'}, {transform: 'translateY(100%)'}], {...motion, fill: 'forwards'}), ui.animate(scrim, [{opacity: .4}, {opacity: 0}], {...motion, fill: 'forwards'})];
  await track(list);
}
async function animSwap(out, inc, dir = 1) {
  if (!out || !inc) return;
  out.el.classList.add('is-animating'); inc.el.classList.add('is-animating');
  const ownerMotion = available() && !ui.RM;
  const list = ui.RM
    ? [ui.animate(out.el, [{opacity: 1}, {opacity: 0}], {duration: 120, fill: 'forwards'}), ui.animate(inc.el, [{opacity: 0}, {opacity: 1}], {duration: 180, delay: 60, fill: 'backwards'})]
    : [
      ui.animate(out.el, [{opacity: 1, transform: 'translateX(0)'}, {opacity: 0, transform: `translateX(${-24 * dir}px)`}], {duration: ownerMotion ? 130 : 160, easing: EASE_IN, fill: 'forwards'}),
      ui.animate(inc.el, [{opacity: 0, transform: `translateX(${24 * dir}px)`}, {opacity: 1, transform: 'translateX(0)'}], {duration: ownerMotion ? 220 : 240, easing: EASE_OUT, delay: ownerMotion ? 0 : 120, fill: 'backwards'})
    ];
  await track(list);
  clearInline(inc);
}

// ============================================================================ History projection (3.3)
let waiter = null;
// A silent history.go() whose popstate did not arrive within 400 ms may still land later (slow phones,
// iOS). `late` holds it until it lands or LATE_MS passes: the next history op waits for it first, and the
// landing re-anchors browser history to the projection (reanchor) instead of being ignored, so the app
// state and the browser never drift apart.
let late = null;
let anchor = null; // a late landing ({state}) not yet applied
const LATE_MS = 1600;
const Q = [];
let qBusy = false;
/** Serial op queue: history ops wait for their popstate before the next op runs. Idle queue runs synchronously. */
function run(op) {
  return new Promise(res => { Q.push({op, res}); if (!qBusy) drain(); });
}
async function drain() {
  qBusy = true;
  while (Q.length) {
    const {op, res} = Q.shift();
    let out;
    try { out = await op(); } catch (e) { console.error(e); }
    res(out);
  }
  qBusy = false;
  queueBadges(); // a navigation settled (tab badges follow route changes)
}
const curIndex = () => { const st = history.state; return st && st.gg === 1 && typeof st.n === 'number' ? st.n : S.n; };
function armLate() {
  let resolve;
  const L = {claimed: false, promise: new Promise(r => { resolve = r; })};
  L.resolve = ev => { if (late === L) late = null; resolve(ev || null); };
  late = L;
  setTimeout(() => L.resolve(null), LATE_MS);
}
/** Waits for a pending late traversal (if any) and applies its landing, before a new history op. */
async function settleLate() {
  if (late) { late.claimed = true; await late.promise; }
  applyAnchor();
}
function applyAnchor() { if (!anchor) return; const a = anchor; anchor = null; reanchor(a.state); }
/** Silent history.go(delta): resolves with the popstate event, or null when it did not arrive in 400 ms.
 *  `from`: the current entry's index when history.state cannot tell (a hand-edited entry). */
async function go(delta, from) {
  await settleLate();
  return new Promise(res => {
    let done = false;
    const target = (from != null ? from : curIndex()) + delta;
    const to = setTimeout(() => {
      if (done) return;
      done = true; waiter = null;
      const st = history.state;
      // It landed but the event never reached us: treat it as arrived.
      if (st && st.gg === 1 && st.n === target) { res({state: st, synthetic: true}); return; }
      armLate(); // it may still land: the popstate listener re-anchors history then
      res(null);
    }, 400);
    waiter = ev => { if (done) return; done = true; clearTimeout(to); res(ev); };
    history.go(delta);
  });
}
const safeReplace = (n, path) => { try { history.replaceState({gg: 1, n}, '', '#' + path); } catch (_) {} };
const pushEntry = path => { S.n++; try { history.pushState({gg: 1, n: S.n}, '', '#' + path); } catch (_) {} };
/** A silent traversal landed after we stopped waiting (at entry m): rewrite history from there to the projection. */
function reanchor(state) {
  if (!state || state.gg !== 1 || typeof state.n !== 'number') { run(() => deepLink(location.hash, {warm: true})); return; }
  const P = projection();
  const m = Math.min(state.n, P.length - 1);
  safeReplace(m, P[m].path);
  for (let i = m + 1; i < P.length; i++) { try { history.pushState({gg: 1, n: i}, '', '#' + P[i].path); } catch (_) {} }
  S.n = P.length - 1;
}

function projection() {
  const P = [];
  const st = S.stacks[S.tab];
  if (S.tab === HOME) P.push({kind: 'root', entry: st[0], path: st[0].route.path});
  else {
    P.push({kind: 'base', path: S.stacks[HOME][0].route.path});
    P.push({kind: 'root', entry: st[0], path: st[0].route.path});
  }
  for (let i = 1; i < st.length; i++) P.push({kind: 'push', entry: st[i], path: st[i].route.path, depth: i});
  if (S.cover) P.push({kind: 'cover', entry: S.cover, path: S.cover.route.path});
  const under = P[P.length - 1].path;
  S.sheets.forEach(rec => P.push({kind: 'sheet', rec, path: under}));
  return P;
}
/** Rewrites browser history to the projection: silent go(-N) to the base, then replace + push. */
async function rebuildHistory() {
  if (S.n > 0) {
    const ev = await go(-S.n);
    if (!ev) {
      const P = projection();
      S.n = P.length - 1;
      safeReplace(S.n, P[S.n].path);
      return;
    }
  }
  const P = projection();
  safeReplace(0, P[0].path);
  for (let i = 1; i < P.length; i++) { try { history.pushState({gg: 1, n: i}, '', '#' + P[i].path); } catch (_) {} }
  S.n = P.length - 1;
}

addEventListener('popstate', e => {
  if (waiter) { const w = waiter; waiter = null; w(e); return; }
  const st = e.state, hash = location.hash;
  if (late) {
    // The late landing of a silent traversal: re-anchor (inline in the op that waits for it, else as an op).
    const L = late;
    anchor = {state: st};
    L.resolve(e);
    if (!L.claimed) run(applyAnchor);
    return;
  }
  newRouteIntent();
  run(() => handlePop(st, hash));
});

async function handlePop(state, hash, o = {}) {
  if (!state || state.gg !== 1 || typeof state.n !== 'number') {
    // A hand-edited hash is a new entry right above the current one (index S.n + 1): walk back to the base
    // silently, then rebuild it as a fresh deep link, so no second base entry is left behind.
    const k = S.n + 1;
    await go(-k, k);
    return deepLink(hash, {warm: true});
  }
  const n = state.n;
  if (n > S.n) return forwardTo(n, hash);
  if (n < S.n) await popTo(n, o);
  const P = projection();
  if (P.length - 1 !== n) { await rebuildHistory(); return; }
  S.n = n;
  if (location.hash !== '#' + P[n].path) safeReplace(n, P[n].path);
}

// Forward button (an entry above the current one). One step onto a pushed screen of this tab, or onto the
// cover, re-presents it in place (its entry already exists, so no history change). Anything else is a fresh
// deep link (spec 3.3), rebuilt from the base entry: walk back to it silently first (entry n sits at index n),
// so history never gains a second base entry or stale entries under the new projection.
async function forwardTo(n, hash) {
  const r = parseRoute(hash);
  if (r && n === S.n + 1 && !S.cover && !S.sheets.length) {
    if (r.open === 'push' && topOf(S.tab).route.path !== r.path) { await pushRoute(r, {addEntry: false}); return; }
    if (r.open === 'cover' && S.tab === r.tab) { await openCover(r, {addEntry: false}); return; }
  }
  S.n = n;
  await go(-n);
  await deepLink(hash, {warm: true});
}

async function popTo(n, {animate = true} = {}) {
  const P = projection();
  const removed = P.slice(n + 1);
  S.n = n;
  if (!removed.length) return;
  const others = removed.filter(x => x.kind !== 'sheet');
  removed.filter(x => x.kind === 'sheet').reverse().forEach((x, i) => {
    const k = S.sheets.indexOf(x.rec);
    if (k >= 0) S.sheets.splice(k, 1);
    x.rec.dismiss(animate && !others.length && i === 0);
  });
  if (!others.length) return;
  const top = others[others.length - 1];
  const rootGone = others.some(x => x.kind === 'root');
  const target = P[n];
  if (top.kind === 'cover') {
    if (rootGone) { resetStack(S.tab); await switchTabUI(HOME, {motion: false}); }
    else if (others.some(x => x.kind === 'push')) instantPopTo(S.tab, target.kind === 'push' ? target.depth : 0);
    await dismissCover({animate});
    return;
  }
  if (rootGone) {
    // Back landed on the base entry (#/puzzles): that is the Puzzles root, so its remembered pushes go too
    // (otherwise the projection would need new entries the user never navigated to).
    resetStack(S.tab);
    resetStack(HOME);
    await switchTabUI(HOME, {motion: animate});
    return;
  }
  await popStack(S.tab, target.kind === 'push' ? target.depth : 0, {animate});
}
function instantPopTo(tab, depth) {
  const st = S.stacks[tab];
  st.splice(depth + 1).forEach(e => e.scr && unmountScreen(e.scr, {save: false}));
}
function resetStack(tab) { instantPopTo(tab, 0); }

async function popStack(tab, depth, {animate = true, v0 = 0} = {}) {
  const st = S.stacks[tab];
  if (st.length - 1 <= depth) return;
  const topE = st[st.length - 1];
  const target = st[depth];
  const middle = st.slice(depth + 1, -1);
  st.length = depth + 1;
  middle.forEach(e => e.scr && unmountScreen(e.scr, {save: true}));
  const topScr = topE.scr;
  const under = target.scr || await ensureScreen(target, {before: topScr ? topScr.el : null, z: depth + 1, transition: 'pop', restore: true, under: false});
  if (under) {
    under.el.removeAttribute('data-under');
    under.el.style.zIndex = String(depth + 1);
    under.ctx.transition = mkTransition('pop');
  }
  if (topScr) setVisible(topScr, false);
  syncVisibility();
  if (animate && topScr && tab === S.tab) await animPop(topScr, under, {v0});
  else clearInline(under);
  // Focus was on the popped screen (its back button): return it to what opened that screen, else the screen.
  const refocus = tab === S.tab && !S.cover && topScr && focusIsIn(topScr.el) && under && !under.dead;
  if (topScr) unmountScreen(topScr, {save: false});
  if (refocus) {
    const tr = [topE, ...middle].map(x => x.trigger).find(t => focusable(t) && under.el.contains(t));
    focusQuiet(tr || under.el);
  }
  refreshBackLabels();
}

// ============================================================================ Operations
async function stripOverlays({keepCover = false} = {}) {
  const sheetsN = S.sheets.length;
  const coverN = S.cover && !keepCover ? 1 : 0;
  const k = sheetsN + coverN;
  if (!k) return;
  S.sheets.splice(0).reverse().forEach(rec => rec.dismiss(false));
  if (coverN) await dismissCover({animate: false});
  if (S.n >= k) {
    const ev = await go(-k);
    S.n -= k;
    if (!ev) { const P = projection(); safeReplace(S.n, P[Math.min(S.n, P.length - 1)].path); }
  }
}

async function switchTabUI(T, {motion = true} = {}) {
  if (T === S.tab) return;
  finishTransitions();
  const st = S.stacks[T];
  const topE = st[st.length - 1];
  if (!topE.scr) await loadViewSafe(topE.route.view);
  const from = S.tab;
  saveLayerScroll(from);
  const fromTop = topOf(from).scr;
  // A link on one tab's screen that switches tabs: focus would be left in the hidden layer (then on <body>).
  const hadFocus = layerOf(from).contains(document.activeElement);
  setLayerHidden(layerOf(from), true);
  S.tab = T;
  setLayerHidden(layerOf(T), false);
  if (!topE.scr) {
    const m = mods.get(topE.route.view);
    buildScreen(topE, m || null, {z: st.length, transition: motion ? 'tab' : 'none', restore: false, err: m ? null : new Error('import failed')});
  } else {
    topE.scr.ctx.transition = mkTransition(motion ? 'tab' : 'none');
  }
  st.forEach((e, i) => { if (e.scr) { e.scr.el.style.zIndex = String(i + 1); if (e === topE) e.scr.el.removeAttribute('data-under'); else e.scr.el.setAttribute('data-under', ''); } });
  restoreLayerScroll(T);
  updateTabBar(T, {animate: motion});
  if (fromTop) setVisible(fromTop, false);
  syncVisibility();
  if (hadFocus && topE.scr) {
    const a = document.activeElement; // onShow may already have placed focus somewhere sensible
    if (!a || a === document.body || a.closest('.tab-layer[hidden]') || !a.getClientRects().length) focusQuiet(topE.scr.el);
  }
  if (motion && topE.scr) {
    // A hint of arrival only (.85→1): a deeper dip reads as the screen blinking on every tab tap.
    track([ui.animate(topE.scr.el, [{opacity: .85}, {opacity: 1}], {duration: 160, easing: EASE_OUT})]);
  }
}

async function setRootRoute(T, r) {
  const root = S.stacks[T][0];
  if (root.route.path === r.path) return;
  const same = root.route.view === r.view;
  root.route = r;
  root.savedTop = null;
  if (!root.scr) return;
  if (same) {
    applyRoute(root.scr, r);
    if (root.scr.visible) refresh(root.scr, 'params'); else markDirty(root.scr, 'params');
  } else {
    unmountScreen(root.scr, {save: false});
  }
}

async function showTop() {
  const st = S.stacks[S.tab];
  const top = st[st.length - 1];
  setLayerHidden(layerOf(S.tab), false);
  if (!top.scr) await ensureScreen(top, {z: st.length, restore: true, transition: 'none'});
  st.forEach((e, i) => {
    if (!e.scr) return;
    e.scr.el.style.zIndex = String(i + 1);
    if (e === top) e.scr.el.removeAttribute('data-under'); else e.scr.el.setAttribute('data-under', '');
  });
  syncVisibility();
}

function evict(tab) {
  const st = S.stacks[tab];
  for (let i = 1; i < st.length - 2; i++) if (st[i].scr) unmountScreen(st[i].scr, {save: true});
}

const focusQuiet = el => { if (!el) return; try { el.focus({preventScroll: true}); } catch (_) { try { el.focus(); } catch (_) {} } };
const focusable = el => !!(el && el.isConnected && typeof el.focus === 'function' && !el.closest('[inert], [hidden], [data-under]'));
const focusIsIn = el => { const a = document.activeElement; return !a || a === document.body || (!!el && el.contains(a)); };

async function pushRoute(r, {morphRect, addEntry = true} = {}) {
  await stripOverlays();
  const tab = S.tab;
  const st = S.stacks[tab];
  // A second tap on the same link (queued behind the first push) never pushes the same screen twice.
  if (st[st.length - 1].route.path === r.path) return;
  const outE = st[st.length - 1];
  if (!outE.scr) await ensureScreen(outE, {z: st.length, restore: true});
  const {v, err} = await loadViewSafe(r.view);
  if (isKeepRoute(r) && !available()) return goRoot(parseRoute(ROOTS[HOME]));
  finishTransitions();
  if (st[st.length - 1].route.path === r.path) return;
  const e = newEntry(r, tab, 'push');
  const out = outE.scr;
  // Remember what opened this screen, so popping it returns focus there.
  if (out && out.el.contains(document.activeElement)) e.trigger = document.activeElement;
  st.push(e);
  const scr = buildScreen(e, v, {z: st.length, transition: 'push', morphFrom: morphRect || null, restore: false, err});
  if (addEntry) pushEntry(r.path); else S.n++;
  evict(tab);
  syncVisibility();
  // Avatar morph: the view calls ui.morph(ctx.transition.morphFrom, heroEl) in mount (already ran above).
  const hadFocus = out && out.el.contains(document.activeElement);
  await animPush(scr, out);
  if (hadFocus && !scr.dead) focusQuiet(scr.el);
}

// A link to the root route a tab already shows (Record of the day to the record League has in focus,
// a profile's "Nemesis" link to the pair Matchup shows) is still a navigation: the root starts at the top again
// and its view gets update(ctx) with reason 'params' (same ctx.path), so it can re-run deep-link behavior.
async function goRoot(r) {
  if (swNew && !typing()) { updateReload(r.path); return; }
  await stripOverlays();
  const T = r.tab;
  const root = S.stacks[T][0];
  const again = root.route.path === r.path && !!root.scr;
  if (T === S.tab) {
    const popping = S.stacks[T].length > 1;
    if (again && popping) root.scr.el.scrollTop = 0; // hidden under the pushed screens: reset before the pop
    if (popping) await popStack(T, 0, {animate: true});
    await setRootRoute(T, r);
    if (!topOf(T).scr) await showTop();
    if (again && root.scr && !root.scr.dead) {
      if (!popping && root.scr.el.scrollTop > 0) root.scr.el.scrollTo({top: 0, behavior: ui.RM ? 'auto' : 'smooth'});
      if (root.scr.visible) refresh(root.scr, 'params'); else markDirty(root.scr, 'params');
    }
    await rebuildHistory();
    return;
  }
  resetStack(T);
  await setRootRoute(T, r);
  if (again && root.scr) { root.savedTop = 0; markDirty(root.scr, 'params'); } // applied when the tab shows
  await switchTabUI(T, {motion: true});
  await rebuildHistory();
}

function buildCover(r, v, err, transition) {
  const e = newEntry(r, r.tab, 'cover');
  const scrim = document.createElement('div');
  scrim.className = 'cover-scrim';
  const wrap = document.createElement('div');
  wrap.className = 'cover';
  $('covers').append(scrim, wrap);
  e.coverEl = wrap; e.scrimEl = scrim;
  S.cover = e;
  buildScreen(e, v, {container: wrap, transition, restore: false, err});
  $('stage').inert = true;
  $('tabbar').inert = true;
  return e;
}
// Covers take focus (the stage and tab bar go inert under them) and give it back to the trigger on dismiss.
function focusCover(e) {
  if (e && e.scr && !e.coverEl.contains(document.activeElement)) focusQuiet(e.scr.el);
}
async function openCover(r, {dir, addEntry = true} = {}) {
  if (S.cover && S.cover.route.tab === r.tab && (!r.base || topOf(r.tab).route.path === r.base)) return swapCover(r, {dir});
  const trigger = document.activeElement;
  await stripOverlays();
  if (S.tab !== r.tab) { await switchTabUI(r.tab, {motion: false}); await rebuildHistory(); }
  if (r.base && topOf(r.tab).route.path !== r.base) {
    resetStack(r.tab);
    S.stacks[r.tab].push(newEntry(parseRoute(r.base), r.tab, 'push'));
    await showTop();
    await rebuildHistory();
  }
  const {v, err} = await loadViewSafe(r.view);
  if (isKeepRoute(r) && !available()) return goRoot(parseRoute(ROOTS[HOME]));
  finishTransitions();
  const e = buildCover(r, v, err, 'cover');
  e.trigger = trigger && trigger !== document.body ? trigger : null;
  if (addEntry) pushEntry(r.path); else S.n++;
  syncVisibility();
  focusCover(e);
  await animCoverIn(e.coverEl, e.scrimEl);
}
async function dismissCover({animate = true} = {}) {
  const c = S.cover;
  if (!c) return;
  S.cover = null;
  const hadFocus = focusIsIn(c.coverEl);
  $('stage').inert = false;
  $('tabbar').inert = false;
  const top = topOf(S.tab);
  if (!top.scr) await ensureScreen(top, {z: S.stacks[S.tab].length, restore: true});
  if (c.scr) setVisible(c.scr, false);
  syncVisibility();
  if (animate) await animCoverOut(c.coverEl, c.scrimEl);
  if (c.scr) unmountScreen(c.scr, {save: false});
  c.coverEl.remove();
  c.scrimEl.remove();
  if (hadFocus && !S.cover && !ui.sheetCount()) {
    const vis = visibleScreen();
    focusQuiet(focusable(c.trigger) ? c.trigger : vis && vis.el);
  }
}
async function swapCover(r, {dir} = {}) {
  const c = S.cover;
  const old = c.scr;
  const {v, err} = await loadViewSafe(r.view);
  if (isKeepRoute(r) && !available()) return goRoot(parseRoute(ROOTS[HOME]));
  finishTransitions();
  const oldView = c.route.view;
  c.route = r;
  c.scr = null;
  const inc = buildScreen(c, v, {container: c.coverEl, z: 2, transition: 'swap', restore: false, err});
  const k = projection().findIndex(x => x.entry === c);
  if (k === S.n) safeReplace(k, r.path);
  if (old) { old.el.style.zIndex = '1'; setVisible(old, false); }
  syncVisibility();
  const d = dir || (r.view === 'run' && oldView === 'results' ? -1 : 1);
  await animSwap(old, inc, d);
  if (old && old.el.contains(document.activeElement) && !inc.dead) focusQuiet(inc.el);
  if (old) unmountScreen(old, {save: false});
  inc.el.style.zIndex = '1';
}

async function opReplace(scr, path, {dir} = {}) {
  const r = parseRoute(path);
  if (!r) return;
  const e = scr.entry;
  if (e.scr !== scr || scr.dead) return;
  if (r.view === e.route.view) {
    const same = r.path === e.route.path;
    e.route = r;
    applyRoute(scr, r);
    const k = projection().findIndex(x => x.entry === e);
    if (k === S.n) safeReplace(k, r.path);
    if (!same) { if (scr.visible) refresh(scr, 'params'); else markDirty(scr, 'params'); }
    refreshBackLabels();
    return;
  }
  if (e.kind === 'cover') return swapCover(r, {dir});
  // Different view in a tab stack: swap in place with the inner-swap motion.
  const {v, err} = await loadViewSafe(r.view);
  if (e.scr !== scr) return;
  e.route = r;
  e.scr = null;
  const z = +scr.el.style.zIndex || 1;
  const inc = buildScreen(e, v, {z: z + 1, transition: 'swap', restore: false, err, container: scr.el.parentNode});
  const k = projection().findIndex(x => x.entry === e);
  if (k === S.n) safeReplace(k, r.path);
  setVisible(scr, false);
  syncVisibility();
  await animSwap(scr, inc, dir || 1);
  if (scr.el.contains(document.activeElement) && !inc.dead) focusQuiet(inc.el);
  unmountScreen(scr, {save: false});
  inc.el.style.zIndex = String(z);
  refreshBackLabels();
}

/** Deep link (cold boot, hand-edited hash, unknown history entry): rebuild the projection without animation. */
async function deepLink(hash, {warm = false} = {}) {
  let r = parseRoute(hash);
  if (!r) { r = parseRoute(ROOTS[HOME]); ui.toast(BAD_LINK); }
  S.sheets.splice(0).reverse().forEach(rec => rec.dismiss(false));
  if (S.cover) await dismissCover({animate: false});
  let T;
  if (r.open === 'root') {
    T = r.tab;
    resetStack(T);
    await setRootRoute(T, r);
  } else if (r.open === 'push') {
    T = warm && r.view !== 'realm' ? S.tab : r.home;
    resetStack(T);
    S.stacks[T].push(newEntry(r, T, 'push'));
  } else {
    T = r.tab;
    if (r.base) {
      resetStack(T);
      S.stacks[T].push(newEntry(parseRoute(r.base), T, 'push'));
    }
  }
  if (T !== S.tab) await switchTabUI(T, {motion: false});
  await showTop();
  if (isKeepRoute(r) && !available()) return deepLink(ROOTS[HOME]);
  if (r.open === 'cover') {
    const {v, err} = await loadViewSafe(r.view);
    if (isKeepRoute(r) && !available()) return deepLink(ROOTS[HOME]);
    buildCover(r, v, err, 'none');
    const c = S.cover;
    c.scrimEl.style.opacity = '.4';
    syncVisibility();
    focusCover(c);
  }
  const P = projection();
  safeReplace(0, P[0].path);
  for (let i = 1; i < P.length; i++) { try { history.pushState({gg: 1, n: i}, '', '#' + P[i].path); } catch (_) {} }
  S.n = P.length - 1;
  updateTabBar(S.tab, {animate: false});
}

async function opBack({animate = true} = {}) {
  if (S.n <= 0) {
    const P = projection();
    if (P.length > 1) { await popTo(P.length - 2, {animate}); S.n = 0; safeReplace(0, projection()[0].path); }
    return;
  }
  const ev = await go(-1);
  if (ev) return handlePop(ev.state, location.hash, {animate});
  await popTo(S.n - 1, {animate});
  const P = projection();
  safeReplace(S.n, P[Math.min(S.n, P.length - 1)].path);
}

// ============================================================================ Public navigation API
let routeIntent = 0;
function newRouteIntent() { routeIntent++; requestedTab = null; }
/** Navigate: tab-root routes switch tabs (resetting that stack), 'any' routes push, covers open over their route's tab.
 *  opts.morphFrom: the tapped avatar element (flies to the new screen's [data-morph] element). */
export function nav(path, o = {}) {
  newRouteIntent();
  const morphRect = o.morphFrom && o.morphFrom.getBoundingClientRect ? o.morphFrom.getBoundingClientRect() : null;
  return run(async () => {
    const r = parseRoute(path);
    if (!r) { ui.toast(BAD_LINK); return; }
    if (r.open === 'cover') return openCover(r, o);
    if (r.open === 'root') return goRoot(r);
    if (r.view === 'realm' && S.tab !== r.tab) { await switchTabUI(r.tab, {motion: false}); await rebuildHistory(); }
    return pushRoute(r, {morphRect});
  });
}
/** UI back: history.back() through the op queue. */
export function back(o) { newRouteIntent(); return run(() => opBack(o)); }
function replaceFrom(scr, path, o) { newRouteIntent(); return run(() => opReplace(scr, path, o || {})); }

ui._setHistory({
  pushOverlay(rec) {
    run(() => {
      if (rec.state !== 'open') return;
      S.sheets.push(rec);
      const P = projection();
      pushEntry(P[P.length - 1].path);
    });
    return rec;
  },
  // Closes THIS sheet (and any sheet opened over it), not just the topmost one.
  back(rec) {
    return run(async () => {
      const i = S.sheets.indexOf(rec);
      if (i < 0) { if (rec && rec.dismiss) rec.dismiss(true); return; } // its history entry was never pushed
      const depth = S.sheets.length - i;
      const ev = await go(-depth);
      if (ev) return handlePop(ev.state, location.hash);
      await popTo(S.n - depth);
      safeReplace(S.n, projection()[S.n].path);
    });
  }
});

// ============================================================================ Tab bar
let indX = null, indAnim = null;
function moveIndicator(btn, animate) {
  const ind = $('tabbar').querySelector('.tab-ind');
  if (!btn || !ind) return;
  // The pill covers its tab (components.css: the floating bar's tabs share its width evenly).
  const x = btn.offsetLeft;
  ind.style.width = btn.offsetWidth + 'px';
  // Start from where the pill is on screen (mid-animation on quick successive taps), not from the last target.
  let from = indX;
  if (indAnim) {
    try { from = new DOMMatrixReadOnly(getComputedStyle(ind).transform).m41; } catch (_) {}
    indAnim.cancel();
    indAnim = null;
  }
  indX = x;
  ind.style.transform = `translateX(${x}px)`;
  ind.classList.add('is-ready');
  if (animate && from != null && Math.abs(from - x) > .5) {
    const a = ui.animate(ind, [{transform: `translateX(${from}px)`}, {transform: `translateX(${x}px)`}], {spring: 'snappy'});
    indAnim = a;
    const clear = () => { if (indAnim === a) indAnim = null; };
    a.finished.then(clear, clear);
  }
}
// The bar scrolls sideways when it holds more tabs than fit (five across): keep the current tab in view, and fade the
// edge that has more tabs past it.
function revealTab(btn, animate) {
  const bar = $('tabbar');
  if (!btn || bar.scrollWidth <= bar.clientWidth + 1) return;
  const l = btn.offsetLeft, r = l + btn.offsetWidth;
  let x = null;
  if (l < bar.scrollLeft) x = l;
  else if (r > bar.scrollLeft + bar.clientWidth) x = r - bar.clientWidth;
  if (x != null) bar.scrollTo({left: x, behavior: animate && !ui.RM ? 'smooth' : 'auto'});
}
function tabFades() {
  const bar = $('tabbar');
  const max = bar.scrollWidth - bar.clientWidth;
  bar.classList.toggle('has-more-l', max > 1 && bar.scrollLeft > 1);
  bar.classList.toggle('has-more-r', max > 1 && bar.scrollLeft < max - 1);
}
// First visits: the bar glides over to its last tabs and back, once the app is free (not under the welcome picker, a
// cover or a sheet), so a newcomer sees there is more past the edge. Shown on up to HINT_MAX launches, never again
// once the bar has been swiped or a tab past the edge opened.
const HINT_KEY = 'gg-tab-hint', HINT_MAX = 2;
function hintDone() { ui.lsSet(HINT_KEY, String(HINT_MAX)); }
function tabHint() {
  const bar = $('tabbar');
  const n = Number(ui.lsGet(HINT_KEY)) || 0;
  if (n >= HINT_MAX) return;
  let tries = 0, gone = false;
  // A swipe of the bar (or a tab past the edge) means they have found it.
  bar.addEventListener('touchstart', () => { gone = true; }, {once: true, passive: true});
  const wait = () => {
    if (gone || ++tries > 120) return;
    const max = bar.scrollWidth - bar.clientWidth;
    if (max <= 1 || bar.scrollLeft > 1) { if (bar.scrollLeft > 1) hintDone(); return; }
    if (document.hidden || bar.inert || bar.closest('[inert]') || S.cover || S.sheets.length) { setTimeout(wait, 1000); return; }
    ui.lsSet(HINT_KEY, String(n + 1));
    if (ui.RM) return; // reduced motion: the half tab and the fade still say it
    const snap = bar.style.scrollSnapType;
    bar.style.scrollSnapType = 'none'; // snapping would cut the glide short
    bar.scrollTo({left: max, behavior: 'smooth'});
    setTimeout(() => {
      if (!gone) bar.scrollTo({left: 0, behavior: 'smooth'});
      setTimeout(() => { bar.style.scrollSnapType = snap; }, 600);
    }, 1100);
  };
  setTimeout(wait, 1200);
}
function updateTabBar(T, {animate = true} = {}) {
  let target = null;
  $('tabbar').querySelectorAll('.tab').forEach(b => {
    if (b.dataset.tab === T) { b.setAttribute('aria-current', 'page'); target = b; } else b.removeAttribute('aria-current');
  });
  moveIndicator(target, animate);
  revealTab(target, animate);
  if (target && target.offsetLeft + target.offsetWidth > $('tabbar').clientWidth) hintDone();
  if (animate && target) {
    ui.animate(target.querySelector('.tab-ic'), [{transform: 'scale(1)'}, {transform: 'scale(.86)', offset: .35}, {transform: 'scale(1)'}], {duration: 360, easing: 'ease-out'});
    ui.haptic('selection');
  }
}
// ============================================================================ Tab badges
// A 6 px tint dot on a tab icon: Puzzles while today's puzzles aren't finished, Pick'em while this week has open (not
// kicked off) games you haven't submitted a pick for or drafts you haven't submitted, unless you have locked in (its
// label says which: badgeText(); on a cold open it goes by the week this phone last saw), Matchup while MOTW voting is
// open and you haven't voted. Each of those tabs'
// root view modules exports badge() → boolean: cheap, reading only what that module (or a subscription it already
// runs) holds, never a request of its own. A module not imported yet counts as no dot, except Puzzles: until
// puzzles.json is in (a cold open on another tab loads it at idle) its dot comes from the Daily itself, then from what
// this phone showed today (gg-ring, same local date), so it never flashes a wrong state.
// Polled after every navigation, on the Daily's events, on 'me' and 'data', every 30 s while the page is visible, when
// a view module finishes loading, and whenever a view dispatches a 'gg:badge' event (on any node, or window).
const BADGE_TABS = ['puzzles', 'pickem', 'matchup', 'lay'];
const RING_KEY = 'gg-ring'; // {date, parts, left}: also read by the Puzzles screen for its loading state
const ringDate = () => new Date().toDateString();
function cachedRing() {
  try {
    const v = JSON.parse(ui.lsGet(RING_KEY) || 'null');
    return v && v.date === ringDate() && Array.isArray(v.parts) && v.parts.length >= 1 && v.parts.length <= 5 ? v : null;
  } catch (_) { return null; }
}
const dailyReady = () => daily.status === 'ready' && !!daily.DAY;
// Puzzles left today: from the Daily once loaded, else the cached count, else null (unknown).
function puzzlesLeft() {
  if (dailyReady()) return daily.STEPS.filter(s => !s.done()).length;
  const c = cachedRing();
  return c && typeof c.left === 'number' ? c.left : null;
}
// Each arc's fill (points / max, gold when perfect, done-with-zero): the cache the Puzzles screen reads before load.
function cacheRing() {
  if (!dailyReady() || daily.DEV_DAY != null) return; // a dev ?day= preview never caches under the real date
  try { if (daily.dateOf(daily.PNUM).toDateString() !== ringDate()) return; } catch (_) { return; } // past midnight, not reloaded yet
  const parts = daily.STEPS.map(s => {
    const done = s.done(), p = s.pts();
    return {frac: Math.min(1, p / s.max), perfect: p === s.max, doneZero: done && p === 0};
  });
  const v = JSON.stringify({date: ringDate(), parts, left: daily.STEPS.filter(s => !s.done()).length});
  if (ui.lsGet(RING_KEY) !== v) ui.lsSet(RING_KEY, v);
}
function badgeOf(T) {
  if (T === 'puzzles' && !dailyReady()) { const l = puzzlesLeft(); return l != null && l > 0; }
  const ns = modNS.get(TAB_VIEW[T]);
  if (ns && typeof ns.badge === 'function') {
    try { return !!ns.badge(); } catch (e) { console.error(e); }
  }
  if (T === 'puzzles') { const l = puzzlesLeft(); return l != null && l > 0; }
  return false;
}
function badgeLabel(T, on) {
  const base = TAB_TITLES[T];
  if (T === 'puzzles') {
    const l = puzzlesLeft();
    if (l === 0 && !on) return `${base}, all done`;
    if (on) return l ? `${base}, ${l === 1 ? '1 puzzle' : l + ' puzzles'} left` : `${base}, not finished`;
    return base;
  }
  if (!on) return base;
  if (T === 'pickem') {
    // The module says why (drafts not submitted, or games to pick) once it has loaded.
    const ns = modNS.get(TAB_VIEW[T]);
    let why = '';
    try { why = ns && typeof ns.badgeText === 'function' ? ns.badgeText() : ''; } catch (e) { console.error(e); }
    return `${base}, ${why || 'games to pick'}`;
  }
  if (T === 'lay') return `${base}, new`;
  return T === 'matchup' ? `${base}, vote open` : base;
}
let badgeQueued = false;
function updateBadges() {
  badgeQueued = false;
  const bar = $('tabbar');
  if (!bar) return;
  cacheRing();
  BADGE_TABS.forEach(T => {
    const btn = bar.querySelector(`.tab[data-tab="${T}"]`);
    const dot = btn && btn.querySelector('.tab-dot');
    if (!dot) return;
    const on = badgeOf(T);
    const label = badgeLabel(T, on);
    // The home screen's app icons (views/puzzles.js appsHTML) carry the same dots and names.
    document.querySelectorAll(`.hm-app[data-go-tab="${T}"]`).forEach(a => {
      const d = a.querySelector('.hm-dot');
      if (a.getAttribute('aria-label') !== label) a.setAttribute('aria-label', label);
      if (d && d.hidden !== !on) d.hidden = !on;
    });
    if (btn.getAttribute('aria-label') !== label) btn.setAttribute('aria-label', label);
    if (dot.hidden !== !on) {
      dot.hidden = !on;
      // A dot that appears while you look pops in (a small bouncy scale); one that goes simply goes.
      if (on && !document.hidden && !ui.RM && bar.dataset.badged) ui.animate(dot, [{transform: 'scale(0)'}, {transform: 'scale(1)'}], {spring: 'bouncy'});
    }
  });
  bar.dataset.badged = '1';
}
/** Recompute the tab badges soon (coalesced: any number of calls in one task costs one pass). */
function queueBadges() {
  if (badgeQueued) return;
  badgeQueued = true;
  setTimeout(updateBadges, 0);
}
// Re-tap runs as a queued op: during a push/pop it waits for that op (the tap already finish()ed the motion),
// then acts on the settled stack. With an idle queue it runs synchronously, so focusSearch stays inside the tap.
function retap(T) { return run(() => doRetap(T)); }
async function doRetap(T) {
  if (T !== S.tab || S.cover || S.sheets.length) return;
  const st = S.stacks[T];
  if (st.length > 1) {
    const depth = st.length - 1;
    const ev = await go(-depth);
    if (ev) return handlePop(ev.state, location.hash);
    await popTo(S.n - depth);
    safeReplace(S.n, projection()[S.n].path);
    return;
  }
  const scr = st[0].scr;
  if (!scr) return;
  if (scr.el.scrollTop > 2) { scr.el.scrollTo({top: 0, behavior: ui.RM ? 'auto' : 'smooth'}); return; }
  // At the top already: a root with a search field (Draft's player search) focuses it.
  const ns = modNS.get(st[0].route.view);
  try {
    if (ns && typeof ns.focusSearch === 'function') ns.focusSearch(scr.ctx);
    else if (T === 'draft' && scr.view && scr.view.onAction) scr.view.onAction('focus-search', scr.ctx);
  } catch (e) { console.error(e); }
}
/** Opens tab T (a tap, a scrub along the bar or a swipe across a screen); resolves once it shows. motion: the tab's
 *  own arrival fade (a swipe brings its own slide). */
function goTab(T, {motion = true, canCommit = null} = {}) {
  if (swNew && !typing()) { updateReload(topOf(T).route.path); return Promise.resolve(); } // a new version: swap it in here
  finishTransitions();
  return run(async () => {
    if (canCommit && !canCommit()) return;
    if (T === S.tab) return;
    await stripOverlays();
    await switchTabUI(T, {motion});
    await rebuildHistory();
  });
}
function setupTabBar() {
  const bar = $('tabbar');
  bar.addEventListener('click', e => {
    const b = e.target.closest('.tab');
    if (!b) return;
    if (performance.now() - scrubEnd < 450) return; // the click a scrub's release makes
    const T = b.dataset.tab;
    if (T === S.tab && !sliding && !pager.on && !(swNew && !typing())) { finishTransitions(); retap(T); return; }
    slideTo(T);
  });
  setupScrub(bar);
  updateTabBar(S.tab, {animate: false});
  tabFades();
  tabHint();
  bar.addEventListener('scroll', tabFades, {passive: true});
  // A mouse wheel (desktop) scrolls the bar sideways too.
  bar.addEventListener('wheel', e => {
    if (bar.scrollWidth <= bar.clientWidth + 1 || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    e.preventDefault();
    bar.scrollBy({left: e.deltaY});
  }, {passive: false});
  updateBadges();
  daily.subscribe(t => { if (t === 'progress' || t === 'ready' || t === 'newday' || t === 'error') queueBadges(); });
  data.subscribe(t => { if (t === 'me' || t === 'data') queueBadges(); });
  addEventListener('gg:badge', queueBadges, true); // capture on window: sees it dispatched on any node, bubbling or not
  setInterval(() => { if (!document.hidden) queueBadges(); }, 30e3);
  addEventListener('resize', () => {
    const cur = bar.querySelector('.tab[aria-current="page"]');
    if (cur) { moveIndicator(cur, false); revealTab(cur, false); }
    tabFades();
    const v = visibleScreen();
    if (v) { checkNavHeight(v); fitNavTitle(v); }
  }, {passive: true});
}

// ============================================================================ Pager: the tabs side by side
// Tabs change like switching apps on an iPhone: the screens become cards (a little smaller, round-cornered, a gap and
// a shadow between them, a dim backdrop behind), slide across, and the one that lands grows back to the full screen.
// Both tab gestures (a swipe across a screen, a drag along the tab bar) pan the cards: at position pos (a tab's index,
// fractional between two) and card scale s, tab k's layer sits (k - pos) card-widths across, so the tabs either side
// of pos show and the rest stay hidden. A tab coming into view is shown and its screen built (its view loaded first if
// need be). settle() glides to a tab as it grows back, switches to it and puts every layer back.
const CARD = {dip: .045, gap: 14};
/** A tab's layer as a card: x across (px) at scale s (1: the whole screen, square-cornered, no shadow). */
function cardAt(layer, x, s) {
  layer.style.transform = `translate3d(${x}px, 0, 0) scale(${s})`;
}
function prepareCard(layer) {
  layer.classList.add('is-tab-card'); layer.style.willChange = 'transform';
}
function uncard(layer) {
  layer.style.transform = layer.style.willChange = ''; layer.classList.remove('is-tab-card');
}
/** The distance between two cards' centres at scale s on a stage w wide. */
const cardStep = (w, s) => w * s + CARD.gap * Math.min(1, (1 - s) / .05);
const pager = {
  on: null,
  begin() {
    if (this.on) return this.on;
    const ci = TABS.indexOf(S.tab), cur = layerOf(S.tab);
    const bar = $('tabbar'), ind = bar.querySelector('.tab-ind');
    const offsets = [...bar.querySelectorAll('.tab:not([hidden])')].map(b => b.offsetLeft);
    const w = $('stage').clientWidth;
    prepareCard(cur);
    if (indAnim) { indAnim.cancel(); indAnim = null; }
    $('stage').classList.add('is-cards');
    this.on = {ci, entry: topOf(S.tab), intent: routeIntent, pos: ci, s: 1, w, ind, offsets, shown: new Set([ci]), raf: 0, inputRaf: 0, pending: null};
    ui.busy.inc();
    return this.on;
  },
  reveal(k) {
    const T = TABS[k], layer = layerOf(T), e = topOf(T), P = this.on;
    const build = () => {
      if (!e.scr) ensureScreenSync(e, {z: S.stacks[T].length, restore: true, transition: 'none'});
      if (e.scr) e.scr.el.removeAttribute('data-under');
      restoreLayerScroll(T);
    };
    prepareCard(layer);
    cardAt(layer, (k - P.pos) * cardStep(P.w, P.s), P.s);
    setLayerHidden(layer, false);
    if (e.scr || mods.has(e.route.view)) build();
    else loadView(e.route.view).then(() => { if (this.on === P && P.shown.has(k)) build(); }, () => {});
  },
  hide(k) {
    const layer = layerOf(TABS[k]);
    uncard(layer);
    if (TABS[k] !== S.tab) setLayerHidden(layer, true);
  },
  show(pos, s = this.on && this.on.s) {
    const P = this.on;
    if (!P) return;
    P.pos = pos; P.s = s;
    const want = new Set([Math.floor(pos), Math.ceil(pos)].filter(k => k >= 0 && k < TABS.length));
    P.shown.forEach(k => { if (!want.has(k) && k !== P.ci) { this.hide(k); P.shown.delete(k); } });
    want.forEach(k => { if (!P.shown.has(k)) { P.shown.add(k); this.reveal(k); } });
    const step = cardStep(P.w, s);
    P.shown.forEach(k => cardAt(layerOf(TABS[k]), (k - pos) * step, s));
  },
  // Coalesce fast touch events to one compositor update per display frame.
  move(pos, s, pill = false) {
    const P = this.on;
    if (!P) return;
    P.pending = {pos, s, pill};
    if (P.inputRaf) return;
    P.inputRaf = requestAnimationFrame(() => {
      P.inputRaf = 0;
      if (this.on !== P || !P.pending) return;
      const next = P.pending; P.pending = null;
      this.show(next.pos, next.s);
      if (next.pill) this.pill(next.pos);
    });
  },
  /** Indicator geometry is captured before gesture styles are written. */
  pill(pos) {
    const {ind, offsets} = this.on;
    if (!ind || !offsets.length) return;
    const p = Math.max(0, Math.min(offsets.length - 1, pos)), a = Math.floor(p), b = Math.ceil(p);
    indX = offsets[a] + (offsets[b] - offsets[a]) * (p - a);
    ind.style.transform = `translateX(${indX}px)`;
  },
  /** Glides to tab index k as the cards grow back to the full screen, opens it and puts every layer back. */
  async settle(k) {
    const P = this.on;
    if (!P) return;
    cancelAnimationFrame(P.raf);
    cancelAnimationFrame(P.inputRaf);
    if (P.pending) { this.show(P.pending.pos, P.pending.s); P.pending = null; }
    const from = P.pos, s0 = P.s, to = k, ms = ui.RM ? 1 : Math.min(300, 190 + 100 * Math.abs(to - from));
    moveIndicator($('tabbar').querySelector(`.tab[data-tab="${TABS[k]}"]`), true);
    await new Promise(res => {
      const t0 = performance.now();
      const finish = () => {
        cancelAnimationFrame(P.raf);
        document.removeEventListener('visibilitychange', hidden);
        removeEventListener('resize', finish);
        res();
      };
      const hidden = () => { if (document.hidden) finish(); };
      document.addEventListener('visibilitychange', hidden);
      addEventListener('resize', finish, {once: true});
      const step = now => {
        const t = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - t, 3);
        // The card lands, then fills the screen (the growing back trails the slide a little).
        this.show(from + (to - from) * e, s0 + (1 - s0) * Math.pow(t, 1.6));
        if (t < 1 && !document.hidden) P.raf = requestAnimationFrame(step); else finish();
      };
      if (document.hidden) finish(); else P.raf = requestAnimationFrame(step);
    });
    this.show(to, 1);
    const canCommit = () => routeIntent === P.intent && S.tab === TABS[P.ci] && topOf(S.tab) === P.entry && !S.cover && !S.sheets.length;
    try { if (TABS[k] !== S.tab && canCommit()) await goTab(TABS[k], {motion: false, canCommit}); } finally {
      P.shown.forEach(i => this.hide(i));
      const cur = layerOf(S.tab);
      uncard(cur);
      setLayerHidden(cur, false);
      $('stage').classList.remove('is-cards');
      this.on = null;
      ui.busy.dec();
      syncHomeChrome(visibleScreen()?.el);
      warmNeighbours(S.tab);
      drainTabRequest();
    }
  }
};
// Build adjacent root screens outside gestures, with cancelled work ignored after navigation.
let warmGeneration = 0;
function warmNeighbours(T) {
  const generation = ++warmGeneration, i = TABS.indexOf(T);
  [TABS[i - 1], TABS[i + 1]].filter(Boolean).forEach(t => {
    const e = topOf(t);
    let retries = 0;
    const prepare = () => {
      if (generation !== warmGeneration || S.tab !== T || topOf(t) !== e || e.scr || e.kind !== 'root') return;
      if (document.hidden) return;
      if (pager.on || sliding || qBusy || ui.busy.count) { if (++retries < 10) setTimeout(() => ui.onIdle(prepare), 200); return; }
      ensureScreenSync(e, {z: 1, restore: true, transition: 'none'});
      if (scrollMap.has(e.route.path)) e.savedTop = scrollMap.get(e.route.path);
    };
    loadView(e.route.view).then(() => ui.onIdle(prepare)).catch(() => {});
  });
}

// ============================================================================ Tap: switch to the tab
// A tapped tab comes in like the next app: the open screen shrinks to a card and slides off to the side away from the
// tapped icon as the tab's card slides in from that side, then grows back to fill the screen. A tab further than the
// next one comes straight in (the ones between are skipped). With reduced motion, a cover or a sheet open, or a new
// version waiting, it opens as before.
let sliding = null, requestedTab = null;
const TAB_MS = 240;
function drainTabRequest() {
  const T = requestedTab; requestedTab = null;
  if (T && T !== S.tab) slideTo(T);
}
function slideTo(T) {
  if (sliding || pager.on) { requestedTab = T; return sliding || Promise.resolve(); }
  if (ui.RM || pager.on || S.cover || S.sheets.length || (swNew && !typing()) || T === S.tab) return goTab(T);
  sliding = (async () => {
    finishTransitions();
    const fromTab = S.tab, fromEntry = topOf(fromTab), intent = routeIntent;
    const canCommit = () => routeIntent === intent && S.tab === fromTab && topOf(fromTab) === fromEntry && !S.cover && !S.sheets.length;
    const ci = TABS.indexOf(fromTab), dir = TABS.indexOf(T) > ci ? 1 : -1, e = topOf(T);
    moveIndicator($('tabbar').querySelector(`.tab[data-tab="${T}"]`), true);
    if (!e.scr) await loadViewSafe(e.route.view);
    // A second tap while the module loads replaces the first destination. Nothing has moved yet.
    if (requestedTab && requestedTab !== T) return;
    requestedTab = null;
    if (!canCommit()) return;
    if (!e.scr) ensureScreenSync(e, {z: S.stacks[T].length, restore: true, transition: 'none'});
    if (!e.scr) { await goTab(T, {canCommit}); return; } // its view didn't load: the plain switch shows its error
    e.scr.el.removeAttribute('data-under');
    const stage = $('stage'), cur = layerOf(S.tab), nxt = layerOf(T), w = stage.clientWidth;
    // Measure both screens in their resting positions, then fly the icons with the page (not after it).
    setLayerHidden(nxt, false);
    restoreLayerScroll(T);
    beginHomeTransition(fromEntry.scr?.el, e.scr.el, T, TAB_MS);
    prepareCard(cur); prepareCard(nxt);
    cardAt(nxt, dir * w + CARD.gap, 1);
    stage.classList.add('is-cards');
    ui.busy.inc();
    // Shrink, slide, grow: the cards dip to their smallest about a third of the way across. Quick (TAB_MS), so a tab
    // tap feels instant.
    await new Promise(res => {
      const t0 = performance.now();
      let raf = 0;
      const finish = () => {
        cancelAnimationFrame(raf);
        document.removeEventListener('visibilitychange', hidden);
        removeEventListener('resize', finish);
        res();
      };
      const hidden = () => { if (document.hidden) finish(); };
      document.addEventListener('visibilitychange', hidden);
      addEventListener('resize', finish, {once: true});
      const frame = now => {
        const t = ui.RM ? 1 : Math.min(1, (now - t0) / TAB_MS);
        const p = t * t * t * (t * (t * 6 - 15) + 10); // smootherstep: off gently, across, in gently
        const sc = 1 - CARD.dip * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.08)), .7);
        const step = cardStep(w, sc);
        cardAt(cur, -dir * p * step, sc);
        cardAt(nxt, dir * (1 - p) * step, sc);
        if (t < 1 && !document.hidden) raf = requestAnimationFrame(frame); else finish();
      };
      if (document.hidden) finish(); else raf = requestAnimationFrame(frame);
    });
    cardAt(cur, -dir * w, 1); cardAt(nxt, 0, 1);
    try {
      // A route, sheet or cover opened during the slide takes precedence over its older tap.
      if (canCommit()) await goTab(T, {motion: false, canCommit});
    } finally {
      uncard(cur); uncard(nxt);
      stage.classList.remove('is-cards');
      if (S.tab !== T) setLayerHidden(nxt, true);
      ui.busy.dec();
    }
  })().finally(() => {
    sliding = null;
    syncHomeChrome(visibleScreen()?.el);
    moveIndicator($('tabbar').querySelector(`.tab[data-tab="${S.tab}"]`), false);
    warmNeighbours(S.tab); drainTabRequest();
  });
  return sliding;
}

// ============================================================================ Scrub: drag along the tab bar
// A finger that slides along the floating bar drags the pill with it, and the pages pan along under it: the tab under
// the finger slides into view (a tick as each one is reached), and is the one that opens on release. A tap is still a
// tap (the bar's click).
let scrubEnd = 0;
function setupScrub(bar) {
  let g = null;
  const tabs = () => [...bar.querySelectorAll('.tab:not([hidden])')];
  const mark = btn => tabs().forEach(t => t.classList.toggle('is-scrub', t === btn));
  // The finger's place along the bar as a tab position: tab k's centre is k, fractional between centres.
  const posAt = (x, cs) => {
    if (x <= cs[0]) return 0;
    for (let k = 0; k < cs.length - 1; k++) if (x <= cs[k + 1]) return k + (x - cs[k]) / (cs[k + 1] - cs[k]);
    return cs.length - 1;
  };
  bar.addEventListener('pointerdown', e => {
    if (e.button > 0 || !e.isPrimary || S.cover || S.sheets.length || pager.on || sliding || running.size || qBusy) return;
    const buttons = tabs(), br = bar.getBoundingClientRect(), ind = bar.querySelector('.tab-ind');
    const centres = buttons.map(t => { const r = t.getBoundingClientRect(); return r.left + r.width / 2; });
    g = {id: e.pointerId, x0: e.clientX, on: false, k: -1, pages: S.stacks[S.tab].length === 1,
      centres, left: br.left, width: bar.clientWidth, ind, indWidth: ind?.offsetWidth || 0};
  });
  bar.addEventListener('pointermove', e => {
    if (!g || e.pointerId !== g.id) return;
    if (!g.on) {
      if (Math.abs(e.clientX - g.x0) < 8) return;
      g.on = true;
      try { bar.setPointerCapture(e.pointerId); } catch (_) {}
      bar.classList.add('is-scrubbing');
      if (indAnim) { indAnim.cancel(); indAnim = null; }
      TABS.forEach(t => loadView(topOf(t).route.view).catch(() => {}));
      if (g.pages) pager.begin();
    }
    const {ind, indWidth: w, width, left} = g;
    if (ind) {
      const pad = 5;
      indX = Math.max(pad, Math.min(width - pad - w, e.clientX - left - w / 2));
      ind.style.transform = `translateX(${indX}px)`;
    }
    const pos = posAt(e.clientX, g.centres), k = Math.round(pos);
    if (g.pages) pager.move(pos, 1 - CARD.dip * Math.min(1, Math.abs(e.clientX - g.x0) / 40)); // cards while the finger is down
    if (k !== g.k) { g.k = k; mark(tabs()[k]); ui.haptic('selection'); }
  });
  const end = e => {
    if (!g || e.pointerId !== g.id) return;
    const G = g;
    g = null;
    bar.classList.remove('is-scrubbing'); mark(null);
    if (!G.on) return;
    scrubEnd = performance.now();
    const k = e.type === 'pointercancel' || G.k < 0 ? TABS.indexOf(S.tab) : G.k;
    if (G.pages && pager.on) { pager.settle(k); return; }
    // A pushed screen (or a cover): no pages to pan; the tab opens as a tap would.
    moveIndicator(tabs()[k], true);
    if (TABS[k] !== S.tab) goTab(TABS[k]);
  };
  bar.addEventListener('pointerup', end);
  bar.addEventListener('pointercancel', end);
}

// ============================================================================ Swipe between tabs
// On a tab's first screen (nothing pushed, no cover or sheet), a sideways swipe pages to the next tab (swipe left) or
// the one before (right): the next tab's screen rides in beside the current one under the finger and the tab bar's
// pill slides along; let go past a third of the way (or with a flick) and it lands, else both slide back. Never from
// something that scrolls or swipes sideways itself (overflow-x, or touch-action pan-y / none: a view's own swipe), a
// field or control, the Two-Minute Drill's field while a play runs on it (its camera, or the dots moving), or the
// screen's edges (the browser's own back and forward). The rest of the Drill (its card, scoreboard and field between
// plays) swipes like any screen: nothing there drags.
const NO_SWIPE = 'input, textarea, select, [contenteditable="true"], [role="slider"], [data-no-swipe], [data-hscroll], .dr-field.is-anim, .dr-cam, #tabbar';
function ownsSideways(el, stop) {
  for (let n = el; n && n !== stop; n = n.parentElement) {
    const cs = getComputedStyle(n);
    if (cs.touchAction === 'pan-y' || cs.touchAction === 'none') return true;
    if (n.scrollWidth > n.clientWidth + 2 && (cs.overflowX === 'auto' || cs.overflowX === 'scroll')) return true;
  }
  return false;
}
function setupTabSwipe() {
  const stage = $('stage');
  let g = null;
  const vel = s => {
    if (s.length < 2) return 0;
    const a = s[0], b = s[s.length - 1];
    if (performance.now() - b[0] > 100) return 0;
    return b[0] > a[0] ? (b[1] - a[1]) / (b[0] - a[0]) : 0;
  };
  const blocker = e => { if (g && g.locked && e.cancelable) e.preventDefault(); };
  const release = () => stage.removeEventListener('touchmove', blocker, {passive: false});
  stage.addEventListener('touchstart', e => {
    if (g?.locked && pager.on) { const ci = g.P.ci; g = null; release(); pager.settle(ci); return; }
    g = null;
    release();
    if (e.touches.length !== 1 || S.cover || S.sheets.length || running.size || qBusy || pager.on || sliding) return;
    if (S.stacks[S.tab].length !== 1) return; // a pushed screen: its edge swipes back instead
    const t = e.touches[0], r = stage.getBoundingClientRect();
    if (t.clientX - r.left < 24 || r.right - t.clientX < 24) return;
    const el = e.target;
    if (!el || !el.closest || el.closest(NO_SWIPE) || ownsSideways(el, stage)) return;
    warmNeighbours(S.tab);
    g = {x0: t.clientX, y0: t.clientY, locked: false, x: 0, s: [[performance.now(), t.clientX]]};
    stage.addEventListener('touchmove', blocker, {passive: false});
  }, {passive: true});
  stage.addEventListener('touchmove', e => {
    if (!g) return;
    const t = e.touches[0];
    if (!t || e.touches.length !== 1) return;
    const dx = t.clientX - g.x0, dy = t.clientY - g.y0;
    if (!g.locked) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      if (Math.abs(dx) < Math.abs(dy) * 1.4 || pager.on) { g = null; release(); return; } // a scroll
      g.locked = true;
      g.P = pager.begin();
    }
    // The pages follow the finger; past the first or last tab they only give a little.
    const ci = g.P.ci, last = TABS.length - 1;
    let pos = ci - dx / g.P.w;
    if (pos < 0) pos *= .25; else if (pos > last) pos = last + (pos - last) * .25;
    g.x = dx;
    pager.move(pos, ui.RM ? 1 : 1 - CARD.dip * Math.min(1, Math.abs(dx) / 90), true);
    const now = performance.now();
    g.s.push([now, t.clientX]);
    while (g.s.length > 2 && now - g.s[0][0] > 100) g.s.shift();
  }, {passive: true});
  const end = e => {
    release();
    if (!g) return;
    const G = g;
    g = null;
    if (!G.locked || !pager.on) return;
    const v = vel(G.s), P = pager.on, dir = G.x < 0 ? 1 : -1, to = P.ci + dir;
    const ok = to >= 0 && to < TABS.length;
    const commit = e.type !== 'touchcancel' && ok && (Math.abs(G.x) > P.w / 3 || (Math.abs(G.x) > 30 && Math.abs(v) > .4 && Math.sign(v) === Math.sign(G.x)));
    if (commit) ui.haptic('selection');
    pager.settle(commit ? to : P.ci);
  };
  stage.addEventListener('touchend', end, {passive: true});
  stage.addEventListener('touchcancel', end, {passive: true});
  ui.onIdle(() => warmNeighbours(S.tab));
}

// ============================================================================ Swipe-back (3.4)
// On a pushed screen (one with a Back button), a swipe to the right goes back: the screen follows the finger and the
// one under it slides in; past half way (or with a flick) it pops, else it slides back. Nov 24 2026 (Evan, with the
// NO @ CHI game page: "On a screen where the user can tap the back button, they should also be able to swipe over to go
// back to the previous page. Right now, swiping will bring them back to the home page"): this used to start only within
// 20 px of the left edge, the very place iOS's own back swipe lives in the home-screen app (since iOS 12.2), so one edge
// swipe went back twice (the game page, past Scores, to Daily Games). Now it starts anywhere on the screen except that
// edge (SWIPE_EDGE), which is left to the system's one-step back (history.back: handlePop pops one screen); never from
// something that scrolls or swipes sideways itself (NO_SWIPE, ownsSideways), or on screens whose play surfaces swipe
// (NO_SWIPE_BACK: Keepfall, Rivals and the games' pages; their Back buttons and the edge still go back). On every touch
// phone, not only the iOS home-screen app.
const SWIPE_EDGE = 24;
const NO_SWIPE_BACK = r => !r || isKeepRoute(r) || r.view === 'dynasty' || r.view === 'blitz' || (r.view === 'puzzles' && r.params && r.params.game && r.params.game !== 'puzzles');
let swipeOn = false;
/** Enables swipe-back on pushed screens (automatic on touch phones). */
export function enableSwipeBack() {
  if (swipeOn) return;
  swipeOn = true;
  const stage = $('stage');
  let g = null;
  const vel = s => {
    if (s.length < 2) return 0;
    const a = s[0], b = s[s.length - 1];
    if (performance.now() - b[0] > 100) return 0; // the finger rested before lifting: no fling
    return b[0] > a[0] ? (b[1] - a[1]) / (b[0] - a[0]) : 0;
  };
  stage.addEventListener('touchstart', e => {
    g = null;
    release();
    if (e.touches.length !== 1 || S.cover || S.sheets.length || running.size || qBusy || pager.on || sliding) return;
    const t = e.touches[0];
    const left = stage.getBoundingClientRect().left;
    if (t.clientX - left < SWIPE_EDGE) return; // the system's own back swipe: one step, by itself
    const st = S.stacks[S.tab];
    if (st.length < 2) return;
    if (NO_SWIPE_BACK(st[st.length - 1].route)) return;
    const el = e.target;
    if (!el || !el.closest || el.closest(NO_SWIPE) || ownsSideways(el, stage)) return;
    g = {x0: t.clientX, y0: t.clientY, locked: false, topE: st[st.length - 1], underE: st[st.length - 2], s: [[performance.now(), t.clientX]], x: 0, p: 0};
    // Only an edge gesture gets a non-passive listener (to preventDefault after the axis lock); every other
    // touch on the stage, and all scrolling, sees passive listeners only (spec 11).
    stage.addEventListener('touchmove', blocker, {passive: false});
  }, {passive: true});
  const blocker = e => { if (g && g.locked && e.cancelable) e.preventDefault(); };
  const release = () => { stage.removeEventListener('touchmove', blocker, {passive: false}); };
  stage.addEventListener('touchmove', e => {
    if (!g) return;
    const t = e.touches[0];
    const dx = t.clientX - g.x0, dy = t.clientY - g.y0;
    if (!g.locked) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      if (Math.abs(dx) < Math.abs(dy) * 1.4 || dx <= 0) { g = null; release(); return; } // a scroll, or a swipe left
      const top = g.topE.scr;
      const under = ensureScreenSync(g.underE, {before: top && top.el, z: S.stacks[S.tab].length - 1, restore: true, transition: 'pop'});
      if (!top || !under) { g = null; release(); return; }
      g.top = top; g.under = under; g.w = stage.clientWidth; g.locked = true;
      under.el.removeAttribute('data-under');
      pinLayers(top); pinLayers(under);
      top.el.classList.add('is-animating'); under.el.classList.add('is-animating');
      top.edge.style.opacity = '1';
      g.xf = navXfade(top, under, -1);
      ui.busy.inc();
    }
    // preventDefault happens in `blocker` (registered after this listener, same dispatch).
    g.x = Math.max(0, dx);
    g.p = Math.min(1, g.x / g.w);
    g.top.el.style.transform = `translateX(${g.x}px)`;
    g.under.el.style.transform = `translateX(${-30 * (1 - g.p)}%)`;
    g.under.dim.style.opacity = String(.3 * (1 - g.p));
    if (g.xf) g.xf.set(g.p);
    const now = performance.now();
    g.s.push([now, t.clientX]);
    while (g.s.length > 2 && now - g.s[0][0] > 100) g.s.shift();
  }, {passive: true});
  const end = async () => {
    release();
    if (!g) return;
    const G = g;
    g = null;
    if (!G.locked) return;
    ui.busy.dec();
    const v = vel(G.s);
    const commit = G.p > .5 || v > .35;
    const toX = commit ? G.w : 0;
    const dist = toX - G.x;
    const v0 = dist ? (v * 1000) / dist : 0;
    const uFrom = -30 * (1 - G.p), uTo = commit ? 0 : -30;
    const list = [
      ui.animate(G.top.el, [{transform: `translateX(${G.x}px)`}, {transform: `translateX(${toX}px)`}], {spring: 'smooth', v0, fill: 'forwards'}),
      ui.animate(G.under.el, [{transform: `translateX(${uFrom}%)`}, {transform: `translateX(${uTo}%)`}], {spring: 'smooth', v0, fill: 'forwards'}),
      ui.animate(G.under.dim, [{opacity: .3 * (1 - G.p)}, {opacity: commit ? 0 : .3}], {spring: 'smooth', v0, fill: 'forwards'}),
      ...(G.xf ? G.xf.run(G.p, commit ? 1 : 0, {v0}) : [])
    ];
    G.top.el.style.transform = `translateX(${toX}px)`;
    G.under.el.style.transform = `translateX(${uTo}%)`;
    G.under.dim.style.opacity = commit ? '0' : '.3';
    try { await track(list); } finally { if (G.xf) G.xf.done(); }
    list.forEach(a => a.cancel());
    if (commit) {
      back({animate: false});
    } else {
      G.under.el.setAttribute('data-under', '');
      clearInline(G.under);
      clearInline(G.top);
    }
  };
  stage.addEventListener('touchend', end, {passive: true});
  stage.addEventListener('touchcancel', end, {passive: true});
}

// ============================================================================ Global delegation
document.addEventListener('click', e => {
  if (e.defaultPrevented) return;
  const t = e.target && e.target.closest && e.target.closest('[data-you], [data-settings], [data-nav-back], [data-back], [data-nav-action], [data-screen-retry], [data-go-tab], a[href^="#/"], [data-nav]');
  if (!t) return;
  // An app icon on the home screen (views/puzzles.js appsHTML): its tab, as the tab bar opens it.
  if (t.matches('[data-go-tab]')) { e.preventDefault(); if (TABS.includes(t.dataset.goTab)) { ui.haptic('selection'); slideTo(t.dataset.goTab); } return; }
  // The avatar button in every tab root's large title (views/you.js youButtonHTML): the You sheet. you.js is already
  // loaded (the button's own view imported it), so this resolves in a microtask, still inside the tap.
  if (t.matches('[data-you]')) { e.preventDefault(); openYou(); return; }
  if (t.matches('[data-settings]')) { e.preventDefault(); youMod().then(m => m.openSettingsSheet(), err => console.error(err)); return; }
  if (t.matches('[data-nav-back], [data-back]')) { e.preventDefault(); back(); return; }
  if (t.matches('[data-screen-retry]')) { const s = secMap.get(t.closest('section.screen')); if (s) retryScreen(s); return; }
  if (t.matches('[data-nav-action]')) {
    const s = secMap.get(t.closest('section.screen'));
    if (!s || !s.view || !s.view.onAction) return;
    let out;
    try { out = s.view.onAction(t.dataset.navAction, s.ctx); } catch (err) { console.error(err); }
    Promise.resolve(out).then(() => renderActions(s), () => renderActions(s));
    return;
  }
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const path = t.getAttribute('data-nav') || (t.getAttribute('href') || '').slice(1);
  if (!path) return;
  e.preventDefault();
  const mf = t.matches('[data-morph-from]') ? t : t.querySelector('[data-morph-from]');
  nav(path, {morphFrom: mf || undefined});
});
// The shell never scrolls. Browsers without overflow:clip let focus() scroll an overflow:hidden box (a button in a
// translated sheet, a screen mid-push), which would shift the whole app: undo it at once.
document.addEventListener('scroll', e => {
  const t = e.target;
  if (!t || t.nodeType !== 1 || !(t.id === 'app' || t.id === 'stage' || t.classList.contains('cover'))) return;
  if (t.scrollTop || t.scrollLeft) { t.scrollTop = 0; t.scrollLeft = 0; }
}, {capture: true, passive: true});
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || e.defaultPrevented || ui.sheetCount()) return;
  if (S.cover) { e.preventDefault(); back(); }
});

// Data and "me" changes: update visible screens now, the rest when they are next shown.
// 'me' applies at once (it follows a tap); 'data' waits for ui.whenIdle so a reload never swaps
// content in the middle of an animation or a scroll.
// Who this phone is decides the owner-only screens (The Keep, in Daily Games): off one that's gone, onto Daily Games.
let ownerEffects = null, ownerEffectsLoad = null;
function syncOwnerEffects() {
  const enabled = available();
  document.documentElement.classList.toggle('owner-motion', enabled);
  if (!enabled) { ownerEffects?.stop(); return Promise.resolve(); }
  const activate = () => {
    if (!available()) return;
    ownerEffects.start();
    allMounted().filter(s => s.visible).forEach(s => ownerEffects.show(s));
  };
  if (ownerEffects) { activate(); return Promise.resolve(); }
  // Keep optional motion assets off everyone else's initial load and shared offline precache.
  if (!ownerEffectsLoad) ownerEffectsLoad = import('./core/owner-motion.js')
    .then(m => { ownerEffects = m; activate(); })
    .catch(() => { document.documentElement.classList.remove('owner-motion'); })
    .finally(() => { ownerEffectsLoad = null; });
  return ownerEffectsLoad;
}
data.subscribe(type => {
  if (type !== 'me') return;
  // End the old profile's movement before any visible content is refreshed (also handles storage events).
  if (document.documentElement.classList.contains('owner-motion')) finishTransitions();
  syncOwnerEffects();
});
const ownerMotionPreference = matchMedia('(prefers-reduced-motion: reduce)');
const finishOwnerMotion = e => { if (e.matches && available()) finishTransitions(); };
if (ownerMotionPreference.addEventListener) ownerMotionPreference.addEventListener('change', finishOwnerMotion);
else ownerMotionPreference.addListener?.(finishOwnerMotion);

data.subscribe(type => {
  if (type !== 'me') return;
  // Always discard mounted Keepfall state when the selected profile changes.
  {
    const hasKeep = Object.values(S.stacks).some(st => st.some(e => isKeepRoute(e.route)));
    if (hasKeep || isKeepRoute(S.cover && S.cover.route)) {
      run(async () => {
        await stripOverlays();
        Object.entries(S.stacks).forEach(([tab, st]) => {
          const i = st.findIndex(e => isKeepRoute(e.route));
          if (i >= 0) instantPopTo(tab, Math.max(0, i - 1));
        });
        await showTop();
        await rebuildHistory();
      });
    }
  }
  if (!syncTabs()) return;
  if (!TABS.includes(S.tab)) goTab(HOME);
  else moveIndicator($('tabbar').querySelector(`.tab[data-tab="${S.tab}"]`), true);
  queueBadges();
});
data.subscribe(type => {
  if (type !== 'data' && type !== 'me') return;
  const apply = () => {
    allMounted().forEach(s => {
      if (s.visible) refresh(s, type);
      else markDirty(s, type);
    });
    refreshBackLabels();
  };
  if (type === 'data') ui.whenIdle(apply); else apply();
  // Every avatar button (hidden tab roots too) shows the new you at once, whatever its view's refresh does.
  if (type === 'me' && document.querySelector('[data-you]')) youMod().then(m => m.patchYouButtons(document), err => console.error(err));
});

// views/you.js: the You sheet and the avatar button. Imported on first use (every root view already imports it).
const youMod = () => import('./views/you.js');
function openYou() { youMod().then(m => m.openYouSheet(), err => console.error(err)); }

// ============================================================================ Install prompt
/** The captured beforeinstallprompt event (live binding), or null. */
export let installEvent = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvent = e; });
addEventListener('appinstalled', () => { installEvent = null; });
/** Shows the captured install prompt. Resolves true when accepted. */
export async function promptInstall() {
  const ev = installEvent;
  if (!ev) return false;
  installEvent = null;
  try { ev.prompt(); const r = await ev.userChoice; return !!r && r.outcome === 'accepted'; } catch (_) { return false; }
}

// ============================================================================ Boot
function removeBoot() {
  window.__ggBooted = true; // index.html's watchdog: the app started
  const b = $('boot');
  if (!b) return;
  b.classList.add('is-out');
  setTimeout(() => b.remove(), 220);
}
function showFatal() {
  removeBoot();
  const f = document.createElement('div');
  f.className = 'fatal';
  f.innerHTML = ui.empty({icon: 'football', title: "Can't load the league. Check your connection.", action: {label: 'Try again', kind: 'primary', attrs: {'data-boot-retry': ''}}});
  $('app').appendChild(f);
  const btn = f.querySelector('[data-boot-retry]');
  btn.addEventListener('click', async () => {
    ui.setLoading(btn, true);
    try { await data.load(); f.remove(); await run(start); }
    catch (_) { ui.setLoading(btn, false); ui.toast("Still can't reach the league."); }
  });
}
// Updates: a home-screen app can stay open in the background for days, keeping the code it started with while
// screens loaded later come from a newer version (the NCAA pick'em is imported on first use). So the app asks for a
// new version whenever it comes back to the foreground (at most every 10 minutes), and once a new service worker
// has taken over (sw.js: skipWaiting + clients.claim, its cache already filled) it reloads into it the next time it
// is out of sight, never in front of you. The title screen shows again after that reload, as on any launch.
let swReg = null, swNew = false, swAsked = 0;
function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  if (location.protocol !== 'https:' && !local) return;
  // A first install taking control is not an update; any later change of worker is.
  let had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').then(r => { swReg = r; swAsked = Date.now(); }).catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!had) { had = true; return; }
    swNew = true;
    if (document.hidden) updateReload();
  });
  setInterval(() => { if (!document.hidden) checkForUpdate(); }, 15 * 60e3);
}
// A new version swaps in at a safe moment: when the app is put away, or on the next tab switch (straight to that
// tab, no title screen), unless something is being typed.
function updateReload(path) {
  try { sessionStorage.setItem('gg-skip-title', '1'); } catch (_) {}
  if (path) { try { history.replaceState(history.state, '', '#' + path); } catch (_) {} }
  location.reload();
}
function typing() {
  const a = document.activeElement;
  return !!a && (a.matches('input, textarea, select, [contenteditable="true"]'));
}
// Asked when the app comes back (at most once a minute) and every 15 minutes while it's open.
function checkForUpdate() {
  if (!swReg || Date.now() - swAsked < 60e3) return;
  swAsked = Date.now();
  try { swReg.update().catch(() => {}); } catch (_) {}
}
let lastVisibleCheck = 0;
function onVisibility() {
  const vis = !document.hidden;
  allMounted().forEach(s => { if (vis && s.visible) resumeTimers(s); else pauseTimers(s); });
  if (!vis) { persistScroll(); if (swNew) updateReload(); return; }
  checkForUpdate();
  try { daily.checkDay(); } catch (_) {}
  queueBadges(); // kickoffs and vote locks passed while the page was away
  const now = Date.now();
  if (now - (data.lastLoad || 0) > 5 * 60 * 1000 && now - lastVisibleCheck > 60 * 1000) {
    lastVisibleCheck = now;
    // Only a new week earns a toast; other edits (a score correction, a records line) apply quietly.
    data.reload().then(r => { if (r && r.newWeek && r.throughWeek) ui.toast(`Week ${r.throughWeek} is in.`); }).catch(() => {});
  }
}
// A reload on a pushed screen keeps this session's earlier entries below the current one. Boot walks back to
// the base entry silently before rebuilding, so the projection replaces them instead of stacking a second
// base on top. If that walk turns out to be a page load (some browsers), window.name carries the target
// screen across it for a few seconds (no storage keys involved).
const BOOT_MARK = 'gg-boot:';
function takeBootMark() {
  try {
    const nm = String(window.name || '');
    if (!nm.startsWith(BOOT_MARK)) return null;
    const o = JSON.parse(nm.slice(BOOT_MARK.length));
    window.name = o.prev || '';
    return o && Date.now() - o.t < 10000 && typeof o.h === 'string' ? o.h : null;
  } catch (_) { return null; }
}
async function start() {
  await syncOwnerEffects();
  syncTabs();
  let hash0 = location.hash;
  const st0 = history.state;
  const marked = takeBootMark();
  if (marked && st0 && st0.gg === 1 && st0.n === 0) hash0 = marked;
  const first = parseRoute(hash0);
  if (first && first.tab === HOME) daily.ensure().catch(() => {});
  if (st0 && st0.gg === 1 && typeof st0.n === 'number' && st0.n > 0) {
    try { window.name = BOOT_MARK + JSON.stringify({h: hash0, t: Date.now(), prev: window.name || ''}); } catch (_) {}
    S.n = st0.n;
    const ev = await go(-st0.n);
    if (ev) takeBootMark(); else setTimeout(takeBootMark, LATE_MS + 200); // late or never: drop the mark after the window
    S.n = 0;
  }
  await deepLink(hash0, {warm: false});
  removeBoot();
  // First open on this phone: ask who they are (a full-screen picker over whatever screen the link opened).
  if (needsWelcome()) showWelcome().then(showReleaseNotice);
  else showReleaseNotice();
  setupTabBar();
  setupTabSwipe();
  // Swipe-back on pushed screens on every touch phone (the iOS home-screen app included).
  if (ui.IOS_STANDALONE || matchMedia('(pointer: coarse)').matches) enableSwipeBack();
  requestAnimationFrame(() => ui.onIdle(() => {
    daily.ensure().catch(() => {});
    // Live Rivals: presence, challenges and the challenge notice (core/rivals-live.js; the Rivals group alone publishes).
    import('./core/rivals-live.js').then(m => m.start({nav})).catch(e => console.error(e));
    // A tab root may export warm(): called once here, so its first visit has nothing to wait for (Pick'em finds the
    // week's slate; importing it already brought back the week this phone last saw, for its screen and its dot).
    TABS.forEach(t => loadView(TAB_VIEW[t]).then(() => {
      const ns = modNS.get(TAB_VIEW[t]);
      if (ns && typeof ns.warm === 'function') { try { Promise.resolve(ns.warm()).catch(() => {}); } catch (e) { console.error(e); } }
    }).catch(() => {}));
    ui.onIdle(() => ['season', 'profile', 'review', 'wrap', 'run', 'results'].forEach(id => loadView(id).catch(() => {})));
    registerSW();
  }));
  document.addEventListener('visibilitychange', onVisibility);
  addEventListener('pagehide', persistScroll);
  setInterval(() => { if (!document.hidden) { try { daily.checkDay(); } catch (_) {} } }, 60 * 1000);
}
async function boot() {
  const html = document.documentElement;
  if (ui.LITE) html.classList.add('lite');
  if (ui.IOS_STANDALONE) html.classList.add('ios-standalone');
  if (ui.STANDALONE) html.classList.add('standalone');
  ui.installSpringVars();
  try { history.scrollRestoration = 'manual'; } catch (_) {}
  const h = location.hash.replace(/^#/, '');
  if (LEGACY[h]) { try { history.replaceState(null, '', '#' + LEGACY[h]); } catch (_) {} }
  ALL_TABS.forEach(t => { S.stacks[t] = [newEntry(parseRoute(ROOTS[t]), t, 'root')]; });
  try { await data.load(); } catch (e) { console.error(e); showFatal(); return; }
  await start();
}

// Debug handle for the dev gallery and manual testing (read-only use).
export const __dev = {S, projection, parseRoute, allMounted, get queueBusy() { return qBusy; }, enableSwipeBack};

run(boot);
