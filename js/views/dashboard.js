// Home's console dashboard, drawn (Dec 2 2026, Evan: "The floating games you swipe through seems old school", then
// "Console dashboard (PlayStation 5, Xbox, Netflix)"): in place of the shelf of game cases, one game leads ("Up next":
// its cover, where it stands, Play) and every other game is a tile in a row you swipe along: Daily games,
// Play anytime, Favorites, Watch (Dec 2 2026: "Sort on the Home Screen by daily games and the others"). Everyone's the same: nothing here asks who the phone is.
//   views/dash-model.js arranges it (pure: which game leads, which row each tile is in, every word on it);
//   this file gathers what that needs (each game's state from views/games.js, the profile's record from
//   core/home-record.js, the "waiting for you" signals, below), draws the plan and keeps it up to date;
//   views/dash-hub.js is a game's page (the sheet a tile, the hero's cover or its second button opens).
// What moves and when (the owner's phone is in his hand: nothing jumps under a finger). A refresh is one run a frame.
// A plan of the same shape (the same hero, the same tiles in the same order) is patched in place: only the words and
// marks that changed are written. A plan of another shape is applied at once only while Home settles (the first 1.2 s,
// or till the day's puzzles and the four games' cores are in), when it was asked for (a pin, a profile, a new day,
// coming back to Home) or when Home is quiet (no finger down, nothing touched for 8 s, no keyboard focus in it, no
// sheet over it); else it waits (`pending`), its words shown on the tiles where they stand, till Home shows again or is quiet.
// Signals (at most one a game; all from the board as this phone may see it, daily.LB.raw: THE RULE, CLAUDE.md, never
// LB.all): a live Rivals battle or challenge (core/rivals-live.js), a raid on your realm (core/realm.js pendingOn),
// being passed on a board (the record's baseline place: home.seenPlace), a new press conference (home.notePresser), a
// finished upgrade and a free pack (the saves as stored). The saves are read as they lie, each parsed once per stored
// string, never through D.mine() or F.mine(): those start and migrate saves, and looking at Home must not start a
// game. The heavy cores load at idle, once a session, and only for a profile that has the save.
// Pins (Favorites): hold a tile (450 ms) and let go to pin it; on a pinned one that opens Unpin / Move / Open; in
// Favorites, hold and drag to reorder. A right-click does what hold-and-release does; Shift+F10 opens the menu. A pin
// counts only once the phone has kept it (home.pin: a refused write changes nothing and says so).
// Exports: dashHTML() (the markup, as it stands now), mountDash(el, ctx, {play}) → {refresh(why), tick(), show(),
// hide(), destroy()}, __dev (the checks': the mounted dashboard's plan and facts).
// Owner: PUZZLES.
import * as ui from '../core/ui.js';
import * as data from '../core/data.js';
import * as daily from '../core/daily.js';
import * as home from '../core/home-record.js';
import {profileKey, visitWho, TEST_RESET} from '../core/realm-active.js';
import {msToMidnight} from './board.js';
import {GAMES, ACCENT, gamesFor, gameOpen, stateOf, loadCores, coresSettled} from './games.js';
import {arrange, cellSig, signal} from './dash-model.js';

const esc = data.esc;
const HOLD_MS = 450, TOL = 8;          // a hold, and how far a finger may stray before it's a swipe
const SETTLE_MS = 1200, QUIET_MS = 8000, RETRY_HOLD = 600;
const LADDER = 30, HOUR = 3600e3;
const SAVE_FAIL = 'Couldn’t save your Favorites on this phone.';
// The reasons a plan of another shape is applied at once, whatever the hand is doing.
const FORCE = ['me', 'games', 'pin', 'newday', 'show'];
const FLIP = '.dh-cell[data-key]:not([data-fly]), .dh-rh[data-key]';
const FINE = matchMedia('(hover: hover) and (pointer: fine)');
const dailyReady = () => daily.status === 'ready' && !!daily.DAY;
const byId = id => GAMES.find(g => g.id === id) || null;
const safe = (f, d = null) => { try { const v = f(); return v == null ? d : v; } catch (e) { console.error(e); return d; } };

// ============================================================================ What only Home reads
// The cores a signal needs, each imported at idle, once a session (X.hub: undefined not tried, null not there).
const X = {L: null, F: null, press: null, media: null, MV: null, hub: undefined};
const ASKED = new Set(), MOUNTED = new Set();
function lazy(name, load, set) {
  if (ASKED.has(name)) return;
  ASKED.add(name);
  ui.whenIdle(() => load().then(m => { set(m); MOUNTED.forEach(d => d.mods()); }, e => { ASKED.delete(name); console.error(e); }));
}
let hubP = null;
// (a game's page: till views/dash-hub.js is there, or if it can't load, a tile goes straight into its game)
const loadHub = () => hubP || (hubP = import('./dash-hub.js').then(m => (X.hub = m && typeof m.openHub === 'function' ? m : null),
  () => { hubP = null; return null; }));

// A save as it's stored, parsed once per stored string (a realm's is tens of kilobytes).
const RAW = new Map();
function stored(k) {
  const raw = ui.lsGet(k), m = RAW.get(k);
  if (m && m.raw === raw) return m.val;
  let val = null;
  try { val = raw ? JSON.parse(raw) : null; } catch (_) { val = null; }
  val = val && typeof val === 'object' && !Array.isArray(val) ? val : null;
  RAW.set(k, {raw, val});
  return val;
}
// This profile's own docs on the board (core/realm.js myDocs: a member's by name, an app user's, else this phone's
// row), from the board as this phone may see it.
function myDocs() {
  const LB = daily.LB, u = data.user();
  const who = data.me() || (u ? 'user:' + u.id : LB.uid ? 'row:' + LB.uid : null);
  return who ? (LB.raw || []).filter(p => p && (p.id === LB.uid || safe(() => daily.boardKey(p)) === who)) : [];
}
// A save, the newer of this phone's and the copies on the profile's own docs (a guest's only from this phone's doc, as
// the games themselves read them).
function freshest(local, field, key, ok) {
  let best = local && ok(local) ? local : null;
  for (const p of myDocs()) {
    if (key.startsWith('g_') && p.id !== daily.LB.uid) continue;
    const c = p[field] && p[field][key];
    if (c && typeof c === 'object' && ok(c) && (!best || (Number(c.at) || 0) > (Number(best.at) || 0))) best = c;
  }
  return best;
}
const CLEANED = new WeakMap(); // a realm as stored → core/realm.js clean() of it
// Keepfall: the Castle's level, the upgrade under way, a finished one not looked at yet, and the raids posted on the
// realm it hasn't taken (always from LB.raw: realm.js's own default reads every doc).
function keepInto(key, now, put, facts) {
  if (!key) return;
  const s = freshest(stored('gg-v3-fr1-' + key), 'fr3', key, x => x.rs === TEST_RESET && Array.isArray(x.b));
  if (!s) return;
  const castle = s.b.find(b => b && b.t === 'keep'), ends = s.b.map(b => Number(b && b.u) || 0).filter(u => u > 0);
  const going = ends.filter(u => u > now);
  facts.keep = {castle: Math.max(1, Math.floor(Number(castle && castle.l) || 1)), up: going.length ? Math.min(...going) : 0};
  if (ends.some(u => u <= now)) put('keep', signal('upgrade'));
  if (!X.F) return;
  try {
    let c = CLEANED.get(s);
    if (c === undefined) { c = X.F.clean(s); CLEANED.set(s, c); }
    const list = c ? X.F.pendingOn(c, key, daily.LB.raw || []) : [];
    if (!list.length) return;
    const last = list[list.length - 1], who = visitWho(last.from, null);
    put('keep', signal('raid', {n: list.length, by: (who && who.name) || String(last.rec.bw || last.rec.by || ''), at: Number(last.rec.at) || 0}));
  } catch (e) { console.error(e); }
}
// Rivals: the next Solo ladder game and today's free pack, from the save (only when there is one).
function rivalsInto(key, now, put, facts) {
  if (!key) return;
  const s = freshest(stored('gg-dy2-' + key), 'dy2', key, () => true);
  if (!s) return;
  const so = s.so && typeof s.so === 'object' ? s.so : {};
  let n = 1;
  while (n <= LADDER && Number(so['g' + n]) > 0) n++;
  facts.dynasty = {ladder: n};
  if (s.dd !== home.dayOf(now)) put('dynasty', signal('pack'));
}
// A live Rivals battle you're in, else the first challenge waiting for you.
function liveNow() {
  const L = X.L;
  if (!L) return null;
  try {
    if (!L.enabled()) return null;
    const m = L.current();
    if (m) return {k: 'battle', id: m.id, o: m.o, name: L.nameFor(m.o)};
    const inv = L.incoming()[0];
    return inv ? {k: 'challenge', id: inv.id, from: inv.from, name: inv.name} : null;
  } catch (e) { console.error(e); return null; }
}
// What there is to watch, as the Media Room lists it (views/media.js's own builders, so a title reads the same there).
const WATCH = {u: null, meals: null, draft: null, cat: null, of: null, ofMeals: null};
function episodesNow() {
  if (!X.MV || !X.media || !(WATCH.u || WATCH.meals)) return {list: [], top: null};
  const list = WATCH.u ? WATCH.u.list : null;
  if (!WATCH.cat || WATCH.of !== list || WATCH.ofMeals !== WATCH.meals) { WATCH.cat = X.MV.catalogueOf(list, WATCH.meals, WATCH.draft); WATCH.of = list; WATCH.ofMeals = WATCH.meals; }
  const cat = WATCH.cat;
  return {list: cat.items.map(x => ({id: x.id, kind: x.kind, title: x.title, line: x.line, badge: x.badge, poster: x.poster, week: x.week, year: x.year, w: X.media.watched(x.id)})),
    // (the newest press conference, once the seed and the server have both answered: one the seed alone lists first
    // would make the server's, days old, look new)
    top: WATCH.u && WATCH.u.ready ? cat.pressers[0] || null : null};
}

/** Everything views/dash-model.js arrange() takes, as it stands now (its header has each field). retrying: Daily
 *  Puzzles is being asked for again (it reads as loading till that's answered). */
function gather({retrying = false} = {}) {
  const now = Date.now(), key = profileKey(), games = gamesFor(), states = {}, sigs = {}, facts = {};
  const has = id => games.some(g => g.id === id);
  games.forEach(g => { states[g.id] = stateOf(g); });
  if (retrying && has('puzzles')) states.puzzles = {kind: 'loading'};
  const rec = home.read(now), day = home.dayOf(now);
  // (at most one signal a game: the heavier)
  const put = (id, s) => { if (s && has(id) && (!sigs[id] || s.w > sigs[id].w)) sigs[id] = s; };
  let newDay = false;
  try { newDay = dailyReady() && !!daily.checkDay(); } catch (_) {}
  // passed on a daily game's board: today's place against the first one seen today. Only on a board the server has
  // confirmed (a first snapshot from the cache can be this phone's row alone: 1st of 1, then "passed" by everyone),
  // and never yesterday's puzzles still in memory after midnight.
  const confirmed = !!daily.LB.synced;
  games.forEach(g => {
    const s = states[g.id], p = g.kind === 'daily' && s && s.kind === 'done' && !s.test ? s.place : null;
    if (!p || !Array.isArray(p.up) || !confirmed || (g.id === 'puzzles' && newDay)) return;
    const seen = home.seenPlace(g.id, day, p.rank, p.up.map(u => u.key), now);
    if (seen.passed) put(g.id, signal('passed', {by: (p.up.find(u => u.key === seen.by[0]) || {}).name || ''}));
  });
  if (has('keep')) keepInto(key, now, put, facts);
  if (has('dynasty')) rivalsInto(key, now, put, facts);
  const live = has('dynasty') ? liveNow() : null;
  const eps = has('media') ? safe(episodesNow, {list: [], top: null}) : {list: [], top: null};
  if (eps.top && home.notePresser(eps.top.key, now) && !X.media.watched(eps.top.id))
    put('media', signal('presser', {item: {id: eps.top.id, title: eps.top.title, line: eps.top.line, poster: eps.top.poster}}));
  return {games, states, sigs, live, rec, facts, newDay, now, left: msToMidnight(new Date(now)), episodes: eps.list, accent: ACCENT};
}

// ============================================================================ Markup
const lineHTML = l => (l ? l.parts.map(p => (p.cd ? `<span data-dh-cd${p.soon ? ' class="is-soon"' : ''}>${esc(p.t)}</span>` : esc(p.t))).join('') : '');
// A row's line at its header's right ("3 left · resets in 5h 12m"): what leads up to its last part is marked, so a
// narrow phone, with no room beside the title, keeps the part with the time in it.
const metaHTML = l => (l ? l.parts.map(p => {
  if (p.cd) return `<span data-dh-cd>${esc(p.t)}</span>`;
  const i = p.t.lastIndexOf(' · ');
  return i < 0 ? esc(p.t) : `<span class="dh-lead">${esc(p.t.slice(0, i + 3))}</span>${esc(p.t.slice(i + 3))}`;
}).join('') : '');
// (one segment a puzzle, filled as far as it's played, gold when every point of it was won)
const barHTML = (bar, cls) => `<i class="${cls}">${bar.map(b => `<b${b.p ? ' class="is-p"' : ''} style="--f:${Math.max(0, Math.min(1, Number(b.f) || 0)).toFixed(3)}"></b>`).join('')}</i>`;
// The hero's parts, each as the markup it's patched by.
function heroParts(h) {
  const m = h.more;
  return {eyebrow: esc(h.eyebrow), name: esc(h.name), status: h.status.map(lineHTML).join('<br>'),
    foot: (h.foot.bar ? barHTML(h.foot.bar, 'dh-hbar') : '') + h.foot.marks.map(k => `<i class="dh-fmark is-${k.toLowerCase()}">${esc(k)}</i>`).join(''),
    play: esc(h.play.label), aria: h.play.aria, off: !!h.play.disabled,
    more: m ? `${m.kind}|${m.icon}|${m.aria}` : '', art: `${h.art}|${h.artPos || ''}|${h.id}`};
}
// (a press conference's poster may be a link the phone can't reach: the game's own tile stands in, data-fb)
function coverHTML(h) {
  const g = byId(h.id), own = !g || h.art === g.tile;
  return `<img src="${esc(h.art)}" width="456" height="608" alt="" fetchpriority="high" decoding="async" draggable="false"`
    + `${h.artPos && h.artPos !== '50% 0' ? ` style="object-position:${esc(h.artPos)}"` : ''}${own ? '' : ` data-fb="${esc(g.tile)}"`}>`;
}
function heroHTML(h) {
  const p = heroParts(h), m = h.more;
  return `<section class="dh-hero${h.test ? ' is-test' : ''}" data-dh-hero="${esc(h.id)}" data-tier="${h.tier}" style="--gc:${esc(h.gc || '#2C3A55')}" aria-labelledby="dh-hero-h">`
    + `<img class="dh-hero-bg" src="${esc(h.bg)}" alt="" width="400" height="225" decoding="async" draggable="false">`
    + `<div class="dh-hero-main">`
    // (the cover opens the game's page too, for a finger or a mouse: the button after Play says it for everyone else)
    + `<button type="button" class="dh-hero-art" data-dh-cover data-dh-more="${esc(h.id)}" tabindex="-1" aria-hidden="true" data-press="off">${coverHTML(h)}</button>`
    + `<div class="dh-hero-txt"><p class="dh-eyebrow"><i class="dh-eyedot"></i><span data-dh-eb>${p.eyebrow}</span></p>`
    + `<h2 class="dh-hero-h" id="dh-hero-h"><span class="sr-only">Up next: </span><span data-dh-nm>${p.name}</span></h2>`
    + `<p class="dh-hero-s" data-dh-st>${p.status}</p><div class="dh-hero-foot" data-dh-ft aria-hidden="true">${p.foot}</div></div></div>`
    + `<div class="dh-hero-ctas">`
    + `<button type="button" class="btn btn-primary dh-play" data-dh-play="${esc(h.id)}" aria-label="${esc(h.play.aria)}"${p.off ? ' aria-disabled="true"' : ''}>${ui.icon('play-fill')}<span class="btn-label" data-dh-pl>${p.play}</span></button>`
    + `<button type="button" class="dh-more" data-dh-more="${esc(h.id)}" data-kind="${m ? m.kind : ''}" aria-label="${esc(m ? m.aria : '')}"${m ? '' : ' hidden'}>${ui.icon(m ? m.icon : 'info')}</button>`
    + `</div></section>`;
}
// What sits on a tile's art, over its picture: a mark (top left), a dot or the pinned star (top right), a chip
// (bottom left), Daily Puzzles' bar; the Media Room's video, its week, its play glyph and how far it's watched.
function decoHTML(c) {
  if (c.kind === 'latest') {
    return (c.mark ? `<i class="dh-mark is-ep">${esc(c.mark)}</i>` : '') + (c.dot ? `<i class="dh-dot is-${c.dot}"></i>` : '')
      + (c.share > 0 && c.share < 1 ? `<i class="dh-prog"><b style="width:${(c.share * 100).toFixed(1)}%"></b></i>` : '');
  }
  if (c.board) return boardHTML(c);
  return (c.mark ? `<i class="dh-mark is-${c.mark.toLowerCase()}">${esc(c.mark)}</i>` : '')
    + (c.dot ? `<i class="dh-dot is-${c.dot}"></i>` : c.star ? `<i class="dh-star">${ui.icon('star-fill')}</i>` : '')
    + (c.chip ? `<i class="dh-chip is-${c.chip.tone}${c.chip.gold ? ' is-gold' : ''}${c.bar ? ' has-bar' : ''}">${esc(c.chip.text)}</i>` : '')
    + (c.bar ? barHTML(c.bar, 'dh-bar') : '');
}
// A daily game finished today: today's scoreboard over its cover (model boardOfTile), its title (the game's name) and
// "Today's scoreboard" at the top, with the mark, the dot or the star beside them; the rows under, yours lit; while
// there are none, what stands in their place and your result's chip.
function boardHTML(c) {
  const b = c.board, mark = c.mark ? `<i class="dh-mark is-${c.mark.toLowerCase()}">${esc(c.mark)}</i>` : '';
  const side = c.dot ? `<i class="dh-dot is-${c.dot}"></i>` : c.star ? `<i class="dh-star">${ui.icon('star-fill')}</i>` : '';
  const rows = b.rows.length
    ? `<span class="dh-sb-rows">${b.rows.map(r => `<span class="dh-sb-r${r.me ? ' is-me' : ''}${r.rank >= 1 && r.rank <= 3 ? ' is-r' + r.rank : ''}">`
      + `<b class="dh-sb-k">${r.rank || ''}</b><span class="dh-sb-n">${esc(r.name)}</span><span class="dh-sb-v">${esc(r.val)}</span></span>`).join('')}</span>`
    : `<span class="dh-sb-note">${esc(b.note)}</span>`;
  return `<span class="dh-sb"><span class="dh-sb-h"><span class="dh-sb-tt"><b class="dh-sb-t">${esc(b.title)}</b>`
    + `${mark || side ? `<span class="dh-sb-x">${mark}${side}</span>` : ''}</span><small class="dh-sb-s">${esc(b.sub)}</small></span>${rows}</span>`
    + (!b.rows.length && c.chip ? `<i class="dh-chip is-${c.chip.tone}${c.chip.gold ? ' is-gold' : ''}">${esc(c.chip.text)}</i>` : '');
}
function cellHTML(c, tab = -1) {
  if (c.kind === 'tip') {
    return `<li class="dh-cell dh-cell-tip" data-key="tip"><div class="dh-tip"><span class="dh-tip-t">${esc(c.text)}</span>`
      + `<button type="button" class="dh-tip-x" data-dh-tip tabindex="${tab}" aria-label="${esc(c.hide.aria)}">${ui.icon('close')}</button></div></li>`;
  }
  if (c.kind === 'latest') return latestHTML(c, tab);
  const load = `loading="${c.eager ? 'eager' : 'lazy'}" decoding="async" draggable="false"`;
  return `<li class="dh-cell" data-key="${esc(c.key)}">`
    + `<button type="button" class="dh-tile" data-dh-game="${esc(c.id)}" aria-describedby="${c.hint}" tabindex="${tab}" aria-label="${esc(c.label)}">`
    + `<span class="dh-art${c.board ? ' has-sb' : ''}" aria-hidden="true"${c.gc ? ` style="--gc:${esc(c.gc)}"` : ''}><img src="${esc(c.art)}" width="456" height="608" alt="" ${load}>${decoHTML(c)}</span>`
    + `<span class="dh-nm" aria-hidden="true">${esc(c.name)}</span><span class="dh-st${c.hot && c.note ? ' is-hot' : ''}" aria-hidden="true">${esc(c.note || '')}</span></button></li>`;
}
// The Media Room's one card, the width of the page: the newest video's poster, then what it is and a Watch (the whole
// card is the one button). Its text parts, each as it's patched.
const latestText = c => `<span class="dh-lv-eb${c.dot ? ' is-new' : ''}">${esc(c.eyebrow)}</span><span class="dh-lv-nm">${esc(c.name)}</span>`
  + `<span class="dh-lv-st">${esc(c.st)}</span>${c.sub ? `<span class="dh-lv-sub">${esc(c.sub)}</span>` : ''}`
  + `<span class="dh-lv-fill"></span><span class="dh-lv-go">${ui.icon(c.id ? 'play-fill' : 'chevron-right')}<span>${esc(c.go)}</span></span>`;
function latestHTML(c, tab) {
  return `<li class="dh-cell dh-cell-lv" data-key="${esc(c.key)}">`
    + `<button type="button" class="dh-tile dh-lv" data-dh-ep="${esc(c.id)}" tabindex="${tab}" aria-label="${esc(c.label)}">`
    + `<span class="dh-art" aria-hidden="true"${c.gc ? ` style="--gc:${esc(c.gc)}"` : ''}><span class="dh-ph">${ui.icon('mic')}</span>`
    + `<img src="${esc(c.poster)}" alt="" loading="${c.eager ? 'eager' : 'lazy'}" decoding="async" draggable="false" style="object-position:${esc(c.artPos)}">${decoHTML(c)}</span>`
    + `<span class="dh-lv-txt" aria-hidden="true">${latestText(c)}</span></button></li>`;
}
// (the arrows a mouse gets, at the header's right: shown by the stylesheet for a fine pointer, when the rail runs on)
const ARROWS = `<span class="dh-arrs" aria-hidden="true">`
  + `<button type="button" class="dh-arr" data-dh-arr="-1" tabindex="-1" data-press="off" disabled>${ui.icon('chevron-left')}</button>`
  + `<button type="button" class="dh-arr" data-dh-arr="1" tabindex="-1" data-press="off">${ui.icon('chevron-right')}</button></span>`;
// (a section with a link at its header's right, the Media Room's See all, has no arrows: it's one card)
const allHTML = a => `<button type="button" class="dh-all" data-dh-all aria-label="${esc(a.aria)}">${esc(a.label)}${ui.icon('chevron-right')}</button>`;
const rowHTML = r => `<section class="dh-row" data-row="${r.id}" aria-labelledby="dh-r-${r.id}">`
  + `<div class="dh-rh" data-key="rh:${r.id}"><h2 id="dh-r-${r.id}">${esc(r.title)}</h2><span class="dh-rm" data-dh-rm>${metaHTML(r.meta)}</span>${r.all ? allHTML(r.all) : ARROWS}</div>`
  // (one stop a row for the Tab key: its first tile, till another has been focused)
  + `<ul class="dh-rail" role="list" data-hscroll aria-labelledby="dh-r-${r.id}">${r.cells.map((c, i) => cellHTML(c, i ? -1 : 0)).join('')}</ul></section>`;
const HINTS = `<p id="dh-hint-pin" class="sr-only" hidden>Opens its page. Press and hold to pin it to Favorites.</p>`
  + `<p id="dh-hint-move" class="sr-only" hidden>Opens its page. Press and hold to move it or take it out of Favorites.</p>`;
// (no hero, model.SHOW_HERO off: no hero and no wash of its art behind the top of the page)
const bodyHTML = plan => (plan.hero ? `<div class="dh-amb" aria-hidden="true"><img class="is-on" src="${esc(plan.hero.bg)}" alt="" decoding="async"><img alt="" decoding="async"></div>`
  + heroHTML(plan.hero) : '') + plan.rows.map(rowHTML).join('') + HINTS;

let DRAWN = null; // the plan dashHTML last drew (mountDash, called on the same markup, takes it over)
/** Home's dashboard as it stands now: the hero and every row (mountDash keeps it up to date). */
export function dashHTML() {
  const plan = arrange(gather());
  DRAWN = plan;
  return `<div class="dh" data-key="games" data-enter data-no-swipe role="region" aria-label="Games" data-shape="${esc(plan.shape)}">${bodyHTML(plan)}</div>`;
}

// ============================================================================ Behaviour
let CUR = null; // the mounted dashboard (the checks read it)
/** Wires the dashboard in el (dashHTML's .dh). opts.play(id): a game's own Play (Daily Puzzles into today's run, the
 *  others their page). Returns {refresh(why) (bring it up to date: one run a frame, only marked while hidden),
 *  tick() (the countdowns), show(), hide(), destroy()}. */
export function mountDash(el, ctx, opts = {}) {
  const st = {el, ctx, opts, dead: false, shown: !!ctx.visible, gen: 0, raf: 0, whys: new Set(), t0: performance.now(), settled: false,
    plan: null, pending: null, latest: null, rec: null, sigs: {}, facts: {}, live: null,
    cells: new Map(), hero: null, roving: {}, retrying: false, swap: null, liveSig: '',
    ptrs: new Set(), ptrType: '', ptrAt: -1e9, touchAt: -1e9, menuAt: -1e9, swallow: 0, letGo: null, hold: null, after: null, afterT: 0, sheets: 0, hub: null,
    scrolls: null, offs: [], idles: [], pressOff: null, pressIdle: null, arrowT: 0, arrowRaf: 0, quietT: 0, fitRaf: 0};
  ui.ssSet('gg-shelf', null); // (the shelf's place this visit: nothing reads it any more)

  // ---------------------------------------------------------------- the plan this markup shows
  let plan = DRAWN && DRAWN.shape === el.dataset.shape ? DRAWN : null;
  DRAWN = null;
  if (!plan) { plan = arrange(gather()); el.dataset.shape = plan.shape; el.innerHTML = bodyHTML(plan); }
  st.plan = st.latest = plan;
  st.hero = el.querySelector('.dh-hero');
  const index = () => { st.cells = new Map(); el.querySelectorAll('.dh-cell[data-key]').forEach(li => st.cells.set(li.dataset.key, li)); };
  index();
  plan.rows.forEach(r => {
    const sec = rowEl(r.id);
    if (sec) sec._meta = metaHTML(r.meta);
    r.cells.forEach(c => { const li = st.cells.get(c.key); if (li) { li._sig = cellSig(c); li._st = c.st; } });
  });
  if (st.hero) { st.hero._p = heroParts(plan.hero); st.hero._h = plan.hero; }
  if (el.querySelector('.dh-art.has-sb')) requestAnimationFrame(() => fitSoon());

  function rowEl(id) { return el.querySelector(`.dh-row[data-row="${id}"]`); }
  const fromHTML = html => { const t = document.createElement('template'); t.innerHTML = html; return t.content.firstElementChild; };
  const hubOpen = () => !!(st.hub && st.hub.el && st.hub.el.isConnected);
  const visible = () => st.shown && ctx.visible !== false && !document.hidden;
  const tilesOf = id => [...el.querySelectorAll('.dh-tile[data-dh-game]')].filter(t => t.dataset.dhGame === id);
  // (the hero's Play; with no hero, the first tile)
  const playBtn = () => (st.hero ? st.hero.querySelector('[data-dh-play]') : el.querySelector('.dh-tile'));
  const focusOn = t => { if (t) try { t.focus({preventScroll: true}); } catch (_) {} };

  // A finished game's scoreboard keeps to its tile: while its rows run past the art (a small phone, a title on two
  // lines), the lowest row that isn't yours goes (yours stays, so you always see where you are). One pass a frame, only
  // when a board is drawn or changed, or the page is shown or resized; never while Home is hidden (nothing to measure).
  function fitBoards() {
    st.fitRaf = 0;
    if (st.dead) return;
    el.querySelectorAll('.dh-art.has-sb .dh-sb-rows').forEach(box => {
      if (!box.clientHeight) return;
      const rows = [...box.children];
      rows.forEach(r => r.classList.remove('is-cut'));
      for (let i = rows.length - 1; i >= 0 && box.scrollHeight > box.clientHeight + 1; i--) if (!rows[i].classList.contains('is-me')) rows[i].classList.add('is-cut');
    });
  }
  function fitSoon() { if (!st.fitRaf && !st.dead) st.fitRaf = requestAnimationFrame(fitBoards); }

  // ---------------------------------------------------------------- patching what's there
  function patchCell(li, c) {
    const sig = cellSig(c);
    if (li._sig === sig) return;
    li._sig = sig; li._st = c.st; // (where it stands, which the tile no longer shows but its label says: the checks read it)
    if (c.kind === 'tip') { const t = li.querySelector('.dh-tip-t'); if (t.textContent !== c.text) t.textContent = c.text; return; }
    const b = li.firstElementChild, art = b.firstElementChild, img = art.querySelector('img'), nm = art.nextElementSibling, s = nm.nextElementSibling;
    if (b.getAttribute('aria-label') !== c.label) b.setAttribute('aria-label', c.label);
    const lv = c.kind === 'latest', src = lv ? c.poster : c.art;
    if (img.getAttribute('src') !== src) { art.classList.remove('is-broken'); img.setAttribute('src', src); }
    if (lv && img.style.objectPosition !== c.artPos) img.style.objectPosition = c.artPos;
    const deco = decoHTML(c);
    if (!lv && art.classList.contains('has-sb') !== !!c.board) art.classList.toggle('has-sb', !!c.board);
    if (art._deco !== deco) {
      art._deco = deco;
      while (img.nextSibling) img.nextSibling.remove();
      art.insertAdjacentHTML('beforeend', deco);
      if (c.board) fitSoon();
    }
    if (lv) {
      if (b.dataset.dhEp !== c.id) b.dataset.dhEp = c.id;
      const tx = latestText(c);
      if (nm._tx !== tx) { nm._tx = tx; nm.innerHTML = tx; }
      return;
    }
    if (nm.textContent !== c.name) nm.textContent = c.name;
    if (s.textContent !== (c.note || '')) s.textContent = c.note || '';
    s.classList.toggle('is-hot', !!(c.hot && c.note));
  }
  function patchHead(sec, r) {
    const m = metaHTML(r.meta);
    if (sec._meta === m) return;
    sec._meta = m;
    sec.querySelector('[data-dh-rm]').innerHTML = m;
  }
  // The hero, part by part: only what changed is written (its Play is never replaced: a focus on it stays).
  function patchHero(h) {
    const sec = st.hero, was = sec._p || {}, p = heroParts(h), old = sec._h || {};
    sec._p = p; sec._h = h;
    if (old.id !== h.id) { sec.dataset.dhHero = h.id; sec.querySelector('[data-dh-cover]').dataset.dhMore = h.id; }
    if (old.tier !== h.tier) sec.dataset.tier = h.tier;
    if (old.gc !== h.gc) sec.style.setProperty('--gc', h.gc || '#2C3A55');
    if (!!old.test !== !!h.test) sec.classList.toggle('is-test', !!h.test);
    if (old.bg !== h.bg) sec.querySelector('.dh-hero-bg').setAttribute('src', h.bg);
    if (was.art !== p.art) sec.querySelector('[data-dh-cover]').innerHTML = coverHTML(h);
    if (was.eyebrow !== p.eyebrow) sec.querySelector('[data-dh-eb]').innerHTML = p.eyebrow;
    if (was.name !== p.name) { sec.querySelector('[data-dh-nm]').innerHTML = p.name; fitName(); }
    if (was.status !== p.status) sec.querySelector('[data-dh-st]').innerHTML = p.status;
    if (was.foot !== p.foot) sec.querySelector('[data-dh-ft]').innerHTML = p.foot;
    const play = playBtn();
    if (old.id !== h.id) play.dataset.dhPlay = h.id;
    if (was.play !== p.play) play.querySelector('[data-dh-pl]').innerHTML = p.play;
    if (was.aria !== p.aria) play.setAttribute('aria-label', p.aria);
    if (was.off !== p.off) { if (p.off) play.setAttribute('aria-disabled', 'true'); else play.removeAttribute('aria-disabled'); }
    if (was.more !== p.more || old.id !== h.id) {
      const b = sec.querySelector('.dh-more'), m = h.more;
      b.dataset.dhMore = h.id; b.dataset.kind = m ? m.kind : '';
      b.setAttribute('aria-label', m ? m.aria : '');
      b.hidden = !m;
      if (m) b.innerHTML = ui.icon(m.icon);
    }
  }
  // The hero's name fits in two lines: a long one (a press conference's own title) comes down 2 px at a time to 16.
  function fitName() {
    const h = st.hero && st.hero.querySelector('.dh-hero-h');
    if (!h || !h.getClientRects().length) return;
    h.style.fontSize = ''; h.style.lineHeight = ''; h.style.maxHeight = '';
    let fs = parseFloat(getComputedStyle(h).fontSize) || 24;
    while (fs > 16 && h.scrollHeight > h.clientHeight + 1) { fs -= 2; Object.assign(h.style, {fontSize: fs + 'px', lineHeight: (fs + 2) + 'px', maxHeight: 2 * (fs + 2) + 'px'}); }
  }
  // The wash behind the top of the page takes the hero's backdrop: two layers, one fading into the other.
  function wash(bg, animate) {
    const amb = el.querySelector('.dh-amb'), on = amb.querySelector('img.is-on'), off = [...amb.children].find(i => i !== on);
    if (!on || !off || on.getAttribute('src') === bg) return;
    amb.classList.toggle('is-still', !animate);
    off.setAttribute('src', bg);
    off.classList.add('is-on'); on.classList.remove('is-on');
  }
  // Another game takes the hero: its content leaves to the left and the new one comes in from the right, the backdrop
  // fading across (at once while Home settles, hidden, or with reduced motion).
  function swapHero(h, animate) {
    if (st.swap) st.swap();
    const sec = st.hero, had = sec.contains(document.activeElement);
    wash(h.bg, animate && !ui.RM);
    if (!animate || ui.RM) { patchHero(h); return; }
    const parts = [sec.querySelector('.dh-hero-main'), sec.querySelector('.dh-hero-ctas')];
    const bg = sec.querySelector('.dh-hero-bg'), ghost = bg.cloneNode(false);
    let done = false;
    const outs = parts.map(p => ui.animate(p, [{opacity: 1, transform: 'none'}, {opacity: 0, transform: 'translateX(-16px)'}], {duration: 140, easing: 'ease-in', fill: 'forwards'}));
    const land = () => {
      if (done) return;
      done = true; st.swap = null;
      outs.forEach(a => { try { a.cancel(); } catch (_) {} });
      if (st.dead) return;
      // (the old backdrop stays over the new one and fades off it)
      ghost.classList.add('is-old'); bg.after(ghost);
      const f = ui.animate(ghost, [{opacity: 1}, {opacity: 0}], {duration: 360, easing: 'linear', fill: 'forwards'}), rm = () => ghost.remove();
      f.finished.then(rm, rm); setTimeout(rm, 800);
      patchHero(st.plan.hero);
      if (had && !el.contains(document.activeElement)) focusOn(playBtn());
      if (visible()) parts.forEach(p => ui.animate(p, [{opacity: 0, transform: 'translateX(16px)'}, {opacity: 1, transform: 'none'}], {duration: 260, easing: 'cubic-bezier(.32,.72,0,1)'}));
    };
    st.swap = land;
    Promise.all(outs.map(a => a.finished.catch(() => {}))).then(land);
    setTimeout(land, 400); // (no frames, a page put away: never left half way)
  }

  // ---------------------------------------------------------------- drawing a plan of another shape
  // Every cell that stays keeps its element (its picture never loads twice, a focus on it stays): cells are moved to
  // where the plan has them, new ones made, the rest taken away.
  function render(p, animate) {
    const old = st.plan;
    if (st.hero && p.hero) { if (old.hero.id !== p.hero.id) swapHero(p.hero, animate); else patchHero(p.hero); }
    const rows = new Map(), left = new Map(st.cells), made = [];
    el.querySelectorAll('.dh-row').forEach(s => rows.set(s.dataset.row, s));
    let after = st.hero;
    p.rows.forEach(r => {
      let sec = rows.get(r.id);
      if (sec) rows.delete(r.id);
      else { sec = fromHTML(rowHTML({...r, cells: []})); sec._meta = metaHTML(r.meta); made.push(sec); }
      if (after ? after.nextElementSibling !== sec : el.firstElementChild !== sec) { if (after) after.after(sec); else el.prepend(sec); }
      after = sec;
      patchHead(sec, r);
      const rail = sec.querySelector('.dh-rail');
      let prev = null;
      r.cells.forEach(c => {
        let li = left.get(c.key);
        if (li) { left.delete(c.key); patchCell(li, c); }
        else { li = fromHTML(cellHTML(c)); li._sig = cellSig(c); li._st = c.st; if (c.board) fitSoon(); }
        const at = prev ? prev.nextElementSibling : rail.firstElementChild;
        if (at !== li) rail.insertBefore(li, at);
        prev = li;
      });
    });
    left.forEach(li => li.remove());
    rows.forEach(sec => sec.remove());
    index();
    rove();
    return made;
  }
  // One Tab stop a row: the tile focused there last, else its first.
  function rove() {
    el.querySelectorAll('.dh-rail').forEach(rail => {
      const id = rail.parentElement.dataset.row, stops = [...rail.querySelectorAll('.dh-tile, .dh-tip-x')];
      const cur = stops.find(t => t.closest('.dh-cell').dataset.key === st.roving[id]) || stops[0];
      stops.forEach(t => { const v = t === cur ? '0' : '-1'; if (t.getAttribute('tabindex') !== v) t.setAttribute('tabindex', v); });
    });
  }
  const rowsOf = p => { const m = new Map(); p.rows.forEach(r => r.cells.forEach(c => { if (c.kind === 'game' && c.row !== 'pins') m.set(c.id, r.id); })); return m; };
  function glow(li) {
    if (ui.RM || !li.isConnected) return;
    li.classList.add('is-moved');
    setTimeout(() => li.classList.remove('is-moved'), 700);
  }
  function apply(p, {animate = false} = {}) {
    const old = st.plan, a = document.activeElement, inside = el.contains(a);
    const ft = inside && a.closest ? a.closest('.dh-tile') : null, fid = ft ? ft.dataset.dhGame || '' : '';
    const was = rowsOf(old), now = rowsOf(p), fly = [];
    let made = [];
    const mutate = () => {
      if (st.hold) cancelHold(); // (a tile held while everything's redrawn: let go of)
      dropStyles();
      made = render(p, animate);
      st.plan = p;
      // (a row that's new opens downward and pushes what's under it: begun here, at no height, so the glide below
      // measures those rows where they still are and leaves them to it)
      if (animate && !ui.RM) made.forEach(sec => {
        const h = sec.offsetHeight;
        if (!h) return;
        sec.classList.add('is-opening');
        const an = ui.animate(sec, [{height: '0px', marginTop: '0px', opacity: 0}, {height: h + 'px', marginTop: getComputedStyle(sec).marginTop, opacity: 1}], {duration: 260, easing: 'cubic-bezier(.32,.72,0,1)'});
        const end = () => sec.classList.remove('is-opening');
        an.finished.then(end, end); setTimeout(end, 600);
      });
    };
    if (!animate) mutate();
    else {
      // A game that changes rows crosses from one rail to the other: a rail cuts off what leaves it, so a stand-in
      // flies over both while the tile itself waits where it lands.
      if (!ui.RM) now.forEach((row, id) => { const li = st.cells.get(id); if (li && was.has(id) && was.get(id) !== row) { fly.push({id, r0: li.getBoundingClientRect()}); li.setAttribute('data-fly', ''); } });
      ui.flip(el, mutate, {selector: FLIP});
      const base = fly.length ? el.getBoundingClientRect() : null;
      fly.forEach(f => {
        const li = st.cells.get(f.id);
        if (!li) return;
        li.removeAttribute('data-fly');
        const r1 = li.getBoundingClientRect();
        if (!r1.width || !f.r0.width) { glow(li); return; }
        const ghost = li.cloneNode(true);
        ghost.removeAttribute('data-key'); ghost.className = 'dh-cell dh-fly'; ghost.setAttribute('aria-hidden', 'true'); ghost.inert = true;
        Object.assign(ghost.style, {left: (r1.left - base.left) + 'px', top: (r1.top - base.top) + 'px', width: r1.width + 'px'});
        el.appendChild(ghost);
        li.classList.add('is-flying');
        const an = ui.animate(ghost, [{transform: `translate(${f.r0.left - r1.left}px, ${f.r0.top - r1.top}px)`}, {transform: 'none'}], {spring: 'smooth'});
        let landed = false;
        const land = () => { if (landed) return; landed = true; ghost.remove(); li.classList.remove('is-flying'); glow(li); };
        an.finished.then(land, land); setTimeout(land, 900);
      });
    }
    st.plan = p; st.pending = null;
    el.dataset.shape = p.shape;
    // focus goes back to the same game's tile if it's still there, else to the hero's Play
    if (inside && !el.contains(document.activeElement)) focusOn((fid && tilesOf(fid)[0]) || playBtn());
    if (animate) {
      const said = [];
      // (a daily game finished: it moves along Daily games, after the ones still to play)
      const fin = q => { const m = new Set(); q.rows.forEach(r => r.cells.forEach(c => { if (c.fin) m.add(c.id); })); if (q.heroTile && q.heroTile.fin) m.add(q.heroTile.id); return m; };
      const f0 = fin(old), f1 = fin(p);
      now.forEach((row, id) => {
        if (!f1.has(id) || f0.has(id) || !(was.has(id) || (old.hero && old.hero.id === id))) return;
        const g = byId(id); if (g) said.push(`${g.name} finished: moved to the end of Daily games.`);
        // (it slid along its own row, no stand-in flying: it glows once there)
        if (!fly.some(f => f.id === id)) { const li = st.cells.get(id); if (li) setTimeout(() => glow(li), 300); }
      });
      if (old.hero && p.hero && old.hero.id !== p.hero.id) said.push(p.hero.announce + '.');
      if (said.length) ui.announce(said.join(' '));
    }
    arrowsSoon();
  }
  // The same shape: words and marks only.
  function patch(p) {
    if (st.swap) st.swap();
    if (st.hero && p.hero) patchHero(p.hero);
    p.rows.forEach(r => {
      const sec = rowEl(r.id);
      if (sec) patchHead(sec, r);
      r.cells.forEach(c => { const li = st.cells.get(c.key); if (li) patchCell(li, c); });
    });
    st.plan = p; st.pending = null;
  }
  // A plan of another shape that has to wait: nothing moves, but each tile says what its game now does (wherever the
  // waiting plan has it) and the hero what its game does.
  function patchLoose(p) {
    const by = new Map(), byGame = new Map();
    p.rows.forEach(r => r.cells.forEach(c => { by.set(c.key, c); if (c.kind === 'game' && c.row !== 'pins') byGame.set(c.id, c); }));
    st.plan.rows.forEach(r => {
      const sec = rowEl(r.id), nr = p.rows.find(x => x.id === r.id);
      if (sec && nr) patchHead(sec, nr);
      r.cells.forEach(c0 => {
        const li = st.cells.get(c0.key), c = by.get(c0.key) || (c0.kind === 'game' && (byGame.get(c0.id) || (p.heroTile && p.heroTile.id === c0.id ? p.heroTile : null)));
        // (a Favorite, or a tile whose game the waiting plan has elsewhere: its own flags, the game's new words)
        if (li && c) patchCell(li, c.key === c0.key ? c : {...c, key: c0.key, row: c0.row, hint: c0.hint, star: c0.star, label: c0.row === 'pins' ? c.label.replace(' Pinned to Favorites.', '') : c.label});
      });
    });
    const page = st.hero && st.plan.hero && p.pages[st.plan.hero.id];
    if (page && !st.swap) patchHero({...page, tier: st.plan.hero.tier, announce: st.plan.hero.announce});
  }

  // ---------------------------------------------------------------- refresh
  // A keyboard's focus in Home (one that shows its ring): nothing moves under it. A focus a tap left on a tile (a
  // phone leaves it there till something else is touched) holds nothing back by itself: the 8 s since the tap do.
  const focused = () => { const a = document.activeElement; if (!a || !el.contains(a)) return false; try { return a.matches(':focus-visible'); } catch (_) { return true; } };
  const held = () => st.ptrs.size > 0 || !!st.hold || focused() || hubOpen() || st.sheets > 0;
  const quiet = () => !held() && performance.now() - st.touchAt >= QUIET_MS;
  function run() {
    st.raf = 0;
    if (st.dead || !st.shown) return;
    const whys = st.whys;
    st.whys = new Set();
    const settling = !st.settled && performance.now() - st.t0 <= SETTLE_MS;
    const input = gather({retrying: st.retrying}), p = arrange(input);
    Object.assign(st, {latest: p, rec: input.rec, sigs: input.sigs, facts: input.facts, live: input.live});
    try { home.cacheTiles(p.cache); } catch (_) {}
    if (p.shape === st.plan.shape) patch(p);
    else if (settling || p.ids.join() !== st.plan.ids.join() || FORCE.some(w => whys.has(w)) || quiet()) apply(p, {animate: !settling && visible()});
    else {
      st.pending = p; patchLoose(p);
      // (when all that holds it back is a recent touch, it's looked at again once that's 8 s old; a finger still down,
      // a focus or a sheet over Home ends with no word to Home, so those wait for the next refresh: the 20 s tick)
      const wait = QUIET_MS - (performance.now() - st.touchAt);
      clearTimeout(st.quietT);
      if (wait > 0 && !held()) st.quietT = setTimeout(() => refresh('quiet'), wait + 60);
    }
    // (the run that sees the last core in is still the window's own: what it changes shows without a glide)
    if (!st.settled && (!settling || (dailyReady() && coresSettled()))) st.settled = true;
    if (hubOpen()) try { st.hub.refresh(); } catch (e) { console.error(e); }
    wants();
  }
  function refresh(why = '') {
    if (st.dead) return;
    st.whys.add(why);
    if (!st.shown || st.raf) return; // (hidden: marked, and run when Home shows)
    st.raf = requestAnimationFrame(run);
  }
  // (now, not next frame: a drop, a pin, Try again)
  function flush(why = '') {
    if (st.dead) return;
    st.whys.add(why);
    if (!st.shown) return;
    cancelAnimationFrame(st.raf);
    run();
  }
  // The cores a signal needs, asked for at idle once this profile has the save they read.
  function wants() {
    const key = profileKey();
    lazy('live', () => import('../core/rivals-live.js'), m => { X.L = m; });
    if (key && !X.F && (ui.lsGet('gg-v3-fr1-' + key) != null || myDocs().some(p => p.fr3 && p.fr3[key]))) lazy('realm', () => import('../core/realm.js'), m => { X.F = m; });
  }
  // Rivals' live side says something every few seconds (its heartbeat): Home is told only when what it shows changed.
  let liveOff = null;
  function onLive() {
    const lv = gameOpen('dynasty') ? liveNow() : null, sig = lv ? `${lv.k}:${lv.id}` : '';
    if (sig === st.liveSig) return;
    st.liveSig = sig;
    refresh('live');
  }
  function mods() {
    if (st.dead) return;
    if (X.L && !liveOff) { liveOff = X.L.subscribe(onLive); onLive(); }
    refresh('mods');
  }

  // ---------------------------------------------------------------- opening games
  // Every way into a game from Home: the hero's Play, a page's Play (from: 'hub': the page shuts first), a tile with
  // no page. to: where (left out: the game's own Play as the plan has it).
  function go(id, {from = '', to = null} = {}) {
    if (st.dead || !gameOpen(id) || ctx.visible === false) return false;
    const page = st.latest.pages[id];
    to = to || (page && page.play.to);
    if (!to) return false;
    const gen = st.gen;
    const open = () => {
      if (st.dead || gen !== st.gen || ctx.visible === false || !gameOpen(id)) return; // (who the phone is changed meanwhile)
      if (to.kind === 'retry') retry();
      else if (to.kind === 'reload') location.reload();
      else if (to.kind === 'accept') import('./rivals-live-notice.js').then(m => m.accept(to.inv)).catch(e => console.error(e));
      else if (to.kind === 'path') ctx.nav(to.path);
      else if (opts.play) opts.play(id);
    };
    ui.haptic('light');
    if (from === 'hub' && hubOpen()) { const h = st.hub; st.hub = null; try { h.close(); } catch (e) { console.error(e); } requestAnimationFrame(open); }
    else open();
    return true;
  }
  // A game's page (a tile, the hero's cover or its second button); a game with none, or no page to be had: its game.
  function openPage(id, from) {
    const g = byId(id);
    if (st.dead || !g || !gameOpen(id) || hubOpen()) return;
    if (g.kind === 'watch') { go(id, {to: {kind: 'path', path: `/puzzles/${id}`}}); return; }
    const gen = st.gen;
    const open = m => {
      if (st.dead || gen !== st.gen || ctx.visible === false || !gameOpen(id) || hubOpen()) return;
      let h = null;
      if (m) try { h = m.openHub(id, {ctx, page: () => st.latest.pages[id] || null, go: (gid, o) => go(gid || id, o), returnFocus: from && from.isConnected ? from : tilesOf(id)[0] || playBtn()}); } catch (e) { console.error(e); h = null; }
      if (h) st.hub = h; else go(id);
    };
    if (X.hub !== undefined) open(X.hub); else loadHub().then(open);
  }
  // "Try again": the hero says Loading at least RETRY_HOLD, so the tap visibly does something (offline, the fetch
  // fails within a frame); a second failure says so.
  function retry() {
    if (st.retrying) return;
    st.retrying = true;
    flush('retry');
    ui.announce('Loading puzzles.');
    Promise.allSettled([daily.ensure(), new Promise(r => setTimeout(r, RETRY_HOLD))]).then(() => {
      st.retrying = false;
      if (st.dead) return;
      refresh('retry');
      if (daily.status === 'error') ui.toast('Still can’t reach the puzzles.');
    });
  }

  // ---------------------------------------------------------------- Favorites
  const failed = () => ui.toast(SAVE_FAIL);
  // Undo takes back its own change only (a pin made since stays), for the profile that made it; one pin toast at a time,
  // so the one showing is always the latest change's.
  let pinToast = null;
  const say = (msg, back) => {
    if (pinToast) pinToast.dismiss();
    const key = profileKey();
    pinToast = ui.toast(msg, {icon: 'star', duration: 4000, action: {label: 'Undo', fn: () => { if (profileKey() === key && !st.dead) back(); }}});
  };
  const unpinBack = id => () => { if (home.read().pins.includes(id) && !home.unpin(id)) failed(); };
  const pinBack = (id, at) => () => {
    const pins = home.read().pins;
    if (pins.includes(id)) return;
    const next = pins.slice(); next.splice(Math.min(Math.max(0, at), next.length), 0, id);
    if (!home.setPins(next)) failed();
  };
  function pinGame(id) {
    const g = byId(id), was = home.read().pins;
    if (!g || was.includes(id)) return;
    if (!home.pin(id)) { failed(); return; }
    flush('pin');
    const n = home.read().pins.length;
    say(`${g.name} pinned to Favorites`, unpinBack(id));
    ui.announce(`${g.name} pinned to Favorites, ${n} of ${n}.`);
  }
  function unpinGame(id) {
    const g = byId(id), was = home.read().pins;
    if (!g || !was.includes(id)) return;
    if (!home.unpin(id)) { failed(); return; }
    flush('pin');
    say(`${g.name} removed from Favorites`, pinBack(id, was.indexOf(id)));
    ui.announce(`${g.name} removed from Favorites.`);
  }
  function moveGame(id, by) {
    const g = byId(id);
    if (!g || !home.move(id, by)) { failed(); return; }
    st.roving.pins = 'fav:' + id;
    flush('pin');
    const pins = home.read().pins;
    ui.announce(`Moved ${g.name} to ${pins.indexOf(id) + 1} of ${pins.length} in Favorites`);
  }
  // The menu a held pinned tile opens (and the keyboard's, on any tile: there, Pin is in it).
  function menu(tile) {
    const id = tile.dataset.dhGame, g = byId(id);
    if (!g || st.sheets || !tile.isConnected) return;
    const pins = home.read().pins, i = pins.indexOf(id), fav = tile.closest('.dh-row').dataset.row === 'pins', gen = st.gen;
    const actions = i < 0 ? [{label: 'Pin to Favorites', value: 'pin', role: 'primary'}]
      : [{label: 'Unpin from Favorites', value: 'unpin'}, ...(fav && i > 0 ? [{label: 'Move earlier', value: 'earlier'}] : []), ...(fav && i < pins.length - 1 ? [{label: 'Move later', value: 'later'}] : [])];
    actions.push({label: g.kind === 'watch' ? `Open the ${g.name}` : 'Open its page', value: 'open'});
    // (the tile it came from may be gone by the time the sheet has shut: the game's tile that's left, or Play)
    const back = () => (tile.isConnected ? tile : tilesOf(id)[0] || playBtn());
    st.sheets++;
    ui.actionSheet({title: g.name, actions, returnFocus: back}).then(v => {
      st.sheets = Math.max(0, st.sheets - 1);
      if (st.dead || gen !== st.gen || !v) return; // (the sheet can't be shut from here: its answer is dropped instead)
      if (v === 'pin') pinGame(id);
      else if (v === 'unpin') unpinGame(id);
      else if (v === 'earlier' || v === 'later') moveGame(id, v === 'earlier' ? -1 : 1);
      else if (v === 'open') requestAnimationFrame(() => openPage(id, back()));
    });
  }
  // What hold-and-release does (a right-click too): pin an unpinned game, the menu for a pinned one.
  const secondary = tile => { if (home.read().pins.includes(tile.dataset.dhGame)) menu(tile); else pinGame(tile.dataset.dhGame); };

  // ---------------------------------------------------------------- hold, lift, drag
  const clearSelection = () => { try { const s = getSelection(); if (s && s.rangeCount) s.removeAllRanges(); } catch (_) {} };
  // (whatever a drag left on the Favorites' cells: taken off before they're measured or moved)
  function dropStyles() {
    el.querySelectorAll('.dh-rail.is-dragging').forEach(r => r.classList.remove('is-dragging'));
    el.querySelectorAll('.dh-cell.is-drag, .dh-cell[style]').forEach(li => { li.classList.remove('is-drag'); li.style.transform = ''; delete li._dx; delete li._tx; });
    el.querySelectorAll('.dh-tile.is-lift').forEach(t => t.classList.remove('is-lift'));
  }
  function endHold() {
    const h = st.hold;
    if (!h) return null;
    st.hold = null;
    clearTimeout(h.timer);
    const d = h.drag;
    if (d) {
      cancelAnimationFrame(d.raf);
      try { h.tile.releasePointerCapture(h.pid); } catch (_) {}
    }
    return h;
  }
  // A hold given up (a swipe, a scroll, the page put away): a lifted tile goes back down where it was.
  function cancelHold() {
    clearTimeout(st.afterT); st.after = null;
    const h = endHold();
    if (h && h.lifted) { dropStyles(); if (st.ptrs.has(h.pid)) st.letGo = h.pid; } // (still down: its release isn't a tap)
  }
  function lift() {
    const h = st.hold;
    if (!h) return;
    if (st.dead || h.gen !== st.gen || !h.tile.isConnected) { cancelHold(); return; }
    h.lifted = true;
    h.tile.classList.add('is-lift');
    ui.haptic('medium');
    clearSelection();
    // In Favorites, with another beside it, it can be dragged along: every cell's middle is measured once, here, and
    // the rail's own sideways scroll (and the page's) is held off while the finger has it (onTouchMove, below).
    const rail = h.li.parentElement, cells = h.row === 'pins' ? [...rail.children].filter(c => /^fav:/.test(c.dataset.key || '')) : [];
    if (cells.length < 2) return;
    const rs = cells.map(c => c.getBoundingClientRect()), rr = rail.getBoundingClientRect(), i0 = cells.indexOf(h.li);
    h.drag = {rail, cells, i0, at: i0, cx: rs.map(r => r.left + r.width / 2), step: rs[1].left - rs[0].left, left: rr.left, right: rr.right, x: h.x, sc: 0, raf: 0, on: false,
      max: Math.max(0, rail.scrollWidth - rail.clientWidth)}; // (as far as the rail goes: the dragged tile, carried past its end, would stretch it)
    try { h.tile.setPointerCapture(h.pid); } catch (_) {}
  }
  function dragTo() {
    const h = st.hold, d = h && h.drag;
    if (!d) return;
    if (!d.on) { d.on = true; d.rail.classList.add('is-dragging'); h.li.classList.add('is-drag'); }
    const dx = d.x - h.x + d.sc, c = d.cx[d.i0] + dx;
    h.li.style.transform = `translateX(${dx}px)`; h.li._tx = dx;
    let at = d.i0;
    d.cells.forEach((cell, j) => {
      if (j === d.i0) return;
      // (a neighbour steps aside once the dragged tile's middle has passed its own)
      const by = j > d.i0 && c > d.cx[j] ? -d.step : j < d.i0 && c < d.cx[j] ? d.step : 0;
      if (by) at += j > d.i0 ? 1 : -1;
      if (cell._dx !== by) { cell._dx = by; cell.style.transform = by ? `translateX(${by}px)` : ''; }
    });
    d.at = at;
    // near an edge the rail runs on under it, a little a frame
    const v = d.x < d.left + 40 ? -6 : d.x > d.right - 40 ? 6 : 0;
    if (v && !d.raf) d.raf = requestAnimationFrame(() => {
      d.raf = 0;
      if (st.hold !== h) return;
      const was = d.rail.scrollLeft, to = Math.max(0, Math.min(d.max, was + v));
      if (to === was) return;
      d.rail.scrollLeft = to;
      const moved = d.rail.scrollLeft - was;
      if (!moved) return;
      d.sc += moved;
      dragTo();
    });
  }
  // A dragged tile let go where it started (or one that couldn't be kept): back to its place, not a jump.
  function settle(li) {
    const dx = li._tx || 0;
    dropStyles();
    if (dx && !ui.RM) ui.animate(li, [{transform: `translateX(${dx}px)`}, {transform: 'none'}], {duration: 200, easing: 'cubic-bezier(.32,.72,0,1)'});
  }
  function drop(h) {
    const d = h.drag, id = h.id, g = byId(id), pins = home.read().pins.slice(), from = pins.indexOf(id);
    // (the order as it's drawn: the Favorites the phone shows, which are the pins that are games here)
    const shown = d.cells.map(c => c.dataset.key.slice(4)), to = Math.max(0, Math.min(shown.length - 1, d.at));
    if (to === d.i0 || from < 0) { settle(h.li); return; }
    shown.splice(to, 0, shown.splice(d.i0, 1)[0]);
    const next = [...shown, ...pins.filter(p => !shown.includes(p))];
    h.tile.classList.remove('is-lift');
    if (!home.setPins(next)) { settle(h.li); failed(); return; }
    st.roving.pins = 'fav:' + id;
    flush('pin'); // (the cells go to their places from where the drag left them)
    focusOn(h.tile);
    ui.haptic('light');
    ui.announce(`Moved ${g ? g.name : 'it'} to ${to + 1} of ${shown.length} in Favorites`);
  }

  // ---------------------------------------------------------------- events
  const stamp = () => { st.touchAt = performance.now(); };
  function onDown(e) {
    stamp();
    st.ptrs.add(e.pointerId);
    st.ptrType = e.pointerType; st.ptrAt = performance.now();
    cancelHold();
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const tile = e.isPrimary && e.target.closest ? e.target.closest('.dh-tile[data-dh-game]') : null;
    if (!tile) return;
    const li = tile.closest('.dh-cell');
    st.hold = {tile, li, id: tile.dataset.dhGame, row: li.closest('.dh-row').dataset.row, pid: e.pointerId, x: e.clientX, y: e.clientY, gen: st.gen,
      lifted: false, moved: false, drag: null, timer: setTimeout(lift, HOLD_MS)};
  }
  function onMove(e) {
    const h = st.hold;
    if (!h || e.pointerId !== h.pid) return;
    const far = Math.hypot(e.clientX - h.x, e.clientY - h.y) > TOL;
    if (!h.lifted) { if (far) cancelHold(); return; } // (a swipe or a scroll, not a hold)
    if (far) h.moved = true;
    if (h.drag && (h.moved || h.drag.on)) { h.drag.x = e.clientX; dragTo(); }
  }
  function onUp(e) {
    st.ptrs.delete(e.pointerId);
    const h = st.hold;
    if (st.letGo === e.pointerId) { st.letGo = null; st.swallow = performance.now() + 500; }
    if (!h || e.pointerId !== h.pid) return;
    endHold();
    if (!h.lifted) return;
    st.swallow = performance.now() + 500; // (the click that follows a hold isn't a tap)
    if (e.type === 'pointercancel' || st.dead || h.gen !== st.gen) { dropStyles(); return; }
    if (h.drag && h.drag.on) { drop(h); return; }
    dropStyles();
    if (h.moved) return; // (moved after the lift in any other row: it settles back, nothing happens)
    // A pinned tile's menu waits for the click that follows the finger's lift to pass (swallowed in onClick): opened
    // now, that click would land on the menu's own scrim and shut it. (No click comes after some long presses: then
    // it opens anyway, a moment later.)
    if (home.read().pins.includes(h.id)) { clearTimeout(st.afterT); st.after = () => menu(h.tile); st.afterT = setTimeout(runAfter, 350); }
    else pinGame(h.id);
  }
  // While a lifted Favorite is in hand, nothing scrolls under it. A touchmove that isn't passive is the only thing an
  // iPhone listens to, and only from a listener that was already there when the finger came down (one added once the
  // tile lifts is too late for that touch): so it's always on, and does nothing the rest of the time.
  function onTouchMove(e) {
    const h = st.hold;
    if (h && h.drag && e.cancelable) e.preventDefault();
  }
  function runAfter() {
    clearTimeout(st.afterT);
    const f = st.after;
    st.after = null;
    if (f && !st.dead) f();
  }
  function onScroll() {
    stamp();
    const h = st.hold;
    if (h && !h.lifted) cancelHold();
    if (FINE.matches) { clearTimeout(st.arrowT); st.arrowT = setTimeout(arrows, 150); }
  }
  function onClick(e) {
    if (performance.now() < st.swallow) { st.swallow = 0; e.preventDefault(); e.stopPropagation(); if (st.after) setTimeout(runAfter, 0); return; }
    const t = e.target.closest ? e.target.closest('[data-dh-arr], [data-dh-tip], [data-dh-play], [data-dh-cover], [data-dh-all], .dh-more, .dh-tile') : null;
    if (!t || !el.contains(t)) return;
    if (t.hasAttribute('data-dh-arr')) { pageRail(t); return; }
    if (t.hasAttribute('data-dh-all')) { go('media', {to: {kind: 'path', path: '/puzzles/media'}}); return; }
    if (t.hasAttribute('data-dh-tip')) { home.hideTip(); return; }
    const hid = st.hero ? st.hero.dataset.dhHero : '';
    if (t.hasAttribute('data-dh-play')) { if (t.getAttribute('aria-disabled') !== 'true') go(hid, {from: 'hero'}); return; }
    if (t.hasAttribute('data-dh-cover')) { const m = st.hero._h && st.hero._h.more; if (m) openPage(hid, m.kind === 'hub' ? st.hero.querySelector('.dh-more') : playBtn()); else go(hid, {from: 'hero'}); return; }
    if (t.classList.contains('dh-more')) {
      if (t.dataset.kind === 'decline') { const lv = st.live; if (lv && lv.k === 'challenge' && X.L) { ui.haptic('light'); safe(() => X.L.answer(lv.id, false)); } }
      else if (t.dataset.kind === 'hub') openPage(hid, t);
      return;
    }
    if (t.dataset.dhEp != null) go('media', {to: {kind: 'path', path: t.dataset.dhEp ? `/puzzles/media?v=${t.dataset.dhEp}` : '/puzzles/media'}});
    else openPage(t.dataset.dhGame, t);
  }
  function onContext(e) {
    const tile = e.target.closest ? e.target.closest('.dh-tile') : null;
    if (!tile) return;
    e.preventDefault(); // (never the browser's own menu over a tile: a held finger's on Android, a mouse's)
    const now = performance.now();
    if (!tile.dataset.dhGame || now - st.menuAt < 400) return;
    if (now - st.ptrAt > 1500) { st.menuAt = now; menu(tile); return; } // (a keyboard's menu key the keydown didn't see)
    if (st.ptrType === 'mouse') { cancelHold(); secondary(tile); }
  }
  function onKey(e) {
    stamp();
    const tile = e.target.closest ? e.target.closest('.dh-tile') : null;
    if (!tile) return;
    const k = e.key;
    if (k === 'ContextMenu' || (k === 'F10' && e.shiftKey)) { e.preventDefault(); st.menuAt = performance.now(); if (tile.dataset.dhGame) menu(tile); return; }
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const tiles = [...tile.closest('.dh-rail').querySelectorAll('.dh-tile')], i = tiles.indexOf(tile);
    let to = null;
    if (k === 'ArrowLeft') to = tiles[i - 1] || tile;
    else if (k === 'ArrowRight') to = tiles[i + 1] || tile;
    else if (k === 'Home') to = tiles[0];
    else if (k === 'End') to = tiles[tiles.length - 1];
    else if (k === 'ArrowUp' || k === 'ArrowDown') {
      // the nearest tile by its middle in the row above or below; past the first or last row the page scrolls
      const rows = [...el.querySelectorAll('.dh-row')].filter(r => r.querySelector('.dh-tile')), next = rows[rows.indexOf(tile.closest('.dh-row')) + (k === 'ArrowUp' ? -1 : 1)];
      if (!next) return;
      const r = tile.getBoundingClientRect(), x = r.left + r.width / 2;
      let best = Infinity;
      next.querySelectorAll('.dh-tile').forEach(t => { const q = t.getBoundingClientRect(), d = Math.abs(q.left + q.width / 2 - x); if (d < best) { best = d; to = t; } });
    } else return;
    e.preventDefault();
    if (!to || to === tile) return;
    focusOn(to);
    to.scrollIntoView({inline: 'nearest', block: 'nearest', behavior: ui.RM ? 'auto' : 'smooth'});
  }
  function onFocus(e) {
    const t = e.target.closest ? e.target.closest('.dh-tile, .dh-tip-x') : null;
    if (!t) return;
    const li = t.closest('.dh-cell'), id = li.closest('.dh-row').dataset.row;
    if (st.roving[id] === li.dataset.key && t.getAttribute('tabindex') === '0') return;
    st.roving[id] = li.dataset.key;
    li.parentElement.querySelectorAll('.dh-tile, .dh-tip-x').forEach(x => { const v = x === t ? '0' : '-1'; if (x.getAttribute('tabindex') !== v) x.setAttribute('tabindex', v); });
  }
  // A picture that can't load (a press conference's poster is a link on some, and the phone may be offline): the
  // hero's cover falls back to its game's tile, the Media Room's video shows the mic under it.
  function onError(e) {
    const img = e.target;
    if (!img || img.tagName !== 'IMG') return;
    if (img.dataset.fb) { const fb = img.dataset.fb; delete img.dataset.fb; img.style.objectPosition = ''; img.setAttribute('src', fb); return; }
    const art = img.closest('.dh-art');
    if (art && art.querySelector('.dh-ph')) art.classList.add('is-broken');
  }

  // ---------------------------------------------------------------- a mouse's arrows
  function arrows() {
    st.arrowRaf = 0;
    if (st.dead || !FINE.matches) return;
    el.querySelectorAll('.dh-row').forEach(sec => {
      const rail = sec.querySelector('.dh-rail'), max = rail.scrollWidth - rail.clientWidth, x = rail.scrollLeft, bs = sec.querySelectorAll('.dh-arr');
      sec.classList.toggle('has-over', max > 1);
      if (bs.length === 2) { bs[0].disabled = x <= 1; bs[1].disabled = x >= max - 1; }
    });
  }
  function arrowsSoon() { if (FINE.matches && !st.arrowRaf && !st.dead) st.arrowRaf = requestAnimationFrame(arrows); }
  function pageRail(b) {
    const rail = b.closest('.dh-row').querySelector('.dh-rail');
    stamp();
    rail.scrollBy({left: (Number(b.dataset.dhArr) || 1) * Math.max(120, rail.clientWidth - 48), behavior: ui.RM ? 'auto' : 'smooth'});
  }
  const onResize = () => { fitName(); arrowsSoon(); fitSoon(); };

  // ---------------------------------------------------------------- the press conferences (while Home shows)
  function watchPress() {
    st.pressIdle = null;
    if (st.dead || !st.shown || st.pressOff) return;
    const start = () => {
      if (st.dead || !st.shown || st.pressOff || !X.press) return;
      st.pressOff = X.press.subscribePressers(u => { WATCH.u = u; refresh('press'); });
      if (!WATCH.meals) X.media.load().then(m => { WATCH.meals = m.meals; WATCH.draft = m.draft; MOUNTED.forEach(d => d.refresh('media')); }, () => {});
    };
    if (X.press && X.media && X.MV) { start(); return; }
    if (ASKED.has('watch')) return;
    ASKED.add('watch');
    Promise.all([import('../core/press.js'), import('../core/media.js'), import('./media.js')])
      .then(([p, m, v]) => { X.press = p; X.media = m; X.MV = v; MOUNTED.forEach(d => d.pressOn()); }, e => { ASKED.delete('watch'); console.error(e); });
  }
  function unwatchPress() {
    if (st.pressIdle) { st.pressIdle(); st.pressIdle = null; }
    if (st.pressOff) { try { st.pressOff(); } catch (_) {} st.pressOff = null; }
  }

  // ---------------------------------------------------------------- wiring
  const on = (target, type, fn, o) => { target.addEventListener(type, fn, o); st.offs.push(() => target.removeEventListener(type, fn, o)); };
  on(el, 'click', onClick);
  on(el, 'pointerdown', onDown, {passive: true});
  on(window, 'pointermove', onMove, {passive: true}); // (a mouse's hold may wander off the tile, and off Home)
  on(window, 'pointerup', onUp, {passive: true});
  on(window, 'pointercancel', onUp, {passive: true});
  on(el, 'touchmove', onTouchMove, {passive: false});
  on(el, 'contextmenu', onContext);
  on(el, 'keydown', onKey);
  on(el, 'focusin', onFocus);
  on(el, 'selectstart', e => e.preventDefault());
  on(el, 'dragstart', e => e.preventDefault());
  on(el, 'scroll', onScroll, {capture: true, passive: true}); // (the rails': a scroll doesn't bubble)
  on(ctx.screen, 'scroll', onScroll, {passive: true});
  on(el, 'error', onError, true);
  on(window, 'resize', onResize, {passive: true});
  st.offs.push(data.subscribe(type => {
    if (type !== 'me' || st.dead) return;
    // who the phone is changed: what was open or held was someone else's
    st.gen++;
    if (hubOpen()) try { st.hub.close(); } catch (_) {}
    st.hub = null;
    cancelHold();
    onLive();
    refresh('me');
  }));
  st.offs.push(home.subscribe(why => {
    // (place, tiles and presser are this dashboard's own notes, made while it refreshes)
    if (why === 'pins' || why === 'tip' || why === 'storage' || why === 'rename') refresh('pin');
    else if (why === 'visit') refresh('visit');
  }));
  st.idles.push(ui.whenIdle(() => loadCores(() => refresh('core'))));
  st.idles.push(ui.whenIdle(loadHub));
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (!st.dead) fitName(); }, () => {});
  requestAnimationFrame(() => { if (!st.dead) { fitName(); arrows(); } });
  if (X.L) mods();
  const api = {refresh, mods, pressOn: () => { if (st.shown && !st.pressIdle) watchPress(); },
    tick() {
      if (st.dead) return;
      const left = msToMidnight(), t = ui.untilText(left), soon = left < HOUR;
      el.querySelectorAll('[data-dh-cd]').forEach(v => { if (v.textContent !== t) v.textContent = t; v.classList.toggle('is-soon', soon); });
    },
    show() {
      if (st.dead) return;
      st.shown = true;
      // back where each rail was (a put-away tab can lose it)
      if (st.scrolls) el.querySelectorAll('.dh-row').forEach(sec => { const x = st.scrolls[sec.dataset.row], rail = sec.querySelector('.dh-rail'); if (x > 0 && rail.scrollLeft === 0) rail.scrollLeft = x; });
      st.scrolls = null;
      fitSoon();
      refresh('show'); // (what waited is applied now: a game just finished moves along Daily games, the hero moves on)
      if (!st.pressOff && !st.pressIdle) st.pressIdle = ui.whenIdle(watchPress);
    },
    hide() {
      if (st.dead) return;
      st.shown = false;
      cancelAnimationFrame(st.raf); st.raf = 0;
      clearTimeout(st.quietT);
      if (st.swap) st.swap();
      cancelHold();
      st.ptrs.clear();
      if (hubOpen()) try { st.hub.close(); } catch (_) {}
      st.hub = null;
      st.scrolls = {};
      el.querySelectorAll('.dh-row').forEach(sec => { st.scrolls[sec.dataset.row] = sec.querySelector('.dh-rail').scrollLeft; });
      unwatchPress();
    },
    destroy() {
      if (st.dead) return;
      st.dead = true;
      cancelAnimationFrame(st.raf); cancelAnimationFrame(st.arrowRaf); cancelAnimationFrame(st.fitRaf || 0); clearTimeout(st.arrowT); clearTimeout(st.quietT); clearTimeout(st.afterT);
      endHold();
      if (hubOpen()) try { st.hub.close(); } catch (_) {}
      st.hub = null;
      unwatchPress();
      if (liveOff) { try { liveOff(); } catch (_) {} liveOff = null; }
      st.idles.forEach(c => { try { c(); } catch (_) {} });
      st.offs.forEach(f => { try { f(); } catch (_) {} });
      MOUNTED.delete(api);
      if (CUR === st) CUR = null;
    }};
  st.flush = flush;
  MOUNTED.add(api);
  CUR = st;
  rove();
  refresh('mount');
  return api;
}

/** For the checks: the mounted dashboard as it stands ({plan (what's drawn), pending (a plan of another shape that's
 *  waiting), latest, rec, sigs, facts, live, gen, settled}), flush() (a refresh now, not next frame), and the cores
 *  loaded so far. */
export const __dev = {
  state: () => (CUR ? {plan: CUR.plan, pending: CUR.pending, latest: CUR.latest, rec: CUR.rec, sigs: CUR.sigs, facts: CUR.facts, live: CUR.live, gen: CUR.gen, settled: CUR.settled} : null),
  flush: why => { if (CUR) CUR.flush(why || 'pin'); },
  mods: X
};
